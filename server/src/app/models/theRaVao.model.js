// server/src/app/models/theRaVao.model.js
const db = require("../../database/db");

const VALID_CARD_STATUSES = ["HoatDong", "BiKhoa", "ThuHoi", "ChoCapLai"];
const USABLE_CARD_STATUSES = ["HoatDong", "BiKhoa", "ChoCapLai"];

const SELECT_CARD_COLUMNS = `
  MaThe,
  MaND,
  MaUIDHash,
  MaBiMatHash,
  DATE_FORMAT(NgayTao, '%Y-%m-%d') AS NgayTao,
  TrangThai,
  GhiChu
`;

const TheRaVaoModel = {
  VALID_CARD_STATUSES,
  USABLE_CARD_STATUSES,

  async findAll(conn = db) {
    const [rows] = await conn.execute(
      `SELECT ${SELECT_CARD_COLUMNS}
       FROM TheRaVao
       ORDER BY FIELD(TrangThai, 'ChoCapLai', 'HoatDong', 'BiKhoa', 'ThuHoi'), MaThe DESC`,
    );
    return rows;
  },

  async findById(maThe, conn = db) {
    const [rows] = await conn.execute(
      `SELECT ${SELECT_CARD_COLUMNS}
       FROM TheRaVao
       WHERE MaThe = ?
       LIMIT 1`,
      [Number(maThe)],
    );
    return rows[0] || null;
  },

  // Xác thực kép bằng MaUIDHash + MaBiMatHash khi ESP32 gửi yêu cầu quẹt thẻ
  async findByCredentials(maUIDHash, maBiMatHash, conn = db) {
    const [rows] = await conn.execute(
      `SELECT ${SELECT_CARD_COLUMNS}
       FROM TheRaVao
       WHERE MaUIDHash = ? AND MaBiMatHash = ?
       LIMIT 1`,
      [String(maUIDHash), String(maBiMatHash)],
    );
    return rows[0] || null;
  },

  async findByMaND(maND, conn = db) {
    const [rows] = await conn.execute(
      `SELECT ${SELECT_CARD_COLUMNS}
       FROM TheRaVao
       WHERE MaND = ?
       ORDER BY MaThe DESC`,
      [Number(maND)],
    );
    return rows;
  },

  // Chỉ lấy thẻ chưa bị ThuHoi (HoatDong / BiKhoa / ChoCapLai) của 1 người dùng
  async findUsableByMaND(maND, conn = db) {
    const [rows] = await conn.execute(
      `SELECT ${SELECT_CARD_COLUMNS}
       FROM TheRaVao
       WHERE MaND = ?
         AND TrangThai IN ('HoatDong', 'BiKhoa', 'ChoCapLai')
       ORDER BY MaThe DESC`,
      [Number(maND)],
    );
    return rows;
  },

  // Danh sách MaND hiện đang sở hữu thẻ chưa bị ThuHoi (dùng để lọc người chưa có thẻ)
  async findUsersWithUsableCard(conn = db) {
    const [rows] = await conn.execute(
      `SELECT DISTINCT MaND
       FROM TheRaVao
       WHERE TrangThai IN ('HoatDong', 'BiKhoa', 'ChoCapLai')`,
    );
    return rows.map((r) => Number(r.MaND));
  },

  // Lấy danh sách Quản lý & Chủ trọ đang hoạt động chưa có thẻ khả dụng
  async findActiveStaffWithoutUsableCard(
    { maKhuIds = null, includeChuTro = false } = {},
    conn = db,
  ) {
    const roles = includeChuTro ? ["ChuTro", "QuanLy"] : ["QuanLy"];
    const rolePlaceholders = roles.map(() => "?").join(",");

    let sql = `
      SELECT
        nd.MaND,
        nd.Quyen,
        tt.HoTen,
        tt.SDT
      FROM NguoiDung nd
      LEFT JOIN ThongTinCaNhan tt ON nd.MaND = tt.MaND
      WHERE nd.TrangThai = 'HoatDong'
        AND nd.Quyen IN (${rolePlaceholders})
        AND NOT EXISTS (
          SELECT 1
          FROM TheRaVao t
          WHERE t.MaND = nd.MaND
            AND t.TrangThai IN ('HoatDong', 'BiKhoa', 'ChoCapLai')
        )
    `;
    const params = [...roles];

    // Nếu không phải Chủ trọ (tức Quản lý gọi): chỉ lấy nhân sự phụ trách đúng phạm vi maKhuIds
    if (!includeChuTro && Array.isArray(maKhuIds) && maKhuIds.length > 0) {
      const cleanIds = maKhuIds
        .map((id) => Number(id))
        .filter((id) => Number.isInteger(id) && id > 0);
      if (cleanIds.length === 0) return [];
      sql += `
        AND EXISTS (
          SELECT 1
          FROM KhuTro kt
          WHERE kt.MaND = nd.MaND
            AND kt.MaKhu IN (${cleanIds.map(() => "?").join(",")})
        )
      `;
      params.push(...cleanIds);
    }

    sql += ` ORDER BY FIELD(nd.Quyen, 'ChuTro', 'QuanLy'), nd.MaND ASC`;
    const [rows] = await conn.execute(sql, params);
    return rows;
  },

  // Kiểm tra trùng phôi thẻ vật lý theo chỉ mục UNIQUE MaUIDHash
  async findByUidHash(maUIDHash, excludeMaThe = 0, conn = db) {
    const [rows] = await conn.execute(
      `SELECT MaThe, MaND, TrangThai
       FROM TheRaVao
       WHERE MaUIDHash = ? AND MaThe <> ?
       LIMIT 1`,
      [String(maUIDHash), Number(excludeMaThe) || 0],
    );
    return rows[0] || null;
  },

  async create(
    { maND, maUIDHash, maBiMatHash, trangThai = "HoatDong", ghiChu = null },
    conn = db,
  ) {
    const status = VALID_CARD_STATUSES.includes(trangThai)
      ? trangThai
      : "HoatDong";
    const [result] = await conn.execute(
      `INSERT INTO TheRaVao (MaND, MaUIDHash, MaBiMatHash, NgayTao, TrangThai, GhiChu)
       VALUES (?, ?, ?, CURDATE(), ?, ?)`,
      [
        Number(maND),
        String(maUIDHash),
        String(maBiMatHash),
        status,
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
        ghiChu ? String(ghiChu).trim() : null,
        Number(maThe),
      ],
    );
    return result.affectedRows > 0;
  },

  async updateStatus(maThe, trangThai, ghiChu = null, conn = db) {
    if (!VALID_CARD_STATUSES.includes(trangThai)) {
      throw new Error(`Trạng thái thẻ không hợp lệ: ${trangThai}`);
    }
    const note =
      ghiChu !== null && ghiChu !== undefined ? String(ghiChu).trim() : "";
    const [result] = await conn.execute(
      `UPDATE TheRaVao
       SET TrangThai = ?,
           GhiChu = CASE WHEN ? <> '' THEN ? ELSE GhiChu END
       WHERE MaThe = ?`,
      [trangThai, note, note, Number(maThe)],
    );
    return result.affectedRows > 0;
  },

  // Safe Referential-Check Delete -> 409 Conflict
  // Chặn nếu thẻ đang HoatDong / ChoCapLai hoặc đã phát sinh LichSuThe (gợi ý ThuHoi / BiKhoa)
  async deleteSafe(maThe) {
    const id = Number(maThe);
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      const [rows] = await conn.execute(
        `SELECT MaThe, MaND, TrangThai
         FROM TheRaVao
         WHERE MaThe = ?
         FOR UPDATE`,
        [id],
      );
      const card = rows[0];

      if (!card) {
        await conn.rollback();
        return {
          deleted: false,
          statusCode: 404,
          code: "NOT_FOUND",
          message: "Không tìm thấy thẻ ra vào cần xóa.",
        };
      }

      if (card.TrangThai === "HoatDong" || card.TrangThai === "ChoCapLai") {
        await conn.rollback();
        return {
          deleted: false,
          statusCode: 409,
          code: "CONFLICT_ACTIVE_CARD",
          message:
            "Không thể xóa thẻ đang Hoạt động hoặc Chờ cấp lại. Vui lòng chuyển thẻ sang trạng thái Bị khóa (BiKhoa) hoặc Thu hồi (ThuHoi) trước.",
        };
      }

      const [histRows] = await conn.execute(
        `SELECT COUNT(*) AS cnt
         FROM LichSuThe
         WHERE MaThe = ?
         FOR UPDATE`,
        [id],
      );
      const historyCount = Number(histRows[0]?.cnt || 0);

      if (historyCount > 0) {
        await conn.rollback();
        return {
          deleted: false,
          statusCode: 409,
          code: "CONFLICT_HAS_HISTORY",
          message: `Không thể xóa thẻ vì đã phát sinh ${historyCount} lượt quẹt trong lịch sử ra vào. Vui lòng giữ thẻ ở trạng thái Thu hồi (ThuHoi) hoặc Bị khóa (BiKhoa) để bảo toàn nhật ký an ninh.`,
        };
      }

      const [delRes] = await conn.execute(
        `DELETE FROM TheRaVao WHERE MaThe = ?`,
        [id],
      );

      await conn.commit();
      return {
        deleted: delRes.affectedRows > 0,
        statusCode: 200,
        data: card,
      };
    } catch (error) {
      await conn.rollback();
      throw error;
    } finally {
      conn.release();
    }
  },
};

module.exports = TheRaVaoModel;