// server/src/app/models/nguoiDung.model.js
const db = require('../../database/db');
const {
  encryptAES,
  hashPII,
  normalizePiiValue,
  decryptPiiRow,
  decryptPiiList,
  generateRandomTenTK,
  normalizeLoginTenTK,
} = require('../../utils/crypto.util');

// Chuẩn hóa và mã hóa 5 cột nhạy cảm + tạo 3 cột Blind Index cho ThongTinCaNhan
const buildEncryptedPiiParams = (data) => {
  const cleanCCCD = normalizePiiValue(data.CCCD, 'cccd') || null;
  const cleanSDT = normalizePiiValue(data.SDT, 'sdt') || '';
  const cleanEmail = normalizePiiValue(data.Email, 'email') || null;
  const cleanNoiCap = data.NoiCap ? String(data.NoiCap).trim() : null;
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

const NguoiDungModel = {
  // 1. Tìm người dùng khi đăng nhập (Chỉ dùng TenTK đã chuẩn hóa, tự nối @thexomtro.com.vn nếu thiếu)
  findByLoginIdentifier: async (identifier) => {
    const normalizedTenTK = normalizeLoginTenTK(identifier);
    if (!normalizedTenTK) return null;

    const sql = `
      SELECT 
        nd.MaND, nd.TenTK, nd.MatKhau, nd.Quyen,
        tt.MaTT, tt.HoTen, tt.GioiTinh, tt.NamSinh, tt.CCCD, 
        DATE_FORMAT(tt.NgayCap, '%Y-%m-%d') AS NgayCap,
        tt.NoiCap, tt.SDT, tt.Email, tt.DiaChi, tt.NgheNghiep
      FROM NguoiDung nd
      LEFT JOIN ThongTinCaNhan tt ON nd.MaND = tt.MaND
      WHERE LOWER(nd.TenTK) = ?
      LIMIT 1
    `;
    const [rows] = await db.execute(sql, [normalizedTenTK]);
    return rows[0] ? decryptPiiRow(rows[0]) : null;
  },

  findByTenTK: async (tenTK) => {
    const normalizedTenTK = normalizeLoginTenTK(tenTK);
    if (!normalizedTenTK) return null;

    const sql = `
      SELECT MaND, TenTK, MatKhau, Quyen
      FROM NguoiDung
      WHERE LOWER(TenTK) = ?
      LIMIT 1
    `;
    const [rows] = await db.execute(sql, [normalizedTenTK]);
    return rows[0] || null;
  },

  // 2. Lấy chi tiết người dùng theo MaND (tự động giải mã 5 cột nhạy cảm)
  findById: async (maND) => {
    const sql = `
      SELECT 
        nd.MaND, nd.TenTK, nd.MatKhau, nd.Quyen,
        tt.MaTT, tt.HoTen, tt.GioiTinh, tt.NamSinh, tt.CCCD, 
        DATE_FORMAT(tt.NgayCap, '%Y-%m-%d') AS NgayCap,
        tt.NoiCap, tt.SDT, tt.Email, tt.DiaChi, tt.NgheNghiep
      FROM NguoiDung nd
      LEFT JOIN ThongTinCaNhan tt ON nd.MaND = tt.MaND
      WHERE nd.MaND = ?
      LIMIT 1
    `;
    const [rows] = await db.execute(sql, [Number(maND)]);
    return rows[0] ? decryptPiiRow(rows[0]) : null;
  },

  // 3. Lấy danh sách Chủ trọ & Quản lý (phục vụ quản lý Khu trọ)
  getDanhSachQuanLy: async () => {
    const sql = `
      SELECT 
        nd.MaND, nd.TenTK, nd.Quyen,
        COALESCE(tt.HoTen, nd.TenTK) AS HoTen,
        tt.SDT, tt.Email
      FROM NguoiDung nd
      LEFT JOIN ThongTinCaNhan tt ON nd.MaND = tt.MaND
      WHERE nd.Quyen IN ('QuanLy', 'ChuTro')
      ORDER BY nd.Quyen DESC, nd.MaND ASC
    `;
    const [rows] = await db.execute(sql);
    return decryptPiiList(rows);
  },

  // 4. Lấy danh sách tất cả Khách thuê kèm thông tin cá nhân đã giải mã & phòng đang ở
  getAllKhachThueWithRoom: async () => {
    const sql = `
      SELECT 
        nd.MaND, nd.TenTK, nd.Quyen,
        tt.MaTT, tt.HoTen, tt.GioiTinh, tt.NamSinh, tt.CCCD,
        DATE_FORMAT(tt.NgayCap, '%Y-%m-%d') AS NgayCap,
        tt.NoiCap, tt.SDT, tt.Email, tt.DiaChi, tt.NgheNghiep,
        p.MaPhong, p.TenPhong,
        kt.MaKhu, kt.TenKhu, kt.MaND AS MaQuanLyKhu,
        hdt.MaHDT, hdt.TrangThai AS TrangThaiHD,
        ct.VaiTro, ct.TamTru, ct.NgayVao, ct.NgayDi
      FROM NguoiDung nd
      LEFT JOIN ThongTinCaNhan tt ON nd.MaND = tt.MaND
      LEFT JOIN ChiTietHopDongThue ct ON nd.MaND = ct.MaND AND ct.NgayDi IS NULL
      LEFT JOIN HopDongThue hdt ON ct.MaHDT = hdt.MaHDT AND hdt.TrangThai = 'ConHieuLuc'
      LEFT JOIN Phong p ON hdt.MaPhong = p.MaPhong
      LEFT JOIN KhuTro kt ON p.MaKhu = kt.MaKhu
      WHERE nd.Quyen = 'KhachThue'
      ORDER BY nd.MaND DESC
    `;
    const [rows] = await db.execute(sql);
    return decryptPiiList(rows);
  },

  // 5. Kiểm tra trùng Email, SDT, CCCD thông qua Blind Index (HMAC-SHA256)
  checkDuplicateUser: async ({ Email, SDT, CCCD }, excludeMaND = null) => {
    const sdtHash = hashPII(SDT, 'sdt');
    const emailHash = hashPII(Email, 'email');
    const cccdHash = hashPII(CCCD, 'cccd');

    const conditions = [];
    const params = [];

    if (sdtHash) {
      conditions.push('tt.SDTHash = ?');
      params.push(sdtHash);
    }
    if (emailHash) {
      conditions.push('tt.EmailHash = ?');
      params.push(emailHash);
    }
    if (cccdHash) {
      conditions.push('tt.CCCDHash = ?');
      params.push(cccdHash);
    }

    if (conditions.length === 0) return null;

    let sql = `
      SELECT nd.MaND, nd.TenTK, tt.Email, tt.SDT, tt.CCCD
      FROM NguoiDung nd
      INNER JOIN ThongTinCaNhan tt ON nd.MaND = tt.MaND
      WHERE (${conditions.join(' OR ')})
    `;

    if (excludeMaND) {
      sql += ` AND nd.MaND != ?`;
      params.push(Number(excludeMaND));
    }
    sql += ` LIMIT 1`;

    const [rows] = await db.execute(sql, params);
    return rows[0] ? decryptPiiRow(rows[0]) : null;
  },

  // 6. Tạo tài khoản Khách thuê mới: tự sinh TenTK (Auto-Retry ngầm chống trùng) + mã hóa PII
  // 6. Tạo tài khoản mới (hỗ trợ truyền Quyen, mặc định 'KhachThue')
  createKhachThue: async (data) => {
    const conn = await db.getConnection();
    const MAX_RETRIES = 10;
    const roleToSave = data.Quyen === 'QuanLy' ? 'QuanLy' : 'KhachThue';

    try {
      await conn.beginTransaction();

      let newMaND = null;
      let generatedTenTK = null;

      for (let attempt = 1; attempt <= MAX_RETRIES; attempt += 1) {
        const digitLength = attempt <= 6 ? 4 : 5;
        const candidateTenTK = generateRandomTenTK(undefined, digitLength);

        try {
          const [ndResult] = await conn.execute(
            `INSERT INTO NguoiDung (TenTK, MatKhau, Quyen) VALUES (?, ?, ?)`,
            [candidateTenTK, data.MatKhau, roleToSave]
          );
          newMaND = ndResult.insertId;
          generatedTenTK = candidateTenTK;
          break;
        } catch (err) {
          const isDupTenTK =
            err.code === 'ER_DUP_ENTRY' &&
            String(err.message || '').toLowerCase().includes('tentk');
          if (isDupTenTK && attempt < MAX_RETRIES) {
            continue;
          }
          throw err;
        }
      }

      if (!newMaND || !generatedTenTK) {
        throw new Error('Không thể khởi tạo tên tài khoản duy nhất.');
      }

      const pii = buildEncryptedPiiParams({
        ...data,
        NoiCap: data.NoiCap || 'Cục Cảnh sát QLHC về TTXH',
      });

      await conn.execute(
        `INSERT INTO ThongTinCaNhan 
          (MaND, HoTen, GioiTinh, NamSinh, CCCD, CCCDHash, NgayCap, NoiCap, SDT, SDTHash, Email, EmailHash, DiaChi, NgheNghiep)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          newMaND,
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
        ]
      );

      await conn.commit();
      return { MaND: newMaND, TenTK: generatedTenTK, Quyen: roleToSave };
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  },

  // 7. Cập nhật thông tin Khách thuê (vẫn khóa TenTK, chỉ cập nhật Quyen nếu được truyền vào)
  updateKhachThue: async (maND, data) => {
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      // Chỉ cập nhật cột Quyen khi Controller xác nhận là Chủ trọ và truyền Quyen hợp lệ
      if (data.Quyen && ['KhachThue', 'QuanLy'].includes(data.Quyen)) {
        await conn.execute(
          `UPDATE NguoiDung SET Quyen = ? WHERE MaND = ?`,
          [data.Quyen, Number(maND)]
        );
      }

      const pii = buildEncryptedPiiParams(data);
      const [existingTT] = await conn.execute(
        `SELECT MaTT FROM ThongTinCaNhan WHERE MaND = ? LIMIT 1`,
        [Number(maND)]
      );

      if (existingTT.length > 0) {
        await conn.execute(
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
      } else {
        await conn.execute(
          `INSERT INTO ThongTinCaNhan
            (MaND, HoTen, GioiTinh, NamSinh, CCCD, CCCDHash, NgayCap, NoiCap, SDT, SDTHash, Email, EmailHash, DiaChi, NgheNghiep)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            Number(maND),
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
          ]
        );
      }

      await conn.commit();
      return true;
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  },

  // 8. Kiểm tra khách thuê có đang có hợp đồng hiệu lực không (ĐÃ SỬA LỖI MaCTHDT)
  hasActiveContract: async (maND) => {
    const sql = `
      SELECT 1
      FROM ChiTietHopDongThue ct
      INNER JOIN HopDongThue hdt ON ct.MaHDT = hdt.MaHDT
      WHERE ct.MaND = ? AND hdt.TrangThai = 'ConHieuLuc' AND ct.NgayDi IS NULL
      LIMIT 1
    `;
    const [rows] = await db.execute(sql, [Number(maND)]);
    return rows.length > 0;
  },

  // 9. Kiểm tra khách thuê từng có lịch sử hợp đồng chưa (ĐÃ SỬA LỖI MaCTHDT)
  hasContractHistory: async (maND) => {
    const sql = `
      SELECT 1
      FROM ChiTietHopDongThue
      WHERE MaND = ?
      LIMIT 1
    `;
    const [rows] = await db.execute(sql, [Number(maND)]);
    return rows.length > 0;
  },

  // 10. Xóa tài khoản khách thuê
  deleteKhachThue: async (maND) => {
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();
      await conn.execute(`DELETE FROM ThongTinCaNhan WHERE MaND = ?`, [Number(maND)]);
      const [res] = await conn.execute(
        `DELETE FROM NguoiDung WHERE MaND = ? AND Quyen = 'KhachThue'`,
        [Number(maND)]
      );
      await conn.commit();
      return res.affectedRows > 0;
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  },

  // 11. Đổi mật khẩu
  updatePassword: async (maND, hashedPassword) => {
    const sql = `UPDATE NguoiDung SET MatKhau = ? WHERE MaND = ?`;
    const [result] = await db.execute(sql, [hashedPassword, Number(maND)]);
    return result.affectedRows > 0;
  },
};

module.exports = NguoiDungModel;