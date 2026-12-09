// client/src/app/chuTro/tamTru/[maCTHDT]/page.tsx
"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import ProtectedRoute from "@/components/common/ProtectedRoute";
import QuanLyHeader from "@/components/layout/QuanLyHeader";
import { useAlertModal } from "@/components/common/AlertModalProvider";
import {
  LichSuHoSoTamTruItem,
  TamTruItem,
  tamTruService,
} from "@/services/tamTru.service";

const formatDateVN = (dateStr?: string | null) => {
  if (!dateStr) return "—";
  const parts = dateStr.slice(0, 10).split("-");
  return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : dateStr;
};

const formatDateTimeVN = (isoStr?: string | null) => {
  if (!isoStr) return "—";
  const dt = new Date(isoStr);
  if (Number.isNaN(dt.getTime())) return isoStr;
  return dt.toLocaleString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const getTodayLocalYMD = () => {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
};

const addMonthsYMD = (baseDateStr: string, months: number) => {
  const clean = (baseDateStr || getTodayLocalYMD()).slice(0, 10);
  const [y, m, d] = clean.split("-").map(Number);
  if (!y || !m || !d) return getTodayLocalYMD();
  const target = new Date(y, m - 1 + months, 1);
  const maxDay = new Date(
    target.getFullYear(),
    target.getMonth() + 1,
    0
  ).getDate();
  target.setDate(Math.min(d, maxDay));
  return `${target.getFullYear()}-${String(target.getMonth() + 1).padStart(
    2,
    "0"
  )}-${String(target.getDate()).padStart(2, "0")}`;
};

const getHoSoStatusBadge = (status: string) => {
  switch (status) {
    case "DaDangKy":
      return {
        text: "Đã đăng ký",
        cls: "bg-emerald-100 text-emerald-800 border-emerald-200",
      };
    case "DaGiaHan":
      return {
        text: "Đã gia hạn",
        cls: "bg-teal-100 text-teal-800 border-teal-200",
      };
    case "DangCho":
      return {
        text: "Đang chờ duyệt",
        cls: "bg-amber-100 text-amber-800 border-amber-200",
      };
    case "CanCapNhat":
      return {
        text: "Cần cập nhật CT01",
        cls: "bg-orange-100 text-orange-800 border-orange-300",
      };
    case "CanXoaTamTru":
      return {
        text: "Cần xóa tạm trú",
        cls: "bg-rose-600 text-white border-rose-600",
      };
    case "HetHan":
      return {
        text: "Hết hạn",
        cls: "bg-rose-100 text-rose-700 border-rose-200",
      };
    case "DaChuyenTiep":
      return {
        text: "Đã chuyển tiếp",
        cls: "bg-sky-100 text-sky-800 border-sky-200",
      };
    case "DaHuyTamTru":
    case "DaHuy":
      return {
        text: "Đã xóa tạm trú",
        cls: "bg-slate-200 text-slate-700 border-slate-300",
      };
    case "DaKetThuc":
      return {
        text: "Đã kết thúc",
        cls: "bg-slate-100 text-slate-600 border-slate-200",
      };
    default:
      return {
        text: "Chưa đăng ký",
        cls: "bg-rose-50 text-rose-700 border-rose-200",
      };
  }
};

export default function ChiTietTamTruPage() {
  const params = useParams();
  const router = useRouter();
  const { showSuccess, showError, showConfirm } = useAlertModal();

  const maCTHDT = Number(params?.maCTHDT || 0);

  const [thongTin, setThongTin] = useState<TamTruItem | null>(null);
  const [lichSu, setLichSu] = useState<LichSuHoSoTamTruItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Form Xác nhận / Gia hạn / Cập nhật CT01
  const [ngayBD, setNgayBD] = useState("");
  const [ngayKT, setNgayKT] = useState("");
  const [hinhThuc, setHinhThuc] = useState<"TuLam" | "ChuTroLamGiup">(
    "ChuTroLamGiup"
  );
  const [ghiChu, setGhiChu] = useState("");
  const [ghiChuHuy, setGhiChuHuy] = useState("");

  const initForm = useCallback((item: TamTruItem) => {
    const today = getTodayLocalYMD();
    const mocSomNhat =
      item.NgayKyHopDong && item.NgayKyHopDong < item.NgayBDHopDong
        ? item.NgayKyHopDong
        : item.NgayBDHopDong;

    const defaultBD =
      item.NgayBDTamTru && !item.DaHetHanTamTru && !item.CanGiaHanTamTru
        ? item.NgayBDTamTru
        : today >= (mocSomNhat || "")
          ? today
          : item.NgayBDHopDong || today;

    const max24 = addMonthsYMD(defaultBD, 24);
    let defaultKT =
      item.NgayKTTamTru &&
      item.NgayKTTamTru >= today &&
      !item.CanGiaHanTamTru
        ? item.NgayKTTamTru
        : item.NgayKTHopDong && item.NgayKTHopDong > defaultBD
          ? item.NgayKTHopDong
          : addMonthsYMD(defaultBD, 12);
    if (defaultKT > max24) defaultKT = max24;

    setNgayBD(defaultBD);
    setNgayKT(defaultKT);
    setHinhThuc(
      item.HinhThucTamTru === "TuLam" ? "TuLam" : "ChuTroLamGiup"
    );
    setGhiChu("");
    setGhiChuHuy("");
  }, []);

  const loadData = useCallback(async () => {
    if (!Number.isInteger(maCTHDT) || maCTHDT <= 0) {
      showError("Mã hồ sơ cư trú không hợp lệ!");
      router.replace("/chuTro/tamTru");
      return;
    }
    try {
      setLoading(true);
      const res = await tamTruService.getLichSuHoSo(maCTHDT);
      setThongTin(res.data.thongTinCuTru);
      setLichSu(res.data.lichSu || []);
      initForm(res.data.thongTinCuTru);
    } catch (err: unknown) {
      showError(
        err instanceof Error
          ? err.message
          : "Không thể tải chi tiết hồ sơ tạm trú."
      );
      router.replace("/chuTro/tamTru");
    } finally {
      setLoading(false);
    }
  }, [maCTHDT, initForm, router, showError]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const copyText = (label: string, val?: string) => {
    if (!val) return;
    navigator.clipboard.writeText(val);
    showSuccess(`Đã copy ${label}: ${val}`, "Đã sao chép", 1.1);
  };

  const handleSaveXacNhan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!thongTin) return;

    const today = getTodayLocalYMD();
    const max24 = addMonthsYMD(ngayBD, 24);

    if (ngayKT <= ngayBD) {
      showError("Ngày hết hạn tạm trú phải lớn hơn ngày bắt đầu.");
      return;
    }
    if (ngayKT < today) {
      showError("Ngày hết hạn tạm trú không được nhỏ hơn ngày hôm nay.");
      return;
    }
    if (ngayKT > max24) {
      showError(
        `Thời hạn tạm trú tối đa là 24 tháng (đến ${formatDateVN(max24)}) theo Luật Cư trú 2020.`
      );
      return;
    }

    try {
      setSaving(true);
      const res = await tamTruService.xacNhanDaTamTru({
        maCTHDT: thongTin.MaCTHDT,
        maHDT: thongTin.MaHDT,
        maND: thongTin.MaND,
        ngayBDTamTru: ngayBD,
        ngayKTTamTru: ngayKT,
        hinhThuc,
        ghiChu: ghiChu.trim() || undefined,
      });
      showSuccess(res.message, "Thành công", 1.5);
      await loadData();
    } catch (err: unknown) {
      showError(
        err instanceof Error ? err.message : "Không thể xác nhận tạm trú."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleXacNhanXoaTamTru = () => {
    if (!thongTin) return;
    showConfirm(
      `Xác nhận đã hoàn tất xóa tạm trú trên VNeID/Dịch vụ công cho ${thongTin.HoTen} tại phòng ${thongTin.TenPhong} (HĐ #${thongTin.MaHDT})?`,
      "Xác nhận đã xóa tạm trú",
      async () => {
        try {
          setSaving(true);
          const res = await tamTruService.xacNhanDaHuy({
            maCTHDT: thongTin.MaCTHDT,
            maHDT: thongTin.MaHDT,
            maND: thongTin.MaND,
            ghiChu: ghiChuHuy.trim() || undefined,
          });
          showSuccess(res.message, "Thành công", 1.5);
          await loadData();
        } catch (err: unknown) {
          showError(
            err instanceof Error
              ? err.message
              : "Không thể xác nhận xóa tạm trú."
          );
        } finally {
          setSaving(false);
        }
      }
    );
  };

  const dangCoTamTru = Boolean(
    thongTin && ["DaDangKy", "DaGiaHan"].includes(thongTin.TamTru)
  );
  const coTheXacNhan = Boolean(
    thongTin &&
      thongTin.HopDongDangHieuLuc &&
      !thongTin.DaChuyenTiep &&
      !["DaHuy", "DaHuyTamTru"].includes(thongTin.TamTru)
  );
  const coTheXoaTamTru = Boolean(
    thongTin &&
      !thongTin.DaChuyenTiep &&
      (thongTin.CanHuyTamTru || (dangCoTamTru && !thongTin.DaHetHanTamTru))
  );

  return (
    <ProtectedRoute allowedRoles={["ChuTro", "QuanLy"]}>
      {(user) => (
        <div className="min-h-screen bg-[#F8FAFC] text-slate-900">
          <QuanLyHeader user={user} />

          <main className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
            {/* Thanh quay lại */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Link
                href="/chuTro/tamTru"
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 no-underline"
              >
                ← Quay lại Quản lý Tạm trú
              </Link>
              {thongTin && (
                <Link
                  href={`/chuTro/hopDong/chiTiet?id=${thongTin.MaHDT}`}
                  className="inline-flex items-center gap-1.5 rounded-full border border-teal-200 bg-teal-50 px-4 py-2 text-xs font-bold text-teal-800 hover:bg-teal-100 no-underline"
                >
                  Xem Hợp đồng #{thongTin.MaHDT} →
                </Link>
              )}
            </div>

            {loading || !thongTin ? (
              <div className="bg-white border border-slate-200 rounded-3xl p-10 text-center text-sm font-semibold text-slate-500">
                Đang tải hồ sơ tạm trú #{maCTHDT}...
              </div>
            ) : (
              <>
                {/* 1. Thẻ thông tin nhân khẩu & cư trú */}
                <div className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-6 shadow-xs space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                    <div>
                      <p className="text-xs font-semibold text-slate-500">
                        Hồ sơ cư trú #{thongTin.MaCTHDT} • Hợp đồng #
                        {thongTin.MaHDT}
                      </p>
                      <h1 className="text-xl sm:text-2xl font-bold text-slate-900 mt-0.5">
                        {thongTin.HoTen}
                      </h1>
                      <p className="text-xs text-slate-600 mt-1">
                        <strong>{thongTin.TenPhong}</strong> ({thongTin.TenKhu})
                        •{" "}
                        {thongTin.VaiTro === "DaiDien"
                          ? "Người đại diện (Chủ hộ tạm trú)"
                          : "Thành viên ở ghép"}
                      </p>
                    </div>
                    <span
                      className={`px-3 py-1 rounded-full text-xs font-bold border ${
                        getHoSoStatusBadge(thongTin.TamTru).cls
                      }`}
                    >
                      {getHoSoStatusBadge(thongTin.TamTru).text}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                    <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
                      <span className="text-slate-500 block">
                        Số CCCD / ĐDCN
                      </span>
                      <div className="mt-1 flex items-center justify-between gap-2">
                        <strong className="text-sm text-slate-900">
                          {thongTin.CCCD || "Chưa cập nhật"}
                        </strong>
                        {thongTin.CCCD && (
                          <button
                            type="button"
                            onClick={() => copyText("CCCD", thongTin.CCCD)}
                            className="px-2 py-0.5 rounded bg-slate-200 hover:bg-[#00FFCC] text-[11px] font-bold text-slate-800 cursor-pointer"
                          >
                            Copy
                          </button>
                        )}
                      </div>
                      {thongTin.NgayCap && (
                        <span className="mt-1 block text-[11px] text-slate-500">
                          Cấp ngày: {formatDateVN(thongTin.NgayCap)}
                        </span>
                      )}
                    </div>

                    <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
                      <span className="text-slate-500 block">
                        Liên hệ & Thời gian cư trú
                      </span>
                      <strong className="mt-1 block text-sm text-slate-900">
                        SĐT: {thongTin.SDT || "—"}
                      </strong>
                      <span className="mt-1 block text-[11px] text-slate-600">
                        Vào: {formatDateVN(thongTin.NgayVao)}
                        {thongTin.NgayDi
                          ? ` • Rời đi: ${formatDateVN(thongTin.NgayDi)}`
                          : " • Đang cư trú"}
                      </span>
                    </div>

                    <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
                      <span className="text-slate-500 block">
                        Địa chỉ cơ sở (Khai báo VNeID)
                      </span>
                      <div className="mt-1 flex items-start justify-between gap-2">
                        <strong className="text-xs text-slate-900 leading-snug">
                          {thongTin.DiaChiKhu}
                        </strong>
                        <button
                          type="button"
                          onClick={() =>
                            copyText("Địa chỉ trọ", thongTin.DiaChiKhu)
                          }
                          className="px-2 py-0.5 rounded bg-slate-200 hover:bg-[#00FFCC] text-[11px] font-bold text-slate-800 cursor-pointer shrink-0"
                        >
                          Copy
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* 2. Khối thao tác xử lý (Mobile-First) */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  {/* Cột trái: Form Xác nhận / Gia hạn / Xóa tạm trú */}
                  <div className="lg:col-span-6 space-y-4">
                    {coTheXacNhan && (
                      <form
                        onSubmit={handleSaveXacNhan}
                        className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-6 shadow-xs space-y-4"
                      >
                        <div>
                          <h2 className="text-base font-bold text-slate-900">
                            {thongTin.CanCapNhatChuHo
                              ? "Xác nhận cập nhật chủ hộ tạm trú (CT01)"
                              : thongTin.CanGiaHanTamTru ||
                                  thongTin.CoTamTruKyTruoc ||
                                  dangCoTamTru
                                ? "Xác nhận gia hạn / lưu đợt tạm trú mới"
                                : "Xác nhận hoàn tất đăng ký tạm trú"}
                          </h2>
                          <p className="text-xs text-slate-500 mt-1">
                            Khi gia hạn sang kỳ mới, hệ thống tự đóng đợt cũ
                            trên bảng <code>HoSoTamTru</code> để lưu trọn lịch
                            sử pháp lý (không ghi đè).
                          </p>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-xs font-bold text-slate-700 mb-1">
                              Ngày bắt đầu tạm trú *
                            </label>
                            <input
                              type="date"
                              required
                              min={
                                thongTin.NgayKyHopDong &&
                                thongTin.NgayKyHopDong < thongTin.NgayBDHopDong
                                  ? thongTin.NgayKyHopDong
                                  : thongTin.NgayBDHopDong
                              }
                              value={ngayBD}
                              onChange={(e) => setNgayBD(e.target.value)}
                              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                            />
                          </div>

                          <div>
                            <label className="block text-xs font-bold text-slate-700 mb-1">
                              Ngày hết hạn (tối đa 24 tháng) *
                            </label>
                            <input
                              type="date"
                              required
                              min={ngayBD || getTodayLocalYMD()}
                              max={
                                ngayBD ? addMonthsYMD(ngayBD, 24) : undefined
                              }
                              value={ngayKT}
                              onChange={(e) => setNgayKT(e.target.value)}
                              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                            />
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          {[
                            { label: "+6 tháng", m: 6 },
                            { label: "+1 năm", m: 12 },
                            { label: "+2 năm", m: 24 },
                          ].map((opt) => (
                            <button
                              key={opt.m}
                              type="button"
                              onClick={() =>
                                setNgayKT(addMonthsYMD(ngayBD, opt.m))
                              }
                              className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-[#00FFCC]/40 text-xs font-bold text-slate-700 cursor-pointer"
                            >
                              {opt.label}
                            </button>
                          ))}
                          {thongTin.NgayKTHopDong && (
                            <button
                              type="button"
                              onClick={() =>
                                setNgayKT(thongTin.NgayKTHopDong)
                              }
                              className="px-2.5 py-1 rounded-lg bg-teal-50 border border-teal-200 hover:bg-teal-100 text-xs font-bold text-teal-800 cursor-pointer"
                            >
                              Theo hạn HĐ ({formatDateVN(thongTin.NgayKTHopDong)}
                              )
                            </button>
                          )}
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1">
                            Hình thức thực hiện
                          </label>
                          <select
                            value={hinhThuc}
                            onChange={(e) =>
                              setHinhThuc(
                                e.target.value as "TuLam" | "ChuTroLamGiup"
                              )
                            }
                            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
                          >
                            <option value="ChuTroLamGiup">
                              Chủ trọ / Quản lý làm giúp
                            </option>
                            <option value="TuLam">
                              Khách thuê tự làm trên VNeID
                            </option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1">
                            Ghi chú hồ sơ (không bắt buộc)
                          </label>
                          <textarea
                            rows={2}
                            maxLength={500}
                            value={ghiChu}
                            onChange={(e) => setGhiChu(e.target.value)}
                            placeholder="VD: Đã duyệt trên VNeID / Mã hồ sơ dịch vụ công..."
                            className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                          />
                        </div>

                        <button
                          type="submit"
                          disabled={saving}
                          className="w-full py-2.5 rounded-full bg-[#00FFCC] hover:bg-[#00e6b8] text-slate-900 text-xs font-bold shadow-xs cursor-pointer disabled:opacity-60"
                        >
                          {saving ? "Đang lưu..." : "Lưu xác nhận tạm trú"}
                        </button>
                      </form>
                    )}

                    {coTheXoaTamTru && (
                      <div className="bg-white border border-rose-200 rounded-3xl p-5 sm:p-6 shadow-xs space-y-3">
                        <h2 className="text-base font-bold text-rose-700">
                          Xác nhận đã xóa đăng ký tạm trú
                        </h2>
                        <p className="text-xs text-slate-600">
                          Sau khi đã xóa tạm trú của khách trên VNeID/Cổng dịch
                          vụ công, bấm xác nhận bên dưới để chốt hồ sơ sang{" "}
                          <strong>Đã xóa tạm trú (DaHuyTamTru)</strong>.
                        </p>
                        <input
                          type="text"
                          maxLength={500}
                          value={ghiChuHuy}
                          onChange={(e) => setGhiChuHuy(e.target.value)}
                          placeholder="Ghi chú xác nhận xóa (tùy chọn)..."
                          className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-xs"
                        />
                        <button
                          type="button"
                          disabled={saving}
                          onClick={handleXacNhanXoaTamTru}
                          className="w-full py-2.5 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                        >
                          {saving
                            ? "Đang cập nhật..."
                            : "Xác nhận đã xóa tạm trú"}
                        </button>
                      </div>
                    )}

                    {!coTheXacNhan && !coTheXoaTamTru && (
                      <div className="bg-white border border-slate-200 rounded-3xl p-5 text-xs text-slate-600">
                        Hồ sơ cư trú này hiện đã đóng (
                        <strong>
                          {getHoSoStatusBadge(thongTin.TamTru).text}
                        </strong>
                        ). Bạn có thể đối chiếu đầy đủ lịch sử từng đợt ở cột
                        bên cạnh.
                      </div>
                    )}
                  </div>

                  {/* Cột phải: Dòng thời gian lịch sử nhiều đợt HoSoTamTru */}
                  <div className="lg:col-span-6 bg-white border border-slate-200 rounded-3xl p-5 sm:p-6 shadow-xs space-y-4">
                    <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
                      <h2 className="text-base font-bold text-slate-900">
                        Lịch sử các đợt hồ sơ tạm trú ({lichSu.length})
                      </h2>
                      <span className="text-[11px] font-semibold text-slate-500">
                        Bảng HoSoTamTru
                      </span>
                    </div>

                    {lichSu.length === 0 ? (
                      <p className="text-xs text-slate-500 py-6 text-center">
                        Chưa có bản ghi lịch sử nào cho lượt cư trú này.
                      </p>
                    ) : (
                      <div className="space-y-3">
                        {lichSu.map((dot, idx) => {
                          const badge = getHoSoStatusBadge(dot.TrangThai);
                          return (
                            <div
                              key={dot.MaHSTT}
                              className={`rounded-2xl border p-4 space-y-2 ${
                                dot.DangMo
                                  ? "border-teal-300 bg-teal-50/40"
                                  : "border-slate-200 bg-slate-50/60"
                              }`}
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-xs font-bold text-slate-800">
                                    Đợt #{lichSu.length - idx} (MaHSTT #
                                    {dot.MaHSTT})
                                  </span>
                                  {dot.DangMo && (
                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#00FFCC] text-slate-900">
                                      Hồ sơ hiện hành
                                    </span>
                                  )}
                                </div>
                                <span
                                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${badge.cls}`}
                                >
                                  {badge.text}
                                </span>
                              </div>

                              <div className="text-xs text-slate-700 space-y-1">
                                <p>
                                  Thời hạn:{" "}
                                  <strong>
                                    {dot.NgayBD && dot.NgayKT
                                      ? `${formatDateVN(dot.NgayBD)} → ${formatDateVN(
                                          dot.NgayKT
                                        )}`
                                      : "Chưa ghi nhận thời hạn"}
                                  </strong>
                                </p>
                                <p>
                                  Hình thức:{" "}
                                  <strong>
                                    {dot.HinhThuc === "TuLam"
                                      ? "Khách tự làm VNeID"
                                      : dot.HinhThuc === "ChuTroLamGiup"
                                        ? "Chủ trọ / Quản lý làm giúp"
                                        : "Chưa chọn"}
                                  </strong>
                                </p>
                                {dot.GhiChu && (
                                  <p className="text-slate-600 italic">
                                    Ghi chú: {dot.GhiChu}
                                  </p>
                                )}
                                <p className="text-[11px] text-slate-400">
                                  Cập nhật: {formatDateTimeVN(dot.UpdatedAt)}
                                </p>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </>
            )}
          </main>
        </div>
      )}
    </ProtectedRoute>
  );
}