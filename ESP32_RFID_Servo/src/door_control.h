#pragma once
#include <Arduino.h>
#include "app_types.h"
#include "config.h"

void initDoorControl();
void triggerOpenDoor();
void triggerHoldOpenDoor(bool hold);
bool triggerCloseDoor(bool forceExitHold = false);

DoorState getDoorState();
void getDoorSnapshot(DoorState &outState, unsigned long &outDeadlineMs);
const char* doorStateToQueryStr(DoorState st);

#if ENABLE_DEBUG_SERIAL
void requestManualAngle(int angle);
#endif
