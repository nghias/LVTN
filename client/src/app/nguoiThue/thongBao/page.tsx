// client/src/app/nguoiThue/thongBao/page.tsx
"use client";

import React, { useEffect, useState, useCallback, useMemo, useRef } from "react";
import ProtectedRoute from "../../../components/common/ProtectedRoute";
import NguoiThueHeader from "../../../components/layout/NguoiThueHeader";
import { useAlertModal } from "../../../components/common/AlertModalProvider";
import { io, Socket } from "socket.io-client";
import { thongBaoService } from "@/services/thongBao.service";
import {
  LoaiThongBao,
  ThongBaoChiTiet,
  ThongBaoItem,
  ThongBaoReplyItem,
  ThongTinPhongKhach,
} from "@/types/thongBao.type";

const AUTO_REFRESH_MS = 10000; // Tự động đồng bộ ngầm mỗi 10 giây khi tab đang mở

// Danh mục loaithongbao chuẩn theo DB qltro mới (dùng fallback nếu API trả rỗng)
const DB_LOAI_THONG_BAO_DEFAULT: LoaiThongBao[] = [
  {
    MaLTB: 1,
    TenLTB: "Thông báo chung",
    MoTa: "Nội quy, lịch cúp điện nước, kiểm tra PCCC định kỳ",
  },
  {
    MaLTB: 2,
    TenLTB: "Hóa đơn & Thanh toán",
    MoTa: "Nhắc nhở đóng tiền phòng, xác nhận thanh toán",
  },
  {
    MaLTB: 3,
    TenLTB: "Tạm trú & Hợp đồng",
    MoTa: "Thông báo hết hạn tạm trú, gia hạn tạm trú và hợp đồng",
  },
  {
    MaLTB: 4,
    TenLTB: "Phản ánh & Sửa chữa",
    MoTa: "Khách báo hỏng thiết bị hoặc phản ánh sinh hoạt",
  },
  {
    MaLTB: 5,
    TenLTB: "Tư vấn thuê trọ",
    MoTa: "Tin nhắn hỏi thông tin phòng trống từ khách mới",
  },
  {
    MaLTB: 6,
    TenLTB: "Đặt cọc giữ phòng",
    MoTa: "Thông báo khi có khách thanh toán cọc giữ chỗ hoặc đơn hết hạn giữ phòng",
  },
];

// Thứ tự các loại thông báo khách thuê được phép chọn khi gửi phản ánh / báo cáo sự cố
const TENANT_REPORT_LTB_ORDER = [4, 2, 3, 1];
const DEFAULT_REPORT_MA_LTB = 4; // 4: Phản ánh & Sửa chữa

type NguoiThueUser = React.ComponentProps<typeof NguoiThueHeader>["user"];

