// server/src/app/models/tamTru.model.js
const db = require('../../database/db');
const { decryptAES } = require('../../utils/crypto.util');

const safeDecrypt = (value) => {
  if (value === null || value === undefined || value === '') return value;
  const str = String(value).trim();
  if (!str) return value;
  try {
    return decryptAES(str);
  } catch {
    return str;
  }
};

const decryptTamTruRow = (row) => {
  if (!row || typeof row !== 'object') return row;
  const out = { ...row };
  for (const field of ['CCCD', 'NoiCap', 'SDT', 'DiaChiThuongTru', 'SDTQuanLy']) {
    if (field in out && out[field]) {
      out[field] = safeDecrypt(out[field]);
    }
  }
  return out;
};

const SUBQUERY_KE_TIEP_VA_GIA_HAN = `
  (
    SELECT hd_sau.MaHDT
    FROM HopDongThue hd_sau
    INNER JOIN ChiTietHopDongThue ct_sau ON hd_sau.MaHDT = ct_sau.MaHDT
    WHERE hd_sau.MaHDTCu = ct.MaHDT
      AND hd_sau.MaPhong = hd.MaPhong
      AND ct_sau.MaND = ct.MaND
    ORDER BY hd_sau.MaHDT DESC
    LIMIT 1
  ) AS MaHDTKeTiep,
  EXISTS (
    SELECT 1
    FROM ChiTietHopDongThue ct_cu
    WHERE hd.MaHDTCu IS NOT NULL
      AND ct_cu.MaHDT = hd.MaHDTCu
      AND ct_cu.MaND = ct.MaND
      AND ct_cu.TamTru IN ('DaDangKy', 'DaGiaHan')
  ) AS CoTamTruKyTruoc,
  (
    hd.MaHDTCu IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM ChiTietHopDongThue ct_dd_cu
      INNER JOIN ChiTietHopDongThue ct_dd_moi ON ct_dd_moi.MaHDT = hd.MaHDT
      WHERE ct_dd_cu.MaHDT = hd.MaHDTCu
        AND ct_dd_cu.VaiTro = 'DaiDien'
        AND ct_dd_moi.VaiTro = 'DaiDien'
        AND ct_dd_cu.MaND != ct_dd_moi.MaND
    )
  ) AS DaDoiDaiDien
`;

