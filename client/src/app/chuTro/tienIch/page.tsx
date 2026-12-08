'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import ProtectedRoute from '@/components/common/ProtectedRoute';
import QuanLyHeader from '@/components/layout/QuanLyHeader';
import { useAlertModal } from '@/components/common/AlertModalProvider';
import { tienIchService, TienIchItem } from '@/services/tienIch.service';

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

export default function QuanLyTienIchPage() {
  const router = useRouter();
  const { showConfirm, showSuccess, showError } = useAlertModal();

  const [viewTab, setViewTab] = useState<ViewTab>('active');
  const [danhSach, setDanhSach] = useState<TienIchItem[]>([]);
  const [search, setSearch] = useState<string>('');
  const [submittedSearch, setSubmittedSearch] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [restoringId, setRestoringId] = useState<number | null>(null);

  const fetchTienIch = useCallback(async () => {
    try {
      setLoading(true);
      const res = await tienIchService.getList({
        search: submittedSearch,
        status: viewTab,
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
  }, [submittedSearch, viewTab, showError]);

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

  const handleDelete = (item: TienIchItem) => {
    showConfirm(
      `Bạn có chắc chắn muốn xóa tiện ích "${item.TenTI}" không? Nếu tiện ích đang được gắn cho phòng trọ, hệ thống sẽ chuyển sang mục Lưu trữ để bảo toàn dữ liệu; nếu chưa gắn cho phòng nào sẽ xóa vĩnh viễn.`,
      'Xác nhận xóa / lưu trữ tiện ích',
      async () => {
        try {
          const res = await tienIchService.delete(item.MaTI);
          if (res.success) {
            const isSoft = res.data?.mode === 'soft';
            showSuccess(
              res.message ||
                (isSoft
                  ? `Đã chuyển tiện ích "${item.TenTI}" sang mục Lưu trữ!`
                  : `Đã xóa vĩnh viễn tiện ích "${item.TenTI}" thành công!`)
            );
            fetchTienIch();
          } else {
            showError(res.message || 'Không thể xóa tiện ích');
          }
        } catch {
          showError('Lỗi kết nối khi xóa tiện ích');
        }
      },
      'Xác nhận',
      'Hủy'
    );
  };

  const handleRestore = (item: TienIchItem) => {
    showConfirm(
      `Bạn muốn khôi phục tiện ích "${item.TenTI}" về trạng thái đang sử dụng?`,
      'Xác nhận khôi phục tiện ích',
      async () => {
        try {
          setRestoringId(item.MaTI);
          const res = await tienIchService.restore(item.MaTI);
          if (res.success) {
            showSuccess(
              res.message || `Đã khôi phục tiện ích "${item.TenTI}" thành công!`
            );
            fetchTienIch();
          } else {
            showError(res.message || 'Không thể khôi phục tiện ích');
          }
        } catch {
          showError('Lỗi kết nối khi khôi phục tiện ích');
        } finally {
          setRestoringId(null);
        }
      },
      'Khôi phục',
      'Hủy'
    );
  };

  const renderStatusBadge = (item: TienIchItem) => {
    if (item.DeletedAt) {
      return (
        <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-200 text-slate-700 whitespace-nowrap">
          Đã lưu trữ
        </span>
      );
    }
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
                  Thiết lập các tiện ích phòng trọ, gán phòng áp dụng và quản lý dữ liệu lưu trữ.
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

            {/* Tab Đang hoạt động / Lưu trữ */}
            <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex items-center gap-2 bg-slate-100 p-1 rounded-full">
                <button
                  type="button"
                  onClick={() => setViewTab('active')}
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
                  onClick={() => setViewTab('archived')}
                  className={`px-4 py-1.5 rounded-full text-xs font-bold transition cursor-pointer ${
                    viewTab === 'archived'
                      ? 'bg-slate-800 text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Lưu trữ
                </button>
              </div>

              <div className="text-xs font-semibold text-slate-600 whitespace-nowrap">
                Tổng cộng:{' '}
                <span className="text-slate-900 font-bold">{danhSach.length}</span>{' '}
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
                  placeholder="Tìm theo tên tiện ích, mô tả hoặc mã..."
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
                  {viewTab === 'archived'
                    ? 'Chưa có tiện ích nào trong mục Lưu trữ.'
                    : 'Không tìm thấy tiện ích nào phù hợp.'}
                </p>
                {viewTab === 'active' && (
                  <button
                    type="button"
                    onClick={() => router.push('/chuTro/tienIch/them')}
                    className="mt-4 px-5 py-2.5 rounded-full bg-[#00FFCC] text-slate-900 text-xs font-bold hover:bg-[#00e6b8] transition cursor-pointer"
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
                        <th className="py-3.5 px-4 font-bold">Mô Tả Chi Tiết</th>
                        <th className="py-3.5 px-4 font-bold text-center whitespace-nowrap w-36">
                          Trạng Thái
                        </th>
                        <th className="py-3.5 px-4 font-bold text-center whitespace-nowrap w-36">
                          Phòng Áp Dụng
                        </th>
                        <th className="py-3.5 px-4 font-bold text-right whitespace-nowrap w-52">
                          Thao Tác
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-xs">
                      {danhSach.map((item) => {
                        const isArchived = Boolean(item.DeletedAt);
                        return (
                          <tr
                            key={item.MaTI}
                            className={`transition ${
                              isArchived
                                ? 'bg-slate-50/70 hover:bg-slate-100/70'
                                : 'hover:bg-slate-50/80'
                            }`}
                          >
                            <td className="py-4 px-4 font-bold text-slate-900 whitespace-nowrap">
                              <div>{item.TenTI}</div>
                              {isArchived && item.DeletedAt && (
                                <div className="text-[11px] font-normal text-slate-500 mt-0.5">
                                  Lưu trữ: {formatArchivedDate(item.DeletedAt)}
                                </div>
                              )}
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
                                {isArchived ? (
                                  <button
                                    type="button"
                                    disabled={restoringId === item.MaTI}
                                    onClick={() => handleRestore(item)}
                                    className="px-4 py-1.5 rounded-xl bg-[#00FFCC] hover:bg-[#00e6b8] text-slate-900 border border-teal-400 text-xs font-bold transition cursor-pointer disabled:opacity-60 whitespace-nowrap"
                                  >
                                    {restoringId === item.MaTI
                                      ? 'Đang khôi phục...'
                                      : 'Khôi phục'}
                                  </button>
                                ) : (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        router.push(`/chuTro/tienIch/sua/${item.MaTI}`)
                                      }
                                      className="px-3.5 py-1.5 rounded-xl bg-amber-100 text-amber-800 text-xs font-bold hover:bg-amber-200 transition cursor-pointer whitespace-nowrap"
                                    >
                                      Sửa & Gán phòng
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDelete(item)}
                                      className="px-3.5 py-1.5 rounded-xl bg-red-100 text-red-700 text-xs font-bold hover:bg-red-200 transition cursor-pointer whitespace-nowrap"
                                    >
                                      Xóa
                                    </button>
                                  </>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Thẻ Card trên Điện thoại */}
                <div className="grid grid-cols-1 gap-4 mt-6 md:hidden">
                  {danhSach.map((item) => {
                    const isArchived = Boolean(item.DeletedAt);
                    return (
                      <div
                        key={item.MaTI}
                        className={`p-4 rounded-2xl border shadow-xs flex flex-col justify-between gap-3 ${
                          isArchived
                            ? 'border-slate-300 bg-slate-50/80'
                            : 'border-slate-200 bg-white'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-bold text-slate-400">
                                Mã #{item.MaTI}
                              </span>
                              {renderStatusBadge(item)}
                            </div>
                            <h3 className="text-base font-bold text-slate-900 mt-1">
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

                        {isArchived && item.DeletedAt && (
                          <p className="text-[11px] text-slate-500">
                            <strong>Lưu trữ lúc:</strong>{' '}
                            {formatArchivedDate(item.DeletedAt)}
                          </p>
                        )}

                        <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                          {isArchived ? (
                            <button
                              type="button"
                              disabled={restoringId === item.MaTI}
                              onClick={() => handleRestore(item)}
                              className="px-4 py-2 rounded-xl bg-[#00FFCC] hover:bg-[#00e6b8] text-slate-900 border border-teal-400 text-xs font-bold cursor-pointer disabled:opacity-60"
                            >
                              {restoringId === item.MaTI
                                ? 'Đang khôi phục...'
                                : 'Khôi phục'}
                            </button>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  router.push(`/chuTro/tienIch/sua/${item.MaTI}`)
                                }
                                className="px-4 py-2 rounded-xl bg-amber-100 text-amber-800 text-xs font-bold cursor-pointer"
                              >
                                Sửa & Gán phòng
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDelete(item)}
                                className="px-4 py-2 rounded-xl bg-red-100 text-red-700 text-xs font-bold cursor-pointer"
                              >
                                Xóa
                              </button>
                            </>
                          )}
                        </div>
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