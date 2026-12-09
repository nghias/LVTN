// server/src/app/models/loaiThongBao.model.js
const db = require("../../database/db");

const VALID_STATUSES = ["HoatDong", "NgungHoatDong"];

const LoaiThongBaoModel = {
  async getAll({ onlyActive = false } = {}, conn = db) {
    const sql = onlyActive
      ? `SELECT MaLTB, TenLTB, MoTa, TrangThai
         FROM LoaiThongBao
         WHERE TrangThai = 'HoatDong'
         ORDER BY MaLTB ASC`
      : `SELECT
           ltb.MaLTB,
           ltb.TenLTB,
           ltb.MoTa,
           ltb.TrangThai,
           (SELECT COUNT(*) FROM ThongBao tb WHERE tb.MaLTB = ltb.MaLTB) AS SoThongBao
         FROM LoaiThongBao ltb
         ORDER BY ltb.MaLTB ASC`;
    const [rows] = await conn.execute(sql);
    return rows;
  },

  async getById(maLTB, conn = db) {
    const [rows] = await conn.execute(
      `SELECT MaLTB, TenLTB, MoTa, TrangThai
       FROM LoaiThongBao
       WHERE MaLTB = ?
       LIMIT 1`,
      [Number(maLTB)],
    );
    return rows[0] || null;
  },

  async findByTen(tenLTB, excludeMaLTB = 0, conn = db) {
    const [rows] = await conn.execute(
      `SELECT MaLTB, TenLTB
       FROM LoaiThongBao
       WHERE LOWER(TRIM(TenLTB)) = LOWER(TRIM(?))
         AND MaLTB <> ?
       LIMIT 1`,
      [String(tenLTB || ""), Number(excludeMaLTB) || 0],
    );
    return rows[0] || null;
  },

  async create({ tenLTB, moTa = null, trangThai = "HoatDong" }, conn = db) {
    const status = VALID_STATUSES.includes(trangThai) ? trangThai : "HoatDong";
    const [result] = await conn.execute(
      `INSERT INTO LoaiThongBao (TenLTB, MoTa, TrangThai)
       VALUES (?, ?, ?)`,
      [String(tenLTB).trim(), moTa ? String(moTa).trim() : null, status],
    );
    return result.insertId;
  },

  async update(maLTB, { tenLTB, moTa, trangThai }, conn = db) {
    const existing = await this.getById(maLTB, conn);
    if (!existing) return false;

    const nextTen =
      tenLTB !== undefined ? String(tenLTB).trim() : existing.TenLTB;
    const nextMoTa =
      moTa !== undefined
        ? moTa
          ? String(moTa).trim()
          : null
        : existing.MoTa;
    const nextStatus =
      trangThai !== undefined && VALID_STATUSES.includes(trangThai)
        ? trangThai
        : existing.TrangThai;

    const [result] = await conn.execute(
      `UPDATE LoaiThongBao
       SET TenLTB = ?, MoTa = ?, TrangThai = ?
       WHERE MaLTB = ?`,
      [nextTen, nextMoTa, nextStatus, Number(maLTB)],
    );
    return result.affectedRows > 0;
  },

  async updateStatus(maLTB, trangThai, conn = db) {
    if (!VALID_STATUSES.includes(trangThai)) {
      throw new Error(`Trạng thái loại thông báo không hợp lệ: ${trangThai}`);
    }
    const [result] = await conn.execute(
      `UPDATE LoaiThongBao SET TrangThai = ? WHERE MaLTB = ?`,
      [trangThai, Number(maLTB)],
    );
    return result.affectedRows > 0;
  },

  // Safe Referential-Check Delete -> 409 Conflict
  // Chặn xóa nếu đã có ThongBao tham chiếu (gợi ý chuyển sang NgungHoatDong)
  async deleteSafe(maLTB) {
    const id = Number(maLTB);
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      const [rows] = await conn.execute(
        `SELECT MaLTB, TenLTB, TrangThai
         FROM LoaiThongBao
         WHERE MaLTB = ?
         FOR UPDATE`,
        [id],
      );
      const loai = rows[0];

      if (!loai) {
        await conn.rollback();
        return {
          deleted: false,
          statusCode: 404,
          code: "NOT_FOUND",
          message: "Không tìm thấy loại thông báo cần xóa.",
        };
      }

      const [refRows] = await conn.execute(
        `SELECT COUNT(*) AS cnt
         FROM ThongBao
         WHERE MaLTB = ?
         FOR UPDATE`,
        [id],
      );
      const usageCount = Number(refRows[0]?.cnt || 0);

      if (usageCount > 0) {
        await conn.rollback();
        return {
          deleted: false,
          statusCode: 409,
          code: "CONFLICT_IN_USE",
          message: `Không thể xóa loại thông báo "${loai.TenLTB}" vì đang được sử dụng bởi ${usageCount} thông báo. Vui lòng chuyển sang trạng thái Ngưng hoạt động (NgungHoatDong) thay vì xóa.`,
        };
      }

      const [delRes] = await conn.execute(
        `DELETE FROM LoaiThongBao WHERE MaLTB = ?`,
        [id],
      );

      await conn.commit();
      return {
        deleted: delRes.affectedRows > 0,
        statusCode: 200,
        data: loai,
      };
    } catch (error) {
      await conn.rollback();
      throw error;
    } finally {
      conn.release();
    }
  },
};

module.exports = LoaiThongBaoModel;