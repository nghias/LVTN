// server/src/app/controllers/theRaVao.controller.js
const TheRaVaoService = require("../../services/theRaVao.service");

const GENERIC_SERVER_ERROR_MESSAGE =
  "Hệ thống tạm thời chưa thể xử lý yêu cầu, vui lòng thử lại sau!";
const GENERIC_IOT_ERROR_MESSAGE = "Hệ thống đang bận.";

const SYSTEM_ERROR_NAMES = new Set([
  "TypeError",
  "ReferenceError",
  "SyntaxError",
  "RangeError",
  "URIError",
  "EvalError",
]);

function logServerError(context, req, error, extra = {}) {
  console.error(
    JSON.stringify({
      level: "ERROR",
      timestamp: new Date().toISOString(),
      context,
      method: req?.method || null,
      path: req?.originalUrl || null,
      userId: req?.user?.maND || req?.user?.MaND || null,
      statusCode: error?.statusCode || error?.status || 500,
      errorName: error?.name || null,
      code: error?.code || null,
      errno: error?.errno || null,
      sqlState: error?.sqlState || null,
      message: error?.message || String(error),
      extra,
      stack: error?.stack || null,
    }),
  );
}

function isInternalSystemError(error) {
  if (!error) return true;
  if (SYSTEM_ERROR_NAMES.has(error.name)) return true;
  if (error.sql || error.sqlState || error.errno) return true;
  if (
    typeof error.code === "string" &&
    (error.code.startsWith("ER_") ||
      error.code.startsWith("ECONN") ||
      error.code.startsWith("ETIMEDOUT") ||
      error.code === "ENOTFOUND" ||
      error.code === "PROTOCOL_CONNECTION_LOST")
  ) {
    return true;
  }
  const status = Number(error.statusCode || error.status);
  return !Number.isInteger(status) || status < 400 || status >= 500;
}

function handleServiceError(res, req, context, error, extra = {}) {
  logServerError(context, req, error, extra);

  if (error && (error.code === "ER_DUP_ENTRY" || error.errno === 1062)) {
    return res.status(409).json({
      success: false,
      code: "CONFLICT_DUPLICATE",
      message: "Dữ liệu thẻ đã tồn tại trong hệ thống.",
    });
  }

  if (
    error &&
    (error.code === "ER_ROW_IS_REFERENCED_2" || error.errno === 1451)
  ) {
    return res.status(409).json({
      success: false,
      code: "CONFLICT_REFERENCED",
      message:
        "Không thể xóa thẻ do đang có dữ liệu liên kết. Vui lòng chuyển thẻ sang trạng thái Thu hồi trước khi xóa.",
    });
  }

  if (isInternalSystemError(error)) {
    return res.status(500).json({
      success: false,
      message: GENERIC_SERVER_ERROR_MESSAGE,
    });
  }

  const status = Number(error.statusCode || error.status);
  return res.status(status).json({
    success: false,
    ...(error.code ? { code: error.code } : {}),
    message: error.message || GENERIC_SERVER_ERROR_MESSAGE,
  });
}

