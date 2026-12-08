'use client';

import React, { useEffect, useState, useMemo, FormEvent } from 'react';
import { useParams, useRouter } from 'next/navigation';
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

const cleanDecimalString = (val: unknown): string => {
  if (val === null || val === undefined || val === '') return '';
  const num = Math.round(Number(val));
  return Number.isNaN(num) ? '' : String(num);
};

interface SuaPhiDichVuFormValues {
  tenDV: string;
  donGia: string;
  donViTinh: string;
  moTa: string;
}

export default function SuaPhiDichVuPage() {
  const params = useParams();
  const router = useRouter();
  const maDV = Number(params?.maDV);
  const { showSuccess, showError } = useAlertModal();

  const [khuTroList, setKhuTroList] = useState<KhuTroItem[]>([]);
  const [scopeValue, setScopeValue] = useState<string>('GLOBAL');
  const [tenDV, setTenDV] = useState<string>('');
  const [nhomDichVu, setNhomDichVu] = useState<string>('Khac');
  const [donGia, setDonGia] = useState<string>('');
  const [donViTinh, setDonViTinh] = useState<string>('');
  const [cachTinh, setCachTinh] = useState<CachTinhDichVu>('TheoPhong');
  const [trangThai, setTrangThai] = useState<TrangThaiDichVu>('DangApDung');
  const [moTa, setMoTa] = useState<string>('');
  const [soHopDongApDung, setSoHopDongApDung] = useState<number>(0);
  const [tongHopDongLichSu, setTongHopDongLichSu] = useState<number>(0);

  const [loading, setLoading] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState<boolean>(false);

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
    useFormValidation<SuaPhiDichVuFormValues>(validationRules);

  useEffect(() => {
    if (!maDV) return;

    const fetchDetail = async () => {
      try {
        setLoading(true);
        const [detailRes, khuRes] = await Promise.all([
          dichVuService.getById(maDV),
          KhuTroService.getList({ status: 'active' }),
        ]);

        setKhuTroList(khuRes.data || []);

        if (detailRes.success && detailRes.data) {
          const dv = detailRes.data;
          if (dv.DeletedAt) {
            showError(
              'Phí dịch vụ này đang nằm trong mục Lưu trữ. Vui lòng khôi phục trước khi chỉnh sửa!',
              'Không thể chỉnh sửa',
              2.5
            );
            router.replace('/chuTro/phiDichVu');
            return;
          }
          if (!dv.CoTheChinhSua) {
            showError(
              'Bạn không có quyền chỉnh sửa phí dịch vụ này!',
              'Không có quyền',
              2
            );
            router.replace('/chuTro/phiDichVu');
            return;
          }

          setScopeValue(dv.MaKhu === null ? 'GLOBAL' : String(dv.MaKhu));
          setTenDV(dv.TenDV || '');
          setNhomDichVu(dv.NhomDichVu || 'Khac');
          setDonGia(cleanDecimalString(dv.DonGia));
          setDonViTinh(dv.DonViTinh || '');
          setCachTinh(dv.CachTinh || 'TheoPhong');
          setTrangThai(dv.TrangThai || 'DangApDung');
          setMoTa(dv.MoTa || '');
          setSoHopDongApDung(Number(dv.SoHopDongApDung) || 0);
          setTongHopDongLichSu(Number(dv.TongHopDongLichSu) || 0);
        } else {
          showError(detailRes.message || 'Không tìm thấy phí dịch vụ cần sửa');
          router.replace('/chuTro/phiDichVu');
        }
      } catch {
        showError('Lỗi kết nối khi tải thông tin phí dịch vụ');
      } finally {
        setLoading(false);
      }
    };

    fetchDetail();
  }, [maDV, router, showError]);

  const isScopeLocked = tongHopDongLichSu > 0;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!validateAll({ tenDV, donGia, donViTinh, moTa })) return;

    const maKhuPayload =
      scopeValue === 'GLOBAL' || scopeValue === '' ? null : Number(scopeValue);

    try {
      setSubmitting(true);
      const res = await dichVuService.update(maDV, {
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
          res.message || 'Cập nhật phí dịch vụ thành công!',
          'Thành công',
          1.5,
          () => {
            router.push('/chuTro/phiDichVu');
          }
        );
      } else {
        showError(res.message || 'Không thể cập nhật phí dịch vụ');
      }
    } catch {
      showError('Lỗi kết nối máy chủ');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <FormPageLayout
      allowedRoles={['ChuTro', 'QuanLy']}
      backHref="/chuTro/phiDichVu"
      backLabel="Quay lại danh sách Phí dịch vụ"
      title="Chỉnh Sửa Phí Dịch Vụ"
      subtitle="Cập nhật thông tin niêm yết, cách tính hoặc trạng thái áp dụng của khoản phí dịch vụ."
      maxWidth="max-w-3xl"
      loading={loading}
      loadingText="Đang tải thông tin phí dịch vụ..."
    >
      {(user) => {
        const isChuTro = user.Quyen === 'ChuTro';
        return (
          <form
            onSubmit={handleSubmit}
            noValidate
            className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-8 shadow-xs space-y-6"
          >
            {/* Thông tin trạng thái liên kết hợp đồng */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <span className="text-xs font-bold text-slate-600">
                Mã dịch vụ: #{maDV}
              </span>
              <div className="flex items-center gap-2">
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-[#00FFCC]/30 text-slate-900 border border-[#00FFCC]">
                  {soHopDongApDung} hợp đồng hiệu lực
                </span>
                {tongHopDongLichSu > soHopDongApDung && (
                  <span className="px-3 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-600">
                    {tongHopDongLichSu} hợp đồng lịch sử
                  </span>
                )}
              </div>
            </div>

            <div className="rounded-2xl border border-teal-200 bg-teal-50/50 px-4 py-3 text-xs text-slate-700">
              <strong>Lưu ý bảo lưu giá:</strong> Thay đổi đơn giá niêm yết tại đây không làm thay đổi số tiền các hóa đơn đã lập và các hợp đồng đang áp dụng cơ chế giá cố định.
            </div>

            {/* Phạm vi & Nhóm dịch vụ */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField label="Phạm vi áp dụng" required>
                <select
                  value={scopeValue}
                  disabled={isScopeLocked}
                  onChange={(e) => setScopeValue(e.target.value)}
                  className={`w-full px-4 py-3 border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#00FFCC] ${
                    isScopeLocked
                      ? 'border-slate-200 bg-slate-100 text-slate-600 cursor-not-allowed'
                      : 'border-slate-300 bg-white'
                  }`}
                >
                  {isChuTro && (
                    <option value="GLOBAL">Toàn hệ thống</option>
                  )}
                  {khuTroList.map((khu) => (
                    <option key={khu.MaKhu} value={String(khu.MaKhu)}>
                      Riêng cơ sở: {khu.TenKhu}
                    </option>
                  ))}
                </select>
                {isScopeLocked && (
                  <p className="text-[11px] text-amber-700 mt-1">
                    Dịch vụ đã gắn hợp đồng lịch sử nên khóa đổi phạm vi cơ sở.
                  </p>
                )}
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

            {/* Tên, Đơn giá, Đơn vị tính */}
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
                    placeholder="VD: WiFi tốc độ cao, Giữ xe máy..."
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
                <FormField
                  label="Đơn vị tính"
                  required
                  error={errors.donViTinh}
                >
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
                    placeholder="VD: Tháng, Xe/Tháng..."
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

            {/* Cách tính & Trạng thái */}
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
              submitLabel="Lưu Thay Đổi"
              submittingLabel="Đang cập nhật..."
              submitting={submitting}
            />
          </form>
        );
      }}
    </FormPageLayout>
  );
}