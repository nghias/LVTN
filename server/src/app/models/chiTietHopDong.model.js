// server/src/app/models/chiTietHopDong.model.js
const db = require('../../database/db');
const TamTruModel = require('./tamTru.model');
const { getTodayVN } = require('../../utils/tamTru.util');
const { decryptAES } = require('../../utils/crypto.util');

const TAM_TRU_STATUS_LABELS = {
  ChuaDangKy: 'Chưa đăng ký',
  DangCho: 'Đang chờ xác nhận',
  DaDangKy: 'Đã đăng ký',
  DaGiaHan: 'Đã gia hạn',
  CanCapNhat: 'Cần cập nhật',
  HetHan: 'Hết hạn',
  CanXoaTamTru: 'Cần xóa tạm trú',
  DaChuyenTiep: 'Đã chuyển tiếp',
  DaHuyTamTru: 'Đã hủy tạm trú',
  DaKetThuc: 'Đã kết thúc',
};

function createBusinessError(message, statusCode = 400) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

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

const decryptMemberRow = (row) => {
  if (!row || typeof row !== 'object') return row;
  const out = { ...row };
  for (const field of ['CCCD', 'NoiCap', 'SDT', 'Email', 'DiaChi']) {
    if (field in out && out[field]) {
      out[field] = safeDecrypt(out[field]);
    }
  }
  return out;
};

// Subquery chuẩn V2-Clean lấy HoSoTamTru mới nhất (ưu tiên hồ sơ đang mở; không có UpdatedAt)
const LATEST_HSTT_JOIN = `
  LEFT JOIN (
    SELECT
      MaHSTT,
      MaCTHDT,
      TrangThai,
      HinhThuc,
      NgayBD,
      NgayKT,
      GhiChu,
      SoDotTamTru
    FROM (
      SELECT
        h.MaHSTT,
        h.MaCTHDT,
        h.TrangThai,
        h.HinhThuc,
        h.NgayBD,
        h.NgayKT,
        h.GhiChu,
        h.HoSoMoKey,
        COUNT(*) OVER (PARTITION BY h.MaCTHDT) AS SoDotTamTru,
        ROW_NUMBER() OVER (
          PARTITION BY h.MaCTHDT
          ORDER BY
            CASE WHEN h.HoSoMoKey IS NOT NULL THEN 0 ELSE 1 END ASC,
            h.MaHSTT DESC
        ) AS rn
      FROM HoSoTamTru h
    ) ranked
    WHERE ranked.rn = 1
  ) hstt ON hstt.MaCTHDT = ct.MaCTHDT
`;