const TheRaVaoController = {
  // === IoT ESP32 ===
  async iotQuetThe(req, res) {
    try {
      const result = await TheRaVaoService.xacThucQuetThe(req.body || {});
      return res.status(200).json(result);
    } catch (error) {
      logServerError("TheRaVaoController.iotQuetThe", req, error);
      return res.status(500).json({
        allow: false,
        reasonCode: "SERVER_ERROR",
        message: GENERIC_IOT_ERROR_MESSAGE,
      });
    }
  },

  async iotLayLenhGhi(req, res) {
    try {
      const maKhu = Number(req.query?.maKhu);
      if (!Number.isInteger(maKhu) || maKhu <= 0) {
        return res.status(400).json({
          openDoor: false,
          hasJob: false,
          message: "Thông tin cơ sở không hợp lệ.",
        });
      }
      const data = await TheRaVaoService.layLenhGhiThe(maKhu, {
        door: req.query?.door,
        curfew: req.query?.curfew,
      });
      return res.status(200).json(data);
    } catch (error) {
      logServerError("TheRaVaoController.iotLayLenhGhi", req, error);
      return res.status(500).json({
        openDoor: false,
        hasJob: false,
        message: GENERIC_IOT_ERROR_MESSAGE,
      });
    }
  },

  async iotXacNhanGhi(req, res) {
    try {
      const data = await TheRaVaoService.xacNhanGhiThe(req.body || {});
      return res
        .status(200)
        .json({ success: true, message: "Kích hoạt thẻ thành công", data });
    } catch (error) {
      return handleServiceError(
        res,
        req,
        "TheRaVaoController.iotXacNhanGhi",
        error,
      );
    }
  },

  async iotKiemTraMatKhau(req, res) {
    try {
      const result = await TheRaVaoService.xacThucMatKhau(req.body || {});
      return res.status(200).json(result);
    } catch (error) {
      logServerError("TheRaVaoController.iotKiemTraMatKhau", req, error);
      return res
        .status(500)
        .json({ allow: false, message: GENERIC_IOT_ERROR_MESSAGE });
    }
  },

  async iotCanhBaoAnNinh(req, res) {
    try {
      const data = await TheRaVaoService.ghiNhanCanhBaoAnNinh(req.body || {});
      return res.status(200).json({ success: true, data });
    } catch (error) {
      return handleServiceError(
        res,
        req,
        "TheRaVaoController.iotCanhBaoAnNinh",
        error,
      );
    }
  },

  async iotNhatKyOffline(req, res) {
    try {
      const data = await TheRaVaoService.ghiNhanNhatKyOffline(req.body || {});
      return res.status(200).json({ success: true, data });
    } catch (error) {
      return handleServiceError(
        res,
        req,
        "TheRaVaoController.iotNhatKyOffline",
        error,
      );
    }
  },

  // === Điều khiển cổng & Khóa cứng (Chủ trọ / Quản lý) ===
  async getTrangThaiCong(req, res) {
    try {
      const data = await TheRaVaoService.getTrangThaiCong(
        req.user,
        req.query || {},
      );
      return res.status(200).json({ success: true, data });
    } catch (error) {
      return handleServiceError(
        res,
        req,
        "TheRaVaoController.getTrangThaiCong",
        error,
      );
    }
  },

  async dieuKhienCong(req, res) {
    try {
      const maKhu = Number(req.params.maKhu);
      if (!Number.isInteger(maKhu) || maKhu <= 0) {
        return res.status(400).json({
          success: false,
          message: "Thông tin cơ sở không hợp lệ.",
        });
      }
      const data = await TheRaVaoService.dieuKhienCong(
        req.user,
        maKhu,
        req.body || {},
      );
      return res.status(200).json({ success: true, ...data });
    } catch (error) {
      return handleServiceError(
        res,
        req,
        "TheRaVaoController.dieuKhienCong",
        error,
        { maKhu: req.params.maKhu },
      );
    }
  },

  // === Mở cổng bằng NFC điện thoại ===
  async moCuaBangNFC(req, res) {
    try {
      const data = await TheRaVaoService.moCuaBangNFC(
        req.user,
        req.body || {},
      );
      return res.status(200).json({ success: true, ...data });
    } catch (error) {
      return handleServiceError(
        res,
        req,
        "TheRaVaoController.moCuaBangNFC",
        error,
      );
    }
  },

  // === Người thuê ===
  async getTheCuaToi(req, res) {
    try {
      const data = await TheRaVaoService.getThongTinTheCuaToi(
        req.user,
        req.query || {},
      );
      return res.status(200).json({ success: true, data });
    } catch (error) {
      return handleServiceError(
        res,
        req,
        "TheRaVaoController.getTheCuaToi",
        error,
      );
    }
  },

  async yeuCauCapLai(req, res) {
    try {
      const data = await TheRaVaoService.yeuCauCapLaiThe(
        req.user,
        req.body || {},
      );
      return res.status(200).json({
        success: true,
        message: "Đã gửi yêu cầu cấp lại thẻ và tạm khóa thẻ cũ.",
        data,
      });
    } catch (error) {
      return handleServiceError(
        res,
        req,
        "TheRaVaoController.yeuCauCapLai",
        error,
      );
    }
  },

  // === Chủ trọ & Quản lý ===
  async getLichSuRaVao(req, res) {
    try {
      const result = await TheRaVaoService.getLichSuRaVao(
        req.user,
        req.query || {},
      );
      return res.status(200).json({ success: true, ...result });
    } catch (error) {
      return handleServiceError(
        res,
        req,
        "TheRaVaoController.getLichSuRaVao",
        error,
      );
    }
  },

  async getDanhSachThe(req, res) {
    try {
      const result = await TheRaVaoService.getDanhSachThe(
        req.user,
        req.query || {},
      );
      return res.status(200).json({ success: true, ...result });
    } catch (error) {
      return handleServiceError(
        res,
        req,
        "TheRaVaoController.getDanhSachThe",
        error,
      );
    }
  },

  async getNguoiChuaCoThe(req, res) {
    try {
      const result = await TheRaVaoService.getNguoiChuaCoThe(
        req.user,
        req.query || {},
      );
      return res.status(200).json({ success: true, ...result });
    } catch (error) {
      return handleServiceError(
        res,
        req,
        "TheRaVaoController.getNguoiChuaCoThe",
        error,
      );
    }
  },

  async getChiTietThe(req, res) {
    try {
      const maThe = Number(req.params.maThe);
      if (!Number.isInteger(maThe) || maThe <= 0) {
        return res.status(400).json({
          success: false,
          message: "Thông tin thẻ ra vào không hợp lệ.",
        });
      }
      const data = await TheRaVaoService.getChiTietThe(req.user, maThe);
      return res.status(200).json({ success: true, data });
    } catch (error) {
      return handleServiceError(
        res,
        req,
        "TheRaVaoController.getChiTietThe",
        error,
        { maThe: req.params.maThe },
      );
    }
  },

  async batDauPhienGhi(req, res) {
    try {
      const data = await TheRaVaoService.batDauPhienGhi(
        req.user,
        req.body || {},
      );
      return res.status(200).json({ success: true, ...data });
    } catch (error) {
      return handleServiceError(
        res,
        req,
        "TheRaVaoController.batDauPhienGhi",
        error,
      );
    }
  },

  async getTrangThaiPhienGhi(req, res) {
    try {
      const sessionId = String(req.params.sessionId || "").trim();
      if (!sessionId) {
        return res.status(400).json({
          success: false,
          message: "Thông tin phiên ghi thẻ không hợp lệ.",
        });
      }
      const data = await TheRaVaoService.getTrangThaiPhienGhi(sessionId);
      return res.status(200).json({ success: true, data });
    } catch (error) {
      return handleServiceError(
        res,
        req,
        "TheRaVaoController.getTrangThaiPhienGhi",
        error,
      );
    }
  },

  async huyPhienGhi(req, res) {
    try {
      const sessionId = String(req.params.sessionId || "").trim();
      if (!sessionId) {
        return res.status(400).json({
          success: false,
          message: "Thông tin phiên ghi thẻ không hợp lệ.",
        });
      }
      const data = await TheRaVaoService.huyPhienGhi(sessionId);
      return res.status(200).json({ success: true, data });
    } catch (error) {
      return handleServiceError(
        res,
        req,
        "TheRaVaoController.huyPhienGhi",
        error,
      );
    }
  },

  async khoaThe(req, res) {
    try {
      const maThe = Number(req.params.maThe);
      if (!Number.isInteger(maThe) || maThe <= 0) {
        return res.status(400).json({
          success: false,
          message: "Thông tin thẻ ra vào không hợp lệ.",
        });
      }
      const data = await TheRaVaoService.khoaThe(
        req.user,
        maThe,
        req.body?.lyDo,
      );
      return res
        .status(200)
        .json({ success: true, message: "Đã khóa thẻ thành công!", data });
    } catch (error) {
      return handleServiceError(
        res,
        req,
        "TheRaVaoController.khoaThe",
        error,
        { maThe: req.params.maThe },
      );
    }
  },

  async thuHoiThe(req, res) {
    try {
      const maThe = Number(req.params.maThe);
      if (!Number.isInteger(maThe) || maThe <= 0) {
        return res.status(400).json({
          success: false,
          message: "Thông tin thẻ ra vào không hợp lệ.",
        });
      }
      const data = await TheRaVaoService.thuHoiThe(
        req.user,
        maThe,
        req.body?.lyDo,
      );
      return res
        .status(200)
        .json({ success: true, message: "Đã thu hồi thẻ thành công!", data });
    } catch (error) {
      return handleServiceError(
        res,
        req,
        "TheRaVaoController.thuHoiThe",
        error,
        { maThe: req.params.maThe },
      );
    }
  },

  async moKhoaThe(req, res) {
    try {
      const maThe = Number(req.params.maThe);
      if (!Number.isInteger(maThe) || maThe <= 0) {
        return res.status(400).json({
          success: false,
          message: "Thông tin thẻ ra vào không hợp lệ.",
        });
      }
      const data = await TheRaVaoService.moKhoaThe(
        req.user,
        maThe,
        req.body?.lyDo,
      );
      return res
        .status(200)
        .json({ success: true, message: "Đã mở khóa thẻ thành công!", data });
    } catch (error) {
      return handleServiceError(
        res,
        req,
        "TheRaVaoController.moKhoaThe",
        error,
        { maThe: req.params.maThe },
      );
    }
  },

  async capNhatTrangThaiThe(req, res) {
    try {
      const maThe = Number(req.params.maThe);
      if (!Number.isInteger(maThe) || maThe <= 0) {
        return res.status(400).json({
          success: false,
          message: "Thông tin thẻ ra vào không hợp lệ.",
        });
      }
      const data = await TheRaVaoService.capNhatTrangThaiThe(
        req.user,
        maThe,
        req.body || {},
      );
      return res.status(200).json({
        success: true,
        message: "Đã cập nhật trạng thái thẻ thành công!",
        data,
      });
    } catch (error) {
      return handleServiceError(
        res,
        req,
        "TheRaVaoController.capNhatTrangThaiThe",
        error,
        { maThe: req.params.maThe },
      );
    }
  },

  async xoaThe(req, res) {
    try {
      const maThe = Number(req.params.maThe);
      if (!Number.isInteger(maThe) || maThe <= 0) {
        return res.status(400).json({
          success: false,
          message: "Thông tin thẻ ra vào không hợp lệ.",
        });
      }
      const data = await TheRaVaoService.xoaThe(req.user, maThe);
      return res.status(200).json({
        success: true,
        message: "Đã xóa thẻ khỏi cơ sở dữ liệu thành công!",
        data,
      });
    } catch (error) {
      return handleServiceError(
        res,
        req,
        "TheRaVaoController.xoaThe",
        error,
        { maThe: req.params.maThe },
      );
    }
  },

  async getCanhBaoAnNinh(req, res) {
    try {
      const data = await TheRaVaoService.getCanhBaoAnNinh(
        req.user,
        req.query || {},
      );
      return res.status(200).json({ success: true, data });
    } catch (error) {
      return handleServiceError(
        res,
        req,
        "TheRaVaoController.getCanhBaoAnNinh",
        error,
      );
    }
  },

  async anCanhBaoAnNinh(req, res) {
    try {
      const alertId = Number(req.params.alertId);
      if (!Number.isInteger(alertId) || alertId <= 0) {
        return res.status(400).json({
          success: false,
          message: "Thông tin cảnh báo không hợp lệ.",
        });
      }
      const data = await TheRaVaoService.anCanhBaoAnNinh(req.user, alertId);
      return res.status(200).json({ success: true, data });
    } catch (error) {
      return handleServiceError(
        res,
        req,
        "TheRaVaoController.anCanhBaoAnNinh",
        error,
        { alertId: req.params.alertId },
      );
    }
  },
};

module.exports = TheRaVaoController;