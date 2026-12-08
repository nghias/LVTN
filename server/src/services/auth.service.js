// server/src/services/auth.service.js
const NguoiDungModel = require('../app/models/nguoiDung.model');
const ThongTinCaNhanModel = require('../app/models/thongTinCaNhan.model');
const {
  comparePassword,
  hashPassword,
  normalizeLoginTenTK,
} = require('../utils/crypto.util');
const {
  buildAccessTokenPayload,
  buildRefreshTokenPayload,
  generateAccessToken,
  generateRefreshToken,
} = require('../utils/jwt.util');

const STRONG_PASSWORD_REGEX =
  /^(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?~`]).{8,}$/;

// Ghép thông tin tài khoản (TenTK) và hồ sơ cá nhân (đã giải mã sẵn từ Model)
const mergeAccountAndProfile = (account, profile) => {
  if (!account) return null;
  const maTTCN = profile?.MaTTCN ?? account.MaTTCN ?? null;
  return {
    MaND: account.MaND,
    TenTK: account.TenTK,
    Quyen: account.Quyen,
    TrangThai: account.TrangThai || 'HoatDong',
    MaTTCN: maTTCN,
    HoTen: profile?.HoTen || account.HoTen || account.TenTK,
    GioiTinh: profile?.GioiTinh || account.GioiTinh || 'Nam',
    NamSinh: profile?.NamSinh || account.NamSinh || null,
    CCCD: profile?.CCCD || account.CCCD || '',
    NgayCap: profile?.NgayCap || account.NgayCap || null,
    NoiCap: profile?.NoiCap || account.NoiCap || 'Cục Cảnh sát QLHC về TTXH',
    SDT: profile?.SDT || account.SDT || '',
    Email: profile?.Email || account.Email || '',
    DiaChi: profile?.DiaChi || account.DiaChi || '',
    NgheNghiep: profile?.NgheNghiep || account.NgheNghiep || '',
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

    // Chặn tài khoản đã xóa mềm hoặc bị khóa/ngừng hoạt động
    if (account.DeletedAt !== null || account.TrangThai !== 'HoatDong') {
      const error = new Error(
        'Tài khoản đã bị khóa hoặc ngừng hoạt động. Vui lòng liên hệ Chủ trọ!'
      );
      error.statusCode = 403;
      throw error;
    }

    const profile = await ThongTinCaNhanModel.getByMaND(account.MaND);
    const userProfile = mergeAccountAndProfile(account, profile);
    const tokenVersion = Number(account.TokenVersion || 1);

    const accessToken = generateAccessToken(
      buildAccessTokenPayload(userProfile, tokenVersion)
    );
    const refreshToken = generateRefreshToken(
      buildRefreshTokenPayload(userProfile.MaND, tokenVersion)
    );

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
    if (!account || account.DeletedAt !== null || account.TrangThai !== 'HoatDong') {
      const error = new Error('Tài khoản không tồn tại hoặc đã bị thu hồi!');
      error.statusCode = 401;
      throw error;
    }

    const profile = await ThongTinCaNhanModel.getByMaND(maND);
    return mergeAccountAndProfile(account, profile);
  },

  // 3. Đổi mật khẩu (tự động tăng TokenVersion +1 trong NguoiDungModel.updatePassword)
  changePassword: async (maND, matKhauCu, matKhauMoi) => {
    if (!STRONG_PASSWORD_REGEX.test(String(matKhauMoi || ''))) {
      const error = new Error(
        'Mật khẩu mới phải có ít nhất 8 ký tự, bao gồm chữ in hoa, chữ số và ký tự đặc biệt!'
      );
      error.statusCode = 400;
      throw error;
    }

    const account = await NguoiDungModel.findById(maND);
    if (!account || account.DeletedAt !== null || account.TrangThai !== 'HoatDong') {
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
    await NguoiDungModel.updatePassword(maND, hashedNewPass, {
      bumpTokenVersion: true,
    });
    return true;
  },
};

module.exports = AuthService;