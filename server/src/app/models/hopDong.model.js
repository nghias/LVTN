// server/src/app/models/hopDong.model.js
const db = require('../../database/db');
const ChiTietHopDongModel = require('./chiTietHopDong.model');

// Helper chuẩn hóa danh sách dịch vụ nhận từ Frontend (hỗ trợ cả number[] lẫn { MaDV, MaPDV, SoLuong }[])
const chuanHoaMapDichVu = (rawList = [], fallbackSoLuongMap = null) => {
  const mapDichVu = new Map();
  if (!Array.isArray(rawList)) return mapDichVu;

  for (const item of rawList) {
    const isObject = typeof item === 'object' && item !== null;
    const rawMaDV = isObject ? item.MaDV ?? item.MaPDV : item;
    const maDV = Number(rawMaDV);
    if (Number.isNaN(maDV) || maDV <= 0) continue;

    let soLuong = 1;
    if (isObject && item.SoLuong !== undefined && item.SoLuong !== null) {
      soLuong = Math.max(1, Math.floor(Number(item.SoLuong)) || 1);
    } else if (fallbackSoLuongMap instanceof Map && fallbackSoLuongMap.has(maDV)) {
      soLuong = Math.max(1, Number(fallbackSoLuongMap.get(maDV)) || 1);
    }

    mapDichVu.set(maDV, soLuong);
  }

  return mapDichVu;
};

// Helper đồng bộ lại trạng thái phòng an toàn (không ghi đè BaoTri hoặc phòng đang có đơn DaDatCoc)
const dongBoTrangThaiPhong = async (conn, maPhong) => {
  const [phongRows] = await conn.execute(
    `SELECT TrangThai FROM phong WHERE MaPhong = ? LIMIT 1`,
    [Number(maPhong)]
  );
  if (!phongRows.length) return;

  const trangThaiHienTai = phongRows[0].TrangThai;
  if (trangThaiHienTai === 'BaoTri') return;

  const [activeHD] = await conn.execute(
    `SELECT COUNT(*) AS cnt
     FROM hopdongthue
     WHERE MaPhong = ? AND TrangThai = 'ConHieuLuc'`,
    [Number(maPhong)]
  );

  if (Number(activeHD[0]?.cnt || 0) > 0) {
    await conn.execute(
      `UPDATE phong SET TrangThai = 'DangThue' WHERE MaPhong = ?`,
      [Number(maPhong)]
    );
    return;
  }

  // Nếu không còn hợp đồng hiệu lực, kiểm tra xem phòng có đang giữ cọc đặt phòng không
  let trangThaiMoi = 'Trong';
  try {
    const [activeDatCoc] = await conn.execute(
      `SELECT COUNT(*) AS cnt
       FROM datphong
       WHERE MaPhong = ? AND TrangThai = 'DaDatCoc'`,
      [Number(maPhong)]
    );
    if (Number(activeDatCoc[0]?.cnt || 0) > 0) {
      trangThaiMoi = 'DaDatCoc';
    }
  } catch {
    trangThaiMoi = 'Trong';
  }

  await conn.execute(`UPDATE phong SET TrangThai = ? WHERE MaPhong = ?`, [
    trangThaiMoi,
    Number(maPhong),
  ]);
};

