// client/src/app/nguoiThue/tamTru/page.tsx
'use client';

import React, { useEffect, useState, useCallback, useMemo } from 'react';
import ProtectedRoute from '@/components/common/ProtectedRoute';
import NguoiThueHeader from '@/components/layout/NguoiThueHeader';
import { useAlertModal } from '@/components/common/AlertModalProvider';
import {
  LichSuHoSoTamTruItem,
  tamTruService,
  TamTruItem,
  ThongTinChuTroTamTru,
} from '@/services/tamTru.service';
import { getLoaiLienKetLabel } from '@/utils/hopDongNguoiThue.util';

const formatDateVN = (dateStr?: string | null) => {
  if (!dateStr) return '—';
  const parts = dateStr.slice(0, 10).split('-');
  return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : dateStr;
};

const getHoSoDotBadge = (status: string) => {
  switch (status) {
    case 'DaDangKy':
      return {
        text: 'Đã đăng ký',
        cls: 'bg-emerald-100 text-emerald-800 border-emerald-200',
      };
    case 'DaGiaHan':
      return {
        text: 'Đã gia hạn',
        cls: 'bg-teal-100 text-teal-800 border-teal-200',
      };
    case 'DangCho':
      return {
        text: 'Đang chờ duyệt',
        cls: 'bg-amber-100 text-amber-800 border-amber-200',
      };
    case 'CanCapNhat':
      return {
        text: 'Cần cập nhật CT01',
        cls: 'bg-orange-100 text-orange-800 border-orange-300',
      };
    case 'CanXoaTamTru':
      return {
        text: 'Cần xóa tạm trú',
        cls: 'bg-rose-600 text-white border-rose-600',
      };
    case 'HetHan':
      return {
        text: 'Hết hạn',
        cls: 'bg-rose-100 text-rose-700 border-rose-200',
      };
    case 'DaChuyenTiep':
      return {
        text: 'Đã chuyển tiếp',
        cls: 'bg-sky-100 text-sky-800 border-sky-200',
      };
    case 'DaHuyTamTru':
    case 'DaHuy':
      return {
        text: 'Đã xóa tạm trú',
        cls: 'bg-slate-200 text-slate-700 border-slate-300',
      };
    case 'DaKetThuc':
      return {
        text: 'Đã kết thúc',
        cls: 'bg-slate-100 text-slate-500 border-slate-200',
      };
    default:
      return {
        text: 'Chưa đăng ký',
        cls: 'bg-rose-50 text-rose-700 border-rose-200',
      };
  }
};

