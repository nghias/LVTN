// server/src/app/models/phongTro.model.js
const db = require('../../database/db');
const AnhPhongModel = require('./anhPhong.model');

// Bảng Phong trong DB chỉ lưu đúng 3 trạng thái gốc
const DB_ROOM_STATUSES = ['Trong', 'DangThue', 'BaoTri'];
// Giao diện & bộ lọc hỗ trợ thêm trạng thái dẫn xuất 'DaDatCoc'
const FILTER_ROOM_STATUSES = ['Trong', 'DaDatCoc', 'DangThue', 'BaoTri'];

// Điều kiện giữ cọc dẫn xuất — đồng bộ 100% với datPhong.model.js
const ACTIVE_DEPOSIT_HOLD_SQL = `
  EXISTS (
    SELECT 1
    FROM DatPhong dp_act
    WHERE dp_act.MaPhong = p.MaPhong
      AND dp_act.TrangThai = 'DaDatCoc'
      AND (dp_act.ThoiGianHetHanGiu IS NULL OR dp_act.ThoiGianHetHanGiu > NOW())
  )
`;

const PENDING_CONTRACT_BOOKING_SQL = `
  EXISTS (
    SELECT 1
    FROM DatPhong dp_chot
    WHERE dp_chot.MaPhong = p.MaPhong
      AND dp_chot.TrangThai = 'DaHoanCoc_ChotThue'
      AND dp_chot.MaHDT IS NULL
  )
`;

const HAS_ACTIVE_DEPOSIT_SQL = `(${ACTIVE_DEPOSIT_HOLD_SQL} OR ${PENDING_CONTRACT_BOOKING_SQL})`;

const DERIVED_STATUS_SQL = `
  CASE
    WHEN p.TrangThai IN ('Trong', 'DaDatCoc') AND ${HAS_ACTIVE_DEPOSIT_SQL} THEN 'DaDatCoc'
    WHEN p.TrangThai = 'DaDatCoc' THEN 'Trong'
    ELSE p.TrangThai
  END
`;

const PHONG_SELECT_COLUMNS = `
  p.MaPhong,
  p.MaKhu,
  p.TenPhong,
  p.DienTich,
  p.Gia,
  p.SoNguoiToiDa,
  ${DERIVED_STATUS_SQL} AS TrangThai,
  p.TrangThai AS TrangThaiGoc,
  ${ACTIVE_DEPOSIT_HOLD_SQL} AS DangDuocGiuCoc,
  ${PENDING_CONTRACT_BOOKING_SQL} AS DangChoLapHopDong,
  (
    SELECT DATE_FORMAT(MAX(dp_exp.ThoiGianHetHanGiu), '%Y-%m-%d %H:%i:%s')
    FROM DatPhong dp_exp
    WHERE dp_exp.MaPhong = p.MaPhong
      AND dp_exp.TrangThai = 'DaDatCoc'
      AND (dp_exp.ThoiGianHetHanGiu IS NULL OR dp_exp.ThoiGianHetHanGiu > NOW())
  ) AS ThoiGianHetHanGiu
`;

function normalizeRoomRow(row) {
  if (!row) return null;
  const dangDuocGiuCoc = Boolean(Number(row.DangDuocGiuCoc));
  const dangChoLapHopDong = Boolean(Number(row.DangChoLapHopDong));
  return {
    ...row,
    DangDuocGiuCoc: dangDuocGiuCoc,
    DangChoLapHopDong: dangChoLapHopDong,
    DangDuocDatCoc: dangDuocGiuCoc || dangChoLapHopDong,
  };
}

function parseSoNguoiToiDa(value, { required = false, defaultValue = 2 } = {}) {
  if (value === undefined || value === null || String(value).trim() === '') {
    return required ? defaultValue : null;
  }
  const num = Number(value);
  if (!Number.isInteger(num) || num < 1) {
    throw new Error('Số người tối đa phải là số nguyên lớn hơn hoặc bằng 1!');
  }
  return num;
}

