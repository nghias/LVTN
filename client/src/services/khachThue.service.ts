// client/src/services/khachThue.service.ts
import { AccountStatus, GenderType } from '@/types/auth.type';
import { clearClientAuthToken, getClientAuthToken } from './auth.service';

const getApiBaseUrl = () => {
  const raw = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';
  const trimmed = raw.replace(/\/auth\/?$/, '').replace(/\/+$/, '');
  return trimmed.endsWith('/api') ? trimmed : `${trimmed}/api`;
};

const API_URL = getApiBaseUrl();

export type KhachThueAccountStatus = AccountStatus;
export type KhachThueStatusFilter = KhachThueAccountStatus | 'all';

export interface KhachThueItem {
  MaND: number;
  TenTK: string;
  Quyen: string;
  TrangThai: KhachThueAccountStatus;
  TokenVersion?: number;
  MaTTCN?: number | null;
  HoTen: string;
  GioiTinh?: GenderType | string | null;
  NamSinh?: number | string | null;
  CCCD?: string | null;
  NgayCap?: string | null;
  NoiCap?: string | null;
  SDT: string;
  Email?: string | null;
  DiaChi?: string | null;
  NgheNghiep?: string | null;
  // Thông tin phòng đang ở (Khách thuê)
  MaPhong?: number | null;
  TenPhong?: string | null;
  MaKhu?: number | null;
  TenKhu?: string | null;
  MaHDT?: number | null;
  TrangThaiHD?: string | null;
  MaCTHDT?: number | null;
  VaiTro?: string | number | null;
  MaHSTT?: number | null;
  TamTru?: string | null;
  TrangThaiTamTru?: string | null;
  NgayVao?: string | null;
  NgayDi?: string | null;
  // Thông tin cơ sở phụ trách (Nhân sự Quản lý)
  SoKhuPhuTrach?: number;
  DanhSachKhu?: string | null;
}

// Không còn trường TenTK trong payload vì Backend tự sinh khi tạo và khóa bất biến khi sửa
export interface KhachThuePayload {
  HoTen: string;
  GioiTinh?: GenderType | string;
  NamSinh?: number | string | null;
  CCCD?: string;
  NgayCap?: string | null;
  NoiCap?: string;
  SDT: string;
  Email?: string;
  DiaChi?: string;
  NgheNghiep?: string;
  MatKhau?: string;
  Quyen?: 'KhachThue' | 'QuanLy' | string;
  TrangThai?: KhachThueAccountStatus;
}

export interface CreateKhachThueResponse {
  success: boolean;
  message: string;
  data?: {
    MaND: number;
    TenTK: string;
    Quyen?: string;
    TrangThai?: KhachThueAccountStatus;
  };
}

export interface UpdateTrangThaiResponse {
  success: boolean;
  message: string;
  data?: {
    TrangThai: KhachThueAccountStatus;
  };
}

export interface DeleteKhachThueResponse {
  success: boolean;
  message: string;
}

export interface SafeDeleteConflictPayload {
  linkedItems: string[];
  counts: Record<string, number>;
  suggestedStatuses: KhachThueAccountStatus[];
}

// Lỗi chuyên biệt cho HTTP 409 Conflict khi Safe Delete phát hiện dữ liệu liên quan
export class SafeDeleteConflictError extends Error {
  status: number;
  linkedItems: string[];
  counts: Record<string, number>;
  suggestedStatuses: KhachThueAccountStatus[];

  constructor(message: string, payload?: Partial<SafeDeleteConflictPayload>) {
    super(message);
    this.name = 'SafeDeleteConflictError';
    this.status = 409;
    this.linkedItems = Array.isArray(payload?.linkedItems)
      ? payload.linkedItems
      : [];
    this.counts = payload?.counts || {};
    this.suggestedStatuses = Array.isArray(payload?.suggestedStatuses)
      ? payload.suggestedStatuses
      : ['BiKhoa', 'NgungHoatDong'];
  }
}

const getAuthHeaders = (): HeadersInit => {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  const token = getClientAuthToken();
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
};

async function handleApiResponse(
  res: Response,
  defaultErrorMessage: string
) {
  if (res.status === 401) {
    clearClientAuthToken();
  }

  const data = await res.json().catch(() => ({}));

  if (res.status === 409) {
    throw new SafeDeleteConflictError(
      data.message ||
        'Không thể xóa tài khoản vì đang liên kết với dữ liệu nghiệp vụ. Vui lòng chuyển trạng thái sang Bị khóa hoặc Ngừng hoạt động.',
      data.data
    );
  }

  if (!res.ok || data.success === false) {
    throw new Error(data.message || defaultErrorMessage);
  }

  return data;
}

