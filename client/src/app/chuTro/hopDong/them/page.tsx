// client/src/app/chuTro/hopDong/them/page.tsx
"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import FormPageLayout from "@/components/common/FormPageLayout";
import HopDongForm, {
  HopDongFormInitialData,
  ThanhVienForm,
} from "@/components/hopDong/HopDongForm";
import { useAlertModal } from "@/components/common/AlertModalProvider";
import { hopDongService } from "@/services/hopDong.service";
import {
  GiaDienNuocHopDong,
  HopDongCuOption,
  KhachThueOption,
  PhiDichVuItem,
  PhongTaoHopDongOption,
  TaoHopDongPayload,
  TrangThaiTamTru,
} from "@/types/hopDong.type";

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

function NoiDungThemHopDong() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { showSuccess, showError } = useAlertModal();

  const maPhongParam = Number(searchParams.get("maPhong") || 0);
  const maHDTCuParam = Number(searchParams.get("maHDTCu") || 0);
  const tienCocParam = Number(searchParams.get("tienCoc") || 0);
  const maDPParam = Number(searchParams.get("maDP") || 0);

  const [danhSachPhong, setDanhSachPhong] = useState<PhongTaoHopDongOption[]>(
    []
  );
  const [danhSachKhachThue, setDanhSachKhachThue] = useState<KhachThueOption[]>(
    []
  );
  const [danhSachPhiDichVu, setDanhSachPhiDichVu] = useState<PhiDichVuItem[]>(
    []
  );
  const [danhSachHopDongCu, setDanhSachHopDongCu] = useState<HopDongCuOption[]>(
    []
  );
  const [giaDienNuoc, setGiaDienNuoc] = useState<GiaDienNuocHopDong | null>(
    null
  );
  const [giaDienNuocTheoKhu, setGiaDienNuocTheoKhu] = useState<
    Record<number, GiaDienNuocHopDong>
  >({});

  const [initialData, setInitialData] = useState<
    HopDongFormInitialData | undefined
  >(undefined);
  const [dangTaiDuLieu, setDangTaiDuLieu] = useState<boolean>(true);
  const [dangLuu, setDangLuu] = useState<boolean>(false);

  const navigateBack = useCallback(() => {
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
    } else {
      router.push("/chuTro/hopDong");
    }
  }, [router]);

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
        setGiaDienNuoc(data.giaDienNuoc || null);
        setGiaDienNuocTheoKhu(data.giaDienNuocTheoKhu || {});

        const today = dinhDangNgayLocal();

        if (maHDTCuParam > 0) {
          try {
            const hdCu = await hopDongService.xemChiTiet(maHDTCuParam);
            if (!active) return;

            const phongCu = dsPhong.find(
              (p) => Number(p.MaPhong) === Number(hdCu?.MaPhong)
            );

            const ngayKTCu = hdCu?.NgayKT
              ? String(hdCu.NgayKT).slice(0, 10)
              : "";
            const ngayBDGoiY =
              ngayKTCu && ngayKTCu >= today ? congThemNgay(ngayKTCu, 1) : today;
            const ngayKTGoiY = congThemThang(ngayBDGoiY, 12);

            const dsConO = (hdCu?.DanhSachThanhVien || []).filter(
              (tv) => !tv.NgayDi || String(tv.NgayDi).slice(0, 10) > today
            );
            const coDaiDienGoc = dsConO.some((tv) => tv.VaiTro === "DaiDien");

            const tvConO: ThanhVienForm[] = dsConO.map((tv, idx) => ({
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

            const dvKeThua = (hdCu?.DanhSachPhiDichVu || [])
              .filter(
                (dv) =>
                  !dv.TrangThaiDichVu || dv.TrangThaiDichVu === "DangApDung"
              )
              .map((dv) => ({
                MaDV: Number(dv.MaDV ?? dv.MaPDV),
                MaPDV: Number(dv.MaPDV ?? dv.MaDV),
                SoLuong: Math.max(1, Number(dv.SoLuong) || 1),
                DonGiaApDung:
                  dv.DonGiaApDung ?? dv.DonGia ?? dv.Gia ?? undefined,
                CoCheGia: dv.CoCheGia || "CoDinhTheoHD",
                GhiChu: dv.GhiChu || null,
              }));

            const tienCocCu = Number(hdCu?.TienCoc ?? 0);
            const tienCocMoi =
              tienCocParam > 0
                ? tienCocParam
                : Math.max(tienCocCu, Number(phongCu?.Gia ?? 0));

            setInitialData({
              maPhong: Number(hdCu?.MaPhong) || "",
              maHDTCu: maHDTCuParam,
              loaiLienKet: "GiaHan",
              giaPhongThoaThuan: Number(
                hdCu?.GiaPhongThoaThuan ?? phongCu?.Gia ?? 0
              ),
              ngayKy: today,
              ngayBD: ngayBDGoiY,
              ngayKT: ngayKTGoiY,
              tienCoc: tienCocMoi,
              tienCocChuyenTiep: Math.min(tienCocCu, tienCocMoi),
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

        if (maPhongParam > 0) {
          const phongChon = dsPhong.find(
            (p) => Number(p.MaPhong) === maPhongParam
          );
          if (phongChon) {
            setInitialData({
              maPhong: Number(phongChon.MaPhong),
              giaPhongThoaThuan: Number(phongChon.Gia || 0),
              ngayKy: today,
              ngayBD: today,
              ngayKT: congThemThang(today, 12),
              tienCoc:
                tienCocParam > 0 ? tienCocParam : Number(phongChon.Gia || 0),
              chiSoDienBanGiao: Number(phongChon.ChiSoDienGanNhat || 0),
              chiSoNuocBanGiao: Number(phongChon.ChiSoNuocGanNhat || 0),
              maDP: maDPParam > 0 ? maDPParam : null,
            });
          }
        }
      } catch (error: any) {
        if (!active) return;
        showError(error?.message || "Không thể tải dữ liệu để tạo hợp đồng");
        navigateBack();
      } finally {
        if (active) setDangTaiDuLieu(false);
      }
    };

    taiDuLieuBanDau();
    return () => {
      active = false;
    };
  }, [
    navigateBack,
    showError,
    maPhongParam,
    maHDTCuParam,
    tienCocParam,
    maDPParam,
  ]);

  return (
    <FormPageLayout
      allowedRoles={["ChuTro", "QuanLy"]}
      backHref="/chuTro/hopDong"
      backLabel="Quay lại danh sách Hợp đồng"
      title="Lập Hợp Đồng Thuê Phòng Mới"
      subtitle="Thiết lập thông tin phòng, giá thuê thỏa thuận, tiền cọc, chỉ số bàn giao, dịch vụ chụp giá và danh sách cư trú"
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
          giaDienNuoc={giaDienNuoc}
          giaDienNuocTheoKhu={giaDienNuocTheoKhu}
          submitting={dangLuu}
          submitLabel="Tạo Hợp Đồng Mới"
          cancelHref="/chuTro/hopDong"
          onSubmit={async (payload) => {
            setDangLuu(true);
            try {
              const res = await hopDongService.taoHopDong(
                payload as TaoHopDongPayload
              );
              showSuccess(
                res.thongBao || "Lập hợp đồng thuê phòng thành công!",
                "Thành công",
                1.5,
                () => {
                  navigateBack();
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
        <div className="flex min-h-screen items-center justify-center bg-white text-sm font-bold text-slate-500">
          Đang tải trang lập hợp đồng...
        </div>
      }
    >
      <NoiDungThemHopDong />
    </Suspense>
  );
}