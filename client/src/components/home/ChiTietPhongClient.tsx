// client/src/components/home/ChiTietPhongClient.tsx
"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  SyntheticEvent,
} from "react";
import Link from "next/link";
import {
  Home,
  ChevronRight,
  ArrowLeft,
  SearchX,
  Building2,
  Camera,
  FileText,
  MapPin,
  Maximize2,
  Users,
  Zap,
  Droplets,
  Sparkles,
  Check,
  User,
  Phone,
  KeyRound,
  Clock,
  Lock,
  Wrench,
  MessageCircle,
  PhoneCall,
  LayoutGrid,
  Eye,
} from "lucide-react";

import HomeHeader from "@/components/layout/homeHeader";
import AppFooter from "@/components/layout/AppFooter";
import ContactRoomModal from "@/components/home/ContactRoomModal";
import AiChatbotWidget from "@/components/home/AiChatbotWidget";
import { useAlertModal } from "@/components/common/AlertModalProvider";
import BangGiaSection from "@/components/home/BangGiaSection";

import {
  HomeService,
  TinDangHome,
  TienIchItem,
  GiaDienNuocHome,
  PhiDichVuItem,
  isAvailablePublicTinDang,
} from "@/services/home.service";
import {
  resolveRoomImageUrl,
  DEFAULT_ROOM_FALLBACK_IMAGE,
} from "@/services/phongTro.service";
import {
  KhuTroWithContact,
  TinDangItem,
  extractManagerContact,
  formatVND,
} from "./home.data";
import {
  extractRoomImageList,
  getRoomStatusDisplay,
  isVisiblePublicRoom,
  renderTienIchIcon,
  RoomImageObject,
} from "./PhongSection";

interface ChiTietPhongClientProps {
  maPhong: number;
}

const DEFAULT_GIA_DIEN_NUOC: GiaDienNuocHome = {
  MaGia: 1,
  GiaDien: 3800,
  GiaNuoc: 18000,
  NgayApDung: "2026-08-01",
};

