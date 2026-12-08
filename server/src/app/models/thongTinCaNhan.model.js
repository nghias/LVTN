// server/src/app/models/thongTinCaNhan.model.js
const db = require('../../database/db');
const {
  encryptAES,
  hashPII,
  normalizePiiValue,
  decryptPiiRow,
  decryptPiiList,
} = require('../../utils/crypto.util');

const prepareWritePayload = (data = {}) => {
  const cleanCCCD = normalizePiiValue(data.CCCD, 'cccd') || null;
  const cleanSDT = normalizePiiValue(data.SDT, 'sdt') || '';
  const cleanEmail = normalizePiiValue(data.Email, 'email') || null;
  const cleanNoiCap = data.NoiCap
    ? String(data.NoiCap).trim()
    : 'Cục Cảnh sát QLHC về TTXH';
  const cleanDiaChi = data.DiaChi ? String(data.DiaChi).trim() : null;

  return {
    HoTen: data.HoTen ? String(data.HoTen).trim() : '',
    GioiTinh: data.GioiTinh || 'Nam',
    NamSinh: data.NamSinh ? Number(data.NamSinh) : null,
    CCCD: cleanCCCD ? encryptAES(cleanCCCD) : null,
    CCCDHash: hashPII(cleanCCCD, 'cccd'),
    NgayCap: data.NgayCap || null,
    NoiCap: cleanNoiCap ? encryptAES(cleanNoiCap) : null,
    SDT: cleanSDT ? encryptAES(cleanSDT) : '',
    SDTHash: hashPII(cleanSDT, 'sdt'),
    Email: cleanEmail ? encryptAES(cleanEmail) : null,
    EmailHash: hashPII(cleanEmail, 'email'),
    DiaChi: cleanDiaChi ? encryptAES(cleanDiaChi) : null,
    NgheNghiep: data.NgheNghiep ? String(data.NgheNghiep).trim() : null,
  };
};

