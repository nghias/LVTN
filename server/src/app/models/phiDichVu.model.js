// server/src/app/models/phiDichVu.model.js
const db = require('../../database/db');

const PhiDichVuModel = {
  getAll: async (search = '') => {
    let sql = `
      SELECT MaDV, TenDV, DonGia, DonViTinh, MoTa
      FROM PhiDichVu
    `;
    const params = [];

    if (search && String(search).trim() !== '') {
      const pattern = `%${String(search).trim()}%`;
      sql += `
        WHERE TenDV LIKE ?
           OR DonViTinh LIKE ?
           OR MoTa LIKE ?
           OR CAST(MaDV AS CHAR) LIKE ?
      `;
      params.push(pattern, pattern, pattern, pattern);
    }

    sql += ` ORDER BY MaDV ASC`;
    const [rows] = await db.execute(sql, params);
    return rows;
  },

  getById: async (maDV) => {
    const sql = `
      SELECT MaDV, TenDV, DonGia, DonViTinh, MoTa
      FROM PhiDichVu
      WHERE MaDV = ?
      LIMIT 1
    `;
    const [rows] = await db.execute(sql, [Number(maDV)]);
    return rows[0] || null;
  },

  getByName: async (tenDV, excludeMaDV = null) => {
    let sql = `
      SELECT MaDV, TenDV, DonGia, DonViTinh, MoTa
      FROM PhiDichVu
      WHERE LOWER(TRIM(TenDV)) = LOWER(TRIM(?))
    `;
    const params = [String(tenDV || '').trim()];

    if (excludeMaDV !== null && excludeMaDV !== undefined) {
      sql += ` AND MaDV != ?`;
      params.push(Number(excludeMaDV));
    }

    sql += ` LIMIT 1`;
    const [rows] = await db.execute(sql, params);
    return rows[0] || null;
  },

  create: async ({ TenDV, DonGia, DonViTinh, MoTa }) => {
    const donGiaNum = Number(DonGia);
    if (!Number.isFinite(donGiaNum) || donGiaNum < 0) {
      throw new Error('Đơn giá dịch vụ phải là số không âm hợp lệ!');
    }

    const sql = `
      INSERT INTO PhiDichVu (TenDV, DonGia, DonViTinh, MoTa)
      VALUES (?, ?, ?, ?)
    `;
    const [result] = await db.execute(sql, [
      String(TenDV).trim(),
      donGiaNum,
      String(DonViTinh).trim(),
      MoTa ? String(MoTa).trim() : '',
    ]);
    return result.insertId;
  },

  update: async (maDV, { TenDV, DonGia, DonViTinh, MoTa }) => {
    const donGiaNum = Number(DonGia);
    if (!Number.isFinite(donGiaNum) || donGiaNum < 0) {
      throw new Error('Đơn giá dịch vụ phải là số không âm hợp lệ!');
    }

    const sql = `
      UPDATE PhiDichVu
      SET TenDV = ?, DonGia = ?, DonViTinh = ?, MoTa = ?
      WHERE MaDV = ?
    `;
    const [result] = await db.execute(sql, [
      String(TenDV).trim(),
      donGiaNum,
      String(DonViTinh).trim(),
      MoTa ? String(MoTa).trim() : '',
      Number(maDV),
    ]);
    return result.affectedRows > 0;
  },

  delete: async (maDV) => {
    const sql = `DELETE FROM PhiDichVu WHERE MaDV = ?`;
    const [result] = await db.execute(sql, [Number(maDV)]);
    return result.affectedRows > 0;
  },
};

module.exports = PhiDichVuModel;