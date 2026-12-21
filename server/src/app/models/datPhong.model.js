// server/src/app/models/datPhong.model.js
const db = require("../../database/db");
const { decryptAES } = require("../../utils/crypto.util");

const safeDecrypt = (value) => {
  if (value === null || value === undefined || value === "") return value;
  const str = String(value).trim();
  if (!str.includes(":")) return str;
  try {
    return decryptAES(str) || str;
  } catch {
    return str;
  }
};

const decryptBookingContacts = (row) => {
  if (!row || typeof row !== "object") return row;

  return {
    ...row,
    SDT: row.SDT ? safeDecrypt(row.SDT) : row.SDT,
    Email: row.Email ? safeDecrypt(row.Email) : row.Email,
    SDTQuanLy: row.SDTQuanLy ? safeDecrypt(row.SDTQuanLy) : row.SDTQuanLy,
    EmailQuanLy: row.EmailQuanLy
      ? safeDecrypt(row.EmailQuanLy)
      : row.EmailQuanLy,
    SDTChuTro: row.SDTChuTro ? safeDecrypt(row.SDTChuTro) : row.SDTChuTro,
    EmailChuTro: row.EmailChuTro
      ? safeDecrypt(row.EmailChuTro)
      : row.EmailChuTro,
  };
};

// Chuẩn hóa PhuongThuc về đúng ENUM('TienMat','ChuyenKhoan','ViDienTu') trên TiDB
const normalizePhuongThuc = (value, fallback = "ChuyenKhoan") => {
  const raw = String(value || "").trim();
  if (["TienMat", "ChuyenKhoan", "ViDienTu"].includes(raw)) return raw;
  const lower = raw.toLowerCase();
  if (lower.includes("tienmat") || lower.includes("tiền mặt")) return "TienMat";
  if (
    lower.includes("vi") ||
    lower.includes("momo") ||
    lower.includes("zalo")
  ) {
    return "ViDienTu";
  }
  return fallback;
};

// Truy vấn chi tiết đơn đặt phòng, tổng hợp ThuCoc & HoanCoc từ GiaoDichDatCoc
// Dùng ROW_NUMBER() trong derived table để tránh subquery lồng trong JOIN ... ON trên TiDB Cloud
const SELECT_BOOKING_DETAIL_SQL = `
  SELECT
    dp.MaDP,
    dp.MaTraCuu,
    dp.TokenTraCuu,
    dp.MaPhong,
    dp.MaHDT,
    dp.HoTenKhach,
    dp.SDT,
    dp.Email,
    DATE_FORMAT(dp.NgayHenXem, '%Y-%m-%d %H:%i:%s') AS NgayHenXem,
    dp.GhiChu,
    dp.SoTienCocYeuCau AS SoTienCoc,
    dp.SoTienCocYeuCau,
    DATE_FORMAT(dp.ThoiGianTao, '%Y-%m-%d %H:%i:%s') AS ThoiGianTao,
    DATE_FORMAT(gd_thu.ThoiGianHetHanQR, '%Y-%m-%d %H:%i:%s') AS ThoiGianHetHanQR,
    TIMESTAMPDIFF(SECOND, NOW(), gd_thu.ThoiGianHetHanQR) AS SecondsRemainingQR,
    DATE_FORMAT(dp.ThoiGianHetHanGiu, '%Y-%m-%d %H:%i:%s') AS ThoiGianHetHanGiu,
    dp.TrangThai,

    gd_thu.MaGD AS MaGDThuCoc,
    gd_thu.OrderCode AS OrderCode,
    gd_thu.SoTien AS SoTienThucThu,
    gd_thu.TrangThai AS TrangThaiThuCoc,
    CASE
      WHEN gd_thu.TrangThai = 'ThanhCong'
      THEN DATE_FORMAT(COALESCE(gd_thu.ThoiGianHoanTat, gd_thu.ThoiGianTao), '%Y-%m-%d %H:%i:%s')
      ELSE NULL
    END AS ThoiGianThanhToan,

    gd_hoan.MaGD AS MaGDHoanCoc,
    gd_hoan.PhuongThuc AS PhuongThucHoan,
    COALESCE(gd_hoan.SoTien, 0) AS SoTienHoan,
    DATE_FORMAT(COALESCE(gd_hoan.ThoiGianHoanTat, gd_hoan.ThoiGianTao), '%Y-%m-%d %H:%i:%s') AS ThoiGianHoanCoc,
    COALESCE(gd_hoan.GhiChu, gd_thu.GhiChu) AS GhiChuHoanCoc,
    gd_hoan.NguoiXuLy AS NguoiXuLy,
    CASE
      WHEN gd_hoan.MaGD IS NULL THEN NULL
      WHEN gd_hoan.NguoiXuLy IS NULL THEN 'Hệ thống'
      ELSE COALESCE(xl_tt.HoTen, xl_nd.TenTK)
    END AS TenNguoiXuLy,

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
    COALESCE(NULLIF(ql_tt.Email, ''), ql_nd.TenTK) AS EmailQuanLy,
    (
      SELECT ap.DuongDan
      FROM AnhPhong ap
      WHERE ap.MaPhong = p.MaPhong
      ORDER BY ap.AnhChinh DESC, ap.MaAnh ASC
      LIMIT 1
    ) AS AnhDaiDienPhong
  FROM DatPhong dp
  INNER JOIN Phong p ON dp.MaPhong = p.MaPhong
  INNER JOIN KhuTro k ON p.MaKhu = k.MaKhu
  LEFT JOIN (
    SELECT
      MaGD,
      MaDP,
      OrderCode,
      SoTien,
      PhuongThuc,
      ThoiGianTao,
      ThoiGianHetHanQR,
      ThoiGianHoanTat,
      TrangThai,
      GhiChu,
      NguoiXuLy,
      ROW_NUMBER() OVER (
        PARTITION BY MaDP
        ORDER BY (TrangThai = 'ThanhCong') DESC, MaGD DESC
      ) AS rn
    FROM GiaoDichDatCoc
    WHERE LoaiGD = 'ThuCoc'
  ) gd_thu ON gd_thu.MaDP = dp.MaDP AND gd_thu.rn = 1
  LEFT JOIN (
    SELECT
      MaGD,
      MaDP,
      PhuongThuc,
      SoTien,
      ThoiGianTao,
      ThoiGianHoanTat,
      TrangThai,
      GhiChu,
      NguoiXuLy,
      ROW_NUMBER() OVER (
        PARTITION BY MaDP
        ORDER BY MaGD DESC
      ) AS rn
    FROM GiaoDichDatCoc
    WHERE LoaiGD = 'HoanCoc' AND TrangThai = 'ThanhCong'
  ) gd_hoan ON gd_hoan.MaDP = dp.MaDP AND gd_hoan.rn = 1
  LEFT JOIN NguoiDung ql_nd ON k.MaND = ql_nd.MaND
  LEFT JOIN ThongTinCaNhan ql_tt ON k.MaND = ql_tt.MaND
  LEFT JOIN NguoiDung xl_nd ON gd_hoan.NguoiXuLy = xl_nd.MaND
  LEFT JOIN ThongTinCaNhan xl_tt ON gd_hoan.NguoiXuLy = xl_tt.MaND
`;

