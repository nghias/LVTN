// server/src/app/models/aiChat.model.js
const db = require('../../database/db');
const { decryptAES } = require('../../utils/crypto.util');

const isEncryptedHexFormat = (val) =>
  /^[0-9a-fA-F]{16,64}:[0-9a-fA-F]{16,}(:[0-9a-fA-F]{16,})?$/.test(
    String(val || '').trim()
  );

const safeDecryptText = (rawVal) => {
  if (rawVal === null || rawVal === undefined || rawVal === '') return '';
  const str = String(rawVal).trim();
  if (!str) return '';

  try {
    const dec = decryptAES(str);
    const cleaned = dec ? String(dec).trim() : '';
    if (cleaned && !isEncryptedHexFormat(cleaned)) {
      return cleaned;
    }
  } catch (err) {
    console.error('[AiChatModel] Lỗi giải mã AES:', err.message);
  }

  // Tuyệt đối không trả chuỗi mã hóa thô ra AI Chatbot
  return isEncryptedHexFormat(str) ? '' : str;
};

const safeDecryptPhone = (rawVal) => {
  const plain = safeDecryptText(rawVal);
  if (!plain) return '';
  const digits = plain.replace(/[^0-9]/g, '');
  return digits.length >= 8 ? digits : plain;
};

const AiChatModel = {
  getRagContextData: async () => {
    // 1. Lấy các phòng trống/đang giữ cọc thuộc cơ sở đang hoạt động, dẫn xuất giữ chỗ hoàn toàn từ bảng DatPhong
    const sqlPhongTrong = `
      SELECT
        p.MaPhong,
        p.TenPhong,
        p.DienTich,
        p.Gia,
        CASE
          WHEN dp_lock.MaPhong IS NOT NULL THEN 'DaDatCoc'
          ELSE 'Trong'
        END AS TrangThaiPhong,
        k.MaKhu,
        k.TenKhu,
        k.DiaChi AS DiaChiKhu,
        k.MoTa AS MoTaKhu,
        ttql.HoTen AS TenQuanLy,
        ttql.SDT AS SDTQuanLy,
        DATE_FORMAT(dp_lock.ThoiGianHetHanGiu, '%Y-%m-%d %H:%i:%s') AS ThoiGianHetHanGiu,
        CASE
          WHEN dp_lock.MaPhong IS NOT NULL THEN 1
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
        SELECT
          MaPhong,
          MAX(ThoiGianHetHanGiu) AS ThoiGianHetHanGiu
        FROM DatPhong
        WHERE (
          TrangThai = 'DaDatCoc'
          AND (ThoiGianHetHanGiu IS NULL OR ThoiGianHetHanGiu > NOW())
        ) OR (
          TrangThai = 'DaHoanCoc_ChotThue'
          AND MaHDT IS NULL
        )
        GROUP BY MaPhong
      ) dp_lock ON p.MaPhong = dp_lock.MaPhong
      WHERE k.TrangThai = 'HoatDong'
        AND p.TrangThai IN ('Trong', 'DaDatCoc')
        AND NOT EXISTS (
          SELECT 1
          FROM HopDongThue hd
          WHERE hd.MaPhong = p.MaPhong
            AND hd.TrangThai = 'ConHieuLuc'
        )
      GROUP BY
        p.MaPhong, p.TenPhong, p.DienTich, p.Gia, p.TrangThai,
        k.MaKhu, k.TenKhu, k.DiaChi, k.MoTa,
        ttql.HoTen, ttql.SDT,
        dp_lock.MaPhong, dp_lock.ThoiGianHetHanGiu
      ORDER BY k.MaKhu ASC, p.Gia ASC, p.TenPhong ASC
    `;

    // 2. Lấy ảnh đại diện ưu tiên (AnhChinh DESC, MaAnh ASC) từ bảng AnhPhong
    const sqlAnhPhong = `
      SELECT MaPhong, DuongDan
      FROM AnhPhong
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

    // 4. Lấy danh sách Khu trọ đang hoạt động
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
      WHERE k.TrangThai = 'HoatDong'
      ORDER BY k.MaKhu ASC
    `;

    // 5. Lấy bảng Phí dịch vụ
    const sqlPhiDichVu = `
      SELECT MaDV, TenDV, DonGia, DonViTinh
      FROM PhiDichVu
      ORDER BY MaDV ASC
    `;

    // 6. Lấy danh mục Tiện ích kèm các phòng trống SẴN SÀNG (cơ sở đang hoạt động, chưa cọc, chưa thuê)
    const sqlTienIch = `
      SELECT
        ti.MaTI,
        ti.TenTI,
        ti.MoTa,
        GROUP_CONCAT(
          DISTINCT CASE
            WHEN k.TrangThai = 'HoatDong'
              AND p.TrangThai IN ('Trong', 'DaDatCoc')
              AND dp_lock.MaPhong IS NULL
              AND hd_active.MaPhong IS NULL
            THEN p.TenPhong
            ELSE NULL
          END
          ORDER BY p.TenPhong SEPARATOR ', '
        ) AS DanhSachPhongTrongCoTienIch
      FROM TienIch ti
      LEFT JOIN ChiTietTienIch ctti ON ti.MaTI = ctti.MaTI
      LEFT JOIN Phong p ON ctti.MaPhong = p.MaPhong
      LEFT JOIN KhuTro k ON p.MaKhu = k.MaKhu
      LEFT JOIN (
        SELECT DISTINCT MaPhong
        FROM DatPhong
        WHERE (
          TrangThai = 'DaDatCoc'
          AND (ThoiGianHetHanGiu IS NULL OR ThoiGianHetHanGiu > NOW())
        ) OR (
          TrangThai = 'DaHoanCoc_ChotThue'
          AND MaHDT IS NULL
        )
      ) dp_lock ON p.MaPhong = dp_lock.MaPhong
      LEFT JOIN (
        SELECT DISTINCT MaPhong
        FROM HopDongThue
        WHERE TrangThai = 'ConHieuLuc'
      ) hd_active ON p.MaPhong = hd_active.MaPhong
      GROUP BY ti.MaTI, ti.TenTI, ti.MoTa
      ORDER BY ti.MaTI ASC
    `;

    // 7. Lấy đơn giá điện nước đang hiệu lực (ưu tiên NgayApDung <= CURDATE(), có fallback nếu chưa có mốc quá khứ)
    const sqlGiaDienNuoc = `
      SELECT MaGia, GiaDien, GiaNuoc,
             DATE_FORMAT(NgayApDung, '%Y-%m-%d') AS NgayApDung
      FROM GiaDienNuoc
      ORDER BY (NgayApDung <= CURDATE()) DESC, NgayApDung DESC, MaGia DESC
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
      EmailChuTro: safeDecryptText(rawChuTro.EmailChuTro) || '',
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