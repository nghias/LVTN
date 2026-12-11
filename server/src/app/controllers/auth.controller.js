// server/src/app/controllers/auth.controller.js
const crypto = require('crypto');
const AuthService = require('../../services/auth.service');
const NguoiDungModel = require('../models/nguoiDung.model');
const ThongTinCaNhanModel = require('../models/thongTinCaNhan.model');
const {
  buildAccessTokenPayload,
  setAuthCookies,
  clearAuthCookies,
  verifyAccessToken,
  verifyRefreshToken,
  generateAccessToken,
  extractTokenFromRequest,
} = require('../../utils/jwt.util');
const { successResponse, errorResponse } = require('../../utils/response.util');
const {
  decryptAES,
  hashPassword,
  comparePassword,
  normalizePiiValue,
} = require('../../utils/crypto.util');

const otpStore = new Map();
const otpCooldownStore = new Map();

const OTP_TTL_MS = 5 * 60 * 1000;
const OTP_RESEND_COOLDOWN_MS = 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;
const MAX_AGE_YEARS = 120;
const VALID_GENDERS = ['Nam', 'Nữ', 'Khác'];

const STRONG_PASSWORD_REGEX =
  /^(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?~`]).{8,}$/;

const GENERIC_OTP_SENT_MESSAGE =
  'Nếu địa chỉ Email này có trong hệ thống, mã xác thực gồm 6 chữ số đã được gửi đến hộp thư của bạn. Vui lòng kiểm tra!';
const GENERIC_SERVER_ERROR_MESSAGE =
  'Hệ thống tạm thời chưa thể xử lý yêu cầu. Vui lòng thử lại sau!';
const GENERIC_AUTH_FAILED_MESSAGE = 'Tài khoản hoặc mật khẩu không chính xác!';
const GENERIC_SESSION_ERROR_MESSAGE =
  'Phiên đăng nhập đã hết hạn hoặc không hợp lệ!';
const GENERIC_DUPLICATE_PII_MESSAGE =
  'Thông tin Email, Số điện thoại hoặc CCCD đã được sử dụng bởi tài khoản khác!';

const SYSTEM_ERROR_NAMES = new Set([
  'TypeError',
  'ReferenceError',
  'SyntaxError',
  'RangeError',
  'URIError',
  'EvalError',
]);

function getTodayVN() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function toYMDString(val) {
  if (val === null || val === undefined || val === '') return null;
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    const y = val.getFullYear();
    const m = String(val.getMonth() + 1).padStart(2, '0');
    const d = String(val.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  const str = String(val).trim();
  if (!str) return null;
  return /^\d{4}-\d{2}-\d{2}/.test(str) ? str.slice(0, 10) : str;
}

function isValidDateYMD(str) {
  if (typeof str !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(str)) return false;
  const [y, m, d] = str.split('-').map(Number);
  if (y < 1000 || y > 9999) return false;
  const dt = new Date(y, m - 1, d);
  return (
    dt.getFullYear() === y &&
    dt.getMonth() + 1 === m &&
    dt.getDate() === d
  );
}

function addYearsYMD(ymd, years) {
  const [y, m, d] = ymd.split('-').map(Number);
  const targetYear = y + years;
  const maxDay = new Date(targetYear, m, 0).getDate();
  const clampedDay = Math.min(d, maxDay);
  return `${targetYear}-${String(m).padStart(2, '0')}-${String(
    clampedDay
  ).padStart(2, '0')}`;
}

function formatDateVN(ymd) {
  const [y, m, d] = String(ymd || '').split('-');
  return y && m && d ? `${d}/${m}/${y}` : String(ymd || '');
}

function validateBirthDateAndIssueDate(namSinhRaw, ngayCapRaw) {
  const todayVN = getTodayVN();
  const minBirthDate = addYearsYMD(todayVN, -MAX_AGE_YEARS);

  const namSinh = toYMDString(namSinhRaw);
  const ngayCap = toYMDString(ngayCapRaw);

  if (namSinh !== null) {
    if (!isValidDateYMD(namSinh)) {
      return { error: 'Ngày tháng năm sinh không hợp lệ (định dạng YYYY-MM-DD)!' };
    }
    if (namSinh > todayVN) {
      return {
        error: `Ngày sinh không được lớn hơn ngày hiện tại (${formatDateVN(
          todayVN
        )})!`,
      };
    }
    if (namSinh < minBirthDate) {
      return {
        error: `Ngày sinh không hợp lệ (không được nhỏ hơn ${formatDateVN(
          minBirthDate
        )}, tối đa ${MAX_AGE_YEARS} tuổi)!`,
      };
    }
  }

  if (ngayCap !== null) {
    if (!isValidDateYMD(ngayCap)) {
      return { error: 'Ngày cấp CCCD không hợp lệ (định dạng YYYY-MM-DD)!' };
    }
    if (ngayCap > todayVN) {
      return {
        error: `Ngày cấp CCCD không được lớn hơn ngày hiện tại (${formatDateVN(
          todayVN
        )})!`,
      };
    }
    if (namSinh !== null && ngayCap < namSinh) {
      return { error: 'Ngày cấp CCCD không được nhỏ hơn ngày sinh!' };
    }
  }

  return { error: null, namSinh, ngayCap };
}

function logServerError(context, req, error, extra = {}) {
  console.error(
    JSON.stringify({
      level: 'ERROR',
      timestamp: new Date().toISOString(),
      context,
      method: req?.method || null,
      path: req?.originalUrl || null,
      userId: req?.user?.maND || req?.user?.MaND || null,
      statusCode: error?.statusCode || error?.status || 500,
      errorName: error?.name || null,
      code: error?.code || null,
      errno: error?.errno || null,
      sqlState: error?.sqlState || null,
      message: error?.message || String(error),
      extra,
      stack: error?.stack || null,
    })
  );
}

function isInternalSystemError(error) {
  if (!error) return true;
  if (SYSTEM_ERROR_NAMES.has(error.name)) return true;
  if (error.sql || error.sqlState || error.errno) return true;
  if (
    typeof error.code === 'string' &&
    (error.code.startsWith('ER_') ||
      error.code.startsWith('ECONN') ||
      error.code.startsWith('ETIMEDOUT') ||
      error.code === 'ENOTFOUND' ||
      error.code === 'PROTOCOL_CONNECTION_LOST')
  ) {
    return true;
  }
  const status = Number(error.statusCode || error.status);
  return !Number.isInteger(status) || status < 400 || status >= 500;
}

function handleAuthControllerError(
  res,
  req,
  context,
  error,
  {
    fallbackMessage = GENERIC_SERVER_ERROR_MESSAGE,
    mask401Message = null,
    allowClient4xxMessage = true,
  } = {}
) {
  logServerError(context, req, error);

  if (
    error?.name === 'TokenExpiredError' ||
    error?.name === 'JsonWebTokenError' ||
    error?.name === 'NotBeforeError'
  ) {
    return errorResponse(
      res,
      mask401Message || GENERIC_SESSION_ERROR_MESSAGE,
      401
    );
  }

  if (isInternalSystemError(error)) {
    return errorResponse(res, fallbackMessage, 500);
  }

  const statusCode = Number(error.statusCode || error.status);
  if (statusCode === 401 && mask401Message) {
    return errorResponse(res, mask401Message, 401);
  }

  const safeMessage =
    allowClient4xxMessage && error.message ? error.message : fallbackMessage;

  return errorResponse(res, safeMessage, statusCode);
}

const escapeHtml = (str = '') =>
  String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const isHashEqual = (hashA, hashB) => {
  if (!hashA || !hashB || hashA.length !== hashB.length) return false;
  return crypto.timingSafeEqual(
    Buffer.from(hashA, 'hex'),
    Buffer.from(hashB, 'hex')
  );
};

// Hàm gửi email OTP qua Brevo Transactional Email API
async function sendResetOtpEmail(toEmail, hoTen, otpCode) {
  const apiKey = (process.env.BREVO_API_KEY || '').trim();
  const senderEmail = (
    process.env.SMTP_EMAIL || 'tuannghia5839@gmail.com'
  ).trim();

  if (!apiKey) {
    throw new Error('Thiếu cấu hình BREVO_API_KEY trong file .env');
  }

  const safeName = escapeHtml(hoTen || 'bạn');

  const response = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      accept: 'application/json',
      'api-key': apiKey,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      sender: {
        name: 'Hệ thống Quản lý Nhà trọ Xóm Trọ',
        email: senderEmail,
      },
      to: [
        {
          email: toEmail,
          name: hoTen || 'Người dùng',
        },
      ],
      subject: 'Mã xác thực OTP khôi phục mật khẩu - Xóm Trọ',
      htmlContent: `
        <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; border: 1px solid #e5e7eb; border-radius: 12px;">
          <h2 style="color: #0d9488; margin-top: 0;">Khôi phục mật khẩu</h2>
          <p>Xin chào <strong>${safeName}</strong>,</p>
          <p>Bạn vừa yêu cầu đặt lại mật khẩu cho tài khoản trên Hệ thống Quản lý Nhà trọ. Mã xác thực OTP của bạn là:</p>
          <div style="background: #f0fdfa; border: 1px dashed #0d9488; padding: 16px; text-align: center; font-size: 28px; font-weight: bold; letter-spacing: 6px; color: #0f766e; border-radius: 8px; margin: 20px 0;">
            ${otpCode}
          </div>
          <p style="color: #6b7280; font-size: 14px;">Mã này có hiệu lực trong vòng <strong>5 phút</strong>. Tuyệt đối không chia sẻ mã này cho bất kỳ ai.</p>
        </div>
      `,
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Brevo API error (${response.status}): ${errText}`);
  }
}

