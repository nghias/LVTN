// server/src/services/theRaVao.service.js
const crypto = require("crypto");
const db = require("../database/db");
const TheRaVaoModel = require("../app/models/theRaVao.model");
const LichSuTheModel = require("../app/models/lichSuThe.model");
const KhuTroModel = require("../app/models/khuTro.model");
const ThongBaoModel = require("../app/models/thongBao.model");
const { emitThongBaoMoi } = require("./socket.service");
const { getTodayVN, isMemberMovedOut } = require("../utils/tamTru.util");
const {
  decryptAES,
  comparePassword,
  hashAccessCode,
  isBcryptHash,
} = require("../utils/crypto.util");

if (typeof LichSuTheModel.startAutoCleanupScheduler === "function") {
  LichSuTheModel.startAutoCleanupScheduler();
}

const WRITE_SESSION_TTL_MS = 60000;
const activeSessionByKhu = new Map();
const sessionById = new Map();

const REMOTE_OPEN_TTL_MS = 25000;
const pendingDoorOpenByKhu = new Map();

const SECURITY_ALERT_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_SECURITY_ALERTS = 100;
const recentSecurityAlerts = [];

function createServiceError(message, statusCode = 400, code = null) {
  const err = new Error(message);
  err.statusCode = statusCode;
  if (code) err.code = code;
  return err;
}

function taoMaBiMat(maKhu) {
  const rand = crypto.randomBytes(5).toString("hex").toUpperCase();
  return `K${maKhu}_${rand}`.slice(0, 16);
}

function safeDecrypt(value) {
  if (!value) return null;
  const str = String(value).trim();
  if (!str.includes(":")) return str;
  try {
    return decryptAES(str) || str;
  } catch {
    return str;
  }
}

function toAsciiOLED(text = "") {
  return String(text)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .replace(/[^\x20-\x7E]/g, "")
    .trim()
    .slice(0, 15);
}

function enqueueRemoteDoorOpen(maKhu, payload) {
  const khuId = Number(maKhu);
  const queue = pendingDoorOpenByKhu.get(khuId) || [];
  queue.push({
    ...payload,
    tenPhongAscii: toAsciiOLED(payload.tenPhong || payload.hoTen || "NFC"),
    createdAt: Date.now(),
  });
  if (queue.length > 5) queue.shift();
  pendingDoorOpenByKhu.set(khuId, queue);
}

function dequeueRemoteDoorOpen(maKhu) {
  const khuId = Number(maKhu);
  const queue = pendingDoorOpenByKhu.get(khuId);
  if (!queue || queue.length === 0) return null;

  const now = Date.now();
  while (queue.length > 0) {
    const cmd = queue.shift();
    if (now - cmd.createdAt <= REMOTE_OPEN_TTL_MS) {
      if (queue.length === 0) pendingDoorOpenByKhu.delete(khuId);
      return cmd;
    }
  }
  pendingDoorOpenByKhu.delete(khuId);
  return null;
}

function cleanupExpiredAlerts() {
  const now = Date.now();
  for (let i = recentSecurityAlerts.length - 1; i >= 0; i--) {
    if (now - recentSecurityAlerts[i].createdAtMs > SECURITY_ALERT_TTL_MS) {
      recentSecurityAlerts.splice(i, 1);
    }
  }
}

function cleanupExpiredSessions() {
  const now = Date.now();
  for (const [sid, session] of sessionById.entries()) {
    if (session.status === "WAITING" && now > session.expiresAt) {
      session.status = "EXPIRED";
      if (activeSessionByKhu.get(session.maKhu) === sid) {
        activeSessionByKhu.delete(session.maKhu);
      }
    }
    if (session.status !== "WAITING" && now - session.updatedAt > 10 * 60 * 1000) {
      sessionById.delete(sid);
    }
  }

  for (const [maKhu, queue] of pendingDoorOpenByKhu.entries()) {
    const valid = queue.filter((cmd) => now - cmd.createdAt <= REMOTE_OPEN_TTL_MS);
    if (valid.length === 0) pendingDoorOpenByKhu.delete(maKhu);
    else pendingDoorOpenByKhu.set(maKhu, valid);
  }

  cleanupExpiredAlerts();
}

const getUserId = (user) => Number(user?.MaND ?? user?.maND);
const getUserRole = (user) => user?.Quyen ?? user?.quyen ?? user?.vaiTro;
const isChuTro = (user) => getUserRole(user) === "ChuTro";
const isQuanLy = (user) => getUserRole(user) === "QuanLy";

