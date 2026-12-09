// server/src/app/models/giaDienNuoc.model.js
const db = require('../../database/db');

const DATE_YMD_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function normalizeMaKhu(value) {
  if (
    value === undefined ||
    value === null ||
    value === '' ||
    value === 'GLOBAL' ||
    value === 'ALL'
  ) {
    return null;
  }
  const num = Number(value);
  return Number.isInteger(num) && num > 0 ? num : null;
}

function normalizeDateYmd(value) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const y = value.getFullYear();
    const m = String(value.getMonth() + 1).padStart(2, '0');
    const d = String(value.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  const str = String(value ?? '').trim().slice(0, 10);
  if (!DATE_YMD_REGEX.test(str)) {
    throw new Error('Ngày áp dụng không hợp lệ (định dạng bắt buộc YYYY-MM-DD)!');
  }
  return str;
}

const GiaDienNuocModel = {
  // 1. Lấy danh sách đơn giá điện nước (hỗ trợ lọc maKhu và phạm vi quyền Quản lý)
  getAll: async (options = {}) => {
    const { maKhu = undefined, allowedMaKhuIds = null } = options || {};

    let sql = `
      SELECT
        g.MaGia,
        g.MaKhu,
        g.GiaDien,
        g.GiaNuoc,
        DATE_FORMAT(g.NgayApDung, '%Y-%m-%d') AS NgayApDung,
        g.GhiChu,
        k.TenKhu
      FROM GiaDienNuoc g
      LEFT JOIN KhuTro k ON g.MaKhu = k.MaKhu
      WHERE 1 = 1
    `;
    const params = [];

    if (maKhu !== undefined && maKhu !== '' && maKhu !== 'ALL') {
      if (maKhu === null || maKhu === 'GLOBAL' || Number(maKhu) === 0) {
        sql += ` AND g.MaKhu IS NULL`;
      } else {
        const parsedKhu = Number(maKhu);
        if (Number.isInteger(parsedKhu) && parsedKhu > 0) {
          sql += ` AND g.MaKhu = ?`;
          params.push(parsedKhu);
        }
      }
    }

    if (Array.isArray(allowedMaKhuIds)) {
      if (allowedMaKhuIds.length === 0) {
        sql += ` AND g.MaKhu IS NULL`;
      } else {
        const placeholders = allowedMaKhuIds.map(() => '?').join(',');
        sql += ` AND (g.MaKhu IS NULL OR g.MaKhu IN (${placeholders}))`;
        params.push(...allowedMaKhuIds.map(Number));
      }
    }

    sql += ` ORDER BY g.NgayApDung DESC, (g.MaKhu IS NOT NULL) DESC, g.MaGia DESC`;
    const [rows] = await db.execute(sql, params);
    return rows;
  },

  // 2. Lấy đơn giá điện nước đang áp dụng (ưu tiên MaKhu riêng -> fallback MaKhu IS NULL)
  getCurrentPrice: async (options = {}) => {
    const { maKhu = null, asOfDate = null } =
      typeof options === 'object' && options !== null
        ? options
        : { maKhu: options };

    const targetMaKhu = normalizeMaKhu(maKhu);
    const params = [];
    let dateCond = 'g.NgayApDung <= CURDATE()';
    if (asOfDate) {
      dateCond = 'DATE(g.NgayApDung) <= DATE(?)';
      params.push(normalizeDateYmd(asOfDate));
    }

    let sql;
    if (targetMaKhu !== null) {
      sql = `
        SELECT
          g.MaGia, g.MaKhu, g.GiaDien, g.GiaNuoc,
          DATE_FORMAT(g.NgayApDung, '%Y-%m-%d') AS NgayApDung,
          g.GhiChu, k.TenKhu
        FROM GiaDienNuoc g
        LEFT JOIN KhuTro k ON g.MaKhu = k.MaKhu
        WHERE ${dateCond}
          AND (g.MaKhu = ? OR g.MaKhu IS NULL)
        ORDER BY (g.MaKhu IS NOT NULL) DESC, g.NgayApDung DESC, g.MaGia DESC
        LIMIT 1
      `;
      params.push(targetMaKhu);
    } else {
      sql = `
        SELECT
          g.MaGia, g.MaKhu, g.GiaDien, g.GiaNuoc,
          DATE_FORMAT(g.NgayApDung, '%Y-%m-%d') AS NgayApDung,
          g.GhiChu, k.TenKhu
        FROM GiaDienNuoc g
        LEFT JOIN KhuTro k ON g.MaKhu = k.MaKhu
        WHERE ${dateCond}
        ORDER BY (g.MaKhu IS NULL) DESC, g.NgayApDung DESC, g.MaGia DESC
        LIMIT 1
      `;
    }

    const [rows] = await db.execute(sql, params);
    if (rows[0]) return rows[0];

    // Fallback nếu toàn bộ mốc giá hiện có đều đặt NgayApDung ở tương lai
    const fallbackOrder =
      targetMaKhu !== null
        ? '(g.MaKhu IS NOT NULL) DESC'
        : '(g.MaKhu IS NULL) DESC';

    const [fallbackRows] = await db.execute(
      `SELECT
         g.MaGia, g.MaKhu, g.GiaDien, g.GiaNuoc,
         DATE_FORMAT(g.NgayApDung, '%Y-%m-%d') AS NgayApDung,
         g.GhiChu, k.TenKhu
       FROM GiaDienNuoc g
       LEFT JOIN KhuTro k ON g.MaKhu = k.MaKhu
       WHERE 1 = 1
         ${targetMaKhu !== null ? 'AND (g.MaKhu = ? OR g.MaKhu IS NULL)' : ''}
       ORDER BY ${fallbackOrder}, g.NgayApDung ASC, g.MaGia ASC
       LIMIT 1`,
      targetMaKhu !== null ? [targetMaKhu] : []
    );

    return (
      fallbackRows[0] || {
        MaGia: 0,
        MaKhu: null,
        GiaDien: 3800,
        GiaNuoc: 18000,
        NgayApDung: '2026-08-01',
        GhiChu: null,
        TenKhu: null,
      }
    );
  },

  // Helper tra cứu đơn giá áp dụng tại ngày chốt chỉ số cho 1 cơ sở
  getApplicablePriceForKhu: async (maKhu, ngayApDungDen = null) =>
    GiaDienNuocModel.getCurrentPrice({ maKhu, asOfDate: ngayApDungDen }),

  // 3. Lấy chi tiết 1 mốc giá theo MaGia
  getById: async (maGia, conn = db) => {
    const sql = `
      SELECT
        g.MaGia,
        g.MaKhu,
        g.GiaDien,
        g.GiaNuoc,
        DATE_FORMAT(g.NgayApDung, '%Y-%m-%d') AS NgayApDung,
        g.GhiChu,
        k.TenKhu
      FROM GiaDienNuoc g
      LEFT JOIN KhuTro k ON g.MaKhu = k.MaKhu
      WHERE g.MaGia = ?
      LIMIT 1
    `;
    const [rows] = await conn.execute(sql, [Number(maGia)]);
    return rows[0] || null;
  },

  // Kiểm tra trùng mốc giá theo cùng phạm vi cơ sở & ngày áp dụng (UK(MaKhuKey, NgayApDung))
  checkDuplicate: async ({ MaKhu = null, NgayApDung }, excludeMaGia = null) => {
    const normalizedKhu = normalizeMaKhu(MaKhu);
    const ngayStr = normalizeDateYmd(NgayApDung);

    let sql = `
      SELECT MaGia, MaKhu, DATE_FORMAT(NgayApDung, '%Y-%m-%d') AS NgayApDung
      FROM GiaDienNuoc
      WHERE IFNULL(MaKhu, 0) = IFNULL(?, 0)
        AND DATE(NgayApDung) = DATE(?)
    `;
    const params = [normalizedKhu, ngayStr];

    if (excludeMaGia !== null && excludeMaGia !== undefined) {
      sql += ` AND MaGia != ?`;
      params.push(Number(excludeMaGia));
    }

    sql += ` LIMIT 1`;
    const [rows] = await db.execute(sql, params);
    return rows[0] || null;
  },

  // Đếm số mốc giá (theo toàn hệ thống hoặc theo phạm vi cơ sở)
  count: async ({ maKhu = undefined } = {}, conn = db) => {
    let sql = `SELECT COUNT(*) AS total FROM GiaDienNuoc WHERE 1 = 1`;
    const params = [];
    if (maKhu !== undefined && maKhu !== '' && maKhu !== 'ALL') {
      const normalized = normalizeMaKhu(maKhu);
      if (normalized === null) {
        sql += ` AND MaKhu IS NULL`;
      } else {
        sql += ` AND MaKhu = ?`;
        params.push(normalized);
      }
    }
    const [rows] = await conn.execute(sql, params);
    return Number(rows[0]?.total || 0);
  },

  // Giữ tương thích tạm với tên hàm cũ
  countActive: async (options = {}, conn = db) =>
    GiaDienNuocModel.count(options, conn),

  // 4. Thêm mốc giá điện nước mới
  create: async ({ MaKhu = null, GiaDien, GiaNuoc, NgayApDung, GhiChu = null }) => {
    const giaDienNum = Number(GiaDien);
    const giaNuocNum = Number(GiaNuoc);
    if (
      !Number.isFinite(giaDienNum) ||
      giaDienNum < 0 ||
      !Number.isFinite(giaNuocNum) ||
      giaNuocNum < 0
    ) {
      throw new Error('Đơn giá điện và đơn giá nước phải là số không âm hợp lệ!');
    }

    const ngayStr = normalizeDateYmd(NgayApDung);
    const normalizedKhu = normalizeMaKhu(MaKhu);
    const normalizedGhiChu =
      GhiChu !== undefined && GhiChu !== null && String(GhiChu).trim() !== ''
        ? String(GhiChu).trim()
        : null;

    const sql = `
      INSERT INTO GiaDienNuoc (MaKhu, GiaDien, GiaNuoc, NgayApDung, GhiChu)
      VALUES (?, ?, ?, ?, ?)
    `;
    const [result] = await db.execute(sql, [
      normalizedKhu,
      giaDienNum,
      giaNuocNum,
      ngayStr,
      normalizedGhiChu,
    ]);
    return result.insertId;
  },

  // 5. Cập nhật một bản ghi giá điện nước
  update: async (maGia, { MaKhu, GiaDien, GiaNuoc, NgayApDung, GhiChu }) => {
    const giaDienNum = Number(GiaDien);
    const giaNuocNum = Number(GiaNuoc);
    if (
      !Number.isFinite(giaDienNum) ||
      giaDienNum < 0 ||
      !Number.isFinite(giaNuocNum) ||
      giaNuocNum < 0
    ) {
      throw new Error('Đơn giá điện và đơn giá nước phải là số không âm hợp lệ!');
    }

    const ngayStr = normalizeDateYmd(NgayApDung);
    const setClauses = ['GiaDien = ?', 'GiaNuoc = ?', 'NgayApDung = ?'];
    const params = [giaDienNum, giaNuocNum, ngayStr];

    if (MaKhu !== undefined) {
      setClauses.push('MaKhu = ?');
      params.push(normalizeMaKhu(MaKhu));
    }
    if (GhiChu !== undefined) {
      setClauses.push('GhiChu = ?');
      params.push(
        GhiChu !== null && String(GhiChu).trim() !== ''
          ? String(GhiChu).trim()
          : null
      );
    }

    params.push(Number(maGia));

    const sql = `
      UPDATE GiaDienNuoc
      SET ${setClauses.join(', ')}
      WHERE MaGia = ?
    `;
    const [result] = await db.execute(sql, params);
    return result.affectedRows > 0;
  },

  // Kiểm tra liên kết khóa ngoại (HoaDon.MaGia & HopDongThue.MaGiaLucKy)
  hasAnyLinkedData: async (maGia, conn = db) => {
    const id = Number(maGia);
    const [[hdRows], [hdtRows]] = await Promise.all([
      conn.execute(`SELECT COUNT(*) AS cnt FROM HoaDon WHERE MaGia = ?`, [id]),
      conn.execute(
        `SELECT COUNT(*) AS cnt FROM HopDongThue WHERE MaGiaLucKy = ?`,
        [id]
      ),
    ]);

    const counts = {
      hoaDon: Number(hdRows[0]?.cnt || 0),
      hopDong: Number(hdtRows[0]?.cnt || 0),
    };
    return {
      hasLinked: Object.values(counts).some((c) => c > 0),
      counts,
    };
  },

  // 6. Safe Referential-Check Delete: Transaction + SELECT ... FOR UPDATE
  // Chặn xóa nếu là mốc giá chung (MaKhu IS NULL) duy nhất còn lại hoặc đã dính HoaDon / HopDongThue
  safeDelete: async (maGia) => {
    const id = Number(maGia);
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      const [rows] = await conn.execute(
        `SELECT MaGia, MaKhu, DATE_FORMAT(NgayApDung, '%Y-%m-%d') AS NgayApDung
         FROM GiaDienNuoc
         WHERE MaGia = ?
         FOR UPDATE`,
        [id]
      );
      const item = rows[0];
      if (!item) {
        await conn.rollback();
        return { deleted: false, reason: 'NOT_FOUND', hasLinked: false };
      }

      if (item.MaKhu === null) {
        const [globalRows] = await conn.execute(
          `SELECT MaGia FROM GiaDienNuoc WHERE MaKhu IS NULL FOR UPDATE`
        );
        if (globalRows.length <= 1) {
          await conn.rollback();
          return {
            deleted: false,
            reason: 'LAST_GLOBAL_PRICE',
            hasLinked: true,
            isLastGlobal: true,
            giaDienNuoc: {
              MaKhu: null,
              NgayApDung: item.NgayApDung,
            },
          };
        }
      }

      const { hasLinked, counts } = await GiaDienNuocModel.hasAnyLinkedData(
        id,
        conn
      );
      if (hasLinked) {
        await conn.rollback();
        return {
          deleted: false,
          reason: 'HAS_LINKED_DATA',
          hasLinked: true,
          linkedCounts: counts,
          giaDienNuoc: {
            MaKhu: item.MaKhu,
            NgayApDung: item.NgayApDung,
          },
        };
      }

      const [result] = await conn.execute(
        `DELETE FROM GiaDienNuoc WHERE MaGia = ?`,
        [id]
      );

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
  delete: async (maGia) => GiaDienNuocModel.safeDelete(maGia),
};

module.exports = GiaDienNuocModel;