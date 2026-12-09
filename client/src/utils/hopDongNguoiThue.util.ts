// client/src/utils/hopDongNguoiThue.util.ts
import {
  ChiTietHopDongFull as ChiTietHopDongPdfType,
  CoCheGiaDichVu,
  LoaiLienKetHopDong,
  TrangThaiHopDong,
  TrangThaiTamTru,
} from '@/types/hopDong.type';
import { clearClientAuthToken, getClientAuthToken } from '@/services/auth.service';

export interface HopDongTomTat {
  MaCTHDT?: number;
  MaHDT: number;
  MaPhong: number;
  MaHDTCu?: number | null;
  LoaiLienKet?: LoaiLienKetHopDong;
  NgayBD: string;
  NgayKT: string;
  NgayKy: string;
  NgayKetThucThucTe?: string | null;
  TienCoc: number;
  TienCocChuyenTiep?: number;
  SoTienHoanCoc?: number | null;
  SoTienKhauTruCoc?: number | null;
  LyDoKetThuc?: string | null;
  TrangThai: TrangThaiHopDong | string;
  TenPhong: string;
  DienTich: number;
  GiaPhongThoaThuan?: number;
  GiaPhong: number;
  SoNguoiToiDa?: number;
  TenKhu: string;
  DiaChiKhu?: string;
  VaiTroCuaToi: 'DaiDien' | 'ThanhVien' | string;
  TamTruCuaToi: TrangThaiTamTru | string;
  NgayVaoCuaToi: string;
  NgayDiCuaToi?: string | null;
  TenQuanLy: string;
  SDTQuanLy?: string | null;
  SoThanhVien?: number;
  DaGuiYeuCauHuy: boolean;
}

export interface ChiTietHopDongNguoiThue {
  MaHDT: number;
  MaPhong: number;
  MaHDTCu?: number | null;
  LoaiLienKet?: LoaiLienKetHopDong;
  TenPhongHopDongCu?: string | null;
  NgayBD: string;
  NgayKT: string;
  NgayKy: string;
  NgayKyHopDongCu?: string | null;
  NgayKetThucThucTe?: string | null;
  TienCoc: number;
  TienCocChuyenTiep?: number;
  SoTienHoanCoc?: number | null;
  SoTienKhauTruCoc?: number | null;
  LyDoKetThuc?: string | null;
  TrangThai: TrangThaiHopDong | string;
  TenPhong: string;
  DienTich: number;
  GiaPhongThoaThuan?: number;
  GiaPhong: number;
  SoNguoiToiDa?: number;
  TenKhu: string;
  DiaChiKhuTro: string;
  MaChuTro?: number;
  TenChuTro: string;
  NamSinhChuTro?: number | string | null;
  NgaySinhChuTro?: string | null;
  SDTChuTro?: string;
  EmailChuTro?: string | null;
  CCCDChuTro?: string | null;
  NgayCapChuTro?: string | null;
  NoiCapChuTro?: string | null;
  DiaChiChuTro?: string | null;
  DaGuiYeuCauHuy?: boolean;
  ThoiGianGuiYeuCauHuy?: string | null;
  TongCongNo?: number;
  HopDongKeTiep?: {
    MaHDT: number;
    LoaiLienKet: LoaiLienKetHopDong;
    TrangThai: TrangThaiHopDong;
    MaPhong: number;
  } | null;
  ThongTinThanhToan?: {
    TenNganHang: string;
    STK: string;
    ChuTaiKhoan: string;
  } | null;
  DanhSachThanhVien?: Array<{
    MaCTHDT?: number;
    MaND: number;
    HoTen: string;
    NamSinh?: number | string | null;
    NgaySinh?: string | null;
    SDT?: string;
    Email?: string | null;
    CCCD?: string | null;
    NgayCap?: string | null;
    NoiCap?: string | null;
    DiaChi?: string | null;
    VaiTro: string;
    TamTru: string;
    HinhThucTamTru?: string | null;
    NgayBDTamTru?: string | null;
    NgayKTTamTru?: string | null;
    GhiChuTamTru?: string | null;
    NgayVao?: string;
    NgayDi?: string | null;
    SoLuongThe?: number;
    DanhSachMaThe?: string | null;
  }>;
  ThanhVienCungPhong?: Array<any>;
  DanhSachTienIch?: Array<{
    MaTI: number;
    TenTI: string;
    MoTa?: string | null;
  }>;
  DanhSachPhiDichVu?: Array<{
    MaDV?: number;
    MaPDV?: number;
    TenDV?: string;
    TenPDV?: string;
    DonGia?: number;
    DonGiaApDung?: number;
    Gia?: number;
    CoCheGia?: CoCheGiaDichVu;
    DonViTinh?: string;
    SoLuong?: number;
    GhiChu?: string | null;
  }>;
  GiaDienNuoc?: {
    MaGia?: number;
    GiaDien: number;
    GiaNuoc: number;
    NgayApDung?: string;
  };
  GiaDien?: number;
  GiaNuoc?: number;
  ChiSoBanGiao?: {
    SoDienCu?: number;
    SoDienMoi?: number;
    SoNuocCu?: number;
    SoNuocMoi?: number;
    NgayGhi?: string;
  };
  HoaDonMoiNhat?: any;
}

