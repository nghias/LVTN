// client/src/app/chuTro/dienNuoc/them/page.tsx
'use client';

import React, { useEffect, useState, useRef } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import ProtectedRoute from '@/components/common/ProtectedRoute';
import QuanLyHeader from '@/components/layout/QuanLyHeader';
import BackButton from '@/components/common/BackButton';
import { useAlertModal } from '@/components/common/AlertModalProvider';
import {
  useSessionState,
  hasPageSessionFilters,
} from '@/hooks/useSessionState';
import { FormError, inputErrorClass } from '@/utils/formValidation';
import {
  dienNuocService,
  DienNuocKhuOption,
  GiaDienNuocItem,
  PhongDienNuocOption,
  LoaiChiSo,
} from '@/services/dienNuoc.service';

interface RoomInputState {
  soDienMoi: string;
  soNuocMoi: string;
  ghiChu: string;
}

const getTodayLocalYMD = (): string => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const formatDateVN = (ymd: string): string => {
  if (!ymd) return '';
  const parts = ymd.slice(0, 10).split('-');
  return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : ymd;
};

const formatMonthVN = (ym: string): string => {
  if (!ym) return '';
  const parts = ym.slice(0, 7).split('-');
  return parts.length === 2 ? `${parts[1]}/${parts[0]}` : ym;
};

const getRoomStatusMeta = (trangThai: string) => {
  switch (trangThai) {
    case 'DangThue':
      return { label: 'Đang thuê', cls: 'bg-emerald-100 text-emerald-800' };
    case 'DaDatCoc':
      return { label: 'Đã đặt cọc', cls: 'bg-amber-100 text-amber-800' };
    case 'BaoTri':
      return { label: 'Bảo trì', cls: 'bg-rose-100 text-rose-700' };
    default:
      return { label: 'Trống', cls: 'bg-slate-200 text-slate-700' };
  }
};

const DEFAULT_GIA_HIEN_TAI: GiaDienNuocItem = {
  MaGia: 1,
  MaKhu: null,
  TenKhu: null,
  GiaDien: 3800,
  GiaNuoc: 18000,
  NgayApDung: '2026-08-01',
  GhiChu: null,
  PhamViApDung: 'ToanHeThong',
  TenPhamVi: 'Toàn hệ thống',
};

