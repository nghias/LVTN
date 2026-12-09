// client/src/components/features/hopDongNguoiThue/DanhSachHopDongSidebar.tsx
'use client';

import React from 'react';
import Link from 'next/link';
import {
  HopDongTomTat,
  chuanHoaNFC,
  formatDateVN,
  formatVND,
  getLoaiLienKetLabel,
} from '@/utils/hopDongNguoiThue.util';

interface DanhSachHopDongSidebarProps {
  danhSach: HopDongTomTat[];
  selectedMaHDT: number | null;
  onSelect: (maHDT: number) => void;
  onOpenPdf: (maHDT: number, autoDownload: boolean) => void;
}

export default function DanhSachHopDongSidebar({
  danhSach = [],
  selectedMaHDT,
  onSelect,
  onOpenPdf,
}: DanhSachHopDongSidebarProps) {
  const renderTrangThaiPill = (trangThai: string) => {
    switch (trangThai) {
      case 'ChoHieuLuc':
        return (
          <span className="inline-flex items-center rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-[11px] font-bold text-sky-800">
            Chờ hiệu lực
          </span>
        );
      case 'ConHieuLuc':
        return (
          <span className="inline-flex items-center rounded-full border border-teal-200 bg-[#00FFCC]/20 px-2.5 py-0.5 text-[11px] font-bold text-slate-800">
            Đang hiệu lực
          </span>
        );
      case 'HetHan':
        return (
          <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-700">
            Hết hạn
          </span>
        );
      case 'DaThanhLy':
        return (
          <span className="inline-flex items-center rounded-full border border-slate-300 bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
            Đã thanh lý
          </span>
        );
      case 'DaChuyenPhong':
        return (
          <span className="inline-flex items-center rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[11px] font-bold text-indigo-700">
            Đã chuyển phòng
          </span>
        );
      case 'DaHuy':
        return (
          <span className="inline-flex items-center rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold text-rose-700">
            Đã hủy
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
            {trangThai}
          </span>
        );
    }
  };

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
      <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-3">
        <span className="text-xs font-bold text-slate-800">
          Danh sách ({danhSach.length})
        </span>
      </div>

      <div className="max-h-[70vh] divide-y divide-slate-100 overflow-y-auto">
        {danhSach.map((hd) => {
          const isSelected = hd.MaHDT === selectedMaHDT;
          const laDaiDien = hd.VaiTroCuaToi === 'DaiDien';
          const giaHienThi = hd.GiaPhongThoaThuan ?? hd.GiaPhong;

          return (
            <div
              key={hd.MaHDT}
              onClick={() => onSelect(hd.MaHDT)}
              className={`cursor-pointer p-4 transition ${
                isSelected
                  ? 'border-l-4 border-teal-500 bg-[#00FFCC]/20'
                  : 'bg-white hover:bg-slate-50'
              }`}
            >
              <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
                <span className="rounded-full border border-teal-300 bg-[#00FFCC] px-2 py-0.5 text-[10px] font-bold text-slate-900">
                  HĐ #{hd.MaHDT}
                </span>
                {renderTrangThaiPill(hd.TrangThai)}
                <span className="rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                  {laDaiDien ? 'Đại diện HĐ' : 'Ở ghép'}
                </span>
                {hd.MaHDTCu && (
                  <span className="rounded-full border border-teal-200 bg-teal-50 px-2 py-0.5 text-[10px] font-semibold text-teal-700">
                    {getLoaiLienKetLabel(hd.LoaiLienKet)} #{hd.MaHDTCu}
                  </span>
                )}
              </div>

              <h3
                className={`mt-1 line-clamp-2 text-xs leading-snug text-slate-900 ${
                  isSelected ? 'font-bold' : 'font-semibold'
                }`}
              >
                Phòng {chuanHoaNFC(hd.TenPhong)} • {chuanHoaNFC(hd.TenKhu)}
              </h3>

              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                Giá:{' '}
                <strong className="text-slate-900">
                  {formatVND(giaHienThi)}/tháng
                </strong>
                {' — '}
                Cọc:{' '}
                <strong className="text-slate-900">
                  {formatVND(hd.TienCoc)}
                </strong>
              </p>

              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                <span>
                  Quản lý:{' '}
                  <strong className="text-slate-600">
                    {chuanHoaNFC(hd.TenQuanLy, 'Ban quản lý')}
                  </strong>
                </span>
                <span>
                  {formatDateVN(hd.NgayBD)} → {formatDateVN(hd.NgayKT)}
                </span>
              </div>

              <div className="mt-3 flex items-center gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenPdf(hd.MaHDT, false);
                  }}
                  className="flex-1 cursor-pointer rounded-xl border border-teal-300 bg-[#00FFCC] px-3 py-2 text-xs font-bold text-slate-900 transition hover:bg-[#00e6b8]"
                >
                  Xem & In PDF A4
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenPdf(hd.MaHDT, true);
                  }}
                  className="cursor-pointer rounded-xl border border-teal-300 bg-teal-50 px-3 py-2 text-xs font-bold text-teal-900 transition hover:bg-teal-100"
                >
                  Tải PDF
                </button>
              </div>

              {hd.DaGuiYeuCauHuy && (
                <div className="mt-2.5 flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-[11px] font-semibold text-amber-800">
                  <span>
                    {laDaiDien
                      ? 'Đã gửi yêu cầu thanh lý HĐ'
                      : 'Đã gửi yêu cầu rời phòng'}
                  </span>
                  <Link
                    href="/nguoiThue/thongBao"
                    onClick={(e) => e.stopPropagation()}
                    className="font-bold text-amber-950 underline"
                  >
                    Xem phản hồi
                  </Link>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}