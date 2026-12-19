// client/src/components/hopDong/HopDongForm.tsx
"use client";

import React, { useState, useEffect, useMemo } from "react";
import { FormField, FormActions } from "@/components/common/FormPrimitives";
import { FormError, inputErrorClass } from "@/utils/formValidation";
import {
  CoCheGiaDichVu,
  DichVuHopDongPayload,
  GiaDienNuocHopDong,
  HopDongCuOption,
  KhachThueOption,
  LoaiLienKetHopDong,
  PhiDichVuItem,
  PhongTaoHopDongOption,
  SuaHopDongPayload,
  TaoHopDongPayload,
  TrangThaiHopDong,
  TrangThaiTamTru,
} from "@/types/hopDong.type";
import { dinhDangTienVN } from "@/utils/soThanhChu.util";

export type { TrangThaiTamTru };

export interface ThanhVienForm {
  MaCTHDT?: number;
  MaND: number;
  VaiTro: "DaiDien" | "ThanhVien";
  TamTru: TrangThaiTamTru;
  NgayVao: string;
  NgayDi: string;
}

export interface DichVuChonItem {
  MaDV: number;
  MaPDV: number;
  SoLuong: number;
  DonGiaApDung?: number;
  CoCheGia?: CoCheGiaDichVu;
  GhiChu?: string | null;
}

interface DichVuChonState {
  MaDV: number;
  SoLuong: number;
  DonGiaApDung: number;
  CoCheGia: CoCheGiaDichVu;
  GhiChu: string;
}

interface LoiFormState {
  maPhong?: string;
  giaPhongThoaThuan?: string;
  ngayKy?: string;
  ngayBD?: string;
  ngayKT?: string;
  tienCoc?: string;
  tienCocChuyenTiep?: string;
  chiSoDien?: string;
  chiSoNuoc?: string;
  thanhVien?: string;
  chung?: string;
}

const PHONG_STATUS_LABELS: Record<string, string> = {
  Trong: "Trống",
  DaDatCoc: "Đã đặt cọc",
  DangThue: "Đang thuê",
  BaoTri: "Bảo trì",
};

const PHONG_STATUS_ORDER: Record<string, number> = {
  Trong: 1, // Lên đầu tiên
  BaoTri: 2, // Tiếp theo
  DaDatCoc: 3, // Phòng đang cọc (nếu có)
  DangThue: 4, // Cuối cùng
};

const HOP_DONG_STATUS_LABELS: Record<string, string> = {
  ChoHieuLuc: "Chờ hiệu lực",
  ConHieuLuc: "Còn hiệu lực",
  HetHan: "Hết hạn",
  DaThanhLy: "Đã thanh lý",
  DaChuyenPhong: "Đã chuyển phòng",
  DaHuy: "Đã hủy",
};

const laKhachDaCoHoacQuaHan = (kt: KhachThueOption): boolean => {
  if (Boolean(Number(kt.CoHopDongHoacQuaHan))) return true;
  return ["ConHieuLuc", "ChoHieuLuc", "HetHan"].includes(
    String(kt.TrangThaiHopDongGanNhat || ""),
  );
};

const khachThuocHopDongCu = (
  kt: KhachThueOption,
  maHDTCu: number | "",
): boolean => {
  const idCu = Number(maHDTCu || 0);
  if (!idCu) return false;
  if (Number(kt.MaHDTGanNhat) === idCu) return true;
  return String(kt.DsMaHDTLienQuan || "")
    .split(",")
    .map((x) => Number(x.trim()))
    .includes(idCu);
};

const dinhDangNgayLocal = (date: Date = new Date()): string => {
  const nam = date.getFullYear();
  const thang = String(date.getMonth() + 1).padStart(2, "0");
  const ngay = String(date.getDate()).padStart(2, "0");
  return `${nam}-${thang}-${ngay}`;
};

const congThemThang = (chuoiNgay: string, soThang: number): string => {
  if (!chuoiNgay) return "";
  const [nam, thang, ngay] = chuoiNgay.split("-").map(Number);
  if (!nam || !thang || !ngay) return "";

  const thangDich = new Date(nam, thang - 1 + soThang, 1);
  const soNgayToiDa = new Date(
    thangDich.getFullYear(),
    thangDich.getMonth() + 1,
    0,
  ).getDate();
  thangDich.setDate(Math.min(ngay, soNgayToiDa));

  return dinhDangNgayLocal(thangDich);
};

const hienThiNgayVN = (chuoiNgay: string): string => {
  if (!chuoiNgay) return "";
  return chuoiNgay.split("-").reverse().join("/");
};

const dinhDangSoCoDauCham = (giaTri: string | number): string => {
  const chuoiSo = String(giaTri).replace(/\D/g, "");
  if (!chuoiSo) return "";
  const soSach = chuoiSo.replace(/^0+(?=\d)/, "");
  return soSach.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
};

const dinhDangSoCoKiTu = (
  giaTri: string | number | null | undefined,
): string => {
  if (giaTri === null || giaTri === undefined || giaTri === "") return "";
  const so = Number(giaTri);
  if (!Number.isFinite(so)) return "";
  return dinhDangSoCoDauCham(Math.round(so));
};

const chuyenChuoiThanhSo = (chuoiHienThi: string): number => {
  const chuoiSo = chuoiHienThi.replace(/\D/g, "");
  return chuoiSo ? Number(chuoiSo) : 0;
};

const laDaChuyenDiThucTe = (
  ngayDi?: string | null,
  mocHienTai?: string,
): boolean => {
  if (!ngayDi) return false;
  const todayStr = mocHienTai || dinhDangNgayLocal();
  return ngayDi <= todayStr;
};

const layMaDV = (pdv: PhiDichVuItem): number =>
  Number(pdv?.MaDV ?? pdv?.MaPDV ?? 0);

const layTenDV = (pdv: PhiDichVuItem): string =>
  String(pdv?.TenDV ?? pdv?.TenPDV ?? "").trim();

const layDonGiaDanhMuc = (pdv: PhiDichVuItem): number =>
  Math.round(Number(pdv?.DonGiaDanhMuc ?? pdv?.DonGia ?? pdv?.Gia ?? 0));

const layDonViTinhDV = (pdv: PhiDichVuItem): string =>
  String(pdv?.DonViTinh ?? "Tháng").trim();

const layMoTaDV = (pdv: PhiDichVuItem): string =>
  String(pdv?.MoTa ?? "").trim();

const layCachTinhLabel = (cachTinh?: string) => {
  switch (cachTinh) {
    case "TheoPhong":
      return "Theo phòng (cố định x1)";
    case "TheoNguoi":
      return "Theo số người ở (tự động)";
    case "TheoSoLuong":
      return "Theo số lượng đăng ký";
    default:
      return "Theo số lượng";
  }
};

const getTamTruLabel = (tamTru?: string) => {
  switch (tamTru) {
    case "DaDangKy":
      return {
        text: "Đã đăng ký",
        cls: "bg-emerald-50 text-emerald-700 border-emerald-200",
      };
    case "DaGiaHan":
      return {
        text: "Đã gia hạn",
        cls: "bg-teal-50 text-teal-700 border-teal-200",
      };
    case "DangCho":
      return {
        text: "Đang chờ duyệt",
        cls: "bg-amber-50 text-amber-800 border-amber-200",
      };
    case "CanCapNhat":
      return {
        text: "Cần cập nhật CT01",
        cls: "bg-orange-50 text-orange-700 border-orange-200",
      };
    case "CanXoaTamTru":
      return {
        text: "Cần xóa tạm trú",
        cls: "bg-rose-50 text-rose-700 border-rose-200",
      };
    case "HetHan":
      return {
        text: "Hết hạn tạm trú",
        cls: "bg-rose-50 text-rose-700 border-rose-200",
      };
    case "DaChuyenTiep":
      return {
        text: "Đã chuyển tiếp",
        cls: "bg-indigo-50 text-indigo-700 border-indigo-200",
      };
    case "DaHuyTamTru":
      return {
        text: "Đã xóa tạm trú",
        cls: "bg-slate-100 text-slate-600 border-slate-200",
      };
    case "DaKetThuc":
      return {
        text: "Đã kết thúc",
        cls: "bg-slate-100 text-slate-600 border-slate-200",
      };
    default:
      return {
        text: "Chưa đăng ký",
        cls: "bg-slate-50 text-slate-600 border-slate-200",
      };
  }
};

const parseDichVuBanDau = (
  rawList:
    | Array<
        | number
        | {
            MaDV?: number;
            MaPDV?: number;
            SoLuong?: number;
            DonGiaApDung?: number;
            Gia?: number;
            DonGia?: number;
            CoCheGia?: CoCheGiaDichVu;
            GhiChu?: string | null;
          }
      >
    | undefined,
  catalog: PhiDichVuItem[],
): Record<number, DichVuChonState> => {
  const map: Record<number, DichVuChonState> = {};
  if (!Array.isArray(rawList)) return map;

  const catalogMap = new Map(catalog.map((dv) => [layMaDV(dv), dv]));

  for (const item of rawList) {
    if (typeof item === "number") {
      if (item > 0) {
        const dv = catalogMap.get(item);
        map[item] = {
          MaDV: item,
          SoLuong: 1,
          DonGiaApDung: dv ? layDonGiaDanhMuc(dv) : 0,
          CoCheGia: "CoDinhTheoHD",
          GhiChu: "",
        };
      }
    } else if (item && typeof item === "object") {
      const id = Number(item.MaDV ?? item.MaPDV ?? 0);
      if (id > 0) {
        const dv = catalogMap.get(id);
        const fallbackPrice = dv ? layDonGiaDanhMuc(dv) : 0;
        const rawPrice = item.DonGiaApDung ?? item.DonGia ?? item.Gia;
        const donGiaApDung =
          rawPrice !== undefined && rawPrice !== null
            ? Math.round(Number(rawPrice))
            : fallbackPrice;
        map[id] = {
          MaDV: id,
          SoLuong: Math.max(1, Math.floor(Number(item.SoLuong) || 1)),
          DonGiaApDung: Number.isFinite(donGiaApDung)
            ? Math.max(0, donGiaApDung)
            : fallbackPrice,
          CoCheGia:
            item.CoCheGia === "TheoBangGiaChung"
              ? "TheoBangGiaChung"
              : "CoDinhTheoHD",
          GhiChu: item.GhiChu ? String(item.GhiChu) : "",
        };
      }
    }
  }
  return map;
};

const tinhSoLuongHieuLuc = (
  pdv: PhiDichVuItem,
  soLuongState: number,
  soNguoiDangO: number,
): number => {
  if (pdv.CachTinh === "TheoPhong") return 1;
  if (pdv.CachTinh === "TheoNguoi") return Math.max(1, soNguoiDangO);
  return Math.max(1, Math.floor(Number(soLuongState) || 1));
};

export interface HopDongFormInitialData {
  maPhong?: number | "";
  maHDTCu?: number | "";
  loaiLienKet?: LoaiLienKetHopDong;
  giaPhongThoaThuan?: number;
  ngayKy?: string;
  ngayBD?: string;
  ngayKT?: string;
  tienCoc?: number;
  tienCocChuyenTiep?: number;
  trangThai?: TrangThaiHopDong | string;
  chiSoDienBanGiao?: number;
  chiSoNuocBanGiao?: number;
  maDP?: number | null;
  thanhVienList?: ThanhVienForm[];
  maPDVList?: Array<number | DichVuChonItem>;
  dichVuList?: DichVuChonItem[];
}

