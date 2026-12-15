// client/src/services/tamTru.service.ts
import {
  HinhThucTamTru,
  LoaiLienKetHopDong,
  TrangThaiHopDong,
  TrangThaiTamTru,
} from "../types/hopDong.type";
import { clearClientAuthToken, getClientAuthToken } from "./auth.service";

export type { HinhThucTamTru, TrangThaiTamTru };

const RAW_API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api";
const API_BASE = RAW_API.replace(/\/auth\/?$/, "").replace(/\/+$/, "");
const TAM_TRU_API = API_BASE.endsWith("/api")
  ? `${API_BASE}/tam-tru`
  : `${API_BASE}/api/tam-tru`;

export type TrangThaiHienThiTamTru = TrangThaiTamTru | "SapHetHan";

export interface LichSuHoSoTamTruItem {
  MaHSTT: number;
  MaCTHDT: number;
  TrangThai: TrangThaiTamTru;
  HinhThuc: HinhThucTamTru;
  NgayBD: string | null;
  NgayKT: string | null;
  GhiChu: string | null;
  DangMo: boolean;
}

export interface ThanhVienTamTruCT01 {
  MaCTHDT: number;
  MaHDT: number;
  MaND: number;
  VaiTro: "DaiDien" | "ThanhVien" | string;
  NgayVao: string | null;
  NgayDi: string | null;
  HoTen: string;
  GioiTinh?: string | null;
  NamSinh?: string | null;
  CCCD?: string | null;
  SDT?: string | null;
  Email?: string | null;
  DiaChiThuongTru?: string | null;
  NgheNghiep?: string | null;
}

export interface TamTruItem {
  MaCTHDT: number;
  MaHSTT?: number | null;
  MaHDT: number;
  MaND: number;
  VaiTro: "DaiDien" | "ThanhVien" | string;
  TamTru: TrangThaiTamTru;
  TrangThaiTamTru?: TrangThaiTamTru;
  HinhThucTamTru: HinhThucTamTru;
  HinhThuc?: HinhThucTamTru;
  NgayVao: string | null;
  NgayDi: string | null;
  NgayBDTamTru: string | null;
  NgayKTTamTru: string | null;
  GhiChuTamTru?: string | null;
  SoDotTamTru?: number;
  MaPhong: number;
  MaHDTCu?: number | null;
  MaHDTKeTiep?: number | null;
  LoaiLienKet?: LoaiLienKetHopDong;
  CoTamTruKyTruoc?: boolean;
  DaDoiDaiDien?: boolean;
  TenPhong: string;
  TrangThaiPhong?: string;
  NgayKyHopDong?: string | null;
  NgayBDHopDong: string;
  NgayKTHopDong: string;
  NgayKetThucThucTe?: string | null;
  TrangThaiHopDong: TrangThaiHopDong | string;
  MaKhu: number;
  TenKhu: string;
  DiaChiKhu: string;
  HoTen?: string;
  CCCD?: string;
  NgayCap?: string | null;
  NoiCap?: string | null;
  NamSinh?: string | null;
  GioiTinh?: string | null;
  SDT?: string;
  Email?: string | null;
  DiaChiThuongTru?: string;
  NgheNghiep?: string | null;
  TenQuanLy?: string;
  SDTQuanLy?: string;
  DaChuyenTiep: boolean;
  DaKetThuc?: boolean;
  CanHuyTamTru: boolean;
  CanXoaTamTru?: boolean;
  DaHuyTamTru: boolean;
  DaHetHanTamTru: boolean;
  SapHetHanTamTru: boolean;
  CanGiaHanTamTru: boolean;
  CanCapNhatChuHo: boolean;
  HopDongDangHieuLuc: boolean;
  SoNgayConLai: number | null;
  TrangThaiHienThi: TrangThaiHienThiTamTru;
}

export interface ThongTinChuTroTamTru {
  MaND: number;
  HoTen: string;
  CCCD: string;
  SDT: string;
}

export interface TamTruThongKe {
  tong: number;
  canHuy: number;
  canCapNhat: number;
  dangCho: number;
  chuaDangKy: number;
  daDangKy: number;
  sapHetHan: number;
  hetHan: number;
  daChuyenTiep: number;
  daHuy: number;
  daKetThuc: number;
}

async function requestJson<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...((options.headers as Record<string, string>) || {}),
  };

  const token = getClientAuthToken();
  if (token && !headers["Authorization"]) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const res = await fetch(`${TAM_TRU_API}${endpoint}`, {
    ...options,
    credentials: "include",
    headers,
    cache: "no-store",
  });

  if (res.status === 401) {
    clearClientAuthToken();
  }

  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.success === false) {
    throw new Error(json.message || "Thao tác thất bại!");
  }
  return json;
}

