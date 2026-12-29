// src/main.cpp - Mạch Cơ sở 1 (ESP32 + LCD 1602 I2C tự phục hồi + RC522 + Keypad HX-543
// + 4-Task FreeRTOS + Offline PIN NVS + Giờ giới nghiêm + Khóa cứng/Mở từ xa + Keep-Alive TLS + Log Offline)
#include <Arduino.h>
#include <SPI.h>
#include <Wire.h>
#include <MFRC522.h>
#include <ESP32Servo.h>
#include <LiquidCrystal_I2C.h>
#include <Keypad.h>
#include <WiFi.h>
#include <WiFiMulti.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>
#include <Preferences.h>
#include <mbedtls/md.h>
#include <time.h>
#include <sys/time.h>

// ===== CHẾ ĐỘ BẢO MẬT SERIAL =====
// Đặt 1 tạm thời khi cần đo tốc độ quét thẻ [PERF] hoặc test lệnh qua Serial.
// Đổi lại 0 khi triển khai thực tế tại cổng (khóa lệnh USB debug, ẩn log nhạy cảm).
#define ENABLE_DEBUG_SERIAL 0

// ===== CẤU HÌNH CHÂN KẾT NỐI (SƠ ĐỒ GOM CỤM 4 VÙNG) =====
// Vùng 1 - Màn hình LCD 1602 I2C (2 chân trên phải):
#define I2C_SDA   23    // D23/G23 -> SDA của LCD 1602 I2C
#define I2C_SCL   22    // D22/G22 -> SCL của LCD 1602 I2C

// Vùng 2 - Đầu đọc thẻ RFID-RC522 (5 chân liền nhau giữa phải):
#define SS_PIN    21    // D21/G21 -> SDA (SS) của RC522
#define SPI_SCK   19    // D19/G19 -> SCK của RC522
#define SPI_MOSI  18    // D18/G18 -> MOSI của RC522
#define SPI_MISO  5     // D5/G5   -> MISO của RC522
#define RST_PIN   17    // D17/G17 -> RST của RC522

// Vùng 4 - Servo MG90S (1 chân đáy trái):
#define SERVO_PIN 13    // D13/G13 -> Tín hiệu Servo MG90S 180°

// ===== CẤU HÌNH MÀN HÌNH LCD 1602 I2C (PCF8574) & TỰ PHỤC HỒI =====
#define LCD_ADDR            0x27    // Đổi thành 0x3F nếu màn hình sáng đèn nhưng không hiện chữ
#define LCD_COLS            16
#define LCD_ROWS            2
#define UI_REFRESH_MS       100     // Cập nhật hiển thị 10 lần/giây (chỉ ghi khi nội dung đổi)
#define I2C_CLOCK_HZ        50000   // 50kHz chống nhiễu tốt khi chạm dây / Servo quay
#define I2C_TIMEOUT_MS      50      // Tránh treo I2C nếu chập hoặc tuột dây SDA/SCL
#define LCD_RESYNC_MS       4000    // Tự đồng bộ 4-bit không nháy mỗi 4 giây để tự sửa loạn chữ
#define LCD_BUS_RECOVER_MS  500     // Thử phục hồi bus I2C mỗi 0.5 giây khi mất nguồn màn hình

// Bit điều khiển chuẩn mạch chuyển I2C PCF8574 -> HD44780
#define LCD_BIT_RS          0x01
#define LCD_BIT_RW          0x02
#define LCD_BIT_EN          0x04
#define LCD_BIT_BL          0x08

// ===== CẤU HÌNH BÀN PHÍM MA TRẬN 4x4 (HX-543 - VÙNG 3: 6 TRÁI + 2 PHẢI) =====
const byte KEYPAD_ROWS = 4;
const byte KEYPAD_COLS = 4;

// Khớp đúng chiều cắm dây thực tế của mạch
char keys[KEYPAD_ROWS][KEYPAD_COLS] = {
  {'D', 'C', 'B', 'A'},
  {'#', '9', '6', '3'},
  {'0', '8', '5', '2'},
  {'*', '7', '4', '1'}
};

// Hàng R1..R4 (chân 1..4 dãy trái): D32, D33, D25, D26
byte rowPins[KEYPAD_ROWS] = {32, 33, 25, 26};
// Cột C1..C4 (chân 5..6 dãy trái + chân 7..8 dãy phải): D27, D14, D16 (RX2), D4
byte colPins[KEYPAD_COLS] = {27, 14, 16, 4};

Keypad keypad = Keypad(makeKeymap(keys), rowPins, colPins, KEYPAD_ROWS, KEYPAD_COLS);

// ===== CẤU HÌNH BẢO MẬT KHÓA ĐỘC LẬP (THẺ & MẬT KHẨU) =====
const int MAX_PIN_LEN               = 6;
const int MAX_WRONG_CARD_ATTEMPTS   = 3;                    // Backend xác nhận sai 3 lần liên tiếp -> khóa quét thẻ
const unsigned long CARD_LOCK_MS    = 5UL * 60UL * 1000UL;  // Khóa quét thẻ 5 phút

const int MAX_WRONG_PIN_ATTEMPTS    = 5;                    // Sai 5 lần liên tiếp -> khóa bàn phím
const unsigned long PIN_LOCK_MS     = 5UL * 60UL * 1000UL;  // Khóa bàn phím 5 phút
const unsigned long PIN_IDLE_MS     = 15000;                // Tự xóa ô PIN sau 15 giây không bấm

// Mật khẩu dự phòng khởi tạo lần đầu (chỉ dùng nếu NVS chưa từng lưu mã từ Server).
const char* DEFAULT_OFFLINE_PIN     = "";

// ===== CẤU HÌNH GÓC & TỐC ĐỘ MỞ CỬA =====
#define ANGLE_CLOSE    60
#define ANGLE_OPEN     160
#define STEP_DELAY_MS  10
#define OPEN_TIME      30000

// ===== CẤU HÌNH WI-FI & BACKEND RENDER (CƠ SỞ 1) =====
struct WifiCredential {
  const char* ssid;
  const char* pass;
};

const WifiCredential WIFI_LIST[] = {
  {"TiBC",            "1234567890"},
  {"Wasington DC",    "123456789"},
  {"Thanh_Nhan_2.4G", "13052004"},
  {"STU_2",           "stu.edu.vn"},
  {"STU_1",           "stu.edu.vn"},
  {"STU_5G",          "stu.edu.vn"}
};
const int WIFI_COUNT = sizeof(WIFI_LIST) / sizeof(WIFI_LIST[0]);

const char* SERVER_URL = "https://lvtn-mvac.onrender.com/api/the-ra-vao/iot";
const char* DEVICE_KEY = "9xK4mP_2vQ8nL-5wR7zT1cB_6jF3hY-0dS9gA4uE2xM8pV6n";
const int   MA_KHU     = 1;   // Cơ sở 1 (đổi thành 2 nếu nạp cho Cơ sở 2)

const byte TARGET_BLOCK = 4;

const unsigned long POLL_INTERVAL_MS    = 2500;   // Poll nhẹ trên kết nối Keep-Alive ấm
const unsigned long WRITE_TIMEOUT_MS    = 60000;
const unsigned long WIFI_RETRY_MS       = 8000;
const unsigned long AUTH_WATCHDOG_MS    = 18000;
const unsigned long BLOCK_LOG_COOLDOWN  = 10000;  // Chống spam log khi người dùng thử liên tục lúc khóa cứng/giới nghiêm
const int64_t       MIN_VALID_EPOCH     = 1700000000LL; // Mốc xác nhận đồng hồ đã đồng bộ

MFRC522 rfid(SS_PIN, RST_PIN);
MFRC522::MIFARE_Key key;
Servo doorServo;
LiquidCrystal_I2C lcd(LCD_ADDR, LCD_COLS, LCD_ROWS);
WiFiMulti wifiMulti;
Preferences secPrefs;

enum CardReadStatus {
  CARD_READ_OK,
  CARD_READ_EMPTY,
  CARD_READ_FAIL
};

// ===== CHẾ ĐỘ CỔNG (BÌNH THƯỜNG / KHÓA CỨNG / MỞ GIỮ SỰ CỐ) =====
enum GateMode : uint8_t {
  GATE_NORMAL    = 0,
  GATE_LOCKED    = 1,   // Quản lý / Chủ trọ khóa cứng (chặn toàn bộ thẻ/PIN/NFC)
  GATE_OPEN_HOLD = 2    // Quản lý / Chủ trọ mở giữ cửa liên tục khi có sự cố
};

// ===== HÀNG ĐỢI GIAO TIẾP KHÔNG CHẶN GIỮA CORE 1 (UI/INPUT) & CORE 0 (NETWORK) =====
enum NetReqType : uint8_t {
  NET_VERIFY_CARD,
  NET_VERIFY_PIN,
  NET_CONFIRM_WRITE,
  NET_SEND_ALERT,
  NET_SEND_ACCESS_LOG
};

struct NetRequest {
  NetReqType type;
  uint32_t reqId;
  char uid[24];
  char secret[24];
  char pin[12];
  char sessionId[48];
  char alertType[32];     // Dùng chung cho alertType hoặc log method
  char alertDetail[88];   // Dùng chung cho alertDetail hoặc log detail
  char logResult[16];     // "ThanhCong" | "ThatBai"
  int64_t eventEpoch;
  int wrongCount;
  int lockSec;
};

enum NetRespType : uint8_t {
  RESP_CARD_RESULT,
  RESP_PIN_RESULT,
  RESP_WRITE_CONFIRM,
  RESP_REMOTE_OPEN,       // Tương thích ngược lệnh mở cửa NFC (openDoor: true)
  RESP_REMOTE_CMD,        // Lệnh Quản lý/Chủ trọ: OPEN (có bypassLock) hoặc CLOSE
  RESP_GATE_POLICY,       // Đồng bộ chế độ cổng (LOCKED/NORMAL/OPEN_HOLD) + Giờ giới nghiêm + serverTime
  RESP_WRITE_JOB,
  RESP_WRITE_CANCEL,
  RESP_WIFI_ONLINE,
  RESP_SYNC_PIN_HASH
};

struct NetResponse {
  NetRespType type;
  uint32_t reqId;
  int statusCode; // 1=OK, 0=Backend từ chối, 2=Thiếu thông tin, -1=Lỗi mạng, -2=Lỗi server
  char reasonCode[24];
  char label[24];
  char sessionId[48];
  char secret[24];
  char uidMasked[16];
  char pinHash[66];
  char cmdId[36];
  char cmdAction[12];     // "OPEN" | "CLOSE"
  bool bypassLock;
  uint8_t gateMode;
  bool hasGateMode;
  bool hasCurfew;
  bool curfewEnabled;
  int16_t curfewStartMin;
  int16_t curfewEndMin;
  int64_t serverTime;
};

QueueHandle_t netReqQueue = NULL;
QueueHandle_t netRespQueue = NULL;

// ===== BỘ ĐỆM VÒNG LƯU LOG OFFLINE (TỰ ĐẨY BÙ KHI CÓ MẠNG) =====
#define MAX_OFFLINE_LOGS 20
struct OfflineLogItem {
  char method[24];
  char result[16];
  char detail[80];
  int64_t epochSec;
};

OfflineLogItem g_offlineLogs[MAX_OFFLINE_LOGS];
int g_offlineLogHead = 0;
int g_offlineLogCount = 0;
unsigned long g_lastOfflineLogFlushMs = 0;
unsigned long g_lastBlockLogMs = 0;

// ===== BIẾN ĐỒNG BỘ ĐA LUỒNG (FreeRTOS) =====
enum DoorState : uint8_t {
  DOOR_IDLE,
  DOOR_OPENING,
  DOOR_OPEN,
  DOOR_OPEN_HOLD,
  DOOR_CLOSING
};

portMUX_TYPE doorMux = portMUX_INITIALIZER_UNLOCKED;
SemaphoreHandle_t displayMutex = NULL;

volatile DoorState g_doorState = DOOR_IDLE;
volatile unsigned long g_doorOpenDeadlineMs = 0;
volatile bool g_doorTrigger = false;
volatile bool g_doorCloseTrigger = false; // Đóng cửa tức thì bằng phím D hoặc từ Web
volatile bool g_doorHoldOpen = false;     // Giữ mở liên tục khi Quản lý bật sự cố
volatile bool g_manualMoveReq = false;
volatile int g_manualTargetAngle = ANGLE_CLOSE;

