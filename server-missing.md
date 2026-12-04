This file is a merged representation of a subset of the codebase, containing specifically included files and files not matching ignore patterns, combined into a single document by Repomix.

# File Summary

## Purpose
This file contains a packed representation of a subset of the repository's contents that is considered the most important context.
It is designed to be easily consumable by AI systems for analysis, code review,
or other automated processes.

## File Format
The content is organized as follows:
1. This summary section
2. Repository information
3. Directory structure
4. Repository files (if enabled)
5. Multiple file entries, each consisting of:
  a. A header with the file path (## File: path/to/file)
  b. The full contents of the file in a code block

## Usage Guidelines
- This file should be treated as read-only. Any changes should be made to the
  original repository files, not this packed version.
- When processing this file, use the file path to distinguish
  between different files in the repository.
- Be aware that this file may contain sensitive information. Handle it with
  the same level of security as you would the original repository.

## Notes
- Some files may have been excluded based on .gitignore rules and Repomix's configuration
- Binary files are not included in this packed representation. Please refer to the Repository Structure section for a complete list of file paths, including binary files
- Only files matching these patterns are included: src/app/controllers/tienIch.controller.js, src/services/theRaVao.service.js, src/services/aiChat.service.js, src/services/thongBao.service.js, src/jobs/datPhong.cron.js, src/app/models/datPhong.model.js, src/app/models/hopDong.model.js, src/app/models/thanhToan.model.js, src/utils/crypto.util.js
- Files matching these patterns are excluded: **/.env*
- Files matching patterns in .gitignore are excluded
- Files matching default ignore patterns are excluded
- Files are sorted by Git change count (files with more changes are at the bottom)

# Directory Structure
````
src/
  app/
    controllers/
      tienIch.controller.js
    models/
      datPhong.model.js
      hopDong.model.js
      thanhToan.model.js
  jobs/
    datPhong.cron.js
  services/
    aiChat.service.js
    theRaVao.service.js
    thongBao.service.js
  utils/
    crypto.util.js
````

# Files

## File: src/app/controllers/tienIch.controller.js
````javascript
// server/src/app/controllers/TienIchController.js
const TienIchModel = require('../models/tienIch.model');
const ChiTietTienIchModel = require('../models/chiTietTienIch.model');
const KhuTroModel = require('../models/khuTro.model');
const PhongTroModel = require('../models/phongTro.model');

const TienIchController = {
  // Hàm nội bộ: Lấy danh sách Khu trọ và Phòng trọ theo quyền người dùng
  getAccessibleKhusAndRooms: async (user) => {
    const quyen = user?.quyen || user?.Quyen;
    const maND = user?.maND || user?.MaND;

    const allowedKhus =
      quyen === 'QuanLy'
        ? await KhuTroModel.getByMaND(maND)
        : await KhuTroModel.getAll();

    if (!allowedKhus || allowedKhus.length === 0) {
      return { allowedKhus: [], allowedRooms: [], allowedRoomIds: [] };
    }

    const maKhuIds = allowedKhus.map((k) => Number(k.MaKhu));
    const allowedRooms = await PhongTroModel.getByMaKhuIds(maKhuIds);
    const allowedRoomIds = allowedRooms.map((r) => Number(r.MaPhong));

    return { allowedKhus, allowedRooms, allowedRoomIds };
  },

  // 1. [GET] /api/tien-ich/phong-ap-dung-options
  // Trả về danh sách Cơ sở & Phòng mà người dùng có quyền gán tiện ích
  getPhongOptions: async (req, res) => {
    try {
      const { allowedKhus, allowedRooms } =
        await TienIchController.getAccessibleKhusAndRooms(req.user);

      const roomsWithKhu = allowedRooms.map((room) => {
        const khu = allowedKhus.find(
          (k) => Number(k.MaKhu) === Number(room.MaKhu)
        );
        return {
          MaPhong: room.MaPhong,
          MaKhu: room.MaKhu,
          TenPhong: room.TenPhong,
          Gia: room.Gia,
          TrangThai: room.TrangThai,
          TenKhu: khu ? khu.TenKhu : '',
        };
      });

      return res.status(200).json({
        success: true,
        data: {
          khuTroList: allowedKhus,
          phongList: roomsWithKhu,
        },
      });
    } catch (error) {
      console.error('Lỗi getPhongOptions (Tiện ích):', error);
      return res.status(500).json({
        success: false,
        message: 'Lỗi máy chủ khi tải danh sách phòng áp dụng',
      });
    }
  },

  // 2. [GET] /api/tien-ich (?search=...)
  // Danh sách tiện ích + Tìm kiếm + Số lượng phòng đang sử dụng
  getDanhSachTienIch: async (req, res) => {
    try {
      const { search = '' } = req.query;

      const [dsTienIch, dsChiTiet, accessInfo] = await Promise.all([
        TienIchModel.getAll(search),
        ChiTietTienIchModel.getAll(),
         req.user
          ? TienIchController.getAccessibleKhusAndRooms(req.user)
          : Promise.resolve({ allowedRoomIds: [] }),
      ]);

      const { allowedRoomIds } = accessInfo;

      const data = dsTienIch.map((ti) => {
        const allAssignedForTI = dsChiTiet.filter(
          (ct) => Number(ct.MaTI) === Number(ti.MaTI)
        );
        const managedAssignedForTI = allAssignedForTI.filter((ct) =>
          allowedRoomIds.includes(Number(ct.MaPhong))
        );

        return {
          ...ti,
          SoPhongSuDung: allAssignedForTI.length,
          TongSoPhongApDung: allAssignedForTI.length,
          SoPhongApDungTrongQuyen: managedAssignedForTI.length,
        };
      });

      return res.status(200).json({
        success: true,
        data,
      });
    } catch (error) {
      console.error('Lỗi getDanhSachTienIch:', error);
      return res.status(500).json({
        success: false,
        message: 'Lỗi máy chủ khi tải danh sách tiện ích',
      });
    }
  },

  // 3. [GET] /api/tien-ich/:maTI
  // Lấy chi tiết 1 tiện ích kèm danh sách MaPhong đã gán trong phạm vi quyền
  getChiTietTienIch: async (req, res) => {
    try {
      const maTI = Number(req.params.maTI);
      if (!maTI) {
        return res.status(400).json({
          success: false,
          message: 'Mã tiện ích không hợp lệ',
        });
      }

      const tienIch = await TienIchModel.getById(maTI);
      if (!tienIch) {
        return res.status(404).json({
          success: false,
          message: 'Không tìm thấy tiện ích này',
        });
      }

      const [dsChiTiet, accessInfo] = await Promise.all([
        ChiTietTienIchModel.getByMaTI(maTI),
        TienIchController.getAccessibleKhusAndRooms(req.user),
      ]);

      const { allowedRoomIds } = accessInfo;

      // Chỉ trả về danh sách MaPhong thuộc quyền quản lý của user để hiển thị trên form
      const phongApDung = dsChiTiet
        .filter((ct) => allowedRoomIds.includes(Number(ct.MaPhong)))
        .map((ct) => Number(ct.MaPhong));

      return res.status(200).json({
        success: true,
        data: {
          ...tienIch,
          SoPhongSuDung: dsChiTiet.length,
          PhongApDung: phongApDung, // Mảng MaPhong: [1, 2, 5...]
        },
      });
    } catch (error) {
      console.error('Lỗi getChiTietTienIch:', error);
      return res.status(500).json({
        success: false,
        message: 'Lỗi máy chủ khi lấy thông tin tiện ích',
      });
    }
  },

  // 4. [POST] /api/tien-ich
  // Thêm tiện ích mới & Gán danh sách phòng áp dụng
  themTienIch: async (req, res) => {
    try {
      const { TenTI, MoTa, PhongApDung } = req.body;

      if (!TenTI || !TenTI.trim()) {
        return res.status(400).json({
          success: false,
          message: 'Vui lòng nhập tên tiện ích',
        });
      }

      const existed = await TienIchModel.getByName(TenTI);
      if (existed) {
        return res.status(400).json({
          success: false,
          message: `Tiện ích "${TenTI.trim()}" đã tồn tại trong hệ thống`,
        });
      }

      const { allowedRoomIds } =
        await TienIchController.getAccessibleKhusAndRooms(req.user);

      const rawRooms = Array.isArray(PhongApDung) ? PhongApDung : [];
      const uniqueRoomIds = [
        ...new Set(rawRooms.map((id) => Number(id)).filter(Boolean)),
      ];

      for (const roomId of uniqueRoomIds) {
        if (!allowedRoomIds.includes(roomId)) {
          return res.status(403).json({
            success: false,
            message: `Bạn không có quyền gán tiện ích cho phòng!`,
          });
        }
      }

      // Bước 1: Tạo tiện ích trong bảng TienIch
      const maTIMoi = await TienIchModel.create({ TenTI, MoTa });

      // Bước 2: Gán các phòng đã chọn vào bảng ChiTietTienIch
      for (const roomId of uniqueRoomIds) {
        await ChiTietTienIchModel.create(roomId, maTIMoi);
      }

      return res.status(201).json({
        success: true,
        message: 'Thêm tiện ích mới và gán phòng thành công!',
        data: { MaTI: maTIMoi },
      });
    } catch (error) {
      console.error('Lỗi themTienIch:', error);
      return res.status(500).json({
        success: false,
        message: 'Lỗi máy chủ khi thêm tiện ích',
      });
    }
  },

  // 5. [PUT] /api/tien-ich/:maTI
  // Sửa thông tin tiện ích & Cập nhật danh sách phòng áp dụng theo quyền
  suaTienIch: async (req, res) => {
    try {
      const maTI = Number(req.params.maTI);
      const { TenTI, MoTa, PhongApDung } = req.body;

      if (!maTI) {
        return res.status(400).json({
          success: false,
          message: 'Mã tiện ích không hợp lệ',
        });
      }

      if (!TenTI || !TenTI.trim()) {
        return res.status(400).json({
          success: false,
          message: 'Vui lòng nhập tên tiện ích',
        });
      }

      const currentTI = await TienIchModel.getById(maTI);
      if (!currentTI) {
        return res.status(404).json({
          success: false,
          message: 'Không tìm thấy tiện ích cần sửa',
        });
      }

      const duplicate = await TienIchModel.getByName(TenTI, maTI);
      if (duplicate) {
        return res.status(400).json({
          success: false,
          message: `Tên tiện ích "${TenTI.trim()}" đã tồn tại`,
        });
      }

      const { allowedRoomIds } =
        await TienIchController.getAccessibleKhusAndRooms(req.user);

      const rawRooms = Array.isArray(PhongApDung) ? PhongApDung : [];
      const uniqueRoomIds = [
        ...new Set(rawRooms.map((id) => Number(id)).filter(Boolean)),
      ];

      for (const roomId of uniqueRoomIds) {
        if (!allowedRoomIds.includes(roomId)) {
          return res.status(403).json({
            success: false,
            message: 'Bạn chỉ có quyền gán phòng thuộc cơ sở của mình quản lý!',
          });
        }
      }

      // Bước 1: Cập nhật bảng TienIch
      await TienIchModel.update(maTI, { TenTI, MoTa });

      // Bước 2: Cập nhật bảng ChiTietTienIch theo đúng phạm vi quyền
      const quyen = req.user?.quyen || req.user?.Quyen;
      if (quyen === 'ChuTro') {
        await ChiTietTienIchModel.deleteByMaTI(maTI);
      } else {
        await ChiTietTienIchModel.deleteByMaTIAndMaPhongList(
          maTI,
          allowedRoomIds
        );
      }

      for (const roomId of uniqueRoomIds) {
        await ChiTietTienIchModel.create(roomId, maTI);
      }

      return res.status(200).json({
        success: true,
        message: 'Cập nhật tiện ích và danh sách phòng áp dụng thành công!',
      });
    } catch (error) {
      console.error('Lỗi suaTienIch:', error);
      return res.status(500).json({
        success: false,
        message: 'Lỗi máy chủ khi cập nhật tiện ích',
      });
    }
  },

  // 6. [DELETE] /api/tien-ich/:maTI
  // Xóa tiện ích (Chặn xóa nếu vẫn còn phòng đang gắn tiện ích này)
  xoaTienIch: async (req, res) => {
    try {
      const maTI = Number(req.params.maTI);
      if (!maTI) {
        return res.status(400).json({
          success: false,
          message: 'Mã tiện ích không hợp lệ',
        });
      }

      const currentTI = await TienIchModel.getById(maTI);
      if (!currentTI) {
        return res.status(404).json({
          success: false,
          message: 'Không tìm thấy tiện ích cần xóa',
        });
      }

      const soPhongDangDung = await ChiTietTienIchModel.countByMaTI(maTI);
      if (soPhongDangDung > 0) {
        return res.status(400).json({
          success: false,
          message: `Không thể xóa! Tiện ích "${currentTI.TenTI}" đang được gắn cho ${soPhongDangDung} phòng trọ. Vui lòng gỡ gán phòng trước khi xóa.`,
        });
      }

      await TienIchModel.delete(maTI);

      return res.status(200).json({
        success: true,
        message: 'Đã xóa tiện ích thành công!',
      });
    } catch (error) {
      console.error('Lỗi xoaTienIch:', error);
      return res.status(500).json({
        success: false,
        message: 'Lỗi máy chủ khi xóa tiện ích',
      });
    }
  },
};

module.exports = TienIchController;
````

## File: src/app/models/datPhong.model.js
````javascript
// server/src/app/models/datPhong.model.js
const db = require("../../database/db");

const SELECT_BOOKING_DETAIL_SQL = `
  SELECT
    dp.MaDP,
    dp.MaTraCuu,
    dp.TokenTraCuu,
    dp.MaPhong,
    dp.HoTenKhach,
    dp.SDT,
    dp.Email,
    DATE_FORMAT(dp.NgayHenXem, '%Y-%m-%d %H:%i:%s') AS NgayHenXem,
    dp.GhiChu,
    dp.SoTienCoc,
    dp.OrderCode,
    DATE_FORMAT(dp.ThoiGianTao, '%Y-%m-%d %H:%i:%s') AS ThoiGianTao,
    DATE_FORMAT(dp.ThoiGianHetHanQR, '%Y-%m-%d %H:%i:%s') AS ThoiGianHetHanQR,
    TIMESTAMPDIFF(SECOND, NOW(), dp.ThoiGianHetHanQR) AS SecondsRemainingQR,
    DATE_FORMAT(dp.ThoiGianThanhToan, '%Y-%m-%d %H:%i:%s') AS ThoiGianThanhToan,
    DATE_FORMAT(dp.ThoiGianHetHanGiu, '%Y-%m-%d %H:%i:%s') AS ThoiGianHetHanGiu,
    dp.TrangThai,
    dp.PhuongThucHoan,
    dp.SoTienHoan,
    DATE_FORMAT(dp.ThoiGianHoanCoc, '%Y-%m-%d %H:%i:%s') AS ThoiGianHoanCoc,
    dp.GhiChuHoanCoc,
    dp.NguoiXuLy,
    p.MaKhu,
    p.TenPhong,
    p.DienTich,
    p.Gia AS GiaPhong,
    p.TrangThai AS TrangThaiPhong,
    k.TenKhu,
    k.DiaChi AS DiaChiKhu,
    k.MaND AS MaQuanLyKhu,
    COALESCE(ql_tt.HoTen, ql_nd.TenTK) AS TenQuanLy,
    ql_tt.SDT AS SDTQuanLy,
    COALESCE(ql_tt.Email, ql_nd.TenTK) AS EmailQuanLy,
    COALESCE(xl_tt.HoTen, xl_nd.TenTK) AS TenNguoiXuLy,
    (
      SELECT ap.DuongDan
      FROM anhphong ap
      WHERE ap.MaPhong = p.MaPhong
      ORDER BY ap.AnhChinh DESC, ap.MaAnh ASC
      LIMIT 1
    ) AS AnhDaiDienPhong
  FROM datphong dp
  INNER JOIN phong p ON dp.MaPhong = p.MaPhong
  INNER JOIN khutro k ON p.MaKhu = k.MaKhu
  LEFT JOIN nguoidung ql_nd ON k.MaND = ql_nd.MaND
  LEFT JOIN thongtincanhan ql_tt ON k.MaND = ql_tt.MaND
  LEFT JOIN nguoidung xl_nd ON dp.NguoiXuLy = xl_nd.MaND
  LEFT JOIN thongtincanhan xl_tt ON dp.NguoiXuLy = xl_tt.MaND
`;

const DatPhongModel = {
  // 1. Lấy thông tin phòng + khu trọ + quản lý khu để kiểm tra trước khi tạo đơn
  getPhongWithKhuById: async (maPhong) => {
    const sql = `
      SELECT
        p.MaPhong, p.MaKhu, p.TenPhong, p.DienTich, p.Gia, p.TrangThai,
        k.TenKhu, k.DiaChi, k.MaND AS MaQuanLyKhu,
        COALESCE(tt.HoTen, nd.TenTK) AS TenQuanLy,
        tt.SDT AS SDTQuanLy
      FROM phong p
      INNER JOIN khutro k ON p.MaKhu = k.MaKhu
      LEFT JOIN nguoidung nd ON k.MaND = nd.MaND
      LEFT JOIN thongtincanhan tt ON k.MaND = tt.MaND
      WHERE p.MaPhong = ?
      LIMIT 1
    `;
    const [rows] = await db.execute(sql, [Number(maPhong)]);
    return rows[0] || null;
  },

  // 2. Lấy cấu hình tài khoản ngân hàng & PayOS của Chủ trọ (ưu tiên MaND = 1)
  getPayOSConfig: async () => {
    const sql = `
      SELECT tt.MaTT, tt.MaND, tt.TenNganHang, tt.STK, tt.ChuTaiKhoan,
             tt.PayosClientId, tt.PayosApiKey, tt.PayosChecksumKey
      FROM thongtinthanhtoan tt
      INNER JOIN nguoidung nd ON tt.MaND = nd.MaND
      ORDER BY (nd.MaND = 1) DESC, (nd.Quyen = 'ChuTro') DESC, tt.MaTT ASC
      LIMIT 1
    `;
    const [rows] = await db.execute(sql);
    return rows[0] || null;
  },

  // 3. Tạo mới đơn đặt cọc (TrangThai = 'ChoThanhToan', KHÔNG khóa phòng)
  create: async ({
    MaTraCuu,
    TokenTraCuu,
    MaPhong,
    HoTenKhach,
    SDT,
    Email,
    NgayHenXem,
    GhiChu = null,
    SoTienCoc,
    OrderCode,
    QrExpireMinutes = 15,
  }) => {
    const sql = `
      INSERT INTO datphong (
        MaTraCuu, TokenTraCuu, MaPhong, HoTenKhach, SDT, Email,
        NgayHenXem, GhiChu, SoTienCoc, OrderCode,
        ThoiGianTao, ThoiGianHetHanQR, TrangThai
      )
      VALUES (
        ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?,
        NOW(), DATE_ADD(NOW(), INTERVAL ? MINUTE), 'ChoThanhToan'
      )
    `;
    const [result] = await db.execute(sql, [
      MaTraCuu,
      TokenTraCuu,
      Number(MaPhong),
      HoTenKhach,
      SDT,
      Email,
      NgayHenXem,
      GhiChu,
      Number(SoTienCoc),
      Number(OrderCode),
      Number(QrExpireMinutes),
    ]);
    return result.insertId;
  },

  // 4. Lấy chi tiết đơn đặt phòng theo MaDP
  getById: async (maDP) => {
    const sql = `${SELECT_BOOKING_DETAIL_SQL} WHERE dp.MaDP = ? LIMIT 1`;
    const [rows] = await db.execute(sql, [Number(maDP)]);
    return rows[0] || null;
  },

  // 5. Lấy chi tiết đơn đặt phòng theo OrderCode
  getByOrderCode: async (orderCode) => {
    const sql = `${SELECT_BOOKING_DETAIL_SQL} WHERE dp.OrderCode = ? LIMIT 1`;
    const [rows] = await db.execute(sql, [Number(orderCode)]);
    return rows[0] || null;
  },

  // 6. Lấy chi tiết đơn đặt phòng theo MaTraCuu
  getByMaTraCuu: async (maTraCuu) => {
    const sql = `${SELECT_BOOKING_DETAIL_SQL} WHERE dp.MaTraCuu = ? LIMIT 1`;
    const [rows] = await db.execute(sql, [String(maTraCuu).trim()]);
    return rows[0] || null;
  },

  // 7. Hủy đơn ChoThanhToan (khi gọi PayOS lỗi hoặc quá hạn QR)
  markAsCancelled: async (maDP, ghiChu = null) => {
    const sql = `
      UPDATE datphong
      SET TrangThai = 'DaHuy',
          GhiChuHoanCoc = COALESCE(?, GhiChuHoanCoc)
      WHERE MaDP = ? AND TrangThai = 'ChoThanhToan'
    `;
    const [result] = await db.execute(sql, [ghiChu, Number(maDP)]);
    return result.affectedRows > 0;
  },

  // 8. TRANSACTION XÁC NHẬN THANH TOÁN TỰ ĐỘNG (Idempotent + Chống Race Condition)
  confirmPaymentTransaction: async (orderCode, { holdHours = 48 } = {}) => {
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      const [dpRows] = await conn.execute(
        `SELECT * FROM datphong WHERE OrderCode = ? FOR UPDATE`,
        [Number(orderCode)],
      );

      const booking = dpRows[0];
      if (!booking) {
        await conn.rollback();
        return { found: false };
      }

      if (booking.TrangThai !== "ChoThanhToan") {
        await conn.commit();
        return {
          found: true,
          alreadyProcessed: true,
          outcome: booking.TrangThai,
          maDP: booking.MaDP,
        };
      }

      const [roomRows] = await conn.execute(
        `SELECT MaPhong, MaKhu, TenPhong, TrangThai FROM phong WHERE MaPhong = ? FOR UPDATE`,
        [Number(booking.MaPhong)],
      );
      const room = roomRows[0];

      if (!room) {
        await conn.rollback();
        throw new Error(`Không tìm thấy phòng MaPhong=${booking.MaPhong}`);
      }

      let outcome = "DaDatCoc";

      if (String(room.TrangThai).trim() === "Trong") {
        const [updateDp] = await conn.execute(
          `UPDATE datphong
           SET TrangThai = 'DaDatCoc',
               ThoiGianThanhToan = NOW(),
               ThoiGianHetHanGiu = DATE_ADD(NOW(), INTERVAL ? HOUR)
           WHERE MaDP = ? AND TrangThai = 'ChoThanhToan'`,
          [Number(holdHours), Number(booking.MaDP)],
        );

        if (updateDp.affectedRows === 0) {
          await conn.rollback();
          return {
            found: true,
            alreadyProcessed: true,
            outcome: "DaDatCoc",
            maDP: booking.MaDP,
          };
        }

        await conn.execute(
          `UPDATE phong SET TrangThai = 'DaDatCoc' WHERE MaPhong = ?`,
          [Number(booking.MaPhong)],
        );
        outcome = "DaDatCoc";
      } else {
        const [updateDup] = await conn.execute(
          `UPDATE datphong
           SET TrangThai = 'TrungLapCanHoan',
               ThoiGianThanhToan = NOW(),
               ThoiGianHetHanGiu = NULL,
               GhiChuHoanCoc = ?
           WHERE MaDP = ? AND TrangThai = 'ChoThanhToan'`,
          [
            `Trùng lặp thanh toán do phòng ${room.TenPhong} đã ở trạng thái ${room.TrangThai}, chờ hoàn 100% tiền cọc`,
            Number(booking.MaDP),
          ],
        );

        if (updateDup.affectedRows === 0) {
          await conn.rollback();
          return {
            found: true,
            alreadyProcessed: true,
            outcome: "TrungLapCanHoan",
            maDP: booking.MaDP,
          };
        }
        outcome = "TrungLapCanHoan";
      }

      await conn.commit();
      return {
        found: true,
        alreadyProcessed: false,
        outcome,
        maDP: booking.MaDP,
      };
    } catch (error) {
      await conn.rollback();
      throw error;
    } finally {
      conn.release();
    }
  },

  // 9. TRANSACTION XÁC NHẬN HOÀN CỌC (ChotThue | KhongThue | TrungLap)
  confirmRefundTransaction: async ({
    maDP,
    ketQua,
    phuongThucHoan,
    ghiChuHoanCoc,
    nguoiXuLy,
  }) => {
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      const [dpRows] = await conn.execute(
        `SELECT * FROM datphong WHERE MaDP = ? FOR UPDATE`,
        [Number(maDP)],
      );
      const booking = dpRows[0];

      if (!booking) {
        await conn.rollback();
        return { error: "NOT_FOUND" };
      }

      let nextBookingStatus = "";
      let shouldReopenRoom = false;

      if (ketQua === "TrungLap") {
        if (booking.TrangThai !== "TrungLapCanHoan") {
          await conn.rollback();
          return {
            error: "INVALID_STATUS",
            currentStatus: booking.TrangThai,
            message:
              "Chỉ đơn ở trạng thái TrungLapCanHoan mới được hoàn cọc trùng lặp.",
          };
        }
        nextBookingStatus = "DaHoanCoc_KhongThue";
        shouldReopenRoom = false;
      } else if (ketQua === "KhongThue") {
        if (booking.TrangThai !== "DaDatCoc") {
          await conn.rollback();
          return {
            error: "INVALID_STATUS",
            currentStatus: booking.TrangThai,
            message:
              "Chỉ đơn ở trạng thái DaDatCoc mới có thể xác nhận hoàn cọc không thuê.",
          };
        }
        nextBookingStatus = "DaHoanCoc_KhongThue";
        shouldReopenRoom = true;
      } else if (ketQua === "ChotThue") {
        if (booking.TrangThai !== "DaDatCoc") {
          await conn.rollback();
          return {
            error: "INVALID_STATUS",
            currentStatus: booking.TrangThai,
            message:
              "Chỉ đơn ở trạng thái DaDatCoc mới có thể xác nhận hoàn cọc chốt thuê.",
          };
        }
        nextBookingStatus = "DaHoanCoc_ChotThue";
        shouldReopenRoom = false;
      } else {
        await conn.rollback();
        return { error: "INVALID_ACTION" };
      }

      const [roomRows] = await conn.execute(
        `SELECT MaPhong, TrangThai FROM phong WHERE MaPhong = ? FOR UPDATE`,
        [Number(booking.MaPhong)],
      );
      const room = roomRows[0];

      await conn.execute(
        `UPDATE datphong
         SET TrangThai = ?,
             PhuongThucHoan = ?,
             SoTienHoan = SoTienCoc,
             ThoiGianHoanCoc = NOW(),
             GhiChuHoanCoc = ?,
             NguoiXuLy = ?
         WHERE MaDP = ?`,
        [
          nextBookingStatus,
          phuongThucHoan,
          ghiChuHoanCoc || null,
          Number(nguoiXuLy),
          Number(maDP),
        ],
      );

      if (shouldReopenRoom && room && room.TrangThai === "DaDatCoc") {
        const [otherActive] = await conn.execute(
          `SELECT MaDP FROM datphong WHERE MaPhong = ? AND MaDP != ? AND TrangThai = 'DaDatCoc' LIMIT 1`,
          [Number(booking.MaPhong), Number(maDP)],
        );
        if (otherActive.length === 0) {
          await conn.execute(
            `UPDATE phong SET TrangThai = 'Trong' WHERE MaPhong = ?`,
            [Number(booking.MaPhong)],
          );
        }
      }

      await conn.commit();
      return {
        success: true,
        nextBookingStatus,
        reopenedRoom: shouldReopenRoom,
      };
    } catch (error) {
      await conn.rollback();
      throw error;
    } finally {
      conn.release();
    }
  },

  // 10. Lấy danh sách đơn quản lý theo phạm vi phòng được phép truy cập
  getManagementList: async ({
    allowedRoomIds = [],
    maKhu,
    maPhong,
    trangThai,
    keyword,
  }) => {
    if (!allowedRoomIds || allowedRoomIds.length === 0) return [];

    const placeholders = allowedRoomIds.map(() => "?").join(",");
    let sql = `${SELECT_BOOKING_DETAIL_SQL} WHERE dp.MaPhong IN (${placeholders}) `;
    const params = [...allowedRoomIds.map(Number)];

    if (maKhu && maKhu !== "ALL") {
      sql += ` AND p.MaKhu = ? `;
      params.push(Number(maKhu));
    }

    if (maPhong && maPhong !== "ALL") {
      sql += ` AND dp.MaPhong = ? `;
      params.push(Number(maPhong));
    }

    if (trangThai && trangThai !== "ALL") {
      sql += ` AND dp.TrangThai = ? `;
      params.push(String(trangThai).trim());
    }

    if (keyword && String(keyword).trim() !== "") {
      const kw = `%${String(keyword).trim()}%`;
      sql += ` AND (
        dp.MaTraCuu LIKE ?
        OR dp.SDT LIKE ?
        OR dp.HoTenKhach LIKE ?
        OR dp.Email LIKE ?
        OR p.TenPhong LIKE ?
      ) `;
      params.push(kw, kw, kw, kw, kw);
    }

    sql += `
      ORDER BY
        CASE dp.TrangThai
          WHEN 'TrungLapCanHoan' THEN 1
          WHEN 'DaDatCoc' THEN 2
          WHEN 'ChoThanhToan' THEN 3
          ELSE 4
        END ASC,
        dp.ThoiGianTao DESC,
        dp.MaDP DESC
    `;

    const [rows] = await db.execute(sql, params);
    return rows;
  },

  // 11. Tạo thông báo nội bộ (MaLTB = 6) gửi cho Chủ trọ và Quản lý khu trọ
  createBookingNotification: async (
    { maLTB = 6, maQuanLyKhu, tieuDe, noiDung },
    conn = db,
  ) => {
    const [chuTroRows] = await conn.execute(
      `SELECT MaND FROM nguoidung WHERE Quyen = 'ChuTro'`,
    );

    const recipientSet = new Set();
    if (maQuanLyKhu) recipientSet.add(Number(maQuanLyKhu));
    chuTroRows.forEach((r) => recipientSet.add(Number(r.MaND)));

    const dsNguoiNhan = Array.from(recipientSet).filter((id) => id > 0);
    if (dsNguoiNhan.length === 0) return { maTB: null, dsNguoiNhan: [] };

    const ndGui = Number(chuTroRows[0]?.MaND || maQuanLyKhu || 1);

    const [tbRes] = await conn.execute(
      `INSERT INTO thongbao (MaTBGoc, NDGui, MaLTB, TieuDe, NoiDung, NgayGui)
       VALUES (NULL, ?, ?, ?, ?, NOW())`,
      [ndGui, Number(maLTB) || 6, tieuDe, noiDung],
    );

    const maTB = tbRes.insertId;
    for (const ndNhan of dsNguoiNhan) {
      await conn.execute(
        `INSERT IGNORE INTO nhanthongbao (MaTB, NDNhan, TrangThai)
         VALUES (?, ?, 'ChuaDoc')`,
        [maTB, ndNhan],
      );
    }

    return { maTB, dsNguoiNhan };
  },

  // Alias trả về trực tiếp maTB để khớp với datPhong.controller.js
  createInternalNotification: async (
    { maLTB = 6, maQuanLyKhu, tieuDe, noiDung },
    conn = db,
  ) => {
    const result = await DatPhongModel.createBookingNotification(
      { maLTB, maQuanLyKhu, tieuDe, noiDung },
      conn,
    );
    return result.maTB;
  },

  // 12. Hủy đơn QR quá 15 phút theo OrderCode và đảm bảo phòng về 'Trong'
  cancelExpiredQrByOrderCode: async (orderCode) => {
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      const [rows] = await conn.execute(
        `SELECT MaDP, MaPhong, TrangThai, ThoiGianHetHanQR
         FROM datphong
         WHERE OrderCode = ?
         FOR UPDATE`,
        [Number(orderCode)],
      );

      const dp = rows[0];
      if (!dp) {
        await conn.commit();
        return { updated: false, reason: "NOT_FOUND" };
      }

      if (dp.TrangThai !== "ChoThanhToan") {
        await conn.commit();
        return { updated: false, trangThai: dp.TrangThai };
      }

      await conn.execute(
        `UPDATE datphong
         SET TrangThai = 'DaHuy',
             GhiChuHoanCoc = 'Tự động hủy do quá 15 phút chưa hoàn tất thanh toán'
         WHERE MaDP = ?`,
        [dp.MaDP],
      );

      const [activeDeposits] = await conn.execute(
        `SELECT COUNT(*) AS cnt
         FROM datphong
         WHERE MaPhong = ? AND TrangThai IN ('DaDatCoc', 'DaHoanCoc_ChotThue')`,
        [dp.MaPhong],
      );

      if (Number(activeDeposits[0]?.cnt || 0) === 0) {
        await conn.execute(
          `UPDATE phong
           SET TrangThai = 'Trong'
           WHERE MaPhong = ? AND TrangThai = 'DaDatCoc'`,
          [dp.MaPhong],
        );
      }

      await conn.commit();
      return { updated: true, maPhong: dp.MaPhong, trangThai: "DaHuy" };
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  },

  // 13. Cron Job xử lý hàng loạt: hủy đơn QR quá 15 phút + mở lại phòng quá hạn giữ 48h
  processExpiredBookings: async () => {
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      const [expiredQrRows] = await conn.execute(
        `SELECT MaDP, MaPhong
         FROM datphong
         WHERE TrangThai = 'ChoThanhToan'
           AND ThoiGianHetHanQR <= NOW()
         FOR UPDATE`,
      );

      let cancelledQrCount = 0;
      for (const row of expiredQrRows) {
        await conn.execute(
          `UPDATE datphong
           SET TrangThai = 'DaHuy',
               GhiChuHoanCoc = 'Tự động hủy do quá 15 phút chưa hoàn tất thanh toán'
           WHERE MaDP = ?`,
          [row.MaDP],
        );
        cancelledQrCount++;

        const [cntRows] = await conn.execute(
          `SELECT COUNT(*) AS cnt
           FROM datphong
           WHERE MaPhong = ? AND TrangThai IN ('DaDatCoc', 'DaHoanCoc_ChotThue')`,
          [row.MaPhong],
        );
        if (Number(cntRows[0]?.cnt || 0) === 0) {
          await conn.execute(
            `UPDATE phong SET TrangThai = 'Trong'
             WHERE MaPhong = ? AND TrangThai = 'DaDatCoc'`,
            [row.MaPhong],
          );
        }
      }

      const [expiredHoldRows] = await conn.execute(
        `SELECT dp.MaDP, dp.MaTraCuu, dp.MaPhong, dp.HoTenKhach, dp.SDT, dp.Email, dp.SoTienCoc,
                DATE_FORMAT(dp.ThoiGianHetHanGiu, '%Y-%m-%d %H:%i:%s') AS ThoiGianHetHanGiu,
                p.TenPhong, k.TenKhu, k.MaND AS MaQuanLyKhu
         FROM datphong dp
         INNER JOIN phong p ON dp.MaPhong = p.MaPhong
         INNER JOIN khutro k ON p.MaKhu = k.MaKhu
         WHERE dp.TrangThai = 'DaDatCoc'
           AND dp.ThoiGianHetHanGiu IS NOT NULL
           AND dp.ThoiGianHetHanGiu <= NOW()
         FOR UPDATE`,
      );

      for (const row of expiredHoldRows) {
        await conn.execute(
          `UPDATE datphong
           SET TrangThai = 'QuaHanMatCoc',
               GhiChuHoanCoc = 'Quá thời hạn giữ chỗ mà khách không đến xem phòng'
           WHERE MaDP = ?`,
          [row.MaDP],
        );
        await conn.execute(
          `UPDATE phong SET TrangThai = 'Trong'
           WHERE MaPhong = ? AND TrangThai = 'DaDatCoc'`,
          [row.MaPhong],
        );
      }

      await conn.commit();
      return {
        cancelledQrCount,
        expiredHoldRows,
        expiredHoldList: expiredHoldRows,
      };
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  },

  // 14. Xóa vĩnh viễn đơn đặt cọc đã hủy hoặc quá hạn mất cọc
  deleteExpiredOrCancelledById: async (maDP) => {
    const sql = `
      DELETE FROM datphong
      WHERE MaDP = ?
        AND TrangThai IN ('DaHuy', 'QuaHanMatCoc')
    `;
    const [result] = await db.execute(sql, [Number(maDP)]);
    return result.affectedRows > 0;
  },
};

