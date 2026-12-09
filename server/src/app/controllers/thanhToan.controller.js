// server/src/app/controllers/thanhToan.controller.js
const crypto = require('crypto');
const db = require('../../database/db');
const HoaDonModel = require('../models/hoaDon.model');
const ThanhToanModel = require('../models/thanhToan.model');
const ThongTinThanhToanModel = require('../models/thongTinThanhToan.model');
const DatPhongController = require('./datPhong.controller');
const { decryptAES } = require('../../utils/crypto.util');

const ENV_PAYOS_CLIENT_ID = (process.env.PAYOS_CLIENT_ID || '').trim();
const ENV_PAYOS_API_KEY = (process.env.PAYOS_API_KEY || '').trim();
const ENV_PAYOS_CHECKSUM_KEY = (process.env.PAYOS_CHECKSUM_KEY || '').trim();

const MIN_PAYOS_AMOUNT = 2000;

const GENERIC_SERVER_ERROR_MESSAGE =
  'Hệ thống tạm thời chưa thể xử lý yêu cầu, vui lòng thử lại sau!';
const GENERIC_INVOICE_ACCESS_ERROR =
  'Không tìm thấy hóa đơn hoặc bạn không có quyền thao tác!';
const GENERIC_TX_ACCESS_ERROR =
  'Không tìm thấy giao dịch hoặc bạn không có quyền thao tác!';
const GENERIC_PAYOS_FALLBACK_NOTE =
  'Cổng thanh toán tự động đang tạm gián đoạn. Bạn vẫn có thể chuyển khoản theo thông tin tài khoản bên dưới hoặc thử lại sau ít phút.';

function logServerError(context, req, error, extra = {}) {
  console.error(
    JSON.stringify({
      level: 'ERROR',
      timestamp: new Date().toISOString(),
      context,
      method: req?.method || null,
      path: req?.originalUrl || null,
      userId: req?.user?.maND || req?.user?.MaND || null,
      statusCode: error?.statusCode || error?.status || 500,
      errorName: error?.name || null,
      code: error?.code || null,
      errno: error?.errno || null,
      sqlState: error?.sqlState || null,
      message: error?.message || String(error),
      extra,
      stack: error?.stack || null,
    })
  );
}

function logServerWarn(context, req, reason, extra = {}) {
  console.warn(
    JSON.stringify({
      level: 'WARN',
      timestamp: new Date().toISOString(),
      context,
      method: req?.method || null,
      path: req?.originalUrl || null,
      userId: req?.user?.maND || req?.user?.MaND || null,
      reason,
      extra,
    })
  );
}

function safeDecrypt(value) {
  if (value === null || value === undefined || value === '') return '';
  const str = String(value).trim();
  if (!str) return '';
  try {
    return decryptAES(str) || '';
  } catch {
    return str;
  }
}

function isTimingSafeEqualHex(sigA, sigB) {
  if (!sigA || !sigB || typeof sigA !== 'string' || typeof sigB !== 'string') {
    return false;
  }
  const bufA = Buffer.from(sigA, 'utf8');
  const bufB = Buffer.from(sigB, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

// Hàm lấy bộ khóa PayOS đang hoạt động: Ưu tiên đọc từ DB (ThongTinThanhToan) -> Fallback về .env
function resolvePayOSCredentials(thongTinNH) {
  const clientId = String(
    thongTinNH?.PayosClientId || ENV_PAYOS_CLIENT_ID || ''
  ).trim();
  const apiKey = String(
    thongTinNH?.PayosApiKey || ENV_PAYOS_API_KEY || ''
  ).trim();
  const checksumKey = String(
    thongTinNH?.PayosChecksumKey || ENV_PAYOS_CHECKSUM_KEY || ''
  ).trim();

  return { clientId, apiKey, checksumKey };
}

// Ẩn khóa bí mật PayOS khi trả dữ liệu về cho Khách thuê hoặc Quản lý (Chỉ Chủ trọ mới xem được khóa)
function sanitizeThongTinNH(info, includeSecrets = false) {
  if (!info) return null;
  const hasCustomPayosKeys = Boolean(
    info.PayosClientId && info.PayosApiKey && info.PayosChecksumKey
  );

  if (includeSecrets) {
    return {
      ...info,
      PayosClientId: info.PayosClientId || '',
      PayosApiKey: info.PayosApiKey || '',
      PayosChecksumKey: info.PayosChecksumKey || '',
      hasCustomPayosKeys,
    };
  }

  const { PayosClientId, PayosApiKey, PayosChecksumKey, ...publicFields } =
    info;
  return {
    ...publicFields,
    hasCustomPayosKeys,
  };
}

// Hàm lấy MaND đang đăng nhập
function extractCurrentMaND(req) {
  return (
    req.user?.maND ||
    req.user?.MaND ||
    req.user?.id ||
    req.query?.MaND ||
    req.body?.MaND ||
    null
  );
}

// Lấy thông tin tài khoản thực tế từ DB
async function getCurrentUserFromDB(req) {
  const maND = Number(extractCurrentMaND(req));
  if (!Number.isInteger(maND) || maND <= 0) return null;
  const [rows] = await db.execute(
    `SELECT MaND, TenTK, Quyen FROM NguoiDung WHERE MaND = ? LIMIT 1`,
    [maND]
  );
  return rows[0] || null;
}

// Kiểm tra có phải Chủ trọ hay không
function isLandlordRole(user) {
  if (!user) return false;
  const role = String(user.Quyen || '').trim();
  return role === 'ChuTro' || role === 'Admin' || Number(user.MaND) === 1;
}

// Lấy map tên người xác nhận từ NguoiXacNhan (phục vụ hiển thị lịch sử)
async function buildApproverNameMap(thanhToans = []) {
  const ids = [
    ...new Set(
      (thanhToans || [])
        .map((tt) => Number(tt.NguoiXacNhan))
        .filter((id) => Number.isInteger(id) && id > 0)
    ),
  ];
  const map = new Map();
  if (ids.length === 0) return map;

  const placeholders = ids.map(() => '?').join(',');
  const [rows] = await db.execute(
    `SELECT nd.MaND, COALESCE(ttcn.HoTen, nd.TenTK) AS HoTen
     FROM NguoiDung nd
     LEFT JOIN ThongTinCaNhan ttcn ON nd.MaND = ttcn.MaND
     WHERE nd.MaND IN (${placeholders})`,
    ids
  );
  for (const r of rows || []) {
    map.set(Number(r.MaND), r.HoTen || 'Quản trị viên');
  }
  return map;
}

// Lấy danh sách Phòng và Khu trọ mà user hiện tại được phép truy cập
async function getAccessibleRoomsAndKhu(user) {
  const role = String(user?.Quyen || '').trim();
  const maND = Number(user?.MaND);

  const [allRooms] = await db.execute(
    `SELECT MaPhong, MaKhu, TenPhong, Gia, TrangThai FROM Phong ORDER BY MaKhu ASC, TenPhong ASC`
  );
  const [allKhu] = await db.execute(
    `SELECT MaKhu, MaND, TenKhu, DiaChi FROM KhuTro ORDER BY MaKhu ASC`
  );

  if (role === 'ChuTro' || role === 'Admin' || maND === 1) {
    return {
      allowedRoomIds: allRooms.map((r) => Number(r.MaPhong)),
      allRooms,
      allKhu,
    };
  }

  if (role === 'QuanLy') {
    const myKhuIds = allKhu
      .filter((k) => Number(k.MaND) === maND)
      .map((k) => Number(k.MaKhu));
    const allowedRoomIds = allRooms
      .filter((r) => myKhuIds.includes(Number(r.MaKhu)))
      .map((r) => Number(r.MaPhong));
    return {
      allowedRoomIds,
      allRooms: allRooms.filter((r) => myKhuIds.includes(Number(r.MaKhu))),
      allKhu: allKhu.filter((k) => myKhuIds.includes(Number(k.MaKhu))),
    };
  }

  const [myRoomRows] = await db.execute(
    `SELECT DISTINCT hdt.MaPhong
     FROM ChiTietHopDongThue ct
     INNER JOIN HopDongThue hdt ON ct.MaHDT = hdt.MaHDT
     WHERE ct.MaND = ?`,
    [maND]
  );
  const myRoomIds = myRoomRows.map((r) => Number(r.MaPhong));

  return {
    allowedRoomIds: myRoomIds,
    allRooms: allRooms.filter((r) => myRoomIds.includes(Number(r.MaPhong))),
    allKhu,
  };
}

// Hàm tạo chữ ký HMAC-SHA256 cho PayOS Create Payment Link (Nhận checksumKey động)
function createPayOSSignature(
  { amount, cancelUrl, description, orderCode, returnUrl },
  checksumKey = ENV_PAYOS_CHECKSUM_KEY
) {
  const dataStr = `amount=${amount}&cancelUrl=${cancelUrl}&description=${description}&orderCode=${orderCode}&returnUrl=${returnUrl}`;
  return crypto
    .createHmac('sha256', checksumKey)
    .update(dataStr)
    .digest('hex');
}

// Hàm xác thực chữ ký Webhook từ PayOS gửi về (Nhận checksumKey động)
function verifyPayOSWebhookSignature(
  webhookBody,
  checksumKey = ENV_PAYOS_CHECKSUM_KEY
) {
  if (
    !checksumKey ||
    !webhookBody ||
    !webhookBody.data ||
    !webhookBody.signature
  ) {
    return false;
  }
  const dataObj = webhookBody.data;
  const sortedKeys = Object.keys(dataObj).sort();
  const queryString = sortedKeys
    .map((key) => {
      let val = dataObj[key];
      if (
        val === null ||
        val === undefined ||
        val === 'undefined' ||
        val === 'null'
      ) {
        val = '';
      } else if (typeof val === 'object') {
        val = JSON.stringify(val);
      }
      return `${key}=${val}`;
    })
    .join('&');

  const computedSig = crypto
    .createHmac('sha256', checksumKey)
    .update(queryString)
    .digest('hex');

  return isTimingSafeEqualHex(computedSig, String(webhookBody.signature));
}

// Nhận diện giao dịch được sinh tự động từ PayOS (không phải yêu cầu duyệt tay)
function isPayOSAutoTransaction(tt) {
  if (!tt) return false;
  if (
    tt.OrderCode !== null &&
    tt.OrderCode !== undefined &&
    String(tt.OrderCode).trim() !== ''
  ) {
    return true;
  }
  if (tt.GhiChu && /\[PAYOS:\d+\]/.test(String(tt.GhiChu))) {
    return true;
  }
  return false;
}

// Hàm gọi API hủy đơn PayOS cũ an toàn (Bỏ qua lỗi nếu đơn đã hết hạn/đã hủy/đã thanh toán)
async function cancelPayOSOrderSafe(
  orderCode,
  clientId,
  apiKey,
  cancellationReason = 'Cập nhật công nợ hóa đơn'
) {
  if (!orderCode || !clientId || !apiKey) return;
  try {
    await fetch(
      `https://api-merchant.payos.vn/v2/payment-requests/${orderCode}/cancel`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-client-id': clientId,
          'x-api-key': apiKey,
        },
        body: JSON.stringify({ cancellationReason }),
      }
    );
  } catch (err) {
    logServerWarn(
      'ThanhToanController.cancelPayOSOrderSafe',
      null,
      'PAYOS_CANCEL_FAILED',
      { orderCode, errorMessage: err?.message || String(err) }
    );
  }
}

