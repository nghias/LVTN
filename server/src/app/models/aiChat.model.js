const isEncryptedHexFormat = (val) =>
  /^[0-9a-fA-F]{16,64}:[0-9a-fA-F]{16,}(:[0-9a-fA-F]{16,})?$/.test(
    String(val || '').trim()
  );

const getDecryptFunctions = () => {
  const fns = [];
  if (typeof cryptoUtil === 'function') {
    fns.push(cryptoUtil);
  }
  if (cryptoUtil && typeof cryptoUtil === 'object') {
    const preferredNames = [
      'decrypt',
      'decryptAES',
      'decryptText',
      'decryptString',
      'decryptValue',
      'decryptField',
      'decryptData',
      'giaiMa',
      'giaiMaAES',
    ];
    for (const name of preferredNames) {
      if (typeof cryptoUtil[name] === 'function') {
        fns.push(cryptoUtil[name]);
      }
    }
    for (const [key, val] of Object.entries(cryptoUtil)) {
      if (
        typeof val === 'function' &&
        !preferredNames.includes(key) &&
        /decrypt|giaima/i.test(key) &&
        !/object|row|user|list|record|rows/i.test(key)
      ) {
        fns.push(val);
      }
    }
  }
  return fns;
};

const safeDecryptText = (rawVal) => {
  if (!rawVal) return '';
  const str = String(rawVal).trim();
  if (!isEncryptedHexFormat(str)) {
    return str;
  }

  const decryptFns = getDecryptFunctions();
  for (const fn of decryptFns) {
    try {
      const dec = fn.call(cryptoUtil, str);
      if (
        typeof dec === 'string' &&
        dec.trim() &&
        !isEncryptedHexFormat(dec.trim())
      ) {
        return dec.trim();
      }
    } catch (err) {
      console.error('[AiChatModel] Lỗi khi giải mã AES:', err.message);
    }
  }

  console.warn(
    '[AiChatModel] Không giải mã được chuỗi. Các hàm export trong crypto.util.js:',
    cryptoUtil && typeof cryptoUtil === 'object'
      ? Object.keys(cryptoUtil)
      : typeof cryptoUtil
  );
  // Tuyệt đối không trả chuỗi mã hóa thô ra AI Chatbot
  return '';
};

const safeDecryptPhone = (rawVal) => {
  const plain = safeDecryptText(rawVal);
  if (!plain) return '';
  const digits = plain.replace(/[^0-9]/g, '');
  return digits.length >= 8 ? digits : plain;
};