module.exports = DatPhongModel;
````

## File: src/app/models/hopDong.model.js
````javascript
// server/src/app/models/hopDong.model.js
const db = require('../../database/db');
const ChiTietHopDongModel = require('./chiTietHopDong.model');
const ChiTietPhiDichVuModel = require('./chiTietPhiDichVu.model');
const { getTodayVN, isTamTruConHieuLuc } = require('../../utils/tamTru.util');

// Chuẩn hóa danh sách dịch vụ nhận từ Frontend (hỗ trợ cả number[] lẫn { MaDV, MaPDV, SoLuong }[])
const chuanHoaMapDichVu = (rawList = [], fallbackSoLuongMap = null) => {
  const mapDichVu = new Map();
  if (!Array.isArray(rawList)) return mapDichVu;

  for (const item of rawList) {
    const isObject = typeof item === 'object' && item !== null;
    const rawMaDV = isObject ? item.MaDV ?? item.MaPDV : item;
    const maDV = Number(rawMaDV);
    if (!Number.isInteger(maDV) || maDV <= 0) continue;

    let soLuong = 1;
    if (isObject && item.SoLuong !== undefined && item.SoLuong !== null) {
      const parsed = Math.floor(Number(item.SoLuong));
      if (!Number.isFinite(parsed) || parsed <= 0) continue;
      soLuong = parsed;
    } else if (fallbackSoLuongMap instanceof Map && fallbackSoLuongMap.has(maDV)) {
      soLuong = Math.max(1, Math.floor(Number(fallbackSoLuongMap.get(maDV))) || 1);
    }

    mapDichVu.set(maDV, soLuong);
  }

  return mapDichVu;
};

// Tạo Error nghiệp vụ có mã HTTP rõ ràng
function createBusinessError(message, statusCode = 400) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

// Đồng bộ lại trạng thái phòng an toàn (không ghi đè BaoTri hoặc phòng đang có đơn DaDatCoc)
const dongBoTrangThaiPhong = async (conn, maPhong) => {
  const [phongRows] = await conn.execute(
    `SELECT TrangThai FROM Phong WHERE MaPhong = ? LIMIT 1`,
    [Number(maPhong)]
  );
  if (!phongRows.length) return;

  if (phongRows[0].TrangThai === 'BaoTri') return;

  const [activeHD] = await conn.execute(
    `SELECT COUNT(*) AS cnt
     FROM HopDongThue
     WHERE MaPhong = ? AND TrangThai = 'ConHieuLuc'`,
    [Number(maPhong)]
  );

  if (Number(activeHD[0]?.cnt || 0) > 0) {
    await conn.execute(
      `UPDATE Phong SET TrangThai = 'DangThue' WHERE MaPhong = ?`,
      [Number(maPhong)]
    );
    return;
  }

  let trangThaiMoi = 'Trong';
  try {
    const [activeDatCoc] = await conn.execute(
      `SELECT COUNT(*) AS cnt
       FROM DatPhong
       WHERE MaPhong = ? AND TrangThai = 'DaDatCoc'`,
      [Number(maPhong)]
    );
    if (Number(activeDatCoc[0]?.cnt || 0) > 0) {
      trangThaiMoi = 'DaDatCoc';
    }
  } catch {
    trangThaiMoi = 'Trong';
  }

  await conn.execute(`UPDATE Phong SET TrangThai = ? WHERE MaPhong = ?`, [
    trangThaiMoi,
    Number(maPhong),
  ]);
};

// Kiểm tra hợp lệ danh sách MaND phải là tài khoản KhachThue thật trong DB
const kiemTraDanhSachKhachThue = async (conn, danhSachTV = []) => {
  const ids = [...new Set(danhSachTV.map((tv) => Number(tv.MaND)).filter((id) => id > 0))];
  if (ids.length === 0) {
    throw createBusinessError('Hợp đồng phải có ít nhất 1 khách thuê hợp lệ.', 400);
  }
  const placeholders = ids.map(() => '?').join(',');
  const [rows] = await conn.execute(
    `SELECT MaND, Quyen FROM NguoiDung WHERE MaND IN (${placeholders})`,
    ids
  );
  if (rows.length !== ids.length) {
    throw createBusinessError('Có tài khoản khách thuê không tồn tại trong hệ thống.', 400);
  }
  const saiQuyen = rows.find((r) => r.Quyen !== 'KhachThue');
  if (saiQuyen) {
    throw createBusinessError(
      `Tài khoản #${saiQuyen.MaND} không thuộc vai trò Khách thuê, không thể thêm vào hợp đồng.`,
      400
    );
  }
};

// Kiểm tra tính toàn vẹn của MaHDTCu (tồn tại, cùng phòng, không rẽ nhánh, không tạo vòng lặp)
const kiemTraHopDongCu = async (conn, { maHDTCu, maPhong, currentMaHDT = null }) => {
  if (!maHDTCu) return null;
  const idCu = Number(maHDTCu);
  if (!Number.isInteger(idCu) || idCu <= 0) {
    throw createBusinessError('Mã hợp đồng kỳ trước không hợp lệ.', 400);
  }
  if (currentMaHDT && idCu === Number(currentMaHDT)) {
    throw createBusinessError(
      'Hợp đồng kỳ trước không thể trùng với chính hợp đồng hiện tại.',
      400
    );
  }

  const [hdCuRows] = await conn.execute(
    `SELECT MaHDT, MaPhong, MaHDTCu,
            DATE_FORMAT(NgayBD, '%Y-%m-%d') AS NgayBD,
            DATE_FORMAT(NgayKT, '%Y-%m-%d') AS NgayKT,
            TrangThai
     FROM HopDongThue
     WHERE MaHDT = ?
     LIMIT 1`,
    [idCu]
  );
  if (!hdCuRows.length) {
    throw createBusinessError(`Không tìm thấy hợp đồng kỳ trước #${idCu}.`, 404);
  }

  const hdCu = hdCuRows[0];
  if (Number(hdCu.MaPhong) !== Number(maPhong)) {
    throw createBusinessError(
      `Hợp đồng kỳ trước #${idCu} không thuộc cùng phòng đang lập hợp đồng.`,
      400
    );
  }

  // Chống rẽ nhánh: 1 hợp đồng cũ chỉ được nối tiếp sang tối đa 1 hợp đồng mới
  const sqlBranch = currentMaHDT
    ? `SELECT MaHDT FROM HopDongThue WHERE MaHDTCu = ? AND MaHDT != ? LIMIT 1`
    : `SELECT MaHDT FROM HopDongThue WHERE MaHDTCu = ? LIMIT 1`;
  const paramsBranch = currentMaHDT ? [idCu, Number(currentMaHDT)] : [idCu];
  const [branchRows] = await conn.execute(sqlBranch, paramsBranch);
  if (branchRows.length > 0) {
    throw createBusinessError(
      `Hợp đồng #${idCu} đã được gia hạn/nối tiếp bởi hợp đồng #${branchRows[0].MaHDT}.`,
      400
    );
  }

  // Chống tham chiếu vòng gián tiếp (A -> B -> A) khi sửa
  if (currentMaHDT) {
    let cursor = hdCu.MaHDTCu ? Number(hdCu.MaHDTCu) : null;
    const visited = new Set([Number(currentMaHDT), idCu]);
    while (cursor) {
      if (visited.has(cursor)) {
        throw createBusinessError(
          'Phát hiện tham chiếu vòng trong chuỗi hợp đồng kỳ trước!',
          400
        );
      }
      visited.add(cursor);
      const [parentRows] = await conn.execute(
        `SELECT MaHDTCu FROM HopDongThue WHERE MaHDT = ? LIMIT 1`,
        [cursor]
      );
      cursor = parentRows[0]?.MaHDTCu ? Number(parentRows[0].MaHDTCu) : null;
    }
  }

  return hdCu;
};

// Kiểm tra chống chồng lấn thời gian giữa các hợp đồng ConHieuLuc trên cùng 1 phòng
const kiemTraChongLanPhong = async (
  conn,
  { maPhong, ngayBD, ngayKT, excludeMaHDTList = [] }
) => {
  const excludes = excludeMaHDTList.map(Number).filter((id) => id > 0);
  let sql = `
    SELECT MaHDT,
           DATE_FORMAT(NgayBD, '%Y-%m-%d') AS NgayBD,
           DATE_FORMAT(NgayKT, '%Y-%m-%d') AS NgayKT
    FROM HopDongThue
    WHERE MaPhong = ?
      AND TrangThai = 'ConHieuLuc'
      AND NgayBD <= ?
      AND NgayKT >= ?
  `;
  const params = [Number(maPhong), ngayKT, ngayBD];

  if (excludes.length > 0) {
    sql += ` AND MaHDT NOT IN (${excludes.map(() => '?').join(',')})`;
    params.push(...excludes);
  }

  sql += ` LIMIT 1`;
  const [conflicts] = await conn.execute(sql, params);
  if (conflicts.length > 0) {
    const c = conflicts[0];
    throw createBusinessError(
      `Phòng đã có hợp đồng còn hiệu lực #${c.MaHDT} (${c.NgayBD} đến ${c.NgayKT}) bị chồng lấn thời gian!`,
      409
    );
  }
};

// Chuẩn bị dữ liệu kế thừa tạm trú khi gia hạn hợp đồng nối tiếp (MaHDTCu)
const chuanBiKeThuaTamTru = async (conn, { hdCu, ngayBDMoi, danhSachTVMoi }) => {
  if (!hdCu) return danhSachTVMoi;

  const ctCuRows = await ChiTietHopDongModel.getByMaHDT(hdCu.MaHDT, conn);
  if (!ctCuRows.length) return danhSachTVMoi;

  const daiDienCu = ctCuRows.find((r) => r.VaiTro === 'DaiDien')?.MaND;
  const daiDienMoi = danhSachTVMoi.find((r) => r.VaiTro === 'DaiDien')?.MaND;
  const giuNguyenDaiDien = Boolean(
    daiDienCu && daiDienMoi && Number(daiDienCu) === Number(daiDienMoi)
  );

  const mapCu = new Map(ctCuRows.map((r) => [Number(r.MaND), r]));

  return danhSachTVMoi.map((tvMoi) => {
    const tvCu = mapCu.get(Number(tvMoi.MaND));
    if (!tvCu) {
      return { ...tvMoi, TamTru: 'ChuaDangKy' };
    }

    const conHanTaiNgayBatDauMoi = Boolean(
      isTamTruConHieuLuc(tvCu.TamTru) &&
        tvCu.NgayKTTamTru &&
        tvCu.NgayKTTamTru >= ngayBDMoi
    );

    if (giuNguyenDaiDien && conHanTaiNgayBatDauMoi) {
      return {
        ...tvMoi,
        TamTru: tvCu.TamTru,
        HinhThucTamTru: tvCu.HinhThucTamTru,
        NgayBDTamTru: tvCu.NgayBDTamTru,
        NgayKTTamTru: tvCu.NgayKTTamTru,
      };
    }

    return {
      ...tvMoi,
      TamTru: 'ChuaDangKy',
      HinhThucTamTru: null,
      NgayBDTamTru: null,
      NgayKTTamTru: null,
    };
  });
};

