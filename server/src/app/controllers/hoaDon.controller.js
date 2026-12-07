// server/src/app/controllers/hoaDon.controller.js
const HoaDonModel = require('../models/hoaDon.model');
const PhatSinhModel = require('../models/phatSinh.model');
const KhuTroModel = require('../models/khuTro.model');
const PhongTroModel = require('../models/phongTro.model');
const HopDongModel = require('../models/hopDong.model');
const ChiTietHopDongModel = require('../models/chiTietHopDong.model');
const ChiTietPhiDichVuModel = require('../models/chiTietPhiDichVu.model');
const PhiDichVuModel = require('../models/phiDichVu.model');
const GiaDienNuocModel = require('../models/giaDienNuoc.model');
const ChiSoDienNuocModel = require('../models/chiSoDienNuoc.model');
const ThanhToanModel = require('../models/thanhToan.model');
const { getTodayVN } = require('../../utils/tamTru.util');

// Chuẩn hóa giá trị ngày (Date hoặc string) về YYYY-MM-DD theo giờ Việt Nam
const toYmd = (val) => {
  if (!val) return '';
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Ho_Chi_Minh',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(val);
  }
  const str = String(val).trim();
  const isoMatch = str.match(/^(\d{4}-\d{2}-\d{2})/);
  if (isoMatch) return isoMatch[1];
  const parsed = new Date(str);
  if (!Number.isNaN(parsed.getTime())) {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Ho_Chi_Minh',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(parsed);
  }
  return str.slice(0, 10);
};

// Chuẩn hóa giá trị ngày/tháng về YYYY-MM
const toYm = (val) => {
  if (!val) return '';
  const str = String(val).trim();
  if (/^\d{4}-\d{2}$/.test(str)) return str;
  const ymd = toYmd(val);
  return ymd ? ymd.slice(0, 7) : '';
};

// Helper gọi HoaDonModel an toàn (tránh crash nếu Model thiếu hàm lọc chuyên biệt)
const fetchHoaDonByRoomIds = async (roomIds = []) => {
  const ids = (Array.isArray(roomIds) ? roomIds : [roomIds])
    .map(Number)
    .filter((id) => Number.isInteger(id) && id > 0);
  if (ids.length === 0) return [];

  if (typeof HoaDonModel.getByRoomIds === 'function') {
    return (await HoaDonModel.getByRoomIds(ids)) || [];
  }
  if (typeof HoaDonModel.getByMaPhongList === 'function') {
    return (await HoaDonModel.getByMaPhongList(ids)) || [];
  }
  const all = (await HoaDonModel.getAll()) || [];
  const idSet = new Set(ids);
  return all.filter((hd) => idSet.has(Number(hd.MaPhong)));
};

const fetchHoaDonByMaCS = async (maCS) => {
  const id = Number(maCS);
  if (!id) return null;
  if (typeof HoaDonModel.getByMaCS === 'function') {
    return (await HoaDonModel.getByMaCS(id)) || null;
  }
  const all = (await HoaDonModel.getAll()) || [];
  return all.find((hd) => Number(hd.MaCS) === id) || null;
};

const fetchHoaDonByPhongAndMonth = async (maPhong, thangNam) => {
  if (typeof HoaDonModel.getByPhongAndMonth === 'function') {
    return (await HoaDonModel.getByPhongAndMonth(maPhong, thangNam)) || null;
  }
  const byRoom = await fetchHoaDonByRoomIds([Number(maPhong)]);
  const ky = toYm(thangNam);
  return byRoom.find((hd) => toYm(hd.NgayTinh) === ky) || null;
};

const isActiveStatus = (hd) => {
  if (!hd) return false;
  const status = String(hd.TrangThai || '').trim();
  return (
    status === 'ConHieuLuc' ||
    status === 'DangThue' ||
    status === 'HieuLuc' ||
    status === '1'
  );
};

// Kiểm tra hợp đồng có phạm vi thời gian phủ kỳ tháng (YYYY-MM) hay không
// Hỗ trợ cả hợp đồng vừa chuyển HetHan (vd: hết hạn 30/11, lập hóa đơn tháng 11 vào 02/12)
const isContractCoveringMonth = (hd, thangNam, { allowEnded = true } = {}) => {
  if (!hd) return false;
  const status = String(hd.TrangThai || '').trim();
  const validStatus = allowEnded
    ? isActiveStatus(hd) || status === 'HetHan' || status === 'DaHuy'
    : isActiveStatus(hd);

  if (!validStatus) return false;
  if (!thangNam || !/^\d{4}-\d{2}$/.test(String(thangNam))) return true;

  const ky = String(thangNam).trim();
  const startYm = toYm(hd.NgayBD);
  const endYm = toYm(hd.NgayKT);
  if (startYm && startYm > ky) return false;
  if (endYm && endYm < ky) return false;
  return true;
};

// Chọn hợp đồng phù hợp nhất của 1 phòng trong kỳ tháng (ưu tiên ConHieuLuc & MaHDT mới nhất nếu gia hạn giữa tháng)
const pickBestContractForMonth = (dsHopDong, maPhong, thangNam) => {
  const candidates = dsHopDong
    .filter(
      (hd) =>
        Number(hd.MaPhong) === Number(maPhong) &&
        isContractCoveringMonth(hd, thangNam, { allowEnded: true })
    )
    .sort((a, b) => {
      const aActive = isActiveStatus(a) ? 0 : 1;
      const bActive = isActiveStatus(b) ? 0 : 1;
      if (aActive !== bActive) return aActive - bActive;
      return Number(b.MaHDT) - Number(a.MaHDT);
    });
  return candidates[0] || null;
};

