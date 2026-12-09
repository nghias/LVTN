// client/src/services/phongTro.service.ts
import { ApiResponse } from '../types/auth.type';
import {
  ManualRoomStatus,
  PhongItem,
  PhongListParams,
  SafeDeleteConflictError,
  TienIchOptionItem,
} from '../types/phongTro.type';
import { clearClientAuthToken, getClientAuthToken } from './auth.service';

export { SafeDeleteConflictError };

const RAW_API_URL = (
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api'
)
  .replace(/\/auth\/?$/, '')
  .replace(/\/+$/, '');
const API_BASE_URL = RAW_API_URL.endsWith('/api')
  ? RAW_API_URL
  : `${RAW_API_URL}/api`;
const SERVER_ORIGIN = API_BASE_URL.replace(/\/api\/?$/, '');
const PHONG_API = `${API_BASE_URL}/phong-tro`;

export const DEFAULT_ROOM_FALLBACK_IMAGE =
  'https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?w=800&auto=format&fit=crop&q=80';

async function requestJson<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getClientAuthToken();
  const res = await fetch(`${PHONG_API}${endpoint}`, {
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

  if (res.status === 409 && data.code === 'REFERENTIAL_CONFLICT') {
    throw new SafeDeleteConflictError(
      data.message ||
        'Không thể xóa phòng vì đang có dữ liệu liên quan. Bạn có thể chuyển phòng sang trạng thái Bảo trì.',
      {
        code: data.code,
        suggestedTrangThai: data.suggestedTrangThai || 'BaoTri',
        linkedCounts: data.linkedCounts,
      }
    );
  }

  if (!res.ok || !data.success) {
    throw new Error(data.message || 'Thao tác thất bại!');
  }

  return data as T;
}

async function requestFormData<T>(
  endpoint: string,
  method: 'POST' | 'PUT',
  formData: FormData
): Promise<T> {
  const token = getClientAuthToken();
  const res = await fetch(`${PHONG_API}${endpoint}`, {
    method,
    credentials: 'include',
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    body: formData,
  });

  if (res.status === 401) {
    clearClientAuthToken();
  }

  const data = await res.json().catch(() => ({
    success: false,
    message: 'Phản hồi từ máy chủ không hợp lệ!',
  }));

  if (!res.ok || !data.success) {
    throw new Error(data.message || 'Tải dữ liệu lên thất bại!');
  }

  return data as T;
}

export function resolveRoomImageUrl(
  rawInput?: string | { DuongDan?: string | null } | null
): string {
  if (!rawInput) return DEFAULT_ROOM_FALLBACK_IMAGE;

  const rawPath =
    typeof rawInput === 'string'
      ? rawInput.trim()
      : rawInput.DuongDan
        ? String(rawInput.DuongDan).trim()
        : '';

  if (!rawPath) return DEFAULT_ROOM_FALLBACK_IMAGE;
  if (/^https?:\/\//i.test(rawPath)) return rawPath;

  const normalizedPath = rawPath.replace(/\\/g, '/').replace(/^\/+/, '');
  return `${SERVER_ORIGIN}/${normalizedPath}`;
}

export const PhongTroService = {
  getAllTienIch: () =>
    requestJson<ApiResponse<TienIchOptionItem[]>>('/tien-ich'),

  getList: (params?: PhongListParams) => {
    const query = new URLSearchParams();
    if (params?.maKhu) query.set('maKhu', String(params.maKhu));
    if (params?.trangThai) query.set('trangThai', params.trangThai);
    if (params?.keyword?.trim()) query.set('keyword', params.keyword.trim());
    const qs = query.toString() ? `?${query.toString()}` : '';
    return requestJson<ApiResponse<PhongItem[]>>(`/phong${qs}`);
  },

  getById: (maPhong: number) =>
    requestJson<ApiResponse<PhongItem>>(`/phong/${maPhong}`),

  create: (formData: FormData) =>
    requestFormData<ApiResponse<PhongItem>>('/phong', 'POST', formData),

  update: (maPhong: number, formData: FormData) =>
    requestFormData<ApiResponse<PhongItem>>(
      `/phong/${maPhong}`,
      'PUT',
      formData
    ),

  updateTrangThai: (maPhong: number, trangThai: ManualRoomStatus) =>
    requestJson<ApiResponse<PhongItem>>(`/phong/${maPhong}/trang-thai`, {
      method: 'PATCH',
      body: JSON.stringify({ TrangThai: trangThai }),
    }),

  delete: (maPhong: number) =>
    requestJson<ApiResponse<null>>(`/phong/${maPhong}`, {
      method: 'DELETE',
    }),
};