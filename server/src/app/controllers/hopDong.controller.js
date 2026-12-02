// server/src/app/controllers/hopDong.controller.js
const HopDongModel = require('../models/hopDong.model');
const ChiTietHopDongModel = require('../models/chiTietHopDong.model');
const ThongBaoModel = require('../models/thongBao.model');
const TamTruModel = require('../models/tamTru.model');
const { emitThongBaoMoi } = require('../../services/socket.service');
const {
  safeDecrypt,
  getTodayVN,
  isValidDateStr,
  isMemberMovedOut,
  checkCanHuyTamTru,
} = require('../../utils/tamTru.util');

const TRANG_THAI_HOP_LE = ['ConHieuLuc', 'HetHan', 'DaHuy'];

// [BẢO MẬT]: Chỉ lấy MaND từ JWT đã xác thực (req.user), tuyệt đối không đọc từ query/body
function extractVerifiedMaND(req) {
  const rawId = req.user?.maND ?? req.user?.MaND ?? req.user?.id ?? null;
  const parsed = Number(rawId);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

function sanitizeText(str = '', maxLength = 1000) {
  return String(str).replace(/[<>]/g, '').trim().slice(0, maxLength);
}

// Giải mã thông tin cá nhân của 1 thành viên
function decryptMember(tv) {
  if (!tv) return tv;
  return {
    ...tv,
    CCCD: safeDecrypt(tv.CCCD),
    NoiCap: safeDecrypt(tv.NoiCap),
    SDT: safeDecrypt(tv.SDT),
    DiaChi: safeDecrypt(tv.DiaChi),
  };
}

// Giải mã chi tiết hợp đồng (Chủ trọ, Thành viên, Thành viên cùng phòng)
function decryptChiTietHopDong(chiTiet) {
  if (!chiTiet) return chiTiet;
  return {
    ...chiTiet,
    CCCDChuTro: safeDecrypt(chiTiet.CCCDChuTro),
    NoiCapChuTro: safeDecrypt(chiTiet.NoiCapChuTro),
    SDTChuTro: safeDecrypt(chiTiet.SDTChuTro),
    DiaChiChuTro: safeDecrypt(chiTiet.DiaChiChuTro),
    DanhSachThanhVien: Array.isArray(chiTiet.DanhSachThanhVien)
      ? chiTiet.DanhSachThanhVien.map(decryptMember)
      : [],
    ThanhVienCungPhong: Array.isArray(chiTiet.ThanhVienCungPhong)
      ? chiTiet.ThanhVienCungPhong.map(decryptMember)
      : [],
  };
}

// Kiểm tra hợp lệ danh sách thành viên (NgayVao, NgayDi, số lượng Người đại diện)
function validateDanhSachThanhVien(danhSachTV, { ngayBD, ngayKT, trangThai, kieuHopDong = 'DaiDienChung' }) {
  if (!Array.isArray(danhSachTV) || danhSachTV.length === 0) {
    return 'Hợp đồng phải có ít nhất 1 khách thuê.';
  }

  for (const tv of danhSachTV) {
    if (tv.NgayVao && !isValidDateStr(tv.NgayVao)) {
      return `Ngày vào của thành viên #${tv.MaND} không hợp lệ.`;
    }
    if (tv.NgayDi && !isValidDateStr(tv.NgayDi)) {
      return `Ngày chuyển đi của thành viên #${tv.MaND} không hợp lệ.`;
    }
    const ngayVaoThucTe = tv.NgayVao || ngayBD;
    if (tv.NgayDi && tv.NgayDi < ngayVaoThucTe) {
      return `Ngày chuyển đi của thành viên #${tv.MaND} không được nhỏ hơn Ngày vào (${ngayVaoThucTe}).`;
    }
    if (ngayVaoThucTe < ngayBD || ngayVaoThucTe > ngayKT) {
      return `Ngày vào của thành viên #${tv.MaND} phải nằm trong thời hạn hợp đồng (${ngayBD} đến ${ngayKT}).`;
    }
  }

  const todayVN = getTodayVN();
  if (trangThai === 'ConHieuLuc') {
    const dsDangO = danhSachTV.filter((tv) => !isMemberMovedOut(tv.NgayDi, todayVN));
    if (dsDangO.length === 0) {
      return 'Hợp đồng đang Còn hiệu lực phải có ít nhất 1 thành viên đang lưu trú (chưa chuyển đi tính đến hôm nay).';
    }
    if (kieuHopDong !== 'TachHopDongRieng') {
      const dsDaiDienDangO = dsDangO.filter((tv) => tv.VaiTro === 'DaiDien');
      if (dsDaiDienDangO.length > 1) {
        return 'Mỗi hợp đồng chung chỉ được có duy nhất 1 Người đại diện đang lưu trú.';
      }
    }
  }

  return null;
}

const HopDongController = {
  // GET /api/hop-dong/danh-sach & /api/hop-dong/tim-kiem
  layDanhSachHopDong: async (req, res) => {
    try {
      const currentMaND = extractVerifiedMaND(req);
      if (!currentMaND) {
        return res.status(401).json({
          thanhCong: false,
          thongBao: 'Không xác định được tài khoản đang đăng nhập.',
        });
      }

      const nguoiDung = await HopDongModel.getNguoiDungById(currentMaND);
      if (!nguoiDung || !['ChuTro', 'QuanLy'].includes(nguoiDung.Quyen)) {
        return res.status(403).json({
          thanhCong: false,
          thongBao: 'Bạn không có quyền truy cập trang quản lý hợp đồng.',
        });
      }

      await HopDongModel.dongBoHopDongQuaHan();

      const { tuKhoa = '', trangThai = '', maKhu = '', maPhong = '' } = req.query;
      const rows = await HopDongModel.getDanhSachHopDong({
        trangThai,
        maKhu,
        maPhong,
        maND: nguoiDung.MaND,
        quyen: nguoiDung.Quyen,
      });

      let danhSach = rows.map((row) => ({
        ...row,
        SDTDaiDien: safeDecrypt(row.SDTDaiDien),
        CCCDDaiDien: safeDecrypt(row.CCCDDaiDien),
      }));

      // Lọc từ khóa sau khi giải mã AES-256 (hỗ trợ tìm theo Mã HĐ, Phòng, Khu, Tên, SĐT, CCCD của mọi thành viên)
      if (tuKhoa && String(tuKhoa).trim() !== '') {
        const kw = String(tuKhoa).trim().toLowerCase();
        const maHDTIds = danhSach.map((r) => Number(r.MaHDT));
        const allMembers = await ChiTietHopDongModel.getSearchMembersByMaHDTList(maHDTIds);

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
        userRole: nguoiDung.Quyen,
      });
    } catch (error) {
      console.error('Lỗi layDanhSachHopDong:', error);
      return res.status(500).json({
        thanhCong: false,
        thongBao: 'Lỗi máy chủ khi lấy danh sách hợp đồng',
      });
    }
  },

  // GET /api/hop-dong/du-lieu-tao-moi
  layDuLieuTaoMoi: async (req, res) => {
    try {
      const currentMaND = extractVerifiedMaND(req);
      if (!currentMaND) {
        return res.status(401).json({
          thanhCong: false,
          thongBao: 'Không xác định được tài khoản đang đăng nhập.',
        });
      }

      const nguoiDung = await HopDongModel.getNguoiDungById(currentMaND);
      if (!nguoiDung || !['ChuTro', 'QuanLy'].includes(nguoiDung.Quyen)) {
        return res.status(403).json({
          thanhCong: false,
          thongBao: 'Bạn không có quyền thực hiện thao tác này.',
        });
      }

      await HopDongModel.dongBoHopDongQuaHan();
      const duLieu = await HopDongModel.getDuLieuTaoMoi(
        nguoiDung.MaND,
        nguoiDung.Quyen
      );

      duLieu.danhSachKhachThue = (duLieu.danhSachKhachThue || []).map(decryptMember);

      return res.status(200).json({
        thanhCong: true,
        duLieu,
      });
    } catch (error) {
      console.error('Lỗi layDuLieuTaoMoi:', error);
      return res.status(500).json({
        thanhCong: false,
        thongBao: 'Không thể tải dữ liệu khởi tạo hợp đồng',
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
          thongBao: 'Mã hợp đồng không hợp lệ.',
        });
      }

      if (!currentMaND) {
        return res.status(401).json({
          thanhCong: false,
          thongBao: 'Vui lòng đăng nhập để xem hợp đồng.',
        });
      }

      const nguoiDung = await HopDongModel.getNguoiDungById(currentMaND);
      if (!nguoiDung) {
        return res.status(403).json({
          thanhCong: false,
          thongBao: 'Tài khoản người dùng không hợp lệ.',
        });
      }

      if (nguoiDung.Quyen === 'KhachThue') {
        const ownsContract = await HopDongModel.checkHopDongThuocKhachThue(
          maHDT,
          nguoiDung.MaND
        );
        if (!ownsContract) {
          return res.status(403).json({
            thanhCong: false,
            thongBao:
              'Bảo mật: Bạn chỉ được phép xem hợp đồng thuê phòng của riêng mình!',
          });
        }
      } else if (nguoiDung.Quyen === 'QuanLy') {
        const ownsHopDong = await HopDongModel.checkHopDongThuocQuanLy(
          maHDT,
          nguoiDung.MaND
        );
        if (!ownsHopDong) {
          return res.status(403).json({
            thanhCong: false,
            thongBao:
              'Bạn chỉ được phép xem hợp đồng thuộc khu trọ mình quản lý.',
          });
        }
      } else if (nguoiDung.Quyen !== 'ChuTro') {
        return res.status(403).json({
          thanhCong: false,
          thongBao: 'Bạn không có quyền xem chi tiết hợp đồng.',
        });
      }

      const rawChiTiet = await HopDongModel.getChiTietHopDongById(maHDT);
      if (!rawChiTiet) {
        return res.status(404).json({
          thanhCong: false,
          thongBao: 'Không tìm thấy hợp đồng.',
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
      console.error('Lỗi xemChiTietHopDong:', error);
      return res.status(500).json({
        thanhCong: false,
        thongBao: 'Lỗi máy chủ khi lấy chi tiết hợp đồng',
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
          thongBao:
            'Không xác định được phiên đăng nhập. Vui lòng đăng nhập lại.',
        });
      }

      const nguoiDung = await HopDongModel.getNguoiDungById(currentMaND);
      if (!nguoiDung) {
        return res.status(403).json({
          thanhCong: false,
          thongBao: 'Tài khoản không tồn tại hoặc đã bị khóa.',
        });
      }

      await HopDongModel.dongBoHopDongQuaHan();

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
      console.error('Lỗi layDanhSachHopDongCuaToi:', error);
      return res.status(500).json({
        thanhCong: false,
        thongBao: 'Lỗi máy chủ khi tải hợp đồng của bạn.',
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
          thongBao: 'Mã hợp đồng không hợp lệ.',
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
        return res.status(403).json({
          thanhCong: false,
          thongBao:
            'Bảo mật: Bạn không có tên trong hợp đồng này nên không thể gửi yêu cầu!',
        });
      }

      const todayVN = getTodayVN();
      if (
        hopDongCuaToi.TrangThaiHopDong !== 'ConHieuLuc' ||
        isMemberMovedOut(hopDongCuaToi.NgayDi, todayVN)
      ) {
        return res.status(400).json({
          thanhCong: false,
          thongBao:
            'Chỉ có thể gửi yêu cầu đối với hợp đồng đang còn hiệu lực và bạn đang lưu trú.',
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
          thongBao: 'Ngày dự kiến trả phòng/rời phòng không được ở trong quá khứ.',
        });
      }

      const { dsNguoiNhan, maLTB, tenPhong, tenKhu, tenNguoiGui, sdtNguoiGui } =
        await HopDongModel.getNguoiNhanYeuCauHuyHopDong(maHDT, currentMaND);

      if (!dsNguoiNhan || dsNguoiNhan.length === 0) {
        return res.status(404).json({
          thanhCong: false,
          thongBao:
            'Không tìm thấy Quản lý hoặc Chủ trọ phụ trách hợp đồng này.',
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
        ? 'yêu cầu chấm dứt/hủy hợp đồng thuê phòng'
        : 'yêu cầu đăng ký chuyển đi khỏi phòng';

      const noiDung = [
        `Kính gửi Ban quản lý và Chủ trọ,`,
        `Khách thuê ${tenNguoiGui} (${vaiTroLabel}) vừa gửi ${moTaYeuCau} với thông tin chi tiết:`,
        `• Mã hợp đồng: #${maHDT}`,
        `• Phòng / Khu trọ: Phòng ${tenPhong} - ${tenKhu}`,
        `• Ngày dự kiến rời phòng / bàn giao: ${ngayTraFormatted}`,
        `• Số điện thoại liên hệ: ${soDienThoai}`,
        `• Lý do: ${lyDoHuy}`,
        ghiChuThem ? `• Đề xuất / Ghi chú bàn giao: ${ghiChuThem}` : null,
        `Vui lòng phản hồi trực tiếp tại luồng thông báo này để xác nhận lịch kiểm tra và tất toán.`,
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
          ? 'Đã gửi yêu cầu hủy hợp đồng tới Quản lý và Chủ trọ thành công!'
          : 'Đã gửi yêu cầu rời phòng tới Quản lý và Chủ trọ thành công!',
        duLieu: {
          maTB: thongBaoMoi?.MaTB,
          soNguoiNhan: dsNguoiNhan.length,
          thongBao: thongBaoMoi,
        },
      });
    } catch (error) {
      console.error('Lỗi yeuCauHuyHopDong:', error);
      return res.status(500).json({
        thanhCong: false,
        thongBao: 'Lỗi máy chủ khi gửi yêu cầu hủy hợp đồng.',
      });
    }
  },

  // POST /api/hop-dong/tao-moi
  taoHopDong: async (req, res) => {
    try {
      const {
        MaPhong,
        MaHDTCu = null,
        NgayBD,
        NgayKT,
        NgayKy,
        TienCoc = 0,
        DanhSachThanhVien,
        KieuHopDong = 'DaiDienChung',
        ChiSoDienBanGiao = null,
        ChiSoNuocBanGiao = null,
      } = req.body;
      const currentMaND = extractVerifiedMaND(req);

      if (!currentMaND) {
        return res.status(401).json({
          thanhCong: false,
          thongBao: 'Không xác định được người dùng thực hiện.',
        });
      }

      const nguoiDung = await HopDongModel.getNguoiDungById(currentMaND);
      if (!nguoiDung || !['ChuTro', 'QuanLy'].includes(nguoiDung.Quyen)) {
        return res.status(403).json({
          thanhCong: false,
          thongBao: 'Bạn không có quyền tạo hợp đồng.',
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

      if (NgayKT < NgayBD) {
        return res.status(400).json({
          thanhCong: false,
          thongBao: 'Ngày kết thúc thuê không được nhỏ hơn Ngày bắt đầu thuê.',
        });
      }

      if (!Number.isFinite(Number(TienCoc)) || Number(TienCoc) < 0) {
        return res.status(400).json({
          thanhCong: false,
          thongBao: 'Số tiền đặt cọc không hợp lệ.',
        });
      }

      if (
        (ChiSoDienBanGiao !== null &&
          ChiSoDienBanGiao !== '' &&
          (!Number.isFinite(Number(ChiSoDienBanGiao)) ||
            Number(ChiSoDienBanGiao) < 0)) ||
        (ChiSoNuocBanGiao !== null &&
          ChiSoNuocBanGiao !== '' &&
          (!Number.isFinite(Number(ChiSoNuocBanGiao)) ||
            Number(ChiSoNuocBanGiao) < 0))
      ) {
        return res.status(400).json({
          thanhCong: false,
          thongBao: 'Chỉ số điện, nước bàn giao phải là số không âm.',
        });
      }

      if (nguoiDung.Quyen !== 'ChuTro') {
        const isAllowed = await HopDongModel.checkPhongThuocQuanLy(
          Number(MaPhong),
          nguoiDung.MaND
        );
        if (!isAllowed) {
          return res.status(403).json({
            thanhCong: false,
            thongBao:
              'Bạn chỉ được phép tạo hợp đồng cho phòng thuộc khu trọ mình quản lý.',
          });
        }
        if (MaHDTCu) {
          const ownsOld = await HopDongModel.checkHopDongThuocQuanLy(
            Number(MaHDTCu),
            nguoiDung.MaND
          );
          if (!ownsOld) {
            return res.status(403).json({
              thanhCong: false,
              thongBao:
                'Hợp đồng kỳ trước không thuộc khu trọ bạn quản lý.',
            });
          }
        }
      }

      const danhSachTVHopLe = ChiTietHopDongModel.filterUniqueMembers(
        Array.isArray(DanhSachThanhVien) ? DanhSachThanhVien : []
      );

      const errTV = validateDanhSachThanhVien(danhSachTVHopLe, {
        ngayBD: NgayBD,
        ngayKT: NgayKT,
        trangThai: 'ConHieuLuc',
        kieuHopDong: KieuHopDong,
      });
      if (errTV) {
        return res.status(400).json({ thanhCong: false, thongBao: errTV });
      }

      const todayVN = getTodayVN();
      const dsDangO = danhSachTVHopLe.filter(
        (tv) => !isMemberMovedOut(tv.NgayDi, todayVN)
      );

      if (KieuHopDong !== 'TachHopDongRieng') {
        const coDaiDienDangO = dsDangO.some((tv) => tv.VaiTro === 'DaiDien');
        if (!coDaiDienDangO) {
          danhSachTVHopLe.forEach((tv) => {
            tv.VaiTro =
              Number(tv.MaND) === Number(dsDangO[0].MaND)
                ? 'DaiDien'
                : 'ThanhVien';
          });
        }
      }

      const payload = {
        ...req.body,
        TrangThai: 'ConHieuLuc',
        DanhSachThanhVien: danhSachTVHopLe,
        DanhSachMaPDV:
          req.body.DanhSachMaPDV ||
          req.body.DanhSachMaDV ||
          req.body.DanhSachPhiDichVu ||
          [],
        DanhSachDichVu: req.body.DanhSachDichVu || null,
        ChiSoDienBanGiao,
        ChiSoNuocBanGiao,
      };

      const danhSachMaHDT = await HopDongModel.createHopDong(payload);
      return res.status(201).json({
        thanhCong: true,
        thongBao:
          KieuHopDong === 'TachHopDongRieng'
            ? `Đã tạo thành công ${danhSachMaHDT.length} bản hợp đồng riêng biệt cho các thành viên cùng phòng`
            : 'Tạo hợp đồng thuê phòng thành công',
        duLieu: { danhSachMaHDT },
      });
    } catch (error) {
      console.error('Lỗi taoHopDong:', error);
      const status = error.statusCode || 500;
      return res.status(status).json({
        thanhCong: false,
        thongBao: status < 500 ? error.message : 'Lỗi khi tạo hợp đồng mới',
      });
    }
  },

  // PUT /api/hop-dong/cap-nhat/:maHDT
  suaHopDong: async (req, res) => {
    try {
      const maHDT = Number(req.params.maHDT);
      const {
        MaPhong,
        MaHDTCu = null,
        NgayBD,
        NgayKT,
        NgayKy,
        TienCoc = 0,
        TrangThai,
        DanhSachThanhVien,
      } = req.body;
      const currentMaND = extractVerifiedMaND(req);

      if (!Number.isInteger(maHDT) || maHDT <= 0) {
        return res.status(400).json({
          thanhCong: false,
          thongBao: 'Mã hợp đồng không hợp lệ.',
        });
      }

      if (!currentMaND) {
        return res.status(401).json({
          thanhCong: false,
          thongBao: 'Không xác định được người dùng thực hiện.',
        });
      }

      const nguoiDung = await HopDongModel.getNguoiDungById(currentMaND);
      if (!nguoiDung || !['ChuTro', 'QuanLy'].includes(nguoiDung.Quyen)) {
        return res.status(403).json({
          thanhCong: false,
          thongBao: 'Bạn không có quyền chỉnh sửa hợp đồng.',
        });
      }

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

      if (NgayKT < NgayBD) {
        return res.status(400).json({
          thanhCong: false,
          thongBao: 'Ngày kết thúc thuê không được nhỏ hơn Ngày bắt đầu thuê.',
        });
      }

      if (!Number.isFinite(Number(TienCoc)) || Number(TienCoc) < 0) {
        return res.status(400).json({
          thanhCong: false,
          thongBao: 'Số tiền đặt cọc không hợp lệ.',
        });
      }

      if (MaHDTCu && Number(MaHDTCu) === maHDT) {
        return res.status(400).json({
          thanhCong: false,
          thongBao:
            'Hợp đồng kỳ trước không thể trùng với chính hợp đồng đang sửa.',
        });
      }

      if (TrangThai && !TRANG_THAI_HOP_LE.includes(TrangThai)) {
        return res.status(400).json({
          thanhCong: false,
          thongBao: 'Trạng thái hợp đồng không hợp lệ.',
        });
      }

      const existingHD = await HopDongModel.getHopDongCoBanById(maHDT);
      if (!existingHD) {
        return res.status(404).json({
          thanhCong: false,
          thongBao: 'Không tìm thấy hợp đồng cần chỉnh sửa.',
        });
      }

      const trangThaiSauCapNhat = TrangThai || existingHD.TrangThai;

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
      if (trangThaiSauCapNhat === 'ConHieuLuc') {
        const dsDangO = danhSachTVHopLe.filter(
          (tv) => !isMemberMovedOut(tv.NgayDi, todayVN)
        );
        if (!dsDangO.some((tv) => tv.VaiTro === 'DaiDien')) {
          return res.status(400).json({
            thanhCong: false,
            thongBao:
              'Người đại diện đã chuyển đi. Vui lòng chỉ định người đại diện mới hoặc kết thúc hợp đồng này.',
          });
        }
      }

      if (nguoiDung.Quyen !== 'ChuTro') {
        const [ownsHopDong, ownsPhong] = await Promise.all([
          HopDongModel.checkHopDongThuocQuanLy(maHDT, nguoiDung.MaND),
          HopDongModel.checkPhongThuocQuanLy(Number(MaPhong), nguoiDung.MaND),
        ]);

        if (!ownsHopDong || !ownsPhong) {
          return res.status(403).json({
            thanhCong: false,
            thongBao:
              'Bạn chỉ được phép chỉnh sửa hợp đồng thuộc khu trọ mình quản lý.',
          });
        }
      }

      const payload = {
        ...req.body,
        TrangThai: trangThaiSauCapNhat,
        DanhSachThanhVien: danhSachTVHopLe,
        DanhSachMaPDV:
          req.body.DanhSachMaPDV ||
          req.body.DanhSachMaDV ||
          req.body.DanhSachPhiDichVu ||
          [],
        DanhSachDichVu: req.body.DanhSachDichVu || null,
      };

      const updateRes = await HopDongModel.updateHopDong(maHDT, payload);

      // Nhắc hủy tạm trú CHỈ cho thành viên thỏa đúng checkCanHuyTamTru (chưa gia hạn & tạm trú còn hạn) và chưa nhắc trước đó
      try {
        const daNhac = await TamTruModel.daGuiThongBaoNhacHuy(maHDT);
        if (!daNhac) {
          const dsTV = await ChiTietHopDongModel.getThanhVienByMaHDT(maHDT);
          const recordsFull = await Promise.all(
            dsTV.map((tv) => TamTruModel.getOne(maHDT, tv.MaND))
          );
          const dsCanNhacHuy = recordsFull.filter(
            (rec) => rec && checkCanHuyTamTru(rec, todayVN)
          );

          if (dsCanNhacHuy.length > 0) {
            const chuTro = await TamTruModel.getThongTinChuTro();
            const recordMau = dsCanNhacHuy[0];
            const dsNguoiNhan = [recordMau?.MaQuanLyKhu, chuTro?.MaND].filter(
              Boolean
            );
            const tenKhachList = dsCanNhacHuy.map((r) => r.HoTen).join(', ');
            const tenPhong = recordMau?.TenPhong || `#${MaPhong}`;

            const notiRes = await TamTruModel.taoThongBaoTuDong({
              ndGui: currentMaND,
              dsNdNhan: dsNguoiNhan,
              allowSelfNotify: true,
              tieuDe: `[Nhắc hủy tạm trú][HĐ #${maHDT}] Phòng ${tenPhong} có khách cần xóa tạm trú`,
              noiDung: `Hợp đồng #${maHDT} (Phòng ${tenPhong}) đã kết thúc hoặc có thành viên chuyển đi trước hạn tạm trú. Vui lòng thực hiện xóa tạm trú trên VNeID và xác nhận trong mục Quản lý Tạm trú cho: ${tenKhachList}.`,
            });
            if (notiRes) {
              emitThongBaoMoi(notiRes.dsNguoiNhan, notiRes.thongBao);
            }
          }
        }
      } catch (errNoti) {
        console.error('Lỗi gửi thông báo nhắc hủy tạm trú:', errNoti.message);
      }

      return res.status(200).json({
        thanhCong: true,
        thongBao: updateRes?.daiDienDaThayDoi
          ? 'Cập nhật hợp đồng thành công! Lưu ý: Người đại diện đã thay đổi, vui lòng cập nhật lại thông tin chủ hộ tạm trú (CT01/VNeID) cho các thành viên ở lại.'
          : 'Cập nhật hợp đồng thành công',
      });
    } catch (error) {
      console.error('Lỗi suaHopDong:', error);
      const status = error.statusCode || 500;
      return res.status(status).json({
        thanhCong: false,
        thongBao: status < 500 ? error.message : 'Lỗi khi cập nhật hợp đồng',
      });
    }
  },

  // DELETE /api/hop-dong/xoa/:maHDT
  xoaHopDong: async (req, res) => {
    try {
      const maHDT = Number(req.params.maHDT);
      const currentMaND = extractVerifiedMaND(req);

      if (!Number.isInteger(maHDT) || maHDT <= 0) {
        return res.status(400).json({
          thanhCong: false,
          thongBao: 'Mã hợp đồng không hợp lệ.',
        });
      }

      if (!currentMaND) {
        return res.status(401).json({
          thanhCong: false,
          thongBao: 'Không xác định được người dùng thực hiện.',
        });
      }

      const nguoiDung = await HopDongModel.getNguoiDungById(currentMaND);
      if (!nguoiDung || !['ChuTro', 'QuanLy'].includes(nguoiDung.Quyen)) {
        return res.status(403).json({
          thanhCong: false,
          thongBao: 'Bạn không có quyền xóa hợp đồng.',
        });
      }

      if (nguoiDung.Quyen !== 'ChuTro') {
        const ownsHopDong = await HopDongModel.checkHopDongThuocQuanLy(
          maHDT,
          nguoiDung.MaND
        );
        if (!ownsHopDong) {
          return res.status(403).json({
            thanhCong: false,
            thongBao: 'Bạn không có quyền xóa hợp đồng của khu trọ khác.',
          });
        }
      }

      const daXoa = await HopDongModel.deleteHopDong(maHDT);
      if (!daXoa) {
        return res.status(404).json({
          thanhCong: false,
          thongBao: 'Không tìm thấy hợp đồng cần xóa',
        });
      }

      return res.status(200).json({
        thanhCong: true,
        thongBao: 'Đã xóa hợp đồng thành công',
      });
    } catch (error) {
      console.error('Lỗi xoaHopDong:', error);
      const status = error.statusCode || 500;
      return res.status(status).json({
        thanhCong: false,
        thongBao:
          status < 500 ? error.message : 'Không thể xóa hợp đồng này',
      });
    }
  },
};

module.exports = HopDongController;