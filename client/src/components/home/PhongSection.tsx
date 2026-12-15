// client/src/components/home/PhongSection.tsx
"use client";

import { useMemo, useState, SyntheticEvent } from "react";
import Link from "next/link";
import {
  Home,
  Building2,
  LayoutGrid,
  DoorOpen,
  Clock,
  Banknote,
  Maximize2,
  RotateCcw,
  SearchX,
  Camera,
  MapPin,
  Sparkles,
  User,
  Phone,
  Eye,
  PhoneCall,
  KeyRound,
  Lock,
  Layers,
  Snowflake,
  Wifi,
  Bike,
  Wind,
  Thermometer,
  Shirt,
  Bed,
  Archive,
  Utensils,
  Bath,
  ShieldCheck,
  Sun,
  Armchair,
  Trash2,
  Tv,
  CheckCircle2,
} from "lucide-react";
import {
  resolveRoomImageUrl,
  DEFAULT_ROOM_FALLBACK_IMAGE,
} from "@/services/phongTro.service";
import { TienIchItem } from "@/services/home.service";

import {
  TinDangItem,
  KhuTroWithContact,
  extractManagerContact,
  formatVND,
  formatDateVN,
} from "./home.data";

export interface RoomImageObject {
  MaAnh: number;
  DuongDan: string;
  AnhChinh: number;
}

export interface FilterRangeOption {
  value: string;
  label: string;
}

interface PhongSectionProps {
  tinDangList: TinDangItem[];
  filteredTinDangList: TinDangItem[];
  khuTroList: KhuTroWithContact[];
  tienIchList: TienIchItem[];
  loading: boolean;
  selectedKhu: string;
  selectedMucGia: string;
  selectedDienTich: string;
  onChangeKhu: (val: string) => void;
  onChangeMucGia: (val: string) => void;
  onChangeDienTich: (val: string) => void;
  onResetFilters: () => void;
  onSelectContactRoom: (tin: TinDangItem) => void;
  onSelectDetailRoom?: (tin: TinDangItem) => void;
}

export type RoomStatusKey = "Trong" | "DaDatCoc" | "DangThue" | "BaoTri";

export interface RoomStatusDisplay {
  key: RoomStatusKey;
  label: string;
  textClass: string;
  badgeClass: string;
  dotClass: string;
  canBook: boolean;
  sortOrder: number;
}

// So khớp giá trị số (Giá / Diện tích) với key lọc động từ DB (hỗ trợ cả key cũ)
export function matchNumericFilter(value: number, filterKey: string): boolean {
  if (!filterKey || filterKey === "ALL") return true;
  if (!Number.isFinite(value)) return false;

  // Tương thích ngược với key cũ nếu có
  if (filterKey === "DUOI_25") return value < 2500000;
  if (filterKey === "TU_25_DEN_40") return value >= 2500000 && value <= 4000000;
  if (filterKey === "TREN_40") return value > 4000000;
  if (filterKey === "DUOI_20") return value < 20;
  if (filterKey === "TU_20_DEN_30") return value >= 20 && value <= 30;
  if (filterKey === "TREN_30") return value > 30;

  if (filterKey.startsWith("EXACT:")) {
    const target = Number(filterKey.slice(6));
    return Number.isFinite(target) && Math.abs(value - target) < 0.001;
  }
  if (filterKey.startsWith("LT:")) {
    const max = Number(filterKey.slice(3));
    return Number.isFinite(max) && value < max;
  }
  if (filterKey.startsWith("LTE:")) {
    const max = Number(filterKey.slice(4));
    return Number.isFinite(max) && value <= max;
  }
  if (filterKey.startsWith("GT:")) {
    const min = Number(filterKey.slice(3));
    return Number.isFinite(min) && value > min;
  }
  if (filterKey.startsWith("GTE:")) {
    const min = Number(filterKey.slice(4));
    return Number.isFinite(min) && value >= min;
  }
  if (filterKey.startsWith("RANGE:")) {
    const parts = filterKey.slice(6).split(":");
    const min = Number(parts[0]);
    const max = Number(parts[1]);
    return (
      Number.isFinite(min) &&
      Number.isFinite(max) &&
      value >= min &&
      value <= max
    );
  }

  return true;
}

