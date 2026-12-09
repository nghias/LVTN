// server/src/app/models/chiSoDienNuoc.model.js
const db = require('../../database/db');

const VALID_LOAI_CHI_SO = ['BanGiao', 'DinhKy', 'ThayDongHo', 'ChotTraPhong'];

const normalizeLoaiChiSo = (val) => {
  const clean = String(val || '').trim();
  return VALID_LOAI_CHI_SO.includes(clean) ? clean : 'DinhKy';
};

const SELECT_FIELDS = `
  MaCS,
  MaPhong,
  SoDienCu,
  SoDienMoi,
  SoNuocCu,
  SoNuocMoi,
  DATE_FORMAT(NgayGhi, '%Y-%m-%d') AS NgayGhi,
  LoaiChiSo,
  GhiChu
`;

const ChiSoDienNuocModel = {
  VALID_LOAI_CHI_SO,

  // 1. Lấy toàn bộ danh sách chỉ số điện nước (sắp xếp mới nhất lên đầu)
  getAll: async (conn = db) => {
    const sql = `
      SELECT ${SELECT_FIELDS}
      FROM ChiSoDienNuoc
      ORDER BY NgayGhi DESC, MaCS DESC
    `;
    const [rows] = await conn.execute(sql);
    return rows;
  },

  // 2. Lấy danh sách chỉ số theo danh sách MaPhong
  getByMaPhongList: async (maPhongIds = [], conn = db) => {
    if (!Array.isArray(maPhongIds) || maPhongIds.length === 0) return [];
    const ids = maPhongIds.map(Number).filter((id) => Number.isInteger(id) && id > 0);
    if (ids.length === 0) return [];

    const placeholders = ids.map(() => '?').join(',');
    const sql = `
      SELECT ${SELECT_FIELDS}
      FROM ChiSoDienNuoc
      WHERE MaPhong IN (${placeholders})
      ORDER BY NgayGhi DESC, MaCS DESC
    `;
    const [rows] = await conn.execute(sql, ids);
    return rows;
  },

  // 3. Lấy chi tiết 1 bản ghi theo MaCS
  getById: async (maCS, conn = db) => {
    const sql = `
      SELECT ${SELECT_FIELDS}
      FROM ChiSoDienNuoc
      WHERE MaCS = ?
      LIMIT 1
    `;
    const [rows] = await conn.execute(sql, [Number(maCS)]);
    return rows[0] || null;
  },

  // 4. Lấy bản ghi chỉ số gần nhất của 1 phòng
  getLatestByMaPhong: async (maPhong, conn = db) => {
    const sql = `
      SELECT ${SELECT_FIELDS}
      FROM ChiSoDienNuoc
      WHERE MaPhong = ?
      ORDER BY NgayGhi DESC, MaCS DESC
      LIMIT 1
    `;
    const [rows] = await conn.execute(sql, [Number(maPhong)]);
    return rows[0] || null;
  },

  // 5. Lấy toàn bộ bản ghi chỉ số trong cùng tháng (YYYY-MM) của 1 phòng
  getByPhongAndMonth: async (maPhong, ngayHoacThang, excludeMaCS = null, conn = db) => {
    const kyThang = String(ngayHoacThang || '').slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(kyThang)) return [];

    let sql = `
      SELECT ${SELECT_FIELDS}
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
    const [rows] = await conn.execute(sql, params);
    return rows;
  },

  // 6. Kiểm tra trùng kỳ ghi (ưu tiên kiểm tra bản ghi DinhKy / ChotTraPhong trong tháng)
  checkExistsInMonth: async (maPhong, ngayGhi, excludeMaCS = null, conn = db) => {
    const rows = await ChiSoDienNuocModel.getByPhongAndMonth(
      maPhong,
      ngayGhi,
      excludeMaCS,
      conn
    );
    return rows.find((r) => r.LoaiChiSo !== 'BanGiao') || rows[0] || null;
  },

  // 7. Thêm chỉ số điện nước mới
  create: async (
    {
      MaPhong,
      SoDienCu,
      SoDienMoi,
      SoNuocCu,
      SoNuocMoi,
      NgayGhi,
      LoaiChiSo = 'DinhKy',
      GhiChu = null,
    },
    conn = db
  ) => {
    const sql = `
      INSERT INTO ChiSoDienNuoc
        (MaPhong, SoDienCu, SoDienMoi, SoNuocCu, SoNuocMoi, NgayGhi, LoaiChiSo, GhiChu)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `;
    const [result] = await conn.execute(sql, [
      Number(MaPhong),
      Number(SoDienCu) || 0,
      Number(SoDienMoi) || 0,
      Number(SoNuocCu) || 0,
      Number(SoNuocMoi) || 0,
      NgayGhi,
      normalizeLoaiChiSo(LoaiChiSo),
      GhiChu ? String(GhiChu).trim().slice(0, 255) : null,
    ]);
    return result.insertId;
  },

  // 8. Cập nhật toàn bộ bản ghi chỉ số điện nước
  update: async (
    maCS,
    {
      MaPhong,
      SoDienCu,
      SoDienMoi,
      SoNuocCu,
      SoNuocMoi,
      NgayGhi,
      LoaiChiSo,
      GhiChu,
    },
    conn = db
  ) => {
    const fields = [
      'MaPhong = ?',
      'SoDienCu = ?',
      'SoDienMoi = ?',
      'SoNuocCu = ?',
      'SoNuocMoi = ?',
      'NgayGhi = ?',
    ];
    const params = [
      Number(MaPhong),
      Number(SoDienCu) || 0,
      Number(SoDienMoi) || 0,
      Number(SoNuocCu) || 0,
      Number(SoNuocMoi) || 0,
      NgayGhi,
    ];

    if (LoaiChiSo !== undefined) {
      fields.push('LoaiChiSo = ?');
      params.push(normalizeLoaiChiSo(LoaiChiSo));
    }
    if (GhiChu !== undefined) {
      fields.push('GhiChu = ?');
      params.push(GhiChu ? String(GhiChu).trim().slice(0, 255) : null);
    }

    params.push(Number(maCS));
    const sql = `UPDATE ChiSoDienNuoc SET ${fields.join(', ')} WHERE MaCS = ?`;
    const [result] = await conn.execute(sql, params);
    return result.affectedRows > 0;
  },

  // 9. Cập nhật nhanh SoDienMoi & SoNuocMoi (dùng khi HoaDonController sửa hóa đơn)
  updateReadings: async (maCS, { SoDienMoi, SoNuocMoi }, conn = db) => {
    const sql = `
      UPDATE ChiSoDienNuoc
      SET SoDienMoi = ?, SoNuocMoi = ?
      WHERE MaCS = ?
    `;
    const [result] = await conn.execute(sql, [
      Number(SoDienMoi) || 0,
      Number(SoNuocMoi) || 0,
      Number(maCS),
    ]);
    return result.affectedRows > 0;
  },

  // 10. Xóa an toàn có kiểm tra ràng buộc (Transaction + SELECT ... FOR UPDATE)
  deleteSafe: async (maCS) => {
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      // Khóa bản ghi chỉ số cần xóa
      const [csRows] = await conn.execute(
        `SELECT MaCS, MaPhong, DATE_FORMAT(NgayGhi, '%Y-%m-%d') AS NgayGhi,
                DATE_FORMAT(NgayGhi, '%m/%Y') AS KyThang
         FROM ChiSoDienNuoc
         WHERE MaCS = ?
         FOR UPDATE`,
        [Number(maCS)]
      );
      const current = csRows[0] || null;
      if (!current) {
        await conn.rollback();
        return {
          ok: false,
          status: 404,
          message: 'Không tìm thấy bản ghi chỉ số điện nước cần xóa.',
        };
      }

      // Kiểm tra 1: Đã được gắn vào Hóa đơn chưa
      const [hdRows] = await conn.execute(
        `SELECT DATE_FORMAT(NgayTinh, '%m/%Y') AS KyHoaDon
         FROM HoaDon
         WHERE MaCS = ?
         FOR UPDATE`,
        [Number(maCS)]
      );
      if (hdRows.length > 0) {
        await conn.rollback();
        const kyHD = hdRows[0]?.KyHoaDon || current.KyThang;
        return {
          ok: false,
          status: 409,
          code: 'CONFLICT_REFERENCED',
          message: `Không thể xóa bản ghi chỉ số điện nước này vì đã được sử dụng để lập hóa đơn kỳ ${kyHD}. Vui lòng xóa hóa đơn chưa thanh toán của kỳ đó hoặc chỉnh sửa trực tiếp chỉ số trên hóa đơn.`,
        };
      }

      // Kiểm tra 2: Có bản ghi chỉ số mới hơn phía sau của cùng phòng không (tránh đứt chuỗi chỉ số cũ - mới)
      const [newerRows] = await conn.execute(
        `SELECT DATE_FORMAT(NgayGhi, '%d/%m/%Y') AS NgayGhiSau
         FROM ChiSoDienNuoc
         WHERE MaPhong = ?
           AND (NgayGhi > ? OR (NgayGhi = ? AND MaCS > ?))
         ORDER BY NgayGhi ASC, MaCS ASC
         LIMIT 1
         FOR UPDATE`,
        [Number(current.MaPhong), current.NgayGhi, current.NgayGhi, Number(maCS)]
      );
      if (newerRows.length > 0) {
        await conn.rollback();
        return {
          ok: false,
          status: 409,
          code: 'CONFLICT_REFERENCED',
          message: `Không thể xóa bản ghi chỉ số ngày ${current.NgayGhi.split('-').reverse().join('/')} vì phòng này đã có kỳ ghi chỉ số mới hơn (ngày ${newerRows[0].NgayGhiSau}). Vui lòng xóa bản ghi chỉ số mới nhất trước nếu cần nhập lại.`,
        };
      }

      // Sạch ràng buộc -> Xóa cứng
      const [delRes] = await conn.execute(
        `DELETE FROM ChiSoDienNuoc WHERE MaCS = ?`,
        [Number(maCS)]
      );

      await conn.commit();
      return {
        ok: delRes.affectedRows > 0,
        status: 200,
        message: 'Đã xóa bản ghi chỉ số điện nước thành công.',
      };
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  },

  // 11. Xóa trực tiếp (chỉ dùng nội bộ khi đã nằm trong Transaction kiểm tra ràng buộc)
  delete: async (maCS, conn = db) => {
    const sql = `DELETE FROM ChiSoDienNuoc WHERE MaCS = ?`;
    const [result] = await conn.execute(sql, [Number(maCS)]);
    return result.affectedRows > 0;
  },
};

module.exports = ChiSoDienNuocModel;