async function loadReferenceData() {
  const todayVN = getTodayVN();

  const [
    [khuTros],
    [phongs],
    [hopDongs],
    [cthdts],
    [thongTinCaNhans],
    [nguoiDungs],
  ] = await Promise.all([
    db.execute(`SELECT MaKhu, TenKhu, MaND, MaMoCua FROM KhuTro ORDER BY MaKhu ASC`),
    db.execute(`SELECT MaPhong, TenPhong, MaKhu FROM Phong`),
    db.execute(
      `SELECT MaHDT, MaPhong, TrangThai,
              DATE_FORMAT(NgayBD, '%Y-%m-%d') AS NgayBD,
              DATE_FORMAT(NgayKT, '%Y-%m-%d') AS NgayKT
       FROM HopDongThue
       ORDER BY MaHDT DESC`,
    ),
    db.execute(
      `SELECT MaHDT, MaND, DATE_FORMAT(NgayDi, '%Y-%m-%d') AS NgayDi
       FROM ChiTietHopDongThue
       ORDER BY MaHDT DESC`,
    ),
    db.execute(`SELECT MaND, HoTen, SDT FROM ThongTinCaNhan`),
    db.execute(`SELECT MaND, Quyen FROM NguoiDung`),
  ]);

  const khuMap = new Map(khuTros.map((k) => [Number(k.MaKhu), k]));
  const phongMap = new Map(phongs.map((p) => [Number(p.MaPhong), p]));
  const profileMap = new Map(thongTinCaNhans.map((t) => [Number(t.MaND), t]));
  const roleMap = new Map(nguoiDungs.map((u) => [Number(u.MaND), u.Quyen]));
  const hdMap = new Map(hopDongs.map((h) => [Number(h.MaHDT), h]));

  const activeHdIds = new Set(
    hopDongs
      .filter(
        (h) =>
          ["ConHieuLuc", "HieuLuc", "DangHieuLuc"].includes(h.TrangThai) &&
          (!h.NgayKT || h.NgayKT >= todayVN),
      )
      .map((h) => Number(h.MaHDT)),
  );

  const activeRentalByMaND = new Map();
  const lastRentalByMaND = new Map();

  for (const ct of cthdts) {
    const maHDT = Number(ct.MaHDT);
    const maND = Number(ct.MaND);
    const hd = hdMap.get(maHDT);
    const phong = hd ? phongMap.get(Number(hd.MaPhong)) : null;
    const khu = phong ? khuMap.get(Number(phong.MaKhu)) : null;
    if (!phong || !khu) continue;

    const rentalInfo = {
      MaHDT: maHDT,
      MaPhong: Number(phong.MaPhong),
      TenPhong: phong.TenPhong,
      MaKhu: Number(khu.MaKhu),
      TenKhu: khu.TenKhu,
    };

    if (!lastRentalByMaND.has(maND)) {
      lastRentalByMaND.set(maND, rentalInfo);
    }

    if (
      activeHdIds.has(maHDT) &&
      !isMemberMovedOut(ct.NgayDi, todayVN) &&
      !activeRentalByMaND.has(maND)
    ) {
      activeRentalByMaND.set(maND, rentalInfo);
    }
  }

  return {
    khuTros,
    khuMap,
    profileMap,
    roleMap,
    activeRentalByMaND,
    lastRentalByMaND,
  };
}

function resolveUserContext(
  maND,
  { khuTros, profileMap, roleMap, activeRentalByMaND, lastRentalByMaND },
) {
  const id = Number(maND);
  const profile = profileMap.get(id);
  const role = roleMap.get(id);
  const rental = activeRentalByMaND.get(id);
  const lastRental = lastRentalByMaND.get(id);
  const qlKhu = khuTros.find((k) => Number(k.MaND) === id);

  if (role === "ChuTro") {
    return {
      MaND: id,
      HoTen: profile?.HoTen || "Chủ trọ",
      SDT: safeDecrypt(profile?.SDT),
      MaPhong: null,
      TenPhong: "Chủ trọ",
      MaKhu: qlKhu
        ? Number(qlKhu.MaKhu)
        : khuTros[0]
          ? Number(khuTros[0].MaKhu)
          : null,
      TenKhu: qlKhu?.TenKhu ?? "Toàn hệ thống",
      VaiTroHienThi: "Chủ trọ",
    };
  }

  return {
    MaND: id,
    HoTen: profile?.HoTen || "Chưa cập nhật",
    SDT: safeDecrypt(profile?.SDT),
    MaPhong: rental?.MaPhong ?? lastRental?.MaPhong ?? null,
    TenPhong:
      rental?.TenPhong ||
      (qlKhu
        ? "Quản lý cơ sở"
        : lastRental
          ? `${lastRental.TenPhong} (HĐ cũ)`
          : null),
    MaKhu:
      rental?.MaKhu ??
      (qlKhu ? Number(qlKhu.MaKhu) : lastRental?.MaKhu ?? null),
    TenKhu: rental?.TenKhu ?? qlKhu?.TenKhu ?? lastRental?.TenKhu ?? null,
    VaiTroHienThi: rental
      ? "Khách thuê"
      : qlKhu
        ? "Quản lý cơ sở"
        : lastRental
          ? "Đã kết thúc HĐ"
          : "Chưa xếp phòng",
  };
}

function filterAlertsForScope(allowedKhuIds, maKhuFilter) {
  cleanupExpiredAlerts();
  return recentSecurityAlerts
    .filter((a) => {
      if (!allowedKhuIds.has(Number(a.maKhu))) return false;
      if (maKhuFilter && Number(a.maKhu) !== Number(maKhuFilter)) return false;
      return true;
    })
    .slice(0, 20)
    .map(({ createdAtMs, ...rest }) => rest);
}

