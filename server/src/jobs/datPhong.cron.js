// server/src/jobs/datPhong.cron.js
const cron = require("node-cron");
const DatPhongModel = require("../app/models/datPhong.model");
const MailUtil = require("../utils/mail.util");
const { emitThongBaoMoi, getIO } = require("../services/socket.service");

let isRunning = false;
let scheduledTask = null;

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function formatVND(amount) {
  return `${Math.round(Number(amount || 0)).toLocaleString("vi-VN")}đ`;
}

function formatDateTimeVN(raw) {
  if (!raw) return "";
  if (typeof raw === "string") {
    const match = raw
      .trim()
      .match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/);
    if (match && !/[zZ]|[+-]\d{2}:?\d{2}$/.test(raw)) {
      const [, yyyy, mm, dd, hh, min] = match;
      return `${hh}:${min} ${dd}/${mm}/${yyyy}`;
    }
  }
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return String(raw);
  return d.toLocaleString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "Asia/Ho_Chi_Minh",
  });
}

function isValidEmail(value) {
  return EMAIL_REGEX.test(String(value || "").trim());
}

/**
 * Hàm quét & xử lý các đơn đặt phòng quá hạn (QR quá 15p & đơn giữ phòng quá hạn 7 ngày)
 */
async function runDatPhongCleanup(io = null) {
  if (isRunning) {
    console.log("[DatPhong Cron] Lượt quét trước đang chạy, bỏ qua lượt này.");
    return null;
  }

  isRunning = true;
  try {
    const result = (await DatPhongModel.processExpiredBookings()) || {};
    const cancelledQrCount = Number(result.cancelledQrCount || 0);
    // Hỗ trợ cả 2 tên key (expiredHoldList hoặc expiredHoldRows) tránh lỗi undefined.length
    const expiredList = Array.isArray(result.expiredHoldList)
      ? result.expiredHoldList
      : Array.isArray(result.expiredHoldRows)
        ? result.expiredHoldRows
        : [];

    if (cancelledQrCount > 0 || expiredList.length > 0) {
      console.log(
        `[DatPhong Cron] Đã hủy ${cancelledQrCount} đơn QR quá hạn 15p | Chuyển quá hạn giữ phòng (chờ hoàn cọc) & mở lại phòng trống cho ${expiredList.length} đơn.`,
      );
    }

    const activeIO = io || (typeof getIO === "function" ? getIO() : null);

    for (const item of expiredList) {
      const formattedDeadline = formatDateTimeVN(item.ThoiGianHetHanGiu);

      // 1. Tạo thông báo nội bộ (MaLTB = 6) gửi trực tiếp cho Quản lý khu + Chủ trọ
      try {
        const tieuDe = `[Quá hạn 7 ngày - Chờ xác nhận] Phòng ${item.TenPhong} - ${item.TenKhu} (${item.MaTraCuu})`;
        const noiDung = `Đơn đặt cọc ${item.MaTraCuu} của khách ${item.HoTenKhach} (SĐT: ${
          item.SDT || "—"
        }, cọc ${formatVND(item.SoTienCoc)}) cho phòng ${item.TenPhong} (${
          item.TenKhu
        }) đã quá thời hạn giữ phòng 7 ngày${
          formattedDeadline ? ` lúc ${formattedDeadline}` : ""
        }. Hệ thống đã mở lại phòng về trạng thái Trống. Vui lòng vào mục Quản lý Đặt phòng để bấm "Xác nhận mất cọc" (nếu khách không đến xem) hoặc "Hoàn cọc — Không đến xem" (nếu khách yêu cầu hoàn cọc).`;
        let maTB = null;
        let dsNguoiNhan = Array.from(
          new Set([1, ...(item.MaQuanLyKhu ? [Number(item.MaQuanLyKhu)] : [])]),
        );

        if (typeof DatPhongModel.createBookingNotification === "function") {
          const noti = await DatPhongModel.createBookingNotification({
            maLTB: 6,
            maQuanLyKhu: item.MaQuanLyKhu,
            tieuDe,
            noiDung,
          });
          maTB = noti?.maTB ?? noti;
          if (Array.isArray(noti?.dsNguoiNhan) && noti.dsNguoiNhan.length > 0) {
            dsNguoiNhan = noti.dsNguoiNhan;
          }
        } else if (
          typeof DatPhongModel.createInternalNotification === "function"
        ) {
          maTB = await DatPhongModel.createInternalNotification({
            maLTB: 6,
            maQuanLyKhu: item.MaQuanLyKhu,
            tieuDe,
            noiDung,
          });
        }

        // 2. Đẩy thông báo realtime qua Socket.io cho Quản lý khu & Chủ trọ
        if (maTB && dsNguoiNhan.length > 0) {
          const socketPayload = {
            MaTB: maTB,
            MaTBGoc: null,
            NDGui: 1,
            TenNguoiGui: "Hệ thống Đặt cọc tự động",
            QuyenNguoiGui: "ChuTro",
            MaLTB: 6,
            TenLTB: "Đặt cọc giữ phòng",
            TieuDe: tieuDe,
            NoiDung: noiDung,
            NgayGui: new Date().toISOString(),
            TrangThai: "ChuaDoc",
          };

          if (typeof emitThongBaoMoi === "function") {
            emitThongBaoMoi(dsNguoiNhan, socketPayload);
          } else if (activeIO) {
            dsNguoiNhan.forEach((ndId) => {
              activeIO
                .to(`user_${ndId}`)
                .emit("NEW_NOTIFICATION", socketPayload);
              activeIO.to(`user_${ndId}`).emit("thong_bao_moi", socketPayload);
            });
          }
        }
      } catch (notiErr) {
        console.error(
          `[DatPhong Cron] Lỗi gửi thông báo nội bộ cho ${item.MaTraCuu}:`,
          notiErr.message,
        );
      }

      // 3. Gửi Email thông báo quá hạn + hướng dẫn liên hệ quản lý nhận lại 100% cọc cho khách
      if (
        isValidEmail(item.Email) &&
        typeof MailUtil.sendBookingExpiredEmail === "function"
      ) {
        try {
          await MailUtil.sendBookingExpiredEmail(item);
        } catch (mailErr) {
          console.error(
            `[DatPhong Cron] Lỗi gửi email quá hạn cho khách (${item.MaTraCuu}):`,
            mailErr.message,
          );
        }
      }

      // 4. Gửi thêm Email nhắc việc cho Quản lý khu phụ trách phòng đó
      if (
        isValidEmail(item.EmailQuanLy) &&
        typeof MailUtil.sendManagerBookingExpiredEmail === "function"
      ) {
        try {
          await MailUtil.sendManagerBookingExpiredEmail(item);
        } catch (mailErr) {
          console.error(
            `[DatPhong Cron] Lỗi gửi email nhắc Quản lý khu (${item.MaTraCuu}):`,
            mailErr.message,
          );
        }
      }
    }

    return { cancelledQrCount, expiredHoldCount: expiredList.length };
  } catch (error) {
    console.error("[DatPhong Cron] Lỗi khi quét đơn đặt phòng quá hạn:", error);
    return null;
  } finally {
    isRunning = false;
  }
}

function startDatPhongCron(io = null) {
  if (scheduledTask) {
    return scheduledTask;
  }

  const cronExpr = process.env.BOOKING_CRON_EXPR || "*/1 * * * *";

  scheduledTask = cron.schedule(
    cronExpr,
    () => {
      runDatPhongCleanup(io);
    },
    { timezone: "Asia/Ho_Chi_Minh" },
  );

  // Quét bù 1 lần sau khi server khởi động 10 giây
  setTimeout(() => {
    runDatPhongCleanup(io);
  }, 10000);

  console.log(
    `[DatPhong Cron] Đã khởi động tác vụ tự động (lịch: ${cronExpr}).`,
  );
  return scheduledTask;
}

module.exports = {
  startDatPhongCron,
  runDatPhongCleanup,
};
