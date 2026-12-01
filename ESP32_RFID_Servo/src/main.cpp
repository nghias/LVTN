// src/main.cpp - Mạch Cơ sở 2 (ESP32 38 chân + OLED 0.96" SSD1306 + 20FPS Animated UI + WiFiMulti)
#include <Arduino.h>
#include <SPI.h>
#include <Wire.h>
#include <MFRC522.h>
#include <ESP32Servo.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>
#include <Keypad.h>
#include <WiFi.h>
#include <WiFiMulti.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>

// ===== CẤU HÌNH CHÂN KẾT NỐI (ESP32 38 CHÂN) =====
#define SS_PIN    5     // G5  -> SDA (SS) của RC522
#define RST_PIN   27    // G27 -> RST của RC522
#define SERVO_PIN 13    // G13 -> Tín hiệu Servo MG90S 180°
#define I2C_SDA   21    // G21 -> SDA của OLED 0.96" I2C
#define I2C_SCL   22    // G22 -> SCL của OLED 0.96" I2C

// ===== CẤU HÌNH MÀN HÌNH OLED 0.96" (SSD1306 128x64) =====
#define SCREEN_WIDTH  128
#define SCREEN_HEIGHT 64
#define OLED_RESET    -1
#define OLED_ADDR     0x3C  // Đổi thành 0x3D nếu màn hình không sáng
#define UI_FRAME_MS   50    // 20 FPS (50ms/khung hình)

// ===== CẤU HÌNH BÀN PHÍM MA TRẬN 4x4 (HX-543) =====
const byte KEYPAD_ROWS = 4;
const byte KEYPAD_COLS = 4;

char keys[KEYPAD_ROWS][KEYPAD_COLS] = {
  {'D', 'C', 'B', 'A'},
  {'#', '9', '6', '3'},
  {'0', '8', '5', '2'},
  {'*', '7', '4', '1'}
};

// Hàng R1..R4: G32, G33, G25, G26
byte rowPins[KEYPAD_ROWS] = {32, 33, 25, 26};
// Cột C1..C4: G14, G16, G17, G4
byte colPins[KEYPAD_COLS] = {14, 16, 17, 4};

Keypad keypad = Keypad(makeKeymap(keys), rowPins, colPins, KEYPAD_ROWS, KEYPAD_COLS);

// ===== CẤU HÌNH BẢO MẬT KHÓA ĐỘC LẬP (THẺ & MẬT KHẨU) =====
const int MAX_PIN_LEN               = 6;
const int MAX_WRONG_CARD_ATTEMPTS   = 3;                    // Sai 3 lần liên tiếp -> khóa quét thẻ
const unsigned long CARD_LOCK_MS    = 5UL * 60UL * 1000UL;  // Khóa quét thẻ 5 phút (300.000 ms)

const int MAX_WRONG_PIN_ATTEMPTS    = 5;                    // Sai 5 lần liên tiếp -> khóa bàn phím
const unsigned long PIN_LOCK_MS     = 5UL * 60UL * 1000UL;  // Khóa bàn phím 5 phút (300.000 ms)
const unsigned long PIN_IDLE_MS     = 15000;                // Tự xóa ô PIN nếu ngừng bấm 15 giây

// ===== CẤU HÌNH GÓC & TỐC ĐỘ MỞ CỬA =====
#define ANGLE_CLOSE    60     // Góc đóng mặc định
#define ANGLE_OPEN     160    // Góc mở cửa
#define STEP_DELAY_MS  10     // Xoay mượt 10ms/độ
#define OPEN_TIME      30000  // Giữ cửa mở 30 giây

// ===== CẤU HÌNH DANH SÁCH WI-FI & BACKEND RENDER (CƠ SỞ 2) =====
struct WifiCredential {
  const char* ssid;
  const char* pass;
};

const WifiCredential WIFI_LIST[] = {
  {"Thanh_Nhan_2.4G", "13052004"},
  {"STU_2",           "stu.edu.vn"},
  {"STU_1",           "stu.edu.vn"},
  {"STU_5G",          "stu.edu.vn"}
};
const int WIFI_COUNT = sizeof(WIFI_LIST) / sizeof(WIFI_LIST[0]);

const String SERVER_URL = "https://lvtn-mvac.onrender.com/api/the-ra-vao/iot";
const String DEVICE_KEY = "9xK4mP_2vQ8nL-5wR7zT1cB_6jF3hY-0dS9gA4uE2xM8pV6n";
const int    MA_KHU     = 2;  // Cơ sở 2

const byte TARGET_BLOCK = 4;

MFRC522 rfid(SS_PIN, RST_PIN);
MFRC522::MIFARE_Key key;
Servo doorServo;
Adafruit_SSD1306 display(SCREEN_WIDTH, SCREEN_HEIGHT, &Wire, OLED_RESET);
WiFiMulti wifiMulti;
bool g_oledReady = false;

// ===== BỘ ICON ĐỘNG TRÊN OLED =====
enum IconType {
  ICON_NONE,
  ICON_RFID,
  ICON_WRITE_CARD,
  ICON_UNLOCK,
  ICON_LOCK,
  ICON_OK,
  ICON_ERROR,
  ICON_WARN,
  ICON_NFC,
  ICON_WIFI_OFF,
  ICON_LOADING
};

// ===== BIẾN ĐỒNG BỘ ĐA LUỒNG (FreeRTOS) =====
enum DoorState {
  DOOR_IDLE,
  DOOR_OPENING,
  DOOR_OPEN,
  DOOR_CLOSING
};

portMUX_TYPE doorMux = portMUX_INITIALIZER_UNLOCKED;
SemaphoreHandle_t displayMutex = NULL;

volatile DoorState g_doorState = DOOR_IDLE;
volatile unsigned long g_doorOpenDeadlineMs = 0;
volatile bool g_doorTrigger = false;
volatile bool g_manualMoveReq = false;
volatile int g_manualTargetAngle = ANGLE_CLOSE;

// Trạng thái hiển thị OLED (được bảo vệ bởi displayMutex)
bool g_opActive = false;
String g_opLine1 = "";
String g_opLine2 = "";
IconType g_opIcon = ICON_LOADING;

unsigned long g_toastUntil = 0;
unsigned long g_toastStartMs = 0;
String g_toastLine1 = "";
String g_toastLine2 = "";
IconType g_toastIcon = ICON_OK;

bool g_oledWriteMode = false;
unsigned long g_oledWriteStartMs = 0;

bool g_oledPinActive = false;
int g_oledPinLen = 0;
unsigned long g_oledPinLockUntil = 0;
unsigned long g_oledCardLockUntil = 0;

// Biến điều khiển bàn phím ở luồng chính
String pinBuffer = "";
unsigned long lastKeyPressMs = 0;
int wrongPinCount = 0;
unsigned long pinLockUntilMs = 0;

// Biến chống quẹt thẻ lạ liên tục ở luồng chính
int wrongCardCount = 0;
unsigned long cardLockUntilMs = 0;

// Biến điều khiển luồng chính (RFID + HTTP)
bool isWriteMode = false;
bool isRemoteWrite = false;
String pendingSessionId = "";
String dataToWrite = "";
unsigned long writeModeStartMs = 0;

unsigned long lastPollMs = 0;
unsigned long lastWifiAttemptMs = 0;
bool wasWifiConnected = false;

// Chống quẹt lặp liên tục khi giữ thẻ trên đầu đọc
String lastCardUid = "";
unsigned long lastCardTimeMs = 0;

