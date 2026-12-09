// server/src/app/models/thanhToan.model.js
const db = require('../../database/db');

const SELECT_THANH_TOAN = `
  MaTT,
  MaHD,
  NguoiXacNhan,
  DATE_FORMAT(NgayTT, '%Y-%m-%d %H:%i:%s') AS NgayTT,
  SoTien,
  PhuongThuc,
  OrderCode,
  MinhChung,
  GhiChu,
  TrangThai
`;

const ThanhToanModel = {
  // 1. Lấy tất cả giao dịch thanh toán
  getAll: async (conn = db) => {
    const [rows] = await conn.execute(
      `SELECT ${SELECT_THANH_TOAN}
       FROM ThanhToan
       ORDER BY NgayTT DESC, MaTT DESC`
    );
    return rows;
  },

  // 2. Lấy chi tiết 1 giao dịch theo MaTT
  getById: async (maTT, conn = db) => {
    const [rows] = await conn.execute(
      `SELECT ${SELECT_THANH_TOAN}
       FROM ThanhToan
       WHERE MaTT = ?
       LIMIT 1`,
      [Number(maTT)]
    );
    return rows[0] || null;
  },

  // 3. Lấy danh sách giao dịch của 1 hóa đơn (MaHD)
  getByMaHD: async (maHD, conn = db) => {
    const [rows] = await conn.execute(
      `SELECT ${SELECT_THANH_TOAN}
       FROM ThanhToan
       WHERE MaHD = ?
       ORDER BY NgayTT DESC, MaTT DESC`,
      [Number(maHD)]
    );
    return rows;
  },

  // 4. Lấy danh sách giao dịch theo danh sách MaHD
  getByMaHDList: async (maHDList = [], conn = db) => {
    if (!Array.isArray(maHDList) || maHDList.length === 0) return [];
    const ids = maHDList.map(Number).filter((id) => Number.isInteger(id) && id > 0);
    if (ids.length === 0) return [];

    const placeholders = ids.map(() => '?').join(',');
    const [rows] = await conn.execute(
      `SELECT ${SELECT_THANH_TOAN}
       FROM ThanhToan
       WHERE MaHD IN (${placeholders})
       ORDER BY NgayTT DESC, MaTT DESC`,
      ids
    );
    return rows;
  },

  // 5. Tìm giao dịch theo mã OrderCode của PayOS (Ưu tiên dòng ChoXacNhan trước, sau đó mới nhất)
  findByPayOSOrderCode: async (orderCode, conn = db) => {
    const numericOrderCode = Number(orderCode);
    const token = `[PAYOS:${orderCode}]`;
    const [rows] = await conn.execute(
      `SELECT ${SELECT_THANH_TOAN}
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
  findSuccessByReference: async (reference, conn = db) => {
    if (!reference) return null;
    const [rows] = await conn.execute(
      `SELECT MaTT, MaHD, NguoiXacNhan, SoTien, OrderCode, MinhChung, TrangThai
       FROM ThanhToan
       WHERE MinhChung = ?
         AND TrangThai IN ('ThanhCong', 'DaThanhToan', 'DaXacNhan')
       LIMIT 1`,
      [String(reference).trim()]
    );
    return rows[0] || null;
  },

  // 6. Tính tổng số tiền đã thanh toán thành công của 1 MaHD
  getTotalPaidByMaHD: async (maHD, conn = db) => {
    const [rows] = await conn.execute(
      `SELECT COALESCE(SUM(SoTien), 0) AS TongDaTra
       FROM ThanhToan
       WHERE MaHD = ? AND TrangThai IN ('ThanhCong', 'DaThanhToan', 'DaXacNhan')`,
      [Number(maHD)]
    );
    return Number(rows[0]?.TongDaTra || 0);
  },

  // 7. Tạo mới giao dịch thanh toán (hỗ trợ NguoiXacNhan trong V2-Clean)
  create: async (
    {
      MaHD,
      NguoiXacNhan = null,
      NgayTT = null,
      SoTien,
      PhuongThuc,
      OrderCode = null,
      orderCode = null,
      MinhChung = null,
      GhiChu = null,
      TrangThai = 'ChoXacNhan',
    },
    conn = db
  ) => {
    const rawOrderCode =
      OrderCode !== null && OrderCode !== undefined ? OrderCode : orderCode;
    const finalOrderCode =
      rawOrderCode !== null &&
      rawOrderCode !== undefined &&
      String(rawOrderCode).trim() !== ''
        ? Number(rawOrderCode)
        : null;

    const resolvedApprover =
      NguoiXacNhan !== null &&
      NguoiXacNhan !== undefined &&
      Number(NguoiXacNhan) > 0
        ? Number(NguoiXacNhan)
        : null;

    const safeGhiChu = GhiChu ? String(GhiChu).slice(0, 250) : null;

    if (NgayTT) {
      const [result] = await conn.execute(
        `INSERT INTO ThanhToan
          (MaHD, NguoiXacNhan, NgayTT, SoTien, PhuongThuc, OrderCode, MinhChung, GhiChu, TrangThai)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          Number(MaHD),
          resolvedApprover,
          NgayTT,
          Math.round(Number(SoTien) || 0),
          String(PhuongThuc).trim(),
          finalOrderCode,
          MinhChung || null,
          safeGhiChu,
          TrangThai,
        ]
      );
      return result.insertId;
    }

    const [result] = await conn.execute(
      `INSERT INTO ThanhToan
        (MaHD, NguoiXacNhan, NgayTT, SoTien, PhuongThuc, OrderCode, MinhChung, GhiChu, TrangThai)
       VALUES (?, ?, NOW(), ?, ?, ?, ?, ?, ?)`,
      [
        Number(MaHD),
        resolvedApprover,
        Math.round(Number(SoTien) || 0),
        String(PhuongThuc).trim(),
        finalOrderCode,
        MinhChung || null,
        safeGhiChu,
        TrangThai,
      ]
    );
    return result.insertId;
  },

  // 8. Cập nhật trạng thái, NguoiXacNhan, SoTien, OrderCode và ghi chú/minh chứng của giao dịch
  updateStatus: async (
    maTT,
    {
      TrangThai,
      NguoiXacNhan,
      SoTien,
      OrderCode,
      orderCode,
      GhiChu,
      MinhChung,
      NgayTT = false,
    },
    conn = db
  ) => {
    const fields = ['TrangThai = ?'];
    const params = [TrangThai];

    if (NguoiXacNhan !== undefined) {
      fields.push('NguoiXacNhan = ?');
      params.push(
        NguoiXacNhan !== null && Number(NguoiXacNhan) > 0
          ? Number(NguoiXacNhan)
          : null
      );
    }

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
    const [result] = await conn.execute(
      `UPDATE ThanhToan SET ${fields.join(', ')} WHERE MaTT = ?`,
      params
    );
    return result.affectedRows > 0;
  },

  // 9. Ghi nhận 1 giao dịch PayOS về tiền (Gạch nợ 1 phần/đủ & khóa Transaction chống cộng đúp Webhook/Polling)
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
    const cleanRef = String(
      reference || `PAYOS-${cleanOrderCode}-${cleanAmount}`
    ).trim();

    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      // Khóa dòng HoaDon để chống Race Condition giữa Webhook và Auto-Polling
      const [rows] = await conn.execute(
        `SELECT MaHD, TongTien, TienDaTra FROM HoaDon WHERE MaHD = ? FOR UPDATE`,
        [Number(maHD)]
      );
      const hoaDonRow = rows[0] || null;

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
        await conn.execute(
          `UPDATE ThanhToan
           SET TrangThai = 'ThanhCong',
               NguoiXacNhan = NULL,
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
        const [ins] = await conn.execute(
          `INSERT INTO ThanhToan
            (MaHD, NguoiXacNhan, NgayTT, SoTien, PhuongThuc, OrderCode, MinhChung, GhiChu, TrangThai)
           VALUES (?, NULL, NOW(), ?, 'ChuyenKhoan', ?, ?, ?, 'ThanhCong')`,
          [Number(maHD), cleanAmount, cleanOrderCode, cleanRef, safeGhiChu]
        );
        recordedMaTT = ins.insertId;

        if (pendingRow) {
          const nextPendingAmount = Math.max(
            0,
            Math.round(Number(orderAmountRemaining) || 0)
          );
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
        `UPDATE HoaDon SET TienDaTra = ? WHERE MaHD = ?`,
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
  cleanupDuplicatePendingPayOS: async (maHD, keepMaTT = null, conn = db) => {
    if (keepMaTT) {
      await conn.execute(
        `DELETE FROM ThanhToan
         WHERE MaHD = ?
           AND PhuongThuc = 'ChuyenKhoan'
           AND TrangThai = 'ChoXacNhan'
           AND (OrderCode IS NOT NULL OR GhiChu LIKE '%[PAYOS:%')
           AND MaTT <> ?`,
        [Number(maHD), Number(keepMaTT)]
      );
    } else {
      await conn.execute(
        `DELETE FROM ThanhToan
         WHERE MaHD = ?
           AND PhuongThuc = 'ChuyenKhoan'
           AND TrangThai = 'ChoXacNhan'
           AND (OrderCode IS NOT NULL OR GhiChu LIKE '%[PAYOS:%')`,
        [Number(maHD)]
      );
    }
  },

  // 11. Xóa an toàn giao dịch thanh toán (Transaction + SELECT ... FOR UPDATE)
  deleteSafe: async (maTT) => {
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      const [ttRows] = await conn.execute(
        `SELECT MaTT, MaHD, TrangThai, PhuongThuc, OrderCode
         FROM ThanhToan
         WHERE MaTT = ?
         FOR UPDATE`,
        [Number(maTT)]
      );
      const tx = ttRows[0] || null;
      if (!tx) {
        await conn.rollback();
        return {
          ok: false,
          status: 404,
          message: 'Không tìm thấy giao dịch thanh toán cần xóa.',
        };
      }

      // Khóa dòng HoaDon liên quan để đồng bộ nhất quán
      await conn.execute(
        `SELECT MaHD FROM HoaDon WHERE MaHD = ? FOR UPDATE`,
        [Number(tx.MaHD)]
      );

      const status = String(tx.TrangThai || '').trim();
      if (['ThanhCong', 'DaThanhToan', 'DaXacNhan'].includes(status)) {
        await conn.rollback();
        return {
          ok: false,
          status: 409,
          code: 'CONFLICT_REFERENCED',
          message:
            'Không thể xóa giao dịch thanh toán đã được xác nhận thành công nhằm bảo toàn lịch sử đối soát và số dư công nợ hóa đơn.',
        };
      }

      if (status === 'ChoXacNhan' && tx.OrderCode) {
        await conn.rollback();
        return {
          ok: false,
          status: 409,
          code: 'CONFLICT_REFERENCED',
          message:
            'Không thể xóa trực tiếp liên kết thanh toán PayOS đang chờ giao dịch. Vui lòng hủy liên kết thanh toán hoặc chờ giao dịch hết hiệu lực.',
        };
      }

      const [delRes] = await conn.execute(
        `DELETE FROM ThanhToan WHERE MaTT = ?`,
        [Number(maTT)]
      );

      // Đồng bộ lại TienDaTra trên HoaDon cho chắc chắn
      const [sumRows] = await conn.execute(
        `SELECT COALESCE(SUM(SoTien), 0) AS TongDaTra
         FROM ThanhToan
         WHERE MaHD = ? AND TrangThai IN ('ThanhCong', 'DaThanhToan', 'DaXacNhan')`,
        [Number(tx.MaHD)]
      );
      await conn.execute(
        `UPDATE HoaDon SET TienDaTra = ? WHERE MaHD = ?`,
        [Math.round(Number(sumRows[0]?.TongDaTra || 0)), Number(tx.MaHD)]
      );

      await conn.commit();
      return {
        ok: delRes.affectedRows > 0,
        status: 200,
        message: 'Đã xóa bản ghi giao dịch thanh toán thành công.',
      };
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  },

  // 12. Xóa trực tiếp (chỉ dùng nội bộ trong Transaction)
  delete: async (maTT, conn = db) => {
    const [result] = await conn.execute(
      `DELETE FROM ThanhToan WHERE MaTT = ?`,
      [Number(maTT)]
    );
    return result.affectedRows > 0;
  },
};

module.exports = ThanhToanModel;