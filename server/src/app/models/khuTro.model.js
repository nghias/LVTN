// server/src/app/models/khuTro.model.js
const db = require('../../database/db');

const KHU_TRO_COLUMNS = `
  MaKhu, MaND, TenKhu, MoTa, DiaChi, MatKhau, MaMoCua,
  TrangThai, CreatedAt, UpdatedAt, DeletedAt
`;

function buildStatusCondition(status = 'active', alias = '') {
  const prefix = alias ? `${alias}.` : '';
  if (status === 'archived') return `${prefix}DeletedAt IS NOT NULL`;
  if (status === 'all') return '1 = 1';
  return `${prefix}DeletedAt IS NULL`;
}

function normalizeMaMoCua(value) {
  if (value === undefined || value === null) return null;
  const trimmed = String(value).trim();
  return trimmed.length > 0 ? trimmed : null;
}

const KhuTroModel = {
  // Lấy tất cả khu trọ (mặc định chỉ lấy chưa xóa mềm)
  getAll: async (options = {}) => {
    const { status = 'active', onlyHoatDong = false } =
      typeof options === 'string' ? { status: options } : options || {};

    let sql = `
      SELECT ${KHU_TRO_COLUMNS}
      FROM KhuTro
      WHERE ${buildStatusCondition(status)}
    `;
    if (onlyHoatDong) {
      sql += ` AND TrangThai = 'HoatDong'`;
    }
    sql += ` ORDER BY MaKhu ASC`;

    const [rows] = await db.execute(sql);
    return rows;
  },

  // Lấy danh sách khu trọ theo MaND (Dành cho Quản lý)
  getByMaND: async (maND, options = {}) => {
    const { status = 'active', onlyHoatDong = false } =
      typeof options === 'string' ? { status: options } : options || {};

    let sql = `
      SELECT ${KHU_TRO_COLUMNS}
      FROM KhuTro
      WHERE MaND = ?
        AND ${buildStatusCondition(status)}
    `;
    if (onlyHoatDong) {
      sql += ` AND TrangThai = 'HoatDong'`;
    }
    sql += ` ORDER BY MaKhu ASC`;

    const [rows] = await db.execute(sql, [Number(maND)]);
    return rows;
  },

  // Lấy chi tiết 1 khu trọ theo MaKhu
  getById: async (maKhu, { includeDeleted = true } = {}) => {
    const deletedCond = includeDeleted ? '' : 'AND DeletedAt IS NULL';
    const sql = `
      SELECT ${KHU_TRO_COLUMNS}
      FROM KhuTro
      WHERE MaKhu = ? ${deletedCond}
      LIMIT 1
    `;
    const [rows] = await db.execute(sql, [Number(maKhu)]);
    return rows[0] || null;
  },

  // Kiểm tra trùng tên khu trọ (khớp ActiveKey: chỉ so với khu chưa xóa mềm)
  checkDuplicateTenKhu: async (
    tenKhu,
    excludeMaKhu = null,
    { includeDeleted = false } = {}
  ) => {
    let sql = `
      SELECT MaKhu, TenKhu, DeletedAt
      FROM KhuTro
      WHERE LOWER(TRIM(TenKhu)) = LOWER(TRIM(?))
    `;
    const params = [String(tenKhu || '').trim()];

    if (!includeDeleted) {
      sql += ` AND DeletedAt IS NULL `;
    }
    if (excludeMaKhu !== null && excludeMaKhu !== undefined) {
      sql += ` AND MaKhu != ? `;
      params.push(Number(excludeMaKhu));
    }

    sql += ` LIMIT 1`;
    const [rows] = await db.execute(sql, params);
    return rows[0] || null;
  },

  // Tìm khu trọ theo mã thẻ NFC đã băm HMAC-SHA256
  findByMaMoCua: async (
    hashedMaMoCua,
    { includeDeleted = false, excludeMaKhu = null } = {}
  ) => {
    let sql = `
      SELECT ${KHU_TRO_COLUMNS}
      FROM KhuTro
      WHERE MaMoCua = ?
    `;
    const params = [hashedMaMoCua];

    if (!includeDeleted) {
      sql += ` AND DeletedAt IS NULL AND TrangThai = 'HoatDong'`;
    }
    if (excludeMaKhu !== null && excludeMaKhu !== undefined) {
      sql += ` AND MaKhu != ?`;
      params.push(Number(excludeMaKhu));
    }

    sql += ` LIMIT 1`;
    const [rows] = await db.execute(sql, params);
    return rows[0] || null;
  },

  // Thêm khu trọ mới (MatKhau đã băm Bcrypt, MaMoCua 64 ký tự hex hoặc NULL)
  create: async ({
    MaND,
    TenKhu,
    MoTa,
    DiaChi,
    MatKhau,
    MaMoCua,
    TrangThai = 'HoatDong',
  }) => {
    const sql = `
      INSERT INTO KhuTro (MaND, TenKhu, MoTa, DiaChi, MatKhau, MaMoCua, TrangThai)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `;
    const [result] = await db.execute(sql, [
      Number(MaND),
      String(TenKhu || '').trim(),
      MoTa ? String(MoTa).trim() : '',
      String(DiaChi || '').trim(),
      MatKhau,
      normalizeMaMoCua(MaMoCua),
      TrangThai === 'NgungHoatDong' ? 'NgungHoatDong' : 'HoatDong',
    ]);
    return result.insertId;
  },

  // Sửa thông tin cơ bản khu trọ (chỉ áp dụng bản ghi chưa lưu trữ)
  update: async (maKhu, { MaND, TenKhu, MoTa, DiaChi, TrangThai = null }) => {
    const validTrangThai =
      TrangThai === 'HoatDong' || TrangThai === 'NgungHoatDong'
        ? TrangThai
        : null;

    const sql = `
      UPDATE KhuTro
      SET MaND = ?,
          TenKhu = ?,
          MoTa = ?,
          DiaChi = ?,
          TrangThai = COALESCE(?, TrangThai)
      WHERE MaKhu = ?
        AND DeletedAt IS NULL
    `;
    const [result] = await db.execute(sql, [
      Number(MaND),
      String(TenKhu || '').trim(),
      MoTa ? String(MoTa).trim() : '',
      String(DiaChi || '').trim(),
      validTrangThai,
      Number(maKhu),
    ]);
    return result.affectedRows > 0;
  },

  // Đổi mật khẩu mở cửa đã băm Bcrypt
  updateMatKhau: async (maKhu, hashedMatKhau) => {
    const sql = `
      UPDATE KhuTro
      SET MatKhau = ?
      WHERE MaKhu = ? AND DeletedAt IS NULL
    `;
    const [result] = await db.execute(sql, [hashedMatKhau, Number(maKhu)]);
    return result.affectedRows > 0;
  },

  // Ghi / cập nhật mã thẻ NFC đã băm HMAC-SHA256
  updateMaMoCua: async (maKhu, hashedMaMoCua) => {
    const sql = `
      UPDATE KhuTro
      SET MaMoCua = ?
      WHERE MaKhu = ? AND DeletedAt IS NULL
    `;
    const [result] = await db.execute(sql, [
      normalizeMaMoCua(hashedMaMoCua),
      Number(maKhu),
    ]);
    return result.affectedRows > 0;
  },

  // Đếm số phòng đang hoạt động (chưa xóa mềm) thuộc khu trọ
  countActivePhong: async (maKhu, conn = db) => {
    const [rows] = await conn.execute(
      `SELECT COUNT(*) AS total FROM Phong WHERE MaKhu = ? AND DeletedAt IS NULL`,
      [Number(maKhu)]
    );
    return Number(rows[0]?.total || 0);
  },

  // Quét toàn bộ 5 bảng có khóa ngoại trỏ về KhuTro.MaKhu
  hasAnyLinkedData: async (maKhu, conn = db) => {
    const id = Number(maKhu);
    const [[phongRows], [giaRows], [dvRows], [theRows], [lsRows]] =
      await Promise.all([
        conn.execute(`SELECT COUNT(*) AS cnt FROM Phong WHERE MaKhu = ?`, [id]),
        conn.execute(`SELECT COUNT(*) AS cnt FROM GiaDienNuoc WHERE MaKhu = ?`, [id]),
        conn.execute(`SELECT COUNT(*) AS cnt FROM PhiDichVu WHERE MaKhu = ?`, [id]),
        conn.execute(`SELECT COUNT(*) AS cnt FROM TheRaVao WHERE MaKhu = ?`, [id]),
        conn.execute(`SELECT COUNT(*) AS cnt FROM LichSuThe WHERE MaKhu = ?`, [id]),
      ]);

    const counts = {
      phong: Number(phongRows[0]?.cnt || 0),
      giaDienNuoc: Number(giaRows[0]?.cnt || 0),
      phiDichVu: Number(dvRows[0]?.cnt || 0),
      theRaVao: Number(theRows[0]?.cnt || 0),
      lichSuThe: Number(lsRows[0]?.cnt || 0),
    };

    return {
      hasLinked: Object.values(counts).some((c) => c > 0),
      counts,
    };
  },

  // Xóa mềm khu trọ an toàn trong Transaction (chặn nếu còn phòng hoạt động)
  softDelete: async (maKhu) => {
    const id = Number(maKhu);
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      const [rows] = await conn.execute(
        `SELECT MaKhu, DeletedAt FROM KhuTro WHERE MaKhu = ? FOR UPDATE`,
        [id]
      );
      const khu = rows[0];
      if (!khu) {
        await conn.rollback();
        return { softDeleted: false, reason: 'NOT_FOUND' };
      }
      if (khu.DeletedAt !== null) {
        await conn.rollback();
        return { softDeleted: false, reason: 'ALREADY_ARCHIVED' };
      }

      const activeRooms = await KhuTroModel.countActivePhong(id, conn);
      if (activeRooms > 0) {
        await conn.rollback();
        return { softDeleted: false, reason: 'HAS_ACTIVE_ROOMS', activeRooms };
      }

      const [result] = await conn.execute(
        `UPDATE KhuTro
         SET DeletedAt = NOW(), TrangThai = 'NgungHoatDong'
         WHERE MaKhu = ? AND DeletedAt IS NULL`,
        [id]
      );

      await conn.commit();
      return { softDeleted: result.affectedRows > 0 };
    } catch (error) {
      await conn.rollback();
      throw error;
    } finally {
      conn.release();
    }
  },

  // Khôi phục khu trọ từ Lưu trữ (kiểm tra trùng TenKhu khớp ActiveKey)
  restore: async (maKhu) => {
    const id = Number(maKhu);
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      const [rows] = await conn.execute(
        `SELECT MaKhu, TenKhu, DeletedAt FROM KhuTro WHERE MaKhu = ? FOR UPDATE`,
        [id]
      );
      const khu = rows[0];
      if (!khu) {
        await conn.rollback();
        return { restored: false, reason: 'NOT_FOUND' };
      }
      if (khu.DeletedAt === null) {
        await conn.rollback();
        return { restored: false, reason: 'NOT_ARCHIVED' };
      }

      const [dupRows] = await conn.execute(
        `SELECT MaKhu
         FROM KhuTro
         WHERE LOWER(TRIM(TenKhu)) = LOWER(TRIM(?))
           AND DeletedAt IS NULL
           AND MaKhu != ?
         LIMIT 1`,
        [khu.TenKhu, id]
      );
      if (dupRows.length > 0) {
        await conn.rollback();
        return { restored: false, reason: 'DUPLICATE_NAME', TenKhu: khu.TenKhu };
      }

      const [result] = await conn.execute(
        `UPDATE KhuTro
         SET DeletedAt = NULL, TrangThai = 'HoatDong'
         WHERE MaKhu = ? AND DeletedAt IS NOT NULL`,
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

  // Xóa cứng khu trọ an toàn trong Transaction (chỉ khi hoàn toàn chưa phát sinh liên kết)
  hardDelete: async (maKhu) => {
    const id = Number(maKhu);
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      const [rows] = await conn.execute(
        `SELECT MaKhu FROM KhuTro WHERE MaKhu = ? FOR UPDATE`,
        [id]
      );
      if (!rows[0]) {
        await conn.rollback();
        return { deleted: false, hasLinked: false };
      }

      const { hasLinked, counts } = await KhuTroModel.hasAnyLinkedData(id, conn);
      if (hasLinked) {
        await conn.rollback();
        return { deleted: false, hasLinked: true, linkedCounts: counts };
      }

      const [result] = await conn.execute(`DELETE FROM KhuTro WHERE MaKhu = ?`, [id]);

      await conn.commit();
      return { deleted: result.affectedRows > 0, hasLinked: false };
    } catch (error) {
      await conn.rollback();
      throw error;
    } finally {
      conn.release();
    }
  },

  // Giữ tương thích tên hàm cũ
  delete: async (maKhu) => {
    const res = await KhuTroModel.hardDelete(maKhu);
    return res.deleted;
  },
};

module.exports = KhuTroModel;