// server/src/middlewares/auth.middleware.js
const {
  verifyAccessToken,
  extractTokenFromRequest,
} = require('../utils/jwt.util');
const NguoiDungModel = require('../app/models/nguoiDung.model');
const { errorResponse } = require('../utils/response.util');
const { ROLES } = require('../utils/constants.util');

const JWT_EXPECTED_ERRORS = new Set([
  'TokenExpiredError',
  'JsonWebTokenError',
  'NotBeforeError',
]);

function logAuthEvent(level, context, req, details = {}) {
  const logger = level === 'ERROR' ? console.error : console.warn;
  logger(
    JSON.stringify({
      level,
      timestamp: new Date().toISOString(),
      context,
      method: req?.method || null,
      path: req?.originalUrl || null,
      userId: req?.user?.maND || req?.user?.MaND || null,
      ...details,
    })
  );
}

// 1. Middleware kiểm tra đăng nhập + đối chiếu TokenVersion, TrangThai & DeletedAt trong DB
const verifyToken = async (req, res, next) => {
  try {
    const token = extractTokenFromRequest(req);

    if (!token) {
      return errorResponse(res, 'Vui lòng đăng nhập để tiếp tục!', 401);
    }

    const decoded = verifyAccessToken(token);
    const maND = Number(decoded?.maND ?? decoded?.MaND ?? 0);
    const tokenVersion = Number(decoded?.tv);

    if (
      !decoded ||
      !Number.isInteger(maND) ||
      maND <= 0 ||
      !Number.isInteger(tokenVersion) ||
      tokenVersion <= 0
    ) {
      logAuthEvent('WARN', 'AuthMiddleware.verifyToken', req, {
        reason: 'INVALID_TOKEN_PAYLOAD',
      });
      return errorResponse(
        res,
        'Phiên đăng nhập đã hết hạn hoặc không hợp lệ!',
        401
      );
    }

    const authState = await NguoiDungModel.findAuthStateById(maND);
    if (!authState) {
      logAuthEvent('WARN', 'AuthMiddleware.verifyToken', req, {
        reason: 'USER_NOT_FOUND',
        tokenMaND: maND,
      });
      return errorResponse(
        res,
        'Phiên đăng nhập đã hết hạn hoặc tài khoản không tồn tại!',
        401
      );
    }

    if (authState.DeletedAt !== null) {
      logAuthEvent('WARN', 'AuthMiddleware.verifyToken', req, {
        reason: 'ACCOUNT_ARCHIVED',
        tokenMaND: maND,
      });
      return errorResponse(
        res,
        'Tài khoản đã ngừng hoạt động hoặc đã bị lưu trữ!',
        401
      );
    }

    if (authState.TrangThai !== 'HoatDong') {
      logAuthEvent('WARN', 'AuthMiddleware.verifyToken', req, {
        reason: 'ACCOUNT_INACTIVE',
        tokenMaND: maND,
        trangThai: authState.TrangThai,
      });
      return errorResponse(
        res,
        'Tài khoản đã bị khóa hoặc ngừng hoạt động!',
        401
      );
    }

    if (Number(authState.TokenVersion) !== tokenVersion) {
      logAuthEvent('WARN', 'AuthMiddleware.verifyToken', req, {
        reason: 'TOKEN_VERSION_MISMATCH',
        tokenMaND: maND,
        tokenTv: tokenVersion,
        dbTv: Number(authState.TokenVersion),
      });
      return errorResponse(
        res,
        'Phiên đăng nhập đã bị thu hồi, vui lòng đăng nhập lại!',
        401
      );
    }

    req.user = {
      ...decoded,
      maND: authState.MaND,
      MaND: authState.MaND,
      tenTK: authState.TenTK,
      quyen: authState.Quyen,
      Quyen: authState.Quyen,
      tv: Number(authState.TokenVersion),
    };
    return next();
  } catch (error) {
    const isExpectedJwtErr = JWT_EXPECTED_ERRORS.has(error?.name);
    logAuthEvent(
      isExpectedJwtErr ? 'WARN' : 'ERROR',
      'AuthMiddleware.verifyToken',
      req,
      {
        errorName: error?.name || null,
        message: error?.message || String(error),
        stack: isExpectedJwtErr ? undefined : error?.stack || null,
      }
    );

    return errorResponse(
      res,
      'Phiên đăng nhập đã hết hạn hoặc không hợp lệ!',
      401
    );
  }
};

// 2. Middleware phân quyền theo Vai trò (ChuTro, QuanLy, KhachThue)
const authorizeRoles = (...allowedRoles) => {
  return (req, res, next) => {
    const userRole = req.user?.quyen || req.user?.Quyen;
    if (!req.user || !allowedRoles.includes(userRole)) {
      logAuthEvent('WARN', 'AuthMiddleware.authorizeRoles', req, {
        reason: 'FORBIDDEN_ROLE',
        userRole: userRole || null,
        allowedRoles,
      });
      return errorResponse(
        res,
        'Bạn không có quyền truy cập vào chức năng này!',
        403
      );
    }
    return next();
  };
};

// 3. Middleware kiểm tra quyền quản lý Khu trọ (Fail-closed)
const checkKhuTroAccess = (req, res, next) => {
  if (!req.user) {
    return errorResponse(res, 'Vui lòng đăng nhập để tiếp tục!', 401);
  }

  const quyen = req.user?.quyen || req.user?.Quyen;
  if (quyen === ROLES.CHU_TRO) {
    return next();
  }

  const rawMaKhu =
    req.params?.maKhu ??
    req.body?.MaKhu ??
    req.body?.maKhu ??
    req.query?.maKhu;
  const maKhu =
    rawMaKhu !== undefined && rawMaKhu !== null && String(rawMaKhu).trim() !== ''
      ? Number(rawMaKhu)
      : null;

  if (quyen === ROLES.QUAN_LY) {
    const khuQuanLyIds = Array.isArray(req.user?.khuQuanLyIds)
      ? req.user.khuQuanLyIds.map(Number)
      : [];

    if (!maKhu) {
      return next();
    }

    if (Number.isInteger(maKhu) && khuQuanLyIds.includes(maKhu)) {
      return next();
    }

    logAuthEvent('WARN', 'AuthMiddleware.checkKhuTroAccess', req, {
      reason: 'FORBIDDEN_KHU_TRO',
      requestedMaKhu: maKhu,
      hasKhuIdsInToken: Array.isArray(req.user?.khuQuanLyIds),
    });

    return errorResponse(
      res,
      'Bạn chỉ được phép quản lý khu trọ do mình phụ trách!',
      403
    );
  }

  logAuthEvent('WARN', 'AuthMiddleware.checkKhuTroAccess', req, {
    reason: 'FORBIDDEN_ROLE',
    userRole: quyen || null,
  });

  return errorResponse(res, 'Không đủ quyền thực hiện thao tác này!', 403);
};

module.exports = {
  verifyToken,
  authorizeRoles,
  checkKhuTroAccess,
};