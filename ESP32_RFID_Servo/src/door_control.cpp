// src/door_control.cpp - Module Điều khiển Cửa Tự động bằng Servo (FreeRTOS - Core 1)
// Chịu trách nhiệm:
//   1. Nhận lệnh Mở / Đóng / Mở giữ sự cố / Chỉnh góc thủ công an toàn đa luồng qua spinlock doorMux.
//   2. Chạy máy trạng thái (State Machine) trong doorTask() để xoay Servo mượt từng 1 độ/bước.
//   3. Tự đếm ngược OPEN_TIME rồi đóng cửa lại mà không chặn vòng lặp quét RFID / bàn phím / mạng.

#include "door_control.h"
#include "config.h"

#include <ESP32Servo.h>
#include <freertos/FreeRTOS.h>
#include <freertos/task.h>

// ===== ĐỐI TƯỢNG SERVO & KHÓA ĐỒNG BỘ ĐA LUỒNG =====
static Servo doorServo;
static portMUX_TYPE doorMux = portMUX_INITIALIZER_UNLOCKED; // Spinlock bảo vệ biến dùng chung giữa các Task

// ===== BIẾN TRẠNG THÁI & CỜ LỆNH CHIA SẺ (CHỈ TRUY CẬP TRONG CRITICAL SECTION) =====
static volatile DoorState g_doorState = DOOR_IDLE;           // Trạng thái hiện tại của cửa
static volatile unsigned long g_doorOpenDeadlineMs = 0;      // Mốc thời gian millis() sẽ bắt đầu tự đóng cửa
static volatile bool g_doorTrigger = false;                  // Cờ kích hoạt mở cửa (RFID / PIN / NFC / Web OPEN)
static volatile bool g_doorCloseTrigger = false;             // Đóng cửa tức thì bằng phím D hoặc từ Web / Khóa cứng / Giới nghiêm
static volatile bool g_doorHoldOpen = false;                 // Giữ mở liên tục khi Quản lý bật chế độ sự cố
static volatile bool g_manualMoveReq = false;                // Cờ yêu cầu xoay góc thủ công qua Serial (debug)
static volatile int g_manualTargetAngle = ANGLE_CLOSE;       // Góc đích khi xoay thủ công (0..180 độ)

// =========================================================================
// ===== CÁC HÀM NHẬN LỆNH TỪ BÊN NGOÀI (MAIN / KEYPAD / NET) ==============
// =========================================================================

// Kích hoạt mở cửa bình thường (nếu đang mở sẵn thì gia hạn thêm OPEN_TIME)
void triggerOpenDoor() {
  taskENTER_CRITICAL(&doorMux);
  g_doorTrigger = true;
  g_doorCloseTrigger = false; // Hủy lệnh đóng đang chờ (nếu có)
  g_manualMoveReq = false;
  taskEXIT_CRITICAL(&doorMux);
}

// Bật (hold = true) hoặc tắt (hold = false) chế độ Mở giữ sự cố từ Quản lý
void triggerHoldOpenDoor(bool hold) {
  taskENTER_CRITICAL(&doorMux);
  g_doorHoldOpen = hold;
  if (hold) {
    // Bật mở giữ -> hủy các lệnh đóng / chỉnh tay
    g_doorCloseTrigger = false;
    g_manualMoveReq = false;
  } else {
    // Tắt mở giữ -> hủy cờ mở thường và tự đóng cửa nếu cửa đang mở hoặc đang mở giữ
    g_doorTrigger = false;
    if (g_doorState == DOOR_OPEN_HOLD || g_doorState == DOOR_OPEN || g_doorState == DOOR_OPENING) {
      g_doorCloseTrigger = true;
    }
  }
  taskEXIT_CRITICAL(&doorMux);
}

