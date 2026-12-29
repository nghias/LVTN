// client/src/services/khuTro.service.ts
import { ApiResponse } from '../types/auth.type';
import {
  GateControlAction,
  GateMode,
  GateStatusItem,
  KhuTroCreatePayload,
  KhuTroItem,
  KhuTroStatus,
  KhuTroUpdatePayload,
  QuanLyUserItem,
  SafeDeleteConflictError,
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
const KHU_TRO_API = `${API_BASE_URL}/khu-tro`;
const THE_RA_VAO_API = `${API_BASE_URL}/the-ra-vao`;

async function requestJson<T>(
  url: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getClientAuthToken();
  const res = await fetch(url, {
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
        'Không thể xóa cơ sở vì đang có dữ liệu liên quan. Bạn có thể chuyển cơ sở sang trạng thái Ngừng hoạt động.',
      {
        code: data.code,
        suggestedTrangThai: data.suggestedTrangThai || 'NgungHoatDong',
        linkedCounts: data.linkedCounts,
      }
    );
  }

  if (!res.ok || !data.success) {
    throw new Error(data.message || 'Thao tác thất bại!');
  }

  return data as T;
}

function requestKhuTro<T>(endpoint: string, options: RequestInit = {}) {
  return requestJson<T>(`${KHU_TRO_API}${endpoint}`, options);
}

export const KhuTroService = {
  getList: (params?: { trangThai?: KhuTroStatus | 'ALL' | '' }) => {
    const query = new URLSearchParams();
    if (params?.trangThai && params.trangThai !== 'ALL') {
      query.set('trangThai', params.trangThai);
    }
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

  updateGioDongMoCua: (
    maKhu: number,
    payload: {
      GioKhoaCua: string | null;
      GioMoKhoaCua: string | null;
      BatGioiNghiem: boolean;
    }
  ) =>
    requestKhuTro<ApiResponse<KhuTroItem>>(`/${maKhu}/gio-dong-mo-cua`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  updateTrangThai: (maKhu: number, trangThai: KhuTroStatus) =>
    requestKhuTro<ApiResponse<KhuTroItem>>(`/${maKhu}/trang-thai`, {
      method: 'PATCH',
      body: JSON.stringify({ TrangThai: trangThai }),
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
    requestKhuTro<ApiResponse<null>>(`/${maKhu}`, {
      method: 'DELETE',
    }),

  // Lấy trạng thái cổng thực tế từ ESP32 (online/offline, cửa đóng/mở, khóa cứng, giới nghiêm)
  getTrangThaiCong: (maKhu?: number) => {
    const qs = maKhu ? `?maKhu=${maKhu}` : '';
    return requestJson<ApiResponse<GateStatusItem[]>>(
      `${THE_RA_VAO_API}/cong/trang-thai${qs}`
    );
  },

  // Gửi lệnh điều khiển cổng từ Quản lý / Chủ trọ (OPEN | CLOSE | LOCK | UNLOCK | OPEN_HOLD)
  dieuKhienCong: (
    maKhu: number,
    payload: { action: GateControlAction; lyDo?: string }
  ) =>
    requestJson<{
      success: boolean;
      maKhu: number;
      tenKhu: string;
      action: GateControlAction;
      trangThaiCong: GateMode;
      message: string;
    }>(`${THE_RA_VAO_API}/cong/${maKhu}/dieu-khien`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};