export default function ChiTietPhongClient({
  maPhong,
}: ChiTietPhongClientProps) {
  const { showSuccess } = useAlertModal();

  const [loading, setLoading] = useState<boolean>(true);
  const [currentRoom, setCurrentRoom] = useState<TinDangHome | null>(null);
  const [allRooms, setAllRooms] = useState<TinDangHome[]>([]);
  const [khuTroList, setKhuTroList] = useState<KhuTroWithContact[]>([]);
  const [systemTienIch, setSystemTienIch] = useState<TienIchItem[]>([]);
  const [giaDienNuoc, setGiaDienNuoc] = useState<GiaDienNuocHome>(
    DEFAULT_GIA_DIEN_NUOC
  );
  const [phiDichVuList, setPhiDichVuList] = useState<PhiDichVuItem[]>([]);
  const [activeImageUrl, setActiveImageUrl] = useState<string>("");
  const [relatedFilter, setRelatedFilter] = useState<"ALL" | "SAME_KHU">("ALL");
  const [contactRoom, setContactRoom] = useState<TinDangItem | null>(null);
  const [isChatOpen, setIsChatOpen] = useState<boolean>(false);

  const handleImageError = (e: SyntheticEvent<HTMLImageElement, Event>) => {
    const target = e.currentTarget;
    if (target.src !== DEFAULT_ROOM_FALLBACK_IMAGE) {
      target.onerror = null;
      target.src = DEFAULT_ROOM_FALLBACK_IMAGE;
    }
  };

  const handleCopyPhone = (phone: string, tenNguoiLienHe: string) => {
    if (!phone) return;
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(phone);
    }
    showSuccess(
      `Đã sao chép số điện thoại ${phone} của ${tenNguoiLienHe}!`,
      "Sao chép thành công",
      2
    );
  };

  const fetchDetailAndRelated = useCallback(async () => {
    if (!maPhong || Number.isNaN(maPhong)) {
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const homePayload = await HomeService.getHomeData();
      const validList = (homePayload.tinDang || []).filter((t) =>
        isAvailablePublicTinDang(t)
      );

      setAllRooms(validList);
      setKhuTroList((homePayload.khuTro || []) as KhuTroWithContact[]);
      setSystemTienIch(homePayload.tienIch || []);
      if (homePayload.giaDienNuoc) {
        setGiaDienNuoc(homePayload.giaDienNuoc);
      }
      setPhiDichVuList(homePayload.phiDichVu || []);

      let matchedRoom =
        validList.find(
          (t) =>
            Number(t.MaPhong) === Number(maPhong) ||
            Number(t.MaTin) === Number(maPhong)
        ) || null;

      // Fallback truy vấn trực tiếp chi tiết phòng nếu không có trong danh sách trang chủ
      if (!matchedRoom) {
        matchedRoom = await HomeService.getPublicRoomDetail(maPhong);
      }

      setCurrentRoom(matchedRoom);

      if (matchedRoom) {
        const imgs = extractRoomImageList(
          matchedRoom as unknown as TinDangItem
        );
        const firstPath = imgs.length > 0 ? imgs[0].DuongDan : null;
        setActiveImageUrl(resolveRoomImageUrl(firstPath));
      }
    } catch (err) {
      console.error("Lỗi khi tải trang chi tiết phòng:", err);
    } finally {
      setLoading(false);
    }
  }, [maPhong]);

  useEffect(() => {
    fetchDetailAndRelated();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [fetchDetailAndRelated]);

  const currentStatus = useMemo(() => {
    if (!currentRoom) return null;
    return getRoomStatusDisplay(currentRoom as unknown as TinDangItem);
  }, [currentRoom]);

  const detailImageList = useMemo<RoomImageObject[]>(() => {
    if (!currentRoom) return [];
    return extractRoomImageList(currentRoom as unknown as TinDangItem);
  }, [currentRoom]);

  const detailContact = useMemo(() => {
    if (!currentRoom) return null;
    return extractManagerContact(
      currentRoom as unknown as TinDangItem,
      khuTroList
    );
  }, [currentRoom, khuTroList]);

  const detailDiaChi = useMemo(() => {
    if (!currentRoom) return "";
    if (currentRoom.DiaChi) return String(currentRoom.DiaChi);
    const foundKhu = khuTroList.find(
      (k) => Number(k.MaKhu) === Number(currentRoom.MaKhu)
    );
    return foundKhu?.DiaChi || "Đang cập nhật địa chỉ";
  }, [currentRoom, khuTroList]);

  const detailSoNguoiToiDa = useMemo(() => {
    const raw = (currentRoom as unknown as { SoNguoiToiDa?: number })
      ?.SoNguoiToiDa;
    const parsed = Number(raw);
    return Number.isInteger(parsed) && parsed > 0 ? parsed : 2;
  }, [currentRoom]);

  const detailTienIchList = useMemo<TienIchItem[]>(() => {
    if (!currentRoom) return [];
    const anyRoom = currentRoom as unknown as {
      TienIch?: TienIchItem[];
      DanhSachTienIch?: TienIchItem[];
    };
    if (Array.isArray(anyRoom.TienIch) && anyRoom.TienIch.length > 0) {
      return anyRoom.TienIch;
    }
    if (
      Array.isArray(anyRoom.DanhSachTienIch) &&
      anyRoom.DanhSachTienIch.length > 0
    ) {
      return anyRoom.DanhSachTienIch;
    }
    return systemTienIch;
  }, [currentRoom, systemTienIch]);

  const phongTrongCount = useMemo(() => {
    return allRooms.filter(
      (t) => getRoomStatusDisplay(t as unknown as TinDangItem).key === "Trong"
    ).length;
  }, [allRooms]);

  const otherRoomList = useMemo(() => {
    if (!currentRoom) {
      return allRooms.filter((item) =>
        isVisiblePublicRoom(item as unknown as TinDangItem)
      );
    }

    const others = allRooms.filter(
      (item) =>
        Number(item.MaPhong) !== Number(currentRoom.MaPhong) &&
        isVisiblePublicRoom(item as unknown as TinDangItem)
    );

    others.sort((a, b) => {
      const aOrder = getRoomStatusDisplay(
        a as unknown as TinDangItem
      ).sortOrder;
      const bOrder = getRoomStatusDisplay(
        b as unknown as TinDangItem
      ).sortOrder;
      if (aOrder !== bOrder) return aOrder - bOrder;

      const aSameKhu = Number(a.MaKhu) === Number(currentRoom.MaKhu) ? 1 : 0;
      const bSameKhu = Number(b.MaKhu) === Number(currentRoom.MaKhu) ? 1 : 0;
      return bSameKhu - aSameKhu;
    });

    if (relatedFilter === "SAME_KHU") {
      return others.filter(
        (item) => Number(item.MaKhu) === Number(currentRoom.MaKhu)
      );
    }

    return others;
  }, [allRooms, currentRoom, relatedFilter]);

  const visibleOtherCount = useMemo(() => {
    if (!currentRoom) return 0;
    return allRooms.filter(
      (item) =>
        Number(item.MaPhong) !== Number(currentRoom.MaPhong) &&
        isVisiblePublicRoom(item as unknown as TinDangItem)
    ).length;
  }, [allRooms, currentRoom]);

  const sameKhuCount = useMemo(() => {
    if (!currentRoom) return 0;
    return allRooms.filter(
      (item) =>
        Number(item.MaPhong) !== Number(currentRoom.MaPhong) &&
        Number(item.MaKhu) === Number(currentRoom.MaKhu) &&
        isVisiblePublicRoom(item as unknown as TinDangItem)
    ).length;
  }, [allRooms, currentRoom]);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <HomeHeader
        {...({
          khuTroCount: khuTroList.length,
          phongTrongCount,
        } as Record<string, unknown>)}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 space-y-12">
        <nav
          aria-label="Breadcrumb"
          className="flex flex-wrap items-center justify-between gap-3 bg-white px-4 py-3 rounded-2xl border border-slate-200 shadow-2xs"
        >
          <ol className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-slate-500 list-none m-0 p-0">
            <li>
              <Link
                href="/"
                className="inline-flex items-center gap-1 hover:text-teal-700 transition"
              >
                <Home className="w-3.5 h-3.5 shrink-0" />
                <span>Trang chủ</span>
              </Link>
            </li>
            <li aria-hidden="true">
              <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
            </li>
            <li>
              <Link
                href="/#tin-dang"
                className="hover:text-teal-700 transition"
              >
                Danh sách phòng trọ
              </Link>
            </li>
            {currentRoom && (
              <>
                <li aria-hidden="true">
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                </li>
                <li className="text-slate-900 font-bold truncate max-w-xs sm:max-w-md">
                  Phòng {currentRoom.TenPhong} ({currentRoom.TenKhu})
                </li>
              </>
            )}
          </ol>

          <Link
            href="/"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 hover:bg-[#00FFCC] text-slate-900 border border-slate-200 hover:border-teal-300 transition"
          >
            <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
            <span>Quay lại trang chủ</span>
          </Link>
        </nav>

        {loading ? (
          <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-xs animate-pulse grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-7 space-y-4">
              <div className="w-full h-80 sm:h-96 bg-slate-100 rounded-2xl" />
              <div className="h-36 bg-slate-100 rounded-2xl" />
            </div>
            <div className="lg:col-span-5 space-y-5">
              <div className="h-28 bg-slate-100 rounded-2xl" />
              <div className="h-48 bg-slate-100 rounded-2xl" />
            </div>
          </div>
        ) : !currentRoom || !detailContact || !currentStatus ? (
          <div className="bg-white rounded-3xl border border-slate-200 p-10 text-center max-w-xl mx-auto shadow-xs space-y-4">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400">
              <SearchX className="w-6 h-6" />
            </div>
            <span className="inline-block px-3.5 py-1 rounded-full text-xs font-bold bg-[#00FFCC] text-slate-900 border border-teal-300">
              Không tìm thấy phòng
            </span>
            <h1 className="text-xl font-bold text-slate-900">
              Không tìm thấy thông tin phòng trọ này trong hệ thống
            </h1>
            <Link
              href="/#tin-dang"
              className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-[#00FFCC] hover:bg-[#00e6b8] text-slate-900 border border-teal-300 text-xs font-bold rounded-xl transition"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
              <span>Xem toàn bộ phòng tại trang chủ</span>
            </Link>
          </div>
        ) : (
          <article className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="px-5 sm:px-8 py-4 bg-[#00FFCC] text-slate-900 border-b border-teal-300 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-bold bg-white text-slate-900 border border-teal-400 shadow-2xs">
                  <Building2 className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                  <span>{currentRoom.TenKhu}</span>
                </span>
                <h1 className="text-lg sm:text-xl font-bold text-slate-900">
                  Chi Tiết Phòng {currentRoom.TenPhong}
                </h1>
              </div>

              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${currentStatus.badgeClass}`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${currentStatus.dotClass}`}
                />
                {currentStatus.label}
              </span>
            </div>

            <div className="p-5 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
              <div className="lg:col-span-7 space-y-5">
                <div className="relative w-full h-72 sm:h-96 rounded-2xl overflow-hidden bg-slate-100 border border-slate-200">
                  <img
                    src={activeImageUrl || DEFAULT_ROOM_FALLBACK_IMAGE}
                    alt={`Phòng ${currentRoom.TenPhong} - ${currentRoom.TenKhu}`}
                    onError={handleImageError}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute bottom-3 right-3">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-bold bg-white/90 text-slate-900 border border-slate-200/80 backdrop-blur-xs shadow-xs">
                      <Camera className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                      <span>{detailImageList.length || 1} hình ảnh thực tế</span>
                    </span>
                  </div>
                </div>

                {detailImageList.length > 0 && (
                  <div className="flex items-center gap-2.5 overflow-x-auto pb-2 pt-1">
                    {detailImageList.map((img) => {
                      const resolved = resolveRoomImageUrl(img.DuongDan);
                      const isSelected = activeImageUrl === resolved;
                      return (
                        <button
                          key={img.MaAnh}
                          type="button"
                          onClick={() => setActiveImageUrl(resolved)}
                          className={`relative w-24 h-16 rounded-xl overflow-hidden border-2 shrink-0 cursor-pointer transition ${
                            isSelected
                              ? "border-[#00FFCC] scale-105 shadow-xs"
                              : "border-slate-200 opacity-75 hover:opacity-100"
                          }`}
                        >
                          <img
                            src={resolved}
                            alt="Ảnh thu nhỏ phòng"
                            onError={handleImageError}
                            className="w-full h-full object-cover"
                          />
                          {Number(img.AnhChinh) === 1 && (
                            <span className="absolute bottom-0 inset-x-0 bg-[#00FFCC] text-slate-900 text-[9px] font-bold text-center">
                              Ảnh chính
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="space-y-2 pt-2 border-t border-slate-100">
                  <h2 className="flex items-center gap-2 text-base sm:text-lg font-bold text-slate-900">
                    <FileText className="w-4 h-4 text-teal-600 shrink-0" />
                    <span>{currentRoom.TieuDe}</span>
                  </h2>
                  <div className="text-xs text-slate-700 leading-relaxed bg-slate-50 p-4 sm:p-5 rounded-2xl border border-slate-200 whitespace-pre-line">
                    {currentRoom.MoTa ||
                      "Phòng sạch sẽ, thoáng mát, an ninh đảm bảo 24/7."}
                  </div>
                </div>
              </div>

              <div className="lg:col-span-5 flex flex-col justify-between space-y-6">
                <div className="space-y-5">
                  <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-[#00FFCC] text-slate-900 border border-teal-300">
                        <Building2 className="w-3.5 h-3.5 shrink-0" />
                        <span>{currentRoom.TenKhu}</span>
                      </span>
                      <span
                        className={`inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-0.5 rounded-full border ${currentStatus.badgeClass}`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${currentStatus.dotClass}`}
                        />
                        <span>{currentStatus.label}</span>
                      </span>
                    </div>
                    <p className="flex items-start gap-1.5 text-xs text-slate-600 pt-1">
                      <MapPin className="w-3.5 h-3.5 text-teal-600 shrink-0 mt-0.5" />
                      <span>
                        Địa chỉ: <strong>{detailDiaChi}</strong>
                      </span>
                    </p>
                    <p
                      suppressHydrationWarning
                      className="text-2xl sm:text-3xl font-extrabold text-teal-700 pt-1"
                    >
                      {formatVND(currentRoom.Gia)}{" "}
                      <span className="text-sm font-semibold text-slate-500">
                        / tháng
                      </span>
                    </p>
                  </div>

                  {/* Thông số phòng (Diện tích, Sức chứa, Giá điện, Giá nước) */}
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-1">
                      <span className="flex items-center gap-1 text-slate-500">
                        <Maximize2 className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                        <span>Diện tích</span>
                      </span>
                      <strong className="text-sm text-slate-900 block">
                        {Number(currentRoom.DienTich)} m<sup>2</sup>
                      </strong>
                    </div>
                    <div className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-1">
                      <span className="flex items-center gap-1 text-slate-500">
                        <Users className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                        <span>Sức chứa tối đa</span>
                      </span>
                      <strong className="text-sm text-slate-900 block">
                        {detailSoNguoiToiDa} người
                      </strong>
                    </div>
                    <div className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-1">
                      <span className="flex items-center gap-1 text-slate-500">
                        <Zap className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                        <span>Giá điện</span>
                      </span>
                      <strong
                        suppressHydrationWarning
                        className="text-sm text-slate-900 block"
                      >
                        {formatVND(giaDienNuoc.GiaDien)}/kWh
                      </strong>
                    </div>
                    <div className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-1">
                      <span className="flex items-center gap-1 text-slate-500">
                        <Droplets className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                        <span>Giá nước</span>
                      </span>
                      <strong
                        suppressHydrationWarning
                        className="text-sm text-slate-900 block"
                      >
                        {formatVND(giaDienNuoc.GiaNuoc)}/m³
                      </strong>
                    </div>
                  </div>

                  {/* Tiện ích đi kèm */}
                  <div>
                    <h3 className="flex items-center gap-1.5 text-xs font-bold text-slate-700 uppercase tracking-wider mb-2.5">
                      <Sparkles className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                      <span>Tiện ích đi kèm ({detailTienIchList.length})</span>
                    </h3>
                    <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                      {detailTienIchList.map((ti) => (
                        <div
                          key={ti.MaTI}
                          className="p-3 rounded-xl bg-[#00FFCC]/15 border border-teal-200 flex items-center justify-between gap-3"
                        >
                          <div className="flex items-start gap-2.5 min-w-0">
                            <div className="w-8 h-8 rounded-lg bg-white border border-teal-200/80 flex items-center justify-center shrink-0 mt-0.5 shadow-2xs">
                              {renderTienIchIcon(ti.TenTI, "w-4 h-4")}
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-slate-900">
                                {ti.TenTI}
                              </p>
                              {ti.MoTa && (
                                <p className="text-[11px] text-slate-600 mt-0.5">
                                  {ti.MoTa}
                                </p>
                              )}
                            </div>
                          </div>
                          <Check className="w-4 h-4 text-teal-700 shrink-0" />
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-white border border-slate-200 flex items-center justify-center text-teal-700 shrink-0">
                        <User className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 truncate">
                          Người phụ trách ({currentRoom.TenKhu})
                        </p>
                        <p className="text-sm font-bold text-slate-900 truncate">
                          {detailContact.tenQuanLy}
                        </p>
                      </div>
                    </div>
                    {detailContact.hasPhoneFromDB && (
                      <a
                        href={`tel:${detailContact.sdtHienThi.replace(/\s+/g, "")}`}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-white hover:bg-slate-100 text-slate-900 border border-slate-200 transition shrink-0"
                      >
                        <Phone className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                        <span>{detailContact.sdtHienThi}</span>
                      </a>
                    )}
                  </div>

                  {/* Nút Đặt cọc theo đúng trạng thái */}
                  {currentStatus.canBook ? (
                    <Link
                      href={`/datPhong/${currentRoom.MaPhong}`}
                      className="flex items-center justify-center gap-2 w-full px-4 py-3 bg-[#00FFCC] hover:bg-[#00e6b8] text-slate-900 border border-teal-300 text-xs sm:text-sm font-bold rounded-xl transition text-center no-underline shadow-xs"
                    >
                      <KeyRound className="w-4 h-4 shrink-0" />
                      <span>Đặt cọc giữ phòng ngay</span>
                    </Link>
                  ) : currentStatus.key === "DaDatCoc" ? (
                    <div className="flex items-center justify-center gap-2 w-full px-4 py-3 bg-orange-50 text-orange-600 border border-orange-200 text-xs font-bold rounded-xl text-center">
                      <Clock className="w-4 h-4 shrink-0" />
                      <span>
                        Phòng đang được cọc giữ chỗ — không thể đặt cọc thêm
                      </span>
                    </div>
                  ) : currentStatus.key === "DangThue" ? (
                    <div className="flex items-center justify-center gap-2 w-full px-4 py-3 bg-red-50 text-red-600 border border-red-200 text-xs font-bold rounded-xl text-center">
                      <Lock className="w-4 h-4 shrink-0" />
                      <span>Phòng đã cho thuê — không cho phép đặt cọc</span>
                    </div>
                  ) : (
                    <div className="flex items-center justify-center gap-2 w-full px-4 py-3 bg-slate-100 text-slate-600 border border-slate-200 text-xs font-bold rounded-xl text-center">
                      <Wrench className="w-4 h-4 shrink-0" />
                      <span>Phòng đang bảo trì</span>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2.5">
                    {detailContact.hasPhoneFromDB && (
                      <a
                        href={detailContact.zaloUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold bg-white hover:bg-blue-50 text-[#0068FF] border border-[#0068FF] transition text-center"
                      >
                        <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>Nhắn Zalo</span>
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setContactRoom(currentRoom as unknown as TinDangItem)
                      }
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-[#00FFCC] hover:bg-[#00e6b8] text-slate-900 border border-teal-300 text-xs font-bold rounded-xl transition text-center cursor-pointer"
                    >
                      <PhoneCall className="w-3.5 h-3.5 shrink-0" />
                      <span>Liên hệ quản lý</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </article>
        )}

        <BangGiaSection
          giaDienNuoc={giaDienNuoc}
          phiDichVuList={phiDichVuList}
        />

        {/* DANH SÁCH CÁC PHÒNG KHÁC Ở BÊN DƯỚI */}
        <section className="space-y-6 pt-4 border-t border-slate-200">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-[#00FFCC]/30 text-slate-900 border border-teal-300/70 mb-1.5">
                <Sparkles className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                <span>Tham khảo thêm</span>
              </span>
              <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                Các Phòng Trọ Khác Trong Hệ Thống ({otherRoomList.length})
              </h2>
            </div>

            {currentRoom && sameKhuCount > 0 && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setRelatedFilter("ALL")}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    relatedFilter === "ALL"
                      ? "bg-[#00FFCC] text-slate-900 border-teal-300"
                      : "bg-white text-slate-700 border-slate-200 hover:bg-slate-100"
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
                  <span>Tất cả phòng khác ({visibleOtherCount})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setRelatedFilter("SAME_KHU")}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    relatedFilter === "SAME_KHU"
                      ? "bg-[#00FFCC] text-slate-900 border-teal-300"
                      : "bg-white text-slate-700 border-slate-200 hover:bg-slate-100"
                  }`}
                >
                  <Building2 className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    Cùng {currentRoom.TenKhu} ({sameKhuCount})
                  </span>
                </button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {otherRoomList.map((room) => {
              const statusCfg = getRoomStatusDisplay(
                room as unknown as TinDangItem
              );
              const roomImageObjs = extractRoomImageList(
                room as unknown as TinDangItem
              );
              const firstImgPath =
                roomImageObjs.length > 0 ? roomImageObjs[0].DuongDan : null;
              const imageUrl = resolveRoomImageUrl(firstImgPath);
              const itemHref = `/phong/${room.MaPhong || room.MaTin}`;

              return (
                <article
                  key={room.MaPhong || room.MaTin}
                  className="group relative bg-white rounded-2xl border border-slate-200 shadow-xs hover:shadow-md hover:border-teal-300 transition overflow-hidden flex flex-col cursor-pointer"
                >
                  <Link
                    href={itemHref}
                    aria-label={`Xem chi tiết Phòng ${room.TenPhong} - ${room.TenKhu}`}
                    className="absolute inset-0 z-10"
                  />

                  <div className="relative h-48 w-full bg-slate-100 overflow-hidden">
                    <img
                      src={imageUrl}
                      alt={`Phòng ${room.TenPhong}`}
                      onError={handleImageError}
                      loading="lazy"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <div className="absolute top-3 left-3 max-w-[58%]">
                      <span className="inline-flex items-center gap-1 max-w-full px-2.5 py-1 rounded-lg text-[11px] font-bold bg-white/95 text-slate-900 border border-teal-300 backdrop-blur-xs shadow-xs">
                        <Building2 className="w-3 h-3 text-teal-700 shrink-0" />
                        <span className="truncate">{room.TenKhu}</span>
                      </span>
                    </div>
                    <div className="absolute top-3 right-3">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border ${statusCfg.badgeClass}`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${statusCfg.dotClass}`}
                        />
                        {statusCfg.label}
                      </span>
                    </div>
                    <div className="absolute bottom-3 right-3">
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-white/90 text-slate-800 border border-slate-200/80 backdrop-blur-xs shadow-xs">
                        <Camera className="w-3 h-3 text-teal-700 shrink-0" />
                        <span>{roomImageObjs.length || 1} ảnh</span>
                      </span>
                    </div>
                  </div>

                  <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                    <div>
                      <div className="flex items-baseline justify-between gap-2">
                        <h3 className="text-lg font-bold text-slate-900 group-hover:text-teal-700 transition">
                          Phòng {room.TenPhong}
                        </h3>
                        <span
                          className={`text-xs font-extrabold ${statusCfg.textClass}`}
                        >
                          {statusCfg.label}
                        </span>
                      </div>
                      <div className="mt-1 flex items-baseline justify-between gap-2">
                        <p
                          suppressHydrationWarning
                          className="text-base font-bold text-teal-700"
                        >
                          {formatVND(room.Gia)} / tháng
                        </p>
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500">
                          <Maximize2 className="w-3 h-3 shrink-0" />
                          <span>{Number(room.DienTich)} m²</span>
                        </span>
                      </div>
                    </div>

                    <footer className="pt-3 border-t border-slate-100 flex items-center gap-2">
                      <span className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-xl text-xs font-bold bg-slate-100 group-hover:bg-slate-200 text-slate-800 border border-slate-200 transition whitespace-nowrap shrink-0">
                        <Eye className="w-3.5 h-3.5 shrink-0" />
                        <span>Chi tiết</span>
                      </span>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setContactRoom(room as unknown as TinDangItem);
                        }}
                        className="relative z-20 flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-xl text-xs font-bold bg-white hover:bg-slate-100 text-slate-900 border border-slate-300 transition whitespace-nowrap cursor-pointer shadow-2xs"
                      >
                        <PhoneCall className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                        <span>Liên hệ</span>
                      </button>

                      {statusCfg.canBook ? (
                        <Link
                          href={`/datPhong/${room.MaPhong}`}
                          onClick={(e) => e.stopPropagation()}
                          className="relative z-20 flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-2 bg-[#00FFCC] hover:bg-[#00e6b8] text-slate-900 border border-teal-300 text-xs font-bold rounded-xl no-underline whitespace-nowrap transition shadow-2xs"
                        >
                          <KeyRound className="w-3.5 h-3.5 shrink-0" />
                          <span>Đặt cọc</span>
                        </Link>
                      ) : statusCfg.key === "DaDatCoc" ? (
                        <span
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                          }}
                          className="relative z-20 flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-2 bg-orange-50 text-orange-600 border border-orange-200 text-xs font-bold rounded-xl whitespace-nowrap cursor-not-allowed select-none"
                        >
                          <Clock className="w-3.5 h-3.5 shrink-0" />
                          <span>Đang được cọc</span>
                        </span>
                      ) : statusCfg.key === "BaoTri" ? (
                        <span
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                          }}
                          className="relative z-20 flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-2 bg-slate-100 text-slate-600 border border-slate-200 text-xs font-bold rounded-xl whitespace-nowrap cursor-not-allowed select-none"
                        >
                          <Wrench className="w-3.5 h-3.5 shrink-0" />
                          <span>Đang bảo trì</span>
                        </span>
                      ) : (
                        <span
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                          }}
                          className="relative z-20 flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-2 bg-red-50 text-red-600 border border-red-200 text-xs font-bold rounded-xl whitespace-nowrap cursor-not-allowed select-none"
                        >
                          <Lock className="w-3.5 h-3.5 shrink-0" />
                          <span>Đã cho thuê</span>
                        </span>
                      )}
                    </footer>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      </main>

      <ContactRoomModal
        contactRoom={contactRoom}
        khuTroList={khuTroList}
        onClose={() => setContactRoom(null)}
        onCopyPhone={handleCopyPhone}
      />

      <AiChatbotWidget
        isOpen={isChatOpen}
        onToggleOpen={() => setIsChatOpen((prev) => !prev)}
        onClose={() => setIsChatOpen(false)}
        tinDangList={allRooms as unknown as TinDangItem[]}
        khuTroList={khuTroList}
        giaDienNuoc={giaDienNuoc}
        onSelectContactRoom={(room) => setContactRoom(room)}
      />

      <AppFooter />
    </div>
  );
}