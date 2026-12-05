// server/src/app/models/chiTietHopDong.model.js
const db = require('../../database/db');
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

const ChiTietHopDongModel = {
  // 1. Lấy toàn bộ bản ghi trong bảng ChiTietHopDongThue
  getAll: async () => {
    const [rows] = await db.execute(
      `SELECT MaND, MaHDT,
              DATE_FORMAT(NgayVao, '%Y-%m-%d') AS NgayVao,
              DATE_FORMAT(NgayDi, '%Y-%m-%d') AS NgayDi,
              VaiTro, TamTru, HinhThucTamTru,
              DATE_FORMAT(NgayBDTamTru, '%Y-%m-%d') AS NgayBDTamTru,
              DATE_FORMAT(NgayKTTamTru, '%Y-%m-%d') AS NgayKTTamTru
       FROM ChiTietHopDongThue
       ORDER BY MaHDT DESC, CASE WHEN VaiTro = 'DaiDien' THEN 0 ELSE 1 END`
    );
    return rows;
  },

  getByMaHDTList: async (maHDTIds = []) => {
    if (!Array.isArray(maHDTIds) || maHDTIds.length === 0) return [];
    const placeholders = maHDTIds.map(() => '?').join(',');
    const [rows] = await db.execute(
      `SELECT MaND, MaHDT,
              DATE_FORMAT(NgayVao, '%Y-%m-%d') AS NgayVao,
              DATE_FORMAT(NgayDi, '%Y-%m-%d') AS NgayDi,
              VaiTro, TamTru, HinhThucTamTru,
              DATE_FORMAT(NgayBDTamTru, '%Y-%m-%d') AS NgayBDTamTru,
              DATE_FORMAT(NgayKTTamTru, '%Y-%m-%d') AS NgayKTTamTru
       FROM ChiTietHopDongThue
       WHERE MaHDT IN (${placeholders})`,
      maHDTIds.map(Number)
    );
    return rows;
  },

  // Phục vụ tìm kiếm hợp đồng theo Họ tên / SĐT / CCCD đã giải mã AES-256
  getSearchMembersByMaHDTList: async (maHDTIds = []) => {
    if (!Array.isArray(maHDTIds) || maHDTIds.length === 0) return [];
    const placeholders = maHDTIds.map(() => '?').join(',');
    const [rows] = await db.execute(
      `SELECT ct.MaHDT, ct.MaND, nd.TenTK,
              COALESCE(ttcn.HoTen, nd.TenTK) AS HoTen,
              ttcn.SDT, ttcn.CCCD
       FROM ChiTietHopDongThue ct
       INNER JOIN NguoiDung nd ON ct.MaND = nd.MaND
       LEFT JOIN ThongTinCaNhan ttcn ON nd.MaND = ttcn.MaND
       WHERE ct.MaHDT IN (${placeholders})`,
      maHDTIds.map(Number)
    );
    return rows.map(decryptMemberRow);
  },

  // 2. Lấy các dòng chi tiết hợp đồng cơ bản theo MaHDT
  getByMaHDT: async (maHDT, conn = db) => {
    const [rows] = await conn.execute(
      `SELECT MaND, MaHDT,
              DATE_FORMAT(NgayVao, '%Y-%m-%d') AS NgayVao,
              DATE_FORMAT(NgayDi, '%Y-%m-%d') AS NgayDi,
              VaiTro, TamTru, HinhThucTamTru,
              DATE_FORMAT(NgayBDTamTru, '%Y-%m-%d') AS NgayBDTamTru,
              DATE_FORMAT(NgayKTTamTru, '%Y-%m-%d') AS NgayKTTamTru
       FROM ChiTietHopDongThue
       WHERE MaHDT = ?
       ORDER BY CASE WHEN VaiTro = 'DaiDien' THEN 0 ELSE 1 END, NgayVao ASC`,
      [Number(maHDT)]
    );
    return rows;
  },

  // 3. Lấy các dòng chi tiết hợp đồng theo MaND (Khách thuê)
  getByMaND: async (maND) => {
    const [rows] = await db.execute(
      `SELECT MaND, MaHDT,
              DATE_FORMAT(NgayVao, '%Y-%m-%d') AS NgayVao,
              DATE_FORMAT(NgayDi, '%Y-%m-%d') AS NgayDi,
              VaiTro, TamTru, HinhThucTamTru,
              DATE_FORMAT(NgayBDTamTru, '%Y-%m-%d') AS NgayBDTamTru,
              DATE_FORMAT(NgayKTTamTru, '%Y-%m-%d') AS NgayKTTamTru
       FROM ChiTietHopDongThue
       WHERE MaND = ?
       ORDER BY MaHDT DESC`,
      [Number(maND)]
    );
    return rows;
  },

  // 4. Lấy danh sách thành viên chi tiết của 1 hợp đồng (Kèm hồ sơ cá nhân, tạm trú & thẻ ra vào)
  getThanhVienByMaHDT: async (maHDT) => {
    const sqlThanhVien = `
      SELECT 
        ct.MaND, ct.MaHDT,
        DATE_FORMAT(ct.NgayVao, '%Y-%m-%d') AS NgayVao,
        DATE_FORMAT(ct.NgayDi, '%Y-%m-%d') AS NgayDi,
        ct.VaiTro, ct.TamTru, ct.HinhThucTamTru,
        DATE_FORMAT(ct.NgayBDTamTru, '%Y-%m-%d') AS NgayBDTamTru,
        DATE_FORMAT(ct.NgayKTTamTru, '%Y-%m-%d') AS NgayKTTamTru,
        COALESCE(ttcn.HoTen, nd.TenTK) AS HoTen,
        ttcn.GioiTinh,
        ttcn.CCCD,
        DATE_FORMAT(ttcn.NgayCap, '%Y-%m-%d') AS NgayCap,
        ttcn.NoiCap,
        ttcn.NamSinh,
        ttcn.SDT,
        ttcn.Email,
        ttcn.DiaChi,
        ttcn.NgheNghiep,
        GROUP_CONCAT(trv.GiaTri SEPARATOR ', ') AS DanhSachMaThe,
        COUNT(trv.MaThe) AS SoLuongThe
      FROM ChiTietHopDongThue ct
      INNER JOIN NguoiDung nd ON ct.MaND = nd.MaND
      LEFT JOIN ThongTinCaNhan ttcn ON nd.MaND = ttcn.MaND
      LEFT JOIN TheRaVao trv ON nd.MaND = trv.MaND AND trv.TrangThai = 'HoatDong'
      WHERE ct.MaHDT = ?
      GROUP BY 
        ct.MaND, ct.MaHDT, ct.NgayVao, ct.NgayDi, ct.VaiTro, ct.TamTru,
        ct.HinhThucTamTru, ct.NgayBDTamTru, ct.NgayKTTamTru,
        nd.TenTK, ttcn.HoTen, ttcn.GioiTinh, ttcn.CCCD, ttcn.NgayCap, ttcn.NoiCap,
        ttcn.NamSinh, ttcn.SDT, ttcn.Email, ttcn.DiaChi, ttcn.NgheNghiep
      ORDER BY CASE WHEN ct.VaiTro = 'DaiDien' THEN 0 ELSE 1 END, ct.NgayVao ASC
    `;
    const [rows] = await db.execute(sqlThanhVien, [Number(maHDT)]);
    return rows.map(decryptMemberRow);
  },

  // 5. Lấy danh sách thành viên đang cư trú cùng phòng (Thuộc các HĐ còn hiệu lực & chưa rời đi tính đến hôm nay)
  getThanhVienCungPhong: async (maPhong, todayVN = getTodayVN()) => {
    const sqlThanhVienCungPhong = `
      SELECT DISTINCT
        ct.MaND, ct.MaHDT,
        DATE_FORMAT(ct.NgayVao, '%Y-%m-%d') AS NgayVao,
        DATE_FORMAT(ct.NgayDi, '%Y-%m-%d') AS NgayDi,
        ct.VaiTro, ct.TamTru, ct.HinhThucTamTru,
        DATE_FORMAT(ct.NgayBDTamTru, '%Y-%m-%d') AS NgayBDTamTru,
        DATE_FORMAT(ct.NgayKTTamTru, '%Y-%m-%d') AS NgayKTTamTru,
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
      FROM ChiTietHopDongThue ct
      INNER JOIN HopDongThue hdt ON ct.MaHDT = hdt.MaHDT
      INNER JOIN NguoiDung nd ON ct.MaND = nd.MaND
      LEFT JOIN ThongTinCaNhan ttcn ON nd.MaND = ttcn.MaND
      WHERE hdt.MaPhong = ?
        AND hdt.TrangThai = 'ConHieuLuc'
        AND (ct.NgayDi IS NULL OR ct.NgayDi > ?)
      ORDER BY ct.MaHDT ASC, CASE WHEN ct.VaiTro = 'DaiDien' THEN 0 ELSE 1 END
    `;
    const [rows] = await db.execute(sqlThanhVienCungPhong, [
      Number(maPhong),
      todayVN,
    ]);
    return rows.map(decryptMemberRow);
  },

  // 6. Chuẩn hóa & lọc trùng danh sách thành viên theo MaND trước khi lưu
  filterUniqueMembers: (danhSachThanhVien = []) => {
    const danhSachTVDuyNhat = [];
    const tapMaND = new Set();
    for (const tv of danhSachThanhVien) {
      const idND = Number(tv?.MaND);
      if (idND > 0 && !tapMaND.has(idND)) {
        tapMaND.add(idND);
        danhSachTVDuyNhat.push(tv);
      }
    }
    return danhSachTVDuyNhat;
  },

  // 7. Thêm 1 thành viên vào hợp đồng (Hỗ trợ đầy đủ 4 cột tạm trú để kế thừa khi gia hạn)
  create: async (
    {
      MaND,
      MaHDT,
      NgayVao,
      NgayDi = null,
      VaiTro = 'ThanhVien',
      TamTru = 'ChuaDangKy',
      HinhThucTamTru = null,
      NgayBDTamTru = null,
      NgayKTTamTru = null,
    },
    conn = db
  ) => {
    const [result] = await conn.execute(
      `INSERT INTO ChiTietHopDongThue
       (MaND, MaHDT, NgayVao, NgayDi, VaiTro, TamTru, HinhThucTamTru, NgayBDTamTru, NgayKTTamTru)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        Number(MaND),
        Number(MaHDT),
        NgayVao,
        NgayDi || null,
        VaiTro || 'ThanhVien',
        TamTru || 'ChuaDangKy',
        HinhThucTamTru || null,
        NgayBDTamTru || null,
        NgayKTTamTru || null,
      ]
    );
    return result.affectedRows > 0;
  },

  // 8. Thêm danh sách nhiều thành viên vào 1 hợp đồng (Dùng cho chế độ DaiDienChung)
  insertManyForHopDong: async (
    maHDT,
    danhSachThanhVien = [],
    ngayBDMacDinh = null,
    conn = db
  ) => {
    const danhSachTVDuyNhat = ChiTietHopDongModel.filterUniqueMembers(danhSachThanhVien);

    for (let i = 0; i < danhSachTVDuyNhat.length; i++) {
      const tv = danhSachTVDuyNhat[i];
      const vaiTro = tv.VaiTro || (i === 0 ? 'DaiDien' : 'ThanhVien');
      await ChiTietHopDongModel.create(
        {
          MaND: tv.MaND,
          MaHDT: maHDT,
          NgayVao: tv.NgayVao || ngayBDMacDinh,
          NgayDi: tv.NgayDi || null,
          VaiTro: vaiTro,
          TamTru: tv.TamTru || 'ChuaDangKy',
          HinhThucTamTru: tv.HinhThucTamTru || null,
          NgayBDTamTru: tv.NgayBDTamTru || null,
          NgayKTTamTru: tv.NgayKTTamTru || null,
        },
        conn
      );
    }
    return danhSachTVDuyNhat.length;
  },

  // 9. Đồng bộ thành viên an toàn (Diff/Upsert) khi Sửa hợp đồng:
  // - Người cũ giữ lại: UPDATE NgayVao, NgayDi, VaiTro -> bảo toàn tuyệt đối 4 cột tạm trú
  // - Người cũ bị gỡ khỏi form: CHẶN xóa cứng nếu đang có tạm trú còn hạn (yêu cầu nhập NgayDi)
  // - Người mới thêm vào: INSERT mới với TamTru = 'ChuaDangKy'
  replaceByMaHDT: async (
    maHDT,
    danhSachThanhVien = [],
    defaultNgayVao,
    conn = db
  ) => {
    const todayVN = getTodayVN();
    const dsMoi = ChiTietHopDongModel.filterUniqueMembers(danhSachThanhVien);
    const newIdSet = new Set(dsMoi.map((tv) => Number(tv.MaND)));

    const [existingRows] = await conn.execute(
      `SELECT ct.MaND, ct.VaiTro, ct.TamTru, ct.HinhThucTamTru,
              DATE_FORMAT(ct.NgayBDTamTru, '%Y-%m-%d') AS NgayBDTamTru,
              DATE_FORMAT(ct.NgayKTTamTru, '%Y-%m-%d') AS NgayKTTamTru,
              COALESCE(tt.HoTen, nd.TenTK) AS HoTen
       FROM ChiTietHopDongThue ct
       INNER JOIN NguoiDung nd ON ct.MaND = nd.MaND
       LEFT JOIN ThongTinCaNhan tt ON nd.MaND = tt.MaND
       WHERE ct.MaHDT = ?`,
      [Number(maHDT)]
    );

    const existingMap = new Map(existingRows.map((r) => [Number(r.MaND), r]));
    const oldDaiDien = existingRows.find((r) => r.VaiTro === 'DaiDien');
    const newDaiDien = dsMoi.find((r) => r.VaiTro === 'DaiDien');
    const daiDienDaThayDoi = Boolean(
      oldDaiDien &&
        newDaiDien &&
        Number(oldDaiDien.MaND) !== Number(newDaiDien.MaND)
    );

    // Kiểm tra các thành viên bị bấm xóa khỏi danh sách
    for (const oldRow of existingRows) {
      const maND = Number(oldRow.MaND);
      if (newIdSet.has(maND)) continue;

      const dangCoTamTruConHan =
        isTamTruConHieuLuc(oldRow.TamTru) &&
        (!oldRow.NgayKTTamTru || oldRow.NgayKTTamTru >= todayVN);

      if (dangCoTamTruConHan) {
        const err = new Error(
          `Không thể xóa cứng thành viên "${oldRow.HoTen}" vì đang có tạm trú còn hiệu lực (đến ${
            oldRow.NgayKTTamTru || 'chưa rõ'
          }). Vui lòng giữ lại thành viên này và nhập "Ngày chuyển đi" để hệ thống nhắc hủy tạm trú!`
        );
        err.statusCode = 400;
        throw err;
      }

      await conn.execute(
        `DELETE FROM ChiTietHopDongThue WHERE MaHDT = ? AND MaND = ?`,
        [Number(maHDT), maND]
      );
    }

    // Cập nhật người giữ lại & thêm người mới
    for (const tv of dsMoi) {
      const maND = Number(tv.MaND);
      if (existingMap.has(maND)) {
        await conn.execute(
          `UPDATE ChiTietHopDongThue
           SET NgayVao = ?, NgayDi = ?, VaiTro = ?
           WHERE MaHDT = ? AND MaND = ?`,
          [
            tv.NgayVao || defaultNgayVao,
            tv.NgayDi || null,
            tv.VaiTro || 'ThanhVien',
            Number(maHDT),
            maND,
          ]
        );
      } else {
        await ChiTietHopDongModel.create(
          {
            MaND: maND,
            MaHDT: Number(maHDT),
            NgayVao: tv.NgayVao || defaultNgayVao,
            NgayDi: tv.NgayDi || null,
            VaiTro: tv.VaiTro || 'ThanhVien',
            TamTru: 'ChuaDangKy',
          },
          conn
        );
      }
    }

    return {
      soLuong: dsMoi.length,
      daiDienDaThayDoi,
      oldDaiDienMaND: oldDaiDien ? Number(oldDaiDien.MaND) : null,
      newDaiDienMaND: newDaiDien ? Number(newDaiDien.MaND) : null,
    };
  },

  // 10. Xóa toàn bộ chi tiết hợp đồng theo MaHDT (Chỉ dùng trong deleteHopDong đã kiểm tra điều kiện)
  deleteByMaHDT: async (maHDT, conn = db) => {
    const [result] = await conn.execute(
      `DELETE FROM ChiTietHopDongThue WHERE MaHDT = ?`,
      [Number(maHDT)]
    );
    return result.affectedRows;
  },

  // 11. Cập nhật ngày chuyển đi, tạm trú hoặc vai trò của 1 thành viên
  updateThanhVien: async (maHDT, maND, { NgayDi, TamTru, VaiTro }, conn = db) => {
    const fields = [];
    const params = [];

    if (NgayDi !== undefined) {
      fields.push('NgayDi = ?');
      params.push(NgayDi || null);
    }
    if (TamTru !== undefined) {
      fields.push('TamTru = ?');
      params.push(TamTru);
    }
    if (VaiTro !== undefined) {
      fields.push('VaiTro = ?');
      params.push(VaiTro);
    }

    if (fields.length === 0) return false;

    params.push(Number(maHDT), Number(maND));
    const [result] = await conn.execute(
      `UPDATE ChiTietHopDongThue
       SET ${fields.join(', ')}
       WHERE MaHDT = ? AND MaND = ?`,
      params
    );
    return result.affectedRows > 0;
  },
};

module.exports = ChiTietHopDongModel;