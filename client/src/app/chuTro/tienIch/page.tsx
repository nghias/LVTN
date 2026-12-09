'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import ProtectedRoute from '@/components/common/ProtectedRoute';
import QuanLyHeader from '@/components/layout/QuanLyHeader';
import { useAlertModal } from '@/components/common/AlertModalProvider';
import { tienIchService, TienIchItem } from '@/services/tienIch.service';
import { TienIchStatus } from '@/types/phongTro.type';

type StatusFilter = 'ALL' | TienIchStatus;

export default function QuanLyTienIchPage() {
  const router = useRouter();
  const { showConfirm, showSuccess, showError } = useAlertModal();

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [danhSach, setDanhSach] = useState<TienIchItem[]>([]);
  const [search, setSearch] = useState<string>('');
  const [submittedSearch, setSubmittedSearch] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [togglingId, setTogglingId] = useState<number | null>(null);

  const [conflictModal, setConflictModal] = useState<{
    item: TienIchItem;
    message: string;
  } | null>(null);

  const fetchTienIch = useCallback(async () => {
    try {
      setLoading(true);
      const res = await tienIchService.getList({
        search: submittedSearch,
        trangThai: statusFilter,
      });
      if (res.success) {
        setDanhSach(res.data || []);
      } else {
        showError(res.message || 'Không thể tải danh sách tiện ích');
      }
    } catch {
      showError('Lỗi kết nối máy chủ');
    } finally {
      setLoading(false);
    }
  }, [submittedSearch, statusFilter, showError]);

  useEffect(() => {
    fetchTienIch();
  }, [fetchTienIch]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittedSearch(search.trim());
  };

  const handleResetSearch = () => {
    setSearch('');
    setSubmittedSearch('');
  };

  const handleUpdateTrangThai = async (
    item: TienIchItem,
    nextTrangThai: TienIchStatus
  ) => {
    try {
      setTogglingId(item.MaTI);
      const res = await tienIchService.updateTrangThai(
        item.MaTI,
        nextTrangThai
      );
      if (res.success) {
        showSuccess(
          res.message ||
            (nextTrangThai === 'NgungSuDung'
              ? `Đã chuyển tiện ích "${item.TenTI}" sang Ngừng sử dụng!`
              : `Đã kích hoạt lại tiện ích "${item.TenTI}"!`)
        );
        setConflictModal(null);
        fetchTienIch();
      } else {
        showError(res.message || 'Không thể cập nhật trạng thái tiện ích');
      }
    } catch {
      showError('Lỗi kết nối máy chủ');
    } finally {
      setTogglingId(null);
    }
  };

  const handleToggleTrangThaiClick = (item: TienIchItem) => {
    const nextTrangThai: TienIchStatus =
      item.TrangThai === 'DangSuDung' ? 'NgungSuDung' : 'DangSuDung';
    const msg =
      nextTrangThai === 'NgungSuDung'
        ? `Chuyển tiện ích "${item.TenTI}" sang trạng thái Ngừng sử dụng? Tiện ích này sẽ ẩn khỏi danh sách chọn mới và trang chủ.`
        : `Kích hoạt lại tiện ích "${item.TenTI}" về trạng thái Đang sử dụng?`;

    showConfirm(
      msg,
      nextTrangThai === 'NgungSuDung'
        ? 'Xác nhận ngừng sử dụng tiện ích'
        : 'Xác nhận kích hoạt tiện ích',
      () => handleUpdateTrangThai(item, nextTrangThai),
      'Xác nhận',
      'Hủy'
    );
  };

  const handleDelete = (item: TienIchItem) => {
    showConfirm(
      `Bạn có chắc chắn muốn xóa vĩnh viễn tiện ích "${item.TenTI}" không? Hệ thống chỉ cho phép xóa khi tiện ích chưa gắn cho phòng nào.`,
      'Xác nhận xóa tiện ích',
      async () => {
        try {
          const res = await tienIchService.delete(item.MaTI);
          if (res.success) {
            showSuccess(
              res.message || `Đã xóa tiện ích "${item.TenTI}" thành công!`
            );
            fetchTienIch();
          } else if (
            res.status === 409 ||
            res.code === 'REFERENTIAL_CONFLICT'
          ) {
            setConflictModal({
              item,
              message:
                res.message ||
                'Không thể xóa tiện ích vì đang có phòng sử dụng. Bạn có thể chuyển sang trạng thái Ngừng sử dụng.',
            });
          } else {
            showError(res.message || 'Không thể xóa tiện ích');
          }
        } catch {
          showError('Lỗi kết nối khi xóa tiện ích');
        }
      },
      'Xác nhận xóa',
      'Hủy'
    );
  };

  const renderStatusBadge = (item: TienIchItem) => {
    if (item.TrangThai === 'NgungSuDung') {
      return (
        <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 whitespace-nowrap">
          Ngừng sử dụng
        </span>
      );
    }
    return (
      <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 whitespace-nowrap">
        Đang sử dụng
      </span>
    );
  };

  return (
    <ProtectedRoute allowedRoles={['ChuTro', 'QuanLy']}>
      {(user) => (
        <div className="min-h-screen flex flex-col bg-white text-slate-900">
          <QuanLyHeader user={user} />

          <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
            {/* Tiêu đề trang */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-6 border-b border-slate-200">
              <div>
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                  Quản Lý Danh Mục Tiện Ích
                </h1>
                <p className="text-xs text-slate-500 mt-1">
                  Thiết lập các tiện ích phòng trọ, gán phòng áp dụng và quản lý trạng thái sử dụng.
                </p>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => router.push('/chuTro/tienIch/them')}
                  className="px-5 py-2.5 rounded-full bg-[#00FFCC] hover:bg-[#00e6b8] text-slate-900 border border-teal-300 text-xs font-bold shadow-xs transition cursor-pointer whitespace-nowrap"
                >
                  + Thêm Tiện Ích
                </button>
              </div>
            </div>

            {/* Bộ lọc trạng thái */}
            <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex flex-wrap items-center gap-1.5 bg-slate-50 border border-slate-200 p-1 rounded-full">
                {(
                  [
                    { key: 'ALL', label: 'Tất cả' },
                    { key: 'DangSuDung', label: 'Đang sử dụng' },
                    { key: 'NgungSuDung', label: 'Ngừng sử dụng' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setStatusFilter(tab.key)}
                    className={`px-4 py-1.5 rounded-full text-xs font-bold transition cursor-pointer ${
                      statusFilter === tab.key
                        ? 'bg-[#00FFCC] text-slate-900 border border-teal-300 shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="text-xs font-semibold text-slate-600 whitespace-nowrap">
                Tổng cộng:{' '}
                <span className="text-slate-900 font-bold">
                  {danhSach.length}
                </span>{' '}
                tiện ích
              </div>
            </div>

            {/* Thanh tìm kiếm */}
            <div className="mt-4 flex flex-col md:flex-row md:items-center justify-between gap-4 bg-slate-50 p-4 rounded-2xl border border-slate-200">
              <form onSubmit={handleSearchSubmit} className="flex flex-1 gap-2">
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Tìm theo tên tiện ích hoặc mô tả chi tiết..."
                  className="flex-1 px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-[#00FFCC]"
                />
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-[#00FFCC] hover:bg-[#00e6b8] text-slate-900 border border-teal-300 text-xs font-bold shadow-2xs transition cursor-pointer whitespace-nowrap"
                >
                  Tìm kiếm
                </button>
                {(search || submittedSearch) && (
                  <button
                    type="button"
                    onClick={handleResetSearch}
                    className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-600 text-xs font-semibold hover:bg-slate-100 transition cursor-pointer whitespace-nowrap"
                  >
                    Đặt lại
                  </button>
                )}
              </form>
            </div>

            {/* Danh sách tiện ích */}
            {loading ? (
              <div className="py-16 text-center text-slate-500 text-sm font-medium">
                Đang tải danh sách tiện ích...
              </div>
            ) : danhSach.length === 0 ? (
              <div className="mt-8 p-12 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-300">
                <p className="text-sm text-slate-600 font-medium">
                  Không tìm thấy tiện ích nào phù hợp.
                </p>
                {statusFilter === 'ALL' && !submittedSearch && (
                  <button
                    type="button"
                    onClick={() => router.push('/chuTro/tienIch/them')}
                    className="mt-4 px-5 py-2.5 rounded-full bg-[#00FFCC] text-slate-900 border border-teal-300 text-xs font-bold hover:bg-[#00e6b8] transition cursor-pointer"
                  >
                    + Thêm tiện ích đầu tiên
                  </button>
                )}
              </div>
            ) : (
              <>
                {/* Bảng trên Máy tính */}
                <div className="hidden md:block mt-6 overflow-x-auto rounded-2xl border border-slate-200 shadow-xs">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-xs uppercase tracking-wider">
                        <th className="py-3.5 px-4 font-bold whitespace-nowrap w-56">
                          Tên Tiện Ích
                        </th>
                        <th className="py-3.5 px-4 font-bold">
                          Mô Tả Chi Tiết
                        </th>
                        <th className="py-3.5 px-4 font-bold text-center whitespace-nowrap w-36">
                          Trạng Thái
                        </th>
                        <th className="py-3.5 px-4 font-bold text-center whitespace-nowrap w-36">
                          Phòng Áp Dụng
                        </th>
                        <th className="py-3.5 px-4 font-bold text-right whitespace-nowrap w-72">
                          Thao Tác
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-xs">
                      {danhSach.map((item) => {
                        const isPaused = item.TrangThai === 'NgungSuDung';
                        const isToggling = togglingId === item.MaTI;
                        return (
                          <tr
                            key={item.MaTI}
                            className={`transition ${
                              isPaused
                                ? 'bg-slate-50/70 hover:bg-slate-100/70'
                                : 'hover:bg-slate-50/80'
                            }`}
                          >
                            <td className="py-4 px-4 font-bold text-slate-900 whitespace-nowrap">
                              {item.TenTI}
                            </td>
                            <td className="py-4 px-4 text-slate-600 text-xs leading-relaxed">
                              {item.MoTa || (
                                <span className="italic text-slate-400">
                                  Chưa có mô tả
                                </span>
                              )}
                            </td>
                            <td className="py-4 px-4 text-center whitespace-nowrap">
                              {renderStatusBadge(item)}
                            </td>
                            <td className="py-4 px-4 text-center whitespace-nowrap">
                              <span className="inline-block px-3 py-1 rounded-full text-xs font-bold bg-[#00FFCC]/30 text-slate-900 border border-[#00FFCC] whitespace-nowrap">
                                {user.Quyen === 'ChuTro'
                                  ? `${item.TongSoPhongApDung ?? item.SoPhongSuDung ?? 0} phòng`
                                  : `${item.SoPhongApDungTrongQuyen ?? 0} phòng`}
                              </span>
                            </td>
                            <td className="py-4 px-4 text-right whitespace-nowrap">
                              <div className="inline-flex items-center justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    router.push(
                                      `/chuTro/tienIch/sua/${item.MaTI}`
                                    )
                                  }
                                  className="px-3 py-1.5 rounded-xl bg-white hover:bg-[#00FFCC]/20 text-slate-800 border border-slate-300 text-xs font-bold transition cursor-pointer whitespace-nowrap"
                                >
                                  Sửa & Gán phòng
                                </button>
                                <button
                                  type="button"
                                  disabled={isToggling}
                                  onClick={() =>
                                    handleToggleTrangThaiClick(item)
                                  }
                                  className={`px-3 py-1.5 rounded-xl border text-xs font-bold transition cursor-pointer disabled:opacity-60 whitespace-nowrap ${
                                    isPaused
                                      ? 'bg-[#00FFCC] hover:bg-[#00e6b8] text-slate-900 border-teal-300'
                                      : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200'
                                  }`}
                                >
                                  {isToggling
                                    ? 'Đang xử lý...'
                                    : isPaused
                                      ? 'Kích hoạt'
                                      : 'Ngừng dùng'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDelete(item)}
                                  className="px-3 py-1.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs font-bold transition cursor-pointer whitespace-nowrap"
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

                {/* Thẻ Card trên Điện thoại (ẩn hoàn toàn MaTI) */}
                <div className="grid grid-cols-1 gap-4 mt-6 md:hidden">
                  {danhSach.map((item) => {
                    const isPaused = item.TrangThai === 'NgungSuDung';
                    const isToggling = togglingId === item.MaTI;
                    return (
                      <div
                        key={item.MaTI}
                        className={`p-4 rounded-2xl border shadow-xs flex flex-col justify-between gap-3 ${
                          isPaused
                            ? 'border-amber-200 bg-slate-50'
                            : 'border-slate-200 bg-white'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            {renderStatusBadge(item)}
                            <h3 className="text-base font-bold text-slate-900 mt-1.5">
                              {item.TenTI}
                            </h3>
                          </div>
                          <span className="px-3 py-1 rounded-full text-xs font-bold bg-[#00FFCC]/30 text-slate-900 border border-[#00FFCC] whitespace-nowrap shrink-0">
                            {user.Quyen === 'ChuTro'
                              ? `${item.TongSoPhongApDung ?? item.SoPhongSuDung ?? 0} phòng`
                              : `${item.SoPhongApDungTrongQuyen ?? 0} phòng`}
                          </span>
                        </div>

                        <p className="text-xs text-slate-600">
                          {item.MoTa || 'Chưa có mô tả chi tiết'}
                        </p>

                        <div className="flex flex-wrap justify-end gap-2 pt-3 border-t border-slate-100">
                          <button
                            type="button"
                            onClick={() =>
                              router.push(`/chuTro/tienIch/sua/${item.MaTI}`)
                            }
                            className="px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-slate-800 text-xs font-bold cursor-pointer"
                          >
                            Sửa & Gán phòng
                          </button>
                          <button
                            type="button"
                            disabled={isToggling}
                            onClick={() => handleToggleTrangThaiClick(item)}
                            className={`px-3.5 py-2 rounded-xl border text-xs font-bold cursor-pointer disabled:opacity-60 ${
                              isPaused
                                ? 'bg-[#00FFCC] text-slate-900 border-teal-300'
                                : 'bg-amber-50 text-amber-800 border-amber-200'
                            }`}
                          >
                            {isToggling
                              ? 'Đang xử lý...'
                              : isPaused
                                ? 'Kích hoạt'
                                : 'Ngừng dùng'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(item)}
                            className="px-3.5 py-2 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-bold cursor-pointer"
                          >
                            Xóa
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </main>

          {/* Hộp thoại xử lý 409 Conflict — gợi ý chuyển sang Ngừng sử dụng */}
          {conflictModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-500/40 backdrop-blur-[2px] p-4">
              <div className="bg-white border border-amber-200 rounded-3xl max-w-md w-full p-6 shadow-xl space-y-4">
                <div className="space-y-1.5">
                  <span className="inline-block px-3 py-1 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800">
                    Đang có phòng sử dụng
                  </span>
                  <h3 className="text-base font-bold text-slate-900">
                    Không thể xóa tiện ích &quot;{conflictModal.item.TenTI}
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
                  {conflictModal.item.TrangThai !== 'NgungSuDung' && (
                    <button
                      type="button"
                      disabled={togglingId === conflictModal.item.MaTI}
                      onClick={() =>
                        handleUpdateTrangThai(
                          conflictModal.item,
                          'NgungSuDung'
                        )
                      }
                      className="px-4 py-2 rounded-xl bg-[#00FFCC] hover:bg-[#00e6b8] text-slate-900 border border-teal-300 text-xs font-bold cursor-pointer disabled:opacity-60"
                    >
                      {togglingId === conflictModal.item.MaTI
                        ? 'Đang chuyển...'
                        : 'Chuyển sang Ngừng sử dụng'}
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