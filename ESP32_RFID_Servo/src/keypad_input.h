#pragma once
#include <Arduino.h>

void initKeypadInput();

// Quét phím và xử lý sự kiện.
// Trả về true nếu người dùng vừa bấm '#' đủ 6 số ở chế độ Online (PIN trả ra outSubmittedOnlinePin).
bool handleKeypadInput(bool isWriteMode, String &outSubmittedOnlinePin);

void clearPinBuffer();
void handleOfflinePinCheck(const String &pin);
void onOnlinePinAccepted();
void onOnlinePinRejected();
void unlockKeypadLock();
bool takePendingOfflinePinLockAlert();
