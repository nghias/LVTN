// client/src/app/chuTro/khachThue/page.tsx
'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import QuanLyHeader from '@/components/layout/QuanLyHeader';
import ProtectedRoute from '@/components/common/ProtectedRoute';
import { useAlertModal } from '@/components/common/AlertModalProvider';
import { useSessionState } from '@/hooks/useSessionState';
import {
  KhachThueAccountStatus,
  KhachThueItem,
  KhachThueService,
  KhachThueStatusFilter,
  SafeDeleteConflictError,
} from '@/services/khachThue.service';

interface KhuTroItem {
  MaKhu: number;
  TenKhu: string;
}

const getApiBaseUrl = () => {
  const raw = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';
  const trimmed = raw.replace(/\/auth\/?$/, '').replace(/\/+$/, '');
  return trimmed.endsWith('/api') ? trimmed : `${trimmed}/api`;
};

const dedupeByMaND = (list: KhachThueItem[]) => {
  const uniqueMap = new Map<number, KhachThueItem>();
  for (const item of list) {
    const existing = uniqueMap.get(item.MaND);
    if (!existing || (!existing.MaPhong && item.MaPhong)) {
      uniqueMap.set(item.MaND, item);
    }
  }
  return Array.from(uniqueMap.values());
};

const STATUS_LABEL_MAP: Record<KhachThueAccountStatus, string> = {
  HoatDong: 'Hoạt động',
  BiKhoa: 'Bị khóa',
  NgungHoatDong: 'Ngừng hoạt động',
};

