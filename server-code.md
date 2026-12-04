This file is a merged representation of a subset of the codebase, containing files not matching ignore patterns, combined into a single document by Repomix.

# File Summary

## Purpose
This file contains a packed representation of a subset of the repository's contents that is considered the most important context.
It is designed to be easily consumable by AI systems for analysis, code review,
or other automated processes.

## File Format
The content is organized as follows:
1. This summary section
2. Repository information
3. Directory structure
4. Repository files (if enabled)
5. Multiple file entries, each consisting of:
  a. A header with the file path (## File: path/to/file)
  b. The full contents of the file in a code block

## Usage Guidelines
- This file should be treated as read-only. Any changes should be made to the
  original repository files, not this packed version.
- When processing this file, use the file path to distinguish
  between different files in the repository.
- Be aware that this file may contain sensitive information. Handle it with
  the same level of security as you would the original repository.

## Notes
- Some files may have been excluded based on .gitignore rules and Repomix's configuration
- Binary files are not included in this packed representation. Please refer to the Repository Structure section for a complete list of file paths, including binary files
- Files matching these patterns are excluded: **/.env*, **/uploads/**, **/*.log, **/*.pem
- Files matching patterns in .gitignore are excluded
- Files matching default ignore patterns are excluded
- Files are sorted by Git change count (files with more changes are at the bottom)

# Directory Structure
````
scripts/
  migratePiiAndTenTK.js
src/
  app/
    config/
      cloudinary.config.js
      env.config.js
    controllers/
      aiChat.controller.js
      auth.controller.js
      datPhong.controller.js
      dichVu.controller.js
      dienNuoc.controller.js
      hoaDon.controller.js
      hopDong.controller.js
      khachThue.controller.js
      khuTro.controller.js
      phongTro.controller.js
      tamTru.controller.js
      thanhToan.controller.js
      theRaVao.controller.js
      thongBao.controller.js
      thongKe.controller.js
      tienIch.controller.js
      tinDang.controller.js
    models/
      aiChat.model.js
      anhPhong.model.js
      chiSoDienNuoc.model.js
      chiTietHopDong.model.js
      chiTietPhiDichVu.model.js
      chiTietTienIch.model.js
      datPhong.model.js
      giaDienNuoc.model.js
      hoaDon.model.js
      hopDong.model.js
      khuTro.model.js
      lichSuThe.model.js
      nguoiDung.model.js
      phatSinh.model.js
      phiDichVu.model.js
      phongTro.model.js
      tamTru.model.js
      thanhToan.model.js
      theRaVao.model.js
      thongBao.model.js
      thongTinCaNhan.model.js
      thongTinThanhToan.model.js
      tienIch.model.js
      tinDang.model.js
  database/
    db.js
    qltro_tidb.sql
  jobs/
    datPhong.cron.js
  middlewares/
    auth.middleware.js
    error.middleware.js
  routers/
    aiChat.router.js
    auth.router.js
    datPhong.router.js
    dichVu.router.js
    dienNuoc.router.js
    hoaDon.router.js
    hopDong.router.js
    index.js
    khachThue.router.js
    khuTro.router.js
    phongTro.router.js
    tamTru.router.js
    thanhToan.router.js
    theRaVao.router.js
    thongBao.router.js
    thongKe.router.js
    tienIch.router.js
    tinDang.router.js
  services/
    aiChat.service.js
    auth.service.js
    socket.service.js
    theRaVao.service.js
    thongBao.service.js
  utils/
    constants.util.js
    crypto.util.js
    jwt.util.js
    mail.util.js
    response.util.js
    tamTru.util.js
    validator.util.js
  app.js
.gitignore
package.json
````

# Files

## File: scripts/migratePiiAndTenTK.js
````javascript
require('dotenv').config();
const db = require('../src/database/db');
const {
  TEN_TK_DOMAIN,
  isAesEncrypted,
  encryptAES,
  decryptAES,
  normalizePiiValue,
  hashPII,
  generateRandomTenTK,
} = require('../src/utils/crypto.util');

const YEAR_PREFIX = '26'; // 2 số cuối năm 2026

// Ánh xạ cố định cho 4 tài khoản Chủ trọ & Quản lý (dải dự phòng 0000 - 0004)
const RESERVED_ADMIN_TENTK = {
  1: `xt${YEAR_PREFIX}0000${TEN_TK_DOMAIN}`, // ChuTro - Nguyễn Thị Quỳnh Dư
  2: `xt${YEAR_PREFIX}0001${TEN_TK_DOMAIN}`, // QuanLy - Trần Tuấn Nghĩa
  3: `xt${YEAR_PREFIX}0002${TEN_TK_DOMAIN}`, // QuanLy - Phạm Văn Nhật Nguyên
  4: `xt${YEAR_PREFIX}0003${TEN_TK_DOMAIN}`, // QuanLy - Lê Hoàng Nam
};

async function migrate() {
  const connection = await db.getConnection();

  try {
    await connection.beginTransaction();

    const [rows] = await connection.execute(`
      SELECT
        nd.MaND, nd.TenTK, nd.Quyen,
        tt.MaTT, tt.HoTen, tt.CCCD, tt.SDT, tt.Email, tt.NoiCap, tt.DiaChi
      FROM NguoiDung nd
      LEFT JOIN ThongTinCaNhan tt ON nd.MaND = tt.MaND
      ORDER BY nd.MaND ASC
    `);

    const usedTenTKs = new Set(Object.values(RESERVED_ADMIN_TENTK));
    // Giữ lại các TenTK đã đúng định dạng mới nếu script được chạy lại
    for (const row of rows) {
      if (row.TenTK && /^xt\d{6,}@thexomtro\.com\.vn$/i.test(row.TenTK)) {
        usedTenTKs.add(row.TenTK.toLowerCase());
      }
    }

    const summary = [];

    for (const row of rows) {
      // 1. Lấy bản rõ hiện tại (an toàn kể cả khi chạy lại nhiều lần)
      const plainCCCD = row.CCCD && isAesEncrypted(row.CCCD) ? decryptAES(row.CCCD) : row.CCCD;
      const plainSDT = row.SDT && isAesEncrypted(row.SDT) ? decryptAES(row.SDT) : row.SDT;
      const plainNoiCap = row.NoiCap && isAesEncrypted(row.NoiCap) ? decryptAES(row.NoiCap) : row.NoiCap;
      const plainDiaChi = row.DiaChi && isAesEncrypted(row.DiaChi) ? decryptAES(row.DiaChi) : row.DiaChi;

      let plainEmail = row.Email && isAesEncrypted(row.Email) ? decryptAES(row.Email) : row.Email;
      // Nếu Email trong ThongTinCaNhan bị trống, cứu từ TenTK cũ (nếu TenTK cũ là email cá nhân)
      if (!plainEmail && row.TenTK && !row.TenTK.toLowerCase().endsWith(TEN_TK_DOMAIN)) {
        plainEmail = row.TenTK.trim().toLowerCase();
      }

      // 2. Xác định TenTK mới
      let newTenTK = row.TenTK;
      if (RESERVED_ADMIN_TENTK[row.MaND]) {
        newTenTK = RESERVED_ADMIN_TENTK[row.MaND];
      } else if (!newTenTK || !/^xt\d{6,}@thexomtro\.com\.vn$/i.test(newTenTK)) {
        let candidate = '';
        do {
          candidate = generateRandomTenTK(YEAR_PREFIX, 4);
        } while (usedTenTKs.has(candidate));
        newTenTK = candidate;
      }
      usedTenTKs.add(newTenTK);

      // 3. Cập nhật NguoiDung.TenTK
      if (newTenTK !== row.TenTK) {
        await connection.execute(
          'UPDATE NguoiDung SET TenTK = ? WHERE MaND = ?',
          [newTenTK, row.MaND]
        );
      }

      // 4. Mã hóa 5 cột nhạy cảm + sinh 3 cột Blind Index trong ThongTinCaNhan
      if (row.MaTT) {
        const cleanCCCD = normalizePiiValue(plainCCCD, 'cccd') || null;
        const cleanSDT = normalizePiiValue(plainSDT, 'sdt') || null;
        const cleanEmail = normalizePiiValue(plainEmail, 'email') || null;

        await connection.execute(
          `UPDATE ThongTinCaNhan
           SET CCCD = ?, CCCDHash = ?,
               SDT = ?, SDTHash = ?,
               Email = ?, EmailHash = ?,
               NoiCap = ?, DiaChi = ?
           WHERE MaTT = ?`,
          [
            cleanCCCD ? encryptAES(cleanCCCD) : null,
            hashPII(cleanCCCD, 'cccd'),
            cleanSDT ? encryptAES(cleanSDT) : null,
            hashPII(cleanSDT, 'sdt'),
            cleanEmail ? encryptAES(cleanEmail) : null,
            hashPII(cleanEmail, 'email'),
            plainNoiCap ? encryptAES(plainNoiCap.trim()) : null,
            plainDiaChi ? encryptAES(plainDiaChi.trim()) : null,
            row.MaTT,
          ]
        );
      }

      summary.push({
        MaND: row.MaND,
        Quyen: row.Quyen,
        HoTen: row.HoTen || '(Chưa có hồ sơ)',
        TenTK: newTenTK,
        EmailGoc: plainEmail || '',
      });
    }

    await connection.commit();
    console.table(summary);
    console.log(`Hoàn tất cập nhật ${summary.length} tài khoản và mã hóa ThongTinCaNhan!`);
  } catch (error) {
    await connection.rollback();
    console.error('Lỗi migrate (đã rollback toàn bộ, DB không bị thay đổi):', error);
    process.exitCode = 1;
  } finally {
    connection.release();
    process.exit();
  }
}

migrate();
````

## File: src/app/config/cloudinary.config.js
````javascript
const cloudinary = require('cloudinary').v2;
const { CloudinaryStorage } = require('multer-storage-cloudinary');
const multer = require('multer');
const env = require('./env.config');

// 1. Kết nối Cloudinary với thông số từ .env
cloudinary.config({
  cloud_name: env.cloudinary.cloudName,
  api_key: env.cloudinary.apiKey,
  api_secret: env.cloudinary.apiSecret,
});

// 2. Cấu hình kho lưu trữ tự động cho Ảnh Phòng Trọ
const phongStorage = new CloudinaryStorage({
  cloudinary: cloudinary,
  params: {
    folder: 'xomtro/phong', // Tự động tạo thư mục xomtro/phong trên Cloud
    allowed_formats: ['jpg', 'jpeg', 'png', 'webp'],
    transformation: [{ width: 1200, crop: 'limit', quality: 'auto' }], // Tự động tối ưu dung lượng
  },
});

// 3. Cấu hình kho lưu trữ cho Ảnh Minh Chứng Thanh Toán (Bill)
const billStorage = new CloudinaryStorage({
  cloudinary: cloudinary,
  params: {
    folder: 'xomtro/bills',
    allowed_formats: ['jpg', 'jpeg', 'png', 'webp'],
  },
});

const uploadAnhPhong = multer({
  storage: phongStorage,
  limits: { fileSize: 5 * 1024 * 1024 }, // Giới hạn 5MB/ảnh
});

const uploadAnhBill = multer({
  storage: billStorage,
  limits: { fileSize: 5 * 1024 * 1024 },
});

// ============================================================================
// 4. HÀM TỰ ĐỘNG TRÍCH XUẤT PUBLIC_ID TỪ URL VÀ XÓA ẢNH TRÊN CLOUDINARY
// (Điểm cộng lớn: Không cần sửa cấu trúc bảng AnhPhong chỉ có cột DuongDan!)
// ============================================================================
/**
 * Ví dụ URL lưu trong cột DuongDan:
 * "https://res.cloudinary.com/demo/image/upload/v17100000/xomtro/phong/abc123xyz.jpg"
 * -> Hàm sẽ tự động tách lấy public_id là: "xomtro/phong/abc123xyz" để xóa trên Cloud
 */
const deleteImageFromCloudinary = async (imageUrl) => {
  try {
    if (!imageUrl || !imageUrl.includes('cloudinary.com')) {
      return false; // Bỏ qua nếu là ảnh dữ liệu mẫu cũ (/uploads/phong/...)
    }

    // Tách phần sau "/upload/"
    const parts = imageUrl.split('/upload/');
    if (parts.length < 2) return false;

    // Bỏ phần version (ví dụ: v1712345678/) và bỏ đuôi mở rộng (.jpg, .png)
    const pathAfterUpload = parts[1].replace(/^v\d+\//, '');
    const publicId = pathAfterUpload.substring(0, pathAfterUpload.lastIndexOf('.'));

    if (!publicId) return false;

    const result = await cloudinary.uploader.destroy(publicId);
    console.log(`🗑️ Đã xóa ảnh trên Cloudinary [${publicId}]:`, result.result);
    return result.result === 'ok';
  } catch (error) {
    console.error('❌ Lỗi khi xóa ảnh trên Cloudinary:', error.message);
    return false;
  }
};

module.exports = {
  cloudinary,
  uploadAnhPhong,
  uploadAnhBill,
  deleteImageFromCloudinary,
};
````

## File: src/app/config/env.config.js
````javascript
// server/src/app/config/env.config.js
const path = require('path');
require('dotenv').config();

// Ép tiến trình Node.js chạy mặc định theo giờ Việt Nam (UTC+7)
process.env.TZ = process.env.TZ || 'Asia/Ho_Chi_Minh';

module.exports = {
  port: process.env.PORT || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  clientUrl: process.env.CLIENT_URL || 'http://localhost:3000',
  db: {
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT) || 4000,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    enableSsl: process.env.DB_ENABLE_SSL === 'true',
    timezone: process.env.DB_TIMEZONE || '+07:00',
    // Trỏ trực tiếp tới file isrgrootx1.pem nằm cùng thư mục config
    caPath: path.join(__dirname, 'isrgrootx1.pem'),
  },
  jwt: {
    accessSecret: process.env.JWT_ACCESS_SECRET,
    refreshSecret: process.env.JWT_REFRESH_SECRET,
    accessExpires: process.env.JWT_ACCESS_EXPIRES || '1d',
    refreshExpires: process.env.JWT_REFRESH_EXPIRES || '7d',
  },
  cloudinary: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME,
    apiKey: process.env.CLOUDINARY_API_KEY,
    apiSecret: process.env.CLOUDINARY_API_SECRET,
  },
  aesSecretKey: process.env.AES_SECRET_KEY,
  aesSecretKey: process.env.AES_SECRET_KEY,
  piiHmacSecret: process.env.PII_HMAC_SECRET,
  iotDeviceKey: process.env.IOT_DEVICE_KEY,
  gemini: {
    apiKey: process.env.GEMINI_API_KEY || '',
    model: process.env.GEMINI_MODEL || 'gemini-3.0-flash',
  },
};
````

## File: src/app/controllers/aiChat.controller.js
````javascript
// server/src/app/controllers/aiChat.controller.js
const AiChatService = require('../../services/aiChat.service');

const AiChatController = {
  // [POST] /api/ai-chat
  chatWithAi: async (req, res) => {
    try {
      const { message, history } = req.body;

      if (!message || !String(message).trim()) {
        return res.status(400).json({
          success: false,
          message: 'Vui lòng nhập nội dung câu hỏi cần tư vấn!',
        });
      }

      const question = String(message).trim().slice(0, 500);
      const result = await AiChatService.consultWithRag(question, history || []);

      return res.status(200).json({
        success: true,
        data: {
          reply: result.reply,
          suggestedRooms: result.suggestedRooms || [],
          suggestedQuestions: result.suggestedQuestions || [],
        },
      });
    } catch (error) {
      console.error('Lỗi tại AiChatController.chatWithAi:', error);
      return res.status(500).json({
        success: false,
        message: 'Trợ lý AI đang bận, vui lòng thử lại sau giây lát!',
      });
    }
  },
};

module.exports = AiChatController;
````

## File: src/app/controllers/auth.controller.js
````javascript
// server/src/app/controllers/auth.controller.js
const crypto = require('crypto');
const AuthService = require('../../services/auth.service');
const NguoiDungModel = require('../models/nguoiDung.model');
const ThongTinCaNhanModel = require('../models/thongTinCaNhan.model');
const {
  setAuthCookies,
  clearAuthCookies,
  verifyRefreshToken,
  generateAccessToken,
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

const STRONG_PASSWORD_REGEX =
  /^(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?~`]).{8,}$/;

const GENERIC_OTP_SENT_MESSAGE =
  'Nếu địa chỉ Email này có trong hệ thống, mã xác thực gồm 6 chữ số đã được gửi đến hộp thư của bạn. Vui lòng kiểm tra!';

const escapeHtml = (str = '') =>
  String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const isHashEqual = (hashA, hashB) => {
  if (!hashA || !hashB || hashA.length !== hashB.length) return false;
  return crypto.timingSafeEqual(Buffer.from(hashA, 'hex'), Buffer.from(hashB, 'hex'));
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
    throw new Error(`Brevo API error: ${errText}`);
  }
}

const AuthController = {
  // 1. [POST] /api/auth/login
  login: async (req, res, next) => {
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
      next(error);
    }
  },

  // 2. [POST] /api/auth/logout
  logout: async (req, res) => {
    try {
      if (typeof clearAuthCookies === 'function') {
        try {
          clearAuthCookies(res);
        } catch {
          // Bỏ qua nếu hàm clearAuthCookies gặp lỗi cấu hình
        }
      }

      const isProduction =
        process.env.NODE_ENV === 'production' || Boolean(process.env.RENDER);
      const clearOptions = {
        httpOnly: true,
        secure: isProduction,
        sameSite: isProduction ? 'none' : 'lax',
        path: '/',
      };

      res.clearCookie('accessToken', clearOptions);
      res.clearCookie('refreshToken', clearOptions);

      return successResponse(res, 'Đăng xuất thành công!', null);
    } catch {
      return successResponse(res, 'Đăng xuất thành công!', null);
    }
  },

  // 3. [POST] /api/auth/refresh-token
  refreshToken: async (req, res, next) => {
    try {
      const token = req.cookies?.refreshToken || req.body?.refreshToken;
      if (!token) {
        return errorResponse(res, 'Phiên đăng nhập đã hết hạn!', 401);
      }

      const decoded =
        typeof verifyRefreshToken === 'function'
          ? verifyRefreshToken(token)
          : null;
      const maND = decoded?.maND || decoded?.MaND;
      if (!maND) {
        return errorResponse(res, 'Phiên đăng nhập không hợp lệ!', 401);
      }

      const user = await AuthService.getCurrentUserProfile(maND);
      const newAccessToken = generateAccessToken({
        maND: user.MaND,
        tenTK: user.TenTK,
        hoTen: user.HoTen,
        quyen: user.Quyen,
      });

      if (typeof setAuthCookies === 'function') {
        setAuthCookies(res, newAccessToken, token);
      }

      return successResponse(res, 'Làm mới phiên đăng nhập thành công!', {
        accessToken: newAccessToken,
        user,
      });
    } catch (error) {
      next(error);
    }
  },

  // Thông tin liên hệ hỗ trợ (đã giải mã SĐT của Chủ trọ & Quản lý)
  getSupportContacts: async (req, res) => {
    try {
      const db = require('../../database/db');

      const [[chuTroRows], [khuTroRows]] = await Promise.all([
        db.execute(`
          SELECT COALESCE(tt.HoTen, nd.TenTK) AS HoTen, tt.SDT
          FROM NguoiDung nd
          LEFT JOIN ThongTinCaNhan tt ON nd.MaND = tt.MaND
          WHERE nd.Quyen = 'ChuTro'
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
          LEFT JOIN NguoiDung nd ON k.MaND = nd.MaND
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
      console.error('Lỗi lấy thông tin liên hệ hỗ trợ:', error);
      return res.status(500).json({
        success: false,
        message: 'Không thể lấy thông tin liên hệ hỗ trợ lúc này.',
      });
    }
  },

  refresh: async (req, res, next) => {
    return AuthController.refreshToken(req, res, next);
  },

  // 4. [GET] /api/auth/me
  getMe: async (req, res, next) => {
    try {
      const maND = req.user?.maND || req.user?.MaND;
      const user = await AuthService.getCurrentUserProfile(maND);
      return successResponse(res, 'Lấy thông tin phiên đăng nhập thành công!', {
        user,
      });
    } catch (error) {
      next(error);
    }
  },

  // 5. [GET] /api/auth/profile
  getProfile: async (req, res, next) => {
    try {
      const maND = req.user?.maND || req.user?.MaND;
      const user = await AuthService.getCurrentUserProfile(maND);
      return successResponse(res, 'Lấy thông tin cá nhân thành công!', {
        user,
      });
    } catch (error) {
      next(error);
    }
  },

  // 6. [PUT] /api/auth/profile (Bỏ qua TenTK — không cho phép chỉnh sửa TenTK)
  updateProfile: async (req, res, next) => {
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
      } = req.body;

      if (!HoTen || !SDT) {
        return errorResponse(
          res,
          'Vui lòng nhập đầy đủ Họ tên và Số điện thoại!',
          400
        );
      }

      const currentProfile = await ThongTinCaNhanModel.getByMaND(maND);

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
        if (cleanEmail && normalizePiiValue(duplicate.Email, 'email') === cleanEmail) {
          return errorResponse(
            res,
            'Địa chỉ Email này đã được sử dụng bởi tài khoản khác!',
            400
          );
        }
        if (cleanSDT && normalizePiiValue(duplicate.SDT, 'sdt') === cleanSDT) {
          return errorResponse(
            res,
            'Số điện thoại này đã được đăng ký cho tài khoản khác!',
            400
          );
        }
        if (cleanCCCD && normalizePiiValue(duplicate.CCCD, 'cccd') === cleanCCCD) {
          return errorResponse(
            res,
            'Số CCCD này đã tồn tại trên hệ thống!',
            400
          );
        }
      }

      await ThongTinCaNhanModel.upsertByMaND(maND, {
        HoTen: String(HoTen).trim(),
        GioiTinh: GioiTinh || currentProfile?.GioiTinh || 'Nam',
        NamSinh: NamSinh ? Number(NamSinh) : currentProfile?.NamSinh || null,
        CCCD: CCCD !== undefined ? cleanCCCD || null : currentProfile?.CCCD || null,
        NgayCap: NgayCap !== undefined ? NgayCap || null : currentProfile?.NgayCap || null,
        NoiCap:
          NoiCap !== undefined
            ? String(NoiCap).trim()
            : currentProfile?.NoiCap || 'Cục Cảnh sát QLHC về TTXH',
        SDT: cleanSDT,
        Email: Email !== undefined ? cleanEmail || null : currentProfile?.Email || null,
        DiaChi:
          DiaChi !== undefined
            ? String(DiaChi).trim()
            : currentProfile?.DiaChi || null,
        NgheNghiep:
          NgheNghiep !== undefined
            ? String(NgheNghiep).trim()
            : currentProfile?.NgheNghiep || null,
      });

      const updatedUser = await AuthService.getCurrentUserProfile(maND);
      return successResponse(res, 'Cập nhật thông tin cá nhân thành công!', {
        user: updatedUser,
      });
    } catch (error) {
      if (error.code === 'ER_DUP_ENTRY') {
        return errorResponse(
          res,
          'Thông tin Email, Số điện thoại hoặc CCCD đã được sử dụng bởi tài khoản khác!',
          400
        );
      }
      next(error);
    }
  },

  // 7. [PUT] /api/auth/change-password
  changePassword: async (req, res, next) => {
    try {
      const maND = req.user?.maND || req.user?.MaND;
      const { matKhauCu, matKhauMoi } = req.body;

      if (!matKhauCu || !matKhauMoi) {
        return errorResponse(
          res,
          'Vui lòng nhập đầy đủ mật khẩu hiện tại và mật khẩu mới!',
          400
        );
      }

      await AuthService.changePassword(maND, matKhauCu, matKhauMoi);
      return successResponse(res, 'Đổi mật khẩu thành công!', null);
    } catch (error) {
      next(error);
    }
  },

  // 8. [POST] /api/auth/forgot-password/send-otp
  // Chỉ tra cứu thuộc tính Email qua EmailHash + Chống Account Enumeration + Cooldown 60s
  sendForgotPasswordOtp: async (req, res) => {
    try {
      const email = normalizePiiValue(req.body?.email, 'email');
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return errorResponse(res, 'Vui lòng nhập địa chỉ Email hợp lệ!', 400);
      }

      // Chống spam yêu cầu gửi liên tục trên cùng 1 email
      const lastSentAt = otpCooldownStore.get(email) || 0;
      const now = Date.now();
      if (now - lastSentAt < OTP_RESEND_COOLDOWN_MS) {
        const waitSeconds = Math.ceil((OTP_RESEND_COOLDOWN_MS - (now - lastSentAt)) / 1000);
        return errorResponse(
          res,
          `Vui lòng đợi ${waitSeconds} giây trước khi yêu cầu gửi lại mã xác thực!`,
          429
        );
      }
      otpCooldownStore.set(email, now);

      // Tra cứu duy nhất trên trường Email (qua EmailHash) trong bảng ThongTinCaNhan
      const profile = await ThongTinCaNhanModel.findByEmail(email);
      if (!profile || !profile.Email) {
        // Không trả 404 để chống dò quét danh sách Email
        return successResponse(res, GENERIC_OTP_SENT_MESSAGE);
      }

      const account = await NguoiDungModel.findById(profile.MaND);
      if (!account) {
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
      console.error('[ForgotPassword Send OTP Error]:', error.message || error);
      return errorResponse(
        res,
        'Hệ thống tạm thời chưa thể xử lý yêu cầu. Vui lòng thử lại sau!',
        500
      );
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
      console.error('[ForgotPassword Verify OTP Error]:', error.message || error);
      return errorResponse(res, 'Không thể xác thực mã lúc này!', 400);
    }
  },

  // 10. [POST] /api/auth/forgot-password/reset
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
      if (!user) {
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
      await NguoiDungModel.updatePassword(record.maND, hashedNewPass);

      otpStore.delete(email);

      return successResponse(res, 'Cập nhật mật khẩu mới thành công!');
    } catch (error) {
      console.error('[ForgotPassword Reset Error]:', error.message || error);
      return errorResponse(
        res,
        'Không thể đặt lại mật khẩu lúc này, vui lòng thử lại sau!',
        400
      );
    }
  },
};

module.exports = AuthController;
````

## File: src/app/controllers/datPhong.controller.js
````javascript
// server/src/app/controllers/datPhong.controller.js
const crypto = require("crypto");
const db = require("../../database/db");
const DatPhongModel = require("../models/datPhong.model");
const { emitThongBaoMoi } = require("../../services/socket.service");

// Tải mail.util.js (kèm log rõ ràng nếu lỗi đường dẫn/cú pháp)
let MailUtil = null;
try {
  MailUtil = require("../../utils/mail.util");
} catch (err) {
  console.error("[DatPhong] Lỗi nạp ../../utils/mail.util:", err);
}

const PAYOS_BASE_URL = "https://api-merchant.payos.vn/v2/payment-requests";
const QR_EXPIRE_MINUTES = 15;
const HOLD_HOURS = Number(process.env.BOOKING_HOLD_HOURS || 48);
const DEPOSIT_RATE = 0.15; // Đặt cọc cố định 15% giá trị phòng
const CLIENT_URL = (
  process.env.CLIENT_URL ||
  process.env.FRONTEND_URL ||
  "http://localhost:3000"
).replace(/\/+$/, "");

// Khóa chống chạy song song khi PayOS Webhook và Polling 3 giây gọi cùng lúc
const inFlightConfirmations = new Map();

// =========================================================================
// CÁC HÀM HELPER NỘI BỘ
// =========================================================================

// Tính tiền đặt cọc cố định 15% giá phòng (làm tròn bội số 1.000đ)
function calculateFixedDeposit(giaPhong) {
  const price = Number(giaPhong) || 0;
  if (price <= 0) return 0;
  return Math.round((price * DEPOSIT_RATE) / 1000) * 1000;
}

function resolvePayOSCredentials(thongTinNH) {
  const clientId = String(
    thongTinNH?.PayosClientId || process.env.PAYOS_CLIENT_ID || "",
  ).trim();
  const apiKey = String(
    thongTinNH?.PayosApiKey || process.env.PAYOS_API_KEY || "",
  ).trim();
  const checksumKey = String(
    thongTinNH?.PayosChecksumKey || process.env.PAYOS_CHECKSUM_KEY || "",
  ).trim();

  return { clientId, apiKey, checksumKey };
}

function createPayOSSignature(
  { amount, cancelUrl, description, orderCode, returnUrl },
  checksumKey,
) {
  const rawSignature = `amount=${amount}&cancelUrl=${cancelUrl}&description=${description}&orderCode=${orderCode}&returnUrl=${returnUrl}`;
  return crypto
    .createHmac("sha256", checksumKey)
    .update(rawSignature)
    .digest("hex");
}

function removeVietnameseTones(str = "") {
  return String(str)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .replace(/[^a-zA-Z0-9\s]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function formatVND(amount) {
  return `${Math.round(Number(amount || 0)).toLocaleString("vi-VN")}đ`;
}

// Đối chiếu số tiền thực nhận trên PayOS so với số tiền cọc 15% yêu cầu
function evaluatePayOSAmount(payosData, expectedAmount) {
  const expected = Math.round(Number(expectedAmount) || 0);
  const payosStatus = String(payosData?.status || "").toUpperCase();

  let paidAmount = 0;
  if (payosData?.amountPaid !== undefined && payosData?.amountPaid !== null) {
    paidAmount = Number(payosData.amountPaid) || 0;
  } else if (
    Array.isArray(payosData?.transactions) &&
    payosData.transactions.length > 0
  ) {
    paidAmount = payosData.transactions.reduce(
      (sum, tx) => sum + (Number(tx?.amount) || 0),
      0,
    );
  } else if (payosStatus === "PAID") {
    paidAmount = Number(payosData?.amount) || expected;
  }
  paidAmount = Math.round(paidAmount);

  const remainingAmount = Math.max(0, expected - paidAmount);
  const overpaidAmount = Math.max(0, paidAmount - expected);

  let amountStatus = "UNPAID"; // UNPAID | UNDERPAID | EXACT | OVERPAID
  let isWrongAmount = false;
  let warningMessage = null;

  if (paidAmount > 0 && paidAmount < expected) {
    amountStatus = "UNDERPAID";
    isWrongAmount = true;
    warningMessage = `Cảnh báo chuyển thiếu tiền: Hệ thống mới nhận được ${formatVND(
      paidAmount,
    )} / ${formatVND(expected)} (còn thiếu ${formatVND(
      remainingAmount,
    )}). Phòng CHƯA được giữ chỗ. Vui lòng chuyển bổ sung đúng ${formatVND(
      remainingAmount,
    )} với cùng nội dung chuyển khoản trước khi hết giờ, hoặc liên hệ quản lý cơ sở để được hỗ trợ.`;
  } else if (paidAmount > expected && expected > 0) {
    amountStatus = "OVERPAID";
    isWrongAmount = true;
    warningMessage = `Cảnh báo chuyển thừa tiền: Bạn đã chuyển ${formatVND(
      paidAmount,
    )}, thừa ${formatVND(overpaidAmount)} so với mức cọc 15% quy định (${formatVND(
      expected,
    )}). Phòng vẫn được giữ chỗ và quản lý sẽ đối soát hoàn lại phần tiền thừa cho bạn.`;
  } else if (paidAmount === expected && expected > 0) {
    amountStatus = "EXACT";
  }

  return {
    payosStatus,
    expectedAmount: expected,
    paidAmount,
    remainingAmount,
    overpaidAmount,
    amountStatus,
    isWrongAmount,
    isSufficient: paidAmount >= expected && expected > 0,
    warningMessage,
  };
}

// Sinh OrderCode 12 chữ số bắt đầu bằng 9 để tách biệt với bảng ThanhToan hóa đơn
function generateBookingOrderCode() {
  const timePart = Date.now().toString().slice(-10);
  const randDigit = Math.floor(Math.random() * 10);
  return Number(`9${timePart}${randDigit}`);
}

// Sinh mã tra cứu biên lai: DCYYYYMMDD + 4 số ngẫu nhiên
function generateMaTraCuu() {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  const suffix = String(Math.floor(1000 + Math.random() * 9000));
  return `DC${yyyy}${mm}${dd}${suffix}`;
}

function normalizeMySQLDateTime(rawDate) {
  if (!rawDate) return null;
  const parsed = new Date(rawDate);
  if (Number.isNaN(parsed.getTime())) return null;

  const pad = (n) => String(n).padStart(2, "0");
  return `${parsed.getFullYear()}-${pad(parsed.getMonth() + 1)}-${pad(
    parsed.getDate(),
  )} ${pad(parsed.getHours())}:${pad(parsed.getMinutes())}:${pad(
    parsed.getSeconds(),
  )}`;
}

// Lấy MaND hiện tại từ request
function extractCurrentMaND(req) {
  return (
    req.user?.maND ||
    req.user?.MaND ||
    req.user?.id ||
    req.query?.MaND ||
    req.body?.MaND ||
    null
  );
}

async function getCurrentUserFromDB(req) {
  const maND = extractCurrentMaND(req);
  if (!maND) return null;
  const [rows] = await db.execute(
    `SELECT MaND, TenTK, Quyen FROM nguoidung WHERE MaND = ? LIMIT 1`,
    [Number(maND)],
  );
  return rows[0] || null;
}

async function getAccessibleRoomsAndKhu(user) {
  const role = String(user?.Quyen || "").trim();
  const maND = Number(user?.MaND);

  const [allRooms] = await db.execute(
    `SELECT MaPhong, MaKhu, TenPhong, Gia, TrangThai FROM phong ORDER BY MaKhu ASC, TenPhong ASC`,
  );
  const [allKhu] = await db.execute(
    `SELECT MaKhu, MaND, TenKhu, DiaChi FROM khutro ORDER BY MaKhu ASC`,
  );

  if (role === "ChuTro" || role === "Admin" || maND === 1) {
    return {
      allowedRoomIds: allRooms.map((r) => Number(r.MaPhong)),
      allRooms,
      allKhu,
    };
  }

  if (role === "QuanLy") {
    const myKhuIds = allKhu
      .filter((k) => Number(k.MaND) === maND)
      .map((k) => Number(k.MaKhu));
    const allowedRooms = allRooms.filter((r) =>
      myKhuIds.includes(Number(r.MaKhu)),
    );
    return {
      allowedRoomIds: allowedRooms.map((r) => Number(r.MaPhong)),
      allRooms: allowedRooms,
      allKhu: allKhu.filter((k) => myKhuIds.includes(Number(k.MaKhu))),
    };
  }

  return { allowedRoomIds: [], allRooms: [], allKhu: [] };
}

async function fetchPayOSPaymentStatus(orderCode, credentials) {
  const response = await fetch(`${PAYOS_BASE_URL}/${orderCode}`, {
    method: "GET",
    headers: {
      "x-client-id": credentials.clientId,
      "x-api-key": credentials.apiKey,
    },
  });
  const json = await response.json();
  if (!response.ok || json.code !== "00") {
    throw new Error(
      json.desc || "Không thể kiểm tra trạng thái giao dịch PayOS",
    );
  }
  return json.data;
}

// Hủy link thanh toán trên PayOS khi quá 15 phút
async function cancelPayOSPaymentLink(
  orderCode,
  reason = "Quá hạn thanh toán 15 phút",
) {
  try {
    const payosConfig = await DatPhongModel.getPayOSConfig();
    const { clientId, apiKey } = resolvePayOSCredentials(payosConfig);
    if (!clientId || !apiKey) return;

    await fetch(`${PAYOS_BASE_URL}/${orderCode}/cancel`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-client-id": clientId,
        "x-api-key": apiKey,
      },
      body: JSON.stringify({ cancellationReason: reason }),
    });
  } catch {
    // Bỏ qua nếu link đã hết hạn sẵn trên PayOS
  }
}

// Hủy đơn quá hạn & đảm bảo phòng trở về trạng thái 'Trong' (không có cọc)
async function cancelBookingAndReleaseRoom(maDP, maPhong, reason) {
  await DatPhongModel.markAsCancelled(maDP, reason);
  if (maPhong) {
    await db.execute(
      `UPDATE phong
       SET TrangThai = 'Trong'
       WHERE MaPhong = ?
         AND TrangThai = 'DaDatCoc'
         AND NOT EXISTS (
           SELECT 1 FROM datphong
           WHERE MaPhong = ? AND TrangThai IN ('DaDatCoc', 'DaHoanCoc_ChotThue')
         )`,
      [Number(maPhong), Number(maPhong)],
    );
  }
}

// Helper tạo thông báo nội bộ (chống trùng theo từ khóa + mã đơn)
async function createAndEmitBookingNotification({
  booking,
  tieuDe,
  noiDung,
  dedupKeyword,
  io = null,
}) {
  try {
    const [existingNotiRows] = await db.execute(
      `SELECT MaTB FROM thongbao
       WHERE MaLTB = 6
         AND (NoiDung LIKE ? OR TieuDe LIKE ?)
         AND TieuDe LIKE ?
       LIMIT 1`,
      [`%${booking.MaTraCuu}%`, `%${booking.MaTraCuu}%`, `%${dedupKeyword}%`],
    );

    if (existingNotiRows.length > 0) return null;

    let maQuanLyKhu = booking.MaQuanLyKhu ? Number(booking.MaQuanLyKhu) : null;
    if (!maQuanLyKhu && booking.MaPhong) {
      const [khuRows] = await db.execute(
        `SELECT k.MaND AS MaQuanLyKhu
         FROM phong p
         INNER JOIN khutro k ON p.MaKhu = k.MaKhu
         WHERE p.MaPhong = ?
         LIMIT 1`,
        [Number(booking.MaPhong)],
      );
      maQuanLyKhu = khuRows[0]?.MaQuanLyKhu
        ? Number(khuRows[0].MaQuanLyKhu)
        : null;
    }

    const dsNguoiNhan = Array.from(
      new Set([1, ...(maQuanLyKhu ? [maQuanLyKhu] : [])]),
    );

    let maTB = null;
    if (typeof DatPhongModel.createInternalNotification === "function") {
      maTB = await DatPhongModel.createInternalNotification({
        maLTB: 6,
        maQuanLyKhu,
        tieuDe,
        noiDung,
      });
    } else if (typeof DatPhongModel.createBookingNotification === "function") {
      const notiRes = await DatPhongModel.createBookingNotification({
        maQuanLyKhu,
        tieuDe,
        noiDung,
      });
      maTB = notiRes?.maTB ?? notiRes;
    } else {
      const [insTb] = await db.execute(
        `INSERT INTO thongbao (MaTBGoc, NDGui, MaLTB, TieuDe, NoiDung, NgayGui)
         VALUES (NULL, 1, 6, ?, ?, NOW())`,
        [tieuDe, noiDung],
      );
      maTB = insTb.insertId;
    }

    if (maTB && dsNguoiNhan.length > 0) {
      for (const ndId of dsNguoiNhan) {
        await db.execute(
          `INSERT IGNORE INTO nhanthongbao (MaTB, NDNhan, TrangThai)
           VALUES (?, ?, 'ChuaDoc')`,
          [Number(maTB), Number(ndId)],
        );
      }
    }

    const socketPayload = {
      MaTB: maTB,
      MaTBGoc: null,
      NDGui: 1,
      TenNguoiGui: "Hệ thống Đặt cọc tự động",
      QuyenNguoiGui: "ChuTro",
      MaLTB: 6,
      TenLTB: "Đặt cọc giữ phòng",
      TieuDe: tieuDe,
      NoiDung: noiDung,
      NgayGui: new Date().toISOString(),
      TrangThai: "ChuaDoc",
    };

    if (typeof emitThongBaoMoi === "function") {
      emitThongBaoMoi(dsNguoiNhan, socketPayload);
    } else if (io) {
      dsNguoiNhan.forEach((ndId) => {
        io.to(`user_${ndId}`).emit("NEW_NOTIFICATION", socketPayload);
        io.to(`user_${ndId}`).emit("thong_bao_moi", socketPayload);
      });
    }

    return maTB;
  } catch (notiErr) {
    console.error(
      `[DatPhong][Noti] Lỗi tạo thông báo nội bộ cho ${booking?.MaTraCuu}:`,
      notiErr,
    );
    return null;
  }
}

// Gửi Email hóa đơn đặt cọc / trùng cọc / hoàn cọc qua mail.util.js (Brevo)
async function dispatchBookingEmail(type, booking) {
  if (!booking) {
    console.warn(`[DatPhong][Mail] Không có dữ liệu booking để gửi (${type}).`);
    return { sent: false, reason: "NO_BOOKING" };
  }

  const recipientEmail = String(booking.Email || booking.email || "").trim();
  if (!recipientEmail) {
    console.warn(
      `[DatPhong][Mail] Đơn ${booking.MaTraCuu} không có Email khách hàng -> bỏ qua gửi mail (${type}).`,
    );
    return { sent: false, reason: "NO_EMAIL" };
  }

  if (!MailUtil) {
    console.error(
      `[DatPhong][Mail] Không thể gửi mail (${type}) cho ${booking.MaTraCuu} vì mail.util.js chưa nạp được.`,
    );
    return { sent: false, reason: "MAIL_UTIL_MISSING" };
  }

  try {
    const receiptUrl = `${CLIENT_URL}/datPhong/hoaDon/${encodeURIComponent(
      booking.MaTraCuu || "",
    )}?token=${encodeURIComponent(booking.TokenTraCuu || "")}`;

    let payosConfig = null;
    try {
      payosConfig = await DatPhongModel.getPayOSConfig();
    } catch (cfgErr) {
      console.warn(
        "[DatPhong][Mail] Không lấy được thông tin ngân hàng nhận cọc:",
        cfgErr.message,
      );
    }

    const enrichedBooking = {
      ...booking,
      Email: recipientEmail,
      DiaChiKhu: booking.DiaChiKhu || booking.DiaChi || "",
      receiptUrl,
      ThongTinNganHangNhan: payosConfig
        ? {
            TenNganHang: payosConfig.TenNganHang,
            STK: payosConfig.STK,
            ChuTaiKhoan: payosConfig.ChuTaiKhoan,
          }
        : null,
    };

    console.log(
      `[DatPhong][Mail] Đang gửi email (${type}) cho đơn ${booking.MaTraCuu} -> ${recipientEmail}`,
    );

    if (
      type === "RECEIPT" &&
      typeof MailUtil.sendBookingReceiptEmail === "function"
    ) {
      const res = await MailUtil.sendBookingReceiptEmail(enrichedBooking);
      return { sent: true, response: res };
    }
    if (
      type === "DUPLICATE" &&
      typeof MailUtil.sendBookingDuplicateEmail === "function"
    ) {
      const res = await MailUtil.sendBookingDuplicateEmail(enrichedBooking);
      return { sent: true, response: res };
    }
    if (
      type === "REFUND" &&
      typeof MailUtil.sendBookingRefundEmail === "function"
    ) {
      const res = await MailUtil.sendBookingRefundEmail(enrichedBooking);
      return { sent: true, response: res };
    }

    if (typeof MailUtil.sendEmail === "function") {
      const subjectMap = {
        RECEIPT: `[Xóm Trọ] Xác nhận đặt cọc thành công & Hóa đơn phòng ${booking.TenPhong} - ${booking.MaTraCuu}`,
        DUPLICATE: `[Xóm Trọ] Thông báo trùng đơn đặt cọc phòng ${booking.TenPhong} - ${booking.MaTraCuu}`,
        REFUND: `[Xóm Trọ] Xác nhận hoàn 100% tiền cọc phòng ${booking.TenPhong} - ${booking.MaTraCuu}`,
      };
      const htmlMap = {
        RECEIPT: `
          <h3>Xác nhận đặt cọc giữ phòng thành công</h3>
          <p>Xin chào <b>${booking.HoTenKhach}</b>,</p>
          <p>Hệ thống đã nhận được khoản cọc <b>${formatVND(booking.SoTienCoc)}</b> cho phòng <b>${booking.TenPhong}</b> (${booking.TenKhu}).</p>
          <ul>
            <li><b>Mã tra cứu hóa đơn:</b> ${booking.MaTraCuu}</li>
            <li><b>Mã giao dịch PayOS:</b> ${booking.OrderCode}</li>
            <li><b>Ngày hẹn xem phòng:</b> ${booking.NgayHenXem}</li>
            <li><b>Hạn giữ phòng:</b> ${booking.ThoiGianHetHanGiu}</li>
            <li><b>Quản lý hỗ trợ &amp; giải quyết:</b> ${booking.TenQuanLy || "Ban quản lý"} — SĐT: ${booking.SDTQuanLy || "—"}</li>
          </ul>
          <p>Xem và tải hóa đơn tại đây: <a href="${receiptUrl}">${receiptUrl}</a></p>
        `,
        DUPLICATE: `
          <h3>Thông báo trùng lặp thanh toán giữ phòng</h3>
          <p>Xin chào <b>${booking.HoTenKhach}</b>,</p>
          <p>Hệ thống đã nhận <b>${formatVND(booking.SoTienCoc)}</b> cho mã đơn <b>${booking.MaTraCuu}</b>, tuy nhiên phòng <b>${booking.TenPhong}</b> vừa được khách khác giữ chỗ ngay trước đó.</p>
          <p>Quản lý <b>${booking.TenQuanLy || ""} (${booking.SDTQuanLy || ""})</b> sẽ liên hệ hoàn lại <b>100% tiền cọc</b> cho bạn trong thời gian sớm nhất.</p>
          <p>Chi tiết biên lai: <a href="${receiptUrl}">${receiptUrl}</a></p>
        `,
        REFUND: `
          <h3>Xác nhận đã hoàn 100% tiền cọc giữ phòng</h3>
          <p>Xin chào <b>${booking.HoTenKhach}</b>,</p>
          <p>Đơn đặt cọc <b>${booking.MaTraCuu}</b> (phòng <b>${booking.TenPhong}</b>) đã được xác nhận hoàn lại <b>${formatVND(booking.SoTienHoan)}</b> qua hình thức <b>${booking.PhuongThucHoan === "ChuyenKhoan" ? "Chuyển khoản" : "Tiền mặt"}</b>.</p>
          <p>Ghi chú: ${booking.GhiChuHoanCoc || "Hoàn tất đối soát cọc"}</p>
          <p>Xem lại biên lai: <a href="${receiptUrl}">${receiptUrl}</a></p>
        `,
      };
      const res = await MailUtil.sendEmail({
        to: recipientEmail,
        toName: booking.HoTenKhach,
        subject: subjectMap[type],
        html: htmlMap[type],
        htmlContent: htmlMap[type],
      });
      return { sent: true, response: res };
    }

    console.error(
      `[DatPhong][Mail] mail.util.js không export hàm gửi mail phù hợp cho loại "${type}".`,
    );
    return { sent: false, reason: "NO_HANDLER" };
  } catch (mailErr) {
    console.error(
      `[DatPhong][Mail] Lỗi gửi Email (${type}) cho ${booking.MaTraCuu}:`,
      mailErr,
    );
    return { sent: false, error: mailErr.message };
  }
}

// =========================================================================
// CONTROLLER CHÍNH
// =========================================================================

const DatPhongController = {
  // -----------------------------------------------------------------------
  // HÀM DÙNG CHUNG: Xác nhận thanh toán cọc tự động
  // Gọi từ cả API Polling 3 giây lẫn Webhook trong ThanhToanController.js
  // Tự đối chiếu số tiền thực nhận trên PayOS trước khi chốt đơn
  // -----------------------------------------------------------------------
  xacNhanThanhToanCocTuDong: async (
    orderCode,
    io = null,
    payosDataInput = null,
  ) => {
    const lockKey = String(orderCode);
    if (inFlightConfirmations.has(lockKey)) {
      return inFlightConfirmations.get(lockKey);
    }

    const workPromise = (async () => {
      const bookingBefore = await DatPhongModel.getByOrderCode(orderCode);
      if (!bookingBefore) {
        return { found: false };
      }

      // Đối chiếu số tiền thực chuyển trên PayOS nếu đơn vẫn đang chờ thanh toán
      let amountCheck = null;
      if (bookingBefore.TrangThai === "ChoThanhToan") {
        let payosData = payosDataInput;
        if (!payosData) {
          try {
            const payosConfig = await DatPhongModel.getPayOSConfig();
            const credentials = resolvePayOSCredentials(payosConfig);
            if (credentials.clientId && credentials.apiKey) {
              payosData = await fetchPayOSPaymentStatus(orderCode, credentials);
            }
          } catch (payosErr) {
            console.error(
              `[DatPhong] Không thể đối chiếu PayOS cho orderCode=${orderCode}:`,
              payosErr.message,
            );
          }
        }

        if (payosData) {
          amountCheck = evaluatePayOSAmount(payosData, bookingBefore.SoTienCoc);

          // CHẶN KHÔNG CHỐT ĐƠN nếu chuyển thiếu tiền hoặc PayOS chưa PAID
          if (
            !amountCheck.isSufficient ||
            amountCheck.payosStatus !== "PAID"
          ) {
            console.warn(
              `[DatPhong] Từ chối chốt đơn ${bookingBefore.MaTraCuu}: status=${amountCheck.payosStatus}, nhận=${amountCheck.paidAmount}, yêu cầu=${amountCheck.expectedAmount}`,
            );

            // Nếu khách đã lỡ chuyển thiếu tiền -> báo ngay cho Quản lý & Chủ trọ biết
            if (amountCheck.amountStatus === "UNDERPAID") {
              await createAndEmitBookingNotification({
                booking: bookingBefore,
                tieuDe: `[Chuyển thiếu tiền cọc] ${bookingBefore.TenPhong} - ${bookingBefore.MaTraCuu}`,
                noiDung: `Khách ${bookingBefore.HoTenKhach} (SĐT: ${bookingBefore.SDT}) vừa chuyển thiếu tiền cọc phòng ${bookingBefore.TenPhong}: mới nhận ${formatVND(
                  amountCheck.paidAmount,
                )} / yêu cầu ${formatVND(
                  amountCheck.expectedAmount,
                )} (thiếu ${formatVND(
                  amountCheck.remainingAmount,
                )}). Phòng hiện CHƯA được khóa giữ chỗ.`,
                dedupKeyword: "Chuyển thiếu tiền cọc",
                io,
              });
            }

            return {
              found: true,
              rejected: true,
              reason: "WRONG_AMOUNT",
              amountCheck,
              booking: bookingBefore,
            };
          }
        }
      }

      const txResult = await DatPhongModel.confirmPaymentTransaction(
        orderCode,
        {
          holdHours: HOLD_HOURS,
        },
      );

      if (!txResult.found) {
        return { found: false };
      }

      // Nếu khách chuyển THỪA tiền -> ghi chú chênh lệch vào đơn để quản lý đối soát
      const isOverpaid = amountCheck?.amountStatus === "OVERPAID";
      if (isOverpaid && !txResult.alreadyProcessed) {
        const overpaidNote = `[CẢNH BÁO CHUYỂN THỪA: Đã nhận ${formatVND(
          amountCheck.paidAmount,
        )} / Yêu cầu ${formatVND(amountCheck.expectedAmount)}, thừa ${formatVND(
          amountCheck.overpaidAmount,
        )}]`;
        try {
          await db.execute(
            `UPDATE datphong
             SET GhiChu = CASE
               WHEN GhiChu IS NULL OR TRIM(GhiChu) = '' THEN ?
               ELSE CONCAT(GhiChu, ' | ', ?)
             END
             WHERE MaDP = ?`,
            [overpaidNote, overpaidNote, Number(txResult.maDP)],
          );
        } catch (noteErr) {
          console.error(
            "[DatPhong] Lỗi ghi chú chuyển thừa tiền:",
            noteErr.message,
          );
        }
      }

      const booking = await DatPhongModel.getById(txResult.maDP);
      let emailResult = null;

      // Nếu là lần đầu xác nhận thành công -> gửi thông báo nội bộ & Email hóa đơn
      if (!txResult.alreadyProcessed && booking) {
        const isDuplicate = txResult.outcome === "TrungLapCanHoan";

        const overpaidSuffix = isOverpaid
          ? ` LƯU Ý: Khách chuyển THỪA ${formatVND(
              amountCheck.overpaidAmount,
            )} (thực nhận ${formatVND(
              amountCheck.paidAmount,
            )}), vui lòng đối soát hoàn lại phần thừa.`
          : "";

        const tieuDe = isDuplicate
          ? `[Trùng cọc cần hoàn] ${booking.TenPhong} - ${booking.MaTraCuu}`
          : isOverpaid
            ? `[Đặt cọc — Chuyển thừa tiền] ${booking.TenPhong} - ${booking.HoTenKhach}`
            : `[Đặt cọc giữ phòng] ${booking.TenPhong} - ${booking.HoTenKhach}`;

        const noiDung = isDuplicate
          ? `Khách ${booking.HoTenKhach} (SĐT: ${booking.SDT}, Email: ${booking.Email}) thanh toán ${formatVND(
              isOverpaid ? amountCheck.paidAmount : booking.SoTienCoc,
            )} nhưng phòng ${booking.TenPhong} (${booking.TenKhu}) đã được giữ trước đó. Mã đơn: ${
              booking.MaTraCuu
            }. Vui lòng liên hệ hoàn 100% tiền cọc.${overpaidSuffix}`
          : `Khách ${booking.HoTenKhach} (SĐT: ${booking.SDT}, Email: ${booking.Email}) đã thanh toán cọc ${formatVND(
              booking.SoTienCoc,
            )} giữ phòng ${booking.TenPhong} (${booking.TenKhu}). Hẹn xem: ${
              booking.NgayHenXem
            }. Mã tra cứu: ${booking.MaTraCuu}.${overpaidSuffix}`;

        // 1. Lưu thông báo vào bảng thongbao & nhanthongbao
        await createAndEmitBookingNotification({
          booking,
          tieuDe,
          noiDung,
          dedupKeyword: isDuplicate ? "Trùng cọc" : "Đặt cọc",
          io,
        });

        // 2. Gửi Email hóa đơn kèm thông tin liên hệ quản lý qua Brevo
        emailResult = await dispatchBookingEmail(
          isDuplicate ? "DUPLICATE" : "RECEIPT",
          booking,
        );
      }

      return {
        found: true,
        rejected: false,
        alreadyProcessed: txResult.alreadyProcessed,
        outcome: txResult.outcome,
        amountCheck,
        booking,
        emailResult,
      };
    })();

    inFlightConfirmations.set(lockKey, workPromise);
    try {
      return await workPromise;
    } finally {
      inFlightConfirmations.delete(lockKey);
    }
  },

  // -----------------------------------------------------------------------
  // 1. [POST] /api/dat-phong/tao-yeu-cau (Public - Khách vãng lai)
  // Tiền đặt cọc cố định = 15% giá trị phòng
  // -----------------------------------------------------------------------
  taoYeuCauDatCoc: async (req, res) => {
    try {
      const { MaPhong, HoTenKhach, SDT, Email, NgayHenXem, SoTienCoc, GhiChu } =
        req.body;

      if (!MaPhong || !HoTenKhach || !SDT || !Email || !NgayHenXem) {
        return res.status(400).json({
          success: false,
          message: "Vui lòng nhập đầy đủ thông tin đặt cọc giữ phòng.",
        });
      }

      const sdtClean = String(SDT).trim();
      const emailClean = String(Email).trim();
      const hoTenClean = String(HoTenKhach).trim();

      if (!/^(0|\+84)[0-9]{8,10}$/.test(sdtClean)) {
        return res.status(400).json({
          success: false,
          message: "Số điện thoại không hợp lệ.",
        });
      }

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailClean)) {
        return res.status(400).json({
          success: false,
          message:
            "Địa chỉ Email không hợp lệ (bắt buộc để nhận hóa đơn đặt cọc).",
        });
      }

      const ngayHenXemMySQL = normalizeMySQLDateTime(NgayHenXem);
      if (!ngayHenXemMySQL) {
        return res.status(400).json({
          success: false,
          message: "Thời gian hẹn xem phòng không hợp lệ.",
        });
      }

      const phong = await DatPhongModel.getPhongWithKhuById(Number(MaPhong));
      if (!phong) {
        return res.status(404).json({
          success: false,
          message: "Không tìm thấy phòng trọ yêu cầu.",
        });
      }

      if (String(phong.TrangThai).trim() !== "Trong") {
        return res.status(409).json({
          success: false,
          message:
            phong.TrangThai === "DaDatCoc"
              ? `Phòng ${phong.TenPhong} hiện đã có khách đặt cọc giữ chỗ.`
              : `Phòng ${phong.TenPhong} hiện không còn trống (${phong.TrangThai}).`,
        });
      }

      // Tính tiền đặt cọc cố định 15% trực tiếp từ giá phòng trong CSDL
      const giaPhong = Number(phong.Gia) || 0;
      const depositAmount = calculateFixedDeposit(giaPhong);

      if (giaPhong <= 0 || depositAmount <= 0) {
        return res.status(400).json({
          success: false,
          message:
            "Phòng trọ chưa có giá thuê hợp lệ để tính tiền đặt cọc 15%.",
        });
      }

      // Chặn trường hợp phía client gửi sai số tiền so với quy định 15%
      if (
        SoTienCoc !== undefined &&
        SoTienCoc !== null &&
        String(SoTienCoc).trim() !== ""
      ) {
        const clientAmount = Math.round(Number(SoTienCoc));
        if (!Number.isFinite(clientAmount) || clientAmount !== depositAmount) {
          return res.status(400).json({
            success: false,
            message: `Số tiền đặt cọc bắt buộc bằng đúng 15% giá thuê phòng (${formatVND(depositAmount)}).`,
          });
        }
      }

      const payosConfig = await DatPhongModel.getPayOSConfig();
      const credentials = resolvePayOSCredentials(payosConfig);
      if (
        !credentials.clientId ||
        !credentials.apiKey ||
        !credentials.checksumKey
      ) {
        return res.status(500).json({
          success: false,
          message:
            "Hệ thống chưa cấu hình đầy đủ thông tin cổng thanh toán PayOS.",
        });
      }

      const maTraCuu = generateMaTraCuu();
      const tokenTraCuu = crypto.randomBytes(32).toString("hex");
      const orderCode = generateBookingOrderCode();

      const maDP = await DatPhongModel.create({
        MaTraCuu: maTraCuu,
        TokenTraCuu: tokenTraCuu,
        MaPhong: phong.MaPhong,
        HoTenKhach: hoTenClean,
        SDT: sdtClean,
        Email: emailClean,
        NgayHenXem: ngayHenXemMySQL,
        GhiChu: GhiChu ? String(GhiChu).trim() : null,
        SoTienCoc: depositAmount,
        OrderCode: orderCode,
        QrExpireMinutes: QR_EXPIRE_MINUTES,
      });

      const returnUrl = `${CLIENT_URL}/datPhong/hoaDon/${encodeURIComponent(
        maTraCuu,
      )}?token=${encodeURIComponent(tokenTraCuu)}`;
      const cancelUrl = `${CLIENT_URL}/datPhong/hoaDon?maTraCuu=${encodeURIComponent(
        maTraCuu,
      )}&token=${encodeURIComponent(tokenTraCuu)}`;

      const rawDesc = `DATCOC ${removeVietnameseTones(phong.TenPhong)} DP${maDP}`;
      const description = rawDesc.slice(0, 25);
      const expiredAt = Math.floor(Date.now() / 1000) + QR_EXPIRE_MINUTES * 60;

      const signature = createPayOSSignature(
        {
          amount: depositAmount,
          cancelUrl,
          description,
          orderCode,
          returnUrl,
        },
        credentials.checksumKey,
      );

      const payosPayload = {
        orderCode,
        amount: depositAmount,
        description,
        buyerName: hoTenClean,
        buyerEmail: emailClean,
        buyerPhone: sdtClean,
        items: [
          {
            name: `Dat coc 15% giu phong ${removeVietnameseTones(phong.TenPhong)}`,
            quantity: 1,
            price: depositAmount,
          },
        ],
        cancelUrl,
        returnUrl,
        expiredAt,
        signature,
      };

      const payosRes = await fetch(PAYOS_BASE_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-client-id": credentials.clientId,
          "x-api-key": credentials.apiKey,
        },
        body: JSON.stringify(payosPayload),
      });

      const payosJson = await payosRes.json();

      if (!payosRes.ok || payosJson.code !== "00" || !payosJson.data) {
        await cancelBookingAndReleaseRoom(
          maDP,
          phong.MaPhong,
          `Lỗi khởi tạo mã QR PayOS: ${payosJson.desc || payosRes.status}`,
        );
        return res.status(502).json({
          success: false,
          message:
            payosJson.desc || "Không thể khởi tạo mã thanh toán PayOS VietQR.",
        });
      }

      const bookingCreated = await DatPhongModel.getById(maDP);

      return res.status(201).json({
        success: true,
        message: `Tạo yêu cầu đặt cọc 15% (${formatVND(depositAmount)}) thành công. Vui lòng chuyển đúng số tiền trong 15 phút.`,
        data: {
          maDP,
          maTraCuu,
          tokenTraCuu,
          orderCode,
          soTienCoc: depositAmount,
          tyLeCoc: 15,
          giaPhong,
          thoiGianHetHanQR: bookingCreated?.ThoiGianHetHanQR,
          phong: {
            MaPhong: phong.MaPhong,
            TenPhong: phong.TenPhong,
            TenKhu: phong.TenKhu,
            DiaChi: phong.DiaChi,
            Gia: giaPhong,
          },
          payos: {
            checkoutUrl: payosJson.data.checkoutUrl,
            qrCode: payosJson.data.qrCode,
            accountNumber: payosJson.data.accountNumber,
            accountName: payosJson.data.accountName,
            bin: payosJson.data.bin,
            amount: payosJson.data.amount,
            description: payosJson.data.description,
            expiredAt,
          },
        },
      });
    } catch (error) {
      console.error("Lỗi taoYeuCauDatCoc:", error);
      return res.status(500).json({
        success: false,
        message: "Lỗi máy chủ khi tạo yêu cầu đặt cọc giữ phòng.",
      });
    }
  },

  // -----------------------------------------------------------------------
  // 2. [GET] /api/dat-phong/kiem-tra-payos/:orderCode (Public - Polling 3s)
  // Kiểm tra trạng thái & đối chiếu chính xác số tiền thực chuyển
  // -----------------------------------------------------------------------
  kiemTraThanhToanPayOS: async (req, res) => {
    try {
      const orderCode = Number(req.params.orderCode);
      if (!orderCode) {
        return res.status(400).json({
          success: false,
          message: "Mã giao dịch orderCode không hợp lệ.",
        });
      }

      const booking = await DatPhongModel.getByOrderCode(orderCode);
      if (!booking) {
        return res.status(404).json({
          success: false,
          message: "Không tìm thấy đơn đặt cọc tương ứng.",
        });
      }

      if (booking.TrangThai !== "ChoThanhToan") {
        const isPaid = [
          "DaDatCoc",
          "DaHoanCoc_ChotThue",
          "DaHoanCoc_KhongThue",
          "QuaHanMatCoc",
          "TrungLapCanHoan",
        ].includes(booking.TrangThai);

        return res.status(200).json({
          success: true,
          data: {
            paid: isPaid,
            trangThai: booking.TrangThai,
            maTraCuu: booking.MaTraCuu,
            tokenTraCuu: isPaid ? booking.TokenTraCuu : undefined,
            thoiGianThanhToan: booking.ThoiGianThanhToan,
            thoiGianHetHanGiu: booking.ThoiGianHetHanGiu,
            expectedAmount: Number(booking.SoTienCoc) || 0,
            paidAmount: isPaid ? Number(booking.SoTienCoc) || 0 : 0,
            remainingAmount: 0,
            overpaidAmount: 0,
            amountStatus: isPaid ? "EXACT" : "UNPAID",
            isWrongAmount: false,
            warningMessage: null,
          },
        });
      }

      const payosConfig = await DatPhongModel.getPayOSConfig();
      const credentials = resolvePayOSCredentials(payosConfig);
      const payosData = await fetchPayOSPaymentStatus(orderCode, credentials);
      const amountCheck = evaluatePayOSAmount(payosData, booking.SoTienCoc);

      const secondsRemaining =
        booking.SecondsRemainingQR !== null &&
        booking.SecondsRemainingQR !== undefined
          ? Number(booking.SecondsRemainingQR)
          : 900;

      // Trường hợp 1: PayOS xác nhận PAID và đủ tiền (>= 15% quy định)
      if (amountCheck.payosStatus === "PAID" && amountCheck.isSufficient) {
        const io = req.app?.get?.("io") || global.io;
        const result = await DatPhongController.xacNhanThanhToanCocTuDong(
          orderCode,
          io,
          payosData,
        );

        return res.status(200).json({
          success: true,
          message:
            result.outcome === "TrungLapCanHoan"
              ? "Giao dịch đã được ghi nhận nhưng phòng vừa có người đặt trước. Quản lý sẽ hoàn 100% tiền cọc."
              : amountCheck.amountStatus === "OVERPAID"
                ? amountCheck.warningMessage
                : "Thanh toán đặt cọc giữ phòng thành công!",
          data: {
            paid: true,
            trangThai: result.booking.TrangThai,
            maTraCuu: result.booking.MaTraCuu,
            tokenTraCuu: result.booking.TokenTraCuu,
            thoiGianThanhToan: result.booking.ThoiGianThanhToan,
            thoiGianHetHanGiu: result.booking.ThoiGianHetHanGiu,
            emailSent: Boolean(result.emailResult?.sent),
            payosStatus: amountCheck.payosStatus,
            expectedAmount: amountCheck.expectedAmount,
            paidAmount: amountCheck.paidAmount,
            remainingAmount: amountCheck.remainingAmount,
            overpaidAmount: amountCheck.overpaidAmount,
            amountStatus: amountCheck.amountStatus,
            isWrongAmount: amountCheck.isWrongAmount,
            warningMessage: amountCheck.warningMessage,
          },
        });
      }

      const isQrExpired = secondsRemaining <= 0;

      // Trường hợp 2: Quá hạn 15 phút hoặc PayOS đã hủy/hết hạn
      if (
        amountCheck.payosStatus === "CANCELLED" ||
        amountCheck.payosStatus === "EXPIRED" ||
        isQrExpired
      ) {
        const hasPartialPayment = amountCheck.amountStatus === "UNDERPAID";
        const cancelReason = hasPartialPayment
          ? `Quá hạn 15 phút và khách chuyển thiếu tiền (đã nhận ${formatVND(
              amountCheck.paidAmount,
            )} / yêu cầu ${formatVND(amountCheck.expectedAmount)}, thiếu ${formatVND(
              amountCheck.remainingAmount,
            )})`
          : amountCheck.payosStatus === "CANCELLED"
            ? "Đơn thanh toán đã bị hủy trên PayOS"
            : "Tự động hủy do quá 15 phút chưa thanh toán";

        await cancelPayOSPaymentLink(orderCode, cancelReason);
        await cancelBookingAndReleaseRoom(
          booking.MaDP,
          booking.MaPhong,
          cancelReason,
        );

        // Nếu khách đã chuyển thiếu tiền trước khi hết giờ -> báo Quản lý hỗ trợ hoàn lại
        if (hasPartialPayment) {
          const io = req.app?.get?.("io") || global.io;
          await createAndEmitBookingNotification({
            booking,
            tieuDe: `[Hết hạn — Chuyển thiếu tiền cọc] ${booking.TenPhong} - ${booking.MaTraCuu}`,
            noiDung: `Đơn ${booking.MaTraCuu} (khách ${booking.HoTenKhach}, SĐT: ${booking.SDT}) đã hết hạn 15 phút nhưng khách đã chuyển thiếu ${formatVND(
              amountCheck.paidAmount,
            )} / ${formatVND(
              amountCheck.expectedAmount,
            )}. Vui lòng liên hệ khách kiểm tra và hoàn lại số tiền đã chuyển.`,
            dedupKeyword: "Hết hạn — Chuyển thiếu tiền cọc",
            io,
          });
        }

        return res.status(200).json({
          success: true,
          message: hasPartialPayment
            ? `Đơn đã hết hạn 15 phút. Hệ thống ghi nhận bạn đã chuyển thiếu ${formatVND(
                amountCheck.paidAmount,
              )} / ${formatVND(
                amountCheck.expectedAmount,
              )}. Vui lòng liên hệ quản lý cơ sở (${booking.SDTQuanLy || "Ban quản lý"}) để được đối soát hoàn lại.`
            : "Đơn đặt cọc đã hết hạn thanh toán.",
          data: {
            paid: false,
            trangThai: "DaHuy",
            payosStatus: amountCheck.payosStatus,
            secondsRemaining: 0,
            maTraCuu: booking.MaTraCuu,
            expectedAmount: amountCheck.expectedAmount,
            paidAmount: amountCheck.paidAmount,
            remainingAmount: amountCheck.remainingAmount,
            overpaidAmount: amountCheck.overpaidAmount,
            amountStatus: amountCheck.amountStatus,
            isWrongAmount: amountCheck.isWrongAmount,
            warningMessage: hasPartialPayment
              ? `Đơn đã hết hạn thanh toán nhưng hệ thống ghi nhận bạn đã chuyển ${formatVND(
                  amountCheck.paidAmount,
                )} (thiếu ${formatVND(
                  amountCheck.remainingAmount,
                )}). Vui lòng liên hệ quản lý cơ sở để được hỗ trợ hoàn tiền.`
              : null,
          },
        });
      }

      // Trường hợp 3: Đang chờ thanh toán — nếu khách vừa chuyển thiếu tiền -> bắn cảnh báo ngay
      if (amountCheck.amountStatus === "UNDERPAID") {
        const io = req.app?.get?.("io") || global.io;
        await createAndEmitBookingNotification({
          booking,
          tieuDe: `[Chuyển thiếu tiền cọc] ${booking.TenPhong} - ${booking.MaTraCuu}`,
          noiDung: `Khách ${booking.HoTenKhach} (SĐT: ${booking.SDT}) chuyển thiếu tiền cọc phòng ${booking.TenPhong}: mới nhận ${formatVND(
            amountCheck.paidAmount,
          )} / yêu cầu ${formatVND(
            amountCheck.expectedAmount,
          )} (thiếu ${formatVND(amountCheck.remainingAmount)}).`,
          dedupKeyword: "Chuyển thiếu tiền cọc",
          io,
        });
      }

      return res.status(200).json({
        success: true,
        message: amountCheck.warningMessage || undefined,
        data: {
          paid: false,
          trangThai: "ChoThanhToan",
          payosStatus: amountCheck.payosStatus,
          secondsRemaining,
          maTraCuu: booking.MaTraCuu,
          thoiGianHetHanQR: booking.ThoiGianHetHanQR,
          expectedAmount: amountCheck.expectedAmount,
          paidAmount: amountCheck.paidAmount,
          remainingAmount: amountCheck.remainingAmount,
          overpaidAmount: amountCheck.overpaidAmount,
          amountStatus: amountCheck.amountStatus,
          isWrongAmount: amountCheck.isWrongAmount,
          warningMessage: amountCheck.warningMessage,
        },
      });
    } catch (error) {
      console.error("Lỗi kiemTraThanhToanPayOS:", error);
      return res.status(500).json({
        success: false,
        message: "Lỗi máy chủ khi kiểm tra trạng thái thanh toán PayOS.",
      });
    }
  },

  // -----------------------------------------------------------------------
  // 3. [POST] /api/dat-phong/huy-het-han/:orderCode (Public - Hết 15 phút)
  // -----------------------------------------------------------------------
  huyDonQuaHanQR: async (req, res) => {
    try {
      const orderCode = Number(req.params.orderCode);
      if (!orderCode) {
        return res.status(400).json({
          success: false,
          message: "Mã giao dịch orderCode không hợp lệ.",
        });
      }

      const booking = await DatPhongModel.getByOrderCode(orderCode);
      if (!booking) {
        return res.status(404).json({
          success: false,
          message: "Không tìm thấy đơn đặt cọc.",
        });
      }

      if (booking.TrangThai !== "ChoThanhToan") {
        const isPaid = [
          "DaDatCoc",
          "DaHoanCoc_ChotThue",
          "DaHoanCoc_KhongThue",
          "TrungLapCanHoan",
        ].includes(booking.TrangThai);
        return res.status(200).json({
          success: true,
          data: {
            paid: isPaid,
            trangThai: booking.TrangThai,
            maTraCuu: booking.MaTraCuu,
            tokenTraCuu: isPaid ? booking.TokenTraCuu : undefined,
          },
        });
      }

      let amountCheck = null;

      // Kiểm tra lần cuối với PayOS tránh trường hợp khách chuyển ở giây 14:59
      try {
        const payosConfig = await DatPhongModel.getPayOSConfig();
        const credentials = resolvePayOSCredentials(payosConfig);
        const payosData = await fetchPayOSPaymentStatus(orderCode, credentials);
        amountCheck = evaluatePayOSAmount(payosData, booking.SoTienCoc);

        if (amountCheck.payosStatus === "PAID" && amountCheck.isSufficient) {
          const io = req.app?.get?.("io") || global.io;
          const result = await DatPhongController.xacNhanThanhToanCocTuDong(
            orderCode,
            io,
            payosData,
          );
          return res.status(200).json({
            success: true,
            data: {
              paid: true,
              trangThai: result.booking.TrangThai,
              maTraCuu: result.booking.MaTraCuu,
              tokenTraCuu: result.booking.TokenTraCuu,
              expectedAmount: amountCheck.expectedAmount,
              paidAmount: amountCheck.paidAmount,
              overpaidAmount: amountCheck.overpaidAmount,
              amountStatus: amountCheck.amountStatus,
              isWrongAmount: amountCheck.isWrongAmount,
              warningMessage: amountCheck.warningMessage,
            },
          });
        }
      } catch {
        // Bỏ qua lỗi mạng khi kiểm tra PayOS và tiến hành hủy đơn
      }

      const hasPartialPayment = amountCheck?.amountStatus === "UNDERPAID";
      const cancelReason = hasPartialPayment
        ? `Quá hạn 15 phút và khách chuyển thiếu tiền (đã nhận ${formatVND(
            amountCheck.paidAmount,
          )} / yêu cầu ${formatVND(amountCheck.expectedAmount)})`
        : "Tự động hủy do quá 15 phút chưa hoàn tất thanh toán";

      await cancelPayOSPaymentLink(orderCode, cancelReason);
      await cancelBookingAndReleaseRoom(
        booking.MaDP,
        booking.MaPhong,
        cancelReason,
      );

      if (hasPartialPayment) {
        const io = req.app?.get?.("io") || global.io;
        await createAndEmitBookingNotification({
          booking,
          tieuDe: `[Hết hạn — Chuyển thiếu tiền cọc] ${booking.TenPhong} - ${booking.MaTraCuu}`,
          noiDung: `Đơn ${booking.MaTraCuu} (khách ${booking.HoTenKhach}, SĐT: ${booking.SDT}) đã hết hạn 15 phút nhưng khách đã chuyển thiếu ${formatVND(
            amountCheck.paidAmount,
          )} / ${formatVND(
            amountCheck.expectedAmount,
          )}. Vui lòng liên hệ khách kiểm tra và hoàn lại số tiền đã chuyển.`,
          dedupKeyword: "Hết hạn — Chuyển thiếu tiền cọc",
          io,
        });
      }

      return res.status(200).json({
        success: true,
        message: hasPartialPayment
          ? `Đơn đặt cọc đã hủy do quá 15 phút và chuyển thiếu tiền (đã nhận ${formatVND(
              amountCheck.paidAmount,
            )}). Vui lòng liên hệ quản lý cơ sở để được hỗ trợ hoàn tiền.`
          : "Đơn đặt cọc đã hủy do quá 15 phút. Phòng đã trở về trạng thái không có cọc.",
        data: {
          paid: false,
          trangThai: "DaHuy",
          maTraCuu: booking.MaTraCuu,
          expectedAmount: amountCheck?.expectedAmount ?? Number(booking.SoTienCoc),
          paidAmount: amountCheck?.paidAmount ?? 0,
          remainingAmount: amountCheck?.remainingAmount ?? 0,
          amountStatus: amountCheck?.amountStatus ?? "UNPAID",
          isWrongAmount: Boolean(hasPartialPayment),
          warningMessage: hasPartialPayment
            ? `Hệ thống ghi nhận bạn đã chuyển ${formatVND(
                amountCheck.paidAmount,
              )} nhưng còn thiếu ${formatVND(
                amountCheck.remainingAmount,
              )} khi mã QR hết hạn. Vui lòng liên hệ quản lý cơ sở để được đối soát hoàn lại.`
            : null,
        },
      });
    } catch (error) {
      console.error("Lỗi huyDonQuaHanQR:", error);
      return res.status(500).json({
        success: false,
        message: "Lỗi máy chủ khi hủy đơn đặt cọc quá hạn.",
      });
    }
  },

  // -----------------------------------------------------------------------
  // 4. [GET] /api/dat-phong/hoa-don/:maTraCuu (Public ?token=... hoặc ?sdt=...)
  // -----------------------------------------------------------------------
  layHoaDonDatCoc: async (req, res) => {
    try {
      const maTraCuu = String(req.params.maTraCuu || "").trim();
      const token = String(req.query.token || "").trim();
      const sdt = String(req.query.sdt || "").trim();

      if (!maTraCuu) {
        return res.status(400).json({
          success: false,
          message: "Thiếu mã tra cứu biên lai.",
        });
      }

      if (!token && !sdt) {
        return res.status(401).json({
          success: false,
          message:
            "Vui lòng cung cấp mã xác thực (token) hoặc số điện thoại đặt phòng để xem biên lai.",
        });
      }

      const booking = await DatPhongModel.getByMaTraCuu(maTraCuu);
      if (!booking) {
        return res.status(404).json({
          success: false,
          message: "Không tìm thấy biên lai đặt cọc với mã tra cứu này.",
        });
      }

      const isValidToken = token && token === booking.TokenTraCuu;
      const isValidSdt = sdt && sdt === String(booking.SDT || "").trim();

      if (!isValidToken && !isValidSdt) {
        return res.status(403).json({
          success: false,
          message: "Thông tin xác thực biên lai không khớp.",
        });
      }

      const payosConfig = await DatPhongModel.getPayOSConfig();
      const { TokenTraCuu, ...safeBooking } = booking;

      return res.status(200).json({
        success: true,
        data: {
          ...safeBooking,
          SoTienCoc: Number(safeBooking.SoTienCoc) || 0,
          SoTienHoan: Number(safeBooking.SoTienHoan) || 0,
          GiaPhong: Number(safeBooking.GiaPhong) || 0,
          DienTich: Number(safeBooking.DienTich) || 0,
          ThongTinNganHangNhan: payosConfig
            ? {
                TenNganHang: payosConfig.TenNganHang,
                STK: payosConfig.STK,
                ChuTaiKhoan: payosConfig.ChuTaiKhoan,
              }
            : null,
        },
      });
    } catch (error) {
      console.error("Lỗi layHoaDonDatCoc:", error);
      return res.status(500).json({
        success: false,
        message: "Lỗi máy chủ khi tải biên lai đặt cọc.",
      });
    }
  },

  // -----------------------------------------------------------------------
  // 5. [GET] /api/dat-phong/quan-ly (ChuTro, QuanLy)
  // -----------------------------------------------------------------------
  layDanhSachQuanLy: async (req, res) => {
    try {
      const user = await getCurrentUserFromDB(req);
      if (!user) {
        return res.status(401).json({
          success: false,
          message: "Vui lòng đăng nhập để truy cập danh sách đặt phòng.",
        });
      }

      if (!["ChuTro", "QuanLy", "Admin"].includes(String(user.Quyen).trim())) {
        return res.status(403).json({
          success: false,
          message: "Bạn không có quyền xem danh sách đặt cọc giữ phòng.",
        });
      }

      const { allowedRoomIds, allKhu } = await getAccessibleRoomsAndKhu(user);
      const { maKhu, maPhong, trangThai, keyword } = req.query;

      const list = await DatPhongModel.getManagementList({
        allowedRoomIds,
        maKhu,
        maPhong,
        trangThai,
        keyword,
      });

      const thongKe = {
        tongDon: list.length,
        choThanhToan: 0,
        daDatCoc: 0,
        trungLapCanHoan: 0,
        daHoanCoc: 0,
        quaHanMatCoc: 0,
        daHuy: 0,
      };

      const sanitizedList = list.map((item) => {
        if (item.TrangThai === "ChoThanhToan") thongKe.choThanhToan += 1;
        else if (item.TrangThai === "DaDatCoc") thongKe.daDatCoc += 1;
        else if (item.TrangThai === "TrungLapCanHoan")
          thongKe.trungLapCanHoan += 1;
        else if (
          item.TrangThai === "DaHoanCoc_ChotThue" ||
          item.TrangThai === "DaHoanCoc_KhongThue"
        ) {
          thongKe.daHoanCoc += 1;
        } else if (item.TrangThai === "QuaHanMatCoc") thongKe.quaHanMatCoc += 1;
        else if (item.TrangThai === "DaHuy") thongKe.daHuy += 1;

        return {
          ...item,
          SoTienCoc: Number(item.SoTienCoc) || 0,
          SoTienHoan: Number(item.SoTienHoan) || 0,
          GiaPhong: Number(item.GiaPhong) || 0,
          DienTich: Number(item.DienTich) || 0,
        };
      });

      return res.status(200).json({
        success: true,
        data: {
          danhSach: sanitizedList,
          thongKe,
          khuTroList: allKhu,
        },
      });
    } catch (error) {
      console.error("Lỗi layDanhSachQuanLy:", error);
      return res.status(500).json({
        success: false,
        message: "Lỗi máy chủ khi tải danh sách đặt cọc giữ phòng.",
      });
    }
  },

  // -----------------------------------------------------------------------
  // 6. [PUT] /api/dat-phong/:maDP/hoan-coc (ChuTro, QuanLy)
  // -----------------------------------------------------------------------
  xacNhanHoanCoc: async (req, res) => {
    try {
      const user = await getCurrentUserFromDB(req);
      if (!user) {
        return res.status(401).json({
          success: false,
          message: "Vui lòng đăng nhập để thực hiện thao tác này.",
        });
      }

      if (!["ChuTro", "QuanLy", "Admin"].includes(String(user.Quyen).trim())) {
        return res.status(403).json({
          success: false,
          message: "Bạn không có quyền xác nhận hoàn cọc.",
        });
      }

      const maDP = Number(req.params.maDP);
      const { ketQua, phuongThucHoan, ghiChuHoanCoc } = req.body;

      if (!maDP) {
        return res.status(400).json({
          success: false,
          message: "Mã đơn đặt phòng không hợp lệ.",
        });
      }

      if (!["ChotThue", "KhongThue", "TrungLap"].includes(ketQua)) {
        return res.status(400).json({
          success: false,
          message: "ketQua phải là 'ChotThue', 'KhongThue' hoặc 'TrungLap'.",
        });
      }

      if (!["TienMat", "ChuyenKhoan"].includes(phuongThucHoan)) {
        return res.status(400).json({
          success: false,
          message: "phuongThucHoan phải là 'TienMat' hoặc 'ChuyenKhoan'.",
        });
      }

      const existing = await DatPhongModel.getById(maDP);
      if (!existing) {
        return res.status(404).json({
          success: false,
          message: "Không tìm thấy đơn đặt phòng.",
        });
      }

      const { allowedRoomIds } = await getAccessibleRoomsAndKhu(user);
      if (!allowedRoomIds.includes(Number(existing.MaPhong))) {
        return res.status(403).json({
          success: false,
          message:
            "Bạn chỉ được xử lý đơn đặt cọc thuộc khu trọ mình phụ trách.",
        });
      }

      const result = await DatPhongModel.confirmRefundTransaction({
        maDP,
        ketQua,
        phuongThucHoan,
        ghiChuHoanCoc: ghiChuHoanCoc ? String(ghiChuHoanCoc).trim() : null,
        nguoiXuLy: user.MaND,
      });

      if (result.error === "NOT_FOUND") {
        return res.status(404).json({
          success: false,
          message: "Không tìm thấy đơn đặt phòng.",
        });
      }

      if (result.error === "INVALID_STATUS") {
        return res.status(409).json({
          success: false,
          message: result.message,
        });
      }

      const updatedBooking = await DatPhongModel.getById(maDP);
      await dispatchBookingEmail("REFUND", updatedBooking);

      return res.status(200).json({
        success: true,
        message:
          ketQua === "ChotThue"
            ? "Đã xác nhận hoàn cọc và giữ trạng thái phòng để lập hợp đồng thuê."
            : ketQua === "KhongThue"
              ? "Đã xác nhận hoàn cọc và mở lại phòng về trạng thái Trống."
              : "Đã xác nhận hoàn cọc 100% cho đơn trùng lặp.",
        data: {
          ...updatedBooking,
          SoTienCoc: Number(updatedBooking.SoTienCoc) || 0,
          SoTienHoan: Number(updatedBooking.SoTienHoan) || 0,
        },
      });
    } catch (error) {
      console.error("Lỗi xacNhanHoanCoc:", error);
      return res.status(500).json({
        success: false,
        message: "Lỗi máy chủ khi xác nhận hoàn cọc.",
      });
    }
  },

  // -----------------------------------------------------------------------
  // 7. [GET] /api/dat-phong/phong/:maPhong (Public)
  // -----------------------------------------------------------------------
  layThongTinPhongDatCoc: async (req, res) => {
    try {
      const maPhong = Number(req.params.maPhong);
      if (!maPhong) {
        return res
          .status(400)
          .json({ success: false, message: "Mã phòng không hợp lệ." });
      }
      const phong = await DatPhongModel.getPhongWithKhuById(maPhong);
      if (!phong) {
        return res
          .status(404)
          .json({ success: false, message: "Không tìm thấy phòng trọ." });
      }
      const gia = Number(phong.Gia) || 0;
      return res.status(200).json({
        success: true,
        data: {
          ...phong,
          Gia: gia,
          DienTich: Number(phong.DienTich) || 0,
          TyLeCoc: 15,
          SoTienCocQuyDinh: calculateFixedDeposit(gia),
        },
      });
    } catch (error) {
      console.error("Lỗi layThongTinPhongDatCoc:", error);
      return res.status(500).json({
        success: false,
        message: "Lỗi máy chủ khi tải thông tin phòng.",
      });
    }
  },

  // -----------------------------------------------------------------------
  // 8. [DELETE] /api/dat-phong/:maDP (ChuTro, QuanLy)
  // Chỉ cho phép xóa đơn có TrangThai = 'DaHuy' hoặc 'QuaHanMatCoc'
  // -----------------------------------------------------------------------
  xoaDatPhong: async (req, res) => {
    try {
      const user = await getCurrentUserFromDB(req);
      if (!user) {
        return res.status(401).json({
          success: false,
          message: "Vui lòng đăng nhập để thực hiện thao tác này.",
        });
      }

      if (!["ChuTro", "QuanLy", "Admin"].includes(String(user.Quyen).trim())) {
        return res.status(403).json({
          success: false,
          message: "Bạn không có quyền xóa đơn đặt cọc.",
        });
      }

      const maDP = Number(req.params.maDP);
      if (!maDP) {
        return res.status(400).json({
          success: false,
          message: "Mã đơn đặt phòng không hợp lệ.",
        });
      }

      const existing = await DatPhongModel.getById(maDP);
      if (!existing) {
        return res.status(404).json({
          success: false,
          message: "Không tìm thấy đơn đặt cọc cần xóa.",
        });
      }

      const { allowedRoomIds } = await getAccessibleRoomsAndKhu(user);
      if (!allowedRoomIds.includes(Number(existing.MaPhong))) {
        return res.status(403).json({
          success: false,
          message: "Bạn chỉ được xóa đơn đặt cọc thuộc khu trọ mình phụ trách.",
        });
      }

      if (!["DaHuy", "QuaHanMatCoc"].includes(existing.TrangThai)) {
        return res.status(409).json({
          success: false,
          message:
            "Chỉ có thể xóa hóa đơn đặt cọc ở trạng thái Đã hủy hoặc Quá hạn mất cọc.",
        });
      }

      const deleted = await DatPhongModel.deleteExpiredOrCancelledById(maDP);
      if (!deleted) {
        return res.status(409).json({
          success: false,
          message:
            "Không thể xóa đơn đặt cọc này (trạng thái có thể đã thay đổi).",
        });
      }

      return res.status(200).json({
        success: true,
        message: `Đã xóa vĩnh viễn hóa đơn đặt cọc ${existing.MaTraCuu}.`,
      });
    } catch (error) {
      console.error("Lỗi xoaDatPhong:", error);
      return res.status(500).json({
        success: false,
        message: "Lỗi máy chủ khi xóa đơn đặt cọc.",
      });
    }
  },
};

module.exports = DatPhongController;
````

## File: src/app/controllers/dichVu.controller.js
````javascript
// server/src/app/controllers/dichVu.controller.js
const PhiDichVuModel = require('../models/phiDichVu.model');
const ChiTietPhiDichVuModel = require('../models/chiTietPhiDichVu.model');

const DichVuController = {
  // 1. [GET] /api/dich-vu (?search=...)
  getDanhSachDichVu: async (req, res) => {
    try {
      const { search = '' } = req.query;

      const [dsDichVu, dsChiTiet] = await Promise.all([
        PhiDichVuModel.getAll(search),
        ChiTietPhiDichVuModel.getAll(),
      ]);

      const data = dsDichVu.map((dv) => {
        const assignedAll = dsChiTiet.filter(
          (ct) => Number(ct.MaDV) === Number(dv.MaDV)
        );
        const assignedActive = assignedAll.filter(
          (ct) => ct.TrangThaiHopDong === 'ConHieuLuc'
        );

        return {
          ...dv,
          SoHopDongApDung: assignedActive.length,
          TongHopDongLichSu: assignedAll.length,
        };
      });

      return res.status(200).json({
        success: true,
        data,
      });
    } catch (error) {
      console.error('Lỗi getDanhSachDichVu:', error);
      return res.status(500).json({
        success: false,
        message: 'Lỗi máy chủ khi tải danh sách phí dịch vụ',
      });
    }
  },

  // 2. [GET] /api/dich-vu/:maDV
  getChiTietDichVu: async (req, res) => {
    try {
      const maDV = Number(req.params.maDV);
      if (!Number.isInteger(maDV) || maDV <= 0) {
        return res.status(400).json({
          success: false,
          message: 'Mã dịch vụ không hợp lệ',
        });
      }

      const dichVu = await PhiDichVuModel.getById(maDV);
      if (!dichVu) {
        return res.status(404).json({
          success: false,
          message: 'Không tìm thấy phí dịch vụ này',
        });
      }

      const dsChiTiet = await ChiTietPhiDichVuModel.getByMaDV(maDV);
      const soConHieuLuc = dsChiTiet.filter(
        (ct) => ct.TrangThaiHopDong === 'ConHieuLuc'
      ).length;

      return res.status(200).json({
        success: true,
        data: {
          ...dichVu,
          SoHopDongApDung: soConHieuLuc,
          TongHopDongLichSu: dsChiTiet.length,
        },
      });
    } catch (error) {
      console.error('Lỗi getChiTietDichVu:', error);
      return res.status(500).json({
        success: false,
        message: 'Lỗi máy chủ khi lấy thông tin phí dịch vụ',
      });
    }
  },

  // 3. [POST] /api/dich-vu
  themDichVu: async (req, res) => {
    try {
      const { TenDV, DonGia, DonViTinh, MoTa } = req.body;

      if (!TenDV || !String(TenDV).trim()) {
        return res.status(400).json({
          success: false,
          message: 'Vui lòng nhập tên phí dịch vụ',
        });
      }

      const donGiaNum = Number(DonGia);
      if (
        DonGia === undefined ||
        DonGia === null ||
        String(DonGia).trim() === '' ||
        !Number.isFinite(donGiaNum) ||
        donGiaNum < 0
      ) {
        return res.status(400).json({
          success: false,
          message: 'Đơn giá dịch vụ phải là số không âm hợp lệ',
        });
      }

      if (!DonViTinh || !String(DonViTinh).trim()) {
        return res.status(400).json({
          success: false,
          message:
            'Vui lòng nhập đơn vị tính (VD: Tháng, Xe/Tháng, Người/Tháng...)',
        });
      }

      const existed = await PhiDichVuModel.getByName(TenDV);
      if (existed) {
        return res.status(400).json({
          success: false,
          message: `Phí dịch vụ "${String(TenDV).trim()}" đã tồn tại trong hệ thống`,
        });
      }

      const maDVMoi = await PhiDichVuModel.create({
        TenDV,
        DonGia: donGiaNum,
        DonViTinh,
        MoTa,
      });

      return res.status(201).json({
        success: true,
        message: 'Thêm phí dịch vụ mới thành công!',
        data: { MaDV: maDVMoi },
      });
    } catch (error) {
      console.error('Lỗi themDichVu:', error);
      return res.status(500).json({
        success: false,
        message: 'Lỗi máy chủ khi thêm phí dịch vụ',
      });
    }
  },

  // 4. [PUT] /api/dich-vu/:maDV
  suaDichVu: async (req, res) => {
    try {
      const maDV = Number(req.params.maDV);
      const { TenDV, DonGia, DonViTinh, MoTa } = req.body;

      if (!Number.isInteger(maDV) || maDV <= 0) {
        return res.status(400).json({
          success: false,
          message: 'Mã dịch vụ không hợp lệ',
        });
      }

      if (!TenDV || !String(TenDV).trim()) {
        return res.status(400).json({
          success: false,
          message: 'Vui lòng nhập tên phí dịch vụ',
        });
      }

      const donGiaNum = Number(DonGia);
      if (
        DonGia === undefined ||
        DonGia === null ||
        String(DonGia).trim() === '' ||
        !Number.isFinite(donGiaNum) ||
        donGiaNum < 0
      ) {
        return res.status(400).json({
          success: false,
          message: 'Đơn giá dịch vụ phải là số không âm hợp lệ',
        });
      }

      if (!DonViTinh || !String(DonViTinh).trim()) {
        return res.status(400).json({
          success: false,
          message: 'Vui lòng nhập đơn vị tính',
        });
      }

      const currentDV = await PhiDichVuModel.getById(maDV);
      if (!currentDV) {
        return res.status(404).json({
          success: false,
          message: 'Không tìm thấy phí dịch vụ cần sửa',
        });
      }

      const duplicate = await PhiDichVuModel.getByName(TenDV, maDV);
      if (duplicate) {
        return res.status(400).json({
          success: false,
          message: `Tên phí dịch vụ "${String(TenDV).trim()}" đã tồn tại trong hệ thống`,
        });
      }

      await PhiDichVuModel.update(maDV, {
        TenDV,
        DonGia: donGiaNum,
        DonViTinh,
        MoTa,
      });

      return res.status(200).json({
        success: true,
        message: 'Cập nhật phí dịch vụ thành công!',
      });
    } catch (error) {
      console.error('Lỗi suaDichVu:', error);
      return res.status(500).json({
        success: false,
        message: 'Lỗi máy chủ khi cập nhật phí dịch vụ',
      });
    }
  },

  // 5. [DELETE] /api/dich-vu/:maDV
  xoaDichVu: async (req, res) => {
    try {
      const maDV = Number(req.params.maDV);
      if (!Number.isInteger(maDV) || maDV <= 0) {
        return res.status(400).json({
          success: false,
          message: 'Mã dịch vụ không hợp lệ',
        });
      }

      const currentDV = await PhiDichVuModel.getById(maDV);
      if (!currentDV) {
        return res.status(404).json({
          success: false,
          message: 'Không tìm thấy phí dịch vụ cần xóa',
        });
      }

      const { tongHopDong, hopDongConHieuLuc } =
        await ChiTietPhiDichVuModel.countByMaDV(maDV);
      if (tongHopDong > 0) {
        return res.status(400).json({
          success: false,
          message:
            hopDongConHieuLuc > 0
              ? `Không thể xóa! Phí dịch vụ "${currentDV.TenDV}" đang được áp dụng trong ${hopDongConHieuLuc} hợp đồng còn hiệu lực (tổng ${tongHopDong} hợp đồng lịch sử).`
              : `Không thể xóa! Phí dịch vụ "${currentDV.TenDV}" đang nằm trong dữ liệu lịch sử của ${tongHopDong} hợp đồng đã kết thúc.`,
        });
      }

      await PhiDichVuModel.delete(maDV);

      return res.status(200).json({
        success: true,
        message: 'Đã xóa phí dịch vụ thành công!',
      });
    } catch (error) {
      console.error('Lỗi xoaDichVu:', error);
      return res.status(500).json({
        success: false,
        message: 'Lỗi máy chủ khi xóa phí dịch vụ',
      });
    }
  },
};

module.exports = DichVuController;
````

## File: src/app/controllers/dienNuoc.controller.js
````javascript
// server/src/app/controllers/dienNuoc.controller.js
const ChiSoDienNuocModel = require('../models/chiSoDienNuoc.model');
const GiaDienNuocModel = require('../models/giaDienNuoc.model');
const KhuTroModel = require('../models/khuTro.model');
const PhongTroModel = require('../models/phongTro.model');
const HopDongModel = require('../models/hopDong.model');
const ChiTietHopDongModel = require('../models/chiTietHopDong.model');
const HoaDonModel = require('../models/hoaDon.model');

// Helper thuần JS: Nhận diện bản ghi chỉ số bàn giao hợp đồng đầu kỳ thuần túy
// (Tiêu thụ = 0, trùng ngày NgayBD hợp đồng của phòng và chưa lập hóa đơn)
const isHandoverOnlyReading = (cs, hdStartSet, billedCSSet) => {
  if (!cs) return false;
  if (billedCSSet.has(Number(cs.MaCS))) return false;
  const zeroDiff =
    Number(cs.SoDienCu) === Number(cs.SoDienMoi) &&
    Number(cs.SoNuocCu) === Number(cs.SoNuocMoi);
  if (!zeroDiff) return false;
  const ngayGhi = String(cs.NgayGhi || '').slice(0, 10);
  return hdStartSet.has(`${Number(cs.MaPhong)}_${ngayGhi}`);
};

// Kiểm tra trong tháng của `ngayGhi` phòng đã có bản ghi CHỐT THÁNG hay chưa (thông qua các Model độc lập)
const findExistingMonthlyReading = async (maPhong, ngayGhi, excludeMaCS = null) => {
  const [csInMonth, roomContracts, roomInvoices] = await Promise.all([
    ChiSoDienNuocModel.getByPhongAndMonth(maPhong, ngayGhi, excludeMaCS),
    HopDongModel.getByMaPhongList([Number(maPhong)]),
    HoaDonModel.getByRoomIds([Number(maPhong)]),
  ]);

  if (!csInMonth || csInMonth.length === 0) return null;

  const hdStartSet = new Set(
    (roomContracts || [])
      .filter((h) => h.NgayBD)
      .map((h) => `${Number(h.MaPhong)}_${String(h.NgayBD).slice(0, 10)}`)
  );
  const billedCSSet = new Set((roomInvoices || []).map((hd) => Number(hd.MaCS)));

  return (
    csInMonth.find((cs) => !isHandoverOnlyReading(cs, hdStartSet, billedCSSet)) ||
    null
  );
};

// Lấy danh sách phòng và khung thời gian cư trú của Khách thuê thông qua các Model độc lập
const getTenantRentalWindows = async (maND) => {
  const [dsChiTiet, dsHopDong, dsKhuTro] = await Promise.all([
    ChiTietHopDongModel.getByMaND(maND),
    HopDongModel.getAll(),
    KhuTroModel.getAll(),
  ]);

  if (!dsChiTiet || dsChiTiet.length === 0) {
    return { rooms: [], windows: [] };
  }

  const hdMap = new Map((dsHopDong || []).map((h) => [Number(h.MaHDT), h]));
  const khuMap = new Map((dsKhuTro || []).map((k) => [Number(k.MaKhu), k]));

  const windows = [];
  const roomIdSet = new Set();

  for (const ct of dsChiTiet) {
    const hd = hdMap.get(Number(ct.MaHDT));
    if (!hd) continue;
    const maPhong = Number(hd.MaPhong);
    roomIdSet.add(maPhong);
    windows.push({
      MaPhong: maPhong,
      startDate: String(ct.NgayVao || hd.NgayBD || '').slice(0, 10),
      endDate: String(ct.NgayDi || hd.NgayKT || '').slice(0, 10),
    });
  }

  if (roomIdSet.size === 0) {
    return { rooms: [], windows: [] };
  }

  const maKhuIds = (dsKhuTro || []).map((k) => Number(k.MaKhu));
  const allRooms =
    typeof PhongTroModel.getByMaKhuIds === 'function'
      ? (await PhongTroModel.getByMaKhuIds(maKhuIds)) || []
      : (await PhongTroModel.getAll()) || [];

  const rooms = allRooms
    .filter((p) => roomIdSet.has(Number(p.MaPhong)))
    .map((p) => {
      const khu = khuMap.get(Number(p.MaKhu));
      return {
        MaPhong: Number(p.MaPhong),
        TenPhong: p.TenPhong,
        MaKhu: Number(p.MaKhu),
        TrangThai: p.TrangThai,
        TenKhu: khu ? khu.TenKhu : '',
      };
    });

  return { rooms, windows };
};

const DienNuocController = {
  // [GET] /api/dien-nuoc/nguoi-thue (?maPhong=...&thangNam=...&search=...)
  getDanhSachChiSoNguoiThue: async (req, res) => {
    try {
      const { maPhong = '', thangNam = '', search = '' } = req.query;
      const maND = Number(req.user.maND || req.user.MaND);

      const { rooms: myRooms, windows: myWindows } = await getTenantRentalWindows(maND);
      const allowedRoomIds = myRooms.map((r) => Number(r.MaPhong));

      if (allowedRoomIds.length === 0) {
        const giaHienTai = (await GiaDienNuocModel.getCurrentPrice()) || {
          GiaDien: 3800,
          GiaNuoc: 18000,
          NgayApDung: '2026-08-01',
        };
        return res.status(200).json({
          success: true,
          data: [],
          giaHienTai,
          phongList: [],
        });
      }

      const [dsChiSoAll, dsGia] = await Promise.all([
        ChiSoDienNuocModel.getByMaPhongList(allowedRoomIds),
        GiaDienNuocModel.getAll(),
      ]);

      const giaHienTai = dsGia[0] || {
        GiaDien: 3800,
        GiaNuoc: 18000,
        NgayApDung: '2026-08-01',
      };

      // Cô lập chỉ số điện nước trong đúng khoảng thời gian cư trú của khách thuê
      const dsChiSoHopLe = (dsChiSoAll || []).filter((cs) => {
        const roomId = Number(cs.MaPhong);
        const ngayGhi = String(cs.NgayGhi || '').slice(0, 10);
        return myWindows.some(
          (w) =>
            w.MaPhong === roomId &&
            (!w.startDate || ngayGhi >= w.startDate) &&
            (!w.endDate || ngayGhi <= w.endDate)
        );
      });

      let data = dsChiSoHopLe.map((cs) => {
        const room = myRooms.find((r) => Number(r.MaPhong) === Number(cs.MaPhong));
        const matchedPrice =
          dsGia.find((g) => String(g.NgayApDung) <= String(cs.NgayGhi)) || giaHienTai;

        const soDienTieuThu = Math.max(0, Number(cs.SoDienMoi) - Number(cs.SoDienCu));
        const soNuocTieuThu = Math.max(0, Number(cs.SoNuocMoi) - Number(cs.SoNuocCu));
        const tienDienTamTinh = soDienTieuThu * Number(matchedPrice.GiaDien);
        const tienNuocTamTinh = soNuocTieuThu * Number(matchedPrice.GiaNuoc);

        return {
          ...cs,
          TenPhong: room ? room.TenPhong : `Phòng #${cs.MaPhong}`,
          MaKhu: room ? room.MaKhu : null,
          TenKhu: room && room.TenKhu ? room.TenKhu : '',
          SoDienTieuThu: soDienTieuThu,
          SoNuocTieuThu: soNuocTieuThu,
          DonGiaDienApDung: Number(matchedPrice.GiaDien),
          DonGiaNuocApDung: Number(matchedPrice.GiaNuoc),
          TienDienTamTinh: tienDienTamTinh,
          TienNuocTamTinh: tienNuocTamTinh,
          TongTienDienNuoc: tienDienTamTinh + tienNuocTamTinh,
        };
      });

      if (maPhong) {
        data = data.filter((item) => Number(item.MaPhong) === Number(maPhong));
      }

      if (thangNam && thangNam.trim() !== '') {
        data = data.filter(
          (item) => item.NgayGhi && String(item.NgayGhi).startsWith(thangNam.trim())
        );
      }

      if (search && search.trim() !== '') {
        const kw = search.trim().toLowerCase();
        data = data.filter(
          (item) =>
            item.TenPhong.toLowerCase().includes(kw) ||
            item.TenKhu.toLowerCase().includes(kw) ||
            String(item.MaCS).includes(kw)
        );
      }

      return res.status(200).json({
        success: true,
        data,
        giaHienTai,
        phongList: myRooms,
      });
    } catch (error) {
      console.error('Lỗi getDanhSachChiSoNguoiThue:', error);
      return res.status(500).json({
        success: false,
        message: 'Lỗi máy chủ khi tải chỉ số điện nước của người thuê',
      });
    }
  },

  // Hàm nội bộ: Lấy Khu trọ & Phòng theo quyền (Fail-closed: chỉ ChuTro & QuanLy)
  getAccessibleKhusAndRooms: async (user) => {
    const quyen = user?.quyen || user?.Quyen || '';
    const maND = Number(user?.maND || user?.MaND || 0);

    let allowedKhus = [];
    if (quyen === 'ChuTro') {
      allowedKhus = await KhuTroModel.getAll();
    } else if (quyen === 'QuanLy') {
      allowedKhus = await KhuTroModel.getByMaND(maND);
    } else {
      return { allowedKhus: [], allowedRooms: [], allowedRoomIds: [] };
    }

    if (!allowedKhus || allowedKhus.length === 0) {
      return { allowedKhus: [], allowedRooms: [], allowedRoomIds: [] };
    }

    const maKhuIds = allowedKhus.map((k) => Number(k.MaKhu));
    const allowedRooms = await PhongTroModel.getByMaKhuIds(maKhuIds);
    const allowedRoomIds = allowedRooms.map((r) => Number(r.MaPhong));

    return { allowedKhus, allowedRooms, allowedRoomIds };
  },

  // 1. [GET] /api/dien-nuoc/options (?thangNam=YYYY-MM)
  getOptions: async (req, res) => {
    try {
      const { thangNam = '' } = req.query;

      const [
        { allowedKhus, allowedRooms, allowedRoomIds },
        giaHienTai,
        dsChiSo,
        dsHopDong,
        dsHoaDon,
      ] = await Promise.all([
        DienNuocController.getAccessibleKhusAndRooms(req.user),
        GiaDienNuocModel.getCurrentPrice(),
        ChiSoDienNuocModel.getAll(),
        HopDongModel.getAll(),
        HoaDonModel.getAll(),
      ]);

      const hdStartSet = new Set(
        (dsHopDong || [])
          .filter((h) => h.NgayBD)
          .map((h) => `${Number(h.MaPhong)}_${String(h.NgayBD).slice(0, 10)}`)
      );
      const billedCSSet = new Set((dsHoaDon || []).map((hd) => Number(hd.MaCS)));

      const latestIndexByRoom = {};
      const recordedInMonthByRoom = {};

      for (const cs of dsChiSo || []) {
        const roomId = Number(cs.MaPhong);
        if (!allowedRoomIds.includes(roomId)) continue;

        if (!latestIndexByRoom[roomId]) {
          latestIndexByRoom[roomId] = {
            SoDienMoiGanNhat: Number(cs.SoDienMoi) || 0,
            SoNuocMoiGanNhat: Number(cs.SoNuocMoi) || 0,
            NgayGhiGanNhat: cs.NgayGhi,
          };
        }

        const ngayGhiStr = String(cs.NgayGhi || '').slice(0, 10);
        const laBanGiaoThuan = isHandoverOnlyReading(cs, hdStartSet, billedCSSet);

        if (
          thangNam &&
          ngayGhiStr.startsWith(thangNam.trim()) &&
          !laBanGiaoThuan &&
          !recordedInMonthByRoom[roomId]
        ) {
          recordedInMonthByRoom[roomId] = {
            MaCS: cs.MaCS,
            SoDienCu: Number(cs.SoDienCu),
            SoDienMoi: Number(cs.SoDienMoi),
            SoNuocCu: Number(cs.SoNuocCu),
            SoNuocMoi: Number(cs.SoNuocMoi),
            NgayGhi: cs.NgayGhi,
          };
        }
      }

      const phongList = allowedRooms.map((room) => {
        const roomId = Number(room.MaPhong);
        const khu = allowedKhus.find((k) => Number(k.MaKhu) === Number(room.MaKhu));
        const latest = latestIndexByRoom[roomId] || null;
        const recordedMonth = recordedInMonthByRoom[roomId] || null;

        return {
          MaPhong: room.MaPhong,
          MaKhu: room.MaKhu,
          TenPhong: room.TenPhong,
          TrangThai: room.TrangThai,
          TenKhu: khu ? khu.TenKhu : '',
          SoDienGoiY: latest ? latest.SoDienMoiGanNhat : 0,
          SoNuocGoiY: latest ? latest.SoNuocMoiGanNhat : 0,
          NgayGhiGanNhat: latest ? latest.NgayGhiGanNhat : null,
          DaGhiThangNay: Boolean(recordedMonth),
          ChiSoThangNay: recordedMonth,
        };
      });

      return res.status(200).json({
        success: true,
        data: {
          khuTroList: allowedKhus,
          phongList,
          giaHienTai,
        },
      });
    } catch (error) {
      console.error('Lỗi getOptions điện nước:', error);
      return res.status(500).json({
        success: false,
        message: 'Lỗi máy chủ khi tải dữ liệu cơ sở và phòng trọ',
      });
    }
  },

  // 2. [GET] /api/dien-nuoc
  getDanhSachChiSo: async (req, res) => {
    try {
      const { maKhu = '', maPhong = '', thangNam = '', search = '' } = req.query;

      const [{ allowedKhus, allowedRooms, allowedRoomIds }, dsChiSoAll, dsGia] =
        await Promise.all([
          DienNuocController.getAccessibleKhusAndRooms(req.user),
          ChiSoDienNuocModel.getAll(),
          GiaDienNuocModel.getAll(),
        ]);

      const giaHienTai = dsGia[0] || { GiaDien: 3800, GiaNuoc: 18000 };

      const filtered = (dsChiSoAll || []).filter((cs) =>
        allowedRoomIds.includes(Number(cs.MaPhong))
      );

      let data = filtered.map((cs) => {
        const room = allowedRooms.find((r) => Number(r.MaPhong) === Number(cs.MaPhong));
        const khu = room
          ? allowedKhus.find((k) => Number(k.MaKhu) === Number(room.MaKhu))
          : null;

        const matchedPrice =
          dsGia.find((g) => String(g.NgayApDung) <= String(cs.NgayGhi)) || giaHienTai;

        const soDienTieuThu = Math.max(0, Number(cs.SoDienMoi) - Number(cs.SoDienCu));
        const soNuocTieuThu = Math.max(0, Number(cs.SoNuocMoi) - Number(cs.SoNuocCu));
        const tienDienTamTinh = soDienTieuThu * Number(matchedPrice.GiaDien);
        const tienNuocTamTinh = soNuocTieuThu * Number(matchedPrice.GiaNuoc);

        return {
          ...cs,
          TenPhong: room ? room.TenPhong : `Phòng #${cs.MaPhong}`,
          MaKhu: room ? room.MaKhu : null,
          TenKhu: khu ? khu.TenKhu : '',
          SoDienTieuThu: soDienTieuThu,
          SoNuocTieuThu: soNuocTieuThu,
          DonGiaDienApDung: Number(matchedPrice.GiaDien),
          DonGiaNuocApDung: Number(matchedPrice.GiaNuoc),
          TienDienTamTinh: tienDienTamTinh,
          TienNuocTamTinh: tienNuocTamTinh,
          TongTienDienNuoc: tienDienTamTinh + tienNuocTamTinh,
        };
      });

      if (maKhu) {
        data = data.filter((item) => Number(item.MaKhu) === Number(maKhu));
      }
      if (maPhong) {
        data = data.filter((item) => Number(item.MaPhong) === Number(maPhong));
      }
      if (thangNam && thangNam.trim() !== '') {
        data = data.filter(
          (item) => item.NgayGhi && String(item.NgayGhi).startsWith(thangNam.trim())
        );
      }
      if (search && search.trim() !== '') {
        const kw = search.trim().toLowerCase();
        data = data.filter(
          (item) =>
            item.TenPhong.toLowerCase().includes(kw) ||
            item.TenKhu.toLowerCase().includes(kw) ||
            String(item.MaCS).includes(kw)
        );
      }

      return res.status(200).json({
        success: true,
        data,
        giaHienTai,
        khuTroList: allowedKhus,
        phongList: allowedRooms,
      });
    } catch (error) {
      console.error('Lỗi getDanhSachChiSo:', error);
      return res.status(500).json({
        success: false,
        message: 'Lỗi máy chủ khi tải danh sách chỉ số điện nước',
      });
    }
  },

  // 3. [GET] /api/dien-nuoc/chi-so/:maCS
  getChiTietChiSo: async (req, res) => {
    try {
      const maCS = Number(req.params.maCS);
      if (!maCS) {
        return res.status(400).json({
          success: false,
          message: 'Mã chỉ số không hợp lệ',
        });
      }

      const chiSo = await ChiSoDienNuocModel.getById(maCS);
      if (!chiSo) {
        return res.status(404).json({
          success: false,
          message: 'Không tìm thấy bản ghi chỉ số điện nước này',
        });
      }

      const { allowedKhus, allowedRooms, allowedRoomIds } =
        await DienNuocController.getAccessibleKhusAndRooms(req.user);

      if (!allowedRoomIds.includes(Number(chiSo.MaPhong))) {
        return res.status(403).json({
          success: false,
          message: 'Bạn không có quyền truy cập chỉ số của phòng này',
        });
      }

      const room = allowedRooms.find((r) => Number(r.MaPhong) === Number(chiSo.MaPhong));
      const khu = room
        ? allowedKhus.find((k) => Number(k.MaKhu) === Number(room.MaKhu))
        : null;

      return res.status(200).json({
        success: true,
        data: {
          ...chiSo,
          TenPhong: room ? room.TenPhong : `Phòng #${chiSo.MaPhong}`,
          MaKhu: room ? room.MaKhu : null,
          TenKhu: khu ? khu.TenKhu : '',
        },
      });
    } catch (error) {
      console.error('Lỗi getChiTietChiSo:', error);
      return res.status(500).json({
        success: false,
        message: 'Lỗi máy chủ khi tải chi tiết chỉ số điện nước',
      });
    }
  },

  // 4. [POST] /api/dien-nuoc/chi-so
  themChiSo: async (req, res) => {
    try {
      const { MaPhong, SoDienMoi, SoNuocMoi, NgayGhi } = req.body;

      if (!MaPhong || !NgayGhi) {
        return res.status(400).json({
          success: false,
          message: 'Vui lòng chọn phòng trọ và ngày ghi chỉ số',
        });
      }

      const { allowedRoomIds } = await DienNuocController.getAccessibleKhusAndRooms(
        req.user
      );

      if (!allowedRoomIds.includes(Number(MaPhong))) {
        return res.status(403).json({
          success: false,
          message: 'Bạn không có quyền ghi chỉ số cho phòng này',
        });
      }

      const existedMonth = await findExistingMonthlyReading(MaPhong, NgayGhi);
      if (existedMonth) {
        return res.status(400).json({
          success: false,
          message: `Phòng này đã có bản ghi chỉ số chốt trong tháng này (ngày ${existedMonth.NgayGhi}).`,
        });
      }

      const latestRecord = await ChiSoDienNuocModel.getLatestByMaPhong(Number(MaPhong));
      const dienCu = latestRecord ? Number(latestRecord.SoDienMoi) || 0 : 0;
      const nuocCu = latestRecord ? Number(latestRecord.SoNuocMoi) || 0 : 0;

      const dienMoi = Number(SoDienMoi);
      const nuocMoi = Number(SoNuocMoi);

      if (Number.isNaN(dienMoi) || Number.isNaN(nuocMoi)) {
        return res.status(400).json({
          success: false,
          message: 'Chỉ số điện mới và nước mới phải là số hợp lệ',
        });
      }

      if (dienMoi < dienCu) {
        return res.status(400).json({
          success: false,
          message: `Số điện mới (${dienMoi}) không được nhỏ hơn số điện cũ trong hệ thống (${dienCu})!`,
        });
      }

      if (nuocMoi < nuocCu) {
        return res.status(400).json({
          success: false,
          message: `Số nước mới (${nuocMoi}) không được nhỏ hơn số nước cũ trong hệ thống (${nuocCu})!`,
        });
      }

      const maCSMoi = await ChiSoDienNuocModel.create({
        MaPhong: Number(MaPhong),
        SoDienCu: dienCu,
        SoDienMoi: dienMoi,
        SoNuocCu: nuocCu,
        SoNuocMoi: nuocMoi,
        NgayGhi,
      });

      return res.status(201).json({
        success: true,
        message: 'Ghi chỉ số điện nước thành công!',
        data: { MaCS: maCSMoi },
      });
    } catch (error) {
      console.error('Lỗi themChiSo:', error);
      return res.status(500).json({
        success: false,
        message: 'Lỗi máy chủ khi thêm chỉ số điện nước',
      });
    }
  },

  // 5. [POST] /api/dien-nuoc/chi-so/hang-loat
  themNhieuChiSo: async (req, res) => {
    try {
      const { NgayGhi, DanhSachChiSo } = req.body;

      if (!NgayGhi || !Array.isArray(DanhSachChiSo) || DanhSachChiSo.length === 0) {
        return res.status(400).json({
          success: false,
          message: 'Vui lòng chọn ngày ghi và nhập ít nhất 1 phòng trọ',
        });
      }

      const { allowedRooms, allowedRoomIds } =
        await DienNuocController.getAccessibleKhusAndRooms(req.user);

      const validatedRecords = [];

      for (const item of DanhSachChiSo) {
        const maPhong = Number(item.MaPhong);
        const roomObj = allowedRooms.find((r) => Number(r.MaPhong) === maPhong);
        const tenPhong = roomObj ? roomObj.TenPhong : `Phòng #${maPhong}`;

        if (!allowedRoomIds.includes(maPhong)) {
          return res.status(403).json({
            success: false,
            message: `Bạn không có quyền ghi chỉ số cho ${tenPhong}!`,
          });
        }

        const existedMonth = await findExistingMonthlyReading(maPhong, NgayGhi);
        if (existedMonth) {
          return res.status(400).json({
            success: false,
            message: `${tenPhong} đã được ghi chỉ số chốt trong tháng này (ngày ${existedMonth.NgayGhi}).`,
          });
        }

        const latest = await ChiSoDienNuocModel.getLatestByMaPhong(maPhong);
        const dienCu = latest ? Number(latest.SoDienMoi) || 0 : 0;
        const nuocCu = latest ? Number(latest.SoNuocMoi) || 0 : 0;

        const dienMoi = Number(item.SoDienMoi);
        const nuocMoi = Number(item.SoNuocMoi);

        if (Number.isNaN(dienMoi) || Number.isNaN(nuocMoi)) {
          return res.status(400).json({
            success: false,
            message: `${tenPhong}: Vui lòng nhập đầy đủ số điện mới và số nước mới hợp lệ!`,
          });
        }

        if (dienMoi < dienCu) {
          return res.status(400).json({
            success: false,
            message: `${tenPhong}: Số điện mới (${dienMoi}) không được nhỏ hơn số điện cũ (${dienCu})!`,
          });
        }

        if (nuocMoi < nuocCu) {
          return res.status(400).json({
            success: false,
            message: `${tenPhong}: Số nước mới (${nuocMoi}) không được nhỏ hơn số nước cũ (${nuocCu})!`,
          });
        }

        validatedRecords.push({
          MaPhong: maPhong,
          SoDienCu: dienCu,
          SoDienMoi: dienMoi,
          SoNuocCu: nuocCu,
          SoNuocMoi: nuocMoi,
          NgayGhi,
        });
      }

      for (const rec of validatedRecords) {
        await ChiSoDienNuocModel.create(rec);
      }

      return res.status(201).json({
        success: true,
        message: `Đã lưu thành công chỉ số điện nước cho ${validatedRecords.length} phòng!`,
        data: { SoPhongDaLuu: validatedRecords.length },
      });
    } catch (error) {
      console.error('Lỗi themNhieuChiSo:', error);
      return res.status(500).json({
        success: false,
        message: 'Lỗi máy chủ khi lưu hàng loạt chỉ số điện nước',
      });
    }
  },

  // 6. [PUT] /api/dien-nuoc/chi-so/:maCS
  suaChiSo: async (req, res) => {
    try {
      const maCS = Number(req.params.maCS);
      const { SoDienMoi, SoNuocMoi, NgayGhi } = req.body;

      if (!maCS) {
        return res.status(400).json({
          success: false,
          message: 'Mã chỉ số không hợp lệ',
        });
      }

      const currentCS = await ChiSoDienNuocModel.getById(maCS);
      if (!currentCS) {
        return res.status(404).json({
          success: false,
          message: 'Không tìm thấy bản ghi chỉ số cần sửa',
        });
      }

      const { allowedRoomIds } = await DienNuocController.getAccessibleKhusAndRooms(
        req.user
      );

      if (!allowedRoomIds.includes(Number(currentCS.MaPhong))) {
        return res.status(403).json({
          success: false,
          message: 'Bạn không có quyền chỉnh sửa chỉ số của phòng này',
        });
      }

      // Kiểm tra qua HoaDonModel thay vì truy vấn SQL trực tiếp
      const linkedInvoice = await HoaDonModel.getByMaCS(maCS);
      if (linkedInvoice) {
        return res.status(400).json({
          success: false,
          message: `Chỉ số này đã gắn với Hóa đơn #${linkedInvoice.MaHD}. Vui lòng chỉnh sửa trực tiếp trong trang Quản lý Hóa đơn để tự động tính lại tiền!`,
        });
      }

      const maPhongGoc = Number(currentCS.MaPhong);
      const dienCuGoc = Number(currentCS.SoDienCu);
      const nuocCuGoc = Number(currentCS.SoNuocCu);

      const dienMoi = Number(SoDienMoi);
      const nuocMoi = Number(SoNuocMoi);

      if (Number.isNaN(dienMoi) || Number.isNaN(nuocMoi)) {
        return res.status(400).json({
          success: false,
          message: 'Chỉ số điện mới và nước mới không hợp lệ',
        });
      }

      if (dienMoi < dienCuGoc) {
        return res.status(400).json({
          success: false,
          message: `Số điện mới (${dienMoi}) không được nhỏ hơn số điện cũ cố định (${dienCuGoc})!`,
        });
      }

      if (nuocMoi < nuocCuGoc) {
        return res.status(400).json({
          success: false,
          message: `Số nước mới (${nuocMoi}) không được nhỏ hơn số nước cũ cố định (${nuocCuGoc})!`,
        });
      }

      const ngayGhiCapNhat = NgayGhi || currentCS.NgayGhi;
      const existedMonth = await findExistingMonthlyReading(
        maPhongGoc,
        ngayGhiCapNhat,
        maCS
      );
      if (existedMonth) {
        return res.status(400).json({
          success: false,
          message: `Phòng này đã có bản ghi chỉ số chốt khác trong cùng tháng!`,
        });
      }

      await ChiSoDienNuocModel.update(maCS, {
        MaPhong: maPhongGoc,
        SoDienCu: dienCuGoc,
        SoDienMoi: dienMoi,
        SoNuocCu: nuocCuGoc,
        SoNuocMoi: nuocMoi,
        NgayGhi: ngayGhiCapNhat,
      });

      return res.status(200).json({
        success: true,
        message: 'Cập nhật chỉ số điện nước thành công!',
      });
    } catch (error) {
      console.error('Lỗi suaChiSo:', error);
      return res.status(500).json({
        success: false,
        message: 'Lỗi máy chủ khi cập nhật chỉ số điện nước',
      });
    }
  },

  // 7. [DELETE] /api/dien-nuoc/chi-so/:maCS
  xoaChiSo: async (req, res) => {
    try {
      const maCS = Number(req.params.maCS);
      if (!maCS) {
        return res.status(400).json({
          success: false,
          message: 'Mã chỉ số không hợp lệ',
        });
      }

      const currentCS = await ChiSoDienNuocModel.getById(maCS);
      if (!currentCS) {
        return res.status(404).json({
          success: false,
          message: 'Không tìm thấy bản ghi chỉ số cần xóa',
        });
      }

      const { allowedRoomIds } = await DienNuocController.getAccessibleKhusAndRooms(
        req.user
      );

      if (!allowedRoomIds.includes(Number(currentCS.MaPhong))) {
        return res.status(403).json({
          success: false,
          message: 'Bạn không có quyền xóa chỉ số của phòng này',
        });
      }

      await ChiSoDienNuocModel.delete(maCS);

      return res.status(200).json({
        success: true,
        message: 'Đã xóa bản ghi chỉ số điện nước thành công!',
      });
    } catch (error) {
      if (error && (error.code === 'ER_ROW_IS_REFERENCED_2' || error.errno === 1451)) {
        return res.status(400).json({
          success: false,
          message:
            'Không thể xóa! Chỉ số điện nước này đã được sử dụng để lập Hóa đơn hàng tháng.',
        });
      }
      console.error('Lỗi xoaChiSo:', error);
      return res.status(500).json({
        success: false,
        message: 'Lỗi máy chủ khi xóa chỉ số điện nước',
      });
    }
  },

  // 8. [GET] /api/dien-nuoc/gia
  getDanhSachGia: async (req, res) => {
    try {
      const [dsGia, giaHienTai] = await Promise.all([
        GiaDienNuocModel.getAll(),
        GiaDienNuocModel.getCurrentPrice(),
      ]);

      return res.status(200).json({
        success: true,
        data: {
          giaHienTai,
          lichSuGia: dsGia,
        },
      });
    } catch (error) {
      console.error('Lỗi getDanhSachGia:', error);
      return res.status(500).json({
        success: false,
        message: 'Lỗi máy chủ khi tải đơn giá điện nước',
      });
    }
  },

  // 9. [POST] /api/dien-nuoc/gia
  capNhatGiaDienNuoc: async (req, res) => {
    try {
      const { GiaDien, GiaNuoc, NgayApDung } = req.body;

      if (
        GiaDien === undefined ||
        GiaDien === '' ||
        Number(GiaDien) < 0 ||
        GiaNuoc === undefined ||
        GiaNuoc === '' ||
        Number(GiaNuoc) < 0
      ) {
        return res.status(400).json({
          success: false,
          message: 'Đơn giá điện và đơn giá nước phải là số không âm',
        });
      }

      if (!NgayApDung) {
        return res.status(400).json({
          success: false,
          message: 'Vui lòng chọn ngày bắt đầu áp dụng đơn giá mới',
        });
      }

      const maGiaMoi = await GiaDienNuocModel.create({
        GiaDien: Number(GiaDien),
        GiaNuoc: Number(GiaNuoc),
        NgayApDung,
      });

      return res.status(201).json({
        success: true,
        message: 'Cập nhật đơn giá điện nước mới thành công!',
        data: { MaGia: maGiaMoi },
      });
    } catch (error) {
      console.error('Lỗi capNhatGiaDienNuoc:', error);
      return res.status(500).json({
        success: false,
        message: 'Lỗi máy chủ khi cập nhật đơn giá điện nước',
      });
    }
  },

  // 10. [PUT] /api/dien-nuoc/gia/:maGia
  suaGiaDienNuoc: async (req, res) => {
    try {
      const maGia = Number(req.params.maGia);
      const { GiaDien, GiaNuoc, NgayApDung } = req.body;

      if (!maGia) {
        return res.status(400).json({
          success: false,
          message: 'Mã giá không hợp lệ',
        });
      }

      const currentGia = await GiaDienNuocModel.getById(maGia);
      if (!currentGia) {
        return res.status(404).json({
          success: false,
          message: 'Không tìm thấy bản ghi đơn giá cần sửa',
        });
      }

      await GiaDienNuocModel.update(maGia, {
        GiaDien: Number(GiaDien),
        GiaNuoc: Number(GiaNuoc),
        NgayApDung,
      });

      return res.status(200).json({
        success: true,
        message: 'Đã chỉnh sửa mốc giá điện nước thành công!',
      });
    } catch (error) {
      console.error('Lỗi suaGiaDienNuoc:', error);
      return res.status(500).json({
        success: false,
        message: 'Lỗi máy chủ khi sửa đơn giá điện nước',
      });
    }
  },

  // 11. [DELETE] /api/dien-nuoc/gia/:maGia
  xoaGiaDienNuoc: async (req, res) => {
    try {
      const maGia = Number(req.params.maGia);
      const dsGia = await GiaDienNuocModel.getAll();

      if (dsGia.length <= 1) {
        return res.status(400).json({
          success: false,
          message: 'Hệ thống phải giữ lại tối thiểu 1 mức đơn giá điện nước để tính hóa đơn!',
        });
      }

      await GiaDienNuocModel.delete(maGia);

      return res.status(200).json({
        success: true,
        message: 'Đã xóa mốc giá điện nước thành công!',
      });
    } catch (error) {
      console.error('Lỗi xoaGiaDienNuoc:', error);
      return res.status(500).json({
        success: false,
        message: 'Lỗi máy chủ khi xóa mốc giá điện nước',
      });
    }
  },
};

module.exports = DienNuocController;
````

## File: src/app/controllers/hoaDon.controller.js
````javascript
// server/src/app/controllers/hoaDon.controller.js
const HoaDonModel = require('../models/hoaDon.model');
const PhatSinhModel = require('../models/phatSinh.model');
const KhuTroModel = require('../models/khuTro.model');
const PhongTroModel = require('../models/phongTro.model');
const HopDongModel = require('../models/hopDong.model');
const ChiTietHopDongModel = require('../models/chiTietHopDong.model');
const ChiTietPhiDichVuModel = require('../models/chiTietPhiDichVu.model');
const PhiDichVuModel = require('../models/phiDichVu.model');
const GiaDienNuocModel = require('../models/giaDienNuoc.model');
const ChiSoDienNuocModel = require('../models/chiSoDienNuoc.model');
const { getTodayVN } = require('../../utils/tamTru.util');

const isActiveStatus = (hd) => {
  if (!hd) return false;
  const status = String(hd.TrangThai || '').trim();
  return (
    status === 'ConHieuLuc' ||
    status === 'DangThue' ||
    status === 'HieuLuc' ||
    status === '1'
  );
};

// Kiểm tra hợp đồng có phạm vi thời gian phủ kỳ tháng (YYYY-MM) hay không
// Hỗ trợ cả hợp đồng vừa chuyển HetHan (vd: hết hạn 30/11, lập hóa đơn tháng 11 vào 02/12)
const isContractCoveringMonth = (hd, thangNam, { allowEnded = true } = {}) => {
  if (!hd) return false;
  const status = String(hd.TrangThai || '').trim();
  const validStatus = allowEnded
    ? isActiveStatus(hd) || status === 'HetHan' || status === 'DaHuy'
    : isActiveStatus(hd);

  if (!validStatus) return false;
  if (!thangNam || !/^\d{4}-\d{2}$/.test(String(thangNam))) return true;

  const ky = String(thangNam).trim();
  if (hd.NgayBD && String(hd.NgayBD).slice(0, 7) > ky) return false;
  if (hd.NgayKT && String(hd.NgayKT).slice(0, 7) < ky) return false;
  return true;
};

// Chọn hợp đồng phù hợp nhất của 1 phòng trong kỳ tháng (ưu tiên ConHieuLuc & MaHDT mới nhất nếu gia hạn giữa tháng)
const pickBestContractForMonth = (dsHopDong, maPhong, thangNam) => {
  const candidates = dsHopDong
    .filter(
      (hd) =>
        Number(hd.MaPhong) === Number(maPhong) &&
        isContractCoveringMonth(hd, thangNam, { allowEnded: true })
    )
    .sort((a, b) => {
      const aActive = isActiveStatus(a) ? 0 : 1;
      const bActive = isActiveStatus(b) ? 0 : 1;
      if (aActive !== bActive) return aActive - bActive;
      return Number(b.MaHDT) - Number(a.MaHDT);
    });
  return candidates[0] || null;
};

// Nhận diện bản ghi chỉ số bàn giao đầu kỳ thuần túy (SoDienCu == SoDienMoi, SoNuocCu == SoNuocMoi, NgayGhi == NgayBD hợp đồng)
const isHandoverOnlyReading = (cs, roomContracts = [], billedMaCSSet = new Set()) => {
  if (!cs) return false;
  if (billedMaCSSet.has(Number(cs.MaCS))) return false;
  const zeroDiff =
    Number(cs.SoDienCu) === Number(cs.SoDienMoi) &&
    Number(cs.SoNuocCu) === Number(cs.SoNuocMoi);
  if (!zeroDiff) return false;
  const ngayGhi = String(cs.NgayGhi || '').slice(0, 10);
  return roomContracts.some(
    (hd) => hd.NgayBD && String(hd.NgayBD).slice(0, 10) === ngayGhi
  );
};

// Kiểm tra 1 hóa đơn có thuộc khoảng thời gian cư trú của Khách thuê hay không
const canTenantAccessInvoice = (hoaDon, chiSo, myStays = []) => {
  const maPhong = Number(hoaDon.MaPhong);
  const kyHD =
    (hoaDon.NgayTinh && String(hoaDon.NgayTinh).slice(0, 7)) ||
    (chiSo?.NgayGhi && String(chiSo.NgayGhi).slice(0, 7)) ||
    '';

  return myStays.some((stay) => {
    if (Number(stay.MaPhong) !== maPhong) return false;
    if (!kyHD) return true;
    const startMonth = stay.startDate ? stay.startDate.slice(0, 7) : '';
    const endMonth = stay.endDate ? stay.endDate.slice(0, 7) : '';
    if (startMonth && kyHD < startMonth) return false;
    if (endMonth && kyHD > endMonth) return false;
    return true;
  });
};

// Ghép ngày hợp lệ trong tháng YYYY-MM theo giờ VN (tránh 2026-02-31)
const buildValidDateInMonth = (thangNam, rawNgayTinh) => {
  if (
    rawNgayTinh &&
    /^\d{4}-\d{2}-\d{2}$/.test(String(rawNgayTinh)) &&
    String(rawNgayTinh).slice(0, 7) === String(thangNam)
  ) {
    return String(rawNgayTinh);
  }
  const todayVN = getTodayVN();
  const [y, m] = String(thangNam).split('-').map(Number);
  const lastDayOfMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const desiredDay = Math.min(Number(todayVN.slice(8, 10)) || 1, lastDayOfMonth);
  return `${thangNam}-${String(desiredDay).padStart(2, '0')}`;
};

// Lấy toàn bộ phòng thông qua PhongTroModel (tương thích cả getByMaKhuIds lẫn getAll)
const loadAllRoomsFromModel = async (dsKhuTro = []) => {
  if (typeof PhongTroModel.getAll === 'function') {
    return (await PhongTroModel.getAll()) || [];
  }
  const maKhuIds = dsKhuTro.map((k) => Number(k.MaKhu)).filter((id) => id > 0);
  if (maKhuIds.length > 0 && typeof PhongTroModel.getByMaKhuIds === 'function') {
    return (await PhongTroModel.getByMaKhuIds(maKhuIds)) || [];
  }
  return [];
};

const HoaDonController = {
  // =========================================================================
  // HÀM NỘI BỘ: Gọi các Model độc lập để lấy dữ liệu nền & Phân quyền
  // =========================================================================
  getSystemDataAndPermissions: async (user) => {
    const [
      dsKhuTro,
      dsHopDong,
      dsCTHDT,
      dsCTDichVu,
      dsPhiDichVu,
      dsGiaDienNuoc,
      dsChiSo,
    ] = await Promise.all([
      KhuTroModel.getAll(),
      HopDongModel.getAll(),
      ChiTietHopDongModel.getAll(),
      ChiTietPhiDichVuModel.getAll(),
      PhiDichVuModel.getAll(),
      GiaDienNuocModel.getAll(),
      ChiSoDienNuocModel.getAll(),
    ]);

    const dsPhong = await loadAllRoomsFromModel(dsKhuTro || []);

    const role = user?.quyen || user?.Quyen || user?.VaiTro || '';
    const maND = Number(user?.maND || user?.MaND || 0);

    let allowedKhuList = [];
    let allowedRoomList = [];
    let myStays = [];

    if (role === 'ChuTro') {
      allowedKhuList = dsKhuTro || [];
      allowedRoomList = dsPhong;
    } else if (role === 'QuanLy') {
      allowedKhuList = (dsKhuTro || []).filter(
        (k) => Number(k.MaND || k.MaQuanLy) === maND
      );
      const allowedKhuIds = allowedKhuList.map((k) => Number(k.MaKhu));
      allowedRoomList = dsPhong.filter((p) =>
        allowedKhuIds.includes(Number(p.MaKhu))
      );
    } else if (role === 'KhachThue') {
      const myCTRows = (dsCTHDT || []).filter((ct) => Number(ct.MaND) === maND);
      const roomIdSet = new Set();

      for (const ct of myCTRows) {
        const hd = (dsHopDong || []).find(
          (h) => Number(h.MaHDT) === Number(ct.MaHDT)
        );
        if (!hd) continue;
        roomIdSet.add(Number(hd.MaPhong));
        myStays.push({
          MaHDT: Number(hd.MaHDT),
          MaPhong: Number(hd.MaPhong),
          startDate: ct.NgayVao || hd.NgayBD || '',
          endDate: ct.NgayDi || hd.NgayKT || '',
        });
      }

      allowedRoomList = dsPhong.filter((p) => roomIdSet.has(Number(p.MaPhong)));
      const myKhuIds = [...new Set(allowedRoomList.map((p) => Number(p.MaKhu)))];
      allowedKhuList = (dsKhuTro || []).filter((k) =>
        myKhuIds.includes(Number(k.MaKhu))
      );
    }

    const allowedRoomIds = allowedRoomList.map((r) => Number(r.MaPhong));

    return {
      role,
      maND,
      dsKhuTro: dsKhuTro || [],
      dsPhong,
      dsHopDong: dsHopDong || [],
      dsCTHDT: dsCTHDT || [],
      dsCTDichVu: dsCTDichVu || [],
      dsPhiDichVu: dsPhiDichVu || [],
      dsGiaDienNuoc: dsGiaDienNuoc || [],
      dsChiSo: dsChiSo || [],
      myStays,
      allowedKhuList,
      allowedRoomList,
      allowedRoomIds,
    };
  },

  // =========================================================================
  // HÀM NỘI BỘ: Tính toán tự động các khoản của 1 phòng trong kỳ (YYYY-MM)
  // =========================================================================
  calculateRoomInvoiceData: (
    maPhong,
    thangNam,
    {
      dsPhong,
      dsKhuTro,
      dsHopDong,
      dsCTDichVu,
      dsPhiDichVu,
      dsGiaDienNuoc,
      dsChiSo,
      dsHoaDon,
    }
  ) => {
    const phong = dsPhong.find((p) => Number(p.MaPhong) === Number(maPhong));
    if (!phong) return null;

    const hopDong = pickBestContractForMonth(dsHopDong, maPhong, thangNam);
    if (!hopDong) return null;

    const khu = dsKhuTro.find((k) => Number(k.MaKhu) === Number(phong.MaKhu));

    const tienPhong = Math.round(
      Number(
        hopDong?.GiaThue ??
          hopDong?.Gia ??
          hopDong?.TienPhong ??
          phong?.Gia ??
          phong?.GiaThue ??
          phong?.GiaPhong ??
          0
      )
    );

    const chiTietDichVuPhong = [];
    let tienPhuPhi = 0;

    const ctList = dsCTDichVu.filter(
      (ct) => Number(ct.MaHDT) === Number(hopDong.MaHDT)
    );
    for (const ct of ctList) {
      const dv = dsPhiDichVu.find((d) => Number(d.MaDV) === Number(ct.MaDV));
      if (dv) {
        const tenDVLower = String(dv.TenDV || '').trim().toLowerCase();
        if (tenDVLower === 'tiền điện' || tenDVLower === 'tiền nước') {
          continue;
        }

        const donGia = Math.round(Number(dv.DonGia) || 0);
        const soLuong = Number(ct.SoLuong) || 1;
        const thanhTien = donGia * soLuong;
        tienPhuPhi += thanhTien;
        chiTietDichVuPhong.push({
          MaDV: dv.MaDV,
          TenDV: dv.TenDV,
          DonGia: donGia,
          DonViTinh: dv.DonViTinh,
          SoLuong: soLuong,
          ThanhTien: thanhTien,
        });
      }
    }

    // Tìm chỉ số chốt tháng của phòng trong kỳ `thangNam` (bỏ qua dòng bàn giao đầu kỳ thuần túy)
    const roomContracts = dsHopDong.filter(
      (hd) => Number(hd.MaPhong) === Number(maPhong)
    );
    const billedMaCSSet = new Set(dsHoaDon.map((h) => Number(h.MaCS)));

    const chiSoTrongThang = dsChiSo.filter(
      (cs) =>
        Number(cs.MaPhong) === Number(maPhong) &&
        String(cs.NgayGhi).slice(0, 7) === String(thangNam)
    );
    const chiSoThang =
      chiSoTrongThang.find(
        (cs) => !isHandoverOnlyReading(cs, roomContracts, billedMaCSSet)
      ) || null;

    // Kiểm tra phòng đã có hóa đơn trong kỳ `thangNam` chưa (so khớp cả NgayTinh, MaCS và NgayGhi của MaCS)
    const hoaDonDaTao = dsHoaDon.find((hd) => {
      if (Number(hd.MaPhong) !== Number(maPhong)) return false;

      const matchNgayTinh =
        hd.NgayTinh && String(hd.NgayTinh).slice(0, 7) === String(thangNam);
      const matchMaCS =
        chiSoThang && Number(hd.MaCS) === Number(chiSoThang.MaCS);

      const csCuaHD = dsChiSo.find((c) => Number(c.MaCS) === Number(hd.MaCS));
      const matchNgayGhiCS =
        csCuaHD &&
        csCuaHD.NgayGhi &&
        String(csCuaHD.NgayGhi).slice(0, 7) === String(thangNam);

      return Boolean(matchNgayTinh || matchMaCS || matchNgayGhiCS);
    });

    // Chọn mốc giá điện nước có hiệu lực trong kỳ `thangNam`
    const mocGia =
      dsGiaDienNuoc.find(
        (g) => g.NgayApDung && String(g.NgayApDung).slice(0, 7) <= String(thangNam)
      ) ||
      dsGiaDienNuoc[dsGiaDienNuoc.length - 1] || {
        MaGia: 1,
        GiaDien: 3800,
        GiaNuoc: 18000,
      };
    const giaDien = Math.round(Number(mocGia.GiaDien) || 0);
    const giaNuoc = Math.round(Number(mocGia.GiaNuoc) || 0);

    let soDienCu = 0;
    let soDienMoi = 0;
    let dienTieuThu = 0;
    let tienDien = 0;

    let soNuocCu = 0;
    let soNuocMoi = 0;
    let nuocTieuThu = 0;
    let tienNuoc = 0;

    if (chiSoThang) {
      soDienCu = Number(chiSoThang.SoDienCu) || 0;
      soDienMoi = Number(chiSoThang.SoDienMoi) || 0;
      dienTieuThu = Math.max(0, soDienMoi - soDienCu);
      tienDien = dienTieuThu * giaDien;

      soNuocCu = Number(chiSoThang.SoNuocCu) || 0;
      soNuocMoi = Number(chiSoThang.SoNuocMoi) || 0;
      nuocTieuThu = Math.max(0, soNuocMoi - soNuocCu);
      tienNuoc = nuocTieuThu * giaNuoc;
    }

    let trangThaiTao = 'DU_DIEU_KIEN';
    let lyDoKhongTheTao = '';

    if (hoaDonDaTao) {
      trangThaiTao = 'DA_TAO';
      lyDoKhongTheTao = `Đã lập hóa đơn #${hoaDonDaTao.MaHD} trong kỳ ${thangNam}`;
    } else if (!chiSoThang) {
      trangThaiTao = 'CHUA_CO_CHI_SO';
      lyDoKhongTheTao = `Chưa ghi chỉ số chốt điện nước kỳ ${thangNam}`;
    } else if (soDienMoi < soDienCu || soNuocMoi < soNuocCu) {
      trangThaiTao = 'CHI_SO_LOI';
      lyDoKhongTheTao = 'Chỉ số điện/nước mới nhỏ hơn chỉ số cũ';
    }

    const tongTienTamTinh = tienPhong + tienDien + tienNuoc + tienPhuPhi;

    return {
      MaPhong: Number(phong.MaPhong),
      TenPhong: phong.TenPhong || `Phòng #${phong.MaPhong}`,
      MaKhu: Number(phong.MaKhu),
      TenKhu: khu ? khu.TenKhu : '',
      TrangThaiPhong: phong.TrangThai || '',
      MaHDT: Number(hopDong.MaHDT),
      TrangThaiHopDong: hopDong.TrangThai || '',
      NgayBDHopDong: hopDong.NgayBD || null,
      NgayKTHopDong: hopDong.NgayKT || null,
      MaCS: chiSoThang ? Number(chiSoThang.MaCS) : null,
      NgayGhiChiSo: chiSoThang ? chiSoThang.NgayGhi : null,
      SoDienCu: soDienCu,
      SoDienMoi: soDienMoi,
      DienTieuThu: dienTieuThu,
      SoNuocCu: soNuocCu,
      SoNuocMoi: soNuocMoi,
      NuocTieuThu: nuocTieuThu,
      MaGia: Number(mocGia.MaGia),
      GiaDien: giaDien,
      GiaNuoc: giaNuoc,
      TienPhong: tienPhong,
      TienDien: tienDien,
      TienNuoc: tienNuoc,
      TienPhuPhi: tienPhuPhi,
      DanhSachDichVu: chiTietDichVuPhong,
      TongTienTamTinh: tongTienTamTinh,
      TrangThaiTao: trangThaiTao,
      LyDoKhongTheTao: lyDoKhongTheTao,
      MaHDDaTao: hoaDonDaTao ? Number(hoaDonDaTao.MaHD) : null,
    };
  },

  // =========================================================================
  // 1. [GET] /api/hoa-don
  // =========================================================================
  getDanhSachHoaDon: async (req, res) => {
    try {
      const {
        maKhu = '',
        maPhong = '',
        thangNam = '',
        trangThaiTT = '',
        search = '',
      } = req.query;

      const sys = await HoaDonController.getSystemDataAndPermissions(req.user);
      const [dsHoaDonRaw, dsPhatSinh] = await Promise.all([
        sys.role === 'ChuTro'
          ? HoaDonModel.getAll()
          : HoaDonModel.getByRoomIds(sys.allowedRoomIds),
        PhatSinhModel.getAll(),
      ]);

      let data = dsHoaDonRaw
        .filter((hd) => {
          if (!sys.allowedRoomIds.includes(Number(hd.MaPhong))) return false;
          if (sys.role === 'KhachThue') {
            const chiSo = sys.dsChiSo.find(
              (cs) => Number(cs.MaCS) === Number(hd.MaCS)
            );
            return canTenantAccessInvoice(hd, chiSo, sys.myStays);
          }
          return true;
        })
        .map((hd) => {
          const phong = sys.dsPhong.find(
            (p) => Number(p.MaPhong) === Number(hd.MaPhong)
          );
          const khu = sys.dsKhuTro.find(
            (k) => Number(k.MaKhu) === Number(phong?.MaKhu)
          );
          const chiSo = sys.dsChiSo.find(
            (cs) => Number(cs.MaCS) === Number(hd.MaCS)
          );
          const phatSinhList = dsPhatSinh.filter(
            (ps) => Number(ps.MaHD) === Number(hd.MaHD)
          );

          const tongTien = Math.round(Number(hd.TongTien) || 0);
          const tienDaTra = Math.round(Number(hd.TienDaTra) || 0);
          const conNo = Math.max(0, tongTien - tienDaTra);

          let trangThaiThanhToan = 'ChuaThanhToan';
          if (tienDaTra >= tongTien && tongTien > 0) {
            trangThaiThanhToan = 'DaThanhToan';
          } else if (tienDaTra > 0 && tienDaTra < tongTien) {
            trangThaiThanhToan = 'MotPhan';
          }

          return {
            ...hd,
            TenPhong: phong ? phong.TenPhong : `Phòng #${hd.MaPhong}`,
            MaKhu: phong ? Number(phong.MaKhu) : 0,
            TenKhu: khu ? khu.TenKhu : '',
            SoDienCu: chiSo ? Number(chiSo.SoDienCu) : 0,
            SoDienMoi: chiSo ? Number(chiSo.SoDienMoi) : 0,
            SoNuocCu: chiSo ? Number(chiSo.SoNuocCu) : 0,
            SoNuocMoi: chiSo ? Number(chiSo.SoNuocMoi) : 0,
            NgayGhi: chiSo ? chiSo.NgayGhi : null,
            ConNo: conNo,
            TrangThaiThanhToan: trangThaiThanhToan,
            SoKhoanPhatSinh: phatSinhList.length,
          };
        });

      if (maKhu && Number(maKhu) > 0) {
        data = data.filter((item) => Number(item.MaKhu) === Number(maKhu));
      }
      if (maPhong && Number(maPhong) > 0) {
        data = data.filter((item) => Number(item.MaPhong) === Number(maPhong));
      }
      if (thangNam && String(thangNam).trim()) {
        const ky = String(thangNam).trim();
        data = data.filter(
          (item) =>
            String(item.NgayTinh).slice(0, 7) === ky ||
            (item.NgayGhi && String(item.NgayGhi).slice(0, 7) === ky)
        );
      }
      if (trangThaiTT && String(trangThaiTT).trim()) {
        data = data.filter((item) => item.TrangThaiThanhToan === trangThaiTT);
      }
      if (search && String(search).trim()) {
        const keyword = String(search).trim().toLowerCase();
        data = data.filter(
          (item) =>
            String(item.MaHD).includes(keyword) ||
            item.TenPhong.toLowerCase().includes(keyword) ||
            item.TenKhu.toLowerCase().includes(keyword)
        );
      }

      return res.status(200).json({
        success: true,
        data: {
          hoaDonList: data,
          khuTroList: sys.allowedKhuList.map((k) => ({
            MaKhu: Number(k.MaKhu),
            TenKhu: k.TenKhu,
          })),
          phongList: sys.allowedRoomList.map((p) => ({
            MaPhong: Number(p.MaPhong),
            TenPhong: p.TenPhong,
            MaKhu: Number(p.MaKhu),
          })),
        },
      });
    } catch (error) {
      console.error('Lỗi getDanhSachHoaDon:', error);
      return res.status(500).json({
        success: false,
        message: 'Không thể tải danh sách hóa đơn.',
      });
    }
  },

  // =========================================================================
  // 2. [GET] /api/hoa-don/du-lieu-tao?thangNam=YYYY-MM&maKhu=...
  // =========================================================================
  getDuLieuTaoHoaDonThang: async (req, res) => {
    try {
      const thangNam =
        req.query.thangNam && /^\d{4}-\d{2}$/.test(String(req.query.thangNam))
          ? String(req.query.thangNam)
          : getTodayVN().slice(0, 7);
      const maKhu = Number(req.query.maKhu) || 0;

      const sys = await HoaDonController.getSystemDataAndPermissions(req.user);
      if (sys.role !== 'ChuTro' && sys.role !== 'QuanLy') {
        return res.status(403).json({
          success: false,
          message: 'Bạn không có quyền thực hiện chức năng này.',
        });
      }

      if (sys.dsGiaDienNuoc.length === 0) {
        return res.status(400).json({
          success: false,
          message:
            'Hệ thống chưa có bảng giá điện nước. Vui lòng cập nhật đơn giá điện nước trước khi tạo hóa đơn.',
        });
      }

      const dsHoaDon = await HoaDonModel.getAll();

      const validContractRoomIds = new Set(
        sys.dsHopDong
          .filter((hd) =>
            isContractCoveringMonth(hd, thangNam, { allowEnded: true })
          )
          .map((hd) => Number(hd.MaPhong))
      );

      let roomsToCalculate = sys.allowedRoomList.filter((r) =>
        validContractRoomIds.has(Number(r.MaPhong))
      );

      if (maKhu > 0) {
        roomsToCalculate = roomsToCalculate.filter(
          (r) => Number(r.MaKhu) === maKhu
        );
      }

      const danhSachPhongTinhToan = roomsToCalculate
        .map((r) =>
          HoaDonController.calculateRoomInvoiceData(r.MaPhong, thangNam, {
            ...sys,
            dsHoaDon,
          })
        )
        .filter(Boolean);

      const giaApDung =
        sys.dsGiaDienNuoc.find(
          (g) => g.NgayApDung && String(g.NgayApDung).slice(0, 7) <= thangNam
        ) || sys.dsGiaDienNuoc[sys.dsGiaDienNuoc.length - 1];

      return res.status(200).json({
        success: true,
        data: {
          thangNam,
          giaApDung,
          khuTroList: sys.allowedKhuList.map((k) => ({
            MaKhu: Number(k.MaKhu),
            TenKhu: k.TenKhu,
          })),
          danhSachPhong: danhSachPhongTinhToan,
        },
      });
    } catch (error) {
      console.error('Lỗi getDuLieuTaoHoaDonThang:', error);
      return res.status(500).json({
        success: false,
        message: 'Không thể tải dữ liệu tính hóa đơn tự động.',
      });
    }
  },

  // =========================================================================
  // 3. [POST] /api/hoa-don/tao-hoa-don
  // =========================================================================
  taoHoaDonThang: async (req, res) => {
    try {
      const { thangNam, ngayTinh, danhSachPhongTao } = req.body;

      if (!thangNam || !/^\d{4}-\d{2}$/.test(String(thangNam))) {
        return res.status(400).json({
          success: false,
          message: 'Kỳ tháng tạo hóa đơn không hợp lệ (định dạng YYYY-MM).',
        });
      }

      if (!Array.isArray(danhSachPhongTao) || danhSachPhongTao.length === 0) {
        return res.status(400).json({
          success: false,
          message: 'Vui lòng chọn ít nhất 1 phòng đủ điều kiện để tạo hóa đơn.',
        });
      }

      const sys = await HoaDonController.getSystemDataAndPermissions(req.user);
      if (sys.role !== 'ChuTro' && sys.role !== 'QuanLy') {
        return res.status(403).json({
          success: false,
          message: 'Bạn không có quyền tạo hóa đơn.',
        });
      }

      if (sys.dsGiaDienNuoc.length === 0) {
        return res.status(400).json({
          success: false,
          message: 'Chưa cấu hình đơn giá điện nước.',
        });
      }

      const dsHoaDon = await HoaDonModel.getAll();
      const ngayTinhHopLe = buildValidDateInMonth(thangNam, ngayTinh);

      const validatedPayloads = [];
      const processedRooms = new Set();

      for (const item of danhSachPhongTao) {
        const maPhong = Number(item.MaPhong);
        if (processedRooms.has(maPhong)) continue;
        processedRooms.add(maPhong);

        if (!sys.allowedRoomIds.includes(maPhong)) {
          return res.status(403).json({
            success: false,
            message:
              'Bạn không có quyền tạo hóa đơn cho phòng ngoài cơ sở quản lý.',
          });
        }

        const existingInMonth = await HoaDonModel.getByPhongAndMonth(
          maPhong,
          thangNam
        );

        const calc = HoaDonController.calculateRoomInvoiceData(
          maPhong,
          thangNam,
          {
            ...sys,
            dsHoaDon,
          }
        );

        if (!calc || !calc.MaHDT) {
          return res.status(400).json({
            success: false,
            message: `Phòng #${maPhong} không có hợp đồng thuê trong kỳ ${thangNam}, không thể tạo hóa đơn!`,
          });
        }

        if (existingInMonth || calc.TrangThaiTao === 'DA_TAO') {
          return res.status(400).json({
            success: false,
            message: `${calc.TenPhong} đã tồn tại hóa đơn trong kỳ ${thangNam}. Không được phép tạo trùng hóa đơn trong cùng 1 tháng!`,
          });
        }

        if (calc.TrangThaiTao === 'CHUA_CO_CHI_SO' || !calc.MaCS) {
          return res.status(400).json({
            success: false,
            message: `${calc.TenPhong} chưa có chỉ số chốt điện nước trong tháng ${thangNam}. Vui lòng ghi điện nước tháng ${thangNam} trước khi tạo hóa đơn!`,
          });
        }

        const existingByMaCS = await HoaDonModel.getByMaCS(calc.MaCS);
        if (existingByMaCS) {
          return res.status(400).json({
            success: false,
            message: `Chỉ số điện nước kỳ ${thangNam} của ${calc.TenPhong} đã được lập hóa đơn (#${existingByMaCS.MaHD})!`,
          });
        }

        if (calc.TrangThaiTao === 'CHI_SO_LOI') {
          return res.status(400).json({
            success: false,
            message: `${calc.TenPhong} có chỉ số điện/nước mới nhỏ hơn chỉ số cũ. Vui lòng kiểm tra lại!`,
          });
        }

        const phatSinhList = Array.isArray(item.PhatSinhList)
          ? item.PhatSinhList.filter(
              (ps) => ps && ps.TenPS && String(ps.TenPS).trim() !== ''
            )
          : [];

        const tienPhatSinh = phatSinhList.reduce(
          (sum, ps) => sum + (Math.round(Number(ps.Gia)) || 0),
          0
        );

        const tongTien =
          calc.TienPhong +
          calc.TienDien +
          calc.TienNuoc +
          calc.TienPhuPhi +
          tienPhatSinh;

        validatedPayloads.push({
          calc,
          phatSinhList,
          tienPhatSinh,
          tongTien,
        });
      }

      const createdIds = [];
      for (const payload of validatedPayloads) {
        const { calc, phatSinhList, tienPhatSinh, tongTien } = payload;

        const maHDMoi = await HoaDonModel.create({
          MaCS: calc.MaCS,
          MaPhong: calc.MaPhong,
          MaGia: calc.MaGia,
          TienPhong: calc.TienPhong,
          TienDien: calc.TienDien,
          TienNuoc: calc.TienNuoc,
          TienPhuPhi: calc.TienPhuPhi,
          TienPhatSinh: tienPhatSinh,
          TongTien: tongTien,
          TienDaTra: 0,
          NgayTinh: ngayTinhHopLe,
        });

        for (const ps of phatSinhList) {
          await PhatSinhModel.create({
            MaHD: maHDMoi,
            TenPS: ps.TenPS,
            Gia: Math.round(Number(ps.Gia)) || 0,
            GhiChu: ps.GhiChu || '',
          });
        }

        createdIds.push(maHDMoi);
      }

      return res.status(201).json({
        success: true,
        message: `Đã tạo thành công ${createdIds.length} hóa đơn kỳ ${thangNam}!`,
        data: { createdIds },
      });
    } catch (error) {
      console.error('Lỗi taoHoaDonThang:', error);
      return res.status(500).json({
        success: false,
        message: 'Không thể tạo hóa đơn vào lúc này.',
      });
    }
  },

  // =========================================================================
  // 4. [GET] /api/hoa-don/:maHD
  // =========================================================================
  getChiTietHoaDon: async (req, res) => {
    try {
      const maHD = Number(req.params.maHD);
      if (!maHD) {
        return res.status(400).json({
          success: false,
          message: 'Mã hóa đơn không hợp lệ.',
        });
      }

      const hoaDon = await HoaDonModel.getById(maHD);
      if (!hoaDon) {
        return res.status(404).json({
          success: false,
          message: 'Không tìm thấy hóa đơn này.',
        });
      }

      const sys = await HoaDonController.getSystemDataAndPermissions(req.user);

      const chiSo = sys.dsChiSo.find(
        (cs) => Number(cs.MaCS) === Number(hoaDon.MaCS)
      );

      if (
        !sys.allowedRoomIds.includes(Number(hoaDon.MaPhong)) ||
        (sys.role === 'KhachThue' &&
          !canTenantAccessInvoice(hoaDon, chiSo, sys.myStays))
      ) {
        return res.status(403).json({
          success: false,
          message: 'Bạn không có quyền truy cập hóa đơn của phòng này.',
        });
      }

      const phong = sys.dsPhong.find(
        (p) => Number(p.MaPhong) === Number(hoaDon.MaPhong)
      );
      const khu = sys.dsKhuTro.find(
        (k) => Number(k.MaKhu) === Number(phong?.MaKhu)
      );
      const mocGia =
        sys.dsGiaDienNuoc.find(
          (g) => Number(g.MaGia) === Number(hoaDon.MaGia)
        ) || sys.dsGiaDienNuoc[0];

      const kyHoaDon = hoaDon.NgayTinh
        ? String(hoaDon.NgayTinh).slice(0, 7)
        : '';

      const hopDong =
        pickBestContractForMonth(sys.dsHopDong, hoaDon.MaPhong, kyHoaDon) ||
        sys.dsHopDong.find(
          (hd) => Number(hd.MaPhong) === Number(hoaDon.MaPhong)
        );

      const danhSachDichVu = [];
      if (hopDong) {
        const ctList = sys.dsCTDichVu.filter(
          (ct) => Number(ct.MaHDT) === Number(hopDong.MaHDT)
        );
        for (const ct of ctList) {
          const dv = sys.dsPhiDichVu.find(
            (d) => Number(d.MaDV) === Number(ct.MaDV)
          );
          if (dv) {
            const tenDVLower = String(dv.TenDV || '').trim().toLowerCase();
            if (tenDVLower === 'tiền điện' || tenDVLower === 'tiền nước') {
              continue;
            }

            const donGia = Math.round(Number(dv.DonGia) || 0);
            const soLuong = Number(ct.SoLuong) || 1;
            danhSachDichVu.push({
              MaDV: dv.MaDV,
              TenDV: dv.TenDV,
              DonGia: donGia,
              DonViTinh: dv.DonViTinh,
              SoLuong: soLuong,
              ThanhTien: donGia * soLuong,
            });
          }
        }
      }

      const danhSachPhatSinh = await PhatSinhModel.getByMaHD(maHD);

      const soDienCu = chiSo ? Number(chiSo.SoDienCu) : 0;
      const soDienMoi = chiSo ? Number(chiSo.SoDienMoi) : 0;
      const soNuocCu = chiSo ? Number(chiSo.SoNuocCu) : 0;
      const soNuocMoi = chiSo ? Number(chiSo.SoNuocMoi) : 0;

      const tongTien = Math.round(Number(hoaDon.TongTien) || 0);
      const tienDaTra = Math.round(Number(hoaDon.TienDaTra) || 0);
      const conNo = Math.max(0, tongTien - tienDaTra);

      return res.status(200).json({
        success: true,
        data: {
          ...hoaDon,
          TenPhong: phong ? phong.TenPhong : `Phòng #${hoaDon.MaPhong}`,
          MaKhu: phong ? Number(phong.MaKhu) : 0,
          TenKhu: khu ? khu.TenKhu : '',
          DiaChiKhu: khu ? khu.DiaChi : '',
          SoDienCu: soDienCu,
          SoDienMoi: soDienMoi,
          DienTieuThu: Math.max(0, soDienMoi - soDienCu),
          SoNuocCu: soNuocCu,
          SoNuocMoi: soNuocMoi,
          NuocTieuThu: Math.max(0, soNuocMoi - soNuocCu),
          NgayGhiChiSo: chiSo ? chiSo.NgayGhi : null,
          GiaDien: mocGia ? Math.round(Number(mocGia.GiaDien)) : 0,
          GiaNuoc: mocGia ? Math.round(Number(mocGia.GiaNuoc)) : 0,
          DanhSachDichVu: danhSachDichVu,
          DanhSachPhatSinh: danhSachPhatSinh,
          ConNo: conNo,
        },
      });
    } catch (error) {
      console.error('Lỗi getChiTietHoaDon:', error);
      return res.status(500).json({
        success: false,
        message: 'Không thể tải thông tin chi tiết hóa đơn.',
      });
    }
  },

  // =========================================================================
  // 5. [PUT] /api/hoa-don/:maHD
  // =========================================================================
  suaHoaDon: async (req, res) => {
    try {
      const maHD = Number(req.params.maHD);
      const { SoDienMoi, SoNuocMoi, NgayTinh, PhatSinhList } = req.body;

      if (!maHD) {
        return res.status(400).json({
          success: false,
          message: 'Mã hóa đơn không hợp lệ.',
        });
      }

      const hoaDon = await HoaDonModel.getById(maHD);
      if (!hoaDon) {
        return res.status(404).json({
          success: false,
          message: 'Không tìm thấy hóa đơn cần sửa.',
        });
      }

      const sys = await HoaDonController.getSystemDataAndPermissions(req.user);
      if (sys.role !== 'ChuTro' && sys.role !== 'QuanLy') {
        return res.status(403).json({
          success: false,
          message: 'Bạn không có quyền chỉnh sửa hóa đơn.',
        });
      }

      if (!sys.allowedRoomIds.includes(Number(hoaDon.MaPhong))) {
        return res.status(403).json({
          success: false,
          message: 'Bạn không có quyền sửa hóa đơn của cơ sở khác.',
        });
      }

      const chiSo = sys.dsChiSo.find(
        (cs) => Number(cs.MaCS) === Number(hoaDon.MaCS)
      );
      if (!chiSo) {
        return res.status(400).json({
          success: false,
          message:
            'Không tìm thấy bản ghi chỉ số điện nước gốc của hóa đơn này.',
        });
      }

      const soDienCu = Number(chiSo.SoDienCu) || 0;
      const soNuocCu = Number(chiSo.SoNuocCu) || 0;
      const dienMoi =
        SoDienMoi !== undefined ? Number(SoDienMoi) : Number(chiSo.SoDienMoi);
      const nuocMoi =
        SoNuocMoi !== undefined ? Number(SoNuocMoi) : Number(chiSo.SoNuocMoi);

      if (dienMoi < soDienCu) {
        return res.status(400).json({
          success: false,
          message: `Số điện mới (${dienMoi}) không được nhỏ hơn số điện cũ (${soDienCu})!`,
        });
      }

      if (nuocMoi < soNuocCu) {
        return res.status(400).json({
          success: false,
          message: `Số nước mới (${nuocMoi}) không được nhỏ hơn số nước cũ (${soNuocCu})!`,
        });
      }

      // Cập nhật chỉ số qua ChiSoDienNuocModel (không chạy SQL trực tiếp trong Controller)
      await ChiSoDienNuocModel.updateReadings(hoaDon.MaCS, {
        SoDienMoi: dienMoi,
        SoNuocMoi: nuocMoi,
      });

      const mocGia =
        sys.dsGiaDienNuoc.find(
          (g) => Number(g.MaGia) === Number(hoaDon.MaGia)
        ) || sys.dsGiaDienNuoc[0];

      const giaDien = mocGia ? Math.round(Number(mocGia.GiaDien)) : 0;
      const giaNuoc = mocGia ? Math.round(Number(mocGia.GiaNuoc)) : 0;

      const tienDienMoi = (dienMoi - soDienCu) * giaDien;
      const tienNuocMoi = (nuocMoi - soNuocCu) * giaNuoc;

      const validPhatSinh = Array.isArray(PhatSinhList)
        ? PhatSinhList.filter(
            (ps) => ps && ps.TenPS && String(ps.TenPS).trim() !== ''
          )
        : [];

      await PhatSinhModel.deleteByMaHD(maHD);

      let tienPhatSinhMoi = 0;
      for (const ps of validPhatSinh) {
        const giaPS = Math.round(Number(ps.Gia)) || 0;
        tienPhatSinhMoi += giaPS;
        await PhatSinhModel.create({
          MaHD: maHD,
          TenPS: String(ps.TenPS).trim(),
          Gia: giaPS,
          GhiChu: ps.GhiChu ? String(ps.GhiChu).trim() : '',
        });
      }

      const tienPhong = Math.round(Number(hoaDon.TienPhong) || 0);
      const tienPhuPhi = Math.round(Number(hoaDon.TienPhuPhi) || 0);
      const tongTienMoi =
        tienPhong + tienDienMoi + tienNuocMoi + tienPhuPhi + tienPhatSinhMoi;

      await HoaDonModel.update(maHD, {
        TienPhong: tienPhong,
        TienDien: tienDienMoi,
        TienNuoc: tienNuocMoi,
        TienPhuPhi: tienPhuPhi,
        TienPhatSinh: tienPhatSinhMoi,
        TongTien: tongTienMoi,
        NgayTinh: NgayTinh || hoaDon.NgayTinh,
      });

      return res.status(200).json({
        success: true,
        message:
          'Cập nhật hóa đơn, chỉ số điện nước và phí phát sinh thành công!',
      });
    } catch (error) {
      console.error('Lỗi suaHoaDon:', error);
      return res.status(500).json({
        success: false,
        message: 'Không thể cập nhật hóa đơn.',
      });
    }
  },

  // =========================================================================
  // 6. [DELETE] /api/hoa-don/:maHD
  // =========================================================================
  xoaHoaDon: async (req, res) => {
    try {
      const maHD = Number(req.params.maHD);
      if (!maHD) {
        return res.status(400).json({
          success: false,
          message: 'Mã hóa đơn không hợp lệ.',
        });
      }

      const hoaDon = await HoaDonModel.getById(maHD);
      if (!hoaDon) {
        return res.status(404).json({
          success: false,
          message: 'Không tìm thấy hóa đơn cần xóa.',
        });
      }

      const sys = await HoaDonController.getSystemDataAndPermissions(req.user);
      if (sys.role !== 'ChuTro' && sys.role !== 'QuanLy') {
        return res.status(403).json({
          success: false,
          message: 'Bạn không có quyền xóa hóa đơn.',
        });
      }

      if (!sys.allowedRoomIds.includes(Number(hoaDon.MaPhong))) {
        return res.status(403).json({
          success: false,
          message: 'Bạn không có quyền xóa hóa đơn thuộc cơ sở khác.',
        });
      }

      if (Number(hoaDon.TienDaTra) > 0) {
        return res.status(400).json({
          success: false,
          message:
            'Không thể xóa! Hóa đơn này đã phát sinh giao dịch thanh toán.',
        });
      }

      await PhatSinhModel.deleteByMaHD(maHD);
      await HoaDonModel.delete(maHD);

      return res.status(200).json({
        success: true,
        message: 'Đã xóa hóa đơn thành công!',
      });
    } catch (error) {
      console.error('Lỗi xoaHoaDon:', error);
      return res.status(500).json({
        success: false,
        message: 'Không thể xóa hóa đơn này.',
      });
    }
  },
};

module.exports = HoaDonController;
````

## File: src/app/controllers/hopDong.controller.js
````javascript
// server/src/app/controllers/hopDong.controller.js
const HopDongModel = require('../models/hopDong.model');
const ChiTietHopDongModel = require('../models/chiTietHopDong.model');
const ThongBaoModel = require('../models/thongBao.model');
const TamTruModel = require('../models/tamTru.model');
const { emitThongBaoMoi } = require('../../services/socket.service');
const {
  safeDecrypt,
  getTodayVN,
  isValidDateStr,
  isMemberMovedOut,
  checkCanHuyTamTru,
} = require('../../utils/tamTru.util');

const TRANG_THAI_HOP_LE = ['ConHieuLuc', 'HetHan', 'DaHuy'];

// [BẢO MẬT]: Chỉ lấy MaND từ JWT đã xác thực (req.user), tuyệt đối không đọc từ query/body
function extractVerifiedMaND(req) {
  const rawId = req.user?.maND ?? req.user?.MaND ?? req.user?.id ?? null;
  const parsed = Number(rawId);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

function sanitizeText(str = '', maxLength = 1000) {
  return String(str).replace(/[<>]/g, '').trim().slice(0, maxLength);
}

// Giải mã thông tin cá nhân của 1 thành viên
function decryptMember(tv) {
  if (!tv) return tv;
  return {
    ...tv,
    CCCD: safeDecrypt(tv.CCCD),
    NoiCap: safeDecrypt(tv.NoiCap),
    SDT: safeDecrypt(tv.SDT),
    Email: safeDecrypt(tv.Email),
    DiaChi: safeDecrypt(tv.DiaChi),
  };
}

// Giải mã chi tiết hợp đồng (Chủ trọ, Thành viên, Thành viên cùng phòng)
function decryptChiTietHopDong(chiTiet) {
  if (!chiTiet) return chiTiet;
  return {
    ...chiTiet,
    CCCDChuTro: safeDecrypt(chiTiet.CCCDChuTro),
    NoiCapChuTro: safeDecrypt(chiTiet.NoiCapChuTro),
    SDTChuTro: safeDecrypt(chiTiet.SDTChuTro),
    EmailChuTro: safeDecrypt(chiTiet.EmailChuTro),
    DiaChiChuTro: safeDecrypt(chiTiet.DiaChiChuTro),
    DanhSachThanhVien: Array.isArray(chiTiet.DanhSachThanhVien)
      ? chiTiet.DanhSachThanhVien.map(decryptMember)
      : [],
    ThanhVienCungPhong: Array.isArray(chiTiet.ThanhVienCungPhong)
      ? chiTiet.ThanhVienCungPhong.map(decryptMember)
      : [],
  };
}

// Kiểm tra hợp lệ danh sách thành viên (NgayVao, NgayDi, số lượng Người đại diện)
function validateDanhSachThanhVien(danhSachTV, { ngayBD, ngayKT, trangThai, kieuHopDong = 'DaiDienChung' }) {
  if (!Array.isArray(danhSachTV) || danhSachTV.length === 0) {
    return 'Hợp đồng phải có ít nhất 1 khách thuê.';
  }

  for (const tv of danhSachTV) {
    if (tv.NgayVao && !isValidDateStr(tv.NgayVao)) {
      return `Ngày vào của thành viên #${tv.MaND} không hợp lệ.`;
    }
    if (tv.NgayDi && !isValidDateStr(tv.NgayDi)) {
      return `Ngày chuyển đi của thành viên #${tv.MaND} không hợp lệ.`;
    }
    const ngayVaoThucTe = tv.NgayVao || ngayBD;
    if (tv.NgayDi && tv.NgayDi < ngayVaoThucTe) {
      return `Ngày chuyển đi của thành viên #${tv.MaND} không được nhỏ hơn Ngày vào (${ngayVaoThucTe}).`;
    }
    if (ngayVaoThucTe < ngayBD || ngayVaoThucTe > ngayKT) {
      return `Ngày vào của thành viên #${tv.MaND} phải nằm trong thời hạn hợp đồng (${ngayBD} đến ${ngayKT}).`;
    }
  }

  const todayVN = getTodayVN();
  if (trangThai === 'ConHieuLuc') {
    const dsDangO = danhSachTV.filter((tv) => !isMemberMovedOut(tv.NgayDi, todayVN));
    if (dsDangO.length === 0) {
      return 'Hợp đồng đang Còn hiệu lực phải có ít nhất 1 thành viên đang lưu trú (chưa chuyển đi tính đến hôm nay).';
    }
    if (kieuHopDong !== 'TachHopDongRieng') {
      const dsDaiDienDangO = dsDangO.filter((tv) => tv.VaiTro === 'DaiDien');
      if (dsDaiDienDangO.length > 1) {
        return 'Mỗi hợp đồng chung chỉ được có duy nhất 1 Người đại diện đang lưu trú.';
      }
    }
  }

  return null;
}

const HopDongController = {
  // GET /api/hop-dong/danh-sach & /api/hop-dong/tim-kiem
  layDanhSachHopDong: async (req, res) => {
    try {
      const currentMaND = extractVerifiedMaND(req);
      if (!currentMaND) {
        return res.status(401).json({
          thanhCong: false,
          thongBao: 'Không xác định được tài khoản đang đăng nhập.',
        });
      }

      const nguoiDung = await HopDongModel.getNguoiDungById(currentMaND);
      if (!nguoiDung || !['ChuTro', 'QuanLy'].includes(nguoiDung.Quyen)) {
        return res.status(403).json({
          thanhCong: false,
          thongBao: 'Bạn không có quyền truy cập trang quản lý hợp đồng.',
        });
      }

      await HopDongModel.dongBoHopDongQuaHan();

      const { tuKhoa = '', trangThai = '', maKhu = '', maPhong = '' } = req.query;
      const rows = await HopDongModel.getDanhSachHopDong({
        trangThai,
        maKhu,
        maPhong,
        maND: nguoiDung.MaND,
        quyen: nguoiDung.Quyen,
      });

      let danhSach = rows.map((row) => ({
        ...row,
        SDTDaiDien: safeDecrypt(row.SDTDaiDien),
        CCCDDaiDien: safeDecrypt(row.CCCDDaiDien),
      }));

      if (tuKhoa && String(tuKhoa).trim() !== '') {
        const kw = String(tuKhoa).trim().toLowerCase();
        const maHDTIds = danhSach.map((r) => Number(r.MaHDT));
        const allMembers = await ChiTietHopDongModel.getSearchMembersByMaHDTList(maHDTIds);

        const membersByHDT = new Map();
        for (const m of allMembers) {
          const id = Number(m.MaHDT);
          if (!membersByHDT.has(id)) membersByHDT.set(id, []);
          membersByHDT.get(id).push({
            hoTen: (m.HoTen || '').toLowerCase(),
            tenTK: (m.TenTK || '').toLowerCase(),
            sdt: safeDecrypt(m.SDT).toLowerCase(),
            cccd: safeDecrypt(m.CCCD).toLowerCase(),
          });
        }

        danhSach = danhSach.filter((item) => {
          if (
            String(item.MaHDT).includes(kw) ||
            (item.TenPhong || '').toLowerCase().includes(kw) ||
            (item.TenKhu || '').toLowerCase().includes(kw) ||
            (item.TenDaiDien || '').toLowerCase().includes(kw) ||
            (item.SDTDaiDien || '').toLowerCase().includes(kw) ||
            (item.CCCDDaiDien || '').toLowerCase().includes(kw)
          ) {
            return true;
          }
          const tvList = membersByHDT.get(Number(item.MaHDT)) || [];
          return tvList.some(
            (m) =>
              m.hoTen.includes(kw) ||
              m.tenTK.includes(kw) ||
              m.sdt.includes(kw) ||
              m.cccd.includes(kw)
          );
        });
      }

      return res.status(200).json({
        thanhCong: true,
        thongBao: 'Lấy danh sách hợp đồng thành công',
        duLieu: danhSach,
        userRole: nguoiDung.Quyen,
      });
    } catch (error) {
      console.error('Lỗi layDanhSachHopDong:', error);
      return res.status(500).json({
        thanhCong: false,
        thongBao: 'Lỗi máy chủ khi lấy danh sách hợp đồng',
      });
    }
  },

  // GET /api/hop-dong/du-lieu-tao-moi
  layDuLieuTaoMoi: async (req, res) => {
    try {
      const currentMaND = extractVerifiedMaND(req);
      if (!currentMaND) {
        return res.status(401).json({
          thanhCong: false,
          thongBao: 'Không xác định được tài khoản đang đăng nhập.',
        });
      }

      const nguoiDung = await HopDongModel.getNguoiDungById(currentMaND);
      if (!nguoiDung || !['ChuTro', 'QuanLy'].includes(nguoiDung.Quyen)) {
        return res.status(403).json({
          thanhCong: false,
          thongBao: 'Bạn không có quyền thực hiện thao tác này.',
        });
      }

      await HopDongModel.dongBoHopDongQuaHan();
      const duLieu = await HopDongModel.getDuLieuTaoMoi(
        nguoiDung.MaND,
        nguoiDung.Quyen
      );

      duLieu.danhSachKhachThue = (duLieu.danhSachKhachThue || []).map(decryptMember);

      return res.status(200).json({
        thanhCong: true,
        duLieu,
      });
    } catch (error) {
      console.error('Lỗi layDuLieuTaoMoi:', error);
      return res.status(500).json({
        thanhCong: false,
        thongBao: 'Không thể tải dữ liệu khởi tạo hợp đồng',
      });
    }
  },

  // GET /api/hop-dong/chi-tiet/:maHDT & /api/hop-dong/cua-toi/:maHDT
  xemChiTietHopDong: async (req, res) => {
    try {
      const maHDT = Number(req.params.maHDT);
      const currentMaND = extractVerifiedMaND(req);

      if (!Number.isInteger(maHDT) || maHDT <= 0) {
        return res.status(400).json({
          thanhCong: false,
          thongBao: 'Mã hợp đồng không hợp lệ.',
        });
      }

      if (!currentMaND) {
        return res.status(401).json({
          thanhCong: false,
          thongBao: 'Vui lòng đăng nhập để xem hợp đồng.',
        });
      }

      const nguoiDung = await HopDongModel.getNguoiDungById(currentMaND);
      if (!nguoiDung) {
        return res.status(403).json({
          thanhCong: false,
          thongBao: 'Tài khoản người dùng không hợp lệ.',
        });
      }

      if (nguoiDung.Quyen === 'KhachThue') {
        const ownsContract = await HopDongModel.checkHopDongThuocKhachThue(
          maHDT,
          nguoiDung.MaND
        );
        if (!ownsContract) {
          return res.status(403).json({
            thanhCong: false,
            thongBao:
              'Bảo mật: Bạn chỉ được phép xem hợp đồng thuê phòng của riêng mình!',
          });
        }
      } else if (nguoiDung.Quyen === 'QuanLy') {
        const ownsHopDong = await HopDongModel.checkHopDongThuocQuanLy(
          maHDT,
          nguoiDung.MaND
        );
        if (!ownsHopDong) {
          return res.status(403).json({
            thanhCong: false,
            thongBao:
              'Bạn chỉ được phép xem hợp đồng thuộc khu trọ mình quản lý.',
          });
        }
      } else if (nguoiDung.Quyen !== 'ChuTro') {
        return res.status(403).json({
          thanhCong: false,
          thongBao: 'Bạn không có quyền xem chi tiết hợp đồng.',
        });
      }

      const rawChiTiet = await HopDongModel.getChiTietHopDongById(maHDT);
      if (!rawChiTiet) {
        return res.status(404).json({
          thanhCong: false,
          thongBao: 'Không tìm thấy hợp đồng.',
        });
      }

      const chiTiet = decryptChiTietHopDong(rawChiTiet);

      if (nguoiDung.Quyen === 'KhachThue') {
        const yeuCauHuy = await HopDongModel.checkDaGuiYeuCauHuy(
          maHDT,
          nguoiDung.MaND
        );
        chiTiet.DaGuiYeuCauHuy = Boolean(yeuCauHuy);
        chiTiet.ThoiGianGuiYeuCauHuy = yeuCauHuy?.NgayGui || null;
      }

      return res.status(200).json({
        thanhCong: true,
        duLieu: chiTiet,
      });
    } catch (error) {
      console.error('Lỗi xemChiTietHopDong:', error);
      return res.status(500).json({
        thanhCong: false,
        thongBao: 'Lỗi máy chủ khi lấy chi tiết hợp đồng',
      });
    }
  },

  // GET /api/hop-dong/cua-toi
  layDanhSachHopDongCuaToi: async (req, res) => {
    try {
      const currentMaND = extractVerifiedMaND(req);
      if (!currentMaND) {
        return res.status(401).json({
          thanhCong: false,
          thongBao:
            'Không xác định được phiên đăng nhập. Vui lòng đăng nhập lại.',
        });
      }

      const nguoiDung = await HopDongModel.getNguoiDungById(currentMaND);
      if (!nguoiDung) {
        return res.status(403).json({
          thanhCong: false,
          thongBao: 'Tài khoản không tồn tại hoặc đã bị khóa.',
        });
      }

      await HopDongModel.dongBoHopDongQuaHan();

      const { trangThai = '', tuKhoa = '' } = req.query;
      const rows = await HopDongModel.getDanhSachHopDongCuaToi(nguoiDung.MaND, {
        trangThai: sanitizeText(trangThai, 30),
        tuKhoa: sanitizeText(tuKhoa, 100),
      });

      const danhSach = rows.map((row) => ({
        ...row,
        SDTQuanLy: safeDecrypt(row.SDTQuanLy),
      }));

      return res.status(200).json({
        thanhCong: true,
        thongBao: 'Tải danh sách hợp đồng cá nhân thành công.',
        duLieu: danhSach,
      });
    } catch (error) {
      console.error('Lỗi layDanhSachHopDongCuaToi:', error);
      return res.status(500).json({
        thanhCong: false,
        thongBao: 'Lỗi máy chủ khi tải hợp đồng của bạn.',
      });
    }
  },

  // POST /api/hop-dong/cua-toi/:maHDT/yeu-cau-huy
  yeuCauHuyHopDong: async (req, res) => {
    try {
      const maHDT = Number(req.params.maHDT);
      const currentMaND = extractVerifiedMaND(req);

      if (!Number.isInteger(maHDT) || maHDT <= 0) {
        return res.status(400).json({
          thanhCong: false,
          thongBao: 'Mã hợp đồng không hợp lệ.',
        });
      }

      if (!currentMaND) {
        return res.status(401).json({
          thanhCong: false,
          thongBao: 'Vui lòng đăng nhập để thực hiện thao tác này.',
        });
      }

      const hopDongCuaToi = await HopDongModel.checkHopDongThuocKhachThue(
        maHDT,
        currentMaND
      );
      if (!hopDongCuaToi) {
        return res.status(403).json({
          thanhCong: false,
          thongBao:
            'Bảo mật: Bạn không có tên trong hợp đồng này nên không thể gửi yêu cầu!',
        });
      }

      const todayVN = getTodayVN();
      if (
        hopDongCuaToi.TrangThaiHopDong !== 'ConHieuLuc' ||
        isMemberMovedOut(hopDongCuaToi.NgayDi, todayVN)
      ) {
        return res.status(400).json({
          thanhCong: false,
          thongBao:
            'Chỉ có thể gửi yêu cầu đối với hợp đồng đang còn hiệu lực và bạn đang lưu trú.',
        });
      }

      const daGui = await HopDongModel.checkDaGuiYeuCauHuy(maHDT, currentMaND);
      if (daGui) {
        return res.status(409).json({
          thanhCong: false,
          thongBao:
            'Bạn đã gửi yêu cầu cho hợp đồng này và đang chờ phản hồi. Vui lòng kiểm tra mục Thông báo.',
        });
      }

      const lyDoHuy = sanitizeText(req.body?.lyDoHuy, 1000);
      const ngayDuKienTraPhong = sanitizeText(req.body?.ngayDuKienTraPhong, 20);
      const sdtLienHe = sanitizeText(req.body?.sdtLienHe, 15);
      const ghiChuThem = sanitizeText(req.body?.ghiChuThem, 500);

      if (!lyDoHuy || lyDoHuy.length < 10) {
        return res.status(400).json({
          thanhCong: false,
          thongBao: 'Vui lòng nhập lý do rõ ràng (tối thiểu 10 ký tự).',
        });
      }

      if (!isValidDateStr(ngayDuKienTraPhong)) {
        return res.status(400).json({
          thanhCong: false,
          thongBao: 'Vui lòng chọn ngày dự kiến bàn giao hợp lệ (YYYY-MM-DD).',
        });
      }

      if (ngayDuKienTraPhong < todayVN) {
        return res.status(400).json({
          thanhCong: false,
          thongBao: 'Ngày dự kiến trả phòng/rời phòng không được ở trong quá khứ.',
        });
      }

      const { dsNguoiNhan, maLTB, tenPhong, tenKhu, tenNguoiGui, sdtNguoiGui } =
        await HopDongModel.getNguoiNhanYeuCauHuyHopDong(maHDT, currentMaND);

      if (!dsNguoiNhan || dsNguoiNhan.length === 0) {
        return res.status(404).json({
          thanhCong: false,
          thongBao:
            'Không tìm thấy Quản lý hoặc Chủ trọ phụ trách hợp đồng này.',
        });
      }

      const laDaiDien = hopDongCuaToi.VaiTro === 'DaiDien';
      const vaiTroLabel = laDaiDien
        ? 'Người đại diện hợp đồng'
        : 'Thành viên cùng phòng';
      const [y, m, d] = ngayDuKienTraPhong.split('-');
      const ngayTraFormatted = `${d}/${m}/${y}`;
      const soDienThoai =
        sdtLienHe || safeDecrypt(sdtNguoiGui) || 'Chưa cập nhật';

      const tieuDe = laDaiDien
        ? `[Yêu cầu hủy HĐ #${maHDT}] Phòng ${tenPhong} - ${tenKhu}`
        : `[Yêu cầu rời phòng - HĐ #${maHDT}] Phòng ${tenPhong} - ${tenKhu}`;

      const moTaYeuCau = laDaiDien
        ? 'yêu cầu chấm dứt/hủy hợp đồng thuê phòng'
        : 'yêu cầu đăng ký chuyển đi khỏi phòng';

      const noiDung = [
        `Kính gửi Ban quản lý và Chủ trọ,`,
        `Khách thuê ${tenNguoiGui} (${vaiTroLabel}) vừa gửi ${moTaYeuCau} với thông tin chi tiết:`,
        `• Mã hợp đồng: #${maHDT}`,
        `• Phòng / Khu trọ: Phòng ${tenPhong} - ${tenKhu}`,
        `• Ngày dự kiến rời phòng / bàn giao: ${ngayTraFormatted}`,
        `• Số điện thoại liên hệ: ${soDienThoai}`,
        `• Lý do: ${lyDoHuy}`,
        ghiChuThem ? `• Đề xuất / Ghi chú bàn giao: ${ghiChuThem}` : null,
        `Vui lòng phản hồi trực tiếp tại luồng thông báo này để xác nhận lịch kiểm tra và tất toán.`,
      ]
        .filter(Boolean)
        .join('\n');

      const thongBaoMoi = await ThongBaoModel.createThongBao({
        ndGui: currentMaND,
        maLTB,
        tieuDe,
        noiDung,
        maTBGoc: null,
        dsNguoiNhan,
      });

      emitThongBaoMoi(dsNguoiNhan, thongBaoMoi);

      return res.status(201).json({
        thanhCong: true,
        thongBao: laDaiDien
          ? 'Đã gửi yêu cầu hủy hợp đồng tới Quản lý và Chủ trọ thành công!'
          : 'Đã gửi yêu cầu rời phòng tới Quản lý và Chủ trọ thành công!',
        duLieu: {
          maTB: thongBaoMoi?.MaTB,
          soNguoiNhan: dsNguoiNhan.length,
          thongBao: thongBaoMoi,
        },
      });
    } catch (error) {
      console.error('Lỗi yeuCauHuyHopDong:', error);
      return res.status(500).json({
        thanhCong: false,
        thongBao: 'Lỗi máy chủ khi gửi yêu cầu hủy hợp đồng.',
      });
    }
  },

  // POST /api/hop-dong/tao-moi
  taoHopDong: async (req, res) => {
    try {
      const {
        MaPhong,
        MaHDTCu = null,
        NgayBD,
        NgayKT,
        NgayKy,
        TienCoc = 0,
        DanhSachThanhVien,
        KieuHopDong = 'DaiDienChung',
        ChiSoDienBanGiao = null,
        ChiSoNuocBanGiao = null,
      } = req.body;
      const currentMaND = extractVerifiedMaND(req);

      if (!currentMaND) {
        return res.status(401).json({
          thanhCong: false,
          thongBao: 'Không xác định được người dùng thực hiện.',
        });
      }

      const nguoiDung = await HopDongModel.getNguoiDungById(currentMaND);
      if (!nguoiDung || !['ChuTro', 'QuanLy'].includes(nguoiDung.Quyen)) {
        return res.status(403).json({
          thanhCong: false,
          thongBao: 'Bạn không có quyền tạo hợp đồng.',
        });
      }

      if (!MaPhong || !NgayBD || !NgayKT || !NgayKy) {
        return res.status(400).json({
          thanhCong: false,
          thongBao:
            'Vui lòng nhập đầy đủ phòng, ngày ký, ngày bắt đầu và ngày kết thúc.',
        });
      }

      if (
        !isValidDateStr(NgayKy) ||
        !isValidDateStr(NgayBD) ||
        !isValidDateStr(NgayKT)
      ) {
        return res.status(400).json({
          thanhCong: false,
          thongBao:
            'Định dạng ngày ký, ngày bắt đầu hoặc ngày kết thúc không hợp lệ.',
        });
      }

      if (NgayKy > NgayBD) {
        return res.status(400).json({
          thanhCong: false,
          thongBao: 'Ngày ký hợp đồng không được sau Ngày bắt đầu thuê.',
        });
      }

      if (NgayKT < NgayBD) {
        return res.status(400).json({
          thanhCong: false,
          thongBao: 'Ngày kết thúc thuê không được nhỏ hơn Ngày bắt đầu thuê.',
        });
      }

      if (!Number.isFinite(Number(TienCoc)) || Number(TienCoc) < 0) {
        return res.status(400).json({
          thanhCong: false,
          thongBao: 'Số tiền đặt cọc không hợp lệ.',
        });
      }

      if (
        (ChiSoDienBanGiao !== null &&
          ChiSoDienBanGiao !== '' &&
          (!Number.isFinite(Number(ChiSoDienBanGiao)) ||
            Number(ChiSoDienBanGiao) < 0)) ||
        (ChiSoNuocBanGiao !== null &&
          ChiSoNuocBanGiao !== '' &&
          (!Number.isFinite(Number(ChiSoNuocBanGiao)) ||
            Number(ChiSoNuocBanGiao) < 0))
      ) {
        return res.status(400).json({
          thanhCong: false,
          thongBao: 'Chỉ số điện, nước bàn giao phải là số không âm.',
        });
      }

      if (nguoiDung.Quyen !== 'ChuTro') {
        const isAllowed = await HopDongModel.checkPhongThuocQuanLy(
          Number(MaPhong),
          nguoiDung.MaND
        );
        if (!isAllowed) {
          return res.status(403).json({
            thanhCong: false,
            thongBao:
              'Bạn chỉ được phép tạo hợp đồng cho phòng thuộc khu trọ mình quản lý.',
          });
        }
        if (MaHDTCu) {
          const ownsOld = await HopDongModel.checkHopDongThuocQuanLy(
            Number(MaHDTCu),
            nguoiDung.MaND
          );
          if (!ownsOld) {
            return res.status(403).json({
              thanhCong: false,
              thongBao:
                'Hợp đồng kỳ trước không thuộc khu trọ bạn quản lý.',
            });
          }
        }
      }

      const danhSachTVHopLe = ChiTietHopDongModel.filterUniqueMembers(
        Array.isArray(DanhSachThanhVien) ? DanhSachThanhVien : []
      );

      const errTV = validateDanhSachThanhVien(danhSachTVHopLe, {
        ngayBD: NgayBD,
        ngayKT: NgayKT,
        trangThai: 'ConHieuLuc',
        kieuHopDong: KieuHopDong,
      });
      if (errTV) {
        return res.status(400).json({ thanhCong: false, thongBao: errTV });
      }

      const todayVN = getTodayVN();
      const dsDangO = danhSachTVHopLe.filter(
        (tv) => !isMemberMovedOut(tv.NgayDi, todayVN)
      );

      if (KieuHopDong !== 'TachHopDongRieng') {
        const coDaiDienDangO = dsDangO.some((tv) => tv.VaiTro === 'DaiDien');
        if (!coDaiDienDangO) {
          danhSachTVHopLe.forEach((tv) => {
            tv.VaiTro =
              Number(tv.MaND) === Number(dsDangO[0].MaND)
                ? 'DaiDien'
                : 'ThanhVien';
          });
        }
      }

      const payload = {
        ...req.body,
        TrangThai: 'ConHieuLuc',
        DanhSachThanhVien: danhSachTVHopLe,
        DanhSachMaPDV:
          req.body.DanhSachMaPDV ||
          req.body.DanhSachMaDV ||
          req.body.DanhSachPhiDichVu ||
          [],
        DanhSachDichVu: req.body.DanhSachDichVu || null,
        ChiSoDienBanGiao,
        ChiSoNuocBanGiao,
      };

      const danhSachMaHDT = await HopDongModel.createHopDong(payload);
      return res.status(201).json({
        thanhCong: true,
        thongBao:
          KieuHopDong === 'TachHopDongRieng'
            ? `Đã tạo thành công ${danhSachMaHDT.length} bản hợp đồng riêng biệt cho các thành viên cùng phòng`
            : 'Tạo hợp đồng thuê phòng thành công',
        duLieu: { danhSachMaHDT },
      });
    } catch (error) {
      console.error('Lỗi taoHopDong:', error);
      const status = error.statusCode || 500;
      return res.status(status).json({
        thanhCong: false,
        thongBao: status < 500 ? error.message : 'Lỗi khi tạo hợp đồng mới',
      });
    }
  },

  // PUT /api/hop-dong/cap-nhat/:maHDT
  suaHopDong: async (req, res) => {
    try {
      const maHDT = Number(req.params.maHDT);
      const {
        MaPhong,
        MaHDTCu = null,
        NgayBD,
        NgayKT,
        NgayKy,
        TienCoc = 0,
        TrangThai,
        DanhSachThanhVien,
      } = req.body;
      const currentMaND = extractVerifiedMaND(req);

      if (!Number.isInteger(maHDT) || maHDT <= 0) {
        return res.status(400).json({
          thanhCong: false,
          thongBao: 'Mã hợp đồng không hợp lệ.',
        });
      }

      if (!currentMaND) {
        return res.status(401).json({
          thanhCong: false,
          thongBao: 'Không xác định được người dùng thực hiện.',
        });
      }

      const nguoiDung = await HopDongModel.getNguoiDungById(currentMaND);
      if (!nguoiDung || !['ChuTro', 'QuanLy'].includes(nguoiDung.Quyen)) {
        return res.status(403).json({
          thanhCong: false,
          thongBao: 'Bạn không có quyền chỉnh sửa hợp đồng.',
        });
      }

      if (!MaPhong || !NgayBD || !NgayKT || !NgayKy) {
        return res.status(400).json({
          thanhCong: false,
          thongBao: 'Thông tin phòng và thời hạn hợp đồng không được để trống.',
        });
      }

      if (
        !isValidDateStr(NgayKy) ||
        !isValidDateStr(NgayBD) ||
        !isValidDateStr(NgayKT)
      ) {
        return res.status(400).json({
          thanhCong: false,
          thongBao: 'Định dạng ngày không hợp lệ.',
        });
      }

      if (NgayKy > NgayBD) {
        return res.status(400).json({
          thanhCong: false,
          thongBao: 'Ngày ký hợp đồng không được sau Ngày bắt đầu thuê.',
        });
      }

      if (NgayKT < NgayBD) {
        return res.status(400).json({
          thanhCong: false,
          thongBao: 'Ngày kết thúc thuê không được nhỏ hơn Ngày bắt đầu thuê.',
        });
      }

      if (!Number.isFinite(Number(TienCoc)) || Number(TienCoc) < 0) {
        return res.status(400).json({
          thanhCong: false,
          thongBao: 'Số tiền đặt cọc không hợp lệ.',
        });
      }

      if (MaHDTCu && Number(MaHDTCu) === maHDT) {
        return res.status(400).json({
          thanhCong: false,
          thongBao:
            'Hợp đồng kỳ trước không thể trùng với chính hợp đồng đang sửa.',
        });
      }

      if (TrangThai && !TRANG_THAI_HOP_LE.includes(TrangThai)) {
        return res.status(400).json({
          thanhCong: false,
          thongBao: 'Trạng thái hợp đồng không hợp lệ.',
        });
      }

      const existingHD = await HopDongModel.getHopDongCoBanById(maHDT);
      if (!existingHD) {
        return res.status(404).json({
          thanhCong: false,
          thongBao: 'Không tìm thấy hợp đồng cần chỉnh sửa.',
        });
      }

      const trangThaiSauCapNhat = TrangThai || existingHD.TrangThai;

      const danhSachTVHopLe = ChiTietHopDongModel.filterUniqueMembers(
        Array.isArray(DanhSachThanhVien) ? DanhSachThanhVien : []
      );

      const errTV = validateDanhSachThanhVien(danhSachTVHopLe, {
        ngayBD: NgayBD,
        ngayKT: NgayKT,
        trangThai: trangThaiSauCapNhat,
      });
      if (errTV) {
        return res.status(400).json({ thanhCong: false, thongBao: errTV });
      }

      const todayVN = getTodayVN();
      if (trangThaiSauCapNhat === 'ConHieuLuc') {
        const dsDangO = danhSachTVHopLe.filter(
          (tv) => !isMemberMovedOut(tv.NgayDi, todayVN)
        );
        if (!dsDangO.some((tv) => tv.VaiTro === 'DaiDien')) {
          return res.status(400).json({
            thanhCong: false,
            thongBao:
              'Người đại diện đã chuyển đi. Vui lòng chỉ định người đại diện mới hoặc kết thúc hợp đồng này.',
          });
        }
      }

      if (nguoiDung.Quyen !== 'ChuTro') {
        const [ownsHopDong, ownsPhong] = await Promise.all([
          HopDongModel.checkHopDongThuocQuanLy(maHDT, nguoiDung.MaND),
          HopDongModel.checkPhongThuocQuanLy(Number(MaPhong), nguoiDung.MaND),
        ]);

        if (!ownsHopDong || !ownsPhong) {
          return res.status(403).json({
            thanhCong: false,
            thongBao:
              'Bạn chỉ được phép chỉnh sửa hợp đồng thuộc khu trọ mình quản lý.',
          });
        }
      }

      const payload = {
        ...req.body,
        TrangThai: trangThaiSauCapNhat,
        DanhSachThanhVien: danhSachTVHopLe,
        DanhSachMaPDV:
          req.body.DanhSachMaPDV ||
          req.body.DanhSachMaDV ||
          req.body.DanhSachPhiDichVu ||
          [],
        DanhSachDichVu: req.body.DanhSachDichVu || null,
      };

      const updateRes = await HopDongModel.updateHopDong(maHDT, payload);

      try {
        const daNhac = await TamTruModel.daGuiThongBaoNhacHuy(maHDT);
        if (!daNhac) {
          const dsTV = await ChiTietHopDongModel.getThanhVienByMaHDT(maHDT);
          const recordsFull = await Promise.all(
            dsTV.map((tv) => TamTruModel.getOne(maHDT, tv.MaND))
          );
          const dsCanNhacHuy = recordsFull.filter(
            (rec) => rec && checkCanHuyTamTru(rec, todayVN)
          );

          if (dsCanNhacHuy.length > 0) {
            const chuTro = await TamTruModel.getThongTinChuTro();
            const recordMau = dsCanNhacHuy[0];
            const dsNguoiNhan = [recordMau?.MaQuanLyKhu, chuTro?.MaND].filter(
              Boolean
            );
            const tenKhachList = dsCanNhacHuy.map((r) => r.HoTen).join(', ');
            const tenPhong = recordMau?.TenPhong || `#${MaPhong}`;

            const notiRes = await TamTruModel.taoThongBaoTuDong({
              ndGui: currentMaND,
              dsNdNhan: dsNguoiNhan,
              allowSelfNotify: true,
              tieuDe: `[Nhắc hủy tạm trú][HĐ #${maHDT}] Phòng ${tenPhong} có khách cần xóa tạm trú`,
              noiDung: `Hợp đồng #${maHDT} (Phòng ${tenPhong}) đã kết thúc hoặc có thành viên chuyển đi trước hạn tạm trú. Vui lòng thực hiện xóa tạm trú trên VNeID và xác nhận trong mục Quản lý Tạm trú cho: ${tenKhachList}.`,
            });
            if (notiRes) {
              emitThongBaoMoi(notiRes.dsNguoiNhan, notiRes.thongBao);
            }
          }
        }
      } catch (errNoti) {
        console.error('Lỗi gửi thông báo nhắc hủy tạm trú:', errNoti.message);
      }

      return res.status(200).json({
        thanhCong: true,
        thongBao: updateRes?.daiDienDaThayDoi
          ? 'Cập nhật hợp đồng thành công! Lưu ý: Người đại diện đã thay đổi, vui lòng cập nhật lại thông tin chủ hộ tạm trú (CT01/VNeID) cho các thành viên ở lại.'
          : 'Cập nhật hợp đồng thành công',
      });
    } catch (error) {
      console.error('Lỗi suaHopDong:', error);
      const status = error.statusCode || 500;
      return res.status(status).json({
        thanhCong: false,
        thongBao: status < 500 ? error.message : 'Lỗi khi cập nhật hợp đồng',
      });
    }
  },

  // DELETE /api/hop-dong/xoa/:maHDT
  xoaHopDong: async (req, res) => {
    try {
      const maHDT = Number(req.params.maHDT);
      const currentMaND = extractVerifiedMaND(req);

      if (!Number.isInteger(maHDT) || maHDT <= 0) {
        return res.status(400).json({
          thanhCong: false,
          thongBao: 'Mã hợp đồng không hợp lệ.',
        });
      }

      if (!currentMaND) {
        return res.status(401).json({
          thanhCong: false,
          thongBao: 'Không xác định được người dùng thực hiện.',
        });
      }

      const nguoiDung = await HopDongModel.getNguoiDungById(currentMaND);
      if (!nguoiDung || !['ChuTro', 'QuanLy'].includes(nguoiDung.Quyen)) {
        return res.status(403).json({
          thanhCong: false,
          thongBao: 'Bạn không có quyền xóa hợp đồng.',
        });
      }

      if (nguoiDung.Quyen !== 'ChuTro') {
        const ownsHopDong = await HopDongModel.checkHopDongThuocQuanLy(
          maHDT,
          nguoiDung.MaND
        );
        if (!ownsHopDong) {
          return res.status(403).json({
            thanhCong: false,
            thongBao: 'Bạn không có quyền xóa hợp đồng của khu trọ khác.',
          });
        }
      }

      const daXoa = await HopDongModel.deleteHopDong(maHDT);
      if (!daXoa) {
        return res.status(404).json({
          thanhCong: false,
          thongBao: 'Không tìm thấy hợp đồng cần xóa',
        });
      }

      return res.status(200).json({
        thanhCong: true,
        thongBao: 'Đã xóa hợp đồng thành công',
      });
    } catch (error) {
      console.error('Lỗi xoaHopDong:', error);
      const status = error.statusCode || 500;
      return res.status(status).json({
        thanhCong: false,
        thongBao:
          status < 500 ? error.message : 'Không thể xóa hợp đồng này',
      });
    }
  },
};

module.exports = HopDongController;
````

## File: src/app/controllers/khachThue.controller.js
````javascript
// server/src/app/controllers/KhachThueController.js
const db = require('../../database/db');
const NguoiDungModel = require('../models/nguoiDung.model');
const { hashPassword, normalizePiiValue } = require('../../utils/crypto.util');

const KhachThueController = {
  // Lấy danh sách MaKhu mà người dùng hiện tại được phép quản lý
  getAllowedKhuIds: async (userQuyen, userMaND) => {
    if (userQuyen === 'QuanLy') {
      const [rows] = await db.query(
        `SELECT MaKhu FROM KhuTro WHERE MaND = ? ORDER BY MaKhu ASC`,
        [Number(userMaND)]
      );
      return rows.map((r) => Number(r.MaKhu));
    }
    const [rows] = await db.query(`SELECT MaKhu FROM KhuTro ORDER BY MaKhu ASC`);
    return rows.map((r) => Number(r.MaKhu));
  },

  // Kiểm tra quyền thao tác trên 1 khách thuê
  verifyKhachThuePermission: async (maND, user) => {
    const allTenants = await NguoiDungModel.getAllKhachThueWithRoom();
    const tenant = allTenants.find((t) => Number(t.MaND) === Number(maND));

    if (!tenant) {
      return {
        error: 'Không tìm thấy tài khoản khách thuê này!',
        status: 404,
        tenant: null,
      };
    }

    const userQuyen = user?.quyen || user?.Quyen;
    const userMaND = Number(user?.maND || user?.MaND);

    if (userQuyen === 'QuanLy') {
      if (tenant.MaKhu && Number(tenant.MaQuanLyKhu) !== userMaND) {
        return {
          error: 'Khách thuê này đang ở cơ sở khác, bạn không có quyền thao tác!',
          status: 403,
          tenant: null,
        };
      }
    }

    return { error: null, status: 200, tenant };
  },

  // 1. [GET] /api/khach-thue/danh-sach
  getList: async (req, res) => {
    try {
      const userQuyen = req.user?.quyen || req.user?.Quyen;
      const userMaND = Number(req.user?.maND || req.user?.MaND);
      const { maKhu, trangThaiPhong, keyword } = req.query;

      const [allowedMaKhuIds, allTenants] = await Promise.all([
        KhachThueController.getAllowedKhuIds(userQuyen, userMaND),
        NguoiDungModel.getAllKhachThueWithRoom(),
      ]);

      let tenants = allTenants;

      if (userQuyen === 'QuanLy') {
        tenants = tenants.filter(
          (t) => !t.MaKhu || allowedMaKhuIds.includes(Number(t.MaKhu))
        );
      }

      if (maKhu) {
        if (maKhu === 'chua-co-phong' || maKhu === 'UNASSIGNED') {
          tenants = tenants.filter((t) => !t.MaPhong);
        } else {
          const khuId = Number(maKhu);
          if (!allowedMaKhuIds.includes(khuId)) {
            return res.status(403).json({
              success: false,
              message: 'Bạn không có quyền xem khách thuê của cơ sở này!',
            });
          }
          tenants = tenants.filter((t) => Number(t.MaKhu) === khuId);
        }
      }

      if (trangThaiPhong === 'DangThue') {
        tenants = tenants.filter((t) => Boolean(t.MaPhong));
      } else if (trangThaiPhong === 'ChuaCoPhong') {
        tenants = tenants.filter((t) => !t.MaPhong);
      }

      if (keyword && keyword.trim() !== '') {
        const kw = keyword.trim().toLowerCase();
        tenants = tenants.filter(
          (t) =>
            (t.HoTen && t.HoTen.toLowerCase().includes(kw)) ||
            (t.SDT && t.SDT.toLowerCase().includes(kw)) ||
            (t.CCCD && t.CCCD.toLowerCase().includes(kw)) ||
            (t.Email && t.Email.toLowerCase().includes(kw)) ||
            (t.TenTK && t.TenTK.toLowerCase().includes(kw)) ||
            (t.TenPhong && t.TenPhong.toLowerCase().includes(kw)) ||
            (t.NgheNghiep && t.NgheNghiep.toLowerCase().includes(kw)) ||
            (t.DiaChi && t.DiaChi.toLowerCase().includes(kw))
        );
      }

      return res.status(200).json({
        success: true,
        message: 'Lấy danh sách khách thuê thành công!',
        data: tenants,
      });
    } catch (error) {
      console.error('Lỗi getList KhachThue:', error);
      return res.status(500).json({
        success: false,
        message: 'Lỗi máy chủ khi tải danh sách khách thuê.',
      });
    }
  },

  // 2. [GET] /api/khach-thue/:maND
  getDetail: async (req, res) => {
    try {
      const maND = Number(req.params.maND);
      const { error, status, tenant } =
        await KhachThueController.verifyKhachThuePermission(maND, req.user);

      if (error) {
        return res.status(status).json({ success: false, message: error });
      }

      return res.status(200).json({
        success: true,
        message: 'Lấy chi tiết khách thuê thành công!',
        data: tenant,
      });
    } catch (error) {
      console.error('Lỗi getDetail KhachThue:', error);
      return res.status(500).json({
        success: false,
        message: 'Lỗi máy chủ khi tải thông tin khách thuê.',
      });
    }
  },

  // 3. [POST] /api/khach-thue (Hệ thống tự sinh TenTK — bỏ qua TenTK nếu FE gửi lên)
  create: async (req, res) => {
    try {
      const {
        MatKhau,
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
      } = req.body;

      if (!HoTen || !SDT || !MatKhau) {
        return res.status(400).json({
          success: false,
          message: 'Vui lòng nhập đầy đủ Họ tên, Số điện thoại và Mật khẩu!',
        });
      }

      if (String(MatKhau).trim().length < 6) {
        return res.status(400).json({
          success: false,
          message: 'Mật khẩu phải có ít nhất 6 ký tự!',
        });
      }

      const cleanSDT = normalizePiiValue(SDT, 'sdt');
      const cleanEmail = normalizePiiValue(Email, 'email');
      const cleanCCCD = normalizePiiValue(CCCD, 'cccd');

      const duplicate = await NguoiDungModel.checkDuplicateUser({
        Email: cleanEmail,
        SDT: cleanSDT,
        CCCD: cleanCCCD,
      });

      if (duplicate) {
        if (cleanSDT && normalizePiiValue(duplicate.SDT, 'sdt') === cleanSDT) {
          return res.status(400).json({
            success: false,
            message: 'Số điện thoại này đã được đăng ký cho tài khoản khác!',
          });
        }
        if (cleanCCCD && normalizePiiValue(duplicate.CCCD, 'cccd') === cleanCCCD) {
          return res.status(400).json({
            success: false,
            message: 'Số CCCD này đã tồn tại trên hệ thống!',
          });
        }
        if (cleanEmail && normalizePiiValue(duplicate.Email, 'email') === cleanEmail) {
          return res.status(400).json({
            success: false,
            message: 'Địa chỉ Email này đã được sử dụng!',
          });
        }
      }

      const hashedPassword = await hashPassword(String(MatKhau).trim());

      const { MaND: newMaND, TenTK: generatedTenTK } =
        await NguoiDungModel.createKhachThue({
          MatKhau: hashedPassword,
          HoTen: String(HoTen).trim(),
          GioiTinh: GioiTinh || 'Nam',
          NamSinh: NamSinh ? Number(NamSinh) : null,
          CCCD: cleanCCCD || null,
          NgayCap: NgayCap || null,
          NoiCap: NoiCap ? String(NoiCap).trim() : 'Cục Cảnh sát QLHC về TTXH',
          SDT: cleanSDT,
          Email: cleanEmail || null,
          DiaChi: DiaChi ? String(DiaChi).trim() : null,
          NgheNghiep: NgheNghiep ? String(NgheNghiep).trim() : null,
        });

      return res.status(201).json({
        success: true,
        message: `Tạo tài khoản khách thuê thành công! Tên đăng nhập: ${generatedTenTK}`,
        data: { MaND: newMaND, TenTK: generatedTenTK },
      });
    } catch (error) {
      console.error('Lỗi create KhachThue:', error);
      if (error.code === 'ER_DUP_ENTRY') {
        return res.status(400).json({
          success: false,
          message: 'Thông tin Số điện thoại, CCCD hoặc Email đã tồn tại trên hệ thống!',
        });
      }
      return res.status(500).json({
        success: false,
        message: 'Lỗi máy chủ khi tạo tài khoản khách thuê.',
      });
    }
  },

  // 4. [PUT] /api/khach-thue/:maND (KHÓA BẤT BIẾN TenTK — không cho phép chỉnh sửa)
  update: async (req, res) => {
    try {
      const maND = Number(req.params.maND);
      const { error, status } =
        await KhachThueController.verifyKhachThuePermission(maND, req.user);

      if (error) {
        return res.status(status).json({ success: false, message: error });
      }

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
      } = req.body;

      if (!HoTen || !SDT) {
        return res.status(400).json({
          success: false,
          message: 'Họ tên và Số điện thoại không được để trống!',
        });
      }

      const cleanSDT = normalizePiiValue(SDT, 'sdt');
      const cleanEmail = normalizePiiValue(Email, 'email');
      const cleanCCCD = normalizePiiValue(CCCD, 'cccd');

      const duplicate = await NguoiDungModel.checkDuplicateUser(
        {
          Email: cleanEmail,
          SDT: cleanSDT,
          CCCD: cleanCCCD,
        },
        maND
      );

      if (duplicate) {
        if (cleanSDT && normalizePiiValue(duplicate.SDT, 'sdt') === cleanSDT) {
          return res.status(400).json({
            success: false,
            message: 'Số điện thoại này đã thuộc về người dùng khác!',
          });
        }
        if (cleanCCCD && normalizePiiValue(duplicate.CCCD, 'cccd') === cleanCCCD) {
          return res.status(400).json({
            success: false,
            message: 'Số CCCD này đã thuộc về người dùng khác!',
          });
        }
        if (cleanEmail && normalizePiiValue(duplicate.Email, 'email') === cleanEmail) {
          return res.status(400).json({
            success: false,
            message: 'Địa chỉ Email này đã thuộc về người dùng khác!',
          });
        }
      }

      await NguoiDungModel.updateKhachThue(maND, {
        HoTen: String(HoTen).trim(),
        GioiTinh: GioiTinh || 'Nam',
        NamSinh: NamSinh ? Number(NamSinh) : null,
        CCCD: cleanCCCD || null,
        NgayCap: NgayCap || null,
        NoiCap: NoiCap ? String(NoiCap).trim() : 'Cục Cảnh sát QLHC về TTXH',
        SDT: cleanSDT,
        Email: cleanEmail || null,
        DiaChi: DiaChi ? String(DiaChi).trim() : null,
        NgheNghiep: NgheNghiep ? String(NgheNghiep).trim() : null,
      });

      return res.status(200).json({
        success: true,
        message: 'Cập nhật thông tin khách thuê thành công!',
      });
    } catch (error) {
      console.error('Lỗi update KhachThue:', error);
      if (error.code === 'ER_DUP_ENTRY') {
        return res.status(400).json({
          success: false,
          message: 'Thông tin Số điện thoại, CCCD hoặc Email đã thuộc về người dùng khác!',
        });
      }
      return res.status(500).json({
        success: false,
        message: 'Lỗi máy chủ khi cập nhật thông tin khách thuê.',
      });
    }
  },

  // 5. [PUT] /api/khach-thue/:maND/cap-lai-mat-khau
  resetPassword: async (req, res) => {
    try {
      const maND = Number(req.params.maND);
      const rawNewPass = req.body.matKhauMoi || req.body.MatKhauMoi;

      const { error, status } =
        await KhachThueController.verifyKhachThuePermission(maND, req.user);
      if (error) {
        return res.status(status).json({ success: false, message: error });
      }

      if (!rawNewPass || String(rawNewPass).trim().length < 6) {
        return res.status(400).json({
          success: false,
          message: 'Mật khẩu mới phải có ít nhất 6 ký tự!',
        });
      }

      const hashedPassword = await hashPassword(String(rawNewPass).trim());
      await NguoiDungModel.updatePassword(maND, hashedPassword);

      return res.status(200).json({
        success: true,
        message: 'Đã cấp lại mật khẩu mới cho khách thuê thành công!',
      });
    } catch (error) {
      console.error('Lỗi resetPassword KhachThue:', error);
      return res.status(500).json({
        success: false,
        message: 'Lỗi máy chủ khi cấp lại mật khẩu.',
      });
    }
  },

  // 6. [DELETE] /api/khach-thue/:maND
  delete: async (req, res) => {
    try {
      const maND = Number(req.params.maND);
      const { error, status, tenant } =
        await KhachThueController.verifyKhachThuePermission(maND, req.user);

      if (error) {
        return res.status(status).json({ success: false, message: error });
      }

      if (tenant.MaPhong) {
        return res.status(400).json({
          success: false,
          message: `Khách thuê đang ở phòng ${tenant.TenPhong} (${tenant.TenKhu}). Vui lòng thanh lý hợp đồng trước khi xóa tài khoản!`,
        });
      }

      const hasHistory = await NguoiDungModel.hasContractHistory(maND);
      if (hasHistory) {
        return res.status(400).json({
          success: false,
          message:
            'Tài khoản này đã có lịch sử hợp đồng thuê phòng trong hệ thống, không thể xóa để bảo toàn dữ liệu hóa đơn!',
        });
      }

      await NguoiDungModel.deleteKhachThue(maND);

      return res.status(200).json({
        success: true,
        message: 'Đã xóa tài khoản và hồ sơ khách thuê thành công!',
      });
    } catch (error) {
      console.error('Lỗi delete KhachThue:', error);
      return res.status(500).json({
        success: false,
        message: 'Lỗi máy chủ khi xóa khách thuê.',
      });
    }
  },
};

module.exports = KhachThueController;
````

## File: src/app/controllers/khuTro.controller.js
````javascript
// server/src/app/controllers/khuTro.controller.js
const KhuTroModel = require('../models/khuTro.model');
const PhongTroModel = require('../models/phongTro.model');
const NguoiDungModel = require('../models/nguoiDung.model');

const { successResponse, errorResponse } = require('../../utils/response.util');
const {
  decryptAES,
  hashPassword,
  hashAccessCode,
} = require('../../utils/crypto.util');

class KhuTroController {
  safeDecryptPhone(encryptedPhone) {
    if (!encryptedPhone) return null;
    try {
      return decryptAES(encryptedPhone) || encryptedPhone;
    } catch {
      return encryptedPhone;
    }
  }

  // Ẩn tuyệt đối MatKhau và MaMoCua khỏi JSON trả về Frontend
  sanitizeKhuTro(khu) {
    if (!khu) return null;
    const { MatKhau, MaMoCua, ...safeFields } = khu;
    return {
      ...safeFields,
      DaCoMatKhau: Boolean(MatKhau),
      DaGanTheNFC: Boolean(MaMoCua),
    };
  }

  // Kiểm tra quyền sở hữu Khu trọ của Quản lý
  async checkKhuTroPermission(maKhu, user) {
    const khuTro = await KhuTroModel.getById(maKhu);
    if (!khuTro) {
      return {
        error: 'Không tìm thấy khu trọ này!',
        status: 404,
        khuTro: null,
      };
    }
    if (user.quyen === 'QuanLy' && Number(khuTro.MaND) !== Number(user.maND)) {
      return {
        error: 'Bạn chỉ có quyền thao tác trên khu trọ do mình quản lý!',
        status: 403,
        khuTro: null,
      };
    }
    return { error: null, status: 200, khuTro };
  }

  // 1. [GET] /api/khu-tro
  async getKhuTroList(req, res, next) {
    try {
      const { quyen, maND } = req.user;

      const khuList =
        quyen === 'QuanLy'
          ? await KhuTroModel.getByMaND(maND)
          : await KhuTroModel.getAll();

      if (khuList.length === 0) {
        return successResponse(res, 'Lấy danh sách khu trọ thành công!', []);
      }

      const quanLyList = await NguoiDungModel.getDanhSachQuanLy();
      const maKhuIds = khuList.map((k) => k.MaKhu);
      const allRooms = await PhongTroModel.getByMaKhuIds(maKhuIds);

      const result = khuList.map((khu) => {
        const ql = quanLyList.find((u) => Number(u.MaND) === Number(khu.MaND));
        const roomsInKhu = allRooms.filter((r) => Number(r.MaKhu) === Number(khu.MaKhu));
        const soPhongTrong = roomsInKhu.filter((r) => r.TrangThai === 'Trong').length;

        return {
          ...this.sanitizeKhuTro(khu),
          TenQuanLy: ql ? ql.HoTen : 'Chưa gán',
          SDTQuanLy: ql && ql.SDT ? this.safeDecryptPhone(ql.SDT) : null,
          TongSoPhong: roomsInKhu.length,
          SoPhongTrong: soPhongTrong,
        };
      });

      return successResponse(res, 'Lấy danh sách khu trọ thành công!', result);
    } catch (error) {
      next(error);
    }
  }

  // 2. [GET] /api/khu-tro/quan-ly-list
  async getDanhSachQuanLy(req, res, next) {
    try {
      const list = await NguoiDungModel.getDanhSachQuanLy();
      const formatted = list.map((u) => ({
        MaND: u.MaND,
        HoTen: u.HoTen,
        SDT: u.SDT ? this.safeDecryptPhone(u.SDT) : '',
        Email: u.Email,
      }));
      return successResponse(
        res,
        'Lấy danh sách người quản lý thành công!',
        formatted
      );
    } catch (error) {
      next(error);
    }
  }

  // 3. [GET] /api/khu-tro/:maKhu
  async getKhuTroDetail(req, res, next) {
    try {
      const maKhu = Number(req.params.maKhu);
      const { error, status, khuTro } = await this.checkKhuTroPermission(
        maKhu,
        req.user
      );
      if (error) return errorResponse(res, error, status);

      const ql = await NguoiDungModel.findById(khuTro.MaND);
      return successResponse(res, 'Lấy thông tin khu trọ thành công!', {
        ...this.sanitizeKhuTro(khuTro),
        TenQuanLy: ql ? ql.HoTen : null,
      });
    } catch (error) {
      next(error);
    }
  }

  // 4. [POST] /api/khu-tro
  async createKhuTro(req, res, next) {
    try {
      if (req.user.quyen !== 'ChuTro') {
        return errorResponse(
          res,
          'Chỉ Chủ trọ mới có quyền thêm khu trọ mới!',
          403
        );
      }

      const { MaND, TenKhu, MoTa, DiaChi, MatKhau, MaMoCua } = req.body;
      if (!TenKhu || !DiaChi) {
        return errorResponse(res, 'Vui lòng nhập tên khu trọ và địa chỉ!', 400);
      }

      const rawPass = MatKhau ? String(MatKhau).trim() : '123456';
      if (!/^\d{6}$/.test(rawPass)) {
        return errorResponse(
          res,
          'Mật khẩu mở cửa phải gồm đúng 6 chữ số (VD: 123456)!',
          400
        );
      }
      const hashedPass = await hashPassword(rawPass);

      let hashedDoorCode = null;
      if (MaMoCua && String(MaMoCua).trim()) {
        const cleanCode = String(MaMoCua).trim();
        if (cleanCode.length > 100) {
          return errorResponse(
            res,
            'Mã mở cửa NFC không được vượt quá 100 ký tự!',
            400
          );
        }
        hashedDoorCode = hashAccessCode(cleanCode);
        const existed = await KhuTroModel.findByMaMoCua(hashedDoorCode);
        if (existed) {
          return errorResponse(
            res,
            `Thẻ NFC này đã được gán cho cơ sở "${existed.TenKhu}"!`,
            409
          );
        }
      }

      const newMaKhu = await KhuTroModel.create({
        MaND: Number(MaND) || req.user.maND,
        TenKhu: TenKhu.trim(),
        MoTa: MoTa?.trim() || '',
        DiaChi: DiaChi.trim(),
        MatKhau: hashedPass,
        MaMoCua: hashedDoorCode,
      });

      const created = await KhuTroModel.getById(newMaKhu);
      return successResponse(
        res,
        'Thêm khu trọ mới thành công!',
        this.sanitizeKhuTro(created),
        201
      );
    } catch (error) {
      next(error);
    }
  }

  // 5. [PUT] /api/khu-tro/:maKhu
  async updateKhuTro(req, res, next) {
    try {
      const maKhu = Number(req.params.maKhu);
      const { error, status, khuTro } = await this.checkKhuTroPermission(
        maKhu,
        req.user
      );
      if (error) return errorResponse(res, error, status);

      const { MaND, TenKhu, MoTa, DiaChi } = req.body;
      if (!TenKhu || !DiaChi) {
        return errorResponse(res, 'Vui lòng nhập tên khu trọ và địa chỉ!', 400);
      }

      const targetMaND =
        req.user.quyen === 'ChuTro' && MaND ? Number(MaND) : khuTro.MaND;

      await KhuTroModel.update(maKhu, {
        MaND: targetMaND,
        TenKhu: TenKhu.trim(),
        MoTa: MoTa?.trim() || '',
        DiaChi: DiaChi.trim(),
      });

      const updated = await KhuTroModel.getById(maKhu);
      return successResponse(
        res,
        'Cập nhật khu trọ thành công!',
        this.sanitizeKhuTro(updated)
      );
    } catch (error) {
      next(error);
    }
  }

  // 6. [PUT] /api/khu-tro/:maKhu/mat-khau (Đổi mật khẩu mở cửa 6 chữ số -> băm Bcrypt)
  async updateMatKhauCua(req, res, next) {
    try {
      const maKhu = Number(req.params.maKhu);
      const { error, status } = await this.checkKhuTroPermission(maKhu, req.user);
      if (error) return errorResponse(res, error, status);

      const rawPass = String(req.body.MatKhau ?? req.body.matKhau ?? '').trim();
      if (!/^\d{6}$/.test(rawPass)) {
        return errorResponse(
          res,
          'Mật khẩu mở cửa phải gồm đúng 6 chữ số (VD: 123456)!',
          400
        );
      }

      const hashedPass = await hashPassword(rawPass);
      await KhuTroModel.updateMatKhau(maKhu, hashedPass);
      const updated = await KhuTroModel.getById(maKhu);
      return successResponse(
        res,
        'Đổi mật khẩu mở cửa thành công!',
        this.sanitizeKhuTro(updated)
      );
    } catch (error) {
      next(error);
    }
  }

  // 7. [PUT] /api/khu-tro/:maKhu/ma-mo-cua (Ghi / cập nhật thẻ NFC -> băm HMAC-SHA256)
  async updateMaMoCua(req, res, next) {
    try {
      const maKhu = Number(req.params.maKhu);
      const { error, status, khuTro } = await this.checkKhuTroPermission(
        maKhu,
        req.user
      );
      if (error) return errorResponse(res, error, status);

      const cleanCode = String(req.body.MaMoCua ?? req.body.maMoCua ?? '').trim();
      if (!cleanCode) {
        return errorResponse(res, 'Vui lòng cung cấp mã thẻ NFC mở cửa!', 400);
      }
      if (cleanCode.length > 100) {
        return errorResponse(
          res,
          'Mã mở cửa NFC không được vượt quá 100 ký tự!',
          400
        );
      }

      const hashedCode = hashAccessCode(cleanCode);

      // Kiểm tra trùng mã thẻ NFC (đã băm) với cơ sở khác
      const existed = await KhuTroModel.findByMaMoCua(hashedCode);
      if (existed && Number(existed.MaKhu) !== maKhu) {
        return errorResponse(
          res,
          `Thẻ NFC này đã được gán cho cơ sở "${existed.TenKhu}"!`,
          409
        );
      }

      await KhuTroModel.updateMaMoCua(maKhu, hashedCode);
      const updated = await KhuTroModel.getById(maKhu);
      return successResponse(
        res,
        `Đã mã hóa và lưu thẻ NFC mở cửa cho ${khuTro.TenKhu} thành công!`,
        this.sanitizeKhuTro(updated)
      );
    } catch (error) {
      next(error);
    }
  }

  // 8. [DELETE] /api/khu-tro/:maKhu
  async deleteKhuTro(req, res, next) {
    try {
      if (req.user.quyen !== 'ChuTro') {
        return errorResponse(res, 'Chỉ Chủ trọ mới có quyền xóa khu trọ!', 403);
      }

      const maKhu = Number(req.params.maKhu);
      const roomCount = await PhongTroModel.countByMaKhu(maKhu);
      if (roomCount > 0) {
        return errorResponse(
          res,
          `Khu trọ này đang có ${roomCount} phòng hoạt động, không thể xóa!`,
          400
        );
      }

      await KhuTroModel.delete(maKhu);
      return successResponse(res, 'Đã xóa khu trọ thành công!');
    } catch (error) {
      next(error);
    }
  }
}

const controller = new KhuTroController();

module.exports = {
  getKhuTroList: controller.getKhuTroList.bind(controller),
  getDanhSachQuanLy: controller.getDanhSachQuanLy.bind(controller),
  getKhuTroDetail: controller.getKhuTroDetail.bind(controller),
  createKhuTro: controller.createKhuTro.bind(controller),
  updateKhuTro: controller.updateKhuTro.bind(controller),
  updateMatKhauCua: controller.updateMatKhauCua.bind(controller),
  updateMaMoCua: controller.updateMaMoCua.bind(controller),
  deleteKhuTro: controller.deleteKhuTro.bind(controller),
};
````

## File: src/app/controllers/phongTro.controller.js
````javascript
// server/src/app/controllers/phongTro.controller.js
const KhuTroModel = require('../models/khuTro.model');
const PhongTroModel = require('../models/phongTro.model');
const ChiTietTienIchModel = require('../models/chiTietTienIch.model');
const AnhPhongModel = require('../models/anhPhong.model');
const TienIchModel = require('../models/tienIch.model');
const NguoiDungModel = require('../models/nguoiDung.model');
const PhiDichVuModel = require('../models/phiDichVu.model');

const { deleteImageFromCloudinary } = require('../config/cloudinary.config');
const { successResponse, errorResponse } = require('../../utils/response.util');
const { decryptAES } = require('../../utils/crypto.util');

class PhongTroController {
  // Hàm nội bộ: Giải mã SĐT an toàn
  safeDecryptPhone(encryptedPhone) {
    if (!encryptedPhone) return null;
    try {
      return decryptAES(encryptedPhone) || encryptedPhone;
    } catch {
      return encryptedPhone;
    }
  }

  // Hàm nội bộ: Chuẩn hóa trạng thái phòng để hiển thị trên Trang chủ
  resolveRoomStatusMeta(rawTrangThai) {
    const normalized = String(rawTrangThai || 'Trong')
      .trim()
      .toLowerCase();

    if (
      ['dangthue', 'đang thuê', 'dachothue', 'đã cho thuê'].includes(normalized)
    ) {
      return {
        TrangThaiPhong: 'DangThue',
        NhanTrangThai: 'Đã cho thuê',
        MauTrangThai: 'red',
        CoTheDatCoc: false,
        sortOrder: 3,
      };
    }

    if (
      ['dadatcoc', 'đã đặt cọc', 'danggiucho', 'đang giữ chỗ'].includes(
        normalized
      )
    ) {
      return {
        TrangThaiPhong: 'DaDatCoc',
        NhanTrangThai: 'Đang được cọc',
        MauTrangThai: 'orange',
        CoTheDatCoc: false,
        sortOrder: 2,
      };
    }

    if (['baotri', 'bảo trì', 'đang bảo trì'].includes(normalized)) {
      return {
        TrangThaiPhong: 'BaoTri',
        NhanTrangThai: 'Đang bảo trì',
        MauTrangThai: 'slate',
        CoTheDatCoc: false,
        sortOrder: 4,
      };
    }

    return {
      TrangThaiPhong: 'Trong',
      NhanTrangThai: 'Còn trống',
      MauTrangThai: 'green',
      CoTheDatCoc: true,
      sortOrder: 1,
    };
  }

  // Hàm nội bộ: Kiểm tra quyền sở hữu Khu trọ của Quản lý
  async checkKhuTroPermission(maKhu, user) {
    const khuTro = await KhuTroModel.getById(maKhu);
    if (!khuTro) {
      return {
        error: 'Không tìm thấy khu trọ này!',
        status: 404,
        khuTro: null,
      };
    }
    if (user.quyen === 'QuanLy' && Number(khuTro.MaND) !== Number(user.maND)) {
      return {
        error: 'Bạn chỉ có quyền thao tác trên khu trọ do mình quản lý!',
        status: 403,
        khuTro: null,
      };
    }
    return { error: null, status: 200, khuTro };
  }

  // Hàm nội bộ: Chuẩn hóa toàn bộ danh sách phòng cho trang Home (không dùng bảng TinDang)
  async buildHomeRoomList(
    rooms = [],
    khuList = [],
    tienIchList = null,
    quanLyList = null
  ) {
    if (!rooms || rooms.length === 0) return [];

    const roomIds = [...new Set(rooms.map((r) => Number(r.MaPhong)))];

    const [allImages, allChiTietTI, fetchedTienIch, fetchedQuanLy] =
      await Promise.all([
        AnhPhongModel.getByMaPhongList(roomIds).catch(() => []),
        ChiTietTienIchModel.getByMaPhongList(roomIds).catch(() => []),
        tienIchList
          ? Promise.resolve(tienIchList)
          : TienIchModel.getAll().catch(() => []),
        quanLyList
          ? Promise.resolve(quanLyList)
          : NguoiDungModel.getDanhSachQuanLy().catch(() => []),
      ]);

    const mapped = rooms.map((room) => {
      const khu = (khuList || []).find(
        (k) => Number(k.MaKhu) === Number(room.MaKhu)
      );
      const ql = khu
        ? (fetchedQuanLy || []).find(
            (u) => Number(u.MaND) === Number(khu.MaND)
          )
        : null;

      // Lấy toàn bộ ảnh thật của phòng từ bảng AnhPhong
      const roomImageObjs = (allImages || [])
        .filter((img) => Number(img.MaPhong) === Number(room.MaPhong) && img.DuongDan)
        .map((img) => ({
          MaAnh: Number(img.MaAnh),
          MaPhong: Number(img.MaPhong),
          DuongDan: String(img.DuongDan).trim(),
          AnhChinh: Number(img.AnhChinh) === 1 ? 1 : 0,
        }))
        .sort((a, b) => b.AnhChinh - a.AnhChinh || a.MaAnh - b.MaAnh);

      const mainImgObj =
        roomImageObjs.find((img) => img.AnhChinh === 1) || roomImageObjs[0];
      const mainImage = mainImgObj ? mainImgObj.DuongDan : null;

      const roomMaTIs = (allChiTietTI || [])
        .filter((ct) => Number(ct.MaPhong) === Number(room.MaPhong))
        .map((ct) => Number(ct.MaTI));

      const roomTienIch = (fetchedTienIch || []).filter((ti) =>
        roomMaTIs.includes(Number(ti.MaTI))
      );

      const tenQuanLy = ql
        ? ql.HoTen || ql.TenND || ql.HoVaTen || ql.TenDangNhap || 'Ban quản lý'
        : 'Ban quản lý';
      const sdtQuanLy = ql && ql.SDT ? this.safeDecryptPhone(ql.SDT) : null;

      const statusMeta = this.resolveRoomStatusMeta(room.TrangThai);
      const tenKhu = khu ? khu.TenKhu : '';
      const diaChi = khu ? khu.DiaChi : '';
      const moTaKhu = khu ? khu.MoTa || '' : '';

      return {
        MaTin: Number(room.MaPhong),
        MaPhong: Number(room.MaPhong),
        MaKhu: Number(room.MaKhu),
        MaND: khu ? Number(khu.MaND) : 0,
        TieuDe: `Phòng ${room.TenPhong}${tenKhu ? ` - ${tenKhu}` : ''}`,
        MoTa: moTaKhu,
        NgayDang: null,
        NgayHetHan: null,
        TrangThai: 'DangHienThi',
        TrangThaiPhong: statusMeta.TrangThaiPhong,
        NhanTrangThai: statusMeta.NhanTrangThai,
        MauTrangThai: statusMeta.MauTrangThai,
        CoTheDatCoc: statusMeta.CoTheDatCoc,
        TenPhong: room.TenPhong,
        TenKhu: tenKhu,
        DiaChi: diaChi,
        Gia: Number(room.Gia),
        DienTich: Number(room.DienTich),
        AnhDaiDien: mainImage,
        DanhSachAnh: roomImageObjs,
        AnhPhongList: roomImageObjs,
        DanhSachTienIch: roomTienIch,
        TienIch: roomTienIch,
        TenQuanLy: tenQuanLy,
        SDTQuanLy: sdtQuanLy,
        TenChuTro: tenQuanLy,
        SDTChuTro: sdtQuanLy || '',
        _sortOrder: statusMeta.sortOrder,
      };
    });

    // Sắp xếp ưu tiên: Còn trống -> Đang được cọc -> Đã cho thuê -> Bảo trì
    mapped.sort(
      (a, b) =>
        a._sortOrder - b._sortOrder ||
        a.MaKhu - b.MaKhu ||
        a.MaPhong - b.MaPhong
    );

    return mapped.map(({ _sortOrder, ...item }) => item);
  }

  // Hàm nội bộ: Lọc phòng theo query công khai (maKhu, mucGia, dienTich)
  filterPublicRooms(rooms = [], { maKhu, mucGia, dienTich } = {}) {
    return rooms.filter((room) => {
      if (maKhu && maKhu !== 'ALL' && Number(room.MaKhu) !== Number(maKhu)) {
        return false;
      }

      const gia = Number(room.Gia) || 0;
      if (mucGia === 'DUOI_25' && gia >= 2500000) return false;
      if (mucGia === 'TU_25_DEN_40' && (gia < 2500000 || gia > 4000000)) {
        return false;
      }
      if (mucGia === 'TREN_40' && gia <= 4000000) return false;

      const dt = Number(room.DienTich) || 0;
      if (dienTich === 'DUOI_20' && dt >= 20) return false;
      if (dienTich === 'TU_20_DEN_30' && (dt < 20 || dt > 30)) return false;
      if (dienTich === 'TREN_30' && dt <= 30) return false;

      return true;
    });
  }

  // 1. [GET] /api/phong-tro/tien-ich
  async getAllTienIch(req, res, next) {
    try {
      const list = await TienIchModel.getAll();
      return successResponse(res, 'Lấy danh sách tiện ích thành công!', list);
    } catch (error) {
      next(error);
    }
  }

  // 2. [GET] /api/phong-tro/phong
  async getPhongList(req, res, next) {
    try {
      const { quyen, maND } = req.user;
      const { maKhu, trangThai, keyword } = req.query;

      const allowedKhus =
        quyen === 'QuanLy'
          ? await KhuTroModel.getByMaND(maND)
          : await KhuTroModel.getAll();

      if (allowedKhus.length === 0) {
        return successResponse(res, 'Lấy danh sách phòng thành công!', []);
      }

      let targetMaKhuIds = allowedKhus.map((k) => k.MaKhu);
      if (maKhu) {
        const filterKhuId = Number(maKhu);
        if (!targetMaKhuIds.includes(filterKhuId)) {
          return errorResponse(
            res,
            'Bạn không có quyền xem phòng của khu trọ này!',
            403
          );
        }
        targetMaKhuIds = [filterKhuId];
      }

      const rooms = await PhongTroModel.getListByFilters({
        maKhuIds: targetMaKhuIds,
        trangThai,
        keyword,
      });

      if (rooms.length === 0) {
        return successResponse(res, 'Lấy danh sách phòng thành công!', []);
      }

      const roomIds = rooms.map((r) => r.MaPhong);

      const [allImages, allChiTietTI, allTienIch] = await Promise.all([
        PhongTroModel.getAnhByMaPhongList(roomIds),
        ChiTietTienIchModel.getByMaPhongList(roomIds),
        TienIchModel.getAll(),
      ]);

      const result = rooms.map((room) => {
        const khu = allowedKhus.find((k) => k.MaKhu === room.MaKhu);
        const roomImages = allImages.filter(
          (img) => Number(img.MaPhong) === Number(room.MaPhong)
        );
        const mainImgObj =
          roomImages.find((img) => Number(img.AnhChinh) === 1) || roomImages[0];
        const mainImage = mainImgObj ? mainImgObj.DuongDan : null;

        const roomMaTIs = allChiTietTI
          .filter((ct) => ct.MaPhong === room.MaPhong)
          .map((ct) => ct.MaTI);
        const roomTienIch = allTienIch.filter((ti) =>
          roomMaTIs.includes(ti.MaTI)
        );

        return {
          ...room,
          TenKhu: khu ? khu.TenKhu : '',
          DiaChi: khu ? khu.DiaChi : '',
          MaQuanLyKhu: khu ? khu.MaND : 0,
          AnhDaiDien: mainImage,
          DanhSachAnh: roomImages,
          TienIch: roomTienIch,
        };
      });

      return successResponse(res, 'Lấy danh sách phòng thành công!', result);
    } catch (error) {
      next(error);
    }
  }

  // 3. [GET] /api/phong-tro/phong/:maPhong
  async getPhongDetail(req, res, next) {
    try {
      const maPhong = Number(req.params.maPhong);

      const room = await PhongTroModel.getById(maPhong);
      if (!room) {
        return errorResponse(res, 'Không tìm thấy phòng trọ này!', 404);
      }

      const { error, status, khuTro } = await this.checkKhuTroPermission(
        room.MaKhu,
        req.user
      );
      if (error) return errorResponse(res, error, status);

      const [images, chiTietTI, allTienIch] = await Promise.all([
        AnhPhongModel.getByMaPhong(maPhong),
        ChiTietTienIchModel.getByMaPhong(maPhong),
        TienIchModel.getAll(),
      ]);

      const maTIList = chiTietTI.map((ct) => ct.MaTI);
      const roomTienIch = allTienIch.filter((ti) => maTIList.includes(ti.MaTI));

      return successResponse(res, 'Lấy chi tiết phòng thành công!', {
        ...room,
        TenKhu: khuTro.TenKhu,
        DiaChi: khuTro.DiaChi,
        MaQuanLyKhu: khuTro.MaND,
        DanhSachAnh: images,
        TienIch: roomTienIch,
      });
    } catch (error) {
      next(error);
    }
  }

  // 4. [POST] /api/phong-tro/phong
  async createPhong(req, res, next) {
    try {
      const {
        MaKhu,
        TenPhong,
        DienTich,
        Gia,
        TrangThai,
        TienIchIds,
        MainImageIndex,
      } = req.body;
      if (!MaKhu || !TenPhong || !DienTich || !Gia) {
        return errorResponse(
          res,
          'Vui lòng nhập đầy đủ thông tin phòng trọ!',
          400
        );
      }

      const maKhuNum = Number(MaKhu);
      const { error, status } = await this.checkKhuTroPermission(
        maKhuNum,
        req.user
      );
      if (error) return errorResponse(res, error, status);

      const isDup = await PhongTroModel.checkDuplicateTenPhong(
        maKhuNum,
        TenPhong
      );
      if (isDup) {
        return errorResponse(
          res,
          `Phòng "${TenPhong}" đã tồn tại trong khu trọ này!`,
          400
        );
      }

      const newMaPhong = await PhongTroModel.create({
        MaKhu: maKhuNum,
        TenPhong: TenPhong.trim(),
        DienTich: Number(DienTich),
        Gia: Number(Gia),
        TrangThai: TrangThai || 'Trong',
      });

      const parsedTienIchIds = TienIchIds ? JSON.parse(TienIchIds) : [];
      if (Array.isArray(parsedTienIchIds) && parsedTienIchIds.length > 0) {
        for (const maTI of parsedTienIchIds) {
          await ChiTietTienIchModel.create(newMaPhong, Number(maTI));
        }
      }

      const files = req.files || [];
      const mainIdx = Number(MainImageIndex || 0);
      for (let i = 0; i < files.length; i++) {
        await AnhPhongModel.create({
          MaPhong: newMaPhong,
          DuongDan: files[i].path,
          AnhChinh: i === mainIdx ? 1 : 0,
        });
      }

      const createdRoom = await PhongTroModel.getById(newMaPhong);
      return successResponse(
        res,
        'Thêm phòng trọ mới thành công!',
        createdRoom,
        201
      );
    } catch (error) {
      next(error);
    }
  }

  // 5. [PUT] /api/phong-tro/phong/:maPhong
  async updatePhong(req, res, next) {
    try {
      const maPhong = Number(req.params.maPhong);
      const currentRoom = await PhongTroModel.getById(maPhong);
      if (!currentRoom) {
        return errorResponse(res, 'Không tìm thấy phòng trọ!', 404);
      }

      const permCurrent = await this.checkKhuTroPermission(
        currentRoom.MaKhu,
        req.user
      );
      if (permCurrent.error) {
        return errorResponse(res, permCurrent.error, permCurrent.status);
      }

      const targetMaKhu = Number(req.body.MaKhu || currentRoom.MaKhu);
      const permTarget = await this.checkKhuTroPermission(
        targetMaKhu,
        req.user
      );
      if (permTarget.error) {
        return errorResponse(res, permTarget.error, permTarget.status);
      }

      const {
        TenPhong,
        DienTich,
        Gia,
        TrangThai,
        TienIchIds,
        DeletedMaAnhs,
        MainMaAnh,
        NewMainIndex,
      } = req.body;
      if (!TenPhong || !DienTich || !Gia) {
        return errorResponse(
          res,
          'Vui lòng nhập đầy đủ tên phòng, diện tích và giá thuê!',
          400
        );
      }

      const isDup = await PhongTroModel.checkDuplicateTenPhong(
        targetMaKhu,
        TenPhong,
        maPhong
      );
      if (isDup) {
        return errorResponse(
          res,
          `Tên phòng "${TenPhong}" đã tồn tại trong khu trọ này!`,
          400
        );
      }

      await PhongTroModel.update(maPhong, {
        MaKhu: targetMaKhu,
        TenPhong: TenPhong.trim(),
        DienTich: Number(DienTich),
        Gia: Number(Gia),
        TrangThai: TrangThai || currentRoom.TrangThai,
      });

      await ChiTietTienIchModel.deleteByMaPhong(maPhong);
      const parsedTienIchIds = TienIchIds ? JSON.parse(TienIchIds) : [];
      if (Array.isArray(parsedTienIchIds) && parsedTienIchIds.length > 0) {
        for (const maTI of parsedTienIchIds) {
          await ChiTietTienIchModel.create(maPhong, Number(maTI));
        }
      }

      const parsedDeletedIds = DeletedMaAnhs ? JSON.parse(DeletedMaAnhs) : [];
      if (Array.isArray(parsedDeletedIds) && parsedDeletedIds.length > 0) {
        for (const idAnh of parsedDeletedIds) {
          const imgRecord = await AnhPhongModel.getById(Number(idAnh));
          if (imgRecord && Number(imgRecord.MaPhong) === maPhong) {
            await deleteImageFromCloudinary(imgRecord.DuongDan);
            await AnhPhongModel.deleteById(Number(idAnh));
          }
        }
      }

      const files = req.files || [];
      const insertedMaAnhs = [];
      for (const file of files) {
        const newMaAnh = await AnhPhongModel.create({
          MaPhong: maPhong,
          DuongDan: file.path,
          AnhChinh: 0,
        });
        insertedMaAnhs.push(newMaAnh);
      }

      await AnhPhongModel.resetMainImageByRoom(maPhong);

      if (MainMaAnh && Number(MainMaAnh) > 0) {
        await AnhPhongModel.setMainImage(Number(MainMaAnh), maPhong);
      } else if (
        NewMainIndex !== undefined &&
        Number(NewMainIndex) >= 0 &&
        insertedMaAnhs[Number(NewMainIndex)]
      ) {
        await AnhPhongModel.setMainImage(
          insertedMaAnhs[Number(NewMainIndex)],
          maPhong
        );
      } else {
        const remainImgs = await AnhPhongModel.getByMaPhong(maPhong);
        if (remainImgs.length > 0) {
          await AnhPhongModel.setMainImage(remainImgs[0].MaAnh, maPhong);
        }
      }

      const updatedRoom = await PhongTroModel.getById(maPhong);
      return successResponse(
        res,
        'Cập nhật phòng trọ thành công!',
        updatedRoom
      );
    } catch (error) {
      next(error);
    }
  }

  // 6. [DELETE] /api/phong-tro/phong/:maPhong
  async deletePhong(req, res, next) {
    try {
      const maPhong = Number(req.params.maPhong);
      const room = await PhongTroModel.getById(maPhong);
      if (!room) {
        return errorResponse(res, 'Phòng không tồn tại!', 404);
      }

      const { error, status } = await this.checkKhuTroPermission(
        room.MaKhu,
        req.user
      );
      if (error) return errorResponse(res, error, status);

      if (room.TrangThai === 'DangThue') {
        return errorResponse(
          res,
          'Không thể xóa phòng đang có khách thuê!',
          400
        );
      }

      const roomImages = await AnhPhongModel.getByMaPhong(maPhong);

      await ChiTietTienIchModel.deleteByMaPhong(maPhong);
      await AnhPhongModel.deleteByMaPhong(maPhong);

      try {
        await PhongTroModel.delete(maPhong);
      } catch (dbErr) {
        return errorResponse(
          res,
          'Phòng này đã có lịch sử Hợp đồng hoặc Điện nước nên không thể xóa! Vui lòng chuyển trạng thái sang Bảo trì.',
          400
        );
      }

      if (roomImages.length > 0) {
        await Promise.all(
          roomImages.map((img) => deleteImageFromCloudinary(img.DuongDan))
        );
      }

      return successResponse(
        res,
        'Đã xóa phòng trọ và hình ảnh trên Cloud thành công!'
      );
    } catch (error) {
      next(error);
    }
  }

  // 7. [GET] /api/phong-tro/public/home-init
  async getPublicHomeInit(req, res, next) {
    try {
      const [khuList, tienIchList, quanLyList] = await Promise.all([
        KhuTroModel.getAll(),
        TienIchModel.getAll(),
        NguoiDungModel.getDanhSachQuanLy(),
      ]);

      const maKhuIds = khuList.map((k) => k.MaKhu);
      const allRooms =
        maKhuIds.length > 0 ? await PhongTroModel.getByMaKhuIds(maKhuIds) : [];

      // Chỉ trả về thông tin công khai của cơ sở (ẩn MatKhau và MaMoCua)
      const formattedKhuTro = khuList.map((khu) => {
        const ql = quanLyList.find((u) => Number(u.MaND) === Number(khu.MaND));
        const roomsInKhu = allRooms.filter((r) => r.MaKhu === khu.MaKhu);
        const soPhongTrong = roomsInKhu.filter(
          (r) => r.TrangThai === 'Trong'
        ).length;

        return {
          MaKhu: khu.MaKhu,
          MaND: khu.MaND,
          TenKhu: khu.TenKhu,
          DiaChi: khu.DiaChi,
          MoTa: khu.MoTa || '',
          TenQuanLy: ql ? ql.HoTen : 'Chủ trọ',
          SDTQuanLy: ql && ql.SDT ? this.safeDecryptPhone(ql.SDT) : null,
          TongSoPhong: roomsInKhu.length,
          SoPhongTrong: soPhongTrong,
        };
      });

      const thongKe = {
        TongSoKhu: khuList.length,
        TongSoPhong: allRooms.length,
        SoPhongTrong: allRooms.filter((r) => r.TrangThai === 'Trong').length,
      };

      return successResponse(
        res,
        'Lấy dữ liệu khởi tạo trang Home thành công!',
        {
          thongKe,
          khuTroList: formattedKhuTro,
          tienIchList,
        }
      );
    } catch (error) {
      next(error);
    }
  }

  // 8. [GET] /api/phong-tro/public/phong
  async getPublicPhongList(req, res, next) {
    try {
      const { maKhu, mucGia, dienTich } = req.query;

      const allKhus = await KhuTroModel.getAll();
      const maKhuIds = allKhus.map((k) => k.MaKhu);
      const allRooms =
        maKhuIds.length > 0 ? await PhongTroModel.getByMaKhuIds(maKhuIds) : [];

      const filteredRooms = this.filterPublicRooms(allRooms, {
        maKhu,
        mucGia,
        dienTich,
      });

      const result = await this.buildHomeRoomList(filteredRooms, allKhus);

      return successResponse(
        res,
        'Lấy danh sách phòng trang chủ thành công!',
        result
      );
    } catch (error) {
      next(error);
    }
  }

  // 9. [GET] /api/phong-tro/public/phong/:maPhong
  async getPublicPhongDetail(req, res, next) {
    try {
      const maPhong = Number(req.params.maPhong);

      const room = await PhongTroModel.getById(maPhong);
      if (!room) {
        return errorResponse(res, 'Không tìm thấy phòng trọ này!', 404);
      }

      const [khuTro, images, chiTietTI, allTienIch] = await Promise.all([
        KhuTroModel.getById(room.MaKhu),
        PhongTroModel.getAnhByMaPhongList([maPhong]),
        ChiTietTienIchModel.getByMaPhong(maPhong),
        TienIchModel.getAll(),
      ]);

      const ql = khuTro ? await NguoiDungModel.findById(khuTro.MaND) : null;
      const maTIList = chiTietTI.map((ct) => ct.MaTI);
      const roomTienIch = allTienIch.filter((ti) => maTIList.includes(ti.MaTI));
      const mainImgObj =
        images.find((img) => Number(img.AnhChinh) === 1) || images[0];
      const statusMeta = this.resolveRoomStatusMeta(room.TrangThai);

      return successResponse(res, 'Lấy chi tiết phòng thành công!', {
        ...room,
        MaTin: Number(room.MaPhong),
        TrangThai: 'DangHienThi',
        TrangThaiPhong: statusMeta.TrangThaiPhong,
        NhanTrangThai: statusMeta.NhanTrangThai,
        MauTrangThai: statusMeta.MauTrangThai,
        CoTheDatCoc: statusMeta.CoTheDatCoc,
        TenKhu: khuTro ? khuTro.TenKhu : '',
        DiaChi: khuTro ? khuTro.DiaChi : '',
        MoTaKhu: khuTro ? khuTro.MoTa : '',
        TenNguoiLienHe: ql ? ql.HoTen : 'Ban quản lý',
        SDTLienHe: ql && ql.SDT ? this.safeDecryptPhone(ql.SDT) : null,
        EmailLienHe: ql ? ql.Email : null,
        AnhDaiDien: mainImgObj ? mainImgObj.DuongDan : null,
        DanhSachAnh: images,
        AnhPhongList: images,
        TienIch: roomTienIch,
        DanhSachTienIch: roomTienIch,
      });
    } catch (error) {
      next(error);
    }
  }

  // 10. [GET] /api/phong-tro/public/tin-dang
  async getPublicTinDangHome(req, res, next) {
    return this.getPublicPhongList(req, res, next);
  }

  // 11. [GET] /api/phong-tro/public/home-data
  async getHomeData(req, res, next) {
    try {
      const [
        khuList,
        tienIchList,
        phiDichVuRows,
        giaDienNuocRow,
        quanLyList,
      ] = await Promise.all([
        KhuTroModel.getAll().catch(() => []),
        TienIchModel.getAll().catch(() => []),
        PhiDichVuModel.getAll().catch(() => []),
        PhongTroModel.getLatestGiaDienNuoc().catch(() => null),
        NguoiDungModel.getDanhSachQuanLy().catch(() => []),
      ]);

      const maKhuIds = khuList.map((k) => k.MaKhu);
      const allRooms =
        maKhuIds.length > 0 ? await PhongTroModel.getByMaKhuIds(maKhuIds) : [];

      const khuTro = khuList.map((khu) => {
        const ql = (quanLyList || []).find(
          (u) => Number(u.MaND) === Number(khu.MaND)
        );
        const roomsInKhu = allRooms.filter(
          (r) => Number(r.MaKhu) === Number(khu.MaKhu)
        );
        const soPhongTrong = roomsInKhu.filter(
          (r) => r.TrangThai === 'Trong'
        ).length;
        const sdtQuanLy = ql && ql.SDT ? this.safeDecryptPhone(ql.SDT) : null;
        const tenQuanLy = ql
          ? ql.HoTen || ql.TenND || ql.HoVaTen || ql.TenDangNhap || 'Ban quản lý'
          : 'Ban quản lý';

        return {
          MaKhu: khu.MaKhu,
          MaND: khu.MaND,
          TenKhu: khu.TenKhu,
          DiaChi: khu.DiaChi,
          MoTa: khu.MoTa || '',
          TenQuanLy: tenQuanLy,
          SDTQuanLy: sdtQuanLy,
          TongSoPhong: roomsInKhu.length,
          SoPhongTrong: soPhongTrong,
        };
      });

      const tinDang = await this.buildHomeRoomList(
        allRooms,
        khuList,
        tienIchList,
        quanLyList
      );

      const phiDichVu = (phiDichVuRows || []).map((dv) => ({
        MaDV: dv.MaDV,
        TenDV: dv.TenDV,
        DonGia: Number(dv.DonGia),
        DonViTinh: dv.DonViTinh || '',
        MoTa: dv.MoTa || '',
      }));

      const giaDienNuoc = giaDienNuocRow
        ? {
            MaGia: giaDienNuocRow.MaGia,
            GiaDien: Number(giaDienNuocRow.GiaDien),
            GiaNuoc: Number(giaDienNuocRow.GiaNuoc),
            NgayApDung: giaDienNuocRow.NgayApDung,
          }
        : {
            MaGia: 1,
            GiaDien: 3500,
            GiaNuoc: 15000,
            NgayApDung: new Date().toISOString().split('T')[0],
          };

      return successResponse(res, 'Lấy dữ liệu trang chủ thành công!', {
        tinDang,
        phongList: tinDang,
        tienIch: tienIchList,
        phiDichVu,
        khuTro,
        giaDienNuoc,
      });
    } catch (error) {
      next(error);
    }
  }
}

const controller = new PhongTroController();

module.exports = {
  getAllTienIch: controller.getAllTienIch.bind(controller),
  getPhongList: controller.getPhongList.bind(controller),
  getPhongDetail: controller.getPhongDetail.bind(controller),
  createPhong: controller.createPhong.bind(controller),
  updatePhong: controller.updatePhong.bind(controller),
  deletePhong: controller.deletePhong.bind(controller),
  getPublicHomeInit: controller.getPublicHomeInit.bind(controller),
  getPublicPhongList: controller.getPublicPhongList.bind(controller),
  getPublicPhongDetail: controller.getPublicPhongDetail.bind(controller),
  getPublicTinDangHome: controller.getPublicTinDangHome.bind(controller),
  getHomeData: controller.getHomeData.bind(controller),
};
````

## File: src/app/controllers/tamTru.controller.js
````javascript
// server/src/app/controllers/tamTru.controller.js
const TamTruModel = require('../models/tamTru.model');
const HopDongModel = require('../models/hopDong.model');
const { emitThongBaoMoi } = require('../../services/socket.service');
const {
  safeDecrypt,
  getTodayVN,
  isValidDateStr,
  isMemberMovedOut,
  vuotQua24Thang,
  isTamTruConHieuLuc,
  isTamTruDaHuy,
  computeTamTruDerived,
} = require('../../utils/tamTru.util');

const extractAuthUser = (req) => ({
  maND: Number(req.user?.maND ?? req.user?.MaND ?? 0),
  quyen: req.user?.quyen ?? req.user?.Quyen ?? '',
});

const getPriorityRank = (item) => {
  if (item.CanHuyTamTru) return 0;
  if (item.TamTru === 'DangCho') return 1;
  if (
    item.HopDongDangHieuLuc &&
    (item.TamTru === 'ChuaDangKy' || item.DaHetHanTamTru || item.CanCapNhatChuHo)
  ) {
    return 2;
  }
  if (item.SapHetHanTamTru) return 3;
  if (!item.DaChuyenTiep && isTamTruConHieuLuc(item.TamTru)) return 4;
  return 5;
};

const TamTruController = {
  // 1. [GET] /api/tam-tru/cua-toi (Người thuê xem trạng thái tạm trú của mình)
  getCuaToi: async (req, res) => {
    try {
      const { maND } = extractAuthUser(req);
      if (!maND) {
        return res.status(401).json({
          success: false,
          message: 'Vui lòng đăng nhập để xem thông tin tạm trú.',
        });
      }

      await HopDongModel.dongBoHopDongQuaHan();
      const todayVN = getTodayVN();

      const [rows, chuTro] = await Promise.all([
        TamTruModel.getCuaNguoiThue(maND),
        TamTruModel.getThongTinChuTro(),
      ]);

      const danhSach = rows.map((row) => ({
        ...row,
        CoTamTruKyTruoc: Boolean(row.CoTamTruKyTruoc),
        DaDoiDaiDien: Boolean(row.DaDoiDaiDien),
        SDTQuanLy: safeDecrypt(row.SDTQuanLy),
        ...computeTamTruDerived(row, todayVN),
      }));

      // Chỉ trả CCCD / SĐT Chủ trọ khi khách thực sự có HĐ đang hiệu lực cần khai báo hoặc gia hạn VNeID
      const canHienThongTinChuTro = danhSach.some(
        (item) =>
          item.HopDongDangHieuLuc &&
          !item.DaChuyenTiep &&
          (item.TamTru === 'ChuaDangKy' ||
            item.TamTru === 'DangCho' ||
            item.CanGiaHanTamTru ||
            item.CanCapNhatChuHo)
      );

      const thongTinChuTro =
        canHienThongTinChuTro && chuTro
          ? {
              MaND: chuTro.MaND,
              HoTen: chuTro.HoTen,
              CCCD: safeDecrypt(chuTro.CCCD),
              SDT: safeDecrypt(chuTro.SDT),
            }
          : null;

      return res.status(200).json({
        success: true,
        data: {
          danhSach,
          thongTinChuTro,
        },
      });
    } catch (error) {
      console.error('Lỗi getCuaToi tạm trú:', error);
      return res.status(500).json({
        success: false,
        message: 'Lỗi máy chủ khi tải thông tin tạm trú.',
      });
    }
  },

  // 2. [POST] /api/tam-tru/chon-hinh-thuc (Người thuê chọn Tự làm hoặc Nhờ chủ trọ làm giúp / Gia hạn)
  chonHinhThuc: async (req, res) => {
    try {
      const { maND } = extractAuthUser(req);
      const maHDT = Number(req.body?.maHDT);
      const { hinhThuc } = req.body || {};

      if (!Number.isInteger(maHDT) || maHDT <= 0 || !['TuLam', 'ChuTroLamGiup'].includes(hinhThuc)) {
        return res.status(400).json({
          success: false,
          message: 'Vui lòng chọn hợp đồng và hình thức khai báo hợp lệ.',
        });
      }

      const record = await TamTruModel.getOne(maHDT, maND);
      if (!record) {
        return res.status(404).json({
          success: false,
          message: 'Không tìm thấy thông tin cư trú của bạn trong hợp đồng này.',
        });
      }

      const todayVN = getTodayVN();
      const derived = computeTamTruDerived(record, todayVN);

      if (!derived.HopDongDangHieuLuc) {
        return res.status(400).json({
          success: false,
          message: 'Hợp đồng không còn hiệu lực hoặc bạn đã chuyển đi.',
        });
      }

      if (derived.DaChuyenTiep) {
        return res.status(400).json({
          success: false,
          message: `Hợp đồng này đã được nối tiếp sang HĐ #${record.MaHDTKeTiep}. Vui lòng thao tác trên hợp đồng mới.`,
        });
      }

      // Chặn nếu đã có tạm trú và vẫn còn hạn > 30 ngày
      if (isTamTruConHieuLuc(record.TamTru) && !derived.CanGiaHanTamTru) {
        return res.status(400).json({
          success: false,
          message: 'Tạm trú của bạn vẫn đang còn hiệu lực (chỉ hỗ trợ yêu cầu gia hạn khi còn từ 30 ngày trở xuống).',
        });
      }

      // Chống spam bấm lặp lại đúng hình thức đang chờ duyệt
      if (record.TamTru === 'DangCho' && record.HinhThucTamTru === hinhThuc) {
        return res.status(409).json({
          success: false,
          message: 'Bạn đã gửi yêu cầu theo hình thức này rồi, vui lòng chờ Chủ trọ / Quản lý xử lý.',
        });
      }

      // Kiểm tra hồ sơ nhân khẩu trước khi nhờ Chủ trọ khai báo hộ trên VNeID
      if (hinhThuc === 'ChuTroLamGiup') {
        const cccd = safeDecrypt(record.CCCD).trim();
        const diaChi = safeDecrypt(record.DiaChiThuongTru).trim();
        if (!cccd || !diaChi) {
          return res.status(400).json({
            success: false,
            message:
              'Hồ sơ cá nhân của bạn chưa đủ số CCCD hoặc Địa chỉ thường trú. Vui lòng cập nhật trong mục Hồ sơ cá nhân trước khi nhờ Chủ trọ khai báo hộ!',
          });
        }
      }

      const laYeuCauGiaHan = Boolean(
        derived.CanGiaHanTamTru || record.CoTamTruKyTruoc
      );

      await TamTruModel.chonHinhThuc(maHDT, maND, hinhThuc);

      // Gửi thông báo realtime cho Quản lý khu & Chủ trọ
      try {
        const chuTro = await TamTruModel.getThongTinChuTro();
        const dsNguoiNhan = [record.MaQuanLyKhu, chuTro?.MaND].filter(Boolean);
        const nhanHanhDong = laYeuCauGiaHan ? 'gia hạn tạm trú' : 'tạm trú';

        const tieuDe =
          hinhThuc === 'ChuTroLamGiup'
            ? `[Tạm trú] ${record.HoTen} (${record.TenPhong}) yêu cầu làm giúp ${nhanHanhDong}`
            : `[Tạm trú] ${record.HoTen} (${record.TenPhong}) đăng ký tự làm ${nhanHanhDong} trên VNeID`;

        const noiDung =
          hinhThuc === 'ChuTroLamGiup'
            ? `Khách thuê ${record.HoTen} tại phòng ${record.TenPhong} (${record.TenKhu}, HĐ #${maHDT}) vừa gửi yêu cầu nhờ Chủ trọ/Quản lý khai báo ${nhanHanhDong} giúp trên VNeID.`
            : `Khách thuê ${record.HoTen} tại phòng ${record.TenPhong} (${record.TenKhu}, HĐ #${maHDT}) đã chọn tự khai báo ${nhanHanhDong} trên ứng dụng VNeID. Vui lòng chú ý xác nhận trên VNeID khi có thông báo.`;

        const notiRes = await TamTruModel.taoThongBaoTuDong({
          ndGui: maND,
          dsNdNhan: dsNguoiNhan,
          tieuDe,
          noiDung,
        });
        if (notiRes) {
          emitThongBaoMoi(notiRes.dsNguoiNhan, notiRes.thongBao);
        }
      } catch (notiErr) {
        console.error('Lỗi gửi thông báo chọn hình thức tạm trú:', notiErr.message);
      }

      return res.status(200).json({
        success: true,
        message:
          hinhThuc === 'ChuTroLamGiup'
            ? 'Đã gửi yêu cầu làm giúp tạm trú tới Chủ trọ / Quản lý!'
            : 'Đã chuyển sang trạng thái Chờ tạm trú. Bạn có thể dùng thông tin bên dưới để khai báo trên VNeID!',
      });
    } catch (error) {
      console.error('Lỗi chonHinhThuc:', error);
      return res.status(500).json({
        success: false,
        message: 'Lỗi máy chủ khi cập nhật hình thức tạm trú.',
      });
    }
  },

  // 3. [GET] /api/tam-tru/danh-sach (Chủ trọ / Quản lý xem & lọc)
  getDanhSachQuanLy: async (req, res) => {
    try {
      const { maND, quyen } = extractAuthUser(req);
      if (!['ChuTro', 'QuanLy'].includes(quyen)) {
        return res.status(403).json({
          success: false,
          message: 'Bạn không có quyền truy cập quản lý tạm trú.',
        });
      }

      await HopDongModel.dongBoHopDongQuaHan();
      const todayVN = getTodayVN();
      const { maKhu = '', trangThai = '', keyword = '' } = req.query;

      const [rows, khuTroList] = await Promise.all([
        TamTruModel.getDanhSachQuanLy({ maND, quyen, maKhu }),
        TamTruModel.getKhuTroByRole(maND, quyen),
      ]);

      // 1. Giải mã & tính cờ trạng thái trên toàn bộ tập thuộc quyền + maKhu
      const fullList = rows
        .map((row) => ({
          ...row,
          CoTamTruKyTruoc: Boolean(row.CoTamTruKyTruoc),
          DaDoiDaiDien: Boolean(row.DaDoiDaiDien),
          CCCD: safeDecrypt(row.CCCD),
          SDT: safeDecrypt(row.SDT),
          NoiCap: safeDecrypt(row.NoiCap),
          DiaChiThuongTru: safeDecrypt(row.DiaChiThuongTru),
          ...computeTamTruDerived(row, todayVN),
        }))
        .sort((a, b) => {
          const rankDiff = getPriorityRank(a) - getPriorityRank(b);
          if (rankDiff !== 0) return rankDiff;
          return Number(b.MaHDT) - Number(a.MaHDT);
        });

      // 2. Tính thống kê TRƯỚC khi áp dụng lọc trangThai & keyword để các tab không bị nhảy về 0
      const thongKe = {
        tong: fullList.length,
        canHuy: fullList.filter((i) => i.CanHuyTamTru).length,
        dangCho: fullList.filter((i) => !i.DaChuyenTiep && i.TamTru === 'DangCho').length,
        chuaDangKy: fullList.filter(
          (i) => !i.DaChuyenTiep && i.HopDongDangHieuLuc && i.TamTru === 'ChuaDangKy'
        ).length,
        daDangKy: fullList.filter(
          (i) =>
            !i.DaChuyenTiep &&
            isTamTruConHieuLuc(i.TamTru) &&
            !i.CanHuyTamTru &&
            !i.DaHetHanTamTru
        ).length,
        sapHetHan: fullList.filter((i) => i.SapHetHanTamTru).length,
        hetHan: fullList.filter(
          (i) => !i.DaChuyenTiep && (i.DaHetHanTamTru || i.TamTru === 'HetHan')
        ).length,
        daChuyenTiep: fullList.filter((i) => i.DaChuyenTiep).length,
        daHuy: fullList.filter((i) => isTamTruDaHuy(i.TamTru)).length,
      };

      // 3. Áp dụng lọc theo trangThai & keyword
      let danhSach = fullList;

      if (trangThai) {
        if (trangThai === 'CanHuy') {
          danhSach = danhSach.filter((i) => i.CanHuyTamTru);
        } else if (trangThai === 'SapHetHan') {
          danhSach = danhSach.filter((i) => i.SapHetHanTamTru);
        } else if (trangThai === 'HetHan') {
          danhSach = danhSach.filter(
            (i) => !i.DaChuyenTiep && (i.DaHetHanTamTru || i.TamTru === 'HetHan')
          );
        } else if (trangThai === 'DaChuyenTiep') {
          danhSach = danhSach.filter((i) => i.DaChuyenTiep);
        } else if (trangThai === 'DaDangKy') {
          danhSach = danhSach.filter(
            (i) =>
              !i.DaChuyenTiep &&
              isTamTruConHieuLuc(i.TamTru) &&
              !i.CanHuyTamTru &&
              !i.DaHetHanTamTru
          );
        } else if (trangThai === 'DaHuy') {
          danhSach = danhSach.filter((i) => isTamTruDaHuy(i.TamTru));
        } else {
          danhSach = danhSach.filter(
            (i) => !i.DaChuyenTiep && i.TamTru === trangThai
          );
        }
      }

      if (keyword && String(keyword).trim()) {
        const kw = String(keyword).trim().toLowerCase();
        danhSach = danhSach.filter(
          (item) =>
            String(item.MaHDT).includes(kw) ||
            (item.HoTen || '').toLowerCase().includes(kw) ||
            (item.TenPhong || '').toLowerCase().includes(kw) ||
            (item.CCCD || '').toLowerCase().includes(kw) ||
            (item.SDT || '').toLowerCase().includes(kw) ||
            (item.TenKhu || '').toLowerCase().includes(kw)
        );
      }

      return res.status(200).json({
        success: true,
        data: {
          danhSach,
          khuTroList,
          thongKe,
        },
      });
    } catch (error) {
      console.error('Lỗi getDanhSachQuanLy tạm trú:', error);
      return res.status(500).json({
        success: false,
        message: 'Lỗi máy chủ khi tải danh sách tạm trú.',
      });
    }
  },

  // 4. [PATCH] /api/tam-tru/xac-nhan (Chủ trọ / Quản lý xác nhận đã xong tạm trú / gia hạn + thời hạn)
  xacNhanDaTamTru: async (req, res) => {
    try {
      const { maND: currentMaND, quyen } = extractAuthUser(req);
      if (!['ChuTro', 'QuanLy'].includes(quyen)) {
        return res.status(403).json({
          success: false,
          message: 'Bạn không có quyền xác nhận tạm trú.',
        });
      }

      const maHDT = Number(req.body?.maHDT);
      const maND = Number(req.body?.maND);
      const { ngayBDTamTru, ngayKTTamTru, hinhThuc } = req.body || {};

      if (!Number.isInteger(maHDT) || !Number.isInteger(maND) || !ngayBDTamTru || !ngayKTTamTru) {
        return res.status(400).json({
          success: false,
          message: 'Vui lòng nhập đầy đủ thông tin, ngày bắt đầu và ngày kết thúc tạm trú.',
        });
      }

      if (!isValidDateStr(ngayBDTamTru) || !isValidDateStr(ngayKTTamTru)) {
        return res.status(400).json({
          success: false,
          message: 'Định dạng ngày tạm trú không hợp lệ (YYYY-MM-DD).',
        });
      }

      if (ngayKTTamTru <= ngayBDTamTru) {
        return res.status(400).json({
          success: false,
          message: 'Ngày hết hạn tạm trú phải lớn hơn ngày bắt đầu.',
        });
      }

      if (vuotQua24Thang(ngayBDTamTru, ngayKTTamTru)) {
        return res.status(400).json({
          success: false,
          message: 'Thời hạn đăng ký/gia hạn tạm trú tối đa là 24 tháng (2 năm) theo Luật Cư trú 2020.',
        });
      }

      const todayVN = getTodayVN();
      if (ngayKTTamTru < todayVN) {
        return res.status(400).json({
          success: false,
          message: 'Ngày hết hạn tạm trú không được nhỏ hơn ngày hiện tại.',
        });
      }

      const record = await TamTruModel.getOne(maHDT, maND);
      if (!record) {
        return res.status(404).json({
          success: false,
          message: 'Không tìm thấy bản ghi tạm trú này.',
        });
      }

      if (quyen !== 'ChuTro' && Number(record.MaQuanLyKhu) !== currentMaND) {
        return res.status(403).json({
          success: false,
          message: 'Bạn không có quyền thao tác với khu trọ khác.',
        });
      }

      const derived = computeTamTruDerived(record, todayVN);
      if (!derived.HopDongDangHieuLuc) {
        return res.status(400).json({
          success: false,
          message: 'Không thể xác nhận tạm trú cho hợp đồng đã kết thúc hoặc khách đã chuyển đi.',
        });
      }

      if (derived.DaChuyenTiep) {
        return res.status(400).json({
          success: false,
          message: `Hợp đồng này đã được nối tiếp sang HĐ #${record.MaHDTKeTiep}. Vui lòng xác nhận trên hợp đồng mới.`,
        });
      }

      const mocSomNhat =
        record.NgayKyHopDong && record.NgayKyHopDong < record.NgayBDHopDong
          ? record.NgayKyHopDong
          : record.NgayBDHopDong;
      if (mocSomNhat && ngayBDTamTru < mocSomNhat) {
        return res.status(400).json({
          success: false,
          message: `Ngày bắt đầu tạm trú (${ngayBDTamTru}) không được sớm hơn ngày ký/bắt đầu hợp đồng (${mocSomNhat}).`,
        });
      }

      const laGiaHan = Boolean(
        record.CoTamTruKyTruoc ||
          isTamTruConHieuLuc(record.TamTru) ||
          record.TamTru === 'HetHan'
      );

      await TamTruModel.xacNhanDaTamTru(
        maHDT,
        maND,
        ngayBDTamTru,
        ngayKTTamTru,
        hinhThuc || null,
        laGiaHan
      );

      // Thông báo cho người thuê biết đã hoàn tất
      try {
        const nhan = laGiaHan ? 'gia hạn tạm trú' : 'đăng ký tạm trú';
        const notiRes = await TamTruModel.taoThongBaoTuDong({
          ndGui: currentMaND,
          dsNdNhan: [maND],
          tieuDe: `[Tạm trú] Đã hoàn tất ${nhan} phòng ${record.TenPhong}`,
          noiDung: `Hồ sơ ${nhan} của bạn tại phòng ${record.TenPhong} (${record.TenKhu}, HĐ #${maHDT}) đã được xác nhận thành công, có hiệu lực từ ${ngayBDTamTru} đến ${ngayKTTamTru}.`,
        });
        if (notiRes) {
          emitThongBaoMoi(notiRes.dsNguoiNhan, notiRes.thongBao);
        }
      } catch (notiErr) {
        console.error('Lỗi gửi thông báo xác nhận tạm trú:', notiErr.message);
      }

      return res.status(200).json({
        success: true,
        message: laGiaHan
          ? 'Đã xác nhận gia hạn tạm trú thành công!'
          : 'Đã xác nhận hoàn tất tạm trú thành công!',
      });
    } catch (error) {
      console.error('Lỗi xacNhanDaTamTru:', error);
      return res.status(500).json({
        success: false,
        message: 'Lỗi máy chủ khi xác nhận tạm trú.',
      });
    }
  },

  // 5. [PATCH] /api/tam-tru/huy (Chủ trọ / Quản lý xác nhận đã hủy tạm trú)
  xacNhanDaHuy: async (req, res) => {
    try {
      const { maND: currentMaND, quyen } = extractAuthUser(req);
      if (!['ChuTro', 'QuanLy'].includes(quyen)) {
        return res.status(403).json({
          success: false,
          message: 'Bạn không có quyền xác nhận hủy tạm trú.',
        });
      }

      const maHDT = Number(req.body?.maHDT);
      const maND = Number(req.body?.maND);

      if (!Number.isInteger(maHDT) || !Number.isInteger(maND)) {
        return res.status(400).json({
          success: false,
          message: 'Thiếu thông tin hợp đồng hoặc khách thuê.',
        });
      }

      const record = await TamTruModel.getOne(maHDT, maND);
      if (!record) {
        return res.status(404).json({
          success: false,
          message: 'Không tìm thấy bản ghi tạm trú này.',
        });
      }

      if (quyen !== 'ChuTro' && Number(record.MaQuanLyKhu) !== currentMaND) {
        return res.status(403).json({
          success: false,
          message: 'Bạn không có quyền thao tác với khu trọ khác.',
        });
      }

      if (record.MaHDTKeTiep) {
        return res.status(400).json({
          success: false,
          message: `Khách thuê đã gia hạn sang HĐ #${record.MaHDTKeTiep} tại cùng phòng, không cần hủy tạm trú ở hợp đồng cũ.`,
        });
      }

      if (!isTamTruConHieuLuc(record.TamTru)) {
        return res.status(400).json({
          success: false,
          message: 'Bản ghi này chưa có tạm trú hợp lệ hoặc đã được hủy trước đó.',
        });
      }

      await TamTruModel.xacNhanDaHuy(maHDT, maND);

      // Thông báo xác nhận cho người thuê
      try {
        const notiRes = await TamTruModel.taoThongBaoTuDong({
          ndGui: currentMaND,
          dsNdNhan: [maND],
          tieuDe: `[Tạm trú] Đã hoàn tất xóa tạm trú phòng ${record.TenPhong}`,
          noiDung: `Tạm trú của bạn tại phòng ${record.TenPhong} (${record.TenKhu}, HĐ #${maHDT}) đã được Chủ trọ/Quản lý xác nhận hủy trên hệ thống.`,
        });
        if (notiRes) {
          emitThongBaoMoi(notiRes.dsNguoiNhan, notiRes.thongBao);
        }
      } catch (notiErr) {
        console.error('Lỗi gửi thông báo hủy tạm trú:', notiErr.message);
      }

      return res.status(200).json({
        success: true,
        message: `Đã xác nhận hủy tạm trú cho ${record.HoTen}!`,
      });
    } catch (error) {
      console.error('Lỗi xacNhanDaHuy:', error);
      return res.status(500).json({
        success: false,
        message: 'Lỗi máy chủ khi cập nhật hủy tạm trú.',
      });
    }
  },
};

module.exports = TamTruController;
````

## File: src/app/controllers/thanhToan.controller.js
````javascript
// server/src/app/controllers/ThanhToanController.js
const crypto = require('crypto');
const db = require('../../database/db');
const HoaDonModel = require('../models/hoaDon.model');
const ThanhToanModel = require('../models/thanhToan.model');
const ThongTinThanhToanModel = require('../models/thongTinThanhToan.model');
const DatPhongController = require('./datPhong.controller');

const ENV_PAYOS_CLIENT_ID = (process.env.PAYOS_CLIENT_ID || '').trim();
const ENV_PAYOS_API_KEY = (process.env.PAYOS_API_KEY || '').trim();
const ENV_PAYOS_CHECKSUM_KEY = (process.env.PAYOS_CHECKSUM_KEY || '').trim();

const MIN_PAYOS_AMOUNT = 2000;

// Hàm lấy bộ khóa PayOS đang hoạt động: Ưu tiên đọc từ DB (ThongTinThanhToan) -> Fallback về .env
function resolvePayOSCredentials(thongTinNH) {
  const clientId = String(
    thongTinNH?.PayosClientId || ENV_PAYOS_CLIENT_ID || ''
  ).trim();
  const apiKey = String(
    thongTinNH?.PayosApiKey || ENV_PAYOS_API_KEY || ''
  ).trim();
  const checksumKey = String(
    thongTinNH?.PayosChecksumKey || ENV_PAYOS_CHECKSUM_KEY || ''
  ).trim();

  return { clientId, apiKey, checksumKey };
}

// Ẩn khóa bí mật PayOS khi trả dữ liệu về cho Khách thuê hoặc Quản lý (Chỉ Chủ trọ mới xem được khóa)
function sanitizeThongTinNH(info, includeSecrets = false) {
  if (!info) return null;
  const hasCustomPayosKeys = Boolean(
    info.PayosClientId && info.PayosApiKey && info.PayosChecksumKey
  );

  if (includeSecrets) {
    return {
      ...info,
      PayosClientId: info.PayosClientId || '',
      PayosApiKey: info.PayosApiKey || '',
      PayosChecksumKey: info.PayosChecksumKey || '',
      hasCustomPayosKeys,
    };
  }

  const {
    PayosClientId,
    PayosApiKey,
    PayosChecksumKey,
    ...publicFields
  } = info;
  return {
    ...publicFields,
    hasCustomPayosKeys,
  };
}

// Hàm lấy MaND đang đăng nhập
function extractCurrentMaND(req) {
  return (
    req.user?.maND ||
    req.user?.MaND ||
    req.user?.id ||
    req.query?.MaND ||
    req.body?.MaND ||
    null
  );
}

// Lấy thông tin tài khoản thực tế từ DB
async function getCurrentUserFromDB(req) {
  const maND = extractCurrentMaND(req);
  if (!maND) return null;
  const [rows] = await db.execute(
    `SELECT MaND, TenTK, Quyen FROM nguoidung WHERE MaND = ? LIMIT 1`,
    [Number(maND)]
  );
  return rows[0] || null;
}

// Kiểm tra có phải Chủ trọ hay không
function isLandlordRole(user) {
  if (!user) return false;
  const role = String(user.Quyen || '').trim();
  return role === 'ChuTro' || role === 'Admin' || Number(user.MaND) === 1;
}

// Lấy danh sách Phòng và Khu trọ mà user hiện tại được phép truy cập
async function getAccessibleRoomsAndKhu(user) {
  const role = String(user?.Quyen || '').trim();
  const maND = Number(user?.MaND);

  const [allRooms] = await db.execute(
    `SELECT MaPhong, MaKhu, TenPhong, Gia, TrangThai FROM phong ORDER BY MaKhu ASC, TenPhong ASC`
  );
  const [allKhu] = await db.execute(
    `SELECT MaKhu, MaND, TenKhu, DiaChi FROM khutro ORDER BY MaKhu ASC`
  );

  if (role === 'ChuTro' || role === 'Admin' || maND === 1) {
    return {
      allowedRoomIds: allRooms.map((r) => Number(r.MaPhong)),
      allRooms,
      allKhu,
    };
  }

  if (role === 'QuanLy') {
    const myKhuIds = allKhu
      .filter((k) => Number(k.MaND) === maND)
      .map((k) => Number(k.MaKhu));
    const allowedRoomIds = allRooms
      .filter((r) => myKhuIds.includes(Number(r.MaKhu)))
      .map((r) => Number(r.MaPhong));
    return {
      allowedRoomIds,
      allRooms: allRooms.filter((r) => myKhuIds.includes(Number(r.MaKhu))),
      allKhu: allKhu.filter((k) => myKhuIds.includes(Number(k.MaKhu))),
    };
  }

  const [myRoomRows] = await db.execute(
    `SELECT DISTINCT hdt.MaPhong
     FROM chitiethopdongthue ct
     INNER JOIN hopdongthue hdt ON ct.MaHDT = hdt.MaHDT
     WHERE ct.MaND = ?`,
    [maND]
  );
  const myRoomIds = myRoomRows.map((r) => Number(r.MaPhong));

  return {
    allowedRoomIds: myRoomIds,
    allRooms: allRooms.filter((r) => myRoomIds.includes(Number(r.MaPhong))),
    allKhu,
  };
}

// Hàm tạo chữ ký HMAC-SHA256 cho PayOS Create Payment Link (Nhận checksumKey động)
function createPayOSSignature(
  { amount, cancelUrl, description, orderCode, returnUrl },
  checksumKey = ENV_PAYOS_CHECKSUM_KEY
) {
  const dataStr = `amount=${amount}&cancelUrl=${cancelUrl}&description=${description}&orderCode=${orderCode}&returnUrl=${returnUrl}`;
  return crypto
    .createHmac('sha256', checksumKey)
    .update(dataStr)
    .digest('hex');
}

// Hàm xác thực chữ ký Webhook từ PayOS gửi về (Nhận checksumKey động)
function verifyPayOSWebhookSignature(
  webhookBody,
  checksumKey = ENV_PAYOS_CHECKSUM_KEY
) {
  if (!checksumKey || !webhookBody || !webhookBody.data || !webhookBody.signature) {
    return false;
  }
  const dataObj = webhookBody.data;
  const sortedKeys = Object.keys(dataObj).sort();
  const queryString = sortedKeys
    .map((key) => {
      let val = dataObj[key];
      if (
        val === null ||
        val === undefined ||
        val === 'undefined' ||
        val === 'null'
      ) {
        val = '';
      } else if (typeof val === 'object') {
        val = JSON.stringify(val);
      }
      return `${key}=${val}`;
    })
    .join('&');

  const computedSig = crypto
    .createHmac('sha256', checksumKey)
    .update(queryString)
    .digest('hex');

  return computedSig === webhookBody.signature;
}

// Nhận diện giao dịch được sinh tự động từ PayOS (không phải yêu cầu duyệt tay)
function isPayOSAutoTransaction(tt) {
  if (!tt) return false;
  if (
    tt.OrderCode !== null &&
    tt.OrderCode !== undefined &&
    String(tt.OrderCode).trim() !== ''
  ) {
    return true;
  }
  if (tt.GhiChu && /\[PAYOS:\d+\]/.test(String(tt.GhiChu))) {
    return true;
  }
  return false;
}

// Hàm gọi API hủy đơn PayOS cũ an toàn (Bỏ qua lỗi nếu đơn đã hết hạn/đã hủy/đã thanh toán)
async function cancelPayOSOrderSafe(orderCode, clientId, apiKey, cancellationReason = 'Cập nhật công nợ hóa đơn') {
  if (!orderCode || !clientId || !apiKey) return;
  try {
    await fetch(
      `https://api-merchant.payos.vn/v2/payment-requests/${orderCode}/cancel`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-client-id': clientId,
          'x-api-key': apiKey,
        },
        body: JSON.stringify({ cancellationReason }),
      }
    );
  } catch (err) {
    console.error(`Không thể hủy đơn PayOS #${orderCode}:`, err.message);
  }
}

// Hủy tất cả mã QR PayOS đang chờ của 1 hóa đơn (gọi khi chủ trọ thu tiền mặt hoặc duyệt thanh toán thủ công)
async function cancelAndCleanupPendingPayOSForInvoice(maHD, reason = 'Công nợ hóa đơn đã thay đổi') {
  const existingList = await ThanhToanModel.getByMaHD(maHD);
  const pendingPayOSList = existingList.filter(
    (item) =>
      item.PhuongThuc === 'ChuyenKhoan' &&
      item.TrangThai === 'ChoXacNhan' &&
      isPayOSAutoTransaction(item)
  );

  if (pendingPayOSList.length === 0) return;

  const rawThongTinNH = await ThongTinThanhToanModel.getPrimary();
  const { clientId, apiKey } = resolvePayOSCredentials(rawThongTinNH);

  for (const item of pendingPayOSList) {
    const oc = extractOrderCode(
      item.OrderCode ?? item.orderCode,
      item.GhiChu,
      item.MinhChung
    );
    if (oc) {
      await cancelPayOSOrderSafe(oc, clientId, apiKey, reason);
    }
  }

  await ThanhToanModel.cleanupDuplicatePendingPayOS(maHD, null);
}

// Hàm đồng bộ lại cột TienDaTra trong bảng HoaDon an toàn
async function syncHoaDonTienDaTra(maHD) {
  const hoaDon = await HoaDonModel.getById(maHD);
  if (!hoaDon) return null;
  const totalPaid = await ThanhToanModel.getTotalPaidByMaHD(maHD);

  if (typeof HoaDonModel.updateTienDaTra === 'function') {
    await HoaDonModel.updateTienDaTra(maHD, totalPaid);
  } else {
    try {
      await db.execute(`UPDATE hoadon SET TienDaTra = ? WHERE MaHD = ?`, [
        Number(totalPaid) || 0,
        Number(maHD),
      ]);
    } catch {
      await db.execute(`UPDATE HoaDon SET TienDaTra = ? WHERE MaHD = ?`, [
        Number(totalPaid) || 0,
        Number(maHD),
      ]);
    }
  }

  if (
    Number(totalPaid) >= Number(hoaDon.TongTien) &&
    Number(hoaDon.TongTien) > 0
  ) {
    await ThanhToanModel.cleanupDuplicatePendingPayOS(maHD, null);
  }

  return totalPaid;
}

// Đồng bộ toàn bộ các lần chuyển khoản (đủ hoặc thiếu / nhiều đợt) của 1 orderCode từ dữ liệu PayOS
async function syncPayOSOrderTransactions(maHD, orderCode, payosData) {
  const status = String(payosData?.status || 'PENDING').toUpperCase();
  const orderAmount = Math.round(Number(payosData?.amount || 0));
  const amountPaid = Math.round(Number(payosData?.amountPaid || 0));
  const amountRemaining = Math.max(
    0,
    Math.round(
      payosData?.amountRemaining !== undefined
        ? Number(payosData.amountRemaining)
        : orderAmount - amountPaid
    )
  );

  const transactions = Array.isArray(payosData?.transactions)
    ? payosData.transactions
    : [];

  let newlyRecordedCount = 0;
  let newlyRecordedAmount = 0;
  let lastAtomicResult = null;

  if (transactions.length > 0) {
    for (let i = 0; i < transactions.length; i++) {
      const tx = transactions[i];
      const txAmount = Math.round(Number(tx?.amount || 0));
      if (txAmount <= 0) continue;

      const txRef =
        tx?.reference ||
        `PAYOS-${orderCode}-${txAmount}-${tx?.transactionDateTime || i + 1}`;
      const isLastTxAndOrderPaid =
        status === 'PAID' && i === transactions.length - 1;

      const atomicRes = await ThanhToanModel.recordPayOSTransactionAtomic({
        maHD,
        orderCode,
        amount: txAmount,
        reference: txRef,
        isOrderFullyPaid: isLastTxAndOrderPaid,
        orderAmountRemaining: isLastTxAndOrderPaid ? 0 : amountRemaining,
      });

      lastAtomicResult = atomicRes;
      if (atomicRes?.inserted) {
        newlyRecordedCount += 1;
        newlyRecordedAmount += txAmount;
      }
    }
  } else if (amountPaid > 0) {
    // Dự phòng nếu PayOS trả amountPaid > 0 nhưng chưa có mảng transactions
    const fallbackRef = `PAYOS-${orderCode}-PAID-${amountPaid}`;
    const atomicRes = await ThanhToanModel.recordPayOSTransactionAtomic({
      maHD,
      orderCode,
      amount: amountPaid,
      reference: fallbackRef,
      isOrderFullyPaid: status === 'PAID',
      orderAmountRemaining: amountRemaining,
    });
    lastAtomicResult = atomicRes;
    if (atomicRes?.inserted) {
      newlyRecordedCount += 1;
      newlyRecordedAmount += amountPaid;
    }
  }

  const hoaDon = await HoaDonModel.getById(maHD);
  const tongTien = Math.round(Number(hoaDon?.TongTien || 0));
  const totalPaid =
    lastAtomicResult?.totalPaid !== undefined
      ? lastAtomicResult.totalPaid
      : await syncHoaDonTienDaTra(maHD);

  const conNo = Math.max(0, tongTien - Number(totalPaid || 0));
  const tienThua = Math.max(0, Number(totalPaid || 0) - tongTien);

  return {
    status,
    orderAmount,
    amountPaid,
    amountRemaining,
    newlyRecordedCount,
    newlyRecordedAmount,
    totalPaid: Number(totalPaid || 0),
    tongTien,
    conNo,
    tienThua,
    isInvoiceFullyPaid: tongTien > 0 && Number(totalPaid || 0) >= tongTien,
  };
}

// Lấy mã OrderCode từ cột OrderCode hoặc trích xuất từ GhiChu / MinhChung
function extractOrderCode(orderCodeColumn, ghiChu, minhChung) {
  if (
    orderCodeColumn !== null &&
    orderCodeColumn !== undefined &&
    String(orderCodeColumn).trim() !== ''
  ) {
    const parsed = Number(orderCodeColumn);
    if (!Number.isNaN(parsed) && parsed > 0) return parsed;
  }
  if (ghiChu) {
    const match = String(ghiChu).match(/\[PAYOS:(\d+)\]/);
    if (match) return Number(match[1]);
  }
  if (minhChung && /^\d+$/.test(String(minhChung).trim())) {
    return Number(String(minhChung).trim());
  }
  return null;
}

const ThanhToanController = {
  // 1. GET /api/thanh-toan/thong-tin
  getThongTinThanhToan: async (req, res) => {
    try {
      const currentUser = await getCurrentUserFromDB(req);
      const canEdit = isLandlordRole(currentUser);
      const primary = await ThongTinThanhToanModel.getPrimary();
      const allList = await ThongTinThanhToanModel.getAll();

      return res.status(200).json({
        success: true,
        data: sanitizeThongTinNH(primary, canEdit),
        list: allList.map((item) => sanitizeThongTinNH(item, canEdit)),
        canEdit,
      });
    } catch (error) {
      console.error('Lỗi getThongTinThanhToan:', error);
      return res.status(500).json({
        success: false,
        message: 'Lỗi máy chủ khi lấy thông tin thanh toán',
      });
    }
  },

  // 2. PUT /api/thanh-toan/thong-tin (Hỗ trợ cập nhật cả STK lẫn bộ 3 khóa PayOS)
  updateThongTinThanhToan: async (req, res) => {
    try {
      const currentUser = await getCurrentUserFromDB(req);
      if (!isLandlordRole(currentUser)) {
        return res.status(403).json({
          success: false,
          message:
            'Chỉ Chủ trọ mới có quyền cập nhật thông tin thanh toán. Quản lý không có quyền thực hiện thao tác này!',
        });
      }

      const {
        MaTT,
        TenNganHang,
        STK,
        ChuTaiKhoan,
        PayosClientId,
        PayosApiKey,
        PayosChecksumKey,
      } = req.body;

      if (!TenNganHang || !STK || !ChuTaiKhoan) {
        return res.status(400).json({
          success: false,
          message:
            'Vui lòng nhập đầy đủ Tên ngân hàng, Số tài khoản và Chủ tài khoản',
        });
      }

      const cId =
        PayosClientId !== undefined ? String(PayosClientId).trim() : undefined;
      const aKey =
        PayosApiKey !== undefined ? String(PayosApiKey).trim() : undefined;
      const csKey =
        PayosChecksumKey !== undefined
          ? String(PayosChecksumKey).trim()
          : undefined;

      const hasAnyKey = Boolean(cId || aKey || csKey);
      const hasAllKeys = Boolean(cId && aKey && csKey);

      if (hasAnyKey && !hasAllKeys) {
        return res.status(400).json({
          success: false,
          message:
            'Nếu cấu hình liên kết PayOS mới, vui lòng nhập đầy đủ cả 3 khóa: Client ID, API Key và Checksum Key (hoặc để trống cả 3 để dùng cấu hình mặc định)!',
        });
      }

      const existing = MaTT
        ? await ThongTinThanhToanModel.getById(MaTT)
        : await ThongTinThanhToanModel.getPrimary();

      if (existing) {
        await ThongTinThanhToanModel.update(existing.MaTT, {
          TenNganHang,
          STK,
          ChuTaiKhoan,
          PayosClientId: cId,
          PayosApiKey: aKey,
          PayosChecksumKey: csKey,
        });
      } else {
        await ThongTinThanhToanModel.create({
          MaND: currentUser.MaND || 1,
          TenNganHang,
          STK,
          ChuTaiKhoan,
          PayosClientId: cId || null,
          PayosApiKey: aKey || null,
          PayosChecksumKey: csKey || null,
        });
      }

      // Chỉ xóa các giao dịch QR PayOS tự động đang chờ (giữ nguyên yêu cầu chuyển khoản thủ công)
      try {
        await db.execute(
          `DELETE FROM ThanhToan
           WHERE PhuongThuc = 'ChuyenKhoan'
             AND TrangThai = 'ChoXacNhan'
             AND (OrderCode IS NOT NULL OR GhiChu LIKE '%[PAYOS:%')`
        );
      } catch {
        // Bỏ qua nếu không có bản ghi
      }

      const updated = await ThongTinThanhToanModel.getPrimary();
      return res.status(200).json({
        success: true,
        message:
          'Cập nhật thông tin tài khoản nhận thanh toán & cấu hình PayOS thành công!',
        data: sanitizeThongTinNH(updated, true),
      });
    } catch (error) {
      console.error('Lỗi updateThongTinThanhToan:', error);
      return res.status(500).json({
        success: false,
        message: 'Lỗi máy chủ khi cập nhật thông tin thanh toán',
      });
    }
  },

  // 3. GET /api/thanh-toan/tong-hop
  getDanhSachVaLichSu: async (req, res) => {
    try {
      const currentUser = await getCurrentUserFromDB(req);
      if (!currentUser) {
        return res.status(401).json({
          success: false,
          message: 'Vui lòng đăng nhập để xem thông tin thanh toán',
        });
      }

      const { allowedRoomIds, allRooms, allKhu } =
        await getAccessibleRoomsAndKhu(currentUser);
      const rawThongTinNH = await ThongTinThanhToanModel.getPrimary();
      const canEditPaymentInfo = isLandlordRole(currentUser);
      const thongTinNH = sanitizeThongTinNH(rawThongTinNH, false);

      if (allowedRoomIds.length === 0) {
        return res.status(200).json({
          success: true,
          data: {
            thongTinThanhToan: thongTinNH,
            canEditPaymentInfo,
            khuTroList: allKhu,
            hoaDonList: [],
            lichSuThanhToan: [],
          },
        });
      }

      const hoaDons = await HoaDonModel.getByRoomIds(allowedRoomIds);
      const maHDList = hoaDons.map((hd) => Number(hd.MaHD));
      const thanhToans = await ThanhToanModel.getByMaHDList(maHDList);

      const [repRows] = await db.execute(
        `SELECT hdt.MaPhong, ct.MaND, COALESCE(ttcn.HoTen, nd.TenTK) AS HoTen, ttcn.SDT, ct.VaiTro
         FROM hopdongthue hdt
         INNER JOIN chitiethopdongthue ct ON hdt.MaHDT = ct.MaHDT
         INNER JOIN nguoidung nd ON ct.MaND = nd.MaND
         LEFT JOIN thongtincanhan ttcn ON nd.MaND = ttcn.MaND
         WHERE hdt.TrangThai = 'ConHieuLuc' AND ct.NgayDi IS NULL
         ORDER BY CASE WHEN ct.VaiTro = 'DaiDien' THEN 0 ELSE 1 END`
      );

      const roomTenantMap = new Map();
      repRows.forEach((row) => {
        const maP = Number(row.MaPhong);
        if (!roomTenantMap.has(maP)) {
          roomTenantMap.set(maP, {
            MaND: row.MaND,
            HoTen: row.HoTen || `Khách`,
            SDT: row.SDT || '',
          });
        }
      });

      const roomMap = new Map(allRooms.map((r) => [Number(r.MaPhong), r]));
      const khuMap = new Map(allKhu.map((k) => [Number(k.MaKhu), k]));
      const hoaDonMap = new Map();

      const enrichedHoaDons = hoaDons.map((hd) => {
        const room = roomMap.get(Number(hd.MaPhong));
        const khu = room ? khuMap.get(Number(room.MaKhu)) : null;
        const tenant = roomTenantMap.get(Number(hd.MaPhong));

        const tongTien = Number(hd.TongTien) || 0;
        const tienDaTra = Number(hd.TienDaTra) || 0;
        const conNo = Math.max(0, tongTien - tienDaTra);
        const tienThua = Math.max(0, tienDaTra - tongTien);

        const gdCuaHD = thanhToans.filter(
          (tt) => Number(tt.MaHD) === Number(hd.MaHD)
        );
        // Chỉ tính là "Chờ xác nhận" đối với giao dịch thủ công (không tính mã QR PayOS đang chờ quét)
        const coChoXacNhan = gdCuaHD.some(
          (tt) =>
            (tt.TrangThai === 'ChoXacNhan' ||
              tt.TrangThai === 0 ||
              tt.TrangThai === '0') &&
            !isPayOSAutoTransaction(tt)
        );

        let trangThaiThanhToan = 'ChuaThanhToan';
        if (tienDaTra >= tongTien && tongTien > 0) {
          trangThaiThanhToan = 'DaThanhToan';
        } else if (tienDaTra > 0 && tienDaTra < tongTien) {
          trangThaiThanhToan = 'MotPhan';
        }

        const item = {
          ...hd,
          TongTien: tongTien,
          TienDaTra: tienDaTra,
          ConNo: conNo,
          TienThua: tienThua,
          TrangThaiThanhToan: trangThaiThanhToan,
          CoGiaoDichChoXacNhan: coChoXacNhan,
          MaKhu: room ? Number(room.MaKhu) : null,
          TenPhong: room?.TenPhong || ``,
          TenKhu: khu?.TenKhu || '',
          TenKhachThue: tenant?.HoTen || 'Chưa gắn khách',
          SDTKhachThue: tenant?.SDT || '',
        };
        hoaDonMap.set(Number(hd.MaHD), item);
        return item;
      });

      const enrichedThanhToans = thanhToans.map((tt) => {
        const hdInfo = hoaDonMap.get(Number(tt.MaHD));
        const resolvedOrderCode = extractOrderCode(
          tt.OrderCode ?? tt.orderCode,
          tt.GhiChu,
          tt.MinhChung
        );
        return {
          ...tt,
          SoTien: Number(tt.SoTien) || 0,
          MaPhong: hdInfo?.MaPhong || null,
          MaKhu: hdInfo?.MaKhu || null,
          TenPhong: hdInfo?.TenPhong || '',
          TenKhu: hdInfo?.TenKhu || '',
          TenKhachThue: hdInfo?.TenKhachThue || '',
          NgayTinhHoaDon: hdInfo?.NgayTinh || '',
          TongTienHoaDon: hdInfo?.TongTien || 0,
          OrderCode: resolvedOrderCode,
          orderCode: resolvedOrderCode,
          isPayOSAuto: isPayOSAutoTransaction(tt),
        };
      });

      return res.status(200).json({
        success: true,
        data: {
          thongTinThanhToan: thongTinNH,
          canEditPaymentInfo,
          khuTroList: allKhu,
          hoaDonList: enrichedHoaDons,
          lichSuThanhToan: enrichedThanhToans,
        },
      });
    } catch (error) {
      console.error('Lỗi getDanhSachVaLichSu:', error);
      return res.status(500).json({
        success: false,
        message:
          'Lỗi máy chủ khi tải dữ liệu quản lý thanh toán: ' + error.message,
      });
    }
  },

  // 4. GET /api/thanh-toan/hoa-don/:maHD
  getChiTietThanhToanHoaDon: async (req, res) => {
    try {
      const currentUser = await getCurrentUserFromDB(req);
      if (!currentUser) {
        return res.status(401).json({
          success: false,
          message: 'Vui lòng đăng nhập',
        });
      }

      const maHD = Number(req.params.maHD);
      const hoaDon = await HoaDonModel.getById(maHD);
      if (!hoaDon) {
        return res.status(404).json({
          success: false,
          message: 'Không tìm thấy hóa đơn',
        });
      }

      const { allowedRoomIds, allRooms, allKhu } =
        await getAccessibleRoomsAndKhu(currentUser);
      if (!allowedRoomIds.includes(Number(hoaDon.MaPhong))) {
        return res.status(403).json({
          success: false,
          message: 'Bạn không có quyền truy cập hóa đơn của phòng này',
        });
      }

      const room = allRooms.find(
        (r) => Number(r.MaPhong) === Number(hoaDon.MaPhong)
      );
      const khu = room
        ? allKhu.find((k) => Number(k.MaKhu) === Number(room.MaKhu))
        : null;

      const [hdRows] = await db.execute(
        `SELECT hdt.MaHDT, COALESCE(ttcn.HoTen, nd.TenTK) AS TenKhachThue, ttcn.SDT
         FROM hopdongthue hdt
         LEFT JOIN chitiethopdongthue ct ON hdt.MaHDT = ct.MaHDT AND ct.NgayDi IS NULL
         LEFT JOIN nguoidung nd ON ct.MaND = nd.MaND
         LEFT JOIN thongtincanhan ttcn ON nd.MaND = ttcn.MaND
         WHERE hdt.MaPhong = ?
         ORDER BY CASE WHEN hdt.TrangThai = 'ConHieuLuc' THEN 0 ELSE 1 END,
                  CASE WHEN ct.VaiTro = 'DaiDien' THEN 0 ELSE 1 END,
                  hdt.MaHDT DESC
         LIMIT 1`,
        [Number(hoaDon.MaPhong)]
      );
      const hopDongInfo = hdRows[0] || null;

      const [lichSu, rawThongTinNH] = await Promise.all([
        ThanhToanModel.getByMaHD(maHD),
        ThongTinThanhToanModel.getPrimary(),
      ]);
      const thongTinNH = sanitizeThongTinNH(rawThongTinNH, false);

      const tongTien = Number(hoaDon.TongTien) || 0;
      const tienDaTra = Number(hoaDon.TienDaTra) || 0;
      const conNo = Math.max(0, tongTien - tienDaTra);
      const tienThua = Math.max(0, tienDaTra - tongTien);

      return res.status(200).json({
        success: true,
        data: {
          hoaDon: {
            ...hoaDon,
            TongTien: tongTien,
            TienDaTra: tienDaTra,
            ConNo: conNo,
            TienThua: tienThua,
            TenPhong: room?.TenPhong || ``,
            TenKhu: khu?.TenKhu || '',
            MaHDT: hopDongInfo?.MaHDT || null,
            TenKhachThue: hopDongInfo?.TenKhachThue || 'Khách thuê phòng',
            SDTKhachThue: hopDongInfo?.SDT || '',
          },
          thongTinThanhToan: thongTinNH,
          lichSuThanhToan: lichSu.map((tt) => {
            const resolvedOrderCode = extractOrderCode(
              tt.OrderCode ?? tt.orderCode,
              tt.GhiChu,
              tt.MinhChung
            );
            return {
              ...tt,
              SoTien: Number(tt.SoTien) || 0,
              OrderCode: resolvedOrderCode,
              orderCode: resolvedOrderCode,
              isPayOSAuto: isPayOSAutoTransaction(tt),
            };
          }),
        },
      });
    } catch (error) {
      console.error('Lỗi getChiTietThanhToanHoaDon:', error);
      return res.status(500).json({
        success: false,
        message: 'Lỗi máy chủ khi lấy chi tiết thanh toán hóa đơn',
      });
    }
  },

  // 5. POST /api/thanh-toan/tao-link-payos
  taoLinkChuyenKhoanPayOS: async (req, res) => {
    try {
      const currentUser = await getCurrentUserFromDB(req);
      if (!currentUser) {
        return res.status(401).json({
          success: false,
          message: 'Vui lòng đăng nhập',
        });
      }

      const { MaHD, SoTien, forceNew = false } = req.body;
      let hoaDon = await HoaDonModel.getById(MaHD);
      if (!hoaDon) {
        return res.status(404).json({
          success: false,
          message: 'Không tìm thấy hóa đơn cần thanh toán',
        });
      }

      const { allowedRoomIds, allRooms } = await getAccessibleRoomsAndKhu(
        currentUser
      );
      if (!allowedRoomIds.includes(Number(hoaDon.MaPhong))) {
        return res.status(403).json({
          success: false,
          message: 'Bạn không có quyền thao tác trên hóa đơn này',
        });
      }

      const rawThongTinNH = await ThongTinThanhToanModel.getPrimary();
      const { clientId, apiKey, checksumKey } =
        resolvePayOSCredentials(rawThongTinNH);
      const thongTinNH = sanitizeThongTinNH(rawThongTinNH, false);

      // Bước 1: Kiểm tra và đồng bộ mọi giao dịch PayOS ChoXacNhan hiện có trước khi tạo mã mới
      const existingList = await ThanhToanModel.getByMaHD(hoaDon.MaHD);
      const pendingPayOSList = existingList.filter(
        (item) =>
          item.PhuongThuc === 'ChuyenKhoan' &&
          item.TrangThai === 'ChoXacNhan' &&
          isPayOSAutoTransaction(item)
      );

      let reusableMaTT = null;
      let existingOrderToReuse = null;

      if (pendingPayOSList.length > 0) {
        const latestPending = pendingPayOSList[0];
        reusableMaTT = latestPending.MaTT;

        if (pendingPayOSList.length > 1) {
          await ThanhToanModel.cleanupDuplicatePendingPayOS(
            hoaDon.MaHD,
            reusableMaTT
          );
        }

        const existingOrderCode = extractOrderCode(
          latestPending.OrderCode ?? latestPending.orderCode,
          latestPending.GhiChu,
          latestPending.MinhChung
        );

        if (existingOrderCode && clientId && apiKey) {
          try {
            const checkRes = await fetch(
              `https://api-merchant.payos.vn/v2/payment-requests/${existingOrderCode}`,
              {
                method: 'GET',
                headers: {
                  'x-client-id': clientId,
                  'x-api-key': apiKey,
                },
              }
            );
            const checkJson = await checkRes.json();

            if (checkJson?.code === '00' && checkJson?.data) {
              // Đồng bộ mọi khoản tiền đã về (cả PAID lẫn UNDERPAID)
              if (
                checkJson.data.status === 'PAID' ||
                Number(checkJson.data.amountPaid || 0) > 0 ||
                (Array.isArray(checkJson.data.transactions) &&
                  checkJson.data.transactions.length > 0)
              ) {
                await syncPayOSOrderTransactions(
                  hoaDon.MaHD,
                  existingOrderCode,
                  checkJson.data
                );
                // Tải lại hóa đơn sau khi đã đồng bộ công nợ mới nhất
                hoaDon = await HoaDonModel.getById(MaHD);
              }

              // Lưu thông tin nếu đơn cũ vẫn còn PENDING và chưa phát sinh trả một phần
              if (
                checkJson.data.status === 'PENDING' &&
                Number(checkJson.data.amountPaid || 0) === 0
              ) {
                existingOrderToReuse = {
                  maTT: reusableMaTT,
                  orderCode: existingOrderCode,
                  amount: Number(checkJson.data.amount || latestPending.SoTien),
                  data: checkJson.data,
                };
              }
            }
          } catch (err) {
            console.error('Lỗi kiểm tra đơn PayOS cũ:', err.message);
          }
        }
      }

      const conNo = Math.max(
        0,
        Math.round(Number(hoaDon.TongTien) - Number(hoaDon.TienDaTra))
      );
      if (conNo <= 0) {
        await ThanhToanModel.cleanupDuplicatePendingPayOS(hoaDon.MaHD, null);
        return res.status(400).json({
          success: false,
          message: 'Hóa đơn này đã được thanh toán đủ!',
        });
      }

      // Kiểm tra số tiền tạo QR (cho phép tạo mã trả 1 phần từ 2.000đ đến ConNo)
      let soTienThanhToan = conNo;
      if (SoTien !== undefined && SoTien !== null && String(SoTien).trim() !== '') {
        const requested = Math.round(Number(SoTien));
        if (Number.isNaN(requested) || requested <= 0) {
          return res.status(400).json({
            success: false,
            message: 'Số tiền tạo mã QR phải lớn hơn 0!',
          });
        }
        if (requested > conNo) {
          return res.status(400).json({
            success: false,
            message: `Số tiền tạo mã QR không được vượt quá số tiền còn nợ (${conNo.toLocaleString('vi-VN')} đ)!`,
          });
        }
        if (requested < MIN_PAYOS_AMOUNT && conNo >= MIN_PAYOS_AMOUNT) {
          return res.status(400).json({
            success: false,
            message: `Số tiền thanh toán qua PayOS tối thiểu là ${MIN_PAYOS_AMOUNT.toLocaleString('vi-VN')} đ!`,
          });
        }
        soTienThanhToan = requested;
      }

      const room = allRooms.find(
        (r) => Number(r.MaPhong) === Number(hoaDon.MaPhong)
      );
      const tenPhong = (room?.TenPhong || `P${hoaDon.MaPhong}`).replace(
        /[^a-zA-Z0-9]/g,
        ''
      );

      const [hdRows] = await db.execute(
        `SELECT MaHDT FROM hopdongthue WHERE MaPhong = ? ORDER BY CASE WHEN TrangThai = 'ConHieuLuc' THEN 0 ELSE 1 END, MaHDT DESC LIMIT 1`,
        [Number(hoaDon.MaPhong)]
      );
      const maHDT = hdRows[0]?.MaHDT || null;

      const rawDesc = maHDT
        ? `HDT${maHDT} HD${hoaDon.MaHD} ${tenPhong}`
        : `HD${hoaDon.MaHD} ${tenPhong}`;
      const description = rawDesc.replace(/[^a-zA-Z0-9 ]/g, '').slice(0, 25);

      // Tái sử dụng mã QR PayOS cũ nếu cùng số tiền và vẫn đang PENDING chưa có giao dịch nào
      if (
        !forceNew &&
        existingOrderToReuse &&
        existingOrderToReuse.amount === soTienThanhToan
      ) {
        const d = existingOrderToReuse.data;
        return res.status(200).json({
          success: true,
          message: 'Đã tải mã QR PayOS của hợp đồng & hóa đơn',
          data: {
            MaTT: existingOrderToReuse.maTT,
            MaHD: hoaDon.MaHD,
            MaHDT: maHDT,
            OrderCode: existingOrderToReuse.orderCode,
            orderCode: existingOrderToReuse.orderCode,
            amount: soTienThanhToan,
            description: d.description || description,
            checkoutUrl: `https://pay.payos.vn/web/${d.id}`,
            qrCode: d.qrCode || null,
            accountNumber: d.accountNumber || thongTinNH?.STK || '0931493785',
            accountName:
              d.accountName || thongTinNH?.ChuTaiKhoan || 'TRAN TUAN NGHIA',
            bin: d.bin || '970422',
            thongTinNganHang: thongTinNH,
            payosCreated: true,
          },
        });
      }

      // Nếu đang có đơn PayOS cũ chưa thanh toán nhưng khác số tiền -> Hủy đơn cũ trên PayOS trước khi tạo mới
      if (existingOrderToReuse) {
        await cancelPayOSOrderSafe(
          existingOrderToReuse.orderCode,
          clientId,
          apiKey,
          'Tạo mã QR mới với số tiền cập nhật'
        );
      }

      // Kiểm tra lại xem dòng reusableMaTT còn ở trạng thái ChoXacNhan không (có thể vừa bị chuyển sang ThanhCong ở bước đồng bộ)
      let targetPendingMaTT = null;
      if (reusableMaTT) {
        const refreshed = await ThanhToanModel.getById(reusableMaTT);
        if (refreshed && refreshed.TrangThai === 'ChoXacNhan') {
          targetPendingMaTT = refreshed.MaTT;
        }
      }

      // Bước 2: Sinh orderCode mới
      const orderCode = Number(
        `${hoaDon.MaHD}${Date.now().toString().slice(-7)}`
      );
      const clientUrl =
        process.env.CLIENT_URL || 'https://thexomtro.vercel.app';
      const returnUrl = `${clientUrl}/chuTro/thanhToan/xacNhan/${hoaDon.MaHD}?tab=qr&payos=success&orderCode=${orderCode}`;
      const cancelUrl = `${clientUrl}/chuTro/thanhToan/xacNhan/${hoaDon.MaHD}?tab=qr&payos=cancel`;

      let maTT = targetPendingMaTT;
      if (maTT) {
        // BẮT BUỘC cập nhật luôn SoTien = soTienThanhToan để không giữ số tiền cũ
        await ThanhToanModel.updateStatus(maTT, {
          TrangThai: 'ChoXacNhan',
          SoTien: soTienThanhToan,
          OrderCode: orderCode,
          MinhChung: String(orderCode),
          GhiChu: `[PAYOS:${orderCode}] Tự động xác thực ${description}`,
          NgayTT: true,
        });
      } else {
        maTT = await ThanhToanModel.create({
          MaHD: hoaDon.MaHD,
          SoTien: soTienThanhToan,
          PhuongThuc: 'ChuyenKhoan',
          OrderCode: orderCode,
          MinhChung: String(orderCode),
          GhiChu: `[PAYOS:${orderCode}] Tự động xác thực ${description}`,
          TrangThai: 'ChoXacNhan',
        });
      }

      // Bước 3: Gọi API tạo Payment Link của PayOS bằng khóa động từ DB
      const signature = createPayOSSignature(
        {
          amount: soTienThanhToan,
          cancelUrl,
          description,
          orderCode,
          returnUrl,
        },
        checksumKey
      );

      const response = await fetch(
        'https://api-merchant.payos.vn/v2/payment-requests',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-client-id': clientId,
            'x-api-key': apiKey,
          },
          body: JSON.stringify({
            orderCode,
            amount: soTienThanhToan,
            description,
            cancelUrl,
            returnUrl,
            signature,
          }),
        }
      );

      const payosResult = await response.json();

      if (payosResult && payosResult.code === '00' && payosResult.data) {
        return res.status(200).json({
          success: true,
          message: 'Đã tạo mã QR chuyển khoản tự động PayOS!',
          data: {
            MaTT: maTT,
            MaHD: hoaDon.MaHD,
            MaHDT: maHDT,
            OrderCode: orderCode,
            orderCode,
            amount: payosResult.data.amount || soTienThanhToan,
            description: payosResult.data.description || description,
            checkoutUrl: payosResult.data.checkoutUrl,
            qrCode: payosResult.data.qrCode,
            accountNumber:
              payosResult.data.accountNumber ||
              thongTinNH?.STK ||
              '0931493785',
            accountName:
              payosResult.data.accountName ||
              thongTinNH?.ChuTaiKhoan ||
              'TRAN TUAN NGHIA',
            bin: payosResult.data.bin || '970422',
            thongTinNganHang: thongTinNH,
            payosCreated: true,
          },
        });
      }

      console.error('PayOS từ chối tạo Payment Link:', payosResult);

      return res.status(200).json({
        success: true,
        message: 'Đã khởi tạo mã QR chuyển khoản dự phòng (chưa kết nối được PayOS)',
        data: {
          MaTT: maTT,
          MaHD: hoaDon.MaHD,
          MaHDT: maHDT,
          OrderCode: orderCode,
          orderCode,
          amount: soTienThanhToan,
          description,
          checkoutUrl: null,
          qrCode: null,
          accountNumber: thongTinNH?.STK || '0931493785',
          accountName: thongTinNH?.ChuTaiKhoan || 'TRAN TUAN NGHIA',
          bin: '970422',
          thongTinNganHang: thongTinNH,
          payosCreated: false,
          payosNote:
            payosResult?.desc ||
            'PayOS từ chối tạo đơn (Vui lòng kiểm tra lại Client ID, API Key và Checksum Key trong mục Thiết lập thanh toán)',
        },
      });
    } catch (error) {
      console.error('Lỗi taoLinkChuyenKhoanPayOS:', error);
      return res.status(500).json({
        success: false,
        message: 'Lỗi máy chủ khi khởi tạo mã QR chuyển khoản tự động',
      });
    }
  },

  // 6. POST /api/thanh-toan/webhook (Hỗ trợ tự động gạch nợ cả thanh toán đủ PAID lẫn thanh toán thiếu UNDERPAID)
  handlePayOSWebhook: async (req, res) => {
    try {
      const body = req.body || {};

      if (
        !body.data ||
        Number(body.data.orderCode) === 123 ||
        body.data.description === 'VQRIO123'
      ) {
        return res.status(200).json({
          error: 0,
          success: true,
          message: 'Webhook PayOS kết nối thành công!',
          data: null,
        });
      }

      const { orderCode, reference, amount: webhookAmount } = body.data;
      if (!orderCode) {
        return res.status(200).json({ error: 0, success: true });
      }

      // Ưu tiên kiểm tra đơn đặt cọc giữ phòng (giữ nguyên nguyên tắc cọc phải đủ 100%)
      const bookingCheck = await DatPhongController.xacNhanThanhToanCocTuDong(
        orderCode
      );
      if (bookingCheck?.found) {
        return res.status(200).json({
          error: 0,
          success: true,
          message: 'Đã xử lý Webhook PayOS cho đơn đặt cọc giữ phòng.',
        });
      }

      const rawThongTinNH = await ThongTinThanhToanModel.getPrimary();
      const { clientId, apiKey, checksumKey } =
        resolvePayOSCredentials(rawThongTinNH);

      const isSignatureValid =
        (verifyPayOSWebhookSignature(body, checksumKey) ||
          verifyPayOSWebhookSignature(body, ENV_PAYOS_CHECKSUM_KEY)) &&
        body.code === '00';

      // Luôn đối chiếu trạng thái chính xác từ PayOS API (để biết chính xác PAID vs UNDERPAID và danh sách transactions)
      let payosOrderData = null;
      if (clientId && apiKey) {
        try {
          const checkRes = await fetch(
            `https://api-merchant.payos.vn/v2/payment-requests/${orderCode}`,
            {
              method: 'GET',
              headers: {
                'x-client-id': clientId,
                'x-api-key': apiKey,
              },
            }
          );
          const checkJson = await checkRes.json();
          if (checkJson?.code === '00' && checkJson?.data) {
            payosOrderData = checkJson.data;
          }
        } catch (verifyErr) {
          console.error(
            'Lỗi đối chiếu PayOS API trong Webhook:',
            verifyErr.message
          );
        }
      }

      const hasVerifiedPaymentFromAPI = Boolean(
        payosOrderData &&
          (payosOrderData.status === 'PAID' ||
            payosOrderData.status === 'UNDERPAID' ||
            Number(payosOrderData.amountPaid || 0) > 0)
      );

      if (isSignatureValid || hasVerifiedPaymentFromAPI) {
        const giaoDich = await ThanhToanModel.findByPayOSOrderCode(orderCode);
        if (giaoDich) {
          if (payosOrderData && hasVerifiedPaymentFromAPI) {
            // Đồng bộ đầy đủ từng lần chuyển tiền từ PayOS API (chính xác nhất cho cả trả thiếu nhiều đợt)
            await syncPayOSOrderTransactions(
              giaoDich.MaHD,
              Number(orderCode),
              payosOrderData
            );
          } else if (isSignatureValid && Number(webhookAmount) > 0) {
            // Fallback khi chữ ký Webhook hợp lệ nhưng API PayOS tạm thời không phản hồi
            const receivedAmount = Math.round(Number(webhookAmount));
            const expectedAmount = Math.round(Number(giaoDich.SoTien || 0));
            const isFull = expectedAmount > 0 && receivedAmount >= expectedAmount;

            await ThanhToanModel.recordPayOSTransactionAtomic({
              maHD: giaoDich.MaHD,
              orderCode: Number(orderCode),
              amount: receivedAmount,
              reference: reference || `WEBHOOK-${orderCode}-${receivedAmount}`,
              isOrderFullyPaid: isFull,
              orderAmountRemaining: Math.max(0, expectedAmount - receivedAmount),
            });
          }
        }
      }

      return res.status(200).json({
        error: 0,
        success: true,
        message: 'Ok',
        data: null,
      });
    } catch (error) {
      console.error('Lỗi handlePayOSWebhook:', error);
      return res.status(200).json({
        error: 0,
        success: true,
      });
    }
  },

  // 7. GET /api/thanh-toan/kiem-tra-payos/:maTT (Hỗ trợ gạch nợ 1 phần Realtime cho Polling)
  kiemTraTrangThaiPayOS: async (req, res) => {
    try {
      const maTT = Number(req.params.maTT);
      const giaoDich = await ThanhToanModel.getById(maTT);
      if (!giaoDich) {
        return res.status(404).json({
          success: false,
          message: 'Không tìm thấy giao dịch',
        });
      }

      const hoaDonHienTai = await HoaDonModel.getById(giaoDich.MaHD);
      const tongTienHD = Math.round(Number(hoaDonHienTai?.TongTien || 0));

      if (giaoDich.TrangThai === 'ThanhCong') {
        const totalPaid = await syncHoaDonTienDaTra(giaoDich.MaHD);
        const conNo = Math.max(0, tongTienHD - Number(totalPaid || 0));
        return res.status(200).json({
          success: true,
          paid: true,
          partialPaid: conNo > 0,
          status: 'PAID',
          orderCode: extractOrderCode(
            giaoDich.OrderCode ?? giaoDich.orderCode,
            giaoDich.GhiChu,
            giaoDich.MinhChung
          ),
          tienDaTra: totalPaid,
          conNo,
          tienThua: Math.max(0, Number(totalPaid || 0) - tongTienHD),
          message:
            conNo > 0
              ? `Đã xác thực thanh toán một phần! Hóa đơn còn nợ ${conNo.toLocaleString('vi-VN')} đ.`
              : 'Giao dịch đã được xác thực thành công!',
        });
      }

      const orderCode = extractOrderCode(
        giaoDich.OrderCode ?? giaoDich.orderCode,
        giaoDich.GhiChu,
        giaoDich.MinhChung
      );
      if (!orderCode) {
        return res.status(200).json({
          success: true,
          paid: false,
          partialPaid: false,
          status: 'PENDING',
          tienDaTra: Number(hoaDonHienTai?.TienDaTra || 0),
          conNo: Math.max(
            0,
            tongTienHD - Number(hoaDonHienTai?.TienDaTra || 0)
          ),
        });
      }

      const rawThongTinNH = await ThongTinThanhToanModel.getPrimary();
      const { clientId, apiKey } = resolvePayOSCredentials(rawThongTinNH);

      const response = await fetch(
        `https://api-merchant.payos.vn/v2/payment-requests/${orderCode}`,
        {
          method: 'GET',
          headers: {
            'x-client-id': clientId,
            'x-api-key': apiKey,
          },
        }
      );

      const payosInfo = await response.json();
      if (payosInfo && payosInfo.code === '00' && payosInfo.data) {
        const pData = payosInfo.data;
        const pStatus = String(pData.status || 'PENDING').toUpperCase();
        const hasAnyMoney =
          pStatus === 'PAID' ||
          pStatus === 'UNDERPAID' ||
          Number(pData.amountPaid || 0) > 0 ||
          (Array.isArray(pData.transactions) && pData.transactions.length > 0);

        if (hasAnyMoney) {
          const syncRes = await syncPayOSOrderTransactions(
            giaoDich.MaHD,
            Number(orderCode),
            pData
          );

          const isOrderPaid = pStatus === 'PAID' || syncRes.isInvoiceFullyPaid;
          const isPartial =
            !isOrderPaid &&
            (pStatus === 'UNDERPAID' || syncRes.amountPaid > 0);

          return res.status(200).json({
            success: true,
            paid: isOrderPaid,
            partialPaid: isPartial,
            status: pStatus,
            orderCode: Number(orderCode),
            amountPaid: syncRes.amountPaid,
            amountRemaining: syncRes.amountRemaining,
            newlyRecordedAmount: syncRes.newlyRecordedAmount,
            tienDaTra: syncRes.totalPaid,
            conNo: syncRes.conNo,
            tienThua: syncRes.tienThua,
            message: isOrderPaid
              ? syncRes.conNo > 0
                ? `Đã xác thực thanh toán đợt này thành công! Hóa đơn còn nợ ${syncRes.conNo.toLocaleString('vi-VN')} đ.`
                : 'Xác thực chuyển khoản tự động thành công! Hóa đơn đã trả đủ.'
              : `Đã nhận thanh toán một phần ${syncRes.amountPaid.toLocaleString('vi-VN')} đ! Hóa đơn còn nợ ${syncRes.conNo.toLocaleString('vi-VN')} đ.`,
          });
        }

        return res.status(200).json({
          success: true,
          paid: false,
          partialPaid: false,
          orderCode: Number(orderCode),
          status: pStatus,
          tienDaTra: Number(hoaDonHienTai?.TienDaTra || 0),
          conNo: Math.max(
            0,
            tongTienHD - Number(hoaDonHienTai?.TienDaTra || 0)
          ),
        });
      }

      return res.status(200).json({
        success: true,
        paid: false,
        partialPaid: false,
        orderCode: Number(orderCode),
        status: payosInfo?.data?.status || 'PENDING',
        tienDaTra: Number(hoaDonHienTai?.TienDaTra || 0),
        conNo: Math.max(
          0,
          tongTienHD - Number(hoaDonHienTai?.TienDaTra || 0)
        ),
      });
    } catch (error) {
      console.error('Lỗi kiemTraTrangThaiPayOS:', error);
      return res.status(200).json({
        success: true,
        paid: false,
        partialPaid: false,
        status: 'PENDING',
      });
    }
  },

  // 8. POST /api/thanh-toan/tien-mat/yeu-cau
  guiYeuCauTraTienMat: async (req, res) => {
    try {
      const currentUser = await getCurrentUserFromDB(req);
      if (!currentUser) {
        return res.status(401).json({
          success: false,
          message: 'Vui lòng đăng nhập',
        });
      }

      const { MaHD, SoTien, GhiChu, MinhChung } = req.body;
      const hoaDon = await HoaDonModel.getById(MaHD);
      if (!hoaDon) {
        return res.status(404).json({
          success: false,
          message: 'Không tìm thấy hóa đơn',
        });
      }

      const { allowedRoomIds } = await getAccessibleRoomsAndKhu(currentUser);
      if (!allowedRoomIds.includes(Number(hoaDon.MaPhong))) {
        return res.status(403).json({
          success: false,
          message: 'Bạn không có quyền thao tác trên hóa đơn này',
        });
      }

      const conNo = Math.max(
        0,
        Math.round(Number(hoaDon.TongTien) - Number(hoaDon.TienDaTra))
      );
      if (conNo <= 0) {
        return res.status(400).json({
          success: false,
          message: 'Hóa đơn này đã được thanh toán đủ!',
        });
      }

      const soTienTra =
        SoTien && Number(SoTien) > 0 ? Math.round(Number(SoTien)) : conNo;

      if (soTienTra > conNo) {
        return res.status(400).json({
          success: false,
          message: `Số tiền báo trả không được vượt quá số tiền còn nợ (${conNo.toLocaleString('vi-VN')} đ)!`,
        });
      }

      const maTT = await ThanhToanModel.create({
        MaHD: hoaDon.MaHD,
        SoTien: soTienTra,
        PhuongThuc: 'TienMat',
        OrderCode: null,
        MinhChung: MinhChung || null,
        GhiChu: GhiChu || 'Người thuê báo trả tiền mặt trực tiếp',
        TrangThai: 'ChoXacNhan',
      });

      return res.status(201).json({
        success: true,
        message:
          'Đã gửi yêu cầu xác nhận trả tiền mặt. Chủ trọ / Quản lý sẽ kiểm tra và xác nhận!',
        data: { MaTT: maTT },
      });
    } catch (error) {
      console.error('Lỗi guiYeuCauTraTienMat:', error);
      return res.status(500).json({
        success: false,
        message: 'Lỗi máy chủ khi gửi yêu cầu trả tiền mặt',
      });
    }
  },

  // 9. POST /api/thanh-toan/xac-nhan-truc-tiep
  thuTienMatTrucTiep: async (req, res) => {
    try {
      const currentUser = await getCurrentUserFromDB(req);
      const role = String(currentUser?.Quyen || '').trim();
      if (
        !['ChuTro', 'QuanLy', 'Admin'].includes(role) &&
        Number(currentUser?.MaND) !== 1
      ) {
        return res.status(403).json({
          success: false,
          message:
            'Chỉ Chủ trọ hoặc Quản lý khu trọ mới có quyền xác nhận thu tiền!',
        });
      }

      const {
        MaHD,
        SoTien,
        PhuongThuc = 'TienMat',
        OrderCode = null,
        GhiChu,
        MinhChung,
      } = req.body;
      const hoaDon = await HoaDonModel.getById(MaHD);
      if (!hoaDon) {
        return res.status(404).json({
          success: false,
          message: 'Không tìm thấy hóa đơn',
        });
      }

      const { allowedRoomIds } = await getAccessibleRoomsAndKhu(currentUser);
      if (!allowedRoomIds.includes(Number(hoaDon.MaPhong))) {
        return res.status(403).json({
          success: false,
          message:
            'Bạn không có quyền xác nhận thanh toán cho phòng thuộc khu trọ khác!',
        });
      }

      const conNo = Math.max(
        0,
        Math.round(Number(hoaDon.TongTien) - Number(hoaDon.TienDaTra))
      );
      if (conNo <= 0) {
        return res.status(400).json({
          success: false,
          message: 'Hóa đơn này đã được thanh toán đủ!',
        });
      }

      const soTienThu =
        SoTien && Number(SoTien) > 0 ? Math.round(Number(SoTien)) : conNo;

      if (soTienThu <= 0) {
        return res.status(400).json({
          success: false,
          message: 'Số tiền xác nhận thu phải lớn hơn 0',
        });
      }

      if (soTienThu > conNo) {
        return res.status(400).json({
          success: false,
          message: `Số tiền xác nhận thu (${soTienThu.toLocaleString('vi-VN')} đ) không được vượt quá công nợ hiện tại (${conNo.toLocaleString('vi-VN')} đ)!`,
        });
      }

      const nguoiXacNhan = isLandlordRole(currentUser) ? 'Chủ trọ' : 'Quản lý';
      const maTT = await ThanhToanModel.create({
        MaHD: hoaDon.MaHD,
        SoTien: soTienThu,
        PhuongThuc,
        OrderCode: OrderCode ? Number(OrderCode) : null,
        MinhChung: MinhChung || null,
        GhiChu:
          GhiChu ||
          `${nguoiXacNhan} xác nhận đã thu ${
            PhuongThuc === 'TienMat' ? 'tiền mặt' : 'chuyển khoản'
          }`,
        TrangThai: 'ThanhCong',
      });

      const totalPaid = await syncHoaDonTienDaTra(hoaDon.MaHD);

      // Tự động hủy và dọn các mã QR PayOS cũ đang chờ để không còn bị lệch số tiền như P.210
      await cancelAndCleanupPendingPayOSForInvoice(
        hoaDon.MaHD,
        'Đã ghi nhận thu tiền mặt trực tiếp'
      );

      return res.status(201).json({
        success: true,
        message:
          'Đã xác nhận trả tiền và cập nhật công nợ hóa đơn thành công!',
        data: {
          MaTT: maTT,
          TienDaTraMoi: totalPaid,
        },
      });
    } catch (error) {
      console.error('Lỗi thuTienMatTrucTiep:', error);
      return res.status(500).json({
        success: false,
        message: 'Lỗi máy chủ khi xác nhận thu tiền mặt: ' + error.message,
      });
    }
  },

  // 10. PUT /api/thanh-toan/duyet/:maTT
  duyetGiaoDichThanhToan: async (req, res) => {
    try {
      const currentUser = await getCurrentUserFromDB(req);
      const role = String(currentUser?.Quyen || '').trim();
      if (
        !['ChuTro', 'QuanLy', 'Admin'].includes(role) &&
        Number(currentUser?.MaND) !== 1
      ) {
        return res.status(403).json({
          success: false,
          message:
            'Chỉ Chủ trọ hoặc Quản lý mới được quyền duyệt xác nhận trả tiền!',
        });
      }

      const maTT = Number(req.params.maTT);
      const { TrangThai, GhiChu } = req.body;

      if (!['ThanhCong', 'TuChoi'].includes(TrangThai)) {
        return res.status(400).json({
          success: false,
          message:
            'Trạng thái duyệt không hợp lệ (Chỉ nhận ThanhCong hoặc TuChoi)',
        });
      }

      const giaoDich = await ThanhToanModel.getById(maTT);
      if (!giaoDich) {
        return res.status(404).json({
          success: false,
          message: 'Không tìm thấy giao dịch thanh toán',
        });
      }

      if (giaoDich.TrangThai !== 'ChoXacNhan' && giaoDich.TrangThai !== '0') {
        return res.status(400).json({
          success: false,
          message: 'Giao dịch này đã được xử lý trước đó!',
        });
      }

      const hoaDon = await HoaDonModel.getById(giaoDich.MaHD);
      if (!hoaDon) {
        return res.status(404).json({
          success: false,
          message: 'Không tìm thấy hóa đơn liên kết với giao dịch này',
        });
      }

      const { allowedRoomIds } = await getAccessibleRoomsAndKhu(currentUser);
      if (!allowedRoomIds.includes(Number(hoaDon.MaPhong))) {
        return res.status(403).json({
          success: false,
          message: 'Bạn không có quyền xác nhận giao dịch của khu trọ khác!',
        });
      }

      // Chặn duyệt tay cho đơn PayOS tự động và chặn duyệt vượt quá công nợ hiện tại
      if (TrangThai === 'ThanhCong') {
        if (isPayOSAutoTransaction(giaoDich)) {
          return res.status(400).json({
            success: false,
            message:
              'Giao dịch QR PayOS được xác thực tự động khi tiền vào tài khoản. Không duyệt tay giao dịch này (hãy chọn Từ chối nếu muốn hủy mã QR cũ)!',
          });
        }

        const conNo = Math.max(
          0,
          Math.round(Number(hoaDon.TongTien) - Number(hoaDon.TienDaTra))
        );
        if (Math.round(Number(giaoDich.SoTien)) > conNo) {
          return res.status(400).json({
            success: false,
            message: `Không thể duyệt! Số tiền giao dịch (${Number(giaoDich.SoTien).toLocaleString('vi-VN')} đ) lớn hơn công nợ hiện tại (${conNo.toLocaleString('vi-VN')} đ).`,
          });
        }
      }

      // Nếu Từ chối một mã QR PayOS cũ -> gọi API hủy luôn trên PayOS cho sạch
      if (TrangThai === 'TuChoi' && isPayOSAutoTransaction(giaoDich)) {
        const oc = extractOrderCode(
          giaoDich.OrderCode ?? giaoDich.orderCode,
          giaoDich.GhiChu,
          giaoDich.MinhChung
        );
        if (oc) {
          const rawThongTinNH = await ThongTinThanhToanModel.getPrimary();
          const { clientId, apiKey } = resolvePayOSCredentials(rawThongTinNH);
          await cancelPayOSOrderSafe(oc, clientId, apiKey, 'Quản lý hủy mã QR chờ');
        }
      }

      const nguoiDuyet = isLandlordRole(currentUser) ? 'Chủ trọ' : 'Quản lý';
      const ghiChuMoi = GhiChu
        ? `${giaoDich.GhiChu ? giaoDich.GhiChu + ' | ' : ''}${GhiChu}`
        : `${giaoDich.GhiChu ? giaoDich.GhiChu + ' | ' : ''}${nguoiDuyet} đã ${
            TrangThai === 'ThanhCong'
              ? 'xác nhận nhận tiền'
              : 'từ chối giao dịch'
          }`;

      await ThanhToanModel.updateStatus(maTT, {
        TrangThai,
        GhiChu: ghiChuMoi,
        NgayTT: TrangThai === 'ThanhCong',
      });

      const totalPaid = await syncHoaDonTienDaTra(giaoDich.MaHD);

      // Nếu duyệt thành công khoản thủ công -> hủy các mã QR PayOS cũ để không lệch công nợ
      if (TrangThai === 'ThanhCong') {
        await cancelAndCleanupPendingPayOSForInvoice(
          giaoDich.MaHD,
          'Đã xác nhận thanh toán thủ công'
        );
      }

      return res.status(200).json({
        success: true,
        message:
          TrangThai === 'ThanhCong'
            ? 'Xác nhận người thuê đã trả tiền thành công!'
            : 'Đã từ chối giao dịch thanh toán!',
        data: {
          MaTT: maTT,
          TrangThai,
          TienDaTraMoi: totalPaid,
        },
      });
    } catch (error) {
      console.error('Lỗi duyetGiaoDichThanhToan:', error);
      return res.status(500).json({
        success: false,
        message:
          'Lỗi máy chủ khi duyệt xác nhận thanh toán: ' + error.message,
      });
    }
  },
};

module.exports = ThanhToanController;
````

## File: src/app/controllers/theRaVao.controller.js
````javascript
// server/src/app/controllers/theRaVao.controller.js
const TheRaVaoService = require("../../services/theRaVao.service");

const TheRaVaoController = {
  // === IoT ESP32 ===
  async iotQuetThe(req, res) {
    try {
      const result = await TheRaVaoService.xacThucQuetThe(req.body);
      return res.status(200).json(result);
    } catch (error) {
      console.error("[IoT quetThe]", error.message);
      return res
        .status(500)
        .json({ allow: false, reasonCode: "SERVER_ERROR", message: "Hệ thống đang bận." });
    }
  },

  async iotLayLenhGhi(req, res) {
    try {
      const maKhu = Number(req.query.maKhu);
      const data = await TheRaVaoService.layLenhGhiThe(maKhu);
      return res.status(200).json(data);
    } catch (error) {
      return res
        .status(500)
        .json({ openDoor: false, hasJob: false, message: error.message });
    }
  },

  async iotXacNhanGhi(req, res) {
    try {
      const data = await TheRaVaoService.xacNhanGhiThe(req.body);
      return res
        .status(200)
        .json({ success: true, message: "Kích hoạt thẻ thành công", data });
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ success: false, message: error.message });
    }
  },

  // === Mở cổng bằng NFC điện thoại (Khách thuê, Quản lý, Chủ trọ) ===
  async moCuaBangNFC(req, res) {
    try {
      const data = await TheRaVaoService.moCuaBangNFC(req.user, req.body);
      return res.status(200).json({ success: true, ...data });
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ success: false, message: error.message });
    }
  },

  // === Người thuê ===
  async getTheCuaToi(req, res) {
    try {
      const data = await TheRaVaoService.getThongTinTheCuaToi(req.user, req.query);
      return res.status(200).json({ success: true, data });
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ success: false, message: error.message });
    }
  },

  async yeuCauCapLai(req, res) {
    try {
      const data = await TheRaVaoService.yeuCauCapLaiThe(req.user, req.body);
      return res.status(200).json({
        success: true,
        message: "Đã gửi yêu cầu cấp lại thẻ và tạm khóa thẻ cũ.",
        data,
      });
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ success: false, message: error.message });
    }
  },

  // === Chủ trọ & Quản lý ===
  async getLichSuRaVao(req, res) {
    try {
      const result = await TheRaVaoService.getLichSuRaVao(req.user, req.query);
      return res.status(200).json({ success: true, ...result });
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ success: false, message: error.message });
    }
  },

  async getDanhSachThe(req, res) {
    try {
      const result = await TheRaVaoService.getDanhSachThe(req.user, req.query);
      return res.status(200).json({ success: true, ...result });
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ success: false, message: error.message });
    }
  },

  async getNguoiChuaCoThe(req, res) {
    try {
      const result = await TheRaVaoService.getNguoiChuaCoThe(req.user, req.query);
      return res.status(200).json({ success: true, ...result });
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ success: false, message: error.message });
    }
  },

  async getChiTietThe(req, res) {
    try {
      const data = await TheRaVaoService.getChiTietThe(req.user, Number(req.params.maThe));
      return res.status(200).json({ success: true, data });
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ success: false, message: error.message });
    }
  },

  async batDauPhienGhi(req, res) {
    try {
      const data = await TheRaVaoService.batDauPhienGhi(req.user, req.body);
      return res.status(200).json({ success: true, ...data });
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ success: false, message: error.message });
    }
  },

  async getTrangThaiPhienGhi(req, res) {
    try {
      const data = await TheRaVaoService.getTrangThaiPhienGhi(req.params.sessionId);
      return res.status(200).json({ success: true, data });
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ success: false, message: error.message });
    }
  },

  async huyPhienGhi(req, res) {
    try {
      const data = await TheRaVaoService.huyPhienGhi(req.params.sessionId);
      return res.status(200).json({ success: true, data });
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ success: false, message: error.message });
    }
  },

  async khoaThe(req, res) {
    try {
      const data = await TheRaVaoService.khoaThe(
        req.user,
        Number(req.params.maThe),
        req.body?.lyDo
      );
      return res
        .status(200)
        .json({ success: true, message: "Đã khóa thẻ thành công!", data });
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ success: false, message: error.message });
    }
  },

  async xoaThe(req, res) {
    try {
      const data = await TheRaVaoService.xoaThe(req.user, Number(req.params.maThe));
      return res
        .status(200)
        .json({ success: true, message: "Đã xóa thẻ thành công!", data });
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ success: false, message: error.message });
    }
  },

  async iotKiemTraMatKhau(req, res) {
    try {
      const result = await TheRaVaoService.xacThucMatKhau(req.body);
      return res.status(200).json(result);
    } catch (error) {
      return res.status(500).json({ allow: false, message: error.message });
    }
  },async iotKiemTraMatKhau(req, res) {
    try {
      const result = await TheRaVaoService.xacThucMatKhau(req.body);
      return res.status(200).json(result);
    } catch (error) {
      console.error("[IoT kiemTraMatKhau]", error.message);
      return res
        .status(500)
        .json({ allow: false, message: "Hệ thống đang bận." });
    }
  },
  // Thêm vào nhóm === IoT ESP32 === trong TheRaVaoController
  async iotCanhBaoAnNinh(req, res) {
    try {
      const data = await TheRaVaoService.ghiNhanCanhBaoAnNinh(req.body);
      return res.status(200).json({ success: true, data });
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ success: false, message: error.message });
    }
  },

  async getCanhBaoAnNinh(req, res) {
    try {
      const data = await TheRaVaoService.getCanhBaoAnNinh(req.user, req.query);
      return res.status(200).json({ success: true, data });
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ success: false, message: error.message });
    }
  },

  async anCanhBaoAnNinh(req, res) {
    try {
      const data = await TheRaVaoService.anCanhBaoAnNinh(
        req.user,
        Number(req.params.alertId)
      );
      return res.status(200).json({ success: true, data });
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ success: false, message: error.message });
    }
  },
};

module.exports = TheRaVaoController;
````

## File: src/app/controllers/thongBao.controller.js
````javascript
// server/src/app/controllers/thongBao.controller.js
const ThongBaoService = require("../../services/thongBao.service");
const {
  emitThongBaoMoi,
  emitPhanHoiMoi,
  emitXoaThongBao,
} = require("../../services/socket.service");

const MA_LTB_DAT_COC = 6;

// Chuẩn hóa người gửi cho thông báo đặt cọc tự động (tránh hiện tên Chủ trọ do mượn NDGui = 1)
const normalizeNotificationSender = (item) => {
  if (!item || typeof item !== "object") return item;

  const isDepositNoti =
    Number(item.MaLTB) === MA_LTB_DAT_COC ||
    String(item.TenLTB || "").toLowerCase().includes("đặt cọc");

  if (!isDepositNoti) return item;

  return {
    ...item,
    TenNguoiGui: "Hệ thống Đặt cọc",
    QuyenNguoiGui: "HeThong",
  };
};

const ThongBaoController = {
  // GET /api/thong-bao/metadata
  async getMetadata(req, res) {
    try {
      const data = await ThongBaoService.getMetadata(req.user);
      return res.status(200).json({ success: true, data });
    } catch (error) {
      return res.status(error.statusCode || 500).json({
        success: false,
        message:
          error.message || "Lỗi máy chủ khi tải dữ liệu phân quyền thông báo.",
      });
    }
  },

  // GET /api/thong-bao?keyword=...&maLTB=...&tab=da_gui
  async getDanhSach(req, res) {
    try {
      const data = await ThongBaoService.searchThongBao(req.user, req.query);
      const normalized = Array.isArray(data)
        ? data.map(normalizeNotificationSender)
        : data;
      return res.status(200).json({ success: true, data: normalized });
    } catch (error) {
      return res.status(error.statusCode || 500).json({
        success: false,
        message: error.message || "Lỗi khi tìm kiếm thông báo.",
      });
    }
  },

  // GET /api/thong-bao/cua-toi
  async getThongBaoCuaToi(req, res) {
    try {
      const data = await ThongBaoService.getThongBaoCuaToi(req.user, req.query);
      const normalized =
        data && Array.isArray(data.items)
          ? {
              ...data,
              items: data.items.map(normalizeNotificationSender),
            }
          : data;
      return res.status(200).json({ success: true, data: normalized });
    } catch (error) {
      return res.status(error.statusCode || 500).json({
        success: false,
        message: error.message || "Lỗi khi tải thông báo cá nhân.",
      });
    }
  },

  // POST /api/thong-bao/phan-anh (Dành cho Khách thuê gửi báo cáo sự cố / phản ánh)
  async taoPhanAnhKhachThue(req, res) {
    try {
      const { thongBao, dsNguoiNhan } =
        await ThongBaoService.createPhanAnhKhachThue(req.user, req.body);

      emitThongBaoMoi(dsNguoiNhan, thongBao);

      return res.status(201).json({
        success: true,
        message: "Đã gửi phản ánh / báo cáo sự cố tới Ban quản lý!",
        data: thongBao,
      });
    } catch (error) {
      return res.status(error.statusCode || 500).json({
        success: false,
        message: error.message || "Lỗi khi gửi phản ánh.",
      });
    }
  },

  // GET /api/thong-bao/:maTB/chi-tiet
  async getChiTiet(req, res) {
    try {
      const maTB = Number(req.params.maTB);
      const data = await ThongBaoService.getChiTietThongBao(req.user, maTB);
      const normalized = normalizeNotificationSender(data);
      return res.status(200).json({ success: true, data: normalized });
    } catch (error) {
      return res.status(error.statusCode || 500).json({
        success: false,
        message: error.message || "Lỗi khi tải chi tiết thông báo.",
      });
    }
  },

  // POST /api/thong-bao
  async taoThongBao(req, res) {
    try {
      const { thongBao, dsNguoiNhan } = await ThongBaoService.createThongBao(
        req.user,
        req.body,
      );

      emitThongBaoMoi(dsNguoiNhan, thongBao);

      return res.status(201).json({
        success: true,
        message: `Đã phát thông báo thành công tới ${dsNguoiNhan.length} người nhận.`,
        data: thongBao,
      });
    } catch (error) {
      return res.status(error.statusCode || 500).json({
        success: false,
        message: error.message || "Lỗi khi tạo thông báo.",
      });
    }
  },

  // POST /api/thong-bao/:maTB/tra-loi
  async traLoiThongBao(req, res) {
    try {
      const maTB = Number(req.params.maTB);
      const { phanHoi, rootMaTB, dsNguoiNhan } =
        await ThongBaoService.replyThongBao(req.user, maTB, req.body);

      emitPhanHoiMoi(dsNguoiNhan, { rootMaTB, phanHoi });

      return res.status(201).json({
        success: true,
        message: "Đã gửi phản hồi thành công.",
        data: phanHoi,
      });
    } catch (error) {
      return res.status(error.statusCode || 500).json({
        success: false,
        message: error.message || "Lỗi khi gửi phản hồi thông báo.",
      });
    }
  },

  // PATCH /api/thong-bao/:maTB/da-doc
  async danhDauDaDoc(req, res) {
    try {
      const maTB = Number(req.params.maTB);
      const data = await ThongBaoService.markAsRead(req.user, maTB);
      return res.status(200).json({ success: true, data });
    } catch (error) {
      return res.status(error.statusCode || 500).json({
        success: false,
        message: error.message || "Lỗi khi đánh dấu đã đọc.",
      });
    }
  },

  // PATCH /api/thong-bao/da-doc-tat-ca
  async danhDauDaDocTatCa(req, res) {
    try {
      const data = await ThongBaoService.markAllAsRead(req.user);
      return res.status(200).json({
        success: true,
        message: "Đã đánh dấu đọc tất cả thông báo.",
        data,
      });
    } catch (error) {
      return res.status(error.statusCode || 500).json({
        success: false,
        message: error.message || "Lỗi khi đánh dấu đã đọc tất cả.",
      });
    }
  },

  // DELETE /api/thong-bao/:maTB
  async xoaThongBao(req, res) {
    try {
      const { maTB } = req.params;
      const result = await ThongBaoService.deleteThongBao(
        req.user,
        Number(maTB),
      );

      emitXoaThongBao(result.MaTB);

      return res.status(200).json({
        success: true,
        message: "Đã xóa thông báo thành công.",
        data: result,
      });
    } catch (error) {
      return res.status(error.statusCode || 500).json({
        success: false,
        message: error.message || "Lỗi khi xóa thông báo.",
      });
    }
  },
};

module.exports = ThongBaoController;
````

## File: src/app/controllers/thongKe.controller.js
````javascript
// server/src/app/controllers/thongKe.controller.js
const KhuTroModel = require('../models/khuTro.model');
const PhongTroModel = require('../models/phongTro.model');
const HoaDonModel = require('../models/hoaDon.model');
const ChiSoDienNuocModel = require('../models/chiSoDienNuoc.model');
const GiaDienNuocModel = require('../models/giaDienNuoc.model');
const HopDongThueModel = require('../models/hopDong.model');
const ChiTietHopDongThueModel = require('../models/chiTietHopDong.model');
const ThongTinCaNhanModel = require('../models/thongTinCaNhan.model');
const ThanhToanModel = require('../models/thanhToan.model');

// Chuẩn hóa giá trị ngày từ MySQL (Date hoặc String) về chuỗi YYYY-MM-DD
const toYMD = (val) => {
  if (!val) return '';
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    const y = val.getFullYear();
    const m = String(val.getMonth() + 1).padStart(2, '0');
    const d = String(val.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return String(val).slice(0, 10);
};

// Sinh danh sách các tháng liên tục định dạng YYYY-MM
const buildMonthRange = (tuThang, denThang, soThangDefault = 6) => {
  const now = new Date();
  let endYear = now.getFullYear();
  let endMonth = now.getMonth() + 1;

  if (denThang && /^\d{4}-\d{2}$/.test(String(denThang).trim())) {
    const [y, m] = String(denThang).trim().split('-').map(Number);
    endYear = y;
    endMonth = m;
  }

  let startYear = endYear;
  let startMonth = endMonth - ((Number(soThangDefault) || 6) - 1);
  while (startMonth <= 0) {
    startMonth += 12;
    startYear -= 1;
  }

  if (tuThang && /^\d{4}-\d{2}$/.test(String(tuThang).trim())) {
    const [y, m] = String(tuThang).trim().split('-').map(Number);
    startYear = y;
    startMonth = m;
  }

  const months = [];
  let curY = startYear;
  let curM = startMonth;
  let guard = 0;

  while (
    (curY < endYear || (curY === endYear && curM <= endMonth)) &&
    guard < 24
  ) {
    const ym = `${curY}-${String(curM).padStart(2, '0')}`;
    const label = `T${String(curM).padStart(2, '0')}/${String(curY).slice(-2)}`;
    months.push({ thangNam: ym, nhan: label });
    curM += 1;
    if (curM > 12) {
      curM = 1;
      curY += 1;
    }
    guard += 1;
  }

  if (months.length === 0) {
    const ym = `${endYear}-${String(endMonth).padStart(2, '0')}`;
    months.push({
      thangNam: ym,
      nhan: `T${String(endMonth).padStart(2, '0')}/${String(endYear).slice(-2)}`,
    });
  }

  return {
    months,
    tuThangApDung: months[0].thangNam,
    denThangApDung: months[months.length - 1].thangNam,
  };
};

// Gọi hàm Model an toàn: ưu tiên hàm lọc chuyên biệt, tự động lùi về getAll/findAll + lọc bằng JS nếu Model chưa tách hàm riêng
const fetchFromModel = async (
  model,
  specificMethods = [],
  specificArgs = [],
  fallbackFilter = null
) => {
  try {
    if (!model) return [];

    for (const methodName of specificMethods) {
      if (typeof model[methodName] === 'function') {
        const rows = await model[methodName](...specificArgs);
        return Array.isArray(rows) ? rows : [];
      }
    }

    for (const allMethod of ['getAll', 'findAll']) {
      if (typeof model[allMethod] === 'function') {
        const rows = await model[allMethod]();
        const list = Array.isArray(rows) ? rows : [];
        return typeof fallbackFilter === 'function'
          ? list.filter(fallbackFilter)
          : list;
      }
    }

    return [];
  } catch (err) {
    console.error('Lỗi gọi model thống kê:', err.message);
    return [];
  }
};

const ThongKeController = {
  // 1. [GET] /api/thong-ke/quan-ly
  // Dùng cho Chủ trọ (ChuTro) và Quản lý cơ sở (QuanLy)
  getThongKeQuanLy: async (req, res) => {
    try {
      const {
        maKhu = '',
        soThang = '6',
        tuThang = '',
        denThang = '',
      } = req.query;

      const quyen = req.user?.quyen || req.user?.Quyen || 'ChuTro';
      const maND = Number(
        req.user?.maND || req.user?.MaND || req.query?.maND || 0
      );

      const { months, tuThangApDung, denThangApDung } = buildMonthRange(
        tuThang,
        denThang,
        Number(soThang) || 6
      );
      const monthKeys = new Set(months.map((m) => m.thangNam));
      const thangHienTai = months[months.length - 1].thangNam;

      // Bước 1: Lấy danh sách khu trọ theo quyền và các bảng danh mục dùng chung
      const [allKhusRaw, dsGiaDienNuocRaw, dsThongTinCaNhan] =
        await Promise.all([
          quyen === 'QuanLy' && maND > 0
            ? fetchFromModel(
                KhuTroModel,
                ['getByMaND', 'findByMaND'],
                [maND],
                (k) => Number(k.MaND) === maND
              )
            : fetchFromModel(KhuTroModel),
          fetchFromModel(GiaDienNuocModel),
          fetchFromModel(ThongTinCaNhanModel),
        ]);

      const allKhus = [...allKhusRaw].sort(
        (a, b) => Number(a.MaKhu) - Number(b.MaKhu)
      );
      const dsGiaDienNuoc = [...dsGiaDienNuocRaw].sort((a, b) =>
        toYMD(b.NgayApDung).localeCompare(toYMD(a.NgayApDung))
      );

      const selectedKhus = maKhu
        ? allKhus.filter((k) => Number(k.MaKhu) === Number(maKhu))
        : allKhus;
      const selectedKhuIdList = selectedKhus.map((k) => Number(k.MaKhu));
      const selectedKhuIds = new Set(selectedKhuIdList);

      // Bước 2: Lấy danh sách phòng thuộc các khu đã chọn qua PhongTroModel
      const allowedRoomsRaw =
        selectedKhuIdList.length > 0
          ? await fetchFromModel(
              PhongTroModel,
              ['getByMaKhuIds', 'getByMaKhuList'],
              [selectedKhuIdList],
              (r) => selectedKhuIds.has(Number(r.MaKhu))
            )
          : [];

      const allowedRooms = [...allowedRoomsRaw]
        .filter((r) => selectedKhuIds.has(Number(r.MaKhu)))
        .sort(
          (a, b) =>
            Number(a.MaKhu) - Number(b.MaKhu) ||
            String(a.TenPhong || '').localeCompare(
              String(b.TenPhong || ''),
              'vi'
            )
        );

      const allowedRoomIds = allowedRooms.map((r) => Number(r.MaPhong));
      const roomMap = new Map(
        allowedRooms.map((r) => [Number(r.MaPhong), r])
      );
      const khuMap = new Map(allKhus.map((k) => [Number(k.MaKhu), k]));
      const profileMap = new Map(
        dsThongTinCaNhan.map((tt) => [Number(tt.MaND), tt])
      );

      // Bước 3: Lấy hóa đơn, chỉ số điện nước, hợp đồng, chi tiết hợp đồng từ các Model độc lập
      const [dsHoaDonRaw, dsChiSoRaw, dsHopDongRaw, dsChiTietHDRaw] =
        await Promise.all([
          allowedRoomIds.length > 0
            ? fetchFromModel(
                HoaDonModel,
                ['getByMaPhongList', 'getByRoomIds'],
                [allowedRoomIds],
                (hd) => roomMap.has(Number(hd.MaPhong))
              )
            : Promise.resolve([]),
          allowedRoomIds.length > 0
            ? fetchFromModel(
                ChiSoDienNuocModel,
                ['getByMaPhongList', 'getByRoomIds'],
                [allowedRoomIds],
                (cs) => roomMap.has(Number(cs.MaPhong))
              )
            : Promise.resolve([]),
          allowedRoomIds.length > 0
            ? fetchFromModel(
                HopDongThueModel,
                ['getByMaPhongList', 'getByRoomIds'],
                [allowedRoomIds],
                (hdt) => roomMap.has(Number(hdt.MaPhong))
              )
            : Promise.resolve([]),
          fetchFromModel(ChiTietHopDongThueModel),
        ]);

      const dsHoaDon = dsHoaDonRaw
        .filter((hd) => roomMap.has(Number(hd.MaPhong)))
        .map((hd) => ({ ...hd, NgayTinhStr: toYMD(hd.NgayTinh) }))
        .sort(
          (a, b) =>
            b.NgayTinhStr.localeCompare(a.NgayTinhStr) ||
            Number(b.MaHD) - Number(a.MaHD)
        );

      const dsChiSo = dsChiSoRaw
        .filter((cs) => roomMap.has(Number(cs.MaPhong)))
        .map((cs) => ({ ...cs, NgayGhiStr: toYMD(cs.NgayGhi) }))
        .sort(
          (a, b) =>
            b.NgayGhiStr.localeCompare(a.NgayGhiStr) ||
            Number(b.MaCS) - Number(a.MaCS)
        );

      const dsHopDong = dsHopDongRaw
        .filter((hdt) => roomMap.has(Number(hdt.MaPhong)))
        .map((hdt) => ({
          ...hdt,
          NgayBDStr: toYMD(hdt.NgayBD),
          NgayKTStr: toYMD(hdt.NgayKT),
        }))
        .sort((a, b) => Number(b.MaHDT) - Number(a.MaHDT));

      // Bước 4: Lấy giao dịch thanh toán qua ThanhToanModel
      const maHDList = dsHoaDon.map((h) => Number(h.MaHD));
      const maHDSet = new Set(maHDList);
      const dsThanhToanRaw =
        typeof ThanhToanModel?.getAll === 'function' ||
        typeof ThanhToanModel?.findAll === 'function'
          ? await fetchFromModel(ThanhToanModel)
          : maHDList.length > 0
            ? await fetchFromModel(
                ThanhToanModel,
                ['getByMaHDList'],
                [maHDList]
              )
            : [];

      // A. THỐNG KÊ TÌNH TRẠNG PHÒNG
      const tongSoPhong = allowedRooms.length;
      const rentedRooms = allowedRooms.filter(
        (r) => r.TrangThai === 'DangThue'
      );
      const rentedRoomIds = new Set(
        rentedRooms.map((r) => Number(r.MaPhong))
      );
      const phongDangThue = rentedRooms.length;
      const phongTrong = allowedRooms.filter(
        (r) => r.TrangThai === 'Trong'
      ).length;
      const phongBaoTri = allowedRooms.filter(
        (r) => r.TrangThai === 'BaoTri'
      ).length;
      const tyLeLapDay =
        tongSoPhong > 0 ? Math.round((phongDangThue / tongSoPhong) * 100) : 0;

      const tinhTrangPhongTheoKhu = selectedKhus.map((khu) => {
        const roomsInKhu = allowedRooms.filter(
          (r) => Number(r.MaKhu) === Number(khu.MaKhu)
        );
        const dangThue = roomsInKhu.filter(
          (r) => r.TrangThai === 'DangThue'
        ).length;
        const trong = roomsInKhu.filter((r) => r.TrangThai === 'Trong').length;
        const baoTri = roomsInKhu.filter(
          (r) => r.TrangThai === 'BaoTri'
        ).length;
        return {
          MaKhu: khu.MaKhu,
          TenKhu: khu.TenKhu,
          TongPhong: roomsInKhu.length,
          DangThue: dangThue,
          Trong: trong,
          BaoTri: baoTri,
          TyLeLapDay:
            roomsInKhu.length > 0
              ? Math.round((dangThue / roomsInKhu.length) * 100)
              : 0,
        };
      });

      // B. THỐNG KÊ DOANH THU & CÔNG NỢ
      const hoaDonTrongKy = dsHoaDon.filter((hd) =>
        monthKeys.has(hd.NgayTinhStr.slice(0, 7))
      );

      let tongPhaiThu = 0;
      let tongThucThu = 0;
      let tongCongNo = 0;
      let coCauTienPhong = 0;
      let coCauTienDien = 0;
      let coCauTienNuoc = 0;
      let coCauTienPhuPhi = 0;
      let coCauTienPhatSinh = 0;

      for (const hd of hoaDonTrongKy) {
        const tong = Number(hd.TongTien) || 0;
        const daTra = Number(hd.TienDaTra) || 0;
        const conNo = Math.max(0, tong - daTra);

        tongPhaiThu += tong;
        tongThucThu += daTra;
        tongCongNo += conNo;

        coCauTienPhong += Number(hd.TienPhong) || 0;
        coCauTienDien += Number(hd.TienDien) || 0;
        coCauTienNuoc += Number(hd.TienNuoc) || 0;
        coCauTienPhuPhi += Number(hd.TienPhuPhi) || 0;
        coCauTienPhatSinh += Number(hd.TienPhatSinh) || 0;
      }

      const tyLeThuHoi =
        tongPhaiThu > 0 ? Math.round((tongThucThu / tongPhaiThu) * 100) : 100;

      const bieuDoDoanhThuCongNo = months.map(({ thangNam, nhan }) => {
        const hdMonth = hoaDonTrongKy.filter(
          (hd) => hd.NgayTinhStr.slice(0, 7) === thangNam
        );
        const phaiThu = hdMonth.reduce(
          (sum, h) => sum + (Number(h.TongTien) || 0),
          0
        );
        const thucThu = hdMonth.reduce(
          (sum, h) => sum + (Number(h.TienDaTra) || 0),
          0
        );
        const congNo = hdMonth.reduce(
          (sum, h) =>
            sum +
            Math.max(
              0,
              (Number(h.TongTien) || 0) - (Number(h.TienDaTra) || 0)
            ),
          0
        );
        return {
          thangNam,
          nhan,
          phaiThu,
          thucThu,
          congNo,
          soHoaDon: hdMonth.length,
        };
      });

      const activeContracts = dsHopDong.filter((hdt) =>
        ['ConHieuLuc', 'DangThue', 'HieuLuc'].includes(String(hdt.TrangThai))
      );
      const activeContractIds = new Set(
        activeContracts.map((hdt) => Number(hdt.MaHDT))
      );
      const dsChiTietActive = dsChiTietHDRaw.filter(
        (ct) => activeContractIds.has(Number(ct.MaHDT)) && !ct.NgayDi
      );

      const daiDienByRoom = new Map();
      for (const hdt of activeContracts) {
        const ctDaiDien =
          dsChiTietActive.find(
            (ct) =>
              Number(ct.MaHDT) === Number(hdt.MaHDT) &&
              String(ct.VaiTro) === 'DaiDien'
          ) ||
          dsChiTietActive.find(
            (ct) => Number(ct.MaHDT) === Number(hdt.MaHDT)
          );
        if (ctDaiDien) {
          const prof = profileMap.get(Number(ctDaiDien.MaND));
          daiDienByRoom.set(Number(hdt.MaPhong), {
            HoTen: prof ? prof.HoTen : 'Khách',
            SDT: prof ? prof.SDT : '',
          });
        }
      }

      const danhSachCongNo = hoaDonTrongKy
        .map((hd) => {
          const tong = Number(hd.TongTien) || 0;
          const daTra = Number(hd.TienDaTra) || 0;
          const conNo = Math.max(0, tong - daTra);
          if (conNo <= 0) return null;

          const room = roomMap.get(Number(hd.MaPhong));
          const khu = room ? khuMap.get(Number(room.MaKhu)) : null;
          const daiDien = daiDienByRoom.get(Number(hd.MaPhong));

          return {
            MaHD: hd.MaHD,
            MaPhong: hd.MaPhong,
            TenPhong: room ? room.TenPhong : '',
            TenKhu: khu ? khu.TenKhu : '',
            NgayTinh: hd.NgayTinhStr,
            KyThang: hd.NgayTinhStr.slice(0, 7),
            TongTien: tong,
            TienDaTra: daTra,
            ConNo: conNo,
            TenKhachDaiDien: daiDien ? daiDien.HoTen : 'Chưa cập nhật',
            SDTKhach: daiDien ? daiDien.SDT : '',
          };
        })
        .filter(Boolean)
        .sort((a, b) => b.ConNo - a.ConNo);

      const soPhongDangNo = new Set(danhSachCongNo.map((item) => item.MaPhong))
        .size;

      // C. THỐNG KÊ NGƯỜI THUÊ & HỢP ĐỒNG
      const uniqueActiveTenantIds = [
        ...new Set(dsChiTietActive.map((ct) => Number(ct.MaND))),
      ];

      let tamTruDaDangKy = 0;
      let tamTruChuaDangKy = 0;
      let tamTruKhac = 0;
      let khachMoiTrongKy = 0;

      for (const ct of dsChiTietActive) {
        const tt = String(ct.TamTru || 'ChuaDangKy');
        if (tt === 'DaDangKy' || tt === '1') tamTruDaDangKy += 1;
        else if (tt === 'ChuaDangKy' || tt === '0') tamTruChuaDangKy += 1;
        else tamTruKhac += 1;

        const ymVao = toYMD(ct.NgayVao).slice(0, 7);
        if (monthKeys.has(ymVao)) {
          khachMoiTrongKy += 1;
        }
      }

      let gioiTinhNam = 0;
      let gioiTinhNu = 0;
      for (const id of uniqueActiveTenantIds) {
        const prof = profileMap.get(id);
        const gt = String(prof?.GioiTinh || '').toLowerCase();
        if (gt.includes('nữ') || gt === 'nu') {
          gioiTinhNu += 1;
        } else {
          gioiTinhNam += 1;
        }
      }

      const todayStr = toYMD(new Date());
      const next30Days = toYMD(new Date(Date.now() + 30 * 86400000));

      const hopDongSapHetHan = activeContracts
        .filter(
          (hdt) =>
            hdt.NgayKTStr &&
            hdt.NgayKTStr >= todayStr &&
            hdt.NgayKTStr <= next30Days
        )
        .map((hdt) => {
          const room = roomMap.get(Number(hdt.MaPhong));
          const khu = room ? khuMap.get(Number(room.MaKhu)) : null;
          const daiDien = daiDienByRoom.get(Number(hdt.MaPhong));
          const soNgayConLai = Math.max(
            0,
            Math.ceil(
              (new Date(hdt.NgayKTStr).getTime() -
                new Date(todayStr).getTime()) /
                86400000
            )
          );
          return {
            MaHDT: hdt.MaHDT,
            MaPhong: hdt.MaPhong,
            TenPhong: room ? room.TenPhong : '',
            TenKhu: khu ? khu.TenKhu : '',
            NgayKT: hdt.NgayKTStr,
            TienCoc: Number(hdt.TienCoc) || 0,
            TenDaiDien: daiDien ? daiDien.HoTen : '',
            SDT: daiDien ? daiDien.SDT : '',
            SoNgayConLai: soNgayConLai,
          };
        })
        .sort((a, b) => a.SoNgayConLai - b.SoNgayConLai);

      const tongTienCocDangGiu = activeContracts.reduce(
        (sum, hdt) => sum + (Number(hdt.TienCoc) || 0),
        0
      );

      // D. THỐNG KÊ TIÊU THỤ ĐIỆN NƯỚC
      const giaMacDinh = dsGiaDienNuoc[0] || {
        GiaDien: 3800,
        GiaNuoc: 18000,
      };

      const chiSoTrongKy = dsChiSo
        .filter((cs) => monthKeys.has(cs.NgayGhiStr.slice(0, 7)))
        .map((cs) => {
          const soDien = Math.max(
            0,
            (Number(cs.SoDienMoi) || 0) - (Number(cs.SoDienCu) || 0)
          );
          const soNuoc = Math.max(
            0,
            (Number(cs.SoNuocMoi) || 0) - (Number(cs.SoNuocCu) || 0)
          );
          const matchedPrice =
            dsGiaDienNuoc.find((g) => toYMD(g.NgayApDung) <= cs.NgayGhiStr) ||
            giaMacDinh;
          const tienDien = soDien * (Number(matchedPrice.GiaDien) || 3800);
          const tienNuoc = soNuoc * (Number(matchedPrice.GiaNuoc) || 18000);
          return {
            ...cs,
            KyThang: cs.NgayGhiStr.slice(0, 7),
            SoDienTieuThu: soDien,
            SoNuocTieuThu: soNuoc,
            TienDien: tienDien,
            TienNuoc: tienNuoc,
          };
        });

      const tongDienTieuThu = chiSoTrongKy.reduce(
        (s, c) => s + c.SoDienTieuThu,
        0
      );
      const tongNuocTieuThu = chiSoTrongKy.reduce(
        (s, c) => s + c.SoNuocTieuThu,
        0
      );
      const tongTienDienTrongKy = chiSoTrongKy.reduce(
        (s, c) => s + c.TienDien,
        0
      );
      const tongTienNuocTrongKy = chiSoTrongKy.reduce(
        (s, c) => s + c.TienNuoc,
        0
      );

      const bieuDoDienNuoc = months.map(({ thangNam, nhan }) => {
        const csMonth = chiSoTrongKy.filter((c) => c.KyThang === thangNam);
        return {
          thangNam,
          nhan,
          soDien: csMonth.reduce((s, c) => s + c.SoDienTieuThu, 0),
          soNuoc: csMonth.reduce((s, c) => s + c.SoNuocTieuThu, 0),
          tienDien: csMonth.reduce((s, c) => s + c.TienDien, 0),
          tienNuoc: csMonth.reduce((s, c) => s + c.TienNuoc, 0),
        };
      });

      const tieuThuTheoPhongMap = new Map();
      for (const cs of chiSoTrongKy) {
        const rId = Number(cs.MaPhong);
        const cur = tieuThuTheoPhongMap.get(rId) || {
          MaPhong: rId,
          SoDien: 0,
          SoNuoc: 0,
          TongTienDienNuoc: 0,
        };
        cur.SoDien += cs.SoDienTieuThu;
        cur.SoNuoc += cs.SoNuocTieuThu;
        cur.TongTienDienNuoc += cs.TienDien + cs.TienNuoc;
        tieuThuTheoPhongMap.set(rId, cur);
      }

      const topPhongTieuThu = [...tieuThuTheoPhongMap.values()]
        .map((item) => {
          const room = roomMap.get(item.MaPhong);
          const khu = room ? khuMap.get(Number(room.MaKhu)) : null;
          return {
            ...item,
            TenPhong: room ? room.TenPhong : '',
            TenKhu: khu ? khu.TenKhu : '',
          };
        })
        .sort((a, b) => b.TongTienDienNuoc - a.TongTienDienNuoc)
        .slice(0, 5);

      // E. TIẾN ĐỘ VẬN HÀNH KỲ HIỆN TẠI (Chỉ đếm trên tập các phòng đang thuê)
      const soPhongDaGhiDienNuocKyNay = new Set(
        dsChiSo
          .filter(
            (cs) =>
              rentedRoomIds.has(Number(cs.MaPhong)) &&
              cs.NgayGhiStr.startsWith(thangHienTai)
          )
          .map((cs) => Number(cs.MaPhong))
      ).size;

      const soPhongDaLapHoaDonKyNay = new Set(
        dsHoaDon
          .filter(
            (hd) =>
              rentedRoomIds.has(Number(hd.MaPhong)) &&
              hd.NgayTinhStr.startsWith(thangHienTai)
          )
          .map((hd) => Number(hd.MaPhong))
      ).size;

      const giaoDichChoDuyet = dsThanhToanRaw.filter(
        (tt) =>
          (!tt.MaHD || maHDSet.has(Number(tt.MaHD))) &&
          ['ChoXacNhan', 'ChoDuyet', 'Pending', '0'].includes(
            String(tt.TrangThai)
          )
      ).length;

      return res.status(200).json({
        success: true,
        data: {
          boLoc: {
            tuThang: tuThangApDung,
            denThang: denThangApDung,
            thangKiemTraVanHanh: thangHienTai,
            khuTroList: allKhus,
          },
          thongKeDoanhThu: {
            tongPhaiThu,
            tongThucThu,
            tyLeThuHoi,
            coCauDoanhThu: {
              tienPhong: coCauTienPhong,
              tienDien: coCauTienDien,
              tienNuoc: coCauTienNuoc,
              tienPhuPhi: coCauTienPhuPhi,
              tienPhatSinh: coCauTienPhatSinh,
            },
            bieuDoTheoThang: bieuDoDoanhThuCongNo,
          },
          thongKeCongNo: {
            tongCongNo,
            soPhongDangNo,
            soHoaDonNo: danhSachCongNo.length,
            danhSachCongNo,
          },
          thongKePhong: {
            tongSoPhong,
            phongDangThue,
            phongTrong,
            phongBaoTri,
            tyLeLapDay,
            theoKhu: tinhTrangPhongTheoKhu,
          },
          thongKeNguoiThue: {
            tongKhachDangO: uniqueActiveTenantIds.length,
            khachMoiTrongKy,
            gioiTinh: {
              nam: gioiTinhNam,
              nu: gioiTinhNu,
            },
            tamTru: {
              daDangKy: tamTruDaDangKy,
              chuaDangKy: tamTruChuaDangKy,
              khac: tamTruKhac,
            },
            hopDong: {
              soHopDongHieuLuc: activeContracts.length,
              tongTienCocDangGiu,
              soHopDongSapHetHan: hopDongSapHetHan.length,
              danhSachSapHetHan: hopDongSapHetHan,
            },
          },
          thongKeDienNuoc: {
            tongDienTieuThu,
            tongNuocTieuThu,
            tongTienDienTrongKy,
            tongTienNuocTrongKy,
            bieuDoTheoThang: bieuDoDienNuoc,
            topPhongTieuThu,
          },
          tienDoVanHanh: {
            kyHienTai: thangHienTai,
            tongPhongDangThue: phongDangThue,
            soPhongDaGhiDienNuoc: soPhongDaGhiDienNuocKyNay,
            soPhongDaLapHoaDon: soPhongDaLapHoaDonKyNay,
            giaoDichChoDuyet,
            thongBaoChuaDoc: 0,
          },
        },
      });
    } catch (error) {
      console.error('Lỗi getThongKeQuanLy:', error);
      return res.status(500).json({
        success: false,
        message: 'Lỗi máy chủ khi tải dữ liệu thống kê quản lý',
      });
    }
  },

  // 2. [GET] /api/thong-ke/nguoi-thue
  // Phục vụ riêng cho Người thuê (KhachThue)
  getThongKeNguoiThue: async (req, res) => {
    try {
      const {
        maPhong = '',
        soThang = '6',
        tuThang = '',
        denThang = '',
      } = req.query;

      const maND = Number(
        req.user?.maND ||
          req.user?.MaND ||
          req.query?.maND ||
          req.query?.MaND ||
          0
      );

      // Lấy song song toàn bộ dữ liệu liên quan đến người thuê qua các Model độc lập
      const [
        dsChiTietCuaToiRaw,
        allHopDongRaw,
        allKhus,
        allRooms,
        dsGiaDienNuocRaw,
      ] = await Promise.all([
        maND > 0
          ? fetchFromModel(
              ChiTietHopDongThueModel,
              ['getByMaND', 'findByMaND'],
              [maND],
              (ct) => Number(ct.MaND) === maND
            )
          : Promise.resolve([]),
        fetchFromModel(HopDongThueModel),
        fetchFromModel(KhuTroModel),
        fetchFromModel(PhongTroModel),
        fetchFromModel(GiaDienNuocModel),
      ]);

      const dsChiTietCuaToi = [...dsChiTietCuaToiRaw].sort(
        (a, b) => Number(b.MaHDT) - Number(a.MaHDT)
      );
      const dsGiaDienNuoc = [...dsGiaDienNuocRaw].sort((a, b) =>
        toYMD(b.NgayApDung).localeCompare(toYMD(a.NgayApDung))
      );

      const myMaHDTSet = new Set(
        dsChiTietCuaToi.map((ct) => Number(ct.MaHDT))
      );

      const myContracts = allHopDongRaw
        .filter((hd) => myMaHDTSet.has(Number(hd.MaHDT)))
        .map((hd) => ({
          ...hd,
          NgayBD: toYMD(hd.NgayBD),
          NgayKT: toYMD(hd.NgayKT),
          NgayKy: toYMD(hd.NgayKy),
        }))
        .sort((a, b) => Number(b.MaHDT) - Number(a.MaHDT));

      const myRoomIds = [
        ...new Set(
          myContracts.map((hd) => Number(hd.MaPhong)).filter(Boolean)
        ),
      ];

      const myRooms = allRooms
        .filter((r) => myRoomIds.includes(Number(r.MaPhong)))
        .sort((a, b) => Number(a.MaPhong) - Number(b.MaPhong))
        .map((r) => {
          const khu = allKhus.find(
            (k) => Number(k.MaKhu) === Number(r.MaKhu)
          );
          return {
            MaPhong: r.MaPhong,
            TenPhong: r.TenPhong,
            MaKhu: r.MaKhu,
            TenKhu: khu ? khu.TenKhu : '',
            DienTich: r.DienTich,
            GiaPhong: Number(r.Gia) || 0,
            TrangThai: r.TrangThai,
          };
        });

      const targetRoomIds =
        maPhong && maPhong !== 'ALL'
          ? myRoomIds.filter((id) => id === Number(maPhong))
          : myRoomIds;

      const { months, tuThangApDung, denThangApDung } = buildMonthRange(
        tuThang,
        denThang,
        Number(soThang) || 6
      );
      const monthKeys = new Set(months.map((m) => m.thangNam));

      if (targetRoomIds.length === 0) {
        return res.status(200).json({
          success: true,
          data: {
            boLoc: {
              tuThang: tuThangApDung,
              denThang: denThangApDung,
              phongList: myRooms,
            },
            tongQuan: {
              tongChiPhiTrongKy: 0,
              tongDaThanhToan: 0,
              tongCongNoHienTai: 0,
              dienTieuThuKyGanNhat: 0,
              nuocTieuThuKyGanNhat: 0,
              kyDienNuocGanNhat: null,
              soNgayHopDongConLai: null,
              trangThaiTamTru: 'ChuaDangKy',
            },
            coCauChiPhi: {
              tienPhong: 0,
              tienDien: 0,
              tienNuoc: 0,
              tienPhuPhi: 0,
              tienPhatSinh: 0,
            },
            bieuDoChiPhiTheoThang: months.map(({ thangNam, nhan }) => ({
              thangNam,
              nhan,
              tongTien: 0,
              daTra: 0,
              conNo: 0,
            })),
            bieuDoDienNuocTheoThang: months.map(({ thangNam, nhan }) => ({
              thangNam,
              nhan,
              soDien: 0,
              soNuoc: 0,
              tienDien: 0,
              tienNuoc: 0,
            })),
            hoaDonGanNhat: null,
            hopDongHienTai: null,
          },
        });
      }

      const targetRoomIdSet = new Set(targetRoomIds);
      const [dsHoaDonRaw, dsChiSoRaw] = await Promise.all([
        fetchFromModel(
          HoaDonModel,
          ['getByMaPhongList', 'getByRoomIds'],
          [targetRoomIds],
          (hd) => targetRoomIdSet.has(Number(hd.MaPhong))
        ),
        fetchFromModel(
          ChiSoDienNuocModel,
          ['getByMaPhongList', 'getByRoomIds'],
          [targetRoomIds],
          (cs) => targetRoomIdSet.has(Number(cs.MaPhong))
        ),
      ]);

      const dsHoaDon = dsHoaDonRaw
        .filter((hd) => targetRoomIdSet.has(Number(hd.MaPhong)))
        .map((hd) => ({
          ...hd,
          NgayTinhStr: toYMD(hd.NgayTinh),
        }))
        .sort(
          (a, b) =>
            b.NgayTinhStr.localeCompare(a.NgayTinhStr) ||
            Number(b.MaHD) - Number(a.MaHD)
        );

      const dsChiSo = dsChiSoRaw
        .filter((cs) => targetRoomIdSet.has(Number(cs.MaPhong)))
        .map((cs) => ({
          ...cs,
          NgayGhiStr: toYMD(cs.NgayGhi),
        }))
        .sort(
          (a, b) =>
            b.NgayGhiStr.localeCompare(a.NgayGhiStr) ||
            Number(b.MaCS) - Number(a.MaCS)
        );

      const hoaDonTrongKy = dsHoaDon.filter((hd) =>
        monthKeys.has(hd.NgayTinhStr.slice(0, 7))
      );

      let tongChiPhiTrongKy = 0;
      let tongDaThanhToan = 0;
      let coCauTienPhong = 0;
      let coCauTienDien = 0;
      let coCauTienNuoc = 0;
      let coCauTienPhuPhi = 0;
      let coCauTienPhatSinh = 0;

      for (const hd of hoaDonTrongKy) {
        tongChiPhiTrongKy += Number(hd.TongTien) || 0;
        tongDaThanhToan += Number(hd.TienDaTra) || 0;
        coCauTienPhong += Number(hd.TienPhong) || 0;
        coCauTienDien += Number(hd.TienDien) || 0;
        coCauTienNuoc += Number(hd.TienNuoc) || 0;
        coCauTienPhuPhi += Number(hd.TienPhuPhi) || 0;
        coCauTienPhatSinh += Number(hd.TienPhatSinh) || 0;
      }

      const tongCongNoHienTai = dsHoaDon.reduce(
        (sum, hd) =>
          sum +
          Math.max(
            0,
            (Number(hd.TongTien) || 0) - (Number(hd.TienDaTra) || 0)
          ),
        0
      );

      const bieuDoChiPhiTheoThang = months.map(({ thangNam, nhan }) => {
        const hdMonth = hoaDonTrongKy.filter(
          (h) => h.NgayTinhStr.slice(0, 7) === thangNam
        );
        const tongTien = hdMonth.reduce(
          (s, h) => s + (Number(h.TongTien) || 0),
          0
        );
        const daTra = hdMonth.reduce(
          (s, h) => s + (Number(h.TienDaTra) || 0),
          0
        );
        return {
          thangNam,
          nhan,
          tongTien,
          daTra,
          conNo: Math.max(0, tongTien - daTra),
        };
      });

      const giaMacDinh = dsGiaDienNuoc[0] || {
        GiaDien: 3800,
        GiaNuoc: 18000,
      };

      const chiSoFormatted = dsChiSo.map((cs) => {
        const soDien = Math.max(
          0,
          (Number(cs.SoDienMoi) || 0) - (Number(cs.SoDienCu) || 0)
        );
        const soNuoc = Math.max(
          0,
          (Number(cs.SoNuocMoi) || 0) - (Number(cs.SoNuocCu) || 0)
        );
        const matchedPrice =
          dsGiaDienNuoc.find((g) => toYMD(g.NgayApDung) <= cs.NgayGhiStr) ||
          giaMacDinh;
        return {
          ...cs,
          KyThang: cs.NgayGhiStr.slice(0, 7),
          SoDienTieuThu: soDien,
          SoNuocTieuThu: soNuoc,
          TienDien: soDien * (Number(matchedPrice.GiaDien) || 3800),
          TienNuoc: soNuoc * (Number(matchedPrice.GiaNuoc) || 18000),
        };
      });

      const bieuDoDienNuocTheoThang = months.map(({ thangNam, nhan }) => {
        const csMonth = chiSoFormatted.filter((c) => c.KyThang === thangNam);
        return {
          thangNam,
          nhan,
          soDien: csMonth.reduce((s, c) => s + c.SoDienTieuThu, 0),
          soNuoc: csMonth.reduce((s, c) => s + c.SoNuocTieuThu, 0),
          tienDien: csMonth.reduce((s, c) => s + c.TienDien, 0),
          tienNuoc: csMonth.reduce((s, c) => s + c.TienNuoc, 0),
        };
      });

      const chiSoMoiNhat = chiSoFormatted[0] || null;
      const hoaDonGanNhat = dsHoaDon[0] || null;

      const hopDongHienTai =
        myContracts.find(
          (hd) =>
            targetRoomIds.includes(Number(hd.MaPhong)) &&
            ['ConHieuLuc', 'DangThue', 'HieuLuc'].includes(String(hd.TrangThai))
        ) ||
        myContracts[0] ||
        null;

      let soNgayHopDongConLai = null;
      if (hopDongHienTai && hopDongHienTai.NgayKT) {
        const todayStr = toYMD(new Date());
        soNgayHopDongConLai = Math.ceil(
          (new Date(hopDongHienTai.NgayKT).getTime() -
            new Date(todayStr).getTime()) /
            86400000
        );
      }

      const ctCurrent =
        dsChiTietCuaToi.find(
          (ct) =>
            hopDongHienTai &&
            Number(ct.MaHDT) === Number(hopDongHienTai.MaHDT)
        ) ||
        dsChiTietCuaToi[0] ||
        null;

      const roomOfHopDong = hopDongHienTai
        ? myRooms.find(
            (r) => Number(r.MaPhong) === Number(hopDongHienTai.MaPhong)
          )
        : null;

      return res.status(200).json({
        success: true,
        data: {
          boLoc: {
            tuThang: tuThangApDung,
            denThang: denThangApDung,
            phongList: myRooms,
          },
          tongQuan: {
            tongChiPhiTrongKy,
            tongDaThanhToan,
            tongCongNoHienTai,
            dienTieuThuKyGanNhat: chiSoMoiNhat
              ? chiSoMoiNhat.SoDienTieuThu
              : 0,
            nuocTieuThuKyGanNhat: chiSoMoiNhat
              ? chiSoMoiNhat.SoNuocTieuThu
              : 0,
            kyDienNuocGanNhat: chiSoMoiNhat ? chiSoMoiNhat.NgayGhiStr : null,
            soNgayHopDongConLai,
            trangThaiTamTru: ctCurrent ? ctCurrent.TamTru : 'ChuaDangKy',
          },
          coCauChiPhi: {
            tienPhong: coCauTienPhong,
            tienDien: coCauTienDien,
            tienNuoc: coCauTienNuoc,
            tienPhuPhi: coCauTienPhuPhi,
            tienPhatSinh: coCauTienPhatSinh,
          },
          bieuDoChiPhiTheoThang,
          bieuDoDienNuocTheoThang,
          hoaDonGanNhat,
          hopDongHienTai: hopDongHienTai
            ? {
                ...hopDongHienTai,
                TenPhong: roomOfHopDong ? roomOfHopDong.TenPhong : '',
                TenKhu: roomOfHopDong ? roomOfHopDong.TenKhu : '',
              }
            : null,
        },
      });
    } catch (error) {
      console.error('Lỗi getThongKeNguoiThue:', error);
      return res.status(500).json({
        success: false,
        message: 'Lỗi máy chủ khi tải dữ liệu thống kê của người thuê',
      });
    }
  },
};

module.exports = ThongKeController;
````

## File: src/app/controllers/tienIch.controller.js
````javascript
// server/src/app/controllers/TienIchController.js
const TienIchModel = require('../models/tienIch.model');
const ChiTietTienIchModel = require('../models/chiTietTienIch.model');
const KhuTroModel = require('../models/khuTro.model');
const PhongTroModel = require('../models/phongTro.model');

const TienIchController = {
  // Hàm nội bộ: Lấy danh sách Khu trọ và Phòng trọ theo quyền người dùng
  getAccessibleKhusAndRooms: async (user) => {
    const quyen = user?.quyen || user?.Quyen;
    const maND = user?.maND || user?.MaND;

    const allowedKhus =
      quyen === 'QuanLy'
        ? await KhuTroModel.getByMaND(maND)
        : await KhuTroModel.getAll();

    if (!allowedKhus || allowedKhus.length === 0) {
      return { allowedKhus: [], allowedRooms: [], allowedRoomIds: [] };
    }

    const maKhuIds = allowedKhus.map((k) => Number(k.MaKhu));
    const allowedRooms = await PhongTroModel.getByMaKhuIds(maKhuIds);
    const allowedRoomIds = allowedRooms.map((r) => Number(r.MaPhong));

    return { allowedKhus, allowedRooms, allowedRoomIds };
  },

  // 1. [GET] /api/tien-ich/phong-ap-dung-options
  // Trả về danh sách Cơ sở & Phòng mà người dùng có quyền gán tiện ích
  getPhongOptions: async (req, res) => {
    try {
      const { allowedKhus, allowedRooms } =
        await TienIchController.getAccessibleKhusAndRooms(req.user);

      const roomsWithKhu = allowedRooms.map((room) => {
        const khu = allowedKhus.find(
          (k) => Number(k.MaKhu) === Number(room.MaKhu)
        );
        return {
          MaPhong: room.MaPhong,
          MaKhu: room.MaKhu,
          TenPhong: room.TenPhong,
          Gia: room.Gia,
          TrangThai: room.TrangThai,
          TenKhu: khu ? khu.TenKhu : '',
        };
      });

      return res.status(200).json({
        success: true,
        data: {
          khuTroList: allowedKhus,
          phongList: roomsWithKhu,
        },
      });
    } catch (error) {
      console.error('Lỗi getPhongOptions (Tiện ích):', error);
      return res.status(500).json({
        success: false,
        message: 'Lỗi máy chủ khi tải danh sách phòng áp dụng',
      });
    }
  },

  // 2. [GET] /api/tien-ich (?search=...)
  // Danh sách tiện ích + Tìm kiếm + Số lượng phòng đang sử dụng
  getDanhSachTienIch: async (req, res) => {
    try {
      const { search = '' } = req.query;

      const [dsTienIch, dsChiTiet, accessInfo] = await Promise.all([
        TienIchModel.getAll(search),
        ChiTietTienIchModel.getAll(),
         req.user
          ? TienIchController.getAccessibleKhusAndRooms(req.user)
          : Promise.resolve({ allowedRoomIds: [] }),
      ]);

      const { allowedRoomIds } = accessInfo;

      const data = dsTienIch.map((ti) => {
        const allAssignedForTI = dsChiTiet.filter(
          (ct) => Number(ct.MaTI) === Number(ti.MaTI)
        );
        const managedAssignedForTI = allAssignedForTI.filter((ct) =>
          allowedRoomIds.includes(Number(ct.MaPhong))
        );

        return {
          ...ti,
          SoPhongSuDung: allAssignedForTI.length,
          TongSoPhongApDung: allAssignedForTI.length,
          SoPhongApDungTrongQuyen: managedAssignedForTI.length,
        };
      });

      return res.status(200).json({
        success: true,
        data,
      });
    } catch (error) {
      console.error('Lỗi getDanhSachTienIch:', error);
      return res.status(500).json({
        success: false,
        message: 'Lỗi máy chủ khi tải danh sách tiện ích',
      });
    }
  },

  // 3. [GET] /api/tien-ich/:maTI
  // Lấy chi tiết 1 tiện ích kèm danh sách MaPhong đã gán trong phạm vi quyền
  getChiTietTienIch: async (req, res) => {
    try {
      const maTI = Number(req.params.maTI);
      if (!maTI) {
        return res.status(400).json({
          success: false,
          message: 'Mã tiện ích không hợp lệ',
        });
      }

      const tienIch = await TienIchModel.getById(maTI);
      if (!tienIch) {
        return res.status(404).json({
          success: false,
          message: 'Không tìm thấy tiện ích này',
        });
      }

      const [dsChiTiet, accessInfo] = await Promise.all([
        ChiTietTienIchModel.getByMaTI(maTI),
        TienIchController.getAccessibleKhusAndRooms(req.user),
      ]);

      const { allowedRoomIds } = accessInfo;

      // Chỉ trả về danh sách MaPhong thuộc quyền quản lý của user để hiển thị trên form
      const phongApDung = dsChiTiet
        .filter((ct) => allowedRoomIds.includes(Number(ct.MaPhong)))
        .map((ct) => Number(ct.MaPhong));

      return res.status(200).json({
        success: true,
        data: {
          ...tienIch,
          SoPhongSuDung: dsChiTiet.length,
          PhongApDung: phongApDung, // Mảng MaPhong: [1, 2, 5...]
        },
      });
    } catch (error) {
      console.error('Lỗi getChiTietTienIch:', error);
      return res.status(500).json({
        success: false,
        message: 'Lỗi máy chủ khi lấy thông tin tiện ích',
      });
    }
  },

  // 4. [POST] /api/tien-ich
  // Thêm tiện ích mới & Gán danh sách phòng áp dụng
  themTienIch: async (req, res) => {
    try {
      const { TenTI, MoTa, PhongApDung } = req.body;

      if (!TenTI || !TenTI.trim()) {
        return res.status(400).json({
          success: false,
          message: 'Vui lòng nhập tên tiện ích',
        });
      }

      const existed = await TienIchModel.getByName(TenTI);
      if (existed) {
        return res.status(400).json({
          success: false,
          message: `Tiện ích "${TenTI.trim()}" đã tồn tại trong hệ thống`,
        });
      }

      const { allowedRoomIds } =
        await TienIchController.getAccessibleKhusAndRooms(req.user);

      const rawRooms = Array.isArray(PhongApDung) ? PhongApDung : [];
      const uniqueRoomIds = [
        ...new Set(rawRooms.map((id) => Number(id)).filter(Boolean)),
      ];

      for (const roomId of uniqueRoomIds) {
        if (!allowedRoomIds.includes(roomId)) {
          return res.status(403).json({
            success: false,
            message: `Bạn không có quyền gán tiện ích cho phòng!`,
          });
        }
      }

      // Bước 1: Tạo tiện ích trong bảng TienIch
      const maTIMoi = await TienIchModel.create({ TenTI, MoTa });

      // Bước 2: Gán các phòng đã chọn vào bảng ChiTietTienIch
      for (const roomId of uniqueRoomIds) {
        await ChiTietTienIchModel.create(roomId, maTIMoi);
      }

      return res.status(201).json({
        success: true,
        message: 'Thêm tiện ích mới và gán phòng thành công!',
        data: { MaTI: maTIMoi },
      });
    } catch (error) {
      console.error('Lỗi themTienIch:', error);
      return res.status(500).json({
        success: false,
        message: 'Lỗi máy chủ khi thêm tiện ích',
      });
    }
  },

  // 5. [PUT] /api/tien-ich/:maTI
  // Sửa thông tin tiện ích & Cập nhật danh sách phòng áp dụng theo quyền
  suaTienIch: async (req, res) => {
    try {
      const maTI = Number(req.params.maTI);
      const { TenTI, MoTa, PhongApDung } = req.body;

      if (!maTI) {
        return res.status(400).json({
          success: false,
          message: 'Mã tiện ích không hợp lệ',
        });
      }

      if (!TenTI || !TenTI.trim()) {
        return res.status(400).json({
          success: false,
          message: 'Vui lòng nhập tên tiện ích',
        });
      }

      const currentTI = await TienIchModel.getById(maTI);
      if (!currentTI) {
        return res.status(404).json({
          success: false,
          message: 'Không tìm thấy tiện ích cần sửa',
        });
      }

      const duplicate = await TienIchModel.getByName(TenTI, maTI);
      if (duplicate) {
        return res.status(400).json({
          success: false,
          message: `Tên tiện ích "${TenTI.trim()}" đã tồn tại`,
        });
      }

      const { allowedRoomIds } =
        await TienIchController.getAccessibleKhusAndRooms(req.user);

      const rawRooms = Array.isArray(PhongApDung) ? PhongApDung : [];
      const uniqueRoomIds = [
        ...new Set(rawRooms.map((id) => Number(id)).filter(Boolean)),
      ];

      for (const roomId of uniqueRoomIds) {
        if (!allowedRoomIds.includes(roomId)) {
          return res.status(403).json({
            success: false,
            message: 'Bạn chỉ có quyền gán phòng thuộc cơ sở của mình quản lý!',
          });
        }
      }

      // Bước 1: Cập nhật bảng TienIch
      await TienIchModel.update(maTI, { TenTI, MoTa });

      // Bước 2: Cập nhật bảng ChiTietTienIch theo đúng phạm vi quyền
      const quyen = req.user?.quyen || req.user?.Quyen;
      if (quyen === 'ChuTro') {
        await ChiTietTienIchModel.deleteByMaTI(maTI);
      } else {
        await ChiTietTienIchModel.deleteByMaTIAndMaPhongList(
          maTI,
          allowedRoomIds
        );
      }

      for (const roomId of uniqueRoomIds) {
        await ChiTietTienIchModel.create(roomId, maTI);
      }

      return res.status(200).json({
        success: true,
        message: 'Cập nhật tiện ích và danh sách phòng áp dụng thành công!',
      });
    } catch (error) {
      console.error('Lỗi suaTienIch:', error);
      return res.status(500).json({
        success: false,
        message: 'Lỗi máy chủ khi cập nhật tiện ích',
      });
    }
  },

  // 6. [DELETE] /api/tien-ich/:maTI
  // Xóa tiện ích (Chặn xóa nếu vẫn còn phòng đang gắn tiện ích này)
  xoaTienIch: async (req, res) => {
    try {
      const maTI = Number(req.params.maTI);
      if (!maTI) {
        return res.status(400).json({
          success: false,
          message: 'Mã tiện ích không hợp lệ',
        });
      }

      const currentTI = await TienIchModel.getById(maTI);
      if (!currentTI) {
        return res.status(404).json({
          success: false,
          message: 'Không tìm thấy tiện ích cần xóa',
        });
      }

      const soPhongDangDung = await ChiTietTienIchModel.countByMaTI(maTI);
      if (soPhongDangDung > 0) {
        return res.status(400).json({
          success: false,
          message: `Không thể xóa! Tiện ích "${currentTI.TenTI}" đang được gắn cho ${soPhongDangDung} phòng trọ. Vui lòng gỡ gán phòng trước khi xóa.`,
        });
      }

      await TienIchModel.delete(maTI);

      return res.status(200).json({
        success: true,
        message: 'Đã xóa tiện ích thành công!',
      });
    } catch (error) {
      console.error('Lỗi xoaTienIch:', error);
      return res.status(500).json({
        success: false,
        message: 'Lỗi máy chủ khi xóa tiện ích',
      });
    }
  },
};

module.exports = TienIchController;
````

## File: src/app/controllers/tinDang.controller.js
````javascript
// src/controllers/tinDang.controller.js
const TinDangModel = require('../models/tinDang.model');

const TinDangController = {
  // GET /tin-dang/public (Lấy tất cả phòng kèm trạng thái, ảnh, tiện ích cho Trang chủ)
  async getPublicList(req, res) {
    try {
      const phongList = await TinDangModel.getPublicRooms();
      return res.status(200).json({
        success: true,
        data: {
          phongList,
          tinDangList: phongList, // Giữ key cũ để FE không bị vỡ trong lúc chuyển đổi
        },
      });
    } catch (error) {
      console.error('❌ Lỗi lấy danh sách phòng công khai:', error);
      return res.status(500).json({
        success: false,
        message: 'Không thể tải danh sách phòng trọ.',
      });
    }
  },

  // GET /tin-dang/public/:maPhong (hoặc :maTin - Xem chi tiết 1 phòng)
  async getPublicDetail(req, res) {
    try {
      const rawId = req.params.maPhong || req.params.maTin;
      if (!rawId || isNaN(Number(rawId))) {
        return res.status(400).json({
          success: false,
          message: 'Mã phòng không hợp lệ.',
        });
      }

      const phong = await TinDangModel.getPublicRoomById(Number(rawId));
      if (!phong) {
        return res.status(404).json({
          success: false,
          message: 'Không tìm thấy phòng trọ.',
        });
      }

      return res.status(200).json({
        success: true,
        data: {
          phong,
          tinDang: phong, // Giữ key cũ để tương thích FE
        },
      });
    } catch (error) {
      console.error('❌ Lỗi lấy chi tiết phòng công khai:', error);
      return res.status(500).json({
        success: false,
        message: 'Không thể tải thông tin chi tiết phòng.',
      });
    }
  },
};

module.exports = TinDangController;
````

## File: src/app/models/aiChat.model.js
````javascript
// server/src/app/models/aiChat.model.js
const db = require('../../database/db');
const cryptoUtil = require('../../utils/crypto.util');

const safeDecryptPhone = (rawVal) => {
  if (!rawVal) return '';
  const str = String(rawVal).trim();
  if (/^[0-9+\-\s.]{8,15}$/.test(str)) {
    return str.replace(/[^0-9]/g, '');
  }
  try {
    if (typeof cryptoUtil.decrypt === 'function') {
      const dec = cryptoUtil.decrypt(str);
      if (dec) return String(dec).replace(/[^0-9]/g, '');
    }
    if (typeof cryptoUtil.decryptText === 'function') {
      const dec = cryptoUtil.decryptText(str);
      if (dec) return String(dec).replace(/[^0-9]/g, '');
    }
  } catch {
    // Bỏ qua nếu không phải chuỗi mã hóa
  }
  return str;
};

const AiChatModel = {
  getRagContextData: async () => {
    // 1. Lấy trực tiếp các phòng đang trống / đang giữ chỗ từ bảng Phong + kiểm tra khóa cọc từ bảng datphong
    const sqlPhongTrong = `
      SELECT
        p.MaPhong,
        p.TenPhong,
        p.DienTich,
        p.Gia,
        p.TrangThai AS TrangThaiPhong,
        k.MaKhu,
        k.TenKhu,
        k.DiaChi AS DiaChiKhu,
        k.MoTa AS MoTaKhu,
        ttql.HoTen AS TenQuanLy,
        ttql.SDT AS SDTQuanLy,
        DATE_FORMAT(dp_lock.ThoiGianHetHanGiu, '%Y-%m-%d %H:%i:%s') AS ThoiGianHetHanGiu,
        CASE
          WHEN p.TrangThai = 'DaDatCoc' OR dp_lock.MaPhong IS NOT NULL THEN 1
          ELSE 0
        END AS DangDuocDatCoc,
        GROUP_CONCAT(DISTINCT ti.TenTI ORDER BY ti.TenTI SEPARATOR ', ') AS DanhSachTienIch
      FROM Phong p
      INNER JOIN KhuTro k ON p.MaKhu = k.MaKhu
      LEFT JOIN NguoiDung ndql ON k.MaND = ndql.MaND
      LEFT JOIN ThongTinCaNhan ttql ON ndql.MaND = ttql.MaND
      LEFT JOIN ChiTietTienIch ctti ON p.MaPhong = ctti.MaPhong
      LEFT JOIN TienIch ti ON ctti.MaTI = ti.MaTI
      LEFT JOIN (
        SELECT MaPhong, MAX(ThoiGianHetHanGiu) AS ThoiGianHetHanGiu
        FROM datphong
        WHERE TrangThai = 'DaDatCoc'
          AND (ThoiGianHetHanGiu IS NULL OR ThoiGianHetHanGiu > NOW())
        GROUP BY MaPhong
      ) dp_lock ON p.MaPhong = dp_lock.MaPhong
      WHERE p.TrangThai IN ('Trong', 'DaDatCoc')
      GROUP BY
        p.MaPhong, p.TenPhong, p.DienTich, p.Gia, p.TrangThai,
        k.MaKhu, k.TenKhu, k.DiaChi, k.MoTa,
        ttql.HoTen, ttql.SDT,
        dp_lock.MaPhong, dp_lock.ThoiGianHetHanGiu
      ORDER BY k.MaKhu ASC, p.Gia ASC, p.TenPhong ASC
    `;

    // 2. Lấy ảnh đại diện ưu tiên (AnhChinh DESC, MaAnh ASC) của từng phòng
    const sqlAnhPhong = `
      SELECT MaPhong, DuongDan
      FROM anhphong
      ORDER BY AnhChinh DESC, MaAnh ASC
    `;

    // 3. Lấy thông tin Chủ trọ (hỗ trợ chung mọi cơ sở)
    const sqlChuTro = `
      SELECT
        nd.MaND,
        tt.HoTen AS TenChuTro,
        tt.SDT AS SDTChuTro,
        tt.Email AS EmailChuTro
      FROM NguoiDung nd
      LEFT JOIN ThongTinCaNhan tt ON nd.MaND = tt.MaND
      WHERE nd.Quyen = 'ChuTro'
      ORDER BY nd.MaND ASC
      LIMIT 1
    `;

    // 4. Lấy danh sách Khu trọ
    const sqlKhuTro = `
      SELECT
        k.MaKhu,
        k.MaND,
        k.TenKhu,
        k.MoTa,
        k.DiaChi,
        tt.HoTen AS TenQuanLy,
        tt.SDT AS SDTQuanLy
      FROM KhuTro k
      LEFT JOIN NguoiDung nd ON k.MaND = nd.MaND
      LEFT JOIN ThongTinCaNhan tt ON nd.MaND = tt.MaND
      ORDER BY k.MaKhu ASC
    `;

    // 5. Lấy bảng Phí dịch vụ (MaDV, TenDV, DonGia, DonViTinh)
    const sqlPhiDichVu = `
      SELECT MaDV, TenDV, DonGia, DonViTinh
      FROM PhiDichVu
      ORDER BY MaDV ASC
    `;

    // 6. Lấy toàn bộ danh mục Tiện ích kèm các phòng trống SẴN SÀNG (chưa bị đặt cọc) có tiện ích đó
    const sqlTienIch = `
      SELECT
        ti.MaTI,
        ti.TenTI,
        ti.MoTa,
        GROUP_CONCAT(
          DISTINCT CASE
            WHEN p.TrangThai = 'Trong' AND dp_lock.MaPhong IS NULL
            THEN p.TenPhong
            ELSE NULL
          END
          ORDER BY p.TenPhong SEPARATOR ', '
        ) AS DanhSachPhongTrongCoTienIch
      FROM TienIch ti
      LEFT JOIN ChiTietTienIch ctti ON ti.MaTI = ctti.MaTI
      LEFT JOIN Phong p ON ctti.MaPhong = p.MaPhong
      LEFT JOIN (
        SELECT DISTINCT MaPhong
        FROM datphong
        WHERE TrangThai = 'DaDatCoc'
          AND (ThoiGianHetHanGiu IS NULL OR ThoiGianHetHanGiu > NOW())
      ) dp_lock ON p.MaPhong = dp_lock.MaPhong
      GROUP BY ti.MaTI, ti.TenTI, ti.MoTa
      ORDER BY ti.MaTI ASC
    `;

    // 7. Lấy đơn giá điện nước hiện hành
    const sqlGiaDienNuoc = `
      SELECT MaGia, GiaDien, GiaNuoc, NgayApDung
      FROM GiaDienNuoc
      ORDER BY NgayApDung DESC, MaGia DESC
      LIMIT 1
    `;

    const [
      [phongRows],
      [anhRows],
      [chuTroRows],
      [khuTroRows],
      [phiDichVuRows],
      [tienIchRows],
      [giaDienNuocRows],
    ] = await Promise.all([
      db.execute(sqlPhongTrong),
      db.execute(sqlAnhPhong).catch(() => [[]]),
      db.execute(sqlChuTro),
      db.execute(sqlKhuTro),
      db.execute(sqlPhiDichVu),
      db.execute(sqlTienIch),
      db.execute(sqlGiaDienNuoc).catch(() => [[]]),
    ]);

    const anhDaiDienMap = new Map();
    for (const img of anhRows || []) {
      const maPhong = Number(img.MaPhong);
      if (!anhDaiDienMap.has(maPhong) && img.DuongDan) {
        anhDaiDienMap.set(maPhong, img.DuongDan);
      }
    }

    const rawChuTro = chuTroRows[0] || {};
    const chuTroInfo = {
      TenChuTro: rawChuTro.TenChuTro || 'Nguyễn Thị Quỳnh Dư',
      SDTChuTro: safeDecryptPhone(rawChuTro.SDTChuTro) || '',
      EmailChuTro: rawChuTro.EmailChuTro || '',
    };

    const khuTroList = (khuTroRows || []).map((k) => ({
      ...k,
      TenQuanLy: k.TenQuanLy || `Quản lý ${k.TenKhu}`,
      SDTQuanLy: safeDecryptPhone(k.SDTQuanLy),
      TenChuTro: chuTroInfo.TenChuTro,
      SDTChuTro: chuTroInfo.SDTChuTro,
    }));

    const allCandidateRooms = (phongRows || []).map((row) => {
      const sdtQuanLy = safeDecryptPhone(row.SDTQuanLy);
      const maPhong = Number(row.MaPhong);
      const dangDuocDatCoc = Number(row.DangDuocDatCoc) === 1;

      return {
        MaTin: maPhong, // Giữ tương thích ngược cho route /tinDang/${MaPhong} và kiểu TinDangItem
        MaPhong: maPhong,
        TenPhong: row.TenPhong,
        TieuDe: `Phòng ${row.TenPhong} - ${row.TenKhu}`,
        DienTich: Number(row.DienTich) || 0,
        Gia: Number(row.Gia) || 0,
        TrangThaiPhong: row.TrangThaiPhong || 'Trong',
        DangDuocDatCoc: dangDuocDatCoc,
        ThoiGianHetHanGiu: row.ThoiGianHetHanGiu || null,
        AnhDaiDien: anhDaiDienMap.get(maPhong) || null,
        MaKhu: Number(row.MaKhu),
        TenKhu: row.TenKhu,
        DiaChiKhu: row.DiaChiKhu || '',
        MoTaKhu: row.MoTaKhu || '',
        DanhSachTienIch: row.DanhSachTienIch || 'Cơ bản',
        TenQuanLy: row.TenQuanLy || `Quản lý ${row.TenKhu}`,
        SDTQuanLy: sdtQuanLy,
        SDT: sdtQuanLy || chuTroInfo.SDTChuTro,
        TenChuTro: chuTroInfo.TenChuTro,
        SDTChuTro: chuTroInfo.SDTChuTro,
      };
    });

    const phongTrongSanSangList = allCandidateRooms.filter(
      (r) => !r.DangDuocDatCoc
    );
    const phongDangDatCocList = allCandidateRooms.filter(
      (r) => r.DangDuocDatCoc
    );

    return {
      phongTrongSanSangList,
      phongDangDatCocList,
      chuTroInfo,
      khuTroList,
      phiDichVuList: phiDichVuRows || [],
      tienIchList: tienIchRows || [],
      giaDienNuoc: giaDienNuocRows?.[0] || {
        GiaDien: 3500,
        GiaNuoc: 15000,
      },
    };
  },
};

module.exports = AiChatModel;
````

## File: src/app/models/anhPhong.model.js
````javascript
const db = require('../../database/db');

const AnhPhongModel = {
  // Lấy toàn bộ ảnh của 1 phòng (Ảnh chính xếp đầu tiên)
  getByMaPhong: async (maPhong) => {
    const sql = `
      SELECT MaAnh, MaPhong, DuongDan, AnhChinh
      FROM AnhPhong
      WHERE MaPhong = ?
      ORDER BY AnhChinh DESC, MaAnh ASC
    `;
    const [rows] = await db.execute(sql, [maPhong]);
    return rows;
  },

  // Lấy toàn bộ ảnh của danh sách nhiều phòng
  getByMaPhongList: async (maPhongIds = []) => {
    if (!maPhongIds || maPhongIds.length === 0) return [];
    const placeholders = maPhongIds.map(() => '?').join(',');
    const sql = `
      SELECT MaAnh, MaPhong, DuongDan, AnhChinh
      FROM AnhPhong
      WHERE MaPhong IN (${placeholders})
      ORDER BY AnhChinh DESC, MaAnh ASC
    `;
    const [rows] = await db.execute(sql, maPhongIds);
    return rows;
  },

  // Lấy 1 ảnh theo MaAnh
  getById: async (maAnh) => {
    const sql = `
      SELECT MaAnh, MaPhong, DuongDan, AnhChinh
      FROM AnhPhong
      WHERE MaAnh = ?
      LIMIT 1
    `;
    const [rows] = await db.execute(sql, [maAnh]);
    return rows[0] || null;
  },

  // Thêm 1 ảnh mới cho phòng
  create: async ({ MaPhong, DuongDan, AnhChinh }) => {
    const sql = `
      INSERT INTO AnhPhong (MaPhong, DuongDan, AnhChinh)
      VALUES (?, ?, ?)
    `;
    const [result] = await db.execute(sql, [MaPhong, DuongDan, AnhChinh ? 1 : 0]);
    return result.insertId;
  },

  // Đặt toàn bộ ảnh của phòng về ảnh phụ (AnhChinh = 0)
  resetMainImageByRoom: async (maPhong) => {
    const sql = `UPDATE AnhPhong SET AnhChinh = 0 WHERE MaPhong = ?`;
    await db.execute(sql, [maPhong]);
    return true;
  },

  // Đặt 1 ảnh cụ thể làm Ảnh chính (AnhChinh = 1)
  setMainImage: async (maAnh, maPhong) => {
    const sql = `UPDATE AnhPhong SET AnhChinh = 1 WHERE MaAnh = ? AND MaPhong = ?`;
    await db.execute(sql, [maAnh, maPhong]);
    return true;
  },

  // Xóa 1 ảnh theo MaAnh
  deleteById: async (maAnh) => {
    const sql = `DELETE FROM AnhPhong WHERE MaAnh = ?`;
    await db.execute(sql, [maAnh]);
    return true;
  },

  // Xóa toàn bộ ảnh của 1 phòng
  deleteByMaPhong: async (maPhong) => {
    const sql = `DELETE FROM AnhPhong WHERE MaPhong = ?`;
    await db.execute(sql, [maPhong]);
    return true;
  },
};

module.exports = AnhPhongModel;
````

## File: src/app/models/chiSoDienNuoc.model.js
````javascript
// server/src/app/models/chiSoDienNuoc.model.js
const db = require('../../database/db');

const ChiSoDienNuocModel = {
  // 1. Lấy toàn bộ danh sách chỉ số điện nước (sắp xếp mới nhất lên đầu)
  getAll: async () => {
    const sql = `
      SELECT MaCS, MaPhong, SoDienCu, SoDienMoi, SoNuocCu, SoNuocMoi,
             DATE_FORMAT(NgayGhi, '%Y-%m-%d') AS NgayGhi
      FROM ChiSoDienNuoc
      ORDER BY NgayGhi DESC, MaCS DESC
    `;
    const [rows] = await db.execute(sql);
    return rows;
  },

  // 2. Lấy danh sách chỉ số theo danh sách MaPhong
  getByMaPhongList: async (maPhongIds = []) => {
    if (!Array.isArray(maPhongIds) || maPhongIds.length === 0) return [];
    const placeholders = maPhongIds.map(() => '?').join(',');
    const sql = `
      SELECT MaCS, MaPhong, SoDienCu, SoDienMoi, SoNuocCu, SoNuocMoi,
             DATE_FORMAT(NgayGhi, '%Y-%m-%d') AS NgayGhi
      FROM ChiSoDienNuoc
      WHERE MaPhong IN (${placeholders})
      ORDER BY NgayGhi DESC, MaCS DESC
    `;
    const [rows] = await db.execute(sql, maPhongIds.map(Number));
    return rows;
  },

  // 3. Lấy chi tiết 1 bản ghi theo MaCS
  getById: async (maCS) => {
    const sql = `
      SELECT MaCS, MaPhong, SoDienCu, SoDienMoi, SoNuocCu, SoNuocMoi,
             DATE_FORMAT(NgayGhi, '%Y-%m-%d') AS NgayGhi
      FROM ChiSoDienNuoc
      WHERE MaCS = ?
      LIMIT 1
    `;
    const [rows] = await db.execute(sql, [Number(maCS)]);
    return rows[0] || null;
  },

  // 4. Lấy bản ghi chỉ số gần nhất của 1 phòng
  getLatestByMaPhong: async (maPhong) => {
    const sql = `
      SELECT MaCS, MaPhong, SoDienCu, SoDienMoi, SoNuocCu, SoNuocMoi,
             DATE_FORMAT(NgayGhi, '%Y-%m-%d') AS NgayGhi
      FROM ChiSoDienNuoc
      WHERE MaPhong = ?
      ORDER BY NgayGhi DESC, MaCS DESC
      LIMIT 1
    `;
    const [rows] = await db.execute(sql, [Number(maPhong)]);
    return rows[0] || null;
  },

  // 5. Lấy toàn bộ bản ghi chỉ số trong cùng tháng (YYYY-MM) của 1 phòng (chỉ truy vấn bảng ChiSoDienNuoc)
  getByPhongAndMonth: async (maPhong, ngayHoacThang, excludeMaCS = null) => {
    const kyThang = String(ngayHoacThang || '').slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(kyThang)) return [];

    let sql = `
      SELECT MaCS, MaPhong, SoDienCu, SoDienMoi, SoNuocCu, SoNuocMoi,
             DATE_FORMAT(NgayGhi, '%Y-%m-%d') AS NgayGhi
      FROM ChiSoDienNuoc
      WHERE MaPhong = ?
        AND DATE_FORMAT(NgayGhi, '%Y-%m') = ?
    `;
    const params = [Number(maPhong), kyThang];

    if (excludeMaCS !== null && excludeMaCS !== undefined) {
      sql += ` AND MaCS != ?`;
      params.push(Number(excludeMaCS));
    }

    sql += ` ORDER BY NgayGhi DESC, MaCS DESC`;
    const [rows] = await db.execute(sql, params);
    return rows;
  },

  // 6. Kiểm tra trùng kỳ ghi (giữ tương thích ngược nếu nơi khác đang gọi)
  checkExistsInMonth: async (maPhong, ngayGhi, excludeMaCS = null) => {
    const rows = await ChiSoDienNuocModel.getByPhongAndMonth(
      maPhong,
      ngayGhi,
      excludeMaCS
    );
    return rows[0] || null;
  },

  // 7. Thêm chỉ số điện nước mới
  create: async ({ MaPhong, SoDienCu, SoDienMoi, SoNuocCu, SoNuocMoi, NgayGhi }) => {
    const sql = `
      INSERT INTO ChiSoDienNuoc (MaPhong, SoDienCu, SoDienMoi, SoNuocCu, SoNuocMoi, NgayGhi)
      VALUES (?, ?, ?, ?, ?, ?)
    `;
    const [result] = await db.execute(sql, [
      Number(MaPhong),
      Number(SoDienCu),
      Number(SoDienMoi),
      Number(SoNuocCu),
      Number(SoNuocMoi),
      NgayGhi,
    ]);
    return result.insertId;
  },

  // 8. Cập nhật toàn bộ bản ghi chỉ số điện nước
  update: async (maCS, { MaPhong, SoDienCu, SoDienMoi, SoNuocCu, SoNuocMoi, NgayGhi }) => {
    const sql = `
      UPDATE ChiSoDienNuoc
      SET MaPhong = ?, SoDienCu = ?, SoDienMoi = ?, SoNuocCu = ?, SoNuocMoi = ?, NgayGhi = ?
      WHERE MaCS = ?
    `;
    const [result] = await db.execute(sql, [
      Number(MaPhong),
      Number(SoDienCu),
      Number(SoDienMoi),
      Number(SoNuocCu),
      Number(SoNuocMoi),
      NgayGhi,
      Number(maCS),
    ]);
    return result.affectedRows > 0;
  },

  // 9. Cập nhật nhanh SoDienMoi & SoNuocMoi (dùng khi HoaDonController sửa hóa đơn)
  updateReadings: async (maCS, { SoDienMoi, SoNuocMoi }) => {
    const sql = `
      UPDATE ChiSoDienNuoc
      SET SoDienMoi = ?, SoNuocMoi = ?
      WHERE MaCS = ?
    `;
    const [result] = await db.execute(sql, [
      Number(SoDienMoi),
      Number(SoNuocMoi),
      Number(maCS),
    ]);
    return result.affectedRows > 0;
  },

  // 10. Xóa chỉ số điện nước
  delete: async (maCS) => {
    const sql = `DELETE FROM ChiSoDienNuoc WHERE MaCS = ?`;
    const [result] = await db.execute(sql, [Number(maCS)]);
    return result.affectedRows > 0;
  },
};

module.exports = ChiSoDienNuocModel;
````

## File: src/app/models/chiTietHopDong.model.js
````javascript
// server/src/app/models/chiTietHopDong.model.js
const db = require('../../database/db');
const { getTodayVN, isTamTruConHieuLuc } = require('../../utils/tamTru.util');

const ChiTietHopDongModel = {
  // 1. Lấy toàn bộ bản ghi trong bảng ChiTietHopDongThue
  getAll: async () => {
    const [rows] = await db.execute(
      `SELECT MaND, MaHDT,
              DATE_FORMAT(NgayVao, '%Y-%m-%d') AS NgayVao,
              DATE_FORMAT(NgayDi, '%Y-%m-%d') AS NgayDi,
              VaiTro, TamTru, HinhThucTamTru,
              DATE_FORMAT(NgayBDTamTru, '%Y-%m-%d') AS NgayBDTamTru,
              DATE_FORMAT(NgayKTTamTru, '%Y-%m-%d') AS NgayKTTamTru
       FROM ChiTietHopDongThue
       ORDER BY MaHDT DESC, CASE WHEN VaiTro = 'DaiDien' THEN 0 ELSE 1 END`
    );
    return rows;
  },

  getByMaHDTList: async (maHDTIds = []) => {
    if (!Array.isArray(maHDTIds) || maHDTIds.length === 0) return [];
    const placeholders = maHDTIds.map(() => '?').join(',');
    const [rows] = await db.execute(
      `SELECT MaND, MaHDT,
              DATE_FORMAT(NgayVao, '%Y-%m-%d') AS NgayVao,
              DATE_FORMAT(NgayDi, '%Y-%m-%d') AS NgayDi,
              VaiTro, TamTru, HinhThucTamTru,
              DATE_FORMAT(NgayBDTamTru, '%Y-%m-%d') AS NgayBDTamTru,
              DATE_FORMAT(NgayKTTamTru, '%Y-%m-%d') AS NgayKTTamTru
       FROM ChiTietHopDongThue
       WHERE MaHDT IN (${placeholders})`,
      maHDTIds.map(Number)
    );
    return rows;
  },

  // Phục vụ tìm kiếm hợp đồng theo Họ tên / SĐT / CCCD đã giải mã AES-256
  getSearchMembersByMaHDTList: async (maHDTIds = []) => {
    if (!Array.isArray(maHDTIds) || maHDTIds.length === 0) return [];
    const placeholders = maHDTIds.map(() => '?').join(',');
    const [rows] = await db.execute(
      `SELECT ct.MaHDT, ct.MaND, nd.TenTK,
              COALESCE(ttcn.HoTen, nd.TenTK) AS HoTen,
              ttcn.SDT, ttcn.CCCD
       FROM ChiTietHopDongThue ct
       INNER JOIN NguoiDung nd ON ct.MaND = nd.MaND
       LEFT JOIN ThongTinCaNhan ttcn ON nd.MaND = ttcn.MaND
       WHERE ct.MaHDT IN (${placeholders})`,
      maHDTIds.map(Number)
    );
    return rows;
  },

  // 2. Lấy các dòng chi tiết hợp đồng cơ bản theo MaHDT
  getByMaHDT: async (maHDT, conn = db) => {
    const [rows] = await conn.execute(
      `SELECT MaND, MaHDT,
              DATE_FORMAT(NgayVao, '%Y-%m-%d') AS NgayVao,
              DATE_FORMAT(NgayDi, '%Y-%m-%d') AS NgayDi,
              VaiTro, TamTru, HinhThucTamTru,
              DATE_FORMAT(NgayBDTamTru, '%Y-%m-%d') AS NgayBDTamTru,
              DATE_FORMAT(NgayKTTamTru, '%Y-%m-%d') AS NgayKTTamTru
       FROM ChiTietHopDongThue
       WHERE MaHDT = ?
       ORDER BY CASE WHEN VaiTro = 'DaiDien' THEN 0 ELSE 1 END, NgayVao ASC`,
      [Number(maHDT)]
    );
    return rows;
  },

  // 3. Lấy các dòng chi tiết hợp đồng theo MaND (Khách thuê)
  getByMaND: async (maND) => {
    const [rows] = await db.execute(
      `SELECT MaND, MaHDT,
              DATE_FORMAT(NgayVao, '%Y-%m-%d') AS NgayVao,
              DATE_FORMAT(NgayDi, '%Y-%m-%d') AS NgayDi,
              VaiTro, TamTru, HinhThucTamTru,
              DATE_FORMAT(NgayBDTamTru, '%Y-%m-%d') AS NgayBDTamTru,
              DATE_FORMAT(NgayKTTamTru, '%Y-%m-%d') AS NgayKTTamTru
       FROM ChiTietHopDongThue
       WHERE MaND = ?
       ORDER BY MaHDT DESC`,
      [Number(maND)]
    );
    return rows;
  },

  // 4. Lấy danh sách thành viên chi tiết của 1 hợp đồng (Kèm hồ sơ cá nhân, tạm trú & thẻ ra vào)
  getThanhVienByMaHDT: async (maHDT) => {
    const sqlThanhVien = `
      SELECT 
        ct.MaND, ct.MaHDT,
        DATE_FORMAT(ct.NgayVao, '%Y-%m-%d') AS NgayVao,
        DATE_FORMAT(ct.NgayDi, '%Y-%m-%d') AS NgayDi,
        ct.VaiTro, ct.TamTru, ct.HinhThucTamTru,
        DATE_FORMAT(ct.NgayBDTamTru, '%Y-%m-%d') AS NgayBDTamTru,
        DATE_FORMAT(ct.NgayKTTamTru, '%Y-%m-%d') AS NgayKTTamTru,
        COALESCE(ttcn.HoTen, nd.TenTK) AS HoTen,
        ttcn.GioiTinh,
        ttcn.CCCD,
        DATE_FORMAT(ttcn.NgayCap, '%Y-%m-%d') AS NgayCap,
        ttcn.NoiCap,
        ttcn.NamSinh,
        ttcn.SDT,
        ttcn.Email,
        ttcn.DiaChi,
        ttcn.NgheNghiep,
        GROUP_CONCAT(trv.GiaTri SEPARATOR ', ') AS DanhSachMaThe,
        COUNT(trv.MaThe) AS SoLuongThe
      FROM ChiTietHopDongThue ct
      INNER JOIN NguoiDung nd ON ct.MaND = nd.MaND
      LEFT JOIN ThongTinCaNhan ttcn ON nd.MaND = ttcn.MaND
      LEFT JOIN TheRaVao trv ON nd.MaND = trv.MaND AND trv.TrangThai = 'HoatDong'
      WHERE ct.MaHDT = ?
      GROUP BY 
        ct.MaND, ct.MaHDT, ct.NgayVao, ct.NgayDi, ct.VaiTro, ct.TamTru,
        ct.HinhThucTamTru, ct.NgayBDTamTru, ct.NgayKTTamTru,
        nd.TenTK, ttcn.HoTen, ttcn.GioiTinh, ttcn.CCCD, ttcn.NgayCap, ttcn.NoiCap,
        ttcn.NamSinh, ttcn.SDT, ttcn.Email, ttcn.DiaChi, ttcn.NgheNghiep
      ORDER BY CASE WHEN ct.VaiTro = 'DaiDien' THEN 0 ELSE 1 END, ct.NgayVao ASC
    `;
    const [rows] = await db.execute(sqlThanhVien, [Number(maHDT)]);
    return rows;
  },

  // 5. Lấy danh sách thành viên đang cư trú cùng phòng (Thuộc các HĐ còn hiệu lực & chưa rời đi tính đến hôm nay)
  getThanhVienCungPhong: async (maPhong, todayVN = getTodayVN()) => {
    const sqlThanhVienCungPhong = `
      SELECT DISTINCT
        ct.MaND, ct.MaHDT,
        DATE_FORMAT(ct.NgayVao, '%Y-%m-%d') AS NgayVao,
        DATE_FORMAT(ct.NgayDi, '%Y-%m-%d') AS NgayDi,
        ct.VaiTro, ct.TamTru, ct.HinhThucTamTru,
        DATE_FORMAT(ct.NgayBDTamTru, '%Y-%m-%d') AS NgayBDTamTru,
        DATE_FORMAT(ct.NgayKTTamTru, '%Y-%m-%d') AS NgayKTTamTru,
        COALESCE(ttcn.HoTen, nd.TenTK) AS HoTen,
        ttcn.GioiTinh,
        ttcn.CCCD,
        DATE_FORMAT(ttcn.NgayCap, '%Y-%m-%d') AS NgayCap,
        ttcn.NoiCap,
        ttcn.NamSinh,
        ttcn.SDT,
        ttcn.Email,
        ttcn.DiaChi,
        ttcn.NgheNghiep
      FROM ChiTietHopDongThue ct
      INNER JOIN HopDongThue hdt ON ct.MaHDT = hdt.MaHDT
      INNER JOIN NguoiDung nd ON ct.MaND = nd.MaND
      LEFT JOIN ThongTinCaNhan ttcn ON nd.MaND = ttcn.MaND
      WHERE hdt.MaPhong = ?
        AND hdt.TrangThai = 'ConHieuLuc'
        AND (ct.NgayDi IS NULL OR ct.NgayDi > ?)
      ORDER BY ct.MaHDT ASC, CASE WHEN ct.VaiTro = 'DaiDien' THEN 0 ELSE 1 END
    `;
    const [rows] = await db.execute(sqlThanhVienCungPhong, [
      Number(maPhong),
      todayVN,
    ]);
    return rows;
  },

  // 6. Chuẩn hóa & lọc trùng danh sách thành viên theo MaND trước khi lưu
  filterUniqueMembers: (danhSachThanhVien = []) => {
    const danhSachTVDuyNhat = [];
    const tapMaND = new Set();
    for (const tv of danhSachThanhVien) {
      const idND = Number(tv?.MaND);
      if (idND > 0 && !tapMaND.has(idND)) {
        tapMaND.add(idND);
        danhSachTVDuyNhat.push(tv);
      }
    }
    return danhSachTVDuyNhat;
  },

  // 7. Thêm 1 thành viên vào hợp đồng (Hỗ trợ đầy đủ 4 cột tạm trú để kế thừa khi gia hạn)
  create: async (
    {
      MaND,
      MaHDT,
      NgayVao,
      NgayDi = null,
      VaiTro = 'ThanhVien',
      TamTru = 'ChuaDangKy',
      HinhThucTamTru = null,
      NgayBDTamTru = null,
      NgayKTTamTru = null,
    },
    conn = db
  ) => {
    const [result] = await conn.execute(
      `INSERT INTO ChiTietHopDongThue
       (MaND, MaHDT, NgayVao, NgayDi, VaiTro, TamTru, HinhThucTamTru, NgayBDTamTru, NgayKTTamTru)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        Number(MaND),
        Number(MaHDT),
        NgayVao,
        NgayDi || null,
        VaiTro || 'ThanhVien',
        TamTru || 'ChuaDangKy',
        HinhThucTamTru || null,
        NgayBDTamTru || null,
        NgayKTTamTru || null,
      ]
    );
    return result.affectedRows > 0;
  },

  // 8. Thêm danh sách nhiều thành viên vào 1 hợp đồng (Dùng cho chế độ DaiDienChung)
  insertManyForHopDong: async (
    maHDT,
    danhSachThanhVien = [],
    ngayBDMacDinh = null,
    conn = db
  ) => {
    const danhSachTVDuyNhat = ChiTietHopDongModel.filterUniqueMembers(danhSachThanhVien);

    for (let i = 0; i < danhSachTVDuyNhat.length; i++) {
      const tv = danhSachTVDuyNhat[i];
      const vaiTro = tv.VaiTro || (i === 0 ? 'DaiDien' : 'ThanhVien');
      await ChiTietHopDongModel.create(
        {
          MaND: tv.MaND,
          MaHDT: maHDT,
          NgayVao: tv.NgayVao || ngayBDMacDinh,
          NgayDi: tv.NgayDi || null,
          VaiTro: vaiTro,
          TamTru: tv.TamTru || 'ChuaDangKy',
          HinhThucTamTru: tv.HinhThucTamTru || null,
          NgayBDTamTru: tv.NgayBDTamTru || null,
          NgayKTTamTru: tv.NgayKTTamTru || null,
        },
        conn
      );
    }
    return danhSachTVDuyNhat.length;
  },

  // 9. Đồng bộ thành viên an toàn (Diff/Upsert) khi Sửa hợp đồng:
  // - Người cũ giữ lại: UPDATE NgayVao, NgayDi, VaiTro -> bảo toàn tuyệt đối 4 cột tạm trú
  // - Người cũ bị gỡ khỏi form: CHẶN xóa cứng nếu đang có tạm trú còn hạn (yêu cầu nhập NgayDi)
  // - Người mới thêm vào: INSERT mới với TamTru = 'ChuaDangKy'
  replaceByMaHDT: async (
    maHDT,
    danhSachThanhVien = [],
    defaultNgayVao,
    conn = db
  ) => {
    const todayVN = getTodayVN();
    const dsMoi = ChiTietHopDongModel.filterUniqueMembers(danhSachThanhVien);
    const newIdSet = new Set(dsMoi.map((tv) => Number(tv.MaND)));

    const [existingRows] = await conn.execute(
      `SELECT ct.MaND, ct.VaiTro, ct.TamTru, ct.HinhThucTamTru,
              DATE_FORMAT(ct.NgayBDTamTru, '%Y-%m-%d') AS NgayBDTamTru,
              DATE_FORMAT(ct.NgayKTTamTru, '%Y-%m-%d') AS NgayKTTamTru,
              COALESCE(tt.HoTen, nd.TenTK) AS HoTen
       FROM ChiTietHopDongThue ct
       INNER JOIN NguoiDung nd ON ct.MaND = nd.MaND
       LEFT JOIN ThongTinCaNhan tt ON nd.MaND = tt.MaND
       WHERE ct.MaHDT = ?`,
      [Number(maHDT)]
    );

    const existingMap = new Map(existingRows.map((r) => [Number(r.MaND), r]));
    const oldDaiDien = existingRows.find((r) => r.VaiTro === 'DaiDien');
    const newDaiDien = dsMoi.find((r) => r.VaiTro === 'DaiDien');
    const daiDienDaThayDoi = Boolean(
      oldDaiDien &&
        newDaiDien &&
        Number(oldDaiDien.MaND) !== Number(newDaiDien.MaND)
    );

    // Kiểm tra các thành viên bị bấm xóa khỏi danh sách
    for (const oldRow of existingRows) {
      const maND = Number(oldRow.MaND);
      if (newIdSet.has(maND)) continue;

      const dangCoTamTruConHan =
        isTamTruConHieuLuc(oldRow.TamTru) &&
        (!oldRow.NgayKTTamTru || oldRow.NgayKTTamTru >= todayVN);

      if (dangCoTamTruConHan) {
        const err = new Error(
          `Không thể xóa cứng thành viên "${oldRow.HoTen}" vì đang có tạm trú còn hiệu lực (đến ${
            oldRow.NgayKTTamTru || 'chưa rõ'
          }). Vui lòng giữ lại thành viên này và nhập "Ngày chuyển đi" để hệ thống nhắc hủy tạm trú!`
        );
        err.statusCode = 400;
        throw err;
      }

      await conn.execute(
        `DELETE FROM ChiTietHopDongThue WHERE MaHDT = ? AND MaND = ?`,
        [Number(maHDT), maND]
      );
    }

    // Cập nhật người giữ lại & thêm người mới
    for (const tv of dsMoi) {
      const maND = Number(tv.MaND);
      if (existingMap.has(maND)) {
        await conn.execute(
          `UPDATE ChiTietHopDongThue
           SET NgayVao = ?, NgayDi = ?, VaiTro = ?
           WHERE MaHDT = ? AND MaND = ?`,
          [
            tv.NgayVao || defaultNgayVao,
            tv.NgayDi || null,
            tv.VaiTro || 'ThanhVien',
            Number(maHDT),
            maND,
          ]
        );
      } else {
        await ChiTietHopDongModel.create(
          {
            MaND: maND,
            MaHDT: Number(maHDT),
            NgayVao: tv.NgayVao || defaultNgayVao,
            NgayDi: tv.NgayDi || null,
            VaiTro: tv.VaiTro || 'ThanhVien',
            TamTru: 'ChuaDangKy',
          },
          conn
        );
      }
    }

    return {
      soLuong: dsMoi.length,
      daiDienDaThayDoi,
      oldDaiDienMaND: oldDaiDien ? Number(oldDaiDien.MaND) : null,
      newDaiDienMaND: newDaiDien ? Number(newDaiDien.MaND) : null,
    };
  },

  // 10. Xóa toàn bộ chi tiết hợp đồng theo MaHDT (Chỉ dùng trong deleteHopDong đã kiểm tra điều kiện)
  deleteByMaHDT: async (maHDT, conn = db) => {
    const [result] = await conn.execute(
      `DELETE FROM ChiTietHopDongThue WHERE MaHDT = ?`,
      [Number(maHDT)]
    );
    return result.affectedRows;
  },

  // 11. Cập nhật ngày chuyển đi, tạm trú hoặc vai trò của 1 thành viên
  updateThanhVien: async (maHDT, maND, { NgayDi, TamTru, VaiTro }, conn = db) => {
    const fields = [];
    const params = [];

    if (NgayDi !== undefined) {
      fields.push('NgayDi = ?');
      params.push(NgayDi || null);
    }
    if (TamTru !== undefined) {
      fields.push('TamTru = ?');
      params.push(TamTru);
    }
    if (VaiTro !== undefined) {
      fields.push('VaiTro = ?');
      params.push(VaiTro);
    }

    if (fields.length === 0) return false;

    params.push(Number(maHDT), Number(maND));
    const [result] = await conn.execute(
      `UPDATE ChiTietHopDongThue
       SET ${fields.join(', ')}
       WHERE MaHDT = ? AND MaND = ?`,
      params
    );
    return result.affectedRows > 0;
  },
};

module.exports = ChiTietHopDongModel;
````

## File: src/app/models/chiTietPhiDichVu.model.js
````javascript
// server/src/app/models/chiTietPhiDichVu.model.js
const db = require('../../database/db');

const TABLE_NAME = 'ChiTietPhiDichVu';

const ChiTietPhiDichVuModel = {
  // 1. Lấy toàn bộ bản ghi kèm trạng thái hợp đồng để thống kê chính xác
  getAll: async () => {
    const sql = `
      SELECT ct.MaHDT, ct.MaDV, ct.SoLuong, hd.TrangThai AS TrangThaiHopDong
      FROM ${TABLE_NAME} ct
      INNER JOIN HopDongThue hd ON ct.MaHDT = hd.MaHDT
    `;
    const [rows] = await db.execute(sql);
    return rows;
  },

  // 2. Lấy danh sách hợp đồng sử dụng 1 dịch vụ (MaDV)
  getByMaDV: async (maDV) => {
    const sql = `
      SELECT ct.MaHDT, ct.MaDV, ct.SoLuong, hd.TrangThai AS TrangThaiHopDong
      FROM ${TABLE_NAME} ct
      INNER JOIN HopDongThue hd ON ct.MaHDT = hd.MaHDT
      WHERE ct.MaDV = ?
    `;
    const [rows] = await db.execute(sql, [Number(maDV)]);
    return rows;
  },

  // 3. Lấy danh sách dịch vụ đã đăng ký của 1 hợp đồng
  getByMaHDT: async (maHDT, conn = db) => {
    const sql = `
      SELECT MaHDT, MaDV, SoLuong
      FROM ${TABLE_NAME}
      WHERE MaHDT = ?
    `;
    const [rows] = await conn.execute(sql, [Number(maHDT)]);
    return rows;
  },

  // 4. Lấy danh sách dịch vụ của nhiều hợp đồng cùng lúc
  getByMaHDTList: async (maHDTIds = []) => {
    if (!Array.isArray(maHDTIds) || maHDTIds.length === 0) return [];
    const placeholders = maHDTIds.map(() => '?').join(',');
    const sql = `
      SELECT MaHDT, MaDV, SoLuong
      FROM ${TABLE_NAME}
      WHERE MaHDT IN (${placeholders})
    `;
    const [rows] = await db.execute(sql, maHDTIds.map(Number));
    return rows;
  },

  // 5. Đếm tổng số hợp đồng (kể cả lịch sử) đang tham chiếu tới MaDV -> kiểm tra ràng buộc khóa ngoại trước khi xóa
  countByMaDV: async (maDV) => {
    const sql = `
      SELECT
        COUNT(*) AS tongHopDong,
        SUM(CASE WHEN hd.TrangThai = 'ConHieuLuc' THEN 1 ELSE 0 END) AS hopDongConHieuLuc
      FROM ${TABLE_NAME} ct
      INNER JOIN HopDongThue hd ON ct.MaHDT = hd.MaHDT
      WHERE ct.MaDV = ?
    `;
    const [rows] = await db.execute(sql, [Number(maDV)]);
    return {
      tongHopDong: Number(rows[0]?.tongHopDong || 0),
      hopDongConHieuLuc: Number(rows[0]?.hopDongConHieuLuc || 0),
    };
  },

  // 6. Gán dịch vụ vào hợp đồng (an toàn trong Transaction, chống trùng khóa chính)
  create: async (maHDT, maDV, soLuong = 1, conn = db) => {
    const qty = Math.max(1, Math.floor(Number(soLuong)) || 1);
    const sql = `
      INSERT INTO ${TABLE_NAME} (MaHDT, MaDV, SoLuong)
      VALUES (?, ?, ?)
      ON DUPLICATE KEY UPDATE SoLuong = VALUES(SoLuong)
    `;
    await conn.execute(sql, [Number(maHDT), Number(maDV), qty]);
    return true;
  },

  // 7. Thay thế danh sách dịch vụ của 1 hợp đồng trong Transaction (kèm kiểm tra tồn tại MaDV)
  replaceByMaHDT: async (maHDT, mapDichVu, conn = db) => {
    const maDVList = Array.from(mapDichVu.keys());
    if (maDVList.length > 0) {
      const placeholders = maDVList.map(() => '?').join(',');
      const [validRows] = await conn.execute(
        `SELECT MaDV FROM PhiDichVu WHERE MaDV IN (${placeholders})`,
        maDVList
      );
      if (validRows.length !== maDVList.length) {
        const validSet = new Set(validRows.map((r) => Number(r.MaDV)));
        const invalidIds = maDVList.filter((id) => !validSet.has(Number(id)));
        throw new Error(`Phí dịch vụ không tồn tại (MaDV: ${invalidIds.join(', ')})!`);
      }
    }

    await conn.execute(`DELETE FROM ${TABLE_NAME} WHERE MaHDT = ?`, [Number(maHDT)]);

    for (const [maDV, soLuong] of mapDichVu.entries()) {
      await ChiTietPhiDichVuModel.create(maHDT, maDV, soLuong, conn);
    }
    return true;
  },

  // 8. Xóa toàn bộ dịch vụ của 1 hợp đồng
  deleteByMaHDT: async (maHDT, conn = db) => {
    const sql = `DELETE FROM ${TABLE_NAME} WHERE MaHDT = ?`;
    await conn.execute(sql, [Number(maHDT)]);
    return true;
  },

  // 9. Xóa theo MaDV
  deleteByMaDV: async (maDV, conn = db) => {
    const sql = `DELETE FROM ${TABLE_NAME} WHERE MaDV = ?`;
    await conn.execute(sql, [Number(maDV)]);
    return true;
  },
};

module.exports = ChiTietPhiDichVuModel;
````

## File: src/app/models/chiTietTienIch.model.js
````javascript
// server/src/app/models/chiTietTienIch.model.js
const db = require('../../database/db');

const ChiTietTienIchModel = {
  // 1. Lấy toàn bộ dữ liệu ChiTietTienIch
  getAll: async () => {
    const sql = `SELECT MaPhong, MaTI FROM ChiTietTienIch`;
    const [rows] = await db.execute(sql);
    return rows;
  },

  // 2. Lấy danh sách phòng đang gắn 1 tiện ích (MaTI)
  getByMaTI: async (maTI) => {
    const sql = `
      SELECT MaPhong, MaTI
      FROM ChiTietTienIch
      WHERE MaTI = ?
    `;
    const [rows] = await db.execute(sql, [maTI]);
    return rows;
  },

  // 3. Lấy danh sách MaTI của 1 phòng (MaPhong)
  getByMaPhong: async (maPhong) => {
    const sql = `
      SELECT MaPhong, MaTI
      FROM ChiTietTienIch
      WHERE MaPhong = ?
    `;
    const [rows] = await db.execute(sql, [maPhong]);
    return rows;
  },

  // 4. Lấy danh sách MaTI của nhiều phòng cùng lúc
  getByMaPhongList: async (maPhongIds = []) => {
    if (!maPhongIds || maPhongIds.length === 0) return [];
    const placeholders = maPhongIds.map(() => '?').join(',');
    const sql = `
      SELECT MaPhong, MaTI
      FROM ChiTietTienIch
      WHERE MaPhong IN (${placeholders})
    `;
    const [rows] = await db.execute(sql, maPhongIds);
    return rows;
  },

  // 5. Đếm tổng số phòng đang sử dụng 1 tiện ích
  countByMaTI: async (maTI) => {
    const sql = `SELECT COUNT(*) AS total FROM ChiTietTienIch WHERE MaTI = ?`;
    const [rows] = await db.execute(sql, [maTI]);
    return rows[0]?.total || 0;
  },

  // 6. Gán tiện ích cho phòng
  create: async (maPhong, maTI) => {
    const sql = `INSERT INTO ChiTietTienIch (MaPhong, MaTI) VALUES (?, ?)`;
    await db.execute(sql, [Number(maPhong), Number(maTI)]);
    return true;
  },

  // 7. Xóa toàn bộ tiện ích của 1 phòng (dùng bên Quản lý Phòng trọ)
  deleteByMaPhong: async (maPhong) => {
    const sql = `DELETE FROM ChiTietTienIch WHERE MaPhong = ?`;
    await db.execute(sql, [maPhong]);
    return true;
  },

  // 8. Xóa toàn bộ phòng đang gắn 1 tiện ích (dùng khi Chủ trọ cập nhật toàn hệ thống)
  deleteByMaTI: async (maTI) => {
    const sql = `DELETE FROM ChiTietTienIch WHERE MaTI = ?`;
    await db.execute(sql, [maTI]);
    return true;
  },

  // 9. Chỉ xóa các phòng thuộc phạm vi quản lý của Quản lý cơ sở
  deleteByMaTIAndMaPhongList: async (maTI, maPhongIds = []) => {
    if (!maPhongIds || maPhongIds.length === 0) return true;
    const placeholders = maPhongIds.map(() => '?').join(',');
    const sql = `
      DELETE FROM ChiTietTienIch
      WHERE MaTI = ? AND MaPhong IN (${placeholders})
    `;
    await db.execute(sql, [maTI, ...maPhongIds]);
    return true;
  },
};

module.exports = ChiTietTienIchModel;
````

## File: src/app/models/datPhong.model.js
````javascript
// server/src/app/models/datPhong.model.js
const db = require("../../database/db");

const SELECT_BOOKING_DETAIL_SQL = `
  SELECT
    dp.MaDP,
    dp.MaTraCuu,
    dp.TokenTraCuu,
    dp.MaPhong,
    dp.HoTenKhach,
    dp.SDT,
    dp.Email,
    DATE_FORMAT(dp.NgayHenXem, '%Y-%m-%d %H:%i:%s') AS NgayHenXem,
    dp.GhiChu,
    dp.SoTienCoc,
    dp.OrderCode,
    DATE_FORMAT(dp.ThoiGianTao, '%Y-%m-%d %H:%i:%s') AS ThoiGianTao,
    DATE_FORMAT(dp.ThoiGianHetHanQR, '%Y-%m-%d %H:%i:%s') AS ThoiGianHetHanQR,
    TIMESTAMPDIFF(SECOND, NOW(), dp.ThoiGianHetHanQR) AS SecondsRemainingQR,
    DATE_FORMAT(dp.ThoiGianThanhToan, '%Y-%m-%d %H:%i:%s') AS ThoiGianThanhToan,
    DATE_FORMAT(dp.ThoiGianHetHanGiu, '%Y-%m-%d %H:%i:%s') AS ThoiGianHetHanGiu,
    dp.TrangThai,
    dp.PhuongThucHoan,
    dp.SoTienHoan,
    DATE_FORMAT(dp.ThoiGianHoanCoc, '%Y-%m-%d %H:%i:%s') AS ThoiGianHoanCoc,
    dp.GhiChuHoanCoc,
    dp.NguoiXuLy,
    p.MaKhu,
    p.TenPhong,
    p.DienTich,
    p.Gia AS GiaPhong,
    p.TrangThai AS TrangThaiPhong,
    k.TenKhu,
    k.DiaChi AS DiaChiKhu,
    k.MaND AS MaQuanLyKhu,
    COALESCE(ql_tt.HoTen, ql_nd.TenTK) AS TenQuanLy,
    ql_tt.SDT AS SDTQuanLy,
    COALESCE(ql_tt.Email, ql_nd.TenTK) AS EmailQuanLy,
    COALESCE(xl_tt.HoTen, xl_nd.TenTK) AS TenNguoiXuLy,
    (
      SELECT ap.DuongDan
      FROM anhphong ap
      WHERE ap.MaPhong = p.MaPhong
      ORDER BY ap.AnhChinh DESC, ap.MaAnh ASC
      LIMIT 1
    ) AS AnhDaiDienPhong
  FROM datphong dp
  INNER JOIN phong p ON dp.MaPhong = p.MaPhong
  INNER JOIN khutro k ON p.MaKhu = k.MaKhu
  LEFT JOIN nguoidung ql_nd ON k.MaND = ql_nd.MaND
  LEFT JOIN thongtincanhan ql_tt ON k.MaND = ql_tt.MaND
  LEFT JOIN nguoidung xl_nd ON dp.NguoiXuLy = xl_nd.MaND
  LEFT JOIN thongtincanhan xl_tt ON dp.NguoiXuLy = xl_tt.MaND
`;

const DatPhongModel = {
  // 1. Lấy thông tin phòng + khu trọ + quản lý khu để kiểm tra trước khi tạo đơn
  getPhongWithKhuById: async (maPhong) => {
    const sql = `
      SELECT
        p.MaPhong, p.MaKhu, p.TenPhong, p.DienTich, p.Gia, p.TrangThai,
        k.TenKhu, k.DiaChi, k.MaND AS MaQuanLyKhu,
        COALESCE(tt.HoTen, nd.TenTK) AS TenQuanLy,
        tt.SDT AS SDTQuanLy
      FROM phong p
      INNER JOIN khutro k ON p.MaKhu = k.MaKhu
      LEFT JOIN nguoidung nd ON k.MaND = nd.MaND
      LEFT JOIN thongtincanhan tt ON k.MaND = tt.MaND
      WHERE p.MaPhong = ?
      LIMIT 1
    `;
    const [rows] = await db.execute(sql, [Number(maPhong)]);
    return rows[0] || null;
  },

  // 2. Lấy cấu hình tài khoản ngân hàng & PayOS của Chủ trọ (ưu tiên MaND = 1)
  getPayOSConfig: async () => {
    const sql = `
      SELECT tt.MaTT, tt.MaND, tt.TenNganHang, tt.STK, tt.ChuTaiKhoan,
             tt.PayosClientId, tt.PayosApiKey, tt.PayosChecksumKey
      FROM thongtinthanhtoan tt
      INNER JOIN nguoidung nd ON tt.MaND = nd.MaND
      ORDER BY (nd.MaND = 1) DESC, (nd.Quyen = 'ChuTro') DESC, tt.MaTT ASC
      LIMIT 1
    `;
    const [rows] = await db.execute(sql);
    return rows[0] || null;
  },

  // 3. Tạo mới đơn đặt cọc (TrangThai = 'ChoThanhToan', KHÔNG khóa phòng)
  create: async ({
    MaTraCuu,
    TokenTraCuu,
    MaPhong,
    HoTenKhach,
    SDT,
    Email,
    NgayHenXem,
    GhiChu = null,
    SoTienCoc,
    OrderCode,
    QrExpireMinutes = 15,
  }) => {
    const sql = `
      INSERT INTO datphong (
        MaTraCuu, TokenTraCuu, MaPhong, HoTenKhach, SDT, Email,
        NgayHenXem, GhiChu, SoTienCoc, OrderCode,
        ThoiGianTao, ThoiGianHetHanQR, TrangThai
      )
      VALUES (
        ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?,
        NOW(), DATE_ADD(NOW(), INTERVAL ? MINUTE), 'ChoThanhToan'
      )
    `;
    const [result] = await db.execute(sql, [
      MaTraCuu,
      TokenTraCuu,
      Number(MaPhong),
      HoTenKhach,
      SDT,
      Email,
      NgayHenXem,
      GhiChu,
      Number(SoTienCoc),
      Number(OrderCode),
      Number(QrExpireMinutes),
    ]);
    return result.insertId;
  },

  // 4. Lấy chi tiết đơn đặt phòng theo MaDP
  getById: async (maDP) => {
    const sql = `${SELECT_BOOKING_DETAIL_SQL} WHERE dp.MaDP = ? LIMIT 1`;
    const [rows] = await db.execute(sql, [Number(maDP)]);
    return rows[0] || null;
  },

  // 5. Lấy chi tiết đơn đặt phòng theo OrderCode
  getByOrderCode: async (orderCode) => {
    const sql = `${SELECT_BOOKING_DETAIL_SQL} WHERE dp.OrderCode = ? LIMIT 1`;
    const [rows] = await db.execute(sql, [Number(orderCode)]);
    return rows[0] || null;
  },

  // 6. Lấy chi tiết đơn đặt phòng theo MaTraCuu
  getByMaTraCuu: async (maTraCuu) => {
    const sql = `${SELECT_BOOKING_DETAIL_SQL} WHERE dp.MaTraCuu = ? LIMIT 1`;
    const [rows] = await db.execute(sql, [String(maTraCuu).trim()]);
    return rows[0] || null;
  },

  // 7. Hủy đơn ChoThanhToan (khi gọi PayOS lỗi hoặc quá hạn QR)
  markAsCancelled: async (maDP, ghiChu = null) => {
    const sql = `
      UPDATE datphong
      SET TrangThai = 'DaHuy',
          GhiChuHoanCoc = COALESCE(?, GhiChuHoanCoc)
      WHERE MaDP = ? AND TrangThai = 'ChoThanhToan'
    `;
    const [result] = await db.execute(sql, [ghiChu, Number(maDP)]);
    return result.affectedRows > 0;
  },

  // 8. TRANSACTION XÁC NHẬN THANH TOÁN TỰ ĐỘNG (Idempotent + Chống Race Condition)
  confirmPaymentTransaction: async (orderCode, { holdHours = 48 } = {}) => {
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      const [dpRows] = await conn.execute(
        `SELECT * FROM datphong WHERE OrderCode = ? FOR UPDATE`,
        [Number(orderCode)],
      );

      const booking = dpRows[0];
      if (!booking) {
        await conn.rollback();
        return { found: false };
      }

      if (booking.TrangThai !== "ChoThanhToan") {
        await conn.commit();
        return {
          found: true,
          alreadyProcessed: true,
          outcome: booking.TrangThai,
          maDP: booking.MaDP,
        };
      }

      const [roomRows] = await conn.execute(
        `SELECT MaPhong, MaKhu, TenPhong, TrangThai FROM phong WHERE MaPhong = ? FOR UPDATE`,
        [Number(booking.MaPhong)],
      );
      const room = roomRows[0];

      if (!room) {
        await conn.rollback();
        throw new Error(`Không tìm thấy phòng MaPhong=${booking.MaPhong}`);
      }

      let outcome = "DaDatCoc";

      if (String(room.TrangThai).trim() === "Trong") {
        const [updateDp] = await conn.execute(
          `UPDATE datphong
           SET TrangThai = 'DaDatCoc',
               ThoiGianThanhToan = NOW(),
               ThoiGianHetHanGiu = DATE_ADD(NOW(), INTERVAL ? HOUR)
           WHERE MaDP = ? AND TrangThai = 'ChoThanhToan'`,
          [Number(holdHours), Number(booking.MaDP)],
        );

        if (updateDp.affectedRows === 0) {
          await conn.rollback();
          return {
            found: true,
            alreadyProcessed: true,
            outcome: "DaDatCoc",
            maDP: booking.MaDP,
          };
        }

        await conn.execute(
          `UPDATE phong SET TrangThai = 'DaDatCoc' WHERE MaPhong = ?`,
          [Number(booking.MaPhong)],
        );
        outcome = "DaDatCoc";
      } else {
        const [updateDup] = await conn.execute(
          `UPDATE datphong
           SET TrangThai = 'TrungLapCanHoan',
               ThoiGianThanhToan = NOW(),
               ThoiGianHetHanGiu = NULL,
               GhiChuHoanCoc = ?
           WHERE MaDP = ? AND TrangThai = 'ChoThanhToan'`,
          [
            `Trùng lặp thanh toán do phòng ${room.TenPhong} đã ở trạng thái ${room.TrangThai}, chờ hoàn 100% tiền cọc`,
            Number(booking.MaDP),
          ],
        );

        if (updateDup.affectedRows === 0) {
          await conn.rollback();
          return {
            found: true,
            alreadyProcessed: true,
            outcome: "TrungLapCanHoan",
            maDP: booking.MaDP,
          };
        }
        outcome = "TrungLapCanHoan";
      }

      await conn.commit();
      return {
        found: true,
        alreadyProcessed: false,
        outcome,
        maDP: booking.MaDP,
      };
    } catch (error) {
      await conn.rollback();
      throw error;
    } finally {
      conn.release();
    }
  },

  // 9. TRANSACTION XÁC NHẬN HOÀN CỌC (ChotThue | KhongThue | TrungLap)
  confirmRefundTransaction: async ({
    maDP,
    ketQua,
    phuongThucHoan,
    ghiChuHoanCoc,
    nguoiXuLy,
  }) => {
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      const [dpRows] = await conn.execute(
        `SELECT * FROM datphong WHERE MaDP = ? FOR UPDATE`,
        [Number(maDP)],
      );
      const booking = dpRows[0];

      if (!booking) {
        await conn.rollback();
        return { error: "NOT_FOUND" };
      }

      let nextBookingStatus = "";
      let shouldReopenRoom = false;

      if (ketQua === "TrungLap") {
        if (booking.TrangThai !== "TrungLapCanHoan") {
          await conn.rollback();
          return {
            error: "INVALID_STATUS",
            currentStatus: booking.TrangThai,
            message:
              "Chỉ đơn ở trạng thái TrungLapCanHoan mới được hoàn cọc trùng lặp.",
          };
        }
        nextBookingStatus = "DaHoanCoc_KhongThue";
        shouldReopenRoom = false;
      } else if (ketQua === "KhongThue") {
        if (booking.TrangThai !== "DaDatCoc") {
          await conn.rollback();
          return {
            error: "INVALID_STATUS",
            currentStatus: booking.TrangThai,
            message:
              "Chỉ đơn ở trạng thái DaDatCoc mới có thể xác nhận hoàn cọc không thuê.",
          };
        }
        nextBookingStatus = "DaHoanCoc_KhongThue";
        shouldReopenRoom = true;
      } else if (ketQua === "ChotThue") {
        if (booking.TrangThai !== "DaDatCoc") {
          await conn.rollback();
          return {
            error: "INVALID_STATUS",
            currentStatus: booking.TrangThai,
            message:
              "Chỉ đơn ở trạng thái DaDatCoc mới có thể xác nhận hoàn cọc chốt thuê.",
          };
        }
        nextBookingStatus = "DaHoanCoc_ChotThue";
        shouldReopenRoom = false;
      } else {
        await conn.rollback();
        return { error: "INVALID_ACTION" };
      }

      const [roomRows] = await conn.execute(
        `SELECT MaPhong, TrangThai FROM phong WHERE MaPhong = ? FOR UPDATE`,
        [Number(booking.MaPhong)],
      );
      const room = roomRows[0];

      await conn.execute(
        `UPDATE datphong
         SET TrangThai = ?,
             PhuongThucHoan = ?,
             SoTienHoan = SoTienCoc,
             ThoiGianHoanCoc = NOW(),
             GhiChuHoanCoc = ?,
             NguoiXuLy = ?
         WHERE MaDP = ?`,
        [
          nextBookingStatus,
          phuongThucHoan,
          ghiChuHoanCoc || null,
          Number(nguoiXuLy),
          Number(maDP),
        ],
      );

      if (shouldReopenRoom && room && room.TrangThai === "DaDatCoc") {
        const [otherActive] = await conn.execute(
          `SELECT MaDP FROM datphong WHERE MaPhong = ? AND MaDP != ? AND TrangThai = 'DaDatCoc' LIMIT 1`,
          [Number(booking.MaPhong), Number(maDP)],
        );
        if (otherActive.length === 0) {
          await conn.execute(
            `UPDATE phong SET TrangThai = 'Trong' WHERE MaPhong = ?`,
            [Number(booking.MaPhong)],
          );
        }
      }

      await conn.commit();
      return {
        success: true,
        nextBookingStatus,
        reopenedRoom: shouldReopenRoom,
      };
    } catch (error) {
      await conn.rollback();
      throw error;
    } finally {
      conn.release();
    }
  },

  // 10. Lấy danh sách đơn quản lý theo phạm vi phòng được phép truy cập
  getManagementList: async ({
    allowedRoomIds = [],
    maKhu,
    maPhong,
    trangThai,
    keyword,
  }) => {
    if (!allowedRoomIds || allowedRoomIds.length === 0) return [];

    const placeholders = allowedRoomIds.map(() => "?").join(",");
    let sql = `${SELECT_BOOKING_DETAIL_SQL} WHERE dp.MaPhong IN (${placeholders}) `;
    const params = [...allowedRoomIds.map(Number)];

    if (maKhu && maKhu !== "ALL") {
      sql += ` AND p.MaKhu = ? `;
      params.push(Number(maKhu));
    }

    if (maPhong && maPhong !== "ALL") {
      sql += ` AND dp.MaPhong = ? `;
      params.push(Number(maPhong));
    }

    if (trangThai && trangThai !== "ALL") {
      sql += ` AND dp.TrangThai = ? `;
      params.push(String(trangThai).trim());
    }

    if (keyword && String(keyword).trim() !== "") {
      const kw = `%${String(keyword).trim()}%`;
      sql += ` AND (
        dp.MaTraCuu LIKE ?
        OR dp.SDT LIKE ?
        OR dp.HoTenKhach LIKE ?
        OR dp.Email LIKE ?
        OR p.TenPhong LIKE ?
      ) `;
      params.push(kw, kw, kw, kw, kw);
    }

    sql += `
      ORDER BY
        CASE dp.TrangThai
          WHEN 'TrungLapCanHoan' THEN 1
          WHEN 'DaDatCoc' THEN 2
          WHEN 'ChoThanhToan' THEN 3
          ELSE 4
        END ASC,
        dp.ThoiGianTao DESC,
        dp.MaDP DESC
    `;

    const [rows] = await db.execute(sql, params);
    return rows;
  },

  // 11. Tạo thông báo nội bộ (MaLTB = 6) gửi cho Chủ trọ và Quản lý khu trọ
  createBookingNotification: async (
    { maLTB = 6, maQuanLyKhu, tieuDe, noiDung },
    conn = db,
  ) => {
    const [chuTroRows] = await conn.execute(
      `SELECT MaND FROM nguoidung WHERE Quyen = 'ChuTro'`,
    );

    const recipientSet = new Set();
    if (maQuanLyKhu) recipientSet.add(Number(maQuanLyKhu));
    chuTroRows.forEach((r) => recipientSet.add(Number(r.MaND)));

    const dsNguoiNhan = Array.from(recipientSet).filter((id) => id > 0);
    if (dsNguoiNhan.length === 0) return { maTB: null, dsNguoiNhan: [] };

    const ndGui = Number(chuTroRows[0]?.MaND || maQuanLyKhu || 1);

    const [tbRes] = await conn.execute(
      `INSERT INTO thongbao (MaTBGoc, NDGui, MaLTB, TieuDe, NoiDung, NgayGui)
       VALUES (NULL, ?, ?, ?, ?, NOW())`,
      [ndGui, Number(maLTB) || 6, tieuDe, noiDung],
    );

    const maTB = tbRes.insertId;
    for (const ndNhan of dsNguoiNhan) {
      await conn.execute(
        `INSERT IGNORE INTO nhanthongbao (MaTB, NDNhan, TrangThai)
         VALUES (?, ?, 'ChuaDoc')`,
        [maTB, ndNhan],
      );
    }

    return { maTB, dsNguoiNhan };
  },

  // Alias trả về trực tiếp maTB để khớp với datPhong.controller.js
  createInternalNotification: async (
    { maLTB = 6, maQuanLyKhu, tieuDe, noiDung },
    conn = db,
  ) => {
    const result = await DatPhongModel.createBookingNotification(
      { maLTB, maQuanLyKhu, tieuDe, noiDung },
      conn,
    );
    return result.maTB;
  },

  // 12. Hủy đơn QR quá 15 phút theo OrderCode và đảm bảo phòng về 'Trong'
  cancelExpiredQrByOrderCode: async (orderCode) => {
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      const [rows] = await conn.execute(
        `SELECT MaDP, MaPhong, TrangThai, ThoiGianHetHanQR
         FROM datphong
         WHERE OrderCode = ?
         FOR UPDATE`,
        [Number(orderCode)],
      );

      const dp = rows[0];
      if (!dp) {
        await conn.commit();
        return { updated: false, reason: "NOT_FOUND" };
      }

      if (dp.TrangThai !== "ChoThanhToan") {
        await conn.commit();
        return { updated: false, trangThai: dp.TrangThai };
      }

      await conn.execute(
        `UPDATE datphong
         SET TrangThai = 'DaHuy',
             GhiChuHoanCoc = 'Tự động hủy do quá 15 phút chưa hoàn tất thanh toán'
         WHERE MaDP = ?`,
        [dp.MaDP],
      );

      const [activeDeposits] = await conn.execute(
        `SELECT COUNT(*) AS cnt
         FROM datphong
         WHERE MaPhong = ? AND TrangThai IN ('DaDatCoc', 'DaHoanCoc_ChotThue')`,
        [dp.MaPhong],
      );

      if (Number(activeDeposits[0]?.cnt || 0) === 0) {
        await conn.execute(
          `UPDATE phong
           SET TrangThai = 'Trong'
           WHERE MaPhong = ? AND TrangThai = 'DaDatCoc'`,
          [dp.MaPhong],
        );
      }

      await conn.commit();
      return { updated: true, maPhong: dp.MaPhong, trangThai: "DaHuy" };
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  },

  // 13. Cron Job xử lý hàng loạt: hủy đơn QR quá 15 phút + mở lại phòng quá hạn giữ 48h
  processExpiredBookings: async () => {
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      const [expiredQrRows] = await conn.execute(
        `SELECT MaDP, MaPhong
         FROM datphong
         WHERE TrangThai = 'ChoThanhToan'
           AND ThoiGianHetHanQR <= NOW()
         FOR UPDATE`,
      );

      let cancelledQrCount = 0;
      for (const row of expiredQrRows) {
        await conn.execute(
          `UPDATE datphong
           SET TrangThai = 'DaHuy',
               GhiChuHoanCoc = 'Tự động hủy do quá 15 phút chưa hoàn tất thanh toán'
           WHERE MaDP = ?`,
          [row.MaDP],
        );
        cancelledQrCount++;

        const [cntRows] = await conn.execute(
          `SELECT COUNT(*) AS cnt
           FROM datphong
           WHERE MaPhong = ? AND TrangThai IN ('DaDatCoc', 'DaHoanCoc_ChotThue')`,
          [row.MaPhong],
        );
        if (Number(cntRows[0]?.cnt || 0) === 0) {
          await conn.execute(
            `UPDATE phong SET TrangThai = 'Trong'
             WHERE MaPhong = ? AND TrangThai = 'DaDatCoc'`,
            [row.MaPhong],
          );
        }
      }

      const [expiredHoldRows] = await conn.execute(
        `SELECT dp.MaDP, dp.MaTraCuu, dp.MaPhong, dp.HoTenKhach, dp.SDT, dp.Email, dp.SoTienCoc,
                DATE_FORMAT(dp.ThoiGianHetHanGiu, '%Y-%m-%d %H:%i:%s') AS ThoiGianHetHanGiu,
                p.TenPhong, k.TenKhu, k.MaND AS MaQuanLyKhu
         FROM datphong dp
         INNER JOIN phong p ON dp.MaPhong = p.MaPhong
         INNER JOIN khutro k ON p.MaKhu = k.MaKhu
         WHERE dp.TrangThai = 'DaDatCoc'
           AND dp.ThoiGianHetHanGiu IS NOT NULL
           AND dp.ThoiGianHetHanGiu <= NOW()
         FOR UPDATE`,
      );

      for (const row of expiredHoldRows) {
        await conn.execute(
          `UPDATE datphong
           SET TrangThai = 'QuaHanMatCoc',
               GhiChuHoanCoc = 'Quá thời hạn giữ chỗ mà khách không đến xem phòng'
           WHERE MaDP = ?`,
          [row.MaDP],
        );
        await conn.execute(
          `UPDATE phong SET TrangThai = 'Trong'
           WHERE MaPhong = ? AND TrangThai = 'DaDatCoc'`,
          [row.MaPhong],
        );
      }

      await conn.commit();
      return {
        cancelledQrCount,
        expiredHoldRows,
        expiredHoldList: expiredHoldRows,
      };
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  },

  // 14. Xóa vĩnh viễn đơn đặt cọc đã hủy hoặc quá hạn mất cọc
  deleteExpiredOrCancelledById: async (maDP) => {
    const sql = `
      DELETE FROM datphong
      WHERE MaDP = ?
        AND TrangThai IN ('DaHuy', 'QuaHanMatCoc')
    `;
    const [result] = await db.execute(sql, [Number(maDP)]);
    return result.affectedRows > 0;
  },
};

module.exports = DatPhongModel;
````

## File: src/app/models/giaDienNuoc.model.js
````javascript
// server/src/app/models/giaDienNuoc.model.js
const db = require('../../database/db');

const GiaDienNuocModel = {
  // 1. Lấy toàn bộ lịch sử đơn giá điện nước (mới nhất lên đầu)
  getAll: async () => {
    const sql = `
      SELECT MaGia, GiaDien, GiaNuoc,
             DATE_FORMAT(NgayApDung, '%Y-%m-%d') AS NgayApDung
      FROM GiaDienNuoc
      ORDER BY NgayApDung DESC, MaGia DESC
    `;
    const [rows] = await db.execute(sql);
    return rows;
  },

  // 2. Lấy đơn giá điện nước đang áp dụng hiện tại
  getCurrentPrice: async () => {
    const sql = `
      SELECT MaGia, GiaDien, GiaNuoc,
             DATE_FORMAT(NgayApDung, '%Y-%m-%d') AS NgayApDung
      FROM GiaDienNuoc
      ORDER BY NgayApDung DESC, MaGia DESC
      LIMIT 1
    `;
    const [rows] = await db.execute(sql);
    return rows[0] || { MaGia: 0, GiaDien: 3800, GiaNuoc: 18000, NgayApDung: '2026-08-01' };
  },

  // 3. Lấy chi tiết 1 mốc giá theo MaGia
  getById: async (maGia) => {
    const sql = `
      SELECT MaGia, GiaDien, GiaNuoc,
             DATE_FORMAT(NgayApDung, '%Y-%m-%d') AS NgayApDung
      FROM GiaDienNuoc
      WHERE MaGia = ?
      LIMIT 1
    `;
    const [rows] = await db.execute(sql, [Number(maGia)]);
    return rows[0] || null;
  },

  // 4. Thêm mốc giá điện nước mới (lưu lịch sử biến động giá)
  create: async ({ GiaDien, GiaNuoc, NgayApDung }) => {
    const sql = `
      INSERT INTO GiaDienNuoc (GiaDien, GiaNuoc, NgayApDung)
      VALUES (?, ?, ?)
    `;
    const [result] = await db.execute(sql, [
      Number(GiaDien),
      Number(GiaNuoc),
      NgayApDung,
    ]);
    return result.insertId;
  },

  // 5. Cập nhật một bản ghi giá điện nước
  update: async (maGia, { GiaDien, GiaNuoc, NgayApDung }) => {
    const sql = `
      UPDATE GiaDienNuoc
      SET GiaDien = ?, GiaNuoc = ?, NgayApDung = ?
      WHERE MaGia = ?
    `;
    const [result] = await db.execute(sql, [
      Number(GiaDien),
      Number(GiaNuoc),
      NgayApDung,
      Number(maGia),
    ]);
    return result.affectedRows > 0;
  },

  // 6. Xóa bản ghi giá điện nước
  delete: async (maGia) => {
    const sql = `DELETE FROM GiaDienNuoc WHERE MaGia = ?`;
    const [result] = await db.execute(sql, [Number(maGia)]);
    return result.affectedRows > 0;
  },
};

module.exports = GiaDienNuocModel;
````

## File: src/app/models/hoaDon.model.js
````javascript
// server/src/app/models/hoaDon.model.js
const db = require('../../database/db');

const HoaDonModel = {
  // 1. Lấy toàn bộ danh sách hóa đơn (sắp xếp mới nhất lên đầu)
  getAll: async () => {
    const [rows] = await db.execute(
      `SELECT MaHD, MaCS, MaPhong, MaGia, TienPhong, TienDien, TienNuoc,
              TienPhuPhi, TienPhatSinh, TongTien, TienDaTra,
              DATE_FORMAT(NgayTinh, '%Y-%m-%d') AS NgayTinh
       FROM HoaDon
       ORDER BY NgayTinh DESC, MaHD DESC`
    );
    return rows;
  },

  // 2. Lấy chi tiết 1 hóa đơn theo MaHD
  getById: async (maHD) => {
    const [rows] = await db.execute(
      `SELECT MaHD, MaCS, MaPhong, MaGia, TienPhong, TienDien, TienNuoc,
              TienPhuPhi, TienPhatSinh, TongTien, TienDaTra,
              DATE_FORMAT(NgayTinh, '%Y-%m-%d') AS NgayTinh
       FROM HoaDon
       WHERE MaHD = ?
       LIMIT 1`,
      [Number(maHD)]
    );
    return rows[0] || null;
  },

  // 3. Kiểm tra phòng đã có hóa đơn trong tháng (YYYY-MM) theo NgayTinh
  getByPhongAndMonth: async (maPhong, thangNam) => {
    const [rows] = await db.execute(
      `SELECT MaHD, MaCS, MaPhong, DATE_FORMAT(NgayTinh, '%Y-%m-%d') AS NgayTinh
       FROM HoaDon
       WHERE MaPhong = ? AND DATE_FORMAT(NgayTinh, '%Y-%m') = ?
       LIMIT 1`,
      [Number(maPhong), String(thangNam).trim()]
    );
    return rows[0] || null;
  },

  // 4. Kiểm tra chỉ số điện nước (MaCS) đã được lập hóa đơn chưa
  getByMaCS: async (maCS) => {
    const [rows] = await db.execute(
      `SELECT MaHD, MaCS, MaPhong
       FROM HoaDon
       WHERE MaCS = ?
       LIMIT 1`,
      [Number(maCS)]
    );
    return rows[0] || null;
  },

  // 5. Lấy danh sách hóa đơn theo danh sách mã phòng (Phục vụ Quản lý & Khách thuê)
  getByRoomIds: async (roomIds = []) => {
    if (!Array.isArray(roomIds) || roomIds.length === 0) return [];
    const placeholders = roomIds.map(() => '?').join(',');
    const [rows] = await db.execute(
      `SELECT MaHD, MaCS, MaPhong, MaGia, TienPhong, TienDien, TienNuoc,
              TienPhuPhi, TienPhatSinh, TongTien, TienDaTra,
              DATE_FORMAT(NgayTinh, '%Y-%m-%d') AS NgayTinh
       FROM HoaDon
       WHERE MaPhong IN (${placeholders})
       ORDER BY NgayTinh DESC, MaHD DESC`,
      roomIds.map(Number)
    );
    return rows;
  },

  // 6. Tạo hóa đơn mới
  create: async (data) => {
    const {
      MaCS,
      MaPhong,
      MaGia,
      TienPhong,
      TienDien,
      TienNuoc,
      TienPhuPhi,
      TienPhatSinh,
      TongTien,
      TienDaTra = 0,
      NgayTinh,
    } = data;

    const [result] = await db.execute(
      `INSERT INTO HoaDon
        (MaCS, MaPhong, MaGia, TienPhong, TienDien, TienNuoc, TienPhuPhi, TienPhatSinh, TongTien, TienDaTra, NgayTinh)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        Number(MaCS),
        Number(MaPhong),
        Number(MaGia),
        Number(TienPhong) || 0,
        Number(TienDien) || 0,
        Number(TienNuoc) || 0,
        Number(TienPhuPhi) || 0,
        Number(TienPhatSinh) || 0,
        Number(TongTien) || 0,
        Number(TienDaTra) || 0,
        NgayTinh,
      ]
    );
    return result.insertId;
  },

  // 7. Cập nhật hóa đơn (Khi sửa chỉ số điện nước hoặc thêm/bỏ phí phát sinh)
  update: async (maHD, data) => {
    const {
      TienPhong,
      TienDien,
      TienNuoc,
      TienPhuPhi,
      TienPhatSinh,
      TongTien,
      NgayTinh,
    } = data;

    const [result] = await db.execute(
      `UPDATE HoaDon
       SET TienPhong = ?,
           TienDien = ?,
           TienNuoc = ?,
           TienPhuPhi = ?,
           TienPhatSinh = ?,
           TongTien = ?,
           NgayTinh = ?
       WHERE MaHD = ?`,
      [
        Number(TienPhong) || 0,
        Number(TienDien) || 0,
        Number(TienNuoc) || 0,
        Number(TienPhuPhi) || 0,
        Number(TienPhatSinh) || 0,
        Number(TongTien) || 0,
        NgayTinh,
        Number(maHD),
      ]
    );
    return result.affectedRows > 0;
  },

  // 8. Xóa hóa đơn
  delete: async (maHD) => {
    const [result] = await db.execute(
      `DELETE FROM HoaDon WHERE MaHD = ?`,
      [Number(maHD)]
    );
    return result.affectedRows > 0;
  },
};

module.exports = HoaDonModel;
````

## File: src/app/models/hopDong.model.js
````javascript
// server/src/app/models/hopDong.model.js
const db = require('../../database/db');
const ChiTietHopDongModel = require('./chiTietHopDong.model');
const ChiTietPhiDichVuModel = require('./chiTietPhiDichVu.model');
const { getTodayVN, isTamTruConHieuLuc } = require('../../utils/tamTru.util');

// Chuẩn hóa danh sách dịch vụ nhận từ Frontend (hỗ trợ cả number[] lẫn { MaDV, MaPDV, SoLuong }[])
const chuanHoaMapDichVu = (rawList = [], fallbackSoLuongMap = null) => {
  const mapDichVu = new Map();
  if (!Array.isArray(rawList)) return mapDichVu;

  for (const item of rawList) {
    const isObject = typeof item === 'object' && item !== null;
    const rawMaDV = isObject ? item.MaDV ?? item.MaPDV : item;
    const maDV = Number(rawMaDV);
    if (!Number.isInteger(maDV) || maDV <= 0) continue;

    let soLuong = 1;
    if (isObject && item.SoLuong !== undefined && item.SoLuong !== null) {
      const parsed = Math.floor(Number(item.SoLuong));
      if (!Number.isFinite(parsed) || parsed <= 0) continue;
      soLuong = parsed;
    } else if (fallbackSoLuongMap instanceof Map && fallbackSoLuongMap.has(maDV)) {
      soLuong = Math.max(1, Math.floor(Number(fallbackSoLuongMap.get(maDV))) || 1);
    }

    mapDichVu.set(maDV, soLuong);
  }

  return mapDichVu;
};

// Tạo Error nghiệp vụ có mã HTTP rõ ràng
function createBusinessError(message, statusCode = 400) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

// Đồng bộ lại trạng thái phòng an toàn (không ghi đè BaoTri hoặc phòng đang có đơn DaDatCoc)
const dongBoTrangThaiPhong = async (conn, maPhong) => {
  const [phongRows] = await conn.execute(
    `SELECT TrangThai FROM Phong WHERE MaPhong = ? LIMIT 1`,
    [Number(maPhong)]
  );
  if (!phongRows.length) return;

  if (phongRows[0].TrangThai === 'BaoTri') return;

  const [activeHD] = await conn.execute(
    `SELECT COUNT(*) AS cnt
     FROM HopDongThue
     WHERE MaPhong = ? AND TrangThai = 'ConHieuLuc'`,
    [Number(maPhong)]
  );

  if (Number(activeHD[0]?.cnt || 0) > 0) {
    await conn.execute(
      `UPDATE Phong SET TrangThai = 'DangThue' WHERE MaPhong = ?`,
      [Number(maPhong)]
    );
    return;
  }

  let trangThaiMoi = 'Trong';
  try {
    const [activeDatCoc] = await conn.execute(
      `SELECT COUNT(*) AS cnt
       FROM DatPhong
       WHERE MaPhong = ? AND TrangThai = 'DaDatCoc'`,
      [Number(maPhong)]
    );
    if (Number(activeDatCoc[0]?.cnt || 0) > 0) {
      trangThaiMoi = 'DaDatCoc';
    }
  } catch {
    trangThaiMoi = 'Trong';
  }

  await conn.execute(`UPDATE Phong SET TrangThai = ? WHERE MaPhong = ?`, [
    trangThaiMoi,
    Number(maPhong),
  ]);
};

// Kiểm tra hợp lệ danh sách MaND phải là tài khoản KhachThue thật trong DB
const kiemTraDanhSachKhachThue = async (conn, danhSachTV = []) => {
  const ids = [...new Set(danhSachTV.map((tv) => Number(tv.MaND)).filter((id) => id > 0))];
  if (ids.length === 0) {
    throw createBusinessError('Hợp đồng phải có ít nhất 1 khách thuê hợp lệ.', 400);
  }
  const placeholders = ids.map(() => '?').join(',');
  const [rows] = await conn.execute(
    `SELECT MaND, Quyen FROM NguoiDung WHERE MaND IN (${placeholders})`,
    ids
  );
  if (rows.length !== ids.length) {
    throw createBusinessError('Có tài khoản khách thuê không tồn tại trong hệ thống.', 400);
  }
  const saiQuyen = rows.find((r) => r.Quyen !== 'KhachThue');
  if (saiQuyen) {
    throw createBusinessError(
      `Tài khoản #${saiQuyen.MaND} không thuộc vai trò Khách thuê, không thể thêm vào hợp đồng.`,
      400
    );
  }
};

// Kiểm tra tính toàn vẹn của MaHDTCu (tồn tại, cùng phòng, không rẽ nhánh, không tạo vòng lặp)
const kiemTraHopDongCu = async (conn, { maHDTCu, maPhong, currentMaHDT = null }) => {
  if (!maHDTCu) return null;
  const idCu = Number(maHDTCu);
  if (!Number.isInteger(idCu) || idCu <= 0) {
    throw createBusinessError('Mã hợp đồng kỳ trước không hợp lệ.', 400);
  }
  if (currentMaHDT && idCu === Number(currentMaHDT)) {
    throw createBusinessError(
      'Hợp đồng kỳ trước không thể trùng với chính hợp đồng hiện tại.',
      400
    );
  }

  const [hdCuRows] = await conn.execute(
    `SELECT MaHDT, MaPhong, MaHDTCu,
            DATE_FORMAT(NgayBD, '%Y-%m-%d') AS NgayBD,
            DATE_FORMAT(NgayKT, '%Y-%m-%d') AS NgayKT,
            TrangThai
     FROM HopDongThue
     WHERE MaHDT = ?
     LIMIT 1`,
    [idCu]
  );
  if (!hdCuRows.length) {
    throw createBusinessError(`Không tìm thấy hợp đồng kỳ trước #${idCu}.`, 404);
  }

  const hdCu = hdCuRows[0];
  if (Number(hdCu.MaPhong) !== Number(maPhong)) {
    throw createBusinessError(
      `Hợp đồng kỳ trước #${idCu} không thuộc cùng phòng đang lập hợp đồng.`,
      400
    );
  }

  // Chống rẽ nhánh: 1 hợp đồng cũ chỉ được nối tiếp sang tối đa 1 hợp đồng mới
  const sqlBranch = currentMaHDT
    ? `SELECT MaHDT FROM HopDongThue WHERE MaHDTCu = ? AND MaHDT != ? LIMIT 1`
    : `SELECT MaHDT FROM HopDongThue WHERE MaHDTCu = ? LIMIT 1`;
  const paramsBranch = currentMaHDT ? [idCu, Number(currentMaHDT)] : [idCu];
  const [branchRows] = await conn.execute(sqlBranch, paramsBranch);
  if (branchRows.length > 0) {
    throw createBusinessError(
      `Hợp đồng #${idCu} đã được gia hạn/nối tiếp bởi hợp đồng #${branchRows[0].MaHDT}.`,
      400
    );
  }

  // Chống tham chiếu vòng gián tiếp (A -> B -> A) khi sửa
  if (currentMaHDT) {
    let cursor = hdCu.MaHDTCu ? Number(hdCu.MaHDTCu) : null;
    const visited = new Set([Number(currentMaHDT), idCu]);
    while (cursor) {
      if (visited.has(cursor)) {
        throw createBusinessError(
          'Phát hiện tham chiếu vòng trong chuỗi hợp đồng kỳ trước!',
          400
        );
      }
      visited.add(cursor);
      const [parentRows] = await conn.execute(
        `SELECT MaHDTCu FROM HopDongThue WHERE MaHDT = ? LIMIT 1`,
        [cursor]
      );
      cursor = parentRows[0]?.MaHDTCu ? Number(parentRows[0].MaHDTCu) : null;
    }
  }

  return hdCu;
};

// Kiểm tra chống chồng lấn thời gian giữa các hợp đồng ConHieuLuc trên cùng 1 phòng
const kiemTraChongLanPhong = async (
  conn,
  { maPhong, ngayBD, ngayKT, excludeMaHDTList = [] }
) => {
  const excludes = excludeMaHDTList.map(Number).filter((id) => id > 0);
  let sql = `
    SELECT MaHDT,
           DATE_FORMAT(NgayBD, '%Y-%m-%d') AS NgayBD,
           DATE_FORMAT(NgayKT, '%Y-%m-%d') AS NgayKT
    FROM HopDongThue
    WHERE MaPhong = ?
      AND TrangThai = 'ConHieuLuc'
      AND NgayBD <= ?
      AND NgayKT >= ?
  `;
  const params = [Number(maPhong), ngayKT, ngayBD];

  if (excludes.length > 0) {
    sql += ` AND MaHDT NOT IN (${excludes.map(() => '?').join(',')})`;
    params.push(...excludes);
  }

  sql += ` LIMIT 1`;
  const [conflicts] = await conn.execute(sql, params);
  if (conflicts.length > 0) {
    const c = conflicts[0];
    throw createBusinessError(
      `Phòng đã có hợp đồng còn hiệu lực #${c.MaHDT} (${c.NgayBD} đến ${c.NgayKT}) bị chồng lấn thời gian!`,
      409
    );
  }
};

// Chuẩn bị dữ liệu kế thừa tạm trú khi gia hạn hợp đồng nối tiếp (MaHDTCu)
const chuanBiKeThuaTamTru = async (conn, { hdCu, ngayBDMoi, danhSachTVMoi }) => {
  if (!hdCu) return danhSachTVMoi;

  const ctCuRows = await ChiTietHopDongModel.getByMaHDT(hdCu.MaHDT, conn);
  if (!ctCuRows.length) return danhSachTVMoi;

  const daiDienCu = ctCuRows.find((r) => r.VaiTro === 'DaiDien')?.MaND;
  const daiDienMoi = danhSachTVMoi.find((r) => r.VaiTro === 'DaiDien')?.MaND;
  const giuNguyenDaiDien = Boolean(
    daiDienCu && daiDienMoi && Number(daiDienCu) === Number(daiDienMoi)
  );

  const mapCu = new Map(ctCuRows.map((r) => [Number(r.MaND), r]));

  return danhSachTVMoi.map((tvMoi) => {
    const tvCu = mapCu.get(Number(tvMoi.MaND));
    if (!tvCu) {
      return { ...tvMoi, TamTru: 'ChuaDangKy' };
    }

    const conHanTaiNgayBatDauMoi = Boolean(
      isTamTruConHieuLuc(tvCu.TamTru) &&
        tvCu.NgayKTTamTru &&
        tvCu.NgayKTTamTru >= ngayBDMoi
    );

    if (giuNguyenDaiDien && conHanTaiNgayBatDauMoi) {
      return {
        ...tvMoi,
        TamTru: tvCu.TamTru,
        HinhThucTamTru: tvCu.HinhThucTamTru,
        NgayBDTamTru: tvCu.NgayBDTamTru,
        NgayKTTamTru: tvCu.NgayKTTamTru,
      };
    }

    return {
      ...tvMoi,
      TamTru: 'ChuaDangKy',
      HinhThucTamTru: null,
      NgayBDTamTru: null,
      NgayKTTamTru: null,
    };
  });
};

const HopDongModel = {
  // Tự động chuyển các hợp đồng ConHieuLuc đã quá NgayKT sang HetHan & đồng bộ trạng thái phòng
  dongBoHopDongQuaHan: async () => {
    const todayVN = getTodayVN();
    const [expiredRows] = await db.execute(
      `SELECT MaHDT, MaPhong
       FROM HopDongThue
       WHERE TrangThai = 'ConHieuLuc' AND NgayKT < ?`,
      [todayVN]
    );
    if (!expiredRows.length) return 0;

    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();
      const ids = expiredRows.map((r) => Number(r.MaHDT));
      const placeholders = ids.map(() => '?').join(',');
      await conn.execute(
        `UPDATE HopDongThue SET TrangThai = 'HetHan' WHERE MaHDT IN (${placeholders})`,
        ids
      );

      const phongIds = [...new Set(expiredRows.map((r) => Number(r.MaPhong)))];
      for (const maPhong of phongIds) {
        await dongBoTrangThaiPhong(conn, maPhong);
      }

      await conn.commit();
      return ids.length;
    } catch (error) {
      await conn.rollback();
      console.error('Lỗi dongBoHopDongQuaHan:', error.message);
      return 0;
    } finally {
      conn.release();
    }
  },

  getAll: async () => {
    const [rows] = await db.execute(
      `SELECT MaHDT, MaPhong, MaHDTCu,
              DATE_FORMAT(NgayBD, '%Y-%m-%d') AS NgayBD,
              DATE_FORMAT(NgayKT, '%Y-%m-%d') AS NgayKT,
              DATE_FORMAT(NgayKy, '%Y-%m-%d') AS NgayKy,
              TienCoc, TrangThai
       FROM HopDongThue
       ORDER BY MaHDT DESC`
    );
    return rows;
  },

  getNguoiDungById: async (maND) => {
    const [rows] = await db.execute(
      `SELECT MaND, TenTK, Quyen FROM NguoiDung WHERE MaND = ? LIMIT 1`,
      [Number(maND)]
    );
    return rows[0] || null;
  },

  getByMaPhongList: async (maPhongIds = []) => {
    if (!Array.isArray(maPhongIds) || maPhongIds.length === 0) return [];
    const placeholders = maPhongIds.map(() => '?').join(',');
    const [rows] = await db.execute(
      `SELECT MaHDT, MaPhong, MaHDTCu,
              DATE_FORMAT(NgayBD, '%Y-%m-%d') AS NgayBD,
              DATE_FORMAT(NgayKT, '%Y-%m-%d') AS NgayKT,
              DATE_FORMAT(NgayKy, '%Y-%m-%d') AS NgayKy,
              TienCoc, TrangThai
       FROM HopDongThue
       WHERE MaPhong IN (${placeholders})
       ORDER BY MaHDT DESC`,
      maPhongIds.map(Number)
    );
    return rows;
  },

  getHopDongCoBanById: async (maHDT) => {
    const [rows] = await db.execute(
      `SELECT MaHDT, MaPhong, MaHDTCu, TrangThai,
              DATE_FORMAT(NgayBD, '%Y-%m-%d') AS NgayBD,
              DATE_FORMAT(NgayKT, '%Y-%m-%d') AS NgayKT
       FROM HopDongThue
       WHERE MaHDT = ?
       LIMIT 1`,
      [Number(maHDT)]
    );
    return rows[0] || null;
  },

  checkPhongThuocQuanLy: async (maPhong, maND) => {
    const [rows] = await db.execute(
      `SELECT 1
       FROM Phong p
       INNER JOIN KhuTro kt ON p.MaKhu = kt.MaKhu
       WHERE p.MaPhong = ? AND kt.MaND = ?
       LIMIT 1`,
      [Number(maPhong), Number(maND)]
    );
    return rows.length > 0;
  },

  checkHopDongThuocQuanLy: async (maHDT, maND) => {
    const [rows] = await db.execute(
      `SELECT 1
       FROM HopDongThue hdt
       INNER JOIN Phong p ON hdt.MaPhong = p.MaPhong
       INNER JOIN KhuTro kt ON p.MaKhu = kt.MaKhu
       WHERE hdt.MaHDT = ? AND kt.MaND = ?
       LIMIT 1`,
      [Number(maHDT), Number(maND)]
    );
    return rows.length > 0;
  },

  // 1. Lấy danh sách hợp đồng (Tương thích TiDB Cloud: tách subquery khỏi mệnh đề JOIN ... ON)
  getDanhSachHopDong: async ({
    trangThai = '',
    maKhu = '',
    maPhong = '',
    maND = null,
    quyen = '',
  }) => {
    const todayVN = getTodayVN();
    let sql = `
      SELECT 
        hdt.MaHDT, hdt.MaPhong, hdt.MaHDTCu,
        DATE_FORMAT(hdt.NgayBD, '%Y-%m-%d') AS NgayBD,
        DATE_FORMAT(hdt.NgayKT, '%Y-%m-%d') AS NgayKT,
        DATE_FORMAT(hdt.NgayKy, '%Y-%m-%d') AS NgayKy,
        hdt.TienCoc, hdt.TrangThai,
        p.TenPhong, p.DienTich, p.Gia AS GiaPhong, p.TrangThai AS TrangThaiPhong,
        kt.MaKhu, kt.TenKhu, kt.DiaChi AS DiaChiKhu,
        ndDaiDien.MaND AS MaNDDaiDien,
        COALESCE(ttcnDaiDien.HoTen, ndDaiDien.TenTK) AS TenDaiDien, 
        ttcnDaiDien.SDT AS SDTDaiDien,
        ttcnDaiDien.CCCD AS CCCDDaiDien,
        COALESCE(tvCount.SoThanhVien, 0) AS SoThanhVien
      FROM HopDongThue hdt
      INNER JOIN Phong p ON hdt.MaPhong = p.MaPhong
      INNER JOIN KhuTro kt ON p.MaKhu = kt.MaKhu
      LEFT JOIN (
        SELECT MaHDT, COUNT(*) AS SoThanhVien
        FROM ChiTietHopDongThue
        WHERE NgayDi IS NULL OR NgayDi > ?
        GROUP BY MaHDT
      ) tvCount ON tvCount.MaHDT = hdt.MaHDT
      LEFT JOIN (
        SELECT MaHDT, MaND
        FROM (
          SELECT
            MaHDT,
            MaND,
            ROW_NUMBER() OVER (
              PARTITION BY MaHDT
              ORDER BY
                CASE WHEN NgayDi IS NULL OR NgayDi > ? THEN 0 ELSE 1 END ASC,
                NgayVao ASC,
                MaND ASC
            ) AS rn
          FROM ChiTietHopDongThue
          WHERE VaiTro = 'DaiDien'
        ) rankedDaiDien
        WHERE rankedDaiDien.rn = 1
      ) ctdd ON ctdd.MaHDT = hdt.MaHDT
      LEFT JOIN NguoiDung ndDaiDien ON ctdd.MaND = ndDaiDien.MaND
      LEFT JOIN ThongTinCaNhan ttcnDaiDien ON ndDaiDien.MaND = ttcnDaiDien.MaND
      WHERE 1=1
    `;
    const params = [todayVN, todayVN];

    if (quyen !== 'ChuTro') {
      sql += ` AND kt.MaND = ?`;
      params.push(Number(maND));
    }
    if (trangThai) {
      sql += ` AND hdt.TrangThai = ?`;
      params.push(trangThai);
    }
    if (maKhu) {
      sql += ` AND kt.MaKhu = ?`;
      params.push(Number(maKhu));
    }
    if (maPhong) {
      sql += ` AND p.MaPhong = ?`;
      params.push(Number(maPhong));
    }

    sql += ` ORDER BY hdt.MaHDT DESC`;
    const [rows] = await db.execute(sql, params);
    return rows;
  },

  // 2. Lấy chi tiết đầy đủ của 1 hợp đồng (Đã cô lập dữ liệu lịch sử Hóa đơn, Chỉ số, Giá điện nước & Thành viên)
  getChiTietHopDongById: async (maHDT) => {
    const todayVN = getTodayVN();
    const sqlHopDong = `
      SELECT 
        hdt.MaHDT, hdt.MaPhong, hdt.MaHDTCu,
        DATE_FORMAT(hdt.NgayBD, '%Y-%m-%d') AS NgayBD,
        DATE_FORMAT(hdt.NgayKT, '%Y-%m-%d') AS NgayKT,
        DATE_FORMAT(hdt.NgayKy, '%Y-%m-%d') AS NgayKy,
        DATE_FORMAT(hdtCu.NgayKy, '%Y-%m-%d') AS NgayKyHopDongCu,
        hdt.TienCoc, hdt.TrangThai,
        p.TenPhong, p.DienTich, p.Gia AS GiaPhong, p.TrangThai AS TrangThaiPhong,
        kt.MaKhu, kt.TenKhu, kt.DiaChi AS DiaChiKhuTro,
        chuTro.MaND AS MaChuTro,
        COALESCE(ttcnChuTro.HoTen, chuTro.TenTK) AS TenChuTro,
        ttcnChuTro.GioiTinh AS GioiTinhChuTro,
        ttcnChuTro.CCCD AS CCCDChuTro,
        DATE_FORMAT(ttcnChuTro.NgayCap, '%Y-%m-%d') AS NgayCapChuTro,
        ttcnChuTro.NoiCap AS NoiCapChuTro,
        ttcnChuTro.NamSinh AS NamSinhChuTro,
        ttcnChuTro.SDT AS SDTChuTro, 
        ttcnChuTro.Email AS EmailChuTro,
        ttcnChuTro.DiaChi AS DiaChiChuTro
      FROM HopDongThue hdt
      LEFT JOIN HopDongThue hdtCu ON hdt.MaHDTCu = hdtCu.MaHDT
      INNER JOIN Phong p ON hdt.MaPhong = p.MaPhong
      INNER JOIN KhuTro kt ON p.MaKhu = kt.MaKhu
      INNER JOIN NguoiDung chuTro ON kt.MaND = chuTro.MaND
      LEFT JOIN ThongTinCaNhan ttcnChuTro ON chuTro.MaND = ttcnChuTro.MaND
      WHERE hdt.MaHDT = ?
      LIMIT 1
    `;
    const [hdRows] = await db.execute(sqlHopDong, [Number(maHDT)]);
    if (!hdRows.length) return null;
    const hopDong = hdRows[0];

    const [nganHangRows] = await db.execute(
      `SELECT tt.TenNganHang, tt.STK, tt.ChuTaiKhoan
       FROM ThongTinThanhToan tt
       INNER JOIN NguoiDung nd ON tt.MaND = nd.MaND
       WHERE tt.MaND = ? OR nd.Quyen = 'ChuTro'
       ORDER BY (tt.MaND = ?) DESC, (nd.MaND = 1) DESC, tt.MaTT ASC
       LIMIT 1`,
      [hopDong.MaChuTro, hopDong.MaChuTro]
    );
    hopDong.ThongTinThanhToan = nganHangRows[0] || null;

    const danhSachThanhVien = await ChiTietHopDongModel.getThanhVienByMaHDT(maHDT);
    hopDong.DanhSachThanhVien = danhSachThanhVien;

    hopDong.ThanhVienCungPhong =
      hopDong.TrangThai === 'ConHieuLuc'
        ? await ChiTietHopDongModel.getThanhVienCungPhong(hopDong.MaPhong, todayVN)
        : danhSachThanhVien;

    const [tienIchRows] = await db.execute(
      `SELECT ti.MaTI, ti.TenTI, ti.MoTa
       FROM ChiTietTienIch ctti
       INNER JOIN TienIch ti ON ctti.MaTI = ti.MaTI
       WHERE ctti.MaPhong = ?`,
      [hopDong.MaPhong]
    );
    hopDong.DanhSachTienIch = tienIchRows;

    const [phiDichVuRows] = await db.execute(
      `SELECT 
         pdv.MaDV AS MaPDV,
         pdv.MaDV,
         pdv.TenDV AS TenPDV,
         pdv.TenDV,
         pdv.DonGia AS Gia,
         pdv.DonGia,
         pdv.DonViTinh,
         pdv.MoTa AS GhiChu,
         pdv.MoTa,
         ctpdv.SoLuong
       FROM ChiTietPhiDichVu ctpdv
       INNER JOIN PhiDichVu pdv ON ctpdv.MaDV = pdv.MaDV
       WHERE ctpdv.MaHDT = ?
       ORDER BY pdv.MaDV ASC`,
      [Number(maHDT)]
    );
    hopDong.DanhSachPhiDichVu = phiDichVuRows;

    const [giaDienNuocRows] = await db.execute(
      `SELECT MaGia, GiaDien, GiaNuoc, DATE_FORMAT(NgayApDung, '%Y-%m-%d') AS NgayApDung
       FROM GiaDienNuoc
       WHERE NgayApDung <= ?
       ORDER BY NgayApDung DESC, MaGia DESC
       LIMIT 1`,
      [hopDong.NgayKy]
    );
    if (giaDienNuocRows.length > 0) {
      hopDong.GiaDienNuoc = giaDienNuocRows[0];
    } else {
      const [fallbackGia] = await db.execute(
        `SELECT MaGia, GiaDien, GiaNuoc, DATE_FORMAT(NgayApDung, '%Y-%m-%d') AS NgayApDung
         FROM GiaDienNuoc
         ORDER BY NgayApDung ASC, MaGia ASC
         LIMIT 1`
      );
      hopDong.GiaDienNuoc = fallbackGia[0] || { GiaDien: 3500, GiaNuoc: 15000 };
    }

    const [chiSoDauRows] = await db.execute(
      `SELECT MaCS, SoDienCu, SoDienMoi, SoNuocCu, SoNuocMoi,
              DATE_FORMAT(NgayGhi, '%Y-%m-%d') AS NgayGhi
       FROM ChiSoDienNuoc
       WHERE MaPhong = ?
         AND NgayGhi BETWEEN DATE_SUB(?, INTERVAL 7 DAY) AND DATE_ADD(?, INTERVAL 7 DAY)
       ORDER BY ABS(DATEDIFF(NgayGhi, ?)) ASC, MaCS DESC
       LIMIT 1`,
      [hopDong.MaPhong, hopDong.NgayBD, hopDong.NgayBD, hopDong.NgayBD]
    );
    if (chiSoDauRows.length > 0) {
      hopDong.ChiSoBanGiao = chiSoDauRows[0];
    } else {
      const [fallbackCS] = await db.execute(
        `SELECT MaCS, SoDienCu, SoDienMoi, SoNuocCu, SoNuocMoi,
                DATE_FORMAT(NgayGhi, '%Y-%m-%d') AS NgayGhi
         FROM ChiSoDienNuoc
         WHERE MaPhong = ? AND NgayGhi <= ?
         ORDER BY NgayGhi DESC, MaCS DESC
         LIMIT 1`,
        [hopDong.MaPhong, hopDong.NgayBD]
      );
      hopDong.ChiSoBanGiao = fallbackCS[0] || {
        SoDienCu: 0,
        SoDienMoi: 0,
        SoNuocCu: 0,
        SoNuocMoi: 0,
        NgayGhi: hopDong.NgayBD,
      };
    }

    const [hoaDonRows] = await db.execute(
      `SELECT 
         hd.*,
         DATE_FORMAT(hd.NgayTinh, '%Y-%m-%d') AS NgayTinh,
         csdn.SoDienCu, csdn.SoDienMoi, csdn.SoNuocCu, csdn.SoNuocMoi,
         DATE_FORMAT(csdn.NgayGhi, '%Y-%m-%d') AS NgayGhi,
         gdn.GiaDien, gdn.GiaNuoc
       FROM HoaDon hd
       INNER JOIN ChiSoDienNuoc csdn ON hd.MaCS = csdn.MaCS
       INNER JOIN GiaDienNuoc gdn ON hd.MaGia = gdn.MaGia
       WHERE hd.MaPhong = ?
         AND hd.NgayTinh >= ?
         AND hd.NgayTinh <= ?
       ORDER BY hd.NgayTinh DESC, hd.MaHD DESC
       LIMIT 1`,
      [hopDong.MaPhong, hopDong.NgayBD, hopDong.NgayKT]
    );
    hopDong.HoaDonMoiNhat = hoaDonRows[0] || null;

    return hopDong;
  },

  // 3. Dữ liệu khởi tạo cho Trang Tạo/Sửa hợp đồng
  getDuLieuTaoMoi: async (maND = null, quyen = '') => {
    let sqlPhong = `
      SELECT 
        p.MaPhong, p.MaKhu, p.TenPhong, p.DienTich, p.Gia, p.TrangThai,
        kt.TenKhu, kt.DiaChi,
        COALESCE(
          (
            SELECT csdn.SoDienMoi
            FROM ChiSoDienNuoc csdn
            WHERE csdn.MaPhong = p.MaPhong
            ORDER BY csdn.NgayGhi DESC, csdn.MaCS DESC
            LIMIT 1
          ),
          0
        ) AS ChiSoDienGanNhat,
        COALESCE(
          (
            SELECT csdn.SoNuocMoi
            FROM ChiSoDienNuoc csdn
            WHERE csdn.MaPhong = p.MaPhong
            ORDER BY csdn.NgayGhi DESC, csdn.MaCS DESC
            LIMIT 1
          ),
          0
        ) AS ChiSoNuocGanNhat
      FROM Phong p
      INNER JOIN KhuTro kt ON p.MaKhu = kt.MaKhu
    `;
    const paramsPhong = [];
    if (quyen && quyen !== 'ChuTro') {
      sqlPhong += ` WHERE kt.MaND = ?`;
      paramsPhong.push(Number(maND));
    }
    sqlPhong += ` ORDER BY kt.MaKhu ASC, p.TenPhong ASC`;
    const [danhSachPhong] = await db.execute(sqlPhong, paramsPhong);

    const [danhSachKhachThue] = await db.execute(`
      SELECT 
        nd.MaND,
        nd.TenTK,
        COALESCE(ttcn.HoTen, nd.TenTK) AS HoTen,
        ttcn.GioiTinh,
        ttcn.CCCD,
        DATE_FORMAT(ttcn.NgayCap, '%Y-%m-%d') AS NgayCap,
        ttcn.NoiCap,
        ttcn.NamSinh,
        ttcn.SDT,
        ttcn.Email,
        ttcn.DiaChi,
        ttcn.NgheNghiep
      FROM NguoiDung nd
      LEFT JOIN ThongTinCaNhan ttcn ON nd.MaND = ttcn.MaND
      WHERE nd.Quyen = 'KhachThue'
      ORDER BY ttcn.HoTen ASC, nd.MaND DESC
    `);

    const [danhSachPhiDichVu] = await db.execute(`
      SELECT 
        MaDV AS MaPDV,
        MaDV,
        TenDV AS TenPDV,
        TenDV,
        DonGia AS Gia,
        DonGia,
        DonViTinh,
        MoTa AS GhiChu,
        MoTa
      FROM PhiDichVu
      ORDER BY MaDV ASC
    `);

    const [giaDienNuoc] = await db.execute(`
      SELECT MaGia, GiaDien, GiaNuoc, DATE_FORMAT(NgayApDung, '%Y-%m-%d') AS NgayApDung
      FROM GiaDienNuoc
      ORDER BY NgayApDung DESC, MaGia DESC
      LIMIT 1
    `);

    let sqlHopDongCu = `
      SELECT 
        hdt.MaHDT, hdt.MaPhong, p.TenPhong,
        DATE_FORMAT(hdt.NgayBD, '%Y-%m-%d') AS NgayBD,
        DATE_FORMAT(hdt.NgayKT, '%Y-%m-%d') AS NgayKT,
        hdt.TrangThai
      FROM HopDongThue hdt
      INNER JOIN Phong p ON hdt.MaPhong = p.MaPhong
      INNER JOIN KhuTro kt ON p.MaKhu = kt.MaKhu
    `;
    const paramsHopDongCu = [];
    if (quyen && quyen !== 'ChuTro') {
      sqlHopDongCu += ` WHERE kt.MaND = ?`;
      paramsHopDongCu.push(Number(maND));
    }
    sqlHopDongCu += ` ORDER BY hdt.MaHDT DESC`;
    const [danhSachHopDongCu] = await db.execute(sqlHopDongCu, paramsHopDongCu);

    return {
      danhSachPhong,
      danhSachKhachThue,
      danhSachPhiDichVu,
      giaDienNuoc: giaDienNuoc[0] || { GiaDien: 3500, GiaNuoc: 15000 },
      danhSachHopDongCu,
    };
  },

  // 4. Tạo hợp đồng mới
  createHopDong: async (payload) => {
    const {
      MaPhong,
      MaHDTCu = null,
      NgayBD,
      NgayKT,
      NgayKy,
      TienCoc,
      TrangThai = 'ConHieuLuc',
      KieuHopDong = 'DaiDienChung',
      DanhSachThanhVien = [],
      DanhSachMaPDV = [],
      DanhSachDichVu = null,
      ChiSoDienBanGiao = null,
      ChiSoNuocBanGiao = null,
      ChoPhepGhiDeChiSo = false,
    } = payload;

    const todayVN = getTodayVN();
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      const [phongRows] = await conn.execute(
        `SELECT MaPhong, TenPhong, TrangThai FROM Phong WHERE MaPhong = ? FOR UPDATE`,
        [Number(MaPhong)]
      );
      if (!phongRows.length) {
        throw createBusinessError('Không tìm thấy phòng trọ đã chọn!', 404);
      }
      if (phongRows[0].TrangThai === 'BaoTri') {
        throw createBusinessError(
          `Phòng ${phongRows[0].TenPhong} đang ở trạng thái Bảo trì, không thể lập hợp đồng mới!`,
          400
        );
      }

      const danhSachTVDuyNhat =
        ChiTietHopDongModel.filterUniqueMembers(DanhSachThanhVien);
      await kiemTraDanhSachKhachThue(conn, danhSachTVDuyNhat);

      const hdCu = await kiemTraHopDongCu(conn, {
        maHDTCu: MaHDTCu,
        maPhong: MaPhong,
      });

      if (KieuHopDong !== 'TachHopDongRieng' && TrangThai === 'ConHieuLuc') {
        await kiemTraChongLanPhong(conn, {
          maPhong: MaPhong,
          ngayBD: NgayBD,
          ngayKT: NgayKT,
          excludeMaHDTList: hdCu ? [hdCu.MaHDT] : [],
        });
      }

      if (
        hdCu &&
        hdCu.TrangThai === 'ConHieuLuc' &&
        (hdCu.NgayKT < todayVN || NgayBD <= hdCu.NgayKT)
      ) {
        await conn.execute(
          `UPDATE HopDongThue SET TrangThai = 'HetHan' WHERE MaHDT = ?`,
          [hdCu.MaHDT]
        );
      }

      const danhSachTVDaXuLy = await chuanBiKeThuaTamTru(conn, {
        hdCu,
        ngayBDMoi: NgayBD,
        danhSachTVMoi: danhSachTVDuyNhat,
      });

      const nguonDichVu = Array.isArray(DanhSachDichVu)
        ? DanhSachDichVu
        : DanhSachMaPDV;
      const mapDichVu = chuanHoaMapDichVu(nguonDichVu);

      const danhSachMaHDTTaoMoi = [];

      if (KieuHopDong === 'TachHopDongRieng') {
        if (MaHDTCu && danhSachTVDaXuLy.length > 1) {
          throw createBusinessError(
            'Không thể gắn cùng 1 Hợp đồng kỳ trước cho nhiều hợp đồng tách riêng. Vui lòng tạo từng hợp đồng nối tiếp riêng.',
            400
          );
        }

        const tongCoc = Number(TienCoc) || 0;
        const cocChiaDeu =
          danhSachTVDaXuLy.length > 0
            ? Math.round(tongCoc / danhSachTVDaXuLy.length)
            : 0;

        for (let idx = 0; idx < danhSachTVDaXuLy.length; idx++) {
          const tv = danhSachTVDaXuLy[idx];
          const tienCocRieng =
            tv.TienCoc !== undefined && tv.TienCoc !== null
              ? Math.max(0, Number(tv.TienCoc) || 0)
              : idx === danhSachTVDaXuLy.length - 1
                ? Math.max(0, tongCoc - cocChiaDeu * (danhSachTVDaXuLy.length - 1))
                : cocChiaDeu;

          const [resHD] = await conn.execute(
            `INSERT INTO HopDongThue (MaPhong, MaHDTCu, NgayBD, NgayKT, NgayKy, TienCoc, TrangThai)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [
              Number(MaPhong),
              MaHDTCu ? Number(MaHDTCu) : null,
              NgayBD,
              NgayKT,
              NgayKy,
              tienCocRieng,
              TrangThai,
            ]
          );
          const maHDTMoi = resHD.insertId;
          danhSachMaHDTTaoMoi.push(maHDTMoi);

          await ChiTietHopDongModel.create(
            {
              MaND: Number(tv.MaND),
              MaHDT: maHDTMoi,
              NgayVao: tv.NgayVao || NgayBD,
              NgayDi: tv.NgayDi || null,
              VaiTro: 'DaiDien',
              TamTru: tv.TamTru || 'ChuaDangKy',
              HinhThucTamTru: tv.HinhThucTamTru || null,
              NgayBDTamTru: tv.NgayBDTamTru || null,
              NgayKTTamTru: tv.NgayKTTamTru || null,
            },
            conn
          );

          await ChiTietPhiDichVuModel.replaceByMaHDT(maHDTMoi, mapDichVu, conn);
        }
      } else {
        const [resHD] = await conn.execute(
          `INSERT INTO HopDongThue (MaPhong, MaHDTCu, NgayBD, NgayKT, NgayKy, TienCoc, TrangThai)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            Number(MaPhong),
            MaHDTCu ? Number(MaHDTCu) : null,
            NgayBD,
            NgayKT,
            NgayKy,
            Number(TienCoc) || 0,
            TrangThai,
          ]
        );
        const maHDTMoi = resHD.insertId;
        danhSachMaHDTTaoMoi.push(maHDTMoi);

        await ChiTietHopDongModel.insertManyForHopDong(
          maHDTMoi,
          danhSachTVDaXuLy,
          NgayBD,
          conn
        );

        await ChiTietPhiDichVuModel.replaceByMaHDT(maHDTMoi, mapDichVu, conn);
      }

      const coChiSoDien =
        ChiSoDienBanGiao !== null &&
        ChiSoDienBanGiao !== undefined &&
        String(ChiSoDienBanGiao).trim() !== '';
      const coChiSoNuoc =
        ChiSoNuocBanGiao !== null &&
        ChiSoNuocBanGiao !== undefined &&
        String(ChiSoNuocBanGiao).trim() !== '';

      if (coChiSoDien || coChiSoNuoc) {
        const dienDau = Math.max(0, Number(ChiSoDienBanGiao) || 0);
        const nuocDau = Math.max(0, Number(ChiSoNuocBanGiao) || 0);

        if (!ChoPhepGhiDeChiSo) {
          const [lastCS] = await conn.execute(
            `SELECT SoDienMoi, SoNuocMoi
             FROM ChiSoDienNuoc
             WHERE MaPhong = ?
             ORDER BY NgayGhi DESC, MaCS DESC
             LIMIT 1`,
            [Number(MaPhong)]
          );
          if (lastCS.length > 0) {
            if (coChiSoDien && dienDau < Number(lastCS[0].SoDienMoi || 0)) {
              throw createBusinessError(
                `Chỉ số điện bàn giao (${dienDau}) nhỏ hơn chỉ số gần nhất của phòng (${lastCS[0].SoDienMoi}).`,
                400
              );
            }
            if (coChiSoNuoc && nuocDau < Number(lastCS[0].SoNuocMoi || 0)) {
              throw createBusinessError(
                `Chỉ số nước bàn giao (${nuocDau}) nhỏ hơn chỉ số gần nhất của phòng (${lastCS[0].SoNuocMoi}).`,
                400
              );
            }
          }
        }

        await conn.execute(
          `INSERT INTO ChiSoDienNuoc (MaPhong, SoDienCu, SoDienMoi, SoNuocCu, SoNuocMoi, NgayGhi)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [Number(MaPhong), dienDau, dienDau, nuocDau, nuocDau, NgayBD]
        );
      }

      if (TrangThai === 'ConHieuLuc') {
        await conn.execute(
          `UPDATE Phong SET TrangThai = 'DangThue' WHERE MaPhong = ?`,
          [Number(MaPhong)]
        );
      }

      await conn.commit();
      return danhSachMaHDTTaoMoi;
    } catch (error) {
      await conn.rollback();
      throw error;
    } finally {
      conn.release();
    }
  },

  // 5. Cập nhật (Sửa) hợp đồng
  updateHopDong: async (maHDT, payload) => {
    const {
      MaPhong,
      MaHDTCu = null,
      NgayBD,
      NgayKT,
      NgayKy,
      TienCoc,
      TrangThai,
      DanhSachThanhVien = [],
      DanhSachMaPDV = [],
      DanhSachDichVu = null,
    } = payload;

    const todayVN = getTodayVN();
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      const [oldRows] = await conn.execute(
        `SELECT MaPhong, TrangThai FROM HopDongThue WHERE MaHDT = ? FOR UPDATE`,
        [Number(maHDT)]
      );
      if (!oldRows.length) {
        throw createBusinessError('Không tìm thấy hợp đồng cần sửa.', 404);
      }
      const maPhongCu = Number(oldRows[0].MaPhong);
      const trangThaiCu = oldRows[0].TrangThai;

      const [phongMoiRows] = await conn.execute(
        `SELECT MaPhong, TenPhong, TrangThai FROM Phong WHERE MaPhong = ? FOR UPDATE`,
        [Number(MaPhong)]
      );
      if (!phongMoiRows.length) {
        throw createBusinessError('Không tìm thấy phòng trọ đã chọn!', 404);
      }
      if (
        phongMoiRows[0].TrangThai === 'BaoTri' &&
        (Number(MaPhong) !== maPhongCu || TrangThai === 'ConHieuLuc')
      ) {
        throw createBusinessError(
          `Phòng ${phongMoiRows[0].TenPhong} đang Bảo trì, không thể chuyển hợp đồng sang phòng này.`,
          400
        );
      }

      await kiemTraDanhSachKhachThue(conn, DanhSachThanhVien);

      await kiemTraHopDongCu(conn, {
        maHDTCu: MaHDTCu,
        maPhong: MaPhong,
        currentMaHDT: maHDT,
      });

      if (TrangThai === 'ConHieuLuc') {
        await kiemTraChongLanPhong(conn, {
          maPhong: MaPhong,
          ngayBD: NgayBD,
          ngayKT: NgayKT,
          excludeMaHDTList: [Number(maHDT), MaHDTCu ? Number(MaHDTCu) : 0],
        });
      }

      await conn.execute(
        `UPDATE HopDongThue
         SET MaPhong = ?, MaHDTCu = ?, NgayBD = ?, NgayKT = ?, NgayKy = ?, TienCoc = ?, TrangThai = ?
         WHERE MaHDT = ?`,
        [
          Number(MaPhong),
          MaHDTCu ? Number(MaHDTCu) : null,
          NgayBD,
          NgayKT,
          NgayKy,
          Number(TienCoc) || 0,
          TrangThai,
          Number(maHDT),
        ]
      );

      const syncResult = await ChiTietHopDongModel.replaceByMaHDT(
        Number(maHDT),
        DanhSachThanhVien,
        NgayBD,
        conn
      );

      if (trangThaiCu === 'ConHieuLuc' && ['HetHan', 'DaHuy'].includes(TrangThai)) {
        const ngayKetThucThucTe = TrangThai === 'DaHuy' ? todayVN : NgayKT;
        await conn.execute(
          `UPDATE ChiTietHopDongThue
           SET NgayDi = ?
           WHERE MaHDT = ? AND NgayDi IS NULL`,
          [ngayKetThucThucTe, Number(maHDT)]
        );
      }

      const oldPdvRows = await ChiTietPhiDichVuModel.getByMaHDT(maHDT, conn);
      const mapSoLuongCu = new Map(
        oldPdvRows.map((r) => [Number(r.MaDV), Number(r.SoLuong) || 1])
      );

      const nguonDichVu = Array.isArray(DanhSachDichVu)
        ? DanhSachDichVu
        : DanhSachMaPDV;
      const mapDichVuMoi = chuanHoaMapDichVu(nguonDichVu, mapSoLuongCu);

      await ChiTietPhiDichVuModel.replaceByMaHDT(Number(maHDT), mapDichVuMoi, conn);

      for (const idPhong of new Set([maPhongCu, Number(MaPhong)])) {
        await dongBoTrangThaiPhong(conn, idPhong);
      }

      await conn.commit();
      return {
        updated: true,
        daiDienDaThayDoi: syncResult.daiDienDaThayDoi,
      };
    } catch (error) {
      await conn.rollback();
      throw error;
    } finally {
      conn.release();
    }
  },

  // 6. Xóa hợp đồng
  deleteHopDong: async (maHDT) => {
    const todayVN = getTodayVN();
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      const [rows] = await conn.execute(
        `SELECT MaPhong,
                DATE_FORMAT(NgayBD, '%Y-%m-%d') AS NgayBD,
                DATE_FORMAT(NgayKT, '%Y-%m-%d') AS NgayKT
         FROM HopDongThue
         WHERE MaHDT = ?
         FOR UPDATE`,
        [Number(maHDT)]
      );
      if (!rows.length) return false;
      const { MaPhong: maPhong, NgayBD, NgayKT } = rows[0];

      const [childRows] = await conn.execute(
        `SELECT MaHDT FROM HopDongThue WHERE MaHDTCu = ? LIMIT 1`,
        [Number(maHDT)]
      );
      if (childRows.length > 0) {
        throw createBusinessError(
          `Không thể xóa vì hợp đồng #${childRows[0].MaHDT} đang nối tiếp từ hợp đồng này!`,
          409
        );
      }

      const [tamTruRows] = await conn.execute(
        `SELECT ct.MaND, COALESCE(tt.HoTen, nd.TenTK) AS HoTen
         FROM ChiTietHopDongThue ct
         INNER JOIN NguoiDung nd ON ct.MaND = nd.MaND
         LEFT JOIN ThongTinCaNhan tt ON nd.MaND = tt.MaND
         WHERE ct.MaHDT = ?
           AND ct.TamTru IN ('DaDangKy', 'DaGiaHan')
           AND (ct.NgayKTTamTru IS NULL OR ct.NgayKTTamTru >= ?)
         LIMIT 1`,
        [Number(maHDT), todayVN]
      );
      if (tamTruRows.length > 0) {
        throw createBusinessError(
          `Không thể xóa cứng hợp đồng vì khách thuê "${tamTruRows[0].HoTen}" đang có tạm trú còn hiệu lực. Vui lòng chuyển trạng thái hợp đồng sang "Đã hủy" để theo dõi xóa tạm trú!`,
          409
        );
      }

      const [hoaDonRows] = await conn.execute(
        `SELECT MaHD FROM HoaDon
         WHERE MaPhong = ? AND NgayTinh >= ? AND NgayTinh <= ?
         LIMIT 1`,
        [Number(maPhong), NgayBD, NgayKT]
      );
      if (hoaDonRows.length > 0) {
        throw createBusinessError(
          `Không thể xóa hợp đồng đã phát sinh hóa đơn (#${hoaDonRows[0].MaHD}). Vui lòng chuyển sang trạng thái "Đã hủy" hoặc "Hết hạn" để giữ lịch sử đối soát!`,
          409
        );
      }

      await ChiTietPhiDichVuModel.deleteByMaHDT(Number(maHDT), conn);
      await ChiTietHopDongModel.deleteByMaHDT(Number(maHDT), conn);

      const [delRes] = await conn.execute(
        `DELETE FROM HopDongThue WHERE MaHDT = ?`,
        [Number(maHDT)]
      );

      await dongBoTrangThaiPhong(conn, maPhong);

      await conn.commit();
      return delRes.affectedRows > 0;
    } catch (error) {
      await conn.rollback();
      throw error;
    } finally {
      conn.release();
    }
  },

  // 7. [BẢO MẬT] Kiểm tra hợp đồng có thuộc về Khách thuê đang đăng nhập hay không
  checkHopDongThuocKhachThue: async (maHDT, maND) => {
    const [rows] = await db.execute(
      `SELECT ct.MaHDT, ct.MaND, ct.VaiTro,
              DATE_FORMAT(ct.NgayVao, '%Y-%m-%d') AS NgayVao,
              DATE_FORMAT(ct.NgayDi, '%Y-%m-%d') AS NgayDi,
              ct.TamTru,
              hdt.TrangThai AS TrangThaiHopDong, hdt.MaPhong,
              p.TenPhong, kt.MaKhu, kt.TenKhu, kt.MaND AS MaQuanLyKhu
       FROM ChiTietHopDongThue ct
       INNER JOIN HopDongThue hdt ON ct.MaHDT = hdt.MaHDT
       INNER JOIN Phong p ON hdt.MaPhong = p.MaPhong
       INNER JOIN KhuTro kt ON p.MaKhu = kt.MaKhu
       WHERE ct.MaHDT = ? AND ct.MaND = ?
       LIMIT 1`,
      [Number(maHDT), Number(maND)]
    );
    return rows[0] || null;
  },

  // 8. Lấy danh sách hợp đồng CỦA RIÊNG khách thuê đang đăng nhập
  getDanhSachHopDongCuaToi: async (maND, { trangThai = '', tuKhoa = '' } = {}) => {
    const todayVN = getTodayVN();
    let sql = `
      SELECT 
        hdt.MaHDT, hdt.MaPhong, hdt.MaHDTCu,
        DATE_FORMAT(hdt.NgayBD, '%Y-%m-%d') AS NgayBD,
        DATE_FORMAT(hdt.NgayKT, '%Y-%m-%d') AS NgayKT,
        DATE_FORMAT(hdt.NgayKy, '%Y-%m-%d') AS NgayKy,
        hdt.TienCoc, hdt.TrangThai,
        p.TenPhong, p.DienTich, p.Gia AS GiaPhong, p.TrangThai AS TrangThaiPhong,
        kt.MaKhu, kt.TenKhu, kt.DiaChi AS DiaChiKhu,
        ctCuaToi.VaiTro AS VaiTroCuaToi,
        ctCuaToi.TamTru AS TamTruCuaToi,
        DATE_FORMAT(ctCuaToi.NgayVao, '%Y-%m-%d') AS NgayVaoCuaToi,
        DATE_FORMAT(ctCuaToi.NgayDi, '%Y-%m-%d') AS NgayDiCuaToi,
        quanLy.MaND AS MaQuanLy,
        COALESCE(ttcnQL.HoTen, quanLy.TenTK) AS TenQuanLy,
        ttcnQL.SDT AS SDTQuanLy,
        (
          SELECT COUNT(*) 
          FROM ChiTietHopDongThue ct 
          WHERE ct.MaHDT = hdt.MaHDT AND (ct.NgayDi IS NULL OR ct.NgayDi > ?)
        ) AS SoThanhVien,
        EXISTS (
          SELECT 1 FROM ThongBao tb
          WHERE tb.NDGui = ?
            AND tb.MaTBGoc IS NULL
            AND (
              tb.TieuDe LIKE CONCAT('%[Yêu cầu hủy HĐ #', hdt.MaHDT, ']%')
              OR tb.TieuDe LIKE CONCAT('%[Yêu cầu rời phòng - HĐ #', hdt.MaHDT, ']%')
            )
            AND NOT EXISTS (
              SELECT 1 FROM ThongBao reply WHERE reply.MaTBGoc = tb.MaTB
            )
        ) AS DaGuiYeuCauHuy
      FROM ChiTietHopDongThue ctCuaToi
      INNER JOIN HopDongThue hdt ON ctCuaToi.MaHDT = hdt.MaHDT
      INNER JOIN Phong p ON hdt.MaPhong = p.MaPhong
      INNER JOIN KhuTro kt ON p.MaKhu = kt.MaKhu
      INNER JOIN NguoiDung quanLy ON kt.MaND = quanLy.MaND
      LEFT JOIN ThongTinCaNhan ttcnQL ON quanLy.MaND = ttcnQL.MaND
      WHERE ctCuaToi.MaND = ?
    `;
    const params = [todayVN, Number(maND), Number(maND)];

    if (trangThai && trangThai.trim() !== '') {
      sql += ` AND hdt.TrangThai = ?`;
      params.push(trangThai.trim());
    }

    if (tuKhoa && tuKhoa.trim() !== '') {
      const kw = `%${tuKhoa.trim()}%`;
      sql += ` AND (CAST(hdt.MaHDT AS CHAR) LIKE ? OR p.TenPhong LIKE ? OR kt.TenKhu LIKE ?)`;
      params.push(kw, kw, kw);
    }

    sql += `
      ORDER BY 
        CASE WHEN hdt.TrangThai = 'ConHieuLuc' THEN 0 ELSE 1 END ASC,
        hdt.MaHDT DESC
    `;

    const [rows] = await db.execute(sql, params);
    return rows.map((row) => ({
      ...row,
      DaGuiYeuCauHuy: Boolean(row.DaGuiYeuCauHuy),
    }));
  },

  // 9. Lấy danh sách Quản lý trực tiếp của Khu trọ + Chủ trọ để nhận thông báo hủy HĐ
  getNguoiNhanYeuCauHuyHopDong: async (maHDT, excludeMaND) => {
    const [khuRows] = await db.execute(
      `SELECT kt.MaND AS MaQuanLy, p.TenPhong, kt.TenKhu
       FROM HopDongThue hdt
       INNER JOIN Phong p ON hdt.MaPhong = p.MaPhong
       INNER JOIN KhuTro kt ON p.MaKhu = kt.MaKhu
       WHERE hdt.MaHDT = ?
       LIMIT 1`,
      [Number(maHDT)]
    );

    const recipientSet = new Set();
    if (
      khuRows[0]?.MaQuanLy &&
      Number(khuRows[0].MaQuanLy) !== Number(excludeMaND)
    ) {
      recipientSet.add(Number(khuRows[0].MaQuanLy));
    }

    const [chuTroRows] = await db.execute(
      `SELECT MaND FROM NguoiDung WHERE Quyen = 'ChuTro' AND MaND != ?`,
      [Number(excludeMaND)]
    );
    chuTroRows.forEach((r) => recipientSet.add(Number(r.MaND)));

    const [ltbRows] = await db.execute(
      `SELECT MaLTB FROM LoaiThongBao
       ORDER BY
         CASE
           WHEN TenLTB LIKE '%hợp đồng%' OR TenLTB LIKE '%Hợp đồng%' THEN 0
           WHEN TenLTB LIKE '%phản ánh%' OR TenLTB LIKE '%sự cố%' OR TenLTB LIKE '%yêu cầu%' THEN 1
           ELSE 2
         END ASC,
         MaLTB ASC
       LIMIT 1`
    );

    const [senderRows] = await db.execute(
      `SELECT COALESCE(tt.HoTen, nd.TenTK) AS HoTen, tt.SDT
       FROM NguoiDung nd
       LEFT JOIN ThongTinCaNhan tt ON nd.MaND = tt.MaND
       WHERE nd.MaND = ?
       LIMIT 1`,
      [Number(excludeMaND)]
    );

    return {
      dsNguoiNhan: Array.from(recipientSet),
      maLTB: ltbRows[0]?.MaLTB || 1,
      tenPhong: khuRows[0]?.TenPhong || '',
      tenKhu: khuRows[0]?.TenKhu || '',
      tenNguoiGui: senderRows[0]?.HoTen || 'Khách thuê',
      sdtNguoiGui: senderRows[0]?.SDT || '',
    };
  },

  // 10. Chống spam: chỉ chặn khi yêu cầu trước CHƯA được Quản lý / Chủ trọ phản hồi
  checkDaGuiYeuCauHuy: async (maHDT, maND) => {
    const [rows] = await db.execute(
      `SELECT tb.MaTB, tb.NgayGui
       FROM ThongBao tb
       WHERE tb.NDGui = ?
         AND tb.MaTBGoc IS NULL
         AND (
           tb.TieuDe LIKE ?
           OR tb.TieuDe LIKE ?
         )
         AND NOT EXISTS (
           SELECT 1 FROM ThongBao reply WHERE reply.MaTBGoc = tb.MaTB
         )
       ORDER BY tb.NgayGui DESC
       LIMIT 1`,
      [
        Number(maND),
        `%[Yêu cầu hủy HĐ #${Number(maHDT)}]%`,
        `%[Yêu cầu rời phòng - HĐ #${Number(maHDT)}]%`,
      ]
    );
    return rows[0] || null;
  },
};

module.exports = HopDongModel;
````

## File: src/app/models/khuTro.model.js
````javascript
// server/src/app/models/khuTro.model.js
const db = require('../../database/db');

const KhuTroModel = {
  // Lấy tất cả khu trọ (Dành cho Chủ trọ)
  getAll: async () => {
    const sql = `
      SELECT MaKhu, MaND, TenKhu, MoTa, DiaChi, MatKhau, MaMoCua
      FROM KhuTro
      ORDER BY MaKhu ASC
    `;
    const [rows] = await db.execute(sql);
    return rows;
  },

  // Lấy danh sách khu trọ theo MaND (Dành cho Quản lý)
  getByMaND: async (maND) => {
    const sql = `
      SELECT MaKhu, MaND, TenKhu, MoTa, DiaChi, MatKhau, MaMoCua
      FROM KhuTro
      WHERE MaND = ?
      ORDER BY MaKhu ASC
    `;
    const [rows] = await db.execute(sql, [maND]);
    return rows;
  },

  // Lấy chi tiết 1 khu trọ theo MaKhu
  getById: async (maKhu) => {
    const sql = `
      SELECT MaKhu, MaND, TenKhu, MoTa, DiaChi, MatKhau, MaMoCua
      FROM KhuTro
      WHERE MaKhu = ?
      LIMIT 1
    `;
    const [rows] = await db.execute(sql, [maKhu]);
    return rows[0] || null;
  },

  // Tìm khu trọ theo mã thẻ NFC đã băm HMAC-SHA256
  findByMaMoCua: async (hashedMaMoCua) => {
    const sql = `
      SELECT MaKhu, MaND, TenKhu, MoTa, DiaChi, MatKhau, MaMoCua
      FROM KhuTro
      WHERE MaMoCua = ?
      LIMIT 1
    `;
    const [rows] = await db.execute(sql, [hashedMaMoCua]);
    return rows[0] || null;
  },

  // Thêm khu trọ mới (MatKhau đã băm Bcrypt, MaMoCua đã băm HMAC-SHA256 từ Controller)
  create: async ({ MaND, TenKhu, MoTa, DiaChi, MatKhau, MaMoCua }) => {
    const sql = `
      INSERT INTO KhuTro (MaND, TenKhu, MoTa, DiaChi, MatKhau, MaMoCua)
      VALUES (?, ?, ?, ?, ?, ?)
    `;
    const [result] = await db.execute(sql, [
      MaND,
      TenKhu,
      MoTa || '',
      DiaChi,
      MatKhau,
      MaMoCua || null,
    ]);
    return result.insertId;
  },

  // Sửa thông tin cơ bản khu trọ
  update: async (maKhu, { MaND, TenKhu, MoTa, DiaChi }) => {
    const sql = `
      UPDATE KhuTro
      SET MaND = ?, TenKhu = ?, MoTa = ?, DiaChi = ?
      WHERE MaKhu = ?
    `;
    const [result] = await db.execute(sql, [MaND, TenKhu, MoTa || '', DiaChi, maKhu]);
    return result.affectedRows > 0;
  },

  // Đổi mật khẩu mở cửa đã băm Bcrypt
  updateMatKhau: async (maKhu, hashedMatKhau) => {
    const sql = `UPDATE KhuTro SET MatKhau = ? WHERE MaKhu = ?`;
    const [result] = await db.execute(sql, [hashedMatKhau, maKhu]);
    return result.affectedRows > 0;
  },

  // Ghi / cập nhật mã thẻ NFC đã băm HMAC-SHA256
  updateMaMoCua: async (maKhu, hashedMaMoCua) => {
    const sql = `UPDATE KhuTro SET MaMoCua = ? WHERE MaKhu = ?`;
    const [result] = await db.execute(sql, [hashedMaMoCua, maKhu]);
    return result.affectedRows > 0;
  },

  // Xóa khu trọ
  delete: async (maKhu) => {
    const sql = `DELETE FROM KhuTro WHERE MaKhu = ?`;
    const [result] = await db.execute(sql, [maKhu]);
    return result.affectedRows > 0;
  },
};

module.exports = KhuTroModel;
````

## File: src/app/models/lichSuThe.model.js
````javascript
// server/src/app/models/lichSuThe.model.js
const db = require("../../database/db");

const DEFAULT_RETENTION_DAYS = Number(process.env.LICH_SU_RETENTION_DAYS) || 30;
const DEFAULT_MAX_ROWS = Number(process.env.LICH_SU_MAX_ROWS) || 5000;
const CLEANUP_INTERVAL_MS = 6 * 60 * 60 * 1000; // 6 giờ dọn tự động 1 lần

let lastCleanupAt = 0;
let cleanupRunning = false;
let schedulerStarted = false;

const LichSuTheModel = {
  async create(maThe) {
    const [result] = await db.query(
      `INSERT INTO LichSuThe (MaThe, NgayQuetThe, GioQuetThe)
       VALUES (?, CURDATE(), CURTIME())`,
      [maThe]
    );

    // Kích hoạt dọn ngầm (không chặn phản hồi mở cổng về ESP32)
    this.triggerCleanupIfNeeded();

    return result.insertId;
  },

  async findByMaTheList(maTheList, { tuNgay, denNgay, limit = 200 } = {}) {
    if (!maTheList || maTheList.length === 0) return [];
    const conditions = [`MaThe IN (${maTheList.map(() => "?").join(",")})`];
    const params = [...maTheList];

    if (tuNgay) {
      conditions.push(`NgayQuetThe >= ?`);
      params.push(tuNgay);
    }
    if (denNgay) {
      conditions.push(`NgayQuetThe <= ?`);
      params.push(denNgay);
    }

    params.push(Number(limit));

    const [rows] = await db.query(
      `SELECT MaLS, MaThe, NgayQuetThe, GioQuetThe
       FROM LichSuThe
       WHERE ${conditions.join(" AND ")}
       ORDER BY NgayQuetThe DESC, GioQuetThe DESC
       LIMIT ?`,
      params
    );
    return rows;
  },

  async deleteByMaThe(maThe) {
    const [result] = await db.query(
      `DELETE FROM LichSuThe WHERE MaThe = ?`,
      [maThe]
    );
    return result.affectedRows;
  },

  // Xóa lịch sử cũ hơn N ngày
  async deleteOlderThanDays(days = DEFAULT_RETENTION_DAYS) {
    const safeDays = Math.max(1, Number(days) || DEFAULT_RETENTION_DAYS);
    const [result] = await db.query(
      `DELETE FROM LichSuThe
       WHERE NgayQuetThe < DATE_SUB(CURDATE(), INTERVAL ? DAY)`,
      [safeDays]
    );
    return result.affectedRows || 0;
  },

  // Giữ lại tối đa maxRows bản ghi mới nhất (tránh tràn DB nếu tần suất quẹt cao)
  async trimExcessRows(maxRows = DEFAULT_MAX_ROWS) {
    const safeMax = Math.max(100, Number(maxRows) || DEFAULT_MAX_ROWS);
    const [rows] = await db.query(
      `SELECT MaLS
       FROM LichSuThe
       ORDER BY MaLS DESC
       LIMIT 1 OFFSET ?`,
      [safeMax - 1]
    );

    if (!rows || rows.length === 0) return 0;

    const cutoffMaLS = rows[0].MaLS;
    const [result] = await db.query(
      `DELETE FROM LichSuThe WHERE MaLS < ?`,
      [cutoffMaLS]
    );
    return result.affectedRows || 0;
  },

  async cleanupOldLogs({
    retentionDays = DEFAULT_RETENTION_DAYS,
    maxRows = DEFAULT_MAX_ROWS,
  } = {}) {
    if (cleanupRunning) return { deletedByAge: 0, deletedByCap: 0 };

    cleanupRunning = true;
    try {
      const deletedByAge = await this.deleteOlderThanDays(retentionDays);
      const deletedByCap = await this.trimExcessRows(maxRows);
      lastCleanupAt = Date.now();

      if (deletedByAge > 0 || deletedByCap > 0) {
        console.log(
          `[LichSuThe AutoCleanup] Da xoa ${deletedByAge} dong qua ${retentionDays} ngay va ${deletedByCap} dong vuot nguong ${maxRows}.`
        );
      }
      return { deletedByAge, deletedByCap };
    } catch (error) {
      console.error("[LichSuThe AutoCleanup] Loi:", error.message);
      return { deletedByAge: 0, deletedByCap: 0 };
    } finally {
      cleanupRunning = false;
    }
  },

  triggerCleanupIfNeeded() {
    if (Date.now() - lastCleanupAt < CLEANUP_INTERVAL_MS || cleanupRunning) {
      return;
    }
    setImmediate(() => {
      this.cleanupOldLogs().catch(() => {});
    });
  },

  startAutoCleanupScheduler() {
    if (schedulerStarted) return;
    schedulerStarted = true;

    // Chạy 1 lần sau khi server khởi động 30 giây, sau đó lặp mỗi 6 giờ
    const initialTimer = setTimeout(() => {
      this.cleanupOldLogs().catch(() => {});
    }, 30 * 1000);
    if (initialTimer.unref) initialTimer.unref();

    const intervalTimer = setInterval(() => {
      this.cleanupOldLogs().catch(() => {});
    }, CLEANUP_INTERVAL_MS);
    if (intervalTimer.unref) intervalTimer.unref();
  },
};

module.exports = LichSuTheModel;
````

## File: src/app/models/nguoiDung.model.js
````javascript
// server/src/app/models/nguoiDung.model.js
const db = require('../../database/db');
const {
  encryptAES,
  hashPII,
  normalizePiiValue,
  decryptPiiRow,
  decryptPiiList,
  generateRandomTenTK,
  normalizeLoginTenTK,
} = require('../../utils/crypto.util');

// Chuẩn hóa và mã hóa 5 cột nhạy cảm + tạo 3 cột Blind Index cho ThongTinCaNhan
const buildEncryptedPiiParams = (data) => {
  const cleanCCCD = normalizePiiValue(data.CCCD, 'cccd') || null;
  const cleanSDT = normalizePiiValue(data.SDT, 'sdt') || '';
  const cleanEmail = normalizePiiValue(data.Email, 'email') || null;
  const cleanNoiCap = data.NoiCap ? String(data.NoiCap).trim() : null;
  const cleanDiaChi = data.DiaChi ? String(data.DiaChi).trim() : null;

  return {
    HoTen: data.HoTen ? String(data.HoTen).trim() : '',
    GioiTinh: data.GioiTinh || 'Nam',
    NamSinh: data.NamSinh ? Number(data.NamSinh) : null,
    CCCD: cleanCCCD ? encryptAES(cleanCCCD) : null,
    CCCDHash: hashPII(cleanCCCD, 'cccd'),
    NgayCap: data.NgayCap || null,
    NoiCap: cleanNoiCap ? encryptAES(cleanNoiCap) : null,
    SDT: cleanSDT ? encryptAES(cleanSDT) : '',
    SDTHash: hashPII(cleanSDT, 'sdt'),
    Email: cleanEmail ? encryptAES(cleanEmail) : null,
    EmailHash: hashPII(cleanEmail, 'email'),
    DiaChi: cleanDiaChi ? encryptAES(cleanDiaChi) : null,
    NgheNghiep: data.NgheNghiep ? String(data.NgheNghiep).trim() : null,
  };
};

const NguoiDungModel = {
  // 1. Tìm người dùng khi đăng nhập (Chỉ dùng TenTK đã chuẩn hóa, tự nối @thexomtro.com.vn nếu thiếu)
  findByLoginIdentifier: async (identifier) => {
    const normalizedTenTK = normalizeLoginTenTK(identifier);
    if (!normalizedTenTK) return null;

    const sql = `
      SELECT 
        nd.MaND, nd.TenTK, nd.MatKhau, nd.Quyen,
        tt.MaTT, tt.HoTen, tt.GioiTinh, tt.NamSinh, tt.CCCD, 
        DATE_FORMAT(tt.NgayCap, '%Y-%m-%d') AS NgayCap,
        tt.NoiCap, tt.SDT, tt.Email, tt.DiaChi, tt.NgheNghiep
      FROM NguoiDung nd
      LEFT JOIN ThongTinCaNhan tt ON nd.MaND = tt.MaND
      WHERE LOWER(nd.TenTK) = ?
      LIMIT 1
    `;
    const [rows] = await db.execute(sql, [normalizedTenTK]);
    return rows[0] ? decryptPiiRow(rows[0]) : null;
  },

  findByTenTK: async (tenTK) => {
    const normalizedTenTK = normalizeLoginTenTK(tenTK);
    if (!normalizedTenTK) return null;

    const sql = `
      SELECT MaND, TenTK, MatKhau, Quyen
      FROM NguoiDung
      WHERE LOWER(TenTK) = ?
      LIMIT 1
    `;
    const [rows] = await db.execute(sql, [normalizedTenTK]);
    return rows[0] || null;
  },

  // 2. Lấy chi tiết người dùng theo MaND (tự động giải mã 5 cột nhạy cảm)
  findById: async (maND) => {
    const sql = `
      SELECT 
        nd.MaND, nd.TenTK, nd.MatKhau, nd.Quyen,
        tt.MaTT, tt.HoTen, tt.GioiTinh, tt.NamSinh, tt.CCCD, 
        DATE_FORMAT(tt.NgayCap, '%Y-%m-%d') AS NgayCap,
        tt.NoiCap, tt.SDT, tt.Email, tt.DiaChi, tt.NgheNghiep
      FROM NguoiDung nd
      LEFT JOIN ThongTinCaNhan tt ON nd.MaND = tt.MaND
      WHERE nd.MaND = ?
      LIMIT 1
    `;
    const [rows] = await db.execute(sql, [Number(maND)]);
    return rows[0] ? decryptPiiRow(rows[0]) : null;
  },

  // 3. Lấy danh sách Chủ trọ & Quản lý (phục vụ quản lý Khu trọ)
  getDanhSachQuanLy: async () => {
    const sql = `
      SELECT 
        nd.MaND, nd.TenTK, nd.Quyen,
        COALESCE(tt.HoTen, nd.TenTK) AS HoTen,
        tt.SDT, tt.Email
      FROM NguoiDung nd
      LEFT JOIN ThongTinCaNhan tt ON nd.MaND = tt.MaND
      WHERE nd.Quyen IN ('QuanLy', 'ChuTro')
      ORDER BY nd.Quyen DESC, nd.MaND ASC
    `;
    const [rows] = await db.execute(sql);
    return decryptPiiList(rows);
  },

  // 4. Lấy danh sách tất cả Khách thuê kèm thông tin cá nhân đã giải mã & phòng đang ở
  getAllKhachThueWithRoom: async () => {
    const sql = `
      SELECT 
        nd.MaND, nd.TenTK, nd.Quyen,
        tt.MaTT, tt.HoTen, tt.GioiTinh, tt.NamSinh, tt.CCCD,
        DATE_FORMAT(tt.NgayCap, '%Y-%m-%d') AS NgayCap,
        tt.NoiCap, tt.SDT, tt.Email, tt.DiaChi, tt.NgheNghiep,
        p.MaPhong, p.TenPhong,
        kt.MaKhu, kt.TenKhu, kt.MaND AS MaQuanLyKhu,
        hdt.MaHDT, hdt.TrangThai AS TrangThaiHD,
        ct.VaiTro, ct.TamTru, ct.NgayVao, ct.NgayDi
      FROM NguoiDung nd
      LEFT JOIN ThongTinCaNhan tt ON nd.MaND = tt.MaND
      LEFT JOIN ChiTietHopDongThue ct ON nd.MaND = ct.MaND AND ct.NgayDi IS NULL
      LEFT JOIN HopDongThue hdt ON ct.MaHDT = hdt.MaHDT AND hdt.TrangThai = 'ConHieuLuc'
      LEFT JOIN Phong p ON hdt.MaPhong = p.MaPhong
      LEFT JOIN KhuTro kt ON p.MaKhu = kt.MaKhu
      WHERE nd.Quyen = 'KhachThue'
      ORDER BY nd.MaND DESC
    `;
    const [rows] = await db.execute(sql);
    return decryptPiiList(rows);
  },

  // 5. Kiểm tra trùng Email, SDT, CCCD thông qua Blind Index (HMAC-SHA256)
  checkDuplicateUser: async ({ Email, SDT, CCCD }, excludeMaND = null) => {
    const sdtHash = hashPII(SDT, 'sdt');
    const emailHash = hashPII(Email, 'email');
    const cccdHash = hashPII(CCCD, 'cccd');

    const conditions = [];
    const params = [];

    if (sdtHash) {
      conditions.push('tt.SDTHash = ?');
      params.push(sdtHash);
    }
    if (emailHash) {
      conditions.push('tt.EmailHash = ?');
      params.push(emailHash);
    }
    if (cccdHash) {
      conditions.push('tt.CCCDHash = ?');
      params.push(cccdHash);
    }

    if (conditions.length === 0) return null;

    let sql = `
      SELECT nd.MaND, nd.TenTK, tt.Email, tt.SDT, tt.CCCD
      FROM NguoiDung nd
      INNER JOIN ThongTinCaNhan tt ON nd.MaND = tt.MaND
      WHERE (${conditions.join(' OR ')})
    `;

    if (excludeMaND) {
      sql += ` AND nd.MaND != ?`;
      params.push(Number(excludeMaND));
    }
    sql += ` LIMIT 1`;

    const [rows] = await db.execute(sql, params);
    return rows[0] ? decryptPiiRow(rows[0]) : null;
  },

  // 6. Tạo tài khoản Khách thuê mới: tự sinh TenTK (Auto-Retry ngầm chống trùng) + mã hóa PII
  createKhachThue: async (data) => {
    const conn = await db.getConnection();
    const MAX_RETRIES = 10;

    try {
      await conn.beginTransaction();

      let newMaND = null;
      let generatedTenTK = null;

      for (let attempt = 1; attempt <= MAX_RETRIES; attempt += 1) {
        // Nếu thử quá 6 lần vẫn trùng (năm đó gần đầy 10.000 mã), tự động mở rộng lên 5 số
        const digitLength = attempt <= 6 ? 4 : 5;
        const candidateTenTK = generateRandomTenTK(undefined, digitLength);

        try {
          const [ndResult] = await conn.execute(
            `INSERT INTO NguoiDung (TenTK, MatKhau, Quyen) VALUES (?, ?, 'KhachThue')`,
            [candidateTenTK, data.MatKhau]
          );
          newMaND = ndResult.insertId;
          generatedTenTK = candidateTenTK;
          break;
        } catch (err) {
          const isDupTenTK =
            err.code === 'ER_DUP_ENTRY' &&
            String(err.message || '').toLowerCase().includes('tentk');
          if (isDupTenTK && attempt < MAX_RETRIES) {
            continue;
          }
          throw err;
        }
      }

      if (!newMaND || !generatedTenTK) {
        throw new Error('Không thể khởi tạo tên tài khoản duy nhất.');
      }

      const pii = buildEncryptedPiiParams({
        ...data,
        NoiCap: data.NoiCap || 'Cục Cảnh sát QLHC về TTXH',
      });

      await conn.execute(
        `INSERT INTO ThongTinCaNhan 
          (MaND, HoTen, GioiTinh, NamSinh, CCCD, CCCDHash, NgayCap, NoiCap, SDT, SDTHash, Email, EmailHash, DiaChi, NgheNghiep)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          newMaND,
          pii.HoTen,
          pii.GioiTinh,
          pii.NamSinh,
          pii.CCCD,
          pii.CCCDHash,
          pii.NgayCap,
          pii.NoiCap,
          pii.SDT,
          pii.SDTHash,
          pii.Email,
          pii.EmailHash,
          pii.DiaChi,
          pii.NgheNghiep,
        ]
      );

      await conn.commit();
      return { MaND: newMaND, TenTK: generatedTenTK };
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  },

  // 7. Cập nhật thông tin Khách thuê (KHÓA BẤT BIẾN TenTK — tuyệt đối không sửa bảng NguoiDung)
  updateKhachThue: async (maND, data) => {
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      const pii = buildEncryptedPiiParams(data);
      const [existingTT] = await conn.execute(
        `SELECT MaTT FROM ThongTinCaNhan WHERE MaND = ? LIMIT 1`,
        [Number(maND)]
      );

      if (existingTT.length > 0) {
        await conn.execute(
          `UPDATE ThongTinCaNhan
           SET HoTen = ?, GioiTinh = ?, NamSinh = ?,
               CCCD = ?, CCCDHash = ?,
               NgayCap = ?, NoiCap = ?,
               SDT = ?, SDTHash = ?,
               Email = ?, EmailHash = ?,
               DiaChi = ?, NgheNghiep = ?
           WHERE MaND = ?`,
          [
            pii.HoTen,
            pii.GioiTinh,
            pii.NamSinh,
            pii.CCCD,
            pii.CCCDHash,
            pii.NgayCap,
            pii.NoiCap,
            pii.SDT,
            pii.SDTHash,
            pii.Email,
            pii.EmailHash,
            pii.DiaChi,
            pii.NgheNghiep,
            Number(maND),
          ]
        );
      } else {
        await conn.execute(
          `INSERT INTO ThongTinCaNhan
            (MaND, HoTen, GioiTinh, NamSinh, CCCD, CCCDHash, NgayCap, NoiCap, SDT, SDTHash, Email, EmailHash, DiaChi, NgheNghiep)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            Number(maND),
            pii.HoTen,
            pii.GioiTinh,
            pii.NamSinh,
            pii.CCCD,
            pii.CCCDHash,
            pii.NgayCap,
            pii.NoiCap,
            pii.SDT,
            pii.SDTHash,
            pii.Email,
            pii.EmailHash,
            pii.DiaChi,
            pii.NgheNghiep,
          ]
        );
      }

      await conn.commit();
      return true;
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  },

  // 8. Kiểm tra khách thuê có đang có hợp đồng hiệu lực không
  hasActiveContract: async (maND) => {
    const sql = `
      SELECT ct.MaCTHDT
      FROM ChiTietHopDongThue ct
      INNER JOIN HopDongThue hdt ON ct.MaHDT = hdt.MaHDT
      WHERE ct.MaND = ? AND hdt.TrangThai = 'ConHieuLuc' AND ct.NgayDi IS NULL
      LIMIT 1
    `;
    const [rows] = await db.execute(sql, [Number(maND)]);
    return rows.length > 0;
  },

  // 9. Kiểm tra khách thuê từng có lịch sử hợp đồng chưa (tránh lỗi crash khi xóa)
  hasContractHistory: async (maND) => {
    const sql = `
      SELECT MaCTHDT
      FROM ChiTietHopDongThue
      WHERE MaND = ?
      LIMIT 1
    `;
    const [rows] = await db.execute(sql, [Number(maND)]);
    return rows.length > 0;
  },

  // 10. Xóa tài khoản khách thuê
  deleteKhachThue: async (maND) => {
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();
      await conn.execute(`DELETE FROM ThongTinCaNhan WHERE MaND = ?`, [Number(maND)]);
      const [res] = await conn.execute(
        `DELETE FROM NguoiDung WHERE MaND = ? AND Quyen = 'KhachThue'`,
        [Number(maND)]
      );
      await conn.commit();
      return res.affectedRows > 0;
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  },

  // 11. Đổi mật khẩu
  updatePassword: async (maND, hashedPassword) => {
    const sql = `UPDATE NguoiDung SET MatKhau = ? WHERE MaND = ?`;
    const [result] = await db.execute(sql, [hashedPassword, Number(maND)]);
    return result.affectedRows > 0;
  },
};

module.exports = NguoiDungModel;
````

## File: src/app/models/phatSinh.model.js
````javascript
// server/src/app/models/phatSinh.model.js
const db = require('../../database/db');

const PhatSinhModel = {
  // 1. Lấy tất cả khoản phí phát sinh
  getAll: async () => {
    const [rows] = await db.execute(
      `SELECT MaPS, MaHD, TenPS, Gia, GhiChu
       FROM PhatSinh
       ORDER BY MaPS ASC`
    );
    return rows;
  },

  // 2. Lấy danh sách phí phát sinh của 1 hóa đơn
  getByMaHD: async (maHD) => {
    const [rows] = await db.execute(
      `SELECT MaPS, MaHD, TenPS, Gia, GhiChu
       FROM PhatSinh
       WHERE MaHD = ?
       ORDER BY MaPS ASC`,
      [Number(maHD)]
    );
    return rows;
  },

  // 3. Thêm 1 khoản phí phát sinh
  create: async ({ MaHD, TenPS, Gia, GhiChu }) => {
    const [result] = await db.execute(
      `INSERT INTO PhatSinh (MaHD, TenPS, Gia, GhiChu)
       VALUES (?, ?, ?, ?)`,
      [
        Number(MaHD),
        String(TenPS).trim(),
        Number(Gia) || 0,
        GhiChu ? String(GhiChu).trim() : null,
      ]
    );
    return result.insertId;
  },

  // 4. Xóa toàn bộ phí phát sinh của 1 hóa đơn (Phục vụ đồng bộ khi Sửa hoặc Xóa hóa đơn)
  deleteByMaHD: async (maHD) => {
    const [result] = await db.execute(
      `DELETE FROM PhatSinh WHERE MaHD = ?`,
      [Number(maHD)]
    );
    return result.affectedRows;
  },
};

module.exports = PhatSinhModel;
````

## File: src/app/models/phiDichVu.model.js
````javascript
// server/src/app/models/phiDichVu.model.js
const db = require('../../database/db');

const PhiDichVuModel = {
  getAll: async (search = '') => {
    let sql = `
      SELECT MaDV, TenDV, DonGia, DonViTinh, MoTa
      FROM PhiDichVu
    `;
    const params = [];

    if (search && String(search).trim() !== '') {
      const pattern = `%${String(search).trim()}%`;
      sql += `
        WHERE TenDV LIKE ?
           OR DonViTinh LIKE ?
           OR MoTa LIKE ?
           OR CAST(MaDV AS CHAR) LIKE ?
      `;
      params.push(pattern, pattern, pattern, pattern);
    }

    sql += ` ORDER BY MaDV ASC`;
    const [rows] = await db.execute(sql, params);
    return rows;
  },

  getById: async (maDV) => {
    const sql = `
      SELECT MaDV, TenDV, DonGia, DonViTinh, MoTa
      FROM PhiDichVu
      WHERE MaDV = ?
      LIMIT 1
    `;
    const [rows] = await db.execute(sql, [Number(maDV)]);
    return rows[0] || null;
  },

  getByName: async (tenDV, excludeMaDV = null) => {
    let sql = `
      SELECT MaDV, TenDV, DonGia, DonViTinh, MoTa
      FROM PhiDichVu
      WHERE LOWER(TRIM(TenDV)) = LOWER(TRIM(?))
    `;
    const params = [String(tenDV || '').trim()];

    if (excludeMaDV !== null && excludeMaDV !== undefined) {
      sql += ` AND MaDV != ?`;
      params.push(Number(excludeMaDV));
    }

    sql += ` LIMIT 1`;
    const [rows] = await db.execute(sql, params);
    return rows[0] || null;
  },

  create: async ({ TenDV, DonGia, DonViTinh, MoTa }) => {
    const donGiaNum = Number(DonGia);
    if (!Number.isFinite(donGiaNum) || donGiaNum < 0) {
      throw new Error('Đơn giá dịch vụ phải là số không âm hợp lệ!');
    }

    const sql = `
      INSERT INTO PhiDichVu (TenDV, DonGia, DonViTinh, MoTa)
      VALUES (?, ?, ?, ?)
    `;
    const [result] = await db.execute(sql, [
      String(TenDV).trim(),
      donGiaNum,
      String(DonViTinh).trim(),
      MoTa ? String(MoTa).trim() : '',
    ]);
    return result.insertId;
  },

  update: async (maDV, { TenDV, DonGia, DonViTinh, MoTa }) => {
    const donGiaNum = Number(DonGia);
    if (!Number.isFinite(donGiaNum) || donGiaNum < 0) {
      throw new Error('Đơn giá dịch vụ phải là số không âm hợp lệ!');
    }

    const sql = `
      UPDATE PhiDichVu
      SET TenDV = ?, DonGia = ?, DonViTinh = ?, MoTa = ?
      WHERE MaDV = ?
    `;
    const [result] = await db.execute(sql, [
      String(TenDV).trim(),
      donGiaNum,
      String(DonViTinh).trim(),
      MoTa ? String(MoTa).trim() : '',
      Number(maDV),
    ]);
    return result.affectedRows > 0;
  },

  delete: async (maDV) => {
    const sql = `DELETE FROM PhiDichVu WHERE MaDV = ?`;
    const [result] = await db.execute(sql, [Number(maDV)]);
    return result.affectedRows > 0;
  },
};

module.exports = PhiDichVuModel;
````

## File: src/app/models/phongTro.model.js
````javascript
// server/src/app/models/phongTro.model.js
const db = require("../../database/db");
const AnhPhongModel = require("./anhPhong.model");

const PhongTroModel = {
  // 1. Lấy danh sách phòng theo danh sách MaKhu (dùng cho quản lý)
  getListByFilters: async ({ maKhuIds = [], trangThai, keyword }) => {
    if (!maKhuIds || maKhuIds.length === 0) return [];
    const placeholders = maKhuIds.map(() => "?").join(",");
    let sql = `
      SELECT MaPhong, MaKhu, TenPhong, DienTich, Gia, TrangThai
      FROM phong
      WHERE MaKhu IN (${placeholders})
    `;
    const params = [...maKhuIds];
    if (trangThai) {
      sql += ` AND TrangThai = ? `;
      params.push(trangThai);
    }
    if (keyword) {
      sql += ` AND TenPhong LIKE ? `;
      params.push(`%${keyword.trim()}%`);
    }
    sql += ` ORDER BY MaKhu ASC, TenPhong ASC `;
    const [rows] = await db.execute(sql, params);
    return rows;
  },

  // 2. Lấy tất cả phòng thuộc 1 danh sách MaKhu (đếm tổng / trống / đã đặt cọc)
  getByMaKhuIds: async (maKhuIds = []) => {
    if (!maKhuIds || maKhuIds.length === 0) return [];
    const placeholders = maKhuIds.map(() => "?").join(",");
    const sql = `
      SELECT MaPhong, MaKhu, TenPhong, DienTich, Gia, TrangThai
      FROM phong
      WHERE MaKhu IN (${placeholders})
      ORDER BY MaKhu ASC, TenPhong ASC
    `;
    const [rows] = await db.execute(sql, maKhuIds);
    return rows;
  },

  // 3. PUBLIC: Lấy phòng CÒN TRỐNG và ĐANG ĐƯỢC CỌC để hiển thị ngoài Trang chủ
  getPublicListByFilters: async () => {
    const sql = `
      SELECT MaPhong, MaKhu, TenPhong, DienTich, Gia, TrangThai
      FROM phong
      WHERE TrangThai IN ('Trong', 'DaDatCoc')
      ORDER BY (TrangThai = 'Trong') DESC, MaKhu ASC, MaPhong DESC
    `;
    const [rows] = await db.execute(sql);
    return rows;
  },

  // 4. Lấy toàn bộ phòng đang mở (Còn trống + Đang được cọc) cho trang Home
  getAllPublicRooms: async () => {
    const sql = `
      SELECT MaPhong, MaKhu, TenPhong, DienTich, Gia, TrangThai
      FROM phong
      WHERE TrangThai IN ('Trong', 'DaDatCoc')
      ORDER BY (TrangThai = 'Trong') DESC, MaKhu ASC, MaPhong DESC
    `;
    const [rows] = await db.execute(sql);
    return rows;
  },

  // 5. API RIÊNG CHO TRANG HOME (đọc trực tiếp từ bảng phong + khutro, bỏ bảng TinDang)
  getPublicTinDangForHome: async ({ maKhu, mucGia, dienTich } = {}) => {
    let sql = `
      SELECT
        p.MaPhong AS MaTin,
        p.MaPhong,
        k.MaND,
        CONCAT('Cho thuê phòng ', p.TenPhong, ' - ', k.TenKhu) AS TieuDe,
        COALESCE(k.MoTa, CONCAT('Phòng ', p.TenPhong, ' tại ', k.DiaChi)) AS MoTa,
        NOW() AS NgayDang,
        NULL AS NgayHetHan,
        'DangHienThi' AS TrangThaiTin,
        'DangHienThi' AS TrangThai,
        p.MaKhu,
        p.TenPhong,
        p.DienTich,
        p.Gia,
        p.TrangThai AS TrangThaiPhong,
        k.TenKhu,
        k.DiaChi,
        k.MoTa AS MoTaKhu,
        k.MaND AS MaQuanLyKhu
      FROM phong p
      INNER JOIN khutro k ON p.MaKhu = k.MaKhu
      WHERE p.TrangThai IN ('Trong', 'DaDatCoc')
    `;
    const params = [];

    if (maKhu && maKhu !== "ALL") {
      sql += ` AND p.MaKhu = ? `;
      params.push(Number(maKhu));
    }

    if (mucGia === "DUOI_25") {
      sql += ` AND p.Gia < 2500000 `;
    } else if (mucGia === "TU_25_DEN_40") {
      sql += ` AND p.Gia >= 2500000 AND p.Gia <= 4000000 `;
    } else if (mucGia === "TREN_40") {
      sql += ` AND p.Gia > 4000000 `;
    }

    if (dienTich === "DUOI_20") {
      sql += ` AND p.DienTich < 20 `;
    } else if (dienTich === "TU_20_DEN_30") {
      sql += ` AND p.DienTich >= 20 AND p.DienTich <= 30 `;
    } else if (dienTich === "TREN_30") {
      sql += ` AND p.DienTich > 30 `;
    }

    // Ưu tiên phòng Còn trống lên trước, phòng mới thêm (MaPhong lớn) lên đầu
    sql += ` ORDER BY (p.TrangThai = 'Trong') DESC, p.MaPhong DESC `;
    const [rows] = await db.execute(sql, params);

    if (rows.length === 0) return [];

    const maPhongIds = [...new Set(rows.map((r) => Number(r.MaPhong)))];
    const images = await AnhPhongModel.getByMaPhongList(maPhongIds);

    return rows.map((row) => {
      const roomImgs = images.filter(
        (img) => Number(img.MaPhong) === Number(row.MaPhong),
      );
      const mainImg =
        roomImgs.find((img) => Number(img.AnhChinh) === 1) ||
        roomImgs[0] ||
        null;

      return {
        ...row,
        CoTheDatCoc: row.TrangThaiPhong === "Trong",
        AnhDaiDienDB: mainImg ? mainImg.DuongDan : null,
        DanhSachAnh: roomImgs,
      };
    });
  },

  // 6. Giữ tương thích ngược cho các nơi còn gọi getActiveTinDang (đọc từ bảng phong)
  getActiveTinDang: async () => {
    const sql = `
      SELECT
        p.MaPhong AS MaTin,
        p.MaPhong,
        k.MaND,
        CONCAT('Cho thuê phòng ', p.TenPhong, ' - ', k.TenKhu) AS TieuDe,
        COALESCE(k.MoTa, CONCAT('Phòng ', p.TenPhong, ' tại ', k.DiaChi)) AS MoTa,
        NOW() AS NgayDang,
        NULL AS NgayHetHan,
        'DangHienThi' AS TrangThai,
        p.TrangThai AS TrangThaiPhong
      FROM phong p
      INNER JOIN khutro k ON p.MaKhu = k.MaKhu
      WHERE p.TrangThai IN ('Trong', 'DaDatCoc')
      ORDER BY (p.TrangThai = 'Trong') DESC, p.MaPhong DESC
    `;
    const [rows] = await db.execute(sql);
    return rows;
  },

  // 7. Lấy bảng giá điện nước mới nhất
  getLatestGiaDienNuoc: async () => {
    const sql = `
      SELECT MaGia, GiaDien, GiaNuoc, NgayApDung
      FROM giadiennuoc
      ORDER BY NgayApDung DESC, MaGia DESC
      LIMIT 1
    `;
    const [rows] = await db.execute(sql);
    return rows[0] || null;
  },

  // 8. Lấy chi tiết 1 phòng theo MaPhong
  getById: async (maPhong) => {
    const sql = `
      SELECT MaPhong, MaKhu, TenPhong, DienTich, Gia, TrangThai
      FROM phong
      WHERE MaPhong = ?
      LIMIT 1
    `;
    const [rows] = await db.execute(sql, [Number(maPhong)]);
    return rows[0] || null;
  },

  // 9. Đếm tổng số phòng trong 1 Khu trọ
  countByMaKhu: async (maKhu) => {
    const sql = `SELECT COUNT(*) AS total FROM phong WHERE MaKhu = ?`;
    const [rows] = await db.execute(sql, [Number(maKhu)]);
    return rows[0].total;
  },

  // 10. Kiểm tra trùng tên phòng trong cùng 1 Khu trọ
  checkDuplicateTenPhong: async (maKhu, tenPhong, excludeMaPhong = null) => {
    let sql = `
      SELECT MaPhong
      FROM phong
      WHERE MaKhu = ? AND LOWER(TenPhong) = LOWER(?)
    `;
    const params = [Number(maKhu), tenPhong.trim()];
    if (excludeMaPhong) {
      sql += ` AND MaPhong != ? `;
      params.push(Number(excludeMaPhong));
    }
    const [rows] = await db.execute(sql, params);
    return rows.length > 0;
  },

  getPhongCuaNguoiThue: async (maND) => {
    const sqlActive = `
      SELECT DISTINCT p.MaPhong, p.TenPhong, p.MaKhu, p.TrangThai, k.TenKhu
      FROM chitiethopdongthue ct
      INNER JOIN hopdongthue hdt ON ct.MaHDT = hdt.MaHDT
      INNER JOIN phong p ON hdt.MaPhong = p.MaPhong
      LEFT JOIN khutro k ON p.MaKhu = k.MaKhu
      WHERE ct.MaND = ?
        AND ct.NgayDi IS NULL
        AND hdt.TrangThai IN ('ConHieuLuc', 'DangThue', 'HieuLuc')
      ORDER BY p.MaPhong ASC
    `;
    const [activeRows] = await db.execute(sqlActive, [Number(maND)]);
    if (activeRows && activeRows.length > 0) {
      return activeRows;
    }

    const sqlAll = `
      SELECT DISTINCT p.MaPhong, p.TenPhong, p.MaKhu, p.TrangThai, k.TenKhu
      FROM chitiethopdongthue ct
      INNER JOIN hopdongthue hdt ON ct.MaHDT = hdt.MaHDT
      INNER JOIN phong p ON hdt.MaPhong = p.MaPhong
      LEFT JOIN khutro k ON p.MaKhu = k.MaKhu
      WHERE ct.MaND = ?
      ORDER BY p.MaPhong ASC
    `;
    const [allRows] = await db.execute(sqlAll, [Number(maND)]);
    return allRows || [];
  },

  // 11. Thêm phòng mới
  create: async ({ MaKhu, TenPhong, DienTich, Gia, TrangThai }) => {
    const sql = `
      INSERT INTO phong (MaKhu, TenPhong, DienTich, Gia, TrangThai)
      VALUES (?, ?, ?, ?, ?)
    `;
    const [result] = await db.execute(sql, [
      Number(MaKhu),
      TenPhong.trim(),
      Number(DienTich),
      Number(Gia),
      TrangThai || "Trong",
    ]);
    return result.insertId;
  },

  // 12. Cập nhật thông tin phòng
  update: async (maPhong, { MaKhu, TenPhong, DienTich, Gia, TrangThai }) => {
    const sql = `
      UPDATE phong
      SET MaKhu = ?, TenPhong = ?, DienTich = ?, Gia = ?, TrangThai = ?
      WHERE MaPhong = ?
    `;
    const [result] = await db.execute(sql, [
      Number(MaKhu),
      TenPhong.trim(),
      Number(DienTich),
      Number(Gia),
      TrangThai,
      Number(maPhong),
    ]);
    return result.affectedRows > 0;
  },

  // 13. Xóa phòng
  delete: async (maPhong) => {
    const sql = `DELETE FROM phong WHERE MaPhong = ?`;
    const [result] = await db.execute(sql, [Number(maPhong)]);
    return result.affectedRows > 0;
  },

  // ỦY QUYỀN SANG AnhPhongModel ĐÃ TÁCH
  getAnhByMaPhongList: (maPhongIds = []) =>
    AnhPhongModel.getByMaPhongList(maPhongIds),
  getAnhByMaPhong: (maPhong) => AnhPhongModel.getByMaPhong(maPhong),
};

module.exports = PhongTroModel;
````

## File: src/app/models/tamTru.model.js
````javascript
// server/src/app/models/tamTru.model.js
const db = require('../../database/db');

const SUBQUERY_KE_TIEP_VA_GIA_HAN = `
  (
    SELECT hd_sau.MaHDT
    FROM HopDongThue hd_sau
    INNER JOIN ChiTietHopDongThue ct_sau ON hd_sau.MaHDT = ct_sau.MaHDT
    WHERE hd_sau.MaHDTCu = ct.MaHDT
      AND hd_sau.MaPhong = hd.MaPhong
      AND ct_sau.MaND = ct.MaND
    ORDER BY hd_sau.MaHDT DESC
    LIMIT 1
  ) AS MaHDTKeTiep,
  EXISTS (
    SELECT 1
    FROM ChiTietHopDongThue ct_cu
    WHERE hd.MaHDTCu IS NOT NULL
      AND ct_cu.MaHDT = hd.MaHDTCu
      AND ct_cu.MaND = ct.MaND
      AND ct_cu.TamTru IN ('DaDangKy', 'DaGiaHan')
  ) AS CoTamTruKyTruoc,
  (
    hd.MaHDTCu IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM ChiTietHopDongThue ct_dd_cu
      INNER JOIN ChiTietHopDongThue ct_dd_moi ON ct_dd_moi.MaHDT = hd.MaHDT
      WHERE ct_dd_cu.MaHDT = hd.MaHDTCu
        AND ct_dd_cu.VaiTro = 'DaiDien'
        AND ct_dd_moi.VaiTro = 'DaiDien'
        AND ct_dd_cu.MaND != ct_dd_moi.MaND
    )
  ) AS DaDoiDaiDien
`;

const TamTruModel = {
  // 1. Lấy danh sách tạm trú theo quyền & khu (Lọc trangThai và keyword thực hiện ở Controller để thống kê luôn đúng)
  getDanhSachQuanLy: async ({ maND, quyen, maKhu = '' }) => {
    let sql = `
      SELECT
        ct.MaHDT,
        ct.MaND,
        ct.VaiTro,
        ct.TamTru,
        ct.HinhThucTamTru,
        DATE_FORMAT(ct.NgayVao, '%Y-%m-%d') AS NgayVao,
        DATE_FORMAT(ct.NgayDi, '%Y-%m-%d') AS NgayDi,
        DATE_FORMAT(ct.NgayBDTamTru, '%Y-%m-%d') AS NgayBDTamTru,
        DATE_FORMAT(ct.NgayKTTamTru, '%Y-%m-%d') AS NgayKTTamTru,
        hd.MaPhong,
        hd.MaHDTCu,
        DATE_FORMAT(hd.NgayKy, '%Y-%m-%d') AS NgayKyHopDong,
        DATE_FORMAT(hd.NgayBD, '%Y-%m-%d') AS NgayBDHopDong,
        DATE_FORMAT(hd.NgayKT, '%Y-%m-%d') AS NgayKTHopDong,
        hd.TrangThai AS TrangThaiHopDong,
        ${SUBQUERY_KE_TIEP_VA_GIA_HAN},
        p.TenPhong,
        p.TrangThai AS TrangThaiPhong,
        k.MaKhu,
        k.TenKhu,
        k.DiaChi AS DiaChiKhu,
        k.MaND AS MaQuanLyKhu,
        nd.TenTK,
        COALESCE(tt.HoTen, nd.TenTK) AS HoTen,
        tt.GioiTinh,
        tt.NamSinh,
        tt.CCCD,
        DATE_FORMAT(tt.NgayCap, '%Y-%m-%d') AS NgayCap,
        tt.NoiCap,
        tt.SDT,
        tt.DiaChi AS DiaChiThuongTru
      FROM ChiTietHopDongThue ct
      INNER JOIN HopDongThue hd ON ct.MaHDT = hd.MaHDT
      INNER JOIN Phong p ON hd.MaPhong = p.MaPhong
      INNER JOIN KhuTro k ON p.MaKhu = k.MaKhu
      INNER JOIN NguoiDung nd ON ct.MaND = nd.MaND
      LEFT JOIN ThongTinCaNhan tt ON nd.MaND = tt.MaND
      WHERE 1 = 1
    `;
    const params = [];

    if (quyen !== 'ChuTro') {
      sql += ` AND k.MaND = ?`;
      params.push(Number(maND));
    }

    if (maKhu) {
      sql += ` AND k.MaKhu = ?`;
      params.push(Number(maKhu));
    }

    sql += `
      ORDER BY
        hd.MaHDT DESC,
        CASE WHEN ct.VaiTro = 'DaiDien' THEN 0 ELSE 1 END ASC
    `;

    const [rows] = await db.execute(sql, params);
    return rows;
  },

  // 2. Lấy danh sách tạm trú của bản thân Người thuê
  getCuaNguoiThue: async (maND) => {
    const sql = `
      SELECT
        ct.MaHDT,
        ct.MaND,
        ct.VaiTro,
        ct.TamTru,
        ct.HinhThucTamTru,
        DATE_FORMAT(ct.NgayVao, '%Y-%m-%d') AS NgayVao,
        DATE_FORMAT(ct.NgayDi, '%Y-%m-%d') AS NgayDi,
        DATE_FORMAT(ct.NgayBDTamTru, '%Y-%m-%d') AS NgayBDTamTru,
        DATE_FORMAT(ct.NgayKTTamTru, '%Y-%m-%d') AS NgayKTTamTru,
        hd.MaPhong,
        hd.MaHDTCu,
        DATE_FORMAT(hd.NgayKy, '%Y-%m-%d') AS NgayKyHopDong,
        DATE_FORMAT(hd.NgayBD, '%Y-%m-%d') AS NgayBDHopDong,
        DATE_FORMAT(hd.NgayKT, '%Y-%m-%d') AS NgayKTHopDong,
        hd.TrangThai AS TrangThaiHopDong,
        ${SUBQUERY_KE_TIEP_VA_GIA_HAN},
        p.TenPhong,
        k.MaKhu,
        k.TenKhu,
        k.DiaChi AS DiaChiKhu,
        k.MaND AS MaQuanLyKhu,
        COALESCE(ttql.HoTen, ndql.TenTK) AS TenQuanLy,
        ttql.SDT AS SDTQuanLy
      FROM ChiTietHopDongThue ct
      INNER JOIN HopDongThue hd ON ct.MaHDT = hd.MaHDT
      INNER JOIN Phong p ON hd.MaPhong = p.MaPhong
      INNER JOIN KhuTro k ON p.MaKhu = k.MaKhu
      LEFT JOIN NguoiDung ndql ON k.MaND = ndql.MaND
      LEFT JOIN ThongTinCaNhan ttql ON k.MaND = ttql.MaND
      WHERE ct.MaND = ?
      ORDER BY
        CASE WHEN hd.TrangThai = 'ConHieuLuc' AND ct.NgayDi IS NULL THEN 0 ELSE 1 END ASC,
        hd.MaHDT DESC
    `;
    const [rows] = await db.execute(sql, [Number(maND)]);
    return rows;
  },

  // 3. Lấy thông tin 1 bản ghi tạm trú theo (MaHDT, MaND) kèm hồ sơ nhân khẩu
  getOne: async (maHDT, maND) => {
    const sql = `
      SELECT
        ct.MaHDT,
        ct.MaND,
        ct.VaiTro,
        ct.TamTru,
        ct.HinhThucTamTru,
        DATE_FORMAT(ct.NgayVao, '%Y-%m-%d') AS NgayVao,
        DATE_FORMAT(ct.NgayDi, '%Y-%m-%d') AS NgayDi,
        DATE_FORMAT(ct.NgayBDTamTru, '%Y-%m-%d') AS NgayBDTamTru,
        DATE_FORMAT(ct.NgayKTTamTru, '%Y-%m-%d') AS NgayKTTamTru,
        hd.MaPhong,
        hd.MaHDTCu,
        hd.TrangThai AS TrangThaiHopDong,
        DATE_FORMAT(hd.NgayKy, '%Y-%m-%d') AS NgayKyHopDong,
        DATE_FORMAT(hd.NgayBD, '%Y-%m-%d') AS NgayBDHopDong,
        DATE_FORMAT(hd.NgayKT, '%Y-%m-%d') AS NgayKTHopDong,
        ${SUBQUERY_KE_TIEP_VA_GIA_HAN},
        p.TenPhong,
        k.MaKhu,
        k.TenKhu,
        k.DiaChi AS DiaChiKhu,
        k.MaND AS MaQuanLyKhu,
        COALESCE(tt.HoTen, nd.TenTK) AS HoTen,
        tt.CCCD,
        DATE_FORMAT(tt.NgayCap, '%Y-%m-%d') AS NgayCap,
        tt.NoiCap,
        tt.DiaChi AS DiaChiThuongTru
      FROM ChiTietHopDongThue ct
      INNER JOIN HopDongThue hd ON ct.MaHDT = hd.MaHDT
      INNER JOIN Phong p ON hd.MaPhong = p.MaPhong
      INNER JOIN KhuTro k ON p.MaKhu = k.MaKhu
      INNER JOIN NguoiDung nd ON ct.MaND = nd.MaND
      LEFT JOIN ThongTinCaNhan tt ON nd.MaND = tt.MaND
      WHERE ct.MaHDT = ? AND ct.MaND = ?
      LIMIT 1
    `;
    const [rows] = await db.execute(sql, [Number(maHDT), Number(maND)]);
    return rows[0] || null;
  },

  // 4. Lấy thông tin Chủ trọ (hỗ trợ người thuê tự khai báo VNeID)
  getThongTinChuTro: async () => {
    const sql = `
      SELECT
        nd.MaND,
        COALESCE(tt.HoTen, nd.TenTK) AS HoTen,
        tt.CCCD,
        tt.SDT
      FROM NguoiDung nd
      LEFT JOIN ThongTinCaNhan tt ON nd.MaND = tt.MaND
      WHERE nd.Quyen = 'ChuTro'
      ORDER BY nd.MaND ASC
      LIMIT 1
    `;
    const [rows] = await db.execute(sql);
    return rows[0] || null;
  },

  // 5. Lấy danh sách Khu trọ theo quyền (Fail-closed: chỉ ChuTro mới xem toàn bộ)
  getKhuTroByRole: async (maND, quyen) => {
    if (quyen === 'ChuTro') {
      const [rows] = await db.execute(
        `SELECT MaKhu, TenKhu, DiaChi FROM KhuTro ORDER BY MaKhu ASC`
      );
      return rows;
    }
    if (quyen === 'QuanLy') {
      const [rows] = await db.execute(
        `SELECT MaKhu, TenKhu, DiaChi FROM KhuTro WHERE MaND = ? ORDER BY MaKhu ASC`,
        [Number(maND)]
      );
      return rows;
    }
    return [];
  },

  // 6. Người thuê chọn hình thức làm tạm trú -> chuyển sang DangCho
  chonHinhThuc: async (maHDT, maND, hinhThuc) => {
    const [result] = await db.execute(
      `UPDATE ChiTietHopDongThue
       SET TamTru = 'DangCho', HinhThucTamTru = ?
       WHERE MaHDT = ? AND MaND = ?`,
      [hinhThuc, Number(maHDT), Number(maND)]
    );
    return result.affectedRows > 0;
  },

  // 7. Chủ trọ / Quản lý xác nhận đã tạm trú hoặc đã gia hạn + lưu thời hạn
  xacNhanDaTamTru: async (
    maHDT,
    maND,
    ngayBDTamTru,
    ngayKTTamTru,
    hinhThuc = null,
    laGiaHan = false
  ) => {
    const targetStatus = laGiaHan ? 'DaGiaHan' : 'DaDangKy';
    const sql = `
      UPDATE ChiTietHopDongThue
      SET TamTru = ?,
          HinhThucTamTru = COALESCE(?, HinhThucTamTru, 'ChuTroLamGiup'),
          NgayBDTamTru = ?,
          NgayKTTamTru = ?
      WHERE MaHDT = ? AND MaND = ?
    `;

    try {
      const [result] = await db.execute(sql, [
        targetStatus,
        hinhThuc,
        ngayBDTamTru,
        ngayKTTamTru,
        Number(maHDT),
        Number(maND),
      ]);
      return { updated: result.affectedRows > 0, trangThaiDaLuu: targetStatus };
    } catch (error) {
      // Fallback an toàn nếu cột TamTru là ENUM chưa thêm giá trị 'DaGiaHan'
      if (
        laGiaHan &&
        (error.errno === 1265 || error.code === 'WARN_DATA_TRUNCATED')
      ) {
        const [result] = await db.execute(sql, [
          'DaDangKy',
          hinhThuc,
          ngayBDTamTru,
          ngayKTTamTru,
          Number(maHDT),
          Number(maND),
        ]);
        return { updated: result.affectedRows > 0, trangThaiDaLuu: 'DaDangKy' };
      }
      throw error;
    }
  },

  // 8. Chủ trọ / Quản lý xác nhận đã hủy tạm trú
  xacNhanDaHuy: async (maHDT, maND) => {
    const [result] = await db.execute(
      `UPDATE ChiTietHopDongThue
       SET TamTru = 'DaHuy'
       WHERE MaHDT = ? AND MaND = ?`,
      [Number(maHDT), Number(maND)]
    );
    return result.affectedRows > 0;
  },

  // 9. Kiểm tra đã từng gửi thông báo nhắc hủy cho hợp đồng này hay chưa (chống spam khi sửa HĐ nhiều lần)
  daGuiThongBaoNhacHuy: async (maHDT) => {
    const [rows] = await db.execute(
      `SELECT MaTB FROM ThongBao
       WHERE MaTBGoc IS NULL
         AND TieuDe LIKE ?
       LIMIT 1`,
      [`%[Nhắc hủy tạm trú][HĐ #${Number(maHDT)}]%`]
    );
    return rows.length > 0;
  },

  // 10. Tự động tìm MaLTB phù hợp trong bảng LoaiThongBao (không hardcode ID = 3)
  resolveMaLoaiThongBao: async (conn = db) => {
    const [rows] = await conn.execute(
      `SELECT MaLTB, TenLTB
       FROM LoaiThongBao
       ORDER BY
         CASE
           WHEN TenLTB LIKE '%tạm trú%' OR TenLTB LIKE '%Tạm trú%' THEN 0
           WHEN TenLTB LIKE '%hợp đồng%' OR TenLTB LIKE '%Hợp đồng%' THEN 1
           ELSE 2
         END ASC,
         MaLTB ASC
       LIMIT 1`
    );
    return {
      maLTB: rows[0]?.MaLTB || 1,
      tenLTB: rows[0]?.TenLTB || 'Tạm trú & Hợp đồng',
    };
  },

  // 11. Tạo thông báo tự động trong bảng ThongBao + NhanThongBao
  taoThongBaoTuDong: async ({
    ndGui,
    dsNdNhan = [],
    tieuDe,
    noiDung,
    allowSelfNotify = false,
  }) => {
    const uniqueRecipients = [
      ...new Set(
        dsNdNhan
          .map(Number)
          .filter((id) => id > 0 && (allowSelfNotify || id !== Number(ndGui)))
      ),
    ];
    if (uniqueRecipients.length === 0) return null;

    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      const { maLTB, tenLTB } = await TamTruModel.resolveMaLoaiThongBao(conn);

      const [resTB] = await conn.execute(
        `INSERT INTO ThongBao (NDGui, MaLTB, TieuDe, NoiDung, NgayGui)
         VALUES (?, ?, ?, ?, NOW())`,
        [Number(ndGui), maLTB, tieuDe, noiDung]
      );
      const maTB = resTB.insertId;

      for (const ndNhan of uniqueRecipients) {
        await conn.execute(
          `INSERT INTO NhanThongBao (MaTB, NDNhan, TrangThai)
           VALUES (?, ?, 'ChuaDoc')`,
          [maTB, ndNhan]
        );
      }

      await conn.commit();
      return {
        thongBao: {
          MaTB: maTB,
          NDGui: Number(ndGui),
          MaLTB: maLTB,
          TenLTB: tenLTB,
          TieuDe: tieuDe,
          NoiDung: noiDung,
          NgayGui: new Date().toISOString(),
          TrangThai: 'ChuaDoc',
        },
        dsNguoiNhan: uniqueRecipients,
      };
    } catch (error) {
      await conn.rollback();
      throw error;
    } finally {
      conn.release();
    }
  },
};

module.exports = TamTruModel;
````

## File: src/app/models/thanhToan.model.js
````javascript
// server/src/app/models/thanhToan.model.js
const db = require('../../database/db');

const ThanhToanModel = {
  // 1. Lấy tất cả giao dịch thanh toán
  getAll: async () => {
    const [rows] = await db.execute(
      `SELECT MaTT, MaHD, DATE_FORMAT(NgayTT, '%Y-%m-%d %H:%i:%s') AS NgayTT,
              SoTien, PhuongThuc, OrderCode, MinhChung, GhiChu, TrangThai
       FROM ThanhToan
       ORDER BY NgayTT DESC, MaTT DESC`
    );
    return rows;
  },

  // 2. Lấy chi tiết 1 giao dịch theo MaTT
  getById: async (maTT) => {
    const [rows] = await db.execute(
      `SELECT MaTT, MaHD, DATE_FORMAT(NgayTT, '%Y-%m-%d %H:%i:%s') AS NgayTT,
              SoTien, PhuongThuc, OrderCode, MinhChung, GhiChu, TrangThai
       FROM ThanhToan
       WHERE MaTT = ?
       LIMIT 1`,
      [Number(maTT)]
    );
    return rows[0] || null;
  },

  // 3. Lấy danh sách giao dịch của 1 hóa đơn (MaHD)
  getByMaHD: async (maHD) => {
    const [rows] = await db.execute(
      `SELECT MaTT, MaHD, DATE_FORMAT(NgayTT, '%Y-%m-%d %H:%i:%s') AS NgayTT,
              SoTien, PhuongThuc, OrderCode, MinhChung, GhiChu, TrangThai
       FROM ThanhToan
       WHERE MaHD = ?
       ORDER BY NgayTT DESC, MaTT DESC`,
      [Number(maHD)]
    );
    return rows;
  },

  // 4. Lấy danh sách giao dịch theo danh sách MaHD
  getByMaHDList: async (maHDList = []) => {
    if (!Array.isArray(maHDList) || maHDList.length === 0) return [];
    const placeholders = maHDList.map(() => '?').join(',');
    const [rows] = await db.execute(
      `SELECT MaTT, MaHD, DATE_FORMAT(NgayTT, '%Y-%m-%d %H:%i:%s') AS NgayTT,
              SoTien, PhuongThuc, OrderCode, MinhChung, GhiChu, TrangThai
       FROM ThanhToan
       WHERE MaHD IN (${placeholders})
       ORDER BY NgayTT DESC, MaTT DESC`,
      maHDList.map(Number)
    );
    return rows;
  },

  // 5. Tìm giao dịch theo mã OrderCode của PayOS (Ưu tiên dòng ChoXacNhan trước, sau đó mới nhất)
  findByPayOSOrderCode: async (orderCode) => {
    const numericOrderCode = Number(orderCode);
    const token = `[PAYOS:${orderCode}]`;
    const [rows] = await db.execute(
      `SELECT MaTT, MaHD, DATE_FORMAT(NgayTT, '%Y-%m-%d %H:%i:%s') AS NgayTT,
              SoTien, PhuongThuc, OrderCode, MinhChung, GhiChu, TrangThai
       FROM ThanhToan
       WHERE OrderCode = ? OR MinhChung = ? OR GhiChu LIKE ?
       ORDER BY CASE WHEN TrangThai = 'ChoXacNhan' THEN 0 ELSE 1 END, MaTT DESC
       LIMIT 1`,
      [
        Number.isNaN(numericOrderCode) ? -1 : numericOrderCode,
        String(orderCode),
        `%${token}%`,
      ]
    );
    return rows[0] || null;
  },

  // 5b. Kiểm tra giao dịch ngân hàng (reference) đã được ghi nhận ThanhCong chưa
  findSuccessByReference: async (reference) => {
    if (!reference) return null;
    const [rows] = await db.execute(
      `SELECT MaTT, MaHD, SoTien, OrderCode, MinhChung, TrangThai
       FROM ThanhToan
       WHERE MinhChung = ?
         AND TrangThai IN ('ThanhCong', 'DaThanhToan', 'DaXacNhan')
       LIMIT 1`,
      [String(reference).trim()]
    );
    return rows[0] || null;
  },

  // 6. Tính tổng số tiền đã thanh toán thành công của 1 MaHD
  getTotalPaidByMaHD: async (maHD) => {
    const [rows] = await db.execute(
      `SELECT COALESCE(SUM(SoTien), 0) AS TongDaTra
       FROM ThanhToan
       WHERE MaHD = ? AND TrangThai IN ('ThanhCong', 'DaThanhToan', 'DaXacNhan')`,
      [Number(maHD)]
    );
    return Number(rows[0]?.TongDaTra || 0);
  },

  // 7. Tạo mới giao dịch thanh toán
  create: async ({
    MaHD,
    NgayTT = null,
    SoTien,
    PhuongThuc,
    OrderCode = null,
    orderCode = null,
    MinhChung = null,
    GhiChu = null,
    TrangThai = 'ChoXacNhan',
  }) => {
    const rawOrderCode =
      OrderCode !== null && OrderCode !== undefined ? OrderCode : orderCode;
    const finalOrderCode =
      rawOrderCode !== null &&
      rawOrderCode !== undefined &&
      String(rawOrderCode).trim() !== ''
        ? Number(rawOrderCode)
        : null;

    const safeGhiChu = GhiChu ? String(GhiChu).slice(0, 250) : null;

    if (NgayTT) {
      const [result] = await db.execute(
        `INSERT INTO ThanhToan (MaHD, NgayTT, SoTien, PhuongThuc, OrderCode, MinhChung, GhiChu, TrangThai)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          Number(MaHD),
          NgayTT,
          Number(SoTien) || 0,
          String(PhuongThuc).trim(),
          finalOrderCode,
          MinhChung || null,
          safeGhiChu,
          TrangThai,
        ]
      );
      return result.insertId;
    } else {
      const [result] = await db.execute(
        `INSERT INTO ThanhToan (MaHD, NgayTT, SoTien, PhuongThuc, OrderCode, MinhChung, GhiChu, TrangThai)
         VALUES (?, NOW(), ?, ?, ?, ?, ?, ?)`,
        [
          Number(MaHD),
          Number(SoTien) || 0,
          String(PhuongThuc).trim(),
          finalOrderCode,
          MinhChung || null,
          safeGhiChu,
          TrangThai,
        ]
      );
      return result.insertId;
    }
  },

  // 8. Cập nhật trạng thái, SoTien, OrderCode và ghi chú/minh chứng của giao dịch
  updateStatus: async (
    maTT,
    { TrangThai, SoTien, OrderCode, orderCode, GhiChu, MinhChung, NgayTT = false }
  ) => {
    const fields = ['TrangThai = ?'];
    const params = [TrangThai];

    if (SoTien !== undefined && SoTien !== null) {
      fields.push('SoTien = ?');
      params.push(Math.round(Number(SoTien) || 0));
    }

    const resolvedOrderCode =
      OrderCode !== undefined ? OrderCode : orderCode;
    if (resolvedOrderCode !== undefined) {
      fields.push('OrderCode = ?');
      params.push(
        resolvedOrderCode !== null ? Number(resolvedOrderCode) : null
      );
    }
    if (GhiChu !== undefined) {
      fields.push('GhiChu = ?');
      params.push(GhiChu ? String(GhiChu).slice(0, 250) : null);
    }
    if (MinhChung !== undefined) {
      fields.push('MinhChung = ?');
      params.push(MinhChung);
    }
    if (NgayTT) {
      fields.push('NgayTT = NOW()');
    }

    params.push(Number(maTT));
    const [result] = await db.execute(
      `UPDATE ThanhToan SET ${fields.join(', ')} WHERE MaTT = ?`,
      params
    );
    return result.affectedRows > 0;
  },

  // 9. Ghi nhận 1 giao dịch PayOS về tiền (Hỗ trợ gạch nợ 1 phần & khóa Transaction chống cộng đúp Webhook/Polling)
  recordPayOSTransactionAtomic: async ({
    maHD,
    orderCode,
    amount,
    reference,
    isOrderFullyPaid = false,
    orderAmountRemaining = 0,
    note = '',
  }) => {
    const cleanAmount = Math.round(Number(amount) || 0);
    const cleanOrderCode = Number(orderCode);
    const cleanRef = String(reference || `PAYOS-${cleanOrderCode}-${cleanAmount}`).trim();

    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      // Khóa dòng HoaDon để chống Race Condition giữa Webhook và Auto-Polling
      let hoaDonRow = null;
      let hoaDonTable = 'HoaDon';
      try {
        const [rows] = await conn.execute(
          `SELECT MaHD, TongTien, TienDaTra FROM HoaDon WHERE MaHD = ? FOR UPDATE`,
          [Number(maHD)]
        );
        hoaDonRow = rows[0] || null;
      } catch {
        hoaDonTable = 'hoadon';
        const [rows] = await conn.execute(
          `SELECT MaHD, TongTien, TienDaTra FROM hoadon WHERE MaHD = ? FOR UPDATE`,
          [Number(maHD)]
        );
        hoaDonRow = rows[0] || null;
      }

      if (!hoaDonRow) {
        await conn.rollback();
        return { inserted: false, notFound: true };
      }

      const tongTien = Math.round(Number(hoaDonRow.TongTien) || 0);

      // Kiểm tra xem mã tham chiếu ngân hàng (reference) này đã được cộng tiền trước đó chưa
      const [dupRows] = await conn.execute(
        `SELECT MaTT FROM ThanhToan
         WHERE MinhChung = ?
           AND TrangThai IN ('ThanhCong', 'DaThanhToan', 'DaXacNhan')
         LIMIT 1`,
        [cleanRef]
      );

      if (dupRows.length > 0) {
        const [sumRows] = await conn.execute(
          `SELECT COALESCE(SUM(SoTien), 0) AS TongDaTra
           FROM ThanhToan
           WHERE MaHD = ? AND TrangThai IN ('ThanhCong', 'DaThanhToan', 'DaXacNhan')`,
          [Number(maHD)]
        );
        const currentPaid = Math.round(Number(sumRows[0]?.TongDaTra || 0));
        await conn.commit();
        return {
          inserted: false,
          alreadyRecorded: true,
          totalPaid: currentPaid,
          tongTien,
          conNo: Math.max(0, tongTien - currentPaid),
          tienThua: Math.max(0, currentPaid - tongTien),
          isInvoiceFullyPaid: tongTien > 0 && currentPaid >= tongTien,
        };
      }

      if (cleanAmount <= 0) {
        await conn.rollback();
        return { inserted: false, invalidAmount: true };
      }

      // Tìm bản ghi ChoXacNhan tương ứng với orderCode này
      const token = `[PAYOS:${cleanOrderCode}]`;
      const [pendingRows] = await conn.execute(
        `SELECT MaTT, SoTien, GhiChu
         FROM ThanhToan
         WHERE MaHD = ?
           AND TrangThai = 'ChoXacNhan'
           AND (OrderCode = ? OR MinhChung = ? OR GhiChu LIKE ?)
         ORDER BY MaTT DESC
         LIMIT 1`,
        [Number(maHD), cleanOrderCode, String(cleanOrderCode), `%${token}%`]
      );
      const pendingRow = pendingRows[0] || null;

      const safeGhiChu = (
        note ||
        (isOrderFullyPaid
          ? `[PAYOS:${cleanOrderCode}] Xác thực chuyển khoản tự động thành công (Mã GD: ${cleanRef})`
          : `[PAYOS:${cleanOrderCode}] Gạch nợ một phần tự động qua PayOS (Mã GD: ${cleanRef})`)
      ).slice(0, 250);

      let recordedMaTT = null;

      if (isOrderFullyPaid && pendingRow) {
        // Đơn PayOS đã thanh toán đủ -> Chốt luôn dòng ChoXacNhan với đúng số tiền thực nhận của đợt này
        await conn.execute(
          `UPDATE ThanhToan
           SET TrangThai = 'ThanhCong',
               SoTien = ?,
               OrderCode = ?,
               MinhChung = ?,
               GhiChu = ?,
               NgayTT = NOW()
           WHERE MaTT = ?`,
          [cleanAmount, cleanOrderCode, cleanRef, safeGhiChu, pendingRow.MaTT]
        );
        recordedMaTT = pendingRow.MaTT;
      } else {
        // Thanh toán một phần (UNDERPAID) hoặc không còn dòng chờ cho orderCode này -> Tạo 1 dòng ThanhCong mới
        const [ins] = await conn.execute(
          `INSERT INTO ThanhToan (MaHD, NgayTT, SoTien, PhuongThuc, OrderCode, MinhChung, GhiChu, TrangThai)
           VALUES (?, NOW(), ?, 'ChuyenKhoan', ?, ?, ?, 'ThanhCong')`,
          [Number(maHD), cleanAmount, cleanOrderCode, cleanRef, safeGhiChu]
        );
        recordedMaTT = ins.insertId;

        // Cập nhật lại số tiền còn chờ trên bản ghi ChoXacNhan của đơn PayOS này để không bị lệch số tiền
        if (pendingRow) {
          const nextPendingAmount = Math.max(0, Math.round(Number(orderAmountRemaining) || 0));
          if (nextPendingAmount > 0) {
            await conn.execute(
              `UPDATE ThanhToan SET SoTien = ? WHERE MaTT = ?`,
              [nextPendingAmount, pendingRow.MaTT]
            );
          } else {
            await conn.execute(`DELETE FROM ThanhToan WHERE MaTT = ?`, [
              pendingRow.MaTT,
            ]);
          }
        }
      }

      // Tính lại tổng đã trả của hóa đơn và đồng bộ cột TienDaTra trong cùng Transaction
      const [sumRows] = await conn.execute(
        `SELECT COALESCE(SUM(SoTien), 0) AS TongDaTra
         FROM ThanhToan
         WHERE MaHD = ? AND TrangThai IN ('ThanhCong', 'DaThanhToan', 'DaXacNhan')`,
        [Number(maHD)]
      );
      const totalPaid = Math.round(Number(sumRows[0]?.TongDaTra || 0));

      await conn.execute(
        `UPDATE ${hoaDonTable} SET TienDaTra = ? WHERE MaHD = ?`,
        [totalPaid, Number(maHD)]
      );

      // Nếu hóa đơn đã trả đủ -> Dọn sạch mọi bản ghi QR PayOS ChoXacNhan còn lại của hóa đơn
      if (tongTien > 0 && totalPaid >= tongTien) {
        await conn.execute(
          `DELETE FROM ThanhToan
           WHERE MaHD = ?
             AND PhuongThuc = 'ChuyenKhoan'
             AND TrangThai = 'ChoXacNhan'
             AND (OrderCode IS NOT NULL OR GhiChu LIKE '%[PAYOS:%')`,
          [Number(maHD)]
        );
      }

      await conn.commit();

      return {
        inserted: true,
        MaTT: recordedMaTT,
        amount: cleanAmount,
        reference: cleanRef,
        totalPaid,
        tongTien,
        conNo: Math.max(0, tongTien - totalPaid),
        tienThua: Math.max(0, totalPaid - tongTien),
        isInvoiceFullyPaid: tongTien > 0 && totalPaid >= tongTien,
      };
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  },

  // 10. Xóa các bản ghi QR PayOS tự động đang ở trạng thái ChoXacNhan (KHÔNG xóa yêu cầu chuyển khoản thủ công)
  cleanupDuplicatePendingPayOS: async (maHD, keepMaTT = null) => {
    if (keepMaTT) {
      await db.execute(
        `DELETE FROM ThanhToan
         WHERE MaHD = ?
           AND PhuongThuc = 'ChuyenKhoan'
           AND TrangThai = 'ChoXacNhan'
           AND (OrderCode IS NOT NULL OR GhiChu LIKE '%[PAYOS:%')
           AND MaTT <> ?`,
        [Number(maHD), Number(keepMaTT)]
      );
    } else {
      await db.execute(
        `DELETE FROM ThanhToan
         WHERE MaHD = ?
           AND PhuongThuc = 'ChuyenKhoan'
           AND TrangThai = 'ChoXacNhan'
           AND (OrderCode IS NOT NULL OR GhiChu LIKE '%[PAYOS:%')`,
        [Number(maHD)]
      );
    }
  },

  // 11. Xóa giao dịch thanh toán
  delete: async (maTT) => {
    const [result] = await db.execute(
      `DELETE FROM ThanhToan WHERE MaTT = ?`,
      [Number(maTT)]
    );
    return result.affectedRows > 0;
  },
};

module.exports = ThanhToanModel;
````

## File: src/app/models/theRaVao.model.js
````javascript
// server/src/app/models/theRaVao.model.js
const db = require('../../database/db');

const TheRaVaoModel = {
  async findAll() {
    const [rows] = await db.query(
      `SELECT MaThe, MaND, GiaTri, NgayTao, TrangThai, GhiChu
       FROM TheRaVao
       ORDER BY FIELD(TrangThai, 'ChoCapLai', 'HoatDong', 'BiKhoa', 'ThuHoi'), MaThe DESC`
    );
    return rows;
  },

  async findById(maThe) {
    const [rows] = await db.query(
      `SELECT MaThe, MaND, GiaTri, NgayTao, TrangThai, GhiChu
       FROM TheRaVao
       WHERE MaThe = ?
       LIMIT 1`,
      [maThe]
    );
    return rows[0] || null;
  },

  async findByGiaTri(giaTriHash) {
    const [rows] = await db.query(
      `SELECT MaThe, MaND, GiaTri, NgayTao, TrangThai, GhiChu
       FROM TheRaVao
       WHERE GiaTri = ?
       LIMIT 1`,
      [giaTriHash]
    );
    return rows[0] || null;
  },

  async findByMaND(maND) {
    const [rows] = await db.query(
      `SELECT MaThe, MaND, GiaTri, NgayTao, TrangThai, GhiChu
       FROM TheRaVao
       WHERE MaND = ?
       ORDER BY MaThe DESC`,
      [maND]
    );
    return rows;
  },

  // Đối chiếu theo tiền tố HMAC(UID) để chặn dùng trùng phôi thẻ vật lý
  async findByUidPrefix(uidHash, excludeMaThe = 0) {
    const [rows] = await db.query(
      `SELECT MaThe, MaND
       FROM TheRaVao
       WHERE (GiaTri LIKE ? OR GiaTri = ?) AND MaThe <> ?
       LIMIT 1`,
      [`${uidHash}|%`, uidHash, Number(excludeMaThe) || 0]
    );
    return rows[0] || null;
  },

  async create({ maND, giaTri, trangThai = 'HoatDong', ghiChu }) {
    const [result] = await db.query(
      `INSERT INTO TheRaVao (MaND, GiaTri, NgayTao, TrangThai, GhiChu)
       VALUES (?, ?, CURDATE(), ?, ?)`,
      [maND, giaTri, trangThai, ghiChu || null]
    );
    return result.insertId;
  },

  async reissueById(maThe, { giaTri, ghiChu }) {
    const [result] = await db.query(
      `UPDATE TheRaVao
       SET GiaTri = ?, NgayTao = CURDATE(), TrangThai = 'HoatDong', GhiChu = ?
       WHERE MaThe = ?`,
      [giaTri, ghiChu || null, maThe]
    );
    return result.affectedRows > 0;
  },

  async updateStatus(maThe, trangThai, ghiChu) {
    const [result] = await db.query(
      `UPDATE TheRaVao
       SET TrangThai = ?,
           GhiChu = CASE
             WHEN ? IS NOT NULL AND ? <> '' THEN ?
             ELSE GhiChu
           END
       WHERE MaThe = ?`,
      [trangThai, ghiChu || '', ghiChu || '', ghiChu || '', maThe]
    );
    return result.affectedRows > 0;
  },

  async deleteById(maThe) {
    const [result] = await db.query(
      `DELETE FROM TheRaVao WHERE MaThe = ?`,
      [maThe]
    );
    return result.affectedRows > 0;
  },
};

module.exports = TheRaVaoModel;
````

## File: src/app/models/thongBao.model.js
````javascript
// server/src/app/models/thongBao.model.js
const db = require("../../database/db");

// Subquery lấy HoTen từ bảng ThongTinCaNhan (đảm bảo mỗi MaND chỉ có tối đa 1 dòng, không gây nhân bản bản ghi)
const JOIN_THONG_TIN_CA_NHAN = `
  LEFT JOIN (
    SELECT MaND, MAX(HoTen) AS HoTen
    FROM ThongTinCaNhan
    GROUP BY MaND
  ) tt ON nd.MaND = tt.MaND
`;

const ThongBaoModel = {
  getAll: async () => {
    const [rows] = await db.execute(`SELECT * FROM ThongBao ORDER BY 1 DESC`);
    return rows;
  },
  // 1. Lấy tất cả loại thông báo
  async getLoaiThongBao() {
    const [rows] = await db.query(
      `SELECT MaLTB, TenLTB, MoTa FROM LoaiThongBao ORDER BY MaLTB ASC`
    );
    return rows;
  },

  // 2. Lấy tất cả KhuTrọ (Dành cho Chủ trọ tổng)
  async getAllKhuTro() {
    const [rows] = await db.query(`
      SELECT kt.MaKhu, kt.MaND AS MaQuanLy, kt.TenKhu, kt.DiaChi,
             COALESCE(tt.HoTen, nd.TenTK) AS TenQuanLy
      FROM KhuTro kt
      INNER JOIN NguoiDung nd ON kt.MaND = nd.MaND
      ${JOIN_THONG_TIN_CA_NHAN}
      ORDER BY kt.MaKhu ASC
    `);
    return rows;
  },

  // 3. Lấy KhuTrọ do một người dùng cụ thể quản lý
  async getKhuTroByManager(maND) {
    const [rows] = await db.query(
      `SELECT kt.MaKhu, kt.MaND AS MaQuanLy, kt.TenKhu, kt.DiaChi,
              COALESCE(tt.HoTen, nd.TenTK) AS TenQuanLy
       FROM KhuTro kt
       INNER JOIN NguoiDung nd ON kt.MaND = nd.MaND
       ${JOIN_THONG_TIN_CA_NHAN}
       WHERE kt.MaND = ?
       ORDER BY kt.MaKhu ASC`,
      [maND]
    );
    return rows;
  },

  // 4. Lấy danh sách Phòng theo danh sách MaKhu
  async getPhongByKhuIds(khuIds) {
    if (!khuIds || khuIds.length === 0) return [];
    const [rows] = await db.query(
      `SELECT MaPhong, MaKhu, TenPhong, TrangThai
       FROM Phong
       WHERE MaKhu IN (?)
       ORDER BY MaKhu ASC, TenPhong ASC`,
      [khuIds]
    );
    return rows;
  },

  // 5. Lấy toàn bộ MaND trong hệ thống
  async getAllSystemRecipientIds(excludeMaND) {
    const [rows] = await db.query(
      `SELECT DISTINCT MaND FROM (
         SELECT kt.MaND FROM KhuTro kt
         UNION
         SELECT cthdt.MaND
         FROM ChiTietHopDongThue cthdt
         INNER JOIN HopDongThue hdt ON cthdt.MaHDT = hdt.MaHDT
         WHERE hdt.TrangThai = 'ConHieuLuc'
           AND (cthdt.NgayDi IS NULL OR cthdt.NgayDi >= CURDATE())
         UNION
         SELECT nd.MaND
         FROM NguoiDung nd
         WHERE nd.Quyen IN ('KhachThue', 'QuanLy')
       ) AS SystemUsers
       WHERE MaND != ?`,
      [excludeMaND]
    );
    return rows.map((r) => r.MaND);
  },

  // 6. Lấy danh sách MaND của Quản lý Khu trọ
  async getAllManagerIds(excludeMaND) {
    const [rows] = await db.query(
      `SELECT DISTINCT MaND FROM KhuTro WHERE MaND != ?`,
      [excludeMaND]
    );
    return rows.map((r) => r.MaND);
  },

  // 7. Lấy danh sách MaND của khách thuê thuộc 1 hoặc nhiều Khu trọ
  async getTenantIdsByKhu(khuIds, excludeMaND) {
    if (!khuIds || khuIds.length === 0) return [];
    const [rows] = await db.query(
      `SELECT DISTINCT cthdt.MaND
       FROM ChiTietHopDongThue cthdt
       INNER JOIN HopDongThue hdt ON cthdt.MaHDT = hdt.MaHDT
       INNER JOIN Phong p ON hdt.MaPhong = p.MaPhong
       WHERE p.MaKhu IN (?)
         AND hdt.TrangThai = 'ConHieuLuc'
         AND (cthdt.NgayDi IS NULL OR cthdt.NgayDi >= CURDATE())
         AND cthdt.MaND != ?`,
      [khuIds, excludeMaND]
    );
    return rows.map((r) => r.MaND);
  },

  // 8. Lấy danh sách MaND của khách thuê thuộc 1 Phòng cụ thể
  async getTenantIdsByPhong(maPhong, allowedKhuIds, excludeMaND) {
    if (!allowedKhuIds || allowedKhuIds.length === 0) return [];
    const [rows] = await db.query(
      `SELECT DISTINCT cthdt.MaND
       FROM ChiTietHopDongThue cthdt
       INNER JOIN HopDongThue hdt ON cthdt.MaHDT = hdt.MaHDT
       INNER JOIN Phong p ON hdt.MaPhong = p.MaPhong
       WHERE p.MaPhong = ?
         AND p.MaKhu IN (?)
         AND hdt.TrangThai = 'ConHieuLuc'
         AND (cthdt.NgayDi IS NULL OR cthdt.NgayDi >= CURDATE())
         AND cthdt.MaND != ?`,
      [maPhong, allowedKhuIds, excludeMaND]
    );
    return rows.map((r) => r.MaND);
  },

  // 8b. Lấy danh sách người nhận kèm thông tin Phòng/Khu để chọn 1 người hoặc nhiều người
  async getSelectableRecipients({
    isSupremeLandlord,
    allowedKhuIds,
    excludeMaND,
  }) {
    if (!isSupremeLandlord && (!allowedKhuIds || allowedKhuIds.length === 0)) {
      return [];
    }

    const baseSelect = `
      SELECT
        nd.MaND,
        COALESCE(tt.HoTen, nd.TenTK) AS HoTen,
        nd.TenTK,
        nd.Quyen,
        COALESCE(tenant_info.MaKhu, mgr_info.MaKhu) AS MaKhu,
        COALESCE(tenant_info.TenKhu, mgr_info.TenKhu) AS TenKhu,
        tenant_info.MaPhong,
        tenant_info.TenPhong
      FROM NguoiDung nd
      ${JOIN_THONG_TIN_CA_NHAN}
      LEFT JOIN (
        SELECT cthdt.MaND,
               MAX(p.MaPhong) AS MaPhong,
               MAX(p.TenPhong) AS TenPhong,
               MAX(kt.MaKhu) AS MaKhu,
               MAX(kt.TenKhu) AS TenKhu
        FROM ChiTietHopDongThue cthdt
        INNER JOIN HopDongThue hdt ON cthdt.MaHDT = hdt.MaHDT
        INNER JOIN Phong p ON hdt.MaPhong = p.MaPhong
        INNER JOIN KhuTro kt ON p.MaKhu = kt.MaKhu
        WHERE hdt.TrangThai = 'ConHieuLuc'
          AND (cthdt.NgayDi IS NULL OR cthdt.NgayDi >= CURDATE())
        GROUP BY cthdt.MaND
      ) tenant_info ON nd.MaND = tenant_info.MaND
      LEFT JOIN (
        SELECT kt.MaND,
               MAX(kt.MaKhu) AS MaKhu,
               GROUP_CONCAT(kt.TenKhu ORDER BY kt.MaKhu SEPARATOR ', ') AS TenKhu
        FROM KhuTro kt
        GROUP BY kt.MaND
      ) mgr_info ON nd.MaND = mgr_info.MaND
    `;

    if (isSupremeLandlord) {
      const [rows] = await db.query(
        `${baseSelect}
         WHERE nd.MaND != ?
           AND (
             tenant_info.MaND IS NOT NULL
             OR mgr_info.MaND IS NOT NULL
             OR nd.Quyen IN ('KhachThue', 'QuanLy')
           )
         ORDER BY
           CASE WHEN nd.Quyen = 'QuanLy' THEN 0 ELSE 1 END ASC,
           COALESCE(tenant_info.MaKhu, mgr_info.MaKhu, 9999) ASC,
           COALESCE(tenant_info.TenPhong, '') ASC,
           HoTen ASC`,
        [excludeMaND]
      );
      return rows;
    }

    const [rows] = await db.query(
      `${baseSelect}
       WHERE nd.MaND != ?
         AND tenant_info.MaKhu IN (?)
       ORDER BY
         tenant_info.MaKhu ASC,
         tenant_info.TenPhong ASC,
         HoTen ASC`,
      [excludeMaND, allowedKhuIds]
    );
    return rows;
  },

  // 8c. Kiểm tra danh sách MaND hợp lệ khi gửi cho 1 người hoặc nhiều người
  async filterValidRecipientIds({
    targetIds,
    isSupremeLandlord,
    allowedKhuIds,
    excludeMaND,
  }) {
    const cleanIds = [
      ...new Set(
        (targetIds || [])
          .map(Number)
          .filter((id) => id > 0 && id !== Number(excludeMaND))
      ),
    ];
    if (cleanIds.length === 0) return [];

    if (isSupremeLandlord) {
      const [rows] = await db.query(
        `SELECT MaND FROM NguoiDung WHERE MaND IN (?) AND MaND != ?`,
        [cleanIds, excludeMaND]
      );
      return rows.map((r) => Number(r.MaND));
    }

    if (!allowedKhuIds || allowedKhuIds.length === 0) return [];

    const [rows] = await db.query(
      `SELECT DISTINCT cthdt.MaND
       FROM ChiTietHopDongThue cthdt
       INNER JOIN HopDongThue hdt ON cthdt.MaHDT = hdt.MaHDT
       INNER JOIN Phong p ON hdt.MaPhong = p.MaPhong
       WHERE cthdt.MaND IN (?)
         AND p.MaKhu IN (?)
         AND hdt.TrangThai = 'ConHieuLuc'
         AND (cthdt.NgayDi IS NULL OR cthdt.NgayDi >= CURDATE())
         AND cthdt.MaND != ?`,
      [cleanIds, allowedKhuIds, excludeMaND]
    );
    return rows.map((r) => Number(r.MaND));
  },

  // 9. Tạo thông báo mới hoặc trả lời thông báo (Transaction)
  async createThongBao({
    ndGui,
    maLTB,
    tieuDe,
    noiDung,
    maTBGoc = null,
    dsNguoiNhan,
  }) {
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      const [result] = await conn.query(
        `INSERT INTO ThongBao (MaTBGoc, NDGui, MaLTB, TieuDe, NoiDung, NgayGui)
         VALUES (?, ?, ?, ?, ?, NOW())`,
        [maTBGoc, ndGui, maLTB, tieuDe, noiDung]
      );

      const maTB = result.insertId;

      if (dsNguoiNhan && dsNguoiNhan.length > 0) {
        const uniqueRecipients = [
          ...new Set(dsNguoiNhan.map(Number).filter(Boolean)),
        ];
        const values = uniqueRecipients.map((ndNhan) => [
          maTB,
          ndNhan,
          "ChuaDoc",
        ]);
        await conn.query(
          `INSERT INTO NhanThongBao (MaTB, NDNhan, TrangThai) VALUES ?`,
          [values]
        );
      }

      await conn.commit();

      const [detailRows] = await conn.query(
        `SELECT tb.MaTB, tb.MaTBGoc, tb.NDGui,
                COALESCE(tt.HoTen, nd.TenTK) AS TenNguoiGui,
                nd.Quyen AS QuyenNguoiGui,
                tb.MaLTB, ltb.TenLTB, tb.TieuDe, tb.NoiDung, tb.NgayGui,
                'ChuaDoc' AS TrangThai,
                (SELECT COUNT(*) FROM NhanThongBao ntb WHERE ntb.MaTB = tb.MaTB) AS SoNguoiNhan,
                (SELECT COUNT(*) FROM ThongBao r WHERE r.MaTBGoc = COALESCE(tb.MaTBGoc, tb.MaTB)) AS SoPhanHoi
         FROM ThongBao tb
         INNER JOIN NguoiDung nd ON tb.NDGui = nd.MaND
         ${JOIN_THONG_TIN_CA_NHAN}
         INNER JOIN LoaiThongBao ltb ON tb.MaLTB = ltb.MaLTB
         WHERE tb.MaTB = ?`,
        [maTB]
      );

      return detailRows[0];
    } catch (error) {
      await conn.rollback();
      throw error;
    } finally {
      conn.release();
    }
  },

  // 10. Tìm kiếm & lấy danh sách thông báo ở trang Quản lý (Đã gửi + Đã nhận)
  async searchThongBao({
    maND,
    isSupremeLandlord,
    keyword = "",
    maLTB = "",
    tab = "da_gui",
  }) {
    const params = [];
    let sql = "";

    if (tab === "da_nhan") {
      sql = `
        SELECT tb.MaTB, tb.MaTBGoc, tb.NDGui,
               COALESCE(tt.HoTen, nd.TenTK) AS TenNguoiGui,
               nd.Quyen AS QuyenNguoiGui,
               tb.MaLTB, ltb.TenLTB, tb.TieuDe, tb.NoiDung, tb.NgayGui,
               ntb.TrangThai,
               (SELECT COUNT(*) FROM NhanThongBao n2 WHERE n2.MaTB = tb.MaTB) AS SoNguoiNhan,
               (SELECT COUNT(*) FROM ThongBao r WHERE r.MaTBGoc = COALESCE(tb.MaTBGoc, tb.MaTB)) AS SoPhanHoi
        FROM ThongBao tb
        INNER JOIN NhanThongBao ntb ON tb.MaTB = ntb.MaTB
        INNER JOIN NguoiDung nd ON tb.NDGui = nd.MaND
        ${JOIN_THONG_TIN_CA_NHAN}
        INNER JOIN LoaiThongBao ltb ON tb.MaLTB = ltb.MaLTB
        WHERE ntb.NDNhan = ?
      `;
      params.push(maND);
    } else {
      sql = `
        SELECT tb.MaTB, tb.MaTBGoc, tb.NDGui,
               COALESCE(tt.HoTen, nd.TenTK) AS TenNguoiGui,
               nd.Quyen AS QuyenNguoiGui,
               tb.MaLTB, ltb.TenLTB, tb.TieuDe, tb.NoiDung, tb.NgayGui,
               (SELECT COUNT(*) FROM NhanThongBao ntb WHERE ntb.MaTB = tb.MaTB) AS SoNguoiNhan,
               (SELECT COUNT(*) FROM ThongBao r WHERE r.MaTBGoc = COALESCE(tb.MaTBGoc, tb.MaTB)) AS SoPhanHoi
        FROM ThongBao tb
        INNER JOIN NguoiDung nd ON tb.NDGui = nd.MaND
        ${JOIN_THONG_TIN_CA_NHAN}
        INNER JOIN LoaiThongBao ltb ON tb.MaLTB = ltb.MaLTB
        WHERE tb.MaTBGoc IS NULL
      `;

      if (!isSupremeLandlord) {
        sql += ` AND tb.NDGui = ?`;
        params.push(maND);
      }
    }

    if (keyword && keyword.trim() !== "") {
      sql += ` AND (tb.TieuDe LIKE ? OR tb.NoiDung LIKE ? OR COALESCE(tt.HoTen, nd.TenTK) LIKE ?)`;
      const likeKw = `%${keyword.trim()}%`;
      params.push(likeKw, likeKw, likeKw);
    }

    if (maLTB && Number(maLTB) > 0) {
      sql += ` AND tb.MaLTB = ?`;
      params.push(Number(maLTB));
    }

    sql += ` ORDER BY tb.NgayGui DESC`;

    const [rows] = await db.query(sql, params);
    return rows;
  },

  // 11. Lấy danh sách thông báo cho NotificationBell & Trang Thông báo Người thuê
  async getThongBaoCuaToi(
    maND,
    { limit = 30, keyword = "", maLTB = "", trangThai = "", tab = "da_nhan" } = {}
  ) {
    const params = [];
    let sql = "";

    if (tab === "da_gui") {
      sql = `
        SELECT tb.MaTB, tb.MaTBGoc, tb.NDGui,
               COALESCE(tt.HoTen, nd.TenTK) AS TenNguoiGui,
               nd.Quyen AS QuyenNguoiGui,
               tb.MaLTB, ltb.TenLTB, tb.TieuDe, tb.NoiDung, tb.NgayGui,
               'DaDoc' AS TrangThai,
               (SELECT COUNT(*) FROM NhanThongBao ntb WHERE ntb.MaTB = tb.MaTB) AS SoNguoiNhan,
               (SELECT COUNT(*) FROM ThongBao r WHERE r.MaTBGoc = COALESCE(tb.MaTBGoc, tb.MaTB)) AS SoPhanHoi
        FROM ThongBao tb
        INNER JOIN NguoiDung nd ON tb.NDGui = nd.MaND
        ${JOIN_THONG_TIN_CA_NHAN}
        INNER JOIN LoaiThongBao ltb ON tb.MaLTB = ltb.MaLTB
        WHERE tb.NDGui = ? AND tb.MaTBGoc IS NULL
      `;
      params.push(maND);
    } else {
      sql = `
        SELECT tb.MaTB, tb.MaTBGoc, tb.NDGui,
               COALESCE(tt.HoTen, nd.TenTK) AS TenNguoiGui,
               nd.Quyen AS QuyenNguoiGui,
               tb.MaLTB, ltb.TenLTB, tb.TieuDe, tb.NoiDung, tb.NgayGui,
               ntb.TrangThai,
               (SELECT COUNT(*) FROM ThongBao r WHERE r.MaTBGoc = COALESCE(tb.MaTBGoc, tb.MaTB)) AS SoPhanHoi
        FROM NhanThongBao ntb
        INNER JOIN ThongBao tb ON ntb.MaTB = tb.MaTB
        INNER JOIN NguoiDung nd ON tb.NDGui = nd.MaND
        ${JOIN_THONG_TIN_CA_NHAN}
        INNER JOIN LoaiThongBao ltb ON tb.MaLTB = ltb.MaLTB
        WHERE ntb.NDNhan = ?
      `;
      params.push(maND);

      if (trangThai === "ChuaDoc" || trangThai === "DaDoc") {
        sql += ` AND ntb.TrangThai = ?`;
        params.push(trangThai);
      }
    }

    if (keyword && keyword.trim() !== "") {
      sql += ` AND (tb.TieuDe LIKE ? OR tb.NoiDung LIKE ? OR COALESCE(tt.HoTen, nd.TenTK) LIKE ?)`;
      const likeKw = `%${keyword.trim()}%`;
      params.push(likeKw, likeKw, likeKw);
    }

    if (maLTB && Number(maLTB) > 0) {
      sql += ` AND tb.MaLTB = ?`;
      params.push(Number(maLTB));
    }

    sql += ` ORDER BY tb.NgayGui DESC LIMIT ?`;
    params.push(Number(limit) || 30);

    const [rows] = await db.query(sql, params);

    const [unreadRows] = await db.query(
      `SELECT COUNT(*) AS unreadCount
       FROM NhanThongBao
       WHERE NDNhan = ? AND TrangThai = 'ChuaDoc'`,
      [maND]
    );

    return {
      items: rows,
      unreadCount: unreadRows[0]?.unreadCount || 0,
    };
  },

  // 11b. Lấy thông tin Phòng đang thuê của Khách & danh sách Quản lý/Chủ trọ nhận phản ánh
  async getThongTinPhongVaNguoiNhanCuaKhach(maND) {
    const [roomRows] = await db.query(
      `SELECT p.MaPhong, p.TenPhong, kt.MaKhu, kt.TenKhu, kt.MaND AS MaQuanLy,
              COALESCE(tt.HoTen, nd.TenTK) AS TenQuanLy
       FROM ChiTietHopDongThue cthdt
       INNER JOIN HopDongThue hdt ON cthdt.MaHDT = hdt.MaHDT
       INNER JOIN Phong p ON hdt.MaPhong = p.MaPhong
       INNER JOIN KhuTro kt ON p.MaKhu = kt.MaKhu
       INNER JOIN NguoiDung nd ON kt.MaND = nd.MaND
       ${JOIN_THONG_TIN_CA_NHAN}
       WHERE cthdt.MaND = ?
         AND hdt.TrangThai = 'ConHieuLuc'
         AND (cthdt.NgayDi IS NULL OR cthdt.NgayDi >= CURDATE())
       ORDER BY hdt.MaHDT DESC
       LIMIT 1`,
      [maND]
    );

    const thongTinPhong = roomRows[0] || null;
    const recipientSet = new Set();

    if (
      thongTinPhong?.MaQuanLy &&
      Number(thongTinPhong.MaQuanLy) !== Number(maND)
    ) {
      recipientSet.add(Number(thongTinPhong.MaQuanLy));
    }

    const [landlords] = await db.query(
      `SELECT MaND FROM NguoiDung WHERE Quyen IN ('ChuTro', 'Admin') AND MaND != ?`,
      [maND]
    );
    landlords.forEach((r) => recipientSet.add(Number(r.MaND)));

    if (recipientSet.size === 0) {
      const [managers] = await db.query(
        `SELECT DISTINCT MaND FROM KhuTro WHERE MaND != ?`,
        [maND]
      );
      managers.forEach((r) => recipientSet.add(Number(r.MaND)));
    }

    return {
      thongTinPhong,
      recipients: Array.from(recipientSet),
    };
  },

  // 12. Xem chi tiết 1 thông báo kèm toàn bộ luồng phản hồi (Replies)
  async getChiTietThongBao(maTB, maND) {
    const [currentRows] = await db.query(
      `SELECT MaTB, MaTBGoc FROM ThongBao WHERE MaTB = ?`,
      [maTB]
    );
    if (!currentRows[0]) return null;

    const rootMaTB = currentRows[0].MaTBGoc || currentRows[0].MaTB;

    const [rootRows] = await db.query(
      `SELECT tb.MaTB, tb.MaTBGoc, tb.NDGui,
              COALESCE(tt.HoTen, nd.TenTK) AS TenNguoiGui,
              nd.Quyen AS QuyenNguoiGui,
              tb.MaLTB, ltb.TenLTB, tb.TieuDe, tb.NoiDung, tb.NgayGui,
              (SELECT TrangThai FROM NhanThongBao ntb WHERE ntb.MaTB = tb.MaTB AND ntb.NDNhan = ? LIMIT 1) AS TrangThai,
              (SELECT COUNT(*) FROM NhanThongBao ntb2 WHERE ntb2.MaTB = tb.MaTB) AS SoNguoiNhan
       FROM ThongBao tb
       INNER JOIN NguoiDung nd ON tb.NDGui = nd.MaND
       ${JOIN_THONG_TIN_CA_NHAN}
       INNER JOIN LoaiThongBao ltb ON tb.MaLTB = ltb.MaLTB
       WHERE tb.MaTB = ?`,
      [maND, rootMaTB]
    );

    if (!rootRows[0]) return null;

    const [replies] = await db.query(
      `SELECT tb.MaTB, tb.MaTBGoc, tb.NDGui,
              COALESCE(tt.HoTen, nd.TenTK) AS TenNguoiGui,
              nd.Quyen AS QuyenNguoiGui,
              tb.MaLTB, tb.TieuDe, tb.NoiDung, tb.NgayGui
       FROM ThongBao tb
       INNER JOIN NguoiDung nd ON tb.NDGui = nd.MaND
       ${JOIN_THONG_TIN_CA_NHAN}
       WHERE tb.MaTBGoc = ?
       ORDER BY tb.NgayGui ASC`,
      [rootMaTB]
    );

    return {
      ...rootRows[0],
      dsPhanHoi: replies,
    };
  },

  // 13. Tìm danh sách người nhận khi có người trả lời thông báo
  async getReplyRecipients(rootMaTB, targetMaTB, senderMaND) {
    const [targetRows] = await db.query(
      `SELECT MaTB, MaTBGoc, NDGui, MaLTB, TieuDe FROM ThongBao WHERE MaTB = ?`,
      [targetMaTB]
    );
    const [rootRows] = await db.query(
      `SELECT MaTB, NDGui, MaLTB, TieuDe FROM ThongBao WHERE MaTB = ?`,
      [rootMaTB]
    );

    if (!rootRows[0] || !targetRows[0]) return { root: null, recipients: [] };
    const root = rootRows[0];
    const target = targetRows[0];

    const recipientSet = new Set();

    if (Number(root.NDGui) !== Number(senderMaND)) {
      recipientSet.add(Number(root.NDGui));
    }

    if (Number(target.NDGui) !== Number(senderMaND)) {
      recipientSet.add(Number(target.NDGui));
    }

    if (recipientSet.size === 0) {
      const [repliers] = await db.query(
        `SELECT DISTINCT NDGui AS MaND FROM ThongBao WHERE MaTBGoc = ? AND NDGui != ?`,
        [rootMaTB, senderMaND]
      );
      repliers.forEach((r) => recipientSet.add(Number(r.MaND)));

      if (recipientSet.size === 0) {
        const [origRecipients] = await db.query(
          `SELECT DISTINCT NDNhan AS MaND FROM NhanThongBao WHERE MaTB = ? AND NDNhan != ?`,
          [rootMaTB, senderMaND]
        );
        origRecipients.forEach((r) => recipientSet.add(Number(r.MaND)));
      }
    }

    return {
      root,
      recipients: Array.from(recipientSet),
    };
  },

  // 14. Đánh dấu đã đọc 1 thông báo (và các phản hồi liên quan trong cùng luồng)
  async markAsRead(maTB, maND) {
    const [rows] = await db.query(
      `SELECT MaTB, MaTBGoc FROM ThongBao WHERE MaTB = ?`,
      [maTB]
    );
    const rootId = rows[0]?.MaTBGoc || maTB;

    await db.query(
      `UPDATE NhanThongBao ntb
       INNER JOIN ThongBao tb ON ntb.MaTB = tb.MaTB
       SET ntb.TrangThai = 'DaDoc'
       WHERE ntb.NDNhan = ?
         AND (tb.MaTB = ? OR tb.MaTB = ? OR tb.MaTBGoc = ?)`,
      [maND, maTB, rootId, rootId]
    );
    return true;
  },

  // 15. Đánh dấu đã đọc tất cả thông báo của người dùng
  async markAllAsRead(maND) {
    const [result] = await db.query(
      `UPDATE NhanThongBao
       SET TrangThai = 'DaDoc'
       WHERE NDNhan = ? AND TrangThai = 'ChuaDoc'`,
      [maND]
    );
    return result.affectedRows;
  },

  // 16. Lấy thông tin 1 thông báo để kiểm tra quyền trước khi xóa
  async getThongBaoById(maTB) {
    const [rows] = await db.query(
      `SELECT MaTB, MaTBGoc, NDGui, MaLTB, TieuDe FROM ThongBao WHERE MaTB = ?`,
      [maTB]
    );
    return rows[0] || null;
  },

  // 17. Xóa thông báo
  async deleteThongBao(maTB) {
    const [result] = await db.query(`DELETE FROM ThongBao WHERE MaTB = ?`, [
      maTB,
    ]);
    return result.affectedRows > 0;
  },
};

module.exports = ThongBaoModel;
````

## File: src/app/models/thongTinCaNhan.model.js
````javascript
// server/src/app/models/thongTinCaNhan.model.js
const db = require('../../database/db');
const {
  encryptAES,
  hashPII,
  normalizePiiValue,
  decryptPiiRow,
  decryptPiiList,
} = require('../../utils/crypto.util');

const prepareWritePayload = (data = {}) => {
  const cleanCCCD = normalizePiiValue(data.CCCD, 'cccd') || null;
  const cleanSDT = normalizePiiValue(data.SDT, 'sdt') || '';
  const cleanEmail = normalizePiiValue(data.Email, 'email') || null;
  const cleanNoiCap = data.NoiCap
    ? String(data.NoiCap).trim()
    : 'Cục Cảnh sát QLHC về TTXH';
  const cleanDiaChi = data.DiaChi ? String(data.DiaChi).trim() : null;

  return {
    HoTen: data.HoTen ? String(data.HoTen).trim() : '',
    GioiTinh: data.GioiTinh || 'Nam',
    NamSinh: data.NamSinh ? Number(data.NamSinh) : null,
    CCCD: cleanCCCD ? encryptAES(cleanCCCD) : null,
    CCCDHash: hashPII(cleanCCCD, 'cccd'),
    NgayCap: data.NgayCap || null,
    NoiCap: cleanNoiCap ? encryptAES(cleanNoiCap) : null,
    SDT: cleanSDT ? encryptAES(cleanSDT) : '',
    SDTHash: hashPII(cleanSDT, 'sdt'),
    Email: cleanEmail ? encryptAES(cleanEmail) : null,
    EmailHash: hashPII(cleanEmail, 'email'),
    DiaChi: cleanDiaChi ? encryptAES(cleanDiaChi) : null,
    NgheNghiep: data.NgheNghiep ? String(data.NgheNghiep).trim() : null,
  };
};

const ThongTinCaNhanModel = {
  // 1. Lấy toàn bộ danh sách thông tin cá nhân (tự giải mã)
  getAll: async () => {
    const sql = `
      SELECT 
        MaTT, MaND, HoTen, GioiTinh, NamSinh,
        CCCD, DATE_FORMAT(NgayCap, '%Y-%m-%d') AS NgayCap, NoiCap,
        SDT, Email, DiaChi, NgheNghiep
      FROM ThongTinCaNhan
      ORDER BY MaTT DESC
    `;
    const [rows] = await db.execute(sql);
    return decryptPiiList(rows);
  },

  // 2. Lấy thông tin cá nhân của 1 người dùng theo MaND (tự giải mã)
  getByMaND: async (maND) => {
    const sql = `
      SELECT 
        MaTT, MaND, HoTen, GioiTinh, NamSinh,
        CCCD, DATE_FORMAT(NgayCap, '%Y-%m-%d') AS NgayCap, NoiCap,
        SDT, Email, DiaChi, NgheNghiep
      FROM ThongTinCaNhan
      WHERE MaND = ?
      LIMIT 1
    `;
    const [rows] = await db.execute(sql, [Number(maND)]);
    return rows[0] ? decryptPiiRow(rows[0]) : null;
  },

  // Bí danh tương thích
  findByMaND: async (maND) => {
    return ThongTinCaNhanModel.getByMaND(maND);
  },

  // 3. Lấy thông tin cá nhân theo danh sách MaND (tự giải mã)
  getByMaNDList: async (maNDIds = []) => {
    if (!maNDIds || maNDIds.length === 0) return [];
    const placeholders = maNDIds.map(() => '?').join(',');
    const sql = `
      SELECT 
        MaTT, MaND, HoTen, GioiTinh, NamSinh,
        CCCD, DATE_FORMAT(NgayCap, '%Y-%m-%d') AS NgayCap, NoiCap,
        SDT, Email, DiaChi, NgheNghiep
      FROM ThongTinCaNhan
      WHERE MaND IN (${placeholders})
    `;
    const [rows] = await db.execute(sql, maNDIds.map(Number));
    return decryptPiiList(rows);
  },

  // 4. Tìm hồ sơ cá nhân chính xác theo Email thông qua Blind Index (phục vụ Quên mật khẩu)
  findByEmail: async (email) => {
    const emailHash = hashPII(email, 'email');
    if (!emailHash) return null;

    const sql = `
      SELECT 
        MaTT, MaND, HoTen, GioiTinh, NamSinh,
        CCCD, DATE_FORMAT(NgayCap, '%Y-%m-%d') AS NgayCap, NoiCap,
        SDT, Email, DiaChi, NgheNghiep
      FROM ThongTinCaNhan
      WHERE EmailHash = ?
      LIMIT 1
    `;
    const [rows] = await db.execute(sql, [emailHash]);
    return rows[0] ? decryptPiiRow(rows[0]) : null;
  },

  // 5. Tìm hồ sơ cá nhân theo Email hoặc SĐT thông qua Blind Index
  findByEmailOrSDT: async (identifier) => {
    const emailHash = hashPII(identifier, 'email');
    const sdtHash = hashPII(identifier, 'sdt');

    const conditions = [];
    const params = [];

    if (emailHash) {
      conditions.push('EmailHash = ?');
      params.push(emailHash);
    }
    if (sdtHash) {
      conditions.push('SDTHash = ?');
      params.push(sdtHash);
    }
    if (conditions.length === 0) return null;

    const sql = `
      SELECT 
        MaTT, MaND, HoTen, GioiTinh, NamSinh,
        CCCD, DATE_FORMAT(NgayCap, '%Y-%m-%d') AS NgayCap, NoiCap,
        SDT, Email, DiaChi, NgheNghiep
      FROM ThongTinCaNhan
      WHERE ${conditions.join(' OR ')}
      LIMIT 1
    `;
    const [rows] = await db.execute(sql, params);
    return rows[0] ? decryptPiiRow(rows[0]) : null;
  },

  // 6. Kiểm tra trùng Email, SĐT, CCCD với người dùng khác bằng Blind Index
  checkDuplicate: async (maND, { Email, SDT, CCCD }) => {
    const emailHash = hashPII(Email, 'email');
    const sdtHash = hashPII(SDT, 'sdt');
    const cccdHash = hashPII(CCCD, 'cccd');

    const conditions = [];
    const params = [Number(maND) || 0];

    if (emailHash) {
      conditions.push('EmailHash = ?');
      params.push(emailHash);
    }
    if (sdtHash) {
      conditions.push('SDTHash = ?');
      params.push(sdtHash);
    }
    if (cccdHash) {
      conditions.push('CCCDHash = ?');
      params.push(cccdHash);
    }

    if (conditions.length === 0) return null;

    const sql = `
      SELECT MaTT, MaND, Email, SDT, CCCD
      FROM ThongTinCaNhan
      WHERE MaND != ?
        AND (${conditions.join(' OR ')})
      LIMIT 1
    `;
    const [rows] = await db.execute(sql, params);
    return rows[0] ? decryptPiiRow(rows[0]) : null;
  },

  // 7. Thêm mới hồ sơ thông tin cá nhân (tự động mã hóa 5 cột + sinh 3 cột Hash)
  create: async (data) => {
    const pii = prepareWritePayload(data);
    const sql = `
      INSERT INTO ThongTinCaNhan (
        MaND, HoTen, GioiTinh, NamSinh,
        CCCD, CCCDHash, NgayCap, NoiCap,
        SDT, SDTHash, Email, EmailHash, DiaChi, NgheNghiep
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;
    const [result] = await db.execute(sql, [
      Number(data.MaND),
      pii.HoTen,
      pii.GioiTinh,
      pii.NamSinh,
      pii.CCCD,
      pii.CCCDHash,
      pii.NgayCap,
      pii.NoiCap,
      pii.SDT,
      pii.SDTHash,
      pii.Email,
      pii.EmailHash,
      pii.DiaChi,
      pii.NgheNghiep,
    ]);
    return result.insertId;
  },

  // 8. Cập nhật hồ sơ theo MaND (không dùng ON DUPLICATE KEY UPDATE để tránh ghi đè nhầm khi trùng Hash)
  upsertByMaND: async (maND, data) => {
    const pii = prepareWritePayload(data);
    const [existing] = await db.execute(
      `SELECT MaTT FROM ThongTinCaNhan WHERE MaND = ? LIMIT 1`,
      [Number(maND)]
    );

    if (existing.length > 0) {
      const [result] = await db.execute(
        `UPDATE ThongTinCaNhan
         SET HoTen = ?, GioiTinh = ?, NamSinh = ?,
             CCCD = ?, CCCDHash = ?,
             NgayCap = ?, NoiCap = ?,
             SDT = ?, SDTHash = ?,
             Email = ?, EmailHash = ?,
             DiaChi = ?, NgheNghiep = ?
         WHERE MaND = ?`,
        [
          pii.HoTen,
          pii.GioiTinh,
          pii.NamSinh,
          pii.CCCD,
          pii.CCCDHash,
          pii.NgayCap,
          pii.NoiCap,
          pii.SDT,
          pii.SDTHash,
          pii.Email,
          pii.EmailHash,
          pii.DiaChi,
          pii.NgheNghiep,
          Number(maND),
        ]
      );
      return result.affectedRows > 0;
    }

    const insertId = await ThongTinCaNhanModel.create({ ...data, MaND: maND });
    return Boolean(insertId);
  },

  // 9. Xóa thông tin cá nhân theo MaND
  deleteByMaND: async (maND) => {
    const sql = `DELETE FROM ThongTinCaNhan WHERE MaND = ?`;
    const [result] = await db.execute(sql, [Number(maND)]);
    return result.affectedRows > 0;
  },
};

module.exports = ThongTinCaNhanModel;
````

## File: src/app/models/thongTinThanhToan.model.js
````javascript
// server/src/app/models/thongTinThanhToan.model.js
const db = require('../../database/db');

let isSchemaChecked = false;

// Tự động bổ sung 3 cột cấu hình PayOS nếu bảng ThongTinThanhToan chưa có
async function ensurePayOSColumns() {
  if (isSchemaChecked) return;
  isSchemaChecked = true;
  const alterQueries = [
    `ALTER TABLE ThongTinThanhToan ADD COLUMN PayosClientId VARCHAR(255) NULL DEFAULT NULL`,
    `ALTER TABLE ThongTinThanhToan ADD COLUMN PayosApiKey VARCHAR(255) NULL DEFAULT NULL`,
    `ALTER TABLE ThongTinThanhToan ADD COLUMN PayosChecksumKey VARCHAR(255) NULL DEFAULT NULL`,
  ];
  for (const sql of alterQueries) {
    try {
      await db.execute(sql);
    } catch {
      // Bỏ qua nếu cột đã tồn tại
    }
  }
}

const ThongTinThanhToanModel = {
  // 1. Lấy tất cả bản ghi thông tin thanh toán (Mặc định lấy bản ghi của Chủ trọ MaTT = 1 lên đầu)
  getAll: async () => {
    await ensurePayOSColumns();
    const [rows] = await db.execute(
      `SELECT MaTT, MaND, TenNganHang, STK, ChuTaiKhoan,
              PayosClientId, PayosApiKey, PayosChecksumKey
       FROM ThongTinThanhToan
       ORDER BY MaTT ASC`
    );
    return rows;
  },

  // 2. Lấy bản ghi thông tin thanh toán chính của hệ thống (của Chủ trọ)
  getPrimary: async () => {
    await ensurePayOSColumns();
    const [rows] = await db.execute(
      `SELECT MaTT, MaND, TenNganHang, STK, ChuTaiKhoan,
              PayosClientId, PayosApiKey, PayosChecksumKey
       FROM ThongTinThanhToan
       ORDER BY MaTT ASC
       LIMIT 1`
    );
    return rows[0] || null;
  },

  // 3. Lấy theo MaND
  getByMaND: async (maND) => {
    await ensurePayOSColumns();
    const [rows] = await db.execute(
      `SELECT MaTT, MaND, TenNganHang, STK, ChuTaiKhoan,
              PayosClientId, PayosApiKey, PayosChecksumKey
       FROM ThongTinThanhToan
       WHERE MaND = ?
       ORDER BY MaTT ASC
       LIMIT 1`,
      [Number(maND)]
    );
    return rows[0] || null;
  },

  // 4. Lấy theo MaTT
  getById: async (maTT) => {
    await ensurePayOSColumns();
    const [rows] = await db.execute(
      `SELECT MaTT, MaND, TenNganHang, STK, ChuTaiKhoan,
              PayosClientId, PayosApiKey, PayosChecksumKey
       FROM ThongTinThanhToan
       WHERE MaTT = ?
       LIMIT 1`,
      [Number(maTT)]
    );
    return rows[0] || null;
  },

  // 5. Thêm mới thông tin thanh toán
  create: async ({
    MaND,
    TenNganHang,
    STK,
    ChuTaiKhoan,
    PayosClientId = null,
    PayosApiKey = null,
    PayosChecksumKey = null,
  }) => {
    await ensurePayOSColumns();
    const [result] = await db.execute(
      `INSERT INTO ThongTinThanhToan 
        (MaND, TenNganHang, STK, ChuTaiKhoan, PayosClientId, PayosApiKey, PayosChecksumKey)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        Number(MaND),
        String(TenNganHang).trim(),
        String(STK).trim(),
        String(ChuTaiKhoan).trim().toUpperCase(),
        PayosClientId ? String(PayosClientId).trim() : null,
        PayosApiKey ? String(PayosApiKey).trim() : null,
        PayosChecksumKey ? String(PayosChecksumKey).trim() : null,
      ]
    );
    return result.insertId;
  },

  // 6. Cập nhật thông tin thanh toán theo MaTT
  update: async (
    maTT,
    {
      TenNganHang,
      STK,
      ChuTaiKhoan,
      PayosClientId,
      PayosApiKey,
      PayosChecksumKey,
    }
  ) => {
    await ensurePayOSColumns();

    const fields = ['TenNganHang = ?', 'STK = ?', 'ChuTaiKhoan = ?'];
    const params = [
      String(TenNganHang).trim(),
      String(STK).trim(),
      String(ChuTaiKhoan).trim().toUpperCase(),
    ];

    if (PayosClientId !== undefined) {
      fields.push('PayosClientId = ?');
      params.push(PayosClientId ? String(PayosClientId).trim() : null);
    }
    if (PayosApiKey !== undefined) {
      fields.push('PayosApiKey = ?');
      params.push(PayosApiKey ? String(PayosApiKey).trim() : null);
    }
    if (PayosChecksumKey !== undefined) {
      fields.push('PayosChecksumKey = ?');
      params.push(PayosChecksumKey ? String(PayosChecksumKey).trim() : null);
    }

    params.push(Number(maTT));

    const [result] = await db.execute(
      `UPDATE ThongTinThanhToan
       SET ${fields.join(', ')}
       WHERE MaTT = ?`,
      params
    );
    return result.affectedRows > 0;
  },
};

module.exports = ThongTinThanhToanModel;
````

## File: src/app/models/tienIch.model.js
````javascript
// server/src/app/models/tienIch.model.js
const db = require('../../database/db');

const TienIchModel = {
  // 1. Lấy danh sách tất cả tiện ích (hoặc tìm kiếm theo từ khóa)
  getAll: async (keyword = '') => {
    let sql = `
      SELECT MaTI, TenTI, MoTa
      FROM TienIch
    `;
    const params = [];

    if (keyword && keyword.trim() !== '') {
      sql += ` WHERE TenTI LIKE ? OR MoTa LIKE ? OR CAST(MaTI AS CHAR) LIKE ?`;
      const searchPattern = `%${keyword.trim()}%`;
      params.push(searchPattern, searchPattern, searchPattern);
    }

    sql += ` ORDER BY MaTI ASC`;
    const [rows] = await db.execute(sql, params);
    return rows;
  },

  // 2. Lấy chi tiết 1 tiện ích theo MaTI
  getById: async (maTI) => {
    const sql = `
      SELECT MaTI, TenTI, MoTa
      FROM TienIch
      WHERE MaTI = ?
      LIMIT 1
    `;
    const [rows] = await db.execute(sql, [maTI]);
    return rows[0] || null;
  },

  // 3. Kiểm tra trùng tên tiện ích (dùng khi Thêm hoặc Sửa)
  getByName: async (tenTI, excludeMaTI = null) => {
    let sql = `
      SELECT MaTI, TenTI, MoTa
      FROM TienIch
      WHERE LOWER(TenTI) = LOWER(?)
    `;
    const params = [tenTI.trim()];

    if (excludeMaTI !== null) {
      sql += ` AND MaTI != ?`;
      params.push(excludeMaTI);
    }

    sql += ` LIMIT 1`;
    const [rows] = await db.execute(sql, params);
    return rows[0] || null;
  },

  // 4. Thêm tiện ích mới
  create: async ({ TenTI, MoTa }) => {
    const sql = `
      INSERT INTO TienIch (TenTI, MoTa)
      VALUES (?, ?)
    `;
    const [result] = await db.execute(sql, [
      TenTI.trim(),
      MoTa ? MoTa.trim() : '',
    ]);
    return result.insertId;
  },

  // 5. Cập nhật tiện ích
  update: async (maTI, { TenTI, MoTa }) => {
    const sql = `
      UPDATE TienIch
      SET TenTI = ?, MoTa = ?
      WHERE MaTI = ?
    `;
    const [result] = await db.execute(sql, [
      TenTI.trim(),
      MoTa ? MoTa.trim() : '',
      maTI,
    ]);
    return result.affectedRows > 0;
  },

  // 6. Xóa tiện ích
  delete: async (maTI) => {
    const sql = `DELETE FROM TienIch WHERE MaTI = ?`;
    const [result] = await db.execute(sql, [maTI]);
    return result.affectedRows > 0;
  },
};

module.exports = TienIchModel;
````

## File: src/app/models/tinDang.model.js
````javascript
// src/models/tinDang.model.js
const db = require('../../database/db');

// Subquery lấy thông tin cá nhân theo từng MaND
const SUBQUERY_THONG_TIN_CA_NHAN = `
  SELECT MaND, MAX(HoTen) AS HoTen, MAX(SDT) AS SDT, MAX(Email) AS Email
  FROM thongtincanhan
  GROUP BY MaND
`;

// Subquery lấy thông tin Chủ trọ (tài khoản có Quyen = 'ChuTro')
const SUBQUERY_CHU_TRO = `
  SELECT 
    nd.MaND,
    COALESCE(tt.HoTen, nd.TenTK) AS TenChuTro,
    tt.SDT AS SDTChuTro
  FROM nguoidung nd
  LEFT JOIN (${SUBQUERY_THONG_TIN_CA_NHAN}) tt ON nd.MaND = tt.MaND
  WHERE nd.Quyen = 'ChuTro'
  ORDER BY nd.MaND ASC
  LIMIT 1
`;

// Chuẩn hóa trạng thái phòng để hiển thị thống nhất trên Trang chủ
function resolveRoomDisplayState(rawTrangThai, dangCoDonCoc) {
  const normalized = String(rawTrangThai || 'Trong').trim().toLowerCase();

  if (['dangthue', 'đang thuê', 'dachothue', 'đã cho thuê'].includes(normalized)) {
    return {
      TrangThaiPhong: 'DangThue',
      NhanTrangThai: 'Đã cho thuê',
      MauTrangThai: 'red',
      CoTheDatCoc: false,
    };
  }

  if (
    ['dadatcoc', 'đã đặt cọc', 'danggiucho', 'đang giữ chỗ'].includes(normalized) ||
    Number(dangCoDonCoc) === 1
  ) {
    return {
      TrangThaiPhong: 'DaDatCoc',
      NhanTrangThai: 'Đang được cọc',
      MauTrangThai: 'orange',
      CoTheDatCoc: false,
    };
  }

  if (['baotri', 'bảo trì', 'đang bảo trì'].includes(normalized)) {
    return {
      TrangThaiPhong: 'BaoTri',
      NhanTrangThai: 'Đang bảo trì',
      MauTrangThai: 'slate',
      CoTheDatCoc: false,
    };
  }

  return {
    TrangThaiPhong: 'Trong',
    NhanTrangThai: 'Còn trống',
    MauTrangThai: 'green',
    CoTheDatCoc: true,
  };
}

// Gắn DanhSachAnh, TienIch và thông tin trạng thái chuẩn hóa vào từng phòng
async function attachRoomDetails(rows = []) {
  if (!rows.length) return [];

  const maPhongIds = [
    ...new Set(rows.map((r) => Number(r.MaPhong)).filter(Boolean)),
  ];

  if (maPhongIds.length === 0) return rows;

  const [allImages] = await db.query(
    `
      SELECT MaAnh, MaPhong, DuongDan, AnhChinh
      FROM anhphong
      WHERE MaPhong IN (?)
      ORDER BY MaPhong ASC, AnhChinh DESC, MaAnh ASC
    `,
    [maPhongIds]
  );

  const [allTienIch] = await db.query(
    `
      SELECT ctti.MaPhong, ti.MaTI, ti.TenTI, ti.MoTa
      FROM chitiettienich ctti
      INNER JOIN tienich ti ON ctti.MaTI = ti.MaTI
      WHERE ctti.MaPhong IN (?)
      ORDER BY ti.MaTI ASC
    `,
    [maPhongIds]
  );

  const imagesByPhong = {};
  for (const img of allImages) {
    const maPhong = Number(img.MaPhong);
    if (!imagesByPhong[maPhong]) imagesByPhong[maPhong] = [];
    if (img.DuongDan && String(img.DuongDan).trim()) {
      imagesByPhong[maPhong].push({
        MaAnh: Number(img.MaAnh),
        MaPhong: maPhong,
        DuongDan: String(img.DuongDan).trim(),
        AnhChinh: Number(img.AnhChinh) === 1 ? 1 : 0,
      });
    }
  }

  const tienIchByPhong = {};
  for (const ti of allTienIch) {
    const maPhong = Number(ti.MaPhong);
    if (!tienIchByPhong[maPhong]) tienIchByPhong[maPhong] = [];
    tienIchByPhong[maPhong].push({
      MaTI: Number(ti.MaTI),
      TenTI: ti.TenTI,
      MoTa: ti.MoTa || null,
    });
  }

  return rows.map((row) => {
    const maPhong = Number(row.MaPhong);
    const anhPhongList = imagesByPhong[maPhong] || [];
    const tienIchPhong = tienIchByPhong[maPhong] || [];
    const mainImgObj =
      anhPhongList.find((item) => Number(item.AnhChinh) === 1) ||
      anhPhongList[0] ||
      null;

    const statusMeta = resolveRoomDisplayState(
      row.TrangThaiPhong,
      row.DangCoDonCoc
    );

    return {
      ...row,
      MaPhong: maPhong,
      MaTin: maPhong, // Giữ tương thích nếu FE vẫn dùng key MaTin
      TieuDe: `Phòng ${row.TenPhong} - ${row.TenKhu}`,
      MoTa: row.MoTaKhu || null,
      DienTich: Number(row.DienTich),
      Gia: Number(row.Gia),
      TrangThai: statusMeta.TrangThaiPhong,
      TrangThaiPhong: statusMeta.TrangThaiPhong,
      NhanTrangThai: statusMeta.NhanTrangThai,
      MauTrangThai: statusMeta.MauTrangThai,
      CoTheDatCoc: statusMeta.CoTheDatCoc,
      AnhDaiDien: mainImgObj ? mainImgObj.DuongDan : row.AnhDaiDien || null,
      DanhSachAnh: anhPhongList,
      AnhPhongList: anhPhongList,
      TienIch: tienIchPhong,
      DanhSachTienIch: tienIchPhong,
    };
  });
}

const BASE_SELECT_PHONG = `
  SELECT 
    p.MaPhong,
    p.TenPhong,
    p.DienTich,
    p.Gia,
    p.TrangThai AS TrangThaiPhong,
    k.MaKhu,
    k.TenKhu,
    k.MoTa AS MoTaKhu,
    k.DiaChi,
    k.MaND AS MaQuanLy,
    COALESCE(tt_ql.HoTen, nd_ql.TenTK) AS TenQuanLy,
    tt_ql.SDT AS SDTQuanLy,
    COALESCE(ct.TenChuTro, COALESCE(tt_ql.HoTen, nd_ql.TenTK)) AS TenChuTro,
    COALESCE(ct.SDTChuTro, tt_ql.SDT) AS SDTChuTro,
    EXISTS (
      SELECT 1
      FROM datphong dp
      WHERE dp.MaPhong = p.MaPhong
        AND dp.TrangThai = 'DaDatCoc'
        AND (dp.ThoiGianHetHanGiu IS NULL OR dp.ThoiGianHetHanGiu >= NOW())
    ) AS DangCoDonCoc,
    (
      SELECT ap.DuongDan
      FROM anhphong ap
      WHERE ap.MaPhong = p.MaPhong
      ORDER BY ap.AnhChinh DESC, ap.MaAnh ASC
      LIMIT 1
    ) AS AnhDaiDien
  FROM phong p
  INNER JOIN khutro k ON p.MaKhu = k.MaKhu
  LEFT JOIN nguoidung nd_ql ON k.MaND = nd_ql.MaND
  LEFT JOIN (${SUBQUERY_THONG_TIN_CA_NHAN}) tt_ql ON nd_ql.MaND = tt_ql.MaND
  LEFT JOIN (${SUBQUERY_CHU_TRO}) ct ON 1 = 1
`;

const TinDangModel = {
  // 1. Lấy TẤT CẢ phòng cho Trang chủ (ưu tiên: Còn trống -> Đang được cọc -> Đã cho thuê -> Bảo trì)
  async getPublicRooms() {
    const sql = `
      ${BASE_SELECT_PHONG}
      ORDER BY
        CASE
          WHEN TRIM(p.TrangThai) = 'Trong' AND NOT EXISTS (
            SELECT 1 FROM datphong dp
            WHERE dp.MaPhong = p.MaPhong
              AND dp.TrangThai = 'DaDatCoc'
              AND (dp.ThoiGianHetHanGiu IS NULL OR dp.ThoiGianHetHanGiu >= NOW())
          ) THEN 1
          WHEN TRIM(p.TrangThai) = 'DaDatCoc' OR EXISTS (
            SELECT 1 FROM datphong dp
            WHERE dp.MaPhong = p.MaPhong
              AND dp.TrangThai = 'DaDatCoc'
              AND (dp.ThoiGianHetHanGiu IS NULL OR dp.ThoiGianHetHanGiu >= NOW())
          ) THEN 2
          WHEN TRIM(p.TrangThai) = 'DangThue' THEN 3
          ELSE 4
        END ASC,
        k.MaKhu ASC,
        p.MaPhong ASC
    `;
    const [rows] = await db.query(sql);
    return attachRoomDetails(rows);
  },

  // 2. Lấy chi tiết 1 phòng theo MaPhong
  async getPublicRoomById(maPhong) {
    const sql = `
      ${BASE_SELECT_PHONG}
      WHERE p.MaPhong = ?
      LIMIT 1
    `;
    const [rows] = await db.query(sql, [Number(maPhong)]);
    if (!rows.length) return null;

    const enrichedRows = await attachRoomDetails(rows);
    return enrichedRows[0] || null;
  },

  // Alias giữ tương thích nếu có file khác vẫn gọi tên hàm cũ
  getPublicTinDang() {
    return this.getPublicRooms();
  },
  getPublicTinDangById(maPhong) {
    return this.getPublicRoomById(maPhong);
  },
};

module.exports = TinDangModel;
````

## File: src/database/db.js
````javascript
// server/src/database/db.js
const mysql = require('mysql2/promise');
const fs = require('fs');
const env = require('../app/config/env.config');

const dbTimezone = env.db.timezone || '+07:00';

const poolConfig = {
  host: env.db.host,
  port: env.db.port,
  user: env.db.user,
  password: env.db.password,
  database: env.db.database,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  timezone: dbTimezone,
  dateStrings: ['DATE', 'TIME'],
};

// Cấu hình SSL kèm file chứng chỉ isrgrootx1.pem cho TiDB Cloud
if (env.db.enableSsl) {
  poolConfig.ssl = {
    minVersion: 'TLSv1.2',
    rejectUnauthorized: true,
    ca: fs.existsSync(env.db.caPath)
      ? fs.readFileSync(env.db.caPath)
      : undefined,
  };
}

const pool = mysql.createPool(poolConfig);

// Ép múi giờ UTC+7 trên từng phiên kết nối TiDB Cloud để CURDATE(), CURTIME(), NOW() luôn đúng giờ VN
pool.on('connection', (connection) => {
  connection.query(`SET time_zone = '${dbTimezone}'`, (err) => {
    if (err) {
      console.error('❌ Không thể thiết lập time_zone cho TiDB Cloud:', err.message);
    }
  });
});

// Kiểm tra kết nối và múi giờ ngay khi chạy Server
(async () => {
  try {
    const connection = await pool.getConnection();
    const [rows] = await connection.query(
      `SELECT @@session.time_zone AS tz, NOW() AS nowTime`
    );
    console.log(
      `✅ Đã kết nối TiDB Cloud thành công! (Database: ${env.db.database} | TZ: ${rows[0].tz} | Giờ DB: ${rows[0].nowTime})`
    );
    connection.release();
  } catch (error) {
    console.error('❌ Lỗi kết nối TiDB Cloud:', error.message);
  }
})();

module.exports = pool;
````

## File: src/database/qltro_tidb.sql
````sql
-- phpMyAdmin SQL Dump
-- version 5.2.3
-- https://www.phpmyadmin.net/
--
-- Máy chủ: 127.0.0.1:3306
-- Thời gian đã tạo: Th12 02, 2026 lúc 02:40 AM
-- Phiên bản máy phục vụ: 8.4.7
-- Phiên bản PHP: 8.3.28

SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
START TRANSACTION;
SET time_zone = "+00:00";


/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;

--
-- Cơ sở dữ liệu: `qltro`
--

-- --------------------------------------------------------

--
-- Cấu trúc bảng cho bảng `anhphong`
--

DROP TABLE IF EXISTS `anhphong`;
CREATE TABLE IF NOT EXISTS `anhphong` (
  `MaAnh` int UNSIGNED NOT NULL AUTO_INCREMENT,
  `MaPhong` int UNSIGNED NOT NULL,
  `DuongDan` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `AnhChinh` tinyint(1) NOT NULL DEFAULT '0',
  PRIMARY KEY (`MaAnh`),
  KEY `idx_anhphong_maphong` (`MaPhong`)
) ENGINE=InnoDB AUTO_INCREMENT=210002 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Đang đổ dữ liệu cho bảng `anhphong`
--

INSERT INTO `anhphong` (`MaAnh`, `MaPhong`, `DuongDan`, `AnhChinh`) VALUES
(180002, 1, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676390/xomtro/phong/ljmtuia7w02i8fv4eg5w.jpg', 0),
(180003, 1, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676389/xomtro/phong/ihgzpbeic35tztfdzmkm.jpg', 1),
(180004, 1, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676390/xomtro/phong/khqhgqbtxgscdxxvfcw8.jpg', 0),
(180005, 1, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676389/xomtro/phong/uzzym5lxvp4yawnxhdu0.jpg', 0),
(180006, 2, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676411/xomtro/phong/prdhbmickgpgxt2uudpd.jpg', 0),
(180007, 2, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676411/xomtro/phong/gdvvpkptitfwpw06me69.jpg', 1),
(180008, 2, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676411/xomtro/phong/j3adyrvnisci5oysrvoi.jpg', 0),
(180009, 2, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676411/xomtro/phong/ukbarrgujfuyiqwjzufq.jpg', 0),
(180010, 2, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676411/xomtro/phong/cmnviqvlmbptultrowns.jpg', 0),
(180011, 3, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676429/xomtro/phong/hhklhbdqur2xhwtydlez.jpg', 1),
(180012, 3, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676429/xomtro/phong/rglrjq2orbz0p8qxbfke.jpg', 0),
(180013, 3, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676429/xomtro/phong/wvu2a5izvxrq6azjmslw.jpg', 0),
(180014, 3, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676429/xomtro/phong/kk4xnwvv49gw0qivtjbr.jpg', 0),
(180015, 4, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676456/xomtro/phong/doctfbp2ncffo51hcbjj.jpg', 0),
(180016, 4, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676456/xomtro/phong/kbbvolasoh4uh9epeetp.jpg', 0),
(180017, 4, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676456/xomtro/phong/p16n9e5q31npikmfd6vv.jpg', 1),
(180018, 4, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676456/xomtro/phong/rielnhiulw5bladxkms1.jpg', 0),
(180019, 5, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676483/xomtro/phong/kjmfmtndshgp6fhaziug.jpg', 1),
(180020, 5, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676482/xomtro/phong/ahwrz1y0po70on8kcwyd.jpg', 0),
(180021, 5, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676483/xomtro/phong/ckuz0s9passvn0wllrgu.jpg', 0),
(180022, 5, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676482/xomtro/phong/lrt5jqf3b6jlavwasya4.jpg', 0),
(180023, 5, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676482/xomtro/phong/nzbgjyeu6o09liny5ux1.jpg', 0),
(180024, 6, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676531/xomtro/phong/zbbkm4cleeitnidrapeq.jpg', 1),
(180025, 6, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676530/xomtro/phong/aoya4k9acz2elczykspa.jpg', 0),
(180026, 6, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676531/xomtro/phong/wuoqg6fgqs2xxbimqiji.jpg', 0),
(180027, 7, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676550/xomtro/phong/pe7uplv71cgaxqrbquly.jpg', 1),
(180028, 7, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676550/xomtro/phong/jm9onv5h2v2lhnl50w8i.jpg', 0),
(180029, 8, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676564/xomtro/phong/n15ulojcxscjj1r9sknu.webp', 1),
(180030, 8, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676564/xomtro/phong/kbh3feuvi0evamokcqy7.webp', 0),
(180031, 8, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676564/xomtro/phong/kbdvjoeb3lq0xiez84ss.webp', 0),
(180032, 9, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676596/xomtro/phong/uqshzsntkecpgch3bhzq.webp', 1),
(180033, 10, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676640/xomtro/phong/botloyytdzsh314dkhjn.webp', 0),
(180034, 10, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676640/xomtro/phong/ui8obeosibrcmx8gayas.webp', 1),
(180035, 11, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676660/xomtro/phong/cyemzb1faw5fpsb4dkip.webp', 1),
(180036, 11, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676660/xomtro/phong/cgnfwlxitsglf7ar00cv.webp', 0),
(180037, 12, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676683/xomtro/phong/rok87qiknwwabgi7tvwa.jpg', 1),
(180038, 12, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676683/xomtro/phong/jusquzmzzhoqutjzgb0j.jpg', 0),
(180039, 12, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676683/xomtro/phong/mccpberhmiarh9t8z9ex.jpg', 0),
(180040, 12, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676683/xomtro/phong/mb0lkncmerwgamnikd3e.jpg', 0),
(180041, 13, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676705/xomtro/phong/nzly1wtfipjwlctiwqcb.jpg', 1),
(180042, 13, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676705/xomtro/phong/wsjstae3bkjaawou61vh.jpg', 0),
(180043, 13, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676705/xomtro/phong/ladlbprzjkk7vey1irhn.jpg', 0),
(180044, 14, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676728/xomtro/phong/wy3rulwb4hihhecdff0t.jpg', 1),
(180045, 14, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676728/xomtro/phong/efso7x4rgxlhyfwki7rq.jpg', 0),
(180046, 14, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676728/xomtro/phong/w1eivat7uqpcxjk35th6.jpg', 0),
(180047, 15, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676754/xomtro/phong/f4fqm9caatrdzghjvx4t.jpg', 1),
(180048, 15, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676754/xomtro/phong/ccqhxu76iwbo0nnzhwwm.jpg', 0),
(180049, 15, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676754/xomtro/phong/gexkxcj5tii2damqhuxr.jpg', 0),
(180050, 16, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676773/xomtro/phong/ot8qb6de8dj68nnct01q.jpg', 1),
(180051, 16, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676774/xomtro/phong/mlm7cmglxceodwvhmkwp.jpg', 0),
(180052, 16, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676774/xomtro/phong/zxmy8dr3tceyem1cf2e6.jpg', 0),
(180053, 16, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676775/xomtro/phong/sy8hwn0rimo0hsh8uv3w.jpg', 0),
(180054, 17, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676799/xomtro/phong/qhvpaqxeas7fdevxez10.jpg', 1),
(180055, 17, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676798/xomtro/phong/jbjhzuikfg8pum9esry4.jpg', 0),
(180056, 17, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676798/xomtro/phong/yuxqkh3uexidduxjfnrd.jpg', 0),
(180057, 18, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676841/xomtro/phong/vr9im4bf6abfmdpkn1ux.jpg', 1),
(180058, 18, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676841/xomtro/phong/wwmeuene40vf15zrgyii.jpg', 0),
(180059, 18, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676842/xomtro/phong/wcnsnerayokkx5fjesrv.jpg', 0),
(180060, 18, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676842/xomtro/phong/r5mkhgy0cqu3feckklp4.jpg', 0),
(180061, 18, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676843/xomtro/phong/l2djo2vwx87dk2udkzlh.jpg', 0),
(180062, 19, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676882/xomtro/phong/tktdv5s3ysehazrjfdks.jpg', 0),
(180063, 19, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676882/xomtro/phong/yj4vvpkalcf42lno8kdv.jpg', 1),
(180064, 19, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676882/xomtro/phong/vzzg2fqlpethahojo3wf.jpg', 0),
(180065, 19, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676882/xomtro/phong/vguh3afqk1oc5k4yy6ce.jpg', 0),
(180066, 20, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676980/xomtro/phong/hssnmvlnha0nkmyjvwuc.jpg', 0),
(180067, 20, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676980/xomtro/phong/tj7cjxmsip83v1q5t0m8.jpg', 1),
(180068, 20, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676980/xomtro/phong/qomyt5fbnbr88ywwpe4y.jpg', 0),
(180069, 21, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676998/xomtro/phong/s6bvnsr93ixmcyojresg.jpg', 1),
(180070, 21, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676998/xomtro/phong/nmmf5hxf62uxdvetk5uz.jpg', 0),
(180071, 21, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676998/xomtro/phong/c7trh5aahbnypdcaarwa.jpg', 0),
(180072, 22, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794677027/xomtro/phong/rdmyudeuas2wucapkn4s.jpg', 0),
(180073, 22, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794677027/xomtro/phong/ynviccc8nldw8fn3pcfu.jpg', 1),
(180074, 22, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794677027/xomtro/phong/gfztroevimlhn6obhlom.jpg', 0),
(180075, 22, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794677027/xomtro/phong/au7caudok4z4eb2xcbvu.jpg', 0),
(180076, 23, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794677045/xomtro/phong/ganhx6dyc9hdn6gxoygr.jpg', 0),
(180077, 23, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794677045/xomtro/phong/ucmnkt98lv11vbxtff8l.jpg', 0),
(180078, 23, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794677045/xomtro/phong/p7zmzs4fe9glyiixwvxe.jpg', 1),
(180079, 25, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794677068/xomtro/phong/vydcpm3xb4jb3jdfpq2q.webp', 0),
(180080, 25, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794677068/xomtro/phong/kx9j7vsecc8ucspm1sl5.webp', 0),
(180081, 25, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794677068/xomtro/phong/nj0bqknwkculsxldpv2a.webp', 1),
(180082, 25, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794677068/xomtro/phong/sugcbats37mgj2b54ime.webp', 0),
(180083, 24, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794677093/xomtro/phong/doysc8b0ov0hu25jtgoh.jpg', 0),
(180084, 24, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794677093/xomtro/phong/cdxkk90jxn9mbgnw7zy4.jpg', 1),
(180085, 24, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794677093/xomtro/phong/s3igffqlhrikabqxgmy1.jpg', 0),
(180086, 24, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794677093/xomtro/phong/gtmqgej9pa3xbhkwpmbz.jpg', 0),
(180087, 26, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794677115/xomtro/phong/zi37o2ufu5jss0topkdt.jpg', 0),
(180088, 26, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794677115/xomtro/phong/ecouj4kfybrenp47bfq7.jpg', 0),
(180089, 26, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794677115/xomtro/phong/vwrjdddfgmjgkbmxc7ml.jpg', 0),
(180090, 26, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794677115/xomtro/phong/rk1khnmcydroj3xvykbq.jpg', 1),
(180091, 28, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794677135/xomtro/phong/drbm5zspsz9vjkkeysic.jpg', 0),
(180092, 28, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794677136/xomtro/phong/buuwa5dubusssxwhfz6p.jpg', 0),
(180093, 28, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794677137/xomtro/phong/gnpu1a2h6u6ssg0jj23g.jpg', 1),
(180094, 28, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794677137/xomtro/phong/iskwidyyac2kghly5hif.jpg', 0),
(180095, 29, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794677166/xomtro/phong/ib0xprehcecifwr4lryp.jpg', 1),
(180096, 29, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794677166/xomtro/phong/jgyasdjylim6roo3gwlw.jpg', 0),
(180097, 29, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794677166/xomtro/phong/r8xldpeocyqzmkonqdq1.jpg', 0),
(180098, 29, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794677166/xomtro/phong/j4u5xzwrrg1yc0rjwlxo.jpg', 0),
(180099, 29, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794677167/xomtro/phong/smtnmc4hlhube4afg8i7.jpg', 0),
(180100, 27, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794677187/xomtro/phong/vpjerm7mbla0tnnfebek.jpg', 0),
(180101, 27, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794677187/xomtro/phong/fy0wkrtsjk6htday4frf.jpg', 1),
(180102, 27, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794677188/xomtro/phong/npsqyx4rpqarhvdyrdis.jpg', 0),
(180103, 30, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794677221/xomtro/phong/eovjmah1idrkt1bcpyso.jpg', 0),
(180104, 30, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794677221/xomtro/phong/ijtmc36whwi2550w5ypf.jpg', 0),
(180105, 30, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794677221/xomtro/phong/h11kkbdyizco3rticn78.jpg', 1),
(180106, 30, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794677221/xomtro/phong/inzy0jcyrvgyznlsl2lo.jpg', 0),
(180107, 30, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794677221/xomtro/phong/gwbznkv3caoiwqouw6ib.jpg', 0);

-- --------------------------------------------------------

--
-- Cấu trúc bảng cho bảng `chisodiennuoc`
--

DROP TABLE IF EXISTS `chisodiennuoc`;
CREATE TABLE IF NOT EXISTS `chisodiennuoc` (
  `MaCS` int UNSIGNED NOT NULL AUTO_INCREMENT,
  `MaPhong` int UNSIGNED NOT NULL,
  `SoDienCu` int UNSIGNED NOT NULL DEFAULT '0',
  `SoDienMoi` int UNSIGNED NOT NULL DEFAULT '0',
  `SoNuocCu` int UNSIGNED NOT NULL DEFAULT '0',
  `SoNuocMoi` int UNSIGNED NOT NULL DEFAULT '0',
  `NgayGhi` date NOT NULL,
  PRIMARY KEY (`MaCS`),
  KEY `idx_csdn_maphong` (`MaPhong`)
) ENGINE=InnoDB AUTO_INCREMENT=120002 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Đang đổ dữ liệu cho bảng `chisodiennuoc`
--

INSERT INTO `chisodiennuoc` (`MaCS`, `MaPhong`, `SoDienCu`, `SoDienMoi`, `SoNuocCu`, `SoNuocMoi`, `NgayGhi`) VALUES
(1, 1, 1200, 1260, 80, 84, '2026-09-28'),
(2, 2, 1450, 1530, 95, 101, '2026-09-28'),
(3, 3, 980, 1080, 60, 68, '2026-09-28'),
(4, 4, 620, 670, 40, 43, '2026-09-28'),
(5, 5, 810, 885, 52, 57, '2026-09-28'),
(6, 6, 1100, 1190, 70, 77, '2026-09-28'),
(7, 7, 540, 590, 35, 38, '2026-09-28'),
(8, 8, 760, 840, 48, 54, '2026-09-28'),
(9, 11, 1320, 1370, 88, 91, '2026-09-28'),
(10, 12, 1510, 1585, 102, 107, '2026-09-28'),
(11, 13, 890, 980, 64, 71, '2026-09-28'),
(12, 14, 430, 475, 29, 32, '2026-09-28'),
(13, 15, 670, 740, 44, 49, '2026-09-28'),
(14, 16, 920, 1010, 61, 67, '2026-09-28'),
(15, 17, 380, 425, 25, 28, '2026-09-28'),
(16, 18, 510, 575, 34, 39, '2026-09-28'),
(17, 20, 640, 735, 42, 50, '2026-09-28'),
(18, 21, 1600, 1660, 110, 114, '2026-09-28'),
(19, 22, 870, 945, 58, 63, '2026-09-28'),
(20, 23, 950, 1045, 66, 73, '2026-09-28'),
(21, 24, 410, 460, 27, 30, '2026-09-28'),
(22, 25, 720, 790, 49, 54, '2026-09-28'),
(23, 26, 830, 915, 55, 61, '2026-09-28'),
(24, 27, 350, 395, 22, 25, '2026-09-28'),
(25, 28, 610, 695, 41, 47, '2026-09-28'),
(26, 1, 1260, 1325, 84, 88, '2026-10-18'),
(27, 2, 1530, 1615, 101, 107, '2026-10-18'),
(28, 3, 1080, 1190, 68, 77, '2026-10-18'),
(29, 4, 670, 670, 43, 43, '2026-10-18'),
(30, 5, 885, 960, 57, 62, '2026-10-18'),
(31, 11, 1370, 1425, 91, 95, '2026-10-18'),
(32, 12, 1585, 1660, 107, 112, '2026-10-18'),
(33, 13, 980, 1075, 71, 79, '2026-10-18'),
(34, 14, 475, 520, 32, 35, '2026-10-18'),
(35, 15, 740, 815, 49, 54, '2026-10-18'),
(36, 21, 1660, 1720, 114, 118, '2026-10-18'),
(37, 22, 945, 1020, 63, 68, '2026-10-18'),
(38, 23, 1045, 1145, 73, 81, '2026-10-18'),
(39, 24, 460, 510, 30, 33, '2026-10-18'),
(40, 25, 790, 865, 54, 59, '2026-10-18'),
(30002, 1, 1325, 1326, 88, 89, '2026-11-10'),
(30003, 2, 1615, 1615, 107, 107, '2026-11-10'),
(30004, 3, 1190, 1190, 77, 77, '2026-11-10'),
(30005, 4, 720, 720, 46, 46, '2026-11-10'),
(30006, 5, 960, 960, 62, 62, '2026-11-10'),
(30007, 6, 1190, 1190, 77, 77, '2026-11-10'),
(30008, 7, 590, 590, 38, 38, '2026-11-10'),
(30009, 8, 840, 840, 54, 54, '2026-11-10'),
(60002, 11, 1425, 1426, 95, 96, '2026-11-14'),
(60003, 12, 1660, 1661, 112, 112, '2026-11-14'),
(60004, 13, 1075, 1075, 79, 80, '2026-11-14'),
(60005, 14, 520, 521, 35, 36, '2026-11-14'),
(60006, 15, 815, 817, 54, 55, '2026-11-14'),
(60007, 16, 1010, 1100, 67, 69, '2026-11-14'),
(60008, 17, 425, 500, 28, 29, '2026-11-14'),
(60009, 18, 575, 580, 39, 42, '2026-11-14'),
(60010, 19, 0, 0, 0, 0, '2026-11-14'),
(60011, 20, 735, 736, 50, 52, '2026-11-14'),
(60012, 21, 1720, 1721, 118, 118, '2026-11-14'),
(60013, 22, 1020, 1050, 68, 69, '2026-11-14'),
(60014, 23, 1145, 1150, 81, 86, '2026-11-14'),
(60015, 24, 510, 520, 33, 35, '2026-11-14'),
(60016, 25, 865, 873, 59, 60, '2026-11-14'),
(60017, 26, 915, 916, 61, 62, '2026-11-14'),
(60018, 27, 395, 398, 25, 30, '2026-11-14'),
(60019, 28, 695, 700, 47, 50, '2026-11-14'),
(60020, 29, 0, 22, 0, 2, '2026-11-14'),
(60021, 30, 0, 5, 0, 1, '2026-11-14'),
(60022, 9, 0, 0, 0, 0, '2026-11-14'),
(60024, 10, 0, 0, 0, 0, '2026-11-14'),
(90002, 6, 1190, 1200, 77, 79, '2026-10-01'),
(90003, 7, 590, 700, 38, 39, '2026-10-01'),
(90004, 8, 840, 940, 54, 59, '2026-10-01'),
(90005, 9, 0, 0, 0, 0, '2026-10-01'),
(90006, 10, 0, 0, 0, 0, '2026-10-01'),
(90007, 26, 916, 920, 62, 68, '2026-10-01'),
(90008, 27, 398, 399, 30, 60, '2026-10-01'),
(90009, 28, 700, 705, 50, 54, '2026-10-01'),
(90010, 29, 22, 22, 2, 5, '2026-10-01'),
(90011, 30, 5, 10, 1, 9, '2026-10-01'),
(90012, 16, 1100, 1200, 69, 70, '2026-10-01'),
(90013, 17, 500, 800, 29, 35, '2026-10-01'),
(90014, 18, 580, 600, 42, 60, '2026-10-01'),
(90015, 19, 0, 0, 0, 0, '2026-10-01'),
(90016, 20, 736, 786, 52, 63, '2026-10-01');

-- --------------------------------------------------------

--
-- Cấu trúc bảng cho bảng `chitiethopdongthue`
--

DROP TABLE IF EXISTS `chitiethopdongthue`;
CREATE TABLE IF NOT EXISTS `chitiethopdongthue` (
  `MaND` int UNSIGNED NOT NULL,
  `MaHDT` int UNSIGNED NOT NULL,
  `NgayDi` date DEFAULT NULL,
  `NgayVao` date NOT NULL,
  `VaiTro` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'ThanhVien' COMMENT 'DaiDien, ThanhVien',
  `TamTru` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'ChuaDangKy' COMMENT 'DaDangKy, ChuaDangKy, DangCho',
  `HinhThucTamTru` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'TuLam, ChuTroLamGiup',
  `NgayBDTamTru` date DEFAULT NULL,
  `NgayKTTamTru` date DEFAULT NULL,
  PRIMARY KEY (`MaND`,`MaHDT`),
  KEY `idx_cthdt_mahdt` (`MaHDT`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Đang đổ dữ liệu cho bảng `chitiethopdongthue`
--

INSERT INTO `chitiethopdongthue` (`MaND`, `MaHDT`, `NgayDi`, `NgayVao`, `VaiTro`, `TamTru`, `HinhThucTamTru`, `NgayBDTamTru`, `NgayKTTamTru`) VALUES
(5, 1, NULL, '2025-01-05', 'DaiDien', 'DaChuyenTiep', 'ChuTroLamGiup', '2025-01-06', '2026-01-05'),
(5, 6, NULL, '2025-01-05', 'DaiDien', 'DaDangKy', 'ChuTroLamGiup', '2026-01-05', '2027-01-06'),
(6, 2, NULL, '2025-02-01', 'DaiDien', 'DaChuyenTiep', 'TuLam', '2025-02-03', '2026-02-01'),
(6, 7, NULL, '2025-02-01', 'DaiDien', 'DaGiaHan', 'TuLam', '2026-02-02', '2027-02-02'),
(7, 2, NULL, '2025-02-01', 'ThanhVien', 'DaChuyenTiep', 'ChuTroLamGiup', '2025-02-05', '2026-02-01'),
(7, 7, NULL, '2025-02-01', 'ThanhVien', 'HetHan', 'ChuTroLamGiup', '2025-02-05', '2026-02-01'),
(8, 8, NULL, '2026-01-10', 'DaiDien', 'DaDangKy', 'ChuTroLamGiup', '2026-01-09', '2027-01-10'),
(9, 8, NULL, '2026-01-10', 'ThanhVien', 'DaDangKy', 'TuLam', '2026-01-16', '2027-01-10'),
(10, 8, NULL, '2026-10-05', 'ThanhVien', 'ChuaDangKy', NULL, NULL, NULL),
(11, 9, NULL, '2026-11-10', 'DaiDien', 'HetHan', 'TuLam', '2025-11-15', '2026-11-15'),
(12, 10, NULL, '2026-02-15', 'DaiDien', 'DaGiaHan', 'ChuTroLamGiup', '2026-08-15', '2027-02-15'),
(13, 10, NULL, '2026-02-15', 'ThanhVien', 'DaGiaHan', 'ChuTroLamGiup', '2026-08-17', '2027-02-15'),
(14, 11, NULL, '2026-03-01', 'DaiDien', 'DaDangKy', 'TuLam', '2026-02-28', '2027-03-01'),
(15, 11, NULL, '2026-03-01', 'ThanhVien', 'DaDangKy', 'ChuTroLamGiup', '2026-03-08', '2027-03-01'),
(16, 11, NULL, '2026-10-08', 'ThanhVien', 'DangCho', 'ChuTroLamGiup', NULL, NULL),
(17, 12, NULL, '2026-03-10', 'DaiDien', 'DaDangKy', 'ChuTroLamGiup', '2026-03-12', '2027-03-10'),
(18, 13, NULL, '2026-04-01', 'DaiDien', 'DaDangKy', 'TuLam', '2026-04-05', '2027-04-01'),
(19, 13, NULL, '2026-04-01', 'ThanhVien', 'HetHan', 'TuLam', '2026-04-03', '2026-10-03'),
(20, 13, '2026-09-15', '2026-04-01', 'ThanhVien', 'DaHuyTamTru', 'ChuTroLamGiup', '2026-04-06', '2027-04-01'),
(21, 31, '2026-09-01', '2025-09-01', 'DaiDien', 'DaHuyTamTru', 'TuLam', '2025-09-04', '2026-09-01'),
(22, 32, '2026-10-01', '2025-10-01', 'DaiDien', 'DaHuyTamTru', 'ChuTroLamGiup', '2025-10-03', '2026-10-01'),
(23, 32, '2026-10-01', '2025-10-01', 'ThanhVien', 'DaHuyTamTru', 'ChuTroLamGiup', '2025-10-07', '2026-10-01'),
(24, 3, NULL, '2025-01-10', 'DaiDien', 'DaChuyenTiep', 'ChuTroLamGiup', '2025-01-12', '2026-01-10'),
(24, 14, NULL, '2025-01-10', 'DaiDien', 'DaGiaHan', 'ChuTroLamGiup', '2026-01-10', '2027-01-11'),
(25, 4, NULL, '2025-03-01', 'DaiDien', 'DaChuyenTiep', 'TuLam', '2025-03-03', '2026-03-01'),
(25, 15, NULL, '2025-03-01', 'DaiDien', 'DaGiaHan', 'TuLam', '2026-03-01', '2027-03-02'),
(26, 4, NULL, '2025-03-01', 'ThanhVien', 'DaChuyenTiep', 'ChuTroLamGiup', '2025-03-05', '2026-03-01'),
(26, 15, NULL, '2025-03-01', 'ThanhVien', 'HetHan', 'ChuTroLamGiup', '2025-03-05', '2026-03-01'),
(27, 16, NULL, '2026-01-15', 'DaiDien', 'DaDangKy', 'ChuTroLamGiup', '2026-01-14', '2027-01-15'),
(28, 16, NULL, '2026-01-15', 'ThanhVien', 'DaDangKy', 'ChuTroLamGiup', '2026-01-21', '2027-01-15'),
(29, 16, NULL, '2026-10-02', 'ThanhVien', 'ChuaDangKy', NULL, NULL, NULL),
(29, 35, NULL, '2026-11-29', 'ThanhVien', 'ChuaDangKy', NULL, NULL, NULL),
(30, 17, NULL, '2026-02-01', 'DaiDien', 'DaDangKy', 'TuLam', '2026-02-09', '2027-02-01'),
(31, 18, NULL, '2026-02-20', 'DaiDien', 'DaDangKy', 'ChuTroLamGiup', '2026-02-22', '2027-02-20'),
(32, 18, NULL, '2026-02-20', 'ThanhVien', 'DaGiaHan', 'TuLam', '2026-08-20', '2027-02-20'),
(33, 19, NULL, '2026-03-05', 'DaiDien', 'DaDangKy', 'ChuTroLamGiup', '2026-03-04', '2027-03-05'),
(34, 19, NULL, '2026-03-05', 'ThanhVien', 'DaDangKy', 'TuLam', '2026-03-14', '2027-03-05'),
(35, 19, '2026-08-31', '2026-03-05', 'ThanhVien', 'DaHuyTamTru', 'TuLam', '2026-03-10', '2027-03-05'),
(36, 20, NULL, '2026-04-01', 'DaiDien', 'HetHan', 'ChuTroLamGiup', '2026-04-02', '2026-10-02'),
(37, 21, NULL, '2026-04-10', 'DaiDien', 'DaDangKy', 'ChuTroLamGiup', '2026-04-12', '2027-04-10'),
(38, 21, NULL, '2026-10-10', 'ThanhVien', 'DangCho', 'TuLam', NULL, NULL),
(39, 33, '2026-08-01', '2025-08-01', 'DaiDien', 'DaHuyTamTru', 'ChuTroLamGiup', '2025-08-03', '2026-08-01'),
(40, 33, '2026-08-01', '2025-08-01', 'ThanhVien', 'DaHuyTamTru', 'TuLam', '2025-08-06', '2026-08-01'),
(41, 22, NULL, '2026-05-01', 'DaiDien', 'DaDangKy', 'TuLam', '2026-05-04', '2027-05-01'),
(42, 22, NULL, '2026-05-01', 'ThanhVien', 'DaDangKy', 'ChuTroLamGiup', '2026-05-11', '2027-05-01'),
(43, 22, NULL, '2026-05-01', 'ThanhVien', 'DaGiaHan', 'ChuTroLamGiup', '2026-11-01', '2027-05-01'),
(44, 5, NULL, '2025-02-01', 'DaiDien', 'DaChuyenTiep', 'ChuTroLamGiup', '2025-02-03', '2026-02-01'),
(44, 23, NULL, '2025-02-01', 'DaiDien', 'DaGiaHan', 'ChuTroLamGiup', '2026-02-01', '2027-02-02'),
(45, 24, NULL, '2026-01-01', 'DaiDien', 'DaGiaHan', 'ChuTroLamGiup', '2026-07-01', '2027-01-01'),
(46, 24, NULL, '2026-01-01', 'ThanhVien', 'DaGiaHan', 'TuLam', '2026-07-03', '2027-01-01'),
(47, 25, NULL, '2026-02-01', 'DaiDien', 'DaDangKy', 'ChuTroLamGiup', '2026-02-05', '2027-02-01'),
(48, 25, NULL, '2026-02-01', 'ThanhVien', 'HetHan', 'TuLam', '2026-02-06', '2026-08-06'),
(49, 25, NULL, '2026-10-12', 'ThanhVien', 'ChuaDangKy', NULL, NULL, NULL),
(50, 26, NULL, '2026-03-01', 'DaiDien', 'DaDangKy', 'TuLam', '2026-02-27', '2027-03-01'),
(51, 27, NULL, '2026-03-15', 'DaiDien', 'DaDangKy', 'ChuTroLamGiup', '2026-03-20', '2027-03-15'),
(52, 27, NULL, '2026-03-15', 'ThanhVien', 'HetHan', 'ChuTroLamGiup', '2026-03-18', '2026-09-18'),
(53, 28, NULL, '2026-04-01', 'DaiDien', 'DaDangKy', 'ChuTroLamGiup', '2026-04-03', '2027-04-01'),
(54, 28, NULL, '2026-04-01', 'ThanhVien', 'DaDangKy', 'TuLam', '2026-04-12', '2027-04-01'),
(55, 28, '2026-09-20', '2026-04-01', 'ThanhVien', 'DaHuyTamTru', 'ChuTroLamGiup', '2026-04-08', '2027-04-01'),
(56, 29, NULL, '2026-05-01', 'DaiDien', 'DaDangKy', 'ChuTroLamGiup', '2026-05-04', '2027-05-01'),
(57, 30, NULL, '2026-05-10', 'DaiDien', 'DaDangKy', 'ChuTroLamGiup', '2026-05-13', '2027-05-10'),
(58, 30, NULL, '2026-05-10', 'ThanhVien', 'DaDangKy', 'TuLam', '2026-05-19', '2027-05-10'),
(59, 30, NULL, '2026-10-14', 'ThanhVien', 'ChuaDangKy', NULL, NULL, NULL),
(60, 34, '2026-08-30', '2025-08-30', 'DaiDien', 'DaHuyTamTru', 'TuLam', '2025-09-02', '2026-08-30'),
(61, 35, '2026-10-04', '2026-11-29', 'DaiDien', 'DaHuyTamTru', 'ChuTroLamGiup', '2025-11-03', '2026-11-20'),
(62, 35, '2026-10-04', '2026-11-29', 'ThanhVien', 'DaHuyTamTru', 'ChuTroLamGiup', '2025-11-05', '2026-11-20');

-- --------------------------------------------------------

--
-- Cấu trúc bảng cho bảng `chitietphidichvu`
--

DROP TABLE IF EXISTS `chitietphidichvu`;
CREATE TABLE IF NOT EXISTS `chitietphidichvu` (
  `MaHDT` int UNSIGNED NOT NULL COMMENT 'Khóa ngoại trỏ về HopDongThue',
  `MaDV` int NOT NULL COMMENT 'Khóa ngoại trỏ về PhiDichVu',
  `SoLuong` int NOT NULL DEFAULT '1' COMMENT 'Số lượng sử dụng (VD: số xe máy, số gói)',
  PRIMARY KEY (`MaHDT`,`MaDV`),
  KEY `fk_2` (`MaDV`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Đang đổ dữ liệu cho bảng `chitietphidichvu`
--

INSERT INTO `chitietphidichvu` (`MaHDT`, `MaDV`, `SoLuong`) VALUES
(1, 1, 1),
(1, 3, 1),
(1, 4, 1),
(2, 1, 1),
(2, 2, 1),
(2, 3, 1),
(2, 4, 2),
(3, 1, 1),
(3, 3, 1),
(3, 4, 1),
(4, 1, 1),
(4, 2, 1),
(4, 3, 1),
(4, 4, 2),
(5, 1, 1),
(5, 2, 1),
(5, 3, 1),
(5, 4, 1),
(6, 1, 1),
(6, 3, 1),
(6, 4, 1),
(7, 1, 1),
(7, 2, 1),
(7, 3, 1),
(7, 4, 2),
(8, 1, 1),
(8, 2, 1),
(8, 3, 1),
(8, 4, 3),
(10, 1, 1),
(10, 2, 1),
(10, 3, 1),
(10, 4, 2),
(11, 1, 1),
(11, 2, 1),
(11, 3, 1),
(11, 4, 2),
(12, 1, 1),
(12, 2, 1),
(12, 3, 1),
(12, 4, 1),
(13, 1, 1),
(13, 3, 1),
(13, 4, 2),
(14, 1, 1),
(14, 3, 1),
(14, 4, 1),
(15, 1, 1),
(15, 2, 1),
(15, 3, 1),
(15, 4, 2),
(16, 1, 1),
(16, 2, 1),
(16, 3, 1),
(16, 4, 2),
(17, 1, 1),
(17, 3, 1),
(17, 4, 1),
(18, 1, 1),
(18, 2, 1),
(18, 3, 1),
(18, 4, 2),
(19, 1, 1),
(19, 3, 1),
(19, 4, 2),
(20, 1, 1),
(20, 2, 1),
(20, 3, 1),
(21, 1, 1),
(21, 2, 1),
(21, 3, 1),
(21, 4, 2),
(22, 1, 1),
(22, 2, 1),
(22, 3, 1),
(22, 4, 3),
(23, 1, 1),
(23, 2, 1),
(23, 3, 1),
(23, 4, 1),
(24, 1, 1),
(24, 3, 1),
(24, 4, 2),
(25, 1, 1),
(25, 2, 1),
(25, 3, 1),
(25, 4, 3),
(26, 1, 1),
(26, 3, 1),
(26, 4, 1),
(27, 1, 1),
(27, 2, 1),
(27, 3, 1),
(27, 4, 2),
(28, 1, 1),
(28, 2, 1),
(28, 3, 1),
(28, 4, 2),
(29, 1, 1),
(29, 3, 1),
(29, 4, 1),
(30, 1, 1),
(30, 2, 1),
(30, 3, 1),
(30, 4, 2),
(31, 1, 1),
(31, 3, 1),
(31, 4, 1),
(32, 1, 1),
(32, 2, 1),
(32, 3, 1),
(32, 4, 2),
(33, 1, 1),
(33, 2, 1),
(33, 3, 1),
(33, 4, 1),
(34, 1, 1),
(34, 3, 1),
(34, 4, 1),
(35, 1, 1),
(35, 2, 1),
(35, 3, 1),
(35, 4, 2);

-- --------------------------------------------------------

--
-- Cấu trúc bảng cho bảng `chitiettienich`
--

DROP TABLE IF EXISTS `chitiettienich`;
CREATE TABLE IF NOT EXISTS `chitiettienich` (
  `MaPhong` int UNSIGNED NOT NULL,
  `MaTI` int UNSIGNED NOT NULL,
  PRIMARY KEY (`MaPhong`,`MaTI`),
  KEY `idx_ctti_mati` (`MaTI`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Đang đổ dữ liệu cho bảng `chitiettienich`
--

INSERT INTO `chitiettienich` (`MaPhong`, `MaTI`) VALUES
(1, 1),
(2, 1),
(3, 1),
(4, 1),
(5, 1),
(6, 1),
(7, 1),
(8, 1),
(9, 1),
(10, 1),
(11, 1),
(12, 1),
(13, 1),
(14, 1),
(15, 1),
(16, 1),
(17, 1),
(18, 1),
(19, 1),
(20, 1),
(21, 1),
(22, 1),
(23, 1),
(24, 1),
(25, 1),
(26, 1),
(27, 1),
(28, 1),
(29, 1),
(30, 1),
(1, 2),
(2, 2),
(3, 2),
(5, 2),
(6, 2),
(7, 2),
(8, 2),
(9, 2),
(10, 2),
(12, 2),
(13, 2),
(15, 2),
(16, 2),
(18, 2),
(20, 2),
(21, 2),
(22, 2),
(23, 2),
(24, 2),
(25, 2),
(26, 2),
(27, 2),
(28, 2),
(29, 2),
(30, 2),
(3, 3),
(4, 3),
(6, 3),
(13, 3),
(16, 3),
(22, 3),
(23, 3),
(26, 3),
(28, 3),
(29, 3),
(1, 4),
(2, 4),
(3, 4),
(4, 4),
(5, 4),
(6, 4),
(7, 4),
(8, 4),
(9, 4),
(10, 4),
(11, 4),
(12, 4),
(13, 4),
(14, 4),
(15, 4),
(16, 4),
(17, 4),
(18, 4),
(19, 4),
(20, 4),
(21, 4),
(22, 4),
(23, 4),
(24, 4),
(25, 4),
(26, 4),
(27, 4),
(28, 4),
(29, 4),
(30, 4),
(2, 5),
(3, 5),
(5, 5),
(6, 5),
(8, 5),
(12, 5),
(13, 5),
(15, 5),
(16, 5),
(18, 5),
(19, 5),
(20, 5),
(23, 5),
(25, 5),
(26, 5),
(28, 5),
(1, 6),
(2, 6),
(3, 6),
(4, 6),
(5, 6),
(6, 6),
(7, 6),
(8, 6),
(9, 6),
(10, 6),
(11, 6),
(12, 6),
(13, 6),
(14, 6),
(15, 6),
(16, 6),
(17, 6),
(18, 6),
(19, 6),
(20, 6),
(21, 6),
(22, 6),
(23, 6),
(24, 6),
(25, 6),
(26, 6),
(27, 6),
(28, 6),
(29, 6),
(30, 6),
(1, 7),
(2, 7),
(3, 7),
(4, 7),
(5, 7),
(6, 7),
(7, 7),
(8, 7),
(9, 7),
(10, 7),
(11, 7),
(12, 7),
(13, 7),
(14, 7),
(15, 7),
(16, 7),
(17, 7),
(18, 7),
(19, 7),
(20, 7),
(21, 7),
(22, 7),
(23, 7),
(24, 7),
(25, 7),
(26, 7),
(27, 7),
(28, 7),
(29, 7),
(30, 7);

-- --------------------------------------------------------

--
-- Cấu trúc bảng cho bảng `datphong`
--

DROP TABLE IF EXISTS `datphong`;
CREATE TABLE IF NOT EXISTS `datphong` (
  `MaDP` int UNSIGNED NOT NULL AUTO_INCREMENT,
  `MaTraCuu` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'Mã biên lai đặt cọc công khai gửi qua Email (VD: DC20261124001)',
  `TokenTraCuu` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'Token bảo mật gắn vào link xem/in hóa đơn cho khách không đăng nhập',
  `MaPhong` int UNSIGNED NOT NULL COMMENT 'Khóa ngoại nối thẳng tới phòng trọ (1 lượt đặt chỉ thuộc 1 phòng)',
  `HoTenKhach` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `SDT` varchar(15) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `Email` varchar(150) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'Email nhận hóa đơn xác nhận đặt cọc và hoàn tiền',
  `NgayHenXem` datetime NOT NULL COMMENT 'Ngày giờ khách hẹn đến xem phòng',
  `GhiChu` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `SoTienCoc` decimal(15,2) NOT NULL COMMENT 'Số tiền đặt cọc giữ phòng',
  `OrderCode` bigint UNSIGNED NOT NULL COMMENT 'Mã đơn hàng duy nhất đối soát với PayOS',
  `ThoiGianTao` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `ThoiGianHetHanQR` datetime NOT NULL COMMENT 'Hạn quét mã QR (+15 phút)',
  `ThoiGianThanhToan` datetime DEFAULT NULL COMMENT 'Thời điểm PayOS báo nhận tiền thành công',
  `ThoiGianHetHanGiu` datetime DEFAULT NULL COMMENT 'Hạn giữ chỗ (+24h hoặc +48h sau khi thanh toán)',
  `TrangThai` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'ChoThanhToan' COMMENT 'ChoThanhToan, DaDatCoc, DaHoanCoc_ChotThue, DaHoanCoc_KhongThue, QuaHanMatCoc, TrungLapCanHoan, DaHuy',
  `PhuongThucHoan` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'TienMat, ChuyenKhoan',
  `SoTienHoan` decimal(15,2) NOT NULL DEFAULT '0.00' COMMENT 'Số tiền thực tế đã hoàn cho khách',
  `ThoiGianHoanCoc` datetime DEFAULT NULL,
  `GhiChuHoanCoc` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `NguoiXuLy` int UNSIGNED DEFAULT NULL COMMENT 'MaND của Chủ trọ hoặc Quản lý cơ sở xác nhận hoàn cọc',
  PRIMARY KEY (`MaDP`),
  UNIQUE KEY `uk_datphong_matracuu` (`MaTraCuu`),
  UNIQUE KEY `uk_datphong_ordercode` (`OrderCode`),
  KEY `idx_datphong_maphong` (`MaPhong`),
  KEY `idx_datphong_sdt` (`SDT`),
  KEY `idx_datphong_trangthai` (`TrangThai`),
  KEY `idx_datphong_nguoixuly` (`NguoiXuLy`)
) ENGINE=InnoDB AUTO_INCREMENT=150001 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Đang đổ dữ liệu cho bảng `datphong`
--

INSERT INTO `datphong` (`MaDP`, `MaTraCuu`, `TokenTraCuu`, `MaPhong`, `HoTenKhach`, `SDT`, `Email`, `NgayHenXem`, `GhiChu`, `SoTienCoc`, `OrderCode`, `ThoiGianTao`, `ThoiGianHetHanQR`, `ThoiGianThanhToan`, `ThoiGianHetHanGiu`, `TrangThai`, `PhuongThucHoan`, `SoTienHoan`, `ThoiGianHoanCoc`, `GhiChuHoanCoc`, `NguoiXuLy`) VALUES
(1, 'DC20260327001', '1f8a9c4b2d7e6051a3c9e8b4d2f0a111', 8, 'Lâm Thị Kim Ngân', '0912000019', 'kimngan.lam01@gmail.com', '2026-03-28 16:00:00', 'Ghé xem phòng cùng bạn', 300000.00, 260327090001, '2026-03-27 09:00:00', '2026-03-27 09:15:00', '2026-03-27 09:04:18', '2026-03-29 09:04:18', 'DaHoanCoc_ChotThue', 'TienMat', 300000.00, '2026-03-28 16:40:00', 'Hoàn tiền mặt 300k và lập hợp đồng', 2),
(2, 'DC20261014002', '2e7b8d5c3a6f7142b4d0f9c5e3a1b222', 9, 'Nguyễn Thảo Nhi', '0938445566', 'thaonhi.nguyen@gmail.com', '2026-10-15 17:30:00', 'Xem phòng sau giờ làm', 250000.00, 261014141002, '2026-10-14 14:10:00', '2026-10-14 14:25:00', '2026-10-14 14:13:05', '2026-10-16 14:13:05', 'DaHoanCoc_KhongThue', 'ChuyenKhoan', 250000.00, '2026-10-15 18:05:00', 'Khách không thuê, đã hoàn 100% qua MB Bank', 2),
(3, 'DC20261110003', '3d6c7e6d4b5a8233c5e1a0d6f4b2c333', 9, 'Võ Hoàng Long', '0977112299', 'hoanglong.vo@gmail.com', '2026-11-11 10:00:00', 'Xem phòng buổi sáng', 200000.00, 261110200003, '2026-11-10 20:00:00', '2026-11-10 20:15:00', NULL, NULL, 'DaHuy', NULL, 0.00, NULL, 'Tự động hủy do quá 15 phút chưa thanh toán', NULL),
(4, 'DC20261115004', '4c5d6f7e5c4b9324d6f2b1e7a5c3d444', 19, 'Trương Quốc Việt', '0908776655', 'quocviet.truong@gmail.com', '2026-11-16 14:00:00', 'Xem phòng & bãi gửi xe', 200000.00, 261115110004, '2026-11-15 11:00:00', '2026-11-15 11:15:00', '2026-11-15 11:02:45', '2026-11-17 11:02:45', 'QuaHanMatCoc', NULL, 0.00, NULL, 'Quá 48 giờ khách không đến xem phòng', NULL),
(5, 'DC20261124005', '5b4e5a8f6d3c0415e7a3c2f8b6d4e555', 19, 'Phạm Minh Anh', '0356889900', 'minhanh.pham@gmail.com', '2026-11-25 15:00:00', 'Xem phòng cho 2 bạn nữ', 150000.00, 261124082005, '2026-11-24 08:20:00', '2026-11-24 08:35:00', NULL, NULL, 'DaHuy', NULL, 0.00, NULL, 'Tự động hủy do quá 15 phút chưa thanh toán', NULL),
(6, 'DC20261124006', '6a3f4b907e2d1506f8b4d3a9c7e5f666', 29, 'Đặng Hữu Phúc', '0909334455', 'huuphuc.dang@gmail.com', '2026-11-25 18:00:00', 'Chiều mai tan học ghé xem phòng', 300000.00, 261124074506, '2026-11-24 07:40:00', '2026-11-24 07:55:00', '2026-11-24 07:45:00', '2026-11-26 07:45:00', 'QuaHanMatCoc', NULL, 0.00, NULL, 'Quá thời hạn giữ chỗ mà khách không đến xem phòng', NULL),
(7, 'DC20261124007', '792a3c018f1e2697a9c5e4b0d8f6a777', 29, 'Bùi Khánh Linh', '0944556677', 'khanhlinh.bui@gmail.com', '2026-11-25 17:00:00', 'Chuyển cọc giữ phòng P.309', 250000.00, 261124074507, '2026-11-24 07:41:00', '2026-11-24 07:56:00', '2026-11-24 07:45:04', NULL, 'DaHoanCoc_KhongThue', 'TienMat', 250000.00, '2026-11-30 10:14:14', 'Đã hoàn 100% tiền cọc do giao dịch trùng lặp', 1),
(8, 'DC20261123008', '881b2d12900f3788b0d6f5c1e9a7b888', 10, 'Huỳnh Tấn Lộc', '0918223344', 'tanloc.huynh@gmail.com', '2026-11-25 09:30:00', 'Đặt cọc giữ chỗ P.110', 500000.00, 261123101508, '2026-11-23 10:10:00', '2026-11-23 10:25:00', '2026-11-23 10:15:22', '2026-11-25 18:00:00', 'QuaHanMatCoc', NULL, 0.00, NULL, 'Quá thời hạn giữ chỗ mà khách không đến xem phòng', NULL),
(30001, 'DC202611247386', '32214cbee47e6ceb54d8f0a3a46b7f01b668d34008fa49449db17829ec4abbff', 19, 'Phạm Văn Nhật Nguyên', '0383193967', 'phamvannhatnguyen@gmail.com', '2026-11-30 22:00:00', NULL, 500000.00, 955255862605, '2026-11-24 13:06:26', '2026-11-24 13:21:26', NULL, NULL, 'DaHuy', NULL, 0.00, NULL, 'Tự động hủy do quá 15 phút chưa thanh toán', NULL),
(30002, 'DC202611242798', 'd41d30b5685e34bee817213e5d5a31ae209ca665f1e04db328cfb1d93878ba6f', 19, 'Phạm Văn Nhật Nguyên', '0383193967', 'phamvannhatnguyen@gmail.com', '2026-11-30 22:00:00', NULL, 500000.00, 955256007008, '2026-11-24 13:06:40', '2026-11-24 13:21:40', NULL, NULL, 'DaHuy', NULL, 0.00, NULL, 'Tự động hủy do quá 15 phút chưa thanh toán', NULL),
(30003, 'DC202611243939', 'a27591d7d69238909f06838a39de3c2941484c4743603799eba40fbfc146e040', 19, 'Phạm Văn Nhật Nguyên', '0383193967', 'phamvannhatnguyen@gmail.com', '2026-11-30 22:00:00', NULL, 500000.00, 955257480570, '2026-11-24 13:09:08', '2026-11-24 13:24:08', NULL, NULL, 'DaHuy', NULL, 0.00, NULL, 'Tự động hủy do quá 15 phút chưa thanh toán', NULL),
(30004, 'DC202611246959', 'f6e9d3295247db7dd50282558436cc720ff0574a822069e1c692ba09e33d01ec', 19, 'Phạm Văn Nhật Nguyên', '0383193967', 'phamvannhatnguyen@gmail.com', '2026-11-30 22:00:00', NULL, 500000.00, 955262352281, '2026-11-24 13:17:15', '2026-11-24 13:32:15', NULL, NULL, 'DaHuy', NULL, 0.00, NULL, 'Tự động hủy do quá 15 phút chưa thanh toán', NULL),
(60001, 'DC202611244899', '18b226ee016299384d5ba7cb3b9680a15d5c002493d3a31119bb927e6d6f7eb6', 19, 'Nhật Nguyên Phạm Văn', '0973902041', 'phamvannhatnguyen@gmail.com', '2026-11-30 20:00:00', NULL, 500000.00, 955284132238, '2026-11-24 13:53:33', '2026-11-24 14:08:33', NULL, NULL, 'DaHuy', NULL, 0.00, NULL, 'Tự động hủy do quá 15 phút chưa hoàn tất thanh toán', NULL),
(90001, 'DC202611254280', 'c793b7e505c33c2763d66e1a1f9c0d3042da59497f5cdb4194888363e9ea513c', 9, 'Phạm Văn Nhật Nguyên', '0383193961', 'phamvannhatnguyen@gmail.com', '2026-11-26 09:00:00', NULL, 220000.00, 955749488125, '2026-11-25 02:49:08', '2026-11-25 03:04:08', NULL, NULL, 'DaHuy', NULL, 0.00, NULL, 'Tự động hủy do quá 15 phút chưa hoàn tất thanh toán', NULL),
(90002, 'DC202611259513', '07f5732dce3b4ca64782ab308d24110ae08016c04095848a929c72fff5011bcd', 19, 'Phạm Văn Nhật Nguyên', '0383193961', 'phamvannhanguyen@gmail.com', '2026-11-26 09:00:00', NULL, 250000.00, 955753214376, '2026-11-25 02:55:21', '2026-11-25 03:10:21', NULL, NULL, 'DaHuy', NULL, 0.00, NULL, 'Tự động hủy do quá 15 phút chưa hoàn tất thanh toán', NULL),
(120002, 'DC202611276217', '764242c8605cc3f34a481c0231f839db1cb8a690005819315eca428adc61df7d', 9, 'Phạm Văn Nhật Nguyên', '0383193962', 'phamvannhatnguyen@gmail.com', '2026-12-01 09:30:00', NULL, 2000.00, 957513087167, '2026-11-27 10:48:29', '2026-11-27 11:03:29', NULL, NULL, 'DaHuy', NULL, 0.00, NULL, 'Tự động hủy do quá 15 phút chưa hoàn tất thanh toán', NULL),
(120003, 'DC202611275346', '252c67ad84d3c463079965a34ba7b89e61ef58ce47df6a7a454b2aa15a7ee125', 9, 'Phạm Văn Nhật Nguyên', '0383193061', 'phamvannhatnguyen@gmail.com', '2026-12-01 09:30:00', NULL, 2000.00, 957513618270, '2026-11-27 10:49:22', '2026-11-27 11:04:22', '2026-11-27 10:49:44', '2026-11-29 10:49:44', 'DaHoanCoc_ChotThue', 'TienMat', 2000.00, '2026-11-27 11:19:41', 'Hoàn 100% cọc giữ chỗ (2.000đ) và lập hợp đồng thuê phòng P.109', 2),
(120004, 'DC202611275248', '3cd1157a393c05a27e4d7042f99174664590916e76c93cbb3d5a41177fc0dbf7', 19, 'Phạm Nhật Vượng', '0338319361', 'phamvannhatnguyen@gmail.com', '2026-12-02 10:00:00', NULL, 2000.00, 957536178368, '2026-11-27 11:26:58', '2026-11-27 11:41:58', '2026-11-27 11:27:25', '2026-11-29 11:27:25', 'DaHoanCoc_KhongThue', 'TienMat', 2000.00, '2026-11-27 11:53:01', 'Khách xem phòng không thuê, đã hoàn 100% cọc giữ chỗ (2.000đ)', 3),
(120005, 'DC202611275737', '6bb96335b96bcf042e3dc17392b12c2d1a7e4fa1775b0d4753047b842617f8f0', 19, 'Phạm Văn Nhật Nguyên', '0383163971', 'phamvannhantguyen@gmail.com', '2026-11-29 14:00:00', NULL, 2000.00, 957552341565, '2026-11-27 11:53:55', '2026-11-27 12:08:55', '2026-11-27 11:54:18', '2026-11-29 11:54:18', 'DaHoanCoc_KhongThue', 'TienMat', 2000.00, '2026-11-27 12:25:05', 'Khách xem phòng không thuê, đã hoàn 100% cọc giữ chỗ (2.000đ)', 3),
(120006, 'DC202611279170', '122c26ea28f7c8f9c05c21fb6bcd53929cac2950901934d33cf31eb380ad0dfa', 19, 'Phạm Văn Nhật Nguyên', '0383198961', 'phamvannhatnguyen@gmail.com', '2026-11-30 11:00:00', NULL, 2000.00, 957571498974, '2026-11-27 12:25:50', '2026-11-27 12:40:50', '2026-11-27 12:26:13', '2026-11-29 12:26:13', 'DaHoanCoc_KhongThue', 'TienMat', 2000.00, '2026-11-27 12:44:54', 'Khách xem phòng không thuê, đã hoàn 100% cọc giữ chỗ (2.000đ)', 3),
(120007, 'DC202611276490', '3ec163cdd868fb9431eaae3364c075a628049459406f52c0a1ee090f51b68a98', 29, 'Phạm Văn Nhật Nguyên', '0938319361', 'phamvannhanguyen@gmail.com', '2026-11-28 09:00:00', NULL, 1000.00, 957576351393, '2026-11-27 12:33:56', '2026-11-27 12:48:56', NULL, NULL, 'DaHuy', NULL, 0.00, NULL, 'Tự động hủy do quá 15 phút chưa hoàn tất thanh toán', NULL),
(120008, 'DC202611272619', 'd7e01668aceabbe8ccedf29b7af18db5bc93b81425b0d83ac4d2a546458d4738', 19, 'Phạm Văn Nhật Nguyên', '0383198861', 'phamvannhatnguyen@gmail.com', '2026-11-27 14:00:00', NULL, 2000.00, 957584094502, '2026-11-27 12:46:50', '2026-11-27 13:01:50', '2026-11-27 12:47:13', '2026-11-29 12:47:13', 'DaHoanCoc_KhongThue', 'TienMat', 2000.00, '2026-11-27 12:52:50', 'Khách xem phòng không thuê, đã hoàn 100% cọc giữ chỗ (2.000đ)', 3),
(120009, 'DC202611279904', 'f7fe6afecd3aeb2dd36251650805380bd6fa83de5cea9c9528e0df02004555b2', 19, 'Phạm Văn Nhật Nguyên', '0383196761', 'phamvannhatnguyen@gmail.com', '2026-11-28 09:00:00', NULL, 2000.00, 957588377503, '2026-11-27 12:53:57', '2026-11-27 13:08:57', '2026-11-27 12:54:21', '2026-11-29 12:54:21', 'DaHoanCoc_ChotThue', 'TienMat', 2000.00, '2026-11-28 10:34:05', 'Hoàn 100% cọc giữ chỗ (2.000đ) và lập hợp đồng thuê phòng P.209', 3),
(120010, 'DC202611286452', '6be9d86c681129ea35ebde5416b9c1fc3b9dab7ccfe0ccbaab2b6ac88df4c5ca', 29, 'Ngọc Phan', '0932154685', 'ptbngoc04122002@gmail.com', '2026-11-29 09:00:00', NULL, 1000.00, 958340643749, '2026-11-28 09:47:44', '2026-11-28 10:02:44', NULL, NULL, 'DaHuy', NULL, 0.00, NULL, 'Tự động hủy do quá 15 phút chưa hoàn tất thanh toán', NULL),
(120011, 'DC202611282893', '63b60516926a2646cd231aa67bff1eaa75cca6e0d80f1cfea480a5c6daa7ca65', 29, 'Phạm Văn Nhật Nguyên', '0383196661', 'phamvannhatnguyen@gmail.com', '2026-12-02 09:30:00', NULL, 330000.00, 958367973347, '2026-11-28 10:33:17', '2026-11-28 10:48:17', NULL, NULL, 'DaHuy', NULL, 0.00, NULL, 'Tự động hủy do quá 15 phút chưa hoàn tất thanh toán', NULL),
(120012, 'DC202611308242', 'dee78e2ebddf0a530a2ca72469eadf8557b20e6b5e5a9935ce8a420669833708', 9, 'Phạm Văn Nhật Nguyên', '0383196361', 'phamvannhanguyen@gmail.com', '2026-12-01 09:00:00', NULL, 330000.00, 960078654959, '2026-11-30 10:04:25', '2026-11-30 10:19:25', NULL, NULL, 'DaHuy', NULL, 0.00, NULL, 'Tự động hủy do quá 15 phút chưa hoàn tất thanh toán', NULL),
(120013, 'DC202611307516', '37897fee8b4b394258587543e6db246a7d2cc06f171af26ffb35705d405473fe', 10, 'Nhật Nguyên Phạm Văn', '0383199361', 'phamvannhatnguyen@gmail.com', '2026-12-01 10:00:00', NULL, 345000.00, 960079306901, '2026-11-30 10:05:30', '2026-11-30 10:20:30', '2026-11-30 10:06:03', '2026-12-02 10:06:03', 'DaDatCoc', NULL, 0.00, NULL, NULL, NULL),
(120014, 'DC202611308062', 'f5247e152d6c7a27a134185a0ecd10bdb0753e91f4871bf98cb3f0b209cd3480', 9, 'A b', '0381232222', 'ntquynhdu@gmail.com', '2026-12-01 09:00:00', NULL, 330000.00, 960098546617, '2026-11-30 10:37:34', '2026-11-30 10:52:34', NULL, NULL, 'DaHuy', NULL, 0.00, NULL, 'Tự động hủy do quá 15 phút chưa hoàn tất thanh toán', NULL);

-- --------------------------------------------------------

--
-- Cấu trúc bảng cho bảng `giadiennuoc`
--

DROP TABLE IF EXISTS `giadiennuoc`;
CREATE TABLE IF NOT EXISTS `giadiennuoc` (
  `MaGia` int UNSIGNED NOT NULL AUTO_INCREMENT,
  `GiaDien` decimal(12,2) NOT NULL DEFAULT '0.00',
  `GiaNuoc` decimal(12,2) NOT NULL DEFAULT '0.00',
  `NgayApDung` date NOT NULL,
  PRIMARY KEY (`MaGia`)
) ENGINE=InnoDB AUTO_INCREMENT=30002 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Đang đổ dữ liệu cho bảng `giadiennuoc`
--

INSERT INTO `giadiennuoc` (`MaGia`, `GiaDien`, `GiaNuoc`, `NgayApDung`) VALUES
(1, 3500.00, 15000.00, '2025-01-01'),
(2, 3800.00, 18000.00, '2026-08-01');

-- --------------------------------------------------------

--
-- Cấu trúc bảng cho bảng `hoadon`
--

DROP TABLE IF EXISTS `hoadon`;
CREATE TABLE IF NOT EXISTS `hoadon` (
  `MaHD` int UNSIGNED NOT NULL AUTO_INCREMENT,
  `MaCS` int UNSIGNED NOT NULL,
  `MaPhong` int UNSIGNED NOT NULL,
  `MaGia` int UNSIGNED NOT NULL,
  `TienPhong` decimal(12,2) NOT NULL DEFAULT '0.00',
  `TienDien` decimal(12,2) NOT NULL DEFAULT '0.00',
  `TienNuoc` decimal(12,2) NOT NULL DEFAULT '0.00',
  `TienPhuPhi` decimal(12,2) NOT NULL DEFAULT '0.00',
  `TienPhatSinh` decimal(12,2) NOT NULL DEFAULT '0.00',
  `TongTien` decimal(12,2) NOT NULL DEFAULT '0.00',
  `TienDaTra` decimal(12,2) NOT NULL DEFAULT '0.00',
  `NgayTinh` date NOT NULL,
  PRIMARY KEY (`MaHD`),
  KEY `idx_hoadon_macs` (`MaCS`),
  KEY `idx_hoadon_maphong` (`MaPhong`),
  KEY `idx_hoadon_magia` (`MaGia`)
) ENGINE=InnoDB AUTO_INCREMENT=120002 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Đang đổ dữ liệu cho bảng `hoadon`
--

INSERT INTO `hoadon` (`MaHD`, `MaCS`, `MaPhong`, `MaGia`, `TienPhong`, `TienDien`, `TienNuoc`, `TienPhuPhi`, `TienPhatSinh`, `TongTien`, `TienDaTra`, `NgayTinh`) VALUES
(1, 1, 1, 2, 2200000.00, 228000.00, 72000.00, 180000.00, 0.00, 2680000.00, 2680000.00, '2026-09-29'),
(2, 2, 2, 2, 2300000.00, 304000.00, 108000.00, 220000.00, 0.00, 2932000.00, 2932000.00, '2026-09-29'),
(3, 3, 3, 2, 2500000.00, 380000.00, 144000.00, 220000.00, 50000.00, 3294000.00, 3294000.00, '2026-09-29'),
(4, 4, 4, 2, 2000000.00, 190000.00, 54000.00, 180000.00, 0.00, 2424000.00, 2424000.00, '2026-09-29'),
(5, 5, 5, 2, 2300000.00, 285000.00, 90000.00, 220000.00, 120000.00, 3015000.00, 2000000.00, '2026-09-29'),
(6, 6, 6, 2, 2500000.00, 342000.00, 126000.00, 220000.00, 0.00, 3188000.00, 3188000.00, '2026-09-29'),
(7, 7, 7, 2, 2200000.00, 190000.00, 54000.00, 180000.00, 0.00, 2624000.00, 2624000.00, '2026-09-29'),
(8, 8, 8, 2, 2300000.00, 304000.00, 108000.00, 220000.00, 0.00, 2932000.00, 1500000.00, '2026-09-29'),
(9, 9, 11, 2, 1900000.00, 190000.00, 54000.00, 180000.00, 0.00, 2324000.00, 2324000.00, '2026-09-29'),
(10, 10, 12, 2, 2100000.00, 285000.00, 90000.00, 220000.00, 0.00, 2695000.00, 2695000.00, '2026-09-29'),
(11, 11, 13, 2, 2300000.00, 342000.00, 126000.00, 220000.00, 80000.00, 3068000.00, 3068000.00, '2026-09-29'),
(12, 12, 14, 2, 1900000.00, 171000.00, 54000.00, 180000.00, 0.00, 2305000.00, 2305000.00, '2026-09-29'),
(13, 13, 15, 2, 2200000.00, 266000.00, 90000.00, 220000.00, 0.00, 2776000.00, 1776000.00, '2026-09-29'),
(14, 14, 16, 2, 2400000.00, 342000.00, 108000.00, 220000.00, 0.00, 3070000.00, 3070000.00, '2026-09-29'),
(15, 15, 17, 2, 2000000.00, 171000.00, 54000.00, 180000.00, 0.00, 2405000.00, 0.00, '2026-09-29'),
(16, 16, 18, 2, 2200000.00, 247000.00, 90000.00, 220000.00, 150000.00, 2907000.00, 2907000.00, '2026-09-29'),
(17, 17, 20, 2, 2300000.00, 361000.00, 144000.00, 220000.00, 0.00, 3025000.00, 3025000.00, '2026-09-29'),
(18, 18, 21, 2, 2300000.00, 228000.00, 72000.00, 180000.00, 0.00, 2780000.00, 2780000.00, '2026-09-29'),
(19, 19, 22, 2, 2400000.00, 285000.00, 90000.00, 220000.00, 0.00, 2995000.00, 2995000.00, '2026-09-29'),
(20, 20, 23, 2, 2500000.00, 361000.00, 126000.00, 220000.00, 100000.00, 3307000.00, 2307000.00, '2026-09-29'),
(21, 21, 24, 2, 2100000.00, 190000.00, 54000.00, 180000.00, 0.00, 2524000.00, 2524000.00, '2026-09-29'),
(22, 22, 25, 2, 2300000.00, 266000.00, 90000.00, 220000.00, 0.00, 2876000.00, 2876000.00, '2026-09-29'),
(23, 23, 26, 2, 2500000.00, 323000.00, 108000.00, 220000.00, 0.00, 3151000.00, 3151000.00, '2026-09-29'),
(24, 24, 27, 2, 2200000.00, 171000.00, 54000.00, 180000.00, 0.00, 2605000.00, 0.00, '2026-09-29'),
(25, 25, 28, 2, 2400000.00, 323000.00, 108000.00, 220000.00, 0.00, 3051000.00, 3051000.00, '2026-09-29'),
(26, 26, 1, 2, 2200000.00, 247000.00, 72000.00, 180000.00, 0.00, 2699000.00, 2699000.00, '2026-10-18'),
(27, 27, 2, 2, 2300000.00, 323000.00, 108000.00, 220000.00, 0.00, 2951000.00, 0.00, '2026-10-18'),
(28, 28, 3, 2, 2500000.00, 418000.00, 162000.00, 220000.00, 0.00, 3300000.00, 0.00, '2026-10-18'),
(29, 31, 11, 2, 1900000.00, 209000.00, 72000.00, 180000.00, 0.00, 2361000.00, 2361000.00, '2026-10-18'),
(30, 32, 12, 2, 2100000.00, 285000.00, 90000.00, 220000.00, 0.00, 2695000.00, 1500000.00, '2026-10-18'),
(31, 33, 13, 2, 2300000.00, 361000.00, 144000.00, 220000.00, 0.00, 3025000.00, 0.00, '2026-10-18'),
(32, 36, 21, 2, 2300000.00, 228000.00, 72000.00, 180000.00, 0.00, 2780000.00, 2780000.00, '2026-10-18'),
(33, 37, 22, 2, 2400000.00, 285000.00, 90000.00, 220000.00, 0.00, 2995000.00, 0.00, '2026-10-18'),
(34, 38, 23, 2, 2500000.00, 380000.00, 144000.00, 220000.00, 0.00, 3244000.00, 0.00, '2026-10-18'),
(30003, 30, 5, 2, 2300000.00, 285000.00, 90000.00, 480000.00, 0.00, 3155000.00, 0.00, '2026-11-10'),
(30004, 30002, 1, 2, 2250000.00, 3800.00, 18000.00, 330000.00, 0.00, 2601800.00, 0.00, '2026-11-10'),
(30005, 30003, 2, 2, 2300000.00, 0.00, 0.00, 480000.00, 0.00, 2780000.00, 0.00, '2026-11-10'),
(30006, 30004, 3, 2, 2500000.00, 0.00, 0.00, 580000.00, 0.00, 3080000.00, 0.00, '2026-11-10'),
(30008, 30007, 6, 2, 2500000.00, 0.00, 0.00, 480000.00, 0.00, 2980000.00, 0.00, '2026-11-10'),
(30009, 30008, 7, 2, 2200000.00, 0.00, 0.00, 380000.00, 0.00, 2580000.00, 0.00, '2026-11-10'),
(30010, 30009, 8, 2, 2300000.00, 0.00, 0.00, 430000.00, 0.00, 2730000.00, 0.00, '2026-11-10'),
(30012, 30005, 4, 2, 10000.00, 0.00, 0.00, 0.00, 0.00, 10000.00, 10000.00, '2026-11-10'),
(90002, 39, 24, 2, 2100000.00, 190000.00, 54000.00, 330000.00, 0.00, 2674000.00, 2674000.00, '2026-10-29'),
(90003, 40, 25, 2, 2300000.00, 285000.00, 90000.00, 480000.00, 0.00, 3155000.00, 0.00, '2026-10-29'),
(90004, 60012, 21, 2, 2300000.00, 3800.00, 0.00, 380000.00, 0.00, 2683800.00, 0.00, '2026-11-29'),
(90005, 60013, 22, 2, 2400000.00, 114000.00, 18000.00, 430000.00, 0.00, 2962000.00, 0.00, '2026-11-29'),
(90006, 60014, 23, 2, 2500000.00, 19000.00, 90000.00, 580000.00, 0.00, 3189000.00, 0.00, '2026-11-29'),
(90007, 60015, 24, 2, 2100000.00, 38000.00, 36000.00, 330000.00, 0.00, 2504000.00, 0.00, '2026-11-29'),
(90008, 60016, 25, 2, 2300000.00, 30400.00, 18000.00, 480000.00, 0.00, 2828400.00, 0.00, '2026-11-29'),
(90009, 60017, 26, 2, 2500000.00, 3800.00, 18000.00, 480000.00, 0.00, 3001800.00, 0.00, '2026-11-29'),
(90010, 60018, 27, 2, 2200000.00, 11400.00, 90000.00, 330000.00, 0.00, 2631400.00, 0.00, '2026-11-29'),
(90011, 60019, 28, 2, 2400000.00, 19000.00, 54000.00, 480000.00, 0.00, 2953000.00, 0.00, '2026-11-29'),
(90012, 60021, 30, 2, 2300000.00, 19000.00, 18000.00, 480000.00, 0.00, 2817000.00, 0.00, '2026-11-29'),
(90013, 60002, 11, 2, 1900000.00, 3800.00, 18000.00, 330000.00, 0.00, 2251800.00, 0.00, '2026-11-29'),
(90014, 60003, 12, 2, 2100000.00, 3800.00, 0.00, 480000.00, 0.00, 2583800.00, 0.00, '2026-11-29'),
(90015, 60004, 13, 2, 2300000.00, 0.00, 18000.00, 480000.00, 0.00, 2798000.00, 0.00, '2026-11-29'),
(90016, 60005, 14, 2, 2300000.00, 3800.00, 18000.00, 330000.00, 0.00, 2651800.00, 0.00, '2026-11-29'),
(90017, 60006, 15, 2, 2200000.00, 7600.00, 18000.00, 480000.00, 0.00, 2705600.00, 0.00, '2026-11-29'),
(90018, 60007, 16, 2, 2400000.00, 342000.00, 36000.00, 430000.00, 0.00, 3208000.00, 0.00, '2026-11-29'),
(90019, 60008, 17, 2, 2000000.00, 285000.00, 18000.00, 280000.00, 0.00, 2583000.00, 0.00, '2026-11-29'),
(90020, 60009, 18, 2, 2200000.00, 19000.00, 54000.00, 480000.00, 0.00, 2753000.00, 0.00, '2026-11-29'),
(90021, 60011, 20, 2, 2300000.00, 3800.00, 36000.00, 580000.00, 0.00, 2919800.00, 2000000.00, '2026-11-29'),
(90022, 90002, 6, 2, 2500000.00, 38000.00, 36000.00, 480000.00, 0.00, 3054000.00, 0.00, '2026-10-01'),
(90023, 90003, 7, 2, 2200000.00, 418000.00, 18000.00, 380000.00, 0.00, 3016000.00, 0.00, '2026-10-01'),
(90024, 90004, 8, 2, 2300000.00, 380000.00, 90000.00, 430000.00, 0.00, 3200000.00, 0.00, '2026-10-01'),
(90025, 34, 14, 2, 2300000.00, 171000.00, 54000.00, 330000.00, 0.00, 2855000.00, 0.00, '2026-10-01'),
(90026, 35, 15, 2, 2200000.00, 285000.00, 90000.00, 480000.00, 0.00, 3055000.00, 0.00, '2026-10-01'),
(90027, 90012, 16, 2, 2400000.00, 380000.00, 18000.00, 430000.00, 0.00, 3228000.00, 0.00, '2026-10-01'),
(90028, 90013, 17, 2, 2000000.00, 1140000.00, 108000.00, 280000.00, 0.00, 3528000.00, 0.00, '2026-10-01'),
(90029, 90014, 18, 2, 2200000.00, 76000.00, 324000.00, 480000.00, 0.00, 3080000.00, 0.00, '2026-10-01'),
(90030, 90016, 20, 2, 2300000.00, 190000.00, 198000.00, 580000.00, 0.00, 3268000.00, 0.00, '2026-10-01'),
(90031, 90007, 26, 2, 2500000.00, 15200.00, 108000.00, 480000.00, 0.00, 3103200.00, 0.00, '2026-10-01'),
(90032, 90008, 27, 2, 2200000.00, 3800.00, 540000.00, 330000.00, 0.00, 3073800.00, 0.00, '2026-10-01'),
(90033, 90009, 28, 2, 2400000.00, 19000.00, 72000.00, 480000.00, 0.00, 2971000.00, 0.00, '2026-10-01');

-- --------------------------------------------------------

--
-- Cấu trúc bảng cho bảng `hopdongthue`
--

DROP TABLE IF EXISTS `hopdongthue`;
CREATE TABLE IF NOT EXISTS `hopdongthue` (
  `MaHDT` int UNSIGNED NOT NULL AUTO_INCREMENT,
  `MaPhong` int UNSIGNED NOT NULL,
  `MaHDTCu` int UNSIGNED DEFAULT NULL,
  `NgayBD` date NOT NULL,
  `NgayKT` date NOT NULL,
  `NgayKy` date NOT NULL,
  `TienCoc` decimal(12,2) NOT NULL DEFAULT '0.00',
  `TrangThai` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'ConHieuLuc' COMMENT 'ConHieuLuc, HetHan, DaHuy',
  PRIMARY KEY (`MaHDT`),
  KEY `idx_hdt_maphong` (`MaPhong`),
  KEY `idx_hdt_mahdtcu` (`MaHDTCu`)
) ENGINE=InnoDB AUTO_INCREMENT=30002 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Đang đổ dữ liệu cho bảng `hopdongthue`
--

INSERT INTO `hopdongthue` (`MaHDT`, `MaPhong`, `MaHDTCu`, `NgayBD`, `NgayKT`, `NgayKy`, `TienCoc`, `TrangThai`) VALUES
(1, 1, NULL, '2025-01-05', '2026-01-05', '2025-01-03', 2000000.00, 'HetHan'),
(2, 2, NULL, '2025-02-01', '2026-02-01', '2025-01-28', 2200000.00, 'HetHan'),
(3, 11, NULL, '2025-01-10', '2026-01-10', '2025-01-08', 1800000.00, 'HetHan'),
(4, 12, NULL, '2025-03-01', '2026-03-01', '2025-02-25', 2000000.00, 'HetHan'),
(5, 21, NULL, '2025-02-01', '2026-02-01', '2025-01-29', 2200000.00, 'HetHan'),
(6, 1, 1, '2026-01-06', '2027-01-06', '2026-01-05', 2200000.00, 'ConHieuLuc'),
(7, 2, 2, '2026-02-02', '2027-02-02', '2026-02-01', 2300000.00, 'ConHieuLuc'),
(8, 3, NULL, '2026-01-10', '2027-01-10', '2026-01-08', 2500000.00, 'ConHieuLuc'),
(9, 4, NULL, '2026-11-10', '2027-01-31', '2026-11-10', 2000000.00, 'ConHieuLuc'),
(10, 5, NULL, '2026-02-15', '2027-02-15', '2026-02-12', 2300000.00, 'ConHieuLuc'),
(11, 6, NULL, '2026-03-01', '2027-03-01', '2026-02-27', 2500000.00, 'ConHieuLuc'),
(12, 7, NULL, '2026-03-10', '2027-03-10', '2026-03-08', 2200000.00, 'ConHieuLuc'),
(13, 8, NULL, '2026-04-01', '2027-04-01', '2026-03-29', 2300000.00, 'ConHieuLuc'),
(14, 11, 3, '2026-01-11', '2027-01-11', '2026-01-10', 1900000.00, 'ConHieuLuc'),
(15, 12, 4, '2026-03-02', '2027-03-02', '2026-03-01', 2100000.00, 'ConHieuLuc'),
(16, 13, NULL, '2026-01-15', '2027-01-15', '2026-01-12', 2300000.00, 'ConHieuLuc'),
(17, 14, NULL, '2026-02-01', '2027-02-01', '2026-01-28', 1900000.00, 'ConHieuLuc'),
(18, 15, NULL, '2026-02-20', '2027-02-20', '2026-02-18', 2200000.00, 'ConHieuLuc'),
(19, 16, NULL, '2026-03-05', '2027-03-05', '2026-03-03', 2400000.00, 'ConHieuLuc'),
(20, 17, NULL, '2026-04-01', '2027-04-01', '2026-03-28', 2000000.00, 'ConHieuLuc'),
(21, 18, NULL, '2026-04-10', '2027-04-10', '2026-04-08', 2200000.00, 'ConHieuLuc'),
(22, 20, NULL, '2026-05-01', '2027-05-01', '2026-04-28', 2300000.00, 'ConHieuLuc'),
(23, 21, 5, '2026-02-02', '2027-02-02', '2026-02-01', 2300000.00, 'ConHieuLuc'),
(24, 22, NULL, '2026-01-01', '2027-01-01', '2025-12-28', 2400000.00, 'ConHieuLuc'),
(25, 23, NULL, '2026-02-01', '2027-02-01', '2026-01-29', 2500000.00, 'ConHieuLuc'),
(26, 24, NULL, '2026-03-01', '2027-03-01', '2026-02-26', 2100000.00, 'ConHieuLuc'),
(27, 25, NULL, '2026-03-15', '2027-03-15', '2026-03-12', 2300000.00, 'ConHieuLuc'),
(28, 26, NULL, '2026-04-01', '2027-04-01', '2026-03-29', 2500000.00, 'ConHieuLuc'),
(29, 27, NULL, '2026-05-01', '2027-05-01', '2026-04-29', 2200000.00, 'ConHieuLuc'),
(30, 28, NULL, '2026-05-10', '2027-05-10', '2026-05-08', 2400000.00, 'ConHieuLuc'),
(31, 9, NULL, '2025-09-01', '2026-09-01', '2025-08-28', 2200000.00, 'HetHan'),
(32, 10, NULL, '2025-10-01', '2026-10-01', '2025-09-29', 2300000.00, 'HetHan'),
(33, 19, NULL, '2025-08-01', '2026-08-01', '2025-07-29', 2000000.00, 'HetHan'),
(34, 29, NULL, '2025-08-30', '2026-08-30', '2025-08-27', 2200000.00, 'ConHieuLuc'),
(35, 30, NULL, '2026-11-29', '2028-10-29', '2025-10-27', 2300000.00, 'ConHieuLuc');

-- --------------------------------------------------------

--
-- Cấu trúc bảng cho bảng `khutro`
--

DROP TABLE IF EXISTS `khutro`;
CREATE TABLE IF NOT EXISTS `khutro` (
  `MaKhu` int UNSIGNED NOT NULL AUTO_INCREMENT,
  `MaND` int UNSIGNED NOT NULL,
  `TenKhu` varchar(150) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `MoTa` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `DiaChi` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `MatKhau` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `MaMoCua` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`MaKhu`),
  UNIQUE KEY `uq_khutro_mamocua` (`MaMoCua`),
  KEY `idx_khutro_mand` (`MaND`)
) ENGINE=InnoDB AUTO_INCREMENT=60002 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Đang đổ dữ liệu cho bảng `khutro`
--

INSERT INTO `khutro` (`MaKhu`, `MaND`, `TenKhu`, `MoTa`, `DiaChi`, `MatKhau`, `MaMoCua`) VALUES
(1, 2, 'Cơ sở 1 - Tạ Quang Bửu', 'Khu trọ sinh viên gần cầu Chánh Hưng, thoáng mát, gần chợ và trạm xe buýt', 'Số 854 Tạ Quang Bửu, Phường 5, Quận 8, TP.HCM', '$2b$10$1brpbYTw2.d5RPI22rXiqOputHZrTI7XJHaunDwtl.j7ckSAOCqkK', 'f99215affc9e212df11a0262d113db578df50d0fd4150e584101245a90404b43'),
(2, 3, 'Cơ sở 2 - Hưng Long', 'Khu trọ yên tĩnh, phòng có gác lửng rộng, giá bình dân cho sinh viên và người đi làm', 'Đường Đoàn Nguyễn Tuấn, Xã Hưng Long, Huyện Bình Chánh, TP.HCM', '$2b$10$Vl6rePP1LoRgkQPb/xKhBu68TW7YCJ4T/CSnYQtjH6YEJpJjjgCRC', '099348040958721115cd59d3c929980bb3cf35dbc0b385ce0342d69a23ecd9f0'),
(3, 4, 'Cơ sở 3 - Nguyễn Thị Thập', 'Khu trọ gần ĐH Tôn Đức Thắng và ĐH Tài chính - Marketing, đầy đủ tiện nghi', 'Hẻm 420 Nguyễn Thị Thập, Phường Tân Quy, Quận 7, TP.HCM', '$2b$10$v9t7jFSdEOmY8pYp3QW1ruC0uzAu4Jy5mKWrsGRvoRLNX0rDh3F.i', 'a036f69cd37704a8bb3486bc17957f49d75b6843b3c6aef04471e9f480c68ed9');

-- --------------------------------------------------------

--
-- Cấu trúc bảng cho bảng `lichsuthe`
--

DROP TABLE IF EXISTS `lichsuthe`;
CREATE TABLE IF NOT EXISTS `lichsuthe` (
  `MaLS` int UNSIGNED NOT NULL AUTO_INCREMENT,
  `MaThe` int UNSIGNED NOT NULL,
  `NgayQuetThe` date NOT NULL,
  `GioQuetThe` time NOT NULL,
  PRIMARY KEY (`MaLS`),
  KEY `idx_lichsuthe_mathe` (`MaThe`)
) ENGINE=InnoDB AUTO_INCREMENT=596622 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Đang đổ dữ liệu cho bảng `lichsuthe`
--

INSERT INTO `lichsuthe` (`MaLS`, `MaThe`, `NgayQuetThe`, `GioQuetThe`) VALUES
(30003, 30006, '2026-11-25', '07:36:41'),
(30004, 30006, '2026-11-25', '07:37:02'),
(30005, 30006, '2026-11-25', '07:40:21'),
(30006, 30006, '2026-11-25', '07:44:33'),
(30007, 30006, '2026-11-25', '07:44:48'),
(30008, 30006, '2026-11-25', '07:46:34'),
(60002, 30006, '2026-11-25', '12:56:19'),
(60003, 30006, '2026-11-25', '12:56:43'),
(60004, 30006, '2026-11-25', '13:00:05'),
(60005, 30006, '2026-11-25', '13:13:46'),
(60006, 30006, '2026-11-25', '13:16:34'),
(90002, 30006, '2026-11-25', '13:26:09'),
(90003, 30006, '2026-11-25', '13:27:38'),
(120002, 30006, '2026-11-25', '13:37:56'),
(120003, 18, '2026-11-25', '13:39:00'),
(566622, 30006, '2026-11-27', '13:39:59'),
(566623, 30006, '2026-11-27', '13:40:49'),
(566624, 30006, '2026-11-27', '13:44:56'),
(566625, 30006, '2026-11-27', '13:45:21'),
(566626, 30006, '2026-11-27', '13:45:26'),
(566627, 30006, '2026-11-27', '13:45:31'),
(566628, 30006, '2026-11-27', '13:45:36'),
(566629, 30006, '2026-11-27', '13:51:28'),
(566630, 30006, '2026-11-29', '17:20:21'),
(566631, 30006, '2026-11-29', '17:26:11'),
(566632, 43, '2026-11-29', '17:41:38'),
(566633, 18, '2026-11-29', '17:46:04'),
(566634, 30006, '2026-11-29', '17:46:17'),
(566635, 18, '2026-11-29', '17:46:49'),
(566636, 30006, '2026-11-29', '19:52:25'),
(566637, 30006, '2026-11-29', '19:53:37'),
(566638, 30006, '2026-11-29', '19:55:08'),
(566639, 43, '2026-11-29', '19:56:21'),
(566640, 30006, '2026-11-29', '20:03:04'),
(566641, 30006, '2026-11-29', '20:03:34'),
(566642, 30006, '2026-11-29', '20:04:10'),
(566643, 30006, '2026-11-29', '20:05:19'),
(566644, 30006, '2026-11-29', '20:05:38'),
(566645, 30006, '2026-11-29', '20:08:14'),
(566646, 43, '2026-11-29', '20:15:49'),
(566647, 43, '2026-11-29', '20:18:21'),
(566648, 30006, '2026-11-30', '08:29:40'),
(566649, 30006, '2026-11-30', '08:31:27'),
(566650, 30006, '2026-11-30', '17:54:01'),
(566651, 30006, '2026-11-30', '17:54:48'),
(566652, 4, '2026-11-30', '17:57:38'),
(566653, 43, '2026-11-30', '18:57:14'),
(566654, 43, '2026-11-30', '19:01:48'),
(566655, 43, '2026-11-30', '19:06:28');

-- --------------------------------------------------------

--
-- Cấu trúc bảng cho bảng `loaithongbao`
--

DROP TABLE IF EXISTS `loaithongbao`;
CREATE TABLE IF NOT EXISTS `loaithongbao` (
  `MaLTB` int UNSIGNED NOT NULL AUTO_INCREMENT,
  `TenLTB` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `MoTa` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  PRIMARY KEY (`MaLTB`)
) ENGINE=InnoDB AUTO_INCREMENT=90002 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Đang đổ dữ liệu cho bảng `loaithongbao`
--

INSERT INTO `loaithongbao` (`MaLTB`, `TenLTB`, `MoTa`) VALUES
(1, 'Thông báo chung', 'Nội quy, lịch cúp điện nước, kiểm tra PCCC định kỳ'),
(2, 'Hóa đơn & Thanh toán', 'Nhắc nhở đóng tiền phòng, xác nhận thanh toán'),
(3, 'Tạm trú & Hợp đồng', 'Thông báo hết hạn tạm trú, gia hạn tạm trú và hợp đồng'),
(4, 'Phản ánh & Sửa chữa', 'Khách báo hỏng thiết bị hoặc phản ánh sinh hoạt'),
(5, 'Tư vấn thuê trọ', 'Tin nhắn hỏi thông tin phòng trống từ khách mới'),
(6, 'Đặt cọc giữ phòng', 'Thông báo khi có khách thanh toán cọc giữ chỗ hoặc đơn hết hạn giữ phòng');

-- --------------------------------------------------------

--
-- Cấu trúc bảng cho bảng `nguoidung`
--

DROP TABLE IF EXISTS `nguoidung`;
CREATE TABLE IF NOT EXISTS `nguoidung` (
  `MaND` int UNSIGNED NOT NULL AUTO_INCREMENT,
  `TenTK` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `MatKhau` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `Quyen` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'KhachThue' COMMENT 'ChuTro, KhachThue, Admin',
  PRIMARY KEY (`MaND`),
  UNIQUE KEY `TenTK` (`TenTK`)
) ENGINE=InnoDB AUTO_INCREMENT=30002 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Đang đổ dữ liệu cho bảng `nguoidung`
--

INSERT INTO `nguoidung` (`MaND`, `TenTK`, `MatKhau`, `Quyen`) VALUES
(1, 'xt260000@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'ChuTro'),
(2, 'xt260001@thexomtro.com.vn', '$2b$10$HgxVq7JQ6Bh/ZA14CSsbn.cTutFXuSRE4scoiE0EpRqHkM/C6kBFi', 'QuanLy'),
(3, 'xt260002@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'QuanLy'),
(4, 'xt260003@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'QuanLy'),
(5, 'xt261451@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(6, 'xt264822@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(7, 'xt263322@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(8, 'xt263653@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(9, 'xt269991@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(10, 'xt266036@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(11, 'xt267128@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(12, 'xt260753@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(13, 'xt263834@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(14, 'xt268474@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(15, 'xt263509@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(16, 'xt266268@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(17, 'xt266872@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(18, 'xt269832@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(19, 'xt261440@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(20, 'xt262394@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(21, 'xt262307@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(22, 'xt261725@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(23, 'xt269830@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(24, 'xt262025@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(25, 'xt261060@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(26, 'xt269885@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(27, 'xt267460@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(28, 'xt268770@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(29, 'xt268554@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(30, 'xt269728@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(31, 'xt262154@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(32, 'xt269740@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(33, 'xt260011@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(34, 'xt269999@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(35, 'xt264519@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(36, 'xt265212@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(37, 'xt267011@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(38, 'xt263441@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(39, 'xt266342@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(40, 'xt265680@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(41, 'xt260092@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(42, 'xt262429@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(43, 'xt265192@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(44, 'xt267377@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(45, 'xt268268@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(46, 'xt261977@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(47, 'xt262133@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(48, 'xt264443@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(49, 'xt261814@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(50, 'xt268981@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(51, 'xt263921@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(52, 'xt261674@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(53, 'xt264014@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(54, 'xt263502@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(55, 'xt263652@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(56, 'xt265262@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(57, 'xt265896@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(58, 'xt260175@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(59, 'xt264074@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(60, 'xt262914@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(61, 'xt263639@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(62, 'xt263385@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(63, 'xt263619@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(64, 'xt264655@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue');

-- --------------------------------------------------------

--
-- Cấu trúc bảng cho bảng `nhanthongbao`
--

DROP TABLE IF EXISTS `nhanthongbao`;
CREATE TABLE IF NOT EXISTS `nhanthongbao` (
  `MaTB` int UNSIGNED NOT NULL,
  `NDNhan` int UNSIGNED NOT NULL,
  `TrangThai` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'ChuaDoc' COMMENT 'ChuaDoc, DaDoc',
  PRIMARY KEY (`MaTB`,`NDNhan`),
  KEY `idx_ntb_ndnhan` (`NDNhan`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Đang đổ dữ liệu cho bảng `nhanthongbao`
--

INSERT INTO `nhanthongbao` (`MaTB`, `NDNhan`, `TrangThai`) VALUES
(1, 2, 'DaDoc'),
(1, 3, 'DaDoc'),
(1, 4, 'DaDoc'),
(1, 5, 'DaDoc'),
(1, 6, 'ChuaDoc'),
(1, 8, 'DaDoc'),
(1, 24, 'ChuaDoc'),
(1, 44, 'DaDoc'),
(2, 7, 'DaDoc'),
(2, 11, 'DaDoc'),
(2, 19, 'ChuaDoc'),
(3, 2, 'DaDoc'),
(4, 10, 'DaDoc'),
(4, 16, 'ChuaDoc'),
(5, 24, 'DaDoc'),
(5, 25, 'DaDoc'),
(5, 32, 'ChuaDoc'),
(5, 43, 'DaDoc'),
(6, 2, 'DaDoc'),
(7, 12, 'DaDoc'),
(8, 31, 'DaDoc'),
(8, 36, 'ChuaDoc'),
(9, 44, 'DaDoc'),
(9, 45, 'DaDoc'),
(9, 47, 'ChuaDoc'),
(9, 50, 'ChuaDoc'),
(9, 51, 'DaDoc'),
(9, 53, 'ChuaDoc'),
(9, 56, 'ChuaDoc'),
(9, 57, 'ChuaDoc'),
(10, 2, 'DaDoc'),
(11, 63, 'ChuaDoc'),
(12, 3, 'DaDoc'),
(30002, 64, 'DaDoc'),
(30003, 64, 'DaDoc'),
(30004, 1, 'ChuaDoc'),
(30005, 64, 'DaDoc'),
(30006, 64, 'DaDoc'),
(60002, 64, 'DaDoc'),
(60003, 64, 'DaDoc'),
(60004, 1, 'ChuaDoc'),
(60005, 64, 'DaDoc'),
(90002, 1, 'DaDoc'),
(90002, 2, 'DaDoc'),
(90003, 3, 'DaDoc'),
(120002, 1, 'DaDoc'),
(120002, 2, 'DaDoc'),
(150002, 31, 'ChuaDoc'),
(150002, 36, 'ChuaDoc'),
(180002, 1, 'ChuaDoc'),
(180002, 2, 'DaDoc'),
(180003, 1, 'ChuaDoc'),
(180003, 4, 'ChuaDoc'),
(180004, 1, 'ChuaDoc'),
(180004, 2, 'DaDoc'),
(180005, 1, 'ChuaDoc'),
(180005, 2, 'DaDoc'),
(180006, 1, 'ChuaDoc'),
(180006, 3, 'DaDoc'),
(180007, 1, 'ChuaDoc'),
(180007, 3, 'DaDoc'),
(180008, 1, 'ChuaDoc'),
(180008, 3, 'DaDoc'),
(180009, 1, 'ChuaDoc'),
(180009, 3, 'DaDoc'),
(180010, 1, 'ChuaDoc'),
(180010, 3, 'DaDoc'),
(180011, 1, 'ChuaDoc'),
(180011, 3, 'DaDoc'),
(180012, 1, 'ChuaDoc'),
(180012, 3, 'DaDoc'),
(180013, 1, 'ChuaDoc'),
(180013, 3, 'DaDoc'),
(180014, 1, 'ChuaDoc'),
(180014, 2, 'ChuaDoc'),
(180015, 57, 'ChuaDoc'),
(180016, 5, 'ChuaDoc');

-- --------------------------------------------------------

--
-- Cấu trúc bảng cho bảng `phatsinh`
--

DROP TABLE IF EXISTS `phatsinh`;
CREATE TABLE IF NOT EXISTS `phatsinh` (
  `MaPS` int UNSIGNED NOT NULL AUTO_INCREMENT,
  `MaHD` int UNSIGNED NOT NULL,
  `TenPS` varchar(150) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `Gia` decimal(12,2) NOT NULL DEFAULT '0.00',
  `GhiChu` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  PRIMARY KEY (`MaPS`),
  KEY `idx_phatsinh_mahd` (`MaHD`)
) ENGINE=InnoDB AUTO_INCREMENT=60002 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Đang đổ dữ liệu cho bảng `phatsinh`
--

INSERT INTO `phatsinh` (`MaPS`, `MaHD`, `TenPS`, `Gia`, `GhiChu`) VALUES
(1, 3, 'Phí làm lại thẻ từ ra vào', 50000.00, 'Cấp lại thẻ từ mới cho Phạm Thị Minh Thư (P.103) do làm rơi mất thẻ cũ'),
(2, 5, 'Thay vòi sen và dây cấp nước nhà vệ sinh', 120000.00, 'Vòi sen bị gãy khớp nối theo yêu cầu sửa chữa của P.105'),
(3, 11, 'Thay bóng đèn LED tuýp 1m2', 80000.00, 'Thay bóng đèn chính trong phòng P.203'),
(4, 16, 'Sửa ổ khóa tay nắm cửa chính', 150000.00, 'Thay ruột ổ khóa mới cho phòng P.208'),
(5, 20, 'Mua mới remote máy lạnh', 100000.00, 'Khách làm hỏng màn hình remote máy lạnh phòng P.303');

-- --------------------------------------------------------

--
-- Cấu trúc bảng cho bảng `phidichvu`
--

DROP TABLE IF EXISTS `phidichvu`;
CREATE TABLE IF NOT EXISTS `phidichvu` (
  `MaDV` int NOT NULL AUTO_INCREMENT,
  `TenDV` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `DonGia` decimal(10,2) NOT NULL,
  `DonViTinh` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `MoTa` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`MaDV`)
) ENGINE=InnoDB AUTO_INCREMENT=60002 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Đang đổ dữ liệu cho bảng `phidichvu`
--

INSERT INTO `phidichvu` (`MaDV`, `TenDV`, `DonGia`, `DonViTinh`, `MoTa`) VALUES
(1, 'WiFi tốc độ cao', 200000.00, 'Tháng', 'Hệ thống WiFi Mesh phủ sóng từng tầng'),
(2, 'Máy giặt chung', 50000.00, 'Tháng', 'Khu vực máy giặt và sân phơi đồ chung'),
(3, 'Vệ sinh & Rác', 30000.00, 'Tháng', 'Phi thu gom rác sinh hoạt và vệ sinh hành lang'),
(4, 'Giữ xe máy', 100000.00, 'Xe/Tháng', 'Bãi để xe tầng trệt có camera an ninh'),
(30002, 'Thẻ ra vào', 50000.00, 'Tháng', 'Phí duy trì thẻ từ ra vào cổng hàng tháng');

-- --------------------------------------------------------

--
-- Cấu trúc bảng cho bảng `phong`
--

DROP TABLE IF EXISTS `phong`;
CREATE TABLE IF NOT EXISTS `phong` (
  `MaPhong` int UNSIGNED NOT NULL AUTO_INCREMENT,
  `MaKhu` int UNSIGNED NOT NULL,
  `TenPhong` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `DienTich` decimal(8,2) NOT NULL DEFAULT '0.00',
  `Gia` decimal(12,2) NOT NULL DEFAULT '0.00',
  `TrangThai` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Trong' COMMENT 'Trong, DaDatCoc, DangThue, BaoTri',
  PRIMARY KEY (`MaPhong`),
  KEY `idx_phong_makhu` (`MaKhu`)
) ENGINE=InnoDB AUTO_INCREMENT=60002 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Đang đổ dữ liệu cho bảng `phong`
--

INSERT INTO `phong` (`MaPhong`, `MaKhu`, `TenPhong`, `DienTich`, `Gia`, `TrangThai`) VALUES
(1, 1, 'P.101', 21.00, 2250000.00, 'DangThue'),
(2, 1, 'P.102', 22.00, 2300000.00, 'DangThue'),
(3, 1, 'P.103', 24.00, 2500000.00, 'DangThue'),
(4, 1, 'P.104', 18.00, 1500000.00, 'DangThue'),
(5, 1, 'P.105', 22.00, 2300000.00, 'DangThue'),
(6, 1, 'P.106', 25.00, 2500000.00, 'DangThue'),
(7, 1, 'P.107', 20.00, 2200000.00, 'DangThue'),
(8, 1, 'P.108', 22.00, 2300000.00, 'DangThue'),
(9, 1, 'P.109', 20.00, 2200000.00, 'Trong'),
(10, 1, 'P.110', 22.00, 2300000.00, 'DaDatCoc'),
(11, 2, 'P.201', 20.00, 1900000.00, 'DangThue'),
(12, 2, 'P.202', 22.00, 2100000.00, 'DangThue'),
(13, 2, 'P.203', 25.00, 2300000.00, 'DangThue'),
(14, 2, 'P.204', 18.00, 2300000.00, 'DangThue'),
(15, 2, 'P.205', 22.00, 2200000.00, 'DangThue'),
(16, 2, 'P.206', 25.00, 2400000.00, 'DangThue'),
(17, 2, 'P.207', 20.00, 2000000.00, 'DangThue'),
(18, 2, 'P.208', 22.00, 2200000.00, 'DangThue'),
(19, 2, 'P.209', 20.00, 2500000.00, 'Trong'),
(20, 2, 'P.210', 24.00, 2300000.00, 'DangThue'),
(21, 3, 'P.301', 20.00, 2300000.00, 'DangThue'),
(22, 3, 'P.302', 22.00, 2400000.00, 'DangThue'),
(23, 3, 'P.303', 25.00, 2500000.00, 'DangThue'),
(24, 3, 'P.304', 18.00, 2100000.00, 'DangThue'),
(25, 3, 'P.305', 22.00, 2300000.00, 'DangThue'),
(26, 3, 'P.306', 25.00, 2500000.00, 'DangThue'),
(27, 3, 'P.307', 20.00, 2200000.00, 'DangThue'),
(28, 3, 'P.308', 22.00, 2400000.00, 'DangThue'),
(29, 3, 'P.309', 20.00, 2200000.00, 'Trong'),
(30, 3, 'P.310', 22.00, 2300000.00, 'DangThue');

-- --------------------------------------------------------

--
-- Cấu trúc bảng cho bảng `thanhtoan`
--

DROP TABLE IF EXISTS `thanhtoan`;
CREATE TABLE IF NOT EXISTS `thanhtoan` (
  `MaTT` int UNSIGNED NOT NULL AUTO_INCREMENT,
  `MaHD` int UNSIGNED NOT NULL,
  `NgayTT` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `SoTien` decimal(12,2) NOT NULL DEFAULT '0.00',
  `PhuongThuc` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'ChuyenKhoan' COMMENT 'TienMat, ChuyenKhoan, ViDienTu',
  `OrderCode` bigint DEFAULT NULL,
  `MinhChung` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'Đường dẫn ảnh biên lai giao dịch',
  `GhiChu` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `TrangThai` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'ChoXacNhan' COMMENT 'ChoXacNhan, DaXacNhan, TuChoi',
  PRIMARY KEY (`MaTT`),
  KEY `idx_thanhtoan_mahd` (`MaHD`),
  KEY `idx_thanhtoan_ordercode` (`OrderCode`)
) ENGINE=InnoDB AUTO_INCREMENT=335348 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Đang đổ dữ liệu cho bảng `thanhtoan`
--

INSERT INTO `thanhtoan` (`MaTT`, `MaHD`, `NgayTT`, `SoTien`, `PhuongThuc`, `OrderCode`, `MinhChung`, `GhiChu`, `TrangThai`) VALUES
(1, 1, '2026-10-01 09:15:00', 2680000.00, 'ChuyenKhoan', 126100101, '/uploads/bill/hd1_p101.jpg', 'P.101 chuyển khoản đủ tháng 9', 'ThanhCong'),
(2, 2, '2026-10-01 14:20:00', 2932000.00, 'ChuyenKhoan', 226100102, '/uploads/bill/hd2_p102.jpg', 'P.102 thanh toán đủ tháng 9', 'ThanhCong'),
(3, 3, '2026-10-02 10:05:00', 3294000.00, 'ChuyenKhoan', 326100203, '/uploads/bill/hd3_p103.jpg', 'P.103 thanh toán đủ tháng 9', 'ThanhCong'),
(4, 4, '2026-10-02 18:30:00', 2424000.00, 'TienMat', NULL, NULL, 'Đóng tiền mặt trực tiếp cho quản lý Trần Tuấn Nghĩa', 'ThanhCong'),
(5, 5, '2026-10-03 11:00:00', 2000000.00, 'ChuyenKhoan', 526100305, '/uploads/bill/hd5_dot1.jpg', 'P.105 đóng trước 2 triệu, xin khất phần còn lại', 'ThanhCong'),
(6, 5, '2026-10-18 20:10:00', 1015000.00, 'ChuyenKhoan', 526101806, '/uploads/bill/hd5_dot2.jpg', 'P.105 chuyển khoản nốt phần nợ tháng 9 (chờ duyệt)', 'ChoXacNhan'),
(7, 6, '2026-10-03 16:45:00', 3188000.00, 'ChuyenKhoan', 626100307, '/uploads/bill/hd6_p106.jpg', 'P.106 thanh toán đủ', 'ThanhCong'),
(8, 7, '2026-10-04 08:50:00', 2624000.00, 'ChuyenKhoan', 726100408, '/uploads/bill/hd7_p107.jpg', 'P.107 thanh toán đủ', 'ThanhCong'),
(9, 8, '2026-10-04 19:00:00', 1500000.00, 'ChuyenKhoan', 826100409, '/uploads/bill/hd8_dot1.jpg', 'P.108 đóng đợt 1', 'ThanhCong'),
(10, 9, '2026-10-01 10:00:00', 2324000.00, 'ChuyenKhoan', 926100110, '/uploads/bill/hd9_p201.jpg', 'P.201 thanh toán đủ', 'ThanhCong'),
(11, 10, '2026-10-02 09:30:00', 2695000.00, 'ChuyenKhoan', 1026100211, '/uploads/bill/hd10_p202.jpg', 'P.202 thanh toán đủ', 'ThanhCong'),
(12, 11, '2026-10-02 15:10:00', 3068000.00, 'ChuyenKhoan', 1126100212, '/uploads/bill/hd11_p203.jpg', 'P.203 thanh toán đủ', 'ThanhCong'),
(13, 12, '2026-10-03 12:00:00', 2305000.00, 'TienMat', NULL, NULL, 'P.204 đóng tiền mặt cho quản lý Phạm Văn Nhật Nguyên', 'ThanhCong'),
(14, 13, '2026-10-05 17:20:00', 1776000.00, 'ChuyenKhoan', 1326100514, '/uploads/bill/hd13_dot1.jpg', 'P.205 đóng trước 1.776.000đ', 'ThanhCong'),
(15, 14, '2026-10-03 20:00:00', 3070000.00, 'ChuyenKhoan', 1426100315, '/uploads/bill/hd14_p206.jpg', 'P.206 thanh toán đủ', 'ThanhCong'),
(16, 15, '2026-10-10 21:00:00', 2405000.00, 'ChuyenKhoan', 1526101016, '/uploads/bill/hd15_anh_loi.jpg', 'Ảnh biên lai bị mờ và chưa nhận được tiền vào TK', 'TuChoi'),
(17, 16, '2026-10-04 11:30:00', 2907000.00, 'ChuyenKhoan', 1626100417, '/uploads/bill/hd16_p208.jpg', 'P.208 thanh toán đủ', 'ThanhCong'),
(18, 17, '2026-10-04 16:00:00', 3025000.00, 'ChuyenKhoan', 1726100418, '/uploads/bill/hd17_p210.jpg', 'P.210 thanh toán đủ', 'ThanhCong'),
(19, 18, '2026-10-01 08:30:00', 2780000.00, 'ChuyenKhoan', 1826100119, '/uploads/bill/hd18_p301.jpg', 'P.301 thanh toán đủ', 'ThanhCong'),
(20, 19, '2026-10-02 13:45:00', 2995000.00, 'ChuyenKhoan', 1926100220, '/uploads/bill/hd19_p302.jpg', 'P.302 thanh toán đủ', 'ThanhCong'),
(21, 20, '2026-10-05 10:20:00', 2307000.00, 'ChuyenKhoan', 2026100521, '/uploads/bill/hd20_dot1.jpg', 'P.303 thanh toán đợt 1', 'ThanhCong'),
(22, 21, '2026-10-03 09:00:00', 2524000.00, 'ChuyenKhoan', 2126100322, '/uploads/bill/hd21_p304.jpg', 'P.304 thanh toán đủ', 'ThanhCong'),
(23, 22, '2026-10-03 19:30:00', 2876000.00, 'ChuyenKhoan', 2226100323, '/uploads/bill/hd22_p305.jpg', 'P.305 thanh toán đủ', 'ThanhCong'),
(24, 23, '2026-10-04 14:15:00', 3151000.00, 'ChuyenKhoan', 2326100424, '/uploads/bill/hd23_p306.jpg', 'P.306 thanh toán đủ', 'ThanhCong'),
(25, 25, '2026-10-04 18:00:00', 3051000.00, 'ChuyenKhoan', 2526100425, '/uploads/bill/hd25_p308.jpg', 'P.308 thanh toán đủ', 'ThanhCong'),
(26, 26, '2026-10-19 08:30:00', 2699000.00, 'ChuyenKhoan', 2626101926, '/uploads/bill/hd26_p101_t10.jpg', 'P.101 thanh toán sớm hóa đơn tháng 10', 'ThanhCong'),
(27, 27, '2026-10-19 10:15:00', 2951000.00, 'ChuyenKhoan', 2726101927, '/uploads/bill/hd27_p102_t10.jpg', 'P.102 vừa chuyển khoản tháng 10, chờ duyệt | Quản lý đã từ chối giao dịch', 'TuChoi'),
(28, 29, '2026-10-19 09:00:00', 2361000.00, 'ChuyenKhoan', 2926101928, '/uploads/bill/hd29_p201_t10.jpg', 'P.201 thanh toán đủ tháng 10', 'ThanhCong'),
(29, 30, '2026-10-19 11:00:00', 1500000.00, 'ChuyenKhoan', 3026101929, '/uploads/bill/hd30_p202_dot1.jpg', 'P.202 thanh toán đợt 1 tháng 10', 'ThanhCong'),
(30, 32, '2026-10-19 09:45:00', 2780000.00, 'ChuyenKhoan', 3226101930, '/uploads/bill/hd32_p301_t10.jpg', 'P.301 thanh toán đủ tháng 10', 'ThanhCong'),
(30002, 27, '2026-11-01 11:06:43', 2951000.00, 'ChuyenKhoan', 271202644, '271202644', '[PAYOS:271202644] Tự động xác thực HDT7 HD27 P102 | Quản lý đã từ chối giao dịch', 'TuChoi'),
(30003, 27, '2026-11-01 11:06:44', 2951000.00, 'ChuyenKhoan', 271203547, '271203547', '[PAYOS:271203547] Tự động xác thực HDT7 HD27 P102 | Quản lý đã từ chối giao dịch', 'TuChoi'),
(60002, 28, '2026-11-02 21:42:03', 3300000.00, 'ChuyenKhoan', 285721817, '285721817', '[PAYOS:285721817] Tự động xác thực HDT8 HD28 P103 | Quản lý đã từ chối giao dịch', 'TuChoi'),
(60003, 28, '2026-11-02 21:42:04', 3300000.00, 'ChuyenKhoan', 285722191, '285722191', '[PAYOS:285722191] Tự động xác thực HDT8 HD28 P103 | Quản lý đã từ chối giao dịch', 'TuChoi'),
(90002, 28, '2026-11-07 11:26:02', 3300000.00, 'ChuyenKhoan', 280761920, '280761920', '[PAYOS:280761920] Tự động xác thực HDT8 HD28 P103 | Quản lý đã từ chối giao dịch', 'TuChoi'),
(120002, 27, '2026-11-10 10:50:24', 2951000.00, 'ChuyenKhoan', 277824532, '277824532', '[PAYOS:277824532] Tự động xác thực HDT7 HD27 P102 | Quản lý đã từ chối giao dịch', 'TuChoi'),
(120003, 27, '2026-11-10 10:55:22', 2951000.00, 'ChuyenKhoan', 278122250, '278122250', '[PAYOS:278122250] Tự động xác thực HDT7 HD27 P102 | Quản lý đã từ chối giao dịch | Quản lý đã từ chối giao dịch', 'TuChoi'),
(120004, 28, '2026-11-10 10:56:08', 3300000.00, 'ChuyenKhoan', 288168500, '288168500', '[PAYOS:288168500] Tự động xác thực HDT8 HD28 P103 | Quản lý đã từ chối giao dịch', 'TuChoi'),
(120005, 27, '2026-11-10 10:58:10', 2951000.00, 'ChuyenKhoan', 278290760, '278290760', '[PAYOS:278290760] Tự động xác thực HDT7 HD27 P102 | Quản lý đã từ chối giao dịch', 'TuChoi'),
(150002, 27, '2026-11-10 14:41:50', 2951000.00, 'ChuyenKhoan', 271710291, '271710291', '[PAYOS:271710291] Tự động xác thực HDT7 HD27 P102 | Quản lý đã từ chối giao dịch', 'TuChoi'),
(150003, 30012, '2026-11-10 14:54:09', 10000.00, 'ChuyenKhoan', 300122215294, 'FT26314050972576', '[PAYOS:300122215294] Tự động xác thực HDT9 HD30012 P104 | Đã xác thực tự động qua PayOS (Mã GD: FT26314050972576)', 'ThanhCong'),
(180002, 30010, '2026-11-13 06:51:34', 2730000.00, 'ChuyenKhoan', 300102694682, '300102694682', '[PAYOS:300102694682] Tự động xác thực HDT13 HD30010 P108', 'ChoXacNhan'),
(210002, 30004, '2026-11-14 17:42:39', 2601800.00, 'ChuyenKhoan', 300048152381, '300048152381', '[PAYOS:300048152381] Tự động xác thực HDT6 HD30004 P101', 'ChoXacNhan'),
(270002, 15, '2026-11-22 01:58:57', 2405000.00, 'ChuyenKhoan', 152737391, '152737391', '[PAYOS:152737391] Tự động xác thực HDT20 HD15 P207', 'ChoXacNhan'),
(305349, 90002, '2026-11-29 19:26:00', 2674000.00, 'TienMat', NULL, NULL, 'Thu tiền mặt trực tiếp tại phòng', 'ThanhCong'),
(305350, 90021, '2026-12-02 09:17:59', 2919800.00, 'ChuyenKhoan', 900217879032, '900217879032', '[PAYOS:900217879032] Tự động xác thực HDT22 HD90021 P210 | Chủ trọ đã từ chối giao dịch', 'TuChoi'),
(305351, 90021, '2026-12-01 22:17:14', 2000000.00, 'TienMat', NULL, NULL, 'Thu tiền mặt trực tiếp tại phòng', 'ThanhCong'),
(305352, 90021, '2026-12-02 09:18:17', 919800.00, 'ChuyenKhoan', 900217897722, '900217897722', '[PAYOS:900217897722] Tự động xác thực HDT22 HD90021 P210', 'ChoXacNhan');

-- --------------------------------------------------------

--
-- Cấu trúc bảng cho bảng `theravao`
--

DROP TABLE IF EXISTS `theravao`;
CREATE TABLE IF NOT EXISTS `theravao` (
  `MaThe` int UNSIGNED NOT NULL AUTO_INCREMENT,
  `MaND` int UNSIGNED NOT NULL,
  `GiaTri` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `NgayTao` date NOT NULL,
  `TrangThai` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'HoatDong' COMMENT 'HoatDong, BiKhoa, ThuHoi',
  `GhiChu` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  PRIMARY KEY (`MaThe`),
  UNIQUE KEY `GiaTri` (`GiaTri`),
  KEY `idx_theravao_mand` (`MaND`)
) ENGINE=InnoDB AUTO_INCREMENT=60002 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Đang đổ dữ liệu cho bảng `theravao`
--

INSERT INTO `theravao` (`MaThe`, `MaND`, `GiaTri`, `NgayTao`, `TrangThai`, `GhiChu`) VALUES
(1, 2, '8a94ff7e17086afb647d771491038e3bed575e1065ccad34bc5e5422a446510a', '2025-01-01', 'HoatDong', 'Thẻ quản lý Khu 1 - Trần Tuấn Nghĩa'),
(2, 3, '4095da29d3b06cee7504dbc37c3d96558ce928fa2c4310c56238ce25426e3681', '2025-01-01', 'HoatDong', 'Thẻ quản lý Khu 2 - Phạm Văn Nhật Nguyên'),
(3, 4, '34f555788bd78802c397c3fdb6f04b62d5134b1d274c4fb82f78320bf9a39384', '2025-01-01', 'HoatDong', 'Thẻ quản lý Khu 3 - Lê Hoàng Nam'),
(4, 5, '2ad6d765531e78801b8a11b607b76673b794db30a155deb42c8e38afed85d365|898490c13596f0c91517f1c52e5b913a9258d7fa2af11cc724bcce1c9035c81e', '2026-11-30', 'HoatDong', 'Cấp lại theo yêu cầu: mất thẻ'),
(5, 6, '853eb91c688db2d3a190c19a05ff747f6fff56d4439774d102beca57effe09b7', '2025-02-01', 'HoatDong', 'Khách ở lâu năm P.102'),
(6, 7, '76ca42d6cf1eff86f19ad4685209525bb70d5ea134f3f79e872f74286a85e9b3', '2025-02-01', 'HoatDong', 'Khách ở lâu năm P.102'),
(8, 8, 'ddb626c5edacc41924df6618549bb5351969a8ebac162c8d8ebd062b9ea1885d', '2026-09-16', 'HoatDong', 'Thẻ cấp lại lần 2 cho Phạm Thị Minh Thư (P.103)'),
(9, 9, '0d243f4cc345d2708ffc9d45f0d8cf17bbf79e372d59a7f98a385764cf0b36c8', '2026-01-10', 'HoatDong', 'Thẻ thành viên P.103'),
(10, 10, '2bc6daa9ec8a4a9856ba9fa293912f50ecea5f21c17120169099eb4f672101de', '2026-10-05', 'HoatDong', 'Thẻ cấp cho Hoàng Minh Hiếu mới ghép vào P.103'),
(11, 11, '07443d59a393087458bf80813f23136e65c997154812082dcf6882d17270ce49', '2026-02-01', 'HoatDong', 'Thẻ P.104'),
(12, 12, 'a6b68599e7f333d09419a7cbffaed48249329c87e7407aac0171f6419ba36322', '2026-02-15', 'HoatDong', 'Thẻ P.105'),
(13, 13, '325638beee0c8d4e1971e1db1b264b67e8c7e382fcccf2b117ceb69eb9edf15d', '2026-02-15', 'HoatDong', 'Thẻ P.105'),
(14, 14, 'adefa7787e8eea9d9e6a7cd4ee1fc3f4ac70d6ae0115fa3352cf8d0f384e9c8a', '2026-03-01', 'HoatDong', 'Thẻ P.106'),
(15, 15, 'c1e1e051f3bca7b0fe7dcb8f7f40678d8818fc332fc71ea24b6970541d3201cc', '2026-03-01', 'HoatDong', 'Thẻ P.106'),
(16, 16, '85a1db058c1d0ababac09153164817b29fa889b8d2f09d08a93f62670d117682', '2026-10-08', 'HoatDong', 'Thẻ cấp cho Phan Văn Kiệt mới ghép vào P.106'),
(17, 17, '431d6b09fbe17be5a4f105bf42dc26d4bfe39f6f27382b0b8c584bc2ca6bd56b', '2026-03-10', 'HoatDong', 'Thẻ P.107'),
(18, 18, 'cfa6ee70bfcadaffcbc4d94022bde8aa8f53d831e2bf46874454a1808236cce4|ecbb791b0f24df087542e90e4758e7cd6a44813100fa207e60d4bc179ce812c3', '2026-11-25', 'BiKhoa', 'Khóa thẻ bởi quản lý'),
(20, 20, '4d9b50602a41af64ee98cd4587a5db6beaaf8d2e0b51781c7e7a2072bb1087ff', '2026-04-01', 'ThuHoi', 'Đã thu hồi do Mai Quốc Huy chuyển đi trước (P.108)'),
(21, 21, '3b4af5f0ae568480db7136249bb2c77b6cfc48df9a656e507bec830493ee8ffb', '2025-09-01', 'ThuHoi', 'Đã thu hồi khi trả phòng P.109'),
(22, 22, 'c8dcc298f7b420ea1bc8d6361f71aff43a3dc701fe00e00e27273bfffd06b3d5', '2025-10-01', 'ThuHoi', 'Đã thu hồi khi trả phòng P.110'),
(23, 23, '0243ee7db2b1d6a7133a07259afc88e3944f5ef6e966dd2783105f6455282cf6', '2025-10-01', 'ThuHoi', 'Đã thu hồi khi trả phòng P.110'),
(24, 24, '9aa59da3ff0e9ee5d3cdc2cbaad1f584a7f2dc700dc9a6c4a663cde766fa1968', '2025-01-10', 'HoatDong', 'Khách ở lâu năm P.201'),
(25, 25, '0a7ef91840776f932f6f1d9157720aebc51f7a64394eba9f4d13424a31d3b38b', '2025-03-01', 'HoatDong', 'Khách ở lâu năm P.202'),
(26, 26, '52e7dd0e0c7088639d78faac4b498117bf4f8f520ee7e4b6faa456cf63096ff2', '2025-03-01', 'HoatDong', 'Khách ở lâu năm P.202'),
(27, 27, 'fa2f76584e27097998ad25f0c7556c443d4dc264908baf2190ab7918e56c112e', '2026-01-15', 'HoatDong', 'Thẻ P.203'),
(28, 28, 'f82e454c02b838cd4bf3fbdcce24b109c4b6855f651086a5e6a1de9f5fda7f6e', '2026-01-15', 'HoatDong', 'Thẻ P.203'),
(29, 29, '57578e36ba20f68b0ac0903a4f5242917de4153a3526d0d15336f3d00fb04f2e', '2026-10-02', 'HoatDong', 'Thẻ thành viên mới ghép P.203'),
(30, 30, 'f96ae46da18fd933a2565a20da9f33d299fefe5c0aa02a3ab9143c44af16af75', '2026-02-01', 'HoatDong', 'Thẻ P.204'),
(31, 31, 'c566582e667783d6ce3695783af7a83a395c3b38fc029b720aaab4d8485ec94c', '2026-02-20', 'HoatDong', 'Thẻ P.205'),
(32, 32, '72defac89555dd486b0fb10a7e5871429d79ac22e1ba05651f967469ac86034f', '2026-02-20', 'HoatDong', 'Thẻ P.205'),
(33, 33, 'e4f4a7b02c0d0b364ab315c66ea037472ae7d887e7ec301d51d5e3b51006e9fe', '2026-03-05', 'HoatDong', 'Thẻ P.206'),
(34, 34, '69809ec53191ac288e3236d887a78dcf3e185659203e2794608807bbd5ed98f8', '2026-03-05', 'HoatDong', 'Thẻ P.206'),
(35, 35, '26ed351b47c5f1f5dc3800cd7ccde72aefa10f3031079dc7cc56e1c31904ef5c', '2026-03-05', 'ThuHoi', 'Thu hồi do Vũ Quốc Cường (P.206) chuyển đi ngày 31/08/2026'),
(36, 36, 'b8a5a1cd6383fa191f7390a574b1a255dbf19a6d372b2ece9d7a9c40cc547b88', '2026-04-01', 'HoatDong', 'Thẻ P.207'),
(37, 37, '251a319a6704f7533e6b598742545148fb5174576072c24a13ef2e6b0acbddc9', '2026-04-10', 'HoatDong', 'Thẻ P.208'),
(38, 38, '263af09e9f83ea219f73e50b92e08a6e549c26501f82f4883018bbce026417f4', '2026-10-10', 'HoatDong', 'Thẻ thành viên mới ghép P.208'),
(39, 39, 'fbe53a098fe9ec542a0aef8749a7bbeaf86b7cda75b61aa7f9acf92d38d96157', '2025-08-01', 'ThuHoi', 'Đã thu hồi khi trả phòng P.209'),
(40, 40, 'daaf240c26e2c60eed186bcfd1af9da2913b191c5b454b057b8a6289b47e6cdb', '2025-08-01', 'ThuHoi', 'Đã thu hồi khi trả phòng P.209'),
(41, 41, '95d9bce2a42013f493003cc321a4c16b5ab01420a8ee833954669b969bcb6da7', '2026-05-01', 'HoatDong', 'Thẻ P.210'),
(42, 42, '16587bce8604a3f23d223adf8054fb6b2ee6487ef394b2b85352aabec83ce305', '2026-05-01', 'HoatDong', 'Thẻ P.210'),
(43, 43, '741c769077cb6f298e99b7921807bff910d2ee1a03fd3fb36aeb3b2919afe20a|1fbdf58a26bd16727a548fe7e38be5accd39aa8a6921d33f6df3d214bee2b041', '2026-11-29', 'HoatDong', 'Cấp lại thẻ do mất/quên thẻ'),
(44, 44, 'ad4e13e6253dd1b5b74f1eb66cd3550732abedffb31a72a75f537ccb01d939b5', '2025-02-01', 'HoatDong', 'Khách ở lâu năm P.301'),
(45, 45, '32fe5a951f72b618d1449e29761849d67add89df3f546d2e50c1f16a20c509a1', '2026-01-01', 'HoatDong', 'Thẻ P.302'),
(46, 46, '99999ed238736e2dd35444a208492575e07c371523457c574bbd37588a46392b', '2026-01-01', 'HoatDong', 'Thẻ P.302'),
(47, 47, 'ace2457321800965479cc25cb3709a7c9c41339042043af06a715150303ba0ca', '2026-02-01', 'HoatDong', 'Thẻ P.303'),
(48, 48, '61f40abd7d7d5de1d867d657ba76f6d3231fe115a7642193963375246d3de63c', '2026-02-01', 'HoatDong', 'Thẻ P.303'),
(49, 49, '50500aade9a44111ca27dc2cb97b85d93dc05fb13ef567e73aed79f2e404f3df', '2026-10-12', 'HoatDong', 'Thẻ thành viên mới ghép P.303'),
(50, 50, 'c1fa3d78a25b188387f021aee624835573258d1bf9ed6a291b59a5d9a4605c12', '2026-03-01', 'HoatDong', 'Thẻ P.304'),
(51, 51, 'c1ed0565f4c0c2a2403d9a42fa0de84d3ff66f34adcf0987c25e040ff4f1d04e', '2026-03-15', 'HoatDong', 'Thẻ P.305'),
(52, 52, '581a3e73d15e2e5a2fb6edcfe62341e26f0dddf76235d639ddbad3b39473197b', '2026-03-15', 'HoatDong', 'Thẻ P.305'),
(53, 53, '1e861eab3475bac31d50f02efe59e210e541cf77dc3c5006f2a0bcd5084051a3', '2026-04-01', 'HoatDong', 'Thẻ P.306'),
(54, 54, 'cee3be39c9472f83b01e97ed19672ec8351ac9cea7c060c8978bf1768f9d8c08', '2026-04-01', 'HoatDong', 'Thẻ P.306'),
(55, 55, '64caff2bfde75fd8c3b7dbf5f2717e54c797422e4ea2357e2f80cd64054d9b11', '2026-04-01', 'ThuHoi', 'Thu hồi do Trương Minh Khang (P.306) dọn đi riêng'),
(56, 56, '6eec5b37bdbd4efd9115206277f64c83b5e99ac4353d210e73ca6d70a4bd23d2', '2026-05-01', 'HoatDong', 'Thẻ P.307'),
(57, 57, '3cab2507a8c324e2bef14f0fef97b35832283bf7974e61983189ebbb47fefd55', '2026-05-10', 'HoatDong', 'Thẻ P.308'),
(58, 58, '34c78a98251e5024ea80db4e3dd4e8d5e444f832021966d6bfa07b3a6c58096f', '2026-05-10', 'HoatDong', 'Thẻ P.308'),
(59, 59, 'eeb5d8c30237ee0cc93c9159c9675a39e1b919b6c60a64827aca7a68c97d122c', '2026-10-14', 'HoatDong', 'Thẻ thành viên mới ghép P.308'),
(60, 60, '59d6d9be3d9bd2c2273aeeebab60b7bd87a7012cd32b943b56f1df9e35c2b21e', '2025-09-01', 'ThuHoi', 'Thu hồi do trả phòng P.309'),
(61, 61, 'e16c10d572b700314cabe9102a56fb9879f51208afdb4766f869ec55e0cb823d', '2025-11-01', 'ThuHoi', 'Thu hồi do trả phòng P.310'),
(62, 62, 'be61600188dc53945f0df22b7200ee3a5bcb122298575abb1889966dd40c1e5a', '2025-11-01', 'ThuHoi', 'Thu hồi do trả phòng P.310'),
(30006, 19, 'af96433a4809034385d491d13b99757239b2c61bf4cd3b25ed73336222e78a90|ba3c0e2cfb579cc81cbb76f7c60a07fcd0177299d46224b1da2846aa5ec456d6', '2026-11-27', 'HoatDong', 'Cấp lại thẻ do mất/quên thẻ');

-- --------------------------------------------------------

--
-- Cấu trúc bảng cho bảng `thongbao`
--

DROP TABLE IF EXISTS `thongbao`;
CREATE TABLE IF NOT EXISTS `thongbao` (
  `MaTB` int UNSIGNED NOT NULL AUTO_INCREMENT,
  `MaTBGoc` int UNSIGNED DEFAULT NULL,
  `NDGui` int UNSIGNED NOT NULL,
  `MaLTB` int UNSIGNED NOT NULL,
  `TieuDe` varchar(200) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `NoiDung` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `NgayGui` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`MaTB`),
  KEY `idx_thongbao_matbgoc` (`MaTBGoc`),
  KEY `idx_thongbao_ndgui` (`NDGui`),
  KEY `idx_thongbao_maltb` (`MaLTB`)
) ENGINE=InnoDB AUTO_INCREMENT=210002 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Đang đổ dữ liệu cho bảng `thongbao`
--

INSERT INTO `thongbao` (`MaTB`, `MaTBGoc`, `NDGui`, `MaLTB`, `TieuDe`, `NoiDung`, `NgayGui`) VALUES
(1, NULL, 1, 1, 'Thông báo kiểm tra thiết bị PCCC định kỳ tháng 10/2026', 'Chủ trọ Nguyễn Thị Quỳnh Dư phối hợp cùng quản lý 3 cơ sở kiểm tra bình chữa cháy và lối thoát hiểm vào 09:00 sáng Chủ Nhật tuần này.', '2026-10-10 08:00:00'),
(2, NULL, 2, 3, 'Nhắc nhở bổ sung hồ sơ gia hạn tạm trú Khu 1', 'Các bạn ở P.102 (Lê Văn Hải), P.104 (Bùi Gia Bảo), P.108 (Lâm Thị Kim Ngân) đã hết hạn tạm trú, vui lòng gửi ảnh CCCD/VNeID để quản lý Trần Tuấn Nghĩa làm thủ tục gia hạn.', '2026-10-12 09:30:00'),
(3, 2, 11, 3, 'Re: Nhắc nhở bổ sung hồ sơ gia hạn tạm trú Khu 1', 'Mình ở P.104 đã cập nhật thông tin trên VNeID rồi, nhờ Nghĩa kiểm tra giúp mình nhé.', '2026-10-12 10:15:00'),
(4, NULL, 2, 3, 'Xác nhận hoàn tất đăng ký tạm trú cho thành viên mới ghép phòng', 'Quản lý Trần Tuấn Nghĩa đã tiếp nhận hồ sơ của bạn Hoàng Minh Hiếu (mới ghép vào P.103) và Phan Văn Kiệt (mới ghép vào P.106).', '2026-10-13 14:00:00'),
(5, NULL, 3, 3, 'Thông báo đã gia hạn tạm trú thành công Khu 2', 'Quản lý Phạm Văn Nhật Nguyên thông báo: Các phòng P.201, P.202, P.205, P.210 đã được Công an xã Hưng Long duyệt gia hạn tạm trú thêm 1 năm.', '2026-10-14 15:20:00'),
(6, NULL, 12, 4, 'Báo hỏng vòi sen phòng P.105', 'Nghĩa ơi, vòi sen phòng 105 bị rỉ nước mạnh ở khớp nối, nhờ bạn báo thợ lên thay giúp phòng mình nhé.', '2026-09-25 18:00:00'),
(7, 6, 2, 4, 'Re: Báo hỏng vòi sen phòng P.105', 'Ok bạn, sáng mai 8h30 mình mang vòi mới lên thay cho phòng 105 nhé.', '2026-09-25 18:15:00'),
(8, NULL, 3, 2, 'Nhắc thanh toán công nợ hóa đơn tháng 09/2026', 'Phòng P.205 (còn thiếu 1.000.000đ) và P.207 (chưa thanh toán) vui lòng hoàn tất thanh toán sớm nhé.', '2026-10-15 09:00:00'),
(9, NULL, 4, 2, 'Thông báo đã có hóa đơn điện nước tháng 10/2026 Khu 3', 'Quản lý Lê Hoàng Nam đã chốt chỉ số điện nước và lập hóa đơn tháng 10, các phòng kiểm tra trên hệ thống nhé.', '2026-10-18 17:00:00'),
(10, NULL, 63, 5, 'Hỏi thuê phòng P.109 Khu 1 Tạ Quang Bửu', 'Chào bạn, mình thấy tin đăng phòng P.109 giá 2,2 triệu đang trống, chiều mai 17h mình ghé xem phòng được không?', '2026-10-18 19:30:00'),
(11, 10, 2, 5, 'Re: Hỏi thuê phòng P.109 Khu 1 Tạ Quang Bửu', 'Chào Khang, phòng P.109 vẫn còn trống nhé. Chiều mai 17h bạn ghé số 854 Tạ Quang Bửu gọi số 0931493785 mình (Nghĩa) dẫn lên xem phòng.', '2026-10-18 19:45:00'),
(12, NULL, 64, 5, 'Hỏi phòng trống Khu 2 Bình Chánh dưới 2,1 triệu', 'Chào Nguyên, bên Khu 2 Hưng Long còn phòng nào giá khoảng 2 triệu ở được 2 người không ạ?', '2026-10-19 08:15:00'),
(30002, 12, 3, 5, 'Phản hồi: Hỏi phòng trống Khu 2 Bình Chánh dưới 2,1 triệu', 'được em', '2026-10-27 04:00:04'),
(30003, 12, 3, 5, 'Phản hồi: Hỏi phòng trống Khu 2 Bình Chánh dưới 2,1 triệu', 'được em', '2026-10-27 04:01:09'),
(30004, 1, 3, 1, 'Phản hồi: Thông báo kiểm tra thiết bị PCCC định kỳ tháng 10/2026', 'Dạ', '2026-10-27 04:05:12'),
(30005, 12, 3, 5, 'Phản hồi: Hỏi phòng trống Khu 2 Bình Chánh dưới 2,1 triệu', 'ở 2 người được em', '2026-10-27 04:09:19'),
(30006, 12, 3, 5, 'Phản hồi: Hỏi phòng trống Khu 2 Bình Chánh dưới 2,1 triệu', 'ở 2 người được em', '2026-10-27 04:09:25'),
(60002, 12, 3, 5, 'Phản hồi: Hỏi phòng trống Khu 2 Bình Chánh dưới 2,1 triệu', 'ở 2 người thoải mái em', '2026-10-27 04:21:02'),
(60003, 12, 3, 5, 'Phản hồi: Hỏi phòng trống Khu 2 Bình Chánh dưới 2,1 triệu', 'ok em', '2026-10-27 04:25:12'),
(60004, 1, 3, 1, 'Phản hồi: Thông báo kiểm tra thiết bị PCCC định kỳ tháng 10/2026', 'dạ', '2026-10-27 04:26:11'),
(60005, 12, 3, 5, 'Phản hồi: Hỏi phòng trống Khu 2 Bình Chánh dưới 2,1 triệu', 'ok', '2026-10-27 04:29:39'),
(90002, NULL, 5, 4, '[P.101 - Xóm Trọ Cơ sở 1 - Tạ Quang Bửu] Hư máy lạnh', 'máy lạnh không chạy', '2026-10-31 04:02:06'),
(90003, 12, 64, 5, 'Phản hồi: Hỏi phòng trống Khu 2 Bình Chánh dưới 2,1 triệu', 'dạ', '2026-10-31 04:09:03'),
(120002, 90002, 5, 4, 'Re: [P.101 - Xóm Trọ Cơ sở 1 - Tạ Quang Bửu] Hư máy lạnh', 'sưa máy lạnh', '2026-11-07 02:15:38'),
(150002, 8, 3, 2, 'Re: Nhắc thanh toán công nợ hóa đơn tháng 09/2026', 'Phòng P.205 (còn thiếu 1.000.000đ) và P.207 (chưa thanh toán) vui lòng hoàn tất thanh toán sớm nhé.', '2026-11-15 03:59:05'),
(180002, NULL, 1, 6, '[Hết hạn giữ phòng] Phòng P.110 - Cơ sở 1 - Tạ Quang Bửu (DC20261123008)', 'Đơn đặt cọc DC20261123008 của khách Huỳnh Tấn Lộc (0918223344, cọc 500.000đ) cho phòng P.110 (Cơ sở 1 - Tạ Quang Bửu) đã quá hạn giữ chỗ lúc 2026-11-25 18:00:00. Hệ thống đã chuyển sang QuaHanMatCoc và mở lại phòng về trạng thái Trống.', '2026-11-25 18:00:00'),
(180003, NULL, 1, 6, '[Hết hạn giữ phòng] Phòng P.309 - Cơ sở 3 - Nguyễn Thị Thập (DC20261124006)', 'Đơn đặt cọc DC20261124006 của khách Đặng Hữu Phúc (0909334455, cọc 300.000đ) cho phòng P.309 (Cơ sở 3 - Nguyễn Thị Thập) đã quá hạn giữ chỗ lúc 2026-11-26 07:45:00. Hệ thống đã chuyển sang QuaHanMatCoc và mở lại phòng về trạng thái Trống.', '2026-11-26 07:45:00'),
(180004, NULL, 1, 6, '[Đặt cọc giữ phòng] P.109 - Phạm Văn Nhật Nguyên', 'Khách Phạm Văn Nhật Nguyên (SĐT: 0383193061, Email: phamvannhatnguyen@gmail.com) đã thanh toán cọc 2.000đ giữ phòng P.109 (Cơ sở 1 - Tạ Quang Bửu). Hẹn xem: 2026-12-01 09:30:00. Mã tra cứu: DC202611275346.', '2026-11-27 10:49:44'),
(180005, NULL, 1, 6, '[Đặt cọc giữ phòng] P.109 - Phạm Văn Nhật Nguyên', 'Khách Phạm Văn Nhật Nguyên (0383193061) đã thanh toán cọc 2.000đ giữ phòng P.109 (Cơ sở 1 - Tạ Quang Bửu). Hẹn xem: 2026-12-01 09:30:00. Mã tra cứu: DC202611275346.', '2026-11-27 10:49:44'),
(180006, NULL, 1, 6, '[Đặt cọc giữ phòng] P.209 - Phạm Nhật Vượng', 'Khách Phạm Nhật Vượng (SĐT: 0338319361, Email: phamvannhatnguyen@gmail.com) đã thanh toán cọc 2.000đ giữ phòng P.209 (Cơ sở 2 - Hưng Long). Hẹn xem: 2026-12-02 10:00:00. Mã tra cứu: DC202611275248.', '2026-11-27 11:27:25'),
(180007, NULL, 1, 6, '[Đặt cọc giữ phòng] P.209 - Phạm Nhật Vượng', 'Khách Phạm Nhật Vượng (0338319361) đã thanh toán cọc 2.000đ giữ phòng P.209 (Cơ sở 2 - Hưng Long). Hẹn xem: 2026-12-02 10:00:00. Mã tra cứu: DC202611275248.', '2026-11-27 11:27:25'),
(180008, NULL, 1, 6, '[Đặt cọc giữ phòng] P.209 - Phạm Văn Nhật Nguyên', 'Khách Phạm Văn Nhật Nguyên (SĐT: 0383163971, Email: phamvannhantguyen@gmail.com) đã thanh toán cọc 2.000đ giữ phòng P.209 (Cơ sở 2 - Hưng Long). Hẹn xem: 2026-11-29 14:00:00. Mã tra cứu: DC202611275737.', '2026-11-27 11:54:18'),
(180009, NULL, 1, 6, '[Đặt cọc giữ phòng] P.209 - Phạm Văn Nhật Nguyên', 'Khách Phạm Văn Nhật Nguyên (0383163971) đã thanh toán cọc 2.000đ giữ phòng P.209 (Cơ sở 2 - Hưng Long). Hẹn xem: 2026-11-29 14:00:00. Mã tra cứu: DC202611275737.', '2026-11-27 11:54:18'),
(180010, NULL, 1, 6, '[Đặt cọc giữ phòng] P.209 - Phạm Văn Nhật Nguyên', 'Khách Phạm Văn Nhật Nguyên (SĐT: 0383198961, Email: phamvannhatnguyen@gmail.com) đã thanh toán cọc 2.000đ giữ phòng P.209 (Cơ sở 2 - Hưng Long). Hẹn xem: 2026-11-30 11:00:00. Mã tra cứu: DC202611279170.', '2026-11-27 12:26:13'),
(180011, NULL, 1, 6, '[Đặt cọc giữ phòng] P.209 - Phạm Văn Nhật Nguyên', 'Khách Phạm Văn Nhật Nguyên (0383198961) đã thanh toán cọc 2.000đ giữ phòng P.209 (Cơ sở 2 - Hưng Long). Hẹn xem: 2026-11-30 11:00:00. Mã tra cứu: DC202611279170.', '2026-11-27 12:26:13'),
(180012, NULL, 1, 6, '[Đặt cọc giữ phòng] P.209 - Phạm Văn Nhật Nguyên', 'Khách Phạm Văn Nhật Nguyên (SĐT: 0383198861, Email: phamvannhatnguyen@gmail.com) đã thanh toán cọc 2.000đ giữ phòng P.209 (Cơ sở 2 - Hưng Long). Hẹn xem: 2026-11-27 14:00:00. Mã tra cứu: DC202611272619.', '2026-11-27 12:47:13'),
(180013, NULL, 1, 6, '[Đặt cọc giữ phòng] P.209 - Phạm Văn Nhật Nguyên', 'Khách Phạm Văn Nhật Nguyên (0383198861) đã thanh toán cọc 2.000đ giữ phòng P.209 (Cơ sở 2 - Hưng Long). Hẹn xem: 2026-11-27 14:00:00. Mã tra cứu: DC202611272619.', '2026-11-27 12:47:13'),
(180014, NULL, 1, 6, '[Đặt cọc giữ phòng] P.110 - Nhật Nguyên Phạm Văn', 'Khách Nhật Nguyên Phạm Văn (SĐT: 0383199361, Email: phamvannhatnguyen@gmail.com) đã thanh toán cọc 345.000đ giữ phòng P.110 (Cơ sở 1 - Tạ Quang Bửu). Hẹn xem: 2026-12-01 10:00:00. Mã tra cứu: DC202611307516.', '2026-11-30 10:06:03'),
(180015, NULL, 1, 3, '[Tạm trú] Đã hoàn tất đăng ký tạm trú phòng P.308', 'Tạm trú của bạn tại phòng P.308 (Cơ sở 3 - Nguyễn Thị Thập) đã được xác nhận thành công, có hiệu lực từ 2026-12-01 đến 2027-05-10.', '2026-12-01 20:11:01'),
(180016, NULL, 1, 3, '[Tạm trú] Đã hoàn tất đăng ký tạm trú phòng P.101', 'Tạm trú của bạn tại phòng P.101 (Cơ sở 1 - Tạ Quang Bửu) đã được xác nhận thành công, có hiệu lực từ 2026-01-05 đến 2027-01-06.', '2026-12-01 22:42:39');

-- --------------------------------------------------------

--
-- Cấu trúc bảng cho bảng `thongtincanhan`
--

DROP TABLE IF EXISTS `thongtincanhan`;
CREATE TABLE IF NOT EXISTS `thongtincanhan` (
  `MaTT` int UNSIGNED NOT NULL AUTO_INCREMENT,
  `MaND` int UNSIGNED NOT NULL,
  `HoTen` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `GioiTinh` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT 'Nam' COMMENT 'Nam, Nữ, Khác',
  `NamSinh` int DEFAULT NULL,
  `CCCD` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'CCCD đã mã hóa AES-256-CBC',
  `CCCDHash` char(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `NgayCap` date DEFAULT NULL,
  `NoiCap` varchar(512) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'Nơi cấp CCCD đã mã hóa AES-256-CBC',
  `SDT` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'SĐT đã mã hóa AES-256-CBC',
  `SDTHash` char(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Email` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'Email cá nhân nhận thông báo/OTP đã mã hóa AES-256-CBC',
  `EmailHash` char(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `DiaChi` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT 'Địa chỉ thường trú đã mã hóa AES-256-CBC',
  `NgheNghiep` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`MaTT`),
  UNIQUE KEY `uk_ttcn_mand` (`MaND`),
  UNIQUE KEY `uk_ttcn_cccd_hash` (`CCCDHash`),
  UNIQUE KEY `uk_ttcn_sdt_hash` (`SDTHash`),
  UNIQUE KEY `uk_ttcn_email_hash` (`EmailHash`)
) ENGINE=InnoDB AUTO_INCREMENT=469496 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Đang đổ dữ liệu cho bảng `thongtincanhan`
--

INSERT INTO `thongtincanhan` (`MaTT`, `MaND`, `HoTen`, `GioiTinh`, `NamSinh`, `CCCD`, `CCCDHash`, `NgayCap`, `NoiCap`, `SDT`, `SDTHash`, `Email`, `EmailHash`, `DiaChi`, `NgheNghiep`) VALUES
(1, 1, 'Nguyễn Thị Quỳnh Dư', 'Nữ', 1985, '6b3cc64aa0baf61dd4f05870b36449bf:01b7f361a81d7621643c007df5634d50', 'fd742d469f9949a0e1ab1698508443abdb0b3b72c7933bcaaa17d89d721db748', '2021-05-17', '83d688f1ac65ac240bcfc7ec5f7f9dd8:997fffd2b62ad786616ae99781f32a62', '68f097d92173bce789b6d769e44eb1dc:105fba88580da4369510449a17d31322', 'e58adef7f7d2fc663683ad721776779e2ca2afd21e1407c0bc1904206d309077', '154eab8eb268436fee8b2d489708f39b:9f49fefcc0fb52a60aa92a49a4a5a564ba10e9aea74a136d7a936dbc9c550907', '7f8b8122cc45340e4169ab7b5477d3a383973515ece7d8be7ef2dadde0a23e19', '1ce3e60a4fa2332cd28b68d28711b220:a3275570e81c3c9484beb7427c8539149ef2d53d66dead141e5f63ad24a158e278e653d4d0332f25858a4f9dd1cb9f43bcb5179c6a7802629a2ff91f36eb0e81970154c5419a734d2125c83280610ce2', 'Kinh doanh nhà trọ'),
(2, 2, 'Trần Tuấn Nghĩa', 'Nam', 2004, 'a290cfd42d2df7e0c31386e954d69c86:807a938cec8cc3873abd1ad67969e115', '870427439443e06b18d4146c79598a4486c584262cfcba55d9cca5c163ad266a', '2021-05-24', '30fc9d8cc5fd7545cc77f850e08f80e5:1b9988d138204b5ec9221ede3f3b7215', 'a89d443848b0ddc8a6f76592701b44e2:94b03334c3c15f2bf631d24723957b7c', '12704a72a0a854278857bf35e2e0d94a94a107e7920db33a953a1ca39c71617b', 'af530fabb3ccff8149cc2a7676282b48:20e432bb32c7f185f213f0059f15584daee789ebb87a84a909effdacde674110', '65bee640fd59b34488885cbc8721b69eb92c782ed7c1007a0882bb09b05f9581', '1a63af1db4bb49ed652bfa1601c154a5:8f480e7243ce2c2172908f343f9454899efe7fa1088cacc64417810e85b92c2f08b2317f6ee572deb7380520aefa7cfe', 'Quản lý nhà trọ'),
(3, 3, 'Phạm Văn Nhật Nguyên', 'Nam', 2004, '4d5c6f862e9be32a22b6a1ebbecb6994:9ca0416b503ba9b4311ec9df23a2c71a', 'efbe67bbdaf67adb46916f73c3ecf38989536cfe7e776164fc4d5f0492953f0b', '2021-05-31', '045a1a11d868322218ccd8800c9b9e1c:918c75f62b7d93497f843c2b545eb384', 'fbe8ee3482359e0075eca2eb5fda838f:dffb6a9a0aef75d44f234698464c08d4', '9c93dd7e7b396bb46fd82fc2231d59ac247e556272de4f044ce6c5b9e86306dc', 'ca04a1e41b0274caf254c891006aeee2:2473e5321c49e7efb8ccc4f20baa0ad1b5cd052cef5e8c44e31b6c6589280675', '3bb78e1e953b3afe12a972859283bb95eb83b2efdcbe92418e292c826398320f', 'aabbcc1f0369b45227762f6cb499ad1d:59c3db5562f34120ed5ccdf70425df68cb8ea3a4f7e11329e3f213c38d655113a762b706693aa7c7a6a69274478127450c9269cea5c9bc049c639d65635467f2', 'Quản lý nhà trọ'),
(4, 4, 'Lê Hoàng Nam', 'Nam', 1999, 'eb688a6eadcabf85157b6ee1292de780:7c8ed2f0518856e3ca470b1d7d11193c', 'ca2e9e6ca9a12ee088f2def190710e2022b33fadc223459dfda754e407a9794a', '2021-06-07', '199e552deea1269ed12c03d9242a3e9b:1f0d9955040d4cfed2894f494fef5c5f', 'af5f1f1787f65466fdbc66d7faf38512:ebce3d4ebbf0bb30b75c461caa3cd38e', '8575d6efdfb9c06ffb2f868622135c083a0e1eb968e03ab21302658549446945', '7e13037b56133e16b32f1785b5cc047f:b08fc60a6eff3945a8c75ca8dfc41b75007a6e2b4d242a23f64eaead583b584c', 'f6f0e5d7cbf27cb1ec646887ec55749d17234c715b0394952bfafcacab30bb22', '733ef2f5190ccbdc8dbb9fba42662aaf:410a2986567f52eb7a979d8fd320f7322e74488bc09d76f130a2207dfeafecd8ff755d20a4af3dfdc6c8049fe076cb292a178372d866b825e0fc362a511eb148e0b680cb95ae9dd0af7cfc68637c49d4', 'Quản lý nhà trọ'),
(5, 5, 'Nguyễn Minh Khôi', 'Nam', 2002, 'e5acecff3f573d85f4d5a4bd04a9f3fe:f8acacbf7053e0dc67172628d511d4ec', 'a076ef952c8d9e5a51cabe887a946495e44a9fe6f39e79962faa3b16e55e991f', '2021-06-14', 'f3b827bf19c089d2b045fd81b952edcb:8d97167dc6c03cfda34028084c88b28c', '4824bd3fcb424dad118949540a310b1e:51b11a30f2d5227bbd69caaebd86e955', 'bf311eb045428d787f52be2764ddc4d5c9434d38fc190c9965bd3e774bc289ed', 'f7ac3237b364477d872c2ede7457b958:203ea70fe7e8aab036eae68262b1a9e1a6db4157573e0961ea9b4279240c2b07', '292d36b2bbeff7e96dfcfd2cbb0732773afbcf23c86cfa2871d2674915feb349', 'c79acf361012173e65724855d2eb5095:9439d1fd83347036ea045b3a964068bc58637804f8738742f11639700cbd8ab99eaf4e33371184493062bc1c0c2abaea36e1abdcd82a8154bd2655e93b55f5dd', 'Nhân viên văn phòng'),
(6, 6, 'Trần Quốc Đạt', 'Nam', 2003, '850d250a6262cddcc5edc3ee19135fdf:249636db7b15b97b3bcc50e5419bb178', '3541b9869138cc67dd6f09280925738b8e7424eb74a7344c08218fafbf1066fd', '2021-06-21', 'd8264bd75bcbb27fca04492f492b6912:0704595a16d1a4a4c513e0f75feda8aa', '1a2df9db5b50035ca926488d03adbab3:03bdec590ce2d938f1d0591a5b1bf38f', '3fdef27ed71808e60b074865919ab2211bec45b5f2789b1069822c87f248f9e4', '55fb18f908815d504279a56b59e15d88:bc37849cf38f847637d9440866612f271b65a9a56cee7d1421740f4ba0cef475', '0fbcf8fb1da440753fcb27f7dc025cf18d7e1656da0c4cf0e74247eb61dad51d', '2cc8ec761a871954386a01be2faf3637:f036e9c2f4ef2aaf3bf5a781410021d55c813406fe86a6fa425d86bac636abdf512c3c2ff931b970929fe6095d54629b06784ad64e2bee2d340b09003ec4b2e1', 'Sinh viên'),
(7, 7, 'Lê Văn Hải', 'Nam', 2001, '116fcc136eb47909dbe196d9d4730490:3dcd97389fd1bc50848e7abb896e90df', 'd1130d2ca7f7f2cc85dc8e5d53a9bce37bf1e101fb805cde29434c17540bf807', '2021-06-28', 'e2c600a9f8e148d0de841dcb6f62db89:a19c640c874751502b10957c7d07c47c', '7efbd80376ac7e796f64a49a097b7b33:fcf8482aa3936b5210109bf5c36fd3df', '2a18044106e7908bd38a7166b46c97bbf8eb7655b8d744e9b6618a7e4eb6c2a4', 'ac0f2e08ea8fb24fc510957dbc7b0bfd:f5620a493eeced7a5c81724f8ea94eeb799d80258d7c070bda4f096bba12ce47', '9e0f72b5b7b719adaf2a178c0c0e0d2f86ea5b7d27e65d07786069816bcd812b', 'aeba8f6433ecfbc02bf9b105bc9a5473:055edb20a8e1c20fbc4108e7a87e7aa03e3bb37856b05c4dbf4b049a87ca3ad27d2a1ec56125091a08728aed5b30e79f783b0c28fa6fcd30d4ba580d9fb99869', 'Kế toán'),
(8, 8, 'Phạm Thị Minh Thư', 'Nữ', 2003, '8f47ca9067ec818ee86874eece19fb2c:432a4fa999cbac683d91628e314f3112', '5bc8c83cbd8ea27e108ba1cb0d1f14b40bf8a88b1c4e2e62e760d57d10d57aa2', '2021-07-05', '0ce1fa605a65b054b583121567001262:6f622a1540946f4ad622cdafc07dcd16', 'e612b71897f69e957f5f956ccc682966:2e54d199c6708aebbc8868130b8e4c70', 'd8a489fb072a137a2c821ffe425343487c86f6ba40adaa992d332893749b1858', 'e42c727062666ae2387b153451a17be7:40f1721350af290de6eea61dfa5d885f495217da47d9900f4534b7356f75f799', '2a2eb5687a494e456c6aa3ed3d892a08c2fecc45122372b3c34b2653dcaefffe', '4edcac9dcc38c76d8f7eaae101f6634b:dc9c748b11877ab406882a47534b37b90999dae74f02e38a81061bb39d34db52d72646bfc348bc12c1303f3464d8757ee92e13a665dea925b943bfced96e11b0', 'Sinh viên'),
(9, 9, 'Võ Thị Ngọc Trâm', 'Nữ', 2000, 'de39e308aee624b2a9f5eb1aecf3bfd2:626f82ddcaf6af570a4714d4a0f2e660', '67522f360af4a92eb26f698da15f076b4859d861c22f6f58398928d4f76d17b7', '2021-07-12', 'e5534dfb77e6c87eaa8806034938a3c9:06e2ab8964f2e4039935ff14ab5893f6', '43f02e60ca212feb6eb5fe8d62304255:356f4b129d50e0b951afe91df20dd877', '6e9e34bd5ad16cbeb2c9602e5146c106d1555467832b06c1fba64776f1b5ac24', '6f66af7814e57ed70554ced693457606:1f5971e7498f636246e20cdf40f1b442ee1f6a532724b914f305273aacad79a3', 'b62fca17b0d6f0ea5d94ae5a6a47437c37f39dbdc5cbd3d3263ca95fd0eaa47f', 'f3597b0c1692a9eb23e712fa68fb8bdd:d8a12dcaabcc293b7e853b350d6bc923504e5418b330ae7ca973305166afc1e6253ace90ca2eb127bd8ce866b7fb0e0c0ef41bf43dee3f661240dcff15580ea9', 'Nhân viên kinh doanh'),
(10, 10, 'Hoàng Minh Hiếu', 'Nam', 2004, 'a5aee260293ecbfdc9e9aef6f48370df:f8e8e8addccd31387f63dcca4a122511', 'e762810ee719d3dbe8607414980b8c34f41027e7f57cb6d27601ab17120b1334', '2021-07-19', '8c9ce9917aca00b236d3bd901126772f:cc04e9ec6901fb1936e6e40a0c72228f', 'bca1ca51e251702e8321017e88470a35:906781b57423c2108e25466902f03ef4', 'b6e6833e92de5ccd93a6cceaa66d48c0773241aeae55daeccf4281f798344506', '22d62003d3499e4b33581a1efe0464ad:fe42e41323fa3e806d8d072beee4a0e0989278ef362e6ac5ee692dab37958430', 'ce27343253d5bbf194f860936ab57ecd67f833c5f2c261870d5cb2634a57c899', 'f2ff70045c19b418d082d24b5dcbf219:d3d274f5b4d39cba89be87e975ac022f262e8e52b6b7f4f2cacee07953862e50fe08219d188a687bff4eb92ee714ba85d8f1f15fa63f91547b8b2e1e22053dcb', 'Sinh viên'),
(11, 11, 'Bùi Gia Bảo', 'Nam', 2004, '4738a9464566e52a5bd51f1ba9238509:7185c6cb3ae9e86fb8e744e9c696a222', '72a1159325d544a35b6e602f10b0aa005848ceecfae10254b60266f51bc7def8', '2021-07-26', '50e36ddb5da79b11489a361f52effcac:61cf2bbef61ece9ed6efc3858a0eb1be', '39f55a6d04e5a833f0e17c2204f2152e:6e2be162790cb8f76c03c9cc8941fe37', 'af2cf6519d0e9e59322234d44e8921e083f56c52a841b68960bcc2f018f0b9ce', '4a13785574f418ae15efc4dfa5a7467e:4cf18842783f65b0554b709c1e04a3e04a95db49ef4ec95358b43308368ca919', '729835dc2d9e286353823af5859e85b0fd94a4e1de8582d66e1583276c0da58f', '8d13c5d10ddc839f649e480dc1343456:1f3a3ef629522b07b0c8f78b3bf3ad7910380e79ec06927820765a164285815110b33ceff199385a14cd112193b702b05db6d49cce0f966d72402fafdf434f6a', 'Sinh viên'),
(12, 12, 'Đỗ Thanh Tâm', 'Nữ', 1999, 'e43584a3d9636ac71d20a2677c364d66:bfe3e13f77b020fe155bf56e2be13486', 'e1fa846c3d723d6a62fe3a6c57c9a4e6e482d9a27e247ed16d2431b8794920ba', '2021-08-02', '162d24042eb916c1460122b025e2ee1b:739a881a256e09a8a7b6c69a5c24c519', '9633b70db999127048def8cd888804bc:fc49709dc6faba894a2fb666267fbf33', 'a81c59ed3949e08e75ac961518d0b0a6548b2beb1f830766be7ba6ef12aba829', '1ffa7f65a4f598595d12c83d8e229a2f:f66806d421618c489c4304c5b0899e0c03ff9c339d6c43622920ad7233c893c1', 'f59629e2bca5189296b34752cedddd35c62fbdbf563283e473e5687bef98b7fd', '9937f8dbe55bb21d013548f95b958e44:98d4928a5790f7f2ced849e9e2b0a9b8ead8a23a170b062040abcc63c3e8c0367415c58dbd982f4e759ebfa93ad2194ea41cd655b192d18df1d5fb2e808d69f3', 'Nhân viên ngân hàng'),
(13, 13, 'Ngô Thị Ngọc Ánh', 'Nữ', 2001, 'e1cc3f1c1f3fa30b2573671194599dec:8f63b519bc409df0edea9cc940f0121c', '1767f800ef0285976bd71ff88b5873a1d81334c747dad971777b1b7ddf674034', '2021-08-09', 'b62edb6c3960e8db4078af46098539b1:250818291e83f268c91efda6b39aa7d4', '364b578dfe2d7bcae2463a2d99c0b595:2f63e35167aa08fba53879a37ee86f6d', 'd05062bb94b0cdaffd1cb1ead961a68bed6525a17fccc8d9a7ef23f1df0c68bc', '02dae23760158b9032f2fa1b4eefa7fa:be81832d0a8d05ff1eba3d28f09762a52baef4cf5a636cf2f76333bd2b5293e0', '0360c8ae57a2b4343b047e98ca1c7d6cc7bbb7fc0edeace5b4b0c80b018646f7', '904d66d54f984d204e50374745b057c8:cb02b1127f306563ff92dbd508b823ad277a388a471b82eaa5e32fd624a49e9b7cf2ff2723bc1d46e4b9b0352706946a0cf564164692f4cff674f248ebdd1bdd', 'Nhân viên văn phòng'),
(14, 14, 'Lý Đức Thịnh', 'Nữ', 2002, 'e19dc86d0c095cf0ea04f7b0b7321679:d76b18a58570a538b36edc3a1836ed39', '5ec786484be6c11b447db9e260f820eb8a5581eaaa8a4c97d692b20ed3a47484', '2021-08-16', '01a96fb5ed2f29146f64f0c29e66eb88:20fc16445dc438246e0b47d4e7011afe', '2568fa8e1989f9bae499098cf1222f04:050e46b03609037da62b332702f48f7c', '3fba2dd6f72f77692ab319a95f4e42b30104c99409866677b83c7ff8d074293c', 'c9239da971f2203dfe8c9cdd4f0fd6ea:03f27178d201c58f0b7200a84ea5623a090a207dadab90361a03333f85fb7b4e', '7d8428f81735769dd6dcfc2c0c2382c35a7ebc453964e06f728264ded884de7c', 'fb18240eff6550c88b069d6297ff3551:7bb2cd08e3c4b21c87666da2594af02923ec98eb4a601544f697b6464d1346454d9617eed77776e2eafda5e13f8c79ec2c514f12fe645d4cbd610657b8db45dc1bcbf54a0eec6010e6e26260022d0755', 'Công nhân'),
(15, 15, 'Trương Thanh Thảo', 'Nữ', 2003, 'c4e668baec491819d0fb8a76624002e6:82527f640c7ca567b5b8c7195a7459b1', '49e8a9c61a7bf086721952703b1a053813b848849dd4d139be0fee0e56904b9a', '2021-08-23', 'ea51bc5ae8ce2ddde4398c43ad9e0eda:37dba00f5e0b356593838ff89124e2fad24d7aff4569085dacb75bafd1b71ca8', 'd4fd893d536f7a50b0f4c8f71eb42d64:061852687172771e035afda5e52cd31f', 'bb15e47b7a4c57de33d8158a99a17d12ebe4d0fa99abb3268c9c5cd2331bcf86', '668f7885c0fd5ac5629e2af9dff4f603:7e00f51473799463e02175b479735412b5ad1f9f06e7d1674b24d9ccca79de33', 'dff2c282bb478e3f63c4ff851f262443a7ad0f5ba583f13a63af92e7d8b4a476', '0575a1e83712d645ed9e74a38bc37023:584979e8dd3068a13ba1e4e90d55f5941ff047ce28b3bab22953582e9ce5215d73bf25b9689fcb8740d8da1b7a1ca6654960fc16db2fb8fcc74eb2da7e0c6d72a40c147cfde54a058dcd366b642977d0', 'Sinh viên'),
(16, 16, 'Phan Văn Kiệt', 'Nam', 2005, '4bf493d7e0198c3cf17b8f2ef3219557:f9b5c02256720c65c59044802541b951', 'e9125ec9cb668c4734ca0ced4403e6c76b04910a19ac37ba66a3d65b29676eea', '2021-08-30', '9f0c18ba700e39046dd13ec872060502:6248dfac2956cb7c18a14c777584dfe4', '07b2a256598fc4435ba6fdf5d4fd9eb9:f32add247285010ed4a0e21cc3ec1f74', '12e8188ad356ddacd5d246f0a182521327b26c4bbd56d785a32a6b88b6978945', '47d50a40af2f0ced9dd8f9a21e6a58c0:88ae61eecbdfa26d786e1bac3f050f187696541eafb76e332a58b733933ac563', 'bb033a2645b5096ff6cc9924bf56f5ad6444d7d82bbb8c1bb6ef143a41e354b1', 'c8b17761e5df39baf71ab94096f506e4:5f8046447bcf3ab7714304a7fd2f8df1cab5368a40b365cf2b3491a5516cf47742a48e59b77545e0c4baad31aaec63ec26218ee34a6248371a09eeaee3f9a353', 'Sinh viên'),
(17, 17, 'Vũ Thị Mỹ Linh', 'Nữ', 2002, 'b954b262ea47b74546e687b1333285c9:9fadfb18af5bf5ee1177717ff0bdc96a', 'e7930ed15d831143f346dcba03b234bbccf5ec321c6db9fa9d8fbb5301b85540', '2021-09-06', '91b47a0b6639c89118a614b17ef93dcd:fd0b95f1d269936760af7f485c9746a5', '0351ead2a504d1473ac430c36abc9fae:75fabcf4b169613fdd8a381f0d330742', '4e9ed9ed2403f473e6eb9f3cea4ef613b11aed92daad9941a7c395f390868d9e', '29ef2d66976e239b88a1242ca85ff23e:152e8c3e4d43fe91a0ce0b11566e469e696e76e91857236d7301a144323f7190', '1dd683c79dceafac2b593898de78cca1216d4b7cd39b8a1bed8df3bae4272a52', '06f99facd3a9fcb49b026a9ab309b76b:af9e595f857cb44c59714fac40ac7757f5e942bc9b93a741e94496bd266579cfa6f28b5c2e1ad414a54f962f359897e9018d677c42df1b49bd322e2785e874d6', 'Điều dưỡng'),
(18, 18, 'Đinh Đình Khoa', 'Nam', 2000, 'd07516e773157cc708cd62703cceec44:ce961356bd737b28e78a5ea7af019034', 'eff7ac24b9427da50d8fb9624e29470bd1fd46c5b2b8a77388493c53ab03f8a2', '2021-09-13', '02873ff3abebbf99ab738720b2b94512:b364bde08bf54e09f1efe76d6898dbe7', 'ac4db6552fabd926adc9eb7227c8e191:4987c240ad7190f868fc008910aab4fa', '255f0321f6932e55d233006d16aff11a5454a1f9db40cc29b953f7674271a07e', '0c3944be88e1db7e23c619e9c0cff9ca:7d7f074f301a2fbfbd3f538129aa4b8c8db5929b585ce091e30b300ecccf2a5d', 'fa15a0fb96e2b76de781ac8fa15520d7cecb3cc51fed8bc5645c94e48385f5fb', '0179e3ab0b3d6404207c587723580fe3:9f890293c8c618e20cfebca47e570e90bd2a21392b370d9595b7ee532132016a05afb455bf7fd9d4d302d880bf1682b3d9e832e4d3244330942fcfe5aea54719786b5237ec7b145fa5f0ad6888b3afb3', 'Lao động tự do'),
(19, 19, 'Lâm Thị Kim Ngân', 'Nữ', 2001, 'a392ee2216506ee6d0e09832a46af714:23eaac1a0cc9075e68d80a429986d4a7', 'c68314be4aa055ab14ecd7d419a8e5bec09791b4355277c0a73eab0d9c4c2c2d', '2021-09-20', 'c6a6dbf2660c664dbc2bea7f302cc987:6fb1772d6c0f1e707f0eb34769e781a7', 'e3423fdad56a1c0f11e8d320a028c3a5:689162986ae56111a51ec46393dde54d', '76e777b0d019b89485150bb84ab020916f4070019c43a49461e3323ea8f7120d', '1bf148bb0e0f89b1aea7c4c6b59333be:cf7b4f025eb205ba60c997872c5c25b94d03774a51f56fdd7c7eb5f685634c16', 'b6302685b687802be61a4a3fd2ec15ef2f5dcf2583b91e572fc9b163d3553ab3', 'db85df058fdceaf3320cd92b9e47248e:5f8e1b2dd7cc3d05a226ebc857675ce1d9d69a2a7705ed1bded0be07c210b7a0cdce82b20e6faccf3aef2f040ce25cecd227f6c09f75d2dba514ba1e14d166ad', 'Nhân viên bán hàng'),
(20, 20, 'Mai Quốc Huy', 'Nữ', 2004, 'c38ca293068e379983c4b85e109f221a:96718cd950b174419a5a069741265458', 'f22ba0c525b27eecf873a39575ef2ad0303abb76d94ba9659d52e78da1518117', '2021-09-27', '21959cda5a0dad840d11ca4d6cea3a56:ed26ba842f0453a40b8c94f7ec566088', '648cebb962047736be5b4ffbbf7a7feb:2ed20a20a54b0cf12a3df0e9e37a7103', 'ce5e3f1893a7de46c977f30102951fd47afe65814a1ab3c6a6d062bfe2317fb9', '40708ebba457a3fd4bb038b1102f1998:488f225701bf2809f5ef7d56046c2cc70fcfcc3553787d0462ab2871341d23bd', 'c5b5924a62ef66ded2b206173a2b2b92d923ba1d63cf9a475ac27dc611fb4c37', 'bf07c7572ecb258328dca67d54edbc59:8320bfa3888f275daff5b228ea449ae376d3522c0bb4693b714c348866baa17ec6b5fa2b69f492969277ea6ea2ccf2fba22e66a96da42adc0a18871117916575', 'Sinh viên'),
(21, 21, 'Trịnh Thị Yến Nhi', 'Nữ', 1998, '1d4a18dd05e618ec028fc3368fca5a3e:b209dc6d4e710406ac8fa13832fcb0c3', '3fefada7cfa9f26461bf44ff78d1005d0eb69295ed5299c740e3925f914d4b97', '2021-10-04', 'b36c97925fe56111d62573aa1ea2353c:9386ed707e4b391e37737f4ce388d9bf', 'abe2d33ef57d579396fc8407070ee6a6:52d523bbc451f9308e4b7cfa192b05b6', '8bdcfda9e6746e6049cd24e54d045e1c468eb95f6335d0cb3c6fe2c299c1ac17', '4fe4bdfa3f1a4cef58e1319b31580ba7:5eb8a2df7aa914847cfe07ca4f03a48c7f6badced82f9ec245fec9593525b66e', '4188d9b042bbe19288ca26a910fc59834204355f5738c1081a8b123ddfd688c8', 'eccb20bbdd6f5a4d28c9307e5c748e96:668df5d590009f191b3773a2fe1bb6a530c978770bc00760e408476d4e8b394983f340bfd0b24e60f2731a964aa0f39727669f6da6e7555b6cfc9637c9bf1123b0256644ac8b0d309d977b6897762d0b', 'Kế toán'),
(22, 22, 'Hồ Minh Quân', 'Nam', 1999, 'aa6c01edb2e498b88dc1ee0070e5b04a:c933ca7efa51fc60fb6c86c6cad3fd77', '021b2a092491d9267bffa9bf06c1a9ba0cf1fe6e798135b46ef1e7e1f14e6747', '2021-10-11', '67e30e8af4418e0a3819cb90f591487c:511ec32852647eb78924656814fab2ca', '124c44c00a2b31ae6122afafa7c64c76:77afdd529fce306a5e9c72a75c4d1c85', 'd4c7a140b6b8ca07a10932afd9975b7fbb2081a9d4e34222aa5a649d1e6576a7', '1baa28f3b799baeda4fd2c4034487bef:dd48875c667cb795cb701c7d784ed58ab3cc6a79516f68c839da8891978308b0', 'c6b4e3b3db1b2130759fcb716acf3853564b4604f0d4ad8e9d9333e9512173e2', '5d9a4c61088ab998e682c0f516a2838e:7b29a6477f24599ae0c436974e560ba51a2c8fd52d87f17528eaf5831c7178e8199a1afbbd341b2a3dd4981d82eca1d1acdc4afa8967e2be93a801a31e6bffc2', 'Nhân viên văn phòng'),
(23, 23, 'Lương Thanh Tùng', 'Nam', 2000, '22b69a0b95d7bd7c94fa938ec6bc2284:7fc666f9625b7a28763793bc609aa9b2', '420131b2755f6a7adea7859a889f16cf8d2c7a5930c8f98e59fcd701a0e33546', '2021-10-18', 'bc3b2aad260127d6de3bcf5cde4a3049:da0256bd7aab457086fb27dddb7e489d', '2eb8561dd98789a7021f4f2a155f1cb3:0e6f295f3a3190c35470dce38f923e27', 'b51661ef2decb9a48258fe4de4b9816cc80bed113205207828c7c4d929bb25f0', 'eae0e6c2aca1da6dcd9ab6abd2abd9e4:f81fb4b24a8d72959a0eb5d97be1a411998a5329af16872f22d7cd729e737b1c', '4874498e481d7981baa7a54599a5e9439a375d51163b3b2cf63edc37c742b01f', '6479218bea22799cb0ff2cc19268d91f:987d1055a65518cfb6a29828394381391da9993e83b1804767c7ffedb3681b677ab193f4e3c5c29ec81f130b5e09e1435e1c0e9909dc5754de732ae27ef2e84a', 'Kỹ sư'),
(24, 24, 'Châu Thế Hiển', 'Nam', 1999, '4698ca129678a02ce27e085646fef10e:230a689849f584dfbe8581d67c068550', '8107e9fb995c4121dd8f446411896d6ee5e262a7a688db2aaa675c092457d435', '2021-10-25', '8834586b5fd7b1a7d3f3ae0c88dfdf97:bc8827ca4dd59639f216cc5f3ae4a87a', '9c75df1c7d117d416365d24da3d414b0:ccf5be8258ade208c718befe6ab73343', 'e44383d30732927ee9b1e3d6d7e7093b287ad4b27143ec9e51333a9136d1a4a9', '268f1fcffd3bf0b2e1ceaab419e753a5:d9d3dee342cf3c2b22778d3d95dd730f9d5cb53029afd61f9009df383cb65b4a', 'be236b20e7dd113fec3119737f390bdad5b41cce071fef9cf72fc0ba8d3113f1', '5a0c6b32c607aa53c11f3ea20555a8d9:d78b3113a566ab0b9abe7e5256b2f9f2b366cfb769f6f1ac76c6a2b066f03df77b19a441d1a30b94b2380e31f637f6feaaf646475d117ac49efccc4c9c6e0693', 'Công nhân'),
(25, 25, 'Kiều Thị Tuyết Mai', 'Nữ', 2001, '413526eba15e3e1d6e0bb77cc18da63b:10f165d3a8e1fc8b047bcb0572903fff', 'd32d395ecc5cab46e73bf342f411d22770d8e2b47f4294e6878d513ef97a4d71', '2021-11-01', '2e5012d6e4f5ac20670a6c4a3a654182:5b0f3282ea40ac1c78743a9d34ed19b6', 'f842703f8fd95467a681c72068b91b69:89616df376a92cdb5823d076362d036f', 'dd303634523beaecc61a16cf231ba6d83967277b5c53612313e401c4199f2579', '797851f6470d779ac4a5a21050d4bd5a:7813da53921fcfd0d2ad8f48de5cb00f7b1e1870cd5bd19ada2e879799c3c232', 'e31ad136914deb7e17974e8e33b8fa8b0e63e338f269bbe3a7f1d80c4a670893', 'b6e94927149f38608d2b84dae759d313:245d8348d99ae81f651068129a63511f3b04ba80eb54a5308510f3578760215ad07137068a85d06cf940751dabf4d5c91071c08de9992c662f5a1bb5d0758a17', 'Giáo viên'),
(26, 26, 'Đoàn Minh Tuấn', 'Nam', 2002, 'f2535fc48f750bd55bddabdf2f0e9113:fb509d86acc3ee583a837d117a6359f8', 'c046aa17fe971d392889da63abeae782250b37fd4a5eb1a59d757d7287da166d', '2021-11-08', '5f427e48eb2a790de1db54319f34c5aa:ad93f6efd606c666d7414c17ed8988f4', '8d48105658561efd1355f72fc99b2fe8:5bfd190fe61f5e26240f422e4e7ecf14', '09d7de7ed19f84f108f9e50d44dbafe72cafdacea54dd88816b599cd9cc55d6f', 'cc96d3f2de5bd8aa90083de3b830922d:3808b937371befccec76404972cc0b60acdf401bf8313f36eaf903f76573b2f9', '31a640ab8de6e1dc49c91d689fb46cc58f685c2a12a58f3ba51e064aac53bfc2', '07f190831d01c9885776332c77b083d9:99cf2efb139e1d5af2ae8767e2c6599bd3da345d54a3cd2c3408c4a4c14e647b16b6d68d1fcf8c6efcde670e29a77f274a0bea44ab0b500cf7fa4454da842db9', 'Nhân viên kinh doanh'),
(27, 27, 'Nguyễn Trọng Nhân', 'Nam', 2003, '675d575e6f24b28301c4b402b8a3650e:c43bff0adfc21b23cca9c548d9ef868a', 'ae03660355a198162282a89902cae285328d7a9151093a03cc9da5fdd3158dc9', '2021-11-15', 'c501dce204a2f12805787a27c0196896:72ba287772cca153e0169bd134f9628c', '46f735216de633d22a19475061efb1d2:9124abf554bac72d762c9f1fbd4727af', 'd9536c3b18f4605c95669cb4b57336be51cda299048392800ce9b084c841e87f', '9383504ad987f4e1414c8f8afdb21a85:944a86929f7e0b984196b7d24edae07d591bba8d1a1bfc0ff649240889df747c', 'a0a82f1f5b3588415f072afd321662406b408699638ec146a0a16f8d3503fa1d', '68d7fbe9404ab9374c437f52f6c96154:bd2fa791e3a59205274d89f5d93cbe01329852bdd29bec72f178fc9bc85d24d64738bd212031b2c228a67201f3dd0f96cd31b371986d162b1b72b840bdde6903', 'Sinh viên'),
(28, 28, 'Hà Quốc Khánh', 'Nam', 2000, 'e90fce3ea92c9c39b5544c8de4c34c05:25ed04aed45583b4a15d5aebd9ac18f9', '0e2a10a012877ea782cac7621ff540db0d730e29feddfc15c9ab0fcdf134ca6c', '2021-11-22', 'a5be1292b066e3a74d77dbad86ab6d9f:7700afb6228cd25e4c2a95b4952bf3a2', '6107f2921cf0ba33f9989bc742eac4d3:c092cf128c12b057cd164da72c32a8fe', '5dea0b74348394b4954433f416418e86869a2abd47b8da9540ae22bd9857c820', '25c850e3702bcdfc5d34eb21a0c8d236:9cff945ceb7fb060cf6351838de2ad34041c23a50309e35c2ce02e4cfa9be084', '75ae392ecc58535d29380ee3cca8cfb522535c679cf5272d92f5dcacfa61a1c3', 'f386e01e93ac477551d1b6a9ff3d7e2b:7396b2aa814e4cd1400c04a1907ec2b67b2005cc20d640111c67903a603746aa1019caea08628896b49795bff271fd2ec700231c4104c7c434ed97f5791d6959', 'Tài xế'),
(29, 29, 'Bùi Đức Duy', 'Nam', 2004, 'cd5b29d32c314f8ba1c2b9c13fee7116:587c0b9832cbb6dfc6a6869e317bf8ce', '12454fcfa9cb037ad97d05671e7659e48efd33121072b64f184d30d8cd86c05e', '2021-11-29', '97918fa72394df9fac97bd796998bfaf:fc28a6a1921b52364edf9d95a8234799', '79337c013c78ec6a65911aeca344e4a7:fee03475e207bf73ce62e8707211bbbd', 'd93e5e0e44ed998241327350495ebcf4b2a6b639ed80a18f780ce6a6f6157780', 'f39434e6902da120c5e7bc0c123b3706:703661a0a5a63e27750596fdcf57e14afdd37cb5c7802bd2cd9c58da4c05f334', '6c6948e67153d85b180faa59115a408183518a608c4b1fa815fb807e8a45ef1f', 'f5ff7210ed4a0495e7a688ca33f39eed:993ad8a6ea874980816854146edbb1c1d5eef2a06cfa6e50cfaa35c3452b4903acccfb0c3faf249e737ac3605758b2e86392e0ace4bc4cf8b1436ece0ecc4f54', 'Sinh viên'),
(30, 30, 'Trần Đình Trung', 'Nam', 2001, 'e90b05ba81afb990a570b54c4ff11238:33dd2b5fdbe7cb919747942d3072206c', '04eb2d6cbba983a2f0047cc9dff705f0b2efbc4f7015c3e41b6186eb9d42f702', '2021-12-06', 'babbcb6ba4e997c84a866fcddb970a08:bcbdd8a2101473fa3393869ac039cdd9', '71702fedd6444de960286220b249f775:da6f436279748074e803ee0b1a514a82', '801178786cc3b45268353fb660196728d617d018e7d646224bf00ad7c9b77788', 'b4853eb5bf7fc3f9663d9db187e63e4d:24120c5546dc823e598d48a28cfc54b859da240806ad80e43ca30cf18fdee5bb', '37bb939bffd459d09857d0eee9409dea65a123fc7f0dc4fb8951fd29d7a818c2', 'b6487f8159763837d9f1f8948d55d7b5:c52cea13224ad8018c67f03752e5d900a273b2ee654c993b05180ab733133d25156fe3df693e8273abf7a88a070378934b375cd9403c45917c93f8b1e09d017c66df6757a106f480971f2480474adb3a', 'Lập trình viên'),
(31, 31, 'Đỗ Hoàng Long', 'Nam', 2002, 'a4065a0930e9ac4b4730786194de6eb5:ba811e4c1735e800e94e7bd40fa489b7', 'e5e1a5780f2b3bcb9c9bef5bc2fa07e7172e18e1aa605b7f170dea098ae77b79', '2021-12-13', 'c83d3e3659523fd071912d501b36b611:0cabb1e8c70c83c3b388165ed9f139f7', '2e6f43498eab7e72137e5ed79d696964:8f38b6afbc12bd072b5b7ce0173ad6f5', 'b2b3ab5b53a56d3d0a5bcd2e412c338752ccc5fab10b63967f79cfb825f2fbef', 'e07e8546413ad9d35ad4ac05148d26f4:59073082de144483729d5cd66b4226239a5e9c5adba3732d4f0abd1db4cceef1', '3381d13e777f515c84b34322356945ea2aa45582fe815d9a6d2a8b7883d2c373', 'cfeca16ac94a3afb02107387137d63f3:cf4f1a67ee572cf956880cff7bf4f84d96883ee82914c3de0421cbc69ecb4d3cc4ad33c88d7f061565616fea1aaeedabf1c993b633b01eda64c940eb525f8039', 'Nhân viên văn phòng'),
(32, 32, 'Phan Minh Tâm', 'Nữ', 2000, '8502396ed33dd50b333e6e09bf7ff1ba:f223ec15d2297d897e9b5346c19468b7', '4b22e4ea9ba90b4f019f3e37ee0983f78c319e78f637a426b2a5a147dc3aa5e8', '2021-12-20', '16565d71a3da6b05979a2b9201a864a5:be21e7e3abd4a99b9f6ffd12288aa63e', '6b142df02644a0bc0a199fb833ac814d:7daded08703f4002a27bb7bba10d1277', 'bb4cdb42e1de47520fee168c6dc5abef8d0624629ea4e3469ab9a486f167bef4', 'c93c475ced5800f216f0544905a0b4b5:c26dd5dc42f5a9a008a0de2efa76b065b748e2ede4df9ca82a8c8d13c789b1b8', '697e9e83db8a9580921a00084d4fb5cda16a402ee6d1bdc7028be42df5a66e87', '263fe7485431bcba4a257bbb7cbc378d:6ac6498b0f26cf7c8d9c7cb25a98687cf4e91b8972cc9ca487dc5af12e4b1013bdcc16978ab41882b39729f8e925d440d6bb2da7f3cb88e081a4823d307b5dbe5126c9784d32a6f23c887fe8f537850c', 'Dược sĩ'),
(33, 33, 'Nguyễn Công Thành', 'Nam', 2005, '476eb91c2620b4fdf12285eec2d400ae:9d7fcc1cf483158a10cea2b2afda1c57', '199191138d0177def00bafdea1fba07c6252bcbd09b278ef209a2768dd0e79c6', '2021-12-27', 'ecd91dc1a8f4cf6ef4c43070262f2f21:9cce33b7164ec8e7ed562b306530f556', 'dda944223de1ba7e4b968099238cabc2:8a53289a36a0652429a622691780ea89', 'd822fa6437f6f5bab64cfb511a0c67de8f8a5f1cecdff6507631d42c92de2e83', 'b803a265d1a75b627aad87d5a46a7e22:e29a14d6e7c81848d898ba0e512af54799d0d14a54b4727589f71654025aaf8a', 'b80203553c31d9a8aadced772c1dd603e25adfc962ee86d6a459dc66e5b203f2', '684a6ac782d13b7a6f0578fabfcb67df:8d7eec1ad9e31185179cd7a5bdced0c4fb85f8891aa6f1de945ca6ea4439c5fb12724c7d310cd6b2475cffbb19aa820fe2533c807ba8cc77941d7c7930999cf3', 'Sinh viên'),
(34, 34, 'Lương Xuân Bách', 'Nam', 1999, 'ef1c9622a57691f9159e3b540f910407:b7a36b4a7ff117d9981e09fb45f6d582', '4f9e1e1e190ed7bbb9329feb65d3ced3d702d18387bbe3ed882fbd3d4f59658b', '2022-01-03', '7c200eaece085a191822b46a2cade522:2db83dcbea627f7bb9b3bf371cbce583', '8432eca1b032ad9923e2f331f0bce8e2:f75c50f1e58cf1fa790e23a5c3bdb6c9', '1cddd6a53480238606f531262c578f88fbdf1786fbb537bdc0fe44ef664cfde1', '436973ae20ced9151ccd1f16f0a48a28:2761df64a57f91b1ac9a6b1899c6a3212704404f1be398ae30773d7810a3744a', '6177fd5216df380f08e5f60710da0ac0eb552a456e426bfeb2f5794fbd3f42d3', '82cccbea5e0161b6a7d98bdac9417737:a516864f4cd1e0d9250fb7be4056b49afe3597e4dc28bfcf56e1057d39885d06af81b690ed04fe19cbf3c2de08b6fbc5021f3faa0515de382f744756f6b75336', 'Kỹ sư'),
(35, 35, 'Vũ Quốc Cường', 'Nam', 2001, 'f4a4e075121e558f4b26f012ba3dbcd9:c7a8062103383fe9d7b3b4b70ec21b0d', '214d13487a9344b5e641afbfbaa75fbf577a50efca2ba9cc325c43255485593b', '2022-01-10', 'd880e8cb80d0a33cb2d4eb093a7bc598:6555bb0209c21cecc4f7885f40a62d31', '8a4f936f8e33c2df74f7cceed920e888:a38a2a7246a5e239e7747cfcdb4fad8a', '5c92cdcaffcc41bff89111f81b410aabb341ea621bf1e206c56bb46045645205', 'b0afce2785b12f8b4d9fbade171cb75a:1ce00e687e770414cb79463586c1c071c03b54a68db195aee3e503a191c40467', '5ce3099739ec1c62a5abd62145f302dd8d0afebceb90511da64a8aa34f6f8b18', 'f8f3a07a75026e0f77876b2beedd8973:8dd5742efa7bba10c0622523e7d458c3b55619ad2047e9a4d0ad892746b525f02f5345ea0d6f60620b569b7c5140977921d1760ed01c8ccd0f3ff7e810db6e60', 'Kinh doanh tự do'),
(36, 36, 'Nguyễn Hồng Phúc', 'Nam', 2002, 'ef52f2ed03b44482ebac41d2900d6dc6:b22b68b3fd6deb35d9ebdfb7789446ec', '84916ad381600d67954c54e84873593c8daa97964a442e5591341ed0d1406fe3', '2022-01-17', '0e9c2cfe8f2594225b5b5242fee6f464:06f58c4387c59dd48d1ab51bde4751e2', 'b152fe6adb56eff6557aa08d8ec649e2:631c044439e268944f0e0bae2dcd7468', '803c4060df6f2bbcaf0f673a1e81e75290be0f8087947dd0283dac5b068dc83f', '1246a6ecefbf37e335e2975dfad32ec0:4519ec29b5aa870b5d8473e333ee40e1131ae0cb99160edd5bb6ed0e2d14edc9', '961cddbeda16abcf8154ce7c9106ecb0bc4bc8a79f54e0ba5de0e3b2713975e0', '7701b6eeb4bd7f93a7df22df649cc298:38cb1c339a57586e44f114edea2d3d306028fd92277db487224001b2d50b95daf4b9d84e16aa7e7f7bfcd6049c57c93b06934ae17a49e0ffca5d67b85179c0de', 'Nhân viên văn phòng'),
(37, 37, 'Trần Nhật Minh', 'Nam', 2003, 'c098a2cbdee315bdf8fefc8ce38a3ba3:a84b0b9de5de38b1b9ca326951deb134', '66712f3defedcf367e9968bcd8795e7894d293cbcb0ff567130b22bf09099fa7', '2022-01-24', '2e0e001cf0efe16e07207a0b5dd36882:8310797b8eb321ce20fffee0c8d9aaf3', 'e6b088997bcd6cd90761ec0a3ade9659:a7ceb34873ddf618b2d302f2a7306d1f', 'cdbdf7124597fc29f6d41611f4107cf903fdabf7b30651fe33e216f8f6595a26', '4297360f17c01415e8c4c96b97fb2995:cf170d28ee10f46b7c38f706362329ba838be51c5ed1a440fd6664ea96d14be4', 'fc8f5da29347e21537cd61ac5a4e9a146f427a6d0f1bf76ea3a4e64e511447fe', 'f92fca3a4f1ad2c5ca38315d805f9d16:2758c2b4e1d05a455f8d64c41573bd6b22ac93c411b05e525b2dde80e31166d4723fc36bfe750e933a23fd61575a66a5a0c2ccf27680c7a778676e97fab4e00bfbe3be01d2609c8de807d03b0036fe5a', 'Sinh viên'),
(38, 38, 'Lê Tuấn Anh', 'Nam', 2004, 'fe277872d94fa62f8f60022d1e9b1d04:b848ecc0211f7a611a2180ffaa671df3', 'c07ca81578c45ec903b62b6ed43068d54ed81f3b56a09fb30d8d37ed0543c839', '2022-01-31', 'ccecbd2162fa89dcc446447e11de97ce:d61aa5d629907b7595af1fc9b121c162', '0a8ca11b88ecd8762dc60c0e5dc35d05:a30d1c0e02fb375e57185536c2ed341c', '1eb408b5c0d458f4599308b12dd239f783d2782e7e838aa555550dff02791c3d', '47606d9c9929536e2a80d12846f4e986:590d967471eab188141c1b2ee8a254a04082cf90f31ca14507f2d1892edbad94', 'bd76e3e5f6234d86fb7ca2437de4930c824c33b43a233630561b98ae9c8815ee', 'b9ab62fb4ed430ce3817f8ba2a75fdb0:76b8c767645b8a913e68b04258e43c4977c863272013d0288c588e431a2c252a66ab2a18384b3aac65cfeee98f445030f930d326c462a498906ef7986d6f4541cb9a66a47634fefab0e269e0033abf22', 'Sinh viên'),
(39, 39, 'Phạm Hữu Nghĩa', 'Nam', 1998, 'e5b873399bbdd4dcc60cb34b94061457:0fabddf8e94b22555abbf263a2372153', '5cc69ca1aceb96de5e2e2c777b9104a8c2a52148c62aabd9e56570323eca6f15', '2022-02-07', '19e203da2359657a16fc0167d45bf022:63032068dbd10185caedc3b956ee9740', 'd467ea51f4c412856854208f5884ca41:dbd728fac9f8ec8c31dd889c0c2ca1e5', 'c6afab9cf1b4ea65086042fc25ef2f3dfaa70c7451f8c3bc7f9a68134c8e14c6', '1cee010d06663bbf693cce635e79300e:3fb9598d102064ca45f82629b61ca6b4a5942b36b256e38ef543f0a7bfb81b6d', 'b6e808025d606f5e8402554e6d132a6ff60f4bf258ff8e234404460bde8eebdf', 'f1e4510e3913f126a7e400882db50077:f894b3c7b570efe8f8787845aa6d77769b7af4ced3985d41c273ac01cb06763d0c7327b0adfa395194c4708ca5f6fbb42094cc10aeefb87522510a5c93c8a9ce', 'Nhân viên ngân hàng'),
(40, 40, 'Võ Thành Đạt', 'Nam', 1997, 'fdb3781938532ac59b5f4e3dd7c00bc9:b769d4df0d9180a557a8124af0ce5cc7', 'ed562edb309916badbb6e710ea8cbe7a0b0a78da418ca51d84683d60e11ab930', '2022-02-14', '020187cb1e699fe3e8841ae6e7d2ed42:0d78e59ce73de490b8d9cf3a1dd692ec', '1f1b704b9b139597fb946e7c85595bf1:8e1a01ea20954e5c1b439fd3493919fb', '493a246aa4829c6d11a30cfb3764d7dd79c3a3866ca1f8cb101b97e06c3eecb9', 'fa97d0a96c710380fe3e8aa3df1d1ff4:7e26c2f3a70c023821a9baf4853474e3ae2dc91edb297647e7381a0c64329516', '0b0b023c13a7a73fe31d730b3ec0dae64dd61cdf9fe8600c0dcf2f83e9740a12', 'e137e97853afaa010e86b70eb48bde14:262ec4ffd741de677ee7fe2e35f237d6a52e2a30ea4d582d38835d1b051d829893501f592217a92a243816cd74ddde9d28805071f71df3d68d737c9abe41462f4de5bae8aeb90af7e29b4721d3e2f637', 'Kỹ sư'),
(41, 41, 'Hoàng Minh Đức', 'Nam', 2002, 'c6635b96bb4106007a3287e36e7b693d:0049ed6a3dcb0906ca30132afddd6b23', '4267f5db06df71d0e99a48d21f9cc6c90f49ba54abe6fceb688a53e967b182b0', '2022-02-21', '8fc78382d8e8b4b993825bc7e269e13e:823e12467b7191a54d24e5eaf70fe289', '5e0d19b1b9d7de26e3e1a632a495aeb5:711b4991654f76d3634b6f9bc2073928', '42d8bf863af1a6661a655b34ff9d2a829f5355632a3e499f0ef202f658a6dc7a', '7c749ff53b2e863f3798ee206c001b1d:1de27f7e45f26a65341a7d09fc1b43994e9b9c49a5f88d5e0f7033fbae697ba0', '5fa15f823da81a799b56fe73abb9c51fa4c72162809e6924a9101f588888f8cf', 'ab6c6ebc27d45e5dfef66b9f07583786:05a000c71c4b65c930e2df00c3b98536ac874b08e23b06e45a5f9d3c9061bbd8b1863f3b85b2a627712e82043fff2232d5938401df9d4650874ceb8e2c499bf9d25b77178265faaead182752c8fcac5b', 'Công nhân'),
(42, 42, 'Đặng Gia Hưng', 'Nam', 2003, '813e8127b623d59c8a0c38c126ef1629:970855567f8deb7d6ed64d635dff06cd', '4eaf47b474e672078f7aaa59f466ecf76ad98535bff88750ba30b365bd712847', '2022-02-28', 'b0e9b91564560a61a6ad1a06e6685668:4dd49055e2061c223171287677ea4736', '545fee5345f72e1936f6b6f4c9b0f76d:e132a270ea55c4f98477d65384c6864b', '43c21aa31a8d74bd4eb21d14f7a7ab9f80dd4977643f47bc559cbacf0d80782f', '114254cde87e6109163a9f0415a387ca:571562dc693ac299ebbb77d8835834ad65a1c68b547678a64fa6543d664d1adc', '7405cf2f46eab7522e2efdd60e6af2d4b5519b7a1ac4356353c28f6ee0cc3897', 'f3edddfdb654ef933e7ac6dffbe1a7d4:dfed049d3ab23537e06df608ad348f737db320960af055cf4e7e15f28733021581ee554ba25cb4da6e94641e8a9c67357bb005fb7d2576001324557bc52b704dcb66e02ecd622c9c9af6d12d8d26c28c', 'Sinh viên'),
(43, 43, 'Ngô Tấn Phát', 'Nam', 1998, '7d59c4a71f8fb35ff58c13b954ad53c8:6f6e7b61b7351533a0052878e2147a26', '96e39ee5d3a20431187d3a6a0ac020be79994c6afc1f9b750b6486ab9850a349', '2022-03-07', 'c7d184c150898150d636dcfe1b912a7c:1bd549bca62866676dd28be027e5408a', '0862964322ece8aa5466918a9e2b9c9d:d406da937c51d964bdd5e671c54f280a', '3b338fdac7941422d17c26708c3b3a4fb44cfa22a78524729e727496219245bd', 'a46868659b99e77cd084c125465d40a9:dd1ba59abc598543d820878059c6171486d1e95becd09318ded49057225ecfd3', '441f6bc914be03966b9d82a545aefb110df3b1e153ed20a8507fc60d7dc4b535', '3531b7b3adaaa84219315a1a808a895b:20d1594f30d385d32d56132980bfb87732c77e1e165b16efd5e8525b5e8597a2b6f633e0f5b4c1a9d1e6ed3c7aa38139c75eeed10ae52f242cc2cd5f2e2347c2', 'Kinh doanh tự do'),
(44, 44, 'Trần Thị Thảo Vy', 'Nữ', 2002, 'c2100a029c258edaa680a5140618becf:907817d6bf517f47b5ab95ab8fd16f23', 'f227428ebaae77f39730cbcb387c690dc4b6954ea694ee4614bc8f4f3486c17c', '2022-03-14', '9ce62eaa308d16086dfdb7af32e439fb:c7f2481b8d114899e77e0b484c205be2', '8796d7f5ad83bc7b93f7d3d391015151:12553dcaa23a1c1dec1633ab6db299bc', '9fc322df37b295ba63ee8840f9abcd90a421292c2468cf3405f7b6f776fbc24f', 'fb3904d393b3657909b73a65107beac0:3c20d88ed879c8905df3a5beecdc720300f67a542671fd151a5412562ab7dacc', '7c1e00fe2611fbb0cf0afdb3966b3b5e8103e55e82e3cb6c3f79dc174fe18d7f', 'c4f2f1297e4daac446a9af185f693337:97a094187c4d62b7b032a2965b80e47573ba77d129871928e3dbf4e1a04f646f74a0c860eb716261c3acd6c98693dfbac71a158f9f445ec87c9367b5a6544d72', 'Nhân viên văn phòng'),
(45, 45, 'Đỗ Thị Thùy Linh', 'Nữ', 2000, '6cd40e93c6ec3c692867da92baeffbfa:2d7d72f747d715bc5713c6618a83e002', 'fcee61ad329c9c25bf75f1c3bdef3af6a99b0b442389920a5db43ae1519daac8', '2022-03-21', '1cdac10c93d805b3873442b2a62b8fa1:0e0597b5c43af7134ef17d818f813c21', 'bfa8fe8377223ee34bbd0cf2eee8ba70:ef5d06efcde3c27cb379371b67806e05', 'e17d04ab4f13ec040903243a8f82e5d59a1e6f299afda55bbe8cf020daf37cd6', '3b691905fe08a596bf74db7bc4e7996d:3db695e1c61ed010e25365fd0e20722d38595b7e94f6ae4e78fbb5dc2fdf6621', 'b1e4c4d4a139dddbdb87c829dc0c66f86e49be928462c0ef1d012d25f933e136', '6c3c04ec3ca456077e437a7507cd5e31:7e9a86e30d5585441f7bbce7a366543073aa53a32107e81a2552de66928e6f2e54ee7b1d79e9d194220af2ec0c0e5661f7a85f247ca4e058fd83922832ce738e', 'Nhân viên văn phòng'),
(46, 46, 'Lương Thị Cẩm Tú', 'Nữ', 2003, '09ec844238988a0eeefbe1d5e2da7c0a:96135816ba0a1a4261716378ff7ae307', '70adc3b11ea8c20f199f36cfcc16445936951ae4a79957b8c86ebe81aead2b88', '2022-03-28', '9f7bac11a7d5275a682562016b85dd77:84f4042b6258b9beef2c945088e033a6', '3df858b0fb79b9649802517efa722256:832912b02c708e9732b6f4f5a55fffb7', '5c014485d91734b573dfe57d0672dc9ac3b5d26dcaf23ec26b16f0e74011f56a', '8e555041c3a11d8a504c4aa44297e1f2:acd467103672c9b841e2c6481cf6feb068ec03bcc2208ec28666a09bd2d85a70', 'cfae711a70d1601ebb4e6a2ee5f7440ad700d3ce3bb68358298b1c188f033c84', '1ed9872213b25218263010b6c7596851:f13555d86c099eeb43e7777fad2b87fd8ed0e9d2f1bbb89faa1d6b328067525f64219e653bdfe1e126452bd05a1b8904894acf59e3e168aaf7fb68d834062f329902926fb873fd8ef15f94bfa635d792', 'Sinh viên'),
(47, 47, 'Nguyễn Thị Thùy Trang', 'Nữ', 2001, 'f7fb33549b3e69a859f9af66b4aaf833:434ea336a1e8dfa9cf97ebe2d5143568', '85e50cc2ffd30e1ee53f8365cf70abaa849f9de1d2701ba448464c62fa6d9e1e', '2022-04-04', 'a641825aa1e46e0aa56302eea05aa5d5:9d143936e907b965deabe46461df71c8', '5a88d4aaf1a87b09b0efb397a125de52:dc610c63f0fd2ded663ed443706209de', '8ea4ccbdd56731de307292e87f11cc8b6873c4ab11b26a03bb35da837d6e35be', '85671c0dff11c06c7f3b379916dd9c24:8f8847a8624bc8002dd333b089fcd19c12576eb8f76b3c2c1bc135749af90fd2', '121c8e127e876ebff3d42b4f88fb7c6759d267ebe2926ded1ba32f8aa38609f5', 'dbb5f47098e16479147f522192dee5ef:48c342351c1477a3af850968b6061d7aa7c8bf2d22239592ab6092a689835ea5654afa866896ae0a553dbbea24985ddc000b49827b90371996d593b5c1ae71c8', 'Nhân viên bán hàng'),
(48, 48, 'Huỳnh Ngọc Huyền', 'Nữ', 2004, '91a5c513d50cd1ba5b86cd8e2c5f36ef:8ff23a205e5724e57c3698062162033a', '210cfa25166e2d9a2a75227416d770e478efcf8f99fb4a1cd5320fdd4faac895', '2022-04-11', '79f2e316e55c84ad46a5c561b1315868:3eaee9734cb8bf08ad3534479cff0ea5', 'a05547f376b5aa7aefd130df800b0da1:f81c5f8f778d21c306f955272da97705', 'ee1f1244479f0a17c819ed35352c7e57dc422380d72f8dafdb36315f71afe761', '6fed929c04a226a762f3e80a4c291394:b896f95042a0928f8bb70c0a8aee927472c767ae67c47b9348e5b50a7af8b741', 'd2dc29ad4bd37d34f319aff56ad908fb95504bf552e0193e56fa2fc9ac23423d', '13e48ce456e37805db2ae9b206616012:19615452c6b0e8cf5672c28c53cef283ea43ae8d04d3ecb31ba227e2ce6ed5bd6362e66b0c5f1588ddcd5e72190ec2b08092004b7c83d5c37bf621d4767ac78f4130665af204e96c97a2a2db15e5ce7b', 'Sinh viên'),
(49, 49, 'Lê Thị Bảo Ngọc', 'Nữ', 2003, 'ac2e565f8ac69e582229ba169df38a76:947d90571fdfd1ed63c69ca4d8986120', 'f67b34b860e4f988724d92b0a00ea3791e771ece551b999b85420f1b128b54f8', '2022-04-18', 'aa829f9c70df1f8616e0d656d9089a28:c552b4f98d15c4ce99dae7d41fc7cdf6', '57e1eab9b80b5000db76bfdea195fe80:0a39bfe086c937774a87eea56f4bfaa6', 'fa786467f62b53962a88a159818c230dbfdec5cbeeb19b1865975ed53e2ef453', 'c076d08799788ccb8d9828d6766cc493:b0c72a69238e1f7f3ee60ab039d11b57d393171ed8e45de5d401ac963a5f7b32', 'fa740300476ec763f38135aa90da09329927ed62f1fd69fa18ae740ea5733cda', '6d565478b2190041a18ee555b1497ee6:a37206ab14c4c4674546df9a928bb8590e390998241039851dc25fa7042855dd34fd58bee1cdc69362c7493eaa99e992a6e16db60dc665d14c29716230e104a017fa5427509ce7153804aa5ab464ba20', 'Sinh viên'),
(50, 50, 'Đoàn Minh Triết', 'Nam', 2002, '97cb0888dc5b2157a5936e90b4b9802c:dda97bc733ade1ce31e4492811aecd71', '7f27a63bcce497c051c5f8e4498dfe0c55135e13f9463ec120e08e93331a348f', '2022-04-25', '8aef45695d1e5a78b7355e3f0bc9254d:ebbc8108774ff0812b24b3932929cb8f', '69644b7d382ff9f1efe61ee2a91d9514:82b45f5a4d435003d04a45a3481f6db1', '524b5bdcd60f742eac54549dc4a2dad94e1c10018454c65e471e83bb09837c21', '1535f07eb2831627b19b858460b1a191:c7729a8b253ebf53d8ff97342d6761cdf3b87ad9a8f7601eef2b120ff002c4dd', 'e20d334c218b8ae43d6314fe75bf7f747ab0b14cbc6a4b7e6a822168d8442b1a', 'ded78acd4b31d67fafed3b174335aad5:26ebf1ab14f3c1f0d07d07359e8a6c5ae9f94be9931d36d5d6f31aca3979383d6ee3ada6f098137221d37834afb7acd9ca4f694534dd17c17e01a4e0a5a3526f', 'Công nhân'),
(51, 51, 'Phạm Thị Thu Hương', 'Nữ', 1999, '3e9cf377498a495422d940fd1b803b45:c169e5b99c703eb32b8edb58048baa68', '573369780fb891b9e715ae43ad6e13a2128854c6395a72d1746ae153848f997e', '2022-05-02', 'bdc886bc5458128be8ef6959369c12e2:84af1ca869f145617eb8a2ff68e8e72e', 'dd9658e2211816189823454592a16264:80d6d44e9256f2372d0dfc38c92eff54', '2208025f73c6db3c6bb0ba7dc8372f5f49167e0875764b9ef014ec4468c9ca4d', 'b61e0a7ff693d5c5c084c9ecc43ff2fe:3817ff5186b58727a49cdc897cba8d219076ab838dc81f0cdc2ca794ae182440', 'd7fc66d25708fccf06d7f864756ac6156c53fc3efcc84b61859c3c45e9506169', '8104488a2747d682babfcaefeefd6977:12fd17e72920308bbe3b94bf3896a8bee6a52193bd512a439a9d13bcce8fbdbb6f78c6ea856f9f87aa22236b2d3b6b400a428c951400e5c79b7f56ece3c4d732', 'Nhân viên văn phòng'),
(52, 52, 'Võ Thị Hồng Nhung', 'Nữ', 2000, 'c13fa954e95600d989591d18bd099999:27e98f140cc7da820c7b2516cbded0d6', '2e15e62ff7f9c48fc1d47c690ef2e4c67a5a84d9d493d298c8bebdac566b9a59', '2022-05-09', '0920bd600a5974d63630f65483ade710:588d911446625599a6a99d77d7bb4dcf', 'af7478d9dbd19d4ea1c82d43943a5644:afeca6adee7c99db38aeca6ac4371a54', '818d8e27dbfd81f2ae969983d9070647370f65989aa923b62d3beda8defaf03c', 'ea6e4292b601180d88b1d4129fc19590:daeb4e50002246a3e7cce2d697f3252f41e23595772aa4f90e9820f26cf811aa', '1901d0a54cbcd60e622d5f02e5795866c3a93de6aa1d5142fa9766a36c74f7b2', 'f6569d33d2edff9612f5fd55812072b1:23c69724a1496af3b17e75d9dc6e97fb7f15e41fd77c07cca7f20b915fdd02390f88ea34479a1aeb0ff75cf26c6aa3f69840206f9de56875084282ff7a6895aa22eced3c479a8c9626e25918f1302b6a', 'Lao động tự do'),
(53, 53, 'Nguyễn Thị Bích Phương', 'Nữ', 2001, '2a1751836c21cae1c98f6281c2dec401:2de5ba3054fb07ffa284468e2c6b68d5', '4ba33a5c2cdf97d0ce7ef86c389c9cc39b4c293244f251afd861e3bd55533741', '2022-05-16', '31b8d4758b44018aff28361a06659af8:677c7076e9e45dfbb878a1fab7cccc42', '353e58cbc13016e743904923253c8abf:e40962dc5b155924d791c8304a5c58d6', '33c51c506c29c38c4ca1152fe43b7b29077a3b68f583feb42ecf37aa2f83d90b', '28231b1f7e6e11a311afa5175f36a404:cdc5949352d6b40273405204e16e8f78f71cab279b69e0a55b9c276ffda47d70', '6cec1d8df8cab25b770976df244673f14f8c928871167c1cc5c0a2d9b53bf22f', '5bc411d66517c2c02be50006f04f782d:0ded855dbf108be5d5f9c8419543bb3bfeb36dd9c3887e0e93eb64fe797871ef6bdc5df403bfb6f24ad998196c2f3926', 'Nhân viên văn phòng'),
(54, 54, 'Ngô Thị Kim Oanh', 'Nữ', 2005, '7aaa25a6fd3f2cfb81f745093eec6714:3f9ea2bfa9004182f38612fe611a4525', '4a7c1aa7f5fb1d38acc381b8862b45efb225b39cc32643c3f41d7ae92896a2ae', '2022-05-23', 'e0fbc62053471bf3175d7e95347c775e:8b780815a4323996afd921efc2c1a0f1', '8d03a16e9e1f7ba3ffa3955d5d2b6c14:c7aa77539c7d5ed8f91254b79d2fcd2c', '610e9da7482fcc2a1c6055bd71b999031b3cddc35385f359d6c3f4f368882827', '8acbd3ad9991eae17f50342741c6b441:9e62f4cfcc9863d4f463e3c3670a9ece8fd885db1dfe3c4a0a3b51efa2f8f919', 'bd3a5d470ae27637fc36b9ccad097e4d133bece6e3cbfc7807d43e9b388d7790', '2cfdf9d393a0c7e7649587a1acfbe09b:c7156bb92bf1780e0a2b8fef412a1362bd3835cf29b89e3a21c89fe61cc65bbf9dd51cd45e305c788391884c154a91c7bab8c2a56a09630cfa5570e4edd38aca582acd27b78a6c83a609dd46550fde39', 'Sinh viên'),
(55, 55, 'Trương Minh Khang', 'Nam', 1998, '8548698039e53c80c043cc85a7d1bd9c:9b9cc39c454ee5c3a3369e4974f438ce', 'e0c88444a752d36d52a766adb012112abcec5f7385ff20f38bab4e5a2c723afc', '2022-05-30', '17f0f85c68ffda6d4a0a9ff75c48c573:1f2dc6ae9ea953ed8edfc85032bd45b9', 'e06ff59ca47012533d19afb78f23d856:97d7501b34993ffa8dcb56934e3be6e3', '1bf392495eabf0ff27c9e9b13d2e7784a98e69a35a7b6b43eda1e3b68a00d408', '56eb435f9ecec4d8df2213e493d034b1:b63f18d39b169d7c92b5f2c6013cdad61003f4a4a517badc405e0ea652cc51e8', 'e0fa2094efe3ff485bc3bf79acde2e007bb4dcd4e29491a83f1df3ddc9e8203f', '94eb58594fcb77b19be6efd5c3d0e914:517f9fd456bcea0ae21a61251ae709cd3012fc35ba80d4afbf9ed09401188332e0032a137a41b584bfc2585e3d854a0b6e673d6ef7a72c2de48f0efcfd6d14906e6f445530590bc033e328d9ebf908be', 'Kinh doanh tự do'),
(56, 56, 'Ngô Quốc Việt', 'Nam', 1999, '6b5e14e969575b63a57713ec38a15bbb:bb3dd7831bc74ec0118eea2dc0e7330b', '2b1d58022737df0f8deaad35e0ca61dc56084a54007e983866728a922d6c5815', '2022-06-06', 'e93b32b08839a080810e70ee6f1c7817:2d337a847f5851ab78e91c68b80c4595', 'dc6be52a7862af177c9b5d89c449776b:d52143c3be7eae088793acaf3cd760c0', '198f0e83cf96a3a484b960cefc27e9ff2993220cc6d1563a853bbea3e9c770ea', 'acdb64e6c7653bb005d3824f1defb41a:7d88c232d9a201db646a252bcc517b170ceb90bbad0eba988c54245cd64f29a2', 'e9d73613284662c44b8d192e52655690207ea327c18e4cdab2b237776be18691', 'd41442218befc6bc0e79588ae3579233:62b93a48cc70fcc0d6169b74a0f46752d3143d1e492ef646a35362b2097f7f8811aa1120a55e5d7df804d32636521ab9e1173ea84c77010ede12402427d9259c1cf4e45a114405a5c5c5826b771bccb6', 'Công nhân'),
(57, 57, 'Phạm Anh Tuấn', 'Nam', 2000, '762fca757983adf0816a5b7e458c4bb2:4fe10e96f99d28d88273b5f576c6642c', '7c84bb11312f6b9b90df8254a868af29a3cdcb80e232746e1b333d7c4ea98b11', '2022-06-13', '45ef7fcbf5ed7286082acace9c8664f5:93ce8661ffc0e4b04546ab89f54a31f6', 'f83d12688ee150ac100be832961d182e:81b8d587c247a4394f4344c31a0c45cd', '0fb14be78cc15a21d9fccda2d4cf709129a583c3109a6e6d63bf22243c0064fd', '23527263cda8d52beea634b9b31c9bf0:0f5906eb0215b46be43b210e29fc4b1c3a7110a8a31cb0e8944af652b241f9ed', '92fc71bbc6058acbafd10506bf0676f4ba0d0bfadf27a66cb4a86e1c5ff9594b', '76704b15d7e927441cc369d2aea8a683:66d432140f48003c7140d873e1545446317705cd41c6e1356daba77b3e14ae553da471f82b9f35cd372960e0fdd589b771b4eebaf9dad3cbdc8f79212d0a3cab', 'Lao động tự do'),
(58, 58, 'Lê Quang Vinh', 'Nam', 2001, '7bb4f4d121fcdb5d1ec5349da8cedf81:de2b482317d9e4ab4bf3d319c3bc3cc9', 'e55096bbd0a0da6e48da0788797f7f829a294031dbf56a94856c0c07934650eb', '2022-06-20', '17bb5af53cb9a609b4dd13ee19ddb9f4:b28b0ff89ff3d25949fa11440bc084aa', '26d54b5af1615744dca6266e7f78c12b:1c499ef77dc943b3155475b1bda2938d', '3d3c2e06bc0d2ca230e2c9936cfd911e48dfc9e6ae35bbf3bc9ed7beddc69088', '2b4c1b44231d622d665a077144bebdc2:e8cacf3a68c6f514f475852e7a55f5b129ff46520bbe61fbf7183e57b8507721', '6873c157d0668f4956f3594193b8c4d5a30293ad7078bbeec3bf1ac882f11046', 'f33ea468eea5918fbf2666dc5f0ff504:8f914e3643f871727063d4626d4927cbfb0bd4923546418cd4aa39ed57fb01daa6bb9981f78c87ab844a2900f5260edf423d83dffebe8a8ecba065b0ba8def7f', 'Lao động tự do'),
(59, 59, 'Phạm Gia Khiêm', 'Nam', 1999, '59bd82ad51ac4bb7e9e8836164858dbe:c0b4d04c0f95a47734fd8f96b6af6708', '1b679a43721156e68af3a007c9ebf4b41d1f8b5051fbe37ddb5309dcf08b788d', '2022-06-27', 'fed7dd16c06aec3b1e02307154658b97:e807dffc7e4ac9bd59e5a03de8c6b0fb', 'acfb22b2272ddc7d9055af1d7278d2d9:eab1f0dfed490518d470aa69d27b21e9', '7140918f381ea3b0b1cdfe6e8e5dee2040b352c2b48e142fdc0d0209f42b92e0', 'd224d069854fc3e9d3364e7c8918f368:821b0e4d0fd9981dcd53c4b1a6d786a470775678d4b674a2b297f8fe18884ad3', '6365754cd9c1b16a8bed55e1349c6fe143f18aac7da058952045cf1432a408d1', '0f3eeb59d97bb809ccc15fcc593bd71a:e1304f34495e3bc490972b93707492bf2c021f48b6b86fd0f6432da8df3c62fcdb15a54ef6b52b76660923e38604bdc7c0857ae29e11d094b1846919e97096e01138fd6ff7c3cab419be829ca4d65b8a', 'Giáo viên'),
(60, 60, 'Bùi Tấn Tài', 'Nam', 2000, '492db9f3031b9fa8111b51c1fe2a0153:ffb3ee972c79514d9d9e2bc6d20e0c4f', '6c0b681d68c292b14b1f94384283f4eb9e20af53c1a5b161ba2741387c58725a', '2022-07-04', '00f4f692e489382381299f5015cb86f6:25ec8f909caead64c7627ec95432323b', '0f0b0938496c9a1c6299d05f06c83f3b:70568688c348b7e58c6842e6b690110e', '86b38384ef639d856c0fc06ca8d01d37d2bfc6b5dbc74fffe22f889b5fc0d07e', '81c5b48b56b2dd2a1d7098cdc578f055:24500a2011caf08adb349dc61ea89f68788a6dc4227bc0f786bc93455b66c0d5', 'ceaad0b790d1fee24667bba8787f2b8c67cc52627116582cc8c61101c56192ed', '147a635a18b08a91a8728526b31a9797:bd14cb024926635340c603da6e0c387506fb8e0bb90894d12be02e12379ec61f6dea4793b913a1b7daf87b98dc3dd8be792517a936abdc07bfce5684a174989a39e8d7d4b1381071a8f3ed4a7a2d65f5', 'Công nhân'),
(61, 61, 'Phạm Hoàng Khoa', 'Nam', 1998, '15f4e2f193a4f7ea79d6de8b3b4e1fa3:91795e743ee4d718a563bbb45b58d0a0', '1eca510c97d0f3c5bb73d67e06447ec30863ee5b5fe3a8f5dd66d23042030097', '2022-07-11', 'b26348da6bd30558353ca90a1d860536:a3f28dab4603ec417a461b2453105def', 'c548aed3f6874b3160a72812d912ab17:eabf0321ff6bebb1afde88e6608e9ee1', 'f76d80c979c21bb9b296f470f67a30e1ac3575ad3bed678e84d98d55103795da', '1357414167731e1754bc14a54f7cffac:ef9f05d344b769412c30d1b9917cc43a7a2ffd7da5ece9223d7422ce7e8e8a16', 'd51685ae5767e3447b44ca79d23c7cb4f615fabde17a7d2645a76c12d31eeede', '98ba35f0962d558cfddae8d710c64d4a:ec26b02527b58f04634e8217d10e46406ced18a6ae503966c6508a76e6390ecde966b8649204980d3faeab7bd305be95ace5251521e4c3309577102e67b8b1aa58cda85bc7978dff1a91e59070aed2aa', 'Nhân viên văn phòng'),
(62, 62, 'Ninh Thị Lan Anh', 'Nữ', 2000, '5f5eff343f4cbaf80e6aae46af4a91cd:288245de7e2e46ee2adf179714819868', '73b9260dfa5523f8ecf931927b2bb87cad83f32a5955ef9770fe6a5d4ac12b65', '2022-07-18', 'dc01e381838f209668d1a954c048d6ab:dce17f08fe8e2950ce95c8c3260ef1c6', '83cabc3baa226e8c98cdaaef4f64da95:a1754b95d82a4a78f09355cf49402a18', 'f9b50f225c179a94cf0f86777a13d2a43888cab26eea4f08183cb4f22e7725b4', '1dd85dce489359c9cd7c832472695058:324205c0db0cf15bed049f30a3a4829c0dccb35f4453e996c41d2d631867f178', '44896cb6b505ac382c921ec01b678c9305d2297225f99f3cf6c66f6859e776a0', 'ff9ae59626398f10caf67c8b5ae69eb9:f99594c909d16c07a5408d903842f6ec081341c9374bf485695e8796f3718aeb95589996af927521a8bf143dd62a3b0c8050065ff3c67ccea57eca2a393dbf91', 'Nhân viên bán hàng'),
(63, 63, 'Lê Hoàng Khang', 'Nam', 2005, 'c4d8b2662747cc27b77ac593becec69d:05b17d15d32e384b919180fd5abe3090', '0ec5bcd9c6bb8996299b7985e10d9fb18afe98aed7010abb8a88d7fbadd53e59', '2022-07-25', 'fad07e833d35238117d5d9bb6a0b896d:9ac550840a4f5f1abde5888db19cd352', 'fb6b599e64870c3fcd0330238d648cf9:8a87e473cd28ede56e8b5219f9766baf', '94576ee1ec77042c02f77fde4bb267909905458d8431b4814f17e39bb4591799', 'b6b093b7897d95c0e45c3832af892ffd:2a9d5ac6710e5e1ecb89fd288de155a005107b210e30d7097edc9b86aee185d4', '72690e82f3318fdbfc47e53a0dd133718da329c860f92339b27a4de8ac57cd11', '1d72667e06b31b8a9951979975dde99b:332b1d69e66f5c4ec695eb2d63a7aad48e2e3c2c8b7f903918daa6493a7fbb412e0b2fb012d3c8dbc06f649368da084e3f86258aaec3ffa68cc0fc444efa9eeb', 'Sinh viên'),
(64, 64, 'Trần Quốc Bảo', 'Nam', 2004, '50cc0a9aefeb507a7cb59d76ce06b346:da07d25383bba368c2c8888d5a4e532f', '146f066537cdeb718e950a8a5c4d0f4e6d2d6ef33d0bac8962853594dac335b3', '2022-08-01', 'bd9a7e8733d2718e41cedd7ad254e60a:65375906d74f777ee74dfe11319ca31b', '72eb6619c14f76599504ca31fe820844:2ec19ff7befe28d988dbc7dae37d524f', 'f59454eaa9612f3644f64a3c6cc0a6c45ee244a627b6c94997726d78c0f39422', 'd343fdd4bea191c59cc368e1f5200cbd:defca008645249efac8dcb316779a47393e00767759b16b8c48377a93a908365', '1cba4f3ccb84efb6d0f4c7f372b4e18e07c0144ac7af9eac4f4ae0d85696544d', 'd5b21931e85110938716ce275025d2b6:6c50c35e7c34dcf557a714cd30e915d94bf59e1ca14c36af3a6ea93017838085c763b811d71602616f8c3ca33f1834a9', 'Sinh viên');

-- --------------------------------------------------------

--
-- Cấu trúc bảng cho bảng `thongtinthanhtoan`
--

DROP TABLE IF EXISTS `thongtinthanhtoan`;
CREATE TABLE IF NOT EXISTS `thongtinthanhtoan` (
  `MaTT` int UNSIGNED NOT NULL AUTO_INCREMENT,
  `MaND` int UNSIGNED NOT NULL,
  `TenNganHang` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `STK` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `ChuTaiKhoan` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `PayosClientId` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `PayosApiKey` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `PayosChecksumKey` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`MaTT`),
  KEY `idx_tttt_mand` (`MaND`)
) ENGINE=InnoDB AUTO_INCREMENT=60002 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Đang đổ dữ liệu cho bảng `thongtinthanhtoan`
--

INSERT INTO `thongtinthanhtoan` (`MaTT`, `MaND`, `TenNganHang`, `STK`, `ChuTaiKhoan`, `PayosClientId`, `PayosApiKey`, `PayosChecksumKey`) VALUES
(1, 1, 'MB Bank', '0931493785', 'TRAN TUAN NGHIA', '8355a8cb-4e14-4b30-b467-0083dc9e73cd', '3d8a9833-d1eb-4fc1-805c-7ad441e82e7f', 'b434d4727cf7878f62d483190670ab1efe77a6d2ef644ba3f5521be5f83b6a7d');

-- --------------------------------------------------------

--
-- Cấu trúc bảng cho bảng `tienich`
--

DROP TABLE IF EXISTS `tienich`;
CREATE TABLE IF NOT EXISTS `tienich` (
  `MaTI` int UNSIGNED NOT NULL AUTO_INCREMENT,
  `TenTI` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `MoTa` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  PRIMARY KEY (`MaTI`)
) ENGINE=InnoDB AUTO_INCREMENT=30002 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Đang đổ dữ liệu cho bảng `tienich`
--

INSERT INTO `tienich` (`MaTI`, `TenTI`, `MoTa`) VALUES
(1, 'Gác lửng', 'Gác lửng đúc kiên cố giúp tăng diện tích sinh hoạt'),
(2, 'Máy lạnh', 'Máy lạnh Inverter tiết kiệm điện lắp sẵn trong phòng'),
(3, 'Tủ lạnh mini', 'Tủ lạnh 90L tiện bảo quản thực phẩm'),
(4, 'Wifi tốc độ cao', 'Hệ thống Wifi Mesh phủ sóng từng tầng'),
(5, 'Máy giặt chung', 'Khu vực máy giặt và sân phơi đồ chung trên sân thượng'),
(6, 'Chỗ để xe rộng rãi', 'Bãi để xe tầng trệt có vạch phân luồng'),
(7, 'Giờ giấc tự do', 'Không giới hạn giờ đi về của cư dân');

--
-- Ràng buộc đối với các bảng kết xuất
--

--
-- Ràng buộc cho bảng `anhphong`
--
ALTER TABLE `anhphong`
  ADD CONSTRAINT `fk_anhphong_phong` FOREIGN KEY (`MaPhong`) REFERENCES `phong` (`MaPhong`) ON DELETE CASCADE ON UPDATE CASCADE;

--
-- Ràng buộc cho bảng `chisodiennuoc`
--
ALTER TABLE `chisodiennuoc`
  ADD CONSTRAINT `fk_csdn_phong` FOREIGN KEY (`MaPhong`) REFERENCES `phong` (`MaPhong`) ON DELETE CASCADE ON UPDATE CASCADE;

--
-- Ràng buộc cho bảng `chitiethopdongthue`
--
ALTER TABLE `chitiethopdongthue`
  ADD CONSTRAINT `fk_cthdt_hopdongthue` FOREIGN KEY (`MaHDT`) REFERENCES `hopdongthue` (`MaHDT`) ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_cthdt_nguoidung` FOREIGN KEY (`MaND`) REFERENCES `nguoidung` (`MaND`) ON DELETE CASCADE ON UPDATE CASCADE;

--
-- Ràng buộc cho bảng `chitietphidichvu`
--
ALTER TABLE `chitietphidichvu`
  ADD CONSTRAINT `fk_1` FOREIGN KEY (`MaHDT`) REFERENCES `hopdongthue` (`MaHDT`) ON DELETE CASCADE,
  ADD CONSTRAINT `fk_2` FOREIGN KEY (`MaDV`) REFERENCES `phidichvu` (`MaDV`) ON DELETE CASCADE;

--
-- Ràng buộc cho bảng `chitiettienich`
--
ALTER TABLE `chitiettienich`
  ADD CONSTRAINT `fk_ctti_phong` FOREIGN KEY (`MaPhong`) REFERENCES `phong` (`MaPhong`) ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_ctti_tienich` FOREIGN KEY (`MaTI`) REFERENCES `tienich` (`MaTI`) ON DELETE CASCADE ON UPDATE CASCADE;

--
-- Ràng buộc cho bảng `datphong`
--
ALTER TABLE `datphong`
  ADD CONSTRAINT `fk_datphong_nguoixuly` FOREIGN KEY (`NguoiXuLy`) REFERENCES `nguoidung` (`MaND`) ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_datphong_phong` FOREIGN KEY (`MaPhong`) REFERENCES `phong` (`MaPhong`) ON DELETE RESTRICT ON UPDATE CASCADE;

--
-- Ràng buộc cho bảng `hoadon`
--
ALTER TABLE `hoadon`
  ADD CONSTRAINT `fk_hoadon_csdn` FOREIGN KEY (`MaCS`) REFERENCES `chisodiennuoc` (`MaCS`) ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_hoadon_gia` FOREIGN KEY (`MaGia`) REFERENCES `giadiennuoc` (`MaGia`) ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_hoadon_phong` FOREIGN KEY (`MaPhong`) REFERENCES `phong` (`MaPhong`) ON DELETE RESTRICT ON UPDATE CASCADE;

--
-- Ràng buộc cho bảng `hopdongthue`
--
ALTER TABLE `hopdongthue`
  ADD CONSTRAINT `fk_hdt_hdtcu` FOREIGN KEY (`MaHDTCu`) REFERENCES `hopdongthue` (`MaHDT`) ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_hdt_phong` FOREIGN KEY (`MaPhong`) REFERENCES `phong` (`MaPhong`) ON DELETE RESTRICT ON UPDATE CASCADE;

--
-- Ràng buộc cho bảng `khutro`
--
ALTER TABLE `khutro`
  ADD CONSTRAINT `fk_khutro_nguoidung` FOREIGN KEY (`MaND`) REFERENCES `nguoidung` (`MaND`) ON DELETE RESTRICT ON UPDATE CASCADE;

--
-- Ràng buộc cho bảng `lichsuthe`
--
ALTER TABLE `lichsuthe`
  ADD CONSTRAINT `fk_lichsuthe_theravao` FOREIGN KEY (`MaThe`) REFERENCES `theravao` (`MaThe`) ON DELETE CASCADE ON UPDATE CASCADE;

--
-- Ràng buộc cho bảng `nhanthongbao`
--
ALTER TABLE `nhanthongbao`
  ADD CONSTRAINT `fk_ntb_nguoinhan` FOREIGN KEY (`NDNhan`) REFERENCES `nguoidung` (`MaND`) ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_ntb_thongbao` FOREIGN KEY (`MaTB`) REFERENCES `thongbao` (`MaTB`) ON DELETE CASCADE ON UPDATE CASCADE;

--
-- Ràng buộc cho bảng `phatsinh`
--
ALTER TABLE `phatsinh`
  ADD CONSTRAINT `fk_phatsinh_hoadon` FOREIGN KEY (`MaHD`) REFERENCES `hoadon` (`MaHD`) ON DELETE CASCADE ON UPDATE CASCADE;

--
-- Ràng buộc cho bảng `phong`
--
ALTER TABLE `phong`
  ADD CONSTRAINT `fk_phong_khutro` FOREIGN KEY (`MaKhu`) REFERENCES `khutro` (`MaKhu`) ON DELETE CASCADE ON UPDATE CASCADE;

--
-- Ràng buộc cho bảng `thanhtoan`
--
ALTER TABLE `thanhtoan`
  ADD CONSTRAINT `fk_thanhtoan_hoadon` FOREIGN KEY (`MaHD`) REFERENCES `hoadon` (`MaHD`) ON DELETE CASCADE ON UPDATE CASCADE;

--
-- Ràng buộc cho bảng `theravao`
--
ALTER TABLE `theravao`
  ADD CONSTRAINT `fk_theravao_nguoidung` FOREIGN KEY (`MaND`) REFERENCES `nguoidung` (`MaND`) ON DELETE CASCADE ON UPDATE CASCADE;

--
-- Ràng buộc cho bảng `thongbao`
--
ALTER TABLE `thongbao`
  ADD CONSTRAINT `fk_thongbao_loaithongbao` FOREIGN KEY (`MaLTB`) REFERENCES `loaithongbao` (`MaLTB`) ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_thongbao_nguoigui` FOREIGN KEY (`NDGui`) REFERENCES `nguoidung` (`MaND`) ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_thongbao_tbgoc` FOREIGN KEY (`MaTBGoc`) REFERENCES `thongbao` (`MaTB`) ON DELETE SET NULL ON UPDATE CASCADE;

--
-- Ràng buộc cho bảng `thongtincanhan`
--
ALTER TABLE `thongtincanhan`
  ADD CONSTRAINT `fk_ttcn_nguoidung` FOREIGN KEY (`MaND`) REFERENCES `nguoidung` (`MaND`) ON DELETE CASCADE ON UPDATE CASCADE;

--
-- Ràng buộc cho bảng `thongtinthanhtoan`
--
ALTER TABLE `thongtinthanhtoan`
  ADD CONSTRAINT `fk_tttt_nguoidung` FOREIGN KEY (`MaND`) REFERENCES `nguoidung` (`MaND`) ON DELETE CASCADE ON UPDATE CASCADE;
COMMIT;

/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
````

## File: src/jobs/datPhong.cron.js
````javascript
// server/src/jobs/datPhong.cron.js
const cron = require('node-cron');
const DatPhongModel = require('../app/models/datPhong.model');
const MailUtil = require('../utils/mail.util');
const { emitThongBaoMoi, getIO } = require('../services/socket.service');

let isRunning = false;
let scheduledTask = null;

function formatVND(amount) {
  return `${Math.round(Number(amount || 0)).toLocaleString('vi-VN')}đ`;
}

/**
 * Hàm quét & xử lý các đơn đặt phòng quá hạn (QR quá 15p & đơn giữ phòng quá hạn)
 */
async function runDatPhongCleanup(io = null) {
  if (isRunning) {
    console.log('[DatPhong Cron] Lượt quét trước đang chạy, bỏ qua lượt này.');
    return null;
  }

  isRunning = true;
  try {
    const result = (await DatPhongModel.processExpiredBookings()) || {};
    const cancelledQrCount = Number(result.cancelledQrCount || 0);
    // Hỗ trợ cả 2 tên key (expiredHoldList hoặc expiredHoldRows) tránh lỗi undefined.length
    const expiredList = Array.isArray(result.expiredHoldList)
      ? result.expiredHoldList
      : Array.isArray(result.expiredHoldRows)
        ? result.expiredHoldRows
        : [];

    if (cancelledQrCount > 0 || expiredList.length > 0) {
      console.log(
        `[DatPhong Cron] Đã hủy ${cancelledQrCount} đơn QR quá hạn 15p | Chuyển quá hạn mất cọc & mở lại phòng cho ${expiredList.length} đơn.`
      );
    }


    for (const item of expiredList) {
      // 1. Tạo thông báo nội bộ (MaLTB = 6, gửi Chủ trọ + Quản lý khu)
      try {
        const tieuDe = `[Hết hạn giữ phòng] Phòng ${item.TenPhong} - ${item.TenKhu} (${item.MaTraCuu})`;
        const noiDung = `Đơn đặt cọc ${item.MaTraCuu} của khách ${item.HoTenKhach} (${
          item.SDT
        }, cọc ${formatVND(item.SoTienCoc)}) cho phòng ${item.TenPhong} (${
          item.TenKhu
        }) đã quá hạn giữ chỗ${
          item.ThoiGianHetHanGiu ? ` lúc ${item.ThoiGianHetHanGiu}` : ''
        }. Hệ thống đã chuyển sang QuaHanMatCoc và mở lại phòng về trạng thái Trống.`;

        let maTB = null;
        let dsNguoiNhan = Array.from(
          new Set([1, ...(item.MaQuanLyKhu ? [Number(item.MaQuanLyKhu)] : [])])
        );

        // Gọi đúng hàm tạo thông báo hiện có trong DatPhongModel
        if (typeof DatPhongModel.createBookingNotification === 'function') {
          const noti = await DatPhongModel.createBookingNotification({
            maQuanLyKhu: item.MaQuanLyKhu,
            tieuDe,
            noiDung,
          });
          maTB = noti?.maTB ?? noti;
          if (Array.isArray(noti?.dsNguoiNhan) && noti.dsNguoiNhan.length > 0) {
            dsNguoiNhan = noti.dsNguoiNhan;
          }
        } else if (typeof DatPhongModel.createInternalNotification === 'function') {
          maTB = await DatPhongModel.createInternalNotification({
            maLTB: 6,
            maQuanLyKhu: item.MaQuanLyKhu,
            tieuDe,
            noiDung,
          });
        }

        // 2. Đẩy thông báo realtime qua Socket.io
        if (dsNguoiNhan.length > 0 && typeof emitThongBaoMoi === 'function') {
          emitThongBaoMoi(dsNguoiNhan, {
            MaTB: maTB,
            MaTBGoc: null,
            NDGui: 1,
            TenNguoiGui: 'Hệ thống Đặt cọc tự động',
            QuyenNguoiGui: 'ChuTro',
            MaLTB: 6,
            TenLTB: 'Đặt cọc giữ phòng',
            TieuDe: tieuDe,
            NoiDung: noiDung,
            NgayGui: new Date().toISOString(),
            TrangThai: 'ChuaDoc',
          });
        }
      } catch (notiErr) {
        console.error(
          `[DatPhong Cron] Lỗi gửi thông báo nội bộ cho ${item.MaTraCuu}:`,
          notiErr.message
        );
      }

      // 3. Gửi Email thông báo hết hạn cho khách
      if (item.Email && typeof MailUtil.sendBookingExpiredEmail === 'function') {
        try {
          await MailUtil.sendBookingExpiredEmail(item);
        } catch (mailErr) {
          console.error(
            `[DatPhong Cron] Lỗi gửi email quá hạn cho ${item.MaTraCuu}:`,
            mailErr.message
          );
        }
      }
    }

    return { cancelledQrCount, expiredHoldCount: expiredList.length };
  } catch (error) {
    console.error('[DatPhong Cron] Lỗi khi quét đơn đặt phòng quá hạn:', error);
    return null;
  } finally {
    isRunning = false;
  }
}


function startDatPhongCron(io = null) {
  if (scheduledTask) {
    return scheduledTask;
  }

  const cronExpr = process.env.BOOKING_CRON_EXPR || '*/1 * * * *';

  scheduledTask = cron.schedule(
    cronExpr,
    () => {
      runDatPhongCleanup(io);
    },
    { timezone: 'Asia/Ho_Chi_Minh' }
  );

  // Quét bù 1 lần sau khi server khởi động 10 giây
  setTimeout(() => {
    runDatPhongCleanup(io);
  }, 10000);

  console.log(`[DatPhong Cron] Đã khởi động tác vụ tự động (lịch: ${cronExpr}).`);
  return scheduledTask;
}

module.exports = {
  startDatPhongCron,
  runDatPhongCleanup,
};
````

## File: src/middlewares/auth.middleware.js
````javascript
// server/src/middlewares/auth.middleware.js
const { verifyAccessToken } = require('../utils/jwt.util');
const { errorResponse } = require('../utils/response.util');
const { ROLES } = require('../utils/constants.util');

// 1. Middleware kiểm tra đã đăng nhập hay chưa (Đọc từ HttpOnly Cookie hoặc Header Bearer)
const verifyToken = (req, res, next) => {
  try {
    const authHeader = req.headers.authorization || req.headers.Authorization;
    const bearerToken =
      authHeader && authHeader.startsWith('Bearer ')
        ? authHeader.split(' ')[1]?.trim()
        : null;

    // Ưu tiên lấy Bearer Token hợp lệ từ Header, nếu không có thì lấy từ Cookie
    const token =
      bearerToken && bearerToken !== 'undefined' && bearerToken !== 'null'
        ? bearerToken
        : req.cookies?.accessToken;

    if (!token) {
      return errorResponse(res, 'Vui lòng đăng nhập để tiếp tục!', 401);
    }

    const decoded = verifyAccessToken(token);
    req.user = decoded; // Gắn thông tin (maND, quyen, khuQuanLyIds, maPhongDangThue) vào req
    next();
  } catch (error) {
    return errorResponse(res, 'Phiên đăng nhập đã hết hạn hoặc không hợp lệ!', 401);
  }
};

// 2. Middleware phân quyền theo Vai trò (ChuTro, QuanLy, KhachThue)
const authorizeRoles = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.quyen)) {
      return errorResponse(
        res,
        'Bạn không có quyền truy cập vào chức năng này!',
        403
      );
    }
    next();
  };
};

// 3. Middleware kiểm tra quyền quản lý Khu trọ (Dùng cho các API thao tác theo MaKhu)
// - ChuTro (Nguyễn Thị Quỳnh Dư): Được thao tác trên cả 3 khu trọ.
// - QuanLy (Nghĩa, Nguyên, Nam): Chỉ được thao tác đúng MaKhu mình phụ trách.
const checkKhuTroAccess = (req, res, next) => {
  const { quyen, khuQuanLyIds } = req.user;
  if (quyen === ROLES.CHU_TRO) {
    return next();
  }

  const maKhu = Number(req.params.maKhu || req.body.MaKhu || req.query.maKhu);
  if (quyen === ROLES.QUAN_LY) {
    if (!maKhu || khuQuanLyIds.includes(maKhu)) {
      return next();
    }
    return errorResponse(
      res,
      'Bạn chỉ được phép quản lý khu trọ do mình phụ trách!',
      403
    );
  }

  return errorResponse(res, 'Không đủ quyền thực hiện thao tác này!', 403);
};

module.exports = {
  verifyToken,
  authorizeRoles,
  checkKhuTroAccess,
};
````

## File: src/middlewares/error.middleware.js
````javascript
const { errorResponse } = require('../utils/response.util');

const errorHandler = (err, req, res, next) => {
  console.error('[ERROR]:', err.message);
  const statusCode = err.statusCode || 500;
  const message = err.message || 'Lỗi máy chủ nội bộ (Internal Server Error)';
  return errorResponse(res, message, statusCode);
};

module.exports = errorHandler;
````

## File: src/routers/aiChat.router.js
````javascript
// server/src/routers/aiChat.router.js
const express = require('express');
const rateLimit = require('express-rate-limit');
const router = express.Router();
const AiChatController = require('../app/controllers/aiChat.controller');

// Giới hạn mỗi IP tối đa 20 câu hỏi / 1 phút để bảo vệ Gemini API
const aiChatLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  message: {
    success: false,
    message: 'Bạn đang gửi tin nhắn quá nhanh, vui lòng đợi vài giây rồi thử lại nhé!',
  },
});

// Route công khai cho khách vãng lai tìm phòng trên trang chủ
router.post('/', aiChatLimiter, AiChatController.chatWithAi);

module.exports = router;
````

## File: src/routers/auth.router.js
````javascript
const express = require('express');
const router = express.Router();
const AuthController = require('../app/controllers/auth.controller');
const { verifyToken } = require('../middlewares/auth.middleware');

// Public routes (Ai cũng gọi được)
router.post('/login', AuthController.login);
router.post('/logout', AuthController.logout);
router.get('/support-contacts', AuthController.getSupportContacts);

router.post('/forgot-password/send-otp', AuthController.sendForgotPasswordOtp);
router.post('/forgot-password/verify-otp', AuthController.verifyForgotPasswordOtp);
router.post('/forgot-password/reset', AuthController.resetPasswordWithOtp);

// Protected routes (Phải đăng nhập mới gọi được)
router.get('/me', verifyToken, AuthController.getMe);
router.put('/change-password', verifyToken, AuthController.changePassword);
router.get('/profile', verifyToken, AuthController.getProfile.bind(AuthController));
router.put('/profile', verifyToken, AuthController.updateProfile.bind(AuthController));

module.exports = router;
````

## File: src/routers/datPhong.router.js
````javascript
// server/src/routers/datPhong.router.js
const express = require("express");
const router = express.Router();
const DatPhongController = require("../app/controllers/datPhong.controller");
const {
  verifyToken,
  authorizeRoles,
} = require("../middlewares/auth.middleware");

// Public (Khách vãng lai không cần đăng nhập)
router.get("/phong/:maPhong", DatPhongController.layThongTinPhongDatCoc);
router.post("/tao-yeu-cau", DatPhongController.taoYeuCauDatCoc);
router.post('/huy-het-han/:orderCode', DatPhongController.huyDonQuaHanQR);
router.get(
  "/kiem-tra-payos/:orderCode",
  DatPhongController.kiemTraThanhToanPayOS,
);
router.get("/hoa-don/:maTraCuu", DatPhongController.layHoaDonDatCoc);
router.get("/hoaDon/:maTraCuu", DatPhongController.layHoaDonDatCoc);

// Quản lý (ChuTro, QuanLy)
router.get(
  "/quan-ly",
  verifyToken,
  authorizeRoles("ChuTro", "QuanLy"),
  DatPhongController.layDanhSachQuanLy,
);
router.put(
  "/:maDP/hoan-coc",
  verifyToken,
  authorizeRoles("ChuTro", "QuanLy"),
  DatPhongController.xacNhanHoanCoc,
);

router.delete(
  "/:maDP",
  verifyToken,
  authorizeRoles("ChuTro", "QuanLy"),
  DatPhongController.xoaDatPhong,
);

module.exports = router;
````

## File: src/routers/dichVu.router.js
````javascript
// server/src/routers/dichVu.router.js
const express = require('express');
const router = express.Router();

const DichVuController = require('../app/controllers/dichVu.controller');
const {
  verifyToken,
  authorizeRoles,
} = require('../middlewares/auth.middleware');

// 1. Route công khai (nếu cần hiển thị bảng giá dịch vụ trên tin đăng)
router.get('/public', DichVuController.getDanhSachDichVu);

// 2. Routes quản lý phí dịch vụ (Yêu cầu đăng nhập quyền ChuTro hoặc QuanLy)
router.use(verifyToken);
router.use(authorizeRoles('ChuTro', 'QuanLy'));

// Xem danh sách & Tìm kiếm phí dịch vụ (?search=...)
router.get('/', DichVuController.getDanhSachDichVu);

// Xem chi tiết 1 phí dịch vụ
router.get('/:maDV', DichVuController.getChiTietDichVu);

// Thêm phí dịch vụ mới
router.post('/', DichVuController.themDichVu);

// Sửa phí dịch vụ
router.put('/:maDV', DichVuController.suaDichVu);

// Xóa phí dịch vụ
router.delete('/:maDV', DichVuController.xoaDichVu);

module.exports = router;
````

## File: src/routers/dienNuoc.router.js
````javascript
// server/src/routers/dienNuoc.router.js
const express = require('express');
const router = express.Router();

const DienNuocController = require('../app/controllers/dienNuoc.controller');
const {
  verifyToken,
  authorizeRoles,
} = require('../middlewares/auth.middleware');

router.get('/gia/public', DienNuocController.getDanhSachGia);

router.use(verifyToken);

router.get(
  '/nguoi-thue',
  authorizeRoles('KhachThue'),
  DienNuocController.getDanhSachChiSoNguoiThue
);

router.use(authorizeRoles('ChuTro', 'QuanLy'));

// 1. Lấy dữ liệu khởi tạo (Khu trọ, Phòng kèm chỉ số cũ khóa cứng & trạng thái ghi tháng)
router.get('/options', DienNuocController.getOptions);

// 2. Quản lý Đơn giá điện nước (GiaDienNuoc)
router.get('/gia', DienNuocController.getDanhSachGia);
router.post('/gia', DienNuocController.capNhatGiaDienNuoc);
router.put('/gia/:maGia', DienNuocController.suaGiaDienNuoc);
router.delete('/gia/:maGia', DienNuocController.xoaGiaDienNuoc);

// 3. Quản lý Chỉ số điện nước (ChiSoDienNuoc)
router.get('/', DienNuocController.getDanhSachChiSo);
router.get('/chi-so/:maCS', DienNuocController.getChiTietChiSo);
router.post('/chi-so', DienNuocController.themChiSo);
router.post('/chi-so/hang-loat', DienNuocController.themNhieuChiSo);
router.put('/chi-so/:maCS', DienNuocController.suaChiSo);
router.delete('/chi-so/:maCS', DienNuocController.xoaChiSo);

module.exports = router;
````

## File: src/routers/hoaDon.router.js
````javascript
// server/src/routers/hoaDon.router.js
const express = require('express');
const router = express.Router();

const HoaDonController = require('../app/controllers/hoaDon.controller');
const {
  verifyToken,
  authorizeRoles,
} = require('../middlewares/auth.middleware');

// Yêu cầu đăng nhập cho toàn bộ chức năng Hóa đơn
router.use(verifyToken);

// 1. Lấy dữ liệu tính toán tự động để tạo hóa đơn tháng (Chỉ ChuTro & QuanLy)
router.get(
  '/du-lieu-tao',
  authorizeRoles('ChuTro', 'QuanLy'),
  HoaDonController.getDuLieuTaoHoaDonThang
);

// 2. Tạo hóa đơn hàng tháng (Chỉ ChuTro & QuanLy)
router.post(
  '/tao-hoa-don',
  authorizeRoles('ChuTro', 'QuanLy'),
  HoaDonController.taoHoaDonThang
);

// 3. Xem danh sách hóa đơn (Cho phép cả ChuTro, QuanLy và KhachThue)
router.get(
  '/',
  authorizeRoles('ChuTro', 'QuanLy', 'KhachThue'),
  HoaDonController.getDanhSachHoaDon
);

// 4. Xem chi tiết 1 hóa đơn (Cho phép cả ChuTro, QuanLy và KhachThue)
router.get(
  '/:maHD',
  authorizeRoles('ChuTro', 'QuanLy', 'KhachThue'),
  HoaDonController.getChiTietHoaDon
);

// 5. Sửa hóa đơn (Chỉ ChuTro & QuanLy)
router.put(
  '/:maHD',
  authorizeRoles('ChuTro', 'QuanLy'),
  HoaDonController.suaHoaDon
);

// 6. Xóa hóa đơn (Chỉ ChuTro & QuanLy)
router.delete(
  '/:maHD',
  authorizeRoles('ChuTro', 'QuanLy'),
  HoaDonController.xoaHoaDon
);

module.exports = router;
````

## File: src/routers/hopDong.router.js
````javascript
// server/src/routers/hopDong.router.js
const express = require('express');
const router = express.Router();
const HopDongController = require('../app/controllers/hopDong.controller');
const {
  verifyToken,
  authorizeRoles,
} = require('../middlewares/auth.middleware');

// 1. Bắt buộc đăng nhập cho tất cả các route hợp đồng
router.use(verifyToken);

// 2. NHÓM ROUTE DÀNH CHO KHÁCH THUÊ (Phải đặt TRƯỚC authorizeRoles('ChuTro', 'QuanLy'))
router.get(
  '/cua-toi',
  authorizeRoles('KhachThue', 'ChuTro', 'QuanLy'),
  HopDongController.layDanhSachHopDongCuaToi
);

router.get(
  '/cua-toi/:maHDT',
  authorizeRoles('KhachThue', 'ChuTro', 'QuanLy'),
  HopDongController.xemChiTietHopDong
);

router.post(
  '/cua-toi/:maHDT/yeu-cau-huy',
  authorizeRoles('KhachThue'),
  HopDongController.yeuCauHuyHopDong
);

// 3. NHÓM ROUTE QUẢN LÝ HỢP ĐỒNG (Chỉ cho phép ChuTro hoặc QuanLy từ dòng này trở xuống)
router.use(authorizeRoles('ChuTro', 'QuanLy'));

router.get('/danh-sach', HopDongController.layDanhSachHopDong);
router.get('/tim-kiem', HopDongController.layDanhSachHopDong);
router.get('/du-lieu-tao-moi', HopDongController.layDuLieuTaoMoi);
router.get('/chi-tiet/:maHDT', HopDongController.xemChiTietHopDong);
router.post('/tao-moi', HopDongController.taoHopDong);
router.put('/cap-nhat/:maHDT', HopDongController.suaHopDong);
router.delete('/xoa/:maHDT', HopDongController.xoaHopDong);

module.exports = router;
````

## File: src/routers/index.js
````javascript
// server/src/routers/index.js
const express = require('express');
const router = express.Router();

const authRouter = require('./auth.router');
const phongTroRouter = require('./phongTro.router');
const khachThueRouter = require('./khachThue.router');
const tienIchRouter = require('./tienIch.router');
const tinDangRouter = require('./tinDang.router');
const dichVuRouter = require('./dichVu.router');
const dienNuocRouter = require('./dienNuoc.router');
const hoaDonRouter = require('./hoaDon.router');
const thanhToanRouter = require('./thanhToan.router');
const aiChatRouter = require('./aiChat.router');
const thongKeRouter = require('./thongKe.router');
const theRaVaoRouter = require('./theRaVao.router');
const khuTroRouter = require('./khuTro.router');
const tamTruRouter = require('./tamTru.router');
// ...




router.use('/ai-chat', aiChatRouter);
router.use('/auth', authRouter);
router.use('/thong-ke', thongKeRouter);
router.use('/phong-tro', phongTroRouter);
router.use('/khach-thue', khachThueRouter);
router.use('/tien-ich', tienIchRouter);
router.use('/tin-dang', tinDangRouter);
router.use('/dich-vu', dichVuRouter);
router.use('/dien-nuoc', dienNuocRouter);
router.use('/hoa-don', hoaDonRouter);
router.use('/thanh-toan', thanhToanRouter);
router.use('/the-ra-vao', theRaVaoRouter);
router.use('/khu-tro', khuTroRouter);
router.use('/tam-tru', tamTruRouter);



router.get('/ping', (req, res) => {
  return res.status(200).json({
    success: true,
    message: 'I see you... Watch your back!',
  });
});


module.exports = router;
````

## File: src/routers/khachThue.router.js
````javascript
// server/src/routers/khachThue.route.js
const express = require('express');
const router = express.Router();

const KhachThueController = require('../app/controllers/khachThue.controller');
const {
  verifyToken,
  authorizeRoles,
} = require('../middlewares/auth.middleware');

// ==========================================
// ROUTES QUẢN LÝ KHÁCH THUÊ - CẦN ĐĂNG NHẬP
// Chỉ ChuTro hoặc QuanLy được truy cập
// (Bên trong Controller sẽ lọc Quản lý chỉ thấy khách thuộc cơ sở của mình)
// ==========================================

router.use(verifyToken);
router.use(authorizeRoles('ChuTro', 'QuanLy'));

// Danh sách & Chi tiết khách thuê
router.get('/danh-sach', KhachThueController.getList);
router.get('/:maND', KhachThueController.getDetail);

// Tạo tài khoản khách thuê mới
router.post('/', KhachThueController.create);

// Sửa thông tin tài khoản khách thuê
router.put('/:maND', KhachThueController.update);

// Cấp lại mật khẩu cho khách thuê
router.put('/:maND/cap-lai-mat-khau', KhachThueController.resetPassword);

// Xóa tài khoản khách thuê
router.delete('/:maND', KhachThueController.delete);

module.exports = router;
````

## File: src/routers/khuTro.router.js
````javascript
// server/src/routers/khuTro.router.js
const express = require('express');
const router = express.Router();

const KhuTroController = require('../app/controllers/khuTro.controller');
const {
  verifyToken,
  authorizeRoles,
} = require('../middlewares/auth.middleware');

// ==========================================
// ROUTES QUẢN LÝ CƠ SỞ (KHU TRỌ) - CẦN ĐĂNG NHẬP
// Chỉ ChuTro hoặc QuanLy được truy cập
// ==========================================

router.use(verifyToken);
router.use(authorizeRoles('ChuTro', 'QuanLy'));

// Danh sách cơ sở & Danh sách người quản lý
router.get('/', KhuTroController.getKhuTroList);
router.get('/quan-ly-list', KhuTroController.getDanhSachQuanLy);
router.get('/:maKhu', KhuTroController.getKhuTroDetail);

// Thêm / Sửa / Xóa cơ sở
router.post('/', KhuTroController.createKhuTro);
router.put('/:maKhu', KhuTroController.updateKhuTro);
router.delete('/:maKhu', KhuTroController.deleteKhuTro);

// Đổi mật khẩu mở cửa & Ghi mã thẻ NFC gắn cổng
router.put('/:maKhu/mat-khau', KhuTroController.updateMatKhauCua);
router.put('/:maKhu/ma-mo-cua', KhuTroController.updateMaMoCua);

module.exports = router;
````

## File: src/routers/phongTro.router.js
````javascript
// server/src/routers/phongTro.router.js
const express = require('express');
const router = express.Router();

const PhongTroController = require('../app/controllers/phongTro.controller');
const {
  verifyToken,
  authorizeRoles,
} = require('../middlewares/auth.middleware');
const { uploadAnhPhong } = require('../app/config/cloudinary.config');

// ==========================================
// 1. ROUTES CÔNG KHAI - KHÔNG CẦN ĐĂNG NHẬP
// ==========================================
router.get('/public/home-init', PhongTroController.getPublicHomeInit);
router.get('/public/home-data', PhongTroController.getHomeData);
router.get('/public/tin-dang', PhongTroController.getPublicTinDangHome);
router.get('/public/phong', PhongTroController.getPublicPhongList);
router.get('/public/phong/:maPhong', PhongTroController.getPublicPhongDetail);

// ==========================================
// 2. ROUTES QUẢN LÝ PHÒNG TRỌ - CẦN ĐĂNG NHẬP
// ==========================================
router.use(verifyToken);
router.use(authorizeRoles('ChuTro', 'QuanLy'));

// Tiện ích
router.get('/tien-ich', PhongTroController.getAllTienIch);

// Phòng trọ
router.get('/phong', PhongTroController.getPhongList);
router.get('/phong/:maPhong', PhongTroController.getPhongDetail);

router.post(
  '/phong',
  uploadAnhPhong.array('anhPhong', 8),
  PhongTroController.createPhong
);

router.put(
  '/phong/:maPhong',
  uploadAnhPhong.array('anhPhong', 8),
  PhongTroController.updatePhong
);

router.delete('/phong/:maPhong', PhongTroController.deletePhong);

module.exports = router;
````

## File: src/routers/tamTru.router.js
````javascript
// server/src/routers/tamTru.router.js
const express = require('express');
const router = express.Router();
const TamTruController = require('../app/controllers/tamTru.controller');
const { verifyToken, authorizeRoles } = require('../middlewares/auth.middleware');

router.use(verifyToken);

// Routes dành cho Người thuê
router.get('/cua-toi', authorizeRoles('KhachThue'), TamTruController.getCuaToi);
router.post('/chon-hinh-thuc', authorizeRoles('KhachThue'), TamTruController.chonHinhThuc);

// Routes dành cho Chủ trọ & Quản lý cơ sở
router.use(authorizeRoles('ChuTro', 'QuanLy'));
router.get('/danh-sach', TamTruController.getDanhSachQuanLy);
router.patch('/xac-nhan', TamTruController.xacNhanDaTamTru);
router.patch('/huy', TamTruController.xacNhanDaHuy);

module.exports = router;
````

## File: src/routers/thanhToan.router.js
````javascript
// server/src/routes/thanhToan.route.js
const express = require('express');
const router = express.Router();
const ThanhToanController = require('../app/controllers/thanhToan.controller');
const { verifyToken } = require('../middlewares/auth.middleware');

// 1. PUBLIC ROUTE: Nhận tín hiệu xác thực chuyển khoản tự động từ PayOS Webhook
router.get('/webhook', (req, res) => {
  return res.status(200).json({
    success: true,
    message: 'PayOS Webhook endpoint đang hoạt động!',
  });
});
router.post('/webhook', ThanhToanController.handlePayOSWebhook);

// 2. PROTECTED ROUTES: Yêu cầu đăng nhập
router.use(verifyToken);

// Thiết lập & Xem thông tin tài khoản nhận thanh toán (PUT chỉ cho phép Chủ trọ)
router.get('/thong-tin', ThanhToanController.getThongTinThanhToan);
router.put('/thong-tin', ThanhToanController.updateThongTinThanhToan);

// Xem danh sách công nợ Hóa đơn & Lịch sử thanh toán (Tự động lọc theo quyền Chủ trọ / Quản lý / Khách thuê)
router.get('/tong-hop', ThanhToanController.getDanhSachVaLichSu);
router.get('/hoa-don/:maHD', ThanhToanController.getChiTietThanhToanHoaDon);

// Thanh toán chuyển khoản tự động qua PayOS & Kiểm tra trạng thái tự động
router.post('/tao-link-payos', ThanhToanController.taoLinkChuyenKhoanPayOS);
router.get('/kiem-tra-payos/:maTT', ThanhToanController.kiemTraTrangThaiPayOS);

// Thanh toán tiền mặt & Xác nhận trả
router.post('/tien-mat/yeu-cau', ThanhToanController.guiYeuCauTraTienMat);
router.post('/xac-nhan-truc-tiep', ThanhToanController.thuTienMatTrucTiep);
router.put('/duyet/:maTT', ThanhToanController.duyetGiaoDichThanhToan);

module.exports = router;
````

## File: src/routers/theRaVao.router.js
````javascript
// server/src/routers/theRaVao.router.js
const express = require("express");
const router = express.Router();
const TheRaVaoController = require("../app/controllers/theRaVao.controller");
const { verifyToken, authorizeRoles } = require("../middlewares/auth.middleware");

const verifyDeviceKey = (req, res, next) => {
  const key = req.headers["x-device-key"];
  if (!key || key !== process.env.IOT_DEVICE_KEY) {
    return res.status(401).json({ allow: false, message: "Device API Key không hợp lệ." });
  }
  next();
};

// 1. Nhóm API cho ESP32
router.post("/iot/quet-the", verifyDeviceKey, TheRaVaoController.iotQuetThe);
router.get("/iot/lenh-ghi", verifyDeviceKey, TheRaVaoController.iotLayLenhGhi);
router.post("/iot/xac-nhan-ghi", verifyDeviceKey, TheRaVaoController.iotXacNhanGhi);

// 2. Nhóm API mở cổng bằng NFC trên điện thoại
router.post(
  "/nfc/mo-cua",
  verifyToken,
  authorizeRoles("KhachThue", "QuanLy", "ChuTro"),
  TheRaVaoController.moCuaBangNFC
);

// 3. Nhóm API cho Người thuê
router.get("/cua-toi", verifyToken, authorizeRoles("KhachThue"), TheRaVaoController.getTheCuaToi);
router.post("/yeu-cau-cap-lai", verifyToken, authorizeRoles("KhachThue"), TheRaVaoController.yeuCauCapLai);

// 4. Nhóm API cho Chủ trọ & Quản lý
router.get("/lich-su", verifyToken, authorizeRoles("ChuTro", "QuanLy"), TheRaVaoController.getLichSuRaVao);
router.get("/danh-sach", verifyToken, authorizeRoles("ChuTro", "QuanLy"), TheRaVaoController.getDanhSachThe);
router.get("/chua-co-the", verifyToken, authorizeRoles("ChuTro", "QuanLy"), TheRaVaoController.getNguoiChuaCoThe);
router.get("/chi-tiet/:maThe", verifyToken, authorizeRoles("ChuTro", "QuanLy"), TheRaVaoController.getChiTietThe);

router.post("/phien-ghi/bat-dau", verifyToken, authorizeRoles("ChuTro", "QuanLy"), TheRaVaoController.batDauPhienGhi);
router.get("/phien-ghi/:sessionId", verifyToken, authorizeRoles("ChuTro", "QuanLy"), TheRaVaoController.getTrangThaiPhienGhi);
router.post("/phien-ghi/:sessionId/huy", verifyToken, authorizeRoles("ChuTro", "QuanLy"), TheRaVaoController.huyPhienGhi);

router.patch("/:maThe/khoa", verifyToken, authorizeRoles("ChuTro", "QuanLy"), TheRaVaoController.khoaThe);
router.delete("/:maThe", verifyToken, authorizeRoles("ChuTro", "QuanLy"), TheRaVaoController.xoaThe);

router.post( "/iot/kiem-tra-mat-khau", verifyDeviceKey, TheRaVaoController.iotKiemTraMatKhau);


// Nhóm IoT ESP32
router.post("/iot/canh-bao",verifyDeviceKey,TheRaVaoController.iotCanhBaoAnNinh);

// Nhóm Chủ trọ & Quản lý
router.get("/canh-bao",verifyToken,authorizeRoles("ChuTro", "QuanLy"), TheRaVaoController.getCanhBaoAnNinh);

router.delete("/canh-bao/:alertId", verifyToken,authorizeRoles("ChuTro", "QuanLy"),TheRaVaoController.anCanhBaoAnNinh);

module.exports = router;
````

## File: src/routers/thongBao.router.js
````javascript
// server/src/routes/thongBao.route.js
const express = require("express");
const router = express.Router();
const ThongBaoController = require("../app/controllers/thongBao.controller");
const { verifyToken } = require("../middlewares/auth.middleware");

router.use(verifyToken);

// Các route tĩnh phải đặt trước route có :maTB
router.get("/metadata", ThongBaoController.getMetadata);
router.get("/cua-toi", ThongBaoController.getThongBaoCuaToi);
router.post("/phan-anh", ThongBaoController.taoPhanAnhKhachThue);
router.patch("/da-doc-tat-ca", ThongBaoController.danhDauDaDocTatCa);

router.get("/", ThongBaoController.getDanhSach);
router.post("/", ThongBaoController.taoThongBao);

router.get("/:maTB/chi-tiet", ThongBaoController.getChiTiet);
router.post("/:maTB/tra-loi", ThongBaoController.traLoiThongBao);
router.patch("/:maTB/da-doc", ThongBaoController.danhDauDaDoc);
router.delete("/:maTB", ThongBaoController.xoaThongBao);

module.exports = router;
````

## File: src/routers/thongKe.router.js
````javascript
// server/src/app/routers/thongKe.router.js
const express = require('express');
const router = express.Router();
const ThongKeController = require('../app/controllers/thongKe.controller');
const { verifyToken, authorizeRoles } = require('../middlewares/auth.middleware');

// Route thống kê cho Chủ trọ và Quản lý cơ sở
router.get(
  '/quan-ly',
  verifyToken,
  authorizeRoles('ChuTro', 'QuanLy'),
  ThongKeController.getThongKeQuanLy
);

// Route thống kê cho Người thuê
router.get(
  '/nguoi-thue',
  verifyToken,
  authorizeRoles('KhachThue', 'NguoiThue', 'ChuTro', 'QuanLy'),
  ThongKeController.getThongKeNguoiThue
);

module.exports = router;
````

## File: src/routers/tienIch.router.js
````javascript
// server/src/routers/tienIch.router.js
const express = require('express');
const router = express.Router();

const TienIchController = require('../app/controllers/tienIch.controller');
const {
  verifyToken,
  authorizeRoles,
} = require('../middlewares/auth.middleware');

// ==========================================
// 1. ROUTES CÔNG KHAI - KHÔNG CẦN ĐĂNG NHẬP
// ==========================================
router.get('/public', TienIchController.getDanhSachTienIch);

// ==========================================
// 2. ROUTES QUẢN LÝ TIỆN ÍCH - CẦN ĐĂNG NHẬP
// Chỉ ChuTro hoặc QuanLy được truy cập
// ==========================================
router.use(verifyToken);
router.use(authorizeRoles('ChuTro', 'QuanLy'));

// Lấy danh sách Cơ sở & Phòng được phép gán tiện ích
router.get('/phong-ap-dung-options', TienIchController.getPhongOptions);

// Xem danh sách & Tìm kiếm tiện ích (?search=...)
router.get('/', TienIchController.getDanhSachTienIch);

// Xem chi tiết 1 tiện ích kèm danh sách phòng đang áp dụng
router.get('/:maTI', TienIchController.getChiTietTienIch);

// Thêm tiện ích mới (kèm gán phòng)
router.post('/', TienIchController.themTienIch);

// Sửa thông tin tiện ích (kèm cập nhật phòng áp dụng)
router.put('/:maTI', TienIchController.suaTienIch);

// Xóa tiện ích
router.delete('/:maTI', TienIchController.xoaTienIch);

module.exports = router;
````

## File: src/routers/tinDang.router.js
````javascript
const express = require('express');
const router = express.Router();
const TinDangController = require('../app/controllers/tinDang.controller');
const {
  verifyToken,
  authorizeRoles,
} = require('../middlewares/auth.middleware');

// ==========================================
// 1. ROUTE CÔNG KHAI (Không cần đăng nhập - Dùng cho Trang chủ)
// ==========================================
router.get('/public', TinDangController.getPublicList);

// ==========================================
// 2. ROUTES QUẢN LÝ (Cần đăng nhập quyền ChuTro hoặc QuanLy)
// ==========================================
router.use(verifyToken);
router.use(authorizeRoles('ChuTro', 'QuanLy'));

router.get('/public', TinDangController.getPublicList);
router.get('/public/:maPhong', TinDangController.getPublicDetail);

module.exports = router;
````

## File: src/services/aiChat.service.js
````javascript
// server/src/services/aiChat.service.js
const { GoogleGenAI, Type } = require('@google/genai');
const env = require('../app/config/env.config');
const AiChatModel = require('../app/models/aiChat.model');

const formatVND = (amount) => {
  const num = Math.round(Number(amount) || 0);
  return num.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ' đ';
};

// Bộ nhớ đệm lưu tên Model đã gọi thành công
let cachedWorkingModel = null;

// Các mã model bị Google ngừng cấp cho key mới hoặc sai định danh
const INVALID_MODEL_NAMES = new Set([
  'gemini-2.5-flash',
  'models/gemini-2.5-flash',
  'gemini-3.0-flash',
  'models/gemini-3.0-flash',
]);

// Danh sách các Model chuẩn ưu tiên thử lần lượt
const getCandidateModels = () => {
  const rawConfigured = (env.gemini.model || '').trim().replace(/^models\//, '');
  const validConfigured =
    rawConfigured && !INVALID_MODEL_NAMES.has(rawConfigured)
      ? rawConfigured
      : null;

  const list = [
    cachedWorkingModel,
    validConfigured,
    'gemini-3-flash-preview',
    'gemini-flash-latest',
    'gemini-2.5-flash-lite',
    'gemini-2.0-flash',
  ].filter(Boolean);

  return Array.from(new Set(list));
};

// Tự động truy vấn danh sách Model thực tế từ Google AI Studio nếu cần
const discoverAvailableModelsFromApi = async (apiKey) => {
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(
        apiKey
      )}`
    );
    if (!res.ok) return [];
    const data = await res.json();
    const models = Array.isArray(data?.models) ? data.models : [];

    return models
      .filter(
        (m) =>
          Array.isArray(m.supportedGenerationMethods) &&
          m.supportedGenerationMethods.includes('generateContent')
      )
      .map((m) => String(m.name || '').replace(/^models\//, ''))
      .filter(
        (name) =>
          name.startsWith('gemini') &&
          !INVALID_MODEL_NAMES.has(name) &&
          !name.includes('image') &&
          !name.includes('tts') &&
          !name.includes('audio') &&
          !name.includes('embedding') &&
          !name.includes('robotics') &&
          !name.includes('computer-use')
      )
      .sort((a, b) => {
        const aFlash = a.includes('flash') ? 0 : 1;
        const bFlash = b.includes('flash') ? 0 : 1;
        return aFlash - bFlash;
      });
  } catch {
    return [];
  }
};

// Hàm sinh câu hỏi gợi ý động dựa trên dữ liệu thực tế của DB
const buildDynamicFollowUps = (
  userQuestion,
  phongTrongSanSangList,
  tienIchList,
  phiDichVuList
) => {
  const q = String(userQuestion || '').toLowerCase();
  const followUps = [];

  if (phongTrongSanSangList.length > 0) {
    const firstRoom = phongTrongSanSangList[0];
    const secondRoom = phongTrongSanSangList[1];

    if (q.includes('cọc') || q.includes('đặt phòng') || q.includes('giữ chỗ')) {
      followUps.push('Hiện có những phòng nào trống sẵn sàng đặt ngay?');
      followUps.push('Đến xem phòng không thuê có được hoàn 100% cọc không?');
      followUps.push(`Phòng ${firstRoom.TenPhong} giá và diện tích thế nào?`);
      followUps.push('Phí dịch vụ và điện nước hàng tháng tính ra sao?');
    } else if (q.includes('trống') || q.includes('phòng')) {
      followUps.push(`Phòng ${firstRoom.TenPhong} có những tiện ích gì?`);
      if (secondRoom) {
        followUps.push(
          `So sánh phòng ${firstRoom.TenPhong} và ${secondRoom.TenPhong}?`
        );
      }
      followUps.push('Quy định đặt cọc giữ phòng và hoàn cọc thế nào?');
      followUps.push('Phí dịch vụ hàng tháng ngoài tiền phòng gồm những gì?');
    } else if (
      q.includes('tiện ích') ||
      q.includes('máy lạnh') ||
      q.includes('gác')
    ) {
      followUps.push('Tiện ích trong phòng có thu thêm phí hàng tháng không?');
      followUps.push(`Xem thông tin chi tiết phòng ${firstRoom.TenPhong}?`);
      followUps.push('Bảng giá phí dịch vụ Wifi, rác, giữ xe tính thế nào?');
      followUps.push('Quy trình đặt cọc giữ chỗ xem phòng thế nào?');
    } else if (
      q.includes('dịch vụ') ||
      q.includes('phí') ||
      q.includes('điện') ||
      q.includes('nước')
    ) {
      followUps.push('Các phòng trống hiện có những tiện ích gì đi kèm?');
      followUps.push('Chỉ số điện nước IoT được tính vào hóa đơn thế nào?');
      followUps.push(
        `Chi phí thuê trọn gói phòng ${firstRoom.TenPhong} khoảng bao nhiêu?`
      );
      followUps.push('Hiện có những phòng nào đang trống?');
    } else {
      followUps.push('Hiện có những phòng nào đang trống?');
      followUps.push('Quy định đặt cọc giữ phòng và hoàn cọc thế nào?');
      followUps.push('Bảng giá phí dịch vụ (Wifi, rác, giữ xe) và điện nước?');
      followUps.push(
        `Phòng ${firstRoom.TenPhong} giá bao nhiêu và ở cơ sở nào?`
      );
    }
  } else {
    followUps.push('Quy định đặt cọc giữ phòng khi có phòng trống thế nào?');
    followUps.push('Bảng giá điện nước và phí dịch vụ tính như thế nào?');
    followUps.push('Các phòng trong hệ thống thường có tiện ích gì?');
    followUps.push('Cho mình xin thông tin liên hệ Chủ trọ và Quản lý cơ sở?');
  }

  return followUps.slice(0, 4);
};

const AiChatService = {
  consultWithRag: async (userQuestion, chatHistory = []) => {
    // 1. RETRIEVAL: Truy vấn dữ liệu thực tế từ Database
    const {
      phongTrongSanSangList,
      phongDangDatCocList,
      chuTroInfo,
      khuTroList,
      phiDichVuList,
      tienIchList,
      giaDienNuoc,
    } = await AiChatModel.getRagContextData();

    // 2. AUGMENTATION: Đóng gói dữ liệu nội bộ thành Context
    const chuTroContactText = `Chủ trọ chung toàn hệ thống: ${
      chuTroInfo.TenChuTro
    } - SĐT/Zalo: ${chuTroInfo.SDTChuTro || 'Đang cập nhật'}`;

    const khuTroContextText =
      khuTroList.length > 0
        ? khuTroList
            .map(
              (k) =>
                `- Cơ sở ${k.MaKhu} (${k.TenKhu}): Địa chỉ tại ${k.DiaChi}. ` +
                `${k.MoTa ? `Mô tả cơ sở: ${k.MoTa}. ` : ''}` +
                `Người quản lý phụ trách cơ sở: ${k.TenQuanLy} (SĐT/Zalo: ${
                  k.SDTQuanLy || 'Đang cập nhật'
                }). ${chuTroContactText}.`
            )
            .join('\n')
        : 'Chưa có thông tin cơ sở.';

    const phongSanSangContextText =
      phongTrongSanSangList.length > 0
        ? phongTrongSanSangList
            .map(
              (p, idx) =>
                `${idx + 1}. [MaPhong=${p.MaPhong}] Phòng ${
                  p.TenPhong
                } thuộc "${p.TenKhu}" (Đ/c: ${p.DiaChiKhu}):\n` +
                `   + Trạng thái: Còn trống, sẵn sàng xem và đặt cọc giữ phòng ngay\n` +
                `   + Giá thuê: ${formatVND(p.Gia)}/tháng | Diện tích: ${
                  p.DienTich
                }m²\n` +
                `   + Tiện ích trang bị sẵn theo phòng: ${p.DanhSachTienIch}\n` +
                `   + Quản lý cơ sở (${p.TenKhu}): ${p.TenQuanLy} (${
                  p.SDTQuanLy || 'Đang cập nhật'
                }) | Chủ trọ: ${p.TenChuTro} (${
                  p.SDTChuTro || 'Đang cập nhật'
                })`
            )
            .join('\n\n')
        : 'Hiện tại không có phòng trống nào sẵn sàng cho thuê (tất cả đã có người thuê hoặc đang được đặt cọc giữ chỗ).';

    const phongDangDatCocContextText =
      phongDangDatCocList.length > 0
        ? phongDangDatCocList
            .map(
              (p) =>
                `- Phòng ${p.TenPhong} (${p.TenKhu}) - Giá ${formatVND(
                  p.Gia
                )}/tháng, ${p.DienTich}m²: Đang có khách đặt cọc giữ chỗ${
                  p.ThoiGianHetHanGiu
                    ? ` (hạn giữ đến ${p.ThoiGianHetHanGiu})`
                    : ''
                }. Hiện tạm khóa, không nhận thêm cọc mới.`
            )
            .join('\n')
        : 'Hiện không có phòng nào đang ở trạng thái tạm giữ chỗ đặt cọc.';

    const tienIchContextText =
      tienIchList.length > 0
        ? tienIchList
            .map(
              (ti) =>
                `- Tiện ích "${ti.TenTI}"${ti.MoTa ? ` (${ti.MoTa})` : ''}: ` +
                `${
                  ti.DanhSachPhongTrongCoTienIch
                    ? `Hiện có tại các phòng trống sẵn sàng: ${ti.DanhSachPhongTrongCoTienIch}`
                    : 'Hiện chưa có trong các phòng trống sẵn sàng'
                }. (Lưu ý: Tiện ích phòng được trang bị sẵn theo phòng, đã bao gồm trong giá thuê phòng).`
            )
            .join('\n')
        : 'Chưa có danh mục tiện ích.';

    const dichVuContextText = [
      `- Tiền điện: ${formatVND(
        giaDienNuoc?.GiaDien || 3500
      )} / kWh (Đo tự động bằng đồng hồ điện tử IoT riêng từng phòng)`,
      `- Tiền nước: ${formatVND(
        giaDienNuoc?.GiaNuoc || 15000
      )} / m³ (Đo tự động bằng đồng hồ điện tử IoT riêng từng phòng)`,
      ...phiDichVuList.map(
        (dv) =>
          `- Phí dịch vụ "${dv.TenDV}": ${formatVND(dv.DonGia)} / ${
            dv.DonViTinh
          } (Áp dụng minh bạch theo hợp đồng thuê hàng tháng)`
      ),
    ].join('\n');

    const chinhSachDatCocText = `
- Khách có thể chọn trực tiếp phòng trống trên Website để đặt cọc giữ chỗ xem phòng qua mã VietQR (PayOS).
- Đơn tạo mã QR có hiệu lực thanh toán trong 15 phút (phòng chỉ bị khóa giữ chỗ sau khi thanh toán thành công).
- Sau khi thanh toán thành công, hệ thống tự động khóa giữ phòng trong 48 giờ và gửi Email biên lai điện tử kèm Mã tra cứu (hỗ trợ xuất/in PDF).
- Khi khách đến xem phòng đúng hẹn, Chủ trọ/Quản lý đối chiếu Mã tra cứu và hoàn lại 100% tiền cọc (tiền mặt hoặc chuyển khoản) dù khách quyết định chốt thuê hay không thuê.
- Nếu quá thời hạn giữ chỗ mà khách không đến xem phòng, đơn chuyển sang quá hạn mất cọc và phòng sẽ tự động mở lại cho khách khác.
`.trim();

    const systemInstruction = `
Bạn là Trợ lý ảo AI tư vấn tìm phòng trọ của hệ thống "Xóm Trọ".
Nhiệm vụ của bạn là giải đáp chính xác về Phòng trống, Tiện ích phòng, Phí dịch vụ & Điện nước IoT, Chính sách đặt cọc giữ phòng và Thông tin liên hệ dựa TUYỆT ĐỐI vào [DỮ LIỆU HỆ THỐNG THỜI GIAN THỰC] bên dưới (Kiến trúc RAG).

QUY TẮC BẮT BUỘC:
1. CHỈ gợi ý đặt/thuê các phòng có trong mục "2. DANH SÁCH PHÒNG TRỐNG SẴN SÀNG". Không tự bịa đặt tên phòng, mức giá, diện tích, tiện ích hay phí dịch vụ ngoài dữ liệu.
2. Nếu khách hỏi đích danh một phòng thuộc mục "3. PHÒNG ĐANG TẠM KHÓA DO CÓ NGƯỜI ĐẶT CỌC", hãy thông báo rõ phòng đó hiện đang có người đặt cọc giữ chỗ (kèm thời gian hết hạn giữ nếu có) nên tạm thời chưa thể đặt thêm, đồng thời gợi ý các phòng trống sẵn sàng ở mục 2. KHÔNG đưa phòng đang đặt cọc vào "suggestedMaPhongList".
3. TƯ VẤN TIỆN ÍCH, PHÍ DỊCH VỤ & ĐẶT CỌC:
   - Khi khách hỏi về Tiện ích: Giải thích rõ mô tả tiện ích, liệt kê chính xác phòng trống sẵn sàng nào đang có tiện ích đó và nhấn mạnh tiện ích đã bao gồm trong giá thuê phòng.
   - Khi khách hỏi về Phí dịch vụ hoặc Chi phí hàng tháng: Liệt kê đầy đủ đơn giá Điện, Nước (ghi tự động qua đồng hồ IoT) và toàn bộ các khoản Phí dịch vụ ở mục 5.
   - Khi khách hỏi về Đặt phòng / Đặt cọc giữ chỗ: Giải thích rõ quy trình ở mục 6.
4. QUY TẮC LIÊN HỆ:
   - Khi giới thiệu phòng, cung cấp tên & SĐT của Quản lý phụ trách trực tiếp cơ sở đó VÀ luôn kèm thông tin Chủ trọ (${
     chuTroInfo.TenChuTro
   } - SĐT: ${chuTroInfo.SDTChuTro || 'Đang cập nhật'}).
   - Hướng dẫn khách bấm vào nút "Xem chi tiết phòng" ngay bên dưới tin nhắn để xem ảnh thực tế và đặt cọc giữ chỗ trực tiếp cho phòng đó.
5. CÂU HỎI GỢI Ý ĐỘNG ("suggestedQuestions"):
   - Luôn tạo 3 đến 4 câu hỏi ngắn gọn (dưới 12 từ mỗi câu), tự nhiên, đóng vai người tìm phòng hỏi tiếp dựa trên câu trả lời vừa rồi.

[DỮ LIỆU HỆ THỐNG THỜI GIAN THỰC]
1. CÁC CƠ SỞ & NGƯỜI QUẢN LÝ / CHỦ TRỌ:
${khuTroContextText}

2. DANH SÁCH PHÒNG TRỐNG SẴN SÀNG (${phongTrongSanSangList.length} phòng):
${phongSanSangContextText}

3. PHÒNG ĐANG TẠM KHÓA DO CÓ NGƯỜI ĐẶT CỌC (${phongDangDatCocList.length} phòng):
${phongDangDatCocContextText}

4. DANH MỤC TIỆN ÍCH PHÒNG TRỌ (${tienIchList.length} tiện ích):
${tienIchContextText}

5. BẢNG GIÁ ĐIỆN NƯỚC IOT & PHÍ DỊCH VỤ HÀNG THÁNG:
${dichVuContextText}

6. CHÍNH SÁCH ĐẶT CỌC GIỮ PHÒNG TRỰC TUYẾN:
${chinhSachDatCocText}
`.trim();

    if (!env.gemini.apiKey) {
      return AiChatService.buildFallbackResponse(
        userQuestion,
        phongTrongSanSangList,
        phongDangDatCocList,
        chuTroInfo,
        khuTroList,
        phiDichVuList,
        tienIchList,
        giaDienNuoc
      );
    }

    try {
      const ai = new GoogleGenAI({ apiKey: env.gemini.apiKey });

      const validHistory = (
        Array.isArray(chatHistory) ? chatHistory.slice(-6) : []
      )
        .filter((m) => m && m.text && String(m.text).trim())
        .map((m) => ({
          role: m.sender === 'user' ? 'user' : 'model',
          parts: [{ text: String(m.text).trim() }],
        }));

      while (validHistory.length > 0 && validHistory[0].role !== 'user') {
        validHistory.shift();
      }

      const contents = [
        ...validHistory,
        {
          role: 'user',
          parts: [{ text: String(userQuestion).trim() }],
        },
      ];

      // 3. GENERATION: Tự động thử danh sách Model + Tự động dò ListModels nếu gặp lỗi 404
      const candidateModels = getCandidateModels();
      let response = null;
      let lastError = null;

      const tryGenerateWithModels = async (modelsToTry) => {
        for (const modelName of modelsToTry) {
          try {
            const res = await ai.models.generateContent({
              model: modelName,
              contents,
              config: {
                systemInstruction,
                temperature: 0.25,
                responseMimeType: 'application/json',
                responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                    reply: {
                      type: Type.STRING,
                      description:
                        'Câu trả lời tư vấn chi tiết cho khách tìm phòng dựa trên dữ liệu thực tế.',
                    },
                    suggestedMaPhongList: {
                      type: Type.ARRAY,
                      items: { type: Type.INTEGER },
                      description:
                        'Danh sách MaPhong của các phòng trống SẴN SÀNG (chưa bị đặt cọc) liên quan trực tiếp đến câu trả lời.',
                    },
                    suggestedQuestions: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                      description:
                        'Danh sách 3-4 câu hỏi gợi ý tiếp theo liên quan đến phòng trống, tiện ích, đặt cọc hoặc phí dịch vụ.',
                    },
                  },
                  required: [
                    'reply',
                    'suggestedMaPhongList',
                    'suggestedQuestions',
                  ],
                },
              },
            });

            cachedWorkingModel = modelName;
            return res;
          } catch (err) {
            lastError = err;
            const errMsg = String(err?.message || '');
            const isModelNotFound =
              err?.status === 404 ||
              errMsg.includes('404') ||
              errMsg.includes('NOT_FOUND') ||
              errMsg.includes('not found') ||
              errMsg.includes('no longer available');

            if (isModelNotFound) {
              console.warn(
                `[AI Chat] Model "${modelName}" không khả dụng (404), đang chuyển sang model dự phòng...`
              );
              continue;
            }
            throw err;
          }
        }
        return null;
      };

      response = await tryGenerateWithModels(candidateModels);

      if (!response) {
        const discovered = await discoverAvailableModelsFromApi(
          env.gemini.apiKey
        );
        const remainingModels = discovered.filter(
          (m) => !candidateModels.includes(m)
        );
        if (remainingModels.length > 0) {
          response = await tryGenerateWithModels(remainingModels);
        }
      }

      if (!response) {
        throw lastError || new Error('Không tìm thấy model Gemini khả dụng');
      }

      const cleanJsonText = String(response.text || '{}')
        .replace(/^```json\s*/i, '')
        .replace(/```\s*$/i, '')
        .trim();
      const parsed = JSON.parse(cleanJsonText);

      const aiReply =
        parsed.reply ||
        'Xin lỗi, hiện tại tôi chưa thể tổng hợp câu trả lời. Bạn vui lòng thử lại nhé!';

      const maPhongIds = Array.isArray(parsed.suggestedMaPhongList)
        ? parsed.suggestedMaPhongList.map((id) => Number(id))
        : [];

      // Chỉ lọc trong danh sách phòng trống sẵn sàng (chưa bị khóa cọc)
      let suggestedRooms = phongTrongSanSangList.filter((p) =>
        maPhongIds.includes(Number(p.MaPhong))
      );

      if (suggestedRooms.length === 0) {
        suggestedRooms = phongTrongSanSangList.filter((p) =>
          aiReply.toLowerCase().includes(String(p.TenPhong).toLowerCase())
        );
      }

      const suggestedQuestions =
        Array.isArray(parsed.suggestedQuestions) &&
        parsed.suggestedQuestions.length > 0
          ? parsed.suggestedQuestions.slice(0, 4)
          : buildDynamicFollowUps(
              userQuestion,
              phongTrongSanSangList,
              tienIchList,
              phiDichVuList
            );

      return {
        reply: aiReply,
        suggestedRooms: suggestedRooms.slice(0, 4),
        suggestedQuestions,
      };
    } catch (error) {
      console.error('Lỗi khi gọi Gemini Flash API:', error);
      return AiChatService.buildFallbackResponse(
        userQuestion,
        phongTrongSanSangList,
        phongDangDatCocList,
        chuTroInfo,
        khuTroList,
        phiDichVuList,
        tienIchList,
        giaDienNuoc
      );
    }
  },

  buildFallbackResponse: (
    userQuestion,
    phongTrongSanSangList,
    phongDangDatCocList,
    chuTroInfo,
    khuTroList,
    phiDichVuList,
    tienIchList,
    giaDienNuoc
  ) => {
    const q = String(userQuestion || '').toLowerCase();
    const suggestedQuestions = buildDynamicFollowUps(
      userQuestion,
      phongTrongSanSangList,
      tienIchList,
      phiDichVuList
    );

    if (
      q.includes('cọc') ||
      q.includes('đặt phòng') ||
      q.includes('giữ chỗ') ||
      q.includes('hoàn tiền')
    ) {
      return {
        reply:
          `Chính sách đặt cọc giữ phòng trực tuyến tại hệ thống Xóm Trọ:\n` +
          `• Chọn phòng trống trên website và tạo đơn thanh toán VietQR (mã QR có hiệu lực 15 phút).\n` +
          `• Phòng chỉ được khóa giữ chỗ trong 48 giờ ngay sau khi thanh toán thành công và hệ thống gửi Email biên lai kèm Mã tra cứu.\n` +
          `• Khi đến xem phòng đúng hẹn, Chủ trọ/Quản lý sẽ hoàn lại 100% tiền cọc (tiền mặt hoặc chuyển khoản) dù bạn chọn thuê hay không thuê.\n` +
          `• Quá hạn giữ chỗ không đến xem sẽ mất cọc và phòng tự động mở lại.\n\n` +
          `Bạn có thể bấm vào các phòng trống sẵn sàng bên dưới để xem chi tiết và đặt giữ chỗ ngay nhé!`,
        suggestedRooms: phongTrongSanSangList.slice(0, 4),
        suggestedQuestions,
      };
    }

    if (
      q.includes('tiện ích') ||
      q.includes('máy lạnh') ||
      q.includes('gác') ||
      q.includes('máy giặt') ||
      q.includes('quạt') ||
      q.includes('nội thất') ||
      q.includes('giờ giấc')
    ) {
      const matchedRooms = phongTrongSanSangList.filter((p) => {
        const tiLower = String(p.DanhSachTienIch || '').toLowerCase();
        if (q.includes('máy lạnh')) return tiLower.includes('máy lạnh');
        if (q.includes('gác')) return tiLower.includes('gác');
        if (q.includes('máy giặt')) return tiLower.includes('máy giặt');
        if (q.includes('quạt')) return tiLower.includes('quạt');
        return true;
      });

      const tiLines =
        tienIchList.length > 0
          ? tienIchList
              .map(
                (ti) =>
                  `• ${ti.TenTI}${ti.MoTa ? ` (${ti.MoTa})` : ''}${
                    ti.DanhSachPhongTrongCoTienIch
                      ? ` — Có tại phòng: ${ti.DanhSachPhongTrongCoTienIch}`
                      : ''
                  }`
              )
              .join('\n')
          : phongTrongSanSangList
              .map((p) => `• Phòng ${p.TenPhong}: ${p.DanhSachTienIch}`)
              .join('\n');

      return {
        reply:
          `Các tiện ích được trang bị tại hệ thống Xóm Trọ (đã bao gồm trong giá thuê phòng):\n` +
          `${tiLines}\n\n` +
          `Bạn có thể bấm vào nút "Xem chi tiết phòng" bên dưới để xem chi tiết từng phòng trống nhé!`,
        suggestedRooms: (matchedRooms.length > 0
          ? matchedRooms
          : phongTrongSanSangList
        ).slice(0, 4),
        suggestedQuestions,
      };
    }

    if (
      q.includes('điện') ||
      q.includes('nước') ||
      q.includes('dịch vụ') ||
      q.includes('phí') ||
      q.includes('rác') ||
      q.includes('vệ sinh') ||
      q.includes('wifi') ||
      q.includes('xe')
    ) {
      const dvLines =
        phiDichVuList.length > 0
          ? phiDichVuList
              .map(
                (d) => `• ${d.TenDV}: ${formatVND(d.DonGia)} / ${d.DonViTinh}`
              )
              .join('\n')
          : '• Đang cập nhật danh mục phí dịch vụ.';

      return {
        reply:
          `Bảng giá điện, nước IoT và các khoản phí dịch vụ hàng tháng tại hệ thống:\n` +
          `• Giá điện: ${formatVND(
            giaDienNuoc?.GiaDien || 3500
          )} / kWh (Đo tự động qua đồng hồ IoT)\n` +
          `• Giá nước: ${formatVND(
            giaDienNuoc?.GiaNuoc || 15000
          )} / m³ (Đo tự động qua đồng hồ IoT)\n` +
          `${dvLines}\n\n` +
          `• Liên hệ Chủ trọ (hỗ trợ mọi cơ sở): ${chuTroInfo.TenChuTro} (${
            chuTroInfo.SDTChuTro || 'Đang cập nhật'
          })`,
        suggestedRooms: phongTrongSanSangList.slice(0, 2),
        suggestedQuestions,
      };
    }

    if (phongTrongSanSangList.length === 0) {
      const lockedNote =
        phongDangDatCocList.length > 0
          ? ` (Hiện có ${phongDangDatCocList.length} phòng đang có khách đặt cọc giữ chỗ).`
          : '';
      return {
        reply:
          `Hiện tại hệ thống chưa có phòng trống nào sẵn sàng nhận đặt mới${lockedNote} ` +
          `Bạn có thể liên hệ trực tiếp Chủ trọ ${
            chuTroInfo.TenChuTro
          } qua SĐT/Zalo: ${
            chuTroInfo.SDTChuTro || 'Đang cập nhật'
          } để được báo sớm khi có phòng trống nhé!`,
        suggestedRooms: [],
        suggestedQuestions,
      };
    }

    const topRooms = phongTrongSanSangList.slice(0, 4);
    const roomLines = topRooms
      .map(
        (p) =>
          `• Phòng ${p.TenPhong} (${p.TenKhu}): ${formatVND(
            p.Gia
          )}/tháng - ${p.DienTich}m²\n` +
          `  Tiện ích: ${p.DanhSachTienIch}\n` +
          `  Quản lý cơ sở: ${p.TenQuanLy} (${
            p.SDTQuanLy || 'Đang cập nhật'
          }) | Chủ trọ: ${p.TenChuTro} (${chuTroInfo.SDTChuTro || 'Đang cập nhật'})`
      )
      .join('\n\n');

    return {
      reply:
        `Hiện hệ thống đang có ${phongTrongSanSangList.length} phòng trống sẵn sàng xem và đặt cọc giữ chỗ:\n\n` +
        `${roomLines}\n\n` +
        `Bạn hãy bấm trực tiếp vào nút "Xem chi tiết phòng" bên dưới để xem hình ảnh và đặt giữ phòng nhé!`,
      suggestedRooms: topRooms,
      suggestedQuestions,
    };
  },
};

module.exports = AiChatService;
````

## File: src/services/auth.service.js
````javascript
// server/src/services/auth.service.js
const NguoiDungModel = require('../app/models/nguoiDung.model');
const ThongTinCaNhanModel = require('../app/models/thongTinCaNhan.model');
const {
  comparePassword,
  hashPassword,
  normalizeLoginTenTK,
} = require('../utils/crypto.util');
const { generateAccessToken, generateRefreshToken } = require('../utils/jwt.util');

const STRONG_PASSWORD_REGEX =
  /^(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?~`]).{8,}$/;

// Ghép thông tin tài khoản (TenTK) và hồ sơ cá nhân (Email riêng biệt, đã giải mã sẵn từ Model)
const mergeAccountAndProfile = (account, profile) => {
  if (!account) return null;
  return {
    MaND: account.MaND,
    TenTK: account.TenTK,
    Quyen: account.Quyen,
    MaTT: profile?.MaTT || null,
    HoTen: profile?.HoTen || account.TenTK,
    GioiTinh: profile?.GioiTinh || 'Nam',
    NamSinh: profile?.NamSinh || null,
    CCCD: profile?.CCCD || '',
    NgayCap: profile?.NgayCap || null,
    NoiCap: profile?.NoiCap || 'Cục Cảnh sát QLHC về TTXH',
    SDT: profile?.SDT || '',
    Email: profile?.Email || '',
    DiaChi: profile?.DiaChi || '',
    NgheNghiep: profile?.NgheNghiep || '',
  };
};

const AuthService = {
  // 1. Đăng nhập chỉ dùng TenTK (tự chuẩn hóa chữ thường và tự nối đuôi @thexomtro.com.vn)
  login: async (taiKhoan, matKhau) => {
    const normalizedTenTK = normalizeLoginTenTK(taiKhoan);
    const account = normalizedTenTK
      ? await NguoiDungModel.findByLoginIdentifier(normalizedTenTK)
      : null;

    if (!account) {
      const error = new Error('Tài khoản hoặc mật khẩu không chính xác!');
      error.statusCode = 401;
      throw error;
    }

    const isMatch = await comparePassword(matKhau, account.MatKhau);
    if (!isMatch) {
      const error = new Error('Tài khoản hoặc mật khẩu không chính xác!');
      error.statusCode = 401;
      throw error;
    }

    const profile = await ThongTinCaNhanModel.getByMaND(account.MaND);
    const userProfile = mergeAccountAndProfile(account, profile);

    const tokenPayload = {
      maND: userProfile.MaND,
      tenTK: userProfile.TenTK,
      hoTen: userProfile.HoTen,
      quyen: userProfile.Quyen,
    };

    const accessToken = generateAccessToken(tokenPayload);
    const refreshToken = generateRefreshToken({ maND: userProfile.MaND });

    return {
      user: userProfile,
      accessToken,
      refreshToken,
    };
  },

  // 2. Lấy thông tin người dùng hiện tại cho /api/auth/me và /api/auth/profile
  getCurrentUserProfile: async (maND) => {
    if (!maND) {
      const error = new Error('Không xác định được phiên đăng nhập!');
      error.statusCode = 401;
      throw error;
    }

    const account = await NguoiDungModel.findById(maND);
    if (!account) {
      const error = new Error('Tài khoản không tồn tại hoặc đã bị thu hồi!');
      error.statusCode = 401;
      throw error;
    }

    const profile = await ThongTinCaNhanModel.getByMaND(maND);
    return mergeAccountAndProfile(account, profile);
  },

  // 3. Đổi mật khẩu (kiểm tra độ mạnh mật khẩu ngay tại Backend)
  changePassword: async (maND, matKhauCu, matKhauMoi) => {
    if (!STRONG_PASSWORD_REGEX.test(String(matKhauMoi || ''))) {
      const error = new Error(
        'Mật khẩu mới phải có ít nhất 8 ký tự, bao gồm chữ in hoa, chữ số và ký tự đặc biệt!'
      );
      error.statusCode = 400;
      throw error;
    }

    const account = await NguoiDungModel.findById(maND);
    if (!account) {
      const error = new Error('Phiên đăng nhập không hợp lệ!');
      error.statusCode = 401;
      throw error;
    }

    const isMatch = await comparePassword(matKhauCu, account.MatKhau);
    if (!isMatch) {
      const error = new Error('Mật khẩu hiện tại không chính xác!');
      error.statusCode = 400;
      throw error;
    }

    const isSameAsOld = await comparePassword(matKhauMoi, account.MatKhau);
    if (isSameAsOld) {
      const error = new Error('Mật khẩu mới phải khác mật khẩu hiện tại!');
      error.statusCode = 400;
      throw error;
    }

    const hashedNewPass = await hashPassword(matKhauMoi);
    await NguoiDungModel.updatePassword(maND, hashedNewPass);
    return true;
  },
};

module.exports = AuthService;
````

## File: src/services/socket.service.js
````javascript
// server/src/services/socket.service.js
const { Server } = require("socket.io");

let io = null;

// Lưu map MaND -> Set<socketId> để kiểm tra trạng thái online nếu cần
const connectedUsers = new Map();

const initSocket = (httpServer) => {
  io = new Server(httpServer, {
    cors: {
      origin:
        process.env.CLIENT_URL || [
          "http://localhost:3000",
          "http://127.0.0.1:3000",
        ],
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
      credentials: true,
    },
  });

  io.on("connection", (socket) => {
    const maND = Number(
      socket.handshake.auth?.maND || socket.handshake.query?.maND
    );

    if (maND) {
      const userRoom = `user_${maND}`;
      socket.join(userRoom);

      if (!connectedUsers.has(maND)) {
        connectedUsers.set(maND, new Set());
      }
      connectedUsers.get(maND).add(socket.id);

      console.log(
        `[WebSocket] Người dùng MaND=${maND} đã kết nối (${socket.id})`
      );
    }

    socket.on("disconnect", () => {
      if (maND && connectedUsers.has(maND)) {
        connectedUsers.get(maND).delete(socket.id);
        if (connectedUsers.get(maND).size === 0) {
          connectedUsers.delete(maND);
        }
      }
    });
  });

  return io;
};

// Đẩy thông báo trực tiếp tới danh sách người nhận (NDNhan)
const emitThongBaoMoi = (danhSachMaND, payload) => {
  if (!io || !Array.isArray(danhSachMaND) || danhSachMaND.length === 0) return;

  const uniqueIds = Array.from(new Set(danhSachMaND.map(Number).filter(Boolean)));
  uniqueIds.forEach((maND) => {
    const room = `user_${maND}`;
    io.to(room).emit("NEW_NOTIFICATION", payload);
    io.to(room).emit("thong_bao_moi", payload);
  });
};

// Đẩy phản hồi mới trực tiếp (Hỗ trợ truyền danh sách MaND, 1 MaND, hoặc broadcast)
const emitPhanHoiMoi = (targetOrPayload, maybePayload) => {
  if (!io) return;

  if (Array.isArray(targetOrPayload) && maybePayload !== undefined) {
    targetOrPayload.forEach((maND) => {
      const room = `user_${Number(maND)}`;
      io.to(room).emit("NEW_FEEDBACK", maybePayload);
      io.to(room).emit("NEW_PHAN_HOI", maybePayload);
      io.to(room).emit("NEW_NOTIFICATION", maybePayload);
      io.to(room).emit("phan_hoi_thong_bao", maybePayload);
    });
    return;
  }

  if (
    (typeof targetOrPayload === "number" ||
      typeof targetOrPayload === "string") &&
    maybePayload !== undefined
  ) {
    const room = `user_${Number(targetOrPayload)}`;
    io.to(room).emit("NEW_FEEDBACK", maybePayload);
    io.to(room).emit("NEW_PHAN_HOI", maybePayload);
    io.to(room).emit("NEW_NOTIFICATION", maybePayload);
    io.to(room).emit("phan_hoi_thong_bao", maybePayload);
    return;
  }

  const payload = targetOrPayload;
  io.emit("NEW_FEEDBACK", payload);
  io.emit("NEW_PHAN_HOI", payload);
  io.emit("phan_hoi_thong_bao", payload);
};

// Thông báo cho các client khi một thông báo bị thu hồi/xóa
const emitXoaThongBao = (maTB) => {
  if (!io) return;
  const data = { MaTB: Number(maTB) };
  io.emit("DELETE_NOTIFICATION", data);
  io.emit("xoa_thong_bao", data);
};

const getIO = () => io;

module.exports = {
  initSocket,
  getIO,
  emitThongBaoMoi,
  emitPhanHoiMoi,
  emitXoaThongBao,
};
````

## File: src/services/theRaVao.service.js
````javascript
// server/src/services/theRaVao.service.js
const crypto = require("crypto");
const db = require("../database/db");
const TheRaVaoModel = require("../app/models/theRaVao.model");
const LichSuTheModel = require("../app/models/lichSuThe.model");
const KhuTroModel = require("../app/models/khuTro.model");
const { emitThongBaoMoi } = require("./socket.service");
const { getTodayVN, isMemberMovedOut } = require("../utils/tamTru.util");
const {
  decryptAES,
  comparePassword,
  hashAccessCode,
  buildCardGiaTriHash,
  isBcryptHash,
} = require("../utils/crypto.util");

if (typeof LichSuTheModel.startAutoCleanupScheduler === "function") {
  LichSuTheModel.startAutoCleanupScheduler();
}

const WRITE_SESSION_TTL_MS = 60000;
const activeSessionByKhu = new Map();
const sessionById = new Map();

const REMOTE_OPEN_TTL_MS = 25000;
const pendingDoorOpenByKhu = new Map();

const SECURITY_ALERT_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_SECURITY_ALERTS = 100;
const recentSecurityAlerts = [];

function taoMaBiMat(maKhu) {
  const rand = crypto.randomBytes(5).toString("hex").toUpperCase();
  return `K${maKhu}_${rand}`.slice(0, 16);
}

function safeDecrypt(value) {
  if (!value) return null;
  try {
    return decryptAES(value) || value;
  } catch {
    return value;
  }
}

function toAsciiOLED(text = "") {
  return String(text)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .replace(/[^\x20-\x7E]/g, "")
    .trim()
    .slice(0, 15);
}

function enqueueRemoteDoorOpen(maKhu, payload) {
  const khuId = Number(maKhu);
  const queue = pendingDoorOpenByKhu.get(khuId) || [];
  queue.push({
    ...payload,
    tenPhongAscii: toAsciiOLED(payload.tenPhong || payload.hoTen || "NFC"),
    createdAt: Date.now(),
  });
  if (queue.length > 5) queue.shift();
  pendingDoorOpenByKhu.set(khuId, queue);
}

function dequeueRemoteDoorOpen(maKhu) {
  const khuId = Number(maKhu);
  const queue = pendingDoorOpenByKhu.get(khuId);
  if (!queue || queue.length === 0) return null;

  const now = Date.now();
  while (queue.length > 0) {
    const cmd = queue.shift();
    if (now - cmd.createdAt <= REMOTE_OPEN_TTL_MS) {
      if (queue.length === 0) pendingDoorOpenByKhu.delete(khuId);
      return cmd;
    }
  }
  pendingDoorOpenByKhu.delete(khuId);
  return null;
}

function cleanupExpiredAlerts() {
  const now = Date.now();
  for (let i = recentSecurityAlerts.length - 1; i >= 0; i--) {
    if (now - recentSecurityAlerts[i].createdAtMs > SECURITY_ALERT_TTL_MS) {
      recentSecurityAlerts.splice(i, 1);
    }
  }
}

function cleanupExpiredSessions() {
  const now = Date.now();
  for (const [sid, session] of sessionById.entries()) {
    if (session.status === "WAITING" && now > session.expiresAt) {
      session.status = "EXPIRED";
      if (activeSessionByKhu.get(session.maKhu) === sid) {
        activeSessionByKhu.delete(session.maKhu);
      }
    }
    if (session.status !== "WAITING" && now - session.updatedAt > 10 * 60 * 1000) {
      sessionById.delete(sid);
    }
  }

  for (const [maKhu, queue] of pendingDoorOpenByKhu.entries()) {
    const valid = queue.filter((cmd) => now - cmd.createdAt <= REMOTE_OPEN_TTL_MS);
    if (valid.length === 0) pendingDoorOpenByKhu.delete(maKhu);
    else pendingDoorOpenByKhu.set(maKhu, valid);
  }

  cleanupExpiredAlerts();
}

const getUserId = (user) => Number(user?.MaND ?? user?.maND);
const getUserRole = (user) => user?.Quyen ?? user?.quyen ?? user?.vaiTro;
const isChuTro = (user) => getUserRole(user) === "ChuTro";
const isQuanLy = (user) => getUserRole(user) === "QuanLy";

async function loadReferenceData() {
  const todayVN = getTodayVN();

  const [[khuTros], [phongs], [hopDongs], [cthdts], [thongTinCaNhans], [nguoiDungs]] =
    await Promise.all([
      db.query(`SELECT MaKhu, TenKhu, MaND, MaMoCua FROM KhuTro ORDER BY MaKhu ASC`),
      db.query(`SELECT MaPhong, TenPhong, MaKhu FROM Phong`),
      db.query(
        `SELECT MaHDT, MaPhong, TrangThai,
                DATE_FORMAT(NgayBD, '%Y-%m-%d') AS NgayBD,
                DATE_FORMAT(NgayKT, '%Y-%m-%d') AS NgayKT
         FROM HopDongThue
         ORDER BY MaHDT DESC`
      ),
      db.query(
        `SELECT MaHDT, MaND, DATE_FORMAT(NgayDi, '%Y-%m-%d') AS NgayDi
         FROM ChiTietHopDongThue
         ORDER BY MaHDT DESC`
      ),
      db.query(`SELECT MaND, HoTen, SDT FROM ThongTinCaNhan`),
      db.query(`SELECT MaND, Quyen FROM NguoiDung`),
    ]);

  const khuMap = new Map(khuTros.map((k) => [Number(k.MaKhu), k]));
  const phongMap = new Map(phongs.map((p) => [Number(p.MaPhong), p]));
  const profileMap = new Map(thongTinCaNhans.map((t) => [Number(t.MaND), t]));
  const roleMap = new Map(nguoiDungs.map((u) => [Number(u.MaND), u.Quyen]));
  const hdMap = new Map(hopDongs.map((h) => [Number(h.MaHDT), h]));

  // Chỉ coi hợp đồng còn hiệu lực khi đúng trạng thái VÀ chưa quá NgayKT theo giờ VN
  const activeHdIds = new Set(
    hopDongs
      .filter(
        (h) =>
          ["ConHieuLuc", "HieuLuc", "DangHieuLuc"].includes(h.TrangThai) &&
          (!h.NgayKT || h.NgayKT >= todayVN)
      )
      .map((h) => Number(h.MaHDT))
  );

  const activeRentalByMaND = new Map();
  const lastRentalByMaND = new Map();

  for (const ct of cthdts) {
    const maHDT = Number(ct.MaHDT);
    const maND = Number(ct.MaND);
    const hd = hdMap.get(maHDT);
    const phong = hd ? phongMap.get(Number(hd.MaPhong)) : null;
    const khu = phong ? khuMap.get(Number(phong.MaKhu)) : null;
    if (!phong || !khu) continue;

    const rentalInfo = {
      MaHDT: maHDT,
      MaPhong: Number(phong.MaPhong),
      TenPhong: phong.TenPhong,
      MaKhu: Number(khu.MaKhu),
      TenKhu: khu.TenKhu,
    };

    // Lưu hợp đồng gần nhất (đã ORDER BY MaHDT DESC) để QuanLy vẫn thấy và khóa/xóa được thẻ khách cũ
    if (!lastRentalByMaND.has(maND)) {
      lastRentalByMaND.set(maND, rentalInfo);
    }

    // Khách chỉ mất quyền mở cổng khi HĐ hết hạn hoặc NgayDi <= hôm nay (không khóa sớm khách hẹn rời đi ở tương lai)
    if (
      activeHdIds.has(maHDT) &&
      !isMemberMovedOut(ct.NgayDi, todayVN) &&
      !activeRentalByMaND.has(maND)
    ) {
      activeRentalByMaND.set(maND, rentalInfo);
    }
  }

  return {
    khuTros,
    khuMap,
    profileMap,
    roleMap,
    activeRentalByMaND,
    lastRentalByMaND,
  };
}

function resolveUserContext(
  maND,
  { khuTros, profileMap, roleMap, activeRentalByMaND, lastRentalByMaND }
) {
  const id = Number(maND);
  const profile = profileMap.get(id);
  const role = roleMap.get(id);
  const rental = activeRentalByMaND.get(id);
  const lastRental = lastRentalByMaND.get(id);
  const qlKhu = khuTros.find((k) => Number(k.MaND) === id);

  if (role === "ChuTro") {
    return {
      MaND: id,
      HoTen: profile?.HoTen || "Chủ trọ",
      SDT: safeDecrypt(profile?.SDT),
      MaPhong: null,
      TenPhong: "Chủ trọ",
      MaKhu: qlKhu ? Number(qlKhu.MaKhu) : khuTros[0] ? Number(khuTros[0].MaKhu) : null,
      TenKhu: qlKhu?.TenKhu ?? "Toàn hệ thống",
      VaiTroHienThi: "Chủ trọ",
    };
  }

  return {
    MaND: id,
    HoTen: profile?.HoTen || "Chưa cập nhật",
    SDT: safeDecrypt(profile?.SDT),
    MaPhong: rental?.MaPhong ?? lastRental?.MaPhong ?? null,
    TenPhong:
      rental?.TenPhong ||
      (qlKhu ? "Quản lý cơ sở" : lastRental ? `${lastRental.TenPhong} (HĐ cũ)` : null),
    MaKhu:
      rental?.MaKhu ??
      (qlKhu ? Number(qlKhu.MaKhu) : lastRental?.MaKhu ?? null),
    TenKhu: rental?.TenKhu ?? qlKhu?.TenKhu ?? lastRental?.TenKhu ?? null,
    VaiTroHienThi: rental
      ? "Khách thuê"
      : qlKhu
        ? "Quản lý cơ sở"
        : lastRental
          ? "Đã kết thúc HĐ"
          : "Chưa xếp phòng",
  };
}

function filterAlertsForScope(allowedKhuIds, maKhuFilter) {
  cleanupExpiredAlerts();
  return recentSecurityAlerts
    .filter((a) => {
      if (!allowedKhuIds.has(Number(a.maKhu))) return false;
      if (maKhuFilter && Number(a.maKhu) !== Number(maKhuFilter)) return false;
      return true;
    })
    .slice(0, 20)
    .map(({ createdAtMs, ...rest }) => rest);
}

const TheRaVaoService = {
  // =========================================================
  // A. THIẾT BỊ IOT (ESP32 + RC522 + KEYPAD HX-543)
  // =========================================================
  async xacThucQuetThe({ maKhu, uid, secret }) {
    if (!maKhu || !uid || !secret) {
      return {
        allow: false,
        reasonCode: "INVALID_CARD",
        message: "Thẻ không hợp lệ.",
      };
    }

    const giaTriHash = buildCardGiaTriHash(uid, secret);
    const the = await TheRaVaoModel.findByGiaTri(giaTriHash);

    if (!the) {
      return {
        allow: false,
        reasonCode: "INVALID_CARD",
        message: "Thẻ không hợp lệ.",
      };
    }

    if (the.TrangThai !== "HoatDong") {
      return {
        allow: false,
        reasonCode: "CARD_LOCKED",
        message: "Thẻ đang bị khóa hoặc chưa kích hoạt.",
      };
    }

    const ref = await loadReferenceData();
    const maND = Number(the.MaND);
    const ctx = resolveUserContext(maND, ref);
    const userRole = ref.roleMap.get(maND);

    const laChuTro = userRole === "ChuTro";
    const quanLyKhu = ref.khuTros.find(
      (k) => Number(k.MaND) === maND && Number(k.MaKhu) === Number(maKhu)
    );
    const rental = ref.activeRentalByMaND.get(maND);

    if (!laChuTro && !quanLyKhu) {
      if (!rental) {
        return {
          allow: false,
          reasonCode: "EXPIRED_CONTRACT",
          message: "Thẻ đã hết hiệu lực sử dụng.",
        };
      }
      if (Number(rental.MaKhu) !== Number(maKhu)) {
        return {
          allow: false,
          reasonCode: "WRONG_FACILITY",
          message: "Thẻ không thuộc cơ sở này.",
        };
      }
    }

    await LichSuTheModel.create(the.MaThe);

    return {
      allow: true,
      reasonCode: "OK",
      message: "Mở cổng thành công",
      data: {
        tenPhong: toAsciiOLED(ctx.TenPhong || "Ban quan ly"),
      },
    };
  },

  async layLenhGhiThe(maKhu) {
    cleanupExpiredSessions();
    const khuId = Number(maKhu);

    const remoteCmd = dequeueRemoteDoorOpen(khuId);
    const doorPayload = remoteCmd
      ? {
          openDoor: true,
          source: "NFC",
          hoTen: remoteCmd.hoTen,
          tenPhong: remoteCmd.tenPhongAscii || "NFC",
        }
      : { openDoor: false };

    const sid = activeSessionByKhu.get(khuId);
    if (!sid) {
      return { ...doorPayload, hasJob: false };
    }

    const session = sessionById.get(sid);
    if (!session || session.status !== "WAITING") {
      activeSessionByKhu.delete(khuId);
      return { ...doorPayload, hasJob: false };
    }

    return {
      ...doorPayload,
      hasJob: true,
      sessionId: session.sessionId,
      mode: session.mode,
      secret: session.secret,
      hoTen: session.hoTen,
      remainingSec: Math.max(0, Math.ceil((session.expiresAt - Date.now()) / 1000)),
    };
  },

  async xacNhanGhiThe({ maKhu, sessionId, uid, secret }) {
    cleanupExpiredSessions();
    const session = sessionById.get(String(sessionId || ""));

    if (!session || session.status !== "WAITING") {
      const err = new Error("Phiên ghi thẻ đã hết hạn hoặc bị hủy.");
      err.statusCode = 400;
      throw err;
    }
    if (Number(session.maKhu) !== Number(maKhu)) {
      const err = new Error("Thiết bị không đúng cơ sở của phiên ghi thẻ.");
      err.statusCode = 403;
      throw err;
    }
    if (session.secret !== String(secret || "").trim()) {
      const err = new Error("Mã bí mật xác nhận không khớp.");
      err.statusCode = 400;
      throw err;
    }

    const cleanUid = String(uid || "").trim().toUpperCase();
    if (!cleanUid) {
      const err = new Error("Thiếu mã UID của phôi thẻ.");
      err.statusCode = 400;
      throw err;
    }

    const hashedUid = hashAccessCode(cleanUid);
    const excludeMaThe = session.mode === "REISSUE" ? session.maThe : 0;
    const dup = await TheRaVaoModel.findByUidPrefix(hashedUid, excludeMaThe);
    if (dup) {
      session.lastError =
        "Phôi thẻ vừa đặt đã được gán cho tài khoản khác! Vui lòng dùng phôi thẻ trắng khác.";
      session.updatedAt = Date.now();
      const err = new Error(session.lastError);
      err.statusCode = 409;
      throw err;
    }

    const giaTriMoiHash = buildCardGiaTriHash(cleanUid, session.secret);
    let finalMaThe = session.maThe;

    if (session.mode === "NEW") {
      const existing = await TheRaVaoModel.findByMaND(session.maND);
      if (existing.length > 0) {
        session.status = "ERROR";
        session.lastError = "Người dùng này đã có thẻ trên hệ thống.";
        session.updatedAt = Date.now();
        activeSessionByKhu.delete(session.maKhu);
        const err = new Error(session.lastError);
        err.statusCode = 409;
        throw err;
      }

      finalMaThe = await TheRaVaoModel.create({
        maND: session.maND,
        giaTri: giaTriMoiHash,
        trangThai: "HoatDong",
        ghiChu: session.ghiChu || "Cấp thẻ mới",
      });
    } else {
      await TheRaVaoModel.reissueById(session.maThe, {
        giaTri: giaTriMoiHash,
        ghiChu: session.ghiChu || "Cấp lại mã thẻ mới",
      });
    }

    session.status = "SUCCESS";
    session.lastError = null;
    session.updatedAt = Date.now();
    session.result = {
      maThe: finalMaThe,
      maND: session.maND,
      trangThai: "HoatDong",
      daMaHoa: true,
    };

    if (activeSessionByKhu.get(session.maKhu) === session.sessionId) {
      activeSessionByKhu.delete(session.maKhu);
    }

    return session.result;
  },

  async xacThucMatKhau({ maKhu, matKhau }) {
    const khuId = Number(maKhu);
    const cleanPass = String(matKhau || "").trim();

    if (!khuId || !cleanPass) {
      return { allow: false, message: "Thiếu mã cơ sở hoặc mật khẩu." };
    }

    const khu = await KhuTroModel.getById(khuId);
    if (!khu) {
      return { allow: false, message: "Không tìm thấy cơ sở." };
    }

    if (!khu.MatKhau) {
      return { allow: false, message: "Cơ sở chưa thiết lập mật khẩu cửa." };
    }

    const isValid = isBcryptHash(khu.MatKhau)
      ? await comparePassword(cleanPass, khu.MatKhau)
      : false;

    if (!isValid) {
      return { allow: false, message: "Mật khẩu mở cửa không chính xác." };
    }

    return {
      allow: true,
      message: "Mật khẩu hợp lệ! Đang mở cổng...",
      data: {
        maKhu: khuId,
        tenKhu: khu.TenKhu,
      },
    };
  },

  // Ghi nhận cảnh báo an ninh từ ESP32 -> lưu đúng bảng ThongBao + NhanThongBao & bắn Socket realtime
  async ghiNhanCanhBaoAnNinh({
    maKhu,
    loaiCanhBao,
    soLanSai = 0,
    khoaTrongGiay = 300,
    chiTiet = "",
  }) {
    const khuId = Number(maKhu);
    if (!khuId) {
      const err = new Error("Thiếu mã khu trọ khi gửi cảnh báo.");
      err.statusCode = 400;
      throw err;
    }

    const khu = await KhuTroModel.getById(khuId);
    const tenKhu = khu?.TenKhu || `Cơ sở ${khuId}`;
    const lockSec = Math.max(1, Number(khoaTrongGiay) || 300);
    const khoaPhut = Math.max(1, Math.round(lockSec / 60));
    const isCardAlert = loaiCanhBao === "QUET_THE_SAI_LIEN_TUC";

    const tieuDe = isCardAlert
      ? `[Cảnh báo cổng - ${tenKhu}] Quẹt thẻ lạ/sai ${soLanSai} lần liên tiếp`
      : `[Cảnh báo cổng - ${tenKhu}] Nhập sai mật khẩu ${soLanSai} lần liên tiếp`;

    const noiDung = isCardAlert
      ? `Phát hiện quẹt thẻ không hợp lệ ${soLanSai} lần liên tiếp tại cổng ${tenKhu}. Đầu đọc RFID đã tự khóa ${khoaPhut} phút (bàn phím mật khẩu và NFC vẫn hoạt động).${chiTiet ? ` Chi tiết: ${chiTiet}` : ""}`
      : `Phát hiện nhập sai mật khẩu ${soLanSai} lần liên tiếp tại cổng ${tenKhu}. Bàn phím đã tự khóa ${khoaPhut} phút (thẻ RFID và NFC vẫn hoạt động).${chiTiet ? ` Chi tiết: ${chiTiet}` : ""}`;

    const nowMs = Date.now();
    const alertItem = {
      id: nowMs + Math.floor(Math.random() * 1000),
      maKhu: khuId,
      tenKhu,
      loaiCanhBao: isCardAlert
        ? "QUET_THE_SAI_LIEN_TUC"
        : "MAT_KHAU_SAI_LIEN_TUC",
      tieuDe,
      noiDung,
      soLanSai: Number(soLanSai) || (isCardAlert ? 3 : 5),
      khoaTrongGiay: lockSec,
      khoaDen: new Date(nowMs + lockSec * 1000).toISOString(),
      chiTiet: String(chiTiet || "").trim(),
      thoiGian: new Date(nowMs).toISOString(),
      createdAtMs: nowMs,
    };

    recentSecurityAlerts.unshift(alertItem);
    if (recentSecurityAlerts.length > MAX_SECURITY_ALERTS) {
      recentSecurityAlerts.pop();
    }

    // Lưu vào bảng ThongBao + NhanThongBao đúng schema và bắn realtime tới Chủ trọ & Quản lý cơ sở
    try {
      const [admins] = await db.query(
        `SELECT MaND FROM NguoiDung WHERE Quyen = 'ChuTro' ORDER BY MaND ASC`
      );
      const ndGui = Number(khu?.MaND || admins[0]?.MaND || 1);
      const dsNguoiNhan = [
        ...new Set(
          [khu?.MaND, ...admins.map((a) => a.MaND)]
            .map(Number)
            .filter((id) => id > 0)
        ),
      ];

      const [loaiRows] = await db.query(
        `SELECT MaLTB, TenLTB FROM LoaiThongBao
         ORDER BY
           CASE
             WHEN TenLTB LIKE '%an ninh%' OR TenLTB LIKE '%cảnh báo%' OR TenLTB LIKE '%sự cố%' THEN 0
             ELSE 1
           END ASC,
           MaLTB ASC
         LIMIT 1`
      );
      const maLTB = Number(loaiRows[0]?.MaLTB || 1);
      const tenLTB = loaiRows[0]?.TenLTB || "Cảnh báo an ninh";

      const [resTB] = await db.query(
        `INSERT INTO ThongBao (MaTBGoc, NDGui, MaLTB, TieuDe, NoiDung, NgayGui)
         VALUES (NULL, ?, ?, ?, ?, NOW())`,
        [ndGui, maLTB, tieuDe, noiDung]
      );
      const maTB = resTB.insertId;

      for (const ndNhan of dsNguoiNhan) {
        await db.query(
          `INSERT INTO NhanThongBao (MaTB, NDNhan, TrangThai)
           VALUES (?, ?, 'ChuaDoc')`,
          [maTB, ndNhan]
        );
      }

      if (dsNguoiNhan.length > 0 && typeof emitThongBaoMoi === "function") {
        emitThongBaoMoi(dsNguoiNhan, {
          MaTB: maTB,
          NDGui: ndGui,
          MaLTB: maLTB,
          TenLTB: tenLTB,
          TieuDe: tieuDe,
          NoiDung: noiDung,
          NgayGui: new Date(nowMs).toISOString(),
          TrangThai: "ChuaDoc",
        });
      }
    } catch (notifyErr) {
      console.warn("[CanhBaoAnNinh] Ghi bang ThongBao bo qua:", notifyErr.message);
    }

    const { createdAtMs, ...publicAlert } = alertItem;
    return publicAlert;
  },

  async getCanhBaoAnNinh(user, { maKhu } = {}) {
    const ref = await loadReferenceData();
    const khuTroList = isQuanLy(user)
      ? ref.khuTros.filter((k) => Number(k.MaND) === getUserId(user))
      : ref.khuTros;
    const allowedKhuIds = new Set(khuTroList.map((k) => Number(k.MaKhu)));
    return filterAlertsForScope(allowedKhuIds, isChuTro(user) ? maKhu : undefined);
  },

  async anCanhBaoAnNinh(user, alertId) {
    const id = Number(alertId);
    const idx = recentSecurityAlerts.findIndex((a) => Number(a.id) === id);
    if (idx === -1) return { removed: true };

    if (isQuanLy(user)) {
      const ref = await loadReferenceData();
      const allowed = ref.khuTros.some(
        (k) =>
          Number(k.MaND) === getUserId(user) &&
          Number(k.MaKhu) === Number(recentSecurityAlerts[idx].maKhu)
      );
      if (!allowed) {
        const err = new Error("Bạn không có quyền xử lý cảnh báo thuộc cơ sở khác.");
        err.statusCode = 403;
        throw err;
      }
    }

    recentSecurityAlerts.splice(idx, 1);
    return { removed: true, id };
  },

  // =========================================================
  // B. NGƯỜI THUÊ & MỞ CỔNG BẰNG NFC ĐIỆN THOẠI
  // =========================================================
  async moCuaBangNFC(user, { maMoCua }) {
    const cleanCode = String(maMoCua || "").trim();
    if (!cleanCode) {
      const err = new Error("Không đọc được mã mở cửa từ thẻ NFC.");
      err.statusCode = 400;
      throw err;
    }

    const hashedDoorCode = hashAccessCode(cleanCode);
    const khu = await KhuTroModel.findByMaMoCua(hashedDoorCode);
    if (!khu) {
      const err = new Error(
        "Thẻ NFC này chưa được đăng ký làm thẻ mở cổng trên hệ thống."
      );
      err.statusCode = 404;
      throw err;
    }

    const maND = getUserId(user);
    const maKhu = Number(khu.MaKhu);
    const ref = await loadReferenceData();
    const ctx = resolveUserContext(maND, ref);
    const hoTen = ctx.HoTen || user?.HoTen || "Cư dân";
    const rental = ref.activeRentalByMaND.get(maND);

    let tenPhong = "Ban quản lý";
    if (isChuTro(user)) {
      tenPhong = "Chủ trọ";
    } else if (isQuanLy(user)) {
      if (Number(khu.MaND) !== maND) {
        const err = new Error(
          "Bạn chỉ có quyền mở cổng tại cơ sở mình phụ trách."
        );
        err.statusCode = 403;
        throw err;
      }
      tenPhong = "Quản lý";
    } else {
      if (!rental) {
        const err = new Error(
          "Bạn không có hợp đồng thuê phòng còn hiệu lực để mở cổng."
        );
        err.statusCode = 403;
        throw err;
      }
      if (Number(rental.MaKhu) !== maKhu) {
        const err = new Error("Thẻ cổng này không thuộc cơ sở bạn đang thuê.");
        err.statusCode = 403;
        throw err;
      }
      tenPhong = rental.TenPhong;
    }

    enqueueRemoteDoorOpen(maKhu, {
      hoTen,
      tenPhong,
    });

    const userCards = await TheRaVaoModel.findByMaND(maND);
    const targetCard =
      userCards.find((c) => c.TrangThai === "HoatDong") || userCards[0];
    if (targetCard) {
      await LichSuTheModel.create(targetCard.MaThe);
    }

    return {
      maKhu,
      tenKhu: khu.TenKhu,
      tenPhong,
      message: `Xác thực thành công! Cổng ${khu.TenKhu} đang mở...`,
    };
  },

  async getThongTinTheCuaToi(user, { tuNgay, denNgay } = {}) {
    const maND = getUserId(user);
    const ref = await loadReferenceData();
    const dsTheRaw = await TheRaVaoModel.findByMaND(maND);

    const dsThe = dsTheRaw.map((t) => ({
      MaThe: t.MaThe,
      MaND: t.MaND,
      NgayTao: t.NgayTao,
      TrangThai: t.TrangThai,
      GhiChu: t.GhiChu,
      DaMaHoa: Boolean(t.GiaTri),
    }));

    const maTheList = dsTheRaw.map((t) => t.MaThe);
    const lichSuRaw = await LichSuTheModel.findByMaTheList(maTheList, {
      tuNgay,
      denNgay,
      limit: 100,
    });

    const rental = ref.activeRentalByMaND.get(maND) || null;
    const khuInfo = rental ? ref.khuMap.get(Number(rental.MaKhu)) : null;
    const thongTinThue = rental
      ? {
          ...rental,
          DaCaiDatTheCuaNFC: Boolean(khuInfo?.MaMoCua),
        }
      : null;

    const lichSu = lichSuRaw.map((ls) => ({
      MaLS: ls.MaLS,
      MaThe: ls.MaThe,
      NgayQuetThe: ls.NgayQuetThe,
      GioQuetThe: ls.GioQuetThe,
      TenPhong: thongTinThue?.TenPhong || null,
      TenKhu: thongTinThue?.TenKhu || null,
    }));

    return { dsThe, lichSu, thongTinThue };
  },

  async yeuCauCapLaiThe(user, { lyDo }) {
    const maND = getUserId(user);
    const ref = await loadReferenceData();
    const thongTinThue = ref.activeRentalByMaND.get(maND);

    if (!thongTinThue) {
      const err = new Error("Bạn chưa có hợp đồng thuê phòng còn hiệu lực.");
      err.statusCode = 400;
      throw err;
    }

    const dsThe = await TheRaVaoModel.findByMaND(maND);
    if (dsThe.length === 0) {
      const err = new Error(
        "Bạn chưa được cấp thẻ lần đầu. Vui lòng liên hệ Quản lý cơ sở để cấp thẻ mới."
      );
      err.statusCode = 400;
      throw err;
    }

    const theHienTai = dsThe[0];
    if (theHienTai.TrangThai === "ChoCapLai") {
      const err = new Error("Yêu cầu cấp lại thẻ của bạn đang chờ Quản lý xử lý.");
      err.statusCode = 400;
      throw err;
    }

    const ghiChu = (lyDo || "Khách thuê yêu cầu cấp lại thẻ").trim();
    await TheRaVaoModel.updateStatus(theHienTai.MaThe, "ChoCapLai", ghiChu);

    return {
      maThe: theHienTai.MaThe,
      maKhu: thongTinThue.MaKhu,
      trangThai: "ChoCapLai",
      ghiChu,
    };
  },

  // =========================================================
  // C. CHỦ TRỌ & QUẢN LÝ
  // =========================================================
  async getDanhSachThe(user, { maKhu, trangThai, keyword } = {}) {
    const ref = await loadReferenceData();
    const khuTroList = isQuanLy(user)
      ? ref.khuTros.filter((k) => Number(k.MaND) === getUserId(user))
      : ref.khuTros;

    const allowedKhuIds = new Set(khuTroList.map((k) => Number(k.MaKhu)));
    const allCards = await TheRaVaoModel.findAll();

    const kw = (keyword || "").trim().toLowerCase();
    const data = allCards
      .map((t) => {
        const ctx = resolveUserContext(t.MaND, ref);
        return {
          MaThe: t.MaThe,
          MaND: ctx.MaND,
          NgayTao: t.NgayTao,
          TrangThai: t.TrangThai,
          GhiChu: t.GhiChu,
          DaMaHoa: Boolean(t.GiaTri),
          HoTen: ctx.HoTen,
          SDT: ctx.SDT,
          MaPhong: ctx.MaPhong,
          TenPhong: ctx.TenPhong,
          MaKhu: ctx.MaKhu,
          TenKhu: ctx.TenKhu,
          VaiTroHienThi: ctx.VaiTroHienThi,
        };
      })
      .filter((item) => {
        if (isQuanLy(user) && (!item.MaKhu || !allowedKhuIds.has(Number(item.MaKhu)))) {
          return false;
        }
        if (isChuTro(user) && maKhu && Number(item.MaKhu) !== Number(maKhu)) {
          return false;
        }
        if (trangThai && item.TrangThai !== trangThai) return false;
        if (kw) {
          const hay = `${item.HoTen} ${item.TenPhong || ""} ${item.TenKhu || ""} ${item.GhiChu || ""}`.toLowerCase();
          if (!hay.includes(kw)) return false;
        }
        return true;
      });

    return {
      data,
      khuTroList: khuTroList.map((k) => ({ MaKhu: k.MaKhu, TenKhu: k.TenKhu })),
    };
  },

  async getNguoiChuaCoThe(user, { maKhu } = {}) {
    const ref = await loadReferenceData();
    const khuTroList = isQuanLy(user)
      ? ref.khuTros.filter((k) => Number(k.MaND) === getUserId(user))
      : ref.khuTros;

    const allowedKhuIds = new Set(khuTroList.map((k) => Number(k.MaKhu)));
    const allCards = await TheRaVaoModel.findAll();
    const usersWithCard = new Set(allCards.map((c) => Number(c.MaND)));

    const candidateIds = new Set();
    for (const [maND, rental] of ref.activeRentalByMaND.entries()) {
      if (allowedKhuIds.has(Number(rental.MaKhu))) candidateIds.add(Number(maND));
    }
    for (const khu of khuTroList) {
      if (khu.MaND) candidateIds.add(Number(khu.MaND));
    }

    const data = [];
    for (const maND of candidateIds) {
      if (usersWithCard.has(maND)) continue;
      const ctx = resolveUserContext(maND, ref);
      if (!ctx.MaKhu || !allowedKhuIds.has(Number(ctx.MaKhu))) continue;
      if (isChuTro(user) && maKhu && Number(ctx.MaKhu) !== Number(maKhu)) continue;
      data.push(ctx);
    }

    data.sort((a, b) =>
      `${a.TenKhu || ""}_${a.TenPhong || ""}_${a.HoTen}`.localeCompare(
        `${b.TenKhu || ""}_${b.TenPhong || ""}_${b.HoTen}`,
        "vi"
      )
    );

    return {
      data,
      khuTroList: khuTroList.map((k) => ({ MaKhu: k.MaKhu, TenKhu: k.TenKhu })),
    };
  },

  async getChiTietThe(user, maThe) {
    const the = await TheRaVaoModel.findById(maThe);
    if (!the) {
      const err = new Error("Không tìm thấy thông tin thẻ.");
      err.statusCode = 404;
      throw err;
    }

    const ref = await loadReferenceData();
    const ctx = resolveUserContext(the.MaND, ref);

    if (isQuanLy(user)) {
      const allowed = ref.khuTros.some(
        (k) => Number(k.MaND) === getUserId(user) && Number(k.MaKhu) === Number(ctx.MaKhu)
      );
      if (!allowed) {
        const err = new Error("Bạn không có quyền truy cập thẻ thuộc cơ sở khác.");
        err.statusCode = 403;
        throw err;
      }
    }

    return {
      MaThe: the.MaThe,
      MaND: ctx.MaND,
      NgayTao: the.NgayTao,
      TrangThai: the.TrangThai,
      GhiChu: the.GhiChu,
      DaMaHoa: Boolean(the.GiaTri),
      HoTen: ctx.HoTen,
      SDT: ctx.SDT,
      MaPhong: ctx.MaPhong,
      TenPhong: ctx.TenPhong,
      MaKhu: ctx.MaKhu,
      TenKhu: ctx.TenKhu,
      VaiTroHienThi: ctx.VaiTroHienThi,
    };
  },

  async batDauPhienGhi(user, { mode, maND, maThe, ghiChu }) {
    cleanupExpiredSessions();

    if (!["NEW", "REISSUE"].includes(mode)) {
      const err = new Error("Chế độ cấp thẻ không hợp lệ.");
      err.statusCode = 400;
      throw err;
    }

    const ref = await loadReferenceData();
    let targetMaND = Number(maND);
    let targetMaThe = maThe ? Number(maThe) : null;

    if (mode === "REISSUE") {
      if (!targetMaThe) {
        const err = new Error("Thiếu thông tin thẻ cần cấp lại.");
        err.statusCode = 400;
        throw err;
      }
      const existingCard = await TheRaVaoModel.findById(targetMaThe);
      if (!existingCard) {
        const err = new Error("Thẻ cần cấp lại không tồn tại.");
        err.statusCode = 404;
        throw err;
      }
      targetMaND = Number(existingCard.MaND);
    } else {
      if (!targetMaND) {
        const err = new Error("Vui lòng chọn người dùng cần cấp thẻ mới.");
        err.statusCode = 400;
        throw err;
      }
      const existingCards = await TheRaVaoModel.findByMaND(targetMaND);
      if (existingCards.length > 0) {
        const err = new Error(
          "Người dùng này đã có thẻ ra vào. Mỗi người chỉ được sở hữu 1 thẻ duy nhất, vui lòng dùng chức năng Cấp lại thẻ."
        );
        err.statusCode = 400;
        throw err;
      }
    }

    const targetRole = ref.roleMap.get(targetMaND);
    const hasActiveRental = ref.activeRentalByMaND.has(targetMaND);
    const isManagerOfAnyKhu = ref.khuTros.some(
      (k) => Number(k.MaND) === targetMaND
    );

    if (targetRole !== "ChuTro" && !isManagerOfAnyKhu && !hasActiveRental) {
      const err = new Error(
        "Người dùng này hiện không có hợp đồng thuê còn hiệu lực để cấp/cấp lại thẻ."
      );
      err.statusCode = 400;
      throw err;
    }

    const ctx = resolveUserContext(targetMaND, ref);
    if (!ctx.MaKhu) {
      const err = new Error("Người dùng này chưa thuộc cơ sở nào đang hoạt động.");
      err.statusCode = 400;
      throw err;
    }

    if (isQuanLy(user)) {
      const allowed = ref.khuTros.some(
        (k) => Number(k.MaND) === getUserId(user) && Number(k.MaKhu) === Number(ctx.MaKhu)
      );
      if (!allowed) {
        const err = new Error("Bạn không có quyền cấp thẻ cho người thuộc cơ sở khác.");
        err.statusCode = 403;
        throw err;
      }
    }

    const oldSid = activeSessionByKhu.get(ctx.MaKhu);
    if (oldSid && sessionById.has(oldSid)) {
      const oldSession = sessionById.get(oldSid);
      if (oldSession.status === "WAITING") {
        oldSession.status = "CANCELLED";
        oldSession.updatedAt = Date.now();
      }
    }

    const sessionId = `S${ctx.MaKhu}_${Date.now()}_${crypto.randomBytes(2).toString("hex")}`;
    const secret = taoMaBiMat(ctx.MaKhu);
    const now = Date.now();

    const session = {
      sessionId,
      mode,
      maThe: targetMaThe,
      maND: targetMaND,
      hoTen: ctx.HoTen,
      tenPhong: ctx.TenPhong,
      maKhu: ctx.MaKhu,
      tenKhu: ctx.TenKhu,
      secret,
      ghiChu: (ghiChu || (mode === "NEW" ? "Cấp thẻ mới" : "Cấp lại thẻ")).trim(),
      status: "WAITING",
      lastError: null,
      result: null,
      createdAt: now,
      updatedAt: now,
      expiresAt: now + WRITE_SESSION_TTL_MS,
    };

    sessionById.set(sessionId, session);
    activeSessionByKhu.set(ctx.MaKhu, sessionId);

    return {
      sessionId,
      mode,
      maThe: targetMaThe,
      maKhu: ctx.MaKhu,
      tenKhu: ctx.TenKhu,
      timeoutSec: WRITE_SESSION_TTL_MS / 1000,
      expiresAt: session.expiresAt,
      message: `Đã gửi lệnh xuống đầu đọc RC522 (${ctx.TenKhu}). Vui lòng đặt phôi thẻ lên thiết bị trong 60 giây!`,
    };
  },

  async getTrangThaiPhienGhi(sessionId) {
    cleanupExpiredSessions();
    const session = sessionById.get(String(sessionId || ""));
    if (!session) {
      return { status: "EXPIRED", remainingSec: 0, lastError: null, result: null };
    }

    return {
      sessionId: session.sessionId,
      mode: session.mode,
      status: session.status,
      remainingSec:
        session.status === "WAITING"
          ? Math.max(0, Math.ceil((session.expiresAt - Date.now()) / 1000))
          : 0,
      lastError: session.lastError,
      result: session.result,
    };
  },

  async huyPhienGhi(sessionId) {
    const session = sessionById.get(String(sessionId || ""));
    if (!session) return { cancelled: true };

    if (session.status === "WAITING") {
      session.status = "CANCELLED";
      session.updatedAt = Date.now();
    }
    if (activeSessionByKhu.get(session.maKhu) === session.sessionId) {
      activeSessionByKhu.delete(session.maKhu);
    }
    return { cancelled: true };
  },

  async khoaThe(user, maThe, lyDo) {
    const the = await TheRaVaoModel.findById(maThe);
    if (!the) {
      const err = new Error("Không tìm thấy thẻ.");
      err.statusCode = 404;
      throw err;
    }

    if (isQuanLy(user)) {
      const ref = await loadReferenceData();
      const ctx = resolveUserContext(the.MaND, ref);
      const allowed = ref.khuTros.some(
        (k) => Number(k.MaND) === getUserId(user) && Number(k.MaKhu) === Number(ctx.MaKhu)
      );
      if (!allowed) {
        const err = new Error("Bạn không có quyền khóa thẻ thuộc cơ sở khác.");
        err.statusCode = 403;
        throw err;
      }
    }

    await TheRaVaoModel.updateStatus(
      maThe,
      "BiKhoa",
      (lyDo || "Khóa thẻ bởi quản lý").trim()
    );
    return { maThe, trangThai: "BiKhoa" };
  },

  async xoaThe(user, maThe) {
    const the = await TheRaVaoModel.findById(maThe);
    if (!the) {
      const err = new Error("Không tìm thấy thẻ cần xóa.");
      err.statusCode = 404;
      throw err;
    }

    if (!["BiKhoa", "ThuHoi"].includes(the.TrangThai)) {
      const err = new Error("Chỉ được xóa thẻ khi thẻ đang ở trạng thái Bị khóa!");
      err.statusCode = 400;
      throw err;
    }

    if (isQuanLy(user)) {
      const ref = await loadReferenceData();
      const ctx = resolveUserContext(the.MaND, ref);
      const allowed = ref.khuTros.some(
        (k) => Number(k.MaND) === getUserId(user) && Number(k.MaKhu) === Number(ctx.MaKhu)
      );
      if (!allowed) {
        const err = new Error("Bạn không có quyền xóa thẻ thuộc cơ sở khác.");
        err.statusCode = 403;
        throw err;
      }
    }

    await LichSuTheModel.deleteByMaThe(maThe);
    await TheRaVaoModel.deleteById(maThe);

    return { maThe, deleted: true };
  },

  async getLichSuRaVao(user, { maKhu, tuNgay, denNgay, keyword } = {}) {
    const { data: cardsInScope, khuTroList } = await this.getDanhSachThe(user, { maKhu });
    const allowedKhuIds = new Set(khuTroList.map((k) => Number(k.MaKhu)));
    const canhBao = filterAlertsForScope(
      allowedKhuIds,
      isChuTro(user) ? maKhu : undefined
    );

    if (cardsInScope.length === 0) {
      return { data: [], khuTroList, canhBao };
    }

    const cardMap = new Map(cardsInScope.map((c) => [c.MaThe, c]));
    const maTheList = cardsInScope.map((c) => c.MaThe);
    const logs = await LichSuTheModel.findByMaTheList(maTheList, {
      tuNgay,
      denNgay,
      limit: 200,
    });

    const kw = (keyword || "").trim().toLowerCase();
    const data = logs
      .map((ls) => {
        const card = cardMap.get(ls.MaThe);
        return {
          MaLS: ls.MaLS,
          MaThe: ls.MaThe,
          NgayQuetThe: ls.NgayQuetThe,
          GioQuetThe: ls.GioQuetThe,
          MaND: card?.MaND,
          HoTen: card?.HoTen || "Chưa cập nhật",
          TenPhong: card?.TenPhong || null,
          MaKhu: card?.MaKhu || null,
          TenKhu: card?.TenKhu || null,
        };
      })
      .filter((item) => {
        if (!kw) return true;
        return `${item.HoTen} ${item.TenPhong || ""} ${item.TenKhu || ""}`
          .toLowerCase()
          .includes(kw);
      });

    return { data, khuTroList, canhBao };
  },
};

module.exports = TheRaVaoService;
````

## File: src/services/thongBao.service.js
````javascript
// server/src/services/thongBao.service.js
const ThongBaoModel = require("../app/models/thongBao.model");

const createError = (message, statusCode = 400) => {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
};

const ThongBaoService = {
  // Xác định quyền hạn & khu trọ được phép thao tác của người dùng
  async resolveUserPermission(user) {
    const maND = Number(user?.maND ?? user?.MaND);
    const quyen = user?.quyen ?? user?.Quyen ?? "";

    if (!maND) {
      throw createError("Không xác định được người dùng đăng nhập.", 401);
    }

    const isSupremeLandlord = quyen === "ChuTro" || quyen === "Admin";

    const khuTroList = isSupremeLandlord
      ? await ThongBaoModel.getAllKhuTro()
      : await ThongBaoModel.getKhuTroByManager(maND);

    const allowedKhuIds = khuTroList.map((k) => Number(k.MaKhu));

    return {
      maND,
      quyen,
      isSupremeLandlord,
      vaiTroHienThi: isSupremeLandlord ? "CHU_TRO_TONG" : "QUAN_LY_KHU",
      khuTroList,
      allowedKhuIds,
    };
  },

  // 1. Lấy dữ liệu khởi tạo cho trang Quản lý thông báo & Modal Soạn thông báo
  async getMetadata(user) {
    const perm = await this.resolveUserPermission(user);

    const [loaiThongBaoList, phongList, nguoiNhanList] = await Promise.all([
      ThongBaoModel.getLoaiThongBao(),
      ThongBaoModel.getPhongByKhuIds(perm.allowedKhuIds),
      ThongBaoModel.getSelectableRecipients({
        isSupremeLandlord: perm.isSupremeLandlord,
        allowedKhuIds: perm.allowedKhuIds,
        excludeMaND: perm.maND,
      }),
    ]);

    return {
      vaiTroHienThi: perm.vaiTroHienThi,
      isSupremeLandlord: perm.isSupremeLandlord,
      khuTroList: perm.khuTroList,
      phongList,
      loaiThongBaoList,
      nguoiNhanList,
    };
  },

  // 2. Tạo và phát thông báo (Tất cả mọi người / Theo khu / Theo phòng / 1 người / Nhiều người)
  async createThongBao(user, payload) {
    const perm = await this.resolveUserPermission(user);
    const {
      maLTB,
      tieuDe,
      noiDung,
      phamVi,
      maKhu,
      maPhong,
      nguoiNhanIds,
    } = payload || {};

    if (!maLTB || !tieuDe?.trim() || !noiDung?.trim()) {
      throw createError("Vui lòng nhập đầy đủ loại thông báo, tiêu đề và nội dung.");
    }

    let dsNguoiNhan = [];

    switch (phamVi) {
      case "TOAN_HE_THONG": {
        if (!perm.isSupremeLandlord) {
          throw createError(
            "Chỉ Chủ trọ mới có quyền phát thông báo toàn hệ thống.",
            403
          );
        }
        dsNguoiNhan = await ThongBaoModel.getAllSystemRecipientIds(perm.maND);
        break;
      }

      case "TAT_CA_QUAN_LY": {
        if (!perm.isSupremeLandlord) {
          throw createError(
            "Chỉ Chủ trọ mới có quyền gửi thông báo cho tất cả Quản lý.",
            403
          );
        }
        dsNguoiNhan = await ThongBaoModel.getAllManagerIds(perm.maND);
        break;
      }

      case "THEO_KHU": {
        const targetKhuIds = maKhu
          ? [Number(maKhu)]
          : perm.allowedKhuIds;

        const isAllowed = targetKhuIds.every((id) =>
          perm.allowedKhuIds.includes(id)
        );
        if (!isAllowed || targetKhuIds.length === 0) {
          throw createError(
            "Bạn không có quyền gửi thông báo cho khu trọ này.",
            403
          );
        }

        dsNguoiNhan = await ThongBaoModel.getTenantIdsByKhu(
          targetKhuIds,
          perm.maND
        );
        break;
      }

      case "THEO_PHONG": {
        if (!maPhong) {
          throw createError("Vui lòng chọn phòng nhận thông báo.");
        }
        dsNguoiNhan = await ThongBaoModel.getTenantIdsByPhong(
          Number(maPhong),
          perm.allowedKhuIds,
          perm.maND
        );
        break;
      }

      case "MOT_NGUOI":
      case "NHIEU_NGUOI": {
        const rawIds = Array.isArray(nguoiNhanIds) ? nguoiNhanIds : [];
        if (phamVi === "MOT_NGUOI" && rawIds.length !== 1) {
          throw createError("Vui lòng chọn đúng 1 người nhận thông báo.");
        }
        if (rawIds.length === 0) {
          throw createError("Vui lòng chọn ít nhất 1 người nhận thông báo.");
        }

        dsNguoiNhan = await ThongBaoModel.filterValidRecipientIds({
          targetIds: rawIds,
          isSupremeLandlord: perm.isSupremeLandlord,
          allowedKhuIds: perm.allowedKhuIds,
          excludeMaND: perm.maND,
        });
        break;
      }

      default:
        throw createError("Phạm vi nhận thông báo không hợp lệ.");
    }

    if (!dsNguoiNhan || dsNguoiNhan.length === 0) {
      throw createError(
        "Không tìm thấy người nhận hợp lệ trong phạm vi đã chọn."
      );
    }

    const thongBao = await ThongBaoModel.createThongBao({
      ndGui: perm.maND,
      maLTB: Number(maLTB),
      tieuDe: tieuDe.trim(),
      noiDung: noiDung.trim(),
      maTBGoc: null,
      dsNguoiNhan,
    });

    return { thongBao, dsNguoiNhan };
  },

  // 3. Tìm kiếm danh sách thông báo ở trang Quản lý
  async searchThongBao(user, query = {}) {
    const perm = await this.resolveUserPermission(user);
    return ThongBaoModel.searchThongBao({
      maND: perm.maND,
      isSupremeLandlord: perm.isSupremeLandlord,
      keyword: query.keyword || "",
      maLTB: query.maLTB || "",
      tab: query.tab || "da_gui",
    });
  },

  // 4. Lấy danh sách thông báo cá nhân (NotificationBell & Trang khách thuê)
  async getThongBaoCuaToi(user, query = {}) {
    const maND = Number(user?.maND ?? user?.MaND);
    if (!maND) {
      throw createError("Chưa đăng nhập.", 401);
    }

    const data = await ThongBaoModel.getThongBaoCuaToi(maND, {
      limit: query.limit,
      keyword: query.keyword,
      maLTB: query.maLTB,
      trangThai: query.trangThai,
      tab: query.tab,
    });

    const { thongTinPhong } =
      await ThongBaoModel.getThongTinPhongVaNguoiNhanCuaKhach(maND);

    return {
      ...data,
      thongTinPhong,
    };
  },

  // 5. Khách thuê gửi phản ánh / báo cáo sự cố
  async createPhanAnhKhachThue(user, body = {}) {
    const maND = Number(user?.maND ?? user?.MaND);
    if (!maND) {
      throw createError("Chưa đăng nhập.", 401);
    }

    const { maLTB, tieuDe, noiDung } = body;
    if (!tieuDe?.trim() || !noiDung?.trim()) {
      throw createError("Vui lòng nhập đầy đủ tiêu đề và nội dung phản ánh.");
    }

    const { thongTinPhong, recipients } =
      await ThongBaoModel.getThongTinPhongVaNguoiNhanCuaKhach(maND);

    if (!recipients || recipients.length === 0) {
      throw createError(
        "Không tìm thấy Ban quản lý để nhận phản ánh lúc này."
      );
    }

    const prefixRoom = thongTinPhong?.TenPhong
      ? `[${thongTinPhong.TenPhong} - ${thongTinPhong.TenKhu}] `
      : "";
    const finalTitle = tieuDe.trim().startsWith("[")
      ? tieuDe.trim()
      : `${prefixRoom}${tieuDe.trim()}`;

    const thongBao = await ThongBaoModel.createThongBao({
      ndGui: maND,
      maLTB: Number(maLTB) || 1,
      tieuDe: finalTitle,
      noiDung: noiDung.trim(),
      maTBGoc: null,
      dsNguoiNhan: recipients,
    });

    return {
      thongBao,
      dsNguoiNhan: recipients,
    };
  },

  // 6. Xem chi tiết thông báo & tự động đánh dấu đã đọc
  async getChiTietThongBao(user, maTB) {
    const maND = Number(user?.maND ?? user?.MaND);
    if (!maND || !maTB) {
      throw createError("Thông tin truy vấn không hợp lệ.");
    }

    await ThongBaoModel.markAsRead(maTB, maND);
    const detail = await ThongBaoModel.getChiTietThongBao(maTB, maND);
    if (!detail) {
      throw createError("Không tìm thấy thông báo.", 404);
    }

    return detail;
  },

  // 7. Trả lời thông báo
  async replyThongBao(user, maTB, body = {}) {
    const maND = Number(user?.maND ?? user?.MaND);
    const { noiDung } = body;

    if (!maND) {
      throw createError("Chưa đăng nhập.", 401);
    }
    if (!noiDung || !noiDung.trim()) {
      throw createError("Vui lòng nhập nội dung phản hồi.");
    }

    const target = await ThongBaoModel.getThongBaoById(maTB);
    if (!target) {
      throw createError("Thông báo không tồn tại hoặc đã bị xóa.", 404);
    }

    const rootMaTB = target.MaTBGoc || target.MaTB;
    const { root, recipients } = await ThongBaoModel.getReplyRecipients(
      rootMaTB,
      maTB,
      maND
    );

    if (!root) {
      throw createError("Không tìm thấy thông báo gốc.", 404);
    }

    const replyTitle = root.TieuDe.startsWith("Re:")
      ? root.TieuDe
      : `Re: ${root.TieuDe}`;

    const phanHoi = await ThongBaoModel.createThongBao({
      ndGui: maND,
      maLTB: root.MaLTB,
      tieuDe: replyTitle,
      noiDung: noiDung.trim(),
      maTBGoc: rootMaTB,
      dsNguoiNhan: recipients,
    });

    return {
      phanHoi,
      rootMaTB,
      dsNguoiNhan: recipients,
    };
  },

  // 8. Đánh dấu đã đọc 1 thông báo
  async markAsRead(user, maTB) {
    const maND = Number(user?.maND ?? user?.MaND);
    if (!maND || !maTB) {
      throw createError("Dữ liệu không hợp lệ.");
    }
    await ThongBaoModel.markAsRead(maTB, maND);
    return { MaTB: maTB, TrangThai: "DaDoc" };
  },

  // 9. Đánh dấu đã đọc tất cả
  async markAllAsRead(user) {
    const maND = Number(user?.maND ?? user?.MaND);
    if (!maND) {
      throw createError("Chưa đăng nhập.", 401);
    }
    const updatedCount = await ThongBaoModel.markAllAsRead(maND);
    return { updatedCount };
  },

  // 10. Xóa thông báo
  async deleteThongBao(user, maTB) {
    const perm = await this.resolveUserPermission(user);
    const target = await ThongBaoModel.getThongBaoById(maTB);

    if (!target) {
      throw createError("Thông báo không tồn tại.", 404);
    }

    if (!perm.isSupremeLandlord && Number(target.NDGui) !== perm.maND) {
      throw createError("Bạn chỉ có quyền xóa thông báo do chính mình gửi.", 403);
    }

    await ThongBaoModel.deleteThongBao(maTB);
    return { MaTB: maTB };
  },
};

module.exports = ThongBaoService;
````

## File: src/utils/constants.util.js
````javascript
const ROLES = {
  CHU_TRO: 'ChuTro',
  QUAN_LY: 'QuanLy',
  KHACH_THUE: 'KhachThue',
};

module.exports = { ROLES };
````

## File: src/utils/crypto.util.js
````javascript
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const env = require('../app/config/env.config');

const TEN_TK_DOMAIN = '@thexomtro.com.vn';
const PII_ENCRYPTED_FIELDS = ['CCCD', 'SDT', 'Email', 'NoiCap', 'DiaChi'];

// ============================================================================
// 1. MÃ HÓA 2 CHIỀU AES-256-CBC CHO THÔNG TIN CÁ NHÂN (ThongTinCaNhan)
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

// Kiểm tra chuỗi đã ở định dạng bản mã AES (32 ký tự hex IV : chuỗi hex cipher)
const isAesEncrypted = (value) =>
  typeof value === 'string' && /^[a-f0-9]{32}:[a-f0-9]+$/i.test(value.trim());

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
// 5. HMAC-SHA256 CHO MaMoCua (NFC) & TheRaVao.GiaTri (RFID)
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
  isAesEncrypted,
  encryptAES,
  decryptAES,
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
````

## File: src/utils/jwt.util.js
````javascript
const jwt = require('jsonwebtoken');
const env = require('../app/config/env.config');

const generateAccessToken = (payload) => {
  return jwt.sign(payload, env.jwt.accessSecret, {
    expiresIn: env.jwt.accessExpires,
  });
};

const generateRefreshToken = (payload) => {
  return jwt.sign(payload, env.jwt.refreshSecret, {
    expiresIn: env.jwt.refreshExpires,
  });
};

const verifyAccessToken = (token) => {
  return jwt.verify(token, env.jwt.accessSecret);
};

const verifyRefreshToken = (token) => {
  return jwt.verify(token, env.jwt.refreshSecret);
};

// Hàm gắn Token vào HttpOnly Cookie (Chống XSS tấn công đánh cắp Token)
const isProduction =
  process.env.NODE_ENV === 'production' || Boolean(process.env.RENDER);

const setAuthCookies = (res, accessToken, refreshToken) => {
  const cookieOptions = {
    httpOnly: true,
    secure: isProduction, // Bắt buộc true trên Render (HTTPS)
    sameSite: isProduction ? 'none' : 'lax', // Bắt buộc 'none' để gửi chéo giữa Vercel và Render
    path: '/',
  };

  if (accessToken) {
    res.cookie('accessToken', accessToken, {
      ...cookieOptions,
      maxAge: 7 * 24 * 60 * 60 * 1000, // 7 ngày
    });
  }

  if (refreshToken) {
    res.cookie('refreshToken', refreshToken, {
      ...cookieOptions,
      maxAge: 30 * 24 * 60 * 60 * 1000, // 30 ngày
    });
  }
};

const clearAuthCookies = (res) => {
  const cookieOptions = {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? 'none' : 'lax',
    path: '/',
  };

  res.clearCookie('accessToken', cookieOptions);
  res.clearCookie('refreshToken', cookieOptions);
};

module.exports = {
  generateAccessToken,
  generateRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
  setAuthCookies,
  clearAuthCookies,
};
````

## File: src/utils/mail.util.js
````javascript
// server/src/utils/mail.util.js
const BREVO_API_URL = "https://api.brevo.com/v3/smtp/email";

function escapeHtml(value) {
  if (value === null || value === undefined) return "";
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatVND(amount) {
  return `${Math.round(Number(amount || 0)).toLocaleString("vi-VN")}đ`;
}

function formatDateTimeVN(raw) {
  if (!raw) return "—";

  // Chuỗi DATETIME MySQL (YYYY-MM-DD HH:mm:ss) không kèm múi giờ -> hiển thị trực tiếp tránh lệch +7h trên server UTC
  if (typeof raw === "string") {
    const match = raw
      .trim()
      .match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/);
    if (match && !/[zZ]|[+-]\d{2}:?\d{2}$/.test(raw)) {
      const [, yyyy, mm, dd, hh, min] = match;
      return `${hh}:${min} ${dd}/${mm}/${yyyy}`;
    }
  }

  const parsed = raw instanceof Date ? raw : new Date(raw);
  if (Number.isNaN(parsed.getTime())) return String(raw);

  return parsed.toLocaleString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "Asia/Ho_Chi_Minh",
  });
}

/**
 * Khung HTML chuẩn hỗ trợ cả Light Mode & Dark Mode (Gmail Android/iOS, Apple Mail, Outlook)
 */
function wrapEmailDocument({
  title = "Hệ Thống Quản Lý Xóm Trọ",
  maxWidth = 620,
  borderColor = "#e2e8f0",
  headerBg = "#0f766e",
  accentBorder = "#00FFCC",
  eyebrow = "HỆ THỐNG NHÀ TRỌ XÓM TRỌ",
  eyebrowColor = "#ccfbf1",
  heading = "",
  headerAlign = "left",
  bodyHtml = "",
}) {
  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="color-scheme" content="light dark" />
  <meta name="supported-color-schemes" content="light dark" />
  <title>${escapeHtml(title)}</title>
  <style>
    :root {
      color-scheme: light dark;
      supported-color-schemes: light dark;
    }
    body {
      margin: 0;
      padding: 16px 10px;
      background-color: #f1f5f9;
      font-family: Arial, Helvetica, sans-serif;
      color: #0f172a;
      -webkit-text-size-adjust: 100%;
    }
    @media (prefers-color-scheme: dark) {
      body, .email-outer {
        background-color: #0b1120 !important;
        color: #e2e8f0 !important;
      }
      .email-card {
        background-color: #111827 !important;
        border-color: #334155 !important;
      }
      .email-body {
        background-color: #111827 !important;
        color: #e2e8f0 !important;
      }
      .email-table {
        border-color: #334155 !important;
      }
      .email-cell-label {
        background-color: #1e293b !important;
        color: #94a3b8 !important;
        border-color: #334155 !important;
      }
      .email-cell-val {
        background-color: #111827 !important;
        color: #f1f5f9 !important;
        border-color: #334155 !important;
      }
      .email-muted {
        color: #94a3b8 !important;
      }
      .email-accent-text {
        color: #2dd4bf !important;
      }
      .email-danger-text {
        color: #fb7185 !important;
      }
      .email-total-cell {
        background-color: #132a27 !important;
        color: #f8fafc !important;
        border-color: #14b8a6 !important;
      }
      .email-total-amount {
        background-color: #132a27 !important;
        color: #2dd4bf !important;
        border-color: #14b8a6 !important;
      }
      .email-info-box {
        background-color: #0f2926 !important;
        border-color: #115e59 !important;
        color: #e2e8f0 !important;
      }
      .email-note-box {
        background-color: #1e293b !important;
        color: #cbd5e1 !important;
      }
      .email-danger-box {
        background-color: #2c1218 !important;
        border-color: #881337 !important;
        color: #fecdd3 !important;
      }
      .email-otp-box {
        background-color: #1e293b !important;
        color: #5eead4 !important;
        border-color: #14b8a6 !important;
      }
    }
  </style>
</head>
<body class="email-outer" style="margin: 0; padding: 16px 10px; background-color: #f1f5f9; font-family: Arial, Helvetica, sans-serif; color: #0f172a;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="email-outer" style="background-color: #f1f5f9;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="email-card" style="max-width: ${maxWidth}px; margin: 0 auto; background-color: #ffffff; border: 1px solid ${borderColor}; border-radius: 16px; overflow: hidden;">
          <tr>
            <td align="${headerAlign}" style="background-color: ${headerBg}; background-image: linear-gradient(${headerBg}, ${headerBg}); border-bottom: 4px solid ${accentBorder}; padding: 22px 24px; color: #ffffff;">
              ${
                eyebrow
                  ? `<p style="margin: 0 0 6px 0; font-size: 11px; font-weight: bold; letter-spacing: 1.2px; text-transform: uppercase; color: ${eyebrowColor};">
                      ${eyebrow}
                    </p>`
                  : ""
              }
              <h2 style="margin: 0; font-size: 19px; line-height: 1.35; font-weight: bold; color: #ffffff;">
                ${heading}
              </h2>
            </td>
          </tr>
          <tr>
            <td class="email-body" style="padding: 24px; background-color: #ffffff; color: #1e293b; font-size: 14px; line-height: 1.6;">
              ${bodyHtml}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

/**
 * Hàm lõi gửi Email giao dịch qua Brevo HTTP API
 */
const sendEmail = async ({ to, toName, subject, html, htmlContent }) => {
  const apiKey = String(
    process.env.BREVO_API_KEY || process.env.SENDINBLUE_API_KEY || "",
  ).trim();
  const senderEmail = String(
    process.env.SMTP_EMAIL ||
      process.env.BREVO_SENDER_EMAIL ||
      process.env.MAIL_FROM ||
      process.env.EMAIL_USER ||
      "",
  ).trim();
  const recipientEmail = String(to || "").trim();
  const content = html || htmlContent;

  if (!apiKey || !senderEmail) {
    console.error("[Mail] Thiếu BREVO_API_KEY hoặc SMTP_EMAIL trong .env!", {
      hasApiKey: Boolean(apiKey),
      hasSenderEmail: Boolean(senderEmail),
    });
    throw new Error(
      "Cấu hình email Brevo chưa hoàn tất (BREVO_API_KEY / SMTP_EMAIL).",
    );
  }

  if (!recipientEmail) {
    throw new Error("Thiếu địa chỉ email người nhận.");
  }

  const response = await fetch(BREVO_API_URL, {
    method: "POST",
    headers: {
      accept: "application/json",
      "api-key": apiKey,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      sender: {
        name: "Hệ Thống Quản Lý Xóm Trọ",
        email: senderEmail,
      },
      to: [{ email: recipientEmail, name: toName || "Khách hàng" }],
      subject,
      htmlContent: content,
    }),
  });

  const responseData = await response.json().catch(() => ({}));

  if (!response.ok) {
    console.error(
      "[Mail] Brevo API từ chối gửi mail:",
      response.status,
      JSON.stringify(responseData),
    );
    throw new Error(
      `Brevo API lỗi (${response.status}): ${responseData.message || response.statusText}`,
    );
  }

  console.log(
    `[Mail] Gửi email thành công tới ${recipientEmail} (messageId: ${responseData.messageId || "OK"})`,
  );
  return responseData;
};

/**
 * 1. Email gửi mã OTP khôi phục mật khẩu
 */
const sendResetOtpEmail = async (toEmail, hoTen, otpCode) => {
  const bodyHtml = `
    <p style="margin-top: 0;">Xin chào <strong>${escapeHtml(hoTen || "bạn")}</strong>,</p>
    <p>Mã xác thực (OTP) để đặt lại mật khẩu tài khoản Xóm Trọ của bạn là:</p>
    <div style="margin: 24px 0; text-align: center;">
      <span class="email-otp-box" style="display: inline-block; padding: 14px 32px; background-color: #f1f5f9; border: 2px dashed #0d9488; border-radius: 12px; font-size: 28px; font-weight: bold; letter-spacing: 6px; color: #0f172a;">
        ${escapeHtml(otpCode)}
      </span>
    </div>
    <p style="margin-bottom: 0;">Mã xác thực có hiệu lực trong vòng <strong>5 phút</strong>.</p>
  `;

  const html = wrapEmailDocument({
    title: "Xóm Trọ - Khôi phục mật khẩu",
    maxWidth: 520,
    headerBg: "#0f766e",
    accentBorder: "#00FFCC",
    eyebrow: "HỆ THỐNG NHÀ TRỌ XÓM TRỌ",
    eyebrowColor: "#99f6e4",
    heading: "XÓM TRỌ - KHÔI PHỤC MẬT KHẨU",
    headerAlign: "center",
    bodyHtml,
  });

  return sendEmail({
    to: toEmail,
    toName: hoTen || "Người dùng",
    subject: `[Xóm Trọ] Mã xác thực khôi phục mật khẩu: ${otpCode}`,
    html,
  });
};

/**
 * 2. Email Biên lai xác nhận đặt cọc giữ phòng thành công
 */
const sendBookingReceiptEmail = async (booking) => {
  const {
    Email,
    HoTenKhach,
    MaTraCuu,
    OrderCode,
    TenPhong,
    TenKhu,
    DiaChiKhu,
    DiaChi,
    NgayHenXem,
    ThoiGianThanhToan,
    ThoiGianHetHanGiu,
    SoTienCoc,
    TenQuanLy,
    SDTQuanLy,
    EmailQuanLy,
    ThongTinNganHangNhan,
    receiptUrl,
  } = booking;

  const diaChiHienThi = DiaChiKhu || DiaChi || "";
  const cleanPhone = String(SDTQuanLy || "").replace(/[^\d]/g, "");

  const bodyHtml = `
    <p style="margin-top: 0;">Xin chào <strong>${escapeHtml(HoTenKhach)}</strong>,</p>
    <p>
      Hệ thống đã ghi nhận bạn chuyển khoản đặt cọc thành công qua PayOS VietQR.
      Phòng <strong>${escapeHtml(TenPhong)} (${escapeHtml(TenKhu)})</strong> hiện đã được khóa giữ chỗ riêng cho bạn.
    </p>

    <table width="100%" cellpadding="0" cellspacing="0" class="email-table" style="border-collapse: collapse; margin: 18px 0; border: 1px solid #e2e8f0; font-size: 13px;">
      <tr>
        <td class="email-cell-label" style="padding: 10px 14px; background-color: #f8fafc; color: #64748b; border-bottom: 1px solid #e2e8f0; width: 42%;">Mã tra cứu hóa đơn</td>
        <td class="email-cell-val" style="padding: 10px 14px; font-weight: bold; color: #0f172a; border-bottom: 1px solid #e2e8f0;">${escapeHtml(MaTraCuu)}</td>
      </tr>
      <tr>
        <td class="email-cell-label" style="padding: 10px 14px; background-color: #f8fafc; color: #64748b; border-bottom: 1px solid #e2e8f0;">Mã giao dịch PayOS</td>
        <td class="email-cell-val" style="padding: 10px 14px; font-weight: bold; color: #0f172a; border-bottom: 1px solid #e2e8f0;">${escapeHtml(OrderCode)}</td>
      </tr>
      <tr>
        <td class="email-cell-label" style="padding: 10px 14px; background-color: #f8fafc; color: #64748b; border-bottom: 1px solid #e2e8f0;">Phòng / Cơ sở</td>
        <td class="email-cell-val" style="padding: 10px 14px; font-weight: bold; color: #0f172a; border-bottom: 1px solid #e2e8f0;">
          ${escapeHtml(TenPhong)} — ${escapeHtml(TenKhu)}<br/>
          <span class="email-muted" style="font-weight: normal; color: #475569; font-size: 12px;">${escapeHtml(diaChiHienThi)}</span>
        </td>
      </tr>
      <tr>
        <td class="email-cell-label" style="padding: 10px 14px; background-color: #f8fafc; color: #64748b; border-bottom: 1px solid #e2e8f0;">Ngày hẹn xem phòng</td>
        <td class="email-cell-val email-accent-text" style="padding: 10px 14px; font-weight: bold; color: #0f766e; border-bottom: 1px solid #e2e8f0;">${escapeHtml(formatDateTimeVN(NgayHenXem))}</td>
      </tr>
      <tr>
        <td class="email-cell-label" style="padding: 10px 14px; background-color: #f8fafc; color: #64748b; border-bottom: 1px solid #e2e8f0;">Thời gian thanh toán</td>
        <td class="email-cell-val" style="padding: 10px 14px; color: #0f172a; border-bottom: 1px solid #e2e8f0;">${escapeHtml(formatDateTimeVN(ThoiGianThanhToan))}</td>
      </tr>
      <tr>
        <td class="email-cell-label" style="padding: 10px 14px; background-color: #f8fafc; color: #64748b; border-bottom: 1px solid #e2e8f0;">Hạn giữ phòng tối đa</td>
        <td class="email-cell-val email-danger-text" style="padding: 10px 14px; font-weight: bold; color: #be123c; border-bottom: 1px solid #e2e8f0;">${escapeHtml(formatDateTimeVN(ThoiGianHetHanGiu))}</td>
      </tr>
      ${
        ThongTinNganHangNhan
          ? `<tr>
              <td class="email-cell-label" style="padding: 10px 14px; background-color: #f8fafc; color: #64748b; border-bottom: 1px solid #e2e8f0;">Tài khoản nhận cọc</td>
              <td class="email-cell-val" style="padding: 10px 14px; color: #0f172a; border-bottom: 1px solid #e2e8f0;">
                ${escapeHtml(ThongTinNganHangNhan.TenNganHang)} • ${escapeHtml(ThongTinNganHangNhan.STK)} (${escapeHtml(ThongTinNganHangNhan.ChuTaiKhoan)})
              </td>
            </tr>`
          : ""
      }
      <tr>
        <td class="email-total-cell" style="padding: 12px 14px; background-color: #f0fdfa; border-top: 2px solid #0d9488; font-weight: bold; color: #0f172a;">SỐ TIỀN ĐÃ ĐẶT CỌC</td>
        <td class="email-total-amount" style="padding: 12px 14px; background-color: #f0fdfa; border-top: 2px solid #0d9488; font-weight: bold; font-size: 16px; color: #0f766e;">${escapeHtml(formatVND(SoTienCoc))}</td>
      </tr>
    </table>

    <div class="email-info-box" style="background-color: #f0fdfa; border: 1px solid #99f6e4; border-radius: 12px; padding: 14px 16px; margin: 18px 0; font-size: 13px; color: #1e293b;">
      <p class="email-accent-text" style="margin: 0 0 6px 0; font-weight: bold; color: #0f766e; text-transform: uppercase; font-size: 11px;">
        Thông tin liên hệ Quản lý cơ sở để hỗ trợ &amp; giải quyết
      </p>
      <p style="margin: 4px 0;">Quản lý phụ trách: <strong>${escapeHtml(TenQuanLy || "Ban quản lý Xóm Trọ")}</strong></p>
      <p style="margin: 4px 0;">
        Số điện thoại:
        ${
          cleanPhone
            ? `<a href="tel:${escapeHtml(cleanPhone)}" class="email-accent-text" style="color: #0f766e; font-weight: bold; text-decoration: none;">${escapeHtml(SDTQuanLy)}</a>
               &nbsp;|&nbsp; <a href="https://zalo.me/${escapeHtml(cleanPhone)}" target="_blank" style="color: #0284c7; font-weight: bold; text-decoration: none;">Nhắn Zalo</a>`
            : `<strong>${escapeHtml(SDTQuanLy || "Đang cập nhật")}</strong>`
        }
      </p>
      ${
        EmailQuanLy
          ? `<p style="margin: 4px 0;">Email quản lý: <a href="mailto:${escapeHtml(EmailQuanLy)}" class="email-accent-text" style="color: #0f766e; font-weight: bold; text-decoration: none;">${escapeHtml(EmailQuanLy)}</a></p>`
          : ""
      }
    </div>

    <div class="email-note-box" style="background-color: #f8fafc; border-left: 4px solid #0d9488; padding: 12px 14px; font-size: 13px; color: #334155; margin-bottom: 20px;">
      <strong>Lưu ý hoàn cọc 100%:</strong> Khi đến xem phòng đúng hẹn, vui lòng xuất trình mã <strong>${escapeHtml(MaTraCuu)}</strong> để quản lý hoàn lại <strong>100% tiền cọc</strong> (kể cả khi bạn không thuê).
    </div>

    ${
      receiptUrl
        ? `<div style="text-align: center; margin: 22px 0 8px 0;">
            <a href="${escapeHtml(receiptUrl)}" target="_blank" style="display: inline-block; padding: 12px 24px; background-color: #0f766e; background-image: linear-gradient(#0f766e, #0f766e); border: 1px solid #14b8a6; color: #ffffff; text-decoration: none; font-weight: bold; font-size: 14px; border-radius: 10px;">
              <span style="color: #ffffff;">Xem &amp; Tải Hóa Đơn PDF</span>
            </a>
          </div>
          <p class="email-muted" style="text-align: center; font-size: 11px; color: #64748b; word-break: break-all; margin-bottom: 0;">
            Đường dẫn hóa đơn: <a href="${escapeHtml(receiptUrl)}" class="email-accent-text" style="color: #0f766e;">${escapeHtml(receiptUrl)}</a>
          </p>`
        : ""
    }
  `;

  const html = wrapEmailDocument({
    title: `Xác nhận đặt cọc phòng ${TenPhong} - ${MaTraCuu}`,
    maxWidth: 640,
    headerBg: "#0f766e",
    accentBorder: "#00FFCC",
    eyebrow: "HỆ THỐNG NHÀ TRỌ XÓM TRỌ",
    eyebrowColor: "#99f6e4",
    heading: "XÁC NHẬN ĐẶT CỌC GIỮ PHÒNG THÀNH CÔNG",
    bodyHtml,
  });

  return sendEmail({
    to: Email,
    toName: HoTenKhach,
    subject: `[Xóm Trọ] Xác nhận đặt cọc thành công & Hóa đơn phòng ${TenPhong} - ${MaTraCuu}`,
    html,
  });
};

/**
 * 3. Email thông báo trùng lặp giao dịch - Cam kết hoàn 100%
 */
const sendBookingDuplicateEmail = async (booking) => {
  const {
    Email,
    HoTenKhach,
    MaTraCuu,
    OrderCode,
    TenPhong,
    TenKhu,
    SoTienCoc,
    TenQuanLy,
    SDTQuanLy,
    receiptUrl,
  } = booking;

  const bodyHtml = `
    <p style="margin-top: 0;">Xin chào <strong>${escapeHtml(HoTenKhach)}</strong>,</p>
    <p>
      Hệ thống đã ghi nhận khoản chuyển khoản <strong>${escapeHtml(formatVND(SoTienCoc))}</strong>
      (Mã đơn: <strong>${escapeHtml(MaTraCuu)}</strong> • PayOS: <strong>${escapeHtml(OrderCode)}</strong>).
    </p>
    <p>
      Rất tiếc, phòng <strong>${escapeHtml(TenPhong)} (${escapeHtml(TenKhu)})</strong> vừa được một khách hàng khác hoàn tất đặt cọc ngay trước đó vài giây.
    </p>
    <div class="email-danger-box" style="background-color: #fff1f2; border: 1px solid #fecdd3; border-radius: 12px; padding: 14px; margin: 16px 0; font-size: 13px; color: #881337;">
      <strong>Cam kết hoàn tiền 100%:</strong> Quản lý cơ sở <strong>${escapeHtml(TenQuanLy || "Ban quản lý")}</strong> (SĐT: <strong>${escapeHtml(SDTQuanLy || "—")}</strong>) đã nhận được thông báo ưu tiên và sẽ liên hệ hoàn trả lại toàn bộ <strong>${escapeHtml(formatVND(SoTienCoc))}</strong> cho bạn trong thời gian sớm nhất.
    </div>
    ${
      receiptUrl
        ? `<p style="font-size: 13px; margin-bottom: 0;">Theo dõi trạng thái hoàn tiền tại: <a href="${escapeHtml(receiptUrl)}" class="email-danger-text" style="color: #be123c; font-weight: bold;">Xem biên lai ${escapeHtml(MaTraCuu)}</a></p>`
        : ""
    }
  `;

  const html = wrapEmailDocument({
    title: `Thông báo hoàn cọc trùng lặp phòng ${TenPhong}`,
    maxWidth: 600,
    borderColor: "#fecdd3",
    headerBg: "#be123c",
    accentBorder: "#fda4af",
    eyebrow: "THÔNG BÁO GIAO DỊCH TRÙNG LẶP",
    eyebrowColor: "#ffe4e6",
    heading: `HOÀN 100% TIỀN CỌC PHÒNG ${escapeHtml(TenPhong)}`,
    bodyHtml,
  });

  return sendEmail({
    to: Email,
    toName: HoTenKhach,
    subject: `[Xóm Trọ] Thông báo hoàn 100% cọc trùng lặp phòng ${TenPhong} - ${MaTraCuu}`,
    html,
  });
};

/**
 * 4. Email xác nhận đã hoàn trả 100% tiền cọc
 */
const sendBookingRefundEmail = async (booking) => {
  const {
    Email,
    HoTenKhach,
    MaTraCuu,
    TenPhong,
    TenKhu,
    SoTienHoan,
    SoTienCoc,
    PhuongThucHoan,
    ThoiGianHoanCoc,
    GhiChuHoanCoc,
    TrangThai,
    TenNguoiXuLy,
    receiptUrl,
  } = booking;

  const isChotThue = TrangThai === "DaHoanCoc_ChotThue";
  const methodLabel =
    PhuongThucHoan === "ChuyenKhoan"
      ? "Chuyển khoản ngân hàng"
      : "Tiền mặt trực tiếp";

  const bodyHtml = `
    <p style="margin-top: 0;">Xin chào <strong>${escapeHtml(HoTenKhach)}</strong>,</p>
    <p>
      Đơn đặt cọc giữ phòng <strong>${escapeHtml(MaTraCuu)}</strong> cho phòng
      <strong>${escapeHtml(TenPhong)} (${escapeHtml(TenKhu)})</strong> đã được xác nhận hoàn tiền đầy đủ.
    </p>

    <table width="100%" cellpadding="0" cellspacing="0" class="email-table" style="border-collapse: collapse; margin: 16px 0; border: 1px solid #e2e8f0; font-size: 13px;">
      <tr>
        <td class="email-cell-label" style="padding: 10px 14px; background-color: #f8fafc; color: #64748b; border-bottom: 1px solid #e2e8f0; width: 42%;">Số tiền đã hoàn</td>
        <td class="email-cell-val email-accent-text" style="padding: 10px 14px; font-weight: bold; color: #047857; font-size: 15px; border-bottom: 1px solid #e2e8f0;">${escapeHtml(formatVND(SoTienHoan || SoTienCoc))}</td>
      </tr>
      <tr>
        <td class="email-cell-label" style="padding: 10px 14px; background-color: #f8fafc; color: #64748b; border-bottom: 1px solid #e2e8f0;">Phương thức hoàn</td>
        <td class="email-cell-val" style="padding: 10px 14px; font-weight: bold; color: #0f172a; border-bottom: 1px solid #e2e8f0;">${escapeHtml(methodLabel)}</td>
      </tr>
      <tr>
        <td class="email-cell-label" style="padding: 10px 14px; background-color: #f8fafc; color: #64748b; border-bottom: 1px solid #e2e8f0;">Thời gian xác nhận</td>
        <td class="email-cell-val" style="padding: 10px 14px; color: #0f172a; border-bottom: 1px solid #e2e8f0;">${escapeHtml(formatDateTimeVN(ThoiGianHoanCoc))}</td>
      </tr>
      <tr>
        <td class="email-cell-label" style="padding: 10px 14px; background-color: #f8fafc; color: #64748b; border-bottom: 1px solid #e2e8f0;">Người xử lý</td>
        <td class="email-cell-val" style="padding: 10px 14px; color: #0f172a; border-bottom: 1px solid #e2e8f0;">${escapeHtml(TenNguoiXuLy || "Ban quản lý Xóm Trọ")}</td>
      </tr>
      <tr>
        <td class="email-cell-label" style="padding: 10px 14px; background-color: #f8fafc; color: #64748b;">Ghi chú</td>
        <td class="email-cell-val" style="padding: 10px 14px; color: #334155;">${escapeHtml(GhiChuHoanCoc || (isChotThue ? "Hoàn cọc giữ chỗ và tiến hành lập hợp đồng thuê." : "Hoàn tất đối soát cọc giữ chỗ."))}</td>
      </tr>
    </table>

    ${
      isChotThue
        ? `<p class="email-accent-text" style="font-size: 13px; color: #0f766e;"><strong>Chào mừng bạn đến với Xóm Trọ!</strong> Phòng ${escapeHtml(TenPhong)} vẫn đang được giữ để quản lý hoàn tất thủ tục lập Hợp đồng thuê cho bạn.</p>`
        : `<p class="email-muted" style="font-size: 13px; color: #475569;">Cảm ơn bạn đã quan tâm đến hệ thống Xóm Trọ. Rất mong có dịp phục vụ bạn trong thời gian tới.</p>`
    }

    ${
      receiptUrl
        ? `<div style="text-align: center; margin-top: 20px;">
            <a href="${escapeHtml(receiptUrl)}" target="_blank" style="display: inline-block; padding: 12px 24px; background-color: #0f766e; background-image: linear-gradient(#0f766e, #0f766e); border: 1px solid #14b8a6; color: #ffffff; text-decoration: none; font-weight: bold; font-size: 13px; border-radius: 10px;">
              <span style="color: #ffffff;">Xem Biên Lai Đã Cập Nhật</span>
            </a>
          </div>`
        : ""
    }
  `;

  const html = wrapEmailDocument({
    title: `Xác nhận hoàn cọc phòng ${TenPhong} - ${MaTraCuu}`,
    maxWidth: 600,
    headerBg: "#0f766e",
    accentBorder: "#00FFCC",
    eyebrow: "HỆ THỐNG NHÀ TRỌ XÓM TRỌ",
    eyebrowColor: "#99f6e4",
    heading: "XÁC NHẬN ĐÃ HOÀN 100% TIỀN CỌC GIỮ PHÒNG",
    bodyHtml,
  });

  return sendEmail({
    to: Email,
    toName: HoTenKhach,
    subject: `[Xóm Trọ] Xác nhận hoàn 100% tiền cọc phòng ${TenPhong} - ${MaTraCuu}`,
    html,
  });
};

/**
 * 5. Email thông báo đơn giữ phòng đã quá hạn (Cron Job kích hoạt)
 */
const sendBookingExpiredEmail = async (booking) => {
  const {
    Email,
    HoTenKhach,
    MaTraCuu,
    TenPhong,
    TenKhu,
    SoTienCoc,
    ThoiGianHetHanGiu,
  } = booking;
  if (!Email) return null;

  const bodyHtml = `
    <p style="margin-top: 0;">Xin chào <strong>${escapeHtml(HoTenKhach)}</strong>,</p>
    <p>
      Đơn đặt cọc giữ chỗ <strong>${escapeHtml(MaTraCuu)}</strong> cho phòng
      <strong>${escapeHtml(TenPhong)} (${escapeHtml(TenKhu)})</strong> đã quá thời hạn giữ phòng
      (<strong>${escapeHtml(formatDateTimeVN(ThoiGianHetHanGiu))}</strong>).
    </p>
    <p>
      Theo quy định đặt cọc giữ chỗ, hệ thống đã tự động chuyển trạng thái đơn sang
      <strong>Quá hạn mất cọc</strong> (${escapeHtml(formatVND(SoTienCoc))}) và mở lại phòng
      <strong>${escapeHtml(TenPhong)}</strong> về trạng thái <strong>Trống</strong>.
    </p>
    <p class="email-muted" style="font-size: 13px; color: #64748b; margin-bottom: 0;">
      Nếu có sự cố nhầm lẫn hoặc bạn đã đến xem phòng trước thời điểm trên, vui lòng liên hệ trực tiếp quản lý cơ sở để được hỗ trợ kiểm tra.
    </p>
  `;

  const html = wrapEmailDocument({
    title: `Thông báo hết hạn giữ phòng ${TenPhong}`,
    maxWidth: 580,
    borderColor: "#cbd5e1",
    headerBg: "#334155",
    accentBorder: "#94a3b8",
    eyebrow: "HỆ THỐNG NHÀ TRỌ XÓM TRỌ",
    eyebrowColor: "#cbd5e1",
    heading: `THÔNG BÁO HẾT HẠN GIỮ PHÒNG ${escapeHtml(TenPhong)}`,
    bodyHtml,
  });

  return sendEmail({
    to: Email,
    toName: HoTenKhach,
    subject: `[Xóm Trọ] Đơn đặt cọc ${MaTraCuu} (${TenPhong}) đã hết hạn giữ chỗ`,
    html,
  });
};

module.exports = {
  sendEmail,
  sendResetOtpEmail,
  sendBookingReceiptEmail,
  sendBookingDuplicateEmail,
  sendBookingRefundEmail,
  sendBookingExpiredEmail,
};
````

## File: src/utils/response.util.js
````javascript
const successResponse = (res, message, data = null, statusCode = 200) => {
  return res.status(statusCode).json({
    success: true,
    message,
    data,
  });
};

const errorResponse = (res, message, statusCode = 400, errors = null) => {
  return res.status(statusCode).json({
    success: false,
    message,
    ...(errors && { errors }),
  });
};

module.exports = { successResponse, errorResponse };
````

## File: src/utils/tamTru.util.js
````javascript
// server/src/utils/tamTru.util.js
const { decryptAES } = require('./crypto.util');

const TRANG_THAI_TAM_TRU_CON_HIEU_LUC = ['DaDangKy', 'DaGiaHan'];
const TRANG_THAI_TAM_TRU_DA_HUY = ['DaHuy', 'DaHuyTamTru'];

// Giải mã AES-256 an toàn (nếu dữ liệu cũ chưa mã hóa thì giữ nguyên)
function safeDecrypt(val) {
  if (val === null || val === undefined || val === '') return '';
  try {
    return decryptAES(val) || val;
  } catch {
    return val;
  }
}

// Ngày hiện tại YYYY-MM-DD chuẩn múi giờ Việt Nam (UTC+7)
function getTodayVN() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(new Date());
}

// Kiểm tra chuỗi ngày YYYY-MM-DD có tồn tại thật trên lịch (chặn 2026-02-30)
function isValidDateStr(str) {
  if (typeof str !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(str)) return false;
  const [y, m, d] = str.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

// Thành viên chỉ tính là đã rời đi thực tế khi NgayDi <= hôm nay (giờ VN)
function isMemberMovedOut(ngayDi, todayVN = getTodayVN()) {
  if (!ngayDi) return false;
  return String(ngayDi).slice(0, 10) <= todayVN;
}

// Tính số ngày còn lại theo lịch thuần YYYY-MM-DD (không bị lệch 1 ngày do múi giờ)
function tinhSoNgayConLaiVN(ngayKT, todayVN = getTodayVN()) {
  if (!ngayKT) return null;
  const cleanKT = String(ngayKT).slice(0, 10);
  if (!isValidDateStr(cleanKT) || !isValidDateStr(todayVN)) return null;

  const [y1, m1, d1] = todayVN.split('-').map(Number);
  const [y2, m2, d2] = cleanKT.split('-').map(Number);
  const utcToday = Date.UTC(y1, m1 - 1, d1);
  const utcEnd = Date.UTC(y2, m2 - 1, d2);
  return Math.round((utcEnd - utcToday) / (1000 * 60 * 60 * 24));
}

// Kiểm tra thời hạn tạm trú có vượt quá 24 tháng (2 năm) theo Luật Cư trú 2020 hay không
function vuotQua24Thang(ngayBD, ngayKT) {
  if (!isValidDateStr(ngayBD) || !isValidDateStr(ngayKT)) return false;
  const [y, m, d] = ngayBD.split('-').map(Number);
  // Cộng đúng 24 tháng (xử lý an toàn ngày 29/02 năm nhuận)
  const maxDate = new Date(Date.UTC(y + 2, m - 1, d));
  if (maxDate.getUTCMonth() !== m - 1) {
    maxDate.setUTCDate(0);
  }
  const maxStr = maxDate.toISOString().slice(0, 10);
  return ngayKT > maxStr;
}

function isTamTruConHieuLuc(tamTru) {
  return TRANG_THAI_TAM_TRU_CON_HIEU_LUC.includes(tamTru);
}

function isTamTruDaHuy(tamTru) {
  return TRANG_THAI_TAM_TRU_DA_HUY.includes(tamTru);
}

// Chỉ bật "Cần hủy tạm trú" khi thỏa ĐỒNG THỜI 4 điều kiện:
// 1. Đang có tạm trú hợp lệ (DaDangKy / DaGiaHan)
// 2. Chưa nối tiếp sang hợp đồng mới tại cùng phòng (!MaHDTKeTiep)
// 3. Hợp đồng đã kết thúc/quá hạn HOẶC khách đã chuyển đi thực tế (NgayDi <= todayVN)
// 4. Thời hạn tạm trú vẫn còn hiệu lực (NgayKTTamTru IS NULL hoặc NgayKTTamTru >= todayVN)
function checkCanHuyTamTru(row, todayVN = getTodayVN()) {
  if (!row || !isTamTruConHieuLuc(row.TamTru)) return false;
  if (row.MaHDTKeTiep) return false;

  const hopDongDaKetThuc = ['HetHan', 'DaHuy'].includes(row.TrangThaiHopDong);
  const hopDongQuaHan = Boolean(
    row.NgayKTHopDong && String(row.NgayKTHopDong).slice(0, 10) < todayVN
  );
  const daChuyenDi = isMemberMovedOut(row.NgayDi, todayVN);

  if (!hopDongDaKetThuc && !hopDongQuaHan && !daChuyenDi) return false;

  // Tạm trú đã quá NgayKTTamTru thì đã tự chấm dứt hiệu lực pháp lý -> không bắt hủy nữa
  if (row.NgayKTTamTru && String(row.NgayKTTamTru).slice(0, 10) < todayVN) {
    return false;
  }

  return true;
}

// Tính đầy đủ các cờ trạng thái phục vụ cả Backend và Frontend
function computeTamTruDerived(row, todayVN = getTodayVN()) {
  const soNgayConLai = tinhSoNgayConLaiVN(row.NgayKTTamTru, todayVN);
  const daChuyenTiep = Boolean(row.MaHDTKeTiep);
  const daChuyenDi = isMemberMovedOut(row.NgayDi, todayVN);
  const hopDongDangHieuLuc =
    row.TrangThaiHopDong === 'ConHieuLuc' &&
    (!row.NgayKTHopDong || String(row.NgayKTHopDong).slice(0, 10) >= todayVN) &&
    !daChuyenDi;

  const dangCoTamTru = isTamTruConHieuLuc(row.TamTru);
  const daHuy = isTamTruDaHuy(row.TamTru);
  const daHetHanTamTru =
    dangCoTamTru && soNgayConLai !== null && soNgayConLai < 0;
  const sapHetHanTamTru =
    hopDongDangHieuLuc &&
    dangCoTamTru &&
    !daChuyenTiep &&
    soNgayConLai !== null &&
    soNgayConLai >= 0 &&
    soNgayConLai <= 30;
  const canHuyTamTru = checkCanHuyTamTru(row, todayVN);
  const canCapNhatChuHo = Boolean(
    hopDongDangHieuLuc && row.DaDoiDaiDien && row.TamTru === 'ChuaDangKy'
  );
  const canGiaHanTamTru = Boolean(
    hopDongDangHieuLuc &&
      !daChuyenTiep &&
      (daHetHanTamTru || sapHetHanTamTru || row.TamTru === 'HetHan')
  );

  let trangThaiHienThi = row.TamTru || 'ChuaDangKy';
  if (daChuyenTiep) {
    trangThaiHienThi = 'DaChuyenTiep';
  } else if (daHuy) {
    trangThaiHienThi = 'DaHuy';
  } else if (canHuyTamTru) {
    trangThaiHienThi = 'CanHuy';
  } else if (daHetHanTamTru || row.TamTru === 'HetHan') {
    trangThaiHienThi = 'HetHan';
  } else if (sapHetHanTamTru) {
    trangThaiHienThi = 'SapHetHan';
  } else if (canCapNhatChuHo) {
    trangThaiHienThi = 'CanCapNhat';
  }

  return {
    DaChuyenTiep: daChuyenTiep,
    CanHuyTamTru: canHuyTamTru,
    DaHetHanTamTru: daHetHanTamTru,
    SapHetHanTamTru: sapHetHanTamTru,
    CanGiaHanTamTru: canGiaHanTamTru,
    CanCapNhatChuHo: canCapNhatChuHo,
    HopDongDangHieuLuc: hopDongDangHieuLuc,
    SoNgayConLai: soNgayConLai,
    TrangThaiHienThi: trangThaiHienThi,
  };
}

module.exports = {
  TRANG_THAI_TAM_TRU_CON_HIEU_LUC,
  TRANG_THAI_TAM_TRU_DA_HUY,
  safeDecrypt,
  getTodayVN,
  isValidDateStr,
  isMemberMovedOut,
  tinhSoNgayConLaiVN,
  vuotQua24Thang,
  isTamTruConHieuLuc,
  isTamTruDaHuy,
  checkCanHuyTamTru,
  computeTamTruDerived,
};
````

## File: src/utils/validator.util.js
````javascript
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
  const rawFields = [body.HoTen, body.CCCD, body.SDT, body.Email, body.DiaChi];
  if (rawFields.some((val) => typeof val === 'string' && containsMaliciousPattern(val))) {
    return {
      isValid: false,
      message: 'Phát hiện ký tự hoặc cú pháp không an toàn trong dữ liệu đầu vào!',
    };
  }

  const HoTen = sanitizeText(body.HoTen);
  const CCCD = sanitizeText(body.CCCD);
  const SDT = sanitizeText(body.SDT);
  const Email = sanitizeText(body.Email).toLowerCase();
  const DiaChi = sanitizeText(body.DiaChi);
  const NamSinh =
    body.NamSinh !== undefined && body.NamSinh !== null && String(body.NamSinh).trim() !== ''
      ? Number(body.NamSinh)
      : null;

  // Kiểm tra Họ và tên: 2 - 100 ký tự, chỉ chứa chữ cái tiếng Việt và khoảng trắng
  const nameRegex = /^[a-zA-ZÀ-ỹ\s]{2,100}$/u;
  if (!HoTen || !nameRegex.test(HoTen)) {
    return {
      isValid: false,
      message: 'Họ và tên phải từ 2-100 ký tự và chỉ bao gồm chữ cái (không chứa số hoặc ký tự đặc biệt)!',
    };
  }

  // Kiểm tra Số điện thoại Việt Nam: 10 chữ số, bắt đầu bằng 03, 05, 07, 08, 09
  const phoneRegex = /^0(3|5|7|8|9)\d{8}$/;
  if (!SDT || !phoneRegex.test(SDT)) {
    return {
      isValid: false,
      message: 'Số điện thoại không hợp lệ (phải gồm 10 chữ số chuẩn nhà mạng Việt Nam)!',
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

  // Kiểm tra Năm sinh: Từ 1925 đến (Năm hiện tại - 15)
  const currentYear = new Date().getFullYear();
  if (NamSinh !== null) {
    if (!Number.isInteger(NamSinh) || NamSinh < 1925 || NamSinh > currentYear - 15) {
      return {
        isValid: false,
        message: `Năm sinh không hợp lệ (phải từ 1925 đến ${currentYear - 15})!`,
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
        message: 'Địa chỉ thường trú không được vượt quá 255 ký tự hoặc chứa ký tự lạ!',
      };
    }
  }

  return {
    isValid: true,
    cleanData: {
      HoTen,
      CCCD: CCCD || null,
      SDT,
      NamSinh,
      Email: Email || null,
      DiaChi: DiaChi || null,
    },
  };
};

module.exports = {
  sanitizeText,
  validateAndSanitizeProfile,
};
````

## File: src/app.js
````javascript
// server/src/app.js
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const cookieParser = require("cookie-parser");
const rateLimit = require("express-rate-limit");
const path = require("path");
const http = require("http");

const env = require("./app/config/env.config");
const apiRouters = require("./routers/index");
const PhongTroController = require("./app/controllers/phongTro.controller");
const errorHandler = require("./middlewares/error.middleware");
const { initSocket } = require("./services/socket.service");

const thongBaoRouter = require("./routers/thongBao.router");
const hopDongRouter = require("./routers/hopDong.router");
const datPhongRouter = require("./routers/datPhong.router");
const { startDatPhongCron } = require("./jobs/datPhong.cron");

const app = express();
app.set("trust proxy", 1);

const server = http.createServer(app);
const io = initSocket(server);

// 1. Bảo mật HTTP Headers
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" },
  }),
);

// 2. Cấu hình CORS cho phép Next.js gọi API
app.use(
  cors({
    origin: env.clientUrl || "http://localhost:3000",
    credentials: true,
  }),
);

// 3. Giới hạn tần suất gọi API chống dò mật khẩu & spam tạo QR đặt cọc
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  message: {
    success: false,
    message: "Quá nhiều yêu cầu từ IP này, vui lòng thử lại sau 15 phút!",
  },
});
app.use("/api/auth/login", authLimiter);

const datPhongLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: {
    success: false,
    message: "Bạn gửi yêu cầu đặt cọc quá nhanh, vui lòng thử lại sau ít phút!",
  },
});
app.use("/api/dat-phong/tao-yeu-cau", datPhongLimiter);

// 4. Middleware đọc JSON, Form-data và Cookie
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// 5. Public thư mục chứa ảnh phòng trọ và biên lai thanh toán (/uploads/...)
app.use("/uploads", express.static(path.join(__dirname, "public/uploads")));

// 6. Route trực tiếp cho Trang chủ (hỗ trợ gọi /api/trang-chu)
app.get("/api/trang-chu", PhongTroController.getHomeData);

// 7. Gắn toàn bộ API Routes (tinDangRouter đã nằm trong routers/index.js)
app.use("/api", apiRouters);
app.use("/api/thong-bao", thongBaoRouter);
app.use("/api/hop-dong", hopDongRouter);
app.use("/api/dat-phong", datPhongRouter);

// 8. Middleware xử lý lỗi tập trung (luôn đặt SAU TẤT CẢ routes)
app.use(errorHandler);

// 9. Khởi động duy nhất 1 HTTP Server dùng chung cho Express + Socket.IO
const PORT = env.port || 5000;
server.listen(PORT, () => {
  console.log(`🚀 Server & WebSocket đang chạy tại: http://localhost:${PORT}`);
  startDatPhongCron(io);
});
````

## File: .gitignore
````
node_modules/
.env*
````

## File: package.json
````json
{
  "name": "server",
  "version": "1.0.0",
  "description": "",
  "main": "app.js",
  "scripts": {
    "test": "echo \"Error: no test specified\" && exit 1",
    "start": "node src/app.js",
    "dev": "nodemon --inspect ./src/app.js"
  },
  "keywords": [],
  "author": "",
  "license": "ISC",
  "dependencies": {
    "@google/genai": "^3.2.0",
    "bcrypt": "^6.0.0",
    "bcryptjs": "^3.0.3",
    "cloudinary": "^1.41.3",
    "cookie-parser": "^1.4.7",
    "cors": "^2.8.6",
    "dotenv": "^17.4.2",
    "express": "^5.3.0",
    "express-rate-limit": "^8.7.1",
    "express-session": "^1.19.0",
    "helmet": "^8.3.0",
    "jsonwebtoken": "^9.0.3",
    "method-override": "^3.0.0",
    "morgan": "^1.10.1",
    "multer": "^2.4.0",
    "multer-storage-cloudinary": "^4.0.0",
    "mysql2": "^3.24.6",
    "node-cron": "^4.6.0",
    "socket.io": "^4.8.4"
  },
  "devDependencies": {
    "nodemon": "^3.1.14"
  }
}
````