const TamTruModel = {
  // 1. Lấy danh sách tạm trú theo quyền & khu (Lọc trangThai và keyword thực hiện ở Controller để thống kê luôn đúng)
  getDanhSachQuanLy: async ({ maND, quyen, maKhu = '' }) => {
    let sql = `
      SELECT
        ct.MaHDT,
        ct.MaND,
        ct.VaiTro,
        ct.TamTru,
        ct.HinhThucTamTru,
        DATE_FORMAT(ct.NgayVao, '%Y-%m-%d') AS NgayVao,
        DATE_FORMAT(ct.NgayDi, '%Y-%m-%d') AS NgayDi,
        DATE_FORMAT(ct.NgayBDTamTru, '%Y-%m-%d') AS NgayBDTamTru,
        DATE_FORMAT(ct.NgayKTTamTru, '%Y-%m-%d') AS NgayKTTamTru,
        hd.MaPhong,
        hd.MaHDTCu,
        DATE_FORMAT(hd.NgayKy, '%Y-%m-%d') AS NgayKyHopDong,
        DATE_FORMAT(hd.NgayBD, '%Y-%m-%d') AS NgayBDHopDong,
        DATE_FORMAT(hd.NgayKT, '%Y-%m-%d') AS NgayKTHopDong,
        hd.TrangThai AS TrangThaiHopDong,
        ${SUBQUERY_KE_TIEP_VA_GIA_HAN},
        p.TenPhong,
        p.TrangThai AS TrangThaiPhong,
        k.MaKhu,
        k.TenKhu,
        k.DiaChi AS DiaChiKhu,
        k.MaND AS MaQuanLyKhu,
        nd.TenTK,
        COALESCE(tt.HoTen, nd.TenTK) AS HoTen,
        tt.GioiTinh,
        tt.NamSinh,
        tt.CCCD,
        DATE_FORMAT(tt.NgayCap, '%Y-%m-%d') AS NgayCap,
        tt.NoiCap,
        tt.SDT,
        tt.DiaChi AS DiaChiThuongTru
      FROM ChiTietHopDongThue ct
      INNER JOIN HopDongThue hd ON ct.MaHDT = hd.MaHDT
      INNER JOIN Phong p ON hd.MaPhong = p.MaPhong
      INNER JOIN KhuTro k ON p.MaKhu = k.MaKhu
      INNER JOIN NguoiDung nd ON ct.MaND = nd.MaND
      LEFT JOIN ThongTinCaNhan tt ON nd.MaND = tt.MaND
      WHERE 1 = 1
    `;
    const params = [];

    if (quyen !== 'ChuTro') {
      sql += ` AND k.MaND = ?`;
      params.push(Number(maND));
    }

    if (maKhu) {
      sql += ` AND k.MaKhu = ?`;
      params.push(Number(maKhu));
    }

    sql += `
      ORDER BY
        hd.MaHDT DESC,
        CASE WHEN ct.VaiTro = 'DaiDien' THEN 0 ELSE 1 END ASC
    `;

    const [rows] = await db.execute(sql, params);
    return rows.map(decryptTamTruRow);
  },

  // 2. Lấy danh sách tạm trú của bản thân Người thuê
  getCuaNguoiThue: async (maND) => {
    const sql = `
      SELECT
        ct.MaHDT,
        ct.MaND,
        ct.VaiTro,
        ct.TamTru,
        ct.HinhThucTamTru,
        DATE_FORMAT(ct.NgayVao, '%Y-%m-%d') AS NgayVao,
        DATE_FORMAT(ct.NgayDi, '%Y-%m-%d') AS NgayDi,
        DATE_FORMAT(ct.NgayBDTamTru, '%Y-%m-%d') AS NgayBDTamTru,
        DATE_FORMAT(ct.NgayKTTamTru, '%Y-%m-%d') AS NgayKTTamTru,
        hd.MaPhong,
        hd.MaHDTCu,
        DATE_FORMAT(hd.NgayKy, '%Y-%m-%d') AS NgayKyHopDong,
        DATE_FORMAT(hd.NgayBD, '%Y-%m-%d') AS NgayBDHopDong,
        DATE_FORMAT(hd.NgayKT, '%Y-%m-%d') AS NgayKTHopDong,
        hd.TrangThai AS TrangThaiHopDong,
        ${SUBQUERY_KE_TIEP_VA_GIA_HAN},
        p.TenPhong,
        k.MaKhu,
        k.TenKhu,
        k.DiaChi AS DiaChiKhu,
        k.MaND AS MaQuanLyKhu,
        COALESCE(ttql.HoTen, ndql.TenTK) AS TenQuanLy,
        ttql.SDT AS SDTQuanLy
      FROM ChiTietHopDongThue ct
      INNER JOIN HopDongThue hd ON ct.MaHDT = hd.MaHDT
      INNER JOIN Phong p ON hd.MaPhong = p.MaPhong
      INNER JOIN KhuTro k ON p.MaKhu = k.MaKhu
      LEFT JOIN NguoiDung ndql ON k.MaND = ndql.MaND
      LEFT JOIN ThongTinCaNhan ttql ON k.MaND = ttql.MaND
      WHERE ct.MaND = ?
      ORDER BY
        CASE WHEN hd.TrangThai = 'ConHieuLuc' AND ct.NgayDi IS NULL THEN 0 ELSE 1 END ASC,
        hd.MaHDT DESC
    `;
    const [rows] = await db.execute(sql, [Number(maND)]);
    return rows.map(decryptTamTruRow);
  },

  // 3. Lấy thông tin 1 bản ghi tạm trú theo (MaHDT, MaND) kèm hồ sơ nhân khẩu
  getOne: async (maHDT, maND) => {
    const sql = `
      SELECT
        ct.MaHDT,
        ct.MaND,
        ct.VaiTro,
        ct.TamTru,
        ct.HinhThucTamTru,
        DATE_FORMAT(ct.NgayVao, '%Y-%m-%d') AS NgayVao,
        DATE_FORMAT(ct.NgayDi, '%Y-%m-%d') AS NgayDi,
        DATE_FORMAT(ct.NgayBDTamTru, '%Y-%m-%d') AS NgayBDTamTru,
        DATE_FORMAT(ct.NgayKTTamTru, '%Y-%m-%d') AS NgayKTTamTru,
        hd.MaPhong,
        hd.MaHDTCu,
        hd.TrangThai AS TrangThaiHopDong,
        DATE_FORMAT(hd.NgayKy, '%Y-%m-%d') AS NgayKyHopDong,
        DATE_FORMAT(hd.NgayBD, '%Y-%m-%d') AS NgayBDHopDong,
        DATE_FORMAT(hd.NgayKT, '%Y-%m-%d') AS NgayKTHopDong,
        ${SUBQUERY_KE_TIEP_VA_GIA_HAN},
        p.TenPhong,
        k.MaKhu,
        k.TenKhu,
        k.DiaChi AS DiaChiKhu,
        k.MaND AS MaQuanLyKhu,
        COALESCE(tt.HoTen, nd.TenTK) AS HoTen,
        tt.CCCD,
        DATE_FORMAT(tt.NgayCap, '%Y-%m-%d') AS NgayCap,
        tt.NoiCap,
        tt.DiaChi AS DiaChiThuongTru
      FROM ChiTietHopDongThue ct
      INNER JOIN HopDongThue hd ON ct.MaHDT = hd.MaHDT
      INNER JOIN Phong p ON hd.MaPhong = p.MaPhong
      INNER JOIN KhuTro k ON p.MaKhu = k.MaKhu
      INNER JOIN NguoiDung nd ON ct.MaND = nd.MaND
      LEFT JOIN ThongTinCaNhan tt ON nd.MaND = tt.MaND
      WHERE ct.MaHDT = ? AND ct.MaND = ?
      LIMIT 1
    `;
    const [rows] = await db.execute(sql, [Number(maHDT), Number(maND)]);
    return rows[0] ? decryptTamTruRow(rows[0]) : null;
  },

  // 4. Lấy thông tin Chủ trọ (hỗ trợ người thuê tự khai báo VNeID)
  getThongTinChuTro: async () => {
    const sql = `
      SELECT
        nd.MaND,
        COALESCE(tt.HoTen, nd.TenTK) AS HoTen,
        tt.CCCD,
        tt.SDT
      FROM NguoiDung nd
      LEFT JOIN ThongTinCaNhan tt ON nd.MaND = tt.MaND
      WHERE nd.Quyen = 'ChuTro'
      ORDER BY nd.MaND ASC
      LIMIT 1
    `;
    const [rows] = await db.execute(sql);
    return rows[0] ? decryptTamTruRow(rows[0]) : null;
  },

  // 5. Lấy danh sách Khu trọ theo quyền (Fail-closed: chỉ ChuTro mới xem toàn bộ)
  getKhuTroByRole: async (maND, quyen) => {
    if (quyen === 'ChuTro') {
      const [rows] = await db.execute(
        `SELECT MaKhu, TenKhu, DiaChi FROM KhuTro ORDER BY MaKhu ASC`
      );
      return rows;
    }
    if (quyen === 'QuanLy') {
      const [rows] = await db.execute(
        `SELECT MaKhu, TenKhu, DiaChi FROM KhuTro WHERE MaND = ? ORDER BY MaKhu ASC`,
        [Number(maND)]
      );
      return rows;
    }
    return [];
  },

  // 6. Người thuê chọn hình thức làm tạm trú -> chuyển sang DangCho
  chonHinhThuc: async (maHDT, maND, hinhThuc) => {
    const [result] = await db.execute(
      `UPDATE ChiTietHopDongThue
       SET TamTru = 'DangCho', HinhThucTamTru = ?
       WHERE MaHDT = ? AND MaND = ?`,
      [hinhThuc, Number(maHDT), Number(maND)]
    );
    return result.affectedRows > 0;
  },

  // 7. Chủ trọ / Quản lý xác nhận đã tạm trú hoặc đã gia hạn + lưu thời hạn
  xacNhanDaTamTru: async (
    maHDT,
    maND,
    ngayBDTamTru,
    ngayKTTamTru,
    hinhThuc = null,
    laGiaHan = false
  ) => {
    const targetStatus = laGiaHan ? 'DaGiaHan' : 'DaDangKy';
    const sql = `
      UPDATE ChiTietHopDongThue
      SET TamTru = ?,
          HinhThucTamTru = COALESCE(?, HinhThucTamTru, 'ChuTroLamGiup'),
          NgayBDTamTru = ?,
          NgayKTTamTru = ?
      WHERE MaHDT = ? AND MaND = ?
    `;

    try {
      const [result] = await db.execute(sql, [
        targetStatus,
        hinhThuc,
        ngayBDTamTru,
        ngayKTTamTru,
        Number(maHDT),
        Number(maND),
      ]);
      return { updated: result.affectedRows > 0, trangThaiDaLuu: targetStatus };
    } catch (error) {
      // Fallback an toàn nếu cột TamTru là ENUM chưa thêm giá trị 'DaGiaHan'
      if (
        laGiaHan &&
        (error.errno === 1265 || error.code === 'WARN_DATA_TRUNCATED')
      ) {
        const [result] = await db.execute(sql, [
          'DaDangKy',
          hinhThuc,
          ngayBDTamTru,
          ngayKTTamTru,
          Number(maHDT),
          Number(maND),
        ]);
        return { updated: result.affectedRows > 0, trangThaiDaLuu: 'DaDangKy' };
      }
      throw error;
    }
  },

  // 8. Chủ trọ / Quản lý xác nhận đã hủy tạm trú
  xacNhanDaHuy: async (maHDT, maND) => {
    const [result] = await db.execute(
      `UPDATE ChiTietHopDongThue
       SET TamTru = 'DaHuy'
       WHERE MaHDT = ? AND MaND = ?`,
      [Number(maHDT), Number(maND)]
    );
    return result.affectedRows > 0;
  },

  // 9. Kiểm tra đã từng gửi thông báo nhắc hủy cho hợp đồng này hay chưa (chống spam khi sửa HĐ nhiều lần)
  daGuiThongBaoNhacHuy: async (maHDT) => {
    const [rows] = await db.execute(
      `SELECT MaTB FROM ThongBao
       WHERE MaTBGoc IS NULL
         AND TieuDe LIKE ?
       LIMIT 1`,
      [`%[Nhắc hủy tạm trú][HĐ #${Number(maHDT)}]%`]
    );
    return rows.length > 0;
  },

  // 10. Tự động tìm MaLTB phù hợp trong bảng LoaiThongBao (không hardcode ID = 3)
  resolveMaLoaiThongBao: async (conn = db) => {
    const [rows] = await conn.execute(
      `SELECT MaLTB, TenLTB
       FROM LoaiThongBao
       ORDER BY
         CASE
           WHEN TenLTB LIKE '%tạm trú%' OR TenLTB LIKE '%Tạm trú%' THEN 0
           WHEN TenLTB LIKE '%hợp đồng%' OR TenLTB LIKE '%Hợp đồng%' THEN 1
           ELSE 2
         END ASC,
         MaLTB ASC
       LIMIT 1`
    );
    return {
      maLTB: rows[0]?.MaLTB || 1,
      tenLTB: rows[0]?.TenLTB || 'Tạm trú & Hợp đồng',
    };
  },

  // 11. Tạo thông báo tự động trong bảng ThongBao + NhanThongBao
  taoThongBaoTuDong: async ({
    ndGui,
    dsNdNhan = [],
    tieuDe,
    noiDung,
    allowSelfNotify = false,
  }) => {
    const uniqueRecipients = [
      ...new Set(
        dsNdNhan
          .map(Number)
          .filter((id) => id > 0 && (allowSelfNotify || id !== Number(ndGui)))
      ),
    ];
    if (uniqueRecipients.length === 0) return null;

    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      const { maLTB, tenLTB } = await TamTruModel.resolveMaLoaiThongBao(conn);

      const [resTB] = await conn.execute(
        `INSERT INTO ThongBao (NDGui, MaLTB, TieuDe, NoiDung, NgayGui)
         VALUES (?, ?, ?, ?, NOW())`,
        [Number(ndGui), maLTB, tieuDe, noiDung]
      );
      const maTB = resTB.insertId;

      for (const ndNhan of uniqueRecipients) {
        await conn.execute(
          `INSERT INTO NhanThongBao (MaTB, NDNhan, TrangThai)
           VALUES (?, ?, 'ChuaDoc')`,
          [maTB, ndNhan]
        );
      }

      await conn.commit();
      return {
        thongBao: {
          MaTB: maTB,
          NDGui: Number(ndGui),
          MaLTB: maLTB,
          TenLTB: tenLTB,
          TieuDe: tieuDe,
          NoiDung: noiDung,
          NgayGui: new Date().toISOString(),
          TrangThai: 'ChuaDoc',
        },
        dsNguoiNhan: uniqueRecipients,
      };
    } catch (error) {
      await conn.rollback();
      throw error;
    } finally {
      conn.release();
    }
  },
};

module.exports = TamTruModel;