export default function ThemChiSoDienNuocPage() {
  const router = useRouter();
  const pathname = usePathname();
  const { showSuccess, showError } = useAlertModal();

  const ngayGhiHomNay = getTodayLocalYMD();
  const thangHienTai = ngayGhiHomNay.slice(0, 7);

  const [khuTroList, setKhuTroList] = useState<DienNuocKhuOption[]>([]);
  const [phongList, setPhongList] = useState<PhongDienNuocOption[]>([]);
  const [giaHienTai, setGiaHienTai] =
    useState<GiaDienNuocItem>(DEFAULT_GIA_HIEN_TAI);

  const [selectedMaKhu, setSelectedMaKhu] = useSessionState<string>(
    'selectedMaKhu',
    ''
  );
  const [thangNam, setThangNam] = useSessionState<string>(
    'thangNam',
    thangHienTai
  );
  const [loaiChiSoDot, setLoaiChiSoDot] = useSessionState<LoaiChiSo>(
    'loaiChiSoDot',
    'DinhKy'
  );
  const [filterMode, setFilterMode] = useSessionState<
    'CHUA_GHI' | 'DANG_THUE' | 'TAT_CA'
  >('filterMode', 'CHUA_GHI');
  const [searchRoom, setSearchRoom, isFilterReady] = useSessionState<string>(
    'searchRoom',
    ''
  );

  const [inputsByRoom, setInputsByRoom] = useState<
    Record<number, RoomInputState>
  >({});
  const [attemptedSubmit, setAttemptedSubmit] = useState<boolean>(false);
  const [globalTableError, setGlobalTableError] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState<boolean>(false);

  const initializedKhuRef = useRef<boolean>(false);
  const laThangHienTai = thangNam === thangHienTai;

  useEffect(() => {
    if (!isFilterReady) return;
    let isMounted = true;

    const loadOptions = async () => {
      try {
        setLoading(true);
        const res = await dienNuocService.getOptions(thangNam);
        if (!isMounted) return;

        if (res.success && res.data) {
          const khus: DienNuocKhuOption[] = res.data.khuTroList || [];
          const phongs: PhongDienNuocOption[] = res.data.phongList || [];
          setKhuTroList(khus);
          setPhongList(phongs);
          if (res.data.giaHienTai) setGiaHienTai(res.data.giaHienTai);

          if (
            !initializedKhuRef.current &&
            !hasPageSessionFilters(pathname) &&
            khus.length > 0
          ) {
            setSelectedMaKhu(String(khus[0].MaKhu));
          }
          initializedKhuRef.current = true;
        } else {
          showError(res.message || 'Không thể tải danh sách phòng trọ');
        }
      } catch {
        if (isMounted) showError('Lỗi kết nối máy chủ');
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    loadOptions();

    return () => {
      isMounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [thangNam, isFilterReady]);

  const handleChangeMonth = (rawMonth: string) => {
    const safeMonth = rawMonth || thangHienTai;
    setThangNam(safeMonth);
    setInputsByRoom({});
    setAttemptedSubmit(false);
    setGlobalTableError(null);
  };

  const handleBackToList = () => {
    if (typeof window !== 'undefined' && window.history.length > 1) {
      router.back();
    } else {
      router.push('/chuTro/dienNuoc');
    }
  };

  const handleInputChange = (
    maPhong: number,
    field: 'soDienMoi' | 'soNuocMoi' | 'ghiChu',
    value: string
  ) => {
    if (!laThangHienTai) return;
    const cleanVal =
      field === 'ghiChu' ? value.slice(0, 255) : value.replace(/\D/g, '');
    setGlobalTableError(null);
    setInputsByRoom((prev) => ({
      ...prev,
      [maPhong]: {
        soDienMoi: prev[maPhong]?.soDienMoi ?? '',
        soNuocMoi: prev[maPhong]?.soNuocMoi ?? '',
        ghiChu: prev[maPhong]?.ghiChu ?? '',
        [field]: cleanVal,
      },
    }));
  };

  const handleKeepSameAsOld = (room: PhongDienNuocOption) => {
    if (!laThangHienTai) return;
    setGlobalTableError(null);
    setInputsByRoom((prev) => ({
      ...prev,
      [room.MaPhong]: {
        soDienMoi: String(room.SoDienGoiY ?? 0),
        soNuocMoi: String(room.SoNuocGoiY ?? 0),
        ghiChu: prev[room.MaPhong]?.ghiChu ?? '',
      },
    }));
  };

  const handleClearRow = (maPhong: number) => {
    setInputsByRoom((prev) => {
      const next = { ...prev };
      delete next[maPhong];
      return next;
    });
  };

  const handleKeyDownJumpNext = (
    e: React.KeyboardEvent<HTMLInputElement>,
    prefix: 'dien' | 'nuoc',
    currentIndex: number,
    visibleRoomIds: number[]
  ) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      for (let i = currentIndex + 1; i < visibleRoomIds.length; i++) {
        const nextEl = document.getElementById(
          `input-${prefix}-${visibleRoomIds[i]}`
        ) as HTMLInputElement | null;
        if (nextEl && !nextEl.disabled) {
          nextEl.focus();
          nextEl.select();
          break;
        }
      }
    }
  };

  const roomsInKhu = selectedMaKhu
    ? phongList.filter((p) => Number(p.MaKhu) === Number(selectedMaKhu))
    : phongList;

  const displayedRooms = roomsInKhu.filter((room) => {
    if (filterMode === 'CHUA_GHI' && room.DaGhiThangNay) return false;
    if (filterMode === 'DANG_THUE' && room.TrangThai !== 'DangThue')
      return false;
    if (searchRoom.trim() !== '') {
      const kw = searchRoom.trim().toLowerCase();
      if (
        !room.TenPhong.toLowerCase().includes(kw) &&
        !room.TenKhu.toLowerCase().includes(kw)
      ) {
        return false;
      }
    }
    return true;
  });

  // Các phòng có gõ ít nhất 1 trong 2 ô số mới (chỉ tính khi đang ở tháng hiện tại)
  const touchedRoomEntries = laThangHienTai
    ? phongList.filter((room) => {
        if (room.DaGhiThangNay && loaiChiSoDot === 'DinhKy') return false;
        const entry = inputsByRoom[room.MaPhong];
        return entry && (entry.soDienMoi !== '' || entry.soNuocMoi !== '');
      })
    : [];

  // Các phòng đã điền đầy đủ cả 2 ô số mới
  const filledRoomEntries = touchedRoomEntries.filter((room) => {
    const entry = inputsByRoom[room.MaPhong];
    return entry && entry.soDienMoi !== '' && entry.soNuocMoi !== '';
  });

  const handleBulkSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAttemptedSubmit(true);

    if (!laThangHienTai) {
      setGlobalTableError(
        `Ngày ghi được cố định theo ngày hôm nay (${formatDateVN(ngayGhiHomNay)}). Vui lòng chuyển bộ lọc về tháng hiện tại (${formatMonthVN(thangHienTai)}) để ghi chỉ số mới!`
      );
      return;
    }

    if (touchedRoomEntries.length === 0) {
      setGlobalTableError(
        'Vui lòng nhập đầy đủ Số điện mới và Số nước mới cho ít nhất 1 phòng trước khi lưu!'
      );
      return;
    }

    let hasValidationError = false;
    for (const room of touchedRoomEntries) {
      const entry = inputsByRoom[room.MaPhong];
      const dienCu = room.SoDienGoiY ?? 0;
      const nuocCu = room.SoNuocGoiY ?? 0;

      if (entry.soDienMoi === '' || entry.soNuocMoi === '') {
        hasValidationError = true;
        continue;
      }

      if (
        Number(entry.soDienMoi) < dienCu ||
        Number(entry.soNuocMoi) < nuocCu
      ) {
        hasValidationError = true;
      }
    }

    if (hasValidationError) {
      setGlobalTableError(
        'Một số phòng đang nhập thiếu hoặc có chỉ số mới nhỏ hơn chỉ số cũ. Vui lòng kiểm tra các ô báo đỏ bên dưới!'
      );
      return;
    }

    setGlobalTableError(null);

    try {
      setSubmitting(true);
      const ngayGhiThucTe = getTodayLocalYMD();
      const payload = {
        NgayGhi: ngayGhiThucTe,
        LoaiChiSo: loaiChiSoDot,
        DanhSachChiSo: filledRoomEntries.map((room) => ({
          MaPhong: room.MaPhong,
          SoDienMoi: Number(inputsByRoom[room.MaPhong].soDienMoi),
          SoNuocMoi: Number(inputsByRoom[room.MaPhong].soNuocMoi),
          LoaiChiSo: loaiChiSoDot,
          GhiChu: inputsByRoom[room.MaPhong].ghiChu?.trim() || null,
        })),
      };

      const res = await dienNuocService.createBulkChiSo(payload);

      if (res.success) {
        showSuccess(
          res.message ||
            `Đã lưu chỉ số cho ${filledRoomEntries.length} phòng!`,
          'Thành công',
          1.5,
          () => {
            handleBackToList();
          }
        );
      } else {
        showError(res.message || 'Không thể lưu chỉ số điện nước');
      }
    } catch {
      showError('Lỗi kết nối máy chủ');
    } finally {
      setSubmitting(false);
    }
  };

  const soPhongDaGhiKhu = roomsInKhu.filter((r) => r.DaGhiThangNay).length;
  const soPhongChuaGhiKhu = roomsInKhu.length - soPhongDaGhiKhu;
  const visibleRoomIds = displayedRooms.map((r) => r.MaPhong);

  return (
    <ProtectedRoute allowedRoles={['ChuTro', 'QuanLy']}>
      {(user) => (
        <div className="min-h-screen flex flex-col bg-white text-slate-900">
          <QuanLyHeader user={user} />

          <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-slate-200">
              <div>
                <BackButton
                  fallbackHref="/chuTro/dienNuoc"
                  label="← Quay lại danh sách Chỉ số điện nước"
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-slate-900 transition cursor-pointer bg-transparent border-0 p-0"
                />
                <div className="flex flex-wrap items-center gap-2.5 mt-1.5">
                  <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                    Bảng Ghi Chỉ Số Điện Nước Nhanh
                  </h1>
                  <span className="px-3 py-1 rounded-full bg-slate-100 border border-slate-200 text-xs font-bold text-slate-700">
                    Ngày ghi hôm nay: {formatDateVN(ngayGhiHomNay)}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Bạn có thể nhập nhanh nhiều phòng và nhấn Enter để xuống dòng.
                </p>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={handleBulkSubmit}
                  disabled={submitting || !laThangHienTai}
                  className="px-6 py-2.5 rounded-full bg-[#00FFCC] hover:bg-[#00e6b8] text-slate-900 border border-teal-300 text-xs font-bold shadow-xs transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
                >
                  {submitting
                    ? 'Đang lưu...'
                    : `Lưu ${filledRoomEntries.length} Phòng Đã Nhập`}
                </button>
              </div>
            </div>

            {/* Chọn Cơ sở (Tab) */}
            {khuTroList.length > 1 && (
              <div className="mt-5 flex flex-wrap items-center gap-2">
                {khuTroList.map((khu) => (
                  <button
                    key={khu.MaKhu}
                    type="button"
                    onClick={() => setSelectedMaKhu(String(khu.MaKhu))}
                    className={`px-4 py-2 rounded-full text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                      selectedMaKhu === String(khu.MaKhu)
                        ? 'bg-[#00FFCC] text-slate-900 border border-teal-300 shadow-2xs'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {khu.TenKhu}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setSelectedMaKhu('')}
                  className={`px-4 py-2 rounded-full text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                    selectedMaKhu === ''
                      ? 'bg-[#00FFCC] text-slate-900 border border-teal-300 shadow-2xs'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  Tất cả cơ sở ({phongList.length} phòng)
                </button>
              </div>
            )}

            {/* Thanh bộ lọc giãn đều 100% chiều ngang */}
            <div className="mt-5 w-full bg-slate-50 p-4 sm:p-5 rounded-2xl border border-slate-200 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
              <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 w-full">
                {/* Cột 1: Lọc theo tháng */}
                <div className="w-full">
                  <label className="block text-xs font-bold text-slate-700 mb-1.5 whitespace-nowrap">
                    Lọc theo tháng (Kỳ {formatMonthVN(thangNam)})
                  </label>
                  <input
                    type="month"
                    value={thangNam}
                    onChange={(e) => handleChangeMonth(e.target.value)}
                    className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-xs font-bold bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#00FFCC]"
                  />
                </div>

                {/* Cột 2: Loại chỉ số đợt ghi */}
                <div className="w-full">
                  <label className="block text-xs font-bold text-slate-700 mb-1.5 whitespace-nowrap">
                    Phân loại chỉ số đợt ghi
                  </label>
                  <select
                    value={loaiChiSoDot}
                    onChange={(e) =>
                      setLoaiChiSoDot(e.target.value as LoaiChiSo)
                    }
                    className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-xs font-bold bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#00FFCC]"
                  >
                    <option value="DinhKy">Định kỳ hàng tháng</option>
                    <option value="ChotTraPhong">Chốt trả phòng</option>
                    <option value="BanGiao">Bàn giao đầu kỳ</option>
                    <option value="ThayDongHo">Thay đồng hồ</option>
                  </select>
                </div>

                {/* Cột 3: Chế độ hiển thị phòng */}
                <div className="w-full">
                  <label className="block text-xs font-bold text-slate-700 mb-1.5 whitespace-nowrap">
                    Chế độ hiển thị phòng
                  </label>
                  <select
                    value={filterMode}
                    onChange={(e) =>
                      setFilterMode(
                        e.target.value as 'CHUA_GHI' | 'DANG_THUE' | 'TAT_CA'
                      )
                    }
                    className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-xs font-bold bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#00FFCC]"
                  >
                    <option value="CHUA_GHI">
                      Chưa ghi kỳ này ({soPhongChuaGhiKhu} phòng)
                    </option>
                    <option value="DANG_THUE">Chỉ phòng Đang thuê</option>
                    <option value="TAT_CA">
                      Tất cả phòng ({roomsInKhu.length} phòng)
                    </option>
                  </select>
                </div>

                {/* Cột 4: Tìm nhanh phòng */}
                <div className="w-full">
                  <label className="block text-xs font-bold text-slate-700 mb-1.5 whitespace-nowrap">
                    Tìm nhanh phòng
                  </label>
                  <input
                    type="text"
                    value={searchRoom}
                    onChange={(e) => setSearchRoom(e.target.value)}
                    placeholder="Gõ tên phòng (VD: P.101, P.106)..."
                    className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-xs bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#00FFCC]"
                  />
                </div>
              </div>

              {/* Cụm thống kê tiến độ */}
              <div className="flex items-center gap-2.5 shrink-0 pt-1 lg:pt-0">
                <div className="px-4 py-2.5 rounded-xl bg-emerald-100 text-emerald-800 text-xs font-bold whitespace-nowrap">
                  Đã ghi: {soPhongDaGhiKhu}/{roomsInKhu.length} phòng
                </div>
                <div className="px-4 py-2.5 rounded-xl bg-amber-100 text-amber-800 text-xs font-bold whitespace-nowrap">
                  Đang nhập: {filledRoomEntries.length} phòng
                </div>
              </div>
            </div>

            {/* Banner nhắc khi đang lọc xem tháng khác tháng hiện tại */}
            {!laThangHienTai && (
              <div className="mt-3 px-4 py-3 rounded-2xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-900">
                <p>
                  Bạn đang lọc xem kỳ <b>{formatMonthVN(thangNam)}</b>. Vì ngày
                  ghi chỉ số luôn lấy theo ngày hiện tại (
                  <b>{formatDateVN(ngayGhiHomNay)}</b>), bạn chỉ có thể ghi mới
                  ở kỳ <b>{formatMonthVN(thangHienTai)}</b> hoặc bấm{' '}
                  <b>Sửa bản ghi</b> đối với các phòng đã ghi.
                </p>
                <button
                  type="button"
                  onClick={() => handleChangeMonth(thangHienTai)}
                  className="px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold cursor-pointer shrink-0"
                >
                  Về tháng hiện tại ({formatMonthVN(thangHienTai)})
                </button>
              </div>
            )}

            {globalTableError && (
              <div className="mt-3 px-4 py-2.5 rounded-xl bg-red-50 border border-red-200">
                <FormError message={globalTableError} />
              </div>
            )}

            {/* Bảng nhập chỉ số nhanh */}
            {loading ? (
              <div className="py-16 text-center text-slate-500 text-sm font-medium">
                Đang tải bảng chỉ số các phòng...
              </div>
            ) : displayedRooms.length === 0 ? (
              <div className="mt-6 p-12 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-300">
                <p className="text-sm font-bold text-slate-700">
                  Không có phòng nào trong chế độ lọc hiện tại (hoặc tất cả
                  phòng đã được ghi chỉ số trong kỳ {formatMonthVN(thangNam)}).
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setFilterMode('TAT_CA');
                    setSearchRoom('');
                  }}
                  className="mt-3 px-5 py-2.5 rounded-full bg-[#00FFCC] hover:bg-[#00e6b8] text-slate-900 border border-teal-300 text-xs font-bold shadow-2xs transition cursor-pointer"
                >
                  Hiển thị tất cả {roomsInKhu.length} phòng
                </button>
              </div>
            ) : (
              <form onSubmit={handleBulkSubmit} noValidate className="mt-5">
                <div className="overflow-x-auto rounded-2xl border border-slate-200 shadow-xs">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-100 border-b border-slate-200 text-slate-700 text-xs uppercase tracking-wider">
                        <th className="py-3.5 px-4 font-bold whitespace-nowrap w-44">
                          Phòng / Trạng thái
                        </th>
                        <th className="py-3.5 px-3 font-bold whitespace-nowrap w-32 bg-slate-200/70">
                          Điện Cũ (kWh)
                        </th>
                        <th className="py-3.5 px-3 font-bold whitespace-nowrap w-44 bg-amber-50">
                          Điện Mới (kWh) *
                        </th>
                        <th className="py-3.5 px-3 font-bold whitespace-nowrap w-32 bg-slate-200/70">
                          Nước Cũ (m³)
                        </th>
                        <th className="py-3.5 px-3 font-bold whitespace-nowrap w-44 bg-sky-50">
                          Nước Mới (m³) *
                        </th>
                        <th className="py-3.5 px-3 font-bold whitespace-nowrap w-44">
                          Ghi Chú (Tùy chọn)
                        </th>
                        <th className="py-3.5 px-4 font-bold whitespace-nowrap">
                          Tiêu Thụ & Tạm Tính
                        </th>
                        <th className="py-3.5 px-4 font-bold text-right whitespace-nowrap w-32">
                          Thao Tác Nhanh
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-xs">
                      {displayedRooms.map((room, idx) => {
                        const isRecorded =
                          Boolean(room.DaGhiThangNay) &&
                          loaiChiSoDot === 'DinhKy';
                        const statusMeta = getRoomStatusMeta(room.TrangThai);
                        const entry = inputsByRoom[room.MaPhong] || {
                          soDienMoi: '',
                          soNuocMoi: '',
                          ghiChu: '',
                        };

                        const dienCu = room.SoDienGoiY ?? 0;
                        const nuocCu = room.SoNuocGoiY ?? 0;

                        const hasDienMoi = entry.soDienMoi !== '';
                        const hasNuocMoi = entry.soNuocMoi !== '';
                        const dienMoiNum = Number(entry.soDienMoi);
                        const nuocMoiNum = Number(entry.soNuocMoi);

                        let dienErrorMsg: string | null = null;
                        if (hasDienMoi && dienMoiNum < dienCu) {
                          dienErrorMsg = `Nhỏ hơn số cũ (${dienCu})!`;
                        } else if (
                          attemptedSubmit &&
                          !hasDienMoi &&
                          hasNuocMoi
                        ) {
                          dienErrorMsg = 'Vui lòng nhập số điện mới!';
                        }

                        let nuocErrorMsg: string | null = null;
                        if (hasNuocMoi && nuocMoiNum < nuocCu) {
                          nuocErrorMsg = `Nhỏ hơn số cũ (${nuocCu})!`;
                        } else if (
                          attemptedSubmit &&
                          !hasNuocMoi &&
                          hasDienMoi
                        ) {
                          nuocErrorMsg = 'Vui lòng nhập số nước mới!';
                        }

                        const dienTieuThu =
                          hasDienMoi && !dienErrorMsg ? dienMoiNum - dienCu : 0;
                        const nuocTieuThu =
                          hasNuocMoi && !nuocErrorMsg ? nuocMoiNum - nuocCu : 0;
                        const tamTinh =
                          dienTieuThu * Number(giaHienTai.GiaDien) +
                          nuocTieuThu * Number(giaHienTai.GiaNuoc);

                        const isRowFilled =
                          hasDienMoi &&
                          hasNuocMoi &&
                          !dienErrorMsg &&
                          !nuocErrorMsg;

                        return (
                          <tr
                            key={room.MaPhong}
                            className={`transition ${
                              isRecorded
                                ? 'bg-slate-50/90 opacity-75'
                                : isRowFilled
                                  ? 'bg-teal-50/40'
                                  : 'hover:bg-slate-50'
                            }`}
                          >
                            {/* Tên phòng & Trạng thái */}
                            <td className="py-3 px-4 whitespace-nowrap align-top">
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-slate-900 text-sm">
                                  {room.TenPhong}
                                </span>
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${statusMeta.cls}`}
                                >
                                  {statusMeta.label}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-500 mt-0.5">
                                {room.TenKhu}
                              </p>
                            </td>

                            {/* Ô Số Điện Cũ - KHÓA CỨNG */}
                            <td className="py-3 px-3 bg-slate-100/80 whitespace-nowrap align-top">
                              <input
                                type="text"
                                value={
                                  isRecorded && room.ChiSoThangNay
                                    ? room.ChiSoThangNay.SoDienCu
                                    : dienCu
                                }
                                disabled
                                readOnly
                                tabIndex={-1}
                                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-slate-200/80 text-slate-600 font-bold text-sm cursor-not-allowed select-none"
                              />
                            </td>

                            {/* Ô Số Điện Mới */}
                            <td className="py-3 px-3 whitespace-nowrap align-top">
                              {isRecorded && room.ChiSoThangNay ? (
                                <input
                                  type="text"
                                  value={room.ChiSoThangNay.SoDienMoi}
                                  disabled
                                  readOnly
                                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-100 text-slate-700 font-bold text-sm cursor-not-allowed"
                                />
                              ) : (
                                <div>
                                  <input
                                    id={`input-dien-${room.MaPhong}`}
                                    type="text"
                                    inputMode="numeric"
                                    disabled={!laThangHienTai}
                                    value={entry.soDienMoi}
                                    onChange={(e) =>
                                      handleInputChange(
                                        room.MaPhong,
                                        'soDienMoi',
                                        e.target.value
                                      )
                                    }
                                    onKeyDown={(e) =>
                                      handleKeyDownJumpNext(
                                        e,
                                        'dien',
                                        idx,
                                        visibleRoomIds
                                      )
                                    }
                                    placeholder={
                                      laThangHienTai
                                        ? `>= ${dienCu}`
                                        : 'Chỉ ghi ở tháng hiện tại'
                                    }
                                    className={`w-full px-3 py-2 rounded-xl border text-sm font-bold focus:outline-none transition disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed ${inputErrorClass(
                                      dienErrorMsg
                                    )}`}
                                  />
                                  <FormError message={dienErrorMsg} />
                                </div>
                              )}
                            </td>

                            {/* Ô Số Nước Cũ - KHÓA CỨNG */}
                            <td className="py-3 px-3 bg-slate-100/80 whitespace-nowrap align-top">
                              <input
                                type="text"
                                value={
                                  isRecorded && room.ChiSoThangNay
                                    ? room.ChiSoThangNay.SoNuocCu
                                    : nuocCu
                                }
                                disabled
                                readOnly
                                tabIndex={-1}
                                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-slate-200/80 text-slate-600 font-bold text-sm cursor-not-allowed select-none"
                              />
                            </td>

                            {/* Ô Số Nước Mới */}
                            <td className="py-3 px-3 whitespace-nowrap align-top">
                              {isRecorded && room.ChiSoThangNay ? (
                                <input
                                  type="text"
                                  value={room.ChiSoThangNay.SoNuocMoi}
                                  disabled
                                  readOnly
                                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-100 text-slate-700 font-bold text-sm cursor-not-allowed"
                                />
                              ) : (
                                <div>
                                  <input
                                    id={`input-nuoc-${room.MaPhong}`}
                                    type="text"
                                    inputMode="numeric"
                                    disabled={!laThangHienTai}
                                    value={entry.soNuocMoi}
                                    onChange={(e) =>
                                      handleInputChange(
                                        room.MaPhong,
                                        'soNuocMoi',
                                        e.target.value
                                      )
                                    }
                                    onKeyDown={(e) =>
                                      handleKeyDownJumpNext(
                                        e,
                                        'nuoc',
                                        idx,
                                        visibleRoomIds
                                      )
                                    }
                                    placeholder={
                                      laThangHienTai
                                        ? `>= ${nuocCu}`
                                        : 'Chỉ ghi ở tháng hiện tại'
                                    }
                                    className={`w-full px-3 py-2 rounded-xl border text-sm font-bold focus:outline-none transition disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed ${inputErrorClass(
                                      nuocErrorMsg
                                    )}`}
                                  />
                                  <FormError message={nuocErrorMsg} />
                                </div>
                              )}
                            </td>

                            {/* Ghi chú tùy chọn */}
                            <td className="py-3 px-3 whitespace-nowrap align-top">
                              {isRecorded && room.ChiSoThangNay ? (
                                <span className="text-xs text-slate-500">
                                  {room.ChiSoThangNay.GhiChu || '—'}
                                </span>
                              ) : (
                                <input
                                  type="text"
                                  disabled={!laThangHienTai}
                                  value={entry.ghiChu}
                                  onChange={(e) =>
                                    handleInputChange(
                                      room.MaPhong,
                                      'ghiChu',
                                      e.target.value
                                    )
                                  }
                                  placeholder="Ghi chú (nếu có)..."
                                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#00FFCC] disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed"
                                />
                              )}
                            </td>

                            {/* Tiêu thụ & Thành tiền tạm tính */}
                            <td className="py-3 px-4 whitespace-nowrap align-top">
                              {isRecorded && room.ChiSoThangNay ? (
                                <div>
                                  <span className="inline-block px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold">
                                    ✓ Đã ghi kỳ này
                                  </span>
                                  <p className="text-[11px] text-slate-500 mt-0.5">
                                    Ngày:{' '}
                                    {formatDateVN(room.ChiSoThangNay.NgayGhi)}
                                  </p>
                                </div>
                              ) : !laThangHienTai ? (
                                <span className="text-xs text-slate-400 italic">
                                  Chưa ghi kỳ {formatMonthVN(thangNam)}
                                </span>
                              ) : isRowFilled ? (
                                <div>
                                  <div className="flex items-center gap-2 text-xs font-bold">
                                    <span className="text-amber-700">
                                      +{dienTieuThu} kWh
                                    </span>
                                    <span className="text-slate-300">|</span>
                                    <span className="text-sky-700">
                                      +{nuocTieuThu} m³
                                    </span>
                                  </div>
                                  <p className="text-xs font-bold text-teal-700 mt-0.5">
                                    {Math.round(tamTinh).toLocaleString(
                                      'vi-VN'
                                    )}{' '}
                                    đ
                                  </p>
                                </div>
                              ) : (
                                <span className="text-xs text-slate-400 italic">
                                  Chưa nhập đủ
                                </span>
                              )}
                            </td>

                            {/* Thao tác nhanh */}
                            <td className="py-3 px-4 text-right whitespace-nowrap align-top">
                              {isRecorded && room.ChiSoThangNay ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    router.push(
                                      `/chuTro/dienNuoc/sua/${room.ChiSoThangNay?.MaCS}`
                                    )
                                  }
                                  className="px-3 py-1.5 rounded-xl bg-amber-100 text-amber-800 text-xs font-bold hover:bg-amber-200 cursor-pointer"
                                >
                                  Sửa bản ghi
                                </button>
                              ) : laThangHienTai ? (
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => handleKeepSameAsOld(room)}
                                    title="Điền nhanh số mới bằng số cũ (Không tiêu thụ)"
                                    className="px-2.5 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-[11px] font-bold cursor-pointer"
                                  >
                                    = Số cũ
                                  </button>
                                  {(hasDienMoi || hasNuocMoi || entry.ghiChu) && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleClearRow(room.MaPhong)
                                      }
                                      className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-red-100 text-slate-600 hover:text-red-700 text-[11px] font-bold cursor-pointer"
                                    >
                                      Xóa ô
                                    </button>
                                  )}
                                </div>
                              ) : (
                                <span className="text-[11px] text-slate-400">
                                  —
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Thanh tổng kết bên dưới */}
                <div className="mt-6 p-4 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-4">
                  <div className="text-xs text-slate-700">
                    Ngày ghi sổ:{' '}
                    <strong className="text-slate-900">
                      {formatDateVN(ngayGhiHomNay)}
                    </strong>{' '}
                    - Đã nhập hoàn tất:{' '}
                    <strong className="text-slate-900">
                      {filledRoomEntries.length} phòng
                    </strong>{' '}
                    (Các phòng để trống sẽ được bỏ qua, bạn có thể nhập tiếp vào
                    lúc khác).
                  </div>

                  <div className="flex items-center gap-3 w-full sm:w-auto justify-end">
                    <BackButton
                      fallbackHref="/chuTro/dienNuoc"
                      label="Hủy"
                      className="px-6 py-3 rounded-full border border-slate-300 bg-white text-slate-700 text-xs font-bold hover:bg-slate-100 transition cursor-pointer"
                    />
                    <button
                      type="submit"
                      disabled={submitting || !laThangHienTai}
                      className="px-8 py-3 rounded-full bg-[#00FFCC] hover:bg-[#00e6b8] text-slate-900 border border-teal-300 text-xs font-bold shadow-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {submitting
                        ? 'Đang lưu dữ liệu...'
                        : `Lưu ${filledRoomEntries.length} Phòng Đã Nhập`}
                    </button>
                  </div>
                </div>
              </form>
            )}
          </main>
        </div>
      )}
    </ProtectedRoute>
  );
}