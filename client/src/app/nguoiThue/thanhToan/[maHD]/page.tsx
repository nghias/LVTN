// client/src/app/nguoiThue/thanhToan/[maHD]/page.tsx
'use client';

import React, { useEffect, useState, useCallback, useRef } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import ProtectedRoute from '@/components/common/ProtectedRoute';
import { useAlertModal } from '@/components/common/AlertModalProvider';
import { thanhToanService, PayOSQrData } from '@/services/thanhToan.service';

export default function NguoiThueThanhToanHoaDonPage() {
  const params = useParams();
  const maHD = Number(params.maHD);
  const { showSuccess, showError, showConfirm } = useAlertModal();

  const [loading, setLoading] = useState<boolean>(true);
  const [hoaDon, setHoaDon] = useState<any>(null);
  const [thongTinNH, setThongTinNH] = useState<any>(null);

  const [phuongThuc, setPhuongThuc] = useState<'ChuyenKhoan' | 'TienMat'>('ChuyenKhoan');

  // Chuyển khoản QR (KHÔNG tự sinh mã khi vừa mở trang)
  const [soTienQR, setSoTienQR] = useState<number>(0);
  const [qrData, setQrData] = useState<PayOSQrData | null>(null);
  const [creatingQR, setCreatingQR] = useState<boolean>(false);
  const [partialNotice, setPartialNotice] = useState<string>('');

  // Báo trả tiền mặt (hỗ trợ nhập trả một phần hoặc trả đủ)
  const [soTienMat, setSoTienMat] = useState<number>(0);
  const [cashNote, setCashNote] = useState<string>('');
  const [sendingCash, setSendingCash] = useState<boolean>(false);

  const lastKnownPaidRef = useRef<number>(0);

  const loadInvoiceData = useCallback(
    async (showInitialSpinner = false) => {
      try {
        if (showInitialSpinner) setLoading(true);
        const res = await thanhToanService.getChiTietHoaDon(maHD);
        if (res.success && res.data) {
          const hd = res.data.hoaDon;
          setHoaDon(hd);
          setThongTinNH(res.data.thongTinThanhToan);

          const conNoMoi = Math.max(0, Math.round(Number(hd.ConNo) || 0));
          setSoTienQR(conNoMoi);
          setSoTienMat(conNoMoi);
          lastKnownPaidRef.current = Math.round(Number(hd.TienDaTra) || 0);

          if (conNoMoi <= 0) {
            setQrData(null);
            setPartialNotice('');
          }
        } else if (res.message) {
          showError(res.message);
        }
      } catch {
        showError('Không thể tải thông tin hóa đơn lúc này!');
      } finally {
        if (showInitialSpinner) setLoading(false);
      }
    },
    [maHD, showError]
  );

  useEffect(() => {
    setQrData(null);
    setPartialNotice('');
    if (maHD) {
      loadInvoiceData(true);
    }
  }, [maHD, loadInvoiceData]);

  // Chỉ tạo mã QR khi người thuê chủ động bấm nút
  const handleTaoMaQR = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!hoaDon) return;

    const conNo = Math.max(0, Math.round(Number(hoaDon.ConNo) || 0));
    const amountReq = Math.round(Number(soTienQR) || 0);

    if (amountReq <= 0) {
      showError('Số tiền thanh toán phải lớn hơn 0!');
      return;
    }
    if (amountReq > conNo) {
      showError(
        `Số tiền thanh toán không được lớn hơn số tiền còn nợ (${conNo.toLocaleString('vi-VN')} đ)!`
      );
      return;
    }
    if (amountReq < 2000 && conNo >= 2000) {
      showError('Số tiền chuyển khoản qua PayOS tối thiểu là 2.000 đ!');
      return;
    }

    try {
      setCreatingQR(true);
      setPartialNotice('');
      const qrRes = await thanhToanService.taoLinkPayOS({
        MaHD: maHD,
        SoTien: amountReq,
      });
      if (qrRes.success && qrRes.data) {
        setQrData(qrRes.data);
      } else {
        showError(qrRes.message || 'Không thể tạo mã QR thanh toán!');
      }
    } catch {
      showError('Lỗi kết nối khi tạo mã QR thanh toán!');
    } finally {
      setCreatingQR(false);
    }
  };

  // Kiểm tra xác thực chuyển khoản ngầm mỗi 4 giây (Hỗ trợ cả thanh toán đủ và thanh toán 1 phần)
  useEffect(() => {
    if (phuongThuc !== 'ChuyenKhoan' || !qrData?.MaTT || !hoaDon || hoaDon.ConNo <= 0) {
      return;
    }

    const timer = setInterval(async () => {
      try {
        const res: any = await thanhToanService.kiemTraPayOS(qrData.MaTT);
        if (!res?.success) return;

        const serverTotalPaid = Math.round(Number(res.tienDaTra || 0));
        const serverConNo = Math.max(0, Math.round(Number(res.conNo ?? hoaDon.ConNo)));
        const deltaPaid = serverTotalPaid - lastKnownPaidRef.current;

        if (deltaPaid > 0 || res.paid) {
          lastKnownPaidRef.current = Math.max(lastKnownPaidRef.current, serverTotalPaid);

          if (serverConNo <= 0) {
            clearInterval(timer);
            setQrData(null);
            setPartialNotice('');
            showSuccess(
              'Thanh toán chuyển khoản thành công! Hóa đơn đã được gạch nợ hoàn tất.'
            );
            await loadInvoiceData(false);
          } else {
            const msg =
              deltaPaid > 0
                ? `Đã ghi nhận thanh toán thành công ${deltaPaid.toLocaleString('vi-VN')} đ! Hóa đơn còn nợ ${serverConNo.toLocaleString('vi-VN')} đ.`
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
        // Bỏ qua lỗi mạng tạm thời
      }
    }, 4000);

    return () => clearInterval(timer);
  }, [phuongThuc, qrData?.MaTT, hoaDon?.ConNo, loadInvoiceData, showSuccess]);

  const handleBaoTraTienMat = (e: React.FormEvent) => {
    e.preventDefault();
    const conNo = Math.max(0, Math.round(Number(hoaDon?.ConNo) || 0));
    const amountCash = Math.round(Number(soTienMat) || 0);

    if (amountCash <= 0 || amountCash > conNo) {
      showError(
        `Số tiền báo trả phải từ 1.000 đ đến ${conNo.toLocaleString('vi-VN')} đ!`
      );
      return;
    }
    if (!cashNote.trim()) {
      showError('Vui lòng nhập ghi chú thời gian hoặc người nhận tiền mặt!');
      return;
    }

    showConfirm(
      `Xác nhận gửi thông báo bạn đã trả ${amountCash.toLocaleString('vi-VN')} đ tiền mặt cho Chủ trọ / Quản lý?`,
      'Xác nhận báo trả tiền mặt',
      async () => {
        try {
          setSendingCash(true);
          const res = await thanhToanService.guiYeuCauTienMat({
            MaHD: maHD,
            SoTien: amountCash,
            GhiChu: cashNote.trim(),
          });
          if (res.success) {
            showSuccess(
              res.message ||
                'Đã gửi yêu cầu xác nhận trả tiền mặt thành công!'
            );
            setCashNote('');
            await loadInvoiceData(false);
          } else {
            showError(res.message || 'Lỗi khi gửi yêu cầu xác nhận tiền mặt');
          }
        } catch {
          showError('Lỗi kết nối khi gửi yêu cầu');
        } finally {
          setSendingCash(false);
        }
      },
      'Xác nhận',
      'Hủy'
    );
  };

  const bankBin = qrData?.bin || '970422';
  const stk = qrData?.accountNumber || thongTinNH?.STK || '0931493785';
  const chuTK =
    qrData?.accountName || thongTinNH?.ChuTaiKhoan || 'TRAN TUAN NGHIA';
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
        chuTK
      )}`
    : '';

  const tienThua = hoaDon
    ? Math.max(0, Math.round(Number(hoaDon.TienDaTra) - Number(hoaDon.TongTien)))
    : 0;

  return (
    <ProtectedRoute allowedRoles={['KhachThue']}>
      {() => (
        <div className="flex-1 flex flex-col bg-white text-slate-900">
          <main className="flex-1 max-w-2xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
            <div>
              <Link
                href="/nguoiThue/hoaDon"
                className="text-xs font-bold text-slate-600 hover:text-slate-900 no-underline"
              >
                ← Quay lại danh sách Hóa đơn
              </Link>
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 mt-2">
                {hoaDon
                  ? `Thanh Toán Hóa Đơn — Phòng ${hoaDon.TenPhong}`
                  : 'Thanh Toán Hóa Đơn'}
              </h1>
              {hoaDon && (
                <p className="text-xs text-slate-500 mt-1">
                  {hoaDon.TenKhu} • Kỳ {hoaDon.NgayTinh}
                </p>
              )}
            </div>

            {loading || !hoaDon ? (
              <div className="py-16 text-center text-sm text-slate-500">
                Đang tải thông tin thanh toán hóa đơn...
              </div>
            ) : (
              <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-xs space-y-6">
                <div className="grid grid-cols-3 gap-3 text-center">
                  <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                    <span className="text-xs font-semibold text-slate-500">
                      Tổng hóa đơn
                    </span>
                    <p className="text-base font-bold text-slate-900 mt-0.5">
                      {Number(hoaDon.TongTien).toLocaleString('vi-VN')} đ
                    </p>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-[#00FFCC]/20 border border-teal-200">
                    <span className="text-xs font-semibold text-teal-900">
                      Đã trả
                    </span>
                    <p className="text-base font-extrabold text-teal-700 mt-0.5">
                      {Number(hoaDon.TienDaTra).toLocaleString('vi-VN')} đ
                    </p>
                  </div>
                  {tienThua > 0 ? (
                    <div className="p-3.5 rounded-2xl bg-indigo-50 border border-indigo-200">
                      <span className="text-xs font-semibold text-indigo-700">
                        Trả dư
                      </span>
                      <p className="text-base font-extrabold text-indigo-700 mt-0.5">
                        +{tienThua.toLocaleString('vi-VN')} đ
                      </p>
                    </div>
                  ) : (
                    <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200">
                      <span className="text-xs font-semibold text-red-600">
                        Cần thanh toán
                      </span>
                      <p className="text-base font-extrabold text-red-600 mt-0.5">
                        {Number(hoaDon.ConNo).toLocaleString('vi-VN')} đ
                      </p>
                    </div>
                  )}
                </div>

                {tienThua > 0 && (
                  <div className="p-3.5 rounded-2xl bg-indigo-50 border border-indigo-200 text-xs text-indigo-900 font-medium">
                    Bạn đã chuyển dư{' '}
                    <strong>{tienThua.toLocaleString('vi-VN')} đ</strong> so với tổng hóa đơn. Vui lòng liên hệ Chủ trọ / Quản lý để được hoàn lại hoặc cấn trừ kỳ sau.
                  </div>
                )}

                {partialNotice && Number(hoaDon.ConNo) > 0 && (
                  <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-300 text-xs text-amber-900 font-semibold">
                    {partialNotice}
                  </div>
                )}

                {Number(hoaDon.ConNo) <= 0 ? (
                  <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-6 text-center space-y-2">
                    <h2 className="text-lg font-bold text-emerald-800">
                      Đã xác thực thanh toán thành công!
                    </h2>
                    <p className="text-xs text-emerald-700">
                      Hệ thống đã tự động gạch nợ hoàn tất cho hóa đơn của bạn.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-5">
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setPhuongThuc('ChuyenKhoan')}
                        className={`flex-1 py-2.5 px-4 rounded-xl font-bold text-xs transition cursor-pointer ${
                          phuongThuc === 'ChuyenKhoan'
                            ? 'bg-[#00FFCC] text-slate-900'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        Chuyển khoản QR
                      </button>
                      <button
                        type="button"
                        onClick={() => setPhuongThuc('TienMat')}
                        className={`flex-1 py-2.5 px-4 rounded-xl font-bold text-xs transition cursor-pointer ${
                          phuongThuc === 'TienMat'
                            ? 'bg-[#00FFCC] text-slate-900'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        Trả tiền mặt (Chờ xác nhận)
                      </button>
                    </div>

                    {phuongThuc === 'ChuyenKhoan' ? (
                      <div className="rounded-2xl border-2 border-[#00FFCC] bg-slate-50 p-5 space-y-4">
                        {/* Ô nhập số tiền muốn thanh toán đợt này */}
                        <form
                          onSubmit={handleTaoMaQR}
                          className="bg-white p-4 rounded-2xl border border-slate-200 space-y-3"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-end gap-2.5">
                            <div className="flex-1">
                              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                                Số tiền muốn chuyển đợt này (VNĐ) *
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
                              disabled={creatingQR}
                              className="px-5 py-2.5 rounded-xl bg-[#00FFCC] hover:bg-[#00e6b8] text-slate-900 border border-teal-300 text-xs font-bold shadow-xs transition cursor-pointer disabled:opacity-50 whitespace-nowrap"
                            >
                              {creatingQR
                                ? 'Đang tạo mã...'
                                : qrData
                                ? 'Tạo mã QR mới'
                                : 'Tạo mã QR Thanh Toán'}
                            </button>
                          </div>
                          <div className="flex items-center justify-between flex-wrap gap-2">
                            <p className="text-[11px] text-slate-500">
                              Bạn có thể thanh toán đủ hoặc trả trước một phần, hệ thống tự động trừ nợ.
                            </p>
                            <button
                              type="button"
                              onClick={() => setSoTienQR(Number(hoaDon.ConNo))}
                              className="text-[11px] font-bold text-teal-700 hover:underline cursor-pointer"
                            >
                              Điền đủ còn nợ
                            </button>
                          </div>
                        </form>

                        {!qrData ? (
                          <div className="py-6 text-center text-xs text-slate-500">
                            Nhập số tiền muốn thanh toán và bấm{' '}
                            <strong>Tạo mã QR Thanh Toán</strong> để hiển thị mã quét.
                          </div>
                        ) : (
                          <div className="text-center space-y-4">
                            <div className="inline-block p-3 bg-white border border-slate-200 rounded-2xl shadow-2xs">
                              <img
                                src={qrImageUrl}
                                alt="VietQR PayOS"
                                className="w-60 h-auto mx-auto rounded-lg"
                              />
                            </div>

                            {!qrData.qrCode && (
                              <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-900 text-left">
                                <strong>Lưu ý:</strong> Kênh tự động PayOS tạm gián đoạn. Sau khi chuyển khoản, vui lòng chụp biên lai và gửi cho Chủ trọ / Quản lý xác nhận.
                              </div>
                            )}

                            <div className="text-xs space-y-1.5 bg-white p-4 rounded-2xl border border-slate-200 text-left">
                              <p>
                                Ngân hàng:{' '}
                                <strong>{thongTinNH?.TenNganHang || 'MB Bank'}</strong>
                              </p>
                              <p>
                                Số tài khoản:{' '}
                                <strong className="text-teal-700">{stk}</strong>
                              </p>
                              <p>
                                Chủ tài khoản: <strong>{chuTK}</strong>
                              </p>
                              <p>
                                Số tiền trên mã QR:{' '}
                                <strong className="text-red-600">
                                  {Number(qrData.amount || hoaDon.ConNo).toLocaleString('vi-VN')} đ
                                </strong>
                              </p>
                              <p>
                                Nội dung CK:{' '}
                                <strong className="bg-[#00FFCC]/30 px-2 py-0.5 rounded text-slate-900">
                                  {noiDungCK}
                                </strong>
                              </p>
                            </div>

                            {qrData.qrCode && (
                              <div className="text-xs font-bold text-slate-900 bg-[#00FFCC]/30 py-2.5 px-4 rounded-full">
                                Quét mã trên ứng dụng Ngân hàng — Hệ thống tự động gạch nợ!
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    ) : (
                      <form
                        onSubmit={handleBaoTraTienMat}
                        className="border border-slate-200 rounded-2xl p-5 space-y-4 bg-slate-50"
                      >
                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1.5">
                            Số tiền mặt đã trả (VNĐ) *
                          </label>
                          <input
                            type="number"
                            min={1000}
                            max={hoaDon.ConNo}
                            required
                            value={soTienMat}
                            onChange={(e) => setSoTienMat(Number(e.target.value))}
                            className="w-full px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#00FFCC]"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1.5">
                            Ghi chú trả tiền mặt (Thời gian trả, người nhận...) *
                          </label>
                          <input
                            type="text"
                            required
                            value={cashNote}
                            onChange={(e) => setCashNote(e.target.value)}
                            placeholder="VD: Đã gửi tiền mặt cho quản lý lúc 18h"
                            className="w-full px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#00FFCC]"
                          />
                        </div>
                        <button
                          type="submit"
                          disabled={sendingCash}
                          className="w-full py-2.5 rounded-full bg-[#00FFCC] hover:bg-[#00e6b8] text-slate-900 border border-teal-300 text-xs font-bold transition cursor-pointer"
                        >
                          {sendingCash
                            ? 'Đang gửi yêu cầu...'
                            : 'Gửi Yêu Cầu Xác Nhận Trả Tiền Mặt'}
                        </button>
                      </form>
                    )}
                  </div>
                )}
              </div>
            )}
          </main>
        </div>
      )}
    </ProtectedRoute>
  );
}