const formatDateTime = (dateStr?: string | null) => {
  if (!dateStr) return "";
  const normalized = String(dateStr).includes("T")
    ? String(dateStr)
    : String(dateStr).replace(" ", "T");
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return String(dateStr);
  return date.toLocaleString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const getRoleLabel = (quyen?: string) => {
  switch (quyen) {
    case "ChuTro":
    case "Admin":
      return "Chủ trọ";
    case "QuanLy":
      return "Quản lý cơ sở";
    case "HeThong":
      return "Hệ thống";
    default:
      return "Khách thuê";
  }
};

function NguoiThueThongBaoContent({ user }: { user: NguoiThueUser }) {
  const { showSuccess } = useAlertModal();

  // Danh sách & Bộ lọc
  const [tab, setTab] = useState<"da_nhan" | "da_gui">("da_nhan");
  const [keyword, setKeyword] = useState("");
  const [maLTB, setMaLTB] = useState("");
  const [trangThai, setTrangThai] = useState<"" | "ChuaDoc" | "DaDoc">("");

  const [items, setItems] = useState<ThongBaoItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loaiThongBaoList, setLoaiThongBaoList] = useState<LoaiThongBao[]>(
    DB_LOAI_THONG_BAO_DEFAULT,
  );
  const [thongTinPhong, setThongTinPhong] = useState<ThongTinPhongKhach | null>(
    null,
  );
  const [loading, setLoading] = useState(true);

  // Chi tiết thông báo & Phản hồi
  const [selectedDetail, setSelectedDetail] = useState<ThongBaoChiTiet | null>(
    null,
  );
  const [detailLoading, setDetailLoading] = useState(false);
  const [replyText, setReplyText] = useState("");
  const [sendingReply, setSendingReply] = useState(false);
  const [replyMessage, setReplyMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Modal Gửi Phản Ánh / Báo Cáo Sự Cố
  const [openCreateModal, setOpenCreateModal] = useState(false);
  const [formMaLTB, setFormMaLTB] = useState<number>(DEFAULT_REPORT_MA_LTB);
  const [formTieuDe, setFormTieuDe] = useState("");
  const [formNoiDung, setFormNoiDung] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");

  // Refs quản lý tải ngầm (silent sync) không nháy loading & không reset Socket khi đổi tab
  const requestSeqRef = useRef(0);
  const isSilentFetchingRef = useRef(false);
  const selectedDetailIdRef = useRef<number | null>(null);
  const filterStateRef = useRef({ tab, keyword, maLTB, trangThai });

  useEffect(() => {
    filterStateRef.current = { tab, keyword, maLTB, trangThai };
  }, [tab, keyword, maLTB, trangThai]);

  useEffect(() => {
    selectedDetailIdRef.current = selectedDetail?.MaTB ?? null;
  }, [selectedDetail?.MaTB]);

  // Xác định MaND hiện tại (ưu tiên từ ProtectedRoute, fallback JWT localStorage)
  const activeUserId = useMemo(() => {
    const rawUser = user as { MaND?: number; maND?: number } | null | undefined;
    const fromUser = Number(rawUser?.MaND ?? rawUser?.maND ?? 0);
    if (fromUser > 0) return fromUser;

    if (typeof window !== "undefined") {
      try {
        const token =
          localStorage.getItem("token") || localStorage.getItem("accessToken");
        if (token) {
          const payload = JSON.parse(atob(token.split(".")[1]));
          return Number(payload.maND ?? payload.MaND ?? 0);
        }
      } catch {
        // Ignore
      }
    }
    return 0;
  }, [user]);

  // Danh sách loại thông báo dùng để lọc hộp thư (ẩn loại 6 - Đặt cọc giữ phòng)
  const filterLoaiThongBaoList = useMemo(() => {
    const source =
      loaiThongBaoList.length > 0
        ? loaiThongBaoList
        : DB_LOAI_THONG_BAO_DEFAULT;
    const filtered = source.filter((ltb) => Number(ltb.MaLTB) !== 6);
    return filtered.length > 0 ? filtered : source;
  }, [loaiThongBaoList]);

  // Danh sách loại thông báo dành cho Khách thuê gửi báo cáo sự cố / phản ánh
  const reportLoaiThongBaoList = useMemo(() => {
    const source =
      loaiThongBaoList.length > 0
        ? loaiThongBaoList
        : DB_LOAI_THONG_BAO_DEFAULT;

    const allowed = source.filter((ltb) =>
      TENANT_REPORT_LTB_ORDER.includes(Number(ltb.MaLTB)),
    );
    const list =
      allowed.length > 0
        ? allowed
        : DB_LOAI_THONG_BAO_DEFAULT.filter((ltb) =>
            TENANT_REPORT_LTB_ORDER.includes(Number(ltb.MaLTB)),
          );

    return [...list].sort((a, b) => {
      const idxA = TENANT_REPORT_LTB_ORDER.indexOf(Number(a.MaLTB));
      const idxB = TENANT_REPORT_LTB_ORDER.indexOf(Number(b.MaLTB));
      return (idxA === -1 ? 99 : idxA) - (idxB === -1 ? 99 : idxB);
    });
  }, [loaiThongBaoList]);

  const selectedReportCategory = useMemo(
    () =>
      reportLoaiThongBaoList.find(
        (ltb) => Number(ltb.MaLTB) === Number(formMaLTB),
      ) || reportLoaiThongBaoList[0],
    [reportLoaiThongBaoList, formMaLTB],
  );

  // Đảm bảo formMaLTB luôn khớp với danh sách hiện có
  useEffect(() => {
    if (reportLoaiThongBaoList.length === 0) return;
    const exists = reportLoaiThongBaoList.some(
      (ltb) => Number(ltb.MaLTB) === Number(formMaLTB),
    );
    if (!exists) {
      setFormMaLTB(Number(reportLoaiThongBaoList[0].MaLTB));
    }
  }, [reportLoaiThongBaoList, formMaLTB]);

  // Tải danh sách thông báo (hỗ trợ silent = true để cập nhật ngầm không hiện loading)
  const fetchDanhSach = useCallback(
    async (silent = false) => {
      if (silent && isSilentFetchingRef.current) return;

      const seq = ++requestSeqRef.current;

      try {
        if (silent) {
          isSilentFetchingRef.current = true;
        } else {
          setLoading(true);
        }

        const data = await thongBaoService.getThongBaoCuaToi({
          limit: 100,
          keyword,
          maLTB,
          trangThai: tab === "da_nhan" ? trangThai : "",
          tab,
        });

        // Bỏ qua kết quả cũ nếu người dùng đã chuyển bộ lọc/tab
        if (seq !== requestSeqRef.current) return;

        setItems(data.items || []);
        setUnreadCount(data.unreadCount || 0);

        const rawLoaiList =
          data.loaiThongBaoList ||
          (data as { dsLoaiThongBao?: LoaiThongBao[] }).dsLoaiThongBao ||
          [];

        if (Array.isArray(rawLoaiList) && rawLoaiList.length > 0) {
          setLoaiThongBaoList(rawLoaiList);
        } else if (!silent) {
          setLoaiThongBaoList(DB_LOAI_THONG_BAO_DEFAULT);
        }

        if (data.thongTinPhong !== undefined) {
          setThongTinPhong(data.thongTinPhong);
        }
      } catch (error) {
        if (!silent) {
          console.error("Lỗi tải danh sách thông báo:", error);
        }
      } finally {
        if (silent) {
          isSilentFetchingRef.current = false;
        } else if (seq === requestSeqRef.current) {
          setLoading(false);
        }
      }
    },
    [keyword, maLTB, trangThai, tab],
  );

  // Đồng bộ ngầm chi tiết hội thoại đang mở (không bật detailLoading)
  const refreshSelectedDetailSilently = useCallback(async () => {
    const currentId = selectedDetailIdRef.current;
    if (!currentId) return;
    try {
      const detail = await thongBaoService.getChiTiet(currentId);
      setSelectedDetail((prev) =>
        prev && prev.MaTB === currentId ? detail : prev,
      );
    } catch {
      // Bỏ qua lỗi mạng khi đồng bộ ngầm
    }
  }, []);

  const fetchDanhSachRef = useRef(fetchDanhSach);
  useEffect(() => {
    fetchDanhSachRef.current = fetchDanhSach;
  }, [fetchDanhSach]);

  useEffect(() => {
    fetchDanhSach(false);
  }, [fetchDanhSach]);

  // 1. Kết nối WebSocket nhận thông báo & phản hồi thời gian thực (giữ ổn định, không ngắt khi đổi tab)
  useEffect(() => {
    if (!activeUserId) return;

    const rawUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";
    const socketUrl = rawUrl.replace(/\/auth\/?$/, "").replace(/\/api\/?$/, "");

    const socket: Socket = io(socketUrl, {
      withCredentials: true,
      transports: ["polling", "websocket"],
      query: { maND: String(activeUserId) },
    });

    let hasConnectedOnce = false;

    socket.on("connect", () => {
      socket.emit("join_user_room", activeUserId);
      if (hasConnectedOnce) {
        fetchDanhSachRef.current(true);
        refreshSelectedDetailSilently();
      }
      hasConnectedOnce = true;
    });

    const handleNewNotification = (newNoti: ThongBaoItem) => {
      if (!newNoti?.MaTB) return;

      const {
        tab: curTab,
        maLTB: curMaLTB,
        trangThai: curTrangThai,
        keyword: curKeyword,
      } = filterStateRef.current;

      setUnreadCount((prev) => prev + 1);

      if (curTab === "da_nhan" && curTrangThai !== "DaDoc") {
        const matchLTB =
          !curMaLTB || Number(newNoti.MaLTB) === Number(curMaLTB);
        const kw = curKeyword.trim().toLowerCase();
        const matchKw =
          !kw ||
          (newNoti.TieuDe || "").toLowerCase().includes(kw) ||
          (newNoti.NoiDung || "").toLowerCase().includes(kw) ||
          (newNoti.TenNguoiGui || "").toLowerCase().includes(kw);

        if (matchLTB && matchKw) {
          setItems((prev) => {
            if (prev.some((i) => Number(i.MaTB) === Number(newNoti.MaTB))) {
              return prev;
            }
            return [{ ...newNoti, TrangThai: "ChuaDoc" }, ...prev];
          });
        }
      }

      // Tải ngầm để đồng bộ chuẩn xác danh sách & số chưa đọc mà không hiện loading
      fetchDanhSachRef.current(true);
    };

    const handleNewReply = (payload: {
      rootMaTB: number;
      phanHoi: ThongBaoReplyItem;
    }) => {
      const rootId = Number(payload.rootMaTB);

      setSelectedDetail((prev) => {
        if (!prev || prev.MaTB !== rootId) return prev;
        if (prev.dsPhanHoi.some((r) => r.MaTB === payload.phanHoi.MaTB)) {
          return prev;
        }
        return {
          ...prev,
          dsPhanHoi: [...prev.dsPhanHoi, payload.phanHoi],
        };
      });

      setItems((prev) =>
        prev.map((item) =>
          Number(item.MaTB) === rootId
            ? { ...item, SoPhanHoi: (item.SoPhanHoi || 0) + 1 }
            : item,
        ),
      );

      fetchDanhSachRef.current(true);
    };

    const handleDeletedNotification = ({ MaTB }: { MaTB: number }) => {
      setItems((prev) => prev.filter((n) => n.MaTB !== Number(MaTB)));
      setSelectedDetail((prev) => (prev?.MaTB === Number(MaTB) ? null : prev));
      fetchDanhSachRef.current(true);
    };

    socket.on("thong_bao_moi", handleNewNotification);
    socket.on("NEW_NOTIFICATION", handleNewNotification);
    socket.on("phan_hoi_thong_bao", handleNewReply);
    socket.on("xoa_thong_bao", handleDeletedNotification);
    socket.on("DELETE_NOTIFICATION", handleDeletedNotification);

    return () => {
      socket.disconnect();
    };
  }, [activeUserId, refreshSelectedDetailSilently]);

  // 2. Dự phòng tải ngầm mỗi 10s & khi quay lại tab trình duyệt (không hiện loading)
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") {
        fetchDanhSachRef.current(true);
        refreshSelectedDetailSilently();
      }
    }, AUTO_REFRESH_MS);

    const handleResume = () => {
      if (document.visibilityState === "visible") {
        fetchDanhSachRef.current(true);
        refreshSelectedDetailSilently();
      }
    };

    document.addEventListener("visibilitychange", handleResume);
    window.addEventListener("focus", handleResume);

    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", handleResume);
      window.removeEventListener("focus", handleResume);
    };
  }, [refreshSelectedDetailSilently]);

  // Mở xem chi tiết 1 thông báo & đánh dấu đã đọc
  const handleSelectItem = async (item: ThongBaoItem) => {
    if (!item?.MaTB) return;
    setDetailLoading(true);
    setReplyMessage(null);
    setReplyText("");

    if (item.TrangThai === "ChuaDoc") {
      setItems((prev) =>
        prev.map((n) =>
          n.MaTB === item.MaTB ? { ...n, TrangThai: "DaDoc" } : n,
        ),
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
    }

    try {
      const detail = await thongBaoService.getChiTiet(item.MaTB);
      setSelectedDetail(detail);
    } catch (error) {
      console.error("Lỗi tải chi tiết:", error);
    } finally {
      setDetailLoading(false);
    }
  };

  // Đánh dấu đã đọc tất cả
  const handleMarkAllRead = async () => {
    if (unreadCount === 0) return;
    try {
      await thongBaoService.danhDauDaDocTatCa();
      setItems((prev) => prev.map((n) => ({ ...n, TrangThai: "DaDoc" })));
      setUnreadCount(0);
    } catch (error) {
      console.error("Lỗi đánh dấu đã đọc tất cả:", error);
    }
  };

  // Gửi trả lời trong luồng thông báo
  const handleReplySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDetail || !replyText.trim()) return;

    try {
      setSendingReply(true);
      setReplyMessage(null);
      const newReply = await thongBaoService.traLoiThongBao(
        selectedDetail.MaTB,
        replyText.trim(),
      );

      setSelectedDetail((prev) =>
        prev
          ? {
              ...prev,
              dsPhanHoi: prev.dsPhanHoi.some((r) => r.MaTB === newReply.MaTB)
                ? prev.dsPhanHoi
                : [...prev.dsPhanHoi, newReply],
            }
          : null,
      );
      setItems((prev) =>
        prev.map((item) =>
          item.MaTB === selectedDetail.MaTB
            ? { ...item, SoPhanHoi: (item.SoPhanHoi || 0) + 1 }
            : item,
        ),
      );
      setReplyText("");
      setReplyMessage({
        type: "success",
        text: "Đã gửi phản hồi thành công!",
      });
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Không thể gửi phản hồi.";
      setReplyMessage({ type: "error", text: msg });
    } finally {
      setSendingReply(false);
    }
  };

  // Mở modal gửi phản ánh / sự cố
  const handleOpenCreateModal = () => {
    setCreateError("");
    const defaultId =
      reportLoaiThongBaoList.find(
        (ltb) => Number(ltb.MaLTB) === DEFAULT_REPORT_MA_LTB,
      )?.MaLTB ??
      reportLoaiThongBaoList[0]?.MaLTB ??
      DEFAULT_REPORT_MA_LTB;
    setFormMaLTB(Number(defaultId));
    setOpenCreateModal(true);
  };

  // Gửi phản ánh / báo cáo sự cố mới
  const handleCreatePhanAnh = async (e: React.FormEvent) => {
    e.preventDefault();

    const maLTBToSend =
      Number(formMaLTB) ||
      Number(reportLoaiThongBaoList[0]?.MaLTB) ||
      DEFAULT_REPORT_MA_LTB;

    if (!maLTBToSend || !formTieuDe.trim() || !formNoiDung.trim()) {
      setCreateError(
        "Vui lòng chọn loại thông báo và điền đầy đủ tiêu đề, nội dung sự cố/phản ánh.",
      );
      return;
    }

    try {
      setCreating(true);
      setCreateError("");
      const res = await thongBaoService.guiPhanAnh({
        maLTB: maLTBToSend,
        tieuDe: formTieuDe.trim(),
        noiDung: formNoiDung.trim(),
      });

      setOpenCreateModal(false);
      setFormTieuDe("");
      setFormNoiDung("");
      showSuccess(
        res?.message || "Đã gửi phản ánh / báo cáo sự cố tới Ban quản lý!",
      );

      if (tab !== "da_gui") {
        setTab("da_gui");
      } else {
        await fetchDanhSach(true);
      }

      if (res?.data?.MaTB) {
        await handleSelectItem(res.data);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Gửi phản ánh thất bại.";
      setCreateError(msg);
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Header tràn toàn chiều ngang */}
      <NguoiThueHeader user={user} />

      {/* Nội dung chính */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
        {/* Banner tiêu đề & Nút Báo cáo sự cố */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-lg sm:text-xl font-bold text-slate-900">
                Thông báo &amp; Phản ánh sự cố
              </h1>
              {thongTinPhong && (
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-[#00FFCC]/30 text-slate-900 border border-[#00FFCC]">
                  {thongTinPhong.TenPhong} • {thongTinPhong.TenKhu}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Theo dõi thông báo từ Ban quản lý và gửi yêu cầu hỗ trợ, báo cáo
              sự cố kỹ thuật tại phòng của bạn.
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer transition"
              >
                Đánh dấu đọc tất cả ({unreadCount})
              </button>
            )}
            <button
              type="button"
              onClick={handleOpenCreateModal}
              className="px-4 py-2.5 rounded-xl bg-[#00FFCC] hover:bg-teal-300 text-slate-900 text-xs font-bold shadow-xs cursor-pointer transition flex items-center gap-1.5"
            >
              <span>+ Báo cáo sự cố / Gửi phản ánh</span>
            </button>
          </div>
        </div>

        {/* Thanh công cụ: Tabs + Bộ lọc tìm kiếm */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Chuyển Tab Đã nhận / Đã gửi */}
            <div className="inline-flex p-1 rounded-xl bg-slate-100 border border-slate-200">
              <button
                type="button"
                onClick={() => {
                  setTab("da_nhan");
                  setSelectedDetail(null);
                }}
                className={`px-4 py-2 rounded-lg text-xs font-bold cursor-pointer transition flex items-center gap-1.5 ${
                  tab === "da_nhan"
                    ? "bg-[#00FFCC] text-slate-900 shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <span>Hộp thư đến</span>
                {unreadCount > 0 && (
                  <span className="px-1.5 py-0.5 text-[10px] rounded-full bg-red-500 text-white">
                    {unreadCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setTab("da_gui");
                  setSelectedDetail(null);
                }}
                className={`px-4 py-2 rounded-lg text-xs font-bold cursor-pointer transition ${
                  tab === "da_gui"
                    ? "bg-[#00FFCC] text-slate-900 shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Phản ánh đã gửi
              </button>
            </div>

            {/* Bộ lọc Trạng thái đọc (Chỉ hiện ở Hộp thư đến) */}
            {tab === "da_nhan" && (
              <div className="flex items-center gap-1.5">
                {[
                  { label: "Tất cả", value: "" },
                  { label: "Chưa đọc", value: "ChuaDoc" },
                  { label: "Đã đọc", value: "DaDoc" },
                ].map((st) => (
                  <button
                    key={st.value}
                    type="button"
                    onClick={() =>
                      setTrangThai(st.value as "" | "ChuaDoc" | "DaDoc")
                    }
                    className={`px-3 py-1.5 rounded-full text-xs font-bold cursor-pointer transition ${
                      trangThai === st.value
                        ? "bg-slate-900 text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Ô tìm kiếm & Chọn Loại thông báo */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
            <div className="sm:col-span-2">
              <input
                type="text"
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder="Tìm theo tiêu đề, nội dung hoặc tên người gửi..."
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:border-teal-500"
              />
            </div>
            <div>
              <select
                value={maLTB}
                onChange={(e) => setMaLTB(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs text-slate-900 bg-white focus:outline-none focus:border-teal-500"
              >
                <option value="">-- Tất cả loại thông báo --</option>
                {filterLoaiThongBaoList.map((ltb) => (
                  <option key={ltb.MaLTB} value={ltb.MaLTB}>
                    {ltb.TenLTB}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Bố cục 2 cột: Danh sách bên trái - Chi tiết & Phản hồi bên phải */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Cột trái: Danh sách thông báo (5 cột) */}
          <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800">
                Danh sách ({items.length})
              </span>
            </div>

            <div className="divide-y divide-slate-100 max-h-160 overflow-y-auto">
              {loading ? (
                <div className="p-8 text-center text-xs text-slate-400">
                  Đang tải danh sách thông báo...
                </div>
              ) : items.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-400">
                  Không có thông báo nào phù hợp.
                </div>
              ) : (
                items.map((item) => {
                  const isUnread =
                    tab === "da_nhan" && item.TrangThai === "ChuaDoc";
                  const isSelected = selectedDetail?.MaTB === item.MaTB;

                  return (
                    <div
                      key={item.MaTB}
                      onClick={() => handleSelectItem(item)}
                      className={`p-4 cursor-pointer transition ${
                        isSelected
                          ? "bg-[#00FFCC]/25 border-l-4 border-teal-500"
                          : isUnread
                            ? "bg-[#00FFCC]/10 hover:bg-[#00FFCC]/20"
                            : "bg-white hover:bg-slate-50"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                            {item.TenLTB}
                          </span>
                          {(item.SoPhanHoi || 0) > 0 && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-teal-50 text-teal-700">
                              {item.SoPhanHoi} phản hồi
                            </span>
                          )}
                        </div>
                        {isUnread && (
                          <span className="w-2.5 h-2.5 rounded-full bg-teal-500 shrink-0 mt-1" />
                        )}
                      </div>

                      <h3
                        className={`text-xs text-slate-900 mt-1.5 line-clamp-1 ${
                          isUnread ? "font-bold" : "font-semibold"
                        }`}
                      >
                        {item.TieuDe}
                      </h3>

                      <p className="text-xs text-slate-600 mt-1 line-clamp-2 leading-relaxed">
                        {item.NoiDung}
                      </p>

                      <div className="flex items-center justify-between mt-2.5 text-[11px] text-slate-400">
                        <span>
                          Người gửi:{" "}
                          <strong className="text-slate-600">
                            {item.TenNguoiGui}
                          </strong>
                        </span>
                        <span>{formatDateTime(item.NgayGui)}</span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Cột phải: Nội dung chi tiết & Trả lời thông báo (7 cột) */}
          <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden flex flex-col min-h-120">
            {detailLoading ? (
              <div className="flex-1 flex items-center justify-center p-10 text-xs text-slate-400">
                Đang tải chi tiết thông báo...
              </div>
            ) : !selectedDetail ? (
              <div className="flex-1 flex flex-col items-center justify-center p-10 text-center">
                <div className="w-12 h-12 rounded-2xl bg-[#00FFCC]/20 border border-[#00FFCC] flex items-center justify-center text-slate-700 mb-3 font-bold">
                  🔔
                </div>
                <p className="font-bold text-slate-800">
                  Chọn một thông báo để xem chi tiết
                </p>
                <p className="text-xs text-slate-400 mt-1 max-w-sm">
                  Bạn có thể xem toàn bộ nội dung thông báo từ Ban quản lý và
                  gửi phản hồi trao đổi trực tiếp tại đây.
                </p>
              </div>
            ) : (
              <>
                {/* Header chi tiết */}
                <div className="p-5 bg-slate-50 border-b border-slate-200">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#00FFCC] text-slate-900">
                      {selectedDetail.TenLTB}
                    </span>
                    <span className="text-xs text-slate-400">
                      Ngày gửi: {formatDateTime(selectedDetail.NgayGui)}
                    </span>
                  </div>
                  <h2 className="text-base font-bold text-slate-900 mt-2">
                    {selectedDetail.TieuDe}
                  </h2>
                  <div className="flex items-center gap-2 mt-1.5 text-xs text-slate-600">
                    <span>
                      Từ: <strong>{selectedDetail.TenNguoiGui}</strong>
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-200 text-slate-700">
                      {getRoleLabel(selectedDetail.QuyenNguoiGui)}
                    </span>
                  </div>
                </div>

                {/* Nội dung chính & Danh sách phản hồi */}
                <div className="p-5 space-y-5 flex-1 max-h-105 overflow-y-auto">
                  {/* Nội dung gốc */}
                  <div className="p-4 rounded-2xl bg-[#00FFCC]/10 border border-teal-200">
                    <p className="text-xs text-slate-800 whitespace-pre-line leading-relaxed">
                      {selectedDetail.NoiDung}
                    </p>
                  </div>

                  {/* Luồng trao đổi / Phản hồi */}
                  <div className="space-y-3">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      Trao đổi &amp; Phản hồi (
                      {selectedDetail.dsPhanHoi?.length || 0})
                    </h4>

                    {selectedDetail.dsPhanHoi?.length === 0 ? (
                      <p className="text-xs text-slate-400 italic">
                        Chưa có phản hồi nào cho thông báo này.
                      </p>
                    ) : (
                      selectedDetail.dsPhanHoi.map((rep) => (
                        <div
                          key={rep.MaTB}
                          className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200"
                        >
                          <div className="flex items-center justify-between gap-2 mb-1.5">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-bold text-slate-900">
                                {rep.TenNguoiGui}
                              </span>
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white border border-slate-200 text-slate-600">
                                {getRoleLabel(rep.QuyenNguoiGui)}
                              </span>
                            </div>
                            <span className="text-[11px] text-slate-400">
                              {formatDateTime(rep.NgayGui)}
                            </span>
                          </div>
                          <p className="text-xs text-slate-700 whitespace-pre-line leading-relaxed">
                            {rep.NoiDung}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {/* Khung nhập trả lời thông báo */}
                <form
                  onSubmit={handleReplySubmit}
                  className="p-4 bg-slate-50 border-t border-slate-200 space-y-2"
                >
                  {replyMessage && (
                    <p
                      className={`text-xs font-semibold ${
                        replyMessage.type === "success"
                          ? "text-teal-700"
                          : "text-red-600"
                      }`}
                    >
                      {replyMessage.text}
                    </p>
                  )}

                  <div className="flex items-end gap-2.5">
                    <textarea
                      rows={2}
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      placeholder="Nhập nội dung phản hồi cho thông báo này..."
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs text-slate-900 focus:outline-none focus:border-teal-500 resize-none"
                    />
                    <button
                      type="submit"
                      disabled={sendingReply || !replyText.trim()}
                      className="px-5 py-2.5 rounded-xl bg-[#00FFCC] hover:bg-teal-300 disabled:opacity-50 text-slate-900 text-xs font-bold shrink-0 cursor-pointer transition"
                    >
                      {sendingReply ? "Đang gửi..." : "Gửi trả lời"}
                    </button>
                  </div>
                </form>
              </>
            )}
          </div>
        </div>
      </main>

      {/* Modal Báo cáo sự cố / Gửi phản ánh mới */}
      {openCreateModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-lg rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-slate-900">
                  Báo cáo sự cố / Gửi phản ánh
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {thongTinPhong
                    ? `Gửi từ ${thongTinPhong.TenPhong} (${thongTinPhong.TenKhu}) tới Quản lý ${thongTinPhong.TenQuanLy}`
                    : "Gửi trực tiếp tới Ban quản lý Xóm Trọ"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpenCreateModal(false)}
                className="w-8 h-8 rounded-full bg-slate-200/70 hover:bg-slate-300 flex items-center justify-center text-xs font-bold text-slate-700 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreatePhanAnh} className="p-5 space-y-4">
              {createError && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-600 font-medium">
                  {createError}
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Loại thông báo / sự cố
                </label>
                <select
                  value={formMaLTB}
                  onChange={(e) => setFormMaLTB(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs text-slate-900 bg-white focus:outline-none focus:border-teal-500"
                >
                  {reportLoaiThongBaoList.map((ltb) => (
                    <option key={ltb.MaLTB} value={ltb.MaLTB}>
                      {ltb.TenLTB}
                    </option>
                  ))}
                </select>
                {selectedReportCategory?.MoTa && (
                  <p className="mt-1 text-[11px] text-slate-500">
                    {selectedReportCategory.MoTa}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Tiêu đề
                </label>
                <input
                  type="text"
                  value={formTieuDe}
                  onChange={(e) => setFormTieuDe(e.target.value)}
                  placeholder="VD: Hỏng vòi nước phòng tắm / Báo sự cố mất điện..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-xs text-slate-900 focus:outline-none focus:border-teal-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Nội dung chi tiết
                </label>
                <textarea
                  rows={4}
                  value={formNoiDung}
                  onChange={(e) => setFormNoiDung(e.target.value)}
                  placeholder="Mô tả chi tiết tình trạng sự cố hoặc nội dung cần Ban quản lý hỗ trợ..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-xs text-slate-900 focus:outline-none focus:border-teal-500 resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setOpenCreateModal(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="px-5 py-2.5 rounded-xl bg-[#00FFCC] hover:bg-teal-300 disabled:opacity-50 text-slate-900 text-xs font-bold cursor-pointer transition"
                >
                  {creating ? "Đang gửi..." : "Gửi tới Ban quản lý"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function NguoiThueThongBaoPage() {
  return (
    <ProtectedRoute allowedRoles={["KhachThue"]}>
      {(user) => <NguoiThueThongBaoContent user={user} />}
    </ProtectedRoute>
  );
}