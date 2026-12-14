// server/src/app/models/lichSuThe.model.js
const db = require("../../database/db");

const DEFAULT_RETENTION_DAYS = Number(process.env.LICH_SU_RETENTION_DAYS) || 30;
const DEFAULT_MAX_ROWS = Number(process.env.LICH_SU_MAX_ROWS) || 5000;
const CLEANUP_INTERVAL_MS = 6 * 60 * 60 * 1000; // 6 giờ dọn tự động 1 lần

let lastCleanupAt = 0;
let cleanupRunning = false;
let schedulerStarted = false;

const LichSuTheModel = {
  async create(payload, conn = db) {
    // Hỗ trợ gọi bằng object { maThe, maKhu, phuongThuc, ketQua, lyDo }
    const isObj = payload && typeof payload === "object";
    const maThe = isObj
      ? payload.maThe != null
        ? Number(payload.maThe)
        : null
      : Number(payload);
    const maKhu = isObj ? Number(payload.maKhu) : null;
    const phuongThuc = isObj ? payload.phuongThuc || "RFID" : "RFID";
    const ketQua = isObj ? payload.ketQua || "ThanhCong" : "ThanhCong";
    const lyDo = isObj && payload.lyDo ? String(payload.lyDo).trim() : null;

    if (!Number.isInteger(maKhu) || maKhu <= 0) {
      throw new Error("Thiếu MaKhu hợp lệ khi ghi LichSuThe.");
    }

    const [result] = await conn.execute(
      `INSERT INTO LichSuThe (MaThe, MaKhu, ThoiGianQuet, PhuongThuc, KetQua, LyDo)
       VALUES (?, ?, NOW(), ?, ?, ?)`,
      [maThe, maKhu, phuongThuc, ketQua, lyDo],
    );

    // Kích hoạt dọn ngầm (không chặn phản hồi mở cổng về ESP32)
    this.triggerCleanupIfNeeded();

    return result.insertId;
  },

  async countByMaThe(maThe, conn = db) {
    const [rows] = await conn.execute(
      `SELECT COUNT(*) AS total FROM LichSuThe WHERE MaThe = ?`,
      [Number(maThe)],
    );
    return Number(rows[0]?.total || 0);
  },

  // Trả ThoiGianQuet (cột V2-Clean) kèm alias NgayQuetThe & GioQuetThe để tương thích UI
  async findByMaTheList(maTheList, { tuNgay, denNgay, limit = 200 } = {}) {
    const cleanIds = [
      ...new Set(
        (Array.isArray(maTheList) ? maTheList : [])
          .map((id) => Number(id))
          .filter((id) => Number.isInteger(id) && id > 0),
      ),
    ];
    if (cleanIds.length === 0) return [];

    const conditions = [`MaThe IN (${cleanIds.map(() => "?").join(",")})`];
    const params = [...cleanIds];

    if (tuNgay && String(tuNgay).trim() !== "") {
      conditions.push(`ThoiGianQuet >= CONCAT(?, ' 00:00:00')`);
      params.push(String(tuNgay).trim());
    }
    if (denNgay && String(denNgay).trim() !== "") {
      conditions.push(`ThoiGianQuet <= CONCAT(?, ' 23:59:59')`);
      params.push(String(denNgay).trim());
    }

    const safeLimit = Math.min(1000, Math.max(1, Number(limit) || 200));

    const [rows] = await db.execute(
      `SELECT
         MaLS,
         MaThe,
         DATE_FORMAT(ThoiGianQuet, '%Y-%m-%d %H:%i:%s') AS ThoiGianQuet,
         DATE_FORMAT(ThoiGianQuet, '%Y-%m-%d') AS NgayQuetThe,
         DATE_FORMAT(ThoiGianQuet, '%H:%i:%s') AS GioQuetThe
       FROM LichSuThe
       WHERE ${conditions.join(" AND ")}
       ORDER BY ThoiGianQuet DESC, MaLS DESC
       LIMIT ${safeLimit}`,
      params,
    );
    return rows;
  },

  // Dọn lớp 1: Xóa lịch sử cũ hơn N ngày
  async deleteOlderThanDays(days = DEFAULT_RETENTION_DAYS) {
    const safeDays = Math.max(1, Number(days) || DEFAULT_RETENTION_DAYS);
    const [result] = await db.execute(
      `DELETE FROM LichSuThe
       WHERE ThoiGianQuet < DATE_SUB(NOW(), INTERVAL ? DAY)`,
      [safeDays],
    );
    return result.affectedRows || 0;
  },

  // Dọn lớp 2: Giữ lại tối đa maxRows bản ghi mới nhất
  async trimExcessRows(maxRows = DEFAULT_MAX_ROWS) {
    const safeMax = Math.max(100, Number(maxRows) || DEFAULT_MAX_ROWS);
    const safeOffset = safeMax - 1;
    const [rows] = await db.execute(
      `SELECT MaLS
       FROM LichSuThe
       ORDER BY MaLS DESC
       LIMIT 1 OFFSET ${safeOffset}`,
    );

    if (!rows || rows.length === 0) return 0;

    const cutoffMaLS = Number(rows[0].MaLS);
    const [result] = await db.execute(
      `DELETE FROM LichSuThe WHERE MaLS < ?`,
      [cutoffMaLS],
    );
    return result.affectedRows || 0;
  },

  async cleanupOldLogs({
    retentionDays = DEFAULT_RETENTION_DAYS,
    maxRows = DEFAULT_MAX_ROWS,
  } = {}) {
    if (cleanupRunning) return { deletedByAge: 0, deletedByCap: 0 };

    cleanupRunning = true;
    try {
      const deletedByAge = await this.deleteOlderThanDays(retentionDays);
      const deletedByCap = await this.trimExcessRows(maxRows);
      lastCleanupAt = Date.now();

      if (deletedByAge > 0 || deletedByCap > 0) {
        console.log(
          `[LichSuThe AutoCleanup] Da xoa ${deletedByAge} dong qua${retentionDays} ngay va ${deletedByCap} dong vuot nguong${maxRows}.`,
        );
      }
      return { deletedByAge, deletedByCap };
    } catch (error) {
      console.error("[LichSuThe AutoCleanup] Loi:", error.message);
      return { deletedByAge: 0, deletedByCap: 0 };
    } finally {
      cleanupRunning = false;
    }
  },

  triggerCleanupIfNeeded() {
    if (Date.now() - lastCleanupAt < CLEANUP_INTERVAL_MS || cleanupRunning) {
      return;
    }
    setImmediate(() => {
      this.cleanupOldLogs().catch(() => {});
    });
  },

  startAutoCleanupScheduler() {
    if (schedulerStarted) return;
    schedulerStarted = true;

    const initialTimer = setTimeout(() => {
      this.cleanupOldLogs().catch(() => {});
    }, 30 * 1000);
    if (initialTimer.unref) initialTimer.unref();

    const intervalTimer = setInterval(() => {
      this.cleanupOldLogs().catch(() => {});
    }, CLEANUP_INTERVAL_MS);
    if (intervalTimer.unref) intervalTimer.unref();
  },
};

module.exports = LichSuTheModel;