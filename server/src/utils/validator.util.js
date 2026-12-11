// server/src/utils/validator.util.js
const MAX_AGE_YEARS = 120;

const getTodayVN = () =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());

const isValidDateYMD = (str) => {
  if (typeof str !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(str)) return false;
  const [y, m, d] = str.split('-').map(Number);
  if (y < 1000 || y > 9999) return false;
  const dt = new Date(y, m - 1, d);
  return (
    dt.getFullYear() === y &&
    dt.getMonth() + 1 === m &&
    dt.getDate() === d
  );
};

const addYearsYMD = (ymd, years) => {
  const [y, m, d] = ymd.split('-').map(Number);
  const targetYear = y + years;
  const maxDay = new Date(targetYear, m, 0).getDate();
  const clampedDay = Math.min(d, maxDay);
  return `${targetYear}-${String(m).padStart(2, '0')}-${String(
    clampedDay
  ).padStart(2, '0')}`;
};

const formatDateVN = (ymd) => {
  const [y, m, d] = String(ymd || '').split('-');
  return y && m && d ? `${d}/${m}/${y}` : String(ymd || '');
};

// 1. Làm sạch chuỗi đầu vào: Chống XSS, Script Injection và ký tự điều khiển
const sanitizeText = (input) => {
  if (typeof input !== 'string') return '';
  return input
    .replace(/<[^>]*>?/gm, '') // Loại bỏ toàn bộ thẻ HTML (<script>, <img>, <iframe>...)
    .replace(/javascript:|data:|vbscript:/gi, '') // Loại bỏ giao thức thực thi mã độc
    .replace(/on\w+\s*=/gi, '') // Loại bỏ các sự kiện inline (onload=, onerror=, onclick=...)
    .replace(/[\u0000-\u001F\u007F-\u009F]/g, '') // Loại bỏ ký tự điều khiển ẩn
    .replace(/\s+/g, ' ') // Chuẩn hóa khoảng trắng thừa
    .trim();
};

// 2. Phát hiện các mẫu tấn công SQL Injection / XSS phổ biến
const containsMaliciousPattern = (input) => {
  if (typeof input !== 'string') return false;
  const dangerousPattern =
    /(<script|javascript:|onerror=|onload=|union\s+select|drop\s+table|insert\s+into|delete\s+from|update\s+.*set|--\s|\/\*|\*\/|;\s*(drop|delete|update|insert))/i;
  return dangerousPattern.test(input);
};

