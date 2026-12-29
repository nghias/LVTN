#pragma once
#include <Arduino.h>
#include "app_types.h"

// Cấu hình chế độ cổng & khung giờ giới nghiêm (lưu bền trong NVS)
extern uint8_t g_gateMode;
extern bool g_curfewEnabled;
extern int16_t g_curfewStartMin;
extern int16_t g_curfewEndMin;

extern volatile bool g_hasOfflinePin;
extern volatile uint8_t g_sharedGateMode;
extern volatile bool g_sharedCurfewActive;

// Tiện ích chuỗi & thời gian Việt Nam (UTC+7)
String formatCountdownMMSS(unsigned long remainMs);
String formatMinutesHHMM(int totalMin);
int parseHHMMToMinutes(const char* str, int fallbackMin);
bool getVietnamHourMin(int &outHour, int &outMin);
void syncClockFromServer(int64_t serverEpoch);
bool isCurfewActiveNow();
void maskUidSafe(const char* uid, char* out, size_t outSize);
void copySafeStr(char* dst, size_t dstSize, const char* src);

// Băm HMAC-SHA256 & lưu trữ NVS
String computePinHash(const String &pin);
bool constantTimeHexEqual(const String &a, const String &b);
void loadSecurityPrefsFromNvs();
void saveOfflinePinHash(const String &newHash);
void clearOfflinePinHash();
bool verifyOfflinePin(const String &pin);
void saveGatePolicyToNvs(uint8_t mode, bool cfEn, int16_t cfStart, int16_t cfEnd);
