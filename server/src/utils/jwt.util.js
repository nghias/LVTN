// server/src/utils/jwt.util.js
const jwt = require('jsonwebtoken');
const env = require('../app/config/env.config');

const buildAccessTokenPayload = (user, tokenVersion = 1) => ({
  maND: Number(user.MaND ?? user.maND),
  tenTK: user.TenTK ?? user.tenTK,
  hoTen: user.HoTen ?? user.hoTen ?? user.TenTK ?? user.tenTK,
  quyen: user.Quyen ?? user.quyen,
  tv: Number(tokenVersion || 1),
});

const buildRefreshTokenPayload = (maND, tokenVersion = 1) => ({
  maND: Number(maND),
  tv: Number(tokenVersion || 1),
});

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

// Trích xuất Access Token ưu tiên từ Header Authorization Bearer, fallback sang HttpOnly Cookie
const extractTokenFromRequest = (req) => {
  const authHeader = req?.headers?.authorization || req?.headers?.Authorization;
  const bearerToken =
    typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
      ? authHeader.split(' ')[1]?.trim()
      : null;

  if (bearerToken && bearerToken !== 'undefined' && bearerToken !== 'null') {
    return bearerToken;
  }
  return req?.cookies?.accessToken || null;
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
  buildAccessTokenPayload,
  buildRefreshTokenPayload,
  generateAccessToken,
  generateRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
  extractTokenFromRequest,
  setAuthCookies,
  clearAuthCookies,
};