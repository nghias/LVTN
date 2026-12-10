// client/src/app/chuTro/hopDong/nghiepVu/[maHDT]/page.tsx
"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  useParams,
  usePathname,
  useRouter,
  useSearchParams,
} from "next/navigation";
import FormPageLayout from "@/components/common/FormPageLayout";
import BackButton from "@/components/common/BackButton";
import { useAlertModal } from "@/components/common/AlertModalProvider";
import { HopDongApiError, hopDongService } from "@/services/hopDong.service";
import {
  ChiTietHopDongFull,
  DuLieuTaoMoiHopDong,
  ThanhVienHopDong,
  TrangThaiHopDong,
  TrangThaiTamTru,
} from "@/types/hopDong.type";
import { dinhDangNgayVN, dinhDangTienVN } from "@/utils/soThanhChu.util";

export type TabNghiepVuHopDong =
  | "THANH_VIEN"
  | "THANH_LY"
  | "GIA_HAN"
  | "DOI_DAI_DIEN"
  | "CHUYEN_PHONG";

const VALID_TABS: TabNghiepVuHopDong[] = [
  "THANH_VIEN",
  "THANH_LY",
  "GIA_HAN",
  "DOI_DAI_DIEN",
  "CHUYEN_PHONG",
];

const CLOSED_STATUSES: TrangThaiHopDong[] = [
  "DaThanhLy",
  "DaChuyenPhong",
  "DaHuy",
];

const TRANG_THAI_LABELS: Record<TrangThaiHopDong, { text: string; cls: string }> = {
  ChoHieuLuc: { text: "Chờ hiệu lực", cls: "bg-sky-100 text-sky-800" },
  ConHieuLuc: { text: "Còn hiệu lực", cls: "bg-[#00FFCC]/40 text-slate-900" },
  HetHan: { text: "Hết hạn", cls: "bg-amber-100 text-amber-800" },
  DaThanhLy: { text: "Đã thanh lý", cls: "bg-slate-200 text-slate-700" },
  DaChuyenPhong: { text: "Đã chuyển phòng", cls: "bg-indigo-100 text-indigo-800" },
  DaHuy: { text: "Đã hủy", cls: "bg-rose-100 text-rose-700" },
};

const TAM_TRU_LABELS: Record<TrangThaiTamTru, string> = {
  ChuaDangKy: "Chưa đăng ký",
  DangCho: "Đang chờ duyệt",
  DaDangKy: "Đã đăng ký",
  DaGiaHan: "Đã gia hạn",
  CanCapNhat: "Cần cập nhật CT01",
  HetHan: "Hết hạn",
  CanXoaTamTru: "Cần xóa tạm trú",
  DaChuyenTiep: "Đã chuyển tiếp",
  DaHuyTamTru: "Đã hủy tạm trú",
  DaKetThuc: "Đã kết thúc",
};

const getTodayYMD = () => {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
};

const addDaysYMD = (ymd: string, days: number) => {
  const [y, m, d] = ymd.slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return getTodayYMD();
  const dt = new Date(y, m - 1, d + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(
    2,
    "0"
  )}-${String(dt.getDate()).padStart(2, "0")}`;
};

const addMonthsYMD = (ymd: string, months: number) => {
  const [y, m, d] = ymd.slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return "";
  const dt = new Date(y, m - 1 + months, 1);
  const maxDay = new Date(dt.getFullYear(), dt.getMonth() + 1, 0).getDate();
  dt.setDate(Math.min(d, maxDay));
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(
    2,
    "0"
  )}-${String(dt.getDate()).padStart(2, "0")}`;
};

const parseMoney = (val: string) => {
  const clean = val.replace(/\D/g, "");
  return clean ? Number(clean) : 0;
};

const formatMoneyInput = (val: string | number) => {
  const clean = String(val).replace(/\D/g, "");
  if (!clean) return "";
  return clean.replace(/^0+(?=\d)/, "").replace(/\B(?=(\d{3})+(?!\d))/g, ".");
};

const parseTabParam = (raw: string | null): TabNghiepVuHopDong => {
  if (raw && VALID_TABS.includes(raw as TabNghiepVuHopDong)) {
    return raw as TabNghiepVuHopDong;
  }
  return "THANH_VIEN";
};