export default function QuanLyKhachThuePage() {
  const { showSuccess, showError, showConfirm } = useAlertModal();

  const [tenantList, setTenantList] = useState<KhachThueItem[]>([]);
  const [khuTroList, setKhuTroList] = useState<KhuTroItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  // Bộ lọc lưu tự động theo phiên làm việc
  const [selectedFilter, setSelectedFilter] = useSessionState<string>(
    'selectedFilter',
    'ALL'
  );
  const [statusFilter, setStatusFilter] =
    useSessionState<KhachThueStatusFilter>('statusFilter', 'all');
  const [searchTerm, setSearchTerm] = useSessionState<string>('searchTerm', '');

  // Modal cấp lại mật khẩu
  const [resetModalUser, setResetModalUser] = useState<KhachThueItem | null>(
    null
  );
  const [newPassword, setNewPassword] = useState<string>('');
  const [submittingReset, setSubmittingReset] = useState<boolean>(false);

  // Modal xử lý xung đột 409 khi xóa (gợi ý chuyển TrangThai)
  const [conflictUser, setConflictUser] = useState<{
    item: KhachThueItem;
    message: string;
    linkedItems: string[];
  } | null>(null);
  const [updatingStatusId, setUpdatingStatusId] = useState<number | null>(null);

  const fetchAllData = async () => {
    try {
      setLoading(true);
      const token =
        typeof window !== 'undefined'
          ? localStorage.getItem('accessToken') ||
            localStorage.getItem('token') ||
            sessionStorage.getItem('accessToken') ||
            sessionStorage.getItem('token')
          : null;

      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const [tenantsRes, khuRes] = await Promise.all([
        KhachThueService.getList({ trangThai: 'all' }),
        fetch(`${getApiBaseUrl()}/khu-tro`, {
          method: 'GET',
          headers,
          credentials: 'include',
        })
          .then((r) => (r.ok ? r.json() : { data: [] }))
          .catch(() => ({ data: [] })),
      ]);

      setTenantList(dedupeByMaND(tenantsRes));

      const listKhu = Array.isArray(khuRes?.data)
        ? khuRes.data
        : Array.isArray(khuRes)
        ? khuRes
        : [];
      setKhuTroList(listKhu);
    } catch (err: unknown) {
      showError(
        err instanceof Error
          ? err.message
          : 'Không thể tải danh sách khách thuê lúc này.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAllData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filteredList = useMemo(() => {
    return tenantList.filter((item) => {
      if (statusFilter !== 'all') {
        if ((item.TrangThai || 'HoatDong') !== statusFilter) return false;
      }

      if (selectedFilter === 'UNASSIGNED') {
        if (item.MaPhong) return false;
      } else if (selectedFilter !== 'ALL') {
        if (String(item.MaKhu) !== selectedFilter) return false;
      }

      if (!searchTerm.trim()) return true;
      const q = searchTerm.toLowerCase().trim();
      return (
        (item.HoTen || '').toLowerCase().includes(q) ||
        (item.SDT || '').toLowerCase().includes(q) ||
        (item.CCCD || '').toLowerCase().includes(q) ||
        (item.Email || '').toLowerCase().includes(q) ||
        (item.NgheNghiep || '').toLowerCase().includes(q) ||
        (item.TenTK || '').toLowerCase().includes(q) ||
        (item.TenPhong || '').toLowerCase().includes(q)
      );
    });
  }, [tenantList, statusFilter, selectedFilter, searchTerm]);

  const handleChangeStatus = async (
    item: KhachThueItem,
    nextStatus: KhachThueAccountStatus
  ) => {
    try {
      setUpdatingStatusId(item.MaND);
      const res = await KhachThueService.updateTrangThai(item.MaND, nextStatus);
      showSuccess(
        res.message ||
          `Đã cập nhật trạng thái của "${item.HoTen || item.TenTK}" sang "${
            STATUS_LABEL_MAP[nextStatus]
          }".`
      );
      setConflictUser(null);
      await fetchAllData();
    } catch (err: unknown) {
      showError(
        err instanceof Error
          ? err.message
          : 'Không thể cập nhật trạng thái tài khoản lúc này.'
      );
    } finally {
      setUpdatingStatusId(null);
    }
  };

  const handleDelete = (item: KhachThueItem) => {
    showConfirm(
      `Bạn có chắc chắn muốn xóa vĩnh viễn tài khoản khách thuê "${
        item.HoTen || item.TenTK
      }" không? Hệ thống sẽ kiểm tra ràng buộc dữ liệu trước khi xóa.`,
      'Xác nhận xóa tài khoản',
      () => {
        void (async () => {
          try {
            const res = await KhachThueService.delete(item.MaND);
            showSuccess(
              res.message || 'Đã xóa tài khoản khách thuê thành công!'
            );
            await fetchAllData();
          } catch (err: unknown) {
            if (err instanceof SafeDeleteConflictError) {
              setConflictUser({
                item,
                message: err.message,
                linkedItems: err.linkedItems,
              });
              return;
            }
            showError(
              err instanceof Error
                ? err.message
                : 'Không thể xóa tài khoản khách thuê lúc này.'
            );
          }
        })();
      },
      'Xóa',
      'Hủy'
    );
  };

  const handleConfirmResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetModalUser) return;
    if (!newPassword || newPassword.trim().length < 6) {
      showError('Mật khẩu mới phải có ít nhất 6 ký tự!');
      return;
    }
    try {
      setSubmittingReset(true);
      const res = await KhachThueService.resetPassword(
        resetModalUser.MaND,
        newPassword.trim()
      );
      showSuccess(
        res?.message || `Đã cấp lại mật khẩu cho "${resetModalUser.HoTen}"!`
      );
      setResetModalUser(null);
      setNewPassword('');
    } catch (err: unknown) {
      showError(
        err instanceof Error
          ? err.message
          : 'Không thể cấp lại mật khẩu lúc này.'
      );
    } finally {
      setSubmittingReset(false);
    }
  };

  return (
    <ProtectedRoute allowedRoles={['ChuTro', 'QuanLy']}>
      {(user) => (
        <div className="min-h-screen bg-slate-50 flex flex-col">
          <QuanLyHeader user={user} />

          <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
            {/* Tiêu đề & Nút tạo mới */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                  Quản Lý Hồ Sơ & Tài Khoản Khách Thuê
                </h1>
                <p className="text-xs text-slate-500 mt-1">
                  Quản lý tài khoản đăng nhập, trạng thái hoạt động và hồ sơ định danh cá nhân.
                </p>
              </div>

              <Link
                href="/chuTro/khachThue/them"
                className="cursor-pointer whitespace-nowrap rounded-full bg-[#00FFCC] hover:bg-[#00e6b8] px-5 py-2.5 text-xs font-bold text-slate-900 border border-teal-300 shadow-2xs transition text-center no-underline"
              >
                + Tạo tài khoản khách thuê
              </Link>
            </div>

            {/* Lọc theo trạng thái tài khoản (nền sáng) */}
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { key: 'all', label: 'Tất cả trạng thái' },
                  { key: 'HoatDong', label: 'Hoạt động' },
                  { key: 'BiKhoa', label: 'Bị khóa' },
                  { key: 'NgungHoatDong', label: 'Ngừng hoạt động' },
                ] as const
              ).map((tab) => {
                const active = statusFilter === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setStatusFilter(tab.key)}
                    className={`px-4 py-2 rounded-full text-xs font-bold transition cursor-pointer ${
                      active
                        ? 'bg-[#00FFCC] text-slate-900 border border-teal-300 shadow-2xs'
                        : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* Các nút lọc theo cơ sở */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedFilter('ALL')}
                className={`px-4 py-2 rounded-full text-xs font-bold transition cursor-pointer ${
                  selectedFilter === 'ALL'
                    ? 'bg-[#00FFCC] text-slate-900 border border-teal-300 shadow-xs'
                    : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                Tất cả trong quyền
              </button>

              {khuTroList.map((khu) => (
                <button
                  key={khu.MaKhu}
                  type="button"
                  onClick={() => setSelectedFilter(String(khu.MaKhu))}
                  className={`px-4 py-2 rounded-full text-xs font-bold transition cursor-pointer ${
                    selectedFilter === String(khu.MaKhu)
                      ? 'bg-[#00FFCC] text-slate-900 border border-teal-300 shadow-xs'
                      : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {khu.TenKhu}
                </button>
              ))}

              <button
                type="button"
                onClick={() => setSelectedFilter('UNASSIGNED')}
                className={`px-4 py-2 rounded-full text-xs font-bold transition cursor-pointer ${
                  selectedFilter === 'UNASSIGNED'
                    ? 'bg-[#00FFCC] text-slate-900 border border-teal-300 shadow-xs'
                    : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                Chưa xếp phòng
              </button>
            </div>

            {/* Thanh tìm kiếm */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5 sm:p-4 shadow-2xs flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Tìm theo Họ tên, SĐT, CCCD, Email, Nghề nghiệp, Tên tài khoản hoặc Phòng..."
                className="flex-1 px-4 py-2.5 rounded-full border border-slate-200 text-xs text-slate-800 bg-slate-50 focus:bg-white focus:outline-none focus:border-teal-500 transition"
              />
              <div className="text-xs text-slate-600 font-medium px-2 whitespace-nowrap">
                Tổng số:{' '}
                <strong className="font-bold text-slate-900">
                  {filteredList.length}
                </strong>{' '}
                khách thuê
              </div>
            </div>

            {/* Bảng danh sách */}
            {loading ? (
              <div className="bg-white rounded-2xl border border-slate-200/80 p-10 text-center text-sm text-slate-500">
                Đang tải danh sách khách thuê...
              </div>
            ) : filteredList.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200/80 p-10 text-center text-xs text-slate-500">
                Không tìm thấy khách thuê nào phù hợp với bộ lọc hiện tại.
              </div>
            ) : (
              <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-600 tracking-wider">
                        <th className="py-3.5 px-4 whitespace-nowrap">
                          Khách thuê
                        </th>
                        <th className="py-3.5 px-4 whitespace-nowrap">
                          Tài khoản & Trạng thái
                        </th>
                        <th className="py-3.5 px-4 whitespace-nowrap">
                          Liên hệ & CCCD
                        </th>
                        <th className="py-3.5 px-4 whitespace-nowrap">
                          Phòng / Cơ sở
                        </th>
                        <th className="py-3.5 px-4 text-right whitespace-nowrap">
                          Thao tác
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {filteredList.map((item) => {
                        const currentStatus: KhachThueAccountStatus =
                          (item.TrangThai as KhachThueAccountStatus) ||
                          'HoatDong';
                        const isBusy = updatingStatusId === item.MaND;

                        return (
                          <tr
                            key={item.MaND}
                            className="hover:bg-slate-50/80 transition"
                          >
                            <td className="py-3.5 px-4">
                              <div className="font-bold text-slate-900">
                                {item.HoTen || 'Chưa cập nhật'}
                              </div>
                              <div className="text-xs text-slate-500 mt-0.5">
                                {item.GioiTinh || '—'}{' '}
                                {item.NamSinh
                                  ? `• Sinh năm ${item.NamSinh}`
                                  : ''}
                                {item.NgheNghiep
                                  ? ` • ${item.NgheNghiep}`
                                  : ''}
                              </div>
                            </td>

                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <div className="flex flex-col items-start gap-1">
                                <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-800 font-semibold text-xs">
                                  {item.TenTK}
                                </span>
                                {currentStatus === 'HoatDong' && (
                                  <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold text-[10px]">
                                    Hoạt động
                                  </span>
                                )}
                                {currentStatus === 'BiKhoa' && (
                                  <span className="px-2 py-0.5 rounded-full bg-red-50 text-red-700 border border-red-200 font-bold text-[10px]">
                                    Bị khóa
                                  </span>
                                )}
                                {currentStatus === 'NgungHoatDong' && (
                                  <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 font-bold text-[10px]">
                                    Ngừng hoạt động
                                  </span>
                                )}
                              </div>
                            </td>

                            <td className="py-3.5 px-4">
                              <div className="font-semibold text-slate-800">
                                SĐT: {item.SDT || '—'}
                              </div>
                              <div className="text-xs text-slate-500">
                                CCCD: {item.CCCD || 'Chưa cập nhật'}
                              </div>
                            </td>

                            <td className="py-3.5 px-4 whitespace-nowrap">
                              {item.MaPhong ? (
                                <div>
                                  <span className="px-2.5 py-1 rounded-full bg-teal-50 text-teal-800 border border-teal-200 font-bold text-xs">
                                    {item.TenPhong}
                                  </span>
                                  <div className="text-xs text-slate-500 mt-1">
                                    {item.TenKhu}
                                  </div>
                                </div>
                              ) : (
                                <span className="px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 border border-amber-200 font-semibold text-xs">
                                  Chưa xếp phòng
                                </span>
                              )}
                            </td>

                            <td className="py-3.5 px-4 text-right whitespace-nowrap">
                              <div className="inline-flex items-center justify-end gap-1.5">
                                <Link
                                  href={`/chuTro/khachThue/sua/${item.MaND}`}
                                  className="px-3 py-1.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs transition no-underline"
                                >
                                  Sửa
                                </Link>

                                {currentStatus === 'HoatDong' ? (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() =>
                                      void handleChangeStatus(item, 'BiKhoa')
                                    }
                                    className="px-3 py-1.5 rounded-full bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 font-bold text-xs transition cursor-pointer disabled:opacity-50"
                                  >
                                    Khóa TK
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() =>
                                      void handleChangeStatus(item, 'HoatDong')
                                    }
                                    className="px-3 py-1.5 rounded-full bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold text-xs transition cursor-pointer disabled:opacity-50"
                                  >
                                    Mở khóa
                                  </button>
                                )}

                                <button
                                  type="button"
                                  onClick={() => {
                                    setResetModalUser(item);
                                    setNewPassword('');
                                  }}
                                  className="px-3 py-1.5 rounded-full bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 font-bold text-xs transition cursor-pointer"
                                >
                                  Cấp lại MK
                                </button>

                                <button
                                  type="button"
                                  onClick={() => handleDelete(item)}
                                  className="px-3 py-1.5 rounded-full bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 font-bold text-xs transition cursor-pointer"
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
              </div>
            )}
          </main>

          {/* Modal Cấp lại mật khẩu */}
          {resetModalUser && (
            <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
              <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-200">
                <h3 className="text-base font-bold text-slate-900">
                  Cấp lại mật khẩu cho {resetModalUser.HoTen}
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  Tài khoản: <strong>{resetModalUser.TenTK}</strong> (mọi phiên
                  đăng nhập cũ sẽ tự động đăng xuất)
                </p>

                <form
                  onSubmit={handleConfirmResetPassword}
                  className="mt-4 space-y-4"
                >
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Mật khẩu mới *
                    </label>
                    <input
                      type="text"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Nhập mật khẩu mới (ít nhất 6 ký tự)"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-teal-500"
                    />
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setResetModalUser(null)}
                      className="px-4 py-2 rounded-full border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      Hủy
                    </button>
                    <button
                      type="submit"
                      disabled={submittingReset}
                      className="px-5 py-2 rounded-full bg-[#00FFCC] hover:bg-[#00e6b8] border border-teal-300 text-xs font-bold text-slate-900 cursor-pointer disabled:opacity-50"
                    >
                      {submittingReset ? 'Đang lưu...' : 'Lưu mật khẩu mới'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* Modal Gợi ý chuyển trạng thái khi xóa gặp ràng buộc (409 Conflict) */}
          {conflictUser && (
            <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
              <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-amber-200 space-y-4">
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Không thể xóa tài khoản của {conflictUser.item.HoTen}
                  </h3>
                  <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                    {conflictUser.message}
                  </p>
                  {conflictUser.linkedItems.length > 0 && (
                    <ul className="mt-2 list-disc list-inside text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-xl p-3 space-y-1">
                      {conflictUser.linkedItems.map((entry, idx) => (
                        <li key={idx}>{entry}</li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setConflictUser(null)}
                    className="px-4 py-2 rounded-full border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    Đóng
                  </button>
                  <button
                    type="button"
                    disabled={updatingStatusId === conflictUser.item.MaND}
                    onClick={() =>
                      void handleChangeStatus(conflictUser.item, 'BiKhoa')
                    }
                    className="px-4 py-2 rounded-full bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    Chuyển sang Bị khóa
                  </button>
                  <button
                    type="button"
                    disabled={updatingStatusId === conflictUser.item.MaND}
                    onClick={() =>
                      void handleChangeStatus(
                        conflictUser.item,
                        'NgungHoatDong'
                      )
                    }
                    className="px-4 py-2 rounded-full bg-[#00FFCC] hover:bg-[#00e6b8] text-slate-900 border border-teal-300 text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    Chuyển Ngừng hoạt động
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </ProtectedRoute>
  );
}