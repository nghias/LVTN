// server/src/app/models/anhPhong.model.js
const db = require('../../database/db');

const AnhPhongModel = {
  // Lấy toàn bộ ảnh của 1 phòng (Ảnh chính xếp đầu tiên)
  getByMaPhong: async (maPhong, conn = db) => {
    const sql = `
      SELECT MaAnh, MaPhong, DuongDan, AnhChinh
      FROM AnhPhong
      WHERE MaPhong = ?
      ORDER BY AnhChinh DESC, MaAnh ASC
    `;
    const [rows] = await conn.execute(sql, [Number(maPhong)]);
    return rows;
  },

  // Lấy toàn bộ ảnh của danh sách nhiều phòng
  getByMaPhongList: async (maPhongIds = [], conn = db) => {
    if (!maPhongIds || maPhongIds.length === 0) return [];
    const placeholders = maPhongIds.map(() => '?').join(',');
    const sql = `
      SELECT MaAnh, MaPhong, DuongDan, AnhChinh
      FROM AnhPhong
      WHERE MaPhong IN (${placeholders})
      ORDER BY AnhChinh DESC, MaAnh ASC
    `;
    const [rows] = await conn.execute(sql, maPhongIds.map(Number));
    return rows;
  },

  // Lấy 1 ảnh theo MaAnh
  getById: async (maAnh, conn = db) => {
    const sql = `
      SELECT MaAnh, MaPhong, DuongDan, AnhChinh
      FROM AnhPhong
      WHERE MaAnh = ?
      LIMIT 1
    `;
    const [rows] = await conn.execute(sql, [Number(maAnh)]);
    return rows[0] || null;
  },

  // Thêm 1 ảnh mới cho phòng (an toàn với UK(MaPhong, AnhChinhKey))
  create: async ({ MaPhong, DuongDan, AnhChinh }, conn = null) => {
    const idPhong = Number(MaPhong);
    const isMain = AnhChinh ? 1 : 0;

    if (conn) {
      if (isMain === 1) {
        await conn.execute(
          `UPDATE AnhPhong SET AnhChinh = 0 WHERE MaPhong = ? AND AnhChinh = 1`,
          [idPhong]
        );
      }
      const [result] = await conn.execute(
        `INSERT INTO AnhPhong (MaPhong, DuongDan, AnhChinh) VALUES (?, ?, ?)`,
        [idPhong, String(DuongDan || '').trim(), isMain]
      );
      return result.insertId;
    }

    if (isMain === 1) {
      const txConn = await db.getConnection();
      try {
        await txConn.beginTransaction();
        await txConn.execute(
          `UPDATE AnhPhong SET AnhChinh = 0 WHERE MaPhong = ? AND AnhChinh = 1`,
          [idPhong]
        );
        const [result] = await txConn.execute(
          `INSERT INTO AnhPhong (MaPhong, DuongDan, AnhChinh) VALUES (?, ?, 1)`,
          [idPhong, String(DuongDan || '').trim()]
        );
        await txConn.commit();
        return result.insertId;
      } catch (error) {
        await txConn.rollback();
        throw error;
      } finally {
        txConn.release();
      }
    }

    const [result] = await db.execute(
      `INSERT INTO AnhPhong (MaPhong, DuongDan, AnhChinh) VALUES (?, ?, 0)`,
      [idPhong, String(DuongDan || '').trim()]
    );
    return result.insertId;
  },

  // Đặt toàn bộ ảnh của phòng về ảnh phụ
  resetMainImageByRoom: async (maPhong, conn = db) => {
    const sql = `UPDATE AnhPhong SET AnhChinh = 0 WHERE MaPhong = ? AND AnhChinh = 1`;
    await conn.execute(sql, [Number(maPhong)]);
    return true;
  },

  // Đặt 1 ảnh cụ thể làm Ảnh chính
  setMainImage: async (maAnh, maPhong, conn = db) => {
    const sql = `UPDATE AnhPhong SET AnhChinh = 1 WHERE MaAnh = ? AND MaPhong = ?`;
    const [result] = await conn.execute(sql, [Number(maAnh), Number(maPhong)]);
    return result.affectedRows > 0;
  },

  // Đổi ảnh chính nguyên tử — xác minh ảnh thuộc phòng TRƯỚC khi hạ cờ ảnh chính cũ
  setMainImageAtomic: async (maPhong, maAnh, conn = null) => {
    const idPhong = Number(maPhong);
    const idAnh = Number(maAnh);

    const runSwap = async (executor) => {
      const [targetRows] = await executor.execute(
        `SELECT MaAnh FROM AnhPhong WHERE MaAnh = ? AND MaPhong = ? FOR UPDATE`,
        [idAnh, idPhong]
      );
      if (!targetRows[0]) return false;

      await executor.execute(
        `UPDATE AnhPhong SET AnhChinh = 0 WHERE MaPhong = ? AND AnhChinh = 1 AND MaAnh != ?`,
        [idPhong, idAnh]
      );
      const [result] = await executor.execute(
        `UPDATE AnhPhong SET AnhChinh = 1 WHERE MaAnh = ? AND MaPhong = ?`,
        [idAnh, idPhong]
      );
      return result.affectedRows > 0 || Boolean(targetRows[0]);
    };

    if (conn) {
      return runSwap(conn);
    }

    const txConn = await db.getConnection();
    try {
      await txConn.beginTransaction();
      const updated = await runSwap(txConn);
      if (!updated) {
        await txConn.rollback();
        return false;
      }
      await txConn.commit();
      return true;
    } catch (error) {
      await txConn.rollback();
      throw error;
    } finally {
      txConn.release();
    }
  },

  // Đảm bảo nếu phòng còn ảnh thì luôn có đúng 1 ảnh chính
  ensureHasMainImage: async (maPhong, conn = db) => {
    const images = await AnhPhongModel.getByMaPhong(maPhong, conn);
    if (images.length === 0) return null;

    const currentMain = images.find((img) => Number(img.AnhChinh) === 1);
    if (currentMain) return currentMain.MaAnh;

    const firstId = Number(images[0].MaAnh);
    await conn.execute(
      `UPDATE AnhPhong SET AnhChinh = 1 WHERE MaAnh = ? AND MaPhong = ?`,
      [firstId, Number(maPhong)]
    );
    return firstId;
  },

  // Xóa 1 ảnh theo MaAnh
  deleteById: async (maAnh, conn = db) => {
    const sql = `DELETE FROM AnhPhong WHERE MaAnh = ?`;
    await conn.execute(sql, [Number(maAnh)]);
    return true;
  },

  // Xóa toàn bộ ảnh của 1 phòng
  deleteByMaPhong: async (maPhong, conn = db) => {
    const sql = `DELETE FROM AnhPhong WHERE MaPhong = ?`;
    await conn.execute(sql, [Number(maPhong)]);
    return true;
  },
};

module.exports = AnhPhongModel;