export const tamTruService = {
  // 1. Người thuê xem trạng thái tạm trú của bản thân
  getCuaToi: () =>
    requestJson<{
      success: boolean;
      data: {
        danhSach: TamTruItem[];
        thongTinChuTro: ThongTinChuTroTamTru | null;
      };
    }>("/cua-toi"),

  // 2. Xem toàn bộ lịch sử nhiều đợt HoSoTamTru & thành viên cùng phòng (cho Tờ khai CT01)
  getLichSuHoSo: (maCTHDT: number) =>
    requestJson<{
      success: boolean;
      data: {
        thongTinCuTru: TamTruItem;
        lichSu: LichSuHoSoTamTruItem[];
        thanhVienCungPhong?: ThanhVienTamTruCT01[];
      };
    }>(`/lich-su/${maCTHDT}`),

  // 3. Người thuê chọn hình thức làm tạm trú / gia hạn / cập nhật CT01
  chonHinhThuc: (
    maHDTOrPayload:
      | number
      | {
          maCTHDT?: number;
          maHDT?: number;
          hinhThuc: "TuLam" | "ChuTroLamGiup";
          ghiChu?: string;
        },
    hinhThucLegacy?: "TuLam" | "ChuTroLamGiup",
    options?: { maCTHDT?: number; ghiChu?: string }
  ) => {
    const body =
      typeof maHDTOrPayload === "object"
        ? maHDTOrPayload
        : {
            maHDT: maHDTOrPayload,
            maCTHDT: options?.maCTHDT,
            hinhThuc: hinhThucLegacy,
            ghiChu: options?.ghiChu,
          };

    return requestJson<{ success: boolean; message: string }>(
      "/chon-hinh-thuc",
      {
        method: "POST",
        body: JSON.stringify(body),
      }
    );
  },

  // 4. Chủ trọ / Quản lý lấy danh sách & thống kê tạm trú
  getDanhSachQuanLy: (params?: {
    maKhu?: string;
    trangThai?: string;
    keyword?: string;
  }) => {
    const query = new URLSearchParams();
    if (params?.maKhu) query.set("maKhu", params.maKhu);
    if (params?.trangThai) query.set("trangThai", params.trangThai);
    if (params?.keyword) query.set("keyword", params.keyword);
    const qs = query.toString() ? `?${query.toString()}` : "";

    return requestJson<{
      success: boolean;
      data: {
        danhSach: TamTruItem[];
        khuTroList: Array<{
          MaKhu: number;
          TenKhu: string;
          DiaChi: string;
          TrangThai?: "HoatDong" | "NgungHoatDong";
        }>;
        thongKe: TamTruThongKe;
      };
    }>(`/danh-sach${qs}`);
  },

  // 5. Chủ trọ / Quản lý xác nhận hoàn tất đăng ký / gia hạn / cập nhật CT01
  // ngayKTTamTru linh động (<= 24 tháng); nếu bỏ trống Backend mặc định +2 năm (CT01)
  xacNhanDaTamTru: (payload: {
    maCTHDT?: number;
    maHDT?: number;
    maND?: number;
    ngayBDTamTru: string;
    ngayKTTamTru?: string;
    hinhThuc?: "TuLam" | "ChuTroLamGiup";
    ghiChu?: string;
  }) =>
    requestJson<{
      success: boolean;
      message: string;
      data?: {
        updated: boolean;
        trangThaiDaLuu: TrangThaiTamTru | null;
        maHSTT: number | null;
      };
    }>("/xac-nhan", {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  // 6. Chủ trọ / Quản lý xác nhận đã xóa tạm trú (-> DaHuyTamTru)
  xacNhanDaHuy: (
    maHDTOrPayload:
      | number
      | {
          maCTHDT?: number;
          maHDT?: number;
          maND?: number;
          ghiChu?: string;
        },
    maNDLegacy?: number,
    options?: { maCTHDT?: number; ghiChu?: string }
  ) => {
    const body =
      typeof maHDTOrPayload === "object"
        ? maHDTOrPayload
        : {
            maHDT: maHDTOrPayload,
            maND: maNDLegacy,
            maCTHDT: options?.maCTHDT,
            ghiChu: options?.ghiChu,
          };

    return requestJson<{ success: boolean; message: string }>("/huy", {
      method: "PATCH",
      body: JSON.stringify(body),
    });
  },
  delete: (maHSTT: number | string) =>
    requestJson<null>(`/${maHSTT}`, { method: 'DELETE' }),
};