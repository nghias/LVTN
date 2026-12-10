// server/src/app/models/giaoDichDatCoc.model.js
const db = require("../../database/db");

const normalizePhuongThuc = (value, fallback = "ChuyenKhoan") => {
  const raw = String(value || "").trim();
  if (["TienMat", "ChuyenKhoan", "ViDienTu"].includes(raw)) return raw;
  const lower = raw.toLowerCase();
  if (lower.includes("tienmat") || lower.includes("tiền mặt")) return "TienMat";
  if (lower.includes("vi") || lower.includes("momo") || lower.includes("zalo")) {
    return "ViDienTu";
  }
  return fallback;
};

const normalizeTrangThai = (value, fallback = "ChoThanhToan") => {
  const raw = String(value || "").trim();
  if (
    ["ChoThanhToan", "ThanhCong", "HetHan", "DaHuy", "ThatBai"].includes(raw)
  ) {
    return raw;
  }
  if (raw === "ChoXacNhan") return "ChoThanhToan";
  if (raw === "TuChoi") return "DaHuy";
  return fallback;
};

const SELECT_GD_SQL = `
  SELECT
    gd.MaGD,
    gd.MaDP,
    gd.LoaiGD,
    gd.LoaiGD AS LoaiGiaoDich,
    gd.PhuongThuc,
    gd.SoTien,
    gd.OrderCode,
    DATE_FORMAT(gd.ThoiGianTao, '%Y-%m-%d %H:%i:%s') AS ThoiGianTao,
    DATE_FORMAT(gd.ThoiGianHetHanQR, '%Y-%m-%d %H:%i:%s') AS ThoiGianHetHanQR,
    DATE_FORMAT(gd.ThoiGianHoanTat, '%Y-%m-%d %H:%i:%s') AS ThoiGianHoanTat,
    DATE_FORMAT(COALESCE(gd.ThoiGianHoanTat, gd.ThoiGianTao), '%Y-%m-%d %H:%i:%s') AS ThoiGianGiaoDich,
    gd.TrangThai,
    gd.GhiChu,
    gd.NguoiXuLy,
    CASE
      WHEN gd.NguoiXuLy IS NULL AND gd.OrderCode IS NOT NULL THEN 'Hệ thống PayOS'
      ELSE COALESCE(tt.HoTen, nd.TenTK, 'Hệ thống')
    END AS TenNguoiXuLy
  FROM GiaoDichDatCoc gd
  LEFT JOIN NguoiDung nd ON gd.NguoiXuLy = nd.MaND
  LEFT JOIN ThongTinCaNhan tt ON gd.NguoiXuLy = tt.MaND
`;

