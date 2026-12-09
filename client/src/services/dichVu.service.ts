// client/src/services/dichVu.service.ts
import {
  CachTinhDichVu,
  PhamViApDung,
  TrangThaiDichVu,
} from '../types/phongTro.type';
import { clearClientAuthToken, getClientAuthToken } from './auth.service';

export const NHOM_DICH_VU_OPTIONS = [
  { value: 'GuiXe', label: 'Gửi xe' },
  { value: 'Internet', label: 'Internet / WiFi' },
  { value: 'VeSinh', label: 'Vệ sinh / Rác' },
  { value: 'GiatUi', label: 'Giặt ủi' },
  { value: 'Khac', label: 'Khác' },
] as const;

export const CACH_TINH_OPTIONS: ReadonlyArray<{
  value: CachTinhDichVu;
  label: string;
}> = [
  { value: 'TheoPhong', label: 'Cố định theo phòng' },
  { value: 'TheoNguoi', label: 'Tính theo đầu người' },
  { value: 'TheoSoLuong', label: 'Tính theo số lượng' },
];

export interface DichVuKhuOption {
  MaKhu: number;
  TenKhu: string;
}

export interface DichVuItem {
  MaDV: number;
  MaKhu: number | null;
  TenKhu: string | null;
  TenDV: string;
  NhomDichVu: string;
  DonGia: number;
  DonViTinh: string;
  CachTinh: CachTinhDichVu;
  MoTa: string;
  TrangThai: TrangThaiDichVu;
  PhamViApDung: PhamViApDung;
  TenPhamVi: string;
  SoHopDongApDung: number;
  TongHopDongLichSu: number;
  CoTheChinhSua: boolean;
}

export interface DichVuPayload {
  MaKhu: number | null;
  TenDV: string;
  NhomDichVu: string;
  DonGia: number;
  DonViTinh: string;
  CachTinh: CachTinhDichVu;
  MoTa?: string;
  TrangThai?: TrangThaiDichVu;
}

export interface DichVuListParams {
  search?: string;
  maKhu?: 'ALL' | 'GLOBAL' | number | string;
  nhomDichVu?: string;
  cachTinh?: CachTinhDichVu | 'ALL' | '';
  trangThai?: TrangThaiDichVu | 'ALL' | '';
}

export interface DichVuListResponse {
  success: boolean;
  status?: number;
  message?: string;
  data?: DichVuItem[];
  khuTroList?: DichVuKhuOption[];
}

export interface DichVuSingleResponse<T> {
  success: boolean;
  status?: number;
  code?: string;
  message?: string;
  suggestedTrangThai?: TrangThaiDichVu;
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
const DICH_VU_API = `${API_BASE_URL}/dich-vu`;

async function requestDichVu<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getClientAuthToken();
  const res = await fetch(`${DICH_VU_API}${endpoint}`, {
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

export const dichVuService = {
  getList: (params?: DichVuListParams) => {
    const query = new URLSearchParams();
    if (params?.search?.trim()) query.set('search', params.search.trim());
    if (
      params?.maKhu !== undefined &&
      params.maKhu !== '' &&
      params.maKhu !== 'ALL'
    ) {
      query.set('maKhu', String(params.maKhu));
    }
    if (params?.nhomDichVu && params.nhomDichVu !== 'ALL') {
      query.set('nhomDichVu', params.nhomDichVu);
    }
    if (params?.cachTinh && params.cachTinh !== 'ALL') {
      query.set('cachTinh', params.cachTinh);
    }
    if (params?.trangThai && params.trangThai !== 'ALL') {
      query.set('trangThai', params.trangThai);
    }

    const qs = query.toString() ? `?${query.toString()}` : '';
    return requestDichVu<DichVuListResponse>(qs, { method: 'GET' });
  },

  getById: (maDV: number | string) =>
    requestDichVu<DichVuSingleResponse<DichVuItem>>(`/${maDV}`, {
      method: 'GET',
    }),

  create: (payload: DichVuPayload) =>
    requestDichVu<DichVuSingleResponse<DichVuItem>>('', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  update: (maDV: number | string, payload: DichVuPayload) =>
    requestDichVu<DichVuSingleResponse<DichVuItem>>(`/${maDV}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  updateTrangThai: (maDV: number | string, trangThai: TrangThaiDichVu) =>
    requestDichVu<DichVuSingleResponse<DichVuItem>>(`/${maDV}/trang-thai`, {
      method: 'PATCH',
      body: JSON.stringify({ TrangThai: trangThai }),
    }),

  delete: (maDV: number | string) =>
    requestDichVu<DichVuSingleResponse<null>>(`/${maDV}`, {
      method: 'DELETE',
    }),
};