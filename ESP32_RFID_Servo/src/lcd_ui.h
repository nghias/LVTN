#pragma once
#include <Arduino.h>

void initLcdUi();

void setOpMessage(const String &l1, const String &l2);
void clearOpMessage();
void showToast(const String &l1, const String &l2, unsigned long durationMs);
void clearToast();

void syncWriteModeToDisplay(bool active, unsigned long startMs);
void syncPinStateToDisplay(bool active, int len, unsigned long lockUntil);
void syncCardLockToDisplay(unsigned long lockUntil);
void syncGatePolicyToDisplay(uint8_t mode, bool curfewAct, int16_t curfewEnd);

bool isPinTyping();
