// server/src/app/models/phongTro.model.js
const db = require('../../database/db');
const AnhPhongModel = require('./anhPhong.model');

const VALID_ROOM_STATUSES = ['Trong', 'DaDatCoc', 'DangThue', 'BaoTri'];

const PHONG_COLUMNS = `
  MaPhong, MaKhu, TenPhong, DienTich, Gia, SoNguoiToiDa,
  TrangThai, CreatedAt, UpdatedAt, DeletedAt
`;

function buildStatusCondition(status = 'active', alias = '') {
  const prefix = alias ? `${alias}.` : '';
  if (status === 'archived') return `${prefix}DeletedAt IS NOT NULL`;
  if (status === 'all') return '1 = 1';
  return `${prefix}DeletedAt IS NULL`;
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
  // 1. Lấy danh sách phòng theo danh sách MaKhu (dùng cho quản lý)
  getListByFilters: async ({
    maKhuIds = [],
    trangThai,
    keyword,
    status = 'active',
  } = {}) => {
    if (!maKhuIds || maKhuIds.length === 0) return [];
    const placeholders = maKhuIds.map(() => '?').join(',');
    let sql = `
      SELECT ${PHONG_COLUMNS}
      FROM Phong
      WHERE MaKhu IN (${placeholders})
        AND ${buildStatusCondition(status)}
    `;
    const params = maKhuIds.map(Number);

    if (trangThai && VALID_ROOM_STATUSES.includes(trangThai)) {
      sql += ` AND TrangThai = ? `;
      params.push(trangThai);
    }
    if (keyword && String(keyword).trim() !== '') {
      sql += ` AND TenPhong LIKE ? `;
      params.push(`%${String(keyword).trim()}%`);
    }

    sql += ` ORDER BY MaKhu ASC, TenPhong ASC `;
    const [rows] = await db.execute(sql, params);
    return rows;
  },

  // 2. Lấy tất cả phòng thuộc 1 danh sách MaKhu
  getByMaKhuIds: async (maKhuIds = [], { status = 'active' } = {}) => {
    if (!maKhuIds || maKhuIds.length === 0) return [];
    const placeholders = maKhuIds.map(() => '?').join(',');
    const sql = `
      SELECT ${PHONG_COLUMNS}
      FROM Phong
      WHERE MaKhu IN (${placeholders})
        AND ${buildStatusCondition(status)}
      ORDER BY MaKhu ASC, TenPhong ASC
    `;
    const [rows] = await db.execute(sql, maKhuIds.map(Number));
    return rows;
  },

  // 3. PUBLIC: Lấy phòng CÒN TRỐNG và ĐANG ĐƯỢC CỌC thuộc các khu đang hoạt động
  getPublicListByFilters: async () => {
    const sql = `
      SELECT
        p.MaPhong, p.MaKhu, p.TenPhong, p.DienTich, p.Gia, p.SoNguoiToiDa,
        p.TrangThai, p.CreatedAt, p.UpdatedAt, p.DeletedAt
      FROM Phong p
      INNER JOIN KhuTro k ON p.MaKhu = k.MaKhu
      WHERE p.DeletedAt IS NULL
        AND k.DeletedAt IS NULL
        AND k.TrangThai = 'HoatDong'
        AND p.TrangThai IN ('Trong', 'DaDatCoc')
      ORDER BY (p.TrangThai = 'Trong') DESC, p.MaKhu ASC, p.MaPhong DESC
    `;
    const [rows] = await db.execute(sql);
    return rows;
  },

  // 4. Lấy toàn bộ phòng đang mở cho trang Home
  getAllPublicRooms: async () => PhongTroModel.getPublicListByFilters(),

  // 5. Lấy bảng giá điện nước đang hiệu lực (ưu tiên theo MaKhu nếu truyền vào, chỉ lấy NgayApDung <= CURDATE(), có fallback an toàn)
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
         WHERE DeletedAt IS NULL
           AND NgayApDung <= CURDATE()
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
         WHERE DeletedAt IS NULL
           AND (MaKhu = ? OR MaKhu IS NULL)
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
       WHERE DeletedAt IS NULL
         AND NgayApDung <= CURDATE()
       ORDER BY (MaKhu IS NULL) DESC, NgayApDung DESC, MaGia DESC
       LIMIT 1`
    );
    if (globalRows[0]) return globalRows[0];

    const [fallbackGlobal] = await db.execute(
      `SELECT MaGia, MaKhu, GiaDien, GiaNuoc,
              DATE_FORMAT(NgayApDung, '%Y-%m-%d') AS NgayApDung, GhiChu
       FROM GiaDienNuoc
       WHERE DeletedAt IS NULL
       ORDER BY (MaKhu IS NULL) DESC, NgayApDung ASC, MaGia ASC
       LIMIT 1`
    );
    return fallbackGlobal[0] || null;
  },

  // 6. Lấy chi tiết 1 phòng theo MaPhong
  getById: async (maPhong, { includeDeleted = true } = {}) => {
    const deletedCond = includeDeleted ? '' : 'AND DeletedAt IS NULL';
    const sql = `
      SELECT ${PHONG_COLUMNS}
      FROM Phong
      WHERE MaPhong = ? ${deletedCond}
      LIMIT 1
    `;
    const [rows] = await db.execute(sql, [Number(maPhong)]);
    return rows[0] || null;
  },

  // 7. Đếm tổng số phòng trong 1 Khu trọ (mặc định chỉ đếm phòng đang hoạt động)
  countByMaKhu: async (maKhu, { status = 'active' } = {}) => {
    const sql = `
      SELECT COUNT(*) AS total
      FROM Phong
      WHERE MaKhu = ?
        AND ${buildStatusCondition(status)}
    `;
    const [rows] = await db.execute(sql, [Number(maKhu)]);
    return Number(rows[0]?.total || 0);
  },

  // 8. Kiểm tra trùng tên phòng trong cùng 1 Khu trọ (khớp UK(MaKhu, TenPhong, ActiveKey))
  checkDuplicateTenPhong: async (
    maKhu,
    tenPhong,
    excludeMaPhong = null,
    { includeDeleted = false } = {}
  ) => {
    let sql = `
      SELECT MaPhong
      FROM Phong
      WHERE MaKhu = ? AND LOWER(TRIM(TenPhong)) = LOWER(TRIM(?))
    `;
    const params = [Number(maKhu), String(tenPhong || '').trim()];

    if (!includeDeleted) {
      sql += ` AND DeletedAt IS NULL `;
    }
    if (excludeMaPhong !== null && excludeMaPhong !== undefined) {
      sql += ` AND MaPhong != ? `;
      params.push(Number(excludeMaPhong));
    }

    sql += ` LIMIT 1`;
    const [rows] = await db.execute(sql, params);
    return rows.length > 0;
  },

  // 9. Lấy danh sách phòng của người thuê (đồng bộ điều kiện NgayDi IS NULL OR NgayDi > CURDATE())
  getPhongCuaNguoiThue: async (maND) => {
    const sqlActive = `
      SELECT DISTINCT p.MaPhong, p.TenPhong, p.MaKhu, p.SoNguoiToiDa, p.TrangThai, p.DeletedAt, k.TenKhu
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
      SELECT DISTINCT p.MaPhong, p.TenPhong, p.MaKhu, p.SoNguoiToiDa, p.TrangThai, p.DeletedAt, k.TenKhu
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

  // 10. Thêm phòng mới (kiểm tra chặt ràng buộc CHECK trước khi ghi)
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
    const validStatus = VALID_ROOM_STATUSES.includes(TrangThai)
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

  // 11. Cập nhật thông tin phòng (chỉ áp dụng phòng chưa lưu trữ)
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
    const validStatus = VALID_ROOM_STATUSES.includes(TrangThai)
      ? TrangThai
      : null;

    const sql = `
      UPDATE Phong
      SET MaKhu = ?,
          TenPhong = ?,
          DienTich = ?,
          Gia = ?,
          SoNguoiToiDa = COALESCE(?, SoNguoiToiDa),
          TrangThai = COALESCE(?, TrangThai)
      WHERE MaPhong = ?
        AND DeletedAt IS NULL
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

  // Kiểm tra phòng có hợp đồng đang hoạt động hoặc đơn đặt cọc đang giữ chỗ không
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
           AND TrangThai IN ('ChoThanhToan', 'DaDatCoc')`,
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

  // 12a. Xóa mềm phòng (giữ nguyên AnhPhong & ChiTietTienIch để Khôi phục nguyên vẹn)
  softDelete: async (maPhong) => {
    const idPhong = Number(maPhong);
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      const [rooms] = await conn.execute(
        `SELECT MaPhong, TrangThai, DeletedAt FROM Phong WHERE MaPhong = ? FOR UPDATE`,
        [idPhong]
      );
      const room = rooms[0];
      if (!room || room.DeletedAt !== null) {
        await conn.rollback();
        return { softDeleted: false, reason: !room ? 'NOT_FOUND' : 'ALREADY_ARCHIVED' };
      }

      const activeState = await PhongTroModel.hasActiveContractOrBooking(idPhong, conn);
      if (
        room.TrangThai === 'DangThue' ||
        room.TrangThai === 'DaDatCoc' ||
        activeState.hasActive
      ) {
        await conn.rollback();
        return { softDeleted: false, reason: 'ROOM_BUSY', ...activeState };
      }

      const [result] = await conn.execute(
        `UPDATE Phong SET DeletedAt = NOW() WHERE MaPhong = ? AND DeletedAt IS NULL`,
        [idPhong]
      );

      await conn.commit();
      return { softDeleted: result.affectedRows > 0 };
    } catch (error) {
      await conn.rollback();
      throw error;
    } finally {
      conn.release();
    }
  },

  // 12b. Khôi phục phòng từ Lưu trữ
  restore: async (maPhong) => {
    const idPhong = Number(maPhong);
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      const [rooms] = await conn.execute(
        `SELECT MaPhong, MaKhu, TenPhong, DeletedAt FROM Phong WHERE MaPhong = ? FOR UPDATE`,
        [idPhong]
      );
      const room = rooms[0];
      if (!room) {
        await conn.rollback();
        return { restored: false, reason: 'NOT_FOUND' };
      }
      if (room.DeletedAt === null) {
        await conn.rollback();
        return { restored: false, reason: 'NOT_ARCHIVED' };
      }

      const [khuRows] = await conn.execute(
        `SELECT MaKhu, DeletedAt FROM KhuTro WHERE MaKhu = ? LIMIT 1`,
        [Number(room.MaKhu)]
      );
      if (!khuRows[0] || khuRows[0].DeletedAt !== null) {
        await conn.rollback();
        return { restored: false, reason: 'PARENT_KHU_ARCHIVED' };
      }

      const [dupRows] = await conn.execute(
        `SELECT MaPhong
         FROM Phong
         WHERE MaKhu = ?
           AND LOWER(TRIM(TenPhong)) = LOWER(TRIM(?))
           AND DeletedAt IS NULL
           AND MaPhong != ?
         LIMIT 1`,
        [Number(room.MaKhu), room.TenPhong, idPhong]
      );
      if (dupRows.length > 0) {
        await conn.rollback();
        return { restored: false, reason: 'DUPLICATE_NAME', TenPhong: room.TenPhong };
      }

      const [result] = await conn.execute(
        `UPDATE Phong SET DeletedAt = NULL WHERE MaPhong = ? AND DeletedAt IS NOT NULL`,
        [idPhong]
      );

      await conn.commit();
      return { restored: result.affectedRows > 0 };
    } catch (error) {
      await conn.rollback();
      throw error;
    } finally {
      conn.release();
    }
  },

  // 12c. Xóa cứng phòng an toàn trong Transaction + FOR UPDATE (kiểm tra lịch sử TRƯỚC khi xóa ảnh & tiện ích)
  hardDelete: async (maPhong) => {
    const idPhong = Number(maPhong);
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      const [rooms] = await conn.execute(
        `SELECT MaPhong, TrangThai FROM Phong WHERE MaPhong = ? FOR UPDATE`,
        [idPhong]
      );
      const room = rooms[0];
      if (!room) {
        await conn.rollback();
        return { deleted: false, hasLinked: false, roomImages: [] };
      }

      const activeState = await PhongTroModel.hasActiveContractOrBooking(idPhong, conn);
      if (
        room.TrangThai === 'DangThue' ||
        room.TrangThai === 'DaDatCoc' ||
        activeState.hasActive
      ) {
        await conn.rollback();
        return {
          deleted: false,
          reason: 'ROOM_BUSY',
          hasLinked: true,
          roomImages: [],
        };
      }

      const { hasLinked, counts } = await PhongTroModel.hasAnyLinkedData(idPhong, conn);
      if (hasLinked) {
        await conn.rollback();
        return {
          deleted: false,
          hasLinked: true,
          linkedCounts: counts,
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

  // Giữ tương thích tên hàm cũ
  delete: async (maPhong) => PhongTroModel.hardDelete(maPhong),

  // Ủy quyền sang AnhPhongModel
  getAnhByMaPhongList: (maPhongIds = []) => AnhPhongModel.getByMaPhongList(maPhongIds),
  getAnhByMaPhong: (maPhong) => AnhPhongModel.getByMaPhong(maPhong),
};

module.exports = PhongTroModel;