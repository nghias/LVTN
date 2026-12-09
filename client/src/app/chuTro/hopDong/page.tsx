// client/src/app/chuTro/hopDong/page.tsx
"use client";

import React, { useEffect, useMemo, useState, useCallback } from "react";
import { usePathname, useRouter } from "next/navigation";
import QuanLyHeader from "@/components/layout/QuanLyHeader";
import { hopDongService } from "@/services/hopDong.service";
import {
  HopDongItem,
  LoaiLienKetHopDong,
  PhongTaoHopDongOption,
  TrangThaiHopDong,
} from "@/types/hopDong.type";
import { dinhDangNgayVN, dinhDangTienVN } from "@/utils/soThanhChu.util";
import ProtectedRoute from "@/components/common/ProtectedRoute";
import { useAlertModal } from "@/components/common/AlertModalProvider";

import XoaHopDongModal from "@/components/features/hopDong/XoaHopDong";
import XuatBanCungModal from "@/components/features/hopDong/XuatBanCung";
import HopDongNghiepVuModal, {
  TabNghiepVuHopDong,
} from "@/components/features/hopDong/HopDongNghiepVuModal";

const CLOSED_STATUSES: TrangThaiHopDong[] = [
  "HetHan",
  "DaThanhLy",
  "DaChuyenPhong",
  "DaHuy",
];

const getTrangThaiBadge = (status: TrangThaiHopDong) => {
  switch (status) {
    case "ChoHieuLuc":
      return { text: "Chờ hiệu lực", cls: "bg-sky-100 text-sky-800" };
    case "ConHieuLuc":
      return { text: "Còn hiệu lực", cls: "bg-[#00FFCC]/30 text-slate-900" };
    case "HetHan":
      return { text: "Hết hạn", cls: "bg-amber-100 text-amber-800" };
    case "DaThanhLy":
      return { text: "Đã thanh lý", cls: "bg-slate-200 text-slate-700" };
    case "DaChuyenPhong":
      return { text: "Đã chuyển phòng", cls: "bg-indigo-100 text-indigo-800" };
    case "DaHuy":
    default:
      return { text: "Đã hủy", cls: "bg-rose-100 text-rose-700" };
  }
};

const getLoaiLienKetBadge = (loai?: LoaiLienKetHopDong) => {
  switch (loai) {
    case "GiaHan":
      return {
        text: "Gia hạn",
        cls: "bg-teal-50 text-teal-700 border-teal-200",
      };
    case "DoiDaiDien":
      return {
        text: "Đổi đại diện",
        cls: "bg-orange-50 text-orange-700 border-orange-200",
      };
    case "ChuyenPhong":
      return {
        text: "Chuyển phòng",
        cls: "bg-indigo-50 text-indigo-700 border-indigo-200",
      };
    default:
      return null;
  }
};

