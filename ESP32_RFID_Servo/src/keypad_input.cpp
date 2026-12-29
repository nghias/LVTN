#include "keypad_input.h"
#include "config.h"
#include "app_types.h"
#include "door_control.h"
#include "lcd_ui.h"
#include "security_nvs.h"
#include "net_service.h"

#include <Keypad.h>

// Khớp đúng chiều cắm dây thực tế của mạch (Vùng 3: 6 trái + 2 phải)
static char keys[KEYPAD_ROWS][KEYPAD_COLS] = {
  {'D', 'C', 'B', 'A'},
  {'#', '9', '6', '3'},
  {'0', '8', '5', '2'},
  {'*', '7', '4', '1'}
};

// Hàng R1..R4 (chân 1..4 dãy trái): D32, D33, D25, D26
static byte rowPins[KEYPAD_ROWS] = {32, 33, 25, 26};
// Cột C1..C4 (chân 5..6 dãy trái + chân 7..8 dãy phải): D27, D14, D16 (RX2), D4
static byte colPins[KEYPAD_COLS] = {27, 14, 16, 4};

static Keypad keypad = Keypad(makeKeymap(keys), rowPins, colPins, KEYPAD_ROWS, KEYPAD_COLS);

static String pinBuffer = "";
static unsigned long lastKeyPressMs = 0;
static int wrongPinCount = 0;
static unsigned long pinLockUntilMs = 0;
static bool g_pendingOfflinePinLockAlert = false;

void initKeypadInput() {
  keypad.setDebounceTime(35);
  keypad.setHoldTime(400);
}

void clearPinBuffer() {
  if (pinBuffer.length() > 0) {
    pinBuffer = "";
    syncPinStateToDisplay(false, 0, pinLockUntilMs);
  }
}

void unlockKeypadLock() {
  wrongPinCount = 0;
  pinLockUntilMs = 0;
  syncPinStateToDisplay(false, 0, 0);
}

bool takePendingOfflinePinLockAlert() {
  if (!g_pendingOfflinePinLockAlert) return false;
  g_pendingOfflinePinLockAlert = false;
  return true;
}

void onOnlinePinAccepted() {
  wrongPinCount = 0;
  pinLockUntilMs = 0;
  syncPinStateToDisplay(false, 0, 0);
}

void onOnlinePinRejected() {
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
}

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

  if (!g_hasOfflinePin) {
    showToast("TAM MAT MANG", "Chua co ma luu!", 2200);
    return;
  }

  if (verifyOfflinePin(pin)) {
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

bool handleKeypadInput(bool isWriteMode, String &outSubmittedOnlinePin) {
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
  if (!k) return false;

  // Phím D: ưu tiên cao nhất - đóng cửa ngay lập tức nếu cửa đang mở (hoạt động cả khi khóa bàn phím/giới nghiêm)
  if (k == 'D') {
    if (triggerCloseDoor(false)) {
      clearPinBuffer();
      clearToast();
      return false;
    }
    if (getDoorState() == DOOR_OPEN_HOLD) {
      showToast("MO GIU SU CO!", "Tat tren Web", 1500);
      return false;
    }
    if (pinBuffer.length() > 0) {
      clearPinBuffer();
      showToast("DA HUY NHAP", "Quay ve cho", 1000);
      return false;
    }
    showToast("CUA DANG DONG", "Da dong san", 1000);
    return false;
  }

  if (g_waitingNetAuth) return false;

  if (isWriteMode) {
    showToast("DANG GHI THE", "Vui long cho...", 1200);
    return false;
  }

  // Chặn nhập mật khẩu nếu Quản lý đang Khóa cứng cổng
  if (g_gateMode == GATE_LOCKED) {
    showToast("CONG KHOA CUNG!", "Lien he quan ly", 1800);
    recordBlockedAttemptIfAllowed("MatKhauPIN", "Co bam ban phim khi cong dang khoa cung");
    return false;
  }

  // Chặn nhập mật khẩu nếu đang trong khung giờ giới nghiêm
  if (isCurfewActiveNow()) {
    showToast("GIO GIOI NGHIEM", "Mo luc " + formatMinutesHHMM(g_curfewEndMin), 1800);
    recordBlockedAttemptIfAllowed("MatKhauPIN", "Co bam ban phim trong gio gioi nghiem");
    return false;
  }

  if (pinLockUntilMs > 0 && (long)(pinLockUntilMs - now) > 0) {
    String remainStr = formatCountdownMMSS(pinLockUntilMs - now);
    showToast("KHOA BAN PHIM!", remainStr + (isWifiConnected() ? " Dung The" : " Cho het gio"), 1500);
    return false;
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
      return false;
    }

    String submittedPin = pinBuffer;
    pinBuffer = "";
    syncPinStateToDisplay(false, 0, pinLockUntilMs);

    if (!isWifiConnected()) {
      handleOfflinePinCheck(submittedPin);
      return false;
    }

    outSubmittedOnlinePin = submittedPin;
    return true;
  }

  return false;
}
