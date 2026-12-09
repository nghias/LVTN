// server/src/app/controllers/hopDong.controller.js
const HopDongModel = require('../models/hopDong.model');
const HopDongService = require('../../services/hopDong.service');
const ChiTietHopDongModel = require('../models/chiTietHopDong.model');
const ThongBaoModel = require('../models/thongBao.model');
const TamTruModel = require('../models/tamTru.model');
const { emitThongBaoMoi } = require('../../services/socket.service');
const {
  safeDecrypt,
  getTodayVN,
  isValidDateStr,
  isMemberMovedOut,
} = require('../../utils/tamTru.util');

const TRANG_THAI_SUA_HOP_LE = ['ChoHieuLuc', 'ConHieuLuc', 'HetHan', 'DaHuy'];
const TRANG_THAI_LOC_HOP_LE = [
  'ChoHieuLuc',
  'ConHieuLuc',
  'HetHan',
  'DaThanhLy',
  'DaChuyenPhong',
  'DaHuy',
];
const TRANG_THAI_DA_DONG = ['HetHan', 'DaThanhLy', 'DaChuyenPhong', 'DaHuy'];
const LOAI_LIEN_KET_HOP_LE = ['KhoiTao', 'GiaHan', 'DoiDaiDien', 'ChuyenPhong'];

const GENERIC_SERVER_ERROR_MESSAGE =
  'Hệ thống tạm thời chưa thể xử lý yêu cầu, vui lòng thử lại sau!';
const GENERIC_CONTRACT_NOT_FOUND_OR_FORBIDDEN =
  'Không tìm thấy hợp đồng hoặc bạn không có quyền truy cập.';

const SYSTEM_ERROR_NAMES = new Set([
  'TypeError',
  'ReferenceError',
  'SyntaxError',
  'RangeError',
  'URIError',
  'EvalError',
]);

