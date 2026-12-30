// src/security_nvs.cpp - Module Bảo mật Cục bộ, Đồng hồ UTC+7 & Lưu trữ Flash NVS
// Chịu trách nhiệm:
//   1. Quy đổi thời gian, đồng bộ đồng hồ từ Backend và kiểm tra khung Giờ giới nghiêm (UTC+7).
//   2. Băm mật khẩu PIN dự phòng bằng HMAC-SHA256 (mbedTLS) và so khớp hằng thời gian (chống Timing Attack).
//   3. Lưu & khôi phục cấu hình bền vững trong bộ nhớ Flash NVS (không mất khi mất điện / khởi động lại).

#include "security_nvs.h"
#include "config.h"
#include "secrets.h"

#include <Preferences.h>
#include <mbedtls/md.h>
#include <time.h>
#include <sys/time.h>

// ===== BIẾN NỘI BỘ LƯU TRỮ NVS & HASH PIN OFFLINE =====
static Preferences secPrefs;           // Đối tượng thao tác phân vùng Flash NVS (namespace "gate_sec")
static String g_cachedPinHash = "";    // Bản băm HMAC-SHA256 (64 ký tự hex) của mã PIN cổng đang lưu trong RAM/NVS

// ===== CẤU HÌNH CHÍNH SÁCH CỔNG & GIỜ GIỚI NGHIÊM (DÙNG TRÊN CORE 1) =====
uint8_t g_gateMode = GATE_NORMAL;      // Chế độ cổng hiện tại: GATE_NORMAL / GATE_LOCKED / GATE_OPEN_HOLD
bool g_curfewEnabled = false;          // Bật/tắt chế độ giờ giới nghiêm
int16_t g_curfewStartMin = 0;          // Giờ bắt đầu khóa tính theo phút trong ngày — mặc định 00:00 (0 phút)
int16_t g_curfewEndMin   = 360;        // Giờ mở lại tính theo phút trong ngày — mặc định 06:00 (360 phút)

// ===== CỜ CHIA SẺ ĐA LUỒNG (CORE 1 <-> CORE 0 / LCD) =====
volatile bool g_hasOfflinePin = false;      // true khi đã có bản băm PIN 64 ký tự hợp lệ để xác thực Offline
volatile uint8_t g_sharedGateMode = GATE_NORMAL;
volatile bool g_sharedCurfewActive = false; // Cho Core 0 gửi kèm query &curfew=1/0 khi poll Backend

// =========================================================================
// ===== NHÓM 1: ĐỊNH DẠNG THỜI GIAN & XỬ LÝ GIỜ GIỚI NGHIÊM (UTC+7) =======
// =========================================================================

// Đổi thời gian còn lại (ms) sang chuỗi "MM:SS" (làm tròn lên theo giây) để hiển thị đếm ngược khóa 5P trên LCD
String formatCountdownMMSS(unsigned long remainMs) {
  unsigned long totalSec = (remainMs + 999) / 1000;
  unsigned long mins = totalSec / 60;
  unsigned long secs = totalSec % 60;
  char buf[8];
  snprintf(buf, sizeof(buf), "%02lu:%02lu", mins, secs);
  return String(buf);
}

// Đổi tổng số phút trong ngày (0..1439) sang chuỗi "HH:MM" (VD: 360 -> "06:00")
String formatMinutesHHMM(int totalMin) {
  totalMin = ((totalMin % 1440) + 1440) % 1440;
  char buf[6];
  snprintf(buf, sizeof(buf), "%02d:%02d", totalMin / 60, totalMin % 60);
  return String(buf);
}

// Chuyển chuỗi "HH:MM" từ Backend sang tổng số phút trong ngày (trả fallbackMin nếu chuỗi lỗi)
int parseHHMMToMinutes(const char* str, int fallbackMin) {
  if (!str || strlen(str) < 4) return fallbackMin;
  int hh = -1, mm = -1;
  if (sscanf(str, "%d:%d", &hh, &mm) == 2) {
    if (hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59) {
      return hh * 60 + mm;
    }
  }
  return fallbackMin;
}

// Lấy giờ và phút hiện tại theo múi giờ Việt Nam (UTC+7)
// Cộng thẳng +7*3600 giây vào epoch UTC để không bị phụ thuộc biến môi trường TZ của ESP-IDF
bool getVietnamHourMin(int &outHour, int &outMin) {
  time_t nowUtc = time(nullptr);
  if ((int64_t)nowUtc < MIN_VALID_EPOCH) return false; // Đồng hồ chưa từng đồng bộ NTP/Server
  time_t vnSec = nowUtc + 7 * 3600;
  struct tm tmVn;
  gmtime_r(&vnSec, &tmVn);
  outHour = tmVn.tm_hour;
  outMin  = tmVn.tm_min;
  return true;
}

