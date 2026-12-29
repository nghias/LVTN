#pragma once
#include <Arduino.h>

// Nên thêm "include/secrets.h" vào .gitignore để không đẩy mật khẩu Wi-Fi & DEVICE_KEY lên Git.

// Có thể ghi đè MA_KHU từ platformio.ini bằng build_flags = -D MA_KHU=2
#ifndef MA_KHU
#define MA_KHU 1   // Cơ sở 1 (đổi thành 2 nếu nạp cho Cơ sở 2)
#endif

#define SERVER_URL          "https://lvtn-mvac.onrender.com/api/the-ra-vao/iot"
#define DEVICE_KEY          "9xK4mP_2vQ8nL-5wR7zT1cB_6jF3hY-0dS9gA4uE2xM8pV6n"

// Mật khẩu dự phòng khởi tạo lần đầu (chỉ dùng nếu NVS chưa từng lưu mã từ Server).
#define DEFAULT_OFFLINE_PIN ""

struct WifiCredential {
  const char* ssid;
  const char* pass;
};

static const WifiCredential WIFI_LIST[] __attribute__((unused)) = {
  {"TiBC",            "1234567890"},
  {"Wasington DC",    "123456789"},
  {"Thanh_Nhan_2.4G", "13052004"},
  {"STU_2",           "stu.edu.vn"},
  {"STU_1",           "stu.edu.vn"},
  {"STU_5G",          "stu.edu.vn"}
};

static const int WIFI_COUNT __attribute__((unused)) = sizeof(WIFI_LIST) / sizeof(WIFI_LIST[0]);
