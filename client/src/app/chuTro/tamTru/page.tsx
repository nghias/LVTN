// client/src/app/chuTro/tamTru/page.tsx
'use client';

import React, { useEffect, useState, useCallback } from 'react';
import ProtectedRoute from '@/components/common/ProtectedRoute';
import QuanLyHeader from '@/components/layout/QuanLyHeader';
import { useAlertModal } from '@/components/common/AlertModalProvider';
import {
  tamTruService,
  TamTruItem,
  TamTruThongKe,
} from '@/services/tamTru.service';

const formatDateVN = (dateStr?: string | null) => {
  if (!dateStr) return '—';
  const parts = dateStr.slice(0, 10).split('-');
  return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : dateStr;
};

const addMonthsYMD = (baseDateStr: string, months: number) => {
  const d = baseDateStr ? new Date(baseDateStr) : new Date();
  d.setMonth(d.getMonth() + months);
  return d.toISOString().slice(0, 10);
};

export default function ChuTroTamTruPage() {
  const { showSuccess, showError, showConfirm } = useAlertModal();

  const [danhSach, setDanhSach] = useState<TamTruItem[]>([]);
  const [khuTroList, setKhuTroList] = useState<Array<{ MaKhu: number; TenKhu: string }>>([]);
  const [thongKe, setThongKe] = useState<TamTruThongKe>({
    tong: 0,
    canHuy: 0,
    dangCho: 0,
    chuaDangKy: 0,
    daDangKy: 0,
    daHuy: 0,
  });

  const [maKhu, setMaKhu] = useState('');
  const [trangThai, setTrangThai] = useState('');
  const [keyword, setKeyword] = useState('');
  const [loading, setLoading] = useState(true);

  // Modal xác nhận đã tạm trú + thời hạn
  const [confirmTarget, setConfirmTarget] = useState<TamTruItem | null>(null);
  const [ngayBD, setNgayBD] = useState('');
  const [ngayKT, setNgayKT] = useState('');
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const res = await tamTruService.getDanhSachQuanLy({ maKhu, trangThai, keyword });
      setDanhSach(res.data.danhSach || []);
      setKhuTroList(res.data.khuTroList || []);
      setThongKe(res.data.thongKe);
    } catch (err: any) {
      showError(err?.message || 'Không thể tải danh sách tạm trú.');
    } finally {
      setLoading(false);
    }
  }, [maKhu, trangThai, keyword, showError]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openConfirmModal = (item: TamTruItem) => {
    const today = new Date().toISOString().slice(0, 10);
    setConfirmTarget(item);
    setNgayBD(item.NgayBDTamTru || today);
    setNgayKT(item.NgayKTTamTru || item.NgayKTHopDong || addMonthsYMD(today, 12));
  };

  const handleSaveXacNhan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmTarget) return;
    try {
      setSaving(true);
      const res = await tamTruService.xacNhanDaTamTru({
        maHDT: confirmTarget.MaHDT,
        maND: confirmTarget.MaND,
        ngayBDTamTru: ngayBD,
        ngayKTTamTru: ngayKT,
      });
      showSuccess(res.message, 'Thành công', 1.4);
      setConfirmTarget(null);
      await loadData();
    } catch (err: any) {
      showError(err?.message || 'Không thể xác nhận tạm trú.');
    } finally {
      setSaving(false);
    }
  };

  const handleHuyTamTru = (item: TamTruItem) => {
    showConfirm(
      `Xác nhận bạn đã thực hiện hủy tạm trú trên VNeID/Dịch vụ công cho ${item.HoTen} (Phòng ${item.TenPhong})?`,
      'Xác nhận đã hủy tạm trú',
      async () => {
        try {
          const res = await tamTruService.xacNhanDaHuy(item.MaHDT, item.MaND);
          showSuccess(res.message, 'Thành công', 1.4);
          await loadData();
        } catch (err: any) {
          showError(err?.message || 'Không thể cập nhật hủy tạm trú.');
        }
      }
    );
  };

  const copyText = (label: string, val?: string) => {
    if (!val) return;
    navigator.clipboard.writeText(val);
    showSuccess(`Đã copy ${label}: ${val}`, 'Đã sao chép', 1.1);
  };

  const tabs = [
    { key: '', label: 'Tất cả' },
    { key: 'CanHuy', label: 'Cần hủy tạm trú', highlight: true },
    { key: 'DangCho', label: 'Chờ tạm trú' },
    { key: 'ChuaDangKy', label: 'Chưa tạm trú' },
    { key: 'DaDangKy', label: 'Đã có tạm trú' },
    { key: 'DaHuy', label: 'Đã hủy' },
  ];

  return (
    <ProtectedRoute allowedRoles={['ChuTro', 'QuanLy']}>
      {(user) => (
        <div className="min-h-screen bg-[#F8FAFC] text-slate-900">
          <QuanLyHeader user={user} />

          <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
            {/* Header */}
            <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <span className="inline-block px-3 py-1 rounded-full text-[11px] font-bold bg-[#00FFCC] text-slate-900 mb-2">
                  {user.Quyen === 'ChuTro' ? 'Chủ trọ • Toàn hệ thống' : 'Quản lý cơ sở'}
                </span>
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
                  Quản Lý Tạm Trú (VNeID)
                </h1>
                <p className="text-xs text-slate-500 mt-1">
                  Theo dõi khách nhờ làm giúp / tự khai VNeID, cập nhật thời hạn tạm trú và nhắc hủy tạm trú khi hết hợp đồng.
                </p>
              </div>

              {thongKe.canHuy > 0 && trangThai !== 'CanHuy' && (
                <button
                  type="button"
                  onClick={() => setTrangThai('CanHuy')}
                  className="px-4 py-2.5 rounded-2xl bg-rose-50 border border-rose-300 text-rose-700 text-xs font-bold hover:bg-rose-100 transition cursor-pointer shrink-0"
                >
                  Cảnh báo: Có {thongKe.canHuy} khách hết hợp đồng cần hủy tạm trú →
                </button>
              )}
            </div>

            {/* Bộ lọc */}
            <div className="bg-white border border-slate-200 rounded-3xl p-4 sm:p-5 shadow-xs space-y-4">
              <div className="flex flex-wrap gap-2">
                {tabs.map((t) => {
                  const active = trangThai === t.key;
                  return (
                    <button
                      key={t.key || 'all'}
                      type="button"
                      onClick={() => setTrangThai(t.key)}
                      className={`px-3.5 py-2 rounded-full text-xs font-bold transition cursor-pointer ${
                        active
                          ? t.highlight
                            ? 'bg-rose-600 text-white'
                            : 'bg-[#00FFCC] text-slate-900'
                          : t.highlight
                            ? 'bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {t.label}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {khuTroList.length > 1 && (
                  <select
                    value={maKhu}
                    onChange={(e) => setMaKhu(e.target.value)}
                    className="px-4 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
                  >
                    <option value="">Tất cả cơ sở</option>
                    {khuTroList.map((k) => (
                      <option key={k.MaKhu} value={k.MaKhu}>
                        {k.TenKhu}
                      </option>
                    ))}
                  </select>
                )}

                <input
                  type="text"
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  placeholder="Tìm theo họ tên, phòng, CCCD, SĐT..."
                  className={`px-4 py-2.5 rounded-xl border border-slate-300 text-sm bg-white ${
                    khuTroList.length > 1 ? 'sm:col-span-2' : 'sm:col-span-3'
                  }`}
                />
              </div>
            </div>

            {/* Bảng danh sách */}
            <div className="bg-white border border-slate-200 rounded-3xl shadow-xs overflow-hidden">
              {loading ? (
                <div className="p-10 text-center text-sm font-semibold text-slate-500">
                  Đang tải danh sách tạm trú...
                </div>
              ) : danhSach.length === 0 ? (
                <div className="p-10 text-center text-sm text-slate-500">
                  Không có dữ liệu phù hợp bộ lọc hiện tại.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                        <th className="py-3.5 px-4">Khách thuê & CCCD</th>
                        <th className="py-3.5 px-4">Phòng / Hợp đồng</th>
                        <th className="py-3.5 px-4">Trạng thái tạm trú</th>
                        <th className="py-3.5 px-4">Thời hạn tạm trú</th>
                        <th className="py-3.5 px-4 text-right">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {danhSach.map((item) => (
                        <tr
                          key={`${item.MaHDT}-${item.MaND}`}
                          className={item.CanHuyTamTru ? 'bg-rose-50/50' : 'hover:bg-slate-50/70'}
                        >
                          <td className="py-3.5 px-4 align-top">
                            <p className="font-bold text-slate-900">{item.HoTen}</p>
                            <div className="flex flex-wrap items-center gap-1.5 mt-1 text-xs text-slate-600">
                              <span>CCCD: <b>{item.CCCD || 'Chưa cập nhật'}</b></span>
                              {item.CCCD && (
                                <button
                                  type="button"
                                  onClick={() => copyText('CCCD', item.CCCD)}
                                  className="px-1.5 py-0.5 rounded bg-slate-200 hover:bg-[#00FFCC] text-[10px] font-bold text-slate-800 cursor-pointer"
                                >
                                  Copy
                                </button>
                              )}
                            </div>
                            <p className="text-xs text-slate-500 mt-0.5">
                              SĐT: {item.SDT || '—'} • {item.VaiTro === 'DaiDien' ? 'Đại diện' : 'Ở ghép'}
                            </p>
                          </td>

                          <td className="py-3.5 px-4 align-top">
                            <p className="font-bold text-slate-900">
                              {item.TenPhong} <span className="text-xs font-normal text-slate-500">(#{item.MaHDT})</span>
                            </p>
                            <p className="text-xs text-slate-500">{item.TenKhu}</p>
                            <p className="text-xs mt-1">
                              HĐ:{' '}
                              <span
                                className={`font-semibold ${
                                  item.TrangThaiHopDong === 'ConHieuLuc'
                                    ? 'text-emerald-700'
                                    : 'text-rose-600'
                                }`}
                              >
                                {item.TrangThaiHopDong === 'ConHieuLuc'
                                  ? `Còn hiệu lực (đến ${formatDateVN(item.NgayKTHopDong)})`
                                  : item.TrangThaiHopDong === 'HetHan'
                                    ? 'Hết hạn'
                                    : 'Đã hủy'}
                              </span>
                            </p>
                            {item.NgayDi && (
                              <p className="text-xs text-rose-600 font-semibold">
                                Đã chuyển đi: {formatDateVN(item.NgayDi)}
                              </p>
                            )}
                          </td>

                          <td className="py-3.5 px-4 align-top">
                            {item.CanHuyTamTru ? (
                              <span className="inline-block px-2.5 py-1 rounded-full text-xs font-bold bg-rose-600 text-white">
                                Cần hủy tạm trú
                              </span>
                            ) : item.TamTru === 'DangCho' ? (
                              <div className="space-y-1">
                                <span className="inline-block px-2.5 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-200">
                                  Chờ tạm trú
                                </span>
                                <p className="text-[11px] font-semibold text-slate-600">
                                  {item.HinhThucTamTru === 'ChuTroLamGiup'
                                    ? '→ Khách nhờ làm giúp'
                                    : '→ Khách tự làm VNeID'}
                                </p>
                              </div>
                            ) : item.TamTru === 'DaDangKy' ? (
                              <span className="inline-block px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                                Đã có tạm trú
                              </span>
                            ) : item.TamTru === 'DaHuy' ? (
                              <span className="inline-block px-2.5 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-600">
                                Đã hủy tạm trú
                              </span>
                            ) : (
                              <span className="inline-block px-2.5 py-1 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200">
                                Chưa tạm trú
                              </span>
                            )}
                          </td>

                          <td className="py-3.5 px-4 align-top text-xs">
                            {item.NgayBDTamTru && item.NgayKTTamTru ? (
                              <div>
                                <p className="font-bold text-slate-800">
                                  {formatDateVN(item.NgayBDTamTru)} → {formatDateVN(item.NgayKTTamTru)}
                                </p>
                                {item.SoNgayConLai !== null && item.TamTru === 'DaDangKy' && (
                                  <p
                                    className={`mt-0.5 font-semibold ${
                                      item.SoNgayConLai <= 15 ? 'text-rose-600' : 'text-emerald-700'
                                    }`}
                                  >
                                    {item.SoNgayConLai >= 0
                                      ? `Còn ${item.SoNgayConLai} ngày`
                                      : `Quá hạn ${Math.abs(item.SoNgayConLai)} ngày`}
                                  </p>
                                )}
                              </div>
                            ) : (
                              <span className="text-slate-400">Chưa có thời hạn</span>
                            )}
                          </td>

                          <td className="py-3.5 px-4 align-top text-right space-x-2 whitespace-nowrap">
                            {item.CanHuyTamTru ? (
                              <button
                                type="button"
                                onClick={() => handleHuyTamTru(item)}
                                className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
                              >
                                Xác nhận đã hủy
                              </button>
                            ) : (
                              <>
                                {item.TamTru !== 'DaHuy' && item.TrangThaiHopDong === 'ConHieuLuc' && !item.NgayDi && (
                                  <button
                                    type="button"
                                    onClick={() => openConfirmModal(item)}
                                    className="px-3.5 py-2 rounded-xl bg-[#00FFCC] hover:bg-[#00e6b8] text-slate-900 text-xs font-bold cursor-pointer"
                                  >
                                    {item.TamTru === 'DaDangKy' ? 'Cập nhật hạn' : 'Xác nhận đã tạm trú'}
                                  </button>
                                )}
                                {item.TamTru === 'DaDangKy' && (
                                  <button
                                    type="button"
                                    onClick={() => handleHuyTamTru(item)}
                                    className="px-3 py-2 rounded-xl border border-rose-300 text-rose-600 hover:bg-rose-50 text-xs font-bold cursor-pointer"
                                  >
                                    Hủy tạm trú
                                  </button>
                                )}
                              </>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </main>

          {/* Modal nhập thời hạn tạm trú */}
          {confirmTarget && (
            <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
              <form
                onSubmit={handleSaveXacNhan}
                className="bg-white rounded-3xl max-w-md w-full p-6 shadow-xl space-y-4"
              >
                <h3 className="text-lg font-bold text-slate-900">
                  Xác nhận đã có tạm trú
                </h3>
                <p className="text-xs text-slate-600">
                  Khách thuê: <b>{confirmTarget.HoTen}</b> • Phòng <b>{confirmTarget.TenPhong}</b>
                </p>

                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Ngày bắt đầu tạm trú
                    </label>
                    <input
                      type="date"
                      required
                      value={ngayBD}
                      onChange={(e) => setNgayBD(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Ngày hết hạn tạm trú
                    </label>
                    <input
                      type="date"
                      required
                      value={ngayKT}
                      onChange={(e) => setNgayKT(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                    />
                    <div className="flex gap-2 mt-2">
                      {[
                        { label: '+6 tháng', m: 6 },
                        { label: '+1 năm', m: 12 },
                        { label: '+2 năm', m: 24 },
                      ].map((opt) => (
                        <button
                          key={opt.m}
                          type="button"
                          onClick={() => setNgayKT(addMonthsYMD(ngayBD, opt.m))}
                          className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-[#00FFCC]/40 text-xs font-bold text-slate-700 cursor-pointer"
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setConfirmTarget(null)}
                    className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-600 cursor-pointer"
                  >
                    Đóng
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-5 py-2 rounded-xl bg-[#00FFCC] hover:bg-[#00e6b8] text-slate-900 text-xs font-bold cursor-pointer disabled:opacity-60"
                  >
                    {saving ? 'Đang lưu...' : 'Lưu xác nhận'}
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}
    </ProtectedRoute>
  );
}