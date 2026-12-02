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