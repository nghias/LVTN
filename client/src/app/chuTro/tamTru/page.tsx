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

const getTodayLocalYMD = () => {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

// Cộng tháng chuẩn theo lịch thuần YYYY-MM-DD (không bị lệch múi giờ UTC)
const addMonthsYMD = (baseDateStr: string, months: number) => {
  const clean = (baseDateStr || getTodayLocalYMD()).slice(0, 10);
  const [y, m, d] = clean.split('-').map(Number);
  if (!y || !m || !d) return getTodayLocalYMD();
  const target = new Date(y, m - 1 + months, 1);
  const maxDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(d, maxDay));
  const ty = target.getFullYear();
  const tm = String(target.getMonth() + 1).padStart(2, '0');
  const td = String(target.getDate()).padStart(2, '0');
  return `${ty}-${tm}-${td}`;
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
    sapHetHan: 0,
    hetHan: 0,
    daChuyenTiep: 0,
    daHuy: 0,
  });

  const [maKhu, setMaKhu] = useState('');
  const [trangThai, setTrangThai] = useState('');
  const [keyword, setKeyword] = useState('');
  const [loading, setLoading] = useState(true);

  // Modal xác nhận đã tạm trú / gia hạn + thời hạn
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
    const today = getTodayLocalYMD();
    const mocSomNhat =
      item.NgayKyHopDong && item.NgayKyHopDong < item.NgayBDHopDong
        ? item.NgayKyHopDong
        : item.NgayBDHopDong;

    const defaultBD =
      item.NgayBDTamTru && !item.DaHetHanTamTru
        ? item.NgayBDTamTru
        : today >= (mocSomNhat || '')
          ? today
          : item.NgayBDHopDong || today;

    const max24Thang = addMonthsYMD(defaultBD, 24);
    let defaultKT =
      item.NgayKTTamTru && item.NgayKTTamTru >= today
        ? item.NgayKTTamTru
        : item.NgayKTHopDong && item.NgayKTHopDong > defaultBD
          ? item.NgayKTHopDong
          : addMonthsYMD(defaultBD, 12);

    if (defaultKT > max24Thang) defaultKT = max24Thang;

    setConfirmTarget(item);
    setNgayBD(defaultBD);
    setNgayKT(defaultKT);
  };

  const handleSaveXacNhan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmTarget) return;

    const today = getTodayLocalYMD();
    const max24Thang = addMonthsYMD(ngayBD, 24);

    if (ngayKT <= ngayBD) {
      showError('Ngày hết hạn tạm trú phải lớn hơn ngày bắt đầu.');
      return;
    }
    if (ngayKT < today) {
      showError('Ngày hết hạn tạm trú không được nhỏ hơn ngày hôm nay.');
      return;
    }
    if (ngayKT > max24Thang) {
      showError(
        `Thời hạn tạm trú tối đa là 24 tháng (đến ${formatDateVN(max24Thang)}) theo Luật Cư trú 2020.`
      );
      return;
    }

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
      `Xác nhận bạn đã thực hiện hủy tạm trú trên VNeID/Dịch vụ công cho ${item.HoTen} (Phòng ${item.TenPhong}, HĐ #${item.MaHDT})?`,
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
    { key: '', label: 'Tất cả', count: thongKe.tong },
    { key: 'CanHuy', label: 'Cần hủy tạm trú', count: thongKe.canHuy, highlight: 'rose' },
    { key: 'DangCho', label: 'Chờ tạm trú', count: thongKe.dangCho },
    { key: 'ChuaDangKy', label: 'Chưa tạm trú', count: thongKe.chuaDangKy },
    { key: 'SapHetHan', label: 'Sắp hết hạn', count: thongKe.sapHetHan, highlight: 'amber' },
    { key: 'HetHan', label: 'Hết hạn', count: thongKe.hetHan },
    { key: 'DaDangKy', label: 'Đang tạm trú', count: thongKe.daDangKy },
    { key: 'DaChuyenTiep', label: 'Đã chuyển tiếp', count: thongKe.daChuyenTiep },
    { key: 'DaHuy', label: 'Đã hủy', count: thongKe.daHuy },
  ];

  const renderTrangThaiCell = (item: TamTruItem) => {
    switch (item.TrangThaiHienThi) {
      case 'DaChuyenTiep':
        return (
          <span className="inline-block px-2.5 py-1 rounded-full text-xs font-bold bg-sky-50 text-sky-700 border border-sky-200">
            Chuyển sang HĐ #{item.MaHDTKeTiep}
          </span>
        );
      case 'CanHuy':
        return (
          <span className="inline-block px-2.5 py-1 rounded-full text-xs font-bold bg-rose-600 text-white">
            Cần hủy tạm trú
          </span>
        );
      case 'HetHan':
        return (
          <span className="inline-block px-2.5 py-1 rounded-full text-xs font-bold bg-rose-100 text-rose-700 border border-rose-200">
            Hết hạn tạm trú
          </span>
        );
      case 'SapHetHan':
        return (
          <span className="inline-block px-2.5 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-300">
            Sắp hết hạn
          </span>
        );
      case 'CanCapNhat':
        return (
          <span className="inline-block px-2.5 py-1 rounded-full text-xs font-bold bg-orange-100 text-orange-800 border border-orange-300">
            Đổi chủ hộ — Cần cập nhật
          </span>
        );
      case 'DangCho':
        return (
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
        );
      case 'DaGiaHan':
        return (
          <span className="inline-block px-2.5 py-1 rounded-full text-xs font-bold bg-teal-100 text-teal-800 border border-teal-200">
            Đã gia hạn
          </span>
        );
      case 'DaDangKy':
        return (
          <span className="inline-block px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
            Đang tạm trú
          </span>
        );
      case 'DaHuy':
        return (
          <span className="inline-block px-2.5 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-600">
            Đã hủy tạm trú
          </span>
        );
      default:
        return (
          <span className="inline-block px-2.5 py-1 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200">
            Chưa tạm trú
          </span>
        );
    }
  };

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
                  Theo dõi đăng ký mới, gia hạn tạm trú khi nối chuỗi hợp đồng và nhắc hủy tạm trú cho khách rời phòng trước hạn.
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                {thongKe.sapHetHan > 0 && trangThai !== 'SapHetHan' && (
                  <button
                    type="button"
                    onClick={() => setTrangThai('SapHetHan')}
                    className="px-4 py-2.5 rounded-2xl bg-amber-50 border border-amber-300 text-amber-800 text-xs font-bold hover:bg-amber-100 transition cursor-pointer shrink-0"
                  >
                    Có {thongKe.sapHetHan} tạm trú sắp hết hạn →
                  </button>
                )}
                {thongKe.canHuy > 0 && trangThai !== 'CanHuy' && (
                  <button
                    type="button"
                    onClick={() => setTrangThai('CanHuy')}
                    className="px-4 py-2.5 rounded-2xl bg-rose-50 border border-rose-300 text-rose-700 text-xs font-bold hover:bg-rose-100 transition cursor-pointer shrink-0"
                  >
                    Cảnh báo: {thongKe.canHuy} khách cần hủy tạm trú →
                  </button>
                )}
              </div>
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
                      className={`px-3.5 py-2 rounded-full text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5 ${
                        active
                          ? t.highlight === 'rose'
                            ? 'bg-rose-600 text-white'
                            : t.highlight === 'amber'
                              ? 'bg-amber-500 text-white'
                              : 'bg-[#00FFCC] text-slate-900'
                          : t.highlight === 'rose'
                            ? 'bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100'
                            : t.highlight === 'amber'
                              ? 'bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      <span>{t.label}</span>
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[10px] ${
                          active ? 'bg-black/15' : 'bg-white/80 text-slate-700'
                        }`}
                      >
                        {t.count}
                      </span>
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
                  placeholder="Tìm theo mã HĐ, họ tên, phòng, CCCD, SĐT..."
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
                      {danhSach.map((item) => {
                        const dangCoTamTru = ['DaDangKy', 'DaGiaHan'].includes(item.TamTru);
                        const coTheXacNhan =
                          item.HopDongDangHieuLuc &&
                          !item.DaChuyenTiep &&
                          !['DaHuy', 'DaHuyTamTru'].includes(item.TamTru);

                        return (
                          <tr
                            key={`${item.MaHDT}-${item.MaND}`}
                            className={
                              item.CanHuyTamTru
                                ? 'bg-rose-50/50'
                                : item.DaChuyenTiep
                                  ? 'bg-slate-50/60 opacity-80'
                                  : 'hover:bg-slate-50/70'
                            }
                          >
                            <td className="py-3.5 px-4 align-top">
                              <p className="font-bold text-slate-900">{item.HoTen}</p>
                              <div className="flex flex-wrap items-center gap-1.5 mt-1 text-xs text-slate-600">
                                <span>
                                  CCCD: <b>{item.CCCD || 'Chưa cập nhật'}</b>
                                </span>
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
                                SĐT: {item.SDT || '—'} •{' '}
                                {item.VaiTro === 'DaiDien' ? 'Đại diện' : 'Ở ghép'}
                              </p>
                            </td>

                            <td className="py-3.5 px-4 align-top">
                              <p className="font-bold text-slate-900">
                                {item.TenPhong}{' '}
                                <span className="text-xs font-normal text-slate-500">
                                  (#{item.MaHDT})
                                </span>
                              </p>
                              <p className="text-xs text-slate-500">{item.TenKhu}</p>
                              {item.MaHDTCu && (
                                <p className="text-[11px] font-semibold text-teal-700 mt-0.5">
                                  Nối tiếp từ HĐ #{item.MaHDTCu}
                                </p>
                              )}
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
                                  Ngày chuyển đi: {formatDateVN(item.NgayDi)}
                                </p>
                              )}
                            </td>

                            <td className="py-3.5 px-4 align-top">
                              {renderTrangThaiCell(item)}
                            </td>

                            <td className="py-3.5 px-4 align-top text-xs">
                              {item.NgayBDTamTru && item.NgayKTTamTru ? (
                                <div>
                                  <p className="font-bold text-slate-800">
                                    {formatDateVN(item.NgayBDTamTru)} →{' '}
                                    {formatDateVN(item.NgayKTTamTru)}
                                  </p>
                                  {item.DaChuyenTiep ? (
                                    <p className="mt-0.5 text-slate-500">
                                      Đã chuyển tiếp sang kỳ mới
                                    </p>
                                  ) : (
                                    item.SoNgayConLai !== null &&
                                    dangCoTamTru && (
                                      <p
                                        className={`mt-0.5 font-semibold ${
                                          item.SoNgayConLai < 0
                                            ? 'text-rose-600'
                                            : item.SoNgayConLai <= 30
                                              ? 'text-amber-700'
                                              : 'text-emerald-700'
                                        }`}
                                      >
                                        {item.SoNgayConLai >= 0
                                          ? `Còn ${item.SoNgayConLai} ngày`
                                          : `Quá hạn ${Math.abs(item.SoNgayConLai)} ngày`}
                                      </p>
                                    )
                                  )}
                                </div>
                              ) : (
                                <span className="text-slate-400">Chưa có thời hạn</span>
                              )}
                            </td>

                            <td className="py-3.5 px-4 align-top text-right space-x-2 whitespace-nowrap">
                              {item.DaChuyenTiep ? (
                                <span className="text-xs text-slate-400 font-medium">
                                  Theo dõi tại HĐ #{item.MaHDTKeTiep}
                                </span>
                              ) : item.CanHuyTamTru ? (
                                <button
                                  type="button"
                                  onClick={() => handleHuyTamTru(item)}
                                  className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
                                >
                                  Xác nhận đã hủy
                                </button>
                              ) : (
                                <>
                                  {coTheXacNhan && (
                                    <button
                                      type="button"
                                      onClick={() => openConfirmModal(item)}
                                      className="px-3.5 py-2 rounded-xl bg-[#00FFCC] hover:bg-[#00e6b8] text-slate-900 text-xs font-bold cursor-pointer"
                                    >
                                      {item.CanGiaHanTamTru || item.CoTamTruKyTruoc
                                        ? 'Xác nhận gia hạn'
                                        : dangCoTamTru
                                          ? 'Cập nhật hạn'
                                          : 'Xác nhận đã tạm trú'}
                                    </button>
                                  )}
                                  {dangCoTamTru && !item.DaHetHanTamTru && (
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
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </main>

          {/* Modal nhập thời hạn tạm trú / gia hạn */}
          {confirmTarget && (
            <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
              <form
                onSubmit={handleSaveXacNhan}
                className="bg-white rounded-3xl max-w-md w-full p-6 shadow-xl space-y-4"
              >
                <h3 className="text-lg font-bold text-slate-900">
                  {confirmTarget.CanGiaHanTamTru || confirmTarget.CoTamTruKyTruoc
                    ? 'Xác nhận gia hạn tạm trú'
                    : 'Xác nhận đã có tạm trú'}
                </h3>
                <div className="text-xs text-slate-600 space-y-0.5">
                  <p>
                    Khách thuê: <b>{confirmTarget.HoTen}</b> • Phòng{' '}
                    <b>{confirmTarget.TenPhong}</b> (HĐ #{confirmTarget.MaHDT})
                  </p>
                  <p>
                    Thời hạn HĐ: <b>{formatDateVN(confirmTarget.NgayBDHopDong)}</b> →{' '}
                    <b>{formatDateVN(confirmTarget.NgayKTHopDong)}</b>
                  </p>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Ngày bắt đầu tạm trú
                    </label>
                    <input
                      type="date"
                      required
                      min={
                        confirmTarget.NgayKyHopDong &&
                        confirmTarget.NgayKyHopDong < confirmTarget.NgayBDHopDong
                          ? confirmTarget.NgayKyHopDong
                          : confirmTarget.NgayBDHopDong
                      }
                      value={ngayBD}
                      onChange={(e) => setNgayBD(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Ngày hết hạn tạm trú (tối đa 24 tháng)
                    </label>
                    <input
                      type="date"
                      required
                      min={ngayBD || getTodayLocalYMD()}
                      max={ngayBD ? addMonthsYMD(ngayBD, 24) : undefined}
                      value={ngayKT}
                      onChange={(e) => setNgayKT(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                    />
                    <div className="flex flex-wrap gap-2 mt-2">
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
                      {confirmTarget.NgayKTHopDong && (
                        <button
                          type="button"
                          onClick={() => setNgayKT(confirmTarget.NgayKTHopDong)}
                          className="px-2.5 py-1 rounded-lg bg-teal-50 border border-teal-200 hover:bg-teal-100 text-xs font-bold text-teal-800 cursor-pointer"
                        >
                          Theo hạn HĐ
                        </button>
                      )}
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