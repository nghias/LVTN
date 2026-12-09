// client/src/services/hopDong.service.ts
import {
  ChiTietHopDongFull,
  ChuyenPhongPayload,
  DoiDaiDienPayload,
  DuLieuTaoMoiHopDong,
  GiaHanHopDongPayload,
  HopDongCuaToiItem,
  HopDongDeleteConflictDetails,
  HopDongItem,
  RoiPhongThanhVienPayload,
  SuaHopDongPayload,
  TaoHopDongPayload,
  ThanhLyHopDongPayload,
  ThemThanhVienPayload,
  TrangThaiHopDong,
  YeuCauHuyHopDongPayload,
} from "../types/hopDong.type";
import { clearClientAuthToken, getClientAuthToken } from "./auth.service";

const RAW_API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api";
const API_BASE = RAW_API.replace(/\/auth\/?$/, "").replace(/\/+$/, "");
const HOP_DONG_API = API_BASE.endsWith("/api")
  ? `${API_BASE}/hop-dong`
  : `${API_BASE}/api/hop-dong`;

export class HopDongApiError extends Error {
  status?: number;
  code?: "REFERENTIAL_CONFLICT" | "UNPAID_DEBT_WARNING" | string;
  suggestedTrangThai?: TrangThaiHopDong | null;
  details?: HopDongDeleteConflictDetails | null;
  data?: any;

  constructor(
    message: string,
    options?: {
      status?: number;
      code?: string;
      suggestedTrangThai?: TrangThaiHopDong | null;
      details?: HopDongDeleteConflictDetails | null;
      data?: any;
    }
  ) {
    super(message);
    this.name = "HopDongApiError";
    this.status = options?.status;
    this.code = options?.code;
    this.suggestedTrangThai = options?.suggestedTrangThai ?? null;
    this.details = options?.details ?? null;
    this.data = options?.data ?? null;
    Object.setPrototypeOf(this, HopDongApiError.prototype);
  }
}

export interface HopDongApiResponse<T = any> {
  thanhCong: boolean;
  thongBao?: string;
  duLieu?: T;
  userRole?: string;
  code?: string;
  suggestedTrangThai?: TrangThaiHopDong | null;
  details?: HopDongDeleteConflictDetails | null;
}

function getHeaders(isJson = false): HeadersInit {
  const headers: Record<string, string> = {};
  if (isJson) {
    headers["Content-Type"] = "application/json";
  }
  const token = getClientAuthToken();
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  return headers;
}

async function handleResponse<T = any>(
  res: Response,
  defaultErrorMsg: string
): Promise<HopDongApiResponse<T>> {
  if (res.status === 401) {
    clearClientAuthToken();
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.thanhCong === false || data.success === false) {
    throw new HopDongApiError(
      data.thongBao || data.message || defaultErrorMsg,
      {
        status: res.status,
        code: data.code,
        suggestedTrangThai: data.suggestedTrangThai ?? null,
        details: data.details ?? null,
        data: data.duLieu ?? data.data ?? null,
      }
    );
  }
  return data;
}