const unsigned long POLL_INTERVAL_MS = 2000;  // 2 giây hỏi lệnh từ Web 1 lần
const unsigned long WRITE_TIMEOUT_MS = 60000; // Hạn chờ đặt phôi thẻ: 60 giây
const unsigned long WIFI_RETRY_MS    = 10000; // Thử kết nối lại Wi-Fi mỗi 10 giây

// ===== TIỆN ÍCH ĐỊNH DẠNG =====
String formatCountdownMMSS(unsigned long remainMs) {
  unsigned long totalSec = (remainMs + 999) / 1000;
  unsigned long mins = totalSec / 60;
  unsigned long secs = totalSec % 60;
  char buf[8];
  snprintf(buf, sizeof(buf), "%02lu:%02lu", mins, secs);
  return String(buf);
}

String maskUidForAlert(const String &uid) {
  if (uid.length() <= 4) return "****";
  return "****" + uid.substring(uid.length() - 4);
}

// =========================================================================
// ===== THƯ VIỆN ICON ĐỘNG 20 FPS CHO OLED 128x64 (SSD1306) ===============
// =========================================================================

void drawIconHomeSmall(int x, int y) {
  display.fillTriangle(x + 4, y, x, y + 4, x + 8, y + 4, SSD1306_WHITE);
  display.fillRect(x + 1, y + 5, 7, 5, SSD1306_WHITE);
  display.fillRect(x + 3, y + 7, 3, 3, SSD1306_BLACK);
}

void drawIconWifiSmall(int x, int y, bool connected, uint32_t frame) {
  uint8_t wave = connected ? 3 : ((frame / 4) % 4);

  if (wave >= 3) {
    display.drawFastHLine(x + 2, y, 8, SSD1306_WHITE);
    display.drawPixel(x + 1, y + 1, SSD1306_WHITE);
    display.drawPixel(x + 10, y + 1, SSD1306_WHITE);
  }
  if (wave >= 2) {
    display.drawFastHLine(x + 3, y + 3, 6, SSD1306_WHITE);
    display.drawPixel(x + 2, y + 4, SSD1306_WHITE);
    display.drawPixel(x + 9, y + 4, SSD1306_WHITE);
  }
  if (wave >= 1) {
    display.drawFastHLine(x + 4, y + 6, 4, SSD1306_WHITE);
  }
  display.fillRect(x + 5, y + 8, 2, 2, SSD1306_WHITE);

  if (!connected && ((frame / 8) % 2 == 0)) {
    display.drawLine(x, y, x + 11, y + 9, SSD1306_WHITE);
  }
}

void drawIconRfidAnim(int x, int y, uint32_t frame) {
  static const int8_t bobLut[8] = {0, 0, 1, 1, 1, 0, 0, -1};
  int by = y + bobLut[(frame / 3) % 8];
  uint8_t wave = (frame / 3) % 4;

  if (wave >= 1) {
    display.drawFastHLine(x + 8, by + 4, 6, SSD1306_WHITE);
  }
  if (wave >= 2) {
    display.drawFastHLine(x + 6, by + 2, 10, SSD1306_WHITE);
    display.drawPixel(x + 5, by + 3, SSD1306_WHITE);
    display.drawPixel(x + 16, by + 3, SSD1306_WHITE);
  }
  if (wave >= 3) {
    display.drawFastHLine(x + 4, by, 14, SSD1306_WHITE);
    display.drawPixel(x + 3, by + 1, SSD1306_WHITE);
    display.drawPixel(x + 18, by + 1, SSD1306_WHITE);
  }

  display.drawRoundRect(x, by + 7, 22, 14, 3, SSD1306_WHITE);
  display.fillRect(x + 1, by + 10, 20, 3, SSD1306_WHITE);
  display.drawRect(x + 3, by + 15, 5, 4, SSD1306_WHITE);

  display.fillRect(x + 13, by + 16, 2, 2, SSD1306_WHITE);
  if (wave >= 1) display.drawFastVLine(x + 16, by + 15, 4, SSD1306_WHITE);
  if (wave >= 2) display.drawFastVLine(x + 18, by + 14, 6, SSD1306_WHITE);
}

void drawIconWriteCardAnim(int x, int y, uint32_t frame) {
  display.drawRoundRect(x, y + 3, 20, 15, 3, SSD1306_WHITE);
  display.fillRect(x + 1, y + 6, 18, 3, SSD1306_WHITE);
  display.drawFastHLine(x + 3, y + 12, 7, SSD1306_WHITE);
  display.drawFastHLine(x + 3, y + 14, 5, SSD1306_WHITE);

  int r = ((frame / 4) % 2 == 0) ? 5 : 6;
  display.fillCircle(x + 17, y + 17, r + 1, SSD1306_BLACK);
  display.fillCircle(x + 17, y + 17, r, SSD1306_WHITE);
  display.drawFastHLine(x + 14, y + 17, 7, SSD1306_BLACK);
  display.drawFastVLine(x + 17, y + 14, 7, SSD1306_BLACK);
}

void drawIconUnlockAnim(int x, int y, uint32_t frame) {
  int lift = ((frame / 5) % 2 == 0) ? 0 : -2;
  display.fillRect(x + 6, y + 4 + lift, 2, 6 - lift, SSD1306_WHITE);
  display.drawFastHLine(x + 8, y + 2 + lift, 6, SSD1306_WHITE);
  display.drawFastHLine(x + 7, y + 3 + lift, 8, SSD1306_WHITE);
  display.fillRect(x + 14, y + 4 + lift, 2, 2, SSD1306_WHITE);

  display.fillRoundRect(x + 3, y + 10, 18, 13, 3, SSD1306_WHITE);
  display.fillCircle(x + 12, y + 15, 2, SSD1306_BLACK);
  display.fillRect(x + 11, y + 16, 3, 4, SSD1306_BLACK);
}

void drawIconLockAnim(int x, int y, uint32_t frame) {
  int drop = ((frame / 6) % 2 == 0) ? 0 : 1;
  display.drawFastHLine(x + 8, y + 2 + drop, 8, SSD1306_WHITE);
  display.drawFastHLine(x + 7, y + 3 + drop, 10, SSD1306_WHITE);
  display.fillRect(x + 6, y + 4 + drop, 2, 6, SSD1306_WHITE);
  display.fillRect(x + 16, y + 4 + drop, 2, 6, SSD1306_WHITE);

  display.fillRoundRect(x + 3, y + 10, 18, 13, 3, SSD1306_WHITE);
  display.fillCircle(x + 12, y + 15, 2, SSD1306_BLACK);
  display.fillRect(x + 11, y + 16, 3, 4, SSD1306_BLACK);
}

void drawIconOkAnim(int x, int y, uint32_t frame) {
  int r = 10 + ((frame / 4) % 2);
  display.drawCircle(x + 12, y + 12, r, SSD1306_WHITE);
  display.drawLine(x + 7, y + 12, x + 10, y + 16, SSD1306_WHITE);
  display.drawLine(x + 7, y + 13, x + 10, y + 17, SSD1306_WHITE);
  display.drawLine(x + 10, y + 16, x + 17, y + 8, SSD1306_WHITE);
  display.drawLine(x + 10, y + 17, x + 17, y + 9, SSD1306_WHITE);
}

