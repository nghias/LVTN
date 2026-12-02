// server/src/utils/tamTru.util.js
const { decryptAES } = require('./crypto.util');

const TRANG_THAI_TAM_TRU_CON_HIEU_LUC = ['DaDangKy', 'DaGiaHan'];
const TRANG_THAI_TAM_TRU_DA_HUY = ['DaHuy', 'DaHuyTamTru'];

// Giải mã AES-256 an toàn (nếu dữ liệu cũ chưa mã hóa thì giữ nguyên)
function safeDecrypt(val) {
  if (val === null || val === undefined || val === '') return '';
  try {
    return decryptAES(val) || val;
  } catch {
    return val;
  }
}

// Ngày hiện tại YYYY-MM-DD chuẩn múi giờ Việt Nam (UTC+7)
function getTodayVN() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(new Date());
}

// Kiểm tra chuỗi ngày YYYY-MM-DD có tồn tại thật trên lịch (chặn 2026-02-30)
function isValidDateStr(str) {
  if (typeof str !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(str)) return false;
  const [y, m, d] = str.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

// Thành viên chỉ tính là đã rời đi thực tế khi NgayDi <= hôm nay (giờ VN)
function isMemberMovedOut(ngayDi, todayVN = getTodayVN()) {
  if (!ngayDi) return false;
  return String(ngayDi).slice(0, 10) <= todayVN;
}

// Tính số ngày còn lại theo lịch thuần YYYY-MM-DD (không bị lệch 1 ngày do múi giờ)
function tinhSoNgayConLaiVN(ngayKT, todayVN = getTodayVN()) {
  if (!ngayKT) return null;
  const cleanKT = String(ngayKT).slice(0, 10);
  if (!isValidDateStr(cleanKT) || !isValidDateStr(todayVN)) return null;

  const [y1, m1, d1] = todayVN.split('-').map(Number);
  const [y2, m2, d2] = cleanKT.split('-').map(Number);
  const utcToday = Date.UTC(y1, m1 - 1, d1);
  const utcEnd = Date.UTC(y2, m2 - 1, d2);
  return Math.round((utcEnd - utcToday) / (1000 * 60 * 60 * 24));
}

// Kiểm tra thời hạn tạm trú có vượt quá 24 tháng (2 năm) theo Luật Cư trú 2020 hay không
function vuotQua24Thang(ngayBD, ngayKT) {
  if (!isValidDateStr(ngayBD) || !isValidDateStr(ngayKT)) return false;
  const [y, m, d] = ngayBD.split('-').map(Number);
  // Cộng đúng 24 tháng (xử lý an toàn ngày 29/02 năm nhuận)
  const maxDate = new Date(Date.UTC(y + 2, m - 1, d));
  if (maxDate.getUTCMonth() !== m - 1) {
    maxDate.setUTCDate(0);
  }
  const maxStr = maxDate.toISOString().slice(0, 10);
  return ngayKT > maxStr;
}

function isTamTruConHieuLuc(tamTru) {
  return TRANG_THAI_TAM_TRU_CON_HIEU_LUC.includes(tamTru);
}

function isTamTruDaHuy(tamTru) {
  return TRANG_THAI_TAM_TRU_DA_HUY.includes(tamTru);
}

// Chỉ bật "Cần hủy tạm trú" khi thỏa ĐỒNG THỜI 4 điều kiện:
// 1. Đang có tạm trú hợp lệ (DaDangKy / DaGiaHan)
// 2. Chưa nối tiếp sang hợp đồng mới tại cùng phòng (!MaHDTKeTiep)
// 3. Hợp đồng đã kết thúc/quá hạn HOẶC khách đã chuyển đi thực tế (NgayDi <= todayVN)
// 4. Thời hạn tạm trú vẫn còn hiệu lực (NgayKTTamTru IS NULL hoặc NgayKTTamTru >= todayVN)
function checkCanHuyTamTru(row, todayVN = getTodayVN()) {
  if (!row || !isTamTruConHieuLuc(row.TamTru)) return false;
  if (row.MaHDTKeTiep) return false;

  const hopDongDaKetThuc = ['HetHan', 'DaHuy'].includes(row.TrangThaiHopDong);
  const hopDongQuaHan = Boolean(
    row.NgayKTHopDong && String(row.NgayKTHopDong).slice(0, 10) < todayVN
  );
  const daChuyenDi = isMemberMovedOut(row.NgayDi, todayVN);

  if (!hopDongDaKetThuc && !hopDongQuaHan && !daChuyenDi) return false;

  // Tạm trú đã quá NgayKTTamTru thì đã tự chấm dứt hiệu lực pháp lý -> không bắt hủy nữa
  if (row.NgayKTTamTru && String(row.NgayKTTamTru).slice(0, 10) < todayVN) {
    return false;
  }

  return true;
}

// Tính đầy đủ các cờ trạng thái phục vụ cả Backend và Frontend
function computeTamTruDerived(row, todayVN = getTodayVN()) {
  const soNgayConLai = tinhSoNgayConLaiVN(row.NgayKTTamTru, todayVN);
  const daChuyenTiep = Boolean(row.MaHDTKeTiep);
  const daChuyenDi = isMemberMovedOut(row.NgayDi, todayVN);
  const hopDongDangHieuLuc =
    row.TrangThaiHopDong === 'ConHieuLuc' &&
    (!row.NgayKTHopDong || String(row.NgayKTHopDong).slice(0, 10) >= todayVN) &&
    !daChuyenDi;

  const dangCoTamTru = isTamTruConHieuLuc(row.TamTru);
  const daHuy = isTamTruDaHuy(row.TamTru);
  const daHetHanTamTru =
    dangCoTamTru && soNgayConLai !== null && soNgayConLai < 0;
  const sapHetHanTamTru =
    hopDongDangHieuLuc &&
    dangCoTamTru &&
    !daChuyenTiep &&
    soNgayConLai !== null &&
    soNgayConLai >= 0 &&
    soNgayConLai <= 30;
  const canHuyTamTru = checkCanHuyTamTru(row, todayVN);
  const canCapNhatChuHo = Boolean(
    hopDongDangHieuLuc && row.DaDoiDaiDien && row.TamTru === 'ChuaDangKy'
  );
  const canGiaHanTamTru = Boolean(
    hopDongDangHieuLuc &&
      !daChuyenTiep &&
      (daHetHanTamTru || sapHetHanTamTru || row.TamTru === 'HetHan')
  );

  let trangThaiHienThi = row.TamTru || 'ChuaDangKy';
  if (daChuyenTiep) {
    trangThaiHienThi = 'DaChuyenTiep';
  } else if (daHuy) {
    trangThaiHienThi = 'DaHuy';
  } else if (canHuyTamTru) {
    trangThaiHienThi = 'CanHuy';
  } else if (daHetHanTamTru || row.TamTru === 'HetHan') {
    trangThaiHienThi = 'HetHan';
  } else if (sapHetHanTamTru) {
    trangThaiHienThi = 'SapHetHan';
  } else if (canCapNhatChuHo) {
    trangThaiHienThi = 'CanCapNhat';
  }

  return {
    DaChuyenTiep: daChuyenTiep,
    CanHuyTamTru: canHuyTamTru,
    DaHetHanTamTru: daHetHanTamTru,
    SapHetHanTamTru: sapHetHanTamTru,
    CanGiaHanTamTru: canGiaHanTamTru,
    CanCapNhatChuHo: canCapNhatChuHo,
    HopDongDangHieuLuc: hopDongDangHieuLuc,
    SoNgayConLai: soNgayConLai,
    TrangThaiHienThi: trangThaiHienThi,
  };
}

module.exports = {
  TRANG_THAI_TAM_TRU_CON_HIEU_LUC,
  TRANG_THAI_TAM_TRU_DA_HUY,
  safeDecrypt,
  getTodayVN,
  isValidDateStr,
  isMemberMovedOut,
  tinhSoNgayConLaiVN,
  vuotQua24Thang,
  isTamTruConHieuLuc,
  isTamTruDaHuy,
  checkCanHuyTamTru,
  computeTamTruDerived,
};