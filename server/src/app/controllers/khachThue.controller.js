// server/src/app/controllers/KhachThueController.js
const db = require('../../database/db');
const NguoiDungModel = require('../models/nguoiDung.model');
const { hashPassword, normalizePiiValue } = require('../../utils/crypto.util');

const GENERIC_SERVER_ERROR_MESSAGE =
  'Hệ thống tạm thời chưa thể xử lý yêu cầu, vui lòng thử lại sau!';
const GENERIC_TENANT_ACCESS_ERROR =
  'Không tìm thấy tài khoản khách thuê hoặc bạn không có quyền thao tác!';
const GENERIC_DUPLICATE_PII_MESSAGE =
  'Thông tin Số điện thoại, CCCD hoặc Email đã được sử dụng bởi tài khoản khác!';

function logServerError(context, req, error, extra = {}) {
  console.error(
    JSON.stringify({
      level: 'ERROR',
      timestamp: new Date().toISOString(),
      context,
      method: req?.method || null,
      path: req?.originalUrl || null,
      userId: req?.user?.maND || req?.user?.MaND || null,
      code: error?.code || null,
      errno: error?.errno || null,
      sqlState: error?.sqlState || null,
      statusCode: error?.statusCode || error?.status || 500,
      message: error?.message || String(error),
      extra,
      stack: error?.stack || null,
    })
  );
}

function logServerWarn(context, req, reason, extra = {}) {
  console.warn(
    JSON.stringify({
      level: 'WARN',
      timestamp: new Date().toISOString(),
      context,
      method: req?.method || null,
      path: req?.originalUrl || null,
      userId: req?.user?.maND || req?.user?.MaND || null,
      reason,
      extra,
    })
  );
}

