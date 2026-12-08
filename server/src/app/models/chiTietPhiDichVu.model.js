// server/src/app/models/chiTietPhiDichVu.model.js
const db = require('../../database/db');

const TABLE_NAME = 'ChiTietPhiDichVu';
const VALID_CO_CHE_GIA = ['CoDinhTheoHD', 'TheoBangGiaChung'];

function createBusinessError(message, statusCode = 400) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

function normalizeCoCheGia(value, fallback = 'CoDinhTheoHD') {
  if (typeof value === 'string' && VALID_CO_CHE_GIA.includes(value.trim())) {
    return value.trim();
  }
  return fallback;
}

function normalizeGhiChu(value) {
  if (value === undefined || value === null) return null;
  const trimmed = String(value).trim();
  return trimmed ? trimmed.slice(0, 255) : null;
}

const ChiTietPhiDichVuModel = {
  // 1. Lấy toàn bộ bản ghi kèm trạng thái hợp đồng để thống kê
  getAll: async () => {
    const sql = `
      SELECT
        ct.MaHDT,
        ct.MaDV,
        ct.SoLuong,
        ct.DonGiaApDung,
        ct.CoCheGia,
        ct.GhiChu,
        hd.TrangThai AS TrangThaiHopDong
      FROM ${TABLE_NAME} ct
      INNER JOIN HopDongThue hd ON ct.MaHDT = hd.MaHDT
    `;
    const [rows] = await db.execute(sql);
    return rows;
  },

  // 2. Lấy danh sách hợp đồng sử dụng 1 dịch vụ (MaDV)
  getByMaDV: async (maDV) => {
    const sql = `
      SELECT
        ct.MaHDT,
        ct.MaDV,
        ct.SoLuong,
        ct.DonGiaApDung,
        ct.CoCheGia,
        ct.GhiChu,
        hd.TrangThai AS TrangThaiHopDong
      FROM ${TABLE_NAME} ct
      INNER JOIN HopDongThue hd ON ct.MaHDT = hd.MaHDT
      WHERE ct.MaDV = ?
    `;
    const [rows] = await db.execute(sql, [Number(maDV)]);
    return rows;
  },

  // 3. Lấy danh sách dịch vụ đã đăng ký của 1 hợp đồng (kèm thông tin danh mục PhiDichVu)
  getByMaHDT: async (maHDT, conn = db) => {
    const sql = `
      SELECT
        ct.MaHDT,
        ct.MaDV,
        ct.MaDV AS MaPDV,
        ct.SoLuong,
        ct.DonGiaApDung,
        ct.DonGiaApDung AS Gia,
        ct.CoCheGia,
        ct.GhiChu,
        pdv.MaKhu,
        pdv.TenDV,
        pdv.TenDV AS TenPDV,
        pdv.NhomDichVu,
        pdv.DonGia AS DonGiaDanhMuc,
        pdv.DonGia,
        pdv.DonViTinh,
        pdv.CachTinh,
        pdv.MoTa,
        pdv.TrangThai AS TrangThaiDichVu,
        pdv.DeletedAt AS DeletedAtDichVu
      FROM ${TABLE_NAME} ct
      INNER JOIN PhiDichVu pdv ON ct.MaDV = pdv.MaDV
      WHERE ct.MaHDT = ?
      ORDER BY pdv.MaDV ASC
    `;
    const [rows] = await conn.execute(sql, [Number(maHDT)]);
    return rows;
  },

  // 4. Lấy danh sách dịch vụ của nhiều hợp đồng cùng lúc
  getByMaHDTList: async (maHDTIds = []) => {
    if (!Array.isArray(maHDTIds) || maHDTIds.length === 0) return [];
    const placeholders = maHDTIds.map(() => '?').join(',');
    const sql = `
      SELECT
        ct.MaHDT,
        ct.MaDV,
        ct.SoLuong,
        ct.DonGiaApDung,
        ct.CoCheGia,
        ct.GhiChu,
        pdv.TenDV,
        pdv.DonViTinh,
        pdv.CachTinh,
        pdv.DonGia AS DonGiaDanhMuc
      FROM ${TABLE_NAME} ct
      INNER JOIN PhiDichVu pdv ON ct.MaDV = pdv.MaDV
      WHERE ct.MaHDT IN (${placeholders})
      ORDER BY ct.MaHDT DESC, pdv.MaDV ASC
    `;
    const [rows] = await db.execute(sql, maHDTIds.map(Number));
    return rows;
  },

  // 5. Đếm tổng số hợp đồng đang tham chiếu tới MaDV
  countByMaDV: async (maDV) => {
    const sql = `
      SELECT
        COUNT(*) AS tongHopDong,
        SUM(CASE WHEN hd.TrangThai IN ('ConHieuLuc', 'ChoHieuLuc') THEN 1 ELSE 0 END) AS hopDongConHieuLuc
      FROM ${TABLE_NAME} ct
      INNER JOIN HopDongThue hd ON ct.MaHDT = hd.MaHDT
      WHERE ct.MaDV = ?
    `;
    const [rows] = await db.execute(sql, [Number(maDV)]);
    return {
      tongHopDong: Number(rows[0]?.tongHopDong || 0),
      hopDongConHieuLuc: Number(rows[0]?.hopDongConHieuLuc || 0),
    };
  },

  // 6. Gán / cập nhật 1 dịch vụ vào hợp đồng (kèm ảnh chụp DonGiaApDung & CoCheGia)
  create: async (
    maHDT,
    maDV,
    options = 1,
    conn = db
  ) => {
    const opts =
      typeof options === 'object' && options !== null
        ? options
        : { SoLuong: options };

    const qty = Math.max(1, Math.floor(Number(opts.SoLuong)) || 1);
    let donGiaApDung =
      opts.DonGiaApDung !== undefined && opts.DonGiaApDung !== null
        ? Number(opts.DonGiaApDung)
        : null;

    if (donGiaApDung === null || !Number.isFinite(donGiaApDung) || donGiaApDung < 0) {
      const [dvRows] = await conn.execute(
        `SELECT DonGia FROM PhiDichVu WHERE MaDV = ? LIMIT 1`,
        [Number(maDV)]
      );
      if (!dvRows.length) {
        throw createBusinessError(`Phí dịch vụ #${maDV} không tồn tại!`, 400);
      }
      donGiaApDung = Number(dvRows[0].DonGia || 0);
    }

    const coCheGia = normalizeCoCheGia(opts.CoCheGia, 'CoDinhTheoHD');
    const ghiChu = normalizeGhiChu(opts.GhiChu);

    const sql = `
      INSERT INTO ${TABLE_NAME} (MaHDT, MaDV, SoLuong, DonGiaApDung, CoCheGia, GhiChu)
      VALUES (?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        SoLuong = VALUES(SoLuong),
        DonGiaApDung = VALUES(DonGiaApDung),
        CoCheGia = VALUES(CoCheGia),
        GhiChu = VALUES(GhiChu)
    `;
    await conn.execute(sql, [
      Number(maHDT),
      Number(maDV),
      qty,
      donGiaApDung,
      coCheGia,
      ghiChu,
    ]);
    return true;
  },

  // 7. Thay thế danh sách dịch vụ của 1 hợp đồng theo chuẩn V2:
  // - Kiểm tra dịch vụ tồn tại, đang áp dụng & đúng cơ sở (MaKhu IS NULL hoặc trùng maKhuPhong)
  // - Tự đồng bộ SoLuong theo CachTinh (TheoPhong = 1, TheoNguoi = soNguoiDangO, TheoSoLuong = tự nhập)
  // - Chụp DonGiaApDung & CoCheGia (bảo lưu giá cũ khi sửa HĐ nếu không truyền giá mới)
  replaceByMaHDT: async (
    maHDT,
    rawItems,
    conn = db,
    {
      maKhu = null,
      soNguoiDangO = 1,
      existingRows = null,
    } = {}
  ) => {
    const activeCount = Math.max(1, Math.floor(Number(soNguoiDangO)) || 1);

    // Chuẩn hóa đầu vào (hỗ trợ cả Map cũ lẫn Array object V2)
    const normalizedList = [];
    const seen = new Set();

    if (rawItems instanceof Map) {
      for (const [key, val] of rawItems.entries()) {
        const maDV = Number(key);
        if (!Number.isInteger(maDV) || maDV <= 0 || seen.has(maDV)) continue;
        seen.add(maDV);
        if (typeof val === 'object' && val !== null) {
          normalizedList.push({ MaDV: maDV, ...val });
        } else {
          normalizedList.push({ MaDV: maDV, SoLuong: val });
        }
      }
    } else if (Array.isArray(rawItems)) {
      for (const item of rawItems) {
        const isObj = typeof item === 'object' && item !== null;
        const maDV = Number(isObj ? item.MaDV ?? item.MaPDV : item);
        if (!Number.isInteger(maDV) || maDV <= 0 || seen.has(maDV)) continue;
        seen.add(maDV);
        normalizedList.push(isObj ? { ...item, MaDV: maDV } : { MaDV: maDV });
      }
    }

    const oldRows = Array.isArray(existingRows)
      ? existingRows
      : await ChiTietPhiDichVuModel.getByMaHDT(maHDT, conn);
    const oldMap = new Map(oldRows.map((r) => [Number(r.MaDV), r]));

    const maDVList = normalizedList.map((item) => item.MaDV);
    const catalogMap = new Map();

    if (maDVList.length > 0) {
      const placeholders = maDVList.map(() => '?').join(',');
      const [validRows] = await conn.execute(
        `SELECT MaDV, MaKhu, TenDV, DonGia, CachTinh, TrangThai, DeletedAt
         FROM PhiDichVu
         WHERE MaDV IN (${placeholders})`,
        maDVList
      );

      for (const row of validRows) {
        catalogMap.set(Number(row.MaDV), row);
      }

      const invalidIds = maDVList.filter((id) => !catalogMap.has(id));
      if (invalidIds.length > 0) {
        throw createBusinessError(
          `Phí dịch vụ không tồn tại (MaDV: ${invalidIds.join(', ')})!`,
          400
        );
      }

      for (const maDV of maDVList) {
        const dv = catalogMap.get(maDV);
        const alreadyOnContract = oldMap.has(maDV);

        // Dịch vụ mới thêm vào HĐ phải đang hoạt động & chưa bị xóa mềm
        if (!alreadyOnContract) {
          if (dv.DeletedAt !== null || dv.TrangThai !== 'DangApDung') {
            throw createBusinessError(
              `Dịch vụ "${dv.TenDV}" đã ngừng áp dụng hoặc đang lưu trữ, không thể gán mới cho hợp đồng.`,
              400
            );
          }
        }

        // Kiểm tra phạm vi cơ sở (MaKhu)
        if (
          maKhu !== null &&
          maKhu !== undefined &&
          dv.MaKhu !== null &&
          Number(dv.MaKhu) !== Number(maKhu)
        ) {
          throw createBusinessError(
            `Dịch vụ "${dv.TenDV}" thuộc cơ sở khác, không thể áp dụng cho phòng này.`,
            400
          );
        }
      }
    }

    await conn.execute(`DELETE FROM ${TABLE_NAME} WHERE MaHDT = ?`, [Number(maHDT)]);

    for (const item of normalizedList) {
      const maDV = item.MaDV;
      const dv = catalogMap.get(maDV);
      const oldRow = oldMap.get(maDV) || null;

      // Tính số lượng chuẩn theo PhiDichVu.CachTinh
      let soLuong = 1;
      if (dv.CachTinh === 'TheoPhong') {
        soLuong = 1;
      } else if (dv.CachTinh === 'TheoNguoi') {
        soLuong = activeCount;
      } else {
        const rawQty =
          item.SoLuong !== undefined && item.SoLuong !== null
            ? Number(item.SoLuong)
            : oldRow
              ? Number(oldRow.SoLuong)
              : 1;
        const parsedQty = Math.floor(rawQty);
        if (!Number.isFinite(parsedQty) || parsedQty < 1) {
          throw createBusinessError(
            `Số lượng của dịch vụ "${dv.TenDV}" phải là số nguyên lớn hơn hoặc bằng 1.`,
            400
          );
        }
        soLuong = parsedQty;
      }

      const coCheGia = normalizeCoCheGia(
        item.CoCheGia,
        oldRow?.CoCheGia || 'CoDinhTheoHD'
      );

      // Chụp đơn giá: ưu tiên giá truyền rõ ràng -> nếu TheoBangGiaChung thì lấy giá danh mục mới nhất -> nếu giữ cũ thì bảo lưu DonGiaApDung cũ -> fallback giá danh mục
      let donGiaApDung;
      if (
        item.DonGiaApDung !== undefined &&
        item.DonGiaApDung !== null &&
        String(item.DonGiaApDung).trim() !== ''
      ) {
        const parsedPrice = Number(item.DonGiaApDung);
        if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
          throw createBusinessError(
            `Đơn giá áp dụng của dịch vụ "${dv.TenDV}" không hợp lệ.`,
            400
          );
        }
        donGiaApDung = parsedPrice;
      } else if (coCheGia === 'TheoBangGiaChung') {
        donGiaApDung = Number(dv.DonGia || 0);
      } else if (oldRow && oldRow.DonGiaApDung !== null && oldRow.DonGiaApDung !== undefined) {
        donGiaApDung = Number(oldRow.DonGiaApDung);
      } else {
        donGiaApDung = Number(dv.DonGia || 0);
      }

      const ghiChu =
        item.GhiChu !== undefined
          ? normalizeGhiChu(item.GhiChu)
          : oldRow?.GhiChu || null;

      await conn.execute(
        `INSERT INTO ${TABLE_NAME} (MaHDT, MaDV, SoLuong, DonGiaApDung, CoCheGia, GhiChu)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [Number(maHDT), maDV, soLuong, donGiaApDung, coCheGia, ghiChu]
      );
    }

    return true;
  },

  // 8. Đồng bộ tự động SoLuong cho các dịch vụ tính TheoNguoi khi thêm/bớt người ở ghép
  syncSoLuongTheoNguoi: async (maHDT, soNguoiDangO, conn = db) => {
    const qty = Math.max(1, Math.floor(Number(soNguoiDangO)) || 1);
    const [result] = await conn.execute(
      `UPDATE ${TABLE_NAME} ct
       INNER JOIN PhiDichVu pdv ON ct.MaDV = pdv.MaDV
       SET ct.SoLuong = ?
       WHERE ct.MaHDT = ?
         AND pdv.CachTinh = 'TheoNguoi'`,
      [qty, Number(maHDT)]
    );
    return result.affectedRows;
  },

  // 9. Xóa toàn bộ dịch vụ của 1 hợp đồng
  deleteByMaHDT: async (maHDT, conn = db) => {
    const sql = `DELETE FROM ${TABLE_NAME} WHERE MaHDT = ?`;
    await conn.execute(sql, [Number(maHDT)]);
    return true;
  },

  // 10. Xóa theo MaDV
  deleteByMaDV: async (maDV, conn = db) => {
    const sql = `DELETE FROM ${TABLE_NAME} WHERE MaDV = ?`;
    await conn.execute(sql, [Number(maDV)]);
    return true;
  },
};

module.exports = ChiTietPhiDichVuModel;