// client/src/services/dienNuoc.service.ts
import { PhamViApDung } from '../types/phongTro.type';
import { clearClientAuthToken, getClientAuthToken } from './auth.service';

export type LoaiChiSo = 'BanGiao' | 'DinhKy' | 'ThayDongHo' | 'ChotTraPhong';

export interface ChiSoDienNuocItem {
  MaCS: number;
  MaPhong: number;
  SoDienCu: number;
  SoDienMoi: number;
  SoNuocCu: number;
  SoNuocMoi: number;
  NgayGhi: string;
  LoaiChiSo?: LoaiChiSo;
  GhiChu?: string | null;
  DaLapHoaDon?: boolean;
  TenPhong: string;
  MaKhu: number | null;
  TenKhu: string;
  SoDienTieuThu: number;
  SoNuocTieuThu: number;
  DonGiaDienApDung: number;
  DonGiaNuocApDung: number;
  TienDienTamTinh: number;
  TienNuocTamTinh: number;
  TongTienDienNuoc: number;
}

export interface GiaDienNuocItem {
  MaGia: number;
  MaKhu: number | null;
  TenKhu: string | null;
  GiaDien: number;
  GiaNuoc: number;
  NgayApDung: string;
  GhiChu: string | null;
  PhamViApDung: PhamViApDung;
  TenPhamVi: string;
  CoTheChinhSua?: boolean;
}

export interface DienNuocKhuOption {
  MaKhu: number;
  TenKhu: string;
}

export interface PhongDienNuocOption {
  MaPhong: number;
  MaKhu: number;
  TenPhong: string;
  TrangThai: string;
  TenKhu: string;
  SoDienGoiY: number;
  SoNuocGoiY: number;
  NgayGhiGanNhat: string | null;
  DaGhiThangNay: boolean;
  ChiSoThangNay: {
    MaCS: number;
    SoDienCu: number;
    SoDienMoi: number;
    SoNuocCu: number;
    SoNuocMoi: number;
    NgayGhi: string;
    LoaiChiSo?: LoaiChiSo;
    GhiChu?: string | null;
  } | null;
}

export interface ChiSoPayload {
  MaPhong: number;
  SoDienCu?: number;
  SoDienMoi: number;
  SoNuocCu?: number;
  SoNuocMoi: number;
  NgayGhi: string;
  LoaiChiSo?: LoaiChiSo;
  GhiChu?: string | null;
}

export interface BulkChiSoItemPayload {
  MaPhong: number;
  SoDienMoi: number;
  SoNuocMoi: number;
  LoaiChiSo?: LoaiChiSo;
  GhiChu?: string | null;
}

export interface GiaDienNuocPayload {
  MaKhu: number | null;
  GiaDien: number;
  GiaNuoc: number;
  NgayApDung: string;
  GhiChu?: string | null;
}

export interface GiaListParams {
  maKhu?: 'ALL' | 'GLOBAL' | number | string;
}

export interface DienNuocListResponse {
  success: boolean;
  status?: number;
  message?: string;
  data: ChiSoDienNuocItem[];
  giaHienTai?: GiaDienNuocItem | null;
  khuTroList?: DienNuocKhuOption[];
  phongList?: PhongDienNuocOption[];
}

export interface GiaListResponse {
  success: boolean;
  status?: number;
  message?: string;
  data?: {
    giaHienTai: GiaDienNuocItem | null;
    lichSuGia: GiaDienNuocItem[];
    khuTroList?: DienNuocKhuOption[];
  };
}

export interface DienNuocSingleResponse<T> {
  success: boolean;
  status?: number;
  code?: string;
  message?: string;
  linkedCounts?: Record<string, number>;
  data?: T;
}

const RAW_API_URL = (
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api'
)
  .replace(/\/auth\/?$/, '')
  .replace(/\/+$/, '');
const API_BASE_URL = RAW_API_URL.endsWith('/api')
  ? RAW_API_URL
  : `${RAW_API_URL}/api`;
const DIEN_NUOC_API = `${API_BASE_URL}/dien-nuoc`;

async function requestDienNuoc<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getClientAuthToken();
  const res = await fetch(`${DIEN_NUOC_API}${endpoint}`, {
    ...options,
    credentials: 'include',
    cache: 'no-store',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
  });

  if (res.status === 401) {
    clearClientAuthToken();
  }

  const body = await res.json().catch(() => ({
    success: false,
    message: 'Phản hồi từ máy chủ không hợp lệ.',
  }));

  return {
    ...body,
    status: res.status,
  } as T;
}

