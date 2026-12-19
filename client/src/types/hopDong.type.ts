// client/src/types/hopDong.type.ts

export type TrangThaiHopDong =
  | "ChoHieuLuc"
  | "ConHieuLuc"
  | "HetHan"
  | "DaThanhLy"
  | "DaChuyenPhong"
  | "DaHuy";

export type LoaiLienKetHopDong =
  | "KhoiTao"
  | "GiaHan"
  | "DoiDaiDien"
  | "ChuyenPhong";

export type CoCheGiaDichVu = "CoDinhTheoHD" | "TheoBangGiaChung";

export type CachTinhDichVu = "TheoPhong" | "TheoNguoi" | "TheoSoLuong";

export type TrangThaiTamTru =
  | "ChuaDangKy"
  | "DangCho"
  | "DaDangKy"
  | "DaGiaHan"
  | "CanCapNhat"
  | "HetHan"
  | "CanXoaTamTru"
  | "DaChuyenTiep"
  | "DaHuyTamTru"
  | "DaKetThuc";

export type HinhThucTamTru = "TuLam" | "ChuTroLamGiup" | null;

export interface HopDongDeleteConflictDetails {
  soHopDongNoiTiep: number;
  soHoaDon: number;
  soDatPhong: number;
  soHoSoTamTruDaPhatSinh: number;
}

export interface ThanhVienHopDong {
  MaCTHDT: number;
  MaND: number;
  MaHDT?: number;
  TenTK?: string;
  HoTen: string;
  GioiTinh?: string | null;
  CCCD: string | null;
  NgayCap?: string | null;
  NoiCap?: string | null;
  NamSinh?: string | null;
  SDT: string;
  Email: string | null;
  DiaChi: string | null;
  NgheNghiep?: string | null;
  NgayVao: string;
  NgayDi: string | null;
  VaiTro: "DaiDien" | "ThanhVien";
  MaHSTT?: number | null;
  TamTru: TrangThaiTamTru;
  TrangThaiTamTru?: TrangThaiTamTru;
  HinhThucTamTru?: HinhThucTamTru;
  NgayBDTamTru?: string | null;
  NgayKTTamTru?: string | null;
  GhiChuTamTru?: string | null;
  SoDotTamTru?: number;
  SoLuongThe?: number;
}

export interface PhiDichVuItem {
  MaPDV: number;
  MaDV: number;
  MaKhu?: number | null;
  TenKhu?: string | null;
  TenPDV: string;
  TenDV: string;
  NhomDichVu?: string;
  Gia: number;
  DonGia?: number;
  DonGiaDanhMuc?: number;
  DonGiaApDung?: number;
  CoCheGia?: CoCheGiaDichVu;
  CachTinh?: CachTinhDichVu;
  DonViTinh?: string;
  SoLuong?: number;
  GhiChu?: string | null;
  MoTa?: string | null;
  TrangThaiDichVu?: "DangApDung" | "NgungApDung" | string;
}

export interface TienIchItem {
  MaTI: number;
  TenTI: string;
  MoTa?: string | null;
  TrangThai?: "DangSuDung" | "NgungSuDung" | string;
}

export interface GiaDienNuocHopDong {
  MaGia?: number;
  MaKhu?: number | null;
  TenKhu?: string | null;
  GiaDien: number;
  GiaNuoc: number;
  NgayApDung?: string;
  GhiChu?: string | null;
}

export interface HopDongItem {
  MaHDT: number;
  MaPhong: number;
  MaHDTCu: number | null;
  LoaiLienKet: LoaiLienKetHopDong;
  MaGiaLucKy?: number | null;
  GiaPhongThoaThuan: number;
  GiaPhong: number;
  GiaPhongHienTai?: number;
  SoNguoiToiDa?: number;
  NgayBD: string;
  NgayKT: string;
  NgayKy: string;
  NgayKetThucThucTe?: string | null;
  TienCoc: number;
  TienCocChuyenTiep?: number;
  SoTienHoanCoc?: number | null;
  SoTienKhauTruCoc?: number | null;
  LyDoKetThuc?: string | null;
  TrangThai: TrangThaiHopDong;
  TenPhong: string;
  DienTich: number;
  TrangThaiPhong: string;
  MaKhu: number;
  TenKhu: string;
  DiaChiKhu?: string;
  MaQuanLyKhu?: number;
  MaNDDaiDien?: number;
  TenDaiDien?: string;
  SDTDaiDien?: string;
  CCCDDaiDien?: string;
  SoThanhVien?: number;
  TongCongNo?: number;
}

