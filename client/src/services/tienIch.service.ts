// client/src/services/tienIch.service.ts
import { RoomStatus, TienIchStatus } from '../types/phongTro.type';
import { clearClientAuthToken, getClientAuthToken } from './auth.service';

export interface TienIchItem {
  MaTI: number;
  TenTI: string;
  MoTa: string;
  TrangThai: TienIchStatus;
  SoPhongSuDung: number;
  TongSoPhongApDung: number;
  SoPhongApDungTrongQuyen: number;
}

export interface TienIchDetailItem extends TienIchItem {
  PhongApDung: number[];
}

export interface KhuTroOption {
  MaKhu: number;
  TenKhu: string;
  DiaChi: string;
}

export interface PhongTienIchOption {
  MaPhong: number;
  MaKhu: number;
  TenPhong: string;
  Gia: number;
  SoNguoiToiDa: number;
  TrangThai: RoomStatus;
  TenKhu: string;
}

export interface TienIchPayload {
  TenTI: string;
  MoTa?: string;
  TrangThai?: TienIchStatus;
  PhongApDung: number[];
}

export interface TienIchApiResponse<T> {
  success: boolean;
  status?: number;
  code?: string;
  message?: string;
  suggestedTrangThai?: TienIchStatus;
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
const TIEN_ICH_API = `${API_BASE_URL}/tien-ich`;

async function requestTienIch<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<TienIchApiResponse<T>> {
  const token = getClientAuthToken();
  const res = await fetch(`${TIEN_ICH_API}${endpoint}`, {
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
  };
}

export const tienIchService = {
  getPhongOptions: () =>
    requestTienIch<{
      khuTroList: KhuTroOption[];
      phongList: PhongTienIchOption[];
    }>('/phong-ap-dung-options', { method: 'GET' }),

  getList: (params?: { search?: string; trangThai?: TienIchStatus | 'ALL' | '' }) => {
    const query = new URLSearchParams();
    if (params?.search?.trim()) query.set('search', params.search.trim());
    if (params?.trangThai && params.trangThai !== 'ALL') {
      query.set('trangThai', params.trangThai);
    }
    const qs = query.toString() ? `?${query.toString()}` : '';
    return requestTienIch<TienIchItem[]>(qs, { method: 'GET' });
  },

  getById: (maTI: number | string) =>
    requestTienIch<TienIchDetailItem>(`/${maTI}`, { method: 'GET' }),

  create: (payload: TienIchPayload) =>
    requestTienIch<{ MaTI: number }>('', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  update: (maTI: number | string, payload: TienIchPayload) =>
    requestTienIch<null>(`/${maTI}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  updateTrangThai: (maTI: number | string, trangThai: TienIchStatus) =>
    requestTienIch<TienIchItem>(`/${maTI}/trang-thai`, {
      method: 'PATCH',
      body: JSON.stringify({ TrangThai: trangThai }),
    }),

  delete: (maTI: number | string) =>
    requestTienIch<null>(`/${maTI}`, { method: 'DELETE' }),
};