const KhachThueController = {
  // Lấy danh sách MaKhu mà người dùng hiện tại được phép quản lý (Fail-closed)
  getAllowedKhuIds: async (userQuyen, userMaND) => {
    if (userQuyen === 'QuanLy') {
      const [rows] = await db.query(
        `SELECT MaKhu FROM KhuTro WHERE MaND = ? ORDER BY MaKhu ASC`,
        [Number(userMaND)]
      );
      return rows.map((r) => Number(r.MaKhu));
    }
    if (userQuyen === 'ChuTro') {
      const [rows] = await db.query(`SELECT MaKhu FROM KhuTro ORDER BY MaKhu ASC`);
      return rows.map((r) => Number(r.MaKhu));
    }
    return [];
  },

  // Kiểm tra quyền thao tác trên 1 khách thuê (gộp 404/403 chống dò ID)
  verifyKhachThuePermission: async (maND, user, req = null) => {
    const userQuyen = user?.quyen || user?.Quyen;
    const userMaND = Number(user?.maND || user?.MaND);

    if (!['ChuTro', 'QuanLy'].includes(userQuyen)) {
      logServerWarn(
        'KhachThueController.verifyKhachThuePermission',
        req,
        'FORBIDDEN_ROLE',
        { targetMaND: maND, userQuyen }
      );
      return {
        error: 'Bạn không có quyền thực hiện thao tác này!',
        status: 403,
        tenant: null,
      };
    }

    const allTenants = await NguoiDungModel.getAllKhachThueWithRoom();
    const tenant = allTenants.find((t) => Number(t.MaND) === Number(maND));

    if (!tenant) {
      logServerWarn(
        'KhachThueController.verifyKhachThuePermission',
        req,
        'NOT_FOUND',
        { targetMaND: maND }
      );
      return {
        error: GENERIC_TENANT_ACCESS_ERROR,
        status: 404,
        tenant: null,
      };
    }

    if (userQuyen === 'QuanLy') {
      if (tenant.MaKhu && Number(tenant.MaQuanLyKhu) !== userMaND) {
        logServerWarn(
          'KhachThueController.verifyKhachThuePermission',
          req,
          'FORBIDDEN_OTHER_BRANCH',
          { targetMaND: maND, targetMaKhu: tenant.MaKhu }
        );
        return {
          error: GENERIC_TENANT_ACCESS_ERROR,
          status: 404,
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

      if (!['ChuTro', 'QuanLy'].includes(userQuyen)) {
        return res.status(403).json({
          success: false,
          message: 'Bạn không có quyền xem danh sách khách thuê!',
        });
      }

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
            logServerWarn('KhachThueController.getList', req, 'FORBIDDEN_KHU', {
              maKhu: khuId,
            });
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
      logServerError('KhachThueController.getList', req, error);
      return res.status(500).json({
        success: false,
        message: GENERIC_SERVER_ERROR_MESSAGE,
      });
    }
  },

  // 2. [GET] /api/khach-thue/:maND
  getDetail: async (req, res) => {
    try {
      const maND = Number(req.params.maND);
      if (!Number.isInteger(maND) || maND <= 0) {
        return res.status(400).json({
          success: false,
          message: 'Thông tin tài khoản khách thuê không hợp lệ!',
        });
      }

      const { error, status, tenant } =
        await KhachThueController.verifyKhachThuePermission(maND, req.user, req);

      if (error) {
        return res.status(status).json({ success: false, message: error });
      }

      return res.status(200).json({
        success: true,
        message: 'Lấy chi tiết khách thuê thành công!',
        data: tenant,
      });
    } catch (error) {
      logServerError('KhachThueController.getDetail', req, error);
      return res.status(500).json({
        success: false,
        message: GENERIC_SERVER_ERROR_MESSAGE,
      });
    }
  },

  // 3. [POST] /api/khach-thue (Hệ thống tự sinh TenTK — bỏ qua TenTK nếu FE gửi lên)
  create: async (req, res) => {
    try {
      const {
        MatKhau,
        Quyen,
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
        const matchedFields = [];
        if (cleanSDT && normalizePiiValue(duplicate.SDT, 'sdt') === cleanSDT) {
          matchedFields.push('SDT');
        }
        if (cleanCCCD && normalizePiiValue(duplicate.CCCD, 'cccd') === cleanCCCD) {
          matchedFields.push('CCCD');
        }
        if (
          cleanEmail &&
          normalizePiiValue(duplicate.Email, 'email') === cleanEmail
        ) {
          matchedFields.push('Email');
        }

        logServerWarn('KhachThueController.create', req, 'DUPLICATE_PII', {
          matchedFields,
        });
        return res.status(400).json({
          success: false,
          message: GENERIC_DUPLICATE_PII_MESSAGE,
        });
      }

      const hashedPassword = await hashPassword(String(MatKhau).trim());

      // Chỉ Chủ trọ mới được phép chọn quyền QuanLy khi tạo tài khoản
      const currentUserRole = req.user?.quyen || req.user?.Quyen;
      const isChuTro = currentUserRole === 'ChuTro';
      const allowedRole =
        isChuTro && ['KhachThue', 'QuanLy'].includes(Quyen)
          ? Quyen
          : 'KhachThue';

      const {
        MaND: newMaND,
        TenTK: generatedTenTK,
        Quyen: savedQuyen,
      } = await NguoiDungModel.createKhachThue({
        MatKhau: hashedPassword,
        Quyen: allowedRole,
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
        message: `Tạo tài khoản thành công! Tên đăng nhập: ${generatedTenTK}`,
        data: {
          MaND: newMaND,
          TenTK: generatedTenTK,
          Quyen: savedQuyen || allowedRole,
        },
      });
    } catch (error) {
      logServerError('KhachThueController.create', req, error);
      if (error && (error.code === 'ER_DUP_ENTRY' || error.errno === 1062)) {
        return res.status(400).json({
          success: false,
          message: GENERIC_DUPLICATE_PII_MESSAGE,
        });
      }
      return res.status(500).json({
        success: false,
        message: GENERIC_SERVER_ERROR_MESSAGE,
      });
    }
  },

  // 4. [PUT] /api/khach-thue/:maND (KHÓA BẤT BIẾN TenTK — chỉ Chủ trọ được thăng/đổi quyền)
  update: async (req, res) => {
    try {
      const maND = Number(req.params.maND);
      if (!Number.isInteger(maND) || maND <= 0) {
        return res.status(400).json({
          success: false,
          message: 'Thông tin tài khoản khách thuê không hợp lệ!',
        });
      }

      const { error, status } =
        await KhachThueController.verifyKhachThuePermission(maND, req.user, req);

      if (error) {
        return res.status(status).json({ success: false, message: error });
      }

      const {
        Quyen,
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
        const matchedFields = [];
        if (cleanSDT && normalizePiiValue(duplicate.SDT, 'sdt') === cleanSDT) {
          matchedFields.push('SDT');
        }
        if (cleanCCCD && normalizePiiValue(duplicate.CCCD, 'cccd') === cleanCCCD) {
          matchedFields.push('CCCD');
        }
        if (
          cleanEmail &&
          normalizePiiValue(duplicate.Email, 'email') === cleanEmail
        ) {
          matchedFields.push('Email');
        }

        logServerWarn('KhachThueController.update', req, 'DUPLICATE_PII', {
          targetMaND: maND,
          matchedFields,
        });
        return res.status(400).json({
          success: false,
          message: GENERIC_DUPLICATE_PII_MESSAGE,
        });
      }

      // Chỉ Chủ trọ mới được phép thay đổi quyền (KhachThue / QuanLy)
      const currentUserRole = req.user?.quyen || req.user?.Quyen;
      const isChuTro = currentUserRole === 'ChuTro';
      const roleToUpdate =
        isChuTro && ['KhachThue', 'QuanLy'].includes(Quyen) ? Quyen : undefined;

      await NguoiDungModel.updateKhachThue(maND, {
        ...(roleToUpdate ? { Quyen: roleToUpdate } : {}),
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
      logServerError('KhachThueController.update', req, error);
      if (error && (error.code === 'ER_DUP_ENTRY' || error.errno === 1062)) {
        return res.status(400).json({
          success: false,
          message: GENERIC_DUPLICATE_PII_MESSAGE,
        });
      }
      return res.status(500).json({
        success: false,
        message: GENERIC_SERVER_ERROR_MESSAGE,
      });
    }
  },

  // 5. [PUT] /api/khach-thue/:maND/cap-lai-mat-khau
  resetPassword: async (req, res) => {
    try {
      const maND = Number(req.params.maND);
      if (!Number.isInteger(maND) || maND <= 0) {
        return res.status(400).json({
          success: false,
          message: 'Thông tin tài khoản khách thuê không hợp lệ!',
        });
      }

      const rawNewPass = req.body?.matKhauMoi || req.body?.MatKhauMoi;

      const { error, status } =
        await KhachThueController.verifyKhachThuePermission(maND, req.user, req);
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
      logServerError('KhachThueController.resetPassword', req, error);
      return res.status(500).json({
        success: false,
        message: GENERIC_SERVER_ERROR_MESSAGE,
      });
    }
  },

  // 6. [DELETE] /api/khach-thue/:maND
  delete: async (req, res) => {
    try {
      const maND = Number(req.params.maND);
      if (!Number.isInteger(maND) || maND <= 0) {
        return res.status(400).json({
          success: false,
          message: 'Thông tin tài khoản khách thuê không hợp lệ!',
        });
      }

      const { error, status, tenant } =
        await KhachThueController.verifyKhachThuePermission(maND, req.user, req);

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
      logServerError('KhachThueController.delete', req, error);
      if (
        error &&
        (error.code === 'ER_ROW_IS_REFERENCED_2' || error.errno === 1451)
      ) {
        return res.status(400).json({
          success: false,
          message:
            'Không thể xóa! Tài khoản này đang có dữ liệu liên quan trong hệ thống.',
        });
      }
      return res.status(500).json({
        success: false,
        message: GENERIC_SERVER_ERROR_MESSAGE,
      });
    }
  },
};

module.exports = KhachThueController;