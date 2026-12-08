// server/src/app/controllers/phongTro.controller.js
const db = require('../../database/db');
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

const MANUAL_ALLOWED_STATUSES = ['Trong', 'BaoTri'];
const SYSTEM_MANAGED_STATUSES = ['DangThue', 'DaDatCoc'];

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

async function cleanupUploadedFiles(files = []) {
  if (!Array.isArray(files) || files.length === 0) return;
  await Promise.allSettled(
    files
      .filter((f) => f && f.path)
      .map((f) => deleteImageFromCloudinary(f.path))
  );
}

class PhongTroController {
  safeDecryptPhone(encryptedPhone) {
    if (!encryptedPhone) return null;
    try {
      return decryptAES(encryptedPhone) || encryptedPhone;
    } catch {
      return encryptedPhone;
    }
  }

  // Trích xuất đúng thông tin Chủ trọ (Quyen === 'ChuTro') từ danh sách quản trị
  extractOwnerContact(quanLyList = []) {
    const chuTroUser = (quanLyList || []).find((u) => u.Quyen === 'ChuTro') || null;
    const tenChuTro = chuTroUser
      ? chuTroUser.HoTen || chuTroUser.TenTK || 'Chủ trọ'
      : '';
    const sdtChuTro =
      chuTroUser && chuTroUser.SDT
        ? this.safeDecryptPhone(chuTroUser.SDT)
        : '';
    return { tenChuTro, sdtChuTro };
  }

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

  // Kiểm tra quyền sở hữu Khu trọ (Fail-closed + gộp 404/403)
  async checkKhuTroPermission(
    maKhu,
    user,
    req = null,
    { allowArchived = false } = {}
  ) {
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

    const khuTro = await KhuTroModel.getById(maKhu, { includeDeleted: true });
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

    if (!allowArchived && khuTro.DeletedAt !== null) {
      return {
        error:
          'Cơ sở này đang nằm trong mục Lưu trữ. Vui lòng khôi phục cơ sở trước!',
        status: 400,
        khuTro,
      };
    }

    return { error: null, status: 200, khuTro };
  }