const HopDongModel = {
  // Tự động chuyển các hợp đồng ConHieuLuc đã quá NgayKT sang HetHan & đồng bộ trạng thái phòng
  dongBoHopDongQuaHan: async () => {
    const todayVN = getTodayVN();
    const [expiredRows] = await db.execute(
      `SELECT MaHDT, MaPhong
       FROM HopDongThue
       WHERE TrangThai = 'ConHieuLuc' AND NgayKT < ?`,
      [todayVN]
    );
    if (!expiredRows.length) return 0;

    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();
      const ids = expiredRows.map((r) => Number(r.MaHDT));
      const placeholders = ids.map(() => '?').join(',');
      await conn.execute(
        `UPDATE HopDongThue SET TrangThai = 'HetHan' WHERE MaHDT IN (${placeholders})`,
        ids
      );

      const phongIds = [...new Set(expiredRows.map((r) => Number(r.MaPhong)))];
      for (const maPhong of phongIds) {
        await dongBoTrangThaiPhong(conn, maPhong);
      }

      await conn.commit();
      return ids.length;
    } catch (error) {
      await conn.rollback();
      console.error('Lỗi dongBoHopDongQuaHan:', error.message);
      return 0;
    } finally {
      conn.release();
    }
  },

  getAll: async () => {
    const [rows] = await db.execute(
      `SELECT MaHDT, MaPhong, MaHDTCu,
              DATE_FORMAT(NgayBD, '%Y-%m-%d') AS NgayBD,
              DATE_FORMAT(NgayKT, '%Y-%m-%d') AS NgayKT,
              DATE_FORMAT(NgayKy, '%Y-%m-%d') AS NgayKy,
              TienCoc, TrangThai
       FROM HopDongThue
       ORDER BY MaHDT DESC`
    );
    return rows;
  },

  getNguoiDungById: async (maND) => {
    const [rows] = await db.execute(
      `SELECT MaND, TenTK, Quyen FROM NguoiDung WHERE MaND = ? LIMIT 1`,
      [Number(maND)]
    );
    return rows[0] || null;
  },

  getByMaPhongList: async (maPhongIds = []) => {
    if (!Array.isArray(maPhongIds) || maPhongIds.length === 0) return [];
    const placeholders = maPhongIds.map(() => '?').join(',');
    const [rows] = await db.execute(
      `SELECT MaHDT, MaPhong, MaHDTCu,
              DATE_FORMAT(NgayBD, '%Y-%m-%d') AS NgayBD,
              DATE_FORMAT(NgayKT, '%Y-%m-%d') AS NgayKT,
              DATE_FORMAT(NgayKy, '%Y-%m-%d') AS NgayKy,
              TienCoc, TrangThai
       FROM HopDongThue
       WHERE MaPhong IN (${placeholders})
       ORDER BY MaHDT DESC`,
      maPhongIds.map(Number)
    );
    return rows;
  },

  getHopDongCoBanById: async (maHDT) => {
    const [rows] = await db.execute(
      `SELECT MaHDT, MaPhong, MaHDTCu, TrangThai,
              DATE_FORMAT(NgayBD, '%Y-%m-%d') AS NgayBD,
              DATE_FORMAT(NgayKT, '%Y-%m-%d') AS NgayKT
       FROM HopDongThue
       WHERE MaHDT = ?
       LIMIT 1`,
      [Number(maHDT)]
    );
    return rows[0] || null;
  },

  checkPhongThuocQuanLy: async (maPhong, maND) => {
    const [rows] = await db.execute(
      `SELECT 1
       FROM Phong p
       INNER JOIN KhuTro kt ON p.MaKhu = kt.MaKhu
       WHERE p.MaPhong = ? AND kt.MaND = ?
       LIMIT 1`,
      [Number(maPhong), Number(maND)]
    );
    return rows.length > 0;
  },

  checkHopDongThuocQuanLy: async (maHDT, maND) => {
    const [rows] = await db.execute(
      `SELECT 1
       FROM HopDongThue hdt
       INNER JOIN Phong p ON hdt.MaPhong = p.MaPhong
       INNER JOIN KhuTro kt ON p.MaKhu = kt.MaKhu
       WHERE hdt.MaHDT = ? AND kt.MaND = ?
       LIMIT 1`,
      [Number(maHDT), Number(maND)]
    );
    return rows.length > 0;
  },

  // 1. Lấy danh sách hợp đồng (Tương thích TiDB Cloud: tách subquery khỏi mệnh đề JOIN ... ON)
  getDanhSachHopDong: async ({
    trangThai = '',
    maKhu = '',
    maPhong = '',
    maND = null,
    quyen = '',
  }) => {
    const todayVN = getTodayVN();
    let sql = `
      SELECT 
        hdt.MaHDT, hdt.MaPhong, hdt.MaHDTCu,
        DATE_FORMAT(hdt.NgayBD, '%Y-%m-%d') AS NgayBD,
        DATE_FORMAT(hdt.NgayKT, '%Y-%m-%d') AS NgayKT,
        DATE_FORMAT(hdt.NgayKy, '%Y-%m-%d') AS NgayKy,
        hdt.TienCoc, hdt.TrangThai,
        p.TenPhong, p.DienTich, p.Gia AS GiaPhong, p.TrangThai AS TrangThaiPhong,
        kt.MaKhu, kt.TenKhu, kt.DiaChi AS DiaChiKhu,
        ndDaiDien.MaND AS MaNDDaiDien,
        COALESCE(ttcnDaiDien.HoTen, ndDaiDien.TenTK) AS TenDaiDien, 
        ttcnDaiDien.SDT AS SDTDaiDien,
        ttcnDaiDien.CCCD AS CCCDDaiDien,
        COALESCE(tvCount.SoThanhVien, 0) AS SoThanhVien
      FROM HopDongThue hdt
      INNER JOIN Phong p ON hdt.MaPhong = p.MaPhong
      INNER JOIN KhuTro kt ON p.MaKhu = kt.MaKhu
      LEFT JOIN (
        SELECT MaHDT, COUNT(*) AS SoThanhVien
        FROM ChiTietHopDongThue
        WHERE NgayDi IS NULL OR NgayDi > ?
        GROUP BY MaHDT
      ) tvCount ON tvCount.MaHDT = hdt.MaHDT
      LEFT JOIN (
        SELECT MaHDT, MaND
        FROM (
          SELECT
            MaHDT,
            MaND,
            ROW_NUMBER() OVER (
              PARTITION BY MaHDT
              ORDER BY
                CASE WHEN NgayDi IS NULL OR NgayDi > ? THEN 0 ELSE 1 END ASC,
                NgayVao ASC,
                MaND ASC
            ) AS rn
          FROM ChiTietHopDongThue
          WHERE VaiTro = 'DaiDien'
        ) rankedDaiDien
        WHERE rankedDaiDien.rn = 1
      ) ctdd ON ctdd.MaHDT = hdt.MaHDT
      LEFT JOIN NguoiDung ndDaiDien ON ctdd.MaND = ndDaiDien.MaND
      LEFT JOIN ThongTinCaNhan ttcnDaiDien ON ndDaiDien.MaND = ttcnDaiDien.MaND
      WHERE 1=1
    `;
    const params = [todayVN, todayVN];

    if (quyen !== 'ChuTro') {
      sql += ` AND kt.MaND = ?`;
      params.push(Number(maND));
    }
    if (trangThai) {
      sql += ` AND hdt.TrangThai = ?`;
      params.push(trangThai);
    }
    if (maKhu) {
      sql += ` AND kt.MaKhu = ?`;
      params.push(Number(maKhu));
    }
    if (maPhong) {
      sql += ` AND p.MaPhong = ?`;
      params.push(Number(maPhong));
    }

    sql += ` ORDER BY hdt.MaHDT DESC`;
    const [rows] = await db.execute(sql, params);
    return rows;
  },

  // 2. Lấy chi tiết đầy đủ của 1 hợp đồng (Đã cô lập dữ liệu lịch sử Hóa đơn, Chỉ số, Giá điện nước & Thành viên)
  getChiTietHopDongById: async (maHDT) => {
    const todayVN = getTodayVN();
    const sqlHopDong = `
      SELECT 
        hdt.MaHDT, hdt.MaPhong, hdt.MaHDTCu,
        DATE_FORMAT(hdt.NgayBD, '%Y-%m-%d') AS NgayBD,
        DATE_FORMAT(hdt.NgayKT, '%Y-%m-%d') AS NgayKT,
        DATE_FORMAT(hdt.NgayKy, '%Y-%m-%d') AS NgayKy,
        DATE_FORMAT(hdtCu.NgayKy, '%Y-%m-%d') AS NgayKyHopDongCu,
        hdt.TienCoc, hdt.TrangThai,
        p.TenPhong, p.DienTich, p.Gia AS GiaPhong, p.TrangThai AS TrangThaiPhong,
        kt.MaKhu, kt.TenKhu, kt.DiaChi AS DiaChiKhuTro,
        chuTro.MaND AS MaChuTro,
        COALESCE(ttcnChuTro.HoTen, chuTro.TenTK) AS TenChuTro,
        ttcnChuTro.GioiTinh AS GioiTinhChuTro,
        ttcnChuTro.CCCD AS CCCDChuTro,
        DATE_FORMAT(ttcnChuTro.NgayCap, '%Y-%m-%d') AS NgayCapChuTro,
        ttcnChuTro.NoiCap AS NoiCapChuTro,
        ttcnChuTro.NamSinh AS NamSinhChuTro,
        ttcnChuTro.SDT AS SDTChuTro, 
        ttcnChuTro.Email AS EmailChuTro,
        ttcnChuTro.DiaChi AS DiaChiChuTro
      FROM HopDongThue hdt
      LEFT JOIN HopDongThue hdtCu ON hdt.MaHDTCu = hdtCu.MaHDT
      INNER JOIN Phong p ON hdt.MaPhong = p.MaPhong
      INNER JOIN KhuTro kt ON p.MaKhu = kt.MaKhu
      INNER JOIN NguoiDung chuTro ON kt.MaND = chuTro.MaND
      LEFT JOIN ThongTinCaNhan ttcnChuTro ON chuTro.MaND = ttcnChuTro.MaND
      WHERE hdt.MaHDT = ?
      LIMIT 1
    `;
    const [hdRows] = await db.execute(sqlHopDong, [Number(maHDT)]);
    if (!hdRows.length) return null;
    const hopDong = hdRows[0];

    const [nganHangRows] = await db.execute(
      `SELECT tt.TenNganHang, tt.STK, tt.ChuTaiKhoan
       FROM ThongTinThanhToan tt
       INNER JOIN NguoiDung nd ON tt.MaND = nd.MaND
       WHERE tt.MaND = ? OR nd.Quyen = 'ChuTro'
       ORDER BY (tt.MaND = ?) DESC, (nd.MaND = 1) DESC, tt.MaTT ASC
       LIMIT 1`,
      [hopDong.MaChuTro, hopDong.MaChuTro]
    );
    hopDong.ThongTinThanhToan = nganHangRows[0] || null;

    const danhSachThanhVien = await ChiTietHopDongModel.getThanhVienByMaHDT(maHDT);
    hopDong.DanhSachThanhVien = danhSachThanhVien;

    hopDong.ThanhVienCungPhong =
      hopDong.TrangThai === 'ConHieuLuc'
        ? await ChiTietHopDongModel.getThanhVienCungPhong(hopDong.MaPhong, todayVN)
        : danhSachThanhVien;

    const [tienIchRows] = await db.execute(
      `SELECT ti.MaTI, ti.TenTI, ti.MoTa
       FROM ChiTietTienIch ctti
       INNER JOIN TienIch ti ON ctti.MaTI = ti.MaTI
       WHERE ctti.MaPhong = ?`,
      [hopDong.MaPhong]
    );
    hopDong.DanhSachTienIch = tienIchRows;

    const [phiDichVuRows] = await db.execute(
      `SELECT 
         pdv.MaDV AS MaPDV,
         pdv.MaDV,
         pdv.TenDV AS TenPDV,
         pdv.TenDV,
         pdv.DonGia AS Gia,
         pdv.DonGia,
         pdv.DonViTinh,
         pdv.MoTa AS GhiChu,
         pdv.MoTa,
         ctpdv.SoLuong
       FROM ChiTietPhiDichVu ctpdv
       INNER JOIN PhiDichVu pdv ON ctpdv.MaDV = pdv.MaDV
       WHERE ctpdv.MaHDT = ?
       ORDER BY pdv.MaDV ASC`,
      [Number(maHDT)]
    );
    hopDong.DanhSachPhiDichVu = phiDichVuRows;

    const [giaDienNuocRows] = await db.execute(
      `SELECT MaGia, GiaDien, GiaNuoc, DATE_FORMAT(NgayApDung, '%Y-%m-%d') AS NgayApDung
       FROM GiaDienNuoc
       WHERE NgayApDung <= ?
       ORDER BY NgayApDung DESC, MaGia DESC
       LIMIT 1`,
      [hopDong.NgayKy]
    );
    if (giaDienNuocRows.length > 0) {
      hopDong.GiaDienNuoc = giaDienNuocRows[0];
    } else {
      const [fallbackGia] = await db.execute(
        `SELECT MaGia, GiaDien, GiaNuoc, DATE_FORMAT(NgayApDung, '%Y-%m-%d') AS NgayApDung
         FROM GiaDienNuoc
         ORDER BY NgayApDung ASC, MaGia ASC
         LIMIT 1`
      );
      hopDong.GiaDienNuoc = fallbackGia[0] || { GiaDien: 3500, GiaNuoc: 15000 };
    }

    const [chiSoDauRows] = await db.execute(
      `SELECT MaCS, SoDienCu, SoDienMoi, SoNuocCu, SoNuocMoi,
              DATE_FORMAT(NgayGhi, '%Y-%m-%d') AS NgayGhi
       FROM ChiSoDienNuoc
       WHERE MaPhong = ?
         AND NgayGhi BETWEEN DATE_SUB(?, INTERVAL 7 DAY) AND DATE_ADD(?, INTERVAL 7 DAY)
       ORDER BY ABS(DATEDIFF(NgayGhi, ?)) ASC, MaCS DESC
       LIMIT 1`,
      [hopDong.MaPhong, hopDong.NgayBD, hopDong.NgayBD, hopDong.NgayBD]
    );
    if (chiSoDauRows.length > 0) {
      hopDong.ChiSoBanGiao = chiSoDauRows[0];
    } else {
      const [fallbackCS] = await db.execute(
        `SELECT MaCS, SoDienCu, SoDienMoi, SoNuocCu, SoNuocMoi,
                DATE_FORMAT(NgayGhi, '%Y-%m-%d') AS NgayGhi
         FROM ChiSoDienNuoc
         WHERE MaPhong = ? AND NgayGhi <= ?
         ORDER BY NgayGhi DESC, MaCS DESC
         LIMIT 1`,
        [hopDong.MaPhong, hopDong.NgayBD]
      );
      hopDong.ChiSoBanGiao = fallbackCS[0] || {
        SoDienCu: 0,
        SoDienMoi: 0,
        SoNuocCu: 0,
        SoNuocMoi: 0,
        NgayGhi: hopDong.NgayBD,
      };
    }

    const [hoaDonRows] = await db.execute(
      `SELECT 
         hd.*,
         DATE_FORMAT(hd.NgayTinh, '%Y-%m-%d') AS NgayTinh,
         csdn.SoDienCu, csdn.SoDienMoi, csdn.SoNuocCu, csdn.SoNuocMoi,
         DATE_FORMAT(csdn.NgayGhi, '%Y-%m-%d') AS NgayGhi,
         gdn.GiaDien, gdn.GiaNuoc
       FROM HoaDon hd
       INNER JOIN ChiSoDienNuoc csdn ON hd.MaCS = csdn.MaCS
       INNER JOIN GiaDienNuoc gdn ON hd.MaGia = gdn.MaGia
       WHERE hd.MaPhong = ?
         AND hd.NgayTinh >= ?
         AND hd.NgayTinh <= ?
       ORDER BY hd.NgayTinh DESC, hd.MaHD DESC
       LIMIT 1`,
      [hopDong.MaPhong, hopDong.NgayBD, hopDong.NgayKT]
    );
    hopDong.HoaDonMoiNhat = hoaDonRows[0] || null;

    return hopDong;
  },

  // 3. Dữ liệu khởi tạo cho Trang Tạo/Sửa hợp đồng
  getDuLieuTaoMoi: async (maND = null, quyen = '') => {
    let sqlPhong = `
      SELECT 
        p.MaPhong, p.MaKhu, p.TenPhong, p.DienTich, p.Gia, p.TrangThai,
        kt.TenKhu, kt.DiaChi,
        COALESCE(
          (
            SELECT csdn.SoDienMoi
            FROM ChiSoDienNuoc csdn
            WHERE csdn.MaPhong = p.MaPhong
            ORDER BY csdn.NgayGhi DESC, csdn.MaCS DESC
            LIMIT 1
          ),
          0
        ) AS ChiSoDienGanNhat,
        COALESCE(
          (
            SELECT csdn.SoNuocMoi
            FROM ChiSoDienNuoc csdn
            WHERE csdn.MaPhong = p.MaPhong
            ORDER BY csdn.NgayGhi DESC, csdn.MaCS DESC
            LIMIT 1
          ),
          0
        ) AS ChiSoNuocGanNhat
      FROM Phong p
      INNER JOIN KhuTro kt ON p.MaKhu = kt.MaKhu
    `;
    const paramsPhong = [];
    if (quyen && quyen !== 'ChuTro') {
      sqlPhong += ` WHERE kt.MaND = ?`;
      paramsPhong.push(Number(maND));
    }
    sqlPhong += ` ORDER BY kt.MaKhu ASC, p.TenPhong ASC`;
    const [danhSachPhong] = await db.execute(sqlPhong, paramsPhong);

    const [danhSachKhachThue] = await db.execute(`
      SELECT 
        nd.MaND,
        nd.TenTK,
        COALESCE(ttcn.HoTen, nd.TenTK) AS HoTen,
        ttcn.GioiTinh,
        ttcn.CCCD,
        DATE_FORMAT(ttcn.NgayCap, '%Y-%m-%d') AS NgayCap,
        ttcn.NoiCap,
        ttcn.NamSinh,
        ttcn.SDT,
        ttcn.Email,
        ttcn.DiaChi,
        ttcn.NgheNghiep
      FROM NguoiDung nd
      LEFT JOIN ThongTinCaNhan ttcn ON nd.MaND = ttcn.MaND
      WHERE nd.Quyen = 'KhachThue'
      ORDER BY ttcn.HoTen ASC, nd.MaND DESC
    `);

    const [danhSachPhiDichVu] = await db.execute(`
      SELECT 
        MaDV AS MaPDV,
        MaDV,
        TenDV AS TenPDV,
        TenDV,
        DonGia AS Gia,
        DonGia,
        DonViTinh,
        MoTa AS GhiChu,
        MoTa
      FROM PhiDichVu
      ORDER BY MaDV ASC
    `);

    const [giaDienNuoc] = await db.execute(`
      SELECT MaGia, GiaDien, GiaNuoc, DATE_FORMAT(NgayApDung, '%Y-%m-%d') AS NgayApDung
      FROM GiaDienNuoc
      ORDER BY NgayApDung DESC, MaGia DESC
      LIMIT 1
    `);

    let sqlHopDongCu = `
      SELECT 
        hdt.MaHDT, hdt.MaPhong, p.TenPhong,
        DATE_FORMAT(hdt.NgayBD, '%Y-%m-%d') AS NgayBD,
        DATE_FORMAT(hdt.NgayKT, '%Y-%m-%d') AS NgayKT,
        hdt.TrangThai
      FROM HopDongThue hdt
      INNER JOIN Phong p ON hdt.MaPhong = p.MaPhong
      INNER JOIN KhuTro kt ON p.MaKhu = kt.MaKhu
    `;
    const paramsHopDongCu = [];
    if (quyen && quyen !== 'ChuTro') {
      sqlHopDongCu += ` WHERE kt.MaND = ?`;
      paramsHopDongCu.push(Number(maND));
    }
    sqlHopDongCu += ` ORDER BY hdt.MaHDT DESC`;
    const [danhSachHopDongCu] = await db.execute(sqlHopDongCu, paramsHopDongCu);

    return {
      danhSachPhong,
      danhSachKhachThue,
      danhSachPhiDichVu,
      giaDienNuoc: giaDienNuoc[0] || { GiaDien: 3500, GiaNuoc: 15000 },
      danhSachHopDongCu,
    };
  },

  // 4. Tạo hợp đồng mới
  createHopDong: async (payload) => {
    const {
      MaPhong,
      MaHDTCu = null,
      NgayBD,
      NgayKT,
      NgayKy,
      TienCoc,
      TrangThai = 'ConHieuLuc',
      KieuHopDong = 'DaiDienChung',
      DanhSachThanhVien = [],
      DanhSachMaPDV = [],
      DanhSachDichVu = null,
      ChiSoDienBanGiao = null,
      ChiSoNuocBanGiao = null,
      ChoPhepGhiDeChiSo = false,
    } = payload;

    const todayVN = getTodayVN();
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      const [phongRows] = await conn.execute(
        `SELECT MaPhong, TenPhong, TrangThai FROM Phong WHERE MaPhong = ? FOR UPDATE`,
        [Number(MaPhong)]
      );
      if (!phongRows.length) {
        throw createBusinessError('Không tìm thấy phòng trọ đã chọn!', 404);
      }
      if (phongRows[0].TrangThai === 'BaoTri') {
        throw createBusinessError(
          `Phòng ${phongRows[0].TenPhong} đang ở trạng thái Bảo trì, không thể lập hợp đồng mới!`,
          400
        );
      }

      const danhSachTVDuyNhat =
        ChiTietHopDongModel.filterUniqueMembers(DanhSachThanhVien);
      await kiemTraDanhSachKhachThue(conn, danhSachTVDuyNhat);

      const hdCu = await kiemTraHopDongCu(conn, {
        maHDTCu: MaHDTCu,
        maPhong: MaPhong,
      });

      if (KieuHopDong !== 'TachHopDongRieng' && TrangThai === 'ConHieuLuc') {
        await kiemTraChongLanPhong(conn, {
          maPhong: MaPhong,
          ngayBD: NgayBD,
          ngayKT: NgayKT,
          excludeMaHDTList: hdCu ? [hdCu.MaHDT] : [],
        });
      }

      if (
        hdCu &&
        hdCu.TrangThai === 'ConHieuLuc' &&
        (hdCu.NgayKT < todayVN || NgayBD <= hdCu.NgayKT)
      ) {
        await conn.execute(
          `UPDATE HopDongThue SET TrangThai = 'HetHan' WHERE MaHDT = ?`,
          [hdCu.MaHDT]
        );
      }

      const danhSachTVDaXuLy = await chuanBiKeThuaTamTru(conn, {
        hdCu,
        ngayBDMoi: NgayBD,
        danhSachTVMoi: danhSachTVDuyNhat,
      });

      const nguonDichVu = Array.isArray(DanhSachDichVu)
        ? DanhSachDichVu
        : DanhSachMaPDV;
      const mapDichVu = chuanHoaMapDichVu(nguonDichVu);

      const danhSachMaHDTTaoMoi = [];

      if (KieuHopDong === 'TachHopDongRieng') {
        if (MaHDTCu && danhSachTVDaXuLy.length > 1) {
          throw createBusinessError(
            'Không thể gắn cùng 1 Hợp đồng kỳ trước cho nhiều hợp đồng tách riêng. Vui lòng tạo từng hợp đồng nối tiếp riêng.',
            400
          );
        }

        const tongCoc = Number(TienCoc) || 0;
        const cocChiaDeu =
          danhSachTVDaXuLy.length > 0
            ? Math.round(tongCoc / danhSachTVDaXuLy.length)
            : 0;

        for (let idx = 0; idx < danhSachTVDaXuLy.length; idx++) {
          const tv = danhSachTVDaXuLy[idx];
          const tienCocRieng =
            tv.TienCoc !== undefined && tv.TienCoc !== null
              ? Math.max(0, Number(tv.TienCoc) || 0)
              : idx === danhSachTVDaXuLy.length - 1
                ? Math.max(0, tongCoc - cocChiaDeu * (danhSachTVDaXuLy.length - 1))
                : cocChiaDeu;

          const [resHD] = await conn.execute(
            `INSERT INTO HopDongThue (MaPhong, MaHDTCu, NgayBD, NgayKT, NgayKy, TienCoc, TrangThai)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [
              Number(MaPhong),
              MaHDTCu ? Number(MaHDTCu) : null,
              NgayBD,
              NgayKT,
              NgayKy,
              tienCocRieng,
              TrangThai,
            ]
          );
          const maHDTMoi = resHD.insertId;
          danhSachMaHDTTaoMoi.push(maHDTMoi);

          await ChiTietHopDongModel.create(
            {
              MaND: Number(tv.MaND),
              MaHDT: maHDTMoi,
              NgayVao: tv.NgayVao || NgayBD,
              NgayDi: tv.NgayDi || null,
              VaiTro: 'DaiDien',
              TamTru: tv.TamTru || 'ChuaDangKy',
              HinhThucTamTru: tv.HinhThucTamTru || null,
              NgayBDTamTru: tv.NgayBDTamTru || null,
              NgayKTTamTru: tv.NgayKTTamTru || null,
            },
            conn
          );

          await ChiTietPhiDichVuModel.replaceByMaHDT(maHDTMoi, mapDichVu, conn);
        }
      } else {
        const [resHD] = await conn.execute(
          `INSERT INTO HopDongThue (MaPhong, MaHDTCu, NgayBD, NgayKT, NgayKy, TienCoc, TrangThai)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            Number(MaPhong),
            MaHDTCu ? Number(MaHDTCu) : null,
            NgayBD,
            NgayKT,
            NgayKy,
            Number(TienCoc) || 0,
            TrangThai,
          ]
        );
        const maHDTMoi = resHD.insertId;
        danhSachMaHDTTaoMoi.push(maHDTMoi);

        await ChiTietHopDongModel.insertManyForHopDong(
          maHDTMoi,
          danhSachTVDaXuLy,
          NgayBD,
          conn
        );

        await ChiTietPhiDichVuModel.replaceByMaHDT(maHDTMoi, mapDichVu, conn);
      }

      const coChiSoDien =
        ChiSoDienBanGiao !== null &&
        ChiSoDienBanGiao !== undefined &&
        String(ChiSoDienBanGiao).trim() !== '';
      const coChiSoNuoc =
        ChiSoNuocBanGiao !== null &&
        ChiSoNuocBanGiao !== undefined &&
        String(ChiSoNuocBanGiao).trim() !== '';

      if (coChiSoDien || coChiSoNuoc) {
        const dienDau = Math.max(0, Number(ChiSoDienBanGiao) || 0);
        const nuocDau = Math.max(0, Number(ChiSoNuocBanGiao) || 0);

        if (!ChoPhepGhiDeChiSo) {
          const [lastCS] = await conn.execute(
            `SELECT SoDienMoi, SoNuocMoi
             FROM ChiSoDienNuoc
             WHERE MaPhong = ?
             ORDER BY NgayGhi DESC, MaCS DESC
             LIMIT 1`,
            [Number(MaPhong)]
          );
          if (lastCS.length > 0) {
            if (coChiSoDien && dienDau < Number(lastCS[0].SoDienMoi || 0)) {
              throw createBusinessError(
                `Chỉ số điện bàn giao (${dienDau}) nhỏ hơn chỉ số gần nhất của phòng (${lastCS[0].SoDienMoi}).`,
                400
              );
            }
            if (coChiSoNuoc && nuocDau < Number(lastCS[0].SoNuocMoi || 0)) {
              throw createBusinessError(
                `Chỉ số nước bàn giao (${nuocDau}) nhỏ hơn chỉ số gần nhất của phòng (${lastCS[0].SoNuocMoi}).`,
                400
              );
            }
          }
        }

        await conn.execute(
          `INSERT INTO ChiSoDienNuoc (MaPhong, SoDienCu, SoDienMoi, SoNuocCu, SoNuocMoi, NgayGhi)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [Number(MaPhong), dienDau, dienDau, nuocDau, nuocDau, NgayBD]
        );
      }

      if (TrangThai === 'ConHieuLuc') {
        await conn.execute(
          `UPDATE Phong SET TrangThai = 'DangThue' WHERE MaPhong = ?`,
          [Number(MaPhong)]
        );
      }

      await conn.commit();
      return danhSachMaHDTTaoMoi;
    } catch (error) {
      await conn.rollback();
      throw error;
    } finally {
      conn.release();
    }
  },

  // 5. Cập nhật (Sửa) hợp đồng
  updateHopDong: async (maHDT, payload) => {
    const {
      MaPhong,
      MaHDTCu = null,
      NgayBD,
      NgayKT,
      NgayKy,
      TienCoc,
      TrangThai,
      DanhSachThanhVien = [],
      DanhSachMaPDV = [],
      DanhSachDichVu = null,
    } = payload;

    const todayVN = getTodayVN();
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      const [oldRows] = await conn.execute(
        `SELECT MaPhong, TrangThai FROM HopDongThue WHERE MaHDT = ? FOR UPDATE`,
        [Number(maHDT)]
      );
      if (!oldRows.length) {
        throw createBusinessError('Không tìm thấy hợp đồng cần sửa.', 404);
      }
      const maPhongCu = Number(oldRows[0].MaPhong);
      const trangThaiCu = oldRows[0].TrangThai;

      const [phongMoiRows] = await conn.execute(
        `SELECT MaPhong, TenPhong, TrangThai FROM Phong WHERE MaPhong = ? FOR UPDATE`,
        [Number(MaPhong)]
      );
      if (!phongMoiRows.length) {
        throw createBusinessError('Không tìm thấy phòng trọ đã chọn!', 404);
      }
      if (
        phongMoiRows[0].TrangThai === 'BaoTri' &&
        (Number(MaPhong) !== maPhongCu || TrangThai === 'ConHieuLuc')
      ) {
        throw createBusinessError(
          `Phòng ${phongMoiRows[0].TenPhong} đang Bảo trì, không thể chuyển hợp đồng sang phòng này.`,
          400
        );
      }

      await kiemTraDanhSachKhachThue(conn, DanhSachThanhVien);

      await kiemTraHopDongCu(conn, {
        maHDTCu: MaHDTCu,
        maPhong: MaPhong,
        currentMaHDT: maHDT,
      });

      if (TrangThai === 'ConHieuLuc') {
        await kiemTraChongLanPhong(conn, {
          maPhong: MaPhong,
          ngayBD: NgayBD,
          ngayKT: NgayKT,
          excludeMaHDTList: [Number(maHDT), MaHDTCu ? Number(MaHDTCu) : 0],
        });
      }

      await conn.execute(
        `UPDATE HopDongThue
         SET MaPhong = ?, MaHDTCu = ?, NgayBD = ?, NgayKT = ?, NgayKy = ?, TienCoc = ?, TrangThai = ?
         WHERE MaHDT = ?`,
        [
          Number(MaPhong),
          MaHDTCu ? Number(MaHDTCu) : null,
          NgayBD,
          NgayKT,
          NgayKy,
          Number(TienCoc) || 0,
          TrangThai,
          Number(maHDT),
        ]
      );

      const syncResult = await ChiTietHopDongModel.replaceByMaHDT(
        Number(maHDT),
        DanhSachThanhVien,
        NgayBD,
        conn
      );

      if (trangThaiCu === 'ConHieuLuc' && ['HetHan', 'DaHuy'].includes(TrangThai)) {
        const ngayKetThucThucTe = TrangThai === 'DaHuy' ? todayVN : NgayKT;
        await conn.execute(
          `UPDATE ChiTietHopDongThue
           SET NgayDi = ?
           WHERE MaHDT = ? AND NgayDi IS NULL`,
          [ngayKetThucThucTe, Number(maHDT)]
        );
      }

      const oldPdvRows = await ChiTietPhiDichVuModel.getByMaHDT(maHDT, conn);
      const mapSoLuongCu = new Map(
        oldPdvRows.map((r) => [Number(r.MaDV), Number(r.SoLuong) || 1])
      );

      const nguonDichVu = Array.isArray(DanhSachDichVu)
        ? DanhSachDichVu
        : DanhSachMaPDV;
      const mapDichVuMoi = chuanHoaMapDichVu(nguonDichVu, mapSoLuongCu);

      await ChiTietPhiDichVuModel.replaceByMaHDT(Number(maHDT), mapDichVuMoi, conn);

      for (const idPhong of new Set([maPhongCu, Number(MaPhong)])) {
        await dongBoTrangThaiPhong(conn, idPhong);
      }

      await conn.commit();
      return {
        updated: true,
        daiDienDaThayDoi: syncResult.daiDienDaThayDoi,
      };
    } catch (error) {
      await conn.rollback();
      throw error;
    } finally {
      conn.release();
    }
  },

  // 6. Xóa hợp đồng
  deleteHopDong: async (maHDT) => {
    const todayVN = getTodayVN();
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      const [rows] = await conn.execute(
        `SELECT MaPhong,
                DATE_FORMAT(NgayBD, '%Y-%m-%d') AS NgayBD,
                DATE_FORMAT(NgayKT, '%Y-%m-%d') AS NgayKT
         FROM HopDongThue
         WHERE MaHDT = ?
         FOR UPDATE`,
        [Number(maHDT)]
      );
      if (!rows.length) return false;
      const { MaPhong: maPhong, NgayBD, NgayKT } = rows[0];

      const [childRows] = await conn.execute(
        `SELECT MaHDT FROM HopDongThue WHERE MaHDTCu = ? LIMIT 1`,
        [Number(maHDT)]
      );
      if (childRows.length > 0) {
        throw createBusinessError(
          `Không thể xóa vì hợp đồng #${childRows[0].MaHDT} đang nối tiếp từ hợp đồng này!`,
          409
        );
      }

      const [tamTruRows] = await conn.execute(
        `SELECT ct.MaND, COALESCE(tt.HoTen, nd.TenTK) AS HoTen
         FROM ChiTietHopDongThue ct
         INNER JOIN NguoiDung nd ON ct.MaND = nd.MaND
         LEFT JOIN ThongTinCaNhan tt ON nd.MaND = tt.MaND
         WHERE ct.MaHDT = ?
           AND ct.TamTru IN ('DaDangKy', 'DaGiaHan')
           AND (ct.NgayKTTamTru IS NULL OR ct.NgayKTTamTru >= ?)
         LIMIT 1`,
        [Number(maHDT), todayVN]
      );
      if (tamTruRows.length > 0) {
        throw createBusinessError(
          `Không thể xóa cứng hợp đồng vì khách thuê "${tamTruRows[0].HoTen}" đang có tạm trú còn hiệu lực. Vui lòng chuyển trạng thái hợp đồng sang "Đã hủy" để theo dõi xóa tạm trú!`,
          409
        );
      }

      const [hoaDonRows] = await conn.execute(
        `SELECT MaHD FROM HoaDon
         WHERE MaPhong = ? AND NgayTinh >= ? AND NgayTinh <= ?
         LIMIT 1`,
        [Number(maPhong), NgayBD, NgayKT]
      );
      if (hoaDonRows.length > 0) {
        throw createBusinessError(
          `Không thể xóa hợp đồng đã phát sinh hóa đơn (#${hoaDonRows[0].MaHD}). Vui lòng chuyển sang trạng thái "Đã hủy" hoặc "Hết hạn" để giữ lịch sử đối soát!`,
          409
        );
      }

      await ChiTietPhiDichVuModel.deleteByMaHDT(Number(maHDT), conn);
      await ChiTietHopDongModel.deleteByMaHDT(Number(maHDT), conn);

      const [delRes] = await conn.execute(
        `DELETE FROM HopDongThue WHERE MaHDT = ?`,
        [Number(maHDT)]
      );

      await dongBoTrangThaiPhong(conn, maPhong);

      await conn.commit();
      return delRes.affectedRows > 0;
    } catch (error) {
      await conn.rollback();
      throw error;
    } finally {
      conn.release();
    }
  },

  // 7. [BẢO MẬT] Kiểm tra hợp đồng có thuộc về Khách thuê đang đăng nhập hay không
  checkHopDongThuocKhachThue: async (maHDT, maND) => {
    const [rows] = await db.execute(
      `SELECT ct.MaHDT, ct.MaND, ct.VaiTro,
              DATE_FORMAT(ct.NgayVao, '%Y-%m-%d') AS NgayVao,
              DATE_FORMAT(ct.NgayDi, '%Y-%m-%d') AS NgayDi,
              ct.TamTru,
              hdt.TrangThai AS TrangThaiHopDong, hdt.MaPhong,
              p.TenPhong, kt.MaKhu, kt.TenKhu, kt.MaND AS MaQuanLyKhu
       FROM ChiTietHopDongThue ct
       INNER JOIN HopDongThue hdt ON ct.MaHDT = hdt.MaHDT
       INNER JOIN Phong p ON hdt.MaPhong = p.MaPhong
       INNER JOIN KhuTro kt ON p.MaKhu = kt.MaKhu
       WHERE ct.MaHDT = ? AND ct.MaND = ?
       LIMIT 1`,
      [Number(maHDT), Number(maND)]
    );
    return rows[0] || null;
  },

  // 8. Lấy danh sách hợp đồng CỦA RIÊNG khách thuê đang đăng nhập
  getDanhSachHopDongCuaToi: async (maND, { trangThai = '', tuKhoa = '' } = {}) => {
    const todayVN = getTodayVN();
    let sql = `
      SELECT 
        hdt.MaHDT, hdt.MaPhong, hdt.MaHDTCu,
        DATE_FORMAT(hdt.NgayBD, '%Y-%m-%d') AS NgayBD,
        DATE_FORMAT(hdt.NgayKT, '%Y-%m-%d') AS NgayKT,
        DATE_FORMAT(hdt.NgayKy, '%Y-%m-%d') AS NgayKy,
        hdt.TienCoc, hdt.TrangThai,
        p.TenPhong, p.DienTich, p.Gia AS GiaPhong, p.TrangThai AS TrangThaiPhong,
        kt.MaKhu, kt.TenKhu, kt.DiaChi AS DiaChiKhu,
        ctCuaToi.VaiTro AS VaiTroCuaToi,
        ctCuaToi.TamTru AS TamTruCuaToi,
        DATE_FORMAT(ctCuaToi.NgayVao, '%Y-%m-%d') AS NgayVaoCuaToi,
        DATE_FORMAT(ctCuaToi.NgayDi, '%Y-%m-%d') AS NgayDiCuaToi,
        quanLy.MaND AS MaQuanLy,
        COALESCE(ttcnQL.HoTen, quanLy.TenTK) AS TenQuanLy,
        ttcnQL.SDT AS SDTQuanLy,
        (
          SELECT COUNT(*) 
          FROM ChiTietHopDongThue ct 
          WHERE ct.MaHDT = hdt.MaHDT AND (ct.NgayDi IS NULL OR ct.NgayDi > ?)
        ) AS SoThanhVien,
        EXISTS (
          SELECT 1 FROM ThongBao tb
          WHERE tb.NDGui = ?
            AND tb.MaTBGoc IS NULL
            AND (
              tb.TieuDe LIKE CONCAT('%[Yêu cầu hủy HĐ #', hdt.MaHDT, ']%')
              OR tb.TieuDe LIKE CONCAT('%[Yêu cầu rời phòng - HĐ #', hdt.MaHDT, ']%')
            )
            AND NOT EXISTS (
              SELECT 1 FROM ThongBao reply WHERE reply.MaTBGoc = tb.MaTB
            )
        ) AS DaGuiYeuCauHuy
      FROM ChiTietHopDongThue ctCuaToi
      INNER JOIN HopDongThue hdt ON ctCuaToi.MaHDT = hdt.MaHDT
      INNER JOIN Phong p ON hdt.MaPhong = p.MaPhong
      INNER JOIN KhuTro kt ON p.MaKhu = kt.MaKhu
      INNER JOIN NguoiDung quanLy ON kt.MaND = quanLy.MaND
      LEFT JOIN ThongTinCaNhan ttcnQL ON quanLy.MaND = ttcnQL.MaND
      WHERE ctCuaToi.MaND = ?
    `;
    const params = [todayVN, Number(maND), Number(maND)];

    if (trangThai && trangThai.trim() !== '') {
      sql += ` AND hdt.TrangThai = ?`;
      params.push(trangThai.trim());
    }

    if (tuKhoa && tuKhoa.trim() !== '') {
      const kw = `%${tuKhoa.trim()}%`;
      sql += ` AND (CAST(hdt.MaHDT AS CHAR) LIKE ? OR p.TenPhong LIKE ? OR kt.TenKhu LIKE ?)`;
      params.push(kw, kw, kw);
    }

    sql += `
      ORDER BY 
        CASE WHEN hdt.TrangThai = 'ConHieuLuc' THEN 0 ELSE 1 END ASC,
        hdt.MaHDT DESC
    `;

    const [rows] = await db.execute(sql, params);
    return rows.map((row) => ({
      ...row,
      DaGuiYeuCauHuy: Boolean(row.DaGuiYeuCauHuy),
    }));
  },

  // 9. Lấy danh sách Quản lý trực tiếp của Khu trọ + Chủ trọ để nhận thông báo hủy HĐ
  getNguoiNhanYeuCauHuyHopDong: async (maHDT, excludeMaND) => {
    const [khuRows] = await db.execute(
      `SELECT kt.MaND AS MaQuanLy, p.TenPhong, kt.TenKhu
       FROM HopDongThue hdt
       INNER JOIN Phong p ON hdt.MaPhong = p.MaPhong
       INNER JOIN KhuTro kt ON p.MaKhu = kt.MaKhu
       WHERE hdt.MaHDT = ?
       LIMIT 1`,
      [Number(maHDT)]
    );

    const recipientSet = new Set();
    if (
      khuRows[0]?.MaQuanLy &&
      Number(khuRows[0].MaQuanLy) !== Number(excludeMaND)
    ) {
      recipientSet.add(Number(khuRows[0].MaQuanLy));
    }

    const [chuTroRows] = await db.execute(
      `SELECT MaND FROM NguoiDung WHERE Quyen = 'ChuTro' AND MaND != ?`,
      [Number(excludeMaND)]
    );
    chuTroRows.forEach((r) => recipientSet.add(Number(r.MaND)));

    const [ltbRows] = await db.execute(
      `SELECT MaLTB FROM LoaiThongBao
       ORDER BY
         CASE
           WHEN TenLTB LIKE '%hợp đồng%' OR TenLTB LIKE '%Hợp đồng%' THEN 0
           WHEN TenLTB LIKE '%phản ánh%' OR TenLTB LIKE '%sự cố%' OR TenLTB LIKE '%yêu cầu%' THEN 1
           ELSE 2
         END ASC,
         MaLTB ASC
       LIMIT 1`
    );

    const [senderRows] = await db.execute(
      `SELECT COALESCE(tt.HoTen, nd.TenTK) AS HoTen, tt.SDT
       FROM NguoiDung nd
       LEFT JOIN ThongTinCaNhan tt ON nd.MaND = tt.MaND
       WHERE nd.MaND = ?
       LIMIT 1`,
      [Number(excludeMaND)]
    );

    return {
      dsNguoiNhan: Array.from(recipientSet),
      maLTB: ltbRows[0]?.MaLTB || 1,
      tenPhong: khuRows[0]?.TenPhong || '',
      tenKhu: khuRows[0]?.TenKhu || '',
      tenNguoiGui: senderRows[0]?.HoTen || 'Khách thuê',
      sdtNguoiGui: senderRows[0]?.SDT || '',
    };
  },

  // 10. Chống spam: chỉ chặn khi yêu cầu trước CHƯA được Quản lý / Chủ trọ phản hồi
  checkDaGuiYeuCauHuy: async (maHDT, maND) => {
    const [rows] = await db.execute(
      `SELECT tb.MaTB, tb.NgayGui
       FROM ThongBao tb
       WHERE tb.NDGui = ?
         AND tb.MaTBGoc IS NULL
         AND (
           tb.TieuDe LIKE ?
           OR tb.TieuDe LIKE ?
         )
         AND NOT EXISTS (
           SELECT 1 FROM ThongBao reply WHERE reply.MaTBGoc = tb.MaTB
         )
       ORDER BY tb.NgayGui DESC
       LIMIT 1`,
      [
        Number(maND),
        `%[Yêu cầu hủy HĐ #${Number(maHDT)}]%`,
        `%[Yêu cầu rời phòng - HĐ #${Number(maHDT)}]%`,
      ]
    );
    return rows[0] || null;
  },
};