void drawIconErrorAnim(int x, int y, uint32_t frame) {
  static const int8_t shakeLut[6] = {-2, 2, -2, 1, 0, 0};
  int sx = x + shakeLut[frame % 6];
  display.drawCircle(sx + 12, y + 12, 10, SSD1306_WHITE);
  display.drawLine(sx + 8, y + 8, sx + 16, y + 16, SSD1306_WHITE);
  display.drawLine(sx + 9, y + 8, sx + 16, y + 15, SSD1306_WHITE);
  display.drawLine(sx + 16, y + 8, sx + 8, y + 16, SSD1306_WHITE);
  display.drawLine(sx + 15, y + 8, sx + 8, y + 15, SSD1306_WHITE);
}

void drawIconWarnAnim(int x, int y, uint32_t frame) {
  display.drawTriangle(x + 12, y + 2, x + 1, y + 21, x + 23, y + 21, SSD1306_WHITE);
  display.drawTriangle(x + 12, y + 4, x + 3, y + 20, x + 21, y + 20, SSD1306_WHITE);
  if ((frame / 4) % 2 == 0) {
    display.fillRect(x + 11, y + 9, 3, 6, SSD1306_WHITE);
    display.fillRect(x + 11, y + 17, 3, 2, SSD1306_WHITE);
  }
}

void drawIconNfcAnim(int x, int y, uint32_t frame) {
  display.drawRoundRect(x + 1, y + 1, 13, 22, 2, SSD1306_WHITE);
  display.drawRect(x + 3, y + 4, 9, 14, SSD1306_WHITE);
  display.fillRect(x + 6, y + 20, 3, 1, SSD1306_WHITE);

  uint8_t wave = (frame / 2) % 4;
  if (wave >= 1) {
    display.drawFastVLine(x + 17, y + 9, 6, SSD1306_WHITE);
    display.drawPixel(x + 16, y + 8, SSD1306_WHITE);
    display.drawPixel(x + 16, y + 15, SSD1306_WHITE);
  }
  if (wave >= 2) {
    display.drawFastVLine(x + 20, y + 7, 10, SSD1306_WHITE);
    display.drawPixel(x + 19, y + 6, SSD1306_WHITE);
    display.drawPixel(x + 19, y + 17, SSD1306_WHITE);
  }
  if (wave >= 3) {
    display.drawFastVLine(x + 23, y + 5, 14, SSD1306_WHITE);
    display.drawPixel(x + 22, y + 4, SSD1306_WHITE);
    display.drawPixel(x + 22, y + 19, SSD1306_WHITE);
  }
}

void drawIconWifiOffAnim(int x, int y, uint32_t frame) {
  display.drawFastHLine(x + 4, y + 5, 17, SSD1306_WHITE);
  display.drawPixel(x + 3, y + 6, SSD1306_WHITE);
  display.drawPixel(x + 21, y + 6, SSD1306_WHITE);
  display.drawFastHLine(x + 6, y + 10, 13, SSD1306_WHITE);
  display.drawFastHLine(x + 9, y + 14, 7, SSD1306_WHITE);
  display.fillCircle(x + 12, y + 19, 2, SSD1306_WHITE);

  if ((frame / 6) % 2 == 0) {
    display.drawLine(x + 3, y + 3, x + 21, y + 21, SSD1306_WHITE);
    display.drawLine(x + 4, y + 3, x + 21, y + 20, SSD1306_BLACK);
  }
}

void drawIconLoadingAnim(int x, int y, uint32_t frame) {
  static const int8_t dx[8] = { 0,  6,  8,  6,  0, -6, -8, -6};
  static const int8_t dy[8] = {-8, -6,  0,  6,  8,  6,  0, -6};
  int cx = x + 12;
  int cy = y + 12;
  uint8_t head = (frame / 2) % 8;

  for (uint8_t i = 0; i < 8; i++) {
    int px = cx + dx[i];
    int py = cy + dy[i];
    if (i == head) {
      display.fillCircle(px, py, 2, SSD1306_WHITE);
    } else if (i == ((head + 7) % 8) || i == ((head + 6) % 8)) {
      display.fillCircle(px, py, 1, SSD1306_WHITE);
    } else {
      display.drawPixel(px, py, SSD1306_WHITE);
    }
  }
}

void drawMainIcon(IconType icon, int x, int y, uint32_t frame) {
  switch (icon) {
    case ICON_RFID:       drawIconRfidAnim(x, y, frame); break;
    case ICON_WRITE_CARD: drawIconWriteCardAnim(x, y, frame); break;
    case ICON_UNLOCK:     drawIconUnlockAnim(x, y, frame); break;
    case ICON_LOCK:       drawIconLockAnim(x, y, frame); break;
    case ICON_OK:         drawIconOkAnim(x, y, frame); break;
    case ICON_ERROR:      drawIconErrorAnim(x, y, frame); break;
    case ICON_WARN:       drawIconWarnAnim(x, y, frame); break;
    case ICON_NFC:        drawIconNfcAnim(x, y, frame); break;
    case ICON_WIFI_OFF:   drawIconWifiOffAnim(x, y, frame); break;
    case ICON_LOADING:    drawIconLoadingAnim(x, y, frame); break;
    default: break;
  }
}

void drawSmoothProgressBar(int x, int y, int w, int h, unsigned long remainMs, unsigned long totalMs) {
  display.drawRoundRect(x, y, w, h, 2, SSD1306_WHITE);
  if (totalMs == 0) return;
  if (remainMs > totalMs) remainMs = totalMs;
  int innerW = (int)(((uint64_t)(w - 4) * remainMs) / totalMs);
  if (innerW > 0) {
    display.fillRect(x + 2, y + 2, innerW, h - 4, SSD1306_WHITE);
  }
}

void drawCenteredText(const String &text, int y, uint8_t textSize) {
  int textWidth = text.length() * 6 * textSize;
  int x = (SCREEN_WIDTH - textWidth) / 2;
  if (x < 0) x = 0;
  display.setTextSize(textSize);
  display.setCursor(x, y);
  display.print(text);
}

