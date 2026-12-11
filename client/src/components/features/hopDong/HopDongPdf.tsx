// client/src/components/features/hopDong/HopDongPdf.tsx
"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  ChiTietHopDongFull,
  PhiDichVuItem,
  ThanhVienHopDong,
} from "@/types/hopDong.type";
import {
  dinhDangNgayVN,
  dinhDangTienVN,
  docSoTienThanhChu,
  tinhSoThangThue,
} from "@/utils/soThanhChu.util";

const nfc = (val?: string | number | null, fallback = ""): string => {
  if (val === null || val === undefined || val === "") return fallback;
  return String(val).normalize("NFC").trim();
};

const safeNgayVN = (
  dateStr?: string | null,
  fallback = "....../....../............"
): string => {
  if (!dateStr) return fallback;
  const clean = String(dateStr).slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
    const [y, m, d] = clean.split("-");
    return `${d}/${m}/${y}`;
  }
  const formatted = dinhDangNgayVN(dateStr);
  if (!formatted || formatted.includes("NaN") || formatted.includes("Invalid")) {
    return fallback;
  }
  return formatted;
};

const safeNgaySinhVN = (
  val?: string | number | null,
  fallback = "............"
): string => {
  if (val === null || val === undefined || val === "") return fallback;
  const str = String(val).trim();
  if (!str) return fallback;
  const ymd = str.slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(ymd)) {
    const [y, m, d] = ymd.split("-");
    return `${d}/${m}/${y}`;
  }
  if (/^\d{4}$/.test(str)) {
    return str;
  }
  return safeNgayVN(str, fallback);
};

const parseYMD = (raw?: string | null) => {
  const clean = String(raw || "").slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
    const [y, m, d] = clean.split("-");
    return { ngay: d, thang: m, nam: y };
  }
  const now = new Date();
  return {
    ngay: String(now.getDate()).padStart(2, "0"),
    thang: String(now.getMonth() + 1).padStart(2, "0"),
    nam: String(now.getFullYear()),
  };
};

const laDaDangKyTamTru = (tt?: string | null) =>
  tt === "DaDangKy" || tt === "DaGiaHan";

const laDaXoaTamTru = (tt?: string | null) => tt === "DaHuyTamTru";

