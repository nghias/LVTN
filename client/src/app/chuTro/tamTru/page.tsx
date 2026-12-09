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
          <span className="inline-block px-2.5 py-1 rounded-full text-xs font-bold bg-sky-50 text-sky-700 border border-sky-200">
            {item.MaHDTKeTiep
              ? `Chuyển sang HĐ #${item.MaHDTKeTiep}`
              : "Đã chuyển tiếp"}
          </span>
        );
      case "CanXoaTamTru":
      case "CanHuy":
        return (
          <span className="inline-block px-2.5 py-1 rounded-full text-xs font-bold bg-rose-600 text-white">
            Cần xóa tạm trú
          </span>
        );
      case "CanCapNhat":
        return (
          <span className="inline-block px-2.5 py-1 rounded-full text-xs font-bold bg-orange-100 text-orange-800 border border-orange-300">
            Đổi chủ hộ — Cần cập nhật CT01
          </span>
        );
      case "HetHan":
        return (
          <span className="inline-block px-2.5 py-1 rounded-full text-xs font-bold bg-rose-100 text-rose-700 border border-rose-200">
            Hết hạn tạm trú
          </span>
        );
      case "SapHetHan":
        return (
          <span className="inline-block px-2.5 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-300">
            Sắp hết hạn
          </span>
        );
      case "DangCho":
        return (
          <div className="space-y-1">
            <span className="inline-block px-2.5 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-200">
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
          <span className="inline-block px-2.5 py-1 rounded-full text-xs font-bold bg-teal-100 text-teal-800 border border-teal-200">
            Đã gia hạn
          </span>
        );
      case "DaDangKy":
        return (
          <span className="inline-block px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
            Đang tạm trú
          </span>
        );
      case "DaHuyTamTru":
      case "DaHuy":
        return (
          <span className="inline-block px-2.5 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-600">
            Đã xóa tạm trú
          </span>
        );
      case "DaKetThuc":
        return (
          <span className="inline-block px-2.5 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-500 border border-slate-200">
            Đã kết thúc
          </span>
        );
      default:
        return (
          <span className="inline-block px-2.5 py-1 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200">
            Chưa đăng ký
          </span>
        );
    }
  };

  return (
    <ProtectedRoute allowedRoles={["ChuTro", "QuanLy"]}>
      {(user) => (
        <div className="min-h-screen bg-[#F8FAFC] text-slate-900">
          <QuanLyHeader user={user} />

          <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
            {/* Header */}
            <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <span className="inline-block px-3 py-1 rounded-full text-[11px] font-bold bg-[#00FFCC] text-slate-900 mb-2">
                  {user.Quyen === "ChuTro"
                    ? "Chủ trọ • Toàn hệ thống"
                    : "Quản lý cơ sở"}
                </span>
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
                  Quản Lý Hồ Sơ Tạm Trú (VNeID / CT01)
                </h1>
                <p className="text-xs text-slate-500 mt-1">
                  Quản lý lịch sử nhiều đợt trên bảng HoSoTamTru, theo dõi hậu
                  kiểm xóa tạm trú sau khi thanh lý/chuyển cơ sở và cập nhật chủ
                  hộ khi đổi đại diện.
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                {thongKe.canCapNhat > 0 && trangThai !== "CanCapNhat" && (
                  <button
                    type="button"
                    onClick={() => setTrangThai("CanCapNhat")}
                    className="px-4 py-2.5 rounded-2xl bg-orange-50 border border-orange-300 text-orange-800 text-xs font-bold hover:bg-orange-100 transition cursor-pointer shrink-0"
                  >
                    {thongKe.canCapNhat} hồ sơ cần cập nhật CT01 →
                  </button>
                )}
                {thongKe.sapHetHan > 0 && trangThai !== "SapHetHan" && (
                  <button
                    type="button"
                    onClick={() => setTrangThai("SapHetHan")}
                    className="px-4 py-2.5 rounded-2xl bg-amber-50 border border-amber-300 text-amber-800 text-xs font-bold hover:bg-amber-100 transition cursor-pointer shrink-0"
                  >
                    {thongKe.sapHetHan} tạm trú sắp hết hạn →
                  </button>
                )}
                {thongKe.canHuy > 0 && trangThai !== "CanXoaTamTru" && (
                  <button
                    type="button"
                    onClick={() => setTrangThai("CanXoaTamTru")}
                    className="px-4 py-2.5 rounded-2xl bg-rose-50 border border-rose-300 text-rose-700 text-xs font-bold hover:bg-rose-100 transition cursor-pointer shrink-0"
                  >
                    Cảnh báo: {thongKe.canHuy} khách cần xóa tạm trú →
                  </button>
                )}
              </div>
            </div>

            {/* Bộ lọc */}
            <div className="bg-white border border-slate-200 rounded-3xl p-4 sm:p-5 shadow-xs space-y-4">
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
                          : "bg-[#00FFCC] text-slate-900";
                  const idleCls =
                    t.highlight === "rose"
                      ? "bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100"
                      : t.highlight === "orange"
                        ? "bg-orange-50 text-orange-800 border border-orange-200 hover:bg-orange-100"
                        : t.highlight === "amber"
                          ? "bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200";

                  return (
                    <button
                      key={t.key || "all"}
                      type="button"
                      onClick={() => setTrangThai(t.key)}
                      className={`px-3.5 py-2 rounded-full text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5 ${
                        active ? activeCls : idleCls
                      }`}
                    >
                      <span>{t.label}</span>
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[10px] ${
                          active ? "bg-black/15" : "bg-white/80 text-slate-700"
                        }`}
                      >
                        {t.count}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {khuTroList.length > 1 && (
                  <select
                    value={maKhu}
                    onChange={(e) => setMaKhu(e.target.value)}
                    className="px-4 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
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
                  placeholder="Tìm theo mã HĐ, mã cư trú, họ tên, phòng, CCCD, SĐT..."
                  className={`px-4 py-2.5 rounded-xl border border-slate-300 text-sm bg-white ${
                    khuTroList.length > 1 ? "sm:col-span-2" : "sm:col-span-3"
                  }`}
                />
              </div>
            </div>

            {/* Bảng danh sách */}
            <div className="bg-white border border-slate-200 rounded-3xl shadow-xs overflow-hidden">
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
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                        <th className="py-3.5 px-4">Khách thuê & CCCD</th>
                        <th className="py-3.5 px-4">Phòng / Hợp đồng</th>
                        <th className="py-3.5 px-4">Trạng thái tạm trú</th>
                        <th className="py-3.5 px-4">Thời hạn hiện tại</th>
                        <th className="py-3.5 px-4 text-right">Thao tác</th>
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
                            <td className="py-3.5 px-4 align-top">
                              <p className="font-bold text-slate-900">
                                {item.HoTen}
                              </p>
                              <div className="flex flex-wrap items-center gap-1.5 mt-1 text-xs text-slate-600">
                                <span>
                                  CCCD: <b>{item.CCCD || "Chưa cập nhật"}</b>
                                </span>
                                {item.CCCD && (
                                  <button
                                    type="button"
                                    onClick={() => copyText("CCCD", item.CCCD)}
                                    className="px-1.5 py-0.5 rounded bg-slate-200 hover:bg-[#00FFCC] text-[10px] font-bold text-slate-800 cursor-pointer"
                                  >
                                    Copy
                                  </button>
                                )}
                              </div>
                              <p className="text-xs text-slate-500 mt-0.5">
                                SĐT: {item.SDT || "—"} •{" "}
                                {item.VaiTro === "DaiDien"
                                  ? "Đại diện"
                                  : "Ở ghép"}
                              </p>
                            </td>

                            <td className="py-3.5 px-4 align-top">
                              <p className="font-bold text-slate-900">
                                {item.TenPhong}{" "}
                                <Link
                                  href={`/chuTro/hopDong/chiTiet?id=${item.MaHDT}`}
                                  className="text-xs font-semibold text-teal-700 hover:underline no-underline"
                                >
                                  (HĐ #{item.MaHDT})
                                </Link>
                              </p>
                              <p className="text-xs text-slate-500">
                                {item.TenKhu}
                              </p>
                              {item.MaHDTCu && (
                                <p className="text-[11px] font-semibold text-teal-700 mt-0.5">
                                  Nối tiếp từ HĐ #{item.MaHDTCu}
                                </p>
                              )}
                              <p className="text-xs mt-1">
                                HĐ:{" "}
                                <span className={`font-semibold ${hdStatus.cls}`}>
                                  {hdStatus.text}
                                </span>
                              </p>
                              {item.NgayDi && (
                                <p className="text-xs text-rose-600 font-semibold">
                                  Ngày rời đi: {formatDateVN(item.NgayDi)}
                                </p>
                              )}
                            </td>

                            <td className="py-3.5 px-4 align-top space-y-1">
                              {renderTrangThaiCell(item)}
                              {Number(item.SoDotTamTru || 0) > 1 && (
                                <p className="text-[11px] font-semibold text-slate-500">
                                  Lịch sử: {item.SoDotTamTru} đợt hồ sơ
                                </p>
                              )}
                              {item.GhiChuTamTru && (
                                <p
                                  className="text-[11px] text-slate-500 max-w-xs truncate"
                                  title={item.GhiChuTamTru}
                                >
                                  {item.GhiChuTamTru}
                                </p>
                              )}
                            </td>

                            <td className="py-3.5 px-4 align-top text-xs">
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

                            <td className="py-3.5 px-4 align-top text-right whitespace-nowrap">
                              <div className="inline-flex flex-wrap justify-end gap-1.5">
                                {item.CanHuyTamTru && (
                                  <button
                                    type="button"
                                    onClick={() => handleHuyTamTruNhanh(item)}
                                    className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
                                  >
                                    Xác nhận đã xóa
                                  </button>
                                )}
                                <Link
                                  href={`/chuTro/tamTru/${item.MaCTHDT}`}
                                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold no-underline transition ${
                                    item.HopDongDangHieuLuc &&
                                    !item.DaChuyenTiep &&
                                    !item.CanHuyTamTru
                                      ? "bg-[#00FFCC] hover:bg-[#00e6b8] text-slate-900"
                                      : "border border-slate-300 bg-white hover:bg-slate-100 text-slate-700"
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