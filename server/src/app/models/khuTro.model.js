// server/src/app/models/khuTro.model.js
const db = require('../../database/db');

const VALID_KHU_STATUSES = ['HoatDong', 'NgungHoatDong'];
const VALID_GATE_MODES = ['NORMAL', 'LOCKED', 'OPEN_HOLD'];

const KHU_TRO_COLUMNS = `
  MaKhu,
  MaND,
  TenKhu,
  MoTa,
  DiaChi,
  MatKhau,
  MaMoCua,
  TIME_FORMAT(GioKhoaCua, '%H:%i') AS GioKhoaCua,
  TIME_FORMAT(GioMoKhoaCua, '%H:%i') AS GioMoKhoaCua,
  BatGioiNghiem,
  TrangThaiCong,
  TrangThai
`;

function normalizeMaMoCua(value) {
  if (value === undefined || value === null) return null;
  const trimmed = String(value).trim();
  return trimmed.length > 0 ? trimmed : null;
}

// Chuẩn hóa chuỗi giờ 'HH:mm' hoặc 'HH:mm:ss' -> 'HH:mm:00' cho kiểu TIME của MySQL/TiDB
function normalizeSqlTime(value) {
  if (value === undefined || value === null) return null;
  const trimmed = String(value).trim();
  if (!trimmed) return null;
  const match = trimmed.match(/^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/);
  if (!match) return null;
  return `${match[1]}:${match[2]}:00`;
}

function normalizeGateMode(value, fallback = 'NORMAL') {
  const clean = String(value || '').trim().toUpperCase();
  return VALID_GATE_MODES.includes(clean) ? clean : fallback;
}

