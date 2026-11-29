// server/src/app/models/tamTru.model.js
const db = require('../../database/db');

const TamTruModel = {
  // 1. Lấy danh sách tạm trú cho Chủ trọ (tất cả khu) / Quản lý (chỉ khu phụ trách)
  getDanhSachQuanLy: async ({ maND, quyen, maKhu = '', trangThai = '', keyword = '' }) => {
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
        DATE_FORMAT(hd.NgayBD, '%Y-%m-%d') AS NgayBDHopDong,
        DATE_FORMAT(hd.NgayKT, '%Y-%m-%d') AS NgayKTHopDong,
        hd.TrangThai AS TrangThaiHopDong,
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
      FROM chitiethopdongthue ct
      INNER JOIN hopdongthue hd ON ct.MaHDT = hd.MaHDT
      INNER JOIN phong p ON hd.MaPhong = p.MaPhong
      INNER JOIN khutro k ON p.MaKhu = k.MaKhu
      INNER JOIN nguoidung nd ON ct.MaND = nd.MaND
      LEFT JOIN thongtincanhan tt ON nd.MaND = tt.MaND
      WHERE 1 = 1
    `;
    const params = [];

    if (quyen === 'QuanLy') {
      sql += ` AND k.MaND = ?`;
      params.push(Number(maND));
    }

    if (maKhu) {
      sql += ` AND k.MaKhu = ?`;
      params.push(Number(maKhu));
    }

    if (trangThai === 'CanHuy') {
      sql += `
        AND ct.TamTru = 'DaDangKy'
        AND (
          hd.TrangThai IN ('HetHan', 'DaHuy')
          OR hd.NgayKT < CURDATE()
          OR ct.NgayDi IS NOT NULL
        )
      `;
    } else if (trangThai) {
      sql += ` AND ct.TamTru = ?`;
      params.push(trangThai);
    }

    sql += `
      ORDER BY
        CASE
          WHEN ct.TamTru = 'DaDangKy' AND (hd.TrangThai IN ('HetHan', 'DaHuy') OR hd.NgayKT < CURDATE() OR ct.NgayDi IS NOT NULL) THEN 0
          WHEN ct.TamTru = 'DangCho' THEN 1
          WHEN ct.TamTru = 'ChuaDangKy' THEN 2
          WHEN ct.TamTru = 'DaDangKy' THEN 3
          ELSE 4
        END ASC,
        hd.MaHDT DESC,
        CASE WHEN ct.VaiTro = 'DaiDien' THEN 0 ELSE 1 END ASC
    `;

    const [rows] = await db.execute(sql, params);
    return rows;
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
        DATE_FORMAT(hd.NgayBD, '%Y-%m-%d') AS NgayBDHopDong,
        DATE_FORMAT(hd.NgayKT, '%Y-%m-%d') AS NgayKTHopDong,
        hd.TrangThai AS TrangThaiHopDong,
        p.TenPhong,
        k.MaKhu,
        k.TenKhu,
        k.DiaChi AS DiaChiKhu,
        k.MaND AS MaQuanLyKhu,
        ttql.HoTen AS TenQuanLy,
        ttql.SDT AS SDTQuanLy
      FROM chitiethopdongthue ct
      INNER JOIN hopdongthue hd ON ct.MaHDT = hd.MaHDT
      INNER JOIN phong p ON hd.MaPhong = p.MaPhong
      INNER JOIN khutro k ON p.MaKhu = k.MaKhu
      LEFT JOIN thongtincanhan ttql ON k.MaND = ttql.MaND
      WHERE ct.MaND = ?
      ORDER BY
        CASE WHEN hd.TrangThai = 'ConHieuLuc' AND ct.NgayDi IS NULL THEN 0 ELSE 1 END ASC,
        hd.MaHDT DESC
    `;
    const [rows] = await db.execute(sql, [Number(maND)]);
    return rows;
  },

  // 3. Lấy thông tin 1 bản ghi tạm trú theo (MaHDT, MaND)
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
        hd.TrangThai AS TrangThaiHopDong,
        DATE_FORMAT(hd.NgayKT, '%Y-%m-%d') AS NgayKTHopDong,
        p.TenPhong,
        k.MaKhu,
        k.TenKhu,
        k.DiaChi AS DiaChiKhu,
        k.MaND AS MaQuanLyKhu,
        COALESCE(tt.HoTen, nd.TenTK) AS HoTen
      FROM chitiethopdongthue ct
      INNER JOIN hopdongthue hd ON ct.MaHDT = hd.MaHDT
      INNER JOIN phong p ON hd.MaPhong = p.MaPhong
      INNER JOIN khutro k ON p.MaKhu = k.MaKhu
      INNER JOIN nguoidung nd ON ct.MaND = nd.MaND
      LEFT JOIN thongtincanhan tt ON nd.MaND = tt.MaND
      WHERE ct.MaHDT = ? AND ct.MaND = ?
      LIMIT 1
    `;
    const [rows] = await db.execute(sql, [Number(maHDT), Number(maND)]);
    return rows[0] || null;
  },

  // 4. Lấy thông tin Chủ trọ (hỗ trợ người thuê tự khai báo VNeID)
  getThongTinChuTro: async () => {
    const sql = `
      SELECT
        nd.MaND,
        COALESCE(tt.HoTen, nd.TenTK) AS HoTen,
        tt.CCCD,
        tt.SDT
      FROM nguoidung nd
      LEFT JOIN thongtincanhan tt ON nd.MaND = tt.MaND
      WHERE nd.Quyen = 'ChuTro'
      ORDER BY nd.MaND ASC
      LIMIT 1
    `;
    const [rows] = await db.execute(sql);
    return rows[0] || null;
  },

  // 5. Lấy danh sách Khu trọ theo quyền
  getKhuTroByRole: async (maND, quyen) => {
    if (quyen === 'QuanLy') {
      const [rows] = await db.execute(
        `SELECT MaKhu, TenKhu, DiaChi FROM khutro WHERE MaND = ? ORDER BY MaKhu ASC`,
        [Number(maND)]
      );
      return rows;
    }
    const [rows] = await db.execute(
      `SELECT MaKhu, TenKhu, DiaChi FROM khutro ORDER BY MaKhu ASC`
    );
    return rows;
  },

  // 6. Người thuê chọn hình thức làm tạm trú -> chuyển sang DangCho
  chonHinhThuc: async (maHDT, maND, hinhThuc) => {
    const [result] = await db.execute(
      `UPDATE chitiethopdongthue
       SET TamTru = 'DangCho', HinhThucTamTru = ?
       WHERE MaHDT = ? AND MaND = ?`,
      [hinhThuc, Number(maHDT), Number(maND)]
    );
    return result.affectedRows > 0;
  },

  // 7. Chủ trọ / Quản lý xác nhận đã tạm trú + lưu thời hạn
  xacNhanDaTamTru: async (maHDT, maND, ngayBDTamTru, ngayKTTamTru, hinhThuc = null) => {
    const [result] = await db.execute(
      `UPDATE chitiethopdongthue
       SET TamTru = 'DaDangKy',
           HinhThucTamTru = COALESCE(?, HinhThucTamTru, 'ChuTroLamGiup'),
           NgayBDTamTru = ?,
           NgayKTTamTru = ?
       WHERE MaHDT = ? AND MaND = ?`,
      [hinhThuc, ngayBDTamTru, ngayKTTamTru, Number(maHDT), Number(maND)]
    );
    return result.affectedRows > 0;
  },

  // 8. Chủ trọ / Quản lý xác nhận đã hủy tạm trú
  xacNhanDaHuy: async (maHDT, maND) => {
    const [result] = await db.execute(
      `UPDATE chitiethopdongthue
       SET TamTru = 'DaHuy'
       WHERE MaHDT = ? AND MaND = ?`,
      [Number(maHDT), Number(maND)]
    );
    return result.affectedRows > 0;
  },

  // 9. Tạo thông báo tự động trong bảng ThongBao + NhanThongBao (MaLTB = 3: Tạm trú & Hợp đồng)
  taoThongBaoTuDong: async ({ ndGui, dsNdNhan = [], tieuDe, noiDung }) => {
    const uniqueRecipients = [
      ...new Set(dsNdNhan.map(Number).filter((id) => id > 0 && id !== Number(ndGui))),
    ];
    if (uniqueRecipients.length === 0) return null;

    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      const [resTB] = await conn.execute(
        `INSERT INTO thongbao (NDGui, MaLTB, TieuDe, NoiDung, NgayGui)
         VALUES (?, 3, ?, ?, NOW())`,
        [Number(ndGui), tieuDe, noiDung]
      );
      const maTB = resTB.insertId;

      for (const ndNhan of uniqueRecipients) {
        await conn.execute(
          `INSERT INTO nhanthongbao (MaTB, NDNhan, TrangThai)
           VALUES (?, ?, 'ChuaDoc')`,
          [maTB, ndNhan]
        );
      }

      await conn.commit();
      return {
        thongBao: {
          MaTB: maTB,
          NDGui: Number(ndGui),
          MaLTB: 3,
          TenLTB: 'Tạm trú & Hợp đồng',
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