// Nhận diện bản ghi chỉ số bàn giao đầu kỳ thuần túy (SoDienCu == SoDienMoi, SoNuocCu == SoNuocMoi, NgayGhi == NgayBD hợp đồng)
const isHandoverOnlyReading = (cs, roomContracts = [], billedMaCSSet = new Set()) => {
  if (!cs) return false;
  if (billedMaCSSet.has(Number(cs.MaCS))) return false;
  const zeroDiff =
    Number(cs.SoDienCu) === Number(cs.SoDienMoi) &&
    Number(cs.SoNuocCu) === Number(cs.SoNuocMoi);
  if (!zeroDiff) return false;
  const ngayGhi = toYmd(cs.NgayGhi);
  return roomContracts.some((hd) => hd.NgayBD && toYmd(hd.NgayBD) === ngayGhi);
};

// Kiểm tra 1 hóa đơn có thuộc khoảng thời gian cư trú của Khách thuê hay không
const canTenantAccessInvoice = (hoaDon, chiSo, myStays = []) => {
  const maPhong = Number(hoaDon.MaPhong);
  const kyHD = toYm(hoaDon.NgayTinh) || toYm(chiSo?.NgayGhi) || '';

  return myStays.some((stay) => {
    if (Number(stay.MaPhong) !== maPhong) return false;
    if (!kyHD) return true;
    const startMonth = toYm(stay.startDate);
    const endMonth = toYm(stay.endDate);
    if (startMonth && kyHD < startMonth) return false;
    if (endMonth && kyHD > endMonth) return false;
    return true;
  });
};

// Ghép ngày hợp lệ trong tháng YYYY-MM theo giờ VN (tránh 2026-02-31)
const buildValidDateInMonth = (thangNam, rawNgayTinh) => {
  const normalizedRaw = toYmd(rawNgayTinh);
  if (
    normalizedRaw &&
    /^\d{4}-\d{2}-\d{2}$/.test(normalizedRaw) &&
    normalizedRaw.slice(0, 7) === String(thangNam)
  ) {
    return normalizedRaw;
  }
  const todayVN = getTodayVN();
  const [y, m] = String(thangNam).split('-').map(Number);
  const lastDayOfMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const desiredDay = Math.min(Number(todayVN.slice(8, 10)) || 1, lastDayOfMonth);
  return `${thangNam}-${String(desiredDay).padStart(2, '0')}`;
};

// Lấy toàn bộ phòng thông qua PhongTroModel (ưu tiên getByMaKhuIds, dự phòng getAll)
const loadAllRoomsFromModel = async (dsKhuTro = []) => {
  const maKhuIds = dsKhuTro.map((k) => Number(k.MaKhu)).filter((id) => id > 0);
  if (maKhuIds.length > 0 && typeof PhongTroModel.getByMaKhuIds === 'function') {
    const byKhu = await PhongTroModel.getByMaKhuIds(maKhuIds);
    if (Array.isArray(byKhu) && byKhu.length > 0) return byKhu;
  }
  if (typeof PhongTroModel.getAll === 'function') {
    const all = await PhongTroModel.getAll();
    if (Array.isArray(all)) return all;
  }
  return [];
};

