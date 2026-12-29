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
const pendingDoorOpenByKhu = new Map(); // Lệnh mở cửa từ NFC điện thoại
const pendingRemoteCmdByKhu = new Map(); // Lệnh điều khiển từ Quản lý / Chủ trọ (OPEN bypassLock / CLOSE)

// Cache chính sách cổng 3 giây giúp /iot/lenh-ghi, /iot/quet-the, /iot/kiem-tra-mat-khau phản hồi nhanh
const GATE_POLICY_CACHE_TTL_MS = 3000;
const gatePolicyCache = new Map();

// Telemetry thực tế gửi từ ESP32 (online/offline, cửa đang đóng/mở)
const deviceTelemetryByKhu = new Map();

// Cache bản băm PIN Offline (HMAC-SHA256 khớp công thức ESP32) để đẩy xuống mạch ngay khi đổi mật khẩu
const offlinePinHashByKhu = new Map();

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

// ===== TIỆN ÍCH GIỜ GIỚI NGHIÊM THEO MÚI GIỜ VIỆT NAM (UTC+7) =====
function parseHHMMToMinutes(timeStr) {
  if (!timeStr) return null;
  const match = String(timeStr)
    .trim()
    .match(/^([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?$/);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

function getVietnamNowMinutes() {
  const vnDate = new Date(Date.now() + 7 * 60 * 60 * 1000);
  return vnDate.getUTCHours() * 60 + vnDate.getUTCMinutes();
}

function isCurfewActiveForKhu(khu) {
  if (!khu || !Boolean(khu.BatGioiNghiem)) return false;
  const startMin = parseHHMMToMinutes(khu.GioKhoaCua);
  const endMin = parseHHMMToMinutes(khu.GioMoKhoaCua);
  if (startMin === null || endMin === null || startMin === endMin) return false;

  const nowMin = getVietnamNowMinutes();
  if (startMin < endMin) {
    // Khung giờ trong cùng 1 ngày (VD: 00:00 -> 06:00)
    return nowMin >= startMin && nowMin < endMin;
  }
  // Khung giờ vắt qua nửa đêm (VD: 23:00 -> 06:00)
  return nowMin >= startMin || nowMin < endMin;
}

function buildCurfewPayload(khu) {
  const startMin = parseHHMMToMinutes(khu?.GioKhoaCua);
  const endMin = parseHHMMToMinutes(khu?.GioMoKhoaCua);
  const validRange = startMin !== null && endMin !== null && startMin !== endMin;
  const enabled = Boolean(khu?.BatGioiNghiem) && validRange;

  return {
    enabled,
    startMin: validRange ? startMin : 0,
    endMin: validRange ? endMin : 360,
    startTime: validRange ? String(khu.GioKhoaCua).slice(0, 5) : null,
    endTime: validRange ? String(khu.GioMoKhoaCua).slice(0, 5) : null,
  };
}

function computeOfflinePinHash(maKhu, rawPin) {
  const deviceKey = process.env.IOT_DEVICE_KEY;
  const cleanPin = String(rawPin || "").trim();
  if (!deviceKey || !/^\d{6}$/.test(cleanPin)) return null;
  return crypto
    .createHmac("sha256", deviceKey)
    .update(`${Number(maKhu)}:${cleanPin}`)
    .digest("hex");
}

function capNhatPinHashOffline(maKhu, rawPin) {
  const hash = computeOfflinePinHash(maKhu, rawPin);
  if (hash) {
    offlinePinHashByKhu.set(Number(maKhu), hash);
  }
}

function invalidateGatePolicyCache(maKhu = null) {
  if (maKhu == null) {
    gatePolicyCache.clear();
  } else {
    gatePolicyCache.delete(Number(maKhu));
  }
}

async function getGatePolicyCached(maKhu) {
  const khuId = Number(maKhu);
  const now = Date.now();
  const cached = gatePolicyCache.get(khuId);
  if (cached && now - cached.at < GATE_POLICY_CACHE_TTL_MS) {
    return cached.data;
  }

  const khu = await KhuTroModel.getGateControlById(khuId);
  gatePolicyCache.set(khuId, { at: now, data: khu });
  return khu;
}

// Ghi lịch sử bất đồng bộ để không chặn phản hồi mở cửa gửi về ESP32
function logAccessAsync(payload) {
  setImmediate(() => {
    LichSuTheModel.create(payload).catch((err) => {
      console.error("[LichSuThe] Ghi log thất bại:", err.message);
    });
  });
}

function normalizeOfflineMethod(rawMethod = "") {
  const clean = String(rawMethod || "").trim();
  const map = {
    MatKhauPIN_Offline: "PIN_Offline",
    MatKhauPIN: "PIN",
    TheTu: "RFID",
    RFID: "RFID",
    NFC: "NFC",
    PIN: "PIN",
    PIN_Offline: "PIN_Offline",
    RemoteWeb: "RemoteWeb",
  };
  return map[clean] || clean.slice(0, 30) || "PIN_Offline";
}

const CARD_STATUS_LABELS = {
  HoatDong: "Hoạt động",
  BiKhoa: "Bị khóa",
  ThuHoi: "Thu hồi",
  ChoCapLai: "Chờ cấp lại",
};

// Ánh xạ chuỗi ASCII từ ESP32 (main.cpp & keypad_input.cpp) sang tiếng Việt có dấu
const IOT_DETAIL_TEXT_MAP = {
  // Bàn phím mật khẩu (Online & Offline)
  "co bam ban phim khi cong dang khoa cung":
    "Cố bấm bàn phím khi cổng đang khóa cứng",
  "co bam ban phim khi cong khoa cung":
    "Cố bấm bàn phím khi cổng đang khóa cứng",
  "co bam ban phim trong gio gioi nghiem":
    "Cố bấm bàn phím trong giờ giới nghiêm",
  "co nhap pin khi cong khoa cung (offline)":
    "Cố nhập mật khẩu khi cổng đang khóa cứng (Offline)",
  "co nhap pin trong gio gioi nghiem (offline)":
    "Cố nhập mật khẩu trong giờ giới nghiêm (Offline)",
  "mo cua bang pin du phong (offline)":
    "Mở cửa bằng mật khẩu dự phòng (Offline)",
  "nhap sai mat khau ban phim (offline)":
    "Nhập sai mật khẩu bàn phím (Offline)",

  // Quẹt thẻ RFID khi khóa cứng / giờ giới nghiêm
  "co quet the khi cong dang khoa cung":
    "Cố quẹt thẻ khi cổng đang khóa cứng",
  "co quet the khi cong khoa cung":
    "Cố quẹt thẻ khi cổng đang khóa cứng",
  "co quet the trong gio gioi nghiem":
    "Cố quẹt thẻ trong giờ giới nghiêm",
  "co quet the khi cong khoa cung (offline)":
    "Cố quẹt thẻ khi cổng đang khóa cứng (Offline)",
  "co quet the trong gio gioi nghiem (offline)":
    "Cố quẹt thẻ trong giờ giới nghiêm (Offline)",

  // Cảnh báo an ninh thẻ RFID từ main.cpp (handleBackendRejectedCard)
  "quet the sai co so": "Quẹt thẻ sai cơ sở",
  "quet the dang bi khoa": "Quẹt thẻ đang bị khóa",
  "the het hieu luc su dung": "Thẻ hết hiệu lực sử dụng",
  "backend tu choi ma the": "Hệ thống từ chối mã thẻ",
};

function normalizeIotDetailText(rawText = "", fallback = "") {
  const clean = String(rawText || "").trim();
  if (!clean) return fallback;

  // Tách phần đuôi động "(UID ****XXXX)" nếu có để dịch chuẩn phần mô tả phía trước
  let uidSuffix = "";
  let baseText = clean;
  const uidMatch = baseText.match(/\s*(\(UID\s+[^)]+\))\s*$/i);
  if (uidMatch) {
    uidSuffix = ` ${uidMatch[1]}`;
    baseText = baseText.slice(0, uidMatch.index).trim();
  }

  const key = baseText.toLowerCase();
  if (IOT_DETAIL_TEXT_MAP[key]) {
    return `${IOT_DETAIL_TEXT_MAP[key]}${uidSuffix}`;
  }

  // Bắt chuỗi động cảnh báo sai mật khẩu (hỗ trợ cả "(Offline)" và "(che do Offline)")
  const wrongPinMatch = baseText.match(
    /^Nhap sai mat khau ban phim (\d+) lan lien tiep(?:\s*\((?:che do\s+)?offline\))?$/i,
  );
  if (wrongPinMatch) {
    let offlineSuffix = "";
    if (/\(che do\s+offline\)$/i.test(baseText)) {
      offlineSuffix = " (chế độ Offline)";
    } else if (/\(offline\)$/i.test(baseText)) {
      offlineSuffix = " (Offline)";
    }
    return `Nhập sai mật khẩu bàn phím ${wrongPinMatch[1]} lần liên tiếp${offlineSuffix}${uidSuffix}`;
  }

  // Bắt chuỗi động cảnh báo quẹt thẻ sai
  const wrongCardMatch = baseText.match(
    /^Quet the (?:la\/sai|sai|khong hop le) (\d+) lan lien tiep(?:\s*\((?:che do\s+)?offline\))?$/i,
  );
  if (wrongCardMatch) {
    let offlineSuffix = "";
    if (/\(che do\s+offline\)$/i.test(baseText)) {
      offlineSuffix = " (chế độ Offline)";
    } else if (/\(offline\)$/i.test(baseText)) {
      offlineSuffix = " (Offline)";
    }
    return `Quẹt thẻ không hợp lệ ${wrongCardMatch[1]} lần liên tiếp${offlineSuffix}${uidSuffix}`;
  }

  return clean;
}

function maskUidSafe(uid = "") {
  const clean = String(uid || "").trim().toUpperCase();
  if (!clean) return "****";
  return clean.length > 4 ? `****${clean.slice(-4)}` : `****${clean}`;
}

// Bóc tách Họ tên & Phòng/Vai trò từ LyDo khi MaThe = NULL (log NFC chưa có thẻ hoặc thẻ đã bị xóa sau khi Thu hồi)
function extractActorFromReason(lyDo = "") {
  const clean = String(lyDo || "").trim();
  if (!clean) return null;

  const nfcBlocked = clean.match(/^(.+?)\s*\(([^)]+)\)\s+quét NFC bị chặn/i);
  if (nfcBlocked) {
    return {
      hoTen: nfcBlocked[1].trim(),
      tenPhong: nfcBlocked[2].trim(),
    };
  }

  const suffixWithRoom = clean.match(/\s-\s([^()-]+?)\s*\(([^)]+)\)\s*$/);
  if (suffixWithRoom) {
    return {
      hoTen: suffixWithRoom[1].trim(),
      tenPhong: suffixWithRoom[2].trim(),
    };
  }

  const suffixNameOnly = clean.match(/\s-\s([^()-]+?)\s*$/);
  if (suffixNameOnly) {
    return {
      hoTen: suffixNameOnly[1].trim(),
      tenPhong: null,
    };
  }

  return null;
}