  // Chuẩn hóa toàn bộ danh sách phòng cho trang Home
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
          : TienIchModel.getAll({ status: 'active' }).catch((err) => {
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

    const activeTienIch = (fetchedTienIch || []).filter(
      (ti) => ti.DeletedAt === null && ti.TrangThai !== 'NgungSuDung'
    );
    const { tenChuTro, sdtChuTro } = this.extractOwnerContact(fetchedQuanLy);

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

      const roomTienIch = activeTienIch.filter((ti) =>
        roomMaTIs.includes(Number(ti.MaTI))
      );

      const tenQuanLy = ql
        ? ql.HoTen || ql.TenND || ql.HoVaTen || ql.TenTK || 'Ban quản lý'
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
        NgayDang: room.CreatedAt || null,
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
        SoNguoiToiDa: Number(room.SoNguoiToiDa || 2),
        AnhDaiDien: mainImage,
        DanhSachAnh: roomImageObjs,
        AnhPhongList: roomImageObjs,
        DanhSachTienIch: roomTienIch,
        TienIch: roomTienIch,
        TenQuanLy: tenQuanLy,
        SDTQuanLy: sdtQuanLy,
        TenChuTro: tenChuTro || tenQuanLy,
        SDTChuTro: sdtChuTro || sdtQuanLy || '',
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

  // 1. [GET] /api/phong-tro/tien-ich (Danh mục tiện ích đang hoạt động cho form Thêm/Sửa phòng)
  async getAllTienIch(req, res) {
    try {
      const list = await TienIchModel.getAll({ status: 'active' });
      const activeOnly = list.filter((ti) => ti.TrangThai !== 'NgungSuDung');
      return successResponse(
        res,
        'Lấy danh sách tiện ích thành công!',
        activeOnly
      );
    } catch (error) {
      logServerError('PhongTroController.getAllTienIch', req, error);
      return errorResponse(res, GENERIC_SERVER_ERROR_MESSAGE, 500);
    }
  }

  // 2. [GET] /api/phong-tro/phong (?maKhu=&trangThai=&keyword=&status=active|archived|all)
  async getPhongList(req, res) {
    try {
      const quyen = req.user?.quyen || req.user?.Quyen || '';
      const maND = Number(req.user?.maND || req.user?.MaND || 0);
      const { maKhu, trangThai, keyword } = req.query || {};
      const status = normalizeStatusQuery(req.query?.status);

      if (!['ChuTro', 'QuanLy'].includes(quyen)) {
        return errorResponse(
          res,
          'Bạn không có quyền xem danh sách phòng!',
          403
        );
      }

      const khuQueryStatus = status === 'active' ? 'active' : 'all';
      const allowedKhus =
        quyen === 'QuanLy'
          ? await KhuTroModel.getByMaND(maND, { status: khuQueryStatus })
          : await KhuTroModel.getAll({ status: khuQueryStatus });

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
        status,
      });

      if (rooms.length === 0) {
        return successResponse(res, 'Lấy danh sách phòng thành công!', []);
      }

      const roomIds = rooms.map((r) => Number(r.MaPhong));

      const [allImages, allChiTietTI, allTienIch] = await Promise.all([
        PhongTroModel.getAnhByMaPhongList(roomIds),
        ChiTietTienIchModel.getByMaPhongList(roomIds),
        TienIchModel.getAll({ status: 'all' }),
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
          SoNguoiToiDa: Number(room.SoNguoiToiDa || 2),
          TenKhu: khu ? khu.TenKhu : '',
          DiaChi: khu ? khu.DiaChi : '',
          MaQuanLyKhu: khu ? khu.MaND : 0,
          KhuDaLuuTru: Boolean(khu && khu.DeletedAt !== null),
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

      const room = await PhongTroModel.getById(maPhong, { includeDeleted: true });
      if (!room) {
        logServerWarn('PhongTroController.getPhongDetail', req, 'ROOM_NOT_FOUND', {
          maPhong,
        });
        return errorResponse(res, GENERIC_ROOM_ACCESS_ERROR, 404);
      }

      const { error, status, khuTro } = await this.checkKhuTroPermission(
        room.MaKhu,
        req.user,
        req,
        { allowArchived: true }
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
        TienIchModel.getAll({ status: 'all' }),
      ]);

      const maTIList = chiTietTI.map((ct) => Number(ct.MaTI));
      const roomTienIch = allTienIch.filter((ti) =>
        maTIList.includes(Number(ti.MaTI))
      );

      return successResponse(res, 'Lấy chi tiết phòng thành công!', {
        ...room,
        SoNguoiToiDa: Number(room.SoNguoiToiDa || 2),
        TenKhu: khuTro.TenKhu,
        DiaChi: khuTro.DiaChi,
        MaQuanLyKhu: khuTro.MaND,
        KhuDaLuuTru: khuTro.DeletedAt !== null,
        DanhSachAnh: images,
        TienIch: roomTienIch,
      });
    } catch (error) {
      logServerError('PhongTroController.getPhongDetail', req, error);
      return errorResponse(res, GENERIC_SERVER_ERROR_MESSAGE, 500);
    }
  }

  // 4. [POST] /api/phong-tro/phong (Transaction: Phong + ChiTietTienIch + AnhPhong)
  async createPhong(req, res) {
    const uploadedFiles = req.files || [];
    try {
      const {
        MaKhu,
        TenPhong,
        DienTich,
        Gia,
        SoNguoiToiDa,
        TrangThai,
        TienIchIds,
        MainImageIndex,
      } = req.body || {};

      if (
        !MaKhu ||
        !TenPhong ||
        !String(TenPhong).trim() ||
        DienTich === undefined ||
        DienTich === '' ||
        Gia === undefined ||
        Gia === ''
      ) {
        await cleanupUploadedFiles(uploadedFiles);
        return errorResponse(
          res,
          'Vui lòng nhập đầy đủ thông tin phòng trọ!',
          400
        );
      }

      const maKhuNum = Number(MaKhu);
      const dienTichNum = Number(DienTich);
      const giaNum = Number(Gia);
      const soNguoiRaw =
        SoNguoiToiDa === undefined ||
        SoNguoiToiDa === null ||
        String(SoNguoiToiDa).trim() === ''
          ? 2
          : Number(SoNguoiToiDa);

      if (
        !Number.isInteger(maKhuNum) ||
        maKhuNum <= 0 ||
        !Number.isFinite(dienTichNum) ||
        dienTichNum <= 0 ||
        !Number.isFinite(giaNum) ||
        giaNum < 0
      ) {
        await cleanupUploadedFiles(uploadedFiles);
        return errorResponse(
          res,
          'Thông tin khu trọ, diện tích (> 0) hoặc giá thuê (>= 0) không hợp lệ!',
          400
        );
      }

      if (!Number.isInteger(soNguoiRaw) || soNguoiRaw < 1) {
        await cleanupUploadedFiles(uploadedFiles);
        return errorResponse(
          res,
          'Số người tối đa phải là số nguyên lớn hơn hoặc bằng 1!',
          400
        );
      }

      const targetTrangThai = TrangThai ? String(TrangThai).trim() : 'Trong';
      if (!MANUAL_ALLOWED_STATUSES.includes(targetTrangThai)) {
        await cleanupUploadedFiles(uploadedFiles);
        return errorResponse(
          res,
          'Khi tạo phòng mới chỉ được chọn trạng thái Còn trống (Trong) hoặc Bảo trì (BaoTri)!',
          400
        );
      }

      const parsedTI = safeParseJsonArray(TienIchIds);
      if (!parsedTI.valid) {
        await cleanupUploadedFiles(uploadedFiles);
        logServerWarn('PhongTroController.createPhong', req, 'INVALID_TIENICH_JSON');
        return errorResponse(res, 'Danh sách tiện ích không hợp lệ!', 400);
      }

      const { error, status } = await this.checkKhuTroPermission(
        maKhuNum,
        req.user,
        req,
        { allowArchived: false }
      );
      if (error) {
        await cleanupUploadedFiles(uploadedFiles);
        return errorResponse(res, error, status);
      }

      const cleanTenPhong = String(TenPhong).trim();
      const isDup = await PhongTroModel.checkDuplicateTenPhong(
        maKhuNum,
        cleanTenPhong
      );
      if (isDup) {
        await cleanupUploadedFiles(uploadedFiles);
        return errorResponse(
          res,
          `Phòng "${cleanTenPhong}" đã tồn tại trong khu trọ này!`,
          400
        );
      }

      const conn = await db.getConnection();
      let newMaPhong;
      try {
        await conn.beginTransaction();

        newMaPhong = await PhongTroModel.create(
          {
            MaKhu: maKhuNum,
            TenPhong: cleanTenPhong,
            DienTich: dienTichNum,
            Gia: giaNum,
            SoNguoiToiDa: soNguoiRaw,
            TrangThai: targetTrangThai,
          },
          conn
        );

        if (parsedTI.data.length > 0) {
          await ChiTietTienIchModel.replaceByMaPhong(
            newMaPhong,
            parsedTI.data,
            conn
          );
        }

        if (uploadedFiles.length > 0) {
          const rawIdx = Number(MainImageIndex);
          const safeMainIdx =
            Number.isInteger(rawIdx) &&
            rawIdx >= 0 &&
            rawIdx < uploadedFiles.length
              ? rawIdx
              : 0;

          for (let i = 0; i < uploadedFiles.length; i++) {
            await AnhPhongModel.create(
              {
                MaPhong: newMaPhong,
                DuongDan: uploadedFiles[i].path,
                AnhChinh: i === safeMainIdx ? 1 : 0,
              },
              conn
            );
          }
        }

        await conn.commit();
      } catch (txError) {
        await conn.rollback();
        throw txError;
      } finally {
        conn.release();
      }

      const createdRoom = await PhongTroModel.getById(newMaPhong);
      return successResponse(
        res,
        'Thêm phòng trọ mới thành công!',
        createdRoom,
        201
      );
    } catch (error) {
      await cleanupUploadedFiles(uploadedFiles);
      logServerError('PhongTroController.createPhong', req, error);
      if (error && (error.code === 'ER_DUP_ENTRY' || error.errno === 1062)) {
        return errorResponse(
          res,
          'Tên phòng này đã tồn tại trong khu trọ!',
          400
        );
      }
      if (
        error &&
        (error.code === 'ER_NO_REFERENCED_ROW_2' || error.errno === 1452)
      ) {
        return errorResponse(
          res,
          'Khu trọ hoặc tiện ích được chọn không tồn tại trong hệ thống!',
          400
        );
      }
      return errorResponse(res, GENERIC_SERVER_ERROR_MESSAGE, 500);
    }
  }

  // 5. [PUT] /api/phong-tro/phong/:maPhong (Transaction + chỉ xóa Cloudinary sau commit)
  async updatePhong(req, res) {
    const uploadedFiles = req.files || [];
    try {
      const maPhong = Number(req.params.maPhong);
      if (!Number.isInteger(maPhong) || maPhong <= 0) {
        await cleanupUploadedFiles(uploadedFiles);
        return errorResponse(res, 'Thông tin phòng trọ không hợp lệ!', 400);
      }

      const currentRoom = await PhongTroModel.getById(maPhong, {
        includeDeleted: true,
      });
      if (!currentRoom) {
        await cleanupUploadedFiles(uploadedFiles);
        logServerWarn('PhongTroController.updatePhong', req, 'ROOM_NOT_FOUND', {
          maPhong,
        });
        return errorResponse(res, GENERIC_ROOM_ACCESS_ERROR, 404);
      }

      const permCurrent = await this.checkKhuTroPermission(
        currentRoom.MaKhu,
        req.user,
        req,
        { allowArchived: true }
      );
      if (permCurrent.error) {
        await cleanupUploadedFiles(uploadedFiles);
        return errorResponse(
          res,
          permCurrent.status === 404
            ? GENERIC_ROOM_ACCESS_ERROR
            : permCurrent.error,
          permCurrent.status
        );
      }

      if (currentRoom.DeletedAt !== null) {
        await cleanupUploadedFiles(uploadedFiles);
        return errorResponse(
          res,
          'Phòng này đang nằm trong mục Lưu trữ. Vui lòng khôi phục trước khi chỉnh sửa!',
          400
        );
      }

      const body = req.body || {};
      const targetMaKhu = Number(body.MaKhu || currentRoom.MaKhu);
      if (!Number.isInteger(targetMaKhu) || targetMaKhu <= 0) {
        await cleanupUploadedFiles(uploadedFiles);
        return errorResponse(res, 'Thông tin khu trọ không hợp lệ!', 400);
      }

      if (
        targetMaKhu !== Number(currentRoom.MaKhu) &&
        SYSTEM_MANAGED_STATUSES.includes(currentRoom.TrangThai)
      ) {
        await cleanupUploadedFiles(uploadedFiles);
        return errorResponse(
          res,
          'Không thể chuyển cơ sở cho phòng đang có khách thuê hoặc đang giữ cọc!',
          400
        );
      }

      const permTarget = await this.checkKhuTroPermission(
        targetMaKhu,
        req.user,
        req,
        { allowArchived: false }
      );
      if (permTarget.error) {
        await cleanupUploadedFiles(uploadedFiles);
        return errorResponse(res, permTarget.error, permTarget.status);
      }

      const {
        TenPhong,
        DienTich,
        Gia,
        SoNguoiToiDa,
        TrangThai,
        TienIchIds,
        DeletedMaAnhs,
        MainMaAnh,
        NewMainIndex,
      } = body;

      if (
        !TenPhong ||
        !String(TenPhong).trim() ||
        DienTich === undefined ||
        DienTich === '' ||
        Gia === undefined ||
        Gia === ''
      ) {
        await cleanupUploadedFiles(uploadedFiles);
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
        await cleanupUploadedFiles(uploadedFiles);
        return errorResponse(
          res,
          'Diện tích (> 0) hoặc giá thuê (>= 0) phòng không hợp lệ!',
          400
        );
      }

      let soNguoiNum = undefined;
      if (
        SoNguoiToiDa !== undefined &&
        SoNguoiToiDa !== null &&
        String(SoNguoiToiDa).trim() !== ''
      ) {
        soNguoiNum = Number(SoNguoiToiDa);
        if (!Number.isInteger(soNguoiNum) || soNguoiNum < 1) {
          await cleanupUploadedFiles(uploadedFiles);
          return errorResponse(
            res,
            'Số người tối đa phải là số nguyên lớn hơn hoặc bằng 1!',
            400
          );
        }
      }

      const nextTrangThai = TrangThai
        ? String(TrangThai).trim()
        : currentRoom.TrangThai;

      if (nextTrangThai !== currentRoom.TrangThai) {
        if (SYSTEM_MANAGED_STATUSES.includes(currentRoom.TrangThai)) {
          await cleanupUploadedFiles(uploadedFiles);
          return errorResponse(
            res,
            'Phòng đang có khách thuê hoặc đang giữ cọc, không thể đổi trạng thái thủ công!',
            400
          );
        }
        if (SYSTEM_MANAGED_STATUSES.includes(nextTrangThai)) {
          await cleanupUploadedFiles(uploadedFiles);
          return errorResponse(
            res,
            'Không thể chuyển thủ công sang trạng thái Đang thuê hoặc Đã đặt cọc! Trạng thái này được hệ thống cập nhật tự động theo Hợp đồng / Đặt cọc.',
            400
          );
        }
        if (!MANUAL_ALLOWED_STATUSES.includes(nextTrangThai)) {
          await cleanupUploadedFiles(uploadedFiles);
          return errorResponse(res, 'Trạng thái phòng không hợp lệ!', 400);
        }
      }

      const parsedTI = safeParseJsonArray(TienIchIds);
      const parsedDeleted = safeParseJsonArray(DeletedMaAnhs);
      if (!parsedTI.valid || !parsedDeleted.valid) {
        await cleanupUploadedFiles(uploadedFiles);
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
        await cleanupUploadedFiles(uploadedFiles);
        return errorResponse(
          res,
          `Tên phòng "${cleanTenPhong}" đã tồn tại trong khu trọ này!`,
          400
        );
      }

      const cloudUrlsToDeleteAfterCommit = [];
      const conn = await db.getConnection();
      try {
        await conn.beginTransaction();

        await PhongTroModel.update(
          maPhong,
          {
            MaKhu: targetMaKhu,
            TenPhong: cleanTenPhong,
            DienTich: dienTichNum,
            Gia: giaNum,
            SoNguoiToiDa: soNguoiNum,
            TrangThai: nextTrangThai,
          },
          conn
        );

        await ChiTietTienIchModel.replaceByMaPhong(maPhong, parsedTI.data, conn);

        for (const rawIdAnh of parsedDeleted.data) {
          const idAnh = Number(rawIdAnh);
          if (!Number.isInteger(idAnh) || idAnh <= 0) continue;
          const imgRecord = await AnhPhongModel.getById(idAnh, conn);
          if (imgRecord && Number(imgRecord.MaPhong) === maPhong) {
            if (imgRecord.DuongDan) {
              cloudUrlsToDeleteAfterCommit.push(imgRecord.DuongDan);
            }
            await AnhPhongModel.deleteById(idAnh, conn);
          }
        }

        const insertedMaAnhs = [];
        for (const file of uploadedFiles) {
          const newMaAnh = await AnhPhongModel.create(
            {
              MaPhong: maPhong,
              DuongDan: file.path,
              AnhChinh: 0,
            },
            conn
          );
          insertedMaAnhs.push(newMaAnh);
        }

        let mainSet = false;
        const mainMaAnhNum = Number(MainMaAnh);
        if (Number.isInteger(mainMaAnhNum) && mainMaAnhNum > 0) {
          mainSet = await AnhPhongModel.setMainImageAtomic(
            maPhong,
            mainMaAnhNum,
            conn
          );
        } else if (
          NewMainIndex !== undefined &&
          NewMainIndex !== null &&
          String(NewMainIndex).trim() !== '' &&
          Number(NewMainIndex) >= 0 &&
          insertedMaAnhs[Number(NewMainIndex)]
        ) {
          mainSet = await AnhPhongModel.setMainImageAtomic(
            maPhong,
            insertedMaAnhs[Number(NewMainIndex)],
            conn
          );
        }

        if (!mainSet) {
          await AnhPhongModel.ensureHasMainImage(maPhong, conn);
        }

        await conn.commit();
      } catch (txError) {
        await conn.rollback();
        throw txError;
      } finally {
        conn.release();
      }

      if (cloudUrlsToDeleteAfterCommit.length > 0) {
        await Promise.allSettled(
          cloudUrlsToDeleteAfterCommit.map((url) =>
            deleteImageFromCloudinary(url)
          )
        );
      }

      const updatedRoom = await PhongTroModel.getById(maPhong);
      return successResponse(
        res,
        'Cập nhật phòng trọ thành công!',
        updatedRoom
      );
    } catch (error) {
      await cleanupUploadedFiles(uploadedFiles);
      logServerError('PhongTroController.updatePhong', req, error);
      if (error && (error.code === 'ER_DUP_ENTRY' || error.errno === 1062)) {
        return errorResponse(
          res,
          'Tên phòng này đã tồn tại trong khu trọ!',
          400
        );
      }
      if (
        error &&
        (error.code === 'ER_NO_REFERENCED_ROW_2' || error.errno === 1452)
      ) {
        return errorResponse(
          res,
          'Khu trọ hoặc tiện ích được chọn không tồn tại trong hệ thống!',
          400
        );
      }
      return errorResponse(res, GENERIC_SERVER_ERROR_MESSAGE, 500);
    }
  }

  // 6. [DELETE] /api/phong-tro/phong/:maPhong (Phân nhánh Xóa mềm vs Xóa cứng an toàn Cloudinary)
  async deletePhong(req, res) {
    try {
      const maPhong = Number(req.params.maPhong);
      if (!Number.isInteger(maPhong) || maPhong <= 0) {
        return errorResponse(res, 'Thông tin phòng trọ không hợp lệ!', 400);
      }

      const room = await PhongTroModel.getById(maPhong, { includeDeleted: true });
      if (!room) {
        logServerWarn('PhongTroController.deletePhong', req, 'ROOM_NOT_FOUND', {
          maPhong,
        });
        return errorResponse(res, GENERIC_ROOM_ACCESS_ERROR, 404);
      }

      const { error, status } = await this.checkKhuTroPermission(
        room.MaKhu,
        req.user,
        req,
        { allowArchived: true }
      );
      if (error) {
        return errorResponse(
          res,
          status === 404 ? GENERIC_ROOM_ACCESS_ERROR : error,
          status
        );
      }

      if (room.DeletedAt !== null) {
        return errorResponse(res, 'Phòng trọ này đã nằm trong mục Lưu trữ!', 400);
      }

      const activeState = await PhongTroModel.hasActiveContractOrBooking(maPhong);
      if (
        SYSTEM_MANAGED_STATUSES.includes(room.TrangThai) ||
        activeState.hasActive
      ) {
        return errorResponse(
          res,
          'Không thể xóa phòng đang có khách thuê, hợp đồng chờ hiệu lực hoặc đơn đặt cọc đang xử lý!',
          400
        );
      }

      const { hasLinked } = await PhongTroModel.hasAnyLinkedData(maPhong);

      if (hasLinked) {
        const softRes = await PhongTroModel.softDelete(maPhong);
        if (!softRes.softDeleted) {
          if (softRes.reason === 'ROOM_BUSY') {
            return errorResponse(
              res,
              'Không thể lưu trữ phòng đang có hợp đồng hiệu lực hoặc đơn đặt cọc!',
              400
            );
          }
          return errorResponse(res, 'Không thể lưu trữ phòng trọ này!', 400);
        }

        return successResponse(
          res,
          `Phòng "${room.TenPhong}" đã có lịch sử Hợp đồng, Điện nước hoặc Đặt phòng nên đã được chuyển sang mục Lưu trữ để bảo toàn dữ liệu!`,
          { mode: 'soft', MaPhong: maPhong }
        );
      }

      // Phòng trắng chưa có lịch sử -> Xóa cứng an toàn trong Transaction + FOR UPDATE
      const hardRes = await PhongTroModel.hardDelete(maPhong);
      if (hardRes.reason === 'ROOM_BUSY') {
        return errorResponse(
          res,
          'Không thể xóa phòng đang có hợp đồng hiệu lực hoặc đơn đặt cọc!',
          400
        );
      }
      if (hardRes.hasLinked) {
        const softRes = await PhongTroModel.softDelete(maPhong);
        if (softRes.softDeleted) {
          return successResponse(
            res,
            `Phòng "${room.TenPhong}" đã phát sinh lịch sử nên được chuyển sang mục Lưu trữ!`,
            { mode: 'soft', MaPhong: maPhong }
          );
        }
        return errorResponse(
          res,
          'Không thể xóa phòng vì đang có dữ liệu liên quan!',
          400
        );
      }

      const roomImages = hardRes?.roomImages || [];
      if (roomImages.length > 0) {
        await Promise.allSettled(
          roomImages.map((img) => deleteImageFromCloudinary(img.DuongDan))
        );
      }

      return successResponse(
        res,
        'Đã xóa vĩnh viễn phòng trọ và hình ảnh trên Cloud thành công!',
        { mode: 'hard', MaPhong: maPhong }
      );
    } catch (error) {
      logServerError('PhongTroController.deletePhong', req, error);
      if (
        error &&
        (error.errno === 1451 || error.code === 'ER_ROW_IS_REFERENCED_2')
      ) {
        return errorResponse(
          res,
          'Phòng đang có dữ liệu ràng buộc lịch sử, vui lòng thử lại để chuyển vào mục Lưu trữ!',
          400
        );
      }
      return errorResponse(res, GENERIC_SERVER_ERROR_MESSAGE, 500);
    }
  }

  // 7. [PATCH] /api/phong-tro/phong/:maPhong/restore
  async restorePhong(req, res) {
    try {
      const maPhong = Number(req.params.maPhong);
      if (!Number.isInteger(maPhong) || maPhong <= 0) {
        return errorResponse(res, 'Thông tin phòng trọ không hợp lệ!', 400);
      }

      const room = await PhongTroModel.getById(maPhong, { includeDeleted: true });
      if (!room) {
        return errorResponse(res, GENERIC_ROOM_ACCESS_ERROR, 404);
      }

      const { error, status } = await this.checkKhuTroPermission(
        room.MaKhu,
        req.user,
        req,
        { allowArchived: true }
      );
      if (error) {
        return errorResponse(
          res,
          status === 404 ? GENERIC_ROOM_ACCESS_ERROR : error,
          status
        );
      }

      const restoreRes = await PhongTroModel.restore(maPhong);
      if (!restoreRes.restored) {
        if (restoreRes.reason === 'NOT_FOUND') {
          return errorResponse(res, GENERIC_ROOM_ACCESS_ERROR, 404);
        }
        if (restoreRes.reason === 'NOT_ARCHIVED') {
          return errorResponse(res, 'Phòng trọ này hiện đang hoạt động!', 400);
        }
        if (restoreRes.reason === 'PARENT_KHU_ARCHIVED') {
          return errorResponse(
            res,
            'Cơ sở chứa phòng này đang nằm trong mục Lưu trữ. Vui lòng khôi phục cơ sở trước!',
            400
          );
        }
        if (restoreRes.reason === 'DUPLICATE_NAME') {
          return errorResponse(
            res,
            `Không thể khôi phục vì trong cơ sở đã có phòng đang hoạt động trùng tên "${restoreRes.TenPhong}"!`,
            409
          );
        }
        return errorResponse(res, 'Không thể khôi phục phòng trọ này!', 400);
      }

      const restored = await PhongTroModel.getById(maPhong);
      return successResponse(
        res,
        'Đã khôi phục phòng trọ thành công!',
        restored
      );
    } catch (error) {
      logServerError('PhongTroController.restorePhong', req, error);
      return errorResponse(res, GENERIC_SERVER_ERROR_MESSAGE, 500);
    }
  }

  // 8. [GET] /api/phong-tro/public/home-init
  async getPublicHomeInit(req, res) {
    try {
      const [khuList, tienIchRaw, quanLyList] = await Promise.all([
        KhuTroModel.getAll({ status: 'active', onlyHoatDong: true }),
        TienIchModel.getAll({ status: 'active' }),
        NguoiDungModel.getDanhSachQuanLy(),
      ]);

      const tienIchList = (tienIchRaw || []).filter(
        (ti) => ti.TrangThai !== 'NgungSuDung'
      );
      const { tenChuTro, sdtChuTro } = this.extractOwnerContact(quanLyList);

      const maKhuIds = khuList.map((k) => Number(k.MaKhu));
      const allRooms =
        maKhuIds.length > 0
          ? await PhongTroModel.getByMaKhuIds(maKhuIds, { status: 'active' })
          : [];

      const formattedKhuTro = khuList.map((khu) => {
        const ql = quanLyList.find((u) => Number(u.MaND) === Number(khu.MaND));
        const roomsInKhu = allRooms.filter(
          (r) => Number(r.MaKhu) === Number(khu.MaKhu)
        );
        const soPhongTrong = roomsInKhu.filter(
          (r) => r.TrangThai === 'Trong'
        ).length;

        return {
          MaKhu: khu.MaKhu,
          MaND: khu.MaND,
          TenKhu: khu.TenKhu,
          DiaChi: khu.DiaChi,
          MoTa: khu.MoTa || '',
          TenQuanLy: ql ? ql.HoTen : 'Ban quản lý',
          SDTQuanLy: ql && ql.SDT ? this.safeDecryptPhone(ql.SDT) : null,
          TenChuTro: tenChuTro || null,
          SDTChuTro: sdtChuTro || null,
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

  // 9. [GET] /api/phong-tro/public/phong
  async getPublicPhongList(req, res) {
    try {
      const { maKhu, mucGia, dienTich } = req.query || {};

      const allKhus = await KhuTroModel.getAll({
        status: 'active',
        onlyHoatDong: true,
      });
      const maKhuIds = allKhus.map((k) => Number(k.MaKhu));
      const allRooms =
        maKhuIds.length > 0
          ? await PhongTroModel.getByMaKhuIds(maKhuIds, { status: 'active' })
          : [];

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

  // 10. [GET] /api/phong-tro/public/phong/:maPhong
  async getPublicPhongDetail(req, res) {
    try {
      const maPhong = Number(req.params.maPhong);
      if (!Number.isInteger(maPhong) || maPhong <= 0) {
        return errorResponse(res, 'Thông tin phòng trọ không hợp lệ!', 400);
      }

      const room = await PhongTroModel.getById(maPhong, {
        includeDeleted: false,
      });
      if (!room) {
        return errorResponse(res, 'Không tìm thấy phòng trọ này!', 404);
      }

      const khuTro = await KhuTroModel.getById(room.MaKhu, {
        includeDeleted: false,
      });
      if (!khuTro || khuTro.TrangThai !== 'HoatDong') {
        return errorResponse(res, 'Không tìm thấy phòng trọ này!', 404);
      }

      const [images, chiTietTI, allTienIch, giaDienNuoc, quanLyList] =
        await Promise.all([
          PhongTroModel.getAnhByMaPhongList([maPhong]),
          ChiTietTienIchModel.getByMaPhong(maPhong),
          TienIchModel.getAll({ status: 'active' }),
          PhongTroModel.getLatestGiaDienNuoc(room.MaKhu),
          NguoiDungModel.getDanhSachQuanLy(),
        ]);

      const ql =
        (quanLyList || []).find((u) => Number(u.MaND) === Number(khuTro.MaND)) ||
        (await NguoiDungModel.findById(khuTro.MaND));
      const { tenChuTro, sdtChuTro } = this.extractOwnerContact(quanLyList);

      const maTIList = chiTietTI.map((ct) => Number(ct.MaTI));
      const roomTienIch = allTienIch.filter(
        (ti) =>
          ti.TrangThai !== 'NgungSuDung' && maTIList.includes(Number(ti.MaTI))
      );
      const mainImgObj =
        images.find((img) => Number(img.AnhChinh) === 1) || images[0];
      const statusMeta = this.resolveRoomStatusMeta(room.TrangThai);
      const sdtQuanLy = ql && ql.SDT ? this.safeDecryptPhone(ql.SDT) : null;

      return successResponse(res, 'Lấy chi tiết phòng thành công!', {
        ...room,
        SoNguoiToiDa: Number(room.SoNguoiToiDa || 2),
        MaTin: Number(room.MaPhong),
        TrangThai: 'DangHienThi',
        TrangThaiPhong: statusMeta.TrangThaiPhong,
        NhanTrangThai: statusMeta.NhanTrangThai,
        MauTrangThai: statusMeta.MauTrangThai,
        CoTheDatCoc: statusMeta.CoTheDatCoc,
        TenKhu: khuTro.TenKhu,
        DiaChi: khuTro.DiaChi,
        MoTaKhu: khuTro.MoTa || '',
        TenQuanLy: ql ? ql.HoTen : 'Ban quản lý',
        SDTQuanLy: sdtQuanLy,
        TenChuTro: tenChuTro || (ql ? ql.HoTen : 'Chủ trọ'),
        SDTChuTro: sdtChuTro || sdtQuanLy || '',
        TenNguoiLienHe: ql ? ql.HoTen : 'Ban quản lý',
        SDTLienHe: sdtQuanLy,
        EmailLienHe: ql ? ql.Email : null,
        AnhDaiDien: mainImgObj ? mainImgObj.DuongDan : null,
        DanhSachAnh: images,
        AnhPhongList: images,
        TienIch: roomTienIch,
        DanhSachTienIch: roomTienIch,
        GiaDienNuoc: giaDienNuoc
          ? {
              MaGia: giaDienNuoc.MaGia,
              MaKhu: giaDienNuoc.MaKhu,
              GiaDien: Number(giaDienNuoc.GiaDien),
              GiaNuoc: Number(giaDienNuoc.GiaNuoc),
              NgayApDung: giaDienNuoc.NgayApDung,
            }
          : null,
      });
    } catch (error) {
      logServerError('PhongTroController.getPublicPhongDetail', req, error);
      return errorResponse(res, GENERIC_SERVER_ERROR_MESSAGE, 500);
    }
  }

  // 11. [GET] /api/phong-tro/public/home-data
  async getHomeData(req, res) {
    try {
      const [
        khuList,
        tienIchRaw,
        phiDichVuRows,
        giaDienNuocRow,
        quanLyList,
      ] = await Promise.all([
        KhuTroModel.getAll({ status: 'active', onlyHoatDong: true }).catch(
          (err) => {
            logServerError('PhongTroController.getHomeData.khuTro', req, err);
            return [];
          }
        ),
        TienIchModel.getAll({ status: 'active' }).catch((err) => {
          logServerError('PhongTroController.getHomeData.tienIch', req, err);
          return [];
        }),
        PhiDichVuModel.getAll({
          status: 'active',
          trangThai: 'DangApDung',
        }).catch((err) => {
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

      const tienIchList = (tienIchRaw || []).filter(
        (ti) => ti.TrangThai !== 'NgungSuDung'
      );
      const { tenChuTro, sdtChuTro } = this.extractOwnerContact(quanLyList);

      const maKhuIds = khuList.map((k) => Number(k.MaKhu));
      const allRooms =
        maKhuIds.length > 0
          ? await PhongTroModel.getByMaKhuIds(maKhuIds, { status: 'active' })
          : [];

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
          ? ql.HoTen || ql.TenND || ql.HoVaTen || ql.TenTK || 'Ban quản lý'
          : 'Ban quản lý';

        return {
          MaKhu: khu.MaKhu,
          MaND: khu.MaND,
          TenKhu: khu.TenKhu,
          DiaChi: khu.DiaChi,
          MoTa: khu.MoTa || '',
          TenQuanLy: tenQuanLy,
          SDTQuanLy: sdtQuanLy,
          TenChuTro: tenChuTro || null,
          SDTChuTro: sdtChuTro || null,
          TongSoPhong: roomsInKhu.length,
          SoPhongTrong: soPhongTrong,
        };
      });

      const phongList = await this.buildHomeRoomList(
        allRooms,
        khuList,
        tienIchList,
        quanLyList,
        req
      );

      const phiDichVu = (phiDichVuRows || []).map((dv) => ({
        MaDV: dv.MaDV,
        MaKhu: dv.MaKhu,
        TenKhu: dv.TenKhu || null,
        TenDV: dv.TenDV,
        NhomDichVu: dv.NhomDichVu || 'Khac',
        DonGia: Number(dv.DonGia),
        DonViTinh: dv.DonViTinh || '',
        CachTinh: dv.CachTinh || 'TheoPhong',
        MoTa: dv.MoTa || '',
      }));

      const giaDienNuoc = giaDienNuocRow
        ? {
            MaGia: giaDienNuocRow.MaGia,
            MaKhu: giaDienNuocRow.MaKhu ?? null,
            GiaDien: Number(giaDienNuocRow.GiaDien),
            GiaNuoc: Number(giaDienNuocRow.GiaNuoc),
            NgayApDung: giaDienNuocRow.NgayApDung,
            GhiChu: giaDienNuocRow.GhiChu || null,
          }
        : {
            MaGia: 1,
            MaKhu: null,
            GiaDien: 3500,
            GiaNuoc: 15000,
            NgayApDung: new Date().toISOString().split('T')[0],
            GhiChu: null,
          };

      return successResponse(res, 'Lấy dữ liệu trang chủ thành công!', {
        tinDang: phongList,
        phongList,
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
  restorePhong: controller.restorePhong.bind(controller),
  getPublicHomeInit: controller.getPublicHomeInit.bind(controller),
  getPublicPhongList: controller.getPublicPhongList.bind(controller),
  getPublicPhongDetail: controller.getPublicPhongDetail.bind(controller),
  getHomeData: controller.getHomeData.bind(controller),
};