// Sinh danh sách tùy chọn Mức giá thuê động theo dữ liệu phòng thực tế trong DB
export function buildPriceFilterOptions(
  rooms: TinDangItem[]
): FilterRangeOption[] {
  const prices = rooms
    .map((r) => Number(r.Gia))
    .filter((v) => Number.isFinite(v) && v > 0);
  const uniquePrices = Array.from(new Set(prices)).sort((a, b) => a - b);

  if (uniquePrices.length === 0) return [];

  // Nếu DB có <= 5 mức giá khác nhau -> hiển thị trực tiếp đúng các mức giá thực tế
  if (uniquePrices.length <= 5) {
    return uniquePrices.map((price) => ({
      value: `EXACT:${price}`,
      label: formatVND(price),
    }));
  }

  // Nếu DB có nhiều mức giá (> 5) -> chia 3 khoảng cân bằng làm tròn đẹp theo min/max DB
  const min = uniquePrices[0];
  const max = uniquePrices[uniquePrices.length - 1];
  const stepUnit = max - min < 2_000_000 ? 100_000 : 500_000;

  const roundStep = (n: number) => Math.round(n / stepUnit) * stepUnit;
  const rawT1 = roundStep(uniquePrices[Math.floor(uniquePrices.length / 3)]);
  const rawT2 = roundStep(
    uniquePrices[Math.floor((uniquePrices.length * 2) / 3)]
  );

  const thresholds = Array.from(new Set([rawT1, rawT2]))
    .filter((t) => t > min && t < max)
    .sort((a, b) => a - b);

  let candidates: FilterRangeOption[] = [];
  if (thresholds.length === 2) {
    const [t1, t2] = thresholds;
    candidates = [
      { value: `LT:${t1}`, label: `Dưới ${formatVND(t1)}` },
      {
        value: `RANGE:${t1}:${t2}`,
        label: `Từ ${formatVND(t1)} - ${formatVND(t2)}`,
      },
      { value: `GT:${t2}`, label: `Trên ${formatVND(t2)}` },
    ];
  } else if (thresholds.length === 1) {
    const [t1] = thresholds;
    candidates = [
      { value: `LT:${t1}`, label: `Dưới ${formatVND(t1)}` },
      { value: `GTE:${t1}`, label: `Từ ${formatVND(t1)} trở lên` },
    ];
  } else {
    return uniquePrices.map((price) => ({
      value: `EXACT:${price}`,
      label: formatVND(price),
    }));
  }

  return candidates.filter((opt) =>
    prices.some((p) => matchNumericFilter(p, opt.value))
  );
}

// Sinh danh sách tùy chọn Diện tích phòng động theo dữ liệu phòng thực tế trong DB
export function buildAreaFilterOptions(
  rooms: TinDangItem[]
): FilterRangeOption[] {
  const areas = rooms
    .map((r) => Number(r.DienTich))
    .filter((v) => Number.isFinite(v) && v > 0);
  const uniqueAreas = Array.from(new Set(areas)).sort((a, b) => a - b);

  if (uniqueAreas.length === 0) return [];

  // Nếu DB có <= 5 mức diện tích khác nhau -> hiển thị trực tiếp từng diện tích thực tế
  if (uniqueAreas.length <= 5) {
    return uniqueAreas.map((area) => ({
      value: `EXACT:${area}`,
      label: `${area} m²`,
    }));
  }

  // Nếu DB có nhiều mức diện tích (> 5) -> chia 3 khoảng cân bằng theo min/max DB
  const min = uniqueAreas[0];
  const max = uniqueAreas[uniqueAreas.length - 1];
  const stepUnit = max - min >= 15 ? 5 : 1;

  const roundStep = (n: number) => Math.round(n / stepUnit) * stepUnit;
  const rawT1 = roundStep(uniqueAreas[Math.floor(uniqueAreas.length / 3)]);
  const rawT2 = roundStep(
    uniqueAreas[Math.floor((uniqueAreas.length * 2) / 3)]
  );

  const thresholds = Array.from(new Set([rawT1, rawT2]))
    .filter((t) => t > min && t < max)
    .sort((a, b) => a - b);

  let candidates: FilterRangeOption[] = [];
  if (thresholds.length === 2) {
    const [t1, t2] = thresholds;
    candidates = [
      { value: `LT:${t1}`, label: `Dưới ${t1} m²` },
      { value: `RANGE:${t1}:${t2}`, label: `Từ ${t1} m² - ${t2} m²` },
      { value: `GT:${t2}`, label: `Trên ${t2} m²` },
    ];
  } else if (thresholds.length === 1) {
    const [t1] = thresholds;
    candidates = [
      { value: `LT:${t1}`, label: `Dưới ${t1} m²` },
      { value: `GTE:${t1}`, label: `Từ ${t1} m² trở lên` },
    ];
  } else {
    return uniqueAreas.map((area) => ({
      value: `EXACT:${area}`,
      label: `${area} m²`,
    }));
  }

  return candidates.filter((opt) =>
    areas.some((a) => matchNumericFilter(a, opt.value))
  );
}

