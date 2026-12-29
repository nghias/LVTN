// server/src/app/models/theRaVao.model.js
const db = require("../../database/db");

const TheRaVaoModel = {
  async findAll(conn = db) {
    const [rows] = await conn.execute(
      `SELECT
         MaThe,
         MaND,
         MaKhu,
         MaUIDHash,
         MaBiMatHash,
         DATE_FORMAT(NgayTao, '%Y-%m-%d') AS NgayTao,
         TrangThai,
         GhiChu
       FROM TheRaVao
       ORDER BY FIELD(TrangThai, 'ChoCapLai', 'HoatDong', 'BiKhoa', 'ThuHoi'), MaThe DESC`,
    );
    return rows;
  },

  async findById(maThe, conn = db) {
    const [rows] = await conn.execute(
      `SELECT
         MaThe,
         MaND,
         MaKhu,
         MaUIDHash,
         MaBiMatHash,
         DATE_FORMAT(NgayTao, '%Y-%m-%d') AS NgayTao,
         TrangThai,
         GhiChu
       FROM TheRaVao
       WHERE MaThe = ?
       LIMIT 1`,
      [Number(maThe)],
    );
    return rows[0] || null;
  },

  async findByCredentials(maUIDHash, maBiMatHash, conn = db) {
    const [rows] = await conn.execute(
      `SELECT
         MaThe,
         MaND,
         MaKhu,
         MaUIDHash,
         MaBiMatHash,
         DATE_FORMAT(NgayTao, '%Y-%m-%d') AS NgayTao,
         TrangThai,
         GhiChu
       FROM TheRaVao
       WHERE MaUIDHash = ? AND MaBiMatHash = ?
       LIMIT 1`,
      [String(maUIDHash), String(maBiMatHash)],
    );
    return rows[0] || null;
  },

  async findByUidHash(maUIDHash, excludeMaThe = 0, conn = db) {
    const [rows] = await conn.execute(
      `SELECT
         MaThe,
         MaND,
         MaKhu,
         MaUIDHash,
         MaBiMatHash,
         DATE_FORMAT(NgayTao, '%Y-%m-%d') AS NgayTao,
         TrangThai,
         GhiChu
       FROM TheRaVao
       WHERE MaUIDHash = ? AND MaThe <> ?
       LIMIT 1`,
      [String(maUIDHash), Number(excludeMaThe) || 0],
    );
    return rows[0] || null;
  },

  async findByMaND(maND, conn = db) {
    const [rows] = await conn.execute(
      `SELECT
         MaThe,
         MaND,
         MaKhu,
         MaUIDHash,
         MaBiMatHash,
         DATE_FORMAT(NgayTao, '%Y-%m-%d') AS NgayTao,
         TrangThai,
         GhiChu
       FROM TheRaVao
       WHERE MaND = ?
       ORDER BY FIELD(TrangThai, 'HoatDong', 'ChoCapLai', 'BiKhoa', 'ThuHoi'), MaThe DESC`,
      [Number(maND)],
    );
    return rows;
  },

  // Trả về các thẻ còn khả dụng / chưa thu hồi của một người dùng
  async findUsableByMaND(maND, conn = db) {
    const [rows] = await conn.execute(
      `SELECT
         MaThe,
         MaND,
         MaKhu,
         MaUIDHash,
         MaBiMatHash,
         DATE_FORMAT(NgayTao, '%Y-%m-%d') AS NgayTao,
         TrangThai,
         GhiChu
       FROM TheRaVao
       WHERE MaND = ? AND TrangThai <> 'ThuHoi'
       ORDER BY FIELD(TrangThai, 'HoatDong', 'ChoCapLai', 'BiKhoa'), MaThe DESC`,
      [Number(maND)],
    );
    return rows;
  },

  async findUsersWithUsableCard(conn = db) {
    const [rows] = await conn.execute(
      `SELECT DISTINCT MaND
       FROM TheRaVao
       WHERE TrangThai <> 'ThuHoi'`,
    );
    return rows.map((r) => Number(r.MaND));
  },

  async findActiveStaffWithoutUsableCard(
    { maKhuIds = [], includeChuTro = false } = {},
    conn = db,
  ) {
    if (includeChuTro) {
      const [rows] = await conn.execute(
        `SELECT nd.MaND, nd.Quyen
         FROM NguoiDung nd
         WHERE nd.TrangThai = 'HoatDong'
           AND nd.Quyen IN ('ChuTro', 'QuanLy')
           AND NOT EXISTS (
             SELECT 1
             FROM TheRaVao t
             WHERE t.MaND = nd.MaND AND t.TrangThai <> 'ThuHoi'
           )
         ORDER BY FIELD(nd.Quyen, 'ChuTro', 'QuanLy'), nd.MaND ASC`,
      );
      return rows;
    }

    const cleanIds = [
      ...new Set(
        (Array.isArray(maKhuIds) ? maKhuIds : [])
          .map((id) => Number(id))
          .filter((id) => Number.isInteger(id) && id > 0),
      ),
    ];
    if (cleanIds.length === 0) return [];

    const placeholders = cleanIds.map(() => "?").join(",");
    const [rows] = await conn.execute(
      `SELECT DISTINCT nd.MaND, nd.Quyen
       FROM NguoiDung nd
       INNER JOIN KhuTro kt ON kt.MaND = nd.MaND
       WHERE nd.TrangThai = 'HoatDong'
         AND nd.Quyen = 'QuanLy'
         AND kt.MaKhu IN (${placeholders})
         AND NOT EXISTS (
           SELECT 1
           FROM TheRaVao t
           WHERE t.MaND = nd.MaND AND t.TrangThai <> 'ThuHoi'
         )
       ORDER BY nd.MaND ASC`,
      cleanIds,
    );
    return rows;
  },

  async create(
    {
      maND,
      maKhu = null,
      maUIDHash,
      maBiMatHash,
      trangThai = "HoatDong",
      ghiChu = null,
    },
    conn = db,
  ) {
    const cleanMaKhu =
      maKhu != null && Number(maKhu) > 0 ? Number(maKhu) : null;
    const [result] = await conn.execute(
      `INSERT INTO TheRaVao (MaND, MaKhu, MaUIDHash, MaBiMatHash, NgayTao, TrangThai, GhiChu)
       VALUES (?, ?, ?, ?, CURDATE(), ?, ?)`,
      [
        Number(maND),
        cleanMaKhu,
        String(maUIDHash),
        String(maBiMatHash),
        String(trangThai || "HoatDong").trim(),
        ghiChu ? String(ghiChu).trim() : null,
      ],
    );
    return result.insertId;
  },

  async reissueById(
    maThe,
    { maUIDHash, maBiMatHash, ghiChu = null },
    conn = db,
  ) {
    const [result] = await conn.execute(
      `UPDATE TheRaVao
       SET MaUIDHash = ?,
           MaBiMatHash = ?,
           NgayTao = CURDATE(),
           TrangThai = 'HoatDong',
           GhiChu = ?
       WHERE MaThe = ?`,
      [
        String(maUIDHash),
        String(maBiMatHash),
        ghiChu ? String(ghiChu).trim() : "Cấp lại mã thẻ mới",
        Number(maThe),
      ],
    );
    return result.affectedRows > 0;
  },

  async updateStatus(maThe, trangThai, ghiChu = null, conn = db) {
    const cleanNote = ghiChu != null ? String(ghiChu).trim() : "";
    const [result] = await conn.execute(
      `UPDATE TheRaVao
       SET TrangThai = ?,
           GhiChu = CASE
             WHEN ? <> '' THEN ?
             ELSE GhiChu
           END
       WHERE MaThe = ?`,
      [String(trangThai).trim(), cleanNote, cleanNote, Number(maThe)],
    );
    return result.affectedRows > 0;
  },

  // Gỡ liên kết MaThe trên LichSuThe (SET MaThe = NULL) trước khi xóa TheRaVao,
  // đồng thời giữ nguyên tên + phòng người dùng trong LyDo để lịch sử không bị thành "Thẻ không xác định"
  async detachLogsForCard(
    maThe,
    { actorName = "", actorDisplay = "" } = {},
    conn = db,
  ) {
    const id = Number(maThe);
    const name = String(actorName || "").trim();
    const display = String(actorDisplay || name).trim();

    if (display) {
      await conn.execute(
        `UPDATE LichSuThe
         SET MaThe = NULL,
             LyDo = CASE
               WHEN LyDo IS NULL OR TRIM(LyDo) = '' THEN CONCAT('Quẹt thẻ từ - ', ?)
               WHEN ? <> '' AND LOCATE(?, LyDo) = 0 THEN LEFT(CONCAT(LyDo, ' - ', ?), 255)
               ELSE LyDo
             END
         WHERE MaThe = ?`,
        [display, name, name, display, id],
      );
    } else {
      await conn.execute(
        `UPDATE LichSuThe SET MaThe = NULL WHERE MaThe = ?`,
        [id],
      );
    }
  },

  // Cấp mới / Cấp lại mã mới trong cùng Transaction:
  // - Cho phép ghi đè mã bí mật mới lên chính thẻ đã ghi (REISSUE)
  // - Cho phép tái sử dụng phôi thẻ cũ đã Thu hồi / Bị khóa bằng cách giải phóng MaUIDHash cũ
  async replaceOrReissueCard({
    mode,
    maThe = null,
    maND,
    maKhu = null,
    maUIDHash,
    maBiMatHash,
    ghiChu = null,
    dupCardId = null,
    dupActorMeta = {},
  }) {
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      if (dupCardId && Number(dupCardId) !== Number(maThe || 0)) {
        await this.detachLogsForCard(dupCardId, dupActorMeta, conn);
        await conn.execute(`DELETE FROM TheRaVao WHERE MaThe = ?`, [
          Number(dupCardId),
        ]);
      }

      let finalMaThe = maThe ? Number(maThe) : null;
      const cleanMaKhu =
        maKhu != null && Number(maKhu) > 0 ? Number(maKhu) : null;

      if (mode === "NEW") {
        const [result] = await conn.execute(
          `INSERT INTO TheRaVao (MaND, MaKhu, MaUIDHash, MaBiMatHash, NgayTao, TrangThai, GhiChu)
           VALUES (?, ?, ?, ?, CURDATE(), 'HoatDong', ?)`,
          [
            Number(maND),
            cleanMaKhu,
            String(maUIDHash),
            String(maBiMatHash),
            ghiChu ? String(ghiChu).trim() : "Cấp thẻ mới",
          ],
        );
        finalMaThe = result.insertId;
      } else {
        await conn.execute(
          `UPDATE TheRaVao
           SET MaUIDHash = ?,
               MaBiMatHash = ?,
               NgayTao = CURDATE(),
               TrangThai = 'HoatDong',
               GhiChu = ?
           WHERE MaThe = ?`,
          [
            String(maUIDHash),
            String(maBiMatHash),
            ghiChu ? String(ghiChu).trim() : "Cấp lại mã thẻ mới",
            finalMaThe,
          ],
        );
      }

      await conn.commit();
      return finalMaThe;
    } catch (error) {
      await conn.rollback();
      throw error;
    } finally {
      conn.release();
    }
  },

  // Cho phép xóa thẻ khỏi CSDL ngay khi thẻ đã ở trạng thái ThuHoi (kể cả đã có lịch sử quẹt)
  // hoặc thẻ BiKhoa chưa phát sinh lượt quẹt nào
  async deleteSafe(maThe, actorMeta = {}) {
    const id = Number(maThe);
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      const [rows] = await conn.execute(
        `SELECT MaThe, MaND, TrangThai FROM TheRaVao WHERE MaThe = ? FOR UPDATE`,
        [id],
      );
      const card = rows[0];
      if (!card) {
        await conn.rollback();
        return {
          deleted: false,
          statusCode: 404,
          code: "NOT_FOUND",
          message: "Không tìm thấy thẻ cần xóa.",
        };
      }

      const [[countRow]] = await conn.execute(
        `SELECT COUNT(*) AS total FROM LichSuThe WHERE MaThe = ?`,
        [id],
      );
      const scanCount = Number(countRow?.total || 0);

      const canDelete =
        card.TrangThai === "ThuHoi" ||
        (card.TrangThai === "BiKhoa" && scanCount === 0);

      if (!canDelete) {
        await conn.rollback();
        return {
          deleted: false,
          statusCode: 409,
          code: "CONFLICT_CARD_NOT_REVOKED",
          message:
            card.TrangThai === "BiKhoa"
              ? "Thẻ đã phát sinh lịch sử quẹt. Vui lòng bấm Thu hồi thẻ trước khi xóa khỏi cơ sở dữ liệu."
              : "Vui lòng bấm Thu hồi thẻ trước khi xóa khỏi cơ sở dữ liệu.",
        };
      }

      if (scanCount > 0) {
        await this.detachLogsForCard(id, actorMeta, conn);
      }

      const [result] = await conn.execute(
        `DELETE FROM TheRaVao WHERE MaThe = ?`,
        [id],
      );

      await conn.commit();
      return { deleted: result.affectedRows > 0 };
    } catch (error) {
      await conn.rollback();
      throw error;
    } finally {
      conn.release();
    }
  },

  async deleteById(maThe, conn = db) {
    const [result] = await conn.execute(
      `DELETE FROM TheRaVao WHERE MaThe = ?`,
      [Number(maThe)],
    );
    return result.affectedRows > 0;
  },
};

module.exports = TheRaVaoModel;