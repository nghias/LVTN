// client/src/app/chuTro/thanhToan/xacNhan/[maHD]/page.tsx
'use client';

import React, { useEffect, useState, useCallback, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import ProtectedRoute from '@/components/common/ProtectedRoute';
import QuanLyHeader from '@/components/layout/QuanLyHeader';
import { useAlertModal } from '@/components/common/AlertModalProvider';
import { thanhToanService, PayOSQrData } from '@/services/thanhToan.service';

export default function XacNhanTraTienPage() {
  const params = useParams();
  const router = useRouter();
  const maHD = Number(params.maHD);
  const { showSuccess, showError, showConfirm } = useAlertModal();

  const [loading, setLoading] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [hoaDon, setHoaDon] = useState<any>(null);
  const [thongTinNH, setThongTinNH] = useState<any>(null);
  const [lichSu, setLichSu] = useState<any[]>([]);

  // Tách riêng 2 chế độ: 'tienMat' (Thu tiền mặt) và 'qr' (Tạo mã QR PayOS)
  const [activeTab, setActiveTab] = useState<'tienMat' | 'qr'>('tienMat');

  // Form Thu tiền mặt
  const [soTienThu, setSoTienThu] = useState<number>(0);
  const [ghiChu, setGhiChu] = useState<string>(
    'Thu tiền mặt trực tiếp tại phòng'
  );

  // Form Tạo mã QR PayOS (KHÔNG tự động tạo khi mới mở trang)
  const [soTienQR, setSoTienQR] = useState<number>(0);
  const [qrData, setQrData] = useState<PayOSQrData | null>(null);
  const [loadingQR, setLoadingQR] = useState<boolean>(false);
  const [partialNotice, setPartialNotice] = useState<string>('');

  // Theo dõi mốc tổng tiền đã trả gần nhất để báo đúng 1 lần khi tiền về
  const lastKnownPaidRef = useRef<number>(0);

  const isPayOSAuto = (gd: any) =>
    Boolean(
      gd?.OrderCode ||
        gd?.isPayOSAuto ||
        (gd?.GhiChu && /\[PAYOS:\d+\]/.test(String(gd.GhiChu)))
    );

  const isSuccessStatus = (status?: string) =>
    status === 'ThanhCong' ||
    status === 'DaThanhToan' ||
    status === 'DaXacNhan';

  // Đọc tham số ?tab=qr hoặc ?tab=tienMat từ URL mà không cần bọc Suspense
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const sp = new URLSearchParams(window.location.search);
      const tabParam = sp.get('tab');
      if (tabParam === 'qr') {
        setActiveTab('qr');
      } else {
        setActiveTab('tienMat');
      }
    }
  }, []);

  const loadInvoiceData = useCallback(
    async (showInitialSpinner = false) => {
      try {
        if (showInitialSpinner) setLoading(true);
        const res = await thanhToanService.getChiTietHoaDon(maHD);
        if (res.success && res.data) {
          const hd = res.data.hoaDon;
          setHoaDon(hd);
          setThongTinNH(res.data.thongTinThanhToan);
          setLichSu(res.data.lichSuThanhToan || []);

          const conNoMoi = Math.max(0, Number(hd.ConNo) || 0);
          setSoTienThu(conNoMoi);
          setSoTienQR(conNoMoi);
          lastKnownPaidRef.current = Math.round(Number(hd.TienDaTra) || 0);

          if (conNoMoi <= 0) {
            setQrData(null);
            setPartialNotice('');
          }
        } else {
          showError(res.message || 'Không tải được thông tin hóa đơn');
          router.push('/chuTro/thanhToan');
        }
      } catch {
        showError('Không tải được thông tin hóa đơn');
        router.push('/chuTro/thanhToan');
      } finally {
        if (showInitialSpinner) setLoading(false);
      }
    },
    [maHD, router, showError]
  );

  useEffect(() => {
    setQrData(null);
    setPartialNotice('');
    if (maHD) {
      loadInvoiceData(true);
    }
  }, [maHD, loadInvoiceData]);

  // Chỉ tạo mã QR PayOS khi Chủ trọ / Quản lý chủ động bấm nút trong tab QR (Giữ nguyên 100%)
  const handleTaoMaQR = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!hoaDon) return;

    const conNo = Math.max(0, Math.round(Number(hoaDon.ConNo) || 0));
    const amountReq = Math.round(Number(soTienQR) || 0);

    if (amountReq <= 0) {
      showError('Số tiền tạo mã QR phải lớn hơn 0!');
      return;
    }
    if (amountReq > conNo) {
      showError(
        `Số tiền tạo mã QR không được vượt quá công nợ hiện tại (${conNo.toLocaleString('vi-VN')} đ)!`
      );
      return;
    }
    if (amountReq < 2000 && conNo >= 2000) {
      showError('Số tiền tạo mã QR PayOS tối thiểu là 2.000 đ!');
      return;
    }

    try {
      setLoadingQR(true);
      setPartialNotice('');
      const qrRes = await thanhToanService.taoLinkPayOS({
        MaHD: maHD,
        SoTien: amountReq,
      });
      if (qrRes.success && qrRes.data) {
        setQrData(qrRes.data);
        await loadInvoiceData(false);
      } else {
        showError(qrRes.message || 'Không thể khởi tạo mã QR PayOS!');
      }
    } catch {
      showError('Lỗi kết nối khi khởi tạo mã QR PayOS!');
    } finally {
      setLoadingQR(false);
    }
  };

  // Kiểm tra trạng thái PayOS ngầm mỗi 4 giây CHỈ KHI đã chủ động tạo mã QR (Giữ nguyên 100%)
  useEffect(() => {
    if (activeTab !== 'qr' || !qrData?.MaTT || !hoaDon || hoaDon.ConNo <= 0) {
      return;
    }

    const timer = setInterval(async () => {
      try {
        const res: any = await thanhToanService.kiemTraPayOS(qrData.MaTT);
        if (!res?.success) return;

        const serverTotalPaid = Math.round(Number(res.tienDaTra || 0));
        const serverConNo = Math.max(
          0,
          Math.round(Number(res.conNo ?? hoaDon.ConNo))
        );
        const deltaPaid = serverTotalPaid - lastKnownPaidRef.current;

        if (deltaPaid > 0 || res.paid) {
          lastKnownPaidRef.current = Math.max(
            lastKnownPaidRef.current,
            serverTotalPaid
          );

          if (serverConNo <= 0) {
            clearInterval(timer);
            setQrData(null);
            setPartialNotice('');
            showSuccess(
              'Đã xác thực chuyển khoản tự động từ PayOS thành công! Hóa đơn đã trả đủ.'
            );
            await loadInvoiceData(false);
          } else {
            const msg =
              deltaPaid > 0
                ? `Đã ghi nhận tự động +${deltaPaid.toLocaleString('vi-VN')} đ từ PayOS! Hóa đơn hiện còn nợ ${serverConNo.toLocaleString('vi-VN')} đ.`
                : `Đã ghi nhận thanh toán một phần! Hóa đơn còn nợ ${serverConNo.toLocaleString('vi-VN')} đ.`;

            setPartialNotice(msg);
            showSuccess(msg);

            if (res.paid) {
              setQrData(null);
            }
            await loadInvoiceData(false);
          }
        }
      } catch {
        // Bỏ qua lỗi mạng tạm thời khi polling ngầm
      }
    }, 4000);

    return () => clearInterval(timer);
  }, [activeTab, qrData?.MaTT, hoaDon?.ConNo, loadInvoiceData, showSuccess]);

  const handleThuTienMatTrucTiep = (e: React.FormEvent) => {
    e.preventDefault();
    const conNo = Math.max(0, Math.round(Number(hoaDon?.ConNo) || 0));
    if (soTienThu <= 0) {
      showError('Số tiền xác nhận thu phải lớn hơn 0!');
      return;
    }
    if (soTienThu > conNo) {
      showError(
        `Số tiền thu không được vượt quá công nợ hiện tại (${conNo.toLocaleString('vi-VN')} đ)!`
      );
      return;
    }

    showConfirm(
      `Bạn có chắc chắn muốn xác nhận đã nhận ${Number(soTienThu).toLocaleString('vi-VN')} đ tiền mặt của phòng ${hoaDon?.TenPhong} không?`,
      'Xác nhận thu tiền mặt',
      async () => {
        try {
          setSubmitting(true);
          const res = await thanhToanService.thuTienMatTrucTiep({
            MaHD: maHD,
            SoTien: soTienThu,
            PhuongThuc: 'TienMat',
            GhiChu: ghiChu,
          });
          if (res.success) {
            setQrData(null);
            setPartialNotice('');
            showSuccess('Đã xác nhận người thuê trả tiền mặt thành công!');
            await loadInvoiceData(false);
          } else {
            showError(res.message || 'Không thể xác nhận thu tiền mặt');
          }
        } catch {
          showError('Lỗi kết nối khi xác nhận thu tiền mặt');
        } finally {
          setSubmitting(false);
        }
      },
      'Xác nhận',
      'Hủy'
    );
  };

  const handleDuyetGiaoDich = (
    gd: any,
    trangThai: 'ThanhCong' | 'TuChoi'
  ) => {
    const isApprove = trangThai === 'ThanhCong';
    showConfirm(
      isApprove
        ? `Xác nhận khoản thanh toán ${Number(gd.SoTien).toLocaleString('vi-VN')} đ này là hợp lệ?`
        : `Bạn có chắc chắn muốn hủy / từ chối giao dịch ${Number(gd.SoTien).toLocaleString('vi-VN')} đ này không?`,
      isApprove ? 'Xác nhận trả tiền' : 'Từ chối giao dịch',
      async () => {
        try {
          setSubmitting(true);
          const res = await thanhToanService.duyetGiaoDich(gd.MaTT, {
            TrangThai: trangThai,
          });
          if (res.success) {
            if (qrData?.MaTT === gd.MaTT) {
              setQrData(null);
            }
            showSuccess(
              res.message ||
                (isApprove
                  ? 'Đã xác nhận thanh toán thành công!'
                  : 'Đã từ chối giao dịch!')
            );
            await loadInvoiceData(false);
          } else {
            showError(res.message || 'Lỗi khi duyệt giao dịch');
          }
        } catch {
          showError('Lỗi khi duyệt giao dịch');
        } finally {
          setSubmitting(false);
        }
      },
      isApprove ? 'Xác nhận' : 'Từ chối',
      'Hủy'
    );
  };

  const handleXoaGiaoDich = (gd: any) => {
    showConfirm(
      `Bạn có chắc chắn muốn xóa vĩnh viễn giao dịch ${Number(gd.SoTien).toLocaleString('vi-VN')} đ này không?`,
      'Xác nhận xóa giao dịch',
      async () => {
        try {
          setSubmitting(true);
          const res = await thanhToanService.deleteGiaoDich(gd.MaTT);
          if (res.success) {
            showSuccess(res.message || 'Đã xóa giao dịch thành công!');
            await loadInvoiceData(false);
          } else if (res.httpStatus === 409) {
            showError(
              res.message ||
                'Không thể xóa giao dịch đã xác nhận thành công hoặc liên kết PayOS đang chờ.',
              'Không thể xóa do ràng buộc dữ liệu'
            );
          } else {
            showError(res.message || 'Không thể xóa giao dịch này');
          }
        } catch {
          showError('Lỗi kết nối khi xóa giao dịch');
        } finally {
          setSubmitting(false);
        }
      },
      'Xác nhận xóa',
      'Hủy'
    );
  };

  const bankBin = qrData?.bin || '970422';
  const stk = qrData?.accountNumber || thongTinNH?.STK;
  const chuTK = qrData?.accountName || thongTinNH?.ChuTaiKhoan;
  const noiDungCK =
    qrData?.description ||
    (hoaDon?.MaHDT
      ? `HDT${hoaDon.MaHDT} HD${hoaDon?.MaHD} ${hoaDon?.TenPhong}`
      : `HD${hoaDon?.MaHD} ${hoaDon?.TenPhong}`);

  const qrImageUrl = qrData?.qrCode
    ? `https://quickchart.io/qr?text=${encodeURIComponent(qrData.qrCode)}&size=320&margin=1`
    : qrData && hoaDon
      ? `https://img.vietqr.io/image/${bankBin}-${stk}-compact2.png?amount=${
          qrData.amount || hoaDon.ConNo
        }&addInfo=${encodeURIComponent(noiDungCK)}&accountName=${encodeURIComponent(
          chuTK || ''
        )}`
      : '';

  const tienThua = hoaDon
    ? Math.max(
        0,
        Math.round(Number(hoaDon.TienDaTra) - Number(hoaDon.TongTien))
      )
    : 0;

  return (
    <ProtectedRoute allowedRoles={['ChuTro', 'QuanLy']}>
      {(user) => (
        <div className="min-h-screen flex-1 flex flex-col bg-white text-slate-900">
          <QuanLyHeader user={user} />

          <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
            <div>
              <Link
                href="/chuTro/thanhToan"
                className="text-xs font-bold text-slate-600 hover:text-slate-900 no-underline inline-flex items-center gap-1"
              >
                ← Quay lại danh sách Thanh toán
              </Link>
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 mt-2">
                {hoaDon
                  ? `Xác Nhận Thanh Toán — Phòng ${hoaDon.TenPhong}`
                  : 'Chi Tiết Thanh Toán Hóa Đơn'}
              </h1>
              {hoaDon && (
                <p className="text-xs text-slate-500 mt-1">
                  {hoaDon.TenKhu} • Kỳ {hoaDon.NgayTinh} — Khách đại diện:{' '}
                  <strong>{hoaDon.TenKhachThue}</strong>
                </p>
              )}
            </div>

            {loading || !hoaDon ? (
              <div className="py-16 text-center text-sm text-slate-500">
                Đang tải chi tiết hóa đơn...
              </div>
            ) : (
              <>
                <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-xs space-y-6">
                  {/* Thẻ tóm tắt công nợ */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                      <span className="text-xs font-semibold text-slate-500">
                        Tổng tiền hóa đơn
                      </span>
                      <p className="text-lg font-bold text-slate-900 mt-1">
                        {Number(hoaDon.TongTien).toLocaleString('vi-VN')} đ
                      </p>
                    </div>
                    <div className="p-4 rounded-2xl bg-[#00FFCC]/15 border border-teal-200">
                      <span className="text-xs font-semibold text-teal-900">
                        Số tiền đã trả
                      </span>
                      <p className="text-lg font-extrabold text-teal-700 mt-1">
                        {Number(hoaDon.TienDaTra).toLocaleString('vi-VN')} đ
                      </p>
                    </div>
                    {tienThua > 0 ? (
                      <div className="p-4 rounded-2xl bg-indigo-50 border border-indigo-200">
                        <span className="text-xs font-semibold text-indigo-700">
                          Số tiền khách trả dư
                        </span>
                        <p className="text-lg font-extrabold text-indigo-700 mt-1">
                          +{tienThua.toLocaleString('vi-VN')} đ
                        </p>
                      </div>
                    ) : (
                      <div className="p-4 rounded-2xl bg-red-50 border border-red-200">
                        <span className="text-xs font-semibold text-red-600">
                          Số tiền còn phải thu
                        </span>
                        <p className="text-lg font-extrabold text-red-600 mt-1">
                          {Number(hoaDon.ConNo).toLocaleString('vi-VN')} đ
                        </p>
                      </div>
                    )}
                  </div>

                  {tienThua > 0 && (
                    <div className="p-4 rounded-2xl bg-indigo-50 border border-indigo-200 text-xs text-indigo-900 font-medium">
                      Lưu ý: Tổng tiền đã nhận vượt quá hóa đơn{' '}
                      <strong>{tienThua.toLocaleString('vi-VN')} đ</strong>. Vui
                      lòng đối soát hoàn lại cho khách hoặc cấn trừ vào kỳ tiếp
                      theo.
                    </div>
                  )}

                  {partialNotice && Number(hoaDon.ConNo) > 0 && (
                    <div className="p-4 rounded-2xl bg-amber-50 border border-amber-300 text-xs text-amber-900 font-semibold">
                      {partialNotice}
                    </div>
                  )}

                  {Number(hoaDon.ConNo) <= 0 ? (
                    <div className="p-6 rounded-2xl bg-emerald-50 border border-emerald-200 text-center space-y-1.5">
                      <p className="text-base font-bold text-emerald-800">
                        Hóa đơn này đã được thanh toán hoàn tất!
                      </p>
                      <p className="text-xs text-emerald-700">
                        Toàn bộ số tiền đã được xác thực và gạch nợ vào hóa đơn.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-5 pt-2 border-t border-slate-100">
                      {/* Thanh chuyển 2 Tab độc lập */}
                      <div className="grid grid-cols-2 gap-2.5 p-1.5 rounded-2xl bg-slate-100">
                        <button
                          type="button"
                          onClick={() => setActiveTab('tienMat')}
                          className={`py-2.5 px-4 rounded-xl text-xs font-bold transition cursor-pointer ${
                            activeTab === 'tienMat'
                              ? 'bg-[#00FFCC] text-slate-900 border border-teal-300 shadow-2xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Xác nhận thu tiền mặt
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveTab('qr')}
                          className={`py-2.5 px-4 rounded-xl text-xs font-bold transition cursor-pointer ${
                            activeTab === 'qr'
                              ? 'bg-[#00FFCC] text-slate-900 border border-teal-300 shadow-2xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Tạo mã QR PayOS tự động
                        </button>
                      </div>

                      {activeTab === 'tienMat' ? (
                        /* TAB 1: THU TIỀN MẶT ĐỘC LẬP */
                        <form
                          onSubmit={handleThuTienMatTrucTiep}
                          className="flex flex-col justify-between space-y-5 bg-slate-50 rounded-2xl border border-slate-200 p-5 sm:p-6"
                        >
                          <div className="space-y-4">
                            <div>
                              <h2 className="text-base font-bold text-slate-900">
                                Xác Nhận Khi Người Thuê Trả Tiền Mặt
                              </h2>
                              <p className="text-xs text-slate-500 mt-0.5">
                                Ghi nhận trực tiếp khoản tiền mặt đã thu (có thể
                                thu một phần hoặc thu đủ). Hệ thống sẽ tự động
                                cập nhật phần còn nợ.
                              </p>
                            </div>

                            <div>
                              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                                Số tiền mặt thực thu (VNĐ) *
                              </label>
                              <div className="relative">
                                <input
                                  type="number"
                                  min={1000}
                                  max={hoaDon.ConNo}
                                  required
                                  value={soTienThu}
                                  onChange={(e) =>
                                    setSoTienThu(Number(e.target.value))
                                  }
                                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#00FFCC]"
                                />
                                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                                  VNĐ
                                </span>
                              </div>
                              <div className="flex flex-wrap gap-2 mt-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setSoTienThu(Number(hoaDon.ConNo))
                                  }
                                  className="px-3 py-1 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-[11px] font-bold text-slate-700 cursor-pointer"
                                >
                                  Thu đủ (
                                  {Number(hoaDon.ConNo).toLocaleString('vi-VN')}{' '}
                                  đ)
                                </button>
                                {Number(hoaDon.ConNo) >= 100000 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setSoTienThu(
                                        Math.round(Number(hoaDon.ConNo) / 2)
                                      )
                                    }
                                    className="px-3 py-1 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-[11px] font-bold text-slate-700 cursor-pointer"
                                  >
                                    Thu 50% (
                                    {Math.round(
                                      Number(hoaDon.ConNo) / 2
                                    ).toLocaleString('vi-VN')}{' '}
                                    đ)
                                  </button>
                                )}
                              </div>
                            </div>

                            <div>
                              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                                Ghi chú xác nhận trả tiền mặt
                              </label>
                              <input
                                type="text"
                                value={ghiChu}
                                onChange={(e) => setGhiChu(e.target.value)}
                                placeholder="VD: Đã thu tiền mặt trực tiếp tại phòng..."
                                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#00FFCC]"
                              />
                            </div>
                          </div>

                          <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-2.5">
                            <Link
                              href="/chuTro/thanhToan"
                              className="px-5 py-2.5 rounded-full border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold no-underline transition"
                            >
                              Hủy
                            </Link>
                            <button
                              type="submit"
                              disabled={submitting}
                              className="px-6 py-2.5 rounded-full bg-[#00FFCC] hover:bg-[#00e6b8] text-slate-900 border border-teal-300 text-xs font-bold shadow-xs transition cursor-pointer disabled:opacity-50"
                            >
                              {submitting
                                ? 'Đang xử lý...'
                                : 'Xác Nhận Đã Nhận Tiền Mặt'}
                            </button>
                          </div>
                        </form>
                      ) : (
                        /* TAB 2: TẠO MÃ QR PAYOS ĐỘC LẬP (GIỮ NGUYÊN 100%) */
                        <div className="rounded-2xl border-2 border-[#00FFCC] bg-slate-50 p-5 sm:p-6 space-y-5">
                          <form
                            onSubmit={handleTaoMaQR}
                            className="space-y-3 bg-white p-4 rounded-2xl border border-slate-200"
                          >
                            <div className="flex flex-col sm:flex-row sm:items-end gap-3">
                              <div className="flex-1">
                                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                                  Số tiền tạo mã QR đợt này (VNĐ) *
                                </label>
                                <input
                                  type="number"
                                  min={2000}
                                  max={hoaDon.ConNo}
                                  required
                                  value={soTienQR}
                                  onChange={(e) =>
                                    setSoTienQR(Number(e.target.value))
                                  }
                                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#00FFCC]"
                                />
                              </div>

                              <button
                                type="submit"
                                disabled={loadingQR}
                                className="px-6 py-2.5 rounded-xl bg-[#00FFCC] hover:bg-[#00e6b8] text-slate-900 border border-teal-300 text-xs font-bold shadow-xs transition cursor-pointer disabled:opacity-50 whitespace-nowrap"
                              >
                                {loadingQR
                                  ? 'Đang tạo mã...'
                                  : qrData
                                    ? 'Tạo lại mã QR mới'
                                    : 'Tạo mã QR PayOS'}
                              </button>
                            </div>
                            <p className="text-[11px] text-slate-500">
                              Hỗ trợ tạo mã trả đủ hoặc trả một phần. Nếu khách
                              chuyển ít hơn số tiền trên mã QR, hệ thống vẫn tự
                              động gạch nợ đúng số tiền thực nhận và giữ nguyên
                              phần nợ còn lại.
                            </p>
                          </form>

                          {!qrData ? (
                            <div className="py-10 text-center space-y-2">
                              <p className="text-sm font-bold text-slate-700">
                                Nhập số tiền cần thu và bấm &ldquo;Tạo mã QR
                                PayOS&rdquo;
                              </p>
                              <p className="text-xs text-slate-500">
                                Mã QR chỉ được khởi tạo khi bạn chủ động yêu
                                cầu, giúp tránh phát sinh giao dịch chờ không
                                cần thiết.
                              </p>
                            </div>
                          ) : (
                            <div className="flex flex-col items-center text-center space-y-4">
                              <span className="px-3 py-1 rounded-full bg-[#00FFCC] text-slate-900 text-xs font-bold">
                                Mã QR PayOS Tự Động Xác Thực
                              </span>

                              <div className="bg-white p-3 rounded-2xl border border-slate-200 shadow-2xs">
                                <img
                                  src={qrImageUrl}
                                  alt="Mã QR Thanh toán Hợp đồng"
                                  className="w-56 h-auto mx-auto rounded-lg"
                                />
                              </div>

                              {!qrData.qrCode && (
                                <div className="w-full max-w-md p-3 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-900 font-medium text-left">
                                  <strong>
                                    Chế độ dự phòng (Không tự động gạch nợ):
                                  </strong>{' '}
                                  {qrData.payosNote ||
                                    'Không kết nối được PayOS. Sau khi khách chuyển khoản, vui lòng kiểm tra sao kê và xác nhận thủ công.'}
                                </div>
                              )}

                              <div className="w-full max-w-md text-left text-xs space-y-1.5 bg-white p-4 rounded-2xl border border-slate-200">
                                <div className="flex justify-between">
                                  <span className="text-slate-500">
                                    Ngân hàng:
                                  </span>
                                  <strong className="text-slate-900">
                                    {thongTinNH?.TenNganHang ||
                                      'Chưa liên kết ngân hàng'}
                                  </strong>
                                </div>
                                <div className="flex justify-between">
                                  <span className="text-slate-500">
                                    Số tài khoản nhận:
                                  </span>
                                  <strong className="text-teal-700">
                                    {stk}
                                  </strong>
                                </div>
                                <div className="flex justify-between">
                                  <span className="text-slate-500">
                                    Số tiền trên QR:
                                  </span>
                                  <strong className="text-red-600">
                                    {Number(
                                      qrData.amount || hoaDon.ConNo
                                    ).toLocaleString('vi-VN')}{' '}
                                    đ
                                  </strong>
                                </div>
                                <div className="pt-1.5 border-t border-slate-100">
                                  <span className="text-slate-500 block mb-1">
                                    Nội dung chuyển khoản tự động:
                                  </span>
                                  <div className="px-2.5 py-1.5 rounded-xl bg-[#00FFCC]/25 text-slate-900 font-bold text-center">
                                    {noiDungCK}
                                  </div>
                                </div>
                              </div>

                              {qrData.qrCode && (
                                <div className="w-full max-w-md text-xs font-bold text-slate-900 bg-[#00FFCC]/30 py-2.5 px-4 rounded-full">
                                  Đang lắng nghe giao dịch tự động từ PayOS...
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Lịch sử giao dịch của hóa đơn */}
                <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-xs space-y-4">
                  <h2 className="text-base font-bold text-slate-900">
                    Lịch Sử Giao Dịch Của Hóa Đơn
                  </h2>

                  {lichSu.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      Chưa có giao dịch nào được ghi nhận cho hóa đơn này.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {lichSu.map((gd) => {
                        const autoPayOS = isPayOSAuto(gd);
                        return (
                          <div
                            key={gd.MaTT}
                            className="py-3.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                          >
                            <div className="space-y-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-sm font-extrabold text-teal-700">
                                  {Number(gd.SoTien).toLocaleString('vi-VN')} đ
                                </span>
                                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#00FFCC]/25 text-slate-900 border border-teal-200">
                                  {gd.PhuongThuc === 'TienMat'
                                    ? 'Tiền mặt'
                                    : 'Chuyển khoản QR'}
                                </span>
                                {isSuccessStatus(gd.TrangThai) ? (
                                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                                    Đã xác nhận
                                  </span>
                                ) : gd.TrangThai === 'TuChoi' ? (
                                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-red-100 text-red-700 border border-red-300">
                                    Đã từ chối
                                  </span>
                                ) : autoPayOS ? (
                                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-100 text-slate-600 border border-slate-300">
                                    Đang chờ quét QR PayOS
                                  </span>
                                ) : (
                                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-300">
                                    Chờ xác nhận
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-slate-500">
                                {gd.NgayTT}
                                {gd.TenNguoiXacNhan
                                  ? ` • Xác nhận bởi: ${gd.TenNguoiXacNhan}`
                                  : ''}
                                {gd.GhiChu ? ` • ${gd.GhiChu}` : ''}
                              </p>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              {gd.TrangThai === 'ChoXacNhan' && (
                                <>
                                  {!autoPayOS && (
                                    <button
                                      type="button"
                                      disabled={submitting}
                                      onClick={() =>
                                        handleDuyetGiaoDich(gd, 'ThanhCong')
                                      }
                                      className="px-4 py-2 rounded-xl bg-[#00FFCC] hover:bg-[#00e6b8] text-slate-900 border border-teal-300 text-xs font-bold transition cursor-pointer"
                                    >
                                      Xác nhận trả
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    disabled={submitting}
                                    onClick={() =>
                                      handleDuyetGiaoDich(gd, 'TuChoi')
                                    }
                                    className="px-3.5 py-2 rounded-xl border border-red-200 bg-white hover:bg-red-50 text-red-600 text-xs font-bold transition cursor-pointer"
                                  >
                                    {autoPayOS ? 'Hủy mã QR chờ' : 'Từ chối'}
                                  </button>
                                </>
                              )}

                              {gd.TrangThai === 'TuChoi' && (
                                <button
                                  type="button"
                                  disabled={submitting}
                                  onClick={() => handleXoaGiaoDich(gd)}
                                  className="px-3.5 py-2 rounded-xl bg-red-100 hover:bg-red-200 text-red-700 text-xs font-bold transition cursor-pointer"
                                >
                                  Xóa
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </>
            )}
          </main>
        </div>
      )}
    </ProtectedRoute>
  );
}