// src/net_service.cpp - Module Giao tiếp Mạng Wi-Fi & HTTPS Keep-Alive trên Core 0
// Chịu trách nhiệm:
//   1. Giữ kết nối Wi-Fi (WiFiMulti) và đồng bộ giờ chuẩn UTC qua NTP.
//   2. Thực thi toàn bộ lệnh HTTPS POST/GET lên Backend Render (kèm header x-device-key).
//   3. Poll định kỳ (GET /lenh-ghi) để nhận lệnh Mở/Đóng từ xa, Khóa cứng, Mở giữ, Giới nghiêm, NFC, Ghi thẻ.
//   4. Lưu đệm vòng (Ring Buffer) các log Offline khi mất mạng và tự động đẩy bù khi có Wi-Fi lại.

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

// ===== HÀNG ĐỢI FREERTOS GIAO TIẾP GIỮA CORE 1 (main.cpp) <-> CORE 0 (netTask) =====
static QueueHandle_t netReqQueue = NULL;   // Core 1 đẩy yêu cầu gửi lên Backend (POST)
static QueueHandle_t netRespQueue = NULL;  // Core 0 trả kết quả & lệnh từ Backend về Core 1

// ===== ĐỐI TƯỢNG MẠNG & TLS KEEP-ALIVE (CHỈ DÙNG TRONG CORE 0) =====
static WiFiMulti wifiMulti;
static WiFiClientSecure g_tlsClient;
static HTTPClient g_http;

// ===== CỜ TRẠNG THÁI CHIA SẺ ĐA LUỒNG =====
static volatile bool g_netWifiConnected = false; // Trạng thái kết nối Wi-Fi hiện tại
volatile bool g_localWriteBlockPoll = false;     // Khóa poll ghi thẻ từ Web khi đang ghi thủ công qua Serial
volatile bool g_waitingNetAuth = false;          // Đang chờ phản hồi xác thực thẻ/PIN -> tạm dừng poll nền

static uint32_t g_nextReqId = 1;                 // ID tự tăng để khớp đúng Request <-> Response (chống phản hồi trễ)

// ===== BỘ ĐỆM VÒNG LƯU LOG OFFLINE (TỰ ĐẨY BÙ KHI CÓ MẠNG) =====
static OfflineLogItem g_offlineLogs[MAX_OFFLINE_LOGS];
static int g_offlineLogHead = 0;                 // Vị trí bản ghi cũ nhất cần đẩy đi trước (FIFO)
static int g_offlineLogCount = 0;                // Số bản ghi đang chờ đồng bộ
static unsigned long g_lastOfflineLogFlushMs = 0;// Mốc thời gian đẩy log bù gần nhất (giãn cách 1.5s/lần)
static unsigned long g_lastBlockLogMs = 0;       // Chống spam ghi log liên tục khi người dùng cố quẹt/bấm lúc bị khóa

bool isWifiConnected() {
  return g_netWifiConnected;
}

int getOfflineLogCount() {
  return g_offlineLogCount;
}

// Cấp phát mã định danh yêu cầu (tránh giá trị 0 vì 0 mang nghĩa "không có yêu cầu đang chờ")
uint32_t allocReqId() {
  uint32_t id = g_nextReqId++;
  if (id == 0) id = g_nextReqId++;
  return id;
}

// Core 1 gọi hàm này để xếp hàng một tác vụ gọi API POST sang Core 0
bool enqueueNetRequest(const NetRequest &req, TickType_t waitTicks) {
  if (netReqQueue == NULL) return false;
  return (xQueueSend(netReqQueue, &req, waitTicks) == pdTRUE);
}

// Core 1 gọi hàm này trong handleNetResponses() để lấy kết quả/lệnh từ Core 0
bool receiveNetResponse(NetResponse &outResp, TickType_t waitTicks) {
  if (netRespQueue == NULL) return false;
  return (xQueueReceive(netRespQueue, &outResp, waitTicks) == pdTRUE);
}

// =========================================================================
// ===== TẦNG GIAO VẬN KEEP-ALIVE HTTPS TRÊN CORE 0 ========================
// =========================================================================

// Đóng cưỡng bức socket TLS cũ bị đứt/treo để lượt gọi sau bắt tay lại từ đầu
static void resetHttpsConnection() {
  g_http.setReuse(false);
  g_http.end();
  g_tlsClient.stop();
  g_http.setReuse(true);
}

