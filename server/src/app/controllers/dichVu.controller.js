// server/src/app/controllers/dichVu.controller.js
const PhiDichVuModel = require('../models/phiDichVu.model');
const ChiTietPhiDichVuModel = require('../models/chiTietPhiDichVu.model');

const GENERIC_SERVER_ERROR_MESSAGE =
  'Hệ thống tạm thời chưa thể xử lý yêu cầu, vui lòng thử lại sau!';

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
      logServerError('DichVuController.getDanhSachDichVu', req, error);
      return res.status(500).json({
        success: false,
        message: GENERIC_SERVER_ERROR_MESSAGE,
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
          message: 'Thông tin phí dịch vụ không hợp lệ.',
        });
      }

      const dichVu = await PhiDichVuModel.getById(maDV);
      if (!dichVu) {
        return res.status(404).json({
          success: false,
          message: 'Không tìm thấy phí dịch vụ này.',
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
      logServerError('DichVuController.getChiTietDichVu', req, error);
      return res.status(500).json({
        success: false,
        message: GENERIC_SERVER_ERROR_MESSAGE,
      });
    }
  },

  // 3. [POST] /api/dich-vu
  themDichVu: async (req, res) => {
    try {
      const { TenDV, DonGia, DonViTinh, MoTa } = req.body || {};

      if (!TenDV || !String(TenDV).trim()) {
        return res.status(400).json({
          success: false,
          message: 'Vui lòng nhập tên phí dịch vụ.',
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
          message: 'Đơn giá dịch vụ phải là số không âm hợp lệ.',
        });
      }

      if (!DonViTinh || !String(DonViTinh).trim()) {
        return res.status(400).json({
          success: false,
          message:
            'Vui lòng nhập đơn vị tính (VD: Tháng, Xe/Tháng, Người/Tháng...).',
        });
      }

      const existed = await PhiDichVuModel.getByName(TenDV);
      if (existed) {
        return res.status(400).json({
          success: false,
          message: `Phí dịch vụ "${String(TenDV).trim()}" đã tồn tại trong hệ thống.`,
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
      logServerError('DichVuController.themDichVu', req, error);
      if (error && (error.code === 'ER_DUP_ENTRY' || error.errno === 1062)) {
        return res.status(400).json({
          success: false,
          message: 'Phí dịch vụ này đã tồn tại trong hệ thống.',
        });
      }
      return res.status(500).json({
        success: false,
        message: GENERIC_SERVER_ERROR_MESSAGE,
      });
    }
  },

  // 4. [PUT] /api/dich-vu/:maDV
  suaDichVu: async (req, res) => {
    try {
      const maDV = Number(req.params.maDV);
      const { TenDV, DonGia, DonViTinh, MoTa } = req.body || {};

      if (!Number.isInteger(maDV) || maDV <= 0) {
        return res.status(400).json({
          success: false,
          message: 'Thông tin phí dịch vụ không hợp lệ.',
        });
      }

      if (!TenDV || !String(TenDV).trim()) {
        return res.status(400).json({
          success: false,
          message: 'Vui lòng nhập tên phí dịch vụ.',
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
          message: 'Đơn giá dịch vụ phải là số không âm hợp lệ.',
        });
      }

      if (!DonViTinh || !String(DonViTinh).trim()) {
        return res.status(400).json({
          success: false,
          message: 'Vui lòng nhập đơn vị tính.',
        });
      }

      const currentDV = await PhiDichVuModel.getById(maDV);
      if (!currentDV) {
        return res.status(404).json({
          success: false,
          message: 'Không tìm thấy phí dịch vụ cần sửa.',
        });
      }

      const duplicate = await PhiDichVuModel.getByName(TenDV, maDV);
      if (duplicate) {
        return res.status(400).json({
          success: false,
          message: `Tên phí dịch vụ "${String(TenDV).trim()}" đã tồn tại trong hệ thống.`,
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
      logServerError('DichVuController.suaDichVu', req, error);
      if (error && (error.code === 'ER_DUP_ENTRY' || error.errno === 1062)) {
        return res.status(400).json({
          success: false,
          message: 'Tên phí dịch vụ này đã tồn tại trong hệ thống.',
        });
      }
      return res.status(500).json({
        success: false,
        message: GENERIC_SERVER_ERROR_MESSAGE,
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
          message: 'Thông tin phí dịch vụ không hợp lệ.',
        });
      }

      const currentDV = await PhiDichVuModel.getById(maDV);
      if (!currentDV) {
        return res.status(404).json({
          success: false,
          message: 'Không tìm thấy phí dịch vụ cần xóa.',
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
      logServerError('DichVuController.xoaDichVu', req, error);
      if (
        error &&
        (error.code === 'ER_ROW_IS_REFERENCED_2' || error.errno === 1451)
      ) {
        return res.status(400).json({
          success: false,
          message:
            'Không thể xóa! Phí dịch vụ này đang được sử dụng trong dữ liệu hợp đồng.',
        });
      }
      return res.status(500).json({
        success: false,
        message: GENERIC_SERVER_ERROR_MESSAGE,
      });
    }
  },
};

module.exports = DichVuController;