// Trả về icon riêng phù hợp theo tên từng tiện ích (dùng chung cho PhongSection & ChiTietPhongClient)
export function renderTienIchIcon(
  tenTI?: string,
  sizeClass: string = "w-3.5 h-3.5"
) {
  const name = (tenTI || "").toLowerCase();

  if (name.includes("gác") || name.includes("lửng")) {
    return <Layers className={`${sizeClass} text-teal-700 shrink-0`} />;
  }
  if (
    name.includes("máy lạnh") ||
    name.includes("điều hòa") ||
    name.includes("điều hoà")
  ) {
    return <Snowflake className={`${sizeClass} text-sky-600 shrink-0`} />;
  }
  if (
    name.includes("wifi") ||
    name.includes("internet") ||
    name.includes("mạng")
  ) {
    return <Wifi className={`${sizeClass} text-indigo-600 shrink-0`} />;
  }
  if (name.includes("xe") || name.includes("bãi")) {
    return <Bike className={`${sizeClass} text-emerald-700 shrink-0`} />;
  }
  if (name.includes("quạt") || name.includes("gió")) {
    return <Wind className={`${sizeClass} text-cyan-600 shrink-0`} />;
  }
  if (name.includes("tủ lạnh")) {
    return <Thermometer className={`${sizeClass} text-blue-600 shrink-0`} />;
  }
  if (name.includes("giặt")) {
    return <Shirt className={`${sizeClass} text-violet-600 shrink-0`} />;
  }
  if (name.includes("giường") || name.includes("nệm")) {
    return <Bed className={`${sizeClass} text-amber-700 shrink-0`} />;
  }
  if (name.includes("tủ")) {
    return <Archive className={`${sizeClass} text-amber-600 shrink-0`} />;
  }
  if (name.includes("bếp") || name.includes("nấu")) {
    return <Utensils className={`${sizeClass} text-orange-600 shrink-0`} />;
  }
  if (
    name.includes("wc") ||
    name.includes("toilet") ||
    name.includes("nhà vệ sinh") ||
    name.includes("tắm") ||
    name.includes("nước nóng")
  ) {
    return <Bath className={`${sizeClass} text-sky-700 shrink-0`} />;
  }
  if (name.includes("rác") || name.includes("vệ sinh")) {
    return <Trash2 className={`${sizeClass} text-emerald-700 shrink-0`} />;
  }
  if (
    name.includes("camera") ||
    name.includes("an ninh") ||
    name.includes("bảo vệ")
  ) {
    return <ShieldCheck className={`${sizeClass} text-emerald-600 shrink-0`} />;
  }
  if (
    name.includes("vân tay") ||
    name.includes("thẻ từ") ||
    name.includes("khóa")
  ) {
    return <KeyRound className={`${sizeClass} text-teal-700 shrink-0`} />;
  }
  if (
    name.includes("ban công") ||
    name.includes("cửa sổ") ||
    name.includes("thoáng")
  ) {
    return <Sun className={`${sizeClass} text-amber-500 shrink-0`} />;
  }
  if (
    name.includes("bàn") ||
    name.includes("ghế") ||
    name.includes("nội thất")
  ) {
    return <Armchair className={`${sizeClass} text-stone-600 shrink-0`} />;
  }
  if (name.includes("tivi") || name.includes("tv")) {
    return <Tv className={`${sizeClass} text-slate-700 shrink-0`} />;
  }
  if (name.includes("giờ") || name.includes("tự do") || name.includes("24/7")) {
    return <Clock className={`${sizeClass} text-teal-600 shrink-0`} />;
  }

  return <CheckCircle2 className={`${sizeClass} text-teal-700 shrink-0`} />;
}

export function formatDateSafe(dateVal?: string | Date | null): string {
  if (!dateVal) return "Cập nhật mới nhất";
  const result = formatDateVN(String(dateVal));
  return result?.formattedDate || "Cập nhật mới nhất";
}