// Gửi HTTPS POST lên SERVER_URL + endpoint (tự thử lại tối đa 2 lần nếu socket Keep-Alive cũ bị server đóng)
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

    // Gắn header JSON, khóa xác thực thiết bị IoT và yêu cầu giữ kết nối TCP/TLS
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

    // Gửi lỗi -> reset socket TLS rồi thử lại lần 2
    resetHttpsConnection();

    if (WiFi.status() != WL_CONNECTED) return -1;
    vTaskDelay(pdMS_TO_TICKS(40));
  }
  return -1;
}

// Gửi HTTPS GET lên SERVER_URL + endpoint (chủ yếu dùng cho chu kỳ poll /lenh-ghi)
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

// =========================================================================
// ===== XỬ LÝ TỪNG YÊU CẦU TỪ CORE 1 -> GỌI API POST LÊN BACKEND ==========
// =========================================================================
static void processNetRequest(const NetRequest &req) {
  NetResponse resp;
  memset(&resp, 0, sizeof(resp));
  resp.reqId = req.reqId;

  // -----------------------------------------------------------------------
  // [API 1] POST /quet-the — XÁC THỰC QUẸT THẺ RFID MỞ CỬA
  // -----------------------------------------------------------------------
  if (req.type == NET_VERIFY_CARD) {
    resp.type = RESP_CARD_RESULT;
    resp.statusCode = -1; // Mặc định -1 = lỗi mạng / timeout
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

    // Phân loại mã trạng thái trả về cho main.cpp:
    //   1  : Hợp lệ -> cho mở cửa
    //   2  : Bị chặn do Khóa cứng / Giờ giới nghiêm / Thiếu info -> KHÔNG cộng lỗi sai 3 lần
    //   0  : Thẻ không hợp lệ (sai mã, sai cơ sở, bị khóa, hết HĐ) -> cộng lỗi sai 3 lần khóa 5P
    //  -2  : Lỗi máy chủ (HTTP 5xx hoặc JSON không hợp lệ)
    //  -1  : Mất kết nối mạng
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

  // -----------------------------------------------------------------------
  // [API 2] POST /kiem-tra-mat-khau — XÁC THỰC MÃ PIN 6 SỐ TRÊN BÀN PHÍM
  // -----------------------------------------------------------------------
  } else if (req.type == NET_VERIFY_PIN) {
    resp.type = RESP_PIN_RESULT;
    resp.statusCode = -1; // -1 hoặc -2 sẽ kích hoạt fallback kiểm tra PIN Offline ở main.cpp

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

    // Phân loại mã trạng thái trả về cho main.cpp:
    //   1  : Đúng PIN -> mở cửa & cập nhật hash Offline NVS
    //   2  : Bị chặn do Khóa cứng / Giờ giới nghiêm -> không tính sai PIN
    //   0  : Sai PIN -> tăng đếm sai (đủ 5 lần khóa bàn phím 5P)
    //  -2  : Lỗi máy chủ -> main.cpp fallback sang Offline PIN nếu có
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

  // -----------------------------------------------------------------------
  // [API 3] POST /xac-nhan-ghi — ĐỒNG BỘ PHÔI THẺ MỚI ĐÃ GHI LÊN BACKEND
  // -----------------------------------------------------------------------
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
    // Trả trực tiếp mã HTTP (200 = thành công, 409 = phôi thẻ đã được đăng ký trước đó)
    resp.statusCode = performHttpsPost("/xac-nhan-ghi", payload, body, 8000);
    xQueueSend(netRespQueue, &resp, pdMS_TO_TICKS(100));

  // -----------------------------------------------------------------------
  // [API 4] POST /canh-bao — GỬI CẢNH BÁO AN NINH (SAI THẺ 3 LẦN / SAI PIN 5 LẦN)
  // -----------------------------------------------------------------------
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

  // -----------------------------------------------------------------------
  // [API 5] POST /nhat-ky-offline — ĐẨY BÙ LỊCH SỬ MỞ CỬA / BỊ CHẶN LÚC OFFLINE
  // -----------------------------------------------------------------------
  } else if (req.type == NET_SEND_ACCESS_LOG) {
    JsonDocument reqDoc;
    reqDoc["maKhu"]         = MA_KHU;
    reqDoc["phuongThuc"]    = req.alertType;
    reqDoc["ketQua"]        = req.logResult;
    reqDoc["chiTiet"]       = req.alertDetail;
    if (req.eventEpoch >= MIN_VALID_EPOCH) {
      reqDoc["thoiGianEpoch"] = req.eventEpoch; // Giữ nguyên mốc giờ thực tế lúc sự kiện xảy ra
    }
    String payload;
    serializeJson(reqDoc, payload);

    String body;
    performHttpsPost("/nhat-ky-offline", payload, body, 5000);
  }
}