function logServerError(context, req, error, extra = {}) {
  console.error(
    JSON.stringify({
      level: 'ERROR',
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

function isInternalSystemError(error) {
  if (!error) return true;
  if (SYSTEM_ERROR_NAMES.has(error.name)) return true;
  if (error.sql || error.sqlState || error.errno) return true;
  if (
    typeof error.code === 'string' &&
    (error.code.startsWith('ER_') ||
      error.code.startsWith('ECONN') ||
      error.code.startsWith('ETIMEDOUT') ||
      error.code === 'ENOTFOUND' ||
      error.code === 'PROTOCOL_CONNECTION_LOST')
  ) {
    return true;
  }
  const status = Number(error.statusCode || error.status);
  return !Number.isInteger(status) || status < 400 || status >= 500;
}

function handleHopDongError(res, req, context, error, extra = {}) {
  logServerError(context, req, error, extra);

  if (error && error.code === 'REFERENTIAL_CONFLICT') {
    const currentStatus = extra.currentTrangThai || null;
    const isAlreadyClosed =
      currentStatus && TRANG_THAI_DA_DONG.includes(currentStatus);
    const suggestedTrangThai = isAlreadyClosed
      ? null
      : error.suggestedTrangThai ||
        (currentStatus === 'ConHieuLuc' ? 'DaThanhLy' : 'DaHuy');

    return res.status(409).json({
      thanhCong: false,
      code: 'REFERENTIAL_CONFLICT',
      thongBao: isAlreadyClosed
        ? error.message.replace(
            /Vui lòng .*? để bảo toàn lịch sử đối soát\./,
            'Hợp đồng này đã đóng và cần được lưu giữ để bảo toàn lịch sử đối soát.'
          )
        : error.message,
      suggestedTrangThai,
      details: error.details || null,
    });
  }

  if (error && error.code === 'UNPAID_DEBT_WARNING') {
    return res.status(409).json({
      thanhCong: false,
      code: 'UNPAID_DEBT_WARNING',
      thongBao: error.message,
      duLieu: error.data || null,
    });
  }

  if (
    error &&
    (error.code === 'ER_ROW_IS_REFERENCED_2' || error.errno === 1451)
  ) {
    const currentStatus = extra.currentTrangThai || null;
    const isAlreadyClosed =
      currentStatus && TRANG_THAI_DA_DONG.includes(currentStatus);
    return res.status(409).json({
      thanhCong: false,
      code: 'REFERENTIAL_CONFLICT',
      thongBao:
        'Không thể xóa hẳn hợp đồng vì đang có dữ liệu liên quan trong hệ thống. Vui lòng thanh lý hoặc chuyển trạng thái Đã hủy để bảo toàn lịch sử.',
      suggestedTrangThai: isAlreadyClosed
        ? null
        : currentStatus === 'ConHieuLuc'
          ? 'DaThanhLy'
          : 'DaHuy',
      details: null,
    });
  }

  if (error && (error.code === 'ER_DUP_ENTRY' || error.errno === 1062)) {
    return res.status(409).json({
      thanhCong: false,
      thongBao:
        'Phòng đã có hợp đồng còn hiệu lực hoặc dữ liệu hợp đồng bị trùng lặp, vui lòng kiểm tra lại.',
    });
  }

  if (
    error &&
    (error.code === 'ER_CHECK_CONSTRAINT_VIOLATED' || error.errno === 3819)
  ) {
    return res.status(400).json({
      thanhCong: false,
      thongBao:
        'Dữ liệu hợp đồng không thỏa mãn ràng buộc nghiệp vụ (ngày tháng, tiền cọc hoặc số lượng).',
    });
  }

  if (isInternalSystemError(error)) {
    return res.status(500).json({
      thanhCong: false,
      thongBao: GENERIC_SERVER_ERROR_MESSAGE,
    });
  }

  const status = Number(error.statusCode || error.status);
  return res.status(status).json({
    thanhCong: false,
    thongBao: error.message || GENERIC_SERVER_ERROR_MESSAGE,
  });
}

function extractVerifiedMaND(req) {
  const rawId = req.user?.maND ?? req.user?.MaND ?? req.user?.id ?? null;
  const parsed = Number(rawId);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

function sanitizeText(str = '', maxLength = 1000) {
  return String(str).replace(/[<>]/g, '').trim().slice(0, maxLength);
}

function parseOptionalNonNegativeNumber(value, fieldLabel) {
  if (value === undefined || value === null || String(value).trim() === '') {
    return { valid: true, value: null };
  }
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) {
    return { valid: false, error: `${fieldLabel} phải là số không âm hợp lệ.` };
  }
  return { valid: true, value: num };
}

function decryptMember(tv) {
  if (!tv) return tv;
  return {
    ...tv,
    CCCD: safeDecrypt(tv.CCCD),
    NoiCap: safeDecrypt(tv.NoiCap),
    SDT: safeDecrypt(tv.SDT),
    Email: safeDecrypt(tv.Email),
    DiaChi: safeDecrypt(tv.DiaChi),
  };
}

function decryptChiTietHopDong(chiTiet) {
  if (!chiTiet) return chiTiet;
  return {
    ...chiTiet,
    CCCDChuTro: safeDecrypt(chiTiet.CCCDChuTro),
    NoiCapChuTro: safeDecrypt(chiTiet.NoiCapChuTro),
    SDTChuTro: safeDecrypt(chiTiet.SDTChuTro),
    EmailChuTro: safeDecrypt(chiTiet.EmailChuTro),
    DiaChiChuTro: safeDecrypt(chiTiet.DiaChiChuTro),
    DanhSachThanhVien: Array.isArray(chiTiet.DanhSachThanhVien)
      ? chiTiet.DanhSachThanhVien.map(decryptMember)
      : [],
    ThanhVienCungPhong: Array.isArray(chiTiet.ThanhVienCungPhong)
      ? chiTiet.ThanhVienCungPhong.map(decryptMember)
      : [],
  };
}

async function requireManagerAndScope(req, res, maHDT = null, context = '') {
  const currentMaND = extractVerifiedMaND(req);
  if (!currentMaND) {
    res.status(401).json({
      thanhCong: false,
      thongBao: 'Phiên đăng nhập không hợp lệ, vui lòng đăng nhập lại.',
    });
    return null;
  }

  const nguoiDung = await HopDongModel.getNguoiDungById(currentMaND);
  if (
    !nguoiDung ||
    nguoiDung.TrangThai !== 'HoatDong' ||
    !['ChuTro', 'QuanLy'].includes(nguoiDung.Quyen)
  ) {
    res.status(403).json({
      thanhCong: false,
      thongBao: 'Bạn không có quyền thực hiện thao tác quản lý hợp đồng.',
    });
    return null;
  }

  if (maHDT !== null) {
    const idHDT = Number(maHDT);
    if (!Number.isInteger(idHDT) || idHDT <= 0) {
      res.status(400).json({
        thanhCong: false,
        thongBao: 'Mã hợp đồng không hợp lệ.',
      });
      return null;
    }

    const hd = await HopDongModel.getHopDongCoBanById(idHDT);
    if (!hd) {
      res.status(404).json({
        thanhCong: false,
        thongBao: GENERIC_CONTRACT_NOT_FOUND_OR_FORBIDDEN,
      });
      return null;
    }

    if (nguoiDung.Quyen !== 'ChuTro') {
      const ownsHD = await HopDongModel.checkHopDongThuocQuanLy(
        idHDT,
        nguoiDung.MaND
      );
      if (!ownsHD) {
        logServerWarn(context, req, 'FORBIDDEN_SCOPE', { maHDT: idHDT });
        res.status(404).json({
          thanhCong: false,
          thongBao: GENERIC_CONTRACT_NOT_FOUND_OR_FORBIDDEN,
        });
        return null;
      }
    }

    return { currentMaND, nguoiDung, hopDong: hd };
  }

  return { currentMaND, nguoiDung, hopDong: null };
}

function validateDanhSachThanhVien(danhSachTV, { ngayBD, ngayKT, trangThai }) {
  if (!Array.isArray(danhSachTV) || danhSachTV.length === 0) {
    return 'Hợp đồng phải có ít nhất 1 khách thuê.';
  }

  for (let i = 0; i < danhSachTV.length; i++) {
    const tv = danhSachTV[i];
    const nhanTV = tv?.HoTen ? `"${tv.HoTen}"` : `thứ ${i + 1}`;

    if (!Number.isInteger(Number(tv?.MaND)) || Number(tv.MaND) <= 0) {
      return `Thông tin khách thuê ở dòng ${i + 1} không hợp lệ.`;
    }
    if (tv.NgayVao && !isValidDateStr(tv.NgayVao)) {
      return `Ngày vào ở của thành viên ${nhanTV} không hợp lệ.`;
    }
    if (tv.NgayDi && !isValidDateStr(tv.NgayDi)) {
      return `Ngày chuyển đi của thành viên ${nhanTV} không hợp lệ.`;
    }
    const ngayVaoThucTe = tv.NgayVao || ngayBD;
    if (tv.NgayDi && tv.NgayDi < ngayVaoThucTe) {
      return `Ngày chuyển đi của thành viên ${nhanTV} không được nhỏ hơn Ngày vào (${ngayVaoThucTe}).`;
    }
    if (ngayVaoThucTe < ngayBD || ngayVaoThucTe > ngayKT) {
      return `Ngày vào ở của thành viên ${nhanTV} phải nằm trong thời hạn hợp đồng (${ngayBD} đến ${ngayKT}).`;
    }
  }

  const todayVN = getTodayVN();
  if (['ConHieuLuc', 'ChoHieuLuc'].includes(trangThai)) {
    const dsDangO = danhSachTV.filter(
      (tv) => !isMemberMovedOut(tv.NgayDi, todayVN)
    );
    if (dsDangO.length === 0) {
      return 'Hợp đồng phải có ít nhất 1 thành viên đang cư trú (chưa rời đi).';
    }
    const dsDaiDienDangO = dsDangO.filter((tv) => tv.VaiTro === 'DaiDien');
    if (dsDaiDienDangO.length > 1) {
      return 'Mỗi hợp đồng chỉ được có duy nhất 1 Người đại diện đang cư trú.';
    }
  }

  return null;
}

async function guiThongBaoNhacXoaTamTru(
  req,
  { currentMaND, maHDT, danhSachCanXoa = [], lyDoMoTa = '' }
) {
  if (!Array.isArray(danhSachCanXoa) || danhSachCanXoa.length === 0) return;

  try {
    const hdInfo = await HopDongModel.getHopDongCoBanById(maHDT);
    const chuTro = await TamTruModel.getThongTinChuTro();
    const tenPhong = hdInfo?.TenPhong || 'đang cập nhật';
    const tenKhu = hdInfo?.TenKhu || '';

    const dsRecords = await Promise.all(
      danhSachCanXoa.map((item) =>
        item.MaCTHDT
          ? TamTruModel.getOneByMaCTHDT(item.MaCTHDT)
          : TamTruModel.getOne(maHDT, item.MaND)
      )
    );
    const validRecords = dsRecords.filter(Boolean);
    if (validRecords.length === 0) return;

    const tenKhachList = validRecords
      .map((r) => `${r.HoTen}${r.NgayKTTamTru ? ` (hạn ${r.NgayKTTamTru})` : ''}`)
      .join(', ');

    const dsNguoiNhan = [
      hdInfo?.MaQuanLyKhu,
      chuTro?.MaND,
      ...validRecords.map((r) => r.MaND),
    ].filter(Boolean);

    const notiRes = await TamTruModel.taoThongBaoTuDong({
      ndGui: currentMaND,
      dsNdNhan: dsNguoiNhan,
      allowSelfNotify: true,
      tieuDe: `[Nhắc hủy tạm trú][HĐ #${maHDT}] Phòng ${tenPhong} có khách cần xóa tạm trú`,
      noiDung: `${
        lyDoMoTa || `Hợp đồng #${maHDT} (Phòng ${tenPhong}${tenKhu ? ` - ${tenKhu}` : ''})`
      } đã phát sinh thành viên rời đi trước hạn tạm trú. Vui lòng thực hiện xóa tạm trú trên VNeID/Dịch vụ công và xác nhận trong mục Quản lý Tạm trú cho: ${tenKhachList}.`,
    });

    if (notiRes) {
      emitThongBaoMoi(notiRes.dsNguoiNhan, notiRes.thongBao);
    }
  } catch (err) {
    logServerError('HopDongController.guiThongBaoNhacXoaTamTru', req, err, {
      maHDT,
    });
  }
}

async function guiThongBaoNhacCapNhatCT01(
  req,
  { currentMaND, maHDTCu, maHDTMoi, tenPhong = '', tenKhu = '', maQuanLyKhu = null }
) {
  try {
    const [chuTro, dsTVMoi] = await Promise.all([
      TamTruModel.getThongTinChuTro(),
      ChiTietHopDongModel.getThanhVienByMaHDT(maHDTMoi),
    ]);

    const dsCanCapNhat = dsTVMoi.filter((tv) => tv.TamTru === 'CanCapNhat');
    if (dsCanCapNhat.length === 0) return;

    const dsNguoiNhan = [
      maQuanLyKhu,
      chuTro?.MaND,
      ...dsCanCapNhat.map((tv) => tv.MaND),
    ].filter(Boolean);

    const tenTVList = dsCanCapNhat.map((tv) => tv.HoTen).join(', ');
    const notiRes = await TamTruModel.taoThongBaoTuDong({
      ndGui: currentMaND,
      dsNdNhan: dsNguoiNhan,
      allowSelfNotify: true,
      tieuDe: `[Cập nhật tạm trú CT01][HĐ #${maHDTMoi}] Thay đổi Người đại diện Phòng ${tenPhong}`,
      noiDung: `Hợp đồng #${maHDTCu} đã chuyển sang Hợp đồng #${maHDTMoi} (Phòng ${tenPhong}${
        tenKhu ? ` - ${tenKhu}` : ''
      }) với Người đại diện mới. Vui lòng xuất lại mẫu CT01 và cập nhật thông tin chủ hộ tạm trú cho: ${tenTVList}.`,
    });

    if (notiRes) {
      emitThongBaoMoi(notiRes.dsNguoiNhan, notiRes.thongBao);
    }
  } catch (err) {
    logServerError('HopDongController.guiThongBaoNhacCapNhatCT01', req, err, {
      maHDTCu,
      maHDTMoi,
    });
  }
}

const HopDongController = {
  // GET /api/hop-dong/danh-sach & /api/hop-dong/tim-kiem
  layDanhSachHopDong: async (req, res) => {
    try {
      const auth = await requireManagerAndScope(
        req,
        res,
        null,
        'HopDongController.layDanhSachHopDong'
      );
      if (!auth) return;

      await HopDongService.dongBoTrangThaiHopDong();

      const {
        tuKhoa = '',
        trangThai = '',
        maKhu = '',
        maPhong = '',
        loaiLienKet = '',
      } = req.query;

      const validTrangThai = TRANG_THAI_LOC_HOP_LE.includes(String(trangThai))
        ? String(trangThai)
        : '';
      const validLoaiLienKet = LOAI_LIEN_KET_HOP_LE.includes(
        String(loaiLienKet)
      )
        ? String(loaiLienKet)
        : '';

      const rows = await HopDongModel.getDanhSachHopDong({
        trangThai: validTrangThai,
        maKhu,
        maPhong,
        loaiLienKet: validLoaiLienKet,
        maND: auth.nguoiDung.MaND,
        quyen: auth.nguoiDung.Quyen,
      });

      let danhSach = rows.map((row) => ({
        ...row,
        SDTDaiDien: safeDecrypt(row.SDTDaiDien),
        CCCDDaiDien: safeDecrypt(row.CCCDDaiDien),
      }));

      if (tuKhoa && String(tuKhoa).trim() !== '') {
        const kw = String(tuKhoa).trim().toLowerCase();
        const maHDTIds = danhSach.map((r) => Number(r.MaHDT));
        const allMembers =
          await ChiTietHopDongModel.getSearchMembersByMaHDTList(maHDTIds);

        const membersByHDT = new Map();
        for (const m of allMembers) {
          const id = Number(m.MaHDT);
          if (!membersByHDT.has(id)) membersByHDT.set(id, []);
          membersByHDT.get(id).push({
            hoTen: (m.HoTen || '').toLowerCase(),
            tenTK: (m.TenTK || '').toLowerCase(),
            sdt: safeDecrypt(m.SDT).toLowerCase(),
            cccd: safeDecrypt(m.CCCD).toLowerCase(),
          });
        }

        danhSach = danhSach.filter((item) => {
          if (
            String(item.MaHDT).includes(kw) ||
            (item.TenPhong || '').toLowerCase().includes(kw) ||
            (item.TenKhu || '').toLowerCase().includes(kw) ||
            (item.TenDaiDien || '').toLowerCase().includes(kw) ||
            (item.SDTDaiDien || '').toLowerCase().includes(kw) ||
            (item.CCCDDaiDien || '').toLowerCase().includes(kw)
          ) {
            return true;
          }
          const tvList = membersByHDT.get(Number(item.MaHDT)) || [];
          return tvList.some(
            (m) =>
              m.hoTen.includes(kw) ||
              m.tenTK.includes(kw) ||
              m.sdt.includes(kw) ||
              m.cccd.includes(kw)
          );
        });
      }

      return res.status(200).json({
        thanhCong: true,
        thongBao: 'Lấy danh sách hợp đồng thành công',
        duLieu: danhSach,
        userRole: auth.nguoiDung.Quyen,
      });
    } catch (error) {
      logServerError('HopDongController.layDanhSachHopDong', req, error);
      return res.status(500).json({
        thanhCong: false,
        thongBao: GENERIC_SERVER_ERROR_MESSAGE,
      });
    }
  },

  // GET /api/hop-dong/du-lieu-tao-moi
  layDuLieuTaoMoi: async (req, res) => {
    try {
      const auth = await requireManagerAndScope(
        req,
        res,
        null,
        'HopDongController.layDuLieuTaoMoi'
      );
      if (!auth) return;

      await HopDongService.dongBoTrangThaiHopDong();
      const duLieu = await HopDongService.getDuLieuTaoMoi(
        auth.nguoiDung.MaND,
        auth.nguoiDung.Quyen
      );

      duLieu.danhSachKhachThue = (duLieu.danhSachKhachThue || []).map(
        decryptMember
      );

      return res.status(200).json({
        thanhCong: true,
        duLieu,
      });
    } catch (error) {
      logServerError('HopDongController.layDuLieuTaoMoi', req, error);
      return res.status(500).json({
        thanhCong: false,
        thongBao: GENERIC_SERVER_ERROR_MESSAGE,
      });
    }
  },

  // GET /api/hop-dong/chi-tiet/:maHDT & /api/hop-dong/cua-toi/:maHDT
  xemChiTietHopDong: async (req, res) => {
    try {
      const maHDT = Number(req.params.maHDT);
      const currentMaND = extractVerifiedMaND(req);

      if (!Number.isInteger(maHDT) || maHDT <= 0) {
        return res.status(400).json({
          thanhCong: false,
          thongBao: 'Thông tin hợp đồng không hợp lệ.',
        });
      }

      if (!currentMaND) {
        return res.status(401).json({
          thanhCong: false,
          thongBao: 'Vui lòng đăng nhập để xem hợp đồng.',
        });
      }

      const nguoiDung = await HopDongModel.getNguoiDungById(currentMaND);
      if (!nguoiDung || nguoiDung.TrangThai !== 'HoatDong') {
        return res.status(401).json({
          thanhCong: false,
          thongBao: 'Phiên đăng nhập không hợp lệ, vui lòng đăng nhập lại.',
        });
      }

      if (nguoiDung.Quyen === 'KhachThue') {
        const ownsContract = await HopDongModel.checkHopDongThuocKhachThue(
          maHDT,
          nguoiDung.MaND
        );
        if (!ownsContract) {
          logServerWarn(
            'HopDongController.xemChiTietHopDong',
            req,
            'FORBIDDEN_TENANT',
            { maHDT }
          );
          return res.status(404).json({
            thanhCong: false,
            thongBao: GENERIC_CONTRACT_NOT_FOUND_OR_FORBIDDEN,
          });
        }
      } else if (nguoiDung.Quyen === 'QuanLy') {
        const ownsHopDong = await HopDongModel.checkHopDongThuocQuanLy(
          maHDT,
          nguoiDung.MaND
        );
        if (!ownsHopDong) {
          logServerWarn(
            'HopDongController.xemChiTietHopDong',
            req,
            'FORBIDDEN_MANAGER',
            { maHDT }
          );
          return res.status(404).json({
            thanhCong: false,
            thongBao: GENERIC_CONTRACT_NOT_FOUND_OR_FORBIDDEN,
          });
        }
      } else if (nguoiDung.Quyen !== 'ChuTro') {
        logServerWarn(
          'HopDongController.xemChiTietHopDong',
          req,
          'FORBIDDEN_ROLE',
          { maHDT, quyen: nguoiDung.Quyen }
        );
        return res.status(403).json({
          thanhCong: false,
          thongBao: 'Bạn không có quyền xem chi tiết hợp đồng.',
        });
      }

      const rawChiTiet = await HopDongService.getChiTietHopDongById(maHDT);
      if (!rawChiTiet) {
        logServerWarn(
          'HopDongController.xemChiTietHopDong',
          req,
          'NOT_FOUND',
          { maHDT }
        );
        return res.status(404).json({
          thanhCong: false,
          thongBao: GENERIC_CONTRACT_NOT_FOUND_OR_FORBIDDEN,
        });
      }

      const chiTiet = decryptChiTietHopDong(rawChiTiet);

      if (nguoiDung.Quyen === 'KhachThue') {
        const yeuCauHuy = await HopDongModel.checkDaGuiYeuCauHuy(
          maHDT,
          nguoiDung.MaND
        );
        chiTiet.DaGuiYeuCauHuy = Boolean(yeuCauHuy);
        chiTiet.ThoiGianGuiYeuCauHuy = yeuCauHuy?.NgayGui || null;
      }

      return res.status(200).json({
        thanhCong: true,
        duLieu: chiTiet,
      });
    } catch (error) {
      logServerError('HopDongController.xemChiTietHopDong', req, error);
      return res.status(500).json({
        thanhCong: false,
        thongBao: GENERIC_SERVER_ERROR_MESSAGE,
      });
    }
  },

  // GET /api/hop-dong/cua-toi
  layDanhSachHopDongCuaToi: async (req, res) => {
    try {
      const currentMaND = extractVerifiedMaND(req);
      if (!currentMaND) {
        return res.status(401).json({
          thanhCong: false,
          thongBao: 'Phiên đăng nhập không hợp lệ, vui lòng đăng nhập lại.',
        });
      }

      const nguoiDung = await HopDongModel.getNguoiDungById(currentMaND);
      if (!nguoiDung || nguoiDung.TrangThai !== 'HoatDong') {
        return res.status(401).json({
          thanhCong: false,
          thongBao: 'Phiên đăng nhập không hợp lệ, vui lòng đăng nhập lại.',
        });
      }

      await HopDongService.dongBoTrangThaiHopDong();

      const { trangThai = '', tuKhoa = '' } = req.query;
      const rows = await HopDongModel.getDanhSachHopDongCuaToi(nguoiDung.MaND, {
        trangThai: sanitizeText(trangThai, 30),
        tuKhoa: sanitizeText(tuKhoa, 100),
      });

      const danhSach = rows.map((row) => ({
        ...row,
        SDTQuanLy: safeDecrypt(row.SDTQuanLy),
      }));

      return res.status(200).json({
        thanhCong: true,
        thongBao: 'Tải danh sách hợp đồng cá nhân thành công.',
        duLieu: danhSach,
      });
    } catch (error) {
      logServerError('HopDongController.layDanhSachHopDongCuaToi', req, error);
      return res.status(500).json({
        thanhCong: false,
        thongBao: GENERIC_SERVER_ERROR_MESSAGE,
      });
    }
  },

  // POST /api/hop-dong/cua-toi/:maHDT/yeu-cau-huy
  yeuCauHuyHopDong: async (req, res) => {
    try {
      const maHDT = Number(req.params.maHDT);
      const currentMaND = extractVerifiedMaND(req);

      if (!Number.isInteger(maHDT) || maHDT <= 0) {
        return res.status(400).json({
          thanhCong: false,
          thongBao: 'Thông tin hợp đồng không hợp lệ.',
        });
      }

      if (!currentMaND) {
        return res.status(401).json({
          thanhCong: false,
          thongBao: 'Vui lòng đăng nhập để thực hiện thao tác này.',
        });
      }

      const hopDongCuaToi = await HopDongModel.checkHopDongThuocKhachThue(
        maHDT,
        currentMaND
      );
      if (!hopDongCuaToi) {
        logServerWarn(
          'HopDongController.yeuCauHuyHopDong',
          req,
          'FORBIDDEN_OR_NOT_FOUND',
          { maHDT }
        );
        return res.status(404).json({
          thanhCong: false,
          thongBao: GENERIC_CONTRACT_NOT_FOUND_OR_FORBIDDEN,
        });
      }

      const todayVN = getTodayVN();
      if (
        !['ConHieuLuc', 'ChoHieuLuc'].includes(hopDongCuaToi.TrangThaiHopDong) ||
        isMemberMovedOut(hopDongCuaToi.NgayDi, todayVN)
      ) {
        return res.status(400).json({
          thanhCong: false,
          thongBao:
            'Chỉ có thể gửi yêu cầu đối với hợp đồng đang còn/chờ hiệu lực và bạn đang lưu trú.',
        });
      }

      const daGui = await HopDongModel.checkDaGuiYeuCauHuy(maHDT, currentMaND);
      if (daGui) {
        return res.status(409).json({
          thanhCong: false,
          thongBao:
            'Bạn đã gửi yêu cầu cho hợp đồng này và đang chờ phản hồi. Vui lòng kiểm tra mục Thông báo.',
        });
      }

      const lyDoHuy = sanitizeText(req.body?.lyDoHuy, 1000);
      const ngayDuKienTraPhong = sanitizeText(req.body?.ngayDuKienTraPhong, 20);
      const sdtLienHe = sanitizeText(req.body?.sdtLienHe, 15);
      const ghiChuThem = sanitizeText(req.body?.ghiChuThem, 500);

      if (!lyDoHuy || lyDoHuy.length < 10) {
        return res.status(400).json({
          thanhCong: false,
          thongBao: 'Vui lòng nhập lý do rõ ràng (tối thiểu 10 ký tự).',
        });
      }

      if (!isValidDateStr(ngayDuKienTraPhong)) {
        return res.status(400).json({
          thanhCong: false,
          thongBao: 'Vui lòng chọn ngày dự kiến bàn giao hợp lệ (YYYY-MM-DD).',
        });
      }

      if (ngayDuKienTraPhong < todayVN) {
        return res.status(400).json({
          thanhCong: false,
          thongBao:
            'Ngày dự kiến trả phòng/rời phòng không được ở trong quá khứ.',
        });
      }

      const { dsNguoiNhan, maLTB, tenPhong, tenKhu, tenNguoiGui, sdtNguoiGui } =
        await HopDongModel.getNguoiNhanYeuCauHuyHopDong(maHDT, currentMaND);

      if (!dsNguoiNhan || dsNguoiNhan.length === 0) {
        logServerWarn(
          'HopDongController.yeuCauHuyHopDong',
          req,
          'NO_RECIPIENTS',
          { maHDT }
        );
        return res.status(500).json({
          thanhCong: false,
          thongBao: GENERIC_SERVER_ERROR_MESSAGE,
        });
      }

      const laDaiDien = hopDongCuaToi.VaiTro === 'DaiDien';
      const vaiTroLabel = laDaiDien
        ? 'Người đại diện hợp đồng'
        : 'Thành viên cùng phòng';
      const [y, m, d] = ngayDuKienTraPhong.split('-');
      const ngayTraFormatted = `${d}/${m}/${y}`;
      const soDienThoai =
        sdtLienHe || safeDecrypt(sdtNguoiGui) || 'Chưa cập nhật';

      const tieuDe = laDaiDien
        ? `[Yêu cầu hủy HĐ #${maHDT}] Phòng ${tenPhong} - ${tenKhu}`
        : `[Yêu cầu rời phòng - HĐ #${maHDT}] Phòng ${tenPhong} - ${tenKhu}`;

      const moTaYeuCau = laDaiDien
        ? 'yêu cầu thanh lý/chấm dứt hợp đồng thuê phòng'
        : 'yêu cầu đăng ký chuyển đi khỏi phòng';

      const noiDung = [
        'Kính gửi Ban quản lý và Chủ trọ,',
        `Khách thuê ${tenNguoiGui} (${vaiTroLabel}) vừa gửi ${moTaYeuCau} với thông tin chi tiết:`,
        `• Mã hợp đồng: #${maHDT}`,
        `• Phòng / Khu trọ: Phòng ${tenPhong} - ${tenKhu}`,
        `• Ngày dự kiến rời phòng / bàn giao: ${ngayTraFormatted}`,
        `• Số điện thoại liên hệ: ${soDienThoai}`,
        `• Lý do: ${lyDoHuy}`,
        ghiChuThem ? `• Đề xuất / Ghi chú bàn giao: ${ghiChuThem}` : null,
        'Vui lòng phản hồi trực tiếp tại luồng thông báo này để xác nhận lịch kiểm tra và tất toán.',
      ]
        .filter(Boolean)
        .join('\n');

      const thongBaoMoi = await ThongBaoModel.createThongBao({
        ndGui: currentMaND,
        maLTB,
        tieuDe,
        noiDung,
        maTBGoc: null,
        dsNguoiNhan,
      });

      emitThongBaoMoi(dsNguoiNhan, thongBaoMoi);

      return res.status(201).json({
        thanhCong: true,
        thongBao: laDaiDien
          ? 'Đã gửi yêu cầu thanh lý hợp đồng tới Quản lý và Chủ trọ thành công!'
          : 'Đã gửi yêu cầu rời phòng tới Quản lý và Chủ trọ thành công!',
        duLieu: {
          maTB: thongBaoMoi?.MaTB,
          soNguoiNhan: dsNguoiNhan.length,
          thongBao: thongBaoMoi,
        },
      });
    } catch (error) {
      logServerError('HopDongController.yeuCauHuyHopDong', req, error);
      return res.status(500).json({
        thanhCong: false,
        thongBao: GENERIC_SERVER_ERROR_MESSAGE,
      });
    }
  },

  // POST /api/hop-dong/tao-moi
  taoHopDong: async (req, res) => {
    try {
      const auth = await requireManagerAndScope(
        req,
        res,
        null,
        'HopDongController.taoHopDong'
      );
      if (!auth) return;

      const body = req.body || {};
      const {
        MaPhong,
        MaHDTCu = null,
        LoaiLienKet = null,
        GiaPhongThoaThuan = null,
        MaGiaLucKy = null,
        NgayBD,
        NgayKT,
        NgayKy,
        TienCoc = 0,
        TienCocChuyenTiep = 0,
        TrangThai = null,
        KieuHopDong = null,
        DanhSachThanhVien,
        ChiSoDienBanGiao = null,
        ChiSoNuocBanGiao = null,
      } = body;

      if (KieuHopDong === 'TachHopDongRieng') {
        return res.status(400).json({
          thanhCong: false,
          thongBao:
            'Hệ thống không hỗ trợ tách nhiều hợp đồng riêng trên cùng 1 phòng. Vui lòng lập 1 hợp đồng chung và thêm thành viên ở ghép!',
        });
      }

      if (!MaPhong || !NgayBD || !NgayKT || !NgayKy) {
        return res.status(400).json({
          thanhCong: false,
          thongBao:
            'Vui lòng nhập đầy đủ phòng, ngày ký, ngày bắt đầu và ngày kết thúc.',
        });
      }

      if (
        !isValidDateStr(NgayKy) ||
        !isValidDateStr(NgayBD) ||
        !isValidDateStr(NgayKT)
      ) {
        return res.status(400).json({
          thanhCong: false,
          thongBao:
            'Định dạng ngày ký, ngày bắt đầu hoặc ngày kết thúc không hợp lệ.',
        });
      }

      if (NgayKy > NgayBD) {
        return res.status(400).json({
          thanhCong: false,
          thongBao: 'Ngày ký hợp đồng không được sau Ngày bắt đầu thuê.',
        });
      }

      if (NgayKT <= NgayBD) {
        return res.status(400).json({
          thanhCong: false,
          thongBao: 'Ngày kết thúc thuê phải lớn hơn Ngày bắt đầu thuê.',
        });
      }

      if (TrangThai && !['ChoHieuLuc', 'ConHieuLuc'].includes(TrangThai)) {
        return res.status(400).json({
          thanhCong: false,
          thongBao:
            'Trạng thái khi tạo mới hợp đồng chỉ được là "Chờ hiệu lực" hoặc "Còn hiệu lực".',
        });
      }

      if (LoaiLienKet && !LOAI_LIEN_KET_HOP_LE.includes(LoaiLienKet)) {
        return res.status(400).json({
          thanhCong: false,
          thongBao: 'Loại liên kết hợp đồng không hợp lệ.',
        });
      }

      const numChecks = [
        parseOptionalNonNegativeNumber(TienCoc, 'Tiền đặt cọc'),
        parseOptionalNonNegativeNumber(TienCocChuyenTiep, 'Tiền cọc chuyển tiếp'),
        parseOptionalNonNegativeNumber(GiaPhongThoaThuan, 'Giá phòng thỏa thuận'),
        parseOptionalNonNegativeNumber(ChiSoDienBanGiao, 'Chỉ số điện bàn giao'),
        parseOptionalNonNegativeNumber(ChiSoNuocBanGiao, 'Chỉ số nước bàn giao'),
      ];
      for (const check of numChecks) {
        if (!check.valid) {
          return res.status(400).json({ thanhCong: false, thongBao: check.error });
        }
      }

      if (auth.nguoiDung.Quyen !== 'ChuTro') {
        const isAllowed = await HopDongModel.checkPhongThuocQuanLy(
          Number(MaPhong),
          auth.nguoiDung.MaND
        );
        if (!isAllowed) {
          logServerWarn('HopDongController.taoHopDong', req, 'FORBIDDEN_ROOM', {
            maPhong: MaPhong,
          });
          return res.status(403).json({
            thanhCong: false,
            thongBao:
              'Bạn chỉ được phép tạo hợp đồng cho phòng thuộc khu trọ mình quản lý.',
          });
        }
        if (MaHDTCu) {
          const ownsOld = await HopDongModel.checkHopDongThuocQuanLy(
            Number(MaHDTCu),
            auth.nguoiDung.MaND
          );
          if (!ownsOld) {
            logServerWarn(
              'HopDongController.taoHopDong',
              req,
              'FORBIDDEN_OLD_CONTRACT',
              { maHDTCu }
            );
            return res.status(403).json({
              thanhCong: false,
              thongBao: 'Hợp đồng kỳ trước không thuộc khu trọ bạn quản lý.',
            });
          }
        }
      }

      const todayVN = getTodayVN();
      const targetTrangThai =
        TrangThai || (NgayBD > todayVN ? 'ChoHieuLuc' : 'ConHieuLuc');

      const danhSachTVHopLe = ChiTietHopDongModel.filterUniqueMembers(
        Array.isArray(DanhSachThanhVien) ? DanhSachThanhVien : []
      );

      const errTV = validateDanhSachThanhVien(danhSachTVHopLe, {
        ngayBD: NgayBD,
        ngayKT: NgayKT,
        trangThai: targetTrangThai,
      });
      if (errTV) {
        return res.status(400).json({ thanhCong: false, thongBao: errTV });
      }

      const dsDangO = danhSachTVHopLe.filter(
        (tv) => !isMemberMovedOut(tv.NgayDi, todayVN)
      );
      const coDaiDienDangO = dsDangO.some((tv) => tv.VaiTro === 'DaiDien');
      if (!coDaiDienDangO && dsDangO.length > 0) {
        danhSachTVHopLe.forEach((tv) => {
          tv.VaiTro =
            Number(tv.MaND) === Number(dsDangO[0].MaND)
              ? 'DaiDien'
              : 'ThanhVien';
        });
      }

      const result = await HopDongService.createHopDong({
        ...body,
        TrangThai: targetTrangThai,
        LoaiLienKet,
        GiaPhongThoaThuan,
        MaGiaLucKy,
        TienCoc: Number(TienCoc) || 0,
        TienCocChuyenTiep: Number(TienCocChuyenTiep) || 0,
        DanhSachThanhVien: danhSachTVHopLe,
        DanhSachMaPDV:
          body.DanhSachMaPDV ||
          body.DanhSachMaDV ||
          body.DanhSachPhiDichVu ||
          [],
        DanhSachDichVu: body.DanhSachDichVu || null,
        ChiSoDienBanGiao,
        ChiSoNuocBanGiao,
      });

      return res.status(201).json({
        thanhCong: true,
        thongBao:
          result.TrangThai === 'ChoHieuLuc'
            ? `Đã tạo hợp đồng #${result.MaHDT} ở trạng thái Chờ hiệu lực (tự kích hoạt vào ngày ${NgayBD}).`
            : `Tạo hợp đồng thuê phòng #${result.MaHDT} thành công!`,
        duLieu: result,
      });
    } catch (error) {
      return handleHopDongError(res, req, 'HopDongController.taoHopDong', error);
    }
  },

  // PUT /api/hop-dong/cap-nhat/:maHDT
  suaHopDong: async (req, res) => {
    try {
      const maHDT = Number(req.params.maHDT);
      const auth = await requireManagerAndScope(
        req,
        res,
        maHDT,
        'HopDongController.suaHopDong'
      );
      if (!auth) return;

      const body = req.body || {};
      const {
        MaPhong,
        MaHDTCu = null,
        GiaPhongThoaThuan,
        NgayBD,
        NgayKT,
        NgayKy,
        TienCoc = 0,
        TienCocChuyenTiep,
        TrangThai,
        DanhSachThanhVien,
      } = body;

      if (!MaPhong || !NgayBD || !NgayKT || !NgayKy) {
        return res.status(400).json({
          thanhCong: false,
          thongBao: 'Thông tin phòng và thời hạn hợp đồng không được để trống.',
        });
      }

      if (
        !isValidDateStr(NgayKy) ||
        !isValidDateStr(NgayBD) ||
        !isValidDateStr(NgayKT)
      ) {
        return res.status(400).json({
          thanhCong: false,
          thongBao: 'Định dạng ngày không hợp lệ.',
        });
      }

      if (NgayKy > NgayBD) {
        return res.status(400).json({
          thanhCong: false,
          thongBao: 'Ngày ký hợp đồng không được sau Ngày bắt đầu thuê.',
        });
      }

      if (NgayKT <= NgayBD) {
        return res.status(400).json({
          thanhCong: false,
          thongBao: 'Ngày kết thúc thuê phải lớn hơn Ngày bắt đầu thuê.',
        });
      }

      const numChecks = [
        parseOptionalNonNegativeNumber(TienCoc, 'Tiền đặt cọc'),
        parseOptionalNonNegativeNumber(TienCocChuyenTiep, 'Tiền cọc chuyển tiếp'),
        parseOptionalNonNegativeNumber(GiaPhongThoaThuan, 'Giá phòng thỏa thuận'),
      ];
      for (const check of numChecks) {
        if (!check.valid) {
          return res.status(400).json({ thanhCong: false, thongBao: check.error });
        }
      }

      if (MaHDTCu && Number(MaHDTCu) === maHDT) {
        return res.status(400).json({
          thanhCong: false,
          thongBao:
            'Hợp đồng kỳ trước không thể trùng với chính hợp đồng đang sửa.',
        });
      }

      if (TrangThai && !TRANG_THAI_SUA_HOP_LE.includes(TrangThai)) {
        return res.status(400).json({
          thanhCong: false,
          thongBao:
            TrangThai === 'DaThanhLy' || TrangThai === 'DaChuyenPhong'
              ? 'Vui lòng sử dụng đúng chức năng Thanh lý hoặc Chuyển phòng để quyết toán cọc và đồng bộ tạm trú.'
              : 'Trạng thái hợp đồng không hợp lệ.',
        });
      }

      const trangThaiSauCapNhat = TrangThai || auth.hopDong.TrangThai;

      if (auth.nguoiDung.Quyen !== 'ChuTro') {
        const ownsPhong = await HopDongModel.checkPhongThuocQuanLy(
          Number(MaPhong),
          auth.nguoiDung.MaND
        );
        if (!ownsPhong) {
          logServerWarn('HopDongController.suaHopDong', req, 'FORBIDDEN_ROOM', {
            maHDT,
            maPhong: MaPhong,
          });
          return res.status(403).json({
            thanhCong: false,
            thongBao:
              'Bạn chỉ được phép chỉnh sửa hợp đồng thuộc khu trọ mình quản lý.',
          });
        }
      }

      const danhSachTVHopLe = ChiTietHopDongModel.filterUniqueMembers(
        Array.isArray(DanhSachThanhVien) ? DanhSachThanhVien : []
      );

      const errTV = validateDanhSachThanhVien(danhSachTVHopLe, {
        ngayBD: NgayBD,
        ngayKT: NgayKT,
        trangThai: trangThaiSauCapNhat,
      });
      if (errTV) {
        return res.status(400).json({ thanhCong: false, thongBao: errTV });
      }

      const todayVN = getTodayVN();
      if (['ConHieuLuc', 'ChoHieuLuc'].includes(trangThaiSauCapNhat)) {
        const dsDangO = danhSachTVHopLe.filter(
          (tv) => !isMemberMovedOut(tv.NgayDi, todayVN)
        );
        if (!dsDangO.some((tv) => tv.VaiTro === 'DaiDien')) {
          return res.status(400).json({
            thanhCong: false,
            thongBao:
              'Hợp đồng còn hiệu lực phải có 1 Người đại diện đang cư trú. Nếu đại diện rời đi, vui lòng dùng chức năng Đổi đại diện hoặc Thanh lý.',
          });
        }
      }

      const updateRes = await HopDongService.updateHopDong(maHDT, {
        ...body,
        TrangThai: trangThaiSauCapNhat,
        DanhSachThanhVien: danhSachTVHopLe,
        DanhSachMaPDV:
          body.DanhSachMaPDV ||
          body.DanhSachMaDV ||
          body.DanhSachPhiDichVu ||
          [],
        DanhSachDichVu: body.DanhSachDichVu || null,
      });

      if (updateRes?.danhSachCanXoaTamTru?.length > 0) {
        await guiThongBaoNhacXoaTamTru(req, {
          currentMaND: auth.currentMaND,
          maHDT,
          danhSachCanXoa: updateRes.danhSachCanXoaTamTru,
        });
      }

      return res.status(200).json({
        thanhCong: true,
        thongBao:
          updateRes?.danhSachCanXoaTamTru?.length > 0
            ? 'Cập nhật hợp đồng thành công! Hệ thống đã tự động bật nhắc xóa tạm trú cho thành viên rời đi trước hạn.'
            : 'Cập nhật hợp đồng thành công!',
        duLieu: updateRes,
      });
    } catch (error) {
      return handleHopDongError(res, req, 'HopDongController.suaHopDong', error, {
        maHDT: req.params.maHDT,
      });
    }
  },

  // POST /api/hop-dong/:maHDT/thanh-vien
  themThanhVien: async (req, res) => {
    try {
      const maHDT = Number(req.params.maHDT);
      const auth = await requireManagerAndScope(
        req,
        res,
        maHDT,
        'HopDongController.themThanhVien'
      );
      if (!auth) return;

      const { MaND, NgayVao = null } = req.body || {};
      const idND = Number(MaND);
      if (!Number.isInteger(idND) || idND <= 0) {
        return res.status(400).json({
          thanhCong: false,
          thongBao: 'Vui lòng chọn khách thuê hợp lệ để thêm ở ghép.',
        });
      }
      if (NgayVao && !isValidDateStr(NgayVao)) {
        return res.status(400).json({
          thanhCong: false,
          thongBao: 'Ngày vào ở không hợp lệ (định dạng YYYY-MM-DD).',
        });
      }

      const result = await HopDongService.themThanhVien(maHDT, {
        MaND: idND,
        NgayVao: NgayVao || null,
      });

      return res.status(201).json({
        thanhCong: true,
        thongBao: `Đã thêm thành viên ở ghép thành công (${result.SoNguoiDangO}/${result.SoNguoiToiDa} người)${
          result.SoDichVuDaDongBo > 0
            ? ` và tự động cập nhật ${result.SoDichVuDaDongBo} dịch vụ tính theo người.`
            : '.'
        }`,
        duLieu: result,
      });
    } catch (error) {
      return handleHopDongError(
        res,
        req,
        'HopDongController.themThanhVien',
        error,
        { maHDT: req.params.maHDT }
      );
    }
  },

  // POST /api/hop-dong/:maHDT/thanh-vien/:maCTHDT/roi-phong
  roiPhongThanhVien: async (req, res) => {
    try {
      const maHDT = Number(req.params.maHDT);
      const maCTHDT = Number(req.params.maCTHDT);

      if (!Number.isInteger(maCTHDT) || maCTHDT <= 0) {
        return res.status(400).json({
          thanhCong: false,
          thongBao: 'Thông tin thành viên cần rời phòng không hợp lệ.',
        });
      }

      const auth = await requireManagerAndScope(
        req,
        res,
        maHDT,
        'HopDongController.roiPhongThanhVien'
      );
      if (!auth) return;

      const {
        NgayDi = null,
        ngayDi = null,
        ThuHoiThe = true,
        GhiChu = null,
      } = req.body || {};

      const ngayDiFinal = NgayDi || ngayDi || null;
      if (ngayDiFinal && !isValidDateStr(ngayDiFinal)) {
        return res.status(400).json({
          thanhCong: false,
          thongBao: 'Ngày rời phòng không hợp lệ (định dạng YYYY-MM-DD).',
        });
      }

      const result = await HopDongService.roiPhongThanhVien(maHDT, maCTHDT, {
        ngayDi: ngayDiFinal,
        thuHoiThe: ThuHoiThe !== false,
        ghiChu: GhiChu ? sanitizeText(GhiChu, 255) : null,
      });

      if (result.CanXoaTamTru) {
        await guiThongBaoNhacXoaTamTru(req, {
          currentMaND: auth.currentMaND,
          maHDT,
          danhSachCanXoa: [
            {
              MaCTHDT: result.MaCTHDT,
              MaND: result.MaND,
              NgayKTTamTru: result.NgayKTTamTru,
            },
          ],
          lyDoMoTa: `Thành viên ở ghép trong Hợp đồng #${maHDT}`,
        });
      }

      return res.status(200).json({
        thanhCong: true,
        thongBao: result.CanXoaTamTru
          ? 'Đã ghi nhận thành viên rời phòng, đồng bộ dịch vụ và bật cảnh báo Cần xóa tạm trú.'
          : 'Đã ghi nhận thành viên rời phòng thành công!',
        duLieu: result,
      });
    } catch (error) {
      return handleHopDongError(
        res,
        req,
        'HopDongController.roiPhongThanhVien',
        error,
        { maHDT: req.params.maHDT, maCTHDT: req.params.maCTHDT }
      );
    }
  },

  // POST /api/hop-dong/:maHDT/thanh-ly
  thanhLyHopDong: async (req, res) => {
    try {
      const maHDT = Number(req.params.maHDT);
      const auth = await requireManagerAndScope(
        req,
        res,
        maHDT,
        'HopDongController.thanhLyHopDong'
      );
      if (!auth) return;

      const {
        NgayKetThucThucTe = null,
        SoTienHoanCoc = 0,
        SoTienKhauTruCoc = 0,
        LyDoKetThuc = null,
        ChiSoDienCuoi = null,
        ChiSoNuocCuoi = null,
        ChoPhepGhiDeChiSo = false,
        BoQuaCanhBaoCongNo = false,
      } = req.body || {};

      if (NgayKetThucThucTe && !isValidDateStr(NgayKetThucThucTe)) {
        return res.status(400).json({
          thanhCong: false,
          thongBao: 'Ngày kết thúc thực tế không hợp lệ (YYYY-MM-DD).',
        });
      }

      const numChecks = [
        parseOptionalNonNegativeNumber(SoTienHoanCoc, 'Số tiền hoàn cọc'),
        parseOptionalNonNegativeNumber(SoTienKhauTruCoc, 'Số tiền khấu trừ cọc'),
        parseOptionalNonNegativeNumber(ChiSoDienCuoi, 'Chỉ số điện chốt trả phòng'),
        parseOptionalNonNegativeNumber(ChiSoNuocCuoi, 'Chỉ số nước chốt trả phòng'),
      ];
      for (const check of numChecks) {
        if (!check.valid) {
          return res.status(400).json({ thanhCong: false, thongBao: check.error });
        }
      }

      const result = await HopDongService.thanhLyHopDong(maHDT, {
        NgayKetThucThucTe: NgayKetThucThucTe || null,
        SoTienHoanCoc: Number(SoTienHoanCoc) || 0,
        SoTienKhauTruCoc: Number(SoTienKhauTruCoc) || 0,
        LyDoKetThuc: LyDoKetThuc ? sanitizeText(LyDoKetThuc, 500) : null,
        ChiSoDienCuoi,
        ChiSoNuocCuoi,
        ChoPhepGhiDeChiSo: Boolean(ChoPhepGhiDeChiSo),
        BoQuaCanhBaoCongNo: Boolean(BoQuaCanhBaoCongNo),
      });

      if (result.DanhSachCanXoaTamTru?.length > 0) {
        await guiThongBaoNhacXoaTamTru(req, {
          currentMaND: auth.currentMaND,
          maHDT,
          danhSachCanXoa: result.DanhSachCanXoaTamTru,
          lyDoMoTa: `Thanh lý Hợp đồng #${maHDT}`,
        });
      }

      return res.status(200).json({
        thanhCong: true,
        thongBao:
          result.DanhSachCanXoaTamTru?.length > 0
            ? `Đã thanh lý hợp đồng #${maHDT} thành công! Có ${result.DanhSachCanXoaTamTru.length} thành viên cần xóa tạm trú trong mục Quản lý Tạm trú.`
            : `Đã thanh lý hợp đồng #${maHDT} và giải phóng phòng thành công!`,
        duLieu: result,
      });
    } catch (error) {
      return handleHopDongError(
        res,
        req,
        'HopDongController.thanhLyHopDong',
        error,
        { maHDT: req.params.maHDT }
      );
    }
  },

  // POST /api/hop-dong/:maHDT/gia-han
  giaHanHopDong: async (req, res) => {
    try {
      const maHDTCu = Number(req.params.maHDT);
      const auth = await requireManagerAndScope(
        req,
        res,
        maHDTCu,
        'HopDongController.giaHanHopDong'
      );
      if (!auth) return;

      const {
        NgayBD,
        NgayKT,
        NgayKy = null,
        GiaPhongThoaThuan = null,
        TienCoc = null,
        TienCocChuyenTiep = null,
        SoTienHoanCoc = 0,
        SoTienKhauTruCoc = 0,
        LyDoKetThuc = 'Gia hạn sang hợp đồng kỳ mới',
        DanhSachThanhVien = null,
        DanhSachDichVu = null,
      } = req.body || {};

      if (!NgayBD || !NgayKT || !isValidDateStr(NgayBD) || !isValidDateStr(NgayKT)) {
        return res.status(400).json({
          thanhCong: false,
          thongBao: 'Vui lòng nhập Ngày bắt đầu và Ngày kết thúc gia hạn hợp lệ.',
        });
      }
      if (NgayKT <= NgayBD) {
        return res.status(400).json({
          thanhCong: false,
          thongBao: 'Ngày kết thúc gia hạn phải lớn hơn Ngày bắt đầu.',
        });
      }
      if (NgayKy && !isValidDateStr(NgayKy)) {
        return res.status(400).json({
          thanhCong: false,
          thongBao: 'Ngày ký gia hạn không hợp lệ.',
        });
      }
      if (NgayKy && NgayKy > NgayBD) {
        return res.status(400).json({
          thanhCong: false,
          thongBao: 'Ngày ký gia hạn không được sau Ngày bắt đầu.',
        });
      }

      const numChecks = [
        parseOptionalNonNegativeNumber(GiaPhongThoaThuan, 'Giá phòng thỏa thuận'),
        parseOptionalNonNegativeNumber(TienCoc, 'Tiền cọc hợp đồng mới'),
        parseOptionalNonNegativeNumber(TienCocChuyenTiep, 'Tiền cọc chuyển tiếp'),
        parseOptionalNonNegativeNumber(SoTienHoanCoc, 'Số tiền hoàn cọc'),
        parseOptionalNonNegativeNumber(SoTienKhauTruCoc, 'Số tiền khấu trừ cọc'),
      ];
      for (const check of numChecks) {
        if (!check.valid) {
          return res.status(400).json({ thanhCong: false, thongBao: check.error });
        }
      }

      const result = await HopDongService.giaHanHopDong(maHDTCu, {
        NgayBD,
        NgayKT,
        NgayKy,
        GiaPhongThoaThuan,
        TienCoc,
        TienCocChuyenTiep,
        SoTienHoanCoc: Number(SoTienHoanCoc) || 0,
        SoTienKhauTruCoc: Number(SoTienKhauTruCoc) || 0,
        LyDoKetThuc: LyDoKetThuc ? sanitizeText(LyDoKetThuc, 500) : null,
        DanhSachThanhVien,
        DanhSachDichVu,
      });

      if (result.DanhSachCanXoaTamTru?.length > 0) {
        await guiThongBaoNhacXoaTamTru(req, {
          currentMaND: auth.currentMaND,
          maHDT: maHDTCu,
          danhSachCanXoa: result.DanhSachCanXoaTamTru,
          lyDoMoTa: `Gia hạn từ HĐ #${maHDTCu} sang HĐ #${result.MaHDTMoi}`,
        });
      }

      return res.status(201).json({
        thanhCong: true,
        thongBao: `Đã gia hạn hợp đồng #${maHDTCu} sang hợp đồng mới #${result.MaHDTMoi} thành công!`,
        duLieu: result,
      });
    } catch (error) {
      return handleHopDongError(
        res,
        req,
        'HopDongController.giaHanHopDong',
        error,
        { maHDT: req.params.maHDT }
      );
    }
  },

  // POST /api/hop-dong/:maHDT/doi-dai-dien
  doiDaiDienHopDong: async (req, res) => {
    try {
      const maHDTCu = Number(req.params.maHDT);
      const auth = await requireManagerAndScope(
        req,
        res,
        maHDTCu,
        'HopDongController.doiDaiDienHopDong'
      );
      if (!auth) return;

      const {
        MaNDDaiDienMoi,
        DaiDienCuRoiDi = true,
        NgayChuyenDoi = null,
        NgayKT = null,
        GiaPhongThoaThuan = null,
        TienCoc = null,
        TienCocChuyenTiep = null,
        SoTienHoanCoc = 0,
        SoTienKhauTruCoc = 0,
        LyDoKetThuc = null,
        DanhSachDichVu = null,
      } = req.body || {};

      const idMoi = Number(MaNDDaiDienMoi);
      if (!Number.isInteger(idMoi) || idMoi <= 0) {
        return res.status(400).json({
          thanhCong: false,
          thongBao: 'Vui lòng chọn Người đại diện mới hợp lệ.',
        });
      }
      if (NgayChuyenDoi && !isValidDateStr(NgayChuyenDoi)) {
        return res.status(400).json({
          thanhCong: false,
          thongBao: 'Ngày chuyển đổi đại diện không hợp lệ (YYYY-MM-DD).',
        });
      }
      if (NgayKT && !isValidDateStr(NgayKT)) {
        return res.status(400).json({
          thanhCong: false,
          thongBao: 'Ngày kết thúc hợp đồng mới không hợp lệ (YYYY-MM-DD).',
        });
      }

      const numChecks = [
        parseOptionalNonNegativeNumber(GiaPhongThoaThuan, 'Giá phòng thỏa thuận'),
        parseOptionalNonNegativeNumber(TienCoc, 'Tiền cọc hợp đồng mới'),
        parseOptionalNonNegativeNumber(TienCocChuyenTiep, 'Tiền cọc chuyển tiếp'),
        parseOptionalNonNegativeNumber(SoTienHoanCoc, 'Số tiền hoàn cọc'),
        parseOptionalNonNegativeNumber(SoTienKhauTruCoc, 'Số tiền khấu trừ cọc'),
      ];
      for (const check of numChecks) {
        if (!check.valid) {
          return res.status(400).json({ thanhCong: false, thongBao: check.error });
        }
      }

      const result = await HopDongService.doiDaiDienHopDong(maHDTCu, {
        MaNDDaiDienMoi: idMoi,
        DaiDienCuRoiDi: Boolean(DaiDienCuRoiDi),
        NgayChuyenDoi: NgayChuyenDoi || null,
        NgayKT: NgayKT || null,
        GiaPhongThoaThuan,
        TienCoc,
        TienCocChuyenTiep,
        SoTienHoanCoc: Number(SoTienHoanCoc) || 0,
        SoTienKhauTruCoc: Number(SoTienKhauTruCoc) || 0,
        LyDoKetThuc: LyDoKetThuc ? sanitizeText(LyDoKetThuc, 500) : null,
        DanhSachDichVu,
      });

      if (result.DanhSachCanXoaTamTru?.length > 0) {
        await guiThongBaoNhacXoaTamTru(req, {
          currentMaND: auth.currentMaND,
          maHDT: maHDTCu,
          danhSachCanXoa: result.DanhSachCanXoaTamTru,
          lyDoMoTa: `Người đại diện cũ rời đi khi đổi đại diện sang HĐ #${result.MaHDTMoi}`,
        });
      }

      await guiThongBaoNhacCapNhatCT01(req, {
        currentMaND: auth.currentMaND,
        maHDTCu,
        maHDTMoi: result.MaHDTMoi,
        tenPhong: auth.hopDong.TenPhong,
        tenKhu: auth.hopDong.TenKhu,
        maQuanLyKhu: auth.hopDong.MaQuanLyKhu,
      });

      return res.status(201).json({
        thanhCong: true,
        thongBao: `Đã đổi Người đại diện thành công sang hợp đồng mới #${result.MaHDTMoi}! Hệ thống đã tự động chuyển tạm trú các thành viên ở lại sang trạng thái Cần cập nhật CT01.`,
        duLieu: result,
      });
    } catch (error) {
      return handleHopDongError(
        res,
        req,
        'HopDongController.doiDaiDienHopDong',
        error,
        { maHDT: req.params.maHDT }
      );
    }
  },

  // POST /api/hop-dong/:maHDT/chuyen-phong
  chuyenPhongHopDong: async (req, res) => {
    try {
      const maHDTCu = Number(req.params.maHDT);
      const auth = await requireManagerAndScope(
        req,
        res,
        maHDTCu,
        'HopDongController.chuyenPhongHopDong'
      );
      if (!auth) return;

      const {
        MaPhongMoi,
        NgayChuyenPhong = null,
        NgayKT = null,
        GiaPhongThoaThuan = null,
        TienCoc = null,
        TienCocChuyenTiep = null,
        SoTienHoanCoc = 0,
        SoTienKhauTruCoc = 0,
        LyDoKetThuc = null,
        DanhSachThanhVien = null,
        DanhSachDichVu = null,
        ChiSoDienCuoiPhongCu = null,
        ChiSoNuocCuoiPhongCu = null,
        ChiSoDienBanGiaoPhongMoi = null,
        ChiSoNuocBanGiaoPhongMoi = null,
        ChoPhepGhiDeChiSo = false,
      } = req.body || {};

      const idPhongMoi = Number(MaPhongMoi);
      if (!Number.isInteger(idPhongMoi) || idPhongMoi <= 0) {
        return res.status(400).json({
          thanhCong: false,
          thongBao: 'Vui lòng chọn phòng đích hợp lệ để chuyển phòng.',
        });
      }

      if (auth.nguoiDung.Quyen !== 'ChuTro') {
        const ownsTargetRoom = await HopDongModel.checkPhongThuocQuanLy(
          idPhongMoi,
          auth.nguoiDung.MaND
        );
        if (!ownsTargetRoom) {
          logServerWarn(
            'HopDongController.chuyenPhongHopDong',
            req,
            'FORBIDDEN_TARGET_ROOM',
            { maHDTCu, maPhongMoi: idPhongMoi }
          );
          return res.status(403).json({
            thanhCong: false,
            thongBao:
              'Bạn chỉ được phép chuyển khách sang phòng thuộc cơ sở mình phụ trách. Nếu chuyển sang cơ sở khác, vui lòng liên hệ Chủ trọ!',
          });
        }
      }

      if (NgayChuyenPhong && !isValidDateStr(NgayChuyenPhong)) {
        return res.status(400).json({
          thanhCong: false,
          thongBao: 'Ngày chuyển phòng không hợp lệ (YYYY-MM-DD).',
        });
      }
      if (NgayKT && !isValidDateStr(NgayKT)) {
        return res.status(400).json({
          thanhCong: false,
          thongBao: 'Ngày kết thúc hợp đồng mới không hợp lệ (YYYY-MM-DD).',
        });
      }

      const numChecks = [
        parseOptionalNonNegativeNumber(GiaPhongThoaThuan, 'Giá phòng thỏa thuận'),
        parseOptionalNonNegativeNumber(TienCoc, 'Tiền cọc phòng mới'),
        parseOptionalNonNegativeNumber(TienCocChuyenTiep, 'Tiền cọc chuyển tiếp'),
        parseOptionalNonNegativeNumber(SoTienHoanCoc, 'Số tiền hoàn cọc'),
        parseOptionalNonNegativeNumber(SoTienKhauTruCoc, 'Số tiền khấu trừ cọc'),
        parseOptionalNonNegativeNumber(ChiSoDienCuoiPhongCu, 'Chỉ số điện cuối phòng cũ'),
        parseOptionalNonNegativeNumber(ChiSoNuocCuoiPhongCu, 'Chỉ số nước cuối phòng cũ'),
        parseOptionalNonNegativeNumber(ChiSoDienBanGiaoPhongMoi, 'Chỉ số điện bàn giao phòng mới'),
        parseOptionalNonNegativeNumber(ChiSoNuocBanGiaoPhongMoi, 'Chỉ số nước bàn giao phòng mới'),
      ];
      for (const check of numChecks) {
        if (!check.valid) {
          return res.status(400).json({ thanhCong: false, thongBao: check.error });
        }
      }

      const result = await HopDongService.chuyenPhongHopDong(maHDTCu, {
        MaPhongMoi: idPhongMoi,
        NgayChuyenPhong: NgayChuyenPhong || null,
        NgayKT: NgayKT || null,
        GiaPhongThoaThuan,
        TienCoc,
        TienCocChuyenTiep,
        SoTienHoanCoc: Number(SoTienHoanCoc) || 0,
        SoTienKhauTruCoc: Number(SoTienKhauTruCoc) || 0,
        LyDoKetThuc: LyDoKetThuc ? sanitizeText(LyDoKetThuc, 500) : null,
        DanhSachThanhVien,
        DanhSachDichVu,
        ChiSoDienCuoiPhongCu,
        ChiSoNuocCuoiPhongCu,
        ChiSoDienBanGiaoPhongMoi,
        ChiSoNuocBanGiaoPhongMoi,
        ChoPhepGhiDeChiSo: Boolean(ChoPhepGhiDeChiSo),
      });

      if (result.DanhSachCanXoaTamTru?.length > 0) {
        await guiThongBaoNhacXoaTamTru(req, {
          currentMaND: auth.currentMaND,
          maHDT: maHDTCu,
          danhSachCanXoa: result.DanhSachCanXoaTamTru,
          lyDoMoTa: result.CungMaKhu
            ? `Chuyển phòng từ HĐ #${maHDTCu} sang HĐ #${result.MaHDTMoi}`
            : `Chuyển phòng sang cơ sở khác (từ HĐ #${maHDTCu} sang HĐ #${result.MaHDTMoi})`,
        });
      }

      return res.status(201).json({
        thanhCong: true,
        thongBao: result.CungMaKhu
          ? `Đã chuyển phòng thành công sang hợp đồng mới #${result.MaHDTMoi} (cùng cơ sở — đã giữ thẻ RFID và kế thừa tạm trú còn hạn).`
          : `Đã chuyển phòng sang cơ sở mới (HĐ #${result.MaHDTMoi}). Hệ thống đã thu hồi thẻ RFID cũ và tạo hồ sơ tạm trú mới tại cơ sở đích.`,
        duLieu: result,
      });
    } catch (error) {
      return handleHopDongError(
        res,
        req,
        'HopDongController.chuyenPhongHopDong',
        error,
        { maHDT: req.params.maHDT }
      );
    }
  },

  // DELETE /api/hop-dong/xoa/:maHDT (Safe Referential-Check Delete)
  xoaHopDong: async (req, res) => {
    let currentTrangThai = null;
    try {
      const maHDT = Number(req.params.maHDT);
      const auth = await requireManagerAndScope(
        req,
        res,
        maHDT,
        'HopDongController.xoaHopDong'
      );
      if (!auth) return;

      currentTrangThai = auth.hopDong.TrangThai;

      const daXoa = await HopDongService.deleteHopDong(maHDT);
      if (!daXoa) {
        return res.status(404).json({
          thanhCong: false,
          thongBao: 'Không tìm thấy hợp đồng cần xóa.',
        });
      }

      return res.status(200).json({
        thanhCong: true,
        thongBao: `Đã xóa hợp đồng #${maHDT} thành công!`,
      });
    } catch (error) {
      return handleHopDongError(res, req, 'HopDongController.xoaHopDong', error, {
        maHDT: req.params.maHDT,
        currentTrangThai,
      });
    }
  },
};

module.exports = HopDongController;