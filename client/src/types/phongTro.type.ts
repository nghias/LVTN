// client/src/types/phongTro.type.ts
export type KhuTroStatus = 'HoatDong' | 'NgungHoatDong';
export type RoomStatus = 'Trong' | 'DaDatCoc' | 'DangThue' | 'BaoTri';
export type ManualRoomStatus = 'Trong' | 'BaoTri';
export type TienIchStatus = 'DangSuDung' | 'NgungSuDung';
export type CachTinhDichVu = 'TheoPhong' | 'TheoNguoi' | 'TheoSoLuong';
export type TrangThaiDichVu = 'DangApDung' | 'NgungApDung';
export type PhamViApDung = 'ToanHeThong' | 'RiengCoSo';

export type GateMode = 'NORMAL' | 'LOCKED' | 'OPEN_HOLD';
export type GateControlAction =
  | 'OPEN'
  | 'CLOSE'
  | 'LOCK'
  | 'UNLOCK'
  | 'OPEN_HOLD';
export type DoorLiveState =
  | 'CLOSED'
  | 'OPEN'
  | 'OPEN_HOLD'
  | 'OPENING'
  | 'CLOSING'
  | 'UNKNOWN';

export interface SafeDeleteConflictDetails {
  code?: 'REFERENTIAL_CONFLICT' | 'LAST_GLOBAL_PRICE' | string;
  suggestedTrangThai?: string;
  linkedCounts?: Record<string, number>;
}

// Lỗi chuyên biệt cho HTTP 409 Conflict khi Safe Delete phát hiện dữ liệu liên quan
export class SafeDeleteConflictError extends Error {
  status: number;
  code: string;
  suggestedTrangThai?: string;
  linkedCounts: Record<string, number>;

  constructor(message: string, details?: SafeDeleteConflictDetails) {
    super(message);
    this.name = 'SafeDeleteConflictError';
    this.status = 409;
    this.code = details?.code || 'REFERENTIAL_CONFLICT';
    this.suggestedTrangThai = details?.suggestedTrangThai;
    this.linkedCounts = details?.linkedCounts || {};
  }
}

export interface GateStatusItem {
  MaKhu: number;
  TenKhu: string;
  TrangThai: KhuTroStatus;
  TrangThaiCong: GateMode;
  GioKhoaCua: string | null;
  GioMoKhoaCua: string | null;
  BatGioiNghiem: boolean;
  DangTrongGioGioiNghiem: boolean;
  ThietBiOnline: boolean;
  TrangThaiCuaThucTe: DoorLiveState;
  LanDongBoCuoi: string | null;
}

export interface KhuTroItem {
  MaKhu: number;
  MaND: number;
  TenKhu: string;
  MoTa: string;
  DiaChi: string;
  TrangThai: KhuTroStatus;
  GioKhoaCua?: string | null;
  GioMoKhoaCua?: string | null;
  BatGioiNghiem?: boolean;
  TrangThaiCong?: GateMode;
  DangTrongGioGioiNghiem?: boolean;
  DaCoMatKhau: boolean;
  DaGanTheNFC: boolean;
  TenQuanLy: string;
  SDTQuanLy: string | null;
  TongSoPhong: number;
  SoPhongTrong: number;
  SoPhongDaDatCoc: number;
}

export interface KhuTroCreatePayload {
  MaND: number;
  TenKhu: string;
  DiaChi: string;
  MoTa?: string;
  MatKhau?: string;
  MaMoCua?: string;
  GioKhoaCua?: string | null;
  GioMoKhoaCua?: string | null;
  BatGioiNghiem?: boolean;
  TrangThai?: KhuTroStatus;
}

export interface KhuTroUpdatePayload {
  MaND?: number;
  TenKhu: string;
  DiaChi: string;
  MoTa?: string;
  GioKhoaCua?: string | null;
  GioMoKhoaCua?: string | null;
  BatGioiNghiem?: boolean;
  TrangThai?: KhuTroStatus;
}

export interface TienIchOptionItem {
  MaTI: number;
  TenTI: string;
  MoTa: string;
  TrangThai: TienIchStatus;
}

export interface AnhPhongItem {
  MaAnh: number;
  MaPhong: number;
  DuongDan: string;
  AnhChinh: 0 | 1;
}

export interface PhongItem {
  MaPhong: number;
  MaKhu: number;
  TenPhong: string;
  DienTich: number;
  Gia: number;
  SoNguoiToiDa: number;
  TrangThai: RoomStatus;
  TenKhu: string;
  DiaChi: string;
  TrangThaiKhu?: KhuTroStatus;
  MaQuanLyKhu: number;
  AnhDaiDien: string | null;
  DanhSachAnh: AnhPhongItem[];
  TienIch: TienIchOptionItem[];
}

export interface PhongListParams {
  maKhu?: number;
  trangThai?: RoomStatus | '';
  keyword?: string;
}

export interface QuanLyUserItem {
  MaND: number;
  HoTen: string;
  SDT: string;
  Email: string;
}