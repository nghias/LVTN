// server/src/app/controllers/tamTru.controller.js
const TamTruModel = require('../models/tamTru.model');
const HopDongService = require('../../services/hopDong.service');
const { emitThongBaoMoi } = require('../../services/socket.service');
const {
  safeDecrypt,
  getTodayVN,
  isValidDateStr,
  vuotQua24Thang,
  isTamTruConHieuLuc,
  isTamTruDaHuy,
  computeTamTruDerived,
} = require('../../utils/tamTru.util');

const GENERIC_SERVER_ERROR_MESSAGE =
  'Hệ thống tạm thời chưa thể xử lý yêu cầu, vui lòng thử lại sau!';
const GENERIC_TAMTRU_ACCESS_ERROR =
  'Không tìm thấy bản ghi tạm trú hoặc bạn không có quyền thao tác.';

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

const extractAuthUser = (req) => ({
  maND: Number(req.user?.maND ?? req.user?.MaND ?? 0),
  quyen: req.user?.quyen ?? req.user?.Quyen ?? '',
});

const sanitizeNote = (val, maxLen = 255) => {
  if (val === undefined || val === null) return null;
  const clean = String(val).replace(/[<>]/g, '').trim().slice(0, maxLen);
  return clean || null;
};

// Cộng tròn 24 tháng (2 năm) theo lịch thuần YYYY-MM-DD (xử lý an toàn ngày 29/02 năm nhuận)
const add24MonthsVN = (ngayBD) => {
  const [y, m, d] = String(ngayBD).slice(0, 10).split('-').map(Number);
  const target = new Date(Date.UTC(y + 2, m - 1, d));
  if (target.getUTCMonth() !== m - 1) {
    target.setUTCDate(0);
  }
  return target.toISOString().slice(0, 10);
};

const getPriorityRank = (item) => {
  if (item.CanHuyTamTru) return 0;
  if (item.TamTru === 'DangCho' || item.CanCapNhatChuHo) return 1;
  if (
    item.HopDongDangHieuLuc &&
    (item.TamTru === 'ChuaDangKy' || item.DaHetHanTamTru)
  ) {
    return 2;
  }
  if (item.SapHetHanTamTru) return 3;
  if (!item.DaChuyenTiep && !item.DaKetThuc && isTamTruConHieuLuc(item.TamTru)) {
    return 4;
  }
  return 5;
};

// Helper giải quyết bản ghi tạm trú theo MaCTHDT hoặc fallback (MaHDT, MaND)
async function resolveRecord({ maCTHDT = null, maHDT = null, maND = null }) {
  const idCT = Number(maCTHDT);
  if (Number.isInteger(idCT) && idCT > 0) {
    return TamTruModel.getOneByMaCTHDT(idCT);
  }
  const idHDT = Number(maHDT);
  const idND = Number(maND);
  if (
    Number.isInteger(idHDT) &&
    idHDT > 0 &&
    Number.isInteger(idND) &&
    idND > 0
  ) {
    return TamTruModel.getOne(idHDT, idND);
  }
  return null;
}

