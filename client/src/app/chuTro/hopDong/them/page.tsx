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

const dinhDangNgayHomNay = (): string => {
  const now = new Date();
  const nam = now.getFullYear();
  const thang = String(now.getMonth() + 1).padStart(2, "0");
  const ngay = String(now.getDate()).padStart(2, "0");
  return `${nam}-${thang}-${ngay}`;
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

        const today = dinhDangNgayHomNay();

        // Trường hợp 1: Tạo nối tiếp / gia hạn từ hợp đồng kỳ trước (?maHDTCu=...)
        if (maHDTCuParam > 0) {
          try {
            const hdCu = await hopDongService.xemChiTiet(maHDTCuParam);
            if (!active) return;

            const phongCu = dsPhong.find(
              (p: any) => Number(p.MaPhong) === Number(hdCu?.MaPhong)
            );
            const tvConO = (hdCu?.DanhSachThanhVien || [])
              .filter((tv: any) => !tv.NgayDi)
              .map(
                (tv: any, idx: number): ThanhVienForm => ({
                  MaND: Number(tv.MaND),
                  VaiTro:
                    tv.VaiTro === "DaiDien" || idx === 0
                      ? "DaiDien"
                      : "ThanhVien",
                  TamTru: (tv.TamTru || "ChuaDangKy") as TrangThaiTamTru,
                  NgayVao: today,
                  NgayDi: "",
                })
              );

            const dvKeThua = (hdCu?.DanhSachPhiDichVu || []).map((dv: any) => ({
              MaDV: Number(dv.MaDV ?? dv.MaPDV),
              MaPDV: Number(dv.MaPDV ?? dv.MaDV),
              SoLuong: Math.max(1, Number(dv.SoLuong) || 1),
            }));

            setInitialData({
              maPhong: Number(hdCu?.MaPhong) || "",
              maHDTCu: maHDTCuParam,
              ngayKy: today,
              ngayBD: today,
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
            // Nếu không tải được chi tiết HĐ cũ thì fallback về form trống có gắn maHDTCu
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