// Đồng bộ đồng hồ nội bộ ESP32 từ serverTime (Unix epoch) mà Backend trả về trong GET /lenh-ghi
// Chỉ ghi đè khi đồng hồ chưa hợp lệ hoặc bị lệch quá 10 giây so với máy chủ
void syncClockFromServer(int64_t serverEpoch) {
  if (serverEpoch < MIN_VALID_EPOCH) return;
  int64_t localEpoch = (int64_t)time(nullptr);
  int64_t diff = localEpoch - serverEpoch;
  if (diff < 0) diff = -diff;
  if (localEpoch < MIN_VALID_EPOCH || diff > 10) {
    struct timeval tv;
    tv.tv_sec = (time_t)serverEpoch;
    tv.tv_usec = 0;
    settimeofday(&tv, nullptr);
  }
}

// Kiểm tra thời điểm hiện tại có đang nằm trong khung Giờ giới nghiêm hay không
bool isCurfewActiveNow() {
  if (!g_curfewEnabled) return false;
  if (g_curfewStartMin == g_curfewEndMin) return false;

  int h = 0, m = 0;
  if (!getVietnamHourMin(h, m)) return false; // Chưa có giờ chuẩn -> không tự khóa oan

  int nowMin = h * 60 + m;
  if (g_curfewStartMin < g_curfewEndMin) {
    // Khung giờ trong cùng 1 ngày (VD: 00:00 -> 06:00)
    return (nowMin >= g_curfewStartMin && nowMin < g_curfewEndMin);
  } else {
    // Khung giờ vắt qua nửa đêm (VD: 23:00 -> 06:00)
    return (nowMin >= g_curfewStartMin || nowMin < g_curfewEndMin);
  }
}

// =========================================================================
// ===== NHÓM 2: TIỆN ÍCH AN TOÀN CHUỖI & CHE THÔNG TIN THẺ =================
// =========================================================================

// Che phần đầu mã UID thẻ (chỉ giữ 4 ký tự cuối dạng "****A1B2") để tránh lộ toàn bộ UID trong cảnh báo/log
void maskUidSafe(const char* uid, char* out, size_t outSize) {
  size_t len = strlen(uid);
  if (len <= 4) {
    snprintf(out, outSize, "****");
  } else {
    snprintf(out, outSize, "****%s", uid + (len - 4));
  }
}

// Sao chép chuỗi vào buffer kích thước cố định, luôn đảm bảo kết thúc bằng ký tự '\0' (tránh tràn bộ đệm)
void copySafeStr(char* dst, size_t dstSize, const char* src) {
  if (!dst || dstSize == 0) return;
  if (!src) {
    dst[0] = '\0';
    return;
  }
  strncpy(dst, src, dstSize - 1);
  dst[dstSize - 1] = '\0';
}

// =========================================================================
// ===== NHÓM 3: BĂM MẬT KHẨU PIN OFFLINE (HMAC-SHA256) & CHỐNG TIMING =====
// =========================================================================

// Băm mã PIN theo công thức HMAC-SHA256(key = DEVICE_KEY, data = "{MA_KHU}:{pin}") -> 64 ký tự hex chữ thường
// Khớp 100% với hàm computeOfflinePinHash() phía Backend (server/src/services/theRaVao.service.js)
String computePinHash(const String &pin) {
  String data = String(MA_KHU) + ":" + pin;
  byte hmacResult[32];
  memset(hmacResult, 0, sizeof(hmacResult));

  mbedtls_md_context_t ctx;
  mbedtls_md_init(&ctx);
  const mbedtls_md_info_t *info = mbedtls_md_info_from_type(MBEDTLS_MD_SHA256);
  mbedtls_md_setup(&ctx, info, 1); // Tham số 1 = bật chế độ HMAC
  mbedtls_md_hmac_starts(&ctx, (const unsigned char*)DEVICE_KEY, strlen(DEVICE_KEY));
  mbedtls_md_hmac_update(&ctx, (const unsigned char*)data.c_str(), data.length());
  mbedtls_md_hmac_finish(&ctx, hmacResult);
  mbedtls_md_free(&ctx);

  // Chuyển 32 byte nhị phân sang chuỗi hex 64 ký tự
  char hex[65];
  for (int i = 0; i < 32; i++) {
    snprintf(hex + i * 2, 3, "%02x", hmacResult[i]);
  }
  hex[64] = '\0';
  return String(hex);
}

// So sánh 2 chuỗi hash theo thời gian không đổi (duyệt hết mọi ký tự bằng phép XOR, không thoát sớm)
// Giúp ngăn tấn công đo thời gian phản hồi (Timing Attack)
bool constantTimeHexEqual(const String &a, const String &b) {
  if (a.length() != b.length() || a.length() == 0) return false;
  uint8_t diff = 0;
  for (size_t i = 0; i < a.length(); i++) {
    diff |= (uint8_t)(a[i] ^ b[i]);
  }
  return diff == 0;
}