export const LY_DO_MAU = [
  'Chuyển nơi công tác / thay đổi trường học',
  'Đã hết nhu cầu thuê phòng tại khu vực này',
  'Muốn chuyển sang phòng khác rộng hơn',
  'Thay đổi kế hoạch tài chính / về quê',
];

export const getLoaiLienKetLabel = (loai?: string | null) => {
  switch (loai) {
    case 'GiaHan':
      return 'Gia hạn';
    case 'DoiDaiDien':
      return 'Đổi đại diện';
    case 'ChuyenPhong':
      return 'Chuyển phòng';
    default:
      return 'Nối tiếp';
  }
};

export const chuanHoaNFC = (
  str?: string | number | null,
  fallback = ''
): string => {
  if (str === null || str === undefined || str === '') return fallback;
  return String(str).normalize('NFC').trim();
};

export const formatVND = (val?: number | string) =>
  `${Math.round(Number(val || 0)).toLocaleString('vi-VN')} đ`;

export const formatDateVN = (dateStr?: string | null) => {
  if (!dateStr) return '—';
  const clean = String(dateStr).slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
    const [y, m, d] = clean.split('-');
    return `${d}/${m}/${y}`;
  }
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
};

const layNamSinh = (namSinh?: any, ngaySinh?: any): number | null => {
  if (namSinh && !Number.isNaN(Number(namSinh))) return Number(namSinh);
  if (ngaySinh) {
    const clean = String(ngaySinh).slice(0, 4);
    if (/^\d{4}$/.test(clean)) return Number(clean);
  }
  return null;
};

