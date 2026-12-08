// server/src/app/controllers/tienIch.controller.js
const TienIchModel = require('../models/tienIch.model');
const ChiTietTienIchModel = require('../models/chiTietTienIch.model');
const KhuTroModel = require('../models/khuTro.model');
const PhongTroModel = require('../models/phongTro.model');

const GENERIC_SERVER_ERROR_MESSAGE =
  'Hệ thống tạm thời chưa thể xử lý yêu cầu, vui lòng thử lại sau!';

function normalizeStatusQuery(raw) {
  if (raw === 'archived' || raw === 'all') return raw;
  return 'active';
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

const TienIchController = {
  // Lấy danh sách Khu trọ và Phòng trọ đang hoạt động theo quyền (Fail-closed)
  getAccessibleKhusAndRooms: async (user) => {
    const quyen = user?.quyen || user?.Quyen || '';
    const maND = Number(user?.maND || user?.MaND || 0);

    let allowedKhus = [];
    if (quyen === 'ChuTro') {
      allowedKhus = await KhuTroModel.getAll({ status: 'active' });
    } else if (quyen === 'QuanLy' && maND > 0) {
      allowedKhus = await KhuTroModel.getByMaND(maND, { status: 'active' });
    } else {
      return { allowedKhus: [], allowedRooms: [], allowedRoomIds: [] };
    }

    if (!allowedKhus || allowedKhus.length === 0) {
      return { allowedKhus: [], allowedRooms: [], allowedRoomIds: [] };
    }

    const maKhuIds = allowedKhus.map((k) => Number(k.MaKhu));
    const allowedRooms = await PhongTroModel.getByMaKhuIds(maKhuIds, {
      status: 'active',
    });
    const allowedRoomIds = allowedRooms.map((r) => Number(r.MaPhong));

    return { allowedKhus, allowedRooms, allowedRoomIds };
  },

  // 1. [GET] /api/tien-ich/phong-ap-dung-options
  getPhongOptions: async (req, res) => {
    try {
      const { allowedKhus, allowedRooms } =
        await TienIchController.getAccessibleKhusAndRooms(req.user);

      const safeKhus = allowedKhus.map(({ MatKhau, MaMoCua, ...rest }) => rest);
      const roomsWithKhu = allowedRooms.map((room) => {
        const khu = allowedKhus.find(
          (k) => Number(k.MaKhu) === Number(room.MaKhu)
        );
        return {
          MaPhong: room.MaPhong,
          MaKhu: room.MaKhu,
          TenPhong: room.TenPhong,
          Gia: room.Gia,
          SoNguoiToiDa: Number(room.SoNguoiToiDa || 2),
          TrangThai: room.TrangThai,
          TenKhu: khu ? khu.TenKhu : '',
        };
      });

      return res.status(200).json({
        success: true,
        data: {
          khuTroList: safeKhus,
          phongList: roomsWithKhu,
        },
      });
    } catch (error) {
      logServerError('TienIchController.getPhongOptions', req, error);
      return res.status(500).json({
        success: false,
        message: GENERIC_SERVER_ERROR_MESSAGE,
      });
    }
  },

  // 2. [GET] /api/tien-ich (?search=&status=active|archived|all) & /api/tien-ich/public
  getDanhSachTienIch: async (req, res) => {
    try {
      const { search = '' } = req.query || {};
      const isPublic = !req.user;
      const status = isPublic
        ? 'active'
        : normalizeStatusQuery(req.query?.status);

      const [dsTienIchRaw, dsChiTiet, accessInfo] = await Promise.all([
        TienIchModel.getAll({ keyword: search, status }),
        ChiTietTienIchModel.getAll(),
        req.user
          ? TienIchController.getAccessibleKhusAndRooms(req.user)
          : Promise.resolve({ allowedRoomIds: [] }),
      ]);

      const dsTienIch = isPublic
        ? dsTienIchRaw.filter((ti) => ti.TrangThai !== 'NgungSuDung')
        : dsTienIchRaw;

      const { allowedRoomIds } = accessInfo;

      const data = dsTienIch.map((ti) => {
        const allAssignedForTI = dsChiTiet.filter(
          (ct) => Number(ct.MaTI) === Number(ti.MaTI)
        );
        const managedAssignedForTI = allAssignedForTI.filter((ct) =>
          allowedRoomIds.includes(Number(ct.MaPhong))
        );

        return {
          ...ti,
          SoPhongSuDung: allAssignedForTI.length,
          TongSoPhongApDung: allAssignedForTI.length,
          SoPhongApDungTrongQuyen: managedAssignedForTI.length,
        };
      });

      return res.status(200).json({
        success: true,
        data,
      });
    } catch (error) {
      logServerError('TienIchController.getDanhSachTienIch', req, error);
      return res.status(500).json({
        success: false,
        message: GENERIC_SERVER_ERROR_MESSAGE,
      });
    }
  },

  // 3. [GET] /api/tien-ich/:maTI
  getChiTietTienIch: async (req, res) => {
    try {
      const maTI = Number(req.params.maTI);
      if (!Number.isInteger(maTI) || maTI <= 0) {
        return res.status(400).json({
          success: false,
          message: 'Thông tin tiện ích không hợp lệ.',
        });
      }

      const tienIch = await TienIchModel.getById(maTI, { includeDeleted: true });
      if (!tienIch) {
        return res.status(404).json({
          success: false,
          message: 'Không tìm thấy tiện ích này.',
        });
      }

      const [dsChiTiet, accessInfo] = await Promise.all([
        ChiTietTienIchModel.getByMaTI(maTI),
        TienIchController.getAccessibleKhusAndRooms(req.user),
      ]);

      const { allowedRoomIds } = accessInfo;

      const phongApDung = dsChiTiet
        .filter((ct) => allowedRoomIds.includes(Number(ct.MaPhong)))
        .map((ct) => Number(ct.MaPhong));

      return res.status(200).json({
        success: true,
        data: {
          ...tienIch,
          SoPhongSuDung: dsChiTiet.length,
          PhongApDung: phongApDung,
        },
      });
    } catch (error) {
      logServerError('TienIchController.getChiTietTienIch', req, error);
      return res.status(500).json({
        success: false,
        message: GENERIC_SERVER_ERROR_MESSAGE,
      });
    }
  },

  // 4. [POST] /api/tien-ich
  themTienIch: async (req, res) => {
    try {
      const { TenTI, MoTa, TrangThai, PhongApDung } = req.body || {};

      if (!TenTI || !String(TenTI).trim()) {
        return res.status(400).json({
          success: false,
          message: 'Vui lòng nhập tên tiện ích.',
        });
      }

      const cleanTenTI = String(TenTI).trim();
      const existed = await TienIchModel.getByName(cleanTenTI);
      if (existed) {
        return res.status(400).json({
          success: false,
          message: `Tiện ích "${cleanTenTI}" đã tồn tại trong danh sách đang sử dụng.`,
        });
      }

      const { allowedRoomIds } =
        await TienIchController.getAccessibleKhusAndRooms(req.user);

      const rawRooms = Array.isArray(PhongApDung) ? PhongApDung : [];
      const uniqueRoomIds = [
        ...new Set(
          rawRooms
            .map((id) => Number(id))
            .filter((id) => Number.isInteger(id) && id > 0)
        ),
      ];

      for (const roomId of uniqueRoomIds) {
        if (!allowedRoomIds.includes(roomId)) {
          logServerWarn('TienIchController.themTienIch', req, 'FORBIDDEN_ROOM', {
            roomId,
          });
          return res.status(403).json({
            success: false,
            message: 'Bạn không có quyền gán tiện ích cho phòng đã chọn!',
          });
        }
      }

      const maTIMoi = await TienIchModel.create({
        TenTI: cleanTenTI,
        MoTa,
        TrangThai:
          TrangThai === 'NgungSuDung' ? 'NgungSuDung' : 'DangSuDung',
      });

      for (const roomId of uniqueRoomIds) {
        await ChiTietTienIchModel.create(roomId, maTIMoi);
      }

      return res.status(201).json({
        success: true,
        message: 'Thêm tiện ích mới và gán phòng thành công!',
        data: { MaTI: maTIMoi },
      });
    } catch (error) {
      logServerError('TienIchController.themTienIch', req, error);
      if (error && (error.code === 'ER_DUP_ENTRY' || error.errno === 1062)) {
        return res.status(400).json({
          success: false,
          message: 'Tiện ích này đã tồn tại trong hệ thống.',
        });
      }
      return res.status(500).json({
        success: false,
        message: GENERIC_SERVER_ERROR_MESSAGE,
      });
    }
  },

  // 5. [PUT] /api/tien-ich/:maTI
  suaTienIch: async (req, res) => {
    try {
      const maTI = Number(req.params.maTI);
      const { TenTI, MoTa, TrangThai, PhongApDung } = req.body || {};

      if (!Number.isInteger(maTI) || maTI <= 0) {
        return res.status(400).json({
          success: false,
          message: 'Thông tin tiện ích không hợp lệ.',
        });
      }

      if (!TenTI || !String(TenTI).trim()) {
        return res.status(400).json({
          success: false,
          message: 'Vui lòng nhập tên tiện ích.',
        });
      }

      const currentTI = await TienIchModel.getById(maTI, {
        includeDeleted: true,
      });
      if (!currentTI) {
        return res.status(404).json({
          success: false,
          message: 'Không tìm thấy tiện ích cần sửa.',
        });
      }

      if (currentTI.DeletedAt !== null) {
        return res.status(400).json({
          success: false,
          message:
            'Tiện ích này đang nằm trong mục Lưu trữ. Vui lòng khôi phục trước khi chỉnh sửa!',
        });
      }

      const cleanTenTI = String(TenTI).trim();
      const duplicate = await TienIchModel.getByName(cleanTenTI, maTI);
      if (duplicate) {
        return res.status(400).json({
          success: false,
          message: `Tên tiện ích "${cleanTenTI}" đã tồn tại.`,
        });
      }

      const { allowedRoomIds } =
        await TienIchController.getAccessibleKhusAndRooms(req.user);

      const rawRooms = Array.isArray(PhongApDung) ? PhongApDung : [];
      const uniqueRoomIds = [
        ...new Set(
          rawRooms
            .map((id) => Number(id))
            .filter((id) => Number.isInteger(id) && id > 0)
        ),
      ];

      for (const roomId of uniqueRoomIds) {
        if (!allowedRoomIds.includes(roomId)) {
          logServerWarn('TienIchController.suaTienIch', req, 'FORBIDDEN_ROOM', {
            maTI,
            roomId,
          });
          return res.status(403).json({
            success: false,
            message: 'Bạn chỉ có quyền gán phòng thuộc cơ sở của mình quản lý!',
          });
        }
      }

      await TienIchModel.update(maTI, {
        TenTI: cleanTenTI,
        MoTa,
        TrangThai:
          TrangThai === 'DangSuDung' || TrangThai === 'NgungSuDung'
            ? TrangThai
            : null,
      });

      const quyen = req.user?.quyen || req.user?.Quyen;
      if (quyen === 'ChuTro') {
        await ChiTietTienIchModel.deleteByMaTI(maTI);
      } else {
        await ChiTietTienIchModel.deleteByMaTIAndMaPhongList(
          maTI,
          allowedRoomIds
        );
      }

      for (const roomId of uniqueRoomIds) {
        await ChiTietTienIchModel.create(roomId, maTI);
      }

      return res.status(200).json({
        success: true,
        message: 'Cập nhật tiện ích và danh sách phòng áp dụng thành công!',
      });
    } catch (error) {
      logServerError('TienIchController.suaTienIch', req, error);
      if (error && (error.code === 'ER_DUP_ENTRY' || error.errno === 1062)) {
        return res.status(400).json({
          success: false,
          message: 'Tên tiện ích này đã tồn tại trong hệ thống.',
        });
      }
      return res.status(500).json({
        success: false,
        message: GENERIC_SERVER_ERROR_MESSAGE,
      });
    }
  },

  // 6. [DELETE] /api/tien-ich/:maTI (Phân nhánh Xóa mềm vs Xóa cứng theo chuẩn qltro_v2)
  xoaTienIch: async (req, res) => {
    try {
      const maTI = Number(req.params.maTI);
      if (!Number.isInteger(maTI) || maTI <= 0) {
        return res.status(400).json({
          success: false,
          message: 'Thông tin tiện ích không hợp lệ.',
        });
      }

      const currentTI = await TienIchModel.getById(maTI, {
        includeDeleted: true,
      });
      if (!currentTI) {
        return res.status(404).json({
          success: false,
          message: 'Không tìm thấy tiện ích cần xóa.',
        });
      }

      if (currentTI.DeletedAt !== null) {
        return res.status(400).json({
          success: false,
          message: 'Tiện ích này đã nằm trong mục Lưu trữ.',
        });
      }

      const { hasLinked, counts } = await TienIchModel.hasAnyLinkedData(maTI);

      if (hasLinked) {
        await TienIchModel.softDelete(maTI);
        return res.status(200).json({
          success: true,
          message: `Tiện ích "${currentTI.TenTI}" đang được gắn cho ${counts.chiTietTienIch} phòng nên đã được chuyển sang mục Lưu trữ để bảo toàn dữ liệu!`,
          data: { mode: 'soft', MaTI: maTI },
        });
      }

      try {
        await TienIchModel.hardDelete(maTI);
      } catch (dbErr) {
        if (
          dbErr &&
          (dbErr.code === 'ER_ROW_IS_REFERENCED_2' || dbErr.errno === 1451)
        ) {
          await TienIchModel.softDelete(maTI);
          return res.status(200).json({
            success: true,
            message: `Tiện ích "${currentTI.TenTI}" đang có phòng sử dụng nên đã được chuyển sang mục Lưu trữ!`,
            data: { mode: 'soft', MaTI: maTI },
          });
        }
        throw dbErr;
      }

      return res.status(200).json({
        success: true,
        message: 'Đã xóa vĩnh viễn tiện ích thành công!',
        data: { mode: 'hard', MaTI: maTI },
      });
    } catch (error) {
      logServerError('TienIchController.xoaTienIch', req, error);
      return res.status(500).json({
        success: false,
        message: GENERIC_SERVER_ERROR_MESSAGE,
      });
    }
  },

  // 7. [PATCH] /api/tien-ich/:maTI/restore
  khoiPhucTienIch: async (req, res) => {
    try {
      const maTI = Number(req.params.maTI);
      if (!Number.isInteger(maTI) || maTI <= 0) {
        return res.status(400).json({
          success: false,
          message: 'Thông tin tiện ích không hợp lệ.',
        });
      }

      const restoreRes = await TienIchModel.restore(maTI);
      if (!restoreRes.restored) {
        if (restoreRes.reason === 'NOT_FOUND') {
          return res.status(404).json({
            success: false,
            message: 'Không tìm thấy tiện ích cần khôi phục.',
          });
        }
        if (restoreRes.reason === 'NOT_ARCHIVED') {
          return res.status(400).json({
            success: false,
            message: 'Tiện ích này hiện đang hoạt động.',
          });
        }
        if (restoreRes.reason === 'DUPLICATE_NAME') {
          return res.status(409).json({
            success: false,
            message: `Không thể khôi phục vì đã có tiện ích đang hoạt động trùng tên "${restoreRes.TenTI}"!`,
          });
        }
        return res.status(400).json({
          success: false,
          message: 'Không thể khôi phục tiện ích này.',
        });
      }

      const restored = await TienIchModel.getById(maTI);
      return res.status(200).json({
        success: true,
        message: 'Đã khôi phục tiện ích thành công!',
        data: restored,
      });
    } catch (error) {
      logServerError('TienIchController.khoiPhucTienIch', req, error);
      return res.status(500).json({
        success: false,
        message: GENERIC_SERVER_ERROR_MESSAGE,
      });
    }
  },
};

module.exports = TienIchController;