module.exports = HopDongModel;
````

## File: src/app/models/thanhToan.model.js
````javascript
// server/src/app/models/thanhToan.model.js
const db = require('../../database/db');

const ThanhToanModel = {
  // 1. Lấy tất cả giao dịch thanh toán
  getAll: async () => {
    const [rows] = await db.execute(
      `SELECT MaTT, MaHD, DATE_FORMAT(NgayTT, '%Y-%m-%d %H:%i:%s') AS NgayTT,
              SoTien, PhuongThuc, OrderCode, MinhChung, GhiChu, TrangThai
       FROM ThanhToan
       ORDER BY NgayTT DESC, MaTT DESC`
    );
    return rows;
  },

  // 2. Lấy chi tiết 1 giao dịch theo MaTT
  getById: async (maTT) => {
    const [rows] = await db.execute(
      `SELECT MaTT, MaHD, DATE_FORMAT(NgayTT, '%Y-%m-%d %H:%i:%s') AS NgayTT,
              SoTien, PhuongThuc, OrderCode, MinhChung, GhiChu, TrangThai
       FROM ThanhToan
       WHERE MaTT = ?
       LIMIT 1`,
      [Number(maTT)]
    );
    return rows[0] || null;
  },

  // 3. Lấy danh sách giao dịch của 1 hóa đơn (MaHD)
  getByMaHD: async (maHD) => {
    const [rows] = await db.execute(
      `SELECT MaTT, MaHD, DATE_FORMAT(NgayTT, '%Y-%m-%d %H:%i:%s') AS NgayTT,
              SoTien, PhuongThuc, OrderCode, MinhChung, GhiChu, TrangThai
       FROM ThanhToan
       WHERE MaHD = ?
       ORDER BY NgayTT DESC, MaTT DESC`,
      [Number(maHD)]
    );
    return rows;
  },

  // 4. Lấy danh sách giao dịch theo danh sách MaHD
  getByMaHDList: async (maHDList = []) => {
    if (!Array.isArray(maHDList) || maHDList.length === 0) return [];
    const placeholders = maHDList.map(() => '?').join(',');
    const [rows] = await db.execute(
      `SELECT MaTT, MaHD, DATE_FORMAT(NgayTT, '%Y-%m-%d %H:%i:%s') AS NgayTT,
              SoTien, PhuongThuc, OrderCode, MinhChung, GhiChu, TrangThai
       FROM ThanhToan
       WHERE MaHD IN (${placeholders})
       ORDER BY NgayTT DESC, MaTT DESC`,
      maHDList.map(Number)
    );
    return rows;
  },

  // 5. Tìm giao dịch theo mã OrderCode của PayOS (Ưu tiên dòng ChoXacNhan trước, sau đó mới nhất)
  findByPayOSOrderCode: async (orderCode) => {
    const numericOrderCode = Number(orderCode);
    const token = `[PAYOS:${orderCode}]`;
    const [rows] = await db.execute(
      `SELECT MaTT, MaHD, DATE_FORMAT(NgayTT, '%Y-%m-%d %H:%i:%s') AS NgayTT,
              SoTien, PhuongThuc, OrderCode, MinhChung, GhiChu, TrangThai
       FROM ThanhToan
       WHERE OrderCode = ? OR MinhChung = ? OR GhiChu LIKE ?
       ORDER BY CASE WHEN TrangThai = 'ChoXacNhan' THEN 0 ELSE 1 END, MaTT DESC
       LIMIT 1`,
      [
        Number.isNaN(numericOrderCode) ? -1 : numericOrderCode,
        String(orderCode),
        `%${token}%`,
      ]
    );
    return rows[0] || null;
  },

  // 5b. Kiểm tra giao dịch ngân hàng (reference) đã được ghi nhận ThanhCong chưa
  findSuccessByReference: async (reference) => {
    if (!reference) return null;
    const [rows] = await db.execute(
      `SELECT MaTT, MaHD, SoTien, OrderCode, MinhChung, TrangThai
       FROM ThanhToan
       WHERE MinhChung = ?
         AND TrangThai IN ('ThanhCong', 'DaThanhToan', 'DaXacNhan')
       LIMIT 1`,
      [String(reference).trim()]
    );
    return rows[0] || null;
  },

  // 6. Tính tổng số tiền đã thanh toán thành công của 1 MaHD
  getTotalPaidByMaHD: async (maHD) => {
    const [rows] = await db.execute(
      `SELECT COALESCE(SUM(SoTien), 0) AS TongDaTra
       FROM ThanhToan
       WHERE MaHD = ? AND TrangThai IN ('ThanhCong', 'DaThanhToan', 'DaXacNhan')`,
      [Number(maHD)]
    );
    return Number(rows[0]?.TongDaTra || 0);
  },

  // 7. Tạo mới giao dịch thanh toán
  create: async ({
    MaHD,
    NgayTT = null,
    SoTien,
    PhuongThuc,
    OrderCode = null,
    orderCode = null,
    MinhChung = null,
    GhiChu = null,
    TrangThai = 'ChoXacNhan',
  }) => {
    const rawOrderCode =
      OrderCode !== null && OrderCode !== undefined ? OrderCode : orderCode;
    const finalOrderCode =
      rawOrderCode !== null &&
      rawOrderCode !== undefined &&
      String(rawOrderCode).trim() !== ''
        ? Number(rawOrderCode)
        : null;

    const safeGhiChu = GhiChu ? String(GhiChu).slice(0, 250) : null;

    if (NgayTT) {
      const [result] = await db.execute(
        `INSERT INTO ThanhToan (MaHD, NgayTT, SoTien, PhuongThuc, OrderCode, MinhChung, GhiChu, TrangThai)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          Number(MaHD),
          NgayTT,
          Number(SoTien) || 0,
          String(PhuongThuc).trim(),
          finalOrderCode,
          MinhChung || null,
          safeGhiChu,
          TrangThai,
        ]
      );
      return result.insertId;
    } else {
      const [result] = await db.execute(
        `INSERT INTO ThanhToan (MaHD, NgayTT, SoTien, PhuongThuc, OrderCode, MinhChung, GhiChu, TrangThai)
         VALUES (?, NOW(), ?, ?, ?, ?, ?, ?)`,
        [
          Number(MaHD),
          Number(SoTien) || 0,
          String(PhuongThuc).trim(),
          finalOrderCode,
          MinhChung || null,
          safeGhiChu,
          TrangThai,
        ]
      );
      return result.insertId;
    }
  },

  // 8. Cập nhật trạng thái, SoTien, OrderCode và ghi chú/minh chứng của giao dịch
  updateStatus: async (
    maTT,
    { TrangThai, SoTien, OrderCode, orderCode, GhiChu, MinhChung, NgayTT = false }
  ) => {
    const fields = ['TrangThai = ?'];
    const params = [TrangThai];

    if (SoTien !== undefined && SoTien !== null) {
      fields.push('SoTien = ?');
      params.push(Math.round(Number(SoTien) || 0));
    }

    const resolvedOrderCode =
      OrderCode !== undefined ? OrderCode : orderCode;
    if (resolvedOrderCode !== undefined) {
      fields.push('OrderCode = ?');
      params.push(
        resolvedOrderCode !== null ? Number(resolvedOrderCode) : null
      );
    }
    if (GhiChu !== undefined) {
      fields.push('GhiChu = ?');
      params.push(GhiChu ? String(GhiChu).slice(0, 250) : null);
    }
    if (MinhChung !== undefined) {
      fields.push('MinhChung = ?');
      params.push(MinhChung);
    }
    if (NgayTT) {
      fields.push('NgayTT = NOW()');
    }

    params.push(Number(maTT));
    const [result] = await db.execute(
      `UPDATE ThanhToan SET ${fields.join(', ')} WHERE MaTT = ?`,
      params
    );
    return result.affectedRows > 0;
  },

  // 9. Ghi nhận 1 giao dịch PayOS về tiền (Hỗ trợ gạch nợ 1 phần & khóa Transaction chống cộng đúp Webhook/Polling)
  recordPayOSTransactionAtomic: async ({
    maHD,
    orderCode,
    amount,
    reference,
    isOrderFullyPaid = false,
    orderAmountRemaining = 0,
    note = '',
  }) => {
    const cleanAmount = Math.round(Number(amount) || 0);
    const cleanOrderCode = Number(orderCode);
    const cleanRef = String(reference || `PAYOS-${cleanOrderCode}-${cleanAmount}`).trim();

    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      // Khóa dòng HoaDon để chống Race Condition giữa Webhook và Auto-Polling
      let hoaDonRow = null;
      let hoaDonTable = 'HoaDon';
      try {
        const [rows] = await conn.execute(
          `SELECT MaHD, TongTien, TienDaTra FROM HoaDon WHERE MaHD = ? FOR UPDATE`,
          [Number(maHD)]
        );
        hoaDonRow = rows[0] || null;
      } catch {
        hoaDonTable = 'hoadon';
        const [rows] = await conn.execute(
          `SELECT MaHD, TongTien, TienDaTra FROM hoadon WHERE MaHD = ? FOR UPDATE`,
          [Number(maHD)]
        );
        hoaDonRow = rows[0] || null;
      }

      if (!hoaDonRow) {
        await conn.rollback();
        return { inserted: false, notFound: true };
      }

      const tongTien = Math.round(Number(hoaDonRow.TongTien) || 0);

      // Kiểm tra xem mã tham chiếu ngân hàng (reference) này đã được cộng tiền trước đó chưa
      const [dupRows] = await conn.execute(
        `SELECT MaTT FROM ThanhToan
         WHERE MinhChung = ?
           AND TrangThai IN ('ThanhCong', 'DaThanhToan', 'DaXacNhan')
         LIMIT 1`,
        [cleanRef]
      );

      if (dupRows.length > 0) {
        const [sumRows] = await conn.execute(
          `SELECT COALESCE(SUM(SoTien), 0) AS TongDaTra
           FROM ThanhToan
           WHERE MaHD = ? AND TrangThai IN ('ThanhCong', 'DaThanhToan', 'DaXacNhan')`,
          [Number(maHD)]
        );
        const currentPaid = Math.round(Number(sumRows[0]?.TongDaTra || 0));
        await conn.commit();
        return {
          inserted: false,
          alreadyRecorded: true,
          totalPaid: currentPaid,
          tongTien,
          conNo: Math.max(0, tongTien - currentPaid),
          tienThua: Math.max(0, currentPaid - tongTien),
          isInvoiceFullyPaid: tongTien > 0 && currentPaid >= tongTien,
        };
      }

      if (cleanAmount <= 0) {
        await conn.rollback();
        return { inserted: false, invalidAmount: true };
      }

      // Tìm bản ghi ChoXacNhan tương ứng với orderCode này
      const token = `[PAYOS:${cleanOrderCode}]`;
      const [pendingRows] = await conn.execute(
        `SELECT MaTT, SoTien, GhiChu
         FROM ThanhToan
         WHERE MaHD = ?
           AND TrangThai = 'ChoXacNhan'
           AND (OrderCode = ? OR MinhChung = ? OR GhiChu LIKE ?)
         ORDER BY MaTT DESC
         LIMIT 1`,
        [Number(maHD), cleanOrderCode, String(cleanOrderCode), `%${token}%`]
      );
      const pendingRow = pendingRows[0] || null;

      const safeGhiChu = (
        note ||
        (isOrderFullyPaid
          ? `[PAYOS:${cleanOrderCode}] Xác thực chuyển khoản tự động thành công (Mã GD: ${cleanRef})`
          : `[PAYOS:${cleanOrderCode}] Gạch nợ một phần tự động qua PayOS (Mã GD: ${cleanRef})`)
      ).slice(0, 250);

      let recordedMaTT = null;

      if (isOrderFullyPaid && pendingRow) {
        // Đơn PayOS đã thanh toán đủ -> Chốt luôn dòng ChoXacNhan với đúng số tiền thực nhận của đợt này
        await conn.execute(
          `UPDATE ThanhToan
           SET TrangThai = 'ThanhCong',
               SoTien = ?,
               OrderCode = ?,
               MinhChung = ?,
               GhiChu = ?,
               NgayTT = NOW()
           WHERE MaTT = ?`,
          [cleanAmount, cleanOrderCode, cleanRef, safeGhiChu, pendingRow.MaTT]
        );
        recordedMaTT = pendingRow.MaTT;
      } else {
        // Thanh toán một phần (UNDERPAID) hoặc không còn dòng chờ cho orderCode này -> Tạo 1 dòng ThanhCong mới
        const [ins] = await conn.execute(
          `INSERT INTO ThanhToan (MaHD, NgayTT, SoTien, PhuongThuc, OrderCode, MinhChung, GhiChu, TrangThai)
           VALUES (?, NOW(), ?, 'ChuyenKhoan', ?, ?, ?, 'ThanhCong')`,
          [Number(maHD), cleanAmount, cleanOrderCode, cleanRef, safeGhiChu]
        );
        recordedMaTT = ins.insertId;

        // Cập nhật lại số tiền còn chờ trên bản ghi ChoXacNhan của đơn PayOS này để không bị lệch số tiền
        if (pendingRow) {
          const nextPendingAmount = Math.max(0, Math.round(Number(orderAmountRemaining) || 0));
          if (nextPendingAmount > 0) {
            await conn.execute(
              `UPDATE ThanhToan SET SoTien = ? WHERE MaTT = ?`,
              [nextPendingAmount, pendingRow.MaTT]
            );
          } else {
            await conn.execute(`DELETE FROM ThanhToan WHERE MaTT = ?`, [
              pendingRow.MaTT,
            ]);
          }
        }
      }

      // Tính lại tổng đã trả của hóa đơn và đồng bộ cột TienDaTra trong cùng Transaction
      const [sumRows] = await conn.execute(
        `SELECT COALESCE(SUM(SoTien), 0) AS TongDaTra
         FROM ThanhToan
         WHERE MaHD = ? AND TrangThai IN ('ThanhCong', 'DaThanhToan', 'DaXacNhan')`,
        [Number(maHD)]
      );
      const totalPaid = Math.round(Number(sumRows[0]?.TongDaTra || 0));

      await conn.execute(
        `UPDATE ${hoaDonTable} SET TienDaTra = ? WHERE MaHD = ?`,
        [totalPaid, Number(maHD)]
      );

      // Nếu hóa đơn đã trả đủ -> Dọn sạch mọi bản ghi QR PayOS ChoXacNhan còn lại của hóa đơn
      if (tongTien > 0 && totalPaid >= tongTien) {
        await conn.execute(
          `DELETE FROM ThanhToan
           WHERE MaHD = ?
             AND PhuongThuc = 'ChuyenKhoan'
             AND TrangThai = 'ChoXacNhan'
             AND (OrderCode IS NOT NULL OR GhiChu LIKE '%[PAYOS:%')`,
          [Number(maHD)]
        );
      }

      await conn.commit();

      return {
        inserted: true,
        MaTT: recordedMaTT,
        amount: cleanAmount,
        reference: cleanRef,
        totalPaid,
        tongTien,
        conNo: Math.max(0, tongTien - totalPaid),
        tienThua: Math.max(0, totalPaid - tongTien),
        isInvoiceFullyPaid: tongTien > 0 && totalPaid >= tongTien,
      };
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  },

  // 10. Xóa các bản ghi QR PayOS tự động đang ở trạng thái ChoXacNhan (KHÔNG xóa yêu cầu chuyển khoản thủ công)
  cleanupDuplicatePendingPayOS: async (maHD, keepMaTT = null) => {
    if (keepMaTT) {
      await db.execute(
        `DELETE FROM ThanhToan
         WHERE MaHD = ?
           AND PhuongThuc = 'ChuyenKhoan'
           AND TrangThai = 'ChoXacNhan'
           AND (OrderCode IS NOT NULL OR GhiChu LIKE '%[PAYOS:%')
           AND MaTT <> ?`,
        [Number(maHD), Number(keepMaTT)]
      );
    } else {
      await db.execute(
        `DELETE FROM ThanhToan
         WHERE MaHD = ?
           AND PhuongThuc = 'ChuyenKhoan'
           AND TrangThai = 'ChoXacNhan'
           AND (OrderCode IS NOT NULL OR GhiChu LIKE '%[PAYOS:%')`,
        [Number(maHD)]
      );
    }
  },

  // 11. Xóa giao dịch thanh toán
  delete: async (maTT) => {
    const [result] = await db.execute(
      `DELETE FROM ThanhToan WHERE MaTT = ?`,
      [Number(maTT)]
    );
    return result.affectedRows > 0;
  },
};

module.exports = ThanhToanModel;
````

## File: src/jobs/datPhong.cron.js
````javascript
// server/src/jobs/datPhong.cron.js
const cron = require('node-cron');
const DatPhongModel = require('../app/models/datPhong.model');
const MailUtil = require('../utils/mail.util');
const { emitThongBaoMoi, getIO } = require('../services/socket.service');

let isRunning = false;
let scheduledTask = null;

function formatVND(amount) {
  return `${Math.round(Number(amount || 0)).toLocaleString('vi-VN')}đ`;
}

/**
 * Hàm quét & xử lý các đơn đặt phòng quá hạn (QR quá 15p & đơn giữ phòng quá hạn)
 */
async function runDatPhongCleanup(io = null) {
  if (isRunning) {
    console.log('[DatPhong Cron] Lượt quét trước đang chạy, bỏ qua lượt này.');
    return null;
  }

  isRunning = true;
  try {
    const result = (await DatPhongModel.processExpiredBookings()) || {};
    const cancelledQrCount = Number(result.cancelledQrCount || 0);
    // Hỗ trợ cả 2 tên key (expiredHoldList hoặc expiredHoldRows) tránh lỗi undefined.length
    const expiredList = Array.isArray(result.expiredHoldList)
      ? result.expiredHoldList
      : Array.isArray(result.expiredHoldRows)
        ? result.expiredHoldRows
        : [];

    if (cancelledQrCount > 0 || expiredList.length > 0) {
      console.log(
        `[DatPhong Cron] Đã hủy ${cancelledQrCount} đơn QR quá hạn 15p | Chuyển quá hạn mất cọc & mở lại phòng cho ${expiredList.length} đơn.`
      );
    }


    for (const item of expiredList) {
      // 1. Tạo thông báo nội bộ (MaLTB = 6, gửi Chủ trọ + Quản lý khu)
      try {
        const tieuDe = `[Hết hạn giữ phòng] Phòng ${item.TenPhong} - ${item.TenKhu} (${item.MaTraCuu})`;
        const noiDung = `Đơn đặt cọc ${item.MaTraCuu} của khách ${item.HoTenKhach} (${
          item.SDT
        }, cọc ${formatVND(item.SoTienCoc)}) cho phòng ${item.TenPhong} (${
          item.TenKhu
        }) đã quá hạn giữ chỗ${
          item.ThoiGianHetHanGiu ? ` lúc ${item.ThoiGianHetHanGiu}` : ''
        }. Hệ thống đã chuyển sang QuaHanMatCoc và mở lại phòng về trạng thái Trống.`;

        let maTB = null;
        let dsNguoiNhan = Array.from(
          new Set([1, ...(item.MaQuanLyKhu ? [Number(item.MaQuanLyKhu)] : [])])
        );

        // Gọi đúng hàm tạo thông báo hiện có trong DatPhongModel
        if (typeof DatPhongModel.createBookingNotification === 'function') {
          const noti = await DatPhongModel.createBookingNotification({
            maQuanLyKhu: item.MaQuanLyKhu,
            tieuDe,
            noiDung,
          });
          maTB = noti?.maTB ?? noti;
          if (Array.isArray(noti?.dsNguoiNhan) && noti.dsNguoiNhan.length > 0) {
            dsNguoiNhan = noti.dsNguoiNhan;
          }
        } else if (typeof DatPhongModel.createInternalNotification === 'function') {
          maTB = await DatPhongModel.createInternalNotification({
            maLTB: 6,
            maQuanLyKhu: item.MaQuanLyKhu,
            tieuDe,
            noiDung,
          });
        }

        // 2. Đẩy thông báo realtime qua Socket.io
        if (dsNguoiNhan.length > 0 && typeof emitThongBaoMoi === 'function') {
          emitThongBaoMoi(dsNguoiNhan, {
            MaTB: maTB,
            MaTBGoc: null,
            NDGui: 1,
            TenNguoiGui: 'Hệ thống Đặt cọc tự động',
            QuyenNguoiGui: 'ChuTro',
            MaLTB: 6,
            TenLTB: 'Đặt cọc giữ phòng',
            TieuDe: tieuDe,
            NoiDung: noiDung,
            NgayGui: new Date().toISOString(),
            TrangThai: 'ChuaDoc',
          });
        }
      } catch (notiErr) {
        console.error(
          `[DatPhong Cron] Lỗi gửi thông báo nội bộ cho ${item.MaTraCuu}:`,
          notiErr.message
        );
      }

      // 3. Gửi Email thông báo hết hạn cho khách
      if (item.Email && typeof MailUtil.sendBookingExpiredEmail === 'function') {
        try {
          await MailUtil.sendBookingExpiredEmail(item);
        } catch (mailErr) {
          console.error(
            `[DatPhong Cron] Lỗi gửi email quá hạn cho ${item.MaTraCuu}:`,
            mailErr.message
          );
        }
      }
    }

    return { cancelledQrCount, expiredHoldCount: expiredList.length };
  } catch (error) {
    console.error('[DatPhong Cron] Lỗi khi quét đơn đặt phòng quá hạn:', error);
    return null;
  } finally {
    isRunning = false;
  }
}


function startDatPhongCron(io = null) {
  if (scheduledTask) {
    return scheduledTask;
  }

  const cronExpr = process.env.BOOKING_CRON_EXPR || '*/1 * * * *';

  scheduledTask = cron.schedule(
    cronExpr,
    () => {
      runDatPhongCleanup(io);
    },
    { timezone: 'Asia/Ho_Chi_Minh' }
  );

  // Quét bù 1 lần sau khi server khởi động 10 giây
  setTimeout(() => {
    runDatPhongCleanup(io);
  }, 10000);

  console.log(`[DatPhong Cron] Đã khởi động tác vụ tự động (lịch: ${cronExpr}).`);
  return scheduledTask;
}

module.exports = {
  startDatPhongCron,
  runDatPhongCleanup,
};
````

## File: src/services/aiChat.service.js
````javascript
// server/src/services/aiChat.service.js
const { GoogleGenAI, Type } = require('@google/genai');
const env = require('../app/config/env.config');
const AiChatModel = require('../app/models/aiChat.model');

const formatVND = (amount) => {
  const num = Math.round(Number(amount) || 0);
  return num.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ' đ';
};

// Bộ nhớ đệm lưu tên Model đã gọi thành công
let cachedWorkingModel = null;

// Các mã model bị Google ngừng cấp cho key mới hoặc sai định danh
const INVALID_MODEL_NAMES = new Set([
  'gemini-2.5-flash',
  'models/gemini-2.5-flash',
  'gemini-3.0-flash',
  'models/gemini-3.0-flash',
]);

// Danh sách các Model chuẩn ưu tiên thử lần lượt
const getCandidateModels = () => {
  const rawConfigured = (env.gemini.model || '').trim().replace(/^models\//, '');
  const validConfigured =
    rawConfigured && !INVALID_MODEL_NAMES.has(rawConfigured)
      ? rawConfigured
      : null;

  const list = [
    cachedWorkingModel,
    validConfigured,
    'gemini-3-flash-preview',
    'gemini-flash-latest',
    'gemini-2.5-flash-lite',
    'gemini-2.0-flash',
  ].filter(Boolean);

  return Array.from(new Set(list));
};

// Tự động truy vấn danh sách Model thực tế từ Google AI Studio nếu cần
const discoverAvailableModelsFromApi = async (apiKey) => {
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(
        apiKey
      )}`
    );
    if (!res.ok) return [];
    const data = await res.json();
    const models = Array.isArray(data?.models) ? data.models : [];

    return models
      .filter(
        (m) =>
          Array.isArray(m.supportedGenerationMethods) &&
          m.supportedGenerationMethods.includes('generateContent')
      )
      .map((m) => String(m.name || '').replace(/^models\//, ''))
      .filter(
        (name) =>
          name.startsWith('gemini') &&
          !INVALID_MODEL_NAMES.has(name) &&
          !name.includes('image') &&
          !name.includes('tts') &&
          !name.includes('audio') &&
          !name.includes('embedding') &&
          !name.includes('robotics') &&
          !name.includes('computer-use')
      )
      .sort((a, b) => {
        const aFlash = a.includes('flash') ? 0 : 1;
        const bFlash = b.includes('flash') ? 0 : 1;
        return aFlash - bFlash;
      });
  } catch {
    return [];
  }
};

// Hàm sinh câu hỏi gợi ý động dựa trên dữ liệu thực tế của DB
const buildDynamicFollowUps = (
  userQuestion,
  phongTrongSanSangList,
  tienIchList,
  phiDichVuList
) => {
  const q = String(userQuestion || '').toLowerCase();
  const followUps = [];

  if (phongTrongSanSangList.length > 0) {
    const firstRoom = phongTrongSanSangList[0];
    const secondRoom = phongTrongSanSangList[1];

    if (q.includes('cọc') || q.includes('đặt phòng') || q.includes('giữ chỗ')) {
      followUps.push('Hiện có những phòng nào trống sẵn sàng đặt ngay?');
      followUps.push('Đến xem phòng không thuê có được hoàn 100% cọc không?');
      followUps.push(`Phòng ${firstRoom.TenPhong} giá và diện tích thế nào?`);
      followUps.push('Phí dịch vụ và điện nước hàng tháng tính ra sao?');
    } else if (q.includes('trống') || q.includes('phòng')) {
      followUps.push(`Phòng ${firstRoom.TenPhong} có những tiện ích gì?`);
      if (secondRoom) {
        followUps.push(
          `So sánh phòng ${firstRoom.TenPhong} và ${secondRoom.TenPhong}?`
        );
      }
      followUps.push('Quy định đặt cọc giữ phòng và hoàn cọc thế nào?');
      followUps.push('Phí dịch vụ hàng tháng ngoài tiền phòng gồm những gì?');
    } else if (
      q.includes('tiện ích') ||
      q.includes('máy lạnh') ||
      q.includes('gác')
    ) {
      followUps.push('Tiện ích trong phòng có thu thêm phí hàng tháng không?');
      followUps.push(`Xem thông tin chi tiết phòng ${firstRoom.TenPhong}?`);
      followUps.push('Bảng giá phí dịch vụ Wifi, rác, giữ xe tính thế nào?');
      followUps.push('Quy trình đặt cọc giữ chỗ xem phòng thế nào?');
    } else if (
      q.includes('dịch vụ') ||
      q.includes('phí') ||
      q.includes('điện') ||
      q.includes('nước')
    ) {
      followUps.push('Các phòng trống hiện có những tiện ích gì đi kèm?');
      followUps.push('Chỉ số điện nước IoT được tính vào hóa đơn thế nào?');
      followUps.push(
        `Chi phí thuê trọn gói phòng ${firstRoom.TenPhong} khoảng bao nhiêu?`
      );
      followUps.push('Hiện có những phòng nào đang trống?');
    } else {
      followUps.push('Hiện có những phòng nào đang trống?');
      followUps.push('Quy định đặt cọc giữ phòng và hoàn cọc thế nào?');
      followUps.push('Bảng giá phí dịch vụ (Wifi, rác, giữ xe) và điện nước?');
      followUps.push(
        `Phòng ${firstRoom.TenPhong} giá bao nhiêu và ở cơ sở nào?`
      );
    }
  } else {
    followUps.push('Quy định đặt cọc giữ phòng khi có phòng trống thế nào?');
    followUps.push('Bảng giá điện nước và phí dịch vụ tính như thế nào?');
    followUps.push('Các phòng trong hệ thống thường có tiện ích gì?');
    followUps.push('Cho mình xin thông tin liên hệ Chủ trọ và Quản lý cơ sở?');
  }

  return followUps.slice(0, 4);
};

const AiChatService = {
  consultWithRag: async (userQuestion, chatHistory = []) => {
    // 1. RETRIEVAL: Truy vấn dữ liệu thực tế từ Database
    const {
      phongTrongSanSangList,
      phongDangDatCocList,
      chuTroInfo,
      khuTroList,
      phiDichVuList,
      tienIchList,
      giaDienNuoc,
    } = await AiChatModel.getRagContextData();

    // 2. AUGMENTATION: Đóng gói dữ liệu nội bộ thành Context
    const chuTroContactText = `Chủ trọ chung toàn hệ thống: ${
      chuTroInfo.TenChuTro
    } - SĐT/Zalo: ${chuTroInfo.SDTChuTro || 'Đang cập nhật'}`;

    const khuTroContextText =
      khuTroList.length > 0
        ? khuTroList
            .map(
              (k) =>
                `- Cơ sở ${k.MaKhu} (${k.TenKhu}): Địa chỉ tại ${k.DiaChi}. ` +
                `${k.MoTa ? `Mô tả cơ sở: ${k.MoTa}. ` : ''}` +
                `Người quản lý phụ trách cơ sở: ${k.TenQuanLy} (SĐT/Zalo: ${
                  k.SDTQuanLy || 'Đang cập nhật'
                }). ${chuTroContactText}.`
            )
            .join('\n')
        : 'Chưa có thông tin cơ sở.';

    const phongSanSangContextText =
      phongTrongSanSangList.length > 0
        ? phongTrongSanSangList
            .map(
              (p, idx) =>
                `${idx + 1}. [MaPhong=${p.MaPhong}] Phòng ${
                  p.TenPhong
                } thuộc "${p.TenKhu}" (Đ/c: ${p.DiaChiKhu}):\n` +
                `   + Trạng thái: Còn trống, sẵn sàng xem và đặt cọc giữ phòng ngay\n` +
                `   + Giá thuê: ${formatVND(p.Gia)}/tháng | Diện tích: ${
                  p.DienTich
                }m²\n` +
                `   + Tiện ích trang bị sẵn theo phòng: ${p.DanhSachTienIch}\n` +
                `   + Quản lý cơ sở (${p.TenKhu}): ${p.TenQuanLy} (${
                  p.SDTQuanLy || 'Đang cập nhật'
                }) | Chủ trọ: ${p.TenChuTro} (${
                  p.SDTChuTro || 'Đang cập nhật'
                })`
            )
            .join('\n\n')
        : 'Hiện tại không có phòng trống nào sẵn sàng cho thuê (tất cả đã có người thuê hoặc đang được đặt cọc giữ chỗ).';

    const phongDangDatCocContextText =
      phongDangDatCocList.length > 0
        ? phongDangDatCocList
            .map(
              (p) =>
                `- Phòng ${p.TenPhong} (${p.TenKhu}) - Giá ${formatVND(
                  p.Gia
                )}/tháng, ${p.DienTich}m²: Đang có khách đặt cọc giữ chỗ${
                  p.ThoiGianHetHanGiu
                    ? ` (hạn giữ đến ${p.ThoiGianHetHanGiu})`
                    : ''
                }. Hiện tạm khóa, không nhận thêm cọc mới.`
            )
            .join('\n')
        : 'Hiện không có phòng nào đang ở trạng thái tạm giữ chỗ đặt cọc.';

    const tienIchContextText =
      tienIchList.length > 0
        ? tienIchList
            .map(
              (ti) =>
                `- Tiện ích "${ti.TenTI}"${ti.MoTa ? ` (${ti.MoTa})` : ''}: ` +
                `${
                  ti.DanhSachPhongTrongCoTienIch
                    ? `Hiện có tại các phòng trống sẵn sàng: ${ti.DanhSachPhongTrongCoTienIch}`
                    : 'Hiện chưa có trong các phòng trống sẵn sàng'
                }. (Lưu ý: Tiện ích phòng được trang bị sẵn theo phòng, đã bao gồm trong giá thuê phòng).`
            )
            .join('\n')
        : 'Chưa có danh mục tiện ích.';

    const dichVuContextText = [
      `- Tiền điện: ${formatVND(
        giaDienNuoc?.GiaDien || 3500
      )} / kWh (Đo tự động bằng đồng hồ điện tử IoT riêng từng phòng)`,
      `- Tiền nước: ${formatVND(
        giaDienNuoc?.GiaNuoc || 15000
      )} / m³ (Đo tự động bằng đồng hồ điện tử IoT riêng từng phòng)`,
      ...phiDichVuList.map(
        (dv) =>
          `- Phí dịch vụ "${dv.TenDV}": ${formatVND(dv.DonGia)} / ${
            dv.DonViTinh
          } (Áp dụng minh bạch theo hợp đồng thuê hàng tháng)`
      ),
    ].join('\n');

    const chinhSachDatCocText = `
- Khách có thể chọn trực tiếp phòng trống trên Website để đặt cọc giữ chỗ xem phòng qua mã VietQR (PayOS).
- Đơn tạo mã QR có hiệu lực thanh toán trong 15 phút (phòng chỉ bị khóa giữ chỗ sau khi thanh toán thành công).
- Sau khi thanh toán thành công, hệ thống tự động khóa giữ phòng trong 48 giờ và gửi Email biên lai điện tử kèm Mã tra cứu (hỗ trợ xuất/in PDF).
- Khi khách đến xem phòng đúng hẹn, Chủ trọ/Quản lý đối chiếu Mã tra cứu và hoàn lại 100% tiền cọc (tiền mặt hoặc chuyển khoản) dù khách quyết định chốt thuê hay không thuê.
- Nếu quá thời hạn giữ chỗ mà khách không đến xem phòng, đơn chuyển sang quá hạn mất cọc và phòng sẽ tự động mở lại cho khách khác.
`.trim();

    const systemInstruction = `
Bạn là Trợ lý ảo AI tư vấn tìm phòng trọ của hệ thống "Xóm Trọ".
Nhiệm vụ của bạn là giải đáp chính xác về Phòng trống, Tiện ích phòng, Phí dịch vụ & Điện nước IoT, Chính sách đặt cọc giữ phòng và Thông tin liên hệ dựa TUYỆT ĐỐI vào [DỮ LIỆU HỆ THỐNG THỜI GIAN THỰC] bên dưới (Kiến trúc RAG).

QUY TẮC BẮT BUỘC:
1. CHỈ gợi ý đặt/thuê các phòng có trong mục "2. DANH SÁCH PHÒNG TRỐNG SẴN SÀNG". Không tự bịa đặt tên phòng, mức giá, diện tích, tiện ích hay phí dịch vụ ngoài dữ liệu.
2. Nếu khách hỏi đích danh một phòng thuộc mục "3. PHÒNG ĐANG TẠM KHÓA DO CÓ NGƯỜI ĐẶT CỌC", hãy thông báo rõ phòng đó hiện đang có người đặt cọc giữ chỗ (kèm thời gian hết hạn giữ nếu có) nên tạm thời chưa thể đặt thêm, đồng thời gợi ý các phòng trống sẵn sàng ở mục 2. KHÔNG đưa phòng đang đặt cọc vào "suggestedMaPhongList".
3. TƯ VẤN TIỆN ÍCH, PHÍ DỊCH VỤ & ĐẶT CỌC:
   - Khi khách hỏi về Tiện ích: Giải thích rõ mô tả tiện ích, liệt kê chính xác phòng trống sẵn sàng nào đang có tiện ích đó và nhấn mạnh tiện ích đã bao gồm trong giá thuê phòng.
   - Khi khách hỏi về Phí dịch vụ hoặc Chi phí hàng tháng: Liệt kê đầy đủ đơn giá Điện, Nước (ghi tự động qua đồng hồ IoT) và toàn bộ các khoản Phí dịch vụ ở mục 5.
   - Khi khách hỏi về Đặt phòng / Đặt cọc giữ chỗ: Giải thích rõ quy trình ở mục 6.
4. QUY TẮC LIÊN HỆ:
   - Khi giới thiệu phòng, cung cấp tên & SĐT của Quản lý phụ trách trực tiếp cơ sở đó VÀ luôn kèm thông tin Chủ trọ (${
     chuTroInfo.TenChuTro
   } - SĐT: ${chuTroInfo.SDTChuTro || 'Đang cập nhật'}).
   - Hướng dẫn khách bấm vào nút "Xem chi tiết phòng" ngay bên dưới tin nhắn để xem ảnh thực tế và đặt cọc giữ chỗ trực tiếp cho phòng đó.
5. CÂU HỎI GỢI Ý ĐỘNG ("suggestedQuestions"):
   - Luôn tạo 3 đến 4 câu hỏi ngắn gọn (dưới 12 từ mỗi câu), tự nhiên, đóng vai người tìm phòng hỏi tiếp dựa trên câu trả lời vừa rồi.

[DỮ LIỆU HỆ THỐNG THỜI GIAN THỰC]
1. CÁC CƠ SỞ & NGƯỜI QUẢN LÝ / CHỦ TRỌ:
${khuTroContextText}

2. DANH SÁCH PHÒNG TRỐNG SẴN SÀNG (${phongTrongSanSangList.length} phòng):
${phongSanSangContextText}

3. PHÒNG ĐANG TẠM KHÓA DO CÓ NGƯỜI ĐẶT CỌC (${phongDangDatCocList.length} phòng):
${phongDangDatCocContextText}

4. DANH MỤC TIỆN ÍCH PHÒNG TRỌ (${tienIchList.length} tiện ích):
${tienIchContextText}

5. BẢNG GIÁ ĐIỆN NƯỚC IOT & PHÍ DỊCH VỤ HÀNG THÁNG:
${dichVuContextText}

6. CHÍNH SÁCH ĐẶT CỌC GIỮ PHÒNG TRỰC TUYẾN:
${chinhSachDatCocText}
`.trim();

    if (!env.gemini.apiKey) {
      return AiChatService.buildFallbackResponse(
        userQuestion,
        phongTrongSanSangList,
        phongDangDatCocList,
        chuTroInfo,
        khuTroList,
        phiDichVuList,
        tienIchList,
        giaDienNuoc
      );
    }

    try {
      const ai = new GoogleGenAI({ apiKey: env.gemini.apiKey });

      const validHistory = (
        Array.isArray(chatHistory) ? chatHistory.slice(-6) : []
      )
        .filter((m) => m && m.text && String(m.text).trim())
        .map((m) => ({
          role: m.sender === 'user' ? 'user' : 'model',
          parts: [{ text: String(m.text).trim() }],
        }));

      while (validHistory.length > 0 && validHistory[0].role !== 'user') {
        validHistory.shift();
      }

      const contents = [
        ...validHistory,
        {
          role: 'user',
          parts: [{ text: String(userQuestion).trim() }],
        },
      ];

      // 3. GENERATION: Tự động thử danh sách Model + Tự động dò ListModels nếu gặp lỗi 404
      const candidateModels = getCandidateModels();
      let response = null;
      let lastError = null;

      const tryGenerateWithModels = async (modelsToTry) => {
        for (const modelName of modelsToTry) {
          try {
            const res = await ai.models.generateContent({
              model: modelName,
              contents,
              config: {
                systemInstruction,
                temperature: 0.25,
                responseMimeType: 'application/json',
                responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                    reply: {
                      type: Type.STRING,
                      description:
                        'Câu trả lời tư vấn chi tiết cho khách tìm phòng dựa trên dữ liệu thực tế.',
                    },
                    suggestedMaPhongList: {
                      type: Type.ARRAY,
                      items: { type: Type.INTEGER },
                      description:
                        'Danh sách MaPhong của các phòng trống SẴN SÀNG (chưa bị đặt cọc) liên quan trực tiếp đến câu trả lời.',
                    },
                    suggestedQuestions: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                      description:
                        'Danh sách 3-4 câu hỏi gợi ý tiếp theo liên quan đến phòng trống, tiện ích, đặt cọc hoặc phí dịch vụ.',
                    },
                  },
                  required: [
                    'reply',
                    'suggestedMaPhongList',
                    'suggestedQuestions',
                  ],
                },
              },
            });

            cachedWorkingModel = modelName;
            return res;
          } catch (err) {
            lastError = err;
            const errMsg = String(err?.message || '');
            const isModelNotFound =
              err?.status === 404 ||
              errMsg.includes('404') ||
              errMsg.includes('NOT_FOUND') ||
              errMsg.includes('not found') ||
              errMsg.includes('no longer available');

            if (isModelNotFound) {
              console.warn(
                `[AI Chat] Model "${modelName}" không khả dụng (404), đang chuyển sang model dự phòng...`
              );
              continue;
            }
            throw err;
          }
        }
        return null;
      };

      response = await tryGenerateWithModels(candidateModels);

      if (!response) {
        const discovered = await discoverAvailableModelsFromApi(
          env.gemini.apiKey
        );
        const remainingModels = discovered.filter(
          (m) => !candidateModels.includes(m)
        );
        if (remainingModels.length > 0) {
          response = await tryGenerateWithModels(remainingModels);
        }
      }

      if (!response) {
        throw lastError || new Error('Không tìm thấy model Gemini khả dụng');
      }

      const cleanJsonText = String(response.text || '{}')
        .replace(/^```json\s*/i, '')
        .replace(/```\s*$/i, '')
        .trim();
      const parsed = JSON.parse(cleanJsonText);

      const aiReply =
        parsed.reply ||
        'Xin lỗi, hiện tại tôi chưa thể tổng hợp câu trả lời. Bạn vui lòng thử lại nhé!';

      const maPhongIds = Array.isArray(parsed.suggestedMaPhongList)
        ? parsed.suggestedMaPhongList.map((id) => Number(id))
        : [];

      // Chỉ lọc trong danh sách phòng trống sẵn sàng (chưa bị khóa cọc)
      let suggestedRooms = phongTrongSanSangList.filter((p) =>
        maPhongIds.includes(Number(p.MaPhong))
      );

      if (suggestedRooms.length === 0) {
        suggestedRooms = phongTrongSanSangList.filter((p) =>
          aiReply.toLowerCase().includes(String(p.TenPhong).toLowerCase())
        );
      }

      const suggestedQuestions =
        Array.isArray(parsed.suggestedQuestions) &&
        parsed.suggestedQuestions.length > 0
          ? parsed.suggestedQuestions.slice(0, 4)
          : buildDynamicFollowUps(
              userQuestion,
              phongTrongSanSangList,
              tienIchList,
              phiDichVuList
            );

      return {
        reply: aiReply,
        suggestedRooms: suggestedRooms.slice(0, 4),
        suggestedQuestions,
      };
    } catch (error) {
      console.error('Lỗi khi gọi Gemini Flash API:', error);
      return AiChatService.buildFallbackResponse(
        userQuestion,
        phongTrongSanSangList,
        phongDangDatCocList,
        chuTroInfo,
        khuTroList,
        phiDichVuList,
        tienIchList,
        giaDienNuoc
      );
    }
  },

  buildFallbackResponse: (
    userQuestion,
    phongTrongSanSangList,
    phongDangDatCocList,
    chuTroInfo,
    khuTroList,
    phiDichVuList,
    tienIchList,
    giaDienNuoc
  ) => {
    const q = String(userQuestion || '').toLowerCase();
    const suggestedQuestions = buildDynamicFollowUps(
      userQuestion,
      phongTrongSanSangList,
      tienIchList,
      phiDichVuList
    );

    if (
      q.includes('cọc') ||
      q.includes('đặt phòng') ||
      q.includes('giữ chỗ') ||
      q.includes('hoàn tiền')
    ) {
      return {
        reply:
          `Chính sách đặt cọc giữ phòng trực tuyến tại hệ thống Xóm Trọ:\n` +
          `• Chọn phòng trống trên website và tạo đơn thanh toán VietQR (mã QR có hiệu lực 15 phút).\n` +
          `• Phòng chỉ được khóa giữ chỗ trong 48 giờ ngay sau khi thanh toán thành công và hệ thống gửi Email biên lai kèm Mã tra cứu.\n` +
          `• Khi đến xem phòng đúng hẹn, Chủ trọ/Quản lý sẽ hoàn lại 100% tiền cọc (tiền mặt hoặc chuyển khoản) dù bạn chọn thuê hay không thuê.\n` +
          `• Quá hạn giữ chỗ không đến xem sẽ mất cọc và phòng tự động mở lại.\n\n` +
          `Bạn có thể bấm vào các phòng trống sẵn sàng bên dưới để xem chi tiết và đặt giữ chỗ ngay nhé!`,
        suggestedRooms: phongTrongSanSangList.slice(0, 4),
        suggestedQuestions,
      };
    }

    if (
      q.includes('tiện ích') ||
      q.includes('máy lạnh') ||
      q.includes('gác') ||
      q.includes('máy giặt') ||
      q.includes('quạt') ||
      q.includes('nội thất') ||
      q.includes('giờ giấc')
    ) {
      const matchedRooms = phongTrongSanSangList.filter((p) => {
        const tiLower = String(p.DanhSachTienIch || '').toLowerCase();
        if (q.includes('máy lạnh')) return tiLower.includes('máy lạnh');
        if (q.includes('gác')) return tiLower.includes('gác');
        if (q.includes('máy giặt')) return tiLower.includes('máy giặt');
        if (q.includes('quạt')) return tiLower.includes('quạt');
        return true;
      });

      const tiLines =
        tienIchList.length > 0
          ? tienIchList
              .map(
                (ti) =>
                  `• ${ti.TenTI}${ti.MoTa ? ` (${ti.MoTa})` : ''}${
                    ti.DanhSachPhongTrongCoTienIch
                      ? ` — Có tại phòng: ${ti.DanhSachPhongTrongCoTienIch}`
                      : ''
                  }`
              )
              .join('\n')
          : phongTrongSanSangList
              .map((p) => `• Phòng ${p.TenPhong}: ${p.DanhSachTienIch}`)
              .join('\n');

      return {
        reply:
          `Các tiện ích được trang bị tại hệ thống Xóm Trọ (đã bao gồm trong giá thuê phòng):\n` +
          `${tiLines}\n\n` +
          `Bạn có thể bấm vào nút "Xem chi tiết phòng" bên dưới để xem chi tiết từng phòng trống nhé!`,
        suggestedRooms: (matchedRooms.length > 0
          ? matchedRooms
          : phongTrongSanSangList
        ).slice(0, 4),
        suggestedQuestions,
      };
    }

    if (
      q.includes('điện') ||
      q.includes('nước') ||
      q.includes('dịch vụ') ||
      q.includes('phí') ||
      q.includes('rác') ||
      q.includes('vệ sinh') ||
      q.includes('wifi') ||
      q.includes('xe')
    ) {
      const dvLines =
        phiDichVuList.length > 0
          ? phiDichVuList
              .map(
                (d) => `• ${d.TenDV}: ${formatVND(d.DonGia)} / ${d.DonViTinh}`
              )
              .join('\n')
          : '• Đang cập nhật danh mục phí dịch vụ.';

      return {
        reply:
          `Bảng giá điện, nước IoT và các khoản phí dịch vụ hàng tháng tại hệ thống:\n` +
          `• Giá điện: ${formatVND(
            giaDienNuoc?.GiaDien || 3500
          )} / kWh (Đo tự động qua đồng hồ IoT)\n` +
          `• Giá nước: ${formatVND(
            giaDienNuoc?.GiaNuoc || 15000
          )} / m³ (Đo tự động qua đồng hồ IoT)\n` +
          `${dvLines}\n\n` +
          `• Liên hệ Chủ trọ (hỗ trợ mọi cơ sở): ${chuTroInfo.TenChuTro} (${
            chuTroInfo.SDTChuTro || 'Đang cập nhật'
          })`,
        suggestedRooms: phongTrongSanSangList.slice(0, 2),
        suggestedQuestions,
      };
    }

    if (phongTrongSanSangList.length === 0) {
      const lockedNote =
        phongDangDatCocList.length > 0
          ? ` (Hiện có ${phongDangDatCocList.length} phòng đang có khách đặt cọc giữ chỗ).`
          : '';
      return {
        reply:
          `Hiện tại hệ thống chưa có phòng trống nào sẵn sàng nhận đặt mới${lockedNote} ` +
          `Bạn có thể liên hệ trực tiếp Chủ trọ ${
            chuTroInfo.TenChuTro
          } qua SĐT/Zalo: ${
            chuTroInfo.SDTChuTro || 'Đang cập nhật'
          } để được báo sớm khi có phòng trống nhé!`,
        suggestedRooms: [],
        suggestedQuestions,
      };
    }

    const topRooms = phongTrongSanSangList.slice(0, 4);
    const roomLines = topRooms
      .map(
        (p) =>
          `• Phòng ${p.TenPhong} (${p.TenKhu}): ${formatVND(
            p.Gia
          )}/tháng - ${p.DienTich}m²\n` +
          `  Tiện ích: ${p.DanhSachTienIch}\n` +
          `  Quản lý cơ sở: ${p.TenQuanLy} (${
            p.SDTQuanLy || 'Đang cập nhật'
          }) | Chủ trọ: ${p.TenChuTro} (${chuTroInfo.SDTChuTro || 'Đang cập nhật'})`
      )
      .join('\n\n');

    return {
      reply:
        `Hiện hệ thống đang có ${phongTrongSanSangList.length} phòng trống sẵn sàng xem và đặt cọc giữ chỗ:\n\n` +
        `${roomLines}\n\n` +
        `Bạn hãy bấm trực tiếp vào nút "Xem chi tiết phòng" bên dưới để xem hình ảnh và đặt giữ phòng nhé!`,
      suggestedRooms: topRooms,
      suggestedQuestions,
    };
  },
};

