// server/src/app/models/phatSinh.model.js
const db = require('../../database/db');

const PhatSinhModel = {
  // 1. Lấy tất cả khoản phí phát sinh
  getAll: async (conn = db) => {
    const [rows] = await conn.execute(
      `SELECT MaPS, MaHD, TenPS, Gia, GhiChu
       FROM PhatSinh
       ORDER BY MaPS ASC`
    );
    return rows;
  },

  // 2. Lấy chi tiết 1 khoản phát sinh theo MaPS
  getById: async (maPS, conn = db) => {
    const [rows] = await conn.execute(
      `SELECT MaPS, MaHD, TenPS, Gia, GhiChu
       FROM PhatSinh
       WHERE MaPS = ?
       LIMIT 1`,
      [Number(maPS)]
    );
    return rows[0] || null;
  },

  // 3. Lấy danh sách phí phát sinh của 1 hóa đơn
  getByMaHD: async (maHD, conn = db) => {
    const [rows] = await conn.execute(
      `SELECT MaPS, MaHD, TenPS, Gia, GhiChu
       FROM PhatSinh
       WHERE MaHD = ?
       ORDER BY MaPS ASC`,
      [Number(maHD)]
    );
    return rows;
  },

  // 4. Lấy danh sách phí phát sinh theo nhiều MaHD
  getByMaHDList: async (maHDList = [], conn = db) => {
    if (!Array.isArray(maHDList) || maHDList.length === 0) return [];
    const ids = maHDList.map(Number).filter((id) => Number.isInteger(id) && id > 0);
    if (ids.length === 0) return [];

    const placeholders = ids.map(() => '?').join(',');
    const [rows] = await conn.execute(
      `SELECT MaPS, MaHD, TenPS, Gia, GhiChu
       FROM PhatSinh
       WHERE MaHD IN (${placeholders})
       ORDER BY MaPS ASC`,
      ids
    );
    return rows;
  },

  // 5. Thêm 1 khoản phí phát sinh
  create: async ({ MaHD, TenPS, Gia, GhiChu }, conn = db) => {
    const [result] = await conn.execute(
      `INSERT INTO PhatSinh (MaHD, TenPS, Gia, GhiChu)
       VALUES (?, ?, ?, ?)`,
      [
        Number(MaHD),
        String(TenPS || '').trim(),
        Math.round(Number(Gia) || 0),
        GhiChu ? String(GhiChu).trim().slice(0, 255) : null,
      ]
    );
    return result.insertId;
  },

  // 6. Thêm hàng loạt phí phát sinh cho 1 hóa đơn
  createBulk: async (maHD, items = [], conn = db) => {
    if (!Array.isArray(items) || items.length === 0) return 0;
    let count = 0;
    for (const item of items) {
      if (!item || !String(item.TenPS || '').trim()) continue;
      await PhatSinhModel.create(
        {
          MaHD: Number(maHD),
          TenPS: item.TenPS,
          Gia: item.Gia ?? 0,
          GhiChu: item.GhiChu ?? null,
        },
        conn
      );
      count += 1;
    }
    return count;
  },

  // 7. Xóa an toàn 1 khoản phát sinh có kiểm tra ràng buộc (Transaction + SELECT ... FOR UPDATE)
  deleteSafe: async (maPS) => {
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      const [psRows] = await conn.execute(
        `SELECT MaPS, MaHD, TenPS, Gia
         FROM PhatSinh
         WHERE MaPS = ?
         FOR UPDATE`,
        [Number(maPS)]
      );
      const ps = psRows[0] || null;
      if (!ps) {
        await conn.rollback();
        return {
          ok: false,
          status: 404,
          message: 'Không tìm thấy khoản phí phát sinh cần xóa.',
        };
      }

      const [hdRows] = await conn.execute(
        `SELECT MaHD, TienPhong, TienDien, TienNuoc, TienPhuPhi, TienDaTra
         FROM HoaDon
         WHERE MaHD = ?
         FOR UPDATE`,
        [Number(ps.MaHD)]
      );
      const hoaDon = hdRows[0] || null;
      if (!hoaDon) {
        await conn.rollback();
        return {
          ok: false,
          status: 404,
          message: 'Không tìm thấy hóa đơn liên kết với khoản phát sinh này.',
        };
      }

      const [ttRows] = await conn.execute(
        `SELECT TrangThai FROM ThanhToan WHERE MaHD = ? FOR UPDATE`,
        [Number(ps.MaHD)]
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
          message: `Không thể xóa khoản phát sinh "${ps.TenPS}" vì hóa đơn liên quan đã phát sinh thanh toán hoặc đang có giao dịch chờ xác nhận. Vui lòng giữ nguyên để bảo toàn đối soát.`,
        };
      }

      await conn.execute(`DELETE FROM PhatSinh WHERE MaPS = ?`, [Number(maPS)]);

      // Tính lại TienPhatSinh và TongTien cho HoaDon
      const [sumRows] = await conn.execute(
        `SELECT COALESCE(SUM(Gia), 0) AS TongPhatSinh
         FROM PhatSinh
         WHERE MaHD = ?`,
        [Number(ps.MaHD)]
      );
      const newTienPhatSinh = Math.round(Number(sumRows[0]?.TongPhatSinh || 0));
      const newTongTien =
        Math.round(Number(hoaDon.TienPhong) || 0) +
        Math.round(Number(hoaDon.TienDien) || 0) +
        Math.round(Number(hoaDon.TienNuoc) || 0) +
        Math.round(Number(hoaDon.TienPhuPhi) || 0) +
        newTienPhatSinh;

      await conn.execute(
        `UPDATE HoaDon SET TienPhatSinh = ?, TongTien = ? WHERE MaHD = ?`,
        [newTienPhatSinh, newTongTien, Number(ps.MaHD)]
      );

      await conn.commit();
      return {
        ok: true,
        status: 200,
        message: 'Đã xóa khoản phí phát sinh thành công.',
      };
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  },

  // 8. Xóa toàn bộ phí phát sinh của 1 hóa đơn (Phục vụ đồng bộ khi Sửa hoặc Xóa hóa đơn)
  deleteByMaHD: async (maHD, conn = db) => {
    const [result] = await conn.execute(
      `DELETE FROM PhatSinh WHERE MaHD = ?`,
      [Number(maHD)]
    );
    return result.affectedRows;
  },
};

module.exports = PhatSinhModel;