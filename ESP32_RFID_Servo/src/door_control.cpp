#include "door_control.h"
#include "config.h"

#include <ESP32Servo.h>
#include <freertos/FreeRTOS.h>
#include <freertos/task.h>

static Servo doorServo;
static portMUX_TYPE doorMux = portMUX_INITIALIZER_UNLOCKED;

static volatile DoorState g_doorState = DOOR_IDLE;
static volatile unsigned long g_doorOpenDeadlineMs = 0;
static volatile bool g_doorTrigger = false;
static volatile bool g_doorCloseTrigger = false; // Đóng cửa tức thì bằng phím D hoặc từ Web
static volatile bool g_doorHoldOpen = false;     // Giữ mở liên tục khi Quản lý bật sự cố
static volatile bool g_manualMoveReq = false;
static volatile int g_manualTargetAngle = ANGLE_CLOSE;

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

DoorState getDoorState() {
  taskENTER_CRITICAL(&doorMux);
  DoorState st = g_doorState;
  taskEXIT_CRITICAL(&doorMux);
  return st;
}

void getDoorSnapshot(DoorState &outState, unsigned long &outDeadlineMs) {
  taskENTER_CRITICAL(&doorMux);
  outState = g_doorState;
  outDeadlineMs = g_doorOpenDeadlineMs;
  taskEXIT_CRITICAL(&doorMux);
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

static void doorTask(void *pvParameters) {
  (void)pvParameters;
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

void initDoorControl() {
  doorServo.setPeriodHertz(50);
  doorServo.attach(SERVO_PIN, 600, 2400);
  doorServo.write(ANGLE_CLOSE);
  xTaskCreatePinnedToCore(doorTask, "DoorTask", 3072, NULL, 2, NULL, 1);
}