// Hủy tất cả mã QR PayOS đang chờ của 1 hóa đơn (gọi khi chủ trọ thu tiền mặt hoặc duyệt thanh toán thủ công)
async function cancelAndCleanupPendingPayOSForInvoice(
  maHD,
  reason = 'Công nợ hóa đơn đã thay đổi'
) {
  const existingList = await ThanhToanModel.getByMaHD(maHD);
  const pendingPayOSList = existingList.filter(
    (item) =>
      item.PhuongThuc === 'ChuyenKhoan' &&
      item.TrangThai === 'ChoXacNhan' &&
      isPayOSAutoTransaction(item)
  );

  if (pendingPayOSList.length === 0) return;

  const rawThongTinNH = await ThongTinThanhToanModel.getPrimary();
  const { clientId, apiKey } = resolvePayOSCredentials(rawThongTinNH);

  for (const item of pendingPayOSList) {
    const oc = extractOrderCode(
      item.OrderCode ?? item.orderCode,
      item.GhiChu,
      item.MinhChung
    );
    if (oc) {
      await cancelPayOSOrderSafe(oc, clientId, apiKey, reason);
    }
  }

  await ThanhToanModel.cleanupDuplicatePendingPayOS(maHD, null);
}

// Hàm đồng bộ lại cột TienDaTra trong bảng HoaDon an toàn
async function syncHoaDonTienDaTra(maHD) {
  const hoaDon = await HoaDonModel.getById(maHD);
  if (!hoaDon) return null;
  const totalPaid = await ThanhToanModel.getTotalPaidByMaHD(maHD);

  if (typeof HoaDonModel.updateTienDaTra === 'function') {
    await HoaDonModel.updateTienDaTra(maHD, totalPaid);
  } else {
    await db.execute(`UPDATE HoaDon SET TienDaTra = ? WHERE MaHD = ?`, [
      Number(totalPaid) || 0,
      Number(maHD),
    ]);
  }

  if (
    Number(totalPaid) >= Number(hoaDon.TongTien) &&
    Number(hoaDon.TongTien) > 0
  ) {
    await ThanhToanModel.cleanupDuplicatePendingPayOS(maHD, null);
  }

  return totalPaid;
}

// Đồng bộ toàn bộ các lần chuyển khoản (đủ hoặc thiếu / nhiều đợt) của 1 orderCode từ dữ liệu PayOS
async function syncPayOSOrderTransactions(maHD, orderCode, payosData) {
  const status = String(payosData?.status || 'PENDING').toUpperCase();
  const orderAmount = Math.round(Number(payosData?.amount || 0));
  const amountPaid = Math.round(Number(payosData?.amountPaid || 0));
  const amountRemaining = Math.max(
    0,
    Math.round(
      payosData?.amountRemaining !== undefined
        ? Number(payosData.amountRemaining)
        : orderAmount - amountPaid
    )
  );

  const transactions = Array.isArray(payosData?.transactions)
    ? payosData.transactions
    : [];

  let newlyRecordedCount = 0;
  let newlyRecordedAmount = 0;
  let lastAtomicResult = null;

  if (transactions.length > 0) {
    for (let i = 0; i < transactions.length; i++) {
      const tx = transactions[i];
      const txAmount = Math.round(Number(tx?.amount || 0));
      if (txAmount <= 0) continue;

      const txRef =
        tx?.reference ||
        `PAYOS-${orderCode}-${txAmount}-${tx?.transactionDateTime || i + 1}`;
      const isLastTxAndOrderPaid =
        status === 'PAID' && i === transactions.length - 1;

      const atomicRes = await ThanhToanModel.recordPayOSTransactionAtomic({
        maHD,
        orderCode,
        amount: txAmount,
        reference: txRef,
        isOrderFullyPaid: isLastTxAndOrderPaid,
        orderAmountRemaining: isLastTxAndOrderPaid ? 0 : amountRemaining,
      });

      lastAtomicResult = atomicRes;
      if (atomicRes?.inserted) {
        newlyRecordedCount += 1;
        newlyRecordedAmount += txAmount;
      }
    }
  } else if (amountPaid > 0) {
    const fallbackRef = `PAYOS-${orderCode}-PAID-${amountPaid}`;
    const atomicRes = await ThanhToanModel.recordPayOSTransactionAtomic({
      maHD,
      orderCode,
      amount: amountPaid,
      reference: fallbackRef,
      isOrderFullyPaid: status === 'PAID',
      orderAmountRemaining: amountRemaining,
    });
    lastAtomicResult = atomicRes;
    if (atomicRes?.inserted) {
      newlyRecordedCount += 1;
      newlyRecordedAmount += amountPaid;
    }
  }

  const hoaDon = await HoaDonModel.getById(maHD);
  const tongTien = Math.round(Number(hoaDon?.TongTien || 0));
  const totalPaid =
    lastAtomicResult?.totalPaid !== undefined
      ? lastAtomicResult.totalPaid
      : await syncHoaDonTienDaTra(maHD);

  const conNo = Math.max(0, tongTien - Number(totalPaid || 0));
  const tienThua = Math.max(0, Number(totalPaid || 0) - tongTien);

  return {
    status,
    orderAmount,
    amountPaid,
    amountRemaining,
    newlyRecordedCount,
    newlyRecordedAmount,
    totalPaid: Number(totalPaid || 0),
    tongTien,
    conNo,
    tienThua,
    isInvoiceFullyPaid: tongTien > 0 && Number(totalPaid || 0) >= tongTien,
  };
}

// Lấy mã OrderCode từ cột OrderCode hoặc trích xuất từ GhiChu / MinhChung
function extractOrderCode(orderCodeColumn, ghiChu, minhChung) {
  if (
    orderCodeColumn !== null &&
    orderCodeColumn !== undefined &&
    String(orderCodeColumn).trim() !== ''
  ) {
    const parsed = Number(orderCodeColumn);
    if (!Number.isNaN(parsed) && parsed > 0) return parsed;
  }
  if (ghiChu) {
    const match = String(ghiChu).match(/\[PAYOS:(\d+)\]/);
    if (match) return Number(match[1]);
  }
  if (minhChung && /^\d+$/.test(String(minhChung).trim())) {
    return Number(String(minhChung).trim());
  }
  return null;
}

