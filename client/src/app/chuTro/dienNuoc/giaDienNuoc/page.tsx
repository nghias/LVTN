'use client';

import React, { useEffect, useState, useCallback, useMemo, FormEvent } from 'react';
import Link from 'next/link';
import ProtectedRoute from '@/components/common/ProtectedRoute';
import QuanLyHeader from '@/components/layout/QuanLyHeader';
import CurrencyInput from '@/components/common/CurrencyInput';
import { FormField } from '@/components/common/FormPrimitives';
import { useAlertModal } from '@/components/common/AlertModalProvider';
import {
  dienNuocService,
  DienNuocKhuOption,
  GiaDienNuocItem,
} from '@/services/dienNuoc.service';
import {
  Validators,
  useFormValidation,
  inputErrorClass,
} from '@/utils/formValidation';

type ViewTab = 'active' | 'archived';

const cleanDecimal = (val: unknown): string => {
  if (val === null || val === undefined || val === '') return '';
  const num = Math.round(Number(val));
  return Number.isNaN(num) ? '' : String(num);
};

const getTodayYmd = (): string => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const formatVND = (val: number | string) => {
  const num = Math.round(Number(val) || 0);
  return num.toLocaleString('vi-VN') + ' đ';
};

const formatDateVN = (dateStr: string) => {
  if (!dateStr) return '';
  const parts = dateStr.slice(0, 10).split('-');
  if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
  return dateStr;
};

