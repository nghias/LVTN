// client/src/app/chuTro/hoaDon/page.tsx
'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import ProtectedRoute from '@/components/common/ProtectedRoute';
import QuanLyHeader from '@/components/layout/QuanLyHeader';
import { useAlertModal } from '@/components/common/AlertModalProvider';
import {
  useSessionState,
  hasPageSessionFilters,
  clearPageSessionFilters,
} from '@/hooks/useSessionState';
import {
  hoaDonService,
  HoaDonItem,
  KhuTroOption,
  PhongOption,
} from '@/services/hoaDon.service';

export default function QuanLyHoaDonPage() {
  const pathname = usePathname();
  const { showSuccess, showError, showConfirm } = useAlertModal();

  const getCurrentMonth = () => new Date().toISOString().slice(0, 7);

  const [hoaDonList, setHoaDonList] = useState<HoaDonItem[]>([]);
  const [latestMonthFromDB, setLatestMonthFromDB] = useState<string>('');
  const [khuTroList, setKhuTroList] = useState<KhuTroOption[]>([]);
  const [phongList, setPhongList] = useState<PhongOption[]>([]);

  // Bộ lọc lưu theo phiên làm việc
  const [selectedMaKhu, setSelectedMaKhu] = useSessionState<number>(
    'selectedMaKhu',
    0
  );
  const [selectedMaPhong, setSelectedMaPhong] = useSessionState<number>(
    'selectedMaPhong',
    0
  );
  const [thangNam, setThangNam] = useSessionState<string>(
    'thangNam',
    getCurrentMonth()
  );
  const [trangThaiTT, setTrangThaiTT] = useSessionState<string>(
    'trangThaiTT',
    ''
  );
  const [search, setSearch] = useSessionState<string>('search', '');
  const [isViewAll, setIsViewAll, isReady] = useSessionState<boolean>(
    'isViewAll',
    false
  );
  const [loading, setLoading] = useState<boolean>(true);

  const formatVND = (val: number | string) => {
    const num = Math.round(Number(val) || 0);
    return num.toLocaleString('vi-VN') + ' đ';
  };

  const formatDateVN = (dateStr?: string) => {
    if (!dateStr) return '';
    const parts = dateStr.slice(0, 10).split('-');
    if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
    return dateStr;
  };

  // Rút gọn tên cơ sở để hiển thị gọn trên 1 dòng (không lộ mã nội bộ)
  const formatShortKhu = (tenKhu?: string) => {
    if (!tenKhu) return 'Cơ sở';
    const match = tenKhu.match(/cơ\s*sở\s*\d+/i);
    if (match) {
      return match[0].replace(/^c/i, 'C');
    }
    return tenKhu
      .replace(/^xóm\s*trọ\s*/i, '')
      .split('-')[0]
      .trim();
  };

  // Tải danh sách hóa đơn theo bộ lọc
  const fetchDanhSach = useCallback(
    async (filters?: {
      maKhu?: number;
      maPhong?: number;
      thangNam?: string;
      trangThaiTT?: string;
      search?: string;
    }) => {
      try {
        setLoading(true);
        const res = await hoaDonService.getAll({
          maKhu: filters?.maKhu ?? selectedMaKhu,
          maPhong: filters?.maPhong ?? selectedMaPhong,
          thangNam:
            filters?.thangNam !== undefined
              ? filters.thangNam
              : isViewAll
                ? ''
                : thangNam,
          trangThaiTT: filters?.trangThaiTT ?? trangThaiTT,
          search: filters?.search ?? search,
        });

        if (res.success && res.data) {
          setHoaDonList(res.data.hoaDonList || []);
          const khus: KhuTroOption[] = res.data.khuTroList || [];
          setKhuTroList(khus);
          setPhongList(res.data.phongList || []);

          if (khus.length === 1 && (filters?.maKhu ?? selectedMaKhu) === 0) {
            setSelectedMaKhu(khus[0].MaKhu);
          }
        } else {
          showError(res.message || 'Không thể tải danh sách hóa đơn.');
        }
      } catch {
        showError('Không thể kết nối máy chủ để tải danh sách hóa đơn.');
      } finally {
        setLoading(false);
      }
    },
    [
      selectedMaKhu,
      selectedMaPhong,
      thangNam,
      isViewAll,
      trangThaiTT,
      search,
      setSelectedMaKhu,
      showError,
    ]
  );

  // Khi mới vào trang (chưa có lọc cũ): Tự động lấy tháng mới nhất có hóa đơn và lọc theo tháng đó
  const initLatestMonthData = useCallback(
    async (maKhuFilter = 0) => {
      try {
        setLoading(true);
        const res = await hoaDonService.getAll({
          maKhu: maKhuFilter,
          maPhong: 0,
          thangNam: '',
          trangThaiTT: '',
          search: '',
        });

        if (res.success && res.data) {
          const allInvoices: HoaDonItem[] = res.data.hoaDonList || [];
          const khus: KhuTroOption[] = res.data.khuTroList || [];
          setKhuTroList(khus);
          setPhongList(res.data.phongList || []);

          if (khus.length === 1 && maKhuFilter === 0) {
            setSelectedMaKhu(khus[0].MaKhu);
          }

          if (allInvoices.length > 0) {
            const newestMonth = allInvoices[0].NgayTinh
              ? allInvoices[0].NgayTinh.slice(0, 7)
              : getCurrentMonth();

            setLatestMonthFromDB(newestMonth);
            setThangNam(newestMonth);
            setHoaDonList(
              allInvoices.filter(
                (item) => item.NgayTinh && item.NgayTinh.startsWith(newestMonth)
              )
            );
          } else {
            setThangNam(getCurrentMonth());
            setHoaDonList([]);
          }
        } else {
          showError(res.message || 'Không thể tải danh sách hóa đơn.');
        }
      } catch {
        showError('Không thể kết nối máy chủ để tải danh sách hóa đơn.');
      } finally {
        setLoading(false);
      }
    },
    [setSelectedMaKhu, setThangNam, showError]
  );

  useEffect(() => {
    if (!isReady) return;
    if (hasPageSessionFilters(pathname)) {
      fetchDanhSach({
        maKhu: selectedMaKhu,
        maPhong: selectedMaPhong,
        thangNam: isViewAll ? '' : thangNam,
        trangThaiTT,
        search,
      });
    } else {
      initLatestMonthData(0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isReady]);

  // Nút "Kỳ mới nhất"
  const handleResetToLatestMonth = () => {
    const defaultKhu = khuTroList.length === 1 ? khuTroList[0].MaKhu : 0;
    setSelectedMaKhu(defaultKhu);
    setSelectedMaPhong(0);
    setTrangThaiTT('');
    setSearch('');
    setIsViewAll(false);
    clearPageSessionFilters(pathname);
    initLatestMonthData(defaultKhu);
  };

  // Nút "Xem hết"
  const handleViewAllHistory = () => {
    const safeMonth = latestMonthFromDB || thangNam || getCurrentMonth();
    const defaultKhu =
      khuTroList.length === 1 ? khuTroList[0].MaKhu : selectedMaKhu;
    setThangNam(safeMonth);
    setSelectedMaPhong(0);
    setTrangThaiTT('');
    setSearch('');
    setIsViewAll(true);
    fetchDanhSach({
      maKhu: defaultKhu,
      maPhong: 0,
      thangNam: '',
      trangThaiTT: '',
      search: '',
    });
  };

  const handleDelete = (item: HoaDonItem) => {
    showConfirm(
      `Bạn có chắc chắn muốn xóa vĩnh viễn hóa đơn của "${item.TenPhong}" (kỳ ${formatDateVN(
        item.NgayTinh
      )}) không?`,
      'Xác nhận xóa hóa đơn',
      async () => {
        try {
          const res = await hoaDonService.delete(item.MaHD);
          if (res.success) {
            showSuccess(res.message || 'Đã xóa hóa đơn thành công!');
            fetchDanhSach();
          } else if (res.status === 409) {
            showError(
              res.message ||
                'Không thể xóa hóa đơn này vì đã phát sinh hoặc đang có giao dịch thanh toán liên kết.',
              'Không thể xóa do ràng buộc dữ liệu'
            );
          } else {
            showError(res.message || 'Không thể xóa hóa đơn này.');
          }
        } catch {
          showError('Không thể thực hiện xóa hóa đơn vào lúc này.');
        }
      },
      'Xác nhận xóa',
      'Hủy'
    );
  };

  const filteredPhongOptions =
    selectedMaKhu === 0
      ? phongList
      : phongList.filter((p) => Number(p.MaKhu) === Number(selectedMaKhu));

  const tongPhaiThu = hoaDonList.reduce(
    (sum, item) => sum + Math.round(Number(item.TongTien) || 0),
    0
  );
  const tongDaThu = hoaDonList.reduce(
    (sum, item) => sum + Math.round(Number(item.TienDaTra) || 0),
    0
  );
  const tongConNo = Math.max(0, tongPhaiThu - tongDaThu);

  return (
    <ProtectedRoute allowedRoles={['ChuTro', 'QuanLy']}>
      {(user) => (
        <div className="min-h-screen flex flex-col bg-white text-slate-900">
          <QuanLyHeader user={user} />

          <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
            {/* Tiêu đề & Nút Tạo hóa đơn hàng tháng */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                  Quản Lý Hóa Đơn Hàng Tháng
                </h1>
                <p className="text-xs text-slate-500 mt-1">
                  {user.Quyen === 'ChuTro'
                    ? 'Quản lý hóa đơn tiền phòng, điện nước, dịch vụ và phí phát sinh của tất cả cơ sở.'
                    : 'Quản lý hóa đơn tiền phòng, điện nước, dịch vụ và phí phát sinh thuộc cơ sở của bạn.'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <Link
                  href={`/chuTro/hoaDon/tao?thangNam=${thangNam || getCurrentMonth()}`}
                  className="flex-1 sm:flex-initial text-center px-5 py-2.5 rounded-full bg-[#00FFCC] hover:bg-[#00e6b8] text-slate-900 border border-teal-300 text-xs font-bold shadow-xs transition no-underline"
                >
                  Tạo Hóa Đơn Hàng Tháng
                </Link>
              </div>
            </div>

            {/* Tabs chọn Cơ sở */}
            {khuTroList.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
                {user.Quyen === 'ChuTro' && khuTroList.length > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedMaKhu(0);
                      setSelectedMaPhong(0);
                      fetchDanhSach({ maKhu: 0, maPhong: 0 });
                    }}
                    className={`px-4 py-2 rounded-full text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                      selectedMaKhu === 0
                        ? 'bg-[#00FFCC] text-slate-900 border border-teal-300 shadow-2xs'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    Tất cả cơ sở
                  </button>
                )}

                {khuTroList.map((khu) => (
                  <button
                    key={khu.MaKhu}
                    type="button"
                    onClick={() => {
                      setSelectedMaKhu(khu.MaKhu);
                      setSelectedMaPhong(0);
                      fetchDanhSach({ maKhu: khu.MaKhu, maPhong: 0 });
                    }}
                    className={`px-4 py-2 rounded-full text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                      selectedMaKhu === khu.MaKhu
                        ? 'bg-[#00FFCC] text-slate-900 border border-teal-300 shadow-2xs'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {khu.TenKhu}
                  </button>
                ))}
              </div>
            )}

            {/* Thẻ thống kê nhanh */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70">
                <p className="text-xs font-bold text-slate-500">
                  Tổng số hóa đơn
                </p>
                <p className="text-xl font-bold text-slate-900 mt-1">
                  {hoaDonList.length} hóa đơn
                </p>
              </div>
              <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70">
                <p className="text-xs font-bold text-slate-500">
                  Tổng tiền phải thu
                </p>
                <p className="text-xl font-bold text-slate-900 mt-1">
                  {formatVND(tongPhaiThu)}
                </p>
              </div>
              <div className="p-4 rounded-2xl border border-emerald-200 bg-emerald-50/60">
                <p className="text-xs font-bold text-emerald-700">Đã thu</p>
                <p className="text-xl font-bold text-emerald-800 mt-1">
                  {formatVND(tongDaThu)}
                </p>
              </div>
              <div className="p-4 rounded-2xl border border-rose-200 bg-rose-50/60">
                <p className="text-xs font-bold text-rose-700">
                  Còn nợ chưa thu
                </p>
                <p className="text-xl font-bold text-rose-800 mt-1">
                  {formatVND(tongConNo)}
                </p>
              </div>
            </div>

            {/* Bộ lọc dàn đều 100% chiều ngang */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                fetchDanhSach();
              }}
              className="w-full p-4 sm:p-5 rounded-3xl border border-slate-200 bg-slate-50/50 flex flex-col lg:flex-row lg:items-end justify-between gap-4"
            >
              <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 w-full">
                <div className="w-full">
                  <label className="block text-xs font-bold text-slate-700 mb-1.5 whitespace-nowrap">
                    Kỳ hóa đơn (Tháng/Năm)
                  </label>
                  <input
                    type="month"
                    value={thangNam}
                    onChange={(e) => {
                      const val = e.target.value;
                      const safeMonth =
                        val || latestMonthFromDB || getCurrentMonth();
                      setIsViewAll(false);
                      setThangNam(safeMonth);
                      fetchDanhSach({ thangNam: safeMonth });
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-bold focus:outline-none focus:ring-2 focus:ring-[#00FFCC]"
                  />
                </div>

                <div className="w-full">
                  <label className="block text-xs font-bold text-slate-700 mb-1.5 whitespace-nowrap">
                    Phòng trọ
                  </label>
                  <select
                    value={selectedMaPhong}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setSelectedMaPhong(val);
                      fetchDanhSach({ maPhong: val });
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-bold focus:outline-none focus:ring-2 focus:ring-[#00FFCC]"
                  >
                    <option value={0}>-- Tất cả phòng --</option>
                    {filteredPhongOptions.map((p) => (
                      <option key={p.MaPhong} value={p.MaPhong}>
                        {p.TenPhong}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="w-full">
                  <label className="block text-xs font-bold text-slate-700 mb-1.5 whitespace-nowrap">
                    Trạng thái thanh toán
                  </label>
                  <select
                    value={trangThaiTT}
                    onChange={(e) => {
                      const val = e.target.value;
                      setTrangThaiTT(val);
                      fetchDanhSach({ trangThaiTT: val });
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-bold focus:outline-none focus:ring-2 focus:ring-[#00FFCC]"
                  >
                    <option value="">-- Tất cả trạng thái --</option>
                    <option value="ChuaThanhToan">Chưa thanh toán</option>
                    <option value="MotPhan">Đã trả một phần</option>
                    <option value="DaThanhToan">Đã thanh toán đủ</option>
                  </select>
                </div>

                <div className="w-full">
                  <label className="block text-xs font-bold text-slate-700 mb-1.5 whitespace-nowrap">
                    Tìm nhanh tên phòng / cơ sở
                  </label>
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Nhập tên phòng, cơ sở hoặc ghi chú..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-bold focus:outline-none focus:ring-2 focus:ring-[#00FFCC]"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-[#00FFCC] hover:bg-[#00e6b8] text-slate-900 border border-teal-300 text-xs font-bold shadow-2xs cursor-pointer transition whitespace-nowrap"
                >
                  Lọc dữ liệu
                </button>
                <button
                  type="button"
                  onClick={handleResetToLatestMonth}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer transition whitespace-nowrap"
                >
                  Kỳ mới nhất
                </button>
                <button
                  type="button"
                  onClick={handleViewAllHistory}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer transition whitespace-nowrap"
                >
                  Xem hết
                </button>
              </div>
            </form>

            {/* Bảng Danh sách hóa đơn */}
            {loading ? (
              <div className="py-16 text-center text-slate-500 text-sm font-bold">
                Đang tải danh sách hóa đơn...
              </div>
            ) : hoaDonList.length === 0 ? (
              <div className="py-16 text-center border border-dashed border-slate-300 rounded-3xl bg-slate-50/50 space-y-3">
                <p className="text-sm font-bold text-slate-700">
                  Chưa có hóa đơn nào phù hợp với bộ lọc hiện tại.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={handleResetToLatestMonth}
                    className="px-5 py-2.5 rounded-full border border-slate-300 bg-white text-slate-800 text-xs font-bold hover:bg-slate-100 transition cursor-pointer"
                  >
                    Xem kỳ mới nhất
                  </button>
                  <Link
                    href={`/chuTro/hoaDon/tao?thangNam=${
                      thangNam || getCurrentMonth()
                    }`}
                    className="inline-block px-5 py-2.5 rounded-full bg-[#00FFCC] hover:bg-[#00e6b8] text-slate-900 border border-teal-300 text-xs font-bold no-underline"
                  >
                    Tạo hóa đơn cho kỳ này ngay
                  </Link>
                </div>
              </div>
            ) : (
              <div className="overflow-x-auto rounded-3xl border border-slate-200 shadow-xs">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-xs uppercase tracking-wider">
                      <th className="py-3.5 px-3 font-bold whitespace-nowrap">
                        Phòng / Cơ Sở
                      </th>
                      <th className="py-3.5 px-3 font-bold text-right whitespace-nowrap">
                        Tiền Phòng
                      </th>
                      <th className="py-3.5 px-3 font-bold text-right whitespace-nowrap">
                        Điện + Nước
                      </th>
                      <th className="py-3.5 px-3 font-bold text-right whitespace-nowrap">
                        Dịch Vụ
                      </th>
                      <th className="py-3.5 px-3 font-bold text-right whitespace-nowrap">
                        Phát Sinh
                      </th>
                      <th className="py-3.5 px-3 font-bold text-right whitespace-nowrap">
                        Tổng Tiền
                      </th>
                      <th className="py-3.5 px-3 font-bold text-right whitespace-nowrap">
                        Đã Trả / Còn Nợ
                      </th>
                      <th className="py-3.5 px-3 font-bold text-center whitespace-nowrap">
                        Trạng Thái
                      </th>
                      <th className="py-3.5 px-3 font-bold text-right whitespace-nowrap">
                        Thao Tác
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-xs">
                    {hoaDonList.map((item) => {
                      const dienNuoc =
                        Math.round(Number(item.TienDien) || 0) +
                        Math.round(Number(item.TienNuoc) || 0);
                      const soNgayO = Number(item.SoNgayO) || 30;

                      return (
                        <tr
                          key={item.MaHD}
                          className="hover:bg-slate-50/80 transition"
                        >
                          {/* Phòng & Cơ sở rút gọn trên 1 dòng */}
                          <td className="py-3.5 px-3 whitespace-nowrap">
                            <div className="flex items-center gap-1.5">
                              <span className="font-bold text-slate-900">
                                {item.TenPhong}
                              </span>
                              <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[11px] font-bold">
                                {formatShortKhu(item.TenKhu)}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              Kỳ {formatDateVN(item.NgayTinh)}
                              {soNgayO < 30 ? ` • ${soNgayO} ngày ở` : ''}
                            </div>
                          </td>

                          {/* Tiền phòng */}
                          <td className="py-3.5 px-3 text-right font-bold text-slate-800 whitespace-nowrap">
                            {formatVND(item.TienPhong)}
                          </td>

                          {/* Điện + Nước */}
                          <td className="py-3.5 px-3 text-right whitespace-nowrap">
                            <div className="font-bold text-amber-700">
                              {formatVND(dienNuoc)}
                            </div>
                            <div className="text-[11px] font-semibold text-slate-500">
                              Đ: {item.SoDienCu}→{item.SoDienMoi} | N:{' '}
                              {item.SoNuocCu}→{item.SoNuocMoi}
                            </div>
                          </td>

                          {/* Dịch vụ */}
                          <td className="py-3.5 px-3 text-right font-bold text-teal-700 whitespace-nowrap">
                            {formatVND(item.TienPhuPhi)}
                          </td>

                          {/* Phát sinh */}
                          <td className="py-3.5 px-3 text-right font-bold text-purple-700 whitespace-nowrap">
                            {formatVND(item.TienPhatSinh)}
                          </td>

                          {/* Tổng tiền */}
                          <td className="py-3.5 px-3 text-right font-bold text-slate-900 whitespace-nowrap">
                            {formatVND(item.TongTien)}
                          </td>

                          {/* Đã trả / Còn nợ */}
                          <td className="py-3.5 px-3 text-right whitespace-nowrap">
                            <div className="font-bold text-emerald-700">
                              Đã trả: {formatVND(item.TienDaTra)}
                            </div>
                            {item.ConNo > 0 && (
                              <div className="text-xs font-bold text-rose-600">
                                Nợ: {formatVND(item.ConNo)}
                              </div>
                            )}
                          </td>

                          {/* Trạng thái */}
                          <td className="py-3.5 px-3 text-center whitespace-nowrap">
                            {item.TrangThaiThanhToan === 'DaThanhToan' ? (
                              <span className="inline-block px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold">
                                Đã thanh toán
                              </span>
                            ) : item.TrangThaiThanhToan === 'MotPhan' ? (
                              <span className="inline-block px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 text-xs font-bold">
                                Trả một phần
                              </span>
                            ) : (
                              <span className="inline-block px-2.5 py-1 rounded-full bg-rose-100 text-rose-700 text-xs font-bold">
                                Chưa trả
                              </span>
                            )}
                          </td>

                          {/* Thao tác */}
                          <td className="py-3.5 px-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <Link
                                href={`/chuTro/hoaDon/chiTiet/${item.MaHD}`}
                                className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold no-underline"
                              >
                                Chi tiết
                              </Link>
                              <Link
                                href={`/chuTro/hoaDon/sua/${item.MaHD}`}
                                className="px-2.5 py-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-900 text-xs font-bold no-underline"
                              >
                                Sửa
                              </Link>
                              <button
                                type="button"
                                onClick={() => handleDelete(item)}
                                className="px-2.5 py-1.5 rounded-xl bg-red-100 hover:bg-red-200 text-red-700 text-xs font-bold cursor-pointer"
                              >
                                Xóa
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </main>
        </div>
      )}
    </ProtectedRoute>
  );
}