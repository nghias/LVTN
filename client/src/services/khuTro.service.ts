// client/src/services/khuTro.service.ts
import { ApiResponse } from '../types/auth.type';
import {
  ArchiveStatusFilter,
  DeleteModeResult,
  KhuTroCreatePayload,
  KhuTroItem,
  KhuTroUpdatePayload,
  QuanLyUserItem,
} from '../types/phongTro.type';
import { clearClientAuthToken, getClientAuthToken } from './auth.service';

const RAW_API_URL = (
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api'
)
  .replace(/\/auth\/?$/, '')
  .replace(/\/+$/, '');
const API_BASE_URL = RAW_API_URL.endsWith('/api')
  ? RAW_API_URL
  : `${RAW_API_URL}/api`;
const KHU_TRO_API = `${API_BASE_URL}/khu-tro`;

async function requestKhuTro<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getClientAuthToken();
  const res = await fetch(`${KHU_TRO_API}${endpoint}`, {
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

  const data = await res.json().catch(() => ({
    success: false,
    message: 'Phản hồi từ máy chủ không hợp lệ!',
  }));

  if (!res.ok || !data.success) {
    throw new Error(data.message || 'Thao tác thất bại!');
  }

  return data as T;
}

export const KhuTroService = {
  getList: (params?: { status?: ArchiveStatusFilter }) => {
    const query = new URLSearchParams();
    if (params?.status) query.set('status', params.status);
    const qs = query.toString() ? `?${query.toString()}` : '';
    return requestKhuTro<ApiResponse<KhuTroItem[]>>(qs);
  },

  getById: (maKhu: number) =>
    requestKhuTro<ApiResponse<KhuTroItem>>(`/${maKhu}`),

  getDanhSachQuanLy: () =>
    requestKhuTro<ApiResponse<QuanLyUserItem[]>>('/quan-ly-list'),

  create: (payload: KhuTroCreatePayload) =>
    requestKhuTro<ApiResponse<KhuTroItem>>('', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  update: (maKhu: number, payload: KhuTroUpdatePayload) =>
    requestKhuTro<ApiResponse<KhuTroItem>>(`/${maKhu}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  updateMatKhauCua: (maKhu: number, matKhau: string) =>
    requestKhuTro<ApiResponse<KhuTroItem>>(`/${maKhu}/mat-khau`, {
      method: 'PUT',
      body: JSON.stringify({ MatKhau: matKhau }),
    }),

  updateMaMoCua: (maKhu: number, maMoCua: string) =>
    requestKhuTro<ApiResponse<KhuTroItem>>(`/${maKhu}/ma-mo-cua`, {
      method: 'PUT',
      body: JSON.stringify({ MaMoCua: maMoCua }),
    }),

  delete: (maKhu: number) =>
    requestKhuTro<ApiResponse<DeleteModeResult>>(`/${maKhu}`, {
      method: 'DELETE',
    }),

  restore: (maKhu: number) =>
    requestKhuTro<ApiResponse<KhuTroItem>>(`/${maKhu}/restore`, {
      method: 'PATCH',
    }),
};