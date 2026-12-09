// server/src/middlewares/error.middleware.js
const { errorResponse } = require('../utils/response.util');

const GENERIC_SERVER_ERROR_MESSAGE =
  'Hệ thống tạm thời chưa thể xử lý yêu cầu, vui lòng thử lại sau!';

const SYSTEM_ERROR_NAMES = new Set([
  'TypeError',
  'ReferenceError',
  'SyntaxError',
  'RangeError',
  'URIError',
  'EvalError',
  'AggregateError',
]);

const JWT_ERROR_NAMES = new Set([
  'TokenExpiredError',
  'JsonWebTokenError',
  'NotBeforeError',
]);

function isInternalSystemError(err) {
  if (!err) return true;
  if (SYSTEM_ERROR_NAMES.has(err.name)) return true;
  if (err.sql || err.sqlState || err.errno) return true;
  if (
    typeof err.code === 'string' &&
    (err.code.startsWith('ER_') ||
      err.code.startsWith('ECONN') ||
      err.code.startsWith('ETIMEDOUT') ||
      err.code === 'ENOTFOUND' ||
      err.code === 'EAI_AGAIN' ||
      err.code === 'PROTOCOL_CONNECTION_LOST')
  ) {
    return true;
  }
  const status = Number(err.statusCode || err.status);
  return !Number.isInteger(status) || status < 400 || status >= 500;
}

const errorHandler = (err, req, res, next) => {
  // Ghi đầy đủ chi tiết kỹ thuật lên Render Logs (stderr) để dev tra cứu
  console.error(
    JSON.stringify({
      level: 'ERROR',
      timestamp: new Date().toISOString(),
      context: 'GlobalErrorHandler',
      method: req?.method || null,
      path: req?.originalUrl || null,
      userId: req?.user?.maND || req?.user?.MaND || null,
      statusCode: err?.statusCode || err?.status || 500,
      errorName: err?.name || null,
      errorType: err?.type || null,
      code: err?.code || null,
      errno: err?.errno || null,
      sqlState: err?.sqlState || null,
      message: err?.message || String(err),
      stack: err?.stack || null,
    })
  );

  if (res.headersSent) {
    return next(err);
  }

  // 1. Lỗi cú pháp JSON trong request body
  if (
    err?.type === 'entity.parse.failed' ||
    (err instanceof SyntaxError && err?.status === 400 && 'body' in err)
  ) {
    return errorResponse(
      res,
      'Dữ liệu gửi lên không đúng định dạng hợp lệ!',
      400
    );
  }

  // 2. Lỗi dung lượng request vượt giới hạn Express
  if (err?.type === 'entity.too.large' || err?.status === 413) {
    return errorResponse(
      res,
      'Dung lượng dữ liệu gửi lên vượt quá giới hạn cho phép!',
      413
    );
  }

  // 3. Lỗi upload file từ Multer (không để lộ tên field hay chi tiết nội bộ)
  if (err?.name === 'MulterError') {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return errorResponse(
        res,
        'Kích thước tệp tải lên vượt quá giới hạn cho phép!',
        400
      );
    }
    return errorResponse(
      res,
      'Tệp tải lên không hợp lệ hoặc vượt quá số lượng cho phép!',
      400
    );
  }

  // 4. Lỗi xác thực JWT
  if (JWT_ERROR_NAMES.has(err?.name)) {
    return errorResponse(
      res,
      'Phiên đăng nhập đã hết hạn hoặc không hợp lệ!',
      401
    );
  }

  // 5. Lỗi ràng buộc dữ liệu SQL phổ biến (đồng bộ 409 Conflict với Safe Delete V2-Clean)
  if (err?.code === 'ER_DUP_ENTRY' || err?.errno === 1062) {
    return errorResponse(
      res,
      'Dữ liệu bị trùng lặp trong hệ thống, vui lòng kiểm tra lại!',
      409
    );
  }

  if (err?.code === 'ER_ROW_IS_REFERENCED_2' || err?.errno === 1451) {
    return errorResponse(
      res,
      'Không thể xóa hoặc thực hiện thao tác vì dữ liệu đang được liên kết ở mục khác!',
      409
    );
  }

  // 6. Chặn mọi lỗi hệ thống / lỗi nội bộ trả ra ngoài
  if (isInternalSystemError(err)) {
    return errorResponse(res, GENERIC_SERVER_ERROR_MESSAGE, 500);
  }

  // 7. Chỉ cho phép trả thông báo nghiệp vụ từ các lỗi 4xx có chủ đích
  const statusCode = Number(err.statusCode || err.status);
  const safeMessage =
    typeof err.message === 'string' && err.message.trim()
      ? err.message
      : GENERIC_SERVER_ERROR_MESSAGE;

  return errorResponse(res, safeMessage, statusCode);
};

module.exports = errorHandler;