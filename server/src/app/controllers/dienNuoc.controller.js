// server/src/app/controllers/dienNuoc.controller.js
const ChiSoDienNuocModel = require('../models/chiSoDienNuoc.model');
const GiaDienNuocModel = require('../models/giaDienNuoc.model');
const KhuTroModel = require('../models/khuTro.model');
const PhongTroModel = require('../models/phongTro.model');
const HopDongModel = require('../models/hopDong.model');
const ChiTietHopDongModel = require('../models/chiTietHopDong.model');
const HoaDonModel = require('../models/hoaDon.model');

const GENERIC_SERVER_ERROR_MESSAGE =
  'Hệ thống tạm thời chưa thể xử lý yêu cầu, vui lòng thử lại sau!';
const GENERIC_NOT_FOUND_OR_FORBIDDEN =
  'Không tìm thấy bản ghi chỉ số hoặc bạn không có quyền truy cập.';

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

// Chuẩn hóa giá trị ngày về định dạng YYYY-MM-DD
const toYmd = (val) => {
  if (!val) return '';
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    const y = val.getFullYear();
    const m = String(val.getMonth() + 1).padStart(2, '0');
    const d = String(val.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return String(val).slice(0, 10);
};

// Helper thuần JS: Nhận diện bản ghi chỉ số bàn giao hợp đồng đầu kỳ thuần túy
// (Tiêu thụ = 0, trùng ngày NgayBD hợp đồng của phòng và chưa lập hóa đơn)
const isHandoverOnlyReading = (cs, hdStartSet, billedCSSet) => {
  if (!cs) return false;
  if (billedCSSet.has(Number(cs.MaCS))) return false;
  const zeroDiff =
    Number(cs.SoDienCu) === Number(cs.SoDienMoi) &&
    Number(cs.SoNuocCu) === Number(cs.SoNuocMoi);
  if (!zeroDiff) return false;
  const ngayGhi = toYmd(cs.NgayGhi);
  return hdStartSet.has(`${Number(cs.MaPhong)}_${ngayGhi}`);
};

// Helper gọi HoaDonModel an toàn (ưu tiên hàm lọc theo phòng, tự fallback sang getAll)
const getInvoicesByRoomId = async (maPhong) => {
  const roomId = Number(maPhong);
  if (typeof HoaDonModel.getByRoomIds === 'function') {
    return (await HoaDonModel.getByRoomIds([roomId])) || [];
  }
  if (typeof HoaDonModel.getByMaPhongList === 'function') {
    return (await HoaDonModel.getByMaPhongList([roomId])) || [];
  }
  if (typeof HoaDonModel.getAll === 'function') {
    const allInvoices = (await HoaDonModel.getAll()) || [];
    return allInvoices.filter((hd) => Number(hd.MaPhong) === roomId);
  }
  return [];
};

const getInvoiceByMaCS = async (maCS) => {
  const id = Number(maCS);
  if (typeof HoaDonModel.getByMaCS === 'function') {
    return (await HoaDonModel.getByMaCS(id)) || null;
  }
  if (typeof HoaDonModel.getAll === 'function') {
    const allInvoices = (await HoaDonModel.getAll()) || [];
    return allInvoices.find((hd) => Number(hd.MaCS) === id) || null;
  }
  return null;
};

// Kiểm tra các bản ghi chỉ số trong cùng tháng của 1 phòng (thông qua các Model độc lập)
const inspectMonthlyReadings = async (maPhong, ngayGhi, excludeMaCS = null) => {
  const [csInMonth, roomContracts, roomInvoices] = await Promise.all([
    ChiSoDienNuocModel.getByPhongAndMonth(maPhong, ngayGhi, excludeMaCS),
    HopDongModel.getByMaPhongList([Number(maPhong)]),
    getInvoicesByRoomId(maPhong),
  ]);

  if (!csInMonth || csInMonth.length === 0) {
    return { existingMonthly: null, sameDayHandover: null, sameDayAny: null };
  }

  const hdStartSet = new Set(
    (roomContracts || [])
      .filter((h) => h.NgayBD)
      .map((h) => `${Number(h.MaPhong)}_${toYmd(h.NgayBD)}`)
  );
  const billedCSSet = new Set((roomInvoices || []).map((hd) => Number(hd.MaCS)));
  const targetDate = toYmd(ngayGhi);

  const existingMonthly =
    csInMonth.find((cs) => !isHandoverOnlyReading(cs, hdStartSet, billedCSSet)) ||
    null;

  const sameDayAny =
    csInMonth.find((cs) => toYmd(cs.NgayGhi) === targetDate) || null;

  const sameDayHandover =
    sameDayAny && isHandoverOnlyReading(sameDayAny, hdStartSet, billedCSSet)
      ? sameDayAny
      : null;

  return { existingMonthly, sameDayHandover, sameDayAny };
};

// Lấy danh sách phòng và khung thời gian cư trú của Khách thuê thông qua các Model độc lập
const getTenantRentalWindows = async (maND) => {
  const [dsChiTiet, dsHopDong, dsKhuTro] = await Promise.all([
    ChiTietHopDongModel.getByMaND(maND),
    HopDongModel.getAll(),
    KhuTroModel.getAll(),
  ]);

  if (!dsChiTiet || dsChiTiet.length === 0) {
    return { rooms: [], windows: [] };
  }

  const hdMap = new Map((dsHopDong || []).map((h) => [Number(h.MaHDT), h]));
  const khuMap = new Map((dsKhuTro || []).map((k) => [Number(k.MaKhu), k]));

  const windows = [];
  const roomIdSet = new Set();

  for (const ct of dsChiTiet) {
    const hd = hdMap.get(Number(ct.MaHDT));
    if (!hd) continue;
    const maPhong = Number(hd.MaPhong);
    roomIdSet.add(maPhong);
    windows.push({
      MaPhong: maPhong,
      startDate: toYmd(ct.NgayVao || hd.NgayBD),
      endDate: toYmd(ct.NgayDi || hd.NgayKT),
    });
  }

  if (roomIdSet.size === 0) {
    return { rooms: [], windows: [] };
  }

  const maKhuIds = (dsKhuTro || []).map((k) => Number(k.MaKhu));
  const allRooms =
    typeof PhongTroModel.getByMaKhuIds === 'function'
      ? (await PhongTroModel.getByMaKhuIds(maKhuIds)) || []
      : (await PhongTroModel.getAll()) || [];

  const rooms = allRooms
    .filter((p) => roomIdSet.has(Number(p.MaPhong)))
    .map((p) => {
      const khu = khuMap.get(Number(p.MaKhu));
      return {
        MaPhong: Number(p.MaPhong),
        TenPhong: p.TenPhong,
        MaKhu: Number(p.MaKhu),
        TrangThai: p.TrangThai,
        TenKhu: khu ? khu.TenKhu : '',
      };
    });

  return { rooms, windows };
};

const DienNuocController = {
  // [GET] /api/dien-nuoc/nguoi-thue (?maPhong=...&thangNam=...&search=...)
  getDanhSachChiSoNguoiThue: async (req, res) => {
    try {
      const { maPhong = '', thangNam = '', search = '' } = req.query;
      const maND = Number(req.user?.maND || req.user?.MaND);

      const { rooms: myRooms, windows: myWindows } =
        await getTenantRentalWindows(maND);
      const allowedRoomIds = myRooms.map((r) => Number(r.MaPhong));

      if (allowedRoomIds.length === 0) {
        const giaHienTai = (await GiaDienNuocModel.getCurrentPrice()) || {
          GiaDien: 3800,
          GiaNuoc: 18000,
          NgayApDung: '2026-08-01',
        };
        return res.status(200).json({
          success: true,
          data: [],
          giaHienTai,
          phongList: [],
        });
      }

      const [dsChiSoAll, dsGia] = await Promise.all([
        ChiSoDienNuocModel.getByMaPhongList(allowedRoomIds),
        GiaDienNuocModel.getAll(),
      ]);

      const giaHienTai = dsGia[0] || {
        GiaDien: 3800,
        GiaNuoc: 18000,
        NgayApDung: '2026-08-01',
      };

      // Cô lập chỉ số điện nước trong đúng khoảng thời gian cư trú của khách thuê
      const dsChiSoHopLe = (dsChiSoAll || []).filter((cs) => {
        const roomId = Number(cs.MaPhong);
        const ngayGhi = toYmd(cs.NgayGhi);
        return myWindows.some(
          (w) =>
            w.MaPhong === roomId &&
            (!w.startDate || ngayGhi >= w.startDate) &&
            (!w.endDate || ngayGhi <= w.endDate)
        );
      });

      let data = dsChiSoHopLe.map((cs) => {
        const room = myRooms.find(
          (r) => Number(r.MaPhong) === Number(cs.MaPhong)
        );
        const matchedPrice =
          dsGia.find((g) => String(g.NgayApDung) <= String(cs.NgayGhi)) ||
          giaHienTai;

        const soDienTieuThu = Math.max(
          0,
          Number(cs.SoDienMoi) - Number(cs.SoDienCu)
        );
        const soNuocTieuThu = Math.max(
          0,
          Number(cs.SoNuocMoi) - Number(cs.SoNuocCu)
        );
        const tienDienTamTinh = soDienTieuThu * Number(matchedPrice.GiaDien);
        const tienNuocTamTinh = soNuocTieuThu * Number(matchedPrice.GiaNuoc);

        return {
          ...cs,
          TenPhong: room ? room.TenPhong : `Phòng #${cs.MaPhong}`,
          MaKhu: room ? room.MaKhu : null,
          TenKhu: room && room.TenKhu ? room.TenKhu : '',
          SoDienTieuThu: soDienTieuThu,
          SoNuocTieuThu: soNuocTieuThu,
          DonGiaDienApDung: Number(matchedPrice.GiaDien),
          DonGiaNuocApDung: Number(matchedPrice.GiaNuoc),
          TienDienTamTinh: tienDienTamTinh,
          TienNuocTamTinh: tienNuocTamTinh,
          TongTienDienNuoc: tienDienTamTinh + tienNuocTamTinh,
        };
      });

      if (maPhong) {
        data = data.filter((item) => Number(item.MaPhong) === Number(maPhong));
      }

      if (thangNam && thangNam.trim() !== '') {
        data = data.filter(
          (item) =>
            item.NgayGhi && toYmd(item.NgayGhi).startsWith(thangNam.trim())
        );
      }

      if (search && search.trim() !== '') {
        const kw = search.trim().toLowerCase();
        data = data.filter(
          (item) =>
            item.TenPhong.toLowerCase().includes(kw) ||
            item.TenKhu.toLowerCase().includes(kw) ||
            String(item.MaCS).includes(kw)
        );
      }

      return res.status(200).json({
        success: true,
        data,
        giaHienTai,
        phongList: myRooms,
      });
    } catch (error) {
      logServerError(
        'DienNuocController.getDanhSachChiSoNguoiThue',
        req,
        error
      );
      return res.status(500).json({
        success: false,
        message: GENERIC_SERVER_ERROR_MESSAGE,
      });
    }
  },

  // Hàm nội bộ: Lấy Khu trọ & Phòng theo quyền (Fail-closed: chỉ ChuTro & QuanLy)
  getAccessibleKhusAndRooms: async (user) => {
    const quyen = user?.quyen || user?.Quyen || '';
    const maND = Number(user?.maND || user?.MaND || 0);

    let allowedKhus = [];
    if (quyen === 'ChuTro') {
      allowedKhus = await KhuTroModel.getAll();
    } else if (quyen === 'QuanLy') {
      allowedKhus = await KhuTroModel.getByMaND(maND);
    } else {
      return { allowedKhus: [], allowedRooms: [], allowedRoomIds: [] };
    }

    if (!allowedKhus || allowedKhus.length === 0) {
      return { allowedKhus: [], allowedRooms: [], allowedRoomIds: [] };
    }

    const maKhuIds = allowedKhus.map((k) => Number(k.MaKhu));
    const allowedRooms = await PhongTroModel.getByMaKhuIds(maKhuIds);
    const allowedRoomIds = allowedRooms.map((r) => Number(r.MaPhong));

    return { allowedKhus, allowedRooms, allowedRoomIds };
  },

  // 1. [GET] /api/dien-nuoc/options (?thangNam=YYYY-MM)
  getOptions: async (req, res) => {
    try {
      const { thangNam = '' } = req.query;

      const [
        { allowedKhus, allowedRooms, allowedRoomIds },
        giaHienTai,
        dsChiSo,
        dsHopDong,
        dsHoaDon,
      ] = await Promise.all([
        DienNuocController.getAccessibleKhusAndRooms(req.user),
        GiaDienNuocModel.getCurrentPrice(),
        ChiSoDienNuocModel.getAll(),
        HopDongModel.getAll(),
        HoaDonModel.getAll(),
      ]);

      const hdStartSet = new Set(
        (dsHopDong || [])
          .filter((h) => h.NgayBD)
          .map((h) => `${Number(h.MaPhong)}_${toYmd(h.NgayBD)}`)
      );
      const billedCSSet = new Set(
        (dsHoaDon || []).map((hd) => Number(hd.MaCS))
      );

      const latestIndexByRoom = {};
      const recordedInMonthByRoom = {};

      for (const cs of dsChiSo || []) {
        const roomId = Number(cs.MaPhong);
        if (!allowedRoomIds.includes(roomId)) continue;

        if (!latestIndexByRoom[roomId]) {
          latestIndexByRoom[roomId] = {
            SoDienMoiGanNhat: Number(cs.SoDienMoi) || 0,
            SoNuocMoiGanNhat: Number(cs.SoNuocMoi) || 0,
            NgayGhiGanNhat: cs.NgayGhi,
          };
        }

        const ngayGhiStr = toYmd(cs.NgayGhi);
        const laBanGiaoThuan = isHandoverOnlyReading(
          cs,
          hdStartSet,
          billedCSSet
        );

        if (
          thangNam &&
          ngayGhiStr.startsWith(thangNam.trim()) &&
          !laBanGiaoThuan &&
          !recordedInMonthByRoom[roomId]
        ) {
          recordedInMonthByRoom[roomId] = {
            MaCS: cs.MaCS,
            SoDienCu: Number(cs.SoDienCu),
            SoDienMoi: Number(cs.SoDienMoi),
            SoNuocCu: Number(cs.SoNuocCu),
            SoNuocMoi: Number(cs.SoNuocMoi),
            NgayGhi: cs.NgayGhi,
          };
        }
      }

      const phongList = allowedRooms.map((room) => {
        const roomId = Number(room.MaPhong);
        const khu = allowedKhus.find(
          (k) => Number(k.MaKhu) === Number(room.MaKhu)
        );
        const latest = latestIndexByRoom[roomId] || null;
        const recordedMonth = recordedInMonthByRoom[roomId] || null;

        return {
          MaPhong: room.MaPhong,
          MaKhu: room.MaKhu,
          TenPhong: room.TenPhong,
          TrangThai: room.TrangThai,
          TenKhu: khu ? khu.TenKhu : '',
          SoDienGoiY: latest ? latest.SoDienMoiGanNhat : 0,
          SoNuocGoiY: latest ? latest.SoNuocMoiGanNhat : 0,
          NgayGhiGanNhat: latest ? latest.NgayGhiGanNhat : null,
          DaGhiThangNay: Boolean(recordedMonth),
          ChiSoThangNay: recordedMonth,
        };
      });

      return res.status(200).json({
        success: true,
        data: {
          khuTroList: allowedKhus,
          phongList,
          giaHienTai,
        },
      });
    } catch (error) {
      logServerError('DienNuocController.getOptions', req, error);
      return res.status(500).json({
        success: false,
        message: GENERIC_SERVER_ERROR_MESSAGE,
      });
    }
  },

  // 2. [GET] /api/dien-nuoc
  getDanhSachChiSo: async (req, res) => {
    try {
      const { maKhu = '', maPhong = '', thangNam = '', search = '' } = req.query;

      const [{ allowedKhus, allowedRooms, allowedRoomIds }, dsChiSoAll, dsGia] =
        await Promise.all([
          DienNuocController.getAccessibleKhusAndRooms(req.user),
          ChiSoDienNuocModel.getAll(),
          GiaDienNuocModel.getAll(),
        ]);

      const giaHienTai = dsGia[0] || { GiaDien: 3800, GiaNuoc: 18000 };

      const filtered = (dsChiSoAll || []).filter((cs) =>
        allowedRoomIds.includes(Number(cs.MaPhong))
      );

      let data = filtered.map((cs) => {
        const room = allowedRooms.find(
          (r) => Number(r.MaPhong) === Number(cs.MaPhong)
        );
        const khu = room
          ? allowedKhus.find((k) => Number(k.MaKhu) === Number(room.MaKhu))
          : null;

        const matchedPrice =
          dsGia.find((g) => String(g.NgayApDung) <= String(cs.NgayGhi)) ||
          giaHienTai;

        const soDienTieuThu = Math.max(
          0,
          Number(cs.SoDienMoi) - Number(cs.SoDienCu)
        );
        const soNuocTieuThu = Math.max(
          0,
          Number(cs.SoNuocMoi) - Number(cs.SoNuocCu)
        );
        const tienDienTamTinh = soDienTieuThu * Number(matchedPrice.GiaDien);
        const tienNuocTamTinh = soNuocTieuThu * Number(matchedPrice.GiaNuoc);

        return {
          ...cs,
          TenPhong: room ? room.TenPhong : `Phòng #${cs.MaPhong}`,
          MaKhu: room ? room.MaKhu : null,
          TenKhu: khu ? khu.TenKhu : '',
          SoDienTieuThu: soDienTieuThu,
          SoNuocTieuThu: soNuocTieuThu,
          DonGiaDienApDung: Number(matchedPrice.GiaDien),
          DonGiaNuocApDung: Number(matchedPrice.GiaNuoc),
          TienDienTamTinh: tienDienTamTinh,
          TienNuocTamTinh: tienNuocTamTinh,
          TongTienDienNuoc: tienDienTamTinh + tienNuocTamTinh,
        };
      });

      if (maKhu) {
        data = data.filter((item) => Number(item.MaKhu) === Number(maKhu));
      }
      if (maPhong) {
        data = data.filter((item) => Number(item.MaPhong) === Number(maPhong));
      }
      if (thangNam && thangNam.trim() !== '') {
        data = data.filter(
          (item) =>
            item.NgayGhi && toYmd(item.NgayGhi).startsWith(thangNam.trim())
        );
      }
      if (search && search.trim() !== '') {
        const kw = search.trim().toLowerCase();
        data = data.filter(
          (item) =>
            item.TenPhong.toLowerCase().includes(kw) ||
            item.TenKhu.toLowerCase().includes(kw) ||
            String(item.MaCS).includes(kw)
        );
      }

      return res.status(200).json({
        success: true,
        data,
        giaHienTai,
        khuTroList: allowedKhus,
        phongList: allowedRooms,
      });
    } catch (error) {
      logServerError('DienNuocController.getDanhSachChiSo', req, error);
      return res.status(500).json({
        success: false,
        message: GENERIC_SERVER_ERROR_MESSAGE,
      });
    }
  },

  // 3. [GET] /api/dien-nuoc/chi-so/:maCS
  getChiTietChiSo: async (req, res) => {
    try {
      const maCS = Number(req.params.maCS);
      if (!Number.isInteger(maCS) || maCS <= 0) {
        return res.status(400).json({
          success: false,
          message: 'Thông tin chỉ số không hợp lệ.',
        });
      }

      const chiSo = await ChiSoDienNuocModel.getById(maCS);
      if (!chiSo) {
        logServerWarn('DienNuocController.getChiTietChiSo', req, 'NOT_FOUND', {
          maCS,
        });
        return res.status(404).json({
          success: false,
          message: GENERIC_NOT_FOUND_OR_FORBIDDEN,
        });
      }

      const { allowedKhus, allowedRooms, allowedRoomIds } =
        await DienNuocController.getAccessibleKhusAndRooms(req.user);

      if (!allowedRoomIds.includes(Number(chiSo.MaPhong))) {
        logServerWarn('DienNuocController.getChiTietChiSo', req, 'FORBIDDEN', {
          maCS,
          maPhong: chiSo.MaPhong,
        });
        return res.status(404).json({
          success: false,
          message: GENERIC_NOT_FOUND_OR_FORBIDDEN,
        });
      }

      const room = allowedRooms.find(
        (r) => Number(r.MaPhong) === Number(chiSo.MaPhong)
      );
      const khu = room
        ? allowedKhus.find((k) => Number(k.MaKhu) === Number(room.MaKhu))
        : null;

      return res.status(200).json({
        success: true,
        data: {
          ...chiSo,
          TenPhong: room ? room.TenPhong : `Phòng #${chiSo.MaPhong}`,
          MaKhu: room ? room.MaKhu : null,
          TenKhu: khu ? khu.TenKhu : '',
        },
      });
    } catch (error) {
      logServerError('DienNuocController.getChiTietChiSo', req, error);
      return res.status(500).json({
        success: false,
        message: GENERIC_SERVER_ERROR_MESSAGE,
      });
    }
  },

  // 4. [POST] /api/dien-nuoc/chi-so
  themChiSo: async (req, res) => {
    try {
      const { MaPhong, SoDienMoi, SoNuocMoi, NgayGhi } = req.body || {};

      if (!MaPhong || !NgayGhi) {
        return res.status(400).json({
          success: false,
          message: 'Vui lòng chọn phòng trọ và ngày ghi chỉ số.',
        });
      }

      const { allowedRoomIds } =
        await DienNuocController.getAccessibleKhusAndRooms(req.user);

      if (!allowedRoomIds.includes(Number(MaPhong))) {
        logServerWarn('DienNuocController.themChiSo', req, 'FORBIDDEN_ROOM', {
          maPhong: MaPhong,
        });
        return res.status(403).json({
          success: false,
          message: 'Bạn không có quyền ghi chỉ số cho phòng này.',
        });
      }

      const { existingMonthly, sameDayHandover } = await inspectMonthlyReadings(
        MaPhong,
        NgayGhi
      );
      if (existingMonthly) {
        return res.status(400).json({
          success: false,
          message: `Phòng này đã có bản ghi chỉ số chốt trong tháng này (ngày ${existingMonthly.NgayGhi}).`,
        });
      }

      const latestRecord = await ChiSoDienNuocModel.getLatestByMaPhong(
        Number(MaPhong)
      );
      const dienCu = sameDayHandover
        ? Number(sameDayHandover.SoDienCu) || 0
        : latestRecord
          ? Number(latestRecord.SoDienMoi) || 0
          : 0;
      const nuocCu = sameDayHandover
        ? Number(sameDayHandover.SoNuocCu) || 0
        : latestRecord
          ? Number(latestRecord.SoNuocMoi) || 0
          : 0;

      const dienMoi = Number(SoDienMoi);
      const nuocMoi = Number(SoNuocMoi);

      if (!Number.isFinite(dienMoi) || !Number.isFinite(nuocMoi)) {
        return res.status(400).json({
          success: false,
          message: 'Chỉ số điện mới và nước mới phải là số hợp lệ.',
        });
      }

      if (dienMoi < dienCu) {
        return res.status(400).json({
          success: false,
          message: `Số điện mới (${dienMoi}) không được nhỏ hơn số điện cũ trong hệ thống (${dienCu})!`,
        });
      }

      if (nuocMoi < nuocCu) {
        return res.status(400).json({
          success: false,
          message: `Số nước mới (${nuocMoi}) không được nhỏ hơn số nước cũ trong hệ thống (${nuocCu})!`,
        });
      }

      const payload = {
        MaPhong: Number(MaPhong),
        SoDienCu: dienCu,
        SoDienMoi: dienMoi,
        SoNuocCu: nuocCu,
        SoNuocMoi: nuocMoi,
        NgayGhi,
      };

      let maCSMoi;
      if (sameDayHandover) {
        await ChiSoDienNuocModel.update(Number(sameDayHandover.MaCS), payload);
        maCSMoi = Number(sameDayHandover.MaCS);
      } else {
        maCSMoi = await ChiSoDienNuocModel.create(payload);
      }

      return res.status(201).json({
        success: true,
        message: 'Ghi chỉ số điện nước thành công!',
        data: { MaCS: maCSMoi },
      });
    } catch (error) {
      logServerError('DienNuocController.themChiSo', req, error);
      if (error && (error.code === 'ER_DUP_ENTRY' || error.errno === 1062)) {
        return res.status(400).json({
          success: false,
          message:
            'Phòng này đã có bản ghi chỉ số trong cùng ngày ghi. Vui lòng chọn ngày ghi khác hoặc chỉnh sửa bản ghi hiện có!',
        });
      }
      return res.status(500).json({
        success: false,
        message: GENERIC_SERVER_ERROR_MESSAGE,
      });
    }
  },

  // 5. [POST] /api/dien-nuoc/chi-so/hang-loat
  themNhieuChiSo: async (req, res) => {
    try {
      const { NgayGhi, DanhSachChiSo } = req.body || {};

      if (
        !NgayGhi ||
        !Array.isArray(DanhSachChiSo) ||
        DanhSachChiSo.length === 0
      ) {
        return res.status(400).json({
          success: false,
          message: 'Vui lòng chọn ngày ghi và nhập ít nhất 1 phòng trọ.',
        });
      }

      const { allowedRooms, allowedRoomIds } =
        await DienNuocController.getAccessibleKhusAndRooms(req.user);

      const validatedRecords = [];
      const seenRoomIds = new Set();

      for (const item of DanhSachChiSo) {
        const maPhong = Number(item?.MaPhong);
        const roomObj = allowedRooms.find((r) => Number(r.MaPhong) === maPhong);

        if (!allowedRoomIds.includes(maPhong)) {
          logServerWarn(
            'DienNuocController.themNhieuChiSo',
            req,
            'FORBIDDEN_ROOM',
            { maPhong }
          );
          return res.status(403).json({
            success: false,
            message: 'Bạn không có quyền ghi chỉ số cho phòng đã chọn!',
          });
        }

        const tenPhong = roomObj ? roomObj.TenPhong : 'Phòng đã chọn';

        if (seenRoomIds.has(maPhong)) {
          return res.status(400).json({
            success: false,
            message: `${tenPhong} bị trùng lặp trong danh sách gửi lên!`,
          });
        }
        seenRoomIds.add(maPhong);

        const { existingMonthly, sameDayHandover } =
          await inspectMonthlyReadings(maPhong, NgayGhi);
        if (existingMonthly) {
          return res.status(400).json({
            success: false,
            message: `${tenPhong} đã được ghi chỉ số chốt trong tháng này (ngày ${existingMonthly.NgayGhi}).`,
          });
        }

        const latest = await ChiSoDienNuocModel.getLatestByMaPhong(maPhong);
        const dienCu = sameDayHandover
          ? Number(sameDayHandover.SoDienCu) || 0
          : latest
            ? Number(latest.SoDienMoi) || 0
            : 0;
        const nuocCu = sameDayHandover
          ? Number(sameDayHandover.SoNuocCu) || 0
          : latest
            ? Number(latest.SoNuocMoi) || 0
            : 0;

        const dienMoi = Number(item.SoDienMoi);
        const nuocMoi = Number(item.SoNuocMoi);

        if (!Number.isFinite(dienMoi) || !Number.isFinite(nuocMoi)) {
          return res.status(400).json({
            success: false,
            message: `${tenPhong}: Vui lòng nhập đầy đủ số điện mới và số nước mới hợp lệ!`,
          });
        }

        if (dienMoi < dienCu) {
          return res.status(400).json({
            success: false,
            message: `${tenPhong}: Số điện mới (${dienMoi}) không được nhỏ hơn số điện cũ (${dienCu})!`,
          });
        }

        if (nuocMoi < nuocCu) {
          return res.status(400).json({
            success: false,
            message: `${tenPhong}: Số nước mới (${nuocMoi}) không được nhỏ hơn số nước cũ (${nuocCu})!`,
          });
        }

        validatedRecords.push({
          updateMaCS: sameDayHandover ? Number(sameDayHandover.MaCS) : null,
          MaPhong: maPhong,
          SoDienCu: dienCu,
          SoDienMoi: dienMoi,
          SoNuocCu: nuocCu,
          SoNuocMoi: nuocMoi,
          NgayGhi,
        });
      }

      for (const rec of validatedRecords) {
        const { updateMaCS, ...payload } = rec;
        if (updateMaCS) {
          await ChiSoDienNuocModel.update(updateMaCS, payload);
        } else {
          await ChiSoDienNuocModel.create(payload);
        }
      }

      return res.status(201).json({
        success: true,
        message: `Đã lưu thành công chỉ số điện nước cho ${validatedRecords.length} phòng!`,
        data: { SoPhongDaLuu: validatedRecords.length },
      });
    } catch (error) {
      logServerError('DienNuocController.themNhieuChiSo', req, error);
      if (error && (error.code === 'ER_DUP_ENTRY' || error.errno === 1062)) {
        return res.status(400).json({
          success: false,
          message:
            'Có phòng đã tồn tại bản ghi chỉ số trong cùng ngày ghi này. Vui lòng chọn ngày ghi khác hoặc chỉnh sửa bản ghi hiện có!',
        });
      }
      return res.status(500).json({
        success: false,
        message: GENERIC_SERVER_ERROR_MESSAGE,
      });
    }
  },

  // 6. [PUT] /api/dien-nuoc/chi-so/:maCS
  suaChiSo: async (req, res) => {
    try {
      const maCS = Number(req.params.maCS);
      const { SoDienMoi, SoNuocMoi, NgayGhi } = req.body || {};

      if (!Number.isInteger(maCS) || maCS <= 0) {
        return res.status(400).json({
          success: false,
          message: 'Thông tin chỉ số không hợp lệ.',
        });
      }

      const currentCS = await ChiSoDienNuocModel.getById(maCS);
      if (!currentCS) {
        return res.status(404).json({
          success: false,
          message: 'Không tìm thấy bản ghi chỉ số cần sửa.',
        });
      }

      const { allowedRoomIds } =
        await DienNuocController.getAccessibleKhusAndRooms(req.user);

      if (!allowedRoomIds.includes(Number(currentCS.MaPhong))) {
        logServerWarn('DienNuocController.suaChiSo', req, 'FORBIDDEN_ROOM', {
          maCS,
          maPhong: currentCS.MaPhong,
        });
        return res.status(403).json({
          success: false,
          message: 'Bạn không có quyền chỉnh sửa chỉ số của phòng này.',
        });
      }

      const linkedInvoice = await getInvoiceByMaCS(maCS);
      if (linkedInvoice) {
        return res.status(400).json({
          success: false,
          message: `Chỉ số này đã gắn với Hóa đơn #${linkedInvoice.MaHD}. Vui lòng chỉnh sửa trực tiếp trong trang Quản lý Hóa đơn để tự động tính lại tiền!`,
        });
      }

      const maPhongGoc = Number(currentCS.MaPhong);
      const dienCuGoc = Number(currentCS.SoDienCu);
      const nuocCuGoc = Number(currentCS.SoNuocCu);

      const dienMoi = Number(SoDienMoi);
      const nuocMoi = Number(SoNuocMoi);

      if (!Number.isFinite(dienMoi) || !Number.isFinite(nuocMoi)) {
        return res.status(400).json({
          success: false,
          message: 'Chỉ số điện mới và nước mới không hợp lệ.',
        });
      }

      if (dienMoi < dienCuGoc) {
        return res.status(400).json({
          success: false,
          message: `Số điện mới (${dienMoi}) không được nhỏ hơn số điện cũ cố định (${dienCuGoc})!`,
        });
      }

      if (nuocMoi < nuocCuGoc) {
        return res.status(400).json({
          success: false,
          message: `Số nước mới (${nuocMoi}) không được nhỏ hơn số nước cũ cố định (${nuocCuGoc})!`,
        });
      }

      const ngayGhiCapNhat = NgayGhi || currentCS.NgayGhi;
      const { existingMonthly, sameDayAny } = await inspectMonthlyReadings(
        maPhongGoc,
        ngayGhiCapNhat,
        maCS
      );
      if (existingMonthly) {
        return res.status(400).json({
          success: false,
          message: 'Phòng này đã có bản ghi chỉ số chốt khác trong cùng tháng!',
        });
      }
      if (sameDayAny) {
        return res.status(400).json({
          success: false,
          message: `Phòng này đã có bản ghi chỉ số bàn giao vào ngày ${ngayGhiCapNhat}. Vui lòng chọn ngày ghi khác!`,
        });
      }

      await ChiSoDienNuocModel.update(maCS, {
        MaPhong: maPhongGoc,
        SoDienCu: dienCuGoc,
        SoDienMoi: dienMoi,
        SoNuocCu: nuocCuGoc,
        SoNuocMoi: nuocMoi,
        NgayGhi: ngayGhiCapNhat,
      });

      return res.status(200).json({
        success: true,
        message: 'Cập nhật chỉ số điện nước thành công!',
      });
    } catch (error) {
      logServerError('DienNuocController.suaChiSo', req, error);
      if (error && (error.code === 'ER_DUP_ENTRY' || error.errno === 1062)) {
        return res.status(400).json({
          success: false,
          message:
            'Phòng này đã tồn tại bản ghi chỉ số vào đúng ngày ghi này. Vui lòng chọn ngày khác!',
        });
      }
      return res.status(500).json({
        success: false,
        message: GENERIC_SERVER_ERROR_MESSAGE,
      });
    }
  },

  // 7. [DELETE] /api/dien-nuoc/chi-so/:maCS
  xoaChiSo: async (req, res) => {
    try {
      const maCS = Number(req.params.maCS);
      if (!Number.isInteger(maCS) || maCS <= 0) {
        return res.status(400).json({
          success: false,
          message: 'Thông tin chỉ số không hợp lệ.',
        });
      }

      const currentCS = await ChiSoDienNuocModel.getById(maCS);
      if (!currentCS) {
        return res.status(404).json({
          success: false,
          message: 'Không tìm thấy bản ghi chỉ số cần xóa.',
        });
      }

      const { allowedRoomIds } =
        await DienNuocController.getAccessibleKhusAndRooms(req.user);

      if (!allowedRoomIds.includes(Number(currentCS.MaPhong))) {
        logServerWarn('DienNuocController.xoaChiSo', req, 'FORBIDDEN_ROOM', {
          maCS,
          maPhong: currentCS.MaPhong,
        });
        return res.status(403).json({
          success: false,
          message: 'Bạn không có quyền xóa chỉ số của phòng này.',
        });
      }

      await ChiSoDienNuocModel.delete(maCS);

      return res.status(200).json({
        success: true,
        message: 'Đã xóa bản ghi chỉ số điện nước thành công!',
      });
    } catch (error) {
      logServerError('DienNuocController.xoaChiSo', req, error);
      if (
        error &&
        (error.code === 'ER_ROW_IS_REFERENCED_2' || error.errno === 1451)
      ) {
        return res.status(400).json({
          success: false,
          message:
            'Không thể xóa! Chỉ số điện nước này đã được sử dụng để lập Hóa đơn hàng tháng.',
        });
      }
      return res.status(500).json({
        success: false,
        message: GENERIC_SERVER_ERROR_MESSAGE,
      });
    }
  },

  // 8. [GET] /api/dien-nuoc/gia
  getDanhSachGia: async (req, res) => {
    try {
      const [dsGia, giaHienTai] = await Promise.all([
        GiaDienNuocModel.getAll(),
        GiaDienNuocModel.getCurrentPrice(),
      ]);

      return res.status(200).json({
        success: true,
        data: {
          giaHienTai,
          lichSuGia: dsGia,
        },
      });
    } catch (error) {
      logServerError('DienNuocController.getDanhSachGia', req, error);
      return res.status(500).json({
        success: false,
        message: GENERIC_SERVER_ERROR_MESSAGE,
      });
    }
  },

  // 9. [POST] /api/dien-nuoc/gia
  capNhatGiaDienNuoc: async (req, res) => {
    try {
      const { GiaDien, GiaNuoc, NgayApDung } = req.body || {};

      const giaDienNum = Number(GiaDien);
      const giaNuocNum = Number(GiaNuoc);

      if (
        GiaDien === undefined ||
        GiaDien === null ||
        String(GiaDien).trim() === '' ||
        !Number.isFinite(giaDienNum) ||
        giaDienNum < 0 ||
        GiaNuoc === undefined ||
        GiaNuoc === null ||
        String(GiaNuoc).trim() === '' ||
        !Number.isFinite(giaNuocNum) ||
        giaNuocNum < 0
      ) {
        return res.status(400).json({
          success: false,
          message: 'Đơn giá điện và đơn giá nước phải là số không âm hợp lệ.',
        });
      }

      if (!NgayApDung) {
        return res.status(400).json({
          success: false,
          message: 'Vui lòng chọn ngày bắt đầu áp dụng đơn giá mới.',
        });
      }

      const maGiaMoi = await GiaDienNuocModel.create({
        GiaDien: giaDienNum,
        GiaNuoc: giaNuocNum,
        NgayApDung,
      });

      return res.status(201).json({
        success: true,
        message: 'Cập nhật đơn giá điện nước mới thành công!',
        data: { MaGia: maGiaMoi },
      });
    } catch (error) {
      logServerError('DienNuocController.capNhatGiaDienNuoc', req, error);
      if (error && (error.code === 'ER_DUP_ENTRY' || error.errno === 1062)) {
        return res.status(400).json({
          success: false,
          message: 'Đã tồn tại mốc đơn giá áp dụng vào ngày này.',
        });
      }
      return res.status(500).json({
        success: false,
        message: GENERIC_SERVER_ERROR_MESSAGE,
      });
    }
  },

  // 10. [PUT] /api/dien-nuoc/gia/:maGia
  suaGiaDienNuoc: async (req, res) => {
    try {
      const maGia = Number(req.params.maGia);
      const { GiaDien, GiaNuoc, NgayApDung } = req.body || {};

      if (!Number.isInteger(maGia) || maGia <= 0) {
        return res.status(400).json({
          success: false,
          message: 'Thông tin mốc giá không hợp lệ.',
        });
      }

      const giaDienNum = Number(GiaDien);
      const giaNuocNum = Number(GiaNuoc);
      if (
        !Number.isFinite(giaDienNum) ||
        giaDienNum < 0 ||
        !Number.isFinite(giaNuocNum) ||
        giaNuocNum < 0 ||
        !NgayApDung
      ) {
        return res.status(400).json({
          success: false,
          message: 'Vui lòng nhập đơn giá không âm và ngày áp dụng hợp lệ.',
        });
      }

      const currentGia = await GiaDienNuocModel.getById(maGia);
      if (!currentGia) {
        return res.status(404).json({
          success: false,
          message: 'Không tìm thấy bản ghi đơn giá cần sửa.',
        });
      }

      await GiaDienNuocModel.update(maGia, {
        GiaDien: giaDienNum,
        GiaNuoc: giaNuocNum,
        NgayApDung,
      });

      return res.status(200).json({
        success: true,
        message: 'Đã chỉnh sửa mốc giá điện nước thành công!',
      });
    } catch (error) {
      logServerError('DienNuocController.suaGiaDienNuoc', req, error);
      if (error && (error.code === 'ER_DUP_ENTRY' || error.errno === 1062)) {
        return res.status(400).json({
          success: false,
          message: 'Đã tồn tại mốc đơn giá áp dụng vào ngày này.',
        });
      }
      return res.status(500).json({
        success: false,
        message: GENERIC_SERVER_ERROR_MESSAGE,
      });
    }
  },

  // 11. [DELETE] /api/dien-nuoc/gia/:maGia
  xoaGiaDienNuoc: async (req, res) => {
    try {
      const maGia = Number(req.params.maGia);
      if (!Number.isInteger(maGia) || maGia <= 0) {
        return res.status(400).json({
          success: false,
          message: 'Thông tin mốc giá không hợp lệ.',
        });
      }

      const dsGia = await GiaDienNuocModel.getAll();
      if (dsGia.length <= 1) {
        return res.status(400).json({
          success: false,
          message:
            'Hệ thống phải giữ lại tối thiểu 1 mức đơn giá điện nước để tính hóa đơn!',
        });
      }

      const existed = dsGia.some((g) => Number(g.MaGia) === maGia);
      if (!existed) {
        return res.status(404).json({
          success: false,
          message: 'Không tìm thấy mốc đơn giá cần xóa.',
        });
      }

      await GiaDienNuocModel.delete(maGia);

      return res.status(200).json({
        success: true,
        message: 'Đã xóa mốc giá điện nước thành công!',
      });
    } catch (error) {
      logServerError('DienNuocController.xoaGiaDienNuoc', req, error);
      if (
        error &&
        (error.code === 'ER_ROW_IS_REFERENCED_2' || error.errno === 1451)
      ) {
        return res.status(400).json({
          success: false,
          message:
            'Không thể xóa! Mốc đơn giá này đã được áp dụng để lập Hóa đơn trong hệ thống.',
        });
      }
      return res.status(500).json({
        success: false,
        message: GENERIC_SERVER_ERROR_MESSAGE,
      });
    }
  },
};

module.exports = DienNuocController;