function NoiDungNghiepVuHopDong() {
  const params = useParams();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { showSuccess, showError, showConfirm } = useAlertModal();

  const maHDT = Number(params?.maHDT || 0);
  const listHref = pathname?.startsWith("/quanLy/")
    ? "/quanLy/hopDong"
    : "/chuTro/hopDong";
  const tabFromUrl = parseTabParam(
    searchParams.get("tab") || searchParams.get("action")
  );
  const today = useMemo(() => getTodayYMD(), []);

  const navigateBack = useCallback(() => {
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
    } else {
      router.push(listHref);
    }
  }, [router, listHref]);

  const [activeTab, setActiveTab] = useState<TabNghiepVuHopDong>(tabFromUrl);
  const [loading, setLoading] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [chiTiet, setChiTiet] = useState<ChiTietHopDongFull | null>(null);
  const [danhMuc, setDanhMuc] = useState<DuLieuTaoMoiHopDong | null>(null);

  // Tab 1: Thành viên ở ghép
  const [maNDThem, setMaNDThem] = useState<number>(0);
  const [ngayVaoThem, setNgayVaoThem] = useState<string>(today);
  const [ngayRoiPhongMap, setNgayRoiPhongMap] = useState<
    Record<number, string>
  >({});

  // Tab 2: Thanh lý & Quyết toán cọc
  const [tlNgayKetThuc, setTlNgayKetThuc] = useState<string>(today);
  const [tlHoanCoc, setTlHoanCoc] = useState<string>("0");
  const [tlKhauTruCoc, setTlKhauTruCoc] = useState<string>("0");
  const [tlLyDo, setTlLyDo] = useState<string>("Thanh lý hợp đồng trả phòng");
  const [tlDienCuoi, setTlDienCuoi] = useState<string>("");
  const [tlNuocCuoi, setTlNuocCuoi] = useState<string>("");

  // Tab 3: Gia hạn
  const [ghNgayBD, setGhNgayBD] = useState<string>(today);
  const [ghNgayKT, setGhNgayKT] = useState<string>(addMonthsYMD(today, 12));
  const [ghGiaPhong, setGhGiaPhong] = useState<string>("0");
  const [ghTienCoc, setGhTienCoc] = useState<string>("0");
  const [ghCocChuyenTiep, setGhCocChuyenTiep] = useState<string>("0");
  const [ghHoanCoc, setGhHoanCoc] = useState<string>("0");
  const [ghKhauTruCoc, setGhKhauTruCoc] = useState<string>("0");

  // Tab 4: Đổi đại diện
  const [ddMaNDMoi, setDdMaNDMoi] = useState<number>(0);
  const [ddDaiDienCuRoiDi, setDdDaiDienCuRoiDi] = useState<boolean>(true);
  const [ddNgayChuyenDoi, setDdNgayChuyenDoi] = useState<string>(today);
  const [ddNgayKT, setDdNgayKT] = useState<string>("");
  const [ddTienCoc, setDdTienCoc] = useState<string>("0");
  const [ddCocChuyenTiep, setDdCocChuyenTiep] = useState<string>("0");
  const [ddHoanCoc, setDdHoanCoc] = useState<string>("0");
  const [ddKhauTruCoc, setDdKhauTruCoc] = useState<string>("0");
  const [ddLyDo, setDdLyDo] = useState<string>("");

  // Tab 5: Chuyển phòng
  const [cpMaPhongMoi, setCpMaPhongMoi] = useState<number>(0);
  const [cpNgayChuyen, setCpNgayChuyen] = useState<string>(today);
  const [cpNgayKT, setCpNgayKT] = useState<string>("");
  const [cpGiaPhong, setCpGiaPhong] = useState<string>("0");
  const [cpTienCoc, setCpTienCoc] = useState<string>("0");
  const [cpCocChuyenTiep, setCpCocChuyenTiep] = useState<string>("0");
  const [cpHoanCoc, setCpHoanCoc] = useState<string>("0");
  const [cpKhauTruCoc, setCpKhauTruCoc] = useState<string>("0");
  const [cpDienCuoiCu, setCpDienCuoiCu] = useState<string>("");
  const [cpNuocCuoiCu, setCpNuocCuoiCu] = useState<string>("");
  const [cpDienBanGiaoMoi, setCpDienBanGiaoMoi] = useState<string>("");
  const [cpNuocBanGiaoMoi, setCpNuocBanGiaoMoi] = useState<string>("");
  const [cpLyDo, setCpLyDo] = useState<string>("Khách đề nghị chuyển phòng");

  const initFormFromDetail = useCallback(
    (ct: ChiTietHopDongFull) => {
      const cocCu = Math.round(Number(ct.TienCoc || 0));
      const giaCu = Math.round(
        Number(ct.GiaPhongThoaThuan ?? ct.GiaPhong ?? 0)
      );
      const congNo = Math.round(Number(ct.TongCongNo || 0));
      const ngayBD = String(ct.NgayBD || "").slice(0, 10);
      const ngayKT = String(ct.NgayKT || "").slice(0, 10);

      setMaNDThem(0);
      setNgayVaoThem(today >= ngayBD ? today : ngayBD);

      const khauTruGoiY = Math.min(cocCu, congNo);
      const hoanGoiY = Math.max(0, cocCu - khauTruGoiY);
      setTlNgayKetThuc(today >= ngayBD ? today : ngayBD);
      setTlKhauTruCoc(formatMoneyInput(khauTruGoiY));
      setTlHoanCoc(formatMoneyInput(hoanGoiY));
      setTlLyDo("Thanh lý hợp đồng trả phòng");
      setTlDienCuoi("");
      setTlNuocCuoi("");

      const ngayBDGH =
        ngayKT && ngayKT >= today ? addDaysYMD(ngayKT, 1) : today;
      setGhNgayBD(ngayBDGH);
      setGhNgayKT(addMonthsYMD(ngayBDGH, 12));
      setGhGiaPhong(formatMoneyInput(giaCu));
      setGhTienCoc(formatMoneyInput(cocCu));
      setGhCocChuyenTiep(formatMoneyInput(cocCu));
      setGhHoanCoc("0");
      setGhKhauTruCoc("0");

      const activeRoommates = (ct.DanhSachThanhVien || []).filter(
        (tv) => !tv.NgayDi && tv.VaiTro !== "DaiDien"
      );
      setDdMaNDMoi(activeRoommates[0]?.MaND || 0);
      setDdDaiDienCuRoiDi(true);
      setDdNgayChuyenDoi(today);
      setDdNgayKT(
        ngayKT && ngayKT > today ? ngayKT : addMonthsYMD(today, 6)
      );
      setDdTienCoc(formatMoneyInput(cocCu));
      setDdCocChuyenTiep(formatMoneyInput(cocCu));
      setDdHoanCoc("0");
      setDdKhauTruCoc("0");
      setDdLyDo("");

      setCpMaPhongMoi(0);
      setCpNgayChuyen(today);
      setCpNgayKT(
        ngayKT && ngayKT > today ? ngayKT : addMonthsYMD(today, 6)
      );
      setCpGiaPhong(formatMoneyInput(giaCu));
      setCpTienCoc(formatMoneyInput(cocCu));
      setCpCocChuyenTiep(formatMoneyInput(cocCu));
      setCpHoanCoc("0");
      setCpKhauTruCoc("0");
      setCpDienCuoiCu("");
      setCpNuocCuoiCu("");
      setCpDienBanGiaoMoi("");
      setCpNuocBanGiaoMoi("");
      setCpLyDo("Khách đề nghị chuyển phòng");
    },
    [today]
  );

  const loadData = useCallback(async () => {
    if (!Number.isInteger(maHDT) || maHDT <= 0) {
      showError("Mã hợp đồng không hợp lệ.");
      navigateBack();
      return;
    }

    setLoading(true);
    try {
      const [ct, dm] = await Promise.all([
        hopDongService.xemChiTiet(maHDT),
        hopDongService.layDuLieuTaoMoi(),
      ]);
      setChiTiet(ct);
      setDanhMuc(dm);
      initFormFromDetail(ct);
    } catch (error: unknown) {
      showError(
        error instanceof Error
          ? error.message
          : "Không thể tải thông tin hợp đồng."
      );
      navigateBack();
    } finally {
      setLoading(false);
    }
  }, [maHDT, initFormFromDetail, showError, navigateBack]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const laHopDongConHieuLuc = chiTiet?.TrangThai === "ConHieuLuc";
  const laHopDongChoHieuLuc = chiTiet?.TrangThai === "ChoHieuLuc";
  const laHopDongCoTheGiaHan =
    chiTiet?.TrangThai === "ConHieuLuc" || chiTiet?.TrangThai === "HetHan";
  const laHopDongDaDong = chiTiet
    ? CLOSED_STATUSES.includes(chiTiet.TrangThai)
    : false;

  const thanhVienDangO = useMemo<ThanhVienHopDong[]>(
    () =>
      (chiTiet?.DanhSachThanhVien || []).filter(
        (tv) => !tv.NgayDi || tv.NgayDi > today
      ),
    [chiTiet, today]
  );

  const thanhVienOGhepDangO = useMemo(
    () => thanhVienDangO.filter((tv) => tv.VaiTro !== "DaiDien"),
    [thanhVienDangO]
  );

  const khachThueCoTheThem = useMemo(() => {
    const activeIds = new Set(thanhVienDangO.map((tv) => Number(tv.MaND)));
    return (danhMuc?.danhSachKhachThue || []).filter(
      (k) => !activeIds.has(Number(k.MaND))
    );
  }, [danhMuc, thanhVienDangO]);

  const phongDichCoTheChuyen = useMemo(() => {
    if (!chiTiet || !danhMuc) return [];
    return (danhMuc.danhSachPhong || []).filter(
      (p) =>
        Number(p.MaPhong) !== Number(chiTiet.MaPhong) &&
        p.TrangThai !== "BaoTri" &&
        p.TrangThai !== "DangThue"
    );
  }, [chiTiet, danhMuc]);

  const phongDichDangChon = useMemo(
    () =>
      phongDichCoTheChuyen.find(
        (p) => Number(p.MaPhong) === Number(cpMaPhongMoi)
      ) || null,
    [phongDichCoTheChuyen, cpMaPhongMoi]
  );

  const sucChuaToiDa = Math.max(1, Number(chiTiet?.SoNguoiToiDa || 1));
  const daDayPhong = thanhVienDangO.length >= sucChuaToiDa;

  const tabs = useMemo<
    Array<{
      key: TabNghiepVuHopDong;
      label: string;
      disabled: boolean;
    }>
  >(
    () => [
      {
        key: "THANH_VIEN",
        label: `Thành viên (${thanhVienDangO.length}/${sucChuaToiDa})`,
        disabled: !(laHopDongConHieuLuc || laHopDongChoHieuLuc),
      },
      {
        key: "THANH_LY",
        label: "Thanh lý & Cọc",
        disabled: !(
          laHopDongConHieuLuc ||
          laHopDongChoHieuLuc ||
          chiTiet?.TrangThai === "HetHan"
        ),
      },
      {
        key: "GIA_HAN",
        label: "Gia hạn",
        disabled: !laHopDongCoTheGiaHan || Boolean(chiTiet?.HopDongKeTiep),
      },
      {
        key: "DOI_DAI_DIEN",
        label: "Đổi đại diện",
        disabled: !laHopDongConHieuLuc,
      },
      {
        key: "CHUYEN_PHONG",
        label: "Chuyển phòng",
        disabled: !laHopDongConHieuLuc,
      },
    ],
    [
      thanhVienDangO.length,
      sucChuaToiDa,
      laHopDongConHieuLuc,
      laHopDongChoHieuLuc,
      laHopDongCoTheGiaHan,
      chiTiet?.TrangThai,
      chiTiet?.HopDongKeTiep,
    ]
  );

  // Tự chuyển sang tab khả dụng đầu tiên nếu tab từ URL bị vô hiệu theo trạng thái HĐ
  useEffect(() => {
    if (!chiTiet || laHopDongDaDong) return;
    const current = tabs.find((t) => t.key === activeTab);
    if (!current || current.disabled) {
      const firstEnabled = tabs.find((t) => !t.disabled);
      if (firstEnabled) setActiveTab(firstEnabled.key);
    }
  }, [chiTiet, laHopDongDaDong, tabs, activeTab]);

  const handleChonTab = (tabKey: TabNghiepVuHopDong) => {
    setActiveTab(tabKey);
    router.replace(`${pathname}?tab=${tabKey}`, { scroll: false });
  };

  const handleThemThanhVien = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chiTiet) return;
    if (!maNDThem) {
      showError("Vui lòng chọn khách thuê cần thêm vào phòng.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await hopDongService.themThanhVien(chiTiet.MaHDT, {
        MaND: maNDThem,
        NgayVao: ngayVaoThem || today,
      });
      showSuccess(res.thongBao || "Đã thêm thành viên ở ghép thành công!");
      await loadData();
    } catch (error: unknown) {
      showError(
        error instanceof Error
          ? error.message
          : "Không thể thêm thành viên ở ghép."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleRoiPhong = (tv: ThanhVienHopDong) => {
    if (!chiTiet) return;
    const ngayDi = ngayRoiPhongMap[tv.MaCTHDT] || today;
    showConfirm(
      `Xác nhận thành viên "${tv.HoTen}" rời phòng ngày ${dinhDangNgayVN(
        ngayDi
      )}? Hệ thống sẽ giữ nguyên hợp đồng gốc, thu hồi thẻ RFID (nếu không còn ở phòng khác tại cơ sở), đồng bộ dịch vụ theo người và bật nhắc xóa tạm trú nếu còn hạn.`,
      "Xác nhận thành viên rời phòng",
      async () => {
        setSubmitting(true);
        try {
          const res = await hopDongService.roiPhongThanhVien(
            chiTiet.MaHDT,
            tv.MaCTHDT,
            { NgayDi: ngayDi, ThuHoiThe: true }
          );
          showSuccess(res.thongBao || "Đã ghi nhận thành viên rời phòng!");
          await loadData();
        } catch (error: unknown) {
          showError(
            error instanceof Error
              ? error.message
              : "Không thể ghi nhận rời phòng."
          );
        } finally {
          setSubmitting(false);
        }
      },
      "Xác nhận rời phòng",
      "Hủy"
    );
  };

  const submitThanhLy = async (boQuaCanhBaoCongNo = false) => {
    if (!chiTiet) return;
    const hoan = parseMoney(tlHoanCoc);
    const khauTru = parseMoney(tlKhauTruCoc);
    if (hoan + khauTru > Number(chiTiet.TienCoc || 0)) {
      showError(
        `Tổng hoàn cọc + khấu trừ (${dinhDangTienVN(
          hoan + khauTru
        )}đ) vượt quá tiền cọc hợp đồng (${dinhDangTienVN(chiTiet.TienCoc)}đ)!`
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await hopDongService.thanhLyHopDong(chiTiet.MaHDT, {
        NgayKetThucThucTe: tlNgayKetThuc || today,
        SoTienHoanCoc: hoan,
        SoTienKhauTruCoc: khauTru,
        LyDoKetThuc: tlLyDo.trim() || "Thanh lý hợp đồng",
        ChiSoDienCuoi: tlDienCuoi.trim() !== "" ? Number(tlDienCuoi) : null,
        ChiSoNuocCuoi: tlNuocCuoi.trim() !== "" ? Number(tlNuocCuoi) : null,
        BoQuaCanhBaoCongNo: boQuaCanhBaoCongNo,
      });
      showSuccess(
        res.thongBao || "Đã thanh lý hợp đồng và giải phóng phòng thành công!",
        "Thanh lý thành công",
        1.5,
        () => navigateBack()
      );
    } catch (error: unknown) {
      if (
        error instanceof HopDongApiError &&
        error.code === "UNPAID_DEBT_WARNING" &&
        !boQuaCanhBaoCongNo
      ) {
        showConfirm(
          `${error.message}\n\nBạn có muốn xác nhận tiếp tục thanh lý (đã đối trừ hoặc thu riêng phần công nợ này) không?`,
          "Cảnh báo công nợ chưa thanh toán",
          () => {
            submitThanhLy(true);
          },
          "Vẫn tiếp tục thanh lý",
          "Quay lại kiểm tra"
        );
        return;
      }
      showError(
        error instanceof Error ? error.message : "Không thể thanh lý hợp đồng."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleGiaHan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chiTiet) return;
    if (!ghNgayBD || !ghNgayKT || ghNgayKT <= ghNgayBD) {
      showError("Ngày kết thúc gia hạn phải lớn hơn ngày bắt đầu.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await hopDongService.giaHanHopDong(chiTiet.MaHDT, {
        NgayBD: ghNgayBD,
        NgayKT: ghNgayKT,
        NgayKy: today,
        GiaPhongThoaThuan: parseMoney(ghGiaPhong),
        TienCoc: parseMoney(ghTienCoc),
        TienCocChuyenTiep: parseMoney(ghCocChuyenTiep),
        SoTienHoanCoc: parseMoney(ghHoanCoc),
        SoTienKhauTruCoc: parseMoney(ghKhauTruCoc),
      });
      showSuccess(
        res.thongBao || "Gia hạn hợp đồng thành công!",
        "Thành công",
        1.5,
        () => navigateBack()
      );
    } catch (error: unknown) {
      showError(
        error instanceof Error ? error.message : "Không thể gia hạn hợp đồng."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleDoiDaiDien = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chiTiet) return;
    if (!ddMaNDMoi) {
      showError("Vui lòng chọn thành viên ở lại làm Người đại diện mới.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await hopDongService.doiDaiDienHopDong(chiTiet.MaHDT, {
        MaNDDaiDienMoi: ddMaNDMoi,
        DaiDienCuRoiDi: ddDaiDienCuRoiDi,
        NgayChuyenDoi: ddNgayChuyenDoi || today,
        NgayKT: ddNgayKT || chiTiet.NgayKT,
        TienCoc: parseMoney(ddTienCoc),
        TienCocChuyenTiep: parseMoney(ddCocChuyenTiep),
        SoTienHoanCoc: parseMoney(ddHoanCoc),
        SoTienKhauTruCoc: parseMoney(ddKhauTruCoc),
        LyDoKetThuc: ddLyDo.trim() || null,
      });
      showSuccess(
        res.thongBao || "Đổi Người đại diện thành công!",
        "Thành công",
        1.5,
        () => navigateBack()
      );
    } catch (error: unknown) {
      showError(
        error instanceof Error ? error.message : "Không thể đổi Người đại diện."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleChuyenPhong = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chiTiet) return;
    if (!cpMaPhongMoi) {
      showError("Vui lòng chọn phòng đích để chuyển sang.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await hopDongService.chuyenPhongHopDong(chiTiet.MaHDT, {
        MaPhongMoi: cpMaPhongMoi,
        NgayChuyenPhong: cpNgayChuyen || today,
        NgayKT: cpNgayKT || chiTiet.NgayKT,
        GiaPhongThoaThuan: parseMoney(cpGiaPhong),
        TienCoc: parseMoney(cpTienCoc),
        TienCocChuyenTiep: parseMoney(cpCocChuyenTiep),
        SoTienHoanCoc: parseMoney(cpHoanCoc),
        SoTienKhauTruCoc: parseMoney(cpKhauTruCoc),
        LyDoKetThuc: cpLyDo.trim() || null,
        ChiSoDienCuoiPhongCu:
          cpDienCuoiCu.trim() !== "" ? Number(cpDienCuoiCu) : null,
        ChiSoNuocCuoiPhongCu:
          cpNuocCuoiCu.trim() !== "" ? Number(cpNuocCuoiCu) : null,
        ChiSoDienBanGiaoPhongMoi:
          cpDienBanGiaoMoi.trim() !== "" ? Number(cpDienBanGiaoMoi) : null,
        ChiSoNuocBanGiaoPhongMoi:
          cpNuocBanGiaoMoi.trim() !== "" ? Number(cpNuocBanGiaoMoi) : null,
      });
      showSuccess(
        res.thongBao || "Chuyển phòng thành công!",
        "Chuyển phòng thành công",
        1.5,
        () => navigateBack()
      );
    } catch (error: unknown) {
      showError(
        error instanceof Error ? error.message : "Không thể chuyển phòng."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const badgeTT = chiTiet ? TRANG_THAI_LABELS[chiTiet.TrangThai] : null;

  return (
    <FormPageLayout
      allowedRoles={["ChuTro", "QuanLy"]}
      backHref={listHref}
      backLabel="Quay lại danh sách Hợp đồng"
      title={
        maHDT
          ? `Nghiệp Vụ Hợp Đồng #${String(maHDT).padStart(3, "0")}`
          : "Nghiệp Vụ Hợp Đồng"
      }
      subtitle="Quản lý biến động vòng đời hợp đồng: thêm/rời người ở ghép, thanh lý quyết toán cọc, gia hạn, đổi người đại diện và chuyển phòng"
      maxWidth="max-w-4xl"
      loading={loading}
      loadingText="Đang tải thông tin hợp đồng..."
    >
      {() =>
        !chiTiet ? null : (
          <div className="space-y-5">
            {/* Thẻ tóm tắt hợp đồng */}
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-2xs">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-base font-bold text-slate-900">
                    {chiTiet.TenPhong} — {chiTiet.TenKhu}
                  </span>
                  {badgeTT && (
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${badgeTT.cls}`}
                    >
                      {badgeTT.text}
                    </span>
                  )}
                  {Number(chiTiet.TongCongNo || 0) > 0 && (
                    <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-bold text-rose-700">
                      Nợ hóa đơn: {dinhDangTienVN(chiTiet.TongCongNo || 0)}đ
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-600">
                  Thời hạn:{" "}
                  <strong>
                    {dinhDangNgayVN(chiTiet.NgayBD)} →{" "}
                    {dinhDangNgayVN(chiTiet.NgayKT)}
                  </strong>{" "}
                  - Giá thỏa thuận:{" "}
                  <strong className="text-emerald-700">
                    {dinhDangTienVN(
                      chiTiet.GiaPhongThoaThuan ?? chiTiet.GiaPhong
                    )}
                    đ
                  </strong>{" "}
                  - Tiền cọc:{" "}
                  <strong>{dinhDangTienVN(chiTiet.TienCoc)}đ</strong> • Đang ở:{" "}
                  <strong>
                    {thanhVienDangO.length}/{sucChuaToiDa} người
                  </strong>
                </p>
              </div>

              <Link
                href={`${listHref}/chiTiet?id=${chiTiet.MaHDT}`}
                className="rounded-full border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 no-underline transition hover:bg-slate-100"
              >
                Xem chi tiết HĐ →
              </Link>
            </div>

            {laHopDongDaDong ? (
              <div className="space-y-4 rounded-3xl border border-amber-200 bg-white p-6 shadow-2xs">
                <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
                  <p className="font-bold">
                    Hợp đồng #{String(chiTiet.MaHDT).padStart(3, "0")} đã đóng (
                    {badgeTT?.text}) nên không thể thực hiện thêm nghiệp vụ.
                  </p>
                  <p className="mt-1 text-xs text-amber-800">
                    Mọi dữ liệu hóa đơn, quyết toán cọc và hồ sơ tạm trú của hợp
                    đồng này được khóa cố định để bảo toàn lịch sử đối soát.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <BackButton
                    fallbackHref={listHref}
                    label="Quay lại danh sách Hợp đồng"
                    className="cursor-pointer rounded-full border border-teal-300 bg-[#00FFCC] px-5 py-2 text-xs font-bold text-slate-900 transition hover:bg-[#00e6b8]"
                  />
                  <Link
                    href={`${listHref}/chiTiet?id=${chiTiet.MaHDT}`}
                    className="rounded-full border border-slate-300 bg-white px-5 py-2 text-xs font-bold text-slate-700 no-underline transition hover:bg-slate-100"
                  >
                    Xem chứng từ chi tiết
                  </Link>
                </div>
              </div>
            ) : (
              <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xs">
                {/* Thanh Tabs nghiệp vụ */}
                <div className="flex flex-wrap gap-2 border-b border-slate-200 bg-slate-50/70 px-5 py-3.5">
                  {tabs.map((t) => (
                    <button
                      key={t.key}
                      type="button"
                      disabled={t.disabled}
                      onClick={() => handleChonTab(t.key)}
                      className={`cursor-pointer rounded-full px-4 py-2 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-40 ${
                        activeTab === t.key
                          ? "border border-teal-300 bg-[#00FFCC] text-slate-900 shadow-2xs"
                          : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                {/* Nội dung từng Tab */}
                <div className="p-5 text-xs sm:p-6 sm:text-sm">
                  {/* TAB 1: THÀNH VIÊN Ở GHÉP */}
                  {activeTab === "THANH_VIEN" && (
                    <div className="space-y-4">
                      <div className="rounded-2xl border border-teal-200 bg-teal-50/60 p-3.5 text-xs text-teal-900">
                        Sức chứa phòng:{" "}
                        <strong>
                          {thanhVienDangO.length} / {sucChuaToiDa} người đang ở
                        </strong>
                        . Thêm/bớt người ở ghép thao tác trực tiếp trên hợp đồng
                        gốc (tự đồng bộ dịch vụ tính theo người và hậu kiểm tạm
                        trú).
                      </div>

                      <form
                        onSubmit={handleThemThanhVien}
                        className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-12 sm:items-end"
                      >
                        <div className="sm:col-span-6">
                          <label className="mb-1 block text-xs font-bold text-slate-700">
                            Chọn khách thuê thêm ở ghép
                          </label>
                          <select
                            value={maNDThem}
                            disabled={daDayPhong || submitting}
                            onChange={(e) => setMaNDThem(Number(e.target.value))}
                            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 disabled:bg-slate-100"
                          >
                            <option value={0}>
                              {daDayPhong
                                ? "-- Phòng đã đủ người tối đa --"
                                : "-- Chọn khách thuê --"}
                            </option>
                            {khachThueCoTheThem.map((kt) => (
                              <option key={kt.MaND} value={kt.MaND}>
                                {kt.HoTen}
                                {kt.SDT ? ` - ${kt.SDT}` : ""}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="sm:col-span-3">
                          <label className="mb-1 block text-xs font-bold text-slate-700">
                            Ngày vào ở
                          </label>
                          <input
                            type="date"
                            min={chiTiet.NgayBD}
                            max={chiTiet.NgayKT}
                            disabled={daDayPhong || submitting}
                            value={ngayVaoThem}
                            onChange={(e) => setNgayVaoThem(e.target.value)}
                            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                          />
                        </div>
                        <div className="sm:col-span-3">
                          <button
                            type="submit"
                            disabled={daDayPhong || submitting}
                            className="w-full cursor-pointer rounded-xl border border-teal-300 bg-[#00FFCC] px-3 py-2 text-xs font-bold text-slate-900 hover:bg-[#00e6b8] disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            + Thêm ở ghép
                          </button>
                        </div>
                      </form>

                      <div className="space-y-2.5">
                        {(chiTiet.DanhSachThanhVien || []).map((tv) => {
                          const daRoi = Boolean(tv.NgayDi && tv.NgayDi <= today);
                          const nhanTamTru =
                            TAM_TRU_LABELS[tv.TamTru] || "Chưa đăng ký";
                          return (
                            <div
                              key={tv.MaCTHDT}
                              className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-3.5 ${
                                daRoi
                                  ? "border-slate-200 bg-slate-100/70 opacity-75"
                                  : "border-slate-200 bg-white"
                              }`}
                            >
                              <div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-bold text-slate-900">
                                    {tv.HoTen}
                                  </span>
                                  <span
                                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                                      tv.VaiTro === "DaiDien"
                                        ? "border border-teal-300 bg-[#00FFCC] text-slate-900"
                                        : "border border-teal-200 bg-teal-50 text-teal-800"
                                    }`}
                                  >
                                    {tv.VaiTro === "DaiDien"
                                      ? "Người đại diện"
                                      : "Ở ghép"}
                                  </span>
                                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                                    Tạm trú: {nhanTamTru}
                                  </span>
                                </div>
                                <div className="mt-1 text-xs text-slate-500">
                                  Vào: {dinhDangNgayVN(tv.NgayVao)}
                                  {tv.NgayDi
                                    ? ` • Rời đi: ${dinhDangNgayVN(tv.NgayDi)}`
                                    : " • Đang cư trú"}
                                  {tv.SDT ? ` • SĐT: ${tv.SDT}` : ""}
                                </div>
                              </div>

                              {!daRoi && tv.VaiTro !== "DaiDien" && (
                                <div className="flex items-center gap-2">
                                  <input
                                    type="date"
                                    min={tv.NgayVao}
                                    max={chiTiet.NgayKT}
                                    value={ngayRoiPhongMap[tv.MaCTHDT] || today}
                                    onChange={(e) =>
                                      setNgayRoiPhongMap((prev) => ({
                                        ...prev,
                                        [tv.MaCTHDT]: e.target.value,
                                      }))
                                    }
                                    className="rounded-lg border border-slate-300 px-2 py-1 text-xs"
                                  />
                                  <button
                                    type="button"
                                    disabled={submitting}
                                    onClick={() => handleRoiPhong(tv)}
                                    className="cursor-pointer rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                                  >
                                    Rời phòng
                                  </button>
                                </div>
                              )}

                              {!daRoi && tv.VaiTro === "DaiDien" && (
                                <span className="text-[11px] italic text-slate-500">
                                  Muốn rời đi → dùng tab Đổi đại diện / Thanh lý
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* TAB 2: THANH LÝ & QUYẾT TOÁN CỌC */}
                  {activeTab === "THANH_LY" && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        submitThanhLy(false);
                      }}
                      className="space-y-4"
                    >
                      <div className="space-y-1 rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-950">
                        <p className="font-bold">
                          Quy trình: Đóng Hợp đồng TRƯỚC → Theo dõi Xóa Tạm trú
                          SAU
                        </p>
                        <p>
                          Thanh lý sẽ giải phóng phòng về <strong>Trống</strong>,
                          thu hồi thẻ RFID và tự bật cờ{" "}
                          <strong>Cần xóa tạm trú</strong> cho các thành viên còn
                          hạn tạm trú. Tiền cọc hiện giữ:{" "}
                          <strong>{dinhDangTienVN(chiTiet.TienCoc)}đ</strong>
                          {Number(chiTiet.TongCongNo || 0) > 0 && (
                            <>
                              {" "}
                              — Công nợ hóa đơn chưa thu:{" "}
                              <strong className="text-rose-700">
                                {dinhDangTienVN(chiTiet.TongCongNo || 0)}đ
                              </strong>
                            </>
                          )}
                          .
                        </p>
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <div>
                          <label className="mb-1 block text-xs font-bold text-slate-700">
                            Ngày kết thúc thực tế *
                          </label>
                          <input
                            type="date"
                            min={chiTiet.NgayBD}
                            value={tlNgayKetThuc}
                            onChange={(e) => setTlNgayKetThuc(e.target.value)}
                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-bold text-slate-700">
                            Tiền hoàn cọc cho khách (VNĐ)
                          </label>
                          <input
                            type="text"
                            inputMode="numeric"
                            value={tlHoanCoc}
                            onChange={(e) =>
                              setTlHoanCoc(formatMoneyInput(e.target.value))
                            }
                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold text-emerald-700"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-bold text-slate-700">
                            Tiền khấu trừ cọc (VNĐ)
                          </label>
                          <input
                            type="text"
                            inputMode="numeric"
                            value={tlKhauTruCoc}
                            onChange={(e) => {
                              const f = formatMoneyInput(e.target.value);
                              setTlKhauTruCoc(f);
                              const kt = parseMoney(f);
                              const conLai = Math.max(
                                0,
                                Number(chiTiet.TienCoc || 0) - kt
                              );
                              setTlHoanCoc(formatMoneyInput(conLai));
                            }}
                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold text-rose-700"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <label className="mb-1 block text-xs font-bold text-slate-700">
                            Chỉ số điện chốt trả phòng (kWh — không bắt buộc)
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={tlDienCuoi}
                            onChange={(e) => setTlDienCuoi(e.target.value)}
                            placeholder="Bỏ trống nếu không ghi chốt điện"
                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-bold text-slate-700">
                            Chỉ số nước chốt trả phòng (m³ — không bắt buộc)
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={tlNuocCuoi}
                            onChange={(e) => setTlNuocCuoi(e.target.value)}
                            placeholder="Bỏ trống nếu không ghi chốt nước"
                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-bold text-slate-700">
                          Lý do thanh lý / Ghi chú quyết toán
                        </label>
                        <textarea
                          rows={2}
                          value={tlLyDo}
                          onChange={(e) => setTlLyDo(e.target.value)}
                          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                        />
                      </div>

                      <div className="flex justify-end gap-2 pt-2">
                        <button
                          type="submit"
                          disabled={submitting}
                          className="cursor-pointer rounded-full bg-rose-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-50"
                        >
                          {submitting
                            ? "Đang thanh lý..."
                            : "Xác nhận Thanh lý & Tất toán cọc"}
                        </button>
                      </div>
                    </form>
                  )}

                  {/* TAB 3: GIA HẠN HỢP ĐỒNG */}
                  {activeTab === "GIA_HAN" && (
                    <form onSubmit={handleGiaHan} className="space-y-4">
                      <div className="rounded-2xl border border-teal-200 bg-teal-50/70 p-3.5 text-xs text-teal-900">
                        Hệ thống sẽ tạo hợp đồng mới nối tiếp từ{" "}
                        <strong>Hợp đồng #{chiTiet.MaHDT}</strong> (Gia hạn),
                        tự kế thừa thành viên đang ở, dịch vụ và hạn tạm trú còn
                        hiệu lực tại cùng phòng.
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <label className="mb-1 block text-xs font-bold text-slate-700">
                            Ngày bắt đầu kỳ mới *
                          </label>
                          <input
                            type="date"
                            value={ghNgayBD}
                            onChange={(e) => setGhNgayBD(e.target.value)}
                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-bold text-slate-700">
                            Ngày kết thúc kỳ mới *
                          </label>
                          <input
                            type="date"
                            value={ghNgayKT}
                            onChange={(e) => setGhNgayKT(e.target.value)}
                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                          />
                          <div className="mt-1.5 flex gap-1.5">
                            {[6, 12, 24].map((m) => (
                              <button
                                key={m}
                                type="button"
                                onClick={() =>
                                  setGhNgayKT(addMonthsYMD(ghNgayBD, m))
                                }
                                className="cursor-pointer rounded-md bg-teal-100 px-2 py-0.5 text-[11px] font-bold text-teal-900 hover:bg-teal-200"
                              >
                                +{m} tháng
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <div>
                          <label className="mb-1 block text-xs font-bold text-slate-700">
                            Giá phòng kỳ mới (VNĐ)
                          </label>
                          <input
                            type="text"
                            value={ghGiaPhong}
                            onChange={(e) =>
                              setGhGiaPhong(formatMoneyInput(e.target.value))
                            }
                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-bold text-slate-700">
                            Tổng tiền cọc kỳ mới (VNĐ)
                          </label>
                          <input
                            type="text"
                            value={ghTienCoc}
                            onChange={(e) =>
                              setGhTienCoc(formatMoneyInput(e.target.value))
                            }
                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold text-teal-700"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-bold text-slate-700">
                            Cọc chuyển tiếp từ HĐ cũ (VNĐ)
                          </label>
                          <input
                            type="text"
                            value={ghCocChuyenTiep}
                            onChange={(e) =>
                              setGhCocChuyenTiep(
                                formatMoneyInput(e.target.value)
                              )
                            }
                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold text-indigo-700"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <label className="mb-1 block text-xs font-bold text-slate-700">
                            Hoàn cọc HĐ cũ (nếu có)
                          </label>
                          <input
                            type="text"
                            value={ghHoanCoc}
                            onChange={(e) =>
                              setGhHoanCoc(formatMoneyInput(e.target.value))
                            }
                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-bold text-slate-700">
                            Khấu trừ cọc HĐ cũ (nếu có)
                          </label>
                          <input
                            type="text"
                            value={ghKhauTruCoc}
                            onChange={(e) =>
                              setGhKhauTruCoc(formatMoneyInput(e.target.value))
                            }
                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                        <span className="text-xs text-slate-600">
                          Cọc thu thêm thực tế:{" "}
                          <strong className="text-teal-700">
                            {dinhDangTienVN(
                              Math.max(
                                0,
                                parseMoney(ghTienCoc) -
                                  parseMoney(ghCocChuyenTiep)
                              )
                            )}
                            đ
                          </strong>
                        </span>
                        <button
                          type="submit"
                          disabled={submitting}
                          className="cursor-pointer rounded-full border border-teal-300 bg-[#00FFCC] px-5 py-2.5 text-xs font-bold text-slate-900 hover:bg-[#00e6b8] disabled:opacity-50"
                        >
                          {submitting
                            ? "Đang xử lý..."
                            : "Xác nhận Gia hạn HĐ"}
                        </button>
                      </div>
                    </form>
                  )}

                  {/* TAB 4: ĐỔI NGƯỜI ĐẠI DIỆN */}
                  {activeTab === "DOI_DAI_DIEN" && (
                    <form onSubmit={handleDoiDaiDien} className="space-y-4">
                      <div className="rounded-2xl border border-orange-200 bg-orange-50 p-3.5 text-xs text-orange-950">
                        Đóng hợp đồng cũ và tạo hợp đồng nối tiếp (Đổi đại diện).
                        Toàn bộ thành viên ở lại sẽ tự động chuyển hồ sơ tạm trú
                        sang <strong>Cần cập nhật CT01</strong> để đổi chủ hộ
                        tạm trú đúng quy định.
                      </div>

                      {thanhVienOGhepDangO.length === 0 ? (
                        <div className="rounded-2xl border border-dashed border-slate-300 p-6 text-center text-xs text-slate-600">
                          Hiện phòng chưa có thành viên ở ghép nào khác để
                          chuyển giao vai trò Đại diện. Hãy thêm thành viên ở
                          ghép trước hoặc thực hiện Thanh lý.
                        </div>
                      ) : (
                        <>
                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <div>
                              <label className="mb-1 block text-xs font-bold text-slate-700">
                                Chọn Người đại diện mới *
                              </label>
                              <select
                                value={ddMaNDMoi}
                                onChange={(e) =>
                                  setDdMaNDMoi(Number(e.target.value))
                                }
                                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                              >
                                <option value={0}>-- Chọn thành viên --</option>
                                {thanhVienOGhepDangO.map((tv) => (
                                  <option key={tv.MaND} value={tv.MaND}>
                                    {tv.HoTen}
                                    {tv.SDT ? ` - ${tv.SDT}` : ""}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div className="flex items-end">
                              <label className="flex w-full cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800">
                                <input
                                  type="checkbox"
                                  checked={ddDaiDienCuRoiDi}
                                  onChange={(e) =>
                                    setDdDaiDienCuRoiDi(e.target.checked)
                                  }
                                  className="h-4 w-4 accent-teal-600"
                                />
                                Đại diện cũ rời phòng (thu hồi thẻ & bật xóa tạm
                                trú)
                              </label>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <div>
                              <label className="mb-1 block text-xs font-bold text-slate-700">
                                Ngày chuyển đổi *
                              </label>
                              <input
                                type="date"
                                value={ddNgayChuyenDoi}
                                onChange={(e) =>
                                  setDdNgayChuyenDoi(e.target.value)
                                }
                                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                              />
                            </div>
                            <div>
                              <label className="mb-1 block text-xs font-bold text-slate-700">
                                Ngày kết thúc HĐ mới *
                              </label>
                              <input
                                type="date"
                                value={ddNgayKT}
                                onChange={(e) => setDdNgayKT(e.target.value)}
                                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                            <div>
                              <label className="mb-1 block text-xs font-bold text-slate-700">
                                Cọc HĐ mới
                              </label>
                              <input
                                type="text"
                                value={ddTienCoc}
                                onChange={(e) =>
                                  setDdTienCoc(formatMoneyInput(e.target.value))
                                }
                                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                              />
                            </div>
                            <div>
                              <label className="mb-1 block text-xs font-bold text-slate-700">
                                Cọc chuyển tiếp
                              </label>
                              <input
                                type="text"
                                value={ddCocChuyenTiep}
                                onChange={(e) =>
                                  setDdCocChuyenTiep(
                                    formatMoneyInput(e.target.value)
                                  )
                                }
                                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                              />
                            </div>
                            <div>
                              <label className="mb-1 block text-xs font-bold text-slate-700">
                                Hoàn đại diện cũ
                              </label>
                              <input
                                type="text"
                                value={ddHoanCoc}
                                onChange={(e) =>
                                  setDdHoanCoc(formatMoneyInput(e.target.value))
                                }
                                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                              />
                            </div>
                            <div>
                              <label className="mb-1 block text-xs font-bold text-slate-700">
                                Khấu trừ cũ
                              </label>
                              <input
                                type="text"
                                value={ddKhauTruCoc}
                                onChange={(e) =>
                                  setDdKhauTruCoc(
                                    formatMoneyInput(e.target.value)
                                  )
                                }
                                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="mb-1 block text-xs font-bold text-slate-700">
                              Ghi chú / Lý do đổi đại diện
                            </label>
                            <input
                              type="text"
                              value={ddLyDo}
                              onChange={(e) => setDdLyDo(e.target.value)}
                              placeholder="VD: Đại diện cũ chuyển công tác, bàn giao hợp đồng cho bạn cùng phòng"
                              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                            />
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                            <span className="text-xs text-slate-600">
                              Cọc thu thêm thực tế:{" "}
                              <strong className="text-teal-700">
                                {dinhDangTienVN(
                                  Math.max(
                                    0,
                                    parseMoney(ddTienCoc) -
                                      parseMoney(ddCocChuyenTiep)
                                  )
                                )}
                                đ
                              </strong>
                            </span>
                            <button
                              type="submit"
                              disabled={submitting}
                              className="cursor-pointer rounded-full bg-orange-500 px-5 py-2.5 text-xs font-bold text-white hover:bg-orange-600 disabled:opacity-50"
                            >
                              {submitting
                                ? "Đang chuyển giao..."
                                : "Xác nhận Đổi Đại Diện"}
                            </button>
                          </div>
                        </>
                      )}
                    </form>
                  )}

                  {/* TAB 5: CHUYỂN PHÒNG */}
                  {activeTab === "CHUYEN_PHONG" && (
                    <form onSubmit={handleChuyenPhong} className="space-y-4">
                      <div>
                        <label className="mb-1 block text-xs font-bold text-slate-700">
                          Chọn phòng đích *
                        </label>
                        <select
                          value={cpMaPhongMoi}
                          onChange={(e) => {
                            const id = Number(e.target.value);
                            setCpMaPhongMoi(id);
                            const p = phongDichCoTheChuyen.find(
                              (item) => Number(item.MaPhong) === id
                            );
                            if (p) {
                              setCpGiaPhong(formatMoneyInput(p.Gia || 0));
                              setCpDienBanGiaoMoi(
                                String(Number(p.ChiSoDienGanNhat || 0))
                              );
                              setCpNuocBanGiaoMoi(
                                String(Number(p.ChiSoNuocGanNhat || 0))
                              );
                            }
                          }}
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                        >
                          <option value={0}>-- Chọn phòng trống đích --</option>
                          {phongDichCoTheChuyen.map((p) => {
                            const cungKhu =
                              Number(p.MaKhu) === Number(chiTiet.MaKhu);
                            return (
                              <option key={p.MaPhong} value={p.MaPhong}>
                                {p.TenPhong} - {p.TenKhu} (
                                {dinhDangTienVN(p.Gia)}đ • Tối đa{" "}
                                {p.SoNguoiToiDa} người •{" "}
                                {cungKhu ? "Cùng cơ sở" : "Khác cơ sở"})
                              </option>
                            );
                          })}
                        </select>

                        {phongDichDangChon && (
                          <div
                            className={`mt-2 rounded-xl border p-2.5 text-xs ${
                              Number(phongDichDangChon.MaKhu) ===
                              Number(chiTiet.MaKhu)
                                ? "border-teal-200 bg-teal-50 text-teal-900"
                                : "border-indigo-200 bg-indigo-50 text-indigo-900"
                            }`}
                          >
                            {Number(phongDichDangChon.MaKhu) ===
                            Number(chiTiet.MaKhu) ? (
                              <>
                                <strong>
                                  Cùng cơ sở ({phongDichDangChon.TenKhu}):
                                </strong>{" "}
                                Giữ nguyên thẻ RFID & kế thừa trực tiếp hồ sơ
                                tạm trú còn hạn sang HĐ mới.
                              </>
                            ) : (
                              <>
                                <strong>
                                  Khác cơ sở ({phongDichDangChon.TenKhu}):
                                </strong>{" "}
                                Thu hồi thẻ RFID cũ, bật{" "}
                                <em>Cần xóa tạm trú</em> tại cơ sở cũ và mở hồ
                                sơ tạm trú mới tại cơ sở đích.
                              </>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <div>
                          <label className="mb-1 block text-xs font-bold text-slate-700">
                            Ngày chuyển phòng *
                          </label>
                          <input
                            type="date"
                            value={cpNgayChuyen}
                            onChange={(e) => setCpNgayChuyen(e.target.value)}
                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-bold text-slate-700">
                            Ngày kết thúc HĐ mới *
                          </label>
                          <input
                            type="date"
                            value={cpNgayKT}
                            onChange={(e) => setCpNgayKT(e.target.value)}
                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-bold text-slate-700">
                            Giá phòng mới (VNĐ)
                          </label>
                          <input
                            type="text"
                            value={cpGiaPhong}
                            onChange={(e) =>
                              setCpGiaPhong(formatMoneyInput(e.target.value))
                            }
                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                        <div>
                          <label className="mb-1 block text-xs font-bold text-slate-700">
                            Cọc phòng mới
                          </label>
                          <input
                            type="text"
                            value={cpTienCoc}
                            onChange={(e) =>
                              setCpTienCoc(formatMoneyInput(e.target.value))
                            }
                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-bold text-slate-700">
                            Cọc chuyển tiếp
                          </label>
                          <input
                            type="text"
                            value={cpCocChuyenTiep}
                            onChange={(e) =>
                              setCpCocChuyenTiep(
                                formatMoneyInput(e.target.value)
                              )
                            }
                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-bold text-slate-700">
                            Hoàn cọc cũ
                          </label>
                          <input
                            type="text"
                            value={cpHoanCoc}
                            onChange={(e) =>
                              setCpHoanCoc(formatMoneyInput(e.target.value))
                            }
                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-bold text-slate-700">
                            Khấu trừ cũ
                          </label>
                          <input
                            type="text"
                            value={cpKhauTruCoc}
                            onChange={(e) =>
                              setCpKhauTruCoc(formatMoneyInput(e.target.value))
                            }
                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                        <div>
                          <label className="mb-1 block text-[11px] font-bold text-slate-600">
                            Điện cuối phòng cũ
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={cpDienCuoiCu}
                            onChange={(e) => setCpDienCuoiCu(e.target.value)}
                            placeholder="Tùy chọn"
                            className="w-full rounded-xl border border-slate-300 px-2.5 py-1.5 text-xs"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] font-bold text-slate-600">
                            Nước cuối phòng cũ
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={cpNuocCuoiCu}
                            onChange={(e) => setCpNuocCuoiCu(e.target.value)}
                            placeholder="Tùy chọn"
                            className="w-full rounded-xl border border-slate-300 px-2.5 py-1.5 text-xs"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] font-bold text-slate-600">
                            Điện đầu phòng mới
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={cpDienBanGiaoMoi}
                            onChange={(e) =>
                              setCpDienBanGiaoMoi(e.target.value)
                            }
                            placeholder="Tùy chọn"
                            className="w-full rounded-xl border border-slate-300 px-2.5 py-1.5 text-xs"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] font-bold text-slate-600">
                            Nước đầu phòng mới
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={cpNuocBanGiaoMoi}
                            onChange={(e) =>
                              setCpNuocBanGiaoMoi(e.target.value)
                            }
                            placeholder="Tùy chọn"
                            className="w-full rounded-xl border border-slate-300 px-2.5 py-1.5 text-xs"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-bold text-slate-700">
                          Lý do chuyển phòng
                        </label>
                        <input
                          type="text"
                          value={cpLyDo}
                          onChange={(e) => setCpLyDo(e.target.value)}
                          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                        />
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                        <span className="text-xs text-slate-600">
                          Cọc thu thêm thực tế:{" "}
                          <strong className="text-teal-700">
                            {dinhDangTienVN(
                              Math.max(
                                0,
                                parseMoney(cpTienCoc) -
                                  parseMoney(cpCocChuyenTiep)
                              )
                            )}
                            đ
                          </strong>
                        </span>
                        <button
                          type="submit"
                          disabled={submitting || !cpMaPhongMoi}
                          className="cursor-pointer rounded-full bg-indigo-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
                        >
                          {submitting
                            ? "Đang chuyển phòng..."
                            : "Xác nhận Chuyển Phòng"}
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              </div>
            )}
          </div>
        )
      }
    </FormPageLayout>
  );
}

export default function NghiepVuHopDongPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm font-bold text-slate-500">
          Đang tải trang nghiệp vụ hợp đồng...
        </div>
      }
    >
      <NoiDungNghiepVuHopDong />
    </Suspense>
  );
}