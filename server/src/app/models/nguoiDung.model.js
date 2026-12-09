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

const VALID_ACCOUNT_STATUSES = ['HoatDong', 'BiKhoa', 'NgungHoatDong'];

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
  // 1. Tìm người dùng khi đăng nhập (không lọc DeletedAt để AuthService báo đúng lý do bị khóa/ngừng hoạt động)
  findByLoginIdentifier: async (identifier) => {
    const normalizedTenTK = normalizeLoginTenTK(identifier);
    if (!normalizedTenTK) return null;

    const sql = `
      SELECT 
        nd.MaND, nd.TenTK, nd.MatKhau, nd.Quyen,
        nd.TrangThai, nd.TokenVersion, nd.CreatedAt, nd.UpdatedAt, nd.DeletedAt,
        tt.MaTTCN, tt.HoTen, tt.GioiTinh, tt.NamSinh, tt.CCCD, 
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
      SELECT MaND, TenTK, MatKhau, Quyen, TrangThai, TokenVersion, DeletedAt
      FROM NguoiDung
      WHERE LOWER(TenTK) = ?
      LIMIT 1
    `;
    const [rows] = await db.execute(sql, [normalizedTenTK]);
    return rows[0] || null;
  },

  // 2. Truy vấn gọn phục vụ auth.middleware.js kiểm tra TokenVersion, TrangThai, DeletedAt
  findAuthStateById: async (maND) => {
    const sql = `
      SELECT MaND, TenTK, Quyen, TrangThai, TokenVersion, DeletedAt
      FROM NguoiDung
      WHERE MaND = ?
      LIMIT 1
    `;
    const [rows] = await db.execute(sql, [Number(maND)]);
    return rows[0] || null;
  },

  // 3. Lấy chi tiết người dùng theo MaND (tự động giải mã 5 cột nhạy cảm)
  findById: async (maND) => {
    const sql = `
      SELECT 
        nd.MaND, nd.TenTK, nd.MatKhau, nd.Quyen,
        nd.TrangThai, nd.TokenVersion, nd.CreatedAt, nd.UpdatedAt, nd.DeletedAt,
        tt.MaTTCN, tt.HoTen, tt.GioiTinh, tt.NamSinh, tt.CCCD, 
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

  // 4. Lấy danh sách Chủ trọ & Quản lý đang hoạt động (phục vụ quản lý Khu trọ)
  getDanhSachQuanLy: async () => {
    const sql = `
      SELECT 
        nd.MaND, nd.TenTK, nd.Quyen, nd.TrangThai,
        COALESCE(tt.HoTen, nd.TenTK) AS HoTen,
        tt.SDT, tt.Email
      FROM NguoiDung nd
      LEFT JOIN ThongTinCaNhan tt ON nd.MaND = tt.MaND
      WHERE nd.Quyen IN ('QuanLy', 'ChuTro')
        AND nd.DeletedAt IS NULL
        AND nd.TrangThai = 'HoatDong'
      ORDER BY nd.Quyen DESC, nd.MaND ASC
    `;
    const [rows] = await db.execute(sql);
    return decryptPiiList(rows);
  },

  // 5. Lấy danh sách Khách thuê kèm hồ sơ giải mã, phòng đang ở & trạng thái tạm trú (hỗ trợ tab Đang hoạt động / Lưu trữ)
  getAllKhachThueWithRoom: async ({ status = 'active' } = {}) => {
    let deletedFilter = 'AND nd.DeletedAt IS NULL';
    if (status === 'archived') {
      deletedFilter = 'AND nd.DeletedAt IS NOT NULL';
    } else if (status === 'all') {
      deletedFilter = '';
    }

    const sql = `
      SELECT 
        nd.MaND, nd.TenTK, nd.Quyen, nd.TrangThai, nd.TokenVersion,
        nd.CreatedAt, nd.UpdatedAt, nd.DeletedAt,
        tt.MaTTCN, tt.HoTen, tt.GioiTinh, tt.NamSinh, tt.CCCD,
        DATE_FORMAT(tt.NgayCap, '%Y-%m-%d') AS NgayCap,
        tt.NoiCap, tt.SDT, tt.Email, tt.DiaChi, tt.NgheNghiep,
        p.MaPhong, p.TenPhong,
        kt.MaKhu, kt.TenKhu, kt.MaND AS MaQuanLyKhu,
        activeStay.MaHDT, activeStay.TrangThaiHD,
        activeStay.MaCTHDT, activeStay.VaiTro, activeStay.NgayVao, activeStay.NgayDi,
        hstt.MaHSTT,
        COALESCE(hstt.TrangThai, 'ChuaDangKy') AS TamTru,
        hstt.TrangThai AS TrangThaiTamTru
      FROM NguoiDung nd
      LEFT JOIN ThongTinCaNhan tt ON nd.MaND = tt.MaND
      LEFT JOIN (
        SELECT
          ct.MaND,
          ct.MaCTHDT,
          ct.MaHDT,
          ct.VaiTro,
          DATE_FORMAT(ct.NgayVao, '%Y-%m-%d') AS NgayVao,
          DATE_FORMAT(ct.NgayDi, '%Y-%m-%d') AS NgayDi,
          hdt.MaPhong,
          hdt.TrangThai AS TrangThaiHD
        FROM ChiTietHopDongThue ct
        INNER JOIN HopDongThue hdt
          ON ct.MaHDT = hdt.MaHDT
          AND hdt.TrangThai = 'ConHieuLuc'
        WHERE ct.NgayDi IS NULL
      ) activeStay ON activeStay.MaND = nd.MaND
      LEFT JOIN HoSoTamTru hstt
        ON activeStay.MaCTHDT = hstt.MaCTHDT
        AND hstt.HoSoMoKey IS NOT NULL
      LEFT JOIN Phong p ON activeStay.MaPhong = p.MaPhong
      LEFT JOIN KhuTro kt ON p.MaKhu = kt.MaKhu
      WHERE nd.Quyen = 'KhachThue'
        ${deletedFilter}
      ORDER BY
        CASE WHEN nd.DeletedAt IS NULL THEN 0 ELSE 1 END ASC,
        nd.DeletedAt DESC,
        nd.MaND DESC
    `;
    const [rows] = await db.execute(sql);
    return decryptPiiList(rows);
  },

  // 6. Kiểm tra trùng Email, SDT, CCCD thông qua Blind Index (trả thêm DeletedAt để báo rõ nếu trùng tài khoản lưu trữ)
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
      SELECT nd.MaND, nd.TenTK, nd.DeletedAt, tt.Email, tt.SDT, tt.CCCD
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

  // 7. Tạo tài khoản mới (hỗ trợ truyền Quyen, mặc định 'KhachThue')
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
            `INSERT INTO NguoiDung (TenTK, MatKhau, Quyen, TrangThai, TokenVersion)
             VALUES (?, ?, ?, 'HoatDong', 1)`,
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

  // 8. Cập nhật thông tin Khách thuê (khóa TenTK; tự tăng TokenVersion nếu đổi Quyen hoặc khóa tài khoản)
  updateKhachThue: async (maND, data) => {
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      const ndUpdates = [];
      const ndParams = [];
      let shouldBumpToken = false;

      if (data.Quyen && ['KhachThue', 'QuanLy'].includes(data.Quyen)) {
        ndUpdates.push('Quyen = ?');
        ndParams.push(data.Quyen);
        shouldBumpToken = true;
      }

      if (data.TrangThai && VALID_ACCOUNT_STATUSES.includes(data.TrangThai)) {
        ndUpdates.push('TrangThai = ?');
        ndParams.push(data.TrangThai);
        if (data.TrangThai !== 'HoatDong') {
          shouldBumpToken = true;
        }
      }

      if (ndUpdates.length > 0) {
        if (shouldBumpToken) {
          ndUpdates.push('TokenVersion = TokenVersion + 1');
        }
        ndParams.push(Number(maND));
        await conn.execute(
          `UPDATE NguoiDung SET ${ndUpdates.join(', ')} WHERE MaND = ?`,
          ndParams
        );
      }

      const pii = buildEncryptedPiiParams(data);
      const [existingTT] = await conn.execute(
        `SELECT MaTTCN FROM ThongTinCaNhan WHERE MaND = ? LIMIT 1`,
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

  // 9. Kiểm tra khách thuê có đang có hợp đồng chờ hiệu lực / còn hiệu lực không
  hasActiveContract: async (maND) => {
    const sql = `
      SELECT 1
      FROM ChiTietHopDongThue ct
      INNER JOIN HopDongThue hdt ON ct.MaHDT = hdt.MaHDT
      WHERE ct.MaND = ?
        AND hdt.TrangThai IN ('ChoHieuLuc', 'ConHieuLuc')
        AND ct.NgayDi IS NULL
      LIMIT 1
    `;
    const [rows] = await db.execute(sql, [Number(maND)]);
    return rows.length > 0;
  },

  // 10. Kiểm tra khách thuê từng có lịch sử hợp đồng chưa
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

  // 11. Quét toàn bộ 8 bảng có khóa ngoại trỏ tới NguoiDung để phân loại Xóa mềm vs Xóa cứng
  hasAnyLinkedData: async (maND) => {
    const id = Number(maND);
    const sql = `
      SELECT
        EXISTS(SELECT 1 FROM ChiTietHopDongThue WHERE MaND = ?) AS hopDong,
        EXISTS(SELECT 1 FROM TheRaVao WHERE MaND = ?) AS theRaVao,
        EXISTS(SELECT 1 FROM KhuTro WHERE MaND = ?) AS khuTro,
        EXISTS(SELECT 1 FROM ThongBao WHERE NDGui = ?) AS thongBaoGui,
        EXISTS(SELECT 1 FROM NhanThongBao WHERE NDNhan = ?) AS thongBaoNhan,
        EXISTS(SELECT 1 FROM ThongTinThanhToan WHERE MaND = ?) AS thongTinThanhToan,
        EXISTS(SELECT 1 FROM GiaoDichDatCoc WHERE NguoiXuLy = ?) AS giaoDichDatCoc,
        EXISTS(SELECT 1 FROM ThanhToan WHERE NguoiXacNhan = ?) AS thanhToanXacNhan
    `;
    const [rows] = await db.execute(sql, [id, id, id, id, id, id, id, id]);
    const row = rows[0] || {};
    const details = {
      hopDong: Boolean(row.hopDong),
      theRaVao: Boolean(row.theRaVao),
      khuTro: Boolean(row.khuTro),
      thongBaoGui: Boolean(row.thongBaoGui),
      thongBaoNhan: Boolean(row.thongBaoNhan),
      thongTinThanhToan: Boolean(row.thongTinThanhToan),
      giaoDichDatCoc: Boolean(row.giaoDichDatCoc),
      thanhToanXacNhan: Boolean(row.thanhToanXacNhan),
    };
    const hasLinks = Object.values(details).some(Boolean);
    return { hasLinks, details };
  },

  // 12. Tăng TokenVersion (+1) để thu hồi mọi JWT cũ ngay lập tức
  incrementTokenVersion: async (maND, conn = null) => {
    const executor = conn || db;
    const [result] = await executor.execute(
      `UPDATE NguoiDung SET TokenVersion = TokenVersion + 1 WHERE MaND = ?`,
      [Number(maND)]
    );
    return result.affectedRows > 0;
  },

  // 13. Cập nhật trạng thái tài khoản (khóa / ngừng hoạt động tự động tăng TokenVersion)
  updateTrangThai: async (maND, trangThai) => {
    if (!VALID_ACCOUNT_STATUSES.includes(trangThai)) {
      throw new Error('Trạng thái tài khoản không hợp lệ.');
    }
    const sql =
      trangThai === 'HoatDong'
        ? `UPDATE NguoiDung SET TrangThai = ? WHERE MaND = ? AND DeletedAt IS NULL`
        : `UPDATE NguoiDung SET TrangThai = ?, TokenVersion = TokenVersion + 1 WHERE MaND = ?`;
    const [result] = await db.execute(sql, [trangThai, Number(maND)]);
    return result.affectedRows > 0;
  },

  // 14. Xóa mềm tài khoản khách thuê (chuyển vào Lưu trữ + thu hồi JWT ngay lập tức)
  softDeleteKhachThue: async (maND) => {
    const [res] = await db.execute(
      `UPDATE NguoiDung
       SET DeletedAt = NOW(),
           TrangThai = 'NgungHoatDong',
           TokenVersion = TokenVersion + 1
       WHERE MaND = ?
         AND Quyen = 'KhachThue'
         AND DeletedAt IS NULL`,
      [Number(maND)]
    );
    return res.affectedRows > 0;
  },

  // 15. Khôi phục tài khoản khách thuê từ Lưu trữ (tăng TokenVersion để tránh token cũ còn sống)
  restoreKhachThue: async (maND) => {
    const [res] = await db.execute(
      `UPDATE NguoiDung
       SET DeletedAt = NULL,
           TrangThai = 'HoatDong',
           TokenVersion = TokenVersion + 1
       WHERE MaND = ?
         AND Quyen = 'KhachThue'
         AND DeletedAt IS NOT NULL`,
      [Number(maND)]
    );
    return res.affectedRows > 0;
  },

  // 16. Xóa cứng tài khoản khách thuê (chỉ dùng cho tài khoản trắng chưa phát sinh dữ liệu liên kết)
  hardDeleteKhachThue: async (maND) => {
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

  // Bí danh tương thích với code cũ
  deleteKhachThue: async (maND) => {
    return NguoiDungModel.hardDeleteKhachThue(maND);
  },

  // 17. Đổi / đặt lại mật khẩu (mặc định tăng TokenVersion để đăng xuất mọi phiên cũ)
  updatePassword: async (maND, hashedPassword, { bumpTokenVersion = true } = {}) => {
    const sql = bumpTokenVersion
      ? `UPDATE NguoiDung SET MatKhau = ?, TokenVersion = TokenVersion + 1 WHERE MaND = ?`
      : `UPDATE NguoiDung SET MatKhau = ? WHERE MaND = ?`;
    const [result] = await db.execute(sql, [hashedPassword, Number(maND)]);
    return result.affectedRows > 0;
  },
};

module.exports = NguoiDungModel;