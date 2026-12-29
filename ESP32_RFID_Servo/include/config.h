#pragma once
#include <Arduino.h>

// ===== CHẾ ĐỘ BẢO MẬT SERIAL =====
// Đặt 1 tạm thời khi cần đo tốc độ quét thẻ [PERF] hoặc test lệnh qua Serial.
// Đổi lại 0 khi triển khai thực tế tại cổng (khóa lệnh USB debug, ẩn log nhạy cảm).
#ifndef ENABLE_DEBUG_SERIAL
#define ENABLE_DEBUG_SERIAL 0
#endif

// ===== CẤU HÌNH CHÂN KẾT NỐI (SƠ ĐỒ GOM CỤM 4 VÙNG) =====
// Vùng 1 - Màn hình LCD 1602 I2C (2 chân trên phải):
#define I2C_SDA   23    // D23/G23 -> SDA của LCD 1602 I2C
#define I2C_SCL   22    // D22/G22 -> SCL của LCD 1602 I2C

// Vùng 2 - Đầu đọc thẻ RFID-RC522 (5 chân liền nhau giữa phải):
#define SS_PIN    21    // D21/G21 -> SDA (SS) của RC522
#define SPI_SCK   19    // D19/G19 -> SCK của RC522
#define SPI_MOSI  18    // D18/G18 -> MOSI của RC522
#define SPI_MISO  5     // D5/G5   -> MISO của RC522
#define RST_PIN   17    // D17/G17 -> RST của RC522

// Vùng 4 - Servo MG90S (1 chân đáy trái):
#define SERVO_PIN 13    // D13/G13 -> Tín hiệu Servo MG90S 180°

// ===== CẤU HÌNH MÀN HÌNH LCD 1602 I2C (PCF8574) & TỰ PHỤC HỒI =====
#define LCD_ADDR            0x27    // Đổi thành 0x3F nếu màn hình sáng đèn nhưng không hiện chữ
#define LCD_COLS            16
#define LCD_ROWS            2
#define UI_REFRESH_MS       100     // Cập nhật hiển thị 10 lần/giây (chỉ ghi khi nội dung đổi)
#define I2C_CLOCK_HZ        50000   // 50kHz chống nhiễu tốt khi chạm dây / Servo quay
#define I2C_TIMEOUT_MS      50      // Tránh treo I2C nếu chập hoặc tuột dây SDA/SCL
#define LCD_RESYNC_MS       4000    // Tự đồng bộ 4-bit không nháy mỗi 4 giây để tự sửa loạn chữ
#define LCD_BUS_RECOVER_MS  500     // Thử phục hồi bus I2C mỗi 0.5 giây khi mất nguồn màn hình

// Bit điều khiển chuẩn mạch chuyển I2C PCF8574 -> HD44780
#define LCD_BIT_RS          0x01
#define LCD_BIT_RW          0x02
#define LCD_BIT_EN          0x04
#define LCD_BIT_BL          0x08

// ===== CẤU HÌNH BÀN PHÍM MA TRẬN 4x4 (HX-543) =====
constexpr byte KEYPAD_ROWS = 4;
constexpr byte KEYPAD_COLS = 4;

// ===== CẤU HÌNH BẢO MẬT KHÓA ĐỘC LẬP (THẺ & MẬT KHẨU) =====
constexpr int MAX_PIN_LEN               = 6;
constexpr int MAX_WRONG_CARD_ATTEMPTS   = 3;                    // Backend xác nhận sai 3 lần liên tiếp -> khóa quét thẻ
constexpr unsigned long CARD_LOCK_MS    = 5UL * 60UL * 1000UL;  // Khóa quét thẻ 5 phút

constexpr int MAX_WRONG_PIN_ATTEMPTS    = 5;                    // Sai 5 lần liên tiếp -> khóa bàn phím
constexpr unsigned long PIN_LOCK_MS     = 5UL * 60UL * 1000UL;  // Khóa bàn phím 5 phút
constexpr unsigned long PIN_IDLE_MS     = 15000;                // Tự xóa ô PIN sau 15 giây không bấm

// ===== CẤU HÌNH GÓC & TỐC ĐỘ MỞ CỬA =====
#define ANGLE_CLOSE    60
#define ANGLE_OPEN     160
#define STEP_DELAY_MS  10
#define OPEN_TIME      30000

// ===== CẤU HÌNH RFID, MẠNG & THỜI GIAN =====
constexpr byte TARGET_BLOCK             = 4;
constexpr unsigned long POLL_INTERVAL_MS    = 2500;   // Poll nhẹ trên kết nối Keep-Alive ấm
constexpr unsigned long WRITE_TIMEOUT_MS    = 60000;
constexpr unsigned long WIFI_RETRY_MS       = 8000;
constexpr unsigned long AUTH_WATCHDOG_MS    = 18000;
constexpr unsigned long BLOCK_LOG_COOLDOWN  = 10000;  // Chống spam log khi thử liên tục lúc khóa cứng/giới nghiêm
constexpr int64_t       MIN_VALID_EPOCH     = 1700000000LL; // Mốc xác nhận đồng hồ đã đồng bộ

#define MAX_OFFLINE_LOGS 20