volatile bool g_netWifiConnected = false;
volatile bool g_pinTypingFlag = false;
volatile bool g_localWriteBlockPoll = false;
volatile bool g_waitingNetAuth = false;
volatile bool g_hasOfflinePin = false;
volatile uint8_t g_sharedGateMode = GATE_NORMAL;
volatile bool g_sharedCurfewActive = false;

// Trạng thái hiển thị LCD (được bảo vệ bởi displayMutex)
bool g_opActive = false;
String g_opLine1 = "";
String g_opLine2 = "";

unsigned long g_toastUntil = 0;
String g_toastLine1 = "";
String g_toastLine2 = "";

bool g_lcdWriteMode = false;
unsigned long g_lcdWriteStartMs = 0;

bool g_lcdPinActive = false;
int g_lcdPinLen = 0;
unsigned long g_lcdPinLockUntil = 0;
unsigned long g_lcdCardLockUntil = 0;

uint8_t g_lcdGateMode = GATE_NORMAL;
bool g_lcdCurfewActive = false;
int16_t g_lcdCurfewEndMin = 360;

String g_lastLine1 = "";
String g_lastLine2 = "";

// Trạng thái luồng chính (Core 1: Bàn phím + RC522 + Giờ giới nghiêm + Khóa cứng + NVS Offline PIN)
String pinBuffer = "";
unsigned long lastKeyPressMs = 0;
int wrongPinCount = 0;
unsigned long pinLockUntilMs = 0;

String g_cachedPinHash = "";
String g_pendingPinForCache = "";
NetReqType g_activeReqType = NET_VERIFY_CARD;
bool g_pendingOfflinePinLockAlert = false;

int wrongCardCount = 0;
unsigned long cardLockUntilMs = 0;

// Cấu hình chế độ cổng & khung giờ giới nghiêm (lưu bền trong NVS)
uint8_t g_gateMode = GATE_NORMAL;
bool g_curfewEnabled = false;
int16_t g_curfewStartMin = 0;    // Mặc định 00:00 (12h đêm)
int16_t g_curfewEndMin   = 360;  // Mặc định 06:00 (6h sáng)
bool g_prevCurfewActive = false;
unsigned long g_lastCurfewCheckMs = 0;
String g_lastExecutedCmdId = "";

bool isWriteMode = false;
bool isRemoteWrite = false;
String pendingSessionId = "";
String dataToWrite = "";
unsigned long writeModeStartMs = 0;

uint32_t g_nextReqId = 1;
uint32_t g_activeReqId = 0;
unsigned long g_waitingNetStartMs = 0;

String lastCardUid = "";
unsigned long lastCardTimeMs = 0;
unsigned long lastCardCooldownMs = 0;

// ===== TIỆN ÍCH CHUNG, THỜI GIAN VN (UTC+7) & BĂM MẬT KHẨU OFFLINE =====
uint32_t allocReqId() {
  uint32_t id = g_nextReqId++;
  if (id == 0) id = g_nextReqId++;
  return id;
}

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

