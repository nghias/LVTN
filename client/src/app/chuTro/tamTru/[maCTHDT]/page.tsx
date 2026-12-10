// client/src/app/chuTro/tamTru/[maCTHDT]/page.tsx
"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import ProtectedRoute from "@/components/common/ProtectedRoute";
import QuanLyHeader from "@/components/layout/QuanLyHeader";
import { useAlertModal } from "@/components/common/AlertModalProvider";
import ToKhaiCT01Modal from "@/components/features/tamTru/ToKhaiCT01Modal";
import {
  LichSuHoSoTamTruItem,
  TamTruItem,
  ThanhVienTamTruCT01,
  tamTruService,
} from "@/services/tamTru.service";

const formatDateVN = (dateStr?: string | null) => {
  if (!dateStr) return "—";
  const parts = dateStr.slice(0, 10).split("-");
  return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : dateStr;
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
  const [thanhVienCungPhong, setThanhVienCungPhong] = useState<
    ThanhVienTamTruCT01[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [openCT01, setOpenCT01] = useState(false);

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

    const defaultBD = (
      item.NgayBDTamTru && !item.DaHetHanTamTru && !item.CanGiaHanTamTru
        ? item.NgayBDTamTru
        : today >= (mocSomNhat || "")
          ? today
          : item.NgayBDHopDong || today
    ).slice(0, 10);

    const max24 = addMonthsYMD(defaultBD, 24);
    let defaultKT =
      item.NgayKTTamTru &&
      item.NgayKTTamTru >= today &&
      !item.CanGiaHanTamTru
        ? item.NgayKTTamTru.slice(0, 10)
        : item.NgayKTHopDong && item.NgayKTHopDong > defaultBD
          ? item.NgayKTHopDong.slice(0, 10)
          : max24;
    if (defaultKT > max24) defaultKT = max24;

    setNgayBD(defaultBD);
    setNgayKT(defaultKT);
    setHinhThuc(item.HinhThucTamTru === "TuLam" ? "TuLam" : "ChuTroLamGiup");
    setGhiChu("");
    setGhiChuHuy("");
  }, []);

  const loadData = useCallback(async () => {
    if (!Number.isInteger(maCTHDT) || maCTHDT <= 0) {
      showError("Thông tin hồ sơ cư trú không hợp lệ!");
      router.replace("/chuTro/tamTru");
      return;
    }
    try {
      setLoading(true);
      const res = await tamTruService.getLichSuHoSo(maCTHDT);
      setThongTin(res.data.thongTinCuTru);
      setLichSu(res.data.lichSu || []);
      setThanhVienCungPhong(res.data.thanhVienCungPhong || []);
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

  const handleChangeNgayBD = (nextBD: string) => {
    setNgayBD(nextBD);
    if (!nextBD) return;
    const max24 = addMonthsYMD(nextBD, 24);
    if (!ngayKT || ngayKT <= nextBD || ngayKT > max24) {
      setNgayKT(max24);
    }
  };

  const handleSaveXacNhan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!thongTin) return;

    const today = getTodayLocalYMD();
    const max24 = addMonthsYMD(ngayBD, 24);
    const resolvedKT = ngayKT || max24;

    if (!ngayBD) {
      showError("Vui lòng chọn ngày bắt đầu tạm trú.");
      return;
    }
    if (resolvedKT <= ngayBD) {
      showError("Ngày hết hạn tạm trú phải lớn hơn ngày bắt đầu.");
      return;
    }
    if (resolvedKT < today) {
      showError("Ngày hết hạn tạm trú không được nhỏ hơn ngày hôm nay.");
      return;
    }
    if (resolvedKT > max24) {
      showError(
        `Thời hạn tạm trú tối đa là 24 tháng (đến ${formatDateVN(
          max24
        )}) theo Luật Cư trú 2020.`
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
        ngayKTTamTru: resolvedKT,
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
      thongTin.TamTru !== "DaHuyTamTru"
  );
  const coTheXoaTamTru = Boolean(
    thongTin &&
      !thongTin.DaChuyenTiep &&
      (thongTin.CanHuyTamTru || (dangCoTamTru && !thongTin.DaHetHanTamTru))
  );

  const max24FromBD = ngayBD ? addMonthsYMD(ngayBD, 24) : "";
  const hanHopDongHopLe =
    thongTin?.NgayKTHopDong &&
    ngayBD &&
    thongTin.NgayKTHopDong > ngayBD &&
    (!max24FromBD || thongTin.NgayKTHopDong <= max24FromBD);

  return (
    <ProtectedRoute allowedRoles={["ChuTro", "QuanLy"]}>
      {(user) => (
        <div className="min-h-screen bg-slate-50 text-slate-900">
          <QuanLyHeader user={user} />

          <main className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
            {/* Thanh quay lại & nút xuất CT01 */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Link
                href="/chuTro/tamTru"
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 no-underline hover:bg-slate-100"
              >
                ← Quay lại Quản lý Tạm trú
              </Link>
              {thongTin && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setOpenCT01(true)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-teal-300 bg-[#00FFCC] px-4 py-2 text-xs font-bold text-slate-900 shadow-2xs transition hover:bg-[#00e6b8]"
                  >
                    Xuất Tờ khai CT01
                  </button>
                  <Link
                    href={`/chuTro/hopDong/chiTiet?id=${thongTin.MaHDT}`}
                    className="inline-flex items-center gap-1.5 rounded-full border border-teal-200 bg-teal-50 px-4 py-2 text-xs font-bold text-teal-800 no-underline hover:bg-teal-100"
                  >
                    Xem Hợp đồng #{thongTin.MaHDT} →
                  </Link>
                </div>
              )}
            </div>

            {loading || !thongTin ? (
              <div className="rounded-3xl border border-slate-200 bg-white p-10 text-center text-sm font-semibold text-slate-500">
                Đang tải chi tiết hồ sơ tạm trú...
              </div>
            ) : (
              <>
                {/* 1. Thẻ thông tin nhân khẩu & cư trú */}
                <div className="space-y-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                    <div>
                      <p className="text-xs font-semibold text-slate-500">
                        Hồ sơ cư trú • Hợp đồng #{thongTin.MaHDT}
                      </p>
                      <h1 className="mt-0.5 text-xl font-bold text-slate-900 sm:text-2xl">
                        {thongTin.HoTen}
                      </h1>
                      <p className="mt-1 text-xs text-slate-600">
                        <strong>{thongTin.TenPhong}</strong> ({thongTin.TenKhu})
                        •{" "}
                        {thongTin.VaiTro === "DaiDien"
                          ? "Người đại diện (Chủ hộ tạm trú)"
                          : "Thành viên ở ghép"}
                      </p>
                    </div>
                    <span
                      className={`rounded-full border px-3 py-1 text-xs font-bold ${
                        getHoSoStatusBadge(thongTin.TamTru).cls
                      }`}
                    >
                      {getHoSoStatusBadge(thongTin.TamTru).text}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2 lg:grid-cols-3">
                    <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
                      <span className="block text-slate-500">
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
                            className="cursor-pointer rounded bg-slate-200 px-2 py-0.5 text-[11px] font-bold text-slate-800 hover:bg-[#00FFCC]"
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
                      <span className="block text-slate-500">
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
                      <span className="block text-slate-500">
                        Địa chỉ cơ sở (Khai báo VNeID)
                      </span>
                      <div className="mt-1 flex items-start justify-between gap-2">
                        <strong className="text-xs leading-snug text-slate-900">
                          {thongTin.DiaChiKhu}
                        </strong>
                        <button
                          type="button"
                          onClick={() =>
                            copyText("Địa chỉ trọ", thongTin.DiaChiKhu)
                          }
                          className="shrink-0 cursor-pointer rounded bg-slate-200 px-2 py-0.5 text-[11px] font-bold text-slate-800 hover:bg-[#00FFCC]"
                        >
                          Copy
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* 2. Khối thao tác xử lý */}
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                  {/* Cột trái: Form Xác nhận / Gia hạn / Xóa tạm trú */}
                  <div className="space-y-4 lg:col-span-6">
                    {coTheXacNhan && (
                      <form
                        onSubmit={handleSaveXacNhan}
                        className="space-y-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6"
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
                          <p className="mt-1 text-xs text-slate-500">
                            Khi gia hạn sang kỳ mới, hệ thống tự đóng đợt cũ vào
                            lịch sử hồ sơ tạm trú để lưu trọn lịch sử pháp lý
                            (không ghi đè).
                          </p>
                        </div>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <div>
                            <label className="mb-1 block text-xs font-bold text-slate-700">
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
                              onChange={(e) => handleChangeNgayBD(e.target.value)}
                              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                            />
                          </div>

                          <div>
                            <label className="mb-1 block text-xs font-bold text-slate-700">
                              Ngày hết hạn (tối đa 24 tháng) *
                            </label>
                            <input
                              type="date"
                              required
                              min={ngayBD || getTodayLocalYMD()}
                              max={max24FromBD || undefined}
                              value={ngayKT}
                              onChange={(e) => setNgayKT(e.target.value)}
                              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                            />
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => setNgayKT(addMonthsYMD(ngayBD, 24))}
                            className="cursor-pointer rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1 text-xs font-bold text-teal-900 hover:bg-teal-100"
                          >
                            Mặc định 2 năm (CT01)
                          </button>
                          {hanHopDongHopLe && (
                            <button
                              type="button"
                              onClick={() =>
                                setNgayKT(thongTin.NgayKTHopDong.slice(0, 10))
                              }
                              className="cursor-pointer rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
                            >
                              Theo hạn HĐ ({formatDateVN(thongTin.NgayKTHopDong)}
                              )
                            </button>
                          )}
                          {[
                            { label: "+1 năm", m: 12 },
                            { label: "+6 tháng", m: 6 },
                          ].map((opt) => (
                            <button
                              key={opt.m}
                              type="button"
                              onClick={() =>
                                setNgayKT(addMonthsYMD(ngayBD, opt.m))
                              }
                              className="cursor-pointer rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-[#00FFCC]/40"
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>

                        <div className="rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[11px] leading-relaxed text-slate-600">
                          Thời hạn tạm trú linh hoạt tối đa{" "}
                          <strong>2 năm (24 tháng)</strong>: có thể ghi khớp
                          thời hạn hợp đồng (VD: 1 năm) hoặc để mặc định 2 năm
                          theo tờ khai CT01. Nếu khách trả phòng sớm hơn ngày
                          hết hạn tạm trú, cần làm thủ tục{" "}
                          <strong>xóa/hủy tạm trú</strong>.
                        </div>

                        <div>
                          <label className="mb-1 block text-xs font-bold text-slate-700">
                            Hình thức thực hiện
                          </label>
                          <select
                            value={hinhThuc}
                            onChange={(e) =>
                              setHinhThuc(
                                e.target.value as "TuLam" | "ChuTroLamGiup"
                              )
                            }
                            className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm"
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
                          <label className="mb-1 block text-xs font-bold text-slate-700">
                            Ghi chú hồ sơ (không bắt buộc)
                          </label>
                          <textarea
                            rows={2}
                            maxLength={255}
                            value={ghiChu}
                            onChange={(e) => setGhiChu(e.target.value)}
                            placeholder="VD: Đã duyệt trên VNeID / Mã hồ sơ dịch vụ công..."
                            className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                          />
                        </div>

                        <button
                          type="submit"
                          disabled={saving}
                          className="w-full cursor-pointer rounded-full border border-teal-300 bg-[#00FFCC] py-2.5 text-xs font-bold text-slate-900 shadow-xs hover:bg-[#00e6b8] disabled:opacity-60"
                        >
                          {saving ? "Đang lưu..." : "Lưu xác nhận tạm trú"}
                        </button>
                      </form>
                    )}

                    {coTheXoaTamTru && (
                      <div className="space-y-3 rounded-3xl border border-rose-200 bg-white p-5 shadow-xs sm:p-6">
                        <h2 className="text-base font-bold text-rose-700">
                          Xác nhận đã xóa đăng ký tạm trú
                        </h2>
                        <p className="text-xs text-slate-600">
                          Sau khi đã làm thủ tục xóa tạm trú sớm của khách trên
                          VNeID/Cổng dịch vụ công, bấm xác nhận bên dưới để chốt
                          hồ sơ sang <strong>Đã xóa tạm trú</strong>.
                        </p>
                        <input
                          type="text"
                          maxLength={255}
                          value={ghiChuHuy}
                          onChange={(e) => setGhiChuHuy(e.target.value)}
                          placeholder="Ghi chú xác nhận xóa (tùy chọn)..."
                          className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-xs"
                        />
                        <button
                          type="button"
                          disabled={saving}
                          onClick={handleXacNhanXoaTamTru}
                          className="w-full cursor-pointer rounded-full bg-rose-600 py-2.5 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-60"
                        >
                          {saving
                            ? "Đang cập nhật..."
                            : "Xác nhận đã xóa tạm trú"}
                        </button>
                      </div>
                    )}

                    {!coTheXacNhan && !coTheXoaTamTru && (
                      <div className="rounded-3xl border border-slate-200 bg-white p-5 text-xs text-slate-600">
                        Hồ sơ cư trú này hiện đã đóng (
                        <strong>
                          {getHoSoStatusBadge(thongTin.TamTru).text}
                        </strong>
                        ). Bạn có thể đối chiếu đầy đủ lịch sử từng đợt ở cột
                        bên cạnh hoặc xuất lại Tờ khai CT01 khi cần.
                      </div>
                    )}
                  </div>

                  {/* Cột phải: Dòng thời gian lịch sử nhiều đợt tạm trú */}
                  <div className="space-y-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6 lg:col-span-6">
                    <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
                      <h2 className="text-base font-bold text-slate-900">
                        Lịch sử các đợt hồ sơ tạm trú ({lichSu.length})
                      </h2>
                      <span className="text-[11px] font-semibold text-slate-500">
                        Lưu lịch sử nhiều đợt
                      </span>
                    </div>

                    {lichSu.length === 0 ? (
                      <p className="py-6 text-center text-xs text-slate-500">
                        Chưa có bản ghi lịch sử nào cho lượt cư trú này.
                      </p>
                    ) : (
                      <div className="space-y-3">
                        {lichSu.map((dot, idx) => {
                          const badge = getHoSoStatusBadge(dot.TrangThai);
                          return (
                            <div
                              key={dot.MaHSTT}
                              className={`space-y-2 rounded-2xl border p-4 ${
                                dot.DangMo
                                  ? "border-teal-300 bg-teal-50/40"
                                  : "border-slate-200 bg-slate-50/60"
                              }`}
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-xs font-bold text-slate-800">
                                    Đợt #{lichSu.length - idx}
                                  </span>
                                  {dot.DangMo && (
                                    <span className="rounded-full border border-teal-300 bg-[#00FFCC] px-2 py-0.5 text-[10px] font-bold text-slate-900">
                                      Hồ sơ hiện hành
                                    </span>
                                  )}
                                </div>
                                <span
                                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${badge.cls}`}
                                >
                                  {badge.text}
                                </span>
                              </div>

                              <div className="space-y-1 text-xs text-slate-700">
                                <p>
                                  Thời hạn:{" "}
                                  <strong>
                                    {dot.NgayBD && dot.NgayKT
                                      ? `${formatDateVN(
                                          dot.NgayBD
                                        )} → ${formatDateVN(dot.NgayKT)}`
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
                                  <p className="italic text-slate-600">
                                    Ghi chú: {dot.GhiChu}
                                  </p>
                                )}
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

          <ToKhaiCT01Modal
            open={openCT01}
            thongTin={thongTin}
            thanhVienCungPhong={thanhVienCungPhong}
            onClose={() => setOpenCT01(false)}
          />
        </div>
      )}
    </ProtectedRoute>
  );
}