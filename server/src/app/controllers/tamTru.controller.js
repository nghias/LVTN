// server/src/app/controllers/tamTru.controller.js
const TamTruModel = require('../models/tamTru.model');
const HopDongModel = require('../models/hopDong.model');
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

const getPriorityRank = (item) => {
  if (item.CanHuyTamTru) return 0;
  if (item.TamTru === 'DangCho') return 1;
  if (
    item.HopDongDangHieuLuc &&
    (item.TamTru === 'ChuaDangKy' || item.DaHetHanTamTru || item.CanCapNhatChuHo)
  ) {
    return 2;
  }
  if (item.SapHetHanTamTru) return 3;
  if (!item.DaChuyenTiep && isTamTruConHieuLuc(item.TamTru)) return 4;
  return 5;
};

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

      await HopDongModel.dongBoHopDongQuaHan();
      const todayVN = getTodayVN();

      const [rows, chuTro] = await Promise.all([
        TamTruModel.getCuaNguoiThue(maND),
        TamTruModel.getThongTinChuTro(),
      ]);

      const danhSach = rows.map((row) => ({
        ...row,
        CoTamTruKyTruoc: Boolean(row.CoTamTruKyTruoc),
        DaDoiDaiDien: Boolean(row.DaDoiDaiDien),
        SDTQuanLy: safeDecrypt(row.SDTQuanLy),
        ...computeTamTruDerived(row, todayVN),
      }));

      // Chỉ trả CCCD / SĐT Chủ trọ khi khách thực sự có HĐ đang hiệu lực cần khai báo hoặc gia hạn VNeID
      const canHienThongTinChuTro = danhSach.some(
        (item) =>
          item.HopDongDangHieuLuc &&
          !item.DaChuyenTiep &&
          (item.TamTru === 'ChuaDangKy' ||
            item.TamTru === 'DangCho' ||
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

  // 2. [POST] /api/tam-tru/chon-hinh-thuc (Người thuê chọn Tự làm hoặc Nhờ chủ trọ làm giúp / Gia hạn)
  chonHinhThuc: async (req, res) => {
    try {
      const { maND } = extractAuthUser(req);
      if (!Number.isInteger(maND) || maND <= 0) {
        return res.status(401).json({
          success: false,
          message: 'Vui lòng đăng nhập để thực hiện thao tác này.',
        });
      }

      const maHDT = Number(req.body?.maHDT);
      const { hinhThuc } = req.body || {};

      if (
        !Number.isInteger(maHDT) ||
        maHDT <= 0 ||
        !['TuLam', 'ChuTroLamGiup'].includes(hinhThuc)
      ) {
        return res.status(400).json({
          success: false,
          message: 'Vui lòng chọn hợp đồng và hình thức khai báo hợp lệ.',
        });
      }

      const record = await TamTruModel.getOne(maHDT, maND);
      if (!record) {
        logServerWarn('TamTruController.chonHinhThuc', req, 'RECORD_NOT_FOUND', {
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

      if (isTamTruConHieuLuc(record.TamTru) && !derived.CanGiaHanTamTru) {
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

      const laYeuCauGiaHan = Boolean(
        derived.CanGiaHanTamTru || record.CoTamTruKyTruoc
      );

      await TamTruModel.chonHinhThuc(maHDT, maND, hinhThuc);

      // Gửi thông báo realtime cho Quản lý khu & Chủ trọ
      try {
        const chuTro = await TamTruModel.getThongTinChuTro();
        const dsNguoiNhan = [record.MaQuanLyKhu, chuTro?.MaND].filter(Boolean);
        const nhanHanhDong = laYeuCauGiaHan ? 'gia hạn tạm trú' : 'tạm trú';

        const tieuDe =
          hinhThuc === 'ChuTroLamGiup'
            ? `[Tạm trú] ${record.HoTen} (${record.TenPhong}) yêu cầu làm giúp ${nhanHanhDong}`
            : `[Tạm trú] ${record.HoTen} (${record.TenPhong}) đăng ký tự làm ${nhanHanhDong} trên VNeID`;

        const noiDung =
          hinhThuc === 'ChuTroLamGiup'
            ? `Khách thuê ${record.HoTen} tại phòng ${record.TenPhong} (${record.TenKhu}, HĐ #${maHDT}) vừa gửi yêu cầu nhờ Chủ trọ/Quản lý khai báo ${nhanHanhDong} giúp trên VNeID.`
            : `Khách thuê ${record.HoTen} tại phòng ${record.TenPhong} (${record.TenKhu}, HĐ #${maHDT}) đã chọn tự khai báo ${nhanHanhDong} trên ứng dụng VNeID. Vui lòng chú ý xác nhận trên VNeID khi có thông báo.`;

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
          maHDT,
        });
      }

      return res.status(200).json({
        success: true,
        message:
          hinhThuc === 'ChuTroLamGiup'
            ? 'Đã gửi yêu cầu làm giúp tạm trú tới Chủ trọ / Quản lý!'
            : 'Đã chuyển sang trạng thái Chờ tạm trú. Bạn có thể dùng thông tin bên dưới để khai báo trên VNeID!',
      });
    } catch (error) {
      logServerError('TamTruController.chonHinhThuc', req, error);
      return res.status(500).json({
        success: false,
        message: GENERIC_SERVER_ERROR_MESSAGE,
      });
    }
  },

  // 3. [GET] /api/tam-tru/danh-sach (Chủ trọ / Quản lý xem & lọc)
  getDanhSachQuanLy: async (req, res) => {
    try {
      const { maND, quyen } = extractAuthUser(req);
      if (!['ChuTro', 'QuanLy'].includes(quyen)) {
        return res.status(403).json({
          success: false,
          message: 'Bạn không có quyền truy cập quản lý tạm trú.',
        });
      }

      await HopDongModel.dongBoHopDongQuaHan();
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
        dangCho: fullList.filter(
          (i) => !i.DaChuyenTiep && i.TamTru === 'DangCho'
        ).length,
        chuaDangKy: fullList.filter(
          (i) =>
            !i.DaChuyenTiep &&
            i.HopDongDangHieuLuc &&
            i.TamTru === 'ChuaDangKy'
        ).length,
        daDangKy: fullList.filter(
          (i) =>
            !i.DaChuyenTiep &&
            isTamTruConHieuLuc(i.TamTru) &&
            !i.CanHuyTamTru &&
            !i.DaHetHanTamTru
        ).length,
        sapHetHan: fullList.filter((i) => i.SapHetHanTamTru).length,
        hetHan: fullList.filter(
          (i) => !i.DaChuyenTiep && (i.DaHetHanTamTru || i.TamTru === 'HetHan')
        ).length,
        daChuyenTiep: fullList.filter((i) => i.DaChuyenTiep).length,
        daHuy: fullList.filter((i) => isTamTruDaHuy(i.TamTru)).length,
      };

      let danhSach = fullList;

      if (trangThai) {
        if (trangThai === 'CanHuy') {
          danhSach = danhSach.filter((i) => i.CanHuyTamTru);
        } else if (trangThai === 'SapHetHan') {
          danhSach = danhSach.filter((i) => i.SapHetHanTamTru);
        } else if (trangThai === 'HetHan') {
          danhSach = danhSach.filter(
            (i) =>
              !i.DaChuyenTiep && (i.DaHetHanTamTru || i.TamTru === 'HetHan')
          );
        } else if (trangThai === 'DaChuyenTiep') {
          danhSach = danhSach.filter((i) => i.DaChuyenTiep);
        } else if (trangThai === 'DaDangKy') {
          danhSach = danhSach.filter(
            (i) =>
              !i.DaChuyenTiep &&
              isTamTruConHieuLuc(i.TamTru) &&
              !i.CanHuyTamTru &&
              !i.DaHetHanTamTru
          );
        } else if (trangThai === 'DaHuy') {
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
            String(item.MaHDT).includes(kw) ||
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

  // 4. [PATCH] /api/tam-tru/xac-nhan (Chủ trọ / Quản lý xác nhận đã xong tạm trú / gia hạn + thời hạn)
  xacNhanDaTamTru: async (req, res) => {
    try {
      const { maND: currentMaND, quyen } = extractAuthUser(req);
      if (!['ChuTro', 'QuanLy'].includes(quyen)) {
        return res.status(403).json({
          success: false,
          message: 'Bạn không có quyền xác nhận tạm trú.',
        });
      }

      const maHDT = Number(req.body?.maHDT);
      const maND = Number(req.body?.maND);
      const { ngayBDTamTru, ngayKTTamTru, hinhThuc } = req.body || {};

      if (
        !Number.isInteger(maHDT) ||
        maHDT <= 0 ||
        !Number.isInteger(maND) ||
        maND <= 0 ||
        !ngayBDTamTru ||
        !ngayKTTamTru
      ) {
        return res.status(400).json({
          success: false,
          message:
            'Vui lòng nhập đầy đủ thông tin, ngày bắt đầu và ngày kết thúc tạm trú.',
        });
      }

      if (!isValidDateStr(ngayBDTamTru) || !isValidDateStr(ngayKTTamTru)) {
        return res.status(400).json({
          success: false,
          message: 'Định dạng ngày tạm trú không hợp lệ (YYYY-MM-DD).',
        });
      }

      if (ngayKTTamTru <= ngayBDTamTru) {
        return res.status(400).json({
          success: false,
          message: 'Ngày hết hạn tạm trú phải lớn hơn ngày bắt đầu.',
        });
      }

      if (vuotQua24Thang(ngayBDTamTru, ngayKTTamTru)) {
        return res.status(400).json({
          success: false,
          message:
            'Thời hạn đăng ký/gia hạn tạm trú tối đa là 24 tháng (2 năm) theo Luật Cư trú 2020.',
        });
      }

      const todayVN = getTodayVN();
      if (ngayKTTamTru < todayVN) {
        return res.status(400).json({
          success: false,
          message: 'Ngày hết hạn tạm trú không được nhỏ hơn ngày hiện tại.',
        });
      }

      const record = await TamTruModel.getOne(maHDT, maND);
      if (!record) {
        logServerWarn('TamTruController.xacNhanDaTamTru', req, 'NOT_FOUND', {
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
          { maHDT, targetMaND: maND, ownerMaND: record.MaQuanLyKhu }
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
        record.CoTamTruKyTruoc ||
          isTamTruConHieuLuc(record.TamTru) ||
          record.TamTru === 'HetHan'
      );

      await TamTruModel.xacNhanDaTamTru(
        maHDT,
        maND,
        ngayBDTamTru,
        ngayKTTamTru,
        hinhThuc || null,
        laGiaHan
      );

      // Thông báo cho người thuê biết đã hoàn tất
      try {
        const nhan = laGiaHan ? 'gia hạn tạm trú' : 'đăng ký tạm trú';
        const notiRes = await TamTruModel.taoThongBaoTuDong({
          ndGui: currentMaND,
          dsNdNhan: [maND],
          tieuDe: `[Tạm trú] Đã hoàn tất ${nhan} phòng ${record.TenPhong}`,
          noiDung: `Hồ sơ ${nhan} của bạn tại phòng ${record.TenPhong} (${record.TenKhu}, HĐ #${maHDT}) đã được xác nhận thành công, có hiệu lực từ ${ngayBDTamTru} đến ${ngayKTTamTru}.`,
        });
        if (notiRes) {
          emitThongBaoMoi(notiRes.dsNguoiNhan, notiRes.thongBao);
        }
      } catch (notiErr) {
        logServerError('TamTruController.xacNhanDaTamTru.notify', req, notiErr, {
          maHDT,
          targetMaND: maND,
        });
      }

      return res.status(200).json({
        success: true,
        message: laGiaHan
          ? 'Đã xác nhận gia hạn tạm trú thành công!'
          : 'Đã xác nhận hoàn tất tạm trú thành công!',
      });
    } catch (error) {
      logServerError('TamTruController.xacNhanDaTamTru', req, error);
      return res.status(500).json({
        success: false,
        message: GENERIC_SERVER_ERROR_MESSAGE,
      });
    }
  },

  // 5. [PATCH] /api/tam-tru/huy (Chủ trọ / Quản lý xác nhận đã hủy tạm trú)
  xacNhanDaHuy: async (req, res) => {
    try {
      const { maND: currentMaND, quyen } = extractAuthUser(req);
      if (!['ChuTro', 'QuanLy'].includes(quyen)) {
        return res.status(403).json({
          success: false,
          message: 'Bạn không có quyền xác nhận hủy tạm trú.',
        });
      }

      const maHDT = Number(req.body?.maHDT);
      const maND = Number(req.body?.maND);

      if (
        !Number.isInteger(maHDT) ||
        maHDT <= 0 ||
        !Number.isInteger(maND) ||
        maND <= 0
      ) {
        return res.status(400).json({
          success: false,
          message: 'Thiếu thông tin hợp đồng hoặc khách thuê.',
        });
      }

      const record = await TamTruModel.getOne(maHDT, maND);
      if (!record) {
        logServerWarn('TamTruController.xacNhanDaHuy', req, 'NOT_FOUND', {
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
          { maHDT, targetMaND: maND, ownerMaND: record.MaQuanLyKhu }
        );
        return res.status(404).json({
          success: false,
          message: GENERIC_TAMTRU_ACCESS_ERROR,
        });
      }

      if (record.MaHDTKeTiep) {
        return res.status(400).json({
          success: false,
          message: `Khách thuê đã gia hạn sang HĐ #${record.MaHDTKeTiep} tại cùng phòng, không cần hủy tạm trú ở hợp đồng cũ.`,
        });
      }

      if (!isTamTruConHieuLuc(record.TamTru)) {
        return res.status(400).json({
          success: false,
          message:
            'Bản ghi này chưa có tạm trú hợp lệ hoặc đã được hủy trước đó.',
        });
      }

      await TamTruModel.xacNhanDaHuy(maHDT, maND);

      // Thông báo xác nhận cho người thuê
      try {
        const notiRes = await TamTruModel.taoThongBaoTuDong({
          ndGui: currentMaND,
          dsNdNhan: [maND],
          tieuDe: `[Tạm trú] Đã hoàn tất xóa tạm trú phòng ${record.TenPhong}`,
          noiDung: `Tạm trú của bạn tại phòng ${record.TenPhong} (${record.TenKhu}, HĐ #${maHDT}) đã được Chủ trọ/Quản lý xác nhận hủy trên hệ thống.`,
        });
        if (notiRes) {
          emitThongBaoMoi(notiRes.dsNguoiNhan, notiRes.thongBao);
        }
      } catch (notiErr) {
        logServerError('TamTruController.xacNhanDaHuy.notify', req, notiErr, {
          maHDT,
          targetMaND: maND,
        });
      }

      return res.status(200).json({
        success: true,
        message: `Đã xác nhận hủy tạm trú cho ${record.HoTen}!`,
      });
    } catch (error) {
      logServerError('TamTruController.xacNhanDaHuy', req, error);
      return res.status(500).json({
        success: false,
        message: GENERIC_SERVER_ERROR_MESSAGE,
      });
    }
  },
};

module.exports = TamTruController;