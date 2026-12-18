// client/src/app/chuTro/datPhong/page.tsx
'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import ProtectedRoute from '@/components/common/ProtectedRoute';
import QuanLyHeader from '@/components/layout/QuanLyHeader';
import { useAlertModal } from '@/components/common/AlertModalProvider';
import { useSessionState } from '@/hooks/useSessionState';
import { datPhongService } from '@/services/datPhong.service';
import { DatPhongXoaModal, canDeleteBooking } from './xoa/page';

import {
  DatPhongItem,
  GiaoDichDatCocItem,
  KetQuaHoanCoc,
  KhuTroBrief,
  PhuongThucHoanCoc,
  ThongKeDatPhong,
  TrangThaiDatPhong,
} from '@/types/datPhong.type';

const formatVND = (amount?: number | null) =>
  `${Math.round(Number(amount || 0)).toLocaleString('vi-VN')}đ`;

const parseMySQLDateTime = (raw?: string | null): Date | null => {
  if (!raw) return null;
  const d = new Date(raw.replace(' ', 'T'));
  return Number.isNaN(d.getTime()) ? null : d;
};

const formatDateTime = (raw?: string | null) => {
  if (!raw) return '—';
  const d = parseMySQLDateTime(raw);
  if (!d) return raw;
  return d.toLocaleString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
};

const formatDateOnly = (raw?: string | null) => {
  const d = parseMySQLDateTime(raw);
  if (!d) return '—';
  return d.toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
};

// Kiểm tra đã đến ngày hẹn xem phòng hay chưa (tính từ 00:00 của ngày hẹn)
const isViewingDateReached = (
  ngayHenXem?: string | null,
  now: Date = new Date()
): boolean => {
  const visitDate = parseMySQLDateTime(ngayHenXem);
  if (!visitDate) return true;
  const visitDayStart = new Date(
    visitDate.getFullYear(),
    visitDate.getMonth(),
    visitDate.getDate(),
    0,
    0,
    0,
    0
  );
  return now.getTime() >= visitDayStart.getTime();
};

// Kiểm tra đơn DaDatCoc đã quá hạn giữ phòng 7 ngày hay chưa
const isOverdue7Days = (
  item: DatPhongItem,
  now: Date = new Date()
): boolean => {
  if (item.TrangThai !== 'DaDatCoc') return false;
  const expireDate = parseMySQLDateTime(item.ThoiGianHetHanGiu);
  if (expireDate) {
    return now.getTime() >= expireDate.getTime();
  }
  const baseDate = parseMySQLDateTime(
    item.ThoiGianThanhToan || item.ThoiGianTao
  );
  if (!baseDate) return false;
  return now.getTime() >= baseDate.getTime() + 7 * 24 * 60 * 60 * 1000;
};

const ROOM_STATUS_LABEL: Record<string, string> = {
  Trong: 'Trống',
  DangThue: 'Đang thuê',
  BaoTri: 'Bảo trì',
};

const STATUS_BADGE: Record<
  TrangThaiDatPhong,
  { text: string; className: string }
