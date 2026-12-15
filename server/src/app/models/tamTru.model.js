// server/src/app/models/tamTru.model.js
const db = require('../../database/db');
const { decryptAES } = require('../../utils/crypto.util');
const { getTodayVN } = require('../../utils/tamTru.util');

const OPEN_TAM_TRU_STATUSES = [
  'ChuaDangKy',
  'DangCho',
  'DaDangKy',
  'DaGiaHan',
  'CanCapNhat',
  'HetHan',
  'CanXoaTamTru',
];

const REGISTERED_TAM_TRU_STATUSES = ['DaDangKy', 'DaGiaHan'];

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

const decryptTamTruRow = (row) => {
  if (!row || typeof row !== 'object') return row;
  const out = { ...row };
  for (const field of [
    'CCCD',
    'NoiCap',
    'SDT',
    'Email',
    'DiaChiThuongTru',
    'SDTQuanLy',
  ]) {
    if (field in out && out[field]) {
      out[field] = safeDecrypt(out[field]);
    }
  }
  return out;
};

// Subquery chuẩn V2-Clean (không có UpdatedAt): lấy HoSoTamTru mới nhất (ưu tiên hồ sơ đang mở) cho từng MaCTHDT
const LATEST_HSTT_SUBQUERY = `
  LEFT JOIN (
    SELECT
      MaHSTT,
      MaCTHDT,
      TrangThai,
      HinhThuc,
      NgayBD,
      NgayKT,
      GhiChu,
      HoSoMoKey,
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

const SUBQUERY_KE_TIEP_VA_GIA_HAN = `
  (
    SELECT hd_sau.MaHDT
    FROM HopDongThue hd_sau
    INNER JOIN ChiTietHopDongThue ct_sau ON hd_sau.MaHDT = ct_sau.MaHDT
    WHERE hd_sau.MaHDTCu = ct.MaHDT
      AND hd_sau.MaPhong = hd.MaPhong
      AND ct_sau.MaND = ct.MaND
    ORDER BY hd_sau.MaHDT DESC
    LIMIT 1
  ) AS MaHDTKeTiep,
  EXISTS (
    SELECT 1
    FROM ChiTietHopDongThue ct_cu
    INNER JOIN HoSoTamTru h_cu ON h_cu.MaCTHDT = ct_cu.MaCTHDT
    WHERE hd.MaHDTCu IS NOT NULL
      AND ct_cu.MaHDT = hd.MaHDTCu
      AND ct_cu.MaND = ct.MaND
      AND h_cu.TrangThai IN ('DaDangKy', 'DaGiaHan', 'DaChuyenTiep')
  ) AS CoTamTruKyTruoc,
  (
    hd.LoaiLienKet = 'DoiDaiDien'
    OR (
      hd.MaHDTCu IS NOT NULL
      AND EXISTS (
        SELECT 1
        FROM ChiTietHopDongThue ct_dd_cu
        INNER JOIN ChiTietHopDongThue ct_dd_moi ON ct_dd_moi.MaHDT = hd.MaHDT
        WHERE ct_dd_cu.MaHDT = hd.MaHDTCu
          AND ct_dd_cu.VaiTro = 'DaiDien'
          AND ct_dd_moi.VaiTro = 'DaiDien'
          AND ct_dd_cu.MaND != ct_dd_moi.MaND
      )
    )
  ) AS DaDoiDaiDien
