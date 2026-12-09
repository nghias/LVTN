// client/src/app/chuTro/hopDong/chiTiet/page.tsx
"use client";

import React, {
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import QuanLyHeader from "@/components/layout/QuanLyHeader";
import ProtectedRoute from "@/components/common/ProtectedRoute";
import { useAlertModal } from "@/components/common/AlertModalProvider";
import { hopDongService } from "@/services/hopDong.service";
import {
  ChiTietHopDongFull,
  LoaiLienKetHopDong,
  TrangThaiHopDong,
} from "@/types/hopDong.type";
import { HopDongA4View } from "@/components/features/hopDong/HopDongPdf";
import HopDongNghiepVuModal, {
  TabNghiepVuHopDong,
} from "@/components/features/hopDong/HopDongNghiepVuModal";
import { dinhDangNgayVN, dinhDangTienVN } from "@/utils/soThanhChu.util";

const CLOSED_STATUSES: TrangThaiHopDong[] = [
  "HetHan",
  "DaThanhLy",
  "DaChuyenPhong",
  "DaHuy",
];

const VALID_ACTIONS: TabNghiepVuHopDong[] = [
  "THANH_VIEN",
  "GIA_HAN",
  "DOI_DAI_DIEN",
  "CHUYEN_PHONG",
  "THANH_LY",
];

const nfc = (val?: string | number | null, fallback = ""): string => {
  if (val === null || val === undefined || val === "") return fallback;
  return String(val).normalize("NFC").trim();
};

const getTrangThaiBadge = (status: TrangThaiHopDong) => {
  switch (status) {
    case "ChoHieuLuc":
      return {
        text: "Chờ hiệu lực",
        cls: "border-sky-200 bg-sky-50 text-sky-800",
      };
    case "ConHieuLuc":
      return {
        text: "Còn hiệu lực",
        cls: "border-emerald-200 bg-emerald-50 text-emerald-800",
      };
    case "HetHan":
      return {
        text: "Hết hạn",
        cls: "border-amber-200 bg-amber-50 text-amber-800",
      };
    case "DaThanhLy":
      return {
        text: "Đã thanh lý",
        cls: "border-slate-300 bg-slate-100 text-slate-700",
      };
    case "DaChuyenPhong":
      return {
        text: "Đã chuyển phòng",
        cls: "border-indigo-200 bg-indigo-50 text-indigo-800",
      };
    case "DaHuy":
    default:
      return {
        text: "Đã hủy",
        cls: "border-rose-200 bg-rose-50 text-rose-700",
      };
  }
};

const getLoaiLienKetText = (loai?: LoaiLienKetHopDong) => {
  switch (loai) {
    case "GiaHan":
      return "Gia hạn";
    case "DoiDaiDien":
      return "Đổi đại diện";
    case "ChuyenPhong":
      return "Chuyển phòng";
    default:
      return "Nối tiếp";
  }
};

function NoiDungChiTietHopDong() {
  const router = useRouter();
  const params = useParams();
  const searchParams = useSearchParams();
  const { showError } = useAlertModal();

  const rawId =
    searchParams.get("id") ||
    searchParams.get("maHDT") ||
    (params?.id as string);
  const parsedId = rawId ? Number(rawId) : NaN;
  const maHDT = Number.isInteger(parsedId) && parsedId > 0 ? parsedId : null;

  const actionParam = searchParams.get("action") as TabNghiepVuHopDong | null;

  const pdfExportRef = useRef<HTMLDivElement>(null);
  const paperContentRef = useRef<HTMLDivElement>(null);
  const previewContainerRef = useRef<HTMLDivElement>(null);

  const [hopDong, setHopDong] = useState<ChiTietHopDongFull | null>(null);
  const [dangTaiDuLieu, setDangTaiDuLieu] = useState<boolean>(true);

  const [tabHienThi, setTabHienThi] = useState<"HOP_DONG" | "HOA_DON">(
    "HOP_DONG"
  );
  const [cheDoXem, setCheDoXem] = useState<"TRUC_TIEP" | "PDF_EMBED">(
    "TRUC_TIEP"
  );
  const [laManHinhNho, setLaManHinhNho] = useState<boolean>(false);
  const [tyLeThuPhong, setTyLeThuPhong] = useState<number>(1);
  const [cheDoPhongToMobile, setCheDoPhongToMobile] = useState<
    "VUA_MAN_HINH" | "GOC_100"
  >("VUA_MAN_HINH");
  const [chieuCaoGiayA4, setChieuCaoGiayA4] = useState<number>(1123);

  const [pdfBlobUrl, setPdfBlobUrl] = useState<string | null>(null);
  const [dangTaoPdf, setDangTaoPdf] = useState<boolean>(false);
  const [dangTaiVe, setDangTaiVe] = useState<boolean>(false);
  const [nghiepVuTab, setNghiepVuTab] = useState<TabNghiepVuHopDong | null>(
    null
  );

  useEffect(() => {
    return () => {
      if (pdfBlobUrl) URL.revokeObjectURL(pdfBlobUrl);
    };
  }, [pdfBlobUrl]);

  const taiChiTietHopDong = useCallback(async () => {
    if (!maHDT) {
      showError("Không tìm thấy mã hợp đồng cần xem!");
      router.push("/chuTro/hopDong");
      return;
    }

    setDangTaiDuLieu(true);
    try {
      const data = await hopDongService.xemChiTiet(maHDT);
      setHopDong(data);
    } catch (error: unknown) {
      showError(
        error instanceof Error
          ? error.message
          : "Không thể tải chi tiết hợp đồng"
      );
      router.push("/chuTro/hopDong");
    } finally {
      setDangTaiDuLieu(false);
    }
  }, [maHDT, router, showError]);

  useEffect(() => {
    taiChiTietHopDong();
  }, [taiChiTietHopDong]);

  useEffect(() => {
    if (
      hopDong &&
      actionParam &&
      VALID_ACTIONS.includes(actionParam) &&
      !CLOSED_STATUSES.includes(hopDong.TrangThai)
    ) {
      setNghiepVuTab(actionParam);
    }
  }, [hopDong, actionParam]);

  useEffect(() => {
    const capNhatKichThuocManHinh = () => {
      const width = window.innerWidth;
      const isMobile = width < 850;
      setLaManHinhNho(isMobile);

      if (isMobile) {
        setCheDoXem("TRUC_TIEP");
      }

      const A4_WIDTH_PX = 794;
      const containerWidth =
        previewContainerRef.current?.clientWidth || width - 16;

      if (isMobile && cheDoPhongToMobile === "VUA_MAN_HINH") {
        const scale = Math.min(
          1,
          Math.max(0.38, (containerWidth - 16) / A4_WIDTH_PX)
        );
        setTyLeThuPhong(scale);
      } else {
        setTyLeThuPhong(1);
      }

      if (paperContentRef.current) {
        setChieuCaoGiayA4(paperContentRef.current.scrollHeight);
      }
    };

    capNhatKichThuocManHinh();
    window.addEventListener("resize", capNhatKichThuocManHinh);
    return () => window.removeEventListener("resize", capNhatKichThuocManHinh);
  }, [hopDong, tabHienThi, cheDoPhongToMobile, cheDoXem]);

  useEffect(() => {
    if (!paperContentRef.current) return;
    const timer = setTimeout(() => {
      if (paperContentRef.current) {
        setChieuCaoGiayA4(paperContentRef.current.scrollHeight);
      }
    }, 150);
    return () => clearTimeout(timer);
  }, [hopDong, tabHienThi, tyLeThuPhong]);

  const layCauHinhHtml2Pdf = (tenFile: string) => ({
    margin: [15, 18, 15, 15],
    filename: tenFile,
    image: { type: "jpeg" as const, quality: 0.98 },
    html2canvas: {
      scale: 2,
      useCORS: true,
      scrollY: 0,
      windowWidth: 1200,
      onclone: (clonedDoc: Document) => {
        const style = clonedDoc.createElement("style");
        style.innerHTML = `
          img { display: inline-block !important; }
          .a4-contract-root, .a4-contract-root * {
            font-family: "Times New Roman", Times, serif !important;
            font-variant-ligatures: none !important;
          }
        `;
        clonedDoc.head.appendChild(style);
      },
    },
    jsPDF: {
      unit: "mm",
      format: "a4",
      orientation: "portrait" as const,
      compress: true,
    },
    pagebreak: {
      mode: ["css", "legacy"],
      before: [".page-break"],
      avoid: [
        "tr",
        "p",
        ".clause-item",
        ".sub-clause",
        ".section-title",
        ".avoid-break",
      ],
    },
  });

  const taoPdfPreview = async () => {
    if (!pdfExportRef.current || !hopDong || laManHinhNho) return;
    setDangTaoPdf(true);
    try {
      const html2pdfModule = (await import("html2pdf.js")).default;
      const opt = layCauHinhHtml2Pdf(
        `HopDong_${hopDong.TenPhong}_HD${hopDong.MaHDT}.pdf`
      );

      const pdfBlob = await html2pdfModule()
        .set(opt as any)
        .from(pdfExportRef.current)
        .outputPdf("blob");

      const url = URL.createObjectURL(pdfBlob);
      setPdfBlobUrl((oldUrl) => {
        if (oldUrl) URL.revokeObjectURL(oldUrl);
        return url;
      });
    } catch (err) {
      console.error("Lỗi khởi tạo PDF preview:", err);
      setCheDoXem("TRUC_TIEP");
    } finally {
      setDangTaoPdf(false);
    }
  };

  useEffect(() => {
    if (hopDong && cheDoXem === "PDF_EMBED" && !laManHinhNho) {
      const timer = setTimeout(() => {
        taoPdfPreview();
      }, 250);
      return () => clearTimeout(timer);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hopDong, tabHienThi, cheDoXem, laManHinhNho]);

  const tatCaThanhVien =
    hopDong?.DanhSachThanhVien && hopDong.DanhSachThanhVien.length > 0
      ? hopDong.DanhSachThanhVien
      : hopDong?.ThanhVienCungPhong || [];

  const nguoiDaiDien =
    tatCaThanhVien.find((tv) => tv.VaiTro === "DaiDien" && !tv.NgayDi) ||
    tatCaThanhVien.find((tv) => tv.VaiTro === "DaiDien") ||
    tatCaThanhVien[0];

  const xuLyTaiFilePdf = async () => {
    if (!pdfExportRef.current || !hopDong) return;
    setDangTaiVe(true);
    try {
      const html2pdfModule = (await import("html2pdf.js")).default;
      const tenFile =
        tabHienThi === "HOP_DONG"
          ? `HopDong_${hopDong.TenPhong}_${
              nguoiDaiDien?.HoTen || "HD" + hopDong.MaHDT
            }.pdf`
          : `HoaDon_${hopDong.TenPhong}_HD${hopDong.MaHDT}.pdf`;

      await html2pdfModule()
        .set(layCauHinhHtml2Pdf(tenFile) as any)
        .from(pdfExportRef.current)
        .save();
    } catch (err) {
      console.error("Lỗi khi tải file PDF:", err);
      showError("Không thể tải file PDF. Vui lòng thử lại.");
    } finally {
      setDangTaiVe(false);
    }
  };

  const statusBadge = hopDong ? getTrangThaiBadge(hopDong.TrangThai) : null;
  const daDong = hopDong ? CLOSED_STATUSES.includes(hopDong.TrangThai) : false;
  const conHieuLuc = hopDong?.TrangThai === "ConHieuLuc";
  const choHieuLuc = hopDong?.TrangThai === "ChoHieuLuc";
  const coTheGiaHan =
    (conHieuLuc || hopDong?.TrangThai === "HetHan") && !hopDong?.HopDongKeTiep;
  const coQuyetToan = Boolean(
    hopDong &&
      (hopDong.NgayKetThucThucTe ||
        hopDong.TrangThai === "DaThanhLy" ||
        hopDong.TrangThai === "DaChuyenPhong")
  );

  return (
    <ProtectedRoute allowedRoles={["ChuTro", "QuanLy"]}>
      {(user) => (
        <div className="min-h-screen bg-slate-50 text-slate-900">
          <QuanLyHeader user={user} />

          <main className="mx-auto max-w-360 space-y-4 px-2.5 py-4 sm:px-5 sm:py-6">
            {/* Thanh điều khiển chính */}
            <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs sm:p-4">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
                  <button
                    type="button"
                    onClick={() => router.push("/chuTro/hopDong")}
                    className="inline-flex w-fit cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-slate-200 bg-slate-50 px-3.5 py-1.5 text-xs font-bold text-slate-700 transition hover:bg-slate-100"
                  >
                    ← Danh sách HĐ
                  </button>

                  {hopDong && (
                    <div className="flex flex-wrap items-center gap-2">
                      <h1 className="text-base font-bold text-slate-900 sm:text-xl">
                        Hợp Đồng #{String(hopDong.MaHDT).padStart(3, "0")}
                      </h1>
                      <span className="rounded-full border border-teal-300 bg-[#00FFCC]/30 px-2.5 py-0.5 text-[11px] font-bold text-slate-900">
                        {nfc(hopDong.TenPhong)} • {nfc(hopDong.TenKhu)}
                      </span>
                      {statusBadge && (
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${statusBadge.cls}`}
                        >
                          {statusBadge.text}
                        </span>
                      )}
                      <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                        Cư trú: {hopDong.SoThanhVienDangO ?? 0}
                        {hopDong.SoNguoiToiDa ? ` / ${hopDong.SoNguoiToiDa}` : ""}{" "}
                        người
                      </span>
                      {Number(hopDong.TongCongNo || 0) > 0 && (
                        <span className="rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold text-rose-700">
                          Còn nợ: {dinhDangTienVN(hopDong.TongCongNo || 0)}đ
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {hopDong && (
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex w-full rounded-xl bg-slate-100 p-1 text-xs sm:w-auto">
                      <button
                        type="button"
                        onClick={() => setTabHienThi("HOP_DONG")}
                        className={`flex-1 cursor-pointer rounded-lg px-3 py-1.5 font-bold transition sm:flex-initial ${
                          tabHienThi === "HOP_DONG"
                            ? "border border-teal-300 bg-[#00FFCC] text-slate-900 shadow-2xs"
                            : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        Hợp đồng & Phụ lục
                      </button>
                      <button
                        type="button"
                        onClick={() => setTabHienThi("HOA_DON")}
                        className={`flex-1 cursor-pointer rounded-lg px-3 py-1.5 font-bold transition sm:flex-initial ${
                          tabHienThi === "HOA_DON"
                            ? "border border-teal-300 bg-[#00FFCC] text-slate-900 shadow-2xs"
                            : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        Hóa đơn kèm theo
                      </button>
                    </div>

                    {laManHinhNho ? (
                      <button
                        type="button"
                        onClick={() =>
                          setCheDoPhongToMobile(
                            cheDoPhongToMobile === "VUA_MAN_HINH"
                              ? "GOC_100"
                              : "VUA_MAN_HINH"
                          )
                        }
                        className="cursor-pointer rounded-xl border border-slate-200 bg-slate-100 px-3 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-200"
                      >
                        {cheDoPhongToMobile === "VUA_MAN_HINH"
                          ? "Phóng to 100%"
                          : "Thu vừa màn hình"}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          setCheDoXem(
                            cheDoXem === "PDF_EMBED"
                              ? "TRUC_TIEP"
                              : "PDF_EMBED"
                          )
                        }
                        className="cursor-pointer rounded-xl border border-slate-200 bg-slate-100 px-3.5 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-200"
                      >
                        {cheDoXem === "PDF_EMBED"
                          ? "Xem trang A4 trực tiếp"
                          : "Xem bằng PDF Viewer"}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={xuLyTaiFilePdf}
                      disabled={dangTaiVe}
                      className="flex-1 cursor-pointer rounded-xl border border-teal-300 bg-[#00FFCC] px-4 py-2 text-center text-xs font-bold text-slate-900 shadow-2xs transition hover:bg-[#00e6b8] disabled:opacity-60 sm:flex-initial"
                    >
                      {dangTaiVe ? "Đang tạo PDF..." : "Tải PDF A4"}
                    </button>
                  </div>
                )}
              </div>

              {/* Dải liên kết chuỗi HĐ & Cụm nút nghiệp vụ V2 */}
              {hopDong && (
                <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-100 pt-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    {hopDong.MaHDTCu && (
                      <Link
                        href={`/chuTro/hopDong/chiTiet?id=${hopDong.MaHDTCu}`}
                        className="rounded-full border border-teal-200 bg-teal-50 px-3 py-1 font-semibold text-teal-800 no-underline hover:bg-teal-100"
                      >
                        ← {getLoaiLienKetText(hopDong.LoaiLienKet)} từ HĐ #
                        {hopDong.MaHDTCu}
                      </Link>
                    )}
                    {hopDong.HopDongKeTiep && (
                      <Link
                        href={`/chuTro/hopDong/chiTiet?id=${hopDong.HopDongKeTiep.MaHDT}`}
                        className="rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 font-semibold text-indigo-800 no-underline hover:bg-indigo-100"
                      >
                        Đã nối tiếp sang HĐ #{hopDong.HopDongKeTiep.MaHDT} (
                        {getLoaiLienKetText(hopDong.HopDongKeTiep.LoaiLienKet)}) →
                      </Link>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {(conHieuLuc || choHieuLuc) && (
                      <button
                        type="button"
                        onClick={() => setNghiepVuTab("THANH_VIEN")}
                        className="cursor-pointer rounded-full border border-teal-300 bg-teal-50 px-3 py-1.5 text-xs font-bold text-teal-900 hover:bg-teal-100"
                      >
                        + / - Người ở ghép
                      </button>
                    )}
                    {coTheGiaHan && (
                      <button
                        type="button"
                        onClick={() => setNghiepVuTab("GIA_HAN")}
                        className="cursor-pointer rounded-full border border-teal-300 bg-[#00FFCC] px-3 py-1.5 text-xs font-bold text-slate-900 hover:bg-[#00e6b8]"
                      >
                        Gia hạn HĐ
                      </button>
                    )}
                    {conHieuLuc && (
                      <>
                        <button
                          type="button"
                          onClick={() => setNghiepVuTab("DOI_DAI_DIEN")}
                          className="cursor-pointer rounded-full border border-orange-200 bg-orange-50 px-3 py-1.5 text-xs font-bold text-orange-800 hover:bg-orange-100"
                        >
                          Đổi đại diện
                        </button>
                        <button
                          type="button"
                          onClick={() => setNghiepVuTab("CHUYEN_PHONG")}
                          className="cursor-pointer rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-800 hover:bg-indigo-100"
                        >
                          Chuyển phòng
                        </button>
                      </>
                    )}
                    {(conHieuLuc ||
                      choHieuLuc ||
                      hopDong.TrangThai === "HetHan") && (
                      <button
                        type="button"
                        onClick={() => setNghiepVuTab("THANH_LY")}
                        className="cursor-pointer rounded-full bg-rose-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-700"
                      >
                        Thanh lý & Cọc
                      </button>
                    )}
                    {!daDong && (
                      <Link
                        href={`/chuTro/hopDong/sua/${hopDong.MaHDT}`}
                        className="rounded-full bg-amber-100 px-3 py-1.5 text-xs font-bold text-amber-800 no-underline hover:bg-amber-200"
                      >
                        Sửa HĐ
                      </Link>
                    )}
                  </div>
                </div>
              )}

              {/* Tóm tắt quyết toán (nếu HĐ đã thanh lý / chuyển phòng) */}
              {hopDong && coQuyetToan && (
                <div className="flex flex-wrap gap-x-6 gap-y-1.5 rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700">
                  <span>
                    Ngày kết thúc thực tế:{" "}
                    <strong className="text-slate-900">
                      {dinhDangNgayVN(hopDong.NgayKetThucThucTe || "")}
                    </strong>
                  </span>
                  <span>
                    Hoàn cọc:{" "}
                    <strong className="text-emerald-700">
                      {dinhDangTienVN(Number(hopDong.SoTienHoanCoc || 0))}đ
                    </strong>
                  </span>
                  <span>
                    Khấu trừ cọc:{" "}
                    <strong className="text-rose-700">
                      {dinhDangTienVN(Number(hopDong.SoTienKhauTruCoc || 0))}đ
                    </strong>
                  </span>
                  {hopDong.LyDoKetThuc && (
                    <span>
                      Lý do:{" "}
                      <strong className="text-slate-900">
                        {hopDong.LyDoKetThuc}
                      </strong>
                    </span>
                  )}
                </div>
              )}
            </div>

            {dangTaiDuLieu ? (
              <div className="flex h-80 flex-col items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-white p-10 text-slate-600 shadow-2xs">
                <div className="h-9 w-9 animate-spin rounded-full border-4 border-[#00FFCC] border-t-teal-700" />
                <p className="text-sm font-semibold">
                  Đang tải chi tiết hợp đồng #{maHDT}...
                </p>
              </div>
            ) : !hopDong ? null : (
              <div
                ref={previewContainerRef}
                className="relative w-full overflow-x-auto rounded-2xl"
              >
                {cheDoXem === "PDF_EMBED" && !laManHinhNho ? (
                  <div className="h-[82vh] w-full overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                    {dangTaoPdf ? (
                      <div className="flex h-full flex-col items-center justify-center gap-3 bg-slate-50 text-slate-700">
                        <div className="h-9 w-9 animate-spin rounded-full border-4 border-[#00FFCC] border-t-teal-700" />
                        <p className="text-sm font-semibold">
                          Đang kết xuất bản xem trước PDF chuẩn khổ giấy A4...
                        </p>
                      </div>
                    ) : pdfBlobUrl ? (
                      <iframe
                        src={pdfBlobUrl}
                        title="Xem chi tiết hợp đồng PDF"
                        className="h-full w-full border-0"
                      />
                    ) : null}
                  </div>
                ) : (
                  <div
                    className="mx-auto flex justify-center overflow-x-auto py-2 sm:py-4"
                    style={{
                      height:
                        tyLeThuPhong < 1
                          ? `${Math.ceil(chieuCaoGiayA4 * tyLeThuPhong) + 24}px`
                          : "auto",
                    }}
                  >
                    <div
                      ref={paperContentRef}
                      style={{
                        width: "210mm",
                        minWidth: "210mm",
                        transform:
                          tyLeThuPhong < 1 ? `scale(${tyLeThuPhong})` : "none",
                        transformOrigin: "top center",
                      }}
                      className="rounded-sm border border-slate-300 bg-white px-[15mm] py-[15mm] pl-[18mm] text-black shadow-xl transition-transform duration-150"
                    >
                      <HopDongA4View
                        hopDong={hopDong}
                        tabHienThi={tabHienThi}
                      />
                    </div>
                  </div>
                )}

                <div className="pointer-events-none fixed top-0 -left-[9999px] w-[177mm] bg-white text-black">
                  <HopDongA4View
                    hopDong={hopDong}
                    tabHienThi={tabHienThi}
                    contractRef={pdfExportRef}
                  />
                </div>
              </div>
            )}
          </main>

          {/* Modal Nghiệp vụ V2 dùng chung */}
          <HopDongNghiepVuModal
            maHDT={nghiepVuTab && hopDong ? hopDong.MaHDT : null}
            initialTab={nghiepVuTab || "THANH_VIEN"}
            onClose={() => setNghiepVuTab(null)}
            onSuccess={taiChiTietHopDong}
          />
        </div>
      )}
    </ProtectedRoute>
  );
}

export default function ChiTietHopDongPage() {
  return (
    <Suspense
      fallback={
        <div className="p-10 text-center text-sm text-slate-500">
          Đang tải trang chi tiết hợp đồng...
        </div>
      }
    >
      <NoiDungChiTietHopDong />
    </Suspense>
  );
}