> = {
  ChoThanhToan: {
    text: 'Chờ thanh toán QR',
    className: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  DaDatCoc: {
    text: 'Đang giữ phòng',
    className: 'bg-[#00FFCC]/30 text-slate-900 border-teal-300',
  },
  TrungLapCanHoan: {
    text: 'Trùng lặp — Cần hoàn 100%',
    className: 'bg-rose-50 text-rose-700 border-rose-300 animate-pulse',
  },
  DaHoanCoc_ChotThue: {
    text: 'Đã hoàn — Nhận phòng',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  DaHoanCoc_KhongThue: {
    text: 'Đã hoàn — Không thuê',
    className: 'bg-sky-50 text-sky-700 border-sky-200',
  },
  QuaHanMatCoc: {
    text: 'Quá hạn mất cọc',
    className: 'bg-rose-50 text-rose-800 border-rose-300',
  },
  DaHuy: {
    text: 'Đã hủy (Hết hạn QR)',
    className: 'bg-slate-50 text-slate-500 border-slate-200',
  },
};

const TX_STATUS_BADGE: Record<
  GiaoDichDatCocItem['TrangThai'],
  { label: string; className: string }
> = {
  ChoXacNhan: {
    label: 'Chờ xác nhận',
    className: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  ThanhCong: {
    label: 'Thành công',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  TuChoi: {
    label: 'Đã hủy / Từ chối',
    className: 'bg-slate-100 text-slate-600 border-slate-200',
  },
};

const TX_METHOD_LABEL: Record<GiaoDichDatCocItem['PhuongThuc'], string> = {
  PayOS: 'PayOS VietQR',
  ChuyenKhoan: 'Chuyển khoản',
  TienMat: 'Tiền mặt',
};

export default function QuanLyDatPhongPage() {
  const { showSuccess, showError } = useAlertModal();

  const [now, setNow] = useState<Date>(() => new Date());
  const [loading, setLoading] = useState(true);
  const [danhSach, setDanhSach] = useState<DatPhongItem[]>([]);
  const [khuTroList, setKhuTroList] = useState<KhuTroBrief[]>([]);
  const [thongKe, setThongKe] = useState<ThongKeDatPhong>({
    tongDon: 0,
    choThanhToan: 0,
    daDatCoc: 0,
    trungLapCanHoan: 0,
    daHoanCoc: 0,
    quaHanMatCoc: 0,
    daHuy: 0,
  });

  // Bộ lọc (lưu tự động theo phiên làm việc)
  const [maKhuFilter, setMaKhuFilter] = useSessionState<string>(
    'maKhuFilter',
    'ALL'
  );
  const [trangThaiFilter, setTrangThaiFilter] = useSessionState<string>(
    'trangThaiFilter',
    'ALL'
  );
  const [keyword, setKeyword, isReady] = useSessionState<string>('keyword', '');
  const [debouncedKeyword, setDebouncedKeyword] = useState<string>('');
  const [keywordSynced, setKeywordSynced] = useState<boolean>(false);

  // Modal xác nhận hoàn cọc / xác nhận mất cọc
  const [refundTarget, setRefundTarget] = useState<{
    item: DatPhongItem;
    ketQua: KetQuaHoanCoc;
    isOverdueAction?: boolean;
  } | null>(null);
  const [phuongThucHoan, setPhuongThucHoan] =
    useState<PhuongThucHoanCoc>('TienMat');
  const [ghiChuHoanCoc, setGhiChuHoanCoc] = useState<string>('');
  const [submittingRefund, setSubmittingRefund] = useState(false);

  // Modal xem lịch sử giao dịch (GiaoDichDatCoc)
  const [historyTarget, setHistoryTarget] = useState<DatPhongItem | null>(null);
  const [deletingTxId, setDeletingTxId] = useState<number | null>(null);

  // Modal xóa đơn đặt phòng
  const [deleteTarget, setDeleteTarget] = useState<DatPhongItem | null>(null);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60 * 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!isReady) return;
    if (!keywordSynced) {
      setDebouncedKeyword(keyword.trim());
      setKeywordSynced(true);
      return;
    }
    const timer = setTimeout(() => setDebouncedKeyword(keyword.trim()), 300);
    return () => clearTimeout(timer);
  }, [keyword, isReady, keywordSynced]);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const res = await datPhongService.layDanhSachQuanLy({
        maKhu: maKhuFilter,
        trangThai: trangThaiFilter,
        keyword: debouncedKeyword,
      });
      const list = res.data.danhSach || [];
      setDanhSach(list);
      setThongKe(res.data.thongKe);
      setKhuTroList(res.data.khuTroList || []);

      // Đồng bộ lại modal lịch sử giao dịch nếu đang mở
      setHistoryTarget((prev) =>
        prev ? list.find((item) => item.MaDP === prev.MaDP) || null : null
      );
    } catch (err: any) {
      showError(err?.message || 'Không thể tải danh sách đặt cọc giữ phòng.');
    } finally {
      setLoading(false);
    }
  }, [maKhuFilter, trangThaiFilter, debouncedKeyword, showError]);

  useEffect(() => {
    if (!isReady || !keywordSynced) return;
    loadData();
  }, [isReady, keywordSynced, loadData]);

  const getActualRefundAmount = (item: DatPhongItem) =>
    item.SoTienThucThu && item.SoTienThucThu > 0
      ? item.SoTienThucThu
      : item.SoTienCoc;

  const openRefundModal = (
    item: DatPhongItem,
    ketQua: KetQuaHoanCoc,
    isOverdueAction = false
  ) => {
    const refundAmount = getActualRefundAmount(item);
    setRefundTarget({ item, ketQua, isOverdueAction });
    setPhuongThucHoan(
      ketQua === 'TrungLap' || isOverdueAction ? 'ChuyenKhoan' : 'TienMat'
    );

    if (ketQua === 'MatCoc') {
      setGhiChuHoanCoc(
        `Quá 7 ngày giữ phòng ${item.TenPhong} khách không đến xem nhà — Xác nhận mất cọc (${formatVND(refundAmount)})`
      );
    } else if (ketQua === 'KhongThue' && isOverdueAction) {
      setGhiChuHoanCoc(
        `Khách không đến xem phòng ${item.TenPhong} và yêu cầu hoàn cọc sau 7 ngày (${formatVND(refundAmount)})`
      );
    } else if (ketQua === 'ChotThue') {
      setGhiChuHoanCoc(
        `Hoàn cọc giữ chỗ (${formatVND(refundAmount)}) và lập hợp đồng thuê phòng ${item.TenPhong}`
      );
    } else if (ketQua === 'KhongThue') {
      setGhiChuHoanCoc(
        `Khách xem phòng không thuê, đã hoàn cọc giữ chỗ (${formatVND(refundAmount)})`
      );
    } else {
      setGhiChuHoanCoc(
        `Đã hoàn tiền cọc (${formatVND(refundAmount)}) do giao dịch trùng lặp`
      );
    }
  };

  const handleConfirmRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refundTarget) return;

    try {
      setSubmittingRefund(true);
      const payload =
        refundTarget.ketQua === 'MatCoc'
          ? {
              ketQua: 'MatCoc' as KetQuaHoanCoc,
              ghiChuHoanCoc: ghiChuHoanCoc.trim(),
            }
          : {
              ketQua: refundTarget.ketQua,
              phuongThucHoan,
              ghiChuHoanCoc: ghiChuHoanCoc.trim(),
            };

      const res = await datPhongService.xacNhanHoanCoc(
        refundTarget.item.MaDP,
        payload
      );
      showSuccess(
        res.message ||
          (refundTarget.ketQua === 'MatCoc'
            ? 'Đã xác nhận mất cọc thành công!'
            : 'Xác nhận hoàn cọc thành công!')
      );
      setRefundTarget(null);
      await loadData();
    } catch (err: any) {
      showError(err?.message || 'Không thể xử lý yêu cầu đặt cọc.');
    } finally {
      setSubmittingRefund(false);
    }
  };

  const handleConfirmDelete = async (item: DatPhongItem) => {
    const res = await datPhongService.xoaDatPhong(item.MaDP);
    showSuccess(res.message || `Đã xóa đơn đặt cọc ${item.MaTraCuu}!`);
    await loadData();
  };

  const handleDeleteRejectedTx = async (gd: GiaoDichDatCocItem) => {
    try {
      setDeletingTxId(gd.MaGD);
      const res = await datPhongService.xoaGiaoDich(gd.MaGD);
      showSuccess(res.message || 'Đã xóa bản ghi giao dịch bị từ chối.');
      await loadData();
    } catch (err: any) {
      showError(err?.message || 'Không thể xóa bản ghi giao dịch đặt cọc.');
    } finally {
      setDeletingTxId(null);
    }
  };

  const isForfeitModal = refundTarget?.ketQua === 'MatCoc';
  const isOverdueRefundModal =
    refundTarget?.ketQua === 'KhongThue' && refundTarget?.isOverdueAction;

  return (
    <ProtectedRoute allowedRoles={['ChuTro', 'QuanLy']}>
      {(user) => (
        <div className="min-h-screen bg-slate-50 text-slate-900">
          <QuanLyHeader user={user} />

          <main className="mx-auto max-w-7xl px-3 sm:px-6 py-6 space-y-5">
            {/* Tiêu đề trang */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
                  Quản Lý Đặt Cọc Giữ Phòng
                </h1>
                <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                  Theo dõi giao dịch cọc PayOS VietQR, đối soát biên lai khi đến
                  ngày hẹn xem phòng và xử lý đơn quá hạn 7 ngày.
                </p>
              </div>
              <button
                type="button"
                onClick={loadData}
                className="rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-4 py-2 text-xs font-bold text-slate-700 shadow-2xs cursor-pointer"
              >
                ↻ Làm mới dữ liệu
              </button>
            </div>

            {/* Thẻ thống kê nhanh */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs">
                <span className="text-[11px] font-semibold text-slate-500">
                  Tổng số đơn
                </span>
                <p className="mt-1 text-xl font-bold text-slate-900">
                  {thongKe.tongDon}
                </p>
              </div>
              <div className="rounded-2xl border border-teal-200 bg-[#00FFCC]/15 p-3.5 shadow-2xs">
                <span className="text-[11px] font-semibold text-teal-800">
                  Đang giữ phòng
                </span>
                <p className="mt-1 text-xl font-bold text-teal-900">
                  {thongKe.daDatCoc}
                </p>
              </div>
              <div className="rounded-2xl border border-rose-200 bg-rose-50 p-3.5 shadow-2xs">
                <span className="text-[11px] font-semibold text-rose-700">
                  Trùng lặp cần hoàn
                </span>
                <p className="mt-1 text-xl font-bold text-rose-700">
                  {thongKe.trungLapCanHoan}
                </p>
              </div>
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3.5 shadow-2xs">
                <span className="text-[11px] font-semibold text-emerald-700">
                  Đã hoàn cọc
                </span>
                <p className="mt-1 text-xl font-bold text-emerald-800">
                  {thongKe.daHoanCoc}
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs">
                <span className="text-[11px] font-semibold text-slate-500">
                  Quá hạn mất cọc
                </span>
                <p className="mt-1 text-xl font-bold text-slate-700">
                  {thongKe.quaHanMatCoc}
                </p>
              </div>
            </div>

            {/* Thanh bộ lọc */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="md:col-span-5">
                <input
                  type="text"
                  placeholder="Tìm nhanh theo Mã tra cứu, SĐT, Họ tên khách hoặc Tên phòng..."
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 focus:border-teal-500 focus:bg-white focus:outline-none"
                />
              </div>

              <div className="md:col-span-4">
                <select
                  value={maKhuFilter}
                  onChange={(e) => setMaKhuFilter(e.target.value)}
                  disabled={khuTroList.length <= 1}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 disabled:opacity-75"
                >
                  {khuTroList.length > 1 && (
                    <option value="ALL">
                      Tất cả cơ sở ({khuTroList.length})
                    </option>
                  )}
                  {khuTroList.map((k) => (
                    <option key={k.MaKhu} value={k.MaKhu}>
                      {k.TenKhu}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-3">
                <select
                  value={trangThaiFilter}
                  onChange={(e) => setTrangThaiFilter(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs sm:text-sm text-slate-900"
                >
                  <option value="ALL">Tất cả trạng thái</option>
                  <option value="TrungLapCanHoan">Trùng lặp cần hoàn</option>
                  <option value="DaDatCoc">Đang giữ phòng / Chờ xử lý</option>
                  <option value="ChoThanhToan">Chờ thanh toán QR</option>
                  <option value="DaHoanCoc_ChotThue">
                    Đã hoàn — Nhận phòng
                  </option>
                  <option value="DaHoanCoc_KhongThue">
                    Đã hoàn — Không thuê
                  </option>
                  <option value="QuaHanMatCoc">Quá hạn mất cọc</option>
                  <option value="DaHuy">Đã hủy</option>
                </select>
              </div>
            </div>

            {/* Bảng danh sách đơn đặt cọc */}
            <div className="rounded-2xl border border-slate-200 bg-white shadow-2xs overflow-hidden">
              {loading ? (
                <div className="p-12 text-center text-sm font-semibold text-slate-500">
                  Đang tải danh sách đặt cọc giữ phòng...
                </div>
              ) : danhSach.length === 0 ? (
                <div className="p-12 text-center text-sm text-slate-500">
                  Chưa có đơn đặt cọc nào khớp bộ lọc hiện tại.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                      <tr>
                        <th className="px-4 py-3 font-bold">
                          Mã tra cứu / PayOS
                        </th>
                        <th className="px-4 py-3 font-bold">Phòng & Cơ sở</th>
                        <th className="px-4 py-3 font-bold">Khách đặt phòng</th>
                        <th className="px-4 py-3 font-bold">
                          Lịch hẹn & Hạn giữ
                        </th>
                        <th className="px-4 py-3 font-bold text-right">
                          Tiền cọc
                        </th>
                        <th className="px-4 py-3 font-bold">Trạng thái</th>
                        <th className="px-4 py-3 font-bold text-right">
                          Thao tác
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {danhSach.map((item) => {
                        const overdue7Days = isOverdue7Days(item, now);
                        const viewingReached = isViewingDateReached(
                          item.NgayHenXem,
                          now
                        );
                        const badge = overdue7Days
                          ? {
                              text: 'Quá hạn 7 ngày — Chờ xác nhận',
                              className:
                                'bg-amber-50 text-amber-800 border-amber-300',
                            }
                          : STATUS_BADGE[item.TrangThai];

                        const roomStatusText =
                          ROOM_STATUS_LABEL[item.TrangThaiPhong] ||
                          item.TrangThaiPhong;
                        const canCreateContract =
                          item.TrangThai === 'DaHoanCoc_ChotThue' &&
                          !item.MaHDT &&
                          item.TrangThaiPhong === 'Trong';
                        const isOverpaid =
                          Boolean(item.SoTienThucThu) &&
                          Number(item.SoTienThucThu) > Number(item.SoTienCoc);
                        const txCount = item.LichSuGiaoDich?.length || 0;
                        const showTxButton =
                          txCount > 0 &&
                          !['ChoThanhToan', 'DaHuy'].includes(item.TrangThai);

                        return (
                          <tr
                            key={item.MaDP}
                            className="hover:bg-slate-50/70 align-top"
                          >
                            <td className="px-4 py-3.5 whitespace-nowrap">
                              <div className="font-bold text-slate-900">
                                {item.MaTraCuu}
                              </div>
                              {item.OrderCode && (
                                <div className="text-[11px] text-slate-500">
                                  PayOS: {item.OrderCode}
                                </div>
                              )}
                              {item.MaHDT && (
                                <Link
                                  href={`/chuTro/hopDong/chiTiet/${item.MaHDT}`}
                                  className="mt-1 inline-flex items-center rounded-full border border-teal-200 bg-teal-50 px-2 py-0.5 text-[10px] font-bold text-teal-800 hover:bg-teal-100 no-underline"
                                >
                                  HĐ #{item.MaHDT}
                                </Link>
                              )}
                            </td>

                            <td className="px-4 py-3.5">
                              <div className="font-bold text-slate-900">
                                {item.TenPhong}
                              </div>
                              <div className="text-[11px] text-slate-500 max-w-44 truncate">
                                {item.TenKhu}
                              </div>
                              <div className="text-[10px] text-slate-500">
                                Phòng: {roomStatusText}
                              </div>
                            </td>

                            <td className="px-4 py-3.5">
                              <div className="font-bold text-slate-900">
                                {item.HoTenKhach}
                              </div>
                              <div className="text-slate-600">{item.SDT}</div>
                              <div className="text-[11px] text-slate-400">
                                {item.Email}
                              </div>
                            </td>

                            <td className="px-4 py-3.5 whitespace-nowrap">
                              <div>
                                <span className="text-slate-400">Hẹn: </span>
                                <b className="text-slate-800">
                                  {formatDateTime(item.NgayHenXem)}
                                </b>
                              </div>
                              {item.ThoiGianHetHanGiu && (
                                <div className="text-[11px] text-rose-600 mt-0.5">
                                  Hạn giữ:{' '}
                                  {formatDateTime(item.ThoiGianHetHanGiu)}
                                </div>
                              )}
                            </td>

                            <td className="px-4 py-3.5 text-right whitespace-nowrap">
                              <div className="font-bold text-teal-700 text-sm">
                                {formatVND(item.SoTienCoc)}
                              </div>
                              {isOverpaid && (
                                <div className="text-[11px] font-semibold text-amber-700">
                                  Thực thu: {formatVND(item.SoTienThucThu)}
                                </div>
                              )}
                              {item.SoTienHoan > 0 && (
                                <div className="text-[11px] text-emerald-700">
                                  Đã hoàn: {formatVND(item.SoTienHoan)}
                                </div>
                              )}
                            </td>

                            <td className="px-4 py-3.5">
                              <span
                                className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-bold whitespace-nowrap ${badge.className}`}
                              >
                                {badge.text}
                              </span>
                              {item.GhiChuHoanCoc && (
                                <p className="mt-1 text-[11px] text-slate-500 max-w-52">
                                  {item.GhiChuHoanCoc}
                                </p>
                              )}
                            </td>

                            <td className="px-4 py-3.5 text-right whitespace-nowrap">
                              <div className="flex flex-col items-end gap-1.5">
                                <div className="flex items-center justify-end gap-1.5">
                                  {item.TokenTraCuu && (
                                    <a
                                      href={`/datPhong/hoaDon/${encodeURIComponent(
                                        item.MaTraCuu
                                      )}?token=${encodeURIComponent(item.TokenTraCuu)}`}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-2.5 py-1 text-[11px] font-bold text-slate-700 transition no-underline"
                                    >
                                      Biên lai
                                    </a>
                                  )}

                                  {showTxButton && (
                                    <button
                                      type="button"
                                      onClick={() => setHistoryTarget(item)}
                                      className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-700 cursor-pointer transition"
                                    >
                                      GD ({txCount})
                                    </button>
                                  )}

                                  {canDeleteBooking(item) && (
                                    <button
                                      type="button"
                                      onClick={() => setDeleteTarget(item)}
                                      className="inline-flex items-center rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 px-2.5 py-1 text-[11px] font-bold text-rose-600 cursor-pointer transition"
                                    >
                                      Xóa
                                    </button>
                                  )}
                                </div>

                                {/* 1. Trong hạn 7 ngày: chỉ hiện 2 nút khi ĐẾN NGÀY HẸN XEM PHÒNG */}
                                {item.TrangThai === 'DaDatCoc' &&
                                  !overdue7Days &&
                                  (viewingReached ? (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          openRefundModal(item, 'ChotThue')
                                        }
                                        className="rounded-lg bg-[#00FFCC] hover:bg-[#00e6b8] border border-teal-300 px-2.5 py-1 text-[11px] font-bold text-slate-900 cursor-pointer"
                                      >
                                        Hoàn cọc — Nhận phòng
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          openRefundModal(item, 'KhongThue')
                                        }
                                        className="rounded-lg border border-sky-200 bg-sky-50 hover:bg-sky-100 px-2.5 py-1 text-[11px] font-bold text-sky-800 cursor-pointer"
                                      >
                                        Hoàn cọc — Không thuê
                                      </button>
                                    </>
                                  ) : (
                                    <span className="inline-flex rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[10px] font-semibold text-slate-500">
                                      Chờ đến ngày hẹn ({formatDateOnly(item.NgayHenXem)})
                                    </span>
                                  ))}

                                {/* 2. Sau 7 ngày: hiện nút Xác nhận mất cọc & nút Hoàn cọc (không đến xem) */}
                                {item.TrangThai === 'DaDatCoc' &&
                                  overdue7Days && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          openRefundModal(item, 'MatCoc', true)
                                        }
                                        className="rounded-lg bg-rose-600 hover:bg-rose-700 px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
                                      >
                                        Xác nhận mất cọc
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          openRefundModal(
                                            item,
                                            'KhongThue',
                                            true
                                          )
                                        }
                                        className="rounded-lg border border-sky-300 bg-sky-50 hover:bg-sky-100 px-2.5 py-1 text-[11px] font-bold text-sky-800 cursor-pointer"
                                      >
                                        Hoàn cọc — Không đến xem
                                      </button>
                                    </>
                                  )}

                                {item.TrangThai === 'TrungLapCanHoan' && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      openRefundModal(item, 'TrungLap')
                                    }
                                    className="rounded-lg bg-rose-600 hover:bg-rose-700 px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
                                  >
                                    Xác nhận hoàn trùng 100%
                                  </button>
                                )}

                                {canCreateContract && (
                                  <Link
                                    href={`/chuTro/hopDong/them?maPhong=${item.MaPhong}&maDP=${item.MaDP}`}
                                    className="rounded-lg bg-[#00FFCC] hover:bg-[#00e6b8] border border-teal-300 px-2.5 py-1 text-[11px] font-bold text-slate-900 cursor-pointer no-underline"
                                  >
                                    Lập Hợp đồng
                                  </Link>
                                )}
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

          {/* MODAL LỊCH SỬ GIAO DỊCH ĐẶT CỌC (GiaoDichDatCoc) */}
          {historyTarget && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4"
              onClick={() => setHistoryTarget(null)}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-2xl rounded-3xl border border-slate-200 bg-white shadow-xl overflow-hidden"
              >
                <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-6 py-4">
                  <div>
                    <span className="inline-block rounded-full bg-[#00FFCC]/30 border border-teal-300 px-2.5 py-0.5 text-[11px] font-bold text-slate-900">
                      {historyTarget.MaTraCuu} • {historyTarget.TenPhong}
                    </span>
                    <h3 className="mt-1 text-base font-bold text-slate-900">
                      Lịch sử Giao dịch Thu / Hoàn Cọc
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setHistoryTarget(null)}
                    className="w-8 h-8 rounded-full bg-slate-200/70 hover:bg-slate-300 flex items-center justify-center text-xs font-bold text-slate-700 cursor-pointer"
                  >
                    ✕
                  </button>
                </div>

                <div className="p-6 max-h-[70vh] overflow-y-auto space-y-3">
                  {!historyTarget.LichSuGiaoDich ||
                  historyTarget.LichSuGiaoDich.length === 0 ? (
                    <p className="text-center text-xs text-slate-500 py-6">
                      Chưa ghi nhận giao dịch đặt cọc nào.
                    </p>
                  ) : (
                    historyTarget.LichSuGiaoDich.map((gd) => {
                      const txBadge = TX_STATUS_BADGE[gd.TrangThai];
                      const isThu = gd.LoaiGiaoDich === 'ThuCoc';
                      return (
                        <div
                          key={gd.MaGD}
                          className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 text-xs space-y-2"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold border ${
                                  isThu
                                    ? 'bg-teal-50 text-teal-800 border-teal-200'
                                    : 'bg-sky-50 text-sky-800 border-sky-200'
                                }`}
                              >
                                {isThu ? 'Thu cọc' : 'Hoàn cọc'}
                              </span>
                              <span className="font-semibold text-slate-700">
                                {TX_METHOD_LABEL[gd.PhuongThuc] || gd.PhuongThuc}
                              </span>
                              <span
                                className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${txBadge.className}`}
                              >
                                {txBadge.label}
                              </span>
                            </div>
                            <span className="text-sm font-bold text-slate-900">
                              {formatVND(gd.SoTien)}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                            <span>
                              Thời gian:{' '}
                              <b>{formatDateTime(gd.ThoiGianGiaoDich)}</b>
                            </span>
                            <span>
                              Xử lý: <b>{gd.TenNguoiXuLy || 'Hệ thống'}</b>
                            </span>
                          </div>

                          {gd.OrderCode && (
                            <div className="text-[11px] text-slate-500">
                              Mã GD PayOS:{' '}
                              <b className="text-slate-700">{gd.OrderCode}</b>
                            </div>
                          )}

                          {gd.GhiChu && (
                            <p className="text-[11px] text-slate-600 bg-white rounded-xl border border-slate-200 px-3 py-2">
                              {gd.GhiChu}
                            </p>
                          )}

                          {gd.TrangThai === 'TuChoi' && (
                            <div className="flex justify-end pt-1">
                              <button
                                type="button"
                                disabled={deletingTxId === gd.MaGD}
                                onClick={() => handleDeleteRejectedTx(gd)}
                                className="rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 px-3 py-1 text-[11px] font-bold text-rose-600 cursor-pointer disabled:opacity-50"
                              >
                                {deletingTxId === gd.MaGD
                                  ? 'Đang xóa...'
                                  : 'Xóa bản ghi bị từ chối'}
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          )}

          {/* MODAL XÁC NHẬN HOÀN CỌC / XÁC NHẬN MẤT CỌC */}
          {refundTarget && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4"
              onClick={() => setRefundTarget(null)}
            >
              <form
                onSubmit={handleConfirmRefund}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-xl space-y-4"
              >
                <div className="border-b border-slate-100 pb-3">
                  <span
                    className={`inline-block rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                      isForfeitModal
                        ? 'bg-rose-50 border-rose-300 text-rose-800'
                        : isOverdueRefundModal
                          ? 'bg-amber-50 border-amber-300 text-amber-800'
                          : 'bg-[#00FFCC]/30 border-teal-300 text-slate-900'
                    }`}
                  >
                    {refundTarget.item.MaTraCuu} • {refundTarget.item.TenPhong}
                    {refundTarget.isOverdueAction ? ' • Quá hạn 7 ngày' : ''}
                  </span>
                  <h3 className="mt-1.5 text-base font-bold text-slate-900">
                    {isForfeitModal
                      ? 'Xác nhận Mất cọc (Quá hạn 7 ngày)'
                      : isOverdueRefundModal
                        ? 'Xác nhận Hoàn cọc (Khách không đến xem)'
                        : refundTarget.ketQua === 'ChotThue'
                          ? 'Xác nhận Hoàn cọc & Nhận phòng'
                          : refundTarget.ketQua === 'KhongThue'
                            ? 'Xác nhận Hoàn cọc & Mở lại phòng trống'
                            : 'Xác nhận Hoàn 100% đơn trùng lặp'}
                  </h3>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-xs space-y-1">
                  <p>
                    Khách hàng: <b>{refundTarget.item.HoTenKhach}</b> (
                    {refundTarget.item.SDT})
                  </p>
                  <p>
                    {isForfeitModal
                      ? 'Số tiền cọc bị mất:'
                      : 'Số tiền hoàn lại 100%:'}{' '}
                    <b
                      className={`text-sm ${
                        isForfeitModal ? 'text-rose-700' : 'text-teal-700'
                      }`}
                    >
                      {formatVND(getActualRefundAmount(refundTarget.item))}
                    </b>
                  </p>
                  <p className="text-[11px] text-slate-500 pt-1">
                    {isForfeitModal
                      ? 'Khách không đến xem phòng sau thời hạn 7 ngày. Hệ thống sẽ chuyển đơn sang trạng thái Quá hạn mất cọc và gửi Email thông báo cho khách.'
                      : isOverdueRefundModal
                        ? 'Khách không đến xem phòng và yêu cầu hoàn cọc sau 7 ngày. Hệ thống sẽ ghi nhận hoàn 100% tiền cọc và gửi Email biên nhận cho khách.'
                        : refundTarget.ketQua === 'ChotThue'
                          ? 'Hệ thống sẽ ghi nhận hoàn cọc nhận phòng và giữ chỗ phòng cho tới khi bạn lập Hợp đồng thuê (khách khác không thể đặt đè).'
                          : refundTarget.ketQua === 'KhongThue'
                            ? 'Phòng sẽ tự động mở lại khả dụng để khách khác đặt phòng và hệ thống gửi Email xác nhận hoàn cọc.'
                            : 'Phòng vẫn giữ chỗ cho khách thanh toán trước đó; hệ thống sẽ gửi Email xác nhận đã hoàn tiền cho đơn trùng lặp này.'}
                  </p>
                </div>

                {!isForfeitModal && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Phương thức đã hoàn tiền *
                    </label>
                    <div className="grid grid-cols-2 gap-2.5">
                      {(['TienMat', 'ChuyenKhoan'] as PhuongThucHoanCoc[]).map(
                        (method) => (
                          <button
                            key={method}
                            type="button"
                            onClick={() => setPhuongThucHoan(method)}
                            className={`rounded-xl border px-3 py-2.5 text-xs font-bold cursor-pointer transition ${
                              phuongThucHoan === method
                                ? 'border-teal-400 bg-[#00FFCC]/25 text-slate-900'
                                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                            }`}
                          >
                            {method === 'TienMat'
                              ? '💵 Tiền mặt'
                              : '🏦 Chuyển khoản'}
                          </button>
                        )
                      )}
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {isForfeitModal
                      ? 'Ghi chú xác nhận mất cọc'
                      : 'Ghi chú hoàn cọc'}
                  </label>
                  <textarea
                    rows={3}
                    value={ghiChuHoanCoc}
                    onChange={(e) => setGhiChuHoanCoc(e.target.value)}
                    placeholder={
                      isForfeitModal
                        ? 'VD: Quá 7 ngày khách không đến xem phòng, đã liên hệ nhưng không phản hồi...'
                        : 'VD: Đã chuyển khoản hoàn 100% qua MB Bank...'
                    }
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-teal-500 focus:bg-white focus:outline-none"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setRefundTarget(null)}
                    className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={submittingRefund}
                    className={`rounded-xl px-4 py-2 text-xs font-bold disabled:opacity-60 cursor-pointer ${
                      isForfeitModal
                        ? 'bg-rose-600 hover:bg-rose-700 text-white'
                        : 'bg-[#00FFCC] hover:bg-[#00e6b8] border border-teal-300 text-slate-900'
                    }`}
                  >
                    {submittingRefund
                      ? 'Đang lưu...'
                      : isForfeitModal
                        ? 'Xác nhận mất cọc'
                        : 'Xác nhận đã hoàn tiền'}
                  </button>
                </div>
              </form>
            </div>
          )}

          <DatPhongXoaModal
            target={deleteTarget}
            onClose={() => setDeleteTarget(null)}
            onConfirm={handleConfirmDelete}
          />
        </div>
      )}
    </ProtectedRoute>
  );
}