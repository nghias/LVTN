// server/src/utils/crypto.util.js
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const env = require('../app/config/env.config');

const TEN_TK_DOMAIN = '@thexomtro.com.vn';
const PII_ENCRYPTED_FIELDS = ['CCCD', 'SDT', 'Email', 'NoiCap', 'DiaChi'];
const PAYOS_ENCRYPTED_FIELDS = ['PayosClientId', 'PayosApiKey', 'PayosChecksumKey'];

// ============================================================================
// 1. MÃ HÓA 2 CHIỀU AES-256-CBC CHO THÔNG TIN CÁ NHÂN & 3 KHÓA PAYOS
// ============================================================================
const ALGORITHM = 'aes-256-cbc';

const getAesSecretKey = () => {
  if (!env.aesSecretKey) {
    throw new Error('Thiếu biến môi trường AES_SECRET_KEY trong .env');
  }
  return crypto
    .createHash('sha256')
    .update(String(env.aesSecretKey))
    .digest('base64')
    .substring(0, 32);
};

// Kiểm tra chuỗi đã ở định dạng bản mã AES-256-CBC (32 hex IV : bội số 32 hex cipher)
const isAesEncrypted = (value) => {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  const parts = trimmed.split(':');
  if (parts.length !== 2) return false;
  const [ivHex, encryptedHex] = parts;
  return (
    /^[a-f0-9]{32}$/i.test(ivHex) &&
    /^[a-f0-9]+$/i.test(encryptedHex) &&
    encryptedHex.length >= 32 &&
    encryptedHex.length % 32 === 0
  );
};

