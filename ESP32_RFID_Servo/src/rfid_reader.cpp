// src/rfid_reader.cpp - Module Giao tiếp Đầu đọc Thẻ RFID MFRC522 (SPI - 13.56MHz)
// Chịu trách nhiệm:
//   1. Khởi tạo giao tiếp SPI, anten RC522 và khóa xác thực MIFARE Key A.
//   2. Phát hiện thẻ MIFARE Classic 1K (S50), trích xuất UID chuẩn Hex in hoa và dừng phiên thẻ an toàn.
//   3. Đọc / ghi mã bí mật (Secret, tối đa 16 byte) vào TARGET_BLOCK (Block 4) có cơ chế tự thử lại chống hụt sóng.

#include "rfid_reader.h"
#include "config.h"

#include <SPI.h>
#include <MFRC522.h>
#include <freertos/FreeRTOS.h>
#include <freertos/task.h>

// ===== ĐỐI TƯỢNG PHẦN CỨNG RC522 & KHÓA TRUY CẬP SECTOR (CHỈ DÙNG NỘI BỘ FILE) =====
static MFRC522 rfid(SS_PIN, RST_PIN); // Khởi tạo module MFRC522 với chân CS (SS_PIN) và RST (RST_PIN)
static MFRC522::MIFARE_Key key;       // Khóa 6 byte (Key A) dùng để mở quyền đọc/ghi TARGET_BLOCK

// Chuyển mảng byte UID nhị phân (4 hoặc 7 byte) sang chuỗi HEX in hoa (luôn đủ 2 ký tự/byte)
static String getCardUID() {
  String uidStr = "";
  for (byte i = 0; i < rfid.uid.size; i++) {
    if (rfid.uid.uidByte[i] < 0x10) uidStr += "0"; // Thêm số '0' phía trước nếu giá trị < 16 (VD: 0x0A -> "0A")
    uidStr += String(rfid.uid.uidByte[i], HEX);
  }
  uidStr.toUpperCase();
  return uidStr;
}

// =========================================================================
// ===== KHỞI TẠO & PHÁT HIỆN / NGẮT PHIÊN THẺ =============================
// =========================================================================

// Gọi 1 lần trong setup(): khởi chạy bus SPI, cấu hình mạch thu phát RC522 và nạp Key A mặc định
void initRfidReader() {
  SPI.begin(SPI_SCK, SPI_MISO, SPI_MOSI, SS_PIN);
  rfid.PCD_Init();
  delay(40);
  rfid.PCD_AntennaOn();
  // Đặt mức khuếch đại 38dB để cân bằng khoảng cách đọc ổn định và tránh nhiễu sóng quá mức
  rfid.PCD_SetAntennaGain(rfid.RxGain_38dB);
  // Nạp khóa Key A mặc định của phôi thẻ MIFARE Classic (6 byte 0xFF)
  for (byte i = 0; i < 6; i++) key.keyByte[i] = 0xFF;
}

// Quét nhanh xem có thẻ mới trong vùng sóng hay không; nếu đọc được UID thì trả true và ghi ra outUid
bool rfidDetectCard(String &outUid) {
  if (!rfid.PICC_IsNewCardPresent() || !rfid.PICC_ReadCardSerial()) {
    return false;
  }
  outUid = getCardUID();
  return true;
}

// Kết thúc giao tiếp với thẻ hiện tại (bắt buộc gọi sau mỗi lượt đọc/ghi để tránh treo phiên RC522)
void rfidHaltCard() {
  rfid.PICC_HaltA();       // Đưa thẻ vào trạng thái nghỉ (HALT) cho tới khi rút ra và đưa lại
  rfid.PCD_StopCrypto1();  // Xóa trạng thái mã hóa Crypto1 trên chip RC522 để sẵn sàng cho thẻ kế tiếp
}

// =========================================================================
// ===== GHI MÃ BÍ MẬT VÀO THẺ (CHẾ ĐỘ CẤP PHÔI THẺ MỚI) ===================
// =========================================================================

// Ghi chuỗi secret (tối đa 16 byte ASCII) vào TARGET_BLOCK (Block 4) — có tự thử lại tối đa 2 lần
bool writeSecretToCard(const String &secret) {
  // Chuẩn bị đúng 16 byte dữ liệu (điền 0x00 vào các byte còn dư để xóa sạch dữ liệu cũ trên thẻ)
  byte buffer[16];
  memset(buffer, 0, 16);
  int len = min((int)secret.length(), 16);
  for (int i = 0; i < len; i++) buffer[i] = secret[i];

  for (int attempt = 0; attempt < 2; attempt++) {
    // Bước 1: Xác thực quyền truy cập TARGET_BLOCK bằng Key A
    MFRC522::StatusCode status = rfid.PCD_Authenticate(
      MFRC522::PICC_CMD_MF_AUTH_KEY_A, TARGET_BLOCK, &key, &(rfid.uid)
    );
    if (status == MFRC522::STATUS_OK) {
      // Bước 2: Ghi trọn bộ 16 byte vào TARGET_BLOCK
      status = rfid.MIFARE_Write(TARGET_BLOCK, buffer, 16);
      if (status == MFRC522::STATUS_OK) return true;
    }

    // Nếu lần 1 lỗi (thẻ chạm rìa sóng): xả phiên mã hóa, chờ 20ms rồi đánh thức lại thẻ trước khi thử lần 2
    rfid.PCD_StopCrypto1();
    vTaskDelay(pdMS_TO_TICKS(20));
    byte atqa[2];
    byte atqaSize = sizeof(atqa);
    if (rfid.PICC_WakeupA(atqa, &atqaSize) != MFRC522::STATUS_OK || !rfid.PICC_ReadCardSerial()) {
      break; // Người dùng đã rút thẻ ra khỏi đầu đọc -> dừng thử lại ngay
    }
  }
  return false;
}

