// server/src/services/hopDong.service.js
const db = require('../database/db');
const HopDongModel = require('../app/models/hopDong.model');
const ChiTietHopDongModel = require('../app/models/chiTietHopDong.model');
const ChiTietPhiDichVuModel = require('../app/models/chiTietPhiDichVu.model');
const TamTruModel = require('../app/models/tamTru.model');
const GiaDienNuocModel = require('../app/models/giaDienNuoc.model');
const {
  getTodayVN,
  HOP_DONG_STATUS_LABELS,
  TAM_TRU_STATUS_LABELS,
} = require('../utils/tamTru.util');

const VALID_TRANG_THAI_HD = [
  'ChoHieuLuc',
  'ConHieuLuc',
  'HetHan',
  'DaThanhLy',
  'DaChuyenPhong',
  'DaHuy',
];
const CLOSED_TRANG_THAI_HD = ['HetHan', 'DaThanhLy', 'DaChuyenPhong', 'DaHuy'];
const VALID_LOAI_LIEN_KET = ['KhoiTao', 'GiaHan', 'DoiDaiDien', 'ChuyenPhong'];

function createBusinessError(message, statusCode = 400, extra = {}) {
  const err = new Error(message);
  err.statusCode = statusCode;
  Object.assign(err, extra);
  return err;
}

function getHopDongStatusLabel(status) {
  return HOP_DONG_STATUS_LABELS[status] || status;
}

// Đảm bảo NgayKetThucThucTe >= NgayBD theo ràng buộc chk_hdt_end_actual của CSDL
function clampNgayKetThuc(ngayKetThuc, ngayBD) {
  if (!ngayKetThuc) return null;
  if (ngayBD && String(ngayKetThuc) < String(ngayBD)) {
    return ngayBD;
  }
  return ngayKetThuc;
}

// Helper dùng chung: kiểm tra & tính toán phân bổ tiền cọc cũ khi Gia hạn / Đổi đại diện / Chuyển phòng
function tinhPhanBoCocNoiChuoi({
  tienCocCu,
  TienCoc = null,
  TienCocChuyenTiep = null,
  SoTienHoanCoc = 0,
  SoTienKhauTruCoc = 0,
  defaultTienCocMoi = null,
}) {
  const cocCu = Math.max(0, Number(tienCocCu) || 0);
  const hoanCoc = Math.max(0, Number(SoTienHoanCoc) || 0);
  const khauTruCoc = Math.max(0, Number(SoTienKhauTruCoc) || 0);
  const cocChuyenTiep =
    TienCocChuyenTiep !== null && TienCocChuyenTiep !== undefined
      ? Math.max(0, Number(TienCocChuyenTiep) || 0)
      : Math.max(0, cocCu - hoanCoc - khauTruCoc);
  const cocMoi =
    TienCoc !== null && TienCoc !== undefined
      ? Math.max(0, Number(TienCoc) || 0)
      : Math.max(cocChuyenTiep, Number(defaultTienCocMoi ?? cocCu));

  if (cocChuyenTiep + hoanCoc + khauTruCoc > cocCu) {
    throw createBusinessError(
      'Tổng (Cọc chuyển tiếp + Hoàn cọc + Khấu trừ cọc) vượt quá tiền cọc của hợp đồng cũ.',
      400
    );
  }
  if (cocChuyenTiep > cocMoi) {
    throw createBusinessError(
      'Tiền cọc chuyển tiếp không được lớn hơn tiền cọc hợp đồng mới.',
      400
    );
  }

  return {
    hoanCoc,
    khauTruCoc,
    cocChuyenTiep,
    cocMoi,
    cocThuThem: Math.max(0, cocMoi - cocChuyenTiep),
  };
}

// Đồng bộ trạng thái phòng an toàn (không ghi đè BaoTri hoặc phòng đang giữ cọc DaDatCoc)
async function dongBoTrangThaiPhong(conn, maPhong) {
  const phong = await HopDongModel.getPhongTrangThai(maPhong, conn);
  if (!phong || phong.TrangThai === 'BaoTri') return;

  const activeCount = await HopDongModel.countActiveByPhong(maPhong, conn);
  if (activeCount > 0) {
    await HopDongModel.updatePhongTrangThai(maPhong, 'DangThue', conn);
    return;
  }

  let trangThaiMoi = 'Trong';
  try {
    const datCocCount = await HopDongModel.countActiveDatCocByPhong(maPhong, conn);
    if (datCocCount > 0) trangThaiMoi = 'DaDatCoc';
  } catch {
    trangThaiMoi = 'Trong';
  }
  await HopDongModel.updatePhongTrangThai(maPhong, trangThaiMoi, conn);
}

// Thu hồi thẻ RFID nếu khách không còn HĐ ConHieuLuc nào khác tại cùng cơ sở
async function thuHoiTheRfidNeuKhongConO(
  conn,
  { maNDList = [], maKhu, excludeMaHDT = null, lyDo = 'Thu hồi tự động khi kết thúc cư trú' }
) {
  const uniqueIds = [...new Set(maNDList.map(Number).filter((id) => id > 0))];
  if (!uniqueIds.length || !maKhu) return 0;

  let revokedCount = 0;
  for (const maND of uniqueIds) {
    const stillStaying = await HopDongModel.hasOtherActiveContractInKhu(
      { maND, maKhu, excludeMaHDT },
      conn
    );
    if (stillStaying) continue;
    revokedCount += await HopDongModel.revokeActiveCardsInKhu(
      { maND, maKhu, lyDo },
      conn
    );
  }
  return revokedCount;
}

// Kiểm tra tài khoản khách thuê hợp lệ & đang HoatDong (không lộ MaND trong thông báo lỗi)
async function kiemTraDanhSachKhachThue(
  conn,
  danhSachTV = [],
  { allowInactiveIds = new Set() } = {}
) {
  const ids = [
    ...new Set(danhSachTV.map((tv) => Number(tv.MaND)).filter((id) => id > 0)),
  ];
  if (ids.length === 0) {
    throw createBusinessError('Hợp đồng phải có ít nhất 1 khách thuê hợp lệ.', 400);
  }
  const rows = await HopDongModel.getNguoiDungByIds(ids, conn);
  if (rows.length !== ids.length) {
    throw createBusinessError(
      'Có tài khoản khách thuê không tồn tại trong hệ thống.',
      400
    );
  }
  for (const r of rows) {
    const displayName = r.HoTen || r.TenTK || 'được chọn';
    if (r.Quyen !== 'KhachThue') {
      throw createBusinessError(
        `Tài khoản "${displayName}" không thuộc vai trò Khách thuê, không thể thêm vào hợp đồng.`,
        400
      );
    }
    if (!allowInactiveIds.has(Number(r.MaND)) && r.TrangThai !== 'HoatDong') {
      throw createBusinessError(
        `Tài khoản khách thuê "${displayName}" đang bị khóa hoặc ngừng hoạt động.`,
        400
      );
    }
  }
}

// Kiểm tra sức chứa Phong.SoNguoiToiDa
function kiemTraSucChuaPhong(phong, danhSachTV = [], todayVN = getTodayVN()) {
  const soNguoiToiDa = Math.max(1, Number(phong?.SoNguoiToiDa || 1));
  const soNguoiDangO = danhSachTV.filter(
    (tv) => !tv.NgayDi || String(tv.NgayDi) > todayVN
  ).length;

  if (soNguoiDangO === 0) {
    throw createBusinessError(
      'Hợp đồng còn hiệu lực phải có ít nhất 1 thành viên đang cư trú.',
      400
    );
  }
  if (soNguoiDangO > soNguoiToiDa) {
    throw createBusinessError(
      `Phòng ${phong.TenPhong} chỉ cho phép tối đa ${soNguoiToiDa} người ở (hiện đang chọn ${soNguoiDangO} người).`,
      400
    );
  }
  return soNguoiDangO;
}

// Kiểm tra chuỗi MaHDTCu (tồn tại, cùng phòng nếu không chuyển phòng, không rẽ nhánh, không vòng lặp)
async function kiemTraHopDongCu(
  conn,
  { maHDTCu, expectedMaPhong = null, allowDifferentRoom = false, currentMaHDT = null }
) {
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

  const hdCu = await HopDongModel.getById(idCu, conn, { forUpdate: true });
  if (!hdCu) {
    throw createBusinessError(`Không tìm thấy hợp đồng kỳ trước #${idCu}.`, 404);
  }

  if (
    !allowDifferentRoom &&
    expectedMaPhong !== null &&
    Number(hdCu.MaPhong) !== Number(expectedMaPhong)
  ) {
    throw createBusinessError(
      `Hợp đồng kỳ trước #${idCu} không thuộc cùng phòng (chỉ được khác phòng khi Chuyển phòng).`,
      400
    );
  }

  const child = await HopDongModel.findChildContract(idCu, currentMaHDT, conn);
  if (child) {
    throw createBusinessError(
      `Hợp đồng #${idCu} đã được nối tiếp bởi hợp đồng #${child.MaHDT}.`,
      409
    );
  }

  // Chặn tham chiếu vòng gián tiếp (A -> B -> ... -> A) trên TiDB
  let cursor = hdCu.MaHDTCu ? Number(hdCu.MaHDTCu) : null;
  const visited = new Set(currentMaHDT ? [Number(currentMaHDT), idCu] : [idCu]);
  while (cursor) {
    if (visited.has(cursor)) {
      throw createBusinessError(
        'Phát hiện tham chiếu vòng trong chuỗi hợp đồng kỳ trước!',
        400
      );
    }
    visited.add(cursor);
    cursor = await HopDongModel.getParentMaHDTCu(cursor, conn);
  }

  return hdCu;
}

