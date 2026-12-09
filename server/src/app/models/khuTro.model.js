// server/src/app/models/khuTro.model.js
const db = require('../../database/db');

const VALID_KHU_STATUSES = ['HoatDong', 'NgungHoatDong'];

const KHU_TRO_COLUMNS = `
  MaKhu, MaND, TenKhu, MoTa, DiaChi, MatKhau, MaMoCua, TrangThai
`;

function normalizeMaMoCua(value) {
  if (value === undefined || value === null) return null;
  const trimmed = String(value).trim();
  return trimmed.length > 0 ? trimmed : null;
}

const KhuTroModel = {
  // Lấy tất cả khu trọ (hỗ trợ lọc TrangThai / onlyHoatDong)
  getAll: async (options = {}) => {
    const { onlyHoatDong = false, trangThai = null } = options || {};

    let sql = `
      SELECT ${KHU_TRO_COLUMNS}
      FROM KhuTro
      WHERE 1 = 1
    `;
    const params = [];

    if (onlyHoatDong) {
      sql += ` AND TrangThai = 'HoatDong'`;
    } else if (trangThai && VALID_KHU_STATUSES.includes(trangThai)) {
      sql += ` AND TrangThai = ?`;
      params.push(trangThai);
    }

    sql += ` ORDER BY MaKhu ASC`;
    const [rows] = await db.execute(sql, params);
    return rows;
  },

  // Lấy danh sách khu trọ theo MaND (Dành cho Quản lý)
  getByMaND: async (maND, options = {}) => {
    const { onlyHoatDong = false, trangThai = null } = options || {};

    let sql = `
      SELECT ${KHU_TRO_COLUMNS}
      FROM KhuTro
      WHERE MaND = ?
    `;
    const params = [Number(maND)];

    if (onlyHoatDong) {
      sql += ` AND TrangThai = 'HoatDong'`;
    } else if (trangThai && VALID_KHU_STATUSES.includes(trangThai)) {
      sql += ` AND TrangThai = ?`;
      params.push(trangThai);
    }

    sql += ` ORDER BY MaKhu ASC`;
    const [rows] = await db.execute(sql, params);
    return rows;
  },

  // Lấy chi tiết 1 khu trọ theo MaKhu
  getById: async (maKhu, conn = db) => {
    const sql = `
      SELECT ${KHU_TRO_COLUMNS}
      FROM KhuTro
      WHERE MaKhu = ?
      LIMIT 1
    `;
    const [rows] = await conn.execute(sql, [Number(maKhu)]);
    return rows[0] || null;
  },

  // Kiểm tra trùng tên khu trọ
  checkDuplicateTenKhu: async (tenKhu, excludeMaKhu = null) => {
    let sql = `
      SELECT MaKhu, TenKhu
      FROM KhuTro
      WHERE LOWER(TRIM(TenKhu)) = LOWER(TRIM(?))
    `;
    const params = [String(tenKhu || '').trim()];

    if (excludeMaKhu !== null && excludeMaKhu !== undefined) {
      sql += ` AND MaKhu != ?`;
      params.push(Number(excludeMaKhu));
    }

    sql += ` LIMIT 1`;
    const [rows] = await db.execute(sql, params);
    return rows[0] || null;
  },

  // Tìm khu trọ theo mã thẻ NFC đã băm HMAC-SHA256
  // Lưu ý: Khi kiểm tra trùng UNIQUE lúc thêm/sửa, truyền { onlyHoatDong: false, excludeMaKhu }
  findByMaMoCua: async (
    hashedMaMoCua,
    { onlyHoatDong = true, excludeMaKhu = null } = {}
  ) => {
    let sql = `
      SELECT ${KHU_TRO_COLUMNS}
      FROM KhuTro
      WHERE MaMoCua = ?
    `;
    const params = [hashedMaMoCua];

    if (onlyHoatDong) {
      sql += ` AND TrangThai = 'HoatDong'`;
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

  // Sửa thông tin cơ bản khu trọ
  update: async (maKhu, { MaND, TenKhu, MoTa, DiaChi, TrangThai = null }) => {
    const validTrangThai = VALID_KHU_STATUSES.includes(TrangThai)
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

  // Đổi nhanh trạng thái hoạt động cơ sở (HoatDong <-> NgungHoatDong)
  updateTrangThai: async (maKhu, trangThai, conn = db) => {
    if (!VALID_KHU_STATUSES.includes(trangThai)) {
      throw new Error('Trạng thái cơ sở không hợp lệ!');
    }
    const sql = `
      UPDATE KhuTro
      SET TrangThai = ?
      WHERE MaKhu = ?
    `;
    const [result] = await conn.execute(sql, [trangThai, Number(maKhu)]);
    return result.affectedRows > 0;
  },

  // Đổi mật khẩu mở cửa đã băm Bcrypt
  updateMatKhau: async (maKhu, hashedMatKhau) => {
    const sql = `
      UPDATE KhuTro
      SET MatKhau = ?
      WHERE MaKhu = ?
    `;
    const [result] = await db.execute(sql, [hashedMatKhau, Number(maKhu)]);
    return result.affectedRows > 0;
  },

  // Ghi / cập nhật mã thẻ NFC đã băm HMAC-SHA256
  updateMaMoCua: async (maKhu, hashedMaMoCua) => {
    const sql = `
      UPDATE KhuTro
      SET MaMoCua = ?
      WHERE MaKhu = ?
    `;
    const [result] = await db.execute(sql, [
      normalizeMaMoCua(hashedMaMoCua),
      Number(maKhu),
    ]);
    return result.affectedRows > 0;
  },

  // Đếm tổng số phòng thuộc khu trọ
  countPhong: async (maKhu, conn = db) => {
    const [rows] = await conn.execute(
      `SELECT COUNT(*) AS total FROM Phong WHERE MaKhu = ?`,
      [Number(maKhu)]
    );
    return Number(rows[0]?.total || 0);
  },

  // Giữ tương thích tạm với tên hàm cũ (nếu còn chỗ gọi ở đợt sau)
  countActivePhong: async (maKhu, conn = db) => KhuTroModel.countPhong(maKhu, conn),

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

  // Safe Referential-Check Delete: Transaction + SELECT ... FOR UPDATE
  safeDelete: async (maKhu) => {
    const id = Number(maKhu);
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      const [rows] = await conn.execute(
        `SELECT MaKhu, TenKhu, TrangThai FROM KhuTro WHERE MaKhu = ? FOR UPDATE`,
        [id]
      );
      const khu = rows[0];
      if (!khu) {
        await conn.rollback();
        return { deleted: false, reason: 'NOT_FOUND', hasLinked: false };
      }

      const { hasLinked, counts } = await KhuTroModel.hasAnyLinkedData(id, conn);
      if (hasLinked) {
        await conn.rollback();
        return {
          deleted: false,
          reason: 'HAS_LINKED_DATA',
          hasLinked: true,
          linkedCounts: counts,
          suggestedTrangThai: 'NgungHoatDong',
          khuTro: {
            TenKhu: khu.TenKhu,
            TrangThai: khu.TrangThai,
          },
        };
      }

      const [result] = await conn.execute(`DELETE FROM KhuTro WHERE MaKhu = ?`, [id]);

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
  delete: async (maKhu) => KhuTroModel.safeDelete(maKhu),
};

module.exports = KhuTroModel;