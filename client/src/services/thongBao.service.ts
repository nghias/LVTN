// client/src/services/thongBao.service.ts
import {
  CreateLoaiThongBaoPayload,
  CreateThongBaoPayload,
  LoaiThongBao,
  ThongBaoChiTiet,
  ThongBaoItem,
  ThongBaoMetadata,
  ThongBaoReplyItem,
  ThongTinPhongKhach,
  TrangThaiLoaiThongBao,
  UpdateLoaiThongBaoPayload,
} from "../types/thongBao.type";

export interface ThongBaoServiceError extends Error {
  httpStatus?: number;
  code?: string;
}

const RAW_BASE = (
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api"
)
  .replace(/\/auth\/?$/, "")
  .replace(/\/+$/, "");

const API_BASE = RAW_BASE.endsWith("/api")
  ? `${RAW_BASE}/thong-bao`
  : `${RAW_BASE}/api/thong-bao`;

const getAuthHeaders = (): Record<string, string> => {
  const token =
    typeof window !== "undefined"
      ? localStorage.getItem("token") ||
        localStorage.getItem("accessToken") ||
        sessionStorage.getItem("token")
      : "";

  return {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
};

const buildServiceError = (
  message: string,
  httpStatus?: number,
  code?: string
): ThongBaoServiceError => {
  const err = new Error(message) as ThongBaoServiceError;
  err.httpStatus = httpStatus;
  if (code) err.code = code;
  return err;
};

async function requestThongBao<T>(
  path: string,
  options: RequestInit = {},
  fallbackError = "Thao tác thông báo thất bại."
): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      ...getAuthHeaders(),
      ...(options.headers || {}),
    },
    credentials: "include",
    cache: "no-store",
  });

  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.success === false) {
    throw buildServiceError(
      json.message || fallbackError,
      res.status,
      json.code
    );
  }
  return json as T;
}

