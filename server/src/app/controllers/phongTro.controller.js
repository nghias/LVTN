// server/src/app/controllers/phongTro.controller.js
const KhuTroModel = require('../models/khuTro.model');
const PhongTroModel = require('../models/phongTro.model');
const ChiTietTienIchModel = require('../models/chiTietTienIch.model');
const AnhPhongModel = require('../models/anhPhong.model');
const TienIchModel = require('../models/tienIch.model');
const NguoiDungModel = require('../models/nguoiDung.model');
const PhiDichVuModel = require('../models/phiDichVu.model');

const { deleteImageFromCloudinary } = require('../config/cloudinary.config');
const { successResponse, errorResponse } = require('../../utils/response.util');
const { decryptAES } = require('../../utils/crypto.util');

const GENERIC_SERVER_ERROR_MESSAGE =
  'Hệ thống tạm thời chưa thể xử lý yêu cầu, vui lòng thử lại sau!';
const GENERIC_KHU_ACCESS_ERROR =
  'Không tìm thấy khu trọ hoặc bạn không có quyền thao tác!';
const GENERIC_ROOM_ACCESS_ERROR =
  'Không tìm thấy phòng trọ hoặc bạn không có quyền thao tác!';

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

function safeParseJsonArray(rawValue) {
  if (rawValue === undefined || rawValue === null || rawValue === '') {
    return { valid: true, data: [] };
  }
  if (Array.isArray(rawValue)) {
    return { valid: true, data: rawValue };
  }
  try {
    const parsed = JSON.parse(rawValue);
    if (!Array.isArray(parsed)) {
      return { valid: false, data: [] };
    }
    return { valid: true, data: parsed };
  } catch {
    return { valid: false, data: [] };
  }
}

class PhongTroController {
  // Hàm nội bộ: Giải mã SĐT an toàn
  safeDecryptPhone(encryptedPhone) {
    if (!encryptedPhone) return null;
    try {
      return decryptAES(encryptedPhone) || encryptedPhone;
    } catch {
      return encryptedPhone;
    }
  }

  // Hàm nội bộ: Chuẩn hóa trạng thái phòng để hiển thị trên Trang chủ
  resolveRoomStatusMeta(rawTrangThai) {
    const normalized = String(rawTrangThai || 'Trong')
      .trim()
      .toLowerCase();

    if (
      ['dangthue', 'đang thuê', 'dachothue', 'đã cho thuê'].includes(normalized)
    ) {
      return {
        TrangThaiPhong: 'DangThue',
        NhanTrangThai: 'Đã cho thuê',
        MauTrangThai: 'red',
        CoTheDatCoc: false,
        sortOrder: 3,
      };
    }

    if (
      ['dadatcoc', 'đã đặt cọc', 'danggiucho', 'đang giữ chỗ'].includes(
        normalized
      )
    ) {
      return {
        TrangThaiPhong: 'DaDatCoc',
        NhanTrangThai: 'Đang được cọc',
        MauTrangThai: 'orange',
        CoTheDatCoc: false,
        sortOrder: 2,
      };
    }

    if (['baotri', 'bảo trì', 'đang bảo trì'].includes(normalized)) {
      return {
        TrangThaiPhong: 'BaoTri',
        NhanTrangThai: 'Đang bảo trì',
        MauTrangThai: 'slate',
        CoTheDatCoc: false,
        sortOrder: 4,
      };
    }

    return {
      TrangThaiPhong: 'Trong',
      NhanTrangThai: 'Còn trống',
      MauTrangThai: 'green',
      CoTheDatCoc: true,
      sortOrder: 1,
    };
  }