// ===== HÀNG ĐỢI LỆNH ĐIỀU KHIỂN CỔNG XUỐNG ESP32 =====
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

function enqueueRemoteGateCommand(
  maKhu,
  { action, bypassLock = true, label = "Quan ly" },
) {
  const khuId = Number(maKhu);
  const queue = pendingRemoteCmdByKhu.get(khuId) || [];
  const cmd = {
    id: `CMD_${khuId}_${Date.now()}_${crypto.randomBytes(2).toString("hex")}`,
    action, // "OPEN" | "CLOSE"
    bypassLock: Boolean(bypassLock),
    label: toAsciiOLED(label) || "Quan ly",
    createdAt: Date.now(),
  };
  queue.push(cmd);
  if (queue.length > 5) queue.shift();
  pendingRemoteCmdByKhu.set(khuId, queue);
  return cmd;
}

function dequeueRemoteGateCommand(maKhu) {
  const khuId = Number(maKhu);
  const queue = pendingRemoteCmdByKhu.get(khuId);
  if (!queue || queue.length === 0) return null;

  const now = Date.now();
  while (queue.length > 0) {
    const cmd = queue.shift();
    if (now - cmd.createdAt <= REMOTE_OPEN_TTL_MS) {
      if (queue.length === 0) pendingRemoteCmdByKhu.delete(khuId);
      return cmd;
    }
  }
  pendingRemoteCmdByKhu.delete(khuId);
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

  for (const [maKhu, queue] of pendingRemoteCmdByKhu.entries()) {
    const valid = queue.filter((cmd) => now - cmd.createdAt <= REMOTE_OPEN_TTL_MS);
    if (valid.length === 0) pendingRemoteCmdByKhu.delete(maKhu);
    else pendingRemoteCmdByKhu.set(maKhu, valid);
  }

  cleanupExpiredAlerts();
}

const getUserId = (user) => Number(user?.MaND ?? user?.maND);
const getUserRole = (user) => user?.Quyen ?? user?.quyen ?? user?.vaiTro;
const isChuTro = (user) => getUserRole(user) === "ChuTro";
const isQuanLy = (user) => getUserRole(user) === "QuanLy";

// Truy vấn siêu nhanh chỉ đúng 1 người dùng (thay thế loadReferenceData() khi quét thẻ/NFC)
async function getFastCardAuthContext(maND, maKhu) {
  const todayVN = getTodayVN();
  const [[userRows], [rentalRows]] = await Promise.all([
    db.execute(
      `SELECT nd.MaND, nd.Quyen, nd.TrangThai, tt.HoTen
       FROM NguoiDung nd
       LEFT JOIN ThongTinCaNhan tt ON nd.MaND = tt.MaND
       WHERE nd.MaND = ?
       LIMIT 1`,
      [Number(maND)],
    ),
    db.execute(
      `SELECT p.MaPhong, p.TenPhong, p.MaKhu,
              DATE_FORMAT(ct.NgayDi, '%Y-%m-%d') AS NgayDi
       FROM ChiTietHopDongThue ct
       INNER JOIN HopDongThue hd ON ct.MaHDT = hd.MaHDT
       INNER JOIN Phong p ON hd.MaPhong = p.MaPhong
       WHERE ct.MaND = ?
         AND hd.TrangThai IN ('ConHieuLuc', 'HieuLuc', 'DangHieuLuc')
         AND (hd.NgayKT IS NULL OR hd.NgayKT >= ?)
       ORDER BY (p.MaKhu = ?) DESC, hd.MaHDT DESC
       LIMIT 5`,
      [Number(maND), todayVN, Number(maKhu)],
    ),
  ]);

  const userRow = userRows[0] || null;
  const activeRental =
    rentalRows.find((r) => !isMemberMovedOut(r.NgayDi, todayVN)) || null;

  return {
    quyen: userRow?.Quyen || null,
    trangThai: userRow?.TrangThai || null,
    hoTen: userRow?.HoTen || null,
    activeRental,
  };
}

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
    db.execute(
      `SELECT MaKhu, TenKhu, MaND, MaMoCua, TrangThai,
              TIME_FORMAT(GioKhoaCua, '%H:%i') AS GioKhoaCua,
              TIME_FORMAT(GioMoKhoaCua, '%H:%i') AS GioMoKhoaCua,
              BatGioiNghiem, TrangThaiCong
       FROM KhuTro
       ORDER BY MaKhu ASC`,
    ),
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
    db.execute(`SELECT MaND, Quyen, TrangThai FROM NguoiDung`),
  ]);

  const khuMap = new Map(khuTros.map((k) => [Number(k.MaKhu), k]));
  const phongMap = new Map(phongs.map((p) => [Number(p.MaPhong), p]));
  const profileMap = new Map(thongTinCaNhans.map((t) => [Number(t.MaND), t]));
  const roleMap = new Map(nguoiDungs.map((u) => [Number(u.MaND), u.Quyen]));
  const statusMap = new Map(nguoiDungs.map((u) => [Number(u.MaND), u.TrangThai]));
  const hdMap = new Map(hopDongs.map((h) => [Number(h.MaHDT), h]));

  const managedKhusByMaND = new Map();
  for (const k of khuTros) {
    const ownerId = Number(k.MaND);
    if (!ownerId) continue;
    const list = managedKhusByMaND.get(ownerId) || [];
    list.push(k);
    managedKhusByMaND.set(ownerId, list);
  }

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
    statusMap,
    managedKhusByMaND,
    activeRentalByMaND,
    lastRentalByMaND,
  };
}