const AuthController = {
  // 1. [POST] /api/auth/login
  login: async (req, res) => {
    try {
      const taiKhoan =
        req.body?.TenTK || req.body?.taiKhoan || req.body?.identifier || '';
      const matKhau =
        req.body?.MatKhau || req.body?.matKhau || req.body?.password || '';

      if (!taiKhoan || !matKhau) {
        return errorResponse(
          res,
          'Vui lòng nhập đầy đủ tài khoản và mật khẩu!',
          400
        );
      }

      const { user, accessToken, refreshToken } = await AuthService.login(
        String(taiKhoan).trim(),
        matKhau
      );

      if (typeof setAuthCookies === 'function') {
        setAuthCookies(res, accessToken, refreshToken);
      }

      return successResponse(res, 'Đăng nhập thành công!', {
        user,
        accessToken,
      });
    } catch (error) {
      return handleAuthControllerError(res, req, 'AuthController.login', error, {
        fallbackMessage: 'Không thể đăng nhập lúc này, vui lòng thử lại sau!',
        mask401Message: GENERIC_AUTH_FAILED_MESSAGE,
      });
    }
  },

  // 2. [POST] /api/auth/logout (Tăng TokenVersion để thu hồi ngay JWT cũ + xóa Cookie)
  logout: async (req, res) => {
    try {
      let maND = Number(req.user?.maND || req.user?.MaND || 0);

      if (!maND) {
        const accessToken = extractTokenFromRequest(req);
        if (accessToken) {
          try {
            const decoded = verifyAccessToken(accessToken);
            maND = Number(decoded?.maND || decoded?.MaND || 0);
          } catch {
            // Bỏ qua nếu accessToken đã hết hạn, thử đọc tiếp từ refreshToken
          }
        }
      }

      if (!maND && req.cookies?.refreshToken) {
        try {
          const decodedRefresh = verifyRefreshToken(req.cookies.refreshToken);
          maND = Number(decodedRefresh?.maND || decodedRefresh?.MaND || 0);
        } catch {
          // Bỏ qua nếu refreshToken không hợp lệ
        }
      }

      if (Number.isInteger(maND) && maND > 0) {
        try {
          await AuthService.logoutAllDevices(maND);
        } catch (tvErr) {
          logServerError('AuthController.logout.incrementTokenVersion', req, tvErr);
        }
      }

      if (typeof clearAuthCookies === 'function') {
        try {
          clearAuthCookies(res);
        } catch (cookieErr) {
          logServerError('AuthController.logout.clearAuthCookies', req, cookieErr);
        }
      }

      return successResponse(res, 'Đăng xuất thành công!', null);
    } catch (error) {
      logServerError('AuthController.logout', req, error);
      return successResponse(res, 'Đăng xuất thành công!', null);
    }
  },

  // 2b. [POST] /api/auth/logout-all (Đăng xuất khỏi tất cả thiết bị đang đăng nhập)
  logoutAll: async (req, res) => {
    try {
      const maND = Number(req.user?.maND || req.user?.MaND || 0);
      if (Number.isInteger(maND) && maND > 0) {
        await AuthService.logoutAllDevices(maND);
      }

      if (typeof clearAuthCookies === 'function') {
        clearAuthCookies(res);
      }

      return successResponse(
        res,
        'Đã đăng xuất khỏi tất cả thiết bị thành công!',
        { requireRelogin: true }
      );
    } catch (error) {
      return handleAuthControllerError(
        res,
        req,
        'AuthController.logoutAll',
        error,
        {
          fallbackMessage: 'Không thể đăng xuất khỏi các thiết bị lúc này!',
        }
      );
    }
  },

  // 3. [POST] /api/auth/refresh-token (Đối chiếu TokenVersion & TrangThai = 'HoatDong')
  refreshToken: async (req, res) => {
    try {
      const token = req.cookies?.refreshToken || req.body?.refreshToken;
      if (!token) {
        return errorResponse(res, GENERIC_SESSION_ERROR_MESSAGE, 401);
      }

      const decoded =
        typeof verifyRefreshToken === 'function'
          ? verifyRefreshToken(token)
          : null;
      const maND = Number(decoded?.maND || decoded?.MaND || 0);
      const tokenVersion = Number(decoded?.tv);

      if (
        !Number.isInteger(maND) ||
        maND <= 0 ||
        !Number.isInteger(tokenVersion) ||
        tokenVersion <= 0
      ) {
        return errorResponse(res, GENERIC_SESSION_ERROR_MESSAGE, 401);
      }

      const authState = await NguoiDungModel.findAuthStateById(maND);
      if (
        !authState ||
        authState.TrangThai !== 'HoatDong' ||
        Number(authState.TokenVersion) !== tokenVersion
      ) {
        clearAuthCookies(res);
        return errorResponse(res, GENERIC_SESSION_ERROR_MESSAGE, 401);
      }

      const user = await AuthService.getCurrentUserProfile(maND);
      const newAccessToken = generateAccessToken(
        buildAccessTokenPayload(user, authState.TokenVersion)
      );

      if (typeof setAuthCookies === 'function') {
        setAuthCookies(res, newAccessToken, token);
      }

      return successResponse(res, 'Làm mới phiên đăng nhập thành công!', {
        accessToken: newAccessToken,
        user,
      });
    } catch (error) {
      return handleAuthControllerError(
        res,
        req,
        'AuthController.refreshToken',
        error,
        {
          fallbackMessage: GENERIC_SERVER_ERROR_MESSAGE,
          mask401Message: GENERIC_SESSION_ERROR_MESSAGE,
          allowClient4xxMessage: false,
        }
      );
    }
  },

  // Thông tin liên hệ hỗ trợ (chỉ lấy Chủ trọ & Quản lý đang HoatDong)
  getSupportContacts: async (req, res) => {
    try {
      const db = require('../../database/db');

      const [[chuTroRows], [khuTroRows]] = await Promise.all([
        db.execute(`
          SELECT COALESCE(tt.HoTen, nd.TenTK) AS HoTen, tt.SDT
          FROM NguoiDung nd
          LEFT JOIN ThongTinCaNhan tt ON nd.MaND = tt.MaND
          WHERE nd.Quyen = 'ChuTro'
            AND nd.TrangThai = 'HoatDong'
          ORDER BY nd.MaND ASC
          LIMIT 1
        `),
        db.execute(`
          SELECT 
            k.MaKhu,
            k.TenKhu,
            COALESCE(tt.HoTen, nd.TenTK) AS TenQuanLy,
            tt.SDT AS SDTQuanLy
          FROM KhuTro k
          LEFT JOIN NguoiDung nd
            ON k.MaND = nd.MaND
            AND nd.TrangThai = 'HoatDong'
          LEFT JOIN ThongTinCaNhan tt ON nd.MaND = tt.MaND
          ORDER BY k.MaKhu ASC
        `),
      ]);

      const chuTro = chuTroRows[0]
        ? {
            ...chuTroRows[0],
            SDT: decryptAES(chuTroRows[0].SDT),
          }
        : null;

      const khuTroList = (khuTroRows || []).map((row) => ({
        ...row,
        SDTQuanLy: decryptAES(row.SDTQuanLy),
      }));

      return res.status(200).json({
        success: true,
        data: {
          chuTro,
          khuTroList,
        },
      });
    } catch (error) {
      logServerError('AuthController.getSupportContacts', req, error);
      return res.status(500).json({
        success: false,
        message: 'Không thể lấy thông tin liên hệ hỗ trợ lúc này.',
      });
    }
  },

  refresh: async (req, res) => {
    return AuthController.refreshToken(req, res);
  },

  // 4. [GET] /api/auth/me
  getMe: async (req, res) => {
    try {
      const maND = req.user?.maND || req.user?.MaND;
      const user = await AuthService.getCurrentUserProfile(maND);
      return successResponse(res, 'Lấy thông tin phiên đăng nhập thành công!', {
        user,
      });
    } catch (error) {
      return handleAuthControllerError(res, req, 'AuthController.getMe', error, {
        fallbackMessage: GENERIC_SERVER_ERROR_MESSAGE,
        mask401Message: GENERIC_SESSION_ERROR_MESSAGE,
        allowClient4xxMessage: false,
      });
    }
  },

  // 5. [GET] /api/auth/profile
  getProfile: async (req, res) => {
    try {
      const maND = req.user?.maND || req.user?.MaND;
      const user = await AuthService.getCurrentUserProfile(maND);
      return successResponse(res, 'Lấy thông tin cá nhân thành công!', {
        user,
      });
    } catch (error) {
      return handleAuthControllerError(
        res,
        req,
        'AuthController.getProfile',
        error,
        {
          fallbackMessage: 'Không thể tải thông tin cá nhân lúc này!',
          mask401Message: GENERIC_SESSION_ERROR_MESSAGE,
          allowClient4xxMessage: false,
        }
      );
    }
  },

  // 6. [PUT] /api/auth/profile (Bỏ qua TenTK — không cho phép chỉnh sửa TenTK)
  updateProfile: async (req, res) => {
    try {
      const maND = req.user?.maND || req.user?.MaND;
      const {
        HoTen,
        GioiTinh,
        NamSinh,
        CCCD,
        NgayCap,
        NoiCap,
        SDT,
        Email,
        DiaChi,
        NgheNghiep,
      } = req.body || {};

      if (!HoTen || !SDT) {
        return errorResponse(
          res,
          'Vui lòng nhập đầy đủ Họ tên và Số điện thoại!',
          400
        );
      }

      if (
        GioiTinh !== undefined &&
        GioiTinh !== '' &&
        !VALID_GENDERS.includes(GioiTinh)
      ) {
        return errorResponse(
          res,
          'Giới tính không hợp lệ (chỉ chấp nhận Nam, Nữ hoặc Khác)!',
          400
        );
      }

      const currentProfile = await ThongTinCaNhanModel.getByMaND(maND);

      const effectiveNamSinhRaw =
        NamSinh !== undefined ? NamSinh : currentProfile?.NamSinh ?? null;
      const effectiveNgayCapRaw =
        NgayCap !== undefined ? NgayCap : currentProfile?.NgayCap ?? null;

      const dateCheck = validateBirthDateAndIssueDate(
        effectiveNamSinhRaw,
        effectiveNgayCapRaw
      );
      if (dateCheck.error) {
        return errorResponse(res, dateCheck.error, 400);
      }

      const cleanEmail = normalizePiiValue(Email, 'email');
      const cleanSDT = normalizePiiValue(SDT, 'sdt');
      const cleanCCCD = normalizePiiValue(CCCD, 'cccd');

      // Kiểm tra trùng Email, SĐT, CCCD bằng Blind Index
      const duplicate = await ThongTinCaNhanModel.checkDuplicate(maND, {
        Email: cleanEmail,
        SDT: cleanSDT,
        CCCD: cleanCCCD,
      });

      if (duplicate) {
        const matchedFields = [];
        if (cleanEmail && normalizePiiValue(duplicate.Email, 'email') === cleanEmail) {
          matchedFields.push('Email');
        }
        if (cleanSDT && normalizePiiValue(duplicate.SDT, 'sdt') === cleanSDT) {
          matchedFields.push('SDT');
        }
        if (cleanCCCD && normalizePiiValue(duplicate.CCCD, 'cccd') === cleanCCCD) {
          matchedFields.push('CCCD');
        }

        console.warn(
          JSON.stringify({
            level: 'WARN',
            timestamp: new Date().toISOString(),
            context: 'AuthController.updateProfile.duplicatePii',
            userId: maND,
            matchedFields,
          })
        );

        return errorResponse(res, GENERIC_DUPLICATE_PII_MESSAGE, 400);
      }

      const resolvedNoiCap =
        NoiCap !== undefined
          ? String(NoiCap || '').trim() || null
          : currentProfile?.NoiCap || null;

      await ThongTinCaNhanModel.upsertByMaND(maND, {
        HoTen: String(HoTen).trim(),
        GioiTinh: GioiTinh || currentProfile?.GioiTinh || 'Nam',
        NamSinh: dateCheck.namSinh,
        CCCD:
          CCCD !== undefined
            ? cleanCCCD || null
            : currentProfile?.CCCD || null,
        NgayCap: dateCheck.ngayCap,
        NoiCap: resolvedNoiCap,
        SDT: cleanSDT,
        Email:
          Email !== undefined
            ? cleanEmail || null
            : currentProfile?.Email || null,
        DiaChi:
          DiaChi !== undefined
            ? String(DiaChi || '').trim() || null
            : currentProfile?.DiaChi || null,
        NgheNghiep:
          NgheNghiep !== undefined
            ? String(NgheNghiep || '').trim() || null
            : currentProfile?.NgheNghiep || null,
      });

      const updatedUser = await AuthService.getCurrentUserProfile(maND);
      return successResponse(res, 'Cập nhật thông tin cá nhân thành công!', {
        user: updatedUser,
      });
    } catch (error) {
      if (error?.code === 'ER_DUP_ENTRY') {
        logServerError('AuthController.updateProfile.ER_DUP_ENTRY', req, error);
        return errorResponse(res, GENERIC_DUPLICATE_PII_MESSAGE, 400);
      }
      return handleAuthControllerError(
        res,
        req,
        'AuthController.updateProfile',
        error,
        {
          fallbackMessage: 'Không thể cập nhật thông tin cá nhân lúc này!',
        }
      );
    }
  },

  // 7. [PUT] /api/auth/change-password (Tăng TokenVersion + 1 & xóa cookie cũ để buộc đăng nhập lại)
  changePassword: async (req, res) => {
    try {
      const maND = req.user?.maND || req.user?.MaND;
      const { matKhauCu, matKhauMoi } = req.body || {};

      if (!matKhauCu || !matKhauMoi) {
        return errorResponse(
          res,
          'Vui lòng nhập đầy đủ mật khẩu hiện tại và mật khẩu mới!',
          400
        );
      }

      await AuthService.changePassword(maND, matKhauCu, matKhauMoi);
      clearAuthCookies(res);

      return successResponse(
        res,
        'Đổi mật khẩu thành công! Vui lòng đăng nhập lại bằng mật khẩu mới.',
        { requireRelogin: true }
      );
    } catch (error) {
      return handleAuthControllerError(
        res,
        req,
        'AuthController.changePassword',
        error,
        {
          fallbackMessage: 'Không thể đổi mật khẩu lúc này, vui lòng thử lại sau!',
        }
      );
    }
  },

  // 8. [POST] /api/auth/forgot-password/send-otp
  sendForgotPasswordOtp: async (req, res) => {
    try {
      const email = normalizePiiValue(req.body?.email, 'email');
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return errorResponse(res, 'Vui lòng nhập địa chỉ Email hợp lệ!', 400);
      }

      const lastSentAt = otpCooldownStore.get(email) || 0;
      const now = Date.now();
      if (now - lastSentAt < OTP_RESEND_COOLDOWN_MS) {
        const waitSeconds = Math.ceil(
          (OTP_RESEND_COOLDOWN_MS - (now - lastSentAt)) / 1000
        );
        return errorResponse(
          res,
          `Vui lòng đợi ${waitSeconds} giây trước khi yêu cầu gửi lại mã xác thực!`,
          429
        );
      }
      otpCooldownStore.set(email, now);

      const profile = await ThongTinCaNhanModel.findByEmail(email);
      if (!profile || !profile.Email) {
        return successResponse(res, GENERIC_OTP_SENT_MESSAGE);
      }

      const account = await NguoiDungModel.findById(profile.MaND);
      if (!account || account.TrangThai !== 'HoatDong') {
        return successResponse(res, GENERIC_OTP_SENT_MESSAGE);
      }

      const otpCode = String(crypto.randomInt(100000, 1000000));
      const otpHash = crypto.createHash('sha256').update(otpCode).digest('hex');

      otpStore.set(email, {
        maND: account.MaND,
        otpHash,
        expiresAt: now + OTP_TTL_MS,
        attempts: 0,
        verified: false,
      });

      const targetEmail = String(profile.Email).trim();
      const hoTen = profile.HoTen || 'Người dùng';

      await sendResetOtpEmail(targetEmail, hoTen, otpCode);

      return successResponse(res, GENERIC_OTP_SENT_MESSAGE);
    } catch (error) {
      logServerError('AuthController.sendForgotPasswordOtp', req, error);
      return errorResponse(res, GENERIC_SERVER_ERROR_MESSAGE, 500);
    }
  },

  // 9. [POST] /api/auth/forgot-password/verify-otp
  verifyForgotPasswordOtp: async (req, res) => {
    try {
      const email = normalizePiiValue(req.body?.email, 'email');
      const otp = String(req.body?.otp || '').trim();

      const record = otpStore.get(email);
      if (!record || Date.now() > record.expiresAt) {
        otpStore.delete(email);
        return errorResponse(
          res,
          'Mã xác thực không chính xác hoặc đã hết hạn. Vui lòng kiểm tra lại!',
          400
        );
      }

      if (record.attempts >= MAX_OTP_ATTEMPTS) {
        otpStore.delete(email);
        return errorResponse(
          res,
          'Bạn đã nhập sai quá số lần quy định. Vui lòng yêu cầu gửi lại mã mới!',
          400
        );
      }

      const inputHash = crypto.createHash('sha256').update(otp).digest('hex');
      if (!isHashEqual(inputHash, record.otpHash)) {
        record.attempts += 1;
        return errorResponse(
          res,
          'Mã xác thực không chính xác hoặc đã hết hạn. Vui lòng kiểm tra lại!',
          400
        );
      }

      record.verified = true;
      otpStore.set(email, record);

      return successResponse(res, 'Xác thực mã OTP thành công!');
    } catch (error) {
      logServerError('AuthController.verifyForgotPasswordOtp', req, error);
      return errorResponse(
        res,
        'Không thể xác thực mã lúc này, vui lòng thử lại sau!',
        500
      );
    }
  },

  // 10. [POST] /api/auth/forgot-password/reset (Tăng TokenVersion + 1 khi đặt lại mật khẩu)
  resetPasswordWithOtp: async (req, res) => {
    try {
      const email = normalizePiiValue(req.body?.email, 'email');
      const otp = String(req.body?.otp || '').trim();
      const matKhauMoi = String(req.body?.matKhauMoi || '');

      const record = otpStore.get(email);
      if (!record || !record.verified || Date.now() > record.expiresAt) {
        otpStore.delete(email);
        return errorResponse(
          res,
          'Phiên khôi phục mật khẩu đã hết hạn. Vui lòng thực hiện lại!',
          400
        );
      }

      if (record.attempts >= MAX_OTP_ATTEMPTS) {
        otpStore.delete(email);
        return errorResponse(
          res,
          'Phiên khôi phục mật khẩu đã bị khóa do nhập sai quá nhiều lần. Vui lòng lấy mã mới!',
          400
        );
      }

      const inputHash = crypto.createHash('sha256').update(otp).digest('hex');
      if (!isHashEqual(inputHash, record.otpHash)) {
        record.attempts += 1;
        return errorResponse(res, 'Mã xác thực không hợp lệ!', 400);
      }

      if (!STRONG_PASSWORD_REGEX.test(matKhauMoi)) {
        return errorResponse(
          res,
          'Mật khẩu mới phải có ít nhất 8 ký tự, bao gồm chữ in hoa, chữ số và ký tự đặc biệt!',
          400
        );
      }

      const user = await NguoiDungModel.findById(record.maND);
      if (!user || user.TrangThai !== 'HoatDong') {
        otpStore.delete(email);
        return errorResponse(
          res,
          'Phiên khôi phục mật khẩu không hợp lệ. Vui lòng thử lại!',
          400
        );
      }

      if (user.MatKhau) {
        const isSameAsOld = await comparePassword(matKhauMoi, user.MatKhau);
        if (isSameAsOld) {
          return errorResponse(
            res,
            'Mật khẩu mới phải khác với mật khẩu đang sử dụng!',
            400
          );
        }
      }

      const hashedNewPass = await hashPassword(matKhauMoi);
      await NguoiDungModel.updatePassword(record.maND, hashedNewPass, {
        bumpTokenVersion: true,
      });

      otpStore.delete(email);

      return successResponse(res, 'Cập nhật mật khẩu mới thành công!');
    } catch (error) {
      logServerError('AuthController.resetPasswordWithOtp', req, error);
      return errorResponse(
        res,
        'Không thể đặt lại mật khẩu lúc này, vui lòng thử lại sau!',
        500
      );
    }
  },
};

module.exports = AuthController;