const TheRaVaoService = {
  // =========================================================
  // A. THIẾT BỊ IOT (ESP32 + RC522 + KEYPAD HX-543)
  // =========================================================
  async xacThucQuetThe({ maKhu, uid, secret }) {
    const cleanUid = String(uid || "").trim().toUpperCase();
    const cleanSecret = String(secret || "").trim();

    if (!maKhu || !cleanUid || !cleanSecret) {
      return {
        allow: false,
        reasonCode: "INVALID_CARD",
        message: "Thẻ không hợp lệ.",
      };
    }

    const maUIDHash = hashAccessCode(cleanUid);
    const maBiMatHash = hashAccessCode(cleanSecret);
    const the = await TheRaVaoModel.findByCredentials(maUIDHash, maBiMatHash);

    if (!the) {
      return {
        allow: false,
        reasonCode: "INVALID_CARD",
        message: "Thẻ không hợp lệ.",
      };
    }

    if (the.TrangThai !== "HoatDong") {
      return {
        allow: false,
        reasonCode: "CARD_LOCKED",
        message: "Thẻ đang bị khóa hoặc chưa kích hoạt.",
      };
    }

    const ref = await loadReferenceData();
    const maND = Number(the.MaND);
    const ctx = resolveUserContext(maND, ref);
    const userRole = ref.roleMap.get(maND);

    const laChuTro = userRole === "ChuTro";
    const quanLyKhu = ref.khuTros.find(
      (k) => Number(k.MaND) === maND && Number(k.MaKhu) === Number(maKhu),
    );
    const rental = ref.activeRentalByMaND.get(maND);

    if (!laChuTro && !quanLyKhu) {
      if (!rental) {
        return {
          allow: false,
          reasonCode: "EXPIRED_CONTRACT",
          message: "Thẻ đã hết hiệu lực sử dụng.",
        };
      }
      if (Number(rental.MaKhu) !== Number(maKhu)) {
        return {
          allow: false,
          reasonCode: "WRONG_FACILITY",
          message: "Thẻ không thuộc cơ sở này.",
        };
      }
    }

    await LichSuTheModel.create({
      maThe: the.MaThe,
      maKhu: Number(maKhu),
      phuongThuc: "RFID",
      ketQua: "ThanhCong",
    });

    return {
      allow: true,
      reasonCode: "OK",
      message: "Mở cổng thành công",
      data: {
        tenPhong: toAsciiOLED(ctx.TenPhong || "Ban quan ly"),
      },
    };
  },

  async layLenhGhiThe(maKhu) {
    cleanupExpiredSessions();
    const khuId = Number(maKhu);

    const remoteCmd = dequeueRemoteDoorOpen(khuId);
    const doorPayload = remoteCmd
      ? {
          openDoor: true,
          source: "NFC",
          hoTen: remoteCmd.hoTen,
          tenPhong: remoteCmd.tenPhongAscii || "NFC",
        }
      : { openDoor: false };

    const sid = activeSessionByKhu.get(khuId);
    if (!sid) {
      return { ...doorPayload, hasJob: false };
    }

    const session = sessionById.get(sid);
    if (!session || session.status !== "WAITING") {
      activeSessionByKhu.delete(khuId);
      return { ...doorPayload, hasJob: false };
    }

    return {
      ...doorPayload,
      hasJob: true,
      sessionId: session.sessionId,
      mode: session.mode,
      secret: session.secret,
      hoTen: session.hoTen,
      remainingSec: Math.max(0, Math.ceil((session.expiresAt - Date.now()) / 1000)),
    };
  },

  async xacNhanGhiThe({ maKhu, sessionId, uid, secret }) {
    cleanupExpiredSessions();
    const session = sessionById.get(String(sessionId || ""));

    if (!session || session.status !== "WAITING") {
      throw createServiceError("Phiên ghi thẻ đã hết hạn hoặc bị hủy.", 400);
    }
    if (Number(session.maKhu) !== Number(maKhu)) {
      throw createServiceError("Thiết bị không đúng cơ sở của phiên ghi thẻ.", 403);
    }
    const cleanSecret = String(secret || "").trim();
    if (session.secret !== cleanSecret) {
      throw createServiceError("Mã bí mật xác nhận không khớp.", 400);
    }

    const cleanUid = String(uid || "").trim().toUpperCase();
    if (!cleanUid) {
      throw createServiceError("Thiếu mã UID của phôi thẻ.", 400);
    }

    const maUIDHash = hashAccessCode(cleanUid);
    const maBiMatHash = hashAccessCode(cleanSecret);

    const excludeMaThe = session.mode === "REISSUE" ? session.maThe : 0;
    const dup = await TheRaVaoModel.findByUidHash(maUIDHash, excludeMaThe);
    if (dup) {
      session.lastError =
        "Phôi thẻ vừa đặt đã được gán cho tài khoản khác! Vui lòng dùng phôi thẻ trắng khác.";
      session.updatedAt = Date.now();
      throw createServiceError(session.lastError, 409, "CONFLICT_DUPLICATE_UID");
    }

    let finalMaThe = session.maThe;

    if (session.mode === "NEW") {
      const existing = await TheRaVaoModel.findByMaND(session.maND);
      if (existing.length > 0) {
        session.status = "ERROR";
        session.lastError = "Người dùng này đã có thẻ trên hệ thống.";
        session.updatedAt = Date.now();
        activeSessionByKhu.delete(session.maKhu);
        throw createServiceError(session.lastError, 409, "CONFLICT_CARD_EXISTS");
      }

      finalMaThe = await TheRaVaoModel.create({
        maND: session.maND,
        maUIDHash,
        maBiMatHash,
        trangThai: "HoatDong",
        ghiChu: session.ghiChu || "Cấp thẻ mới",
      });
    } else {
      await TheRaVaoModel.reissueById(session.maThe, {
        maUIDHash,
        maBiMatHash,
        ghiChu: session.ghiChu || "Cấp lại mã thẻ mới",
      });
    }

    session.status = "SUCCESS";
    session.lastError = null;
    session.updatedAt = Date.now();
    session.result = {
      maThe: finalMaThe,
      maND: session.maND,
      trangThai: "HoatDong",
      daMaHoa: true,
    };

    if (activeSessionByKhu.get(session.maKhu) === session.sessionId) {
      activeSessionByKhu.delete(session.maKhu);
    }

    return session.result;
  },

  async xacThucMatKhau({ maKhu, matKhau }) {
    const khuId = Number(maKhu);
    const cleanPass = String(matKhau || "").trim();

    if (!khuId || !cleanPass) {
      return { allow: false, message: "Thiếu mã cơ sở hoặc mật khẩu." };
    }

    const khu = await KhuTroModel.getById(khuId);
    if (!khu) {
      return { allow: false, message: "Không tìm thấy cơ sở." };
    }

    if (!khu.MatKhau) {
      return { allow: false, message: "Cơ sở chưa thiết lập mật khẩu cửa." };
    }

    const isValid = isBcryptHash(khu.MatKhau)
      ? await comparePassword(cleanPass, khu.MatKhau)
      : false;

    if (!isValid) {
      return { allow: false, message: "Mật khẩu mở cửa không chính xác." };
    }

    return {
      allow: true,
      message: "Mật khẩu hợp lệ! Đang mở cổng...",
      data: {
        maKhu: khuId,
        tenKhu: khu.TenKhu,
      },
    };
  },

  // Ghi nhận cảnh báo an ninh từ ESP32 -> dùng ThongBaoModel.createThongBao (Transaction) & Socket realtime
  async ghiNhanCanhBaoAnNinh({
    maKhu,
    loaiCanhBao,
    soLanSai = 0,
    khoaTrongGiay = 300,
    chiTiet = "",
  }) {
    const khuId = Number(maKhu);
    if (!khuId) {
      throw createServiceError("Thiếu mã khu trọ khi gửi cảnh báo.", 400);
    }

    const khu = await KhuTroModel.getById(khuId);
    const tenKhu = khu?.TenKhu || `Cơ sở ${khuId}`;
    const lockSec = Math.max(1, Number(khoaTrongGiay) || 300);
    const khoaPhut = Math.max(1, Math.round(lockSec / 60));
    const isCardAlert = loaiCanhBao === "QUET_THE_SAI_LIEN_TUC";

    const tieuDe = isCardAlert
      ? `[Cảnh báo cổng - ${tenKhu}] Quẹt thẻ lạ/sai ${soLanSai} lần liên tiếp`
      : `[Cảnh báo cổng - ${tenKhu}] Nhập sai mật khẩu ${soLanSai} lần liên tiếp`;

    const noiDung = isCardAlert
      ? `Phát hiện quẹt thẻ không hợp lệ ${soLanSai} lần liên tiếp tại cổng ${tenKhu}. Đầu đọc RFID đã tự khóa ${khoaPhut} phút (bàn phím mật khẩu và NFC vẫn hoạt động).${chiTiet ? ` Chi tiết: ${chiTiet}` : ""}`
      : `Phát hiện nhập sai mật khẩu ${soLanSai} lần liên tiếp tại cổng ${tenKhu}. Bàn phím đã tự khóa ${khoaPhut} phút (thẻ RFID và NFC vẫn hoạt động).${chiTiet ? ` Chi tiết: ${chiTiet}` : ""}`;

    const nowMs = Date.now();
    const alertItem = {
      id: nowMs + Math.floor(Math.random() * 1000),
      maKhu: khuId,
      tenKhu,
      loaiCanhBao: isCardAlert
        ? "QUET_THE_SAI_LIEN_TUC"
        : "MAT_KHAU_SAI_LIEN_TUC",
      tieuDe,
      noiDung,
      soLanSai: Number(soLanSai) || (isCardAlert ? 3 : 5),
      khoaTrongGiay: lockSec,
      khoaDen: new Date(nowMs + lockSec * 1000).toISOString(),
      chiTiet: String(chiTiet || "").trim(),
      thoiGian: new Date(nowMs).toISOString(),
      createdAtMs: nowMs,
    };

    recentSecurityAlerts.unshift(alertItem);
    if (recentSecurityAlerts.length > MAX_SECURITY_ALERTS) {
      recentSecurityAlerts.pop();
    }

    try {
      const [admins] = await db.execute(
        `SELECT MaND FROM NguoiDung WHERE Quyen = 'ChuTro' ORDER BY MaND ASC`,
      );
      const ndGui = Number(khu?.MaND || admins[0]?.MaND || 1);
      const dsNguoiNhan = [
        ...new Set(
          [khu?.MaND, ...admins.map((a) => a.MaND)]
            .map(Number)
            .filter((id) => id > 0),
        ),
      ];

      const [loaiRows] = await db.execute(
        `SELECT MaLTB FROM LoaiThongBao
         WHERE TrangThai = 'HoatDong'
         ORDER BY
           CASE
             WHEN TenLTB LIKE '%an ninh%' OR TenLTB LIKE '%cảnh báo%' OR TenLTB LIKE '%sự cố%' THEN 0
             ELSE 1
           END ASC,
           MaLTB ASC
         LIMIT 1`,
      );
      const maLTB = Number(loaiRows[0]?.MaLTB || 1);

      if (dsNguoiNhan.length > 0) {
        const thongBao = await ThongBaoModel.createThongBao({
          ndGui,
          maLTB,
          tieuDe,
          noiDung,
          maTBGoc: null,
          dsNguoiNhan,
        });

        if (thongBao && typeof emitThongBaoMoi === "function") {
          emitThongBaoMoi(dsNguoiNhan, thongBao);
        }
      }
    } catch (notifyErr) {
      console.warn(
        "[CanhBaoAnNinh] Ghi bang ThongBao bo qua:",
        notifyErr.message,
      );
    }

    const { createdAtMs, ...publicAlert } = alertItem;
    return publicAlert;
  },

  async getCanhBaoAnNinh(user, { maKhu } = {}) {
    const ref = await loadReferenceData();
    const khuTroList = isQuanLy(user)
      ? ref.khuTros.filter((k) => Number(k.MaND) === getUserId(user))
      : ref.khuTros;
    const allowedKhuIds = new Set(khuTroList.map((k) => Number(k.MaKhu)));
    return filterAlertsForScope(
      allowedKhuIds,
      isChuTro(user) ? maKhu : undefined,
    );
  },

  async anCanhBaoAnNinh(user, alertId) {
    const id = Number(alertId);
    const idx = recentSecurityAlerts.findIndex((a) => Number(a.id) === id);
    if (idx === -1) return { removed: true };

    if (isQuanLy(user)) {
      const ref = await loadReferenceData();
      const allowed = ref.khuTros.some(
        (k) =>
          Number(k.MaND) === getUserId(user) &&
          Number(k.MaKhu) === Number(recentSecurityAlerts[idx].maKhu),
      );
      if (!allowed) {
        throw createServiceError(
          "Bạn không có quyền xử lý cảnh báo thuộc cơ sở khác.",
          403,
        );
      }
    }

    recentSecurityAlerts.splice(idx, 1);
    return { removed: true, id };
  },

  // =========================================================
  // B. NGƯỜI THUÊ & MỞ CỔNG BẰNG NFC ĐIỆN THOẠI
  // =========================================================
  async moCuaBangNFC(user, { maMoCua }) {
    const cleanCode = String(maMoCua || "").trim();
    if (!cleanCode) {
      throw createServiceError("Không đọc được mã mở cửa từ thẻ NFC.", 400);
    }

    const hashedDoorCode = hashAccessCode(cleanCode);
    const khu = await KhuTroModel.findByMaMoCua(hashedDoorCode);
    if (!khu) {
      throw createServiceError(
        "Thẻ NFC này chưa được đăng ký làm thẻ mở cổng trên hệ thống.",
        404,
      );
    }

    const maND = getUserId(user);
    const maKhu = Number(khu.MaKhu);
    const ref = await loadReferenceData();
    const ctx = resolveUserContext(maND, ref);
    const hoTen = ctx.HoTen || user?.HoTen || "Cư dân";
    const rental = ref.activeRentalByMaND.get(maND);

    let tenPhong = "Ban quản lý";
    if (isChuTro(user)) {
      tenPhong = "Chủ trọ";
    } else if (isQuanLy(user)) {
      if (Number(khu.MaND) !== maND) {
        throw createServiceError(
          "Bạn chỉ có quyền mở cổng tại cơ sở mình phụ trách.",
          403,
        );
      }
      tenPhong = "Quản lý";
    } else {
      if (!rental) {
        throw createServiceError(
          "Bạn không có hợp đồng thuê phòng còn hiệu lực để mở cổng.",
          403,
        );
      }
      if (Number(rental.MaKhu) !== maKhu) {
        throw createServiceError(
          "Thẻ cổng này không thuộc cơ sở bạn đang thuê.",
          403,
        );
      }
      tenPhong = rental.TenPhong;
    }

    enqueueRemoteDoorOpen(maKhu, {
      hoTen,
      tenPhong,
    });

    const userCards = await TheRaVaoModel.findByMaND(maND);
    const targetCard =
      userCards.find((c) => c.TrangThai === "HoatDong") || userCards[0];
    if (targetCard) {
      await LichSuTheModel.create({
        maThe: targetCard.MaThe,
        maKhu: Number(maKhu),
        phuongThuc: "NFC",
        ketQua: "ThanhCong",
      });
    }

    return {
      maKhu,
      tenKhu: khu.TenKhu,
      tenPhong,
      message: `Xác thực thành công! Cổng ${khu.TenKhu} đang mở...`,
    };
  },

  async getThongTinTheCuaToi(user, { tuNgay, denNgay } = {}) {
    const maND = getUserId(user);
    const ref = await loadReferenceData();
    const dsTheRaw = await TheRaVaoModel.findByMaND(maND);

    const dsThe = dsTheRaw.map((t) => ({
      MaThe: t.MaThe,
      MaND: t.MaND,
      NgayTao: t.NgayTao,
      TrangThai: t.TrangThai,
      GhiChu: t.GhiChu,
      DaMaHoa: Boolean(t.MaUIDHash && t.MaBiMatHash),
    }));

    const maTheList = dsTheRaw.map((t) => t.MaThe);
    const lichSuRaw = await LichSuTheModel.findByMaTheList(maTheList, {
      tuNgay,
      denNgay,
      limit: 100,
    });

    const rental = ref.activeRentalByMaND.get(maND) || null;
    const khuInfo = rental ? ref.khuMap.get(Number(rental.MaKhu)) : null;
    const thongTinThue = rental
      ? {
          ...rental,
          DaCaiDatTheCuaNFC: Boolean(khuInfo?.MaMoCua),
        }
      : null;

    const lichSu = lichSuRaw.map((ls) => ({
      MaLS: ls.MaLS,
      MaThe: ls.MaThe,
      ThoiGianQuet: ls.ThoiGianQuet,
      NgayQuetThe: ls.NgayQuetThe,
      GioQuetThe: ls.GioQuetThe,
      TenPhong: thongTinThue?.TenPhong || null,
      TenKhu: thongTinThue?.TenKhu || null,
    }));

    return { dsThe, lichSu, thongTinThue };
  },

  async yeuCauCapLaiThe(user, { lyDo }) {
    const maND = getUserId(user);
    const ref = await loadReferenceData();
    const thongTinThue = ref.activeRentalByMaND.get(maND);

    if (!thongTinThue) {
      throw createServiceError(
        "Bạn chưa có hợp đồng thuê phòng còn hiệu lực.",
        400,
      );
    }

    const dsThe = await TheRaVaoModel.findByMaND(maND);
    if (dsThe.length === 0) {
      throw createServiceError(
        "Bạn chưa được cấp thẻ lần đầu. Vui lòng liên hệ Quản lý cơ sở để cấp thẻ mới.",
        400,
      );
    }

    const theHienTai = dsThe[0];
    if (theHienTai.TrangThai === "ChoCapLai") {
      throw createServiceError(
        "Yêu cầu cấp lại thẻ của bạn đang chờ Quản lý xử lý.",
        400,
      );
    }

    const ghiChu = (lyDo || "Khách thuê yêu cầu cấp lại thẻ").trim();
    await TheRaVaoModel.updateStatus(theHienTai.MaThe, "ChoCapLai", ghiChu);

    return {
      maThe: theHienTai.MaThe,
      maKhu: thongTinThue.MaKhu,
      trangThai: "ChoCapLai",
      ghiChu,
    };
  },

  // =========================================================
  // C. CHỦ TRỌ & QUẢN LÝ
  // =========================================================
  async getDanhSachThe(user, { maKhu, trangThai, keyword } = {}) {
    const [ref, allCards, [scanCountRows]] = await Promise.all([
      loadReferenceData(),
      TheRaVaoModel.findAll(),
      db.execute(`SELECT MaThe, COUNT(*) AS cnt FROM LichSuThe GROUP BY MaThe`),
    ]);

    const scanCountMap = new Map(
      scanCountRows.map((r) => [Number(r.MaThe), Number(r.cnt || 0)]),
    );

    const khuTroList = isQuanLy(user)
      ? ref.khuTros.filter((k) => Number(k.MaND) === getUserId(user))
      : ref.khuTros;

    const allowedKhuIds = new Set(khuTroList.map((k) => Number(k.MaKhu)));
    const kw = (keyword || "").trim().toLowerCase();

    const data = allCards
      .map((t) => {
        const ctx = resolveUserContext(t.MaND, ref);
        const soLuotQuet = scanCountMap.get(Number(t.MaThe)) || 0;
        const coTheXoa =
          ["BiKhoa", "ThuHoi"].includes(t.TrangThai) && soLuotQuet === 0;

        return {
          MaThe: t.MaThe,
          MaND: ctx.MaND,
          NgayTao: t.NgayTao,
          TrangThai: t.TrangThai,
          GhiChu: t.GhiChu,
          DaMaHoa: Boolean(t.MaUIDHash && t.MaBiMatHash),
          SoLuotQuet: soLuotQuet,
          CoTheXoa: coTheXoa,
          HoTen: ctx.HoTen,
          SDT: ctx.SDT,
          MaPhong: ctx.MaPhong,
          TenPhong: ctx.TenPhong,
          MaKhu: ctx.MaKhu,
          TenKhu: ctx.TenKhu,
          VaiTroHienThi: ctx.VaiTroHienThi,
        };
      })
      .filter((item) => {
        if (
          isQuanLy(user) &&
          (!item.MaKhu || !allowedKhuIds.has(Number(item.MaKhu)))
        ) {
          return false;
        }
        if (isChuTro(user) && maKhu && Number(item.MaKhu) !== Number(maKhu)) {
          return false;
        }
        if (trangThai && item.TrangThai !== trangThai) return false;
        if (kw) {
          const hay =
            `${item.HoTen} ${item.TenPhong || ""} ${item.TenKhu || ""} ${item.GhiChu || ""}`.toLowerCase();
          if (!hay.includes(kw)) return false;
        }
        return true;
      });

    return {
      data,
      khuTroList: khuTroList.map((k) => ({ MaKhu: k.MaKhu, TenKhu: k.TenKhu })),
    };
  },

  async getNguoiChuaCoThe(user, { maKhu } = {}) {
    const ref = await loadReferenceData();
    const khuTroList = isQuanLy(user)
      ? ref.khuTros.filter((k) => Number(k.MaND) === getUserId(user))
      : ref.khuTros;

    const allowedKhuIds = new Set(khuTroList.map((k) => Number(k.MaKhu)));
    const allCards = await TheRaVaoModel.findAll();
    const usersWithCard = new Set(allCards.map((c) => Number(c.MaND)));

    const candidateIds = new Set();
    for (const [maND, rental] of ref.activeRentalByMaND.entries()) {
      if (allowedKhuIds.has(Number(rental.MaKhu))) candidateIds.add(Number(maND));
    }
    for (const khu of khuTroList) {
      if (khu.MaND) candidateIds.add(Number(khu.MaND));
    }

    const data = [];
    for (const maND of candidateIds) {
      if (usersWithCard.has(maND)) continue;
      const ctx = resolveUserContext(maND, ref);
      if (!ctx.MaKhu || !allowedKhuIds.has(Number(ctx.MaKhu))) continue;
      if (isChuTro(user) && maKhu && Number(ctx.MaKhu) !== Number(maKhu))
        continue;
      data.push(ctx);
    }

    data.sort((a, b) =>
      `${a.TenKhu || ""}_${a.TenPhong || ""}_${a.HoTen}`.localeCompare(
        `${b.TenKhu || ""}_${b.TenPhong || ""}_${b.HoTen}`,
        "vi",
      ),
    );

    return {
      data,
      khuTroList: khuTroList.map((k) => ({ MaKhu: k.MaKhu, TenKhu: k.TenKhu })),
    };
  },

  async getChiTietThe(user, maThe) {
    const the = await TheRaVaoModel.findById(maThe);
    if (!the) {
      throw createServiceError("Không tìm thấy thông tin thẻ.", 404);
    }

    const [ref, soLuotQuet] = await Promise.all([
      loadReferenceData(),
      LichSuTheModel.countByMaThe(maThe),
    ]);
    const ctx = resolveUserContext(the.MaND, ref);

    if (isQuanLy(user)) {
      const allowed = ref.khuTros.some(
        (k) =>
          Number(k.MaND) === getUserId(user) &&
          Number(k.MaKhu) === Number(ctx.MaKhu),
      );
      if (!allowed) {
        throw createServiceError(
          "Bạn không có quyền truy cập thẻ thuộc cơ sở khác.",
          403,
        );
      }
    }

    return {
      MaThe: the.MaThe,
      MaND: ctx.MaND,
      NgayTao: the.NgayTao,
      TrangThai: the.TrangThai,
      GhiChu: the.GhiChu,
      DaMaHoa: Boolean(the.MaUIDHash && the.MaBiMatHash),
      SoLuotQuet: soLuotQuet,
      CoTheXoa: ["BiKhoa", "ThuHoi"].includes(the.TrangThai) && soLuotQuet === 0,
      HoTen: ctx.HoTen,
      SDT: ctx.SDT,
      MaPhong: ctx.MaPhong,
      TenPhong: ctx.TenPhong,
      MaKhu: ctx.MaKhu,
      TenKhu: ctx.TenKhu,
      VaiTroHienThi: ctx.VaiTroHienThi,
    };
  },

  async batDauPhienGhi(user, { mode, maND, maThe, ghiChu }) {
    cleanupExpiredSessions();

    if (!["NEW", "REISSUE"].includes(mode)) {
      throw createServiceError("Chế độ cấp thẻ không hợp lệ.", 400);
    }

    const ref = await loadReferenceData();
    let targetMaND = Number(maND);
    let targetMaThe = maThe ? Number(maThe) : null;

    if (mode === "REISSUE") {
      if (!targetMaThe) {
        throw createServiceError("Thiếu thông tin thẻ cần cấp lại.", 400);
      }
      const existingCard = await TheRaVaoModel.findById(targetMaThe);
      if (!existingCard) {
        throw createServiceError("Thẻ cần cấp lại không tồn tại.", 404);
      }
      targetMaND = Number(existingCard.MaND);
    } else {
      if (!targetMaND) {
        throw createServiceError("Vui lòng chọn người dùng cần cấp thẻ mới.", 400);
      }
      const existingCards = await TheRaVaoModel.findByMaND(targetMaND);
      if (existingCards.length > 0) {
        throw createServiceError(
          "Người dùng này đã có thẻ ra vào. Mỗi người chỉ được sở hữu 1 thẻ duy nhất, vui lòng dùng chức năng Cấp lại thẻ.",
          400,
        );
      }
    }

    const targetRole = ref.roleMap.get(targetMaND);
    const hasActiveRental = ref.activeRentalByMaND.has(targetMaND);
    const isManagerOfAnyKhu = ref.khuTros.some(
      (k) => Number(k.MaND) === targetMaND,
    );

    if (targetRole !== "ChuTro" && !isManagerOfAnyKhu && !hasActiveRental) {
      throw createServiceError(
        "Người dùng này hiện không có hợp đồng thuê còn hiệu lực để cấp/cấp lại thẻ.",
        400,
      );
    }

    const ctx = resolveUserContext(targetMaND, ref);
    if (!ctx.MaKhu) {
      throw createServiceError(
        "Người dùng này chưa thuộc cơ sở nào đang hoạt động.",
        400,
      );
    }

    if (isQuanLy(user)) {
      const allowed = ref.khuTros.some(
        (k) =>
          Number(k.MaND) === getUserId(user) &&
          Number(k.MaKhu) === Number(ctx.MaKhu),
      );
      if (!allowed) {
        throw createServiceError(
          "Bạn không có quyền cấp thẻ cho người thuộc cơ sở khác.",
          403,
        );
      }
    }

    const oldSid = activeSessionByKhu.get(ctx.MaKhu);
    if (oldSid && sessionById.has(oldSid)) {
      const oldSession = sessionById.get(oldSid);
      if (oldSession.status === "WAITING") {
        oldSession.status = "CANCELLED";
        oldSession.updatedAt = Date.now();
      }
    }

    const sessionId = `S${ctx.MaKhu}_${Date.now()}_${crypto.randomBytes(2).toString("hex")}`;
    const secret = taoMaBiMat(ctx.MaKhu);
    const now = Date.now();

    const session = {
      sessionId,
      mode,
      maThe: targetMaThe,
      maND: targetMaND,
      hoTen: ctx.HoTen,
      tenPhong: ctx.TenPhong,
      maKhu: ctx.MaKhu,
      tenKhu: ctx.TenKhu,
      secret,
      ghiChu: (ghiChu || (mode === "NEW" ? "Cấp thẻ mới" : "Cấp lại thẻ")).trim(),
      status: "WAITING",
      lastError: null,
      result: null,
      createdAt: now,
      updatedAt: now,
      expiresAt: now + WRITE_SESSION_TTL_MS,
    };

    sessionById.set(sessionId, session);
    activeSessionByKhu.set(ctx.MaKhu, sessionId);

    return {
      sessionId,
      mode,
      maThe: targetMaThe,
      maKhu: ctx.MaKhu,
      tenKhu: ctx.TenKhu,
      timeoutSec: WRITE_SESSION_TTL_MS / 1000,
      expiresAt: session.expiresAt,
      message: `Đã gửi lệnh xuống đầu đọc RC522 (${ctx.TenKhu}). Vui lòng đặt phôi thẻ lên thiết bị trong 60 giây!`,
    };
  },

  async getTrangThaiPhienGhi(sessionId) {
    cleanupExpiredSessions();
    const session = sessionById.get(String(sessionId || ""));
    if (!session) {
      return { status: "EXPIRED", remainingSec: 0, lastError: null, result: null };
    }

    return {
      sessionId: session.sessionId,
      mode: session.mode,
      status: session.status,
      remainingSec:
        session.status === "WAITING"
          ? Math.max(0, Math.ceil((session.expiresAt - Date.now()) / 1000))
          : 0,
      lastError: session.lastError,
      result: session.result,
    };
  },

  async huyPhienGhi(sessionId) {
    const session = sessionById.get(String(sessionId || ""));
    if (!session) return { cancelled: true };

    if (session.status === "WAITING") {
      session.status = "CANCELLED";
      session.updatedAt = Date.now();
    }
    if (activeSessionByKhu.get(session.maKhu) === session.sessionId) {
      activeSessionByKhu.delete(session.maKhu);
    }
    return { cancelled: true };
  },

  // Cập nhật trạng thái thẻ linh hoạt: HoatDong | BiKhoa | ThuHoi
  async capNhatTrangThaiThe(user, maThe, { trangThai, lyDo }) {
    const allowedTransitions = ["HoatDong", "BiKhoa", "ThuHoi"];
    if (!allowedTransitions.includes(trangThai)) {
      throw createServiceError(
        "Trạng thái cập nhật không hợp lệ (chỉ hỗ trợ Hoạt động, Bị khóa hoặc Thu hồi).",
        400,
      );
    }

    const the = await TheRaVaoModel.findById(maThe);
    if (!the) {
      throw createServiceError("Không tìm thấy thẻ.", 404);
    }

    const ref = await loadReferenceData();
    const ctx = resolveUserContext(the.MaND, ref);

    if (isQuanLy(user)) {
      const allowed = ref.khuTros.some(
        (k) =>
          Number(k.MaND) === getUserId(user) &&
          Number(k.MaKhu) === Number(ctx.MaKhu),
      );
      if (!allowed) {
        throw createServiceError(
          "Bạn không có quyền thao tác trên thẻ thuộc cơ sở khác.",
          403,
        );
      }
    }

    if (trangThai === "HoatDong") {
      const targetRole = ref.roleMap.get(Number(the.MaND));
      const isManagerOfAnyKhu = ref.khuTros.some(
        (k) => Number(k.MaND) === Number(the.MaND),
      );
      const hasActiveRental = ref.activeRentalByMaND.has(Number(the.MaND));
      if (targetRole !== "ChuTro" && !isManagerOfAnyKhu && !hasActiveRental) {
        throw createServiceError(
          "Không thể mở khóa thẻ vì người dùng không còn hợp đồng thuê có hiệu lực.",
          409,
          "CONFLICT_EXPIRED_CONTRACT",
        );
      }
    }

    const defaultNote =
      trangThai === "BiKhoa"
        ? "Khóa thẻ bởi quản lý"
        : trangThai === "ThuHoi"
          ? "Thu hồi thẻ bởi quản lý"
          : "Mở khóa thẻ hoạt động trở lại";

    await TheRaVaoModel.updateStatus(
      maThe,
      trangThai,
      (lyDo || defaultNote).trim(),
    );

    return { maThe, trangThai };
  },

  async khoaThe(user, maThe, lyDo) {
    return this.capNhatTrangThaiThe(user, maThe, {
      trangThai: "BiKhoa",
      lyDo: lyDo || "Khóa thẻ bởi quản lý",
    });
  },

  async thuHoiThe(user, maThe, lyDo) {
    return this.capNhatTrangThaiThe(user, maThe, {
      trangThai: "ThuHoi",
      lyDo: lyDo || "Thu hồi thẻ bởi quản lý",
    });
  },

  async moKhoaThe(user, maThe, lyDo) {
    return this.capNhatTrangThaiThe(user, maThe, {
      trangThai: "HoatDong",
      lyDo: lyDo || "Mở khóa thẻ bởi quản lý",
    });
  },

  // Safe Referential-Check Delete -> 409 Conflict (chặn nếu đang HoatDong/ChoCapLai hoặc có LichSuThe)
  async xoaThe(user, maThe) {
    const the = await TheRaVaoModel.findById(maThe);
    if (!the) {
      throw createServiceError("Không tìm thấy thẻ cần xóa.", 404);
    }

    if (isQuanLy(user)) {
      const ref = await loadReferenceData();
      const ctx = resolveUserContext(the.MaND, ref);
      const allowed = ref.khuTros.some(
        (k) =>
          Number(k.MaND) === getUserId(user) &&
          Number(k.MaKhu) === Number(ctx.MaKhu),
      );
      if (!allowed) {
        throw createServiceError(
          "Bạn không có quyền xóa thẻ thuộc cơ sở khác.",
          403,
        );
      }
    }

    const delResult = await TheRaVaoModel.deleteSafe(maThe);
    if (!delResult.deleted) {
      throw createServiceError(
        delResult.message || "Không thể xóa thẻ ra vào.",
        delResult.statusCode || 409,
        delResult.code,
      );
    }

    return { maThe, deleted: true };
  },

  async getLichSuRaVao(user, { maKhu, tuNgay, denNgay, keyword } = {}) {
    const { data: cardsInScope, khuTroList } = await this.getDanhSachThe(user, {
      maKhu,
    });
    const allowedKhuIds = new Set(khuTroList.map((k) => Number(k.MaKhu)));
    const canhBao = filterAlertsForScope(
      allowedKhuIds,
      isChuTro(user) ? maKhu : undefined,
    );

    if (cardsInScope.length === 0) {
      return { data: [], khuTroList, canhBao };
    }

    const cardMap = new Map(cardsInScope.map((c) => [c.MaThe, c]));
    const maTheList = cardsInScope.map((c) => c.MaThe);
    const logs = await LichSuTheModel.findByMaTheList(maTheList, {
      tuNgay,
      denNgay,
      limit: 200,
    });

    const kw = (keyword || "").trim().toLowerCase();
    const data = logs
      .map((ls) => {
        const card = cardMap.get(ls.MaThe);
        return {
          MaLS: ls.MaLS,
          MaThe: ls.MaThe,
          ThoiGianQuet: ls.ThoiGianQuet,
          NgayQuetThe: ls.NgayQuetThe,
          GioQuetThe: ls.GioQuetThe,
          MaND: card?.MaND,
          HoTen: card?.HoTen || "Chưa cập nhật",
          TenPhong: card?.TenPhong || null,
          MaKhu: card?.MaKhu || null,
          TenKhu: card?.TenKhu || null,
        };
      })
      .filter((item) => {
        if (!kw) return true;
        return `${item.HoTen} ${item.TenPhong || ""} ${item.TenKhu || ""}`
          .toLowerCase()
          .includes(kw);
      });

    return { data, khuTroList, canhBao };
  },
};

module.exports = TheRaVaoService;