export const thongBaoService = {
  // =========================================================
  // A. QUẢN LÝ LOẠI THÔNG BÁO (LoaiThongBao)
  // =========================================================
  async getLoaiThongBaoList(onlyActive = false): Promise<LoaiThongBao[]> {
    const qs = onlyActive ? "?onlyActive=true" : "";
    const json = await requestThongBao<{ success: boolean; data: LoaiThongBao[] }>(
      `/loai${qs}`,
      { method: "GET" },
      "Lỗi tải danh sách loại thông báo."
    );
    return json.data || [];
  },

  async taoLoaiThongBao(
    payload: CreateLoaiThongBaoPayload
  ): Promise<{ message: string; data: LoaiThongBao }> {
    return requestThongBao<{
      success: boolean;
      message: string;
      data: LoaiThongBao;
    }>(
      "/loai",
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
      "Thêm loại thông báo thất bại."
    );
  },

  async suaLoaiThongBao(
    maLTB: number,
    payload: UpdateLoaiThongBaoPayload
  ): Promise<{ message: string; data: LoaiThongBao }> {
    return requestThongBao<{
      success: boolean;
      message: string;
      data: LoaiThongBao;
    }>(
      `/loai/${maLTB}`,
      {
        method: "PUT",
        body: JSON.stringify(payload),
      },
      "Cập nhật loại thông báo thất bại."
    );
  },

  async capNhatTrangThaiLoaiThongBao(
    maLTB: number,
    trangThai: TrangThaiLoaiThongBao
  ): Promise<{ message: string; data: LoaiThongBao }> {
    return requestThongBao<{
      success: boolean;
      message: string;
      data: LoaiThongBao;
    }>(
      `/loai/${maLTB}/trang-thai`,
      {
        method: "PATCH",
        body: JSON.stringify({ trangThai }),
      },
      "Cập nhật trạng thái loại thông báo thất bại."
    );
  },

  // Safe Delete -> trả 409 Conflict nếu đang được dùng bởi ThongBao
  async xoaLoaiThongBao(
    maLTB: number
  ): Promise<{ message: string; data: { MaLTB: number; deleted: boolean } }> {
    return requestThongBao<{
      success: boolean;
      message: string;
      data: { MaLTB: number; deleted: boolean };
    }>(
      `/loai/${maLTB}`,
      { method: "DELETE" },
      "Không thể xóa loại thông báo."
    );
  },

  // =========================================================
  // B. QUẢN LÝ THÔNG BÁO & NHẬN THÔNG BÁO (ThongBao, NhanThongBao)
  // =========================================================
  async getMetadata(): Promise<ThongBaoMetadata> {
    const json = await requestThongBao<{
      success: boolean;
      data: ThongBaoMetadata;
    }>("/metadata", { method: "GET" }, "Lỗi tải cấu hình thông báo.");
    return json.data;
  },

  async getDanhSach(params: {
    keyword?: string;
    maLTB?: string;
    tab?: "da_gui" | "da_nhan";
  }): Promise<ThongBaoItem[]> {
    const query = new URLSearchParams();
    if (params.keyword) query.set("keyword", params.keyword);
    if (params.maLTB) query.set("maLTB", params.maLTB);
    if (params.tab) query.set("tab", params.tab);
    const qs = query.toString() ? `?${query.toString()}` : "";

    const json = await requestThongBao<{
      success: boolean;
      data: ThongBaoItem[];
    }>(qs, { method: "GET" }, "Lỗi tải danh sách thông báo.");
    return json.data || [];
  },

  async getThongBaoCuaToi(
    params:
      | number
      | {
          limit?: number;
          keyword?: string;
          maLTB?: string;
          trangThai?: string;
          tab?: "da_nhan" | "da_gui";
        } = 30
  ): Promise<{
    items: ThongBaoItem[];
    unreadCount: number;
    loaiThongBaoList?: LoaiThongBao[];
    thongTinPhong?: ThongTinPhongKhach | null;
  }> {
    const query = new URLSearchParams();
    if (typeof params === "number") {
      query.set("limit", String(params));
    } else {
      if (params.limit) query.set("limit", String(params.limit));
      if (params.keyword) query.set("keyword", params.keyword);
      if (params.maLTB) query.set("maLTB", params.maLTB);
      if (params.trangThai) query.set("trangThai", params.trangThai);
      if (params.tab) query.set("tab", params.tab);
    }

    const json = await requestThongBao<{
      success: boolean;
      data: {
        items: ThongBaoItem[];
        unreadCount: number;
        loaiThongBaoList?: LoaiThongBao[];
        thongTinPhong?: ThongTinPhongKhach | null;
      };
    }>(
      `/cua-toi?${query.toString()}`,
      { method: "GET" },
      "Lỗi tải thông báo cá nhân."
    );
    return json.data;
  },

  async guiPhanAnh(payload: {
    maLTB: number;
    tieuDe: string;
    noiDung: string;
  }): Promise<{ message: string; data: ThongBaoItem }> {
    return requestThongBao<{
      success: boolean;
      message: string;
      data: ThongBaoItem;
    }>(
      "/phan-anh",
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
      "Gửi phản ánh thất bại."
    );
  },

  async getChiTiet(maTB: number): Promise<ThongBaoChiTiet> {
    const json = await requestThongBao<{
      success: boolean;
      data: ThongBaoChiTiet;
    }>(`/${maTB}/chi-tiet`, { method: "GET" }, "Lỗi tải chi tiết thông báo.");
    return json.data;
  },

  async traLoiThongBao(
    maTB: number,
    noiDung: string
  ): Promise<ThongBaoReplyItem> {
    const json = await requestThongBao<{
      success: boolean;
      data: ThongBaoReplyItem;
    }>(
      `/${maTB}/tra-loi`,
      {
        method: "POST",
        body: JSON.stringify({ noiDung }),
      },
      "Gửi phản hồi thất bại."
    );
    return json.data;
  },

  async danhDauDaDoc(maTB: number): Promise<void> {
    await requestThongBao(
      `/${maTB}/da-doc`,
      { method: "PATCH" },
      "Lỗi đánh dấu đã đọc."
    );
  },

  async danhDauDaDocTatCa(): Promise<void> {
    await requestThongBao(
      "/da-doc-tat-ca",
      { method: "PATCH" },
      "Lỗi đánh dấu đã đọc tất cả."
    );
  },

  async taoThongBao(payload: CreateThongBaoPayload): Promise<{
    message: string;
    data: ThongBaoItem;
  }> {
    return requestThongBao<{
      success: boolean;
      message: string;
      data: ThongBaoItem;
    }>(
      "",
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
      "Gửi thông báo thất bại."
    );
  },

  // Safe Delete -> trả 409 Conflict nếu thông báo gốc còn phản hồi con
  async xoaThongBao(
    maTB: number
  ): Promise<{ MaTB: number; MaTBGoc?: number | null }> {
    const json = await requestThongBao<{
      success: boolean;
      data: { MaTB: number; MaTBGoc?: number | null };
    }>(`/${maTB}`, { method: "DELETE" }, "Xóa thông báo thất bại.");
    return json.data;
  },

  // Safe Delete trên NhanThongBao -> trả 409 Conflict nếu gỡ người nhận cuối cùng (chống mồ côi)
  async xoaNguoiNhanThongBao(
    maTB: number,
    ndNhan: number
  ): Promise<{ MaTB: number; NDNhan: number; deleted: boolean }> {
    const json = await requestThongBao<{
      success: boolean;
      data: { MaTB: number; NDNhan: number; deleted: boolean };
    }>(
      `/${maTB}/nguoi-nhan/${ndNhan}`,
      { method: "DELETE" },
      "Không thể gỡ người nhận khỏi thông báo."
    );
    return json.data;
  },
};