module.exports = AiChatService;
````

## File: src/services/theRaVao.service.js
````javascript
// server/src/services/theRaVao.service.js
const crypto = require("crypto");
const db = require("../database/db");
const TheRaVaoModel = require("../app/models/theRaVao.model");
const LichSuTheModel = require("../app/models/lichSuThe.model");
const KhuTroModel = require("../app/models/khuTro.model");
const { emitThongBaoMoi } = require("./socket.service");
const { getTodayVN, isMemberMovedOut } = require("../utils/tamTru.util");
const {
  decryptAES,
  comparePassword,
  hashAccessCode,
  buildCardGiaTriHash,
  isBcryptHash,
} = require("../utils/crypto.util");

if (typeof LichSuTheModel.startAutoCleanupScheduler === "function") {
  LichSuTheModel.startAutoCleanupScheduler();
}

const WRITE_SESSION_TTL_MS = 60000;
const activeSessionByKhu = new Map();
const sessionById = new Map();

const REMOTE_OPEN_TTL_MS = 25000;
const pendingDoorOpenByKhu = new Map();

const SECURITY_ALERT_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_SECURITY_ALERTS = 100;
const recentSecurityAlerts = [];

function taoMaBiMat(maKhu) {
  const rand = crypto.randomBytes(5).toString("hex").toUpperCase();
  return `K${maKhu}_${rand}`.slice(0, 16);
}

