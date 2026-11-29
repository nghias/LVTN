// client/src/components/hopDong/HopDongForm.tsx
"use client";

import React, { useState, useEffect, useMemo } from "react";
import { FormField, FormActions } from "@/components/common/FormPrimitives";
import { FormError, inputErrorClass } from "@/utils/formValidation";
import { PhiDichVuItem } from "@/types/hopDong.type";
import { dinhDangTienVN } from "@/utils/soThanhChu.util";

export type TrangThaiTamTru =
  | "ChuaDangKy"
  | "DangCho"
  | "DaDangKy"
  | "DaGiaHan"
  | "HetHan"
  | "DaHuyTamTru";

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

// Lấy chuỗi YYYY-MM-DD chuẩn theo múi giờ Việt Nam
const dinhDangNgayLocal = (date: Date = new Date()): string => {
  const nam = date.getFullYear();
  const thang = String(date.getMonth() + 1).padStart(2, "0");
  const ngay = String(date.getDate()).padStart(2, "0");
  return `${nam}-${thang}-${ngay}`;
};

// Cộng thêm số tháng chính xác từ chuỗi ngày YYYY-MM-DD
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

// Helper đọc trường linh hoạt cho bảng PhiDichVu (hỗ trợ cả cột mới MaDV/TenDV/DonGia lẫn alias cũ MaPDV/TenPDV/Gia)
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

interface HopDongFormProps {
  mode: "create" | "edit";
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
  initialData,
  danhSachPhong,
  danhSachKhachThue,
  danhSachPhiDichVu,
  danhSachHopDongCu,
  trangThaiGoc = "ConHieuLuc",
  ngayKTGoc = "",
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

  // Chỉ số điện nước bàn giao đầu kỳ (dùng khi tạo hợp đồng mới)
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

  // Map MaDV -> SoLuong (hỗ trợ cả checkbox lẫn số lượng như Giữ xe máy: 2 xe/tháng)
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

  // Đồng bộ lại state khi initialData load bất đồng bộ (trang Sửa)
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

  // Ưu tiên hiển thị hợp đồng cũ của chính phòng đang chọn lên đầu
  const danhSachHopDongCuDaLoc = useMemo(() => {
    if (!maPhong) return danhSachHopDongCu;
    const cungPhong = danhSachHopDongCu.filter(
      (hd) => Number(hd.MaPhong) === Number(maPhong)
    );
    const phongKhac = danhSachHopDongCu.filter(
      (hd) => Number(hd.MaPhong) !== Number(maPhong)
    );
    return [...cungPhong, ...phongKhac];
  }, [danhSachHopDongCu, maPhong]);

  // Tính tổng phí dịch vụ hàng tháng theo đơn giá * số lượng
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

  // Đếm số thành viên đang ở thực tế (chưa có NgayDi)
  const soThanhVienDangO = useMemo(
    () => thanhVienChon.filter((tv) => Number(tv.MaND) > 0 && !tv.NgayDi).length,
    [thanhVienChon]
  );

  // Gợi ý cập nhật NgayKT khi chuyển sang DaHuy mà NgayKT vẫn nằm ở tương lai
  const goiYCapNhatNgayKTHuySom =
    mode === "edit" &&
    trangThaiHD === "DaHuy" &&
    trangThaiHD !== trangThaiGoc &&
    Boolean(ngayKT) &&
    ngayKT > today;

