// server/src/services/thongBao.service.js
const ThongBaoModel = require("../app/models/thongBao.model");
const LoaiThongBaoModel = require("../app/models/loaiThongBao.model");

const createError = (message, statusCode = 400, code = null) => {
  const err = new Error(message);
  err.statusCode = statusCode;
  if (code) err.code = code;
  return err;
};

const ThongBaoService = {
  // Xác định quyền hạn & khu trọ được phép thao tác của người dùng
  async resolveUserPermission(user) {
    const maND = Number(user?.maND ?? user?.MaND);
    const quyen = user?.quyen ?? user?.Quyen ?? "";

    if (!maND) {
      throw createError("Không xác định được người dùng đăng nhập.", 401);
    }

    const isSupremeLandlord = quyen === "ChuTro" || quyen === "Admin";

    const khuTroList = isSupremeLandlord
      ? await ThongBaoModel.getAllKhuTro()
      : await ThongBaoModel.getKhuTroByManager(maND);

    const allowedKhuIds = khuTroList.map((k) => Number(k.MaKhu));

    return {
      maND,
      quyen,
      isSupremeLandlord,
      vaiTroHienThi: isSupremeLandlord ? "CHU_TRO_TONG" : "QUAN_LY_KHU",
      khuTroList,
      allowedKhuIds,
    };
  },

  // =========================================================
  // A. QUẢN LÝ LOẠI THÔNG BÁO (LoaiThongBao)
  // =========================================================
  async getLoaiThongBaoList({ onlyActive = false } = {}) {
    return LoaiThongBaoModel.getAll({ onlyActive });
  },

  async createLoaiThongBao(user, body = {}) {
    const perm = await this.resolveUserPermission(user);
    if (!perm.isSupremeLandlord) {
      throw createError("Chỉ Chủ trọ mới có quyền thêm loại thông báo.", 403);
    }

    const tenLTB = String(body.tenLTB ?? body.TenLTB ?? "").trim();
    const moTa = String(body.moTa ?? body.MoTa ?? "").trim();
    const trangThai = body.trangThai ?? body.TrangThai ?? "HoatDong";

    if (!tenLTB) {
      throw createError("Vui lòng nhập tên loại thông báo.", 400);
    }
    if (tenLTB.length > 100) {
      throw createError("Tên loại thông báo không được vượt quá 100 ký tự.", 400);
    }

    const dup = await LoaiThongBaoModel.findByTen(tenLTB);
    if (dup) {
      throw createError(
        `Loại thông báo "${tenLTB}" đã tồn tại trong hệ thống.`,
        409,
        "CONFLICT_DUPLICATE_NAME",
      );
    }

    const maLTB = await LoaiThongBaoModel.create({
      tenLTB,
      moTa: moTa || null,
      trangThai,
    });
    return LoaiThongBaoModel.getById(maLTB);
  },

  async updateLoaiThongBao(user, maLTB, body = {}) {
    const perm = await this.resolveUserPermission(user);
    if (!perm.isSupremeLandlord) {
      throw createError("Chỉ Chủ trọ mới có quyền sửa loại thông báo.", 403);
    }

    const existing = await LoaiThongBaoModel.getById(maLTB);
    if (!existing) {
      throw createError("Không tìm thấy loại thông báo cần cập nhật.", 404);
    }

    const tenLTB =
      body.tenLTB !== undefined || body.TenLTB !== undefined
        ? String(body.tenLTB ?? body.TenLTB ?? "").trim()
        : undefined;

    if (tenLTB !== undefined) {
      if (!tenLTB) {
        throw createError("Tên loại thông báo không được để trống.", 400);
      }
      if (tenLTB.length > 100) {
        throw createError(
          "Tên loại thông báo không được vượt quá 100 ký tự.",
          400,
        );
      }
      const dup = await LoaiThongBaoModel.findByTen(tenLTB, maLTB);
      if (dup) {
        throw createError(
          `Loại thông báo "${tenLTB}" đã tồn tại trong hệ thống.`,
          409,
          "CONFLICT_DUPLICATE_NAME",
        );
      }
    }

    const moTa =
      body.moTa !== undefined || body.MoTa !== undefined
        ? body.moTa ?? body.MoTa
        : undefined;
    const trangThai =
      body.trangThai !== undefined || body.TrangThai !== undefined
        ? body.trangThai ?? body.TrangThai
        : undefined;

    if (
      trangThai !== undefined &&
      !["HoatDong", "NgungHoatDong"].includes(trangThai)
    ) {
      throw createError("Trạng thái loại thông báo không hợp lệ.", 400);
    }

    await LoaiThongBaoModel.update(maLTB, { tenLTB, moTa, trangThai });
    return LoaiThongBaoModel.getById(maLTB);
  },

  async updateTrangThaiLoaiThongBao(user, maLTB, trangThai) {
    const perm = await this.resolveUserPermission(user);
    if (!perm.isSupremeLandlord) {
      throw createError(
        "Chỉ Chủ trọ mới có quyền đổi trạng thái loại thông báo.",
        403,
      );
    }

    if (!["HoatDong", "NgungHoatDong"].includes(trangThai)) {
      throw createError("Trạng thái loại thông báo không hợp lệ.", 400);
    }

    const existing = await LoaiThongBaoModel.getById(maLTB);
    if (!existing) {
      throw createError("Không tìm thấy loại thông báo.", 404);
    }

    await LoaiThongBaoModel.updateStatus(maLTB, trangThai);
    return LoaiThongBaoModel.getById(maLTB);
  },

  // Safe Referential-Check Delete -> 409 Conflict (chặn xóa nếu có ThongBao dùng)
  async deleteLoaiThongBao(user, maLTB) {
    const perm = await this.resolveUserPermission(user);
    if (!perm.isSupremeLandlord) {
      throw createError("Chỉ Chủ trọ mới có quyền xóa loại thông báo.", 403);
    }

    const delResult = await LoaiThongBaoModel.deleteSafe(maLTB);
    if (!delResult.deleted) {
      throw createError(
        delResult.message || "Không thể xóa loại thông báo.",
        delResult.statusCode || 409,
        delResult.code,
      );
    }

    return { MaLTB: Number(maLTB), deleted: true };
  },

  // =========================================================
  // B. QUẢN LÝ THÔNG BÁO & NHẬN THÔNG BÁO (ThongBao, NhanThongBao)
  // =========================================================
  async getMetadata(user) {
    const perm = await this.resolveUserPermission(user);

    const [loaiThongBaoList, allLoaiThongBaoList, phongList, nguoiNhanList] =
      await Promise.all([
        ThongBaoModel.getLoaiThongBao({ includeInactive: false }),
        LoaiThongBaoModel.getAll({ onlyActive: false }),
        ThongBaoModel.getPhongByKhuIds(perm.allowedKhuIds),
        ThongBaoModel.getSelectableRecipients({
          isSupremeLandlord: perm.isSupremeLandlord,
          allowedKhuIds: perm.allowedKhuIds,
          excludeMaND: perm.maND,
        }),
      ]);

    return {
      vaiTroHienThi: perm.vaiTroHienThi,
      isSupremeLandlord: perm.isSupremeLandlord,
      khuTroList: perm.khuTroList,
      phongList,
      loaiThongBaoList,
      allLoaiThongBaoList,
      nguoiNhanList,
    };
  },

  async createThongBao(user, payload) {
    const perm = await this.resolveUserPermission(user);
    const {
      maLTB,
      tieuDe,
      noiDung,
      phamVi,
      maKhu,
      maPhong,
      nguoiNhanIds,
    } = payload || {};

    if (!maLTB || !tieuDe?.trim() || !noiDung?.trim()) {
      throw createError(
        "Vui lòng nhập đầy đủ loại thông báo, tiêu đề và nội dung.",
      );
    }

    let dsNguoiNhan = [];

    switch (phamVi) {
      case "TOAN_HE_THONG": {
        if (!perm.isSupremeLandlord) {
          throw createError(
            "Chỉ Chủ trọ mới có quyền phát thông báo toàn hệ thống.",
            403,
          );
        }
        dsNguoiNhan = await ThongBaoModel.getAllSystemRecipientIds(perm.maND);
        break;
      }

      case "TAT_CA_QUAN_LY": {
        if (!perm.isSupremeLandlord) {
          throw createError(
            "Chỉ Chủ trọ mới có quyền gửi thông báo cho tất cả Quản lý.",
            403,
          );
        }
        dsNguoiNhan = await ThongBaoModel.getAllManagerIds(perm.maND);
        break;
      }

      case "THEO_KHU": {
        const targetKhuIds = maKhu ? [Number(maKhu)] : perm.allowedKhuIds;

        const isAllowed = targetKhuIds.every((id) =>
          perm.allowedKhuIds.includes(id),
        );
        if (!isAllowed || targetKhuIds.length === 0) {
          throw createError(
            "Bạn không có quyền gửi thông báo cho khu trọ này.",
            403,
          );
        }

        dsNguoiNhan = await ThongBaoModel.getTenantIdsByKhu(
          targetKhuIds,
          perm.maND,
        );
        break;
      }

      case "THEO_PHONG": {
        if (!maPhong) {
          throw createError("Vui lòng chọn phòng nhận thông báo.");
        }
        dsNguoiNhan = await ThongBaoModel.getTenantIdsByPhong(
          Number(maPhong),
          perm.allowedKhuIds,
          perm.maND,
        );
        break;
      }

      case "MOT_NGUOI":
      case "NHIEU_NGUOI": {
        const rawIds = Array.isArray(nguoiNhanIds) ? nguoiNhanIds : [];
        if (phamVi === "MOT_NGUOI" && rawIds.length !== 1) {
          throw createError("Vui lòng chọn đúng 1 người nhận thông báo.");
        }
        if (rawIds.length === 0) {
          throw createError("Vui lòng chọn ít nhất 1 người nhận thông báo.");
        }

        dsNguoiNhan = await ThongBaoModel.filterValidRecipientIds({
          targetIds: rawIds,
          isSupremeLandlord: perm.isSupremeLandlord,
          allowedKhuIds: perm.allowedKhuIds,
          excludeMaND: perm.maND,
        });
        break;
      }

      default:
        throw createError("Phạm vi nhận thông báo không hợp lệ.");
    }

    if (!dsNguoiNhan || dsNguoiNhan.length === 0) {
      throw createError(
        "Không tìm thấy người nhận hợp lệ trong phạm vi đã chọn.",
      );
    }

    const thongBao = await ThongBaoModel.createThongBao({
      ndGui: perm.maND,
      maLTB: Number(maLTB),
      tieuDe: tieuDe.trim(),
      noiDung: noiDung.trim(),
      maTBGoc: null,
      dsNguoiNhan,
    });

    return { thongBao, dsNguoiNhan };
  },

  async searchThongBao(user, query = {}) {
    const perm = await this.resolveUserPermission(user);
    return ThongBaoModel.searchThongBao({
      maND: perm.maND,
      isSupremeLandlord: perm.isSupremeLandlord,
      keyword: query.keyword || "",
      maLTB: query.maLTB || "",
      tab: query.tab || "da_gui",
    });
  },

  async getThongBaoCuaToi(user, query = {}) {
    const maND = Number(user?.maND ?? user?.MaND);
    if (!maND) {
      throw createError("Chưa đăng nhập.", 401);
    }

    const [data, loaiThongBaoList, roomData] = await Promise.all([
      ThongBaoModel.getThongBaoCuaToi(maND, {
        limit: query.limit,
        keyword: query.keyword,
        maLTB: query.maLTB,
        trangThai: query.trangThai,
        tab: query.tab,
      }),
      ThongBaoModel.getLoaiThongBao({ includeInactive: false }),
      ThongBaoModel.getThongTinPhongVaNguoiNhanCuaKhach(maND),
    ]);

    return {
      ...data,
      loaiThongBaoList,
      thongTinPhong: roomData.thongTinPhong,
    };
  },

  async createPhanAnhKhachThue(user, body = {}) {
    const maND = Number(user?.maND ?? user?.MaND);
    if (!maND) {
      throw createError("Chưa đăng nhập.", 401);
    }

    const { maLTB, tieuDe, noiDung } = body;
    if (!tieuDe?.trim() || !noiDung?.trim()) {
      throw createError("Vui lòng nhập đầy đủ tiêu đề và nội dung phản ánh.");
    }

    const { thongTinPhong, recipients } =
      await ThongBaoModel.getThongTinPhongVaNguoiNhanCuaKhach(maND);

    if (!recipients || recipients.length === 0) {
      throw createError(
        "Không tìm thấy Ban quản lý để nhận phản ánh lúc này.",
      );
    }

    const prefixRoom = thongTinPhong?.TenPhong
      ? `[${thongTinPhong.TenPhong} - ${thongTinPhong.TenKhu}] `
      : "";
    const finalTitle = tieuDe.trim().startsWith("[")
      ? tieuDe.trim()
      : `${prefixRoom}${tieuDe.trim()}`;

    const thongBao = await ThongBaoModel.createThongBao({
      ndGui: maND,
      maLTB: Number(maLTB) || 1,
      tieuDe: finalTitle,
      noiDung: noiDung.trim(),
      maTBGoc: null,
      dsNguoiNhan: recipients,
    });

    return {
      thongBao,
      dsNguoiNhan: recipients,
    };
  },

  async getChiTietThongBao(user, maTB) {
    const maND = Number(user?.maND ?? user?.MaND);
    if (!maND || !maTB) {
      throw createError("Thông tin truy vấn không hợp lệ.");
    }

    await ThongBaoModel.markAsRead(maTB, maND);
    const detail = await ThongBaoModel.getChiTietThongBao(maTB, maND);
    if (!detail) {
      throw createError("Không tìm thấy thông báo.", 404);
    }

    return detail;
  },

  async replyThongBao(user, maTB, body = {}) {
    const maND = Number(user?.maND ?? user?.MaND);
    const { noiDung } = body;

    if (!maND) {
      throw createError("Chưa đăng nhập.", 401);
    }
    if (!noiDung || !noiDung.trim()) {
      throw createError("Vui lòng nhập nội dung phản hồi.");
    }

    const target = await ThongBaoModel.getThongBaoById(maTB);
    if (!target) {
      throw createError("Thông báo không tồn tại hoặc đã bị xóa.", 404);
    }

    const rootMaTB = target.MaTBGoc || target.MaTB;
    const { root, recipients } = await ThongBaoModel.getReplyRecipients(
      rootMaTB,
      maTB,
      maND,
    );

    if (!root) {
      throw createError("Không tìm thấy thông báo gốc.", 404);
    }

    if (!recipients || recipients.length === 0) {
      throw createError(
        "Không xác định được người nhận phản hồi cho luồng thông báo này.",
        400,
      );
    }

    const replyTitle = root.TieuDe.startsWith("Re:")
      ? root.TieuDe
      : `Re: ${root.TieuDe}`;

    const phanHoi = await ThongBaoModel.createThongBao({
      ndGui: maND,
      maLTB: root.MaLTB,
      tieuDe: replyTitle,
      noiDung: noiDung.trim(),
      maTBGoc: rootMaTB,
      dsNguoiNhan: recipients,
    });

    return {
      phanHoi,
      rootMaTB,
      dsNguoiNhan: recipients,
    };
  },

  async markAsRead(user, maTB) {
    const maND = Number(user?.maND ?? user?.MaND);
    if (!maND || !maTB) {
      throw createError("Dữ liệu không hợp lệ.");
    }
    await ThongBaoModel.markAsRead(maTB, maND);
    return { MaTB: Number(maTB), TrangThai: "DaDoc" };
  },

  async markAllAsRead(user) {
    const maND = Number(user?.maND ?? user?.MaND);
    if (!maND) {
      throw createError("Chưa đăng nhập.", 401);
    }
    const updatedCount = await ThongBaoModel.markAllAsRead(maND);
    return { updatedCount };
  },

  // Safe Referential-Check Delete -> 409 Conflict (chặn xóa thông báo gốc còn phản hồi con)
  async deleteThongBao(user, maTB) {
    const perm = await this.resolveUserPermission(user);
    const target = await ThongBaoModel.getThongBaoById(maTB);

    if (!target) {
      throw createError("Thông báo không tồn tại.", 404);
    }

    if (!perm.isSupremeLandlord && Number(target.NDGui) !== perm.maND) {
      throw createError("Bạn chỉ có quyền xóa thông báo do chính mình gửi.", 403);
    }

    const delResult = await ThongBaoModel.deleteSafe(maTB);
    if (!delResult.deleted) {
      throw createError(
        delResult.message || "Không thể xóa thông báo.",
        delResult.statusCode || 409,
        delResult.code,
      );
    }

    return {
      MaTB: Number(maTB),
      MaTBGoc: target.MaTBGoc ? Number(target.MaTBGoc) : null,
    };
  },

  // Safe Referential-Check Delete trên NhanThongBao -> 409 Conflict (chống thông báo mồ côi)
  async deleteNguoiNhanThongBao(user, maTB, targetNdNhan) {
    const perm = await this.resolveUserPermission(user);
    const ndNhan = Number(targetNdNhan || perm.maND);
    if (!ndNhan) {
      throw createError("Thông tin người nhận không hợp lệ.", 400);
    }

    const tb = await ThongBaoModel.getThongBaoById(maTB);
    if (!tb) {
      throw createError("Thông báo không tồn tại.", 404);
    }

    const canRemove =
      perm.isSupremeLandlord ||
      Number(tb.NDGui) === perm.maND ||
      ndNhan === perm.maND;

    if (!canRemove) {
      throw createError(
        "Bạn không có quyền gỡ người nhận khỏi thông báo này.",
        403,
      );
    }

    const delResult = await ThongBaoModel.deleteRecipientSafe(maTB, ndNhan);
    if (!delResult.deleted) {
      throw createError(
        delResult.message || "Không thể gỡ người nhận khỏi thông báo.",
        delResult.statusCode || 409,
        delResult.code,
      );
    }

    return { MaTB: Number(maTB), NDNhan: ndNhan, deleted: true };
  },
};

module.exports = ThongBaoService;