#pragma once
#include <Arduino.h>

enum CardReadStatus : uint8_t {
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

// ===== TRẠNG THÁI CỬA (SERVO) =====
enum DoorState : uint8_t {
  DOOR_IDLE,
  DOOR_OPENING,
  DOOR_OPEN,
  DOOR_OPEN_HOLD,
  DOOR_CLOSING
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

struct OfflineLogItem {
  char method[24];
  char result[16];
  char detail[80];
  int64_t epochSec;
};
