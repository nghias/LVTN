// client/src/app/chuTro/khachThue/page.tsx
'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import QuanLyHeader from '@/components/layout/QuanLyHeader';
import ProtectedRoute from '@/components/common/ProtectedRoute';
import { useAlertModal } from '@/components/common/AlertModalProvider';
import {
  KhachThueItem,
  KhachThueService,
} from '@/services/khachThue.service';

interface KhuTroItem {
  MaKhu: number;
  TenKhu: string;
}

type ViewTab = 'active' | 'archived';

const getApiBaseUrl = () => {
  const raw = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';
  const trimmed = raw.replace(/\/auth\/?$/, '').replace(/\/+$/, '');
  return trimmed.endsWith('/api') ? trimmed : `${trimmed}/api`;
};

const formatDateTimeVN = (value?: string | null) => {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value).slice(0, 10);
  return d.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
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

export default function QuanLyKhachThuePage() {
  const { showSuccess, showError, showConfirm } = useAlertModal();

  const [activeList, setActiveList] = useState<KhachThueItem[]>([]);
  const [archivedList, setArchivedList] = useState<KhachThueItem[]>([]);
  const [khuTroList, setKhuTroList] = useState<KhuTroItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  const [viewTab, setViewTab] = useState<ViewTab>('active');
  const [selectedFilter, setSelectedFilter] = useState<string>('ALL');
  const [searchTerm, setSearchTerm] = useState<string>('');

  // Modal cấp lại mật khẩu
  const [resetModalUser, setResetModalUser] = useState<KhachThueItem | null>(
    null
  );
  const [newPassword, setNewPassword] = useState<string>('');
  const [submittingReset, setSubmittingReset] = useState<boolean>(false);
  const [restoringId, setRestoringId] = useState<number | null>(null);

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

      const [activeRes, archivedRes, khuRes] = await Promise.all([
        KhachThueService.getList({ status: 'active' }),
        KhachThueService.getList({ status: 'archived' }),
        fetch(`${getApiBaseUrl()}/khu-tro`, {
          method: 'GET',
          headers,
          credentials: 'include',
        })
          .then((r) => (r.ok ? r.json() : { data: [] }))
          .catch(() => ({ data: [] })),
      ]);

      setActiveList(dedupeByMaND(activeRes));
      setArchivedList(dedupeByMaND(archivedRes));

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
  }, []);

  const currentSourceList = viewTab === 'active' ? activeList : archivedList;

  const filteredList = useMemo(() => {
    return currentSourceList.filter((item) => {
      if (viewTab === 'active') {
        if (selectedFilter === 'UNASSIGNED') {
          if (item.MaPhong) return false;
        } else if (selectedFilter !== 'ALL') {
          if (String(item.MaKhu) !== selectedFilter) return false;
        }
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
  }, [currentSourceList, viewTab, selectedFilter, searchTerm]);

  const handleDelete = (item: KhachThueItem) => {
    showConfirm(
      `Bạn có chắc chắn muốn xóa tài khoản khách thuê "${
        item.HoTen || item.TenTK
      }" không? Nếu tài khoản đã phát sinh hợp đồng hoặc dữ liệu liên kết, hệ thống sẽ chuyển vào mục Lưu trữ (có thể khôi phục) và thu hồi phiên đăng nhập ngay lập tức.`,
      'Xác nhận xóa / lưu trữ tài khoản',
      () => {
        void (async () => {
          try {
            const res = await KhachThueService.delete(item.MaND);
            showSuccess(
              res.message ||
                (res.data?.mode === 'soft'
                  ? 'Đã chuyển tài khoản khách thuê vào mục Lưu trữ!'
                  : 'Đã xóa vĩnh viễn tài khoản khách thuê thành công!')
            );
            fetchAllData();
          } catch (err: unknown) {
            showError(
              err instanceof Error
                ? err.message
                : 'Không thể xóa tài khoản khách thuê lúc này.'
            );
          }
        })();
      },
      'Xác nhận',
      'Hủy'
    );
  };

  const handleRestore = (item: KhachThueItem) => {
    showConfirm(
      `Khôi phục tài khoản khách thuê "${
        item.HoTen || item.TenTK
      }" (${item.TenTK}) về trạng thái Đang hoạt động?`,
      'Xác nhận khôi phục tài khoản',
      () => {
        void (async () => {
          try {
            setRestoringId(item.MaND);
            const res = await KhachThueService.restore(item.MaND);
            showSuccess(
              res.message || 'Đã khôi phục tài khoản khách thuê thành công!'
            );
            await fetchAllData();
          } catch (err: unknown) {
            showError(
              err instanceof Error
                ? err.message
                : 'Không thể khôi phục tài khoản lúc này.'
            );
          } finally {
            setRestoringId(null);
          }
        })();
      },
      'Khôi phục',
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
                  Quản lý tài khoản đăng nhập, hồ sơ định danh cá nhân và danh sách tài khoản đã lưu trữ.
                </p>
              </div>

              <Link
                href="/chuTro/khachThue/them"
                className="cursor-pointer whitespace-nowrap rounded-full bg-[#00FFCC] px-5 py-2.5 text-xs font-bold text-slate-900 shadow-2xs transition hover:bg-[#00e6b8] text-center no-underline"
              >
                Tạo tài khoản khách thuê
              </Link>
            </div>

            {/* Tab chuyển đổi Đang hoạt động / Lưu trữ */}
            <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
              <button
                type="button"
                onClick={() => setViewTab('active')}
                className={`px-4 py-2 rounded-full text-xs font-bold transition cursor-pointer inline-flex items-center gap-2 ${
                  viewTab === 'active'
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                <span>Đang hoạt động</span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                    viewTab === 'active'
                      ? 'bg-[#00FFCC] text-slate-900'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {activeList.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setViewTab('archived')}
                className={`px-4 py-2 rounded-full text-xs font-bold transition cursor-pointer inline-flex items-center gap-2 ${
                  viewTab === 'archived'
                    ? 'bg-amber-500 text-white shadow-xs'
                    : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                <span>Lưu trữ</span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                    viewTab === 'archived'
                      ? 'bg-white text-amber-700'
                      : 'bg-amber-50 text-amber-700'
                  }`}
                >
                  {archivedList.length}
                </span>
              </button>
            </div>

            {/* Các nút lọc theo cơ sở (chỉ hiện ở tab Đang hoạt động) */}
            {viewTab === 'active' ? (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedFilter('ALL')}
                  className={`px-4 py-2 rounded-full text-xs font-bold transition cursor-pointer ${
                    selectedFilter === 'ALL'
                      ? 'bg-[#00FFCC] text-slate-900 shadow-xs'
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
                        ? 'bg-[#00FFCC] text-slate-900 shadow-xs'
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
                      ? 'bg-[#00FFCC] text-slate-900 shadow-xs'
                      : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  Chưa xếp phòng
                </button>
              </div>
            ) : (
              <div className="rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-900">
                Các tài khoản trong mục <strong>Lưu trữ</strong> đã bị ngừng hoạt động và thu hồi phiên đăng nhập để bảo toàn lịch sử hợp đồng, hóa đơn. Bạn có thể bấm <strong>Khôi phục</strong> nếu khách quay lại thuê phòng.
              </div>
            )}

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
                {viewTab === 'active' ? 'khách thuê' : 'tài khoản lưu trữ'}
              </div>
            </div>

            {/* Bảng danh sách */}
            {loading ? (
              <div className="bg-white rounded-2xl border border-slate-200/80 p-10 text-center text-sm text-slate-500">
                Đang tải danh sách khách thuê...
              </div>
            ) : filteredList.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200/80 p-10 text-center text-xs text-slate-500">
                {viewTab === 'active'
                  ? 'Không tìm thấy khách thuê nào phù hợp với bộ lọc hiện tại.'
                  : 'Chưa có tài khoản khách thuê nào trong mục Lưu trữ.'}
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
                          Tài khoản
                        </th>
                        <th className="py-3.5 px-4 whitespace-nowrap">
                          Liên hệ & CCCD
                        </th>
                        <th className="py-3.5 px-4 whitespace-nowrap">
                          {viewTab === 'active'
                            ? 'Phòng / Cơ sở'
                            : 'Trạng thái lưu trữ'}
                        </th>
                        <th className="py-3.5 px-4 text-right whitespace-nowrap">
                          Thao tác
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {filteredList.map((item) => (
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
                              {item.NamSinh ? `• Sinh năm ${item.NamSinh}` : ''}
                              {item.NgheNghiep ? ` • ${item.NgheNghiep}` : ''}
                            </div>
                          </td>

                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <div className="flex flex-col items-start gap-1">
                              <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-800 font-semibold text-xs">
                                {item.TenTK}
                              </span>
                              {viewTab === 'active' &&
                                item.TrangThai &&
                                item.TrangThai !== 'HoatDong' && (
                                  <span className="px-2 py-0.5 rounded-full bg-red-50 text-red-700 border border-red-200 font-bold text-[10px]">
                                    {item.TrangThai === 'BiKhoa'
                                      ? 'Đang bị khóa'
                                      : 'Ngừng hoạt động'}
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
                            {viewTab === 'active' ? (
                              item.MaPhong ? (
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
                              )
                            ) : (
                              <div>
                                <span className="px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 font-bold text-xs">
                                  Đã lưu trữ
                                </span>
                                <div className="text-[11px] text-slate-500 mt-1">
                                  Ngày lưu: {formatDateTimeVN(item.DeletedAt)}
                                </div>
                              </div>
                            )}
                          </td>

                          <td className="py-3.5 px-4 text-right whitespace-nowrap">
                            {viewTab === 'active' ? (
                              <div className="inline-flex items-center justify-end gap-2">
                                <Link
                                  href={`/chuTro/khachThue/sua/${item.MaND}`}
                                  className="px-3 py-1.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs transition no-underline"
                                >
                                  Sửa
                                </Link>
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
                            ) : (
                              <button
                                type="button"
                                disabled={restoringId === item.MaND}
                                onClick={() => handleRestore(item)}
                                className="px-4 py-1.5 rounded-full bg-[#00FFCC] hover:bg-[#00e6b8] text-slate-900 font-bold text-xs transition cursor-pointer disabled:opacity-50"
                              >
                                {restoringId === item.MaND
                                  ? 'Đang khôi phục...'
                                  : 'Khôi phục'}
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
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
                  Tài khoản: <strong>{resetModalUser.TenTK}</strong> (mọi phiên đăng nhập cũ sẽ tự động đăng xuất)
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
                      className="px-5 py-2 rounded-full bg-[#00FFCC] hover:bg-[#00e6b8] text-xs font-bold text-slate-900 cursor-pointer disabled:opacity-50"
                    >
                      {submittingReset ? 'Đang lưu...' : 'Lưu mật khẩu mới'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      )}
    </ProtectedRoute>
  );
}