`;

function sanitizeGhiChu(ghiChu) {
  if (ghiChu === undefined || ghiChu === null) return null;
  const trimmed = String(ghiChu).trim();
  return trimmed ? trimmed.slice(0, 255) : null;
}

// Helper tìm MaCTHDT mới nhất theo (maHDT, maND) khi gọi từ API legacy
async function resolveMaCTHDT(conn, { maCTHDT = null, maHDT = null, maND = null }) {
  if (maCTHDT && Number(maCTHDT) > 0) {
    return Number(maCTHDT);
  }
  if (!maHDT || !maND) return null;
  const [rows] = await conn.execute(
    `SELECT MaCTHDT
     FROM ChiTietHopDongThue
     WHERE MaHDT = ? AND MaND = ?
     ORDER BY (NgayDi IS NULL) DESC, MaCTHDT DESC
     LIMIT 1`,
    [Number(maHDT), Number(maND)]
  );
  return rows[0] ? Number(rows[0].MaCTHDT) : null;
}

const TamTruModel = {
  OPEN_TAM_TRU_STATUSES,
  REGISTERED_TAM_TRU_STATUSES,

  // 0a. Lấy toàn bộ lịch sử các đợt HoSoTamTru của 1 đợt cư trú (MaCTHDT)
  getLichSuByMaCTHDT: async (maCTHDT, conn = db) => {
    const [rows] = await conn.execute(
      `SELECT
         MaHSTT,
         MaCTHDT,
         TrangThai,
         HinhThuc,
         DATE_FORMAT(NgayBD, '%Y-%m-%d') AS NgayBD,
         DATE_FORMAT(NgayKT, '%Y-%m-%d') AS NgayKT,
         GhiChu,
         (HoSoMoKey IS NOT NULL) AS DangMo
       FROM HoSoTamTru
       WHERE MaCTHDT = ?
       ORDER BY MaHSTT DESC`,
      [Number(maCTHDT)]
    );
    return rows.map((r) => ({ ...r, DangMo: Boolean(r.DangMo) }));
  },

  // 0b. Lấy danh sách thành viên cùng hợp đồng (phục vụ tự điền Mục 11-13 Chủ hộ và Mục 15 Tờ khai CT01)
  getThanhVienCungPhong: async (maHDT, conn = db) => {
    const [rows] = await conn.execute(
      `SELECT
         ct.MaCTHDT,
         ct.MaHDT,
         ct.MaND,
         ct.VaiTro,
         DATE_FORMAT(ct.NgayVao, '%Y-%m-%d') AS NgayVao,
         DATE_FORMAT(ct.NgayDi, '%Y-%m-%d') AS NgayDi,
         COALESCE(tt.HoTen, nd.TenTK) AS HoTen,
         tt.GioiTinh,
         DATE_FORMAT(tt.NamSinh, '%Y-%m-%d') AS NamSinh,
         tt.CCCD,
         tt.SDT,
         tt.Email,
         tt.DiaChi AS DiaChiThuongTru,
         tt.NgheNghiep
       FROM ChiTietHopDongThue ct
       INNER JOIN NguoiDung nd ON ct.MaND = nd.MaND
       LEFT JOIN ThongTinCaNhan tt ON nd.MaND = tt.MaND
       WHERE ct.MaHDT = ?
       ORDER BY
         CASE WHEN ct.VaiTro = 'DaiDien' THEN 0 ELSE 1 END ASC,
         (ct.NgayDi IS NULL) DESC,
         ct.MaCTHDT ASC`,
      [Number(maHDT)]
    );
    return rows.map(decryptTamTruRow);
  },

  // 0c. Lấy hồ sơ đang mở hiện tại (HoSoMoKey IS NOT NULL) của 1 MaCTHDT
  getOpenByMaCTHDT: async (maCTHDT, conn = db, { forUpdate = false } = {}) => {
    const lockSql = forUpdate ? 'FOR UPDATE' : '';
    const [rows] = await conn.execute(
      `SELECT
         MaHSTT,
         MaCTHDT,
         TrangThai,
         HinhThuc,
         DATE_FORMAT(NgayBD, '%Y-%m-%d') AS NgayBD,
         DATE_FORMAT(NgayKT, '%Y-%m-%d') AS NgayKT,
         GhiChu
       FROM HoSoTamTru
       WHERE MaCTHDT = ? AND HoSoMoKey IS NOT NULL
       ORDER BY MaHSTT DESC
       LIMIT 1 ${lockSql}`,
      [Number(maCTHDT)]
    );
    return rows[0] || null;
  },

  // 0d. Tạo hồ sơ tạm trú mới cho 1 MaCTHDT
  createHoSo: async (
    {
      MaCTHDT,
      TrangThai = 'ChuaDangKy',
      HinhThuc = null,
      NgayBD = null,
      NgayKT = null,
      GhiChu = null,
    },
    conn = db
  ) => {
    const [result] = await conn.execute(
      `INSERT INTO HoSoTamTru (MaCTHDT, TrangThai, HinhThuc, NgayBD, NgayKT, GhiChu)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        Number(MaCTHDT),
        TrangThai,
        HinhThuc || null,
        NgayBD || null,
        NgayKT || null,
        sanitizeGhiChu(GhiChu),
      ]
    );
    return result.insertId;
  },

  // 0e. Đóng hồ sơ đang mở của MaCTHDT sang trạng thái đóng (DaChuyenTiep | DaHuyTamTru | DaKetThuc)
  dongHoSoMoByMaCTHDT: async (
    maCTHDT,
    closedStatus = 'DaKetThuc',
    ghiChu = null,
    conn = db
  ) => {
    const [result] = await conn.execute(
      `UPDATE HoSoTamTru
       SET TrangThai = ?,
           GhiChu = COALESCE(?, GhiChu)
       WHERE MaCTHDT = ? AND HoSoMoKey IS NOT NULL`,
      [closedStatus, sanitizeGhiChu(ghiChu), Number(maCTHDT)]
    );
    return result.affectedRows;
  },

  // 0f. Quy tắc V2 "Đóng HĐ TRƯỚC -> Theo dõi Xóa Tạm trú SAU":
  // Gọi sau khi thành viên rời phòng / thanh lý HĐ / chuyển sang cơ sở khác
  xuLySauKhiRoiPhong: async (
    maCTHDT,
    { ngayDi = null, todayVN = getTodayVN(), ghiChu = null } = {},
    conn = db
  ) => {
    const openRow = await TamTruModel.getOpenByMaCTHDT(maCTHDT, conn, {
      forUpdate: true,
    });
    if (!openRow) {
      return { needCancelNotice: false, trangThaiMoi: null, maHSTT: null };
    }

    if (REGISTERED_TAM_TRU_STATUSES.includes(openRow.TrangThai)) {
      const conHanHienTai = !openRow.NgayKT || openRow.NgayKT >= todayVN;
      const roiTruocHanTamTru =
        !openRow.NgayKT || !ngayDi || String(ngayDi) < String(openRow.NgayKT);

      if (conHanHienTai && roiTruocHanTamTru) {
        const defaultNote = `Khách rời phòng ngày ${ngayDi || todayVN} trước hạn tạm trú (${
          openRow.NgayKT || 'chưa rõ'
        }), cần xóa tạm trú trên VNeID/DVC.`;
        await conn.execute(
          `UPDATE HoSoTamTru
           SET TrangThai = 'CanXoaTamTru',
               GhiChu = COALESCE(?, GhiChu)
           WHERE MaHSTT = ?`,
          [sanitizeGhiChu(ghiChu || defaultNote), openRow.MaHSTT]
        );
        return {
          needCancelNotice: true,
          trangThaiMoi: 'CanXoaTamTru',
          maHSTT: openRow.MaHSTT,
          ngayKT: openRow.NgayKT,
        };
      }

      // Đã hết hạn tạm trú -> chốt HetHan, không cần xóa tạm trú
      await conn.execute(
        `UPDATE HoSoTamTru
         SET TrangThai = 'HetHan',
             GhiChu = COALESCE(?, GhiChu)
         WHERE MaHSTT = ?`,
        [sanitizeGhiChu(ghiChu), openRow.MaHSTT]
      );
      return {
        needCancelNotice: false,
        trangThaiMoi: 'HetHan',
        maHSTT: openRow.MaHSTT,
      };
    }

    if (openRow.TrangThai === 'CanXoaTamTru') {
      return {
        needCancelNotice: true,
        trangThaiMoi: 'CanXoaTamTru',
        maHSTT: openRow.MaHSTT,
        ngayKT: openRow.NgayKT,
      };
    }

    // ChuaDangKy / DangCho / CanCapNhat / HetHan -> đóng DaKetThuc
    await conn.execute(
      `UPDATE HoSoTamTru
       SET TrangThai = 'DaKetThuc',
           GhiChu = COALESCE(?, GhiChu)
       WHERE MaHSTT = ?`,
      [sanitizeGhiChu(ghiChu), openRow.MaHSTT]
    );
    return {
      needCancelNotice: false,
      trangThaiMoi: 'DaKetThuc',
      maHSTT: openRow.MaHSTT,
    };
  },

  // 0g. Kế thừa / chuyển tiếp HoSoTamTru khi nối chuỗi hợp đồng (GiaHan | DoiDaiDien | ChuyenPhong)
  keThuaHoSoKhiNoiChuoi: async (
    {
      oldMaCTHDT,
      newMaCTHDT,
      cungMaKhu = true,
      giuNguyenDaiDien = true,
      ngayBDMoi,
      ngayDiCu = null,
      todayVN = getTodayVN(),
    },
    conn = db
  ) => {
    const oldOpen = oldMaCTHDT
      ? await TamTruModel.getOpenByMaCTHDT(oldMaCTHDT, conn, { forUpdate: true })
      : null;

    // Khác cơ sở (MaKhu khác): xử lý rời cơ sở cũ (bật CanXoaTamTru nếu còn hạn) + mở ChuaDangKy mới tại cơ sở mới
    if (!cungMaKhu) {
      let oldResult = { needCancelNotice: false };
      if (oldMaCTHDT) {
        oldResult = await TamTruModel.xuLySauKhiRoiPhong(
          oldMaCTHDT,
          {
            ngayDi: ngayDiCu || ngayBDMoi || todayVN,
            todayVN,
            ghiChu: 'Chuyển sang cơ sở trọ khác, cần xóa tạm trú tại cơ sở cũ.',
          },
          conn
        );
      }

      const newMaHSTT = await TamTruModel.createHoSo(
        {
          MaCTHDT: newMaCTHDT,
          TrangThai: 'ChuaDangKy',
          GhiChu: 'Khởi tạo hồ sơ tạm trú tại cơ sở mới sau khi chuyển phòng.',
        },
        conn
      );

      return {
        mode: 'KHAC_KHU',
        needCancelNoticeOld: oldResult.needCancelNotice,
        newMaHSTT,
      };
    }

    // Cùng cơ sở (MaKhu giống nhau)
    if (oldOpen && REGISTERED_TAM_TRU_STATUSES.includes(oldOpen.TrangThai)) {
      const conHanTaiNgayMoi =
        Boolean(oldOpen.NgayKT) &&
        oldOpen.NgayKT >= todayVN &&
        (!ngayBDMoi || oldOpen.NgayKT >= ngayBDMoi);

      if (conHanTaiNgayMoi) {
        await conn.execute(
          `UPDATE HoSoTamTru
           SET TrangThai = 'DaChuyenTiep',
               GhiChu = COALESCE(GhiChu, 'Đã chuyển tiếp sang hợp đồng nối tiếp.')
           WHERE MaHSTT = ?`,
          [oldOpen.MaHSTT]
        );

        if (giuNguyenDaiDien) {
          const newMaHSTT = await TamTruModel.createHoSo(
            {
              MaCTHDT: newMaCTHDT,
              TrangThai: oldOpen.TrangThai,
              HinhThuc: oldOpen.HinhThuc,
              NgayBD: oldOpen.NgayBD,
              NgayKT: oldOpen.NgayKT,
              GhiChu: 'Kế thừa thời hạn tạm trú từ hợp đồng kỳ trước tại cùng cơ sở.',
            },
            conn
          );
          return { mode: 'KE_THUA', needCancelNoticeOld: false, newMaHSTT };
        }

        const newMaHSTT = await TamTruModel.createHoSo(
          {
            MaCTHDT: newMaCTHDT,
            TrangThai: 'CanCapNhat',
            HinhThuc: oldOpen.HinhThuc,
            NgayBD: oldOpen.NgayBD,
            NgayKT: oldOpen.NgayKT,
            GhiChu:
              'Cần cập nhật lại tờ khai tạm trú CT01 do thay đổi Người đại diện hợp đồng.',
          },
          conn
        );
        return { mode: 'CAN_CAP_NHAT', needCancelNoticeOld: false, newMaHSTT };
      }

      // Hồ sơ cũ đã hết hạn tạm trú -> chốt HetHan ở HĐ cũ & mở ChuaDangKy ở HĐ mới
      await conn.execute(
        `UPDATE HoSoTamTru SET TrangThai = 'HetHan' WHERE MaHSTT = ?`,
        [oldOpen.MaHSTT]
      );
      const newMaHSTT = await TamTruModel.createHoSo(
        {
          MaCTHDT: newMaCTHDT,
          TrangThai: 'ChuaDangKy',
          GhiChu: 'Tạm trú kỳ trước đã hết hạn, cần đăng ký/gia hạn mới.',
        },
        conn
      );
      return { mode: 'HET_HAN_MO_MOI', needCancelNoticeOld: false, newMaHSTT };
    }

    // Các trạng thái chưa hoàn tất khác ở HĐ cũ -> đóng DaChuyenTiep & mở ChuaDangKy ở HĐ mới
    if (oldOpen) {
      await conn.execute(
        `UPDATE HoSoTamTru SET TrangThai = 'DaChuyenTiep' WHERE MaHSTT = ?`,
        [oldOpen.MaHSTT]
      );
    }

    const newMaHSTT = await TamTruModel.createHoSo(
      {
        MaCTHDT: newMaCTHDT,
        TrangThai: 'ChuaDangKy',
      },
      conn
    );
    return { mode: 'MO_MOI', needCancelNoticeOld: false, newMaHSTT };
  },

  // 1. Lấy danh sách tạm trú theo quyền & cơ sở
  getDanhSachQuanLy: async ({ maND, quyen, maKhu = '' }) => {
    let sql = `
      SELECT
        ct.MaCTHDT,
        ct.MaHDT,
        ct.MaND,
        ct.VaiTro,
        hstt.MaHSTT,
        COALESCE(hstt.TrangThai, 'ChuaDangKy') AS TamTru,
        COALESCE(hstt.TrangThai, 'ChuaDangKy') AS TrangThaiTamTru,
        hstt.HinhThuc AS HinhThucTamTru,
        hstt.HinhThuc,
        DATE_FORMAT(ct.NgayVao, '%Y-%m-%d') AS NgayVao,
        DATE_FORMAT(ct.NgayDi, '%Y-%m-%d') AS NgayDi,
        DATE_FORMAT(hstt.NgayBD, '%Y-%m-%d') AS NgayBDTamTru,
        DATE_FORMAT(hstt.NgayKT, '%Y-%m-%d') AS NgayKTTamTru,
        hstt.GhiChu AS GhiChuTamTru,
        COALESCE(hstt.SoDotTamTru, 0) AS SoDotTamTru,
        hd.MaPhong,
        hd.MaHDTCu,
        hd.LoaiLienKet,
        DATE_FORMAT(hd.NgayKy, '%Y-%m-%d') AS NgayKyHopDong,
        DATE_FORMAT(hd.NgayBD, '%Y-%m-%d') AS NgayBDHopDong,
        DATE_FORMAT(hd.NgayKT, '%Y-%m-%d') AS NgayKTHopDong,
        DATE_FORMAT(hd.NgayKetThucThucTe, '%Y-%m-%d') AS NgayKetThucThucTe,
        hd.TrangThai AS TrangThaiHopDong,
        ${SUBQUERY_KE_TIEP_VA_GIA_HAN},
        p.TenPhong,
        p.TrangThai AS TrangThaiPhong,
        k.MaKhu,
        k.TenKhu,
        k.DiaChi AS DiaChiKhu,
        k.MaND AS MaQuanLyKhu,
        nd.TenTK,
        COALESCE(tt.HoTen, nd.TenTK) AS HoTen,
        tt.GioiTinh,
        DATE_FORMAT(tt.NamSinh, '%Y-%m-%d') AS NamSinh,
        tt.CCCD,
        DATE_FORMAT(tt.NgayCap, '%Y-%m-%d') AS NgayCap,
        tt.NoiCap,
        tt.SDT,
        tt.Email,
        tt.DiaChi AS DiaChiThuongTru,
        tt.NgheNghiep
      FROM ChiTietHopDongThue ct
      INNER JOIN HopDongThue hd ON ct.MaHDT = hd.MaHDT
      INNER JOIN Phong p ON hd.MaPhong = p.MaPhong
      INNER JOIN KhuTro k ON p.MaKhu = k.MaKhu
      INNER JOIN NguoiDung nd ON ct.MaND = nd.MaND
      LEFT JOIN ThongTinCaNhan tt ON nd.MaND = tt.MaND
      ${LATEST_HSTT_SUBQUERY}
      WHERE 1 = 1
    `;
    const params = [];

    if (quyen !== 'ChuTro') {
      sql += ` AND k.MaND = ?`;
      params.push(Number(maND));
    }

    if (maKhu) {
      sql += ` AND k.MaKhu = ?`;
      params.push(Number(maKhu));
    }

    sql += `
      ORDER BY
        CASE
          WHEN hstt.TrangThai IN ('CanXoaTamTru', 'CanCapNhat', 'DangCho') THEN 0
          WHEN hd.TrangThai = 'ConHieuLuc' AND ct.NgayDi IS NULL THEN 1
          ELSE 2
        END ASC,
        hd.MaHDT DESC,
        CASE WHEN ct.VaiTro = 'DaiDien' THEN 0 ELSE 1 END ASC,
        ct.MaCTHDT DESC
    `;

    const [rows] = await db.execute(sql, params);
    return rows.map(decryptTamTruRow);
  },

  // 2. Lấy danh sách tạm trú của bản thân Người thuê (kèm thông tin cá nhân để tự xuất Tờ khai CT01)
  getCuaNguoiThue: async (maND) => {
    const sql = `
      SELECT
        ct.MaCTHDT,
        ct.MaHDT,
        ct.MaND,
        ct.VaiTro,
        hstt.MaHSTT,
        COALESCE(hstt.TrangThai, 'ChuaDangKy') AS TamTru,
        COALESCE(hstt.TrangThai, 'ChuaDangKy') AS TrangThaiTamTru,
        hstt.HinhThuc AS HinhThucTamTru,
        hstt.HinhThuc,
        DATE_FORMAT(ct.NgayVao, '%Y-%m-%d') AS NgayVao,
        DATE_FORMAT(ct.NgayDi, '%Y-%m-%d') AS NgayDi,
        DATE_FORMAT(hstt.NgayBD, '%Y-%m-%d') AS NgayBDTamTru,
        DATE_FORMAT(hstt.NgayKT, '%Y-%m-%d') AS NgayKTTamTru,
        hstt.GhiChu AS GhiChuTamTru,
        COALESCE(hstt.SoDotTamTru, 0) AS SoDotTamTru,
        hd.MaPhong,
        hd.MaHDTCu,
        hd.LoaiLienKet,
        DATE_FORMAT(hd.NgayKy, '%Y-%m-%d') AS NgayKyHopDong,
        DATE_FORMAT(hd.NgayBD, '%Y-%m-%d') AS NgayBDHopDong,
        DATE_FORMAT(hd.NgayKT, '%Y-%m-%d') AS NgayKTHopDong,
        DATE_FORMAT(hd.NgayKetThucThucTe, '%Y-%m-%d') AS NgayKetThucThucTe,
        hd.TrangThai AS TrangThaiHopDong,
        ${SUBQUERY_KE_TIEP_VA_GIA_HAN},
        p.TenPhong,
        k.MaKhu,
        k.TenKhu,
        k.DiaChi AS DiaChiKhu,
        k.MaND AS MaQuanLyKhu,
        COALESCE(ttql.HoTen, ndql.TenTK) AS TenQuanLy,
        ttql.SDT AS SDTQuanLy,
        COALESCE(tt.HoTen, nd.TenTK) AS HoTen,
        tt.GioiTinh,
        DATE_FORMAT(tt.NamSinh, '%Y-%m-%d') AS NamSinh,
        tt.CCCD,
        DATE_FORMAT(tt.NgayCap, '%Y-%m-%d') AS NgayCap,
        tt.NoiCap,
        tt.SDT,
        tt.Email,
        tt.DiaChi AS DiaChiThuongTru,
        tt.NgheNghiep
      FROM ChiTietHopDongThue ct
      INNER JOIN HopDongThue hd ON ct.MaHDT = hd.MaHDT
      INNER JOIN Phong p ON hd.MaPhong = p.MaPhong
      INNER JOIN KhuTro k ON p.MaKhu = k.MaKhu
      INNER JOIN NguoiDung nd ON ct.MaND = nd.MaND
      LEFT JOIN ThongTinCaNhan tt ON nd.MaND = tt.MaND
      LEFT JOIN NguoiDung ndql ON k.MaND = ndql.MaND
      LEFT JOIN ThongTinCaNhan ttql ON k.MaND = ttql.MaND
      ${LATEST_HSTT_SUBQUERY}
      WHERE ct.MaND = ?
      ORDER BY
        CASE
          WHEN hstt.TrangThai IN ('CanXoaTamTru', 'CanCapNhat', 'DangCho') THEN 0
          WHEN hd.TrangThai = 'ConHieuLuc' AND ct.NgayDi IS NULL THEN 1
          ELSE 2
        END ASC,
        hd.MaHDT DESC,
        ct.MaCTHDT DESC
    `;
    const [rows] = await db.execute(sql, [Number(maND)]);
    return rows.map(decryptTamTruRow);
  },

  // 3a. Lấy chi tiết 1 bản ghi tạm trú theo MaCTHDT (chuẩn V2)
  getOneByMaCTHDT: async (maCTHDT) => {
    const sql = `
      SELECT
        ct.MaCTHDT,
        ct.MaHDT,
        ct.MaND,
        ct.VaiTro,
        hstt.MaHSTT,
        COALESCE(hstt.TrangThai, 'ChuaDangKy') AS TamTru,
        COALESCE(hstt.TrangThai, 'ChuaDangKy') AS TrangThaiTamTru,
        hstt.HinhThuc AS HinhThucTamTru,
        hstt.HinhThuc,
        DATE_FORMAT(ct.NgayVao, '%Y-%m-%d') AS NgayVao,
        DATE_FORMAT(ct.NgayDi, '%Y-%m-%d') AS NgayDi,
        DATE_FORMAT(hstt.NgayBD, '%Y-%m-%d') AS NgayBDTamTru,
        DATE_FORMAT(hstt.NgayKT, '%Y-%m-%d') AS NgayKTTamTru,
        hstt.GhiChu AS GhiChuTamTru,
        COALESCE(hstt.SoDotTamTru, 0) AS SoDotTamTru,
        hd.MaPhong,
        hd.MaHDTCu,
        hd.LoaiLienKet,
        hd.TrangThai AS TrangThaiHopDong,
        DATE_FORMAT(hd.NgayKy, '%Y-%m-%d') AS NgayKyHopDong,
        DATE_FORMAT(hd.NgayBD, '%Y-%m-%d') AS NgayBDHopDong,
        DATE_FORMAT(hd.NgayKT, '%Y-%m-%d') AS NgayKTHopDong,
        ${SUBQUERY_KE_TIEP_VA_GIA_HAN},
        p.TenPhong,
        k.MaKhu,
        k.TenKhu,
        k.DiaChi AS DiaChiKhu,
        k.MaND AS MaQuanLyKhu,
        COALESCE(tt.HoTen, nd.TenTK) AS HoTen,
        tt.GioiTinh,
        DATE_FORMAT(tt.NamSinh, '%Y-%m-%d') AS NamSinh,
        tt.CCCD,
        DATE_FORMAT(tt.NgayCap, '%Y-%m-%d') AS NgayCap,
        tt.NoiCap,
        tt.SDT,
        tt.Email,
        tt.DiaChi AS DiaChiThuongTru,
        tt.NgheNghiep
      FROM ChiTietHopDongThue ct
      INNER JOIN HopDongThue hd ON ct.MaHDT = hd.MaHDT
      INNER JOIN Phong p ON hd.MaPhong = p.MaPhong
      INNER JOIN KhuTro k ON p.MaKhu = k.MaKhu
      INNER JOIN NguoiDung nd ON ct.MaND = nd.MaND
      LEFT JOIN ThongTinCaNhan tt ON nd.MaND = tt.MaND
      ${LATEST_HSTT_SUBQUERY}
      WHERE ct.MaCTHDT = ?
      LIMIT 1
    `;
    const [rows] = await db.execute(sql, [Number(maCTHDT)]);
    return rows[0] ? decryptTamTruRow(rows[0]) : null;
  },

  // 3b. Tương thích lấy theo (MaHDT, MaND)
  getOne: async (maHDT, maND, maCTHDT = null) => {
    if (maCTHDT) {
      return TamTruModel.getOneByMaCTHDT(maCTHDT);
    }
    const resolvedId = await resolveMaCTHDT(db, { maHDT, maND });
    if (!resolvedId) return null;
    return TamTruModel.getOneByMaCTHDT(resolvedId);
  },

  // 4. Lấy thông tin Chủ trọ (hỗ trợ người thuê tự khai báo VNeID)
  getThongTinChuTro: async () => {
    const sql = `
      SELECT
        nd.MaND,
        COALESCE(tt.HoTen, nd.TenTK) AS HoTen,
        tt.CCCD,
        tt.SDT
      FROM NguoiDung nd
      LEFT JOIN ThongTinCaNhan tt ON nd.MaND = tt.MaND
      WHERE nd.Quyen = 'ChuTro'
      ORDER BY (nd.TrangThai = 'HoatDong') DESC, nd.MaND ASC
      LIMIT 1
    `;
    const [rows] = await db.execute(sql);
    return rows[0] ? decryptTamTruRow(rows[0]) : null;
  },

  // 5. Lấy danh sách Khu trọ theo quyền
  getKhuTroByRole: async (maND, quyen) => {
    if (quyen === 'ChuTro') {
      const [rows] = await db.execute(
        `SELECT MaKhu, TenKhu, DiaChi, TrangThai
         FROM KhuTro
         ORDER BY (TrangThai = 'HoatDong') DESC, MaKhu ASC`
      );
      return rows;
    }
    if (quyen === 'QuanLy') {
      const [rows] = await db.execute(
        `SELECT MaKhu, TenKhu, DiaChi, TrangThai
         FROM KhuTro
         WHERE MaND = ?
         ORDER BY (TrangThai = 'HoatDong') DESC, MaKhu ASC`,
        [Number(maND)]
      );
      return rows;
    }
    return [];
  },

  // 6. Người thuê chọn hình thức làm tạm trú / gửi yêu cầu gia hạn -> chuyển hồ sơ mở sang DangCho
  chonHinhThuc: async (maHDT, maND, hinhThuc, { maCTHDT = null, ghiChu = null } = {}) => {
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      const targetMaCTHDT = await resolveMaCTHDT(conn, { maCTHDT, maHDT, maND });
      if (!targetMaCTHDT) {
        await conn.rollback();
        return false;
      }

      const openRow = await TamTruModel.getOpenByMaCTHDT(targetMaCTHDT, conn, {
        forUpdate: true,
      });

      if (openRow) {
        await conn.execute(
          `UPDATE HoSoTamTru
           SET TrangThai = 'DangCho',
               HinhThuc = ?,
               GhiChu = COALESCE(?, GhiChu)
           WHERE MaHSTT = ?`,
          [hinhThuc, sanitizeGhiChu(ghiChu), openRow.MaHSTT]
        );
      } else {
        await TamTruModel.createHoSo(
          {
            MaCTHDT: targetMaCTHDT,
            TrangThai: 'DangCho',
            HinhThuc: hinhThuc,
            GhiChu: ghiChu,
          },
          conn
        );
      }

      await conn.commit();
      return true;
    } catch (error) {
      await conn.rollback();
      throw error;
    } finally {
      conn.release();
    }
  },

  // 7. Chủ trọ / Quản lý xác nhận đã tạm trú hoặc đã gia hạn (lưu đủ lịch sử từng đợt trong HoSoTamTru)
  xacNhanDaTamTru: async (
    maHDT,
    maND,
    ngayBDTamTru,
    ngayKTTamTru,
    hinhThuc = null,
    laGiaHan = false,
    { maCTHDT = null, ghiChu = null } = {}
  ) => {
    const targetStatus = laGiaHan ? 'DaGiaHan' : 'DaDangKy';
    const conn = await db.getConnection();

    try {
      await conn.beginTransaction();

      const targetMaCTHDT = await resolveMaCTHDT(conn, { maCTHDT, maHDT, maND });
      if (!targetMaCTHDT) {
        await conn.rollback();
        return { updated: false, trangThaiDaLuu: null, maHSTT: null };
      }

      const openRow = await TamTruModel.getOpenByMaCTHDT(targetMaCTHDT, conn, {
        forUpdate: true,
      });

      let maHSTT = null;

      if (openRow) {
        const daCoThoiHanTruocDo = Boolean(openRow.NgayBD && openRow.NgayKT);
        const laDotMoi =
          daCoThoiHanTruocDo &&
          (laGiaHan ||
            openRow.NgayBD !== ngayBDTamTru ||
            openRow.NgayKT !== ngayKTTamTru);

        if (laDotMoi) {
          // Bắt buộc đóng đợt cũ về DaKetThuc để HoSoMoKey = NULL trước khi INSERT đợt mới (tránh đụng uk_hstt_one_open_per_stay)
          await conn.execute(
            `UPDATE HoSoTamTru SET TrangThai = 'DaKetThuc' WHERE MaHSTT = ?`,
            [openRow.MaHSTT]
          );

          maHSTT = await TamTruModel.createHoSo(
            {
              MaCTHDT: targetMaCTHDT,
              TrangThai: targetStatus,
              HinhThuc: hinhThuc || openRow.HinhThuc || 'ChuTroLamGiup',
              NgayBD: ngayBDTamTru,
              NgayKT: ngayKTTamTru,
              GhiChu: ghiChu,
            },
            conn
          );
        } else {
          await conn.execute(
            `UPDATE HoSoTamTru
             SET TrangThai = ?,
                 HinhThuc = COALESCE(?, HinhThuc, 'ChuTroLamGiup'),
                 NgayBD = ?,
                 NgayKT = ?,
                 GhiChu = COALESCE(?, GhiChu)
             WHERE MaHSTT = ?`,
            [
              targetStatus,
              hinhThuc,
              ngayBDTamTru,
              ngayKTTamTru,
              sanitizeGhiChu(ghiChu),
              openRow.MaHSTT,
            ]
          );
          maHSTT = openRow.MaHSTT;
        }
      } else {
        maHSTT = await TamTruModel.createHoSo(
          {
            MaCTHDT: targetMaCTHDT,
            TrangThai: targetStatus,
            HinhThuc: hinhThuc || 'ChuTroLamGiup',
            NgayBD: ngayBDTamTru,
            NgayKT: ngayKTTamTru,
            GhiChu: ghiChu,
          },
          conn
        );
      }

      await conn.commit();
      return { updated: true, trangThaiDaLuu: targetStatus, maHSTT };
    } catch (error) {
      await conn.rollback();
      throw error;
    } finally {
      conn.release();
    }
  },

  // 8. Chủ trọ / Quản lý xác nhận đã hủy/xóa tạm trú (chốt sang DaHuyTamTru chuẩn ENUM V2)
  xacNhanDaHuy: async (maHDT, maND, { maCTHDT = null, ghiChu = null } = {}) => {
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      const targetMaCTHDT = await resolveMaCTHDT(conn, { maCTHDT, maHDT, maND });
      if (!targetMaCTHDT) {
        await conn.rollback();
        return false;
      }

      const openRow = await TamTruModel.getOpenByMaCTHDT(targetMaCTHDT, conn, {
        forUpdate: true,
      });

      if (openRow) {
        await conn.execute(
          `UPDATE HoSoTamTru
           SET TrangThai = 'DaHuyTamTru',
               GhiChu = COALESCE(?, GhiChu)
           WHERE MaHSTT = ?`,
          [sanitizeGhiChu(ghiChu), openRow.MaHSTT]
        );
        await conn.commit();
        return true;
      }

      const [latestRows] = await conn.execute(
        `SELECT MaHSTT FROM HoSoTamTru WHERE MaCTHDT = ? ORDER BY MaHSTT DESC LIMIT 1 FOR UPDATE`,
        [targetMaCTHDT]
      );
      if (!latestRows.length) {
        await conn.rollback();
        return false;
      }

      await conn.execute(
        `UPDATE HoSoTamTru
         SET TrangThai = 'DaHuyTamTru',
             GhiChu = COALESCE(?, GhiChu)
         WHERE MaHSTT = ?`,
        [sanitizeGhiChu(ghiChu), latestRows[0].MaHSTT]
      );

      await conn.commit();
      return true;
    } catch (error) {
      await conn.rollback();
      throw error;
    } finally {
      conn.release();
    }
  },

  // 9. Kiểm tra đã gửi thông báo nhắc hủy tạm trú cho hợp đồng này hay chưa (không đưa MaND vào tiêu đề)
  daGuiThongBaoNhacHuy: async (maHDT, hoTen = null) => {
    const params = [`%[Nhắc hủy tạm trú][HĐ #${Number(maHDT)}]%`];
    let sql = `
      SELECT MaTB
      FROM ThongBao
      WHERE MaTBGoc IS NULL
        AND TieuDe LIKE ?
    `;
    if (hoTen && String(hoTen).trim()) {
      sql += ` AND (TieuDe LIKE ? OR NoiDung LIKE ?)`;
      const nameKw = `%${String(hoTen).trim()}%`;
      params.push(nameKw, nameKw);
    }
    sql += ` LIMIT 1`;
    const [rows] = await db.execute(sql, params);
    return rows.length > 0;
  },

  // 10. Tự động tìm MaLTB phù hợp trong LoaiThongBao
  resolveMaLoaiThongBao: async (conn = db) => {
    const [rows] = await conn.execute(
      `SELECT MaLTB, TenLTB
       FROM LoaiThongBao
       ORDER BY
         CASE
           WHEN TenLTB LIKE '%tạm trú%' OR TenLTB LIKE '%Tạm trú%' THEN 0
           WHEN TenLTB LIKE '%hợp đồng%' OR TenLTB LIKE '%Hợp đồng%' THEN 1
           ELSE 2
         END ASC,
         MaLTB ASC
       LIMIT 1`
    );
    return {
      maLTB: rows[0]?.MaLTB || 1,
      tenLTB: rows[0]?.TenLTB || 'Tạm trú & Hợp đồng',
    };
  },

  // 11. Tạo thông báo tự động trong bảng ThongBao (chuẩn NguonGui V2) + NhanThongBao
  taoThongBaoTuDong: async ({
    ndGui = null,
    nguonGui = null,
    dsNdNhan = [],
    tieuDe,
    noiDung,
    allowSelfNotify = false,
  }) => {
    const senderId = ndGui ? Number(ndGui) : null;
    const resolvedNguonGui = nguonGui || (senderId ? 'NguoiDung' : 'HeThong');

    const uniqueRecipients = [
      ...new Set(
        dsNdNhan
          .map(Number)
          .filter((id) => id > 0 && (allowSelfNotify || !senderId || id !== senderId))
      ),
    ];
    if (uniqueRecipients.length === 0) return null;

    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      const { maLTB, tenLTB } = await TamTruModel.resolveMaLoaiThongBao(conn);

      const [resTB] = await conn.execute(
        `INSERT INTO ThongBao (NDGui, NguonGui, MaLTB, TieuDe, NoiDung, NgayGui)
         VALUES (?, ?, ?, ?, ?, NOW())`,
        [senderId, resolvedNguonGui, maLTB, tieuDe, noiDung]
      );
      const maTB = resTB.insertId;

      for (const ndNhan of uniqueRecipients) {
        await conn.execute(
          `INSERT INTO NhanThongBao (MaTB, NDNhan, TrangThai)
           VALUES (?, ?, 'ChuaDoc')`,
          [maTB, ndNhan]
        );
      }

      await conn.commit();
      return {
        thongBao: {
          MaTB: maTB,
          NDGui: senderId,
          NguonGui: resolvedNguonGui,
          MaLTB: maLTB,
          TenLTB: tenLTB,
          TieuDe: tieuDe,
          NoiDung: noiDung,
          NgayGui: new Date().toISOString(),
          TrangThai: 'ChuaDoc',
        },
        dsNguoiNhan: uniqueRecipients,
      };
    } catch (error) {
      await conn.rollback();
      throw error;
    } finally {
      conn.release();
    }
  },

  safeDelete: async (maHSTT) => {
    const id = Number(maHSTT);
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      const [result] = await conn.execute(`DELETE FROM HoSoTamTru WHERE MaHSTT = ?`, [id]);

      await conn.commit();
      return {
        deleted: result.affectedRows > 0,
        hasLinked: false,
      };
    } catch (error) {
      await conn.rollback();
      throw error;
    } finally {
      conn.release();
    }
  },

  delete: async (maHSTT) => TamTruModel.safeDelete(maHSTT),
};

module.exports = TamTruModel;