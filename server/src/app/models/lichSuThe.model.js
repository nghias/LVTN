// server/src/app/models/lichSuThe.model.js
const db = require("../../database/db");

const DEFAULT_RETENTION_DAYS = Number(process.env.LICH_SU_RETENTION_DAYS) || 30;
const DEFAULT_MAX_ROWS = Number(process.env.LICH_SU_MAX_ROWS) || 5000;
const CLEANUP_INTERVAL_MS = 6 * 60 * 60 * 1000; // 6 giờ dọn tự động 1 lần

let lastCleanupAt = 0;
let cleanupRunning = false;
let schedulerStarted = false;

const LichSuTheModel = {
  async create(maThe) {
    const [result] = await db.query(
      `INSERT INTO LichSuThe (MaThe, NgayQuetThe, GioQuetThe)
       VALUES (?, CURDATE(), CURTIME())`,
      [maThe]
    );

    // Kích hoạt dọn ngầm (không chặn phản hồi mở cổng về ESP32)
    this.triggerCleanupIfNeeded();

    return result.insertId;
  },

  async findByMaTheList(maTheList, { tuNgay, denNgay, limit = 200 } = {}) {
    if (!maTheList || maTheList.length === 0) return [];
    const conditions = [`MaThe IN (${maTheList.map(() => "?").join(",")})`];
    const params = [...maTheList];

    if (tuNgay) {
      conditions.push(`NgayQuetThe >= ?`);
      params.push(tuNgay);
    }
    if (denNgay) {
      conditions.push(`NgayQuetThe <= ?`);
      params.push(denNgay);
    }

    params.push(Number(limit));

    const [rows] = await db.query(
      `SELECT MaLS, MaThe, NgayQuetThe, GioQuetThe
       FROM LichSuThe
       WHERE ${conditions.join(" AND ")}
       ORDER BY NgayQuetThe DESC, GioQuetThe DESC
       LIMIT ?`,
      params
    );
    return rows;
  },

  async deleteByMaThe(maThe) {
    const [result] = await db.query(
      `DELETE FROM LichSuThe WHERE MaThe = ?`,
      [maThe]
    );
    return result.affectedRows;
  },

  // Xóa lịch sử cũ hơn N ngày
  async deleteOlderThanDays(days = DEFAULT_RETENTION_DAYS) {
    const safeDays = Math.max(1, Number(days) || DEFAULT_RETENTION_DAYS);
    const [result] = await db.query(
      `DELETE FROM LichSuThe
       WHERE NgayQuetThe < DATE_SUB(CURDATE(), INTERVAL ? DAY)`,
      [safeDays]
    );
    return result.affectedRows || 0;
  },

  // Giữ lại tối đa maxRows bản ghi mới nhất (tránh tràn DB nếu tần suất quẹt cao)
  async trimExcessRows(maxRows = DEFAULT_MAX_ROWS) {
    const safeMax = Math.max(100, Number(maxRows) || DEFAULT_MAX_ROWS);
    const [rows] = await db.query(
      `SELECT MaLS
       FROM LichSuThe
       ORDER BY MaLS DESC
       LIMIT 1 OFFSET ?`,
      [safeMax - 1]
    );

    if (!rows || rows.length === 0) return 0;

    const cutoffMaLS = rows[0].MaLS;
    const [result] = await db.query(
      `DELETE FROM LichSuThe WHERE MaLS < ?`,
      [cutoffMaLS]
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
          `[LichSuThe AutoCleanup] Da xoa ${deletedByAge} dong qua ${retentionDays} ngay va ${deletedByCap} dong vuot nguong ${maxRows}.`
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

    // Chạy 1 lần sau khi server khởi động 30 giây, sau đó lặp mỗi 6 giờ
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