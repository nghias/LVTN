// client/src/app/chuTro/khuTro/page.tsx
'use client';

import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import ProtectedRoute from '@/components/common/ProtectedRoute';
import QuanLyHeader from '@/components/layout/QuanLyHeader';
import { useAlertModal } from '@/components/common/AlertModalProvider';
import { useSessionState } from '@/hooks/useSessionState';
import {
  KhuTroService,
  SafeDeleteConflictError,
} from '@/services/khuTro.service';
import { KhuTroItem, KhuTroStatus } from '@/types/phongTro.type';
import {
  generateDoorNfcCode,
  readNfcDoorTag,
  writeNfcDoorTag,
} from '@/utils/webNfc.util';

type StatusFilter = 'ALL' | KhuTroStatus;

export default function QuanLyKhuTroPage() {
  const { showSuccess, showError, showConfirm } = useAlertModal();

  // Bộ lọc lưu tự động theo phiên làm việc
  const [statusFilter, setStatusFilter, isReady] =
    useSessionState<StatusFilter>('statusFilter', 'ALL');
  const [keyword, setKeyword] = useSessionState<string>('keyword', '');

  const [khuTroList, setKhuTroList] = useState<KhuTroItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  const [editingPassMaKhu, setEditingPassMaKhu] = useState<number | null>(null);
  const [newPassword, setNewPassword] = useState<string>('');
  const [savingPass, setSavingPass] = useState<boolean>(false);

  const [nfcWorkingKey, setNfcWorkingKey] = useState<string>('');
  const [togglingStatusId, setTogglingStatusId] = useState<number | null>(null);

  const [conflictModal, setConflictModal] = useState<{
    khu: KhuTroItem;
    message: string;
  } | null>(null);

  const fetchKhuTroList = useCallback(async () => {
    try {
      setLoading(true);
      const res = await KhuTroService.getList({ trangThai: statusFilter });
      setKhuTroList(res.data || []);
    } catch (err: unknown) {
      if (err instanceof Error) showError(err.message);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, showError]);

  useEffect(() => {
    if (!isReady) return;
    setEditingPassMaKhu(null);
    setNewPassword('');
    fetchKhuTroList();
  }, [isReady, fetchKhuTroList]);

  const filteredList = khuTroList.filter((k) => {
    if (!keyword.trim()) return true;
    const kw = keyword.toLowerCase();
    return (
      k.TenKhu.toLowerCase().includes(kw) ||
      (k.DiaChi || '').toLowerCase().includes(kw) ||
      (k.TenQuanLy || '').toLowerCase().includes(kw)
    );
  });

  const handleUpdateTrangThai = async (
    khu: KhuTroItem,
    nextTrangThai: KhuTroStatus
  ) => {
    try {
      setTogglingStatusId(khu.MaKhu);
      const res = await KhuTroService.updateTrangThai(khu.MaKhu, nextTrangThai);
      showSuccess(
        res.message ||
          (nextTrangThai === 'NgungHoatDong'
            ? `Đã chuyển "${khu.TenKhu}" sang trạng thái Ngừng hoạt động!`
            : `Đã kích hoạt lại cơ sở "${khu.TenKhu}"!`)
      );
      setConflictModal(null);
      fetchKhuTroList();
    } catch (err: unknown) {
      if (err instanceof Error) showError(err.message);
    } finally {
      setTogglingStatusId(null);
    }
  };

  const handleToggleTrangThaiClick = (khu: KhuTroItem) => {
    const nextTrangThai: KhuTroStatus =
      khu.TrangThai === 'HoatDong' ? 'NgungHoatDong' : 'HoatDong';
    const confirmMsg =
      nextTrangThai === 'NgungHoatDong'
        ? `Chuyển cơ sở "${khu.TenKhu}" sang trạng thái Ngừng hoạt động? Cơ sở và các phòng thuộc cơ sở sẽ tạm ẩn khỏi trang chủ công khai.`
        : `Kích hoạt lại cơ sở "${khu.TenKhu}" về trạng thái Đang hoạt động?`;

    showConfirm(
      confirmMsg,
      nextTrangThai === 'NgungHoatDong'
        ? 'Xác nhận ngừng hoạt động cơ sở'
        : 'Xác nhận mở lại cơ sở',
      () => handleUpdateTrangThai(khu, nextTrangThai)
    );
  };

  const handleDeleteKhuTro = (khu: KhuTroItem) => {
    showConfirm(
      `Bạn có chắc chắn muốn xóa vĩnh viễn "${khu.TenKhu}" không? Hệ thống chỉ cho phép xóa khi cơ sở chưa phát sinh phòng trọ, bảng giá riêng, dịch vụ riêng hoặc lịch sử ra vào.`,
      'Xác nhận xóa Cơ sở',
      async () => {
        try {
          const res = await KhuTroService.delete(khu.MaKhu);
          showSuccess(
            res.message || `Đã xóa cơ sở "${khu.TenKhu}" thành công!`
          );
          fetchKhuTroList();
        } catch (err: unknown) {
          if (err instanceof SafeDeleteConflictError) {
            setConflictModal({ khu, message: err.message });
          } else if (err instanceof Error) {
            showError(err.message);
          }
        }
      }
    );
  };

  const handleSaveDoorPassword = async (maKhu: number) => {
    const cleaned = newPassword.trim();
    if (!/^\d{6}$/.test(cleaned)) {
      showError('Mật khẩu mở cửa phải gồm đúng 6 chữ số (VD: 123456).');
      return;
    }
    try {
      setSavingPass(true);
      await KhuTroService.updateMatKhauCua(maKhu, cleaned);
      showSuccess('Đã cập nhật và mã hóa mật khẩu mở cửa thành công!');
      setEditingPassMaKhu(null);
      setNewPassword('');
      fetchKhuTroList();
    } catch (err: unknown) {
      if (err instanceof Error) showError(err.message);
    } finally {
      setSavingPass(false);
    }
  };

  const handleWriteNfcTag = async (khu: KhuTroItem) => {
    const key = `WRITE-${khu.MaKhu}`;
    try {
      setNfcWorkingKey(key);
      const newCode = generateDoorNfcCode(khu.MaKhu);
      await writeNfcDoorTag(newCode);
      await KhuTroService.updateMaMoCua(khu.MaKhu, newCode);
      showSuccess(`Đã ghi và mã hóa thẻ NFC mới cho ${khu.TenKhu}!`);
      fetchKhuTroList();
    } catch (err: unknown) {
      showError(err instanceof Error ? err.message : 'Ghi thẻ NFC thất bại.');
    } finally {
      setNfcWorkingKey('');
    }
  };

  const handleReadNfcTag = async (khu: KhuTroItem) => {
    const key = `READ-${khu.MaKhu}`;
    try {
      setNfcWorkingKey(key);
      const { code } = await readNfcDoorTag();
      await KhuTroService.updateMaMoCua(khu.MaKhu, code);
      showSuccess(`Đã mã hóa và lưu thẻ NFC cho ${khu.TenKhu}!`);
      fetchKhuTroList();
    } catch (err: unknown) {
      showError(err instanceof Error ? err.message : 'Đọc thẻ NFC thất bại.');
    } finally {
      setNfcWorkingKey('');
    }
  };

  return (
    <ProtectedRoute allowedRoles={['ChuTro', 'QuanLy']}>
      {(user) => (
        <div className="flex-1 flex flex-col bg-white text-slate-900">
          <QuanLyHeader user={user} />

          <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
            {/* Tiêu đề & nút Thêm cơ sở */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-5">
              <div>
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
                  Quản Lý Cơ Sở (Khu Trọ)
                </h1>
                <p className="text-xs text-slate-500 mt-1">
                  Quản lý thông tin cơ sở, trạng thái hoạt động, mật khẩu mở cửa và thẻ NFC gắn cổng
                </p>
              </div>

              {user.Quyen === 'ChuTro' && (
                <Link
                  href="/chuTro/khuTro/them"
                  className="text-center px-5 py-2.5 rounded-full bg-[#00FFCC] hover:bg-[#00e6b8] text-slate-900 border border-teal-300 text-xs font-bold shadow-xs transition no-underline"
                >
                  + Thêm Cơ Sở Mới
                </Link>
              )}
            </div>

            {/* Bộ lọc Trạng thái + Ô tìm kiếm */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="inline-flex flex-wrap items-center gap-1.5 bg-slate-50 border border-slate-200 p-1 rounded-full self-start">
                {(
                  [
                    { key: 'ALL', label: 'Tất cả' },
                    { key: 'HoatDong', label: 'Đang hoạt động' },
                    { key: 'NgungHoatDong', label: 'Ngừng hoạt động' },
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

              <div className="w-full sm:w-96">
                <input
                  id="khu-tro-search"
                  name="khu-tro-search"
                  type="search"
                  autoComplete="off"
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  placeholder="Tìm theo tên cơ sở, địa chỉ hoặc người quản lý..."
                  className="w-full px-4 py-2 bg-white border border-slate-300 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#00FFCC]"
                />
              </div>
            </div>

            {/* Danh sách cơ sở */}
            {loading ? (
              <div className="py-16 text-center text-sm text-slate-500">
                Đang tải danh sách cơ sở...
              </div>
            ) : filteredList.length === 0 ? (
              <div className="py-16 text-center bg-slate-50 rounded-2xl border border-slate-200 p-6">
                <p className="text-base font-bold text-slate-700">
                  Không tìm thấy cơ sở nào phù hợp!
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {filteredList.map((khu) => {
                  const isPaused = khu.TrangThai === 'NgungHoatDong';
                  const isEditingPass = editingPassMaKhu === khu.MaKhu;
                  const isWriting = nfcWorkingKey === `WRITE-${khu.MaKhu}`;
                  const isReading = nfcWorkingKey === `READ-${khu.MaKhu}`;
                  const isToggling = togglingStatusId === khu.MaKhu;

                  return (
                    <div
                      key={khu.MaKhu}
                      className={`rounded-2xl border shadow-xs p-5 space-y-4 flex flex-col justify-between ${
                        isPaused
                          ? 'bg-slate-50 border-amber-200'
                          : 'bg-white border-slate-200'
                      }`}
                    >
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <h2 className="text-lg font-bold text-slate-900">
                              {khu.TenKhu}
                            </h2>
                            <div className="flex flex-wrap items-center gap-2 mt-1">
                              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#00FFCC]/40 text-slate-900">
                                Quản lý: {khu.TenQuanLy || 'Chưa gán'}
                              </span>
                              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700">
                                Trống {khu.SoPhongTrong}/{khu.TongSoPhong} phòng
                              </span>
                              {khu.SoPhongDaDatCoc > 0 && (
                                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800">
                                  {khu.SoPhongDaDatCoc} đang cọc
                                </span>
                              )}
                              {isPaused ? (
                                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800">
                                  Ngừng hoạt động
                                </span>
                              ) : (
                                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800">
                                  Đang hoạt động
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <Link
                              href={`/chuTro/khuTro/sua/${khu.MaKhu}`}
                              className="px-3.5 py-1.5 rounded-xl bg-white hover:bg-[#00FFCC]/20 text-slate-800 border border-slate-300 text-xs font-bold transition no-underline"
                            >
                              Sửa
                            </Link>
                            {user.Quyen === 'ChuTro' && (
                              <>
                                <button
                                  type="button"
                                  disabled={isToggling}
                                  onClick={() =>
                                    handleToggleTrangThaiClick(khu)
                                  }
                                  className={`px-3 py-1.5 rounded-xl border text-xs font-bold transition cursor-pointer disabled:opacity-60 ${
                                    isPaused
                                      ? 'bg-[#00FFCC] hover:bg-[#00e6b8] text-slate-900 border-teal-300'
                                      : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200'
                                  }`}
                                >
                                  {isToggling
                                    ? 'Đang xử lý...'
                                    : isPaused
                                      ? 'Mở hoạt động'
                                      : 'Tạm ngừng'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteKhuTro(khu)}
                                  className="px-3.5 py-1.5 rounded-xl bg-white hover:bg-red-50 text-red-600 border border-red-200 text-xs font-bold transition cursor-pointer"
                                >
                                  Xóa
                                </button>
                              </>
                            )}
                          </div>
                        </div>

                        <p className="text-xs text-slate-600">
                          <strong>Địa chỉ:</strong> {khu.DiaChi}
                        </p>
                        {khu.MoTa && (
                          <p className="text-xs text-slate-500">{khu.MoTa}</p>
                        )}
                      </div>

                      {/* Khối 1: Mật khẩu mở cửa (Keypad) */}
                      <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <p className="text-xs font-bold text-slate-800">
                              Mật khẩu mở cửa (Bàn phím)
                            </p>
                            <p className="text-[11px] text-slate-500">
                              Trạng thái:{' '}
                              <span className="font-mono font-bold text-slate-900">
                                {khu.DaCoMatKhau
                                  ? '•••••• (Đã mã hóa)'
                                  : 'Chưa thiết lập'}
                              </span>
                            </p>
                          </div>

                          {!isEditingPass && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingPassMaKhu(khu.MaKhu);
                                setNewPassword('');
                              }}
                              className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-xs font-bold text-slate-800 cursor-pointer"
                            >
                              Đổi mật khẩu cửa
                            </button>
                          )}
                        </div>

                        {isEditingPass && (
                          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200">
                            <input
                              id={`door-password-${khu.MaKhu}`}
                              name={`door-password-${khu.MaKhu}`}
                              type="password"
                              inputMode="numeric"
                              autoComplete="one-time-code"
                              maxLength={6}
                              value={newPassword}
                              onChange={(e) =>
                                setNewPassword(
                                  e.target.value.replace(/\D/g, '')
                                )
                              }
                              placeholder="Nhập 6 chữ số mới..."
                              className="flex-1 min-w-[140px] px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-mono focus:outline-none focus:ring-2 focus:ring-[#00FFCC]"
                            />
                            <button
                              type="button"
                              disabled={savingPass}
                              onClick={() => handleSaveDoorPassword(khu.MaKhu)}
                              className="px-3.5 py-2 rounded-lg bg-[#00FFCC] hover:bg-[#00e6b8] text-slate-900 border border-teal-300 text-xs font-bold disabled:opacity-60 cursor-pointer"
                            >
                              {savingPass ? 'Đang lưu...' : 'Lưu'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingPassMaKhu(null);
                                setNewPassword('');
                              }}
                              className="px-3 py-2 rounded-lg bg-white border border-slate-300 text-slate-600 text-xs font-bold cursor-pointer"
                            >
                              Hủy
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Khối 2: Thẻ NFC gắn cổng */}
                      <div className="p-3.5 rounded-xl bg-teal-50/50 border border-teal-200 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs font-bold text-slate-900">
                            Thẻ NFC gắn cổng (Quét mở cửa)
                          </p>
                          {khu.DaGanTheNFC ? (
                            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800">
                              Đã kích hoạt (Đã mã hóa)
                            </span>
                          ) : (
                            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800">
                              Chưa gắn thẻ NFC
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={nfcWorkingKey !== ''}
                            onClick={() => handleWriteNfcTag(khu)}
                            className="flex-1 px-3 py-2 rounded-xl bg-[#00FFCC] hover:bg-[#00e6b8] text-slate-900 border border-teal-300 text-xs font-bold disabled:opacity-60 cursor-pointer"
                          >
                            {isWriting
                              ? 'Đưa ĐT chạm thẻ để ghi...'
                              : 'Ghi mã mới lên thẻ NFC'}
                          </button>

                          <button
                            type="button"
                            disabled={nfcWorkingKey !== ''}
                            onClick={() => handleReadNfcTag(khu)}
                            className="flex-1 px-3 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 text-xs font-bold disabled:opacity-60 cursor-pointer"
                          >
                            {isReading
                              ? 'Đưa ĐT chạm thẻ để đọc...'
                              : 'Đọc thẻ có sẵn lưu hệ thống'}
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </main>

          {/* Hộp thoại xử lý 409 Conflict — gợi ý chuyển trạng thái Ngừng hoạt động */}
          {conflictModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-500/40 backdrop-blur-[2px] p-4">
              <div className="bg-white border border-amber-200 rounded-3xl max-w-md w-full p-6 shadow-xl space-y-4">
                <div className="space-y-1.5">
                  <span className="inline-block px-3 py-1 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800">
                    Đang có dữ liệu liên kết
                  </span>
                  <h3 className="text-base font-bold text-slate-900">
                    Không thể xóa cơ sở &quot;{conflictModal.khu.TenKhu}&quot;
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
                  {conflictModal.khu.TrangThai !== 'NgungHoatDong' && (
                    <button
                      type="button"
                      disabled={togglingStatusId === conflictModal.khu.MaKhu}
                      onClick={() =>
                        handleUpdateTrangThai(
                          conflictModal.khu,
                          'NgungHoatDong'
                        )
                      }
                      className="px-4 py-2 rounded-xl bg-[#00FFCC] hover:bg-[#00e6b8] text-slate-900 border border-teal-300 text-xs font-bold cursor-pointer disabled:opacity-60"
                    >
                      {togglingStatusId === conflictModal.khu.MaKhu
                        ? 'Đang chuyển...'
                        : 'Chuyển sang Ngừng hoạt động'}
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