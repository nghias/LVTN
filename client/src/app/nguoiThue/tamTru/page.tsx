// client/src/app/nguoiThue/tamTru/page.tsx
'use client';

import React, { useEffect, useState, useCallback } from 'react';
import ProtectedRoute from '@/components/common/ProtectedRoute';
import NguoiThueHeader from '@/components/layout/NguoiThueHeader';
import { useAlertModal } from '@/components/common/AlertModalProvider';
import {
  tamTruService,
  TamTruItem,
  ThongTinChuTroTamTru,
} from '@/services/tamTru.service';

const formatDateVN = (dateStr?: string | null) => {
  if (!dateStr) return '—';
  const parts = dateStr.slice(0, 10).split('-');
  return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : dateStr;
};

export default function NguoiThueTamTruPage() {
  const { showSuccess, showError, showConfirm } = useAlertModal();
  const [danhSach, setDanhSach] = useState<TamTruItem[]>([]);
  const [chuTro, setChuTro] = useState<ThongTinChuTroTamTru | null>(null);
  const [loading, setLoading] = useState(true);
  const [submittingId, setSubmittingId] = useState<number | null>(null);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const res = await tamTruService.getCuaToi();
      setDanhSach(res.data.danhSach || []);
      setChuTro(res.data.thongTinChuTro || null);
    } catch (err: any) {
      showError(err?.message || 'Không thể tải thông tin tạm trú.');
    } finally {
      setLoading(false);
    }
  }, [showError]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCopy = (label: string, value?: string) => {
    if (!value) return;
    navigator.clipboard.writeText(value);
    showSuccess(`Đã sao chép ${label}: ${value}`, 'Đã sao chép', 1.2);
  };

  const handleChonHinhThuc = (item: TamTruItem, hinhThuc: 'TuLam' | 'ChuTroLamGiup') => {
    const title =
      hinhThuc === 'ChuTroLamGiup'
        ? 'Yêu cầu Chủ trọ làm giúp tạm trú'
        : 'Xác nhận tự khai báo trên VNeID';
    const msg =
      hinhThuc === 'ChuTroLamGiup'
        ? `Hệ thống sẽ chuyển trạng thái của bạn sang "Chờ tạm trú" và gửi thông báo tới Quản lý/Chủ trọ để khai báo giúp cho phòng ${item.TenPhong}. Tiếp tục?`
        : `Trạng thái sẽ chuyển sang "Chờ tạm trú" và hiển thị thông tin chỗ ở, CCCD chủ trọ để bạn tự khai báo trên ứng dụng VNeID. Tiếp tục?`;

    showConfirm(msg, title, async () => {
      try {
        setSubmittingId(item.MaHDT);
        const res = await tamTruService.chonHinhThuc(item.MaHDT, hinhThuc);
        showSuccess(res.message, 'Thành công', 1.5);
        await loadData();
      } catch (err: any) {
        showError(err?.message || 'Không thể cập nhật hình thức tạm trú.');
      } finally {
        setSubmittingId(null);
      }
    });
  };

  const renderBadge = (item: TamTruItem) => {
    if (item.TamTru === 'DaHuy') {
      return (
        <span className="px-3 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-600 border border-slate-200">
          Đã hủy tạm trú
        </span>
      );
    }
    if (item.TamTru === 'DaDangKy') {
      return (
        <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
          Đã có tạm trú
        </span>
      );
    }
    if (item.TamTru === 'DangCho') {
      return (
        <span className="px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-200">
          Chờ tạm trú ({item.HinhThucTamTru === 'TuLam' ? 'Tự làm VNeID' : 'Nhờ chủ trọ làm giúp'})
        </span>
      );
    }
    return (
      <span className="px-3 py-1 rounded-full text-xs font-bold bg-rose-100 text-rose-700 border border-rose-200">
        Chưa tạm trú
      </span>
    );
  };

  return (
    <ProtectedRoute allowedRoles={['KhachThue']}>
      {(user) => (
        <div className="min-h-screen bg-[#F8FAFC] text-slate-900">
          <NguoiThueHeader user={user} />

          <main className="max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
            <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-xs">
              <span className="inline-block px-3 py-1 rounded-full text-[11px] font-bold bg-[#00FFCC] text-slate-900 mb-2">
                Khai báo cư trú • VNeID
              </span>
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
                Thông Tin Tạm Trú Của Tôi
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 mt-1">
                Chọn hình thức nhờ Chủ trọ khai báo hộ hoặc tự thực hiện trên ứng dụng VNeID và theo dõi thời hạn tạm trú của bạn.
              </p>
            </div>

            {loading ? (
              <div className="bg-white border border-slate-200 rounded-3xl p-10 text-center text-sm font-semibold text-slate-500">
                Đang tải dữ liệu tạm trú...
              </div>
            ) : danhSach.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-3xl p-10 text-center text-sm text-slate-500">
                Bạn hiện chưa có hợp đồng thuê phòng nào trong hệ thống.
              </div>
            ) : (
              <div className="space-y-5">
                {danhSach.map((item) => {
                  const isActive = item.TrangThaiHopDong === 'ConHieuLuc' && !item.NgayDi;

                  return (
                    <div
                      key={`${item.MaHDT}-${item.MaND}`}
                      className="bg-white border border-slate-200 rounded-3xl p-6 shadow-xs space-y-5"
                    >
                      {/* Tiêu đề phòng & Trạng thái */}
                      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                        <div>
                          <div className="flex items-center gap-2">
                            <h2 className="text-lg font-bold text-slate-900">
                              Phòng {item.TenPhong} — {item.TenKhu}
                            </h2>
                            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">
                              HĐ #{item.MaHDT}
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 mt-1">{item.DiaChiKhu}</p>
                          <p className="text-xs text-slate-500 mt-0.5">
                            Thời hạn hợp đồng: <b>{formatDateVN(item.NgayBDHopDong)}</b> đến{' '}
                            <b>{formatDateVN(item.NgayKTHopDong)}</b> • Vai trò:{' '}
                            <b>{item.VaiTro === 'DaiDien' ? 'Người đại diện' : 'Ở ghép'}</b>
                          </p>
                        </div>
                        {renderBadge(item)}
                      </div>

                      {/* TRẠNG THÁI 1: CHƯA TẠM TRÚ -> 2 GIẢI PHÁP */}
                      {item.TamTru === 'ChuaDangKy' && isActive && (
                        <div className="space-y-3">
                          <p className="text-sm font-semibold text-slate-800">
                            Bạn chưa đăng ký tạm trú cho phòng này. Vui lòng chọn 1 trong 2 cách:
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <button
                              type="button"
                              disabled={submittingId === item.MaHDT}
                              onClick={() => handleChonHinhThuc(item, 'ChuTroLamGiup')}
                              className="p-4 rounded-2xl border-2 border-[#00FFCC] bg-[#00FFCC]/15 hover:bg-[#00FFCC]/30 text-left transition cursor-pointer disabled:opacity-60"
                            >
                              <p className="text-sm font-bold text-slate-900">
                                1. Yêu cầu Chủ trọ làm giúp
                              </p>
                              <p className="text-xs text-slate-600 mt-1">
                                Gửi yêu cầu để Chủ trọ / Quản lý dùng thông tin CCCD của bạn khai báo hộ trên VNeID.
                              </p>
                            </button>

                            <button
                              type="button"
                              disabled={submittingId === item.MaHDT}
                              onClick={() => handleChonHinhThuc(item, 'TuLam')}
                              className="p-4 rounded-2xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-left transition cursor-pointer disabled:opacity-60"
                            >
                              <p className="text-sm font-bold text-slate-900">
                                2. Tôi tự làm trên VNeID
                              </p>
                              <p className="text-xs text-slate-600 mt-1">
                                Hiển thị thông tin địa chỉ & CCCD Chủ trọ để bạn tự gửi hồ sơ trên ứng dụng VNeID.
                              </p>
                            </button>
                          </div>
                        </div>
                      )}

                      {/* TRẠNG THÁI 2: CHỜ TẠM TRÚ */}
                      {item.TamTru === 'DangCho' && (
                        <div className="space-y-4">
                          {item.HinhThucTamTru === 'ChuTroLamGiup' ? (
                            <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-xs sm:text-sm text-amber-900">
                              Bạn đã gửi yêu cầu <b>nhờ Chủ trọ / Quản lý làm giúp</b>. Sau khi thủ tục trên VNeID hoàn tất, Chủ trọ sẽ cập nhật thời hạn tạm trú tại đây.
                            </div>
                          ) : (
                            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                              <p className="text-sm font-bold text-slate-900">
                                Thông tin hỗ trợ tự khai báo trên ứng dụng VNeID (Mức 2)
                              </p>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                                <div className="p-3 bg-white rounded-xl border border-slate-200 flex items-center justify-between gap-2">
                                  <div>
                                    <span className="text-slate-400 block">Chủ sở hữu chỗ ở hợp pháp</span>
                                    <span className="font-bold text-slate-900">{chuTro?.HoTen || 'Chủ trọ'}</span>
                                  </div>
                                  {chuTro?.HoTen && (
                                    <button
                                      type="button"
                                      onClick={() => handleCopy('Họ tên chủ trọ', chuTro.HoTen)}
                                      className="px-2.5 py-1 rounded-lg bg-[#00FFCC]/30 text-slate-900 font-bold cursor-pointer"
                                    >
                                      Copy
                                    </button>
                                  )}
                                </div>

                                <div className="p-3 bg-white rounded-xl border border-slate-200 flex items-center justify-between gap-2">
                                  <div>
                                    <span className="text-slate-400 block">Số CCCD Chủ trọ</span>
                                    <span className="font-bold text-slate-900">{chuTro?.CCCD || 'Liên hệ quản lý'}</span>
                                  </div>
                                  {chuTro?.CCCD && (
                                    <button
                                      type="button"
                                      onClick={() => handleCopy('CCCD chủ trọ', chuTro.CCCD)}
                                      className="px-2.5 py-1 rounded-lg bg-[#00FFCC]/30 text-slate-900 font-bold cursor-pointer"
                                    >
                                      Copy
                                    </button>
                                  )}
                                </div>

                                <div className="sm:col-span-2 p-3 bg-white rounded-xl border border-slate-200 flex items-center justify-between gap-2">
                                  <div>
                                    <span className="text-slate-400 block">Địa chỉ tạm trú</span>
                                    <span className="font-bold text-slate-900">
                                      Phòng {item.TenPhong}, {item.DiaChiKhu}
                                    </span>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleCopy('Địa chỉ tạm trú', `Phòng ${item.TenPhong}, ${item.DiaChiKhu}`)
                                    }
                                    className="px-2.5 py-1 rounded-lg bg-[#00FFCC]/30 text-slate-900 font-bold cursor-pointer shrink-0"
                                  >
                                    Copy
                                  </button>
                                </div>
                              </div>

                              <ol className="list-decimal list-inside text-xs text-slate-600 space-y-1 pt-1">
                                <li>Mở <b>VNeID</b> → <b>Thủ tục hành chính</b> → <b>Đăng ký tạm trú</b> → <b>Tạo mới yêu cầu</b>.</li>
                                <li>Điền địa chỉ, thời hạn đến ngày <b>{formatDateVN(item.NgayKTHopDong)}</b> và thông tin Chủ trọ ở trên.</li>
                                <li>Chọn xác nhận qua VNeID của chủ sở hữu hoặc đính kèm Hợp đồng thuê phòng → Gửi hồ sơ.</li>
                              </ol>
                            </div>
                          )}
                        </div>
                      )}

                      {/* TRẠNG THÁI 3: ĐÃ CÓ TẠM TRÚ */}
                      {item.TamTru === 'DaDangKy' && (
                        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex flex-wrap items-center justify-between gap-3">
                          <div className="space-y-0.5">
                            <p className="text-sm font-bold text-emerald-900">
                              Thời hạn tạm trú: {formatDateVN(item.NgayBDTamTru)} → {formatDateVN(item.NgayKTTamTru)}
                            </p>
                            <p className="text-xs text-emerald-700">
                              {item.SoNgayConLai !== null
                                ? item.SoNgayConLai >= 0
                                  ? `Còn lại ${item.SoNgayConLai} ngày hiệu lực.`
                                  : `Đã quá hạn ${Math.abs(item.SoNgayConLai)} ngày.`
                                : 'Đã xác nhận tạm trú hợp lệ.'}
                            </p>
                          </div>
                          {item.CanHuyTamTru && (
                            <span className="px-3 py-1 rounded-xl bg-rose-100 text-rose-700 text-xs font-bold border border-rose-200">
                              Hợp đồng đã kết thúc — Chờ hủy tạm trú
                            </span>
                          )}
                        </div>
                      )}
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