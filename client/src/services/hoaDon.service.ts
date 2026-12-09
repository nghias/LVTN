// client/src/services/hoaDon.service.ts
import { clearClientAuthToken, getClientAuthToken } from './auth.service';

const RAW_ENV_URL =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';
const API_ROOT = RAW_ENV_URL.replace(/\/auth\/?$/, '').replace(/\/$/, '');
const HOA_DON_API_URL = API_ROOT.endsWith('/api')
  ? `${API_ROOT}/hoa-don`
  : `${API_ROOT}/api/hoa-don`;

export interface KhuTroOption {
  MaKhu: number;
  TenKhu: string;
}

export interface PhongOption {
  MaPhong: number;
  TenPhong: string;
  MaKhu: number;
}

export interface DichVuTrongHoaDon {
  MaCTHD?: number;
  MaDV: number | null;
  TenDV: string;
  DonGia: number;
  DonGiaApDung?: number;
  DonViTinh: string;
  SoLuong: number;
  ThanhTien: number;
}

export interface PhatSinhItem {
  MaPS?: number;
  MaHD?: number;
  TenPS: string;
  Gia: number | string;
  GhiChu?: string | null;
}

export interface HoaDonItem {
  MaHD: number;
  MaCS: number | null;
  MaHDT?: number;
  MaPhong: number;
  TenPhong: string;
  MaKhu: number;
  TenKhu: string;
  MaGia: number;
  SoNgayO?: number;
  TienPhong: number;
  TienDien: number;
  TienNuoc: number;
  TienPhuPhi: number;
  TienPhatSinh: number;
  TongTien: number;
  TienDaTra: number;
  ConNo: number;
  NgayTinh: string;
  GhiChu?: string | null;
  NgayGhi?: string | null;
  SoDienCu: number;
  SoDienMoi: number;
  SoNuocCu: number;
  SoNuocMoi: number;
  TrangThaiThanhToan: 'ChuaThanhToan' | 'MotPhan' | 'DaThanhToan';
  SoKhoanPhatSinh?: number;
}

export interface HoaDonChiTiet extends HoaDonItem {
  DiaChiKhu?: string;
  DienTieuThu: number;
  NuocTieuThu: number;
  NgayGhiChiSo?: string | null;
  GiaDien: number;
  GiaNuoc: number;
  DanhSachDichVu: DichVuTrongHoaDon[];
  DanhSachPhatSinh: PhatSinhItem[];
}

export interface PhongTinhHoaDonPreview {
  MaPhong: number;
  TenPhong: string;
  MaKhu: number;
  TenKhu: string;
  TrangThaiPhong: string;
  MaHDT: number | null;
  TrangThaiHopDong?: string;
  NgayBDHopDong?: string | null;
  NgayKTHopDong?: string | null;
  MaCS: number | null;
  NgayGhiChiSo: string | null;
  SoDienCu: number;
  SoDienMoi: number;
  DienTieuThu: number;
  SoNuocCu: number;
  SoNuocMoi: number;
  NuocTieuThu: number;
  MaGia: number;
  GiaDien: number;
  GiaNuoc: number;
  SoNgayO?: number;
  TienPhong: number;
  TienDien: number;
  TienNuoc: number;
  TienPhuPhi: number;
  DanhSachDichVu: DichVuTrongHoaDon[];
  TongTienTamTinh: number;
  TrangThaiTao: 'DU_DIEU_KIEN' | 'DA_TAO' | 'CHUA_CO_CHI_SO' | 'CHI_SO_LOI';
  LyDoKhongTheTao: string;
  MaHDDaTao: number | null;
}

export interface ApiResponse<T = any> {
  success: boolean;
  status?: number;
  code?: string;
  message?: string;
  data?: T;
}

const buildQueryString = (params?: Record<string, any>): string => {
  if (!params) return '';
  const searchParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && String(value).trim() !== '') {
      searchParams.append(key, String(value));
    }
  });
  const query = searchParams.toString();
  return query ? `?${query}` : '';
};

const requestHoaDon = async <T = any>(
  endpoint: string,
  options: RequestInit = {}
): Promise<ApiResponse<T>> => {
  try {
    const token = getClientAuthToken();
    const res = await fetch(`${HOA_DON_API_URL}${endpoint}`, {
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

    const json = await res.json().catch(() => null);
    if (!json) {
      return {
        success: false,
        status: res.status,
        message: 'Phản hồi từ máy chủ không hợp lệ.',
      };
    }

    return {
      success: Boolean(res.ok && json.success !== false),
      status: res.status,
      code: json.code,
      message: json.message,
      data: json.data,
    };
  } catch {
    return {
      success: false,
      message: 'Không thể kết nối đến hệ thống, vui lòng thử lại sau!',
    };
  }
};

export const hoaDonService = {
  // 1. Lấy danh sách hóa đơn
  getAll: async (params?: {
    maKhu?: number | string;
    maPhong?: number | string;
    thangNam?: string;
    trangThaiTT?: string;
    search?: string;
  }) => {
    const query = buildQueryString(params);
    return requestHoaDon<{
      hoaDonList: HoaDonItem[];
      khuTroList: KhuTroOption[];
      phongList: PhongOption[];
    }>(query, { method: 'GET' });
  },

  // 2. Lấy dữ liệu tự động tính toán trước khi tạo hóa đơn tháng
  getDuLieuTaoThang: async (params: { thangNam: string; maKhu?: number }) => {
    const query = buildQueryString(params);
    return requestHoaDon<{
      thangNam: string;
      giaApDung: any;
      khuTroList: KhuTroOption[];
      danhSachPhong: PhongTinhHoaDonPreview[];
    }>(`/du-lieu-tao${query}`, { method: 'GET' });
  },

  // 3. Tạo hóa đơn tháng (1 phòng hoặc nhiều phòng)
  createMonthlyInvoices: async (payload: {
    thangNam: string;
    ngayTinh: string;
    danhSachPhongTao: Array<{
      MaPhong: number;
      SoNgayO?: number;
      GhiChu?: string | null;
      PhatSinhList: Array<{ TenPS: string; Gia: number; GhiChu?: string }>;
    }>;
  }) => {
    return requestHoaDon<{ createdIds: number[] }>('/tao-hoa-don', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  // 4. Xem chi tiết hóa đơn
  getById: async (maHD: number) => {
    return requestHoaDon<HoaDonChiTiet>(`/${maHD}`, { method: 'GET' });
  },

  // 5. Sửa hóa đơn (sửa chỉ số điện nước, số ngày ở, ghi chú, dịch vụ chụp & phí phát sinh)
  update: async (
    maHD: number,
    payload: {
      SoDienMoi: number;
      SoNuocMoi: number;
      SoNgayO?: number;
      NgayTinh: string;
      GhiChu?: string | null;
      DanhSachDichVu?: Array<{
        MaDV?: number | null;
        TenDV: string;
        DonViTinh?: string;
        DonGiaApDung?: number;
        DonGia?: number;
        SoLuong: number;
      }>;
      PhatSinhList: Array<{ TenPS: string; Gia: number; GhiChu?: string }>;
    }
  ) => {
    return requestHoaDon(`/${maHD}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  // 6. Xóa an toàn hóa đơn (trả 409 Conflict nếu đã có thanh toán)
  delete: async (maHD: number) => {
    return requestHoaDon(`/${maHD}`, {
      method: 'DELETE',
    });
  },

  // 7. Xóa an toàn 1 khoản phí phát sinh
  deletePhatSinh: async (maPS: number) => {
    return requestHoaDon(`/phat-sinh/${maPS}`, {
      method: 'DELETE',
    });
  },
};