const ThongTinCaNhanModel = {
  // 1. Lấy toàn bộ danh sách thông tin cá nhân (tự giải mã)
  getAll: async () => {
    const sql = `
      SELECT 
        MaTTCN, MaND, HoTen, GioiTinh, NamSinh,
        CCCD, DATE_FORMAT(NgayCap, '%Y-%m-%d') AS NgayCap, NoiCap,
        SDT, Email, DiaChi, NgheNghiep, UpdatedAt
      FROM ThongTinCaNhan
      ORDER BY MaTTCN DESC
    `;
    const [rows] = await db.execute(sql);
    return decryptPiiList(rows);
  },

  // 2. Lấy thông tin cá nhân của 1 người dùng theo MaND (tự giải mã)
  getByMaND: async (maND) => {
    const sql = `
      SELECT 
        MaTTCN, MaND, HoTen, GioiTinh, NamSinh,
        CCCD, DATE_FORMAT(NgayCap, '%Y-%m-%d') AS NgayCap, NoiCap,
        SDT, Email, DiaChi, NgheNghiep, UpdatedAt
      FROM ThongTinCaNhan
      WHERE MaND = ?
      LIMIT 1
    `;
    const [rows] = await db.execute(sql, [Number(maND)]);
    return rows[0] ? decryptPiiRow(rows[0]) : null;
  },

  // Bí danh tương thích
  findByMaND: async (maND) => {
    return ThongTinCaNhanModel.getByMaND(maND);
  },

  // 3. Lấy thông tin cá nhân theo danh sách MaND (tự giải mã)
  getByMaNDList: async (maNDIds = []) => {
    if (!maNDIds || maNDIds.length === 0) return [];
    const placeholders = maNDIds.map(() => '?').join(',');
    const sql = `
      SELECT 
        MaTTCN, MaND, HoTen, GioiTinh, NamSinh,
        CCCD, DATE_FORMAT(NgayCap, '%Y-%m-%d') AS NgayCap, NoiCap,
        SDT, Email, DiaChi, NgheNghiep, UpdatedAt
      FROM ThongTinCaNhan
      WHERE MaND IN (${placeholders})
    `;
    const [rows] = await db.execute(sql, maNDIds.map(Number));
    return decryptPiiList(rows);
  },

  // 4. Tìm hồ sơ cá nhân chính xác theo Email thông qua Blind Index (phục vụ Quên mật khẩu)
  findByEmail: async (email) => {
    const emailHash = hashPII(email, 'email');
    if (!emailHash) return null;

    const sql = `
      SELECT 
        MaTTCN, MaND, HoTen, GioiTinh, NamSinh,
        CCCD, DATE_FORMAT(NgayCap, '%Y-%m-%d') AS NgayCap, NoiCap,
        SDT, Email, DiaChi, NgheNghiep, UpdatedAt
      FROM ThongTinCaNhan
      WHERE EmailHash = ?
      LIMIT 1
    `;
    const [rows] = await db.execute(sql, [emailHash]);
    return rows[0] ? decryptPiiRow(rows[0]) : null;
  },

  // 5. Tìm hồ sơ cá nhân theo Email hoặc SĐT thông qua Blind Index
  findByEmailOrSDT: async (identifier) => {
    const emailHash = hashPII(identifier, 'email');
    const sdtHash = hashPII(identifier, 'sdt');

    const conditions = [];
    const params = [];

    if (emailHash) {
      conditions.push('EmailHash = ?');
      params.push(emailHash);
    }
    if (sdtHash) {
      conditions.push('SDTHash = ?');
      params.push(sdtHash);
    }
    if (conditions.length === 0) return null;

    const sql = `
      SELECT 
        MaTTCN, MaND, HoTen, GioiTinh, NamSinh,
        CCCD, DATE_FORMAT(NgayCap, '%Y-%m-%d') AS NgayCap, NoiCap,
        SDT, Email, DiaChi, NgheNghiep, UpdatedAt
      FROM ThongTinCaNhan
      WHERE ${conditions.join(' OR ')}
      LIMIT 1
    `;
    const [rows] = await db.execute(sql, params);
    return rows[0] ? decryptPiiRow(rows[0]) : null;
  },

  // 6. Kiểm tra trùng Email, SĐT, CCCD với người dùng khác bằng Blind Index
  checkDuplicate: async (maND, { Email, SDT, CCCD }) => {
    const emailHash = hashPII(Email, 'email');
    const sdtHash = hashPII(SDT, 'sdt');
    const cccdHash = hashPII(CCCD, 'cccd');

    const conditions = [];
    const params = [Number(maND) || 0];

    if (emailHash) {
      conditions.push('EmailHash = ?');
      params.push(emailHash);
    }
    if (sdtHash) {
      conditions.push('SDTHash = ?');
      params.push(sdtHash);
    }
    if (cccdHash) {
      conditions.push('CCCDHash = ?');
      params.push(cccdHash);
    }

    if (conditions.length === 0) return null;

    const sql = `
      SELECT MaTTCN, MaND, Email, SDT, CCCD
      FROM ThongTinCaNhan
      WHERE MaND != ?
        AND (${conditions.join(' OR ')})
      LIMIT 1
    `;
    const [rows] = await db.execute(sql, params);
    return rows[0] ? decryptPiiRow(rows[0]) : null;
  },

  // 7. Thêm mới hồ sơ thông tin cá nhân (tự động mã hóa 5 cột + sinh 3 cột Hash)
  create: async (data) => {
    const pii = prepareWritePayload(data);
    const sql = `
      INSERT INTO ThongTinCaNhan (
        MaND, HoTen, GioiTinh, NamSinh,
        CCCD, CCCDHash, NgayCap, NoiCap,
        SDT, SDTHash, Email, EmailHash, DiaChi, NgheNghiep
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;
    const [result] = await db.execute(sql, [
      Number(data.MaND),
      pii.HoTen,
      pii.GioiTinh,
      pii.NamSinh,
      pii.CCCD,
      pii.CCCDHash,
      pii.NgayCap,
      pii.NoiCap,
      pii.SDT,
      pii.SDTHash,
      pii.Email,
      pii.EmailHash,
      pii.DiaChi,
      pii.NgheNghiep,
    ]);
    return result.insertId;
  },

  // 8. Cập nhật hồ sơ theo MaND (không dùng ON DUPLICATE KEY UPDATE để tránh ghi đè nhầm khi trùng Hash)
  upsertByMaND: async (maND, data) => {
    const pii = prepareWritePayload(data);
    const [existing] = await db.execute(
      `SELECT MaTTCN FROM ThongTinCaNhan WHERE MaND = ? LIMIT 1`,
      [Number(maND)]
    );

    if (existing.length > 0) {
      const [result] = await db.execute(
        `UPDATE ThongTinCaNhan
         SET HoTen = ?, GioiTinh = ?, NamSinh = ?,
             CCCD = ?, CCCDHash = ?,
             NgayCap = ?, NoiCap = ?,
             SDT = ?, SDTHash = ?,
             Email = ?, EmailHash = ?,
             DiaChi = ?, NgheNghiep = ?
         WHERE MaND = ?`,
        [
          pii.HoTen,
          pii.GioiTinh,
          pii.NamSinh,
          pii.CCCD,
          pii.CCCDHash,
          pii.NgayCap,
          pii.NoiCap,
          pii.SDT,
          pii.SDTHash,
          pii.Email,
          pii.EmailHash,
          pii.DiaChi,
          pii.NgheNghiep,
          Number(maND),
        ]
      );
      return result.affectedRows > 0;
    }

    const insertId = await ThongTinCaNhanModel.create({ ...data, MaND: maND });
    return Boolean(insertId);
  },

  // 9. Xóa thông tin cá nhân theo MaND
  deleteByMaND: async (maND) => {
    const sql = `DELETE FROM ThongTinCaNhan WHERE MaND = ?`;
    const [result] = await db.execute(sql, [Number(maND)]);
    return result.affectedRows > 0;
  },
};

module.exports = ThongTinCaNhanModel;