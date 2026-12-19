// server/src/app/models/hopDong.model.js
const db = require("../../database/db");
const { getTodayVN } = require("../../utils/tamTru.util");
const { decryptAES } = require("../../utils/crypto.util");

const safeDecrypt = (value) => {
  if (value === null || value === undefined || value === "") return value;
  const str = String(value).trim();
  if (!str) return value;
  try {
    return decryptAES(str);
  } catch {
    return str;
  }
};

const decryptFields = (row, fields = []) => {
  if (!row || typeof row !== "object") return row;
  const out = { ...row };
  for (const field of fields) {
    if (field in out && out[field]) {
      out[field] = safeDecrypt(out[field]);
    }
  }
  return out;
};

const HopDongModel = {
  // =========================================================================
  // A. TRUY VẤN ĐỌC CƠ BẢN & KHÓA BẢN GHI (Hỗ trợ truyền conn cho Transaction)
  // =========================================================================

  getAll: async (conn = db) => {
    const [rows] = await conn.execute(
      `SELECT MaHDT, MaPhong, MaHDTCu, LoaiLienKet, MaGiaLucKy, GiaPhongThoaThuan,
              DATE_FORMAT(NgayBD, '%Y-%m-%d') AS NgayBD,
              DATE_FORMAT(NgayKT, '%Y-%m-%d') AS NgayKT,
              DATE_FORMAT(NgayKy, '%Y-%m-%d') AS NgayKy,
              DATE_FORMAT(NgayKetThucThucTe, '%Y-%m-%d') AS NgayKetThucThucTe,
              TienCoc, TienCocChuyenTiep, SoTienHoanCoc, SoTienKhauTruCoc,
              LyDoKetThuc, TrangThai
       FROM HopDongThue
       ORDER BY MaHDT DESC`,
    );
    return rows;
  },

  getById: async (maHDT, conn = db, { forUpdate = false } = {}) => {
    const lockSql = forUpdate ? "FOR UPDATE" : "";
    const [rows] = await conn.execute(
      `SELECT h.MaHDT, h.MaPhong, h.MaHDTCu, h.LoaiLienKet, h.MaGiaLucKy,
              h.GiaPhongThoaThuan, h.TienCoc, h.TienCocChuyenTiep,
              h.SoTienHoanCoc, h.SoTienKhauTruCoc, h.LyDoKetThuc, h.TrangThai,
              DATE_FORMAT(h.NgayBD, '%Y-%m-%d') AS NgayBD,
              DATE_FORMAT(h.NgayKT, '%Y-%m-%d') AS NgayKT,
              DATE_FORMAT(h.NgayKy, '%Y-%m-%d') AS NgayKy,
              DATE_FORMAT(h.NgayKetThucThucTe, '%Y-%m-%d') AS NgayKetThucThucTe,
              p.MaKhu, p.TenPhong, p.SoNguoiToiDa, p.Gia AS GiaPhongHienTai,
              p.TrangThai AS TrangThaiPhong,
              kt.TenKhu, kt.MaND AS MaQuanLyKhu, kt.TrangThai AS TrangThaiKhu
       FROM HopDongThue h
       INNER JOIN Phong p ON h.MaPhong = p.MaPhong
       INNER JOIN KhuTro kt ON p.MaKhu = kt.MaKhu
       WHERE h.MaHDT = ?
       LIMIT 1 ${lockSql}`,
      [Number(maHDT)],
    );
    return rows[0] || null;
  },

  getHopDongCoBanById: async (maHDT, conn = db) =>
    HopDongModel.getById(maHDT, conn),

  getByMaPhongList: async (maPhongIds = [], conn = db) => {
    if (!Array.isArray(maPhongIds) || maPhongIds.length === 0) return [];
    const placeholders = maPhongIds.map(() => "?").join(",");
    const [rows] = await conn.execute(
      `SELECT MaHDT, MaPhong, MaHDTCu, LoaiLienKet, MaGiaLucKy, GiaPhongThoaThuan,
              DATE_FORMAT(NgayBD, '%Y-%m-%d') AS NgayBD,
              DATE_FORMAT(NgayKT, '%Y-%m-%d') AS NgayKT,
              DATE_FORMAT(NgayKy, '%Y-%m-%d') AS NgayKy,
              DATE_FORMAT(NgayKetThucThucTe, '%Y-%m-%d') AS NgayKetThucThucTe,
              TienCoc, TienCocChuyenTiep, SoTienHoanCoc, SoTienKhauTruCoc,
              LyDoKetThuc, TrangThai
       FROM HopDongThue
       WHERE MaPhong IN (${placeholders})
       ORDER BY MaHDT DESC`,
      maPhongIds.map(Number),
    );
    return rows;
  },

  getNguoiDungById: async (maND, conn = db) => {
    const [rows] = await conn.execute(
      `SELECT MaND, TenTK, Quyen, TrangThai
       FROM NguoiDung
       WHERE MaND = ?
       LIMIT 1`,
      [Number(maND)],
    );
    return rows[0] || null;
  },

  getNguoiDungByIds: async (ids = [], conn = db) => {
    if (!Array.isArray(ids) || ids.length === 0) return [];
    const placeholders = ids.map(() => "?").join(",");
    const [rows] = await conn.execute(
      `SELECT nd.MaND, nd.TenTK, nd.Quyen, nd.TrangThai,
              COALESCE(tt.HoTen, nd.TenTK) AS HoTen
       FROM NguoiDung nd
       LEFT JOIN ThongTinCaNhan tt ON nd.MaND = tt.MaND
       WHERE nd.MaND IN (${placeholders})`,
      ids.map(Number),
    );
    return rows;
  },

  // =========================================================================
  // B. TRUY VẤN PHỤC VỤ KIỂM TRA PHÂN QUYỀN & RÀNG BUỘC
  // =========================================================================

  checkPhongThuocQuanLy: async (maPhong, maND) => {
    const [rows] = await db.execute(
      `SELECT 1
       FROM Phong p
       INNER JOIN KhuTro kt ON p.MaKhu = kt.MaKhu
       WHERE p.MaPhong = ? AND kt.MaND = ?
       LIMIT 1`,
      [Number(maPhong), Number(maND)],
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
      [Number(maHDT), Number(maND)],
    );
    return rows.length > 0;
  },

  checkHopDongThuocKhachThue: async (maHDT, maND) => {
    const [rows] = await db.execute(
      `SELECT ct.MaCTHDT, ct.MaHDT, ct.MaND, ct.VaiTro,
              DATE_FORMAT(ct.NgayVao, '%Y-%m-%d') AS NgayVao,
              DATE_FORMAT(ct.NgayDi, '%Y-%m-%d') AS NgayDi,
              COALESCE(hstt.TrangThai, 'ChuaDangKy') AS TamTru,
              hdt.TrangThai AS TrangThaiHopDong, hdt.MaPhong,
              p.TenPhong, kt.MaKhu, kt.TenKhu, kt.MaND AS MaQuanLyKhu
       FROM ChiTietHopDongThue ct
       INNER JOIN HopDongThue hdt ON ct.MaHDT = hdt.MaHDT
       INNER JOIN Phong p ON hdt.MaPhong = p.MaPhong
       INNER JOIN KhuTro kt ON p.MaKhu = kt.MaKhu
       LEFT JOIN (
         SELECT MaCTHDT, TrangThai
         FROM (
           SELECT MaCTHDT, TrangThai,
                  ROW_NUMBER() OVER (
                    PARTITION BY MaCTHDT
                    ORDER BY CASE WHEN HoSoMoKey IS NOT NULL THEN 0 ELSE 1 END ASC, MaHSTT DESC
                  ) AS rn
           FROM HoSoTamTru
         ) r WHERE r.rn = 1
       ) hstt ON hstt.MaCTHDT = ct.MaCTHDT
       WHERE ct.MaHDT = ? AND ct.MaND = ?
       ORDER BY (ct.NgayDi IS NULL) DESC, ct.MaCTHDT DESC
       LIMIT 1`,
      [Number(maHDT), Number(maND)],
    );
    return rows[0] || null;
  },

  getPhongsByIds: async (
    maPhongIds = [],
    conn = db,
    { forUpdate = false } = {},
  ) => {
    if (!Array.isArray(maPhongIds) || maPhongIds.length === 0) return [];
    const sortedIds = [...new Set(maPhongIds.map(Number))].sort(
      (a, b) => a - b,
    );
    const placeholders = sortedIds.map(() => "?").join(",");
    const lockSql = forUpdate ? "FOR UPDATE" : "";
    const [rows] = await conn.execute(
      `SELECT p.MaPhong, p.MaKhu, p.TenPhong, p.Gia, p.SoNguoiToiDa, p.TrangThai,
              kt.TenKhu, kt.TrangThai AS TrangThaiKhu
       FROM Phong p
       INNER JOIN KhuTro kt ON p.MaKhu = kt.MaKhu
       WHERE p.MaPhong IN (${placeholders})
       ORDER BY p.MaPhong ASC
       ${lockSql}`,
      sortedIds,
    );
    return rows;
  },

  findChildContract: async (maHDTCu, excludeMaHDT = null, conn = db) => {
    const sql = excludeMaHDT
      ? `SELECT MaHDT, LoaiLienKet, TrangThai, MaPhong FROM HopDongThue WHERE MaHDTCu = ? AND MaHDT != ? LIMIT 1`
      : `SELECT MaHDT, LoaiLienKet, TrangThai, MaPhong FROM HopDongThue WHERE MaHDTCu = ? LIMIT 1`;
    const params = excludeMaHDT
      ? [Number(maHDTCu), Number(excludeMaHDT)]
      : [Number(maHDTCu)];
    const [rows] = await conn.execute(sql, params);
    return rows[0] || null;
  },

  getParentMaHDTCu: async (maHDT, conn = db) => {
    const [rows] = await conn.execute(
      `SELECT MaHDTCu FROM HopDongThue WHERE MaHDT = ? LIMIT 1`,
      [Number(maHDT)],
    );
    return rows[0]?.MaHDTCu ? Number(rows[0].MaHDTCu) : null;
  },

  findActiveByPhong: async (maPhong, excludeIds = [], conn = db) => {
    const excludes = excludeIds.map(Number).filter((id) => id > 0);
    const excludeSql = excludes.length
      ? ` AND MaHDT NOT IN (${excludes.map(() => "?").join(",")})`
      : "";
    const [rows] = await conn.execute(
      `SELECT MaHDT,
              DATE_FORMAT(NgayBD, '%Y-%m-%d') AS NgayBD,
              DATE_FORMAT(NgayKT, '%Y-%m-%d') AS NgayKT
       FROM HopDongThue
       WHERE MaPhong = ? AND TrangThai = 'ConHieuLuc' ${excludeSql}
       LIMIT 1`,
      [Number(maPhong), ...excludes],
    );
    return rows[0] || null;
  },

  findOverlappingByPhong: async (
    { maPhong, ngayBD, ngayKT, excludeIds = [] },
    conn = db,
  ) => {
    const excludes = excludeIds.map(Number).filter((id) => id > 0);
    const excludeSql = excludes.length
      ? ` AND MaHDT NOT IN (${excludes.map(() => "?").join(",")})`
      : "";
    const [rows] = await conn.execute(
      `SELECT MaHDT, TrangThai,
              DATE_FORMAT(NgayBD, '%Y-%m-%d') AS NgayBD,
              DATE_FORMAT(NgayKT, '%Y-%m-%d') AS NgayKT
       FROM HopDongThue
       WHERE MaPhong = ?
         AND TrangThai IN ('ConHieuLuc', 'ChoHieuLuc')
         AND NgayBD <= ?
         AND NgayKT >= ?
         ${excludeSql}
       LIMIT 1`,
      [Number(maPhong), ngayKT, ngayBD, ...excludes],
    );
    return rows[0] || null;
  },

  getCongNoByMaHDT: async (maHDT, conn = db) => {
    const [rows] = await conn.execute(
      `SELECT
         COUNT(*) AS SoHoaDonChuaThanhToan,
         COALESCE(SUM(GREATEST(TongTien - TienDaTra, 0)), 0) AS TongCongNo
       FROM HoaDon
       WHERE MaHDT = ? AND TongTien > TienDaTra`,
      [Number(maHDT)],
    );
    return {
      soHoaDonChuaThanhToan: Number(rows[0]?.SoHoaDonChuaThanhToan || 0),
      tongCongNo: Number(rows[0]?.TongCongNo || 0),
    };
  },

  // Kiểm tra toàn bộ 4 nhóm ràng buộc tham chiếu trước khi xóa hẳn hợp đồng (V2-Clean Safe Delete)
  getDeleteBlockers: async (maHDT, conn = db) => {
    const id = Number(maHDT);

    const [childRows] = await conn.execute(
      `SELECT MaHDT, LoaiLienKet, TrangThai
       FROM HopDongThue
       WHERE MaHDTCu = ?
       ORDER BY MaHDT ASC`,
      [id],
    );

    const [hoaDonRows] = await conn.execute(
      `SELECT COUNT(*) AS cnt FROM HoaDon WHERE MaHDT = ?`,
      [id],
    );

    const [datPhongRows] = await conn.execute(
      `SELECT COUNT(*) AS cnt FROM DatPhong WHERE MaHDT = ?`,
      [id],
    );

    const [tamTruRows] = await conn.execute(
      `SELECT
         h.TrangThai,
         COALESCE(tt.HoTen, nd.TenTK) AS HoTen
       FROM ChiTietHopDongThue ct
       INNER JOIN HoSoTamTru h ON h.MaCTHDT = ct.MaCTHDT
       INNER JOIN NguoiDung nd ON ct.MaND = nd.MaND
       LEFT JOIN ThongTinCaNhan tt ON nd.MaND = tt.MaND
       WHERE ct.MaHDT = ?
         AND h.TrangThai <> 'ChuaDangKy'`,
      [id],
    );

    return {
      childContracts: childRows,
      soHopDongNoiTiep: childRows.length,
      soHoaDon: Number(hoaDonRows[0]?.cnt || 0),
      soDatPhong: Number(datPhongRows[0]?.cnt || 0),
      soHoSoTamTruDaPhatSinh: tamTruRows.length,
      danhSachTamTruDaPhatSinh: tamTruRows,
    };
  },

  // Giữ alias tương thích ngược nếu có nơi gọi tên cũ
  findFirstLinkedRecordsForDelete: async (maHDT, conn = db) => {
    const blockers = await HopDongModel.getDeleteBlockers(maHDT, conn);
    return {
      childContract: blockers.childContracts[0] || null,
      hoaDon: blockers.soHoaDon > 0 ? { cnt: blockers.soHoaDon } : null,
      datPhong: blockers.soDatPhong > 0 ? { cnt: blockers.soDatPhong } : null,
      registeredTamTru: blockers.danhSachTamTruDaPhatSinh[0] || null,
      ...blockers,
    };
  },

  // =========================================================================
  // C. TRUY VẤN ĐỌC DANH SÁCH, CHI TIẾT & DỮ LIỆU KHỞI TẠO
  // =========================================================================

  getDanhSachHopDong: async ({
    trangThai = "",
    maKhu = "",
    maPhong = "",
    loaiLienKet = "",
    maND = null,
    quyen = "",
  }) => {
    const todayVN = getTodayVN();
    let sql = `
      SELECT
        hdt.MaHDT, hdt.MaPhong, hdt.MaHDTCu, hdt.LoaiLienKet,
        hdt.MaGiaLucKy,
        COALESCE(hdt.GiaPhongThoaThuan, p.Gia) AS GiaPhongThoaThuan,
        COALESCE(hdt.GiaPhongThoaThuan, p.Gia) AS GiaPhong,
        p.Gia AS GiaPhongHienTai,
        p.SoNguoiToiDa,
        DATE_FORMAT(hdt.NgayBD, '%Y-%m-%d') AS NgayBD,
        DATE_FORMAT(hdt.NgayKT, '%Y-%m-%d') AS NgayKT,
        DATE_FORMAT(hdt.NgayKy, '%Y-%m-%d') AS NgayKy,
        DATE_FORMAT(hdt.NgayKetThucThucTe, '%Y-%m-%d') AS NgayKetThucThucTe,
        hdt.TienCoc,
        COALESCE(hdt.TienCocChuyenTiep, 0) AS TienCocChuyenTiep,
        hdt.SoTienHoanCoc,
        hdt.SoTienKhauTruCoc,
        hdt.LyDoKetThuc,
        hdt.TrangThai,
        p.TenPhong, p.DienTich, p.TrangThai AS TrangThaiPhong,
        kt.MaKhu, kt.TenKhu, kt.DiaChi AS DiaChiKhu,
        ndDaiDien.MaND AS MaNDDaiDien,
        COALESCE(ttcnDaiDien.HoTen, ndDaiDien.TenTK) AS TenDaiDien,
        ttcnDaiDien.SDT AS SDTDaiDien,
        ttcnDaiDien.CCCD AS CCCDDaiDien,
        COALESCE(tvCount.SoThanhVien, 0) AS SoThanhVien,
        COALESCE(hdDebt.TongCongNo, 0) AS TongCongNo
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
        SELECT MaHDT, COALESCE(SUM(GREATEST(TongTien - TienDaTra, 0)), 0) AS TongCongNo
        FROM HoaDon
        WHERE TongTien > TienDaTra
        GROUP BY MaHDT
      ) hdDebt ON hdDebt.MaHDT = hdt.MaHDT
      LEFT JOIN (
        SELECT MaHDT, MaND
        FROM (
          SELECT MaHDT, MaND,
                 ROW_NUMBER() OVER (
                   PARTITION BY MaHDT
                   ORDER BY CASE WHEN NgayDi IS NULL OR NgayDi > ? THEN 0 ELSE 1 END ASC,
                            NgayVao ASC, MaCTHDT ASC
                 ) AS rn
          FROM ChiTietHopDongThue
          WHERE VaiTro = 'DaiDien'
        ) rankedDaiDien
        WHERE rankedDaiDien.rn = 1
      ) ctdd ON ctdd.MaHDT = hdt.MaHDT
      LEFT JOIN NguoiDung ndDaiDien ON ctdd.MaND = ndDaiDien.MaND
      LEFT JOIN ThongTinCaNhan ttcnDaiDien ON ndDaiDien.MaND = ttcnDaiDien.MaND
      WHERE 1 = 1
    `;
    const params = [todayVN, todayVN];

    if (quyen !== "ChuTro") {
      sql += ` AND kt.MaND = ?`;
      params.push(Number(maND));
    }
    if (trangThai) {
      sql += ` AND hdt.TrangThai = ?`;
      params.push(trangThai);
    }
    if (loaiLienKet) {
      sql += ` AND hdt.LoaiLienKet = ?`;
      params.push(loaiLienKet);
    }
    if (maKhu) {
      sql += ` AND kt.MaKhu = ?`;
      params.push(Number(maKhu));
    }
    if (maPhong) {
      sql += ` AND p.MaPhong = ?`;
      params.push(Number(maPhong));
    }

    sql += `
      ORDER BY
        CASE
          WHEN hdt.TrangThai = 'ConHieuLuc' THEN 0
          WHEN hdt.TrangThai = 'ChoHieuLuc' THEN 1
          ELSE 2
        END ASC,
        hdt.MaHDT DESC
    `;

    const [rows] = await db.execute(sql, params);
    return rows.map((row) => decryptFields(row, ["SDTDaiDien", "CCCDDaiDien"]));
  },

  getChiTietBaseById: async (maHDT) => {
    const [rows] = await db.execute(
      `SELECT
        hdt.MaHDT, hdt.MaPhong, hdt.MaHDTCu, hdt.LoaiLienKet,
        hdt.MaGiaLucKy,
        COALESCE(hdt.GiaPhongThoaThuan, p.Gia) AS GiaPhongThoaThuan,
        COALESCE(hdt.GiaPhongThoaThuan, p.Gia) AS GiaPhong,
        p.Gia AS GiaPhongHienTai,
        p.SoNguoiToiDa,
        DATE_FORMAT(hdt.NgayBD, '%Y-%m-%d') AS NgayBD,
        DATE_FORMAT(hdt.NgayKT, '%Y-%m-%d') AS NgayKT,
        DATE_FORMAT(hdt.NgayKy, '%Y-%m-%d') AS NgayKy,
        DATE_FORMAT(hdt.NgayKetThucThucTe, '%Y-%m-%d') AS NgayKetThucThucTe,
        DATE_FORMAT(hdtCu.NgayKy, '%Y-%m-%d') AS NgayKyHopDongCu,
        pCu.TenPhong AS TenPhongHopDongCu,
        hdt.TienCoc,
        COALESCE(hdt.TienCocChuyenTiep, 0) AS TienCocChuyenTiep,
        hdt.SoTienHoanCoc,
        hdt.SoTienKhauTruCoc,
        hdt.LyDoKetThuc,
        hdt.TrangThai,
        p.TenPhong, p.DienTich, p.TrangThai AS TrangThaiPhong,
        kt.MaKhu, kt.TenKhu, kt.DiaChi AS DiaChiKhuTro,
        chuTro.MaND AS MaChuTro,
        COALESCE(ttcnChuTro.HoTen, chuTro.TenTK) AS TenChuTro,
        ttcnChuTro.GioiTinh AS GioiTinhChuTro,
        ttcnChuTro.CCCD AS CCCDChuTro,
        DATE_FORMAT(ttcnChuTro.NgayCap, '%Y-%m-%d') AS NgayCapChuTro,
        ttcnChuTro.NoiCap AS NoiCapChuTro,
        DATE_FORMAT(ttcnChuTro.NamSinh, '%Y-%m-%d') AS NamSinhChuTro,
        ttcnChuTro.SDT AS SDTChuTro,
        ttcnChuTro.Email AS EmailChuTro,
        ttcnChuTro.DiaChi AS DiaChiChuTro
      FROM HopDongThue hdt
      LEFT JOIN HopDongThue hdtCu ON hdt.MaHDTCu = hdtCu.MaHDT
      LEFT JOIN Phong pCu ON hdtCu.MaPhong = pCu.MaPhong
      INNER JOIN Phong p ON hdt.MaPhong = p.MaPhong
      INNER JOIN KhuTro kt ON p.MaKhu = kt.MaKhu
      INNER JOIN NguoiDung chuTro ON kt.MaND = chuTro.MaND
      LEFT JOIN ThongTinCaNhan ttcnChuTro ON chuTro.MaND = ttcnChuTro.MaND
      WHERE hdt.MaHDT = ?
      LIMIT 1`,
      [Number(maHDT)],
    );
    if (!rows[0]) return null;
    return decryptFields(rows[0], [
      "CCCDChuTro",
      "NoiCapChuTro",
      "SDTChuTro",
      "EmailChuTro",
      "DiaChiChuTro",
    ]);
  },

  getThongTinNganHangChuTro: async (maChuTro) => {
    const [rows] = await db.execute(
      `SELECT tt.TenNganHang, tt.STK, tt.ChuTaiKhoan
       FROM ThongTinThanhToan tt
       INNER JOIN NguoiDung nd ON tt.MaND = nd.MaND
       WHERE tt.MaND = ? OR nd.Quyen = 'ChuTro'
       ORDER BY (tt.MaND = ?) DESC, (nd.TrangThai = 'HoatDong') DESC, tt.MaTTTT ASC
       LIMIT 1`,
      [Number(maChuTro), Number(maChuTro)],
    );
    return rows[0] || null;
  },

  getTienIchByMaPhong: async (maPhong) => {
    const [rows] = await db.execute(
      `SELECT ti.MaTI, ti.TenTI, ti.MoTa, ti.TrangThai
       FROM ChiTietTienIch ctti
       INNER JOIN TienIch ti ON ctti.MaTI = ti.MaTI
       WHERE ctti.MaPhong = ?`,
      [Number(maPhong)],
    );
    return rows;
  },

  getChiSoBanGiao: async (maPhong, ngayBD) => {
    const [rows] = await db.execute(
      `SELECT MaCS, LoaiChiSo, SoDienCu, SoDienMoi, SoNuocCu, SoNuocMoi,
              DATE_FORMAT(NgayGhi, '%Y-%m-%d') AS NgayGhi, GhiChu
       FROM ChiSoDienNuoc
       WHERE MaPhong = ?
         AND NgayGhi BETWEEN DATE_SUB(?, INTERVAL 7 DAY) AND DATE_ADD(?, INTERVAL 7 DAY)
       ORDER BY (LoaiChiSo = 'BanGiao') DESC, ABS(DATEDIFF(NgayGhi, ?)) ASC, MaCS DESC
       LIMIT 1`,
      [Number(maPhong), ngayBD, ngayBD, ngayBD],
    );
    if (rows[0]) return rows[0];

    const [fallback] = await db.execute(
      `SELECT MaCS, LoaiChiSo, SoDienCu, SoDienMoi, SoNuocCu, SoNuocMoi,
              DATE_FORMAT(NgayGhi, '%Y-%m-%d') AS NgayGhi, GhiChu
       FROM ChiSoDienNuoc
       WHERE MaPhong = ? AND NgayGhi <= ?
       ORDER BY NgayGhi DESC, MaCS DESC
       LIMIT 1`,
      [Number(maPhong), ngayBD],
    );
    return fallback[0] || null;
  },

  getHoaDonMoiNhatByMaHDT: async (maHDT) => {
    const [rows] = await db.execute(
      `SELECT
         hd.MaHD, hd.MaCS, hd.MaHDT, hd.MaGia, hd.SoNgayO,
         hd.TienPhong, hd.TienDien, hd.TienNuoc, hd.TienPhuPhi,
         hd.TienPhatSinh, hd.TongTien, hd.TienDaTra, hd.GhiChu,
         DATE_FORMAT(hd.NgayTinh, '%Y-%m-%d') AS NgayTinh,
         csdn.SoDienCu, csdn.SoDienMoi, csdn.SoNuocCu, csdn.SoNuocMoi,
         DATE_FORMAT(csdn.NgayGhi, '%Y-%m-%d') AS NgayGhi,
         gdn.GiaDien, gdn.GiaNuoc
       FROM HoaDon hd
       INNER JOIN ChiSoDienNuoc csdn ON hd.MaCS = csdn.MaCS
       INNER JOIN GiaDienNuoc gdn ON hd.MaGia = gdn.MaGia
       WHERE hd.MaHDT = ?
       ORDER BY hd.NgayTinh DESC, hd.MaHD DESC
       LIMIT 1`,
      [Number(maHDT)],
    );
    return rows[0] || null;
  },

  getPhongChoTaoMoi: async (maND = null, quyen = "") => {
    let sql = `
      SELECT
        p.MaPhong, p.MaKhu, p.TenPhong, p.DienTich, p.Gia, p.SoNguoiToiDa, p.TrangThai,
        kt.TenKhu, kt.DiaChi,
        COALESCE(
          (SELECT csdn.SoDienMoi FROM ChiSoDienNuoc csdn
           WHERE csdn.MaPhong = p.MaPhong
           ORDER BY csdn.NgayGhi DESC, csdn.MaCS DESC LIMIT 1), 0
        ) AS ChiSoDienGanNhat,
        COALESCE(
          (SELECT csdn.SoNuocMoi FROM ChiSoDienNuoc csdn
           WHERE csdn.MaPhong = p.MaPhong
           ORDER BY csdn.NgayGhi DESC, csdn.MaCS DESC LIMIT 1), 0
        ) AS ChiSoNuocGanNhat
      FROM Phong p
      INNER JOIN KhuTro kt ON p.MaKhu = kt.MaKhu
      WHERE kt.TrangThai = 'HoatDong'
    `;
    const params = [];
    if (quyen && quyen !== "ChuTro") {
      sql += ` AND kt.MaND = ?`;
      params.push(Number(maND));
    }
    sql += ` ORDER BY kt.MaKhu ASC, p.TenPhong ASC`;
    const [rows] = await db.execute(sql, params);
    return rows;
  },

  getKhachThueHoatDong: async () => {
    const todayVN = getTodayVN();
    const [rows] = await db.execute(
      `SELECT
        nd.MaND,
        nd.TenTK,
        COALESCE(tt.HoTen, nd.TenTK) AS HoTen,
        tt.GioiTinh,
        tt.CCCD,
        DATE_FORMAT(tt.NgayCap, '%Y-%m-%d') AS NgayCap,
        tt.NoiCap,
        DATE_FORMAT(tt.NamSinh, '%Y-%m-%d') AS NamSinh,
        tt.SDT,
        tt.Email,
        tt.DiaChi,
        tt.NgheNghiep,
        CASE
          WHEN hd_info.MaHDT IS NOT NULL THEN 1
          ELSE 0
        END AS CoHopDongHoacQuaHan,
        hd_info.MaHDT AS MaHDTGanNhat,
        hd_info.TrangThai AS TrangThaiHopDongGanNhat,
        hd_info.TenPhong AS TenPhongGanNhat,
        hd_info.DsMaHDTLienQuan
      FROM NguoiDung nd
      LEFT JOIN ThongTinCaNhan tt ON nd.MaND = tt.MaND
      LEFT JOIN (
        SELECT
          ranked.MaND,
          MAX(CASE WHEN ranked.rn = 1 THEN ranked.MaHDT END) AS MaHDT,
          MAX(CASE WHEN ranked.rn = 1 THEN ranked.TrangThai END) AS TrangThai,
          MAX(CASE WHEN ranked.rn = 1 THEN ranked.TenPhong END) AS TenPhong,
          GROUP_CONCAT(DISTINCT ranked.MaHDT ORDER BY ranked.MaHDT DESC) AS DsMaHDTLienQuan
        FROM (
          SELECT
            ct.MaND,
            hdt.MaHDT,
            hdt.TrangThai,
            p.TenPhong,
            ROW_NUMBER() OVER (
              PARTITION BY ct.MaND
              ORDER BY
                CASE hdt.TrangThai
                  WHEN 'ConHieuLuc' THEN 1
                  WHEN 'ChoHieuLuc' THEN 2
                  WHEN 'HetHan' THEN 3
                  ELSE 4
                END ASC,
                hdt.MaHDT DESC
            ) AS rn
          FROM ChiTietHopDongThue ct
          INNER JOIN HopDongThue hdt ON ct.MaHDT = hdt.MaHDT
          INNER JOIN Phong p ON hdt.MaPhong = p.MaPhong
          WHERE
            (
              hdt.TrangThai IN ('ConHieuLuc', 'ChoHieuLuc')
              AND (ct.NgayDi IS NULL OR ct.NgayDi > ?)
            )
            OR (
              hdt.TrangThai = 'HetHan'
              AND NOT EXISTS (
                SELECT 1
                FROM HopDongThue child
                WHERE child.MaHDTCu = hdt.MaHDT
              )
            )
        ) ranked
        GROUP BY ranked.MaND
      ) hd_info ON hd_info.MaND = nd.MaND
      WHERE nd.Quyen = 'KhachThue'
        AND nd.TrangThai = 'HoatDong'
      ORDER BY CoHopDongHoacQuaHan ASC, HoTen ASC, nd.MaND DESC`,
      [todayVN],
    );

    return rows.map((row) => ({
      ...decryptFields(row, ["CCCD", "NoiCap", "SDT", "Email", "DiaChi"]),
      CoHopDongHoacQuaHan: Boolean(Number(row.CoHopDongHoacQuaHan)),
      MaHDTGanNhat: row.MaHDTGanNhat ? Number(row.MaHDTGanNhat) : null,
      TrangThaiHopDongGanNhat: row.TrangThaiHopDongGanNhat || null,
      TenPhongGanNhat: row.TenPhongGanNhat || null,
      DsMaHDTLienQuan: row.DsMaHDTLienQuan ? String(row.DsMaHDTLienQuan) : null,
    }));
  },

  getPhiDichVuApDung: async (maND = null, quyen = "") => {
    let sql = `
      SELECT
        dv.MaDV AS MaPDV, dv.MaDV, dv.MaKhu, k.TenKhu,
        dv.TenDV AS TenPDV, dv.TenDV, dv.NhomDichVu,
        dv.DonGia AS Gia, dv.DonGia, dv.DonViTinh, dv.CachTinh,
        dv.MoTa AS GhiChu, dv.MoTa
      FROM PhiDichVu dv
      LEFT JOIN KhuTro k ON dv.MaKhu = k.MaKhu
      WHERE dv.TrangThai = 'DangApDung'
    `;
    const params = [];
    if (quyen && quyen !== "ChuTro") {
      sql += ` AND (dv.MaKhu IS NULL OR k.MaND = ?)`;
      params.push(Number(maND));
    }
    sql += ` ORDER BY (dv.MaKhu IS NOT NULL) DESC, dv.MaDV ASC`;
    const [rows] = await db.execute(sql, params);
    return rows;
  },

  getHopDongChuaNoiTiep: async (maND = null, quyen = "") => {
    let sql = `
      SELECT
        hdt.MaHDT, hdt.MaPhong, p.MaKhu, p.TenPhong, kt.TenKhu,
        hdt.LoaiLienKet, hdt.TienCoc,
        COALESCE(hdt.GiaPhongThoaThuan, p.Gia) AS GiaPhongThoaThuan,
        DATE_FORMAT(hdt.NgayBD, '%Y-%m-%d') AS NgayBD,
        DATE_FORMAT(hdt.NgayKT, '%Y-%m-%d') AS NgayKT,
        hdt.TrangThai
      FROM HopDongThue hdt
      INNER JOIN Phong p ON hdt.MaPhong = p.MaPhong
      INNER JOIN KhuTro kt ON p.MaKhu = kt.MaKhu
      WHERE NOT EXISTS (
        SELECT 1 FROM HopDongThue h_child WHERE h_child.MaHDTCu = hdt.MaHDT
      )
    `;
    const params = [];
    if (quyen && quyen !== "ChuTro") {
      sql += ` AND kt.MaND = ?`;
      params.push(Number(maND));
    }
    sql += ` ORDER BY hdt.MaHDT DESC`;
    const [rows] = await db.execute(sql, params);
    return rows;
  },

  getDanhSachHopDongCuaToi: async (
    maND,
    { trangThai = "", tuKhoa = "" } = {},
  ) => {
    const todayVN = getTodayVN();
    let sql = `
      SELECT
        hdt.MaHDT, hdt.MaPhong, hdt.MaHDTCu, hdt.LoaiLienKet,
        COALESCE(hdt.GiaPhongThoaThuan, p.Gia) AS GiaPhongThoaThuan,
        COALESCE(hdt.GiaPhongThoaThuan, p.Gia) AS GiaPhong,
        p.SoNguoiToiDa,
        DATE_FORMAT(hdt.NgayBD, '%Y-%m-%d') AS NgayBD,
        DATE_FORMAT(hdt.NgayKT, '%Y-%m-%d') AS NgayKT,
        DATE_FORMAT(hdt.NgayKy, '%Y-%m-%d') AS NgayKy,
        DATE_FORMAT(hdt.NgayKetThucThucTe, '%Y-%m-%d') AS NgayKetThucThucTe,
        hdt.TienCoc,
        COALESCE(hdt.TienCocChuyenTiep, 0) AS TienCocChuyenTiep,
        hdt.SoTienHoanCoc, hdt.SoTienKhauTruCoc, hdt.LyDoKetThuc, hdt.TrangThai,
        p.TenPhong, p.DienTich, p.TrangThai AS TrangThaiPhong,
        kt.MaKhu, kt.TenKhu, kt.DiaChi AS DiaChiKhu,
        ctCuaToi.MaCTHDT,
        ctCuaToi.VaiTro AS VaiTroCuaToi,
        COALESCE(hstt.TrangThai, 'ChuaDangKy') AS TamTruCuaToi,
        DATE_FORMAT(ctCuaToi.NgayVao, '%Y-%m-%d') AS NgayVaoCuaToi,
        DATE_FORMAT(ctCuaToi.NgayDi, '%Y-%m-%d') AS NgayDiCuaToi,
        quanLy.MaND AS MaQuanLy,
        COALESCE(ttcnQL.HoTen, quanLy.TenTK) AS TenQuanLy,
        ttcnQL.SDT AS SDTQuanLy,
        COALESCE(tvCount.SoThanhVien, 0) AS SoThanhVien,
        EXISTS (
          SELECT 1 FROM ThongBao tb
          WHERE tb.NDGui = ?
            AND tb.MaTBGoc IS NULL
            AND (
              tb.TieuDe LIKE CONCAT('%[Yêu cầu hủy HĐ #', hdt.MaHDT, ']%')
              OR tb.TieuDe LIKE CONCAT('%[Yêu cầu rời phòng - HĐ #', hdt.MaHDT, ']%')
            )
            AND NOT EXISTS (SELECT 1 FROM ThongBao reply WHERE reply.MaTBGoc = tb.MaTB)
        ) AS DaGuiYeuCauHuy
      FROM (
        SELECT * FROM (
          SELECT ct.*,
                 ROW_NUMBER() OVER (
                   PARTITION BY ct.MaHDT
                   ORDER BY (ct.NgayDi IS NULL) DESC, ct.MaCTHDT DESC
                 ) AS rn
          FROM ChiTietHopDongThue ct
          WHERE ct.MaND = ?
        ) rankedCT WHERE rankedCT.rn = 1
      ) ctCuaToi
      INNER JOIN HopDongThue hdt ON ctCuaToi.MaHDT = hdt.MaHDT
      INNER JOIN Phong p ON hdt.MaPhong = p.MaPhong
      INNER JOIN KhuTro kt ON p.MaKhu = kt.MaKhu
      INNER JOIN NguoiDung quanLy ON kt.MaND = quanLy.MaND
      LEFT JOIN ThongTinCaNhan ttcnQL ON quanLy.MaND = ttcnQL.MaND
      LEFT JOIN (
        SELECT MaCTHDT, TrangThai FROM (
          SELECT MaCTHDT, TrangThai,
                 ROW_NUMBER() OVER (
                   PARTITION BY MaCTHDT
                   ORDER BY CASE WHEN HoSoMoKey IS NOT NULL THEN 0 ELSE 1 END ASC, MaHSTT DESC
                 ) AS rn
          FROM HoSoTamTru
        ) r WHERE r.rn = 1
      ) hstt ON hstt.MaCTHDT = ctCuaToi.MaCTHDT
      LEFT JOIN (
        SELECT MaHDT, COUNT(*) AS SoThanhVien
        FROM ChiTietHopDongThue
        WHERE NgayDi IS NULL OR NgayDi > ?
        GROUP BY MaHDT
      ) tvCount ON tvCount.MaHDT = hdt.MaHDT
      WHERE 1 = 1
    `;
    const params = [Number(maND), Number(maND), todayVN];

    if (trangThai && trangThai.trim() !== "") {
      sql += ` AND hdt.TrangThai = ?`;
      params.push(trangThai.trim());
    }
    if (tuKhoa && tuKhoa.trim() !== "") {
      const kw = `%${tuKhoa.trim()}%`;
      sql += ` AND (CAST(hdt.MaHDT AS CHAR) LIKE ? OR p.TenPhong LIKE ? OR kt.TenKhu LIKE ?)`;
      params.push(kw, kw, kw);
    }

    sql += `
      ORDER BY
        CASE
          WHEN hdt.TrangThai = 'ConHieuLuc' THEN 0
          WHEN hdt.TrangThai = 'ChoHieuLuc' THEN 1
          ELSE 2
        END ASC,
        hdt.MaHDT DESC
    `;

    const [rows] = await db.execute(sql, params);
    return rows.map((row) => ({
      ...row,
      SDTQuanLy: safeDecrypt(row.SDTQuanLy),
      DaGuiYeuCauHuy: Boolean(row.DaGuiYeuCauHuy),
    }));
  },

  getNguoiNhanYeuCauHuyHopDong: async (maHDT, excludeMaND) => {
    const [[khuRows], [chuTroRows], [ltbRows], [senderRows]] =
      await Promise.all([
        db.execute(
          `SELECT kt.MaND AS MaQuanLy, p.TenPhong, kt.TenKhu
         FROM HopDongThue hdt
         INNER JOIN Phong p ON hdt.MaPhong = p.MaPhong
         INNER JOIN KhuTro kt ON p.MaKhu = kt.MaKhu
         WHERE hdt.MaHDT = ? LIMIT 1`,
          [Number(maHDT)],
        ),
        db.execute(
          `SELECT MaND FROM NguoiDung
         WHERE Quyen = 'ChuTro' AND TrangThai = 'HoatDong' AND MaND != ?`,
          [Number(excludeMaND)],
        ),
        db.execute(
          `SELECT MaLTB FROM LoaiThongBao
         ORDER BY CASE
           WHEN TenLTB LIKE '%hợp đồng%' OR TenLTB LIKE '%Hợp đồng%' THEN 0
           WHEN TenLTB LIKE '%phản ánh%' OR TenLTB LIKE '%sự cố%' OR TenLTB LIKE '%yêu cầu%' THEN 1
           ELSE 2 END ASC, MaLTB ASC LIMIT 1`,
        ),
        db.execute(
          `SELECT COALESCE(tt.HoTen, nd.TenTK) AS HoTen, tt.SDT
         FROM NguoiDung nd
         LEFT JOIN ThongTinCaNhan tt ON nd.MaND = tt.MaND
         WHERE nd.MaND = ? LIMIT 1`,
          [Number(excludeMaND)],
        ),
      ]);

    const recipientSet = new Set();
    if (
      khuRows[0]?.MaQuanLy &&
      Number(khuRows[0].MaQuanLy) !== Number(excludeMaND)
    ) {
      recipientSet.add(Number(khuRows[0].MaQuanLy));
    }
    chuTroRows.forEach((r) => recipientSet.add(Number(r.MaND)));

    return {
      dsNguoiNhan: Array.from(recipientSet),
      maLTB: ltbRows[0]?.MaLTB || 1,
      tenPhong: khuRows[0]?.TenPhong || "",
      tenKhu: khuRows[0]?.TenKhu || "",
      tenNguoiGui: senderRows[0]?.HoTen || "Khách thuê",
      sdtNguoiGui: safeDecrypt(senderRows[0]?.SDT) || "",
    };
  },

  checkDaGuiYeuCauHuy: async (maHDT, maND) => {
    const [rows] = await db.execute(
      `SELECT tb.MaTB, tb.NgayGui
       FROM ThongBao tb
       WHERE tb.NDGui = ?
         AND tb.MaTBGoc IS NULL
         AND (tb.TieuDe LIKE ? OR tb.TieuDe LIKE ?)
         AND NOT EXISTS (SELECT 1 FROM ThongBao reply WHERE reply.MaTBGoc = tb.MaTB)
       ORDER BY tb.NgayGui DESC LIMIT 1`,
      [
        Number(maND),
        `%[Yêu cầu hủy HĐ #${Number(maHDT)}]%`,
        `%[Yêu cầu rời phòng - HĐ #${Number(maHDT)}]%`,
      ],
    );
    return rows[0] || null;
  },

  // =========================================================================
  // D. TRUY VẤN GHI THUẦN TÚY (Thực thi bên trong Transaction do Service quản lý)
  // =========================================================================

  insert: async (
    {
      MaPhong,
      MaHDTCu = null,
      LoaiLienKet = "KhoiTao",
      MaGiaLucKy = null,
      GiaPhongThoaThuan,
      NgayBD,
      NgayKT,
      NgayKy,
      TienCoc = 0,
      TienCocChuyenTiep = 0,
      TrangThai = "ConHieuLuc",
    },
    conn = db,
  ) => {
    const [res] = await conn.execute(
      `INSERT INTO HopDongThue
         (MaPhong, MaHDTCu, LoaiLienKet, MaGiaLucKy, GiaPhongThoaThuan,
          NgayBD, NgayKT, NgayKy, TienCoc, TienCocChuyenTiep, TrangThai)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        Number(MaPhong),
        MaHDTCu ? Number(MaHDTCu) : null,
        LoaiLienKet,
        MaGiaLucKy ? Number(MaGiaLucKy) : null,
        Number(GiaPhongThoaThuan) || 0,
        NgayBD,
        NgayKT,
        NgayKy,
        Number(TienCoc) || 0,
        Number(TienCocChuyenTiep) || 0,
        TrangThai,
      ],
    );
    return res.insertId;
  },

  updateCore: async (
    maHDT,
    {
      MaPhong,
      GiaPhongThoaThuan,
      NgayBD,
      NgayKT,
      NgayKy,
      NgayKetThucThucTe = null,
      TienCoc,
      TienCocChuyenTiep,
      TrangThai,
    },
    conn = db,
  ) => {
    const [res] = await conn.execute(
      `UPDATE HopDongThue
       SET MaPhong = ?,
           GiaPhongThoaThuan = ?,
           NgayBD = ?,
           NgayKT = ?,
           NgayKy = ?,
           NgayKetThucThucTe = COALESCE(?, NgayKetThucThucTe),
           TienCoc = ?,
           TienCocChuyenTiep = ?,
           TrangThai = ?
       WHERE MaHDT = ?`,
      [
        Number(MaPhong),
        Number(GiaPhongThoaThuan) || 0,
        NgayBD,
        NgayKT,
        NgayKy,
        NgayKetThucThucTe,
        Number(TienCoc) || 0,
        Number(TienCocChuyenTiep) || 0,
        TrangThai,
        Number(maHDT),
      ],
    );
    return res.affectedRows > 0;
  },

  closeWithSettlement: async (
    maHDT,
    {
      TrangThai,
      NgayKetThucThucTe,
      SoTienHoanCoc = null,
      SoTienKhauTruCoc = null,
      LyDoKetThuc = null,
    },
    conn = db,
  ) => {
    const [res] = await conn.execute(
      `UPDATE HopDongThue
       SET TrangThai = ?,
           NgayKetThucThucTe = COALESCE(?, NgayKetThucThucTe),
           SoTienHoanCoc = COALESCE(?, SoTienHoanCoc),
           SoTienKhauTruCoc = COALESCE(?, SoTienKhauTruCoc),
           LyDoKetThuc = COALESCE(?, LyDoKetThuc)
       WHERE MaHDT = ?`,
      [
        TrangThai,
        NgayKetThucThucTe,
        SoTienHoanCoc,
        SoTienKhauTruCoc,
        LyDoKetThuc,
        Number(maHDT),
      ],
    );
    return res.affectedRows > 0;
  },

  deleteById: async (maHDT, conn = db) => {
    const [res] = await conn.execute(
      `DELETE FROM HopDongThue WHERE MaHDT = ?`,
      [Number(maHDT)],
    );
    return res.affectedRows > 0;
  },

  // Hỗ trợ đồng bộ trạng thái phòng, thẻ, chỉ số, đặt phòng & tự động hết hạn/kích hoạt
  getExpiredActiveContracts: async (todayVN) => {
    const [rows] = await db.execute(
      `SELECT MaHDT, MaPhong FROM HopDongThue WHERE TrangThai = 'ConHieuLuc' AND NgayKT < ?`,
      [todayVN],
    );
    return rows;
  },

  getReadyPendingContracts: async (todayVN) => {
    const [rows] = await db.execute(
      `SELECT MaHDT, MaPhong
       FROM HopDongThue
       WHERE TrangThai = 'ChoHieuLuc' AND NgayBD <= ? AND NgayKT >= ?
       ORDER BY NgayBD ASC, MaHDT ASC`,
      [todayVN, todayVN],
    );
    return rows;
  },

  markExpiredByIds: async (ids = [], conn = db) => {
    if (!ids.length) return 0;
    const placeholders = ids.map(() => "?").join(",");
    const [res] = await conn.execute(
      `UPDATE HopDongThue SET TrangThai = 'HetHan' WHERE MaHDT IN (${placeholders})`,
      ids.map(Number),
    );
    return res.affectedRows;
  },

  activatePendingIfRoomFree: async (maHDT, maPhong, conn = db) => {
    const [activeCheck] = await conn.execute(
      `SELECT MaHDT FROM HopDongThue WHERE MaPhong = ? AND TrangThai = 'ConHieuLuc' LIMIT 1 FOR UPDATE`,
      [Number(maPhong)],
    );
    if (activeCheck.length > 0) return false;
    const [res] = await conn.execute(
      `UPDATE HopDongThue SET TrangThai = 'ConHieuLuc' WHERE MaHDT = ? AND TrangThai = 'ChoHieuLuc'`,
      [Number(maHDT)],
    );
    return res.affectedRows > 0;
  },

  getPhongTrangThai: async (maPhong, conn = db) => {
    const [rows] = await conn.execute(
      `SELECT TrangThai FROM Phong WHERE MaPhong = ? LIMIT 1`,
      [Number(maPhong)],
    );
    return rows[0] || null;
  },

  countActiveByPhong: async (maPhong, conn = db) => {
    const [rows] = await conn.execute(
      `SELECT COUNT(*) AS cnt FROM HopDongThue WHERE MaPhong = ? AND TrangThai = 'ConHieuLuc'`,
      [Number(maPhong)],
    );
    return Number(rows[0]?.cnt || 0);
  },

  countActiveDatCocByPhong: async (maPhong, conn = db) => {
    const [rows] = await conn.execute(
      `SELECT COUNT(*) AS cnt FROM DatPhong WHERE MaPhong = ? AND TrangThai = 'DaDatCoc'`,
      [Number(maPhong)],
    );
    return Number(rows[0]?.cnt || 0);
  },

  updatePhongTrangThai: async (maPhong, trangThai, conn = db) => {
    await conn.execute(`UPDATE Phong SET TrangThai = ? WHERE MaPhong = ?`, [
      trangThai,
      Number(maPhong),
    ]);
  },

  markAllActiveMembersLeft: async (maHDT, ngayDi, conn = db) => {
    await conn.execute(
      `UPDATE ChiTietHopDongThue
       SET NgayDi = GREATEST(NgayVao, ?)
       WHERE MaHDT = ? AND NgayDi IS NULL`,
      [ngayDi, Number(maHDT)],
    );
  },

  hasActiveMemberInContract: async (maHDT, maND, conn = db) => {
    const [rows] = await conn.execute(
      `SELECT MaCTHDT FROM ChiTietHopDongThue
       WHERE MaHDT = ? AND MaND = ? AND NgayDi IS NULL LIMIT 1`,
      [Number(maHDT), Number(maND)],
    );
    return rows.length > 0;
  },

  hasOtherActiveContractInKhu: async (
    { maND, maKhu, excludeMaHDT = null },
    conn = db,
  ) => {
    const params = [Number(maND), Number(maKhu)];
    const excludeSql = excludeMaHDT ? "AND hdt.MaHDT != ?" : "";
    if (excludeMaHDT) params.push(Number(excludeMaHDT));
    const [rows] = await conn.execute(
      `SELECT 1
       FROM ChiTietHopDongThue ct
       INNER JOIN HopDongThue hdt ON ct.MaHDT = hdt.MaHDT
       INNER JOIN Phong p ON hdt.MaPhong = p.MaPhong
       WHERE ct.MaND = ? AND p.MaKhu = ? AND hdt.TrangThai = 'ConHieuLuc' AND ct.NgayDi IS NULL
       ${excludeSql}
       LIMIT 1`,
      params,
    );
    return rows.length > 0;
  },

  revokeActiveCardsInKhu: async ({ maND, maKhu, lyDo }, conn = db) => {
    const [res] = await conn.execute(
      `UPDATE TheRaVao
       SET TrangThai = 'ThuHoi',
           GhiChu = COALESCE(CONCAT(GhiChu, ' | ', ?), ?)
       WHERE MaND = ?
         AND (MaKhu = ? OR MaKhu IS NULL)
         AND TrangThai = 'HoatDong'`,
      [lyDo, lyDo, Number(maND), Number(maKhu)],
    );
    return Number(res.affectedRows || 0);
  },

  getLatestChiSoByPhong: async (maPhong, conn = db) => {
    const [rows] = await conn.execute(
      `SELECT SoDienMoi, SoNuocMoi
       FROM ChiSoDienNuoc
       WHERE MaPhong = ?
       ORDER BY NgayGhi DESC, MaCS DESC
       LIMIT 1`,
      [Number(maPhong)],
    );
    return rows[0] || null;
  },

  upsertChiSoDienNuoc: async (
    {
      maPhong,
      loaiChiSo,
      soDienCu,
      soDienMoi,
      soNuocCu,
      soNuocMoi,
      ngayGhi,
      ghiChu,
    },
    conn = db,
  ) => {
    await conn.execute(
      `INSERT INTO ChiSoDienNuoc
         (MaPhong, LoaiChiSo, SoDienCu, SoDienMoi, SoNuocCu, SoNuocMoi, NgayGhi, GhiChu)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         SoDienCu = VALUES(SoDienCu),
         SoDienMoi = VALUES(SoDienMoi),
         SoNuocCu = VALUES(SoNuocCu),
         SoNuocMoi = VALUES(SoNuocMoi),
         GhiChu = VALUES(GhiChu)`,
      [
        Number(maPhong),
        loaiChiSo,
        soDienCu,
        soDienMoi,
        soNuocCu,
        soNuocMoi,
        ngayGhi,
        ghiChu,
      ],
    );
  },

  linkDatPhongToHopDong: async ({ maDP, maHDT, maPhong }, conn = db) => {
    await conn.execute(
      `UPDATE DatPhong
       SET MaHDT = ?,
           TrangThai = CASE WHEN TrangThai = 'DaDatCoc' THEN 'DaHoanCoc_ChotThue' ELSE TrangThai END
       WHERE MaDP = ? AND MaPhong = ?`,
      [Number(maHDT), Number(maDP), Number(maPhong)],
    );
  },
};

module.exports = HopDongModel;
