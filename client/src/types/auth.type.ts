// client/src/types/auth.type.ts
export type RoleType = 'ChuTro' | 'QuanLy' | 'KhachThue';
export type AccountStatus = 'HoatDong' | 'BiKhoa' | 'NgungHoatDong';
export type GenderType = 'Nam' | 'Nữ' | 'Khác';

export interface UserProfile {
  MaND: number;
  MaTTCN?: number | null;
  TenTK: string;
  Quyen: RoleType;
  TrangThai?: AccountStatus;
  HoTen: string;
  GioiTinh?: GenderType | string;
  NamSinh?: string | null;
  CCCD?: string;
  NgayCap?: string | null;
  NoiCap?: string;
  SDT?: string;
  Email?: string;
  DiaChi?: string;
  NgheNghiep?: string;
}

export interface LoginPayload {
  TenTK: string;
  MatKhau: string;
}

export interface ApiResponse<T = unknown> {
  success: boolean;
  message: string;
  data?: T;
}