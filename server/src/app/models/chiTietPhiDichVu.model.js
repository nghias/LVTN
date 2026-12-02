// server/src/app/models/chiTietPhiDichVu.model.js
const db = require('../../database/db');

const TABLE_NAME = 'ChiTietPhiDichVu';

const ChiTietPhiDichVuModel = {
  // 1. Lấy toàn bộ bản ghi kèm trạng thái hợp đồng để thống kê chính xác
  getAll: async () => {
    const sql = `
      SELECT ct.MaHDT, ct.MaDV, ct.SoLuong, hd.TrangThai AS TrangThaiHopDong
      FROM ${TABLE_NAME} ct
      INNER JOIN HopDongThue hd ON ct.MaHDT = hd.MaHDT
    `;
    const [rows] = await db.execute(sql);
    return rows;
  },

  // 2. Lấy danh sách hợp đồng sử dụng 1 dịch vụ (MaDV)
  getByMaDV: async (maDV) => {
    const sql = `
      SELECT ct.MaHDT, ct.MaDV, ct.SoLuong, hd.TrangThai AS TrangThaiHopDong
      FROM ${TABLE_NAME} ct
      INNER JOIN HopDongThue hd ON ct.MaHDT = hd.MaHDT
      WHERE ct.MaDV = ?
    `;
    const [rows] = await db.execute(sql, [Number(maDV)]);
    return rows;
  },

  // 3. Lấy danh sách dịch vụ đã đăng ký của 1 hợp đồng
  getByMaHDT: async (maHDT, conn = db) => {
    const sql = `
      SELECT MaHDT, MaDV, SoLuong
      FROM ${TABLE_NAME}
      WHERE MaHDT = ?
    `;
    const [rows] = await conn.execute(sql, [Number(maHDT)]);
    return rows;
  },

  // 4. Lấy danh sách dịch vụ của nhiều hợp đồng cùng lúc
  getByMaHDTList: async (maHDTIds = []) => {
    if (!Array.isArray(maHDTIds) || maHDTIds.length === 0) return [];
    const placeholders = maHDTIds.map(() => '?').join(',');
    const sql = `
      SELECT MaHDT, MaDV, SoLuong
      FROM ${TABLE_NAME}
      WHERE MaHDT IN (${placeholders})
    `;
    const [rows] = await db.execute(sql, maHDTIds.map(Number));
    return rows;
  },

  // 5. Đếm tổng số hợp đồng (kể cả lịch sử) đang tham chiếu tới MaDV -> kiểm tra ràng buộc khóa ngoại trước khi xóa
  countByMaDV: async (maDV) => {
    const sql = `
      SELECT
        COUNT(*) AS tongHopDong,
        SUM(CASE WHEN hd.TrangThai = 'ConHieuLuc' THEN 1 ELSE 0 END) AS hopDongConHieuLuc
      FROM ${TABLE_NAME} ct
      INNER JOIN HopDongThue hd ON ct.MaHDT = hd.MaHDT
      WHERE ct.MaDV = ?
    `;
    const [rows] = await db.execute(sql, [Number(maDV)]);
    return {
      tongHopDong: Number(rows[0]?.tongHopDong || 0),
      hopDongConHieuLuc: Number(rows[0]?.hopDongConHieuLuc || 0),
    };
  },

  // 6. Gán dịch vụ vào hợp đồng (an toàn trong Transaction, chống trùng khóa chính)
  create: async (maHDT, maDV, soLuong = 1, conn = db) => {
    const qty = Math.max(1, Math.floor(Number(soLuong)) || 1);
    const sql = `
      INSERT INTO ${TABLE_NAME} (MaHDT, MaDV, SoLuong)
      VALUES (?, ?, ?)
      ON DUPLICATE KEY UPDATE SoLuong = VALUES(SoLuong)
    `;
    await conn.execute(sql, [Number(maHDT), Number(maDV), qty]);
    return true;
  },

  // 7. Thay thế danh sách dịch vụ của 1 hợp đồng trong Transaction (kèm kiểm tra tồn tại MaDV)
  replaceByMaHDT: async (maHDT, mapDichVu, conn = db) => {
    const maDVList = Array.from(mapDichVu.keys());
    if (maDVList.length > 0) {
      const placeholders = maDVList.map(() => '?').join(',');
      const [validRows] = await conn.execute(
        `SELECT MaDV FROM PhiDichVu WHERE MaDV IN (${placeholders})`,
        maDVList
      );
      if (validRows.length !== maDVList.length) {
        const validSet = new Set(validRows.map((r) => Number(r.MaDV)));
        const invalidIds = maDVList.filter((id) => !validSet.has(Number(id)));
        throw new Error(`Phí dịch vụ không tồn tại (MaDV: ${invalidIds.join(', ')})!`);
      }
    }

    await conn.execute(`DELETE FROM ${TABLE_NAME} WHERE MaHDT = ?`, [Number(maHDT)]);

    for (const [maDV, soLuong] of mapDichVu.entries()) {
      await ChiTietPhiDichVuModel.create(maHDT, maDV, soLuong, conn);
    }
    return true;
  },

  // 8. Xóa toàn bộ dịch vụ của 1 hợp đồng
  deleteByMaHDT: async (maHDT, conn = db) => {
    const sql = `DELETE FROM ${TABLE_NAME} WHERE MaHDT = ?`;
    await conn.execute(sql, [Number(maHDT)]);
    return true;
  },

  // 9. Xóa theo MaDV
  deleteByMaDV: async (maDV, conn = db) => {
    const sql = `DELETE FROM ${TABLE_NAME} WHERE MaDV = ?`;
    await conn.execute(sql, [Number(maDV)]);
    return true;
  },
};

module.exports = ChiTietPhiDichVuModel;