// =========================================================================
// ===== [API 6] GET /lenh-ghi — POLL ĐỊNH KỲ BÁO TRẠNG THÁI & NHẬN LỆNH ===
// =========================================================================
static void runPollFromNetTask() {
  // Gửi kèm trạng thái cửa hiện tại (OPEN/CLOSED/OPEN_HOLD/...) và cờ giới nghiêm lên Web giám sát
  DoorState dState = getDoorState();
  String endpoint = "/lenh-ghi?maKhu=" + String(MA_KHU)
                  + "&door=" + String(doorStateToQueryStr(dState))
                  + "&curfew=" + String(g_sharedCurfewActive ? 1 : 0);

  String body;
  int httpCode = performHttpsGet(endpoint, body, 3200);
  if (httpCode != 200) return;

  JsonDocument resDoc;
  if (deserializeJson(resDoc, body) != DeserializationError::Ok) return;

  // [0] ĐỒNG BỘ MÃ BĂM PIN OFFLINE: Backend gửi pinHash (HMAC-SHA256 64 ký tự) khi Chủ trọ đổi mật khẩu
  const char* remotePinHash = resDoc["pinHash"] | "";
  if (strlen(remotePinHash) == 64) {
    NetResponse resp;
    memset(&resp, 0, sizeof(resp));
    resp.type = RESP_SYNC_PIN_HASH;
    copySafeStr(resp.pinHash, sizeof(resp.pinHash), remotePinHash);
    xQueueSend(netRespQueue, &resp, pdMS_TO_TICKS(30));
  }

  // [1] ĐỒNG BỘ CHÍNH SÁCH CỔNG: Giờ máy chủ + Chế độ (LOCKED / OPEN_HOLD / NORMAL) + Khung giờ giới nghiêm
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
        resp.gateMode = GATE_LOCKED;         // Khóa cứng cổng
      } else if (strcmp(modeStr, "OPEN_HOLD") == 0) {
        resp.gateMode = GATE_OPEN_HOLD;      // Mở giữ sự cố
      } else if (strcmp(modeStr, "NORMAL") == 0) {
        resp.gateMode = GATE_NORMAL;         // Bình thường
      } else if (resDoc["hardLock"].is<bool>()) {
        resp.gateMode = (resDoc["hardLock"] | false) ? GATE_LOCKED : GATE_NORMAL;
      } else {
        resp.gateMode = GATE_NORMAL;
      }
    }

    if (hasCurfewObj) {
      resp.hasCurfew = true;
      resp.curfewEnabled = curfewObj["enabled"] | false;
      // Hỗ trợ cả dạng số phút trong ngày (startMin/endMin) lẫn chuỗi "HH:MM" (startTime/endTime)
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

  // [2] LỆNH MỞ / ĐÓNG CỬA TỪ XA TỪ WEB QUẢN LÝ & CHỦ TRỌ (action = "OPEN" | "CLOSE", bypassLock = true)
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

  // [3] LỆNH MỞ CỬA TỪ QUÉT THẺ NFC BẰNG ĐIỆN THOẠI (openDoor = true)
  bool remoteOpen = resDoc["openDoor"] | false;
  if (remoteOpen) {
    NetResponse resp;
    memset(&resp, 0, sizeof(resp));
    resp.type = RESP_REMOTE_OPEN;
    copySafeStr(resp.label, sizeof(resp.label), resDoc["tenPhong"] | "NFC");
    resp.bypassLock = resDoc["bypassLock"] | false;
    xQueueSend(netRespQueue, &resp, pdMS_TO_TICKS(50));
  }

  // [4] LỆNH BẬT / HỦY PHIÊN GHI PHÔI THẺ RFID MỚI TỪ WEB (hasJob = true/false)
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

// =========================================================================
// ===== TIẾN TRÌNH MẠNG CHUYÊN BIỆT CHẠY ĐỘC LẬP TRÊN CORE 0 ==============
// =========================================================================
static void netTask(void *pvParameters) {
  (void)pvParameters;
  // Cấu hình TLS không kiểm tra CA tĩnh, bật TCP_NODELAY và Keep-Alive để phản hồi nhanh
  g_tlsClient.setInsecure();
  g_tlsClient.setTimeout(8);
  g_tlsClient.setNoDelay(true);
  g_tlsClient.setHandshakeTimeout(6);
  g_http.setReuse(true);

  WiFi.mode(WIFI_STA);
  WiFi.setSleep(false);
  WiFi.setTxPower(WIFI_POWER_17dBm); // Tối ưu độ ổn định gói tin HTTPS, tránh rớt gói gây trễ

  // Nạp danh sách Wi-Fi dự phòng (tự động chọn mạng có sóng mạnh nhất)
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

    // 1. Theo dõi sự kiện vừa có Wi-Fi / vừa mất Wi-Fi
    if (connected && !prevConnected) {
      prevConnected = true;
      if (!ntpStarted) {
        ntpStarted = true;
        // Đồng bộ UTC chuẩn qua NTP (khi tính giờ VN luôn cộng +7h -> không phụ thuộc chuỗi TZ)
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
        resetHttpsConnection(); // Xả socket chết khi rớt mạng
      }
      if (millis() - lastWifiTryMs >= WIFI_RETRY_MS) {
        lastWifiTryMs = millis();
        wifiMulti.run(3500);    // Tự động dò kết nối lại định kỳ
      }
    }

    // 2. Ưu tiên cao nhất: xử lý ngay lập tức tác vụ quẹt thẻ / nhập PIN / ghi thẻ (độ trễ hàng đợi <= 10ms)
    NetRequest req;
    if (xQueueReceive(netReqQueue, &req, pdMS_TO_TICKS(10)) == pdTRUE) {
      processNetRequest(req);
      if (uxQueueMessagesWaiting(netReqQueue) > 0) continue;
      // Giãn nhẹ lịch poll sau khi vừa POST để tránh 2 request liên tiếp quá sát nhau
      if (millis() - lastPollMs > POLL_INTERVAL_MS - 600) {
        lastPollMs = millis() - (POLL_INTERVAL_MS - 600);
      }
      continue;
    }

    // 3. Poll định kỳ (GET /lenh-ghi): chỉ chạy khi rảnh (không đang gõ PIN, không đang chờ auth)
    //    Vừa nhận lệnh từ xa / giờ giới nghiêm, vừa giữ kết nối TLS luôn ấm
    if (connected && !isPinTyping() && !g_waitingNetAuth &&
        uxQueueMessagesWaiting(netReqQueue) == 0 &&
        (millis() - lastPollMs >= POLL_INTERVAL_MS)) {
      lastPollMs = millis();
      runPollFromNetTask();
    }
  }
}