const DatPhongModel = {
  // 1. Lấy thông tin phòng + khu trọ + trạng thái giữ cọc dẫn xuất (không dùng Phong.TrangThai = 'DaDatCoc')
  getPhongWithKhuById: async (maPhong) => {
    const sql = `
      SELECT
        p.MaPhong,
        p.MaKhu,
        p.TenPhong,
        p.DienTich,
        p.Gia,
        p.TrangThai,
        k.TenKhu,
        k.DiaChi,
        k.TrangThai AS TrangThaiKhu,
        k.MaND AS MaQuanLyKhu,
        COALESCE(tt.HoTen, nd.TenTK) AS TenQuanLy,
        tt.SDT AS SDTQuanLy,
        COALESCE(NULLIF(tt.Email, ''), nd.TenTK) AS EmailQuanLy,
        EXISTS (
          SELECT 1
          FROM HopDongThue hd
          WHERE hd.MaPhong = p.MaPhong
            AND hd.TrangThai = 'ConHieuLuc'
        ) AS CoHopDongHieuLuc,
        EXISTS (
          SELECT 1
          FROM DatPhong dp_act
          WHERE dp_act.MaPhong = p.MaPhong
            AND dp_act.TrangThai = 'DaDatCoc'
            AND (dp_act.ThoiGianHetHanGiu IS NULL OR dp_act.ThoiGianHetHanGiu > NOW())
        ) AS DangDuocGiuCoc,
        EXISTS (
          SELECT 1
          FROM DatPhong dp_chot
          WHERE dp_chot.MaPhong = p.MaPhong
            AND dp_chot.TrangThai = 'DaHoanCoc_ChotThue'
            AND dp_chot.MaHDT IS NULL
        ) AS DangChoLapHopDong
      FROM Phong p
      INNER JOIN KhuTro k ON p.MaKhu = k.MaKhu
      LEFT JOIN NguoiDung nd ON k.MaND = nd.MaND
      LEFT JOIN ThongTinCaNhan tt ON k.MaND = tt.MaND
      WHERE p.MaPhong = ?
      LIMIT 1
    `;
    const [rows] = await db.execute(sql, [Number(maPhong)]);
    if (!rows[0]) return null;

    const row = decryptBookingContacts(rows[0]);
    const coHopDongHieuLuc = Boolean(Number(row.CoHopDongHieuLuc));
    const dangDuocGiuCoc = Boolean(Number(row.DangDuocGiuCoc));
    const dangChoLapHopDong = Boolean(Number(row.DangChoLapHopDong));

    let trangThaiHienThi = row.TrangThai;
    if (
      String(row.TrangThai).trim() === "Trong" &&
      (dangDuocGiuCoc || dangChoLapHopDong)
    ) {
      trangThaiHienThi = "DaDatCoc";
    }

    return {
      ...row,
      CoHopDongHieuLuc: coHopDongHieuLuc,
      DangDuocGiuCoc: dangDuocGiuCoc,
      DangChoLapHopDong: dangChoLapHopDong,
      TrangThaiHienThi: trangThaiHienThi,
    };
  },

  // 2. Lấy cấu hình tài khoản ngân hàng & PayOS của Chủ trọ (tương thích MaTTTT ?? MaTT + giải mã AES-256)
  getPayOSConfig: async () => {
    const sql = `
      SELECT tt.*
      FROM ThongTinThanhToan tt
      INNER JOIN NguoiDung nd ON tt.MaND = nd.MaND
      ORDER BY (nd.MaND = 1) DESC, (nd.Quyen = 'ChuTro') DESC
      LIMIT 1
    `;
    const [rows] = await db.execute(sql);
    const row = rows[0];
    if (!row) return null;

    const id = row.MaTTTT ?? row.MaTT ?? null;
    return {
      ...row,
      MaTTTT: id,
      MaTT: id,
      PayosClientId: row.PayosClientId ? safeDecrypt(row.PayosClientId) : "",
      PayosApiKey: row.PayosApiKey ? safeDecrypt(row.PayosApiKey) : "",
      PayosChecksumKey: row.PayosChecksumKey
        ? safeDecrypt(row.PayosChecksumKey)
        : "",
    };
  },

  // 3. Tạo mới đơn DatPhong + giao dịch ThuCoc ban đầu (ChoThanhToan) trong cùng Transaction
  // KHÔNG khóa phòng ở bước tạo QR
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
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      const [dpRes] = await conn.execute(
        `INSERT INTO DatPhong (
           MaTraCuu, TokenTraCuu, MaPhong, MaHDT, HoTenKhach, SDT, Email,
           NgayHenXem, GhiChu, SoTienCocYeuCau,
           ThoiGianTao, ThoiGianHetHanGiu, TrangThai
         )
         VALUES (
           ?, ?, ?, NULL, ?, ?, ?,
           ?, ?, ?,
           NOW(), NULL, 'ChoThanhToan'
         )`,
        [
          MaTraCuu,
          TokenTraCuu,
          Number(MaPhong),
          HoTenKhach,
          SDT,
          Email,
          NgayHenXem,
          GhiChu,
          Number(SoTienCoc),
        ],
      );

      const maDP = dpRes.insertId;

      await conn.execute(
        `INSERT INTO GiaoDichDatCoc (
           MaDP, LoaiGD, OrderCode, SoTien, PhuongThuc,
           ThoiGianTao, ThoiGianHetHanQR, ThoiGianHoanTat,
           TrangThai, GhiChu, NguoiXuLy
         )
         VALUES (
           ?, 'ThuCoc', ?, ?, 'ChuyenKhoan',
           NOW(), DATE_ADD(NOW(), INTERVAL ? MINUTE), NULL,
           'ChoThanhToan', ?, NULL
         )`,
        [
          maDP,
          Number(OrderCode),
          Number(SoTienCoc),
          Number(QrExpireMinutes),
          `Khởi tạo yêu cầu thu cọc PayOS cho đơn ${MaTraCuu}`,
        ],
      );

      await conn.commit();
      return maDP;
    } catch (error) {
      await conn.rollback();
      throw error;
    } finally {
      conn.release();
    }
  },

  // 4. Lấy chi tiết đơn đặt phòng theo MaDP
  getById: async (maDP) => {
    const sql = `${SELECT_BOOKING_DETAIL_SQL} WHERE dp.MaDP = ? LIMIT 1`;
    const [rows] = await db.execute(sql, [Number(maDP)]);
    return rows[0] ? decryptBookingContacts(rows[0]) : null;
  },

  // 5. Lấy chi tiết đơn đặt phòng theo OrderCode (tra cứu qua GiaoDichDatCoc)
  getByOrderCode: async (orderCode) => {
    const sql = `
      ${SELECT_BOOKING_DETAIL_SQL}
      INNER JOIN GiaoDichDatCoc gd_lookup
        ON gd_lookup.MaDP = dp.MaDP
       AND gd_lookup.OrderCode = ?
      LIMIT 1
    `;
    const [rows] = await db.execute(sql, [Number(orderCode)]);
    return rows[0] ? decryptBookingContacts(rows[0]) : null;
  },

  // 6. Lấy chi tiết đơn đặt phòng theo MaTraCuu
  getByMaTraCuu: async (maTraCuu) => {
    const sql = `${SELECT_BOOKING_DETAIL_SQL} WHERE dp.MaTraCuu = ? LIMIT 1`;
    const [rows] = await db.execute(sql, [String(maTraCuu).trim()]);
    return rows[0] ? decryptBookingContacts(rows[0]) : null;
  },

  // 7. Hủy đơn ChoThanhToan (khi gọi PayOS lỗi hoặc hủy thủ công) + đánh dấu giao dịch ThuCoc là DaHuy
  markAsCancelled: async (maDP, ghiChu = null) => {
    const id = Number(maDP);
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      const [result] = await conn.execute(
        `UPDATE DatPhong
         SET TrangThai = 'DaHuy'
         WHERE MaDP = ? AND TrangThai = 'ChoThanhToan'`,
        [id],
      );

      if (result.affectedRows > 0) {
        await conn.execute(
          `UPDATE GiaoDichDatCoc
           SET TrangThai = 'DaHuy',
               ThoiGianHoanTat = NOW(),
               GhiChu = COALESCE(?, GhiChu)
           WHERE MaDP = ?
             AND LoaiGD = 'ThuCoc'
             AND TrangThai = 'ChoThanhToan'`,
          [ghiChu ? String(ghiChu).trim() : null, id],
        );
      }

      await conn.commit();
      return result.affectedRows > 0;
    } catch (error) {
      await conn.rollback();
      throw error;
    } finally {
      conn.release();
    }
  },

  // 8. TRANSACTION XÁC NHẬN THANH TOÁN TỰ ĐỘNG (Idempotent + Chống Race Condition)
  // KHÔNG cập nhật Phong.TrangThai sang 'DaDatCoc'; khóa dòng Phong và kiểm tra giữ chỗ dẫn xuất
  confirmPaymentTransaction: async (
    orderCode,
    { holdHours = 168, paidAmount = null, overpaidNote = null } = {},
  ) => {
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      const [gdRows] = await conn.execute(
        `SELECT MaGD, MaDP, SoTien, TrangThai
         FROM GiaoDichDatCoc
         WHERE OrderCode = ? AND LoaiGD = 'ThuCoc'
         FOR UPDATE`,
        [Number(orderCode)],
      );

      const txRow = gdRows[0];
      if (!txRow) {
        await conn.rollback();
        return { found: false };
      }

      const [dpRows] = await conn.execute(
        `SELECT * FROM DatPhong WHERE MaDP = ? FOR UPDATE`,
        [Number(txRow.MaDP)],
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

      // Khóa dòng phòng để chống 2 khách thanh toán cùng lúc (Race Condition)
      const [roomRows] = await conn.execute(
        `SELECT MaPhong, MaKhu, TenPhong, TrangThai
         FROM Phong
         WHERE MaPhong = ?
         FOR UPDATE`,
        [Number(booking.MaPhong)],
      );
      const room = roomRows[0];

      if (!room) {
        await conn.rollback();
        throw new Error(`Không tìm thấy phòng MaPhong=${booking.MaPhong}`);
      }

      // Kiểm tra hợp đồng đang hiệu lực & đơn giữ cọc hợp lệ khác trên cùng phòng
      const [[activeHdRows], [activeDpRows]] = await Promise.all([
        conn.execute(
          `SELECT COUNT(*) AS cnt
           FROM HopDongThue
           WHERE MaPhong = ? AND TrangThai = 'ConHieuLuc'`,
          [Number(booking.MaPhong)],
        ),
        conn.execute(
          `SELECT COUNT(*) AS cnt
           FROM DatPhong
           WHERE MaPhong = ?
             AND MaDP != ?
             AND (
               (TrangThai = 'DaDatCoc' AND (ThoiGianHetHanGiu IS NULL OR ThoiGianHetHanGiu > NOW()))
               OR (TrangThai = 'DaHoanCoc_ChotThue' AND MaHDT IS NULL)
             )`,
          [Number(booking.MaPhong), Number(booking.MaDP)],
        ),
      ]);

      const isRoomAvailable =
        String(room.TrangThai).trim() === "Trong" &&
        Number(activeHdRows[0]?.cnt || 0) === 0 &&
        Number(activeDpRows[0]?.cnt || 0) === 0;

      const finalPaidAmount =
        paidAmount !== null &&
        paidAmount !== undefined &&
        Number(paidAmount) > 0
          ? Math.round(Number(paidAmount))
          : Number(booking.SoTienCocYeuCau ?? booking.SoTienCoc ?? 0);

      let outcome = "DaDatCoc";

      if (isRoomAvailable) {
        const [updateDp] = await conn.execute(
          `UPDATE DatPhong
           SET TrangThai = 'DaDatCoc',
               ThoiGianHetHanGiu = GREATEST(
                 DATE_ADD(NOW(), INTERVAL ? HOUR),
                 COALESCE(TIMESTAMP(DATE(NgayHenXem), '23:59:59'), NOW())
               ),
               GhiChu = CASE
                 WHEN ? IS NULL OR TRIM(?) = '' THEN GhiChu
                 WHEN GhiChu IS NULL OR TRIM(GhiChu) = '' THEN ?
                 ELSE CONCAT(GhiChu, ' | ', ?)
               END
           WHERE MaDP = ? AND TrangThai = 'ChoThanhToan'`,
          [
            Number(holdHours),
            overpaidNote,
            overpaidNote,
            overpaidNote,
            overpaidNote,
            Number(booking.MaDP),
          ],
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

        const txNote = overpaidNote
          ? `Thanh toán PayOS thành công (${overpaidNote})`
          : "Thanh toán cọc PayOS thành công";

        await conn.execute(
          `UPDATE GiaoDichDatCoc
           SET SoTien = ?,
               ThoiGianHoanTat = NOW(),
               TrangThai = 'ThanhCong',
               GhiChu = ?
           WHERE MaGD = ?`,
          [finalPaidAmount, txNote, Number(txRow.MaGD)],
        );

        outcome = "DaDatCoc";
      } else {
        const dupReason = `Trùng lặp thanh toán do phòng ${room.TenPhong} đã có người giữ chỗ/thuê (${room.TrangThai}), chờ hoàn 100% tiền cọc${
          overpaidNote ? ` | ${overpaidNote}` : ""
        }`;

        const [updateDup] = await conn.execute(
          `UPDATE DatPhong
           SET TrangThai = 'TrungLapCanHoan',
               ThoiGianHetHanGiu = NULL,
               GhiChu = CASE
                 WHEN GhiChu IS NULL OR TRIM(GhiChu) = '' THEN ?
                 ELSE CONCAT(GhiChu, ' | ', ?)
               END
           WHERE MaDP = ? AND TrangThai = 'ChoThanhToan'`,
          [dupReason, dupReason, Number(booking.MaDP)],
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

        // Tiền đã thực sự vào tài khoản PayOS -> vẫn ghi nhận ThuCoc = ThanhCong để đối soát hoàn cọc
        await conn.execute(
          `UPDATE GiaoDichDatCoc
           SET SoTien = ?,
               ThoiGianHoanTat = NOW(),
               TrangThai = 'ThanhCong',
               GhiChu = ?
           WHERE MaGD = ?`,
          [finalPaidAmount, dupReason, Number(txRow.MaGD)],
        );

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

  // 9. TRANSACTION XÁC NHẬN HOÀN CỌC / XÁC NHẬN MẤT CỌC (ChotThue | KhongThue | TrungLap | MatCoc)
  confirmRefundTransaction: async ({
    maDP,
    ketQua,
    phuongThucHoan,
    ghiChuHoanCoc,
    nguoiXuLy,
    maHDT = null,
  }) => {
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      const [dpRows] = await conn.execute(
        `SELECT
           dp.*,
           COALESCE(CURDATE() >= DATE(dp.NgayHenXem), 1) AS IsViewingDateReached,
           (
             (dp.ThoiGianHetHanGiu IS NOT NULL AND dp.ThoiGianHetHanGiu <= NOW())
             OR (dp.ThoiGianHetHanGiu IS NULL AND DATE_ADD(dp.ThoiGianTao, INTERVAL 7 DAY) <= NOW())
           ) AS IsOverdue7Days
         FROM DatPhong dp
         WHERE dp.MaDP = ?
         FOR UPDATE`,
        [Number(maDP)],
      );
      const booking = dpRows[0];

      if (!booking) {
        await conn.rollback();
        return { error: "NOT_FOUND" };
      }

      const isViewingDateReached = Boolean(
        Number(booking.IsViewingDateReached),
      );
      const isOverdue7Days = Boolean(Number(booking.IsOverdue7Days));

      // Chống xử lý trùng nếu đơn đã từng hoàn cọc thành công
      const [existingRefund] = await conn.execute(
        `SELECT MaGD FROM GiaoDichDatCoc
         WHERE MaDP = ? AND LoaiGD = 'HoanCoc' AND TrangThai = 'ThanhCong'
         LIMIT 1`,
        [Number(maDP)],
      );
      if (existingRefund.length > 0) {
        await conn.rollback();
        return {
          error: "INVALID_STATUS",
          currentStatus: booking.TrangThai,
          message: "Đơn đặt phòng này đã có giao dịch hoàn cọc thành công.",
        };
      }

      // Nhánh mới: Xác nhận mất cọc sau 7 ngày (khách không đến xem nhà)
      if (ketQua === "MatCoc") {
        if (booking.TrangThai !== "DaDatCoc") {
          await conn.rollback();
          return {
            error: "INVALID_STATUS",
            currentStatus: booking.TrangThai,
            message:
              "Chỉ đơn đang giữ phòng đã quá hạn 7 ngày mới có thể xác nhận mất cọc.",
          };
        }

        if (!isOverdue7Days) {
          await conn.rollback();
          return {
            error: "INVALID_STATUS",
            currentStatus: booking.TrangThai,
            message:
              "Chưa quá thời hạn giữ phòng 7 ngày, chưa thể xác nhận mất cọc.",
          };
        }

        const forfeitNote =
          ghiChuHoanCoc ||
          "Quá 7 ngày khách không đến xem phòng — Quản lý xác nhận mất cọc";

        await conn.execute(
          `UPDATE DatPhong
           SET TrangThai = 'QuaHanMatCoc',
               GhiChu = CASE
                 WHEN GhiChu IS NULL OR TRIM(GhiChu) = '' THEN ?
                 ELSE CONCAT(GhiChu, ' | ', ?)
               END
           WHERE MaDP = ? AND TrangThai = 'DaDatCoc'`,
          [forfeitNote, forfeitNote, Number(maDP)],
        );

        await conn.commit();
        return {
          success: true,
          nextBookingStatus: "QuaHanMatCoc",
          reopenedRoom: false,
          isForfeited: true,
        };
      }

      let nextBookingStatus = "";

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
      } else if (ketQua === "KhongThue") {
        if (booking.TrangThai !== "DaDatCoc") {
          await conn.rollback();
          return {
            error: "INVALID_STATUS",
            currentStatus: booking.TrangThai,
            message: "Chỉ đơn đang giữ phòng mới có thể xác nhận hoàn cọc.",
          };
        }
        if (!isViewingDateReached && !isOverdue7Days) {
          await conn.rollback();
          return {
            error: "INVALID_STATUS",
            currentStatus: booking.TrangThai,
            message: "Chưa đến ngày hẹn xem phòng, chưa thể xác nhận hoàn cọc.",
          };
        }
        nextBookingStatus = "DaHoanCoc_KhongThue";
      } else if (ketQua === "ChotThue") {
        if (booking.TrangThai !== "DaDatCoc") {
          await conn.rollback();
          return {
            error: "INVALID_STATUS",
            currentStatus: booking.TrangThai,
            message:
              "Chỉ đơn đang giữ phòng mới có thể xác nhận hoàn cọc nhận phòng.",
          };
        }
        if (!isViewingDateReached) {
          await conn.rollback();
          return {
            error: "INVALID_STATUS",
            currentStatus: booking.TrangThai,
            message:
              "Chỉ có thể xác nhận hoàn cọc nhận phòng khi đã đến ngày hẹn xem phòng.",
          };
        }
        if (isOverdue7Days) {
          await conn.rollback();
          return {
            error: "INVALID_STATUS",
            currentStatus: booking.TrangThai,
            message:
              "Đơn đã quá hạn giữ phòng 7 ngày, không thể chốt nhận phòng. Vui lòng chọn Xác nhận mất cọc hoặc Hoàn cọc (Không đến xem).",
          };
        }
        nextBookingStatus = "DaHoanCoc_ChotThue";
      } else {
        await conn.rollback();
        return { error: "INVALID_ACTION" };
      }

      // Kiểm tra MaHDT nếu chốt thuê và có truyền kèm mã hợp đồng
      let resolvedMaHDT = booking.MaHDT || null;
      if (ketQua === "ChotThue" && maHDT) {
        const [hdRows] = await conn.execute(
          `SELECT MaHDT, MaPhong FROM HopDongThue WHERE MaHDT = ? LIMIT 1`,
          [Number(maHDT)],
        );
        if (
          !hdRows[0] ||
          Number(hdRows[0].MaPhong) !== Number(booking.MaPhong)
        ) {
          await conn.rollback();
          return {
            error: "INVALID_CONTRACT",
            message:
              "Hợp đồng thuê liên kết không tồn tại hoặc không thuộc phòng này.",
          };
        }
        resolvedMaHDT = Number(hdRows[0].MaHDT);
      }

      // Lấy số tiền thực thu từ GiaoDichDatCoc (ưu tiên hoàn đúng số tiền đã nhận kể cả chuyển thừa)
      const [thuRows] = await conn.execute(
        `SELECT SoTien FROM GiaoDichDatCoc
         WHERE MaDP = ? AND LoaiGD = 'ThuCoc' AND TrangThai = 'ThanhCong'
         ORDER BY MaGD DESC
         LIMIT 1`,
        [Number(maDP)],
      );
      const refundAmount =
        thuRows[0] && Number(thuRows[0].SoTien) > 0
          ? Number(thuRows[0].SoTien)
          : Number(booking.SoTienCocYeuCau ?? booking.SoTienCoc ?? 0);

      await conn.execute(
        `UPDATE DatPhong
         SET TrangThai = ?,
             MaHDT = ?
         WHERE MaDP = ?`,
        [nextBookingStatus, resolvedMaHDT, Number(maDP)],
      );

      await conn.execute(
        `INSERT INTO GiaoDichDatCoc (
           MaDP, LoaiGD, OrderCode, SoTien, PhuongThuc,
           ThoiGianTao, ThoiGianHetHanQR, ThoiGianHoanTat,
           TrangThai, GhiChu, NguoiXuLy
         )
         VALUES (?, 'HoanCoc', NULL, ?, ?, NOW(), NULL, NOW(), 'ThanhCong', ?, ?)`,
        [
          Number(maDP),
          refundAmount,
          normalizePhuongThuc(phuongThucHoan, "ChuyenKhoan"),
          ghiChuHoanCoc || null,
          Number(nguoiXuLy),
        ],
      );

      await conn.commit();
      return {
        success: true,
        nextBookingStatus,
        reopenedRoom: ketQua === "KhongThue" && !isOverdue7Days,
        isForfeited: false,
      };
    } catch (error) {
      await conn.rollback();
      throw error;
    } finally {
      conn.release();
    }
  },

  // 10. Liên kết đơn đặt cọc chốt thuê với Hợp đồng thuê (DatPhong.MaHDT)
  linkContract: async (maDP, maHDT) => {
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      const [dpRows] = await conn.execute(
        `SELECT MaDP, MaPhong, MaHDT, TrangThai FROM DatPhong WHERE MaDP = ? FOR UPDATE`,
        [Number(maDP)],
      );
      const booking = dpRows[0];
      if (!booking) {
        await conn.rollback();
        return { error: "NOT_FOUND", message: "Không tìm thấy đơn đặt phòng." };
      }

      if (!["DaDatCoc", "DaHoanCoc_ChotThue"].includes(booking.TrangThai)) {
        await conn.rollback();
        return {
          error: "INVALID_STATUS",
          message:
            "Chỉ đơn đã đặt cọc hoặc đã hoàn cọc chốt thuê mới có thể liên kết với hợp đồng thuê.",
        };
      }

      const [hdRows] = await conn.execute(
        `SELECT MaHDT, MaPhong FROM HopDongThue WHERE MaHDT = ? LIMIT 1`,
        [Number(maHDT)],
      );
      const hd = hdRows[0];
      if (!hd) {
        await conn.rollback();
        return {
          error: "CONTRACT_NOT_FOUND",
          message: "Không tìm thấy hợp đồng thuê tương ứng.",
        };
      }

      if (Number(hd.MaPhong) !== Number(booking.MaPhong)) {
        await conn.rollback();
        return {
          error: "ROOM_MISMATCH",
          message: "Hợp đồng thuê không thuộc cùng phòng với đơn đặt cọc.",
        };
      }

      await conn.execute(`UPDATE DatPhong SET MaHDT = ? WHERE MaDP = ?`, [
        Number(maHDT),
        Number(maDP),
      ]);

      await conn.commit();
      return { success: true };
    } catch (error) {
      await conn.rollback();
      throw error;
    } finally {
      conn.release();
    }
  },

  // 11. Lấy danh sách đơn quản lý theo phạm vi phòng được phép truy cập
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

    sql += `
      ORDER BY
        CASE
          WHEN dp.TrangThai = 'TrungLapCanHoan' THEN 1
          WHEN dp.TrangThai = 'DaDatCoc' AND dp.ThoiGianHetHanGiu IS NOT NULL AND dp.ThoiGianHetHanGiu <= NOW() THEN 2
          WHEN dp.TrangThai = 'DaDatCoc' THEN 3
          WHEN dp.TrangThai = 'ChoThanhToan' THEN 4
          ELSE 5
        END ASC,
        dp.ThoiGianTao DESC,
        dp.MaDP DESC
    `;

    const [rows] = await db.execute(sql, params);
    let decrypted = rows.map(decryptBookingContacts);

    // Lọc từ khóa sau khi giải mã để hỗ trợ tìm đúng cả SĐT/Email đã mã hóa AES
    if (keyword && String(keyword).trim() !== "") {
      const kw = String(keyword).trim().toLowerCase();
      decrypted = decrypted.filter(
        (item) =>
          String(item.MaTraCuu || "")
            .toLowerCase()
            .includes(kw) ||
          String(item.HoTenKhach || "")
            .toLowerCase()
            .includes(kw) ||
          String(item.SDT || "")
            .toLowerCase()
            .includes(kw) ||
          String(item.Email || "")
            .toLowerCase()
            .includes(kw) ||
          String(item.TenPhong || "")
            .toLowerCase()
            .includes(kw) ||
          String(item.TenKhu || "")
            .toLowerCase()
            .includes(kw),
      );
    }

    return decrypted;
  },

  // 12. Tạo thông báo nội bộ (MaLTB = 6) gửi cho Chủ trọ và Quản lý khu trọ
  createBookingNotification: async (
    { maLTB = 6, maQuanLyKhu, tieuDe, noiDung },
    conn = db,
  ) => {
    const [chuTroRows] = await conn.execute(
      `SELECT MaND FROM NguoiDung WHERE Quyen = 'ChuTro'`,
    );

    const recipientSet = new Set();
    if (maQuanLyKhu) recipientSet.add(Number(maQuanLyKhu));
    chuTroRows.forEach((r) => recipientSet.add(Number(r.MaND)));

    const dsNguoiNhan = Array.from(recipientSet).filter((id) => id > 0);
    if (dsNguoiNhan.length === 0) return { maTB: null, dsNguoiNhan: [] };

    const ndGui = Number(chuTroRows[0]?.MaND || maQuanLyKhu || 1);

    const [tbRes] = await conn.execute(
      `INSERT INTO ThongBao (MaTBGoc, NDGui, MaLTB, TieuDe, NoiDung, NgayGui)
       VALUES (NULL, ?, ?, ?, ?, NOW())`,
      [ndGui, Number(maLTB) || 6, tieuDe, noiDung],
    );

    const maTB = tbRes.insertId;
    for (const ndNhan of dsNguoiNhan) {
      await conn.execute(
        `INSERT IGNORE INTO NhanThongBao (MaTB, NDNhan, TrangThai)
         VALUES (?, ?, 'ChuaDoc')`,
        [maTB, ndNhan],
      );
    }

    return { maTB, dsNguoiNhan };
  },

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

  // 13. Hủy đơn QR quá 15 phút theo OrderCode (không đụng Phong.TrangThai)
  cancelExpiredQrByOrderCode: async (orderCode) => {
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      const [rows] = await conn.execute(
        `SELECT dp.MaDP, dp.MaPhong, dp.TrangThai, gd.MaGD
         FROM GiaoDichDatCoc gd
         INNER JOIN DatPhong dp ON gd.MaDP = dp.MaDP
         WHERE gd.OrderCode = ? AND gd.LoaiGD = 'ThuCoc'
         FOR UPDATE`,
        [Number(orderCode)],
      );

      const row = rows[0];
      if (!row) {
        await conn.commit();
        return { updated: false, reason: "NOT_FOUND" };
      }

      if (row.TrangThai !== "ChoThanhToan") {
        await conn.commit();
        return { updated: false, trangThai: row.TrangThai };
      }

      const reason = "Tự động hủy do quá 15 phút chưa hoàn tất thanh toán";

      await conn.execute(
        `UPDATE DatPhong SET TrangThai = 'DaHuy' WHERE MaDP = ?`,
        [Number(row.MaDP)],
      );
      await conn.execute(
        `UPDATE GiaoDichDatCoc
         SET TrangThai = 'HetHan',
             ThoiGianHoanTat = NOW(),
             GhiChu = ?
         WHERE MaGD = ? AND TrangThai = 'ChoThanhToan'`,
        [reason, Number(row.MaGD)],
      );

      await conn.commit();
      return { updated: true, maPhong: row.MaPhong, trangThai: "DaHuy" };
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  },

  // 14. Cron Job xử lý hàng loạt: hủy đơn QR quá 15 phút (lấy ThoiGianHetHanQR từ GiaoDichDatCoc)
  // + chuyển trạng thái quá hạn giữ phòng 7 ngày (chờ quản lý kiểm tra/xác nhận hoàn cọc)
  processExpiredBookings: async () => {
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      const [expiredQrRows] = await conn.execute(
        `SELECT dp.MaDP, dp.MaPhong, gd.MaGD
         FROM DatPhong dp
         INNER JOIN GiaoDichDatCoc gd
           ON gd.MaDP = dp.MaDP
          AND gd.LoaiGD = 'ThuCoc'
          AND gd.TrangThai = 'ChoThanhToan'
         WHERE dp.TrangThai = 'ChoThanhToan'
           AND gd.ThoiGianHetHanQR IS NOT NULL
           AND gd.ThoiGianHetHanQR <= NOW()
         FOR UPDATE`,
      );

      const qrReason = "Tự động hủy do quá 15 phút chưa hoàn tất thanh toán";
      const processedDpIds = new Set();
      let cancelledQrCount = 0;

      for (const row of expiredQrRows) {
        await conn.execute(
          `UPDATE GiaoDichDatCoc
           SET TrangThai = 'HetHan',
               ThoiGianHoanTat = NOW(),
               GhiChu = ?
           WHERE MaGD = ? AND TrangThai = 'ChoThanhToan'`,
          [qrReason, Number(row.MaGD)],
        );

        const maDP = Number(row.MaDP);
        if (!processedDpIds.has(maDP)) {
          processedDpIds.add(maDP);
          await conn.execute(
            `UPDATE DatPhong
             SET TrangThai = 'DaHuy'
             WHERE MaDP = ? AND TrangThai = 'ChoThanhToan'`,
            [maDP],
          );
          cancelledQrCount++;
        }
      }

      const OVERDUE_MARKER = "[Quá hạn 7 ngày - Chờ quản lý xác nhận]";

      const [expiredHoldRows] = await conn.execute(
        `SELECT dp.MaDP, dp.MaTraCuu, dp.MaPhong, dp.HoTenKhach, dp.SDT, dp.Email,
                dp.SoTienCocYeuCau AS SoTienCoc,
                dp.SoTienCocYeuCau,
                DATE_FORMAT(dp.ThoiGianHetHanGiu, '%Y-%m-%d %H:%i:%s') AS ThoiGianHetHanGiu,
                p.TenPhong, k.TenKhu, k.MaND AS MaQuanLyKhu,
                COALESCE(ql_tt.HoTen, ql_nd.TenTK) AS TenQuanLy,
                ql_tt.SDT AS SDTQuanLy,
                NULLIF(ql_tt.Email, '') AS EmailQuanLy
         FROM DatPhong dp
         INNER JOIN Phong p ON dp.MaPhong = p.MaPhong
         INNER JOIN KhuTro k ON p.MaKhu = k.MaKhu
         LEFT JOIN NguoiDung ql_nd ON k.MaND = ql_nd.MaND
         LEFT JOIN ThongTinCaNhan ql_tt ON k.MaND = ql_tt.MaND
         WHERE dp.TrangThai = 'DaDatCoc'
           AND dp.ThoiGianHetHanGiu IS NOT NULL
           AND dp.ThoiGianHetHanGiu <= NOW()
           AND (dp.GhiChu IS NULL OR dp.GhiChu NOT LIKE ?)
         FOR UPDATE`,
        [`%${OVERDUE_MARKER}%`],
      );

      // Giữ nguyên TrangThai = 'DaDatCoc' để quản lý bấm "Xác nhận mất cọc" hoặc "Hoàn cọc — Không đến xem"
      // Phòng đã tự động mở lại Trống nhờ điều kiện ThoiGianHetHanGiu > NOW()
      for (const row of expiredHoldRows) {
        await conn.execute(
          `UPDATE DatPhong
           SET GhiChu = CASE
                 WHEN GhiChu IS NULL OR TRIM(GhiChu) = '' THEN ?
                 ELSE CONCAT(GhiChu, ' | ', ?)
               END
           WHERE MaDP = ? AND TrangThai = 'DaDatCoc'`,
          [OVERDUE_MARKER, OVERDUE_MARKER, Number(row.MaDP)],
        );
      }

      const holdReason =
        "Quá thời hạn giữ phòng (7 ngày), phòng đã mở lại trống — Chờ quản lý kiểm tra/xác nhận hoàn cọc";
      for (const row of expiredHoldRows) {
        await conn.execute(
          `UPDATE DatPhong
           SET TrangThai = 'QuaHanMatCoc',
               GhiChu = CASE
                 WHEN GhiChu IS NULL OR TRIM(GhiChu) = '' THEN ?
                 ELSE CONCAT(GhiChu, ' | ', ?)
               END
           WHERE MaDP = ?`,
          [holdReason, holdReason, Number(row.MaDP)],
        );
      }

      await conn.commit();
      const decryptedExpiredHoldRows = expiredHoldRows.map(
        decryptBookingContacts,
      );
      return {
        cancelledQrCount,
        expiredHoldRows: decryptedExpiredHoldRows,
        expiredHoldList: decryptedExpiredHoldRows,
      };
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  },

  // 15. Xóa an toàn có kiểm tra ràng buộc (Safe Referential-Check Delete -> 409 Conflict)
  // Chỉ cho phép xóa đơn 'DaHuy' chưa gắn MaHDT và chưa từng có GiaoDichDatCoc 'ThanhCong'
  deleteSafe: async (maDP) => {
    const id = Number(maDP);
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      const [dpRows] = await conn.execute(
        `SELECT MaDP, MaTraCuu, MaPhong, MaHDT, TrangThai
         FROM DatPhong
         WHERE MaDP = ?
         FOR UPDATE`,
        [id],
      );
      const booking = dpRows[0];

      if (!booking) {
        await conn.rollback();
        return {
          deleted: false,
          statusCode: 404,
          code: "NOT_FOUND",
          message: "Không tìm thấy đơn đặt cọc cần xóa.",
        };
      }

      if (booking.MaHDT !== null && booking.MaHDT !== undefined) {
        await conn.rollback();
        return {
          deleted: false,
          statusCode: 409,
          code: "CONFLICT_LINKED_CONTRACT",
          message: "Không thể xóa đơn đặt phòng đã liên kết với Hợp đồng thuê.",
        };
      }

      if (booking.TrangThai !== "DaHuy") {
        await conn.rollback();
        return {
          deleted: false,
          statusCode: 409,
          code: "CONFLICT_INVALID_STATUS",
          message:
            booking.TrangThai === "QuaHanMatCoc"
              ? "Không thể xóa đơn Quá hạn giữ phòng (chờ hoàn cọc) vì đã phát sinh dòng tiền thu cọc thực tế cần lưu trữ đối soát."
              : "Chỉ có thể xóa đơn đặt phòng ở trạng thái Đã hủy và chưa phát sinh thanh toán thành công.",
        };
      }

      const [successTxRows] = await conn.execute(
        `SELECT COUNT(*) AS cnt
         FROM GiaoDichDatCoc
         WHERE MaDP = ? AND TrangThai = 'ThanhCong'
         FOR UPDATE`,
        [id],
      );

      if (Number(successTxRows[0]?.cnt || 0) > 0) {
        await conn.rollback();
        return {
          deleted: false,
          statusCode: 409,
          code: "CONFLICT_HAS_PAID_TX",
          message:
            "Không thể xóa đơn đặt phòng đã phát sinh giao dịch thu/hoàn cọc thành công.",
        };
      }

      // Xóa các bản ghi GiaoDichDatCoc chưa thành công trước khi xóa DatPhong
      await conn.execute(`DELETE FROM GiaoDichDatCoc WHERE MaDP = ?`, [id]);
      const [delRes] = await conn.execute(
        `DELETE FROM DatPhong WHERE MaDP = ? AND TrangThai = 'DaHuy'`,
        [id],
      );

      await conn.commit();
      return {
        deleted: delRes.affectedRows > 0,
        statusCode: 200,
        data: booking,
      };
    } catch (error) {
      await conn.rollback();
      throw error;
    } finally {
      conn.release();
    }
  },
};

module.exports = DatPhongModel;