// Yêu cầu đóng cửa tức thì.
// - forceExitHold = true : ép thoát luôn chế độ Mở giữ sự cố (dùng cho Web CLOSE / Khóa cứng).
// - forceExitHold = false: tôn trọng chế độ Mở giữ (dùng cho phím D hoặc tự đóng khi vào Giờ giới nghiêm).
// Trả về true nếu lệnh đóng được chấp nhận (cửa đang mở/đang xoay mở).
bool triggerCloseDoor(bool forceExitHold) {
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

// =========================================================================
// ===== CÁC HÀM ĐỌC TRẠNG THÁI CỬA AN TOÀN ĐA LUỒNG =======================
// =========================================================================

// Đọc nhanh trạng thái cửa (dùng khi Core 0 gửi query ?door=... lên Backend)
DoorState getDoorState() {
  taskENTER_CRITICAL(&doorMux);
  DoorState st = g_doorState;
  taskEXIT_CRITICAL(&doorMux);
  return st;
}

// Đọc đồng thời trạng thái + mốc đếm ngược trong cùng 1 critical section (dùng cho LCD đếm giây chính xác)
void getDoorSnapshot(DoorState &outState, unsigned long &outDeadlineMs) {
  taskENTER_CRITICAL(&doorMux);
  outState = g_doorState;
  outDeadlineMs = g_doorOpenDeadlineMs;
  taskEXIT_CRITICAL(&doorMux);
}

// Chuyển enum DoorState sang chuỗi gửi lên query string của API GET /lenh-ghi
const char* doorStateToQueryStr(DoorState st) {
  switch (st) {
    case DOOR_OPEN:      return "OPEN";
    case DOOR_OPEN_HOLD: return "OPEN_HOLD";
    case DOOR_OPENING:   return "OPENING";
    case DOOR_CLOSING:   return "CLOSING";
    default:             return "CLOSED";
  }
}

#if ENABLE_DEBUG_SERIAL
// Chỉnh góc Servo thủ công qua Serial (lệnh g:<góc>) để căn chỉnh cơ khí khi cửa đang đóng yên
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

// =========================================================================
// ===== TIẾN TRÌNH ĐIỀU KHIỂN SERVO ĐỘC LẬP (STATE MACHINE - CORE 1) ======
// =========================================================================
static void doorTask(void *pvParameters) {
  (void)pvParameters;
  int currentAngle = ANGLE_CLOSE;       // Góc hiện tại của trục Servo
  DoorState localState = DOOR_IDLE;     // Bản sao cục bộ trạng thái cửa để xử lý nhanh trong vòng lặp
  unsigned long openDeadlineMs = 0;     // Mốc thời gian hết hạn giữ mở cửa

  for (;;) {
    bool triggered = false;
    bool closeTriggered = false;
    bool holdOpen = false;
    bool manualReq = false;
    int manualTarget = ANGLE_CLOSE;

    // 1. Lấy ảnh chụp (snapshot) các cờ lệnh từ biến dùng chung và xóa cờ kích hoạt một lần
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

    // 2. Chuyển trạng thái theo thứ tự ưu tiên: Mở giữ sự cố > Đóng tức thì > Mở bình thường
    if (holdOpen) {
      // [ƯU TIÊN 1] Mở giữ khẩn cấp: nếu cửa đang đóng/đang xoay đóng thì đảo sang mở;
      // nếu cửa đang ở trạng thái mở có đếm ngược thì chuyển thẳng sang mở giữ (xóa deadline)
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
      // [ƯU TIÊN 2] Nhận lệnh đóng tức thì HOẶC vừa tắt chế độ Mở giữ -> xoay đóng ngay
      if (localState == DOOR_OPEN || localState == DOOR_OPENING || localState == DOOR_OPEN_HOLD) {
        localState = DOOR_CLOSING;
        openDeadlineMs = 0;
        taskENTER_CRITICAL(&doorMux);
        g_doorState = DOOR_CLOSING;
        g_doorOpenDeadlineMs = 0;
        taskEXIT_CRITICAL(&doorMux);
      }
    } else if (triggered) {
      // [ƯU TIÊN 3] Lệnh mở cửa thông thường:
      // - Nếu cửa đang mở sẵn -> chỉ gia hạn lại thêm OPEN_TIME
      // - Nếu cửa đang đóng / đang xoay đóng -> chuyển sang xoay mở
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

    // 3. Thực thi từng bước điều khiển Servo theo trạng thái hiện hành
    if (localState == DOOR_OPENING) {
      // Nhích từng 1 độ về góc ANGLE_OPEN để cửa mở êm, hạn chế sụt áp nguồn
      if (currentAngle != ANGLE_OPEN) {
        currentAngle += (ANGLE_OPEN > currentAngle) ? 1 : -1;
        doorServo.write(currentAngle);
      } else if (holdOpen) {
        // Đã mở hết và đang bật Mở giữ -> giữ nguyên không tự đóng
        localState = DOOR_OPEN_HOLD;
        openDeadlineMs = 0;
        taskENTER_CRITICAL(&doorMux);
        g_doorState = DOOR_OPEN_HOLD;
        g_doorOpenDeadlineMs = 0;
        taskEXIT_CRITICAL(&doorMux);
      } else {
        // Đã mở hết -> bắt đầu đếm ngược OPEN_TIME để tự động đóng
        localState = DOOR_OPEN;
        openDeadlineMs = millis() + OPEN_TIME;
        taskENTER_CRITICAL(&doorMux);
        g_doorState = DOOR_OPEN;
        g_doorOpenDeadlineMs = openDeadlineMs;
        taskEXIT_CRITICAL(&doorMux);
      }
    } else if (localState == DOOR_OPEN) {
      // Đếm ngược thời gian mở cửa (ép kiểu long để an toàn khi millis() tràn sau ~49 ngày)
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
      // Nhích từng 1 độ ngược về góc đóng ANGLE_CLOSE
      if (currentAngle != ANGLE_CLOSE) {
        currentAngle += (ANGLE_CLOSE > currentAngle) ? 1 : -1;
        doorServo.write(currentAngle);
      } else {
        // Đã đóng kín hoàn toàn -> quay về trạng thái nghỉ DOOR_IDLE
        localState = DOOR_IDLE;
        taskENTER_CRITICAL(&doorMux);
        g_doorState = DOOR_IDLE;
        g_doorOpenDeadlineMs = 0;
        taskEXIT_CRITICAL(&doorMux);
      }
    } else if (manualReq) {
      // Chế độ xoay thử góc thủ công qua Serial (chỉ chạy khi cửa đang ở DOOR_IDLE)
      if (currentAngle != manualTarget) {
        currentAngle += (manualTarget > currentAngle) ? 1 : -1;
        doorServo.write(currentAngle);
      } else {
        taskENTER_CRITICAL(&doorMux);
        g_manualMoveReq = false;
        taskEXIT_CRITICAL(&doorMux);
      }
    }

    // Nhường CPU và kiểm soát tốc độ xoay Servo (STEP_DELAY_MS ms cho mỗi 1 độ)
    vTaskDelay(pdMS_TO_TICKS(STEP_DELAY_MS));
  }
}

// Khởi tạo PWM 50Hz (dải xung 600–2400us cho Servo 180 độ), đưa cửa về góc đóng và chạy DoorTask trên Core 1
void initDoorControl() {
  doorServo.setPeriodHertz(50);
  doorServo.attach(SERVO_PIN, 600, 2400);
  doorServo.write(ANGLE_CLOSE);
  xTaskCreatePinnedToCore(doorTask, "DoorTask", 3072, NULL, 2, NULL, 1);
}