// Xác định trạng thái phòng chuẩn V2-Clean (3 trạng thái gốc + giữ chỗ dẫn xuất từ DatPhong)
export function getRoomStatusDisplay(tin: TinDangItem): RoomStatusDisplay {
  const anyTin = tin as any;
  const raw = String(
    anyTin?.TrangThaiPhong ??
      anyTin?.PhongTrangThai ??
      (anyTin?.TrangThai !== "DangHienThi" ? anyTin?.TrangThai : "Trong") ??
      "Trong"
  )
    .trim()
    .toLowerCase();

  // 1. Đã cho thuê
  if (["dangthue", "đang thuê", "dachothue", "đã cho thuê"].includes(raw)) {
    return {
      key: "DangThue",
      label: "Đã cho thuê",
      textClass: "text-red-600",
      badgeClass: "bg-red-50 text-red-600 border-red-300",
      dotClass: "bg-red-500",
      canBook: false,
      sortOrder: 3,
    };
  }

  // 2. Đang bảo trì
  if (["baotri", "bảo trì", "đang bảo trì"].includes(raw)) {
    return {
      key: "BaoTri",
      label: "Đang bảo trì",
      textClass: "text-slate-600",
      badgeClass: "bg-slate-100 text-slate-600 border-slate-300",
      dotClass: "bg-slate-400",
      canBook: false,
      sortOrder: 4,
    };
  }

  // 3. Đang được cọc (dẫn xuất từ DatPhong) -> Màu cam, không cho đặt cọc thêm
  const isDerivedReserved =
    Number(anyTin?.DangDuocDatCoc) === 1 ||
    Number(anyTin?.DangCoDonCoc) === 1 ||
    anyTin?.CoTheDatCoc === false;

  if (
    ["dadatcoc", "đã đặt cọc", "danggiucho", "đang giữ chỗ"].includes(raw) ||
    isDerivedReserved
  ) {
    return {
      key: "DaDatCoc",
      label: "Đang được cọc",
      textClass: "text-orange-600",
      badgeClass: "bg-orange-50 text-orange-600 border-orange-300",
      dotClass: "bg-orange-500",
      canBook: false,
      sortOrder: 2,
    };
  }

  // 4. Còn trống & chưa đặt cọc -> Màu xanh lá, cho phép đặt cọc
  return {
    key: "Trong",
    label: "Còn trống",
    textClass: "text-emerald-600",
    badgeClass: "bg-emerald-50 text-emerald-600 border-emerald-300",
    dotClass: "bg-emerald-500",
    canBook: true,
    sortOrder: 1,
  };
}

// Chỉ cho phép hiển thị phòng Còn trống hoặc Đang được cọc ra ngoài trang chủ
export function isVisiblePublicRoom(tin: TinDangItem): boolean {
  if (!tin) return false;
  const statusKey = getRoomStatusDisplay(tin).key;
  return statusKey === "Trong" || statusKey === "DaDatCoc";
}

export function extractRoomImageList(tin: TinDangItem): RoomImageObject[] {
  const anyTin = tin as any;
  const rawList: RoomImageObject[] = [];

  const sourceArray = Array.isArray(anyTin.DanhSachAnh)
    ? anyTin.DanhSachAnh
    : Array.isArray(anyTin.AnhPhongList)
      ? anyTin.AnhPhongList
      : [];

  sourceArray.forEach((item: any, idx: number) => {
    if (
      item &&
      typeof item === "object" &&
      typeof item.DuongDan === "string" &&
      item.DuongDan.trim()
    ) {
      rawList.push({
        MaAnh: Number(item.MaAnh) || idx + 1,
        DuongDan: item.DuongDan.trim(),
        AnhChinh: Number(item.AnhChinh) === 1 ? 1 : 0,
      });
    } else if (typeof item === "string" && item.trim()) {
      rawList.push({
        MaAnh: idx + 1,
        DuongDan: item.trim(),
        AnhChinh: idx === 0 ? 1 : 0,
      });
    }
  });

  if (
    rawList.length === 0 &&
    typeof tin.AnhDaiDien === "string" &&
    tin.AnhDaiDien.trim()
  ) {
    rawList.push({
      MaAnh: 1,
      DuongDan: tin.AnhDaiDien.trim(),
      AnhChinh: 1,
    });
  }

  const seenUrls = new Set<string>();
  const uniqueList: RoomImageObject[] = [];

  for (const img of rawList) {
    const resolved = resolveRoomImageUrl(img.DuongDan);
    if (!seenUrls.has(resolved)) {
      seenUrls.add(resolved);
      uniqueList.push(img);
    }
  }

  uniqueList.sort((a, b) => Number(b.AnhChinh) - Number(a.AnhChinh));
  return uniqueList;
}