// ===== HÀM VẼ GIAO DIỆN CHÍNH (CHẠY TRONG uiTask 20 FPS) =====
void renderDisplayFrame(uint32_t frame) {
  if (!g_oledReady || displayMutex == NULL) return;
  if (xSemaphoreTake(displayMutex, pdMS_TO_TICKS(30)) != pdTRUE) return;

  DoorState dState;
  unsigned long dDeadline;
  taskENTER_CRITICAL(&doorMux);
  dState = g_doorState;
  dDeadline = g_doorOpenDeadlineMs;
  taskEXIT_CRITICAL(&doorMux);

  unsigned long now = millis();
  bool wifiOk = (WiFi.status() == WL_CONNECTED);

  bool pinLocked  = (g_oledPinLockUntil > 0 && (long)(g_oledPinLockUntil - now) > 0);
  bool cardLocked = (g_oledCardLockUntil > 0 && (long)(g_oledCardLockUntil - now) > 0);

  int mode = 0;
  IconType mainIcon = ICON_NONE;
  String s1 = "";
  String s2 = "";
  String s3 = "";
  unsigned long barRemainMs = 0;
  unsigned long barTotalMs = 1;

  long doorRemainMs = (dState == DOOR_OPEN) ? (long)(dDeadline - now) : 0;
  if (doorRemainMs < 0) doorRemainMs = 0;
  int dRemainSec = (int)((doorRemainMs + 999) / 1000);

  if (g_opActive) {
    mode = 1;
    mainIcon = g_opIcon;
    s1 = g_opLine1;
    s2 = g_opLine2;
  } else if ((long)(g_toastUntil - now) > 0) {
    mode = 2;
    mainIcon = g_toastIcon;
    s1 = g_toastLine1;
    s2 = g_toastLine2;
  } else if (g_oledPinActive) {
    // Luôn ưu tiên hiện ô nhập mật khẩu ngay cả khi đầu đọc thẻ đang bị khóa
    mode = 3;
    s1 = "NHAP MAT KHAU";
    s3 = "*:Xoa  D:Huy  #:OK";
  } else if (g_oledWriteMode) {
    unsigned long elapsed = now - g_oledWriteStartMs;
    unsigned long wRemainMs = (elapsed >= WRITE_TIMEOUT_MS) ? 0 : (WRITE_TIMEOUT_MS - elapsed);
    int wRemainSec = (int)((wRemainMs + 999) / 1000);
    mainIcon = ICON_WRITE_CARD;

    if (dState == DOOR_OPEN) {
      mode = 41;
      s1 = "GHI THE (" + String(wRemainSec) + "s)";
      s2 = "Cua mo: " + String(dRemainSec) + "s";
    } else if (dState == DOOR_OPENING) {
      mode = 41;
      s1 = "GHI THE (" + String(wRemainSec) + "s)";
      s2 = "Cua dang mo...";
    } else if (dState == DOOR_CLOSING) {
      mode = 41;
      s1 = "GHI THE (" + String(wRemainSec) + "s)";
      s2 = "Cua dang dong";
    } else {
      mode = 40;
      s1 = "DAT THE MOI";
      s2 = String(wRemainSec) + "s";
      barRemainMs = wRemainMs;
      barTotalMs = WRITE_TIMEOUT_MS;
    }
  } else if (dState != DOOR_IDLE) {
    if (dState == DOOR_OPENING) {
      mode = 51;
      mainIcon = ICON_UNLOCK;
      s1 = "THANH CONG!";
      s2 = "Dang mo cua...";
    } else if (dState == DOOR_OPEN) {
      mode = 52;
      mainIcon = ICON_UNLOCK;
      s1 = "CUA DANG MO";
      s2 = String(dRemainSec) + "s";
      barRemainMs = (unsigned long)doorRemainMs;
      barTotalMs = OPEN_TIME;
    } else {
      mode = 53;
      mainIcon = ICON_LOCK;
      s1 = "DANG DONG CUA";
      s2 = "Xin cam on!";
    }
  } else if (cardLocked && pinLocked) {
    unsigned long cRem = g_oledCardLockUntil - now;
    unsigned long pRem = g_oledPinLockUntil - now;
    unsigned long maxRem = (cRem > pRem) ? cRem : pRem;
    mode = 6;
    mainIcon = ICON_WARN;
    s1 = "KHOA THE & PIN";
    s2 = formatCountdownMMSS(maxRem);
    s3 = "Dung NFC dien thoai";
    barRemainMs = maxRem;
    barTotalMs = (CARD_LOCK_MS > PIN_LOCK_MS) ? CARD_LOCK_MS : PIN_LOCK_MS;
  } else if (cardLocked) {
    unsigned long lockRemainMs = g_oledCardLockUntil - now;
    mode = 6;
    mainIcon = ICON_WARN;
    s1 = "KHOA QUET THE";
    s2 = formatCountdownMMSS(lockRemainMs);
    s3 = "Dung PIN / NFC";
    barRemainMs = lockRemainMs;
    barTotalMs = CARD_LOCK_MS;
  } else if (pinLocked) {
    unsigned long lockRemainMs = g_oledPinLockUntil - now;
    mode = 6;
    mainIcon = ICON_WARN;
    s1 = "KHOA BAN PHIM";
    s2 = formatCountdownMMSS(lockRemainMs);
    s3 = "Dung the / NFC";
    barRemainMs = lockRemainMs;
    barTotalMs = PIN_LOCK_MS;
  } else {
    if (wifiOk) {
      mode = 70;
      mainIcon = ICON_RFID;
      s1 = "MOI QUET THE";
      s2 = "HOAC NHAP PIN";
      s3 = "*:Xoa   #:OK";
    } else {
      mode = 71;
      mainIcon = ICON_WIFI_OFF;
      s1 = "MAT KET NOI";
      s2 = "Thu lai Wi-Fi";
    }
  }

  int pinLenCopy = g_oledPinLen;
  xSemaphoreGive(displayMutex);

  // Vẽ khung hình mới
  display.clearDisplay();
  display.setTextColor(SSD1306_WHITE);

  // ===== VÙNG 1: THANH TIÊU ĐỀ (y = 0..15px) =====
  drawIconHomeSmall(2, 2);
  display.setTextSize(1);
  display.setCursor(15, 3);
  display.print("CO SO " + String(MA_KHU));

  String statusTag = wifiOk ? "ONLINE" : "OFFLINE";
  display.setCursor(110 - (statusTag.length() * 6), 3);
  display.print(statusTag);
  drawIconWifiSmall(114, 2, wifiOk, frame);
  display.drawFastHLine(0, 14, SCREEN_WIDTH, SSD1306_WHITE);

  // ===== VÙNG 2: NỘI DUNG CHÍNH (y = 16..63px) =====
  if (mode == 3) {
    drawCenteredText(s1, 18, 1);
    int startX = 6;
    for (int i = 0; i < MAX_PIN_LEN; i++) {
      int bx = startX + i * 20;
      display.drawRoundRect(bx, 30, 16, 16, 3, SSD1306_WHITE);
      if (i < pinLenCopy) {
        display.fillCircle(bx + 8, 38, 3, SSD1306_WHITE);
      } else if (i == pinLenCopy && ((frame / 6) % 2 == 0)) {
        display.drawFastHLine(bx + 4, 42, 8, SSD1306_WHITE);
      }
    }
    drawCenteredText(s3, 54, 1);

  } else if (mode == 6) {
    // Màn hình khóa độc lập (KHOA QUET THE / KHOA BAN PHIM / KHOA THE & PIN)
    drawMainIcon(mainIcon, 6, 19, frame);
    display.setTextSize(1);
    display.setCursor(36, 17);
    display.print(s1);

    display.setTextSize(2);
    display.setCursor(36, 27);
    display.print(s2);

    display.setTextSize(1);
    display.setCursor(36, 45);
    display.print(s3);

    drawSmoothProgressBar(6, 55, 116, 7, barRemainMs, barTotalMs);

  } else if (mode == 40 || mode == 52) {
    drawMainIcon(mainIcon, 6, 20, frame);
    display.setTextSize(1);
    display.setCursor(36, 20);
    display.print(s1);

    display.setTextSize(2);
    display.setCursor(36, 31);
    display.print(s2);

    drawSmoothProgressBar(6, 53, 116, 8, barRemainMs, barTotalMs);

  } else if (mode == 70) {
    drawMainIcon(mainIcon, 6, 24, frame);
    display.setTextSize(1);
    display.setCursor(36, 20);
    display.print(s1);
    display.setCursor(36, 33);
    display.print(s2);
    display.drawFastHLine(36, 45, 86, SSD1306_WHITE);
    display.setCursor(36, 50);
    display.print(s3);

  } else {
    drawMainIcon(mainIcon, 6, 25, frame);
    display.setTextSize(1);
    display.setCursor(35, 26);
    display.print(s1);
    display.setCursor(35, 40);
    display.print(s2);
  }

  display.display();
}

