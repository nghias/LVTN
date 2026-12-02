// client/src/services/dienNuoc.service.ts
export interface ChiSoDienNuocItem {
  MaCS: number;
  MaPhong: number;
  SoDienCu: number;
  SoDienMoi: number;
  SoNuocCu: number;
  SoNuocMoi: number;
  NgayGhi: string;
  TenPhong: string;
  MaKhu: number;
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
  GiaDien: number | string;
  GiaNuoc: number | string;
  NgayApDung: string;
}

export interface KhuTroOption {
  MaKhu: number;
  TenKhu: string;
}

export interface PhongDienNuocOption {
  MaPhong: number;
  MaKhu: number;
  TenPhong: string;
  TrangThai: string;
  TenKhu: string;
  SoDienGoiY?: number;
  SoNuocGoiY?: number;
  NgayGhiGanNhat?: string | null;
  DaGhiThangNay?: boolean;
  ChiSoThangNay?: {
    MaCS: number;
    SoDienCu: number;
    SoDienMoi: number;
    SoNuocCu: number;
    SoNuocMoi: number;
    NgayGhi: string;
  } | null;
}

export interface ChiSoPayload {
  MaPhong: number;
  SoDienCu?: number;
  SoDienMoi: number;
  SoNuocCu?: number;
  SoNuocMoi: number;
  NgayGhi: string;
}

export interface BulkChiSoItemPayload {
  MaPhong: number;
  SoDienMoi: number;
  SoNuocMoi: number;
}

export interface GiaDienNuocPayload {
  GiaDien: number;
  GiaNuoc: number;
  NgayApDung: string;
}

export interface DienNuocListResponse {
  success: boolean;
  message?: string;
  data: ChiSoDienNuocItem[];
  giaHienTai?: GiaDienNuocItem;
  khuTroList?: KhuTroOption[];
  phongList?: PhongDienNuocOption[];
}

const RAW_ENV_URL =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';
const API_ROOT = RAW_ENV_URL.replace(/\/auth\/?$/, '').replace(/\/+$/, '');
const DIEN_NUOC_API = API_ROOT.endsWith('/api')
  ? `${API_ROOT}/dien-nuoc`
  : `${API_ROOT}/api/dien-nuoc`;

function buildHeaders(): HeadersInit {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (typeof window !== 'undefined') {
    const token =
      localStorage.getItem('accessToken') ||
      localStorage.getItem('token') ||
      localStorage.getItem('jwt');
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
  }
  return headers;
}

async function parseJsonSafe(res: Response) {
  return res.json().catch(() => ({
    success: false,
    message: 'Phản hồi từ máy chủ không hợp lệ.',
  }));
}

