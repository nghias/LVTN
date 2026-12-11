// server/src/app/controllers/KhachThueController.js
const db = require('../../database/db');
const NguoiDungModel = require('../models/nguoiDung.model');
const { hashPassword, normalizePiiValue } = require('../../utils/crypto.util');

const GENERIC_SERVER_ERROR_MESSAGE =
  'Hệ thống tạm thời chưa thể xử lý yêu cầu, vui lòng thử lại sau!';
const GENERIC_ACCOUNT_ACCESS_ERROR =
  'Không tìm thấy tài khoản hoặc bạn không có quyền thao tác!';
const GENERIC_DUPLICATE_PII_MESSAGE =
  'Thông tin Số điện thoại, CCCD hoặc Email đã được sử dụng bởi tài khoản khác!';

const VALID_ACCOUNT_STATUSES = ['HoatDong', 'BiKhoa', 'NgungHoatDong'];
const VALID_GENDERS = ['Nam', 'Nữ', 'Khác'];
const MAX_AGE_YEARS = 120;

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

  // Kiểm tra quyền thao tác trên tài khoản Khách thuê / Nhân sự (gộp 404/403 chống dò ID)
  verifyAccountPermission: async (maND, user, req = null) => {
    const userQuyen = user?.quyen || user?.Quyen;
    const userMaND = Number(user?.maND || user?.MaND);

    if (!['ChuTro', 'QuanLy'].includes(userQuyen)) {
      logServerWarn(
        'KhachThueController.verifyAccountPermission',
        req,
        'FORBIDDEN_ROLE',
        { targetMaND: maND, userQuyen }
      );
      return {
        error: 'Bạn không có quyền thực hiện thao tác này!',
        status: 403,
        account: null,
      };
    }

    const baseAccount = await NguoiDungModel.findById(maND);
    if (!baseAccount || !['KhachThue', 'QuanLy'].includes(baseAccount.Quyen)) {
      logServerWarn(
        'KhachThueController.verifyAccountPermission',
        req,
        'NOT_FOUND',
        { targetMaND: maND }
      );
      return {
        error: GENERIC_ACCOUNT_ACCESS_ERROR,
        status: 404,
        account: null,
      };
    }

    // Chỉ Chủ trọ mới được phép xem/sửa/xóa tài khoản Nhân sự Quản lý
    if (baseAccount.Quyen === 'QuanLy') {
      if (userQuyen !== 'ChuTro') {
        logServerWarn(
          'KhachThueController.verifyAccountPermission',
          req,
          'FORBIDDEN_STAFF_ACCESS',
          { targetMaND: maND }
        );
        return {
          error: GENERIC_ACCOUNT_ACCESS_ERROR,
          status: 404,
          account: null,
        };
      }
      return { error: null, status: 200, account: baseAccount };
    }

    // Với Khách thuê: lấy kèm thông tin phòng/cơ sở đang ở để kiểm tra phạm vi phụ trách
    const allTenants = await NguoiDungModel.getAllKhachThueWithRoom({
      trangThai: 'all',
    });
    const tenant =
      allTenants.find((t) => Number(t.MaND) === Number(maND)) || baseAccount;

    if (userQuyen === 'QuanLy') {
      if (tenant.MaKhu && Number(tenant.MaQuanLyKhu) !== userMaND) {
        logServerWarn(
          'KhachThueController.verifyAccountPermission',
          req,
          'FORBIDDEN_OTHER_BRANCH',
          { targetMaND: maND, targetMaKhu: tenant.MaKhu }
        );
        return {
          error: GENERIC_ACCOUNT_ACCESS_ERROR,
          status: 404,
          account: null,
        };
      }
    }

    return { error: null, status: 200, account: tenant };
  },

  // 1. [GET] /api/khach-thue/danh-sach?maKhu=...&trangThaiPhong=...&trangThai=...&keyword=...
  getList: async (req, res) => {
    try {
      const userQuyen = req.user?.quyen || req.user?.Quyen;
      const userMaND = Number(req.user?.maND || req.user?.MaND);
      const { maKhu, trangThaiPhong, trangThai, keyword } = req.query;

      if (!['ChuTro', 'QuanLy'].includes(userQuyen)) {
        return res.status(403).json({
          success: false,
          message: 'Bạn không có quyền xem danh sách khách thuê!',
        });
      }

      const rawTrangThai = String(trangThai || 'all').trim();
      const statusFilter = VALID_ACCOUNT_STATUSES.includes(rawTrangThai)
        ? rawTrangThai
        : 'all';

      const [allowedMaKhuIds, allTenants] = await Promise.all([
        KhachThueController.getAllowedKhuIds(userQuyen, userMaND),
        NguoiDungModel.getAllKhachThueWithRoom({ trangThai: statusFilter }),
      ]);

      let tenants = allTenants;

      // Quản lý chỉ xem khách thuộc cơ sở mình phụ trách + khách chưa xếp phòng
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
          trangThai: statusFilter,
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

  // 1b. [GET] /api/khach-thue/nhan-su (Danh sách Nhân sự Quản lý — chỉ Chủ trọ được truy cập)
  getNhanSuList: async (req, res) => {
    try {
      const userQuyen = req.user?.quyen || req.user?.Quyen;
      if (userQuyen !== 'ChuTro') {
        return res.status(403).json({
          success: false,
          message: 'Chỉ Chủ trọ mới có quyền xem danh sách nhân sự quản lý!',
        });
      }

      const { trangThai, keyword } = req.query;
      const rawTrangThai = String(trangThai || 'all').trim();
      const statusFilter = VALID_ACCOUNT_STATUSES.includes(rawTrangThai)
        ? rawTrangThai
        : 'all';

      let staffList = await NguoiDungModel.getAllNhanSu({
        trangThai: statusFilter,
      });

      if (keyword && keyword.trim() !== '') {
        const kw = keyword.trim().toLowerCase();
        staffList = staffList.filter(
          (s) =>
            (s.HoTen && s.HoTen.toLowerCase().includes(kw)) ||
            (s.SDT && s.SDT.toLowerCase().includes(kw)) ||
            (s.CCCD && s.CCCD.toLowerCase().includes(kw)) ||
            (s.Email && s.Email.toLowerCase().includes(kw)) ||
            (s.TenTK && s.TenTK.toLowerCase().includes(kw)) ||
            (s.DanhSachKhu && s.DanhSachKhu.toLowerCase().includes(kw)) ||
            (s.NgheNghiep && s.NgheNghiep.toLowerCase().includes(kw)) ||
            (s.DiaChi && s.DiaChi.toLowerCase().includes(kw))
        );
      }

      return res.status(200).json({
        success: true,
        message: 'Lấy danh sách nhân sự quản lý thành công!',
        data: staffList,
        meta: {
          trangThai: statusFilter,
          total: staffList.length,
        },
      });
    } catch (error) {
      logServerError('KhachThueController.getNhanSuList', req, error);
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
          message: 'Thông tin tài khoản không hợp lệ!',
        });
      }

      const { error, status, account } =
        await KhachThueController.verifyAccountPermission(maND, req.user, req);

      if (error) {
        return res.status(status).json({ success: false, message: error });
      }

      const { MatKhau, ...safeAccount } = account;

      return res.status(200).json({
        success: true,
        message: 'Lấy chi tiết hồ sơ thành công!',
        data: {
          ...safeAccount,
          NamSinh: toYMDString(safeAccount.NamSinh),
          NgayCap: toYMDString(safeAccount.NgayCap),
          NoiCap: safeAccount.NoiCap || '',
        },
      });
    } catch (error) {
      logServerError('KhachThueController.getDetail', req, error);
      return res.status(500).json({
        success: false,
        message: GENERIC_SERVER_ERROR_MESSAGE,
      });
    }
  },

  // 3. [POST] /api/khach-thue (Hệ thống tự sinh TenTK — chỉ Chủ trọ được tạo quyền QuanLy)
  create: async (req, res) => {
    try {
      const {
        MatKhau,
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

      if (
        GioiTinh !== undefined &&
        GioiTinh !== '' &&
        !VALID_GENDERS.includes(GioiTinh)
      ) {
        return res.status(400).json({
          success: false,
          message: 'Giới tính không hợp lệ (chỉ chấp nhận Nam, Nữ hoặc Khác)!',
        });
      }

      const dateCheck = validateBirthDateAndIssueDate(NamSinh, NgayCap);
      if (dateCheck.error) {
        return res.status(400).json({
          success: false,
          message: dateCheck.error,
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
      const initialStatus = VALID_ACCOUNT_STATUSES.includes(TrangThai)
        ? TrangThai
        : 'HoatDong';

      const {
        MaND: newMaND,
        TenTK: generatedTenTK,
        Quyen: savedQuyen,
        TrangThai: savedTrangThai,
      } = await NguoiDungModel.createKhachThue({
        MatKhau: hashedPassword,
        Quyen: allowedRole,
        TrangThai: initialStatus,
        HoTen: String(HoTen).trim(),
        GioiTinh: GioiTinh || 'Nam',
        NamSinh: dateCheck.namSinh,
        CCCD: cleanCCCD || null,
        NgayCap: dateCheck.ngayCap,
        NoiCap: NoiCap && String(NoiCap).trim() ? String(NoiCap).trim() : null,
        SDT: cleanSDT,
        Email: cleanEmail || null,
        DiaChi: DiaChi && String(DiaChi).trim() ? String(DiaChi).trim() : null,
        NgheNghiep:
          NgheNghiep && String(NgheNghiep).trim()
            ? String(NgheNghiep).trim()
            : null,
      });

      return res.status(201).json({
        success: true,
        message: `Tạo tài khoản thành công! Tên đăng nhập: ${generatedTenTK}`,
        data: {
          MaND: newMaND,
          TenTK: generatedTenTK,
          Quyen: savedQuyen || allowedRole,
          TrangThai: savedTrangThai || initialStatus,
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

  // 4. [PUT] /api/khach-thue/:maND (KHÓA BẤT BIẾN TenTK — chỉ Chủ trọ được đổi Quyen)
  update: async (req, res) => {
    try {
      const maND = Number(req.params.maND);
      const callerMaND = Number(req.user?.maND || req.user?.MaND);
      if (!Number.isInteger(maND) || maND <= 0) {
        return res.status(400).json({
          success: false,
          message: 'Thông tin tài khoản không hợp lệ!',
        });
      }

      const { error, status } =
        await KhachThueController.verifyAccountPermission(maND, req.user, req);

      if (error) {
        return res.status(status).json({ success: false, message: error });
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

      if (
        GioiTinh !== undefined &&
        GioiTinh !== '' &&
        !VALID_GENDERS.includes(GioiTinh)
      ) {
        return res.status(400).json({
          success: false,
          message: 'Giới tính không hợp lệ (chỉ chấp nhận Nam, Nữ hoặc Khác)!',
        });
      }

      const dateCheck = validateBirthDateAndIssueDate(NamSinh, NgayCap);
      if (dateCheck.error) {
        return res.status(400).json({
          success: false,
          message: dateCheck.error,
        });
      }

      if (maND === callerMaND && TrangThai && TrangThai !== 'HoatDong') {
        return res.status(400).json({
          success: false,
          message:
            'Bạn không thể tự khóa hoặc ngừng hoạt động tài khoản của chính mình!',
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
      const statusToUpdate = VALID_ACCOUNT_STATUSES.includes(TrangThai)
        ? TrangThai
        : undefined;

      await NguoiDungModel.updateKhachThue(maND, {
        ...(roleToUpdate ? { Quyen: roleToUpdate } : {}),
        ...(statusToUpdate ? { TrangThai: statusToUpdate } : {}),
        HoTen: String(HoTen).trim(),
        GioiTinh: GioiTinh || 'Nam',
        NamSinh: dateCheck.namSinh,
        CCCD: cleanCCCD || null,
        NgayCap: dateCheck.ngayCap,
        NoiCap: NoiCap && String(NoiCap).trim() ? String(NoiCap).trim() : null,
        SDT: cleanSDT,
        Email: cleanEmail || null,
        DiaChi: DiaChi && String(DiaChi).trim() ? String(DiaChi).trim() : null,
        NgheNghiep:
          NgheNghiep && String(NgheNghiep).trim()
            ? String(NgheNghiep).trim()
            : null,
      });

      return res.status(200).json({
        success: true,
        message: 'Cập nhật thông tin tài khoản thành công!',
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

  // 4b. [PATCH] /api/khach-thue/:maND/trang-thai (Đổi trạng thái HoatDong / BiKhoa / NgungHoatDong)
  updateTrangThai: async (req, res) => {
    try {
      const maND = Number(req.params.maND);
      const callerMaND = Number(req.user?.maND || req.user?.MaND);
      const nextTrangThai = String(
        req.body?.TrangThai || req.body?.trangThai || ''
      ).trim();

      if (!Number.isInteger(maND) || maND <= 0) {
        return res.status(400).json({
          success: false,
          message: 'Thông tin tài khoản không hợp lệ!',
        });
      }

      if (!VALID_ACCOUNT_STATUSES.includes(nextTrangThai)) {
        return res.status(400).json({
          success: false,
          message:
            'Trạng thái tài khoản không hợp lệ (chỉ chấp nhận Hoạt động, Bị khóa hoặc Ngừng hoạt động)!',
        });
      }

      if (maND === callerMaND && nextTrangThai !== 'HoatDong') {
        return res.status(400).json({
          success: false,
          message:
            'Bạn không thể tự khóa hoặc ngừng hoạt động tài khoản của chính mình!',
        });
      }

      const { error, status } =
        await KhachThueController.verifyAccountPermission(maND, req.user, req);
      if (error) {
        return res.status(status).json({ success: false, message: error });
      }

      await NguoiDungModel.updateTrangThai(maND, nextTrangThai);

      const statusLabelMap = {
        HoatDong: 'Hoạt động',
        BiKhoa: 'Bị khóa',
        NgungHoatDong: 'Ngừng hoạt động',
      };

      const extraNote =
        nextTrangThai !== 'HoatDong'
          ? ' và đã thu hồi toàn bộ phiên đăng nhập hiện tại'
          : '';

      return res.status(200).json({
        success: true,
        message: `Đã chuyển trạng thái tài khoản sang "${statusLabelMap[nextTrangThai]}"${extraNote}!`,
        data: { TrangThai: nextTrangThai },
      });
    } catch (error) {
      logServerError('KhachThueController.updateTrangThai', req, error);
      return res.status(500).json({
        success: false,
        message: GENERIC_SERVER_ERROR_MESSAGE,
      });
    }
  },

  // 5. [PUT] /api/khach-thue/:maND/cap-lai-mat-khau (Tự tăng TokenVersion +1 để thu hồi phiên cũ)
  resetPassword: async (req, res) => {
    try {
      const maND = Number(req.params.maND);
      if (!Number.isInteger(maND) || maND <= 0) {
        return res.status(400).json({
          success: false,
          message: 'Thông tin tài khoản không hợp lệ!',
        });
      }

      const rawNewPass = req.body?.matKhauMoi || req.body?.MatKhauMoi;

      const { error, status } =
        await KhachThueController.verifyAccountPermission(maND, req.user, req);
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
      await NguoiDungModel.updatePassword(maND, hashedPassword, {
        bumpTokenVersion: true,
      });

      return res.status(200).json({
        success: true,
        message:
          'Đã cấp lại mật khẩu mới và đăng xuất các phiên cũ thành công!',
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
  // Chỉ chặn xóa (409 -> gợi ý NgungHoatDong) khi dính dữ liệu quan trọng; tự dọn thông báo & dữ liệu phụ
  delete: async (req, res) => {
    try {
      const maND = Number(req.params.maND);
      const callerMaND = Number(req.user?.maND || req.user?.MaND);

      if (!Number.isInteger(maND) || maND <= 0) {
        return res.status(400).json({
          success: false,
          message: 'Thông tin tài khoản không hợp lệ!',
        });
      }

      if (maND === callerMaND) {
        return res.status(400).json({
          success: false,
          message:
            'Bạn không thể tự xóa tài khoản đang đăng nhập của chính mình!',
        });
      }

      const { error, status } =
        await KhachThueController.verifyAccountPermission(maND, req.user, req);

      if (error) {
        return res.status(status).json({ success: false, message: error });
      }

      const result = await NguoiDungModel.safeDeleteUser(maND, {
        allowedRoles: ['KhachThue', 'QuanLy'],
      });

      if (result.notFound) {
        return res.status(404).json({
          success: false,
          message: GENERIC_ACCOUNT_ACCESS_ERROR,
        });
      }

      if (result.forbiddenRole) {
        return res.status(403).json({
          success: false,
          message: result.message,
        });
      }

      if (result.conflict) {
        return res.status(409).json({
          success: false,
          message: result.message,
          data: {
            linkedItems: result.linkedItems,
            counts: result.counts,
            suggestedStatuses: ['NgungHoatDong', 'BiKhoa'],
          },
        });
      }

      return res.status(200).json({
        success: true,
        message:
          'Đã xóa vĩnh viễn tài khoản, hồ sơ cá nhân và các thông báo liên quan thành công!',
        data: {
          cleaned: result.cleaned,
        },
      });
    } catch (error) {
      logServerError('KhachThueController.delete', req, error);
      if (
        error &&
        (error.code === 'ER_ROW_IS_REFERENCED_2' || error.errno === 1451)
      ) {
        return res.status(409).json({
          success: false,
          message:
            'Không thể xóa tài khoản vì đang phát sinh dữ liệu quan trọng trong hệ thống. Vui lòng chuyển trạng thái tài khoản sang Ngừng hoạt động hoặc Bị khóa thay vì xóa.',
          data: {
            suggestedStatuses: ['NgungHoatDong', 'BiKhoa'],
          },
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