void uiTask(void *pvParameters) {
  uint32_t frame = 0;
  for (;;) {
    renderDisplayFrame(frame++);
    vTaskDelay(pdMS_TO_TICKS(UI_FRAME_MS));
  }
}

void setOpMessage(const String &l1, const String &l2, IconType icon = ICON_LOADING) {
  if (displayMutex && xSemaphoreTake(displayMutex, pdMS_TO_TICKS(50)) == pdTRUE) {
    g_opActive = true;
    g_opLine1 = l1;
    g_opLine2 = l2;
    g_opIcon = icon;
    xSemaphoreGive(displayMutex);
  }
}

void clearOpMessage() {
  if (displayMutex && xSemaphoreTake(displayMutex, pdMS_TO_TICKS(50)) == pdTRUE) {
    g_opActive = false;
    xSemaphoreGive(displayMutex);
  }
}

void showToast(const String &l1, const String &l2, unsigned long durationMs, IconType icon = ICON_OK) {
  if (displayMutex && xSemaphoreTake(displayMutex, pdMS_TO_TICKS(50)) == pdTRUE) {
    g_toastLine1 = l1;
    g_toastLine2 = l2;
    g_toastIcon = icon;
    g_toastStartMs = millis();
    g_toastUntil = g_toastStartMs + durationMs;
    xSemaphoreGive(displayMutex);
  }
}

void syncWriteModeToDisplay(bool active, unsigned long startMs) {
  if (displayMutex && xSemaphoreTake(displayMutex, pdMS_TO_TICKS(50)) == pdTRUE) {
    g_oledWriteMode = active;
    g_oledWriteStartMs = startMs;
    xSemaphoreGive(displayMutex);
  }
}

void syncPinStateToDisplay(bool active, int len, unsigned long lockUntil) {
  if (displayMutex && xSemaphoreTake(displayMutex, pdMS_TO_TICKS(50)) == pdTRUE) {
    g_oledPinActive = active;
    g_oledPinLen = len;
    g_oledPinLockUntil = lockUntil;
    xSemaphoreGive(displayMutex);
  }
}

void syncCardLockToDisplay(unsigned long lockUntil) {
  if (displayMutex && xSemaphoreTake(displayMutex, pdMS_TO_TICKS(50)) == pdTRUE) {
    g_oledCardLockUntil = lockUntil;
    xSemaphoreGive(displayMutex);
  }
}

// ===== TIẾN TRÌNH ĐỘC LẬP ĐIỀU KHIỂN CỬA (SERVO) =====
void triggerOpenDoor() {
  taskENTER_CRITICAL(&doorMux);
  g_doorTrigger = true;
  g_manualMoveReq = false;
  taskEXIT_CRITICAL(&doorMux);
}

void requestManualAngle(int angle) {
  angle = constrain(angle, 0, 180);
  taskENTER_CRITICAL(&doorMux);
  if (g_doorState == DOOR_IDLE) {
    g_manualTargetAngle = angle;
    g_manualMoveReq = true;
  }
  taskEXIT_CRITICAL(&doorMux);
}

