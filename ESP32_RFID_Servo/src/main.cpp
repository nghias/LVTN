// src/main.cpp - Bộ điều phối chính Mạch Kiểm soát Ra vào Cổng IoT (ESP32)
// Đã tách module theo chức năng: config, secrets, app_types, security_nvs,
// door_control, lcd_ui, rfid_reader, keypad_input, net_service.

#include <Arduino.h>

#include "config.h"
#include "secrets.h"
#include "app_types.h"
#include "security_nvs.h"
#include "door_control.h"
#include "lcd_ui.h"
#include "rfid_reader.h"
#include "keypad_input.h"
#include "net_service.h"

// ===== TRẠNG THÁI ĐIỀU PHỐI TRÊN CORE 1 =====
static int wrongCardCount = 0;
static unsigned long cardLockUntilMs = 0;

static bool g_prevCurfewActive = false;
static unsigned long g_lastCurfewCheckMs = 0;
static String g_lastExecutedCmdId = "";

static bool isWriteMode = false;
static bool isRemoteWrite = false;
static String pendingSessionId = "";
static String dataToWrite = "";
static unsigned long writeModeStartMs = 0;

static uint32_t g_activeReqId = 0;
static NetReqType g_activeReqType = NET_VERIFY_CARD;
static String g_pendingPinForCache = "";
static unsigned long g_waitingNetStartMs = 0;

static String lastCardUid = "";
static unsigned long lastCardTimeMs = 0;
static unsigned long lastCardCooldownMs = 0;