function resolveUserContext(
  maND,
  {
    khuTros,
    khuMap,
    profileMap,
    roleMap,
    managedKhusByMaND,
    activeRentalByMaND,
    lastRentalByMaND,
  },
  preferredMaKhu = null,
) {
  const id = Number(maND);
  const profile = profileMap.get(id);
  const role = roleMap.get(id);
  const rental = activeRentalByMaND.get(id);
  const lastRental = lastRentalByMaND.get(id);
  const managedKhus = managedKhusByMaND.get(id) || [];
  const preferredId = preferredMaKhu ? Number(preferredMaKhu) : null;

  const matchedManagedKhu =
    (preferredId
      ? managedKhus.find((k) => Number(k.MaKhu) === preferredId)
      : null) ||
    managedKhus[0] ||
    null;

  const fallbackKhu =
    (preferredId ? khuMap.get(preferredId) : null) ||
    khuTros.find((k) => k.TrangThai === "HoatDong") ||
    khuTros[0] ||
    null;

  if (role === "ChuTro") {
    return {
      MaND: id,
      HoTen: profile?.HoTen || "Chủ trọ",
      SDT: safeDecrypt(profile?.SDT),
      MaPhong: null,
      TenPhong: "Chủ trọ",
      MaKhu: matchedManagedKhu
        ? Number(matchedManagedKhu.MaKhu)
        : fallbackKhu
          ? Number(fallbackKhu.MaKhu)
          : null,
      TenKhu:
        preferredId && khuMap.get(preferredId)
          ? khuMap.get(preferredId).TenKhu
          : matchedManagedKhu?.TenKhu ?? "Toàn hệ thống",
      ManagedKhuIds: khuTros.map((k) => Number(k.MaKhu)),
      VaiTroHienThi: "Chủ trọ",
    };
  }

  if (role === "QuanLy") {
    const tenKhuHienThi =
      preferredId && matchedManagedKhu
        ? matchedManagedKhu.TenKhu
        : managedKhus.length > 0
          ? managedKhus.map((k) => k.TenKhu).join(", ")
          : fallbackKhu?.TenKhu || "Chưa gán cơ sở";

    return {
      MaND: id,
      HoTen: profile?.HoTen || "Quản lý cơ sở",
      SDT: safeDecrypt(profile?.SDT),
      MaPhong: null,
      TenPhong:
        managedKhus.length > 0 ? "Quản lý cơ sở" : "Quản lý (Chưa gán cơ sở)",
      MaKhu: matchedManagedKhu
        ? Number(matchedManagedKhu.MaKhu)
        : fallbackKhu
          ? Number(fallbackKhu.MaKhu)
          : null,
      TenKhu: tenKhuHienThi,
      ManagedKhuIds: managedKhus.map((k) => Number(k.MaKhu)),
      VaiTroHienThi:
        managedKhus.length > 0 ? "Quản lý cơ sở" : "Quản lý (Chưa gán cơ sở)",
    };
  }

  return {
    MaND: id,
    HoTen: profile?.HoTen || "Chưa cập nhật",
    SDT: safeDecrypt(profile?.SDT),
    MaPhong: rental?.MaPhong ?? lastRental?.MaPhong ?? null,
    TenPhong:
      rental?.TenPhong ||
      (matchedManagedKhu
        ? "Quản lý cơ sở"
        : lastRental
          ? `${lastRental.TenPhong} (HĐ cũ)`
          : null),
    MaKhu:
      rental?.MaKhu ??
      (matchedManagedKhu
        ? Number(matchedManagedKhu.MaKhu)
        : lastRental?.MaKhu ?? null),
    TenKhu:
      rental?.TenKhu ??
      matchedManagedKhu?.TenKhu ??
      lastRental?.TenKhu ??
      null,
    ManagedKhuIds: matchedManagedKhu ? [Number(matchedManagedKhu.MaKhu)] : [],
    VaiTroHienThi: rental
      ? "Khách thuê"
      : matchedManagedKhu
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

function fallbackDisplayForSystemLog(phuongThuc) {
  switch (phuongThuc) {
    case "PIN":
      return { hoTen: "Mở bằng mật khẩu cổng", tenPhong: "Bàn phím cổng" };
    case "PIN_Offline":
      return { hoTen: "Mật khẩu dự phòng (Offline)", tenPhong: "Bàn phím cổng" };
    case "RemoteWeb":
      return { hoTen: "Quản lý / Chủ trọ (Từ xa)", tenPhong: "Điều khiển Web" };
    case "NFC":
      return { hoTen: "Mở cổng bằng NFC", tenPhong: "NFC điện thoại" };
    default:
      return { hoTen: "Thẻ không xác định", tenPhong: null };
  }
}

const TheRaVaoService = {
  isCurfewActiveForKhu,
  invalidateGatePolicyCache,
  capNhatPinHashOffline,

  // =========================================================
  // A. THIẾT BỊ IOT (ESP32 + RC522 + KEYPAD HX-543)
  // =========================================================
  async xacThucQuetThe({ maKhu, uid, secret }) {
    const khuId = Number(maKhu);
    const cleanUid = String(uid || "").trim().toUpperCase();
    const cleanSecret = String(secret || "").trim();

    if (!khuId || !cleanUid || !cleanSecret) {
      return {
        allow: false,
        reasonCode: "INVALID_CARD",
        message: "Thẻ không hợp lệ.",
      };
    }

    const maUIDHash = hashAccessCode(cleanUid);
    const maBiMatHash = hashAccessCode(cleanSecret);

    // Chạy song song tìm thẻ + kiểm tra chính sách cổng (cache 3s)
    const [the, khuPolicy] = await Promise.all([
      TheRaVaoModel.findByCredentials(maUIDHash, maBiMatHash),
      getGatePolicyCached(khuId),
    ]);

    // 1. Chặn tức thì nếu cổng đang Khóa cứng hoặc trong Giờ giới nghiêm (vẫn định danh nếu thẻ đã đăng ký)
    const isGateLocked = khuPolicy?.TrangThaiCong === "LOCKED";
    const isCurfewBlocked = Boolean(khuPolicy && isCurfewActiveForKhu(khuPolicy));

    if (isGateLocked || isCurfewBlocked) {
      let actorSuffix = ` (UID ${maskUidSafe(cleanUid)})`;
      if (the) {
        const fastCtx = await getFastCardAuthContext(Number(the.MaND), khuId);
        const laChuTro = fastCtx.quyen === "ChuTro";
        const laQuanLyKhu =
          fastCtx.quyen === "QuanLy" ||
          (khuPolicy && Number(khuPolicy.MaND) === Number(the.MaND));
        const vaiTroHoacPhong = laChuTro
          ? "Chủ trọ"
          : laQuanLyKhu
            ? "Quản lý cơ sở"
            : fastCtx.activeRental?.TenPhong || null;

        if (fastCtx.hoTen) {
          actorSuffix = ` - ${fastCtx.hoTen}${vaiTroHoacPhong ? ` (${vaiTroHoacPhong})` : ""}`;
        }
      }

      if (isGateLocked) {
        logAccessAsync({
          maThe: the?.MaThe || null,
          maKhu: khuId,
          phuongThuc: "RFID",
          ketQua: "ThatBai",
          lyDo: `Cố quẹt thẻ khi cổng đang khóa cứng${actorSuffix}`,
        });
        return {
          allow: false,
          reasonCode: "GATE_LOCKED",
          message: "Cổng hiện đang bị khóa cứng bởi quản lý.",
        };
      }

      logAccessAsync({
        maThe: the?.MaThe || null,
        maKhu: khuId,
        phuongThuc: "RFID",
        ketQua: "ThatBai",
        lyDo: `Cố quẹt thẻ trong giờ giới nghiêm (${khuPolicy.GioKhoaCua} - ${khuPolicy.GioMoKhoaCua})${actorSuffix}`,
      });
      return {
        allow: false,
        reasonCode: "CURFEW_ACTIVE",
        message: `Đang trong giờ giới nghiêm, cổng mở lại lúc ${khuPolicy.GioMoKhoaCua}.`,
      };
    }

    // 2. Xác thực thẻ vật lý
    if (!the) {
      return {
        allow: false,
        reasonCode: "INVALID_CARD",
        message: "Thẻ không hợp lệ.",
      };
    }

    if (the.TrangThai !== "HoatDong") {
      const trangThaiLabel = CARD_STATUS_LABELS[the.TrangThai] || the.TrangThai;
      logAccessAsync({
        maThe: the.MaThe,
        maKhu: khuId,
        phuongThuc: "RFID",
        ketQua: "ThatBai",
        lyDo: `Thẻ đang ở trạng thái ${trangThaiLabel}`,
      });
      return {
        allow: false,
        reasonCode: "CARD_LOCKED",
        message: "Thẻ đang bị khóa hoặc chưa kích hoạt.",
      };
    }

    // 3. Truy vấn nhanh chỉ đúng 1 người dùng sở hữu thẻ
    const maND = Number(the.MaND);
    const fastCtx = await getFastCardAuthContext(maND, khuId);

    if (fastCtx.trangThai && fastCtx.trangThai !== "HoatDong") {
      logAccessAsync({
        maThe: the.MaThe,
        maKhu: khuId,
        phuongThuc: "RFID",
        ketQua: "ThatBai",
        lyDo: "Tài khoản sở hữu thẻ đã ngừng hoạt động",
      });
      return {
        allow: false,
        reasonCode: "CARD_LOCKED",
        message: "Tài khoản đã ngừng hoạt động.",
      };
    }

    const laChuTro = fastCtx.quyen === "ChuTro";
    const laQuanLyKhu = khuPolicy && Number(khuPolicy.MaND) === maND;

    const labelPhong = laChuTro
      ? "Chu tro"
      : laQuanLyKhu
        ? "Quan ly"
        : fastCtx.activeRental?.TenPhong || "Cu dan";

    if (!laChuTro && !laQuanLyKhu) {
      if (!fastCtx.activeRental) {
        logAccessAsync({
          maThe: the.MaThe,
          maKhu: khuId,
          phuongThuc: "RFID",
          ketQua: "ThatBai",
          lyDo: "Hợp đồng thuê đã hết hiệu lực",
        });
        return {
          allow: false,
          reasonCode: "EXPIRED_CONTRACT",
          message: "Thẻ đã hết hiệu lực sử dụng.",
        };
      }
      if (Number(fastCtx.activeRental.MaKhu) !== khuId) {
        logAccessAsync({
          maThe: the.MaThe,
          maKhu: khuId,
          phuongThuc: "RFID",
          ketQua: "ThatBai",
          lyDo: "Quẹt thẻ không thuộc cơ sở này",
        });
        return {
          allow: false,
          reasonCode: "WRONG_FACILITY",
          message: "Thẻ không thuộc cơ sở này.",
        };
      }
    }

    // 4. Ghi lịch sử bất đồng bộ để phản hồi mở cửa ngay lập tức
    logAccessAsync({
      maThe: the.MaThe,
      maKhu: khuId,
      phuongThuc: "RFID",
      ketQua: "ThanhCong",
      lyDo: fastCtx.hoTen
        ? `Quẹt thẻ từ - ${fastCtx.hoTen}${fastCtx.activeRental?.TenPhong ? ` (${fastCtx.activeRental.TenPhong})` : ""}`
        : "Quẹt thẻ từ mở cổng",
    });

    return {
      allow: true,
      reasonCode: "OK",
      message: "Mở cổng thành công",
      data: {
        tenPhong: toAsciiOLED(labelPhong),
      },
    };
  },

  async layLenhGhiThe(maKhu, telemetry = {}) {
    cleanupExpiredSessions();
    const khuId = Number(maKhu);

    // Cập nhật trạng thái thiết bị ESP32 online
    deviceTelemetryByKhu.set(khuId, {
      doorState: String(telemetry.door || "CLOSED").toUpperCase(),
      curfewReported: String(telemetry.curfew || "0") === "1",
      lastSeenAt: Date.now(),
    });

    const khuPolicy = await getGatePolicyCached(khuId);
    const gateMode = khuPolicy?.TrangThaiCong || "NORMAL";
    const curfew = buildCurfewPayload(khuPolicy);
    const serverTime = Math.floor(Date.now() / 1000);

    // 1. Lệnh điều khiển từ Quản lý / Chủ trọ (OPEN bypassLock / CLOSE)
    const remoteGateCmd = dequeueRemoteGateCommand(khuId);

    // 2. Lệnh mở cửa từ NFC điện thoại
    const nfcCmd = dequeueRemoteDoorOpen(khuId);
    const doorPayload = nfcCmd
      ? {
          openDoor: true,
          bypassLock: Boolean(nfcCmd.bypassLock),
          source: "NFC",
          hoTen: nfcCmd.hoTen,
          tenPhong: nfcCmd.tenPhongAscii || "NFC",
        }
      : { openDoor: false };

    // 3. Bản băm PIN Offline mới nhất (nếu vừa đổi mật khẩu cửa trên Web)
    const cachedPinHash = offlinePinHashByKhu.get(khuId) || null;

    const basePayload = {
      serverTime,
      gateMode,
      curfew,
      ...(cachedPinHash ? { pinHash: cachedPinHash } : {}),
      ...(remoteGateCmd
        ? {
            remoteCmd: {
              id: remoteGateCmd.id,
              action: remoteGateCmd.action,
              bypassLock: remoteGateCmd.bypassLock,
              label: remoteGateCmd.label,
            },
          }
        : {}),
      ...doorPayload,
    };

    const sid = activeSessionByKhu.get(khuId);
    if (!sid) {
      return { ...basePayload, hasJob: false };
    }

    const session = sessionById.get(sid);
    if (!session || session.status !== "WAITING") {
      activeSessionByKhu.delete(khuId);
      return { ...basePayload, hasJob: false };
    }

    return {
      ...basePayload,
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
    let dupCardId = null;
    let dupActorMeta = {};

    if (dup) {
      const isSameOwner = Number(dup.MaND) === Number(session.maND);
      const isReusableOldCard = ["ThuHoi", "BiKhoa"].includes(dup.TrangThai);

      if (!isSameOwner && !isReusableOldCard) {
        session.lastError =
          "Phôi thẻ vừa đặt đang hoạt động cho tài khoản khác! Vui lòng Thu hồi thẻ cũ đó trước khi cấp lại mã mới.";
        session.updatedAt = Date.now();
        throw createServiceError(session.lastError, 409, "CONFLICT_DUPLICATE_UID");
      }

      dupCardId = Number(dup.MaThe);
      const ref = await loadReferenceData();
      const dupCtx = resolveUserContext(dup.MaND, ref);
      dupActorMeta = {
        actorName: dupCtx.HoTen || "",
        actorDisplay:
          dupCtx.HoTen && dupCtx.TenPhong
            ? `${dupCtx.HoTen} (${dupCtx.TenPhong})`
            : dupCtx.HoTen || "",
      };
    }

    if (session.mode === "NEW") {
      const existingUsable = await TheRaVaoModel.findUsableByMaND(session.maND);
      if (existingUsable.length > 0) {
        session.status = "ERROR";
        session.lastError = "Người dùng này đã có thẻ trên hệ thống.";
        session.updatedAt = Date.now();
        activeSessionByKhu.delete(session.maKhu);
        throw createServiceError(session.lastError, 409, "CONFLICT_CARD_EXISTS");
      }
    }

    const finalMaThe = await TheRaVaoModel.replaceOrReissueCard({
      mode: session.mode,
      maThe: session.maThe,
      maND: session.maND,
      maUIDHash,
      maBiMatHash,
      ghiChu:
        session.ghiChu ||
        (session.mode === "NEW" ? "Cấp thẻ mới" : "Cấp lại mã thẻ mới"),
      dupCardId,
      dupActorMeta,
    });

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

    // 1. Bảo vệ 2 lớp: Khóa cứng & Giờ giới nghiêm
    if (khu.TrangThaiCong === "LOCKED") {
      logAccessAsync({
        maThe: null,
        maKhu: khuId,
        phuongThuc: "PIN",
        ketQua: "ThatBai",
        lyDo: "Nhập mật khẩu bị chặn do cổng đang khóa cứng",
      });
      return {
        allow: false,
        reasonCode: "GATE_LOCKED",
        message: "Cổng hiện đang bị khóa cứng bởi quản lý.",
      };
    }

    if (isCurfewActiveForKhu(khu)) {
      logAccessAsync({
        maThe: null,
        maKhu: khuId,
        phuongThuc: "PIN",
        ketQua: "ThatBai",
        lyDo: `Nhập mật khẩu bị chặn trong giờ giới nghiêm (${khu.GioKhoaCua} - ${khu.GioMoKhoaCua})`,
      });
      return {
        allow: false,
        reasonCode: "CURFEW_ACTIVE",
        message: `Đang trong giờ giới nghiêm, cổng mở lại lúc ${khu.GioMoKhoaCua}.`,
      };
    }

    if (!khu.MatKhau) {
      return { allow: false, message: "Cơ sở chưa thiết lập mật khẩu cửa." };
    }

    const isValid = isBcryptHash(khu.MatKhau)
      ? await comparePassword(cleanPass, khu.MatKhau)
      : false;

    if (!isValid) {
      logAccessAsync({
        maThe: null,
        maKhu: khuId,
        phuongThuc: "PIN",
        ketQua: "ThatBai",
        lyDo: "Nhập sai mật khẩu trên bàn phím cổng",
      });
      return { allow: false, message: "Mật khẩu mở cửa không chính xác." };
    }

    // Đồng bộ bản băm PIN Offline & ghi nhận lịch sử mở cửa bằng PIN
    capNhatPinHashOffline(khuId, cleanPass);
    logAccessAsync({
      maThe: null,
      maKhu: khuId,
      phuongThuc: "PIN",
      ketQua: "ThanhCong",
      lyDo: `Mở cổng bằng mật khẩu bàn phím (${khu.TenKhu})`,
    });

    return {
      allow: true,
      message: "Mật khẩu hợp lệ! Đang mở cổng...",
      data: {
        maKhu: khuId,
        tenKhu: khu.TenKhu,
      },
    };
  },

  // Tiếp nhận log đồng bộ bù từ ESP32 (mở PIN Offline hoặc các lượt cố mở lúc khóa cứng/giới nghiêm)
  async ghiNhanNhatKyOffline({
    maKhu,
    phuongThuc,
    ketQua = "ThanhCong",
    chiTiet = "",
    thoiGianEpoch = 0,
  }) {
    const khuId = Number(maKhu);
    if (!Number.isInteger(khuId) || khuId <= 0) {
      throw createServiceError("Thiếu mã khu trọ khi đồng bộ nhật ký.", 400);
    }

    const cleanMethod = normalizeOfflineMethod(phuongThuc);
    const cleanResult =
      String(ketQua || "").trim() === "ThatBai" ? "ThatBai" : "ThanhCong";

    const maLS = await LichSuTheModel.create({
      maThe: null,
      maKhu: khuId,
      phuongThuc: cleanMethod,
      ketQua: cleanResult,
      lyDo: normalizeIotDetailText(chiTiet, "Đồng bộ nhật ký từ thiết bị cổng"),
      thoiGianEpoch: Number(thoiGianEpoch) || 0,
    });

    return { maLS, synced: true };
  },

  // Ghi nhận cảnh báo an ninh từ ESP32 -> dùng ThongBaoModel.createThongBao & Socket realtime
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
    const cleanChiTiet = normalizeIotDetailText(chiTiet, "");

    const tieuDe = isCardAlert
      ? `[Cảnh báo cổng - ${tenKhu}] Quẹt thẻ lạ/sai ${soLanSai} lần liên tiếp`
      : `[Cảnh báo cổng - ${tenKhu}] Nhập sai mật khẩu ${soLanSai} lần liên tiếp`;

    const noiDung = isCardAlert
      ? `Phát hiện quẹt thẻ không hợp lệ ${soLanSai} lần liên tiếp tại cổng ${tenKhu}. Đầu đọc RFID đã tự khóa ${khoaPhut} phút (bàn phím mật khẩu và NFC vẫn hoạt động).${cleanChiTiet ? ` Chi tiết: ${cleanChiTiet}` : ""}`
      : `Phát hiện nhập sai mật khẩu ${soLanSai} lần liên tiếp tại cổng ${tenKhu}. Bàn phím đã tự khóa ${khoaPhut} phút (thẻ RFID và NFC vẫn hoạt động).${cleanChiTiet ? ` Chi tiết: ${cleanChiTiet}` : ""}`;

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
      chiTiet: cleanChiTiet,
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
        "[CanhBaoAnNinh] Ghi bảng ThongBao bỏ qua:",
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
  // B. ĐIỀU KHIỂN CỔNG CHO QUẢN LÝ & CHỦ TRỌ (KHÓA CỨNG / MỞ / ĐÓNG / SỰ CỐ)
  // =========================================================
  async getTrangThaiCong(user, { maKhu } = {}) {
    const maND = getUserId(user);
    const khuList = isQuanLy(user)
      ? await KhuTroModel.getByMaND(maND)
      : await KhuTroModel.getAll();

    const filtered =
      isChuTro(user) && maKhu
        ? khuList.filter((k) => Number(k.MaKhu) === Number(maKhu))
        : khuList;

    const now = Date.now();
    return filtered.map((k) => {
      const khuId = Number(k.MaKhu);
      const telemetry = deviceTelemetryByKhu.get(khuId) || null;
      const isOnline = telemetry ? now - telemetry.lastSeenAt <= 15000 : false;
      const curfewActive = isCurfewActiveForKhu(k);

      return {
        MaKhu: khuId,
        TenKhu: k.TenKhu,
        TrangThai: k.TrangThai,
        TrangThaiCong: k.TrangThaiCong || "NORMAL",
        GioKhoaCua: k.GioKhoaCua || null,
        GioMoKhoaCua: k.GioMoKhoaCua || null,
        BatGioiNghiem:
          Boolean(k.BatGioiNghiem) && Boolean(k.GioKhoaCua && k.GioMoKhoaCua),
        DangTrongGioGioiNghiem: curfewActive,
        ThietBiOnline: isOnline,
        TrangThaiCuaThucTe: isOnline ? telemetry.doorState : "UNKNOWN",
        LanDongBoCuoi: telemetry
          ? new Date(telemetry.lastSeenAt).toISOString()
          : null,
      };
    });
  },

  async dieuKhienCong(user, maKhu, { action, lyDo = "" } = {}) {
    const khuId = Number(maKhu);
    if (!Number.isInteger(khuId) || khuId <= 0) {
      throw createServiceError("Thông tin cơ sở không hợp lệ.", 400);
    }

    const cleanAction = String(action || "").trim().toUpperCase();
    const validActions = ["OPEN", "CLOSE", "LOCK", "UNLOCK", "OPEN_HOLD"];
    if (!validActions.includes(cleanAction)) {
      throw createServiceError(
        "Hành động điều khiển cổng không hợp lệ (OPEN, CLOSE, LOCK, UNLOCK, OPEN_HOLD).",
        400,
      );
    }

    const khu = await KhuTroModel.getById(khuId);
    if (!khu) {
      throw createServiceError("Không tìm thấy cơ sở cần điều khiển.", 404);
    }

    const maND = getUserId(user);
    if (isQuanLy(user) && Number(khu.MaND) !== maND) {
      throw createServiceError(
        "Bạn chỉ có quyền điều khiển cổng tại cơ sở mình phụ trách.",
        403,
      );
    }

    const [profileRows] = await db.execute(
      `SELECT HoTen FROM ThongTinCaNhan WHERE MaND = ? LIMIT 1`,
      [maND],
    );
    const actorRole = isChuTro(user) ? "Chủ trọ" : "Quản lý";
    const actorName = profileRows[0]?.HoTen || user?.HoTen || actorRole;
    const noteText = String(lyDo || "").trim();

    let nextGateMode = khu.TrangThaiCong || "NORMAL";
    let message = "";
    let logDetail = "";

    if (cleanAction === "LOCK") {
      nextGateMode = "LOCKED";
      await KhuTroModel.updateTrangThaiCong(khuId, "LOCKED");
      invalidateGatePolicyCache(khuId);
      enqueueRemoteGateCommand(khuId, {
        action: "CLOSE",
        bypassLock: true,
        label: actorRole === "Chủ trọ" ? "Chu tro" : "Quan ly",
      });
      message = `Đã KHÓA CỨNG cổng ${khu.TenKhu}! Toàn bộ thẻ từ, mật khẩu và NFC đều đã bị vô hiệu hóa.`;
      logDetail = `${actorRole} ${actorName} bật khóa cứng cổng${noteText ? ` - ${noteText}` : ""}`;
    } else if (cleanAction === "UNLOCK") {
      nextGateMode = "NORMAL";
      await KhuTroModel.updateTrangThaiCong(khuId, "NORMAL");
      invalidateGatePolicyCache(khuId);
      message = `Đã gỡ khóa cứng cổng ${khu.TenKhu}, hệ thống hoạt động trở lại bình thường.`;
      logDetail = `${actorRole} ${actorName} gỡ khóa cứng cổng${noteText ? ` - ${noteText}` : ""}`;
    } else if (cleanAction === "OPEN_HOLD") {
      nextGateMode = "OPEN_HOLD";
      await KhuTroModel.updateTrangThaiCong(khuId, "OPEN_HOLD");
      invalidateGatePolicyCache(khuId);
      message = `Đã bật chế độ MỞ GIỮ CỬA liên tục cho ${khu.TenKhu} (sự cố khẩn cấp).`;
      logDetail = `${actorRole} ${actorName} bật mở giữ cửa sự cố${noteText ? ` - ${noteText}` : ""}`;
    } else if (cleanAction === "CLOSE") {
      if (khu.TrangThaiCong === "OPEN_HOLD") {
        nextGateMode = "NORMAL";
        await KhuTroModel.updateTrangThaiCong(khuId, "NORMAL");
        invalidateGatePolicyCache(khuId);
      }
      enqueueRemoteGateCommand(khuId, {
        action: "CLOSE",
        bypassLock: true,
        label: actorRole === "Chủ trọ" ? "Chu tro" : "Quan ly",
      });
      message = `Đã gửi lệnh ĐÓNG CỬA ngay lập tức tới cổng ${khu.TenKhu}.`;
      logDetail = `${actorRole} ${actorName} bấm đóng cửa từ xa${noteText ? ` - ${noteText}` : ""}`;
    } else {
      // OPEN: Mở 1 lượt xuyên giờ giới nghiêm & xuyên khóa cứng cho cư dân về khuya / sự cố
      enqueueRemoteGateCommand(khuId, {
        action: "OPEN",
        bypassLock: true,
        label: actorRole === "Chủ trọ" ? "Chu tro" : "Quan ly",
      });
      const isSpecial =
        khu.TrangThaiCong === "LOCKED" || isCurfewActiveForKhu(khu);
      message = isSpecial
        ? `Đã gửi lệnh MỞ CỬA ĐẶC CÁCH (vượt khóa/giới nghiêm) tới cổng ${khu.TenKhu}!`
        : `Đã gửi lệnh MỞ CỬA từ xa tới cổng ${khu.TenKhu}!`;
      logDetail = `${actorRole} ${actorName} bấm mở cửa từ xa${isSpecial ? " (đặc cách)" : ""}${noteText ? ` - ${noteText}` : ""}`;
    }

    await LichSuTheModel.create({
      maThe: null,
      maKhu: khuId,
      phuongThuc: "RemoteWeb",
      ketQua: "ThanhCong",
      lyDo: logDetail,
    });

    return {
      maKhu: khuId,
      tenKhu: khu.TenKhu,
      action: cleanAction,
      trangThaiCong: nextGateMode,
      message,
    };
  },

  // =========================================================
  // C. NGƯỜI THUÊ & MỞ CỔNG BẰNG NFC ĐIỆN THOẠI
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
    const [fastCtx, userCards] = await Promise.all([
      getFastCardAuthContext(maND, maKhu),
      TheRaVaoModel.findByMaND(maND),
    ]);

    const hoTen = fastCtx.hoTen || user?.HoTen || "Cư dân";
    const rental = fastCtx.activeRental;
    const targetCard =
      userCards.find((c) => c.TrangThai === "HoatDong") || userCards[0] || null;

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

    if (khu.TrangThaiCong === "LOCKED") {
      logAccessAsync({
        maThe: targetCard?.MaThe || null,
        maKhu,
        phuongThuc: "NFC",
        ketQua: "ThatBai",
        lyDo: `${hoTen} (${tenPhong}) quét NFC bị chặn do cổng đang khóa cứng`,
      });
      throw createServiceError(
        "Cổng hiện đang bị khóa cứng bởi quản lý. Không thể mở bằng NFC lúc này!",
        403,
        "GATE_LOCKED",
      );
    }

    if (isCurfewActiveForKhu(khu)) {
      logAccessAsync({
        maThe: targetCard?.MaThe || null,
        maKhu,
        phuongThuc: "NFC",
        ketQua: "ThatBai",
        lyDo: `${hoTen} (${tenPhong}) quét NFC bị chặn trong giờ giới nghiêm (${khu.GioKhoaCua} - ${khu.GioMoKhoaCua})`,
      });
      throw createServiceError(
        `Đang trong giờ giới nghiêm (${khu.GioKhoaCua} - ${khu.GioMoKhoaCua}). Vui lòng liên hệ quản lý nếu cần mở cửa khẩn cấp!`,
        403,
        "CURFEW_ACTIVE",
      );
    }

    enqueueRemoteDoorOpen(maKhu, {
      hoTen,
      tenPhong,
      bypassLock: false,
    });

    logAccessAsync({
      maThe: targetCard?.MaThe || null,
      maKhu,
      phuongThuc: "NFC",
      ketQua: "ThanhCong",
      lyDo: `Quét NFC điện thoại - ${hoTen} (${tenPhong})`,
    });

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
          GioKhoaCua: khuInfo?.GioKhoaCua || null,
          GioMoKhoaCua: khuInfo?.GioMoKhoaCua || null,
          BatGioiNghiem: Boolean(khuInfo?.BatGioiNghiem),
          TrangThaiCong: khuInfo?.TrangThaiCong || "NORMAL",
        }
      : null;

    const lichSu = lichSuRaw.map((ls) => ({
      MaLS: ls.MaLS,
      MaThe: ls.MaThe,
      PhuongThuc: ls.PhuongThuc || "RFID",
      KetQua: ls.KetQua || "ThanhCong",
      LyDo: ls.LyDo ? normalizeIotDetailText(ls.LyDo, ls.LyDo) : null,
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

    const dsThe = await TheRaVaoModel.findUsableByMaND(maND);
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
  // D. CHỦ TRỌ & QUẢN LÝ (QUẢN LÝ THẺ & LỊCH SỬ RA VÀO)
  // =========================================================
  async getDanhSachThe(user, { maKhu, trangThai, keyword } = {}) {
    const [ref, allCards, [scanCountRows]] = await Promise.all([
      loadReferenceData(),
      TheRaVaoModel.findAll(),
      db.execute(
        `SELECT MaThe, COUNT(*) AS cnt FROM LichSuThe WHERE MaThe IS NOT NULL GROUP BY MaThe`,
      ),
    ]);

    const scanCountMap = new Map(
      scanCountRows.map((r) => [Number(r.MaThe), Number(r.cnt || 0)]),
    );

    const khuTroList = isQuanLy(user)
      ? ref.khuTros.filter((k) => Number(k.MaND) === getUserId(user))
      : ref.khuTros;

    const allowedKhuIds = new Set(khuTroList.map((k) => Number(k.MaKhu)));
    const kw = (keyword || "").trim().toLowerCase();
    const filterMaKhu = isChuTro(user) && maKhu ? Number(maKhu) : null;

    const data = allCards
      .map((t) => {
        const ctx = resolveUserContext(t.MaND, ref, filterMaKhu);
        const soLuotQuet = scanCountMap.get(Number(t.MaThe)) || 0;
        const coTheXoa =
          t.TrangThai === "ThuHoi" ||
          (t.TrangThai === "BiKhoa" && soLuotQuet === 0);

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
          ManagedKhuIds: ctx.ManagedKhuIds,
          VaiTroHienThi: ctx.VaiTroHienThi,
        };
      })
      .filter((item) => {
        const itemKhuIds =
          item.ManagedKhuIds && item.ManagedKhuIds.length > 0
            ? item.ManagedKhuIds
            : item.MaKhu
              ? [Number(item.MaKhu)]
              : [];

        if (isQuanLy(user)) {
          const inScope = itemKhuIds.some((id) => allowedKhuIds.has(Number(id)));
          if (!inScope) return false;
        }
        if (filterMaKhu) {
          const role = ref.roleMap.get(Number(item.MaND));
          if (role !== "ChuTro") {
            const matchFilter = itemKhuIds.includes(filterMaKhu);
            if (!matchFilter) return false;
          }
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

  // Hiển thị đầy đủ Chủ trọ, Quản lý (kể cả thẻ cũ đã ThuHoi / chưa gán cơ sở / phụ trách nhiều cơ sở) & Khách thuê
  async getNguoiChuaCoThe(user, { maKhu } = {}) {
    const ref = await loadReferenceData();
    const khuTroList = isQuanLy(user)
      ? ref.khuTros.filter((k) => Number(k.MaND) === getUserId(user))
      : ref.khuTros;

    const allowedKhuIds = new Set(khuTroList.map((k) => Number(k.MaKhu)));
    const allowedKhuIdList = [...allowedKhuIds];
    const filterMaKhu = isChuTro(user) && maKhu ? Number(maKhu) : null;

    const [usersWithUsableCardArr, eligibleStaffRows] = await Promise.all([
      TheRaVaoModel.findUsersWithUsableCard(),
      TheRaVaoModel.findActiveStaffWithoutUsableCard({
        maKhuIds: allowedKhuIdList,
        includeChuTro: isChuTro(user),
      }),
    ]);

    const usersWithUsableCard = new Set(usersWithUsableCardArr);
    const candidateIds = new Set();

    // 1. Nhân sự Quản lý & Chủ trọ đang hoạt động chưa có thẻ khả dụng
    for (const staff of eligibleStaffRows) {
      candidateIds.add(Number(staff.MaND));
    }

    // 2. Khách thuê đang có hợp đồng còn hiệu lực trong phạm vi cơ sở
    for (const [maND, rental] of ref.activeRentalByMaND.entries()) {
      if (
        allowedKhuIds.has(Number(rental.MaKhu)) &&
        ref.statusMap.get(Number(maND)) === "HoatDong"
      ) {
        candidateIds.add(Number(maND));
      }
    }

    const data = [];
    for (const maND of candidateIds) {
      if (usersWithUsableCard.has(maND)) continue;

      const role = ref.roleMap.get(maND);
      const ctx = resolveUserContext(maND, ref, filterMaKhu);

      if (role === "ChuTro") {
        if (!isChuTro(user) || !ctx.MaKhu) continue;
        data.push(ctx);
        continue;
      }

      if (role === "QuanLy") {
        const managedIds = ctx.ManagedKhuIds || [];
        if (isQuanLy(user)) {
          const inOwnScope = managedIds.some((id) => allowedKhuIds.has(id));
          if (!inOwnScope) continue;
        } else if (filterMaKhu) {
          if (managedIds.length > 0 && !managedIds.includes(filterMaKhu)) {
            continue;
          }
        }
        if (!ctx.MaKhu) continue;
        data.push(ctx);
        continue;
      }

      // Khách thuê
      if (!ctx.MaKhu || !allowedKhuIds.has(Number(ctx.MaKhu))) continue;
      if (filterMaKhu && Number(ctx.MaKhu) !== filterMaKhu) continue;
      data.push(ctx);
    }

    const rolePriority = (item) => {
      const r = ref.roleMap.get(Number(item.MaND));
      if (r === "ChuTro") return 0;
      if (r === "QuanLy") return 1;
      return 2;
    };

    data.sort((a, b) => {
      const diff = rolePriority(a) - rolePriority(b);
      if (diff !== 0) return diff;
      return `${a.TenKhu || ""}_${a.TenPhong || ""}_${a.HoTen}`.localeCompare(
        `${b.TenKhu || ""}_${b.TenPhong || ""}_${b.HoTen}`,
        "vi",
      );
    });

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
      const myKhuIds = new Set(
        ref.khuTros
          .filter((k) => Number(k.MaND) === getUserId(user))
          .map((k) => Number(k.MaKhu)),
      );
      const targetKhuIds =
        ctx.ManagedKhuIds && ctx.ManagedKhuIds.length > 0
          ? ctx.ManagedKhuIds
          : ctx.MaKhu
            ? [Number(ctx.MaKhu)]
            : [];
      const allowed = targetKhuIds.some((id) => myKhuIds.has(Number(id)));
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
      CoTheXoa:
        the.TrangThai === "ThuHoi" ||
        (the.TrangThai === "BiKhoa" && soLuotQuet === 0),
      HoTen: ctx.HoTen,
      SDT: ctx.SDT,
      MaPhong: ctx.MaPhong,
      TenPhong: ctx.TenPhong,
      MaKhu: ctx.MaKhu,
      TenKhu: ctx.TenKhu,
      VaiTroHienThi: ctx.VaiTroHienThi,
    };
  },

  async batDauPhienGhi(user, { mode, maND, maThe, maKhu, ghiChu }) {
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
      const existingUsable = await TheRaVaoModel.findUsableByMaND(targetMaND);
      if (existingUsable.length > 0) {
        throw createServiceError(
          "Người dùng này đã có thẻ ra vào. Vui lòng dùng chức năng Cấp lại thẻ.",
          400,
        );
      }
    }

    const targetRole = ref.roleMap.get(targetMaND);
    const targetStatus = ref.statusMap.get(targetMaND);
    const hasActiveRental = ref.activeRentalByMaND.has(targetMaND);
    const isStaff = targetRole === "ChuTro" || targetRole === "QuanLy";

    if (targetStatus !== "HoatDong") {
      throw createServiceError(
        "Tài khoản này đang ngừng hoạt động, không thể cấp thẻ ra vào.",
        400,
      );
    }

    if (!isStaff && !hasActiveRental) {
      throw createServiceError(
        "Người dùng này hiện không có hợp đồng thuê còn hiệu lực để cấp/cấp lại thẻ.",
        400,
      );
    }

    const requestedMaKhu = maKhu ? Number(maKhu) : null;
    const ctx = resolveUserContext(targetMaND, ref, requestedMaKhu);

    let resolvedMaKhu = ctx.MaKhu ? Number(ctx.MaKhu) : null;
    if (requestedMaKhu && ref.khuMap.has(requestedMaKhu) && isStaff) {
      const managedIds = ctx.ManagedKhuIds || [];
      if (
        targetRole === "ChuTro" ||
        managedIds.length === 0 ||
        managedIds.includes(requestedMaKhu)
      ) {
        resolvedMaKhu = requestedMaKhu;
      }
    }

    if (!resolvedMaKhu) {
      throw createServiceError(
        "Chưa xác định được cơ sở có đầu đọc RC522 để ghi thẻ.",
        400,
      );
    }

    const resolvedKhu = ref.khuMap.get(resolvedMaKhu);

    if (isQuanLy(user)) {
      const allowed = ref.khuTros.some(
        (k) =>
          Number(k.MaND) === getUserId(user) &&
          Number(k.MaKhu) === resolvedMaKhu,
      );
      if (!allowed) {
        throw createServiceError(
          "Bạn không có quyền cấp thẻ cho người thuộc cơ sở khác.",
          403,
        );
      }
    }

    const oldSid = activeSessionByKhu.get(resolvedMaKhu);
    if (oldSid && sessionById.has(oldSid)) {
      const oldSession = sessionById.get(oldSid);
      if (oldSession.status === "WAITING") {
        oldSession.status = "CANCELLED";
        oldSession.updatedAt = Date.now();
      }
    }

    const sessionId = `S${resolvedMaKhu}_${Date.now()}_${crypto.randomBytes(2).toString("hex")}`;
    const secret = taoMaBiMat(resolvedMaKhu);
    const now = Date.now();

    const session = {
      sessionId,
      mode,
      maThe: targetMaThe,
      maND: targetMaND,
      hoTen: ctx.HoTen,
      tenPhong: ctx.TenPhong,
      maKhu: resolvedMaKhu,
      tenKhu: resolvedKhu?.TenKhu || ctx.TenKhu,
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
    activeSessionByKhu.set(resolvedMaKhu, sessionId);

    return {
      sessionId,
      mode,
      maThe: targetMaThe,
      maKhu: resolvedMaKhu,
      tenKhu: session.tenKhu,
      timeoutSec: WRITE_SESSION_TTL_MS / 1000,
      expiresAt: session.expiresAt,
      message: `Đã gửi lệnh xuống đầu đọc RC522 (${session.tenKhu}). Vui lòng đặt phôi thẻ lên thiết bị trong 60 giây!`,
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
      const myKhuIds = new Set(
        ref.khuTros
          .filter((k) => Number(k.MaND) === getUserId(user))
          .map((k) => Number(k.MaKhu)),
      );
      const targetKhuIds =
        ctx.ManagedKhuIds && ctx.ManagedKhuIds.length > 0
          ? ctx.ManagedKhuIds
          : ctx.MaKhu
            ? [Number(ctx.MaKhu)]
            : [];
      const allowed = targetKhuIds.some((id) => myKhuIds.has(Number(id)));
      if (!allowed) {
        throw createServiceError(
          "Bạn không có quyền thao tác trên thẻ thuộc cơ sở khác.",
          403,
        );
      }
    }

    if (trangThai === "HoatDong") {
      const targetRole = ref.roleMap.get(Number(the.MaND));
      const targetStatus = ref.statusMap.get(Number(the.MaND));
      const isStaff = targetRole === "ChuTro" || targetRole === "QuanLy";
      const hasActiveRental = ref.activeRentalByMaND.has(Number(the.MaND));
      if (targetStatus !== "HoatDong") {
        throw createServiceError(
          "Không thể mở khóa thẻ vì tài khoản sở hữu đã ngừng hoạt động.",
          409,
          "CONFLICT_INACTIVE_USER",
        );
      }
      if (!isStaff && !hasActiveRental) {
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

  // Xóa thẻ khỏi CSDL sau khi đã Thu hồi (giữ nguyên nhật ký lịch sử với MaThe = NULL)
  async xoaThe(user, maThe) {
    const the = await TheRaVaoModel.findById(maThe);
    if (!the) {
      throw createServiceError("Không tìm thấy thẻ cần xóa.", 404);
    }

    const ref = await loadReferenceData();
    const ctx = resolveUserContext(the.MaND, ref);

    if (isQuanLy(user)) {
      const myKhuIds = new Set(
        ref.khuTros
          .filter((k) => Number(k.MaND) === getUserId(user))
          .map((k) => Number(k.MaKhu)),
      );
      const targetKhuIds =
        ctx.ManagedKhuIds && ctx.ManagedKhuIds.length > 0
          ? ctx.ManagedKhuIds
          : ctx.MaKhu
            ? [Number(ctx.MaKhu)]
            : [];
      const allowed = targetKhuIds.some((id) => myKhuIds.has(Number(id)));
      if (!allowed) {
        throw createServiceError(
          "Bạn không có quyền xóa thẻ thuộc cơ sở khác.",
          403,
        );
      }
    }

    const actorDisplay =
      ctx.HoTen && ctx.TenPhong
        ? `${ctx.HoTen} (${ctx.TenPhong})`
        : ctx.HoTen || "";

    const delResult = await TheRaVaoModel.deleteSafe(maThe, {
      actorName: ctx.HoTen || "",
      actorDisplay,
    });
    if (!delResult.deleted) {
      throw createServiceError(
        delResult.message || "Không thể xóa thẻ ra vào.",
        delResult.statusCode || 409,
        delResult.code,
      );
    }

    return { maThe, deleted: true };
  },

  // Lịch sử ra vào tổng hợp theo MaKhu: hiển thị đủ RFID, PIN, PIN_Offline, NFC, RemoteWeb
  async getLichSuRaVao(
    user,
    { maKhu, tuNgay, denNgay, phuongThuc, ketQua, keyword } = {},
  ) {
    const [ref, allCards] = await Promise.all([
      loadReferenceData(),
      TheRaVaoModel.findAll(),
    ]);

    const khuTroList = isQuanLy(user)
      ? ref.khuTros.filter((k) => Number(k.MaND) === getUserId(user))
      : ref.khuTros;

    const allowedKhuIds = new Set(khuTroList.map((k) => Number(k.MaKhu)));
    const targetKhuIds =
      isChuTro(user) && maKhu && allowedKhuIds.has(Number(maKhu))
        ? [Number(maKhu)]
        : [...allowedKhuIds];

    const canhBao = filterAlertsForScope(
      allowedKhuIds,
      isChuTro(user) ? maKhu : undefined,
    );

    if (targetKhuIds.length === 0) {
      return {
        data: [],
        khuTroList: khuTroList.map((k) => ({ MaKhu: k.MaKhu, TenKhu: k.TenKhu })),
        canhBao,
      };
    }

    const cardContextMap = new Map();
    for (const c of allCards) {
      cardContextMap.set(Number(c.MaThe), resolveUserContext(c.MaND, ref));
    }

    const logs = await LichSuTheModel.findByMaKhuList(targetKhuIds, {
      tuNgay,
      denNgay,
      phuongThuc,
      ketQua,
      limit: 300,
    });

    const kw = (keyword || "").trim().toLowerCase();
    const data = logs
      .map((ls) => {
        const card = ls.MaThe ? cardContextMap.get(Number(ls.MaThe)) : null;
        const khu = ref.khuMap.get(Number(ls.MaKhu));
        const method = ls.PhuongThuc || "RFID";
        const fallback = fallbackDisplayForSystemLog(method);
        const normalizedReason = ls.LyDo
          ? normalizeIotDetailText(ls.LyDo, ls.LyDo)
          : null;
        const parsedActor =
          !card && (method === "NFC" || method === "RFID")
            ? extractActorFromReason(normalizedReason)
            : null;

        return {
          MaLS: ls.MaLS,
          MaThe: ls.MaThe,
          PhuongThuc: method,
          KetQua: ls.KetQua || "ThanhCong",
          LyDo: normalizedReason,
          ThoiGianQuet: ls.ThoiGianQuet,
          NgayQuetThe: ls.NgayQuetThe,
          GioQuetThe: ls.GioQuetThe,
          MaND: card?.MaND || null,
          HoTen: card?.HoTen || parsedActor?.hoTen || fallback.hoTen,
          TenPhong: card?.TenPhong || parsedActor?.tenPhong || fallback.tenPhong,
          MaKhu: Number(ls.MaKhu),
          TenKhu: khu?.TenKhu || card?.TenKhu || null,
        };
      })
      .filter((item) => {
        if (!kw) return true;
        return `${item.HoTen} ${item.TenPhong || ""} ${item.TenKhu || ""} ${item.PhuongThuc} ${item.LyDo || ""}`
          .toLowerCase()
          .includes(kw);
      });

    return {
      data,
      khuTroList: khuTroList.map((k) => ({ MaKhu: k.MaKhu, TenKhu: k.TenKhu })),
      canhBao,
    };
  },
};

module.exports = TheRaVaoService;