// client/src/app/chuTro/hopDong/sua/[id]/page.tsx
"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import FormPageLayout from "@/components/common/FormPageLayout";
import HopDongForm, {
  HopDongFormInitialData,
  ThanhVienForm,
  TrangThaiTamTru,
} from "@/components/hopDong/HopDongForm";
import { useAlertModal } from "@/components/common/AlertModalProvider";
import { hopDongService } from "@/services/hopDong.service";
import {
  GiaDienNuocHopDong,
  HopDongCuOption,
  KhachThueOption,
  PhiDichVuItem,
  PhongTaoHopDongOption,
  SuaHopDongPayload,
} from "@/types/hopDong.type";

const CLOSED_CONTRACT_STATUSES = [
  "HetHan",
  "DaThanhLy",
  "DaChuyenPhong",
  "DaHuy",
];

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

  const [dangTaiDuLieu, setDangTaiDuLieu] = useState<boolean>(true);
  const [dangLuu, setDangLuu] = useState<boolean>(false);
  const [initialData, setInitialData] = useState<HopDongFormInitialData>({});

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

        const dsPhongMerged = [...(danhMuc.danhSachPhong || [])];
        if (
          !dsPhongMerged.some((p) => Number(p.MaPhong) === Number(ct.MaPhong))
        ) {
          dsPhongMerged.unshift({
            MaPhong: Number(ct.MaPhong),
            MaKhu: Number(ct.MaKhu),
            TenPhong: ct.TenPhong,
            DienTich: Number(ct.DienTich || 0),
            Gia: Number(ct.GiaPhongHienTai ?? ct.GiaPhongThoaThuan ?? 0),
            SoNguoiToiDa: Number(ct.SoNguoiToiDa || 1),
            TrangThai: ct.TrangThaiPhong,
            TenKhu: ct.TenKhu,
            DiaChi: ct.DiaChiKhuTro || "",
            ChiSoDienGanNhat: 0,
            ChiSoNuocGanNhat: 0,
          });
        }

        const dsKhachMerged = [...(danhMuc.danhSachKhachThue || [])];
        const khachIdSet = new Set(dsKhachMerged.map((k) => Number(k.MaND)));
        for (const tv of ct.DanhSachThanhVien || []) {
          if (!khachIdSet.has(Number(tv.MaND))) {
            dsKhachMerged.push({
              MaND: Number(tv.MaND),
              TenTK: tv.TenTK || tv.HoTen,
              HoTen: tv.HoTen,
              SDT: tv.SDT || null,
              CCCD: tv.CCCD || null,
            });
            khachIdSet.add(Number(tv.MaND));
          }
        }

        const dsDVMerged = [...(danhMuc.danhSachPhiDichVu || [])];
        const dvIdSet = new Set(
          dsDVMerged.map((d) => Number(d.MaDV ?? d.MaPDV))
        );
        for (const dv of ct.DanhSachPhiDichVu || []) {
          const id = Number(dv.MaDV ?? dv.MaPDV);
          if (!dvIdSet.has(id)) {
            dsDVMerged.push({
              ...dv,
              MaDV: id,
              MaPDV: id,
              TenDV: dv.TenDV || dv.TenPDV,
              TenPDV: dv.TenPDV || dv.TenDV,
              Gia: Number(dv.DonGiaDanhMuc ?? dv.DonGiaApDung ?? dv.Gia ?? 0),
            });
            dvIdSet.add(id);
          }
        }

        setDanhSachPhong(dsPhongMerged);
        setDanhSachKhachThue(dsKhachMerged);
        setDanhSachPhiDichVu(dsDVMerged);
        setDanhSachHopDongCu(
          (danhMuc.danhSachHopDongCu || []).filter(
            (hd) => Number(hd.MaHDT) !== maHDTSua
          )
        );
        setGiaDienNuoc(ct.GiaDienNuoc || danhMuc.giaDienNuoc || null);
        setGiaDienNuocTheoKhu(danhMuc.giaDienNuocTheoKhu || {});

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
          loaiLienKet: ct.LoaiLienKet,
          giaPhongThoaThuan: Number(ct.GiaPhongThoaThuan ?? ct.GiaPhong ?? 0),
          ngayKy: ngayKyCu,
          ngayBD: ngayBDCu,
          ngayKT: ngayKTCu,
          tienCoc: Number(ct.TienCoc || 0),
          tienCocChuyenTiep: Number(ct.TienCocChuyenTiep || 0),
          trangThai: ct.TrangThai || "ConHieuLuc",
          thanhVienList: (ct.DanhSachThanhVien || []).map(
            (tv): ThanhVienForm => ({
              MaCTHDT: tv.MaCTHDT,
              MaND: Number(tv.MaND),
              VaiTro: tv.VaiTro === "DaiDien" ? "DaiDien" : "ThanhVien",
              TamTru: (tv.TamTru || "ChuaDangKy") as TrangThaiTamTru,
              NgayVao: tv.NgayVao ? String(tv.NgayVao).slice(0, 10) : ngayBDCu,
              NgayDi: tv.NgayDi ? String(tv.NgayDi).slice(0, 10) : "",
            })
          ),
          dichVuList: (ct.DanhSachPhiDichVu || []).map((p) => ({
            MaDV: Number(p.MaDV ?? p.MaPDV),
            MaPDV: Number(p.MaPDV ?? p.MaDV),
            SoLuong: Math.max(1, Number(p.SoLuong) || 1),
            DonGiaApDung:
              p.DonGiaApDung !== undefined && p.DonGiaApDung !== null
                ? Number(p.DonGiaApDung)
                : Number(p.Gia ?? p.DonGia ?? 0),
            CoCheGia: p.CoCheGia || "CoDinhTheoHD",
            GhiChu: p.GhiChu || null,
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

  const laHopDongDaDong = CLOSED_CONTRACT_STATUSES.includes(trangThaiGoc);

  return (
    <FormPageLayout
      allowedRoles={["ChuTro", "QuanLy"]}
      backHref="/chuTro/hopDong"
      backLabel="Quay lại danh sách Hợp đồng"
      title={maHDTSua ? `Chỉnh Sửa Hợp Đồng #${maHDTSua}` : "Chỉnh Sửa Hợp Đồng"}
      subtitle="Cập nhật giá thuê thỏa thuận, tiền cọc, thời hạn, dịch vụ chụp giá và danh sách cư trú"
      maxWidth="max-w-4xl"
      loading={dangTaiDuLieu}
      loadingText="Đang tải thông tin hợp đồng..."
    >
      {() =>
        laHopDongDaDong ? (
          <div className="bg-white border border-amber-200 rounded-3xl p-6 sm:p-8 shadow-xs space-y-4">
            <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 text-sm text-amber-900">
              <p className="font-semibold">
                Hợp đồng #{maHDTSua} đã ở trạng thái &quot;{trangThaiGoc}&quot;
                nên không thể chỉnh sửa chứng từ đã đóng.
              </p>
              <p className="text-xs text-amber-800 mt-1">
                Để đảm bảo toàn vẹn lịch sử hóa đơn, tiền cọc và hồ sơ tạm trú
                trên qltro_v2, hệ thống khóa chỉnh sửa đối với hợp đồng đã hết
                hạn, thanh lý, chuyển phòng hoặc đã hủy.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link
                href="/chuTro/hopDong"
                className="px-4 py-2 rounded-full bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition"
              >
                Quay lại danh sách Hợp đồng
              </Link>
              {trangThaiGoc === "HetHan" && maHDTSua && (
                <Link
                  href={`/chuTro/hopDong/them?maHDTCu=${maHDTSua}`}
                  className="px-4 py-2 rounded-full bg-[#00FFCC] text-slate-900 text-xs font-semibold hover:bg-[#00e6b8] transition"
                >
                  Lập hợp đồng gia hạn nối tiếp
                </Link>
              )}
            </div>
          </div>
        ) : (
          <HopDongForm
            mode="edit"
            currentMaHDT={maHDTSua}
            initialData={initialData}
            danhSachPhong={danhSachPhong}
            danhSachKhachThue={danhSachKhachThue}
            danhSachPhiDichVu={danhSachPhiDichVu}
            danhSachHopDongCu={danhSachHopDongCu}
            giaDienNuoc={giaDienNuoc}
            giaDienNuocTheoKhu={giaDienNuocTheoKhu}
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
                const res = await hopDongService.suaHopDong(
                  maHDTSua,
                  payload as SuaHopDongPayload
                );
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
        )
      }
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