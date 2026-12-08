// server/src/app/models/chiTietTienIch.model.js
const db = require('../../database/db');

const ChiTietTienIchModel = {
  // 1. Lấy toàn bộ dữ liệu ChiTietTienIch
  getAll: async (conn = db) => {
    const sql = `SELECT MaPhong, MaTI FROM ChiTietTienIch`;
    const [rows] = await conn.execute(sql);
    return rows;
  },

  // 2. Lấy danh sách phòng đang gắn 1 tiện ích (MaTI)
  getByMaTI: async (maTI, conn = db) => {
    const sql = `
      SELECT MaPhong, MaTI
      FROM ChiTietTienIch
      WHERE MaTI = ?
    `;
    const [rows] = await conn.execute(sql, [Number(maTI)]);
    return rows;
  },

  // 3. Lấy danh sách MaTI của 1 phòng (MaPhong)
  getByMaPhong: async (maPhong, conn = db) => {
    const sql = `
      SELECT MaPhong, MaTI
      FROM ChiTietTienIch
      WHERE MaPhong = ?
    `;
    const [rows] = await conn.execute(sql, [Number(maPhong)]);
    return rows;
  },

  // 4. Lấy danh sách MaTI của nhiều phòng cùng lúc
  getByMaPhongList: async (maPhongIds = [], conn = db) => {
    if (!maPhongIds || maPhongIds.length === 0) return [];
    const placeholders = maPhongIds.map(() => '?').join(',');
    const sql = `
      SELECT MaPhong, MaTI
      FROM ChiTietTienIch
      WHERE MaPhong IN (${placeholders})
    `;
    const [rows] = await conn.execute(sql, maPhongIds.map(Number));
    return rows;
  },

  // 5. Đếm tổng số phòng đang sử dụng 1 tiện ích
  countByMaTI: async (maTI, conn = db) => {
    const sql = `SELECT COUNT(*) AS total FROM ChiTietTienIch WHERE MaTI = ?`;
    const [rows] = await conn.execute(sql, [Number(maTI)]);
    return Number(rows[0]?.total || 0);
  },

  // 6. Gán tiện ích cho phòng (INSERT IGNORE tránh lỗi trùng PK(MaPhong, MaTI))
  create: async (maPhong, maTI, conn = db) => {
    const sql = `INSERT IGNORE INTO ChiTietTienIch (MaPhong, MaTI) VALUES (?, ?)`;
    await conn.execute(sql, [Number(maPhong), Number(maTI)]);
    return true;
  },

  // Đồng bộ toàn bộ tiện ích của 1 phòng
  replaceByMaPhong: async (maPhong, maTIList = [], conn = db) => {
    const idPhong = Number(maPhong);
    await conn.execute(`DELETE FROM ChiTietTienIch WHERE MaPhong = ?`, [idPhong]);

    const uniqueIds = [
      ...new Set(
        (Array.isArray(maTIList) ? maTIList : [])
          .map((id) => Number(id))
          .filter((id) => Number.isInteger(id) && id > 0)
      ),
    ];

    for (const maTI of uniqueIds) {
      await conn.execute(
        `INSERT IGNORE INTO ChiTietTienIch (MaPhong, MaTI) VALUES (?, ?)`,
        [idPhong, maTI]
      );
    }
    return true;
  },

  // 7. Xóa toàn bộ tiện ích của 1 phòng (dùng bên Quản lý Phòng trọ)
  deleteByMaPhong: async (maPhong, conn = db) => {
    const sql = `DELETE FROM ChiTietTienIch WHERE MaPhong = ?`;
    await conn.execute(sql, [Number(maPhong)]);
    return true;
  },

  // 8. Xóa toàn bộ phòng đang gắn 1 tiện ích (dùng khi Chủ trọ cập nhật toàn hệ thống)
  deleteByMaTI: async (maTI, conn = db) => {
    const sql = `DELETE FROM ChiTietTienIch WHERE MaTI = ?`;
    await conn.execute(sql, [Number(maTI)]);
    return true;
  },

  // 9. Chỉ xóa các phòng thuộc phạm vi quản lý của Quản lý cơ sở
  deleteByMaTIAndMaPhongList: async (maTI, maPhongIds = [], conn = db) => {
    if (!maPhongIds || maPhongIds.length === 0) return true;
    const placeholders = maPhongIds.map(() => '?').join(',');
    const sql = `
      DELETE FROM ChiTietTienIch
      WHERE MaTI = ? AND MaPhong IN (${placeholders})
    `;
    await conn.execute(sql, [Number(maTI), ...maPhongIds.map(Number)]);
    return true;
  },
};

module.exports = ChiTietTienIchModel;