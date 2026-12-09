// server/src/app/models/phiDichVu.model.js
const db = require('../../database/db');

const VALID_CACH_TINH = ['TheoPhong', 'TheoNguoi', 'TheoSoLuong'];
const VALID_TRANG_THAI = ['DangApDung', 'NgungApDung'];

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

function normalizeCachTinh(value, fallback = 'TheoPhong') {
  return VALID_CACH_TINH.includes(value) ? value : fallback;
}

function normalizeTrangThai(value, fallback = 'DangApDung') {
  return VALID_TRANG_THAI.includes(value) ? value : fallback;
}

function normalizeNhomDichVu(value, fallback = 'Khac') {
  if (value === undefined || value === null) return fallback;
  const trimmed = String(value).trim();
  return trimmed.length > 0 ? trimmed : fallback;
}

const PhiDichVuModel = {
  // 1. Lấy danh sách phí dịch vụ (không tìm theo mã nội bộ MaDV)
  getAll: async (searchOrOptions = '', options = {}) => {
    let search = '';
    let maKhu = undefined;
    let nhomDichVu = '';
    let cachTinh = '';
    let trangThai = '';
    let allowedMaKhuIds = null;

    if (typeof searchOrOptions === 'object' && searchOrOptions !== null) {
      search = searchOrOptions.search || '';
      maKhu = searchOrOptions.maKhu;
      nhomDichVu = searchOrOptions.nhomDichVu || '';
      cachTinh = searchOrOptions.cachTinh || '';
      trangThai = searchOrOptions.trangThai || '';
      allowedMaKhuIds = searchOrOptions.allowedMaKhuIds ?? null;
    } else {
      search = searchOrOptions || '';
      maKhu = options?.maKhu;
      nhomDichVu = options?.nhomDichVu || '';
      cachTinh = options?.cachTinh || '';
      trangThai = options?.trangThai || '';
      allowedMaKhuIds = options?.allowedMaKhuIds ?? null;
    }

    let sql = `
      SELECT
        dv.MaDV,
        dv.MaKhu,
        dv.TenDV,
        dv.NhomDichVu,
        dv.DonGia,
        dv.DonViTinh,
        dv.CachTinh,
        dv.MoTa,
        dv.TrangThai,
        k.TenKhu
      FROM PhiDichVu dv
      LEFT JOIN KhuTro k ON dv.MaKhu = k.MaKhu
      WHERE 1 = 1
    `;
    const params = [];

    if (maKhu !== undefined && maKhu !== '' && maKhu !== 'ALL') {
      if (maKhu === null || maKhu === 'GLOBAL' || Number(maKhu) === 0) {
        sql += ` AND dv.MaKhu IS NULL`;
      } else {
        const parsedKhu = Number(maKhu);
        if (Number.isInteger(parsedKhu) && parsedKhu > 0) {
          sql += ` AND dv.MaKhu = ?`;
          params.push(parsedKhu);
        }
      }
    }

    if (Array.isArray(allowedMaKhuIds)) {
      if (allowedMaKhuIds.length === 0) {
        sql += ` AND dv.MaKhu IS NULL`;
      } else {
        const placeholders = allowedMaKhuIds.map(() => '?').join(',');
        sql += ` AND (dv.MaKhu IS NULL OR dv.MaKhu IN (${placeholders}))`;
        params.push(...allowedMaKhuIds.map(Number));
      }
    }

    if (nhomDichVu && String(nhomDichVu).trim() !== '' && nhomDichVu !== 'ALL') {
      sql += ` AND dv.NhomDichVu = ?`;
      params.push(String(nhomDichVu).trim());
    }

    if (cachTinh && VALID_CACH_TINH.includes(cachTinh)) {
      sql += ` AND dv.CachTinh = ?`;
      params.push(cachTinh);
    }

    if (trangThai && VALID_TRANG_THAI.includes(trangThai)) {
      sql += ` AND dv.TrangThai = ?`;
      params.push(trangThai);
    }

    if (search && String(search).trim() !== '') {
      const pattern = `%${String(search).trim()}%`;
      sql += `
        AND (
          dv.TenDV LIKE ?
          OR dv.NhomDichVu LIKE ?
          OR dv.DonViTinh LIKE ?
          OR dv.MoTa LIKE ?
          OR k.TenKhu LIKE ?
        )
      `;
      params.push(pattern, pattern, pattern, pattern, pattern);
    }

    sql += ` ORDER BY (dv.MaKhu IS NOT NULL) ASC, dv.MaKhu ASC, dv.MaDV ASC`;
    const [rows] = await db.execute(sql, params);
    return rows;
  },

  // Lấy danh sách dịch vụ đang áp dụng cho 1 cơ sở (dịch vụ chung + dịch vụ riêng cơ sở)
  getAvailableForKhu: async (maKhu) => {
    const normalized = normalizeMaKhu(maKhu);
    const sql = `
      SELECT
        dv.MaDV, dv.MaKhu, dv.TenDV, dv.NhomDichVu,
        dv.DonGia, dv.DonViTinh, dv.CachTinh, dv.MoTa, dv.TrangThai,
        k.TenKhu
      FROM PhiDichVu dv
      LEFT JOIN KhuTro k ON dv.MaKhu = k.MaKhu
      WHERE dv.TrangThai = 'DangApDung'
        AND (dv.MaKhu IS NULL ${normalized !== null ? 'OR dv.MaKhu = ?' : ''})
      ORDER BY (dv.MaKhu IS NOT NULL) DESC, dv.MaDV ASC
    `;
    const [rows] = await db.execute(sql, normalized !== null ? [normalized] : []);
    return rows;
  },

  // 2. Lấy chi tiết dịch vụ theo MaDV
  getById: async (maDV, conn = db) => {
    const sql = `
      SELECT
        dv.MaDV,
        dv.MaKhu,
        dv.TenDV,
        dv.NhomDichVu,
        dv.DonGia,
        dv.DonViTinh,
        dv.CachTinh,
        dv.MoTa,
        dv.TrangThai,
        k.TenKhu
      FROM PhiDichVu dv
      LEFT JOIN KhuTro k ON dv.MaKhu = k.MaKhu
      WHERE dv.MaDV = ?
      LIMIT 1
    `;
    const [rows] = await conn.execute(sql, [Number(maDV)]);
    return rows[0] || null;
  },

  // 3. Kiểm tra trùng tên dịch vụ trong cùng phạm vi cơ sở (UK(MaKhuKey, TenDV))
  getByName: async (tenDV, excludeMaDV = null, { maKhu = null } = {}) => {
    const normalizedKhu = normalizeMaKhu(maKhu);
    let sql = `
      SELECT
        MaDV, MaKhu, TenDV, NhomDichVu, DonGia, DonViTinh,
        CachTinh, MoTa, TrangThai
      FROM PhiDichVu
      WHERE IFNULL(MaKhu, 0) = IFNULL(?, 0)
        AND LOWER(TRIM(TenDV)) = LOWER(TRIM(?))
    `;
    const params = [normalizedKhu, String(tenDV || '').trim()];

    if (excludeMaDV !== null && excludeMaDV !== undefined) {
      sql += ` AND MaDV != ?`;
      params.push(Number(excludeMaDV));
    }

    sql += ` LIMIT 1`;
    const [rows] = await db.execute(sql, params);
    return rows[0] || null;
  },

  // 4. Thêm dịch vụ mới
  create: async ({
    MaKhu = null,
    TenDV,
    NhomDichVu = 'Khac',
    DonGia,
    DonViTinh,
    CachTinh = 'TheoPhong',
    MoTa = '',
    TrangThai = 'DangApDung',
  }) => {
    const donGiaNum = Number(DonGia);
    if (!Number.isFinite(donGiaNum) || donGiaNum < 0) {
      throw new Error('Đơn giá dịch vụ phải là số không âm hợp lệ!');
    }

    const sql = `
      INSERT INTO PhiDichVu (
        MaKhu, TenDV, NhomDichVu, DonGia, DonViTinh, CachTinh, MoTa, TrangThai
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `;
    const [result] = await db.execute(sql, [
      normalizeMaKhu(MaKhu),
      String(TenDV).trim(),
      normalizeNhomDichVu(NhomDichVu, 'Khac'),
      donGiaNum,
      String(DonViTinh).trim(),
      normalizeCachTinh(CachTinh, 'TheoPhong'),
      MoTa ? String(MoTa).trim() : '',
      normalizeTrangThai(TrangThai, 'DangApDung'),
    ]);
    return result.insertId;
  },

  // 5. Cập nhật dịch vụ
  update: async (
    maDV,
    { MaKhu, TenDV, NhomDichVu, DonGia, DonViTinh, CachTinh, MoTa, TrangThai }
  ) => {
    const donGiaNum = Number(DonGia);
    if (!Number.isFinite(donGiaNum) || donGiaNum < 0) {
      throw new Error('Đơn giá dịch vụ phải là số không âm hợp lệ!');
    }

    const setClauses = [
      'TenDV = ?',
      'DonGia = ?',
      'DonViTinh = ?',
      'MoTa = ?',
    ];
    const params = [
      String(TenDV).trim(),
      donGiaNum,
      String(DonViTinh).trim(),
      MoTa ? String(MoTa).trim() : '',
    ];

    if (MaKhu !== undefined) {
      setClauses.push('MaKhu = ?');
      params.push(normalizeMaKhu(MaKhu));
    }
    if (NhomDichVu !== undefined) {
      setClauses.push('NhomDichVu = ?');
      params.push(normalizeNhomDichVu(NhomDichVu, 'Khac'));
    }
    if (CachTinh !== undefined) {
      setClauses.push('CachTinh = ?');
      params.push(normalizeCachTinh(CachTinh, 'TheoPhong'));
    }
    if (TrangThai !== undefined) {
      setClauses.push('TrangThai = ?');
      params.push(normalizeTrangThai(TrangThai, 'DangApDung'));
    }

    params.push(Number(maDV));

    const sql = `
      UPDATE PhiDichVu
      SET ${setClauses.join(', ')}
      WHERE MaDV = ?
    `;
    const [result] = await db.execute(sql, params);
    return result.affectedRows > 0;
  },

  // 6. Đổi nhanh trạng thái dịch vụ (DangApDung <-> NgungApDung)
  updateTrangThai: async (maDV, trangThai, conn = db) => {
    if (!VALID_TRANG_THAI.includes(trangThai)) {
      throw new Error('Trạng thái phí dịch vụ không hợp lệ!');
    }
    const sql = `
      UPDATE PhiDichVu
      SET TrangThai = ?
      WHERE MaDV = ?
    `;
    const [result] = await conn.execute(sql, [trangThai, Number(maDV)]);
    return result.affectedRows > 0;
  },

  // Kiểm tra liên kết khóa ngoại (ChiTietPhiDichVu & ChiTietHoaDonDichVu)
  hasAnyLinkedData: async (maDV, conn = db) => {
    const id = Number(maDV);
    const [[cthdRows], [ctHoaDonRows]] = await Promise.all([
      conn.execute(
        `SELECT COUNT(*) AS cnt FROM ChiTietPhiDichVu WHERE MaDV = ?`,
        [id]
      ),
      conn.execute(
        `SELECT COUNT(*) AS cnt FROM ChiTietHoaDonDichVu WHERE MaDV = ?`,
        [id]
      ),
    ]);

    const counts = {
      chiTietPhiDichVu: Number(cthdRows[0]?.cnt || 0),
      chiTietHoaDonDichVu: Number(ctHoaDonRows[0]?.cnt || 0),
    };
    return {
      hasLinked: Object.values(counts).some((c) => c > 0),
      counts,
    };
  },

  // 7. Safe Referential-Check Delete: Transaction + SELECT ... FOR UPDATE
  safeDelete: async (maDV) => {
    const id = Number(maDV);
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      const [rows] = await conn.execute(
        `SELECT MaDV, TenDV, TrangThai FROM PhiDichVu WHERE MaDV = ? FOR UPDATE`,
        [id]
      );
      const item = rows[0];
      if (!item) {
        await conn.rollback();
        return { deleted: false, reason: 'NOT_FOUND', hasLinked: false };
      }

      const { hasLinked, counts } = await PhiDichVuModel.hasAnyLinkedData(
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
          suggestedTrangThai: 'NgungApDung',
          phiDichVu: {
            TenDV: item.TenDV,
            TrangThai: item.TrangThai,
          },
        };
      }

      const [result] = await conn.execute(
        `DELETE FROM PhiDichVu WHERE MaDV = ?`,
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
  delete: async (maDV) => PhiDichVuModel.safeDelete(maDV),
};

module.exports = PhiDichVuModel;