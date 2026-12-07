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

const GENERIC_SERVER_ERROR_MESSAGE =
  'Hệ thống tạm thời chưa thể xử lý yêu cầu, vui lòng thử lại sau!';
const GENERIC_KHU_ACCESS_ERROR =
  'Không tìm thấy khu trọ hoặc bạn không có quyền thao tác!';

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

  // Kiểm tra quyền sở hữu Khu trọ (Fail-closed + gộp 404/403 chống dò ID)
  async checkKhuTroPermission(maKhu, user, req = null) {
    const quyen = user?.quyen || user?.Quyen || '';
    const maND = Number(user?.maND || user?.MaND || 0);

    if (!['ChuTro', 'QuanLy'].includes(quyen)) {
      logServerWarn('KhuTroController.checkKhuTroPermission', req, 'FORBIDDEN_ROLE', {
        maKhu,
        quyen,
      });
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

  // 1. [GET] /api/khu-tro
  async getKhuTroList(req, res) {
    try {
      const quyen = req.user?.quyen || req.user?.Quyen || '';
      const maND = Number(req.user?.maND || req.user?.MaND || 0);

      if (!['ChuTro', 'QuanLy'].includes(quyen)) {
        return errorResponse(res, 'Bạn không có quyền truy cập danh sách khu trọ!', 403);
      }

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
        const roomsInKhu = allRooms.filter(
          (r) => Number(r.MaKhu) === Number(khu.MaKhu)
        );
        const soPhongTrong = roomsInKhu.filter(
          (r) => r.TrangThai === 'Trong'
        ).length;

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
      logServerError('KhuTroController.getKhuTroList', req, error);
      return errorResponse(res, GENERIC_SERVER_ERROR_MESSAGE, 500);
    }
  }

  // 2. [GET] /api/khu-tro/quan-ly-list
  async getDanhSachQuanLy(req, res) {
    try {
      const quyen = req.user?.quyen || req.user?.Quyen || '';
      if (!['ChuTro', 'QuanLy'].includes(quyen)) {
        return errorResponse(res, 'Bạn không có quyền thực hiện thao tác này!', 403);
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

      const { MaND, TenKhu, MoTa, DiaChi, MatKhau, MaMoCua } = req.body || {};
      if (!TenKhu || !String(TenKhu).trim() || !DiaChi || !String(DiaChi).trim()) {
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
          logServerWarn('KhuTroController.createKhuTro', req, 'DUPLICATE_NFC_TAG', {
            existingMaKhu: existed.MaKhu,
          });
          return errorResponse(
            res,
            'Thẻ NFC này đã được gán cho một cơ sở khác!',
            409
          );
        }
      }

      const ownerMaND = Number(MaND) || Number(req.user?.maND || req.user?.MaND);
      const newMaKhu = await KhuTroModel.create({
        MaND: ownerMaND,
        TenKhu: String(TenKhu).trim(),
        MoTa: MoTa ? String(MoTa).trim() : '',
        DiaChi: String(DiaChi).trim(),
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

      const { MaND, TenKhu, MoTa, DiaChi } = req.body || {};
      if (!TenKhu || !String(TenKhu).trim() || !DiaChi || !String(DiaChi).trim()) {
        return errorResponse(res, 'Vui lòng nhập tên khu trọ và địa chỉ!', 400);
      }

      const quyen = req.user?.quyen || req.user?.Quyen || '';
      const targetMaND =
        quyen === 'ChuTro' && Number(MaND) > 0 ? Number(MaND) : khuTro.MaND;

      await KhuTroModel.update(maKhu, {
        MaND: targetMaND,
        TenKhu: String(TenKhu).trim(),
        MoTa: MoTa ? String(MoTa).trim() : '',
        DiaChi: String(DiaChi).trim(),
      });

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

  // 6. [PUT] /api/khu-tro/:maKhu/mat-khau (Đổi mật khẩu mở cửa 6 chữ số -> băm Bcrypt)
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

  // 7. [PUT] /api/khu-tro/:maKhu/ma-mo-cua (Ghi / cập nhật thẻ NFC -> băm HMAC-SHA256)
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

      // Kiểm tra trùng mã thẻ NFC (đã băm) với cơ sở khác
      const existed = await KhuTroModel.findByMaMoCua(hashedCode);
      if (existed && Number(existed.MaKhu) !== maKhu) {
        logServerWarn('KhuTroController.updateMaMoCua', req, 'DUPLICATE_NFC_TAG', {
          targetMaKhu: maKhu,
          existingMaKhu: existed.MaKhu,
        });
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

  // 8. [DELETE] /api/khu-tro/:maKhu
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

      const existing = await KhuTroModel.getById(maKhu);
      if (!existing) {
        return errorResponse(res, 'Không tìm thấy khu trọ cần xóa!', 404);
      }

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
      logServerError('KhuTroController.deleteKhuTro', req, error);
      if (
        error &&
        (error.code === 'ER_ROW_IS_REFERENCED_2' || error.errno === 1451)
      ) {
        return errorResponse(
          res,
          'Không thể xóa khu trọ này vì đang có dữ liệu liên quan trong hệ thống!',
          400
        );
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
  updateMatKhauCua: controller.updateMatKhauCua.bind(controller),
  updateMaMoCua: controller.updateMaMoCua.bind(controller),
  deleteKhuTro: controller.deleteKhuTro.bind(controller),
};