const formatArchivedDate = (value: string | null | undefined): string => {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

interface GiaDienNuocFormValues {
  giaDien: string;
  giaNuoc: string;
  ngayApDung: string;
  ghiChu: string;
}

function GiaDienNuocContent({ userRole }: { userRole: string }) {
  const { showSuccess, showError, showConfirm } = useAlertModal();
  const isChuTro = userRole === 'ChuTro';

  const [viewTab, setViewTab] = useState<ViewTab>('active');
  const [filterMaKhu, setFilterMaKhu] = useState<string>('ALL');
  const [khuTroList, setKhuTroList] = useState<DienNuocKhuOption[]>([]);
  const [giaHienTai, setGiaHienTai] = useState<GiaDienNuocItem | null>(null);
  const [lichSuGia, setLichSuGia] = useState<GiaDienNuocItem[]>([]);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [formScope, setFormScope] = useState<string>(isChuTro ? 'GLOBAL' : '');
  const [giaDien, setGiaDien] = useState<string>('3800');
  const [giaNuoc, setGiaNuoc] = useState<string>('18000');
  const [ngayApDung, setNgayApDung] = useState<string>(getTodayYmd);
  const [ghiChu, setGhiChu] = useState<string>('');

  const [loading, setLoading] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [restoringId, setRestoringId] = useState<number | null>(null);

  const validationRules = useMemo(
    () => ({
      giaDien: [
        Validators.required('đơn giá điện (VNĐ/kWh)'),
        (val: unknown) => {
          const num = Number(val);
          if (!Number.isFinite(num) || num < 0) {
            return 'Đơn giá điện phải là số không âm hợp lệ.';
          }
          return null;
        },
      ],
      giaNuoc: [
        Validators.required('đơn giá nước (VNĐ/m³)'),
        (val: unknown) => {
          const num = Number(val);
          if (!Number.isFinite(num) || num < 0) {
            return 'Đơn giá nước phải là số không âm hợp lệ.';
          }
          return null;
        },
      ],
      ngayApDung: [Validators.required('ngày bắt đầu áp dụng')],
      ghiChu: [Validators.maxLength('Ghi chú', 255)],
    }),
    []
  );

  const { errors, setErrors, validateField, validateAll } =
    useFormValidation<GiaDienNuocFormValues>(validationRules);

  const fetchGia = useCallback(async () => {
    try {
      setLoading(true);
      const res = await dienNuocService.getGiaList({
        status: viewTab,
        maKhu: filterMaKhu,
      });

      if (res.success && res.data) {
        const list = res.data.lichSuGia || [];
        const khus = res.data.khuTroList || [];
        setLichSuGia(list);
        setGiaHienTai(res.data.giaHienTai || null);
        setKhuTroList(khus);

        if (!isChuTro && khus.length > 0) {
          setFormScope((prev) => (prev ? prev : String(khus[0].MaKhu)));
        }
        if (res.data.giaHienTai && editingId === null) {
          setGiaDien(cleanDecimal(res.data.giaHienTai.GiaDien));
          setGiaNuoc(cleanDecimal(res.data.giaHienTai.GiaNuoc));
        }
      } else {
        showError(res.message || 'Không thể tải đơn giá điện nước');
      }
    } catch {
      showError('Lỗi kết nối máy chủ');
    } finally {
      setLoading(false);
    }
  }, [viewTab, filterMaKhu, isChuTro, editingId, showError]);

  useEffect(() => {
    fetchGia();
  }, [fetchGia]);

  // Xác định MaGia đang hiệu lực thực tế theo từng phạm vi (Toàn hệ thống / từng cơ sở)
  const effectiveIdByScope = useMemo(() => {
    const today = getTodayYmd();
    const map = new Map<string, number>();

    for (const item of lichSuGia) {
      if (item.DeletedAt) continue;
      if (item.NgayApDung > today) continue;
      const scopeKey = item.MaKhu === null ? 'GLOBAL' : String(item.MaKhu);
      if (!map.has(scopeKey)) {
        // lichSuGia đã được Backend sắp xếp NgayApDung DESC, MaGia DESC
        map.set(scopeKey, item.MaGia);
      }
    }
    return map;
  }, [lichSuGia]);

  const resetForm = () => {
    setEditingId(null);
    setErrors({});
    setNgayApDung(getTodayYmd());
    setGhiChu('');
    setFormScope(isChuTro ? 'GLOBAL' : khuTroList[0] ? String(khuTroList[0].MaKhu) : '');
    if (giaHienTai) {
      setGiaDien(cleanDecimal(giaHienTai.GiaDien));
      setGiaNuoc(cleanDecimal(giaHienTai.GiaNuoc));
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!validateAll({ giaDien, giaNuoc, ngayApDung, ghiChu })) return;

    if (!isChuTro && !formScope) {
      showError('Bạn chưa được phân công cơ sở nào đang hoạt động để thiết lập đơn giá!');
      return;
    }

    const maKhuPayload =
      formScope === 'GLOBAL' || formScope === '' ? null : Number(formScope);

    try {
      setSubmitting(true);
      const payload = {
        MaKhu: maKhuPayload,
        GiaDien: Number(giaDien),
        GiaNuoc: Number(giaNuoc),
        NgayApDung: ngayApDung,
        GhiChu: ghiChu.trim() || null,
      };

      const res = editingId
        ? await dienNuocService.updateGia(editingId, payload)
        : await dienNuocService.createGia(payload);

      if (res.success) {
        showSuccess(res.message || 'Cập nhật đơn giá điện nước thành công!');
        resetForm();
        setViewTab('active');
        fetchGia();
      } else {
        showError(res.message || 'Không thể lưu đơn giá điện nước');
      }
    } catch {
      showError('Lỗi kết nối máy chủ');
    } finally {
      setSubmitting(false);
    }
  };

  const handleEditItem = (item: GiaDienNuocItem) => {
    setEditingId(item.MaGia);
    setFormScope(item.MaKhu === null ? 'GLOBAL' : String(item.MaKhu));
    setGiaDien(cleanDecimal(item.GiaDien));
    setGiaNuoc(cleanDecimal(item.GiaNuoc));
    setNgayApDung(item.NgayApDung);
    setGhiChu(item.GhiChu || '');
    setErrors({});
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDeleteItem = (item: GiaDienNuocItem) => {
    showConfirm(
      `Bạn có chắc chắn muốn xóa mốc giá ngày ${formatDateVN(item.NgayApDung)} (${item.TenPhamVi}) không? Nếu mốc giá đã gắn với Hóa đơn hoặc Hợp đồng, hệ thống sẽ chuyển vào mục Lưu trữ để bảo toàn lịch sử; nếu chưa gắn dữ liệu nào sẽ xóa vĩnh viễn.`,
      'Xác nhận xóa / lưu trữ mốc giá',
      async () => {
        try {
          const res = await dienNuocService.deleteGia(item.MaGia);
          if (res.success) {
            const isSoft = res.data?.mode === 'soft';
            showSuccess(
              res.message ||
                (isSoft
                  ? 'Đã chuyển mốc đơn giá sang mục Lưu trữ!'
                  : 'Đã xóa vĩnh viễn mốc đơn giá thành công!')
            );
            if (editingId === item.MaGia) resetForm();
            fetchGia();
          } else {
            showError(res.message || 'Không thể xóa mốc giá này');
          }
        } catch {
          showError('Lỗi kết nối máy chủ');
        }
      },
      'Xác nhận',
      'Hủy'
    );
  };

  const handleRestoreItem = (item: GiaDienNuocItem) => {
    showConfirm(
      `Bạn muốn khôi phục mốc giá ngày ${formatDateVN(item.NgayApDung)} (${item.TenPhamVi}) về danh sách đang hoạt động?`,
      'Xác nhận khôi phục mốc giá',
      async () => {
        try {
          setRestoringId(item.MaGia);
          const res = await dienNuocService.restoreGia(item.MaGia);
          if (res.success) {
            showSuccess(res.message || 'Đã khôi phục mốc giá điện nước thành công!');
            fetchGia();
          } else {
            showError(res.message || 'Không thể khôi phục mốc giá này');
          }
        } catch {
          showError('Lỗi kết nối máy chủ');
        } finally {
          setRestoringId(null);
        }
      },
      'Khôi phục',
      'Hủy'
    );
  };

  const renderPriceStatusBadge = (item: GiaDienNuocItem) => {
    if (item.DeletedAt) {
      return (
        <span className="inline-block px-3 py-1 rounded-full bg-slate-200 text-slate-700 text-xs font-bold whitespace-nowrap">
          Đã lưu trữ
        </span>
      );
    }

    const today = getTodayYmd();
    if (item.NgayApDung > today) {
      return (
        <span className="inline-block px-3 py-1 rounded-full bg-amber-100 text-amber-800 text-xs font-bold whitespace-nowrap">
          Sắp áp dụng
        </span>
      );
    }

    const scopeKey = item.MaKhu === null ? 'GLOBAL' : String(item.MaKhu);
    if (effectiveIdByScope.get(scopeKey) === item.MaGia) {
      return (
        <span className="inline-block px-3 py-1 rounded-full bg-[#00FFCC]/30 border border-[#00FFCC] text-slate-900 text-xs font-bold whitespace-nowrap">
          Đang áp dụng
        </span>
      );
    }

    return (
      <span className="inline-block px-3 py-1 rounded-full bg-slate-100 text-slate-500 text-xs font-semibold whitespace-nowrap">
        Lịch sử cũ
      </span>
    );
  };

  const canSubmitForm = isChuTro || khuTroList.length > 0;

  return (
    <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10">
      <div className="mb-6">
        <Link
          href="/chuTro/dienNuoc"
          className="text-xs font-bold text-slate-600 hover:text-slate-900 no-underline"
        >
          ← Quay lại Quản lý Chỉ số điện nước
        </Link>
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900 mt-2 tracking-tight">
          Đơn Giá Điện Nước Đa Cơ Sở
        </h1>
        <p className="text-xs text-slate-500 mt-1">
          Khi lập hóa đơn, hệ thống ưu tiên áp dụng mốc giá riêng của cơ sở (nếu có) và tự động lấy mốc giá chung toàn hệ thống làm mặc định.
        </p>
      </div>

      {/* Thẻ tóm tắt đơn giá đang áp dụng hiện hành */}
      {giaHienTai && (
        <div className="mb-6 p-4 sm:p-5 rounded-2xl bg-[#00FFCC]/15 border border-teal-300 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold text-slate-700">
              Đơn giá hiện hành ({giaHienTai.TenPhamVi}) — Áp dụng từ{' '}
              {formatDateVN(giaHienTai.NgayApDung)}
            </p>
            {giaHienTai.GhiChu && (
              <p className="text-[11px] text-slate-600 mt-0.5">{giaHienTai.GhiChu}</p>
            )}
          </div>
          <div className="flex items-center gap-4 text-sm font-extrabold">
            <span className="text-amber-800">
              Điện: {formatVND(giaHienTai.GiaDien)}/kWh
            </span>
            <span className="text-sky-800">
              Nước: {formatVND(giaHienTai.GiaNuoc)}/m³
            </span>
          </div>
        </div>
      )}

      {/* Biểu mẫu Cập nhật / Thêm mốc giá mới */}
      <form
        onSubmit={handleSubmit}
        noValidate
        className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-8 shadow-xs space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm sm:text-base font-bold text-slate-900">
            {editingId
              ? `Chỉnh sửa mốc giá #${editingId} (ngày ${formatDateVN(ngayApDung)})`
              : 'Thiết lập mốc đơn giá Điện Nước mới'}
          </h2>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs font-bold text-slate-500 hover:text-slate-900 cursor-pointer"
            >
              Hủy chế độ sửa
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <FormField label="Phạm vi áp dụng" required>
            <select
              value={formScope}
              disabled={!canSubmitForm}
              onChange={(e) => setFormScope(e.target.value)}
              className="w-full px-4 py-3 border border-slate-300 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#00FFCC]"
            >
              {isChuTro && (
                <option value="GLOBAL">Toàn hệ thống (Mặc định)</option>
              )}
              {khuTroList.map((khu) => (
                <option key={khu.MaKhu} value={String(khu.MaKhu)}>
                  Riêng cơ sở: {khu.TenKhu}
                </option>
              ))}
            </select>
          </FormField>

          <FormField
            label="Đơn giá Điện (VNĐ/kWh)"
            required
            error={errors.giaDien}
          >
            <CurrencyInput
              value={giaDien}
              onChange={(val) => {
                setGiaDien(val);
                validateField('giaDien', val);
              }}
              placeholder="VD: 3.800"
              suffix="đ/kWh"
              className={
                errors.giaDien
                  ? 'border-red-500 bg-red-50/30 focus:ring-red-300'
                  : ''
              }
            />
          </FormField>

          <FormField
            label="Đơn giá Nước (VNĐ/m³)"
            required
            error={errors.giaNuoc}
          >
            <CurrencyInput
              value={giaNuoc}
              onChange={(val) => {
                setGiaNuoc(val);
                validateField('giaNuoc', val);
              }}
              placeholder="VD: 18.000"
              suffix="đ/m³"
              className={
                errors.giaNuoc
                  ? 'border-red-500 bg-red-50/30 focus:ring-red-300'
                  : ''
              }
            />
          </FormField>

          <FormField
            label="Ngày bắt đầu áp dụng"
            required
            error={errors.ngayApDung}
          >
            <input
              type="date"
              value={ngayApDung}
              onChange={(e) => {
                setNgayApDung(e.target.value);
                validateField('ngayApDung', e.target.value);
              }}
              onBlur={() => validateField('ngayApDung', ngayApDung)}
              className={`w-full px-4 py-3 border rounded-xl text-sm focus:outline-none transition ${inputErrorClass(
                errors.ngayApDung
              )}`}
            />
          </FormField>
        </div>

        <FormField
          label="Ghi chú mốc giá (tùy chọn)"
          rightText={`${ghiChu.length}/255 ký tự`}
          error={errors.ghiChu}
        >
          <input
            type="text"
            value={ghiChu}
            onChange={(e) => {
              setGhiChu(e.target.value);
              if (errors.ghiChu || e.target.value.length > 255) {
                validateField('ghiChu', e.target.value);
              }
            }}
            onBlur={() => validateField('ghiChu', ghiChu)}
            placeholder="VD: Điều chỉnh theo biểu giá EVN quý IV/2026..."
            className={`w-full px-4 py-2.5 border rounded-xl text-sm focus:outline-none transition ${inputErrorClass(
              errors.ghiChu
            )}`}
          />
        </FormField>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <p className="text-[11px] text-slate-500">
            {isChuTro
              ? 'Chủ trọ được thiết lập cả mốc giá chung toàn hệ thống và mốc giá riêng từng cơ sở.'
              : 'Quản lý cơ sở được xem giá chung và thiết lập mốc giá riêng cho cơ sở mình phụ trách.'}
          </p>
          <button
            type="submit"
            disabled={submitting || !canSubmitForm}
            className="px-7 py-3 rounded-full bg-[#00FFCC] hover:bg-[#00e6b8] text-slate-900 border border-teal-300 text-xs font-bold shadow-xs transition cursor-pointer disabled:opacity-50"
          >
            {submitting
              ? 'Đang lưu...'
              : editingId
                ? 'Lưu Thay Đổi'
                : 'Lưu Mốc Giá Mới'}
          </button>
        </div>
      </form>

      {/* Bộ lọc tab & phạm vi cho Lịch sử đơn giá */}
      <div className="mt-8 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <h3 className="text-sm sm:text-base font-bold text-slate-900">
              Lịch Sử Biến Động Đơn Giá ({lichSuGia.length})
            </h3>
            <div className="inline-flex items-center gap-1.5 bg-slate-100 p-1 rounded-full">
              <button
                type="button"
                onClick={() => setViewTab('active')}
                className={`px-3.5 py-1 rounded-full text-xs font-bold transition cursor-pointer ${
                  viewTab === 'active'
                    ? 'bg-[#00FFCC] text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Đang hoạt động
              </button>
              <button
                type="button"
                onClick={() => setViewTab('archived')}
                className={`px-3.5 py-1 rounded-full text-xs font-bold transition cursor-pointer ${
                  viewTab === 'archived'
                    ? 'bg-slate-800 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Lưu trữ
              </button>
            </div>
          </div>

          <select
            value={filterMaKhu}
            onChange={(e) => setFilterMaKhu(e.target.value)}
            className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#00FFCC]"
          >
            <option value="ALL">Tất cả phạm vi</option>
            <option value="GLOBAL">Chỉ giá chung Toàn hệ thống</option>
            {khuTroList.map((khu) => (
              <option key={khu.MaKhu} value={String(khu.MaKhu)}>
                Riêng cơ sở: {khu.TenKhu}
              </option>
            ))}
          </select>
        </div>

        {loading ? (
          <div className="py-12 text-center text-slate-500 text-sm">
            Đang tải lịch sử giá điện nước...
          </div>
        ) : lichSuGia.length === 0 ? (
          <div className="p-10 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-300 text-xs text-slate-600">
            {viewTab === 'archived'
              ? 'Chưa có mốc đơn giá nào trong mục Lưu trữ.'
              : 'Chưa có mốc đơn giá nào phù hợp với bộ lọc hiện tại.'}
          </div>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-slate-200 shadow-xs">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-xs uppercase tracking-wider">
                  <th className="py-3.5 px-4 font-bold whitespace-nowrap">Phạm Vi</th>
                  <th className="py-3.5 px-4 font-bold whitespace-nowrap">Đơn Giá Điện</th>
                  <th className="py-3.5 px-4 font-bold whitespace-nowrap">Đơn Giá Nước</th>
                  <th className="py-3.5 px-4 font-bold whitespace-nowrap">Ngày Áp Dụng & Ghi Chú</th>
                  <th className="py-3.5 px-4 font-bold text-center whitespace-nowrap">Trạng Thái</th>
                  <th className="py-3.5 px-4 font-bold text-right whitespace-nowrap">Thao Tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {lichSuGia.map((item) => {
                  const isArchived = Boolean(item.DeletedAt);
                  return (
                    <tr
                      key={item.MaGia}
                      className={`transition ${
                        isArchived
                          ? 'bg-slate-50/70 hover:bg-slate-100/70'
                          : 'hover:bg-slate-50/80'
                      }`}
                    >
                      <td className="py-4 px-4 whitespace-nowrap">
                        {item.MaKhu === null ? (
                          <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-100 text-indigo-800">
                            Toàn hệ thống
                          </span>
                        ) : (
                          <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#00FFCC]/30 text-slate-900 border border-teal-300">
                            {item.TenKhu || item.TenPhamVi}
                          </span>
                        )}
                      </td>
                      <td className="py-4 px-4 font-bold text-amber-700 whitespace-nowrap">
                        {formatVND(item.GiaDien)} / kWh
                      </td>
                      <td className="py-4 px-4 font-bold text-sky-700 whitespace-nowrap">
                        {formatVND(item.GiaNuoc)} / m³
                      </td>
                      <td className="py-4 px-4">
                        <div className="font-semibold text-slate-800">
                          {formatDateVN(item.NgayApDung)}
                        </div>
                        {item.GhiChu && (
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {item.GhiChu}
                          </div>
                        )}
                        {isArchived && item.DeletedAt && (
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            Lưu trữ: {formatArchivedDate(item.DeletedAt)}
                          </div>
                        )}
                      </td>
                      <td className="py-4 px-4 text-center whitespace-nowrap">
                        {renderPriceStatusBadge(item)}
                      </td>
                      <td className="py-4 px-4 text-right whitespace-nowrap">
                        {!item.CoTheChinhSua ? (
                          <span className="text-[11px] font-semibold text-slate-400 italic">
                            Chỉ Chủ trọ sửa
                          </span>
                        ) : isArchived ? (
                          <button
                            type="button"
                            disabled={restoringId === item.MaGia}
                            onClick={() => handleRestoreItem(item)}
                            className="px-4 py-1.5 rounded-xl bg-[#00FFCC] hover:bg-[#00e6b8] text-slate-900 border border-teal-400 text-xs font-bold cursor-pointer disabled:opacity-60"
                          >
                            {restoringId === item.MaGia
                              ? 'Đang khôi phục...'
                              : 'Khôi phục'}
                          </button>
                        ) : (
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleEditItem(item)}
                              className="px-3.5 py-1.5 rounded-xl bg-amber-100 text-amber-800 text-xs font-bold hover:bg-amber-200 cursor-pointer"
                            >
                              Sửa
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteItem(item)}
                              className="px-3.5 py-1.5 rounded-xl bg-red-100 text-red-700 text-xs font-bold hover:bg-red-200 cursor-pointer"
                            >
                              Xóa
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </main>
  );
}

export default function CapNhatGiaDienNuocPage() {
  return (
    <ProtectedRoute allowedRoles={['ChuTro', 'QuanLy']}>
      {(user) => (
        <div className="min-h-screen flex flex-col bg-white text-slate-900">
          <QuanLyHeader user={user} />
          <GiaDienNuocContent userRole={user.Quyen} />
        </div>
      )}
    </ProtectedRoute>
  );
}