const KhuTroModel = {
  VALID_KHU_STATUSES,
  VALID_GATE_MODES,
  normalizeSqlTime,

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

  // Truy vấn siêu gọn cấu hình cổng (dùng cho IoT ESP32 & kiểm tra nhanh khi quét thẻ/PIN)
  getGateControlById: async (maKhu, conn = db) => {
    const sql = `
      SELECT
        MaKhu,
        MaND,
        TenKhu,
        TrangThai,
        TIME_FORMAT(GioKhoaCua, '%H:%i') AS GioKhoaCua,
        TIME_FORMAT(GioMoKhoaCua, '%H:%i') AS GioMoKhoaCua,
        BatGioiNghiem,
        TrangThaiCong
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

  // Thêm khu trọ mới (có hỗ trợ khung giờ khóa/mở khóa cửa)
  create: async ({
    MaND,
    TenKhu,
    MoTa,
    DiaChi,
    MatKhau,
    MaMoCua,
    GioKhoaCua = null,
    GioMoKhoaCua = null,
    BatGioiNghiem = 0,
    TrangThaiCong = 'NORMAL',
    TrangThai = 'HoatDong',
  }) => {
    const sqlKhoa = normalizeSqlTime(GioKhoaCua);
    const sqlMoKhoa = normalizeSqlTime(GioMoKhoaCua);
    const hasBothTimes = Boolean(sqlKhoa && sqlMoKhoa && sqlKhoa !== sqlMoKhoa);
    const enabledFlag = hasBothTimes && Boolean(Number(BatGioiNghiem) || BatGioiNghiem === true) ? 1 : 0;

    const sql = `
      INSERT INTO KhuTro (
        MaND, TenKhu, MoTa, DiaChi, MatKhau, MaMoCua,
        GioKhoaCua, GioMoKhoaCua, BatGioiNghiem, TrangThaiCong, TrangThai
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;
    const [result] = await db.execute(sql, [
      Number(MaND),
      String(TenKhu || '').trim(),
      MoTa ? String(MoTa).trim() : '',
      String(DiaChi || '').trim(),
      MatKhau,
      normalizeMaMoCua(MaMoCua),
      sqlKhoa,
      sqlMoKhoa,
      enabledFlag,
      normalizeGateMode(TrangThaiCong, 'NORMAL'),
      TrangThai === 'NgungHoatDong' ? 'NgungHoatDong' : 'HoatDong',
    ]);
    return result.insertId;
  },

  // Sửa thông tin khu trọ (giữ nguyên giờ đóng/mở nếu payload không truyền lên)
  update: async (
    maKhu,
    {
      MaND,
      TenKhu,
      MoTa,
      DiaChi,
      TrangThai = null,
      GioKhoaCua = undefined,
      GioMoKhoaCua = undefined,
      BatGioiNghiem = undefined,
    }
  ) => {
    const validTrangThai = VALID_KHU_STATUSES.includes(TrangThai)
      ? TrangThai
      : null;

    const setClauses = [
      'MaND = ?',
      'TenKhu = ?',
      'MoTa = ?',
      'DiaChi = ?',
      'TrangThai = COALESCE(?, TrangThai)',
    ];
    const params = [
      Number(MaND),
      String(TenKhu || '').trim(),
      MoTa ? String(MoTa).trim() : '',
      String(DiaChi || '').trim(),
      validTrangThai,
    ];

    if (GioKhoaCua !== undefined) {
      setClauses.push('GioKhoaCua = ?');
      params.push(normalizeSqlTime(GioKhoaCua));
    }
    if (GioMoKhoaCua !== undefined) {
      setClauses.push('GioMoKhoaCua = ?');
      params.push(normalizeSqlTime(GioMoKhoaCua));
    }
    if (BatGioiNghiem !== undefined) {
      setClauses.push('BatGioiNghiem = ?');
      params.push(BatGioiNghiem ? 1 : 0);
    }

    params.push(Number(maKhu));

    const sql = `
      UPDATE KhuTro
      SET ${setClauses.join(', ')}
      WHERE MaKhu = ?
    `;
    const [result] = await db.execute(sql, params);
    return result.affectedRows > 0;
  },

  // Cập nhật riêng khung giờ khóa / mở khóa cửa (giờ giới nghiêm)
  updateGioDongMoCua: async (
    maKhu,
    { GioKhoaCua, GioMoKhoaCua, BatGioiNghiem }
  ) => {
    const sqlKhoa = normalizeSqlTime(GioKhoaCua);
    const sqlMoKhoa = normalizeSqlTime(GioMoKhoaCua);
    const enabledFlag = sqlKhoa && sqlMoKhoa && BatGioiNghiem ? 1 : 0;

    const sql = `
      UPDATE KhuTro
      SET GioKhoaCua = ?,
          GioMoKhoaCua = ?,
          BatGioiNghiem = ?
      WHERE MaKhu = ?
    `;
    const [result] = await db.execute(sql, [
      sqlKhoa,
      sqlMoKhoa,
      enabledFlag,
      Number(maKhu),
    ]);
    return result.affectedRows > 0;
  },

  // Cập nhật chế độ cổng bền vững: NORMAL | LOCKED | OPEN_HOLD
  updateTrangThaiCong: async (maKhu, trangThaiCong, conn = db) => {
    const cleanMode = normalizeGateMode(trangThaiCong, '');
    if (!cleanMode) {
      throw new Error('Trạng thái cổng không hợp lệ!');
    }
    const sql = `
      UPDATE KhuTro
      SET TrangThaiCong = ?
      WHERE MaKhu = ?
    `;
    const [result] = await conn.execute(sql, [cleanMode, Number(maKhu)]);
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

  countPhong: async (maKhu, conn = db) => {
    const [rows] = await conn.execute(
      `SELECT COUNT(*) AS total FROM Phong WHERE MaKhu = ?`,
      [Number(maKhu)]
    );
    return Number(rows[0]?.total || 0);
  },

  countActivePhong: async (maKhu, conn = db) =>
    KhuTroModel.countPhong(maKhu, conn),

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

      const [result] = await conn.execute(
        `DELETE FROM KhuTro WHERE MaKhu = ?`,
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

  delete: async (maKhu) => KhuTroModel.safeDelete(maKhu),
};

module.exports = KhuTroModel;