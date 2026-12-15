// client/src/app/chuTro/tamTru/page.tsx
"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import ProtectedRoute from "@/components/common/ProtectedRoute";
import QuanLyHeader from "@/components/layout/QuanLyHeader";
import { useAlertModal } from "@/components/common/AlertModalProvider";
import {
  tamTruService,
  TamTruItem,
  TamTruThongKe,
} from "@/services/tamTru.service";

const formatDateVN = (dateStr?: string | null) => {
  if (!dateStr) return "—";
  const parts = dateStr.slice(0, 10).split("-");
  return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : dateStr;
};

const getHopDongStatusText = (status: string, ngayKT: string) => {
  switch (status) {
    case "ChoHieuLuc":
      return { text: "Chờ hiệu lực", cls: "text-sky-700" };
    case "ConHieuLuc":
      return {
        text: `Còn hiệu lực (đến ${formatDateVN(ngayKT)})`,
        cls: "text-emerald-700",
      };
    case "DaThanhLy":
      return { text: "Đã thanh lý", cls: "text-slate-600" };
    case "DaChuyenPhong":
      return { text: "Đã chuyển phòng", cls: "text-indigo-700" };
    case "HetHan":
      return { text: "Hết hạn", cls: "text-amber-700" };
    case "DaHuy":
    default:
      return { text: "Đã hủy", cls: "text-rose-600" };
  }
};

