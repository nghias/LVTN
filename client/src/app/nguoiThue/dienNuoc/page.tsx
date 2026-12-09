// client/src/app/nguoiThue/dienNuoc/page.tsx
'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import ProtectedRoute from '@/components/common/ProtectedRoute';
import NguoiThueHeader from '@/components/layout/NguoiThueHeader';
import { useAlertModal } from '@/components/common/AlertModalProvider';
import {
  dienNuocService,
  ChiSoDienNuocItem,
  GiaDienNuocItem,
  PhongDienNuocOption,
  LoaiChiSo,
} from '@/services/dienNuoc.service';

const getCurrentMonthLocal = (): string => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
};

const DEFAULT_GIA_HIEN_TAI: GiaDienNuocItem = {
  MaGia: 1,
  MaKhu: null,
  TenKhu: null,
  GiaDien: 3800,
  GiaNuoc: 18000,
  NgayApDung: '2026-08-01',
  GhiChu: null,
  PhamViApDung: 'ToanHeThong',
  TenPhamVi: 'Toàn hệ thống',
};

const getLoaiChiSoMeta = (loai?: LoaiChiSo | string) => {
  switch (loai) {
    case 'BanGiao':
      return {
        label: 'Bàn giao',
        cls: 'bg-indigo-50 text-indigo-700 border border-indigo-200',
      };
    case 'ThayDongHo':
      return {
        label: 'Thay đồng hồ',
        cls: 'bg-orange-50 text-orange-700 border border-orange-200',
      };
    case 'ChotTraPhong':
      return {
        label: 'Chốt trả phòng',
        cls: 'bg-rose-50 text-rose-700 border border-rose-200',
      };
    default:
      return {
        label: 'Định kỳ',
        cls: 'bg-teal-50 text-teal-800 border border-teal-200',
      };
  }
};

