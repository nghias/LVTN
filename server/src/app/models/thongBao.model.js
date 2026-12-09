// server/src/app/models/thongBao.model.js
const db = require("../../database/db");

// Subquery lấy HoTen từ bảng ThongTinCaNhan (đảm bảo mỗi MaND tối đa 1 dòng)
const JOIN_THONG_TIN_CA_NHAN = `
  LEFT JOIN (
    SELECT MaND, MAX(HoTen) AS HoTen
    FROM ThongTinCaNhan
    GROUP BY MaND
  ) tt ON nd.MaND = tt.MaND
`;

const toPositiveIntList = (arr = []) => [
  ...new Set(
    (Array.isArray(arr) ? arr : [])
      .map((v) => Number(v))
      .filter((v) => Number.isInteger(v) && v > 0),
  ),
];

const ThongBaoModel = {
  getAll: async () => {
    const [rows] = await db.execute(
      `SELECT MaTB, MaTBGoc, NDGui, MaLTB, TieuDe, NoiDung,
              DATE_FORMAT(NgayGui, '%Y-%m-%d %H:%i:%s') AS NgayGui
       FROM ThongBao
       ORDER BY NgayGui DESC, MaTB DESC`,
    );
    return rows;
  },

  // 1. Lấy danh sách loại thông báo (mặc định chỉ lấy loại đang HoatDong cho form gửi mới)
  async getLoaiThongBao({ includeInactive = false } = {}) {
    const sql = includeInactive
      ? `SELECT MaLTB, TenLTB, MoTa, TrangThai FROM LoaiThongBao ORDER BY MaLTB ASC`
      : `SELECT MaLTB, TenLTB, MoTa, TrangThai
         FROM LoaiThongBao
         WHERE TrangThai = 'HoatDong'
         ORDER BY MaLTB ASC`;
    const [rows] = await db.execute(sql);
    return rows;
  },

  // 2. Lấy tất cả KhuTro (Chủ trọ tổng)
  async getAllKhuTro() {
    const [rows] = await db.execute(`
      SELECT kt.MaKhu, kt.MaND AS MaQuanLy, kt.TenKhu, kt.DiaChi,
             COALESCE(tt.HoTen, nd.TenTK) AS TenQuanLy
      FROM KhuTro kt
      INNER JOIN NguoiDung nd ON kt.MaND = nd.MaND
      ${JOIN_THONG_TIN_CA_NHAN}
      ORDER BY kt.MaKhu ASC
    `);
    return rows;
  },

  // 3. Lấy KhuTro do một người dùng cụ thể quản lý
  async getKhuTroByManager(maND) {
    const [rows] = await db.execute(
      `SELECT kt.MaKhu, kt.MaND AS MaQuanLy, kt.TenKhu, kt.DiaChi,
              COALESCE(tt.HoTen, nd.TenTK) AS TenQuanLy
       FROM KhuTro kt
       INNER JOIN NguoiDung nd ON kt.MaND = nd.MaND
       ${JOIN_THONG_TIN_CA_NHAN}
       WHERE kt.MaND = ?
       ORDER BY kt.MaKhu ASC`,
      [Number(maND)],
    );
    return rows;
  },

  // 4. Lấy danh sách Phòng theo danh sách MaKhu
  async getPhongByKhuIds(khuIds) {
    const ids = toPositiveIntList(khuIds);
    if (ids.length === 0) return [];
    const ph = ids.map(() => "?").join(",");
    const [rows] = await db.execute(
      `SELECT MaPhong, MaKhu, TenPhong, TrangThai
       FROM Phong
       WHERE MaKhu IN (${ph})
       ORDER BY MaKhu ASC, TenPhong ASC`,
      ids,
    );
    return rows;
  },

  // 5. Lấy toàn bộ MaND người nhận trong hệ thống
  async getAllSystemRecipientIds(excludeMaND) {
    const [rows] = await db.execute(
      `SELECT DISTINCT MaND FROM (
         SELECT kt.MaND FROM KhuTro kt
         UNION
         SELECT cthdt.MaND
         FROM ChiTietHopDongThue cthdt
         INNER JOIN HopDongThue hdt ON cthdt.MaHDT = hdt.MaHDT
         WHERE hdt.TrangThai = 'ConHieuLuc'
           AND (cthdt.NgayDi IS NULL OR cthdt.NgayDi >= CURDATE())
         UNION
         SELECT nd.MaND
         FROM NguoiDung nd
         WHERE nd.Quyen IN ('KhachThue', 'QuanLy')
           AND nd.TrangThai = 'HoatDong'
       ) AS SystemUsers
       WHERE MaND != ?`,
      [Number(excludeMaND)],
    );
    return rows.map((r) => Number(r.MaND));
  },

  // 6. Lấy danh sách MaND của Quản lý Khu trọ
  async getAllManagerIds(excludeMaND) {
    const [rows] = await db.execute(
      `SELECT DISTINCT MaND FROM KhuTro WHERE MaND != ?`,
      [Number(excludeMaND)],
    );
    return rows.map((r) => Number(r.MaND));
  },

  // 7. Lấy danh sách MaND của khách thuê thuộc 1 hoặc nhiều Khu trọ
  async getTenantIdsByKhu(khuIds, excludeMaND) {
    const ids = toPositiveIntList(khuIds);
    if (ids.length === 0) return [];
    const ph = ids.map(() => "?").join(",");
    const [rows] = await db.execute(
      `SELECT DISTINCT cthdt.MaND
       FROM ChiTietHopDongThue cthdt
       INNER JOIN HopDongThue hdt ON cthdt.MaHDT = hdt.MaHDT
       INNER JOIN Phong p ON hdt.MaPhong = p.MaPhong
       WHERE p.MaKhu IN (${ph})
         AND hdt.TrangThai = 'ConHieuLuc'
         AND (cthdt.NgayDi IS NULL OR cthdt.NgayDi >= CURDATE())
         AND cthdt.MaND != ?`,
      [...ids, Number(excludeMaND)],
    );
    return rows.map((r) => Number(r.MaND));
  },

  // 8. Lấy danh sách MaND của khách thuê thuộc 1 Phòng cụ thể
  async getTenantIdsByPhong(maPhong, allowedKhuIds, excludeMaND) {
    const khuIds = toPositiveIntList(allowedKhuIds);
    if (khuIds.length === 0) return [];
    const ph = khuIds.map(() => "?").join(",");
    const [rows] = await db.execute(
      `SELECT DISTINCT cthdt.MaND
       FROM ChiTietHopDongThue cthdt
       INNER JOIN HopDongThue hdt ON cthdt.MaHDT = hdt.MaHDT
       INNER JOIN Phong p ON hdt.MaPhong = p.MaPhong
       WHERE p.MaPhong = ?
         AND p.MaKhu IN (${ph})
         AND hdt.TrangThai = 'ConHieuLuc'
         AND (cthdt.NgayDi IS NULL OR cthdt.NgayDi >= CURDATE())
         AND cthdt.MaND != ?`,
      [Number(maPhong), ...khuIds, Number(excludeMaND)],
    );
    return rows.map((r) => Number(r.MaND));
  },

  // 8b. Lấy danh sách người nhận kèm thông tin Phòng/Khu
  async getSelectableRecipients({
    isSupremeLandlord,
    allowedKhuIds,
    excludeMaND,
  }) {
    const khuIds = toPositiveIntList(allowedKhuIds);
    if (!isSupremeLandlord && khuIds.length === 0) {
      return [];
    }

    const baseSelect = `
      SELECT
        nd.MaND,
        COALESCE(tt.HoTen, nd.TenTK) AS HoTen,
        nd.TenTK,
        nd.Quyen,
        COALESCE(tenant_info.MaKhu, mgr_info.MaKhu) AS MaKhu,
        COALESCE(tenant_info.TenKhu, mgr_info.TenKhu) AS TenKhu,
        tenant_info.MaPhong,
        tenant_info.TenPhong
      FROM NguoiDung nd
      ${JOIN_THONG_TIN_CA_NHAN}
      LEFT JOIN (
        SELECT cthdt.MaND,
               MAX(p.MaPhong) AS MaPhong,
               MAX(p.TenPhong) AS TenPhong,
               MAX(kt.MaKhu) AS MaKhu,
               MAX(kt.TenKhu) AS TenKhu
        FROM ChiTietHopDongThue cthdt
        INNER JOIN HopDongThue hdt ON cthdt.MaHDT = hdt.MaHDT
        INNER JOIN Phong p ON hdt.MaPhong = p.MaPhong
        INNER JOIN KhuTro kt ON p.MaKhu = kt.MaKhu
        WHERE hdt.TrangThai = 'ConHieuLuc'
          AND (cthdt.NgayDi IS NULL OR cthdt.NgayDi >= CURDATE())
        GROUP BY cthdt.MaND
      ) tenant_info ON nd.MaND = tenant_info.MaND
      LEFT JOIN (
        SELECT kt.MaND,
               MAX(kt.MaKhu) AS MaKhu,
               GROUP_CONCAT(kt.TenKhu ORDER BY kt.MaKhu SEPARATOR ', ') AS TenKhu
        FROM KhuTro kt
        GROUP BY kt.MaND
      ) mgr_info ON nd.MaND = mgr_info.MaND
    `;

    if (isSupremeLandlord) {
      const [rows] = await db.execute(
        `${baseSelect}
         WHERE nd.MaND != ?
           AND (
             tenant_info.MaND IS NOT NULL
             OR mgr_info.MaND IS NOT NULL
             OR (nd.Quyen IN ('KhachThue', 'QuanLy') AND nd.TrangThai = 'HoatDong')
           )
         ORDER BY
           CASE WHEN nd.Quyen = 'QuanLy' THEN 0 ELSE 1 END ASC,
           COALESCE(tenant_info.MaKhu, mgr_info.MaKhu, 9999) ASC,
           COALESCE(tenant_info.TenPhong, '') ASC,
           HoTen ASC`,
        [Number(excludeMaND)],
      );
      return rows;
    }

    const ph = khuIds.map(() => "?").join(",");
    const [rows] = await db.execute(
      `${baseSelect}
       WHERE nd.MaND != ?
         AND tenant_info.MaKhu IN (${ph})
       ORDER BY
         tenant_info.MaKhu ASC,
         tenant_info.TenPhong ASC,
         HoTen ASC`,
      [Number(excludeMaND), ...khuIds],
    );
    return rows;
  },

  // 8c. Kiểm tra danh sách MaND hợp lệ khi gửi cho 1 người hoặc nhiều người
  async filterValidRecipientIds({
    targetIds,
    isSupremeLandlord,
    allowedKhuIds,
    excludeMaND,
  }) {
    const cleanIds = toPositiveIntList(targetIds).filter(
      (id) => id !== Number(excludeMaND),
    );
    if (cleanIds.length === 0) return [];
    const targetPh = cleanIds.map(() => "?").join(",");

    if (isSupremeLandlord) {
      const [rows] = await db.execute(
        `SELECT MaND FROM NguoiDung WHERE MaND IN (${targetPh}) AND MaND != ?`,
        [...cleanIds, Number(excludeMaND)],
      );
      return rows.map((r) => Number(r.MaND));
    }

    const khuIds = toPositiveIntList(allowedKhuIds);
    if (khuIds.length === 0) return [];
    const khuPh = khuIds.map(() => "?").join(",");

    const [rows] = await db.execute(
      `SELECT DISTINCT cthdt.MaND
       FROM ChiTietHopDongThue cthdt
       INNER JOIN HopDongThue hdt ON cthdt.MaHDT = hdt.MaHDT
       INNER JOIN Phong p ON hdt.MaPhong = p.MaPhong
       WHERE cthdt.MaND IN (${targetPh})
         AND p.MaKhu IN (${khuPh})
         AND hdt.TrangThai = 'ConHieuLuc'
         AND (cthdt.NgayDi IS NULL OR cthdt.NgayDi >= CURDATE())
         AND cthdt.MaND != ?`,
      [...cleanIds, ...khuIds, Number(excludeMaND)],
    );
    return rows.map((r) => Number(r.MaND));
  },

  // 9. Tạo thông báo mới hoặc trả lời thông báo (Transaction — chống thông báo mồ côi 0 người nhận)
  async createThongBao({
    ndGui,
    maLTB,
    tieuDe,
    noiDung,
    maTBGoc = null,
    dsNguoiNhan = [],
  }) {
    const uniqueRecipients = toPositiveIntList(dsNguoiNhan);
    if (uniqueRecipients.length === 0) {
      const err = new Error(
        "Thông báo bắt buộc phải có ít nhất 1 người nhận hợp lệ.",
      );
      err.statusCode = 400;
      throw err;
    }

    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      // Kiểm tra LoaiThongBao tồn tại (nếu tạo thông báo gốc thì bắt buộc đang HoatDong)
      const [ltbRows] = await conn.execute(
        `SELECT MaLTB, TrangThai FROM LoaiThongBao WHERE MaLTB = ? LIMIT 1`,
        [Number(maLTB)],
      );
      if (!ltbRows[0]) {
        const err = new Error("Loại thông báo không tồn tại.");
        err.statusCode = 400;
        throw err;
      }
      if (!maTBGoc && ltbRows[0].TrangThai !== "HoatDong") {
        const err = new Error(
          "Loại thông báo này đã ngưng hoạt động, vui lòng chọn loại thông báo khác.",
        );
        err.statusCode = 400;
        throw err;
      }

      const [result] = await conn.execute(
        `INSERT INTO ThongBao (MaTBGoc, NDGui, MaLTB, TieuDe, NoiDung, NgayGui)
         VALUES (?, ?, ?, ?, ?, NOW())`,
        [
          maTBGoc ? Number(maTBGoc) : null,
          Number(ndGui),
          Number(maLTB),
          String(tieuDe).trim(),
          String(noiDung).trim(),
        ],
      );

      const maTB = result.insertId;

      for (const ndNhan of uniqueRecipients) {
        await conn.execute(
          `INSERT IGNORE INTO NhanThongBao (MaTB, NDNhan, TrangThai)
           VALUES (?, ?, 'ChuaDoc')`,
          [maTB, ndNhan],
        );
      }

      await conn.commit();

      const [detailRows] = await db.execute(
        `SELECT tb.MaTB, tb.MaTBGoc, tb.NDGui,
                COALESCE(tt.HoTen, nd.TenTK) AS TenNguoiGui,
                nd.Quyen AS QuyenNguoiGui,
                tb.MaLTB, ltb.TenLTB, tb.TieuDe, tb.NoiDung,
                DATE_FORMAT(tb.NgayGui, '%Y-%m-%d %H:%i:%s') AS NgayGui,
                'ChuaDoc' AS TrangThai,
                (SELECT COUNT(*) FROM NhanThongBao ntb WHERE ntb.MaTB = tb.MaTB) AS SoNguoiNhan,
                (SELECT COUNT(*) FROM ThongBao r WHERE r.MaTBGoc = COALESCE(tb.MaTBGoc, tb.MaTB)) AS SoPhanHoi
         FROM ThongBao tb
         INNER JOIN NguoiDung nd ON tb.NDGui = nd.MaND
         ${JOIN_THONG_TIN_CA_NHAN}
         INNER JOIN LoaiThongBao ltb ON tb.MaLTB = ltb.MaLTB
         WHERE tb.MaTB = ?`,
        [maTB],
      );

      return detailRows[0];
    } catch (error) {
      await conn.rollback();
      throw error;
    } finally {
      conn.release();
    }
  },

  // 10. Tìm kiếm & lấy danh sách thông báo ở trang Quản lý (Đã gửi + Đã nhận)
  async searchThongBao({
    maND,
    isSupremeLandlord,
    keyword = "",
    maLTB = "",
    tab = "da_gui",
  }) {
    const params = [];
    let sql = "";

    if (tab === "da_nhan") {
      sql = `
        SELECT tb.MaTB, tb.MaTBGoc, tb.NDGui,
               COALESCE(tt.HoTen, nd.TenTK) AS TenNguoiGui,
               nd.Quyen AS QuyenNguoiGui,
               tb.MaLTB, ltb.TenLTB, tb.TieuDe, tb.NoiDung,
               DATE_FORMAT(tb.NgayGui, '%Y-%m-%d %H:%i:%s') AS NgayGui,
               ntb.TrangThai,
               (SELECT COUNT(*) FROM NhanThongBao n2 WHERE n2.MaTB = tb.MaTB) AS SoNguoiNhan,
               (SELECT COUNT(*) FROM ThongBao r WHERE r.MaTBGoc = COALESCE(tb.MaTBGoc, tb.MaTB)) AS SoPhanHoi
        FROM ThongBao tb
        INNER JOIN NhanThongBao ntb ON tb.MaTB = ntb.MaTB
        INNER JOIN NguoiDung nd ON tb.NDGui = nd.MaND
        ${JOIN_THONG_TIN_CA_NHAN}
        INNER JOIN LoaiThongBao ltb ON tb.MaLTB = ltb.MaLTB
        WHERE ntb.NDNhan = ?
      `;
      params.push(Number(maND));
    } else {
      sql = `
        SELECT tb.MaTB, tb.MaTBGoc, tb.NDGui,
               COALESCE(tt.HoTen, nd.TenTK) AS TenNguoiGui,
               nd.Quyen AS QuyenNguoiGui,
               tb.MaLTB, ltb.TenLTB, tb.TieuDe, tb.NoiDung,
               DATE_FORMAT(tb.NgayGui, '%Y-%m-%d %H:%i:%s') AS NgayGui,
               (SELECT COUNT(*) FROM NhanThongBao ntb WHERE ntb.MaTB = tb.MaTB) AS SoNguoiNhan,
               (SELECT COUNT(*) FROM ThongBao r WHERE r.MaTBGoc = COALESCE(tb.MaTBGoc, tb.MaTB)) AS SoPhanHoi
        FROM ThongBao tb
        INNER JOIN NguoiDung nd ON tb.NDGui = nd.MaND
        ${JOIN_THONG_TIN_CA_NHAN}
        INNER JOIN LoaiThongBao ltb ON tb.MaLTB = ltb.MaLTB
        WHERE tb.MaTBGoc IS NULL
      `;

      if (!isSupremeLandlord) {
        sql += ` AND tb.NDGui = ?`;
        params.push(Number(maND));
      }
    }

    if (keyword && String(keyword).trim() !== "") {
      sql += ` AND (tb.TieuDe LIKE ? OR tb.NoiDung LIKE ? OR COALESCE(tt.HoTen, nd.TenTK) LIKE ?)`;
      const likeKw = `%${String(keyword).trim()}%`;
      params.push(likeKw, likeKw, likeKw);
    }

    if (maLTB && Number(maLTB) > 0) {
      sql += ` AND tb.MaLTB = ?`;
      params.push(Number(maLTB));
    }

    sql += ` ORDER BY tb.NgayGui DESC, tb.MaTB DESC`;

    const [rows] = await db.execute(sql, params);
    return rows;
  },

  // 11. Lấy danh sách thông báo cho NotificationBell & Trang Thông báo Người thuê
  async getThongBaoCuaToi(
    maND,
    { limit = 30, keyword = "", maLTB = "", trangThai = "", tab = "da_nhan" } = {},
  ) {
    const params = [];
    let sql = "";

    if (tab === "da_gui") {
      sql = `
        SELECT tb.MaTB, tb.MaTBGoc, tb.NDGui,
               COALESCE(tt.HoTen, nd.TenTK) AS TenNguoiGui,
               nd.Quyen AS QuyenNguoiGui,
               tb.MaLTB, ltb.TenLTB, tb.TieuDe, tb.NoiDung,
               DATE_FORMAT(tb.NgayGui, '%Y-%m-%d %H:%i:%s') AS NgayGui,
               'DaDoc' AS TrangThai,
               (SELECT COUNT(*) FROM NhanThongBao ntb WHERE ntb.MaTB = tb.MaTB) AS SoNguoiNhan,
               (SELECT COUNT(*) FROM ThongBao r WHERE r.MaTBGoc = COALESCE(tb.MaTBGoc, tb.MaTB)) AS SoPhanHoi
        FROM ThongBao tb
        INNER JOIN NguoiDung nd ON tb.NDGui = nd.MaND
        ${JOIN_THONG_TIN_CA_NHAN}
        INNER JOIN LoaiThongBao ltb ON tb.MaLTB = ltb.MaLTB
        WHERE tb.NDGui = ? AND tb.MaTBGoc IS NULL
      `;
      params.push(Number(maND));
    } else {
      sql = `
        SELECT tb.MaTB, tb.MaTBGoc, tb.NDGui,
               COALESCE(tt.HoTen, nd.TenTK) AS TenNguoiGui,
               nd.Quyen AS QuyenNguoiGui,
               tb.MaLTB, ltb.TenLTB, tb.TieuDe, tb.NoiDung,
               DATE_FORMAT(tb.NgayGui, '%Y-%m-%d %H:%i:%s') AS NgayGui,
               ntb.TrangThai,
               (SELECT COUNT(*) FROM ThongBao r WHERE r.MaTBGoc = COALESCE(tb.MaTBGoc, tb.MaTB)) AS SoPhanHoi
        FROM NhanThongBao ntb
        INNER JOIN ThongBao tb ON ntb.MaTB = tb.MaTB
        INNER JOIN NguoiDung nd ON tb.NDGui = nd.MaND
        ${JOIN_THONG_TIN_CA_NHAN}
        INNER JOIN LoaiThongBao ltb ON tb.MaLTB = ltb.MaLTB
        WHERE ntb.NDNhan = ?
      `;
      params.push(Number(maND));

      if (trangThai === "ChuaDoc" || trangThai === "DaDoc") {
        sql += ` AND ntb.TrangThai = ?`;
        params.push(trangThai);
      }
    }

    if (keyword && String(keyword).trim() !== "") {
      sql += ` AND (tb.TieuDe LIKE ? OR tb.NoiDung LIKE ? OR COALESCE(tt.HoTen, nd.TenTK) LIKE ?)`;
      const likeKw = `%${String(keyword).trim()}%`;
      params.push(likeKw, likeKw, likeKw);
    }

    if (maLTB && Number(maLTB) > 0) {
      sql += ` AND tb.MaLTB = ?`;
      params.push(Number(maLTB));
    }

    const safeLimit = Math.min(200, Math.max(1, Number(limit) || 30));
    sql += ` ORDER BY tb.NgayGui DESC, tb.MaTB DESC LIMIT ${safeLimit}`;

    const [rows] = await db.execute(sql, params);

    const [unreadRows] = await db.execute(
      `SELECT COUNT(*) AS unreadCount
       FROM NhanThongBao
       WHERE NDNhan = ? AND TrangThai = 'ChuaDoc'`,
      [Number(maND)],
    );

    return {
      items: rows,
      unreadCount: Number(unreadRows[0]?.unreadCount || 0),
    };
  },

  // 11b. Lấy thông tin Phòng đang thuê của Khách & danh sách Quản lý/Chủ trọ nhận phản ánh
  async getThongTinPhongVaNguoiNhanCuaKhach(maND) {
    const [roomRows] = await db.execute(
      `SELECT p.MaPhong, p.TenPhong, kt.MaKhu, kt.TenKhu, kt.MaND AS MaQuanLy,
              COALESCE(tt.HoTen, nd.TenTK) AS TenQuanLy
       FROM ChiTietHopDongThue cthdt
       INNER JOIN HopDongThue hdt ON cthdt.MaHDT = hdt.MaHDT
       INNER JOIN Phong p ON hdt.MaPhong = p.MaPhong
       INNER JOIN KhuTro kt ON p.MaKhu = kt.MaKhu
       INNER JOIN NguoiDung nd ON kt.MaND = nd.MaND
       ${JOIN_THONG_TIN_CA_NHAN}
       WHERE cthdt.MaND = ?
         AND hdt.TrangThai = 'ConHieuLuc'
         AND (cthdt.NgayDi IS NULL OR cthdt.NgayDi >= CURDATE())
       ORDER BY hdt.MaHDT DESC
       LIMIT 1`,
      [Number(maND)],
    );

    const thongTinPhong = roomRows[0] || null;
    const recipientSet = new Set();

    if (
      thongTinPhong?.MaQuanLy &&
      Number(thongTinPhong.MaQuanLy) !== Number(maND)
    ) {
      recipientSet.add(Number(thongTinPhong.MaQuanLy));
    }

    const [landlords] = await db.execute(
      `SELECT MaND FROM NguoiDung WHERE Quyen IN ('ChuTro', 'Admin') AND MaND != ?`,
      [Number(maND)],
    );
    landlords.forEach((r) => recipientSet.add(Number(r.MaND)));

    if (recipientSet.size === 0) {
      const [managers] = await db.execute(
        `SELECT DISTINCT MaND FROM KhuTro WHERE MaND != ?`,
        [Number(maND)],
      );
      managers.forEach((r) => recipientSet.add(Number(r.MaND)));
    }

    return {
      thongTinPhong,
      recipients: Array.from(recipientSet),
    };
  },

  // 12. Xem chi tiết 1 thông báo kèm toàn bộ luồng phản hồi (Replies)
  async getChiTietThongBao(maTB, maND) {
    const [currentRows] = await db.execute(
      `SELECT MaTB, MaTBGoc FROM ThongBao WHERE MaTB = ? LIMIT 1`,
      [Number(maTB)],
    );
    if (!currentRows[0]) return null;

    const rootMaTB = Number(currentRows[0].MaTBGoc || currentRows[0].MaTB);

    const [rootRows] = await db.execute(
      `SELECT tb.MaTB, tb.MaTBGoc, tb.NDGui,
              COALESCE(tt.HoTen, nd.TenTK) AS TenNguoiGui,
              nd.Quyen AS QuyenNguoiGui,
              tb.MaLTB, ltb.TenLTB, tb.TieuDe, tb.NoiDung,
              DATE_FORMAT(tb.NgayGui, '%Y-%m-%d %H:%i:%s') AS NgayGui,
              (SELECT TrangThai FROM NhanThongBao ntb WHERE ntb.MaTB = tb.MaTB AND ntb.NDNhan = ? LIMIT 1) AS TrangThai,
              (SELECT COUNT(*) FROM NhanThongBao ntb2 WHERE ntb2.MaTB = tb.MaTB) AS SoNguoiNhan
       FROM ThongBao tb
       INNER JOIN NguoiDung nd ON tb.NDGui = nd.MaND
       ${JOIN_THONG_TIN_CA_NHAN}
       INNER JOIN LoaiThongBao ltb ON tb.MaLTB = ltb.MaLTB
       WHERE tb.MaTB = ?`,
      [Number(maND), rootMaTB],
    );

    if (!rootRows[0]) return null;

    const [replies] = await db.execute(
      `SELECT tb.MaTB, tb.MaTBGoc, tb.NDGui,
              COALESCE(tt.HoTen, nd.TenTK) AS TenNguoiGui,
              nd.Quyen AS QuyenNguoiGui,
              tb.MaLTB, tb.TieuDe, tb.NoiDung,
              DATE_FORMAT(tb.NgayGui, '%Y-%m-%d %H:%i:%s') AS NgayGui
       FROM ThongBao tb
       INNER JOIN NguoiDung nd ON tb.NDGui = nd.MaND
       ${JOIN_THONG_TIN_CA_NHAN}
       WHERE tb.MaTBGoc = ?
       ORDER BY tb.NgayGui ASC, tb.MaTB ASC`,
      [rootMaTB],
    );

    return {
      ...rootRows[0],
      dsPhanHoi: replies,
    };
  },

  // 13. Tìm danh sách người nhận khi có người trả lời thông báo
  async getReplyRecipients(rootMaTB, targetMaTB, senderMaND) {
    const [targetRows] = await db.execute(
      `SELECT MaTB, MaTBGoc, NDGui, MaLTB, TieuDe FROM ThongBao WHERE MaTB = ? LIMIT 1`,
      [Number(targetMaTB)],
    );
    const [rootRows] = await db.execute(
      `SELECT MaTB, NDGui, MaLTB, TieuDe FROM ThongBao WHERE MaTB = ? LIMIT 1`,
      [Number(rootMaTB)],
    );

    if (!rootRows[0] || !targetRows[0]) return { root: null, recipients: [] };
    const root = rootRows[0];
    const target = targetRows[0];

    const recipientSet = new Set();

    if (Number(root.NDGui) !== Number(senderMaND)) {
      recipientSet.add(Number(root.NDGui));
    }

    if (Number(target.NDGui) !== Number(senderMaND)) {
      recipientSet.add(Number(target.NDGui));
    }

    if (recipientSet.size === 0) {
      const [repliers] = await db.execute(
        `SELECT DISTINCT NDGui AS MaND FROM ThongBao WHERE MaTBGoc = ? AND NDGui != ?`,
        [Number(rootMaTB), Number(senderMaND)],
      );
      repliers.forEach((r) => recipientSet.add(Number(r.MaND)));

      if (recipientSet.size === 0) {
        const [origRecipients] = await db.execute(
          `SELECT DISTINCT NDNhan AS MaND FROM NhanThongBao WHERE MaTB = ? AND NDNhan != ?`,
          [Number(rootMaTB), Number(senderMaND)],
        );
        origRecipients.forEach((r) => recipientSet.add(Number(r.MaND)));
      }
    }

    return {
      root,
      recipients: Array.from(recipientSet),
    };
  },

  // 14. Đánh dấu đã đọc 1 thông báo (và các phản hồi liên quan trong cùng luồng)
  async markAsRead(maTB, maND) {
    const [rows] = await db.execute(
      `SELECT MaTB, MaTBGoc FROM ThongBao WHERE MaTB = ? LIMIT 1`,
      [Number(maTB)],
    );
    const rootId = Number(rows[0]?.MaTBGoc || maTB);

    await db.execute(
      `UPDATE NhanThongBao ntb
       INNER JOIN ThongBao tb ON ntb.MaTB = tb.MaTB
       SET ntb.TrangThai = 'DaDoc'
       WHERE ntb.NDNhan = ?
         AND (tb.MaTB = ? OR tb.MaTB = ? OR tb.MaTBGoc = ?)`,
      [Number(maND), Number(maTB), rootId, rootId],
    );
    return true;
  },

  // 15. Đánh dấu đã đọc tất cả thông báo của người dùng
  async markAllAsRead(maND) {
    const [result] = await db.execute(
      `UPDATE NhanThongBao
       SET TrangThai = 'DaDoc'
       WHERE NDNhan = ? AND TrangThai = 'ChuaDoc'`,
      [Number(maND)],
    );
    return result.affectedRows;
  },

  // 16. Lấy thông tin 1 thông báo để kiểm tra quyền trước khi xóa
  async getThongBaoById(maTB) {
    const [rows] = await db.execute(
      `SELECT MaTB, MaTBGoc, NDGui, MaLTB, TieuDe FROM ThongBao WHERE MaTB = ? LIMIT 1`,
      [Number(maTB)],
    );
    return rows[0] || null;
  },

  // 17. Xóa an toàn thông báo (Safe Referential-Check Delete -> 409 Conflict)
  // Chặn xóa thông báo gốc nếu vẫn còn phản hồi con (chống phản hồi mồ côi)
  async deleteSafe(maTB) {
    const id = Number(maTB);
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      const [rows] = await conn.execute(
        `SELECT MaTB, MaTBGoc, NDGui, MaLTB, TieuDe
         FROM ThongBao
         WHERE MaTB = ?
         FOR UPDATE`,
        [id],
      );
      const tb = rows[0];

      if (!tb) {
        await conn.rollback();
        return {
          deleted: false,
          statusCode: 404,
          code: "NOT_FOUND",
          message: "Thông báo không tồn tại hoặc đã bị xóa.",
        };
      }

      // Chống tạo phản hồi mồ côi khi xóa thông báo gốc đang có luồng trao đổi
      const [replyRows] = await conn.execute(
        `SELECT COUNT(*) AS cnt
         FROM ThongBao
         WHERE MaTBGoc = ?
         FOR UPDATE`,
        [id],
      );
      const replyCount = Number(replyRows[0]?.cnt || 0);

      if (replyCount > 0) {
        await conn.rollback();
        return {
          deleted: false,
          statusCode: 409,
          code: "CONFLICT_HAS_REPLIES",
          message: `Không thể xóa thông báo gốc vì đang có ${replyCount} phản hồi liên kết trong luồng trao đổi. Vui lòng xóa các phản hồi con trước để tránh dữ liệu mồ côi.`,
        };
      }

      // Dọn sạch NhanThongBao liên kết rồi xóa ThongBao trong cùng Transaction
      await conn.execute(`DELETE FROM NhanThongBao WHERE MaTB = ?`, [id]);
      const [delRes] = await conn.execute(
        `DELETE FROM ThongBao WHERE MaTB = ?`,
        [id],
      );

      await conn.commit();
      return {
        deleted: delRes.affectedRows > 0,
        statusCode: 200,
        data: tb,
      };
    } catch (error) {
      await conn.rollback();
      throw error;
    } finally {
      conn.release();
    }
  },

  // 18. Xóa an toàn 1 người nhận khỏi NhanThongBao (Safe Referential-Check Delete -> 409 Conflict)
  // Chặn gỡ người nhận cuối cùng để tránh tạo thông báo mồ côi (0 người nhận)
  async deleteRecipientSafe(maTB, ndNhan) {
    const idTB = Number(maTB);
    const idND = Number(ndNhan);
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      const [tbRows] = await conn.execute(
        `SELECT MaTB, TieuDe FROM ThongBao WHERE MaTB = ? FOR UPDATE`,
        [idTB],
      );
      if (!tbRows[0]) {
        await conn.rollback();
        return {
          deleted: false,
          statusCode: 404,
          code: "NOT_FOUND",
          message: "Không tìm thấy thông báo tương ứng.",
        };
      }

      const [recipients] = await conn.execute(
        `SELECT NDNhan FROM NhanThongBao WHERE MaTB = ? FOR UPDATE`,
        [idTB],
      );
      const exists = recipients.some((r) => Number(r.NDNhan) === idND);
      if (!exists) {
        await conn.rollback();
        return {
          deleted: false,
          statusCode: 404,
          code: "RECIPIENT_NOT_FOUND",
          message: "Bản ghi người nhận thông báo không tồn tại.",
        };
      }

      if (recipients.length <= 1) {
        await conn.rollback();
        return {
          deleted: false,
          statusCode: 409,
          code: "CONFLICT_ORPHAN_NOTIFICATION",
          message:
            "Không thể gỡ người nhận cuối cùng khỏi thông báo để tránh tạo thông báo mồ côi. Hãy xóa trực tiếp thông báo nếu bạn có quyền.",
        };
      }

      const [delRes] = await conn.execute(
        `DELETE FROM NhanThongBao WHERE MaTB = ? AND NDNhan = ?`,
        [idTB, idND],
      );

      await conn.commit();
      return {
        deleted: delRes.affectedRows > 0,
        statusCode: 200,
        data: { MaTB: idTB, NDNhan: idND },
      };
    } catch (error) {
      await conn.rollback();
      throw error;
    } finally {
      conn.release();
    }
  },
};

module.exports = ThongBaoModel;