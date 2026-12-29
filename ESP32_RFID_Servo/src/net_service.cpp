#include "net_service.h"
#include "config.h"
#include "secrets.h"
#include "door_control.h"
#include "lcd_ui.h"
#include "security_nvs.h"

#include <WiFi.h>
#include <WiFiMulti.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>
#include <time.h>
#include <freertos/task.h>

static QueueHandle_t netReqQueue = NULL;
static QueueHandle_t netRespQueue = NULL;

static WiFiMulti wifiMulti;
static WiFiClientSecure g_tlsClient;
static HTTPClient g_http;

static volatile bool g_netWifiConnected = false;
volatile bool g_localWriteBlockPoll = false;
volatile bool g_waitingNetAuth = false;

static uint32_t g_nextReqId = 1;

// ===== BỘ ĐỆM VÒNG LƯU LOG OFFLINE (TỰ ĐẨY BÙ KHI CÓ MẠNG) =====
static OfflineLogItem g_offlineLogs[MAX_OFFLINE_LOGS];
static int g_offlineLogHead = 0;
static int g_offlineLogCount = 0;
static unsigned long g_lastOfflineLogFlushMs = 0;
static unsigned long g_lastBlockLogMs = 0;

bool isWifiConnected() {
  return g_netWifiConnected;
}

int getOfflineLogCount() {
  return g_offlineLogCount;
}

uint32_t allocReqId() {
  uint32_t id = g_nextReqId++;
  if (id == 0) id = g_nextReqId++;
  return id;
}

bool enqueueNetRequest(const NetRequest &req, TickType_t waitTicks) {
  if (netReqQueue == NULL) return false;
  return (xQueueSend(netReqQueue, &req, waitTicks) == pdTRUE);
}

bool receiveNetResponse(NetResponse &outResp, TickType_t waitTicks) {
  if (netRespQueue == NULL) return false;
  return (xQueueReceive(netRespQueue, &outResp, waitTicks) == pdTRUE);
}

// ===== KEEP-ALIVE HTTPS TRÊN CORE 0 =====
static void resetHttpsConnection() {
  g_http.setReuse(false);
  g_http.end();
  g_tlsClient.stop();
  g_http.setReuse(true);
}

static int performHttpsPost(const String &endpoint, const String &payload, String &outBody, uint16_t timeoutMs = 8000) {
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
#else
      (void)t0;
#endif
      return httpCode;
    }

#if ENABLE_DEBUG_SERIAL
    Serial.printf("[HTTPS POST %s] Attempt %d failed: %d (%s) after %lu ms\n",
                  endpoint.c_str(), attempt + 1, httpCode, g_http.errorToString(httpCode).c_str(), millis() - t0);
#endif

    resetHttpsConnection();

    if (WiFi.status() != WL_CONNECTED) return -1;
    vTaskDelay(pdMS_TO_TICKS(40));
  }
  return -1;
}

static int performHttpsGet(const String &endpoint, String &outBody, uint16_t timeoutMs = 3200) {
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

static void processNetRequest(const NetRequest &req) {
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

static void runPollFromNetTask() {
  DoorState dState = getDoorState();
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

static void netTask(void *pvParameters) {
  (void)pvParameters;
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
      if (uxQueueMessagesWaiting(netReqQueue) > 0) continue;
      if (millis() - lastPollMs > POLL_INTERVAL_MS - 600) {
        lastPollMs = millis() - (POLL_INTERVAL_MS - 600);
      }
      continue;
    }

    // Poll định kỳ giữ kết nối TLS luôn ấm & nhận lệnh từ xa / giờ giới nghiêm
    if (connected && !isPinTyping() && !g_waitingNetAuth &&
        uxQueueMessagesWaiting(netReqQueue) == 0 &&
        (millis() - lastPollMs >= POLL_INTERVAL_MS)) {
      lastPollMs = millis();
      runPollFromNetTask();
    }
  }
}

void initNetService() {
  netReqQueue  = xQueueCreate(8, sizeof(NetRequest));
  netRespQueue = xQueueCreate(10, sizeof(NetResponse));
  xTaskCreatePinnedToCore(netTask, "NetTask", 12288, NULL, 1, NULL, 0);
}

// ===== ĐẨY CẢNH BÁO & LOG OFFLINE KHÔNG CHẶN SANG CORE 0 =====
void enqueueSecurityAlert(
  const char* alertType,
  int soLanSai,
  int khoaTrongGiay,
  const char* detail
) {
  if (netReqQueue == NULL) return;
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
  if (!g_netWifiConnected || g_offlineLogCount == 0 || g_waitingNetAuth || netReqQueue == NULL) return;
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
