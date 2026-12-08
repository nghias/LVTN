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
const ARCHIVED_DUPLICATE_PII_MESSAGE =
  'Thông tin Số điện thoại, CCCD hoặc Email đang thuộc về một tài khoản trong mục Lưu trữ. Vui lòng khôi phục tài khoản cũ thay vì tạo mới!';

const VALID_LIST_STATUSES = new Set(['active', 'archived', 'all']);
const VALID_ACCOUNT_STATUSES = ['HoatDong', 'BiKhoa', 'NgungHoatDong'];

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
  // Lấy danh sách MaKhu đang hoạt động mà người dùng hiện tại được phép quản lý (Fail-closed)
  getAllowedKhuIds: async (userQuyen, userMaND) => {
    if (userQuyen === 'QuanLy') {
      const [rows] = await db.query(
        `SELECT MaKhu FROM KhuTro WHERE MaND = ? AND DeletedAt IS NULL ORDER BY MaKhu ASC`,
        [Number(userMaND)]
      );
      return rows.map((r) => Number(r.MaKhu));
    }
    if (userQuyen === 'ChuTro') {
      const [rows] = await db.query(
        `SELECT MaKhu FROM KhuTro WHERE DeletedAt IS NULL ORDER BY MaKhu ASC`
      );
      return rows.map((r) => Number(r.MaKhu));
    }
    return [];
  },

  // Kiểm tra quyền thao tác trên 1 khách thuê (gộp 404/403 chống dò ID)
  verifyKhachThuePermission: async (
    maND,
    user,
    req = null,
    { includeArchived = false } = {}
  ) => {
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

    const allTenants = await NguoiDungModel.getAllKhachThueWithRoom({
      status: includeArchived ? 'all' : 'active',
    });
    const tenant = allTenants.find((t) => Number(t.MaND) === Number(maND));

    if (!tenant) {
      logServerWarn(
        'KhachThueController.verifyKhachThuePermission',
        req,
        'NOT_FOUND',
        { targetMaND: maND, includeArchived }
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

  // 1. [GET] /api/khach-thue/danh-sach?status=active|archived|all
  getList: async (req, res) => {
    try {
      const userQuyen = req.user?.quyen || req.user?.Quyen;
      const userMaND = Number(req.user?.maND || req.user?.MaND);
      const { maKhu, trangThaiPhong, keyword, status } = req.query;

      if (!['ChuTro', 'QuanLy'].includes(userQuyen)) {
        return res.status(403).json({
          success: false,
          message: 'Bạn không có quyền xem danh sách khách thuê!',
        });
      }

      const rawStatus = String(status || 'active').trim().toLowerCase();
      const listStatus = VALID_LIST_STATUSES.has(rawStatus)
        ? rawStatus
        : 'active';

      const [allowedMaKhuIds, allTenants] = await Promise.all([
        KhachThueController.getAllowedKhuIds(userQuyen, userMaND),
        NguoiDungModel.getAllKhachThueWithRoom({ status: listStatus }),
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
        meta: {
          status: listStatus,
          total: tenants.length,
        },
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
        await KhachThueController.verifyKhachThuePermission(
          maND,
          req.user,
          req,
          { includeArchived: true }
        );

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

        const isArchivedDuplicate = duplicate.DeletedAt !== null;
        logServerWarn('KhachThueController.create', req, 'DUPLICATE_PII', {
          matchedFields,
          isArchivedDuplicate,
        });
        return res.status(400).json({
          success: false,
          message: isArchivedDuplicate
            ? ARCHIVED_DUPLICATE_PII_MESSAGE
            : GENERIC_DUPLICATE_PII_MESSAGE,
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

      const { error, status, tenant } =
        await KhachThueController.verifyKhachThuePermission(
          maND,
          req.user,
          req,
          { includeArchived: true }
        );

      if (error) {
        return res.status(status).json({ success: false, message: error });
      }

      if (tenant.DeletedAt !== null) {
        return res.status(400).json({
          success: false,
          message:
            'Tài khoản đang nằm trong mục Lưu trữ. Vui lòng khôi phục trước khi chỉnh sửa!',
        });
      }

      const {
        Quyen,
        TrangThai,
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

        const isArchivedDuplicate = duplicate.DeletedAt !== null;
        logServerWarn('KhachThueController.update', req, 'DUPLICATE_PII', {
          targetMaND: maND,
          matchedFields,
          isArchivedDuplicate,
        });
        return res.status(400).json({
          success: false,
          message: isArchivedDuplicate
            ? ARCHIVED_DUPLICATE_PII_MESSAGE
            : GENERIC_DUPLICATE_PII_MESSAGE,
        });
      }

      // Chỉ Chủ trọ mới được phép thay đổi quyền (KhachThue / QuanLy)
      const currentUserRole = req.user?.quyen || req.user?.Quyen;
      const isChuTro = currentUserRole === 'ChuTro';
      const roleToUpdate =
        isChuTro && ['KhachThue', 'QuanLy'].includes(Quyen) ? Quyen : undefined;
      const statusToUpdate = VALID_ACCOUNT_STATUSES.includes(TrangThai)
        ? TrangThai
        : undefined;

      await NguoiDungModel.updateKhachThue(maND, {
        ...(roleToUpdate ? { Quyen: roleToUpdate } : {}),
        ...(statusToUpdate ? { TrangThai: statusToUpdate } : {}),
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

  // 5. [PUT] /api/khach-thue/:maND/cap-lai-mat-khau (Tự tăng TokenVersion +1 để đá phiên cũ)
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

      const { error, status, tenant } =
        await KhachThueController.verifyKhachThuePermission(
          maND,
          req.user,
          req,
          { includeArchived: true }
        );
      if (error) {
        return res.status(status).json({ success: false, message: error });
      }

      if (tenant.DeletedAt !== null) {
        return res.status(400).json({
          success: false,
          message:
            'Tài khoản đang nằm trong mục Lưu trữ. Vui lòng khôi phục trước khi cấp lại mật khẩu!',
        });
      }

      if (!rawNewPass || String(rawNewPass).trim().length < 6) {
        return res.status(400).json({
          success: false,
          message: 'Mật khẩu mới phải có ít nhất 6 ký tự!',
        });
      }

      const hashedPassword = await hashPassword(String(rawNewPass).trim());
      await NguoiDungModel.updatePassword(maND, hashedPassword, {
        bumpTokenVersion: true,
      });

      return res.status(200).json({
        success: true,
        message:
          'Đã cấp lại mật khẩu mới và đăng xuất các phiên cũ của khách thuê thành công!',
      });
    } catch (error) {
      logServerError('KhachThueController.resetPassword', req, error);
      return res.status(500).json({
        success: false,
        message: GENERIC_SERVER_ERROR_MESSAGE,
      });
    }
  },

  // 6. [DELETE] /api/khach-thue/:maND (Xóa mềm nếu có dữ liệu liên kết, Xóa cứng nếu tài khoản trắng)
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
        await KhachThueController.verifyKhachThuePermission(
          maND,
          req.user,
          req,
          { includeArchived: true }
        );

      if (error) {
        return res.status(status).json({ success: false, message: error });
      }

      if (tenant.DeletedAt !== null) {
        return res.status(400).json({
          success: false,
          message: 'Tài khoản khách thuê này đã được chuyển vào mục Lưu trữ trước đó!',
        });
      }

      if (tenant.MaPhong) {
        return res.status(400).json({
          success: false,
          message: `Khách thuê đang ở phòng ${tenant.TenPhong} (${tenant.TenKhu}). Vui lòng thanh lý hợp đồng trước khi xóa tài khoản!`,
        });
      }

      const hasActive = await NguoiDungModel.hasActiveContract(maND);
      if (hasActive) {
        return res.status(400).json({
          success: false,
          message:
            'Khách thuê đang có hợp đồng chờ hiệu lực hoặc còn hiệu lực. Vui lòng xử lý hợp đồng trước khi xóa tài khoản!',
        });
      }

      const { hasLinks, details } = await NguoiDungModel.hasAnyLinkedData(maND);

      if (hasLinks) {
        await NguoiDungModel.softDeleteKhachThue(maND);
        return res.status(200).json({
          success: true,
          message:
            'Tài khoản đã có lịch sử dữ liệu nên đã được chuyển vào mục Lưu trữ (có thể khôi phục) và thu hồi phiên đăng nhập!',
          data: {
            mode: 'soft',
            MaND: maND,
            linkedDetails: details,
          },
        });
      }

      await NguoiDungModel.hardDeleteKhachThue(maND);

      return res.status(200).json({
        success: true,
        message: 'Đã xóa vĩnh viễn tài khoản khách thuê chưa phát sinh dữ liệu liên kết!',
        data: {
          mode: 'hard',
          MaND: maND,
        },
      });
    } catch (error) {
      logServerError('KhachThueController.delete', req, error);
      if (
        error &&
        (error.code === 'ER_ROW_IS_REFERENCED_2' || error.errno === 1451)
      ) {
        try {
          await NguoiDungModel.softDeleteKhachThue(Number(req.params.maND));
          return res.status(200).json({
            success: true,
            message:
              'Tài khoản đang có dữ liệu liên kết nên đã được chuyển vào mục Lưu trữ và thu hồi phiên đăng nhập!',
            data: {
              mode: 'soft',
              MaND: Number(req.params.maND),
            },
          });
        } catch (fallbackErr) {
          logServerError('KhachThueController.delete.softFallback', req, fallbackErr);
        }
      }
      return res.status(500).json({
        success: false,
        message: GENERIC_SERVER_ERROR_MESSAGE,
      });
    }
  },

  // 7. [PATCH] /api/khach-thue/:maND/restore (Khôi phục tài khoản từ mục Lưu trữ)
  restore: async (req, res) => {
    try {
      const maND = Number(req.params.maND);
      if (!Number.isInteger(maND) || maND <= 0) {
        return res.status(400).json({
          success: false,
          message: 'Thông tin tài khoản khách thuê không hợp lệ!',
        });
      }

      const { error, status, tenant } =
        await KhachThueController.verifyKhachThuePermission(
          maND,
          req.user,
          req,
          { includeArchived: true }
        );

      if (error) {
        return res.status(status).json({ success: false, message: error });
      }

      if (tenant.DeletedAt === null) {
        return res.status(400).json({
          success: false,
          message: 'Tài khoản này hiện đang hoạt động, không cần khôi phục!',
        });
      }

      const restored = await NguoiDungModel.restoreKhachThue(maND);
      if (!restored) {
        return res.status(400).json({
          success: false,
          message: 'Không thể khôi phục tài khoản này. Vui lòng thử lại!',
        });
      }

      return res.status(200).json({
        success: true,
        message: 'Đã khôi phục tài khoản khách thuê về trạng thái Hoạt động!',
        data: { MaND: maND },
      });
    } catch (error) {
      logServerError('KhachThueController.restore', req, error);
      return res.status(500).json({
        success: false,
        message: GENERIC_SERVER_ERROR_MESSAGE,
      });
    }
  },
};

module.exports = KhachThueController;