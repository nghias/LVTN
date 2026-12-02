// client/src/app/chuTro/hopDong/them/page.tsx
"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import FormPageLayout from "@/components/common/FormPageLayout";
import HopDongForm, {
  ThanhVienForm,
  TrangThaiTamTru,
} from "@/components/hopDong/HopDongForm";
import { useAlertModal } from "@/components/common/AlertModalProvider";
import { hopDongService } from "@/services/hopDong.service";
import { PhiDichVuItem } from "@/types/hopDong.type";

const dinhDangNgayLocal = (date: Date = new Date()): string => {
  const nam = date.getFullYear();
  const thang = String(date.getMonth() + 1).padStart(2, "0");
  const ngay = String(date.getDate()).padStart(2, "0");
  return `${nam}-${thang}-${ngay}`;
};

const congThemNgay = (ymd: string, soNgay: number): string => {
  const [y, m, d] = ymd.slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return dinhDangNgayLocal();
  const dt = new Date(y, m - 1, d + soNgay);
  return dinhDangNgayLocal(dt);
};

const congThemThang = (ymd: string, soThang: number): string => {
  const [y, m, d] = ymd.slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return "";
  const dt = new Date(y, m - 1 + soThang, 1);
  const maxDay = new Date(dt.getFullYear(), dt.getMonth() + 1, 0).getDate();
  dt.setDate(Math.min(d, maxDay));
  return dinhDangNgayLocal(dt);
};

interface InitialHopDongData {
  maPhong?: number | "";
  maHDTCu?: number | "";
  ngayKy?: string;
  ngayBD?: string;
  ngayKT?: string;
  tienCoc?: number;
  chiSoDienBanGiao?: number;
  chiSoNuocBanGiao?: number;
  thanhVienList?: ThanhVienForm[];
  dichVuList?: Array<{ MaDV?: number; MaPDV?: number; SoLuong?: number }>;
}