// ===== CHỈ GỌI KHI BACKEND XÁC NHẬN MÃ THẺ SAI (ĐỦ 3 LẦN -> KHÓA 5 PHÚT) =====
static void handleBackendRejectedCard(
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
static void handleNetResponses() {
  NetResponse resp;
  while (receiveNetResponse(resp, 0)) {
    if (resp.type == RESP_WIFI_ONLINE) {
      showToast("DA KET NOI", "San sang!", 1500);
      if (takePendingOfflinePinLockAlert()) {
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
          clearPinBuffer();
          showToast("CONG KHOA CUNG!", "Quan ly da khoa", 2200);
        } else if (g_gateMode == GATE_OPEN_HOLD) {
          triggerHoldOpenDoor(true);
          showToast("MO GIU SU CO!", "Quan ly mo cua", 2000);
        } else {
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
        clearPinBuffer();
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
        // Chốt bảo vệ 2 lớp tại mạch: tuyệt đối không mở nếu đang Khóa cứng hoặc Giờ giới nghiêm
        if (g_gateMode == GATE_LOCKED) {
          showToast("CONG KHOA CUNG!", "Lien he quan ly", 2200);
        } else if (isCurfewActiveNow()) {
          showToast("GIO GIOI NGHIEM", "Mo luc " + formatMinutesHHMM(g_curfewEndMin), 2200);
        } else {
          wrongCardCount = 0;
          cardLockUntilMs = 0;
          syncCardLockToDisplay(0);
          triggerOpenDoor();
        }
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
        onOnlinePinAccepted();
        triggerOpenDoor();
      } else if (resp.statusCode == 2) {
        String rc = String(resp.reasonCode);
        if (rc == "GATE_LOCKED") {
          showToast("CONG KHOA CUNG!", "Lien he quan ly", 2200);
        } else {
          showToast("GIO GIOI NGHIEM", "Mo luc " + formatMinutesHHMM(g_curfewEndMin), 2200);
        }
      } else if (resp.statusCode == 0) {
        onOnlinePinRejected();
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

// ===== GIÁM SÁT TỰ ĐỘNG ĐÓNG CỬA KHI ĐẾN GIỜ GIỚI NGHIÊM =====
static void monitorCurfewTransition() {
  unsigned long now = millis();
  if (now - g_lastCurfewCheckMs < 1000) return;
  g_lastCurfewCheckMs = now;

  bool nowCurfew = isCurfewActiveNow();
  if (nowCurfew != g_prevCurfewActive) {
    g_prevCurfewActive = nowCurfew;
    syncGatePolicyToDisplay(g_gateMode, nowCurfew, g_curfewEndMin);

    if (nowCurfew) {
      if (g_gateMode != GATE_OPEN_HOLD) {
        triggerCloseDoor(false);
      }
      clearPinBuffer();
      showToast("GIO GIOI NGHIEM", "Cua tu dong dong", 2400);
    } else {
      showToast("HET GIOI NGHIEM", "Cua hoat dong lai", 2000);
    }
  } else {
    g_sharedCurfewActive = nowCurfew;
  }
}

#if ENABLE_DEBUG_SERIAL
static void handleSerialCommand() {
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
                  isWifiConnected(), okTime ? "SYNC" : "NO", hh, mm,
                  g_gateMode, g_curfewEnabled,
                  g_curfewStartMin / 60, g_curfewStartMin % 60,
                  g_curfewEndMin / 60, g_curfewEndMin % 60,
                  isCurfewActiveNow(), getOfflineLogCount());
  } else if (cmd == "unlock") {
    wrongCardCount = 0;
    cardLockUntilMs = 0;
    syncCardLockToDisplay(0);
    unlockKeypadLock();
    showToast("DA MO KHOA", "The & Ban phim", 1500);
  } else if (cmd == "clearpin") {
    clearOfflinePinHash();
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
    clearPinBuffer();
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

// ===== XỬ LÝ QUẸT THẺ RFID TRONG LOOP =====
static void handleRfidScan(unsigned long now) {
  if (g_waitingNetAuth) return;

  String uid;
  if (!rfidDetectCard(uid)) return;

  if (uid == lastCardUid && (now - lastCardTimeMs < lastCardCooldownMs)) {
    rfidHaltCard();
    return;
  }

  // Nhánh A: Chế độ ghi phôi thẻ mới (Quản lý vẫn ghi được thẻ kể cả trong giờ giới nghiêm)
  if (isWriteMode) {
    lastCardUid = uid;
    lastCardTimeMs = now;
    lastCardCooldownMs = 1200;

    clearPinBuffer();

    setOpMessage("DANG GHI THE", "Giu nguyen!");
    bool wroteOk = writeSecretToCard(dataToWrite);
    rfidHaltCard();

    if (wroteOk) {
      if (isRemoteWrite && pendingSessionId.length() > 0) {
        NetRequest req;
        memset(&req, 0, sizeof(req));
        req.type = NET_CONFIRM_WRITE;
        req.reqId = allocReqId();
        copySafeStr(req.sessionId, sizeof(req.sessionId), pendingSessionId.c_str());
        copySafeStr(req.uid, sizeof(req.uid), uid.c_str());
        copySafeStr(req.secret, sizeof(req.secret), dataToWrite.c_str());

        if (enqueueNetRequest(req, 0)) {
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
    return;
  }

  // Nhánh B: Chế độ quẹt thẻ mở cửa
  bool isGateLockedNow = (g_gateMode == GATE_LOCKED);
  bool isCurfewBlockedNow = isCurfewActiveNow();

  // B1 & B2. Khi đang Khóa cứng hoặc Giờ giới nghiêm:
  // - Có Wi-Fi: đọc mã bí mật gửi lên Backend để định danh chủ thẻ & ghi lịch sử (KHÔNG mở cửa)
  // - Mất Wi-Fi / thẻ trắng / lỗi đọc: chặn cục bộ & lưu log Offline theo UID che
  if (isGateLockedNow || isCurfewBlockedNow) {
    lastCardUid = uid;
    lastCardTimeMs = now;
    lastCardCooldownMs = 1800;
    clearPinBuffer();

    if (isWifiConnected()) {
      String cardSecret = "";
      CardReadStatus readSt = readSecretFromCardWithRetry(cardSecret, 3);
      rfidHaltCard();

      if (readSt == CARD_READ_OK) {
        NetRequest req;
        memset(&req, 0, sizeof(req));
        req.type = NET_VERIFY_CARD;
        req.reqId = allocReqId();
        copySafeStr(req.uid, sizeof(req.uid), uid.c_str());
        copySafeStr(req.secret, sizeof(req.secret), cardSecret.c_str());

        if (enqueueNetRequest(req, 0)) {
          g_activeReqId = req.reqId;
          g_activeReqType = NET_VERIFY_CARD;
          g_pendingPinForCache = "";
          g_waitingNetAuth = true;
          g_waitingNetStartMs = millis();
          setOpMessage(
            isGateLockedNow ? "CONG KHOA CUNG!" : "GIO GIOI NGHIEM",
            "Dang ghi nhan..."
          );
          return;
        }
      }
    } else {
      rfidHaltCard();
    }

    char uidMasked[16];
    maskUidSafe(uid.c_str(), uidMasked, sizeof(uidMasked));
    if (isGateLockedNow) {
      String detail = "Co quet the khi cong khoa cung (UID " + String(uidMasked) + ")";
      recordBlockedAttemptIfAllowed("TheTu", detail.c_str());
      showToast("CONG KHOA CUNG!", "Lien he quan ly", 2000);
    } else {
      String detail = "Co quet the trong gio gioi nghiem (UID " + String(uidMasked) + ")";
      recordBlockedAttemptIfAllowed("TheTu", detail.c_str());
      showToast("GIO GIOI NGHIEM", "Mo luc " + formatMinutesHHMM(g_curfewEndMin), 2000);
    }
    return;
  }

  // B3. Chặn nếu đầu đọc đang bị khóa 5 phút do sai thẻ 3 lần
  if (cardLockUntilMs > 0 && (long)(cardLockUntilMs - millis()) > 0) {
    lastCardUid = uid;
    lastCardTimeMs = now;
    lastCardCooldownMs = 1500;
    String remainStr = formatCountdownMMSS(cardLockUntilMs - millis());
    showToast("KHOA QUET THE!", remainStr + " Dung PIN", 1600);
    rfidHaltCard();
    return;
  }

  clearPinBuffer();

  unsigned long tReadStart = millis();
  String cardSecret = "";
  CardReadStatus readSt = readSecretFromCardWithRetry(cardSecret, 3);
  rfidHaltCard();
#if ENABLE_DEBUG_SERIAL
  Serial.printf("[PERF] RFID read=%d (%lu ms)\n", (int)readSt, millis() - tReadStart);
#else
  (void)tReadStart;
#endif

  if (readSt == CARD_READ_FAIL) {
    lastCardUid = uid;
    lastCardTimeMs = now;
    lastCardCooldownMs = 600;
    showToast("THE KHONG HOP LE", "Giu yen & thu lai", 1800);
  } else if (readSt == CARD_READ_EMPTY) {
    lastCardUid = uid;
    lastCardTimeMs = now;
    lastCardCooldownMs = 1500;
    showToast("THE KHONG HOP LE", "Thieu thong tin", 2000);
  } else {
    lastCardUid = uid;
    lastCardTimeMs = now;
    lastCardCooldownMs = 1800;

    if (!isWifiConnected()) {
      showToast("MAT MANG!", g_hasOfflinePin ? "Hay dung PIN!" : "Thu lai sau!", 2000);
    } else {
      NetRequest req;
      memset(&req, 0, sizeof(req));
      req.type = NET_VERIFY_CARD;
      req.reqId = allocReqId();
      copySafeStr(req.uid, sizeof(req.uid), uid.c_str());
      copySafeStr(req.secret, sizeof(req.secret), cardSecret.c_str());

      if (enqueueNetRequest(req, 0)) {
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
}

void setup() {
  Serial.begin(115200);

  // 1. Nạp mật khẩu Offline + trạng thái khóa cứng + cấu hình giờ giới nghiêm từ Flash NVS
  loadSecurityPrefsFromNvs();

  // 2. Khởi tạo LCD 1602 I2C & luồng hiển thị (Core 1)
  initLcdUi();

  // 3. Khởi tạo đầu đọc RFID RC522 (SPI)
  initRfidReader();

  // 4. Khởi tạo bàn phím ma trận HX-543
  initKeypadInput();

  // 5. Khởi tạo Servo MG90S & luồng điều khiển cửa (Core 1)
  initDoorControl();

  // 6. Khởi chạy luồng mạng Wi-Fi + Keep-Alive HTTPS (Core 0)
  initNetService();

  clearOpMessage();
#if ENABLE_DEBUG_SERIAL
  Serial.printf("[BOOT] Debug ENABLED | MaKhu=%d | OfflinePIN=%s | GateMode=%u | Curfew=%d\n",
                MA_KHU, g_hasOfflinePin ? "READY" : "EMPTY", g_gateMode, g_curfewEnabled);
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

  // 5. Quét Serial debug (nếu bật) & bàn phím HX-543
#if ENABLE_DEBUG_SERIAL
  handleSerialCommand();
#endif

  String submittedOnlinePin;
  if (handleKeypadInput(isWriteMode, submittedOnlinePin)) {
    NetRequest req;
    memset(&req, 0, sizeof(req));
    req.type = NET_VERIFY_PIN;
    req.reqId = allocReqId();
    copySafeStr(req.pin, sizeof(req.pin), submittedOnlinePin.c_str());

    if (enqueueNetRequest(req, 0)) {
      g_activeReqId = req.reqId;
      g_activeReqType = NET_VERIFY_PIN;
      g_pendingPinForCache = submittedOnlinePin;
      g_waitingNetAuth = true;
      g_waitingNetStartMs = millis();
      setOpMessage("KIEM TRA PIN", "Vui long cho...");
    } else {
      handleOfflinePinCheck(submittedOnlinePin);
    }
  }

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
  handleRfidScan(now);
  vTaskDelay(pdMS_TO_TICKS(5));
}