export const dienNuocService = {
  getOptions: (thangNam = '') => {
    const qs = thangNam ? `?thangNam=${encodeURIComponent(thangNam)}` : '';
    return requestDienNuoc<
      DienNuocSingleResponse<{
        khuTroList: DienNuocKhuOption[];
        phongList: PhongDienNuocOption[];
        giaHienTai: GiaDienNuocItem | null;
      }>
    >(`/options${qs}`, { method: 'GET' });
  },

  getList: (params?: {
    maKhu?: string | number;
    maPhong?: string | number;
    thangNam?: string;
    loaiChiSo?: LoaiChiSo | string;
    search?: string;
  }) => {
    const query = new URLSearchParams();
    if (params?.maKhu) query.set('maKhu', String(params.maKhu));
    if (params?.maPhong) query.set('maPhong', String(params.maPhong));
    if (params?.thangNam) query.set('thangNam', params.thangNam);
    if (params?.loaiChiSo) query.set('loaiChiSo', String(params.loaiChiSo));
    if (params?.search?.trim()) query.set('search', params.search.trim());
    const qs = query.toString() ? `?${query.toString()}` : '';
    return requestDienNuoc<DienNuocListResponse>(qs, { method: 'GET' });
  },

  getById: (maCS: number | string) =>
    requestDienNuoc<DienNuocSingleResponse<ChiSoDienNuocItem>>(
      `/chi-so/${maCS}`,
      { method: 'GET' }
    ),

  createChiSo: (payload: ChiSoPayload) =>
    requestDienNuoc<DienNuocSingleResponse<{ MaCS: number }>>('/chi-so', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  createBulkChiSo: (payload: {
    NgayGhi: string;
    LoaiChiSo?: LoaiChiSo;
    DanhSachChiSo: BulkChiSoItemPayload[];
  }) =>
    requestDienNuoc<DienNuocSingleResponse<{ SoPhongDaLuu: number }>>(
      '/chi-so/hang-loat',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  updateChiSo: (
    maCS: number | string,
    payload: {
      SoDienMoi: number;
      SoNuocMoi: number;
      NgayGhi: string;
      LoaiChiSo?: LoaiChiSo;
      GhiChu?: string | null;
    }
  ) =>
    requestDienNuoc<DienNuocSingleResponse<null>>(`/chi-so/${maCS}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deleteChiSo: (maCS: number | string) =>
    requestDienNuoc<DienNuocSingleResponse<null>>(`/chi-so/${maCS}`, {
      method: 'DELETE',
    }),

  getGiaList: (params?: GiaListParams) => {
    const query = new URLSearchParams();
    if (
      params?.maKhu !== undefined &&
      params.maKhu !== '' &&
      params.maKhu !== 'ALL'
    ) {
      query.set('maKhu', String(params.maKhu));
    }
    const qs = query.toString() ? `?${query.toString()}` : '';
    return requestDienNuoc<GiaListResponse>(`/gia${qs}`, { method: 'GET' });
  },

  createGia: (payload: GiaDienNuocPayload) =>
    requestDienNuoc<DienNuocSingleResponse<GiaDienNuocItem>>('/gia', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateGia: (maGia: number | string, payload: GiaDienNuocPayload) =>
    requestDienNuoc<DienNuocSingleResponse<GiaDienNuocItem>>(`/gia/${maGia}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deleteGia: (maGia: number | string) =>
    requestDienNuoc<DienNuocSingleResponse<null>>(`/gia/${maGia}`, {
      method: 'DELETE',
    }),

  getMyList: (params?: {
    maPhong?: string | number;
    thangNam?: string;
    search?: string;
  }) => {
    const query = new URLSearchParams();
    if (params?.maPhong) query.set('maPhong', String(params.maPhong));
    if (params?.thangNam) query.set('thangNam', params.thangNam);
    if (params?.search?.trim()) query.set('search', params.search.trim());
    const qs = query.toString() ? `?${query.toString()}` : '';
    return requestDienNuoc<DienNuocListResponse>(`/nguoi-thue${qs}`, {
      method: 'GET',
    });
  },
};