export default function PhongSection({
  tinDangList,
  filteredTinDangList,
  khuTroList,
  tienIchList,
  loading,
  selectedKhu,
  selectedMucGia,
  selectedDienTich,
  onChangeKhu,
  onChangeMucGia,
  onChangeDienTich,
  onResetFilters,
  onSelectContactRoom,
  onSelectDetailRoom,
}: PhongSectionProps) {
  const [selectedTrangThai, setSelectedTrangThai] = useState<
    "ALL" | "Trong" | "DaDatCoc"
  >("ALL");

  const handleImageError = (e: SyntheticEvent<HTMLImageElement, Event>) => {
    const target = e.currentTarget;
    if (target.src !== DEFAULT_ROOM_FALLBACK_IMAGE) {
      target.onerror = null;
      target.src = DEFAULT_ROOM_FALLBACK_IMAGE;
    }
  };

  // Toàn bộ phòng đang mở (Còn trống + Đang được cọc) từ DB
  const publicRooms = useMemo(
    () => (tinDangList || []).filter(isVisiblePublicRoom),
    [tinDangList]
  );

  // Tập phòng theo nút lọc nhanh trạng thái (dùng để đếm chéo cho từng option lọc)
  const statusScopedRooms = useMemo(() => {
    if (selectedTrangThai === "ALL") return publicRooms;
    return publicRooms.filter(
      (room) => getRoomStatusDisplay(room).key === selectedTrangThai
    );
  }, [publicRooms, selectedTrangThai]);

  // Danh sách option Mức giá & Diện tích sinh tự động từ DB (độc lập nhau)
  const priceOptions = useMemo(
    () => buildPriceFilterOptions(publicRooms),
    [publicRooms]
  );

  const areaOptions = useMemo(
    () => buildAreaFilterOptions(publicRooms),
    [publicRooms]
  );

  // Đếm số phòng khớp chéo cho từng Cơ sở / Mức giá / Diện tích
  const khuMatchCounts = useMemo(() => {
    const map = new Map<string, number>();
    let allCount = 0;

    for (const room of statusScopedRooms) {
      if (
        matchNumericFilter(Number(room.Gia) || 0, selectedMucGia) &&
        matchNumericFilter(Number(room.DienTich) || 0, selectedDienTich)
      ) {
        allCount += 1;
        const key = String(room.MaKhu);
        map.set(key, (map.get(key) || 0) + 1);
      }
    }

    return { allCount, map };
  }, [statusScopedRooms, selectedMucGia, selectedDienTich]);

  const priceMatchCounts = useMemo(() => {
    const base = statusScopedRooms.filter(
      (room) =>
        (selectedKhu === "ALL" || String(room.MaKhu) === selectedKhu) &&
        matchNumericFilter(Number(room.DienTich) || 0, selectedDienTich)
    );
    const map = new Map<string, number>();
    for (const opt of priceOptions) {
      map.set(
        opt.value,
        base.filter((r) => matchNumericFilter(Number(r.Gia) || 0, opt.value))
          .length
      );
    }
    return { allCount: base.length, map };
  }, [statusScopedRooms, selectedKhu, selectedDienTich, priceOptions]);

  const areaMatchCounts = useMemo(() => {
    const base = statusScopedRooms.filter(
      (room) =>
        (selectedKhu === "ALL" || String(room.MaKhu) === selectedKhu) &&
        matchNumericFilter(Number(room.Gia) || 0, selectedMucGia)
    );
    const map = new Map<string, number>();
    for (const opt of areaOptions) {
      map.set(
        opt.value,
        base.filter((r) =>
          matchNumericFilter(Number(r.DienTich) || 0, opt.value)
        ).length
      );
    }
    return { allCount: base.length, map };
  }, [statusScopedRooms, selectedKhu, selectedMucGia, areaOptions]);

  // Thống kê chỉ tính phòng Còn trống và Đang được cọc
  const roomCounts = useMemo(() => {
    const counts = {
      total: 0,
      Trong: 0,
      DaDatCoc: 0,
    };

    publicRooms.forEach((room) => {
      const st = getRoomStatusDisplay(room);
      if (st.key === "Trong") {
        counts.Trong += 1;
        counts.total += 1;
      } else if (st.key === "DaDatCoc") {
        counts.DaDatCoc += 1;
        counts.total += 1;
      }
    });

    return counts;
  }, [publicRooms]);

  // Lọc chính xác theo đủ 4 tiêu chí độc lập (Khu + Giá + Diện tích + Trạng thái)
  const displayRooms = useMemo(() => {
    const sourceList =
      filteredTinDangList && filteredTinDangList.length > 0
        ? filteredTinDangList
        : tinDangList || [];

    const list = sourceList.filter((room) => {
      if (!isVisiblePublicRoom(room)) return false;
      if (
        selectedTrangThai !== "ALL" &&
        getRoomStatusDisplay(room).key !== selectedTrangThai
      ) {
        return false;
      }
      if (selectedKhu !== "ALL" && String(room.MaKhu) !== selectedKhu) {
        return false;
      }
      if (!matchNumericFilter(Number(room.Gia) || 0, selectedMucGia)) {
        return false;
      }
      if (!matchNumericFilter(Number(room.DienTich) || 0, selectedDienTich)) {
        return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      const orderDiff =
        getRoomStatusDisplay(a).sortOrder - getRoomStatusDisplay(b).sortOrder;
      if (orderDiff !== 0) return orderDiff;
      if (Number(a.MaKhu) !== Number(b.MaKhu)) {
        return Number(a.MaKhu) - Number(b.MaKhu);
      }
      return Number(a.MaPhong) - Number(b.MaPhong);
    });
  }, [
    filteredTinDangList,
    tinDangList,
    selectedTrangThai,
    selectedKhu,
    selectedMucGia,
    selectedDienTich,
  ]);

  const handleResetAll = () => {
    setSelectedTrangThai("ALL");
    onResetFilters();
  };

  const hasActiveFilter =
    selectedKhu !== "ALL" ||
    selectedMucGia !== "ALL" ||
    selectedDienTich !== "ALL" ||
    selectedTrangThai !== "ALL";

  return (
    <section id="tin-dang" className="space-y-6 scroll-mt-20">
      {/* Neo dự phòng cho các nút cuộn #danh-sach-phong */}
      <div id="danh-sach-phong" className="scroll-mt-20" />

      {/* Tiêu đề & thống kê trạng thái phòng */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-[#00FFCC]/30 text-slate-900 border border-teal-300/70 mb-2">
            <Home className="w-3.5 h-3.5 text-teal-700 shrink-0" />
            <span>Hệ thống phòng trọ trực tuyến</span>
          </span>
          <h2 className="text-2xl sm:text-3xl font-bold text-slate-900">
            Danh Sách Phòng Đang Mở ({displayRooms.length}/{roomCounts.total})
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Hiển thị các phòng{" "}
            <strong className="text-emerald-600">Còn trống</strong> và{" "}
            <strong className="text-orange-600">Đang được cọc</strong> — chỉ
            phòng <strong className="text-emerald-600">Còn trống</strong> mới hỗ
            trợ đặt cọc giữ chỗ.
          </p>
        </div>

        {/* Các nút lọc nhanh (Tất cả / Còn trống / Đang được cọc) */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedTrangThai("ALL")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
              selectedTrangThai === "ALL"
                ? "bg-[#00FFCC] text-slate-900 border-teal-300"
                : "bg-white text-slate-700 border-slate-200 hover:bg-[#00FFCC]/20"
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
            <span>Tất cả ({roomCounts.total})</span>
          </button>

          <button
            type="button"
            onClick={() => setSelectedTrangThai("Trong")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
              selectedTrangThai === "Trong"
                ? "bg-emerald-600 text-white border-emerald-600"
                : "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100"
            }`}
          >
            <DoorOpen className="w-3.5 h-3.5 shrink-0" />
            <span>Còn trống ({roomCounts.Trong})</span>
          </button>

          <button
            type="button"
            onClick={() => setSelectedTrangThai("DaDatCoc")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
              selectedTrangThai === "DaDatCoc"
                ? "bg-orange-500 text-white border-orange-500"
                : "bg-orange-50 text-orange-700 border-orange-200 hover:bg-orange-100"
            }`}
          >
            <Clock className="w-3.5 h-3.5 shrink-0" />
            <span>Đang được cọc ({roomCounts.DaDatCoc})</span>
          </button>
        </div>
      </div>

      {/* Bộ lọc đa tiêu chí độc lập & sinh động theo dữ liệu DB */}
      <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-2xs grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div>
          <label className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500 uppercase mb-1">
            <Building2 className="w-3.5 h-3.5 text-teal-600 shrink-0" />
            <span>Cơ sở / Khu trọ</span>
          </label>
          <select
            value={selectedKhu}
            onChange={(e) => onChangeKhu(e.target.value)}
            className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#00FFCC]"
          >
            <option value="ALL">
              Tất cả cơ sở ({khuMatchCounts.allCount} phòng)
            </option>
            {khuTroList.map((khu) => {
              const count = khuMatchCounts.map.get(String(khu.MaKhu)) || 0;
              return (
                <option key={khu.MaKhu} value={String(khu.MaKhu)}>
                  {khu.TenKhu} ({count} phòng)
                </option>
              );
            })}
          </select>
        </div>

        <div>
          <label className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500 uppercase mb-1">
            <Banknote className="w-3.5 h-3.5 text-teal-600 shrink-0" />
            <span>Mức giá thuê</span>
          </label>
          <select
            value={selectedMucGia}
            onChange={(e) => onChangeMucGia(e.target.value)}
            className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#00FFCC]"
          >
            <option value="ALL">
              Tất cả mức giá ({priceMatchCounts.allCount} phòng)
            </option>
            {priceOptions.map((opt) => {
              const count = priceMatchCounts.map.get(opt.value) || 0;
              return (
                <option key={opt.value} value={opt.value}>
                  {opt.label} ({count} phòng)
                </option>
              );
            })}
          </select>
        </div>

        <div>
          <label className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500 uppercase mb-1">
            <Maximize2 className="w-3.5 h-3.5 text-teal-600 shrink-0" />
            <span>Diện tích phòng</span>
          </label>
          <select
            value={selectedDienTich}
            onChange={(e) => onChangeDienTich(e.target.value)}
            className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#00FFCC]"
          >
            <option value="ALL">
              Tất cả diện tích ({areaMatchCounts.allCount} phòng)
            </option>
            {areaOptions.map((opt) => {
              const count = areaMatchCounts.map.get(opt.value) || 0;
              return (
                <option key={opt.value} value={opt.value}>
                  {opt.label} ({count} phòng)
                </option>
              );
            })}
          </select>
        </div>

        <div className="flex items-end">
          <button
            type="button"
            onClick={handleResetAll}
            disabled={!hasActiveFilter}
            className={`w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold border border-teal-300 bg-[#00FFCC] text-slate-900 transition ${
              hasActiveFilter
                ? "hover:bg-[#00e6b8] cursor-pointer"
                : "opacity-50 cursor-not-allowed"
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5 shrink-0" />
            <span>Đặt lại bộ lọc</span>
          </button>
        </div>
      </div>

      {/* Danh sách thẻ phòng */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3, 4, 5, 6].map((idx) => (
            <div
              key={idx}
              className="bg-white rounded-2xl border border-slate-200 overflow-hidden animate-pulse"
            >
              <div className="h-48 bg-slate-200" />
              <div className="p-5 space-y-3">
                <div className="h-5 bg-slate-200 rounded w-1/2" />
                <div className="h-4 bg-slate-200 rounded w-1/3" />
                <div className="h-10 bg-slate-100 rounded" />
              </div>
            </div>
          ))}
        </div>
      ) : displayRooms.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-3">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400">
            <SearchX className="w-6 h-6" />
          </div>
          <p className="text-base font-bold text-slate-800">
            Không tìm thấy phòng trọ nào khớp với bộ lọc hiện tại
          </p>
          <p className="text-xs text-slate-500">
            Vui lòng thử chọn lại cơ sở, mức giá, diện tích hoặc đặt lại bộ lọc.
          </p>
          {hasActiveFilter && (
            <button
              type="button"
              onClick={handleResetAll}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#00FFCC] hover:bg-[#00e6b8] text-slate-900 text-xs font-bold border border-teal-300 transition cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" />
              <span>Xem tất cả phòng đang mở</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {displayRooms.map((tin) => {
            const statusCfg = getRoomStatusDisplay(tin);
            const contact = extractManagerContact(tin, khuTroList);
            const roomImages = extractRoomImageList(tin);
            const mainImage = resolveRoomImageUrl(
              roomImages.length > 0 ? roomImages[0].DuongDan : tin.AnhDaiDien
            );

            const roomTienIch: TienIchItem[] =
              Array.isArray((tin as any).TienIch) &&
              (tin as any).TienIch.length > 0
                ? (tin as any).TienIch
                : Array.isArray((tin as any).DanhSachTienIch) &&
                    (tin as any).DanhSachTienIch.length > 0
                  ? (tin as any).DanhSachTienIch
                  : [];

            const detailHref = `/phong/${tin.MaPhong || tin.MaTin}`;

            return (
              <article
                key={tin.MaPhong || tin.MaTin}
                className="group relative bg-white rounded-2xl border border-slate-200 shadow-xs hover:shadow-md hover:border-teal-300 transition overflow-hidden flex flex-col cursor-pointer"
              >
                {/* Lớp phủ toàn thẻ: bấm vào ảnh hoặc bất kỳ chữ nào bên dưới đều mở chi tiết phòng */}
                {onSelectDetailRoom ? (
                  <button
                    type="button"
                    onClick={() => onSelectDetailRoom(tin)}
                    aria-label={`Xem chi tiết Phòng ${tin.TenPhong} - ${tin.TenKhu}`}
                    className="absolute inset-0 z-10 cursor-pointer bg-transparent border-0 p-0"
                  />
                ) : (
                  <Link
                    href={detailHref}
                    aria-label={`Xem chi tiết Phòng ${tin.TenPhong} - ${tin.TenKhu}`}
                    className="absolute inset-0 z-10"
                  />
                )}

                {/* Ảnh phòng & nhãn khu trọ + trạng thái (100% nhãn nền sáng) */}
                <div className="relative h-52 w-full bg-slate-100 overflow-hidden">
                  <img
                    src={mainImage}
                    alt={`Phòng ${tin.TenPhong} - ${tin.TenKhu}`}
                    onError={handleImageError}
                    loading="lazy"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />

                  {/* Khu trọ */}
                  <div className="absolute top-3 left-3 max-w-[58%]">
                    <span className="inline-flex items-center gap-1 max-w-full px-2.5 py-1 rounded-lg text-[11px] font-bold bg-white/95 text-slate-900 border border-teal-300 backdrop-blur-xs shadow-xs">
                      <Building2 className="w-3 h-3 text-teal-700 shrink-0" />
                      <span className="truncate">{tin.TenKhu}</span>
                    </span>
                  </div>

                  {/* Badge trạng thái: Xanh lá (Còn trống) / Cam (Đang được cọc) */}
                  <div className="absolute top-3 right-3">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border shadow-2xs ${statusCfg.badgeClass}`}
                    >
                      <span
                        className={`w-2 h-2 rounded-full ${statusCfg.dotClass}`}
                      />
                      {statusCfg.label}
                    </span>
                  </div>

                  {/* Số lượng ảnh */}
                  <div className="absolute bottom-3 right-3">
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-white/90 text-slate-800 border border-slate-200/80 backdrop-blur-xs shadow-xs">
                      <Camera className="w-3 h-3 text-teal-700 shrink-0" />
                      <span>{roomImages.length || 1} ảnh</span>
                    </span>
                  </div>
                </div>

                {/* Nội dung thông tin phòng */}
                <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                  <div className="space-y-3">
                    {/* Tên phòng + Trạng thái chữ màu */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="text-lg font-bold text-slate-900 group-hover:text-teal-700 transition">
                          Phòng {tin.TenPhong}
                        </h3>
                        <p className="flex items-center gap-1 text-xs text-slate-500 mt-0.5">
                          <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="line-clamp-1">
                            {(tin as any).DiaChi || tin.TenKhu}
                          </span>
                        </p>
                      </div>

                      <span
                        className={`text-xs font-bold whitespace-nowrap pt-1 ${statusCfg.textClass}`}
                      >
                        {statusCfg.label}
                      </span>
                    </div>

                    {/* Giá & diện tích */}
                    <div className="flex items-baseline justify-between gap-2 pt-2 border-t border-slate-100">
                      <p
                        suppressHydrationWarning
                        className="text-lg font-bold text-teal-700"
                      >
                        {formatVND(Number(tin.Gia))}
                        <span className="text-xs font-medium text-slate-500">
                          {" "}
                          / tháng
                        </span>
                      </p>
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 bg-slate-100 px-2.5 py-1 rounded-lg">
                        <Maximize2 className="w-3 h-3 text-slate-500 shrink-0" />
                        <span>{Number(tin.DienTich)} m²</span>
                      </span>
                    </div>

                    {/* Tiện ích nổi bật — mỗi tiện ích có icon riêng */}
                    <div className="flex flex-wrap gap-1.5">
                      {roomTienIch.length > 0 ? (
                        <>
                          {roomTienIch.slice(0, 4).map((ti) => (
                            <span
                              key={ti.MaTI}
                              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#00FFCC]/20 text-slate-800 border border-teal-200"
                            >
                              {renderTienIchIcon(ti.TenTI, "w-3 h-3")}
                              <span>{ti.TenTI}</span>
                            </span>
                          ))}
                          {roomTienIch.length > 4 && (
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-600">
                              +{roomTienIch.length - 4}
                            </span>
                          )}
                        </>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] text-slate-400 italic">
                          <Sparkles className="w-3 h-3 shrink-0" />
                          <span>
                            Đầy đủ tiện ích tiêu chuẩn ({tienIchList.length})
                          </span>
                        </span>
                      )}
                    </div>

                    {/* Thông tin quản lý cơ sở */}
                    <div className="text-[11px] text-slate-500 flex items-center justify-between pt-1 gap-2">
                      <span className="inline-flex items-center gap-1 truncate">
                        <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="truncate">
                          Quản lý:{" "}
                          <strong className="text-slate-700">
                            {contact.tenQuanLy}
                          </strong>
                        </span>
                      </span>
                      {contact.hasPhoneFromDB && (
                        <span className="inline-flex items-center gap-1 font-semibold text-slate-700 shrink-0">
                          <Phone className="w-3 h-3 text-teal-600 shrink-0" />
                          <span>{contact.sdtHienThi}</span>
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Thanh nút hành động: Chi tiết | Liên hệ | Đặt cọc */}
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
                        onSelectContactRoom(tin);
                      }}
                      aria-label={`Liên hệ thuê Phòng ${tin.TenPhong} tại ${tin.TenKhu}`}
                      className="relative z-20 flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-xl text-xs font-bold bg-white hover:bg-slate-100 text-slate-900 border border-slate-300 transition whitespace-nowrap cursor-pointer shadow-2xs"
                    >
                      <PhoneCall className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                      <span>Liên hệ</span>
                    </button>

                    {/* Chỉ cho đặt cọc khi phòng Còn trống và chưa đặt cọc */}
                    {statusCfg.canBook ? (
                      <Link
                        href={`/datPhong/${tin.MaPhong}`}
                        onClick={(e) => e.stopPropagation()}
                        className="relative z-20 flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-xl bg-[#00FFCC] hover:bg-[#00e6b8] text-slate-900 border border-teal-300 text-xs font-bold transition no-underline whitespace-nowrap shadow-2xs"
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
                        className="relative z-20 flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-xl bg-orange-50 text-orange-600 border border-orange-200 text-xs font-bold whitespace-nowrap cursor-not-allowed select-none"
                      >
                        <Clock className="w-3.5 h-3.5 shrink-0" />
                        <span>Đang được cọc</span>
                      </span>
                    ) : (
                      <span
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                        }}
                        className="relative z-20 flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-xl bg-red-50 text-red-600 border border-red-200 text-xs font-bold whitespace-nowrap cursor-not-allowed select-none"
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
      )}
    </section>
  );
}