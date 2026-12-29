// client/src/services/theRaVao.service.ts
const RAW_API_URL = (
  process.env.NEXT_PUBLIC_API_URL || "https://lvtn-mvac.onrender.com/api"
)
  .replace(/\/auth\/?$/, "")
  .replace(/\/+$/, "");

const API_ROOT = RAW_API_URL.endsWith("/api")
  ? RAW_API_URL
  : `${RAW_API_URL}/api`;

const BASE_URL = `${API_ROOT}/the-ra-vao`;

export type TrangThaiTheRaVao =
  | "HoatDong"
  | "ChoCapLai"
  | "BiKhoa"
  | "ThuHoi";

export type PhuongThucRaVao =
  | "RFID"
  | "NFC"
  | "PIN"
  | "PIN_Offline"
  | "RemoteWeb"
  | string;

export type KetQuaRaVao = "ThanhCong" | "ThatBai" | string;

export interface TheRaVaoServiceError extends Error {
  httpStatus?: number;
  code?: string;
}

export interface KhuTroSimple {
  MaKhu: number;
  TenKhu: string;
}

export interface TheRaVaoItem {
  MaThe: number;
  MaND: number;
  NgayTao: string;
  TrangThai: TrangThaiTheRaVao | string;
  GhiChu: string | null;
  DaMaHoa?: boolean;
  SoLuotQuet?: number;
  CoTheXoa?: boolean;
  HoTen: string;
  SDT?: string | null;
  MaPhong?: number | null;
  TenPhong?: string | null;
  MaKhu?: number | null;
  TenKhu?: string | null;
  ManagedKhuIds?: number[];
  VaiTroHienThi?: string;
}

export interface NguoiChuaCoTheItem {
  MaND: number;
  HoTen: string;
  SDT: string | null;
  MaPhong: number | null;
  TenPhong: string | null;
  MaKhu: number | null;
  TenKhu: string | null;
  ManagedKhuIds?: number[];
  VaiTroHienThi: string;
}

export interface LichSuTheItem {
  MaLS: number;
  MaThe: number | null;
  PhuongThuc?: PhuongThucRaVao;
  KetQua?: KetQuaRaVao;
  LyDo?: string | null;
  ThoiGianQuet?: string;
  NgayQuetThe: string;
  GioQuetThe: string;
  MaND?: number | null;
  HoTen: string;
  TenPhong?: string | null;
  MaKhu?: number | null;
  TenKhu?: string | null;
}

export interface CanhBaoAnNinhItem {
  id: number;
  maKhu: number;
  tenKhu: string;
  loaiCanhBao: "QUET_THE_SAI_LIEN_TUC" | "MAT_KHAU_SAI_LIEN_TUC" | string;
  tieuDe: string;
  noiDung: string;
  soLanSai: number;
  khoaTrongGiay: number;
  khoaDen: string;
  chiTiet?: string;
  thoiGian: string;
}

export interface PhienGhiStatus {
  sessionId: string;
  mode: "NEW" | "REISSUE";
  status: "WAITING" | "SUCCESS" | "CANCELLED" | "EXPIRED" | "ERROR";
  remainingSec: number;
  lastError: string | null;
  result: {
    maThe: number;
    maND: number;
    trangThai: string;
    daMaHoa?: boolean;
  } | null;
}

function buildServiceError(
  message: string,
  httpStatus?: number,
  code?: string
): TheRaVaoServiceError {
  const err = new Error(message) as TheRaVaoServiceError;
  err.httpStatus = httpStatus;
  if (code) err.code = code;
  return err;
}

async function request(path: string, options?: RequestInit) {
  const token =
    typeof window !== "undefined"
      ? localStorage.getItem("accessToken") ||
        localStorage.getItem("token") ||
        sessionStorage.getItem("token")
      : null;

  const res = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options?.headers || {}),
    },
    credentials: "include",
    cache: "no-store",
  });

  const json = await res.json().catch(() => ({}));
  if (!res.ok || json?.success === false) {
    throw buildServiceError(
      json?.message || `Lỗi máy chủ (${res.status})`,
      res.status,
      json?.code
    );
  }
  return json;
}

