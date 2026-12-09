// server/src/app/controllers/thongBao.controller.js
const ThongBaoService = require("../../services/thongBao.service");
const {
  emitThongBaoMoi,
  emitPhanHoiMoi,
  emitXoaThongBao,
} = require("../../services/socket.service");

const MA_LTB_DAT_COC = 6;

const GENERIC_SERVER_ERROR_MESSAGE =
  "Hệ thống tạm thời chưa thể xử lý yêu cầu, vui lòng thử lại sau!";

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
      message: "Dữ liệu đã tồn tại trong hệ thống.",
    });
  }

  if (
    error &&
    (error.code === "ER_ROW_IS_REFERENCED_2" || error.errno === 1451)
  ) {
    return res.status(409).json({
      success: false,
      code: "CONFLICT_REFERENCED",
      message: "Không thể xóa vì bản ghi đang có dữ liệu liên quan.",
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

// Chuẩn hóa người gửi cho thông báo đặt cọc tự động (tránh hiện tên Chủ trọ do mượn NDGui = 1)
const normalizeNotificationSender = (item) => {
  if (!item || typeof item !== "object") return item;

  const isDepositNoti =
    Number(item.MaLTB) === MA_LTB_DAT_COC ||
    String(item.TenLTB || "")
      .toLowerCase()
      .includes("đặt cọc");

  if (!isDepositNoti) return item;

  return {
    ...item,
    TenNguoiGui: "Hệ thống Đặt cọc",
    QuyenNguoiGui: "HeThong",
  };
};

const ThongBaoController = {
  // =========================================================
  // A. QUẢN LÝ LOẠI THÔNG BÁO (LoaiThongBao)
  // =========================================================

  // GET /api/thong-bao/loai?onlyActive=true
  async getLoaiThongBaoList(req, res) {
    try {
      const onlyActive = String(req.query?.onlyActive || "") === "true";
      const data = await ThongBaoService.getLoaiThongBaoList({ onlyActive });
      return res.status(200).json({ success: true, data });
    } catch (error) {
      return handleServiceError(
        res,
        req,
        "ThongBaoController.getLoaiThongBaoList",
        error,
      );
    }
  },

  // POST /api/thong-bao/loai
  async taoLoaiThongBao(req, res) {
    try {
      const data = await ThongBaoService.createLoaiThongBao(
        req.user,
        req.body || {},
      );
      return res.status(201).json({
        success: true,
        message: "Đã thêm loại thông báo mới thành công.",
        data,
      });
    } catch (error) {
      return handleServiceError(
        res,
        req,
        "ThongBaoController.taoLoaiThongBao",
        error,
      );
    }
  },

  // PUT /api/thong-bao/loai/:maLTB
  async suaLoaiThongBao(req, res) {
    try {
      const maLTB = Number(req.params.maLTB);
      if (!Number.isInteger(maLTB) || maLTB <= 0) {
        return res.status(400).json({
          success: false,
          message: "Thông tin loại thông báo không hợp lệ.",
        });
      }

      const data = await ThongBaoService.updateLoaiThongBao(
        req.user,
        maLTB,
        req.body || {},
      );
      return res.status(200).json({
        success: true,
        message: "Đã cập nhật loại thông báo thành công.",
        data,
      });
    } catch (error) {
      return handleServiceError(
        res,
        req,
        "ThongBaoController.suaLoaiThongBao",
        error,
        { maLTB: req.params.maLTB },
      );
    }
  },

  // PATCH /api/thong-bao/loai/:maLTB/trang-thai
  async capNhatTrangThaiLoaiThongBao(req, res) {
    try {
      const maLTB = Number(req.params.maLTB);
      if (!Number.isInteger(maLTB) || maLTB <= 0) {
        return res.status(400).json({
          success: false,
          message: "Thông tin loại thông báo không hợp lệ.",
        });
      }

      const trangThai = req.body?.trangThai ?? req.body?.TrangThai;
      const data = await ThongBaoService.updateTrangThaiLoaiThongBao(
        req.user,
        maLTB,
        trangThai,
      );
      return res.status(200).json({
        success: true,
        message:
          trangThai === "NgungHoatDong"
            ? "Đã chuyển loại thông báo sang Ngưng hoạt động."
            : "Đã kích hoạt lại loại thông báo.",
        data,
      });
    } catch (error) {
      return handleServiceError(
        res,
        req,
        "ThongBaoController.capNhatTrangThaiLoaiThongBao",
        error,
        { maLTB: req.params.maLTB },
      );
    }
  },

  // DELETE /api/thong-bao/loai/:maLTB (Safe Delete -> 409 Conflict nếu đang có ThongBao dùng)
  async xoaLoaiThongBao(req, res) {
    try {
      const maLTB = Number(req.params.maLTB);
      if (!Number.isInteger(maLTB) || maLTB <= 0) {
        return res.status(400).json({
          success: false,
          message: "Thông tin loại thông báo không hợp lệ.",
        });
      }

      const data = await ThongBaoService.deleteLoaiThongBao(req.user, maLTB);
      return res.status(200).json({
        success: true,
        message: "Đã xóa loại thông báo thành công.",
        data,
      });
    } catch (error) {
      return handleServiceError(
        res,
        req,
        "ThongBaoController.xoaLoaiThongBao",
        error,
        { maLTB: req.params.maLTB },
      );
    }
  },

  // =========================================================
  // B. QUẢN LÝ THÔNG BÁO & NHẬN THÔNG BÁO (ThongBao, NhanThongBao)
  // =========================================================

  // GET /api/thong-bao/metadata
  async getMetadata(req, res) {
    try {
      const data = await ThongBaoService.getMetadata(req.user);
      return res.status(200).json({ success: true, data });
    } catch (error) {
      return handleServiceError(
        res,
        req,
        "ThongBaoController.getMetadata",
        error,
      );
    }
  },

  // GET /api/thong-bao?keyword=...&maLTB=...&tab=da_gui
  async getDanhSach(req, res) {
    try {
      const data = await ThongBaoService.searchThongBao(
        req.user,
        req.query || {},
      );
      const normalized = Array.isArray(data)
        ? data.map(normalizeNotificationSender)
        : data;
      return res.status(200).json({ success: true, data: normalized });
    } catch (error) {
      return handleServiceError(
        res,
        req,
        "ThongBaoController.getDanhSach",
        error,
      );
    }
  },

  // GET /api/thong-bao/cua-toi
  async getThongBaoCuaToi(req, res) {
    try {
      const data = await ThongBaoService.getThongBaoCuaToi(
        req.user,
        req.query || {},
      );
      const normalized =
        data && Array.isArray(data.items)
          ? {
              ...data,
              items: data.items.map(normalizeNotificationSender),
            }
          : data;
      return res.status(200).json({ success: true, data: normalized });
    } catch (error) {
      return handleServiceError(
        res,
        req,
        "ThongBaoController.getThongBaoCuaToi",
        error,
      );
    }
  },

  // POST /api/thong-bao/phan-anh (Dành cho Khách thuê gửi báo cáo sự cố / phản ánh)
  async taoPhanAnhKhachThue(req, res) {
    try {
      const { thongBao, dsNguoiNhan } =
        await ThongBaoService.createPhanAnhKhachThue(req.user, req.body || {});

      emitThongBaoMoi(dsNguoiNhan, thongBao);

      return res.status(201).json({
        success: true,
        message: "Đã gửi phản ánh / báo cáo sự cố tới Ban quản lý!",
        data: thongBao,
      });
    } catch (error) {
      return handleServiceError(
        res,
        req,
        "ThongBaoController.taoPhanAnhKhachThue",
        error,
      );
    }
  },

  // GET /api/thong-bao/:maTB/chi-tiet
  async getChiTiet(req, res) {
    try {
      const maTB = Number(req.params.maTB);
      if (!Number.isInteger(maTB) || maTB <= 0) {
        return res.status(400).json({
          success: false,
          message: "Thông tin thông báo không hợp lệ.",
        });
      }

      const data = await ThongBaoService.getChiTietThongBao(req.user, maTB);
      const normalized = normalizeNotificationSender(data);
      return res.status(200).json({ success: true, data: normalized });
    } catch (error) {
      return handleServiceError(
        res,
        req,
        "ThongBaoController.getChiTiet",
        error,
        { maTB: req.params.maTB },
      );
    }
  },

  // POST /api/thong-bao
  async taoThongBao(req, res) {
    try {
      const { thongBao, dsNguoiNhan } = await ThongBaoService.createThongBao(
        req.user,
        req.body || {},
      );

      emitThongBaoMoi(dsNguoiNhan, thongBao);

      return res.status(201).json({
        success: true,
        message: `Đã phát thông báo thành công tới ${dsNguoiNhan.length} người nhận.`,
        data: thongBao,
      });
    } catch (error) {
      return handleServiceError(
        res,
        req,
        "ThongBaoController.taoThongBao",
        error,
      );
    }
  },

  // POST /api/thong-bao/:maTB/tra-loi
  async traLoiThongBao(req, res) {
    try {
      const maTB = Number(req.params.maTB);
      if (!Number.isInteger(maTB) || maTB <= 0) {
        return res.status(400).json({
          success: false,
          message: "Thông tin thông báo không hợp lệ.",
        });
      }

      const { phanHoi, rootMaTB, dsNguoiNhan } =
        await ThongBaoService.replyThongBao(req.user, maTB, req.body || {});

      emitPhanHoiMoi(dsNguoiNhan, { rootMaTB, phanHoi });

      return res.status(201).json({
        success: true,
        message: "Đã gửi phản hồi thành công.",
        data: phanHoi,
      });
    } catch (error) {
      return handleServiceError(
        res,
        req,
        "ThongBaoController.traLoiThongBao",
        error,
        { maTB: req.params.maTB },
      );
    }
  },

  // PATCH /api/thong-bao/:maTB/da-doc
  async danhDauDaDoc(req, res) {
    try {
      const maTB = Number(req.params.maTB);
      if (!Number.isInteger(maTB) || maTB <= 0) {
        return res.status(400).json({
          success: false,
          message: "Thông tin thông báo không hợp lệ.",
        });
      }

      const data = await ThongBaoService.markAsRead(req.user, maTB);
      return res.status(200).json({ success: true, data });
    } catch (error) {
      return handleServiceError(
        res,
        req,
        "ThongBaoController.danhDauDaDoc",
        error,
        { maTB: req.params.maTB },
      );
    }
  },

  // PATCH /api/thong-bao/da-doc-tat-ca
  async danhDauDaDocTatCa(req, res) {
    try {
      const data = await ThongBaoService.markAllAsRead(req.user);
      return res.status(200).json({
        success: true,
        message: "Đã đánh dấu đọc tất cả thông báo.",
        data,
      });
    } catch (error) {
      return handleServiceError(
        res,
        req,
        "ThongBaoController.danhDauDaDocTatCa",
        error,
      );
    }
  },

  // DELETE /api/thong-bao/:maTB (Safe Delete -> 409 Conflict nếu thông báo gốc còn phản hồi con)
  async xoaThongBao(req, res) {
    try {
      const maTB = Number(req.params.maTB);
      if (!Number.isInteger(maTB) || maTB <= 0) {
        return res.status(400).json({
          success: false,
          message: "Thông tin thông báo không hợp lệ.",
        });
      }

      const result = await ThongBaoService.deleteThongBao(req.user, maTB);

      emitXoaThongBao(result.MaTB);

      return res.status(200).json({
        success: true,
        message: "Đã xóa thông báo thành công.",
        data: result,
      });
    } catch (error) {
      return handleServiceError(
        res,
        req,
        "ThongBaoController.xoaThongBao",
        error,
        { maTB: req.params.maTB },
      );
    }
  },

  // DELETE /api/thong-bao/:maTB/nguoi-nhan/:ndNhan (Safe Delete -> 409 Conflict chống thông báo mồ côi)
  async xoaNguoiNhanThongBao(req, res) {
    try {
      const maTB = Number(req.params.maTB);
      const ndNhan = Number(req.params.ndNhan);
      if (
        !Number.isInteger(maTB) ||
        maTB <= 0 ||
        !Number.isInteger(ndNhan) ||
        ndNhan <= 0
      ) {
        return res.status(400).json({
          success: false,
          message: "Thông tin thông báo hoặc người nhận không hợp lệ.",
        });
      }

      const data = await ThongBaoService.deleteNguoiNhanThongBao(
        req.user,
        maTB,
        ndNhan,
      );
      return res.status(200).json({
        success: true,
        message: "Đã gỡ người nhận khỏi thông báo.",
        data,
      });
    } catch (error) {
      return handleServiceError(
        res,
        req,
        "ThongBaoController.xoaNguoiNhanThongBao",
        error,
        { maTB: req.params.maTB, ndNhan: req.params.ndNhan },
      );
    }
  },
};

module.exports = ThongBaoController;