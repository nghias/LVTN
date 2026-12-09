'use client';

import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import ProtectedRoute from '@/components/common/ProtectedRoute';
import QuanLyHeader from '@/components/layout/QuanLyHeader';
import { useAlertModal } from '@/components/common/AlertModalProvider';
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
  const [selectedMaKhu, setSelectedMaKhu] = useState<number>(0); // 0 = Tất cả
  const [statusFilter, setStatusFilter] = useState<RoomStatus | ''>('');
  const [keyword, setKeyword] = useState<string>('');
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
  }, [showError]);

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
    fetchKhuTroList();
  }, [fetchKhuTroList]);

  useEffect(() => {
    fetchRooms();
  }, [fetchRooms]);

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
                    ? 'Chủ trọ quản lý danh sách phòng trọ trên toàn bộ hệ thống'
                    : 'Quản lý danh sách phòng trọ thuộc phạm vi cơ sở phụ trách của bạn'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <Link
                  href={
                    selectedMaKhu
                      ? `/chuTro/phongTro/them?maKhu=${selectedMaKhu}`
                      : '/chuTro/phongTro/them'
                  }
                  className="flex-1 sm:flex-initial text-center px-5 py-2.5 rounded-full bg-[#00FFCC] hover:bg-[#00e6b8] text-slate-900 border border-teal-300 text-xs font-bold shadow-xs transition no-underline"
                >
                  + Thêm Phòng Mới
                </Link>
              </div>
            </div>

            {/* 2. Thanh lọc theo Cơ sở */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {khuTroList.length > 1 && (
                <button
                  type="button"
                  onClick={() => setSelectedMaKhu(0)}
                  className={`px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                    selectedMaKhu === 0
                      ? 'bg-[#00FFCC] text-slate-900 border border-teal-300 shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  Tất cả cơ sở (
                  {khuTroList.reduce(
                    (acc, k) => acc + Number(k.TongSoPhong || 0),
                    0
                  )}
                  )
                </button>
              )}

              {khuTroList.map((khu) => (
                <button
                  key={khu.MaKhu}
                  type="button"
                  onClick={() => setSelectedMaKhu(khu.MaKhu)}
                  className={`px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                    selectedMaKhu === khu.MaKhu
                      ? 'bg-[#00FFCC] text-slate-900 border border-teal-300 shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {khu.TenKhu} ({khu.TongSoPhong || 0})
                  {khu.TrangThai === 'NgungHoatDong' ? ' · Tạm ngừng' : ''}
                </button>
              ))}
            </div>

            {/* 3. Bộ lọc Trạng thái & Tìm kiếm phòng */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 bg-slate-50 p-4 rounded-2xl border border-slate-200">
              <div className="sm:col-span-5">
                <input
                  type="text"
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  placeholder="Tìm kiếm theo tên phòng (VD: P.101, P.205)..."
                  className="w-full px-4 py-2.5 bg-white border border-slate-300 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#00FFCC]"
                />
              </div>

              <div className="sm:col-span-7 flex flex-wrap items-center gap-2">
                {(
                  [
                    { value: '', label: 'Tất cả' },
                    { value: 'Trong', label: 'Đang trống' },
                    { value: 'DaDatCoc', label: 'Đang cọc' },
                    { value: 'DangThue', label: 'Đang thuê' },
                    { value: 'BaoTri', label: 'Bảo trì' },
                  ] as Array<{ value: RoomStatus | ''; label: string }>
                ).map((st) => (
                  <button
                    key={st.value}
                    type="button"
                    onClick={() => setStatusFilter(st.value)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                      statusFilter === st.value
                        ? 'bg-[#00FFCC] text-slate-900 border border-teal-300'
                        : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            </div>

            {/* 4. Lưới Thẻ Phòng Trọ */}
            {loading ? (
              <div className="py-16 text-center text-sm text-slate-500">
                Đang tải danh sách phòng trọ...
              </div>
            ) : phongList.length === 0 ? (
              <div className="py-16 text-center bg-slate-50 rounded-2xl border border-slate-200 p-6">
                <p className="text-base font-bold text-slate-700">
                  Không tìm thấy phòng trọ nào phù hợp!
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Hãy thử thay đổi bộ lọc hoặc bấm &quot;+ Thêm Phòng Mới&quot; để khởi tạo phòng.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {phongList.map((room) => {
                  const canToggleManual =
                    room.TrangThai === 'Trong' || room.TrangThai === 'BaoTri';
                  const isToggling = togglingId === room.MaPhong;

                  return (
                    <div
                      key={room.MaPhong}
                      className="rounded-2xl border border-slate-200 bg-white shadow-xs hover:shadow-md transition overflow-hidden flex flex-col"
                    >
                      <div className="relative h-48 w-full bg-slate-100 overflow-hidden">
                        <img
                          src={resolveRoomImageUrl(room.AnhDaiDien)}
                          alt={room.TenPhong}
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute top-3 left-3">
                          <span className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-white/95 text-slate-900 border border-slate-200 shadow-xs">
                            {room.TenKhu}
                          </span>
                        </div>
                        <div className="absolute top-3 right-3">
                          {renderStatusBadge(room)}
                        </div>
                      </div>

                      <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                        <div>
                          <div className="flex items-baseline justify-between gap-2">
                            <h3 className="text-lg font-bold text-slate-900">
                              Phòng {room.TenPhong}
                            </h3>
                            <span className="text-xs font-semibold text-slate-500">
                              {Number(room.DienTich)} m² · Tối đa{' '}
                              {room.SoNguoiToiDa} người
                            </span>
                          </div>

                          <p className="mt-1 text-base font-extrabold text-teal-700">
                            {Number(room.Gia).toLocaleString('vi-VN')} đ / tháng
                          </p>

                          {room.TrangThaiKhu === 'NgungHoatDong' && (
                            <p className="mt-1 text-[11px] font-semibold text-amber-700">
                              Cơ sở đang tạm ngừng hoạt động
                            </p>
                          )}

                          <div className="mt-3 flex flex-wrap gap-1.5">
                            {room.TienIch && room.TienIch.length > 0 ? (
                              room.TienIch.map((ti) => (
                                <span
                                  key={ti.MaTI}
                                  className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#00FFCC]/25 text-slate-900 border border-teal-200"
                                >
                                  {ti.TenTI}
                                </span>
                              ))
                            ) : (
                              <span className="text-xs text-slate-400 italic">
                                Chưa gắn tiện ích
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2">
                          <Link
                            href={`/chuTro/phongTro/chiTiet/${room.MaPhong}`}
                            className="flex-1 py-2 text-center rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-900 text-xs font-bold transition no-underline"
                          >
                            Chi tiết
                          </Link>

                          <Link
                            href={`/chuTro/phongTro/sua/${room.MaPhong}`}
                            className="flex-1 py-2 text-center rounded-xl bg-[#00FFCC] hover:bg-[#00e6b8] text-slate-900 border border-teal-300 text-xs font-bold transition no-underline"
                          >
                            Sửa
                          </Link>

                          {canToggleManual && (
                            <button
                              type="button"
                              disabled={isToggling}
                              onClick={() => handleToggleMaintenance(room)}
                              className="px-3 py-2 rounded-xl border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-bold transition cursor-pointer disabled:opacity-60"
                            >
                              {isToggling
                                ? '...'
                                : room.TrangThai === 'BaoTri'
                                  ? 'Mở trống'
                                  : 'Bảo trì'}
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => handleDeletePhong(room)}
                            className="px-3 py-2 rounded-xl border border-red-200 bg-white hover:bg-red-50 text-red-600 text-xs font-bold transition cursor-pointer"
                          >
                            Xóa
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </main>

          {/* Hộp thoại xử lý 409 Conflict — gợi ý chuyển sang Bảo trì */}
          {conflictModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-500/40 backdrop-blur-[2px] p-4">
              <div className="bg-white border border-amber-200 rounded-3xl max-w-md w-full p-6 shadow-xl space-y-4">
                <div className="space-y-1.5">
                  <span className="inline-block px-3 py-1 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800">
                    Đang có dữ liệu liên kết
                  </span>
                  <h3 className="text-base font-bold text-slate-900">
                    Không thể xóa phòng &quot;{conflictModal.room.TenPhong}
                    &quot;
                  </h3>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {conflictModal.message}
                  </p>
                </div>

                <div className="flex flex-wrap justify-end gap-2 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setConflictModal(null)}
                    className="px-4 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-xs font-bold cursor-pointer"
                  >
                    Đóng
                  </button>
                  {conflictModal.room.TrangThai === 'Trong' && (
                    <button
                      type="button"
                      disabled={togglingId === conflictModal.room.MaPhong}
                      onClick={() =>
                        handleUpdateTrangThai(conflictModal.room, 'BaoTri')
                      }
                      className="px-4 py-2 rounded-xl bg-[#00FFCC] hover:bg-[#00e6b8] text-slate-900 border border-teal-300 text-xs font-bold cursor-pointer disabled:opacity-60"
                    >
                      {togglingId === conflictModal.room.MaPhong
                        ? 'Đang chuyển...'
                        : 'Chuyển sang Bảo trì'}
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </ProtectedRoute>
  );
}