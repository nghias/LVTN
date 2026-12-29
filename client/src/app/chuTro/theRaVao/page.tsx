// client/src/app/chuTro/theRaVao/page.tsx
"use client";

import React, { useEffect, useState, useCallback, useRef } from "react";
import Link from "next/link";
import ProtectedRoute from "@/components/common/ProtectedRoute";
import QuanLyHeader from "@/components/layout/QuanLyHeader";
import { useAlertModal } from "@/components/common/AlertModalProvider";
import { UserProfile } from "@/types/auth.type";
import {
  theRaVaoService,
  LichSuTheItem,
  KhuTroSimple,
  CanhBaoAnNinhItem,
} from "@/services/theRaVao.service";
import { isWebNfcSupported, readNfcDoorTag } from "@/utils/webNfc.util";

const AUTO_REFRESH_MS = 4000;
const KEYWORD_DEBOUNCE_MS = 300;

const METHOD_META: Record<string, { label: string; className: string }> = {
  RFID: {
    label: "Thẻ từ RFID",
    className: "bg-teal-50 text-teal-800 border-teal-200",
  },
  NFC: {
    label: "NFC điện thoại",
    className: "bg-sky-50 text-sky-800 border-sky-200",
  },
  PIN: {
    label: "Mật khẩu PIN",
    className: "bg-indigo-50 text-indigo-800 border-indigo-200",
  },
  PIN_Offline: {
    label: "PIN (Offline)",
    className: "bg-amber-50 text-amber-800 border-amber-200",
  },
  RemoteWeb: {
    label: "Điều khiển Web",
    className: "bg-purple-50 text-purple-800 border-purple-200",
  },
};

