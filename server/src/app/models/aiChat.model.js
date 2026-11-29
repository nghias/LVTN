// server/src/app/models/aiChat.model.js
const db = require('../../database/db');
const cryptoUtil = require('../../utils/crypto.util');

const safeDecryptPhone = (rawVal) => {
  if (!rawVal) return '';
  const str = String(rawVal).trim();
  if (/^[0-9+\-\s.]{8,15}$/.test(str)) {
    return str.replace(/[^0-9]/g, '');
  }
  try {
    if (typeof cryptoUtil.decrypt === 'function') {
      const dec = cryptoUtil.decrypt(str);
      if (dec) return String(dec).replace(/[^0-9]/g, '');
    }
    if (typeof cryptoUtil.decryptText === 'function') {
      const dec = cryptoUtil.decryptText(str);
      if (dec) return String(dec).replace(/[^0-9]/g, '');
    }
  } catch {
    // Bỏ qua nếu không phải chuỗi mã hóa
  }
  return str;
};

const AiChatModel = {
  getRagContextData: async () => {
    // 1. Lấy trực tiếp các phòng đang trống / đang giữ chỗ từ bảng Phong + kiểm tra khóa cọc từ bảng datphong
    const sqlPhongTrong = `
      SELECT
        p.MaPhong,
        p.TenPhong,
        p.DienTich,
        p.Gia,
        p.TrangThai AS TrangThaiPhong,
        k.MaKhu,
        k.TenKhu,
        k.DiaChi AS DiaChiKhu,
        k.MoTa AS MoTaKhu,
        ttql.HoTen AS TenQuanLy,
        ttql.SDT AS SDTQuanLy,
        DATE_FORMAT(dp_lock.ThoiGianHetHanGiu, '%Y-%m-%d %H:%i:%s') AS ThoiGianHetHanGiu,
        CASE
          WHEN p.TrangThai = 'DaDatCoc' OR dp_lock.MaPhong IS NOT NULL THEN 1
          ELSE 0
        END AS DangDuocDatCoc,
        GROUP_CONCAT(DISTINCT ti.TenTI ORDER BY ti.TenTI SEPARATOR ', ') AS DanhSachTienIch
      FROM Phong p
      INNER JOIN KhuTro k ON p.MaKhu = k.MaKhu
      LEFT JOIN NguoiDung ndql ON k.MaND = ndql.MaND
      LEFT JOIN ThongTinCaNhan ttql ON ndql.MaND = ttql.MaND
      LEFT JOIN ChiTietTienIch ctti ON p.MaPhong = ctti.MaPhong
      LEFT JOIN TienIch ti ON ctti.MaTI = ti.MaTI
      LEFT JOIN (
        SELECT MaPhong, MAX(ThoiGianHetHanGiu) AS ThoiGianHetHanGiu
        FROM datphong
        WHERE TrangThai = 'DaDatCoc'
          AND (ThoiGianHetHanGiu IS NULL OR ThoiGianHetHanGiu > NOW())
        GROUP BY MaPhong
      ) dp_lock ON p.MaPhong = dp_lock.MaPhong
      WHERE p.TrangThai IN ('Trong', 'DaDatCoc')
      GROUP BY
        p.MaPhong, p.TenPhong, p.DienTich, p.Gia, p.TrangThai,
        k.MaKhu, k.TenKhu, k.DiaChi, k.MoTa,
        ttql.HoTen, ttql.SDT,
        dp_lock.MaPhong, dp_lock.ThoiGianHetHanGiu
      ORDER BY k.MaKhu ASC, p.Gia ASC, p.TenPhong ASC
    `;

    // 2. Lấy ảnh đại diện ưu tiên (AnhChinh DESC, MaAnh ASC) của từng phòng
    const sqlAnhPhong = `
      SELECT MaPhong, DuongDan
      FROM anhphong
      ORDER BY AnhChinh DESC, MaAnh ASC
    `;

    // 3. Lấy thông tin Chủ trọ (hỗ trợ chung mọi cơ sở)
    const sqlChuTro = `
      SELECT
        nd.MaND,
        tt.HoTen AS TenChuTro,
        tt.SDT AS SDTChuTro,
        tt.Email AS EmailChuTro
      FROM NguoiDung nd
      LEFT JOIN ThongTinCaNhan tt ON nd.MaND = tt.MaND
      WHERE nd.Quyen = 'ChuTro'
      ORDER BY nd.MaND ASC
      LIMIT 1
    `;

    // 4. Lấy danh sách Khu trọ
    const sqlKhuTro = `
      SELECT
        k.MaKhu,
        k.MaND,
        k.TenKhu,
        k.MoTa,
        k.DiaChi,
        tt.HoTen AS TenQuanLy,
        tt.SDT AS SDTQuanLy
      FROM KhuTro k
      LEFT JOIN NguoiDung nd ON k.MaND = nd.MaND
      LEFT JOIN ThongTinCaNhan tt ON nd.MaND = tt.MaND
      ORDER BY k.MaKhu ASC
    `;

    // 5. Lấy bảng Phí dịch vụ (MaDV, TenDV, DonGia, DonViTinh)
    const sqlPhiDichVu = `
      SELECT MaDV, TenDV, DonGia, DonViTinh
      FROM PhiDichVu
      ORDER BY MaDV ASC
    `;

    // 6. Lấy toàn bộ danh mục Tiện ích kèm các phòng trống SẴN SÀNG (chưa bị đặt cọc) có tiện ích đó
    const sqlTienIch = `
      SELECT
        ti.MaTI,
        ti.TenTI,
        ti.MoTa,
        GROUP_CONCAT(
          DISTINCT CASE
            WHEN p.TrangThai = 'Trong' AND dp_lock.MaPhong IS NULL
            THEN p.TenPhong
            ELSE NULL
          END
          ORDER BY p.TenPhong SEPARATOR ', '
        ) AS DanhSachPhongTrongCoTienIch
      FROM TienIch ti
      LEFT JOIN ChiTietTienIch ctti ON ti.MaTI = ctti.MaTI
      LEFT JOIN Phong p ON ctti.MaPhong = p.MaPhong
      LEFT JOIN (
        SELECT DISTINCT MaPhong
        FROM datphong
        WHERE TrangThai = 'DaDatCoc'
          AND (ThoiGianHetHanGiu IS NULL OR ThoiGianHetHanGiu > NOW())
      ) dp_lock ON p.MaPhong = dp_lock.MaPhong
      GROUP BY ti.MaTI, ti.TenTI, ti.MoTa
      ORDER BY ti.MaTI ASC
    `;

    // 7. Lấy đơn giá điện nước hiện hành
    const sqlGiaDienNuoc = `
      SELECT MaGia, GiaDien, GiaNuoc, NgayApDung
      FROM GiaDienNuoc
      ORDER BY NgayApDung DESC, MaGia DESC
      LIMIT 1
    `;

    const [
      [phongRows],
      [anhRows],
      [chuTroRows],
      [khuTroRows],
      [phiDichVuRows],
      [tienIchRows],
      [giaDienNuocRows],
    ] = await Promise.all([
      db.execute(sqlPhongTrong),
      db.execute(sqlAnhPhong).catch(() => [[]]),
      db.execute(sqlChuTro),
      db.execute(sqlKhuTro),
      db.execute(sqlPhiDichVu),
      db.execute(sqlTienIch),
      db.execute(sqlGiaDienNuoc).catch(() => [[]]),
    ]);

    const anhDaiDienMap = new Map();
    for (const img of anhRows || []) {
      const maPhong = Number(img.MaPhong);
      if (!anhDaiDienMap.has(maPhong) && img.DuongDan) {
        anhDaiDienMap.set(maPhong, img.DuongDan);
      }
    }

    const rawChuTro = chuTroRows[0] || {};
    const chuTroInfo = {
      TenChuTro: rawChuTro.TenChuTro || 'Nguyễn Thị Quỳnh Dư',
      SDTChuTro: safeDecryptPhone(rawChuTro.SDTChuTro) || '',
      EmailChuTro: rawChuTro.EmailChuTro || '',
    };

    const khuTroList = (khuTroRows || []).map((k) => ({
      ...k,
      TenQuanLy: k.TenQuanLy || `Quản lý ${k.TenKhu}`,
      SDTQuanLy: safeDecryptPhone(k.SDTQuanLy),
      TenChuTro: chuTroInfo.TenChuTro,
      SDTChuTro: chuTroInfo.SDTChuTro,
    }));

    const allCandidateRooms = (phongRows || []).map((row) => {
      const sdtQuanLy = safeDecryptPhone(row.SDTQuanLy);
      const maPhong = Number(row.MaPhong);
      const dangDuocDatCoc = Number(row.DangDuocDatCoc) === 1;

      return {
        MaTin: maPhong, // Giữ tương thích ngược cho route /tinDang/${MaPhong} và kiểu TinDangItem
        MaPhong: maPhong,
        TenPhong: row.TenPhong,
        TieuDe: `Phòng ${row.TenPhong} - ${row.TenKhu}`,
        DienTich: Number(row.DienTich) || 0,
        Gia: Number(row.Gia) || 0,
        TrangThaiPhong: row.TrangThaiPhong || 'Trong',
        DangDuocDatCoc: dangDuocDatCoc,
        ThoiGianHetHanGiu: row.ThoiGianHetHanGiu || null,
        AnhDaiDien: anhDaiDienMap.get(maPhong) || null,
        MaKhu: Number(row.MaKhu),
        TenKhu: row.TenKhu,
        DiaChiKhu: row.DiaChiKhu || '',
        MoTaKhu: row.MoTaKhu || '',
        DanhSachTienIch: row.DanhSachTienIch || 'Cơ bản',
        TenQuanLy: row.TenQuanLy || `Quản lý ${row.TenKhu}`,
        SDTQuanLy: sdtQuanLy,
        SDT: sdtQuanLy || chuTroInfo.SDTChuTro,
        TenChuTro: chuTroInfo.TenChuTro,
        SDTChuTro: chuTroInfo.SDTChuTro,
      };
    });

    const phongTrongSanSangList = allCandidateRooms.filter(
      (r) => !r.DangDuocDatCoc
    );
    const phongDangDatCocList = allCandidateRooms.filter(
      (r) => r.DangDuocDatCoc
    );

    return {
      phongTrongSanSangList,
      phongDangDatCocList,
      chuTroInfo,
      khuTroList,
      phiDichVuList: phiDichVuRows || [],
      tienIchList: tienIchRows || [],
      giaDienNuoc: giaDienNuocRows?.[0] || {
        GiaDien: 3500,
        GiaNuoc: 15000,
      },
    };
  },
};

module.exports = AiChatModel;