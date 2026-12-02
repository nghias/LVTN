// client/src/services/dichVu.service.ts
export interface DichVuItem {
  MaDV: number;
  TenDV: string;
  DonGia: number | string;
  DonViTinh: string;
  MoTa: string;
  SoHopDongApDung?: number;
  TongHopDongLichSu?: number;
}

export interface DichVuPayload {
  TenDV: string;
  DonGia: number;
  DonViTinh: string;
  MoTa: string;
}

const RAW_API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';
const API_ROOT = RAW_API.replace(/\/auth\/?$/, '').replace(/\/+$/, '');
const DICH_VU_API = API_ROOT.endsWith('/api')
  ? `${API_ROOT}/dich-vu`
  : `${API_ROOT}/api/dich-vu`;

export const dichVuService = {
  getList: async (search: string = '') => {
    const query = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
    const res = await fetch(`${DICH_VU_API}${query}`, {
      method: 'GET',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      cache: 'no-store',
    });
    return res.json();
  },

  getById: async (maDV: number | string) => {
    const res = await fetch(`${DICH_VU_API}/${maDV}`, {
      method: 'GET',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      cache: 'no-store',
    });
    return res.json();
  },

  create: async (payload: DichVuPayload) => {
    const res = await fetch(DICH_VU_API, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return res.json();
  },

  update: async (maDV: number | string, payload: DichVuPayload) => {
    const res = await fetch(`${DICH_VU_API}/${maDV}`, {
      method: 'PUT',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return res.json();
  },

  delete: async (maDV: number | string) => {
    const res = await fetch(`${DICH_VU_API}/${maDV}`, {
      method: 'DELETE',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
    });
    return res.json();
  },
};