// server/src/app/models/chiTietHoaDonDichVu.model.js
const db = require('../../database/db');

const SELECT_FIELDS = `
  MaCTHD,
  MaHD,
  MaDV,
  TenDV,
  DonViTinh,
  DonGiaApDung,
  SoLuong,
  ThanhTien
`;

const ChiTietHoaDonDichVuModel = {
  // 1. Lấy toàn bộ bản ghi chi tiết dịch vụ hóa đơn
  getAll: async (conn = db) => {
    const [rows] = await conn.execute(
      `SELECT ${SELECT_FIELDS}
       FROM ChiTietHoaDonDichVu
       ORDER BY MaCTHD ASC`
    );
    return rows;
  },

  // 2. Lấy danh sách khoản dịch vụ đã chốt của 1 hóa đơn
  getByMaHD: async (maHD, conn = db) => {
    const [rows] = await conn.execute(
      `SELECT ${SELECT_FIELDS}
       FROM ChiTietHoaDonDichVu
       WHERE MaHD = ?
       ORDER BY MaCTHD ASC`,
      [Number(maHD)]
    );
    return rows;
  },

  // 3. Lấy danh sách khoản dịch vụ theo nhiều MaHD
  getByMaHDList: async (maHDList = [], conn = db) => {
    if (!Array.isArray(maHDList) || maHDList.length === 0) return [];
    const ids = maHDList.map(Number).filter((id) => Number.isInteger(id) && id > 0);
    if (ids.length === 0) return [];

    const placeholders = ids.map(() => '?').join(',');
    const [rows] = await conn.execute(
      `SELECT ${SELECT_FIELDS}
       FROM ChiTietHoaDonDichVu
       WHERE MaHD IN (${placeholders})
       ORDER BY MaCTHD ASC`,
      ids
    );
    return rows;
  },

  // 4. Kiểm tra dịch vụ (MaDV) đã được lưu trong hóa đơn nào chưa
  countByMaDV: async (maDV, conn = db) => {
    const [rows] = await conn.execute(
      `SELECT COUNT(*) AS Total
       FROM ChiTietHoaDonDichVu
       WHERE MaDV = ?`,
      [Number(maDV)]
    );
    return Number(rows[0]?.Total || 0);
  },

  // 5. Thêm 1 dòng chụp dịch vụ cho hóa đơn
  create: async (
    {
      MaHD,
      MaDV = null,
      TenDV,
      DonViTinh = 'Tháng',
      DonGiaApDung = 0,
      SoLuong = 1,
      ThanhTien = null,
    },
    conn = db
  ) => {
    const donGia = Math.round(Number(DonGiaApDung) || 0);
    const qty = Math.max(0, Number(SoLuong) || 0);
    const total =
      ThanhTien !== null && ThanhTien !== undefined
        ? Math.round(Number(ThanhTien) || 0)
        : Math.round(donGia * qty);

    const [result] = await conn.execute(
      `INSERT INTO ChiTietHoaDonDichVu
        (MaHD, MaDV, TenDV, DonViTinh, DonGiaApDung, SoLuong, ThanhTien)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        Number(MaHD),
        MaDV !== null && MaDV !== undefined ? Number(MaDV) : null,
        String(TenDV || '').trim(),
        String(DonViTinh || 'Tháng').trim(),
        donGia,
        qty,
        total,
      ]
    );
    return result.insertId;
  },

  // 6. Thêm hàng loạt dòng chụp dịch vụ cho 1 hóa đơn
  createBulk: async (maHD, items = [], conn = db) => {
    if (!Array.isArray(items) || items.length === 0) return 0;
    let count = 0;
    for (const item of items) {
      if (!item || !String(item.TenDV || '').trim()) continue;
      await ChiTietHoaDonDichVuModel.create(
        {
          MaHD: Number(maHD),
          MaDV: item.MaDV ?? null,
          TenDV: item.TenDV,
          DonViTinh: item.DonViTinh || 'Tháng',
          DonGiaApDung: item.DonGiaApDung ?? item.DonGia ?? 0,
          SoLuong: item.SoLuong ?? 1,
          ThanhTien: item.ThanhTien ?? null,
        },
        conn
      );
      count += 1;
    }
    return count;
  },

  // 7. Đồng bộ lại toàn bộ dòng chụp dịch vụ của 1 hóa đơn
  replaceByMaHD: async (maHD, items = [], conn = db) => {
    await conn.execute(`DELETE FROM ChiTietHoaDonDichVu WHERE MaHD = ?`, [
      Number(maHD),
    ]);
    return ChiTietHoaDonDichVuModel.createBulk(maHD, items, conn);
  },

  // 8. Xóa an toàn 1 dòng chi tiết dịch vụ và cập nhật lại tổng tiền hóa đơn
  deleteSafe: async (maCTHD) => {
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      const [ctRows] = await conn.execute(
        `SELECT MaCTHD, MaHD, TenDV
         FROM ChiTietHoaDonDichVu
         WHERE MaCTHD = ?
         FOR UPDATE`,
        [Number(maCTHD)]
      );
      const item = ctRows[0] || null;
      if (!item) {
        await conn.rollback();
        return {
          ok: false,
          status: 404,
          message: 'Không tìm thấy khoản dịch vụ trên hóa đơn.',
        };
      }

      const [hdRows] = await conn.execute(
        `SELECT MaHD, TienPhong, TienDien, TienNuoc, TienPhatSinh, TienDaTra
         FROM HoaDon
         WHERE MaHD = ?
         FOR UPDATE`,
        [Number(item.MaHD)]
      );
      const hoaDon = hdRows[0] || null;
      if (!hoaDon) {
        await conn.rollback();
        return {
          ok: false,
          status: 404,
          message: 'Không tìm thấy hóa đơn chứa khoản dịch vụ này.',
        };
      }

      const [ttRows] = await conn.execute(
        `SELECT TrangThai FROM ThanhToan WHERE MaHD = ? FOR UPDATE`,
        [Number(item.MaHD)]
      );
      const hasBlockedTx =
        Number(hoaDon.TienDaTra) > 0 ||
        ttRows.some((t) =>
          ['ThanhCong', 'DaThanhToan', 'DaXacNhan', 'ChoXacNhan'].includes(
            String(t.TrangThai)
          )
        );

      if (hasBlockedTx) {
        await conn.rollback();
        return {
          ok: false,
          status: 409,
          code: 'CONFLICT_REFERENCED',
          message: `Không thể xóa khoản dịch vụ "${item.TenDV}" vì hóa đơn này đã phát sinh hoặc đang có giao dịch thanh toán chờ xác nhận.`,
        };
      }

      await conn.execute(`DELETE FROM ChiTietHoaDonDichVu WHERE MaCTHD = ?`, [
        Number(maCTHD),
      ]);

      // Tính lại TienPhuPhi và TongTien cho HoaDon
      const [sumRows] = await conn.execute(
        `SELECT COALESCE(SUM(ThanhTien), 0) AS TongPhuPhi
         FROM ChiTietHoaDonDichVu
         WHERE MaHD = ?`,
        [Number(item.MaHD)]
      );
      const newTienPhuPhi = Math.round(Number(sumRows[0]?.TongPhuPhi || 0));
      const newTongTien =
        Math.round(Number(hoaDon.TienPhong) || 0) +
        Math.round(Number(hoaDon.TienDien) || 0) +
        Math.round(Number(hoaDon.TienNuoc) || 0) +
        newTienPhuPhi +
        Math.round(Number(hoaDon.TienPhatSinh) || 0);

      await conn.execute(
        `UPDATE HoaDon SET TienPhuPhi = ?, TongTien = ? WHERE MaHD = ?`,
        [newTienPhuPhi, newTongTien, Number(item.MaHD)]
      );

      await conn.commit();
      return {
        ok: true,
        status: 200,
        message: 'Đã xóa khoản dịch vụ khỏi hóa đơn thành công.',
      };
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  },

  // 9. Xóa toàn bộ dịch vụ của 1 hóa đơn (dùng nội bộ trong Transaction)
  deleteByMaHD: async (maHD, conn = db) => {
    const [result] = await conn.execute(
      `DELETE FROM ChiTietHoaDonDichVu WHERE MaHD = ?`,
      [Number(maHD)]
    );
    return result.affectedRows;
  },
};

module.exports = ChiTietHoaDonDichVuModel;