// =========================================================================
// ===== NHÓM 4: ĐỌC / GHI BỀN VỮNG TRONG BỘ NHỚ FLASH NVS ("gate_sec") ====
// =========================================================================

// Gọi 1 lần trong setup(): nạp bản băm PIN Offline, trạng thái Khóa cứng và cấu hình Giới nghiêm từ Flash NVS
void loadSecurityPrefsFromNvs() {
  if (secPrefs.begin("gate_sec", true)) { // true = mở ở chế độ chỉ đọc (read-only)
    g_cachedPinHash  = secPrefs.getString("pin_hash", "");
    uint8_t savedMode = secPrefs.getUChar("gate_mode", GATE_NORMAL);
    // Chỉ giữ lại khóa cứng qua lần mất điện (tránh mở giữ ngoài ý muốn khi có điện lại)
    g_gateMode       = (savedMode == GATE_LOCKED) ? GATE_LOCKED : GATE_NORMAL;
    g_curfewEnabled  = secPrefs.getBool("cf_en", false);
    g_curfewStartMin = (int16_t)secPrefs.getUShort("cf_start", 0);
    g_curfewEndMin   = (int16_t)secPrefs.getUShort("cf_end", 360);
    secPrefs.end();
  }
  // Nếu NVS chưa từng có hash từ Server và file cấu hình có đặt DEFAULT_OFFLINE_PIN 6 số -> tự băm để dùng tạm
  if (g_cachedPinHash.length() != 64 && strlen(DEFAULT_OFFLINE_PIN) == MAX_PIN_LEN) {
    g_cachedPinHash = computePinHash(String(DEFAULT_OFFLINE_PIN));
  }
  g_hasOfflinePin = (g_cachedPinHash.length() == 64);
  g_sharedGateMode = g_gateMode;
}

// Lưu bản băm PIN mới vào Flash NVS (gọi khi nhập PIN Online thành công hoặc nhận pinHash từ Backend)
void saveOfflinePinHash(const String &newHash) {
  if (newHash.length() != 64) return;
  if (constantTimeHexEqual(newHash, g_cachedPinHash)) return; // Giống mã cũ -> bỏ qua để tránh ghi mòn Flash

  if (secPrefs.begin("gate_sec", false)) { // false = mở ở chế độ đọc/ghi
    secPrefs.putString("pin_hash", newHash);
    secPrefs.end();
    g_cachedPinHash = newHash;
    g_hasOfflinePin = true;
#if ENABLE_DEBUG_SERIAL
    Serial.println("[NVS] Da cap nhat ban bam mat khau Offline.");
#endif
  }
}

// Xóa bản băm PIN Offline khỏi Flash NVS và RAM (dùng khi gõ lệnh Serial "clearpin")
void clearOfflinePinHash() {
  if (secPrefs.begin("gate_sec", false)) {
    secPrefs.remove("pin_hash");
    secPrefs.end();
  }
  g_cachedPinHash = "";
  g_hasOfflinePin = false;
}

// Kiểm tra mã PIN người dùng vừa nhập ở chế độ Offline (mất Wi-Fi / Backend timeout)
bool verifyOfflinePin(const String &pin) {
  if (!g_hasOfflinePin || g_cachedPinHash.length() != 64) return false;
  return constantTimeHexEqual(computePinHash(pin), g_cachedPinHash);
}

// Lưu chính sách cổng & khung giờ giới nghiêm xuống Flash NVS
// Chỉ ghi từng khóa thực sự thay đổi để tối ưu số chu kỳ ghi/xóa của bộ nhớ Flash ESP32
void saveGatePolicyToNvs(uint8_t mode, bool cfEn, int16_t cfStart, int16_t cfEnd) {
  // Không lưu trạng thái GATE_OPEN_HOLD xuống Flash để phòng trường hợp cúp điện xong cửa tự mở lại
  uint8_t persistMode = (mode == GATE_LOCKED) ? GATE_LOCKED : GATE_NORMAL;
  if (secPrefs.begin("gate_sec", false)) {
    if (secPrefs.getUChar("gate_mode", 255) != persistMode) {
      secPrefs.putUChar("gate_mode", persistMode);
    }
    if (secPrefs.getBool("cf_en", !cfEn) != cfEn) {
      secPrefs.putBool("cf_en", cfEn);
    }
    if ((int16_t)secPrefs.getUShort("cf_start", 9999) != cfStart) {
      secPrefs.putUShort("cf_start", (uint16_t)cfStart);
    }
    if ((int16_t)secPrefs.getUShort("cf_end", 9999) != cfEnd) {
      secPrefs.putUShort("cf_end", (uint16_t)cfEnd);
    }
    secPrefs.end();
  }
}