const ThanhToanController = {
  // 1. GET /api/thanh-toan/thong-tin
  getThongTinThanhToan: async (req, res) => {
    try {
      const currentUser = await getCurrentUserFromDB(req);
      const canEdit = isLandlordRole(currentUser);
      const primary = await ThongTinThanhToanModel.getPrimary();
      const allList = await ThongTinThanhToanModel.getAll();

      return res.status(200).json({
        success: true,
        data: sanitizeThongTinNH(primary, canEdit),
        list: allList.map((item) => sanitizeThongTinNH(item, canEdit)),
        canEdit,
      });
    } catch (error) {
      logServerError('ThanhToanController.getThongTinThanhToan', req, error);
      return res.status(500).json({
        success: false,
        message: GENERIC_SERVER_ERROR_MESSAGE,
      });
    }
  },

  // 2. PUT /api/thanh-toan/thong-tin (Hỗ trợ cập nhật cả STK lẫn bộ 3 khóa PayOS)
  updateThongTinThanhToan: async (req, res) => {
    try {
      const currentUser = await getCurrentUserFromDB(req);
      if (!isLandlordRole(currentUser)) {
        return res.status(403).json({
          success: false,
          message:
            'Chỉ Chủ trọ mới có quyền cập nhật thông tin thanh toán!',
        });
      }

      const {
        MaTTTT,
        MaTT,
        TenNganHang,
        STK,
        ChuTaiKhoan,
        PayosClientId,
        PayosApiKey,
        PayosChecksumKey,
      } = req.body || {};

      if (!TenNganHang || !STK || !ChuTaiKhoan) {
        return res.status(400).json({
          success: false,
          message:
            'Vui lòng nhập đầy đủ Tên ngân hàng, Số tài khoản và Chủ tài khoản.',
        });
      }

      const cId =
        PayosClientId !== undefined ? String(PayosClientId).trim() : undefined;
      const aKey =
        PayosApiKey !== undefined ? String(PayosApiKey).trim() : undefined;
      const csKey =
        PayosChecksumKey !== undefined
          ? String(PayosChecksumKey).trim()
          : undefined;

      const hasAnyKey = Boolean(cId || aKey || csKey);
      const hasAllKeys = Boolean(cId && aKey && csKey);

      if (hasAnyKey && !hasAllKeys) {
        return res.status(400).json({
          success: false,
          message:
            'Nếu cấu hình liên kết PayOS mới, vui lòng nhập đầy đủ cả 3 khóa: Client ID, API Key và Checksum Key (hoặc để trống cả 3 để dùng cấu hình mặc định)!',
        });
      }

      const targetInfoId = MaTTTT ?? MaTT;
      const existing = targetInfoId
        ? await ThongTinThanhToanModel.getById(targetInfoId)
        : await ThongTinThanhToanModel.getPrimary();

      if (existing) {
        const existingId = existing.MaTTTT ?? existing.MaTT;
        await ThongTinThanhToanModel.update(existingId, {
          TenNganHang,
          STK,
          ChuTaiKhoan,
          PayosClientId: cId,
          PayosApiKey: aKey,
          PayosChecksumKey: csKey,
        });
      } else {
        await ThongTinThanhToanModel.create({
          MaND: currentUser.MaND || 1,
          TenNganHang,
          STK,
          ChuTaiKhoan,
          PayosClientId: cId || null,
          PayosApiKey: aKey || null,
          PayosChecksumKey: csKey || null,
        });
      }

      // Chỉ xóa các giao dịch QR PayOS tự động đang chờ (giữ nguyên yêu cầu chuyển khoản thủ công)
      try {
        await db.execute(
          `DELETE FROM ThanhToan
           WHERE PhuongThuc = 'ChuyenKhoan'
             AND TrangThai = 'ChoXacNhan'
             AND (OrderCode IS NOT NULL OR GhiChu LIKE '%[PAYOS:%')`
        );
      } catch (cleanupErr) {
        logServerWarn(
          'ThanhToanController.updateThongTinThanhToan.cleanup',
          req,
          'CLEANUP_PENDING_PAYOS_FAILED',
          { errorMessage: cleanupErr?.message }
        );
      }

      const updated = await ThongTinThanhToanModel.getPrimary();
      return res.status(200).json({
        success: true,
        message:
          'Cập nhật thông tin tài khoản nhận thanh toán & cấu hình PayOS thành công!',
        data: sanitizeThongTinNH(updated, true),
      });
    } catch (error) {
      logServerError('ThanhToanController.updateThongTinThanhToan', req, error);
      return res.status(500).json({
        success: false,
        message: GENERIC_SERVER_ERROR_MESSAGE,
      });
    }
  },

  // 3. GET /api/thanh-toan/tong-hop
  getDanhSachVaLichSu: async (req, res) => {
    try {
      const currentUser = await getCurrentUserFromDB(req);
      if (!currentUser) {
        return res.status(401).json({
          success: false,
          message: 'Vui lòng đăng nhập để xem thông tin thanh toán.',
        });
      }

      const { allowedRoomIds, allRooms, allKhu } =
        await getAccessibleRoomsAndKhu(currentUser);
      const rawThongTinNH = await ThongTinThanhToanModel.getPrimary();
      const canEditPaymentInfo = isLandlordRole(currentUser);
      const thongTinNH = sanitizeThongTinNH(rawThongTinNH, false);

      if (allowedRoomIds.length === 0) {
        return res.status(200).json({
          success: true,
          data: {
            thongTinThanhToan: thongTinNH,
            canEditPaymentInfo,
            khuTroList: allKhu,
            hoaDonList: [],
            lichSuThanhToan: [],
          },
        });
      }

      const hoaDons = await HoaDonModel.getByRoomIds(allowedRoomIds);
      const maHDList = hoaDons.map((hd) => Number(hd.MaHD));
      const [thanhToans, [repRows]] = await Promise.all([
        ThanhToanModel.getByMaHDList(maHDList),
        db.execute(
          `SELECT hdt.MaHDT, hdt.MaPhong, ct.MaND, COALESCE(ttcn.HoTen, nd.TenTK) AS HoTen, ttcn.SDT, ct.VaiTro
           FROM HopDongThue hdt
           INNER JOIN ChiTietHopDongThue ct ON hdt.MaHDT = ct.MaHDT
           INNER JOIN NguoiDung nd ON ct.MaND = nd.MaND
           LEFT JOIN ThongTinCaNhan ttcn ON nd.MaND = ttcn.MaND
           WHERE hdt.TrangThai = 'ConHieuLuc' AND ct.NgayDi IS NULL
           ORDER BY CASE WHEN ct.VaiTro = 'DaiDien' THEN 0 ELSE 1 END`
        ),
      ]);

      const approverMap = await buildApproverNameMap(thanhToans);

      const contractTenantMap = new Map();
      const roomTenantMap = new Map();
      repRows.forEach((row) => {
        const info = {
          MaND: row.MaND,
          HoTen: row.HoTen || 'Khách',
          SDT: safeDecrypt(row.SDT),
        };
        const maHDT = Number(row.MaHDT);
        const maP = Number(row.MaPhong);
        if (!contractTenantMap.has(maHDT)) contractTenantMap.set(maHDT, info);
        if (!roomTenantMap.has(maP)) roomTenantMap.set(maP, info);
      });

      const roomMap = new Map(allRooms.map((r) => [Number(r.MaPhong), r]));
      const khuMap = new Map(allKhu.map((k) => [Number(k.MaKhu), k]));
      const hoaDonMap = new Map();

      const enrichedHoaDons = hoaDons.map((hd) => {
        const room = roomMap.get(Number(hd.MaPhong));
        const khu = room ? khuMap.get(Number(room.MaKhu)) : null;
        const tenant =
          contractTenantMap.get(Number(hd.MaHDT)) ||
          roomTenantMap.get(Number(hd.MaPhong));

        const tongTien = Number(hd.TongTien) || 0;
        const tienDaTra = Number(hd.TienDaTra) || 0;
        const conNo = Math.max(0, tongTien - tienDaTra);
        const tienThua = Math.max(0, tienDaTra - tongTien);

        const gdCuaHD = thanhToans.filter(
          (tt) => Number(tt.MaHD) === Number(hd.MaHD)
        );
        const coChoXacNhan = gdCuaHD.some(
          (tt) =>
            (tt.TrangThai === 'ChoXacNhan' ||
              tt.TrangThai === 0 ||
              tt.TrangThai === '0') &&
            !isPayOSAutoTransaction(tt)
        );

        let trangThaiThanhToan = 'ChuaThanhToan';
        if (tienDaTra >= tongTien && tongTien > 0) {
          trangThaiThanhToan = 'DaThanhToan';
        } else if (tienDaTra > 0 && tienDaTra < tongTien) {
          trangThaiThanhToan = 'MotPhan';
        }

        const item = {
          ...hd,
          TongTien: tongTien,
          TienDaTra: tienDaTra,
          ConNo: conNo,
          TienThua: tienThua,
          TrangThaiThanhToan: trangThaiThanhToan,
          CoGiaoDichChoXacNhan: coChoXacNhan,
          MaKhu: room ? Number(room.MaKhu) : null,
          TenPhong: room?.TenPhong || '',
          TenKhu: khu?.TenKhu || '',
          TenKhachThue: tenant?.HoTen || 'Chưa gắn khách',
          SDTKhachThue: tenant?.SDT || '',
        };
        hoaDonMap.set(Number(hd.MaHD), item);
        return item;
      });

      const enrichedThanhToans = thanhToans.map((tt) => {
        const hdInfo = hoaDonMap.get(Number(tt.MaHD));
        const resolvedOrderCode = extractOrderCode(
          tt.OrderCode ?? tt.orderCode,
          tt.GhiChu,
          tt.MinhChung
        );
        const isAuto = isPayOSAutoTransaction(tt);
        return {
          ...tt,
          SoTien: Number(tt.SoTien) || 0,
          TenNguoiXacNhan: tt.NguoiXacNhan
            ? approverMap.get(Number(tt.NguoiXacNhan)) || null
            : isAuto && tt.TrangThai === 'ThanhCong'
              ? 'Hệ thống PayOS'
              : null,
          MaPhong: hdInfo?.MaPhong || null,
          MaKhu: hdInfo?.MaKhu || null,
          TenPhong: hdInfo?.TenPhong || '',
          TenKhu: hdInfo?.TenKhu || '',
          TenKhachThue: hdInfo?.TenKhachThue || '',
          NgayTinhHoaDon: hdInfo?.NgayTinh || '',
          TongTienHoaDon: hdInfo?.TongTien || 0,
          OrderCode: resolvedOrderCode,
          orderCode: resolvedOrderCode,
          isPayOSAuto: isAuto,
        };
      });

      return res.status(200).json({
        success: true,
        data: {
          thongTinThanhToan: thongTinNH,
          canEditPaymentInfo,
          khuTroList: allKhu,
          hoaDonList: enrichedHoaDons,
          lichSuThanhToan: enrichedThanhToans,
        },
      });
    } catch (error) {
      logServerError('ThanhToanController.getDanhSachVaLichSu', req, error);
      return res.status(500).json({
        success: false,
        message: GENERIC_SERVER_ERROR_MESSAGE,
      });
    }
  },

  // 4. GET /api/thanh-toan/hoa-don/:maHD
  getChiTietThanhToanHoaDon: async (req, res) => {
    try {
      const currentUser = await getCurrentUserFromDB(req);
      if (!currentUser) {
        return res.status(401).json({
          success: false,
          message: 'Vui lòng đăng nhập.',
        });
      }

      const maHD = Number(req.params.maHD);
      if (!Number.isInteger(maHD) || maHD <= 0) {
        return res.status(400).json({
          success: false,
          message: 'Thông tin hóa đơn không hợp lệ.',
        });
      }

      const hoaDon = await HoaDonModel.getById(maHD);
      if (!hoaDon) {
        logServerWarn(
          'ThanhToanController.getChiTietThanhToanHoaDon',
          req,
          'INVOICE_NOT_FOUND',
          { maHD }
        );
        return res.status(404).json({
          success: false,
          message: GENERIC_INVOICE_ACCESS_ERROR,
        });
      }

      const { allowedRoomIds, allRooms, allKhu } =
        await getAccessibleRoomsAndKhu(currentUser);
      if (!allowedRoomIds.includes(Number(hoaDon.MaPhong))) {
        logServerWarn(
          'ThanhToanController.getChiTietThanhToanHoaDon',
          req,
          'FORBIDDEN_ROOM',
          { maHD, maPhong: hoaDon.MaPhong }
        );
        return res.status(404).json({
          success: false,
          message: GENERIC_INVOICE_ACCESS_ERROR,
        });
      }

      const room = allRooms.find(
        (r) => Number(r.MaPhong) === Number(hoaDon.MaPhong)
      );
      const khu = room
        ? allKhu.find((k) => Number(k.MaKhu) === Number(room.MaKhu))
        : null;

      const [hdRows] = await db.execute(
        `SELECT hdt.MaHDT, COALESCE(ttcn.HoTen, nd.TenTK) AS TenKhachThue, ttcn.SDT
         FROM HopDongThue hdt
         LEFT JOIN ChiTietHopDongThue ct ON hdt.MaHDT = ct.MaHDT AND ct.NgayDi IS NULL
         LEFT JOIN NguoiDung nd ON ct.MaND = nd.MaND
         LEFT JOIN ThongTinCaNhan ttcn ON nd.MaND = ttcn.MaND
         WHERE hdt.MaPhong = ?
         ORDER BY CASE WHEN hdt.MaHDT = ? THEN 0 ELSE 1 END,
                  CASE WHEN hdt.TrangThai = 'ConHieuLuc' THEN 0 ELSE 1 END,
                  CASE WHEN ct.VaiTro = 'DaiDien' THEN 0 ELSE 1 END,
                  hdt.MaHDT DESC
         LIMIT 1`,
        [Number(hoaDon.MaPhong), Number(hoaDon.MaHDT || 0)]
      );
      const hopDongInfo = hdRows[0] || null;

      const [lichSu, rawThongTinNH] = await Promise.all([
        ThanhToanModel.getByMaHD(maHD),
        ThongTinThanhToanModel.getPrimary(),
      ]);
      const approverMap = await buildApproverNameMap(lichSu);
      const thongTinNH = sanitizeThongTinNH(rawThongTinNH, false);

      const tongTien = Number(hoaDon.TongTien) || 0;
      const tienDaTra = Number(hoaDon.TienDaTra) || 0;
      const conNo = Math.max(0, tongTien - tienDaTra);
      const tienThua = Math.max(0, tienDaTra - tongTien);

      return res.status(200).json({
        success: true,
        data: {
          hoaDon: {
            ...hoaDon,
            TongTien: tongTien,
            TienDaTra: tienDaTra,
            ConNo: conNo,
            TienThua: tienThua,
            TenPhong: room?.TenPhong || '',
            TenKhu: khu?.TenKhu || '',
            MaHDT: hopDongInfo?.MaHDT || hoaDon.MaHDT || null,
            TenKhachThue: hopDongInfo?.TenKhachThue || 'Khách thuê phòng',
            SDTKhachThue: safeDecrypt(hopDongInfo?.SDT),
          },
          thongTinThanhToan: thongTinNH,
          lichSuThanhToan: lichSu.map((tt) => {
            const resolvedOrderCode = extractOrderCode(
              tt.OrderCode ?? tt.orderCode,
              tt.GhiChu,
              tt.MinhChung
            );
            const isAuto = isPayOSAutoTransaction(tt);
            return {
              ...tt,
              SoTien: Number(tt.SoTien) || 0,
              TenNguoiXacNhan: tt.NguoiXacNhan
                ? approverMap.get(Number(tt.NguoiXacNhan)) || null
                : isAuto && tt.TrangThai === 'ThanhCong'
                  ? 'Hệ thống PayOS'
                  : null,
              OrderCode: resolvedOrderCode,
              orderCode: resolvedOrderCode,
              isPayOSAuto: isAuto,
            };
          }),
        },
      });
    } catch (error) {
      logServerError(
        'ThanhToanController.getChiTietThanhToanHoaDon',
        req,
        error
      );
      return res.status(500).json({
        success: false,
        message: GENERIC_SERVER_ERROR_MESSAGE,
      });
    }
  },

  // 5. POST /api/thanh-toan/tao-link-payos (Giữ nguyên 100% logic thanh toán tự động & nội dung chuyển khoản)
  taoLinkChuyenKhoanPayOS: async (req, res) => {
    try {
      const currentUser = await getCurrentUserFromDB(req);
      if (!currentUser) {
        return res.status(401).json({
          success: false,
          message: 'Vui lòng đăng nhập.',
        });
      }

      const { MaHD, SoTien, forceNew = false } = req.body || {};
      const maHDNum = Number(MaHD);
      if (!Number.isInteger(maHDNum) || maHDNum <= 0) {
        return res.status(400).json({
          success: false,
          message: 'Thông tin hóa đơn không hợp lệ.',
        });
      }

      let hoaDon = await HoaDonModel.getById(maHDNum);
      if (!hoaDon) {
        logServerWarn(
          'ThanhToanController.taoLinkChuyenKhoanPayOS',
          req,
          'INVOICE_NOT_FOUND',
          { maHD: maHDNum }
        );
        return res.status(404).json({
          success: false,
          message: GENERIC_INVOICE_ACCESS_ERROR,
        });
      }

      const { allowedRoomIds, allRooms } = await getAccessibleRoomsAndKhu(
        currentUser
      );
      if (!allowedRoomIds.includes(Number(hoaDon.MaPhong))) {
        logServerWarn(
          'ThanhToanController.taoLinkChuyenKhoanPayOS',
          req,
          'FORBIDDEN_ROOM',
          { maHD: maHDNum, maPhong: hoaDon.MaPhong }
        );
        return res.status(404).json({
          success: false,
          message: GENERIC_INVOICE_ACCESS_ERROR,
        });
      }

      const rawThongTinNH = await ThongTinThanhToanModel.getPrimary();
      const { clientId, apiKey, checksumKey } =
        resolvePayOSCredentials(rawThongTinNH);
      const thongTinNH = sanitizeThongTinNH(rawThongTinNH, false);

      // Bước 1: Kiểm tra và đồng bộ mọi giao dịch PayOS ChoXacNhan hiện có trước khi tạo mã mới
      const existingList = await ThanhToanModel.getByMaHD(hoaDon.MaHD);
      const pendingPayOSList = existingList.filter(
        (item) =>
          item.PhuongThuc === 'ChuyenKhoan' &&
          item.TrangThai === 'ChoXacNhan' &&
          isPayOSAutoTransaction(item)
      );

      let reusableMaTT = null;
      let existingOrderToReuse = null;

      if (pendingPayOSList.length > 0) {
        const latestPending = pendingPayOSList[0];
        reusableMaTT = latestPending.MaTT;

        if (pendingPayOSList.length > 1) {
          await ThanhToanModel.cleanupDuplicatePendingPayOS(
            hoaDon.MaHD,
            reusableMaTT
          );
        }

        const existingOrderCode = extractOrderCode(
          latestPending.OrderCode ?? latestPending.orderCode,
          latestPending.GhiChu,
          latestPending.MinhChung
        );

        if (existingOrderCode && clientId && apiKey) {
          try {
            const checkRes = await fetch(
              `https://api-merchant.payos.vn/v2/payment-requests/${existingOrderCode}`,
              {
                method: 'GET',
                headers: {
                  'x-client-id': clientId,
                  'x-api-key': apiKey,
                },
              }
            );
            const checkJson = await checkRes.json();

            if (checkJson?.code === '00' && checkJson?.data) {
              if (
                checkJson.data.status === 'PAID' ||
                Number(checkJson.data.amountPaid || 0) > 0 ||
                (Array.isArray(checkJson.data.transactions) &&
                  checkJson.data.transactions.length > 0)
              ) {
                await syncPayOSOrderTransactions(
                  hoaDon.MaHD,
                  existingOrderCode,
                  checkJson.data
                );
                hoaDon = await HoaDonModel.getById(maHDNum);
              }

              if (
                checkJson.data.status === 'PENDING' &&
                Number(checkJson.data.amountPaid || 0) === 0
              ) {
                existingOrderToReuse = {
                  maTT: reusableMaTT,
                  orderCode: existingOrderCode,
                  amount: Number(checkJson.data.amount || latestPending.SoTien),
                  data: checkJson.data,
                };
              }
            }
          } catch (err) {
            logServerWarn(
              'ThanhToanController.taoLinkChuyenKhoanPayOS.checkExisting',
              req,
              'CHECK_EXISTING_PAYOS_FAILED',
              { existingOrderCode, errorMessage: err?.message }
            );
          }
        }
      }

      const conNo = Math.max(
        0,
        Math.round(Number(hoaDon.TongTien) - Number(hoaDon.TienDaTra))
      );
      if (conNo <= 0) {
        await ThanhToanModel.cleanupDuplicatePendingPayOS(hoaDon.MaHD, null);
        return res.status(400).json({
          success: false,
          message: 'Hóa đơn này đã được thanh toán đủ!',
        });
      }

      let soTienThanhToan = conNo;
      if (
        SoTien !== undefined &&
        SoTien !== null &&
        String(SoTien).trim() !== ''
      ) {
        const requested = Math.round(Number(SoTien));
        if (!Number.isFinite(requested) || requested <= 0) {
          return res.status(400).json({
            success: false,
            message: 'Số tiền tạo mã QR phải lớn hơn 0!',
          });
        }
        if (requested > conNo) {
          return res.status(400).json({
            success: false,
            message: `Số tiền tạo mã QR không được vượt quá số tiền còn nợ (${conNo.toLocaleString('vi-VN')} đ)!`,
          });
        }
        if (requested < MIN_PAYOS_AMOUNT && conNo >= MIN_PAYOS_AMOUNT) {
          return res.status(400).json({
            success: false,
            message: `Số tiền thanh toán trực tuyến tối thiểu là ${MIN_PAYOS_AMOUNT.toLocaleString('vi-VN')} đ!`,
          });
        }
        soTienThanhToan = requested;
      }

      const room = allRooms.find(
        (r) => Number(r.MaPhong) === Number(hoaDon.MaPhong)
      );
      const tenPhong = (room?.TenPhong || `P${hoaDon.MaPhong}`).replace(
        /[^a-zA-Z0-9]/g,
        ''
      );

      let maHDT = hoaDon.MaHDT || null;
      if (!maHDT) {
        const [hdRows] = await db.execute(
          `SELECT MaHDT FROM HopDongThue WHERE MaPhong = ? ORDER BY CASE WHEN TrangThai = 'ConHieuLuc' THEN 0 ELSE 1 END, MaHDT DESC LIMIT 1`,
          [Number(hoaDon.MaPhong)]
        );
        maHDT = hdRows[0]?.MaHDT || null;
      }

      const rawDesc = maHDT
        ? `HDT${maHDT} HD${hoaDon.MaHD} ${tenPhong}`
        : `HD${hoaDon.MaHD} ${tenPhong}`;
      const description = rawDesc.replace(/[^a-zA-Z0-9 ]/g, '').slice(0, 25);

      if (
        !forceNew &&
        existingOrderToReuse &&
        existingOrderToReuse.amount === soTienThanhToan
      ) {
        const d = existingOrderToReuse.data;
        return res.status(200).json({
          success: true,
          message: 'Đã tải mã QR PayOS của hợp đồng & hóa đơn',
          data: {
            MaTT: existingOrderToReuse.maTT,
            MaHD: hoaDon.MaHD,
            MaHDT: maHDT,
            OrderCode: existingOrderToReuse.orderCode,
            orderCode: existingOrderToReuse.orderCode,
            amount: soTienThanhToan,
            description: d.description || description,
            checkoutUrl: `https://pay.payos.vn/web/${d.id}`,
            qrCode: d.qrCode || null,
            accountNumber: d.accountNumber || thongTinNH?.STK || '0931493785',
            accountName:
              d.accountName || thongTinNH?.ChuTaiKhoan || 'TRAN TUAN NGHIA',
            bin: d.bin || '970422',
            thongTinNganHang: thongTinNH,
            payosCreated: true,
          },
        });
      }

      if (existingOrderToReuse) {
        await cancelPayOSOrderSafe(
          existingOrderToReuse.orderCode,
          clientId,
          apiKey,
          'Tạo mã QR mới với số tiền cập nhật'
        );
      }

      let targetPendingMaTT = null;
      if (reusableMaTT) {
        const refreshed = await ThanhToanModel.getById(reusableMaTT);
        if (refreshed && refreshed.TrangThai === 'ChoXacNhan') {
          targetPendingMaTT = refreshed.MaTT;
        }
      }

      const orderCode = Number(
        `${hoaDon.MaHD}${Date.now().toString().slice(-7)}`
      );
      const clientUrl =
        process.env.CLIENT_URL || 'https://thexomtro.vercel.app';
      const returnUrl = `${clientUrl}/chuTro/thanhToan/xacNhan/${hoaDon.MaHD}?tab=qr&payos=success&orderCode=${orderCode}`;
      const cancelUrl = `${clientUrl}/chuTro/thanhToan/xacNhan/${hoaDon.MaHD}?tab=qr&payos=cancel`;

      let maTT = targetPendingMaTT;
      if (maTT) {
        await ThanhToanModel.updateStatus(maTT, {
          TrangThai: 'ChoXacNhan',
          SoTien: soTienThanhToan,
          OrderCode: orderCode,
          MinhChung: String(orderCode),
          GhiChu: `[PAYOS:${orderCode}] Tự động xác thực ${description}`,
          NgayTT: true,
        });
      } else {
        maTT = await ThanhToanModel.create({
          MaHD: hoaDon.MaHD,
          SoTien: soTienThanhToan,
          PhuongThuc: 'ChuyenKhoan',
          OrderCode: orderCode,
          MinhChung: String(orderCode),
          GhiChu: `[PAYOS:${orderCode}] Tự động xác thực ${description}`,
          TrangThai: 'ChoXacNhan',
        });
      }

      const signature = createPayOSSignature(
        {
          amount: soTienThanhToan,
          cancelUrl,
          description,
          orderCode,
          returnUrl,
        },
        checksumKey
      );

      const response = await fetch(
        'https://api-merchant.payos.vn/v2/payment-requests',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-client-id': clientId,
            'x-api-key': apiKey,
          },
          body: JSON.stringify({
            orderCode,
            amount: soTienThanhToan,
            description,
            cancelUrl,
            returnUrl,
            signature,
          }),
        }
      );

      const payosResult = await response.json();

      if (payosResult && payosResult.code === '00' && payosResult.data) {
        return res.status(200).json({
          success: true,
          message: 'Đã tạo mã QR chuyển khoản tự động PayOS!',
          data: {
            MaTT: maTT,
            MaHD: hoaDon.MaHD,
            MaHDT: maHDT,
            OrderCode: orderCode,
            orderCode,
            amount: payosResult.data.amount || soTienThanhToan,
            description: payosResult.data.description || description,
            checkoutUrl: payosResult.data.checkoutUrl,
            qrCode: payosResult.data.qrCode,
            accountNumber:
              payosResult.data.accountNumber ||
              thongTinNH?.STK ||
              '0931493785',
            accountName:
              payosResult.data.accountName ||
              thongTinNH?.ChuTaiKhoan ||
              'TRAN TUAN NGHIA',
            bin: payosResult.data.bin || '970422',
            thongTinNganHang: thongTinNH,
            payosCreated: true,
          },
        });
      }

      // Ghi đầy đủ chi tiết từ chối của PayOS lên Render Logs, trả thông báo chung cho client
      logServerError(
        'ThanhToanController.taoLinkChuyenKhoanPayOS.payosRejected',
        req,
        new Error(`PayOS rejected payment link: ${payosResult?.desc || response.status}`),
        {
          maHD: hoaDon.MaHD,
          orderCode,
          httpStatus: response.status,
          payosCode: payosResult?.code || null,
          payosDesc: payosResult?.desc || null,
        }
      );

      return res.status(200).json({
        success: true,
        message: 'Đã khởi tạo thông tin chuyển khoản dự phòng.',
        data: {
          MaTT: maTT,
          MaHD: hoaDon.MaHD,
          MaHDT: maHDT,
          OrderCode: orderCode,
          orderCode,
          amount: soTienThanhToan,
          description,
          checkoutUrl: null,
          qrCode: null,
          accountNumber: thongTinNH?.STK || '0931493785',
          accountName: thongTinNH?.ChuTaiKhoan || 'TRAN TUAN NGHIA',
          bin: '970422',
          thongTinNganHang: thongTinNH,
          payosCreated: false,
          payosNote: GENERIC_PAYOS_FALLBACK_NOTE,
        },
      });
    } catch (error) {
      logServerError(
        'ThanhToanController.taoLinkChuyenKhoanPayOS',
        req,
        error
      );
      return res.status(500).json({
        success: false,
        message: GENERIC_SERVER_ERROR_MESSAGE,
      });
    }
  },

  // 6. POST /api/thanh-toan/webhook (Giữ nguyên 100% logic xác thực tự động PayOS)
  handlePayOSWebhook: async (req, res) => {
    try {
      const body = req.body || {};

      if (
        !body.data ||
        Number(body.data.orderCode) === 123 ||
        body.data.description === 'VQRIO123'
      ) {
        return res.status(200).json({
          error: 0,
          success: true,
          message: 'Ok',
          data: null,
        });
      }

      const { orderCode, reference, amount: webhookAmount } = body.data;
      if (!orderCode) {
        return res.status(200).json({ error: 0, success: true });
      }

      // Ưu tiên kiểm tra đơn đặt cọc giữ phòng
      const bookingCheck = await DatPhongController.xacNhanThanhToanCocTuDong(
        orderCode
      );
      if (bookingCheck?.found) {
        return res.status(200).json({
          error: 0,
          success: true,
          message: 'Ok',
          data: null,
        });
      }

      const rawThongTinNH = await ThongTinThanhToanModel.getPrimary();
      const { clientId, apiKey, checksumKey } =
        resolvePayOSCredentials(rawThongTinNH);

      const isSignatureValid =
        (verifyPayOSWebhookSignature(body, checksumKey) ||
          verifyPayOSWebhookSignature(body, ENV_PAYOS_CHECKSUM_KEY)) &&
        body.code === '00';

      let payosOrderData = null;
      if (clientId && apiKey) {
        try {
          const checkRes = await fetch(
            `https://api-merchant.payos.vn/v2/payment-requests/${orderCode}`,
            {
              method: 'GET',
              headers: {
                'x-client-id': clientId,
                'x-api-key': apiKey,
              },
            }
          );
          const checkJson = await checkRes.json();
          if (checkJson?.code === '00' && checkJson?.data) {
            payosOrderData = checkJson.data;
          }
        } catch (verifyErr) {
          logServerError(
            'ThanhToanController.handlePayOSWebhook.verifyApi',
            req,
            verifyErr,
            { orderCode }
          );
        }
      }

      const hasVerifiedPaymentFromAPI = Boolean(
        payosOrderData &&
          (payosOrderData.status === 'PAID' ||
            payosOrderData.status === 'UNDERPAID' ||
            Number(payosOrderData.amountPaid || 0) > 0)
      );

      if (!isSignatureValid && !hasVerifiedPaymentFromAPI) {
        logServerWarn(
          'ThanhToanController.handlePayOSWebhook',
          req,
          'INVALID_WEBHOOK_SIGNATURE',
          { orderCode, bodyCode: body.code || null }
        );
      }

      if (isSignatureValid || hasVerifiedPaymentFromAPI) {
        const giaoDich = await ThanhToanModel.findByPayOSOrderCode(orderCode);
        if (giaoDich) {
          if (payosOrderData && hasVerifiedPaymentFromAPI) {
            await syncPayOSOrderTransactions(
              giaoDich.MaHD,
              Number(orderCode),
              payosOrderData
            );
          } else if (isSignatureValid && Number(webhookAmount) > 0) {
            const receivedAmount = Math.round(Number(webhookAmount));
            const expectedAmount = Math.round(Number(giaoDich.SoTien || 0));
            const isFull =
              expectedAmount > 0 && receivedAmount >= expectedAmount;

            await ThanhToanModel.recordPayOSTransactionAtomic({
              maHD: giaoDich.MaHD,
              orderCode: Number(orderCode),
              amount: receivedAmount,
              reference: reference || `WEBHOOK-${orderCode}-${receivedAmount}`,
              isOrderFullyPaid: isFull,
              orderAmountRemaining: Math.max(0, expectedAmount - receivedAmount),
            });
          }
        } else {
          logServerWarn(
            'ThanhToanController.handlePayOSWebhook',
            req,
            'ORDER_NOT_FOUND',
            { orderCode }
          );
        }
      }

      return res.status(200).json({
        error: 0,
        success: true,
        message: 'Ok',
        data: null,
      });
    } catch (error) {
      logServerError('ThanhToanController.handlePayOSWebhook', req, error);
      return res.status(200).json({
        error: 0,
        success: true,
      });
    }
  },

  // 7. GET /api/thanh-toan/kiem-tra-payos/:maTT (Giữ nguyên 100% logic Polling PayOS)
  kiemTraTrangThaiPayOS: async (req, res) => {
    try {
      const maTT = Number(req.params.maTT);
      if (!Number.isInteger(maTT) || maTT <= 0) {
        return res.status(400).json({
          success: false,
          message: 'Thông tin giao dịch không hợp lệ.',
        });
      }

      const giaoDich = await ThanhToanModel.getById(maTT);
      if (!giaoDich) {
        logServerWarn(
          'ThanhToanController.kiemTraTrangThaiPayOS',
          req,
          'TX_NOT_FOUND',
          { maTT }
        );
        return res.status(404).json({
          success: false,
          message: GENERIC_TX_ACCESS_ERROR,
        });
      }

      const hoaDonHienTai = await HoaDonModel.getById(giaoDich.MaHD);
      if (!hoaDonHienTai) {
        logServerWarn(
          'ThanhToanController.kiemTraTrangThaiPayOS',
          req,
          'INVOICE_NOT_FOUND',
          { maTT, maHD: giaoDich.MaHD }
        );
        return res.status(404).json({
          success: false,
          message: GENERIC_TX_ACCESS_ERROR,
        });
      }

      // Kiểm tra phạm vi quyền truy cập nếu có thông tin phiên đăng nhập
      const currentUser = await getCurrentUserFromDB(req);
      if (currentUser) {
        const { allowedRoomIds } = await getAccessibleRoomsAndKhu(currentUser);
        if (!allowedRoomIds.includes(Number(hoaDonHienTai.MaPhong))) {
          logServerWarn(
            'ThanhToanController.kiemTraTrangThaiPayOS',
            req,
            'FORBIDDEN_ROOM',
            { maTT, maHD: giaoDich.MaHD, maPhong: hoaDonHienTai.MaPhong }
          );
          return res.status(404).json({
            success: false,
            message: GENERIC_TX_ACCESS_ERROR,
          });
        }
      }

      const tongTienHD = Math.round(Number(hoaDonHienTai?.TongTien || 0));

      if (giaoDich.TrangThai === 'ThanhCong') {
        const totalPaid = await syncHoaDonTienDaTra(giaoDich.MaHD);
        const conNo = Math.max(0, tongTienHD - Number(totalPaid || 0));
        return res.status(200).json({
          success: true,
          paid: true,
          partialPaid: conNo > 0,
          status: 'PAID',
          orderCode: extractOrderCode(
            giaoDich.OrderCode ?? giaoDich.orderCode,
            giaoDich.GhiChu,
            giaoDich.MinhChung
          ),
          tienDaTra: totalPaid,
          conNo,
          tienThua: Math.max(0, Number(totalPaid || 0) - tongTienHD),
          message:
            conNo > 0
              ? `Đã xác thực thanh toán một phần! Hóa đơn còn nợ ${conNo.toLocaleString('vi-VN')} đ.`
              : 'Giao dịch đã được xác thực thành công!',
        });
      }

      const orderCode = extractOrderCode(
        giaoDich.OrderCode ?? giaoDich.orderCode,
        giaoDich.GhiChu,
        giaoDich.MinhChung
      );
      if (!orderCode) {
        return res.status(200).json({
          success: true,
          paid: false,
          partialPaid: false,
          status: 'PENDING',
          tienDaTra: Number(hoaDonHienTai?.TienDaTra || 0),
          conNo: Math.max(
            0,
            tongTienHD - Number(hoaDonHienTai?.TienDaTra || 0)
          ),
        });
      }

      const rawThongTinNH = await ThongTinThanhToanModel.getPrimary();
      const { clientId, apiKey } = resolvePayOSCredentials(rawThongTinNH);

      const response = await fetch(
        `https://api-merchant.payos.vn/v2/payment-requests/${orderCode}`,
        {
          method: 'GET',
          headers: {
            'x-client-id': clientId,
            'x-api-key': apiKey,
          },
        }
      );

      const payosInfo = await response.json();
      if (payosInfo && payosInfo.code === '00' && payosInfo.data) {
        const pData = payosInfo.data;
        const pStatus = String(pData.status || 'PENDING').toUpperCase();
        const hasAnyMoney =
          pStatus === 'PAID' ||
          pStatus === 'UNDERPAID' ||
          Number(pData.amountPaid || 0) > 0 ||
          (Array.isArray(pData.transactions) && pData.transactions.length > 0);

        if (hasAnyMoney) {
          const syncRes = await syncPayOSOrderTransactions(
            giaoDich.MaHD,
            Number(orderCode),
            pData
          );

          const isOrderPaid = pStatus === 'PAID' || syncRes.isInvoiceFullyPaid;
          const isPartial =
            !isOrderPaid &&
            (pStatus === 'UNDERPAID' || syncRes.amountPaid > 0);

          return res.status(200).json({
            success: true,
            paid: isOrderPaid,
            partialPaid: isPartial,
            status: pStatus,
            orderCode: Number(orderCode),
            amountPaid: syncRes.amountPaid,
            amountRemaining: syncRes.amountRemaining,
            newlyRecordedAmount: syncRes.newlyRecordedAmount,
            tienDaTra: syncRes.totalPaid,
            conNo: syncRes.conNo,
            tienThua: syncRes.tienThua,
            message: isOrderPaid
              ? syncRes.conNo > 0
                ? `Đã xác thực thanh toán đợt này thành công! Hóa đơn còn nợ ${syncRes.conNo.toLocaleString('vi-VN')} đ.`
                : 'Xác thực chuyển khoản tự động thành công! Hóa đơn đã trả đủ.'
              : `Đã nhận thanh toán một phần ${syncRes.amountPaid.toLocaleString('vi-VN')} đ! Hóa đơn còn nợ ${syncRes.conNo.toLocaleString('vi-VN')} đ.`,
          });
        }

        return res.status(200).json({
          success: true,
          paid: false,
          partialPaid: false,
          orderCode: Number(orderCode),
          status: pStatus,
          tienDaTra: Number(hoaDonHienTai?.TienDaTra || 0),
          conNo: Math.max(
            0,
            tongTienHD - Number(hoaDonHienTai?.TienDaTra || 0)
          ),
        });
      }

      return res.status(200).json({
        success: true,
        paid: false,
        partialPaid: false,
        orderCode: Number(orderCode),
        status: payosInfo?.data?.status || 'PENDING',
        tienDaTra: Number(hoaDonHienTai?.TienDaTra || 0),
        conNo: Math.max(
          0,
          tongTienHD - Number(hoaDonHienTai?.TienDaTra || 0)
        ),
      });
    } catch (error) {
      logServerError('ThanhToanController.kiemTraTrangThaiPayOS', req, error);
      return res.status(200).json({
        success: true,
        paid: false,
        partialPaid: false,
        status: 'PENDING',
      });
    }
  },

  // 8. POST /api/thanh-toan/tien-mat/yeu-cau
  guiYeuCauTraTienMat: async (req, res) => {
    try {
      const currentUser = await getCurrentUserFromDB(req);
      if (!currentUser) {
        return res.status(401).json({
          success: false,
          message: 'Vui lòng đăng nhập.',
        });
      }

      const { MaHD, SoTien, GhiChu, MinhChung } = req.body || {};
      const maHDNum = Number(MaHD);
      if (!Number.isInteger(maHDNum) || maHDNum <= 0) {
        return res.status(400).json({
          success: false,
          message: 'Thông tin hóa đơn không hợp lệ.',
        });
      }

      const hoaDon = await HoaDonModel.getById(maHDNum);
      if (!hoaDon) {
        logServerWarn(
          'ThanhToanController.guiYeuCauTraTienMat',
          req,
          'INVOICE_NOT_FOUND',
          { maHD: maHDNum }
        );
        return res.status(404).json({
          success: false,
          message: GENERIC_INVOICE_ACCESS_ERROR,
        });
      }

      const { allowedRoomIds } = await getAccessibleRoomsAndKhu(currentUser);
      if (!allowedRoomIds.includes(Number(hoaDon.MaPhong))) {
        logServerWarn(
          'ThanhToanController.guiYeuCauTraTienMat',
          req,
          'FORBIDDEN_ROOM',
          { maHD: maHDNum, maPhong: hoaDon.MaPhong }
        );
        return res.status(404).json({
          success: false,
          message: GENERIC_INVOICE_ACCESS_ERROR,
        });
      }

      const conNo = Math.max(
        0,
        Math.round(Number(hoaDon.TongTien) - Number(hoaDon.TienDaTra))
      );
      if (conNo <= 0) {
        return res.status(400).json({
          success: false,
          message: 'Hóa đơn này đã được thanh toán đủ!',
        });
      }

      const soTienTra =
        SoTien && Number(SoTien) > 0 ? Math.round(Number(SoTien)) : conNo;

      if (!Number.isFinite(soTienTra) || soTienTra <= 0) {
        return res.status(400).json({
          success: false,
          message: 'Số tiền báo trả không hợp lệ!',
        });
      }

      if (soTienTra > conNo) {
        return res.status(400).json({
          success: false,
          message: `Số tiền báo trả không được vượt quá số tiền còn nợ (${conNo.toLocaleString('vi-VN')} đ)!`,
        });
      }

      const maTT = await ThanhToanModel.create({
        MaHD: hoaDon.MaHD,
        NguoiXacNhan: null,
        SoTien: soTienTra,
        PhuongThuc: 'TienMat',
        OrderCode: null,
        MinhChung: MinhChung || null,
        GhiChu: GhiChu || 'Người thuê báo trả tiền mặt trực tiếp',
        TrangThai: 'ChoXacNhan',
      });

      return res.status(201).json({
        success: true,
        message:
          'Đã gửi yêu cầu xác nhận trả tiền mặt. Chủ trọ / Quản lý sẽ kiểm tra và xác nhận!',
        data: { MaTT: maTT },
      });
    } catch (error) {
      logServerError('ThanhToanController.guiYeuCauTraTienMat', req, error);
      return res.status(500).json({
        success: false,
        message: GENERIC_SERVER_ERROR_MESSAGE,
      });
    }
  },

  // 9. POST /api/thanh-toan/xac-nhan-truc-tiep
  thuTienMatTrucTiep: async (req, res) => {
    try {
      const currentUser = await getCurrentUserFromDB(req);
      const role = String(currentUser?.Quyen || '').trim();
      if (
        !['ChuTro', 'QuanLy', 'Admin'].includes(role) &&
        Number(currentUser?.MaND) !== 1
      ) {
        return res.status(403).json({
          success: false,
          message:
            'Chỉ Chủ trọ hoặc Quản lý khu trọ mới có quyền xác nhận thu tiền!',
        });
      }

      const {
        MaHD,
        SoTien,
        PhuongThuc = 'TienMat',
        OrderCode = null,
        GhiChu,
        MinhChung,
      } = req.body || {};

      const maHDNum = Number(MaHD);
      if (!Number.isInteger(maHDNum) || maHDNum <= 0) {
        return res.status(400).json({
          success: false,
          message: 'Thông tin hóa đơn không hợp lệ.',
        });
      }

      if (!['TienMat', 'ChuyenKhoan'].includes(PhuongThuc)) {
        return res.status(400).json({
          success: false,
          message: 'Phương thức thanh toán không hợp lệ.',
        });
      }

      const hoaDon = await HoaDonModel.getById(maHDNum);
      if (!hoaDon) {
        logServerWarn(
          'ThanhToanController.thuTienMatTrucTiep',
          req,
          'INVOICE_NOT_FOUND',
          { maHD: maHDNum }
        );
        return res.status(404).json({
          success: false,
          message: GENERIC_INVOICE_ACCESS_ERROR,
        });
      }

      const { allowedRoomIds } = await getAccessibleRoomsAndKhu(currentUser);
      if (!allowedRoomIds.includes(Number(hoaDon.MaPhong))) {
        logServerWarn(
          'ThanhToanController.thuTienMatTrucTiep',
          req,
          'FORBIDDEN_ROOM',
          { maHD: maHDNum, maPhong: hoaDon.MaPhong }
        );
        return res.status(404).json({
          success: false,
          message: GENERIC_INVOICE_ACCESS_ERROR,
        });
      }

      const conNo = Math.max(
        0,
        Math.round(Number(hoaDon.TongTien) - Number(hoaDon.TienDaTra))
      );
      if (conNo <= 0) {
        return res.status(400).json({
          success: false,
          message: 'Hóa đơn này đã được thanh toán đủ!',
        });
      }

      const soTienThu =
        SoTien && Number(SoTien) > 0 ? Math.round(Number(SoTien)) : conNo;

      if (!Number.isFinite(soTienThu) || soTienThu <= 0) {
        return res.status(400).json({
          success: false,
          message: 'Số tiền xác nhận thu phải lớn hơn 0.',
        });
      }

      if (soTienThu > conNo) {
        return res.status(400).json({
          success: false,
          message: `Số tiền xác nhận thu (${soTienThu.toLocaleString('vi-VN')} đ) không được vượt quá công nợ hiện tại (${conNo.toLocaleString('vi-VN')} đ)!`,
        });
      }

      const nguoiXacNhan = isLandlordRole(currentUser) ? 'Chủ trọ' : 'Quản lý';
      const maTT = await ThanhToanModel.create({
        MaHD: hoaDon.MaHD,
        NguoiXacNhan: currentUser.MaND,
        SoTien: soTienThu,
        PhuongThuc,
        OrderCode: OrderCode ? Number(OrderCode) : null,
        MinhChung: MinhChung || null,
        GhiChu:
          GhiChu ||
          `${nguoiXacNhan} xác nhận đã thu ${
            PhuongThuc === 'TienMat' ? 'tiền mặt' : 'chuyển khoản'
          }`,
        TrangThai: 'ThanhCong',
      });

      const totalPaid = await syncHoaDonTienDaTra(hoaDon.MaHD);

      await cancelAndCleanupPendingPayOSForInvoice(
        hoaDon.MaHD,
        'Đã ghi nhận thu tiền mặt trực tiếp'
      );

      return res.status(201).json({
        success: true,
        message:
          'Đã xác nhận trả tiền và cập nhật công nợ hóa đơn thành công!',
        data: {
          MaTT: maTT,
          TienDaTraMoi: totalPaid,
        },
      });
    } catch (error) {
      logServerError('ThanhToanController.thuTienMatTrucTiep', req, error);
      return res.status(500).json({
        success: false,
        message: GENERIC_SERVER_ERROR_MESSAGE,
      });
    }
  },

  // 10. PUT /api/thanh-toan/duyet/:maTT
  duyetGiaoDichThanhToan: async (req, res) => {
    try {
      const currentUser = await getCurrentUserFromDB(req);
      const role = String(currentUser?.Quyen || '').trim();
      if (
        !['ChuTro', 'QuanLy', 'Admin'].includes(role) &&
        Number(currentUser?.MaND) !== 1
      ) {
        return res.status(403).json({
          success: false,
          message:
            'Chỉ Chủ trọ hoặc Quản lý mới được quyền duyệt xác nhận trả tiền!',
        });
      }

      const maTT = Number(req.params.maTT);
      if (!Number.isInteger(maTT) || maTT <= 0) {
        return res.status(400).json({
          success: false,
          message: 'Thông tin giao dịch không hợp lệ.',
        });
      }

      const { TrangThai, GhiChu } = req.body || {};

      if (!['ThanhCong', 'TuChoi'].includes(TrangThai)) {
        logServerWarn(
          'ThanhToanController.duyetGiaoDichThanhToan',
          req,
          'INVALID_APPROVE_STATUS',
          { maTT, TrangThai }
        );
        return res.status(400).json({
          success: false,
          message: 'Trạng thái duyệt không hợp lệ.',
        });
      }

      const giaoDich = await ThanhToanModel.getById(maTT);
      if (!giaoDich) {
        logServerWarn(
          'ThanhToanController.duyetGiaoDichThanhToan',
          req,
          'TX_NOT_FOUND',
          { maTT }
        );
        return res.status(404).json({
          success: false,
          message: GENERIC_TX_ACCESS_ERROR,
        });
      }

      if (giaoDich.TrangThai !== 'ChoXacNhan' && giaoDich.TrangThai !== '0') {
        return res.status(400).json({
          success: false,
          message: 'Giao dịch này đã được xử lý trước đó!',
        });
      }

      const hoaDon = await HoaDonModel.getById(giaoDich.MaHD);
      if (!hoaDon) {
        logServerWarn(
          'ThanhToanController.duyetGiaoDichThanhToan',
          req,
          'INVOICE_NOT_FOUND',
          { maTT, maHD: giaoDich.MaHD }
        );
        return res.status(404).json({
          success: false,
          message: GENERIC_TX_ACCESS_ERROR,
        });
      }

      const { allowedRoomIds } = await getAccessibleRoomsAndKhu(currentUser);
      if (!allowedRoomIds.includes(Number(hoaDon.MaPhong))) {
        logServerWarn(
          'ThanhToanController.duyetGiaoDichThanhToan',
          req,
          'FORBIDDEN_ROOM',
          { maTT, maHD: giaoDich.MaHD, maPhong: hoaDon.MaPhong }
        );
        return res.status(404).json({
          success: false,
          message: GENERIC_TX_ACCESS_ERROR,
        });
      }

      if (TrangThai === 'ThanhCong') {
        if (isPayOSAutoTransaction(giaoDich)) {
          return res.status(400).json({
            success: false,
            message:
              'Giao dịch QR PayOS được xác thực tự động khi tiền vào tài khoản. Không duyệt tay giao dịch này (hãy chọn Từ chối nếu muốn hủy mã QR cũ)!',
          });
        }

        const conNo = Math.max(
          0,
          Math.round(Number(hoaDon.TongTien) - Number(hoaDon.TienDaTra))
        );
        if (Math.round(Number(giaoDich.SoTien)) > conNo) {
          return res.status(400).json({
            success: false,
            message: `Không thể duyệt! Số tiền giao dịch (${Number(giaoDich.SoTien).toLocaleString('vi-VN')} đ) lớn hơn công nợ hiện tại (${conNo.toLocaleString('vi-VN')} đ).`,
          });
        }
      }

      if (TrangThai === 'TuChoi' && isPayOSAutoTransaction(giaoDich)) {
        const oc = extractOrderCode(
          giaoDich.OrderCode ?? giaoDich.orderCode,
          giaoDich.GhiChu,
          giaoDich.MinhChung
        );
        if (oc) {
          const rawThongTinNH = await ThongTinThanhToanModel.getPrimary();
          const { clientId, apiKey } = resolvePayOSCredentials(rawThongTinNH);
          await cancelPayOSOrderSafe(
            oc,
            clientId,
            apiKey,
            'Quản lý hủy mã QR chờ'
          );
        }
      }

      const nguoiDuyet = isLandlordRole(currentUser) ? 'Chủ trọ' : 'Quản lý';
      const ghiChuMoi = GhiChu
        ? `${giaoDich.GhiChu ? giaoDich.GhiChu + ' | ' : ''}${GhiChu}`
        : `${giaoDich.GhiChu ? giaoDich.GhiChu + ' | ' : ''}${nguoiDuyet} đã ${
            TrangThai === 'ThanhCong'
              ? 'xác nhận nhận tiền'
              : 'từ chối giao dịch'
          }`;

      await ThanhToanModel.updateStatus(maTT, {
        TrangThai,
        NguoiXacNhan: currentUser.MaND,
        GhiChu: ghiChuMoi,
        NgayTT: TrangThai === 'ThanhCong',
      });

      const totalPaid = await syncHoaDonTienDaTra(giaoDich.MaHD);

      if (TrangThai === 'ThanhCong') {
        await cancelAndCleanupPendingPayOSForInvoice(
          giaoDich.MaHD,
          'Đã xác nhận thanh toán thủ công'
        );
      }

      return res.status(200).json({
        success: true,
        message:
          TrangThai === 'ThanhCong'
            ? 'Xác nhận người thuê đã trả tiền thành công!'
            : 'Đã từ chối giao dịch thanh toán!',
        data: {
          MaTT: maTT,
          TrangThai,
          TienDaTraMoi: totalPaid,
        },
      });
    } catch (error) {
      logServerError('ThanhToanController.duyetGiaoDichThanhToan', req, error);
      return res.status(500).json({
        success: false,
        message: GENERIC_SERVER_ERROR_MESSAGE,
      });
    }
  },

  // 11. DELETE /api/thanh-toan/:maTT (Safe Referential-Check Delete -> 409 Conflict)
  xoaGiaoDichThanhToan: async (req, res) => {
    try {
      const currentUser = await getCurrentUserFromDB(req);
      const role = String(currentUser?.Quyen || '').trim();
      if (
        !['ChuTro', 'QuanLy', 'Admin'].includes(role) &&
        Number(currentUser?.MaND) !== 1
      ) {
        return res.status(403).json({
          success: false,
          message:
            'Chỉ Chủ trọ hoặc Quản lý mới có quyền xóa bản ghi giao dịch thanh toán!',
        });
      }

      const maTT = Number(req.params.maTT);
      if (!Number.isInteger(maTT) || maTT <= 0) {
        return res.status(400).json({
          success: false,
          message: 'Thông tin giao dịch không hợp lệ.',
        });
      }

      const giaoDich = await ThanhToanModel.getById(maTT);
      if (!giaoDich) {
        return res.status(404).json({
          success: false,
          message: GENERIC_TX_ACCESS_ERROR,
        });
      }

      const hoaDon = await HoaDonModel.getById(giaoDich.MaHD);
      if (!hoaDon) {
        return res.status(404).json({
          success: false,
          message: GENERIC_TX_ACCESS_ERROR,
        });
      }

      const { allowedRoomIds } = await getAccessibleRoomsAndKhu(currentUser);
      if (!allowedRoomIds.includes(Number(hoaDon.MaPhong))) {
        return res.status(404).json({
          success: false,
          message: GENERIC_TX_ACCESS_ERROR,
        });
      }

      const result = await ThanhToanModel.deleteSafe(maTT);
      if (!result.ok) {
        return res.status(result.status || 409).json({
          success: false,
          code: result.code || 'CONFLICT_REFERENCED',
          message: result.message,
        });
      }

      return res.status(200).json({
        success: true,
        message: result.message,
      });
    } catch (error) {
      logServerError('ThanhToanController.xoaGiaoDichThanhToan', req, error);
      return res.status(500).json({
        success: false,
        message: GENERIC_SERVER_ERROR_MESSAGE,
      });
    }
  },
};

module.exports = ThanhToanController;