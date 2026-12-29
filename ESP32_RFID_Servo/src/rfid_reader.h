#pragma once
#include <Arduino.h>
#include "app_types.h"

void initRfidReader();
bool rfidDetectCard(String &outUid);
void rfidHaltCard();
bool writeSecretToCard(const String &secret);
CardReadStatus readSecretFromCardWithRetry(String &outSecret, int maxAttempts = 3);