export const KhachThueService = {
  // 1. Danh sách Khách thuê (lọc theo cơ sở, tình trạng phòng, trạng thái tài khoản, từ khóa)
  getList: async (params?: {
    maKhu?: string | number;
    trangThaiPhong?: string;
    trangThai?: KhachThueStatusFilter;
    keyword?: string;
  }): Promise<KhachThueItem[]> => {
    const query = new URLSearchParams();
    if (params?.maKhu) query.set('maKhu', String(params.maKhu));
    if (params?.trangThaiPhong) {
      query.set('trangThaiPhong', params.trangThaiPhong);
    }
    if (params?.trangThai && params.trangThai !== 'all') {
      query.set('trangThai', params.trangThai);
    }
    if (params?.keyword) query.set('keyword', params.keyword);

    const qs = query.toString();
    const url = `${API_URL}/khach-thue/danh-sach${qs ? `?${qs}` : ''}`;

    const res = await fetch(url, {
      method: 'GET',
      headers: getAuthHeaders(),
      credentials: 'include',
      cache: 'no-store',
    });
    const data = await handleApiResponse(
      res,
      'Không thể tải danh sách khách thuê'
    );
    return Array.isArray(data.data)
      ? data.data
      : Array.isArray(data)
      ? data
      : [];
  },

  // 1b. Danh sách Nhân sự Quản lý (chỉ Chủ trọ được phép gọi)
  getNhanSuList: async (params?: {
    trangThai?: KhachThueStatusFilter;
    keyword?: string;
  }): Promise<KhachThueItem[]> => {
    const query = new URLSearchParams();
    if (params?.trangThai && params.trangThai !== 'all') {
      query.set('trangThai', params.trangThai);
    }
    if (params?.keyword) query.set('keyword', params.keyword);

    const qs = query.toString();
    const url = `${API_URL}/khach-thue/nhan-su${qs ? `?${qs}` : ''}`;

    const res = await fetch(url, {
      method: 'GET',
      headers: getAuthHeaders(),
      credentials: 'include',
      cache: 'no-store',
    });
    const data = await handleApiResponse(
      res,
      'Không thể tải danh sách nhân sự quản lý'
    );
    return Array.isArray(data.data)
      ? data.data
      : Array.isArray(data)
      ? data
      : [];
  },

  // 2. Chi tiết 1 tài khoản (Khách thuê hoặc Nhân sự)
  getDetail: async (maND: number | string): Promise<KhachThueItem> => {
    const res = await fetch(`${API_URL}/khach-thue/${maND}`, {
      method: 'GET',
      headers: getAuthHeaders(),
      credentials: 'include',
      cache: 'no-store',
    });
    const data = await handleApiResponse(
      res,
      'Không thể tải thông tin tài khoản'
    );
    return data.data || data;
  },

  // 3. Tạo tài khoản mới (Khách thuê hoặc Nhân sự Quản lý)
  create: async (
    payload: KhachThuePayload
  ): Promise<CreateKhachThueResponse> => {
    const res = await fetch(`${API_URL}/khach-thue`, {
      method: 'POST',
      headers: getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    return handleApiResponse(res, 'Tạo tài khoản thất bại');
  },

  // 4. Cập nhật thông tin hồ sơ
  update: async (maND: number | string, payload: KhachThuePayload) => {
    const res = await fetch(`${API_URL}/khach-thue/${maND}`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    return handleApiResponse(res, 'Cập nhật hồ sơ thất bại');
  },

  // 4b. Đổi trạng thái tài khoản (HoatDong / BiKhoa / NgungHoatDong)
  updateTrangThai: async (
    maND: number | string,
    trangThai: KhachThueAccountStatus
  ): Promise<UpdateTrangThaiResponse> => {
    const res = await fetch(`${API_URL}/khach-thue/${maND}/trang-thai`, {
      method: 'PATCH',
      headers: getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify({ TrangThai: trangThai }),
    });
    return handleApiResponse(res, 'Cập nhật trạng thái tài khoản thất bại');
  },

  // 5. Cấp lại mật khẩu (tự thu hồi phiên cũ trên Backend)
  resetPassword: async (maND: number | string, matKhauMoi: string) => {
    const res = await fetch(`${API_URL}/khach-thue/${maND}/cap-lai-mat-khau`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify({ MatKhauMoi: matKhauMoi, matKhauMoi }),
    });
    return handleApiResponse(res, 'Cấp lại mật khẩu thất bại');
  },

  // 6. Xóa an toàn (ném SafeDeleteConflictError nếu Backend trả 409 Conflict)
  delete: async (maND: number | string): Promise<DeleteKhachThueResponse> => {
    const res = await fetch(`${API_URL}/khach-thue/${maND}`, {
      method: 'DELETE',
      headers: getAuthHeaders(),
      credentials: 'include',
    });
    return handleApiResponse(res, 'Xóa tài khoản thất bại');
  },
};

export const khachThueService = KhachThueService;
export default KhachThueService;