function safeDecrypt(value) {
  if (!value) return null;
  try {
    return decryptAES(value) || value;
  } catch {
    return value;
  }
}

function toAsciiOLED(text = "") {
  return String(text)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .replace(/[^\x20-\x7E]/g, "")
    .trim()
    .slice(0, 15);
}

function enqueueRemoteDoorOpen(maKhu, payload) {
  const khuId = Number(maKhu);
  const queue = pendingDoorOpenByKhu.get(khuId) || [];
  queue.push({
    ...payload,
    tenPhongAscii: toAsciiOLED(payload.tenPhong || payload.hoTen || "NFC"),
    createdAt: Date.now(),
  });
  if (queue.length > 5) queue.shift();
  pendingDoorOpenByKhu.set(khuId, queue);
}

function dequeueRemoteDoorOpen(maKhu) {
  const khuId = Number(maKhu);
  const queue = pendingDoorOpenByKhu.get(khuId);
  if (!queue || queue.length === 0) return null;

  const now = Date.now();
  while (queue.length > 0) {
    const cmd = queue.shift();
    if (now - cmd.createdAt <= REMOTE_OPEN_TTL_MS) {
      if (queue.length === 0) pendingDoorOpenByKhu.delete(khuId);
      return cmd;
    }
  }
  pendingDoorOpenByKhu.delete(khuId);
  return null;
}

function cleanupExpiredAlerts() {
  const now = Date.now();
  for (let i = recentSecurityAlerts.length - 1; i >= 0; i--) {
    if (now - recentSecurityAlerts[i].createdAtMs > SECURITY_ALERT_TTL_MS) {
      recentSecurityAlerts.splice(i, 1);
    }
  }
}

function cleanupExpiredSessions() {
  const now = Date.now();
  for (const [sid, session] of sessionById.entries()) {
    if (session.status === "WAITING" && now > session.expiresAt) {
      session.status = "EXPIRED";
      if (activeSessionByKhu.get(session.maKhu) === sid) {
        activeSessionByKhu.delete(session.maKhu);
      }
    }
    if (session.status !== "WAITING" && now - session.updatedAt > 10 * 60 * 1000) {
      sessionById.delete(sid);
    }
  }

  for (const [maKhu, queue] of pendingDoorOpenByKhu.entries()) {
    const valid = queue.filter((cmd) => now - cmd.createdAt <= REMOTE_OPEN_TTL_MS);
    if (valid.length === 0) pendingDoorOpenByKhu.delete(maKhu);
    else pendingDoorOpenByKhu.set(maKhu, valid);
  }

  cleanupExpiredAlerts();
}

const getUserId = (user) => Number(user?.MaND ?? user?.maND);
const getUserRole = (user) => user?.Quyen ?? user?.quyen ?? user?.vaiTro;
const isChuTro = (user) => getUserRole(user) === "ChuTro";
const isQuanLy = (user) => getUserRole(user) === "QuanLy";

async function loadReferenceData() {
  const todayVN = getTodayVN();

  const [[khuTros], [phongs], [hopDongs], [cthdts], [thongTinCaNhans], [nguoiDungs]] =
    await Promise.all([
      db.query(`SELECT MaKhu, TenKhu, MaND, MaMoCua FROM KhuTro ORDER BY MaKhu ASC`),
      db.query(`SELECT MaPhong, TenPhong, MaKhu FROM Phong`),
      db.query(
        `SELECT MaHDT, MaPhong, TrangThai,
                DATE_FORMAT(NgayBD, '%Y-%m-%d') AS NgayBD,
                DATE_FORMAT(NgayKT, '%Y-%m-%d') AS NgayKT
         FROM HopDongThue
         ORDER BY MaHDT DESC`
      ),
      db.query(
        `SELECT MaHDT, MaND, DATE_FORMAT(NgayDi, '%Y-%m-%d') AS NgayDi
         FROM ChiTietHopDongThue
         ORDER BY MaHDT DESC`
      ),
      db.query(`SELECT MaND, HoTen, SDT FROM ThongTinCaNhan`),
      db.query(`SELECT MaND, Quyen FROM NguoiDung`),
    ]);

  const khuMap = new Map(khuTros.map((k) => [Number(k.MaKhu), k]));
  const phongMap = new Map(phongs.map((p) => [Number(p.MaPhong), p]));
  const profileMap = new Map(thongTinCaNhans.map((t) => [Number(t.MaND), t]));
  const roleMap = new Map(nguoiDungs.map((u) => [Number(u.MaND), u.Quyen]));
  const hdMap = new Map(hopDongs.map((h) => [Number(h.MaHDT), h]));

  // Chỉ coi hợp đồng còn hiệu lực khi đúng trạng thái VÀ chưa quá NgayKT theo giờ VN
  const activeHdIds = new Set(
    hopDongs
      .filter(
        (h) =>
          ["ConHieuLuc", "HieuLuc", "DangHieuLuc"].includes(h.TrangThai) &&
          (!h.NgayKT || h.NgayKT >= todayVN)
      )
      .map((h) => Number(h.MaHDT))
  );

  const activeRentalByMaND = new Map();
  const lastRentalByMaND = new Map();

  for (const ct of cthdts) {
    const maHDT = Number(ct.MaHDT);
    const maND = Number(ct.MaND);
    const hd = hdMap.get(maHDT);
    const phong = hd ? phongMap.get(Number(hd.MaPhong)) : null;
    const khu = phong ? khuMap.get(Number(phong.MaKhu)) : null;
    if (!phong || !khu) continue;

    const rentalInfo = {
      MaHDT: maHDT,
      MaPhong: Number(phong.MaPhong),
      TenPhong: phong.TenPhong,
      MaKhu: Number(khu.MaKhu),
      TenKhu: khu.TenKhu,
    };

    // Lưu hợp đồng gần nhất (đã ORDER BY MaHDT DESC) để QuanLy vẫn thấy và khóa/xóa được thẻ khách cũ
    if (!lastRentalByMaND.has(maND)) {
      lastRentalByMaND.set(maND, rentalInfo);
    }

    // Khách chỉ mất quyền mở cổng khi HĐ hết hạn hoặc NgayDi <= hôm nay (không khóa sớm khách hẹn rời đi ở tương lai)
    if (
      activeHdIds.has(maHDT) &&
      !isMemberMovedOut(ct.NgayDi, todayVN) &&
      !activeRentalByMaND.has(maND)
    ) {
      activeRentalByMaND.set(maND, rentalInfo);
    }
  }

  return {
    khuTros,
    khuMap,
    profileMap,
    roleMap,
    activeRentalByMaND,
    lastRentalByMaND,
  };
}

function resolveUserContext(
  maND,
  { khuTros, profileMap, roleMap, activeRentalByMaND, lastRentalByMaND }
) {
  const id = Number(maND);
  const profile = profileMap.get(id);
  const role = roleMap.get(id);
  const rental = activeRentalByMaND.get(id);
  const lastRental = lastRentalByMaND.get(id);
  const qlKhu = khuTros.find((k) => Number(k.MaND) === id);

  if (role === "ChuTro") {
    return {
      MaND: id,
      HoTen: profile?.HoTen || "Chủ trọ",
      SDT: safeDecrypt(profile?.SDT),
      MaPhong: null,
      TenPhong: "Chủ trọ",
      MaKhu: qlKhu ? Number(qlKhu.MaKhu) : khuTros[0] ? Number(khuTros[0].MaKhu) : null,
      TenKhu: qlKhu?.TenKhu ?? "Toàn hệ thống",
      VaiTroHienThi: "Chủ trọ",
    };
  }

  return {
    MaND: id,
    HoTen: profile?.HoTen || "Chưa cập nhật",
    SDT: safeDecrypt(profile?.SDT),
    MaPhong: rental?.MaPhong ?? lastRental?.MaPhong ?? null,
    TenPhong:
      rental?.TenPhong ||
      (qlKhu ? "Quản lý cơ sở" : lastRental ? `${lastRental.TenPhong} (HĐ cũ)` : null),
    MaKhu:
      rental?.MaKhu ??
      (qlKhu ? Number(qlKhu.MaKhu) : lastRental?.MaKhu ?? null),
    TenKhu: rental?.TenKhu ?? qlKhu?.TenKhu ?? lastRental?.TenKhu ?? null,
    VaiTroHienThi: rental
      ? "Khách thuê"
      : qlKhu
        ? "Quản lý cơ sở"
        : lastRental
          ? "Đã kết thúc HĐ"
          : "Chưa xếp phòng",
  };
}

function filterAlertsForScope(allowedKhuIds, maKhuFilter) {
  cleanupExpiredAlerts();
  return recentSecurityAlerts
    .filter((a) => {
      if (!allowedKhuIds.has(Number(a.maKhu))) return false;
      if (maKhuFilter && Number(a.maKhu) !== Number(maKhuFilter)) return false;
      return true;
    })
    .slice(0, 20)
    .map(({ createdAtMs, ...rest }) => rest);
}

