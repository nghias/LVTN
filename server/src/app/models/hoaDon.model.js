// server/src/app/models/hopDong.model.js
const db = require('../../database/db');
const ChiTietHopDongModel = require('./chiTietHopDong.model');
const ChiTietPhiDichVuModel = require('./chiTietPhiDichVu.model');
const { getTodayVN, isTamTruConHieuLuc } = require('../../utils/tamTru.util');
const { decryptAES } = require('../../utils/crypto.util');

const safeDecrypt = (value) => {
  if (value === null || value === undefined || value === '') return value;
  const str = String(value).trim();
  if (!str) return value;
  try {
    return decryptAES(str);
  } catch {
    return str;
  }
};

const decryptFields = (row, fields = []) => {
  if (!row || typeof row !== 'object') return row;
  const out = { ...row };
  for (const field of fields) {
    if (field in out && out[field]) {
      out[field] = safeDecrypt(out[field]);
    }
  }
  return out;
};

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
    return rows.map((r) => decryptFields(r, ['SDTDaiDien', 'CCCDDaiDien']));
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
    const hopDong = decryptFields(hdRows[0], [
      'CCCDChuTro',
      'NoiCapChuTro',
      'SDTChuTro',
      'EmailChuTro',
      'DiaChiChuTro',
    ]);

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

    const [danhSachKhachThueRaw] = await db.execute(`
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

    const danhSachKhachThue = danhSachKhachThueRaw.map((kt) =>
      decryptFields(kt, ['CCCD', 'NoiCap', 'SDT', 'Email', 'DiaChi'])
    );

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
      SDTQuanLy: safeDecrypt(row.SDTQuanLy),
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
      sdtNguoiGui: safeDecrypt(senderRows[0]?.SDT) || '',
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

  getByRoomIds: async (roomIds = []) => {
    const ids = (Array.isArray(roomIds) ? roomIds : [roomIds])
      .map(Number)
      .filter((id) => Number.isInteger(id) && id > 0);

    if (ids.length === 0) return [];

    const placeholders = ids.map(() => '?').join(',');
    const [rows] = await db.execute(
      `SELECT MaHD, MaCS, MaPhong, MaGia, TienPhong, TienDien, TienNuoc,
              TienPhuPhi, TienPhatSinh, TongTien, TienDaTra,
              DATE_FORMAT(NgayTinh, '%Y-%m-%d') AS NgayTinh
       FROM HoaDon
       WHERE MaPhong IN (${placeholders})
       ORDER BY NgayTinh DESC, MaHD DESC`,
      ids
    );
    return rows;
  },

  getByRoomIds: async (roomIds = []) => {
    const ids = (Array.isArray(roomIds) ? roomIds : [roomIds])
      .map(Number)
      .filter((id) => Number.isInteger(id) && id > 0);
    if (ids.length === 0) return [];

    const placeholders = ids.map(() => '?').join(',');
    const [rows] = await db.execute(
      `SELECT *, DATE_FORMAT(NgayTinh, '%Y-%m-%d') AS NgayTinh
       FROM HoaDon
       WHERE MaPhong IN (${placeholders})
       ORDER BY NgayTinh DESC, MaHD DESC`,
      ids
    );
    return rows;
  },

  getByMaCS: async (maCS) => {
    const [rows] = await db.execute(
      `SELECT *, DATE_FORMAT(NgayTinh, '%Y-%m-%d') AS NgayTinh
       FROM HoaDon
       WHERE MaCS = ?
       LIMIT 1`,
      [Number(maCS)]
    );
    return rows[0] || null;
  },
};

module.exports = HopDongModel;