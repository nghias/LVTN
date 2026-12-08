// client/src/services/khachThue.service.ts
const getApiBaseUrl = () => {
  const raw = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';
  const trimmed = raw.replace(/\/auth\/?$/, '').replace(/\/+$/, '');
  return trimmed.endsWith('/api') ? trimmed : `${trimmed}/api`;
};

const API_URL = getApiBaseUrl();

export type KhachThueListStatus = 'active' | 'archived' | 'all';
export type KhachThueAccountStatus = 'HoatDong' | 'BiKhoa' | 'NgungHoatDong';

export interface KhachThueItem {
  MaND: number;
  TenTK: string;
  Quyen: string;
  TrangThai?: KhachThueAccountStatus | string;
  TokenVersion?: number;
  CreatedAt?: string | null;
  UpdatedAt?: string | null;
  DeletedAt?: string | null;
  MaTTCN?: number | null;
  HoTen: string;
  GioiTinh?: string | null;
  NamSinh?: number | string | null;
  CCCD?: string | null;
  NgayCap?: string | null;
  NoiCap?: string | null;
  SDT: string;
  Email?: string | null;
  DiaChi?: string | null;
  NgheNghiep?: string | null;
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
}

// Không còn trường TenTK trong payload vì Backend tự sinh khi tạo và khóa bất biến khi sửa
export interface KhachThuePayload {
  HoTen: string;
  GioiTinh?: string;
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
  };
}

export interface DeleteKhachThueResponse {
  success: boolean;
  message: string;
  data?: {
    mode: 'soft' | 'hard';
    MaND: number;
    linkedDetails?: Record<string, boolean>;
  };
}

export interface RestoreKhachThueResponse {
  success: boolean;
  message: string;
  data?: {
    MaND: number;
  };
}

const getAuthHeaders = (): HeadersInit => {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (typeof window !== 'undefined') {
    const token =
      localStorage.getItem('accessToken') ||
      localStorage.getItem('token') ||
      sessionStorage.getItem('accessToken') ||
      sessionStorage.getItem('token');
    if (token && token !== 'undefined' && token !== 'null') {
      headers['Authorization'] = `Bearer ${token}`;
    }
  }
  return headers;
};

export const KhachThueService = {
  getList: async (params?: {
    maKhu?: string | number;
    trangThaiPhong?: string;
    keyword?: string;
    status?: KhachThueListStatus;
  }): Promise<KhachThueItem[]> => {
    const query = new URLSearchParams();
    if (params?.maKhu) query.set('maKhu', String(params.maKhu));
    if (params?.trangThaiPhong) {
      query.set('trangThaiPhong', params.trangThaiPhong);
    }
    if (params?.keyword) query.set('keyword', params.keyword);
    if (params?.status) query.set('status', params.status);

    const qs = query.toString();
    const url = `${API_URL}/khach-thue/danh-sach${qs ? `?${qs}` : ''}`;

    const res = await fetch(url, {
      method: 'GET',
      headers: getAuthHeaders(),
      credentials: 'include',
      cache: 'no-store',
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.message || 'Không thể tải danh sách khách thuê');
    }
    return Array.isArray(data.data)
      ? data.data
      : Array.isArray(data)
      ? data
      : [];
  },

  getDetail: async (maND: number | string): Promise<KhachThueItem> => {
    const res = await fetch(`${API_URL}/khach-thue/${maND}`, {
      method: 'GET',
      headers: getAuthHeaders(),
      credentials: 'include',
      cache: 'no-store',
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.message || 'Không thể tải thông tin khách thuê');
    }
    return data.data || data;
  },

  create: async (
    payload: KhachThuePayload
  ): Promise<CreateKhachThueResponse> => {
    const res = await fetch(`${API_URL}/khach-thue`, {
      method: 'POST',
      headers: getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.message || 'Tạo tài khoản khách thuê thất bại');
    }
    return data;
  },

  update: async (maND: number | string, payload: KhachThuePayload) => {
    const res = await fetch(`${API_URL}/khach-thue/${maND}`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.message || 'Cập nhật hồ sơ khách thuê thất bại');
    }
    return data;
  },

  resetPassword: async (maND: number | string, matKhauMoi: string) => {
    const res = await fetch(`${API_URL}/khach-thue/${maND}/cap-lai-mat-khau`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify({ MatKhauMoi: matKhauMoi, matKhauMoi }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.message || 'Cấp lại mật khẩu thất bại');
    }
    return data;
  },

  delete: async (maND: number | string): Promise<DeleteKhachThueResponse> => {
    const res = await fetch(`${API_URL}/khach-thue/${maND}`, {
      method: 'DELETE',
      headers: getAuthHeaders(),
      credentials: 'include',
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.message || 'Xóa khách thuê thất bại');
    }
    return data;
  },

  restore: async (
    maND: number | string
  ): Promise<RestoreKhachThueResponse> => {
    const res = await fetch(`${API_URL}/khach-thue/${maND}/restore`, {
      method: 'PATCH',
      headers: getAuthHeaders(),
      credentials: 'include',
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.message || 'Khôi phục tài khoản khách thuê thất bại');
    }
    return data;
  },
};

export const khachThueService = KhachThueService;
export default KhachThueService;