// Chặn 2 HĐ ConHieuLuc trên cùng 1 phòng & chặn chồng lấn thời gian với ChoHieuLuc
async function kiemTraChongLanPhong(
  conn,
  { maPhong, ngayBD, ngayKT, trangThai = 'ConHieuLuc', excludeIds = [] }
) {
  if (trangThai === 'ConHieuLuc') {
    const active = await HopDongModel.findActiveByPhong(maPhong, excludeIds, conn);
    if (active) {
      throw createBusinessError(
        `Phòng đang có hợp đồng còn hiệu lực #${active.MaHDT} (${active.NgayBD} đến ${active.NgayKT}). Mỗi phòng chỉ có tối đa 1 hợp đồng đang hiệu lực!`,
        409
      );
    }
  }

  const conflict = await HopDongModel.findOverlappingByPhong(
    { maPhong, ngayBD, ngayKT, excludeIds },
    conn
  );
  if (conflict) {
    throw createBusinessError(
      `Thời gian thuê (${ngayBD} → ${ngayKT}) bị chồng lấn với hợp đồng #${conflict.MaHDT} (${getHopDongStatusLabel(
        conflict.TrangThai
      )}: ${conflict.NgayBD} → ${conflict.NgayKT})!`,
      409
    );
  }
}

// Ghi chỉ số bàn giao hoặc chốt trả phòng (chuẩn LoaiChiSo V2)
async function ghiChiSoHopDong(
  conn,
  {
    maPhong,
    soDien,
    soNuoc,
    ngayGhi,
    loaiChiSo = 'BanGiao',
    choPhepGhiDeChiSo = false,
    ghiChu = null,
  }
) {
  const coDien =
    soDien !== null && soDien !== undefined && String(soDien).trim() !== '';
  const coNuoc =
    soNuoc !== null && soNuoc !== undefined && String(soNuoc).trim() !== '';
  if (!coDien && !coNuoc) return null;

  const dienVal = Math.max(0, Number(soDien) || 0);
  const nuocVal = Math.max(0, Number(soNuoc) || 0);
  const lastCS = await HopDongModel.getLatestChiSoByPhong(maPhong, conn);

  if (!choPhepGhiDeChiSo && lastCS) {
    if (coDien && dienVal < Number(lastCS.SoDienMoi || 0)) {
      throw createBusinessError(
        `Chỉ số điện (${dienVal}) nhỏ hơn chỉ số gần nhất của phòng (${lastCS.SoDienMoi}).`,
        400
      );
    }
    if (coNuoc && nuocVal < Number(lastCS.SoNuocMoi || 0)) {
      throw createBusinessError(
        `Chỉ số nước (${nuocVal}) nhỏ hơn chỉ số gần nhất của phòng (${lastCS.SoNuocMoi}).`,
        400
      );
    }
  }

  const dienCu =
    loaiChiSo === 'ChotTraPhong' && lastCS
      ? Math.min(dienVal, Number(lastCS.SoDienMoi || 0))
      : dienVal;
  const nuocCu =
    loaiChiSo === 'ChotTraPhong' && lastCS
      ? Math.min(nuocVal, Number(lastCS.SoNuocMoi || 0))
      : nuocVal;

  await HopDongModel.upsertChiSoDienNuoc(
    {
      maPhong,
      loaiChiSo,
      soDienCu: dienCu,
      soDienMoi: dienVal,
      soNuocCu: nuocCu,
      soNuocMoi: nuocVal,
      ngayGhi,
      ghiChu: ghiChu ? String(ghiChu).trim().slice(0, 255) : null,
    },
    conn
  );
  return true;
}

async function resolveMaGiaLucKy(maKhu, ngayKy, explicitMaGia = null) {
  if (explicitMaGia && Number(explicitMaGia) > 0) return Number(explicitMaGia);
  const gia = await GiaDienNuocModel.getApplicablePriceForKhu(maKhu, ngayKy);
  return gia && Number(gia.MaGia) > 0 ? Number(gia.MaGia) : null;
}

// =========================================================================
// PUBLIC SERVICE METHODS
// =========================================================================

