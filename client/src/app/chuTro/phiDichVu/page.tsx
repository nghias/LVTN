'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import ProtectedRoute from '@/components/common/ProtectedRoute';
import QuanLyHeader from '@/components/layout/QuanLyHeader';
import { useAlertModal } from '@/components/common/AlertModalProvider';
import {
  dichVuService,
  DichVuItem,
  DichVuKhuOption,
  NHOM_DICH_VU_OPTIONS,
  CACH_TINH_OPTIONS,
} from '@/services/dichVu.service';
import { CachTinhDichVu } from '@/types/phongTro.type';

type ViewTab = 'active' | 'archived';

const NHOM_LABEL_MAP: Record<string, string> = Object.fromEntries(
  NHOM_DICH_VU_OPTIONS.map((opt) => [opt.value, opt.label])
);

const CACH_TINH_LABEL_MAP: Record<CachTinhDichVu, string> = Object.fromEntries(
  CACH_TINH_OPTIONS.map((opt) => [opt.value, opt.label])
) as Record<CachTinhDichVu, string>;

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

export default function QuanLyPhiDichVuPage() {
  const router = useRouter();
  const { showConfirm, showSuccess, showError } = useAlertModal();

  const [viewTab, setViewTab] = useState<ViewTab>('active');
  const [danhSach, setDanhSach] = useState<DichVuItem[]>([]);
  const [khuTroList, setKhuTroList] = useState<DichVuKhuOption[]>([]);

  const [search, setSearch] = useState<string>('');
  const [submittedSearch, setSubmittedSearch] = useState<string>('');
  const [selectedMaKhu, setSelectedMaKhu] = useState<string>('ALL');
  const [selectedNhom, setSelectedNhom] = useState<string>('ALL');
  const [selectedCachTinh, setSelectedCachTinh] = useState<string>('ALL');

  const [loading, setLoading] = useState<boolean>(true);
  const [restoringId, setRestoringId] = useState<number | null>(null);

  const formatVND = (val: number | string) => {
    const num = Math.round(Number(val) || 0);
    return num.toLocaleString('vi-VN') + ' đ';
  };

  const fetchDichVu = useCallback(async () => {
    try {
      setLoading(true);
      const res = await dichVuService.getList({
        search: submittedSearch,
        status: viewTab,
        maKhu: selectedMaKhu,
        nhomDichVu: selectedNhom,
        cachTinh: selectedCachTinh as CachTinhDichVu | 'ALL',
      });
      if (res.success) {
        setDanhSach(res.data || []);
        if (Array.isArray(res.khuTroList)) {
          setKhuTroList(res.khuTroList);
        }
      } else {
        showError(res.message || 'Không thể tải danh sách phí dịch vụ');
      }
    } catch {
      showError('Lỗi kết nối máy chủ');
    } finally {
      setLoading(false);
    }
  }, [submittedSearch, viewTab, selectedMaKhu, selectedNhom, selectedCachTinh, showError]);

  useEffect(() => {
    fetchDichVu();
  }, [fetchDichVu]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittedSearch(search.trim());
  };

  const handleResetFilters = () => {
    setSearch('');
    setSubmittedSearch('');
    setSelectedMaKhu('ALL');
    setSelectedNhom('ALL');
    setSelectedCachTinh('ALL');
  };

  const handleDelete = (item: DichVuItem) => {
    showConfirm(
      `Bạn có chắc chắn muốn xóa phí dịch vụ "${item.TenDV}" (${item.TenPhamVi}) không? Nếu dịch vụ đã phát sinh hợp đồng hoặc hóa đơn, hệ thống sẽ chuyển sang mục Lưu trữ để bảo toàn lịch sử; nếu chưa phát sinh dữ liệu sẽ xóa vĩnh viễn.`,
      'Xác nhận xóa / lưu trữ phí dịch vụ',
      async () => {
        try {
          const res = await dichVuService.delete(item.MaDV);
          if (res.success) {
            const isSoft = res.data?.mode === 'soft';
            showSuccess(
              res.message ||
                (isSoft
                  ? `Đã chuyển phí dịch vụ "${item.TenDV}" sang mục Lưu trữ!`
                  : `Đã xóa vĩnh viễn phí dịch vụ "${item.TenDV}" thành công!`)
            );
            fetchDichVu();
          } else {
            showError(res.message || 'Không thể xóa phí dịch vụ');
          }
        } catch {
          showError('Lỗi kết nối khi xóa phí dịch vụ');
        }
      },
      'Xác nhận',
      'Hủy'
    );
  };

  const handleRestore = (item: DichVuItem) => {
    showConfirm(
      `Bạn muốn khôi phục phí dịch vụ "${item.TenDV}" (${item.TenPhamVi}) về trạng thái đang áp dụng?`,
      'Xác nhận khôi phục phí dịch vụ',
      async () => {
        try {
          setRestoringId(item.MaDV);
          const res = await dichVuService.restore(item.MaDV);
          if (res.success) {
            showSuccess(
              res.message || `Đã khôi phục phí dịch vụ "${item.TenDV}" thành công!`
            );
            fetchDichVu();
          } else {
            showError(res.message || 'Không thể khôi phục phí dịch vụ');
          }
        } catch {
          showError('Lỗi kết nối khi khôi phục phí dịch vụ');
        } finally {
          setRestoringId(null);
        }
      },
      'Khôi phục',
      'Hủy'
    );
  };

  const renderStatusBadge = (item: DichVuItem) => {
    if (item.DeletedAt) {
      return (
        <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-200 text-slate-700 whitespace-nowrap">
          Đã lưu trữ
        </span>
      );
    }
    if (item.TrangThai === 'NgungApDung') {
      return (
        <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 whitespace-nowrap">
          Ngừng áp dụng
        </span>
      );
    }
    return (
      <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 whitespace-nowrap">
        Đang áp dụng
      </span>
    );
  };

  const renderScopeBadge = (item: DichVuItem) => {
    if (item.MaKhu === null) {
      return (
        <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-100 text-indigo-800 whitespace-nowrap">
          Toàn hệ thống
        </span>
      );
    }
    return (
      <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#00FFCC]/30 text-slate-900 border border-teal-300 whitespace-nowrap">
        {item.TenKhu || item.TenPhamVi}
      </span>
    );
  };

  const hasActiveFilter =
    Boolean(submittedSearch) ||
    selectedMaKhu !== 'ALL' ||
    selectedNhom !== 'ALL' ||
    selectedCachTinh !== 'ALL';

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
                  Quản Lý Phí Dịch Vụ Đa Cơ Sở
                </h1>
                <p className="text-xs text-slate-500 mt-1">
                  Thiết lập danh mục phí dịch vụ chung toàn hệ thống hoặc riêng theo từng cơ sở, phân nhóm và cách tính.
                </p>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => router.push('/chuTro/phiDichVu/them')}
                  className="px-5 py-2.5 rounded-full bg-[#00FFCC] hover:bg-[#00e6b8] text-slate-900 border border-teal-300 text-xs font-bold shadow-xs transition cursor-pointer whitespace-nowrap"
                >
                  + Thêm Phí Dịch Vụ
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
                dịch vụ
              </div>
            </div>

            {/* Thanh tìm kiếm & Bộ lọc đa chiều */}
            <div className="mt-4 bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-3">
              <form
                onSubmit={handleSearchSubmit}
                className="flex flex-col sm:flex-row gap-2"
              >
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Tìm theo tên dịch vụ, đơn vị tính, mô tả, tên cơ sở..."
                  className="flex-1 px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-[#00FFCC]"
                />
                <div className="flex gap-2">
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-xl bg-[#00FFCC] hover:bg-[#00e6b8] text-slate-900 border border-teal-300 text-xs font-bold shadow-2xs transition cursor-pointer whitespace-nowrap"
                  >
                    Tìm kiếm
                  </button>
                  {hasActiveFilter && (
                    <button
                      type="button"
                      onClick={handleResetFilters}
                      className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-600 text-xs font-semibold hover:bg-slate-100 transition cursor-pointer whitespace-nowrap"
                    >
                      Đặt lại
                    </button>
                  )}
                </div>
              </form>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <select
                  value={selectedMaKhu}
                  onChange={(e) => setSelectedMaKhu(e.target.value)}
                  className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#00FFCC]"
                >
                  <option value="ALL">Tất cả phạm vi áp dụng</option>
                  <option value="GLOBAL">Chỉ dịch vụ Toàn hệ thống</option>
                  {khuTroList.map((khu) => (
                    <option key={khu.MaKhu} value={String(khu.MaKhu)}>
                      Riêng cơ sở: {khu.TenKhu}
                    </option>
                  ))}
                </select>

                <select
                  value={selectedNhom}
                  onChange={(e) => setSelectedNhom(e.target.value)}
                  className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#00FFCC]"
                >
                  <option value="ALL">Tất cả nhóm dịch vụ</option>
                  {NHOM_DICH_VU_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      Nhóm: {opt.label}
                    </option>
                  ))}
                </select>

                <select
                  value={selectedCachTinh}
                  onChange={(e) => setSelectedCachTinh(e.target.value)}
                  className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#00FFCC]"
                >
                  <option value="ALL">Tất cả cách tính</option>
                  {CACH_TINH_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Danh sách phí dịch vụ */}
            {loading ? (
              <div className="py-16 text-center text-slate-500 text-sm font-medium">
                Đang tải danh sách phí dịch vụ...
              </div>
            ) : danhSach.length === 0 ? (
              <div className="mt-8 p-12 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-300">
                <p className="text-sm text-slate-600 font-medium">
                  {viewTab === 'archived'
                    ? 'Chưa có phí dịch vụ nào trong mục Lưu trữ.'
                    : 'Không tìm thấy khoản phí dịch vụ nào phù hợp.'}
                </p>
                {viewTab === 'active' && (
                  <button
                    type="button"
                    onClick={() => router.push('/chuTro/phiDichVu/them')}
                    className="mt-4 px-5 py-2.5 rounded-full bg-[#00FFCC] text-slate-900 text-xs font-bold hover:bg-[#00e6b8] transition cursor-pointer"
                  >
                    + Thêm phí dịch vụ mới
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
                        <th className="py-3.5 px-4 font-bold">Dịch Vụ & Nhóm</th>
                        <th className="py-3.5 px-4 font-bold whitespace-nowrap">Phạm Vi</th>
                        <th className="py-3.5 px-4 font-bold whitespace-nowrap">Đơn Giá & Cách Tính</th>
                        <th className="py-3.5 px-4 font-bold text-center whitespace-nowrap">
                          Trạng Thái
                        </th>
                        <th className="py-3.5 px-4 font-bold text-center whitespace-nowrap">
                          Hợp Đồng
                        </th>
                        <th className="py-3.5 px-4 font-bold text-right whitespace-nowrap">
                          Thao Tác
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-xs">
                      {danhSach.map((item) => {
                        const isArchived = Boolean(item.DeletedAt);
                        return (
                          <tr
                            key={item.MaDV}
                            className={`transition ${
                              isArchived
                                ? 'bg-slate-50/70 hover:bg-slate-100/70'
                                : 'hover:bg-slate-50/80'
                            }`}
                          >
                            <td className="py-4 px-4">
                              <div className="font-bold text-slate-900">{item.TenDV}</div>
                              <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-semibold">
                                  {NHOM_LABEL_MAP[item.NhomDichVu] || item.NhomDichVu}
                                </span>
                                {item.MoTa && (
                                  <span className="text-[11px] text-slate-500 line-clamp-1">
                                    {item.MoTa}
                                  </span>
                                )}
                              </div>
                              {isArchived && item.DeletedAt && (
                                <div className="text-[11px] text-slate-500 mt-1">
                                  Lưu trữ: {formatArchivedDate(item.DeletedAt)}
                                </div>
                              )}
                            </td>

                            <td className="py-4 px-4 whitespace-nowrap">
                              {renderScopeBadge(item)}
                            </td>

                            <td className="py-4 px-4 whitespace-nowrap">
                              <div className="font-bold text-teal-700">
                                {formatVND(item.DonGia)}{' '}
                                <span className="font-semibold text-slate-500">
                                  / {item.DonViTinh}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-500 mt-0.5">
                                {CACH_TINH_LABEL_MAP[item.CachTinh] || item.CachTinh}
                              </div>
                            </td>

                            <td className="py-4 px-4 text-center whitespace-nowrap">
                              {renderStatusBadge(item)}
                            </td>

                            <td className="py-4 px-4 text-center whitespace-nowrap">
                              <span className="inline-block px-3 py-1 rounded-full text-xs font-bold bg-[#00FFCC]/30 text-slate-900 border border-[#00FFCC] whitespace-nowrap">
                                {item.SoHopDongApDung || 0} hiệu lực
                              </span>
                              {item.TongHopDongLichSu > item.SoHopDongApDung && (
                                <div className="text-[10px] text-slate-400 mt-0.5">
                                  ({item.TongHopDongLichSu} lịch sử)
                                </div>
                              )}
                            </td>

                            <td className="py-4 px-4 text-right whitespace-nowrap">
                              {!item.CoTheChinhSua ? (
                                <span className="text-[11px] font-semibold text-slate-400 italic">
                                  Chỉ Chủ trọ sửa
                                </span>
                              ) : isArchived ? (
                                <button
                                  type="button"
                                  disabled={restoringId === item.MaDV}
                                  onClick={() => handleRestore(item)}
                                  className="px-4 py-1.5 rounded-xl bg-[#00FFCC] hover:bg-[#00e6b8] text-slate-900 border border-teal-400 text-xs font-bold transition cursor-pointer disabled:opacity-60"
                                >
                                  {restoringId === item.MaDV
                                    ? 'Đang khôi phục...'
                                    : 'Khôi phục'}
                                </button>
                              ) : (
                                <div className="inline-flex items-center justify-end gap-2">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      router.push(`/chuTro/phiDichVu/sua/${item.MaDV}`)
                                    }
                                    className="px-3.5 py-1.5 rounded-xl bg-amber-100 text-amber-800 text-xs font-bold hover:bg-amber-200 transition cursor-pointer"
                                  >
                                    Sửa
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDelete(item)}
                                    className="px-3.5 py-1.5 rounded-xl bg-red-100 text-red-700 text-xs font-bold hover:bg-red-200 transition cursor-pointer"
                                  >
                                    Xóa
                                  </button>
                                </div>
                              )}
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
                        key={item.MaDV}
                        className={`p-4 rounded-2xl border shadow-xs flex flex-col justify-between gap-3 ${
                          isArchived
                            ? 'border-slate-300 bg-slate-50/80'
                            : 'border-slate-200 bg-white'
                        }`}
                      >
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {renderScopeBadge(item)}
                            {renderStatusBadge(item)}
                            <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-semibold">
                              {NHOM_LABEL_MAP[item.NhomDichVu] || item.NhomDichVu}
                            </span>
                          </div>

                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <h3 className="text-base font-bold text-slate-900">
                                {item.TenDV}
                              </h3>
                              <p className="text-sm font-bold text-teal-700 mt-0.5">
                                {formatVND(item.DonGia)}{' '}
                                <span className="text-xs font-semibold text-slate-500">
                                  / {item.DonViTinh}
                                </span>
                              </p>
                              <p className="text-[11px] text-slate-500 mt-0.5">
                                {CACH_TINH_LABEL_MAP[item.CachTinh] || item.CachTinh}
                              </p>
                            </div>
                            <span className="px-3 py-1 rounded-full text-xs font-bold bg-[#00FFCC]/30 text-slate-900 border border-[#00FFCC] whitespace-nowrap shrink-0">
                              {item.SoHopDongApDung || 0} HĐ
                            </span>
                          </div>
                        </div>

                        {item.MoTa && (
                          <p className="text-xs text-slate-600">{item.MoTa}</p>
                        )}

                        {isArchived && item.DeletedAt && (
                          <p className="text-[11px] text-slate-500">
                            <strong>Lưu trữ lúc:</strong>{' '}
                            {formatArchivedDate(item.DeletedAt)}
                          </p>
                        )}

                        <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                          {!item.CoTheChinhSua ? (
                            <span className="text-xs text-slate-400 italic">
                              Chỉ Chủ trọ được chỉnh sửa dịch vụ chung
                            </span>
                          ) : isArchived ? (
                            <button
                              type="button"
                              disabled={restoringId === item.MaDV}
                              onClick={() => handleRestore(item)}
                              className="px-4 py-2 rounded-xl bg-[#00FFCC] hover:bg-[#00e6b8] text-slate-900 border border-teal-400 text-xs font-bold cursor-pointer disabled:opacity-60"
                            >
                              {restoringId === item.MaDV
                                ? 'Đang khôi phục...'
                                : 'Khôi phục'}
                            </button>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  router.push(`/chuTro/phiDichVu/sua/${item.MaDV}`)
                                }
                                className="px-4 py-2 rounded-xl bg-amber-100 text-amber-800 text-xs font-bold cursor-pointer"
                              >
                                Sửa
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