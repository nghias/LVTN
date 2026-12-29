#include "lcd_ui.h"
#include "config.h"
#include "app_types.h"
#include "door_control.h"
#include "security_nvs.h"
#include "net_service.h"

#include <Wire.h>
#include <LiquidCrystal_I2C.h>
#include <freertos/FreeRTOS.h>
#include <freertos/semphr.h>
#include <freertos/task.h>

static LiquidCrystal_I2C lcd(LCD_ADDR, LCD_COLS, LCD_ROWS);
static SemaphoreHandle_t displayMutex = NULL;
static volatile bool g_pinTypingFlag = false;

// Trạng thái hiển thị LCD (được bảo vệ bởi displayMutex)
static bool g_opActive = false;
static String g_opLine1 = "";
static String g_opLine2 = "";

static unsigned long g_toastUntil = 0;
static String g_toastLine1 = "";
static String g_toastLine2 = "";

static bool g_lcdWriteMode = false;
static unsigned long g_lcdWriteStartMs = 0;

static bool g_lcdPinActive = false;
static int g_lcdPinLen = 0;
static unsigned long g_lcdPinLockUntil = 0;
static unsigned long g_lcdCardLockUntil = 0;

static uint8_t g_lcdGateMode = GATE_NORMAL;
static bool g_lcdCurfewActive = false;
static int16_t g_lcdCurfewEndMin = 360;

static String g_lastLine1 = "";
static String g_lastLine2 = "";

static String pad16(String text) {
  if (text.length() > LCD_COLS) return text.substring(0, LCD_COLS);
  while (text.length() < LCD_COLS) text += ' ';
  return text;
}

// =========================================================================
// ===== CƠ CHẾ TỰ PHỤC HỒI BUS I2C & ĐỒNG BỘ 4-BIT CHO LCD 1602 ===========
// =========================================================================
static bool isLcdConnected() {
  Wire.beginTransmission(LCD_ADDR);
  return (Wire.endTransmission() == 0);
}

static void initI2cBus() {
  Wire.begin(I2C_SDA, I2C_SCL);
  Wire.setClock(I2C_CLOCK_HZ);
  Wire.setTimeOut(I2C_TIMEOUT_MS);
}

static void recoverI2cBus() {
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

static bool pcfWriteByte(uint8_t data) {
  Wire.beginTransmission(LCD_ADDR);
  Wire.write(data);
  return (Wire.endTransmission() == 0);
}

static bool lcdPulseNibble(uint8_t highNibbleWithCtrl) {
  uint8_t val = highNibbleWithCtrl | LCD_BIT_BL;
  if (!pcfWriteByte(val)) return false;
  if (!pcfWriteByte(val | LCD_BIT_EN)) return false;
  delayMicroseconds(2);
  if (!pcfWriteByte(val & ~LCD_BIT_EN)) return false;
  delayMicroseconds(50);
  return true;
}

static bool lcdSendCmdRaw(uint8_t cmd) {
  if (!lcdPulseNibble(cmd & 0xF0)) return false;
  if (!lcdPulseNibble((cmd << 4) & 0xF0)) return false;
  return true;
}

static bool resyncLcd4Bit(bool clearScreen) {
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
static void renderLcdFrame() {
  if (displayMutex == NULL) return;
  if (xSemaphoreTake(displayMutex, pdMS_TO_TICKS(25)) != pdTRUE) return;

  DoorState dState;
  unsigned long dDeadline;
  getDoorSnapshot(dState, dDeadline);

  unsigned long now = millis();
  bool wifiOk = isWifiConnected();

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

static void uiTask(void *pvParameters) {
  (void)pvParameters;
  for (;;) {
    renderLcdFrame();
    vTaskDelay(pdMS_TO_TICKS(UI_REFRESH_MS));
  }
}

void initLcdUi() {
  displayMutex = xSemaphoreCreateMutex();

  initI2cBus();
  lcd.init();
  initI2cBus();
  lcd.backlight();
  resyncLcd4Bit(true);

  syncGatePolicyToDisplay(g_gateMode, false, g_curfewEndMin);
  setOpMessage("HE THONG CONG", "Khoi dong...");
  xTaskCreatePinnedToCore(uiTask, "UiTask", 4096, NULL, 1, NULL, 1);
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

bool isPinTyping() {
  return g_pinTypingFlag;
}