export interface HopDongCuaToiItem extends HopDongItem {
  MaCTHDT: number;
  VaiTroCuaToi: "DaiDien" | "ThanhVien";
  TamTruCuaToi: TrangThaiTamTru;
  NgayVaoCuaToi: string;
  NgayDiCuaToi: string | null;
  MaQuanLy: number;
  TenQuanLy: string;
  SDTQuanLy?: string | null;
  DaGuiYeuCauHuy: boolean;
}

export interface ChiTietHopDongFull extends HopDongItem {
  NgayKyHopDongCu?: string | null;
  TenPhongHopDongCu?: string | null;
  HopDongKeTiep?: {
    MaHDT: number;
    LoaiLienKet: LoaiLienKetHopDong;
    TrangThai: TrangThaiHopDong;
    MaPhong: number;
  } | null;
  ThongTinThanhToan?: {
    TenNganHang: string;
    STK: string;
    ChuTaiKhoan: string;
  } | null;
  DiaChiKhuTro: string;
  MaChuTro: number;
  TenChuTro: string;
  GioiTinhChuTro?: string | null;
  CCCDChuTro: string | null;
  NgayCapChuTro?: string | null;
  NoiCapChuTro?: string | null;
  NamSinhChuTro: string | null;
  SDTChuTro: string;
  EmailChuTro: string | null;
  DiaChiChuTro: string | null;
  DanhSachThanhVien: ThanhVienHopDong[];
  SoThanhVienDangO?: number;
  ThanhVienCungPhong: ThanhVienHopDong[];
  DanhSachTienIch: TienIchItem[];
  DanhSachPhiDichVu: PhiDichVuItem[];
  GiaDienNuoc: GiaDienNuocHopDong;
  ChiSoBanGiao: {
    MaCS?: number;
    LoaiChiSo?: string;
    SoDienCu: number;
    SoDienMoi: number;
    SoNuocCu: number;
    SoNuocMoi: number;
    NgayGhi: string;
    GhiChu?: string | null;
  };
  HoaDonMoiNhat?: {
    MaHD: number;
    MaHDT?: number;
    SoNgayO?: number | null;
    TienPhong: number;
    TienDien: number;
    TienNuoc: number;
    TienPhuPhi: number;
    TienPhatSinh: number;
    TongTien: number;
    TienDaTra?: number;
    NgayTinh: string;
    GhiChu?: string | null;
    SoDienCu: number;
    SoDienMoi: number;
    SoNuocCu: number;
    SoNuocMoi: number;
    GiaDien: number;
    GiaNuoc: number;
  } | null;
  SoHoaDonChuaThanhToan?: number;
  DaGuiYeuCauHuy?: boolean;
  ThoiGianGuiYeuCauHuy?: string | null;
}

export interface PhongTaoHopDongOption {
  MaPhong: number;
  MaKhu: number;
  TenPhong: string;
  DienTich: number;
  Gia: number;
  SoNguoiToiDa: number;
  TrangThai: "Trong" | "DaDatCoc" | "DangThue" | "BaoTri" | string;
  TenKhu: string;
  DiaChi: string;
  ChiSoDienGanNhat: number;
  ChiSoNuocGanNhat: number;
}

export interface KhachThueOption {
  MaND: number;
  TenTK: string;
  HoTen: string;
  GioiTinh?: string | null;
  CCCD?: string | null;
  NgayCap?: string | null;
  NoiCap?: string | null;
  NamSinh?: string | null;
  SDT?: string | null;
  Email?: string | null;
  DiaChi?: string | null;
  NgheNghiep?: string | null;
  // Các trường phục vụ tách nhóm khách thuê
  CoHopDongHoacQuaHan?: number | boolean;
  MaHDTGanNhat?: number | null;
  TrangThaiHopDongGanNhat?: TrangThaiHopDong | string | null;
  TenPhongGanNhat?: string | null;
  DsMaHDTLienQuan?: string | null;
}

export interface HopDongCuOption {
  MaHDT: number;
  MaPhong: number;
  MaKhu: number;
  TenPhong: string;
  TenKhu: string;
  LoaiLienKet: LoaiLienKetHopDong;
  TienCoc: number;
  GiaPhongThoaThuan: number;
  NgayBD: string;
  NgayKT: string;
  TrangThai: TrangThaiHopDong;
}

export interface DuLieuTaoMoiHopDong {
  danhSachPhong: PhongTaoHopDongOption[];
  danhSachKhachThue: KhachThueOption[];
  danhSachPhiDichVu: PhiDichVuItem[];
  giaDienNuoc: GiaDienNuocHopDong;
  giaDienNuocTheoKhu: Record<number, GiaDienNuocHopDong>;
  danhSachHopDongCu: HopDongCuOption[];
}