export default function NguoiThueTamTruPage() {
  const { showSuccess, showError, showConfirm } = useAlertModal();
  const [danhSach, setDanhSach] = useState<TamTruItem[]>([]);
  const [chuTro, setChuTro] = useState<ThongTinChuTroTamTru | null>(null);
  const [loading, setLoading] = useState(true);
  const [submittingId, setSubmittingId] = useState<number | null>(null);
  const [expandedRenewId, setExpandedRenewId] = useState<number | null>(null);
  const [showLichSu, setShowLichSu] = useState(false);

  // Cache lịch sử các đợt HoSoTamTru theo MaCTHDT
  const [openHistoryId, setOpenHistoryId] = useState<number | null>(null);
  const [loadingHistoryId, setLoadingHistoryId] = useState<number | null>(null);
  const [historyMap, setHistoryMap] = useState<
    Record<number, LichSuHoSoTamTruItem[]>
  >({});

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const res = await tamTruService.getCuaToi();
      setDanhSach(res.data.danhSach || []);
      setChuTro(res.data.thongTinChuTro || null);
    } catch (err: unknown) {
      showError(
        err instanceof Error
          ? err.message
          : 'Không thể tải thông tin tạm trú.'
      );
    } finally {
      setLoading(false);
    }
  }, [showError]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const { dsHienTai, dsLichSu } = useMemo(() => {
    const active: TamTruItem[] = [];
    const history: TamTruItem[] = [];
    for (const item of danhSach) {
      if (
        (item.HopDongDangHieuLuc && !item.DaChuyenTiep) ||
        item.CanHuyTamTru
      ) {
        active.push(item);
      } else {
        history.push(item);
      }
    }
    return { dsHienTai: active, dsLichSu: history };
  }, [danhSach]);

  const handleCopy = (label: string, value?: string) => {
    if (!value) return;
    navigator.clipboard.writeText(value);
    showSuccess(`Đã sao chép ${label}: ${value}`, 'Đã sao chép', 1.2);
  };

  const toggleLichSuDot = async (maCTHDT: number) => {
    if (openHistoryId === maCTHDT) {
      setOpenHistoryId(null);
      return;
    }
    setOpenHistoryId(maCTHDT);
    if (historyMap[maCTHDT]) return;

    try {
      setLoadingHistoryId(maCTHDT);
      const res = await tamTruService.getLichSuHoSo(maCTHDT);
      setHistoryMap((prev) => ({
        ...prev,
        [maCTHDT]: res.data.lichSu || [],
      }));
    } catch (err: unknown) {
      showError(
        err instanceof Error
          ? err.message
          : 'Không thể tải lịch sử các đợt tạm trú.'
      );
      setOpenHistoryId(null);
    } finally {
      setLoadingHistoryId(null);
    }
  };

  const handleChonHinhThuc = (
    item: TamTruItem,
    hinhThuc: 'TuLam' | 'ChuTroLamGiup'
  ) => {
    const laCapNhatCT01 = Boolean(item.CanCapNhatChuHo);
    const laGiaHan =
      !laCapNhatCT01 &&
      (item.CanGiaHanTamTru || Boolean(item.CoTamTruKyTruoc));
    const nhan = laCapNhatCT01
      ? 'cập nhật chủ hộ tạm trú (CT01)'
      : laGiaHan
        ? 'gia hạn tạm trú'
        : 'tạm trú';

    const title =
      hinhThuc === 'ChuTroLamGiup'
        ? `Yêu cầu Chủ trọ làm giúp ${nhan}`
        : `Xác nhận tự khai báo ${nhan} trên VNeID`;
    const msg =
      hinhThuc === 'ChuTroLamGiup'
        ? `Hệ thống sẽ chuyển trạng thái của bạn sang "Chờ duyệt" và gửi thông báo tới Quản lý/Chủ trọ để thực hiện ${nhan} giúp cho phòng ${item.TenPhong}. Tiếp tục?`
        : `Trạng thái sẽ chuyển sang "Chờ duyệt" và hiển thị thông tin chỗ ở, CCCD Chủ trọ để bạn tự gửi hồ sơ ${nhan} trên ứng dụng VNeID. Tiếp tục?`;

    showConfirm(msg, title, async () => {
      try {
        setSubmittingId(item.MaCTHDT);
        const res = await tamTruService.chonHinhThuc({
          maCTHDT: item.MaCTHDT,
          maHDT: item.MaHDT,
          hinhThuc,
        });
        showSuccess(res.message, 'Thành công', 1.5);
        setExpandedRenewId(null);
        setHistoryMap((prev) => {
          const next = { ...prev };
          delete next[item.MaCTHDT];
          return next;
        });
        await loadData();
      } catch (err: unknown) {
        showError(
          err instanceof Error
            ? err.message
            : 'Không thể cập nhật hình thức tạm trú.'
        );
      } finally {
        setSubmittingId(null);
      }
    });
  };

  const renderBadge = (item: TamTruItem) => {
    switch (item.TrangThaiHienThi) {
      case 'DaChuyenTiep':
        return (
          <span className="px-3 py-1 rounded-full text-xs font-bold bg-sky-50 text-sky-700 border border-sky-200">
            {item.MaHDTKeTiep
              ? `Đã chuyển tiếp sang HĐ #${item.MaHDTKeTiep}`
              : 'Đã chuyển tiếp'}
          </span>
        );
      case 'DaHuyTamTru':
      case 'DaHuy':
        return (
          <span className="px-3 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-600 border border-slate-200">
            Đã xóa tạm trú
          </span>
        );
      case 'DaKetThuc':
        return (
          <span className="px-3 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-500 border border-slate-200">
            Đã kết thúc
          </span>
        );
      case 'CanXoaTamTru':
      case 'CanHuy':
        return (
          <span className="px-3 py-1 rounded-full text-xs font-bold bg-rose-600 text-white">
            Cần xóa tạm trú
          </span>
        );
      case 'HetHan':
        return (
          <span className="px-3 py-1 rounded-full text-xs font-bold bg-rose-100 text-rose-700 border border-rose-200">
            Hết hạn tạm trú
          </span>
        );
      case 'SapHetHan':
        return (
          <span className="px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-300">
            Sắp hết hạn (Còn {item.SoNgayConLai} ngày)
          </span>
        );
      case 'CanCapNhat':
        return (
          <span className="px-3 py-1 rounded-full text-xs font-bold bg-orange-100 text-orange-800 border border-orange-300">
            Cần cập nhật chủ hộ (CT01)
          </span>
        );
      case 'DangCho':
        return (
          <span className="px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-200">
            Chờ duyệt (
            {item.HinhThucTamTru === 'TuLam'
              ? 'Tự làm VNeID'
              : 'Nhờ chủ trọ làm giúp'}
            )
          </span>
        );
      case 'DaGiaHan':
        return (
          <span className="px-3 py-1 rounded-full text-xs font-bold bg-teal-100 text-teal-800 border border-teal-200">
            Đã gia hạn tạm trú
          </span>
        );
      case 'DaDangKy':
        return (
          <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
            Đang tạm trú
          </span>
        );
      default:
        return (
          <span className="px-3 py-1 rounded-full text-xs font-bold bg-rose-100 text-rose-700 border border-rose-200">
            Chưa đăng ký
          </span>
        );
    }
  };

  const renderChonHinhThucButtons = (item: TamTruItem, laGiaHan: boolean) => (
    <div className="space-y-3">
      <p className="text-sm font-semibold text-slate-800">
        {item.CanCapNhatChuHo
          ? 'Người đại diện hợp đồng đã thay đổi. Vui lòng chọn hình thức cập nhật lại chủ hộ tạm trú (CT01):'
          : laGiaHan
            ? 'Vui lòng chọn 1 trong 2 cách để làm thủ tục gia hạn tạm trú:'
            : 'Bạn chưa đăng ký tạm trú cho phòng này. Vui lòng chọn 1 trong 2 cách:'}
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button
          type="button"
          disabled={submittingId === item.MaCTHDT}
          onClick={() => handleChonHinhThuc(item, 'ChuTroLamGiup')}
          className="p-4 rounded-2xl border-2 border-[#00FFCC] bg-[#00FFCC]/15 hover:bg-[#00FFCC]/30 text-left transition cursor-pointer disabled:opacity-60"
        >
          <p className="text-sm font-bold text-slate-900">
            1. Yêu cầu Chủ trọ{' '}
            {item.CanCapNhatChuHo
              ? 'cập nhật CT01 giúp'
              : laGiaHan
                ? 'gia hạn giúp'
                : 'làm giúp'}
          </p>
          <p className="text-xs text-slate-600 mt-1">
            Gửi yêu cầu để Chủ trọ / Quản lý dùng thông tin CCCD của bạn khai
            báo hộ trên VNeID.
          </p>
        </button>

        <button
          type="button"
          disabled={submittingId === item.MaCTHDT}
          onClick={() => handleChonHinhThuc(item, 'TuLam')}
          className="p-4 rounded-2xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-left transition cursor-pointer disabled:opacity-60"
        >
          <p className="text-sm font-bold text-slate-900">
            2. Tôi tự{' '}
            {item.CanCapNhatChuHo
              ? 'cập nhật'
              : laGiaHan
                ? 'gia hạn'
                : 'làm'}{' '}
            trên VNeID
          </p>
          <p className="text-xs text-slate-600 mt-1">
            Hiển thị thông tin địa chỉ & CCCD Chủ trọ để bạn tự gửi hồ sơ trên
            ứng dụng VNeID.
          </p>
        </button>
      </div>
    </div>
  );

  const renderCard = (item: TamTruItem, isHistory = false) => {
    const laGiaHan =
      !item.CanCapNhatChuHo &&
      (item.CanGiaHanTamTru || Boolean(item.CoTamTruKyTruoc));
    const dangCoTamTru = ['DaDangKy', 'DaGiaHan'].includes(item.TamTru);
    const hienNutKhaiBaoNgay =
      item.HopDongDangHieuLuc &&
      !item.DaChuyenTiep &&
      (item.TamTru === 'ChuaDangKy' ||
        item.TamTru === 'HetHan' ||
        item.TamTru === 'CanCapNhat' ||
        item.DaHetHanTamTru ||
        item.CanCapNhatChuHo);

    const boxStyle = item.DaChuyenTiep
      ? 'bg-slate-50 border-slate-200 text-slate-700'
      : item.CanHuyTamTru || item.DaHetHanTamTru || item.TamTru === 'HetHan'
        ? 'bg-rose-50 border-rose-200 text-rose-900'
        : item.SapHetHanTamTru
          ? 'bg-amber-50 border-amber-300 text-amber-900'
          : 'bg-emerald-50 border-emerald-200 text-emerald-900';

    const lichSuDot = historyMap[item.MaCTHDT] || [];

    return (
      <div
        key={item.MaCTHDT}
        className={`bg-white border rounded-3xl p-6 shadow-xs space-y-5 ${
          isHistory ? 'border-slate-200/80 opacity-90' : 'border-slate-200'
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold text-slate-900">
                Phòng {item.TenPhong} — {item.TenKhu}
              </h2>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">
                HĐ #{item.MaHDT}
              </span>
              {item.MaHDTCu && (
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-teal-50 text-teal-700 border border-teal-200">
                  {getLoaiLienKetLabel(item.LoaiLienKet)} từ HĐ #{item.MaHDTCu}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-1">{item.DiaChiKhu}</p>
            <p className="text-xs text-slate-500 mt-0.5">
              Thời hạn hợp đồng: <b>{formatDateVN(item.NgayBDHopDong)}</b> đến{' '}
              <b>{formatDateVN(item.NgayKTHopDong)}</b> • Vai trò:{' '}
              <b>{item.VaiTro === 'DaiDien' ? 'Người đại diện' : 'Ở ghép'}</b>
            </p>
            {item.NgayDi && (
              <p className="text-xs text-amber-700 font-semibold mt-0.5">
                Ngày rời đi ghi nhận: {formatDateVN(item.NgayDi)}
              </p>
            )}
          </div>
          {renderBadge(item)}
        </div>

        {(dangCoTamTru ||
          item.TamTru === 'HetHan' ||
          item.TamTru === 'CanXoaTamTru' ||
          item.DaChuyenTiep) &&
          item.NgayBDTamTru &&
          item.NgayKTTamTru && (
            <div
              className={`p-4 rounded-2xl border flex flex-wrap items-center justify-between gap-3 ${boxStyle}`}
            >
              <div className="space-y-0.5">
                <p className="text-sm font-bold">
                  Thời hạn tạm trú: {formatDateVN(item.NgayBDTamTru)} →{' '}
                  {formatDateVN(item.NgayKTTamTru)}
                </p>
                <p className="text-xs opacity-90">
                  {item.DaChuyenTiep
                    ? `Đã chuyển tiếp sang Hợp đồng #${item.MaHDTKeTiep} tại cùng cơ sở — không cần xóa tạm trú.`
                    : item.CanHuyTamTru
                      ? 'Hợp đồng đã kết thúc / bạn đã rời cơ sở này trước hạn tạm trú. Vui lòng phối hợp Chủ trọ xóa tạm trú trên VNeID.'
                      : item.SoNgayConLai !== null
                        ? item.SoNgayConLai > 0
                          ? item.SapHetHanTamTru
                            ? `Sắp hết hạn — Còn lại ${item.SoNgayConLai} ngày hiệu lực. Nên làm gia hạn trước khi hết hạn.`
                            : `Còn lại ${item.SoNgayConLai} ngày hiệu lực.`
                          : item.SoNgayConLai === 0
                            ? 'Hết hạn vào hôm nay.'
                            : `Đã hết hạn ${Math.abs(item.SoNgayConLai)} ngày.`
                        : 'Đã xác nhận tạm trú hợp lệ.'}
                </p>
              </div>

              {item.CanHuyTamTru && (
                <span className="px-3 py-1 rounded-xl bg-rose-100 text-rose-700 text-xs font-bold border border-rose-200">
                  Chờ Chủ trọ xác nhận đã xóa tạm trú
                </span>
              )}

              {item.SapHetHanTamTru && !hienNutKhaiBaoNgay && (
                <button
                  type="button"
                  onClick={() =>
                    setExpandedRenewId(
                      expandedRenewId === item.MaCTHDT ? null : item.MaCTHDT
                    )
                  }
                  className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold cursor-pointer transition"
                >
                  {expandedRenewId === item.MaCTHDT
                    ? 'Ẩn tùy chọn gia hạn'
                    : 'Yêu cầu gia hạn tạm trú'}
                </button>
              )}
            </div>
          )}

        {item.SapHetHanTamTru &&
          expandedRenewId === item.MaCTHDT &&
          renderChonHinhThucButtons(item, true)}

        {hienNutKhaiBaoNgay && renderChonHinhThucButtons(item, laGiaHan)}

        {item.TamTru === 'ChuaDangKy' &&
          !item.HopDongDangHieuLuc &&
          !item.DaChuyenTiep && (
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
              Hợp đồng này đã kết thúc hoặc bạn đã rời đi nên không còn yêu cầu
              khai báo tạm trú.
            </div>
          )}

        {item.TamTru === 'DangCho' && !item.DaChuyenTiep && (
          <div className="space-y-4">
            {item.HinhThucTamTru === 'ChuTroLamGiup' ? (
              <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm text-amber-900">
                <p>
                  Bạn đã gửi yêu cầu <b>nhờ Chủ trọ / Quản lý làm giúp</b>. Sau
                  khi thủ tục trên VNeID hoàn tất, Chủ trọ sẽ cập nhật thời hạn
                  tạm trú tại đây.
                </p>
                {item.HopDongDangHieuLuc && (
                  <button
                    type="button"
                    disabled={submittingId === item.MaCTHDT}
                    onClick={() => handleChonHinhThuc(item, 'TuLam')}
                    className="px-3 py-1.5 rounded-xl bg-white border border-amber-300 text-amber-900 text-xs font-bold hover:bg-amber-100 cursor-pointer shrink-0"
                  >
                    Đổi sang tự làm VNeID
                  </button>
                )}
              </div>
            ) : (
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-bold text-slate-900">
                    Thông tin hỗ trợ tự khai báo trên ứng dụng VNeID (Mức 2)
                  </p>
                  {item.HopDongDangHieuLuc && (
                    <button
                      type="button"
                      disabled={submittingId === item.MaCTHDT}
                      onClick={() => handleChonHinhThuc(item, 'ChuTroLamGiup')}
                      className="px-3 py-1.5 rounded-xl bg-white border border-slate-300 text-slate-700 text-xs font-bold hover:bg-slate-100 cursor-pointer"
                    >
                      Đổi sang nhờ Chủ trọ làm giúp
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-3 bg-white rounded-xl border border-slate-200 flex items-center justify-between gap-2">
                    <div>
                      <span className="text-slate-400 block">
                        Chủ sở hữu chỗ ở hợp pháp
                      </span>
                      <span className="font-bold text-slate-900">
                        {chuTro?.HoTen || 'Chủ trọ'}
                      </span>
                    </div>
                    {chuTro?.HoTen && (
                      <button
                        type="button"
                        onClick={() =>
                          handleCopy('Họ tên chủ trọ', chuTro.HoTen)
                        }
                        className="px-2.5 py-1 rounded-lg bg-[#00FFCC]/30 text-slate-900 font-bold cursor-pointer"
                      >
                        Copy
                      </button>
                    )}
                  </div>

                  <div className="p-3 bg-white rounded-xl border border-slate-200 flex items-center justify-between gap-2">
                    <div>
                      <span className="text-slate-400 block">
                        Số CCCD Chủ trọ
                      </span>
                      <span className="font-bold text-slate-900">
                        {chuTro?.CCCD || 'Liên hệ quản lý'}
                      </span>
                    </div>
                    {chuTro?.CCCD && (
                      <button
                        type="button"
                        onClick={() => handleCopy('CCCD chủ trọ', chuTro.CCCD)}
                        className="px-2.5 py-1 rounded-lg bg-[#00FFCC]/30 text-slate-900 font-bold cursor-pointer"
                      >
                        Copy
                      </button>
                    )}
                  </div>

                  <div className="sm:col-span-2 p-3 bg-white rounded-xl border border-slate-200 flex items-center justify-between gap-2">
                    <div>
                      <span className="text-slate-400 block">
                        Địa chỉ tạm trú
                      </span>
                      <span className="font-bold text-slate-900">
                        Phòng {item.TenPhong}, {item.DiaChiKhu}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopy(
                          'Địa chỉ tạm trú',
                          `Phòng ${item.TenPhong}, ${item.DiaChiKhu}`
                        )
                      }
                      className="px-2.5 py-1 rounded-lg bg-[#00FFCC]/30 text-slate-900 font-bold cursor-pointer shrink-0"
                    >
                      Copy
                    </button>
                  </div>
                </div>

                <ol className="list-decimal list-inside text-xs text-slate-600 space-y-1 pt-1">
                  <li>
                    Mở <b>VNeID</b> → <b>Thủ tục hành chính</b> →{' '}
                    <b>{laGiaHan ? 'Gia hạn tạm trú' : 'Đăng ký tạm trú'}</b> →{' '}
                    <b>Tạo mới yêu cầu</b>.
                  </li>
                  <li>
                    Điền địa chỉ, thời hạn đến ngày{' '}
                    <b>{formatDateVN(item.NgayKTHopDong)}</b> và thông tin Chủ
                    trọ ở trên.
                  </li>
                  <li>
                    Chọn xác nhận qua VNeID của chủ sở hữu hoặc đính kèm Hợp
                    đồng thuê phòng → Gửi hồ sơ.
                  </li>
                </ol>
              </div>
            )}
          </div>
        )}

        {/* Xem lịch sử các đợt HoSoTamTru của lượt cư trú này */}
        <div className="pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={() => toggleLichSuDot(item.MaCTHDT)}
            className="text-xs font-bold text-teal-700 hover:text-teal-900 cursor-pointer"
          >
            {openHistoryId === item.MaCTHDT
              ? 'Ẩn lịch sử các đợt tạm trú ▲'
              : `Xem lịch sử các đợt hồ sơ tạm trú (${
                  item.SoDotTamTru || 1
                } đợt) ▼`}
          </button>

          {openHistoryId === item.MaCTHDT && (
            <div className="mt-3 space-y-2">
              {loadingHistoryId === item.MaCTHDT ? (
                <p className="text-xs text-slate-500">Đang tải lịch sử...</p>
              ) : lichSuDot.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Chưa có bản ghi chi tiết nào.
                </p>
              ) : (
                lichSuDot.map((dot, idx) => {
                  const b = getHoSoDotBadge(dot.TrangThai);
                  return (
                    <div
                      key={dot.MaHSTT}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs flex flex-wrap items-center justify-between gap-2"
                    >
                      <div className="space-y-0.5">
                        <p className="font-bold text-slate-800">
                          Đợt #{lichSuDot.length - idx} •{' '}
                          {dot.NgayBD && dot.NgayKT
                            ? `${formatDateVN(dot.NgayBD)} → ${formatDateVN(
                                dot.NgayKT
                              )}`
                            : 'Chưa có thời hạn'}
                        </p>
                        {dot.GhiChu && (
                          <p className="text-[11px] text-slate-600 italic">
                            {dot.GhiChu}
                          </p>
                        )}
                      </div>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${b.cls}`}
                      >
                        {b.text}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <ProtectedRoute allowedRoles={['KhachThue']}>
      {(user) => (
        <div className="min-h-screen bg-[#F8FAFC] text-slate-900">
          <NguoiThueHeader user={user} />

          <main className="max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
            <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-xs">
              <span className="inline-block px-3 py-1 rounded-full text-[11px] font-bold bg-[#00FFCC] text-slate-900 mb-2">
                Khai báo cư trú • VNeID
              </span>
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
                Thông Tin Tạm Trú Của Tôi
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 mt-1">
                Chọn hình thức nhờ Chủ trọ khai báo hộ hoặc tự thực hiện trên
                ứng dụng VNeID và theo dõi đầy đủ lịch sử các đợt tạm trú của
                bạn.
              </p>
            </div>

            {loading ? (
              <div className="bg-white border border-slate-200 rounded-3xl p-10 text-center text-sm font-semibold text-slate-500">
                Đang tải dữ liệu tạm trú...
              </div>
            ) : danhSach.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-3xl p-10 text-center text-sm text-slate-500">
                Bạn hiện chưa có hợp đồng thuê phòng nào trong hệ thống.
              </div>
            ) : (
              <div className="space-y-6">
                {dsHienTai.length > 0 && (
                  <section className="space-y-4">
                    <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500 px-1">
                      Đang hiệu lực & Cần xử lý ({dsHienTai.length})
                    </h2>
                    <div className="space-y-4">
                      {dsHienTai.map((item) => renderCard(item, false))}
                    </div>
                  </section>
                )}

                {dsLichSu.length > 0 && (
                  <section className="space-y-3">
                    <button
                      type="button"
                      onClick={() => setShowLichSu((prev) => !prev)}
                      className="w-full flex items-center justify-between px-4 py-3 rounded-2xl bg-white border border-slate-200 hover:bg-slate-50 text-xs sm:text-sm font-bold text-slate-700 cursor-pointer transition"
                    >
                      <span>
                        Lịch sử cư trú các kỳ trước ({dsLichSu.length})
                      </span>
                      <span className="text-slate-500">
                        {showLichSu || dsHienTai.length === 0
                          ? 'Thu gọn ▲'
                          : 'Xem chi tiết ▼'}
                      </span>
                    </button>

                    {(showLichSu || dsHienTai.length === 0) && (
                      <div className="space-y-4">
                        {dsLichSu.map((item) => renderCard(item, true))}
                      </div>
                    )}
                  </section>
                )}
              </div>
            )}
          </main>
        </div>
      )}
    </ProtectedRoute>
  );
}