export default function NguoiThueDienNuocPage() {
  const router = useRouter();
  const { showError } = useAlertModal();

  const [danhSach, setDanhSach] = useState<ChiSoDienNuocItem[]>([]);
  const [kyGanNhat, setKyGanNhat] = useState<ChiSoDienNuocItem | null>(null);
  const [phongList, setPhongList] = useState<PhongDienNuocOption[]>([]);
  const [giaHienTai, setGiaHienTai] =
    useState<GiaDienNuocItem>(DEFAULT_GIA_HIEN_TAI);

  const [selectedMaPhong, setSelectedMaPhong] = useState<string>('');
  const [thangNam, setThangNam] = useState<string>(() =>
    getCurrentMonthLocal()
  );
  const [search, setSearch] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);

  const formatVND = (val: number | string) => {
    const num = Math.round(Number(val) || 0);
    return num.toLocaleString('vi-VN') + ' đ';
  };

  const formatDateVN = (dateStr: string) => {
    if (!dateStr) return '';
    const parts = dateStr.slice(0, 10).split('-');
    if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
    return dateStr;
  };

  // Tải danh sách theo bộ lọc đang chọn
  const fetchDanhSach = async (filters?: {
    maPhong?: string;
    thangNam?: string;
    search?: string;
  }) => {
    try {
      setLoading(true);
      const res = await dienNuocService.getMyList({
        maPhong: filters?.maPhong ?? selectedMaPhong,
        thangNam: filters?.thangNam ?? thangNam,
        search: filters?.search ?? search,
      });

      if (res.success) {
        setDanhSach(res.data || []);
        if (res.phongList) setPhongList(res.phongList);
        if (res.giaHienTai) setGiaHienTai(res.giaHienTai);
      } else {
        showError(res.message || 'Không thể tải lịch sử chỉ số điện nước.');
      }
    } catch {
      showError('Lỗi kết nối máy chủ.');
    } finally {
      setLoading(false);
    }
  };

  // Khi mới vào trang: Tự động lấy tháng mới nhất có dữ liệu và chỉ hiển thị dữ liệu của tháng đó
  const initLatestMonthData = async () => {
    try {
      setLoading(true);
      const res = await dienNuocService.getMyList({
        maPhong: '',
        thangNam: '',
        search: '',
      });

      if (res.success) {
        const allRows: ChiSoDienNuocItem[] = res.data || [];
        if (res.phongList) setPhongList(res.phongList);
        if (res.giaHienTai) setGiaHienTai(res.giaHienTai);

        if (allRows.length > 0) {
          const newestRecord = allRows[0];
          setKyGanNhat(newestRecord);

          const latestMonth = newestRecord.NgayGhi
            ? newestRecord.NgayGhi.slice(0, 7)
            : getCurrentMonthLocal();

          setThangNam(latestMonth);
          setDanhSach(
            allRows.filter(
              (item) => item.NgayGhi && item.NgayGhi.startsWith(latestMonth)
            )
          );
        } else {
          setKyGanNhat(null);
          setDanhSach([]);
        }
      } else {
        showError(res.message || 'Không thể tải lịch sử chỉ số điện nước.');
      }
    } catch {
      showError('Lỗi kết nối máy chủ.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    initLatestMonthData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleFilterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchDanhSach({
      maPhong: selectedMaPhong,
      thangNam,
      search,
    });
  };

  const handleResetToLatestMonth = () => {
    setSelectedMaPhong('');
    setSearch('');
    initLatestMonthData();
  };

  const handleViewAllHistory = () => {
    setSelectedMaPhong('');
    setSearch('');
    fetchDanhSach({ maPhong: '', thangNam: '', search: '' });
  };

  return (
    <ProtectedRoute allowedRoles={['KhachThue']}>
      {(user) => (
        <div className="min-h-screen flex flex-col bg-white text-slate-900">
          <NguoiThueHeader user={user} />

          <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
            {/* Tiêu đề & Cụm nút điều hướng nhanh cho Người thuê */}
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-6 border-b border-slate-200">
              <div>
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                  Theo Dõi Chỉ Số Điện Nước Phòng Thuê
                </h1>
                <p className="text-xs text-slate-500 mt-1">
                  Tra cứu chỉ số điện, nước, lịch sử tiêu thụ hàng tháng và đơn giá đang áp dụng.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => router.push('/nguoiThue/thongBao')}
                  className="px-5 py-2.5 rounded-full border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-xs font-bold transition cursor-pointer whitespace-nowrap"
                >
                  Báo Sự Cố Điện Nước
                </button>
                <button
                  type="button"
                  onClick={() => router.push('/nguoiThue/hoaDon')}
                  className="px-5 py-2.5 rounded-full bg-[#00FFCC] hover:bg-[#00e6b8] text-slate-900 border border-teal-300 text-xs font-bold shadow-xs transition cursor-pointer whitespace-nowrap"
                >
                  Xem Hóa Đơn & Thanh Toán →
                </button>
              </div>
            </div>

            {/* Banner hiển thị Đơn giá Điện & Nước hiện hành + Tổng kỳ gần nhất */}
            <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200 flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold text-amber-800 uppercase">
                    Đơn giá Điện hiện hành
                  </span>
                  <p className="text-lg sm:text-xl font-bold text-slate-900 mt-1">
                    {formatVND(giaHienTai.GiaDien)}{' '}
                    <span className="text-xs font-semibold text-slate-500">
                      / kWh
                    </span>
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Áp dụng từ {formatDateVN(giaHienTai.NgayApDung)} (
                    {giaHienTai.TenPhamVi || 'Toàn hệ thống'})
                  </p>
                </div>
                <span className="px-3 py-1 rounded-full bg-amber-100 text-amber-800 text-xs font-bold">
                  Điện năng
                </span>
              </div>

              <div className="p-4 rounded-2xl bg-sky-50/70 border border-sky-200 flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold text-sky-800 uppercase">
                    Đơn giá Nước hiện hành
                  </span>
                  <p className="text-lg sm:text-xl font-bold text-slate-900 mt-1">
                    {formatVND(giaHienTai.GiaNuoc)}{' '}
                    <span className="text-xs font-semibold text-slate-500">
                      / m³
                    </span>
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Áp dụng từ {formatDateVN(giaHienTai.NgayApDung)} (
                    {giaHienTai.TenPhamVi || 'Toàn hệ thống'})
                  </p>
                </div>
                <span className="px-3 py-1 rounded-full bg-sky-100 text-sky-800 text-xs font-bold">
                  Nước sạch
                </span>
              </div>

              <div className="p-4 rounded-2xl bg-teal-50/70 border border-teal-200 flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold text-teal-800 uppercase">
                    {kyGanNhat
                      ? `Tạm tính kỳ gần nhất (${formatDateVN(kyGanNhat.NgayGhi)})`
                      : 'Tiền điện nước kỳ gần nhất'}
                  </span>
                  <p className="text-lg sm:text-xl font-bold text-teal-800 mt-1">
                    {kyGanNhat ? formatVND(kyGanNhat.TongTienDienNuoc) : '0 đ'}
                  </p>
                  {kyGanNhat && (
                    <p className="text-[11px] text-slate-600 mt-0.5">
                      Điện: +{kyGanNhat.SoDienTieuThu} kWh • Nước: +
                      {kyGanNhat.SoNuocTieuThu} m³
                    </p>
                  )}
                </div>
                <span className="px-3 py-1 rounded-full bg-teal-100 text-teal-800 text-xs font-bold">
                  {kyGanNhat ? kyGanNhat.TenPhong : 'Phòng thuê'}
                </span>
              </div>
            </div>

            {/* Thanh chọn nhanh Phòng thuê */}
            {phongList.length > 1 && (
              <div className="mt-6 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedMaPhong('');
                    fetchDanhSach({ maPhong: '', thangNam, search });
                  }}
                  className={`px-4 py-2 rounded-full text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                    selectedMaPhong === ''
                      ? 'bg-[#00FFCC] text-slate-900 border border-teal-300 shadow-2xs'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  Tất cả phòng của tôi ({phongList.length})
                </button>
                {phongList.map((p) => (
                  <button
                    key={p.MaPhong}
                    type="button"
                    onClick={() => {
                      const val = String(p.MaPhong);
                      setSelectedMaPhong(val);
                      fetchDanhSach({ maPhong: val, thangNam, search });
                    }}
                    className={`px-4 py-2 rounded-full text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                      selectedMaPhong === String(p.MaPhong)
                        ? 'bg-[#00FFCC] text-slate-900 border border-teal-300 shadow-2xs'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {p.TenPhong} {p.TenKhu ? `(${p.TenKhu})` : ''}
                  </button>
                ))}
              </div>
            )}

            {/* Bộ lọc giãn đều 100% chiều ngang */}
            <form
              onSubmit={handleFilterSubmit}
              className="mt-4 w-full bg-slate-50 p-4 sm:p-5 rounded-2xl border border-slate-200 flex flex-col lg:flex-row lg:items-end justify-between gap-4"
            >
              <div className="flex-1 grid grid-cols-1 sm:grid-cols-3 gap-4 w-full">
                <div className="w-full">
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Phòng đang thuê
                  </label>
                  <select
                    value={selectedMaPhong}
                    onChange={(e) => {
                      setSelectedMaPhong(e.target.value);
                      fetchDanhSach({
                        maPhong: e.target.value,
                        thangNam,
                        search,
                      });
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-bold focus:outline-none focus:ring-2 focus:ring-[#00FFCC]"
                  >
                    <option value="">-- Tất cả phòng của tôi --</option>
                    {phongList.map((p) => (
                      <option key={p.MaPhong} value={p.MaPhong}>
                        {p.TenPhong} {p.TenKhu ? `(${p.TenKhu})` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Kỳ ghi (Tháng/Năm)
                  </label>
                  <input
                    type="month"
                    value={thangNam}
                    onChange={(e) => {
                      const val = e.target.value;
                      const safeMonth =
                        val ||
                        (kyGanNhat?.NgayGhi
                          ? kyGanNhat.NgayGhi.slice(0, 7)
                          : getCurrentMonthLocal());
                      setThangNam(safeMonth);
                      fetchDanhSach({
                        maPhong: selectedMaPhong,
                        thangNam: safeMonth,
                        search,
                      });
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-bold focus:outline-none focus:ring-2 focus:ring-[#00FFCC]"
                  />
                </div>

                <div className="w-full">
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Từ khóa tìm kiếm
                  </label>
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Tìm theo tên phòng, cơ sở hoặc ghi chú..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-[#00FFCC]"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-[#00FFCC] hover:bg-[#00e6b8] text-slate-900 border border-teal-300 text-xs font-bold shadow-2xs transition cursor-pointer whitespace-nowrap"
                >
                  Lọc dữ liệu
                </button>
                <button
                  type="button"
                  onClick={handleResetToLatestMonth}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-700 text-xs font-bold hover:bg-slate-100 transition cursor-pointer whitespace-nowrap"
                >
                  Kỳ mới nhất
                </button>
                <button
                  type="button"
                  onClick={handleViewAllHistory}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-700 text-xs font-bold hover:bg-slate-100 transition cursor-pointer whitespace-nowrap"
                >
                  Xem hết
                </button>
              </div>
            </form>

            {/* Danh sách chỉ số điện nước */}
            {loading ? (
              <div className="py-16 text-center text-slate-500 text-sm font-medium">
                Đang tải lịch sử chỉ số điện nước...
              </div>
            ) : danhSach.length === 0 ? (
              <div className="mt-8 p-12 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-300">
                <p className="text-sm text-slate-600 font-medium">
                  Chưa có bản ghi chỉ số điện nước nào trong kỳ đã chọn.
                </p>
                <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={handleResetToLatestMonth}
                    className="px-5 py-2.5 rounded-full bg-[#00FFCC] hover:bg-[#00e6b8] text-slate-900 border border-teal-300 text-xs font-bold transition cursor-pointer"
                  >
                    Xem kỳ mới nhất
                  </button>
                  <button
                    type="button"
                    onClick={handleViewAllHistory}
                    className="px-5 py-2.5 rounded-full border border-slate-300 bg-white text-slate-700 text-xs font-bold hover:bg-slate-100 transition cursor-pointer"
                  >
                    Xem toàn bộ lịch sử các tháng
                  </button>
                </div>
              </div>
            ) : (
              <>
                {/* Bảng trên Máy tính */}
                <div className="hidden md:block mt-6 overflow-x-auto rounded-2xl border border-slate-200 shadow-xs">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-xs uppercase tracking-wider">
                        <th className="py-3.5 px-4 font-bold whitespace-nowrap">
                          Phòng / Cơ Sở
                        </th>
                        <th className="py-3.5 px-4 font-bold whitespace-nowrap">
                          Ngày Ghi & Phân Loại
                        </th>
                        <th className="py-3.5 px-4 font-bold whitespace-nowrap">
                          Chỉ Số Điện (kWh)
                        </th>
                        <th className="py-3.5 px-4 font-bold whitespace-nowrap">
                          Chỉ Số Nước (m³)
                        </th>
                        <th className="py-3.5 px-4 font-bold whitespace-nowrap">
                          Đơn Giá Áp Dụng
                        </th>
                        <th className="py-3.5 px-4 font-bold whitespace-nowrap text-right">
                          Thành Tiền Tạm Tính
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-xs">
                      {danhSach.map((item) => {
                        const loaiMeta = getLoaiChiSoMeta(item.LoaiChiSo);
                        return (
                          <tr
                            key={item.MaCS}
                            className="hover:bg-slate-50/80 transition"
                          >
                            <td className="py-4 px-4 whitespace-nowrap">
                              <p className="font-bold text-slate-900">
                                {item.TenPhong}
                              </p>
                              <p className="text-xs text-slate-500">
                                {item.TenKhu}
                              </p>
                              {item.GhiChu && (
                                <p className="text-[11px] text-slate-500 italic mt-0.5 max-w-[200px] truncate">
                                  Ghi chú: {item.GhiChu}
                                </p>
                              )}
                            </td>
                            <td className="py-4 px-4 whitespace-nowrap">
                              <p className="font-semibold text-slate-700">
                                {formatDateVN(item.NgayGhi)}
                              </p>
                              <span
                                className={`inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${loaiMeta.cls}`}
                              >
                                {loaiMeta.label}
                              </span>
                            </td>
                            <td className="py-4 px-4 whitespace-nowrap">
                              <div className="flex items-center gap-1.5">
                                <span className="text-slate-500">
                                  {item.SoDienCu}
                                </span>
                                <span className="text-slate-400">→</span>
                                <span className="font-bold text-slate-900">
                                  {item.SoDienMoi}
                                </span>
                                <span className="ml-1 px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 text-xs font-bold">
                                  +{item.SoDienTieuThu} kWh
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-500 mt-0.5">
                                Tiền điện: {formatVND(item.TienDienTamTinh)}
                              </p>
                            </td>
                            <td className="py-4 px-4 whitespace-nowrap">
                              <div className="flex items-center gap-1.5">
                                <span className="text-slate-500">
                                  {item.SoNuocCu}
                                </span>
                                <span className="text-slate-400">→</span>
                                <span className="font-bold text-slate-900">
                                  {item.SoNuocMoi}
                                </span>
                                <span className="ml-1 px-2 py-0.5 rounded-md bg-sky-100 text-sky-800 text-xs font-bold">
                                  +{item.SoNuocTieuThu} m³
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-500 mt-0.5">
                                Tiền nước: {formatVND(item.TienNuocTamTinh)}
                              </p>
                            </td>
                            <td className="py-4 px-4 whitespace-nowrap text-xs text-slate-600">
                              <p>Điện: {formatVND(item.DonGiaDienApDung)}/kWh</p>
                              <p className="mt-0.5">
                                Nước: {formatVND(item.DonGiaNuocApDung)}/m³
                              </p>
                            </td>
                            <td className="py-4 px-4 text-right whitespace-nowrap">
                              <span className="font-bold text-teal-700 text-sm">
                                {formatVND(item.TongTienDienNuoc)}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Thẻ Card trên Điện thoại (ẩn hoàn toàn MaCS) */}
                <div className="grid grid-cols-1 gap-4 mt-6 md:hidden">
                  {danhSach.map((item) => {
                    const loaiMeta = getLoaiChiSoMeta(item.LoaiChiSo);
                    return (
                      <div
                        key={item.MaCS}
                        className="p-4 rounded-2xl border border-slate-200 bg-white shadow-xs space-y-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-xs font-bold text-slate-500">
                                {formatDateVN(item.NgayGhi)}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${loaiMeta.cls}`}
                              >
                                {loaiMeta.label}
                              </span>
                            </div>
                            <h3 className="text-base font-bold text-slate-900 mt-1">
                              {item.TenPhong}
                            </h3>
                            <p className="text-xs text-slate-500">
                              {item.TenKhu}
                            </p>
                          </div>
                          <span className="text-sm font-bold text-teal-700 shrink-0">
                            {formatVND(item.TongTienDienNuoc)}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 text-xs">
                          <div className="p-2.5 rounded-xl bg-amber-50/70">
                            <span className="text-slate-500 block">
                              Điện (kWh)
                            </span>
                            <span className="font-bold text-slate-900">
                              {item.SoDienCu} → {item.SoDienMoi} (+
                              {item.SoDienTieuThu})
                            </span>
                            <span className="text-[11px] text-slate-500 block mt-0.5">
                              {formatVND(item.TienDienTamTinh)}
                            </span>
                          </div>
                          <div className="p-2.5 rounded-xl bg-sky-50/70">
                            <span className="text-slate-500 block">
                              Nước (m³)
                            </span>
                            <span className="font-bold text-slate-900">
                              {item.SoNuocCu} → {item.SoNuocMoi} (+
                              {item.SoNuocTieuThu})
                            </span>
                            <span className="text-[11px] text-slate-500 block mt-0.5">
                              {formatVND(item.TienNuocTamTinh)}
                            </span>
                          </div>
                        </div>

                        {item.GhiChu && (
                          <p className="text-xs text-slate-600 bg-slate-50 px-3 py-2 rounded-xl border border-slate-100">
                            Ghi chú: {item.GhiChu}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </main>
        </div>
      )}
    </ProtectedRoute>
  );
}