  // Hàm nội bộ: Kiểm tra quyền sở hữu Khu trọ (Fail-closed + gộp 404/403)
  async checkKhuTroPermission(maKhu, user, req = null) {
    const quyen = user?.quyen || user?.Quyen || '';
    const maND = Number(user?.maND || user?.MaND || 0);

    if (!['ChuTro', 'QuanLy'].includes(quyen)) {
      logServerWarn(
        'PhongTroController.checkKhuTroPermission',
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
      logServerWarn(
        'PhongTroController.checkKhuTroPermission',
        req,
        'KHU_NOT_FOUND',
        { maKhu }
      );
      return {
        error: GENERIC_KHU_ACCESS_ERROR,
        status: 404,
        khuTro: null,
      };
    }

    if (quyen === 'QuanLy' && Number(khuTro.MaND) !== maND) {
      logServerWarn(
        'PhongTroController.checkKhuTroPermission',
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

  // Hàm nội bộ: Chuẩn hóa toàn bộ danh sách phòng cho trang Home
  async buildHomeRoomList(
    rooms = [],
    khuList = [],
    tienIchList = null,
    quanLyList = null,
    req = null
  ) {
    if (!rooms || rooms.length === 0) return [];

    const roomIds = [...new Set(rooms.map((r) => Number(r.MaPhong)))];

    const [allImages, allChiTietTI, fetchedTienIch, fetchedQuanLy] =
      await Promise.all([
        AnhPhongModel.getByMaPhongList(roomIds).catch((err) => {
          logServerError('PhongTroController.buildHomeRoomList.images', req, err);
          return [];
        }),
        ChiTietTienIchModel.getByMaPhongList(roomIds).catch((err) => {
          logServerError('PhongTroController.buildHomeRoomList.chiTietTI', req, err);
          return [];
        }),
        tienIchList
          ? Promise.resolve(tienIchList)
          : TienIchModel.getAll().catch((err) => {
              logServerError('PhongTroController.buildHomeRoomList.tienIch', req, err);
              return [];
            }),
        quanLyList
          ? Promise.resolve(quanLyList)
          : NguoiDungModel.getDanhSachQuanLy().catch((err) => {
              logServerError('PhongTroController.buildHomeRoomList.quanLy', req, err);
              return [];
            }),
      ]);

    const mapped = rooms.map((room) => {
      const khu = (khuList || []).find(
        (k) => Number(k.MaKhu) === Number(room.MaKhu)
      );
      const ql = khu
        ? (fetchedQuanLy || []).find(
            (u) => Number(u.MaND) === Number(khu.MaND)
          )
        : null;

      const roomImageObjs = (allImages || [])
        .filter(
          (img) => Number(img.MaPhong) === Number(room.MaPhong) && img.DuongDan
        )
        .map((img) => ({
          MaAnh: Number(img.MaAnh),
          MaPhong: Number(img.MaPhong),
          DuongDan: String(img.DuongDan).trim(),
          AnhChinh: Number(img.AnhChinh) === 1 ? 1 : 0,
        }))
        .sort((a, b) => b.AnhChinh - a.AnhChinh || a.MaAnh - b.MaAnh);

      const mainImgObj =
        roomImageObjs.find((img) => img.AnhChinh === 1) || roomImageObjs[0];
      const mainImage = mainImgObj ? mainImgObj.DuongDan : null;

      const roomMaTIs = (allChiTietTI || [])
        .filter((ct) => Number(ct.MaPhong) === Number(room.MaPhong))
        .map((ct) => Number(ct.MaTI));

      const roomTienIch = (fetchedTienIch || []).filter((ti) =>
        roomMaTIs.includes(Number(ti.MaTI))
      );

      const tenQuanLy = ql
        ? ql.HoTen || ql.TenND || ql.HoVaTen || ql.TenDangNhap || 'Ban quản lý'
        : 'Ban quản lý';
      const sdtQuanLy = ql && ql.SDT ? this.safeDecryptPhone(ql.SDT) : null;

      const statusMeta = this.resolveRoomStatusMeta(room.TrangThai);
      const tenKhu = khu ? khu.TenKhu : '';
      const diaChi = khu ? khu.DiaChi : '';
      const moTaKhu = khu ? khu.MoTa || '' : '';

      return {
        MaTin: Number(room.MaPhong),
        MaPhong: Number(room.MaPhong),
        MaKhu: Number(room.MaKhu),
        MaND: khu ? Number(khu.MaND) : 0,
        TieuDe: `Phòng ${room.TenPhong}${tenKhu ? ` - ${tenKhu}` : ''}`,
        MoTa: moTaKhu,
        NgayDang: null,
        NgayHetHan: null,
        TrangThai: 'DangHienThi',
        TrangThaiPhong: statusMeta.TrangThaiPhong,
        NhanTrangThai: statusMeta.NhanTrangThai,
        MauTrangThai: statusMeta.MauTrangThai,
        CoTheDatCoc: statusMeta.CoTheDatCoc,
        TenPhong: room.TenPhong,
        TenKhu: tenKhu,
        DiaChi: diaChi,
        Gia: Number(room.Gia),
        DienTich: Number(room.DienTich),
        AnhDaiDien: mainImage,
        DanhSachAnh: roomImageObjs,
        AnhPhongList: roomImageObjs,
        DanhSachTienIch: roomTienIch,
        TienIch: roomTienIch,
        TenQuanLy: tenQuanLy,
        SDTQuanLy: sdtQuanLy,
        TenChuTro: tenQuanLy,
        SDTChuTro: sdtQuanLy || '',
        _sortOrder: statusMeta.sortOrder,
      };
    });

    mapped.sort(
      (a, b) =>
        a._sortOrder - b._sortOrder ||
        a.MaKhu - b.MaKhu ||
        a.MaPhong - b.MaPhong
    );

    return mapped.map(({ _sortOrder, ...item }) => item);
  }

  // Hàm nội bộ: Lọc phòng theo query công khai (maKhu, mucGia, dienTich)
  filterPublicRooms(rooms = [], { maKhu, mucGia, dienTich } = {}) {
    return rooms.filter((room) => {
      if (maKhu && maKhu !== 'ALL' && Number(room.MaKhu) !== Number(maKhu)) {
        return false;
      }

      const gia = Number(room.Gia) || 0;
      if (mucGia === 'DUOI_25' && gia >= 2500000) return false;
      if (mucGia === 'TU_25_DEN_40' && (gia < 2500000 || gia > 4000000)) {
        return false;
      }
      if (mucGia === 'TREN_40' && gia <= 4000000) return false;

      const dt = Number(room.DienTich) || 0;
      if (dienTich === 'DUOI_20' && dt >= 20) return false;
      if (dienTich === 'TU_20_DEN_30' && (dt < 20 || dt > 30)) return false;
      if (dienTich === 'TREN_30' && dt <= 30) return false;

      return true;
    });
  }

  // 1. [GET] /api/phong-tro/tien-ich
  async getAllTienIch(req, res) {
    try {
      const list = await TienIchModel.getAll();
      return successResponse(res, 'Lấy danh sách tiện ích thành công!', list);
    } catch (error) {
      logServerError('PhongTroController.getAllTienIch', req, error);
      return errorResponse(res, GENERIC_SERVER_ERROR_MESSAGE, 500);
    }
  }

  // 2. [GET] /api/phong-tro/phong
  async getPhongList(req, res) {
    try {
      const quyen = req.user?.quyen || req.user?.Quyen || '';
      const maND = Number(req.user?.maND || req.user?.MaND || 0);
      const { maKhu, trangThai, keyword } = req.query || {};

      if (!['ChuTro', 'QuanLy'].includes(quyen)) {
        return errorResponse(res, 'Bạn không có quyền xem danh sách phòng!', 403);
      }

      const allowedKhus =
        quyen === 'QuanLy'
          ? await KhuTroModel.getByMaND(maND)
          : await KhuTroModel.getAll();

      if (allowedKhus.length === 0) {
        return successResponse(res, 'Lấy danh sách phòng thành công!', []);
      }

      let targetMaKhuIds = allowedKhus.map((k) => Number(k.MaKhu));
      if (maKhu) {
        const filterKhuId = Number(maKhu);
        if (!targetMaKhuIds.includes(filterKhuId)) {
          logServerWarn('PhongTroController.getPhongList', req, 'FORBIDDEN_KHU', {
            maKhu: filterKhuId,
          });
          return errorResponse(
            res,
            'Bạn không có quyền xem phòng của khu trọ này!',
            403
          );
        }
        targetMaKhuIds = [filterKhuId];
      }

      const rooms = await PhongTroModel.getListByFilters({
        maKhuIds: targetMaKhuIds,
        trangThai,
        keyword,
      });

      if (rooms.length === 0) {
        return successResponse(res, 'Lấy danh sách phòng thành công!', []);
      }

      const roomIds = rooms.map((r) => r.MaPhong);

      const [allImages, allChiTietTI, allTienIch] = await Promise.all([
        PhongTroModel.getAnhByMaPhongList(roomIds),
        ChiTietTienIchModel.getByMaPhongList(roomIds),
        TienIchModel.getAll(),
      ]);

      const result = rooms.map((room) => {
        const khu = allowedKhus.find(
          (k) => Number(k.MaKhu) === Number(room.MaKhu)
        );
        const roomImages = allImages.filter(
          (img) => Number(img.MaPhong) === Number(room.MaPhong)
        );
        const mainImgObj =
          roomImages.find((img) => Number(img.AnhChinh) === 1) || roomImages[0];
        const mainImage = mainImgObj ? mainImgObj.DuongDan : null;

        const roomMaTIs = allChiTietTI
          .filter((ct) => Number(ct.MaPhong) === Number(room.MaPhong))
          .map((ct) => Number(ct.MaTI));
        const roomTienIch = allTienIch.filter((ti) =>
          roomMaTIs.includes(Number(ti.MaTI))
        );

        return {
          ...room,
          TenKhu: khu ? khu.TenKhu : '',
          DiaChi: khu ? khu.DiaChi : '',
          MaQuanLyKhu: khu ? khu.MaND : 0,
          AnhDaiDien: mainImage,
          DanhSachAnh: roomImages,
          TienIch: roomTienIch,
        };
      });

      return successResponse(res, 'Lấy danh sách phòng thành công!', result);
    } catch (error) {
      logServerError('PhongTroController.getPhongList', req, error);
      return errorResponse(res, GENERIC_SERVER_ERROR_MESSAGE, 500);
    }
  }

  // 3. [GET] /api/phong-tro/phong/:maPhong
  async getPhongDetail(req, res) {
    try {
      const maPhong = Number(req.params.maPhong);
      if (!Number.isInteger(maPhong) || maPhong <= 0) {
        return errorResponse(res, 'Thông tin phòng trọ không hợp lệ!', 400);
      }

      const room = await PhongTroModel.getById(maPhong);
      if (!room) {
        logServerWarn('PhongTroController.getPhongDetail', req, 'ROOM_NOT_FOUND', {
          maPhong,
        });
        return errorResponse(res, GENERIC_ROOM_ACCESS_ERROR, 404);
      }

      const { error, status, khuTro } = await this.checkKhuTroPermission(
        room.MaKhu,
        req.user,
        req
      );
      if (error) {
        return errorResponse(
          res,
          status === 404 ? GENERIC_ROOM_ACCESS_ERROR : error,
          status
        );
      }

      const [images, chiTietTI, allTienIch] = await Promise.all([
        AnhPhongModel.getByMaPhong(maPhong),
        ChiTietTienIchModel.getByMaPhong(maPhong),
        TienIchModel.getAll(),
      ]);

      const maTIList = chiTietTI.map((ct) => Number(ct.MaTI));
      const roomTienIch = allTienIch.filter((ti) =>
        maTIList.includes(Number(ti.MaTI))
      );

      return successResponse(res, 'Lấy chi tiết phòng thành công!', {
        ...room,
        TenKhu: khuTro.TenKhu,
        DiaChi: khuTro.DiaChi,
        MaQuanLyKhu: khuTro.MaND,
        DanhSachAnh: images,
        TienIch: roomTienIch,
      });
    } catch (error) {
      logServerError('PhongTroController.getPhongDetail', req, error);
      return errorResponse(res, GENERIC_SERVER_ERROR_MESSAGE, 500);
    }
  }

  // 4. [POST] /api/phong-tro/phong
  async createPhong(req, res) {
    try {
      const {
        MaKhu,
        TenPhong,
        DienTich,
        Gia,
        TrangThai,
        TienIchIds,
        MainImageIndex,
      } = req.body || {};

      if (!MaKhu || !TenPhong || !String(TenPhong).trim() || !DienTich || !Gia) {
        return errorResponse(
          res,
          'Vui lòng nhập đầy đủ thông tin phòng trọ!',
          400
        );
      }

      const maKhuNum = Number(MaKhu);
      const dienTichNum = Number(DienTich);
      const giaNum = Number(Gia);

      if (
        !Number.isInteger(maKhuNum) ||
        maKhuNum <= 0 ||
        !Number.isFinite(dienTichNum) ||
        dienTichNum <= 0 ||
        !Number.isFinite(giaNum) ||
        giaNum < 0
      ) {
        return errorResponse(
          res,
          'Thông tin khu trọ, diện tích hoặc giá thuê không hợp lệ!',
          400
        );
      }

      const parsedTI = safeParseJsonArray(TienIchIds);
      if (!parsedTI.valid) {
        logServerWarn('PhongTroController.createPhong', req, 'INVALID_TIENICH_JSON');
        return errorResponse(res, 'Danh sách tiện ích không hợp lệ!', 400);
      }

      const { error, status } = await this.checkKhuTroPermission(
        maKhuNum,
        req.user,
        req
      );
      if (error) return errorResponse(res, error, status);

      const cleanTenPhong = String(TenPhong).trim();
      const isDup = await PhongTroModel.checkDuplicateTenPhong(
        maKhuNum,
        cleanTenPhong
      );
      if (isDup) {
        return errorResponse(
          res,
          `Phòng "${cleanTenPhong}" đã tồn tại trong khu trọ này!`,
          400
        );
      }

      const newMaPhong = await PhongTroModel.create({
        MaKhu: maKhuNum,
        TenPhong: cleanTenPhong,
        DienTich: dienTichNum,
        Gia: giaNum,
        TrangThai: TrangThai || 'Trong',
      });

      if (parsedTI.data.length > 0) {
        for (const maTI of parsedTI.data) {
          const idTI = Number(maTI);
          if (Number.isInteger(idTI) && idTI > 0) {
            await ChiTietTienIchModel.create(newMaPhong, idTI);
          }
        }
      }

      const files = req.files || [];
      const mainIdx = Number(MainImageIndex || 0);
      for (let i = 0; i < files.length; i++) {
        await AnhPhongModel.create({
          MaPhong: newMaPhong,
          DuongDan: files[i].path,
          AnhChinh: i === mainIdx ? 1 : 0,
        });
      }

      const createdRoom = await PhongTroModel.getById(newMaPhong);
      return successResponse(
        res,
        'Thêm phòng trọ mới thành công!',
        createdRoom,
        201
      );
    } catch (error) {
      logServerError('PhongTroController.createPhong', req, error);
      if (error && (error.code === 'ER_DUP_ENTRY' || error.errno === 1062)) {
        return errorResponse(res, 'Tên phòng này đã tồn tại trong khu trọ!', 400);
      }
      return errorResponse(res, GENERIC_SERVER_ERROR_MESSAGE, 500);
    }
  }

  // 5. [PUT] /api/phong-tro/phong/:maPhong
  async updatePhong(req, res) {
    try {
      const maPhong = Number(req.params.maPhong);
      if (!Number.isInteger(maPhong) || maPhong <= 0) {
        return errorResponse(res, 'Thông tin phòng trọ không hợp lệ!', 400);
      }

      const currentRoom = await PhongTroModel.getById(maPhong);
      if (!currentRoom) {
        logServerWarn('PhongTroController.updatePhong', req, 'ROOM_NOT_FOUND', {
          maPhong,
        });
        return errorResponse(res, GENERIC_ROOM_ACCESS_ERROR, 404);
      }

      const permCurrent = await this.checkKhuTroPermission(
        currentRoom.MaKhu,
        req.user,
        req
      );
      if (permCurrent.error) {
        return errorResponse(
          res,
          permCurrent.status === 404 ? GENERIC_ROOM_ACCESS_ERROR : permCurrent.error,
          permCurrent.status
        );
      }

      const body = req.body || {};
      const targetMaKhu = Number(body.MaKhu || currentRoom.MaKhu);
      if (!Number.isInteger(targetMaKhu) || targetMaKhu <= 0) {
        return errorResponse(res, 'Thông tin khu trọ không hợp lệ!', 400);
      }

      const permTarget = await this.checkKhuTroPermission(
        targetMaKhu,
        req.user,
        req
      );
      if (permTarget.error) {
        return errorResponse(res, permTarget.error, permTarget.status);
      }

      const {
        TenPhong,
        DienTich,
        Gia,
        TrangThai,
        TienIchIds,
        DeletedMaAnhs,
        MainMaAnh,
        NewMainIndex,
      } = body;

      if (!TenPhong || !String(TenPhong).trim() || !DienTich || !Gia) {
        return errorResponse(
          res,
          'Vui lòng nhập đầy đủ tên phòng, diện tích và giá thuê!',
          400
        );
      }

      const dienTichNum = Number(DienTich);
      const giaNum = Number(Gia);
      if (
        !Number.isFinite(dienTichNum) ||
        dienTichNum <= 0 ||
        !Number.isFinite(giaNum) ||
        giaNum < 0
      ) {
        return errorResponse(
          res,
          'Diện tích hoặc giá thuê phòng không hợp lệ!',
          400
        );
      }

      const parsedTI = safeParseJsonArray(TienIchIds);
      const parsedDeleted = safeParseJsonArray(DeletedMaAnhs);
      if (!parsedTI.valid || !parsedDeleted.valid) {
        logServerWarn('PhongTroController.updatePhong', req, 'INVALID_JSON_ARRAY');
        return errorResponse(
          res,
          'Dữ liệu danh sách tiện ích hoặc ảnh cần xóa không hợp lệ!',
          400
        );
      }

      const cleanTenPhong = String(TenPhong).trim();
      const isDup = await PhongTroModel.checkDuplicateTenPhong(
        targetMaKhu,
        cleanTenPhong,
        maPhong
      );
      if (isDup) {
        return errorResponse(
          res,
          `Tên phòng "${cleanTenPhong}" đã tồn tại trong khu trọ này!`,
          400
        );
      }

      await PhongTroModel.update(maPhong, {
        MaKhu: targetMaKhu,
        TenPhong: cleanTenPhong,
        DienTich: dienTichNum,
        Gia: giaNum,
        TrangThai: TrangThai || currentRoom.TrangThai,
      });

      await ChiTietTienIchModel.deleteByMaPhong(maPhong);
      if (parsedTI.data.length > 0) {
        for (const maTI of parsedTI.data) {
          const idTI = Number(maTI);
          if (Number.isInteger(idTI) && idTI > 0) {
            await ChiTietTienIchModel.create(maPhong, idTI);
          }
        }
      }

      if (parsedDeleted.data.length > 0) {
        for (const idAnh of parsedDeleted.data) {
          const imgRecord = await AnhPhongModel.getById(Number(idAnh));
          if (imgRecord && Number(imgRecord.MaPhong) === maPhong) {
            await deleteImageFromCloudinary(imgRecord.DuongDan);
            await AnhPhongModel.deleteById(Number(idAnh));
          }
        }
      }

      const files = req.files || [];
      const insertedMaAnhs = [];
      for (const file of files) {
        const newMaAnh = await AnhPhongModel.create({
          MaPhong: maPhong,
          DuongDan: file.path,
          AnhChinh: 0,
        });
        insertedMaAnhs.push(newMaAnh);
      }

      await AnhPhongModel.resetMainImageByRoom(maPhong);

      if (MainMaAnh && Number(MainMaAnh) > 0) {
        await AnhPhongModel.setMainImage(Number(MainMaAnh), maPhong);
      } else if (
        NewMainIndex !== undefined &&
        Number(NewMainIndex) >= 0 &&
        insertedMaAnhs[Number(NewMainIndex)]
      ) {
        await AnhPhongModel.setMainImage(
          insertedMaAnhs[Number(NewMainIndex)],
          maPhong
        );
      } else {
        const remainImgs = await AnhPhongModel.getByMaPhong(maPhong);
        if (remainImgs.length > 0) {
          await AnhPhongModel.setMainImage(remainImgs[0].MaAnh, maPhong);
        }
      }

      const updatedRoom = await PhongTroModel.getById(maPhong);
      return successResponse(
        res,
        'Cập nhật phòng trọ thành công!',
        updatedRoom
      );
    } catch (error) {
      logServerError('PhongTroController.updatePhong', req, error);
      if (error && (error.code === 'ER_DUP_ENTRY' || error.errno === 1062)) {
        return errorResponse(res, 'Tên phòng này đã tồn tại trong khu trọ!', 400);
      }
      return errorResponse(res, GENERIC_SERVER_ERROR_MESSAGE, 500);
    }
  }

  // 6. [DELETE] /api/phong-tro/phong/:maPhong
  async deletePhong(req, res) {
    try {
      const maPhong = Number(req.params.maPhong);
      if (!Number.isInteger(maPhong) || maPhong <= 0) {
        return errorResponse(res, 'Thông tin phòng trọ không hợp lệ!', 400);
      }

      const room = await PhongTroModel.getById(maPhong);
      if (!room) {
        logServerWarn('PhongTroController.deletePhong', req, 'ROOM_NOT_FOUND', {
          maPhong,
        });
        return errorResponse(res, GENERIC_ROOM_ACCESS_ERROR, 404);
      }

      const { error, status } = await this.checkKhuTroPermission(
        room.MaKhu,
        req.user,
        req
      );
      if (error) {
        return errorResponse(
          res,
          status === 404 ? GENERIC_ROOM_ACCESS_ERROR : error,
          status
        );
      }

      if (room.TrangThai === 'DangThue') {
        return errorResponse(
          res,
          'Không thể xóa phòng đang có khách thuê!',
          400
        );
      }

      let deleteResult;
      try {
        deleteResult = await PhongTroModel.delete(maPhong);
      } catch (dbErr) {
        if (
          dbErr &&
          (dbErr.errno === 1451 || dbErr.code === 'ER_ROW_IS_REFERENCED_2')
        ) {
          logServerWarn(
            'PhongTroController.deletePhong',
            req,
            'ROOM_HAS_HISTORY_FK',
            { maPhong }
          );
          return errorResponse(
            res,
            'Phòng này đã có lịch sử Hợp đồng, Điện nước, Hóa đơn hoặc Đặt phòng nên không thể xóa! Vui lòng chuyển trạng thái sang Bảo trì.',
            400
          );
        }
        throw dbErr;
      }

      const roomImages = deleteResult?.roomImages || [];
      if (roomImages.length > 0) {
        await Promise.allSettled(
          roomImages.map((img) => deleteImageFromCloudinary(img.DuongDan))
        );
      }

      return successResponse(
        res,
        'Đã xóa phòng trọ và hình ảnh trên Cloud thành công!'
      );
    } catch (error) {
      logServerError('PhongTroController.deletePhong', req, error);
      return errorResponse(res, GENERIC_SERVER_ERROR_MESSAGE, 500);
    }
  }

  // 7. [GET] /api/phong-tro/public/home-init
  async getPublicHomeInit(req, res) {
    try {
      const [khuList, tienIchList, quanLyList] = await Promise.all([
        KhuTroModel.getAll(),
        TienIchModel.getAll(),
        NguoiDungModel.getDanhSachQuanLy(),
      ]);

      const maKhuIds = khuList.map((k) => k.MaKhu);
      const allRooms =
        maKhuIds.length > 0 ? await PhongTroModel.getByMaKhuIds(maKhuIds) : [];

      const formattedKhuTro = khuList.map((khu) => {
        const ql = quanLyList.find((u) => Number(u.MaND) === Number(khu.MaND));
        const roomsInKhu = allRooms.filter((r) => r.MaKhu === khu.MaKhu);
        const soPhongTrong = roomsInKhu.filter(
          (r) => r.TrangThai === 'Trong'
        ).length;

        return {
          MaKhu: khu.MaKhu,
          MaND: khu.MaND,
          TenKhu: khu.TenKhu,
          DiaChi: khu.DiaChi,
          MoTa: khu.MoTa || '',
          TenQuanLy: ql ? ql.HoTen : 'Chủ trọ',
          SDTQuanLy: ql && ql.SDT ? this.safeDecryptPhone(ql.SDT) : null,
          TongSoPhong: roomsInKhu.length,
          SoPhongTrong: soPhongTrong,
        };
      });

      const thongKe = {
        TongSoKhu: khuList.length,
        TongSoPhong: allRooms.length,
        SoPhongTrong: allRooms.filter((r) => r.TrangThai === 'Trong').length,
      };

      return successResponse(
        res,
        'Lấy dữ liệu khởi tạo trang Home thành công!',
        {
          thongKe,
          khuTroList: formattedKhuTro,
          tienIchList,
        }
      );
    } catch (error) {
      logServerError('PhongTroController.getPublicHomeInit', req, error);
      return errorResponse(res, GENERIC_SERVER_ERROR_MESSAGE, 500);
    }
  }

  // 8. [GET] /api/phong-tro/public/phong
  async getPublicPhongList(req, res) {
    try {
      const { maKhu, mucGia, dienTich } = req.query || {};

      const allKhus = await KhuTroModel.getAll();
      const maKhuIds = allKhus.map((k) => k.MaKhu);
      const allRooms =
        maKhuIds.length > 0 ? await PhongTroModel.getByMaKhuIds(maKhuIds) : [];

      const filteredRooms = this.filterPublicRooms(allRooms, {
        maKhu,
        mucGia,
        dienTich,
      });

      const result = await this.buildHomeRoomList(
        filteredRooms,
        allKhus,
        null,
        null,
        req
      );

      return successResponse(
        res,
        'Lấy danh sách phòng trang chủ thành công!',
        result
      );
    } catch (error) {
      logServerError('PhongTroController.getPublicPhongList', req, error);
      return errorResponse(res, GENERIC_SERVER_ERROR_MESSAGE, 500);
    }
  }

  // 9. [GET] /api/phong-tro/public/phong/:maPhong
  async getPublicPhongDetail(req, res) {
    try {
      const maPhong = Number(req.params.maPhong);
      if (!Number.isInteger(maPhong) || maPhong <= 0) {
        return errorResponse(res, 'Thông tin phòng trọ không hợp lệ!', 400);
      }

      const room = await PhongTroModel.getById(maPhong);
      if (!room) {
        return errorResponse(res, 'Không tìm thấy phòng trọ này!', 404);
      }

      const [khuTro, images, chiTietTI, allTienIch] = await Promise.all([
        KhuTroModel.getById(room.MaKhu),
        PhongTroModel.getAnhByMaPhongList([maPhong]),
        ChiTietTienIchModel.getByMaPhong(maPhong),
        TienIchModel.getAll(),
      ]);

      const ql = khuTro ? await NguoiDungModel.findById(khuTro.MaND) : null;
      const maTIList = chiTietTI.map((ct) => Number(ct.MaTI));
      const roomTienIch = allTienIch.filter((ti) =>
        maTIList.includes(Number(ti.MaTI))
      );
      const mainImgObj =
        images.find((img) => Number(img.AnhChinh) === 1) || images[0];
      const statusMeta = this.resolveRoomStatusMeta(room.TrangThai);

      return successResponse(res, 'Lấy chi tiết phòng thành công!', {
        ...room,
        MaTin: Number(room.MaPhong),
        TrangThai: 'DangHienThi',
        TrangThaiPhong: statusMeta.TrangThaiPhong,
        NhanTrangThai: statusMeta.NhanTrangThai,
        MauTrangThai: statusMeta.MauTrangThai,
        CoTheDatCoc: statusMeta.CoTheDatCoc,
        TenKhu: khuTro ? khuTro.TenKhu : '',
        DiaChi: khuTro ? khuTro.DiaChi : '',
        MoTaKhu: khuTro ? khuTro.MoTa : '',
        TenNguoiLienHe: ql ? ql.HoTen : 'Ban quản lý',
        SDTLienHe: ql && ql.SDT ? this.safeDecryptPhone(ql.SDT) : null,
        EmailLienHe: ql ? ql.Email : null,
        AnhDaiDien: mainImgObj ? mainImgObj.DuongDan : null,
        DanhSachAnh: images,
        AnhPhongList: images,
        TienIch: roomTienIch,
        DanhSachTienIch: roomTienIch,
      });
    } catch (error) {
      logServerError('PhongTroController.getPublicPhongDetail', req, error);
      return errorResponse(res, GENERIC_SERVER_ERROR_MESSAGE, 500);
    }
  }

  // 10. [GET] /api/phong-tro/public/tin-dang
  async getPublicTinDangHome(req, res) {
    return this.getPublicPhongList(req, res);
  }

  // 11. [GET] /api/phong-tro/public/home-data
  async getHomeData(req, res) {
    try {
      const [
        khuList,
        tienIchList,
        phiDichVuRows,
        giaDienNuocRow,
        quanLyList,
      ] = await Promise.all([
        KhuTroModel.getAll().catch((err) => {
          logServerError('PhongTroController.getHomeData.khuTro', req, err);
          return [];
        }),
        TienIchModel.getAll().catch((err) => {
          logServerError('PhongTroController.getHomeData.tienIch', req, err);
          return [];
        }),
        PhiDichVuModel.getAll().catch((err) => {
          logServerError('PhongTroController.getHomeData.phiDichVu', req, err);
          return [];
        }),
        PhongTroModel.getLatestGiaDienNuoc().catch((err) => {
          logServerError('PhongTroController.getHomeData.giaDienNuoc', req, err);
          return null;
        }),
        NguoiDungModel.getDanhSachQuanLy().catch((err) => {
          logServerError('PhongTroController.getHomeData.quanLy', req, err);
          return [];
        }),
      ]);

      const maKhuIds = khuList.map((k) => k.MaKhu);
      const allRooms =
        maKhuIds.length > 0 ? await PhongTroModel.getByMaKhuIds(maKhuIds) : [];

      const khuTro = khuList.map((khu) => {
        const ql = (quanLyList || []).find(
          (u) => Number(u.MaND) === Number(khu.MaND)
        );
        const roomsInKhu = allRooms.filter(
          (r) => Number(r.MaKhu) === Number(khu.MaKhu)
        );
        const soPhongTrong = roomsInKhu.filter(
          (r) => r.TrangThai === 'Trong'
        ).length;
        const sdtQuanLy = ql && ql.SDT ? this.safeDecryptPhone(ql.SDT) : null;
        const tenQuanLy = ql
          ? ql.HoTen || ql.TenND || ql.HoVaTen || ql.TenDangNhap || 'Ban quản lý'
          : 'Ban quản lý';

        return {
          MaKhu: khu.MaKhu,
          MaND: khu.MaND,
          TenKhu: khu.TenKhu,
          DiaChi: khu.DiaChi,
          MoTa: khu.MoTa || '',
          TenQuanLy: tenQuanLy,
          SDTQuanLy: sdtQuanLy,
          TongSoPhong: roomsInKhu.length,
          SoPhongTrong: soPhongTrong,
        };
      });

      const tinDang = await this.buildHomeRoomList(
        allRooms,
        khuList,
        tienIchList,
        quanLyList,
        req
      );

      const phiDichVu = (phiDichVuRows || []).map((dv) => ({
        MaDV: dv.MaDV,
        TenDV: dv.TenDV,
        DonGia: Number(dv.DonGia),
        DonViTinh: dv.DonViTinh || '',
        MoTa: dv.MoTa || '',
      }));

      const giaDienNuoc = giaDienNuocRow
        ? {
            MaGia: giaDienNuocRow.MaGia,
            GiaDien: Number(giaDienNuocRow.GiaDien),
            GiaNuoc: Number(giaDienNuocRow.GiaNuoc),
            NgayApDung: giaDienNuocRow.NgayApDung,
          }
        : {
            MaGia: 1,
            GiaDien: 3500,
            GiaNuoc: 15000,
            NgayApDung: new Date().toISOString().split('T')[0],
          };

      return successResponse(res, 'Lấy dữ liệu trang chủ thành công!', {
        tinDang,
        phongList: tinDang,
        tienIch: tienIchList,
        phiDichVu,
        khuTro,
        giaDienNuoc,
      });
    } catch (error) {
      logServerError('PhongTroController.getHomeData', req, error);
      return errorResponse(res, GENERIC_SERVER_ERROR_MESSAGE, 500);
    }
  }
}

const controller = new PhongTroController();

module.exports = {
  getAllTienIch: controller.getAllTienIch.bind(controller),
  getPhongList: controller.getPhongList.bind(controller),
  getPhongDetail: controller.getPhongDetail.bind(controller),
  createPhong: controller.createPhong.bind(controller),
  updatePhong: controller.updatePhong.bind(controller),
  deletePhong: controller.deletePhong.bind(controller),
  getPublicHomeInit: controller.getPublicHomeInit.bind(controller),
  getPublicPhongList: controller.getPublicPhongList.bind(controller),
  getPublicPhongDetail: controller.getPublicPhongDetail.bind(controller),
  getPublicTinDangHome: controller.getPublicTinDangHome.bind(controller),
  getHomeData: controller.getHomeData.bind(controller),
};