// =========================================================================
// ===== ĐỌC MÃ BÍ MẬT TỪ THẺ (LÕI ĐỌC 1 LẦN + HÀM BỌC THỬ LẠI) ===========
// =========================================================================

// Hàm nội bộ: thực hiện đúng 1 lượt xác thực và đọc 16 byte tại TARGET_BLOCK
// Trả về:
//   - CARD_READ_OK    : Đọc được chuỗi mã bí mật ASCII hợp lệ
//   - CARD_READ_EMPTY : Phôi thẻ trắng chưa nạp mã (toàn 0x00, toàn 0xFF hoặc chuỗi rỗng)
//   - CARD_READ_FAIL  : Lỗi sóng / sai Key A / chứa byte nhiễu ngoài bảng ASCII in được
static CardReadStatus readSecretFromCardOnce(String &outSecret) {
  // Thư viện MFRC522 yêu cầu buffer tối thiểu 18 byte (16 byte dữ liệu + 2 byte CRC kiểm tra lỗi)
  byte buffer[18];
  byte size = sizeof(buffer);

  // 1. Xác thực Key A vào TARGET_BLOCK
  MFRC522::StatusCode status = rfid.PCD_Authenticate(
    MFRC522::PICC_CMD_MF_AUTH_KEY_A, TARGET_BLOCK, &key, &(rfid.uid)
  );
  if (status != MFRC522::STATUS_OK) return CARD_READ_FAIL;

  // 2. Đọc dữ liệu từ TARGET_BLOCK
  status = rfid.MIFARE_Read(TARGET_BLOCK, buffer, &size);
  if (status != MFRC522::STATUS_OK) return CARD_READ_FAIL;

  // 3. Phát hiện phôi thẻ trắng mới xuất xưởng (toàn 0x00 hoặc toàn 0xFF)
  bool allZero = true;
  bool allFF = true;
  for (byte i = 0; i < 16; i++) {
    if (buffer[i] != 0x00) allZero = false;
    if (buffer[i] != 0xFF) allFF = false;
  }
  if (allZero || allFF) {
    outSecret = "";
    return CARD_READ_EMPTY;
  }

  // 4. Tách chuỗi mã bí mật (dừng tại byte '\0', loại bỏ nếu gặp ký tự rác ngoài ASCII 0x20..0x7E)
  outSecret = "";
  for (byte i = 0; i < 16; i++) {
    if (buffer[i] == 0) break;
    if (buffer[i] < 0x20 || buffer[i] > 0x7E) {
      outSecret = "";
      return CARD_READ_FAIL;
    }
    outSecret += (char)buffer[i];
  }
  outSecret.trim();
  return (outSecret.length() == 0) ? CARD_READ_EMPTY : CARD_READ_OK;
}

// Hàm công khai cho main.cpp: bọc readSecretFromCardOnce() với tối đa maxAttempts lần thử
// Chỉ lặp lại khi gặp CARD_READ_FAIL (nghi hụt sóng lúc mới chạm mép anten), còn OK hoặc EMPTY thì trả về ngay
CardReadStatus readSecretFromCardWithRetry(String &outSecret, int maxAttempts) {
  for (int attempt = 0; attempt < maxAttempts; attempt++) {
    CardReadStatus st = readSecretFromCardOnce(outSecret);
    if (st == CARD_READ_OK || st == CARD_READ_EMPTY) {
      return st;
    }

    // Xả phiên mã hóa lỗi, chờ 15ms cho sóng RF ổn định rồi đánh thức lại thẻ (WakeupA) để đọc lại
    rfid.PCD_StopCrypto1();
    vTaskDelay(pdMS_TO_TICKS(15));

    byte atqa[2];
    byte atqaSize = sizeof(atqa);
    if (rfid.PICC_WakeupA(atqa, &atqaSize) != MFRC522::STATUS_OK || !rfid.PICC_ReadCardSerial()) {
      break; // Thẻ đã rời khỏi vùng sóng -> dừng sớm
    }
  }
  return CARD_READ_FAIL;
}