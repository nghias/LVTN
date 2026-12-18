// client/src/types/datPhong.type.ts
export type TrangThaiDatPhong =
  | 'ChoThanhToan'
  | 'DaDatCoc'
  | 'DaHoanCoc_ChotThue'
  | 'DaHoanCoc_KhongThue'
  | 'QuaHanMatCoc'
  | 'TrungLapCanHoan'
  | 'DaHuy';

export type PhuongThucHoanCoc = 'TienMat' | 'ChuyenKhoan';
export type KetQuaHoanCoc = 'ChotThue' | 'KhongThue' | 'TrungLap' | 'MatCoc';

export type LoaiGiaoDichDatCoc = 'ThuCoc' | 'HoanCoc';
export type PhuongThucGiaoDichDatCoc = 'PayOS' | 'ChuyenKhoan' | 'TienMat';
export type TrangThaiGiaoDichDatCoc = 'ChoXacNhan' | 'ThanhCong' | 'TuChoi';

export interface GiaoDichDatCocItem {
  MaGD: number;
  MaDP: number;
  LoaiGiaoDich: LoaiGiaoDichDatCoc;
  PhuongThuc: PhuongThucGiaoDichDatCoc;
  SoTien: number;
  OrderCode?: number | null;
  ThoiGianGiaoDich: string;
  TrangThai: TrangThaiGiaoDichDatCoc;
  GhiChu?: string | null;
  NguoiXuLy?: number | null;
  TenNguoiXuLy?: string | null;
}

export interface DatPhongItem {
  MaDP: number;
  MaTraCuu: string;
  TokenTraCuu?: string;
  MaPhong: number;
  MaHDT?: number | null;
  HoTenKhach: string;
  SDT: string;
  Email: string;
  NgayHenXem: string;
  GhiChu?: string | null;
  SoTienCoc: number;
  SoTienThucThu?: number;
  TrangThaiThuCoc?: TrangThaiGiaoDichDatCoc | null;
  OrderCode?: number | null;
  ThoiGianTao: string;
  ThoiGianHetHanQR?: string | null;
  ThoiGianThanhToan?: string | null;
  ThoiGianHetHanGiu?: string | null;
  TrangThai: TrangThaiDatPhong;
  PhuongThucHoan?: PhuongThucHoanCoc | null;
  SoTienHoan: number;
  ThoiGianHoanCoc?: string | null;
  GhiChuHoanCoc?: string | null;
  NguoiXuLy?: number | null;
  MaKhu: number;
  TenPhong: string;
  DienTich: number;
  GiaPhong: number;
  TrangThaiPhong: string;
  TenKhu: string;
  DiaChiKhu: string;
  MaQuanLyKhu?: number | null;
  TenQuanLy?: string | null;
  SDTQuanLy?: string | null;
  EmailQuanLy?: string | null;
  TenNguoiXuLy?: string | null;
  AnhDaiDienPhong?: string | null;
  CoTheXoa?: boolean;
  LichSuGiaoDich?: GiaoDichDatCocItem[];
  ThongTinNganHangNhan?: {
    TenNganHang: string;
    STK: string;
    ChuTaiKhoan: string;
  } | null;
}

export interface PhongDatCocInfo {
  MaPhong: number;
  MaKhu: number;
  TenPhong: string;
  DienTich: number;
  Gia: number;
  TrangThai: string;
  TrangThaiGoc?: string;
  CoTheDatCoc?: boolean;
  DangDuocGiuCoc?: boolean;
  DangChoLapHopDong?: boolean;
  TyLeCoc?: number;
  SoTienCocQuyDinh?: number;
  TenKhu: string;
  DiaChi: string;
  TenQuanLy?: string;
  SDTQuanLy?: string;
}

export interface TaoYeuCauDatCocPayload {
  MaPhong: number;
  HoTenKhach: string;
  SDT: string;
  Email: string;
  NgayHenXem: string;
  SoTienCoc: number;
  GhiChu?: string;
}

export interface PayOSBookingQrResponse {
  maDP: number;
  maTraCuu: string;
  tokenTraCuu: string;
  orderCode: number;
  soTienCoc: number;
  tyLeCoc?: number;
  giaPhong?: number;
  thoiGianHetHanQR: string;
  phong: {
    MaPhong: number;
    TenPhong: string;
    TenKhu: string;
    DiaChi: string;
    Gia?: number;
  };
  payos: {
    checkoutUrl: string;
    qrCode: string;
    accountNumber: string;
    accountName: string;
    bin: string;
    amount: number;
    description: string;
    expiredAt: number;
  };
}

export interface KiemTraPayOSResponse {
  paid: boolean;
  trangThai: TrangThaiDatPhong;
  payosStatus?: string;
  secondsRemaining?: number;
  maTraCuu: string;
  tokenTraCuu?: string;
  thoiGianThanhToan?: string | null;
  thoiGianHetHanGiu?: string | null;
  thoiGianHetHanQR?: string | null;
  emailSent?: boolean;
  expectedAmount?: number;
  paidAmount?: number;
  remainingAmount?: number;
  overpaidAmount?: number;
  amountStatus?: 'UNPAID' | 'UNDERPAID' | 'EXACT' | 'OVERPAID';
  isWrongAmount?: boolean;
  warningMessage?: string | null;
}

export interface ThongKeDatPhong {
  tongDon: number;
  choThanhToan: number;
  daDatCoc: number;
  trungLapCanHoan: number;
  daHoanCoc: number;
  quaHanMatCoc: number;
  daHuy: number;
}

export interface KhuTroBrief {
  MaKhu: number;
  MaND: number;
  TenKhu: string;
  DiaChi: string;
}