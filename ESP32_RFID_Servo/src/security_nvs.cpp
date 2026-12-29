#include "security_nvs.h"
#include "config.h"
#include "secrets.h"

#include <Preferences.h>
#include <mbedtls/md.h>
#include <time.h>
#include <sys/time.h>

static Preferences secPrefs;
static String g_cachedPinHash = "";

uint8_t g_gateMode = GATE_NORMAL;
bool g_curfewEnabled = false;
int16_t g_curfewStartMin = 0;    // Mặc định 00:00 (12h đêm)
int16_t g_curfewEndMin   = 360;  // Mặc định 06:00 (6h sáng)

volatile bool g_hasOfflinePin = false;
volatile uint8_t g_sharedGateMode = GATE_NORMAL;
volatile bool g_sharedCurfewActive = false;

String formatCountdownMMSS(unsigned long remainMs) {
  unsigned long totalSec = (remainMs + 999) / 1000;
  unsigned long mins = totalSec / 60;
  unsigned long secs = totalSec % 60;
  char buf[8];
  snprintf(buf, sizeof(buf), "%02lu:%02lu", mins, secs);
  return String(buf);
}

String formatMinutesHHMM(int totalMin) {
  totalMin = ((totalMin % 1440) + 1440) % 1440;
  char buf[6];
  snprintf(buf, sizeof(buf), "%02d:%02d", totalMin / 60, totalMin % 60);
  return String(buf);
}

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

bool getVietnamHourMin(int &outHour, int &outMin) {
  time_t nowUtc = time(nullptr);
  if ((int64_t)nowUtc < MIN_VALID_EPOCH) return false;
  time_t vnSec = nowUtc + 7 * 3600;
  struct tm tmVn;
  gmtime_r(&vnSec, &tmVn);
  outHour = tmVn.tm_hour;
  outMin  = tmVn.tm_min;
  return true;
}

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

bool isCurfewActiveNow() {
  if (!g_curfewEnabled) return false;
  if (g_curfewStartMin == g_curfewEndMin) return false;

  int h = 0, m = 0;
  if (!getVietnamHourMin(h, m)) return false;

  int nowMin = h * 60 + m;
  if (g_curfewStartMin < g_curfewEndMin) {
    // Khung giờ trong cùng 1 ngày (VD: 00:00 -> 06:00)
    return (nowMin >= g_curfewStartMin && nowMin < g_curfewEndMin);
  } else {
    // Khung giờ vắt qua nửa đêm (VD: 23:00 -> 06:00)
    return (nowMin >= g_curfewStartMin || nowMin < g_curfewEndMin);
  }
}

void maskUidSafe(const char* uid, char* out, size_t outSize) {
  size_t len = strlen(uid);
  if (len <= 4) {
    snprintf(out, outSize, "****");
  } else {
    snprintf(out, outSize, "****%s", uid + (len - 4));
  }
}

void copySafeStr(char* dst, size_t dstSize, const char* src) {
  if (!dst || dstSize == 0) return;
  if (!src) {
    dst[0] = '\0';
    return;
  }
  strncpy(dst, src, dstSize - 1);
  dst[dstSize - 1] = '\0';
}

String computePinHash(const String &pin) {
  String data = String(MA_KHU) + ":" + pin;
  byte hmacResult[32];
  memset(hmacResult, 0, sizeof(hmacResult));

  mbedtls_md_context_t ctx;
  mbedtls_md_init(&ctx);
  const mbedtls_md_info_t *info = mbedtls_md_info_from_type(MBEDTLS_MD_SHA256);
  mbedtls_md_setup(&ctx, info, 1);
  mbedtls_md_hmac_starts(&ctx, (const unsigned char*)DEVICE_KEY, strlen(DEVICE_KEY));
  mbedtls_md_hmac_update(&ctx, (const unsigned char*)data.c_str(), data.length());
  mbedtls_md_hmac_finish(&ctx, hmacResult);
  mbedtls_md_free(&ctx);

  char hex[65];
  for (int i = 0; i < 32; i++) {
    snprintf(hex + i * 2, 3, "%02x", hmacResult[i]);
  }
  hex[64] = '\0';
  return String(hex);
}

bool constantTimeHexEqual(const String &a, const String &b) {
  if (a.length() != b.length() || a.length() == 0) return false;
  uint8_t diff = 0;
  for (size_t i = 0; i < a.length(); i++) {
    diff |= (uint8_t)(a[i] ^ b[i]);
  }
  return diff == 0;
}

void loadSecurityPrefsFromNvs() {
  if (secPrefs.begin("gate_sec", true)) {
    g_cachedPinHash  = secPrefs.getString("pin_hash", "");
    uint8_t savedMode = secPrefs.getUChar("gate_mode", GATE_NORMAL);
    // Chỉ giữ lại khóa cứng qua lần mất điện (tránh mở giữ ngoài ý muốn khi có điện lại)
    g_gateMode       = (savedMode == GATE_LOCKED) ? GATE_LOCKED : GATE_NORMAL;
    g_curfewEnabled  = secPrefs.getBool("cf_en", false);
    g_curfewStartMin = (int16_t)secPrefs.getUShort("cf_start", 0);
    g_curfewEndMin   = (int16_t)secPrefs.getUShort("cf_end", 360);
    secPrefs.end();
  }
  if (g_cachedPinHash.length() != 64 && strlen(DEFAULT_OFFLINE_PIN) == MAX_PIN_LEN) {
    g_cachedPinHash = computePinHash(String(DEFAULT_OFFLINE_PIN));
  }
  g_hasOfflinePin = (g_cachedPinHash.length() == 64);
  g_sharedGateMode = g_gateMode;
}

void saveOfflinePinHash(const String &newHash) {
  if (newHash.length() != 64) return;
  if (constantTimeHexEqual(newHash, g_cachedPinHash)) return;

  if (secPrefs.begin("gate_sec", false)) {
    secPrefs.putString("pin_hash", newHash);
    secPrefs.end();
    g_cachedPinHash = newHash;
    g_hasOfflinePin = true;
#if ENABLE_DEBUG_SERIAL
    Serial.println("[NVS] Da cap nhat ban bam mat khau Offline.");
#endif
  }
}

void clearOfflinePinHash() {
  if (secPrefs.begin("gate_sec", false)) {
    secPrefs.remove("pin_hash");
    secPrefs.end();
  }
  g_cachedPinHash = "";
  g_hasOfflinePin = false;
}

bool verifyOfflinePin(const String &pin) {
  if (!g_hasOfflinePin || g_cachedPinHash.length() != 64) return false;
  return constantTimeHexEqual(computePinHash(pin), g_cachedPinHash);
}

void saveGatePolicyToNvs(uint8_t mode, bool cfEn, int16_t cfStart, int16_t cfEnd) {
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