export interface DichVuHopDongPayload {
  MaDV: number;
  SoLuong?: number;
  DonGiaApDung?: number;
  CoCheGia?: CoCheGiaDichVu;
  GhiChu?: string | null;
}

export interface ThanhVienPayload {
  MaCTHDT?: number;
  MaND: number;
  NgayVao?: string;
  NgayDi?: string | null;
  VaiTro: "DaiDien" | "ThanhVien";
}

export interface TaoHopDongPayload {
  MaPhong: number;
  MaHDTCu?: number | null;
  LoaiLienKet?: LoaiLienKetHopDong | null;
  GiaPhongThoaThuan?: number | null;
  MaGiaLucKy?: number | null;
  NgayBD: string;
  NgayKT: string;
  NgayKy: string;
  TienCoc: number;
  TienCocChuyenTiep?: number;
  TrangThai?: "ChoHieuLuc" | "ConHieuLuc";
  DanhSachThanhVien: ThanhVienPayload[];
  DanhSachDichVu?: DichVuHopDongPayload[];
  DanhSachMaPDV?: number[];
  ChiSoDienBanGiao?: number | null;
  ChiSoNuocBanGiao?: number | null;
  ChoPhepGhiDeChiSo?: boolean;
  MaDP?: number | null;
}

export interface SuaHopDongPayload {
  MaPhong: number;
  MaHDTCu?: number | null;
  GiaPhongThoaThuan?: number | null;
  NgayBD: string;
  NgayKT: string;
  NgayKy: string;
  TienCoc: number;
  TienCocChuyenTiep?: number;
  TrangThai?: "ChoHieuLuc" | "ConHieuLuc" | "HetHan" | "DaHuy";
  DanhSachThanhVien: ThanhVienPayload[];
  DanhSachDichVu?: DichVuHopDongPayload[];
  DanhSachMaPDV?: number[];
}

export interface ThemThanhVienPayload {
  MaND: number;
  NgayVao?: string | null;
}

export interface RoiPhongThanhVienPayload {
  NgayDi?: string | null;
  ThuHoiThe?: boolean;
  GhiChu?: string | null;
}

export interface ThanhLyHopDongPayload {
  NgayKetThucThucTe?: string | null;
  SoTienHoanCoc: number;
  SoTienKhauTruCoc: number;
  LyDoKetThuc?: string | null;
  ChiSoDienCuoi?: number | null;
  ChiSoNuocCuoi?: number | null;
  ChoPhepGhiDeChiSo?: boolean;
  BoQuaCanhBaoCongNo?: boolean;
}

export interface GiaHanHopDongPayload {
  NgayBD: string;
  NgayKT: string;
  NgayKy?: string | null;
  GiaPhongThoaThuan?: number | null;
  TienCoc?: number | null;
  TienCocChuyenTiep?: number | null;
  SoTienHoanCoc?: number;
  SoTienKhauTruCoc?: number;
  LyDoKetThuc?: string | null;
  DanhSachThanhVien?: ThanhVienPayload[] | null;
  DanhSachDichVu?: DichVuHopDongPayload[] | null;
}

export interface DoiDaiDienPayload {
  MaNDDaiDienMoi: number;
  DaiDienCuRoiDi?: boolean;
  NgayChuyenDoi?: string | null;
  NgayKT?: string | null;
  GiaPhongThoaThuan?: number | null;
  TienCoc?: number | null;
  TienCocChuyenTiep?: number | null;
  SoTienHoanCoc?: number;
  SoTienKhauTruCoc?: number;
  LyDoKetThuc?: string | null;
  DanhSachDichVu?: DichVuHopDongPayload[] | null;
}

export interface ChuyenPhongPayload {
  MaPhongMoi: number;
  NgayChuyenPhong?: string | null;
  NgayKT?: string | null;
  GiaPhongThoaThuan?: number | null;
  TienCoc?: number | null;
  TienCocChuyenTiep?: number | null;
  SoTienHoanCoc?: number;
  SoTienKhauTruCoc?: number;
  LyDoKetThuc?: string | null;
  DanhSachThanhVien?: ThanhVienPayload[] | null;
  DanhSachDichVu?: DichVuHopDongPayload[] | null;
  ChiSoDienCuoiPhongCu?: number | null;
  ChiSoNuocCuoiPhongCu?: number | null;
  ChiSoDienBanGiaoPhongMoi?: number | null;
  ChiSoNuocBanGiaoPhongMoi?: number | null;
  ChoPhepGhiDeChiSo?: boolean;
}

export interface YeuCauHuyHopDongPayload {
  lyDoHuy: string;
  ngayDuKienTraPhong: string;
  sdtLienHe?: string;
  ghiChuThem?: string;
}