const HoaDonController = {
  // =========================================================================
  // HÀM NỘI BỘ: Gọi các Model độc lập để lấy dữ liệu nền & Phân quyền
  // =========================================================================
  getSystemDataAndPermissions: async (user) => {
    const [
      dsKhuTro,
      dsHopDong,
      dsCTHDT,
      dsCTDichVu,
      dsPhiDichVu,
      dsGiaDienNuoc,
      dsChiSo,
    ] = await Promise.all([
      KhuTroModel.getAll(),
      HopDongModel.getAll(),
      ChiTietHopDongModel.getAll(),
      ChiTietPhiDichVuModel.getAll(),
      PhiDichVuModel.getAll(),
      GiaDienNuocModel.getAll(),
      ChiSoDienNuocModel.getAll(),
    ]);

    const dsPhong = await loadAllRoomsFromModel(dsKhuTro || []);

    const role = user?.quyen || user?.Quyen || user?.VaiTro || '';
    const maND = Number(user?.maND || user?.MaND || 0);

    let allowedKhuList = [];
    let allowedRoomList = [];
    let myStays = [];

    if (role === 'ChuTro') {
      allowedKhuList = dsKhuTro || [];
      allowedRoomList = dsPhong;
    } else if (role === 'QuanLy') {
      allowedKhuList = (dsKhuTro || []).filter(
        (k) => Number(k.MaND || k.MaQuanLy) === maND
      );
      const allowedKhuIds = allowedKhuList.map((k) => Number(k.MaKhu));
      allowedRoomList = dsPhong.filter((p) =>
        allowedKhuIds.includes(Number(p.MaKhu))
      );
    } else if (role === 'KhachThue') {
      const myCTRows = (dsCTHDT || []).filter((ct) => Number(ct.MaND) === maND);
      const roomIdSet = new Set();

      for (const ct of myCTRows) {
        const hd = (dsHopDong || []).find(
          (h) => Number(h.MaHDT) === Number(ct.MaHDT)
        );
        if (!hd) continue;
        roomIdSet.add(Number(hd.MaPhong));
        myStays.push({
          MaHDT: Number(hd.MaHDT),
          MaPhong: Number(hd.MaPhong),
          startDate: ct.NgayVao || hd.NgayBD || '',
          endDate: ct.NgayDi || hd.NgayKT || '',
        });
      }

      allowedRoomList = dsPhong.filter((p) => roomIdSet.has(Number(p.MaPhong)));
      const myKhuIds = [...new Set(allowedRoomList.map((p) => Number(p.MaKhu)))];
      allowedKhuList = (dsKhuTro || []).filter((k) =>
        myKhuIds.includes(Number(k.MaKhu))
      );
    }

    const allowedRoomIds = allowedRoomList.map((r) => Number(r.MaPhong));

    return {
      role,
      maND,
      dsKhuTro: dsKhuTro || [],
      dsPhong,
      dsHopDong: dsHopDong || [],
      dsCTHDT: dsCTHDT || [],
      dsCTDichVu: dsCTDichVu || [],
      dsPhiDichVu: dsPhiDichVu || [],
      dsGiaDienNuoc: dsGiaDienNuoc || [],
      dsChiSo: dsChiSo || [],
      myStays,
      allowedKhuList,
      allowedRoomList,
      allowedRoomIds,
    };
  },

  // =========================================================================
  // HÀM NỘI BỘ: Tính toán tự động các khoản của 1 phòng trong kỳ (YYYY-MM)
  // =========================================================================
  calculateRoomInvoiceData: (
    maPhong,
    thangNam,
    {
      dsPhong,
      dsKhuTro,
      dsHopDong,
      dsCTDichVu,
      dsPhiDichVu,
      dsGiaDienNuoc,
      dsChiSo,
      dsHoaDon,
    }
  ) => {
    const phong = dsPhong.find((p) => Number(p.MaPhong) === Number(maPhong));
    if (!phong) return null;

    const hopDong = pickBestContractForMonth(dsHopDong, maPhong, thangNam);
    if (!hopDong) return null;

    const khu = dsKhuTro.find((k) => Number(k.MaKhu) === Number(phong.MaKhu));

    const tienPhong = Math.round(
      Number(
        hopDong?.GiaThue ??
          hopDong?.Gia ??
          hopDong?.TienPhong ??
          phong?.Gia ??
          phong?.GiaThue ??
          phong?.GiaPhong ??
          0
      )
    );

    const chiTietDichVuPhong = [];
    let tienPhuPhi = 0;

    const ctList = dsCTDichVu.filter(
      (ct) => Number(ct.MaHDT) === Number(hopDong.MaHDT)
    );
    for (const ct of ctList) {
      const dv = dsPhiDichVu.find((d) => Number(d.MaDV) === Number(ct.MaDV));
      if (dv) {
        const tenDVLower = String(dv.TenDV || '').trim().toLowerCase();
        if (tenDVLower === 'tiền điện' || tenDVLower === 'tiền nước') {
          continue;
        }

        const donGia = Math.round(Number(dv.DonGia) || 0);
        const soLuong = Number(ct.SoLuong) || 1;
        const thanhTien = donGia * soLuong;
        tienPhuPhi += thanhTien;
        chiTietDichVuPhong.push({
          MaDV: dv.MaDV,
          TenDV: dv.TenDV,
          DonGia: donGia,
          DonViTinh: dv.DonViTinh,
          SoLuong: soLuong,
          ThanhTien: thanhTien,
        });
      }
    }

    // Tìm chỉ số chốt tháng của phòng trong kỳ `thangNam` (bỏ qua dòng bàn giao đầu kỳ thuần túy)
    const roomContracts = dsHopDong.filter(
      (hd) => Number(hd.MaPhong) === Number(maPhong)
    );
    const billedMaCSSet = new Set(dsHoaDon.map((h) => Number(h.MaCS)));
    const targetYm = toYm(thangNam);

    const chiSoTrongThang = dsChiSo.filter(
      (cs) =>
        Number(cs.MaPhong) === Number(maPhong) &&
        toYm(cs.NgayGhi) === targetYm
    );
    const chiSoThang =
      chiSoTrongThang.find(
        (cs) => !isHandoverOnlyReading(cs, roomContracts, billedMaCSSet)
      ) || null;

    // Kiểm tra phòng đã có hóa đơn trong kỳ `thangNam` chưa (so khớp cả NgayTinh, MaCS và NgayGhi của MaCS)
    const hoaDonDaTao = dsHoaDon.find((hd) => {
      if (Number(hd.MaPhong) !== Number(maPhong)) return false;

      const matchNgayTinh = toYm(hd.NgayTinh) === targetYm;
      const matchMaCS =
        chiSoThang && Number(hd.MaCS) === Number(chiSoThang.MaCS);

      const csCuaHD = dsChiSo.find((c) => Number(c.MaCS) === Number(hd.MaCS));
      const matchNgayGhiCS = csCuaHD && toYm(csCuaHD.NgayGhi) === targetYm;

      return Boolean(matchNgayTinh || matchMaCS || matchNgayGhiCS);
    });

    // Chọn mốc giá điện nước có hiệu lực trong kỳ `thangNam`
    const mocGia =
      dsGiaDienNuoc.find(
        (g) => g.NgayApDung && toYm(g.NgayApDung) <= targetYm
      ) ||
      dsGiaDienNuoc[dsGiaDienNuoc.length - 1] || {
        MaGia: 1,
        GiaDien: 3800,
        GiaNuoc: 18000,
      };
    const giaDien = Math.round(Number(mocGia.GiaDien) || 0);
    const giaNuoc = Math.round(Number(mocGia.GiaNuoc) || 0);

    let soDienCu = 0;
    let soDienMoi = 0;
    let dienTieuThu = 0;
    let tienDien = 0;

    let soNuocCu = 0;
    let soNuocMoi = 0;
    let nuocTieuThu = 0;
    let tienNuoc = 0;

    if (chiSoThang) {
      soDienCu = Number(chiSoThang.SoDienCu) || 0;
      soDienMoi = Number(chiSoThang.SoDienMoi) || 0;
      dienTieuThu = Math.max(0, soDienMoi - soDienCu);
      tienDien = dienTieuThu * giaDien;

      soNuocCu = Number(chiSoThang.SoNuocCu) || 0;
      soNuocMoi = Number(chiSoThang.SoNuocMoi) || 0;
      nuocTieuThu = Math.max(0, soNuocMoi - soNuocCu);
      tienNuoc = nuocTieuThu * giaNuoc;
    }

    let trangThaiTao = 'DU_DIEU_KIEN';
    let lyDoKhongTheTao = '';

    if (hoaDonDaTao) {
      trangThaiTao = 'DA_TAO';
      lyDoKhongTheTao = `Đã lập hóa đơn #${hoaDonDaTao.MaHD} trong kỳ ${thangNam}`;
    } else if (!chiSoThang) {
      trangThaiTao = 'CHUA_CO_CHI_SO';
      lyDoKhongTheTao = `Chưa ghi chỉ số chốt điện nước kỳ ${thangNam}`;
    } else if (soDienMoi < soDienCu || soNuocMoi < soNuocCu) {
      trangThaiTao = 'CHI_SO_LOI';
      lyDoKhongTheTao = 'Chỉ số điện/nước mới nhỏ hơn chỉ số cũ';
    }

    const tongTienTamTinh = tienPhong + tienDien + tienNuoc + tienPhuPhi;

    return {
      MaPhong: Number(phong.MaPhong),
      TenPhong: phong.TenPhong || `Phòng #${phong.MaPhong}`,
      MaKhu: Number(phong.MaKhu),
      TenKhu: khu ? khu.TenKhu : '',
      TrangThaiPhong: phong.TrangThai || '',
      MaHDT: Number(hopDong.MaHDT),
      TrangThaiHopDong: hopDong.TrangThai || '',
      NgayBDHopDong: toYmd(hopDong.NgayBD) || null,
      NgayKTHopDong: toYmd(hopDong.NgayKT) || null,
      MaCS: chiSoThang ? Number(chiSoThang.MaCS) : null,
      NgayGhiChiSo: chiSoThang ? toYmd(chiSoThang.NgayGhi) : null,
      SoDienCu: soDienCu,
      SoDienMoi: soDienMoi,
      DienTieuThu: dienTieuThu,
      SoNuocCu: soNuocCu,
      SoNuocMoi: soNuocMoi,
      NuocTieuThu: nuocTieuThu,
      MaGia: Number(mocGia.MaGia),
      GiaDien: giaDien,
      GiaNuoc: giaNuoc,
      TienPhong: tienPhong,
      TienDien: tienDien,
      TienNuoc: tienNuoc,
      TienPhuPhi: tienPhuPhi,
      DanhSachDichVu: chiTietDichVuPhong,
      TongTienTamTinh: tongTienTamTinh,
      TrangThaiTao: trangThaiTao,
      LyDoKhongTheTao: lyDoKhongTheTao,
      MaHDDaTao: hoaDonDaTao ? Number(hoaDonDaTao.MaHD) : null,
    };
  },

  // =========================================================================
  // 1. [GET] /api/hoa-don
  // =========================================================================
  getDanhSachHoaDon: async (req, res) => {
    try {
      const {
        maKhu = '',
        maPhong = '',
        thangNam = '',
        trangThaiTT = '',
        search = '',
      } = req.query;

      const sys = await HoaDonController.getSystemDataAndPermissions(req.user);
      const [dsHoaDonRaw, dsPhatSinh] = await Promise.all([
        sys.role === 'ChuTro'
          ? HoaDonModel.getAll()
          : fetchHoaDonByRoomIds(sys.allowedRoomIds),
        PhatSinhModel.getAll(),
      ]);

      let data = (dsHoaDonRaw || [])
        .filter((hd) => {
          if (!sys.allowedRoomIds.includes(Number(hd.MaPhong))) return false;
          if (sys.role === 'KhachThue') {
            const chiSo = sys.dsChiSo.find(
              (cs) => Number(cs.MaCS) === Number(hd.MaCS)
            );
            return canTenantAccessInvoice(hd, chiSo, sys.myStays);
          }
          return true;
        })
        .map((hd) => {
          const phong = sys.dsPhong.find(
            (p) => Number(p.MaPhong) === Number(hd.MaPhong)
          );
          const khu = sys.dsKhuTro.find(
            (k) => Number(k.MaKhu) === Number(phong?.MaKhu)
          );
          const chiSo = sys.dsChiSo.find(
            (cs) => Number(cs.MaCS) === Number(hd.MaCS)
          );
          const phatSinhList = (dsPhatSinh || []).filter(
            (ps) => Number(ps.MaHD) === Number(hd.MaHD)
          );

          const tongTien = Math.round(Number(hd.TongTien) || 0);
          const tienDaTra = Math.round(Number(hd.TienDaTra) || 0);
          const conNo = Math.max(0, tongTien - tienDaTra);

          let trangThaiThanhToan = 'ChuaThanhToan';
          if (tienDaTra >= tongTien && tongTien > 0) {
            trangThaiThanhToan = 'DaThanhToan';
          } else if (tienDaTra > 0 && tienDaTra < tongTien) {
            trangThaiThanhToan = 'MotPhan';
          }

          return {
            ...hd,
            NgayTinh: toYmd(hd.NgayTinh),
            TenPhong: phong ? phong.TenPhong : `Phòng #${hd.MaPhong}`,
            MaKhu: phong ? Number(phong.MaKhu) : 0,
            TenKhu: khu ? khu.TenKhu : '',
            SoDienCu: chiSo ? Number(chiSo.SoDienCu) : 0,
            SoDienMoi: chiSo ? Number(chiSo.SoDienMoi) : 0,
            SoNuocCu: chiSo ? Number(chiSo.SoNuocCu) : 0,
            SoNuocMoi: chiSo ? Number(chiSo.SoNuocMoi) : 0,
            NgayGhi: chiSo ? toYmd(chiSo.NgayGhi) : null,
            ConNo: conNo,
            TrangThaiThanhToan: trangThaiThanhToan,
            SoKhoanPhatSinh: phatSinhList.length,
          };
        });

      if (maKhu && Number(maKhu) > 0) {
        data = data.filter((item) => Number(item.MaKhu) === Number(maKhu));
      }
      if (maPhong && Number(maPhong) > 0) {
        data = data.filter((item) => Number(item.MaPhong) === Number(maPhong));
      }
      if (thangNam && String(thangNam).trim()) {
        const ky = toYm(thangNam);
        data = data.filter(
          (item) =>
            toYm(item.NgayTinh) === ky ||
            (item.NgayGhi && toYm(item.NgayGhi) === ky)
        );
      }
      if (trangThaiTT && String(trangThaiTT).trim()) {
        data = data.filter((item) => item.TrangThaiThanhToan === trangThaiTT);
      }
      if (search && String(search).trim()) {
        const keyword = String(search).trim().toLowerCase();
        data = data.filter(
          (item) =>
            String(item.MaHD).includes(keyword) ||
            item.TenPhong.toLowerCase().includes(keyword) ||
            item.TenKhu.toLowerCase().includes(keyword)
        );
      }

      return res.status(200).json({
        success: true,
        data: {
          hoaDonList: data,
          khuTroList: sys.allowedKhuList.map((k) => ({
            MaKhu: Number(k.MaKhu),
            TenKhu: k.TenKhu,
          })),
          phongList: sys.allowedRoomList.map((p) => ({
            MaPhong: Number(p.MaPhong),
            TenPhong: p.TenPhong,
            MaKhu: Number(p.MaKhu),
          })),
        },
      });
    } catch (error) {
      console.error('Lỗi getDanhSachHoaDon:', error);
      return res.status(500).json({
        success: false,
        message: 'Không thể tải danh sách hóa đơn.',
      });
    }
  },

  // =========================================================================
  // 2. [GET] /api/hoa-don/du-lieu-tao?thangNam=YYYY-MM&maKhu=...
  // =========================================================================
  getDuLieuTaoHoaDonThang: async (req, res) => {
    try {
      const thangNam =
        req.query.thangNam && /^\d{4}-\d{2}$/.test(String(req.query.thangNam))
          ? String(req.query.thangNam)
          : getTodayVN().slice(0, 7);
      const maKhu = Number(req.query.maKhu) || 0;

      const sys = await HoaDonController.getSystemDataAndPermissions(req.user);
      if (sys.role !== 'ChuTro' && sys.role !== 'QuanLy') {
        return res.status(403).json({
          success: false,
          message: 'Bạn không có quyền thực hiện chức năng này.',
        });
      }

      if (sys.dsGiaDienNuoc.length === 0) {
        return res.status(400).json({
          success: false,
          message:
            'Hệ thống chưa có bảng giá điện nước. Vui lòng cập nhật đơn giá điện nước trước khi tạo hóa đơn.',
        });
      }

      const dsHoaDon = (await HoaDonModel.getAll()) || [];

      const validContractRoomIds = new Set(
        sys.dsHopDong
          .filter((hd) =>
            isContractCoveringMonth(hd, thangNam, { allowEnded: true })
          )
          .map((hd) => Number(hd.MaPhong))
      );

      let roomsToCalculate = sys.allowedRoomList.filter((r) =>
        validContractRoomIds.has(Number(r.MaPhong))
      );

      if (maKhu > 0) {
        roomsToCalculate = roomsToCalculate.filter(
          (r) => Number(r.MaKhu) === maKhu
        );
      }

      const danhSachPhongTinhToan = roomsToCalculate
        .map((r) =>
          HoaDonController.calculateRoomInvoiceData(r.MaPhong, thangNam, {
            ...sys,
            dsHoaDon,
          })
        )
        .filter(Boolean);

      const giaApDung =
        sys.dsGiaDienNuoc.find(
          (g) => g.NgayApDung && toYm(g.NgayApDung) <= thangNam
        ) || sys.dsGiaDienNuoc[sys.dsGiaDienNuoc.length - 1];

      return res.status(200).json({
        success: true,
        data: {
          thangNam,
          giaApDung,
          khuTroList: sys.allowedKhuList.map((k) => ({
            MaKhu: Number(k.MaKhu),
            TenKhu: k.TenKhu,
          })),
          danhSachPhong: danhSachPhongTinhToan,
        },
      });
    } catch (error) {
      console.error('Lỗi getDuLieuTaoHoaDonThang:', error);
      return res.status(500).json({
        success: false,
        message: 'Không thể tải dữ liệu tính hóa đơn tự động.',
      });
    }
  },

  // =========================================================================
  // 3. [POST] /api/hoa-don/tao-hoa-don
  // =========================================================================
  taoHoaDonThang: async (req, res) => {
    try {
      const { thangNam, ngayTinh, danhSachPhongTao } = req.body;

      if (!thangNam || !/^\d{4}-\d{2}$/.test(String(thangNam))) {
        return res.status(400).json({
          success: false,
          message: 'Kỳ tháng tạo hóa đơn không hợp lệ (định dạng YYYY-MM).',
        });
      }

      if (!Array.isArray(danhSachPhongTao) || danhSachPhongTao.length === 0) {
        return res.status(400).json({
          success: false,
          message: 'Vui lòng chọn ít nhất 1 phòng đủ điều kiện để tạo hóa đơn.',
        });
      }

      const sys = await HoaDonController.getSystemDataAndPermissions(req.user);
      if (sys.role !== 'ChuTro' && sys.role !== 'QuanLy') {
        return res.status(403).json({
          success: false,
          message: 'Bạn không có quyền tạo hóa đơn.',
        });
      }

      if (sys.dsGiaDienNuoc.length === 0) {
        return res.status(400).json({
          success: false,
          message: 'Chưa cấu hình đơn giá điện nước.',
        });
      }

      const dsHoaDon = (await HoaDonModel.getAll()) || [];
      const ngayTinhHopLe = buildValidDateInMonth(thangNam, ngayTinh);

      const validatedPayloads = [];
      const processedRooms = new Set();

      for (const item of danhSachPhongTao) {
        const maPhong = Number(item.MaPhong);
        if (processedRooms.has(maPhong)) continue;
        processedRooms.add(maPhong);

        if (!sys.allowedRoomIds.includes(maPhong)) {
          return res.status(403).json({
            success: false,
            message:
              'Bạn không có quyền tạo hóa đơn cho phòng ngoài cơ sở quản lý.',
          });
        }

        const existingInMonth = await fetchHoaDonByPhongAndMonth(
          maPhong,
          thangNam
        );

        const calc = HoaDonController.calculateRoomInvoiceData(
          maPhong,
          thangNam,
          {
            ...sys,
            dsHoaDon,
          }
        );

        if (!calc || !calc.MaHDT) {
          return res.status(400).json({
            success: false,
            message: `Phòng #${maPhong} không có hợp đồng thuê trong kỳ ${thangNam}, không thể tạo hóa đơn!`,
          });
        }

        if (existingInMonth || calc.TrangThaiTao === 'DA_TAO') {
          return res.status(400).json({
            success: false,
            message: `${calc.TenPhong} đã tồn tại hóa đơn trong kỳ ${thangNam}. Không được phép tạo trùng hóa đơn trong cùng 1 tháng!`,
          });
        }

        if (calc.TrangThaiTao === 'CHUA_CO_CHI_SO' || !calc.MaCS) {
          return res.status(400).json({
            success: false,
            message: `${calc.TenPhong} chưa có chỉ số chốt điện nước trong tháng ${thangNam}. Vui lòng ghi điện nước tháng ${thangNam} trước khi tạo hóa đơn!`,
          });
        }

        const existingByMaCS = await fetchHoaDonByMaCS(calc.MaCS);
        if (existingByMaCS) {
          return res.status(400).json({
            success: false,
            message: `Chỉ số điện nước kỳ ${thangNam} của ${calc.TenPhong} đã được lập hóa đơn (#${existingByMaCS.MaHD})!`,
          });
        }

        if (calc.TrangThaiTao === 'CHI_SO_LOI') {
          return res.status(400).json({
            success: false,
            message: `${calc.TenPhong} có chỉ số điện/nước mới nhỏ hơn chỉ số cũ. Vui lòng kiểm tra lại!`,
          });
        }

        const phatSinhList = Array.isArray(item.PhatSinhList)
          ? item.PhatSinhList.filter(
              (ps) => ps && ps.TenPS && String(ps.TenPS).trim() !== ''
            )
          : [];

        const tienPhatSinh = phatSinhList.reduce(
          (sum, ps) => sum + (Math.round(Number(ps.Gia)) || 0),
          0
        );

        const tongTien =
          calc.TienPhong +
          calc.TienDien +
          calc.TienNuoc +
          calc.TienPhuPhi +
          tienPhatSinh;

        validatedPayloads.push({
          calc,
          phatSinhList,
          tienPhatSinh,
          tongTien,
        });
      }

      const createdIds = [];
      for (const payload of validatedPayloads) {
        const { calc, phatSinhList, tienPhatSinh, tongTien } = payload;

        const maHDMoi = await HoaDonModel.create({
          MaCS: calc.MaCS,
          MaPhong: calc.MaPhong,
          MaGia: calc.MaGia,
          TienPhong: calc.TienPhong,
          TienDien: calc.TienDien,
          TienNuoc: calc.TienNuoc,
          TienPhuPhi: calc.TienPhuPhi,
          TienPhatSinh: tienPhatSinh,
          TongTien: tongTien,
          TienDaTra: 0,
          NgayTinh: ngayTinhHopLe,
        });

        for (const ps of phatSinhList) {
          await PhatSinhModel.create({
            MaHD: maHDMoi,
            TenPS: ps.TenPS,
            Gia: Math.round(Number(ps.Gia)) || 0,
            GhiChu: ps.GhiChu || '',
          });
        }

        createdIds.push(maHDMoi);
      }

      return res.status(201).json({
        success: true,
        message: `Đã tạo thành công ${createdIds.length} hóa đơn kỳ ${thangNam}!`,
        data: { createdIds },
      });
    } catch (error) {
      console.error('Lỗi taoHoaDonThang:', error);
      return res.status(500).json({
        success: false,
        message: 'Không thể tạo hóa đơn vào lúc này.',
      });
    }
  },

  // =========================================================================
  // 4. [GET] /api/hoa-don/:maHD
  // =========================================================================
  getChiTietHoaDon: async (req, res) => {
    try {
      const maHD = Number(req.params.maHD);
      if (!maHD) {
        return res.status(400).json({
          success: false,
          message: 'Mã hóa đơn không hợp lệ.',
        });
      }

      const hoaDon = await HoaDonModel.getById(maHD);
      if (!hoaDon) {
        return res.status(404).json({
          success: false,
          message: 'Không tìm thấy hóa đơn này.',
        });
      }

      const sys = await HoaDonController.getSystemDataAndPermissions(req.user);

      const chiSo = sys.dsChiSo.find(
        (cs) => Number(cs.MaCS) === Number(hoaDon.MaCS)
      );

      if (
        !sys.allowedRoomIds.includes(Number(hoaDon.MaPhong)) ||
        (sys.role === 'KhachThue' &&
          !canTenantAccessInvoice(hoaDon, chiSo, sys.myStays))
      ) {
        return res.status(403).json({
          success: false,
          message: 'Bạn không có quyền truy cập hóa đơn của phòng này.',
        });
      }

      const phong = sys.dsPhong.find(
        (p) => Number(p.MaPhong) === Number(hoaDon.MaPhong)
      );
      const khu = sys.dsKhuTro.find(
        (k) => Number(k.MaKhu) === Number(phong?.MaKhu)
      );
      const mocGia =
        sys.dsGiaDienNuoc.find(
          (g) => Number(g.MaGia) === Number(hoaDon.MaGia)
        ) || sys.dsGiaDienNuoc[0];

      const kyHoaDon = toYm(hoaDon.NgayTinh);

      const hopDong =
        pickBestContractForMonth(sys.dsHopDong, hoaDon.MaPhong, kyHoaDon) ||
        sys.dsHopDong.find(
          (hd) => Number(hd.MaPhong) === Number(hoaDon.MaPhong)
        );

      const danhSachDichVu = [];
      if (hopDong) {
        const ctList = sys.dsCTDichVu.filter(
          (ct) => Number(ct.MaHDT) === Number(hopDong.MaHDT)
        );
        for (const ct of ctList) {
          const dv = sys.dsPhiDichVu.find(
            (d) => Number(d.MaDV) === Number(ct.MaDV)
          );
          if (dv) {
            const tenDVLower = String(dv.TenDV || '').trim().toLowerCase();
            if (tenDVLower === 'tiền điện' || tenDVLower === 'tiền nước') {
              continue;
            }

            const donGia = Math.round(Number(dv.DonGia) || 0);
            const soLuong = Number(ct.SoLuong) || 1;
            danhSachDichVu.push({
              MaDV: dv.MaDV,
              TenDV: dv.TenDV,
              DonGia: donGia,
              DonViTinh: dv.DonViTinh,
              SoLuong: soLuong,
              ThanhTien: donGia * soLuong,
            });
          }
        }
      }

      const danhSachPhatSinh = await PhatSinhModel.getByMaHD(maHD);

      const soDienCu = chiSo ? Number(chiSo.SoDienCu) : 0;
      const soDienMoi = chiSo ? Number(chiSo.SoDienMoi) : 0;
      const soNuocCu = chiSo ? Number(chiSo.SoNuocCu) : 0;
      const soNuocMoi = chiSo ? Number(chiSo.SoNuocMoi) : 0;

      const tongTien = Math.round(Number(hoaDon.TongTien) || 0);
      const tienDaTra = Math.round(Number(hoaDon.TienDaTra) || 0);
      const conNo = Math.max(0, tongTien - tienDaTra);

      return res.status(200).json({
        success: true,
        data: {
          ...hoaDon,
          NgayTinh: toYmd(hoaDon.NgayTinh),
          TenPhong: phong ? phong.TenPhong : `Phòng #${hoaDon.MaPhong}`,
          MaKhu: phong ? Number(phong.MaKhu) : 0,
          TenKhu: khu ? khu.TenKhu : '',
          DiaChiKhu: khu ? khu.DiaChi : '',
          SoDienCu: soDienCu,
          SoDienMoi: soDienMoi,
          DienTieuThu: Math.max(0, soDienMoi - soDienCu),
          SoNuocCu: soNuocCu,
          SoNuocMoi: soNuocMoi,
          NuocTieuThu: Math.max(0, soNuocMoi - soNuocCu),
          NgayGhiChiSo: chiSo ? toYmd(chiSo.NgayGhi) : null,
          GiaDien: mocGia ? Math.round(Number(mocGia.GiaDien)) : 0,
          GiaNuoc: mocGia ? Math.round(Number(mocGia.GiaNuoc)) : 0,
          DanhSachDichVu: danhSachDichVu,
          DanhSachPhatSinh: danhSachPhatSinh,
          ConNo: conNo,
        },
      });
    } catch (error) {
      console.error('Lỗi getChiTietHoaDon:', error);
      return res.status(500).json({
        success: false,
        message: 'Không thể tải thông tin chi tiết hóa đơn.',
      });
    }
  },

  // =========================================================================
  // 5. [PUT] /api/hoa-don/:maHD
  // =========================================================================
  suaHoaDon: async (req, res) => {
    try {
      const maHD = Number(req.params.maHD);
      const { SoDienMoi, SoNuocMoi, NgayTinh, PhatSinhList } = req.body;

      if (!maHD) {
        return res.status(400).json({
          success: false,
          message: 'Mã hóa đơn không hợp lệ.',
        });
      }

      const hoaDon = await HoaDonModel.getById(maHD);
      if (!hoaDon) {
        return res.status(404).json({
          success: false,
          message: 'Không tìm thấy hóa đơn cần sửa.',
        });
      }

      const sys = await HoaDonController.getSystemDataAndPermissions(req.user);
      if (sys.role !== 'ChuTro' && sys.role !== 'QuanLy') {
        return res.status(403).json({
          success: false,
          message: 'Bạn không có quyền chỉnh sửa hóa đơn.',
        });
      }

      if (!sys.allowedRoomIds.includes(Number(hoaDon.MaPhong))) {
        return res.status(403).json({
          success: false,
          message: 'Bạn không có quyền sửa hóa đơn của cơ sở khác.',
        });
      }

      // Chặn sửa hóa đơn khi đã phát sinh giao dịch thanh toán
      if (Number(hoaDon.TienDaTra) > 0) {
        return res.status(400).json({
          success: false,
          message:
            'Không thể chỉnh sửa hóa đơn đã phát sinh thanh toán để đảm bảo đối soát công nợ!',
        });
      }

      const dsGiaoDich = await ThanhToanModel.getByMaHD(maHD);
      const coGiaoDichHieuLucHoacChoDuyet = dsGiaoDich.some((gd) => {
        const tt = String(gd.TrangThai ?? '').trim();
        return ['ThanhCong', 'DaThanhToan', 'ChoXacNhan', '1', '0'].includes(
          tt
        );
      });

      if (coGiaoDichHieuLucHoacChoDuyet) {
        return res.status(400).json({
          success: false,
          message:
            'Hóa đơn này đã có giao dịch thanh toán hoặc đang chờ xác nhận (PayOS / Tiền mặt), không thể chỉnh sửa!',
        });
      }

      const chiSo = sys.dsChiSo.find(
        (cs) => Number(cs.MaCS) === Number(hoaDon.MaCS)
      );
      if (!chiSo) {
        return res.status(400).json({
          success: false,
          message:
            'Không tìm thấy bản ghi chỉ số điện nước gốc của hóa đơn này.',
        });
      }

      const soDienCu = Number(chiSo.SoDienCu) || 0;
      const soNuocCu = Number(chiSo.SoNuocCu) || 0;
      const dienMoi =
        SoDienMoi !== undefined ? Number(SoDienMoi) : Number(chiSo.SoDienMoi);
      const nuocMoi =
        SoNuocMoi !== undefined ? Number(SoNuocMoi) : Number(chiSo.SoNuocMoi);

      if (Number.isNaN(dienMoi) || Number.isNaN(nuocMoi)) {
        return res.status(400).json({
          success: false,
          message: 'Chỉ số điện nước mới phải là số hợp lệ!',
        });
      }

      if (dienMoi < soDienCu) {
        return res.status(400).json({
          success: false,
          message: `Số điện mới (${dienMoi}) không được nhỏ hơn số điện cũ (${soDienCu})!`,
        });
      }

      if (nuocMoi < soNuocCu) {
        return res.status(400).json({
          success: false,
          message: `Số nước mới (${nuocMoi}) không được nhỏ hơn số nước cũ (${soNuocCu})!`,
        });
      }

      const validPhatSinh = Array.isArray(PhatSinhList)
        ? PhatSinhList.filter(
            (ps) => ps && ps.TenPS && String(ps.TenPS).trim() !== ''
          )
        : [];

      const coPhatSinhAm = validPhatSinh.some(
        (ps) => Number.isNaN(Number(ps.Gia)) || Number(ps.Gia) < 0
      );
      if (coPhatSinhAm) {
        return res.status(400).json({
          success: false,
          message: 'Số tiền phí phát sinh không hợp lệ hoặc nhỏ hơn 0!',
        });
      }

      await ChiSoDienNuocModel.updateReadings(hoaDon.MaCS, {
        SoDienMoi: dienMoi,
        SoNuocMoi: nuocMoi,
      });

      const mocGia =
        sys.dsGiaDienNuoc.find(
          (g) => Number(g.MaGia) === Number(hoaDon.MaGia)
        ) || sys.dsGiaDienNuoc[0];

      const giaDien = mocGia ? Math.round(Number(mocGia.GiaDien)) : 0;
      const giaNuoc = mocGia ? Math.round(Number(mocGia.GiaNuoc)) : 0;

      const tienDienMoi = (dienMoi - soDienCu) * giaDien;
      const tienNuocMoi = (nuocMoi - soNuocCu) * giaNuoc;

      await PhatSinhModel.deleteByMaHD(maHD);

      let tienPhatSinhMoi = 0;
      for (const ps of validPhatSinh) {
        const giaPS = Math.round(Number(ps.Gia)) || 0;
        tienPhatSinhMoi += giaPS;
        await PhatSinhModel.create({
          MaHD: maHD,
          TenPS: String(ps.TenPS).trim(),
          Gia: giaPS,
          GhiChu: ps.GhiChu ? String(ps.GhiChu).trim() : '',
        });
      }

      const tienPhong = Math.round(Number(hoaDon.TienPhong) || 0);
      const tienPhuPhi = Math.round(Number(hoaDon.TienPhuPhi) || 0);
      const tongTienMoi =
        tienPhong + tienDienMoi + tienNuocMoi + tienPhuPhi + tienPhatSinhMoi;

      await HoaDonModel.update(maHD, {
        TienPhong: tienPhong,
        TienDien: tienDienMoi,
        TienNuoc: tienNuocMoi,
        TienPhuPhi: tienPhuPhi,
        TienPhatSinh: tienPhatSinhMoi,
        TongTien: tongTienMoi,
        NgayTinh: toYmd(NgayTinh) || toYmd(hoaDon.NgayTinh),
      });

      return res.status(200).json({
        success: true,
        message:
          'Cập nhật hóa đơn, chỉ số điện nước và phí phát sinh thành công!',
      });
    } catch (error) {
      console.error('Lỗi suaHoaDon:', error);
      return res.status(500).json({
        success: false,
        message: 'Không thể cập nhật hóa đơn.',
      });
    }
  },

  // =========================================================================
  // 6. [DELETE] /api/hoa-don/:maHD
  // =========================================================================
  xoaHoaDon: async (req, res) => {
    try {
      const maHD = Number(req.params.maHD);
      if (!maHD) {
        return res.status(400).json({
          success: false,
          message: 'Mã hóa đơn không hợp lệ.',
        });
      }

      const hoaDon = await HoaDonModel.getById(maHD);
      if (!hoaDon) {
        return res.status(404).json({
          success: false,
          message: 'Không tìm thấy hóa đơn cần xóa.',
        });
      }

      const sys = await HoaDonController.getSystemDataAndPermissions(req.user);
      if (sys.role !== 'ChuTro' && sys.role !== 'QuanLy') {
        return res.status(403).json({
          success: false,
          message: 'Bạn không có quyền xóa hóa đơn.',
        });
      }

      if (!sys.allowedRoomIds.includes(Number(hoaDon.MaPhong))) {
        return res.status(403).json({
          success: false,
          message: 'Bạn không có quyền xóa hóa đơn thuộc cơ sở khác.',
        });
      }

      if (Number(hoaDon.TienDaTra) > 0) {
        return res.status(400).json({
          success: false,
          message:
            'Không thể xóa! Hóa đơn này đã phát sinh giao dịch thanh toán.',
        });
      }

      await PhatSinhModel.deleteByMaHD(maHD);
      await HoaDonModel.delete(maHD);

      return res.status(200).json({
        success: true,
        message: 'Đã xóa hóa đơn thành công!',
      });
    } catch (error) {
      console.error('Lỗi xoaHoaDon:', error);
      return res.status(500).json({
        success: false,
        message: 'Không thể xóa hóa đơn này.',
      });
    }
  },
};

module.exports = HoaDonController;