const HopDongModel = {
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

  // 0. Các hàm phục vụ xác thực và phân quyền ChuTro / QuanLy
  getNguoiDungById: async (maND) => {
    const [rows] = await db.execute(
      `SELECT MaND, TenTK, Quyen FROM nguoidung WHERE MaND = ? LIMIT 1`,
      [maND]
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
      `SELECT MaHDT, MaPhong, TrangThai FROM hopdongthue WHERE MaHDT = ? LIMIT 1`,
      [maHDT]
    );
    return rows[0] || null;
  },

  checkPhongThuocQuanLy: async (maPhong, maND) => {
    const [rows] = await db.execute(
      `SELECT 1
       FROM phong p
       INNER JOIN khutro kt ON p.MaKhu = kt.MaKhu
       WHERE p.MaPhong = ? AND kt.MaND = ?
       LIMIT 1`,
      [maPhong, maND]
    );
    return rows.length > 0;
  },

  checkHopDongThuocQuanLy: async (maHDT, maND) => {
    const [rows] = await db.execute(
      `SELECT 1
       FROM hopdongthue hdt
       INNER JOIN phong p ON hdt.MaPhong = p.MaPhong
       INNER JOIN khutro kt ON p.MaKhu = kt.MaKhu
       WHERE hdt.MaHDT = ? AND kt.MaND = ?
       LIMIT 1`,
      [maHDT, maND]
    );
    return rows.length > 0;
  },

  // 1. Lấy danh sách hợp đồng + Tìm kiếm hợp đồng (Phân quyền theo ChuTro / QuanLy)
  getDanhSachHopDong: async ({
    tuKhoa = '',
    trangThai = '',
    maKhu = '',
    maPhong = '',
    maND = null,
    quyen = '',
  }) => {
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
        (
          SELECT COUNT(*) 
          FROM chitiethopdongthue ct 
          WHERE ct.MaHDT = hdt.MaHDT AND (ct.NgayDi IS NULL OR ct.NgayDi > CURDATE())
        ) AS SoThanhVien
      FROM hopdongthue hdt
      INNER JOIN phong p ON hdt.MaPhong = p.MaPhong
      INNER JOIN khutro kt ON p.MaKhu = kt.MaKhu
      LEFT JOIN chitiethopdongthue ctdd 
        ON hdt.MaHDT = ctdd.MaHDT AND ctdd.VaiTro = 'DaiDien'
      LEFT JOIN nguoidung ndDaiDien 
        ON ctdd.MaND = ndDaiDien.MaND
      LEFT JOIN thongtincanhan ttcnDaiDien 
        ON ndDaiDien.MaND = ttcnDaiDien.MaND
      WHERE 1=1
    `;
    const params = [];

    if (quyen !== 'ChuTro') {
      sql += ` AND kt.MaND = ?`;
      params.push(maND);
    }

    if (trangThai) {
      sql += ` AND hdt.TrangThai = ?`;
      params.push(trangThai);
    }
    if (maKhu) {
      sql += ` AND kt.MaKhu = ?`;
      params.push(maKhu);
    }
    if (maPhong) {
      sql += ` AND p.MaPhong = ?`;
      params.push(maPhong);
    }
    if (tuKhoa && tuKhoa.trim() !== '') {
      const kw = `%${tuKhoa.trim()}%`;
      sql += `
        AND (
          CAST(hdt.MaHDT AS CHAR) LIKE ?
          OR p.TenPhong LIKE ?
          OR kt.TenKhu LIKE ?
          OR EXISTS (
            SELECT 1 
            FROM chitiethopdongthue ct2
            INNER JOIN nguoidung nd2 ON ct2.MaND = nd2.MaND
            LEFT JOIN thongtincanhan ttcn2 ON nd2.MaND = ttcn2.MaND
            WHERE ct2.MaHDT = hdt.MaHDT
              AND (
                ttcn2.HoTen LIKE ? 
                OR ttcn2.SDT LIKE ? 
                OR ttcn2.CCCD LIKE ?
                OR nd2.TenTK LIKE ?
              )
          )
        )
      `;
      params.push(kw, kw, kw, kw, kw, kw, kw);
    }

    sql += ` ORDER BY hdt.MaHDT DESC`;
    const [rows] = await db.execute(sql, params);
    return rows;
  },

  // 2. Lấy chi tiết đầy đủ của 1 hợp đồng để hiển thị PDF, trang Sửa và xuất bản cứng
  getChiTietHopDongById: async (maHDT) => {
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
      FROM hopdongthue hdt
      LEFT JOIN hopdongthue hdtCu ON hdt.MaHDTCu = hdtCu.MaHDT
      INNER JOIN phong p ON hdt.MaPhong = p.MaPhong
      INNER JOIN khutro kt ON p.MaKhu = kt.MaKhu
      INNER JOIN nguoidung chuTro ON kt.MaND = chuTro.MaND
      LEFT JOIN thongtincanhan ttcnChuTro ON chuTro.MaND = ttcnChuTro.MaND
      WHERE hdt.MaHDT = ?
      LIMIT 1
    `;
    const [hdRows] = await db.execute(sqlHopDong, [maHDT]);
    if (!hdRows.length) return null;
    const hopDong = hdRows[0];

    // Ưu tiên tài khoản ngân hàng của người quản lý khu; nếu chưa có thì fallback về tài khoản Chủ trọ tổng
    const [nganHangRows] = await db.execute(
      `SELECT tt.TenNganHang, tt.STK, tt.ChuTaiKhoan
       FROM thongtinthanhtoan tt
       INNER JOIN nguoidung nd ON tt.MaND = nd.MaND
       WHERE tt.MaND = ? OR nd.Quyen = 'ChuTro'
       ORDER BY (tt.MaND = ?) DESC, (nd.MaND = 1) DESC, tt.MaTT ASC
       LIMIT 1`,
      [hopDong.MaChuTro, hopDong.MaChuTro]
    );
    hopDong.ThongTinThanhToan = nganHangRows[0] || null;

    // Gọi sang ChiTietHopDongModel để lấy DanhSachThanhVien và ThanhVienCungPhong
    const [danhSachThanhVien, thanhVienCungPhong] = await Promise.all([
      ChiTietHopDongModel.getThanhVienByMaHDT(maHDT),
      ChiTietHopDongModel.getThanhVienCungPhong(hopDong.MaPhong),
    ]);
    hopDong.DanhSachThanhVien = danhSachThanhVien;
    hopDong.ThanhVienCungPhong = thanhVienCungPhong;

    const [tienIchRows] = await db.execute(
      `SELECT ti.MaTI, ti.TenTI, ti.MoTa
       FROM chitiettienich ctti
       INNER JOIN tienich ti ON ctti.MaTI = ti.MaTI
       WHERE ctti.MaPhong = ?`,
      [hopDong.MaPhong]
    );
    hopDong.DanhSachTienIch = tienIchRows;

    // Khớp 100% bảng PhiDichVu mới (MaDV, TenDV, DonGia, DonViTinh, MoTa) + alias tương thích ngược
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
       FROM chitietphidichvu ctpdv
       INNER JOIN phidichvu pdv ON ctpdv.MaDV = pdv.MaDV
       WHERE ctpdv.MaHDT = ?
       ORDER BY pdv.MaDV ASC`,
      [maHDT]
    );
    hopDong.DanhSachPhiDichVu = phiDichVuRows;

    const [giaDienNuocRows] = await db.execute(
      `SELECT MaGia, GiaDien, GiaNuoc, DATE_FORMAT(NgayApDung, '%Y-%m-%d') AS NgayApDung
       FROM giadiennuoc 
       ORDER BY NgayApDung DESC, MaGia DESC LIMIT 1`
    );
    hopDong.GiaDienNuoc = giaDienNuocRows[0] || { GiaDien: 3500, GiaNuoc: 15000 };

    const [chiSoDauRows] = await db.execute(
      `SELECT MaCS, SoDienCu, SoDienMoi, SoNuocCu, SoNuocMoi,
              DATE_FORMAT(NgayGhi, '%Y-%m-%d') AS NgayGhi
       FROM chisodiennuoc
       WHERE MaPhong = ?
       ORDER BY ABS(DATEDIFF(NgayGhi, ?)) ASC, MaCS DESC
       LIMIT 1`,
      [hopDong.MaPhong, hopDong.NgayBD]
    );
    hopDong.ChiSoBanGiao = chiSoDauRows[0] || {
      SoDienCu: 0,
      SoDienMoi: 0,
      SoNuocCu: 0,
      SoNuocMoi: 0,
      NgayGhi: hopDong.NgayBD,
    };

    const [hoaDonRows] = await db.execute(
      `SELECT 
         hd.*,
         DATE_FORMAT(hd.NgayTinh, '%Y-%m-%d') AS NgayTinh,
         csdn.SoDienCu, csdn.SoDienMoi, csdn.SoNuocCu, csdn.SoNuocMoi,
         DATE_FORMAT(csdn.NgayGhi, '%Y-%m-%d') AS NgayGhi,
         gdn.GiaDien, gdn.GiaNuoc
       FROM hoadon hd
       INNER JOIN chisodiennuoc csdn ON hd.MaCS = csdn.MaCS
       INNER JOIN giadiennuoc gdn ON hd.MaGia = gdn.MaGia
       WHERE hd.MaPhong = ?
       ORDER BY hd.NgayTinh DESC, hd.MaHD DESC
       LIMIT 1`,
      [hopDong.MaPhong]
    );
    hopDong.HoaDonMoiNhat = hoaDonRows[0] || null;

    return hopDong;
  },

  // 3. Lấy dữ liệu khởi tạo cho Trang Tạo/Sửa hợp đồng (Lọc phòng & HĐ cũ theo quyền)
  getDuLieuTaoMoi: async (maND = null, quyen = '') => {
    let sqlPhong = `
      SELECT 
        p.MaPhong, p.MaKhu, p.TenPhong, p.DienTich, p.Gia, p.TrangThai,
        kt.TenKhu, kt.DiaChi,
        COALESCE(
          (
            SELECT csdn.SoDienMoi
            FROM chisodiennuoc csdn
            WHERE csdn.MaPhong = p.MaPhong
            ORDER BY csdn.NgayGhi DESC, csdn.MaCS DESC
            LIMIT 1
          ),
          0
        ) AS ChiSoDienGanNhat,
        COALESCE(
          (
            SELECT csdn.SoNuocMoi
            FROM chisodiennuoc csdn
            WHERE csdn.MaPhong = p.MaPhong
            ORDER BY csdn.NgayGhi DESC, csdn.MaCS DESC
            LIMIT 1
          ),
          0
        ) AS ChiSoNuocGanNhat
      FROM phong p
      INNER JOIN khutro kt ON p.MaKhu = kt.MaKhu
    `;
    const paramsPhong = [];
    if (quyen && quyen !== 'ChuTro') {
      sqlPhong += ` WHERE kt.MaND = ?`;
      paramsPhong.push(maND);
    }
    sqlPhong += ` ORDER BY kt.MaKhu ASC, p.TenPhong ASC`;
    const [danhSachPhong] = await db.execute(sqlPhong, paramsPhong);

    const [danhSachKhachThue] = await db.execute(`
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
      FROM nguoidung nd
      LEFT JOIN thongtincanhan ttcn ON nd.MaND = ttcn.MaND
      WHERE nd.Quyen = 'KhachThue'
      ORDER BY ttcn.HoTen ASC, nd.MaND DESC
    `);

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
      FROM phidichvu
      ORDER BY MaDV ASC
    `);

    const [giaDienNuoc] = await db.execute(`
      SELECT MaGia, GiaDien, GiaNuoc, DATE_FORMAT(NgayApDung, '%Y-%m-%d') AS NgayApDung
      FROM giadiennuoc
      ORDER BY NgayApDung DESC, MaGia DESC LIMIT 1
    `);

    let sqlHopDongCu = `
      SELECT 
        hdt.MaHDT, hdt.MaPhong, p.TenPhong,
        DATE_FORMAT(hdt.NgayBD, '%Y-%m-%d') AS NgayBD,
        DATE_FORMAT(hdt.NgayKT, '%Y-%m-%d') AS NgayKT,
        hdt.TrangThai
      FROM hopdongthue hdt
      INNER JOIN phong p ON hdt.MaPhong = p.MaPhong
      INNER JOIN khutro kt ON p.MaKhu = kt.MaKhu
    `;
    const paramsHopDongCu = [];
    if (quyen && quyen !== 'ChuTro') {
      sqlHopDongCu += ` WHERE kt.MaND = ?`;
      paramsHopDongCu.push(maND);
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

  // 4. Tạo hợp đồng mới (Hỗ trợ cả 2 chế độ: "DaiDienChung" và "TachHopDongRieng")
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
    } = payload;

    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      // Kiểm tra trạng thái phòng trước khi lập hợp đồng
      const [phongRows] = await conn.execute(
        `SELECT MaPhong, TenPhong, TrangThai FROM phong WHERE MaPhong = ? LIMIT 1`,
        [Number(MaPhong)]
      );
      if (!phongRows.length) {
        throw new Error('Không tìm thấy phòng trọ đã chọn!');
      }
      if (phongRows[0].TrangThai === 'BaoTri') {
        throw new Error(
          `Phòng ${phongRows[0].TenPhong} đang ở trạng thái Bảo trì, không thể lập hợp đồng mới!`
        );
      }

      // Lọc danh sách thành viên duy nhất thông qua ChiTietHopDongModel
      const danhSachTVDuyNhat =
        ChiTietHopDongModel.filterUniqueMembers(DanhSachThanhVien);

      const nguonDichVu = Array.isArray(DanhSachDichVu)
        ? DanhSachDichVu
        : DanhSachMaPDV;
      const mapDichVu = chuanHoaMapDichVu(nguonDichVu);

      const danhSachMaHDTTaoMoi = [];

      if (KieuHopDong === 'TachHopDongRieng') {
        for (const tv of danhSachTVDuyNhat) {
          const [resHD] = await conn.execute(
            `INSERT INTO hopdongthue (MaPhong, MaHDTCu, NgayBD, NgayKT, NgayKy, TienCoc, TrangThai)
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

          await ChiTietHopDongModel.create(
            {
              MaND: Number(tv.MaND),
              MaHDT: maHDTMoi,
              NgayVao: tv.NgayVao || NgayBD,
              NgayDi: tv.NgayDi || null,
              VaiTro: 'DaiDien',
              TamTru: tv.TamTru || 'ChuaDangKy',
            },
            conn
          );

          for (const [maDV, soLuong] of mapDichVu.entries()) {
            await conn.execute(
              `INSERT INTO chitietphidichvu (MaHDT, MaDV, SoLuong) VALUES (?, ?, ?)`,
              [maHDTMoi, maDV, soLuong]
            );
          }
        }
      } else {
        const [resHD] = await conn.execute(
          `INSERT INTO hopdongthue (MaPhong, MaHDTCu, NgayBD, NgayKT, NgayKy, TienCoc, TrangThai)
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
          danhSachTVDuyNhat,
          NgayBD,
          conn
        );

        for (const [maDV, soLuong] of mapDichVu.entries()) {
          await conn.execute(
            `INSERT INTO chitietphidichvu (MaHDT, MaDV, SoLuong) VALUES (?, ?, ?)`,
            [maHDTMoi, maDV, soLuong]
          );
        }
      }

      // Lưu chỉ số điện nước bàn giao đầu kỳ (nếu có nhập từ form)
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
        await conn.execute(
          `INSERT INTO chisodiennuoc (MaPhong, SoDienCu, SoDienMoi, SoNuocCu, SoNuocMoi, NgayGhi)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [Number(MaPhong), dienDau, dienDau, nuocDau, nuocDau, NgayBD]
        );
      }

      if (TrangThai === 'ConHieuLuc') {
        await conn.execute(
          `UPDATE phong SET TrangThai = 'DangThue' WHERE MaPhong = ?`,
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

    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      const [oldRows] = await conn.execute(
        `SELECT MaPhong FROM hopdongthue WHERE MaHDT = ?`,
        [Number(maHDT)]
      );
      if (!oldRows.length) throw new Error('Không tìm thấy hợp đồng cần sửa');
      const maPhongCu = Number(oldRows[0].MaPhong);

      await conn.execute(
        `UPDATE hopdongthue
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

      // Thay thế danh sách thành viên trong chitiethopdongthue (giữ đủ NgayVao, NgayDi, TamTru)
      await ChiTietHopDongModel.replaceByMaHDT(
        Number(maHDT),
        DanhSachThanhVien,
        NgayBD,
        conn
      );

      const [oldPdvRows] = await conn.execute(
        `SELECT MaDV, SoLuong FROM chitietphidichvu WHERE MaHDT = ?`,
        [Number(maHDT)]
      );
      const mapSoLuongCu = new Map(
        oldPdvRows.map((r) => [Number(r.MaDV), Number(r.SoLuong) || 1])
      );

      const nguonDichVu = Array.isArray(DanhSachDichVu)
        ? DanhSachDichVu
        : DanhSachMaPDV;
      const mapDichVuMoi = chuanHoaMapDichVu(nguonDichVu, mapSoLuongCu);

      await conn.execute(`DELETE FROM chitietphidichvu WHERE MaHDT = ?`, [
        Number(maHDT),
      ]);
      for (const [maDV, soLuong] of mapDichVuMoi.entries()) {
        await conn.execute(
          `INSERT INTO chitietphidichvu (MaHDT, MaDV, SoLuong) VALUES (?, ?, ?)`,
          [Number(maHDT), maDV, soLuong]
        );
      }

      for (const idPhong of new Set([maPhongCu, Number(MaPhong)])) {
        await dongBoTrangThaiPhong(conn, idPhong);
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

  // 6. Xóa hợp đồng
  deleteHopDong: async (maHDT) => {
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      const [rows] = await conn.execute(
        `SELECT MaPhong FROM hopdongthue WHERE MaHDT = ?`,
        [Number(maHDT)]
      );
      if (!rows.length) return false;
      const maPhong = Number(rows[0].MaPhong);

      await conn.execute(`DELETE FROM chitietphidichvu WHERE MaHDT = ?`, [
        Number(maHDT),
      ]);

      await ChiTietHopDongModel.deleteByMaHDT(Number(maHDT), conn);

      const [delRes] = await conn.execute(
        `DELETE FROM hopdongthue WHERE MaHDT = ?`,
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
      `SELECT ct.MaHDT, ct.MaND, ct.VaiTro, ct.NgayVao, ct.NgayDi, ct.TamTru,
              hdt.TrangThai AS TrangThaiHopDong, hdt.MaPhong,
              p.TenPhong, kt.MaKhu, kt.TenKhu, kt.MaND AS MaQuanLyKhu
       FROM chitiethopdongthue ct
       INNER JOIN hopdongthue hdt ON ct.MaHDT = hdt.MaHDT
       INNER JOIN phong p ON hdt.MaPhong = p.MaPhong
       INNER JOIN khutro kt ON p.MaKhu = kt.MaKhu
       WHERE ct.MaHDT = ? AND ct.MaND = ?
       LIMIT 1`,
      [Number(maHDT), Number(maND)]
    );
    return rows[0] || null;
  },

  // 8. Lấy danh sách hợp đồng CỦA RIÊNG khách thuê đang đăng nhập
  getDanhSachHopDongCuaToi: async (maND, { trangThai = '', tuKhoa = '' } = {}) => {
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
          FROM chitiethopdongthue ct 
          WHERE ct.MaHDT = hdt.MaHDT AND ct.NgayDi IS NULL
        ) AS SoThanhVien,
        EXISTS (
          SELECT 1 FROM thongbao tb
          WHERE tb.NDGui = ?
            AND tb.MaTBGoc IS NULL
            AND tb.TieuDe LIKE CONCAT('%[Yêu cầu hủy HĐ #', hdt.MaHDT, ']%')
        ) AS DaGuiYeuCauHuy
      FROM chitiethopdongthue ctCuaToi
      INNER JOIN hopdongthue hdt ON ctCuaToi.MaHDT = hdt.MaHDT
      INNER JOIN phong p ON hdt.MaPhong = p.MaPhong
      INNER JOIN khutro kt ON p.MaKhu = kt.MaKhu
      INNER JOIN nguoidung quanLy ON kt.MaND = quanLy.MaND
      LEFT JOIN thongtincanhan ttcnQL ON quanLy.MaND = ttcnQL.MaND
      WHERE ctCuaToi.MaND = ?
    `;
    const params = [Number(maND), Number(maND)];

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
      DaGuiYeuCauHuy: Boolean(row.DaGuiYeuCauHuy),
    }));
  },

  // 9. Lấy danh sách Quản lý trực tiếp của Khu trọ + Chủ trọ để nhận thông báo hủy HĐ
  getNguoiNhanYeuCauHuyHopDong: async (maHDT, excludeMaND) => {
    const [khuRows] = await db.execute(
      `SELECT kt.MaND AS MaQuanLy, p.TenPhong, kt.TenKhu
       FROM hopdongthue hdt
       INNER JOIN phong p ON hdt.MaPhong = p.MaPhong
       INNER JOIN khutro kt ON p.MaKhu = kt.MaKhu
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
      `SELECT MaND FROM nguoidung WHERE Quyen = 'ChuTro' AND MaND != ?`,
      [Number(excludeMaND)]
    );
    chuTroRows.forEach((r) => recipientSet.add(Number(r.MaND)));

    const [ltbRows] = await db.execute(
      `SELECT MaLTB FROM loaithongbao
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
       FROM nguoidung nd
       LEFT JOIN thongtincanhan tt ON nd.MaND = tt.MaND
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
      sdtNguoiGui: senderRows[0]?.SDT || '',
    };
  },

  // 10. Kiểm tra chống spam gửi yêu cầu hủy trùng lặp cho cùng 1 hợp đồng
  checkDaGuiYeuCauHuy: async (maHDT, maND) => {
    const [rows] = await db.execute(
      `SELECT MaTB, NgayGui FROM thongbao
       WHERE NDGui = ?
         AND MaTBGoc IS NULL
         AND TieuDe LIKE ?
       ORDER BY NgayGui DESC
       LIMIT 1`,
      [Number(maND), `%[Yêu cầu hủy HĐ #${Number(maHDT)}]%`]
    );
    return rows[0] || null;
  },
};

module.exports = HopDongModel;