// client/src/app/chuTro/phongTro/page.tsx
'use client';

import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import ProtectedRoute from '@/components/common/ProtectedRoute';
import QuanLyHeader from '@/components/layout/QuanLyHeader';
import { useAlertModal } from '@/components/common/AlertModalProvider';
import { useSessionState } from '@/hooks/useSessionState';
import { KhuTroService } from '@/services/khuTro.service';
import {
  PhongTroService,
  SafeDeleteConflictError,
  resolveRoomImageUrl,
} from '@/services/phongTro.service';
import {
  KhuTroItem,
  ManualRoomStatus,
  PhongItem,
  RoomStatus,
} from '@/types/phongTro.type';

export default function QuanLyPhongTroPage() {
  const { showSuccess, showError, showConfirm } = useAlertModal();

  const [khuTroList, setKhuTroList] = useState<KhuTroItem[]>([]);
  const [phongList, setPhongList] = useState<PhongItem[]>([]);

  // Bộ lọc lưu tự động theo phiên làm việc
  const [selectedMaKhu, setSelectedMaKhu] = useSessionState<number>(
    'selectedMaKhu',
    0
  ); // 0 = Tất cả
  const [statusFilter, setStatusFilter] = useSessionState<RoomStatus | ''>(
    'statusFilter',
    ''
  );
  const [keyword, setKeyword, isReady] = useSessionState<string>('keyword', '');

  const [loading, setLoading] = useState<boolean>(true);
  const [togglingId, setTogglingId] = useState<number | null>(null);

  const [conflictModal, setConflictModal] = useState<{
    room: PhongItem;
    message: string;
  } | null>(null);

  const fetchKhuTroList = useCallback(async () => {
    try {
      const khuRes = await KhuTroService.getList();
      const khus = khuRes.data || [];
      setKhuTroList(khus);

      setSelectedMaKhu((prev) => {
        if (khus.length === 1) return khus[0].MaKhu;
        if (prev !== 0 && !khus.some((k) => k.MaKhu === prev)) return 0;
        return prev;
      });
    } catch (err: unknown) {
      if (err instanceof Error) showError(err.message);
    }
  }, [setSelectedMaKhu, showError]);

  const fetchRooms = useCallback(async () => {
    try {
      setLoading(true);
      const phongRes = await PhongTroService.getList({
        maKhu: selectedMaKhu || undefined,
        trangThai: statusFilter || undefined,
        keyword: keyword || undefined,
      });
      setPhongList(phongRes.data || []);
    } catch (err: unknown) {
      if (err instanceof Error) showError(err.message);
    } finally {
      setLoading(false);
    }
  }, [selectedMaKhu, statusFilter, keyword, showError]);

  useEffect(() => {
    if (!isReady) return;
    fetchKhuTroList();
  }, [isReady, fetchKhuTroList]);

  useEffect(() => {
    if (!isReady) return;
    fetchRooms();
  }, [isReady, fetchRooms]);

  const handleUpdateTrangThai = async (
    room: PhongItem,
    nextStatus: ManualRoomStatus
  ) => {
    try {
      setTogglingId(room.MaPhong);
      const res = await PhongTroService.updateTrangThai(
        room.MaPhong,
        nextStatus
      );
      showSuccess(
        res.message ||
          (nextStatus === 'BaoTri'
            ? `Đã chuyển phòng ${room.TenPhong} sang trạng thái Bảo trì!`
            : `Đã mở lại phòng ${room.TenPhong} sang trạng thái Còn trống!`)
      );
      setConflictModal(null);
      fetchRooms();
      fetchKhuTroList();
    } catch (err: unknown) {
      if (err instanceof Error) showError(err.message);
    } finally {
      setTogglingId(null);
    }
  };

  const handleToggleMaintenance = (room: PhongItem) => {
    const nextStatus: ManualRoomStatus =
      room.TrangThai === 'BaoTri' ? 'Trong' : 'BaoTri';
    const confirmMsg =
      nextStatus === 'BaoTri'
        ? `Chuyển phòng "${room.TenPhong}" (${room.TenKhu}) sang trạng thái Bảo trì? Phòng sẽ tạm ẩn khỏi danh sách đặt cọc công khai.`
        : `Mở lại phòng "${room.TenPhong}" (${room.TenKhu}) sang trạng thái Đang trống?`;

    showConfirm(
      confirmMsg,
      nextStatus === 'BaoTri'
        ? 'Xác nhận chuyển Bảo trì'
        : 'Xác nhận mở lại phòng trống',
      () => handleUpdateTrangThai(room, nextStatus)
    );
  };

  const handleDeletePhong = (room: PhongItem) => {
    showConfirm(
      `Bạn có chắc chắn muốn xóa vĩnh viễn phòng "${room.TenPhong}" (${room.TenKhu}) không? Hệ thống chỉ cho phép xóa khi phòng chưa phát sinh hợp đồng, chỉ số điện nước hoặc lượt đặt cọc.`,
      'Xác nhận xóa Phòng trọ',
      async () => {
        try {
          const res = await PhongTroService.delete(room.MaPhong);
          showSuccess(
            res.message || `Đã xóa phòng ${room.TenPhong} thành công!`
          );
          fetchRooms();
          fetchKhuTroList();
        } catch (err: unknown) {
          if (err instanceof SafeDeleteConflictError) {
            setConflictModal({ room, message: err.message });
          } else if (err instanceof Error) {
            showError(err.message, 'Không thể xóa phòng', 3.5);
          }
        }
      }
    );
  };

  const renderStatusBadge = (room: PhongItem) => {
    if (room.TrangThai === 'Trong') {
      return (
        <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
          Đang trống
        </span>
      );
    }
    if (room.TrangThai === 'DaDatCoc') {
      return (
        <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-orange-100 text-orange-800 border border-orange-300">
          Đang được cọc
        </span>
      );
    }
    if (room.TrangThai === 'DangThue') {
      return (
        <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-blue-100 text-blue-800 border border-blue-300">
          Đang thuê
        </span>
      );
    }
    return (
      <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-300">
        Đang bảo trì
      </span>
    );
  };

  return (
    <ProtectedRoute allowedRoles={['ChuTro', 'QuanLy']}>
      {(user) => (
        <div className="flex-1 flex flex-col bg-white text-slate-900">
          <QuanLyHeader user={user} />

          <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
            {/* 1. Tiêu đề trang & Nút Thêm Phòng Mới */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-5">
              <div>
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
                  Quản Lý Phòng Trọ
                </h1>
                <p className="text-xs text-slate-500 mt-1">
                  {user.Quyen === 'ChuTro'