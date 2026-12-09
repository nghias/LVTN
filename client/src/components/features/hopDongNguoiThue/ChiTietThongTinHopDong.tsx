// client/src/components/features/hopDongNguoiThue/ChiTietThongTinHopDong.tsx
'use client';

import React from 'react';
import {
  ChiTietHopDongNguoiThue,
  HopDongTomTat,
  chuanHoaNFC,
  formatDateVN,
  formatVND,
  getLoaiLienKetLabel,
} from '@/utils/hopDongNguoiThue.util';

interface ChiTietThongTinHopDongProps {
  chiTiet: ChiTietHopDongNguoiThue;
  tomTat?: HopDongTomTat | null;
}

export default function ChiTietThongTinHopDong({
  chiTiet,
  tomTat,
}: ChiTietThongTinHopDongProps) {
  if (!chiTiet) {
    return (
      <div className="animate-pulse p-5 text-sm font-semibold text-slate-500">
        Đang tải thông tin hợp đồng...
      </div>
    );
  }

  const giaPhong = Number(chiTiet.GiaPhongThoaThuan ?? chiTiet.GiaPhong ?? 0);
  const tienCoc = Number(chiTiet.TienCoc || 0);
  const tienCocChuyenTiep = Number(chiTiet.TienCocChuyenTiep || 0);

  const giaDien = Number(chiTiet.GiaDienNuoc?.GiaDien ?? chiTiet.GiaDien ?? 0);
  const giaNuoc = Number(chiTiet.GiaDienNuoc?.GiaNuoc ?? chiTiet.GiaNuoc ?? 0);
  const soDienDau = Number(
    chiTiet.ChiSoBanGiao?.SoDienMoi ?? chiTiet.ChiSoBanGiao?.SoDienCu ?? 0
  );
  const soNuocDau = Number(
    chiTiet.ChiSoBanGiao?.SoNuocMoi ?? chiTiet.ChiSoBanGiao?.SoNuocCu ?? 0
  );

  const coQuyetToan = Boolean(
    chiTiet.NgayKetThucThucTe ||
      chiTiet.TrangThai === 'DaThanhLy' ||
      chiTiet.TrangThai === 'DaChuyenPhong'
  );

  const renderTamTruBadge = (tv: {
    TamTru?: string;
    NgayBDTamTru?: string | null;
    NgayKTTamTru?: string | null;
  }) => {
    const hanText =
      tv.NgayBDTamTru && tv.NgayKTTamTru
        ? `${formatDateVN(tv.NgayBDTamTru)} → ${formatDateVN(tv.NgayKTTamTru)}`
        : null;

    let badge: React.ReactNode;
    switch (tv.TamTru) {
      case 'DaDangKy':
        badge = (
          <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
            Đã đăng ký tạm trú
          </span>
        );
        break;
      case 'DaGiaHan':
        badge = (
          <span className="inline-flex items-center rounded-full border border-teal-200 bg-teal-50 px-2.5 py-0.5 text-[11px] font-bold text-teal-800">
            Đã gia hạn tạm trú
          </span>
        );
        break;
      case 'DangCho':
        badge = (
          <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
            Đang chờ duyệt VNeID
          </span>
        );
        break;
      case 'CanCapNhat':
        badge = (
          <span className="inline-flex items-center rounded-full border border-orange-300 bg-orange-50 px-2.5 py-0.5 text-[11px] font-bold text-orange-800">
            Cần cập nhật CT01
          </span>
        );
        break;
      case 'CanXoaTamTru':
        badge = (
          <span className="inline-flex items-center rounded-full bg-rose-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
            Cần xóa tạm trú
          </span>
        );
        break;
      case 'HetHan':
        badge = (
          <span className="inline-flex items-center rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold text-rose-700">
            Hết hạn tạm trú
          </span>
        );
        break;
      case 'DaChuyenTiep':
        badge = (
          <span className="inline-flex items-center rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-[11px] font-bold text-sky-700">
            Đã chuyển tiếp
          </span>
        );
        break;
      case 'DaHuyTamTru':
        badge = (
          <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-600">
            Đã xóa tạm trú
          </span>
        );
        break;
      case 'DaKetThuc':
        badge = (
          <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-500">
            Đã kết thúc
          </span>
        );
        break;
      default:
        badge = (
          <span className="inline-flex items-center rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold text-rose-700">
            Chưa đăng ký
          </span>
        );
    }

    return (
      <div>
        {badge}
        {hanText && (
          <span className="mt-1 block text-[10px] text-slate-500">
            Hạn: {hanText}
          </span>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6 p-5 sm:p-6">
      {/* 1. Thông tin tài chính & thời hạn */}
      <div>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-bold tracking-wider text-slate-400 uppercase">
            1. Thông tin hợp đồng
          </h3>
          <div className="flex flex-wrap items-center gap-1.5">
            {chiTiet.SoNguoiToiDa && (
              <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                Sức chứa: tối đa {chiTiet.SoNguoiToiDa} người
              </span>
            )}
            {chiTiet.MaHDTCu && (
              <span className="inline-flex items-center rounded-full border border-teal-200 bg-teal-50 px-2.5 py-0.5 text-[11px] font-semibold text-teal-700">
                {getLoaiLienKetLabel(chiTiet.LoaiLienKet)} từ HĐ #
                {chiTiet.MaHDTCu}
              </span>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
            <span className="block text-[11px] text-slate-500">
              Giá thỏa thuận
            </span>
            <span className="mt-0.5 block text-sm font-bold text-teal-700 sm:text-base">
              {formatVND(giaPhong)}/tháng
            </span>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
            <span className="block text-[11px] text-slate-500">
              Tiền đặt cọc
            </span>
            <span className="mt-0.5 block text-sm font-bold text-slate-900 sm:text-base">
              {formatVND(tienCoc)}
            </span>
            {tienCocChuyenTiep > 0 && (
              <span className="mt-0.5 block text-[10px] font-semibold text-indigo-700">
                Chuyển tiếp: {formatVND(tienCocChuyenTiep)}
              </span>
            )}
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
            <span className="block text-[11px] text-slate-500">
              Ngày bắt đầu
            </span>
            <span className="mt-0.5 block text-sm font-bold text-slate-900">
              {formatDateVN(chiTiet.NgayBD)}
            </span>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
            <span className="block text-[11px] text-slate-500">
              Ngày kết thúc
            </span>
            <span className="mt-0.5 block text-sm font-bold text-slate-900">
              {formatDateVN(chiTiet.NgayKT)}
            </span>
          </div>
        </div>

        {coQuyetToan && (
          <div className="mt-3 space-y-1 rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700">
            <p className="font-bold text-slate-900">
              Thông tin tất toán / kết thúc hợp đồng
            </p>
            <div className="flex flex-wrap gap-x-5 gap-y-1">
              <span>
                Ngày kết thúc thực tế:{' '}
                <strong>{formatDateVN(chiTiet.NgayKetThucThucTe)}</strong>
              </span>
              <span>
                Hoàn cọc:{' '}
                <strong className="text-emerald-700">
                  {formatVND(chiTiet.SoTienHoanCoc ?? 0)}
                </strong>
              </span>
              <span>
                Khấu trừ cọc:{' '}
                <strong className="text-rose-700">
                  {formatVND(chiTiet.SoTienKhauTruCoc ?? 0)}
                </strong>
              </span>
            </div>
            {chiTiet.LyDoKetThuc && (
              <p className="text-slate-600">
                Lý do: <strong>{chuanHoaNFC(chiTiet.LyDoKetThuc)}</strong>
              </p>
            )}
          </div>
        )}
      </div>

      {/* 2. Thông tin Bên cho thuê & Chỉ số điện nước bàn giao */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
          <h4 className="mb-3 text-xs font-bold tracking-wider text-slate-500 uppercase">
            Đại diện Bên cho thuê (Bên A)
          </h4>
          <div className="space-y-2 text-xs text-slate-600">
            <p className="flex justify-between gap-2">
              <span>Chủ cơ sở / Quản lý:</span>
              <strong className="text-slate-900">
                {chuanHoaNFC(chiTiet.TenChuTro || tomTat?.TenQuanLy)}
              </strong>
            </p>
            <p className="flex justify-between gap-2">
              <span>Số điện thoại:</span>
              <strong className="text-slate-900">
                {chuanHoaNFC(
                  chiTiet.SDTChuTro || tomTat?.SDTQuanLy,
                  'Đang cập nhật'
                )}
              </strong>
            </p>
            {chiTiet.ThongTinThanhToan && (
              <div className="mt-2 border-t border-slate-200 pt-2">
                <span className="block text-[11px] text-slate-400">
                  Tài khoản nhận thanh toán tiền phòng:
                </span>
                <strong className="mt-0.5 block text-slate-900">
                  {chuanHoaNFC(chiTiet.ThongTinThanhToan.TenNganHang)} • STK:{' '}
                  {chuanHoaNFC(chiTiet.ThongTinThanhToan.STK)} (
                  {chuanHoaNFC(chiTiet.ThongTinThanhToan.ChuTaiKhoan)})
                </strong>
              </div>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
          <h4 className="mb-3 text-xs font-bold tracking-wider text-slate-500 uppercase">
            Đơn giá Điện nước & Chỉ số bàn giao
          </h4>
          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <span className="block text-[11px] text-slate-500">
                Đơn giá Điện
              </span>
              <strong className="text-sm text-slate-900">
                {formatVND(giaDien)}/kWh
              </strong>
              <span className="mt-1 block text-[11px] font-semibold text-teal-700">
                Chỉ số đầu: {soDienDau} kWh
              </span>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <span className="block text-[11px] text-slate-500">
                Đơn giá Nước
              </span>
              <strong className="text-sm text-slate-900">
                {formatVND(giaNuoc)}/m³
              </strong>
              <span className="mt-1 block text-[11px] font-semibold text-teal-700">
                Chỉ số đầu: {soNuocDau} m³
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 3. Phí dịch vụ chụp giá & Tiện ích bàn giao */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <h4 className="mb-3 text-xs font-bold tracking-wider text-slate-400 uppercase">
            Phí dịch vụ đăng ký hàng tháng
          </h4>
          {chiTiet.DanhSachPhiDichVu && chiTiet.DanhSachPhiDichVu.length > 0 ? (
            <div className="divide-y divide-slate-100 text-xs">
              {chiTiet.DanhSachPhiDichVu.map((dv, idx) => {
                const donGiaApDung =
                  dv.DonGiaApDung ?? dv.DonGia ?? dv.Gia ?? 0;
                return (
                  <div
                    key={dv.MaDV ?? dv.MaPDV ?? idx}
                    className="space-y-0.5 py-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-700">
                        {chuanHoaNFC(dv.TenDV || dv.TenPDV)} (x{dv.SoLuong ?? 1})
                      </span>
                      <span className="font-bold text-slate-900">
                        {formatVND(donGiaApDung)} /{' '}
                        {chuanHoaNFC(dv.DonViTinh, 'tháng')}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[10px] text-slate-500">
                      <span>
                        {dv.CoCheGia === 'TheoBangGiaChung'
                          ? 'Theo bảng giá chung'
                          : 'Giá cố định theo HĐ'}
                      </span>
                      {dv.GhiChu && (
                        <span className="italic">{chuanHoaNFC(dv.GhiChu)}</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-xs text-slate-400">
              Không có phí dịch vụ cố định phát sinh.
            </p>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <h4 className="mb-3 text-xs font-bold tracking-wider text-slate-400 uppercase">
            Trang thiết bị & Tiện ích phòng
          </h4>
          {chiTiet.DanhSachTienIch && chiTiet.DanhSachTienIch.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {chiTiet.DanhSachTienIch.map((ti) => (
                <span
                  key={ti.MaTI}
                  className="inline-flex items-center rounded-full border border-teal-200 bg-[#00FFCC]/20 px-3 py-1 text-xs font-bold text-slate-800"
                >
                  ✓ {chuanHoaNFC(ti.TenTI)}
                </span>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-400">
              Theo hiện trạng bàn giao thực tế.
            </p>
          )}
        </div>
      </div>

      {/* 4. Danh sách thành viên & Tạm trú */}
      <div>
        <h3 className="mb-3 text-xs font-bold tracking-wider text-slate-400 uppercase">
          2. Thành viên lưu trú & Tình trạng đăng ký Tạm trú (
          {chiTiet.DanhSachThanhVien?.length || 0})
        </h3>
        <div className="overflow-x-auto rounded-2xl border border-slate-200">
          <table className="w-full min-w-[540px] border-collapse text-left">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-500 uppercase">
                <th className="px-4 py-3">Họ và tên thành viên</th>
                <th className="px-4 py-3">Vai trò</th>
                <th className="px-4 py-3">Thời gian lưu trú</th>
                <th className="px-4 py-3">Khai báo tạm trú</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {chiTiet.DanhSachThanhVien?.map((tv, idx) => (
                <tr
                  key={tv.MaCTHDT ?? `${tv.MaND}-${idx}`}
                  className="hover:bg-slate-50"
                >
                  <td className="px-4 py-3 font-bold text-slate-900">
                    {chuanHoaNFC(tv.HoTen)}
                    {tv.SDT && (
                      <span className="block text-[11px] font-normal text-slate-500">
                        SĐT: {chuanHoaNFC(tv.SDT)}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        tv.VaiTro === 'DaiDien'
                          ? 'border border-teal-300 bg-[#00FFCC] text-slate-900'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {tv.VaiTro === 'DaiDien'
                        ? 'Người đại diện HĐ'
                        : 'Thành viên ở ghép'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    <div>Vào: {formatDateVN(tv.NgayVao || chiTiet.NgayBD)}</div>
                    {tv.NgayDi && (
                      <div className="mt-0.5 text-[11px] font-semibold text-amber-700">
                        Rời đi: {formatDateVN(tv.NgayDi)}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3">{renderTamTruBadge(tv)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}