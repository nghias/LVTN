'use client';

import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import ProtectedRoute from '@/components/common/ProtectedRoute';
import QuanLyHeader from '@/components/layout/QuanLyHeader';
import { useAlertModal } from '@/components/common/AlertModalProvider';
import { KhuTroService } from '@/services/khuTro.service';
import {
  PhongTroService,
  resolveRoomImageUrl,
} from '@/services/phongTro.service';
import { KhuTroItem, PhongItem, RoomStatus } from '@/types/phongTro.type';

type ViewTab = 'active' | 'archived';

function formatArchivedDate(value: string | null | undefined): string {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function QuanLyPhongTroPage() {
  const { showSuccess, showError, showConfirm } = useAlertModal();

  const [viewTab, setViewTab] = useState<ViewTab>('active');
  const [khuTroList, setKhuTroList] = useState<KhuTroItem[]>([]);
  const [phongList, setPhongList] = useState<PhongItem[]>([]);
  const [selectedMaKhu, setSelectedMaKhu] = useState<number>(0); // 0 = Tất cả
  const [statusFilter, setStatusFilter] = useState<RoomStatus | ''>('');
  const [keyword, setKeyword] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [restoringId, setRestoringId] = useState<number | null>(null);

  const fetchKhuTroList = useCallback(async () => {
    try {
      const khuRes = await KhuTroService.getList({
        status: viewTab === 'active' ? 'active' : 'all',
      });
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
  }, [viewTab, showError]);

  const fetchRooms = useCallback(async () => {
    try {
      setLoading(true);
      const phongRes = await PhongTroService.getList({
        maKhu: selectedMaKhu || undefined,
        trangThai: statusFilter || undefined,
        keyword: keyword || undefined,
        status: viewTab,
      });
      setPhongList(phongRes.data || []);
    } catch (err: unknown) {
      if (err instanceof Error) showError(err.message);
    } finally {
      setLoading(false);
    }
  }, [selectedMaKhu, statusFilter, keyword, viewTab, showError]);

  useEffect(() => {
    fetchKhuTroList();
  }, [fetchKhuTroList]);

  useEffect(() => {
    fetchRooms();
  }, [fetchRooms]);

  const handleDeletePhong = (room: PhongItem) => {
    showConfirm(
      `Bạn có chắc chắn muốn xóa phòng "${room.TenPhong}" (${room.TenKhu}) không? Nếu phòng đã có lịch sử Hợp đồng, Điện nước hoặc Đặt phòng, hệ thống sẽ chuyển sang mục Lưu trữ để bảo toàn dữ liệu; nếu là phòng trắng sẽ xóa vĩnh viễn cùng hình ảnh.`,
      'Xác nhận xóa / lưu trữ Phòng trọ',
      async () => {
        try {
          const res = await PhongTroService.delete(room.MaPhong);
          const isSoft = res.data?.mode === 'soft';
          showSuccess(
            res.message ||
              (isSoft
                ? `Đã chuyển phòng ${room.TenPhong} sang mục Lưu trữ!`
                : `Đã xóa vĩnh viễn phòng ${room.TenPhong} thành công!`)
          );
          fetchRooms();
          fetchKhuTroList();
        } catch (err: unknown) {
          if (err instanceof Error) {
            showError(err.message, 'Không thể xóa phòng', 3.5);
          }
        }
      }
    );
  };

  const handleRestorePhong = (room: PhongItem) => {
    showConfirm(
      `Bạn muốn khôi phục phòng "${room.TenPhong}" (${room.TenKhu}) về danh sách đang hoạt động?`,
      'Xác nhận khôi phục Phòng trọ',
      async () => {
        try {
          setRestoringId(room.MaPhong);
          const res = await PhongTroService.restore(room.MaPhong);
          showSuccess(
            res.message || `Đã khôi phục phòng ${room.TenPhong} thành công!`
          );
          fetchRooms();
          fetchKhuTroList();
        } catch (err: unknown) {
          if (err instanceof Error) {
            showError(err.message, 'Không thể khôi phục phòng', 3.5);
          }
        } finally {
          setRestoringId(null);
        }
      }
    );
  };

  const renderStatusBadge = (room: PhongItem) => {
    if (room.DeletedAt) {
      return (
        <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-slate-800 text-white border border-slate-600">
          Đã lưu trữ
        </span>
      );
    }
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

            {/* 2. Tab Đang hoạt động / Lưu trữ & Thanh lọc theo Cơ sở */}
            <div className="flex flex-col gap-3">
              <div className="inline-flex items-center gap-2 bg-slate-100 p-1 rounded-full self-start">
                <button
                  type="button"
                  onClick={() => {
                    setViewTab('active');
                    setStatusFilter('');
                  }}
                  className={`px-4 py-1.5 rounded-full text-xs font-bold transition cursor-pointer ${
                    viewTab === 'active'
                      ? 'bg-[#00FFCC] text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Đang hoạt động
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setViewTab('archived');
                    setStatusFilter('');
                  }}
                  className={`px-4 py-1.5 rounded-full text-xs font-bold transition cursor-pointer ${
                    viewTab === 'archived'
                      ? 'bg-slate-800 text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Lưu trữ
                </button>
              </div>

              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {khuTroList.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setSelectedMaKhu(0)}
                    className={`px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                      selectedMaKhu === 0
                        ? 'bg-[#00FFCC] text-slate-900 border border-teal-400 shadow-xs'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    Tất cả cơ sở
                    {viewTab === 'active'
                      ? ` (${khuTroList.reduce((acc, k) => acc + Number(k.TongSoPhong || 0), 0)})`
                      : ''}
                  </button>
                )}

                {khuTroList.map((khu) => (
                  <button
                    key={khu.MaKhu}
                    type="button"
                    onClick={() => setSelectedMaKhu(khu.MaKhu)}
                    className={`px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                      selectedMaKhu === khu.MaKhu
                        ? 'bg-[#00FFCC] text-slate-900 border border-teal-400 shadow-xs'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {khu.TenKhu}
                    {khu.DeletedAt
                      ? ' (Lưu trữ)'
                      : viewTab === 'active'
                        ? ` (${khu.TongSoPhong || 0})`
                        : ''}
                  </button>
                ))}
              </div>
            </div>

            {/* 3. Bộ lọc & Tìm kiếm phòng */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
              <div className={viewTab === 'active' ? 'sm:col-span-5' : 'sm:col-span-12'}>
                <input
                  type="text"
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  placeholder="Tìm kiếm theo tên phòng (VD: P.101, P.205)..."
                  className="w-full px-4 py-2.5 bg-white border border-slate-300 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#00FFCC]"
                />
              </div>

              {viewTab === 'active' && (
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
                          ? 'bg-[#00FFCC] text-slate-900'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* 4. Lưới Thẻ Phòng Trọ */}
            {loading ? (
              <div className="py-16 text-center text-sm text-slate-500">
                Đang tải danh sách phòng trọ...
              </div>
            ) : phongList.length === 0 ? (
              <div className="py-16 text-center bg-slate-50 rounded-2xl border border-slate-200 p-6">
                <p className="text-base font-bold text-slate-700">
                  {viewTab === 'archived'
                    ? 'Chưa có phòng trọ nào trong mục Lưu trữ.'
                    : 'Không tìm thấy phòng trọ nào phù hợp!'}
                </p>
                {viewTab === 'active' && (
                  <p className="text-xs text-slate-500 mt-1">
                    Hãy thử thay đổi bộ lọc hoặc bấm &quot;+ Thêm Phòng Mới&quot; để khởi tạo phòng.
                  </p>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {phongList.map((room) => {
                  const isArchived = Boolean(room.DeletedAt);
                  return (
                    <div
                      key={room.MaPhong}
                      className={`rounded-2xl border shadow-xs hover:shadow-md transition overflow-hidden flex flex-col ${
                        isArchived
                          ? 'bg-slate-50/80 border-slate-300'
                          : 'bg-white border-slate-200'
                      }`}
                    >
                      <div className="relative h-48 w-full bg-slate-100 overflow-hidden">
                        <img
                          src={resolveRoomImageUrl(room.AnhDaiDien)}
                          alt={room.TenPhong}
                          className={`w-full h-full object-cover ${
                            isArchived ? 'grayscale-[35%] opacity-90' : ''
                          }`}
                        />
                        <div className="absolute top-3 left-3">
                          <span className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-slate-900/80 text-[#00FFCC] backdrop-blur-xs">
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
                              {Number(room.DienTich)} m² · Tối đa {room.SoNguoiToiDa} người
                            </span>
                          </div>

                          <p className="mt-1 text-base font-extrabold text-teal-700">
                            {Number(room.Gia).toLocaleString('vi-VN')} đ / tháng
                          </p>

                          {isArchived && room.DeletedAt && (
                            <p className="mt-1.5 text-[11px] text-slate-500">
                              <strong>Lưu trữ lúc:</strong>{' '}
                              {formatArchivedDate(room.DeletedAt)}
                            </p>
                          )}

                          {isArchived && room.KhuDaLuuTru && (
                            <p className="mt-1 text-[11px] font-semibold text-amber-700">
                              Cơ sở chứa phòng này đang ở mục Lưu trữ — cần khôi phục cơ sở trước.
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

                        <div className="pt-3 border-t border-slate-100 flex items-center gap-2">
                          <Link
                            href={`/chuTro/phongTro/chiTiet/${room.MaPhong}`}
                            className="flex-1 py-2 text-center rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-900 text-xs font-bold transition no-underline"
                          >
                            Chi tiết
                          </Link>

                          {isArchived ? (
                            <button
                              type="button"
                              disabled={restoringId === room.MaPhong}
                              onClick={() => handleRestorePhong(room)}
                              className="flex-1 py-2 rounded-xl bg-[#00FFCC] hover:bg-[#00e6b8] text-slate-900 border border-teal-400 text-xs font-bold transition cursor-pointer disabled:opacity-60"
                            >
                              {restoringId === room.MaPhong
                                ? 'Đang khôi phục...'
                                : 'Khôi phục'}
                            </button>
                          ) : (
                            <>
                              <Link
                                href={`/chuTro/phongTro/sua/${room.MaPhong}`}
                                className="flex-1 py-2 text-center rounded-xl bg-[#00FFCC] hover:bg-[#00e6b8] text-slate-900 text-xs font-bold transition no-underline"
                              >
                                Sửa
                              </Link>
                              <button
                                type="button"
                                onClick={() => handleDeletePhong(room)}
                                className="px-3 py-2 rounded-xl border border-red-200 bg-white hover:bg-red-50 text-red-600 text-xs font-bold transition cursor-pointer"
                              >
                                Xóa
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </main>
        </div>
      )}
    </ProtectedRoute>
  );
}