export default function ChuTroTamTruPage() {
  const { showSuccess, showError, showConfirm } = useAlertModal();

  const [danhSach, setDanhSach] = useState<TamTruItem[]>([]);
  const [khuTroList, setKhuTroList] = useState<
    Array<{ MaKhu: number; TenKhu: string }>
  >([]);
  const [thongKe, setThongKe] = useState<TamTruThongKe>({
    tong: 0,
    canHuy: 0,
    canCapNhat: 0,
    dangCho: 0,
    chuaDangKy: 0,
    daDangKy: 0,
    sapHetHan: 0,
    hetHan: 0,
    daChuyenTiep: 0,
    daHuy: 0,
    daKetThuc: 0,
  });

  const [maKhu, setMaKhu] = useState("");
  const [trangThai, setTrangThai] = useState("");
  const [keyword, setKeyword] = useState("");
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const res = await tamTruService.getDanhSachQuanLy({
        maKhu,
        trangThai,
        keyword,
      });
      setDanhSach(res.data.danhSach || []);
      setKhuTroList(res.data.khuTroList || []);
      setThongKe(res.data.thongKe);
    } catch (err: unknown) {
      showError(
        err instanceof Error
          ? err.message
          : "Không thể tải danh sách tạm trú."
      );
    } finally {
      setLoading(false);
    }
  }, [maKhu, trangThai, keyword, showError]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleHuyTamTruNhanh = (item: TamTruItem) => {
    showConfirm(
      `Xác nhận đã hoàn tất xóa tạm trú trên VNeID/Dịch vụ công cho ${item.HoTen} (Phòng ${item.TenPhong}, HĐ #${item.MaHDT})?`,
      "Xác nhận đã xóa tạm trú",
      async () => {
        try {
          const res = await tamTruService.xacNhanDaHuy({
            maCTHDT: item.MaCTHDT,
            maHDT: item.MaHDT,
            maND: item.MaND,
          });
          showSuccess(res.message, "Thành công", 1.4);
          await loadData();
        } catch (err: unknown) {
          showError(
            err instanceof Error
              ? err.message
              : "Không thể cập nhật trạng thái xóa tạm trú."
          );
        }
      }
    );
  };

  const handleDelete = async (item: TamTruItem) => {
    if (item.MaHSTT == null) return;
    await tamTruService.delete(item.MaHSTT);
    await loadData();
  };

  const copyText = (label: string, val?: string) => {
    if (!val) return;
    navigator.clipboard.writeText(val);
    showSuccess(`Đã copy ${label}: ${val}`, "Đã sao chép", 1.1);
  };

  const tabs: Array<{
    key: string;
    label: string;
    count: number;
    highlight?: "rose" | "amber" | "orange";
  }> = [
    { key: "", label: "Tất cả", count: thongKe.tong },
    {
      key: "CanXoaTamTru",
      label: "Cần xóa tạm trú",
      count: thongKe.canHuy,
      highlight: "rose",
    },
    {
      key: "CanCapNhat",
      label: "Cần cập nhật CT01",
      count: thongKe.canCapNhat,
      highlight: "orange",
    },
    { key: "DangCho", label: "Chờ duyệt", count: thongKe.dangCho },
    { key: "ChuaDangKy", label: "Chưa đăng ký", count: thongKe.chuaDangKy },
    {
      key: "SapHetHan",
      label: "Sắp hết hạn",
      count: thongKe.sapHetHan,
      highlight: "amber",
    },
    { key: "HetHan", label: "Hết hạn", count: thongKe.hetHan },
    { key: "DaDangKy", label: "Đang tạm trú", count: thongKe.daDangKy },
    { key: "DaChuyenTiep", label: "Đã chuyển tiếp", count: thongKe.daChuyenTiep },
    { key: "DaHuyTamTru", label: "Đã xóa tạm trú", count: thongKe.daHuy },
    { key: "DaKetThuc", label: "Đã kết thúc", count: thongKe.daKetThuc },
  ];

  const renderTrangThaiCell = (item: TamTruItem) => {
    switch (item.TrangThaiHienThi) {
      case "DaChuyenTiep":
        return (
          <span className="inline-block rounded-full border border-sky-200 bg-sky-50 px-2.5 py-1 text-xs font-bold text-sky-700">
            {item.MaHDTKeTiep
              ? `Chuyển sang HĐ #${item.MaHDTKeTiep}`
              : "Đã chuyển tiếp"}
          </span>
        );
      case "CanXoaTamTru":
        return (
          <span className="inline-block rounded-full bg-rose-600 px-2.5 py-1 text-xs font-bold text-white">
            Cần xóa tạm trú
          </span>
        );
      case "CanCapNhat":
        return (
          <span className="inline-block rounded-full border border-orange-300 bg-orange-100 px-2.5 py-1 text-xs font-bold text-orange-800">
            Đổi chủ hộ — Cần cập nhật CT01
          </span>
        );
      case "HetHan":
        return (
          <span className="inline-block rounded-full border border-rose-200 bg-rose-100 px-2.5 py-1 text-xs font-bold text-rose-700">
            Hết hạn tạm trú
          </span>
        );
      case "SapHetHan":
        return (
          <span className="inline-block rounded-full border border-amber-300 bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-800">
            Sắp hết hạn
          </span>
        );
      case "DangCho":
        return (
          <div className="space-y-1">
            <span className="inline-block rounded-full border border-amber-200 bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-800">
              Chờ duyệt tạm trú
            </span>
            <p className="text-[11px] font-semibold text-slate-600">
              {item.HinhThucTamTru === "ChuTroLamGiup"
                ? "→ Khách nhờ làm giúp"
                : "→ Khách tự làm VNeID"}
            </p>
          </div>
        );
      case "DaGiaHan":
        return (
          <span className="inline-block rounded-full border border-teal-200 bg-teal-100 px-2.5 py-1 text-xs font-bold text-teal-800">
            Đã gia hạn
          </span>
        );
      case "DaDangKy":
        return (
          <span className="inline-block rounded-full border border-emerald-200 bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-800">
            Đang tạm trú
          </span>
        );
      case "DaHuyTamTru":
        return (
          <span className="inline-block rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-600">
            Đã xóa tạm trú
          </span>
        );
      case "DaKetThuc":
        return (
          <span className="inline-block rounded-full border border-slate-200 bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-500">
            Đã kết thúc
          </span>
        );
      default:
        return (
          <span className="inline-block rounded-full border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-bold text-rose-700">
            Chưa đăng ký
          </span>
        );
    }
  };

  return (
    <ProtectedRoute allowedRoles={["ChuTro", "QuanLy"]}>
      {(user) => (
        <div className="min-h-screen bg-slate-50 text-slate-900">
          <QuanLyHeader user={user} />

          <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
            {/* Header */}
            <div className="flex flex-col justify-between gap-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-xs md:flex-row md:items-center">
              <div>
                <span className="mb-2 inline-block rounded-full border border-teal-300 bg-[#00FFCC] px-3 py-1 text-[11px] font-bold text-slate-900">
                  {user.Quyen === "ChuTro"
                    ? "Chủ trọ • Toàn hệ thống"
                    : "Quản lý cơ sở"}
                </span>
                <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">
                  Quản Lý Hồ Sơ Tạm Trú (VNeID / CT01)
                </h1>
                <p className="mt-1 text-xs text-slate-500">
                  Quản lý hồ sơ tạm trú nhiều đợt, xuất Tờ khai CT01, theo dõi
                  hậu kiểm xóa tạm trú sau khi thanh lý/chuyển cơ sở và cập nhật
                  chủ hộ khi đổi đại diện.
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                {thongKe.canCapNhat > 0 && trangThai !== "CanCapNhat" && (
                  <button
                    type="button"
                    onClick={() => setTrangThai("CanCapNhat")}
                    className="shrink-0 cursor-pointer rounded-2xl border border-orange-300 bg-orange-50 px-4 py-2.5 text-xs font-bold text-orange-800 transition hover:bg-orange-100"
                  >
                    {thongKe.canCapNhat} hồ sơ cần cập nhật CT01 →
                  </button>
                )}
                {thongKe.sapHetHan > 0 && trangThai !== "SapHetHan" && (
                  <button
                    type="button"
                    onClick={() => setTrangThai("SapHetHan")}
                    className="shrink-0 cursor-pointer rounded-2xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-bold text-amber-800 transition hover:bg-amber-100"
                  >
                    {thongKe.sapHetHan} tạm trú sắp hết hạn →
                  </button>
                )}
                {thongKe.canHuy > 0 && trangThai !== "CanXoaTamTru" && (
                  <button
                    type="button"
                    onClick={() => setTrangThai("CanXoaTamTru")}
                    className="shrink-0 cursor-pointer rounded-2xl border border-rose-300 bg-rose-50 px-4 py-2.5 text-xs font-bold text-rose-700 transition hover:bg-rose-100"
                  >
                    Cảnh báo: {thongKe.canHuy} khách cần xóa tạm trú →
                  </button>
                )}
              </div>
            </div>

            {/* Bộ lọc */}
            <div className="space-y-4 rounded-3xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
              <div className="flex flex-wrap gap-2">
                {tabs.map((t) => {
                  const active = trangThai === t.key;
                  const activeCls =
                    t.highlight === "rose"
                      ? "bg-rose-600 text-white"
                      : t.highlight === "orange"
                        ? "bg-orange-500 text-white"
                        : t.highlight === "amber"
                          ? "bg-amber-500 text-white"
                          : "border border-teal-300 bg-[#00FFCC] text-slate-900";
                  const idleCls =
                    t.highlight === "rose"
                      ? "border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                      : t.highlight === "orange"
                        ? "border border-orange-200 bg-orange-50 text-orange-800 hover:bg-orange-100"
                        : t.highlight === "amber"
                          ? "border border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200";

                  return (
                    <button
                      key={t.key || "all"}
                      type="button"
                      onClick={() => setTrangThai(t.key)}
                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold transition ${
                        active ? activeCls : idleCls
                      }`}
                    >
                      <span>{t.label}</span>
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                          active ? "bg-black/15" : "bg-white/80 text-slate-700"
                        }`}
                      >
                        {t.count}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {khuTroList.length > 1 && (
                  <select
                    value={maKhu}
                    onChange={(e) => setMaKhu(e.target.value)}
                    className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm focus:border-[#00FFCC] focus:outline-none"
                  >
                    <option value="">Tất cả cơ sở</option>
                    {khuTroList.map((k) => (
                      <option key={k.MaKhu} value={k.MaKhu}>
                        {k.TenKhu}
                      </option>
                    ))}
                  </select>
                )}

                <input
                  type="text"
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  placeholder="Tìm theo họ tên, phòng, cơ sở, CCCD, SĐT..."
                  className={`rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm focus:border-[#00FFCC] focus:outline-none ${
                    khuTroList.length > 1 ? "sm:col-span-2" : "sm:col-span-3"
                  }`}
                />
              </div>
            </div>

            {/* Bảng danh sách */}
            <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xs">
              {loading ? (
                <div className="p-10 text-center text-sm font-semibold text-slate-500">
                  Đang tải danh sách hồ sơ tạm trú...
                </div>
              ) : danhSach.length === 0 ? (
                <div className="p-10 text-center text-sm text-slate-500">
                  Không có dữ liệu phù hợp bộ lọc hiện tại.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500 uppercase">
                        <th className="px-4 py-3.5">Khách thuê & CCCD</th>
                        <th className="px-4 py-3.5">Phòng / Hợp đồng</th>
                        <th className="px-4 py-3.5">Trạng thái tạm trú</th>
                        <th className="px-4 py-3.5">Thời hạn hiện tại</th>
                        <th className="px-4 py-3.5 text-right">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {danhSach.map((item) => {
                        const dangCoTamTru = ["DaDangKy", "DaGiaHan"].includes(
                          item.TamTru
                        );
                        const hdStatus = getHopDongStatusText(
                          item.TrangThaiHopDong,
                          item.NgayKTHopDong
                        );

                        return (
                          <tr
                            key={item.MaCTHDT}
                            className={
                              item.CanHuyTamTru
                                ? "bg-rose-50/50"
                                : item.CanCapNhatChuHo
                                  ? "bg-orange-50/40"
                                  : item.DaChuyenTiep || item.DaKetThuc
                                    ? "bg-slate-50/60 opacity-85"
                                    : "hover:bg-slate-50/70"
                            }
                          >
                            <td className="px-4 py-3.5 align-top">
                              <p className="font-bold text-slate-900">
                                {item.HoTen}
                              </p>
                              <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
                                <span>
                                  CCCD: <b>{item.CCCD || "Chưa cập nhật"}</b>
                                </span>
                                {item.CCCD && (
                                  <button
                                    type="button"
                                    onClick={() => copyText("CCCD", item.CCCD)}
                                    className="cursor-pointer rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold text-slate-800 hover:bg-[#00FFCC]"
                                  >
                                    Copy
                                  </button>
                                )}
                              </div>
                              <p className="mt-0.5 text-xs text-slate-500">
                                SĐT: {item.SDT || "—"} •{" "}
                                {item.VaiTro === "DaiDien"
                                  ? "Đại diện"
                                  : "Ở ghép"}
                              </p>
                            </td>

                            <td className="px-4 py-3.5 align-top">
                              <p className="font-bold text-slate-900">
                                {item.TenPhong}{" "}
                                <Link
                                  href={`/chuTro/hopDong/chiTiet?id=${item.MaHDT}`}
                                  className="text-xs font-semibold text-teal-700 no-underline hover:underline"
                                >
                                  (HĐ #{item.MaHDT})
                                </Link>
                              </p>
                              <p className="text-xs text-slate-500">
                                {item.TenKhu}
                              </p>
                              {item.MaHDTCu && (
                                <p className="mt-0.5 text-[11px] font-semibold text-teal-700">
                                  Nối tiếp từ HĐ #{item.MaHDTCu}
                                </p>
                              )}
                              <p className="mt-1 text-xs">
                                HĐ:{" "}
                                <span
                                  className={`font-semibold ${hdStatus.cls}`}
                                >
                                  {hdStatus.text}
                                </span>
                              </p>
                              {item.NgayDi && (
                                <p className="text-xs font-semibold text-rose-600">
                                  Ngày rời đi: {formatDateVN(item.NgayDi)}
                                </p>
                              )}
                            </td>

                            <td className="space-y-1 px-4 py-3.5 align-top">
                              {renderTrangThaiCell(item)}
                              {Number(item.SoDotTamTru || 0) > 1 && (
                                <p className="text-[11px] font-semibold text-slate-500">
                                  Lịch sử: {item.SoDotTamTru} đợt hồ sơ
                                </p>
                              )}
                              {item.GhiChuTamTru && (
                                <p
                                  className="max-w-xs truncate text-[11px] text-slate-500"
                                  title={item.GhiChuTamTru}
                                >
                                  {item.GhiChuTamTru}
                                </p>
                              )}
                            </td>

                            <td className="px-4 py-3.5 align-top text-xs">
                              {item.NgayBDTamTru && item.NgayKTTamTru ? (
                                <div>
                                  <p className="font-bold text-slate-800">
                                    {formatDateVN(item.NgayBDTamTru)} →{" "}
                                    {formatDateVN(item.NgayKTTamTru)}
                                  </p>
                                  {item.DaChuyenTiep ? (
                                    <p className="mt-0.5 text-slate-500">
                                      Đã chuyển tiếp sang kỳ mới
                                    </p>
                                  ) : (
                                    item.SoNgayConLai !== null &&
                                    dangCoTamTru && (
                                      <p
                                        className={`mt-0.5 font-semibold ${
                                          item.SoNgayConLai < 0
                                            ? "text-rose-600"
                                            : item.SoNgayConLai <= 30
                                              ? "text-amber-700"
                                              : "text-emerald-700"
                                        }`}
                                      >
                                        {item.SoNgayConLai >= 0
                                          ? `Còn ${item.SoNgayConLai} ngày`
                                          : `Quá hạn ${Math.abs(
                                              item.SoNgayConLai
                                            )} ngày`}
                                      </p>
                                    )
                                  )}
                                </div>
                              ) : (
                                <span className="text-slate-400">
                                  Chưa có thời hạn
                                </span>
                              )}
                            </td>

                            <td className="px-4 py-3.5 text-right align-top whitespace-nowrap">
                              <div className="inline-flex flex-wrap justify-end gap-1.5">
                                {item.CanHuyTamTru && (
                                  <button
                                    type="button"
                                    onClick={() => handleHuyTamTruNhanh(item)}
                                    className="cursor-pointer rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-700"
                                  >
                                    Xác nhận đã xóa
                                  </button>
                                )}
                                <Link
                                  href={`/chuTro/tamTru/${item.MaCTHDT}/ct01`}
                                  className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 no-underline hover:bg-slate-100"
                                >
                                  CT01
                                </Link>
                                <Link
                                  href={`/chuTro/tamTru/${item.MaCTHDT}`}
                                  className={`rounded-xl px-3.5 py-1.5 text-xs font-bold no-underline transition ${
                                    item.HopDongDangHieuLuc &&
                                    !item.DaChuyenTiep &&
                                    !item.CanHuyTamTru
                                      ? "border border-teal-300 bg-[#00FFCC] text-slate-900 hover:bg-[#00e6b8]"
                                      : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                                  }`}
                                >
                                  {item.HopDongDangHieuLuc &&
                                  !item.DaChuyenTiep &&
                                  !item.CanHuyTamTru
                                    ? item.CanCapNhatChuHo
                                      ? "Cập nhật CT01"
                                      : item.CanGiaHanTamTru
                                        ? "Gia hạn & Lịch sử"
                                        : "Xử lý & Lịch sử"
                                    : "Xem lịch sử"}
                                </Link>
                                {item.TrangThaiHienThi === "DaHuyTamTru" || item.TrangThaiHienThi === "HetHan" ? 
                                <button
                                  onClick={() => handleDelete(item)}
                                  className="rounded-xl px-3.5 py-1.5 text-xs font-bold no-underline transition border border-teal-300 bg-[#00FFCC] text-slate-900 hover:bg-[#00e6b8]"
                                >
                                  Xóa tạm trú
                                </button> : ''}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </main>
        </div>
      )}
    </ProtectedRoute>
  );
}