const GiaoDichDatCocModel = {
  // 1. Lấy chi tiết 1 giao dịch theo MaGD
  getById: async (maGD, conn = db) => {
    const [rows] = await conn.execute(
      `${SELECT_GD_SQL} WHERE gd.MaGD = ? LIMIT 1`,
      [Number(maGD)],
    );
    return rows[0] || null;
  },

  // 2. Lấy danh sách giao dịch theo 1 đơn đặt phòng
  getByMaDP: async (maDP, conn = db) => {
    const [rows] = await conn.execute(
      `${SELECT_GD_SQL}
       WHERE gd.MaDP = ?
       ORDER BY COALESCE(gd.ThoiGianHoanTat, gd.ThoiGianTao) DESC, gd.MaGD DESC`,
      [Number(maDP)],
    );
    return rows;
  },

  // 3. Lấy danh sách giao dịch theo nhiều MaDP (tránh N+1 query ở màn hình quản lý)
  getByMaDPList: async (maDPList = [], conn = db) => {
    const ids = [
      ...new Set(
        (Array.isArray(maDPList) ? maDPList : [])
          .map((id) => Number(id))
          .filter((id) => Number.isInteger(id) && id > 0),
      ),
    ];
    if (ids.length === 0) return [];
    const placeholders = ids.map(() => "?").join(",");
    const [rows] = await conn.execute(
      `${SELECT_GD_SQL}
       WHERE gd.MaDP IN (${placeholders})
       ORDER BY COALESCE(gd.ThoiGianHoanTat, gd.ThoiGianTao) DESC, gd.MaGD DESC`,
      ids,
    );
    return rows;
  },

  // 4. Tìm giao dịch theo OrderCode PayOS
  getByOrderCode: async (orderCode, conn = db) => {
    const [rows] = await conn.execute(
      `${SELECT_GD_SQL} WHERE gd.OrderCode = ? LIMIT 1`,
      [Number(orderCode)],
    );
    return rows[0] || null;
  },

  // 5. Tạo mới giao dịch đặt cọc / hoàn cọc
  create: async (
    {
      MaDP,
      LoaiGD,
      LoaiGiaoDich,
      PhuongThuc = "ChuyenKhoan",
      SoTien,
      OrderCode = null,
      ThoiGianHetHanQR = null,
      TrangThai = "ChoThanhToan",
      GhiChu = null,
      NguoiXuLy = null,
    },
    conn = db,
  ) => {
    const resolvedLoaiGD =
      (LoaiGD || LoaiGiaoDich) === "HoanCoc" ? "HoanCoc" : "ThuCoc";
    const resolvedPhuongThuc = normalizePhuongThuc(PhuongThuc, "ChuyenKhoan");
    const resolvedTrangThai = normalizeTrangThai(TrangThai, "ChoThanhToan");

    const [result] = await conn.execute(
      `INSERT INTO GiaoDichDatCoc (
         MaDP, LoaiGD, OrderCode, SoTien, PhuongThuc,
         ThoiGianTao, ThoiGianHetHanQR, ThoiGianHoanTat,
         TrangThai, GhiChu, NguoiXuLy
       )
       VALUES (
         ?, ?, ?, ?, ?,
         NOW(), ?, ${resolvedTrangThai === "ThanhCong" ? "NOW()" : "NULL"},
         ?, ?, ?
       )`,
      [
        Number(MaDP),
        resolvedLoaiGD,
        OrderCode !== null && OrderCode !== undefined ? Number(OrderCode) : null,
        Number(SoTien) || 0,
        resolvedPhuongThuc,
        ThoiGianHetHanQR || null,
        resolvedTrangThai,
        GhiChu ? String(GhiChu).trim() : null,
        NguoiXuLy !== null && NguoiXuLy !== undefined ? Number(NguoiXuLy) : null,
      ],
    );
    return result.insertId;
  },

  // 6. Xóa an toàn giao dịch (Safe Referential-Check Delete -> 409 Conflict)
  // Chỉ cho phép xóa bản ghi chưa thành công đã kết thúc ('HetHan', 'DaHuy', 'ThatBai')
  deleteSafe: async (maGD) => {
    const id = Number(maGD);
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      const [rows] = await conn.execute(
        `SELECT gd.MaGD, gd.MaDP, gd.LoaiGD, gd.LoaiGD AS LoaiGiaoDich,
                gd.PhuongThuc, gd.TrangThai, dp.MaPhong
         FROM GiaoDichDatCoc gd
         INNER JOIN DatPhong dp ON gd.MaDP = dp.MaDP
         WHERE gd.MaGD = ?
         FOR UPDATE`,
        [id],
      );
      const gd = rows[0];
      if (!gd) {
        await conn.rollback();
        return {
          deleted: false,
          statusCode: 404,
          code: "NOT_FOUND",
          message: "Không tìm thấy giao dịch đặt cọc cần xóa.",
        };
      }

      if (gd.TrangThai === "ThanhCong") {
        await conn.rollback();
        return {
          deleted: false,
          statusCode: 409,
          code: "CONFLICT_CONFIRMED",
          message:
            "Không thể xóa giao dịch đặt cọc/hoàn cọc đã xác nhận thành công để bảo toàn lịch sử đối soát tài chính.",
        };
      }

      if (gd.TrangThai === "ChoThanhToan") {
        await conn.rollback();
        return {
          deleted: false,
          statusCode: 409,
          code: "CONFLICT_PENDING",
          message:
            "Không thể xóa giao dịch đang chờ xác nhận thanh toán. Vui lòng đợi đơn hết hạn hoặc hủy đơn trước.",
        };
      }

      const [delRes] = await conn.execute(
        `DELETE FROM GiaoDichDatCoc
         WHERE MaGD = ? AND TrangThai IN ('HetHan', 'DaHuy', 'ThatBai')`,
        [id],
      );

      await conn.commit();
      return {
        deleted: delRes.affectedRows > 0,
        statusCode: 200,
        data: gd,
      };
    } catch (error) {
      await conn.rollback();
      throw error;
    } finally {
      conn.release();
    }
  },
};

module.exports = GiaoDichDatCocModel;