String pad16(String text) {
  if (text.length() > LCD_COLS) return text.substring(0, LCD_COLS);
  while (text.length() < LCD_COLS) text += ' ';
  return text;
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

// =========================================================================
// ===== CƠ CHẾ TỰ PHỤC HỒI BUS I2C & ĐỒNG BỘ 4-BIT CHO LCD 1602 ===========
// =========================================================================
bool isLcdConnected() {
  Wire.beginTransmission(LCD_ADDR);
  return (Wire.endTransmission() == 0);
}

void initI2cBus() {
  Wire.begin(I2C_SDA, I2C_SCL);
  Wire.setClock(I2C_CLOCK_HZ);
  Wire.setTimeOut(I2C_TIMEOUT_MS);
}

void recoverI2cBus() {
  Wire.end();

  pinMode(I2C_SDA, INPUT_PULLUP);
  pinMode(I2C_SCL, OUTPUT);
  digitalWrite(I2C_SCL, HIGH);
  delayMicroseconds(10);

  for (int i = 0; i < 9; i++) {
    if (digitalRead(I2C_SDA) == HIGH) break;
    digitalWrite(I2C_SCL, LOW);
    delayMicroseconds(10);
    digitalWrite(I2C_SCL, HIGH);
    delayMicroseconds(10);
  }

  pinMode(I2C_SDA, OUTPUT);
  digitalWrite(I2C_SDA, LOW);
  delayMicroseconds(10);
  digitalWrite(I2C_SCL, HIGH);
  delayMicroseconds(10);
  digitalWrite(I2C_SDA, HIGH);
  delayMicroseconds(10);

  pinMode(I2C_SDA, INPUT_PULLUP);
  pinMode(I2C_SCL, INPUT_PULLUP);

  initI2cBus();
}

bool pcfWriteByte(uint8_t data) {
  Wire.beginTransmission(LCD_ADDR);
  Wire.write(data);
  return (Wire.endTransmission() == 0);
}

bool lcdPulseNibble(uint8_t highNibbleWithCtrl) {
  uint8_t val = highNibbleWithCtrl | LCD_BIT_BL;
  if (!pcfWriteByte(val)) return false;
  if (!pcfWriteByte(val | LCD_BIT_EN)) return false;
  delayMicroseconds(2);
  if (!pcfWriteByte(val & ~LCD_BIT_EN)) return false;
  delayMicroseconds(50);
  return true;
}

bool lcdSendCmdRaw(uint8_t cmd) {
  if (!lcdPulseNibble(cmd & 0xF0)) return false;
  if (!lcdPulseNibble((cmd << 4) & 0xF0)) return false;
  return true;
}

bool resyncLcd4Bit(bool clearScreen) {
  if (!pcfWriteByte(LCD_BIT_BL)) return false;
  delayMicroseconds(100);

  if (!lcdPulseNibble(0x30)) return false;
  vTaskDelay(pdMS_TO_TICKS(5));
  if (!lcdPulseNibble(0x30)) return false;
  delayMicroseconds(150);
  if (!lcdPulseNibble(0x30)) return false;
  delayMicroseconds(150);
  if (!lcdPulseNibble(0x20)) return false;
  delayMicroseconds(150);

  if (!lcdSendCmdRaw(0x28)) return false;
  if (!lcdSendCmdRaw(0x0C)) return false;
  if (!lcdSendCmdRaw(0x06)) return false;

  if (clearScreen) {
    if (!lcdSendCmdRaw(0x01)) return false;
    vTaskDelay(pdMS_TO_TICKS(3));
  }

  g_lastLine1 = "";
  g_lastLine2 = "";
  return true;
}

// =========================================================================
// ===== HIỂN THỊ LCD 1602 I2C KHÔNG NHẤP NHÁY & TỰ CHỮA LỖI (CORE 1) ======
// =========================================================================
void renderLcdFrame() {
  if (displayMutex == NULL) return;
  if (xSemaphoreTake(displayMutex, pdMS_TO_TICKS(25)) != pdTRUE) return;

  DoorState dState;
  unsigned long dDeadline;
  taskENTER_CRITICAL(&doorMux);
  dState = g_doorState;
  dDeadline = g_doorOpenDeadlineMs;
  taskEXIT_CRITICAL(&doorMux);

  unsigned long now = millis();
  bool wifiOk = g_netWifiConnected;

  bool pinLocked  = (g_lcdPinLockUntil > 0 && (long)(g_lcdPinLockUntil - now) > 0);
  bool cardLocked = (g_lcdCardLockUntil > 0 && (long)(g_lcdCardLockUntil - now) > 0);

  long doorRemainMs = (dState == DOOR_OPEN) ? (long)(dDeadline - now) : 0;
  if (doorRemainMs < 0) doorRemainMs = 0;
  int dRemainSec = (int)((doorRemainMs + 999) / 1000);

  String l1 = "";
  String l2 = "";

  if (g_opActive) {
    l1 = g_opLine1;
    l2 = g_opLine2;
  } else if ((long)(g_toastUntil - now) > 0) {
    l1 = g_toastLine1;
    l2 = g_toastLine2;
  } else if (g_lcdPinActive) {
    l1 = wifiOk ? "NHAP MAT KHAU:" : "PIN (OFFLINE):";
    String masked = "";
    for (int i = 0; i < MAX_PIN_LEN; i++) {
      masked += (i < g_lcdPinLen) ? "*" : "_";
    }
    l2 = masked + " *:X #:OK";
  } else if (g_lcdWriteMode) {
    unsigned long elapsed = now - g_lcdWriteStartMs;
    int wRemainSec = (elapsed >= WRITE_TIMEOUT_MS)
                       ? 0
                       : (int)((WRITE_TIMEOUT_MS - elapsed + 999) / 1000);

    if (dState == DOOR_OPEN) {
      l1 = "GHI THE (" + String(wRemainSec) + "s)";
      l2 = "Cua mo con: " + String(dRemainSec) + "s";
    } else if (dState == DOOR_OPEN_HOLD) {
      l1 = "GHI THE (" + String(wRemainSec) + "s)";
      l2 = "Cua dang mo giu";
    } else if (dState == DOOR_OPENING) {
      l1 = "GHI THE (" + String(wRemainSec) + "s)";
      l2 = "Cua dang mo...";
    } else if (dState == DOOR_CLOSING) {
      l1 = "GHI THE (" + String(wRemainSec) + "s)";
      l2 = "Cua dang dong...";
    } else {
      l1 = "DAT THE MOI " + String(wRemainSec) + "s";
      l2 = "Giu sat dau doc";
    }
  } else if (dState != DOOR_IDLE) {
    if (dState == DOOR_OPEN_HOLD) {
      l1 = "MO GIU SU CO!";
      l2 = "Quan ly mo cua";
    } else if (dState == DOOR_OPENING) {
      l1 = "THANH CONG!";
      l2 = "Dang mo cua...";
    } else if (dState == DOOR_OPEN) {
      l1 = "CUA MO (D:Dong)";
      l2 = "Dong sau: " + String(dRemainSec) + "s";
    } else {
      l1 = "DANG DONG CUA...";
      l2 = "Xin cam on!";
    }
  } else if (g_lcdGateMode == GATE_LOCKED) {
    l1 = "CONG KHOA CUNG!";
    l2 = "Lien he quan ly";
  } else if (g_lcdCurfewActive) {
    int hh = 0, mm = 0;
    if (getVietnamHourMin(hh, mm)) {
      char buf[17];
      snprintf(buf, sizeof(buf), "GIOI NGHIEM %02d:%02d", hh, mm);
      l1 = String(buf);
    } else {
      l1 = "GIO GIOI NGHIEM";
    }
    l2 = "Mo lai luc " + formatMinutesHHMM(g_lcdCurfewEndMin);
  } else if (cardLocked && pinLocked) {
    unsigned long cRem = g_lcdCardLockUntil - now;
    unsigned long pRem = g_lcdPinLockUntil - now;
    unsigned long maxRem = (cRem > pRem) ? cRem : pRem;
    l1 = "KHOA THE & PIN!";
    l2 = formatCountdownMMSS(maxRem) + " Dung NFC";
  } else if (cardLocked) {
    unsigned long lockRemainMs = g_lcdCardLockUntil - now;
    l1 = "KHOA QUET THE!";
    l2 = formatCountdownMMSS(lockRemainMs) + " Dung PIN";
  } else if (pinLocked) {
    unsigned long lockRemainMs = g_lcdPinLockUntil - now;
    l1 = "KHOA BAN PHIM!";
    l2 = formatCountdownMMSS(lockRemainMs) + (wifiOk ? " Dung The" : " Cho het gio");
  } else {
    if (wifiOk) {
      l1 = "MOI QUET THE";
      l2 = "HOAC NHAP PIN...";
    } else if (g_hasOfflinePin) {
      l1 = "MAT MANG-OFFLINE";
      l2 = "Nhap PIN mo cua";
    } else {
      l1 = "TAM MAT MANG";
      l2 = "Dang ket noi...";
    }
  }

  xSemaphoreGive(displayMutex);

  // ===== KIỂM TRA SỨC KHỎE & TỰ PHỤC HỒI LCD (NGOÀI displayMutex) =====
  static bool s_lcdOnline = true;
  static unsigned long s_lastResyncMs = 0;
  static unsigned long s_lastRecoverTryMs = 0;
  static DoorState s_prevDoorState = DOOR_IDLE;

  if (!isLcdConnected()) {
    s_lcdOnline = false;
    if (now - s_lastRecoverTryMs >= LCD_BUS_RECOVER_MS) {
      s_lastRecoverTryMs = now;
      recoverI2cBus();
    }
    if (!isLcdConnected()) {
      s_prevDoorState = dState;
      return;
    }
  }

  if (!s_lcdOnline) {
    vTaskDelay(pdMS_TO_TICKS(60));
    if (resyncLcd4Bit(true)) {
      s_lcdOnline = true;
      s_lastResyncMs = millis();
    } else {
      s_prevDoorState = dState;
      return;
    }
  } else {
    bool doorChanged = (dState != s_prevDoorState);
    if (doorChanged || (now - s_lastResyncMs >= LCD_RESYNC_MS)) {
      if (resyncLcd4Bit(false)) {
        s_lastResyncMs = millis();
      } else {
        s_lcdOnline = false;
        s_prevDoorState = dState;
        return;
      }
    }
  }
  s_prevDoorState = dState;

  l1 = pad16(l1);
  l2 = pad16(l2);

  if (l1 != g_lastLine1) {
    lcd.setCursor(0, 0);
    lcd.print(l1);
    g_lastLine1 = l1;
  }
  if (l2 != g_lastLine2) {
    lcd.setCursor(0, 1);
    lcd.print(l2);
    g_lastLine2 = l2;
  }

  if (!isLcdConnected()) {
    s_lcdOnline = false;
    g_lastLine1 = "";
    g_lastLine2 = "";
  }
}

void uiTask(void *pvParameters) {
  for (;;) {
    renderLcdFrame();
    vTaskDelay(pdMS_TO_TICKS(UI_REFRESH_MS));
  }
}

void setOpMessage(const String &l1, const String &l2) {
  if (displayMutex && xSemaphoreTake(displayMutex, pdMS_TO_TICKS(40)) == pdTRUE) {
    g_opActive = true;
    g_opLine1 = l1;
    g_opLine2 = l2;
    xSemaphoreGive(displayMutex);
  }
}

void clearOpMessage() {
  if (displayMutex && xSemaphoreTake(displayMutex, pdMS_TO_TICKS(40)) == pdTRUE) {
    g_opActive = false;
    xSemaphoreGive(displayMutex);
  }
}

void showToast(const String &l1, const String &l2, unsigned long durationMs) {
  if (displayMutex && xSemaphoreTake(displayMutex, pdMS_TO_TICKS(40)) == pdTRUE) {
    g_toastLine1 = l1;
    g_toastLine2 = l2;
    g_toastUntil = millis() + durationMs;
    xSemaphoreGive(displayMutex);
  }
}

void clearToast() {
  if (displayMutex && xSemaphoreTake(displayMutex, pdMS_TO_TICKS(40)) == pdTRUE) {
    g_toastUntil = 0;
    xSemaphoreGive(displayMutex);
  }
}

void syncWriteModeToDisplay(bool active, unsigned long startMs) {
  if (displayMutex && xSemaphoreTake(displayMutex, pdMS_TO_TICKS(40)) == pdTRUE) {
    g_lcdWriteMode = active;
    g_lcdWriteStartMs = startMs;
    xSemaphoreGive(displayMutex);
  }
}

void syncPinStateToDisplay(bool active, int len, unsigned long lockUntil) {
  g_pinTypingFlag = active;
  if (displayMutex && xSemaphoreTake(displayMutex, pdMS_TO_TICKS(40)) == pdTRUE) {
    g_lcdPinActive = active;
    g_lcdPinLen = len;
    g_lcdPinLockUntil = lockUntil;
    xSemaphoreGive(displayMutex);
  }
}

void syncCardLockToDisplay(unsigned long lockUntil) {
  if (displayMutex && xSemaphoreTake(displayMutex, pdMS_TO_TICKS(40)) == pdTRUE) {
    g_lcdCardLockUntil = lockUntil;
    xSemaphoreGive(displayMutex);
  }
}

void syncGatePolicyToDisplay(uint8_t mode, bool curfewAct, int16_t curfewEnd) {
  g_sharedGateMode = mode;
  g_sharedCurfewActive = curfewAct;
  if (displayMutex && xSemaphoreTake(displayMutex, pdMS_TO_TICKS(40)) == pdTRUE) {
    g_lcdGateMode = mode;
    g_lcdCurfewActive = curfewAct;
    g_lcdCurfewEndMin = curfewEnd;
    xSemaphoreGive(displayMutex);
  }
}

// ===== TIẾN TRÌNH ĐỘC LẬP ĐIỀU KHIỂN CỬA (SERVO - CORE 1) =====
void triggerOpenDoor() {
  taskENTER_CRITICAL(&doorMux);
  g_doorTrigger = true;
  g_doorCloseTrigger = false;
  g_manualMoveReq = false;
  taskEXIT_CRITICAL(&doorMux);
}

void triggerHoldOpenDoor(bool hold) {
  taskENTER_CRITICAL(&doorMux);
  g_doorHoldOpen = hold;
  if (hold) {
    g_doorCloseTrigger = false;
    g_manualMoveReq = false;
  } else {
    g_doorTrigger = false;
    if (g_doorState == DOOR_OPEN_HOLD || g_doorState == DOOR_OPEN || g_doorState == DOOR_OPENING) {
      g_doorCloseTrigger = true;
    }
  }
  taskEXIT_CRITICAL(&doorMux);
}

bool triggerCloseDoor(bool forceExitHold = false) {
  bool canClose = false;
  taskENTER_CRITICAL(&doorMux);
  if (forceExitHold) {
    g_doorHoldOpen = false;
  }
  if (!g_doorHoldOpen &&
      (g_doorState == DOOR_OPEN || g_doorState == DOOR_OPENING || g_doorState == DOOR_OPEN_HOLD)) {
    g_doorCloseTrigger = true;
    g_doorTrigger = false;
    g_manualMoveReq = false;
    canClose = true;
  }
  taskEXIT_CRITICAL(&doorMux);
  return canClose;
}

#if ENABLE_DEBUG_SERIAL
void requestManualAngle(int angle) {
  angle = constrain(angle, 0, 180);
  taskENTER_CRITICAL(&doorMux);
  if (g_doorState == DOOR_IDLE) {
    g_manualTargetAngle = angle;
    g_manualMoveReq = true;
  }
  taskEXIT_CRITICAL(&doorMux);
}
#endif

void doorTask(void *pvParameters) {
  int currentAngle = ANGLE_CLOSE;
  DoorState localState = DOOR_IDLE;
  unsigned long openDeadlineMs = 0;

  for (;;) {
    bool triggered = false;
    bool closeTriggered = false;
    bool holdOpen = false;
    bool manualReq = false;
    int manualTarget = ANGLE_CLOSE;

    taskENTER_CRITICAL(&doorMux);
    if (g_doorTrigger) {
      triggered = true;
      g_doorTrigger = false;
    }
    if (g_doorCloseTrigger) {
      closeTriggered = true;
      g_doorCloseTrigger = false;
    }
    holdOpen = g_doorHoldOpen;
    if (g_manualMoveReq) {
      manualReq = true;
      manualTarget = g_manualTargetAngle;
    }
    taskEXIT_CRITICAL(&doorMux);

    // Ưu tiên chế độ Mở giữ khẩn cấp từ Quản lý
    if (holdOpen) {
      if (localState == DOOR_IDLE || localState == DOOR_CLOSING) {
        localState = DOOR_OPENING;
        taskENTER_CRITICAL(&doorMux);
        g_doorState = DOOR_OPENING;
        g_doorOpenDeadlineMs = 0;
        taskEXIT_CRITICAL(&doorMux);
      } else if (localState == DOOR_OPEN) {
        localState = DOOR_OPEN_HOLD;
        openDeadlineMs = 0;
        taskENTER_CRITICAL(&doorMux);
        g_doorState = DOOR_OPEN_HOLD;
        g_doorOpenDeadlineMs = 0;
        taskEXIT_CRITICAL(&doorMux);
      }
    } else if (closeTriggered || localState == DOOR_OPEN_HOLD) {
      if (localState == DOOR_OPEN || localState == DOOR_OPENING || localState == DOOR_OPEN_HOLD) {
        localState = DOOR_CLOSING;
        openDeadlineMs = 0;
        taskENTER_CRITICAL(&doorMux);
        g_doorState = DOOR_CLOSING;
        g_doorOpenDeadlineMs = 0;
        taskEXIT_CRITICAL(&doorMux);
      }
    } else if (triggered) {
      if (localState == DOOR_OPEN) {
        openDeadlineMs = millis() + OPEN_TIME;
        taskENTER_CRITICAL(&doorMux);
        g_doorOpenDeadlineMs = openDeadlineMs;
        taskEXIT_CRITICAL(&doorMux);
      } else {
        localState = DOOR_OPENING;
        taskENTER_CRITICAL(&doorMux);
        g_doorState = DOOR_OPENING;
        taskEXIT_CRITICAL(&doorMux);
      }
    }

    if (localState == DOOR_OPENING) {
      if (currentAngle != ANGLE_OPEN) {
        currentAngle += (ANGLE_OPEN > currentAngle) ? 1 : -1;
        doorServo.write(currentAngle);
      } else if (holdOpen) {
        localState = DOOR_OPEN_HOLD;
        openDeadlineMs = 0;
        taskENTER_CRITICAL(&doorMux);
        g_doorState = DOOR_OPEN_HOLD;
        g_doorOpenDeadlineMs = 0;
        taskEXIT_CRITICAL(&doorMux);
      } else {
        localState = DOOR_OPEN;
        openDeadlineMs = millis() + OPEN_TIME;
        taskENTER_CRITICAL(&doorMux);
        g_doorState = DOOR_OPEN;
        g_doorOpenDeadlineMs = openDeadlineMs;
        taskEXIT_CRITICAL(&doorMux);
      }
    } else if (localState == DOOR_OPEN) {
      if ((long)(openDeadlineMs - millis()) <= 0) {
        localState = DOOR_CLOSING;
        taskENTER_CRITICAL(&doorMux);
        g_doorState = DOOR_CLOSING;
        g_doorOpenDeadlineMs = 0;
        taskEXIT_CRITICAL(&doorMux);
      }
    } else if (localState == DOOR_OPEN_HOLD) {
      // Giữ nguyên ở ANGLE_OPEN cho tới khi Quản lý tắt mở giữ / đóng cửa
    } else if (localState == DOOR_CLOSING) {
      if (currentAngle != ANGLE_CLOSE) {
        currentAngle += (ANGLE_CLOSE > currentAngle) ? 1 : -1;
        doorServo.write(currentAngle);
      } else {
        localState = DOOR_IDLE;
        taskENTER_CRITICAL(&doorMux);
        g_doorState = DOOR_IDLE;
        g_doorOpenDeadlineMs = 0;
        taskEXIT_CRITICAL(&doorMux);
      }
    } else if (manualReq) {
      if (currentAngle != manualTarget) {
        currentAngle += (manualTarget > currentAngle) ? 1 : -1;
        doorServo.write(currentAngle);
      } else {
        taskENTER_CRITICAL(&doorMux);
        g_manualMoveReq = false;
        taskEXIT_CRITICAL(&doorMux);
      }
    }

    vTaskDelay(pdMS_TO_TICKS(STEP_DELAY_MS));
  }
}

// ===== TIẾN TRÌNH MẠNG CHUYÊN BIỆT TRÊN CORE 0 (KEEP-ALIVE HTTPS SIÊU NHANH) =====
WiFiClientSecure g_tlsClient;
HTTPClient g_http;

void resetHttpsConnection() {
  g_http.setReuse(false);
  g_http.end();
  g_tlsClient.stop();
  g_http.setReuse(true);
}

int performHttpsPost(const String &endpoint, const String &payload, String &outBody, uint16_t timeoutMs = 8000) {
  if (WiFi.status() != WL_CONNECTED) return -1;

  for (int attempt = 0; attempt < 2; attempt++) {
    g_http.setReuse(true);
    g_http.setConnectTimeout(4500);
    g_http.setTimeout(timeoutMs);

    if (!g_http.begin(g_tlsClient, String(SERVER_URL) + endpoint)) {
      resetHttpsConnection();
      vTaskDelay(pdMS_TO_TICKS(40));
      continue;
    }

    g_http.addHeader("Content-Type", "application/json");
    g_http.addHeader("x-device-key", DEVICE_KEY);
    g_http.addHeader("Connection", "keep-alive");

    unsigned long t0 = millis();
    int httpCode = g_http.POST(payload);
    if (httpCode > 0) {
      outBody = g_http.getString();
      g_http.end(); // Giữ nguyên socket TLS Keep-Alive mở sẵn cho lượt kế tiếp!
#if ENABLE_DEBUG_SERIAL
      Serial.printf("[PERF] POST %s -> HTTP %d (%lu ms | attempt %d)\n",
                    endpoint.c_str(), httpCode, millis() - t0, attempt + 1);
#endif
      return httpCode;
    }

#if ENABLE_DEBUG_SERIAL
    Serial.printf("[HTTPS POST %s] Attempt %d failed: %d (%s) after %lu ms\n",
                  endpoint.c_str(), attempt + 1, httpCode, g_http.errorToString(httpCode).c_str(), millis() - t0);
#endif

    // Socket cũ đã bị server đóng -> mở kết nối mới và thử lại ngay
    resetHttpsConnection();

    if (WiFi.status() != WL_CONNECTED) return -1;
    vTaskDelay(pdMS_TO_TICKS(40));
  }
  return -1;
}

int performHttpsGet(const String &endpoint, String &outBody, uint16_t timeoutMs = 3200) {
  if (WiFi.status() != WL_CONNECTED) return -1;

  for (int attempt = 0; attempt < 2; attempt++) {
    g_http.setReuse(true);
    g_http.setConnectTimeout(3500);
    g_http.setTimeout(timeoutMs);

    if (!g_http.begin(g_tlsClient, String(SERVER_URL) + endpoint)) {
      resetHttpsConnection();
      return -1;
    }

    g_http.addHeader("x-device-key", DEVICE_KEY);
    g_http.addHeader("Connection", "keep-alive");

    int httpCode = g_http.GET();
    if (httpCode > 0) {
      outBody = g_http.getString();
      g_http.end(); // Giữ kết nối ấm cho POST /quet-the sắp tới
      return httpCode;
    }

    resetHttpsConnection();
    if (WiFi.status() != WL_CONNECTED) return -1;
    if (attempt == 0) vTaskDelay(pdMS_TO_TICKS(30));
  }
  return -1;
}

void processNetRequest(const NetRequest &req) {
  NetResponse resp;
  memset(&resp, 0, sizeof(resp));
  resp.reqId = req.reqId;

  if (req.type == NET_VERIFY_CARD) {
    resp.type = RESP_CARD_RESULT;
    resp.statusCode = -1;
    maskUidSafe(req.uid, resp.uidMasked, sizeof(resp.uidMasked));

    JsonDocument reqDoc;
    reqDoc["maKhu"]  = MA_KHU;
    reqDoc["uid"]    = req.uid;
    reqDoc["secret"] = req.secret;
    String payload;
    serializeJson(reqDoc, payload);

    String body;
    int code = performHttpsPost("/quet-the", payload, body, 8000);

#if ENABLE_DEBUG_SERIAL
    Serial.printf("[CARD POST] maKhu=%d | UID=%s | HTTP=%d | body=%s\n",
                  MA_KHU, req.uid, code, body.c_str());
#endif

    if (code >= 200 && code < 500) {
      JsonDocument resDoc;
      if (deserializeJson(resDoc, body) == DeserializationError::Ok && resDoc["allow"].is<bool>()) {
        bool allow = resDoc["allow"] | false;
        const char* rc  = resDoc["reasonCode"] | "";
        const char* msg = resDoc["message"] | "";

        if (allow) {
          resp.statusCode = 1;
        } else if (
          strcmp(rc, "MISSING_INFO") == 0 ||
          strcmp(rc, "MISSING_DATA") == 0 ||
          strcmp(rc, "GATE_LOCKED") == 0 ||
          strcmp(rc, "CURFEW_ACTIVE") == 0 ||
          strstr(msg, "Thiếu thông tin") != NULL ||
          strstr(msg, "Thieu thong tin") != NULL
        ) {
          // Không tính vào bộ đếm sai 3 lần khóa thẻ
          resp.statusCode = 2;
        } else {
          resp.statusCode = 0;
        }

        copySafeStr(resp.reasonCode, sizeof(resp.reasonCode), strlen(rc) > 0 ? rc : (allow ? "OK" : "INVALID_CARD"));
        copySafeStr(resp.label, sizeof(resp.label), resDoc["data"]["tenPhong"] | "");
      } else {
        resp.statusCode = -2;
      }
    } else if (code >= 500) {
      resp.statusCode = -2;
    }
    xQueueSend(netRespQueue, &resp, pdMS_TO_TICKS(100));

  } else if (req.type == NET_VERIFY_PIN) {
    resp.type = RESP_PIN_RESULT;
    resp.statusCode = -1;

    JsonDocument reqDoc;
    reqDoc["maKhu"]   = MA_KHU;
    reqDoc["matKhau"] = req.pin;
    String payload;
    serializeJson(reqDoc, payload);

    String body;
    int code = performHttpsPost("/kiem-tra-mat-khau", payload, body, 8000);

#if ENABLE_DEBUG_SERIAL
    Serial.printf("[PIN POST] maKhu=%d | HTTP=%d | body=%s\n", MA_KHU, code, body.c_str());
#endif

    if (code >= 200 && code < 500) {
      JsonDocument resDoc;
      if (deserializeJson(resDoc, body) == DeserializationError::Ok && resDoc["allow"].is<bool>()) {
        bool allow = resDoc["allow"] | false;
        const char* rc = resDoc["reasonCode"] | "";
        if (allow) {
          resp.statusCode = 1;
        } else if (strcmp(rc, "GATE_LOCKED") == 0 || strcmp(rc, "CURFEW_ACTIVE") == 0) {
          resp.statusCode = 2;
          copySafeStr(resp.reasonCode, sizeof(resp.reasonCode), rc);
        } else {
          resp.statusCode = 0;
        }
      } else {
        resp.statusCode = -2;
      }
    } else if (code >= 500) {
      resp.statusCode = -2;
    }
    xQueueSend(netRespQueue, &resp, pdMS_TO_TICKS(100));

  } else if (req.type == NET_CONFIRM_WRITE) {
    resp.type = RESP_WRITE_CONFIRM;

    JsonDocument reqDoc;
    reqDoc["maKhu"]     = MA_KHU;
    reqDoc["sessionId"] = req.sessionId;
    reqDoc["uid"]       = req.uid;
    reqDoc["secret"]    = req.secret;
    String payload;
    serializeJson(reqDoc, payload);

    String body;
    resp.statusCode = performHttpsPost("/xac-nhan-ghi", payload, body, 8000);
    xQueueSend(netRespQueue, &resp, pdMS_TO_TICKS(100));

  } else if (req.type == NET_SEND_ALERT) {
    JsonDocument reqDoc;
    reqDoc["maKhu"]         = MA_KHU;
    reqDoc["loaiCanhBao"]   = req.alertType;
    reqDoc["soLanSai"]      = req.wrongCount;
    reqDoc["khoaTrongGiay"] = req.lockSec;
    reqDoc["chiTiet"]       = req.alertDetail;
    String payload;
    serializeJson(reqDoc, payload);

    String body;
    performHttpsPost("/canh-bao", payload, body, 5000);

  } else if (req.type == NET_SEND_ACCESS_LOG) {
    JsonDocument reqDoc;
    reqDoc["maKhu"]         = MA_KHU;
    reqDoc["phuongThuc"]    = req.alertType;
    reqDoc["ketQua"]        = req.logResult;
    reqDoc["chiTiet"]       = req.alertDetail;
    if (req.eventEpoch >= MIN_VALID_EPOCH) {
      reqDoc["thoiGianEpoch"] = req.eventEpoch;
    }
    String payload;
    serializeJson(reqDoc, payload);

    String body;
    performHttpsPost("/nhat-ky-offline", payload, body, 5000);
  }
}

const char* doorStateToQueryStr(DoorState st) {
  switch (st) {
    case DOOR_OPEN:      return "OPEN";
    case DOOR_OPEN_HOLD: return "OPEN_HOLD";
    case DOOR_OPENING:   return "OPENING";
    case DOOR_CLOSING:   return "CLOSING";
    default:             return "CLOSED";
  }
}

void runPollFromNetTask() {
  DoorState dState = g_doorState;
  String endpoint = "/lenh-ghi?maKhu=" + String(MA_KHU)
                  + "&door=" + String(doorStateToQueryStr(dState))
                  + "&curfew=" + String(g_sharedCurfewActive ? 1 : 0);

  String body;
  int httpCode = performHttpsGet(endpoint, body, 3200);
  if (httpCode != 200) return;

  JsonDocument resDoc;
  if (deserializeJson(resDoc, body) != DeserializationError::Ok) return;

  // 0. Đồng bộ mã băm PIN Offline nếu Backend gửi kèm pinHash (64 ký tự hex)
  const char* remotePinHash = resDoc["pinHash"] | "";
  if (strlen(remotePinHash) == 64) {
    NetResponse resp;
    memset(&resp, 0, sizeof(resp));
    resp.type = RESP_SYNC_PIN_HASH;
    copySafeStr(resp.pinHash, sizeof(resp.pinHash), remotePinHash);
    xQueueSend(netRespQueue, &resp, pdMS_TO_TICKS(30));
  }

  // 1. Đồng bộ chính sách cổng: thời gian server, chế độ khóa cứng/mở giữ & khung giờ giới nghiêm
  bool hasServerTime = resDoc["serverTime"].is<int64_t>() || resDoc["serverTime"].is<long>();
  bool hasModeField  = resDoc["gateMode"].is<const char*>() || resDoc["hardLock"].is<bool>();
  JsonObject curfewObj = resDoc["curfew"];
  bool hasCurfewObj  = !curfewObj.isNull();

  if (hasServerTime || hasModeField || hasCurfewObj) {
    NetResponse resp;
    memset(&resp, 0, sizeof(resp));
    resp.type = RESP_GATE_POLICY;
    resp.serverTime = resDoc["serverTime"] | (int64_t)0;

    if (hasModeField) {
      resp.hasGateMode = true;
      const char* modeStr = resDoc["gateMode"] | "";
      if (strcmp(modeStr, "LOCKED") == 0) {
        resp.gateMode = GATE_LOCKED;
      } else if (strcmp(modeStr, "OPEN_HOLD") == 0) {
        resp.gateMode = GATE_OPEN_HOLD;
      } else if (strcmp(modeStr, "NORMAL") == 0) {
        resp.gateMode = GATE_NORMAL;
      } else if (resDoc["hardLock"].is<bool>()) {
        resp.gateMode = (resDoc["hardLock"] | false) ? GATE_LOCKED : GATE_NORMAL;
      } else {
        resp.gateMode = GATE_NORMAL;
      }
    }

    if (hasCurfewObj) {
      resp.hasCurfew = true;
      resp.curfewEnabled = curfewObj["enabled"] | false;
      if (curfewObj["startMin"].is<int>()) {
        resp.curfewStartMin = (int16_t)constrain((int)(curfewObj["startMin"] | 0), 0, 1439);
      } else {
        resp.curfewStartMin = (int16_t)parseHHMMToMinutes(curfewObj["startTime"] | "", 0);
      }
      if (curfewObj["endMin"].is<int>()) {
        resp.curfewEndMin = (int16_t)constrain((int)(curfewObj["endMin"] | 360), 0, 1439);
      } else {
        resp.curfewEndMin = (int16_t)parseHHMMToMinutes(curfewObj["endTime"] | "", 360);
      }
    }

    xQueueSend(netRespQueue, &resp, pdMS_TO_TICKS(40));
  }

  // 2. Lệnh điều khiển tức thời từ Quản lý / Chủ trọ (mở xuyên giới nghiêm/khóa cứng hoặc đóng ngay)
  JsonObject cmdObj = resDoc["remoteCmd"];
  if (!cmdObj.isNull()) {
    const char* action = cmdObj["action"] | "";
    if (strlen(action) > 0) {
      NetResponse resp;
      memset(&resp, 0, sizeof(resp));
      resp.type = RESP_REMOTE_CMD;
      copySafeStr(resp.cmdId, sizeof(resp.cmdId), cmdObj["id"] | "");
      copySafeStr(resp.cmdAction, sizeof(resp.cmdAction), action);
      copySafeStr(resp.label, sizeof(resp.label), cmdObj["label"] | "Quan ly");
      resp.bypassLock = cmdObj["bypassLock"] | true;
      xQueueSend(netRespQueue, &resp, pdMS_TO_TICKS(50));
    }
  }

  // 3. Lệnh mở cửa từ NFC điện thoại (giữ nguyên tương thích ngược)
  bool remoteOpen = resDoc["openDoor"] | false;
  if (remoteOpen) {
    NetResponse resp;
    memset(&resp, 0, sizeof(resp));
    resp.type = RESP_REMOTE_OPEN;
    copySafeStr(resp.label, sizeof(resp.label), resDoc["tenPhong"] | "NFC");
    resp.bypassLock = resDoc["bypassLock"] | false;
    xQueueSend(netRespQueue, &resp, pdMS_TO_TICKS(50));
  }

  // 4. Lệnh ghi phôi thẻ mới từ Web
  if (!g_localWriteBlockPoll) {
    bool hasJob = resDoc["hasJob"] | false;
    if (hasJob) {
      const char* sid = resDoc["sessionId"] | "";
      const char* secret = resDoc["secret"] | "";
      if (strlen(sid) > 0 && strlen(secret) > 0 && strlen(secret) <= 16) {
        NetResponse resp;
        memset(&resp, 0, sizeof(resp));
        resp.type = RESP_WRITE_JOB;
        copySafeStr(resp.sessionId, sizeof(resp.sessionId), sid);
        copySafeStr(resp.secret, sizeof(resp.secret), secret);
        xQueueSend(netRespQueue, &resp, pdMS_TO_TICKS(50));
      }
    } else {
      NetResponse resp;
      memset(&resp, 0, sizeof(resp));
      resp.type = RESP_WRITE_CANCEL;
      xQueueSend(netRespQueue, &resp, pdMS_TO_TICKS(50));
    }
  }
}

void netTask(void *pvParameters) {
  g_tlsClient.setInsecure();
  g_tlsClient.setTimeout(8);
  g_tlsClient.setNoDelay(true);
  g_tlsClient.setHandshakeTimeout(6);
  g_http.setReuse(true);

  WiFi.mode(WIFI_STA);
  WiFi.setSleep(false);
  WiFi.setTxPower(WIFI_POWER_17dBm); // Tối ưu độ ổn định gói tin HTTPS, tránh rớt gói gây trễ

  for (int i = 0; i < WIFI_COUNT; i++) {
    wifiMulti.addAP(WIFI_LIST[i].ssid, WIFI_LIST[i].pass);
  }

  unsigned long lastWifiTryMs = 0;
  unsigned long lastPollMs = 0;
  bool prevConnected = false;
  bool ntpStarted = false;

  wifiMulti.run(4000);
  lastWifiTryMs = millis();

  for (;;) {
    bool connected = (WiFi.status() == WL_CONNECTED);
    g_netWifiConnected = connected;

    if (connected && !prevConnected) {
      prevConnected = true;
      if (!ntpStarted) {
        ntpStarted = true;
        // Đồng bộ UTC chuẩn (khi tính giờ VN luôn cộng +7h -> không phụ thuộc chuỗi TZ)
        configTime(0, 0, "pool.ntp.org", "time.google.com", "time.nist.gov");
      }
      NetResponse resp;
      memset(&resp, 0, sizeof(resp));
      resp.type = RESP_WIFI_ONLINE;
      xQueueSend(netRespQueue, &resp, 0);
      lastPollMs = 0; // Poll ngay khi vừa có mạng để đồng bộ khóa cứng & giờ giới nghiêm
    } else if (!connected) {
      if (prevConnected) {
        prevConnected = false;
        resetHttpsConnection();
      }
      if (millis() - lastWifiTryMs >= WIFI_RETRY_MS) {
        lastWifiTryMs = millis();
        wifiMulti.run(3500);
      }
    }

    // Ưu tiên cao nhất: xử lý ngay lập tức tác vụ quẹt thẻ / nhập PIN / ghi thẻ (độ trễ hàng đợi <= 10ms)
    NetRequest req;
    if (xQueueReceive(netReqQueue, &req, pdMS_TO_TICKS(10)) == pdTRUE) {
      processNetRequest(req);
      // Nếu còn yêu cầu người dùng đang chờ thì xử lý hết trước khi quay lại poll
      if (uxQueueMessagesWaiting(netReqQueue) > 0) continue;
      // Giãn nhẹ poll ngay sau khi vừa xác thực để không tranh tài nguyên
      if (millis() - lastPollMs > POLL_INTERVAL_MS - 600) {
        lastPollMs = millis() - (POLL_INTERVAL_MS - 600);
      }
      continue;
    }

    // Poll định kỳ giữ kết nối TLS luôn ấm & nhận lệnh từ xa / giờ giới nghiêm
    if (connected && !g_pinTypingFlag && !g_waitingNetAuth &&
        uxQueueMessagesWaiting(netReqQueue) == 0 &&
        (millis() - lastPollMs >= POLL_INTERVAL_MS)) {
      lastPollMs = millis();
      runPollFromNetTask();
    }
  }
}

// ===== ĐỌC / GHI RFID RC522 (TỐI ƯU TỐC ĐỘ & CHỐNG HỤT SÓNG) =====
String getCardUID() {
  String uidStr = "";
  for (byte i = 0; i < rfid.uid.size; i++) {
    if (rfid.uid.uidByte[i] < 0x10) uidStr += "0";
    uidStr += String(rfid.uid.uidByte[i], HEX);
  }
  uidStr.toUpperCase();
  return uidStr;
}

bool writeSecretToCard(const String &secret) {
  byte buffer[16];
  memset(buffer, 0, 16);
  int len = min((int)secret.length(), 16);
  for (int i = 0; i < len; i++) buffer[i] = secret[i];

  for (int attempt = 0; attempt < 2; attempt++) {
    MFRC522::StatusCode status = rfid.PCD_Authenticate(
      MFRC522::PICC_CMD_MF_AUTH_KEY_A, TARGET_BLOCK, &key, &(rfid.uid)
    );
    if (status == MFRC522::STATUS_OK) {
      status = rfid.MIFARE_Write(TARGET_BLOCK, buffer, 16);
      if (status == MFRC522::STATUS_OK) return true;
    }

    rfid.PCD_StopCrypto1();
    vTaskDelay(pdMS_TO_TICKS(20));
    byte atqa[2];
    byte atqaSize = sizeof(atqa);
    if (rfid.PICC_WakeupA(atqa, &atqaSize) != MFRC522::STATUS_OK || !rfid.PICC_ReadCardSerial()) {
      break;
    }
  }
  return false;
}

CardReadStatus readSecretFromCardOnce(String &outSecret) {
  byte buffer[18];
  byte size = sizeof(buffer);

  MFRC522::StatusCode status = rfid.PCD_Authenticate(
    MFRC522::PICC_CMD_MF_AUTH_KEY_A, TARGET_BLOCK, &key, &(rfid.uid)
  );
  if (status != MFRC522::STATUS_OK) return CARD_READ_FAIL;

  status = rfid.MIFARE_Read(TARGET_BLOCK, buffer, &size);
  if (status != MFRC522::STATUS_OK) return CARD_READ_FAIL;

  bool allZero = true;
  bool allFF = true;
  for (byte i = 0; i < 16; i++) {
    if (buffer[i] != 0x00) allZero = false;
    if (buffer[i] != 0xFF) allFF = false;
  }
  if (allZero || allFF) {
    outSecret = "";
    return CARD_READ_EMPTY;
  }

  outSecret = "";
  for (byte i = 0; i < 16; i++) {
    if (buffer[i] == 0) break;
    if (buffer[i] < 0x20 || buffer[i] > 0x7E) {
      outSecret = "";
      return CARD_READ_FAIL;
    }
    outSecret += (char)buffer[i];
  }
  outSecret.trim();
  return (outSecret.length() == 0) ? CARD_READ_EMPTY : CARD_READ_OK;
}

CardReadStatus readSecretFromCardWithRetry(String &outSecret, int maxAttempts = 3) {
  for (int attempt = 0; attempt < maxAttempts; attempt++) {
    CardReadStatus st = readSecretFromCardOnce(outSecret);
    if (st == CARD_READ_OK || st == CARD_READ_EMPTY) {
      return st;
    }

    rfid.PCD_StopCrypto1();
    vTaskDelay(pdMS_TO_TICKS(15));

    byte atqa[2];
    byte atqaSize = sizeof(atqa);
    if (rfid.PICC_WakeupA(atqa, &atqaSize) != MFRC522::STATUS_OK || !rfid.PICC_ReadCardSerial()) {
      break;
    }
  }
  return CARD_READ_FAIL;
}

// ===== ĐẨY CẢNH BÁO & LOG OFFLINE KHÔNG CHẶN SANG CORE 0 =====
void enqueueSecurityAlert(
  const char* alertType,
  int soLanSai,
  int khoaTrongGiay,
  const char* detail
) {
  NetRequest req;
  memset(&req, 0, sizeof(req));
  req.type = NET_SEND_ALERT;
  copySafeStr(req.alertType, sizeof(req.alertType), alertType);
  copySafeStr(req.alertDetail, sizeof(req.alertDetail), detail);
  req.wrongCount = soLanSai;
  req.lockSec = khoaTrongGiay;
  xQueueSend(netReqQueue, &req, 0);
}

void pushOfflineAccessLog(const char* method, const char* result, const char* detail) {
  int64_t nowEpoch = (int64_t)time(nullptr);

  // Nếu đang có Wi-Fi và hàng đợi còn trống -> đẩy ngay lập tức
  if (g_netWifiConnected && netReqQueue != NULL && uxQueueSpacesAvailable(netReqQueue) > 2) {
    NetRequest req;
    memset(&req, 0, sizeof(req));
    req.type = NET_SEND_ACCESS_LOG;
    copySafeStr(req.alertType, sizeof(req.alertType), method);
    copySafeStr(req.logResult, sizeof(req.logResult), result);
    copySafeStr(req.alertDetail, sizeof(req.alertDetail), detail);
    req.eventEpoch = nowEpoch;
    if (xQueueSend(netReqQueue, &req, 0) == pdTRUE) return;
  }

  // Nếu mất mạng hoặc hàng đợi bận -> lưu vào bộ đệm vòng để đồng bộ bù sau
  int tail = (g_offlineLogHead + g_offlineLogCount) % MAX_OFFLINE_LOGS;
  if (g_offlineLogCount == MAX_OFFLINE_LOGS) {
    g_offlineLogHead = (g_offlineLogHead + 1) % MAX_OFFLINE_LOGS;
  } else {
    g_offlineLogCount++;
  }
  copySafeStr(g_offlineLogs[tail].method, sizeof(g_offlineLogs[tail].method), method);
  copySafeStr(g_offlineLogs[tail].result, sizeof(g_offlineLogs[tail].result), result);
  copySafeStr(g_offlineLogs[tail].detail, sizeof(g_offlineLogs[tail].detail), detail);
  g_offlineLogs[tail].epochSec = nowEpoch;
}

void flushOfflineAccessLogs() {
  if (!g_netWifiConnected || g_offlineLogCount == 0 || g_waitingNetAuth) return;
  unsigned long now = millis();
  if (now - g_lastOfflineLogFlushMs < 1500) return;
  if (uxQueueMessagesWaiting(netReqQueue) > 0) return;

  g_lastOfflineLogFlushMs = now;
  OfflineLogItem &item = g_offlineLogs[g_offlineLogHead];

  NetRequest req;
  memset(&req, 0, sizeof(req));
  req.type = NET_SEND_ACCESS_LOG;
  copySafeStr(req.alertType, sizeof(req.alertType), item.method);
  copySafeStr(req.logResult, sizeof(req.logResult), item.result);
  copySafeStr(req.alertDetail, sizeof(req.alertDetail), item.detail);
  req.eventEpoch = item.epochSec;

  if (xQueueSend(netReqQueue, &req, 0) == pdTRUE) {
    g_offlineLogHead = (g_offlineLogHead + 1) % MAX_OFFLINE_LOGS;
    g_offlineLogCount--;
  }
}

void recordBlockedAttemptIfAllowed(const char* method, const char* detail) {
  unsigned long now = millis();
  if (now - g_lastBlockLogMs < BLOCK_LOG_COOLDOWN) return;
  g_lastBlockLogMs = now;
  pushOfflineAccessLog(method, "ThatBai", detail);
}

// ===== XÁC THỰC MẬT KHẨU OFFLINE KHI MẤT MẠNG / LỖI SERVER =====
void handleOfflinePinCheck(const String &pin) {
  // Kiểm tra bảo vệ 2 lớp: Khóa cứng & Giờ giới nghiêm vẫn chặn kể cả Offline
  if (g_gateMode == GATE_LOCKED) {
    showToast("CONG KHOA CUNG!", "Lien he quan ly", 2200);
    recordBlockedAttemptIfAllowed("MatKhauPIN_Offline", "Co nhap PIN khi cong khoa cung (Offline)");
    return;
  }
  if (isCurfewActiveNow()) {
    showToast("GIO GIOI NGHIEM", "Mo luc " + formatMinutesHHMM(g_curfewEndMin), 2200);
    recordBlockedAttemptIfAllowed("MatKhauPIN_Offline", "Co nhap PIN trong gio gioi nghiem (Offline)");
    return;
  }

  if (!g_hasOfflinePin || g_cachedPinHash.length() != 64) {
    showToast("TAM MAT MANG", "Chua co ma luu!", 2200);
    return;
  }

  String inputHash = computePinHash(pin);
  if (constantTimeHexEqual(inputHash, g_cachedPinHash)) {
    wrongPinCount = 0;
    pinLockUntilMs = 0;
    syncPinStateToDisplay(false, 0, 0);
    showToast("MO CUA OFFLINE", "Che do du phong", 1800);
    triggerOpenDoor();
    pushOfflineAccessLog("MatKhauPIN_Offline", "ThanhCong", "Mo cua bang PIN du phong (Offline)");
  } else {
    wrongPinCount++;
    pushOfflineAccessLog("MatKhauPIN_Offline", "ThatBai", "Nhap sai mat khau ban phim (Offline)");
    if (wrongPinCount >= MAX_WRONG_PIN_ATTEMPTS) {
      pinLockUntilMs = millis() + PIN_LOCK_MS;
      syncPinStateToDisplay(false, 0, pinLockUntilMs);
      g_pendingOfflinePinLockAlert = true;
      showToast("KHOA BAN PHIM 5P", "Sai ma (Offline)", 2600);
    } else {
      int remainTries = MAX_WRONG_PIN_ATTEMPTS - wrongPinCount;
      showToast("SAI PIN OFFLINE", "Con " + String(remainTries) + " lan thu", 2200);
    }
  }
}

// ===== CHỈ GỌI KHI BACKEND XÁC NHẬN MÃ THẺ SAI (ĐỦ 3 LẦN -> KHÓA 5 PHÚT) =====
void handleBackendRejectedCard(
  const String &shortTitle,
  const String &subLine,
  const String &alertReason,
  const char* uidMasked
) {
  wrongCardCount++;

  if (wrongCardCount >= MAX_WRONG_CARD_ATTEMPTS) {
    cardLockUntilMs = millis() + CARD_LOCK_MS;
    syncCardLockToDisplay(cardLockUntilMs);

    String detail = alertReason + " (UID " + String(uidMasked) + ")";
    enqueueSecurityAlert(
      "QUET_THE_SAI_LIEN_TUC",
      wrongCardCount,
      (int)(CARD_LOCK_MS / 1000),
      detail.c_str()
    );

    showToast("KHOA QUET THE 5P", "Dung PIN / NFC", 2600);
  } else {
    int remainTries = MAX_WRONG_CARD_ATTEMPTS - wrongCardCount;
    String line1 = shortTitle + " (" + String(remainTries) + ")";
    showToast(line1, subLine, 2300);
  }
}

// ===== NHẬN KẾT QUẢ TỪ CORE 0 =====
void handleNetResponses() {
  NetResponse resp;
  while (xQueueReceive(netRespQueue, &resp, 0) == pdTRUE) {
    if (resp.type == RESP_WIFI_ONLINE) {
      showToast("DA KET NOI", "San sang!", 1500);
      if (g_pendingOfflinePinLockAlert) {
        g_pendingOfflinePinLockAlert = false;
        enqueueSecurityAlert(
          "MAT_KHAU_SAI_LIEN_TUC",
          MAX_WRONG_PIN_ATTEMPTS,
          (int)(PIN_LOCK_MS / 1000),
          "Nhap sai mat khau ban phim 5 lan lien tiep (che do Offline)"
        );
      }
    } else if (resp.type == RESP_SYNC_PIN_HASH) {
      saveOfflinePinHash(String(resp.pinHash));

    } else if (resp.type == RESP_GATE_POLICY) {
      if (resp.serverTime >= MIN_VALID_EPOCH) {
        syncClockFromServer(resp.serverTime);
      }

      bool policyChanged = false;
      uint8_t prevMode = g_gateMode;

      if (resp.hasGateMode && resp.gateMode != g_gateMode) {
        g_gateMode = resp.gateMode;
        policyChanged = true;

        if (g_gateMode == GATE_LOCKED) {
          // Khóa cứng tức thì: đóng cửa ngay lập tức, hủy nhập PIN
          triggerCloseDoor(true);
          if (pinBuffer.length() > 0) {
            pinBuffer = "";
            syncPinStateToDisplay(false, 0, pinLockUntilMs);
          }
          showToast("CONG KHOA CUNG!", "Quan ly da khoa", 2200);
        } else if (g_gateMode == GATE_OPEN_HOLD) {
          triggerHoldOpenDoor(true);
          showToast("MO GIU SU CO!", "Quan ly mo cua", 2000);
        } else {
          // Quay về bình thường
          if (prevMode == GATE_OPEN_HOLD) {
            triggerHoldOpenDoor(false);
            showToast("DONG CUA LAI", "Che do binh thuong", 1800);
          } else if (prevMode == GATE_LOCKED) {
            showToast("DA MO KHOA CONG", "Hoat dong lai!", 1800);
          }
        }
      }

      if (resp.hasCurfew) {
        if (resp.curfewEnabled != g_curfewEnabled ||
            resp.curfewStartMin != g_curfewStartMin ||
            resp.curfewEndMin != g_curfewEndMin) {
          g_curfewEnabled  = resp.curfewEnabled;
          g_curfewStartMin = resp.curfewStartMin;
          g_curfewEndMin   = resp.curfewEndMin;
          policyChanged    = true;
        }
      }

      bool nowCurfew = isCurfewActiveNow();
      if (policyChanged) {
        saveGatePolicyToNvs(g_gateMode, g_curfewEnabled, g_curfewStartMin, g_curfewEndMin);
      }
      syncGatePolicyToDisplay(g_gateMode, nowCurfew, g_curfewEndMin);

    } else if (resp.type == RESP_REMOTE_CMD) {
      String cid = String(resp.cmdId);
      if (cid.length() > 0 && cid == g_lastExecutedCmdId) {
        continue; // Chống thực thi trùng 1 lệnh
      }
      if (cid.length() > 0) g_lastExecutedCmdId = cid;

      String action = String(resp.cmdAction);
      String lbl = strlen(resp.label) > 0 ? String(resp.label) : "Quan ly";

      if (action == "CLOSE") {
        if (g_gateMode == GATE_OPEN_HOLD) {
          g_gateMode = GATE_NORMAL;
          saveGatePolicyToNvs(g_gateMode, g_curfewEnabled, g_curfewStartMin, g_curfewEndMin);
          syncGatePolicyToDisplay(g_gateMode, isCurfewActiveNow(), g_curfewEndMin);
        }
        triggerCloseDoor(true);
        showToast("DONG CUA TU XA", lbl, 1800);
      } else if (action == "OPEN") {
        // Quản lý/Chủ trọ bấm mở cửa có bypassLock = true -> mở được xuyên giới nghiêm & khóa cứng
        if (!resp.bypassLock && (g_gateMode == GATE_LOCKED || isCurfewActiveNow())) {
          showToast(g_gateMode == GATE_LOCKED ? "CONG KHOA CUNG!" : "GIO GIOI NGHIEM", "Khong the mo!", 2000);
        } else {
          showToast(resp.bypassLock ? "QUAN LY MO CUA" : "MO CUA TU XA", lbl, 1800);
          triggerOpenDoor();
        }
      }

    } else if (resp.type == RESP_REMOTE_OPEN) {
      String lbl = strlen(resp.label) > 0 ? String(resp.label) : "NFC";
      if (!resp.bypassLock && g_gateMode == GATE_LOCKED) {
        showToast("CONG KHOA CUNG!", "NFC bi chan!", 2000);
      } else if (!resp.bypassLock && isCurfewActiveNow()) {
        showToast("GIO GIOI NGHIEM", "NFC bi chan!", 2000);
      } else {
        showToast("MO CUA NFC", lbl, 1800);
        triggerOpenDoor();
      }

    } else if (resp.type == RESP_WRITE_JOB) {
      String sid = String(resp.sessionId);
      if (sid != pendingSessionId) {
        pendingSessionId = sid;
        dataToWrite      = String(resp.secret);
        isWriteMode      = true;
        isRemoteWrite    = true;
        writeModeStartMs = millis();
        lastCardUid      = "";
        pinBuffer        = "";
        syncPinStateToDisplay(false, 0, pinLockUntilMs);
        syncWriteModeToDisplay(true, writeModeStartMs);
      }
    } else if (resp.type == RESP_WRITE_CANCEL) {
      if (isWriteMode && isRemoteWrite) {
        isWriteMode      = false;
        isRemoteWrite    = false;
        pendingSessionId = "";
        syncWriteModeToDisplay(false, 0);
      }
    } else if (resp.type == RESP_CARD_RESULT) {
      if (resp.reqId != g_activeReqId) continue;

      g_waitingNetAuth = false;
      g_activeReqId = 0;
      clearOpMessage();

      if (resp.statusCode == 1) {
        wrongCardCount = 0;
        cardLockUntilMs = 0;
        syncCardLockToDisplay(0);
        triggerOpenDoor();
      } else if (resp.statusCode == 0) {
        String rc = String(resp.reasonCode);
        if (rc == "WRONG_FACILITY") {
          handleBackendRejectedCard("SAI CO SO", "The khu khac", "Quet the sai co so", resp.uidMasked);
        } else if (rc == "CARD_LOCKED") {
          handleBackendRejectedCard("THE BI KHOA", "Lien he quan ly", "Quet the dang bi khoa", resp.uidMasked);
        } else if (rc == "EXPIRED_CONTRACT") {
          handleBackendRejectedCard("HET HAN THE", "Lien he quan ly", "The het hieu luc su dung", resp.uidMasked);
        } else {
          handleBackendRejectedCard("MA THE SAI", "Moi quet lai!", "Backend tu choi ma the", resp.uidMasked);
        }
      } else if (resp.statusCode == 2) {
        String rc = String(resp.reasonCode);
        if (rc == "GATE_LOCKED") {
          showToast("CONG KHOA CUNG!", "Lien he quan ly", 2200);
        } else if (rc == "CURFEW_ACTIVE") {
          showToast("GIO GIOI NGHIEM", "Mo luc " + formatMinutesHHMM(g_curfewEndMin), 2200);
        } else {
          showToast("THE KHONG HOP LE", "Moi quet lai!", 2000);
        }
      } else if (resp.statusCode == -2) {
        showToast("LOI MAY CHU", "Thu lai sau!", 2200);
      } else {
        showToast("TAM MAT KET NOI", "Vui long thu lai", 2200);
      }
    } else if (resp.type == RESP_PIN_RESULT) {
      if (resp.reqId != g_activeReqId) continue;

      String submittedPin = g_pendingPinForCache;
      g_pendingPinForCache = "";
      g_waitingNetAuth = false;
      g_activeReqId = 0;
      clearOpMessage();

      if (resp.statusCode == 1) {
        if (submittedPin.length() == MAX_PIN_LEN) {
          saveOfflinePinHash(computePinHash(submittedPin));
        }
        wrongPinCount = 0;
        pinLockUntilMs = 0;
        syncPinStateToDisplay(false, 0, 0);
        triggerOpenDoor();
      } else if (resp.statusCode == 2) {
        String rc = String(resp.reasonCode);
        if (rc == "GATE_LOCKED") {
          showToast("CONG KHOA CUNG!", "Lien he quan ly", 2200);
        } else {
          showToast("GIO GIOI NGHIEM", "Mo luc " + formatMinutesHHMM(g_curfewEndMin), 2200);
        }
      } else if (resp.statusCode == 0) {
        wrongPinCount++;
        if (wrongPinCount >= MAX_WRONG_PIN_ATTEMPTS) {
          pinLockUntilMs = millis() + PIN_LOCK_MS;
          syncPinStateToDisplay(false, 0, pinLockUntilMs);
          enqueueSecurityAlert(
            "MAT_KHAU_SAI_LIEN_TUC",
            wrongPinCount,
            (int)(PIN_LOCK_MS / 1000),
            "Nhap sai mat khau ban phim 5 lan lien tiep"
          );
          showToast("KHOA BAN PHIM 5P", "Dung The / NFC", 2600);
        } else {
          int remainTries = MAX_WRONG_PIN_ATTEMPTS - wrongPinCount;
          showToast("SAI MAT KHAU", "Con " + String(remainTries) + " lan thu", 2200);
        }
      } else {
        if (submittedPin.length() == MAX_PIN_LEN && g_hasOfflinePin) {
          handleOfflinePinCheck(submittedPin);
        } else if (resp.statusCode == -2) {
          showToast("LOI MAY CHU", "Thu lai sau!", 2200);
        } else {
          showToast("TAM MAT KET NOI", "Vui long thu lai", 2200);
        }
      }
    } else if (resp.type == RESP_WRITE_CONFIRM) {
      if (resp.reqId != g_activeReqId) continue;

      g_waitingNetAuth = false;
      g_activeReqId = 0;
      clearOpMessage();

      if (resp.statusCode == 200) {
        isWriteMode      = false;
        isRemoteWrite    = false;
        pendingSessionId = "";
        syncWriteModeToDisplay(false, 0);
        showToast("GHI THE MOI", "THANH CONG!", 2200);
      } else if (resp.statusCode == 409) {
        showToast("THE DA DUNG", "Dung the khac!", 2200);
      } else {
        isWriteMode      = false;
        isRemoteWrite    = false;
        pendingSessionId = "";
        syncWriteModeToDisplay(false, 0);
        showToast("LOI DONG BO", "Thu lai sau!", 2200);
      }
    }
  }
}

// ===== XỬ LÝ BÀN PHÍM HX-543 (PHÍM D ĐÓNG CỬA TỨC THÌ) =====
void handleKeypadInput() {
  unsigned long now = millis();

  if (pinBuffer.length() > 0 && (now - lastKeyPressMs >= PIN_IDLE_MS)) {
    pinBuffer = "";
    syncPinStateToDisplay(false, 0, pinLockUntilMs);
  }

  if (pinLockUntilMs > 0 && (long)(pinLockUntilMs - now) <= 0) {
    pinLockUntilMs = 0;
    wrongPinCount = 0;
    syncPinStateToDisplay(pinBuffer.length() > 0, pinBuffer.length(), 0);
  }

  char k = keypad.getKey();
  if (!k) return;

  // Phím D: ưu tiên cao nhất - đóng cửa ngay lập tức nếu cửa đang mở (hoạt động cả khi khóa bàn phím/giới nghiêm)
  if (k == 'D') {
    if (triggerCloseDoor(false)) {
      if (pinBuffer.length() > 0) {
        pinBuffer = "";
        syncPinStateToDisplay(false, 0, pinLockUntilMs);
      }
      clearToast();
      return;
    }
    if (g_doorState == DOOR_OPEN_HOLD) {
      showToast("MO GIU SU CO!", "Tat tren Web", 1500);
      return;
    }
    if (pinBuffer.length() > 0) {
      pinBuffer = "";
      syncPinStateToDisplay(false, 0, pinLockUntilMs);
      showToast("DA HUY NHAP", "Quay ve cho", 1000);
      return;
    }
    showToast("CUA DANG DONG", "Da dong san", 1000);
    return;
  }

  if (g_waitingNetAuth) return;

  if (isWriteMode) {
    showToast("DANG GHI THE", "Vui long cho...", 1200);
    return;
  }

  // Chặn nhập mật khẩu nếu Quản lý đang Khóa cứng cổng
  if (g_gateMode == GATE_LOCKED) {
    showToast("CONG KHOA CUNG!", "Lien he quan ly", 1800);
    recordBlockedAttemptIfAllowed("MatKhauPIN", "Co bam ban phim khi cong dang khoa cung");
    return;
  }

  // Chặn nhập mật khẩu nếu đang trong khung giờ giới nghiêm
  if (isCurfewActiveNow()) {
    showToast("GIO GIOI NGHIEM", "Mo luc " + formatMinutesHHMM(g_curfewEndMin), 1800);
    recordBlockedAttemptIfAllowed("MatKhauPIN", "Co bam ban phim trong gio gioi nghiem");
    return;
  }

  if (pinLockUntilMs > 0 && (long)(pinLockUntilMs - now) > 0) {
    String remainStr = formatCountdownMMSS(pinLockUntilMs - now);
    showToast("KHOA BAN PHIM!", remainStr + (g_netWifiConnected ? " Dung The" : " Cho het gio"), 1500);
    return;
  }

  lastKeyPressMs = now;

  if (k >= '0' && k <= '9') {
    if ((int)pinBuffer.length() < MAX_PIN_LEN) {
      pinBuffer += k;
      syncPinStateToDisplay(true, pinBuffer.length(), pinLockUntilMs);
    }
  } else if (k == '*') {
    if (pinBuffer.length() > 0) {
      pinBuffer.remove(pinBuffer.length() - 1);
      syncPinStateToDisplay(pinBuffer.length() > 0, pinBuffer.length(), pinLockUntilMs);
    }
  } else if (k == '#') {
    if ((int)pinBuffer.length() < MAX_PIN_LEN) {
      showToast("CHUA DU 6 SO", "Nhap du 6 + #", 1500);
      return;
    }

    String submittedPin = pinBuffer;
    pinBuffer = "";
    syncPinStateToDisplay(false, 0, pinLockUntilMs);

    if (!g_netWifiConnected) {
      handleOfflinePinCheck(submittedPin);
      return;
    }

    NetRequest req;
    memset(&req, 0, sizeof(req));
    req.type = NET_VERIFY_PIN;
    req.reqId = allocReqId();
    copySafeStr(req.pin, sizeof(req.pin), submittedPin.c_str());

    if (xQueueSend(netReqQueue, &req, 0) == pdTRUE) {
      g_activeReqId = req.reqId;
      g_activeReqType = NET_VERIFY_PIN;
      g_pendingPinForCache = submittedPin;
      g_waitingNetAuth = true;
      g_waitingNetStartMs = millis();
      setOpMessage("KIEM TRA PIN", "Vui long cho...");
    } else {
      handleOfflinePinCheck(submittedPin);
    }
  }
}

// ===== GIÁM SÁT TỰ ĐỘNG ĐÓNG CỬA KHI ĐẾN GIỜ GIỚI NGHIÊM =====
void monitorCurfewTransition() {
  unsigned long now = millis();
  if (now - g_lastCurfewCheckMs < 1000) return;
  g_lastCurfewCheckMs = now;

  bool nowCurfew = isCurfewActiveNow();
  if (nowCurfew != g_prevCurfewActive) {
    g_prevCurfewActive = nowCurfew;
    syncGatePolicyToDisplay(g_gateMode, nowCurfew, g_curfewEndMin);

    if (nowCurfew) {
      // Vừa bước sang giờ giới nghiêm -> tự động đóng cửa ngay lập tức (trừ khi đang mở giữ sự cố)
      if (g_gateMode != GATE_OPEN_HOLD) {
        triggerCloseDoor(false);
      }
      if (pinBuffer.length() > 0) {
        pinBuffer = "";
        syncPinStateToDisplay(false, 0, pinLockUntilMs);
      }
      showToast("GIO GIOI NGHIEM", "Cua tu dong dong", 2400);
    } else {
      showToast("HET GIOI NGHIEM", "Cua hoat dong lai", 2000);
    }
  } else {
    g_sharedCurfewActive = nowCurfew;
  }
}

#if ENABLE_DEBUG_SERIAL
void handleSerialCommand() {
  if (!Serial.available()) return;

  String cmd = Serial.readStringUntil('\n');
  cmd.trim();

  if (cmd == "test") {
    triggerOpenDoor();
  } else if (cmd == "close") {
    triggerCloseDoor(true);
  } else if (cmd == "lock") {
    g_gateMode = GATE_LOCKED;
    triggerCloseDoor(true);
    saveGatePolicyToNvs(g_gateMode, g_curfewEnabled, g_curfewStartMin, g_curfewEndMin);
    syncGatePolicyToDisplay(g_gateMode, isCurfewActiveNow(), g_curfewEndMin);
    showToast("CONG KHOA CUNG!", "Test Serial", 1800);
  } else if (cmd == "unlockgate") {
    g_gateMode = GATE_NORMAL;
    triggerHoldOpenDoor(false);
    saveGatePolicyToNvs(g_gateMode, g_curfewEnabled, g_curfewStartMin, g_curfewEndMin);
    syncGatePolicyToDisplay(g_gateMode, isCurfewActiveNow(), g_curfewEndMin);
    showToast("DA MO KHOA CONG", "Test Serial", 1800);
  } else if (cmd == "status") {
    int hh = 0, mm = 0;
    bool okTime = getVietnamHourMin(hh, mm);
    Serial.printf("[STATUS] WiFi=%d | Time=%s (%02d:%02d) | Mode=%u | Curfew=%d (%02d:%02d-%02d:%02d, active=%d) | OffLogs=%d\n",
                  g_netWifiConnected, okTime ? "SYNC" : "NO", hh, mm,
                  g_gateMode, g_curfewEnabled,
                  g_curfewStartMin / 60, g_curfewStartMin % 60,
                  g_curfewEndMin / 60, g_curfewEndMin % 60,
                  isCurfewActiveNow(), g_offlineLogCount);
  } else if (cmd == "unlock") {
    wrongCardCount = 0;
    cardLockUntilMs = 0;
    wrongPinCount = 0;
    pinLockUntilMs = 0;
    syncCardLockToDisplay(0);
    syncPinStateToDisplay(false, 0, 0);
    showToast("DA MO KHOA", "The & Ban phim", 1500);
  } else if (cmd == "clearpin") {
    if (secPrefs.begin("gate_sec", false)) {
      secPrefs.remove("pin_hash");
      secPrefs.end();
    }
    g_cachedPinHash = "";
    g_hasOfflinePin = false;
    showToast("DA XOA PIN NVS", "Can dong bo lai", 1500);
  } else if (cmd.startsWith("g:")) {
    int angle = cmd.substring(2).toInt();
    requestManualAngle(angle);
    showToast("CHINH SERVO", "Goc: " + String(angle) + " do", 1500);
  } else if (cmd.startsWith("w:")) {
    dataToWrite = cmd.substring(2);
    dataToWrite.trim();
    if (dataToWrite.length() == 0 || dataToWrite.length() > 16) return;
    isWriteMode           = true;
    isRemoteWrite         = false;
    g_localWriteBlockPoll = true;
    pendingSessionId      = "";
    writeModeStartMs      = millis();
    lastCardUid           = "";
    pinBuffer             = "";
    syncPinStateToDisplay(false, 0, pinLockUntilMs);
    syncWriteModeToDisplay(true, writeModeStartMs);
  } else if (cmd == "c") {
    isWriteMode           = false;
    isRemoteWrite         = false;
    g_localWriteBlockPoll = false;
    pendingSessionId      = "";
    syncWriteModeToDisplay(false, 0);
    showToast("DA HUY GHI", "Quay ve cho", 1200);
  }
}
#endif

void setup() {
  Serial.begin(115200);

  // Nạp mật khẩu Offline + trạng thái khóa cứng + cấu hình giờ giới nghiêm từ Flash NVS
  loadSecurityPrefsFromNvs();

  displayMutex = xSemaphoreCreateMutex();
  netReqQueue  = xQueueCreate(8, sizeof(NetRequest));
  netRespQueue = xQueueCreate(10, sizeof(NetResponse));

  // 1. Khởi tạo LCD 1602 I2C trên chân (SDA=23, SCL=22) tốc độ 50kHz chống nhiễu
  initI2cBus();
  lcd.init();
  initI2cBus();
  lcd.backlight();
  resyncLcd4Bit(true);

  syncGatePolicyToDisplay(g_gateMode, false, g_curfewEndMin);
  setOpMessage("HE THONG CONG", "Khoi dong...");
  xTaskCreatePinnedToCore(uiTask, "UiTask", 4096, NULL, 1, NULL, 1);

  // 2. Khởi tạo RC522 theo cụm chân (SCK=19, MISO=5, MOSI=18, SS=21, RST=17)
  SPI.begin(SPI_SCK, SPI_MISO, SPI_MOSI, SS_PIN);
  rfid.PCD_Init();
  delay(40);
  rfid.PCD_AntennaOn();
  rfid.PCD_SetAntennaGain(rfid.RxGain_38dB);
  for (byte i = 0; i < 6; i++) key.keyByte[i] = 0xFF;

  // 3. Cấu hình bàn phím HX-543
  keypad.setDebounceTime(35);
  keypad.setHoldTime(400);

  // 4. Khởi tạo Servo & luồng cửa độc lập (Core 1)
  doorServo.setPeriodHertz(50);
  doorServo.attach(SERVO_PIN, 600, 2400);
  doorServo.write(ANGLE_CLOSE);
  xTaskCreatePinnedToCore(doorTask, "DoorTask", 3072, NULL, 2, NULL, 1);

  // 5. Khởi chạy luồng mạng chuyên biệt (Core 0, 12KB stack cho TLS Keep-Alive ổn định)
  xTaskCreatePinnedToCore(netTask, "NetTask", 12288, NULL, 1, NULL, 0);

  clearOpMessage();
#if ENABLE_DEBUG_SERIAL
  Serial.printf("[BOOT] Debug ENABLED | OfflinePIN=%s | GateMode=%u | Curfew=%d\n",
                g_hasOfflinePin ? "READY" : "EMPTY", g_gateMode, g_curfewEnabled);
#else
  Serial.println("[BOOT] System Ready");
#endif
}

void loop() {
  unsigned long now = millis();

  // 1. Nhận phản hồi mạng tức thời từ Core 0
  handleNetResponses();

  // 2. Giám sát chuyển trạng thái khung giờ giới nghiêm (tự đóng cửa đúng giờ)
  monitorCurfewTransition();

  // 3. Đẩy bù các bản ghi lịch sử Offline khi có mạng trở lại
  flushOfflineAccessLogs();

  // 4. Chống kẹt trạng thái chờ xác thực quá lâu (tự fallback Offline nếu là xác thực PIN)
  if (g_waitingNetAuth && (now - g_waitingNetStartMs >= AUTH_WATCHDOG_MS)) {
    NetReqType timedOutType = g_activeReqType;
    String fallbackPin = g_pendingPinForCache;
    g_waitingNetAuth = false;
    g_activeReqId = 0;
    g_pendingPinForCache = "";
    clearOpMessage();

    if (timedOutType == NET_VERIFY_PIN && fallbackPin.length() == MAX_PIN_LEN && g_hasOfflinePin) {
      handleOfflinePinCheck(fallbackPin);
    } else {
      showToast("TAM MAT KET NOI", "Vui long thu lai", 2000);
    }
  }

  // 5. Quét bàn phím & Serial debug (nếu bật)
#if ENABLE_DEBUG_SERIAL
  handleSerialCommand();
#endif
  handleKeypadInput();

  // 6. Tự mở lại đầu đọc thẻ sau khi hết 5 phút khóa
  if (cardLockUntilMs > 0 && (long)(cardLockUntilMs - now) <= 0) {
    cardLockUntilMs = 0;
    wrongCardCount = 0;
    syncCardLockToDisplay(0);
  }

  // 7. Kiểm tra hết hạn chế độ ghi thẻ
  if (isWriteMode && (now - writeModeStartMs > WRITE_TIMEOUT_MS)) {
    isWriteMode           = false;
    isRemoteWrite         = false;
    g_localWriteBlockPoll = false;
    pendingSessionId      = "";
    syncWriteModeToDisplay(false, 0);
    showToast("HET GIO GHI", "Quay ve cho", 1800);
  }

  // 8. Quét thẻ RC522 liên tục mỗi 5ms
  if (g_waitingNetAuth || !rfid.PICC_IsNewCardPresent() || !rfid.PICC_ReadCardSerial()) {
    vTaskDelay(pdMS_TO_TICKS(5));
    return;
  }

  String uid = getCardUID();
  if (uid == lastCardUid && (now - lastCardTimeMs < lastCardCooldownMs)) {
    rfid.PICC_HaltA();
    rfid.PCD_StopCrypto1();
    vTaskDelay(pdMS_TO_TICKS(5));
    return;
  }

  // Nhánh A: Chế độ ghi phôi thẻ mới (Quản lý vẫn ghi được thẻ kể cả trong giờ giới nghiêm)
  if (isWriteMode) {
    lastCardUid = uid;
    lastCardTimeMs = now;
    lastCardCooldownMs = 1200;

    if (pinBuffer.length() > 0) {
      pinBuffer = "";
      syncPinStateToDisplay(false, 0, pinLockUntilMs);
    }

    setOpMessage("DANG GHI THE", "Giu nguyen!");
    bool wroteOk = writeSecretToCard(dataToWrite);
    rfid.PICC_HaltA();
    rfid.PCD_StopCrypto1();

    if (wroteOk) {
      if (isRemoteWrite && pendingSessionId.length() > 0) {
        NetRequest req;
        memset(&req, 0, sizeof(req));
        req.type = NET_CONFIRM_WRITE;
        req.reqId = allocReqId();
        copySafeStr(req.sessionId, sizeof(req.sessionId), pendingSessionId.c_str());
        copySafeStr(req.uid, sizeof(req.uid), uid.c_str());
        copySafeStr(req.secret, sizeof(req.secret), dataToWrite.c_str());

        if (xQueueSend(netReqQueue, &req, 0) == pdTRUE) {
          g_activeReqId = req.reqId;
          g_activeReqType = NET_CONFIRM_WRITE;
          g_pendingPinForCache = "";
          g_waitingNetAuth = true;
          g_waitingNetStartMs = millis();
          setOpMessage("DANG DONG BO", "Vui long cho...");
        } else {
          clearOpMessage();
          showToast("HE THONG BAN", "Dat lai the!", 1800);
        }
      } else {
        clearOpMessage();
        isWriteMode = false;
        g_localWriteBlockPoll = false;
        syncWriteModeToDisplay(false, 0);
        showToast("GHI THE MOI", "THANH CONG!", 2200);
      }
    } else {
      clearOpMessage();
      showToast("GHI THAT BAI", "Dat sat the!", 1800);
    }

    vTaskDelay(pdMS_TO_TICKS(5));
    return;
  }

  // Nhánh B: Chế độ quẹt thẻ mở cửa
  // B1. Chặn tức thì nếu đang Khóa cứng cổng
  if (g_gateMode == GATE_LOCKED) {
    lastCardUid = uid;
    lastCardTimeMs = now;
    lastCardCooldownMs = 1800;
    char uidMasked[16];
    maskUidSafe(uid.c_str(), uidMasked, sizeof(uidMasked));
    String detail = "Co quet the khi cong khoa cung (UID " + String(uidMasked) + ")";
    recordBlockedAttemptIfAllowed("TheTu", detail.c_str());
    showToast("CONG KHOA CUNG!", "Lien he quan ly", 2000);
    rfid.PICC_HaltA();
    rfid.PCD_StopCrypto1();
    vTaskDelay(pdMS_TO_TICKS(5));
    return;
  }

  // B2. Chặn tức thì nếu đang trong khung giờ giới nghiêm
  if (isCurfewActiveNow()) {
    lastCardUid = uid;
    lastCardTimeMs = now;
    lastCardCooldownMs = 1800;
    char uidMasked[16];
    maskUidSafe(uid.c_str(), uidMasked, sizeof(uidMasked));
    String detail = "Co quet the trong gio gioi nghiem (UID " + String(uidMasked) + ")";
    recordBlockedAttemptIfAllowed("TheTu", detail.c_str());
    showToast("GIO GIOI NGHIEM", "Mo luc " + formatMinutesHHMM(g_curfewEndMin), 2000);
    rfid.PICC_HaltA();
    rfid.PCD_StopCrypto1();
    vTaskDelay(pdMS_TO_TICKS(5));
    return;
  }

  // B3. Chặn nếu đầu đọc đang bị khóa 5 phút do sai thẻ 3 lần
  if (cardLockUntilMs > 0 && (long)(cardLockUntilMs - millis()) > 0) {
    lastCardUid = uid;
    lastCardTimeMs = now;
    lastCardCooldownMs = 1500;
    String remainStr = formatCountdownMMSS(cardLockUntilMs - millis());
    showToast("KHOA QUET THE!", remainStr + " Dung PIN", 1600);
    rfid.PICC_HaltA();
    rfid.PCD_StopCrypto1();
    vTaskDelay(pdMS_TO_TICKS(5));
    return;
  }

  if (pinBuffer.length() > 0) {
    pinBuffer = "";
    syncPinStateToDisplay(false, 0, pinLockUntilMs);
  }

  unsigned long tReadStart = millis();
  String cardSecret = "";
  CardReadStatus readSt = readSecretFromCardWithRetry(cardSecret, 3);
  rfid.PICC_HaltA();
  rfid.PCD_StopCrypto1();
#if ENABLE_DEBUG_SERIAL
  Serial.printf("[PERF] RFID read=%d (%lu ms)\n", (int)readSt, millis() - tReadStart);
#else
  (void)tReadStart;
#endif

  if (readSt == CARD_READ_FAIL) {
    lastCardUid = uid;
    lastCardTimeMs = millis();
    lastCardCooldownMs = 600;
    showToast("THE KHONG HOP LE", "Giu yen & thu lai", 1800);
  } else if (readSt == CARD_READ_EMPTY) {
    lastCardUid = uid;
    lastCardTimeMs = millis();
    lastCardCooldownMs = 1500;
    showToast("THE KHONG HOP LE", "Thieu thong tin", 2000);
  } else {
    lastCardUid = uid;
    lastCardTimeMs = millis();
    lastCardCooldownMs = 1800;

    if (!g_netWifiConnected) {
      showToast("MAT MANG!", g_hasOfflinePin ? "Hay dung PIN!" : "Thu lai sau!", 2000);
    } else {
      NetRequest req;
      memset(&req, 0, sizeof(req));
      req.type = NET_VERIFY_CARD;
      req.reqId = allocReqId();
      copySafeStr(req.uid, sizeof(req.uid), uid.c_str());
      copySafeStr(req.secret, sizeof(req.secret), cardSecret.c_str());

      if (xQueueSend(netReqQueue, &req, 0) == pdTRUE) {
        g_activeReqId = req.reqId;
        g_activeReqType = NET_VERIFY_CARD;
        g_pendingPinForCache = "";
        g_waitingNetAuth = true;
        g_waitingNetStartMs = millis();
        setOpMessage("DANG XAC NHAN", "Vui long cho...");
      } else {
        showToast("HE THONG BAN", "Thu lai sau!", 1500);
      }
    }
  }

  vTaskDelay(pdMS_TO_TICKS(5));
}