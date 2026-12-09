// client/src/components/features/hopDongNguoiThue/YeuCauHuyHopDongModal.tsx
'use client';

import React, { useState, useEffect } from 'react';
import {
  ChiTietHopDongNguoiThue,
  LY_DO_MAU,
  chuanHoaNFC,
} from '@/utils/hopDongNguoiThue.util';

const getTodayLocalYMD = () => {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const addDaysLocalYMD = (days: number) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

interface YeuCauHuyHopDongModalProps {
  open: boolean;
  chiTiet: ChiTietHopDongNguoiThue | null;
  vaiTro?: string;
  submitting: boolean;
  onClose: () => void;
  onSubmit: (payload: {
    lyDoHuy: string;
    ngayDuKienTraPhong: string;
    sdtLienHe: string;
    ghiChuThem: string;
    dongYDieuKhoan: boolean;
  }) => void;
}

export default function YeuCauHuyHopDongModal({
  open,
  chiTiet,
  vaiTro = 'DaiDien',
  submitting,
  onClose,
  onSubmit,
}: YeuCauHuyHopDongModalProps) {
  const [ngayDuKienTraPhong, setNgayDuKienTraPhong] = useState<string>('');
  const [lyDoHuy, setLyDoHuy] = useState<string>('');
  const [sdtLienHe, setSdtLienHe] = useState<string>('');
  const [ghiChuThem, setGhiChuThem] = useState<string>('');
  const [dongYDieuKhoan, setDongYDieuKhoan] = useState<boolean>(false);

  const todayYMD = getTodayLocalYMD();
  const laDaiDien = vaiTro === 'DaiDien';

  useEffect(() => {
    if (open) {
      setNgayDuKienTraPhong(addDaysLocalYMD(30));
      setLyDoHuy('');
      setSdtLienHe('');
      setGhiChuThem('');
      setDongYDieuKhoan(false);
    }
  }, [open]);

  if (!open || !chiTiet) return null;

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit({
      lyDoHuy,
      ngayDuKienTraPhong,
      sdtLienHe,
      ghiChuThem,
      dongYDieuKhoan,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 backdrop-blur-[1px] sm:items-center sm:p-4">
      <div className="max-h-[92vh] w-full overflow-y-auto rounded-t-3xl border border-slate-200 bg-white shadow-2xl sm:max-w-lg sm:rounded-3xl">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-100 bg-white px-5 py-4">
          <div>
            <span className="text-[11px] font-bold text-rose-600 uppercase">
              {laDaiDien
                ? 'Thông báo thanh lý hợp đồng'
                : 'Thông báo chuyển đi khỏi phòng'}
            </span>
            <h3 className="text-base font-bold text-slate-900">
              {laDaiDien
                ? `Yêu cầu thanh lý Hợp đồng #${chiTiet.MaHDT}`
                : `Yêu cầu rời phòng — HĐ #${chiTiet.MaHDT}`}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-slate-100 font-bold text-slate-600 hover:bg-slate-200"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleFormSubmit} className="space-y-4 p-5">
          <div className="space-y-1 rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
            <p className="font-bold">Lưu ý về quy trình báo rời phòng:</p>
            <p>
              Yêu cầu của bạn sẽ được gửi trực tiếp qua hệ thống{' '}
              <strong>Thông báo</strong> tới Quản lý khu trọ (
              <strong>{chuanHoaNFC(chiTiet.TenKhu)}</strong>) và Chủ trọ để sắp
              xếp lịch nghiệm thu, chốt chỉ số điện nước, quyết toán cọc và phối
              hợp xóa tạm trú sau khi đóng hợp đồng.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                {laDaiDien ? 'Ngày dự kiến trả phòng' : 'Ngày dự kiến rời phòng'}{' '}
                <span className="text-rose-500">*</span>
              </label>
              <input
                type="date"
                required
                min={todayYMD}
                value={ngayDuKienTraPhong}
                onChange={(e) => setNgayDuKienTraPhong(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs focus:border-[#00FFCC] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Số điện thoại liên hệ bàn giao
              </label>
              <input
                type="tel"
                value={sdtLienHe}
                onChange={(e) => setSdtLienHe(e.target.value)}
                placeholder="VD: 0901234567"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs focus:border-[#00FFCC] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-bold text-slate-700">
              Chọn nhanh lý do phổ biến:
            </label>
            <div className="mb-2.5 flex flex-wrap gap-1.5">
              {LY_DO_MAU.map((mau) => (
                <button
                  key={mau}
                  type="button"
                  onClick={() => setLyDoHuy(mau)}
                  className="cursor-pointer rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition hover:border-teal-300 hover:bg-[#00FFCC]/20"
                >
                  + {mau}
                </button>
              ))}
            </div>

            <label className="mb-1 block text-xs font-bold text-slate-700">
              Lý do chi tiết <span className="text-rose-500">*</span>
            </label>
            <textarea
              rows={3}
              required
              value={lyDoHuy}
              onChange={(e) => setLyDoHuy(e.target.value)}
              placeholder="Nhập rõ lý do bạn muốn thanh lý hợp đồng / rời phòng..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs focus:border-[#00FFCC] focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">
              Ghi chú thêm về thời gian kiểm tra phòng (Tùy chọn)
            </label>
            <input
              type="text"
              value={ghiChuThem}
              onChange={(e) => setGhiChuThem(e.target.value)}
              placeholder="VD: Có thể kiểm tra phòng vào cuối tuần lúc 9h sáng..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs focus:border-[#00FFCC] focus:bg-white focus:outline-none"
            />
          </div>

          <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3">
            <input
              type="checkbox"
              checked={dongYDieuKhoan}
              onChange={(e) => setDongYDieuKhoan(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded accent-teal-600"
            />
            <span className="text-xs leading-relaxed text-slate-700">
              Tôi xác nhận gửi thông báo{' '}
              {laDaiDien
                ? `yêu cầu thanh lý Hợp đồng #${chiTiet.MaHDT}`
                : `yêu cầu rời khỏi phòng (Hợp đồng #${chiTiet.MaHDT})`}{' '}
              (Phòng <strong>{chuanHoaNFC(chiTiet.TenPhong)}</strong>) tới Quản
              lý khu trọ và Chủ trọ.
            </span>
          </label>

          <div className="flex flex-col-reverse items-stretch justify-end gap-2.5 pt-2 sm:flex-row sm:items-center">
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-xl border border-slate-200 bg-slate-100 px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-200"
            >
              Hủy bỏ
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="cursor-pointer rounded-xl border border-teal-300 bg-[#00FFCC] px-5 py-2.5 text-xs font-bold text-slate-900 shadow-2xs hover:bg-[#00e6b8] disabled:opacity-50"
            >
              {submitting
                ? 'Đang gửi thông báo...'
                : 'Gửi yêu cầu tới Ban quản lý'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}