export const hopDongService = {
  // === NHÓM API QUẢN LÝ (CHỦ TRỌ / QUẢN LÝ) ===
  layDanhSach: async (params?: {
    tuKhoa?: string;
    trangThai?: string;
    maKhu?: string;
    maPhong?: string;
    loaiLienKet?: string;
  }): Promise<HopDongItem[]> => {
    const query = new URLSearchParams();
    if (params?.tuKhoa) query.set("tuKhoa", params.tuKhoa);
    if (params?.trangThai) query.set("trangThai", params.trangThai);
    if (params?.maKhu) query.set("maKhu", params.maKhu);
    if (params?.maPhong) query.set("maPhong", params.maPhong);
    if (params?.loaiLienKet) query.set("loaiLienKet", params.loaiLienKet);

    const qs = query.toString() ? `?${query.toString()}` : "";
    const endpoint = params?.tuKhoa ? "tim-kiem" : "danh-sach";
    const res = await fetch(`${HOP_DONG_API}/${endpoint}${qs}`, {
      method: "GET",
      headers: getHeaders(),
      credentials: "include",
      cache: "no-store",
    });

    const data = await handleResponse<HopDongItem[]>(
      res,
      "Lỗi khi tải danh sách hợp đồng"
    );
    return data.duLieu || [];
  },

  layDuLieuTaoMoi: async (): Promise<DuLieuTaoMoiHopDong> => {
    const res = await fetch(`${HOP_DONG_API}/du-lieu-tao-moi`, {
      method: "GET",
      headers: getHeaders(),
      credentials: "include",
      cache: "no-store",
    });

    const data = await handleResponse<DuLieuTaoMoiHopDong>(
      res,
      "Không thể tải dữ liệu khởi tạo hợp đồng"
    );
    return data.duLieu as DuLieuTaoMoiHopDong;
  },

  xemChiTiet: async (maHDT: number): Promise<ChiTietHopDongFull> => {
    const res = await fetch(`${HOP_DONG_API}/chi-tiet/${maHDT}`, {
      method: "GET",
      headers: getHeaders(),
      credentials: "include",
      cache: "no-store",
    });

    const data = await handleResponse<ChiTietHopDongFull>(
      res,
      "Không thể tải chi tiết hợp đồng"
    );
    return data.duLieu as ChiTietHopDongFull;
  },

  taoHopDong: async (payload: TaoHopDongPayload) => {
    const res = await fetch(`${HOP_DONG_API}/tao-moi`, {
      method: "POST",
      headers: getHeaders(true),
      credentials: "include",
      body: JSON.stringify(payload),
    });

    return handleResponse<{
      MaHDT: number;
      danhSachMaHDT: number[];
      TrangThai: TrangThaiHopDong;
    }>(res, "Lỗi khi tạo hợp đồng mới");
  },

  suaHopDong: async (maHDT: number, payload: SuaHopDongPayload) => {
    const res = await fetch(`${HOP_DONG_API}/cap-nhat/${maHDT}`, {
      method: "PUT",
      headers: getHeaders(true),
      credentials: "include",
      body: JSON.stringify(payload),
    });

    return handleResponse(res, "Lỗi khi cập nhật hợp đồng");
  },

  // Safe Referential-Check Delete: trả HopDongApiError (status=409, code='REFERENTIAL_CONFLICT', suggestedTrangThai, details) nếu dính ràng buộc
  xoaHopDong: async (maHDT: number) => {
    const res = await fetch(`${HOP_DONG_API}/xoa/${maHDT}`, {
      method: "DELETE",
      headers: getHeaders(),
      credentials: "include",
    });

    return handleResponse(res, "Không thể xóa hợp đồng này");
  },

  // === 6 API NGHIỆP VỤ VÒNG ĐỜI HỢP ĐỒNG V2 ===
  themThanhVien: async (maHDT: number, payload: ThemThanhVienPayload) => {
    const res = await fetch(`${HOP_DONG_API}/${maHDT}/thanh-vien`, {
      method: "POST",
      headers: getHeaders(true),
      credentials: "include",
      body: JSON.stringify(payload),
    });

    return handleResponse<{
      MaCTHDT: number;
      MaHSTT: number;
      MaHDT: number;
      MaND: number;
      SoNguoiDangO: number;
      SoNguoiToiDa: number;
      SoDichVuDaDongBo: number;
    }>(res, "Không thể thêm thành viên ở ghép");
  },

  roiPhongThanhVien: async (
    maHDT: number,
    maCTHDT: number,
    payload: RoiPhongThanhVienPayload = {}
  ) => {
    const res = await fetch(
      `${HOP_DONG_API}/${maHDT}/thanh-vien/${maCTHDT}/roi-phong`,
      {
        method: "POST",
        headers: getHeaders(true),
        credentials: "include",
        body: JSON.stringify(payload),
      }
    );

    return handleResponse<{
      MaCTHDT: number;
      MaND: number;
      NgayDi: string;
      SoTheThuHoi: number;
      SoNguoiConLai: number;
      SoDichVuDaDongBo: number;
      CanXoaTamTru: boolean;
      TrangThaiTamTruMoi: string | null;
      NgayKTTamTru: string | null;
    }>(res, "Không thể cập nhật rời phòng cho thành viên");
  },

  thanhLyHopDong: async (maHDT: number, payload: ThanhLyHopDongPayload) => {
    const res = await fetch(`${HOP_DONG_API}/${maHDT}/thanh-ly`, {
      method: "POST",
      headers: getHeaders(true),
      credentials: "include",
      body: JSON.stringify(payload),
    });

    return handleResponse<{
      MaHDT: number;
      TrangThai: "DaThanhLy";
      NgayKetThucThucTe: string;
      SoTienHoanCoc: number;
      SoTienKhauTruCoc: number;
      TongCongNoConLai: number;
      SoTheThuHoi: number;
      DanhSachCanXoaTamTru: Array<{
        MaCTHDT: number;
        MaND: number;
        NgayKTTamTru?: string | null;
      }>;
    }>(res, "Không thể thanh lý hợp đồng");
  },

  giaHanHopDong: async (maHDT: number, payload: GiaHanHopDongPayload) => {
    const res = await fetch(`${HOP_DONG_API}/${maHDT}/gia-han`, {
      method: "POST",
      headers: getHeaders(true),
      credentials: "include",
      body: JSON.stringify(payload),
    });

    return handleResponse<{
      MaHDTCu: number;
      MaHDTMoi: number;
      TrangThai: TrangThaiHopDong;
      TienCocChuyenTiep: number;
      TienCocThuThem: number;
      DanhSachCanXoaTamTru: Array<{
        MaCTHDT: number;
        MaND: number;
        NgayKTTamTru?: string | null;
      }>;
    }>(res, "Không thể gia hạn hợp đồng");
  },

  doiDaiDienHopDong: async (maHDT: number, payload: DoiDaiDienPayload) => {
    const res = await fetch(`${HOP_DONG_API}/${maHDT}/doi-dai-dien`, {
      method: "POST",
      headers: getHeaders(true),
      credentials: "include",
      body: JSON.stringify(payload),
    });

    return handleResponse<{
      MaHDTCu: number;
      MaHDTMoi: number;
      MaNDDaiDienCu: number;
      MaNDDaiDienMoi: number;
      DaiDienCuRoiDi: boolean;
      SoTheThuHoi: number;
      TienCocChuyenTiep: number;
      DanhSachCanXoaTamTru: Array<{
        MaCTHDT: number;
        MaND: number;
        NgayKTTamTru?: string | null;
      }>;
    }>(res, "Không thể đổi người đại diện hợp đồng");
  },

  chuyenPhongHopDong: async (maHDT: number, payload: ChuyenPhongPayload) => {
    const res = await fetch(`${HOP_DONG_API}/${maHDT}/chuyen-phong`, {
      method: "POST",
      headers: getHeaders(true),
      credentials: "include",
      body: JSON.stringify(payload),
    });

    return handleResponse<{
      MaHDTCu: number;
      MaHDTMoi: number;
      MaPhongCu: number;
      MaPhongMoi: number;
      CungMaKhu: boolean;
      SoTheThuHoi: number;
      TienCocChuyenTiep: number;
      TienCocThuThem: number;
      DanhSachCanXoaTamTru: Array<{
        MaCTHDT: number;
        MaND: number;
        NgayKTTamTru?: string | null;
      }>;
    }>(res, "Không thể chuyển phòng cho hợp đồng");
  },

  // === NHÓM API KHÁCH THUÊ ===
  layDanhSachCuaToi: async (params?: {
    trangThai?: string;
    tuKhoa?: string;
  }): Promise<HopDongCuaToiItem[]> => {
    const query = new URLSearchParams();
    if (params?.trangThai) query.set("trangThai", params.trangThai);
    if (params?.tuKhoa) query.set("tuKhoa", params.tuKhoa);

    const qs = query.toString() ? `?${query.toString()}` : "";
    const res = await fetch(`${HOP_DONG_API}/cua-toi${qs}`, {
      method: "GET",
      headers: getHeaders(),
      credentials: "include",
      cache: "no-store",
    });

    const data = await handleResponse<HopDongCuaToiItem[]>(
      res,
      "Không thể tải danh sách hợp đồng của bạn"
    );
    return data.duLieu || [];
  },

  xemChiTietCuaToi: async (maHDT: number): Promise<ChiTietHopDongFull> => {
    const res = await fetch(`${HOP_DONG_API}/cua-toi/${maHDT}`, {
      method: "GET",
      headers: getHeaders(),
      credentials: "include",
      cache: "no-store",
    });

    const data = await handleResponse<ChiTietHopDongFull>(
      res,
      "Không thể tải chi tiết hợp đồng"
    );
    return data.duLieu as ChiTietHopDongFull;
  },

  yeuCauHuyHopDong: async (
    maHDT: number,
    payload: YeuCauHuyHopDongPayload
  ) => {
    const res = await fetch(`${HOP_DONG_API}/cua-toi/${maHDT}/yeu-cau-huy`, {
      method: "POST",
      headers: getHeaders(true),
      credentials: "include",
      body: JSON.stringify(payload),
    });

    return handleResponse<{
      maTB?: number;
      soNguoiNhan: number;
      thongBao?: any;
    }>(res, "Không thể gửi yêu cầu thanh lý / rời phòng");
  },
};