#pragma once
#include <Arduino.h>
#include <freertos/FreeRTOS.h>
#include <freertos/queue.h>
#include "app_types.h"

extern volatile bool g_localWriteBlockPoll;
extern volatile bool g_waitingNetAuth;

void initNetService();
bool isWifiConnected();
int getOfflineLogCount();

uint32_t allocReqId();
bool enqueueNetRequest(const NetRequest &req, TickType_t waitTicks = 0);
bool receiveNetResponse(NetResponse &outResp, TickType_t waitTicks = 0);

void enqueueSecurityAlert(
  const char* alertType,
  int soLanSai,
  int khoaTrongGiay,
  const char* detail
);
void pushOfflineAccessLog(const char* method, const char* result, const char* detail);
void flushOfflineAccessLogs();
void recordBlockedAttemptIfAllowed(const char* method, const char* detail);