interface HopDongFormProps {
  mode: "create" | "edit";
  currentMaHDT?: number | null;
  initialData?: HopDongFormInitialData;
  danhSachPhong: PhongTaoHopDongOption[];
  danhSachKhachThue: KhachThueOption[];
  danhSachPhiDichVu: PhiDichVuItem[];
  danhSachHopDongCu: HopDongCuOption[];
  giaDienNuoc?: GiaDienNuocHopDong | null;
  giaDienNuocTheoKhu?: Record<number, GiaDienNuocHopDong>;
  trangThaiGoc?: string;
  ngayKyGoc?: string;
  ngayBDGoc?: string;
  ngayKTGoc?: string;
  submitting: boolean;
  submitLabel: string;
  cancelHref: string;
  onSubmit: (payload: TaoHopDongPayload | SuaHopDongPayload) => Promise<void>;
}

export default function HopDongForm({
  mode,
  currentMaHDT = null,
  initialData,
  danhSachPhong,
  danhSachKhachThue,
  danhSachPhiDichVu,
  danhSachHopDongCu,
  giaDienNuoc = null,
  giaDienNuocTheoKhu = {},
  trangThaiGoc = "ConHieuLuc",
  submitting,
  submitLabel,
  cancelHref,
  onSubmit,
}: HopDongFormProps) {
  const today = dinhDangNgayLocal();

  const [maPhong, setMaPhong] = useState<number | "">(
    initialData?.maPhong ?? "",
  );
  const [maHDTCu, setMaHDTCu] = useState<number | "">(
    initialData?.maHDTCu ?? "",
  );
  const [giaPhongHienThi, setGiaPhongHienThi] = useState<string>(
    initialData?.giaPhongThoaThuan !== undefined
      ? dinhDangSoCoKiTu(initialData.giaPhongThoaThuan)
      : "",
  );
  const [ngayKy, setNgayKy] = useState<string>(initialData?.ngayKy || today);
  const [ngayBD, setNgayBD] = useState<string>(initialData?.ngayBD || today);
  const [ngayKT, setNgayKT] = useState<string>(initialData?.ngayKT || "");
  const [tienCocHienThi, setTienCocHienThi] = useState<string>(
    dinhDangSoCoKiTu(initialData?.tienCoc || 0),
  );
  const [tienCocChuyenTiepHienThi, setTienCocChuyenTiepHienThi] =
    useState<string>(dinhDangSoCoKiTu(initialData?.tienCocChuyenTiep || 0));
  const [trangThaiHD, setTrangThaiHD] = useState<string>(() => {
    if (mode === "edit") return initialData?.trangThai || "ConHieuLuc";
    const initBD = initialData?.ngayBD || today;
    return initBD > today ? "ChoHieuLuc" : "ConHieuLuc";
  });

  const [chiSoDienBanGiao, setChiSoDienBanGiao] = useState<string>(
    initialData?.chiSoDienBanGiao !== undefined
      ? String(initialData.chiSoDienBanGiao)
      : "0",
  );
  const [chiSoNuocBanGiao, setChiSoNuocBanGiao] = useState<string>(
    initialData?.chiSoNuocBanGiao !== undefined
      ? String(initialData.chiSoNuocBanGiao)
      : "0",
  );

  const [thanhVienChon, setThanhVienChon] = useState<ThanhVienForm[]>(
    initialData?.thanhVienList || [],
  );

  const [dangChonKhachChoIdx, setDangChonKhachChoIdx] = useState<number | null>(
    null,
  );
  const [tuKhoaModal, setTuKhoaModal] = useState<string>("");
  const [tabKhachModal, setTabKhachModal] = useState<
    "cho_xep_phong" | "da_co_hd"
  >("cho_xep_phong");

  const [dichVuChonMap, setDichVuChonMap] = useState<
    Record<number, DichVuChonState>
  >(() =>
    parseDichVuBanDau(
      initialData?.dichVuList?.length
        ? initialData.dichVuList
        : initialData?.maPDVList,
      danhSachPhiDichVu,
    ),
  );

  const [attemptedSubmit, setAttemptedSubmit] = useState<boolean>(false);
  const [loiForm, setLoiForm] = useState<LoiFormState>({});

  const dangHieuLucKhiSua = mode === "edit" && trangThaiGoc === "ConHieuLuc";
  const ngayKTToiThieu = congThemThang(ngayBD, 1);

  const moModalChonKhach = (idx: number) => {
    setDangChonKhachChoIdx(idx);
    setTuKhoaModal("");
    setTabKhachModal(maHDTCu ? "da_co_hd" : "cho_xep_phong");
  };

  const dongModalChonKhach = () => {
    setDangChonKhachChoIdx(null);
    setTuKhoaModal("");
  };

  useEffect(() => {
    if (dangChonKhachChoIdx === null) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") dongModalChonKhach();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [dangChonKhachChoIdx]);

  useEffect(() => {
    if (!initialData) return;
    if (initialData.maPhong !== undefined) setMaPhong(initialData.maPhong);
    if (initialData.maHDTCu !== undefined) setMaHDTCu(initialData.maHDTCu);
    if (initialData.giaPhongThoaThuan !== undefined) {
      setGiaPhongHienThi(dinhDangSoCoKiTu(initialData.giaPhongThoaThuan));
    }
    if (initialData.ngayKy) setNgayKy(initialData.ngayKy);
    if (initialData.ngayBD) {
      setNgayBD(initialData.ngayBD);
      if (mode === "create") {
        setTrangThaiHD(
          initialData.ngayBD > today ? "ChoHieuLuc" : "ConHieuLuc",
        );
      }
    }
    if (initialData.ngayKT) setNgayKT(initialData.ngayKT);
    if (initialData.tienCoc !== undefined) {
      setTienCocHienThi(dinhDangSoCoKiTu(initialData.tienCoc));
    }
    if (initialData.tienCocChuyenTiep !== undefined) {
      setTienCocChuyenTiepHienThi(
        dinhDangSoCoKiTu(initialData.tienCocChuyenTiep),
      );
    }
    if (mode === "edit" && initialData.trangThai) {
      setTrangThaiHD(initialData.trangThai);
    }
    if (initialData.chiSoDienBanGiao !== undefined) {
      setChiSoDienBanGiao(String(initialData.chiSoDienBanGiao));
    }
    if (initialData.chiSoNuocBanGiao !== undefined) {
      setChiSoNuocBanGiao(String(initialData.chiSoNuocBanGiao));
    }
    if (initialData.thanhVienList) {
      setThanhVienChon(
        initialData.thanhVienList.map((tv) => ({
          ...tv,
          NgayDi: tv.NgayDi || "",
        })),
      );
    }
    if (initialData.dichVuList || initialData.maPDVList) {
      setDichVuChonMap(
        parseDichVuBanDau(
          initialData.dichVuList?.length
            ? initialData.dichVuList
            : initialData.maPDVList,
          danhSachPhiDichVu,
        ),
      );
    }
  }, [initialData, mode, danhSachPhiDichVu, today]);

  const phongDangChon = useMemo(
    () => danhSachPhong.find((p) => Number(p.MaPhong) === Number(maPhong)),
    [danhSachPhong, maPhong],
  );

  const danhSachPhongDaSapXep = useMemo(() => {
    return [...danhSachPhong].sort((a, b) => {
      const thuTuA = PHONG_STATUS_ORDER[String(a.TrangThai || "").trim()] ?? 99;
      const thuTuB = PHONG_STATUS_ORDER[String(b.TrangThai || "").trim()] ?? 99;

      if (thuTuA !== thuTuB) {
        return thuTuA - thuTuB;
      }

      const soSanhKhu = String(a.TenKhu || "").localeCompare(
        String(b.TenKhu || ""),
        "vi",
        { numeric: true },
      );
      if (soSanhKhu !== 0) return soSanhKhu;

      return String(a.TenPhong || "").localeCompare(
        String(b.TenPhong || ""),
        "vi",
        { numeric: true },
      );
    });
  }, [danhSachPhong]);

  const giaDienNuocApDung = useMemo(() => {
    if (phongDangChon && giaDienNuocTheoKhu[Number(phongDangChon.MaKhu)]) {
      return giaDienNuocTheoKhu[Number(phongDangChon.MaKhu)];
    }
    return giaDienNuoc;
  }, [phongDangChon, giaDienNuocTheoKhu, giaDienNuoc]);

  const danhSachDichVuKhaDung = useMemo(() => {
    if (!phongDangChon) return danhSachPhiDichVu;
    const targetMaKhu = Number(phongDangChon.MaKhu);
    return danhSachPhiDichVu.filter(
      (dv) =>
        dv.MaKhu === null ||
        dv.MaKhu === undefined ||
        Number(dv.MaKhu) === targetMaKhu ||
        Boolean(dichVuChonMap[layMaDV(dv)]),
    );
  }, [danhSachPhiDichVu, phongDangChon, dichVuChonMap]);

  const danhSachHopDongCuCungPhong = useMemo(() => {
    if (!maPhong) return [];
    return danhSachHopDongCu.filter(
      (hd) =>
        Number(hd.MaPhong) === Number(maPhong) &&
        (!currentMaHDT || Number(hd.MaHDT) !== Number(currentMaHDT)),
    );
  }, [danhSachHopDongCu, maPhong, currentMaHDT]);

  const soThanhVienDangO = useMemo(
    () =>
      thanhVienChon.filter(
        (tv) => Number(tv.MaND) > 0 && !laDaChuyenDiThucTe(tv.NgayDi, today),
      ).length,
    [thanhVienChon, today],
  );

  const { soDichVuDaChon, tongPhiDichVuThang } = useMemo(() => {
    let count = 0;
    let total = 0;
    for (const pdv of danhSachDichVuKhaDung) {
      const id = layMaDV(pdv);
      const picked = dichVuChonMap[id];
      if (!picked) continue;
      count += 1;
      const qty = tinhSoLuongHieuLuc(pdv, picked.SoLuong, soThanhVienDangO);
      const unitPrice =
        picked.CoCheGia === "TheoBangGiaChung"
          ? layDonGiaDanhMuc(pdv)
          : picked.DonGiaApDung;
      total += unitPrice * qty;
    }
    return { soDichVuDaChon: count, tongPhiDichVuThang: total };
  }, [danhSachDichVuKhaDung, dichVuChonMap, soThanhVienDangO]);

  const tienCocSo = chuyenChuoiThanhSo(tienCocHienThi);
  const tienCocChuyenTiepSo = maHDTCu
    ? chuyenChuoiThanhSo(tienCocChuyenTiepHienThi)
    : 0;
  const tienCocThuThem = Math.max(0, tienCocSo - tienCocChuyenTiepSo);

  const goiYCapNhatNgayKTHuySom =
    mode === "edit" &&
    trangThaiHD === "DaHuy" &&
    trangThaiHD !== trangThaiGoc &&
    Boolean(ngayKT) &&
    ngayKT > today;

  const daDatSucChuaToiDa = Boolean(
    phongDangChon?.SoNguoiToiDa &&
    soThanhVienDangO >= Number(phongDangChon.SoNguoiToiDa),
  );

  const xuLyChonPhong = (idPhong: number) => {
    setMaPhong(idPhong || "");
    if (maHDTCu) {
      const hdCuObj = danhSachHopDongCu.find(
        (hd) => Number(hd.MaHDT) === Number(maHDTCu),
      );
      if (!hdCuObj || Number(hdCuObj.MaPhong) !== idPhong) {
        setMaHDTCu("");
        setTienCocChuyenTiepHienThi("0");
      }
    }

    const phongMoi = danhSachPhong.find((p) => Number(p.MaPhong) === idPhong);

    if (phongMoi) {
      const targetKhu = Number(phongMoi.MaKhu);
      setDichVuChonMap((prev) => {
        const next: Record<number, DichVuChonState> = {};
        for (const [k, val] of Object.entries(prev)) {
          const id = Number(k);
          const catalogItem = danhSachPhiDichVu.find((d) => layMaDV(d) === id);
          if (
            !catalogItem ||
            catalogItem.MaKhu === null ||
            catalogItem.MaKhu === undefined ||
            Number(catalogItem.MaKhu) === targetKhu
          ) {
            next[id] = val;
          }
        }
        return next;
      });

      if (mode === "create") {
        setGiaPhongHienThi(dinhDangSoCoKiTu(phongMoi.Gia || 0));
        if (phongMoi.Gia && chuyenChuoiThanhSo(tienCocHienThi) === 0) {
          setTienCocHienThi(dinhDangSoCoKiTu(phongMoi.Gia));
        }
        setChiSoDienBanGiao(String(Number(phongMoi.ChiSoDienGanNhat) || 0));
        setChiSoNuocBanGiao(String(Number(phongMoi.ChiSoNuocGanNhat) || 0));
      }
    }

    setLoiForm((prev) => ({
      ...prev,
      maPhong: idPhong ? undefined : "Vui lòng chọn phòng trọ!",
      chung: undefined,
    }));
  };

  const xuLyChonHopDongCu = (rawVal: string) => {
    const idCu = rawVal ? Number(rawVal) : "";
    setMaHDTCu(idCu);
    if (!idCu) {
      setTienCocChuyenTiepHienThi("0");
      return;
    }
    const hdCuObj = danhSachHopDongCu.find((h) => Number(h.MaHDT) === idCu);
    if (hdCuObj && mode === "create") {
      const cocCu = Math.max(0, Number(hdCuObj.TienCoc) || 0);
      setTienCocChuyenTiepHienThi(dinhDangSoCoKiTu(cocCu));
      if (chuyenChuoiThanhSo(tienCocHienThi) < cocCu) {
        setTienCocHienThi(dinhDangSoCoKiTu(cocCu));
      }
    }
  };

  const xuLyNhapGiaPhong = (e: React.ChangeEvent<HTMLInputElement>) => {
    const formatted = dinhDangSoCoDauCham(e.target.value);
    setGiaPhongHienThi(formatted);
    setLoiForm((prev) => ({
      ...prev,
      giaPhongThoaThuan:
        formatted.trim() === ""
          ? "Vui lòng nhập giá thuê phòng thỏa thuận!"
          : undefined,
      chung: undefined,
    }));
  };

  const xuLyNhapTienCoc = (e: React.ChangeEvent<HTMLInputElement>) => {
    const formatted = dinhDangSoCoDauCham(e.target.value);
    setTienCocHienThi(formatted);
    setLoiForm((prev) => ({
      ...prev,
      tienCoc:
        formatted.trim() === ""
          ? "Vui lòng nhập số tiền đặt cọc hợp lệ!"
          : undefined,
      tienCocChuyenTiep:
        maHDTCu &&
        chuyenChuoiThanhSo(tienCocChuyenTiepHienThi) >
          chuyenChuoiThanhSo(formatted)
          ? "Tiền cọc chuyển tiếp không được lớn hơn Tổng tiền cọc!"
          : undefined,
      chung: undefined,
    }));
  };

  const xuLyNhapTienCocChuyenTiep = (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const formatted = dinhDangSoCoDauCham(e.target.value);
    setTienCocChuyenTiepHienThi(formatted);
    const valNum = chuyenChuoiThanhSo(formatted);
    setLoiForm((prev) => ({
      ...prev,
      tienCocChuyenTiep:
        valNum > chuyenChuoiThanhSo(tienCocHienThi)
          ? "Tiền cọc chuyển tiếp không được lớn hơn Tổng tiền cọc!"
          : undefined,
      chung: undefined,
    }));
  };

  const xuLyDoiNgayKy = (ngayMoi: string) => {
    setNgayKy(ngayMoi);
    let loiNgayKy: string | undefined;

    if (!ngayMoi) {
      loiNgayKy = "Vui lòng chọn ngày ký hợp đồng!";
    } else if (ngayBD && ngayMoi > ngayBD) {
      loiNgayKy = "Ngày ký hợp đồng không được lớn hơn Ngày bắt đầu thuê!";
    }

    setLoiForm((prev) => ({ ...prev, ngayKy: loiNgayKy, chung: undefined }));
  };

  const xuLyDoiNgayBD = (ngayMoi: string) => {
    const ngayBDCu = ngayBD;
    setNgayBD(ngayMoi);

    if (mode === "create" && ngayMoi) {
      setTrangThaiHD(ngayMoi > today ? "ChoHieuLuc" : "ConHieuLuc");
    }

    setThanhVienChon((prev) =>
      prev.map((tv) =>
        tv.NgayVao === ngayBDCu || !tv.NgayVao
          ? { ...tv, NgayVao: ngayMoi }
          : tv,
      ),
    );

    let loiNgayBD: string | undefined;
    let loiNgayKy = loiForm.ngayKy;
    let loiNgayKT = loiForm.ngayKT;

    if (!ngayMoi) {
      loiNgayBD = "Vui lòng chọn ngày bắt đầu thuê!";
    }

    if (ngayKy && ngayMoi && ngayKy > ngayMoi) {
      loiNgayKy = "Ngày ký hợp đồng không được lớn hơn Ngày bắt đầu thuê!";
    } else if (ngayKy) {
      loiNgayKy = undefined;
    }

    const mocToiThieu = congThemThang(ngayMoi, 1);
    if (ngayKT && ngayMoi && ngayKT <= ngayMoi) {
      loiNgayKT = "Ngày kết thúc thuê phải lớn hơn Ngày bắt đầu thuê!";
    } else if (
      ["ConHieuLuc", "ChoHieuLuc"].includes(trangThaiHD) &&
      ngayKT &&
      mocToiThieu &&
      ngayKT < mocToiThieu
    ) {
      loiNgayKT = `Thời hạn hợp đồng tối thiểu 01 tháng (từ ${hienThiNgayVN(
        mocToiThieu,
      )} trở đi)!`;
    } else if (ngayKT) {
      loiNgayKT = undefined;
    }

    setLoiForm((prev) => ({
      ...prev,
      ngayBD: loiNgayBD,
      ngayKy: loiNgayKy,
      ngayKT: loiNgayKT,
      chung: undefined,
    }));
  };

  const xuLyDoiNgayKT = (ngayMoi: string) => {
    setNgayKT(ngayMoi);

    let loiNgayKT: string | undefined;
    if (!ngayMoi) {
      loiNgayKT = "Vui lòng chọn ngày kết thúc hợp đồng!";
    } else if (ngayBD && ngayMoi <= ngayBD) {
      loiNgayKT = "Ngày kết thúc thuê phải lớn hơn Ngày bắt đầu thuê!";
    } else if (
      ["ConHieuLuc", "ChoHieuLuc"].includes(trangThaiHD) &&
      ngayKTToiThieu &&
      ngayMoi < ngayKTToiThieu
    ) {
      loiNgayKT = `Thời hạn hợp đồng phải ít nhất 01 tháng (tối thiểu từ ${hienThiNgayVN(
        ngayKTToiThieu,
      )})!`;
    } else if (trangThaiHD === "ConHieuLuc" && ngayMoi < today) {
      loiNgayKT =
        'Hợp đồng ở trạng thái "Còn hiệu lực" phải có ngày kết thúc lớn hơn hoặc bằng ngày hôm nay!';
    }

    setLoiForm((prev) => ({ ...prev, ngayKT: loiNgayKT, chung: undefined }));
  };

  const xuLyDoiTrangThai = (trangThaiMoi: string) => {
    setTrangThaiHD(trangThaiMoi);
    let loiNgayKT: string | undefined;

    if (["ConHieuLuc", "ChoHieuLuc"].includes(trangThaiMoi)) {
      if (trangThaiMoi === "ConHieuLuc" && ngayKT && ngayKT < today) {
        loiNgayKT =
          'Khi chuyển sang "Còn hiệu lực", vui lòng gia hạn Ngày kết thúc >= hôm nay!';
      } else if (ngayKT && ngayKTToiThieu && ngayKT < ngayKTToiThieu) {
        loiNgayKT = `Thời hạn hợp đồng tối thiểu 01 tháng (từ ${hienThiNgayVN(
          ngayKTToiThieu,
        )})!`;
      }
    } else if (ngayBD && ngayKT && ngayKT <= ngayBD) {
      loiNgayKT = "Ngày kết thúc thuê phải lớn hơn Ngày bắt đầu thuê!";
    }

    setLoiForm((prev) => ({ ...prev, ngayKT: loiNgayKT, chung: undefined }));
  };

  const chonNhanhNgayKT = (loai: "1thang" | "6thang" | "1nam" | "2nam") => {
    const goc = ngayBD || today;
    const soThangMap = {
      "1thang": 1,
      "6thang": 6,
      "1nam": 12,
      "2nam": 24,
    };
    xuLyDoiNgayKT(congThemThang(goc, soThangMap[loai]));
  };

  const themThanhVienVaoForm = () => {
    if (daDatSucChuaToiDa) {
      setLoiForm((prev) => ({
        ...prev,
        thanhVien: `Phòng ${phongDangChon?.TenPhong} đã đạt sức chứa tối đa (${phongDangChon?.SoNguoiToiDa} người)!`,
      }));
      return;
    }

    setThanhVienChon((prev) => {
      const coDaiDienDangO = prev.some(
        (tv) =>
          tv.VaiTro === "DaiDien" && !laDaChuyenDiThucTe(tv.NgayDi, today),
      );
      return [
        ...prev,
        {
          MaND: 0,
          VaiTro: !coDaiDienDangO ? "DaiDien" : "ThanhVien",
          TamTru: "ChuaDangKy",
          NgayVao: ngayBD || today,
          NgayDi: "",
        },
      ];
    });
    setLoiForm((prev) => ({ ...prev, thanhVien: undefined }));
  };

  const capNhatThanhVienForm = (
    index: number,
    field: keyof ThanhVienForm,
    value: any,
  ) => {
    if (field === "VaiTro" && dangHieuLucKhiSua) {
      setLoiForm((prev) => ({
        ...prev,
        thanhVien:
          'Không thể đổi Người đại diện trực tiếp trên hợp đồng đang hiệu lực. Hãy dùng chức năng "Đổi đại diện" tại trang danh sách hoặc chi tiết hợp đồng!',
      }));
      return;
    }

    setThanhVienChon((prev) => {
      const copy = [...prev];
      if (field === "VaiTro" && value === "DaiDien") {
        copy.forEach((item, idx) => {
          copy[idx] = {
            ...item,
            VaiTro: idx === index ? "DaiDien" : "ThanhVien",
          };
        });
      } else {
        copy[index] = { ...copy[index], [field]: value };
      }
      return copy;
    });
    setLoiForm((prev) => ({ ...prev, thanhVien: undefined }));
  };

  const xoaThanhVienKhoiForm = (index: number) => {
    const target = thanhVienChon[index];
    if (
      mode === "edit" &&
      target &&
      Boolean(target.TamTru && target.TamTru !== "ChuaDangKy")
    ) {
      setLoiForm((prev) => ({
        ...prev,
        thanhVien:
          'Không thể xóa cứng thành viên đã phát sinh hồ sơ tạm trú. Hãy nhập "Ngày chuyển đi" hoặc dùng thao tác "Rời phòng"!',
      }));
      return;
    }

    if (dangHieuLucKhiSua && target?.VaiTro === "DaiDien") {
      setLoiForm((prev) => ({
        ...prev,
        thanhVien:
          'Không thể gỡ Người đại diện khỏi hợp đồng đang hiệu lực. Hãy dùng chức năng "Đổi đại diện" hoặc "Thanh lý"!',
      }));
      return;
    }

    setThanhVienChon((prev) => {
      const conLai = prev.filter((_, idx) => idx !== index);
      if (conLai.length > 0 && !conLai.some((tv) => tv.VaiTro === "DaiDien")) {
        const idxDangO = conLai.findIndex(
          (tv) => !laDaChuyenDiThucTe(tv.NgayDi, today),
        );
        const targetIdx = idxDangO >= 0 ? idxDangO : 0;
        conLai[targetIdx] = { ...conLai[targetIdx], VaiTro: "DaiDien" };
      }
      return conLai;
    });
    setLoiForm((prev) => ({ ...prev, thanhVien: undefined }));
  };

  const batTatDichVu = (pdv: PhiDichVuItem, checked: boolean) => {
    const maDV = layMaDV(pdv);
    setDichVuChonMap((prev) => {
      const next = { ...prev };
      if (checked) {
        next[maDV] = prev[maDV] || {
          MaDV: maDV,
          SoLuong: tinhSoLuongHieuLuc(pdv, 1, soThanhVienDangO),
          DonGiaApDung: layDonGiaDanhMuc(pdv),
          CoCheGia: "CoDinhTheoHD",
          GhiChu: "",
        };
      } else {
        delete next[maDV];
      }
      return next;
    });
  };

  const capNhatDichVuField = (
    maDV: number,
    patch: Partial<DichVuChonState>,
  ) => {
    setDichVuChonMap((prev) => {
      const current = prev[maDV];
      if (!current) return prev;
      return {
        ...prev,
        [maDV]: { ...current, ...patch },
      };
    });
  };

  const kiemTraHopLe = (): boolean => {
    const loiMoi: LoiFormState = {};
    const soTienCoc = chuyenChuoiThanhSo(tienCocHienThi);
    const soGiaPhong = chuyenChuoiThanhSo(giaPhongHienThi);
    const soCocChuyenTiep = maHDTCu
      ? chuyenChuoiThanhSo(tienCocChuyenTiepHienThi)
      : 0;

    if (!maPhong) {
      loiMoi.maPhong = "Vui lòng chọn phòng trọ!";
    } else if (
      mode === "create" &&
      String(phongDangChon?.TrangThai || "") === "BaoTri"
    ) {
      loiMoi.maPhong =
        "Phòng đang ở trạng thái Bảo trì, không thể lập hợp đồng mới!";
    }

    if (giaPhongHienThi.trim() === "" || soGiaPhong < 0) {
      loiMoi.giaPhongThoaThuan = "Vui lòng nhập giá phòng thỏa thuận hợp lệ!";
    }

    if (tienCocHienThi.trim() === "" || soTienCoc < 0) {
      loiMoi.tienCoc = "Vui lòng nhập số tiền đặt cọc hợp lệ!";
    }

    if (maHDTCu && soCocChuyenTiep > soTienCoc) {
      loiMoi.tienCocChuyenTiep =
        "Tiền cọc chuyển tiếp không được lớn hơn Tổng tiền cọc!";
    }

    if (!ngayKy) {
      loiMoi.ngayKy = "Vui lòng chọn ngày ký hợp đồng!";
    } else if (ngayBD && ngayKy > ngayBD) {
      loiMoi.ngayKy = "Ngày ký hợp đồng không được sau Ngày bắt đầu thuê!";
    }

    if (!ngayBD) {
      loiMoi.ngayBD = "Vui lòng chọn ngày bắt đầu thuê!";
    }

    const mocToiThieu1Thang = congThemThang(ngayBD, 1);
    if (!ngayKT) {
      loiMoi.ngayKT = "Vui lòng chọn ngày kết thúc hợp đồng!";
    } else if (ngayBD && ngayKT <= ngayBD) {
      loiMoi.ngayKT = "Ngày kết thúc thuê phải lớn hơn Ngày bắt đầu thuê!";
    } else if (
      ["ConHieuLuc", "ChoHieuLuc"].includes(trangThaiHD) &&
      mocToiThieu1Thang &&
      ngayKT < mocToiThieu1Thang
    ) {
      loiMoi.ngayKT = `Thời hạn hợp đồng phải tối thiểu 01 tháng (từ ${hienThiNgayVN(
        mocToiThieu1Thang,
      )})!`;
    } else if (trangThaiHD === "ConHieuLuc" && ngayKT < today) {
      loiMoi.ngayKT =
        'Hợp đồng ở trạng thái "Còn hiệu lực" phải có ngày kết thúc lớn hơn hoặc bằng ngày hôm nay!';
    }

    if (mode === "create") {
      if (chiSoDienBanGiao.trim() === "" || Number(chiSoDienBanGiao) < 0) {
        loiMoi.chiSoDien = "Chỉ số điện bàn giao phải là số >= 0!";
      } else if (
        phongDangChon?.ChiSoDienGanNhat !== undefined &&
        Number(chiSoDienBanGiao) < Number(phongDangChon.ChiSoDienGanNhat)
      ) {
        loiMoi.chiSoDien = `Không được nhỏ hơn chỉ số gần nhất của phòng (${phongDangChon.ChiSoDienGanNhat} kWh)!`;
      }

      if (chiSoNuocBanGiao.trim() === "" || Number(chiSoNuocBanGiao) < 0) {
        loiMoi.chiSoNuoc = "Chỉ số nước bàn giao phải là số >= 0!";
      } else if (
        phongDangChon?.ChiSoNuocGanNhat !== undefined &&
        Number(chiSoNuocBanGiao) < Number(phongDangChon.ChiSoNuocGanNhat)
      ) {
        loiMoi.chiSoNuoc = `Không được nhỏ hơn chỉ số gần nhất của phòng (${phongDangChon.ChiSoNuocGanNhat} m³)!`;
      }
    }

    const coDongChuaChon = thanhVienChon.some((tv) => Number(tv.MaND) <= 0);
    const dsHopLe = thanhVienChon.filter((tv) => Number(tv.MaND) > 0);
    const dsDangO = dsHopLe.filter(
      (tv) => !laDaChuyenDiThucTe(tv.NgayDi, today),
    );
    const maNDDangO = dsDangO.map((tv) => Number(tv.MaND));

    if (thanhVienChon.length === 0 || dsHopLe.length === 0) {
      loiMoi.thanhVien =
        "Vui lòng thêm và chọn ít nhất 01 khách thuê lưu trú trong phòng!";
    } else if (coDongChuaChon) {
      loiMoi.thanhVien =
        "Có dòng thành viên chưa chọn khách thuê. Vui lòng chọn khách hoặc xóa dòng trống!";
    } else if (new Set(maNDDangO).size !== maNDDangO.length) {
      loiMoi.thanhVien =
        "Không được chọn trùng một khách thuê đang cư trú nhiều lần trong cùng hợp đồng!";
    } else if (!dsHopLe.some((tv) => tv.VaiTro === "DaiDien")) {
      loiMoi.thanhVien =
        "Hợp đồng bắt buộc phải có 01 khách thuê giữ vai trò Người đại diện!";
    } else if (
      ["ConHieuLuc", "ChoHieuLuc"].includes(trangThaiHD) &&
      dsDangO.length === 0
    ) {
      loiMoi.thanhVien =
        "Hợp đồng phải có ít nhất 01 thành viên đang cư trú (chưa chuyển đi)!";
    } else if (
      ["ConHieuLuc", "ChoHieuLuc"].includes(trangThaiHD) &&
      !dsDangO.some((tv) => tv.VaiTro === "DaiDien")
    ) {
      loiMoi.thanhVien =
        'Người đại diện hiện tại đã chuyển đi. Hãy dùng chức năng "Đổi đại diện" hoặc "Thanh lý" hợp đồng!';
    } else if (
      phongDangChon?.SoNguoiToiDa &&
      dsDangO.length > Number(phongDangChon.SoNguoiToiDa)
    ) {
      loiMoi.thanhVien = `Phòng ${phongDangChon.TenPhong} chỉ cho phép tối đa ${phongDangChon.SoNguoiToiDa} người đang lưu trú (hiện có ${dsDangO.length} người)!`;
    } else {
      const tvSaiNgayVao = dsHopLe.find(
        (tv) => !tv.NgayVao || tv.NgayVao < ngayBD || tv.NgayVao > ngayKT,
      );
      if (tvSaiNgayVao) {
        loiMoi.thanhVien =
          "Ngày vào ở của thành viên phải nằm trong khoảng từ Ngày bắt đầu đến Ngày kết thúc hợp đồng!";
      } else {
        const tvSaiNgayDi = dsHopLe.find(
          (tv) =>
            tv.NgayDi &&
            (tv.NgayDi < tv.NgayVao || (ngayKT && tv.NgayDi > ngayKT)),
        );
        if (tvSaiNgayDi) {
          loiMoi.thanhVien =
            "Ngày chuyển đi của thành viên không được nhỏ hơn Ngày vào ở và không được lớn hơn Ngày kết thúc hợp đồng!";
        }
      }
    }

    setLoiForm(loiMoi);
    return Object.keys(loiMoi).length === 0;
  };

  const xuLySubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setAttemptedSubmit(true);
    if (!kiemTraHopLe()) return;

    const dsHopLe = thanhVienChon
      .filter((tv) => Number(tv.MaND) > 0)
      .map((tv) => ({
        ...(tv.MaCTHDT ? { MaCTHDT: tv.MaCTHDT } : {}),
        MaND: Number(tv.MaND),
        VaiTro: tv.VaiTro,
        NgayVao: tv.NgayVao,
        NgayDi: tv.NgayDi ? tv.NgayDi : null,
      }));

    const danhSachDichVuGuiLen: DichVuHopDongPayload[] = danhSachDichVuKhaDung
      .filter((pdv) => Boolean(dichVuChonMap[layMaDV(pdv)]))
      .map((pdv) => {
        const id = layMaDV(pdv);
        const picked = dichVuChonMap[id];
        const soLuong = tinhSoLuongHieuLuc(
          pdv,
          picked.SoLuong,
          soThanhVienDangO,
        );
        const donGiaApDung =
          picked.CoCheGia === "TheoBangGiaChung"
            ? layDonGiaDanhMuc(pdv)
            : picked.DonGiaApDung;

        return {
          MaDV: id,
          SoLuong: soLuong,
          DonGiaApDung: donGiaApDung,
          CoCheGia: picked.CoCheGia,
          GhiChu: picked.GhiChu.trim() || null,
        };
      });

    if (mode === "create") {
      const payloadCreate: TaoHopDongPayload = {
        MaPhong: Number(maPhong),
        MaHDTCu: maHDTCu ? Number(maHDTCu) : null,
        LoaiLienKet: maHDTCu ? initialData?.loaiLienKet || "GiaHan" : "KhoiTao",
        GiaPhongThoaThuan: chuyenChuoiThanhSo(giaPhongHienThi),
        MaGiaLucKy: giaDienNuocApDung?.MaGia || null,
        NgayKy: ngayKy,
        NgayBD: ngayBD,
        NgayKT: ngayKT,
        TienCoc: tienCocSo,
        TienCocChuyenTiep: maHDTCu ? tienCocChuyenTiepSo : 0,
        TrangThai: ngayBD > today ? "ChoHieuLuc" : "ConHieuLuc",
        DanhSachThanhVien: dsHopLe,
        DanhSachDichVu: danhSachDichVuGuiLen,
        ChiSoDienBanGiao: Number(chiSoDienBanGiao || 0),
        ChiSoNuocBanGiao: Number(chiSoNuocBanGiao || 0),
        MaDP: initialData?.maDP || null,
      };
      await onSubmit(payloadCreate);
      return;
    }

    const payloadEdit: SuaHopDongPayload = {
      MaPhong: Number(maPhong),
      MaHDTCu: maHDTCu ? Number(maHDTCu) : null,
      GiaPhongThoaThuan: chuyenChuoiThanhSo(giaPhongHienThi),
      NgayKy: ngayKy,
      NgayBD: ngayBD,
      NgayKT: ngayKT,
      TienCoc: tienCocSo,
      TienCocChuyenTiep: maHDTCu ? tienCocChuyenTiepSo : 0,
      TrangThai: trangThaiHD as
        | "ChoHieuLuc"
        | "ConHieuLuc"
        | "HetHan"
        | "DaHuy",
      DanhSachThanhVien: dsHopLe,
      DanhSachDichVu: danhSachDichVuGuiLen,
    };
    await onSubmit(payloadEdit);
  };

  return (
    <form
      onSubmit={xuLySubmitForm}
      noValidate
      className="space-y-6 rounded-3xl border border-slate-200 bg-white p-5 text-sm text-slate-900 shadow-xs sm:p-8"
    >
      {loiForm.chung && (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-3.5">
          <FormError message={loiForm.chung} />
        </div>
      )}

      {/* PHẦN 1: THÔNG TIN PHÒNG, GIÁ THỎA THUẬN, TIỀN CỌC & THỜI HẠN */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
          <h2 className="text-sm font-semibold text-slate-800">
            1. Thông tin phòng, giá thỏa thuận, tiền cọc & Thời hạn
          </h2>
          {giaDienNuocApDung && (
            <span className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-medium text-amber-800">
              Giá điện/nước chụp lúc ký:{" "}
              <strong>{dinhDangTienVN(giaDienNuocApDung.GiaDien)}đ/kWh</strong>{" "}
              - <strong>{dinhDangTienVN(giaDienNuocApDung.GiaNuoc)}đ/m³</strong>
              {giaDienNuocApDung.TenKhu
                ? ` (${giaDienNuocApDung.TenKhu})`
                : " (Toàn hệ thống)"}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {/* Chọn phòng trọ */}
          <div>
            <FormField label="Chọn phòng trọ" required error={loiForm.maPhong}>
              <select
                value={maPhong}
                disabled={dangHieuLucKhiSua}
                onChange={(e) => xuLyChonPhong(Number(e.target.value))}
                className={`w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm font-normal text-slate-900 transition focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-600 ${inputErrorClass(
                  loiForm.maPhong,
                )}`}
              >
                <option value="">-- Chọn phòng --</option>
                {danhSachPhongDaSapXep.map((p) => {
                  const isBaoTri =
                    mode === "create" && String(p.TrangThai) === "BaoTri";
                  const nhanTrangThaiPhong =
                    PHONG_STATUS_LABELS[p.TrangThai] || p.TrangThai;
                  return (
                    <option
                      key={p.MaPhong}
                      value={p.MaPhong}
                      disabled={isBaoTri}
                    >
                      {p.TenPhong} {p.TenKhu ? `- ${p.TenKhu}` : ""} (
                      {dinhDangTienVN(p.Gia)}đ • Tối đa {p.SoNguoiToiDa} người •{" "}
                      {nhanTrangThaiPhong})
                    </option>
                  );
                })}
              </select>
            </FormField>

            {phongDangChon && (
              <small className="mt-1.5 block text-xs text-teal-700">
                Giá niêm yết:{" "}
                <span className="font-semibold">
                  {dinhDangTienVN(phongDangChon.Gia)}đ/tháng
                </span>{" "}
                - Sức chứa:{" "}
                <span className="font-semibold">
                  tối đa {phongDangChon.SoNguoiToiDa} người
                </span>
              </small>
            )}
            {dangHieuLucKhiSua && (
              <small className="mt-1 block text-[11px] text-amber-700">
                HĐ đang hiệu lực không được đổi phòng trực tiếp — hãy dùng nút{" "}
                <strong>Chuyển phòng</strong>.
              </small>
            )}
          </div>

          {/* Giá thuê phòng thỏa thuận (Price Snapshot V2) */}
          <div>
            <FormField
              label="Giá thuê thỏa thuận (VNĐ/tháng)"
              required
              error={loiForm.giaPhongThoaThuan}
            >
              <div className="relative">
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder="VD: 2.500.000"
                  value={giaPhongHienThi}
                  onChange={xuLyNhapGiaPhong}
                  className={`w-full rounded-xl border bg-white py-2.5 pr-14 pl-3.5 text-sm font-medium text-slate-900 transition focus:outline-none ${inputErrorClass(
                    loiForm.giaPhongThoaThuan,
                  )}`}
                />
                <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 text-xs font-medium text-slate-600">
                  VNĐ
                </span>
              </div>
            </FormField>
            <small className="mt-1.5 block text-[11px] text-slate-500">
              Giá cố định cho hợp đồng, không bị lệch khi đổi giá niêm yết phòng
              sau này.
            </small>
          </div>

          {/* Hợp đồng kỳ trước (Lọc đúng theo cùng phòng) */}
          <div>
            <FormField label="Hợp đồng kỳ trước (Nếu gia hạn)">
              <select
                value={maHDTCu}
                disabled={!maPhong || mode === "edit"}
                onChange={(e) => xuLyChonHopDongCu(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-normal text-slate-900 focus:ring-2 focus:ring-[#00FFCC] focus:outline-none disabled:bg-slate-100 disabled:text-slate-500"
              >
                <option value="">
                  {maPhong ? "-- Không nối tiếp --" : "-- Chọn phòng trước --"}
                </option>
                {danhSachHopDongCuCungPhong.map((hdc) => (
                  <option key={hdc.MaHDT} value={hdc.MaHDT}>
                    HĐ #{hdc.MaHDT} ({hienThiNgayVN(hdc.NgayBD)} →{" "}
                    {hienThiNgayVN(hdc.NgayKT)} •{" "}
                    {HOP_DONG_STATUS_LABELS[hdc.TrangThai] || hdc.TrangThai})
                  </option>
                ))}
              </select>
            </FormField>
            {maHDTCu && (
              <small className="mt-1.5 block text-[11px] text-teal-700">
                Tự kế thừa tạm trú còn hạn (nếu giữ nguyên đại diện) và ghi nhận
                cọc chuyển tiếp.
              </small>
            )}
          </div>

          {/* Tiền đặt cọc */}
          <div>
            <FormField
              label="Tổng tiền đặt cọc (VNĐ)"
              required
              error={loiForm.tienCoc}
            >
              <div className="relative">
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder="VD: 2.500.000"
                  value={tienCocHienThi}
                  onChange={xuLyNhapTienCoc}
                  className={`w-full rounded-xl border bg-white py-2.5 pr-14 pl-3.5 text-sm font-medium text-teal-700 transition focus:outline-none ${inputErrorClass(
                    loiForm.tienCoc,
                  )}`}
                />
                <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 rounded border border-teal-200 bg-teal-50 px-1.5 py-0.5 text-xs font-medium text-teal-700">
                  VNĐ
                </span>
              </div>
            </FormField>

            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs">
              <button
                type="button"
                onClick={() =>
                  setTienCocHienThi(dinhDangSoCoDauCham(tienCocSo + 100000))
                }
                className="cursor-pointer rounded-lg border border-teal-200 bg-[#00FFCC]/20 px-2 py-0.5 font-medium text-slate-800 hover:bg-[#00FFCC]/40"
              >
                +100.000
              </button>
              <button
                type="button"
                onClick={() =>
                  setTienCocHienThi(dinhDangSoCoDauCham(tienCocSo + 500000))
                }
                className="cursor-pointer rounded-lg border border-teal-200 bg-[#00FFCC]/20 px-2 py-0.5 font-medium text-slate-800 hover:bg-[#00FFCC]/40"
              >
                +500.000
              </button>
            </div>
          </div>

          {/* Tiền cọc chuyển tiếp (chỉ hiện khi có MaHDTCu) */}
          {maHDTCu && (
            <div>
              <FormField
                label="Cọc chuyển tiếp từ HĐ cũ (VNĐ)"
                error={loiForm.tienCocChuyenTiep}
              >
                <div className="relative">
                  <input
                    type="text"
                    inputMode="numeric"
                    value={tienCocChuyenTiepHienThi}
                    onChange={xuLyNhapTienCocChuyenTiep}
                    className={`w-full rounded-xl border bg-white py-2.5 pr-14 pl-3.5 text-sm font-medium text-indigo-700 transition focus:outline-none ${inputErrorClass(
                      loiForm.tienCocChuyenTiep,
                    )}`}
                  />
                  <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 rounded border border-indigo-200 bg-indigo-50 px-1.5 py-0.5 text-xs font-medium text-indigo-700">
                    VNĐ
                  </span>
                </div>
              </FormField>
              <small className="mt-1.5 block text-xs text-slate-600">
                Tiền cọc thực thu thêm:{" "}
                <strong className="text-teal-700">
                  {dinhDangTienVN(tienCocThuThem)}đ
                </strong>
              </small>
            </div>
          )}

          {/* Ngày ký hợp đồng */}
          <FormField label="Ngày ký hợp đồng" required error={loiForm.ngayKy}>
            <input
              type="date"
              value={ngayKy}
              onChange={(e) => xuLyDoiNgayKy(e.target.value)}
              className={`w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm font-normal text-slate-900 transition focus:outline-none ${inputErrorClass(
                loiForm.ngayKy,
              )}`}
            />
          </FormField>

          {/* Ngày bắt đầu thuê */}
          <div>
            <FormField
              label="Ngày bắt đầu thuê"
              required
              error={loiForm.ngayBD}
            >
              <input
                type="date"
                value={ngayBD}
                onChange={(e) => xuLyDoiNgayBD(e.target.value)}
                className={`w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm font-normal text-slate-900 transition focus:outline-none ${inputErrorClass(
                  loiForm.ngayBD,
                )}`}
              />
            </FormField>
            {mode === "create" && ngayBD > today && (
              <small className="mt-1.5 block text-xs text-sky-700">
                Vì ngày vào ở sau hôm nay, HĐ sẽ lưu ở trạng thái{" "}
                <strong>Chờ hiệu lực</strong> và tự kích hoạt vào{" "}
                {hienThiNgayVN(ngayBD)}.
              </small>
            )}
          </div>

          {/* Ngày kết thúc thuê */}
          <div>
            <FormField
              label="Ngày kết thúc thuê"
              required
              rightText={
                goiYCapNhatNgayKTHuySom ? "Nên chốt về ngày rời đi" : undefined
              }
              error={loiForm.ngayKT}
            >
              <input
                type="date"
                min={
                  ["ConHieuLuc", "ChoHieuLuc"].includes(trangThaiHD)
                    ? ngayKTToiThieu || ngayBD
                    : ngayBD || undefined
                }
                value={ngayKT}
                onChange={(e) => xuLyDoiNgayKT(e.target.value)}
                className={`w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm font-normal text-slate-900 transition focus:outline-none ${inputErrorClass(
                  loiForm.ngayKT,
                )}`}
              />
            </FormField>

            <div className="mt-1.5 flex flex-wrap gap-1.5 text-xs">
              {["ConHieuLuc", "ChoHieuLuc"].includes(trangThaiHD) ? (
                <>
                  {(["1thang", "6thang", "1nam", "2nam"] as const).map((k) => {
                    const labelMap = {
                      "1thang": "1 tháng",
                      "6thang": "6 tháng",
                      "1nam": "1 năm",
                      "2nam": "2 năm",
                    };
                    return (
                      <button
                        key={k}
                        type="button"
                        onClick={() => chonNhanhNgayKT(k)}
                        className="cursor-pointer rounded-lg border border-teal-300 bg-[#00FFCC]/20 px-2.5 py-0.5 font-medium text-slate-800 hover:bg-[#00FFCC]/40"
                      >
                        {labelMap[k]}
                      </button>
                    );
                  })}
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => xuLyDoiNgayKT(today)}
                  className="cursor-pointer rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-0.5 font-medium text-amber-800 hover:bg-amber-100"
                >
                  Chốt về hôm nay ({hienThiNgayVN(today)})
                </button>
              )}
            </div>
          </div>

          {/* Chỉ số điện & nước bàn giao đầu kỳ (chỉ hiện khi tạo mới) */}
          {mode === "create" && (
            <>
              <FormField
                label="Chỉ số điện bàn giao (kWh)"
                required
                error={loiForm.chiSoDien}
              >
                <div className="relative">
                  <input
                    type="text"
                    inputMode="numeric"
                    value={chiSoDienBanGiao}
                    onChange={(e) => {
                      const clean = e.target.value.replace(/\D/g, "");
                      setChiSoDienBanGiao(clean);
                      setLoiForm((prev) => ({
                        ...prev,
                        chiSoDien:
                          clean === ""
                            ? "Vui lòng nhập chỉ số điện bàn giao!"
                            : undefined,
                      }));
                    }}
                    placeholder="VD: 1250"
                    className={`w-full rounded-xl border bg-white py-2.5 pr-14 pl-3.5 text-sm font-normal text-slate-900 transition focus:outline-none ${inputErrorClass(
                      loiForm.chiSoDien,
                    )}`}
                  />
                  <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-xs font-medium text-amber-800">
                    kWh
                  </span>
                </div>
              </FormField>

              <FormField
                label="Chỉ số nước bàn giao (m³)"
                required
                error={loiForm.chiSoNuoc}
              >
                <div className="relative">
                  <input
                    type="text"
                    inputMode="numeric"
                    value={chiSoNuocBanGiao}
                    onChange={(e) => {
                      const clean = e.target.value.replace(/\D/g, "");
                      setChiSoNuocBanGiao(clean);
                      setLoiForm((prev) => ({
                        ...prev,
                        chiSoNuoc:
                          clean === ""
                            ? "Vui lòng nhập chỉ số nước bàn giao!"
                            : undefined,
                      }));
                    }}
                    placeholder="VD: 85"
                    className={`w-full rounded-xl border bg-white py-2.5 pr-14 pl-3.5 text-sm font-normal text-slate-900 transition focus:outline-none ${inputErrorClass(
                      loiForm.chiSoNuoc,
                    )}`}
                  />
                  <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 rounded border border-sky-200 bg-sky-50 px-1.5 py-0.5 text-xs font-medium text-sky-800">
                    m³
                  </span>
                </div>
              </FormField>
            </>
          )}

          {/* Trạng thái hợp đồng */}
          <div>
            <FormField label="Trạng thái hợp đồng">
              <select
                value={trangThaiHD}
                disabled={mode === "create"}
                onChange={(e) => xuLyDoiTrangThai(e.target.value)}
                className={`w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-normal text-slate-900 focus:ring-2 focus:ring-[#00FFCC] focus:outline-none ${
                  mode === "create"
                    ? "cursor-not-allowed bg-slate-100 text-slate-600"
                    : "bg-white"
                }`}
              >
                <option value="ChoHieuLuc">Chờ hiệu lực (Ký trước)</option>
                <option value="ConHieuLuc">Còn hiệu lực</option>
                {mode === "edit" && (
                  <>
                    <option value="HetHan">Hết hạn (Kết thúc đúng kỳ)</option>
                    <option value="DaHuy">
                      Đã hủy (Hủy do sai sót / trước nhận phòng)
                    </option>
                  </>
                )}
              </select>
            </FormField>

            {mode === "edit" && (
              <small className="mt-1.5 block text-[11px] text-slate-500">
                Để trả phòng quyết toán cọc hoặc chuyển phòng, hãy dùng nút{" "}
                <strong>Nghiệp vụ</strong> tại trang danh sách hợp đồng.
              </small>
            )}
          </div>
        </div>
      </div>

      {/* PHẦN 2: DANH SÁCH KHÁCH THUÊ LƯU TRÚ */}
      <div className="space-y-3 border-t border-slate-200 pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-800">
              2. Danh sách người thuê lưu trú trong phòng{" "}
              <span className="text-red-500">*</span>
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Đang lưu trú thực tế:{" "}
              <span
                className={`font-semibold ${
                  daDatSucChuaToiDa ? "text-amber-700" : "text-slate-800"
                }`}
              >
                {soThanhVienDangO}
                {phongDangChon?.SoNguoiToiDa
                  ? ` / ${phongDangChon.SoNguoiToiDa} người tối đa`
                  : " người"}
              </span>{" "}
              - Hồ sơ tạm trú được quản lý độc lập theo từng đợt cư trú.
            </p>
          </div>
          <button
            type="button"
            disabled={daDatSucChuaToiDa}
            onClick={themThanhVienVaoForm}
            className="cursor-pointer rounded-full border border-teal-300 bg-[#00FFCC] px-4 py-2 text-xs font-semibold text-slate-900 shadow-2xs transition hover:bg-[#00e6b8] disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-200 disabled:text-slate-500"
          >
            {daDatSucChuaToiDa ? "Đã đủ sức chứa phòng" : "+ Thêm người thuê"}
          </button>
        </div>

        <FormError message={loiForm.thanhVien} />

        <div className="space-y-3">
          {thanhVienChon.map((tv, idx) => {
            const daChuyenDi = laDaChuyenDiThucTe(tv.NgayDi, today);
            const duKienChuyenDi = Boolean(tv.NgayDi && tv.NgayDi > today);
            const khoaXoaViTamTru =
              mode === "edit" &&
              Boolean(tv.TamTru && tv.TamTru !== "ChuaDangKy");
            const khoaDaiDienDangHieuLuc =
              dangHieuLucKhiSua && tv.VaiTro === "DaiDien" && !daChuyenDi;
            const khoaChonKhach = khoaXoaViTamTru || khoaDaiDienDangHieuLuc;
            const ttBadge = getTamTruLabel(tv.TamTru);

            const missingMember =
              attemptedSubmit && Number(tv.MaND) <= 0
                ? "Vui lòng chọn khách thuê."
                : null;
            const invalidNgayVao =
              Number(tv.MaND) > 0 &&
              (!tv.NgayVao ||
                tv.NgayVao < ngayBD ||
                (ngayKT && tv.NgayVao > ngayKT))
                ? `Phải từ ${hienThiNgayVN(ngayBD)} đến ${hienThiNgayVN(
                    ngayKT,
                  )}.`
                : null;
            const invalidNgayDi =
              Number(tv.MaND) > 0 &&
              tv.NgayDi &&
              (tv.NgayDi < tv.NgayVao || (ngayKT && tv.NgayDi > ngayKT))
                ? "Phải >= Ngày vào và <= Ngày kết thúc HĐ."
                : null;

            const khachDangChonObj = danhSachKhachThue.find(
              (kt) => Number(kt.MaND) === Number(tv.MaND),
            );

            return (
              <div
                key={tv.MaCTHDT ? `ct-${tv.MaCTHDT}` : `new-${idx}`}
                className={`space-y-3 rounded-2xl border p-4 transition ${
                  daChuyenDi
                    ? "border-slate-200 bg-slate-100/70 opacity-85"
                    : "border-slate-200 bg-slate-50/50"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-slate-700">
                      Thành viên #{idx + 1}
                    </span>
                    {tv.VaiTro === "DaiDien" && (
                      <span className="rounded-full border border-teal-300 bg-[#00FFCC] px-2.5 py-0.5 text-xs font-bold text-slate-900">
                        Đại diện HĐ
                      </span>
                    )}
                    {daChuyenDi && (
                      <span className="rounded-full border border-amber-200 bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-800">
                        Đã chuyển đi ({hienThiNgayVN(tv.NgayDi)})
                      </span>
                    )}
                    {duKienChuyenDi && (
                      <span className="rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-xs font-medium text-sky-700">
                        Dự kiến chuyển đi ({hienThiNgayVN(tv.NgayDi)})
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => xoaThanhVienKhoiForm(idx)}
                    disabled={khoaChonKhach}
                    title={
                      khoaDaiDienDangHieuLuc
                        ? "Không thể gỡ Đại diện trực tiếp — hãy dùng Đổi đại diện hoặc Thanh lý"
                        : khoaXoaViTamTru
                          ? "Thành viên đã phát sinh tạm trú — hãy nhập Ngày chuyển đi thay vì xóa dòng"
                          : "Xóa thành viên khỏi hợp đồng"
                    }
                    className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                      khoaChonKhach
                        ? "cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400"
                        : "cursor-pointer border-red-200 bg-red-50 text-red-700 hover:bg-red-100"
                    }`}
                  >
                    {khoaDaiDienDangHieuLuc
                      ? "Khóa đại diện"
                      : khoaXoaViTamTru
                        ? "Đã có tạm trú (Nhập ngày đi)"
                        : "Xóa dòng"}
                  </button>
                </div>

                {/* Hàng 1: Chọn khách thuê, Vai trò, Trạng thái tạm trú */}
                <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
                  <div className="md:col-span-6">
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      Khách thuê <span className="text-red-500">*</span>
                    </label>

                    <button
                      type="button"
                      disabled={khoaChonKhach}
                      onClick={() => moModalChonKhach(idx)}
                      className={`flex w-full items-center justify-between gap-2 rounded-xl border bg-white px-3 py-2 text-left text-sm transition focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-600 ${
                        !khoaChonKhach
                          ? "cursor-pointer hover:border-teal-400 hover:bg-teal-50/20"
                          : ""
                      } ${inputErrorClass(missingMember)}`}
                    >
                      {khachDangChonObj ? (
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="truncate font-semibold text-slate-900">
                              {khachDangChonObj.HoTen}
                            </span>
                            {laKhachDaCoHoacQuaHan(khachDangChonObj) ? (
                              <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">
                                {khachDangChonObj.TenPhongGanNhat || "HĐ cũ"}
                                {khachDangChonObj.MaHDTGanNhat
                                  ? ` • HĐ #${khachDangChonObj.MaHDTGanNhat}`
                                  : ""}
                              </span>
                            ) : (
                              <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                                Chờ xếp phòng
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 truncate text-[11px] text-slate-500">
                            {khachDangChonObj.CCCD
                              ? `CCCD: ${khachDangChonObj.CCCD}`
                              : "Chưa có CCCD"}
                            {khachDangChonObj.SDT
                              ? ` • SĐT: ${khachDangChonObj.SDT}`
                              : ""}
                          </div>
                        </div>
                      ) : (
                        <span className="text-slate-400">
                          -- Bấm để chọn khách thuê --
                        </span>
                      )}

                      {!khoaChonKhach && (
                        <span className="shrink-0 rounded-lg border border-teal-300 bg-[#00FFCC]/30 px-2.5 py-1 text-xs font-semibold text-slate-800">
                          {khachDangChonObj ? "Đổi" : "Chọn"}
                        </span>
                      )}
                    </button>

                    {mode === "create" &&
                      !maHDTCu &&
                      khachDangChonObj &&
                      laKhachDaCoHoacQuaHan(khachDangChonObj) && (
                        <small className="mt-1 block text-[11px] text-amber-700">
                          Khách này thuộc nhóm{" "}
                          <strong>Đã có HĐ / HĐ quá hạn</strong> (
                          {khachDangChonObj.TenPhongGanNhat || "Phòng cũ"}
                          {khachDangChonObj.MaHDTGanNhat
                            ? ` • HĐ #${khachDangChonObj.MaHDTGanNhat}`
                            : ""}
                          ). Nếu lập hợp đồng gia hạn/nối tiếp, hãy chọn{" "}
                          <strong>Hợp đồng kỳ trước</strong> ở Mục 1.
                        </small>
                      )}

                    <FormError message={missingMember} />
                  </div>

                  <div className="md:col-span-3">
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      Vai trò
                    </label>
                    <select
                      value={tv.VaiTro}
                      disabled={dangHieuLucKhiSua}
                      onChange={(e) =>
                        capNhatThanhVienForm(idx, "VaiTro", e.target.value)
                      }
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-900 focus:ring-2 focus:ring-[#00FFCC] focus:outline-none disabled:bg-slate-100 disabled:text-slate-600"
                    >
                      <option value="DaiDien">Người đại diện</option>
                      <option value="ThanhVien">Thành viên ở ghép</option>
                    </select>
                  </div>

                  <div className="md:col-span-3">
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      Hồ sơ tạm trú
                    </label>
                    <div
                      className={`w-full rounded-xl border px-3 py-2 text-xs font-semibold ${ttBadge.cls}`}
                    >
                      {mode === "create"
                        ? maHDTCu
                          ? "Tự kế thừa nếu còn hạn"
                          : "Chưa đăng ký"
                        : ttBadge.text}
                    </div>
                  </div>
                </div>

                {/* Hàng 2: Ngày vào ở & Ngày chuyển đi */}
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      Ngày vào ở <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="date"
                      min={ngayBD || undefined}
                      max={ngayKT || undefined}
                      value={tv.NgayVao}
                      onChange={(e) =>
                        capNhatThanhVienForm(idx, "NgayVao", e.target.value)
                      }
                      className={`w-full rounded-xl border bg-white px-3 py-2 text-sm font-normal text-slate-900 transition focus:outline-none ${inputErrorClass(
                        invalidNgayVao,
                      )}`}
                    />
                    <FormError message={invalidNgayVao} />
                  </div>

                  <div>
                    <div className="mb-1 flex items-center justify-between">
                      <label className="block text-xs font-medium text-slate-600">
                        Ngày chuyển đi (không bắt buộc)
                      </label>
                      {tv.NgayDi && !khoaDaiDienDangHieuLuc && (
                        <button
                          type="button"
                          onClick={() =>
                            capNhatThanhVienForm(idx, "NgayDi", "")
                          }
                          className="cursor-pointer text-xs text-slate-500 hover:text-red-600"
                        >
                          Xóa ngày đi
                        </button>
                      )}
                    </div>
                    <input
                      type="date"
                      disabled={khoaDaiDienDangHieuLuc}
                      min={tv.NgayVao || ngayBD || undefined}
                      max={ngayKT || undefined}
                      value={tv.NgayDi || ""}
                      onChange={(e) =>
                        capNhatThanhVienForm(idx, "NgayDi", e.target.value)
                      }
                      className={`w-full rounded-xl border bg-white px-3 py-2 text-sm font-normal text-slate-900 transition focus:outline-none disabled:bg-slate-100 disabled:text-slate-500 ${inputErrorClass(
                        invalidNgayDi,
                      )}`}
                    />
                    <FormError message={invalidNgayDi} />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* PHẦN 3: PHÍ DỊCH VỤ ĐĂNG KÝ SỬ DỤNG HÀNG THÁNG */}
      <div className="space-y-3 border-t border-slate-200 pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-800">
              3. Phí dịch vụ áp dụng hàng tháng (Chụp giá theo hợp đồng)
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Đã chọn{" "}
              <span className="font-semibold text-slate-800">
                {soDichVuDaChon}
              </span>{" "}
              dịch vụ
              {phongDangChon
                ? ` thuộc cơ sở ${phongDangChon.TenKhu} & toàn hệ thống`
                : ""}
              . Dịch vụ theo phòng cố định x1, theo người tự khớp số khách đang
              ở ({Math.max(1, soThanhVienDangO)}).
            </p>
          </div>

          <div className="rounded-xl border border-teal-200 bg-teal-50/70 px-3.5 py-2 text-right">
            <div className="text-xs text-teal-800">
              Tổng phí dịch vụ / tháng
            </div>
            <div className="text-sm font-semibold text-teal-900">
              {dinhDangTienVN(tongPhiDichVuThang)} đ
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {danhSachDichVuKhaDung.map((pdv) => {
            const maDV = layMaDV(pdv);
            const tenDV = layTenDV(pdv);
            const donGiaDanhMuc = layDonGiaDanhMuc(pdv);
            const donViTinh = layDonViTinhDV(pdv);
            const moTa = layMoTaDV(pdv);
            const picked = dichVuChonMap[maDV];
            const checked = Boolean(picked);
            const soLuongHieuLuc = picked
              ? tinhSoLuongHieuLuc(pdv, picked.SoLuong, soThanhVienDangO)
              : 1;
            const coCheGia: CoCheGiaDichVu = picked?.CoCheGia || "CoDinhTheoHD";
            const donGiaApDung =
              coCheGia === "TheoBangGiaChung"
                ? donGiaDanhMuc
                : (picked?.DonGiaApDung ?? donGiaDanhMuc);
            const khoaSoLuong =
              pdv.CachTinh === "TheoPhong" || pdv.CachTinh === "TheoNguoi";

            return (
              <div
                key={maDV}
                className={`flex flex-col justify-between gap-2.5 rounded-2xl border p-3.5 transition ${
                  checked
                    ? "border-teal-500 bg-[#00FFCC]/10 text-slate-900 shadow-2xs"
                    : "border-slate-200 bg-slate-50/70 text-slate-700 hover:bg-slate-100/70"
                }`}
              >
                <label className="flex cursor-pointer items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => batTatDichVu(pdv, e.target.checked)}
                      className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-teal-600"
                    />
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-medium text-slate-900">
                          {tenDV}
                        </span>
                        <span className="rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                          {pdv.TenKhu ? pdv.TenKhu : "Toàn hệ thống"}
                        </span>
                      </div>
                      <div className="mt-0.5 text-xs font-medium text-teal-700">
                        Niêm yết: {dinhDangTienVN(donGiaDanhMuc)} đ{" "}
                        <span className="font-normal text-slate-500">
                          / {donViTinh} • {layCachTinhLabel(pdv.CachTinh)}
                        </span>
                      </div>
                      {moTa && (
                        <div className="mt-0.5 text-xs leading-snug text-slate-500">
                          {moTa}
                        </div>
                      )}
                    </div>
                  </div>
                  {checked && (
                    <span className="shrink-0 rounded-full bg-teal-600 px-2 py-0.5 text-[11px] font-medium text-white">
                      ✓ Đã chọn
                    </span>
                  )}
                </label>

                {checked && picked && (
                  <div className="space-y-2 border-t border-teal-200/70 pt-2.5">
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <div>
                        <label className="mb-0.5 block text-[11px] text-slate-600">
                          Cơ chế giá
                        </label>
                        <select
                          value={coCheGia}
                          onChange={(e) => {
                            const nextMode = e.target.value as CoCheGiaDichVu;
                            capNhatDichVuField(maDV, {
                              CoCheGia: nextMode,
                              DonGiaApDung:
                                nextMode === "TheoBangGiaChung"
                                  ? donGiaDanhMuc
                                  : picked.DonGiaApDung,
                            });
                          }}
                          className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs text-slate-800 focus:ring-1 focus:ring-teal-500 focus:outline-none"
                        >
                          <option value="CoDinhTheoHD">
                            Cố định theo HĐ (Bảo lưu)
                          </option>
                          <option value="TheoBangGiaChung">
                            Theo bảng giá chung
                          </option>
                        </select>
                      </div>

                      <div>
                        <label className="mb-0.5 block text-[11px] text-slate-600">
                          Đơn giá áp dụng (đ)
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          disabled={coCheGia === "TheoBangGiaChung"}
                          value={dinhDangSoCoDauCham(donGiaApDung)}
                          onChange={(e) =>
                            capNhatDichVuField(maDV, {
                              DonGiaApDung: chuyenChuoiThanhSo(e.target.value),
                            })
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-900 focus:ring-1 focus:ring-teal-500 focus:outline-none disabled:bg-slate-100 disabled:text-slate-500"
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs text-slate-600">
                          Số lượng:
                        </span>
                        {khoaSoLuong ? (
                          <span className="rounded-lg border border-slate-200 bg-white px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                            {soLuongHieuLuc}{" "}
                            {pdv.CachTinh === "TheoNguoi"
                              ? "(theo người)"
                              : "(theo phòng)"}
                          </span>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                capNhatDichVuField(maDV, {
                                  SoLuong: Math.max(1, picked.SoLuong - 1),
                                })
                              }
                              disabled={picked.SoLuong <= 1}
                              className="h-6 w-6 cursor-pointer rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-800 hover:bg-slate-100 disabled:opacity-40"
                            >
                              -
                            </button>
                            <input
                              type="number"
                              min={1}
                              max={50}
                              value={picked.SoLuong}
                              onChange={(e) =>
                                capNhatDichVuField(maDV, {
                                  SoLuong: Math.max(
                                    1,
                                    Math.min(
                                      50,
                                      Math.floor(Number(e.target.value)) || 1,
                                    ),
                                  ),
                                })
                              }
                              className="w-12 rounded-lg border border-slate-300 bg-white py-0.5 text-center text-xs font-normal text-slate-900 focus:ring-1 focus:ring-teal-500 focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                capNhatDichVuField(maDV, {
                                  SoLuong: Math.min(50, picked.SoLuong + 1),
                                })
                              }
                              className="h-6 w-6 cursor-pointer rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-800 hover:bg-slate-100"
                            >
                              +
                            </button>
                          </>
                        )}
                      </div>

                      <div className="text-xs font-semibold text-slate-900">
                        = {dinhDangTienVN(donGiaApDung * soLuongHieuLuc)} đ
                      </div>
                    </div>

                    <input
                      type="text"
                      maxLength={255}
                      value={picked.GhiChu}
                      onChange={(e) =>
                        capNhatDichVuField(maDV, { GhiChu: e.target.value })
                      }
                      placeholder="Ghi chú riêng cho dịch vụ này (VD: Biển số xe 59X1-123.45)..."
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-700 placeholder:text-slate-400 focus:ring-1 focus:ring-teal-500 focus:outline-none"
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <FormActions
        cancelHref={cancelHref}
        submitLabel={submitLabel}
        submittingLabel="Đang xử lý..."
        submitting={submitting}
      />

      {/* MODAL BẢNG CHỌN KHÁCH THUÊ */}
      {dangChonKhachChoIdx !== null &&
        (() => {
          const tvHienTai = thanhVienChon[dangChonKhachChoIdx];
          const maNDDangChon = Number(tvHienTai?.MaND || 0);

          const maNDChonODongKhac = new Set(
            thanhVienChon
              .filter(
                (item, i) =>
                  i !== dangChonKhachChoIdx &&
                  !laDaChuyenDiThucTe(item.NgayDi, today),
              )
              .map((item) => Number(item.MaND))
              .filter((id) => id > 0),
          );

          const kw = tuKhoaModal.trim().toLowerCase();
          const dsKhachLoc = danhSachKhachThue.filter((kt) => {
            if (!kw) return true;
            const hoTen = (kt.HoTen || "").toLowerCase();
            const cccd = (kt.CCCD || "").toLowerCase();
            const sdt = (kt.SDT || "").toLowerCase();
            const phong = (kt.TenPhongGanNhat || "").toLowerCase();
            const maHD = kt.MaHDTGanNhat ? `#${kt.MaHDTGanNhat}` : "";
            return (
              hoTen.includes(kw) ||
              cccd.includes(kw) ||
              sdt.includes(kw) ||
              phong.includes(kw) ||
              maHD.includes(kw)
            );
          });

          const dsChoXepPhong = dsKhachLoc
            .filter((kt) => !laKhachDaCoHoacQuaHan(kt))
            .sort((a, b) =>
              String(a.HoTen || "").localeCompare(String(b.HoTen || ""), "vi"),
            );

          const dsDaCoHoacQuaHan = dsKhachLoc
            .filter((kt) => laKhachDaCoHoacQuaHan(kt))
            .sort((a, b) => {
              const aThuocCu = khachThuocHopDongCu(a, maHDTCu) ? 0 : 1;
              const bThuocCu = khachThuocHopDongCu(b, maHDTCu) ? 0 : 1;
              if (aThuocCu !== bThuocCu) return aThuocCu - bThuocCu;
              return String(a.HoTen || "").localeCompare(
                String(b.HoTen || ""),
                "vi",
              );
            });

          const dsHienThi =
            tabKhachModal === "cho_xep_phong"
              ? dsChoXepPhong
              : dsDaCoHoacQuaHan;

          return (
            <div
              onClick={dongModalChonKhach}
              className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 backdrop-blur-xs sm:p-5"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl"
              >
                {/* Header Modal */}
                <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
                  <div>
                    <h3 className="text-base font-bold text-slate-900">
                      Chọn khách thuê — Thành viên #{dangChonKhachChoIdx + 1}
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {maHDTCu
                        ? `Đang nối tiếp HĐ #${maHDTCu} — thành viên của hợp đồng cũ được đánh dấu ★ lên đầu.`
                        : "Chọn khách từ nhóm đang đợi xếp phòng hoặc chuyển tab để nối tiếp hợp đồng cũ."}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={dongModalChonKhach}
                    className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full bg-slate-100 text-slate-600 transition hover:bg-slate-200"
                  >
                    ✕
                  </button>
                </div>

                {/* Thanh Tab & Ô tìm kiếm */}
                <div className="space-y-3 border-b border-slate-100 bg-slate-50/70 px-5 py-3.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setTabKhachModal("cho_xep_phong")}
                      className={`cursor-pointer rounded-full border px-4 py-1.5 text-xs font-semibold transition ${
                        tabKhachModal === "cho_xep_phong"
                          ? "border-teal-300 bg-[#00FFCC] text-slate-900 shadow-2xs"
                          : "border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                      }`}
                    >
                      Đang đợi xếp phòng / Chưa có HĐ ({dsChoXepPhong.length})
                    </button>

                    <button
                      type="button"
                      onClick={() => setTabKhachModal("da_co_hd")}
                      className={`cursor-pointer rounded-full border px-4 py-1.5 text-xs font-semibold transition ${
                        tabKhachModal === "da_co_hd"
                          ? "border-teal-300 bg-[#00FFCC] text-slate-900 shadow-2xs"
                          : "border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                      }`}
                    >
                      Đã có HĐ / HĐ quá hạn - Nối tiếp (
                      {dsDaCoHoacQuaHan.length})
                    </button>
                  </div>

                  <input
                    type="text"
                    autoFocus
                    value={tuKhoaModal}
                    onChange={(e) => setTuKhoaModal(e.target.value)}
                    placeholder="Tìm nhanh theo Họ tên, số CCCD, SĐT, tên phòng (VD: P.109) hoặc #mã HĐ..."
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:ring-2 focus:ring-[#00FFCC]/40 focus:outline-none"
                  />
                </div>

                {/* Bảng danh sách khách thuê */}
                <div className="flex-1 overflow-auto">
                  {dsHienThi.length === 0 ? (
                    <div className="px-6 py-12 text-center text-xs text-slate-500">
                      Không tìm thấy khách thuê phù hợp trong nhóm này.
                      {tabKhachModal === "cho_xep_phong" &&
                        dsDaCoHoacQuaHan.length > 0 && (
                          <div className="mt-2">
                            <button
                              type="button"
                              onClick={() => setTabKhachModal("da_co_hd")}
                              className="cursor-pointer font-semibold text-teal-700 underline"
                            >
                              Xem {dsDaCoHoacQuaHan.length} kết quả ở tab Đã có
                              HĐ / Quá hạn →
                            </button>
                          </div>
                        )}
                      {tabKhachModal === "da_co_hd" &&
                        dsChoXepPhong.length > 0 && (
                          <div className="mt-2">
                            <button
                              type="button"
                              onClick={() => setTabKhachModal("cho_xep_phong")}
                              className="cursor-pointer font-semibold text-teal-700 underline"
                            >
                              Xem {dsChoXepPhong.length} kết quả ở tab Đang đợi
                              xếp phòng →
                            </button>
                          </div>
                        )}
                    </div>
                  ) : (
                    <table className="w-full border-collapse text-left text-xs">
                      <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-100 text-[11px] font-bold tracking-wider text-slate-600 uppercase">
                        <tr>
                          <th className="px-4 py-3 whitespace-nowrap">
                            Họ và tên
                          </th>
                          <th className="px-4 py-3 whitespace-nowrap">
                            Số CCCD
                          </th>
                          <th className="px-4 py-3 whitespace-nowrap">
                            Số điện thoại
                          </th>
                          <th className="px-4 py-3 whitespace-nowrap">
                            Tình trạng / Hợp đồng
                          </th>
                          <th className="px-4 py-3 text-right whitespace-nowrap">
                            Thao tác
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {dsHienThi.map((kt) => {
                          const idKhach = Number(kt.MaND);
                          const dangChonDongNay = idKhach === maNDDangChon;
                          const daChonChoKhac = maNDChonODongKhac.has(idKhach);
                          const thuocHDCu = khachThuocHopDongCu(kt, maHDTCu);
                          const daCoHD = laKhachDaCoHoacQuaHan(kt);
                          const trangThaiHDItem = String(
                            kt.TrangThaiHopDongGanNhat || "",
                          );
                          const labelTT =
                            HOP_DONG_STATUS_LABELS[trangThaiHDItem] ||
                            "Đã có HĐ";

                          const badgeCls =
                            trangThaiHDItem === "HetHan"
                              ? "border-amber-200 bg-amber-50 text-amber-800"
                              : trangThaiHDItem === "ChoHieuLuc"
                                ? "border-sky-200 bg-sky-50 text-sky-700"
                                : "border-indigo-200 bg-indigo-50 text-indigo-700";

                          const chonKhachNay = () => {
                            if (daChonChoKhac) return;
                            capNhatThanhVienForm(
                              dangChonKhachChoIdx,
                              "MaND",
                              idKhach,
                            );
                            dongModalChonKhach();
                          };

                          return (
                            <tr
                              key={kt.MaND}
                              onClick={chonKhachNay}
                              className={`transition ${
                                daChonChoKhac
                                  ? "cursor-not-allowed bg-slate-50/80 opacity-55"
                                  : dangChonDongNay
                                    ? "cursor-pointer bg-[#00FFCC]/15"
                                    : thuocHDCu
                                      ? "cursor-pointer bg-teal-50/40 hover:bg-teal-50"
                                      : "cursor-pointer hover:bg-slate-50"
                              }`}
                            >
                              <td className="px-4 py-3 font-semibold whitespace-nowrap text-slate-900">
                                <div className="flex items-center gap-1.5">
                                  {thuocHDCu && (
                                    <span
                                      title="Thành viên thuộc hợp đồng cũ đang nối tiếp"
                                      className="text-amber-500"
                                    >
                                      ★
                                    </span>
                                  )}
                                  <span>{kt.HoTen}</span>
                                </div>
                              </td>

                              <td className="px-4 py-3 font-mono whitespace-nowrap text-slate-700">
                                {kt.CCCD || "—"}
                              </td>

                              <td className="px-4 py-3 font-mono whitespace-nowrap text-slate-700">
                                {kt.SDT || "—"}
                              </td>

                              <td className="px-4 py-3 whitespace-nowrap">
                                {daCoHD ? (
                                  <span
                                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${badgeCls}`}
                                  >
                                    {kt.TenPhongGanNhat && (
                                      <strong>{kt.TenPhongGanNhat}</strong>
                                    )}
                                    {kt.MaHDTGanNhat &&
                                      `• HĐ #${kt.MaHDTGanNhat}`}
                                    {` • ${labelTT}`}
                                  </span>
                                ) : (
                                  <span className="inline-flex rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                                    Chờ xếp phòng
                                  </span>
                                )}
                              </td>

                              <td className="px-4 py-3 text-right whitespace-nowrap">
                                {daChonChoKhac ? (
                                  <span className="rounded-lg bg-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-500">
                                    Đã chọn
                                  </span>
                                ) : dangChonDongNay ? (
                                  <span className="rounded-lg bg-teal-600 px-2.5 py-1 text-[11px] font-semibold text-white">
                                    ✓ Đang chọn
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      chonKhachNay();
                                    }}
                                    className="cursor-pointer rounded-lg border border-teal-300 bg-[#00FFCC]/40 px-3 py-1 text-[11px] font-semibold text-slate-900 transition hover:bg-[#00FFCC]"
                                  >
                                    Chọn
                                  </button>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
            </div>
          );
        })()}
    </form>
  );
}