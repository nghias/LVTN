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
const VALID_GENDERS = ['Nam', 'Nữ', 'Khác'];

const normalizeDateValue = (value) => {
  if (value === undefined || value === null) return null;
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const y = value.getFullYear();
    const m = String(value.getMonth() + 1).padStart(2, '0');
    const d = String(value.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  const str = String(value).trim();
  if (!str) return null;
  const match = str.match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : null;
};

// Chuẩn hóa và mã hóa 5 cột nhạy cảm + tạo 3 cột Blind Index cho ThongTinCaNhan
const buildEncryptedPiiParams = (data = {}) => {
  const cleanCCCD = normalizePiiValue(data.CCCD, 'cccd') || null;
  const cleanSDT = normalizePiiValue(data.SDT, 'sdt') || '';
  const cleanEmail = normalizePiiValue(data.Email, 'email') || null;
  const cleanNoiCap = data.NoiCap ? String(data.NoiCap).trim() : null;
  const cleanDiaChi = data.DiaChi ? String(data.DiaChi).trim() : null;
  const normalizedGender = VALID_GENDERS.includes(data.GioiTinh) ? data.GioiTinh : 'Nam';

  return {
    HoTen: data.HoTen ? String(data.HoTen).trim() : '',
    GioiTinh: normalizedGender,
    NamSinh: normalizeDateValue(data.NamSinh),
    CCCD: cleanCCCD ? encryptAES(cleanCCCD) : null,
    CCCDHash: hashPII(cleanCCCD, 'cccd'),
    NgayCap: normalizeDateValue(data.NgayCap),
    NoiCap: cleanNoiCap ? encryptAES(cleanNoiCap) : null,
    SDT: cleanSDT ? encryptAES(cleanSDT) : '',
    SDTHash: hashPII(cleanSDT, 'sdt'),
    Email: cleanEmail ? encryptAES(cleanEmail) : null,
    EmailHash: hashPII(cleanEmail, 'email'),
    DiaChi: cleanDiaChi ? encryptAES(cleanDiaChi) : null,
    NgheNghiep: data.NgheNghiep ? String(data.NgheNghiep).trim() : null,
  };
};

// Chỉ đếm các dữ liệu QUAN TRỌNG cần bảo toàn đối soát (Hợp đồng, Cơ sở, Tài chính, Thẻ RFID đang dùng / có lịch sử quẹt)
// Thông báo và dữ liệu phụ sẽ được dọn tự động trong safeDeleteUser
const countLinkedReferencesWithExecutor = async (maND, executor = db) => {
  const id = Number(maND);
  const sql = `
    SELECT
      (SELECT COUNT(*) FROM KhuTro WHERE MaND = ?) AS khuTro,
      (SELECT COUNT(*) FROM ChiTietHopDongThue WHERE MaND = ?) AS hopDongThue,
      (
        SELECT COUNT(*)
        FROM TheRaVao t
        WHERE t.MaND = ?
          AND (
            t.TrangThai = 'HoatDong'
            OR EXISTS (SELECT 1 FROM LichSuThe ls WHERE ls.MaThe = t.MaThe)
          )
      ) AS theRaVao,
      (SELECT COUNT(*) FROM GiaoDichDatCoc WHERE NguoiXuLy = ?) AS giaoDichDatCoc,
      (SELECT COUNT(*) FROM ThanhToan WHERE NguoiXacNhan = ?) AS thanhToanXacNhan
  `;
  const [rows] = await executor.execute(sql, [id, id, id, id, id]);
  const row = rows[0] || {};

  const counts = {
    khuTro: Number(row.khuTro || 0),
    hopDongThue: Number(row.hopDongThue || 0),
    theRaVao: Number(row.theRaVao || 0),
    giaoDichDatCoc: Number(row.giaoDichDatCoc || 0),
    thanhToanXacNhan: Number(row.thanhToanXacNhan || 0),
  };

  const labelMap = [
    ['hopDongThue', 'hợp đồng thuê phòng'],
    ['khuTro', 'cơ sở/khu trọ đang phụ trách'],
    ['theRaVao', 'thẻ ra vào RFID đang hoạt động hoặc đã có lịch sử quẹt thẻ'],
    ['giaoDichDatCoc', 'giao dịch đặt cọc đã xử lý'],
    ['thanhToanXacNhan', 'giao dịch thanh toán đã xác nhận'],
  ];

  const linkedItems = labelMap
    .filter(([key]) => counts[key] > 0)
    .map(([key, label]) => `${counts[key]} ${label}`);

  return {
    hasLinks: linkedItems.length > 0,
    counts,
    linkedItems,
  };
};

const NguoiDungModel = {
  VALID_ACCOUNT_STATUSES,

  // 1. Tìm người dùng khi đăng nhập (trả kèm TrangThai & TokenVersion để AuthService kiểm tra)
  findByLoginIdentifier: async (identifier) => {
    const normalizedTenTK = normalizeLoginTenTK(identifier);
    if (!normalizedTenTK) return null;

    const sql = `
      SELECT 
        nd.MaND, nd.TenTK, nd.MatKhau, nd.Quyen,
        nd.TrangThai, nd.TokenVersion,
        tt.MaTTCN, tt.HoTen, tt.GioiTinh,
        DATE_FORMAT(tt.NamSinh, '%Y-%m-%d') AS NamSinh,
        tt.CCCD, 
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
      SELECT MaND, TenTK, MatKhau, Quyen, TrangThai, TokenVersion
      FROM NguoiDung
      WHERE LOWER(TenTK) = ?
      LIMIT 1
    `;
    const [rows] = await db.execute(sql, [normalizedTenTK]);
    return rows[0] || null;
  },

  // 2. Truy vấn gọn phục vụ auth.middleware.js kiểm tra TrangThai & TokenVersion
  findAuthStateById: async (maND) => {
    const sql = `
      SELECT MaND, TenTK, Quyen, TrangThai, TokenVersion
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
        nd.TrangThai, nd.TokenVersion,
        tt.MaTTCN, tt.HoTen, tt.GioiTinh,
        DATE_FORMAT(tt.NamSinh, '%Y-%m-%d') AS NamSinh,
        tt.CCCD, 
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

  // 4. Lấy danh sách Chủ trọ & Quản lý đang hoạt động (phục vụ gán người quản lý Khu trọ)
  getDanhSachQuanLy: async () => {
    const sql = `
      SELECT 
        nd.MaND, nd.TenTK, nd.Quyen, nd.TrangThai,
        COALESCE(tt.HoTen, nd.TenTK) AS HoTen,
        tt.SDT, tt.Email
      FROM NguoiDung nd
      LEFT JOIN ThongTinCaNhan tt ON nd.MaND = tt.MaND
      WHERE nd.Quyen IN ('QuanLy', 'ChuTro')
        AND nd.TrangThai = 'HoatDong'
      ORDER BY nd.Quyen DESC, nd.MaND ASC
    `;
    const [rows] = await db.execute(sql);
    return decryptPiiList(rows);
  },

  // 5. Lấy danh sách Nhân sự Quản lý kèm cơ sở đang phụ trách (phục vụ trang Quản lý Nhân sự)
  getAllNhanSu: async ({ trangThai = 'all' } = {}) => {
    const params = [];
    let statusFilter = '';

    if (trangThai && trangThai !== 'all' && VALID_ACCOUNT_STATUSES.includes(trangThai)) {
      statusFilter = 'AND nd.TrangThai = ?';
      params.push(trangThai);
    }

    const sql = `
      SELECT
        nd.MaND, nd.TenTK, nd.Quyen, nd.TrangThai, nd.TokenVersion,
        tt.MaTTCN, tt.HoTen, tt.GioiTinh,
        DATE_FORMAT(tt.NamSinh, '%Y-%m-%d') AS NamSinh,
        tt.CCCD,
        DATE_FORMAT(tt.NgayCap, '%Y-%m-%d') AS NgayCap,
        tt.NoiCap, tt.SDT, tt.Email, tt.DiaChi, tt.NgheNghiep,
        COALESCE(kt.SoKhuPhuTrach, 0) AS SoKhuPhuTrach,
        kt.DanhSachKhu
      FROM NguoiDung nd
      LEFT JOIN ThongTinCaNhan tt ON nd.MaND = tt.MaND
      LEFT JOIN (
        SELECT
          MaND,
          COUNT(*) AS SoKhuPhuTrach,
          GROUP_CONCAT(TenKhu ORDER BY MaKhu ASC SEPARATOR ', ') AS DanhSachKhu
        FROM KhuTro
        GROUP BY MaND
      ) kt ON kt.MaND = nd.MaND
      WHERE nd.Quyen = 'QuanLy'
        ${statusFilter}
      ORDER BY nd.MaND DESC
    `;
    const [rows] = await db.execute(sql, params);
    return decryptPiiList(rows);
  },

  // 6. Lấy danh sách Khách thuê kèm hồ sơ giải mã, phòng đang ở & trạng thái tạm trú mới nhất
  getAllKhachThueWithRoom: async ({ trangThai = 'all' } = {}) => {
    const params = [];
    let statusFilter = '';

    if (trangThai && trangThai !== 'all' && VALID_ACCOUNT_STATUSES.includes(trangThai)) {
      statusFilter = 'AND nd.TrangThai = ?';
      params.push(trangThai);
    }

    const sql = `
      SELECT 
        nd.MaND, nd.TenTK, nd.Quyen, nd.TrangThai, nd.TokenVersion,
        tt.MaTTCN, tt.HoTen, tt.GioiTinh,
        DATE_FORMAT(tt.NamSinh, '%Y-%m-%d') AS NamSinh,
        tt.CCCD,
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
      LEFT JOIN (
        SELECT h1.MaCTHDT, h1.MaHSTT, h1.TrangThai
        FROM HoSoTamTru h1
        INNER JOIN (
          SELECT MaCTHDT, MAX(MaHSTT) AS MaxMaHSTT
          FROM HoSoTamTru
          GROUP BY MaCTHDT
        ) latest ON h1.MaHSTT = latest.MaxMaHSTT
      ) hstt ON activeStay.MaCTHDT = hstt.MaCTHDT
      LEFT JOIN Phong p ON activeStay.MaPhong = p.MaPhong
      LEFT JOIN KhuTro kt ON p.MaKhu = kt.MaKhu
      WHERE nd.Quyen = 'KhachThue'
        ${statusFilter}
      ORDER BY
        CASE nd.TrangThai
          WHEN 'HoatDong' THEN 0
          WHEN 'BiKhoa' THEN 1
          ELSE 2
        END ASC,
        nd.MaND DESC
    `;
    const [rows] = await db.execute(sql, params);
    return decryptPiiList(rows);
  },

  // 7. Kiểm tra trùng Email, SDT, CCCD thông qua Blind Index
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
      SELECT nd.MaND, nd.TenTK, nd.TrangThai, tt.Email, tt.SDT, tt.CCCD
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

  // 8. Tạo tài khoản mới (hỗ trợ 'KhachThue' và 'QuanLy', tự sinh TenTK duy nhất)
  createKhachThue: async (data) => {
    const conn = await db.getConnection();
    const MAX_RETRIES = 10;
    const roleToSave = data.Quyen === 'QuanLy' ? 'QuanLy' : 'KhachThue';
    const statusToSave =
      data.TrangThai && VALID_ACCOUNT_STATUSES.includes(data.TrangThai)
        ? data.TrangThai
        : 'HoatDong';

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
             VALUES (?, ?, ?, ?, 1)`,
            [candidateTenTK, data.MatKhau, roleToSave, statusToSave]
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
      return {
        MaND: newMaND,
        TenTK: generatedTenTK,
        Quyen: roleToSave,
        TrangThai: statusToSave,
      };
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  },

  // 9. Cập nhật thông tin Khách thuê / Nhân sự (khóa bất biến TenTK; tự tăng TokenVersion nếu đổi Quyen hoặc khóa/ngừng hoạt động)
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

  // 10. Kiểm tra khách thuê có đang có hợp đồng chờ hiệu lực / còn hiệu lực không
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

  // 11. Kiểm tra khách thuê từng có lịch sử hợp đồng chưa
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

  // 12. Đếm dữ liệu QUAN TRỌNG đang liên kết tới tài khoản (phục vụ kiểm tra trước khi xóa)
  countLinkedReferences: async (maND, conn = null) => {
    return countLinkedReferencesWithExecutor(maND, conn || db);
  },

  // 13. Tăng TokenVersion (+1) để thu hồi mọi JWT cũ ngay lập tức
  incrementTokenVersion: async (maND, conn = null) => {
    const executor = conn || db;
    const [result] = await executor.execute(
      `UPDATE NguoiDung SET TokenVersion = TokenVersion + 1 WHERE MaND = ?`,
      [Number(maND)]
    );
    return result.affectedRows > 0;
  },

  // 14. Cập nhật trạng thái tài khoản (chuyển sang BiKhoa / NgungHoatDong tự động tăng TokenVersion)
  updateTrangThai: async (maND, trangThai) => {
    if (!VALID_ACCOUNT_STATUSES.includes(trangThai)) {
      throw new Error('Trạng thái tài khoản không hợp lệ.');
    }
    const sql =
      trangThai === 'HoatDong'
        ? `UPDATE NguoiDung SET TrangThai = ? WHERE MaND = ?`
        : `UPDATE NguoiDung SET TrangThai = ?, TokenVersion = TokenVersion + 1 WHERE MaND = ?`;
    const [result] = await db.execute(sql, [trangThai, Number(maND)]);
    return result.affectedRows > 0;
  },

  // 15. XÓA AN TOÀN CÓ PHÂN LOẠI RÀNG BUỘC (Safe Referential-Check Delete)
  // - Dính dữ liệu QUAN TRỌNG (Hợp đồng, Cơ sở quản lý, Thanh toán/Cọc đối soát, Thẻ RFID đang dùng hoặc có lịch sử quẹt)
  //   -> rollback & trả conflict (409) gợi ý chuyển sang NgungHoatDong
  // - Không dính dữ liệu quan trọng -> tự động dọn sạch dữ liệu phụ (Thông báo gửi/nhận, thông báo mồ côi, thẻ RFID chưa dùng,
  //   ThongTinThanhToan, ThongTinCaNhan) rồi xóa NguoiDung trong cùng Transaction
  safeDeleteUser: async (maND, { allowedRoles = ['KhachThue', 'QuanLy'] } = {}) => {
    const id = Number(maND);
    const conn = await db.getConnection();

    try {
      await conn.beginTransaction();

      // Khóa bản ghi người dùng để chống race condition trong quá trình kiểm tra & xóa
      const [userRows] = await conn.execute(
        `SELECT MaND, TenTK, Quyen, TrangThai
         FROM NguoiDung
         WHERE MaND = ?
         FOR UPDATE`,
        [id]
      );

      if (userRows.length === 0) {
        await conn.rollback();
        return {
          deleted: false,
          notFound: true,
          message: 'Không tìm thấy tài khoản cần xóa.',
        };
      }

      const targetUser = userRows[0];

      if (Array.isArray(allowedRoles) && !allowedRoles.includes(targetUser.Quyen)) {
        await conn.rollback();
        return {
          deleted: false,
          forbiddenRole: true,
          user: targetUser,
          message: 'Không được phép xóa loại tài khoản này.',
        };
      }

      const { hasLinks, counts, linkedItems } =
        await countLinkedReferencesWithExecutor(id, conn);

      if (hasLinks) {
        await conn.rollback();
        return {
          deleted: false,
          conflict: true,
          user: targetUser,
          counts,
          linkedItems,
          message: `Không thể xóa vĩnh viễn tài khoản vì đã phát sinh dữ liệu quan trọng (${linkedItems.join(', ')}). Vui lòng chuyển trạng thái tài khoản sang Ngừng hoạt động thay vì xóa.`,
        };
      }

      // Tự động dọn sạch các bảng phụ không quan trọng (Thông báo gửi/nhận, thông báo mồ côi, thẻ nháp chưa dùng)
      const [[sentTbRows], [receivedTbRows]] = await Promise.all([
        conn.execute(`SELECT MaTB FROM ThongBao WHERE NDGui = ?`, [id]),
        conn.execute(
          `SELECT DISTINCT MaTB FROM NhanThongBao WHERE NDNhan = ?`,
          [id]
        ),
      ]);

      const sentTbIds = sentTbRows
        .map((r) => Number(r.MaTB))
        .filter((n) => Number.isInteger(n) && n > 0);
      const receivedTbIds = receivedTbRows
        .map((r) => Number(r.MaTB))
        .filter((n) => Number.isInteger(n) && n > 0);

      // 1) Xóa lượt nhận thông báo của tài khoản này
      const [delNhanRes] = await conn.execute(
        `DELETE FROM NhanThongBao WHERE NDNhan = ?`,
        [id]
      );

      // 2) Xóa thông báo do tài khoản này gửi (gỡ MaTBGoc và NhanThongBao trước để không lỗi FK)
      if (sentTbIds.length > 0) {
        const sentPlaceholders = sentTbIds.map(() => '?').join(',');
        await conn.execute(
          `UPDATE ThongBao SET MaTBGoc = NULL WHERE MaTBGoc IN (${sentPlaceholders})`,
          sentTbIds
        );
        await conn.execute(
          `DELETE FROM NhanThongBao WHERE MaTB IN (${sentPlaceholders})`,
          sentTbIds
        );
        await conn.execute(
          `DELETE FROM ThongBao WHERE MaTB IN (${sentPlaceholders})`,
          sentTbIds
        );
      }

      // 3) Dọn các thông báo bị mồ côi (0 người nhận còn lại sau khi xóa NhanThongBao của tài khoản này)
      const sentSet = new Set(sentTbIds);
      const candidateOrphanIds = receivedTbIds.filter(
        (tbId) => !sentSet.has(tbId)
      );
      let orphanDeletedCount = 0;

      if (candidateOrphanIds.length > 0) {
        const candPlaceholders = candidateOrphanIds.map(() => '?').join(',');
        const [orphanRows] = await conn.execute(
          `SELECT tb.MaTB
           FROM ThongBao tb
           LEFT JOIN NhanThongBao ntb ON tb.MaTB = ntb.MaTB
           WHERE tb.MaTB IN (${candPlaceholders})
           GROUP BY tb.MaTB
           HAVING COUNT(ntb.NDNhan) = 0`,
          candidateOrphanIds
        );

        const orphanIds = orphanRows
          .map((r) => Number(r.MaTB))
          .filter((n) => Number.isInteger(n) && n > 0);

        if (orphanIds.length > 0) {
          const orphanPlaceholders = orphanIds.map(() => '?').join(',');
          await conn.execute(
            `UPDATE ThongBao SET MaTBGoc = NULL WHERE MaTBGoc IN (${orphanPlaceholders})`,
            orphanIds
          );
          const [delOrphanRes] = await conn.execute(
            `DELETE FROM ThongBao WHERE MaTB IN (${orphanPlaceholders})`,
            orphanIds
          );
          orphanDeletedCount = delOrphanRes.affectedRows || 0;
        }
      }

      // 4) Xóa thẻ RFID chưa từng quẹt & đã khóa/ngừng hoạt động (nếu có)
      const [delTheRes] = await conn.execute(
        `DELETE FROM TheRaVao WHERE MaND = ?`,
        [id]
      );

      // 5) Xóa các bảng phụ thuộc 1-1 rồi xóa NguoiDung
      await conn.execute(`DELETE FROM ThongTinThanhToan WHERE MaND = ?`, [id]);
      await conn.execute(`DELETE FROM ThongTinCaNhan WHERE MaND = ?`, [id]);
      const [deleteRes] = await conn.execute(
        `DELETE FROM NguoiDung WHERE MaND = ?`,
        [id]
      );

      await conn.commit();

      return {
        deleted: deleteRes.affectedRows > 0,
        user: targetUser,
        cleaned: {
          nhanThongBao: delNhanRes.affectedRows || 0,
          thongBaoGui: sentTbIds.length,
          thongBaoMoCoi: orphanDeletedCount,
          theRaVaoKhongDung: delTheRes.affectedRows || 0,
        },
      };
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  },

  // 16. Đổi / đặt lại mật khẩu (mặc định tăng TokenVersion để đăng xuất mọi phiên cũ)
  updatePassword: async (maND, hashedPassword, { bumpTokenVersion = true } = {}) => {
    const sql = bumpTokenVersion
      ? `UPDATE NguoiDung SET MatKhau = ?, TokenVersion = TokenVersion + 1 WHERE MaND = ?`
      : `UPDATE NguoiDung SET MatKhau = ? WHERE MaND = ?`;
    const [result] = await db.execute(sql, [hashedPassword, Number(maND)]);
    return result.affectedRows > 0;
  },
};

module.exports = NguoiDungModel;