void doorTask(void *pvParameters) {
  int currentAngle = ANGLE_CLOSE;
  DoorState localState = DOOR_IDLE;
  unsigned long openDeadlineMs = 0;

  for (;;) {
    bool triggered = false;
    bool manualReq = false;
    int manualTarget = ANGLE_CLOSE;

    taskENTER_CRITICAL(&doorMux);
    if (g_doorTrigger) {
      triggered = true;
      g_doorTrigger = false;
    }
    if (g_manualMoveReq) {
      manualReq = true;
      manualTarget = g_manualTargetAngle;
    }
    taskEXIT_CRITICAL(&doorMux);

    if (triggered) {
      if (localState == DOOR_OPEN) {
        openDeadlineMs = millis() + OPEN_TIME;
        taskENTER_CRITICAL(&doorMux);
        g_doorOpenDeadlineMs = openDeadlineMs;
        taskEXIT_CRITICAL(&doorMux);
        Serial.println(">>> [CUA] Gia han thoi gian giu cua mo.");
      } else {
        localState = DOOR_OPENING;
        taskENTER_CRITICAL(&doorMux);
        g_doorState = DOOR_OPENING;
        taskEXIT_CRITICAL(&doorMux);
        Serial.printf(">>> [MO CUA] Xoay tu %d do -> %d do...\n", currentAngle, ANGLE_OPEN);
      }
    }

    if (localState == DOOR_OPENING) {
      if (currentAngle != ANGLE_OPEN) {
        currentAngle += (ANGLE_OPEN > currentAngle) ? 1 : -1;
        doorServo.write(currentAngle);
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
        Serial.printf(">>> [DONG CUA] Xoay ve %d do...\n", ANGLE_CLOSE);
      }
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
        Serial.println(">>> Da dong cua hoan tat.");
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

// ===== KẾT NỐI ĐA WI-FI =====
void checkWiFiNonBlocking() {
  if (WiFi.status() == WL_CONNECTED) {
    if (!wasWifiConnected) {
      wasWifiConnected = true;
      Serial.printf("\n[WIFI] Da ket noi %s | IP: %s\n",
                    WiFi.SSID().c_str(), WiFi.localIP().toString().c_str());
      showToast("WIFI:" + WiFi.SSID(), WiFi.localIP().toString(), 1800, ICON_OK);
    }
    return;
  }

  if (wasWifiConnected) {
    wasWifiConnected = false;
    Serial.println("[WIFI] Mat ket noi Wi-Fi!");
  }

  if (millis() - lastWifiAttemptMs >= WIFI_RETRY_MS) {
    lastWifiAttemptMs = millis();
    Serial.println("[WIFI] Dang quet va thu ket noi lai tu danh sach Wi-Fi...");
    wifiMulti.run(5000);
  }
}

// ===== ĐỌC / GHI RFID RC522 =====
String getCardUID() {
  String uidStr = "";
  for (byte i = 0; i < rfid.uid.size; i++) {
    if (rfid.uid.uidByte[i] < 0x10) uidStr += "0";
    uidStr += String(rfid.uid.uidByte[i], HEX);
  }
  uidStr.toUpperCase();
  return uidStr;
}

bool writeSecretToCard(String secret) {
  byte buffer[16];
  memset(buffer, 0, 16);
  int len = min((int)secret.length(), 16);
  for (int i = 0; i < len; i++) buffer[i] = secret[i];

  MFRC522::StatusCode status = rfid.PCD_Authenticate(
    MFRC522::PICC_CMD_MF_AUTH_KEY_A, TARGET_BLOCK, &key, &(rfid.uid)
  );
  if (status != MFRC522::STATUS_OK) return false;

  status = rfid.MIFARE_Write(TARGET_BLOCK, buffer, 16);
  return (status == MFRC522::STATUS_OK);
}

bool readSecretFromCard(String &outSecret) {
  byte buffer[18];
  byte size = sizeof(buffer);

  MFRC522::StatusCode status = rfid.PCD_Authenticate(
    MFRC522::PICC_CMD_MF_AUTH_KEY_A, TARGET_BLOCK, &key, &(rfid.uid)
  );
  if (status != MFRC522::STATUS_OK) return false;

  status = rfid.MIFARE_Read(TARGET_BLOCK, buffer, &size);
  if (status != MFRC522::STATUS_OK) return false;

  outSecret = "";
  for (byte i = 0; i < 16; i++) {
    if (buffer[i] == 0) break;
    outSecret += (char)buffer[i];
  }
  outSecret.trim();
  return true;
}

// ===== GIAO TIẾP HTTPS VỚI BACKEND RENDER =====
void sendSecurityAlertToServer(
  const String &loaiCanhBao,
  int soLanSai,
  int khoaTrongGiay,
  const String &chiTiet
) {
  if (WiFi.status() != WL_CONNECTED) return;

  WiFiClientSecure client;
  client.setInsecure();

  HTTPClient http;
  http.setTimeout(6000);
  if (!http.begin(client, SERVER_URL + "/canh-bao")) return;

  http.addHeader("Content-Type", "application/json");
  http.addHeader("x-device-key", DEVICE_KEY);

  JsonDocument reqDoc;
  reqDoc["maKhu"]         = MA_KHU;
  reqDoc["loaiCanhBao"]   = loaiCanhBao;
  reqDoc["soLanSai"]      = soLanSai;
  reqDoc["khoaTrongGiay"] = khoaTrongGiay;
  reqDoc["chiTiet"]       = chiTiet;

  String payload;
  serializeJson(reqDoc, payload);

  int httpCode = http.POST(payload);
  Serial.printf("[CANH BAO %d] %s (%s)\n", httpCode, loaiCanhBao.c_str(), chiTiet.c_str());
  http.end();
}

int verifyCardWithServer(String uid, String secret) {
  if (WiFi.status() != WL_CONNECTED) return -1;

  WiFiClientSecure client;
  client.setInsecure();

  HTTPClient http;
  http.setTimeout(10000);
  if (!http.begin(client, SERVER_URL + "/quet-the")) return -1;

  http.addHeader("Content-Type", "application/json");
  http.addHeader("x-device-key", DEVICE_KEY);

  JsonDocument reqDoc;
  reqDoc["maKhu"]  = MA_KHU;
  reqDoc["uid"]    = uid;
  reqDoc["secret"] = secret;

  String payload;
  serializeJson(reqDoc, payload);

  int httpCode = http.POST(payload);
  int result = -1;

  if (httpCode > 0) {
    String response = http.getString();
    Serial.printf("[SERVER %d] %s\n", httpCode, response.c_str());

    JsonDocument resDoc;
    if (deserializeJson(resDoc, response) == DeserializationError::Ok) {
      bool allow = resDoc["allow"] | false;
      result = allow ? 1 : 0;
    }
  } else {
    Serial.printf("[LOI HTTPS] %s\n", http.errorToString(httpCode).c_str());
  }

  http.end();
  return result;
}

int verifyPasswordWithServer(String matKhau) {
  if (WiFi.status() != WL_CONNECTED) return -1;

  WiFiClientSecure client;
  client.setInsecure();

  HTTPClient http;
  http.setTimeout(10000);
  if (!http.begin(client, SERVER_URL + "/kiem-tra-mat-khau")) return -1;

  http.addHeader("Content-Type", "application/json");
  http.addHeader("x-device-key", DEVICE_KEY);

  JsonDocument reqDoc;
  reqDoc["maKhu"]   = MA_KHU;
  reqDoc["matKhau"] = matKhau;

  String payload;
  serializeJson(reqDoc, payload);

  int httpCode = http.POST(payload);
  int result = -1;

  if (httpCode > 0) {
    String response = http.getString();
    Serial.printf("[MAT KHAU %d] %s\n", httpCode, response.c_str());

    JsonDocument resDoc;
    if (deserializeJson(resDoc, response) == DeserializationError::Ok) {
      bool allow = resDoc["allow"] | false;
      result = allow ? 1 : 0;
    }
  } else {
    Serial.printf("[LOI HTTPS PIN] %s\n", http.errorToString(httpCode).c_str());
  }

  http.end();
  return result;
}

void pollPendingWriteCommand() {
  if (WiFi.status() != WL_CONNECTED) return;

  WiFiClientSecure client;
  client.setInsecure();

  HTTPClient http;
  http.setTimeout(5000);
  if (!http.begin(client, SERVER_URL + "/lenh-ghi?maKhu=" + String(MA_KHU))) return;
  http.addHeader("x-device-key", DEVICE_KEY);

  int httpCode = http.GET();
  if (httpCode == 200) {
    String response = http.getString();
    JsonDocument resDoc;
    if (deserializeJson(resDoc, response) == DeserializationError::Ok) {
      // 1. Lệnh mở cổng qua NFC điện thoại (luôn hoạt động kể cả khi khóa thẻ hoặc khóa PIN)
      bool remoteOpen = resDoc["openDoor"] | false;
      if (remoteOpen) {
        const char *tenPhong = resDoc["tenPhong"] | "NFC";
        Serial.printf("\n>>> [MO CUA NFC] Mo cong cho: %s\n", tenPhong);
        showToast("MO CUA NFC", String(tenPhong), 1800, ICON_NFC);
        triggerOpenDoor();
      }

      // 2. Lệnh ghi phôi thẻ RFID mới (không ghi đè chế độ ghi thủ công qua Serial)
      if (!(isWriteMode && !isRemoteWrite)) {
        bool hasJob = resDoc["hasJob"] | false;
        if (!hasJob) {
          if (isWriteMode && isRemoteWrite) {
            isWriteMode      = false;
            isRemoteWrite    = false;
            pendingSessionId = "";
            syncWriteModeToDisplay(false, 0);
            Serial.println("[HUY TU WEB] Phien ghi the da huy.");
          }
        } else {
          String sid    = String((const char *)(resDoc["sessionId"] | ""));
          String secret = String((const char *)(resDoc["secret"] | ""));

          if (sid.length() > 0 && secret.length() > 0 && secret.length() <= 16 && sid != pendingSessionId) {
            pendingSessionId = sid;
            dataToWrite      = secret;
            isWriteMode      = true;
            isRemoteWrite    = true;
            writeModeStartMs = millis();
            lastCardUid      = "";
            pinBuffer        = "";
            syncPinStateToDisplay(false, 0, pinLockUntilMs);
            syncWriteModeToDisplay(true, writeModeStartMs);
            Serial.printf("\n[LENH TU WEB] Phien moi (%s) - Dua the vao RC522!\n", sid.c_str());
          }
        }
      }
    }
  }
  http.end();
}

int confirmWriteToServer(String sessionId, String uid, String secret) {
  if (WiFi.status() != WL_CONNECTED) return -1;

  WiFiClientSecure client;
  client.setInsecure();

  HTTPClient http;
  http.setTimeout(10000);
  if (!http.begin(client, SERVER_URL + "/xac-nhan-ghi")) return -1;

  http.addHeader("Content-Type", "application/json");
  http.addHeader("x-device-key", DEVICE_KEY);

  JsonDocument reqDoc;
  reqDoc["maKhu"]     = MA_KHU;
  reqDoc["sessionId"] = sessionId;
  reqDoc["uid"]       = uid;
  reqDoc["secret"]    = secret;

  String payload;
  serializeJson(reqDoc, payload);

  int httpCode = http.POST(payload);
  if (httpCode > 0) {
    Serial.printf("[XAC NHAN GHI %d] %s\n", httpCode, http.getString().c_str());
  } else {
    Serial.printf("[LOI XAC NHAN GHI] %s\n", http.errorToString(httpCode).c_str());
  }
  http.end();
  return httpCode;
}

// ===== XỬ LÝ QUẸT THẺ SAI LIÊN TỤC (KHÓA RFID 5 PHÚT, VẪN CHO NHẬP PIN) =====
void handleWrongCardAttempt(const String &toastTitle, const String &detailReason, const String &uid) {
  wrongCardCount++;
  Serial.printf(">>> [THE SAI %d/%d] %s (UID: %s)\n",
                wrongCardCount, MAX_WRONG_CARD_ATTEMPTS, detailReason.c_str(), maskUidForAlert(uid).c_str());

  if (wrongCardCount >= MAX_WRONG_CARD_ATTEMPTS) {
    cardLockUntilMs = millis() + CARD_LOCK_MS;
    syncCardLockToDisplay(cardLockUntilMs);

    setOpMessage("GUI CANH BAO", "Khoa the 5p...", ICON_WARN);
    sendSecurityAlertToServer(
      "QUET_THE_SAI_LIEN_TUC",
      wrongCardCount,
      (int)(CARD_LOCK_MS / 1000),
      detailReason + " (UID " + maskUidForAlert(uid) + ")"
    );
    clearOpMessage();

    showToast("KHOA QUET THE", "5 phut! Dung PIN", 2600, ICON_ERROR);
  } else {
    int remainTries = MAX_WRONG_CARD_ATTEMPTS - wrongCardCount;
    showToast(toastTitle, "Con " + String(remainTries) + " lan thu", 2200, ICON_ERROR);
  }
}

// ===== XỬ LÝ BÀN PHÍM NHẬP MẬT KHẨU (HX-543) =====
void handleKeypadInput() {
  unsigned long now = millis();

  if (pinBuffer.length() > 0 && (now - lastKeyPressMs >= PIN_IDLE_MS)) {
    pinBuffer = "";
    syncPinStateToDisplay(false, 0, pinLockUntilMs);
  }

  // Tự mở lại bàn phím sau khi hết 5 phút khóa
  if (pinLockUntilMs > 0 && (long)(pinLockUntilMs - now) <= 0) {
    pinLockUntilMs = 0;
    wrongPinCount = 0;
    syncPinStateToDisplay(pinBuffer.length() > 0, pinBuffer.length(), 0);
    Serial.println(">>> [PIN] Da het han khoa ban phim.");
  }

  char k = keypad.getKey();
  if (!k) return;

  if (isWriteMode) {
    showToast("DANG GHI THE", "Vui long cho..", 1200, ICON_WRITE_CARD);
    return;
  }

  if (pinLockUntilMs > 0 && (long)(pinLockUntilMs - now) > 0) {
    String remainStr = formatCountdownMMSS(pinLockUntilMs - now);
    showToast("KHOA BAN PHIM", "Con " + remainStr + " / The", 1400, ICON_WARN);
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
  } else if (k == 'D') {
    if (pinBuffer.length() > 0) {
      pinBuffer = "";
      syncPinStateToDisplay(false, 0, pinLockUntilMs);
      showToast("DA HUY NHAP", "Quay ve cho", 1000, ICON_WARN);
    }
  } else if (k == '#') {
    if ((int)pinBuffer.length() < MAX_PIN_LEN) {
      showToast("CHUA DU 6 SO", "Nhap du 6 + #", 1500, ICON_WARN);
      return;
    }

    String submittedPin = pinBuffer;
    pinBuffer = "";
    syncPinStateToDisplay(false, 0, pinLockUntilMs);

    setOpMessage("KIEM TRA PIN", "Vui long cho..", ICON_LOADING);
    int verifyRes = verifyPasswordWithServer(submittedPin);
    clearOpMessage();

    if (verifyRes == 1) {
      wrongPinCount = 0;
      pinLockUntilMs = 0;
      syncPinStateToDisplay(false, 0, 0);
      triggerOpenDoor();
    } else if (verifyRes == 0) {
      wrongPinCount++;
      if (wrongPinCount >= MAX_WRONG_PIN_ATTEMPTS) {
        pinLockUntilMs = millis() + PIN_LOCK_MS;
        syncPinStateToDisplay(false, 0, pinLockUntilMs);

        setOpMessage("GUI CANH BAO", "Khoa PIN 5p...", ICON_WARN);
        sendSecurityAlertToServer(
          "MAT_KHAU_SAI_LIEN_TUC",
          wrongPinCount,
          (int)(PIN_LOCK_MS / 1000),
          "Nhap sai mat khau ban phim 5 lan lien tiep"
        );
        clearOpMessage();

        showToast("KHOA BAN PHIM", "5 phut! Dung the", 2600, ICON_ERROR);
      } else {
        int remainTries = MAX_WRONG_PIN_ATTEMPTS - wrongPinCount;
        showToast("SAI MAT KHAU", "Con " + String(remainTries) + " lan thu", 2000, ICON_ERROR);
      }
    } else {
      showToast("LOI KET NOI", "Thu nhap lai!", 2000, ICON_WIFI_OFF);
    }
  }
}

// ===== LỆNH DEBUG QUA SERIAL =====
void handleSerialCommand() {
  if (!Serial.available()) return;

  String cmd = Serial.readStringUntil('\n');
  cmd.trim();

  if (cmd == "test") {
    triggerOpenDoor();
  } else if (cmd == "unlock") {
    // Mở khóa nhanh cả thẻ và PIN khi test
    wrongCardCount = 0;
    cardLockUntilMs = 0;
    wrongPinCount = 0;
    pinLockUntilMs = 0;
    syncCardLockToDisplay(0);
    syncPinStateToDisplay(false, 0, 0);
    showToast("DA MO KHOA", "The & Ban phim", 1500, ICON_OK);
  } else if (cmd.startsWith("g:")) {
    int angle = cmd.substring(2).toInt();
    requestManualAngle(angle);
    showToast("CHINH SERVO", "Goc: " + String(angle) + " do", 1500, ICON_OK);
  } else if (cmd.startsWith("w:")) {
    dataToWrite = cmd.substring(2);
    dataToWrite.trim();
    if (dataToWrite.length() == 0 || dataToWrite.length() > 16) return;
    isWriteMode      = true;
    isRemoteWrite    = false;
    pendingSessionId = "";
    writeModeStartMs = millis();
    lastCardUid      = "";
    pinBuffer        = "";
    syncPinStateToDisplay(false, 0, pinLockUntilMs);
    syncWriteModeToDisplay(true, writeModeStartMs);
  } else if (cmd == "c") {
    isWriteMode      = false;
    isRemoteWrite    = false;
    pendingSessionId = "";
    syncWriteModeToDisplay(false, 0);
    showToast("DA HUY GHI", "Quay ve cho", 1200, ICON_WARN);
  }
}

void setup() {
  Serial.begin(115200);

  displayMutex = xSemaphoreCreateMutex();

  // 1. Khởi tạo OLED 0.96" I2C tốc độ cao 400kHz
  Wire.begin(I2C_SDA, I2C_SCL);
  Wire.setClock(400000);
  if (display.begin(SSD1306_SWITCHCAPVCC, OLED_ADDR)) {
    g_oledReady = true;
    display.clearDisplay();
    // Bỏ comment dòng dưới nếu lắp OLED ngược 180 độ trong vỏ:
    // display.setRotation(2);
    display.setTextWrap(false);
    display.setTextColor(SSD1306_WHITE);
    display.display();
  } else {
    Serial.println("[LOI] Khong tim thay OLED 0.96 SSD1306! Kiem tra day hoac 0x3C/0x3D.");
  }

  setOpMessage("XOM TRO IOT", "Khoi dong...", ICON_LOADING);
  xTaskCreatePinnedToCore(
    uiTask,
    "UiTask",
    4096,
    NULL,
    1,
    NULL,
    0
  );

  // 2. Khởi tạo RC522
  SPI.begin(18, 19, 23, SS_PIN);
  rfid.PCD_Init();
  delay(50);
  rfid.PCD_SetAntennaGain(rfid.RxGain_max);
  for (byte i = 0; i < 6; i++) key.keyByte[i] = 0xFF;

  // 3. Cấu hình bàn phím HX-543
  keypad.setDebounceTime(35);

  // 4. Kết nối Wi-FiMulti TRƯỚC khi bật Servo
  setOpMessage("KET NOI WIFI", "Dang quet...", ICON_LOADING);
  WiFi.mode(WIFI_STA);
  WiFi.setTxPower(WIFI_POWER_11dBm);
  for (int i = 0; i < WIFI_COUNT; i++) {
    wifiMulti.addAP(WIFI_LIST[i].ssid, WIFI_LIST[i].pass);
  }

  unsigned long startAttempt = millis();
  while (wifiMulti.run(4000) != WL_CONNECTED && millis() - startAttempt < 12000) {
    delay(200);
    Serial.print(".");
  }
  clearOpMessage();

  if (WiFi.status() == WL_CONNECTED) {
    wasWifiConnected = true;
    Serial.printf("\n[WIFI] Ket noi thanh cong (%s) | IP: %s\n",
                  WiFi.SSID().c_str(), WiFi.localIP().toString().c_str());
    showToast("WIFI:" + WiFi.SSID(), WiFi.localIP().toString(), 1500, ICON_OK);
  } else {
    lastWifiAttemptMs = millis();
    Serial.println("\n[WIFI] Chua ket noi duoc, se tu thu lai ngam...");
  }

  // 5. Khởi tạo Servo & tiến trình FreeRTOS chạy ngầm
  doorServo.setPeriodHertz(50);
  doorServo.attach(SERVO_PIN, 600, 2400);
  doorServo.write(ANGLE_CLOSE);

  xTaskCreatePinnedToCore(
    doorTask,
    "DoorTask",
    4096,
    NULL,
    2,
    NULL,
    1
  );

  Serial.println("\n=== CO SO 2: OLED 0.96 20FPS + NFC + ANTI-BRUTEFORCE ===");
}

void loop() {
  unsigned long now = millis();

  checkWiFiNonBlocking();
  handleSerialCommand();
  handleKeypadInput();

  // Tự mở lại chức năng quét thẻ sau khi hết 5 phút khóa
  if (cardLockUntilMs > 0 && (long)(cardLockUntilMs - now) <= 0) {
    cardLockUntilMs = 0;
    wrongCardCount = 0;
    syncCardLockToDisplay(0);
    Serial.println(">>> [RFID] Da het han khoa dau doc the.");
  }

  // Kiểm tra hết hạn chế độ ghi thẻ
  if (isWriteMode && (now - writeModeStartMs > WRITE_TIMEOUT_MS)) {
    isWriteMode      = false;
    isRemoteWrite    = false;
    pendingSessionId = "";
    syncWriteModeToDisplay(false, 0);
    showToast("HET GIO GHI", "Quay ve cho", 1800, ICON_WARN);
  }

  // Hỏi lệnh từ Web (Mở cổng NFC + Ghi phôi thẻ mới) mỗi 2 giây
  if (pinBuffer.length() == 0 && (now - lastPollMs >= POLL_INTERVAL_MS)) {
    lastPollMs = now;
    pollPendingWriteCommand();
  }

  // Đọc thẻ RC522
  if (!rfid.PICC_IsNewCardPresent() || !rfid.PICC_ReadCardSerial()) {
    delay(15);
    return;
  }

  String uid = getCardUID();
  unsigned long cooldownMs = isWriteMode ? 1500 : 2500;
  if (uid == lastCardUid && (now - lastCardTimeMs < cooldownMs)) {
    rfid.PICC_HaltA();
    rfid.PCD_StopCrypto1();
    delay(15);
    return;
  }
  lastCardUid = uid;
  lastCardTimeMs = now;

  // Nếu đang ở chế độ ghi thẻ từ Quản lý -> ưu tiên ghi thẻ ngay
  if (isWriteMode) {
    if (pinBuffer.length() > 0) {
      pinBuffer = "";
      syncPinStateToDisplay(false, 0, pinLockUntilMs);
    }

    setOpMessage("DANG GHI THE", "Giu nguyen!", ICON_LOADING);
    if (writeSecretToCard(dataToWrite)) {
      if (isRemoteWrite && pendingSessionId.length() > 0) {
        setOpMessage("DANG DONG BO", "Vui long cho..", ICON_LOADING);
        int code = confirmWriteToServer(pendingSessionId, uid, dataToWrite);
        clearOpMessage();

        if (code == 200) {
          isWriteMode      = false;
          isRemoteWrite    = false;
          pendingSessionId = "";
          syncWriteModeToDisplay(false, 0);
          showToast("GHI THE MOI", "THANH CONG!", 2200, ICON_OK);
        } else if (code == 409) {
          showToast("THE DA DUNG!", "Dung the khac", 2200, ICON_WARN);
        } else {
          isWriteMode      = false;
          isRemoteWrite    = false;
          pendingSessionId = "";
          syncWriteModeToDisplay(false, 0);
          showToast("LOI DONG BO", "Thu lai sau!", 2200, ICON_ERROR);
        }
      } else {
        clearOpMessage();
        isWriteMode = false;
        syncWriteModeToDisplay(false, 0);
        showToast("GHI THE MOI", "THANH CONG!", 2200, ICON_OK);
      }
    } else {
      clearOpMessage();
      showToast("GHI THAT BAI", "Dat sat the!", 1800, ICON_ERROR);
    }
  } else {
    // Chế độ quẹt thẻ mở cửa: kiểm tra có đang bị khóa 5 phút không
    if (cardLockUntilMs > 0 && (long)(cardLockUntilMs - millis()) > 0) {
      String remainStr = formatCountdownMMSS(cardLockUntilMs - millis());
      showToast("KHOA QUET THE", remainStr + " / Dung PIN", 1800, ICON_WARN);
      rfid.PICC_HaltA();
      rfid.PCD_StopCrypto1();
      delay(15);
      return;
    }

    if (pinBuffer.length() > 0) {
      pinBuffer = "";
      syncPinStateToDisplay(false, 0, pinLockUntilMs);
    }

    setOpMessage("DANG XAC NHAN", "Vui long cho..", ICON_LOADING);

    String cardSecret = "";
    if (readSecretFromCard(cardSecret)) {
      if (cardSecret.length() == 0) {
        clearOpMessage();
        handleWrongCardAttempt("THE TRANG!", "The trang chua cap ma", uid);
      } else {
        int verifyRes = verifyCardWithServer(uid, cardSecret);
        clearOpMessage();

        if (verifyRes == 1) {
          wrongCardCount = 0;
          cardLockUntilMs = 0;
          syncCardLockToDisplay(0);
          triggerOpenDoor();
        } else if (verifyRes == 0) {
          handleWrongCardAttempt("THE TU CHOI!", "The khong hop le hoac bi khoa", uid);
        } else {
          showToast("LOI KET NOI", "Thu quet lai!", 2200, ICON_WIFI_OFF);
        }
      }
    } else {
      clearOpMessage();
      handleWrongCardAttempt("THE LA!", "The la khong doc duoc ma bao mat", uid);
    }
  }

  rfid.PICC_HaltA();
  rfid.PCD_StopCrypto1();
  delay(15);
}