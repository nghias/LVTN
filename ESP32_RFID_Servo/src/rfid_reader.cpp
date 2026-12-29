#include "rfid_reader.h"
#include "config.h"

#include <SPI.h>
#include <MFRC522.h>
#include <freertos/FreeRTOS.h>
#include <freertos/task.h>

static MFRC522 rfid(SS_PIN, RST_PIN);
static MFRC522::MIFARE_Key key;

static String getCardUID() {
  String uidStr = "";
  for (byte i = 0; i < rfid.uid.size; i++) {
    if (rfid.uid.uidByte[i] < 0x10) uidStr += "0";
    uidStr += String(rfid.uid.uidByte[i], HEX);
  }
  uidStr.toUpperCase();
  return uidStr;
}

void initRfidReader() {
  SPI.begin(SPI_SCK, SPI_MISO, SPI_MOSI, SS_PIN);
  rfid.PCD_Init();
  delay(40);
  rfid.PCD_AntennaOn();
  rfid.PCD_SetAntennaGain(rfid.RxGain_38dB);
  for (byte i = 0; i < 6; i++) key.keyByte[i] = 0xFF;
}

bool rfidDetectCard(String &outUid) {
  if (!rfid.PICC_IsNewCardPresent() || !rfid.PICC_ReadCardSerial()) {
    return false;
  }
  outUid = getCardUID();
  return true;
}

void rfidHaltCard() {
  rfid.PICC_HaltA();
  rfid.PCD_StopCrypto1();
}

bool writeSecretToCard(const String &secret) {
  byte buffer[16];
  memset(buffer, 0, 16);
  int len = min((int)secret.length(), 16);
  for (int i = 0; i < len; i++) buffer[i] = secret[i];

  for (int attempt = 0; attempt < 2; attempt++) {
    MFRC522::StatusCode status = rfid.PCD_Authenticate(
      MFRC522::PICC_CMD_MF_AUTH_KEY_A, TARGET_BLOCK, &key, &(rfid.uid)
    );
    if (status == MFRC522::STATUS_OK) {
      status = rfid.MIFARE_Write(TARGET_BLOCK, buffer, 16);
      if (status == MFRC522::STATUS_OK) return true;
    }

    rfid.PCD_StopCrypto1();
    vTaskDelay(pdMS_TO_TICKS(20));
    byte atqa[2];
    byte atqaSize = sizeof(atqa);
    if (rfid.PICC_WakeupA(atqa, &atqaSize) != MFRC522::STATUS_OK || !rfid.PICC_ReadCardSerial()) {
      break;
    }
  }
  return false;
}

static CardReadStatus readSecretFromCardOnce(String &outSecret) {
  byte buffer[18];
  byte size = sizeof(buffer);

  MFRC522::StatusCode status = rfid.PCD_Authenticate(
    MFRC522::PICC_CMD_MF_AUTH_KEY_A, TARGET_BLOCK, &key, &(rfid.uid)
  );
  if (status != MFRC522::STATUS_OK) return CARD_READ_FAIL;

  status = rfid.MIFARE_Read(TARGET_BLOCK, buffer, &size);
  if (status != MFRC522::STATUS_OK) return CARD_READ_FAIL;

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

CardReadStatus readSecretFromCardWithRetry(String &outSecret, int maxAttempts) {
  for (int attempt = 0; attempt < maxAttempts; attempt++) {
    CardReadStatus st = readSecretFromCardOnce(outSecret);
    if (st == CARD_READ_OK || st == CARD_READ_EMPTY) {
      return st;
    }

    rfid.PCD_StopCrypto1();
    vTaskDelay(pdMS_TO_TICKS(15));

    byte atqa[2];
    byte atqaSize = sizeof(atqa);
    if (rfid.PICC_WakeupA(atqa, &atqaSize) != MFRC522::STATUS_OK || !rfid.PICC_ReadCardSerial()) {
      break;
    }
  }
  return CARD_READ_FAIL;
}