// 3. Kiểm tra và chuẩn hóa dữ liệu cập nhật Thông tin cá nhân
const validateAndSanitizeProfile = (body = {}) => {
  const rawFields = [
    body.HoTen,
    body.CCCD,
    body.SDT,
    body.Email,
    body.DiaChi,
    body.NoiCap,
    body.NgheNghiep,
  ];
  if (
    rawFields.some(
      (val) => typeof val === 'string' && containsMaliciousPattern(val)
    )
  ) {
    return {
      isValid: false,
      message:
        'Phát hiện ký tự hoặc cú pháp không an toàn trong dữ liệu đầu vào!',
    };
  }

  const HoTen = sanitizeText(body.HoTen);
  const CCCD = sanitizeText(body.CCCD);
  const SDT = sanitizeText(body.SDT);
  const Email = sanitizeText(body.Email).toLowerCase();
  const DiaChi = sanitizeText(body.DiaChi);

  const rawNamSinh =
    body.NamSinh !== undefined &&
    body.NamSinh !== null &&
    String(body.NamSinh).trim() !== ''
      ? String(body.NamSinh).trim().slice(0, 10)
      : null;

  const rawNgayCap =
    body.NgayCap !== undefined &&
    body.NgayCap !== null &&
    String(body.NgayCap).trim() !== ''
      ? String(body.NgayCap).trim().slice(0, 10)
      : null;

  // Kiểm tra Họ và tên: 2 - 100 ký tự, chỉ chứa chữ cái tiếng Việt và khoảng trắng
  const nameRegex = /^[a-zA-ZÀ-ỹ\s]{2,100}$/u;
  if (!HoTen || !nameRegex.test(HoTen)) {
    return {
      isValid: false,
      message:
        'Họ và tên phải từ 2-100 ký tự và chỉ bao gồm chữ cái (không chứa số hoặc ký tự đặc biệt)!',
    };
  }

  // Kiểm tra Số điện thoại Việt Nam: 10 chữ số, bắt đầu bằng 03, 05, 07, 08, 09
  const phoneRegex = /^0(3|5|7|8|9)\d{8}$/;
  if (!SDT || !phoneRegex.test(SDT)) {
    return {
      isValid: false,
      message:
        'Số điện thoại không hợp lệ (phải gồm 10 chữ số chuẩn nhà mạng Việt Nam)!',
    };
  }

  // Kiểm tra Số CCCD / Định danh: 12 chữ số
  if (CCCD) {
    const cccdRegex = /^\d{12}$/;
    if (!cccdRegex.test(CCCD)) {
      return {
        isValid: false,
        message: 'Số CCCD / Định danh phải bao gồm đúng 12 chữ số!',
      };
    }
  }

  // Kiểm tra Ngày sinh: hợp lệ YYYY-MM-DD, từ (Hôm nay - 120 năm) đến Hôm nay
  const todayVN = getTodayVN();
  const minBirthDate = addYearsYMD(todayVN, -MAX_AGE_YEARS);

  if (rawNamSinh !== null) {
    if (!isValidDateYMD(rawNamSinh)) {
      return {
        isValid: false,
        message: 'Ngày tháng năm sinh không hợp lệ (định dạng YYYY-MM-DD)!',
      };
    }
    if (rawNamSinh > todayVN) {
      return {
        isValid: false,
        message: `Ngày sinh không được lớn hơn ngày hiện tại (${formatDateVN(
          todayVN
        )})!`,
      };
    }
    if (rawNamSinh < minBirthDate) {
      return {
        isValid: false,
        message: `Ngày sinh không hợp lệ (không được nhỏ hơn ${formatDateVN(
          minBirthDate
        )}, tối đa ${MAX_AGE_YEARS} tuổi)!`,
      };
    }
  }

  // Kiểm tra Ngày cấp CCCD (nếu có): hợp lệ YYYY-MM-DD, từ Ngày sinh đến Hôm nay
  if (rawNgayCap !== null) {
    if (!isValidDateYMD(rawNgayCap)) {
      return {
        isValid: false,
        message: 'Ngày cấp CCCD không hợp lệ (định dạng YYYY-MM-DD)!',
      };
    }
    if (rawNgayCap > todayVN) {
      return {
        isValid: false,
        message: `Ngày cấp CCCD không được lớn hơn ngày hiện tại (${formatDateVN(
          todayVN
        )})!`,
      };
    }
    if (rawNamSinh !== null && rawNgayCap < rawNamSinh) {
      return {
        isValid: false,
        message: 'Ngày cấp CCCD không được nhỏ hơn ngày sinh!',
      };
    }
  }

  // Kiểm tra Email
  if (Email) {
    const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
    if (Email.length > 100 || !emailRegex.test(Email)) {
      return {
        isValid: false,
        message: 'Địa chỉ Email liên hệ không đúng định dạng!',
      };
    }
  }

  // Kiểm tra Địa chỉ thường trú: Tối đa 255 ký tự, không chứa ký tự < >
  if (DiaChi) {
    if (DiaChi.length > 255 || /[<>]/.test(DiaChi)) {
      return {
        isValid: false,
        message:
          'Địa chỉ thường trú không được vượt quá 255 ký tự hoặc chứa ký tự lạ!',
      };
    }
  }

  return {
    isValid: true,
    cleanData: {
      HoTen,
      CCCD: CCCD || null,
      SDT,
      NamSinh: rawNamSinh,
      NgayCap: rawNgayCap,
      Email: Email || null,
      DiaChi: DiaChi || null,
    },
  };
};

module.exports = {
  sanitizeText,
  validateAndSanitizeProfile,
};