const TheRaVaoService = {
  // =========================================================
  // A. THIẾT BỊ IOT (ESP32 + RC522 + KEYPAD HX-543)
  // =========================================================
  async xacThucQuetThe({ maKhu, uid, secret }) {
    if (!maKhu || !uid || !secret) {
      return {
        allow: false,
        reasonCode: "INVALID_CARD",
        message: "Thẻ không hợp lệ.",
      };
    }

    const giaTriHash = buildCardGiaTriHash(uid, secret);
    const the = await TheRaVaoModel.findByGiaTri(giaTriHash);

    if (!the) {
      return {
        allow: false,
        reasonCode: "INVALID_CARD",
        message: "Thẻ không hợp lệ.",
      };
    }

    if (the.TrangThai !== "HoatDong") {
      return {
        allow: false,
        reasonCode: "CARD_LOCKED",
        message: "Thẻ đang bị khóa hoặc chưa kích hoạt.",
      };
    }

    const ref = await loadReferenceData();
    const maND = Number(the.MaND);
    const ctx = resolveUserContext(maND, ref);
    const userRole = ref.roleMap.get(maND);

    const laChuTro = userRole === "ChuTro";
    const quanLyKhu = ref.khuTros.find(
      (k) => Number(k.MaND) === maND && Number(k.MaKhu) === Number(maKhu)
    );
    const rental = ref.activeRentalByMaND.get(maND);

    if (!laChuTro && !quanLyKhu) {
      if (!rental) {
        return {
          allow: false,
          reasonCode: "EXPIRED_CONTRACT",
          message: "Thẻ đã hết hiệu lực sử dụng.",
        };
      }
      if (Number(rental.MaKhu) !== Number(maKhu)) {
        return {
          allow: false,
          reasonCode: "WRONG_FACILITY",
          message: "Thẻ không thuộc cơ sở này.",
        };
      }
    }

    await LichSuTheModel.create(the.MaThe);

    return {
      allow: true,
      reasonCode: "OK",
      message: "Mở cổng thành công",
      data: {
        tenPhong: toAsciiOLED(ctx.TenPhong || "Ban quan ly"),
      },
    };
  },

  async layLenhGhiThe(maKhu) {
    cleanupExpiredSessions();
    const khuId = Number(maKhu);

    const remoteCmd = dequeueRemoteDoorOpen(khuId);
    const doorPayload = remoteCmd
      ? {
          openDoor: true,
          source: "NFC",
          hoTen: remoteCmd.hoTen,
          tenPhong: remoteCmd.tenPhongAscii || "NFC",
        }
      : { openDoor: false };

    const sid = activeSessionByKhu.get(khuId);
    if (!sid) {
      return { ...doorPayload, hasJob: false };
    }

    const session = sessionById.get(sid);
    if (!session || session.status !== "WAITING") {
      activeSessionByKhu.delete(khuId);
      return { ...doorPayload, hasJob: false };
    }

    return {
      ...doorPayload,
      hasJob: true,
      sessionId: session.sessionId,
      mode: session.mode,
      secret: session.secret,
      hoTen: session.hoTen,
      remainingSec: Math.max(0, Math.ceil((session.expiresAt - Date.now()) / 1000)),
    };
  },

  async xacNhanGhiThe({ maKhu, sessionId, uid, secret }) {
    cleanupExpiredSessions();
    const session = sessionById.get(String(sessionId || ""));

    if (!session || session.status !== "WAITING") {
      const err = new Error("Phiên ghi thẻ đã hết hạn hoặc bị hủy.");
      err.statusCode = 400;
      throw err;
    }
    if (Number(session.maKhu) !== Number(maKhu)) {
      const err = new Error("Thiết bị không đúng cơ sở của phiên ghi thẻ.");
      err.statusCode = 403;
      throw err;
    }
    if (session.secret !== String(secret || "").trim()) {
      const err = new Error("Mã bí mật xác nhận không khớp.");
      err.statusCode = 400;
      throw err;
    }

    const cleanUid = String(uid || "").trim().toUpperCase();
    if (!cleanUid) {
      const err = new Error("Thiếu mã UID của phôi thẻ.");
      err.statusCode = 400;
      throw err;
    }

    const hashedUid = hashAccessCode(cleanUid);
    const excludeMaThe = session.mode === "REISSUE" ? session.maThe : 0;
    const dup = await TheRaVaoModel.findByUidPrefix(hashedUid, excludeMaThe);
    if (dup) {
      session.lastError =
        "Phôi thẻ vừa đặt đã được gán cho tài khoản khác! Vui lòng dùng phôi thẻ trắng khác.";
      session.updatedAt = Date.now();
      const err = new Error(session.lastError);
      err.statusCode = 409;
      throw err;
    }

    const giaTriMoiHash = buildCardGiaTriHash(cleanUid, session.secret);
    let finalMaThe = session.maThe;

    if (session.mode === "NEW") {
      const existing = await TheRaVaoModel.findByMaND(session.maND);
      if (existing.length > 0) {
        session.status = "ERROR";
        session.lastError = "Người dùng này đã có thẻ trên hệ thống.";
        session.updatedAt = Date.now();
        activeSessionByKhu.delete(session.maKhu);
        const err = new Error(session.lastError);
        err.statusCode = 409;
        throw err;
      }

      finalMaThe = await TheRaVaoModel.create({
        maND: session.maND,
        giaTri: giaTriMoiHash,
        trangThai: "HoatDong",
        ghiChu: session.ghiChu || "Cấp thẻ mới",
      });
    } else {
      await TheRaVaoModel.reissueById(session.maThe, {
        giaTri: giaTriMoiHash,
        ghiChu: session.ghiChu || "Cấp lại mã thẻ mới",
      });
    }

    session.status = "SUCCESS";
    session.lastError = null;
    session.updatedAt = Date.now();
    session.result = {
      maThe: finalMaThe,
      maND: session.maND,
      trangThai: "HoatDong",
      daMaHoa: true,
    };

    if (activeSessionByKhu.get(session.maKhu) === session.sessionId) {
      activeSessionByKhu.delete(session.maKhu);
    }

    return session.result;
  },

  async xacThucMatKhau({ maKhu, matKhau }) {
    const khuId = Number(maKhu);
    const cleanPass = String(matKhau || "").trim();

    if (!khuId || !cleanPass) {
      return { allow: false, message: "Thiếu mã cơ sở hoặc mật khẩu." };
    }

    const khu = await KhuTroModel.getById(khuId);
    if (!khu) {
      return { allow: false, message: "Không tìm thấy cơ sở." };
    }

    if (!khu.MatKhau) {
      return { allow: false, message: "Cơ sở chưa thiết lập mật khẩu cửa." };
    }

    const isValid = isBcryptHash(khu.MatKhau)
      ? await comparePassword(cleanPass, khu.MatKhau)
      : false;

    if (!isValid) {
      return { allow: false, message: "Mật khẩu mở cửa không chính xác." };
    }

    return {
      allow: true,
      message: "Mật khẩu hợp lệ! Đang mở cổng...",
      data: {
        maKhu: khuId,
        tenKhu: khu.TenKhu,
      },
    };
  },

  // Ghi nhận cảnh báo an ninh từ ESP32 -> lưu đúng bảng ThongBao + NhanThongBao & bắn Socket realtime
  async ghiNhanCanhBaoAnNinh({
    maKhu,
    loaiCanhBao,
    soLanSai = 0,
    khoaTrongGiay = 300,
    chiTiet = "",
  }) {
    const khuId = Number(maKhu);
    if (!khuId) {
      const err = new Error("Thiếu mã khu trọ khi gửi cảnh báo.");
      err.statusCode = 400;
      throw err;
    }

    const khu = await KhuTroModel.getById(khuId);
    const tenKhu = khu?.TenKhu || `Cơ sở ${khuId}`;
    const lockSec = Math.max(1, Number(khoaTrongGiay) || 300);
    const khoaPhut = Math.max(1, Math.round(lockSec / 60));
    const isCardAlert = loaiCanhBao === "QUET_THE_SAI_LIEN_TUC";

    const tieuDe = isCardAlert
      ? `[Cảnh báo cổng - ${tenKhu}] Quẹt thẻ lạ/sai ${soLanSai} lần liên tiếp`
      : `[Cảnh báo cổng - ${tenKhu}] Nhập sai mật khẩu ${soLanSai} lần liên tiếp`;

    const noiDung = isCardAlert
      ? `Phát hiện quẹt thẻ không hợp lệ ${soLanSai} lần liên tiếp tại cổng ${tenKhu}. Đầu đọc RFID đã tự khóa ${khoaPhut} phút (bàn phím mật khẩu và NFC vẫn hoạt động).${chiTiet ? ` Chi tiết: ${chiTiet}` : ""}`
      : `Phát hiện nhập sai mật khẩu ${soLanSai} lần liên tiếp tại cổng ${tenKhu}. Bàn phím đã tự khóa ${khoaPhut} phút (thẻ RFID và NFC vẫn hoạt động).${chiTiet ? ` Chi tiết: ${chiTiet}` : ""}`;

    const nowMs = Date.now();
    const alertItem = {
      id: nowMs + Math.floor(Math.random() * 1000),
      maKhu: khuId,
      tenKhu,
      loaiCanhBao: isCardAlert
        ? "QUET_THE_SAI_LIEN_TUC"
        : "MAT_KHAU_SAI_LIEN_TUC",
      tieuDe,
      noiDung,
      soLanSai: Number(soLanSai) || (isCardAlert ? 3 : 5),
      khoaTrongGiay: lockSec,
      khoaDen: new Date(nowMs + lockSec * 1000).toISOString(),
      chiTiet: String(chiTiet || "").trim(),
      thoiGian: new Date(nowMs).toISOString(),
      createdAtMs: nowMs,
    };

    recentSecurityAlerts.unshift(alertItem);
    if (recentSecurityAlerts.length > MAX_SECURITY_ALERTS) {
      recentSecurityAlerts.pop();
    }

    // Lưu vào bảng ThongBao + NhanThongBao đúng schema và bắn realtime tới Chủ trọ & Quản lý cơ sở
    try {
      const [admins] = await db.query(
        `SELECT MaND FROM NguoiDung WHERE Quyen = 'ChuTro' ORDER BY MaND ASC`
      );
      const ndGui = Number(khu?.MaND || admins[0]?.MaND || 1);
      const dsNguoiNhan = [
        ...new Set(
          [khu?.MaND, ...admins.map((a) => a.MaND)]
            .map(Number)
            .filter((id) => id > 0)
        ),
      ];

      const [loaiRows] = await db.query(
        `SELECT MaLTB, TenLTB FROM LoaiThongBao
         ORDER BY
           CASE
             WHEN TenLTB LIKE '%an ninh%' OR TenLTB LIKE '%cảnh báo%' OR TenLTB LIKE '%sự cố%' THEN 0
             ELSE 1
           END ASC,
           MaLTB ASC
         LIMIT 1`
      );
      const maLTB = Number(loaiRows[0]?.MaLTB || 1);
      const tenLTB = loaiRows[0]?.TenLTB || "Cảnh báo an ninh";

      const [resTB] = await db.query(
        `INSERT INTO ThongBao (MaTBGoc, NDGui, MaLTB, TieuDe, NoiDung, NgayGui)
         VALUES (NULL, ?, ?, ?, ?, NOW())`,
        [ndGui, maLTB, tieuDe, noiDung]
      );
      const maTB = resTB.insertId;

      for (const ndNhan of dsNguoiNhan) {
        await db.query(
          `INSERT INTO NhanThongBao (MaTB, NDNhan, TrangThai)
           VALUES (?, ?, 'ChuaDoc')`,
          [maTB, ndNhan]
        );
      }

      if (dsNguoiNhan.length > 0 && typeof emitThongBaoMoi === "function") {
        emitThongBaoMoi(dsNguoiNhan, {
          MaTB: maTB,
          NDGui: ndGui,
          MaLTB: maLTB,
          TenLTB: tenLTB,
          TieuDe: tieuDe,
          NoiDung: noiDung,
          NgayGui: new Date(nowMs).toISOString(),
          TrangThai: "ChuaDoc",
        });
      }
    } catch (notifyErr) {
      console.warn("[CanhBaoAnNinh] Ghi bang ThongBao bo qua:", notifyErr.message);
    }

    const { createdAtMs, ...publicAlert } = alertItem;
    return publicAlert;
  },

  async getCanhBaoAnNinh(user, { maKhu } = {}) {
    const ref = await loadReferenceData();
    const khuTroList = isQuanLy(user)
      ? ref.khuTros.filter((k) => Number(k.MaND) === getUserId(user))
      : ref.khuTros;
    const allowedKhuIds = new Set(khuTroList.map((k) => Number(k.MaKhu)));
    return filterAlertsForScope(allowedKhuIds, isChuTro(user) ? maKhu : undefined);
  },

  async anCanhBaoAnNinh(user, alertId) {
    const id = Number(alertId);
    const idx = recentSecurityAlerts.findIndex((a) => Number(a.id) === id);
    if (idx === -1) return { removed: true };

    if (isQuanLy(user)) {
      const ref = await loadReferenceData();
      const allowed = ref.khuTros.some(
        (k) =>
          Number(k.MaND) === getUserId(user) &&
          Number(k.MaKhu) === Number(recentSecurityAlerts[idx].maKhu)
      );
      if (!allowed) {
        const err = new Error("Bạn không có quyền xử lý cảnh báo thuộc cơ sở khác.");
        err.statusCode = 403;
        throw err;
      }
    }

    recentSecurityAlerts.splice(idx, 1);
    return { removed: true, id };
  },

  // =========================================================
  // B. NGƯỜI THUÊ & MỞ CỔNG BẰNG NFC ĐIỆN THOẠI
  // =========================================================
  async moCuaBangNFC(user, { maMoCua }) {
    const cleanCode = String(maMoCua || "").trim();
    if (!cleanCode) {
      const err = new Error("Không đọc được mã mở cửa từ thẻ NFC.");
      err.statusCode = 400;
      throw err;
    }

    const hashedDoorCode = hashAccessCode(cleanCode);
    const khu = await KhuTroModel.findByMaMoCua(hashedDoorCode);
    if (!khu) {
      const err = new Error(
        "Thẻ NFC này chưa được đăng ký làm thẻ mở cổng trên hệ thống."
      );
      err.statusCode = 404;
      throw err;
    }

    const maND = getUserId(user);
    const maKhu = Number(khu.MaKhu);
    const ref = await loadReferenceData();
    const ctx = resolveUserContext(maND, ref);
    const hoTen = ctx.HoTen || user?.HoTen || "Cư dân";
    const rental = ref.activeRentalByMaND.get(maND);

    let tenPhong = "Ban quản lý";
    if (isChuTro(user)) {
      tenPhong = "Chủ trọ";
    } else if (isQuanLy(user)) {
      if (Number(khu.MaND) !== maND) {
        const err = new Error(
          "Bạn chỉ có quyền mở cổng tại cơ sở mình phụ trách."
        );
        err.statusCode = 403;
        throw err;
      }
      tenPhong = "Quản lý";
    } else {
      if (!rental) {
        const err = new Error(
          "Bạn không có hợp đồng thuê phòng còn hiệu lực để mở cổng."
        );
        err.statusCode = 403;
        throw err;
      }
      if (Number(rental.MaKhu) !== maKhu) {
        const err = new Error("Thẻ cổng này không thuộc cơ sở bạn đang thuê.");
        err.statusCode = 403;
        throw err;
      }
      tenPhong = rental.TenPhong;
    }

    enqueueRemoteDoorOpen(maKhu, {
      hoTen,
      tenPhong,
    });

    const userCards = await TheRaVaoModel.findByMaND(maND);
    const targetCard =
      userCards.find((c) => c.TrangThai === "HoatDong") || userCards[0];
    if (targetCard) {
      await LichSuTheModel.create(targetCard.MaThe);
    }

    return {
      maKhu,
      tenKhu: khu.TenKhu,
      tenPhong,
      message: `Xác thực thành công! Cổng ${khu.TenKhu} đang mở...`,
    };
  },

  async getThongTinTheCuaToi(user, { tuNgay, denNgay } = {}) {
    const maND = getUserId(user);
    const ref = await loadReferenceData();
    const dsTheRaw = await TheRaVaoModel.findByMaND(maND);

    const dsThe = dsTheRaw.map((t) => ({
      MaThe: t.MaThe,
      MaND: t.MaND,
      NgayTao: t.NgayTao,
      TrangThai: t.TrangThai,
      GhiChu: t.GhiChu,
      DaMaHoa: Boolean(t.GiaTri),
    }));

    const maTheList = dsTheRaw.map((t) => t.MaThe);
    const lichSuRaw = await LichSuTheModel.findByMaTheList(maTheList, {
      tuNgay,
      denNgay,
      limit: 100,
    });

    const rental = ref.activeRentalByMaND.get(maND) || null;
    const khuInfo = rental ? ref.khuMap.get(Number(rental.MaKhu)) : null;
    const thongTinThue = rental
      ? {
          ...rental,
          DaCaiDatTheCuaNFC: Boolean(khuInfo?.MaMoCua),
        }
      : null;

    const lichSu = lichSuRaw.map((ls) => ({
      MaLS: ls.MaLS,
      MaThe: ls.MaThe,
      NgayQuetThe: ls.NgayQuetThe,
      GioQuetThe: ls.GioQuetThe,
      TenPhong: thongTinThue?.TenPhong || null,
      TenKhu: thongTinThue?.TenKhu || null,
    }));

    return { dsThe, lichSu, thongTinThue };
  },

  async yeuCauCapLaiThe(user, { lyDo }) {
    const maND = getUserId(user);
    const ref = await loadReferenceData();
    const thongTinThue = ref.activeRentalByMaND.get(maND);

    if (!thongTinThue) {
      const err = new Error("Bạn chưa có hợp đồng thuê phòng còn hiệu lực.");
      err.statusCode = 400;
      throw err;
    }

    const dsThe = await TheRaVaoModel.findByMaND(maND);
    if (dsThe.length === 0) {
      const err = new Error(
        "Bạn chưa được cấp thẻ lần đầu. Vui lòng liên hệ Quản lý cơ sở để cấp thẻ mới."
      );
      err.statusCode = 400;
      throw err;
    }

    const theHienTai = dsThe[0];
    if (theHienTai.TrangThai === "ChoCapLai") {
      const err = new Error("Yêu cầu cấp lại thẻ của bạn đang chờ Quản lý xử lý.");
      err.statusCode = 400;
      throw err;
    }

    const ghiChu = (lyDo || "Khách thuê yêu cầu cấp lại thẻ").trim();
    await TheRaVaoModel.updateStatus(theHienTai.MaThe, "ChoCapLai", ghiChu);

    return {
      maThe: theHienTai.MaThe,
      maKhu: thongTinThue.MaKhu,
      trangThai: "ChoCapLai",
      ghiChu,
    };
  },

  // =========================================================
  // C. CHỦ TRỌ & QUẢN LÝ
  // =========================================================
  async getDanhSachThe(user, { maKhu, trangThai, keyword } = {}) {
    const ref = await loadReferenceData();
    const khuTroList = isQuanLy(user)
      ? ref.khuTros.filter((k) => Number(k.MaND) === getUserId(user))
      : ref.khuTros;

    const allowedKhuIds = new Set(khuTroList.map((k) => Number(k.MaKhu)));
    const allCards = await TheRaVaoModel.findAll();

    const kw = (keyword || "").trim().toLowerCase();
    const data = allCards
      .map((t) => {
        const ctx = resolveUserContext(t.MaND, ref);
        return {
          MaThe: t.MaThe,
          MaND: ctx.MaND,
          NgayTao: t.NgayTao,
          TrangThai: t.TrangThai,
          GhiChu: t.GhiChu,
          DaMaHoa: Boolean(t.GiaTri),
          HoTen: ctx.HoTen,
          SDT: ctx.SDT,
          MaPhong: ctx.MaPhong,
          TenPhong: ctx.TenPhong,
          MaKhu: ctx.MaKhu,
          TenKhu: ctx.TenKhu,
          VaiTroHienThi: ctx.VaiTroHienThi,
        };
      })
      .filter((item) => {
        if (isQuanLy(user) && (!item.MaKhu || !allowedKhuIds.has(Number(item.MaKhu)))) {
          return false;
        }
        if (isChuTro(user) && maKhu && Number(item.MaKhu) !== Number(maKhu)) {
          return false;
        }
        if (trangThai && item.TrangThai !== trangThai) return false;
        if (kw) {
          const hay = `${item.HoTen} ${item.TenPhong || ""} ${item.TenKhu || ""} ${item.GhiChu || ""}`.toLowerCase();
          if (!hay.includes(kw)) return false;
        }
        return true;
      });

    return {
      data,
      khuTroList: khuTroList.map((k) => ({ MaKhu: k.MaKhu, TenKhu: k.TenKhu })),
    };
  },

  async getNguoiChuaCoThe(user, { maKhu } = {}) {
    const ref = await loadReferenceData();
    const khuTroList = isQuanLy(user)
      ? ref.khuTros.filter((k) => Number(k.MaND) === getUserId(user))
      : ref.khuTros;

    const allowedKhuIds = new Set(khuTroList.map((k) => Number(k.MaKhu)));
    const allCards = await TheRaVaoModel.findAll();
    const usersWithCard = new Set(allCards.map((c) => Number(c.MaND)));

    const candidateIds = new Set();
    for (const [maND, rental] of ref.activeRentalByMaND.entries()) {
      if (allowedKhuIds.has(Number(rental.MaKhu))) candidateIds.add(Number(maND));
    }
    for (const khu of khuTroList) {
      if (khu.MaND) candidateIds.add(Number(khu.MaND));
    }

    const data = [];
    for (const maND of candidateIds) {
      if (usersWithCard.has(maND)) continue;
      const ctx = resolveUserContext(maND, ref);
      if (!ctx.MaKhu || !allowedKhuIds.has(Number(ctx.MaKhu))) continue;
      if (isChuTro(user) && maKhu && Number(ctx.MaKhu) !== Number(maKhu)) continue;
      data.push(ctx);
    }

    data.sort((a, b) =>
      `${a.TenKhu || ""}_${a.TenPhong || ""}_${a.HoTen}`.localeCompare(
        `${b.TenKhu || ""}_${b.TenPhong || ""}_${b.HoTen}`,
        "vi"
      )
    );

    return {
      data,
      khuTroList: khuTroList.map((k) => ({ MaKhu: k.MaKhu, TenKhu: k.TenKhu })),
    };
  },

  async getChiTietThe(user, maThe) {
    const the = await TheRaVaoModel.findById(maThe);
    if (!the) {
      const err = new Error("Không tìm thấy thông tin thẻ.");
      err.statusCode = 404;
      throw err;
    }

    const ref = await loadReferenceData();
    const ctx = resolveUserContext(the.MaND, ref);

    if (isQuanLy(user)) {
      const allowed = ref.khuTros.some(
        (k) => Number(k.MaND) === getUserId(user) && Number(k.MaKhu) === Number(ctx.MaKhu)
      );
      if (!allowed) {
        const err = new Error("Bạn không có quyền truy cập thẻ thuộc cơ sở khác.");
        err.statusCode = 403;
        throw err;
      }
    }

    return {
      MaThe: the.MaThe,
      MaND: ctx.MaND,
      NgayTao: the.NgayTao,
      TrangThai: the.TrangThai,
      GhiChu: the.GhiChu,
      DaMaHoa: Boolean(the.GiaTri),
      HoTen: ctx.HoTen,
      SDT: ctx.SDT,
      MaPhong: ctx.MaPhong,
      TenPhong: ctx.TenPhong,
      MaKhu: ctx.MaKhu,
      TenKhu: ctx.TenKhu,
      VaiTroHienThi: ctx.VaiTroHienThi,
    };
  },

  async batDauPhienGhi(user, { mode, maND, maThe, ghiChu }) {
    cleanupExpiredSessions();

    if (!["NEW", "REISSUE"].includes(mode)) {
      const err = new Error("Chế độ cấp thẻ không hợp lệ.");
      err.statusCode = 400;
      throw err;
    }

    const ref = await loadReferenceData();
    let targetMaND = Number(maND);
    let targetMaThe = maThe ? Number(maThe) : null;

    if (mode === "REISSUE") {
      if (!targetMaThe) {
        const err = new Error("Thiếu thông tin thẻ cần cấp lại.");
        err.statusCode = 400;
        throw err;
      }
      const existingCard = await TheRaVaoModel.findById(targetMaThe);
      if (!existingCard) {
        const err = new Error("Thẻ cần cấp lại không tồn tại.");
        err.statusCode = 404;
        throw err;
      }
      targetMaND = Number(existingCard.MaND);
    } else {
      if (!targetMaND) {
        const err = new Error("Vui lòng chọn người dùng cần cấp thẻ mới.");
        err.statusCode = 400;
        throw err;
      }
      const existingCards = await TheRaVaoModel.findByMaND(targetMaND);
      if (existingCards.length > 0) {
        const err = new Error(
          "Người dùng này đã có thẻ ra vào. Mỗi người chỉ được sở hữu 1 thẻ duy nhất, vui lòng dùng chức năng Cấp lại thẻ."
        );
        err.statusCode = 400;
        throw err;
      }
    }

    const targetRole = ref.roleMap.get(targetMaND);
    const hasActiveRental = ref.activeRentalByMaND.has(targetMaND);
    const isManagerOfAnyKhu = ref.khuTros.some(
      (k) => Number(k.MaND) === targetMaND
    );

    if (targetRole !== "ChuTro" && !isManagerOfAnyKhu && !hasActiveRental) {
      const err = new Error(
        "Người dùng này hiện không có hợp đồng thuê còn hiệu lực để cấp/cấp lại thẻ."
      );
      err.statusCode = 400;
      throw err;
    }

    const ctx = resolveUserContext(targetMaND, ref);
    if (!ctx.MaKhu) {
      const err = new Error("Người dùng này chưa thuộc cơ sở nào đang hoạt động.");
      err.statusCode = 400;
      throw err;
    }

    if (isQuanLy(user)) {
      const allowed = ref.khuTros.some(
        (k) => Number(k.MaND) === getUserId(user) && Number(k.MaKhu) === Number(ctx.MaKhu)
      );
      if (!allowed) {
        const err = new Error("Bạn không có quyền cấp thẻ cho người thuộc cơ sở khác.");
        err.statusCode = 403;
        throw err;
      }
    }

    const oldSid = activeSessionByKhu.get(ctx.MaKhu);
    if (oldSid && sessionById.has(oldSid)) {
      const oldSession = sessionById.get(oldSid);
      if (oldSession.status === "WAITING") {
        oldSession.status = "CANCELLED";
        oldSession.updatedAt = Date.now();
      }
    }

    const sessionId = `S${ctx.MaKhu}_${Date.now()}_${crypto.randomBytes(2).toString("hex")}`;
    const secret = taoMaBiMat(ctx.MaKhu);
    const now = Date.now();

    const session = {
      sessionId,
      mode,
      maThe: targetMaThe,
      maND: targetMaND,
      hoTen: ctx.HoTen,
      tenPhong: ctx.TenPhong,
      maKhu: ctx.MaKhu,
      tenKhu: ctx.TenKhu,
      secret,
      ghiChu: (ghiChu || (mode === "NEW" ? "Cấp thẻ mới" : "Cấp lại thẻ")).trim(),
      status: "WAITING",
      lastError: null,
      result: null,
      createdAt: now,
      updatedAt: now,
      expiresAt: now + WRITE_SESSION_TTL_MS,
    };

    sessionById.set(sessionId, session);
    activeSessionByKhu.set(ctx.MaKhu, sessionId);

    return {
      sessionId,
      mode,
      maThe: targetMaThe,
      maKhu: ctx.MaKhu,
      tenKhu: ctx.TenKhu,
      timeoutSec: WRITE_SESSION_TTL_MS / 1000,
      expiresAt: session.expiresAt,
      message: `Đã gửi lệnh xuống đầu đọc RC522 (${ctx.TenKhu}). Vui lòng đặt phôi thẻ lên thiết bị trong 60 giây!`,
    };
  },

  async getTrangThaiPhienGhi(sessionId) {
    cleanupExpiredSessions();
    const session = sessionById.get(String(sessionId || ""));
    if (!session) {
      return { status: "EXPIRED", remainingSec: 0, lastError: null, result: null };
    }

    return {
      sessionId: session.sessionId,
      mode: session.mode,
      status: session.status,
      remainingSec:
        session.status === "WAITING"
          ? Math.max(0, Math.ceil((session.expiresAt - Date.now()) / 1000))
          : 0,
      lastError: session.lastError,
      result: session.result,
    };
  },

  async huyPhienGhi(sessionId) {
    const session = sessionById.get(String(sessionId || ""));
    if (!session) return { cancelled: true };

    if (session.status === "WAITING") {
      session.status = "CANCELLED";
      session.updatedAt = Date.now();
    }
    if (activeSessionByKhu.get(session.maKhu) === session.sessionId) {
      activeSessionByKhu.delete(session.maKhu);
    }
    return { cancelled: true };
  },

  async khoaThe(user, maThe, lyDo) {
    const the = await TheRaVaoModel.findById(maThe);
    if (!the) {
      const err = new Error("Không tìm thấy thẻ.");
      err.statusCode = 404;
      throw err;
    }

    if (isQuanLy(user)) {
      const ref = await loadReferenceData();
      const ctx = resolveUserContext(the.MaND, ref);
      const allowed = ref.khuTros.some(
        (k) => Number(k.MaND) === getUserId(user) && Number(k.MaKhu) === Number(ctx.MaKhu)
      );
      if (!allowed) {
        const err = new Error("Bạn không có quyền khóa thẻ thuộc cơ sở khác.");
        err.statusCode = 403;
        throw err;
      }
    }

    await TheRaVaoModel.updateStatus(
      maThe,
      "BiKhoa",
      (lyDo || "Khóa thẻ bởi quản lý").trim()
    );
    return { maThe, trangThai: "BiKhoa" };
  },

  async xoaThe(user, maThe) {
    const the = await TheRaVaoModel.findById(maThe);
    if (!the) {
      const err = new Error("Không tìm thấy thẻ cần xóa.");
      err.statusCode = 404;
      throw err;
    }

    if (!["BiKhoa", "ThuHoi"].includes(the.TrangThai)) {
      const err = new Error("Chỉ được xóa thẻ khi thẻ đang ở trạng thái Bị khóa!");
      err.statusCode = 400;
      throw err;
    }

    if (isQuanLy(user)) {
      const ref = await loadReferenceData();
      const ctx = resolveUserContext(the.MaND, ref);
      const allowed = ref.khuTros.some(
        (k) => Number(k.MaND) === getUserId(user) && Number(k.MaKhu) === Number(ctx.MaKhu)
      );
      if (!allowed) {
        const err = new Error("Bạn không có quyền xóa thẻ thuộc cơ sở khác.");
        err.statusCode = 403;
        throw err;
      }
    }

    await LichSuTheModel.deleteByMaThe(maThe);
    await TheRaVaoModel.deleteById(maThe);

    return { maThe, deleted: true };
  },

  async getLichSuRaVao(user, { maKhu, tuNgay, denNgay, keyword } = {}) {
    const { data: cardsInScope, khuTroList } = await this.getDanhSachThe(user, { maKhu });
    const allowedKhuIds = new Set(khuTroList.map((k) => Number(k.MaKhu)));
    const canhBao = filterAlertsForScope(
      allowedKhuIds,
      isChuTro(user) ? maKhu : undefined
    );

    if (cardsInScope.length === 0) {
      return { data: [], khuTroList, canhBao };
    }

    const cardMap = new Map(cardsInScope.map((c) => [c.MaThe, c]));
    const maTheList = cardsInScope.map((c) => c.MaThe);
    const logs = await LichSuTheModel.findByMaTheList(maTheList, {
      tuNgay,
      denNgay,
      limit: 200,
    });

    const kw = (keyword || "").trim().toLowerCase();
    const data = logs
      .map((ls) => {
        const card = cardMap.get(ls.MaThe);
        return {
          MaLS: ls.MaLS,
          MaThe: ls.MaThe,
          NgayQuetThe: ls.NgayQuetThe,
          GioQuetThe: ls.GioQuetThe,
          MaND: card?.MaND,
          HoTen: card?.HoTen || "Chưa cập nhật",
          TenPhong: card?.TenPhong || null,
          MaKhu: card?.MaKhu || null,
          TenKhu: card?.TenKhu || null,
        };
      })
      .filter((item) => {
        if (!kw) return true;
        return `${item.HoTen} ${item.TenPhong || ""} ${item.TenKhu || ""}`
          .toLowerCase()
          .includes(kw);
      });

    return { data, khuTroList, canhBao };
  },
};

