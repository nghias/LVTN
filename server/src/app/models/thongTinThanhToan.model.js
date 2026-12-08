// server/src/app/models/thongTinThanhToan.model.js
const db = require('../../database/db');
const {
  encryptPayosValue,
  decryptPayosRow,
  decryptPayosList,
} = require('../../utils/crypto.util');

const SELECT_COLUMNS = `
  MaTTTT,
  MaTTTT AS MaTT,
  MaND,
  TenNganHang,
  STK,
  ChuTaiKhoan,
  PayosClientId,
  PayosApiKey,
  PayosChecksumKey,
  UpdatedAt
`;

const ThongTinThanhToanModel = {
  // 1. Lấy tất cả bản ghi thông tin thanh toán (tự giải mã 3 khóa PayOS)
  getAll: async () => {
    const [rows] = await db.execute(
      `SELECT ${SELECT_COLUMNS}
       FROM ThongTinThanhToan
       ORDER BY MaTTTT ASC`
    );
    return decryptPayosList(rows);
  },

  // 2. Lấy bản ghi thông tin thanh toán chính của hệ thống (của Chủ trọ)
  getPrimary: async () => {
    const [rows] = await db.execute(
      `SELECT ${SELECT_COLUMNS}
       FROM ThongTinThanhToan
       ORDER BY MaTTTT ASC
       LIMIT 1`
    );
    return rows[0] ? decryptPayosRow(rows[0]) : null;
  },

  // 3. Lấy theo MaND (MaND là UNIQUE trong qltro_v2)
  getByMaND: async (maND) => {
    const [rows] = await db.execute(
      `SELECT ${SELECT_COLUMNS}
       FROM ThongTinThanhToan
       WHERE MaND = ?
       LIMIT 1`,
      [Number(maND)]
    );
    return rows[0] ? decryptPayosRow(rows[0]) : null;
  },

  // 4. Lấy theo MaTTTT
  getById: async (maTTTT) => {
    const [rows] = await db.execute(
      `SELECT ${SELECT_COLUMNS}
       FROM ThongTinThanhToan
       WHERE MaTTTT = ?
       LIMIT 1`,
      [Number(maTTTT)]
    );
    return rows[0] ? decryptPayosRow(rows[0]) : null;
  },

  // 5. Thêm mới thông tin thanh toán (tự động mã hóa AES-256 cho 3 khóa PayOS)
  create: async ({
    MaND,
    TenNganHang,
    STK,
    ChuTaiKhoan,
    PayosClientId = null,
    PayosApiKey = null,
    PayosChecksumKey = null,
  }) => {
    const [result] = await db.execute(
      `INSERT INTO ThongTinThanhToan 
        (MaND, TenNganHang, STK, ChuTaiKhoan, PayosClientId, PayosApiKey, PayosChecksumKey)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        Number(MaND),
        String(TenNganHang).trim(),
        String(STK).trim(),
        String(ChuTaiKhoan).trim().toUpperCase(),
        encryptPayosValue(PayosClientId),
        encryptPayosValue(PayosApiKey),
        encryptPayosValue(PayosChecksumKey),
      ]
    );
    return result.insertId;
  },

  // 6. Cập nhật thông tin thanh toán theo MaTTTT (chỉ mã hóa & ghi đè những khóa PayOS có truyền lên)
  update: async (
    maTTTT,
    {
      TenNganHang,
      STK,
      ChuTaiKhoan,
      PayosClientId,
      PayosApiKey,
      PayosChecksumKey,
    }
  ) => {
    const fields = ['TenNganHang = ?', 'STK = ?', 'ChuTaiKhoan = ?'];
    const params = [
      String(TenNganHang).trim(),
      String(STK).trim(),
      String(ChuTaiKhoan).trim().toUpperCase(),
    ];

    if (PayosClientId !== undefined) {
      fields.push('PayosClientId = ?');
      params.push(encryptPayosValue(PayosClientId));
    }
    if (PayosApiKey !== undefined) {
      fields.push('PayosApiKey = ?');
      params.push(encryptPayosValue(PayosApiKey));
    }
    if (PayosChecksumKey !== undefined) {
      fields.push('PayosChecksumKey = ?');
      params.push(encryptPayosValue(PayosChecksumKey));
    }

    params.push(Number(maTTTT));

    const [result] = await db.execute(
      `UPDATE ThongTinThanhToan
       SET ${fields.join(', ')}
       WHERE MaTTTT = ?`,
      params
    );
    return result.affectedRows > 0;
  },
};

module.exports = ThongTinThanhToanModel;