export default function QuanLyHopDongPage() {
  const router = useRouter();
  const pathname = usePathname();
  const { showError } = useAlertModal();

  const [danhSachTheoPhamVi, setDanhSachTheoPhamVi] = useState<HopDongItem[]>(
    []
  );
  const [dangTai, setDangTai] = useState<boolean>(true);

  const [tuKhoa, setTuKhoa] = useState<string>("");
  const [trangThaiLoc, setTrangThaiLoc] = useState<string>("");
  const [loaiLienKetLoc, setLoaiLienKetLoc] = useState<string>("");
  const [maKhuLoc, setMaKhuLoc] = useState<string>("");
  const [maPhongLoc, setMaPhongLoc] = useState<string>("");

  const [danhSachPhong, setDanhSachPhong] = useState<PhongTaoHopDongOption[]>(
    []
  );

  const [hopDongCanXoa, setHopDongCanXoa] = useState<HopDongItem | null>(null);
  const [maHDTXuatBanCung, setMaHDTXuatBanCung] = useState<number | null>(null);
  const [nghiepVuModal, setNghiepVuModal] = useState<{
    maHDT: number;
    tab: TabNghiepVuHopDong;
  } | null>(null);

  const taiDanhSachHopDong = useCallback(
    async (customFilter?: {
      tuKhoa?: string;
      maKhu?: string;
      maPhong?: string;
      loaiLienKet?: string;
    }) => {
      setDangTai(true);
      try {
        const kw =
          customFilter?.tuKhoa !== undefined ? customFilter.tuKhoa : tuKhoa;
        const khu =
          customFilter?.maKhu !== undefined ? customFilter.maKhu : maKhuLoc;
        const phong =
          customFilter?.maPhong !== undefined
            ? customFilter.maPhong
            : maPhongLoc;
        const loai =
          customFilter?.loaiLienKet !== undefined
            ? customFilter.loaiLienKet
            : loaiLienKetLoc;

        const ds = await hopDongService.layDanhSach({
          tuKhoa: kw.trim(),
          maKhu: khu,
          maPhong: phong,
          loaiLienKet: loai,
        });

        setDanhSachTheoPhamVi(ds || []);
      } catch (error: unknown) {
        showError(
          error instanceof Error
            ? error.message
            : "Lỗi khi tải danh sách hợp đồng"
        );
      } finally {
        setDangTai(false);
      }
    },
    [tuKhoa, maKhuLoc, maPhongLoc, loaiLienKetLoc, showError]
  );

  const taiDuLieuDanhMuc = useCallback(async () => {
    try {
      const data = await hopDongService.layDuLieuTaoMoi();
      setDanhSachPhong(data.danhSachPhong || []);
    } catch (error) {
      console.error("Lỗi tải dữ liệu danh mục:", error);
    }
  }, []);

  useEffect(() => {
    taiDanhSachHopDong();
    taiDuLieuDanhMuc();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const danhSachKhu = useMemo(() => {
    const map = new Map<number, string>();
    for (const p of danhSachPhong) {
      if (p.MaKhu && !map.has(Number(p.MaKhu))) {
        map.set(Number(p.MaKhu), p.TenKhu || "Cơ sở trọ");
      }
    }
    return Array.from(map.entries()).map(([MaKhu, TenKhu]) => ({
      MaKhu,
      TenKhu,
    }));
  }, [danhSachPhong]);

  const danhSachPhongTheoKhu = useMemo(() => {
    if (!maKhuLoc) return danhSachPhong;
    return danhSachPhong.filter((p) => String(p.MaKhu) === String(maKhuLoc));
  }, [danhSachPhong, maKhuLoc]);

  const danhSachHopDong = useMemo(() => {
    if (!trangThaiLoc) return danhSachTheoPhamVi;
    return danhSachTheoPhamVi.filter((hd) => hd.TrangThai === trangThaiLoc);
  }, [danhSachTheoPhamVi, trangThaiLoc]);

  const demTrangThai = useMemo(() => {
    const counts: Record<TrangThaiHopDong, number> = {
      ChoHieuLuc: 0,
      ConHieuLuc: 0,
      HetHan: 0,
      DaThanhLy: 0,
      DaChuyenPhong: 0,
      DaHuy: 0,
    };
    for (const h of danhSachTheoPhamVi) {
      if (h.TrangThai in counts) {
        counts[h.TrangThai] += 1;
      }
    }
    return counts;
  }, [danhSachTheoPhamVi]);

  const xuLyChonKhu = (maKhuMoi: string) => {
    setMaKhuLoc(maKhuMoi);
    setMaPhongLoc("");
    taiDanhSachHopDong({
      tuKhoa,
      maKhu: maKhuMoi,
      maPhong: "",
      loaiLienKet: loaiLienKetLoc,
    });
  };

  const xuLyChonPhong = (maPhongMoi: string) => {
    setMaPhongLoc(maPhongMoi);
    taiDanhSachHopDong({
      tuKhoa,
      maKhu: maKhuLoc,
      maPhong: maPhongMoi,
      loaiLienKet: loaiLienKetLoc,
    });
  };

  const xuLyChonLoaiLienKet = (loaiMoi: string) => {
    setLoaiLienKetLoc(loaiMoi);
    taiDanhSachHopDong({
      tuKhoa,
      maKhu: maKhuLoc,
      maPhong: maPhongLoc,
      loaiLienKet: loaiMoi,
    });
  };

  const datLaiBoLoc = () => {
    setTuKhoa("");
    setTrangThaiLoc("");
    setLoaiLienKetLoc("");
    setMaKhuLoc("");
    setMaPhongLoc("");
    taiDanhSachHopDong({
      tuKhoa: "",
      maKhu: "",
      maPhong: "",
      loaiLienKet: "",
    });
  };

  const coBoLocDangBat = Boolean(
    tuKhoa.trim() || trangThaiLoc || loaiLienKetLoc || maKhuLoc || maPhongLoc
  );

  const moFormTaoMoi = () => router.push(`${pathname}/them`);
  const chuyenTrangSua = (maHDT: number) =>
    router.push(`${pathname}/sua/${maHDT}`);
  const chuyenTrangChiTiet = (maHDT: number) =>
    router.push(`${pathname}/chiTiet?id=${maHDT}`);

  const lamMoiDuLieu = () => {
    taiDanhSachHopDong();
    taiDuLieuDanhMuc();
  };

  return (
    <ProtectedRoute allowedRoles={["ChuTro", "QuanLy"]}>
      {(user) => (
        <div className="min-h-screen bg-slate-50 text-slate-900">
          <QuanLyHeader user={user} />

          <main className="mx-auto max-w-360 px-3 py-6 sm:px-5 lg:px-6">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                  Quản Lý Hợp Đồng Thuê
                </h1>
                <p className="mt-1 text-sm text-slate-500">
                  Quản lý 1 hợp đồng/phòng, thêm/bớt người ở ghép theo sức chứa,
                  thanh lý quyết toán cọc, gia hạn, đổi đại diện & chuyển phòng.
                </p>
              </div>
              <button
                type="button"
                onClick={moFormTaoMoi}
                className="cursor-pointer whitespace-nowrap rounded-full border border-teal-300 bg-[#00FFCC] px-5 py-2.5 text-xs font-bold text-slate-900 shadow-2xs transition hover:bg-[#00e6b8]"
              >
                + Thêm Hợp Đồng
              </button>
            </div>

            {/* Khung Tìm kiếm & Bộ lọc */}
            <div className="mb-4 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs">
              <div className="grid grid-cols-1 gap-2.5 md:grid-cols-12 md:items-center">
                <div
                  className={`relative ${
                    danhSachKhu.length > 1 ? "md:col-span-3" : "md:col-span-5"
                  }`}
                >
                  <input
                    type="text"
                    placeholder="Tìm mã HĐ, phòng, tên / CCCD / SĐT..."
                    value={tuKhoa}
                    onChange={(e) => setTuKhoa(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && taiDanhSachHopDong()}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pr-8 pl-3.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#00FFCC] focus:bg-white focus:outline-none"
                  />
                  {tuKhoa && (
                    <button
                      type="button"
                      onClick={() => {
                        setTuKhoa("");
                        taiDanhSachHopDong({ tuKhoa: "" });
                      }}
                      title="Xóa từ khóa"
                      className="absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer text-xs font-bold text-slate-400 hover:text-slate-600"
                    >
                      ✕
                    </button>
                  )}
                </div>

                {danhSachKhu.length > 1 && (
                  <div className="md:col-span-2">
                    <select
                      value={maKhuLoc}
                      onChange={(e) => xuLyChonKhu(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-medium text-slate-700 focus:border-[#00FFCC] focus:bg-white focus:outline-none"
                    >
                      <option value="">-- Tất cả cơ sở --</option>
                      {danhSachKhu.map((khu) => (
                        <option key={khu.MaKhu} value={String(khu.MaKhu)}>
                          {khu.TenKhu}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="md:col-span-2">
                  <select
                    value={maPhongLoc}
                    onChange={(e) => xuLyChonPhong(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-medium text-slate-700 focus:border-[#00FFCC] focus:bg-white focus:outline-none"
                  >
                    <option value="">-- Tất cả phòng --</option>
                    {danhSachPhongTheoKhu.map((phong) => (
                      <option key={phong.MaPhong} value={String(phong.MaPhong)}>
                        {phong.TenPhong}{" "}
                        {!maKhuLoc && phong.TenKhu ? `(${phong.TenKhu})` : ""}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-2">
                  <select
                    value={trangThaiLoc}
                    onChange={(e) => setTrangThaiLoc(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-medium text-slate-700 focus:border-[#00FFCC] focus:bg-white focus:outline-none"
                  >
                    <option value="">-- Trạng thái --</option>
                    <option value="ChoHieuLuc">Chờ hiệu lực</option>
                    <option value="ConHieuLuc">Còn hiệu lực</option>
                    <option value="HetHan">Hết hạn</option>
                    <option value="DaThanhLy">Đã thanh lý</option>
                    <option value="DaChuyenPhong">Đã chuyển phòng</option>
                    <option value="DaHuy">Đã hủy</option>
                  </select>
                </div>

                <div className="md:col-span-2">
                  <select
                    value={loaiLienKetLoc}
                    onChange={(e) => xuLyChonLoaiLienKet(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-medium text-slate-700 focus:border-[#00FFCC] focus:bg-white focus:outline-none"
                  >
                    <option value="">-- Loại liên kết --</option>
                    <option value="KhoiTao">Khởi tạo mới</option>
                    <option value="GiaHan">Gia hạn</option>
                    <option value="DoiDaiDien">Đổi đại diện</option>
                    <option value="ChuyenPhong">Chuyển phòng</option>
                  </select>
                </div>

                <div className="flex items-center justify-end gap-1.5 md:col-span-1">
                  <button
                    type="button"
                    onClick={() => taiDanhSachHopDong()}
                    className="w-full cursor-pointer whitespace-nowrap rounded-xl border border-teal-300 bg-[#00FFCC] px-3 py-2.5 text-xs font-bold text-slate-900 shadow-2xs transition hover:bg-[#00e6b8]"
                  >
                    Tìm
                  </button>
                  {coBoLocDangBat && (
                    <button
                      type="button"
                      onClick={datLaiBoLoc}
                      title="Đặt lại bộ lọc"
                      className="cursor-pointer whitespace-nowrap rounded-xl border border-slate-200 bg-slate-100 px-2.5 py-2.5 text-xs font-bold text-slate-600 transition hover:bg-slate-200"
                    >
                      ✕
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Thanh Lọc nhanh 6 trạng thái V2 */}
            <div className="mb-3 flex flex-wrap items-center gap-2 px-1 text-xs text-slate-600">
              <button
                type="button"
                onClick={() => setTrangThaiLoc("")}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3.5 py-1.5 font-medium transition ${
                  trangThaiLoc === ""
                    ? "border-teal-300 bg-[#00FFCC] text-slate-900 shadow-2xs"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                Tổng cộng:{" "}
                <strong className="font-bold">
                  {danhSachTheoPhamVi.length} HĐ
                </strong>
              </button>

              {(
                [
                  {
                    key: "ConHieuLuc",
                    label: "Còn hiệu lực",
                    active: "bg-emerald-600 text-white ring-2 ring-emerald-300",
                    idle: "bg-emerald-50 text-emerald-700 hover:bg-emerald-100",
                  },
                  {
                    key: "ChoHieuLuc",
                    label: "Chờ hiệu lực",
                    active: "bg-sky-600 text-white ring-2 ring-sky-300",
                    idle: "bg-sky-50 text-sky-700 hover:bg-sky-100",
                  },
                  {
                    key: "HetHan",
                    label: "Hết hạn",
                    active: "bg-amber-500 text-white ring-2 ring-amber-300",
                    idle: "bg-amber-50 text-amber-700 hover:bg-amber-100",
                  },
                  {
                    key: "DaThanhLy",
                    label: "Đã thanh lý",
                    active:
                      "border border-slate-400 bg-slate-200 text-slate-900 ring-2 ring-slate-300",
                    idle: "bg-slate-100 text-slate-700 hover:bg-slate-200",
                  },
                  {
                    key: "DaChuyenPhong",
                    label: "Chuyển phòng",
                    active: "bg-indigo-600 text-white ring-2 ring-indigo-300",
                    idle: "bg-indigo-50 text-indigo-700 hover:bg-indigo-100",
                  },
                  {
                    key: "DaHuy",
                    label: "Đã hủy",
                    active: "bg-rose-600 text-white ring-2 ring-rose-300",
                    idle: "bg-rose-50 text-rose-700 hover:bg-rose-100",
                  },
                ] as const
              ).map((pill) => (
                <button
                  key={pill.key}
                  type="button"
                  onClick={() =>
                    setTrangThaiLoc(trangThaiLoc === pill.key ? "" : pill.key)
                  }
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 font-semibold transition ${
                    trangThaiLoc === pill.key ? pill.active : pill.idle
                  }`}
                >
                  {pill.label}: {demTrangThai[pill.key]}
                </button>
              ))}
            </div>

            {/* Bảng Danh sách hợp đồng */}
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs sm:text-[13px]">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/80 text-[10px] font-bold uppercase tracking-wider text-slate-500 sm:text-[11px]">
                      <th className="whitespace-nowrap px-2.5 py-3 pl-3.5">
                        Mã HĐ
                      </th>
                      <th className="whitespace-nowrap px-2.5 py-3">
                        Phòng / Cơ sở
                      </th>
                      <th className="whitespace-nowrap px-2.5 py-3">
                        Người đại diện
                      </th>
                      <th className="whitespace-nowrap px-2 py-3 text-center">
                        Sức chứa
                      </th>
                      <th className="whitespace-nowrap px-2.5 py-3">
                        Thời hạn thuê
                      </th>
                      <th className="whitespace-nowrap px-2.5 py-3">
                        Giá thỏa thuận / Cọc
                      </th>
                      <th className="whitespace-nowrap px-2 py-3 text-center">
                        Trạng thái
                      </th>
                      <th className="whitespace-nowrap px-2.5 py-3 pr-3.5 text-center">
                        Thao tác
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {dangTai ? (
                      <tr>
                        <td
                          colSpan={8}
                          className="p-10 text-center text-sm text-slate-500"
                        >
                          Đang tải danh sách hợp đồng...
                        </td>
                      </tr>
                    ) : danhSachHopDong.length === 0 ? (
                      <tr>
                        <td
                          colSpan={8}
                          className="p-10 text-center text-sm text-slate-500"
                        >
                          Không tìm thấy hợp đồng nào phù hợp với điều kiện lọc.
                        </td>
                      </tr>
                    ) : (
                      danhSachHopDong.map((hd) => {
                        const badgeTT = getTrangThaiBadge(hd.TrangThai);
                        const badgeLK = getLoaiLienKetBadge(hd.LoaiLienKet);
                        const daDong = CLOSED_STATUSES.includes(hd.TrangThai);
                        const giaThoaThuan = Number(
                          hd.GiaPhongThoaThuan ?? hd.GiaPhong ?? 0
                        );
                        const coCongNo = Number(hd.TongCongNo || 0) > 0;
                        const coTheNghiepVu =
                          hd.TrangThai === "ConHieuLuc" ||
                          hd.TrangThai === "ChoHieuLuc" ||
                          hd.TrangThai === "HetHan";

                        return (
                          <tr
                            key={hd.MaHDT}
                            className="transition hover:bg-[#00FFCC]/5"
                          >
                            <td className="whitespace-nowrap px-2.5 py-3 pl-3.5 align-middle">
                              <div className="font-bold text-slate-900">
                                #{String(hd.MaHDT).padStart(3, "0")}
                              </div>
                              <div className="mt-0.5 flex flex-wrap gap-1">
                                {hd.MaHDTCu && (
                                  <span className="inline-block rounded border border-teal-200 bg-teal-50 px-1.5 py-0.5 text-[10px] font-semibold text-teal-700">
                                    Nối #{String(hd.MaHDTCu).padStart(3, "0")}
                                  </span>
                                )}
                                {badgeLK && (
                                  <span
                                    className={`inline-block rounded border px-1.5 py-0.5 text-[10px] font-semibold ${badgeLK.cls}`}
                                  >
                                    {badgeLK.text}
                                  </span>
                                )}
                              </div>
                            </td>

                            <td className="px-2.5 py-3 align-middle">
                              <div className="font-bold text-slate-900">
                                {hd.TenPhong}
                              </div>
                              <div
                                className="mt-0.5 max-w-[155px] truncate text-[11px] text-slate-500 xl:max-w-[190px]"
                                title={hd.TenKhu}
                              >
                                {hd.TenKhu}
                              </div>
                            </td>

                            <td className="whitespace-nowrap px-2.5 py-3 align-middle">
                              <div className="font-bold text-slate-900">
                                {hd.TenDaiDien || "Chưa cập nhật"}
                              </div>
                              <div className="mt-0.5 text-[11px] text-slate-500">
                                SĐT:{" "}
                                <span className="font-medium text-slate-700">
                                  {hd.SDTDaiDien || "---"}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-400">
                                CCCD: {hd.CCCDDaiDien || "---"}
                              </div>
                            </td>

                            <td className="whitespace-nowrap px-2 py-3 text-center align-middle">
                              <span className="inline-flex items-center justify-center whitespace-nowrap rounded-full bg-[#00FFCC]/25 px-2.5 py-0.5 text-[11px] font-bold text-slate-900">
                                {hd.SoThanhVien ?? 0}
                                {hd.SoNguoiToiDa ? ` / ${hd.SoNguoiToiDa}` : ""}{" "}
                                người
                              </span>
                            </td>

                            <td className="whitespace-nowrap px-2.5 py-3 align-middle text-[11px]">
                              <div className="text-slate-600">
                                <span className="inline-block w-7 text-slate-400">
                                  Từ:
                                </span>
                                <span className="font-medium text-slate-800">
                                  {dinhDangNgayVN(hd.NgayBD)}
                                </span>
                              </div>
                              <div className="mt-0.5 text-slate-600">
                                <span className="inline-block w-7 text-slate-400">
                                  Đến:
                                </span>
                                <span className="font-medium text-slate-800">
                                  {dinhDangNgayVN(hd.NgayKT)}
                                </span>
                              </div>
                              {hd.NgayKetThucThucTe && (
                                <div className="mt-0.5 text-[10px] font-semibold text-rose-600">
                                  Chốt: {dinhDangNgayVN(hd.NgayKetThucThucTe)}
                                </div>
                              )}
                            </td>

                            <td className="whitespace-nowrap px-2.5 py-3 align-middle text-[11px]">
                              <div>
                                <span className="text-slate-400">Giá: </span>
                                <strong className="font-bold text-emerald-600">
                                  {dinhDangTienVN(giaThoaThuan)} đ
                                </strong>
                              </div>
                              <div className="mt-0.5 text-slate-500">
                                <span className="text-slate-400">Cọc: </span>
                                <span className="font-medium text-slate-700">
                                  {dinhDangTienVN(hd.TienCoc)} đ
                                </span>
                                {Number(hd.TienCocChuyenTiep || 0) > 0 && (
                                  <span className="ml-1 text-[10px] text-indigo-600">
                                    (CT:{" "}
                                    {dinhDangTienVN(hd.TienCocChuyenTiep || 0)}
                                    đ)
                                  </span>
                                )}
                              </div>
                              {coCongNo && (
                                <div className="mt-0.5 text-[10px] font-bold text-rose-600">
                                  Nợ hóa đơn:{" "}
                                  {dinhDangTienVN(hd.TongCongNo || 0)}đ
                                </div>
                              )}
                            </td>

                            <td className="whitespace-nowrap px-2 py-3 text-center align-middle">
                              <span
                                className={`inline-flex items-center justify-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-bold ${badgeTT.cls}`}
                              >
                                {badgeTT.text}
                              </span>
                            </td>

                            <td className="whitespace-nowrap px-2.5 py-3 pr-3.5 text-center align-middle">
                              <div className="inline-flex flex-wrap items-center justify-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => chuyenTrangChiTiet(hd.MaHDT)}
                                  className="cursor-pointer whitespace-nowrap rounded-full border border-teal-300 bg-[#00FFCC] px-2.5 py-1 text-[11px] font-bold text-slate-900 transition hover:bg-[#00e6b8]"
                                >
                                  Chi tiết
                                </button>
                                {coTheNghiepVu && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setNghiepVuModal({
                                        maHDT: hd.MaHDT,
                                        tab:
                                          hd.TrangThai === "HetHan"
                                            ? "GIA_HAN"
                                            : "THANH_VIEN",
                                      })
                                    }
                                    className="cursor-pointer whitespace-nowrap rounded-full border border-teal-300 bg-teal-50 px-2.5 py-1 text-[11px] font-bold text-teal-900 transition hover:bg-teal-100"
                                  >
                                    Nghiệp vụ
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setMaHDTXuatBanCung(hd.MaHDT)}
                                  className="cursor-pointer whitespace-nowrap rounded-full border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 transition hover:bg-slate-100"
                                >
                                  PDF
                                </button>
                                {!daDong && (
                                  <button
                                    type="button"
                                    onClick={() => chuyenTrangSua(hd.MaHDT)}
                                    className="cursor-pointer whitespace-nowrap rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-800 transition hover:bg-amber-200"
                                  >
                                    Sửa
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setHopDongCanXoa(hd)}
                                  className="cursor-pointer whitespace-nowrap rounded-full bg-rose-50 px-2.5 py-1 text-[11px] font-bold text-rose-600 transition hover:bg-rose-100"
                                >
                                  Xóa
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </main>

          <HopDongNghiepVuModal
            maHDT={nghiepVuModal?.maHDT ?? null}
            initialTab={nghiepVuModal?.tab ?? "THANH_VIEN"}
            onClose={() => setNghiepVuModal(null)}
            onSuccess={lamMoiDuLieu}
          />

          <XoaHopDongModal
            hopDongCanXoa={hopDongCanXoa}
            onClose={() => setHopDongCanXoa(null)}
            onSuccess={lamMoiDuLieu}
          />

          <XuatBanCungModal
            maHDT={maHDTXuatBanCung}
            onClose={() => setMaHDTXuatBanCung(null)}
          />
        </div>
      )}
    </ProtectedRoute>
  );
}