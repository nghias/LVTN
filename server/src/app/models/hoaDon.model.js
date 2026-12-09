// server/src/app/models/hoaDon.model.js
const db = require('../../database/db');

const SELECT_HOA_DON = `
  SELECT
    hd.MaHD,
    hd.MaCS,
    hd.MaHDT,
    hdt.MaPhong,
    hd.MaGia,
    hd.SoNgayO,
    hd.TienPhong,
    hd.TienDien,
    hd.TienNuoc,
    hd.TienPhuPhi,
    hd.TienPhatSinh,
    hd.TongTien,
    hd.TienDaTra,
    DATE_FORMAT(hd.NgayTinh, '%Y-%m-%d') AS NgayTinh,
    hd.GhiChu
  FROM HoaDon hd
  LEFT JOIN HopDongThue hdt ON hd.MaHDT = hdt.MaHDT
`;

const HoaDonModel = {
  // 1. Lấy toàn bộ danh sách hóa đơn (sắp xếp mới nhất lên đầu)
  getAll: async (conn = db) => {
    const [rows] = await conn.execute(
      `${SELECT_HOA_DON}
       ORDER BY hd.NgayTinh DESC, hd.MaHD DESC`
    );
    return rows;
  },

  // 2. Lấy chi tiết 1 hóa đơn theo MaHD
  getById: async (maHD, conn = db) => {
    const [rows] = await conn.execute(
      `${SELECT_HOA_DON}
       WHERE hd.MaHD = ?
       LIMIT 1`,
      [Number(maHD)]
    );
    return rows[0] || null;
  },

  // 3. Lấy danh sách hóa đơn theo MaHDT (Hợp đồng thuê)
  getByMaHDT: async (maHDT, conn = db) => {
    const [rows] = await conn.execute(
      `${SELECT_HOA_DON}
       WHERE hd.MaHDT = ?
       ORDER BY hd.NgayTinh DESC, hd.MaHD DESC`,
      [Number(maHDT)]
    );
    return rows;
  },

  // 4. Kiểm tra phòng/hợp đồng đã có hóa đơn trong tháng (YYYY-MM) chưa
  getByPhongAndMonth: async (maPhong, thangNam, conn = db) => {
    const ky = String(thangNam || '').trim().slice(0, 7);
    if (!ky) return null;

    const [rows] = await conn.execute(
      `SELECT hd.MaHD, hd.MaCS, hd.MaHDT, hdt.MaPhong,
              DATE_FORMAT(hd.NgayTinh, '%Y-%m-%d') AS NgayTinh
       FROM HoaDon hd
       INNER JOIN HopDongThue hdt ON hd.MaHDT = hdt.MaHDT
       LEFT JOIN ChiSoDienNuoc cs ON hd.MaCS = cs.MaCS
       WHERE hdt.MaPhong = ?
         AND (DATE_FORMAT(hd.NgayTinh, '%Y-%m') = ? OR DATE_FORMAT(cs.NgayGhi, '%Y-%m') = ?)
       LIMIT 1`,
      [Number(maPhong), ky, ky]
    );
    return rows[0] || null;
  },

  // 5. Kiểm tra hợp đồng (MaHDT) đã có hóa đơn trong tháng (YYYY-MM) chưa
  getByMaHDTAndMonth: async (maHDT, thangNam, conn = db) => {
    const ky = String(thangNam || '').trim().slice(0, 7);
    if (!ky) return null;

    const [rows] = await conn.execute(
      `SELECT hd.MaHD, hd.MaCS, hd.MaHDT, hdt.MaPhong,
              DATE_FORMAT(hd.NgayTinh, '%Y-%m-%d') AS NgayTinh
       FROM HoaDon hd
       LEFT JOIN HopDongThue hdt ON hd.MaHDT = hdt.MaHDT
       LEFT JOIN ChiSoDienNuoc cs ON hd.MaCS = cs.MaCS
       WHERE hd.MaHDT = ?
         AND (DATE_FORMAT(hd.NgayTinh, '%Y-%m') = ? OR DATE_FORMAT(cs.NgayGhi, '%Y-%m') = ?)
       LIMIT 1`,
      [Number(maHDT), ky, ky]
    );
    return rows[0] || null;
  },

  // 6. Kiểm tra chỉ số điện nước (MaCS) đã được lập hóa đơn chưa
  getByMaCS: async (maCS, conn = db) => {
    const [rows] = await conn.execute(
      `${SELECT_HOA_DON}
       WHERE hd.MaCS = ?
       LIMIT 1`,
      [Number(maCS)]
    );
    return rows[0] || null;
  },

  // 7. Lấy danh sách hóa đơn theo danh sách mã phòng (Phục vụ Quản lý, Khách thuê & Thống kê)
  getByRoomIds: async (roomIds = [], conn = db) => {
    const ids = (Array.isArray(roomIds) ? roomIds : [roomIds])
      .map(Number)
      .filter((id) => Number.isInteger(id) && id > 0);

    if (ids.length === 0) return [];

    const placeholders = ids.map(() => '?').join(',');
    const [rows] = await conn.execute(
      `${SELECT_HOA_DON}
       WHERE hdt.MaPhong IN (${placeholders})
       ORDER BY hd.NgayTinh DESC, hd.MaHD DESC`,
      ids
    );
    return rows;
  },

  // 8. Tạo hóa đơn mới (Schema V2-Clean: gắn MaHDT, SoNgayO, GhiChu)
  create: async (data, conn = db) => {
    const {
      MaCS,
      MaHDT,
      MaGia,
      SoNgayO = 30,
      TienPhong,
      TienDien,
      TienNuoc,
      TienPhuPhi,
      TienPhatSinh,
      TongTien,
      TienDaTra = 0,
      NgayTinh,
      GhiChu = null,
    } = data;

    const [result] = await conn.execute(
      `INSERT INTO HoaDon
        (MaCS, MaHDT, MaGia, SoNgayO, TienPhong, TienDien, TienNuoc, TienPhuPhi, TienPhatSinh, TongTien, TienDaTra, NgayTinh, GhiChu)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        MaCS !== null && MaCS !== undefined ? Number(MaCS) : null,
        Number(MaHDT),
        Number(MaGia),
        Math.max(1, Number(SoNgayO) || 30),
        Number(TienPhong) || 0,
        Number(TienDien) || 0,
        Number(TienNuoc) || 0,
        Number(TienPhuPhi) || 0,
        Number(TienPhatSinh) || 0,
        Number(TongTien) || 0,
        Number(TienDaTra) || 0,
        NgayTinh,
        GhiChu ? String(GhiChu).trim().slice(0, 255) : null,
      ]
    );
    return result.insertId;
  },

  // 9. Cập nhật hóa đơn (Khi sửa chỉ số điện nước, số ngày ở, phí dịch vụ hoặc phí phát sinh)
  update: async (maHD, data, conn = db) => {
    const {
      SoNgayO,
      TienPhong,
      TienDien,
      TienNuoc,
      TienPhuPhi,
      TienPhatSinh,
      TongTien,
      NgayTinh,
      GhiChu,
    } = data;

    const fields = [
      'TienPhong = ?',
      'TienDien = ?',
      'TienNuoc = ?',
      'TienPhuPhi = ?',
      'TienPhatSinh = ?',
      'TongTien = ?',
      'NgayTinh = ?',
    ];
    const params = [
      Number(TienPhong) || 0,
      Number(TienDien) || 0,
      Number(TienNuoc) || 0,
      Number(TienPhuPhi) || 0,
      Number(TienPhatSinh) || 0,
      Number(TongTien) || 0,
      NgayTinh,
    ];

    if (SoNgayO !== undefined && SoNgayO !== null) {
      fields.push('SoNgayO = ?');
      params.push(Math.max(1, Number(SoNgayO) || 30));
    }
    if (GhiChu !== undefined) {
      fields.push('GhiChu = ?');
      params.push(GhiChu ? String(GhiChu).trim().slice(0, 255) : null);
    }

    params.push(Number(maHD));
    const [result] = await conn.execute(
      `UPDATE HoaDon SET ${fields.join(', ')} WHERE MaHD = ?`,
      params
    );
    return result.affectedRows > 0;
  },

  // 10. Đồng bộ số tiền đã trả (TienDaTra) của hóa đơn
  updateTienDaTra: async (maHD, tienDaTra, conn = db) => {
    const [result] = await conn.execute(
      `UPDATE HoaDon SET TienDaTra = ? WHERE MaHD = ?`,
      [Math.max(0, Math.round(Number(tienDaTra) || 0)), Number(maHD)]
    );
    return result.affectedRows > 0;
  },

  // 11. Xóa an toàn có kiểm tra ràng buộc (Transaction + SELECT ... FOR UPDATE)
  deleteSafe: async (maHD) => {
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      // Khóa dòng HoaDon cần xóa
      const [hdRows] = await conn.execute(
        `SELECT MaHD, TienDaTra, DATE_FORMAT(NgayTinh, '%m/%Y') AS KyHoaDon
         FROM HoaDon
         WHERE MaHD = ?
         FOR UPDATE`,
        [Number(maHD)]
      );
      const hoaDon = hdRows[0] || null;
      if (!hoaDon) {
        await conn.rollback();
        return {
          ok: false,
          status: 404,
          message: 'Không tìm thấy hóa đơn cần xóa.',
        };
      }

      // Kiểm tra các giao dịch ThanhToan gắn với hóa đơn này
      const [ttRows] = await conn.execute(
        `SELECT TrangThai, SoTien
         FROM ThanhToan
         WHERE MaHD = ?
         FOR UPDATE`,
        [Number(maHD)]
      );

      const hasSuccessPayment =
        Number(hoaDon.TienDaTra) > 0 ||
        ttRows.some((t) =>
          ['ThanhCong', 'DaThanhToan', 'DaXacNhan'].includes(String(t.TrangThai))
        );

      if (hasSuccessPayment) {
        await conn.rollback();
        return {
          ok: false,
          status: 409,
          code: 'CONFLICT_REFERENCED',
          message: `Không thể xóa hóa đơn kỳ ${hoaDon.KyHoaDon} vì đã phát sinh giao dịch thanh toán thành công. Vui lòng giữ nguyên hóa đơn để bảo toàn lịch sử đối soát công nợ.`,
        };
      }

      const hasPendingPayment = ttRows.some(
        (t) => String(t.TrangThai) === 'ChoXacNhan'
      );
      if (hasPendingPayment) {
        await conn.rollback();
        return {
          ok: false,
          status: 409,
          code: 'CONFLICT_REFERENCED',
          message: `Không thể xóa hóa đơn kỳ ${hoaDon.KyHoaDon} vì đang có giao dịch thanh toán chờ xác nhận. Vui lòng từ chối hoặc hủy giao dịch đang chờ trước khi xóa hóa đơn.`,
        };
      }

      if (ttRows.length > 0) {
        await conn.rollback();
        return {
          ok: false,
          status: 409,
          code: 'CONFLICT_REFERENCED',
          message: `Không thể xóa hóa đơn kỳ ${hoaDon.KyHoaDon} vì đã có lịch sử giao dịch thanh toán liên kết. Vui lòng chỉnh sửa nội dung hóa đơn thay vì xóa.`,
        };
      }

      // Sạch ràng buộc -> Xóa bảng con chụp chi tiết trước rồi xóa cứng HoaDon trong cùng Transaction
      await conn.execute(
        `DELETE FROM ChiTietHoaDonDichVu WHERE MaHD = ?`,
        [Number(maHD)]
      );
      await conn.execute(
        `DELETE FROM PhatSinh WHERE MaHD = ?`,
        [Number(maHD)]
      );
      const [delRes] = await conn.execute(
        `DELETE FROM HoaDon WHERE MaHD = ?`,
        [Number(maHD)]
      );

      await conn.commit();
      return {
        ok: delRes.affectedRows > 0,
        status: 200,
        message: 'Đã xóa hóa đơn thành công.',
      };
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  },

  // 12. Xóa trực tiếp (chỉ dùng nội bộ trong Transaction)
  delete: async (maHD, conn = db) => {
    const [result] = await conn.execute(
      `DELETE FROM HoaDon WHERE MaHD = ?`,
      [Number(maHD)]
    );
    return result.affectedRows > 0;
  },
};

module.exports = HoaDonModel;