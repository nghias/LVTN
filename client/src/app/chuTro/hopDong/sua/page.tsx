// client/src/app/chuTro/hopDong/sua/[id]/page.tsx
"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import FormPageLayout from "@/components/common/FormPageLayout";
import HopDongForm, {
  ThanhVienForm,
  TrangThaiTamTru,
} from "@/components/hopDong/HopDongForm";
import { useAlertModal } from "@/components/common/AlertModalProvider";
import { hopDongService } from "@/services/hopDong.service";
import { PhiDichVuItem } from "@/types/hopDong.type";

interface SuaHopDongInitialData {
  maPhong?: number | "";
  maHDTCu?: number | "";
  ngayKy?: string;
  ngayBD?: string;
  ngayKT?: string;
  tienCoc?: number;
  trangThai?: string;
  thanhVienList?: ThanhVienForm[];
  dichVuList?: Array<{ MaDV?: number; MaPDV?: number; SoLuong?: number }>;
}

function NoiDungSuaHopDong() {
  const router = useRouter();
  const params = useParams();
  const searchParams = useSearchParams();
  const { showSuccess, showError } = useAlertModal();

  const rawId =
    searchParams.get("id") ||
    searchParams.get("maHDT") ||
    (params?.id as string);
  const parsedId = rawId ? Number(rawId) : NaN;
  const maHDTSua =
    Number.isInteger(parsedId) && parsedId > 0 ? parsedId : null;

  const [danhSachPhong, setDanhSachPhong] = useState<any[]>([]);
  const [danhSachKhachThue, setDanhSachKhachThue] = useState<any[]>([]);
  const [danhSachPhiDichVu, setDanhSachPhiDichVu] = useState<PhiDichVuItem[]>([]);
  const [danhSachHopDongCu, setDanhSachHopDongCu] = useState<any[]>([]);
  const [dangTaiDuLieu, setDangTaiDuLieu] = useState<boolean>(true);
  const [dangLuu, setDangLuu] = useState<boolean>(false);

  const [initialData, setInitialData] = useState<SuaHopDongInitialData>({});

  const [trangThaiGoc, setTrangThaiGoc] = useState<string>("ConHieuLuc");
  const [ngayKyGoc, setNgayKyGoc] = useState<string>("");
  const [ngayBDGoc, setNgayBDGoc] = useState<string>("");
  const [ngayKTGoc, setNgayKTGoc] = useState<string>("");

  useEffect(() => {
    if (!maHDTSua) {
      showError("Không tìm thấy mã hợp đồng cần chỉnh sửa!");
      router.push("/chuTro/hopDong");
      return;
    }

    let active = true;

    const taiDuLieuBanDau = async () => {
      setDangTaiDuLieu(true);
      try {
        const [danhMuc, ct] = await Promise.all([
          hopDongService.layDuLieuTaoMoi(),
          hopDongService.xemChiTiet(maHDTSua),
        ]);

        if (!active) return;

        setDanhSachPhong(danhMuc.danhSachPhong || []);
        setDanhSachKhachThue(danhMuc.danhSachKhachThue || []);
        setDanhSachPhiDichVu(danhMuc.danhSachPhiDichVu || []);
        // Loại bỏ chính hợp đồng đang sửa khỏi danh sách Hợp đồng kỳ trước
        setDanhSachHopDongCu(
          (danhMuc.danhSachHopDongCu || []).filter(
            (hd: any) => Number(hd.MaHDT) !== maHDTSua
          )
        );

        const ngayKTCu = ct.NgayKT ? String(ct.NgayKT).slice(0, 10) : "";
        const ngayBDCu = ct.NgayBD ? String(ct.NgayBD).slice(0, 10) : "";
        const ngayKyCu = ct.NgayKy ? String(ct.NgayKy).slice(0, 10) : "";

        setTrangThaiGoc(ct.TrangThai || "ConHieuLuc");
        setNgayKyGoc(ngayKyCu);
        setNgayBDGoc(ngayBDCu);
        setNgayKTGoc(ngayKTCu);

        setInitialData({
          maPhong: Number(ct.MaPhong),
          maHDTCu: ct.MaHDTCu ? Number(ct.MaHDTCu) : "",
          ngayKy: ngayKyCu,
          ngayBD: ngayBDCu,
          ngayKT: ngayKTCu,
          tienCoc: Number(ct.TienCoc || 0),
          trangThai: ct.TrangThai || "ConHieuLuc",
          thanhVienList: (ct.DanhSachThanhVien || []).map(
            (tv: any): ThanhVienForm => ({
              MaND: Number(tv.MaND),
              VaiTro: tv.VaiTro === "DaiDien" ? "DaiDien" : "ThanhVien",
              TamTru: (tv.TamTru || "ChuaDangKy") as TrangThaiTamTru,
              NgayVao: tv.NgayVao ? String(tv.NgayVao).slice(0, 10) : ngayBDCu,
              NgayDi: tv.NgayDi ? String(tv.NgayDi).slice(0, 10) : "",
            })
          ),
          // Giữ đầy đủ MaDV, MaPDV và SoLuong khớp bảng PhiDichVu / chitietphidichvu
          dichVuList: (ct.DanhSachPhiDichVu || []).map((p: any) => ({
            MaDV: Number(p.MaDV ?? p.MaPDV),
            MaPDV: Number(p.MaPDV ?? p.MaDV),
            SoLuong: Math.max(1, Number(p.SoLuong) || 1),
          })),
        });
      } catch (error: any) {
        if (!active) return;
        showError(error?.message || "Không thể tải thông tin hợp đồng cần sửa");
        router.push("/chuTro/hopDong");
      } finally {
        if (active) setDangTaiDuLieu(false);
      }
    };

    taiDuLieuBanDau();
    return () => {
      active = false;
    };
  }, [maHDTSua, router, showError]);

  return (
    <FormPageLayout
      allowedRoles={["ChuTro", "QuanLy"]}
      backHref="/chuTro/hopDong"
      backLabel="Quay lại danh sách Hợp đồng"
      title={maHDTSua ? `Chỉnh Sửa Hợp Đồng #${maHDTSua}` : "Chỉnh Sửa Hợp Đồng"}
      subtitle="Cập nhật thông tin phòng, tiền cọc, thời hạn thuê, dịch vụ (kèm số lượng) và danh sách người lưu trú"
      maxWidth="max-w-4xl"
      loading={dangTaiDuLieu}
      loadingText="Đang tải thông tin hợp đồng..."
    >
      {() => (
        // Chỉ cần bổ sung prop currentMaHDT={maHDTSua} vào <HopDongForm ... /> trong sua/[id]/page.tsx:
        <HopDongForm
          mode="edit"
          currentMaHDT={maHDTSua}
          initialData={initialData}
          danhSachPhong={danhSachPhong}
          danhSachKhachThue={danhSachKhachThue}
          danhSachPhiDichVu={danhSachPhiDichVu}
          danhSachHopDongCu={danhSachHopDongCu}
          trangThaiGoc={trangThaiGoc}
          ngayKyGoc={ngayKyGoc}
          ngayBDGoc={ngayBDGoc}
          ngayKTGoc={ngayKTGoc}
          submitting={dangLuu}
          submitLabel="Lưu Cập Nhật Hợp Đồng"
          cancelHref="/chuTro/hopDong"
          onSubmit={async (payload) => {
            if (!maHDTSua) return;
            setDangLuu(true);
            try {
              const res = await hopDongService.suaHopDong(maHDTSua, payload);
              showSuccess(
                res.thongBao || "Đã cập nhật hợp đồng thành công!",
                "Thành công",
                1.5,
                () => {
                  router.push("/chuTro/hopDong");
                }
              );
            } catch (error: any) {
              showError(
                error?.message || "Có lỗi xảy ra khi lưu cập nhật hợp đồng"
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

export default function SuaHopDongPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-white text-slate-500 text-sm font-bold">
          Đang tải trang chỉnh sửa hợp đồng...
        </div>
      }
    >
      <NoiDungSuaHopDong />
    </Suspense>
  );
}