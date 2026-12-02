// client/src/services/tamTru.service.ts
const RAW_API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';
const API_BASE = RAW_API.replace(/\/auth\/?$/, '').replace(/\/+$/, '');
const TAM_TRU_API = API_BASE.endsWith('/api')
  ? `${API_BASE}/tam-tru`
  : `${API_BASE}/api/tam-tru`;

export type TrangThaiTamTru =
  | 'ChuaDangKy'
  | 'DangCho'
  | 'DaDangKy'
  | 'DaGiaHan'
  | 'HetHan'
  | 'DaHuy'
  | 'DaHuyTamTru';

export type TrangThaiHienThiTamTru =
  | 'ChuaDangKy'
  | 'DangCho'
  | 'DaDangKy'
  | 'DaGiaHan'
  | 'SapHetHan'
  | 'HetHan'
  | 'CanHuy'
  | 'CanCapNhat'
  | 'DaChuyenTiep'
  | 'DaHuy';

export type HinhThucTamTru = 'TuLam' | 'ChuTroLamGiup' | null;

export interface TamTruItem {
  MaHDT: number;
  MaND: number;
  VaiTro: 'DaiDien' | 'ThanhVien' | string;
  TamTru: TrangThaiTamTru;
  HinhThucTamTru: HinhThucTamTru;
  NgayVao: string | null;
  NgayDi: string | null;
  NgayBDTamTru: string | null;
  NgayKTTamTru: string | null;
  MaPhong: number;
  MaHDTCu?: number | null;
  MaHDTKeTiep?: number | null;
  CoTamTruKyTruoc?: boolean;
  DaDoiDaiDien?: boolean;
  TenPhong: string;
  TrangThaiPhong?: string;
  NgayKyHopDong?: string | null;
  NgayBDHopDong: string;
  NgayKTHopDong: string;
  TrangThaiHopDong: 'ConHieuLuc' | 'HetHan' | 'DaHuy' | string;
  MaKhu: number;
  TenKhu: string;
  DiaChiKhu: string;
  HoTen?: string;
  CCCD?: string;
  NgayCap?: string | null;
  NoiCap?: string | null;
  NamSinh?: number | null;
  GioiTinh?: string | null;
  SDT?: string;
  DiaChiThuongTru?: string;
  TenQuanLy?: string;
  SDTQuanLy?: string;
  DaChuyenTiep: boolean;
  CanHuyTamTru: boolean;
  DaHetHanTamTru: boolean;
  SapHetHanTamTru: boolean;
  CanGiaHanTamTru: boolean;
  CanCapNhatChuHo: boolean;
  HopDongDangHieuLuc: boolean;
  SoNgayConLai: number | null;
  TrangThaiHienThi: TrangThaiHienThiTamTru;
}

export interface ThongTinChuTroTamTru {
  MaND: number;
  HoTen: string;
  CCCD: string;
  SDT: string;
}

export interface TamTruThongKe {
  tong: number;
  canHuy: number;
  dangCho: number;
  chuaDangKy: number;
  daDangKy: number;
  sapHetHan: number;
  hetHan: number;
  daChuyenTiep: number;
  daHuy: number;
}

async function requestJson<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };

  if (typeof window !== 'undefined') {
    const token =
      localStorage.getItem('token') ||
      localStorage.getItem('accessToken') ||
      localStorage.getItem('jwt');
    if (token && !headers['Authorization']) {
      headers['Authorization'] = `Bearer ${token}`;
    }
  }

  const res = await fetch(`${TAM_TRU_API}${endpoint}`, {
    ...options,
    credentials: 'include',
    headers,
    cache: 'no-store',
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.success === false) {
    throw new Error(json.message || 'Thao tác thất bại!');
  }
  return json;
}

export const tamTruService = {
  // Người thuê
  getCuaToi: () =>
    requestJson<{
      success: boolean;
      data: {
        danhSach: TamTruItem[];
        thongTinChuTro: ThongTinChuTroTamTru | null;
      };
    }>('/cua-toi'),

  chonHinhThuc: (maHDT: number, hinhThuc: 'TuLam' | 'ChuTroLamGiup') =>
    requestJson<{ success: boolean; message: string }>('/chon-hinh-thuc', {
      method: 'POST',
      body: JSON.stringify({ maHDT, hinhThuc }),
    }),

  // Chủ trọ / Quản lý
  getDanhSachQuanLy: (params?: { maKhu?: string; trangThai?: string; keyword?: string }) => {
    const query = new URLSearchParams();
    if (params?.maKhu) query.set('maKhu', params.maKhu);
    if (params?.trangThai) query.set('trangThai', params.trangThai);
    if (params?.keyword) query.set('keyword', params.keyword);
    const qs = query.toString() ? `?${query.toString()}` : '';
    return requestJson<{
      success: boolean;
      data: {
        danhSach: TamTruItem[];
        khuTroList: Array<{ MaKhu: number; TenKhu: string; DiaChi: string }>;
        thongKe: TamTruThongKe;
      };
    }>(`/danh-sach${qs}`);
  },

  xacNhanDaTamTru: (payload: {
    maHDT: number;
    maND: number;
    ngayBDTamTru: string;
    ngayKTTamTru: string;
    hinhThuc?: 'TuLam' | 'ChuTroLamGiup';
  }) =>
    requestJson<{ success: boolean; message: string }>('/xac-nhan', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  xacNhanDaHuy: (maHDT: number, maND: number) =>
    requestJson<{ success: boolean; message: string }>('/huy', {
      method: 'PATCH',
      body: JSON.stringify({ maHDT, maND }),
    }),
};