// client/src/components/features/hopDong/XoaHopDong.tsx
"use client";

import React, { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { HopDongApiError, hopDongService } from "@/services/hopDong.service";
import {
  HopDongDeleteConflictDetails,
  HopDongItem,
  TrangThaiHopDong,
} from "@/types/hopDong.type";
import { useAlertModal } from "@/components/common/AlertModalProvider";

interface XoaHopDongModalProps {
  hopDongCanXoa: HopDongItem | null;
  onClose: () => void;
  onSuccess: () => void;
}

interface ConflictState {
  message: string;
  suggestedTrangThai: TrangThaiHopDong | null;
  details: HopDongDeleteConflictDetails | null;
}

export default function XoaHopDongModal({
  hopDongCanXoa,
  onClose,
  onSuccess,
}: XoaHopDongModalProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { showSuccess, showError } = useAlertModal();
  const [dangXoa, setDangXoa] = useState<boolean>(false);
  const [dangChuyenTrangThai, setDangChuyenTrangThai] =
    useState<boolean>(false);
  const [conflictState, setConflictState] = useState<ConflictState | null>(
    null
  );

  const basePath = pathname?.startsWith("/quanLy/")
    ? "/quanLy/hopDong"
    : "/chuTro/hopDong";

  useEffect(() => {
    setConflictState(null);
    setDangXoa(false);
    setDangChuyenTrangThai(false);
  }, [hopDongCanXoa?.MaHDT]);

  if (!hopDongCanXoa) return null;

  const xuLyXacNhanXoa = async () => {
    setDangXoa(true);
    setConflictState(null);
    try {
      const res = await hopDongService.xoaHopDong(hopDongCanXoa.MaHDT);
      showSuccess(
        res.thongBao || "Đã xóa hợp đồng thành công!",
        "Thành công",
        1.4
      );
      onSuccess();
      onClose();
    } catch (error: unknown) {
      if (
        error instanceof HopDongApiError &&
        error.status === 409 &&
        error.code === "REFERENTIAL_CONFLICT"
      ) {
        setConflictState({
          message: error.message,
          suggestedTrangThai: error.suggestedTrangThai ?? null,
          details: error.details ?? null,
        });
        return;
      }
      showError(
        error instanceof Error ? error.message : "Không thể xóa hợp đồng này."
      );
    } finally {
      setDangXoa(false);
    }
  };

  const xuLyChuyenSangDaHuy = async () => {
    setDangChuyenTrangThai(true);
    try {
      const ct = await hopDongService.xemChiTiet(hopDongCanXoa.MaHDT);
      const res = await hopDongService.suaHopDong(hopDongCanXoa.MaHDT, {
        MaPhong: Number(ct.MaPhong),
        MaHDTCu: ct.MaHDTCu ? Number(ct.MaHDTCu) : null,
        GiaPhongThoaThuan: Number(ct.GiaPhongThoaThuan ?? ct.GiaPhong ?? 0),
        NgayBD: String(ct.NgayBD).slice(0, 10),
        NgayKT: String(ct.NgayKT).slice(0, 10),
        NgayKy: String(ct.NgayKy).slice(0, 10),
        TienCoc: Number(ct.TienCoc || 0),
        TienCocChuyenTiep: Number(ct.TienCocChuyenTiep || 0),
        TrangThai: "DaHuy",
        DanhSachThanhVien: (ct.DanhSachThanhVien || []).map((tv) => ({
          MaCTHDT: tv.MaCTHDT,
          MaND: Number(tv.MaND),
          NgayVao: tv.NgayVao
            ? String(tv.NgayVao).slice(0, 10)
            : String(ct.NgayBD).slice(0, 10),
          NgayDi: tv.NgayDi ? String(tv.NgayDi).slice(0, 10) : null,
          VaiTro: tv.VaiTro === "DaiDien" ? "DaiDien" : "ThanhVien",
        })),
        DanhSachDichVu: (ct.DanhSachPhiDichVu || []).map((dv) => ({
          MaDV: Number(dv.MaDV ?? dv.MaPDV),
          SoLuong: Math.max(1, Number(dv.SoLuong) || 1),
          DonGiaApDung: Number(dv.DonGiaApDung ?? dv.DonGia ?? dv.Gia ?? 0),
          CoCheGia: dv.CoCheGia || "CoDinhTheoHD",
          GhiChu: dv.GhiChu || null,
        })),
      });
      showSuccess(
        res.thongBao ||
          `Đã chuyển Hợp đồng #${hopDongCanXoa.MaHDT} sang trạng thái Đã hủy!`,
        "Thành công",
        1.5
      );
      onSuccess();
      onClose();
    } catch (error: unknown) {
      showError(
        error instanceof Error
          ? error.message
          : "Không thể chuyển trạng thái hợp đồng sang Đã hủy."
      );
    } finally {
      setDangChuyenTrangThai(false);
    }
  };

  const xuLyDiToiThanhLy = () => {
    const id = hopDongCanXoa.MaHDT;
    onClose();
    router.push(`${basePath}/nghiepVu/${id}?tab=THANH_LY`);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[1px]">
      <div className="w-full max-w-md rounded-2xl border border-teal-200 bg-white p-6 shadow-2xl">
        <div className="mb-4 flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-lg font-bold text-rose-600">
            !
          </div>
          <div>
            <h3 className="text-lg font-bold text-slate-900">
              {conflictState
                ? "Không Thể Xóa Hẳn Hợp Đồng"
                : "Xác Nhận Xóa Hợp Đồng"}
            </h3>
            <p className="text-xs text-slate-500">
              {conflictState
                ? "Hợp đồng đã phát sinh dữ liệu liên quan cần bảo toàn"
                : "Chỉ áp dụng cho hợp đồng nháp chưa phát sinh dữ liệu liên kết"}
            </p>
          </div>
        </div>

        <div className="mb-4 rounded-xl border border-teal-200 bg-teal-50/50 p-4 text-sm text-slate-900">
          <p className="mb-1">
            Mã hợp đồng:{" "}
            <strong className="text-teal-800">
              #{String(hopDongCanXoa.MaHDT).padStart(3, "0")}
            </strong>
          </p>
          <p className="mb-1">
            Phòng thuê: <strong>{hopDongCanXoa.TenPhong}</strong> (
            {hopDongCanXoa.TenKhu})
          </p>
          <p>
            Người đại diện:{" "}
            <strong>{hopDongCanXoa.TenDaiDien || "Chưa cập nhật"}</strong>
          </p>
        </div>

        {conflictState ? (
          <div className="mb-5 space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-950">
            <p className="font-semibold leading-relaxed">
              {conflictState.message}
            </p>
            {conflictState.details && (
              <ul className="list-disc space-y-1 pl-4 text-amber-900">
                {conflictState.details.soHopDongNoiTiep > 0 && (
                  <li>
                    Hợp đồng nối tiếp:{" "}
                    <strong>{conflictState.details.soHopDongNoiTiep}</strong>
                  </li>
                )}
                {conflictState.details.soHoaDon > 0 && (
                  <li>
                    Hóa đơn đã phát sinh:{" "}
                    <strong>{conflictState.details.soHoaDon}</strong>
                  </li>
                )}
                {conflictState.details.soDatPhong > 0 && (
                  <li>
                    Đơn đặt cọc liên kết:{" "}
                    <strong>{conflictState.details.soDatPhong}</strong>
                  </li>
                )}
                {conflictState.details.soHoSoTamTruDaPhatSinh > 0 && (
                  <li>
                    Hồ sơ tạm trú đã khai báo:{" "}
                    <strong>
                      {conflictState.details.soHoSoTamTruDaPhatSinh}
                    </strong>
                  </li>
                )}
              </ul>
            )}
          </div>
        ) : (
          <div className="mb-6 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            Lưu ý: Chỉ hợp đồng trắng (chưa phát sinh hóa đơn, chưa có hợp đồng
            nối tiếp, không gắn đơn đặt cọc và chưa khai báo tạm trú) mới được
            xóa hẳn. Nếu đã phát sinh giao dịch, hãy dùng{" "}
            <strong>Nghiệp vụ → Thanh lý & Cọc</strong> hoặc chuyển sang{" "}
            <strong>Đã hủy</strong>.
          </div>
        )}

        <div className="flex flex-wrap justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            disabled={dangXoa || dangChuyenTrangThai}
            className="cursor-pointer rounded-full border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
          >
            {conflictState ? "Đóng" : "Hủy"}
          </button>

          {!conflictState ? (
            <button
              type="button"
              onClick={xuLyXacNhanXoa}
              disabled={dangXoa}
              className="cursor-pointer rounded-full bg-rose-600 px-5 py-2 text-xs font-bold text-white shadow-xs hover:bg-rose-700 disabled:opacity-50"
            >
              {dangXoa ? "Đang kiểm tra & xóa..." : "Xác nhận xóa"}
            </button>
          ) : conflictState.suggestedTrangThai === "DaThanhLy" ? (
            <button
              type="button"
              onClick={xuLyDiToiThanhLy}
              className="cursor-pointer rounded-full border border-teal-300 bg-[#00FFCC] px-4 py-2 text-xs font-bold text-slate-900 hover:bg-[#00e6b8]"
            >
              Đi tới Thanh lý & Cọc →
            </button>
          ) : conflictState.suggestedTrangThai === "DaHuy" ? (
            <button
              type="button"
              onClick={xuLyChuyenSangDaHuy}
              disabled={dangChuyenTrangThai}
              className="cursor-pointer rounded-full border border-teal-300 bg-[#00FFCC] px-4 py-2 text-xs font-bold text-slate-900 hover:bg-[#00e6b8] disabled:opacity-50"
            >
              {dangChuyenTrangThai
                ? "Đang chuyển trạng thái..."
                : "Chuyển sang Đã hủy"}
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}