function renderMethodBadge(method?: string) {
  const meta = METHOD_META[method || "RFID"] || {
    label: method || "RFID",
    className: "bg-slate-100 text-slate-700 border-slate-200",
  };
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[11px] font-bold whitespace-nowrap ${meta.className}`}
    >
      {meta.label}
    </span>
  );
}

function renderResultBadge(ketQua?: string) {
  if (ketQua === "ThatBai") {
    return (
      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full border bg-rose-50 text-rose-700 border-rose-200 text-[11px] font-bold whitespace-nowrap">
        Bị chặn / Thất bại
      </span>
    );
  }
  return (
    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full border bg-emerald-50 text-emerald-800 border-emerald-200 text-[11px] font-bold whitespace-nowrap">
      Thành công
    </span>
  );
}

function formatCountdown(remainMs: number) {
  const totalSec = Math.max(0, Math.ceil(remainMs / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function formatDateTimeVN(isoStr?: string) {
  if (!isoStr) return "—";
  const d = new Date(isoStr.replace(" ", "T"));
  if (Number.isNaN(d.getTime())) return isoStr;
  return d.toLocaleString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

function extractScanDateAndTime(ls: LichSuTheItem) {
  if (ls.NgayQuetThe && ls.GioQuetThe) {
    const d = new Date(`${ls.NgayQuetThe}T00:00:00`);
    return {
      dateLabel: Number.isNaN(d.getTime())
        ? ls.NgayQuetThe
        : d.toLocaleDateString("vi-VN"),
      timeLabel: ls.GioQuetThe,
    };
  }
  if (ls.ThoiGianQuet) {
    const d = new Date(ls.ThoiGianQuet.replace(" ", "T"));
    if (!Number.isNaN(d.getTime())) {
      return {
        dateLabel: d.toLocaleDateString("vi-VN"),
        timeLabel: d.toLocaleTimeString("vi-VN", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: false,
        }),
      };
    }
  }
  return { dateLabel: "—", timeLabel: "—" };
}

function LichSuRaVaoContent({ user }: { user: UserProfile }) {
  const { showSuccess, showError } = useAlertModal();
  const showErrorRef = useRef(showError);
  showErrorRef.current = showError;

  const isChuTro = user.Quyen === "ChuTro";

  const [loading, setLoading] = useState<boolean>(true);
  const [khuTroList, setKhuTroList] = useState<KhuTroSimple[]>([]);
  const [lichSu, setLichSu] = useState<LichSuTheItem[]>([]);
  const [newLogIds, setNewLogIds] = useState<number[]>([]);

  // Cảnh báo an ninh từ ESP32 (quẹt sai thẻ 3 lần / sai PIN 5 lần)
  const [canhBaoList, setCanhBaoList] = useState<CanhBaoAnNinhItem[]>([]);
  const [newAlertIds, setNewAlertIds] = useState<number[]>([]);
  const [dismissingAlertId, setDismissingAlertId] = useState<number | null>(
    null
  );
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  // Trạng thái mở cổng bằng NFC điện thoại
  const [nfcSupported, setNfcSupported] = useState<boolean>(true);
  const [nfcState, setNfcState] = useState<"idle" | "scanning" | "verifying">(
    "idle"
  );
  const nfcAbortRef = useRef<AbortController | null>(null);

  const [selectedMaKhu, setSelectedMaKhu] = useState<string>("");
  const [selectedPhuongThuc, setSelectedPhuongThuc] = useState<string>("");
  const [selectedKetQua, setSelectedKetQua] = useState<string>("");
  const [keyword, setKeyword] = useState<string>("");
  const [debouncedKeyword, setDebouncedKeyword] = useState<string>("");
  const [tuNgay, setTuNgay] = useState<string>("");
  const [denNgay, setDenNgay] = useState<string>("");

  const appliedFiltersRef = useRef({
    maKhu: "",
    tuNgay: "",
    denNgay: "",
    phuongThuc: "",
    ketQua: "",
    keyword: "",
  });
  const isFetchingRef = useRef<boolean>(false);
  const requestSeqRef = useRef<number>(0);
  const initializedRef = useRef<boolean>(false);
  const knownLogIdsRef = useRef<Set<number>>(new Set());
  const knownAlertIdsRef = useRef<Set<number>>(new Set());

  useEffect(() => {
    setNfcSupported(isWebNfcSupported());
    return () => {
      nfcAbortRef.current?.abort();
    };
  }, []);

  // Debounce từ khóa để lọc tự động mượt mà khi người dùng gõ
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedKeyword(keyword);
    }, KEYWORD_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [keyword]);

  const hasActiveLock = canhBaoList.some(
    (cb) => new Date(cb.khoaDen).getTime() > nowMs
  );

  useEffect(() => {
    if (!hasActiveLock) return;
    const tick = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(tick);
  }, [hasActiveLock]);

  const fetchLichSu = useCallback(
    async (
      overrides?: {
        maKhu?: string;
        tuNgay?: string;
        denNgay?: string;
        phuongThuc?: string;
        ketQua?: string;
        keyword?: string;
      },
      silent = false
    ) => {
      if (silent && isFetchingRef.current) return;

      const current = appliedFiltersRef.current;
      const params = {
        maKhu: isChuTro ? (overrides?.maKhu ?? current.maKhu) : undefined,
        tuNgay: overrides?.tuNgay ?? current.tuNgay,
        denNgay: overrides?.denNgay ?? current.denNgay,
        phuongThuc: overrides?.phuongThuc ?? current.phuongThuc,
        ketQua: overrides?.ketQua ?? current.ketQua,
        keyword: overrides?.keyword ?? current.keyword,
      };

      const reqId = ++requestSeqRef.current;

      try {
        isFetchingRef.current = true;
        if (!silent) setLoading(true);

        const res = await theRaVaoService.getLichSuRaVao(params, { silent });
        if (reqId !== requestSeqRef.current) return;

        if (res.success) {
          const nextLogs: LichSuTheItem[] = res.data || [];
          const nextAlerts: CanhBaoAnNinhItem[] = res.canhBao || [];

          if (initializedRef.current && silent) {
            const addedLogIds = nextLogs
              .map((l) => l.MaLS)
              .filter((id) => !knownLogIdsRef.current.has(id));
            if (addedLogIds.length > 0) {
              setNewLogIds(addedLogIds);
              setTimeout(() => setNewLogIds([]), 4000);
            }

            const addedAlerts = nextAlerts.filter(
              (a) => !knownAlertIdsRef.current.has(a.id)
            );
            if (addedAlerts.length > 0) {
              setNewAlertIds(addedAlerts.map((a) => a.id));
              setTimeout(() => setNewAlertIds([]), 6000);
              const latest = addedAlerts[0];
              showErrorRef.current(latest.noiDung, latest.tieuDe, 5);
            }
          }

          knownLogIdsRef.current = new Set(nextLogs.map((l) => l.MaLS));
          knownAlertIdsRef.current = new Set(nextAlerts.map((a) => a.id));
          initializedRef.current = true;

          setLichSu(nextLogs);
          setCanhBaoList(nextAlerts);
          setNowMs(Date.now());
          if (res.khuTroList) setKhuTroList(res.khuTroList);
        }
      } catch (err: unknown) {
        if (reqId !== requestSeqRef.current) return;
        if (!silent) {
          showErrorRef.current(
            err instanceof Error
              ? err.message
              : "Không thể tải lịch sử ra vào."
          );
        }
      } finally {
        if (reqId === requestSeqRef.current) {
          isFetchingRef.current = false;
          if (!silent) setLoading(false);
        }
      }
    },
    [isChuTro]
  );

  // Tự động lọc ngay mỗi khi thay đổi bất kỳ điều kiện lọc nào
  useEffect(() => {
    const nextFilters = {
      maKhu: selectedMaKhu,
      tuNgay,
      denNgay,
      phuongThuc: selectedPhuongThuc,
      ketQua: selectedKetQua,
      keyword: debouncedKeyword,
    };
    appliedFiltersRef.current = nextFilters;
    initializedRef.current = false;
    fetchLichSu(nextFilters, false);
  }, [
    selectedMaKhu,
    selectedPhuongThuc,
    selectedKetQua,
    tuNgay,
    denNgay,
    debouncedKeyword,
    fetchLichSu,
  ]);

  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") {
        fetchLichSu(undefined, true);
      }
    }, AUTO_REFRESH_MS);

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        fetchLichSu(undefined, true);
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [fetchLichSu]);

  const handleDismissAlert = async (alertId: number) => {
    try {
      setDismissingAlertId(alertId);
      await theRaVaoService.anCanhBaoAnNinh(alertId);
      setCanhBaoList((prev) => prev.filter((item) => item.id !== alertId));
      knownAlertIdsRef.current.delete(alertId);
    } catch (err: unknown) {
      showError(
        err instanceof Error ? err.message : "Không thể ẩn cảnh báo lúc này."
      );
    } finally {
      setDismissingAlertId(null);
    }
  };

  const handleQuetNfcMoCong = async () => {
    const abortController = new AbortController();
    nfcAbortRef.current = abortController;

    try {
      setNfcState("scanning");
      const { code } = await readNfcDoorTag(25000, abortController.signal);

      setNfcState("verifying");
      const res = await theRaVaoService.moCuaBangNFC(code);
      showSuccess(res.message || "Xác thực thành công! Cổng đang mở...");
      await fetchLichSu(undefined, true);
    } catch (err: unknown) {
      if (err instanceof Error && err.message === "ABORTED_BY_USER") {
        return;
      }
      showError(
        err instanceof Error ? err.message : "Không thể mở cổng bằng NFC."
      );
    } finally {
      nfcAbortRef.current = null;
      setNfcState("idle");
    }
  };

  const handleHuyQuetNfc = () => {
    nfcAbortRef.current?.abort();
    setNfcState("idle");
  };

  const handleClearFilter = () => {
    setTuNgay("");
    setDenNgay("");
    setSelectedPhuongThuc("");
    setSelectedKetQua("");
    setKeyword("");
    setDebouncedKeyword("");
  };

  const hasActiveFilter = Boolean(
    tuNgay || denNgay || keyword || selectedPhuongThuc || selectedKetQua
  );

  return (
    <div className="min-h-screen flex flex-col bg-white text-slate-900">
      <QuanLyHeader user={user} />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              {isChuTro
                ? "Quản Lý Ra Vào (Toàn Hệ Thống)"
                : "Quản Lý Ra Vào (Cơ Sở Phụ Trách)"}
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              Theo dõi toàn bộ nhật ký mở cửa (Thẻ RFID, Mật khẩu PIN, NFC điện thoại, Điều khiển từ xa) và cảnh báo an ninh trực tiếp.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Link
              href="/chuTro/khuTro"
              className="inline-flex items-center justify-center px-4 py-2.5 rounded-full bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 text-xs font-bold transition no-underline"
            >
              Điều khiển cổng &amp; Giờ khóa
            </Link>
            <Link
              href="/chuTro/theRaVao/danhSach"
              className="inline-flex items-center justify-center px-5 py-2.5 rounded-full bg-[#00FFCC] hover:bg-[#00e6b8] text-slate-900 border border-teal-300 text-xs font-bold shadow-xs transition no-underline"
            >
              Danh sách thẻ ra vào
            </Link>
          </div>
        </div>

        {/* CẢNH BÁO AN NINH CỔNG */}
        {canhBaoList.length > 0 && (
          <section className="rounded-2xl border-2 border-red-300 bg-red-50/80 p-4 sm:p-5 space-y-3 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="inline-flex h-2.5 w-2.5 rounded-full bg-red-600 animate-ping" />
                <h2 className="text-sm sm:text-base font-extrabold text-red-900">
                  Cảnh báo an ninh cổng ({canhBaoList.length})
                </h2>
              </div>
              <span className="text-[11px] font-semibold text-red-700">
                Tự động đồng bộ từ thiết bị IoT
              </span>
            </div>

            <div className="space-y-2.5">
              {canhBaoList.map((cb) => {
                const remainMs = new Date(cb.khoaDen).getTime() - nowMs;
                const isLockActive = remainMs > 0;
                const isCardAlert = cb.loaiCanhBao === "QUET_THE_SAI_LIEN_TUC";
                const isNew = newAlertIds.includes(cb.id);

                return (
                  <div
                    key={cb.id}
                    className={`rounded-xl border p-3.5 sm:p-4 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-all ${
                      isNew
                        ? "border-red-500 ring-2 ring-red-300"
                        : "border-red-200"
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                            isCardAlert
                              ? "bg-red-100 text-red-800 border-red-200"
                              : "bg-amber-100 text-amber-900 border-amber-300"
                          }`}
                        >
                          {isCardAlert
                            ? `Sai thẻ ${cb.soLanSai} lần`
                            : `Sai mật khẩu ${cb.soLanSai} lần`}
                        </span>

                        <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 text-[11px] font-bold">
                          {cb.tenKhu}
                        </span>

                        {isLockActive ? (
                          <span className="px-2.5 py-0.5 rounded-full bg-red-600 text-white text-[11px] font-mono font-bold">
                            {isCardAlert ? "Khóa đầu đọc thẻ" : "Khóa bàn phím"}:{" "}
                            {formatCountdown(remainMs)}
                          </span>
                        ) : (
                          <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-semibold">
                            Đã mở khóa lại thiết bị
                          </span>
                        )}
                      </div>

                      <p className="text-xs sm:text-sm font-bold text-slate-900">
                        {cb.tieuDe}
                      </p>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        {cb.noiDung}
                      </p>
                      <p className="text-[11px] text-slate-400 font-medium">
                        Ghi nhận lúc: {formatDateTimeVN(cb.thoiGian)}
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={dismissingAlertId === cb.id}
                      onClick={() => handleDismissAlert(cb.id)}
                      className="px-3.5 py-2 rounded-xl bg-white hover:bg-red-50 text-red-700 border border-red-200 text-xs font-bold shrink-0 self-start sm:self-center cursor-pointer disabled:opacity-50 transition"
                    >
                      {dismissingAlertId === cb.id
                        ? "Đang ẩn..."
                        : "Đã kiểm tra"}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* MỞ CỔNG NHANH BẰNG NFC TRÊN ĐIỆN THOẠI */}
        <section className="p-5 sm:p-6 rounded-2xl border-2 border-teal-300 bg-gradient-to-br from-white via-teal-50/50 to-[#00FFCC]/15 text-slate-900 shadow-2xs">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full bg-[#00FFCC] text-slate-900 border border-teal-300 text-[11px] font-bold">
                  Mở cổng không cần thẻ
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-white text-slate-600 border border-slate-200 text-[11px] font-semibold">
                  {isChuTro
                    ? "Áp dụng tất cả cơ sở"
                    : "Áp dụng cơ sở phụ trách"}
                </span>
              </div>

              <h2 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
                Chạm NFC để mở cổng ngay
              </h2>

              <p className="text-xs text-slate-600 leading-relaxed max-w-xl">
                {nfcState === "scanning"
                  ? "Đang bật cảm biến NFC... Hãy đưa mặt lưng điện thoại chạm sát vào thẻ NFC gắn trên cổng trong 1–2 giây."
                  : nfcState === "verifying"
                    ? "Đã đọc thẻ cổng! Đang xác thực quyền ra vào và gửi lệnh mở khóa..."
                    : "Bấm nút bên cạnh rồi áp mặt lưng điện thoại vào thẻ NFC gắn tại cổng khu trọ để mở cửa."}
              </p>

              {!nfcSupported && (
                <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 inline-block">
                  Trình duyệt hiện tại chưa hỗ trợ Web NFC. Hãy mở trang này bằng{" "}
                  <b>Google Chrome trên điện thoại Android</b> và bật NFC.
                </p>
              )}
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
              {nfcState === "scanning" ? (
                <>
                  <div className="px-5 py-3.5 rounded-xl bg-amber-100 border border-amber-300 text-amber-900 text-sm font-bold text-center animate-pulse flex items-center justify-center gap-2">
                    <span>Đưa điện thoại chạm thẻ...</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleHuyQuetNfc}
                    className="px-4 py-3.5 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-xs font-bold cursor-pointer transition"
                  >
                    Hủy
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  disabled={nfcState === "verifying"}
                  onClick={handleQuetNfcMoCong}
                  className="w-full sm:w-auto px-6 py-3.5 rounded-xl bg-[#00FFCC] hover:bg-[#00e6b8] active:scale-[0.99] text-slate-900 border border-teal-300 text-sm font-bold shadow-xs transition flex items-center justify-center gap-2.5 cursor-pointer disabled:bg-slate-100 disabled:text-slate-400 disabled:border-slate-200 disabled:cursor-not-allowed"
                >
                  <svg
                    width="20"
                    height="20"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M6 8.32a7.43 7.43 0 0 1 0 7.36" />
                    <path d="M9.46 6.21a11.76 11.76 0 0 1 0 11.58" />
                    <path d="M12.91 4.1a15.91 15.91 0 0 1 .01 15.8" />
                    <path d="M16.37 2a20.16 20.16 0 0 1 0 20" />
                  </svg>
                  <span>
                    {nfcState === "verifying"
                      ? "Đang mở cổng..."
                      : "Quét NFC mở cổng"}
                  </span>
                </button>
              )}
            </div>
          </div>
        </section>

        {(isChuTro || khuTroList.length > 1) && khuTroList.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {isChuTro && (
              <button
                type="button"
                onClick={() => setSelectedMaKhu("")}
                className={`px-4 py-2 rounded-full text-xs font-bold transition cursor-pointer ${
                  selectedMaKhu === ""
                    ? "bg-[#00FFCC] text-slate-900 border border-teal-300"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200 border border-transparent"
                }`}
              >
                Tất cả cơ sở ({khuTroList.length})
              </button>
            )}
            {khuTroList.map((khu) => (
              <button
                key={khu.MaKhu}
                type="button"
                onClick={() => setSelectedMaKhu(String(khu.MaKhu))}
                className={`px-4 py-2 rounded-full text-xs font-bold transition cursor-pointer ${
                  selectedMaKhu === String(khu.MaKhu)
                    ? "bg-[#00FFCC] text-slate-900 border border-teal-300"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200 border border-transparent"
                }`}
              >
                {khu.TenKhu}
              </button>
            ))}
          </div>
        )}

        {/* Bộ lọc tự động: Lọc ngay khi chọn / nhập */}
        <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end w-full">
          <div className={hasActiveFilter ? "lg:col-span-3" : "lg:col-span-4"}>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Tìm kiếm
            </label>
            <input
              type="search"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="Tên người mở, phòng, chi tiết..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-[#00FFCC]"
            />
          </div>

          <div className="lg:col-span-2">
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Phương thức
            </label>
            <select
              value={selectedPhuongThuc}
              onChange={(e) => setSelectedPhuongThuc(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold cursor-pointer"
            >
              <option value="">Tất cả phương thức</option>
              <option value="RFID">Thẻ từ RFID</option>
              <option value="NFC">NFC điện thoại</option>
              <option value="PIN">Mật khẩu PIN</option>
              <option value="PIN_Offline">PIN (Offline)</option>
              <option value="RemoteWeb">Điều khiển Web</option>
            </select>
          </div>

          <div className="lg:col-span-2">
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Kết quả
            </label>
            <select
              value={selectedKetQua}
              onChange={(e) => setSelectedKetQua(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold cursor-pointer"
            >
              <option value="">Tất cả kết quả</option>
              <option value="ThanhCong">Thành công</option>
              <option value="ThatBai">Bị chặn / Thất bại</option>
            </select>
          </div>

          <div className="lg:col-span-2">
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Từ ngày
            </label>
            <input
              type="date"
              value={tuNgay}
              onChange={(e) => setTuNgay(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-bold cursor-pointer"
            />
          </div>

          <div className="lg:col-span-2">
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Đến ngày
            </label>
            <input
              type="date"
              value={denNgay}
              onChange={(e) => setDenNgay(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-bold cursor-pointer"
            />
          </div>

          {hasActiveFilter && (
            <div className="lg:col-span-1">
              <button
                type="button"
                onClick={handleClearFilter}
                title="Xóa bộ lọc"
                className="w-full px-3 py-2.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-xs font-bold cursor-pointer whitespace-nowrap transition"
              >
                Xóa lọc
              </button>
            </div>
          )}
        </div>

        {loading ? (
          <div className="py-16 text-center text-slate-500 text-sm">
            Đang tải lịch sử ra vào...
          </div>
        ) : lichSu.length === 0 ? (
          <div className="p-12 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-300 text-sm text-slate-600">
            Chưa có lượt ra vào nào được ghi nhận phù hợp bộ lọc.
          </div>
        ) : (
          <>
            {/* Mobile Cards */}
            <div className="grid grid-cols-1 gap-3 md:hidden">
              {lichSu.map((ls) => {
                const isNew = newLogIds.includes(ls.MaLS);
                const isFailed = ls.KetQua === "ThatBai";
                const { dateLabel, timeLabel } = extractScanDateAndTime(ls);
                return (
                  <div
                    key={ls.MaLS}
                    className={`p-4 rounded-2xl border space-y-2 transition-colors duration-700 ${
                      isNew
                        ? "border-emerald-400 bg-emerald-50"
                        : isFailed
                          ? "border-rose-200 bg-rose-50/40"
                          : "border-slate-200 bg-white"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-0.5">
                        <p className="font-bold text-slate-900 text-sm">
                          {ls.HoTen}
                        </p>
                        <p className="text-xs text-slate-500">
                          {ls.TenPhong || "—"} • {ls.TenKhu || "—"}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-mono font-bold text-teal-700 text-sm">
                          {timeLabel}
                        </p>
                        <p className="text-xs text-slate-500">{dateLabel}</p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {renderMethodBadge(ls.PhuongThuc)}
                      {renderResultBadge(ls.KetQua)}
                    </div>

                    {ls.LyDo && (
                      <p className="text-xs text-slate-600 leading-relaxed pt-1 border-t border-slate-100">
                        {ls.LyDo}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto rounded-2xl border border-slate-200 bg-white">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-xs uppercase">
                    <th className="py-3.5 px-4 font-bold">Thời Gian</th>
                    <th className="py-3.5 px-4 font-bold">Người Thực Hiện</th>
                    <th className="py-3.5 px-4 font-bold">Phương Thức</th>
                    <th className="py-3.5 px-4 font-bold">Kết Quả</th>
                    <th className="py-3.5 px-4 font-bold">Cơ Sở / Phòng</th>
                    <th className="py-3.5 px-4 font-bold">Chi Tiết / Lý Do</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-xs">
                  {lichSu.map((ls) => {
                    const isNew = newLogIds.includes(ls.MaLS);
                    const isFailed = ls.KetQua === "ThatBai";
                    const { dateLabel, timeLabel } = extractScanDateAndTime(ls);
                    return (
                      <tr
                        key={ls.MaLS}
                        className={`transition-colors duration-700 ${
                          isNew
                            ? "bg-emerald-50"
                            : isFailed
                              ? "bg-rose-50/40 hover:bg-rose-50/70"
                              : "hover:bg-slate-50/80"
                        }`}
                      >
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="font-mono font-bold text-teal-700">
                            {timeLabel}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {dateLabel}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 font-bold text-slate-900">
                          {ls.HoTen}
                        </td>
                        <td className="py-3.5 px-4">
                          {renderMethodBadge(ls.PhuongThuc)}
                        </td>
                        <td className="py-3.5 px-4">
                          {renderResultBadge(ls.KetQua)}
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-semibold text-slate-800">
                            {ls.TenKhu || "—"}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {ls.TenPhong || "—"}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-slate-600 max-w-xs">
                          {ls.LyDo || "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </main>
    </div>
  );
}

export default function QuanLyRaVaoPage() {
  return (
    <ProtectedRoute allowedRoles={["ChuTro", "QuanLy"]}>
      {(user) => <LichSuRaVaoContent user={user} />}
    </ProtectedRoute>
  );
}