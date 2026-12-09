// client/src/app/nguoiThue/hopDong/page.tsx
'use client';

import React, { useEffect, useState, useMemo, useRef, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import ProtectedRoute from '@/components/common/ProtectedRoute';
import NguoiThueHeader from '@/components/layout/NguoiThueHeader';
import { useAlertModal } from '@/components/common/AlertModalProvider';
import HopDongPdfModal from '@/components/features/hopDong/HopDongPdf';
import DanhSachHopDongSidebar from '@/components/features/hopDongNguoiThue/DanhSachHopDongSidebar';
import ChiTietThongTinHopDong from '@/components/features/hopDongNguoiThue/ChiTietThongTinHopDong';
import YeuCauHuyHopDongModal from '@/components/features/hopDongNguoiThue/YeuCauHuyHopDongModal';
import { HopDongApiError, hopDongService } from '@/services/hopDong.service';
import {
  HopDongTomTat,
  ChiTietHopDongNguoiThue,
  chuanHoaDuLieuSangPdf,
  chuanHoaNFC,
  getLoaiLienKetLabel,
} from '@/utils/hopDongNguoiThue.util';
import { ChiTietHopDongFull as ChiTietHopDongPdfType } from '@/types/hopDong.type';

const getTodayLocalYMD = () => {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

export default function NguoiThueHopDongPage() {
  const router = useRouter();
  const { showSuccess, showError, showConfirm } = useAlertModal();
  const detailSectionRef = useRef<HTMLDivElement>(null);

  const [danhSach, setDanhSach] = useState<HopDongTomTat[]>([]);
  const [selectedMaHDT, setSelectedMaHDT] = useState<number | null>(null);
  const [chiTiet, setChiTiet] = useState<ChiTietHopDongNguoiThue | null>(null);

  const [loadingList, setLoadingList] = useState<boolean>(true);
  const [loadingDetail, setLoadingDetail] = useState<boolean>(false);

  const [filterTrangThai, setFilterTrangThai] = useState<string>('');
  const [tuKhoa, setTuKhoa] = useState<string>('');

  const [pdfModalMaHDT, setPdfModalMaHDT] = useState<number | null>(null);
  const [chiTietPdfModal, setChiTietPdfModal] =
    useState<ChiTietHopDongPdfType | null>(null);
  const [dangTaiPdfModal, setDangTaiPdfModal] = useState<boolean>(false);
  const [tuDongTaiPdf, setTuDongTaiPdf] = useState<boolean>(false);

  const [cancelModalOpen, setCancelModalOpen] = useState<boolean>(false);
  const [submittingCancel, setSubmittingCancel] = useState<boolean>(false);

  const todayStr = getTodayLocalYMD();

  const fetchDanhSachHopDong = useCallback(async () => {
    setLoadingList(true);
    try {
      const list = await hopDongService.layDanhSachCuaToi();
      setDanhSach(list as HopDongTomTat[]);
      if (list.length > 0) {
        setSelectedMaHDT((prev) => prev ?? list[0].MaHDT);
      }
    } catch (error: unknown) {
      if (error instanceof HopDongApiError && error.status === 401) {
        router.replace('/auth');
        return;
      }
      showError(
        error instanceof Error
          ? error.message
          : 'Không thể tải danh sách hợp đồng của bạn.'
      );
    } finally {
      setLoadingList(false);
    }
  }, [router, showError]);

  const fetchChiTietHopDong = useCallback(
    async (maHDT: number) => {
      setLoadingDetail(true);
      try {
        const data = await hopDongService.xemChiTietCuaToi(maHDT);
        setChiTiet(data as unknown as ChiTietHopDongNguoiThue);
      } catch (error: unknown) {
        showError(
          error instanceof Error
            ? error.message
            : 'Bạn không có quyền truy cập hợp đồng này hoặc hợp đồng không tồn tại.'
        );
        setChiTiet(null);
      } finally {
        setLoadingDetail(false);
      }
    },
    [showError]
  );

  useEffect(() => {
    fetchDanhSachHopDong();
  }, [fetchDanhSachHopDong]);

  useEffect(() => {
    if (selectedMaHDT) {
      fetchChiTietHopDong(selectedMaHDT);
    }
  }, [selectedMaHDT, fetchChiTietHopDong]);

  const danhSachLoc = useMemo(() => {
    return danhSach.filter((hd) => {
      const matchStatus = !filterTrangThai || hd.TrangThai === filterTrangThai;
      const kw = tuKhoa.trim().toLowerCase();
      const matchKeyword =
        !kw ||
        String(hd.MaHDT).includes(kw) ||
        hd.TenPhong?.toLowerCase().includes(kw) ||
        hd.TenKhu?.toLowerCase().includes(kw) ||
        hd.TenQuanLy?.toLowerCase().includes(kw);
      return matchStatus && matchKeyword;
    });
  }, [danhSach, filterTrangThai, tuKhoa]);

  const selectedTomTat = useMemo(
    () => danhSach.find((item) => item.MaHDT === selectedMaHDT) || null,
    [danhSach, selectedMaHDT]
  );

  const laNguoiDaiDien = selectedTomTat?.VaiTroCuaToi === 'DaiDien';
  const daChuyenDiThucTe = Boolean(
    selectedTomTat?.NgayDiCuaToi &&
      selectedTomTat.NgayDiCuaToi.slice(0, 10) <= todayStr
  );
  const coTheGuiYeuCauHuy = Boolean(
    chiTiet &&
      ['ConHieuLuc', 'ChoHieuLuc'].includes(chiTiet.TrangThai) &&
      !daChuyenDiThucTe &&
      !chiTiet.DaGuiYeuCauHuy
  );

  const handleOpenPdfModal = async (maHDT: number, autoDownload = false) => {
    const hopDongCuaToi = danhSach.find((item) => item.MaHDT === maHDT);
    if (!hopDongCuaToi) {
      showError('Bạn chỉ có quyền xem bản PDF hợp đồng của chính mình.');
      return;
    }

    setPdfModalMaHDT(maHDT);
    setTuDongTaiPdf(autoDownload);

    if (chiTiet && chiTiet.MaHDT === maHDT) {
      setChiTietPdfModal(chuanHoaDuLieuSangPdf(chiTiet, hopDongCuaToi));
      return;
    }

    setDangTaiPdfModal(true);
    try {
      const data = await hopDongService.xemChiTietCuaToi(maHDT);
      const ct = data as unknown as ChiTietHopDongNguoiThue;
      setChiTiet(ct);
      setSelectedMaHDT(maHDT);
      setChiTietPdfModal(chuanHoaDuLieuSangPdf(ct, hopDongCuaToi));
    } catch (error: unknown) {
      showError(
        error instanceof Error
          ? error.message
          : 'Không thể mở chi tiết hợp đồng PDF của bạn.'
      );
      setPdfModalMaHDT(null);
      setChiTietPdfModal(null);
    } finally {
      setDangTaiPdfModal(false);
    }
  };

  const handleSelectContract = (maHDT: number) => {
    setSelectedMaHDT(maHDT);
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setTimeout(() => {
        detailSectionRef.current?.scrollIntoView({
          behavior: 'smooth',
          block: 'start',
        });
      }, 100);
    }
  };

  const handleSubmitCancelRequest = (payload: {
    lyDoHuy: string;
    ngayDuKienTraPhong: string;
    sdtLienHe: string;
    ghiChuThem: string;
    dongYDieuKhoan: boolean;
  }) => {
    if (!chiTiet) return;

    if (payload.lyDoHuy.trim().length < 10) {
      showError('Vui lòng nhập lý do rõ ràng (tối thiểu 10 ký tự).');
      return;
    }
    if (!payload.ngayDuKienTraPhong) {
      showError('Vui lòng chọn ngày dự kiến trả phòng / rời phòng.');
      return;
    }
    if (payload.ngayDuKienTraPhong.slice(0, 10) < todayStr) {
      showError(
        'Ngày dự kiến trả phòng / rời phòng không được ở trong quá khứ.'
      );
      return;
    }
    if (!payload.dongYDieuKhoan) {
      showError('Vui lòng tích xác nhận gửi thông báo tới Ban quản lý.');
      return;
    }

    const tieuDeXacNhan = laNguoiDaiDien
      ? 'Xác nhận gửi yêu cầu thanh lý hợp đồng'
      : 'Xác nhận gửi yêu cầu rời phòng';
    const noiDungXacNhan = laNguoiDaiDien
      ? `Yêu cầu thanh lý Hợp đồng #${chiTiet.MaHDT} (Phòng ${chiTiet.TenPhong}) sẽ được gửi trực tiếp tới Quản lý khu trọ và Chủ trọ qua hệ thống Thông báo. Bạn chắc chắn muốn gửi?`
      : `Yêu cầu chuyển đi khỏi Phòng ${chiTiet.TenPhong} (Hợp đồng #${chiTiet.MaHDT}) sẽ được gửi trực tiếp tới Quản lý khu trọ và Chủ trọ. Bạn chắc chắn muốn gửi?`;

    showConfirm(
      noiDungXacNhan,
      tieuDeXacNhan,
      async () => {
        setSubmittingCancel(true);
        try {
          const res = await hopDongService.yeuCauHuyHopDong(chiTiet.MaHDT, {
            lyDoHuy: payload.lyDoHuy.trim(),
            ngayDuKienTraPhong: payload.ngayDuKienTraPhong,
            sdtLienHe: payload.sdtLienHe.trim(),
            ghiChuThem: payload.ghiChuThem.trim(),
          });

          setCancelModalOpen(false);
          setDanhSach((prev) =>
            prev.map((item) =>
              item.MaHDT === chiTiet.MaHDT
                ? { ...item, DaGuiYeuCauHuy: true }
                : item
            )
          );
          setChiTiet((prev) =>
            prev ? { ...prev, DaGuiYeuCauHuy: true } : prev
          );

          showSuccess(
            res.thongBao ||
              'Đã gửi yêu cầu tới Quản lý và Chủ trọ thành công!',
            'Gửi yêu cầu thành công'
          );
        } catch (error: unknown) {
          showError(
            error instanceof Error
              ? error.message
              : 'Có lỗi xảy ra khi gửi yêu cầu.'
          );
        } finally {
          setSubmittingCancel(false);
        }
      },
      'Gửi yêu cầu',
      'Quay lại'
    );
  };

  return (
    <ProtectedRoute allowedRoles={['KhachThue']}>
      {(user) => (
        <div className="flex min-h-screen flex-col bg-white text-slate-900">
          <NguoiThueHeader user={user} />

          <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-6 pb-14 sm:px-6 lg:px-8">
            {/* 1. HEADER & BỘ LỌC 6 TRẠNG THÁI V2 */}
            <div className="flex flex-col gap-4 border-b border-slate-200 pb-4">
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div>
                  <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
                    Hợp Đồng Thuê Phòng Của Tôi
                  </h1>
                  <p className="mt-1 text-xs text-slate-500">
                    Theo dõi hợp đồng, đơn giá thỏa thuận, dịch vụ đã chụp giá,
                    quyết toán cọc và hồ sơ tạm trú của phòng bạn.
                  </p>
                </div>

                <Link
                  href="/nguoiThue/tamTru"
                  className="self-start whitespace-nowrap rounded-full border border-teal-300 bg-[#00FFCC] px-4 py-2 text-xs font-bold text-slate-900 no-underline transition hover:bg-[#00e6b8] sm:self-center"
                >
                  Quản lý Tạm trú (VNeID) →
                </Link>
              </div>

              {danhSach.length > 1 && (
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={tuKhoa}
                    onChange={(e) => setTuKhoa(e.target.value)}
                    placeholder="Tìm theo mã HĐ, tên phòng, cơ sở..."
                    className="min-w-[200px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-800 focus:border-[#00FFCC] focus:bg-white focus:outline-none"
                  />
                  {[
                    { key: '', label: 'Tất cả' },
                    { key: 'ConHieuLuc', label: 'Còn hiệu lực' },
                    { key: 'ChoHieuLuc', label: 'Chờ hiệu lực' },
                    { key: 'HetHan', label: 'Hết hạn' },
                    { key: 'DaThanhLy', label: 'Đã thanh lý' },
                    { key: 'DaChuyenPhong', label: 'Đã chuyển phòng' },
                    { key: 'DaHuy', label: 'Đã hủy' },
                  ].map((tab) => (
                    <button
                      key={tab.key || 'all'}
                      type="button"
                      onClick={() => setFilterTrangThai(tab.key)}
                      className={`cursor-pointer rounded-xl px-3 py-2 text-xs font-bold transition ${
                        filterTrangThai === tab.key
                          ? 'border border-teal-300 bg-[#00FFCC] text-slate-900 hover:bg-[#00e6b8]'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* 2. BỐ CỤC 2 CỘT */}
            {loadingList ? (
              <div className="rounded-3xl border border-slate-200/80 bg-white p-14 text-center shadow-2xs">
                <div className="mx-auto mb-3 h-9 w-9 animate-spin rounded-full border-4 border-[#00FFCC]/40 border-t-teal-600" />
                <p className="text-sm font-semibold text-slate-600">
                  Đang tải dữ liệu hợp đồng của bạn...
                </p>
              </div>
            ) : danhSachLoc.length === 0 ? (
              <div className="rounded-3xl border border-slate-200/80 bg-white p-12 text-center shadow-2xs">
                <h2 className="text-base font-bold text-slate-900">
                  Không tìm thấy hợp đồng thuê phòng nào
                </h2>
                <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
                  Bạn chỉ có thể xem các hợp đồng mà tài khoản của bạn có tên
                  trong danh sách thành viên lưu trú.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
                <div className="lg:col-span-4">
                  <DanhSachHopDongSidebar
                    danhSach={danhSachLoc}
                    selectedMaHDT={selectedMaHDT}
                    onSelect={handleSelectContract}
                    onOpenPdf={handleOpenPdfModal}
                  />
                </div>

                <div ref={detailSectionRef} className="lg:col-span-8">
                  {loadingDetail || !chiTiet ? (
                    <div className="flex min-h-[420px] flex-col items-center justify-center rounded-3xl border border-slate-200/80 bg-white p-12 text-center shadow-2xs">
                      <div className="mb-3 h-8 w-8 animate-spin rounded-full border-4 border-[#00FFCC]/40 border-t-teal-600" />
                      <p className="text-xs font-semibold text-slate-500">
                        Đang tải chi tiết hợp đồng...
                      </p>
                    </div>
                  ) : (
                    <div className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-2xs">
                      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-6 py-5">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h2 className="text-lg font-bold text-slate-900 sm:text-xl">
                              Hợp Đồng #{chiTiet.MaHDT}
                            </h2>
                            {chiTiet.MaHDTCu && (
                              <span className="rounded-full border border-teal-200 bg-teal-50 px-2.5 py-0.5 text-[11px] font-semibold text-teal-700">
                                {getLoaiLienKetLabel(chiTiet.LoaiLienKet)} từ HĐ
                                #{chiTiet.MaHDTCu}
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-xs font-medium text-slate-500">
                            {chuanHoaNFC(chiTiet.TenPhong)} —{' '}
                            {chuanHoaNFC(chiTiet.TenKhu)}
                            {chiTiet.DiaChiKhuTro || selectedTomTat?.DiaChiKhu
                              ? ` | ${chuanHoaNFC(
                                  chiTiet.DiaChiKhuTro ||
                                    selectedTomTat?.DiaChiKhu
                                )}`
                              : ''}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              handleOpenPdfModal(chiTiet.MaHDT, false)
                            }
                            className="cursor-pointer rounded-full border border-teal-300 bg-[#00FFCC] px-4 py-2 text-xs font-bold text-slate-900 shadow-2xs transition hover:bg-[#00e6b8]"
                          >
                            Xem hợp đồng
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              handleOpenPdfModal(chiTiet.MaHDT, true)
                            }
                            className="cursor-pointer rounded-full border border-teal-300 bg-teal-50 px-4 py-2 text-xs font-bold text-teal-900 transition hover:bg-teal-100"
                          >
                            Tải PDF
                          </button>

                          {coTheGuiYeuCauHuy && (
                            <button
                              type="button"
                              onClick={() => setCancelModalOpen(true)}
                              className="cursor-pointer rounded-full border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-bold text-rose-600 transition hover:bg-rose-100"
                            >
                              {laNguoiDaiDien
                                ? 'Yêu cầu thanh lý HĐ'
                                : 'Yêu cầu rời phòng'}
                            </button>
                          )}
                        </div>
                      </div>

                      {chiTiet.DaGuiYeuCauHuy && (
                        <div className="mx-6 mt-4 flex flex-col justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-3.5 sm:flex-row sm:items-center">
                          <div className="text-xs text-amber-900">
                            <p className="font-bold">
                              {laNguoiDaiDien
                                ? 'Yêu cầu thanh lý hợp đồng của bạn đã được gửi tới Ban quản lý!'
                                : 'Yêu cầu rời phòng của bạn đã được gửi tới Ban quản lý!'}
                            </p>
                            <p className="mt-0.5 text-amber-700">
                              Theo dõi phản hồi và lịch kiểm tra bàn giao phòng
                              tại mục Thông báo.
                            </p>
                          </div>
                          <Link
                            href="/nguoiThue/thongBao"
                            className="self-start whitespace-nowrap rounded-xl bg-amber-200/80 px-3.5 py-2 text-xs font-bold text-amber-950 no-underline hover:bg-amber-300 sm:self-center"
                          >
                            Mở Thông báo →
                          </Link>
                        </div>
                      )}

                      <ChiTietThongTinHopDong
                        chiTiet={chiTiet}
                        tomTat={selectedTomTat}
                      />
                    </div>
                  )}
                </div>
              </div>
            )}
          </main>

          {pdfModalMaHDT && dangTaiPdfModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-[1px]">
              <div className="rounded-2xl border border-teal-300 bg-white px-6 py-4 text-sm font-bold text-slate-900 shadow-lg">
                Đang tải bản xem hợp đồng #{pdfModalMaHDT}...
              </div>
            </div>
          )}

          {pdfModalMaHDT && !dangTaiPdfModal && chiTietPdfModal && (
            <HopDongPdfModal
              hopDong={chiTietPdfModal}
              tuDongTaiPdf={tuDongTaiPdf}
              onClose={() => {
                setPdfModalMaHDT(null);
                setChiTietPdfModal(null);
                setTuDongTaiPdf(false);
              }}
            />
          )}

          <YeuCauHuyHopDongModal
            open={cancelModalOpen}
            chiTiet={chiTiet}
            vaiTro={selectedTomTat?.VaiTroCuaToi || 'DaiDien'}
            submitting={submittingCancel}
            onClose={() => setCancelModalOpen(false)}
            onSubmit={handleSubmitCancelRequest}
          />
        </div>
      )}
    </ProtectedRoute>
  );
}