export const dienNuocService = {
  // 1. Lấy danh sách Khu trọ, Phòng (kèm chỉ số cũ khóa cứng & trạng thái ghi theo tháng)
  getOptions: async (thangNam: string = '') => {
    const qs = thangNam ? `?thangNam=${encodeURIComponent(thangNam)}` : '';
    const res = await fetch(`${DIEN_NUOC_API}/options${qs}`, {
      method: 'GET',
      credentials: 'include',
      headers: buildHeaders(),
      cache: 'no-store',
    });
    return parseJsonSafe(res);
  },

  // 2. Lấy danh sách & lọc chỉ số điện nước (Chủ trọ / Quản lý)
  getList: async (params?: {
    maKhu?: string | number;
    maPhong?: string | number;
    thangNam?: string;
    search?: string;
  }): Promise<DienNuocListResponse> => {
    const query = new URLSearchParams();
    if (params?.maKhu) query.set('maKhu', String(params.maKhu));
    if (params?.maPhong) query.set('maPhong', String(params.maPhong));
    if (params?.thangNam) query.set('thangNam', params.thangNam);
    if (params?.search?.trim()) query.set('search', params.search.trim());

    const qs = query.toString() ? `?${query.toString()}` : '';
    const res = await fetch(`${DIEN_NUOC_API}${qs}`, {
      method: 'GET',
      credentials: 'include',
      headers: buildHeaders(),
      cache: 'no-store',
    });
    return parseJsonSafe(res);
  },

  // 3. Lấy chi tiết 1 bản ghi chỉ số
  getById: async (maCS: number | string) => {
    const res = await fetch(`${DIEN_NUOC_API}/chi-so/${maCS}`, {
      method: 'GET',
      credentials: 'include',
      headers: buildHeaders(),
      cache: 'no-store',
    });
    return parseJsonSafe(res);
  },

  // 4. Thêm chỉ số điện nước cho 1 phòng
  createChiSo: async (payload: ChiSoPayload) => {
    const res = await fetch(`${DIEN_NUOC_API}/chi-so`, {
      method: 'POST',
      credentials: 'include',
      headers: buildHeaders(),
      body: JSON.stringify(payload),
    });
    return parseJsonSafe(res);
  },

  // 5. Thêm chỉ số điện nước hàng loạt cho nhiều phòng
  createBulkChiSo: async (payload: {
    NgayGhi: string;
    DanhSachChiSo: BulkChiSoItemPayload[];
  }) => {
    const res = await fetch(`${DIEN_NUOC_API}/chi-so/hang-loat`, {
      method: 'POST',
      credentials: 'include',
      headers: buildHeaders(),
      body: JSON.stringify(payload),
    });
    return parseJsonSafe(res);
  },

  // 6. Sửa chỉ số điện nước
  updateChiSo: async (
    maCS: number | string,
    payload: { SoDienMoi: number; SoNuocMoi: number; NgayGhi: string }
  ) => {
    const res = await fetch(`${DIEN_NUOC_API}/chi-so/${maCS}`, {
      method: 'PUT',
      credentials: 'include',
      headers: buildHeaders(),
      body: JSON.stringify(payload),
    });
    return parseJsonSafe(res);
  },

  // 7. Xóa chỉ số điện nước
  deleteChiSo: async (maCS: number | string) => {
    const res = await fetch(`${DIEN_NUOC_API}/chi-so/${maCS}`, {
      method: 'DELETE',
      credentials: 'include',
      headers: buildHeaders(),
    });
    return parseJsonSafe(res);
  },

  // 8. Lấy đơn giá hiện hành và lịch sử giá điện nước
  getGiaList: async () => {
    const res = await fetch(`${DIEN_NUOC_API}/gia`, {
      method: 'GET',
      credentials: 'include',
      headers: buildHeaders(),
      cache: 'no-store',
    });
    return parseJsonSafe(res);
  },

  // 9. Cập nhật (thêm mốc mới) đơn giá điện nước
  createGia: async (payload: GiaDienNuocPayload) => {
    const res = await fetch(`${DIEN_NUOC_API}/gia`, {
      method: 'POST',
      credentials: 'include',
      headers: buildHeaders(),
      body: JSON.stringify(payload),
    });
    return parseJsonSafe(res);
  },

  // 10. Sửa mốc đơn giá điện nước
  updateGia: async (maGia: number | string, payload: GiaDienNuocPayload) => {
    const res = await fetch(`${DIEN_NUOC_API}/gia/${maGia}`, {
      method: 'PUT',
      credentials: 'include',
      headers: buildHeaders(),
      body: JSON.stringify(payload),
    });
    return parseJsonSafe(res);
  },

  // 11. Xóa mốc đơn giá điện nước
  deleteGia: async (maGia: number | string) => {
    const res = await fetch(`${DIEN_NUOC_API}/gia/${maGia}`, {
      method: 'DELETE',
      credentials: 'include',
      headers: buildHeaders(),
    });
    return parseJsonSafe(res);
  },

  // 12. Lấy danh sách chỉ số điện nước dành riêng cho Người thuê (KhachThue)
  getMyList: async (params?: {
    maPhong?: string | number;
    thangNam?: string;
    search?: string;
  }): Promise<DienNuocListResponse> => {
    const query = new URLSearchParams();
    if (params?.maPhong) query.set('maPhong', String(params.maPhong));
    if (params?.thangNam) query.set('thangNam', params.thangNam);
    if (params?.search?.trim()) query.set('search', params.search.trim());

    const qs = query.toString() ? `?${query.toString()}` : '';
    const res = await fetch(`${DIEN_NUOC_API}/nguoi-thue${qs}`, {
      method: 'GET',
      credentials: 'include',
      headers: buildHeaders(),
      cache: 'no-store',
    });
    return parseJsonSafe(res);
  },
};