const HopDongService = {
  VALID_TRANG_THAI_HD,
  CLOSED_TRANG_THAI_HD,
  VALID_LOAI_LIEN_KET,

  // 1. Tự động đồng bộ HĐ quá hạn (ConHieuLuc -> HetHan) & kích hoạt HĐ đến ngày (ChoHieuLuc -> ConHieuLuc)
  dongBoTrangThaiHopDong: async () => {
    const todayVN = getTodayVN();
    let changed = 0;

    const expiredRows = await HopDongModel.getExpiredActiveContracts(todayVN);
    if (expiredRows.length > 0) {
      const conn = await db.getConnection();
      try {
        await conn.beginTransaction();
        const ids = expiredRows.map((r) => Number(r.MaHDT));
        await HopDongModel.markExpiredByIds(ids, conn);
        for (const maPhong of new Set(expiredRows.map((r) => Number(r.MaPhong)))) {
          await dongBoTrangThaiPhong(conn, maPhong);
        }
        await conn.commit();
        changed += ids.length;
      } catch (error) {
        await conn.rollback();
        console.error('Lỗi dongBoTrangThaiHopDong (HetHan):', error.message);
      } finally {
        conn.release();
      }
    }

    const pendingRows = await HopDongModel.getReadyPendingContracts(todayVN);
    for (const row of pendingRows) {
      const conn = await db.getConnection();
      try {
        await conn.beginTransaction();
        const activated = await HopDongModel.activatePendingIfRoomFree(
          row.MaHDT,
          row.MaPhong,
          conn
        );
        if (activated) {
          await dongBoTrangThaiPhong(conn, row.MaPhong);
          changed += 1;
        }
        await conn.commit();
      } catch (error) {
        await conn.rollback();
        console.error('Lỗi dongBoTrangThaiHopDong (ChoHieuLuc):', error.message);
      } finally {
        conn.release();
      }
    }

    return changed;
  },

  // 2. Tổng hợp chi tiết đầy đủ 1 hợp đồng
  getChiTietHopDongById: async (maHDT) => {
    const todayVN = getTodayVN();
    const hopDong = await HopDongModel.getChiTietBaseById(maHDT);
    if (!hopDong) return null;

    const [
      hopDongKeTiep,
      thongTinThanhToan,
      danhSachThanhVien,
      danhSachTienIch,
      danhSachPhiDichVu,
      giaDienNuoc,
      chiSoBanGiao,
      hoaDonMoiNhat,
      congNo,
    ] = await Promise.all([
      HopDongModel.findChildContract(maHDT),
      HopDongModel.getThongTinNganHangChuTro(hopDong.MaChuTro),
      ChiTietHopDongModel.getThanhVienByMaHDT(maHDT),
      HopDongModel.getTienIchByMaPhong(hopDong.MaPhong),
      ChiTietPhiDichVuModel.getByMaHDT(maHDT),
      hopDong.MaGiaLucKy
        ? GiaDienNuocModel.getById(hopDong.MaGiaLucKy).then(
            (g) => g || GiaDienNuocModel.getApplicablePriceForKhu(hopDong.MaKhu, hopDong.NgayKy)
          )
        : GiaDienNuocModel.getApplicablePriceForKhu(hopDong.MaKhu, hopDong.NgayKy),
      HopDongModel.getChiSoBanGiao(hopDong.MaPhong, hopDong.NgayBD),
      HopDongModel.getHoaDonMoiNhatByMaHDT(maHDT),
      HopDongModel.getCongNoByMaHDT(maHDT),
    ]);

    const thanhVienCungPhong =
      hopDong.TrangThai === 'ConHieuLuc'
        ? await ChiTietHopDongModel.getThanhVienCungPhong(hopDong.MaPhong, todayVN)
        : danhSachThanhVien;

    return {
      ...hopDong,
      HopDongKeTiep: hopDongKeTiep,
      ThongTinThanhToan: thongTinThanhToan,
      DanhSachThanhVien: danhSachThanhVien,
      SoThanhVienDangO: danhSachThanhVien.filter(
        (tv) => !tv.NgayDi || tv.NgayDi > todayVN
      ).length,
      ThanhVienCungPhong: thanhVienCungPhong,
      DanhSachTienIch: danhSachTienIch,
      DanhSachPhiDichVu: danhSachPhiDichVu,
      GiaDienNuoc: giaDienNuoc,
      ChiSoBanGiao: chiSoBanGiao || {
        SoDienCu: 0,
        SoDienMoi: 0,
        SoNuocCu: 0,
        SoNuocMoi: 0,
        NgayGhi: hopDong.NgayBD,
      },
      HoaDonMoiNhat: hoaDonMoiNhat,
      TongCongNo: congNo.tongCongNo,
      SoHoaDonChuaThanhToan: congNo.soHoaDonChuaThanhToan,
    };
  },

  // 3. Tổng hợp dữ liệu khởi tạo màn Tạo / Sửa / Chuyển phòng hợp đồng
  getDuLieuTaoMoi: async (maND = null, quyen = '') => {
    const [
      danhSachPhong,
      danhSachKhachThue,
      danhSachPhiDichVu,
      giaDienNuoc,
      danhSachHopDongCu,
    ] = await Promise.all([
      HopDongModel.getPhongChoTaoMoi(maND, quyen),
      HopDongModel.getKhachThueHoatDong(),
      HopDongModel.getPhiDichVuApDung(maND, quyen),
      GiaDienNuocModel.getCurrentPrice(),
      HopDongModel.getHopDongChuaNoiTiep(maND, quyen),
    ]);

    const maKhuIds = [...new Set(danhSachPhong.map((p) => Number(p.MaKhu)))];
    const giaEntries = await Promise.all(
      maKhuIds.map(async (idKhu) => [
        idKhu,
        await GiaDienNuocModel.getApplicablePriceForKhu(idKhu),
      ])
    );

    return {
      danhSachPhong,
      danhSachKhachThue,
      danhSachPhiDichVu,
      giaDienNuoc,
      giaDienNuocTheoKhu: Object.fromEntries(giaEntries),
      danhSachHopDongCu,
    };
  },

  // 4. Tạo hợp đồng mới (1 Phòng = tối đa 1 HĐ ConHieuLuc, hỗ trợ ChoHieuLuc)
  createHopDong: async (payload) => {
    const {
      MaPhong,
      MaHDTCu = null,
      LoaiLienKet = null,
      GiaPhongThoaThuan = null,
      MaGiaLucKy = null,
      NgayBD,
      NgayKT,
      NgayKy,
      TienCoc = 0,
      TienCocChuyenTiep = 0,
      TrangThai = null,
      DanhSachThanhVien = [],
      DanhSachMaPDV = [],
      DanhSachDichVu = null,
      ChiSoDienBanGiao = null,
      ChiSoNuocBanGiao = null,
      ChoPhepGhiDeChiSo = false,
      MaDP = null,
    } = payload;

    const todayVN = getTodayVN();
    const resolvedTrangThai =
      TrangThai && ['ChoHieuLuc', 'ConHieuLuc'].includes(TrangThai)
        ? TrangThai
        : NgayBD > todayVN
          ? 'ChoHieuLuc'
          : 'ConHieuLuc';

    const resolvedLoaiLienKet = MaHDTCu
      ? VALID_LOAI_LIEN_KET.includes(LoaiLienKet) && LoaiLienKet !== 'KhoiTao'
        ? LoaiLienKet
        : 'GiaHan'
      : 'KhoiTao';

    const tienCocNum = Math.max(0, Number(TienCoc) || 0);
    const tienCocChuyenTiepNum = MaHDTCu
      ? Math.max(0, Number(TienCocChuyenTiep) || 0)
      : 0;

    if (tienCocChuyenTiepNum > tienCocNum) {
      throw createBusinessError(
        'Tiền cọc chuyển tiếp không được lớn hơn Tổng tiền cọc của hợp đồng mới.',
        400
      );
    }

    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      const phongs = await HopDongModel.getPhongsByIds([Number(MaPhong)], conn, {
        forUpdate: true,
      });
      const phong = phongs[0];
      if (!phong) {
        throw createBusinessError('Phòng trọ không tồn tại trong hệ thống!', 404);
      }
      if (phong.TrangThaiKhu !== 'HoatDong') {
        throw createBusinessError(
          'Cơ sở của phòng này đang ngừng hoạt động, không thể lập hợp đồng mới!',
          400
        );
      }
      if (phong.TrangThai === 'BaoTri') {
        throw createBusinessError(
          `Phòng ${phong.TenPhong} đang ở trạng thái Bảo trì, không thể lập hợp đồng mới!`,
          400
        );
      }

      const dsTV = ChiTietHopDongModel.filterUniqueMembers(DanhSachThanhVien);
      await kiemTraDanhSachKhachThue(conn, dsTV);
      const soNguoiDangO = kiemTraSucChuaPhong(phong, dsTV, todayVN);

      const hdCu = await kiemTraHopDongCu(conn, {
        maHDTCu: MaHDTCu,
        expectedMaPhong: Number(MaPhong),
        allowDifferentRoom: resolvedLoaiLienKet === 'ChuyenPhong',
      });

      await kiemTraChongLanPhong(conn, {
        maPhong: MaPhong,
        ngayBD: NgayBD,
        ngayKT: NgayKT,
        trangThai: resolvedTrangThai,
        excludeIds: hdCu ? [hdCu.MaHDT] : [],
      });

      let ctCuRows = [];
      if (hdCu) {
        ctCuRows = await ChiTietHopDongModel.getByMaHDT(hdCu.MaHDT, conn);
        if (hdCu.TrangThai === 'ConHieuLuc') {
          const closedState =
            resolvedLoaiLienKet === 'ChuyenPhong'
              ? 'DaChuyenPhong'
              : resolvedLoaiLienKet === 'DoiDaiDien'
                ? 'DaThanhLy'
                : 'HetHan';
          const ngayDongCu = clampNgayKetThuc(todayVN, hdCu.NgayBD);
          await HopDongModel.closeWithSettlement(
            hdCu.MaHDT,
            { TrangThai: closedState, NgayKetThucThucTe: ngayDongCu },
            conn
          );
          await HopDongModel.markAllActiveMembersLeft(hdCu.MaHDT, ngayDongCu, conn);
        }
      }

      const giaPhongSnapshot =
        GiaPhongThoaThuan !== null &&
        GiaPhongThoaThuan !== undefined &&
        String(GiaPhongThoaThuan).trim() !== ''
          ? Math.max(0, Number(GiaPhongThoaThuan) || 0)
          : Number(phong.Gia || 0);
      const maGiaSnapshot = await resolveMaGiaLucKy(phong.MaKhu, NgayKy, MaGiaLucKy);

      const maHDTMoi = await HopDongModel.insert(
        {
          MaPhong,
          MaHDTCu: hdCu ? hdCu.MaHDT : null,
          LoaiLienKet: resolvedLoaiLienKet,
          MaGiaLucKy: maGiaSnapshot,
          GiaPhongThoaThuan: giaPhongSnapshot,
          NgayBD,
          NgayKT,
          NgayKy,
          TienCoc: tienCocNum,
          TienCocChuyenTiep: tienCocChuyenTiepNum,
          TrangThai: resolvedTrangThai,
        },
        conn
      );

      const insertedMembers = await ChiTietHopDongModel.insertManyForHopDong(
        maHDTMoi,
        dsTV,
        NgayBD,
        conn,
        { taoHoSoTamTruMacDinh: !hdCu }
      );

      if (hdCu) {
        const daiDienCu = ctCuRows.find((r) => r.VaiTro === 'DaiDien')?.MaND;
        const daiDienMoi = insertedMembers.find((r) => r.VaiTro === 'DaiDien')?.MaND;
        const giuNguyenDaiDien = Boolean(
          daiDienCu && daiDienMoi && Number(daiDienCu) === Number(daiDienMoi)
        );
        const cungMaKhu = Number(hdCu.MaKhu) === Number(phong.MaKhu);
        const mapCu = new Map(ctCuRows.map((r) => [Number(r.MaND), r]));

        for (const tvMoi of insertedMembers) {
          const tvCu = mapCu.get(Number(tvMoi.MaND)) || null;
          if (tvCu) {
            await TamTruModel.keThuaHoSoKhiNoiChuoi(
              {
                oldMaCTHDT: tvCu.MaCTHDT,
                newMaCTHDT: tvMoi.MaCTHDT,
                cungMaKhu,
                giuNguyenDaiDien,
                ngayBDMoi: NgayBD,
                todayVN,
              },
              conn
            );
          } else {
            await TamTruModel.createHoSo(
              { MaCTHDT: tvMoi.MaCTHDT, TrangThai: 'ChuaDangKy' },
              conn
            );
          }
        }
      }

      const nguonDichVu = Array.isArray(DanhSachDichVu)
        ? DanhSachDichVu
        : DanhSachMaPDV;
      await ChiTietPhiDichVuModel.replaceByMaHDT(maHDTMoi, nguonDichVu, conn, {
        maKhu: phong.MaKhu,
        soNguoiDangO,
        existingRows: [],
      });

      await ghiChiSoHopDong(conn, {
        maPhong: MaPhong,
        soDien: ChiSoDienBanGiao,
        soNuoc: ChiSoNuocBanGiao,
        ngayGhi: NgayBD,
        loaiChiSo: 'BanGiao',
        choPhepGhiDeChiSo: ChoPhepGhiDeChiSo,
        ghiChu: `Chỉ số bàn giao khi lập Hợp đồng #${maHDTMoi}`,
      });

      if (MaDP && Number(MaDP) > 0) {
        await HopDongModel.linkDatPhongToHopDong(
          { maDP: MaDP, maHDT: maHDTMoi, maPhong: MaPhong },
          conn
        );
      }

      if (hdCu && Number(hdCu.MaPhong) !== Number(MaPhong)) {
        await dongBoTrangThaiPhong(conn, hdCu.MaPhong);
      }
      await dongBoTrangThaiPhong(conn, MaPhong);

      await conn.commit();
      return {
        MaHDT: maHDTMoi,
        danhSachMaHDT: [maHDTMoi],
        TrangThai: resolvedTrangThai,
      };
    } catch (error) {
      await conn.rollback();
      throw error;
    } finally {
      conn.release();
    }
  },

  // 5. Cập nhật (Sửa) hợp đồng đang hiệu lực / chờ hiệu lực
  updateHopDong: async (maHDT, payload) => {
    const {
      MaPhong,
      MaHDTCu = null,
      GiaPhongThoaThuan,
      NgayBD,
      NgayKT,
      NgayKy,
      TienCoc,
      TienCocChuyenTiep,
      TrangThai,
      DanhSachThanhVien = [],
      DanhSachMaPDV = [],
      DanhSachDichVu = null,
    } = payload;

    const todayVN = getTodayVN();
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      const oldHD = await HopDongModel.getById(maHDT, conn, { forUpdate: true });
      if (!oldHD) {
        throw createBusinessError('Không tìm thấy hợp đồng cần sửa.', 404);
      }
      if (CLOSED_TRANG_THAI_HD.includes(oldHD.TrangThai)) {
        throw createBusinessError(
          `Hợp đồng #${maHDT} đã ở trạng thái "${getHopDongStatusLabel(
            oldHD.TrangThai
          )}", không thể chỉnh sửa chứng từ đã đóng.`,
          400
        );
      }

      const targetMaPhong = MaPhong ? Number(MaPhong) : Number(oldHD.MaPhong);
      if (oldHD.TrangThai === 'ConHieuLuc' && targetMaPhong !== Number(oldHD.MaPhong)) {
        throw createBusinessError(
          'Không được đổi trực tiếp phòng trên hợp đồng đang hiệu lực. Vui lòng sử dụng chức năng "Chuyển phòng"!',
          400
        );
      }

      const targetTrangThai =
        TrangThai && VALID_TRANG_THAI_HD.includes(TrangThai)
          ? TrangThai
          : oldHD.TrangThai;

      if (['DaThanhLy', 'DaChuyenPhong'].includes(targetTrangThai)) {
        throw createBusinessError(
          `Vui lòng sử dụng đúng nghiệp vụ "${
            targetTrangThai === 'DaThanhLy' ? 'Thanh lý hợp đồng' : 'Chuyển phòng'
          }" để quyết toán cọc và đồng bộ tạm trú.`,
          400
        );
      }

      const phongs = await HopDongModel.getPhongsByIds([targetMaPhong], conn, {
        forUpdate: true,
      });
      const phong = phongs[0];
      if (!phong) {
        throw createBusinessError('Không tìm thấy phòng trọ hợp lệ!', 404);
      }
      if (
        phong.TrangThai === 'BaoTri' &&
        (targetMaPhong !== Number(oldHD.MaPhong) || targetTrangThai === 'ConHieuLuc')
      ) {
        throw createBusinessError(
          `Phòng ${phong.TenPhong} đang Bảo trì, không thể kích hoạt hợp đồng trên phòng này.`,
          400
        );
      }

      const oldMembers = await ChiTietHopDongModel.getByMaHDT(maHDT, conn);
      const allowInactiveIds = new Set(oldMembers.map((m) => Number(m.MaND)));
      await kiemTraDanhSachKhachThue(conn, DanhSachThanhVien, { allowInactiveIds });

      let soNguoiDangO = 1;
      if (['ConHieuLuc', 'ChoHieuLuc'].includes(targetTrangThai)) {
        soNguoiDangO = kiemTraSucChuaPhong(phong, DanhSachThanhVien, todayVN);
      }

      if (
        MaHDTCu !== undefined &&
        MaHDTCu !== null &&
        Number(MaHDTCu) !== Number(oldHD.MaHDTCu || 0)
      ) {
        await kiemTraHopDongCu(conn, {
          maHDTCu: MaHDTCu,
          expectedMaPhong: targetMaPhong,
          allowDifferentRoom: oldHD.LoaiLienKet === 'ChuyenPhong',
          currentMaHDT: maHDT,
        });
      }

      if (['ConHieuLuc', 'ChoHieuLuc'].includes(targetTrangThai)) {
        await kiemTraChongLanPhong(conn, {
          maPhong: targetMaPhong,
          ngayBD: NgayBD,
          ngayKT: NgayKT,
          trangThai: targetTrangThai,
          excludeIds: [Number(maHDT), oldHD.MaHDTCu ? Number(oldHD.MaHDTCu) : 0],
        });
      }

      if (oldHD.TrangThai === 'ConHieuLuc') {
        const oldRep = oldMembers.find((m) => m.VaiTro === 'DaiDien' && !m.NgayDi);
        const newRep = DanhSachThanhVien.find(
          (m) => m.VaiTro === 'DaiDien' && !m.NgayDi
        );
        if (oldRep && newRep && Number(oldRep.MaND) !== Number(newRep.MaND)) {
          throw createBusinessError(
            'Không thể đổi Người đại diện trực tiếp trên hợp đồng đang hiệu lực. Vui lòng dùng chức năng "Đổi đại diện"!',
            400
          );
        }
      }

      const giaPhongMoi =
        GiaPhongThoaThuan !== undefined &&
        GiaPhongThoaThuan !== null &&
        String(GiaPhongThoaThuan).trim() !== ''
          ? Math.max(0, Number(GiaPhongThoaThuan) || 0)
          : Number(oldHD.GiaPhongThoaThuan ?? phong.Gia ?? 0);

      const tienCocMoi =
        TienCoc !== undefined ? Math.max(0, Number(TienCoc) || 0) : Number(oldHD.TienCoc || 0);
      const tienCocChuyenTiepMoi =
        TienCocChuyenTiep !== undefined
          ? Math.max(0, Number(TienCocChuyenTiep) || 0)
          : Number(oldHD.TienCocChuyenTiep || 0);

      if (tienCocChuyenTiepMoi > tienCocMoi) {
        throw createBusinessError(
          'Tiền cọc chuyển tiếp không được lớn hơn Tổng tiền cọc.',
          400
        );
      }

      const ngayKetThucThucTe =
        targetTrangThai === 'DaHuy'
          ? clampNgayKetThuc(todayVN, NgayBD)
          : targetTrangThai === 'HetHan'
            ? NgayKT
            : null;

      await HopDongModel.updateCore(
        maHDT,
        {
          MaPhong: targetMaPhong,
          GiaPhongThoaThuan: giaPhongMoi,
          NgayBD,
          NgayKT,
          NgayKy,
          NgayKetThucThucTe: ngayKetThucThucTe,
          TienCoc: tienCocMoi,
          TienCocChuyenTiep: tienCocChuyenTiepMoi,
          TrangThai: targetTrangThai,
        },
        conn
      );

      const syncResult = await ChiTietHopDongModel.replaceByMaHDT(
        Number(maHDT),
        DanhSachThanhVien,
        NgayBD,
        conn
      );

      const danhSachCanXoaTamTru = [...(syncResult.danhSachCanXoaTamTru || [])];

      if (['HetHan', 'DaHuy'].includes(targetTrangThai)) {
        const ngayKetThuc = ngayKetThucThucTe || todayVN;
        const activeMembers = await ChiTietHopDongModel.getActiveByMaHDT(
          maHDT,
          todayVN,
          conn
        );

        await HopDongModel.markAllActiveMembersLeft(maHDT, ngayKetThuc, conn);

        await thuHoiTheRfidNeuKhongConO(conn, {
          maNDList: activeMembers.map((m) => m.MaND),
          maKhu: phong.MaKhu,
          excludeMaHDT: maHDT,
          lyDo: `Thu hồi khi hợp đồng #${maHDT} chuyển sang ${getHopDongStatusLabel(
            targetTrangThai
          )}`,
        });

        for (const m of activeMembers) {
          const ttRes = await TamTruModel.xuLySauKhiRoiPhong(
            m.MaCTHDT,
            { ngayDi: ngayKetThuc, todayVN },
            conn
          );
          if (ttRes.needCancelNotice) {
            danhSachCanXoaTamTru.push({
              MaCTHDT: m.MaCTHDT,
              MaND: m.MaND,
              NgayKTTamTru: ttRes.ngayKT,
            });
          }
        }
      }

      const nguonDichVu = Array.isArray(DanhSachDichVu)
        ? DanhSachDichVu
        : DanhSachMaPDV;
      await ChiTietPhiDichVuModel.replaceByMaHDT(Number(maHDT), nguonDichVu, conn, {
        maKhu: phong.MaKhu,
        soNguoiDangO,
      });

      for (const idPhong of new Set([Number(oldHD.MaPhong), targetMaPhong])) {
        await dongBoTrangThaiPhong(conn, idPhong);
      }

      await conn.commit();
      return {
        updated: true,
        daiDienDaThayDoi: syncResult.daiDienDaThayDoi,
        danhSachCanXoaTamTru,
      };
    } catch (error) {
      await conn.rollback();
      throw error;
    } finally {
      conn.release();
    }
  },

  // 6. Thêm người ở ghép trực tiếp vào HĐ (kiểm soát Phong.SoNguoiToiDa & đồng bộ dịch vụ TheoNguoi)
  themThanhVien: async (maHDT, { MaND, NgayVao = null }) => {
    const todayVN = getTodayVN();
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      const hd = await HopDongModel.getById(maHDT, conn, { forUpdate: true });
      if (!hd) throw createBusinessError('Không tìm thấy hợp đồng.', 404);
      if (!['ConHieuLuc', 'ChoHieuLuc'].includes(hd.TrangThai)) {
        throw createBusinessError(
          `Không thể thêm người ở ghép vào hợp đồng đang ở trạng thái "${getHopDongStatusLabel(
            hd.TrangThai
          )}".`,
          400
        );
      }

      await kiemTraDanhSachKhachThue(conn, [{ MaND }]);

      if (await HopDongModel.hasActiveMemberInContract(maHDT, MaND, conn)) {
        throw createBusinessError(
          'Khách thuê này hiện đã là thành viên đang ở trong hợp đồng.',
          409
        );
      }

      const currentCount = await ChiTietHopDongModel.countCurrentlyStayingByMaHDT(
        maHDT,
        conn
      );
      const maxCapacity = Math.max(1, Number(hd.SoNguoiToiDa || 1));
      if (currentCount + 1 > maxCapacity) {
        throw createBusinessError(
          `Phòng ${hd.TenPhong} đã đạt sức chứa tối đa (${currentCount}/${maxCapacity} người), không thể thêm người ở ghép!`,
          400
        );
      }

      const ngayVaoThucTe = NgayVao || (todayVN >= hd.NgayBD ? todayVN : hd.NgayBD);
      if (ngayVaoThucTe > hd.NgayKT) {
        throw createBusinessError(
          `Ngày vào ở (${ngayVaoThucTe}) không được vượt quá ngày kết thúc hợp đồng (${hd.NgayKT}).`,
          400
        );
      }

      const maCTHDT = await ChiTietHopDongModel.create(
        {
          MaND: Number(MaND),
          MaHDT: Number(maHDT),
          NgayVao: ngayVaoThucTe,
          NgayDi: null,
          VaiTro: 'ThanhVien',
        },
        conn
      );

      const maHSTT = await TamTruModel.createHoSo(
        {
          MaCTHDT: maCTHDT,
          TrangThai: 'ChuaDangKy',
          GhiChu: 'Khởi tạo khi thêm thành viên ở ghép mới.',
        },
        conn
      );

      const soNguoiMoi = currentCount + 1;
      const soDichVuDaDongBo = await ChiTietPhiDichVuModel.syncSoLuongTheoNguoi(
        maHDT,
        soNguoiMoi,
        conn
      );

      await conn.commit();
      return {
        MaCTHDT: maCTHDT,
        MaHSTT: maHSTT,
        MaHDT: Number(maHDT),
        MaND: Number(MaND),
        SoNguoiDangO: soNguoiMoi,
        SoNguoiToiDa: maxCapacity,
        SoDichVuDaDongBo: soDichVuDaDongBo,
      };
    } catch (error) {
      await conn.rollback();
      throw error;
    } finally {
      conn.release();
    }
  },

  // 7. Thành viên ở ghép rời phòng (giữ nguyên HĐ gốc, thu hồi thẻ, bật CanXoaTamTru nếu còn hạn)
  roiPhongThanhVien: async (
    maHDT,
    maCTHDT,
    { ngayDi = null, thuHoiThe = true, ghiChu = null } = {}
  ) => {
    const todayVN = getTodayVN();
    const ngayDiThucTe = ngayDi || todayVN;
    const conn = await db.getConnection();

    try {
      await conn.beginTransaction();

      const hd = await HopDongModel.getById(maHDT, conn, { forUpdate: true });
      if (!hd) throw createBusinessError('Không tìm thấy hợp đồng.', 404);
      if (!['ConHieuLuc', 'ChoHieuLuc'].includes(hd.TrangThai)) {
        throw createBusinessError(
          `Hợp đồng đang ở trạng thái "${getHopDongStatusLabel(
            hd.TrangThai
          )}", không thể cập nhật rời phòng.`,
          400
        );
      }

      const ct = await ChiTietHopDongModel.getById(maCTHDT, conn, { forUpdate: true });
      if (!ct || Number(ct.MaHDT) !== Number(maHDT)) {
        throw createBusinessError('Không tìm thấy thành viên trong hợp đồng này.', 404);
      }
      if (ct.NgayDi) {
        throw createBusinessError(
          `Thành viên này đã được ghi nhận rời phòng từ ngày ${ct.NgayDi}.`,
          400
        );
      }
      if (ct.VaiTro === 'DaiDien') {
        throw createBusinessError(
          'Không thể cho Người đại diện rời phòng trực tiếp! Vui lòng dùng "Đổi đại diện" hoặc "Thanh lý hợp đồng".',
          400
        );
      }
      if (String(ngayDiThucTe) < String(ct.NgayVao)) {
        throw createBusinessError(
          `Ngày rời đi (${ngayDiThucTe}) không được nhỏ hơn ngày vào ở (${ct.NgayVao}).`,
          400
        );
      }

      await ChiTietHopDongModel.markMemberLeft(maCTHDT, ngayDiThucTe, conn);

      const soTheThuHoi = thuHoiThe
        ? await thuHoiTheRfidNeuKhongConO(conn, {
            maNDList: [ct.MaND],
            maKhu: hd.MaKhu,
            excludeMaHDT: maHDT,
            lyDo: `Thành viên rời phòng ${hd.TenPhong} (HĐ #${maHDT})`,
          })
        : 0;

      const tamTruResult = await TamTruModel.xuLySauKhiRoiPhong(
        ct.MaCTHDT,
        { ngayDi: ngayDiThucTe, todayVN, ghiChu },
        conn
      );

      const soNguoiConLai =
        await ChiTietHopDongModel.countCurrentlyStayingByMaHDT(maHDT, conn);
      const soDichVuDaDongBo = await ChiTietPhiDichVuModel.syncSoLuongTheoNguoi(
        maHDT,
        Math.max(1, soNguoiConLai),
        conn
      );

      await conn.commit();
      return {
        MaCTHDT: ct.MaCTHDT,
        MaND: ct.MaND,
        NgayDi: ngayDiThucTe,
        SoTheThuHoi: soTheThuHoi,
        SoNguoiConLai: soNguoiConLai,
        SoDichVuDaDongBo: soDichVuDaDongBo,
        CanXoaTamTru: tamTruResult.needCancelNotice,
        TrangThaiTamTruMoi: tamTruResult.trangThaiMoi,
        NgayKTTamTru: tamTruResult.ngayKT || null,
      };
    } catch (error) {
      await conn.rollback();
      throw error;
    } finally {
      conn.release();
    }
  },

  // 8. Thanh lý hợp đồng & Quyết toán cọc (Đóng HĐ TRƯỚC -> Hậu kiểm Tạm trú SAU)
  thanhLyHopDong: async (
    maHDT,
    {
      NgayKetThucThucTe = null,
      SoTienHoanCoc = 0,
      SoTienKhauTruCoc = 0,
      LyDoKetThuc = null,
      ChiSoDienCuoi = null,
      ChiSoNuocCuoi = null,
      ChoPhepGhiDeChiSo = false,
      BoQuaCanhBaoCongNo = false,
    } = {}
  ) => {
    const todayVN = getTodayVN();
    const hoanCoc = Math.max(0, Number(SoTienHoanCoc) || 0);
    const khauTruCoc = Math.max(0, Number(SoTienKhauTruCoc) || 0);

    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      const hd = await HopDongModel.getById(maHDT, conn, { forUpdate: true });
      if (!hd) {
        throw createBusinessError('Không tìm thấy hợp đồng cần thanh lý.', 404);
      }
      if (['DaThanhLy', 'DaChuyenPhong', 'DaHuy'].includes(hd.TrangThai)) {
        throw createBusinessError(
          `Hợp đồng #${maHDT} đã kết thúc trước đó (${getHopDongStatusLabel(hd.TrangThai)}).`,
          400
        );
      }

      if (NgayKetThucThucTe && String(NgayKetThucThucTe) < String(hd.NgayBD)) {
        throw createBusinessError(
          `Ngày thanh lý (${NgayKetThucThucTe}) không được nhỏ hơn ngày bắt đầu hợp đồng (${hd.NgayBD}).`,
          400
        );
      }
      const ngayKetThuc = clampNgayKetThuc(NgayKetThucThucTe || todayVN, hd.NgayBD);

      const tienCoc = Number(hd.TienCoc || 0);
      if (hoanCoc + khauTruCoc > tienCoc) {
        throw createBusinessError(
          `Tổng hoàn cọc (${hoanCoc.toLocaleString('vi-VN')}đ) + khấu trừ (${khauTruCoc.toLocaleString(
            'vi-VN'
          )}đ) vượt quá Tiền cọc (${tienCoc.toLocaleString('vi-VN')}đ)!`,
          400
        );
      }

      const congNo = await HopDongModel.getCongNoByMaHDT(maHDT, conn);
      if (congNo.tongCongNo > 0 && !BoQuaCanhBaoCongNo) {
        throw createBusinessError(
          `Hợp đồng còn ${congNo.soHoaDonChuaThanhToan} hóa đơn chưa thanh toán đủ (tổng công nợ ${congNo.tongCongNo.toLocaleString(
            'vi-VN'
          )}đ). Vui lòng thu đủ hoặc xác nhận khấu trừ cọc để tiếp tục thanh lý!`,
          409,
          { code: 'UNPAID_DEBT_WARNING', data: congNo }
        );
      }

      await ghiChiSoHopDong(conn, {
        maPhong: hd.MaPhong,
        soDien: ChiSoDienCuoi,
        soNuoc: ChiSoNuocCuoi,
        ngayGhi: ngayKetThuc,
        loaiChiSo: 'ChotTraPhong',
        choPhepGhiDeChiSo: ChoPhepGhiDeChiSo,
        ghiChu: `Chỉ số chốt trả phòng khi thanh lý Hợp đồng #${maHDT}`,
      });

      await HopDongModel.closeWithSettlement(
        maHDT,
        {
          TrangThai: 'DaThanhLy',
          NgayKetThucThucTe: ngayKetThuc,
          SoTienHoanCoc: hoanCoc,
          SoTienKhauTruCoc: khauTruCoc,
          LyDoKetThuc: LyDoKetThuc
            ? String(LyDoKetThuc).trim().slice(0, 500)
            : 'Thanh lý hợp đồng',
        },
        conn
      );

      const activeMembers = await ChiTietHopDongModel.getActiveByMaHDT(
        maHDT,
        todayVN,
        conn
      );
      await HopDongModel.markAllActiveMembersLeft(maHDT, ngayKetThuc, conn);
      await dongBoTrangThaiPhong(conn, hd.MaPhong);

      const soTheThuHoi = await thuHoiTheRfidNeuKhongConO(conn, {
        maNDList: activeMembers.map((m) => m.MaND),
        maKhu: hd.MaKhu,
        excludeMaHDT: maHDT,
        lyDo: `Thanh lý Hợp đồng #${maHDT} (${hd.TenPhong})`,
      });

      const danhSachCanXoaTamTru = [];
      for (const m of activeMembers) {
        const ttRes = await TamTruModel.xuLySauKhiRoiPhong(
          m.MaCTHDT,
          { ngayDi: ngayKetThuc, todayVN },
          conn
        );
        if (ttRes.needCancelNotice) {
          danhSachCanXoaTamTru.push({
            MaCTHDT: m.MaCTHDT,
            MaND: m.MaND,
            NgayKTTamTru: ttRes.ngayKT,
          });
        }
      }

      await conn.commit();
      return {
        MaHDT: Number(maHDT),
        TrangThai: 'DaThanhLy',
        NgayKetThucThucTe: ngayKetThuc,
        SoTienHoanCoc: hoanCoc,
        SoTienKhauTruCoc: khauTruCoc,
        TongCongNoConLai: congNo.tongCongNo,
        SoTheThuHoi: soTheThuHoi,
        DanhSachCanXoaTamTru: danhSachCanXoaTamTru,
      };
    } catch (error) {
      await conn.rollback();
      throw error;
    } finally {
      conn.release();
    }
  },

  // 9. Gia hạn hợp đồng (LoaiLienKet = 'GiaHan', chuyển tiếp cọc & kế thừa tạm trú)
  giaHanHopDong: async (
    maHDTCu,
    {
      NgayBD,
      NgayKT,
      NgayKy = null,
      GiaPhongThoaThuan = null,
      TienCoc = null,
      TienCocChuyenTiep = null,
      SoTienHoanCoc = 0,
      SoTienKhauTruCoc = 0,
      LyDoKetThuc = 'Gia hạn sang hợp đồng kỳ mới',
      DanhSachThanhVien = null,
      DanhSachDichVu = null,
    } = {}
  ) => {
    const todayVN = getTodayVN();
    const ngayKyThucTe = NgayKy || todayVN;
    const conn = await db.getConnection();

    try {
      await conn.beginTransaction();

      const hdCu = await kiemTraHopDongCu(conn, {
        maHDTCu,
        allowDifferentRoom: false,
      });
      if (['DaThanhLy', 'DaChuyenPhong', 'DaHuy'].includes(hdCu.TrangThai)) {
        throw createBusinessError(
          `Hợp đồng #${maHDTCu} đã ở trạng thái "${getHopDongStatusLabel(
            hdCu.TrangThai
          )}", không thể gia hạn.`,
          400
        );
      }

      const [phong] = await HopDongModel.getPhongsByIds([hdCu.MaPhong], conn, {
        forUpdate: true,
      });
      if (!phong) {
        throw createBusinessError('Phòng trọ không tồn tại, không thể gia hạn.', 404);
      }
      if (phong.TrangThaiKhu !== 'HoatDong') {
        throw createBusinessError('Cơ sở trọ đang ngừng hoạt động, không thể gia hạn.', 400);
      }

      const ctCuRows = await ChiTietHopDongModel.getByMaHDT(hdCu.MaHDT, conn);
      const ctCuActive = ctCuRows.filter((r) => !r.NgayDi || r.NgayDi > todayVN);
      const dsTVMoi =
        Array.isArray(DanhSachThanhVien) && DanhSachThanhVien.length > 0
          ? ChiTietHopDongModel.filterUniqueMembers(DanhSachThanhVien)
          : ctCuActive.map((r) => ({
              MaND: r.MaND,
              VaiTro: r.VaiTro,
              NgayVao: NgayBD,
            }));

      await kiemTraDanhSachKhachThue(conn, dsTVMoi);
      const soNguoiDangO = kiemTraSucChuaPhong(phong, dsTVMoi, todayVN);

      const resolvedTrangThai = NgayBD > todayVN ? 'ChoHieuLuc' : 'ConHieuLuc';
      await kiemTraChongLanPhong(conn, {
        maPhong: phong.MaPhong,
        ngayBD: NgayBD,
        ngayKT: NgayKT,
        trangThai: resolvedTrangThai,
        excludeIds: [hdCu.MaHDT],
      });

      const coc = tinhPhanBoCocNoiChuoi({
        tienCocCu: hdCu.TienCoc,
        TienCoc,
        TienCocChuyenTiep,
        SoTienHoanCoc,
        SoTienKhauTruCoc,
      });

      if (
        hdCu.TrangThai === 'ConHieuLuc' &&
        (resolvedTrangThai === 'ConHieuLuc' || hdCu.NgayKT < todayVN)
      ) {
        const ngayDongCu = clampNgayKetThuc(todayVN, hdCu.NgayBD);
        await HopDongModel.closeWithSettlement(
          hdCu.MaHDT,
          {
            TrangThai: 'HetHan',
            NgayKetThucThucTe: ngayDongCu,
            SoTienHoanCoc: coc.hoanCoc,
            SoTienKhauTruCoc: coc.khauTruCoc,
            LyDoKetThuc,
          },
          conn
        );
      }

      const giaPhongMoi =
        GiaPhongThoaThuan !== null &&
        GiaPhongThoaThuan !== undefined &&
        String(GiaPhongThoaThuan).trim() !== ''
          ? Math.max(0, Number(GiaPhongThoaThuan) || 0)
          : Number(hdCu.GiaPhongThoaThuan ?? phong.Gia ?? 0);
      const maGiaSnapshot = await resolveMaGiaLucKy(phong.MaKhu, ngayKyThucTe);

      const maHDTMoi = await HopDongModel.insert(
        {
          MaPhong: phong.MaPhong,
          MaHDTCu: hdCu.MaHDT,
          LoaiLienKet: 'GiaHan',
          MaGiaLucKy: maGiaSnapshot,
          GiaPhongThoaThuan: giaPhongMoi,
          NgayBD,
          NgayKT,
          NgayKy: ngayKyThucTe,
          TienCoc: coc.cocMoi,
          TienCocChuyenTiep: coc.cocChuyenTiep,
          TrangThai: resolvedTrangThai,
        },
        conn
      );

      const insertedMembers = await ChiTietHopDongModel.insertManyForHopDong(
        maHDTMoi,
        dsTVMoi,
        NgayBD,
        conn,
        { taoHoSoTamTruMacDinh: false }
      );

      const daiDienCu = ctCuActive.find((r) => r.VaiTro === 'DaiDien')?.MaND;
      const daiDienMoi = insertedMembers.find((r) => r.VaiTro === 'DaiDien')?.MaND;
      const giuNguyenDaiDien = Boolean(
        daiDienCu && daiDienMoi && Number(daiDienCu) === Number(daiDienMoi)
      );

      const mapCu = new Map(ctCuActive.map((r) => [Number(r.MaND), r]));
      const newMemberIdSet = new Set(insertedMembers.map((m) => Number(m.MaND)));
      const danhSachCanXoaTamTru = [];

      for (const tvMoi of insertedMembers) {
        const tvCu = mapCu.get(Number(tvMoi.MaND)) || null;
        if (tvCu) {
          await TamTruModel.keThuaHoSoKhiNoiChuoi(
            {
              oldMaCTHDT: tvCu.MaCTHDT,
              newMaCTHDT: tvMoi.MaCTHDT,
              cungMaKhu: true,
              giuNguyenDaiDien,
              ngayBDMoi: NgayBD,
              todayVN,
            },
            conn
          );
        } else {
          await TamTruModel.createHoSo(
            { MaCTHDT: tvMoi.MaCTHDT, TrangThai: 'ChuaDangKy' },
            conn
          );
        }
      }

      for (const tvCu of ctCuActive) {
        if (newMemberIdSet.has(Number(tvCu.MaND))) continue;
        const ngayDiCu = clampNgayKetThuc(todayVN, tvCu.NgayVao);
        await ChiTietHopDongModel.markMemberLeft(tvCu.MaCTHDT, ngayDiCu, conn);
        await thuHoiTheRfidNeuKhongConO(conn, {
          maNDList: [tvCu.MaND],
          maKhu: phong.MaKhu,
          excludeMaHDT: hdCu.MaHDT,
          lyDo: `Không tiếp tục gia hạn HĐ #${hdCu.MaHDT}`,
        });
        const ttRes = await TamTruModel.xuLySauKhiRoiPhong(
          tvCu.MaCTHDT,
          { ngayDi: ngayDiCu, todayVN },
          conn
        );
        if (ttRes.needCancelNotice) {
          danhSachCanXoaTamTru.push({
            MaCTHDT: tvCu.MaCTHDT,
            MaND: tvCu.MaND,
            NgayKTTamTru: ttRes.ngayKT,
          });
        }
      }

      const oldServices = await ChiTietPhiDichVuModel.getByMaHDT(hdCu.MaHDT, conn);
      const dvSource = Array.isArray(DanhSachDichVu)
        ? DanhSachDichVu
        : oldServices
            .filter((s) => s.TrangThaiDichVu === 'DangApDung')
            .map((s) => ({
              MaDV: s.MaDV,
              SoLuong: s.SoLuong,
              DonGiaApDung: s.DonGiaApDung,
              CoCheGia: s.CoCheGia,
              GhiChu: s.GhiChu,
            }));

      await ChiTietPhiDichVuModel.replaceByMaHDT(maHDTMoi, dvSource, conn, {
        maKhu: phong.MaKhu,
        soNguoiDangO,
        existingRows: [],
      });

      await dongBoTrangThaiPhong(conn, phong.MaPhong);

      await conn.commit();
      return {
        MaHDTCu: hdCu.MaHDT,
        MaHDTMoi: maHDTMoi,
        TrangThai: resolvedTrangThai,
        TienCocChuyenTiep: coc.cocChuyenTiep,
        TienCocThuThem: coc.cocThuThem,
        DanhSachCanXoaTamTru: danhSachCanXoaTamTru,
      };
    } catch (error) {
      await conn.rollback();
      throw error;
    } finally {
      conn.release();
    }
  },

  // 10. Đổi Người đại diện (LoaiLienKet = 'DoiDaiDien', bật CanCapNhat CT01 cho người ở lại)
  doiDaiDienHopDong: async (
    maHDTCu,
    {
      MaNDDaiDienMoi,
      DaiDienCuRoiDi = true,
      NgayChuyenDoi = null,
      NgayKT = null,
      GiaPhongThoaThuan = null,
      TienCoc = null,
      TienCocChuyenTiep = null,
      SoTienHoanCoc = 0,
      SoTienKhauTruCoc = 0,
      LyDoKetThuc = null,
      DanhSachDichVu = null,
    } = {}
  ) => {
    const todayVN = getTodayVN();
    const ngayThucHien = NgayChuyenDoi || todayVN;
    const conn = await db.getConnection();

    try {
      await conn.beginTransaction();

      const hdCu = await kiemTraHopDongCu(conn, {
        maHDTCu,
        allowDifferentRoom: false,
      });
      if (hdCu.TrangThai !== 'ConHieuLuc') {
        throw createBusinessError(
          `Chỉ có thể Đổi đại diện đối với hợp đồng đang Còn hiệu lực (hiện tại: ${getHopDongStatusLabel(
            hdCu.TrangThai
          )}).`,
          400
        );
      }

      const [phong] = await HopDongModel.getPhongsByIds([hdCu.MaPhong], conn, {
        forUpdate: true,
      });
      if (!phong) {
        throw createBusinessError('Phòng trọ không tồn tại trong hệ thống.', 404);
      }

      const ctCuActive = await ChiTietHopDongModel.getActiveByMaHDT(
        hdCu.MaHDT,
        todayVN,
        conn
      );
      const daiDienCu = ctCuActive.find((m) => m.VaiTro === 'DaiDien');
      if (!daiDienCu) {
        throw createBusinessError('Không xác định được Người đại diện hiện tại của hợp đồng.', 400);
      }

      const idDaiDienMoi = Number(MaNDDaiDienMoi);
      if (idDaiDienMoi === Number(daiDienCu.MaND)) {
        throw createBusinessError(
          'Người đại diện mới phải khác với Người đại diện hiện tại.',
          400
        );
      }
      if (!ctCuActive.some((m) => Number(m.MaND) === idDaiDienMoi)) {
        throw createBusinessError(
          'Người đại diện mới phải là thành viên đang cư trú trong hợp đồng hiện tại.',
          400
        );
      }

      const ngayKTMoi = NgayKT || hdCu.NgayKT;
      if (String(ngayKTMoi) <= String(ngayThucHien)) {
        throw createBusinessError(
          `Ngày kết thúc hợp đồng mới (${ngayKTMoi}) phải lớn hơn ngày chuyển đổi (${ngayThucHien}).`,
          400
        );
      }

      const coc = tinhPhanBoCocNoiChuoi({
        tienCocCu: hdCu.TienCoc,
        TienCoc,
        TienCocChuyenTiep,
        SoTienHoanCoc,
        SoTienKhauTruCoc,
      });

      const ngayDongCu = clampNgayKetThuc(ngayThucHien, hdCu.NgayBD);
      await HopDongModel.closeWithSettlement(
        hdCu.MaHDT,
        {
          TrangThai: 'DaThanhLy',
          NgayKetThucThucTe: ngayDongCu,
          SoTienHoanCoc: coc.hoanCoc,
          SoTienKhauTruCoc: coc.khauTruCoc,
          LyDoKetThuc:
            LyDoKetThuc ||
            (DaiDienCuRoiDi
              ? 'Người đại diện rời đi, chuyển giao hợp đồng cho thành viên ở lại'
              : 'Thay đổi Người đại diện đứng tên hợp đồng'),
        },
        conn
      );
      await HopDongModel.markAllActiveMembersLeft(hdCu.MaHDT, ngayDongCu, conn);

      const giaPhongMoi =
        GiaPhongThoaThuan !== null &&
        GiaPhongThoaThuan !== undefined &&
        String(GiaPhongThoaThuan).trim() !== ''
          ? Math.max(0, Number(GiaPhongThoaThuan) || 0)
          : Number(hdCu.GiaPhongThoaThuan ?? phong.Gia ?? 0);
      const maGiaSnapshot = await resolveMaGiaLucKy(phong.MaKhu, ngayThucHien);

      const maHDTMoi = await HopDongModel.insert(
        {
          MaPhong: phong.MaPhong,
          MaHDTCu: hdCu.MaHDT,
          LoaiLienKet: 'DoiDaiDien',
          MaGiaLucKy: maGiaSnapshot,
          GiaPhongThoaThuan: giaPhongMoi,
          NgayBD: ngayThucHien,
          NgayKT: ngayKTMoi,
          NgayKy: ngayThucHien,
          TienCoc: coc.cocMoi,
          TienCocChuyenTiep: coc.cocChuyenTiep,
          TrangThai: 'ConHieuLuc',
        },
        conn
      );

      const dsTVMoi = ctCuActive
        .filter((m) => !(DaiDienCuRoiDi && Number(m.MaND) === Number(daiDienCu.MaND)))
        .map((m) => ({
          MaND: Number(m.MaND),
          VaiTro: Number(m.MaND) === idDaiDienMoi ? 'DaiDien' : 'ThanhVien',
          NgayVao: ngayThucHien,
        }));

      const insertedMembers = await ChiTietHopDongModel.insertManyForHopDong(
        maHDTMoi,
        dsTVMoi,
        ngayThucHien,
        conn,
        { taoHoSoTamTruMacDinh: false }
      );

      const mapCu = new Map(ctCuActive.map((r) => [Number(r.MaND), r]));
      const danhSachCanXoaTamTru = [];

      let soTheThuHoi = 0;
      if (DaiDienCuRoiDi) {
        soTheThuHoi = await thuHoiTheRfidNeuKhongConO(conn, {
          maNDList: [daiDienCu.MaND],
          maKhu: phong.MaKhu,
          excludeMaHDT: hdCu.MaHDT,
          lyDo: `Đại diện cũ rời phòng khi đổi đại diện HĐ #${hdCu.MaHDT} -> #${maHDTMoi}`,
        });
        const ttOldRep = await TamTruModel.xuLySauKhiRoiPhong(
          daiDienCu.MaCTHDT,
          { ngayDi: ngayDongCu, todayVN },
          conn
        );
        if (ttOldRep.needCancelNotice) {
          danhSachCanXoaTamTru.push({
            MaCTHDT: daiDienCu.MaCTHDT,
            MaND: daiDienCu.MaND,
            NgayKTTamTru: ttOldRep.ngayKT,
          });
        }
      }

      for (const tvMoi of insertedMembers) {
        const tvCu = mapCu.get(Number(tvMoi.MaND));
        await TamTruModel.keThuaHoSoKhiNoiChuoi(
          {
            oldMaCTHDT: tvCu ? tvCu.MaCTHDT : null,
            newMaCTHDT: tvMoi.MaCTHDT,
            cungMaKhu: true,
            giuNguyenDaiDien: false,
            ngayBDMoi: ngayThucHien,
            todayVN,
          },
          conn
        );
      }

      const oldServices = await ChiTietPhiDichVuModel.getByMaHDT(hdCu.MaHDT, conn);
      const dvSource = Array.isArray(DanhSachDichVu)
        ? DanhSachDichVu
        : oldServices
            .filter((s) => s.TrangThaiDichVu === 'DangApDung')
            .map((s) => ({
              MaDV: s.MaDV,
              SoLuong: s.SoLuong,
              DonGiaApDung: s.DonGiaApDung,
              CoCheGia: s.CoCheGia,
              GhiChu: s.GhiChu,
            }));

      await ChiTietPhiDichVuModel.replaceByMaHDT(maHDTMoi, dvSource, conn, {
        maKhu: phong.MaKhu,
        soNguoiDangO: insertedMembers.length,
        existingRows: [],
      });

      await dongBoTrangThaiPhong(conn, phong.MaPhong);

      await conn.commit();
      return {
        MaHDTCu: hdCu.MaHDT,
        MaHDTMoi: maHDTMoi,
        MaNDDaiDienCu: Number(daiDienCu.MaND),
        MaNDDaiDienMoi: idDaiDienMoi,
        DaiDienCuRoiDi: Boolean(DaiDienCuRoiDi),
        SoTheThuHoi: soTheThuHoi,
        TienCocChuyenTiep: coc.cocChuyenTiep,
        DanhSachCanXoaTamTru: danhSachCanXoaTamTru,
      };
    } catch (error) {
      await conn.rollback();
      throw error;
    } finally {
      conn.release();
    }
  },

  // 11. Chuyển phòng (hỗ trợ cả Cùng cơ sở & Khác cơ sở trong 1 Transaction)
  chuyenPhongHopDong: async (
    maHDTCu,
    {
      MaPhongMoi,
      NgayChuyenPhong = null,
      NgayKT = null,
      GiaPhongThoaThuan = null,
      TienCoc = null,
      TienCocChuyenTiep = null,
      SoTienHoanCoc = 0,
      SoTienKhauTruCoc = 0,
      LyDoKetThuc = null,
      DanhSachThanhVien = null,
      DanhSachDichVu = null,
      ChiSoDienCuoiPhongCu = null,
      ChiSoNuocCuoiPhongCu = null,
      ChiSoDienBanGiaoPhongMoi = null,
      ChiSoNuocBanGiaoPhongMoi = null,
      ChoPhepGhiDeChiSo = false,
    } = {}
  ) => {
    const todayVN = getTodayVN();
    const ngayChuyen = NgayChuyenPhong || todayVN;
    const idPhongMoi = Number(MaPhongMoi);
    const conn = await db.getConnection();

    try {
      await conn.beginTransaction();

      const hdCu = await kiemTraHopDongCu(conn, {
        maHDTCu,
        allowDifferentRoom: true,
      });
      if (hdCu.TrangThai !== 'ConHieuLuc') {
        throw createBusinessError(
          `Chỉ có thể Chuyển phòng cho hợp đồng đang Còn hiệu lực (hiện tại: ${getHopDongStatusLabel(
            hdCu.TrangThai
          )}).`,
          400
        );
      }
      if (Number(hdCu.MaPhong) === idPhongMoi) {
        throw createBusinessError(
          'Phòng đích phải khác với phòng hiện tại của hợp đồng.',
          400
        );
      }

      // Khóa cả 2 phòng theo ID tăng dần chống deadlock
      const roomRows = await HopDongModel.getPhongsByIds(
        [hdCu.MaPhong, idPhongMoi],
        conn,
        { forUpdate: true }
      );
      const phongCu = roomRows.find((r) => Number(r.MaPhong) === Number(hdCu.MaPhong));
      const phongMoi = roomRows.find((r) => Number(r.MaPhong) === idPhongMoi);

      if (!phongMoi) {
        throw createBusinessError('Phòng đích không tồn tại trong hệ thống.', 404);
      }
      if (phongMoi.TrangThaiKhu !== 'HoatDong') {
        throw createBusinessError('Cơ sở của phòng đích đang ngừng hoạt động.', 400);
      }
      if (phongMoi.TrangThai === 'BaoTri') {
        throw createBusinessError(`Phòng đích ${phongMoi.TenPhong} đang Bảo trì.`, 400);
      }

      const ctCuActive = await ChiTietHopDongModel.getActiveByMaHDT(
        hdCu.MaHDT,
        todayVN,
        conn
      );
      const dsTVMoi =
        Array.isArray(DanhSachThanhVien) && DanhSachThanhVien.length > 0
          ? ChiTietHopDongModel.filterUniqueMembers(DanhSachThanhVien)
          : ctCuActive.map((m) => ({
              MaND: m.MaND,
              VaiTro: m.VaiTro,
              NgayVao: ngayChuyen,
            }));

      await kiemTraDanhSachKhachThue(conn, dsTVMoi);
      const soNguoiDangO = kiemTraSucChuaPhong(phongMoi, dsTVMoi, todayVN);

      const ngayKTMoi = NgayKT || hdCu.NgayKT;
      if (String(ngayKTMoi) <= String(ngayChuyen)) {
        throw createBusinessError(
          `Ngày kết thúc hợp đồng mới (${ngayKTMoi}) phải lớn hơn ngày chuyển phòng (${ngayChuyen}).`,
          400
        );
      }

      await kiemTraChongLanPhong(conn, {
        maPhong: idPhongMoi,
        ngayBD: ngayChuyen,
        ngayKT: ngayKTMoi,
        trangThai: 'ConHieuLuc',
      });

      const coc = tinhPhanBoCocNoiChuoi({
        tienCocCu: hdCu.TienCoc,
        TienCoc,
        TienCocChuyenTiep,
        SoTienHoanCoc,
        SoTienKhauTruCoc,
        defaultTienCocMoi: Number(phongMoi.Gia || hdCu.TienCoc),
      });

      await ghiChiSoHopDong(conn, {
        maPhong: hdCu.MaPhong,
        soDien: ChiSoDienCuoiPhongCu,
        soNuoc: ChiSoNuocCuoiPhongCu,
        ngayGhi: ngayChuyen,
        loaiChiSo: 'ChotTraPhong',
        choPhepGhiDeChiSo: ChoPhepGhiDeChiSo,
        ghiChu: `Chốt chỉ số khi chuyển phòng từ ${phongCu?.TenPhong || 'phòng cũ'} sang ${
          phongMoi.TenPhong
        }`,
      });

      const ngayDongCu = clampNgayKetThuc(ngayChuyen, hdCu.NgayBD);
      await HopDongModel.closeWithSettlement(
        hdCu.MaHDT,
        {
          TrangThai: 'DaChuyenPhong',
          NgayKetThucThucTe: ngayDongCu,
          SoTienHoanCoc: coc.hoanCoc,
          SoTienKhauTruCoc: coc.khauTruCoc,
          LyDoKetThuc:
            LyDoKetThuc ||
            `Chuyển sang phòng ${phongMoi.TenPhong} (${phongMoi.TenKhu})`,
        },
        conn
      );
      await HopDongModel.markAllActiveMembersLeft(hdCu.MaHDT, ngayDongCu, conn);

      const giaPhongMoi =
        GiaPhongThoaThuan !== null &&
        GiaPhongThoaThuan !== undefined &&
        String(GiaPhongThoaThuan).trim() !== ''
          ? Math.max(0, Number(GiaPhongThoaThuan) || 0)
          : Number(phongMoi.Gia || 0);
      const maGiaSnapshot = await resolveMaGiaLucKy(phongMoi.MaKhu, ngayChuyen);

      const maHDTMoi = await HopDongModel.insert(
        {
          MaPhong: idPhongMoi,
          MaHDTCu: hdCu.MaHDT,
          LoaiLienKet: 'ChuyenPhong',
          MaGiaLucKy: maGiaSnapshot,
          GiaPhongThoaThuan: giaPhongMoi,
          NgayBD: ngayChuyen,
          NgayKT: ngayKTMoi,
          NgayKy: ngayChuyen,
          TienCoc: coc.cocMoi,
          TienCocChuyenTiep: coc.cocChuyenTiep,
          TrangThai: 'ConHieuLuc',
        },
        conn
      );

      const insertedMembers = await ChiTietHopDongModel.insertManyForHopDong(
        maHDTMoi,
        dsTVMoi,
        ngayChuyen,
        conn,
        { taoHoSoTamTruMacDinh: false }
      );

      const cungMaKhu = Number(phongCu.MaKhu) === Number(phongMoi.MaKhu);
      const daiDienCu = ctCuActive.find((m) => m.VaiTro === 'DaiDien')?.MaND;
      const daiDienMoi = insertedMembers.find((m) => m.VaiTro === 'DaiDien')?.MaND;
      const giuNguyenDaiDien = Boolean(
        daiDienCu && daiDienMoi && Number(daiDienCu) === Number(daiDienMoi)
      );

      const mapCu = new Map(ctCuActive.map((r) => [Number(r.MaND), r]));
      const newMemberIdSet = new Set(insertedMembers.map((m) => Number(m.MaND)));
      const danhSachCanXoaTamTru = [];

      for (const tvMoi of insertedMembers) {
        const tvCu = mapCu.get(Number(tvMoi.MaND)) || null;
        if (tvCu) {
          const resTT = await TamTruModel.keThuaHoSoKhiNoiChuoi(
            {
              oldMaCTHDT: tvCu.MaCTHDT,
              newMaCTHDT: tvMoi.MaCTHDT,
              cungMaKhu,
              giuNguyenDaiDien,
              ngayBDMoi: ngayChuyen,
              ngayDiCu: ngayDongCu,
              todayVN,
            },
            conn
          );
          if (resTT.needCancelNoticeOld) {
            danhSachCanXoaTamTru.push({ MaCTHDT: tvCu.MaCTHDT, MaND: tvCu.MaND });
          }
        } else {
          await TamTruModel.createHoSo(
            { MaCTHDT: tvMoi.MaCTHDT, TrangThai: 'ChuaDangKy' },
            conn
          );
        }
      }

      for (const tvCu of ctCuActive) {
        if (newMemberIdSet.has(Number(tvCu.MaND))) continue;
        await thuHoiTheRfidNeuKhongConO(conn, {
          maNDList: [tvCu.MaND],
          maKhu: phongCu.MaKhu,
          excludeMaHDT: hdCu.MaHDT,
          lyDo: `Không chuyển sang phòng mới cùng HĐ #${maHDTMoi}`,
        });
        const ttRes = await TamTruModel.xuLySauKhiRoiPhong(
          tvCu.MaCTHDT,
          { ngayDi: ngayDongCu, todayVN },
          conn
        );
        if (ttRes.needCancelNotice) {
          danhSachCanXoaTamTru.push({
            MaCTHDT: tvCu.MaCTHDT,
            MaND: tvCu.MaND,
            NgayKTTamTru: ttRes.ngayKT,
          });
        }
      }

      const soTheThuHoi = !cungMaKhu
        ? await thuHoiTheRfidNeuKhongConO(conn, {
            maNDList: ctCuActive.map((m) => m.MaND),
            maKhu: phongCu.MaKhu,
            excludeMaHDT: hdCu.MaHDT,
            lyDo: `Chuyển phòng sang cơ sở khác (${phongMoi.TenKhu})`,
          })
        : 0;

      let dvSource = Array.isArray(DanhSachDichVu) ? DanhSachDichVu : null;
      if (!dvSource) {
        const oldServices = await ChiTietPhiDichVuModel.getByMaHDT(hdCu.MaHDT, conn);
        dvSource = oldServices
          .filter(
            (s) =>
              s.TrangThaiDichVu === 'DangApDung' &&
              (s.MaKhu === null || Number(s.MaKhu) === Number(phongMoi.MaKhu))
          )
          .map((s) => ({
            MaDV: s.MaDV,
            SoLuong: s.SoLuong,
            DonGiaApDung: s.DonGiaApDung,
            CoCheGia: s.CoCheGia,
            GhiChu: s.GhiChu,
          }));
      }

      await ChiTietPhiDichVuModel.replaceByMaHDT(maHDTMoi, dvSource, conn, {
        maKhu: phongMoi.MaKhu,
        soNguoiDangO,
        existingRows: [],
      });

      await ghiChiSoHopDong(conn, {
        maPhong: idPhongMoi,
        soDien: ChiSoDienBanGiaoPhongMoi,
        soNuoc: ChiSoNuocBanGiaoPhongMoi,
        ngayGhi: ngayChuyen,
        loaiChiSo: 'BanGiao',
        choPhepGhiDeChiSo: ChoPhepGhiDeChiSo,
        ghiChu: `Chỉ số bàn giao phòng mới khi chuyển sang HĐ #${maHDTMoi}`,
      });

      await dongBoTrangThaiPhong(conn, hdCu.MaPhong);
      await dongBoTrangThaiPhong(conn, idPhongMoi);

      await conn.commit();
      return {
        MaHDTCu: hdCu.MaHDT,
        MaHDTMoi: maHDTMoi,
        MaPhongCu: Number(hdCu.MaPhong),
        MaPhongMoi: idPhongMoi,
        CungMaKhu: cungMaKhu,
        SoTheThuHoi: soTheThuHoi,
        TienCocChuyenTiep: coc.cocChuyenTiep,
        TienCocThuThem: coc.cocThuThem,
        DanhSachCanXoaTamTru: danhSachCanXoaTamTru,
      };
    } catch (error) {
      await conn.rollback();
      throw error;
    } finally {
      conn.release();
    }
  },

  // 12. Xóa an toàn có kiểm tra ràng buộc (Safe Referential-Check Delete — V2-Clean)
  // Chỉ xóa cứng khi là hợp đồng trắng; nếu dính dữ liệu liên quan -> 409 Conflict kèm gợi ý chuyển trạng thái
  deleteHopDong: async (maHDT) => {
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      const hd = await HopDongModel.getById(maHDT, conn, { forUpdate: true });
      if (!hd) {
        await conn.rollback();
        return false;
      }

      const blockers = await HopDongModel.getDeleteBlockers(maHDT, conn);
      const reasons = [];

      if (blockers.soHopDongNoiTiep > 0) {
        const maNoiTiep = blockers.childContracts.map((c) => `#${c.MaHDT}`).join(', ');
        reasons.push(`đang được nối tiếp bởi hợp đồng ${maNoiTiep}`);
      }
      if (blockers.soHoaDon > 0) {
        reasons.push(`đã phát sinh ${blockers.soHoaDon} hóa đơn tiền phòng`);
      }
      if (blockers.soDatPhong > 0) {
        reasons.push(`đang gắn với ${blockers.soDatPhong} đơn đặt cọc giữ phòng`);
      }
      if (blockers.soHoSoTamTruDaPhatSinh > 0) {
        const mauTamTru = blockers.danhSachTamTruDaPhatSinh
          .slice(0, 2)
          .map((t) => `${t.HoTen} (${TAM_TRU_STATUS_LABELS[t.TrangThai] || 'đã khai báo'})`)
          .join(', ');
        const themNguoi =
          blockers.soHoSoTamTruDaPhatSinh > 2
            ? ` và ${blockers.soHoSoTamTruDaPhatSinh - 2} hồ sơ khác`
            : '';
        reasons.push(
          `đã phát sinh ${blockers.soHoSoTamTruDaPhatSinh} hồ sơ tạm trú (${mauTamTru}${themNguoi})`
        );
      }

      if (reasons.length > 0) {
        const suggestedTrangThai =
          hd.TrangThai === 'ConHieuLuc' ? 'DaThanhLy' : 'DaHuy';
        const goiYText =
          suggestedTrangThai === 'DaThanhLy'
            ? 'Thanh lý hợp đồng (DaThanhLy) hoặc chuyển sang Đã hủy (DaHuy)'
            : 'chuyển trạng thái sang Đã hủy (DaHuy)';

        throw createBusinessError(
          `Không thể xóa hẳn Hợp đồng #${hd.MaHDT} vì ${reasons.join('; ')}. Vui lòng ${goiYText} để bảo toàn lịch sử đối soát.`,
          409,
          {
            code: 'REFERENTIAL_CONFLICT',
            suggestedTrangThai,
            details: {
              soHopDongNoiTiep: blockers.soHopDongNoiTiep,
              soHoaDon: blockers.soHoaDon,
              soDatPhong: blockers.soDatPhong,
              soHoSoTamTruDaPhatSinh: blockers.soHoSoTamTruDaPhatSinh,
            },
          }
        );
      }

      await ChiTietPhiDichVuModel.deleteByMaHDT(maHDT, conn);
      await ChiTietHopDongModel.deleteByMaHDT(maHDT, conn);
      const deleted = await HopDongModel.deleteById(maHDT, conn);
      await dongBoTrangThaiPhong(conn, hd.MaPhong);

      await conn.commit();
      return deleted;
    } catch (error) {
      await conn.rollback();
      throw error;
    } finally {
      conn.release();
    }
  },
};

module.exports = HopDongService;