module.exports = TheRaVaoService;
````

## File: src/services/thongBao.service.js
````javascript
// server/src/services/thongBao.service.js
const ThongBaoModel = require("../app/models/thongBao.model");

const createError = (message, statusCode = 400) => {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
};

const ThongBaoService = {
  // Xác định quyền hạn & khu trọ được phép thao tác của người dùng
  async resolveUserPermission(user) {
    const maND = Number(user?.maND ?? user?.MaND);
    const quyen = user?.quyen ?? user?.Quyen ?? "";

    if (!maND) {
      throw createError("Không xác định được người dùng đăng nhập.", 401);
    }

    const isSupremeLandlord = quyen === "ChuTro" || quyen === "Admin";

    const khuTroList = isSupremeLandlord
      ? await ThongBaoModel.getAllKhuTro()
      : await ThongBaoModel.getKhuTroByManager(maND);

    const allowedKhuIds = khuTroList.map((k) => Number(k.MaKhu));

    return {
      maND,
      quyen,
      isSupremeLandlord,
      vaiTroHienThi: isSupremeLandlord ? "CHU_TRO_TONG" : "QUAN_LY_KHU",
      khuTroList,
      allowedKhuIds,
    };
  },

  // 1. Lấy dữ liệu khởi tạo cho trang Quản lý thông báo & Modal Soạn thông báo
  async getMetadata(user) {
    const perm = await this.resolveUserPermission(user);

    const [loaiThongBaoList, phongList, nguoiNhanList] = await Promise.all([
      ThongBaoModel.getLoaiThongBao(),
      ThongBaoModel.getPhongByKhuIds(perm.allowedKhuIds),
      ThongBaoModel.getSelectableRecipients({
        isSupremeLandlord: perm.isSupremeLandlord,
        allowedKhuIds: perm.allowedKhuIds,
        excludeMaND: perm.maND,
      }),
    ]);

    return {
      vaiTroHienThi: perm.vaiTroHienThi,
      isSupremeLandlord: perm.isSupremeLandlord,
      khuTroList: perm.khuTroList,
      phongList,
      loaiThongBaoList,
      nguoiNhanList,
    };
  },

  // 2. Tạo và phát thông báo (Tất cả mọi người / Theo khu / Theo phòng / 1 người / Nhiều người)
  async createThongBao(user, payload) {
    const perm = await this.resolveUserPermission(user);
    const {
      maLTB,
      tieuDe,
      noiDung,
      phamVi,
      maKhu,
      maPhong,
      nguoiNhanIds,
    } = payload || {};

    if (!maLTB || !tieuDe?.trim() || !noiDung?.trim()) {
      throw createError("Vui lòng nhập đầy đủ loại thông báo, tiêu đề và nội dung.");
    }

    let dsNguoiNhan = [];

    switch (phamVi) {
      case "TOAN_HE_THONG": {
        if (!perm.isSupremeLandlord) {
          throw createError(
            "Chỉ Chủ trọ mới có quyền phát thông báo toàn hệ thống.",
            403
          );
        }
        dsNguoiNhan = await ThongBaoModel.getAllSystemRecipientIds(perm.maND);
        break;
      }

      case "TAT_CA_QUAN_LY": {
        if (!perm.isSupremeLandlord) {
          throw createError(
            "Chỉ Chủ trọ mới có quyền gửi thông báo cho tất cả Quản lý.",
            403
          );
        }
        dsNguoiNhan = await ThongBaoModel.getAllManagerIds(perm.maND);
        break;
      }

      case "THEO_KHU": {
        const targetKhuIds = maKhu
          ? [Number(maKhu)]
          : perm.allowedKhuIds;

        const isAllowed = targetKhuIds.every((id) =>
          perm.allowedKhuIds.includes(id)
        );
        if (!isAllowed || targetKhuIds.length === 0) {
          throw createError(
            "Bạn không có quyền gửi thông báo cho khu trọ này.",
            403
          );
        }

        dsNguoiNhan = await ThongBaoModel.getTenantIdsByKhu(
          targetKhuIds,
          perm.maND
        );
        break;
      }

      case "THEO_PHONG": {
        if (!maPhong) {
          throw createError("Vui lòng chọn phòng nhận thông báo.");
        }
        dsNguoiNhan = await ThongBaoModel.getTenantIdsByPhong(
          Number(maPhong),
          perm.allowedKhuIds,
          perm.maND
        );
        break;
      }

      case "MOT_NGUOI":
      case "NHIEU_NGUOI": {
        const rawIds = Array.isArray(nguoiNhanIds) ? nguoiNhanIds : [];
        if (phamVi === "MOT_NGUOI" && rawIds.length !== 1) {
          throw createError("Vui lòng chọn đúng 1 người nhận thông báo.");
        }
        if (rawIds.length === 0) {
          throw createError("Vui lòng chọn ít nhất 1 người nhận thông báo.");
        }

        dsNguoiNhan = await ThongBaoModel.filterValidRecipientIds({
          targetIds: rawIds,
          isSupremeLandlord: perm.isSupremeLandlord,
          allowedKhuIds: perm.allowedKhuIds,
          excludeMaND: perm.maND,
        });
        break;
      }

      default:
        throw createError("Phạm vi nhận thông báo không hợp lệ.");
    }

    if (!dsNguoiNhan || dsNguoiNhan.length === 0) {
      throw createError(
        "Không tìm thấy người nhận hợp lệ trong phạm vi đã chọn."
      );
    }

    const thongBao = await ThongBaoModel.createThongBao({
      ndGui: perm.maND,
      maLTB: Number(maLTB),
      tieuDe: tieuDe.trim(),
      noiDung: noiDung.trim(),
      maTBGoc: null,
      dsNguoiNhan,
    });

    return { thongBao, dsNguoiNhan };
  },

  // 3. Tìm kiếm danh sách thông báo ở trang Quản lý
  async searchThongBao(user, query = {}) {
    const perm = await this.resolveUserPermission(user);
    return ThongBaoModel.searchThongBao({
      maND: perm.maND,
      isSupremeLandlord: perm.isSupremeLandlord,
      keyword: query.keyword || "",
      maLTB: query.maLTB || "",
      tab: query.tab || "da_gui",
    });
  },

  // 4. Lấy danh sách thông báo cá nhân (NotificationBell & Trang khách thuê)
  async getThongBaoCuaToi(user, query = {}) {
    const maND = Number(user?.maND ?? user?.MaND);
    if (!maND) {
      throw createError("Chưa đăng nhập.", 401);
    }

    const data = await ThongBaoModel.getThongBaoCuaToi(maND, {
      limit: query.limit,
      keyword: query.keyword,
      maLTB: query.maLTB,
      trangThai: query.trangThai,
      tab: query.tab,
    });

    const { thongTinPhong } =
      await ThongBaoModel.getThongTinPhongVaNguoiNhanCuaKhach(maND);

    return {
      ...data,
      thongTinPhong,
    };
  },

  // 5. Khách thuê gửi phản ánh / báo cáo sự cố
  async createPhanAnhKhachThue(user, body = {}) {
    const maND = Number(user?.maND ?? user?.MaND);
    if (!maND) {
      throw createError("Chưa đăng nhập.", 401);
    }

    const { maLTB, tieuDe, noiDung } = body;
    if (!tieuDe?.trim() || !noiDung?.trim()) {
      throw createError("Vui lòng nhập đầy đủ tiêu đề và nội dung phản ánh.");
    }

    const { thongTinPhong, recipients } =
      await ThongBaoModel.getThongTinPhongVaNguoiNhanCuaKhach(maND);

    if (!recipients || recipients.length === 0) {
      throw createError(
        "Không tìm thấy Ban quản lý để nhận phản ánh lúc này."
      );
    }

    const prefixRoom = thongTinPhong?.TenPhong
      ? `[${thongTinPhong.TenPhong} - ${thongTinPhong.TenKhu}] `
      : "";
    const finalTitle = tieuDe.trim().startsWith("[")
      ? tieuDe.trim()
      : `${prefixRoom}${tieuDe.trim()}`;

    const thongBao = await ThongBaoModel.createThongBao({
      ndGui: maND,
      maLTB: Number(maLTB) || 1,
      tieuDe: finalTitle,
      noiDung: noiDung.trim(),
      maTBGoc: null,
      dsNguoiNhan: recipients,
    });

    return {
      thongBao,
      dsNguoiNhan: recipients,
    };
  },

  // 6. Xem chi tiết thông báo & tự động đánh dấu đã đọc
  async getChiTietThongBao(user, maTB) {
    const maND = Number(user?.maND ?? user?.MaND);
    if (!maND || !maTB) {
      throw createError("Thông tin truy vấn không hợp lệ.");
    }

    await ThongBaoModel.markAsRead(maTB, maND);
    const detail = await ThongBaoModel.getChiTietThongBao(maTB, maND);
    if (!detail) {
      throw createError("Không tìm thấy thông báo.", 404);
    }

    return detail;
  },

  // 7. Trả lời thông báo
  async replyThongBao(user, maTB, body = {}) {
    const maND = Number(user?.maND ?? user?.MaND);
    const { noiDung } = body;

    if (!maND) {
      throw createError("Chưa đăng nhập.", 401);
    }
    if (!noiDung || !noiDung.trim()) {
      throw createError("Vui lòng nhập nội dung phản hồi.");
    }

    const target = await ThongBaoModel.getThongBaoById(maTB);
    if (!target) {
      throw createError("Thông báo không tồn tại hoặc đã bị xóa.", 404);
    }

    const rootMaTB = target.MaTBGoc || target.MaTB;
    const { root, recipients } = await ThongBaoModel.getReplyRecipients(
      rootMaTB,
      maTB,
      maND
    );

    if (!root) {
      throw createError("Không tìm thấy thông báo gốc.", 404);
    }

    const replyTitle = root.TieuDe.startsWith("Re:")
      ? root.TieuDe
      : `Re: ${root.TieuDe}`;

    const phanHoi = await ThongBaoModel.createThongBao({
      ndGui: maND,
      maLTB: root.MaLTB,
      tieuDe: replyTitle,
      noiDung: noiDung.trim(),
      maTBGoc: rootMaTB,
      dsNguoiNhan: recipients,
    });

    return {
      phanHoi,
      rootMaTB,
      dsNguoiNhan: recipients,
    };
  },

  // 8. Đánh dấu đã đọc 1 thông báo
  async markAsRead(user, maTB) {
    const maND = Number(user?.maND ?? user?.MaND);
    if (!maND || !maTB) {
      throw createError("Dữ liệu không hợp lệ.");
    }
    await ThongBaoModel.markAsRead(maTB, maND);
    return { MaTB: maTB, TrangThai: "DaDoc" };
  },

  // 9. Đánh dấu đã đọc tất cả
  async markAllAsRead(user) {
    const maND = Number(user?.maND ?? user?.MaND);
    if (!maND) {
      throw createError("Chưa đăng nhập.", 401);
    }
    const updatedCount = await ThongBaoModel.markAllAsRead(maND);
    return { updatedCount };
  },

  // 10. Xóa thông báo
  async deleteThongBao(user, maTB) {
    const perm = await this.resolveUserPermission(user);
    const target = await ThongBaoModel.getThongBaoById(maTB);

    if (!target) {
      throw createError("Thông báo không tồn tại.", 404);
    }

    if (!perm.isSupremeLandlord && Number(target.NDGui) !== perm.maND) {
      throw createError("Bạn chỉ có quyền xóa thông báo do chính mình gửi.", 403);
    }

    await ThongBaoModel.deleteThongBao(maTB);
    return { MaTB: maTB };
  },
};

module.exports = ThongBaoService;
````

## File: src/utils/crypto.util.js
````javascript
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const env = require('../app/config/env.config');

const TEN_TK_DOMAIN = '@thexomtro.com.vn';
const PII_ENCRYPTED_FIELDS = ['CCCD', 'SDT', 'Email', 'NoiCap', 'DiaChi'];

// ============================================================================
// 1. MÃ HÓA 2 CHIỀU AES-256-CBC CHO THÔNG TIN CÁ NHÂN (ThongTinCaNhan)
// ============================================================================
const ALGORITHM = 'aes-256-cbc';

const getAesSecretKey = () => {
  if (!env.aesSecretKey) {
    throw new Error('Thiếu biến môi trường AES_SECRET_KEY trong .env');
  }
  return crypto
    .createHash('sha256')
    .update(String(env.aesSecretKey))
    .digest('base64')
    .substring(0, 32);
};

// Kiểm tra chuỗi đã ở định dạng bản mã AES (32 ký tự hex IV : chuỗi hex cipher)
const isAesEncrypted = (value) =>
  typeof value === 'string' && /^[a-f0-9]{32}:[a-f0-9]+$/i.test(value.trim());

const encryptAES = (plainText) => {
  if (plainText === null || plainText === undefined || plainText === '') {
    return plainText;
  }
  const text = String(plainText);
  if (isAesEncrypted(text)) return text; // Chống mã hóa lặp 2 lần

  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv(ALGORITHM, Buffer.from(getAesSecretKey()), iv);
  let encrypted = cipher.update(text, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  return `${iv.toString('hex')}:${encrypted}`;
};

const decryptAES = (cipherText) => {
  if (!cipherText || !isAesEncrypted(String(cipherText))) {
    return cipherText;
  }
  try {
    const [ivHex, encryptedHex] = String(cipherText).trim().split(':');
    const iv = Buffer.from(ivHex, 'hex');
    const decipher = crypto.createDecipheriv(ALGORITHM, Buffer.from(getAesSecretKey()), iv);
    let decrypted = decipher.update(encryptedHex, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
  } catch (error) {
    return cipherText;
  }
};

// ============================================================================
// 2. BLIND INDEX (HMAC-SHA256) CHO CCCD, SDT, EMAIL
// ============================================================================
const getPiiHmacSecret = () => {
  const secret = env.piiHmacSecret || process.env.PII_HMAC_SECRET || env.aesSecretKey;
  if (!secret) {
    throw new Error('Thiếu biến môi trường PII_HMAC_SECRET trong .env');
  }
  return String(secret);
};

const normalizePiiValue = (rawValue, type) => {
  if (rawValue === null || rawValue === undefined) return '';
  let val = String(rawValue).trim();
  if (!val) return '';

  if (type === 'email') {
    return val.toLowerCase();
  }
  if (type === 'sdt') {
    val = val.replace(/\D/g, '');
    if (val.startsWith('84') && val.length === 11) {
      val = `0${val.slice(2)}`;
    }
    return val;
  }
  if (type === 'cccd') {
    return val.replace(/\D/g, '');
  }
  return val;
};

const hashPII = (rawValue, type = 'generic') => {
  const normalized = normalizePiiValue(rawValue, type);
  if (!normalized) return null;
  return crypto
    .createHmac('sha256', getPiiHmacSecret())
    .update(`${type}:${normalized}`)
    .digest('hex');
};

// Giải mã tập trung 1 bản ghi hoặc mảng bản ghi trước khi trả về Frontend
const decryptPiiRow = (row) => {
  if (!row || typeof row !== 'object') return row;
  const cloned = { ...row };
  for (const field of PII_ENCRYPTED_FIELDS) {
    if (cloned[field]) {
      cloned[field] = decryptAES(cloned[field]);
    }
  }
  // Xóa các cột Hash nội bộ khỏi response gửi lên giao diện
  delete cloned.CCCDHash;
  delete cloned.SDTHash;
  delete cloned.EmailHash;
  return cloned;
};

const decryptPiiList = (rows) =>
  Array.isArray(rows) ? rows.map(decryptPiiRow) : decryptPiiRow(rows);

// ============================================================================
// 3. SINH & CHUẨN HÓA TÊN TÀI KHOẢN (TenTK: xt + YY + 4 số + @thexomtro.com.vn)
// ============================================================================
const getCurrentYear2Digits = () => String(new Date().getFullYear()).slice(-2);

// Sinh ngẫu nhiên 4 số từ 0005 đến 9999 (tránh dải 0000 - 0004 của Chủ trọ & Quản lý)
const generateRandomTenTK = (year2Digits = getCurrentYear2Digits(), digitLength = 4) => {
  const min = digitLength === 4 ? 5 : Math.pow(10, digitLength - 1);
  const max = Math.pow(10, digitLength);
  const randomNumber = crypto.randomInt(min, max);
  const code = String(randomNumber).padStart(digitLength, '0');
  return `xt${year2Digits}${code}${TEN_TK_DOMAIN}`;
};

// Chuẩn hóa ô đăng nhập: chấp nhận gõ hoa/thường và không cần gõ đuôi @thexomtro.com.vn
const normalizeLoginTenTK = (input) => {
  const clean = String(input || '').trim().toLowerCase();
  if (!clean) return '';
  return clean.includes('@') ? clean : `${clean}${TEN_TK_DOMAIN}`;
};

// ============================================================================
// 4. BCRYPT CHO MẬT KHẨU TÀI KHOẢN & MẬT KHẨU CỬA
// ============================================================================
const hashPassword = async (plainPassword) => {
  const salt = await bcrypt.genSalt(10);
  return bcrypt.hash(String(plainPassword), salt);
};

const comparePassword = async (plainPassword, hashedPassword) => {
  if (!plainPassword || !hashedPassword) return false;
  return bcrypt.compare(String(plainPassword), hashedPassword);
};

// ============================================================================
// 5. HMAC-SHA256 CHO MaMoCua (NFC) & TheRaVao.GiaTri (RFID)
// ============================================================================
const getAccessHmacSecret = () => {
  const secret = process.env.ACCESS_HMAC_SECRET || env.aesSecretKey;
  if (!secret) {
    throw new Error('Thiếu biến môi trường ACCESS_HMAC_SECRET trong .env');
  }
  return String(secret);
};

const normalizeAccessCode = (rawValue) => {
  if (!rawValue) return '';
  return String(rawValue).trim().toUpperCase();
};

const hashAccessCode = (rawValue) => {
  const normalized = normalizeAccessCode(rawValue);
  if (!normalized) return null;
  return crypto
    .createHmac('sha256', getAccessHmacSecret())
    .update(normalized)
    .digest('hex');
};

const buildCardGiaTriHash = (uid, secret) => {
  const cleanUid = normalizeAccessCode(uid);
  const cleanSecret = String(secret || '').trim();
  if (!cleanUid || !cleanSecret) return null;
  const uidHash = hashAccessCode(cleanUid);
  const pairHash = crypto
    .createHmac('sha256', getAccessHmacSecret())
    .update(`${cleanUid}|${cleanSecret}`)
    .digest('hex');
  return `${uidHash}|${pairHash}`;
};

const isSha256Hex = (value) =>
  typeof value === 'string' && /^[a-f0-9]{64}$/i.test(value);

const isHashedCardGiaTri = (value) =>
  typeof value === 'string' && /^[a-f0-9]{64}(\|[a-f0-9]{64})?$/i.test(value);

const isBcryptHash = (value) =>
  typeof value === 'string' && /^\$2[aby]\$\d{2}\$.{53}$/.test(value);

module.exports = {
  TEN_TK_DOMAIN,
  PII_ENCRYPTED_FIELDS,
  isAesEncrypted,
  encryptAES,
  decryptAES,
  normalizePiiValue,
  hashPII,
  decryptPiiRow,
  decryptPiiList,
  generateRandomTenTK,
  normalizeLoginTenTK,
  hashPassword,
  comparePassword,
  normalizeAccessCode,
  hashAccessCode,
  buildCardGiaTriHash,
  isSha256Hex,
  isHashedCardGiaTri,
  isBcryptHash,
};
````
