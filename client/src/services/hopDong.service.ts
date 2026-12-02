// client/src/services/hopDong.service.ts
import { ChiTietHopDongFull, HopDongItem } from '../types/hopDong.type';

const RAW_API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';
const API_BASE = RAW_API.replace(/\/auth\/?$/, '').replace(/\/+$/, '');
const HOP_DONG_API = API_BASE.endsWith('/api')
  ? `${API_BASE}/hop-dong`
  : `${API_BASE}/api/hop-dong`;

function getHeaders(isJson = false): HeadersInit {
  const headers: Record<string, string> = {};
  if (isJson) {
    headers['Content-Type'] = 'application/json';
  }
  if (typeof window !== 'undefined') {
    const token =
      localStorage.getItem('token') ||
      localStorage.getItem('accessToken') ||
      localStorage.getItem('jwt');
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
  }
  return headers;
}

async function handleResponse(res: Response, defaultErrorMsg: string) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.thanhCong === false || data.success === false) {
    throw new Error(data.thongBao || data.message || defaultErrorMsg);
  }
  return data;
}

export const hopDongService = {
  layDanhSach: async (params?: {
    tuKhoa?: string;
    trangThai?: string;
    maKhu?: string;
    maPhong?: string;
  }): Promise<HopDongItem[]> => {
    const query = new URLSearchParams();
    if (params?.tuKhoa) query.set('tuKhoa', params.tuKhoa);
    if (params?.trangThai) query.set('trangThai', params.trangThai);
    if (params?.maKhu) query.set('maKhu', params.maKhu);
    if (params?.maPhong) query.set('maPhong', params.maPhong);

    const qs = query.toString() ? `?${query.toString()}` : '';
    const endpoint = params?.tuKhoa ? 'tim-kiem' : 'danh-sach';
    const res = await fetch(`${HOP_DONG_API}/${endpoint}${qs}`, {
      method: 'GET',
      headers: getHeaders(),
      credentials: 'include',
      cache: 'no-store',
    });

    const data = await handleResponse(res, 'Lỗi khi tải danh sách hợp đồng');
    return data.duLieu;
  },

  layDuLieuTaoMoi: async () => {
    const res = await fetch(`${HOP_DONG_API}/du-lieu-tao-moi`, {
      method: 'GET',
      headers: getHeaders(),
      credentials: 'include',
      cache: 'no-store',
    });

    const data = await handleResponse(res, 'Không thể tải dữ liệu khởi tạo hợp đồng');
    return data.duLieu;
  },

  xemChiTiet: async (maHDT: number): Promise<ChiTietHopDongFull> => {
    const res = await fetch(`${HOP_DONG_API}/chi-tiet/${maHDT}`, {
      method: 'GET',
      headers: getHeaders(),
      credentials: 'include',
      cache: 'no-store',
    });

    const data = await handleResponse(res, 'Không thể tải chi tiết hợp đồng');
    return data.duLieu;
  },

  taoHopDong: async (payload: any) => {
    const res = await fetch(`${HOP_DONG_API}/tao-moi`, {
      method: 'POST',
      headers: getHeaders(true),
      credentials: 'include',
      body: JSON.stringify(payload),
    });

    return handleResponse(res, 'Lỗi khi tạo hợp đồng mới');
  },

  suaHopDong: async (maHDT: number, payload: any) => {
    const res = await fetch(`${HOP_DONG_API}/cap-nhat/${maHDT}`, {
      method: 'PUT',
      headers: getHeaders(true),
      credentials: 'include',
      body: JSON.stringify(payload),
    });

    return handleResponse(res, 'Lỗi khi cập nhật hợp đồng');
  },

  xoaHopDong: async (maHDT: number) => {
    const res = await fetch(`${HOP_DONG_API}/xoa/${maHDT}`, {
      method: 'DELETE',
      headers: getHeaders(),
      credentials: 'include',
    });

    return handleResponse(res, 'Không thể xóa hợp đồng này');
  },
};