function NoiDungThemHopDong() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { showSuccess, showError } = useAlertModal();

  const maPhongParam = Number(searchParams.get("maPhong") || 0);
  const maHDTCuParam = Number(searchParams.get("maHDTCu") || 0);
  const tienCocParam = Number(searchParams.get("tienCoc") || 0);

  const [danhSachPhong, setDanhSachPhong] = useState<any[]>([]);
  const [danhSachKhachThue, setDanhSachKhachThue] = useState<any[]>([]);
  const [danhSachPhiDichVu, setDanhSachPhiDichVu] = useState<PhiDichVuItem[]>(
    []
  );
  const [danhSachHopDongCu, setDanhSachHopDongCu] = useState<any[]>([]);
  const [initialData, setInitialData] = useState<
    InitialHopDongData | undefined
  >(undefined);
  const [dangTaiDuLieu, setDangTaiDuLieu] = useState<boolean>(true);
  const [dangLuu, setDangLuu] = useState<boolean>(false);

  useEffect(() => {
    let active = true;

    const taiDuLieuBanDau = async () => {
      setDangTaiDuLieu(true);
      try {
        const data = await hopDongService.layDuLieuTaoMoi();
        if (!active) return;

        const dsPhong = data.danhSachPhong || [];
        const dsKhach = data.danhSachKhachThue || [];
        const dsDichVu = data.danhSachPhiDichVu || [];
        const dsHDCu = data.danhSachHopDongCu || [];

        setDanhSachPhong(dsPhong);
        setDanhSachKhachThue(dsKhach);
        setDanhSachPhiDichVu(dsDichVu);
        setDanhSachHopDongCu(dsHDCu);

        const today = dinhDangNgayLocal();

        // Trường hợp 1: Gia hạn / nối tiếp từ hợp đồng kỳ trước (?maHDTCu=...)
        if (maHDTCuParam > 0) {
          try {
            const hdCu = await hopDongService.xemChiTiet(maHDTCuParam);
            if (!active) return;

            const phongCu = dsPhong.find(
              (p: any) => Number(p.MaPhong) === Number(hdCu?.MaPhong)
            );

            // Gợi ý ngày bắt đầu nối tiếp: nếu HĐ cũ còn hạn >= hôm nay thì bắt đầu từ NgayKT_Cu + 1 ngày
            const ngayKTCu = hdCu?.NgayKT ? String(hdCu.NgayKT).slice(0, 10) : "";
            const ngayBDGoiY =
              ngayKTCu && ngayKTCu >= today ? congThemNgay(ngayKTCu, 1) : today;
            const ngayKTGoiY = congThemThang(ngayBDGoiY, 12);

            const dsConO = (hdCu?.DanhSachThanhVien || []).filter(
              (tv: any) => !tv.NgayDi || String(tv.NgayDi).slice(0, 10) > today
            );
            const coDaiDienGoc = dsConO.some((tv: any) => tv.VaiTro === "DaiDien");

            const tvConO: ThanhVienForm[] = dsConO.map((tv: any, idx: number) => ({
              MaND: Number(tv.MaND),
              VaiTro: coDaiDienGoc
                ? tv.VaiTro === "DaiDien"
                  ? "DaiDien"
                  : "ThanhVien"
                : idx === 0
                  ? "DaiDien"
                  : "ThanhVien",
              TamTru: (tv.TamTru || "ChuaDangKy") as TrangThaiTamTru,
              NgayVao: ngayBDGoiY,
              NgayDi: "",
            }));

            const dvKeThua = (hdCu?.DanhSachPhiDichVu || []).map((dv: any) => ({
              MaDV: Number(dv.MaDV ?? dv.MaPDV),
              MaPDV: Number(dv.MaPDV ?? dv.MaDV),
              SoLuong: Math.max(1, Number(dv.SoLuong) || 1),
            }));

            setInitialData({
              maPhong: Number(hdCu?.MaPhong) || "",
              maHDTCu: maHDTCuParam,
              ngayKy: today,
              ngayBD: ngayBDGoiY,
              ngayKT: ngayKTGoiY,
              tienCoc:
                tienCocParam > 0
                  ? tienCocParam
                  : Number(hdCu?.TienCoc ?? phongCu?.Gia ?? 0),
              chiSoDienBanGiao: Number(
                phongCu?.ChiSoDienGanNhat ??
                  hdCu?.ChiSoBanGiao?.SoDienMoi ??
                  0
              ),
              chiSoNuocBanGiao: Number(
                phongCu?.ChiSoNuocGanNhat ??
                  hdCu?.ChiSoBanGiao?.SoNuocMoi ??
                  0
              ),
              thanhVienList: tvConO,
              dichVuList: dvKeThua,
            });
            return;
          } catch {
            setInitialData({ maHDTCu: maHDTCuParam });
            return;
          }
        }

        // Trường hợp 2: Chuyển sang từ Đặt cọc hoặc danh sách Phòng (?maPhong=...)
        if (maPhongParam > 0) {
          const phongChon = dsPhong.find(
            (p: any) => Number(p.MaPhong) === maPhongParam
          );
          if (phongChon) {
            setInitialData({
              maPhong: Number(phongChon.MaPhong),
              ngayKy: today,
              ngayBD: today,
              ngayKT: congThemThang(today, 12),
              tienCoc:
                tienCocParam > 0 ? tienCocParam : Number(phongChon.Gia || 0),
              chiSoDienBanGiao: Number(phongChon.ChiSoDienGanNhat || 0),
              chiSoNuocBanGiao: Number(phongChon.ChiSoNuocGanNhat || 0),
            });
          }
        }
      } catch (error: any) {
        if (!active) return;
        showError(error?.message || "Không thể tải dữ liệu để tạo hợp đồng");
        router.push("/chuTro/hopDong");
      } finally {
        if (active) setDangTaiDuLieu(false);
      }
    };

    taiDuLieuBanDau();
    return () => {
      active = false;
    };
  }, [router, showError, maPhongParam, maHDTCuParam, tienCocParam]);

  return (
    <FormPageLayout
      allowedRoles={["ChuTro", "QuanLy"]}
      backHref="/chuTro/hopDong"
      backLabel="Quay lại danh sách Hợp đồng"
      title="Lập Hợp Đồng Thuê Phòng Mới"
      subtitle="Thiết lập thông tin phòng, chỉ số bàn giao, tiền cọc, thời hạn thuê, dịch vụ và danh sách người lưu trú"
      maxWidth="max-w-4xl"
      loading={dangTaiDuLieu}
      loadingText="Đang tải danh mục dữ liệu..."
    >
      {() => (
        <HopDongForm
          mode="create"
          initialData={initialData}
          danhSachPhong={danhSachPhong}
          danhSachKhachThue={danhSachKhachThue}
          danhSachPhiDichVu={danhSachPhiDichVu}
          danhSachHopDongCu={danhSachHopDongCu}
          submitting={dangLuu}
          submitLabel="Tạo Hợp Đồng Mới"
          cancelHref="/chuTro/hopDong"
          onSubmit={async (payload) => {
            setDangLuu(true);
            try {
              const res = await hopDongService.taoHopDong(payload);
              showSuccess(
                res.thongBao || "Lập hợp đồng thuê phòng thành công!",
                "Thành công",
                1.5,
                () => {
                  router.push("/chuTro/hopDong");
                }
              );
            } catch (error: any) {
              showError(
                error?.message || "Có lỗi xảy ra khi tạo hợp đồng thuê phòng"
              );
            } finally {
              setDangLuu(false);
            }
          }}
        />
      )}
    </FormPageLayout>
  );
}

export default function ThemHopDongPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-white text-slate-500 text-sm font-bold">
          Đang tải trang lập hợp đồng...
        </div>
      }
    >
      <NoiDungThemHopDong />
    </Suspense>
  );
}