const encryptAES = (plainText) => {
  if (plainText === null || plainText === undefined || plainText === '') {
    return plainText;
  }
  const text = String(plainText);
  if (isAesEncrypted(text)) return text; // Chống mã hóa lặp 2 lần

  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv(ALGORITHM, Buffer.from(getAesSecretKey()), iv);
  let encrypted = cipher.update(text, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  return `${iv.toString('hex')}:${encrypted}`;
};

// Fallback tương thích: nếu dữ liệu cũ chưa mã hóa AES-256-CBC thì trả về nguyên gốc
const decryptAES = (cipherText) => {
  if (!cipherText || !isAesEncrypted(String(cipherText))) {
    return cipherText;
  }
  try {
    const [ivHex, encryptedHex] = String(cipherText).trim().split(':');
    const iv = Buffer.from(ivHex, 'hex');
    const decipher = crypto.createDecipheriv(ALGORITHM, Buffer.from(getAesSecretKey()), iv);
    let decrypted = decipher.update(encryptedHex, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
  } catch (error) {
    return cipherText;
  }
};

// Chuẩn hóa & mã hóa 1 khóa PayOS trước khi ghi xuống ThongTinThanhToan
const encryptPayosValue = (rawValue) => {
  if (rawValue === null || rawValue === undefined) return null;
  const trimmed = String(rawValue).trim();
  if (!trimmed) return null;
  return encryptAES(trimmed);
};

// Giải mã tập trung 3 khóa PayOS (tự tương thích nếu DB còn bản rõ cũ)
const decryptPayosRow = (row) => {
  if (!row || typeof row !== 'object') return row;
  const cloned = { ...row };
  for (const field of PAYOS_ENCRYPTED_FIELDS) {
    if (cloned[field]) {
      cloned[field] = decryptAES(cloned[field]);
    }
  }
  return cloned;
};

const decryptPayosList = (rows) =>
  Array.isArray(rows) ? rows.map(decryptPayosRow) : decryptPayosRow(rows);

// ============================================================================
// 2. BLIND INDEX (HMAC-SHA256) CHO CCCD, SDT, EMAIL
// ============================================================================
const getPiiHmacSecret = () => {
  const secret = env.piiHmacSecret || process.env.PII_HMAC_SECRET || env.aesSecretKey;
  if (!secret) {
    throw new Error('Thiếu biến môi trường PII_HMAC_SECRET trong .env');
  }
  return String(secret);
};

const normalizePiiValue = (rawValue, type) => {
  if (rawValue === null || rawValue === undefined) return '';
  let val = String(rawValue).trim();
  if (!val) return '';

  if (type === 'email') {
    return val.toLowerCase();
  }
  if (type === 'sdt') {
    val = val.replace(/\D/g, '');
    if (val.startsWith('84') && val.length === 11) {
      val = `0${val.slice(2)}`;
    }
    return val;
  }
  if (type === 'cccd') {
    return val.replace(/\D/g, '');
  }
  return val;
};

const hashPII = (rawValue, type = 'generic') => {
  const normalized = normalizePiiValue(rawValue, type);
  if (!normalized) return null;
  return crypto
    .createHmac('sha256', getPiiHmacSecret())
    .update(`${type}:${normalized}`)
    .digest('hex');
};

// Giải mã tập trung 1 bản ghi hoặc mảng bản ghi trước khi trả về Frontend
const decryptPiiRow = (row) => {
  if (!row || typeof row !== 'object') return row;
  const cloned = { ...row };
  for (const field of PII_ENCRYPTED_FIELDS) {
    if (cloned[field]) {
      cloned[field] = decryptAES(cloned[field]);
    }
  }
  // Xóa các cột Hash nội bộ khỏi response gửi lên giao diện
  delete cloned.CCCDHash;
  delete cloned.SDTHash;
  delete cloned.EmailHash;
  return cloned;
};

const decryptPiiList = (rows) =>
  Array.isArray(rows) ? rows.map(decryptPiiRow) : decryptPiiRow(rows);

// ============================================================================
// 3. SINH & CHUẨN HÓA TÊN TÀI KHOẢN (TenTK: xt + YY + 4 số + @thexomtro.com.vn)
// ============================================================================
const getCurrentYear2Digits = () => String(new Date().getFullYear()).slice(-2);

// Sinh ngẫu nhiên 4 số từ 0005 đến 9999 (tránh dải 0000 - 0004 của Chủ trọ & Quản lý)
const generateRandomTenTK = (year2Digits = getCurrentYear2Digits(), digitLength = 4) => {
  const min = digitLength === 4 ? 5 : Math.pow(10, digitLength - 1);
  const max = Math.pow(10, digitLength);
  const randomNumber = crypto.randomInt(min, max);
  const code = String(randomNumber).padStart(digitLength, '0');
  return `xt${year2Digits}${code}${TEN_TK_DOMAIN}`;
};

// Chuẩn hóa ô đăng nhập: chấp nhận gõ hoa/thường và không cần gõ đuôi @thexomtro.com.vn
const normalizeLoginTenTK = (input) => {
  const clean = String(input || '').trim().toLowerCase();
  if (!clean) return '';
  return clean.includes('@') ? clean : `${clean}${TEN_TK_DOMAIN}`;
};

// ============================================================================
// 4. BCRYPT CHO MẬT KHẨU TÀI KHOẢN & MẬT KHẨU CỬA
// ============================================================================
const hashPassword = async (plainPassword) => {
  const salt = await bcrypt.genSalt(10);
  return bcrypt.hash(String(plainPassword), salt);
};

const comparePassword = async (plainPassword, hashedPassword) => {
  if (!plainPassword || !hashedPassword) return false;
  return bcrypt.compare(String(plainPassword), hashedPassword);
};

// ============================================================================
// 5. HMAC-SHA256 CHO MaMoCua (NFC) & TheRaVao (RFID)
// ============================================================================
const getAccessHmacSecret = () => {
  const secret = process.env.ACCESS_HMAC_SECRET || env.aesSecretKey;
  if (!secret) {
    throw new Error('Thiếu biến môi trường ACCESS_HMAC_SECRET trong .env');
  }
  return String(secret);
};

const normalizeAccessCode = (rawValue) => {
  if (!rawValue) return '';
  return String(rawValue).trim().toUpperCase();
};

const hashAccessCode = (rawValue) => {
  const normalized = normalizeAccessCode(rawValue);
  if (!normalized) return null;
  return crypto
    .createHmac('sha256', getAccessHmacSecret())
    .update(normalized)
    .digest('hex');
};

const buildCardGiaTriHash = (uid, secret) => {
  const cleanUid = normalizeAccessCode(uid);
  const cleanSecret = String(secret || '').trim();
  if (!cleanUid || !cleanSecret) return null;
  const uidHash = hashAccessCode(cleanUid);
  const pairHash = crypto
    .createHmac('sha256', getAccessHmacSecret())
    .update(`${cleanUid}|${cleanSecret}`)
    .digest('hex');
  return `${uidHash}|${pairHash}`;
};

const isSha256Hex = (value) =>
  typeof value === 'string' && /^[a-f0-9]{64}$/i.test(value);

const isHashedCardGiaTri = (value) =>
  typeof value === 'string' && /^[a-f0-9]{64}(\|[a-f0-9]{64})?$/i.test(value);

const isBcryptHash = (value) =>
  typeof value === 'string' && /^\$2[aby]\$\d{2}\$.{53}$/.test(value);

module.exports = {
  TEN_TK_DOMAIN,
  PII_ENCRYPTED_FIELDS,
  PAYOS_ENCRYPTED_FIELDS,
  isAesEncrypted,
  encryptAES,
  decryptAES,
  encryptPayosValue,
  decryptPayosRow,
  decryptPayosList,
  normalizePiiValue,
  hashPII,
  decryptPiiRow,
  decryptPiiList,
  generateRandomTenTK,
  normalizeLoginTenTK,
  hashPassword,
  comparePassword,
  normalizeAccessCode,
  hashAccessCode,
  buildCardGiaTriHash,
  isSha256Hex,
  isHashedCardGiaTri,
  isBcryptHash,
};