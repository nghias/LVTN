// client/src/components/hopDong/HopDongForm.tsx
"use client";

import React, { useState, useEffect, useMemo } from "react";
import { FormField, FormActions } from "@/components/common/FormPrimitives";
import { FormError, inputErrorClass } from "@/utils/formValidation";
import { PhiDichVuItem, TrangThaiTamTru } from "@/types/hopDong.type";
import { dinhDangTienVN } from "@/utils/soThanhChu.util";

export type { TrangThaiTamTru };

export interface ThanhVienForm {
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
}

interface LoiFormState {
  maPhong?: string;
  ngayKy?: string;
  ngayBD?: string;
  ngayKT?: string;
  tienCoc?: string;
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

const layDonGiaDV = (pdv: PhiDichVuItem): number =>
  Math.round(Number(pdv?.DonGia ?? pdv?.Gia ?? 0));

const layDonViTinhDV = (pdv: PhiDichVuItem): string =>
  String(pdv?.DonViTinh ?? "Tháng").trim();

const layMoTaDV = (pdv: PhiDichVuItem): string =>
  String(pdv?.MoTa ?? pdv?.GhiChu ?? "").trim();

const parseDichVuBanDau = (
  rawList?: Array<number | { MaDV?: number; MaPDV?: number; SoLuong?: number }>
): Record<number, number> => {
  const map: Record<number, number> = {};
  if (!Array.isArray(rawList)) return map;

  for (const item of rawList) {
    if (typeof item === "number") {
      if (item > 0) map[item] = 1;
    } else if (item && typeof item === "object") {
      const id = Number(item.MaDV ?? item.MaPDV ?? 0);
      if (id > 0) {
        map[id] = Math.max(1, Number(item.SoLuong) || 1);
      }
    }
  }
  return map;
};

const getTamTruLabel = (tamTru?: string) => {
  switch (tamTru) {
    case "DaDangKy":
      return { text: "Đã đăng ký", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" };
    case "DaGiaHan":
      return { text: "Đã gia hạn", cls: "bg-teal-50 text-teal-700 border-teal-200" };
    case "DangCho":
      return { text: "Đang chờ duyệt", cls: "bg-amber-50 text-amber-800 border-amber-200" };
    case "HetHan":
      return { text: "Hết hạn tạm trú", cls: "bg-rose-50 text-rose-700 border-rose-200" };
    case "DaHuy":
    case "DaHuyTamTru":
      return { text: "Đã xóa tạm trú", cls: "bg-slate-100 text-slate-600 border-slate-200" };
    default:
      return { text: "Chưa đăng ký", cls: "bg-slate-50 text-slate-600 border-slate-200" };
  }
};

interface HopDongFormProps {
  mode: "create" | "edit";
  currentMaHDT?: number | null;
  initialData?: {
    maPhong?: number | "";
    maHDTCu?: number | "";
    ngayKy?: string;
    ngayBD?: string;
    ngayKT?: string;
    tienCoc?: number;
    trangThai?: string;
    chiSoDienBanGiao?: number;
    chiSoNuocBanGiao?: number;
    thanhVienList?: ThanhVienForm[];
    maPDVList?: Array<
      number | { MaDV?: number; MaPDV?: number; SoLuong?: number }
    >;
    dichVuList?: Array<{ MaDV?: number; MaPDV?: number; SoLuong?: number }>;
  };
  danhSachPhong: any[];
  danhSachKhachThue: any[];
  danhSachPhiDichVu: PhiDichVuItem[];
  danhSachHopDongCu: any[];
  trangThaiGoc?: string;
  ngayKyGoc?: string;
  ngayBDGoc?: string;
  ngayKTGoc?: string;
  submitting: boolean;
  submitLabel: string;
  cancelHref: string;
  onSubmit: (payload: any) => Promise<void>;
}

export default function HopDongForm({
  mode,
  currentMaHDT = null,
  initialData,
  danhSachPhong,
  danhSachKhachThue,
  danhSachPhiDichVu,
  danhSachHopDongCu,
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
  const [ngayKy, setNgayKy] = useState<string>(initialData?.ngayKy || today);
  const [ngayBD, setNgayBD] = useState<string>(initialData?.ngayBD || today);
  const [ngayKT, setNgayKT] = useState<string>(initialData?.ngayKT || "");
  const [tienCocHienThi, setTienCocHienThi] = useState<string>(
    dinhDangSoCoDauCham(initialData?.tienCoc || 0)
  );
  const [trangThaiHD, setTrangThaiHD] = useState<string>(
    mode === "create" ? "ConHieuLuc" : initialData?.trangThai || "ConHieuLuc"
  );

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

  const [dichVuChonMap, setDichVuChonMap] = useState<Record<number, number>>(
    () =>
      parseDichVuBanDau(
        initialData?.dichVuList?.length
          ? initialData.dichVuList
          : initialData?.maPDVList
      )
  );

  const [attemptedSubmit, setAttemptedSubmit] = useState<boolean>(false);
  const [loiForm, setLoiForm] = useState<LoiFormState>({});

  const ngayKTToiThieu = congThemThang(ngayBD, 1);

  useEffect(() => {
    if (!initialData) return;
    if (initialData.maPhong !== undefined) setMaPhong(initialData.maPhong);
    if (initialData.maHDTCu !== undefined) setMaHDTCu(initialData.maHDTCu);
    if (initialData.ngayKy) setNgayKy(initialData.ngayKy);
    if (initialData.ngayBD) setNgayBD(initialData.ngayBD);
    if (initialData.ngayKT) setNgayKT(initialData.ngayKT);
    if (initialData.tienCoc !== undefined) {
      setTienCocHienThi(dinhDangSoCoDauCham(initialData.tienCoc));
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
            : initialData.maPDVList
        )
      );
    }
  }, [initialData, mode]);

  const phongDangChon = useMemo(
    () => danhSachPhong.find((p) => Number(p.MaPhong) === Number(maPhong)),
    [danhSachPhong, maPhong]
  );

  // Chỉ cho phép nối chuỗi Hợp đồng kỳ trước thuộc CÙNG PHÒNG (khớp ràng buộc Backend)
  const danhSachHopDongCuCungPhong = useMemo(() => {
    if (!maPhong) return [];
    return danhSachHopDongCu.filter(
      (hd) =>
        Number(hd.MaPhong) === Number(maPhong) &&
        (!currentMaHDT || Number(hd.MaHDT) !== Number(currentMaHDT))
    );
  }, [danhSachHopDongCu, maPhong, currentMaHDT]);

  const { soDichVuDaChon, tongPhiDichVuThang } = useMemo(() => {
    let count = 0;
    let total = 0;
    for (const pdv of danhSachPhiDichVu) {
      const id = layMaDV(pdv);
      const qty = dichVuChonMap[id];
      if (qty && qty > 0) {
        count += 1;
        total += layDonGiaDV(pdv) * qty;
      }
    }
    return { soDichVuDaChon: count, tongPhiDichVuThang: total };
  }, [danhSachPhiDichVu, dichVuChonMap]);

  const soThanhVienDangO = useMemo(
    () =>
      thanhVienChon.filter(
        (tv) => Number(tv.MaND) > 0 && !laDaChuyenDiThucTe(tv.NgayDi, today)
      ).length,
    [thanhVienChon, today]
  );

  const goiYCapNhatNgayKTHuySom =
    mode === "edit" &&
    trangThaiHD === "DaHuy" &&
    trangThaiHD !== trangThaiGoc &&
    Boolean(ngayKT) &&
    ngayKT > today;

  const xuLyChonPhong = (idPhong: number) => {
    setMaPhong(idPhong || "");
    // Reset MaHDTCu nếu đổi sang phòng khác không khớp hợp đồng cũ
    if (maHDTCu) {
      const hdCuObj = danhSachHopDongCu.find(
        (hd) => Number(hd.MaHDT) === Number(maHDTCu)
      );
      if (!hdCuObj || Number(hdCuObj.MaPhong) !== idPhong) {
        setMaHDTCu("");
      }
    }

    const phongMoi = danhSachPhong.find((p) => Number(p.MaPhong) === idPhong);

    if (mode === "create" && phongMoi) {
      if (phongMoi.Gia && chuyenChuoiThanhSo(tienCocHienThi) === 0) {
        setTienCocHienThi(dinhDangSoCoDauCham(phongMoi.Gia));
      }
      if (phongMoi.ChiSoDienGanNhat !== undefined) {
        setChiSoDienBanGiao(String(Number(phongMoi.ChiSoDienGanNhat) || 0));
      }
      if (phongMoi.ChiSoNuocGanNhat !== undefined) {
        setChiSoNuocBanGiao(String(Number(phongMoi.ChiSoNuocGanNhat) || 0));
      }
    }

    setLoiForm((prev) => ({
      ...prev,
      maPhong: idPhong ? undefined : "Vui lòng chọn phòng trọ!",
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
      chung: undefined,
    }));
  };

  const xuLyDoiNgayKy = (ngayMoi: string) => {
    setNgayKy(ngayMoi);
    let loiNgayKy: string | undefined = undefined;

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

    setThanhVienChon((prev) =>
      prev.map((tv) =>
        tv.NgayVao === ngayBDCu || !tv.NgayVao
          ? { ...tv, NgayVao: ngayMoi }
          : tv
      )
    );

    let loiNgayBD: string | undefined = undefined;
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
    if (ngayKT && ngayMoi && ngayKT < ngayMoi) {
      loiNgayKT = "Ngày kết thúc thuê không được nhỏ hơn Ngày bắt đầu thuê!";
    } else if (
      trangThaiHD === "ConHieuLuc" &&
      ngayKT &&
      mocToiThieu &&
      ngayKT < mocToiThieu
    ) {
      loiNgayKT = `Hợp đồng còn hiệu lực phải tối thiểu 01 tháng (từ ${hienThiNgayVN(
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

    let loiNgayKT: string | undefined = undefined;
    if (!ngayMoi) {
      loiNgayKT = "Vui lòng chọn ngày kết thúc hợp đồng!";
    } else if (ngayBD && ngayMoi < ngayBD) {
      loiNgayKT = "Ngày kết thúc thuê không được nhỏ hơn Ngày bắt đầu thuê!";
    } else if (
      trangThaiHD === "ConHieuLuc" &&
      ngayKTToiThieu &&
      ngayMoi < ngayKTToiThieu
    ) {
      loiNgayKT = `Hợp đồng còn hiệu lực phải ít nhất 01 tháng từ ngày bắt đầu (tối thiểu từ ${hienThiNgayVN(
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
    let loiNgayKT: string | undefined = undefined;

    if (trangThaiMoi === "ConHieuLuc") {
      if (ngayKT && ngayKT < today) {
        loiNgayKT =
          'Khi chuyển lại "Còn hiệu lực", vui lòng gia hạn Ngày kết thúc lớn hơn hoặc bằng hôm nay!';
      } else if (ngayKT && ngayKTToiThieu && ngayKT < ngayKTToiThieu) {
        loiNgayKT = `Hợp đồng còn hiệu lực phải có thời hạn tối thiểu 01 tháng (từ ${hienThiNgayVN(
          ngayKTToiThieu
        )})!`;
      }
    } else if (ngayBD && ngayKT && ngayKT < ngayBD) {
      loiNgayKT = "Ngày kết thúc thuê không được nhỏ hơn Ngày bắt đầu thuê!";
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
      ["DaDangKy", "DaGiaHan"].includes(target.TamTru)
    ) {
      setLoiForm((prev) => ({
        ...prev,
        thanhVien:
          'Không thể xóa cứng thành viên đang có tạm trú. Hãy nhập "Ngày chuyển đi" để hệ thống giữ lại thông tin nhắc hủy tạm trú!',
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

  const batTatDichVu = (maDV: number, checked: boolean) => {
    setDichVuChonMap((prev) => {
      const next = { ...prev };
      if (checked) {
        next[maDV] = prev[maDV] || 1;
      } else {
        delete next[maDV];
      }
      return next;
    });
  };

  const capNhatSoLuongDichVu = (maDV: number, soLuongMoi: number) => {
    const qty = Math.max(1, Math.min(20, Math.floor(soLuongMoi) || 1));
    setDichVuChonMap((prev) => ({
      ...prev,
      [maDV]: qty,
    }));
  };

  const kiemTraHopLe = (): boolean => {
    const loiMoi: LoiFormState = {};
    const soTienCoc = chuyenChuoiThanhSo(tienCocHienThi);

    if (!maPhong) {
      loiMoi.maPhong = "Vui lòng chọn phòng trọ!";
    } else if (
      mode === "create" &&
      String(phongDangChon?.TrangThai || "") === "BaoTri"
    ) {
      loiMoi.maPhong =
        "Phòng đang ở trạng thái Bảo trì, không thể lập hợp đồng mới!";
    }

    if (tienCocHienThi.trim() === "" || soTienCoc < 0) {
      loiMoi.tienCoc = "Vui lòng nhập số tiền đặt cọc hợp lệ!";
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
    } else if (ngayBD && ngayKT < ngayBD) {
      loiMoi.ngayKT =
        "Ngày kết thúc thuê không được nhỏ hơn Ngày bắt đầu thuê!";
    } else if (
      trangThaiHD === "ConHieuLuc" &&
      mocToiThieu1Thang &&
      ngayKT < mocToiThieu1Thang
    ) {
      loiMoi.ngayKT = `Hợp đồng còn hiệu lực phải tối thiểu 01 tháng kể từ ngày bắt đầu (từ ${hienThiNgayVN(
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
    const maNDs = dsHopLe.map((tv) => Number(tv.MaND));

    if (thanhVienChon.length === 0 || dsHopLe.length === 0) {
      loiMoi.thanhVien =
        "Vui lòng thêm và chọn ít nhất 01 khách thuê lưu trú trong phòng!";
    } else if (coDongChuaChon) {
      loiMoi.thanhVien =
        "Có dòng thành viên chưa chọn khách thuê. Vui lòng chọn khách hoặc xóa dòng trống!";
    } else if (new Set(maNDs).size !== maNDs.length) {
      loiMoi.thanhVien =
        "Không được chọn trùng một khách thuê nhiều lần trong cùng hợp đồng!";
    } else if (!dsHopLe.some((tv) => tv.VaiTro === "DaiDien")) {
      loiMoi.thanhVien =
        "Hợp đồng bắt buộc phải có 01 khách thuê giữ vai trò Người đại diện!";
    } else if (trangThaiHD === "ConHieuLuc" && dsDangO.length === 0) {
      loiMoi.thanhVien =
        'Hợp đồng đang "Còn hiệu lực" phải có ít nhất 01 thành viên đang lưu trú (chưa chuyển đi tính đến hôm nay)!';
    } else if (
      trangThaiHD === "ConHieuLuc" &&
      !dsDangO.some((tv) => tv.VaiTro === "DaiDien")
    ) {
      loiMoi.thanhVien =
        "Người đại diện hiện tại đã chuyển đi. Theo Điều 4.3, hãy chỉ định Người đại diện mới hoặc kết thúc hợp đồng này!";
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
        MaND: Number(tv.MaND),
        VaiTro: tv.VaiTro,
        TamTru: tv.TamTru,
        NgayVao: tv.NgayVao,
        NgayDi: tv.NgayDi ? tv.NgayDi : null,
      }));

    const danhSachDichVuGuiLen: DichVuChonItem[] = Object.entries(dichVuChonMap)
      .filter(([, qty]) => qty > 0)
      .map(([maDVStr, qty]) => {
        const id = Number(maDVStr);
        return {
          MaDV: id,
          MaPDV: id,
          SoLuong: qty,
        };
      });

    const payload: Record<string, any> = {
      MaPhong: Number(maPhong),
      MaHDTCu: maHDTCu ? Number(maHDTCu) : null,
      NgayKy: ngayKy,
      NgayBD: ngayBD,
      NgayKT: ngayKT,
      TienCoc: chuyenChuoiThanhSo(tienCocHienThi),
      TrangThai: mode === "create" ? "ConHieuLuc" : trangThaiHD,
      KieuHopDong: "DaiDienChung",
      DanhSachThanhVien: dsHopLe,
      DanhSachMaPDV: danhSachDichVuGuiLen,
      DanhSachDichVu: danhSachDichVuGuiLen,
    };

    if (mode === "create") {
      payload.ChiSoDienBanGiao = Number(chiSoDienBanGiao || 0);
      payload.ChiSoNuocBanGiao = Number(chiSoNuocBanGiao || 0);
    }

    await onSubmit(payload);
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

      {/* PHẦN 1: THÔNG TIN PHÒNG, TIỀN CỌC & THỜI HẠN */}
      <div className="space-y-4">
        <h2 className="text-sm font-semibold text-slate-800 border-b border-slate-100 pb-2.5">
          1. Thông tin phòng, bàn giao & Thời hạn hợp đồng
        </h2>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {/* Chọn phòng trọ */}
          <div>
            <FormField label="Chọn phòng trọ" required error={loiForm.maPhong}>
              <select
                value={maPhong}
                onChange={(e) => xuLyChonPhong(Number(e.target.value))}
                className={`w-full px-3.5 py-2.5 border rounded-xl text-sm font-normal text-slate-900 bg-white focus:outline-none transition ${inputErrorClass(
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
                      {dinhDangTienVN(p.Gia)}đ - {p.TrangThai})
                    </option>
                  );
                })}
              </select>
            </FormField>

            {phongDangChon && (
              <small className="mt-1.5 block text-xs text-teal-700">
                Giá thuê:{" "}
                <span className="font-semibold">
                  {dinhDangTienVN(phongDangChon.Gia)}đ/tháng
                </span>
                {phongDangChon.SoNguoiToiDa
                  ? ` • Tối đa ${phongDangChon.SoNguoiToiDa} người`
                  : ""}
              </small>
            )}
          </div>

          {/* Hợp đồng kỳ trước (Lọc đúng theo cùng phòng) */}
          <div>
            <FormField label="Hợp đồng kỳ trước (Nếu gia hạn)">
              <select
                value={maHDTCu}
                disabled={!maPhong}
                onChange={(e) =>
                  setMaHDTCu(e.target.value ? Number(e.target.value) : "")
                }
                className="w-full px-3.5 py-2.5 border border-slate-300 bg-white rounded-xl text-sm font-normal text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#00FFCC] disabled:bg-slate-100 disabled:text-slate-400"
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
                Khi nối tiếp cùng phòng, hệ thống sẽ tự kế thừa tạm trú còn hạn (nếu giữ nguyên người đại diện) và không yêu cầu hủy tạm trú ở HĐ cũ.
              </small>
            )}
          </div>

          {/* Tiền đặt cọc */}
          <div>
            <FormField
              label="Tiền đặt cọc (VNĐ)"
              required
              error={loiForm.tienCoc}
            >
              <div className="relative">
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder="VD: 500.000 hoặc 2.500.000"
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
                  setTienCocHienThi(
                    dinhDangSoCoDauCham(
                      chuyenChuoiThanhSo(tienCocHienThi) + 100000
                    )
                  )
                }
                className="rounded-lg bg-[#00FFCC]/20 px-2 py-0.5 font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                +100.000
              </button>
              <button
                type="button"
                onClick={() =>
                  setTienCocHienThi(
                    dinhDangSoCoDauCham(
                      chuyenChuoiThanhSo(tienCocHienThi) + 500000
                    )
                  )
                }
                className="rounded-lg bg-[#00FFCC]/20 px-2 py-0.5 font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                +500.000
              </button>
            </div>
          </div>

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
          <FormField label="Ngày bắt đầu thuê" required error={loiForm.ngayBD}>
            <input
              type="date"
              value={ngayBD}
              onChange={(e) => xuLyDoiNgayBD(e.target.value)}
              className={`w-full px-3.5 py-2.5 border rounded-xl text-sm font-normal text-slate-900 bg-white focus:outline-none transition ${inputErrorClass(
                loiForm.ngayBD
              )}`}
            />
          </FormField>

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
                  trangThaiHD === "ConHieuLuc"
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
              {trangThaiHD === "ConHieuLuc" ? (
                <>
                  <button
                    type="button"
                    onClick={() => chonNhanhNgayKT("1thang")}
                    className="rounded-lg border border-teal-300 bg-[#00FFCC]/20 px-2.5 py-0.5 font-medium text-slate-800 hover:bg-[#00FFCC]/40 cursor-pointer"
                  >
                    1 tháng
                  </button>
                  <button
                    type="button"
                    onClick={() => chonNhanhNgayKT("6thang")}
                    className="rounded-lg border border-teal-300 bg-[#00FFCC]/20 px-2.5 py-0.5 font-medium text-slate-800 hover:bg-[#00FFCC]/40 cursor-pointer"
                  >
                    6 tháng
                  </button>
                  <button
                    type="button"
                    onClick={() => chonNhanhNgayKT("1nam")}
                    className="rounded-lg border border-teal-300 bg-[#00FFCC]/20 px-2.5 py-0.5 font-medium text-slate-800 hover:bg-[#00FFCC]/40 cursor-pointer"
                  >
                    1 năm
                  </button>
                  <button
                    type="button"
                    onClick={() => chonNhanhNgayKT("2nam")}
                    className="rounded-lg border border-teal-300 bg-[#00FFCC]/20 px-2.5 py-0.5 font-medium text-slate-800 hover:bg-[#00FFCC]/40 cursor-pointer"
                  >
                    2 năm
                  </button>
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
                <option value="ConHieuLuc">Còn hiệu lực</option>
                {mode === "edit" && (
                  <>
                    <option value="HetHan">Hết hạn (Kết thúc đúng kỳ)</option>
                    <option value="DaHuy">Đã hủy (Chấm dứt trước hạn)</option>
                  </>
                )}
              </select>
            </FormField>

            {mode === "edit" && trangThaiHD !== trangThaiGoc && (
              <small className="mt-1.5 block text-xs text-amber-700">
                Đã đổi trạng thái sang{" "}
                <span className="font-semibold">{trangThaiHD}</span>
                {trangThaiHD === "DaHuy"
                  ? ". Có thể chốt Ngày kết thúc về ngày rời phòng thực tế."
                  : trangThaiHD === "HetHan"
                    ? ". Ngày kết thúc hợp đồng được giữ nguyên theo kỳ hạn."
                    : ". Hãy đảm bảo Ngày kết thúc >= hôm nay."}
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
              <span className="font-semibold text-slate-800">
                {soThanhVienDangO}
              </span>
              {phongDangChon?.SoNguoiToiDa
                ? ` / ${phongDangChon.SoNguoiToiDa} người tối đa`
                : " người"}{" "}
              • Trạng thái tạm trú được đồng bộ tự động từ mục Quản lý Tạm trú.
            </p>
          </div>
          <button
            type="button"
            onClick={themThanhVienVaoForm}
            className="px-4 py-2 rounded-full bg-[#00FFCC] hover:bg-[#00e6b8] text-slate-900 text-xs font-semibold shadow-2xs cursor-pointer transition"
          >
            + Thêm người thuê
          </button>
        </div>

        <FormError message={loiForm.thanhVien} />

        <div className="space-y-3">
          {thanhVienChon.map((tv, idx) => {
            const daChuyenDi = laDaChuyenDiThucTe(tv.NgayDi, today);
            const duKienChuyenDi = Boolean(tv.NgayDi && tv.NgayDi > today);
            const khoaXoaViTamTru =
              mode === "edit" &&
              ["DaDangKy", "DaGiaHan"].includes(tv.TamTru);
            const ttBadge = getTamTruLabel(tv.TamTru);

            const maNDChonODongKhac = new Set(
              thanhVienChon
                .filter((_, i) => i !== idx)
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
                key={idx}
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
                    title={
                      khoaXoaViTamTru
                        ? "Thành viên đang có tạm trú — hãy nhập Ngày chuyển đi thay vì xóa dòng"
                        : "Xóa thành viên khỏi hợp đồng"
                    }
                    className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                      khoaXoaViTamTru
                        ? "bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed"
                        : "bg-red-50 hover:bg-red-100 border-red-200 text-red-700 cursor-pointer"
                    }`}
                  >
                    {khoaXoaViTamTru ? "Đã có tạm trú (Nhập ngày đi)" : "Xóa dòng"}
                  </button>
                </div>

                {/* Hàng 1: Chọn khách thuê, Vai trò, Trạng thái tạm trú (chỉ đọc) */}
                <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
                  <div className="md:col-span-6">
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Khách thuê <span className="text-red-500">*</span>
                    </label>
                    <select
                      value={tv.MaND}
                      disabled={khoaXoaViTamTru}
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
                      onChange={(e) =>
                        capNhatThanhVienForm(idx, "VaiTro", e.target.value)
                      }
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#00FFCC]"
                    >
                      <option value="DaiDien">Người đại diện</option>
                      <option value="ThanhVien">Thành viên ở ghép</option>
                    </select>
                  </div>

                  <div className="md:col-span-3">
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Tạm trú (tự động đồng bộ)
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
                      {tv.NgayDi && (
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
                      min={tv.NgayVao || ngayBD || undefined}
                      max={ngayKT || undefined}
                      value={tv.NgayDi || ""}
                      onChange={(e) =>
                        capNhatThanhVienForm(idx, "NgayDi", e.target.value)
                      }
                      className={`w-full rounded-xl border bg-white px-3 py-2 text-sm font-normal text-slate-900 focus:outline-none transition ${inputErrorClass(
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
              3. Phí dịch vụ đăng ký sử dụng hàng tháng
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Đã chọn{" "}
              <span className="font-semibold text-slate-800">
                {soDichVuDaChon}
              </span>{" "}
              dịch vụ đi kèm hợp đồng (có thể chỉnh số lượng theo xe/người)
            </p>
          </div>

          <div className="rounded-xl border border-teal-200 bg-teal-50/70 px-3.5 py-2 text-right">
            <div className="text-xs text-teal-800">Tổng phí dịch vụ / tháng</div>
            <div className="text-sm font-semibold text-teal-900">
              {dinhDangTienVN(tongPhiDichVuThang)} đ
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {danhSachPhiDichVu.map((pdv) => {
            const maDV = layMaDV(pdv);
            const tenDV = layTenDV(pdv);
            const donGia = layDonGiaDV(pdv);
            const donViTinh = layDonViTinhDV(pdv);
            const moTa = layMoTaDV(pdv);
            const soLuong = dichVuChonMap[maDV] || 0;
            const checked = soLuong > 0;
            const laDichVuTheoSoLuong = /xe|người|chiếc|cái|thẻ/i.test(
              `${donViTinh} ${tenDV}`
            );

            return (
              <div
                key={maDV}
                className={`flex flex-col justify-between gap-2.5 rounded-2xl border p-3.5 transition ${
                  checked
                    ? "border-teal-500 bg-[#00FFCC]/15 text-slate-900 shadow-2xs"
                    : "border-slate-200 bg-slate-50/70 text-slate-700 hover:bg-slate-100/70"
                }`}
              >
                <label className="flex cursor-pointer items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => batTatDichVu(maDV, e.target.checked)}
                      className="mt-0.5 h-4 w-4 accent-teal-600 cursor-pointer shrink-0"
                    />
                    <div>
                      <div className="text-sm font-medium text-slate-900">
                        {tenDV}
                      </div>
                      <div className="text-xs font-medium text-teal-700 mt-0.5">
                        {dinhDangTienVN(donGia)} đ{" "}
                        <span className="font-normal text-slate-500">
                          / {donViTinh}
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

                {checked && (
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-teal-200/70">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs text-slate-600">
                        Số lượng
                        {laDichVuTheoSoLuong
                          ? ` (${donViTinh.split("/")[0]})`
                          : ""}
                        :
                      </span>
                      <button
                        type="button"
                        onClick={() => capNhatSoLuongDichVu(maDV, soLuong - 1)}
                        disabled={soLuong <= 1}
                        className="h-6 w-6 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-800 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                      >
                        -
                      </button>
                      <input
                        type="number"
                        min={1}
                        max={20}
                        value={soLuong}
                        onChange={(e) =>
                          capNhatSoLuongDichVu(maDV, Number(e.target.value))
                        }
                        className="w-12 rounded-lg border border-slate-300 bg-white py-0.5 text-center text-xs font-normal text-slate-900 focus:outline-none focus:ring-1 focus:ring-teal-500"
                      />
                      <button
                        type="button"
                        onClick={() => capNhatSoLuongDichVu(maDV, soLuong + 1)}
                        className="h-6 w-6 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-800 hover:bg-slate-100 cursor-pointer"
                      >
                        +
                      </button>
                    </div>

                    <div className="text-xs font-semibold text-slate-900">
                      = {dinhDangTienVN(donGia * soLuong)} đ
                    </div>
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