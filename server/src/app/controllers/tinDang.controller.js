// src/controllers/tinDang.controller.js
const TinDangModel = require('../models/tinDang.model');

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

const TinDangController = {
  // GET /tin-dang/public (Lấy tất cả phòng kèm trạng thái, ảnh, tiện ích cho Trang chủ)
  async getPublicList(req, res) {
    try {
      const phongList = await TinDangModel.getPublicRooms();
      return res.status(200).json({
        success: true,
        data: {
          phongList,
          tinDangList: phongList,
        },
      });
    } catch (error) {
      logServerError('TinDangController.getPublicList', req, error);
      return res.status(500).json({
        success: false,
        message: GENERIC_SERVER_ERROR_MESSAGE,
      });
    }
  },

  // GET /tin-dang/public/:maPhong (hoặc :maTin - Xem chi tiết 1 phòng)
  async getPublicDetail(req, res) {
    try {
      const rawId = req.params.maPhong || req.params.maTin;
      const roomId = Number(rawId);

      if (!Number.isInteger(roomId) || roomId <= 0) {
        return res.status(400).json({
          success: false,
          message: 'Thông tin phòng trọ không hợp lệ.',
        });
      }

      const phong = await TinDangModel.getPublicRoomById(roomId);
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
          tinDang: phong,
        },
      });
    } catch (error) {
      logServerError('TinDangController.getPublicDetail', req, error, {
        rawId: req.params.maPhong || req.params.maTin,
      });
      return res.status(500).json({
        success: false,
        message: GENERIC_SERVER_ERROR_MESSAGE,
      });
    }
  },
};

module.exports = TinDangController;