// server/src/app/controllers/dichVu.controller.js
const PhiDichVuModel = require('../models/phiDichVu.model');
const ChiTietPhiDichVuModel = require('../models/chiTietPhiDichVu.model');
const KhuTroModel = require('../models/khuTro.model');

const GENERIC_SERVER_ERROR_MESSAGE =
  'Hệ thống tạm thời chưa thể xử lý yêu cầu, vui lòng thử lại sau!';

const VALID_CACH_TINH = ['TheoPhong', 'TheoNguoi', 'TheoSoLuong'];
const VALID_TRANG_THAI = ['DangApDung', 'NgungApDung'];

function normalizeStatusQuery(raw) {
  if (raw === 'archived' || raw === 'all') return raw;
  return 'active';
}

function parseMaKhuInput(raw) {
  if (raw === undefined) {
    return { provided: false, valid: true, value: null };
  }
  if (raw === null || raw === '' || raw === 'GLOBAL' || raw === 0 || raw === '0') {
    return { provided: true, valid: true, value: null };
  }
  const num = Number(raw);
  if (Number.isInteger(num) && num > 0) {
    return { provided: true, valid: true, value: num };
  }
  return { provided: true, valid: false, value: null };
}

function sanitizeKhuList(list = []) {
  return (list || []).map(({ MatKhau, MaMoCua, ...rest }) => rest);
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

async function getScopeForUser(user) {
  const quyen = user?.quyen || user?.Quyen || '';
  const maND = Number(user?.maND || user?.MaND || 0);

  if (quyen === 'ChuTro') {
    const [activeKhus, allKhus] = await Promise.all([
      KhuTroModel.getAll({ status: 'active' }),
      KhuTroModel.getAll({ status: 'all' }),
    ]);
    return {
      quyen,
      maND,
      activeKhus: sanitizeKhuList(activeKhus),
      allKhuIds: allKhus.map((k) => Number(k.MaKhu)),
      activeKhuIds: activeKhus.map((k) => Number(k.MaKhu)),
    };
  }

  if (quyen === 'QuanLy' && maND > 0) {
    const [activeKhus, allKhus] = await Promise.all([
      KhuTroModel.getByMaND(maND, { status: 'active' }),
      KhuTroModel.getByMaND(maND, { status: 'all' }),
    ]);
    return {
      quyen,
      maND,
      activeKhus: sanitizeKhuList(activeKhus),
      allKhuIds: allKhus.map((k) => Number(k.MaKhu)),
      activeKhuIds: activeKhus.map((k) => Number(k.MaKhu)),
    };
  }

  return {
    quyen: '',
    maND: 0,
    activeKhus: [],
    allKhuIds: [],
    activeKhuIds: [],
  };
}

// Kiểm tra quyền ghi (Thêm/Sửa/Xóa/Khôi phục) theo MaKhu mục tiêu
async function validateBranchWriteScope(
  targetMaKhu,
  user,
  req,
  { requireActiveKhu = true } = {}
) {
  const quyen = user?.quyen || user?.Quyen || '';
  const maND = Number(user?.maND || user?.MaND || 0);

  if (!['ChuTro', 'QuanLy'].includes(quyen)) {
    return {
      error: 'Bạn không có quyền thực hiện thao tác này!',
      status: 403,
      khuTro: null,
    };
  }

  // Dịch vụ chung toàn hệ thống (MaKhu = NULL) chỉ Chủ trọ được chỉnh sửa
  if (targetMaKhu === null) {
    if (quyen !== 'ChuTro') {
      logServerWarn('DichVuController.validateBranchWriteScope', req, 'FORBIDDEN_GLOBAL');
      return {
        error:
          'Chỉ Chủ trọ mới có quyền thêm, sửa hoặc xóa phí dịch vụ áp dụng chung toàn hệ thống!',
        status: 403,
        khuTro: null,
      };
    }
    return { error: null, status: 200, khuTro: null };
  }

  const khuTro = await KhuTroModel.getById(targetMaKhu, { includeDeleted: true });
  if (!khuTro) {
    return {
      error: 'Không tìm thấy cơ sở được chọn!',
      status: 404,
      khuTro: null,
    };
  }

  if (quyen === 'QuanLy' && Number(khuTro.MaND) !== maND) {
    logServerWarn(
      'DichVuController.validateBranchWriteScope',
      req,
      'FORBIDDEN_OTHER_BRANCH',
      { targetMaKhu }
    );
    return {
      error: 'Bạn chỉ có quyền quản lý phí dịch vụ thuộc cơ sở mình phụ trách!',
      status: 403,
      khuTro: null,
    };
  }

  if (requireActiveKhu && khuTro.DeletedAt !== null) {
    return {
      error:
        'Cơ sở được chọn đang nằm trong mục Lưu trữ. Vui lòng khôi phục cơ sở trước!',
      status: 400,
      khuTro,
    };
  }

  return { error: null, status: 200, khuTro };
}

const DichVuController = {
  // 1. [GET] /api/dich-vu (?search=&status=active|archived|all&maKhu=&nhomDichVu=&cachTinh=&trangThai=)
  //    & [GET] /api/dich-vu/public
  getDanhSachDichVu: async (req, res) => {
    try {
      const isPublic = !req.user;
      const {
        search = '',
        maKhu = '',
        nhomDichVu = '',
        cachTinh = '',
        trangThai = '',
      } = req.query || {};

      const status = isPublic
        ? 'active'
        : normalizeStatusQuery(req.query?.status);
      const effectiveTrangThai = isPublic ? 'DangApDung' : trangThai;

      let scope = null;
      let allowedMaKhuIds = null;

      if (!isPublic) {
        scope = await getScopeForUser(req.user);
        if (scope.quyen === 'QuanLy') {
          allowedMaKhuIds = scope.allKhuIds;
          if (
            maKhu &&
            maKhu !== 'ALL' &&
            maKhu !== 'GLOBAL' &&
            Number(maKhu) > 0 &&
            !scope.allKhuIds.includes(Number(maKhu))
          ) {
            return res.status(403).json({
              success: false,
              message: 'Bạn không có quyền xem phí dịch vụ của cơ sở này!',
            });
          }
        }
      }

      const [dsDichVu, dsChiTiet] = await Promise.all([
        PhiDichVuModel.getAll({
          search,
          status,
          maKhu,
          nhomDichVu,
          cachTinh,
          trangThai: effectiveTrangThai,
          allowedMaKhuIds,
        }),
        isPublic ? Promise.resolve([]) : ChiTietPhiDichVuModel.getAll(),
      ]);

      const data = dsDichVu.map((dv) => {
        const assignedAll = (dsChiTiet || []).filter(
          (ct) => Number(ct.MaDV) === Number(dv.MaDV)
        );
        const assignedActive = assignedAll.filter(
          (ct) => ct.TrangThaiHopDong === 'ConHieuLuc'
        );

        const canEdit = isPublic
          ? false
          : scope.quyen === 'ChuTro' ||
            (dv.MaKhu !== null && scope.allKhuIds.includes(Number(dv.MaKhu)));

        return {
          ...dv,
          DonGia: Number(dv.DonGia),
          NhomDichVu: dv.NhomDichVu || 'Khac',
          CachTinh: dv.CachTinh || 'TheoPhong',
          TrangThai: dv.TrangThai || 'DangApDung',
          PhamViApDung: dv.MaKhu === null ? 'ToanHeThong' : 'RiengCoSo',
          TenPhamVi: dv.MaKhu === null ? 'Toàn hệ thống' : dv.TenKhu || `Cơ sở #${dv.MaKhu}`,
          ...(isPublic
            ? {}
            : {
                SoHopDongApDung: assignedActive.length,
                TongHopDongLichSu: assignedAll.length,
                CoTheChinhSua: canEdit,
              }),
        };
      });

      return res.status(200).json({
        success: true,
        data,
        ...(isPublic ? {} : { khuTroList: scope.activeKhus }),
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

      const dichVu = await PhiDichVuModel.getById(maDV, { includeDeleted: true });
      if (!dichVu) {
        return res.status(404).json({
          success: false,
          message: 'Không tìm thấy phí dịch vụ này.',
        });
      }

      const scope = await getScopeForUser(req.user);
      if (
        scope.quyen === 'QuanLy' &&
        dichVu.MaKhu !== null &&
        !scope.allKhuIds.includes(Number(dichVu.MaKhu))
      ) {
        return res.status(404).json({
          success: false,
          message: 'Không tìm thấy phí dịch vụ này.',
        });
      }

      const dsChiTiet = await ChiTietPhiDichVuModel.getByMaDV(maDV);
      const soConHieuLuc = (dsChiTiet || []).filter(
        (ct) => ct.TrangThaiHopDong === 'ConHieuLuc'
      ).length;

      const canEdit =
        scope.quyen === 'ChuTro' ||
        (dichVu.MaKhu !== null && scope.allKhuIds.includes(Number(dichVu.MaKhu)));

      return res.status(200).json({
        success: true,
        data: {
          ...dichVu,
          DonGia: Number(dichVu.DonGia),
          NhomDichVu: dichVu.NhomDichVu || 'Khac',
          CachTinh: dichVu.CachTinh || 'TheoPhong',
          TrangThai: dichVu.TrangThai || 'DangApDung',
          PhamViApDung: dichVu.MaKhu === null ? 'ToanHeThong' : 'RiengCoSo',
          TenPhamVi:
            dichVu.MaKhu === null
              ? 'Toàn hệ thống'
              : dichVu.TenKhu || `Cơ sở #${dichVu.MaKhu}`,
          SoHopDongApDung: soConHieuLuc,
          TongHopDongLichSu: (dsChiTiet || []).length,
          CoTheChinhSua: canEdit,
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
      const {
        MaKhu,
        TenDV,
        NhomDichVu,
        DonGia,
        DonViTinh,
        CachTinh,
        MoTa,
        TrangThai,
      } = req.body || {};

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

      const parsedKhu = parseMaKhuInput(MaKhu);
      if (!parsedKhu.valid) {
        return res.status(400).json({
          success: false,
          message: 'Thông tin cơ sở áp dụng không hợp lệ.',
        });
      }

      const targetCachTinh = CachTinh ? String(CachTinh).trim() : 'TheoPhong';
      if (!VALID_CACH_TINH.includes(targetCachTinh)) {
        return res.status(400).json({
          success: false,
          message:
            'Cách tính không hợp lệ (chỉ chấp nhận TheoPhong, TheoNguoi hoặc TheoSoLuong).',
        });
      }

      const targetTrangThai = TrangThai ? String(TrangThai).trim() : 'DangApDung';
      if (!VALID_TRANG_THAI.includes(targetTrangThai)) {
        return res.status(400).json({
          success: false,
          message:
            'Trạng thái không hợp lệ (chỉ chấp nhận DangApDung hoặc NgungApDung).',
        });
      }

      const cleanNhom =
        NhomDichVu && String(NhomDichVu).trim() !== ''
          ? String(NhomDichVu).trim()
          : 'Khac';
      if (cleanNhom.length > 50) {
        return res.status(400).json({
          success: false,
          message: 'Tên nhóm dịch vụ không được vượt quá 50 ký tự.',
        });
      }

      const perm = await validateBranchWriteScope(parsedKhu.value, req.user, req, {
        requireActiveKhu: true,
      });
      if (perm.error) {
        return res.status(perm.status).json({
          success: false,
          message: perm.error,
        });
      }

      const cleanTenDV = String(TenDV).trim();
      const existed = await PhiDichVuModel.getByName(cleanTenDV, null, {
        maKhu: parsedKhu.value,
      });
      if (existed) {
        const scopeLabel =
          parsedKhu.value === null
            ? 'phạm vi Toàn hệ thống'
            : `cơ sở "${perm.khuTro?.TenKhu || `#${parsedKhu.value}`}"`;
        return res.status(400).json({
          success: false,
          message: `Phí dịch vụ "${cleanTenDV}" đã tồn tại trong ${scopeLabel}.`,
        });
      }

      const maDVMoi = await PhiDichVuModel.create({
        MaKhu: parsedKhu.value,
        TenDV: cleanTenDV,
        NhomDichVu: cleanNhom,
        DonGia: donGiaNum,
        DonViTinh: String(DonViTinh).trim(),
        CachTinh: targetCachTinh,
        MoTa,
        TrangThai: targetTrangThai,
      });

      const created = await PhiDichVuModel.getById(maDVMoi);
      return res.status(201).json({
        success: true,
        message: 'Thêm phí dịch vụ mới thành công!',
        data: created || { MaDV: maDVMoi },
      });
    } catch (error) {
      logServerError('DichVuController.themDichVu', req, error);
      if (error && (error.code === 'ER_DUP_ENTRY' || error.errno === 1062)) {
        return res.status(400).json({
          success: false,
          message: 'Phí dịch vụ này đã tồn tại trong cùng phạm vi áp dụng.',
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
      const {
        MaKhu,
        TenDV,
        NhomDichVu,
        DonGia,
        DonViTinh,
        CachTinh,
        MoTa,
        TrangThai,
      } = req.body || {};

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

      const currentDV = await PhiDichVuModel.getById(maDV, {
        includeDeleted: true,
      });
      if (!currentDV) {
        return res.status(404).json({
          success: false,
          message: 'Không tìm thấy phí dịch vụ cần sửa.',
        });
      }

      const currentMaKhu = currentDV.MaKhu === null ? null : Number(currentDV.MaKhu);
      const permCurrent = await validateBranchWriteScope(currentMaKhu, req.user, req, {
        requireActiveKhu: false,
      });
      if (permCurrent.error) {
        return res.status(permCurrent.status).json({
          success: false,
          message: permCurrent.error,
        });
      }

      if (currentDV.DeletedAt !== null) {
        return res.status(400).json({
          success: false,
          message:
            'Phí dịch vụ này đang nằm trong mục Lưu trữ. Vui lòng khôi phục trước khi chỉnh sửa!',
        });
      }

      const parsedKhu = parseMaKhuInput(MaKhu);
      if (!parsedKhu.valid) {
        return res.status(400).json({
          success: false,
          message: 'Thông tin cơ sở áp dụng không hợp lệ.',
        });
      }

      const targetMaKhu = parsedKhu.provided ? parsedKhu.value : currentMaKhu;

      let targetKhuTro = permCurrent.khuTro;
      if (targetMaKhu !== currentMaKhu) {
        const permTarget = await validateBranchWriteScope(
          targetMaKhu,
          req.user,
          req,
          { requireActiveKhu: true }
        );
        if (permTarget.error) {
          return res.status(permTarget.status).json({
            success: false,
            message: permTarget.error,
          });
        }
        targetKhuTro = permTarget.khuTro;

        const { hasLinked } = await PhiDichVuModel.hasAnyLinkedData(maDV);
        if (hasLinked) {
          return res.status(400).json({
            success: false,
            message:
              'Phí dịch vụ này đã phát sinh hợp đồng hoặc hóa đơn nên không thể đổi cơ sở áp dụng! Vui lòng tạo dịch vụ mới cho cơ sở khác.',
          });
        }
      }

      const targetCachTinh =
        CachTinh !== undefined && String(CachTinh).trim() !== ''
          ? String(CachTinh).trim()
          : currentDV.CachTinh || 'TheoPhong';
      if (!VALID_CACH_TINH.includes(targetCachTinh)) {
        return res.status(400).json({
          success: false,
          message:
            'Cách tính không hợp lệ (chỉ chấp nhận TheoPhong, TheoNguoi hoặc TheoSoLuong).',
        });
      }

      const targetTrangThai =
        TrangThai !== undefined && String(TrangThai).trim() !== ''
          ? String(TrangThai).trim()
          : currentDV.TrangThai || 'DangApDung';
      if (!VALID_TRANG_THAI.includes(targetTrangThai)) {
        return res.status(400).json({
          success: false,
          message:
            'Trạng thái không hợp lệ (chỉ chấp nhận DangApDung hoặc NgungApDung).',
        });
      }

      const cleanNhom =
        NhomDichVu !== undefined && String(NhomDichVu).trim() !== ''
          ? String(NhomDichVu).trim()
          : currentDV.NhomDichVu || 'Khac';
      if (cleanNhom.length > 50) {
        return res.status(400).json({
          success: false,
          message: 'Tên nhóm dịch vụ không được vượt quá 50 ký tự.',
        });
      }

      const cleanTenDV = String(TenDV).trim();
      const duplicate = await PhiDichVuModel.getByName(cleanTenDV, maDV, {
        maKhu: targetMaKhu,
      });
      if (duplicate) {
        const scopeLabel =
          targetMaKhu === null
            ? 'phạm vi Toàn hệ thống'
            : `cơ sở "${targetKhuTro?.TenKhu || `#${targetMaKhu}`}"`;
        return res.status(400).json({
          success: false,
          message: `Tên phí dịch vụ "${cleanTenDV}" đã tồn tại trong ${scopeLabel}.`,
        });
      }

      await PhiDichVuModel.update(maDV, {
        MaKhu: targetMaKhu,
        TenDV: cleanTenDV,
        NhomDichVu: cleanNhom,
        DonGia: donGiaNum,
        DonViTinh: String(DonViTinh).trim(),
        CachTinh: targetCachTinh,
        MoTa,
        TrangThai: targetTrangThai,
      });

      const updated = await PhiDichVuModel.getById(maDV);
      return res.status(200).json({
        success: true,
        message: 'Cập nhật phí dịch vụ thành công!',
        data: updated,
      });
    } catch (error) {
      logServerError('DichVuController.suaDichVu', req, error);
      if (error && (error.code === 'ER_DUP_ENTRY' || error.errno === 1062)) {
        return res.status(400).json({
          success: false,
          message: 'Tên phí dịch vụ này đã tồn tại trong cùng phạm vi áp dụng.',
        });
      }
      return res.status(500).json({
        success: false,
        message: GENERIC_SERVER_ERROR_MESSAGE,
      });
    }
  },

  // 5. [DELETE] /api/dich-vu/:maDV (Phân nhánh Xóa mềm vs Xóa cứng theo chuẩn qltro_v2)
  xoaDichVu: async (req, res) => {
    try {
      const maDV = Number(req.params.maDV);
      if (!Number.isInteger(maDV) || maDV <= 0) {
        return res.status(400).json({
          success: false,
          message: 'Thông tin phí dịch vụ không hợp lệ.',
        });
      }

      const currentDV = await PhiDichVuModel.getById(maDV, {
        includeDeleted: true,
      });
      if (!currentDV) {
        return res.status(404).json({
          success: false,
          message: 'Không tìm thấy phí dịch vụ cần xóa.',
        });
      }

      const currentMaKhu = currentDV.MaKhu === null ? null : Number(currentDV.MaKhu);
      const perm = await validateBranchWriteScope(currentMaKhu, req.user, req, {
        requireActiveKhu: false,
      });
      if (perm.error) {
        return res.status(perm.status).json({
          success: false,
          message: perm.error,
        });
      }

      if (currentDV.DeletedAt !== null) {
        return res.status(400).json({
          success: false,
          message: 'Phí dịch vụ này đã nằm trong mục Lưu trữ.',
        });
      }

      const { hasLinked, counts } = await PhiDichVuModel.hasAnyLinkedData(maDV);

      if (hasLinked) {
        await PhiDichVuModel.softDelete(maDV);
        return res.status(200).json({
          success: true,
          message: `Phí dịch vụ "${currentDV.TenDV}" đã phát sinh dữ liệu (${counts.chiTietPhiDichVu} hợp đồng, ${counts.chiTietHoaDonDichVu} dòng hóa đơn) nên đã được chuyển sang mục Lưu trữ để bảo toàn lịch sử!`,
          data: { mode: 'soft', MaDV: maDV },
        });
      }

      try {
        await PhiDichVuModel.hardDelete(maDV);
      } catch (dbErr) {
        if (
          dbErr &&
          (dbErr.code === 'ER_ROW_IS_REFERENCED_2' || dbErr.errno === 1451)
        ) {
          await PhiDichVuModel.softDelete(maDV);
          return res.status(200).json({
            success: true,
            message: `Phí dịch vụ "${currentDV.TenDV}" đang được sử dụng trong dữ liệu lịch sử nên đã được chuyển sang mục Lưu trữ!`,
            data: { mode: 'soft', MaDV: maDV },
          });
        }
        throw dbErr;
      }

      return res.status(200).json({
        success: true,
        message: 'Đã xóa vĩnh viễn phí dịch vụ thành công!',
        data: { mode: 'hard', MaDV: maDV },
      });
    } catch (error) {
      logServerError('DichVuController.xoaDichVu', req, error);
      return res.status(500).json({
        success: false,
        message: GENERIC_SERVER_ERROR_MESSAGE,
      });
    }
  },

  // 6. [PATCH] /api/dich-vu/:maDV/restore
  khoiPhucDichVu: async (req, res) => {
    try {
      const maDV = Number(req.params.maDV);
      if (!Number.isInteger(maDV) || maDV <= 0) {
        return res.status(400).json({
          success: false,
          message: 'Thông tin phí dịch vụ không hợp lệ.',
        });
      }

      const currentDV = await PhiDichVuModel.getById(maDV, {
        includeDeleted: true,
      });
      if (!currentDV) {
        return res.status(404).json({
          success: false,
          message: 'Không tìm thấy phí dịch vụ cần khôi phục.',
        });
      }

      const currentMaKhu = currentDV.MaKhu === null ? null : Number(currentDV.MaKhu);
      const perm = await validateBranchWriteScope(currentMaKhu, req.user, req, {
        requireActiveKhu: false,
      });
      if (perm.error) {
        return res.status(perm.status).json({
          success: false,
          message: perm.error,
        });
      }

      const restoreRes = await PhiDichVuModel.restore(maDV);
      if (!restoreRes.restored) {
        if (restoreRes.reason === 'NOT_FOUND') {
          return res.status(404).json({
            success: false,
            message: 'Không tìm thấy phí dịch vụ cần khôi phục.',
          });
        }
        if (restoreRes.reason === 'NOT_ARCHIVED') {
          return res.status(400).json({
            success: false,
            message: 'Phí dịch vụ này hiện đang hoạt động.',
          });
        }
        if (restoreRes.reason === 'PARENT_KHU_ARCHIVED') {
          return res.status(400).json({
            success: false,
            message:
              'Cơ sở áp dụng của dịch vụ này đang nằm trong mục Lưu trữ. Vui lòng khôi phục cơ sở trước!',
          });
        }
        if (restoreRes.reason === 'DUPLICATE_NAME') {
          return res.status(409).json({
            success: false,
            message: `Không thể khôi phục vì trong cùng phạm vi đã có dịch vụ đang hoạt động trùng tên "${restoreRes.TenDV}"!`,
          });
        }
        return res.status(400).json({
          success: false,
          message: 'Không thể khôi phục phí dịch vụ này.',
        });
      }

      const restored = await PhiDichVuModel.getById(maDV);
      return res.status(200).json({
        success: true,
        message: 'Đã khôi phục phí dịch vụ thành công!',
        data: restored,
      });
    } catch (error) {
      logServerError('DichVuController.khoiPhucDichVu', req, error);
      return res.status(500).json({
        success: false,
        message: GENERIC_SERVER_ERROR_MESSAGE,
      });
    }
  },
};

module.exports = DichVuController;