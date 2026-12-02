// server/src/app/models/chiSoDienNuoc.model.js
const db = require('../../database/db');

const ChiSoDienNuocModel = {
  // 1. Lấy toàn bộ danh sách chỉ số điện nước (sắp xếp mới nhất lên đầu)
  getAll: async () => {
    const sql = `
      SELECT MaCS, MaPhong, SoDienCu, SoDienMoi, SoNuocCu, SoNuocMoi,
             DATE_FORMAT(NgayGhi, '%Y-%m-%d') AS NgayGhi
      FROM ChiSoDienNuoc
      ORDER BY NgayGhi DESC, MaCS DESC
    `;
    const [rows] = await db.execute(sql);
    return rows;
  },

  // 2. Lấy danh sách chỉ số theo danh sách MaPhong
  getByMaPhongList: async (maPhongIds = []) => {
    if (!Array.isArray(maPhongIds) || maPhongIds.length === 0) return [];
    const placeholders = maPhongIds.map(() => '?').join(',');
    const sql = `
      SELECT MaCS, MaPhong, SoDienCu, SoDienMoi, SoNuocCu, SoNuocMoi,
             DATE_FORMAT(NgayGhi, '%Y-%m-%d') AS NgayGhi
      FROM ChiSoDienNuoc
      WHERE MaPhong IN (${placeholders})
      ORDER BY NgayGhi DESC, MaCS DESC
    `;
    const [rows] = await db.execute(sql, maPhongIds.map(Number));
    return rows;
  },

  // 3. Lấy chi tiết 1 bản ghi theo MaCS
  getById: async (maCS) => {
    const sql = `
      SELECT MaCS, MaPhong, SoDienCu, SoDienMoi, SoNuocCu, SoNuocMoi,
             DATE_FORMAT(NgayGhi, '%Y-%m-%d') AS NgayGhi
      FROM ChiSoDienNuoc
      WHERE MaCS = ?
      LIMIT 1
    `;
    const [rows] = await db.execute(sql, [Number(maCS)]);
    return rows[0] || null;
  },

  // 4. Lấy bản ghi chỉ số gần nhất của 1 phòng
  getLatestByMaPhong: async (maPhong) => {
    const sql = `
      SELECT MaCS, MaPhong, SoDienCu, SoDienMoi, SoNuocCu, SoNuocMoi,
             DATE_FORMAT(NgayGhi, '%Y-%m-%d') AS NgayGhi
      FROM ChiSoDienNuoc
      WHERE MaPhong = ?
      ORDER BY NgayGhi DESC, MaCS DESC
      LIMIT 1
    `;
    const [rows] = await db.execute(sql, [Number(maPhong)]);
    return rows[0] || null;
  },

  // 5. Lấy toàn bộ bản ghi chỉ số trong cùng tháng (YYYY-MM) của 1 phòng (chỉ truy vấn bảng ChiSoDienNuoc)
  getByPhongAndMonth: async (maPhong, ngayHoacThang, excludeMaCS = null) => {
    const kyThang = String(ngayHoacThang || '').slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(kyThang)) return [];

    let sql = `
      SELECT MaCS, MaPhong, SoDienCu, SoDienMoi, SoNuocCu, SoNuocMoi,
             DATE_FORMAT(NgayGhi, '%Y-%m-%d') AS NgayGhi
      FROM ChiSoDienNuoc
      WHERE MaPhong = ?
        AND DATE_FORMAT(NgayGhi, '%Y-%m') = ?
    `;
    const params = [Number(maPhong), kyThang];

    if (excludeMaCS !== null && excludeMaCS !== undefined) {
      sql += ` AND MaCS != ?`;
      params.push(Number(excludeMaCS));
    }

    sql += ` ORDER BY NgayGhi DESC, MaCS DESC`;
    const [rows] = await db.execute(sql, params);
    return rows;
  },

  // 6. Kiểm tra trùng kỳ ghi (giữ tương thích ngược nếu nơi khác đang gọi)
  checkExistsInMonth: async (maPhong, ngayGhi, excludeMaCS = null) => {
    const rows = await ChiSoDienNuocModel.getByPhongAndMonth(
      maPhong,
      ngayGhi,
      excludeMaCS
    );
    return rows[0] || null;
  },

  // 7. Thêm chỉ số điện nước mới
  create: async ({ MaPhong, SoDienCu, SoDienMoi, SoNuocCu, SoNuocMoi, NgayGhi }) => {
    const sql = `
      INSERT INTO ChiSoDienNuoc (MaPhong, SoDienCu, SoDienMoi, SoNuocCu, SoNuocMoi, NgayGhi)
      VALUES (?, ?, ?, ?, ?, ?)
    `;
    const [result] = await db.execute(sql, [
      Number(MaPhong),
      Number(SoDienCu),
      Number(SoDienMoi),
      Number(SoNuocCu),
      Number(SoNuocMoi),
      NgayGhi,
    ]);
    return result.insertId;
  },

  // 8. Cập nhật toàn bộ bản ghi chỉ số điện nước
  update: async (maCS, { MaPhong, SoDienCu, SoDienMoi, SoNuocCu, SoNuocMoi, NgayGhi }) => {
    const sql = `
      UPDATE ChiSoDienNuoc
      SET MaPhong = ?, SoDienCu = ?, SoDienMoi = ?, SoNuocCu = ?, SoNuocMoi = ?, NgayGhi = ?
      WHERE MaCS = ?
    `;
    const [result] = await db.execute(sql, [
      Number(MaPhong),
      Number(SoDienCu),
      Number(SoDienMoi),
      Number(SoNuocCu),
      Number(SoNuocMoi),
      NgayGhi,
      Number(maCS),
    ]);
    return result.affectedRows > 0;
  },

  // 9. Cập nhật nhanh SoDienMoi & SoNuocMoi (dùng khi HoaDonController sửa hóa đơn)
  updateReadings: async (maCS, { SoDienMoi, SoNuocMoi }) => {
    const sql = `
      UPDATE ChiSoDienNuoc
      SET SoDienMoi = ?, SoNuocMoi = ?
      WHERE MaCS = ?
    `;
    const [result] = await db.execute(sql, [
      Number(SoDienMoi),
      Number(SoNuocMoi),
      Number(maCS),
    ]);
    return result.affectedRows > 0;
  },

  // 10. Xóa chỉ số điện nước
  delete: async (maCS) => {
    const sql = `DELETE FROM ChiSoDienNuoc WHERE MaCS = ?`;
    const [result] = await db.execute(sql, [Number(maCS)]);
    return result.affectedRows > 0;
  },
};

module.exports = ChiSoDienNuocModel;