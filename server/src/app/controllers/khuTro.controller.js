// server/src/app/controllers/khuTro.controller.js
const KhuTroModel = require('../models/khuTro.model');
const PhongTroModel = require('../models/phongTro.model');
const NguoiDungModel = require('../models/nguoiDung.model');
const TheRaVaoService = require('../../services/theRaVao.service');

const { successResponse, errorResponse } = require('../../utils/response.util');
const {
  decryptAES,
  hashPassword,
  hashAccessCode,
} = require('../../utils/crypto.util');

const GENERIC_SERVER_ERROR_MESSAGE =
  'Hệ thống tạm thời chưa thể xử lý yêu cầu, vui lòng thử lại sau!';
const GENERIC_KHU_ACCESS_ERROR =
  'Không tìm thấy khu trọ hoặc bạn không có quyền thao tác!';

const VALID_KHU_STATUSES = ['HoatDong', 'NgungHoatDong'];
const TIME_HHMM_REGEX = /^([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?$/;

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

function formatTimeHHMM(value) {
  if (!value) return null;
  const match = String(value).trim().match(TIME_HHMM_REGEX);
  return match ? `${match[1]}:${match[2]}` : null;
}

function parseCurfewSchedulePayload(body = {}, existing = null) {
  const hasKhoaField =
    body.GioKhoaCua !== undefined || body.gioKhoaCua !== undefined;
  const hasMoKhoaField =
    body.GioMoKhoaCua !== undefined || body.gioMoKhoaCua !== undefined;
  const hasBatField =
    body.BatGioiNghiem !== undefined || body.batGioiNghiem !== undefined;

  // Nếu không gửi trường giờ nào trong PUT update -> giữ nguyên cấu hình cũ
  if (existing && !hasKhoaField && !hasMoKhoaField && !hasBatField) {
    return { provided: false, error: null };
  }

  const rawKhoa = hasKhoaField
    ? body.GioKhoaCua ?? body.gioKhoaCua
    : existing?.GioKhoaCua ?? null;
  const rawMoKhoa = hasMoKhoaField
    ? body.GioMoKhoaCua ?? body.gioMoKhoaCua
    : existing?.GioMoKhoaCua ?? null;

  const cleanKhoaStr =
    rawKhoa === null || rawKhoa === undefined ? '' : String(rawKhoa).trim();
  const cleanMoKhoaStr =
    rawMoKhoa === null || rawMoKhoa === undefined ? '' : String(rawMoKhoa).trim();

  if (cleanKhoaStr && !TIME_HHMM_REGEX.test(cleanKhoaStr)) {
    return {
      provided: true,
      error: 'Giờ khóa cửa không đúng định dạng HH:mm (VD: 00:00 hoặc 23:30)!',
    };
  }
  if (cleanMoKhoaStr && !TIME_HHMM_REGEX.test(cleanMoKhoaStr)) {
    return {
      provided: true,
      error: 'Giờ mở khóa cửa không đúng định dạng HH:mm (VD: 06:00)!',
    };
  }

  const gioKhoaCua = cleanKhoaStr ? formatTimeHHMM(cleanKhoaStr) : null;
  const gioMoKhoaCua = cleanMoKhoaStr ? formatTimeHHMM(cleanMoKhoaStr) : null;

  if ((gioKhoaCua && !gioMoKhoaCua) || (!gioKhoaCua && gioMoKhoaCua)) {
    return {
      provided: true,
      error: 'Vui lòng nhập đầy đủ cả giờ khóa cửa và giờ mở khóa cửa!',
    };
  }

  if (gioKhoaCua && gioMoKhoaCua && gioKhoaCua === gioMoKhoaCua) {
    return {
      provided: true,
      error: 'Giờ khóa cửa và giờ mở khóa cửa không được trùng nhau!',
    };
  }

  let batGioiNghiem = false;
  if (hasBatField) {
    const rawFlag = body.BatGioiNghiem ?? body.batGioiNghiem;
    batGioiNghiem =
      rawFlag === true ||
      rawFlag === 1 ||
      String(rawFlag).toLowerCase() === 'true' ||
      String(rawFlag) === '1';
  } else if (gioKhoaCua && gioMoKhoaCua) {
    // Nếu người dùng truyền giờ mà không truyền cờ BatGioiNghiem -> mặc định bật
    batGioiNghiem = existing
      ? Boolean(existing.BatGioiNghiem) || hasKhoaField || hasMoKhoaField
      : true;
  }

  if (batGioiNghiem && (!gioKhoaCua || !gioMoKhoaCua)) {
    return {
      provided: true,
      error:
        'Vui lòng thiết lập cả giờ khóa cửa và giờ mở khóa cửa trước khi bật giờ giới nghiêm!',
    };
  }

  return {
    provided: true,
    error: null,
    GioKhoaCua: gioKhoaCua,
    GioMoKhoaCua: gioMoKhoaCua,
    BatGioiNghiem: gioKhoaCua && gioMoKhoaCua ? batGioiNghiem : false,
  };
}

class KhuTroController {
  safeDecryptPhone(encryptedPhone) {
    if (!encryptedPhone) return null;
    try {
      return decryptAES(encryptedPhone) || encryptedPhone;
    } catch {
      return encryptedPhone;
    }
  }

  // Ẩn tuyệt đối MatKhau và MaMoCua khỏi JSON trả về Frontend; bổ sung trạng thái cổng & giới nghiêm
  sanitizeKhuTro(khu) {
    if (!khu) return null;
    const { MatKhau, MaMoCua, ...safeFields } = khu;
    const gioKhoaCua = formatTimeHHMM(safeFields.GioKhoaCua);
    const gioMoKhoaCua = formatTimeHHMM(safeFields.GioMoKhoaCua);
    const batGioiNghiem = Boolean(safeFields.BatGioiNghiem) && Boolean(gioKhoaCua && gioMoKhoaCua);
    const trangThaiCong = safeFields.TrangThaiCong || 'NORMAL';

    return {
      ...safeFields,
      GioKhoaCua: gioKhoaCua,
      GioMoKhoaCua: gioMoKhoaCua,
      BatGioiNghiem: batGioiNghiem,
      TrangThaiCong: trangThaiCong,
      DangTrongGioGioiNghiem: TheRaVaoService.isCurfewActiveForKhu({
        GioKhoaCua: gioKhoaCua,
        GioMoKhoaCua: gioMoKhoaCua,
        BatGioiNghiem: batGioiNghiem,
      }),
      DaCoMatKhau: Boolean(MatKhau),
      DaGanTheNFC: Boolean(MaMoCua),
    };
  }

  // Kiểm tra quyền sở hữu Khu trọ (Fail-closed + gộp 404/403 chống dò ID)
  async checkKhuTroPermission(maKhu, user, req = null) {
    const quyen = user?.quyen || user?.Quyen || '';
    const maND = Number(user?.maND || user?.MaND || 0);

    if (!['ChuTro', 'QuanLy'].includes(quyen)) {
      logServerWarn(
        'KhuTroController.checkKhuTroPermission',
        req,
        'FORBIDDEN_ROLE',
        { maKhu, quyen }
      );
      return {
        error: 'Bạn không có quyền thực hiện thao tác này!',
        status: 403,
        khuTro: null,
      };
    }

    const khuTro = await KhuTroModel.getById(maKhu);
    if (!khuTro) {
      logServerWarn('KhuTroController.checkKhuTroPermission', req, 'NOT_FOUND', {
        maKhu,
      });
      return {
        error: GENERIC_KHU_ACCESS_ERROR,
        status: 404,
        khuTro: null,
      };
    }

    if (quyen === 'QuanLy' && Number(khuTro.MaND) !== maND) {
      logServerWarn(
        'KhuTroController.checkKhuTroPermission',
        req,
        'FORBIDDEN_OTHER_BRANCH',
        { maKhu, ownerMaND: khuTro.MaND }
      );
      return {
        error: GENERIC_KHU_ACCESS_ERROR,
        status: 404,
        khuTro: null,
      };
    }

    return { error: null, status: 200, khuTro };
  }

  // 1. [GET] /api/khu-tro (?trangThai=HoatDong|NgungHoatDong)
  async getKhuTroList(req, res) {
    try {
      const quyen = req.user?.quyen || req.user?.Quyen || '';
      const maND = Number(req.user?.maND || req.user?.MaND || 0);
      const rawTrangThai = req.query?.trangThai;
      const trangThai = VALID_KHU_STATUSES.includes(rawTrangThai)
        ? rawTrangThai
        : null;

      if (!['ChuTro', 'QuanLy'].includes(quyen)) {
        return errorResponse(
          res,
          'Bạn không có quyền truy cập danh sách khu trọ!',
          403
        );
      }

      const khuList =
        quyen === 'QuanLy'
          ? await KhuTroModel.getByMaND(maND, { trangThai })
          : await KhuTroModel.getAll({ trangThai });

      if (khuList.length === 0) {
        return successResponse(res, 'Lấy danh sách khu trọ thành công!', []);
      }

      const maKhuIds = khuList.map((k) => Number(k.MaKhu));
      const [quanLyList, allRooms] = await Promise.all([
        NguoiDungModel.getDanhSachQuanLy(),
        PhongTroModel.getByMaKhuIds(maKhuIds),
      ]);

      const result = khuList.map((khu) => {
        const ql = quanLyList.find((u) => Number(u.MaND) === Number(khu.MaND));
        const roomsInKhu = allRooms.filter(
          (r) => Number(r.MaKhu) === Number(khu.MaKhu)
        );
        const soPhongTrong = roomsInKhu.filter(
          (r) => r.TrangThai === 'Trong'
        ).length;
        const soPhongDaDatCoc = roomsInKhu.filter(
          (r) => r.TrangThai === 'DaDatCoc'
        ).length;

        return {
          ...this.sanitizeKhuTro(khu),
          TenQuanLy: ql ? ql.HoTen : 'Chưa gán',
          SDTQuanLy: ql && ql.SDT ? this.safeDecryptPhone(ql.SDT) : null,
          TongSoPhong: roomsInKhu.length,
          SoPhongTrong: soPhongTrong,
          SoPhongDaDatCoc: soPhongDaDatCoc,
        };
      });

      return successResponse(res, 'Lấy danh sách khu trọ thành công!', result);
    } catch (error) {
      logServerError('KhuTroController.getKhuTroList', req, error);
      return errorResponse(res, GENERIC_SERVER_ERROR_MESSAGE, 500);
    }
  }

  // 2. [GET] /api/khu-tro/quan-ly-list
  async getDanhSachQuanLy(req, res) {
    try {
      const quyen = req.user?.quyen || req.user?.Quyen || '';
      if (!['ChuTro', 'QuanLy'].includes(quyen)) {
        return errorResponse(
          res,
          'Bạn không có quyền thực hiện thao tác này!',
          403
        );
      }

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
      logServerError('KhuTroController.getDanhSachQuanLy', req, error);
      return errorResponse(res, GENERIC_SERVER_ERROR_MESSAGE, 500);
    }
  }

  // 3. [GET] /api/khu-tro/:maKhu
  async getKhuTroDetail(req, res) {
    try {
      const maKhu = Number(req.params.maKhu);
      if (!Number.isInteger(maKhu) || maKhu <= 0) {
        return errorResponse(res, 'Thông tin khu trọ không hợp lệ!', 400);
      }

      const { error, status, khuTro } = await this.checkKhuTroPermission(
        maKhu,
        req.user,
        req
      );
      if (error) return errorResponse(res, error, status);

      const ql = await NguoiDungModel.findById(khuTro.MaND);
      return successResponse(res, 'Lấy thông tin khu trọ thành công!', {
        ...this.sanitizeKhuTro(khuTro),
        TenQuanLy: ql ? ql.HoTen : null,
      });
    } catch (error) {
      logServerError('KhuTroController.getKhuTroDetail', req, error);
      return errorResponse(res, GENERIC_SERVER_ERROR_MESSAGE, 500);
    }
  }

  // 4. [POST] /api/khu-tro
  async createKhuTro(req, res) {
    try {
      const quyen = req.user?.quyen || req.user?.Quyen || '';
      if (quyen !== 'ChuTro') {
        return errorResponse(
          res,
          'Chỉ Chủ trọ mới có quyền thêm khu trọ mới!',
          403
        );
      }

      const { MaND, TenKhu, MoTa, DiaChi, MatKhau, MaMoCua, TrangThai } =
        req.body || {};
      if (
        !TenKhu ||
        !String(TenKhu).trim() ||
        !DiaChi ||
        !String(DiaChi).trim()
      ) {
        return errorResponse(res, 'Vui lòng nhập tên khu trọ và địa chỉ!', 400);
      }

      const curfewParsed = parseCurfewSchedulePayload(req.body || {}, null);
      if (curfewParsed.error) {
        return errorResponse(res, curfewParsed.error, 400);
      }

      const cleanTenKhu = String(TenKhu).trim();
      const dupName = await KhuTroModel.checkDuplicateTenKhu(cleanTenKhu);
      if (dupName) {
        return errorResponse(
          res,
          `Cơ sở "${cleanTenKhu}" đã tồn tại trong hệ thống!`,
          400
        );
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
        const existed = await KhuTroModel.findByMaMoCua(hashedDoorCode, {
          onlyHoatDong: false,
        });
        if (existed) {
          logServerWarn(
            'KhuTroController.createKhuTro',
            req,
            'DUPLICATE_NFC_TAG',
            { existingMaKhu: existed.MaKhu }
          );
          return errorResponse(
            res,
            'Thẻ NFC này đã được gán cho một cơ sở khác!',
            409
          );
        }
      }

      const ownerMaND =
        Number(MaND) || Number(req.user?.maND || req.user?.MaND);
      const assignee = await NguoiDungModel.findById(ownerMaND);
      if (
        !assignee ||
        assignee.TrangThai !== 'HoatDong' ||
        !['ChuTro', 'QuanLy'].includes(assignee.Quyen)
      ) {
        return errorResponse(
          res,
          'Người quản lý được phân công không hợp lệ hoặc đang ngừng hoạt động!',
          400
        );
      }

      const newMaKhu = await KhuTroModel.create({
        MaND: ownerMaND,
        TenKhu: cleanTenKhu,
        MoTa: MoTa ? String(MoTa).trim() : '',
        DiaChi: String(DiaChi).trim(),
        MatKhau: hashedPass,
        MaMoCua: hashedDoorCode,
        GioKhoaCua: curfewParsed.GioKhoaCua ?? null,
        GioMoKhoaCua: curfewParsed.GioMoKhoaCua ?? null,
        BatGioiNghiem: curfewParsed.BatGioiNghiem ? 1 : 0,
        TrangThai:
          TrangThai === 'NgungHoatDong' ? 'NgungHoatDong' : 'HoatDong',
      });

      TheRaVaoService.capNhatPinHashOffline(newMaKhu, rawPass);
      TheRaVaoService.invalidateGatePolicyCache(newMaKhu);

      const created = await KhuTroModel.getById(newMaKhu);
      return successResponse(
        res,
        'Thêm khu trọ mới thành công!',
        this.sanitizeKhuTro(created),
        201
      );
    } catch (error) {
      logServerError('KhuTroController.createKhuTro', req, error);
      if (error && (error.code === 'ER_DUP_ENTRY' || error.errno === 1062)) {
        return errorResponse(
          res,
          'Thông tin khu trọ hoặc mã thẻ NFC đã tồn tại trong hệ thống!',
          409
        );
      }
      return errorResponse(res, GENERIC_SERVER_ERROR_MESSAGE, 500);
    }
  }

  // 5. [PUT] /api/khu-tro/:maKhu
  async updateKhuTro(req, res) {
    try {
      const maKhu = Number(req.params.maKhu);
      if (!Number.isInteger(maKhu) || maKhu <= 0) {
        return errorResponse(res, 'Thông tin khu trọ không hợp lệ!', 400);
      }

      const { error, status, khuTro } = await this.checkKhuTroPermission(
        maKhu,
        req.user,
        req
      );
      if (error) return errorResponse(res, error, status);

      const { MaND, TenKhu, MoTa, DiaChi, TrangThai } = req.body || {};
      if (
        !TenKhu ||
        !String(TenKhu).trim() ||
        !DiaChi ||
        !String(DiaChi).trim()
      ) {
        return errorResponse(res, 'Vui lòng nhập tên khu trọ và địa chỉ!', 400);
      }

      const curfewParsed = parseCurfewSchedulePayload(req.body || {}, khuTro);
      if (curfewParsed.error) {
        return errorResponse(res, curfewParsed.error, 400);
      }

      const cleanTenKhu = String(TenKhu).trim();
      const dupName = await KhuTroModel.checkDuplicateTenKhu(
        cleanTenKhu,
        maKhu
      );
      if (dupName) {
        return errorResponse(
          res,
          `Tên cơ sở "${cleanTenKhu}" đã được sử dụng bởi cơ sở khác!`,
          400
        );
      }

      const quyen = req.user?.quyen || req.user?.Quyen || '';
      let targetMaND = khuTro.MaND;
      if (
        quyen === 'ChuTro' &&
        Number(MaND) > 0 &&
        Number(MaND) !== Number(khuTro.MaND)
      ) {
        const assignee = await NguoiDungModel.findById(Number(MaND));
        if (
          !assignee ||
          assignee.TrangThai !== 'HoatDong' ||
          !['ChuTro', 'QuanLy'].includes(assignee.Quyen)
        ) {
          return errorResponse(
            res,
            'Người quản lý được phân công không hợp lệ hoặc đang ngừng hoạt động!',
            400
          );
        }
        targetMaND = Number(MaND);
      }

      const nextTrangThai =
        quyen === 'ChuTro' && VALID_KHU_STATUSES.includes(TrangThai)
          ? TrangThai
          : null;

      await KhuTroModel.update(maKhu, {
        MaND: targetMaND,
        TenKhu: cleanTenKhu,
        MoTa: MoTa ? String(MoTa).trim() : '',
        DiaChi: String(DiaChi).trim(),
        TrangThai: nextTrangThai,
        ...(curfewParsed.provided
          ? {
              GioKhoaCua: curfewParsed.GioKhoaCua,
              GioMoKhoaCua: curfewParsed.GioMoKhoaCua,
              BatGioiNghiem: curfewParsed.BatGioiNghiem,
            }
          : {}),
      });

      TheRaVaoService.invalidateGatePolicyCache(maKhu);

      const updated = await KhuTroModel.getById(maKhu);
      return successResponse(
        res,
        'Cập nhật khu trọ thành công!',
        this.sanitizeKhuTro(updated)
      );
    } catch (error) {
      logServerError('KhuTroController.updateKhuTro', req, error);
      if (error && (error.code === 'ER_DUP_ENTRY' || error.errno === 1062)) {
        return errorResponse(
          res,
          'Thông tin khu trọ bị trùng lặp với cơ sở khác!',
          409
        );
      }
      return errorResponse(res, GENERIC_SERVER_ERROR_MESSAGE, 500);
    }
  }

  // 5b. [PUT] /api/khu-tro/:maKhu/gio-dong-mo-cua (Cập nhật nhanh khung giờ khóa/mở khóa cửa)
  async updateGioDongMoCua(req, res) {
    try {
      const maKhu = Number(req.params.maKhu);
      if (!Number.isInteger(maKhu) || maKhu <= 0) {
        return errorResponse(res, 'Thông tin khu trọ không hợp lệ!', 400);
      }

      const { error, status, khuTro } = await this.checkKhuTroPermission(
        maKhu,
        req.user,
        req
      );
      if (error) return errorResponse(res, error, status);

      const curfewParsed = parseCurfewSchedulePayload(req.body || {}, khuTro);
      if (curfewParsed.error) {
        return errorResponse(res, curfewParsed.error, 400);
      }

      await KhuTroModel.updateGioDongMoCua(maKhu, {
        GioKhoaCua: curfewParsed.GioKhoaCua,
        GioMoKhoaCua: curfewParsed.GioMoKhoaCua,
        BatGioiNghiem: curfewParsed.BatGioiNghiem,
      });

      TheRaVaoService.invalidateGatePolicyCache(maKhu);

      const updated = await KhuTroModel.getById(maKhu);
      const msg = curfewParsed.BatGioiNghiem
        ? `Đã bật giờ giới nghiêm cho ${khuTro.TenKhu}: khóa lúc ${curfewParsed.GioKhoaCua}, mở lại lúc ${curfewParsed.GioMoKhoaCua}!`
        : `Đã cập nhật và tắt chế độ tự động khóa giờ giới nghiêm cho ${khuTro.TenKhu}!`;

      return successResponse(res, msg, this.sanitizeKhuTro(updated));
    } catch (error) {
      logServerError('KhuTroController.updateGioDongMoCua', req, error);
      return errorResponse(res, GENERIC_SERVER_ERROR_MESSAGE, 500);
    }
  }

  // 6. [PATCH] /api/khu-tro/:maKhu/trang-thai (Đổi nhanh HoatDong <-> NgungHoatDong)
  async updateTrangThaiKhuTro(req, res) {
    try {
      const quyen = req.user?.quyen || req.user?.Quyen || '';
      if (quyen !== 'ChuTro') {
        return errorResponse(
          res,
          'Chỉ Chủ trọ mới có quyền thay đổi trạng thái hoạt động của cơ sở!',
          403
        );
      }

      const maKhu = Number(req.params.maKhu);
      if (!Number.isInteger(maKhu) || maKhu <= 0) {
        return errorResponse(res, 'Thông tin khu trọ không hợp lệ!', 400);
      }

      const nextTrangThai = String(
        req.body?.TrangThai ?? req.body?.trangThai ?? ''
      ).trim();
      if (!VALID_KHU_STATUSES.includes(nextTrangThai)) {
        return errorResponse(
          res,
          'Trạng thái cơ sở phải là HoatDong hoặc NgungHoatDong!',
          400
        );
      }

      const existing = await KhuTroModel.getById(maKhu);
      if (!existing) {
        return errorResponse(res, GENERIC_KHU_ACCESS_ERROR, 404);
      }

      await KhuTroModel.updateTrangThai(maKhu, nextTrangThai);
      TheRaVaoService.invalidateGatePolicyCache(maKhu);

      const updated = await KhuTroModel.getById(maKhu);
      return successResponse(
        res,
        nextTrangThai === 'NgungHoatDong'
          ? `Đã chuyển cơ sở "${existing.TenKhu}" sang trạng thái Ngừng hoạt động!`
          : `Đã kích hoạt lại cơ sở "${existing.TenKhu}"!`,
        this.sanitizeKhuTro(updated)
      );
    } catch (error) {
      logServerError('KhuTroController.updateTrangThaiKhuTro', req, error);
      return errorResponse(res, GENERIC_SERVER_ERROR_MESSAGE, 500);
    }
  }

  // 7. [PUT] /api/khu-tro/:maKhu/mat-khau (Đổi mật khẩu mở cửa 6 chữ số -> băm Bcrypt & đồng bộ Offline PIN ESP32)
  async updateMatKhauCua(req, res) {
    try {
      const maKhu = Number(req.params.maKhu);
      if (!Number.isInteger(maKhu) || maKhu <= 0) {
        return errorResponse(res, 'Thông tin khu trọ không hợp lệ!', 400);
      }

      const { error, status } = await this.checkKhuTroPermission(
        maKhu,
        req.user,
        req
      );
      if (error) return errorResponse(res, error, status);

      const rawPass = String(
        req.body?.MatKhau ?? req.body?.matKhau ?? ''
      ).trim();
      if (!/^\d{6}$/.test(rawPass)) {
        return errorResponse(
          res,
          'Mật khẩu mở cửa phải gồm đúng 6 chữ số (VD: 123456)!',
          400
        );
      }

      const hashedPass = await hashPassword(rawPass);
      await KhuTroModel.updateMatKhau(maKhu, hashedPass);

      // Tự động đẩy mã băm HMAC-SHA256 xuống ESP32 ở chu kỳ poll tiếp theo
      TheRaVaoService.capNhatPinHashOffline(maKhu, rawPass);

      const updated = await KhuTroModel.getById(maKhu);
      return successResponse(
        res,
        'Đổi mật khẩu mở cửa thành công!',
        this.sanitizeKhuTro(updated)
      );
    } catch (error) {
      logServerError('KhuTroController.updateMatKhauCua', req, error);
      return errorResponse(res, GENERIC_SERVER_ERROR_MESSAGE, 500);
    }
  }

  // 8. [PUT] /api/khu-tro/:maKhu/ma-mo-cua (Ghi / cập nhật thẻ NFC -> băm HMAC-SHA256)
  async updateMaMoCua(req, res) {
    try {
      const maKhu = Number(req.params.maKhu);
      if (!Number.isInteger(maKhu) || maKhu <= 0) {
        return errorResponse(res, 'Thông tin khu trọ không hợp lệ!', 400);
      }

      const { error, status, khuTro } = await this.checkKhuTroPermission(
        maKhu,
        req.user,
        req
      );
      if (error) return errorResponse(res, error, status);

      const cleanCode = String(
        req.body?.MaMoCua ?? req.body?.maMoCua ?? ''
      ).trim();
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
      const existed = await KhuTroModel.findByMaMoCua(hashedCode, {
        onlyHoatDong: false,
        excludeMaKhu: maKhu,
      });
      if (existed) {
        logServerWarn(
          'KhuTroController.updateMaMoCua',
          req,
          'DUPLICATE_NFC_TAG',
          {
            targetMaKhu: maKhu,
            existingMaKhu: existed.MaKhu,
          }
        );
        return errorResponse(
          res,
          'Thẻ NFC này đã được gán cho một cơ sở khác!',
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
      logServerError('KhuTroController.updateMaMoCua', req, error);
      if (error && (error.code === 'ER_DUP_ENTRY' || error.errno === 1062)) {
        return errorResponse(
          res,
          'Thẻ NFC này đã được gán cho một cơ sở khác!',
          409
        );
      }
      return errorResponse(res, GENERIC_SERVER_ERROR_MESSAGE, 500);
    }
  }

  // 9. [DELETE] /api/khu-tro/:maKhu (Safe Referential-Check Delete -> 409 Conflict nếu dính ràng buộc)
  async deleteKhuTro(req, res) {
    try {
      const quyen = req.user?.quyen || req.user?.Quyen || '';
      if (quyen !== 'ChuTro') {
        return errorResponse(res, 'Chỉ Chủ trọ mới có quyền xóa khu trọ!', 403);
      }

      const maKhu = Number(req.params.maKhu);
      if (!Number.isInteger(maKhu) || maKhu <= 0) {
        return errorResponse(res, 'Thông tin khu trọ không hợp lệ!', 400);
      }

      const delRes = await KhuTroModel.safeDelete(maKhu);

      if (delRes.reason === 'NOT_FOUND') {
        return errorResponse(res, 'Không tìm thấy khu trọ cần xóa!', 404);
      }

      if (delRes.hasLinked) {
        const counts = delRes.linkedCounts || {};
        const items = [];
        if (counts.phong > 0) items.push(`${counts.phong} phòng trọ`);
        if (counts.giaDienNuoc > 0) {
          items.push(`${counts.giaDienNuoc} mốc giá điện nước riêng`);
        }
        if (counts.phiDichVu > 0) {
          items.push(`${counts.phiDichVu} phí dịch vụ riêng`);
        }
        if (counts.theRaVao > 0) items.push(`${counts.theRaVao} thẻ ra vào`);
        if (counts.lichSuThe > 0) {
          items.push(`${counts.lichSuThe} lượt lịch sử quét thẻ`);
        }

        const detailText =
          items.length > 0 ? items.join(', ') : 'dữ liệu nghiệp vụ liên quan';

        return res.status(409).json({
          success: false,
          code: 'REFERENTIAL_CONFLICT',
          message: `Không thể xóa cơ sở "${delRes.khuTro?.TenKhu || 'này'}" vì đang có dữ liệu liên quan: ${detailText}. Bạn có thể chuyển cơ sở sang trạng thái "Ngừng hoạt động" thay vì xóa.`,
          suggestedTrangThai: 'NgungHoatDong',
          linkedCounts: counts,
        });
      }

      TheRaVaoService.invalidateGatePolicyCache(maKhu);
      return successResponse(res, 'Đã xóa cơ sở thành công!');
    } catch (error) {
      logServerError('KhuTroController.deleteKhuTro', req, error);
      if (
        error &&
        (error.code === 'ER_ROW_IS_REFERENCED_2' || error.errno === 1451)
      ) {
        return res.status(409).json({
          success: false,
          code: 'REFERENTIAL_CONFLICT',
          message:
            'Không thể xóa cơ sở này vì đang có dữ liệu liên quan trong hệ thống. Bạn có thể chuyển sang trạng thái "Ngừng hoạt động" thay vì xóa.',
          suggestedTrangThai: 'NgungHoatDong',
        });
      }
      return errorResponse(res, GENERIC_SERVER_ERROR_MESSAGE, 500);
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
  updateGioDongMoCua: controller.updateGioDongMoCua.bind(controller),
  updateTrangThaiKhuTro: controller.updateTrangThaiKhuTro.bind(controller),
  updateMatKhauCua: controller.updateMatKhauCua.bind(controller),
  updateMaMoCua: controller.updateMaMoCua.bind(controller),
  deleteKhuTro: controller.deleteKhuTro.bind(controller),
};