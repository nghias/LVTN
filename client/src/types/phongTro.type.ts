// client/src/types/phongTro.type.ts
export type ArchiveStatusFilter = 'active' | 'archived' | 'all';

export type KhuTroStatus = 'HoatDong' | 'NgungHoatDong';
export type RoomStatus = 'Trong' | 'DaDatCoc' | 'DangThue' | 'BaoTri';
export type TienIchStatus = 'DangSuDung' | 'NgungSuDung';
export type CachTinhDichVu = 'TheoPhong' | 'TheoNguoi' | 'TheoSoLuong';
export type TrangThaiDichVu = 'DangApDung' | 'NgungApDung';
export type PhamViApDung = 'ToanHeThong' | 'RiengCoSo';

export interface DeleteModeResult {
  mode: 'soft' | 'hard';
  MaKhu?: number;
  MaPhong?: number;
  MaTI?: number;
  MaDV?: number;
  MaGia?: number;
}

export interface KhuTroItem {
  MaKhu: number;
  MaND: number;
  TenKhu: string;
  MoTa: string;
  DiaChi: string;
  TrangThai: KhuTroStatus;
  CreatedAt: string;
  UpdatedAt: string;
  DeletedAt: string | null;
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
  TrangThai?: KhuTroStatus;
}

export interface KhuTroUpdatePayload {
  MaND?: number;
  TenKhu: string;
  DiaChi: string;
  MoTa?: string;
  TrangThai?: KhuTroStatus;
}

export interface TienIchOptionItem {
  MaTI: number;
  TenTI: string;
  MoTa: string;
  TrangThai: TienIchStatus;
  DeletedAt: string | null;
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
  CreatedAt: string;
  UpdatedAt: string;
  DeletedAt: string | null;
  TenKhu: string;
  DiaChi: string;
  MaQuanLyKhu: number;
  KhuDaLuuTru: boolean;
  AnhDaiDien: string | null;
  DanhSachAnh: AnhPhongItem[];
  TienIch: TienIchOptionItem[];
}

export interface PhongListParams {
  maKhu?: number;
  trangThai?: RoomStatus | '';
  keyword?: string;
  status?: ArchiveStatusFilter;
}

export interface QuanLyUserItem {
  MaND: number;
  HoTen: string;
  SDT: string;
  Email: string;
}