const TamTruController = {
  // 1. [GET] /api/tam-tru/cua-toi (Người thuê xem trạng thái tạm trú của mình)
  getCuaToi: async (req, res) => {
    try {
      const { maND } = extractAuthUser(req);
      if (!Number.isInteger(maND) || maND <= 0) {
        return res.status(401).json({
          success: false,
          message: 'Vui lòng đăng nhập để xem thông tin tạm trú.',
        });
      }

      await HopDongService.dongBoTrangThaiHopDong();
      const todayVN = getTodayVN();

      const [rows, chuTro] = await Promise.all([
        TamTruModel.getCuaNguoiThue(maND),
        TamTruModel.getThongTinChuTro(),
      ]);

      const danhSach = rows.map((row) => ({
        ...row,
        CoTamTruKyTruoc: Boolean(row.CoTamTruKyTruoc),
        DaDoiDaiDien: Boolean(row.DaDoiDaiDien),
        CCCD: safeDecrypt(row.CCCD),
        SDT: safeDecrypt(row.SDT),
        Email: safeDecrypt(row.Email),
        NoiCap: safeDecrypt(row.NoiCap),
        DiaChiThuongTru: safeDecrypt(row.DiaChiThuongTru),
        SDTQuanLy: safeDecrypt(row.SDTQuanLy),
        ...computeTamTruDerived(row, todayVN),
      }));

      // Chỉ trả CCCD / SĐT Chủ trọ khi khách thực sự có HĐ đang hiệu lực cần khai báo/cập nhật/gia hạn VNeID
      const canHienThongTinChuTro = danhSach.some(
        (item) =>
          item.HopDongDangHieuLuc &&
          !item.DaChuyenTiep &&
          (item.TamTru === 'ChuaDangKy' ||
            item.TamTru === 'DangCho' ||
            item.TamTru === 'CanCapNhat' ||
            item.CanGiaHanTamTru ||
            item.CanCapNhatChuHo)
      );

      const thongTinChuTro =
        canHienThongTinChuTro && chuTro
          ? {
              MaND: chuTro.MaND,
              HoTen: chuTro.HoTen,
              CCCD: safeDecrypt(chuTro.CCCD),
              SDT: safeDecrypt(chuTro.SDT),
            }
          : null;

      return res.status(200).json({
        success: true,
        data: {
          danhSach,
          thongTinChuTro,
        },
      });
    } catch (error) {
      logServerError('TamTruController.getCuaToi', req, error);
      return res.status(500).json({
        success: false,
        message: GENERIC_SERVER_ERROR_MESSAGE,
      });
    }
  },

  // 2. [GET] /api/tam-tru/lich-su/:maCTHDT (Xem trọn bộ lịch sử nhiều đợt HoSoTamTru & thành viên cùng phòng cho CT01)
  getLichSuHoSo: async (req, res) => {
    try {
      const { maND: currentMaND, quyen } = extractAuthUser(req);
      const maCTHDT = Number(req.params.maCTHDT);

      if (!Number.isInteger(currentMaND) || currentMaND <= 0) {
        return res.status(401).json({
          success: false,
          message: 'Vui lòng đăng nhập để xem lịch sử tạm trú.',
        });
      }
      if (!Number.isInteger(maCTHDT) || maCTHDT <= 0) {
        return res.status(400).json({
          success: false,
          message: 'Thông tin hồ sơ cư trú không hợp lệ.',
        });
      }

      const record = await TamTruModel.getOneByMaCTHDT(maCTHDT);
      if (!record) {
        return res.status(404).json({
          success: false,
          message: GENERIC_TAMTRU_ACCESS_ERROR,
        });
      }

      if (quyen === 'KhachThue' && Number(record.MaND) !== currentMaND) {
        logServerWarn('TamTruController.getLichSuHoSo', req, 'FORBIDDEN_TENANT', {
          maCTHDT,
        });
        return res.status(404).json({
          success: false,
          message: GENERIC_TAMTRU_ACCESS_ERROR,
        });
      }

      if (quyen === 'QuanLy' && Number(record.MaQuanLyKhu) !== currentMaND) {
        logServerWarn(
          'TamTruController.getLichSuHoSo',
          req,
          'FORBIDDEN_OTHER_BRANCH',
          { maCTHDT, ownerMaND: record.MaQuanLyKhu }
        );
        return res.status(404).json({
          success: false,
          message: GENERIC_TAMTRU_ACCESS_ERROR,
        });
      }

      if (!['ChuTro', 'QuanLy', 'KhachThue'].includes(quyen)) {
        return res.status(403).json({
          success: false,
          message: 'Bạn không có quyền truy cập lịch sử tạm trú.',
        });
      }

      const todayVN = getTodayVN();
      const [lichSu, thanhVienRaw] = await Promise.all([
        TamTruModel.getLichSuByMaCTHDT(maCTHDT),
        TamTruModel.getThanhVienCungPhong(record.MaHDT),
      ]);

      const thanhVienCungPhong = (thanhVienRaw || []).map((tv) => ({
        ...tv,
        CCCD: safeDecrypt(tv.CCCD),
        SDT: safeDecrypt(tv.SDT),
        Email: safeDecrypt(tv.Email),
        DiaChiThuongTru: safeDecrypt(tv.DiaChiThuongTru),
      }));

      return res.status(200).json({
        success: true,
        data: {
          thongTinCuTru: {
            ...record,
            CCCD: safeDecrypt(record.CCCD),
            SDT: safeDecrypt(record.SDT),
            Email: safeDecrypt(record.Email),
            NoiCap: safeDecrypt(record.NoiCap),
            DiaChiThuongTru: safeDecrypt(record.DiaChiThuongTru),
            ...computeTamTruDerived(record, todayVN),
          },
          lichSu,
          thanhVienCungPhong,
        },
      });
    } catch (error) {
      logServerError('TamTruController.getLichSuHoSo', req, error);
      return res.status(500).json({
        success: false,
        message: GENERIC_SERVER_ERROR_MESSAGE,
      });
    }
  },

  // 3. [POST] /api/tam-tru/chon-hinh-thuc (Người thuê chọn Tự làm hoặc Nhờ chủ trọ làm giúp / Gia hạn / Cập nhật CT01)
  chonHinhThuc: async (req, res) => {
    try {
      const { maND } = extractAuthUser(req);
      if (!Number.isInteger(maND) || maND <= 0) {
        return res.status(401).json({
          success: false,
          message: 'Vui lòng đăng nhập để thực hiện thao tác này.',
        });
      }

      const maCTHDT = Number(req.body?.maCTHDT || req.body?.MaCTHDT || 0);
      const maHDT = Number(req.body?.maHDT || req.body?.MaHDT || 0);
      const { hinhThuc, ghiChu } = req.body || {};

      if (
        (!Number.isInteger(maCTHDT) || maCTHDT <= 0) &&
        (!Number.isInteger(maHDT) || maHDT <= 0)
      ) {
        return res.status(400).json({
          success: false,
          message: 'Vui lòng chọn hợp đồng cư trú hợp lệ.',
        });
      }

      if (!['TuLam', 'ChuTroLamGiup'].includes(hinhThuc)) {
        return res.status(400).json({
          success: false,
          message:
            'Vui lòng chọn hình thức khai báo hợp lệ (Tự khai báo hoặc Nhờ chủ trọ làm giúp).',
        });
      }

      const record = await resolveRecord({ maCTHDT, maHDT, maND });
      if (!record || Number(record.MaND) !== maND) {
        logServerWarn('TamTruController.chonHinhThuc', req, 'RECORD_NOT_FOUND', {
          maCTHDT,
          maHDT,
        });
        return res.status(404).json({
          success: false,
          message: 'Không tìm thấy thông tin cư trú của bạn trong hợp đồng này.',
        });
      }

      const todayVN = getTodayVN();
      const derived = computeTamTruDerived(record, todayVN);

      if (!derived.HopDongDangHieuLuc) {
        return res.status(400).json({
          success: false,
          message: 'Hợp đồng không còn hiệu lực hoặc bạn đã chuyển đi.',
        });
      }

      if (derived.DaChuyenTiep) {
        return res.status(400).json({
          success: false,
          message: `Hợp đồng này đã được nối tiếp sang HĐ #${record.MaHDTKeTiep}. Vui lòng thao tác trên hợp đồng mới.`,
        });
      }

      if (
        isTamTruConHieuLuc(record.TamTru) &&
        !derived.CanGiaHanTamTru &&
        !derived.CanCapNhatChuHo
      ) {
        return res.status(400).json({
          success: false,
          message:
            'Tạm trú của bạn vẫn đang còn hiệu lực (chỉ hỗ trợ yêu cầu gia hạn khi còn từ 30 ngày trở xuống).',
        });
      }

      if (record.TamTru === 'DangCho' && record.HinhThucTamTru === hinhThuc) {
        return res.status(409).json({
          success: false,
          message:
            'Bạn đã gửi yêu cầu theo hình thức này rồi, vui lòng chờ Chủ trọ / Quản lý xử lý.',
        });
      }

      if (hinhThuc === 'ChuTroLamGiup') {
        const cccd = safeDecrypt(record.CCCD).trim();
        const diaChi = safeDecrypt(record.DiaChiThuongTru).trim();
        if (!cccd || !diaChi) {
          return res.status(400).json({
            success: false,
            message:
              'Hồ sơ cá nhân của bạn chưa đủ số CCCD hoặc Địa chỉ thường trú. Vui lòng cập nhật trong mục Hồ sơ cá nhân trước khi nhờ Chủ trọ khai báo hộ!',
          });
        }
      }

      const laCapNhatChuHo = Boolean(derived.CanCapNhatChuHo);
      const laYeuCauGiaHan = Boolean(
        !laCapNhatChuHo && (derived.CanGiaHanTamTru || record.CoTamTruKyTruoc)
      );

      await TamTruModel.chonHinhThuc(record.MaHDT, maND, hinhThuc, {
        maCTHDT: record.MaCTHDT,
        ghiChu: sanitizeNote(ghiChu),
      });

      try {
        const chuTro = await TamTruModel.getThongTinChuTro();
        const dsNguoiNhan = [record.MaQuanLyKhu, chuTro?.MaND].filter(Boolean);
        const nhanHanhDong = laCapNhatChuHo
          ? 'cập nhật chủ hộ tạm trú (CT01)'
          : laYeuCauGiaHan
            ? 'gia hạn tạm trú'
            : 'tạm trú';

        const tieuDe =
          hinhThuc === 'ChuTroLamGiup'
            ? `[Tạm trú] ${record.HoTen} (${record.TenPhong}) yêu cầu làm giúp ${nhanHanhDong}`
            : `[Tạm trú] ${record.HoTen} (${record.TenPhong}) đăng ký tự làm ${nhanHanhDong} trên VNeID`;

        const noiDung =
          hinhThuc === 'ChuTroLamGiup'
            ? `Khách thuê ${record.HoTen} tại phòng ${record.TenPhong} (${record.TenKhu}, HĐ #${record.MaHDT}) vừa gửi yêu cầu nhờ Chủ trọ/Quản lý khai báo ${nhanHanhDong} giúp trên VNeID.`
            : `Khách thuê ${record.HoTen} tại phòng ${record.TenPhong} (${record.TenKhu}, HĐ #${record.MaHDT}) đã chọn tự khai báo ${nhanHanhDong} trên ứng dụng VNeID. Vui lòng chú ý xác nhận trên VNeID khi có thông báo.`;

        const notiRes = await TamTruModel.taoThongBaoTuDong({
          ndGui: maND,
          dsNdNhan: dsNguoiNhan,
          tieuDe,
          noiDung,
        });
        if (notiRes) {
          emitThongBaoMoi(notiRes.dsNguoiNhan, notiRes.thongBao);
        }
      } catch (notiErr) {
        logServerError('TamTruController.chonHinhThuc.notify', req, notiErr, {
          maCTHDT: record.MaCTHDT,
          maHDT: record.MaHDT,
        });
      }

      return res.status(200).json({
        success: true,
        message:
          hinhThuc === 'ChuTroLamGiup'
            ? 'Đã gửi yêu cầu làm giúp tạm trú tới Chủ trọ / Quản lý!'
            : 'Đã chuyển sang trạng thái Chờ duyệt VNeID. Bạn có thể dùng thông tin bên dưới để khai báo trên VNeID!',
      });
    } catch (error) {
      logServerError('TamTruController.chonHinhThuc', req, error);
      return res.status(500).json({
        success: false,
        message: GENERIC_SERVER_ERROR_MESSAGE,
      });
    }
  },

  // 4. [GET] /api/tam-tru/danh-sach (Chủ trọ / Quản lý xem & lọc)
  getDanhSachQuanLy: async (req, res) => {
    try {
      const { maND, quyen } = extractAuthUser(req);
      if (!['ChuTro', 'QuanLy'].includes(quyen)) {
        return res.status(403).json({
          success: false,
          message: 'Bạn không có quyền truy cập quản lý tạm trú.',
        });
      }

      await HopDongService.dongBoTrangThaiHopDong();
      const todayVN = getTodayVN();
      const { maKhu = '', trangThai = '', keyword = '' } = req.query || {};

      const [rows, khuTroList] = await Promise.all([
        TamTruModel.getDanhSachQuanLy({ maND, quyen, maKhu }),
        TamTruModel.getKhuTroByRole(maND, quyen),
      ]);

      const fullList = rows
        .map((row) => ({
          ...row,
          CoTamTruKyTruoc: Boolean(row.CoTamTruKyTruoc),
          DaDoiDaiDien: Boolean(row.DaDoiDaiDien),
          CCCD: safeDecrypt(row.CCCD),
          SDT: safeDecrypt(row.SDT),
          Email: safeDecrypt(row.Email),
          NoiCap: safeDecrypt(row.NoiCap),
          DiaChiThuongTru: safeDecrypt(row.DiaChiThuongTru),
          ...computeTamTruDerived(row, todayVN),
        }))
        .sort((a, b) => {
          const rankDiff = getPriorityRank(a) - getPriorityRank(b);
          if (rankDiff !== 0) return rankDiff;
          return Number(b.MaHDT) - Number(a.MaHDT);
        });

      const thongKe = {
        tong: fullList.length,
        canHuy: fullList.filter((i) => i.CanHuyTamTru).length,
        canCapNhat: fullList.filter((i) => i.CanCapNhatChuHo).length,
        dangCho: fullList.filter(
          (i) => !i.DaChuyenTiep && i.TamTru === 'DangCho'
        ).length,
        chuaDangKy: fullList.filter(
          (i) =>
            !i.DaChuyenTiep &&
            !i.CanCapNhatChuHo &&
            i.HopDongDangHieuLuc &&
            i.TamTru === 'ChuaDangKy'
        ).length,
        daDangKy: fullList.filter(
          (i) =>
            !i.DaChuyenTiep &&
            !i.DaKetThuc &&
            isTamTruConHieuLuc(i.TamTru) &&
            !i.CanHuyTamTru &&
            !i.DaHetHanTamTru
        ).length,
        sapHetHan: fullList.filter((i) => i.SapHetHanTamTru).length,
        hetHan: fullList.filter((i) => i.DaHetHanTamTru).length,
        daChuyenTiep: fullList.filter((i) => i.DaChuyenTiep).length,
        daHuy: fullList.filter((i) => isTamTruDaHuy(i.TamTru)).length,
        daKetThuc: fullList.filter((i) => i.DaKetThuc).length,
      };

      let danhSach = fullList;

      if (trangThai) {
        if (trangThai === 'CanHuy' || trangThai === 'CanXoaTamTru') {
          danhSach = danhSach.filter((i) => i.CanHuyTamTru);
        } else if (trangThai === 'CanCapNhat') {
          danhSach = danhSach.filter((i) => i.CanCapNhatChuHo);
        } else if (trangThai === 'SapHetHan') {
          danhSach = danhSach.filter((i) => i.SapHetHanTamTru);
        } else if (trangThai === 'HetHan') {
          danhSach = danhSach.filter((i) => i.DaHetHanTamTru);
        } else if (trangThai === 'DaChuyenTiep') {
          danhSach = danhSach.filter((i) => i.DaChuyenTiep);
        } else if (trangThai === 'DaKetThuc') {
          danhSach = danhSach.filter((i) => i.DaKetThuc);
        } else if (trangThai === 'DaDangKy') {
          danhSach = danhSach.filter(
            (i) =>
              !i.DaChuyenTiep &&
              !i.DaKetThuc &&
              isTamTruConHieuLuc(i.TamTru) &&
              !i.CanHuyTamTru &&
              !i.DaHetHanTamTru
          );
        } else if (trangThai === 'DaHuy' || trangThai === 'DaHuyTamTru') {
          danhSach = danhSach.filter((i) => isTamTruDaHuy(i.TamTru));
        } else {
          danhSach = danhSach.filter(
            (i) => !i.DaChuyenTiep && i.TamTru === trangThai
          );
        }
      }

      if (keyword && String(keyword).trim()) {
        const kw = String(keyword).trim().toLowerCase();
        danhSach = danhSach.filter(
          (item) =>
            (item.HoTen || '').toLowerCase().includes(kw) ||
            (item.TenPhong || '').toLowerCase().includes(kw) ||
            (item.CCCD || '').toLowerCase().includes(kw) ||
            (item.SDT || '').toLowerCase().includes(kw) ||
            (item.TenKhu || '').toLowerCase().includes(kw)
        );
      }

      return res.status(200).json({
        success: true,
        data: {
          danhSach,
          khuTroList,
          thongKe,
        },
      });
    } catch (error) {
      logServerError('TamTruController.getDanhSachQuanLy', req, error);
      return res.status(500).json({
        success: false,
        message: GENERIC_SERVER_ERROR_MESSAGE,
      });
    }
  },

  // 5. [PATCH] /api/tam-tru/xac-nhan
  // Thời hạn linh động: chấp nhận ngày kết thúc <= 24 tháng (VD: 1 năm theo hợp đồng); nếu bỏ trống tự tính mặc định 2 năm (CT01)
  xacNhanDaTamTru: async (req, res) => {
    try {
      const { maND: currentMaND, quyen } = extractAuthUser(req);
      if (!['ChuTro', 'QuanLy'].includes(quyen)) {
        return res.status(403).json({
          success: false,
          message: 'Bạn không có quyền xác nhận tạm trú.',
        });
      }

      const maCTHDT = Number(req.body?.maCTHDT || req.body?.MaCTHDT || 0);
      const maHDT = Number(req.body?.maHDT || req.body?.MaHDT || 0);
      const maND = Number(req.body?.maND || req.body?.MaND || 0);
      const { ngayBDTamTru, ngayKTTamTru, hinhThuc, ghiChu } = req.body || {};

      const hasValidKey =
        (Number.isInteger(maCTHDT) && maCTHDT > 0) ||
        (Number.isInteger(maHDT) &&
          maHDT > 0 &&
          Number.isInteger(maND) &&
          maND > 0);

      if (!hasValidKey || !ngayBDTamTru) {
        return res.status(400).json({
          success: false,
          message: 'Vui lòng nhập đầy đủ thông tin và ngày bắt đầu tạm trú.',
        });
      }

      if (!isValidDateStr(ngayBDTamTru)) {
        return res.status(400).json({
          success: false,
          message: 'Định dạng ngày bắt đầu tạm trú không hợp lệ (YYYY-MM-DD).',
        });
      }

      // Linh động: nếu không truyền ngày kết thúc -> mặc định tròn 2 năm (24 tháng) theo tờ khai CT01
      const hasExplicitEnd =
        ngayKTTamTru !== undefined &&
        ngayKTTamTru !== null &&
        String(ngayKTTamTru).trim() !== '';

      const resolvedNgayKTTamTru = hasExplicitEnd
        ? String(ngayKTTamTru).trim()
        : add24MonthsVN(ngayBDTamTru);

      if (!isValidDateStr(resolvedNgayKTTamTru)) {
        return res.status(400).json({
          success: false,
          message: 'Định dạng ngày hết hạn tạm trú không hợp lệ (YYYY-MM-DD).',
        });
      }

      if (resolvedNgayKTTamTru <= ngayBDTamTru) {
        return res.status(400).json({
          success: false,
          message: 'Ngày hết hạn tạm trú phải lớn hơn ngày bắt đầu.',
        });
      }

      if (vuotQua24Thang(ngayBDTamTru, resolvedNgayKTTamTru)) {
        return res.status(400).json({
          success: false,
          message:
            'Thời hạn đăng ký/gia hạn tạm trú tối đa là 24 tháng (2 năm) theo Luật Cư trú 2020.',
        });
      }

      const todayVN = getTodayVN();
      if (resolvedNgayKTTamTru < todayVN) {
        return res.status(400).json({
          success: false,
          message: 'Ngày hết hạn tạm trú không được nhỏ hơn ngày hiện tại.',
        });
      }

      if (hinhThuc && !['TuLam', 'ChuTroLamGiup'].includes(hinhThuc)) {
        return res.status(400).json({
          success: false,
          message: 'Hình thức đăng ký tạm trú không hợp lệ.',
        });
      }

      const record = await resolveRecord({ maCTHDT, maHDT, maND });
      if (!record) {
        logServerWarn('TamTruController.xacNhanDaTamTru', req, 'NOT_FOUND', {
          maCTHDT,
          maHDT,
          targetMaND: maND,
        });
        return res.status(404).json({
          success: false,
          message: GENERIC_TAMTRU_ACCESS_ERROR,
        });
      }

      if (quyen !== 'ChuTro' && Number(record.MaQuanLyKhu) !== currentMaND) {
        logServerWarn(
          'TamTruController.xacNhanDaTamTru',
          req,
          'FORBIDDEN_OTHER_BRANCH',
          {
            maCTHDT: record.MaCTHDT,
            maHDT: record.MaHDT,
            targetMaND: record.MaND,
            ownerMaND: record.MaQuanLyKhu,
          }
        );
        return res.status(404).json({
          success: false,
          message: GENERIC_TAMTRU_ACCESS_ERROR,
        });
      }

      const derived = computeTamTruDerived(record, todayVN);
      if (!derived.HopDongDangHieuLuc) {
        return res.status(400).json({
          success: false,
          message:
            'Không thể xác nhận tạm trú cho hợp đồng đã kết thúc hoặc khách đã chuyển đi.',
        });
      }

      if (derived.DaChuyenTiep) {
        return res.status(400).json({
          success: false,
          message: `Hợp đồng này đã được nối tiếp sang HĐ #${record.MaHDTKeTiep}. Vui lòng xác nhận trên hợp đồng mới.`,
        });
      }

      const mocSomNhat =
        record.NgayKyHopDong && record.NgayKyHopDong < record.NgayBDHopDong
          ? record.NgayKyHopDong
          : record.NgayBDHopDong;
      if (mocSomNhat && ngayBDTamTru < mocSomNhat) {
        return res.status(400).json({
          success: false,
          message: `Ngày bắt đầu tạm trú (${ngayBDTamTru}) không được sớm hơn ngày ký/bắt đầu hợp đồng (${mocSomNhat}).`,
        });
      }

      const laGiaHan = Boolean(
        record.TamTru !== 'CanCapNhat' &&
          (record.CoTamTruKyTruoc ||
            isTamTruConHieuLuc(record.TamTru) ||
            record.TamTru === 'HetHan')
      );

      const resSave = await TamTruModel.xacNhanDaTamTru(
        record.MaHDT,
        record.MaND,
        ngayBDTamTru,
        resolvedNgayKTTamTru,
        hinhThuc || null,
        laGiaHan,
        {
          maCTHDT: record.MaCTHDT,
          ghiChu: sanitizeNote(ghiChu),
        }
      );

      try {
        const nhan =
          record.TamTru === 'CanCapNhat'
            ? 'cập nhật chủ hộ tạm trú'
            : laGiaHan
              ? 'gia hạn tạm trú'
              : 'đăng ký tạm trú';
        const notiRes = await TamTruModel.taoThongBaoTuDong({
          ndGui: currentMaND,
          dsNdNhan: [record.MaND],
          tieuDe: `[Tạm trú] Đã hoàn tất ${nhan} phòng ${record.TenPhong}`,
          noiDung: `Hồ sơ ${nhan} của bạn tại phòng ${record.TenPhong} (${record.TenKhu}, HĐ #${record.MaHDT}) đã được xác nhận thành công, có hiệu lực từ ${ngayBDTamTru} đến ${resolvedNgayKTTamTru}.`,
        });
        if (notiRes) {
          emitThongBaoMoi(notiRes.dsNguoiNhan, notiRes.thongBao);
        }
      } catch (notiErr) {
        logServerError('TamTruController.xacNhanDaTamTru.notify', req, notiErr, {
          maCTHDT: record.MaCTHDT,
          maHDT: record.MaHDT,
        });
      }

      return res.status(200).json({
        success: true,
        message: laGiaHan
          ? 'Đã xác nhận gia hạn tạm trú và lưu lịch sử đợt mới thành công!'
          : 'Đã xác nhận hoàn tất tạm trú thành công!',
        data: resSave,
      });
    } catch (error) {
      logServerError('TamTruController.xacNhanDaTamTru', req, error);
      return res.status(500).json({
        success: false,
        message: GENERIC_SERVER_ERROR_MESSAGE,
      });
    }
  },

  // 6. [PATCH] /api/tam-tru/huy (Chủ trọ / Quản lý xác nhận đã xóa tạm trú -> DaHuyTamTru)
  xacNhanDaHuy: async (req, res) => {
    try {
      const { maND: currentMaND, quyen } = extractAuthUser(req);
      if (!['ChuTro', 'QuanLy'].includes(quyen)) {
        return res.status(403).json({
          success: false,
          message: 'Bạn không có quyền xác nhận hủy tạm trú.',
        });
      }

      const maCTHDT = Number(req.body?.maCTHDT || req.body?.MaCTHDT || 0);
      const maHDT = Number(req.body?.maHDT || req.body?.MaHDT || 0);
      const maND = Number(req.body?.maND || req.body?.MaND || 0);
      const { ghiChu } = req.body || {};

      const hasValidKey =
        (Number.isInteger(maCTHDT) && maCTHDT > 0) ||
        (Number.isInteger(maHDT) &&
          maHDT > 0 &&
          Number.isInteger(maND) &&
          maND > 0);

      if (!hasValidKey) {
        return res.status(400).json({
          success: false,
          message: 'Thiếu thông tin hồ sơ cư trú cần xác nhận xóa tạm trú.',
        });
      }

      const record = await resolveRecord({ maCTHDT, maHDT, maND });
      if (!record) {
        logServerWarn('TamTruController.xacNhanDaHuy', req, 'NOT_FOUND', {
          maCTHDT,
          maHDT,
          targetMaND: maND,
        });
        return res.status(404).json({
          success: false,
          message: GENERIC_TAMTRU_ACCESS_ERROR,
        });
      }

      if (quyen !== 'ChuTro' && Number(record.MaQuanLyKhu) !== currentMaND) {
        logServerWarn(
          'TamTruController.xacNhanDaHuy',
          req,
          'FORBIDDEN_OTHER_BRANCH',
          {
            maCTHDT: record.MaCTHDT,
            maHDT: record.MaHDT,
            targetMaND: record.MaND,
            ownerMaND: record.MaQuanLyKhu,
          }
        );
        return res.status(404).json({
          success: false,
          message: GENERIC_TAMTRU_ACCESS_ERROR,
        });
      }

      if (
        record.TamTru === 'DaChuyenTiep' ||
        (record.MaHDTKeTiep && record.TamTru !== 'CanXoaTamTru')
      ) {
        return res.status(400).json({
          success: false,
          message: `Khách thuê đã nối tiếp sang HĐ #${record.MaHDTKeTiep} tại cùng phòng, không cần xóa tạm trú ở hợp đồng cũ.`,
        });
      }

      const duDieuKienHuy =
        record.TamTru === 'CanXoaTamTru' || isTamTruConHieuLuc(record.TamTru);
      if (!duDieuKienHuy) {
        return res.status(400).json({
          success: false,
          message:
            'Hồ sơ này chưa có tạm trú hợp lệ hoặc đã được xóa tạm trú trước đó.',
        });
      }

      await TamTruModel.xacNhanDaHuy(record.MaHDT, record.MaND, {
        maCTHDT: record.MaCTHDT,
        ghiChu:
          sanitizeNote(ghiChu) ||
          'Chủ trọ / Quản lý đã xác nhận hoàn tất xóa đăng ký tạm trú.',
      });

      try {
        const notiRes = await TamTruModel.taoThongBaoTuDong({
          ndGui: currentMaND,
          dsNdNhan: [record.MaND],
          tieuDe: `[Tạm trú] Đã hoàn tất xóa tạm trú phòng ${record.TenPhong}`,
          noiDung: `Hồ sơ tạm trú của bạn tại phòng ${record.TenPhong} (${record.TenKhu}, HĐ #${record.MaHDT}) đã được Chủ trọ/Quản lý xác nhận xóa trên hệ thống.`,
        });
        if (notiRes) {
          emitThongBaoMoi(notiRes.dsNguoiNhan, notiRes.thongBao);
        }
      } catch (notiErr) {
        logServerError('TamTruController.xacNhanDaHuy.notify', req, notiErr, {
          maCTHDT: record.MaCTHDT,
          maHDT: record.MaHDT,
        });
      }

      return res.status(200).json({
        success: true,
        message: `Đã xác nhận xóa tạm trú cho ${record.HoTen}!`,
      });
    } catch (error) {
      logServerError('TamTruController.xacNhanDaHuy', req, error);
      return res.status(500).json({
        success: false,
        message: GENERIC_SERVER_ERROR_MESSAGE,
      });
    }
  },
  xoaTamTru: async (req, res) => {
    try {
      const maCTHDT = Number(req.params.maCTHDT);
      if (!Number.isInteger(maCTHDT) || maCTHDT <= 0) {
        return res.status(400).json({
          success: false,
          message: 'Thông tin tạm trú không hợp lệ.',
        });
      }

      const delRes = await TamTruModel.safeDelete(maCTHDT);

      if (delRes.reason === 'NOT_FOUND') {
        return res.status(404).json({
          success: false,
          message: 'Không tìm thấy tạm trú cần xóa.',
        });
      }

      return res.status(200).json({
        success: true,
        message: 'Đã xóa tạm trú thành công!',
      });
    } catch (error) {
      logServerError('TamTruController.xoaTamTru', req, error);
      return res.status(500).json({
        success: false,
        message: GENERIC_SERVER_ERROR_MESSAGE,
      });
    }
  },
};

module.exports = TamTruController;