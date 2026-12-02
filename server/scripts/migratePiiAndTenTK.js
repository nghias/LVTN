require('dotenv').config();
const db = require('../src/database/db');
const {
  TEN_TK_DOMAIN,
  isAesEncrypted,
  encryptAES,
  decryptAES,
  normalizePiiValue,
  hashPII,
  generateRandomTenTK,
} = require('../src/utils/crypto.util');

const YEAR_PREFIX = '26'; // 2 số cuối năm 2026

// Ánh xạ cố định cho 4 tài khoản Chủ trọ & Quản lý (dải dự phòng 0000 - 0004)
const RESERVED_ADMIN_TENTK = {
  1: `xt${YEAR_PREFIX}0000${TEN_TK_DOMAIN}`, // ChuTro - Nguyễn Thị Quỳnh Dư
  2: `xt${YEAR_PREFIX}0001${TEN_TK_DOMAIN}`, // QuanLy - Trần Tuấn Nghĩa
  3: `xt${YEAR_PREFIX}0002${TEN_TK_DOMAIN}`, // QuanLy - Phạm Văn Nhật Nguyên
  4: `xt${YEAR_PREFIX}0003${TEN_TK_DOMAIN}`, // QuanLy - Lê Hoàng Nam
};

async function migrate() {
  const connection = await db.getConnection();

  try {
    await connection.beginTransaction();

    const [rows] = await connection.execute(`
      SELECT
        nd.MaND, nd.TenTK, nd.Quyen,
        tt.MaTT, tt.HoTen, tt.CCCD, tt.SDT, tt.Email, tt.NoiCap, tt.DiaChi
      FROM NguoiDung nd
      LEFT JOIN ThongTinCaNhan tt ON nd.MaND = tt.MaND
      ORDER BY nd.MaND ASC
    `);

    const usedTenTKs = new Set(Object.values(RESERVED_ADMIN_TENTK));
    // Giữ lại các TenTK đã đúng định dạng mới nếu script được chạy lại
    for (const row of rows) {
      if (row.TenTK && /^xt\d{6,}@thexomtro\.com\.vn$/i.test(row.TenTK)) {
        usedTenTKs.add(row.TenTK.toLowerCase());
      }
    }

    const summary = [];

    for (const row of rows) {
      // 1. Lấy bản rõ hiện tại (an toàn kể cả khi chạy lại nhiều lần)
      const plainCCCD = row.CCCD && isAesEncrypted(row.CCCD) ? decryptAES(row.CCCD) : row.CCCD;
      const plainSDT = row.SDT && isAesEncrypted(row.SDT) ? decryptAES(row.SDT) : row.SDT;
      const plainNoiCap = row.NoiCap && isAesEncrypted(row.NoiCap) ? decryptAES(row.NoiCap) : row.NoiCap;
      const plainDiaChi = row.DiaChi && isAesEncrypted(row.DiaChi) ? decryptAES(row.DiaChi) : row.DiaChi;

      let plainEmail = row.Email && isAesEncrypted(row.Email) ? decryptAES(row.Email) : row.Email;
      // Nếu Email trong ThongTinCaNhan bị trống, cứu từ TenTK cũ (nếu TenTK cũ là email cá nhân)
      if (!plainEmail && row.TenTK && !row.TenTK.toLowerCase().endsWith(TEN_TK_DOMAIN)) {
        plainEmail = row.TenTK.trim().toLowerCase();
      }

      // 2. Xác định TenTK mới
      let newTenTK = row.TenTK;
      if (RESERVED_ADMIN_TENTK[row.MaND]) {
        newTenTK = RESERVED_ADMIN_TENTK[row.MaND];
      } else if (!newTenTK || !/^xt\d{6,}@thexomtro\.com\.vn$/i.test(newTenTK)) {
        let candidate = '';
        do {
          candidate = generateRandomTenTK(YEAR_PREFIX, 4);
        } while (usedTenTKs.has(candidate));
        newTenTK = candidate;
      }
      usedTenTKs.add(newTenTK);

      // 3. Cập nhật NguoiDung.TenTK
      if (newTenTK !== row.TenTK) {
        await connection.execute(
          'UPDATE NguoiDung SET TenTK = ? WHERE MaND = ?',
          [newTenTK, row.MaND]
        );
      }

      // 4. Mã hóa 5 cột nhạy cảm + sinh 3 cột Blind Index trong ThongTinCaNhan
      if (row.MaTT) {
        const cleanCCCD = normalizePiiValue(plainCCCD, 'cccd') || null;
        const cleanSDT = normalizePiiValue(plainSDT, 'sdt') || null;
        const cleanEmail = normalizePiiValue(plainEmail, 'email') || null;

        await connection.execute(
          `UPDATE ThongTinCaNhan
           SET CCCD = ?, CCCDHash = ?,
               SDT = ?, SDTHash = ?,
               Email = ?, EmailHash = ?,
               NoiCap = ?, DiaChi = ?
           WHERE MaTT = ?`,
          [
            cleanCCCD ? encryptAES(cleanCCCD) : null,
            hashPII(cleanCCCD, 'cccd'),
            cleanSDT ? encryptAES(cleanSDT) : null,
            hashPII(cleanSDT, 'sdt'),
            cleanEmail ? encryptAES(cleanEmail) : null,
            hashPII(cleanEmail, 'email'),
            plainNoiCap ? encryptAES(plainNoiCap.trim()) : null,
            plainDiaChi ? encryptAES(plainDiaChi.trim()) : null,
            row.MaTT,
          ]
        );
      }

      summary.push({
        MaND: row.MaND,
        Quyen: row.Quyen,
        HoTen: row.HoTen || '(Chưa có hồ sơ)',
        TenTK: newTenTK,
        EmailGoc: plainEmail || '',
      });
    }

    await connection.commit();
    console.table(summary);
    console.log(`Hoàn tất cập nhật ${summary.length} tài khoản và mã hóa ThongTinCaNhan!`);
  } catch (error) {
    await connection.rollback();
    console.error('Lỗi migrate (đã rollback toàn bộ, DB không bị thay đổi):', error);
    process.exitCode = 1;
  } finally {
    connection.release();
    process.exit();
  }
}

migrate();