  const xuLyChonPhong = (idPhong: number) => {
    setMaPhong(idPhong || "");
    const phongMoi = danhSachPhong.find((p) => Number(p.MaPhong) === idPhong);

    // Nếu đang tạo mới và chưa nhập tiền cọc, gợi ý mặc định = 1 tháng tiền phòng
    if (
      mode === "create" &&
      phongMoi?.Gia &&
      chuyenChuoiThanhSo(tienCocHienThi) === 0
    ) {
      setTienCocHienThi(dinhDangSoCoDauCham(phongMoi.Gia));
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
    const chuoiNgay = congThemThang(goc, soThangMap[loai]);
    xuLyDoiNgayKT(chuoiNgay);
  };

  const themThanhVienVaoForm = () => {
    setThanhVienChon((prev) => {
      const coDaiDienDangO = prev.some(
        (tv) => tv.VaiTro === "DaiDien" && !tv.NgayDi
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
    setThanhVienChon((prev) => {
      const conLai = prev.filter((_, idx) => idx !== index);
      if (conLai.length > 0 && !conLai.some((tv) => tv.VaiTro === "DaiDien")) {
        const idxDangO = conLai.findIndex((tv) => !tv.NgayDi);
        const targetIdx = idxDangO >= 0 ? idxDangO : 0;
        conLai[targetIdx] = { ...conLai[targetIdx], VaiTro: "DaiDien" };
      }
      return conLai;
    });
    setLoiForm((prev) => ({ ...prev, thanhVien: undefined }));
  };

  // Bật/tắt & điều chỉnh số lượng phí dịch vụ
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

    // Kiểm tra chỉ số điện nước bàn giao khi tạo mới
    if (mode === "create") {
      if (chiSoDienBanGiao.trim() === "" || Number(chiSoDienBanGiao) < 0) {
        loiMoi.chiSoDien = "Chỉ số điện bàn giao phải là số >= 0!";
      }
      if (chiSoNuocBanGiao.trim() === "" || Number(chiSoNuocBanGiao) < 0) {
        loiMoi.chiSoNuoc = "Chỉ số nước bàn giao phải là số >= 0!";
      }
    }

    // Kiểm tra danh sách thành viên
    const coDongChuaChon = thanhVienChon.some((tv) => Number(tv.MaND) <= 0);
    const dsHopLe = thanhVienChon.filter((tv) => Number(tv.MaND) > 0);
    const dsDangO = dsHopLe.filter((tv) => !tv.NgayDi);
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
    } else if (
      trangThaiHD === "ConHieuLuc" &&
      dsDangO.length === 0
    ) {
      loiMoi.thanhVien =
        'Hợp đồng đang "Còn hiệu lực" phải có ít nhất 01 thành viên chưa chuyển đi!';
    } else if (
      trangThaiHD === "ConHieuLuc" &&
      !dsDangO.some((tv) => tv.VaiTro === "DaiDien")
    ) {
      loiMoi.thanhVien =
        "Người đại diện hiện tại đã ghi nhận ngày chuyển đi. Theo Điều 4.3, hãy chỉ định Người đại diện mới hoặc kết thúc hợp đồng này để ký hợp đồng mới!";
    } else if (
      phongDangChon?.SoNguoiToiDa &&
      dsDangO.length > Number(phongDangChon.SoNguoiToiDa)
    ) {
      loiMoi.thanhVien = `Phòng ${phongDangChon.TenPhong} chỉ cho phép tối đa ${phongDangChon.SoNguoiToiDa} người đang lưu trú (hiện có ${dsDangO.length} người chưa chuyển đi)!`;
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
      // Giữ tên trường DanhSachMaPDV đúng chuẩn API hiện tại, gửi kèm SoLuong khớp chitietphidichvu
      DanhSachMaPDV: danhSachDichVuGuiLen,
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
      className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-8 shadow-xs space-y-6"
    >
      {loiForm.chung && (
        <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200">
          <FormError message={loiForm.chung} />
        </div>
      )}

      {/* PHẦN 1: THÔNG TIN PHÒNG, TIỀN CỌC & THỜI HẠN */}
      <div className="space-y-4">
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800 border-b border-slate-100 pb-2.5">
          1. Thông tin phòng, bàn giao & Thời hạn hợp đồng
        </h2>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {/* Chọn phòng trọ */}
          <div>
            <FormField label="Chọn phòng trọ" required error={loiForm.maPhong}>
              <select
                value={maPhong}
                onChange={(e) => xuLyChonPhong(Number(e.target.value))}
                className={`w-full px-3.5 py-2.5 border rounded-xl text-sm font-semibold text-slate-900 focus:outline-none transition ${inputErrorClass(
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
              <small className="mt-1.5 block text-[11px] font-semibold text-teal-700">
                Giá thuê:{" "}
                <strong>{dinhDangTienVN(phongDangChon.Gia)}đ/tháng</strong>
                {phongDangChon.SoNguoiToiDa
                  ? ` • Tối đa ${phongDangChon.SoNguoiToiDa} người`
                  : ""}
              </small>
            )}
          </div>

          {/* Hợp đồng kỳ trước */}
          <FormField label="Hợp đồng kỳ trước (Nếu gia hạn / đổi đại diện)">
            <select
              value={maHDTCu}
              onChange={(e) =>
                setMaHDTCu(e.target.value ? Number(e.target.value) : "")
              }
              className="w-full px-3.5 py-2.5 border border-slate-300 bg-white rounded-xl text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#00FFCC]"
            >
              <option value="">-- Không có --</option>
              {danhSachHopDongCuDaLoc.map((hdc) => (
                <option key={hdc.MaHDT} value={hdc.MaHDT}>
                  HĐ #{hdc.MaHDT} - {hdc.TenPhong}
                  {Number(hdc.MaPhong) === Number(maPhong)
                    ? " (Cùng phòng)"
                    : ""}
                </option>
              ))}
            </select>
          </FormField>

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
                  className={`w-full pl-3.5 pr-14 py-2.5 border rounded-xl text-sm font-bold text-teal-700 focus:outline-none transition ${inputErrorClass(
                    loiForm.tienCoc
                  )}`}
                />
                <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 rounded bg-teal-50 px-1.5 py-0.5 text-[11px] font-bold text-teal-700 border border-teal-200">
                  VNĐ
                </span>
              </div>
            </FormField>

            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px]">
              {phongDangChon?.Gia ? (
                <button
                  type="button"
                  onClick={() => {
                    setTienCocHienThi(dinhDangSoCoDauCham(phongDangChon.Gia));
                    setLoiForm((prev) => ({ ...prev, tienCoc: undefined }));
                  }}
                  className="rounded-lg border border-teal-300 bg-[#00FFCC]/25 px-2 py-0.5 font-bold text-slate-900 hover:bg-[#00FFCC]/45 cursor-pointer"
                >
                  = 1 tháng phòng
                </button>
              ) : null}
              <button
                type="button"
                onClick={() =>
                  setTienCocHienThi(
                    dinhDangSoCoDauCham(
                      chuyenChuoiThanhSo(tienCocHienThi) + 100000
                    )
                  )
                }
                className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-0.5 font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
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
                className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-0.5 font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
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
              className={`w-full px-3.5 py-2.5 border rounded-xl text-sm font-semibold text-slate-900 focus:outline-none transition ${inputErrorClass(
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
              className={`w-full px-3.5 py-2.5 border rounded-xl text-sm font-semibold text-slate-900 focus:outline-none transition ${inputErrorClass(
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
                className={`w-full px-3.5 py-2.5 border rounded-xl text-sm font-semibold text-slate-900 focus:outline-none transition ${inputErrorClass(
                  loiForm.ngayKT
                )}`}
              />
            </FormField>

            <div className="mt-1.5 flex flex-wrap gap-1.5 text-[11px]">
              {trangThaiHD === "ConHieuLuc" ? (
                <>
                  <button
                    type="button"
                    onClick={() => chonNhanhNgayKT("1thang")}
                    className="rounded-lg border border-teal-300 bg-[#00FFCC]/20 px-2.5 py-0.5 font-bold text-slate-900 hover:bg-[#00FFCC]/40 cursor-pointer"
                  >
                    1 tháng
                  </button>
                  <button
                    type="button"
                    onClick={() => chonNhanhNgayKT("6thang")}
                    className="rounded-lg border border-teal-300 bg-[#00FFCC]/20 px-2.5 py-0.5 font-bold text-slate-900 hover:bg-[#00FFCC]/40 cursor-pointer"
                  >
                    6 tháng
                  </button>
                  <button
                    type="button"
                    onClick={() => chonNhanhNgayKT("1nam")}
                    className="rounded-lg border border-teal-300 bg-[#00FFCC]/20 px-2.5 py-0.5 font-bold text-slate-900 hover:bg-[#00FFCC]/40 cursor-pointer"
                  >
                    1 năm
                  </button>
                  <button
                    type="button"
                    onClick={() => chonNhanhNgayKT("2nam")}
                    className="rounded-lg border border-teal-300 bg-[#00FFCC]/20 px-2.5 py-0.5 font-bold text-slate-900 hover:bg-[#00FFCC]/40 cursor-pointer"
                  >
                    2 năm
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => xuLyDoiNgayKT(today)}
                  className="rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-0.5 font-bold text-amber-800 hover:bg-amber-100 cursor-pointer"
                >
                  Chốt về hôm nay ({hienThiNgayVN(today)})
                </button>
              )}
            </div>
          </div>

          {/* Chỉ số điện & nước bàn giao đầu kỳ (hiển thị khi tạo mới) */}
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
                    className={`w-full pl-3.5 pr-14 py-2.5 border rounded-xl text-sm font-bold text-amber-800 bg-amber-50/40 focus:outline-none transition ${inputErrorClass(
                      loiForm.chiSoDien
                    )}`}
                  />
                  <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-bold text-amber-900">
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
                    className={`w-full pl-3.5 pr-14 py-2.5 border rounded-xl text-sm font-bold text-sky-800 bg-sky-50/40 focus:outline-none transition ${inputErrorClass(
                      loiForm.chiSoNuoc
                    )}`}
                  />
                  <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 rounded bg-sky-100 px-1.5 py-0.5 text-[11px] font-bold text-sky-900">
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
                className={`w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#00FFCC] ${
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
              <small className="mt-1.5 block text-xs font-semibold text-amber-700">
                • Đã đổi trạng thái sang <strong>{trangThaiHD}</strong>
                {trangThaiHD === "DaHuy"
                  ? ". Có thể chốt Ngày kết thúc về ngày rời phòng thực tế (không bị giới hạn 1 tháng)."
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
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800">
              2. Danh sách người thuê lưu trú trong phòng{" "}
              <span className="text-red-500">*</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Đang lưu trú thực tế:{" "}
              <strong className="text-slate-900">{soThanhVienDangO}</strong>
              {phongDangChon?.SoNguoiToiDa
                ? ` / ${phongDangChon.SoNguoiToiDa} người tối đa`
                : " người"}{" "}
              • Nếu thành viên ở ghép dọn đi, hãy nhập{" "}
              <strong>Ngày chuyển đi</strong> để giữ lịch sử tạm trú trên PDF.
            </p>
          </div>
          <button
            type="button"
            onClick={themThanhVienVaoForm}
            className="px-4 py-2 rounded-full bg-[#00FFCC] hover:bg-[#00e6b8] text-slate-900 text-xs font-bold shadow-2xs cursor-pointer transition"
          >
            + Thêm người thuê
          </button>
        </div>

        <FormError message={loiForm.thanhVien} />

        <div className="space-y-2.5">
          {thanhVienChon.map((tv, idx) => {
            const daChuyenDi = Boolean(tv.NgayDi);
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
                className={`rounded-2xl border p-3.5 space-y-2.5 transition ${
                  daChuyenDi
                    ? "border-slate-200 bg-slate-100/70 opacity-85"
                    : "border-slate-200 bg-slate-50/70"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-bold text-slate-700">
                      Thành viên #{idx + 1}
                    </span>
                    {tv.VaiTro === "DaiDien" && (
                      <span className="rounded-full bg-slate-900 px-2 py-0.5 text-[10px] font-bold text-white">
                        Đại diện HĐ
                      </span>
                    )}
                    {daChuyenDi && (
                      <span className="rounded-full bg-amber-100 border border-amber-200 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                        Đã chuyển đi ({hienThiNgayVN(tv.NgayDi)})
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => xoaThanhVienKhoiForm(idx)}
                    className="rounded-lg bg-red-100 hover:bg-red-200 px-2.5 py-1 text-[11px] font-bold text-red-700 cursor-pointer transition"
                  >
                    Xóa dòng
                  </button>
                </div>

                <div className="grid grid-cols-1 items-start gap-2.5 md:grid-cols-12">
                  {/* Chọn Khách thuê */}
                  <div className="md:col-span-4">
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      Khách thuê *
                    </label>
                    <select
                      value={tv.MaND}
                      onChange={(e) =>
                        capNhatThanhVienForm(idx, "MaND", Number(e.target.value))
                      }
                      className={`w-full rounded-xl border px-3 py-2 text-xs font-bold text-slate-900 bg-white focus:outline-none transition ${inputErrorClass(
                        missingMember
                      )}`}
                    >
                      <option value={0}>-- Chọn khách thuê --</option>
                      {danhSachKhachThue.map((kt) => (
                        <option key={kt.MaND} value={kt.MaND}>
                          {kt.HoTen} - SĐT: {kt.SDT} - CCCD: {kt.CCCD || "---"}
                        </option>
                      ))}
                    </select>
                    <FormError message={missingMember} />
                  </div>

                  {/* Vai trò */}
                  <div className="md:col-span-2">
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      Vai trò
                    </label>
                    <select
                      value={tv.VaiTro}
                      onChange={(e) =>
                        capNhatThanhVienForm(idx, "VaiTro", e.target.value)
                      }
                      className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#00FFCC]"
                    >
                      <option value="DaiDien">Người đại diện</option>
                      <option value="ThanhVien">Thành viên ở ghép</option>
                    </select>
                  </div>

                  {/* Tạm trú (đầy đủ 6 trạng thái theo CSDL) */}
                  <div className="md:col-span-2">
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      Khai báo tạm trú
                    </label>
                    <select
                      value={tv.TamTru}
                      onChange={(e) =>
                        capNhatThanhVienForm(idx, "TamTru", e.target.value)
                      }
                      className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#00FFCC]"
                    >
                      <option value="ChuaDangKy">Chưa đăng ký</option>
                      <option value="DangCho">Đang chờ duyệt</option>
                      <option value="DaDangKy">Đã đăng ký</option>
                      <option value="DaGiaHan">Đã gia hạn</option>
                      <option value="HetHan">Hết hạn tạm trú</option>
                      <option value="DaHuyTamTru">Đã xóa tạm trú</option>
                    </select>
                  </div>

                  {/* Ngày vào ở */}
                  <div className="md:col-span-2">
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      Ngày vào ở *
                    </label>
                    <input
                      type="date"
                      min={ngayBD || undefined}
                      max={ngayKT || undefined}
                      value={tv.NgayVao}
                      onChange={(e) =>
                        capNhatThanhVienForm(idx, "NgayVao", e.target.value)
                      }
                      className={`w-full rounded-xl border bg-white px-2.5 py-2 text-xs font-bold text-slate-900 focus:outline-none transition ${inputErrorClass(
                        invalidNgayVao
                      )}`}
                    />
                    <FormError message={invalidNgayVao} />
                  </div>

                  {/* Ngày chuyển đi */}
                  <div className="md:col-span-2">
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      Ngày chuyển đi
                    </label>
                    <input
                      type="date"
                      min={tv.NgayVao || ngayBD || undefined}
                      max={ngayKT || undefined}
                      value={tv.NgayDi || ""}
                      onChange={(e) =>
                        capNhatThanhVienForm(idx, "NgayDi", e.target.value)
                      }
                      className={`w-full rounded-xl border bg-white px-2.5 py-2 text-xs font-bold text-slate-900 focus:outline-none transition ${inputErrorClass(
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

      {/* PHẦN 3: PHÍ DỊCH VỤ ĐĂNG KÝ SỬ DỤNG HÀNG THÁNG (KHỚP BẢNG PhiDichVu) */}
      <div className="pt-4 border-t border-slate-200 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800">
              3. Phí dịch vụ đăng ký sử dụng hàng tháng
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Đã chọn{" "}
              <strong className="text-slate-900">{soDichVuDaChon}</strong> dịch
              vụ đi kèm hợp đồng (điều chỉnh số lượng cho các dịch vụ tính theo
              xe/người)
            </p>
          </div>

          <div className="rounded-xl border border-teal-200 bg-teal-50/70 px-3.5 py-2 text-right">
            <div className="text-[11px] font-semibold text-teal-800">
              Tổng phí dịch vụ / tháng
            </div>
            <div className="text-sm font-extrabold text-teal-900">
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
                    ? "border-teal-500 bg-[#00FFCC]/20 text-slate-900 shadow-2xs"
                    : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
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
                      <div className="text-xs font-bold text-slate-900">
                        {tenDV}
                      </div>
                      <div className="text-xs font-bold text-teal-700 mt-0.5">
                        {dinhDangTienVN(donGia)} đ{" "}
                        <span className="font-semibold text-slate-500">
                          / {donViTinh}
                        </span>
                      </div>
                      {moTa && (
                        <div className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                          {moTa}
                        </div>
                      )}
                    </div>
                  </div>
                  {checked && (
                    <span className="rounded-full bg-teal-600 px-2 py-0.5 text-[10px] font-bold text-white shrink-0">
                      ✓ Đã chọn
                    </span>
                  )}
                </label>

                {checked && (
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-teal-200/70">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-semibold text-slate-600">
                        Số lượng{laDichVuTheoSoLuong ? ` (${donViTinh.split("/")[0]})` : ""}:
                      </span>
                      <button
                        type="button"
                        onClick={() => capNhatSoLuongDichVu(maDV, soLuong - 1)}
                        disabled={soLuong <= 1}
                        className="h-6 w-6 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-800 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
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
                        className="w-12 rounded-lg border border-slate-300 bg-white py-0.5 text-center text-xs font-bold text-slate-900 focus:outline-none focus:ring-1 focus:ring-teal-500"
                      />
                      <button
                        type="button"
                        onClick={() => capNhatSoLuongDichVu(maDV, soLuong + 1)}
                        className="h-6 w-6 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-800 hover:bg-slate-100 cursor-pointer"
                      >
                        +
                      </button>
                    </div>

                    <div className="text-xs font-extrabold text-slate-900">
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