// server/src/app/controllers/tamTru.controller.js
const TamTruModel = require('../models/tamTru.model');
const { decryptAES } = require('../../utils/crypto.util');
const { emitThongBaoMoi } = require('../../services/socket.service');

const safeDecrypt = (val) => {
  if (!val) return '';
  try {
    return decryptAES(val) || val;
  } catch {
    return val;
  }
};

// Kiểm tra 1 dòng tạm trú có thuộc diện "Cần nhắc chủ trọ hủy tạm trú" hay không
const checkCanHuyTamTru = (row) => {
  if (row.TamTru !== 'DaDangKy') return false;
  const today = new Date().toISOString().slice(0, 10);
  const hopDongDaKetThuc = ['HetHan', 'DaHuy'].includes(row.TrangThaiHopDong);
  const hopDongQuaHan = Boolean(row.NgayKTHopDong && row.NgayKTHopDong < today);
  const daChuyenDi = Boolean(row.NgayDi);
  return hopDongDaKetThuc || hopDongQuaHan || daChuyenDi;
};

const tinhSoNgayConLai = (ngayKT) => {
  if (!ngayKT) return null;
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const end = new Date(ngayKT);
  end.setHours(0, 0, 0, 0);
  return Math.ceil((end.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
};

const TamTruController = {
  // 1. [GET] /api/tam-tru/cua-toi (Người thuê xem trạng thái tạm trú của mình)
  getCuaToi: async (req, res) => {
    try {
      const maND = Number(req.user.maND || req.user.MaND);
      const [rows, chuTro] = await Promise.all([
        TamTruModel.getCuaNguoiThue(maND),
        TamTruModel.getThongTinChuTro(),
      ]);

      const thongTinChuTro = chuTro
        ? {
            MaND: chuTro.MaND,
            HoTen: chuTro.HoTen,
            CCCD: safeDecrypt(chuTro.CCCD),
            SDT: safeDecrypt(chuTro.SDT),
          }
        : null;

      const danhSach = rows.map((row) => ({
        ...row,
        SDTQuanLy: safeDecrypt(row.SDTQuanLy),
        CanHuyTamTru: checkCanHuyTamTru(row),
        SoNgayConLai: tinhSoNgayConLai(row.NgayKTTamTru),
      }));

      return res.status(200).json({
        success: true,
        data: {
          danhSach,
          thongTinChuTro,
        },
      });
    } catch (error) {
      console.error('Lỗi getCuaToi tạm trú:', error);
      return res.status(500).json({
        success: false,
        message: 'Lỗi máy chủ khi tải thông tin tạm trú.',
      });
    }
  },

  // 2. [POST] /api/tam-tru/chon-hinh-thuc (Người thuê chọn Tự làm hoặc Nhờ chủ trọ làm giúp)
  chonHinhThuc: async (req, res) => {
    try {
      const maND = Number(req.user.maND || req.user.MaND);
      const { maHDT, hinhThuc } = req.body;

      if (!maHDT || !['TuLam', 'ChuTroLamGiup'].includes(hinhThuc)) {
        return res.status(400).json({
          success: false,
          message: 'Vui lòng chọn hợp đồng và hình thức khai báo hợp lệ.',
        });
      }

      const record = await TamTruModel.getOne(maHDT, maND);
      if (!record) {
        return res.status(404).json({
          success: false,
          message: 'Không tìm thấy thông tin cư trú của bạn trong hợp đồng này.',
        });
      }

      if (record.TrangThaiHopDong !== 'ConHieuLuc' || record.NgayDi) {
        return res.status(400).json({
          success: false,
          message: 'Hợp đồng không còn hiệu lực hoặc bạn đã chuyển đi.',
        });
      }

      if (record.TamTru === 'DaDangKy') {
        return res.status(400).json({
          success: false,
          message: 'Bạn đã hoàn tất đăng ký tạm trú cho hợp đồng này.',
        });
      }

      await TamTruModel.chonHinhThuc(maHDT, maND, hinhThuc);

      // Gửi thông báo realtime cho Quản lý khu & Chủ trọ
      try {
        const chuTro = await TamTruModel.getThongTinChuTro();
        const dsNguoiNhan = [record.MaQuanLyKhu, chuTro?.MaND].filter(Boolean);

        const tieuDe =
          hinhThuc === 'ChuTroLamGiup'
            ? `[Tạm trú] ${record.HoTen} (${record.TenPhong}) yêu cầu làm giúp tạm trú`
            : `[Tạm trú] ${record.HoTen} (${record.TenPhong}) đăng ký tự làm trên VNeID`;

        const noiDung =
          hinhThuc === 'ChuTroLamGiup'
            ? `Khách thuê ${record.HoTen} tại phòng ${record.TenPhong} (${record.TenKhu}) vừa gửi yêu cầu nhờ Chủ trọ/Quản lý khai báo tạm trú giúp trên VNeID.`
            : `Khách thuê ${record.HoTen} tại phòng ${record.TenPhong} (${record.TenKhu}) đã chọn tự khai báo tạm trú trên ứng dụng VNeID. Vui lòng chú ý xác nhận trên VNeID khi có thông báo.`;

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
        console.error('Lỗi gửi thông báo chọn hình thức tạm trú:', notiErr.message);
      }

      return res.status(200).json({
        success: true,
        message:
          hinhThuc === 'ChuTroLamGiup'
            ? 'Đã gửi yêu cầu làm giúp tạm trú tới Chủ trọ / Quản lý!'
            : 'Đã chuyển sang trạng thái Chờ tạm trú. Bạn có thể dùng thông tin bên dưới để khai báo trên VNeID!',
      });
    } catch (error) {
      console.error('Lỗi chonHinhThuc:', error);
      return res.status(500).json({
        success: false,
        message: 'Lỗi máy chủ khi cập nhật hình thức tạm trú.',
      });
    }
  },

  // 3. [GET] /api/tam-tru/danh-sach (Chủ trọ / Quản lý xem & lọc)
  getDanhSachQuanLy: async (req, res) => {
    try {
      const maND = Number(req.user.maND || req.user.MaND);
      const quyen = req.user.quyen || req.user.Quyen;
      const { maKhu = '', trangThai = '', keyword = '' } = req.query;

      const [rows, khuTroList] = await Promise.all([
        TamTruModel.getDanhSachQuanLy({ maND, quyen, maKhu, trangThai }),
        TamTruModel.getKhuTroByRole(maND, quyen),
      ]);

      let danhSach = rows.map((row) => ({
        ...row,
        CCCD: safeDecrypt(row.CCCD),
        SDT: safeDecrypt(row.SDT),
        DiaChiThuongTru: safeDecrypt(row.DiaChiThuongTru),
        CanHuyTamTru: checkCanHuyTamTru(row),
        SoNgayConLai: tinhSoNgayConLai(row.NgayKTTamTru),
      }));

      if (keyword && keyword.trim()) {
        const kw = keyword.trim().toLowerCase();
        danhSach = danhSach.filter(
          (item) =>
            (item.HoTen || '').toLowerCase().includes(kw) ||
            (item.TenPhong || '').toLowerCase().includes(kw) ||
            (item.CCCD || '').toLowerCase().includes(kw) ||
            (item.SDT || '').toLowerCase().includes(kw) ||
            (item.TenKhu || '').toLowerCase().includes(kw)
        );
      }

      // Thống kê nhanh số lượng theo trạng thái (tính trên tập chưa lọc trạng thái nếu cần)
      const thongKe = {
        tong: danhSach.length,
        canHuy: danhSach.filter((i) => i.CanHuyTamTru).length,
        dangCho: danhSach.filter((i) => i.TamTru === 'DangCho').length,
        chuaDangKy: danhSach.filter((i) => i.TamTru === 'ChuaDangKy').length,
        daDangKy: danhSach.filter((i) => i.TamTru === 'DaDangKy' && !i.CanHuyTamTru).length,
        daHuy: danhSach.filter((i) => i.TamTru === 'DaHuy').length,
      };

      return res.status(200).json({
        success: true,
        data: {
          danhSach,
          khuTroList,
          thongKe,
        },
      });
    } catch (error) {
      console.error('Lỗi getDanhSachQuanLy tạm trú:', error);
      return res.status(500).json({
        success: false,
        message: 'Lỗi máy chủ khi tải danh sách tạm trú.',
      });
    }
  },

  // 4. [PATCH] /api/tam-tru/xac-nhan (Chủ trọ / Quản lý xác nhận đã xong tạm trú + thời hạn)
  xacNhanDaTamTru: async (req, res) => {
    try {
      const currentMaND = Number(req.user.maND || req.user.MaND);
      const quyen = req.user.quyen || req.user.Quyen;
      const { maHDT, maND, ngayBDTamTru, ngayKTTamTru, hinhThuc } = req.body;

      if (!maHDT || !maND || !ngayBDTamTru || !ngayKTTamTru) {
        return res.status(400).json({
          success: false,
          message: 'Vui lòng nhập đầy đủ ngày bắt đầu và ngày kết thúc tạm trú.',
        });
      }

      if (String(ngayKTTamTru) <= String(ngayBDTamTru)) {
        return res.status(400).json({
          success: false,
          message: 'Ngày hết hạn tạm trú phải lớn hơn ngày bắt đầu.',
        });
      }

      const record = await TamTruModel.getOne(maHDT, maND);
      if (!record) {
        return res.status(404).json({
          success: false,
          message: 'Không tìm thấy bản ghi tạm trú này.',
        });
      }

      if (quyen === 'QuanLy' && Number(record.MaQuanLyKhu) !== currentMaND) {
        return res.status(403).json({
          success: false,
          message: 'Bạn không có quyền thao tác với khu trọ khác.',
        });
      }

      await TamTruModel.xacNhanDaTamTru(
        maHDT,
        maND,
        ngayBDTamTru,
        ngayKTTamTru,
        hinhThuc || null
      );

      // Thông báo cho người thuê biết đã hoàn tất tạm trú
      try {
        const notiRes = await TamTruModel.taoThongBaoTuDong({
          ndGui: currentMaND,
          dsNdNhan: [maND],
          tieuDe: `[Tạm trú] Đã hoàn tất đăng ký tạm trú phòng ${record.TenPhong}`,
          noiDung: `Tạm trú của bạn tại phòng ${record.TenPhong} (${record.TenKhu}) đã được xác nhận thành công, có hiệu lực từ ${ngayBDTamTru} đến ${ngayKTTamTru}.`,
        });
        if (notiRes) {
          emitThongBaoMoi(notiRes.dsNguoiNhan, notiRes.thongBao);
        }
      } catch (notiErr) {
        console.error('Lỗi gửi thông báo xác nhận tạm trú:', notiErr.message);
      }

      return res.status(200).json({
        success: true,
        message: 'Đã xác nhận hoàn tất tạm trú thành công!',
      });
    } catch (error) {
      console.error('Lỗi xacNhanDaTamTru:', error);
      return res.status(500).json({
        success: false,
        message: 'Lỗi máy chủ khi xác nhận tạm trú.',
      });
    }
  },

  // 5. [PATCH] /api/tam-tru/huy (Chủ trọ / Quản lý xác nhận đã hủy tạm trú sau khi hết hợp đồng / chuyển đi)
  xacNhanDaHuy: async (req, res) => {
    try {
      const currentMaND = Number(req.user.maND || req.user.MaND);
      const quyen = req.user.quyen || req.user.Quyen;
      const { maHDT, maND } = req.body;

      if (!maHDT || !maND) {
        return res.status(400).json({
          success: false,
          message: 'Thiếu thông tin hợp đồng hoặc khách thuê.',
        });
      }

      const record = await TamTruModel.getOne(maHDT, maND);
      if (!record) {
        return res.status(404).json({
          success: false,
          message: 'Không tìm thấy bản ghi tạm trú này.',
        });
      }

      if (quyen === 'QuanLy' && Number(record.MaQuanLyKhu) !== currentMaND) {
        return res.status(403).json({
          success: false,
          message: 'Bạn không có quyền thao tác với khu trọ khác.',
        });
      }

      await TamTruModel.xacNhanDaHuy(maHDT, maND);

      return res.status(200).json({
        success: true,
        message: `Đã xác nhận hủy tạm trú cho ${record.HoTen}!`,
      });
    } catch (error) {
      console.error('Lỗi xacNhanDaHuy:', error);
      return res.status(500).json({
        success: false,
        message: 'Lỗi máy chủ khi cập nhật hủy tạm trú.',
      });
    }
  },
};

module.exports = TamTruController;