const ChiTietHopDongModel = {
  // 1. Lấy toàn bộ bản ghi trong ChiTietHopDongThue (kèm trạng thái tạm trú mới nhất từ HoSoTamTru)
  getAll: async () => {
    const [rows] = await db.execute(
      `SELECT
         ct.MaCTHDT,
         ct.MaND,
         ct.MaHDT,
         DATE_FORMAT(ct.NgayVao, '%Y-%m-%d') AS NgayVao,
         DATE_FORMAT(ct.NgayDi, '%Y-%m-%d') AS NgayDi,
         ct.VaiTro,
         hstt.MaHSTT,
         COALESCE(hstt.TrangThai, 'ChuaDangKy') AS TamTru,
         hstt.HinhThuc AS HinhThucTamTru,
         DATE_FORMAT(hstt.NgayBD, '%Y-%m-%d') AS NgayBDTamTru,
         DATE_FORMAT(hstt.NgayKT, '%Y-%m-%d') AS NgayKTTamTru
       FROM ChiTietHopDongThue ct
       ${LATEST_HSTT_JOIN}
       ORDER BY ct.MaHDT DESC, CASE WHEN ct.VaiTro = 'DaiDien' THEN 0 ELSE 1 END, ct.MaCTHDT ASC`
    );
    return rows;
  },

  // 1b. Lấy 1 dòng ChiTietHopDongThue theo khóa chính MaCTHDT
  getById: async (maCTHDT, conn = db, { forUpdate = false } = {}) => {
    const lockSql = forUpdate ? 'FOR UPDATE' : '';
    const [rows] = await conn.execute(
      `SELECT
         ct.MaCTHDT,
         ct.MaND,
         ct.MaHDT,
         DATE_FORMAT(ct.NgayVao, '%Y-%m-%d') AS NgayVao,
         DATE_FORMAT(ct.NgayDi, '%Y-%m-%d') AS NgayDi,
         ct.VaiTro
       FROM ChiTietHopDongThue ct
       WHERE ct.MaCTHDT = ?
       LIMIT 1 ${lockSql}`,
      [Number(maCTHDT)]
    );
    return rows[0] || null;
  },

  getByMaHDTList: async (maHDTIds = []) => {
    if (!Array.isArray(maHDTIds) || maHDTIds.length === 0) return [];
    const placeholders = maHDTIds.map(() => '?').join(',');
    const [rows] = await db.execute(
      `SELECT
         ct.MaCTHDT,
         ct.MaND,
         ct.MaHDT,
         DATE_FORMAT(ct.NgayVao, '%Y-%m-%d') AS NgayVao,
         DATE_FORMAT(ct.NgayDi, '%Y-%m-%d') AS NgayDi,
         ct.VaiTro,
         hstt.MaHSTT,
         COALESCE(hstt.TrangThai, 'ChuaDangKy') AS TamTru,
         hstt.HinhThuc AS HinhThucTamTru,
         DATE_FORMAT(hstt.NgayBD, '%Y-%m-%d') AS NgayBDTamTru,
         DATE_FORMAT(hstt.NgayKT, '%Y-%m-%d') AS NgayKTTamTru
       FROM ChiTietHopDongThue ct
       ${LATEST_HSTT_JOIN}
       WHERE ct.MaHDT IN (${placeholders})`,
      maHDTIds.map(Number)
    );
    return rows;
  },

  // Phục vụ tìm kiếm hợp đồng theo Họ tên / SĐT / CCCD đã giải mã AES-256
  getSearchMembersByMaHDTList: async (maHDTIds = []) => {
    if (!Array.isArray(maHDTIds) || maHDTIds.length === 0) return [];
    const placeholders = maHDTIds.map(() => '?').join(',');
    const [rows] = await db.execute(
      `SELECT
         ct.MaCTHDT,
         ct.MaHDT,
         ct.MaND,
         nd.TenTK,
         COALESCE(ttcn.HoTen, nd.TenTK) AS HoTen,
         ttcn.SDT,
         ttcn.CCCD
       FROM ChiTietHopDongThue ct
       INNER JOIN NguoiDung nd ON ct.MaND = nd.MaND
       LEFT JOIN ThongTinCaNhan ttcn ON nd.MaND = ttcn.MaND
       WHERE ct.MaHDT IN (${placeholders})`,
      maHDTIds.map(Number)
    );
    return rows.map(decryptMemberRow);
  },

  // 2. Lấy các dòng chi tiết hợp đồng cơ bản theo MaHDT (kèm HoSoTamTru mới nhất)
  getByMaHDT: async (maHDT, conn = db) => {
    const [rows] = await conn.execute(
      `SELECT
         ct.MaCTHDT,
         ct.MaND,
         ct.MaHDT,
         DATE_FORMAT(ct.NgayVao, '%Y-%m-%d') AS NgayVao,
         DATE_FORMAT(ct.NgayDi, '%Y-%m-%d') AS NgayDi,
         ct.VaiTro,
         hstt.MaHSTT,
         COALESCE(hstt.TrangThai, 'ChuaDangKy') AS TamTru,
         hstt.HinhThuc AS HinhThucTamTru,
         DATE_FORMAT(hstt.NgayBD, '%Y-%m-%d') AS NgayBDTamTru,
         DATE_FORMAT(hstt.NgayKT, '%Y-%m-%d') AS NgayKTTamTru,
         hstt.GhiChu AS GhiChuTamTru,
         COALESCE(hstt.SoDotTamTru, 0) AS SoDotTamTru
       FROM ChiTietHopDongThue ct
       ${LATEST_HSTT_JOIN}
       WHERE ct.MaHDT = ?
       ORDER BY
         (ct.NgayDi IS NULL) DESC,
         CASE WHEN ct.VaiTro = 'DaiDien' THEN 0 ELSE 1 END,
         ct.NgayVao ASC,
         ct.MaCTHDT ASC`,
      [Number(maHDT)]
    );
    return rows;
  },

  // 2b. Lấy các thành viên đang cư trú (chưa rời đi) của 1 hợp đồng
  getActiveByMaHDT: async (maHDT, todayVN = getTodayVN(), conn = db) => {
    const [rows] = await conn.execute(
      `SELECT
         ct.MaCTHDT,
         ct.MaND,
         ct.MaHDT,
         DATE_FORMAT(ct.NgayVao, '%Y-%m-%d') AS NgayVao,
         DATE_FORMAT(ct.NgayDi, '%Y-%m-%d') AS NgayDi,
         ct.VaiTro
       FROM ChiTietHopDongThue ct
       WHERE ct.MaHDT = ?
         AND (ct.NgayDi IS NULL OR ct.NgayDi > ?)
       ORDER BY CASE WHEN ct.VaiTro = 'DaiDien' THEN 0 ELSE 1 END, ct.NgayVao ASC, ct.MaCTHDT ASC`,
      [Number(maHDT), todayVN]
    );
    return rows;
  },

  // 2c. Đếm số thành viên đang ở (NgayDi IS NULL) để kiểm soát Phong.SoNguoiToiDa
  countCurrentlyStayingByMaHDT: async (maHDT, conn = db) => {
    const [rows] = await conn.execute(
      `SELECT COUNT(*) AS cnt
       FROM ChiTietHopDongThue
       WHERE MaHDT = ? AND NgayDi IS NULL`,
      [Number(maHDT)]
    );
    return Number(rows[0]?.cnt || 0);
  },

  // 3. Lấy các dòng chi tiết hợp đồng theo MaND (Khách thuê)
  getByMaND: async (maND) => {
    const [rows] = await db.execute(
      `SELECT
         ct.MaCTHDT,
         ct.MaND,
         ct.MaHDT,
         DATE_FORMAT(ct.NgayVao, '%Y-%m-%d') AS NgayVao,
         DATE_FORMAT(ct.NgayDi, '%Y-%m-%d') AS NgayDi,
         ct.VaiTro,
         hstt.MaHSTT,
         COALESCE(hstt.TrangThai, 'ChuaDangKy') AS TamTru,
         hstt.HinhThuc AS HinhThucTamTru,
         DATE_FORMAT(hstt.NgayBD, '%Y-%m-%d') AS NgayBDTamTru,
         DATE_FORMAT(hstt.NgayKT, '%Y-%m-%d') AS NgayKTTamTru
       FROM ChiTietHopDongThue ct
       ${LATEST_HSTT_JOIN}
       WHERE ct.MaND = ?
       ORDER BY ct.MaHDT DESC, ct.MaCTHDT DESC`,
      [Number(maND)]
    );
    return rows;
  },

  // 4. Lấy danh sách thành viên chi tiết của 1 hợp đồng (Kèm hồ sơ cá nhân, HoSoTamTru & số thẻ đang hoạt động)
  getThanhVienByMaHDT: async (maHDT) => {
    const sqlThanhVien = `
      SELECT
        ct.MaCTHDT,
        ct.MaND,
        ct.MaHDT,
        DATE_FORMAT(ct.NgayVao, '%Y-%m-%d') AS NgayVao,
        DATE_FORMAT(ct.NgayDi, '%Y-%m-%d') AS NgayDi,
        ct.VaiTro,
        hstt.MaHSTT,
        COALESCE(hstt.TrangThai, 'ChuaDangKy') AS TamTru,
        COALESCE(hstt.TrangThai, 'ChuaDangKy') AS TrangThaiTamTru,
        hstt.HinhThuc AS HinhThucTamTru,
        DATE_FORMAT(hstt.NgayBD, '%Y-%m-%d') AS NgayBDTamTru,
        DATE_FORMAT(hstt.NgayKT, '%Y-%m-%d') AS NgayKTTamTru,
        hstt.GhiChu AS GhiChuTamTru,
        COALESCE(hstt.SoDotTamTru, 0) AS SoDotTamTru,
        COALESCE(ttcn.HoTen, nd.TenTK) AS HoTen,
        nd.TenTK,
        ttcn.GioiTinh,
        ttcn.CCCD,
        DATE_FORMAT(ttcn.NgayCap, '%Y-%m-%d') AS NgayCap,
        ttcn.NoiCap,
        DATE_FORMAT(ttcn.NamSinh, '%Y-%m-%d') AS NamSinh,
        ttcn.SDT,
        ttcn.Email,
        ttcn.DiaChi,
        ttcn.NgheNghiep,
        COALESCE(theCount.SoLuongThe, 0) AS SoLuongThe
      FROM ChiTietHopDongThue ct
      INNER JOIN NguoiDung nd ON ct.MaND = nd.MaND
      LEFT JOIN ThongTinCaNhan ttcn ON nd.MaND = ttcn.MaND
      ${LATEST_HSTT_JOIN}
      LEFT JOIN (
        SELECT
          MaND,
          COUNT(*) AS SoLuongThe
        FROM TheRaVao
        WHERE TrangThai = 'HoatDong'
        GROUP BY MaND
      ) theCount ON theCount.MaND = ct.MaND
      WHERE ct.MaHDT = ?
      ORDER BY
        (ct.NgayDi IS NULL) DESC,
        CASE WHEN ct.VaiTro = 'DaiDien' THEN 0 ELSE 1 END,
        ct.NgayVao ASC,
        ct.MaCTHDT ASC
    `;
    const [rows] = await db.execute(sqlThanhVien, [Number(maHDT)]);
    return rows.map(decryptMemberRow);
  },

  // 5. Lấy danh sách thành viên đang cư trú cùng phòng (HĐ ConHieuLuc & chưa rời đi)
  getThanhVienCungPhong: async (maPhong, todayVN = getTodayVN()) => {
    const sqlThanhVienCungPhong = `
      SELECT
        ct.MaCTHDT,
        ct.MaND,
        ct.MaHDT,
        DATE_FORMAT(ct.NgayVao, '%Y-%m-%d') AS NgayVao,
        DATE_FORMAT(ct.NgayDi, '%Y-%m-%d') AS NgayDi,
        ct.VaiTro,
        hstt.MaHSTT,
        COALESCE(hstt.TrangThai, 'ChuaDangKy') AS TamTru,
        hstt.HinhThuc AS HinhThucTamTru,
        DATE_FORMAT(hstt.NgayBD, '%Y-%m-%d') AS NgayBDTamTru,
        DATE_FORMAT(hstt.NgayKT, '%Y-%m-%d') AS NgayKTTamTru,
        COALESCE(ttcn.HoTen, nd.TenTK) AS HoTen,
        ttcn.GioiTinh,
        ttcn.CCCD,
        DATE_FORMAT(ttcn.NgayCap, '%Y-%m-%d') AS NgayCap,
        ttcn.NoiCap,
        DATE_FORMAT(ttcn.NamSinh, '%Y-%m-%d') AS NamSinh,
        ttcn.SDT,
        ttcn.Email,
        ttcn.DiaChi,
        ttcn.NgheNghiep
      FROM ChiTietHopDongThue ct
      INNER JOIN HopDongThue hdt ON ct.MaHDT = hdt.MaHDT
      INNER JOIN NguoiDung nd ON ct.MaND = nd.MaND
      LEFT JOIN ThongTinCaNhan ttcn ON nd.MaND = ttcn.MaND
      ${LATEST_HSTT_JOIN}
      WHERE hdt.MaPhong = ?
        AND hdt.TrangThai = 'ConHieuLuc'
        AND (ct.NgayDi IS NULL OR ct.NgayDi > ?)
      ORDER BY CASE WHEN ct.VaiTro = 'DaiDien' THEN 0 ELSE 1 END, ct.NgayVao ASC, ct.MaCTHDT ASC
    `;
    const [rows] = await db.execute(sqlThanhVienCungPhong, [
      Number(maPhong),
      todayVN,
    ]);
    return rows.map(decryptMemberRow);
  },

  // 6. Chuẩn hóa & lọc trùng danh sách thành viên (theo MaND đang cư trú)
  filterUniqueMembers: (danhSachThanhVien = []) => {
    const danhSachTVDuyNhat = [];
    const activeMaNDSet = new Set();
    for (const tv of danhSachThanhVien) {
      const idND = Number(tv?.MaND);
      if (!Number.isInteger(idND) || idND <= 0) continue;
      const isLeavingOrPast = Boolean(tv?.NgayDi);
      if (!isLeavingOrPast) {
        if (activeMaNDSet.has(idND)) continue;
        activeMaNDSet.add(idND);
      }
      danhSachTVDuyNhat.push(tv);
    }
    return danhSachTVDuyNhat;
  },

  // 7. Thêm 1 thành viên vào ChiTietHopDongThue (PK tự tăng MaCTHDT) & trả về MaCTHDT
  create: async (
    { MaND, MaHDT, NgayVao, NgayDi = null, VaiTro = 'ThanhVien' },
    conn = db
  ) => {
    if (NgayDi && String(NgayDi) < String(NgayVao)) {
      throw createBusinessError(
        'Ngày rời đi của thành viên không được nhỏ hơn Ngày vào ở.',
        400
      );
    }
    const [result] = await conn.execute(
      `INSERT INTO ChiTietHopDongThue (MaND, MaHDT, NgayVao, NgayDi, VaiTro)
       VALUES (?, ?, ?, ?, ?)`,
      [
        Number(MaND),
        Number(MaHDT),
        NgayVao,
        NgayDi || null,
        VaiTro === 'DaiDien' ? 'DaiDien' : 'ThanhVien',
      ]
    );
    return result.insertId;
  },

  // 8. Thêm nhiều thành viên vào 1 hợp đồng (trả về mảng { MaCTHDT, MaND, VaiTro, ... })
  insertManyForHopDong: async (
    maHDT,
    danhSachThanhVien = [],
    ngayBDMacDinh = null,
    conn = db,
    { taoHoSoTamTruMacDinh = true } = {}
  ) => {
    const danhSachTVDuyNhat =
      ChiTietHopDongModel.filterUniqueMembers(danhSachThanhVien);

    const insertedList = [];
    let hasDaiDien = danhSachTVDuyNhat.some(
      (tv) => tv.VaiTro === 'DaiDien' && !tv.NgayDi
    );

    for (let i = 0; i < danhSachTVDuyNhat.length; i++) {
      const tv = danhSachTVDuyNhat[i];
      let vaiTro = tv.VaiTro === 'DaiDien' ? 'DaiDien' : 'ThanhVien';
      if (!hasDaiDien && !tv.NgayDi) {
        vaiTro = 'DaiDien';
        hasDaiDien = true;
      }

      const maCTHDT = await ChiTietHopDongModel.create(
        {
          MaND: tv.MaND,
          MaHDT: maHDT,
          NgayVao: tv.NgayVao || ngayBDMacDinh,
          NgayDi: tv.NgayDi || null,
          VaiTro: vaiTro,
        },
        conn
      );

      if (taoHoSoTamTruMacDinh) {
        await TamTruModel.createHoSo(
          {
            MaCTHDT: maCTHDT,
            TrangThai: tv.TamTru || 'ChuaDangKy',
            HinhThuc: tv.HinhThucTamTru || null,
            NgayBD: tv.NgayBDTamTru || null,
            NgayKT: tv.NgayKTTamTru || null,
          },
          conn
        );
      }

      insertedList.push({
        MaCTHDT: maCTHDT,
        MaND: Number(tv.MaND),
        VaiTro: vaiTro,
        NgayVao: tv.NgayVao || ngayBDMacDinh,
        NgayDi: tv.NgayDi || null,
      });
    }

    return insertedList;
  },

  // 9. Đồng bộ thành viên an toàn (Diff/Upsert theo MaCTHDT hoặc MaND đang ở) khi Sửa hợp đồng:
  // - Bảo toàn 100% lịch sử HoSoTamTru của người cũ
  // - Chặn xóa cứng nếu người bị gỡ đã phát sinh tạm trú (khác ChuaDangKy)
  // - Tự bật CanXoaTamTru trên HoSoTamTru nếu người cũ mới được điền NgayDi
  replaceByMaHDT: async (
    maHDT,
    danhSachThanhVien = [],
    defaultNgayVao,
    conn = db
  ) => {
    const todayVN = getTodayVN();
    const dsMoi = ChiTietHopDongModel.filterUniqueMembers(danhSachThanhVien);

    const [existingRows] = await conn.execute(
      `SELECT
         ct.MaCTHDT,
         ct.MaND,
         ct.VaiTro,
         DATE_FORMAT(ct.NgayVao, '%Y-%m-%d') AS NgayVao,
         DATE_FORMAT(ct.NgayDi, '%Y-%m-%d') AS NgayDi,
         COALESCE(tt.HoTen, nd.TenTK) AS HoTen,
         hstt.MaHSTT,
         COALESCE(hstt.TrangThai, 'ChuaDangKy') AS TamTru,
         DATE_FORMAT(hstt.NgayKT, '%Y-%m-%d') AS NgayKTTamTru
       FROM ChiTietHopDongThue ct
       INNER JOIN NguoiDung nd ON ct.MaND = nd.MaND
       LEFT JOIN ThongTinCaNhan tt ON nd.MaND = tt.MaND
       ${LATEST_HSTT_JOIN}
       WHERE ct.MaHDT = ?
       ORDER BY ct.MaCTHDT ASC`,
      [Number(maHDT)]
    );

    const existingByCTId = new Map(
      existingRows.map((r) => [Number(r.MaCTHDT), r])
    );
    const existingActiveByND = new Map(
      existingRows
        .filter((r) => !r.NgayDi)
        .map((r) => [Number(r.MaND), r])
    );
    const existingAnyByND = new Map();
    for (const r of existingRows) {
      existingAnyByND.set(Number(r.MaND), r);
    }

    const matchedCTIds = new Set();
    const resolvedOps = [];

    for (const tv of dsMoi) {
      const maND = Number(tv.MaND);
      let matched = null;
      if (tv.MaCTHDT && existingByCTId.has(Number(tv.MaCTHDT))) {
        matched = existingByCTId.get(Number(tv.MaCTHDT));
      } else if (existingActiveByND.has(maND)) {
        matched = existingActiveByND.get(maND);
      } else if (
        existingAnyByND.has(maND) &&
        !matchedCTIds.has(Number(existingAnyByND.get(maND).MaCTHDT))
      ) {
        // Người cũ đã rời đi nay quay lại ở ghép (NgayDi = null) -> tạo lượt cư trú MaCTHDT mới
        const prevRow = existingAnyByND.get(maND);
        if (prevRow.NgayDi && !tv.NgayDi) {
          matched = null;
        } else {
          matched = prevRow;
        }
      }

      if (matched) {
        matchedCTIds.add(Number(matched.MaCTHDT));
        resolvedOps.push({ type: 'update', existing: matched, payload: tv });
      } else {
        resolvedOps.push({ type: 'insert', payload: tv });
      }
    }

    const oldDaiDien = existingRows.find(
      (r) => r.VaiTro === 'DaiDien' && !r.NgayDi
    );
    const newDaiDienOp = resolvedOps.find(
      (op) => op.payload.VaiTro === 'DaiDien' && !op.payload.NgayDi
    );
    const daiDienDaThayDoi = Boolean(
      oldDaiDien &&
        newDaiDienOp &&
        Number(oldDaiDien.MaND) !== Number(newDaiDienOp.payload.MaND)
    );

    // 1. Xử lý các thành viên bị gỡ khỏi form
    for (const oldRow of existingRows) {
      if (matchedCTIds.has(Number(oldRow.MaCTHDT))) continue;

      const daPhatSinhTamTru = Boolean(
        oldRow.TamTru && oldRow.TamTru !== 'ChuaDangKy'
      );

      if (daPhatSinhTamTru) {
        const nhanTamTru =
          TAM_TRU_STATUS_LABELS[oldRow.TamTru] || 'đã phát sinh hồ sơ';
        throw createBusinessError(
          `Không thể xóa cứng thành viên "${oldRow.HoTen}" vì đã phát sinh hồ sơ tạm trú (${nhanTamTru}). Vui lòng dùng thao tác "Rời phòng" hoặc nhập "Ngày chuyển đi" để giữ lịch sử pháp lý!`,
          400
        );
      }

      await conn.execute(`DELETE FROM HoSoTamTru WHERE MaCTHDT = ?`, [
        Number(oldRow.MaCTHDT),
      ]);
      await conn.execute(`DELETE FROM ChiTietHopDongThue WHERE MaCTHDT = ?`, [
        Number(oldRow.MaCTHDT),
      ]);
    }

    // Hạ tạm VaiTro cũ về ThanhVien trước khi nâng đại diện mới để không đụng UK(MaHDT, DaiDienKey)
    if (daiDienDaThayDoi && oldDaiDien) {
      await conn.execute(
        `UPDATE ChiTietHopDongThue SET VaiTro = 'ThanhVien' WHERE MaCTHDT = ?`,
        [Number(oldDaiDien.MaCTHDT)]
      );
    }

    const danhSachCanXoaTamTru = [];

    // 2. Cập nhật người giữ lại & thêm người mới
    for (const op of resolvedOps) {
      if (op.type === 'update') {
        const { existing, payload: tv } = op;
        const ngayVao = tv.NgayVao || existing.NgayVao || defaultNgayVao;
        const ngayDi = tv.NgayDi || null;
        if (ngayDi && String(ngayDi) < String(ngayVao)) {
          throw createBusinessError(
            `Ngày rời đi của "${existing.HoTen}" không được nhỏ hơn Ngày vào ở.`,
            400
          );
        }

        await conn.execute(
          `UPDATE ChiTietHopDongThue
           SET NgayVao = ?, NgayDi = ?, VaiTro = ?
           WHERE MaCTHDT = ?`,
          [
            ngayVao,
            ngayDi,
            tv.VaiTro === 'DaiDien' ? 'DaiDien' : 'ThanhVien',
            Number(existing.MaCTHDT),
          ]
        );

        // Nếu thành viên vừa được điền NgayDi <= hôm nay -> tự xử lý trạng thái HoSoTamTru
        if (!existing.NgayDi && ngayDi && ngayDi <= todayVN) {
          const ttRes = await TamTruModel.xuLySauKhiRoiPhong(
            existing.MaCTHDT,
            { ngayDi, todayVN },
            conn
          );
          if (ttRes.needCancelNotice) {
            danhSachCanXoaTamTru.push({
              MaCTHDT: Number(existing.MaCTHDT),
              MaND: Number(existing.MaND),
              HoTen: existing.HoTen,
              NgayKTTamTru: ttRes.ngayKT || existing.NgayKTTamTru,
            });
          }
        }
      } else {
        const tv = op.payload;
        const newMaCTHDT = await ChiTietHopDongModel.create(
          {
            MaND: tv.MaND,
            MaHDT: Number(maHDT),
            NgayVao: tv.NgayVao || defaultNgayVao,
            NgayDi: tv.NgayDi || null,
            VaiTro: tv.VaiTro === 'DaiDien' ? 'DaiDien' : 'ThanhVien',
          },
          conn
        );
        await TamTruModel.createHoSo(
          {
            MaCTHDT: newMaCTHDT,
            TrangThai: 'ChuaDangKy',
          },
          conn
        );
      }
    }

    return {
      soLuong: resolvedOps.length,
      daiDienDaThayDoi,
      oldDaiDienMaND: oldDaiDien ? Number(oldDaiDien.MaND) : null,
      newDaiDienMaND: newDaiDienOp ? Number(newDaiDienOp.payload.MaND) : null,
      danhSachCanXoaTamTru,
    };
  },

  // 10. Đánh dấu rời phòng cho 1 bản ghi MaCTHDT
  markMemberLeft: async (maCTHDT, ngayDi, conn = db) => {
    const [result] = await conn.execute(
      `UPDATE ChiTietHopDongThue
       SET NgayDi = ?
       WHERE MaCTHDT = ? AND NgayDi IS NULL`,
      [ngayDi, Number(maCTHDT)]
    );
    return result.affectedRows > 0;
  },

  // 11. Xóa toàn bộ chi tiết hợp đồng & HoSoTamTru nháp theo MaHDT (chỉ dùng trong Safe Delete)
  deleteByMaHDT: async (maHDT, conn = db) => {
    const [ctRows] = await conn.execute(
      `SELECT MaCTHDT FROM ChiTietHopDongThue WHERE MaHDT = ?`,
      [Number(maHDT)]
    );
    if (ctRows.length > 0) {
      const ctIds = ctRows.map((r) => Number(r.MaCTHDT));
      const placeholders = ctIds.map(() => '?').join(',');
      await conn.execute(
        `DELETE FROM HoSoTamTru WHERE MaCTHDT IN (${placeholders})`,
        ctIds
      );
    }
    const [result] = await conn.execute(
      `DELETE FROM ChiTietHopDongThue WHERE MaHDT = ?`,
      [Number(maHDT)]
    );
    return result.affectedRows;
  },
};

module.exports = ChiTietHopDongModel;