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
    0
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

const chuyenChuoiThanhSo = (chuoiHienThi: string): number => {
  const chuoiSo = chuoiHienThi.replace(/\D/g, "");
  return chuoiSo ? Number(chuoiSo) : 0;
};

const laDaChuyenDiThucTe = (
  ngayDi?: string | null,
  mocHienTai?: string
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
    case "DaHuy":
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
  catalog: PhiDichVuItem[]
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
  soNguoiDangO: number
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
    initialData?.maPhong ?? ""
  );
  const [maHDTCu, setMaHDTCu] = useState<number | "">(
    initialData?.maHDTCu ?? ""
  );
  const [giaPhongHienThi, setGiaPhongHienThi] = useState<string>(
    initialData?.giaPhongThoaThuan !== undefined
      ? dinhDangSoCoDauCham(initialData.giaPhongThoaThuan)
      : ""
  );
  const [ngayKy, setNgayKy] = useState<string>(initialData?.ngayKy || today);
  const [ngayBD, setNgayBD] = useState<string>(initialData?.ngayBD || today);
  const [ngayKT, setNgayKT] = useState<string>(initialData?.ngayKT || "");
  const [tienCocHienThi, setTienCocHienThi] = useState<string>(
    dinhDangSoCoDauCham(initialData?.tienCoc || 0)
  );
  const [tienCocChuyenTiepHienThi, setTienCocChuyenTiepHienThi] =
    useState<string>(dinhDangSoCoDauCham(initialData?.tienCocChuyenTiep || 0));
  const [trangThaiHD, setTrangThaiHD] = useState<string>(() => {
    if (mode === "edit") return initialData?.trangThai || "ConHieuLuc";
    const initBD = initialData?.ngayBD || today;
    return initBD > today ? "ChoHieuLuc" : "ConHieuLuc";
  });

  const [chiSoDienBanGiao, setChiSoDienBanGiao] = useState<string>(
    initialData?.chiSoDienBanGiao !== undefined
      ? String(initialData.chiSoDienBanGiao)
      : "0"
  );
  const [chiSoNuocBanGiao, setChiSoNuocBanGiao] = useState<string>(
    initialData?.chiSoNuocBanGiao !== undefined
      ? String(initialData.chiSoNuocBanGiao)
      : "0"
  );

  const [thanhVienChon, setThanhVienChon] = useState<ThanhVienForm[]>(
    initialData?.thanhVienList || []
  );

  const [dichVuChonMap, setDichVuChonMap] = useState<
    Record<number, DichVuChonState>
  >(() =>
    parseDichVuBanDau(
      initialData?.dichVuList?.length
        ? initialData.dichVuList
        : initialData?.maPDVList,
      danhSachPhiDichVu
    )
  );

  const [attemptedSubmit, setAttemptedSubmit] = useState<boolean>(false);
  const [loiForm, setLoiForm] = useState<LoiFormState>({});

  const dangHieuLucKhiSua = mode === "edit" && trangThaiGoc === "ConHieuLuc";
  const ngayKTToiThieu = congThemThang(ngayBD, 1);

  useEffect(() => {
    if (!initialData) return;
    if (initialData.maPhong !== undefined) setMaPhong(initialData.maPhong);
    if (initialData.maHDTCu !== undefined) setMaHDTCu(initialData.maHDTCu);
    if (initialData.giaPhongThoaThuan !== undefined) {
      setGiaPhongHienThi(dinhDangSoCoDauCham(initialData.giaPhongThoaThuan));
    }
    if (initialData.ngayKy) setNgayKy(initialData.ngayKy);
    if (initialData.ngayBD) {
      setNgayBD(initialData.ngayBD);
      if (mode === "create") {
        setTrangThaiHD(
          initialData.ngayBD > today ? "ChoHieuLuc" : "ConHieuLuc"
        );
      }
    }
    if (initialData.ngayKT) setNgayKT(initialData.ngayKT);
    if (initialData.tienCoc !== undefined) {
      setTienCocHienThi(dinhDangSoCoDauCham(initialData.tienCoc));
    }
    if (initialData.tienCocChuyenTiep !== undefined) {
      setTienCocChuyenTiepHienThi(
        dinhDangSoCoDauCham(initialData.tienCocChuyenTiep)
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
        }))
      );
    }
    if (initialData.dichVuList || initialData.maPDVList) {
      setDichVuChonMap(
        parseDichVuBanDau(
          initialData.dichVuList?.length
            ? initialData.dichVuList
            : initialData.maPDVList,
          danhSachPhiDichVu
        )
      );
    }
  }, [initialData, mode, danhSachPhiDichVu, today]);

  const phongDangChon = useMemo(
    () => danhSachPhong.find((p) => Number(p.MaPhong) === Number(maPhong)),
    [danhSachPhong, maPhong]
  );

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
        Boolean(dichVuChonMap[layMaDV(dv)])
    );
  }, [danhSachPhiDichVu, phongDangChon, dichVuChonMap]);

  const danhSachHopDongCuCungPhong = useMemo(() => {
    if (!maPhong) return [];
    return danhSachHopDongCu.filter(
      (hd) =>
        Number(hd.MaPhong) === Number(maPhong) &&
        (!currentMaHDT || Number(hd.MaHDT) !== Number(currentMaHDT))
    );
  }, [danhSachHopDongCu, maPhong, currentMaHDT]);

  const soThanhVienDangO = useMemo(
    () =>
      thanhVienChon.filter(
        (tv) => Number(tv.MaND) > 0 && !laDaChuyenDiThucTe(tv.NgayDi, today)
      ).length,
    [thanhVienChon, today]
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
      soThanhVienDangO >= Number(phongDangChon.SoNguoiToiDa)
  );

  const xuLyChonPhong = (idPhong: number) => {
    setMaPhong(idPhong || "");
    if (maHDTCu) {
      const hdCuObj = danhSachHopDongCu.find(
        (hd) => Number(hd.MaHDT) === Number(maHDTCu)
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
        setGiaPhongHienThi(dinhDangSoCoDauCham(phongMoi.Gia || 0));
        if (phongMoi.Gia && chuyenChuoiThanhSo(tienCocHienThi) === 0) {
          setTienCocHienThi(dinhDangSoCoDauCham(phongMoi.Gia));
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
      setTienCocChuyenTiepHienThi(dinhDangSoCoDauCham(cocCu));
      if (chuyenChuoiThanhSo(tienCocHienThi) < cocCu) {
        setTienCocHienThi(dinhDangSoCoDauCham(cocCu));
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
    e: React.ChangeEvent<HTMLInputElement>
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
          : tv
      )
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
        mocToiThieu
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
        ngayKTToiThieu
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
          ngayKTToiThieu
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
        (tv) => tv.VaiTro === "DaiDien" && !laDaChuyenDiThucTe(tv.NgayDi, today)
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
    value: any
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
      ["DaDangKy", "DaGiaHan", "CanXoaTamTru", "DaHuyTamTru"].includes(
        target.TamTru
      )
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
          (tv) => !laDaChuyenDiThucTe(tv.NgayDi, today)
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
    patch: Partial<DichVuChonState>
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
        mocToiThieu1Thang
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
      (tv) => !laDaChuyenDiThucTe(tv.NgayDi, today)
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
        (tv) => !tv.NgayVao || tv.NgayVao < ngayBD || tv.NgayVao > ngayKT
      );
      if (tvSaiNgayVao) {
        loiMoi.thanhVien =
          "Ngày vào ở của thành viên phải nằm trong khoảng từ Ngày bắt đầu đến Ngày kết thúc hợp đồng!";
      } else {
        const tvSaiNgayDi = dsHopLe.find(
          (tv) =>
            tv.NgayDi &&
            (tv.NgayDi < tv.NgayVao || (ngayKT && tv.NgayDi > ngayKT))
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

    const danhSachDichVuGuiLen: DichVuHopDongPayload[] =
      danhSachDichVuKhaDung
        .filter((pdv) => Boolean(dichVuChonMap[layMaDV(pdv)]))
        .map((pdv) => {
          const id = layMaDV(pdv);
          const picked = dichVuChonMap[id];
          const soLuong = tinhSoLuongHieuLuc(
            pdv,
            picked.SoLuong,
            soThanhVienDangO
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
        LoaiLienKet: maHDTCu
          ? initialData?.loaiLienKet || "GiaHan"
          : "KhoiTao",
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
      TrangThai: trangThaiHD as "ChoHieuLuc" | "ConHieuLuc" | "HetHan" | "DaHuy",
      DanhSachThanhVien: dsHopLe,
      DanhSachDichVu: danhSachDichVuGuiLen,
    };
    await onSubmit(payloadEdit);
  };

  return (
    <form
      onSubmit={xuLySubmitForm}
      noValidate
      className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-8 shadow-xs space-y-6 text-sm text-slate-900"
    >
      {loiForm.chung && (
        <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200">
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
            <span className="rounded-full bg-amber-50 border border-amber-200 px-3 py-1 text-xs font-medium text-amber-800">
              Giá điện/nước chụp lúc ký:{" "}
              <strong>{dinhDangTienVN(giaDienNuocApDung.GiaDien)}đ/kWh</strong>{" "}
              •{" "}
              <strong>{dinhDangTienVN(giaDienNuocApDung.GiaNuoc)}đ/m³</strong>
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
                className={`w-full px-3.5 py-2.5 border rounded-xl text-sm font-normal text-slate-900 bg-white focus:outline-none transition disabled:bg-slate-100 disabled:text-slate-600 disabled:cursor-not-allowed ${inputErrorClass(
                  loiForm.maPhong
                )}`}
              >
                <option value="">-- Chọn phòng --</option>
                {danhSachPhong.map((p) => {
                  const isBaoTri =
                    mode === "create" && String(p.TrangThai) === "BaoTri";
                  return (
                    <option
                      key={p.MaPhong}
                      value={p.MaPhong}
                      disabled={isBaoTri}
                    >
                      {p.TenPhong} {p.TenKhu ? `- ${p.TenKhu}` : ""} (
                      {dinhDangTienVN(p.Gia)}đ • Tối đa {p.SoNguoiToiDa} người •{" "}
                      {p.TrangThai})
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
                • Sức chứa:{" "}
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
                  className={`w-full pl-3.5 pr-14 py-2.5 border rounded-xl text-sm font-medium text-slate-900 bg-white focus:outline-none transition ${inputErrorClass(
                    loiForm.giaPhongThoaThuan
                  )}`}
                />
                <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 rounded bg-slate-100 px-1.5 py-0.5 text-xs font-medium text-slate-600 border border-slate-200">
                  VNĐ
                </span>
              </div>
            </FormField>
            <small className="mt-1.5 block text-[11px] text-slate-500">
              Giá chụp cố định cho hợp đồng này, không bị lệch khi đổi giá niêm
              yết phòng sau này.
            </small>
          </div>

          {/* Hợp đồng kỳ trước (Lọc đúng theo cùng phòng) */}
          <div>
            <FormField label="Hợp đồng kỳ trước (Nếu gia hạn)">
              <select
                value={maHDTCu}
                disabled={!maPhong || mode === "edit"}
                onChange={(e) => xuLyChonHopDongCu(e.target.value)}
                className="w-full px-3.5 py-2.5 border border-slate-300 bg-white rounded-xl text-sm font-normal text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#00FFCC] disabled:bg-slate-100 disabled:text-slate-500"
              >
                <option value="">
                  {maPhong ? "-- Không nối tiếp --" : "-- Chọn phòng trước --"}
                </option>
                {danhSachHopDongCuCungPhong.map((hdc) => (
                  <option key={hdc.MaHDT} value={hdc.MaHDT}>
                    HĐ #{hdc.MaHDT} ({hienThiNgayVN(hdc.NgayBD)} →{" "}
                    {hienThiNgayVN(hdc.NgayKT)} • {hdc.TrangThai})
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
                  className={`w-full pl-3.5 pr-14 py-2.5 border rounded-xl text-sm font-medium text-teal-700 bg-white focus:outline-none transition ${inputErrorClass(
                    loiForm.tienCoc
                  )}`}
                />
                <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 rounded bg-teal-50 px-1.5 py-0.5 text-xs font-medium text-teal-700 border border-teal-200">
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
                className="rounded-lg bg-[#00FFCC]/20 px-2 py-0.5 font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                +100.000
              </button>
              <button
                type="button"
                onClick={() =>
                  setTienCocHienThi(dinhDangSoCoDauCham(tienCocSo + 500000))
                }
                className="rounded-lg bg-[#00FFCC]/20 px-2 py-0.5 font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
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
                    className={`w-full pl-3.5 pr-14 py-2.5 border rounded-xl text-sm font-medium text-indigo-700 bg-white focus:outline-none transition ${inputErrorClass(
                      loiForm.tienCocChuyenTiep
                    )}`}
                  />
                  <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 rounded bg-indigo-50 px-1.5 py-0.5 text-xs font-medium text-indigo-700 border border-indigo-200">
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
              className={`w-full px-3.5 py-2.5 border rounded-xl text-sm font-normal text-slate-900 bg-white focus:outline-none transition ${inputErrorClass(
                loiForm.ngayKy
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
                className={`w-full px-3.5 py-2.5 border rounded-xl text-sm font-normal text-slate-900 bg-white focus:outline-none transition ${inputErrorClass(
                  loiForm.ngayBD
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
                className={`w-full px-3.5 py-2.5 border rounded-xl text-sm font-normal text-slate-900 bg-white focus:outline-none transition ${inputErrorClass(
                  loiForm.ngayKT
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
                        className="rounded-lg border border-teal-300 bg-[#00FFCC]/20 px-2.5 py-0.5 font-medium text-slate-800 hover:bg-[#00FFCC]/40 cursor-pointer"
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
                  className="rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-0.5 font-medium text-amber-800 hover:bg-amber-100 cursor-pointer"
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
                    className={`w-full pl-3.5 pr-14 py-2.5 border rounded-xl text-sm font-normal text-slate-900 bg-white focus:outline-none transition ${inputErrorClass(
                      loiForm.chiSoDien
                    )}`}
                  />
                  <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 rounded bg-amber-50 px-1.5 py-0.5 text-xs font-medium text-amber-800 border border-amber-200">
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
                    className={`w-full pl-3.5 pr-14 py-2.5 border rounded-xl text-sm font-normal text-slate-900 bg-white focus:outline-none transition ${inputErrorClass(
                      loiForm.chiSoNuoc
                    )}`}
                  />
                  <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 rounded bg-sky-50 px-1.5 py-0.5 text-xs font-medium text-sky-800 border border-sky-200">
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
                className={`w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm font-normal text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#00FFCC] ${
                  mode === "create"
                    ? "bg-slate-100 text-slate-600 cursor-not-allowed"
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
      <div className="pt-4 border-t border-slate-200 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-800">
              2. Danh sách người thuê lưu trú trong phòng{" "}
              <span className="text-red-500">*</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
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
              • Hồ sơ tạm trú được quản lý độc lập theo từng đợt cư trú.
            </p>
          </div>
          <button
            type="button"
            disabled={daDatSucChuaToiDa}
            onClick={themThanhVienVaoForm}
            className="px-4 py-2 rounded-full bg-[#00FFCC] hover:bg-[#00e6b8] disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed text-slate-900 text-xs font-semibold shadow-2xs cursor-pointer transition"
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
              ["DaDangKy", "DaGiaHan", "CanXoaTamTru", "DaHuyTamTru"].includes(
                tv.TamTru
              );
            const khoaDaiDienDangHieuLuc =
              dangHieuLucKhiSua && tv.VaiTro === "DaiDien" && !daChuyenDi;
            const ttBadge = getTamTruLabel(tv.TamTru);

            const maNDChonODongKhac = new Set(
              thanhVienChon
                .filter(
                  (item, i) =>
                    i !== idx && !laDaChuyenDiThucTe(item.NgayDi, today)
                )
                .map((item) => Number(item.MaND))
                .filter((id) => id > 0)
            );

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
                    ngayKT
                  )}.`
                : null;
            const invalidNgayDi =
              Number(tv.MaND) > 0 &&
              tv.NgayDi &&
              (tv.NgayDi < tv.NgayVao || (ngayKT && tv.NgayDi > ngayKT))
                ? "Phải >= Ngày vào và <= Ngày kết thúc HĐ."
                : null;

            return (
              <div
                key={tv.MaCTHDT ? `ct-${tv.MaCTHDT}` : `new-${idx}`}
                className={`rounded-2xl border p-4 space-y-3 transition ${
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
                      <span className="rounded-full bg-slate-900 px-2.5 py-0.5 text-xs font-medium text-white">
                        Đại diện HĐ
                      </span>
                    )}
                    {daChuyenDi && (
                      <span className="rounded-full bg-amber-100 border border-amber-200 px-2.5 py-0.5 text-xs font-medium text-amber-800">
                        Đã chuyển đi ({hienThiNgayVN(tv.NgayDi)})
                      </span>
                    )}
                    {duKienChuyenDi && (
                      <span className="rounded-full bg-sky-50 border border-sky-200 px-2.5 py-0.5 text-xs font-medium text-sky-700">
                        Dự kiến chuyển đi ({hienThiNgayVN(tv.NgayDi)})
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => xoaThanhVienKhoiForm(idx)}
                    disabled={khoaXoaViTamTru || khoaDaiDienDangHieuLuc}
                    title={
                      khoaDaiDienDangHieuLuc
                        ? "Không thể gỡ Đại diện trực tiếp — hãy dùng Đổi đại diện hoặc Thanh lý"
                        : khoaXoaViTamTru
                          ? "Thành viên đã phát sinh tạm trú — hãy nhập Ngày chuyển đi thay vì xóa dòng"
                          : "Xóa thành viên khỏi hợp đồng"
                    }
                    className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                      khoaXoaViTamTru || khoaDaiDienDangHieuLuc
                        ? "bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed"
                        : "bg-red-50 hover:bg-red-100 border-red-200 text-red-700 cursor-pointer"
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
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Khách thuê <span className="text-red-500">*</span>
                    </label>
                    <select
                      value={tv.MaND}
                      disabled={khoaXoaViTamTru || khoaDaiDienDangHieuLuc}
                      onChange={(e) =>
                        capNhatThanhVienForm(idx, "MaND", Number(e.target.value))
                      }
                      className={`w-full rounded-xl border px-3 py-2 text-sm font-normal text-slate-900 bg-white focus:outline-none transition disabled:bg-slate-100 disabled:text-slate-600 ${inputErrorClass(
                        missingMember
                      )}`}
                    >
                      <option value={0}>-- Chọn khách thuê --</option>
                      {danhSachKhachThue.map((kt) => {
                        const daChonChoKhac = maNDChonODongKhac.has(
                          Number(kt.MaND)
                        );
                        return (
                          <option
                            key={kt.MaND}
                            value={kt.MaND}
                            disabled={daChonChoKhac}
                          >
                            {kt.HoTen}
                            {kt.SDT ? ` - ${kt.SDT}` : ""}
                            {daChonChoKhac ? " (Đã chọn)" : ""}
                          </option>
                        );
                      })}
                    </select>
                    <FormError message={missingMember} />
                  </div>

                  <div className="md:col-span-3">
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Vai trò
                    </label>
                    <select
                      value={tv.VaiTro}
                      disabled={dangHieuLucKhiSua}
                      onChange={(e) =>
                        capNhatThanhVienForm(idx, "VaiTro", e.target.value)
                      }
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#00FFCC] disabled:bg-slate-100 disabled:text-slate-600"
                    >
                      <option value="DaiDien">Người đại diện</option>
                      <option value="ThanhVien">Thành viên ở ghép</option>
                    </select>
                  </div>

                  <div className="md:col-span-3">
                    <label className="block text-xs font-medium text-slate-600 mb-1">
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
                    <label className="block text-xs font-medium text-slate-600 mb-1">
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
                      className={`w-full rounded-xl border bg-white px-3 py-2 text-sm font-normal text-slate-900 focus:outline-none transition ${inputErrorClass(
                        invalidNgayVao
                      )}`}
                    />
                    <FormError message={invalidNgayVao} />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-medium text-slate-600">
                        Ngày chuyển đi (không bắt buộc)
                      </label>
                      {tv.NgayDi && !khoaDaiDienDangHieuLuc && (
                        <button
                          type="button"
                          onClick={() =>
                            capNhatThanhVienForm(idx, "NgayDi", "")
                          }
                          className="text-xs text-slate-500 hover:text-red-600 cursor-pointer"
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
                      className={`w-full rounded-xl border bg-white px-3 py-2 text-sm font-normal text-slate-900 focus:outline-none transition disabled:bg-slate-100 disabled:text-slate-500 ${inputErrorClass(
                        invalidNgayDi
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
      <div className="pt-4 border-t border-slate-200 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-800">
              3. Phí dịch vụ áp dụng hàng tháng (Chụp giá theo hợp đồng)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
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
            const coCheGia: CoCheGiaDichVu =
              picked?.CoCheGia || "CoDinhTheoHD";
            const donGiaApDung =
              coCheGia === "TheoBangGiaChung"
                ? donGiaDanhMuc
                : picked?.DonGiaApDung ?? donGiaDanhMuc;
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
                      className="mt-0.5 h-4 w-4 accent-teal-600 cursor-pointer shrink-0"
                    />
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-medium text-slate-900">
                          {tenDV}
                        </span>
                        <span className="rounded-md bg-white border border-slate-200 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                          {pdv.TenKhu ? pdv.TenKhu : "Toàn hệ thống"}
                        </span>
                      </div>
                      <div className="text-xs font-medium text-teal-700 mt-0.5">
                        Niêm yết: {dinhDangTienVN(donGiaDanhMuc)} đ{" "}
                        <span className="font-normal text-slate-500">
                          / {donViTinh} • {layCachTinhLabel(pdv.CachTinh)}
                        </span>
                      </div>
                      {moTa && (
                        <div className="text-xs text-slate-500 mt-0.5 leading-snug">
                          {moTa}
                        </div>
                      )}
                    </div>
                  </div>
                  {checked && (
                    <span className="rounded-full bg-teal-600 px-2 py-0.5 text-[11px] font-medium text-white shrink-0">
                      ✓ Đã chọn
                    </span>
                  )}
                </label>

                {checked && picked && (
                  <div className="space-y-2 pt-2.5 border-t border-teal-200/70">
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <div>
                        <label className="block text-[11px] text-slate-600 mb-0.5">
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
                          className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs text-slate-800 focus:outline-none focus:ring-1 focus:ring-teal-500"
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
                        <label className="block text-[11px] text-slate-600 mb-0.5">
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
                          className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-900 focus:outline-none focus:ring-1 focus:ring-teal-500 disabled:bg-slate-100 disabled:text-slate-500"
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs text-slate-600">
                          Số lượng:
                        </span>
                        {khoaSoLuong ? (
                          <span className="rounded-lg bg-white border border-slate-200 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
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
                              className="h-6 w-6 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-800 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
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
                                      Math.floor(Number(e.target.value)) || 1
                                    )
                                  ),
                                })
                              }
                              className="w-12 rounded-lg border border-slate-300 bg-white py-0.5 text-center text-xs font-normal text-slate-900 focus:outline-none focus:ring-1 focus:ring-teal-500"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                capNhatDichVuField(maDV, {
                                  SoLuong: Math.min(50, picked.SoLuong + 1),
                                })
                              }
                              className="h-6 w-6 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-800 hover:bg-slate-100 cursor-pointer"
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
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-700 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-teal-500"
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
    </form>
  );
}