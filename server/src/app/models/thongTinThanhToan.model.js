// server/src/app/models/thongTinThanhToan.model.js
const db = require('../../database/db');
const {
  isAesEncrypted,
  encryptPayosValue,
  decryptPayosRow,
  decryptPayosList,
} = require('../../utils/crypto.util');

const SELECT_COLUMNS = `
  MaTTTT,
  MaND,
  TenNganHang,
  STK,
  ChuTaiKhoan,
  PayosClientId,
  PayosApiKey,
  PayosChecksumKey
`;

const ThongTinThanhToanModel = {
  // 1. Lấy tất cả bản ghi thông tin thanh toán (tự giải mã 3 khóa PayOS, tương thích dữ liệu cũ chưa mã hóa)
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

  // 3. Lấy theo MaND (MaND là UNIQUE)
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

  // 5. Thêm mới thông tin thanh toán (tự động mã hóa AES-256-CBC cho 3 khóa PayOS)
  create: async (
    {
      MaND,
      TenNganHang,
      STK,
      ChuTaiKhoan,
      PayosClientId = null,
      PayosApiKey = null,
      PayosChecksumKey = null,
    },
    conn = null
  ) => {
    const executor = conn || db;
    const [result] = await executor.execute(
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

  // 6. Cập nhật thông tin thanh toán theo MaTTTT
  // Tự động mã hóa các khóa PayOS được gửi lên, đồng thời tự mã hóa lại khóa cũ trong DB nếu trước đó còn bản rõ
  update: async (
    maTTTT,
    {
      TenNganHang,
      STK,
      ChuTaiKhoan,
      PayosClientId,
      PayosApiKey,
      PayosChecksumKey,
    },
    conn = null
  ) => {
    const executor = conn || db;
    const id = Number(maTTTT);

    const [currentRows] = await executor.execute(
      `SELECT PayosClientId, PayosApiKey, PayosChecksumKey
       FROM ThongTinThanhToan
       WHERE MaTTTT = ?
       LIMIT 1`,
      [id]
    );

    if (currentRows.length === 0) return false;
    const current = currentRows[0];

    const fields = ['TenNganHang = ?', 'STK = ?', 'ChuTaiKhoan = ?'];
    const params = [
      String(TenNganHang).trim(),
      String(STK).trim(),
      String(ChuTaiKhoan).trim().toUpperCase(),
    ];

    const payosInputs = { PayosClientId, PayosApiKey, PayosChecksumKey };
    for (const key of ['PayosClientId', 'PayosApiKey', 'PayosChecksumKey']) {
      if (payosInputs[key] !== undefined) {
        fields.push(`${key} = ?`);
        params.push(encryptPayosValue(payosInputs[key]));
      } else if (current[key] && !isAesEncrypted(String(current[key]))) {
        // Dữ liệu cũ trong DB còn lưu bản rõ -> tự động mã hóa AES-256-CBC lại khi lưu
        fields.push(`${key} = ?`);
        params.push(encryptPayosValue(current[key]));
      }
    }

    params.push(id);

    const [result] = await executor.execute(
      `UPDATE ThongTinThanhToan
       SET ${fields.join(', ')}
       WHERE MaTTTT = ?`,
      params
    );
    return result.affectedRows > 0;
  },

  // 7. Tạo mới hoặc cập nhật theo MaND
  upsertByMaND: async (maND, payload, conn = null) => {
    const executor = conn || db;
    const [existing] = await executor.execute(
      `SELECT MaTTTT FROM ThongTinThanhToan WHERE MaND = ? LIMIT 1`,
      [Number(maND)]
    );

    if (existing.length > 0) {
      return ThongTinThanhToanModel.update(existing[0].MaTTTT, payload, executor);
    }

    const insertId = await ThongTinThanhToanModel.create(
      { ...payload, MaND: Number(maND) },
      executor
    );
    return Boolean(insertId);
  },

  // 8. Xóa thông tin thanh toán theo MaND
  deleteByMaND: async (maND, conn = null) => {
    const executor = conn || db;
    const [result] = await executor.execute(
      `DELETE FROM ThongTinThanhToan WHERE MaND = ?`,
      [Number(maND)]
    );
    return result.affectedRows > 0;
  },
};

module.exports = ThongTinThanhToanModel;