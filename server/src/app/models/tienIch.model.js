// server/src/app/models/tienIch.model.js
const db = require('../../database/db');

function buildStatusCondition(status = 'active') {
  if (status === 'archived') return 'DeletedAt IS NOT NULL';
  if (status === 'all') return '1 = 1';
  return 'DeletedAt IS NULL';
}

const TienIchModel = {
  // 1. Lấy danh sách tiện ích
  getAll: async (keywordOrOptions = '', options = {}) => {
    let keyword = '';
    let status = 'active';

    if (typeof keywordOrOptions === 'object' && keywordOrOptions !== null) {
      keyword = keywordOrOptions.keyword || '';
      status = keywordOrOptions.status || 'active';
    } else {
      keyword = keywordOrOptions || '';
      status = options?.status || 'active';
    }

    let sql = `
      SELECT MaTI, TenTI, MoTa, TrangThai, DeletedAt
      FROM TienIch
      WHERE ${buildStatusCondition(status)}
    `;
    const params = [];

    if (keyword && String(keyword).trim() !== '') {
      sql += ` AND (TenTI LIKE ? OR MoTa LIKE ? OR CAST(MaTI AS CHAR) LIKE ?)`;
      const searchPattern = `%${String(keyword).trim()}%`;
      params.push(searchPattern, searchPattern, searchPattern);
    }

    sql += ` ORDER BY MaTI ASC`;
    const [rows] = await db.execute(sql, params);
    return rows;
  },

  // 2. Lấy chi tiết 1 tiện ích theo MaTI
  getById: async (maTI, { includeDeleted = true } = {}) => {
    const deletedCond = includeDeleted ? '' : 'AND DeletedAt IS NULL';
    const sql = `
      SELECT MaTI, TenTI, MoTa, TrangThai, DeletedAt
      FROM TienIch
      WHERE MaTI = ? ${deletedCond}
      LIMIT 1
    `;
    const [rows] = await db.execute(sql, [Number(maTI)]);
    return rows[0] || null;
  },

  // 3. Kiểm tra trùng tên tiện ích (khớp UK(TenTI, ActiveKey))
  getByName: async (
    tenTI,
    excludeMaTI = null,
    { includeDeleted = false } = {}
  ) => {
    let sql = `
      SELECT MaTI, TenTI, MoTa, TrangThai, DeletedAt
      FROM TienIch
      WHERE LOWER(TRIM(TenTI)) = LOWER(TRIM(?))
    `;
    const params = [String(tenTI || '').trim()];

    if (!includeDeleted) {
      sql += ` AND DeletedAt IS NULL`;
    }
    if (excludeMaTI !== null && excludeMaTI !== undefined) {
      sql += ` AND MaTI != ?`;
      params.push(Number(excludeMaTI));
    }

    sql += ` LIMIT 1`;
    const [rows] = await db.execute(sql, params);
    return rows[0] || null;
  },

  // 4. Thêm tiện ích mới
  create: async ({ TenTI, MoTa, TrangThai = 'DangSuDung' }) => {
    const validTrangThai =
      TrangThai === 'NgungSuDung' ? 'NgungSuDung' : 'DangSuDung';
    const sql = `
      INSERT INTO TienIch (TenTI, MoTa, TrangThai)
      VALUES (?, ?, ?)
    `;
    const [result] = await db.execute(sql, [
      String(TenTI || '').trim(),
      MoTa ? String(MoTa).trim() : '',
      validTrangThai,
    ]);
    return result.insertId;
  },

  // 5. Cập nhật tiện ích (chỉ cập nhật bản ghi chưa lưu trữ)
  update: async (maTI, { TenTI, MoTa, TrangThai = null }) => {
    const validTrangThai =
      TrangThai === 'DangSuDung' || TrangThai === 'NgungSuDung'
        ? TrangThai
        : null;

    const sql = `
      UPDATE TienIch
      SET TenTI = ?,
          MoTa = ?,
          TrangThai = COALESCE(?, TrangThai)
      WHERE MaTI = ?
        AND DeletedAt IS NULL
    `;
    const [result] = await db.execute(sql, [
      String(TenTI || '').trim(),
      MoTa ? String(MoTa).trim() : '',
      validTrangThai,
      Number(maTI),
    ]);
    return result.affectedRows > 0;
  },

  // Kiểm tra liên kết khóa ngoại (ChiTietTienIch.MaTI ON DELETE RESTRICT)
  hasAnyLinkedData: async (maTI, conn = db) => {
    const [rows] = await conn.execute(
      `SELECT COUNT(*) AS cnt FROM ChiTietTienIch WHERE MaTI = ?`,
      [Number(maTI)]
    );
    const chiTietTienIch = Number(rows[0]?.cnt || 0);
    return {
      hasLinked: chiTietTienIch > 0,
      counts: { chiTietTienIch },
    };
  },

  // 6a. Xóa mềm tiện ích
  softDelete: async (maTI) => {
    const sql = `
      UPDATE TienIch
      SET DeletedAt = NOW(), TrangThai = 'NgungSuDung'
      WHERE MaTI = ? AND DeletedAt IS NULL
    `;
    const [result] = await db.execute(sql, [Number(maTI)]);
    return result.affectedRows > 0;
  },

  // 6b. Khôi phục tiện ích từ Lưu trữ (Transaction + FOR UPDATE + chống trùng UK(TenTI, ActiveKey))
  restore: async (maTI) => {
    const id = Number(maTI);
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      const [rows] = await conn.execute(
        `SELECT MaTI, TenTI, DeletedAt FROM TienIch WHERE MaTI = ? FOR UPDATE`,
        [id]
      );
      const item = rows[0];
      if (!item) {
        await conn.rollback();
        return { restored: false, reason: 'NOT_FOUND' };
      }
      if (item.DeletedAt === null) {
        await conn.rollback();
        return { restored: false, reason: 'NOT_ARCHIVED' };
      }

      const [dupRows] = await conn.execute(
        `SELECT MaTI
         FROM TienIch
         WHERE LOWER(TRIM(TenTI)) = LOWER(TRIM(?))
           AND DeletedAt IS NULL
           AND MaTI != ?
         LIMIT 1`,
        [item.TenTI, id]
      );
      if (dupRows.length > 0) {
        await conn.rollback();
        return { restored: false, reason: 'DUPLICATE_NAME', TenTI: item.TenTI };
      }

      const [result] = await conn.execute(
        `UPDATE TienIch
         SET DeletedAt = NULL, TrangThai = 'DangSuDung'
         WHERE MaTI = ? AND DeletedAt IS NOT NULL`,
        [id]
      );

      await conn.commit();
      return { restored: result.affectedRows > 0 };
    } catch (error) {
      await conn.rollback();
      throw error;
    } finally {
      conn.release();
    }
  },

  // 6c. Xóa cứng tiện ích (chỉ gọi khi hasAnyLinkedData = false)
  hardDelete: async (maTI) => {
    const sql = `DELETE FROM TienIch WHERE MaTI = ?`;
    const [result] = await db.execute(sql, [Number(maTI)]);
    return result.affectedRows > 0;
  },

  // Giữ tương thích tên hàm cũ
  delete: async (maTI) => TienIchModel.hardDelete(maTI),
};

module.exports = TienIchModel;