// Khởi tạo 2 hàng đợi FreeRTOS và chạy netTask trên Core 0 (12KB stack cho TLS ổn định)
void initNetService() {
  netReqQueue  = xQueueCreate(8, sizeof(NetRequest));
  netRespQueue = xQueueCreate(10, sizeof(NetResponse));
  xTaskCreatePinnedToCore(netTask, "NetTask", 12288, NULL, 1, NULL, 0);
}

// =========================================================================
// ===== HÀM TIỆN ÍCH CHO CORE 1 ĐẨY CẢNH BÁO & LOG OFFLINE KHÔNG CHẶN =====
// =========================================================================

// Đẩy sự kiện cảnh báo an ninh (sai thẻ 3 lần / sai PIN 5 lần) vào hàng đợi -> Core 0 gọi POST /canh-bao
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

// Ghi nhận 1 dòng nhật ký cục bộ: có mạng thì đẩy thẳng sang POST /nhat-ky-offline, mất mạng thì lưu Ring Buffer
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

  // Nếu mất mạng hoặc hàng đợi bận -> lưu vào bộ đệm vòng (đầy thì ghi đè bản ghi cũ nhất)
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

// Gọi trong loop() của main.cpp: lần lượt đẩy bù từng log trong Ring Buffer lên POST /nhat-ky-offline mỗi 1.5s khi có mạng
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

// Ghi log các lần cố mở cửa khi đang Khóa cứng / Giới nghiêm (có chống spam theo BLOCK_LOG_COOLDOWN)
void recordBlockedAttemptIfAllowed(const char* method, const char* detail) {
  unsigned long now = millis();
  if (now - g_lastBlockLogMs < BLOCK_LOG_COOLDOWN) return;
  g_lastBlockLogMs = now;
  pushOfflineAccessLog(method, "ThatBai", detail);
}