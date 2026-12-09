// server/src/app/models/tienIch.model.js
const db = require('../../database/db');

const VALID_TIEN_ICH_STATUSES = ['DangSuDung', 'NgungSuDung'];

const TienIchModel = {
  // 1. Lấy danh sách tiện ích (hỗ trợ tìm theo tên/mô tả và lọc TrangThai; không tìm theo MaTI nội bộ)
  getAll: async (keywordOrOptions = '', options = {}) => {
    let keyword = '';
    let trangThai = null;

    if (typeof keywordOrOptions === 'object' && keywordOrOptions !== null) {
      keyword = keywordOrOptions.keyword || '';
      trangThai = keywordOrOptions.trangThai || null;
    } else {
      keyword = keywordOrOptions || '';
      trangThai = options?.trangThai || null;
    }

    let sql = `
      SELECT MaTI, TenTI, MoTa, TrangThai
      FROM TienIch
      WHERE 1 = 1
    `;
    const params = [];

    if (trangThai && VALID_TIEN_ICH_STATUSES.includes(trangThai)) {
      sql += ` AND TrangThai = ?`;
      params.push(trangThai);
    }

    if (keyword && String(keyword).trim() !== '') {
      sql += ` AND (TenTI LIKE ? OR MoTa LIKE ?)`;
      const searchPattern = `%${String(keyword).trim()}%`;
      params.push(searchPattern, searchPattern);
    }

    sql += ` ORDER BY MaTI ASC`;
    const [rows] = await db.execute(sql, params);
    return rows;
  },

  // 2. Lấy chi tiết 1 tiện ích theo MaTI
  getById: async (maTI, conn = db) => {
    const sql = `
      SELECT MaTI, TenTI, MoTa, TrangThai
      FROM TienIch
      WHERE MaTI = ?
      LIMIT 1
    `;
    const [rows] = await conn.execute(sql, [Number(maTI)]);
    return rows[0] || null;
  },

  // 3. Kiểm tra trùng tên tiện ích (khớp UK(TenTI))
  getByName: async (tenTI, excludeMaTI = null) => {
    let sql = `
      SELECT MaTI, TenTI, MoTa, TrangThai
      FROM TienIch
      WHERE LOWER(TRIM(TenTI)) = LOWER(TRIM(?))
    `;
    const params = [String(tenTI || '').trim()];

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

  // 5. Cập nhật tiện ích
  update: async (maTI, { TenTI, MoTa, TrangThai = null }) => {
    const validTrangThai = VALID_TIEN_ICH_STATUSES.includes(TrangThai)
      ? TrangThai
      : null;

    const sql = `
      UPDATE TienIch
      SET TenTI = ?,
          MoTa = ?,
          TrangThai = COALESCE(?, TrangThai)
      WHERE MaTI = ?
    `;
    const [result] = await db.execute(sql, [
      String(TenTI || '').trim(),
      MoTa ? String(MoTa).trim() : '',
      validTrangThai,
      Number(maTI),
    ]);
    return result.affectedRows > 0;
  },

  // 6. Đổi nhanh trạng thái tiện ích (DangSuDung <-> NgungSuDung)
  updateTrangThai: async (maTI, trangThai, conn = db) => {
    if (!VALID_TIEN_ICH_STATUSES.includes(trangThai)) {
      throw new Error('Trạng thái tiện ích không hợp lệ!');
    }
    const sql = `
      UPDATE TienIch
      SET TrangThai = ?
      WHERE MaTI = ?
    `;
    const [result] = await conn.execute(sql, [trangThai, Number(maTI)]);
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

  // 7. Safe Referential-Check Delete: Transaction + SELECT ... FOR UPDATE
  safeDelete: async (maTI) => {
    const id = Number(maTI);
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      const [rows] = await conn.execute(
        `SELECT MaTI, TenTI, TrangThai FROM TienIch WHERE MaTI = ? FOR UPDATE`,
        [id]
      );
      const item = rows[0];
      if (!item) {
        await conn.rollback();
        return { deleted: false, reason: 'NOT_FOUND', hasLinked: false };
      }

      const { hasLinked, counts } = await TienIchModel.hasAnyLinkedData(id, conn);
      if (hasLinked) {
        await conn.rollback();
        return {
          deleted: false,
          reason: 'HAS_LINKED_DATA',
          hasLinked: true,
          linkedCounts: counts,
          suggestedTrangThai: 'NgungSuDung',
          tienIch: {
            TenTI: item.TenTI,
            TrangThai: item.TrangThai,
          },
        };
      }

      const [result] = await conn.execute(`DELETE FROM TienIch WHERE MaTI = ?`, [id]);

      await conn.commit();
      return {
        deleted: result.affectedRows > 0,
        hasLinked: false,
      };
    } catch (error) {
      await conn.rollback();
      throw error;
    } finally {
      conn.release();
    }
  },

  // Bí danh tương thích
  delete: async (maTI) => TienIchModel.safeDelete(maTI),
};

module.exports = TienIchModel;