export const theRaVaoService = {
  // =========================================================
  // NGƯỜI THUÊ & MỞ CỔNG NFC
  // =========================================================
  getTheCuaToi: (
    params?: { tuNgay?: string; denNgay?: string },
    options?: { silent?: boolean }
  ) => {
    const qs = new URLSearchParams();
    if (params?.tuNgay) qs.set("tuNgay", params.tuNgay);
    if (params?.denNgay) qs.set("denNgay", params.denNgay);
    const query = qs.toString() ? `?${qs.toString()}` : "";
    return request(`/cua-toi${query}`, {
      headers: options?.silent ? { "x-silent-fetch": "1" } : undefined,
    });
  },

  yeuCauCapLai: (payload: { lyDo: string }) =>
    request("/yeu-cau-cap-lai", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  moCuaBangNFC: (maMoCua: string) =>
    request("/nfc/mo-cua", {
      method: "POST",
      body: JSON.stringify({ maMoCua }),
    }),

  // =========================================================
  // CHỦ TRỌ & QUẢN LÝ
  // =========================================================
  getLichSuRaVao: (
    params?: {
      maKhu?: string;
      tuNgay?: string;
      denNgay?: string;
      phuongThuc?: string;
      ketQua?: string;
      keyword?: string;
    },
    options?: { silent?: boolean }
  ) => {
    const qs = new URLSearchParams();
    if (params?.maKhu) qs.set("maKhu", params.maKhu);
    if (params?.tuNgay) qs.set("tuNgay", params.tuNgay);
    if (params?.denNgay) qs.set("denNgay", params.denNgay);
    if (params?.phuongThuc) qs.set("phuongThuc", params.phuongThuc);
    if (params?.ketQua) qs.set("ketQua", params.ketQua);
    if (params?.keyword) qs.set("keyword", params.keyword);
    const query = qs.toString() ? `?${qs.toString()}` : "";
    return request(`/lich-su${query}`, {
      headers: options?.silent ? { "x-silent-fetch": "1" } : undefined,
    });
  },

  getCanhBaoAnNinh: (
    params?: { maKhu?: string },
    options?: { silent?: boolean }
  ) => {
    const query = params?.maKhu
      ? `?maKhu=${encodeURIComponent(params.maKhu)}`
      : "";
    return request(`/canh-bao${query}`, {
      headers: options?.silent ? { "x-silent-fetch": "1" } : undefined,
    });
  },

  anCanhBaoAnNinh: (alertId: number) =>
    request(`/canh-bao/${alertId}`, {
      method: "DELETE",
    }),

  getDanhSachThe: (params?: {
    maKhu?: string;
    trangThai?: string;
    keyword?: string;
  }) => {
    const qs = new URLSearchParams();
    if (params?.maKhu) qs.set("maKhu", params.maKhu);
    if (params?.trangThai) qs.set("trangThai", params.trangThai);
    if (params?.keyword) qs.set("keyword", params.keyword);
    const query = qs.toString() ? `?${qs.toString()}` : "";
    return request(`/danh-sach${query}`);
  },

  getNguoiChuaCoThe: (maKhu?: string) => {
    const query = maKhu ? `?maKhu=${encodeURIComponent(maKhu)}` : "";
    return request(`/chua-co-the${query}`);
  },

  getChiTietThe: (maThe: number) => request(`/chi-tiet/${maThe}`),

  batDauPhienGhi: (payload: {
    mode: "NEW" | "REISSUE";
    maND?: number;
    maThe?: number;
    maKhu?: number;
    ghiChu?: string;
  }) =>
    request("/phien-ghi/bat-dau", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getTrangThaiPhienGhi: (sessionId: string) =>
    request(`/phien-ghi/${encodeURIComponent(sessionId)}`),

  huyPhienGhi: (sessionId: string) =>
    request(`/phien-ghi/${encodeURIComponent(sessionId)}/huy`, {
      method: "POST",
      keepalive: true,
    }),

  khoaThe: (maThe: number, lyDo?: string) =>
    request(`/${maThe}/khoa`, {
      method: "PATCH",
      body: JSON.stringify({ lyDo }),
    }),

  thuHoiThe: (maThe: number, lyDo?: string) =>
    request(`/${maThe}/thu-hoi`, {
      method: "PATCH",
      body: JSON.stringify({ lyDo }),
    }),

  moKhoaThe: (maThe: number, lyDo?: string) =>
    request(`/${maThe}/mo-khoa`, {
      method: "PATCH",
      body: JSON.stringify({ lyDo }),
    }),

  capNhatTrangThaiThe: (
    maThe: number,
    trangThai: "HoatDong" | "BiKhoa" | "ThuHoi",
    lyDo?: string
  ) =>
    request(`/${maThe}/trang-thai`, {
      method: "PATCH",
      body: JSON.stringify({ trangThai, lyDo }),
    }),

  // Safe Delete -> trả 409 Conflict nếu thẻ đang HoatDong/ChoCapLai hoặc đã có LichSuThe
  xoaThe: (maThe: number) =>
    request(`/${maThe}`, {
      method: "DELETE",
    }),
};