export function chuanHoaDuLieuSangPdf(
  chiTiet: ChiTietHopDongNguoiThue,
  tomTat?: HopDongTomTat | null
): ChiTietHopDongPdfType {
  const rawThanhVien =
    (chiTiet.DanhSachThanhVien && chiTiet.DanhSachThanhVien.length > 0
      ? chiTiet.DanhSachThanhVien
      : chiTiet.ThanhVienCungPhong) || [];

  const danhSachThanhVienChuan = rawThanhVien.map((tv: any, idx: number) => ({
    MaCTHDT: Number(tv.MaCTHDT || idx + 1),
    MaND: Number(tv.MaND || 0),
    HoTen: chuanHoaNFC(
      tv.HoTen,
      '................................................'
    ),
    CCCD: chuanHoaNFC(tv.CCCD || tv.SoCCCD, '................................'),
    NgayCap: tv.NgayCap || tv.NgayCapCCCD || null,
    NoiCap: chuanHoaNFC(
      tv.NoiCap || tv.NoiCapCCCD,
      'Cục Cảnh sát QLHC về TTXH'
    ),
    NamSinh: layNamSinh(tv.NamSinh, tv.NgaySinh),
    SDT: chuanHoaNFC(tv.SDT || tv.SoDienThoai, '................................'),
    Email: chuanHoaNFC(tv.Email, '........................'),
    DiaChi: chuanHoaNFC(
      tv.DiaChi || tv.DiaChiThuongTru || tv.QueQuan,
      '................................................'
    ),
    NgayVao: tv.NgayVao || chiTiet.NgayBD,
    NgayDi: tv.NgayDi || null,
    VaiTro: (tv.VaiTro === 'DaiDien' ? 'DaiDien' : 'ThanhVien') as
      | 'DaiDien'
      | 'ThanhVien',
    TamTru: (tv.TamTru || 'ChuaDangKy') as TrangThaiTamTru,
    HinhThucTamTru: tv.HinhThucTamTru || null,
    NgayBDTamTru: tv.NgayBDTamTru || null,
    NgayKTTamTru: tv.NgayKTTamTru || null,
    SoLuongThe: Number(tv.SoLuongThe ?? 0),
    DanhSachMaThe: chuanHoaNFC(tv.DanhSachMaThe || tv.MaTheTu, ''),
  }));

  const soDienBanGiao = Number(
    chiTiet.ChiSoBanGiao?.SoDienMoi ??
      chiTiet.ChiSoBanGiao?.SoDienCu ??
      0
  );
  const soNuocBanGiao = Number(
    chiTiet.ChiSoBanGiao?.SoNuocMoi ??
      chiTiet.ChiSoBanGiao?.SoNuocCu ??
      0
  );

  const giaDien = Number(
    chiTiet.GiaDienNuoc?.GiaDien ?? chiTiet.GiaDien ?? 3800
  );
  const giaNuoc = Number(
    chiTiet.GiaDienNuoc?.GiaNuoc ?? chiTiet.GiaNuoc ?? 18000
  );
  const giaPhongThoaThuan = Number(
    chiTiet.GiaPhongThoaThuan ??
      chiTiet.GiaPhong ??
      tomTat?.GiaPhongThoaThuan ??
      tomTat?.GiaPhong ??
      0
  );

  return {
    ...(chiTiet as any),
    MaHDT: chiTiet.MaHDT,
    MaPhong: chiTiet.MaPhong,
    MaHDTCu: chiTiet.MaHDTCu ?? tomTat?.MaHDTCu ?? null,
    LoaiLienKet: chiTiet.LoaiLienKet ?? tomTat?.LoaiLienKet ?? 'KhoiTao',
    NgayKyHopDongCu: chiTiet.NgayKyHopDongCu ?? null,
    TenPhongHopDongCu: chiTiet.TenPhongHopDongCu ?? null,
    NgayBD: chiTiet.NgayBD,
    NgayKT: chiTiet.NgayKT,
    NgayKy: chiTiet.NgayKy || chiTiet.NgayBD,
    NgayKetThucThucTe:
      chiTiet.NgayKetThucThucTe ?? tomTat?.NgayKetThucThucTe ?? null,
    TienCoc: Number(chiTiet.TienCoc || 0),
    TienCocChuyenTiep: Number(
      chiTiet.TienCocChuyenTiep ?? tomTat?.TienCocChuyenTiep ?? 0
    ),
    SoTienHoanCoc: chiTiet.SoTienHoanCoc ?? tomTat?.SoTienHoanCoc ?? null,
    SoTienKhauTruCoc:
      chiTiet.SoTienKhauTruCoc ?? tomTat?.SoTienKhauTruCoc ?? null,
    LyDoKetThuc: chiTiet.LyDoKetThuc ?? tomTat?.LyDoKetThuc ?? null,
    TrangThai: chiTiet.TrangThai as TrangThaiHopDong,
    TenPhong: chuanHoaNFC(chiTiet.TenPhong || tomTat?.TenPhong, ''),
    DienTich: Number(chiTiet.DienTich || tomTat?.DienTich || 0),
    GiaPhongThoaThuan: giaPhongThoaThuan,
    GiaPhong: giaPhongThoaThuan,
    SoNguoiToiDa: Number(chiTiet.SoNguoiToiDa ?? tomTat?.SoNguoiToiDa ?? 2),
    TenKhu: chuanHoaNFC(chiTiet.TenKhu || tomTat?.TenKhu, ''),
    DiaChiKhuTro: chuanHoaNFC(
      chiTiet.DiaChiKhuTro || tomTat?.DiaChiKhu,
      ''
    ),
    TenChuTro: chuanHoaNFC(
      chiTiet.TenChuTro || tomTat?.TenQuanLy,
      'Chủ cơ sở nhà trọ'
    ),
    NamSinhChuTro: layNamSinh(chiTiet.NamSinhChuTro, chiTiet.NgaySinhChuTro),
    CCCDChuTro: chuanHoaNFC(chiTiet.CCCDChuTro, '........................'),
    NgayCapChuTro: chiTiet.NgayCapChuTro || null,
    NoiCapChuTro: chuanHoaNFC(
      chiTiet.NoiCapChuTro,
      'Cục Cảnh sát QLHC về TTXH'
    ),
    DiaChiChuTro: chuanHoaNFC(
      chiTiet.DiaChiChuTro || chiTiet.DiaChiKhuTro || tomTat?.DiaChiKhu,
      ''
    ),
    SDTChuTro: chuanHoaNFC(
      chiTiet.SDTChuTro || tomTat?.SDTQuanLy,
      '........................'
    ),
    EmailChuTro: chuanHoaNFC(chiTiet.EmailChuTro, '........................'),
    ThongTinThanhToan: chiTiet.ThongTinThanhToan
      ? {
          TenNganHang: chuanHoaNFC(chiTiet.ThongTinThanhToan.TenNganHang),
          STK: chuanHoaNFC(chiTiet.ThongTinThanhToan.STK),
          ChuTaiKhoan: chuanHoaNFC(
            chiTiet.ThongTinThanhToan.ChuTaiKhoan || chiTiet.TenChuTro
          ),
        }
      : null,
    DanhSachThanhVien: danhSachThanhVienChuan,
    ThanhVienCungPhong: danhSachThanhVienChuan,
    DanhSachTienIch: (chiTiet.DanhSachTienIch || []).map((ti) => ({
      ...ti,
      TenTI: chuanHoaNFC(ti.TenTI),
    })),
    DanhSachPhiDichVu: (chiTiet.DanhSachPhiDichVu || []).map((dv) => {
      const id = Number(dv.MaDV ?? dv.MaPDV ?? 0);
      const price = Number(dv.DonGiaApDung ?? dv.DonGia ?? dv.Gia ?? 0);
      return {
        ...dv,
        MaDV: id,
        MaPDV: id,
        TenDV: chuanHoaNFC(dv.TenDV || dv.TenPDV),
        TenPDV: chuanHoaNFC(dv.TenPDV || dv.TenDV),
        DonViTinh: chuanHoaNFC(dv.DonViTinh, 'Phòng/Tháng'),
        DonGiaApDung: price,
        DonGia: price,
        Gia: price,
        CoCheGia: dv.CoCheGia || 'CoDinhTheoHD',
        SoLuong: Number(dv.SoLuong ?? 1),
        GhiChu: dv.GhiChu ? chuanHoaNFC(dv.GhiChu) : null,
      };
    }),
    GiaDienNuoc: {
      GiaDien: giaDien,
      GiaNuoc: giaNuoc,
    },
    ChiSoBanGiao: {
      SoDienCu: Number(chiTiet.ChiSoBanGiao?.SoDienCu ?? soDienBanGiao),
      SoDienMoi: soDienBanGiao,
      SoNuocCu: Number(chiTiet.ChiSoBanGiao?.SoNuocCu ?? soNuocBanGiao),
      SoNuocMoi: soNuocBanGiao,
      NgayGhi:
        chiTiet.ChiSoBanGiao?.NgayGhi || chiTiet.NgayKy || chiTiet.NgayBD,
    },
    HoaDonMoiNhat: chiTiet.HoaDonMoiNhat || null,
  } as ChiTietHopDongPdfType;
}

export async function requestHopDongApi<T = any>(
  endpoint: string,
  options: RequestInit = {}
): Promise<{ status: number; data: T }> {
  const rawBase = (
    process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api'
  )
    .replace(/\/auth\/?$/, '')
    .replace(/\/+$/, '');
  const baseUrl = rawBase.endsWith('/api') ? rawBase : `${rawBase}/api`;
  const url = `${baseUrl}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };

  const token = getClientAuthToken();
  if (token && !headers.Authorization) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(url, {
    ...options,
    headers,
    credentials: 'include',
    cache: 'no-store',
  });

  if (response.status === 401) {
    clearClientAuthToken();
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error: any = new Error(
      data?.thongBao || data?.message || 'Lỗi kết nối máy chủ'
    );
    error.status = response.status;
    error.data = data;
    throw error;
  }

  return { status: response.status, data };
}