const PhongTroModel = {
  // 1. Lấy danh sách phòng theo danh sách MaKhu (dùng cho quản lý — lọc theo trạng thái dẫn xuất)
  getListByFilters: async ({ maKhuIds = [], trangThai, keyword } = {}) => {
    if (!maKhuIds || maKhuIds.length === 0) return [];
    const placeholders = maKhuIds.map(() => '?').join(',');
    let sql = `
      SELECT ${PHONG_SELECT_COLUMNS}
      FROM Phong p
      WHERE p.MaKhu IN (${placeholders})
    `;
    const params = maKhuIds.map(Number);

    if (trangThai && FILTER_ROOM_STATUSES.includes(trangThai)) {
      if (trangThai === 'Trong') {
        sql += ` AND p.TrangThai IN ('Trong', 'DaDatCoc') AND NOT ${HAS_ACTIVE_DEPOSIT_SQL}`;
      } else if (trangThai === 'DaDatCoc') {
        sql += ` AND p.TrangThai IN ('Trong', 'DaDatCoc') AND ${HAS_ACTIVE_DEPOSIT_SQL}`;
      } else {
        sql += ` AND p.TrangThai = ?`;
        params.push(trangThai);
      }
    }

    if (keyword && String(keyword).trim() !== '') {
      sql += ` AND p.TenPhong LIKE ?`;
      params.push(`%${String(keyword).trim()}%`);
    }

    sql += ` ORDER BY p.MaKhu ASC, p.TenPhong ASC`;
    const [rows] = await db.execute(sql, params);
    return rows.map(normalizeRoomRow);
  },

  // 2. Lấy tất cả phòng thuộc 1 danh sách MaKhu
  getByMaKhuIds: async (maKhuIds = []) => {
    if (!maKhuIds || maKhuIds.length === 0) return [];
    const placeholders = maKhuIds.map(() => '?').join(',');
    const sql = `
      SELECT ${PHONG_SELECT_COLUMNS}
      FROM Phong p
      WHERE p.MaKhu IN (${placeholders})
      ORDER BY p.MaKhu ASC, p.TenPhong ASC
    `;
    const [rows] = await db.execute(sql, maKhuIds.map(Number));
    return rows.map(normalizeRoomRow);
  },

  // 3. PUBLIC: Lấy phòng CÒN TRỐNG và ĐANG ĐƯỢC CỌC thuộc các cơ sở đang hoạt động
  // Nếu muốn ẨN HẲN phòng đang có cọc khỏi trang chủ, truyền { includeDeposited: false }
  getPublicListByFilters: async ({ includeDeposited = true } = {}) => {
    let sql = `
      SELECT ${PHONG_SELECT_COLUMNS}
      FROM Phong p
      INNER JOIN KhuTro k ON p.MaKhu = k.MaKhu
      WHERE k.TrangThai = 'HoatDong'
        AND p.TrangThai IN ('Trong', 'DaDatCoc')
    `;

    if (!includeDeposited) {
      sql += ` AND NOT ${HAS_ACTIVE_DEPOSIT_SQL}`;
    }

    sql += `
      ORDER BY (${DERIVED_STATUS_SQL} = 'Trong') DESC, p.MaKhu ASC, p.MaPhong DESC
    `;
    const [rows] = await db.execute(sql);
    return rows.map(normalizeRoomRow);
  },

  // 4. Lấy toàn bộ phòng đang mở cho trang Home
  getAllPublicRooms: async (options = {}) =>
    PhongTroModel.getPublicListByFilters(options),

  // 5. Lấy bảng giá điện nước đang hiệu lực (ưu tiên theo MaKhu, chỉ lấy NgayApDung <= CURDATE(), có fallback)
  getLatestGiaDienNuoc: async (maKhu = null) => {
    const targetMaKhu =
      maKhu !== null && maKhu !== undefined && maKhu !== '' && maKhu !== 'ALL'
        ? Number(maKhu)
        : null;
    const validKhu =
      targetMaKhu !== null && Number.isInteger(targetMaKhu) && targetMaKhu > 0
        ? targetMaKhu
        : null;

    if (validKhu !== null) {
      const [rows] = await db.execute(
        `SELECT MaGia, MaKhu, GiaDien, GiaNuoc,
                DATE_FORMAT(NgayApDung, '%Y-%m-%d') AS NgayApDung, GhiChu
         FROM GiaDienNuoc
         WHERE NgayApDung <= CURDATE()
           AND (MaKhu = ? OR MaKhu IS NULL)
         ORDER BY (MaKhu IS NOT NULL) DESC, NgayApDung DESC, MaGia DESC
         LIMIT 1`,
        [validKhu]
      );
      if (rows[0]) return rows[0];

      const [fallbackKhu] = await db.execute(
        `SELECT MaGia, MaKhu, GiaDien, GiaNuoc,
                DATE_FORMAT(NgayApDung, '%Y-%m-%d') AS NgayApDung, GhiChu
         FROM GiaDienNuoc
         WHERE (MaKhu = ? OR MaKhu IS NULL)
         ORDER BY (MaKhu IS NOT NULL) DESC, NgayApDung ASC, MaGia ASC
         LIMIT 1`,
        [validKhu]
      );
      return fallbackKhu[0] || null;
    }

    const [globalRows] = await db.execute(
      `SELECT MaGia, MaKhu, GiaDien, GiaNuoc,
              DATE_FORMAT(NgayApDung, '%Y-%m-%d') AS NgayApDung, GhiChu
       FROM GiaDienNuoc
       WHERE NgayApDung <= CURDATE()
       ORDER BY (MaKhu IS NULL) DESC, NgayApDung DESC, MaGia DESC
       LIMIT 1`
    );
    if (globalRows[0]) return globalRows[0];

    const [fallbackGlobal] = await db.execute(
      `SELECT MaGia, MaKhu, GiaDien, GiaNuoc,
              DATE_FORMAT(NgayApDung, '%Y-%m-%d') AS NgayApDung, GhiChu
       FROM GiaDienNuoc
       ORDER BY (MaKhu IS NULL) DESC, NgayApDung ASC, MaGia ASC
       LIMIT 1`
    );
    return fallbackGlobal[0] || null;
  },

  // 6. Lấy chi tiết 1 phòng theo MaPhong (kèm trạng thái dẫn xuất)
  getById: async (maPhong, conn = db) => {
    const sql = `
      SELECT ${PHONG_SELECT_COLUMNS}
      FROM Phong p
      WHERE p.MaPhong = ?
      LIMIT 1
    `;
    const [rows] = await conn.execute(sql, [Number(maPhong)]);
    return rows[0] ? normalizeRoomRow(rows[0]) : null;
  },

  // 7. Đếm tổng số phòng trong 1 Khu trọ
  countByMaKhu: async (maKhu, conn = db) => {
    const sql = `
      SELECT COUNT(*) AS total
      FROM Phong
      WHERE MaKhu = ?
    `;
    const [rows] = await conn.execute(sql, [Number(maKhu)]);
    return Number(rows[0]?.total || 0);
  },

  // 8. Kiểm tra trùng tên phòng trong cùng 1 Khu trọ (khớp UK(MaKhu, TenPhong))
  checkDuplicateTenPhong: async (maKhu, tenPhong, excludeMaPhong = null) => {
    let sql = `
      SELECT MaPhong
      FROM Phong
      WHERE MaKhu = ?
        AND LOWER(TRIM(TenPhong)) = LOWER(TRIM(?))
    `;
    const params = [Number(maKhu), String(tenPhong || '').trim()];

    if (excludeMaPhong !== null && excludeMaPhong !== undefined) {
      sql += ` AND MaPhong != ?`;
      params.push(Number(excludeMaPhong));
    }

    sql += ` LIMIT 1`;
    const [rows] = await db.execute(sql, params);
    return rows.length > 0;
  },

  // 9. Lấy danh sách phòng của người thuê
  getPhongCuaNguoiThue: async (maND) => {
    const sqlActive = `
      SELECT DISTINCT p.MaPhong, p.TenPhong, p.MaKhu, p.SoNguoiToiDa,
        ${DERIVED_STATUS_SQL} AS TrangThai, k.TenKhu
      FROM ChiTietHopDongThue ct
      INNER JOIN HopDongThue hdt ON ct.MaHDT = hdt.MaHDT
      INNER JOIN Phong p ON hdt.MaPhong = p.MaPhong
      LEFT JOIN KhuTro k ON p.MaKhu = k.MaKhu
      WHERE ct.MaND = ?
        AND (ct.NgayDi IS NULL OR ct.NgayDi > CURDATE())
        AND hdt.TrangThai = 'ConHieuLuc'
      ORDER BY p.MaPhong ASC
    `;
    const [activeRows] = await db.execute(sqlActive, [Number(maND)]);
    if (activeRows && activeRows.length > 0) {
      return activeRows;
    }

    const sqlAll = `
      SELECT DISTINCT p.MaPhong, p.TenPhong, p.MaKhu, p.SoNguoiToiDa,
        ${DERIVED_STATUS_SQL} AS TrangThai, k.TenKhu
      FROM ChiTietHopDongThue ct
      INNER JOIN HopDongThue hdt ON ct.MaHDT = hdt.MaHDT
      INNER JOIN Phong p ON hdt.MaPhong = p.MaPhong
      LEFT JOIN KhuTro k ON p.MaKhu = k.MaKhu
      WHERE ct.MaND = ?
      ORDER BY p.MaPhong ASC
    `;
    const [allRows] = await db.execute(sqlAll, [Number(maND)]);
    return allRows || [];
  },

  // 10. Thêm phòng mới (chỉ ghi 3 trạng thái gốc của bảng Phong)
  create: async (
    { MaKhu, TenPhong, DienTich, Gia, SoNguoiToiDa = 2, TrangThai = 'Trong' },
    conn = db
  ) => {
    const dienTichNum = Number(DienTich);
    const giaNum = Number(Gia);
    if (!Number.isFinite(dienTichNum) || dienTichNum <= 0) {
      throw new Error('Diện tích phòng phải là số lớn hơn 0!');
    }
    if (!Number.isFinite(giaNum) || giaNum < 0) {
      throw new Error('Giá phòng phải là số không âm hợp lệ!');
    }
    const maxPeople = parseSoNguoiToiDa(SoNguoiToiDa, {
      required: true,
      defaultValue: 2,
    });
    const validStatus = DB_ROOM_STATUSES.includes(TrangThai)
      ? TrangThai
      : 'Trong';

    const sql = `
      INSERT INTO Phong (MaKhu, TenPhong, DienTich, Gia, SoNguoiToiDa, TrangThai)
      VALUES (?, ?, ?, ?, ?, ?)
    `;
    const [result] = await conn.execute(sql, [
      Number(MaKhu),
      String(TenPhong || '').trim(),
      dienTichNum,
      giaNum,
      maxPeople,
      validStatus,
    ]);
    return result.insertId;
  },

  // 11. Cập nhật thông tin phòng (không bao giờ ghi 'DaDatCoc' vào Phong.TrangThai)
  update: async (
    maPhong,
    { MaKhu, TenPhong, DienTich, Gia, SoNguoiToiDa, TrangThai },
    conn = db
  ) => {
    const dienTichNum = Number(DienTich);
    const giaNum = Number(Gia);
    if (!Number.isFinite(dienTichNum) || dienTichNum <= 0) {
      throw new Error('Diện tích phòng phải là số lớn hơn 0!');
    }
    if (!Number.isFinite(giaNum) || giaNum < 0) {
      throw new Error('Giá phòng phải là số không âm hợp lệ!');
    }
    const maxPeople = parseSoNguoiToiDa(SoNguoiToiDa, { required: false });
    const validStatus = DB_ROOM_STATUSES.includes(TrangThai) ? TrangThai : null;

    const sql = `
      UPDATE Phong
      SET MaKhu = ?,
          TenPhong = ?,
          DienTich = ?,
          Gia = ?,
          SoNguoiToiDa = COALESCE(?, SoNguoiToiDa),
          TrangThai = COALESCE(?, TrangThai)
      WHERE MaPhong = ?
    `;
    const [result] = await conn.execute(sql, [
      Number(MaKhu),
      String(TenPhong || '').trim(),
      dienTichNum,
      giaNum,
      maxPeople,
      validStatus,
      Number(maPhong),
    ]);
    return result.affectedRows > 0;
  },

  // 12. Đổi nhanh trạng thái phòng (chỉ chấp nhận 3 trạng thái gốc: Trong | BaoTri | DangThue)
  updateTrangThai: async (maPhong, trangThai, conn = db) => {
    if (!DB_ROOM_STATUSES.includes(trangThai)) {
      throw new Error(
        'Trạng thái phòng không hợp lệ! (Trạng thái đặt cọc được hệ thống tự động tính từ bảng DatPhong)'
      );
    }
    const sql = `
      UPDATE Phong
      SET TrangThai = ?
      WHERE MaPhong = ?
    `;
    const [result] = await conn.execute(sql, [trangThai, Number(maPhong)]);
    return result.affectedRows > 0;
  },

  // Kiểm tra phòng có hợp đồng đang hoạt động hoặc đơn đặt cọc còn hiệu lực không
  hasActiveContractOrBooking: async (maPhong, conn = db) => {
    const id = Number(maPhong);
    const [[hdRows], [dpRows]] = await Promise.all([
      conn.execute(
        `SELECT COUNT(*) AS cnt
         FROM HopDongThue
         WHERE MaPhong = ?
           AND TrangThai IN ('ChoHieuLuc', 'ConHieuLuc')`,
        [id]
      ),
      conn.execute(
        `SELECT COUNT(*) AS cnt
         FROM DatPhong
         WHERE MaPhong = ?
           AND (
             TrangThai = 'ChoThanhToan'
             OR (TrangThai = 'DaDatCoc' AND (ThoiGianHetHanGiu IS NULL OR ThoiGianHetHanGiu > NOW()))
             OR (TrangThai = 'DaHoanCoc_ChotThue' AND MaHDT IS NULL)
           )`,
        [id]
      ),
    ]);

    const activeContracts = Number(hdRows[0]?.cnt || 0);
    const activeBookings = Number(dpRows[0]?.cnt || 0);
    return {
      hasActive: activeContracts > 0 || activeBookings > 0,
      activeContracts,
      activeBookings,
    };
  },

  // Quét toàn bộ bảng lịch sử có FK trỏ về Phong.MaPhong
  hasAnyLinkedData: async (maPhong, conn = db) => {
    const id = Number(maPhong);
    const [[hdRows], [csRows], [dpRows]] = await Promise.all([
      conn.execute(`SELECT COUNT(*) AS cnt FROM HopDongThue WHERE MaPhong = ?`, [id]),
      conn.execute(`SELECT COUNT(*) AS cnt FROM ChiSoDienNuoc WHERE MaPhong = ?`, [id]),
      conn.execute(`SELECT COUNT(*) AS cnt FROM DatPhong WHERE MaPhong = ?`, [id]),
    ]);

    const counts = {
      hopDong: Number(hdRows[0]?.cnt || 0),
      chiSo: Number(csRows[0]?.cnt || 0),
      datPhong: Number(dpRows[0]?.cnt || 0),
    };

    return {
      hasLinked: Object.values(counts).some((c) => c > 0),
      counts,
    };
  },

  // 13. Safe Referential-Check Delete: Transaction + SELECT ... FOR UPDATE
  safeDelete: async (maPhong) => {
    const idPhong = Number(maPhong);
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      const [rooms] = await conn.execute(
        `SELECT MaPhong, TenPhong, TrangThai FROM Phong WHERE MaPhong = ? FOR UPDATE`,
        [idPhong]
      );
      const room = rooms[0];
      if (!room) {
        await conn.rollback();
        return { deleted: false, reason: 'NOT_FOUND', hasLinked: false, roomImages: [] };
      }

      const [activeState, linkedState] = await Promise.all([
        PhongTroModel.hasActiveContractOrBooking(idPhong, conn),
        PhongTroModel.hasAnyLinkedData(idPhong, conn),
      ]);

      const isBusy = room.TrangThai === 'DangThue' || activeState.hasActive;
      const derivedTrangThai =
        room.TrangThai === 'Trong' && activeState.activeBookings > 0
          ? 'DaDatCoc'
          : room.TrangThai;

      if (isBusy || linkedState.hasLinked) {
        await conn.rollback();
        return {
          deleted: false,
          reason: isBusy ? 'ROOM_BUSY' : 'HAS_LINKED_DATA',
          hasLinked: true,
          isBusy,
          roomTrangThai: derivedTrangThai,
          activeContracts: activeState.activeContracts,
          activeBookings: activeState.activeBookings,
          linkedCounts: linkedState.counts,
          suggestedTrangThai: 'BaoTri',
          phong: {
            TenPhong: room.TenPhong,
            TrangThai: derivedTrangThai,
          },
          roomImages: [],
        };
      }

      const [roomImages] = await conn.execute(
        `SELECT DuongDan FROM AnhPhong WHERE MaPhong = ?`,
        [idPhong]
      );

      await conn.execute(`DELETE FROM ChiTietTienIch WHERE MaPhong = ?`, [idPhong]);
      await conn.execute(`DELETE FROM AnhPhong WHERE MaPhong = ?`, [idPhong]);

      const [result] = await conn.execute(`DELETE FROM Phong WHERE MaPhong = ?`, [idPhong]);

      await conn.commit();
      return {
        deleted: result.affectedRows > 0,
        hasLinked: false,
        roomImages,
      };
    } catch (error) {
      await conn.rollback();
      throw error;
    } finally {
      conn.release();
    }
  },

  // Bí danh tương thích
  delete: async (maPhong) => PhongTroModel.safeDelete(maPhong),

  // Ủy quyền sang AnhPhongModel
  getAnhByMaPhongList: (maPhongIds = []) => AnhPhongModel.getByMaPhongList(maPhongIds),
  getAnhByMaPhong: (maPhong) => AnhPhongModel.getByMaPhong(maPhong),
};

module.exports = PhongTroModel;