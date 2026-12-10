// client/src/app/chuTro/phiDichVu/them/page.tsx
'use client';

import React, { useState, useEffect, useMemo, useCallback, FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import FormPageLayout from '@/components/common/FormPageLayout';
import { FormField, FormActions } from '@/components/common/FormPrimitives';
import CurrencyInput from '@/components/common/CurrencyInput';
import { useAlertModal } from '@/components/common/AlertModalProvider';
import {
  dichVuService,
  NHOM_DICH_VU_OPTIONS,
  CACH_TINH_OPTIONS,
} from '@/services/dichVu.service';
import { KhuTroService } from '@/services/khuTro.service';
import {
  CachTinhDichVu,
  KhuTroItem,
  TrangThaiDichVu,
} from '@/types/phongTro.type';
import {
  Validators,
  useFormValidation,
  inputErrorClass,
} from '@/utils/formValidation';

interface PhiDichVuFormValues {
  tenDV: string;
  donGia: string;
  donViTinh: string;
  moTa: string;
}

function ThemPhiDichVuForm({ userRole }: { userRole: string }) {
  const router = useRouter();
  const { showSuccess, showError } = useAlertModal();
  const isChuTro = userRole === 'ChuTro';

  const navigateBack = useCallback(() => {
    if (typeof window !== 'undefined' && window.history.length > 1) {
      router.back();
    } else {
      router.push('/chuTro/phiDichVu');
    }
  }, [router]);

  const [khuTroList, setKhuTroList] = useState<KhuTroItem[]>([]);
  const [loadingKhus, setLoadingKhus] = useState<boolean>(true);

  const [scopeValue, setScopeValue] = useState<string>(
    isChuTro ? 'GLOBAL' : ''
  );
  const [tenDV, setTenDV] = useState<string>('');
  const [nhomDichVu, setNhomDichVu] = useState<string>('Khac');
  const [donGia, setDonGia] = useState<string>('');
  const [donViTinh, setDonViTinh] = useState<string>('Tháng');
  const [cachTinh, setCachTinh] = useState<CachTinhDichVu>('TheoPhong');
  const [trangThai, setTrangThai] = useState<TrangThaiDichVu>('DangApDung');
  const [moTa, setMoTa] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);

  useEffect(() => {
    KhuTroService.getList()
      .then((res) => {
        const list = res.data || [];
        setKhuTroList(list);
        if (!isChuTro && list.length > 0) {
          setScopeValue(String(list[0].MaKhu));
        }
      })
      .catch((err: unknown) => {
        if (err instanceof Error) showError(err.message);
      })
      .finally(() => setLoadingKhus(false));
  }, [isChuTro, showError]);

  const validationRules = useMemo(
    () => ({
      tenDV: [
        Validators.required('tên phí dịch vụ'),
        Validators.minLength('Tên phí dịch vụ', 2),
        Validators.maxLength('Tên phí dịch vụ', 100),
      ],
      donGia: [
        Validators.required('đơn giá dịch vụ (VNĐ)'),
        (val: unknown) => {
          const num = Number(val);
          if (!Number.isFinite(num) || num < 0) {
            return 'Đơn giá dịch vụ phải là số không âm hợp lệ (>= 0).';
          }
          return null;
        },
      ],
      donViTinh: [
        Validators.required('đơn vị tính (VD: Tháng, Xe/Tháng...)'),
        Validators.maxLength('Đơn vị tính', 50),
      ],
      moTa: [Validators.maxLength('Mô tả chi tiết', 500)],
    }),
    []
  );

  const { errors, validateField, validateAll } =
    useFormValidation<PhiDichVuFormValues>(validationRules);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!validateAll({ tenDV, donGia, donViTinh, moTa })) return;

    if (!isChuTro && !scopeValue) {
      showError(
        'Bạn chưa được phân công cơ sở nào để tạo phí dịch vụ!'
      );
      return;
    }

    const maKhuPayload =
      scopeValue === 'GLOBAL' || scopeValue === '' ? null : Number(scopeValue);

    try {
      setSubmitting(true);
      const res = await dichVuService.create({
        MaKhu: maKhuPayload,
        TenDV: tenDV.trim(),
        NhomDichVu: nhomDichVu,
        DonGia: Number(donGia),
        DonViTinh: donViTinh.trim(),
        CachTinh: cachTinh,
        MoTa: moTa.trim(),
        TrangThai: trangThai,
      });

      if (res.success) {
        showSuccess(
          res.message || 'Thêm phí dịch vụ thành công!',
          'Thành công',
          1.5,
          () => {
            navigateBack();
          }
        );
      } else {
        showError(res.message || 'Không thể thêm phí dịch vụ');
      }
    } catch {
      showError('Lỗi kết nối máy chủ');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-8 shadow-xs space-y-6"
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FormField label="Phạm vi áp dụng" required>
          <select
            value={scopeValue}
            disabled={loadingKhus}
            onChange={(e) => setScopeValue(e.target.value)}
            className="w-full px-4 py-3 border border-slate-300 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#00FFCC]"
          >
            {isChuTro && (
              <option value="GLOBAL">
                Toàn hệ thống (Áp dụng mặc định mọi cơ sở)
              </option>
            )}
            {khuTroList.map((khu) => (
              <option key={khu.MaKhu} value={String(khu.MaKhu)}>
                Riêng cơ sở: {khu.TenKhu}
              </option>
            ))}
          </select>
          <p className="text-[11px] text-slate-500 mt-1">
            {isChuTro
              ? 'Có thể tạo cùng tên dịch vụ với mức giá khác nhau cho từng cơ sở.'
              : 'Quản lý cơ sở tạo phí dịch vụ áp dụng riêng cho cơ sở mình phụ trách.'}
          </p>
        </FormField>

        <FormField label="Nhóm dịch vụ" required>
          <select
            value={nhomDichVu}
            onChange={(e) => setNhomDichVu(e.target.value)}
            className="w-full px-4 py-3 border border-slate-300 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#00FFCC]"
          >
            {NHOM_DICH_VU_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </FormField>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div>
          <FormField label="Tên phí dịch vụ" required error={errors.tenDV}>
            <input
              type="text"
              value={tenDV}
              onChange={(e) => {
                const val = e.target.value;
                setTenDV(val);
                if (errors.tenDV) validateField('tenDV', val);
              }}
              onBlur={() => validateField('tenDV', tenDV)}
              placeholder="VD: Giữ xe máy (Xe tay ga)..."
              className={`w-full px-4 py-3 border rounded-xl text-sm focus:outline-none transition ${inputErrorClass(
                errors.tenDV
              )}`}
            />
          </FormField>
        </div>

        <div>
          <FormField label="Đơn giá (VNĐ)" required error={errors.donGia}>
            <CurrencyInput
              value={donGia}
              onChange={(val) => {
                setDonGia(val);
                validateField('donGia', val);
              }}
              placeholder="VD: 100.000"
              suffix="VNĐ"
              className={
                errors.donGia
                  ? 'border-red-500 bg-red-50/30 focus:ring-red-300'
                  : ''
              }
            />
          </FormField>
        </div>

        <div>
          <FormField label="Đơn vị tính" required error={errors.donViTinh}>
            <input
              type="text"
              list="donViTinhOptions"
              value={donViTinh}
              onChange={(e) => {
                const val = e.target.value;
                setDonViTinh(val);
                if (errors.donViTinh) validateField('donViTinh', val);
              }}
              onBlur={() => validateField('donViTinh', donViTinh)}
              placeholder="VD: Phòng/Tháng, Xe/Tháng..."
              className={`w-full px-4 py-3 border rounded-xl text-sm focus:outline-none transition ${inputErrorClass(
                errors.donViTinh
              )}`}
            />
            <datalist id="donViTinhOptions">
              <option value="Phòng/Tháng" />
              <option value="Người/Tháng" />
              <option value="Xe/Tháng" />
              <option value="Tháng" />
            </datalist>
          </FormField>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FormField label="Cách tính phí" required>
          <select
            value={cachTinh}
            onChange={(e) => setCachTinh(e.target.value as CachTinhDichVu)}
            className="w-full px-4 py-3 border border-slate-300 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#00FFCC]"
          >
            {CACH_TINH_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          <p className="text-[11px] text-slate-500 mt-1">
            {cachTinh === 'TheoPhong'
              ? 'Số lượng luôn cố định = 1 theo phòng (VD: WiFi, vệ sinh chung).'
              : cachTinh === 'TheoNguoi'
                ? 'Tự đồng bộ theo số thành viên đang cư trú trong hợp đồng.'
                : 'Cho phép nhập số lượng linh hoạt trên từng hợp đồng (VD: số lượng xe).'}
          </p>
        </FormField>

        <FormField label="Trạng thái áp dụng">
          <select
            value={trangThai}
            onChange={(e) => setTrangThai(e.target.value as TrangThaiDichVu)}
            className="w-full px-4 py-3 border border-slate-300 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#00FFCC]"
          >
            <option value="DangApDung">Đang áp dụng</option>
            <option value="NgungApDung">Ngừng áp dụng (Ẩn chọn mới)</option>
          </select>
        </FormField>
      </div>

      <FormField
        label="Mô tả chi tiết"
        rightText={`${moTa.length}/500 ký tự`}
        error={errors.moTa}
      >
        <textarea
          rows={4}
          value={moTa}
          onChange={(e) => {
            const val = e.target.value;
            setMoTa(val);
            if (errors.moTa || val.length > 500) {
              validateField('moTa', val);
            }
          }}
          onBlur={() => validateField('moTa', moTa)}
          placeholder="VD: Bãi để xe tầng trệt có camera an ninh..."
          className={`w-full px-4 py-3 border rounded-xl text-sm focus:outline-none transition ${inputErrorClass(
            errors.moTa
          )}`}
        />
      </FormField>

      <FormActions
        cancelHref="/chuTro/phiDichVu"
        submitLabel="Tạo Phí Dịch Vụ"
        submittingLabel="Đang lưu..."
        submitting={submitting}
      />
    </form>
  );
}

export default function ThemPhiDichVuPage() {
  return (
    <FormPageLayout
      allowedRoles={['ChuTro', 'QuanLy']}
      backHref="/chuTro/phiDichVu"
      backLabel="Quay lại danh sách Phí dịch vụ"
      title="Thêm Phí Dịch Vụ Mới"
      subtitle="Tạo khoản phí dịch vụ chung toàn hệ thống hoặc riêng cho từng cơ sở để áp dụng vào hợp đồng thuê."
      maxWidth="max-w-3xl"
    >
      {(user) => <ThemPhiDichVuForm userRole={user.Quyen} />}
    </FormPageLayout>
  );
}