const tenLoaiLienKet = (loai?: string | null) => {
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

interface HopDongA4ViewProps {
  hopDong: ChiTietHopDongFull;
  maNDDungTen?: number | null;
  tabHienThi?: "HOP_DONG" | "HOA_DON";
  contractRef?: React.RefObject<HTMLDivElement | null>;
}

export function HopDongA4View({
  hopDong,
  maNDDungTen = null,
  tabHienThi = "HOP_DONG",
  contractRef,
}: HopDongA4ViewProps) {
  const { ngay: ngayKyStr, thang: thangKyStr, nam: namKyStr } = parseYMD(
    hopDong.NgayKy || hopDong.NgayBD
  );
  const { nam: namKyCuStr } = parseYMD(
    hopDong.NgayKyHopDongCu || hopDong.NgayKy || hopDong.NgayBD
  );

  const giaPhongThoaThuan = Number(
    hopDong.GiaPhongThoaThuan ?? hopDong.GiaPhong ?? 0
  );
  const tienCoc = Number(hopDong.TienCoc || 0);
  const tienCocChuyenTiep = Number(hopDong.TienCocChuyenTiep || 0);
  const tienCocThuThem = Math.max(0, tienCoc - tienCocChuyenTiep);
  const soNguoiToiDa = Math.max(
    1,
    Number(hopDong.SoNguoiToiDa || 0) ||
      Math.max(2, (hopDong.DanhSachThanhVien || []).length)
  );

  const danhSachTVGoc = Array.isArray(hopDong.DanhSachThanhVien)
    ? hopDong.DanhSachThanhVien
    : [];
  const thanhVienCungPhong = Array.isArray(hopDong.ThanhVienCungPhong)
    ? hopDong.ThanhVienCungPhong
    : [];

  const tatCaThanhVien =
    danhSachTVGoc.length > 0 ? danhSachTVGoc : thanhVienCungPhong;

  const nguoiDaiDien: ThanhVienHopDong =
    tatCaThanhVien.find((tv) => tv.MaND === maNDDungTen) ||
    tatCaThanhVien.find((tv) => tv.VaiTro === "DaiDien" && !tv.NgayDi) ||
    tatCaThanhVien.find((tv) => tv.VaiTro === "DaiDien") ||
    tatCaThanhVien[0] || {
      MaCTHDT: 0,
      MaND: 0,
      HoTen: "................................................",
      CCCD: "................................",
      NgayCap: null,
      NoiCap: null,
      NamSinh: null,
      SDT: "................................",
      Email: "................................",
      DiaChi: "................................................",
      NgayVao: hopDong.NgayBD,
      NgayDi: null,
      VaiTro: "DaiDien",
      TamTru: "ChuaDangKy",
    };

  const danhSachBangThanhVien = [...tatCaThanhVien];
  while (danhSachBangThanhVien.length < 5) {
    danhSachBangThanhVien.push({
      MaCTHDT: -danhSachBangThanhVien.length - 1,
      MaND: -danhSachBangThanhVien.length - 1,
      HoTen: "",
      CCCD: "",
      NgayCap: null,
      NoiCap: null,
      NamSinh: null,
      SDT: "",
      Email: "",
      DiaChi: "",
      NgayVao: "",
      NgayDi: null,
      VaiTro: "ThanhVien",
      TamTru: "ChuaDangKy",
    });
  }

  const danhSachTienIch = Array.isArray(hopDong.DanhSachTienIch)
    ? hopDong.DanhSachTienIch
    : [];
  const danhSachPhiDV: PhiDichVuItem[] = Array.isArray(
    hopDong.DanhSachPhiDichVu
  )
    ? hopDong.DanhSachPhiDichVu
    : [];

  const coTienIch = (tuKhoa: string) =>
    danhSachTienIch.some((ti) =>
      nfc(ti?.TenTI).toLowerCase().includes(tuKhoa.toLowerCase())
    );

  const layMaDV = (dv?: PhiDichVuItem) => Number(dv?.MaDV ?? dv?.MaPDV ?? 0);
  const layTenDV = (dv?: PhiDichVuItem) => nfc(dv?.TenDV || dv?.TenPDV);
  const layDonGiaDV = (dv?: PhiDichVuItem) =>
    Number(dv?.DonGiaApDung ?? dv?.DonGia ?? dv?.Gia ?? 0);
  const laySoLuongDV = (dv?: PhiDichVuItem) => Number(dv?.SoLuong ?? 1);
  const layCoCheLabel = (dv?: PhiDichVuItem) =>
    dv?.CoCheGia === "TheoBangGiaChung" ? "Theo bảng giá chung" : "Cố định HĐ";

  const timPhiDichVu = (tuKhoa: string) =>
    danhSachPhiDV.find((p) =>
      layTenDV(p).toLowerCase().includes(tuKhoa.toLowerCase())
    );

  const phiWifi =
    timPhiDichVu("wifi") || timPhiDichVu("internet") || timPhiDichVu("mạng");
  const phiRac = timPhiDichVu("rác");
  const phiGiuXe = timPhiDichVu("xe");
  const phiVeSinh = timPhiDichVu("vệ sinh") || timPhiDichVu("chiếu sáng");

  const maDVMacDinh = new Set(
    [phiWifi, phiRac, phiGiuXe, phiVeSinh]
      .filter((dv): dv is PhiDichVuItem => Boolean(dv))
      .map((dv) => layMaDV(dv))
  );
  const phiDichVuBoSung = danhSachPhiDV.filter((dv) => {
    const id = layMaDV(dv);
    const tenLower = layTenDV(dv).toLowerCase();
    return (
      !maDVMacDinh.has(id) &&
      !tenLower.includes("tiền điện") &&
      !tenLower.includes("tiền nước")
    );
  });

  const tongSoTheTu = tatCaThanhVien.reduce(
    (sum, tv) => sum + Number(tv?.SoLuongThe || 0),
    0
  );

  const giaDien = Number(hopDong.GiaDienNuoc?.GiaDien ?? 0);
  const giaNuoc = Number(hopDong.GiaDienNuoc?.GiaNuoc ?? 0);
  const soDienCuBanGiao = Number(hopDong.ChiSoBanGiao?.SoDienCu ?? 0);
  const soDienMoiBanGiao = Number(
    hopDong.ChiSoBanGiao?.SoDienMoi ?? soDienCuBanGiao
  );
  const soNuocCuBanGiao = Number(hopDong.ChiSoBanGiao?.SoNuocCu ?? 0);
  const soNuocMoiBanGiao = Number(
    hopDong.ChiSoBanGiao?.SoNuocMoi ?? soNuocCuBanGiao
  );
  const ngayGhiChiSo =
    hopDong.ChiSoBanGiao?.NgayGhi || hopDong.NgayKy || hopDong.NgayBD;

  const hd = hopDong.HoaDonMoiNhat;
  const hdDate = parseYMD(hd?.NgayTinh || hopDong.NgayKy || hopDong.NgayBD);
  const thangHoaDon = hdDate.thang;
  const namHoaDon = hdDate.nam;

  const tienPhongHD = hd
    ? Number(hd.TienPhong ?? giaPhongThoaThuan)
    : giaPhongThoaThuan;
  const cSoDienCu = hd ? Number(hd.SoDienCu) : soDienCuBanGiao;
  const cSoDienMoi = hd ? Number(hd.SoDienMoi) : soDienMoiBanGiao;
  const tieuThuDien = Math.max(0, cSoDienMoi - cSoDienCu);
  const giaDienApDung = hd ? Number(hd.GiaDien) : giaDien;
  const thanhTienDien = hd ? Number(hd.TienDien) : tieuThuDien * giaDienApDung;

  const cSoNuocCu = hd ? Number(hd.SoNuocCu) : soNuocCuBanGiao;
  const cSoNuocMoi = hd ? Number(hd.SoNuocMoi) : soNuocMoiBanGiao;
  const tieuThuNuoc = Math.max(0, cSoNuocMoi - cSoNuocCu);
  const giaNuocApDung = hd ? Number(hd.GiaNuoc) : giaNuoc;
  const thanhTienNuoc = hd ? Number(hd.TienNuoc) : tieuThuNuoc * giaNuocApDung;

  const tongPhiDichVuDuKien = danhSachPhiDV.reduce(
    (sum, p) => sum + layDonGiaDV(p) * laySoLuongDV(p),
    0
  );
  const tienPhuPhiHD = hd ? Number(hd.TienPhuPhi || 0) : tongPhiDichVuDuKien;
  const tienPhatSinhHD = hd ? Number(hd.TienPhatSinh || 0) : 0;

  const tongCongHoaDon = hd
    ? Number(hd.TongTien)
    : tienPhongHD +
      thanhTienDien +
      thanhTienNuoc +
      tienPhuPhiHD +
      tienPhatSinhHD;

  const soDongPhuLucII = Math.max(4, tatCaThanhVien.length);
  const coQuyetToan = Boolean(
    hopDong.NgayKetThucThucTe ||
      hopDong.TrangThai === "DaThanhLy" ||
      hopDong.TrangThai === "DaChuyenPhong"
  );

  return (
    <div ref={contractRef} className="a4-contract-root">
      <style>{`
        img { display: inline-block; }
        .a4-contract-root,
        .a4-contract-root * {
          font-family: "Times New Roman", Times, serif !important;
          font-variant-ligatures: none;
          -webkit-font-smoothing: antialiased;
          letter-spacing: normal !important;
        }
        .a4-contract-root {
          font-size: 12pt;
          line-height: 1.45;
          color: #000000;
          text-align: justify;
          width: 100%;
          box-sizing: border-box;
        }
        .a4-contract-root p,
        .a4-contract-root .clause-item {
          margin: 0 0 4px 0;
          padding-bottom: 2px;
          text-align: justify;
          page-break-inside: avoid !important;
          break-inside: avoid !important;
        }
        .a4-contract-root .section-title {
          font-weight: bold;
          margin-top: 10px;
          margin-bottom: 4px;
          padding-bottom: 2px;
          text-align: left;
          page-break-after: avoid !important;
          break-after: avoid !important;
          page-break-inside: avoid !important;
          break-inside: avoid !important;
        }
        .a4-contract-root .sub-clause {
          padding-left: 14px;
          padding-bottom: 2px;
          margin-bottom: 4px;
          text-align: justify;
          page-break-inside: avoid !important;
          break-inside: avoid !important;
        }
        .a4-contract-root table.contract-table {
          width: 100%;
          border-collapse: collapse;
          table-layout: fixed;
          margin: 8px 0 12px 0;
        }
        .a4-contract-root table.contract-table th {
          border: 1px solid #000000;
          background-color: transparent;
          font-weight: bold;
          text-align: center;
          vertical-align: middle;
          padding: 8px 5px 10px 5px;
          font-size: 10.5pt;
          line-height: 1.4;
          word-wrap: break-word;
          overflow-wrap: break-word;
        }
        .a4-contract-root table.contract-table td {
          border: 1px solid #000000;
          padding: 7px 5px 9px 5px;
          font-size: 10.5pt;
          line-height: 1.45;
          vertical-align: middle;
          word-wrap: break-word;
          overflow-wrap: break-word;
          text-align: left;
        }
        .a4-contract-root tr,
        .a4-contract-root .avoid-break {
          page-break-inside: avoid !important;
          break-inside: avoid !important;
        }
        .a4-contract-root .page-break {
          page-break-before: always !important;
          break-before: page !important;
        }
        .a4-contract-root table.no-border,
        .a4-contract-root table.no-border td {
          border: none !important;
        }
        @media print {
          @page {
            size: A4 portrait;
            margin: 15mm 15mm 15mm 18mm;
          }
        }
      `}</style>

      {tabHienThi === "HOP_DONG" ? (
        <div>
          {/* QUỐC HIỆU & TIÊU NGỮ */}
          <div
            className="avoid-break"
            style={{ textAlign: "center", marginBottom: "12px" }}
          >
            <div style={{ fontWeight: "bold", fontSize: "12.5pt" }}>
              CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
            </div>
            <div
              style={{
                fontWeight: "bold",
                fontSize: "12.5pt",
                display: "inline-block",
                borderBottom: "1px solid #000",
                paddingBottom: "3px",
                marginBottom: "8px",
              }}
            >
              Độc lập - Tự do - Hạnh phúc
            </div>
            <div
              style={{
                fontWeight: "bold",
                fontSize: "15.5pt",
                marginTop: "4px",
              }}
            >
              HỢP ĐỒNG THUÊ PHÒNG TRỌ
            </div>
            <div style={{ fontSize: "11.5pt", marginTop: "4px" }}>
              Số:{" "}
              <strong>
                {String(hopDong.MaHDT).padStart(3, "0")}/{namKyStr}/HĐTT
              </strong>
              &nbsp;&nbsp;&nbsp;|&nbsp;&nbsp;&nbsp;Hợp đồng kỳ trước liền kề:{" "}
              <strong>
                {hopDong.MaHDTCu
                  ? `${String(hopDong.MaHDTCu).padStart(
                      3,
                      "0"
                    )}/${namKyCuStr}/HĐTT (${tenLoaiLienKet(
                      hopDong.LoaiLienKet
                    )}${
                      hopDong.LoaiLienKet === "ChuyenPhong" &&
                      hopDong.TenPhongHopDongCu
                        ? ` từ ${nfc(hopDong.TenPhongHopDongCu)}`
                        : ""
                    })`
                  : "Không"}
              </strong>
            </div>
          </div>

          {/* CĂN CỨ PHÁP LÝ */}
          <div
            style={{
              fontStyle: "italic",
              fontSize: "11pt",
              marginBottom: "8px",
            }}
          >
            <div className="clause-item">
              - Căn cứ Hiến pháp nước Cộng hòa xã hội chủ nghĩa Việt Nam năm
              2013;
            </div>
            <div className="clause-item">
              - Căn cứ Bộ luật Dân sự số 91/2015/QH13 ngày 24/11/2015 của Quốc
              hội;
            </div>
            <div className="clause-item">
              - Căn cứ Luật Nhà ở số 27/2023/QH15 ngày 27/11/2023 của Quốc hội
              và các văn bản hướng dẫn thi hành;
            </div>
            <div className="clause-item">
              - Căn cứ Luật Cư trú số 68/2020/QH14 ngày 13/11/2020 của Quốc hội
              và các Thông tư của Bộ Công an quy định về đăng ký tạm trú, thông
              báo lưu trú;
            </div>
            <div className="clause-item">
              - Căn cứ Nghị định số 13/2023/NĐ-CP ngày 17/4/2023 của Chính phủ
              về bảo vệ dữ liệu cá nhân;
            </div>
            <div className="clause-item">
              - Căn cứ nhu cầu thực tế và sự thỏa thuận tự nguyện, bình đẳng,
              thiện chí của hai bên.
            </div>
          </div>

          <p>
            Hôm nay, ngày <strong>{ngayKyStr}</strong> tháng{" "}
            <strong>{thangKyStr}</strong> năm <strong>{namKyStr}</strong>, tại
            địa chỉ:{" "}
            <strong>
              {nfc(
                hopDong.DiaChiKhuTro,
                "................................................"
              )}
            </strong>
            , chúng tôi gồm có:
          </p>

          {/* MỤC I: BÊN A */}
          <div className="avoid-break">
            <div className="section-title">
              I. BÊN CHO THUÊ PHÒNG TRỌ (Gọi tắt là Bên A):
            </div>
            <div className="clause-item">
              - Chủ cơ sở / Người đại diện cho thuê: Ông/Bà:{" "}
              <strong>
                {nfc(hopDong.TenChuTro, "................................")}
              </strong>{" "}
              &nbsp;&nbsp;&nbsp;&nbsp; Ngày sinh:{" "}
              <strong>{safeNgaySinhVN(hopDong.NamSinhChuTro)}</strong>
            </div>
          </div>
          <div className="clause-item">
            - Số CCCD/ĐDCN:{" "}
            <strong>
              {nfc(hopDong.CCCDChuTro, "........................")}
            </strong>
            &nbsp;&nbsp;&nbsp; Ngày cấp:{" "}
            <strong>{safeNgayVN(hopDong.NgayCapChuTro)}</strong>
            &nbsp;&nbsp;&nbsp; Nơi cấp:{" "}
            <strong>
              {nfc(hopDong.NoiCapChuTro, "........................")}
            </strong>
          </div>
          <div className="clause-item">
            - Địa chỉ thường trú:{" "}
            <strong>
              {nfc(
                hopDong.DiaChiChuTro || hopDong.DiaChiKhuTro,
                "................................................"
              )}
            </strong>
          </div>
          <div className="clause-item">
            - Số điện thoại liên hệ:{" "}
            <strong>
              {nfc(hopDong.SDTChuTro, "........................")}
            </strong>{" "}
            &nbsp;&nbsp;&nbsp; Email (nếu có):{" "}
            <strong>
              {nfc(hopDong.EmailChuTro, "........................")}
            </strong>
          </div>
          {hopDong.ThongTinThanhToan && (
            <div className="clause-item">
              - Tài khoản nhận thanh toán:{" "}
              <strong>{nfc(hopDong.ThongTinThanhToan.STK)}</strong> — Ngân hàng{" "}
              <strong>{nfc(hopDong.ThongTinThanhToan.TenNganHang)}</strong> (Chủ
              TK:{" "}
              <strong>{nfc(hopDong.ThongTinThanhToan.ChuTaiKhoan)}</strong>)
            </div>
          )}

          {/* MỤC II: BÊN B */}
          <div className="avoid-break">
            <div className="section-title">
              II. BÊN THUÊ PHÒNG TRỌ (Gọi tắt là Bên B):
            </div>
            <div className="clause-item">
              - Người đại diện đứng tên Hợp đồng: Ông/Bà:{" "}
              <strong>
                {nfc(
                  nguoiDaiDien.HoTen,
                  "................................................"
                )}
              </strong>{" "}
              &nbsp;&nbsp;&nbsp;&nbsp; Ngày sinh:{" "}
              <strong>{safeNgaySinhVN(nguoiDaiDien.NamSinh)}</strong>
            </div>
          </div>
          <div className="clause-item">
            - Số CCCD/ĐDCN:{" "}
            <strong>
              {nfc(nguoiDaiDien.CCCD, "........................")}
            </strong>
            &nbsp;&nbsp;&nbsp; Ngày cấp:{" "}
            <strong>{safeNgayVN(nguoiDaiDien.NgayCap)}</strong>
            &nbsp;&nbsp;&nbsp; Nơi cấp:{" "}
            <strong>
              {nfc(nguoiDaiDien.NoiCap, "........................")}
            </strong>
          </div>
          <div className="clause-item">
            - Địa chỉ thường trú:{" "}
            <strong>
              {nfc(
                nguoiDaiDien.DiaChi,
                "................................................"
              )}
            </strong>
          </div>
          <div className="clause-item">
            - Số điện thoại liên hệ:{" "}
            <strong>
              {nfc(nguoiDaiDien.SDT, "........................")}
            </strong>{" "}
            &nbsp;&nbsp;&nbsp; Email (nếu có):{" "}
            <strong>
              {nfc(nguoiDaiDien.Email, "........................")}
            </strong>
          </div>

          <div
            className="clause-item"
            style={{ marginTop: "6px", fontWeight: "bold" }}
          >
            Danh sách toàn bộ thành viên thực tế lưu trú tại phòng trọ (bao gồm
            Người đại diện ký hợp đồng và các thành viên ở cùng):
          </div>

          {/* BẢNG THÀNH VIÊN LƯU TRÚ */}
          <table className="contract-table">
            <thead>
              <tr>
                <th style={{ width: "6%" }}>TT</th>
                <th style={{ width: "19%" }}>Họ và tên thành viên</th>
                <th style={{ width: "12%" }}>Ngày sinh</th>
                <th style={{ width: "21%" }}>Số CCCD & Điện thoại</th>
                <th style={{ width: "13%" }}>Vai trò trong phòng</th>
                <th style={{ width: "14%" }}>Ngày vào ở / Ngày chuyển đi</th>
                <th style={{ width: "15%" }}>Tình trạng đăng ký Tạm trú</th>
              </tr>
            </thead>
            <tbody>
              {danhSachBangThanhVien.map((tv, idx) => {
                const coDuLieu = Boolean(
                  tv.HoTen && !tv.HoTen.startsWith("....")
                );
                const laDaiDien =
                  tv.MaND === nguoiDaiDien.MaND || tv.VaiTro === "DaiDien";
                const daDK = laDaDangKyTamTru(tv.TamTru);
                const daXoa = laDaXoaTamTru(tv.TamTru);
                const canCapNhat = tv.TamTru === "CanCapNhat";
                const canXoa = tv.TamTru === "CanXoaTamTru";

                return (
                  <tr key={tv.MaCTHDT || `empty-${idx}`}>
                    <td style={{ textAlign: "center" }}>
                      {String(idx + 1).padStart(2, "0")}
                    </td>
                    <td>
                      {coDuLieu ? (
                        <strong>{nfc(tv.HoTen)}</strong>
                      ) : (
                        "........................"
                      )}
                    </td>
                    <td style={{ textAlign: "center" }}>
                      {coDuLieu
                        ? safeNgaySinhVN(tv.NamSinh, "............")
                        : "............"}
                    </td>
                    <td>
                      <div>
                        CCCD:{" "}
                        {coDuLieu
                          ? nfc(tv.CCCD, "..............")
                          : ".............."}
                      </div>
                      {coDuLieu && tv.NgayCap && (
                        <div style={{ fontSize: "9.5pt" }}>
                          Ngày cấp: {safeNgayVN(tv.NgayCap)}
                        </div>
                      )}
                      <div>
                        SĐT:{" "}
                        {coDuLieu
                          ? nfc(tv.SDT, "..............")
                          : ".............."}
                      </div>
                    </td>
                    <td>
                      {coDuLieu
                        ? laDaiDien
                          ? "Người đại diện (Chủ hộ tạm trú)"
                          : "Thành viên ở ghép"
                        : idx === 0
                          ? "Người đại diện (Chủ hộ tạm trú)"
                          : "Thành viên ở ghép"}
                    </td>
                    <td>
                      <div>
                        Vào:{" "}
                        {coDuLieu
                          ? safeNgayVN(
                              tv.NgayVao || hopDong.NgayBD,
                              "..../..../20...."
                            )
                          : "..../..../20...."}
                      </div>
                      <div>
                        Đi:{" "}
                        {coDuLieu && tv.NgayDi
                          ? safeNgayVN(tv.NgayDi, "....../....../......")
                          : "....../....../......"}
                      </div>
                    </td>
                    <td style={{ fontSize: "10pt" }}>
                      <div>
                        [
                        {coDuLieu && !daDK && !daXoa && !canCapNhat && !canXoa
                          ? "x"
                          : " "}
                        ] Chưa đăng ký
                      </div>
                      <div>
                        [{coDuLieu && daDK ? "x" : " "}] Đã đăng ký
                        {coDuLieu && tv.TamTru === "DaGiaHan"
                          ? " (Gia hạn)"
                          : ""}
                      </div>
                      {coDuLieu && canCapNhat && (
                        <div>[x] Cần cập nhật CT01</div>
                      )}
                      {coDuLieu && canXoa && <div>[x] Cần xóa tạm trú</div>}
                      {coDuLieu && daXoa && <div>[x] Đã xóa tạm trú</div>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          <p>
            Hai bên cùng thống nhất giao kết Hợp đồng thuê phòng trọ với các
            điều khoản cụ thể dưới đây:
          </p>

          {/* ĐIỀU 1 */}
          <div className="avoid-break">
            <div className="section-title">
              ĐIỀU 1. ĐỐI TƯỢNG CHO THUÊ VÀ MỤC ĐÍCH SỬ DỤNG
            </div>
            <div className="clause-item">
              <strong>1.1. Thông tin phòng trọ:</strong> Bên A đồng ý cho Bên B
              thuê và Bên B đồng ý thuê phòng trọ số:{" "}
              <strong>{nfc(hopDong.TenPhong)}</strong> thuộc Khu trọ / Cơ sở:{" "}
              <strong>{nfc(hopDong.TenKhu)}</strong> tại địa chỉ:{" "}
              <strong>{nfc(hopDong.DiaChiKhuTro)}</strong>.
            </div>
          </div>
          <div className="clause-item">
            <strong>1.2. Đặc điểm và tiện ích phòng trọ:</strong> Diện tích sử
            dụng: <strong>{hopDong.DienTich}</strong> m². Phòng được trang bị
            sẵn các tiện ích gồm: [{coTienIch("gác") ? "x" : " "}] Gác lửng; [
            {coTienIch("máy lạnh") || coTienIch("điều hòa") ? "x" : " "}] Máy
            lạnh; [{coTienIch("tủ lạnh") ? "x" : " "}] Tủ lạnh; [
            {coTienIch("vệ sinh") || coTienIch("wc") || coTienIch("toilet")
              ? "x"
              : " "}
            ] Nhà vệ sinh khép kín; [
            {coTienIch("wifi") || coTienIch("internet") || phiWifi ? "x" : " "}]
            Internet Wifi; [{coTienIch("giặt") || coTienIch("phơi") ? "x" : " "}
            ] Khu giặt phơi chung; [{coTienIch("xe") || phiGiuXe ? "x" : " "}]
            Chỗ để xe. Số lượng thẻ từ/chìa khóa ra vào bàn giao:{" "}
            <strong>
              {tongSoTheTu || Math.max(1, tatCaThanhVien.length)}
            </strong>{" "}
            chiếc.
          </div>
          <div className="clause-item">
            <strong>1.3. Mục đích thuê và sức chứa phòng:</strong> Bên B thuê
            phòng trọ để ở và sinh hoạt hợp pháp với số lượng tối đa không quá{" "}
            <strong>{soNguoiToiDa}</strong> người. Tuyệt đối không sử dụng phòng
            trọ vào mục đích sản xuất, tàng trữ hàng hóa trái phép hoặc thực
            hiện các hành vi vi phạm pháp luật.
          </div>

          {/* ĐIỀU 2 */}
          <div className="avoid-break">
            <div className="section-title">
              ĐIỀU 2. THỜI HẠN THUÊ, GIÁ THUÊ PHÒNG, TIỀN ĐẶT CỌC VÀ CHI PHÍ
              DỊCH VỤ
            </div>
            <div className="clause-item">
              <strong>2.1. Thời hạn thuê:</strong> Thời hạn thuê phòng là{" "}
              <strong>{tinhSoThangThue(hopDong.NgayBD, hopDong.NgayKT)}</strong>{" "}
              tháng, tính từ ngày <strong>{safeNgayVN(hopDong.NgayBD)}</strong>{" "}
              đến hết ngày <strong>{safeNgayVN(hopDong.NgayKT)}</strong>.
            </div>
          </div>
          <div className="clause-item">
            <strong>2.2. Giá thuê phòng thỏa thuận:</strong>{" "}
            <strong>{dinhDangTienVN(giaPhongThoaThuan)}</strong> đồng/tháng
            (Bằng chữ: <em>{docSoTienThanhChu(giaPhongThoaThuan)}</em>). Giá
            thuê phòng được cố định trong thời hạn Hợp đồng này và không bao gồm
            tiền điện, tiền nước và các khoản phí dịch vụ sinh hoạt hàng tháng
            nêu tại Khoản 2.4 Điều này.
          </div>
          <div className="clause-item">
            <strong>2.3. Tiền đặt cọc bảo đảm thực hiện hợp đồng:</strong> Tổng
            khoản tiền đặt cọc của Hợp đồng là:{" "}
            <strong>{dinhDangTienVN(tienCoc)}</strong> đồng (Bằng chữ:{" "}
            <em>{docSoTienThanhChu(tienCoc)}</em>)
            {tienCocChuyenTiep > 0 ? (
              <>
                , trong đó kết chuyển từ hợp đồng kỳ trước là{" "}
                <strong>{dinhDangTienVN(tienCocChuyenTiep)}</strong> đồng và thu
                thêm lúc ký là <strong>{dinhDangTienVN(tienCocThuThem)}</strong>{" "}
                đồng.
              </>
            ) : (
              "."
            )}
          </div>
          <div className="clause-item" style={{ textIndent: "18px" }}>
            Khoản tiền đặt cọc này được dùng để bảo đảm việc thực hiện nghĩa vụ
            hợp đồng của Bên B và không được tự ý khấu trừ vào tiền thuê phòng
            hàng tháng. Khi Hợp đồng chấm dứt đúng thời hạn hoặc chấm dứt trước
            hạn theo đúng thỏa thuận tại Điều 7, sau khi Bên B đã bàn giao lại
            phòng, trang thiết bị, thẻ ra vào và thanh toán đầy đủ tiền phòng,
            tiền điện, nước, phí dịch vụ, chi phí bồi thường hư hỏng (nếu có),
            Bên A có trách nhiệm hoàn trả đầy đủ số tiền đặt cọc còn lại cho Bên
            B trong vòng 03 (ba) ngày làm việc và hai bên phối hợp thực hiện xóa
            đăng ký tạm trú theo quy định.
          </div>
          <div className="clause-item">
            <strong>2.4. Đơn giá điện, nước và phí dịch vụ hàng tháng:</strong>{" "}
            Hai bên thống nhất áp dụng bảng đơn giá điện, nước tại thời điểm ký
            và các khoản phí dịch vụ kèm theo hợp đồng như sau:
          </div>

          {/* BẢNG ĐƠN GIÁ ĐIỆN NƯỚC & PHÍ DỊCH VỤ */}
          <table className="contract-table">
            <thead>
              <tr>
                <th style={{ width: "6%" }}>TT</th>
                <th style={{ width: "33%" }}>
                  Tên khoản mục chi phí / Dịch vụ
                </th>
                <th style={{ width: "14%" }}>Đơn vị tính</th>
                <th style={{ width: "19%" }}>Đơn giá áp dụng</th>
                <th style={{ width: "28%" }}>
                  Chỉ số đầu / Số lượng & Cơ chế giá
                </th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td style={{ textAlign: "center" }}>01</td>
                <td>Tiền điện sinh hoạt (theo đồng hồ phòng)</td>
                <td style={{ textAlign: "center" }}>kWh (Số)</td>
                <td style={{ textAlign: "right" }}>
                  <strong>{dinhDangTienVN(giaDien)}</strong> đ/kWh
                </td>
                <td>
                  <div>
                    Chỉ số đầu: <strong>{soDienMoiBanGiao}</strong> kWh
                  </div>
                  <div>Ngày ghi: {safeNgayVN(ngayGhiChiSo)}</div>
                </td>
              </tr>
              <tr>
                <td style={{ textAlign: "center" }}>02</td>
                <td>Tiền nước sinh hoạt (theo đồng hồ phòng)</td>
                <td style={{ textAlign: "center" }}>m³ (Khối)</td>
                <td style={{ textAlign: "right" }}>
                  <strong>{dinhDangTienVN(giaNuoc)}</strong> đ/m³
                </td>
                <td>
                  <div>
                    Chỉ số đầu: <strong>{soNuocMoiBanGiao}</strong> m³
                  </div>
                  <div>Ngày ghi: {safeNgayVN(ngayGhiChiSo)}</div>
                </td>
              </tr>
              {[
                {
                  stt: "03",
                  ten: "Phí dịch vụ Internet Wifi",
                  dv: phiWifi,
                  dvtDefault: "Phòng/Tháng",
                },
                {
                  stt: "04",
                  ten: "Phí thu gom rác sinh hoạt",
                  dv: phiRac,
                  dvtDefault: "Phòng/Tháng",
                },
                {
                  stt: "05",
                  ten: "Phí giữ xe máy / xe đạp điện",
                  dv: phiGiuXe,
                  dvtDefault: "Xe/Tháng",
                },
                {
                  stt: "06",
                  ten: "Phí vệ sinh và điện chiếu sáng chung",
                  dv: phiVeSinh,
                  dvtDefault: "Phòng/Tháng",
                },
              ].map((row) => (
                <tr key={row.stt}>
                  <td style={{ textAlign: "center" }}>{row.stt}</td>
                  <td>
                    {row.ten}
                    {row.dv?.GhiChu && (
                      <div style={{ fontSize: "9.5pt", fontStyle: "italic" }}>
                        Ghi chú: {nfc(row.dv.GhiChu)}
                      </div>
                    )}
                  </td>
                  <td style={{ textAlign: "center" }}>
                    {nfc(row.dv?.DonViTinh, row.dvtDefault)}
                  </td>
                  <td style={{ textAlign: "right" }}>
                    <strong>
                      {row.dv ? dinhDangTienVN(layDonGiaDV(row.dv)) : "0"}
                    </strong>{" "}
                    đ
                  </td>
                  <td>
                    <div>
                      SL:{" "}
                      {row.dv
                        ? String(laySoLuongDV(row.dv)).padStart(2, "0")
                        : "0"}{" "}
                      &nbsp;[{row.dv ? "x" : " "}] Sử dụng
                    </div>
                    {row.dv && (
                      <div style={{ fontSize: "9.5pt" }}>
                        Cơ chế: {layCoCheLabel(row.dv)}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
              {phiDichVuBoSung.map((dv, idx) => (
                <tr key={layMaDV(dv) || idx}>
                  <td style={{ textAlign: "center" }}>
                    {String(7 + idx).padStart(2, "0")}
                  </td>
                  <td>
                    {layTenDV(dv)}
                    {dv?.GhiChu && (
                      <div style={{ fontSize: "9.5pt", fontStyle: "italic" }}>
                        Ghi chú: {nfc(dv.GhiChu)}
                      </div>
                    )}
                  </td>
                  <td style={{ textAlign: "center" }}>
                    {nfc(dv?.DonViTinh, "Phòng/Tháng")}
                  </td>
                  <td style={{ textAlign: "right" }}>
                    <strong>{dinhDangTienVN(layDonGiaDV(dv))}</strong> đ
                  </td>
                  <td>
                    <div>
                      SL: {String(laySoLuongDV(dv)).padStart(2, "0")} &nbsp;[x]
                      Sử dụng
                    </div>
                    <div style={{ fontSize: "9.5pt" }}>
                      Cơ chế: {layCoCheLabel(dv)}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* ĐIỀU 3 -> 7 */}
          <div className="avoid-break">
            <div className="section-title">
              ĐIỀU 3. CHỐT CHỈ SỐ ĐIỆN NƯỚC, LẬP HÓA ĐƠN VÀ THANH TOÁN HÀNG
              THÁNG
            </div>
            <div className="clause-item">
              <strong>3.1. Chốt chỉ số điện, nước và lập hóa đơn:</strong> Chỉ
              số điện, nước tiêu thụ thực tế của phòng được chốt định kỳ vào
              ngày <strong>28</strong> hàng tháng. Từ ngày 01 đến ngày 03 hàng
              tháng, Bên A lập hóa đơn tiền nhà và gửi cho Bên B.
            </div>
          </div>
          <div className="clause-item">
            <strong>3.2. Thời hạn và hình thức thanh toán:</strong> Bên B thanh
            toán từ ngày 01 đến hết ngày 05 hàng tháng bằng chuyển khoản/QR vào
            tài khoản Bên A hoặc tiền mặt có biên nhận.
          </div>
          <div className="clause-item">
            <strong>3.3. Xử lý chậm thanh toán:</strong> Chậm quá 05 ngày sẽ
            được nhắc nhở; quá 10 ngày không có lý do chính đáng, Bên A có quyền
            đơn phương chấm dứt hợp đồng theo Điều 7.
          </div>

          <div className="avoid-break">
            <div className="section-title">
              ĐIỀU 4. QUY ĐỊNH VỀ QUẢN LÝ NGƯỜI Ở GHÉP VÀ ĐĂNG KÝ TẠM TRÚ
            </div>
            <div className="clause-item">
              <strong>
                4.1. Trách nhiệm của Người đại diện và thành viên ở ghép:
              </strong>{" "}
              Người đại diện đứng tên Hợp đồng tại Mục II là người đại diện hợp
              pháp cho toàn bộ các thành viên lưu trú trong phòng để giao dịch
              với Bên A, thanh toán hóa đơn hàng tháng và đứng tên chủ hộ trong
              hồ sơ đăng ký tạm trú.
            </div>
          </div>
          <div className="sub-clause">
            a) Khi thêm người ở ghép (không vượt quá{" "}
            <strong>{soNguoiToiDa}</strong> người), Bên B phải báo trước và cung
            cấp CCCD/ĐDCN để Bên A cập nhật danh sách cư trú và khai báo tạm
            trú.
          </div>
          <div className="sub-clause">
            b) Khi thành viên ở ghép rời đi, Hợp đồng vẫn giữ nguyên hiệu lực;
            hai bên ghi nhận ngày chuyển đi, thu hồi thẻ từ và thực hiện xóa
            đăng ký tạm trú.
          </div>
          <div className="clause-item">
            <strong>4.2. Khi Người đại diện chuyển đi:</strong> Hai bên thanh lý
            Hợp đồng hiện tại và ký Hợp đồng mới nối tiếp với một thành viên ở
            lại làm Người đại diện mới, đồng thời cập nhật tờ khai CT01 thay đổi
            chủ hộ tạm trú.
          </div>
          <div className="clause-item">
            <strong>4.3. Nghĩa vụ tạm trú (Luật Cư trú 2020):</strong> Trong 03
            ngày làm việc kể từ ngày vào ở, các thành viên phối hợp Bên A đăng
            ký tạm trú/lưu trú; khi rời phòng phải phối hợp xóa đăng ký tạm trú.
          </div>

          <div className="avoid-break">
            <div className="section-title">
              ĐIỀU 5. QUYỀN VÀ NGHĨA VỤ CỦA BÊN CHO THUÊ (BÊN A)
            </div>
            <div className="clause-item">
              <strong>5.1. Quyền của Bên A:</strong> Yêu cầu thanh toán đúng
              hạn; kiểm tra hiện trạng phòng và nhân khẩu sau khi báo trước; từ
              chối người không đăng ký cư trú; đơn phương chấm dứt hợp đồng theo
              Điều 7.
            </div>
            <div className="clause-item">
              <strong>5.2. Nghĩa vụ của Bên A:</strong> Bàn giao phòng và trang
              thiết bị đúng hẹn; bảo trì hệ thống chung; hướng dẫn, xác nhận
              đăng ký tạm trú; bảo mật thông tin cá nhân của Bên B theo Nghị
              định 13/2023/NĐ-CP.
            </div>
          </div>

          <div className="avoid-break">
            <div className="section-title">
              ĐIỀU 6. QUYỀN VÀ NGHĨA VỤ CỦA BÊN THUÊ (BÊN B)
            </div>
            <div className="clause-item">
              <strong>6.1. Quyền của Bên B:</strong> Sử dụng ổn định phòng trọ
              và tiện ích chung; được cung cấp minh bạch chỉ số điện, nước và
              hóa đơn; nhận lại tiền đặt cọc còn lại khi tất toán đúng quy định.
            </div>
            <div className="clause-item">
              <strong>6.2. Nghĩa vụ của Bên B:</strong> Thanh toán đúng hạn; giữ
              gìn tài sản phòng trọ; không tự ý cải tạo kết cấu, sang nhượng
              hoặc cho thuê lại khi chưa có văn bản đồng ý của Bên A; tuân thủ
              nội quy, PCCC và pháp luật.
            </div>
          </div>

          <div className="avoid-break">
            <div className="section-title">
              ĐIỀU 7. GIA HẠN, CHẤM DỨT VÀ ĐƠN PHƯƠNG CHẤM DỨT HỢP ĐỒNG
            </div>
            <div className="clause-item">
              <strong>7.1. Gia hạn và chấm dứt đúng hạn:</strong> Trước khi hết
              hạn thuê ít nhất 30 ngày, Bên B thông báo nếu gia hạn. Khi kết
              thúc, hai bên kiểm tra phòng, chốt chỉ số cuối kỳ và tất toán tiền
              cọc.
            </div>
            <div className="clause-item">
              <strong>
                7.2. Đơn phương chấm dứt hợp đồng (Điều 172 Luật Nhà ở 2023):
              </strong>{" "}
              Bên A có quyền chấm dứt trước hạn nếu Bên B chậm thanh toán quá 10
              ngày, dùng phòng sai mục đích, vi phạm nghiêm trọng PCCC/ANTT hoặc
              tự ý cho thuê lại. Bên B có quyền chấm dứt trước hạn và nhận lại
              toàn bộ cọc nếu Bên A không sửa hư hỏng nặng, tăng giá trái thỏa
              thuận hoặc cản trở quyền sử dụng hợp pháp.
            </div>
          </div>

          {coQuyetToan && (
            <div
              className="avoid-break"
              style={{
                border: "1px solid #000",
                padding: "8px 10px",
                margin: "10px 0",
                fontSize: "11pt",
              }}
            >
              <div style={{ fontWeight: "bold", marginBottom: "4px" }}>
                GHI NHẬN TẤT TOÁN / KẾT THÚC HỢP ĐỒNG:
              </div>
              <div>
                - Trạng thái:{" "}
                <strong>
                  {hopDong.TrangThai === "DaThanhLy"
                    ? "Đã thanh lý"
                    : hopDong.TrangThai === "DaChuyenPhong"
                      ? "Đã chuyển phòng"
                      : hopDong.TrangThai}
                </strong>{" "}
                | Ngày kết thúc thực tế:{" "}
                <strong>{safeNgayVN(hopDong.NgayKetThucThucTe)}</strong>
              </div>
              <div>
                - Tiền hoàn cọc:{" "}
                <strong>
                  {dinhDangTienVN(Number(hopDong.SoTienHoanCoc || 0))} đ
                </strong>{" "}
                | Tiền khấu trừ cọc:{" "}
                <strong>
                  {dinhDangTienVN(Number(hopDong.SoTienKhauTruCoc || 0))} đ
                </strong>
              </div>
              {hopDong.LyDoKetThuc && (
                <div>- Lý do / Ghi chú: {nfc(hopDong.LyDoKetThuc)}</div>
              )}
            </div>
          )}

          {/* ĐIỀU 8 & CHỮ KÝ */}
          <div className="avoid-break">
            <div className="section-title">
              ĐIỀU 8. ĐIỀU KHOẢN CHUNG VÀ HIỆU LỰC HỢP ĐỒNG
            </div>
            <div className="clause-item">
              Hợp đồng này có hiệu lực kể từ ngày ký và được lập thành 02 (hai)
              bản chính bằng tiếng Việt có giá trị pháp lý như nhau, Bên A giữ
              01 (một) bản, Bên B giữ 01 (một) bản để làm căn cứ thực hiện.
            </div>

            <table
              className="no-border"
              style={{ width: "100%", marginTop: "14px" }}
            >
              <tbody>
                <tr>
                  <td
                    style={{
                      width: "50%",
                      textAlign: "center",
                      verticalAlign: "top",
                    }}
                  >
                    <div style={{ fontWeight: "bold" }}>
                      ĐẠI DIỆN BÊN CHO THUÊ (BÊN A)
                    </div>
                    <div style={{ fontStyle: "italic", fontSize: "11pt" }}>
                      (Ký, ghi rõ họ tên)
                    </div>
                    <div style={{ height: "75px" }} />
                    <div style={{ fontWeight: "bold" }}>
                      {nfc(hopDong.TenChuTro)}
                    </div>
                  </td>
                  <td
                    style={{
                      width: "50%",
                      textAlign: "center",
                      verticalAlign: "top",
                    }}
                  >
                    <div style={{ fontWeight: "bold" }}>
                      ĐẠI DIỆN BÊN THUÊ PHÒNG (BÊN B)
                    </div>
                    <div style={{ fontStyle: "italic", fontSize: "11pt" }}>
                      (Ký, điểm chỉ và ghi rõ họ tên)
                    </div>
                    <div style={{ height: "75px" }} />
                    <div style={{ fontWeight: "bold" }}>
                      {nfc(nguoiDaiDien.HoTen)}
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* PHỤ LỤC HỢP ĐỒNG */}
          <div className="page-break" style={{ paddingTop: "4px" }}>
            <div
              className="avoid-break"
              style={{ textAlign: "center", marginBottom: "10px" }}
            >
              <div style={{ fontWeight: "bold", fontSize: "14pt" }}>
                PHỤ LỤC HỢP ĐỒNG
              </div>
              <div style={{ fontWeight: "bold", fontSize: "12pt" }}>
                BIÊN BẢN BÀN GIAO TRANG THIẾT BỊ PHÒNG TRỌ VÀ SỔ THEO DÕI THÀNH
                VIÊN LƯU TRÚ
              </div>
              <div
                style={{
                  fontStyle: "italic",
                  fontSize: "11pt",
                  marginTop: "2px",
                }}
              >
                (Kèm theo Hợp đồng thuê phòng trọ số:{" "}
                <strong>
                  {String(hopDong.MaHDT).padStart(3, "0")}/{namKyStr}/HĐTT
                </strong>{" "}
                ký ngày{" "}
                <strong>{safeNgayVN(hopDong.NgayKy || hopDong.NgayBD)}</strong>{" "}
                tại Phòng số: <strong>{nfc(hopDong.TenPhong)}</strong>)
              </div>
            </div>

            <div className="section-title">
              I. DANH MỤC TRANG THIẾT BỊ, TIỆN ÍCH VÀ THẺ RA VÀO BÀN GIAO:
            </div>
            <table className="contract-table">
              <thead>
                <tr>
                  <th style={{ width: "7%" }}>TT</th>
                  <th style={{ width: "36%" }}>
                    Tên trang thiết bị / Tiện ích bàn giao
                  </th>
                  <th style={{ width: "13%" }}>Đơn vị / Số lượng</th>
                  <th style={{ width: "24%" }}>Tình trạng khi nhận phòng</th>
                  <th style={{ width: "20%" }}>Tình trạng khi trả phòng</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td style={{ textAlign: "center" }}>01</td>
                  <td>Gác lửng, cầu thang và lan can bảo vệ</td>
                  <td style={{ textAlign: "center" }}>
                    {coTienIch("gác") ? "01 bộ" : "0 bộ"}
                  </td>
                  <td>
                    {coTienIch("gác") ? "Sử dụng tốt" : "Không trang bị"}
                  </td>
                  <td style={{ textAlign: "center" }}>
                    ............................
                  </td>
                </tr>
                <tr>
                  <td style={{ textAlign: "center" }}>02</td>
                  <td>Máy điều hòa nhiệt độ (kèm điều khiển)</td>
                  <td style={{ textAlign: "center" }}>
                    {coTienIch("máy lạnh") || coTienIch("điều hòa")
                      ? "01 bộ"
                      : "0 bộ"}
                  </td>
                  <td>
                    {coTienIch("máy lạnh") || coTienIch("điều hòa")
                      ? "Hoạt động tốt"
                      : "Không trang bị"}
                  </td>
                  <td style={{ textAlign: "center" }}>
                    ............................
                  </td>
                </tr>
                <tr>
                  <td style={{ textAlign: "center" }}>03</td>
                  <td>Tủ lạnh / Thiết bị nội thất trong phòng</td>
                  <td style={{ textAlign: "center" }}>
                    {coTienIch("tủ lạnh") ? "01 cái" : "0 cái"}
                  </td>
                  <td>
                    {coTienIch("tủ lạnh") ? "Hoạt động tốt" : "Không trang bị"}
                  </td>
                  <td style={{ textAlign: "center" }}>
                    ............................
                  </td>
                </tr>
                <tr>
                  <td style={{ textAlign: "center" }}>04</td>
                  <td>Hệ thống bóng đèn chiếu sáng, công tắc, ổ cắm</td>
                  <td style={{ textAlign: "center" }}>01 hệ</td>
                  <td>Hoạt động bình thường</td>
                  <td style={{ textAlign: "center" }}>
                    ............................
                  </td>
                </tr>
                <tr>
                  <td style={{ textAlign: "center" }}>05</td>
                  <td>Thiết bị vệ sinh (Bồn cầu, chậu rửa, vòi sen)</td>
                  <td style={{ textAlign: "center" }}>01 bộ</td>
                  <td>Sử dụng tốt, nguyên vẹn</td>
                  <td style={{ textAlign: "center" }}>
                    ............................
                  </td>
                </tr>
                <tr>
                  <td style={{ textAlign: "center" }}>06</td>
                  <td>Đồng hồ đo điện và đồng hồ đo nước của phòng</td>
                  <td style={{ textAlign: "center" }}>01 bộ</td>
                  <td>Hoạt động bình thường, nguyên niêm</td>
                  <td style={{ textAlign: "center" }}>
                    ............................
                  </td>
                </tr>
                <tr>
                  <td style={{ textAlign: "center" }}>07</td>
                  <td>Chìa khóa phòng và ổ khóa cửa chính</td>
                  <td style={{ textAlign: "center" }}>
                    {Math.max(1, tatCaThanhVien.length)} chiếc
                  </td>
                  <td>Bàn giao đủ cho thành viên</td>
                  <td style={{ textAlign: "center" }}>
                    ............................
                  </td>
                </tr>
                <tr>
                  <td style={{ textAlign: "center" }}>08</td>
                  <td>Thẻ từ kiểm soát ra vào cổng khu trọ</td>
                  <td style={{ textAlign: "center" }}>{tongSoTheTu} thẻ</td>
                  <td>
                    {tongSoTheTu > 0
                      ? `Đã cấp ${tongSoTheTu} thẻ đang hoạt động`
                      : "Chưa cấp thẻ / Bàn giao sau"}
                  </td>
                  <td style={{ textAlign: "center" }}>
                    ............................
                  </td>
                </tr>
              </tbody>
            </table>

            <div className="avoid-break">
              <div className="section-title">
                II. BẢNG GHI NHẬN THAY ĐỔI THÀNH VIÊN LƯU TRÚ TRONG THỜI HẠN HỢP
                ĐỒNG:
              </div>
            </div>
            <table className="contract-table">
              <thead>
                <tr>
                  <th style={{ width: "6%" }}>Lần</th>
                  <th style={{ width: "22%" }}>Họ và tên thành viên</th>
                  <th style={{ width: "21%" }}>Số CCCD & SĐT</th>
                  <th style={{ width: "13%" }}>Vai trò lưu trú</th>
                  <th style={{ width: "11%" }}>Ngày vào ở</th>
                  <th style={{ width: "11%" }}>Ngày chuyển đi</th>
                  <th style={{ width: "16%" }}>
                    Xác nhận Tạm trú & Chữ ký các bên
                  </th>
                </tr>
              </thead>
              <tbody>
                {Array.from({ length: soDongPhuLucII }, (_, idx) => {
                  const tv = tatCaThanhVien[idx];
                  return (
                    <tr key={tv?.MaCTHDT || `pl-${idx}`}>
                      <td style={{ textAlign: "center" }}>
                        {String(idx + 1).padStart(2, "0")}
                      </td>
                      <td>
                        {tv ? (
                          <strong>{nfc(tv.HoTen)}</strong>
                        ) : (
                          "........................."
                        )}
                      </td>
                      <td>
                        <div>CCCD: {nfc(tv?.CCCD, "...............")}</div>
                        {tv?.NgayCap && (
                          <div style={{ fontSize: "9.5pt" }}>
                            Ngày cấp: {safeNgayVN(tv.NgayCap)}
                          </div>
                        )}
                        <div>SĐT: {nfc(tv?.SDT, "...............")}</div>
                      </td>
                      <td>
                        <div>
                          [{tv && tv.VaiTro === "DaiDien" ? "x" : " "}] Đại diện
                        </div>
                        <div>
                          [{tv && tv.VaiTro !== "DaiDien" ? "x" : " "}] Ở ghép
                        </div>
                      </td>
                      <td style={{ textAlign: "center" }}>
                        {tv
                          ? safeNgayVN(
                              tv.NgayVao || hopDong.NgayBD,
                              "..../..../20...."
                            )
                          : "..../..../20...."}
                      </td>
                      <td style={{ textAlign: "center" }}>
                        {tv?.NgayDi
                          ? safeNgayVN(tv.NgayDi, "..../..../20....")
                          : "..../..../20...."}
                      </td>
                      <td>
                        <div>
                          [{laDaDangKyTamTru(tv?.TamTru) ? "x" : " "}] Đã ĐK tạm
                          trú
                        </div>
                        <div>
                          [{laDaXoaTamTru(tv?.TamTru) ? "x" : " "}] Đã xóa tạm
                          trú
                        </div>
                        <div>Ký: ...................</div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            <div className="avoid-break">
              <p>
                Phụ lục này là một bộ phận thống nhất và không tách rời của Hợp
                đồng thuê phòng trọ. Hai bên đã cùng kiểm tra thực tế, thống
                nhất toàn bộ nội dung và ký tên xác nhận dưới đây.
              </p>

              <table
                className="no-border"
                style={{ width: "100%", marginTop: "14px" }}
              >
                <tbody>
                  <tr>
                    <td
                      style={{
                        width: "50%",
                        textAlign: "center",
                        verticalAlign: "top",
                      }}
                    >
                      <div style={{ fontWeight: "bold" }}>
                        ĐẠI DIỆN BÊN CHO THUÊ (BÊN A)
                      </div>
                      <div style={{ fontStyle: "italic", fontSize: "11pt" }}>
                        (Ký và ghi rõ họ tên)
                      </div>
                      <div style={{ height: "70px" }} />
                      <div style={{ fontWeight: "bold" }}>
                        {nfc(hopDong.TenChuTro)}
                      </div>
                    </td>
                    <td
                      style={{
                        width: "50%",
                        textAlign: "center",
                        verticalAlign: "top",
                      }}
                    >
                      <div style={{ fontWeight: "bold" }}>
                        ĐẠI DIỆN BÊN THUÊ PHÒNG (BÊN B)
                      </div>
                      <div style={{ fontStyle: "italic", fontSize: "11pt" }}>
                        (Ký và ghi rõ họ tên)
                      </div>
                      <div style={{ height: "70px" }} />
                      <div style={{ fontWeight: "bold" }}>
                        {nfc(nguoiDaiDien.HoTen)}
                      </div>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        /* MẪU HÓA ĐƠN KÈM THEO */
        <div style={{ padding: "18px", border: "1px dashed #334155" }}>
          <div
            style={{
              fontWeight: "bold",
              fontSize: "14pt",
              marginBottom: "4px",
            }}
          >
            {hd
              ? `HÓA ĐƠN TIỀN THÁNG ${thangHoaDon}/${namHoaDon} - Phòng: ${nfc(
                  hopDong.TenPhong
                )}`
              : `BẢNG DỰ TÍNH TIỀN THÁNG ${thangHoaDon}/${namHoaDon} - Phòng: ${nfc(
                  hopDong.TenPhong
                )}`}
          </div>
          {hd && (
            <div
              style={{
                fontSize: "10.5pt",
                fontStyle: "italic",
                marginBottom: "10px",
              }}
            >
              Hợp đồng số: #{String(hopDong.MaHDT).padStart(3, "0")} • Ngày lập:{" "}
              {safeNgayVN(hd.NgayTinh)}
            </div>
          )}
          <div style={{ marginBottom: "6px" }}>
            1. Tiền phòng: <strong>{dinhDangTienVN(tienPhongHD)}</strong> đ
          </div>
          <div style={{ marginBottom: "6px" }}>
            2. Tiền điện (Giá: <strong>{dinhDangTienVN(giaDienApDung)}</strong>{" "}
            đ/kWh) | Thành tiền:{" "}
            <strong>{dinhDangTienVN(thanhTienDien)}</strong> đ
            <br />
            (Số cũ: <strong>{cSoDienCu}</strong> | Số mới:{" "}
            <strong>{cSoDienMoi}</strong> | Tiêu thụ:{" "}
            <strong>{tieuThuDien}</strong> kWh)
          </div>
          <div style={{ marginBottom: "6px" }}>
            3. Tiền nước (Giá: <strong>{dinhDangTienVN(giaNuocApDung)}</strong>{" "}
            đ/m³) | Thành tiền: <strong>{dinhDangTienVN(thanhTienNuoc)}</strong>{" "}
            đ
            <br />
            (Số cũ: <strong>{cSoNuocCu}</strong> | Số mới:{" "}
            <strong>{cSoNuocMoi}</strong> | Tiêu thụ:{" "}
            <strong>{tieuThuNuoc}</strong> m³)
          </div>
          <div style={{ marginBottom: "6px" }}>
            4. Phí dịch vụ & phụ phí:{" "}
            <strong>{dinhDangTienVN(tienPhuPhiHD)}</strong> đ
          </div>
          {tienPhatSinhHD !== 0 && (
            <div style={{ marginBottom: "10px" }}>
              5. Chi phí phát sinh / điều chỉnh:{" "}
              <strong>{dinhDangTienVN(tienPhatSinhHD)}</strong> đ
            </div>
          )}
          <div
            style={{
              fontWeight: "bold",
              fontSize: "13.5pt",
              marginTop: "10px",
            }}
          >
            TỔNG CỘNG: {dinhDangTienVN(tongCongHoaDon)} đ
          </div>
          <div
            style={{ fontStyle: "italic", fontSize: "11pt", marginTop: "2px" }}
          >
            (Bằng chữ: {docSoTienThanhChu(tongCongHoaDon)})
          </div>
          {hd && hd.TienDaTra !== undefined && (
            <div style={{ marginTop: "8px", fontSize: "11pt" }}>
              Đã thanh toán:{" "}
              <strong>{dinhDangTienVN(Number(hd.TienDaTra || 0))} đ</strong> •
              Còn nợ:{" "}
              <strong>
                {dinhDangTienVN(
                  Math.max(0, tongCongHoaDon - Number(hd.TienDaTra || 0))
                )}{" "}
                đ
              </strong>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

interface HopDongPdfModalProps {
  hopDong: ChiTietHopDongFull | null;
  onClose: () => void;
  tuDongIn?: boolean;
  tuDongTaiPdf?: boolean;
  onAfterAutoDownload?: () => void;
}

export default function HopDongPdfModal({
  hopDong,
  onClose,
  tuDongIn = false,
  tuDongTaiPdf = false,
  onAfterAutoDownload,
}: HopDongPdfModalProps) {
  const contractRef = useRef<HTMLDivElement>(null);
  const paperRef = useRef<HTMLDivElement>(null);
  const daTuDongTaiRef = useRef<boolean>(false);

  const [tabHienThi, setTabHienThi] = useState<"HOP_DONG" | "HOA_DON">(
    "HOP_DONG"
  );
  const [cheDoXem, setCheDoXem] = useState<"PDF_EMBED" | "TRUC_TIEP">(
    "TRUC_TIEP"
  );
  const [laManHinhNho, setLaManHinhNho] = useState<boolean>(false);
  const [tyLeScale, setTyLeScale] = useState<number>(1);
  const [chieuCaoGiay, setChieuCaoGiay] = useState<number>(1123);

  const [pdfBlobUrl, setPdfBlobUrl] = useState<string | null>(null);
  const [dangTaoPdf, setDangTaoPdf] = useState<boolean>(false);
  const [dangTaiVe, setDangTaiVe] = useState<boolean>(false);
  const [maNDDungTen, setMaNDDungTen] = useState<number | null>(null);

  useEffect(() => {
    return () => {
      if (pdfBlobUrl) URL.revokeObjectURL(pdfBlobUrl);
    };
  }, [pdfBlobUrl]);

  useEffect(() => {
    if (hopDong) {
      const ds =
        hopDong.DanhSachThanhVien && hopDong.DanhSachThanhVien.length > 0
          ? hopDong.DanhSachThanhVien
          : hopDong.ThanhVienCungPhong || [];
      if (ds.length > 0) {
        const daiDien =
          ds.find((tv) => tv.VaiTro === "DaiDien" && !tv.NgayDi) ||
          ds.find((tv) => tv.VaiTro === "DaiDien") ||
          ds[0];
        setMaNDDungTen(daiDien.MaND);
      }
    }
  }, [hopDong]);

  useEffect(() => {
    const capNhatScale = () => {
      const w = window.innerWidth;
      const isMobile = w < 850;
      setLaManHinhNho(isMobile);
      if (isMobile) {
        setCheDoXem("TRUC_TIEP");
        setTyLeScale(Math.min(1, Math.max(0.38, (w - 20) / 794)));
      } else {
        setTyLeScale(1);
      }
      if (paperRef.current) {
        setChieuCaoGiay(paperRef.current.scrollHeight);
      }
    };
    capNhatScale();
    window.addEventListener("resize", capNhatScale);
    return () => window.removeEventListener("resize", capNhatScale);
  }, [hopDong, tabHienThi]);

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
    if (!contractRef.current || !hopDong || laManHinhNho) return;
    setDangTaoPdf(true);
    try {
      const html2pdfModule = (await import("html2pdf.js")).default;
      const opt = layCauHinhHtml2Pdf(
        `HopDong_${hopDong.TenPhong}_HD${hopDong.MaHDT}.pdf`
      );
      const pdfBlob = await html2pdfModule()
        .set(opt as any)
        .from(contractRef.current)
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
      }, 300);
      return () => clearTimeout(timer);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hopDong, maNDDungTen, tabHienThi, cheDoXem, laManHinhNho]);

  const tatCaThanhVien =
    hopDong?.DanhSachThanhVien && hopDong.DanhSachThanhVien.length > 0
      ? hopDong.DanhSachThanhVien
      : hopDong?.ThanhVienCungPhong || [];

  const nguoiDaiDien =
    tatCaThanhVien.find((tv) => tv.MaND === maNDDungTen) ||
    tatCaThanhVien.find((tv) => tv.VaiTro === "DaiDien") ||
    tatCaThanhVien[0];

  const xuLyTaiFilePdf = async (isAuto = false) => {
    if (!contractRef.current || !hopDong) return;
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
        .from(contractRef.current)
        .save();

      if (isAuto && onAfterAutoDownload) {
        onAfterAutoDownload();
      }
    } catch (err) {
      console.error("Lỗi khi tải file PDF:", err);
    } finally {
      setDangTaiVe(false);
    }
  };

  useEffect(() => {
    if ((tuDongTaiPdf || tuDongIn) && hopDong && !daTuDongTaiRef.current) {
      daTuDongTaiRef.current = true;
      const timer = setTimeout(() => {
        xuLyTaiFilePdf(true);
      }, 500);
      return () => clearTimeout(timer);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tuDongTaiPdf, tuDongIn, hopDong]);

  if (!hopDong) return null;

  return (
    <div className="fixed inset-0 z-50 flex h-screen w-screen flex-col overflow-hidden bg-slate-50">
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-200 bg-white px-3.5 py-3 text-slate-900 shadow-xs sm:px-5">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-base font-bold text-slate-900 sm:text-xl">
            Hợp Đồng #{hopDong.MaHDT}
          </h2>
          <span className="rounded-full border border-teal-300 bg-[#00FFCC]/30 px-2.5 py-0.5 text-xs font-bold text-slate-900">
            {nfc(hopDong.TenPhong)} • {nfc(hopDong.TenKhu)}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-xl bg-slate-100 p-1 text-xs">
            <button
              type="button"
              onClick={() => setTabHienThi("HOP_DONG")}
              className={`cursor-pointer rounded-lg px-3 py-1.5 font-bold transition ${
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
              className={`cursor-pointer rounded-lg px-3 py-1.5 font-bold transition ${
                tabHienThi === "HOA_DON"
                  ? "border border-teal-300 bg-[#00FFCC] text-slate-900 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Hóa đơn
            </button>
          </div>

          {!laManHinhNho && (
            <button
              type="button"
              onClick={() =>
                setCheDoXem(
                  cheDoXem === "PDF_EMBED" ? "TRUC_TIEP" : "PDF_EMBED"
                )
              }
              className="cursor-pointer rounded-xl border border-slate-200 bg-slate-100 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-200"
            >
              {cheDoXem === "PDF_EMBED"
                ? "Xem trang A4 trực tiếp"
                : "Xem bằng PDF Viewer"}
            </button>
          )}

          <button
            type="button"
            onClick={() => xuLyTaiFilePdf(false)}
            disabled={dangTaiVe}
            className="cursor-pointer rounded-xl border border-teal-300 bg-[#00FFCC] px-3.5 py-2 text-xs font-bold text-slate-900 shadow-2xs hover:bg-[#00e6b8] disabled:opacity-60"
          >
            {dangTaiVe ? "Đang tải..." : "Tải PDF A4"}
          </button>

          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
          >
            Đóng
          </button>
        </div>
      </div>

      <div className="relative flex-1 overflow-x-auto overflow-y-auto bg-slate-100">
        {cheDoXem === "PDF_EMBED" && !laManHinhNho ? (
          <div className="h-full w-full overflow-hidden bg-white">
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
            className="mx-auto flex justify-center py-3 sm:py-6"
            style={{
              height:
                tyLeScale < 1
                  ? `${Math.ceil(chieuCaoGiay * tyLeScale) + 24}px`
                  : "auto",
            }}
          >
            <div
              ref={paperRef}
              style={{
                width: "210mm",
                minWidth: "210mm",
                transform: tyLeScale < 1 ? `scale(${tyLeScale})` : "none",
                transformOrigin: "top center",
              }}
              className="rounded-sm border border-slate-300 bg-white px-[15mm] py-[15mm] pl-[18mm] text-black shadow-xl"
            >
              <HopDongA4View
                hopDong={hopDong}
                maNDDungTen={maNDDungTen}
                tabHienThi={tabHienThi}
              />
            </div>
          </div>
        )}

        <div className="pointer-events-none fixed top-0 -left-[9999px] w-[177mm] bg-white text-black">
          <HopDongA4View
            hopDong={hopDong}
            maNDDungTen={maNDDungTen}
            tabHienThi={tabHienThi}
            contractRef={contractRef}
          />
        </div>
      </div>
    </div>
  );
}