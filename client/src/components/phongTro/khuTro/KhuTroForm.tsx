'use client';

import React, { useState, useEffect, useMemo, FormEvent } from 'react';
import { KhuTroStatus, QuanLyUserItem } from '@/types/phongTro.type';
import { FormField, FormActions } from '@/components/common/FormPrimitives';
import {
  Validators,
  useFormValidation,
  inputErrorClass,
} from '@/utils/formValidation';

export interface KhuTroFormValues {
  tenKhu: string;
  diaChi: string;
  maND: number;
  moTa: string;
  trangThai: KhuTroStatus;
  gioKhoaCua?: string;
  gioMoKhoaCua?: string;
  batGioiNghiem?: boolean;
}

interface KhuTroFormProps {
  initialData?: Partial<KhuTroFormValues>;
  quanLyList: QuanLyUserItem[];
  canChangeManager?: boolean;
  canChangeStatus?: boolean;
  cancelHref?: string;
  submitting: boolean;
  submitLabel: string;
  onSubmit: (values: {
    TenKhu: string;
    DiaChi: string;
    MoTa: string;
    MaND: number;
    TrangThai?: KhuTroStatus;
    GioKhoaCua: string | null;
    GioMoKhoaCua: string | null;
    BatGioiNghiem: boolean;
  }) => Promise<void>;
}

export default function KhuTroForm({
  initialData,
  quanLyList,
  canChangeManager = true,
  canChangeStatus = false,
  cancelHref = '/chuTro/khuTro',
  submitting,
  submitLabel,
  onSubmit,
}: KhuTroFormProps) {
  const [tenKhu, setTenKhu] = useState(initialData?.tenKhu || '');
  const [diaChi, setDiaChi] = useState(initialData?.diaChi || '');
  const [moTa, setMoTa] = useState(initialData?.moTa || '');
  const [maND, setMaND] = useState<number>(initialData?.maND || 0);
  const [trangThai, setTrangThai] = useState<KhuTroStatus>(
    initialData?.trangThai || 'HoatDong'
  );
  const [batGioiNghiem, setBatGioiNghiem] = useState<boolean>(
    Boolean(initialData?.batGioiNghiem)
  );
  const [gioKhoaCua, setGioKhoaCua] = useState<string>(
    initialData?.gioKhoaCua || ''
  );
  const [gioMoKhoaCua, setGioMoKhoaCua] = useState<string>(
    initialData?.gioMoKhoaCua || ''
  );
  const [curfewError, setCurfewError] = useState<string>('');

  useEffect(() => {
    if (!initialData) return;
    if (initialData.tenKhu !== undefined) setTenKhu(initialData.tenKhu);
    if (initialData.diaChi !== undefined) setDiaChi(initialData.diaChi);
    if (initialData.moTa !== undefined) setMoTa(initialData.moTa);
    if (initialData.maND !== undefined && initialData.maND > 0) {
      setMaND(initialData.maND);
    }
    if (initialData.trangThai !== undefined) {
      setTrangThai(initialData.trangThai);
    }
    if (initialData.batGioiNghiem !== undefined) {
      setBatGioiNghiem(Boolean(initialData.batGioiNghiem));
    }
    if (initialData.gioKhoaCua !== undefined) {
      setGioKhoaCua(initialData.gioKhoaCua || '');
    }
    if (initialData.gioMoKhoaCua !== undefined) {
      setGioMoKhoaCua(initialData.gioMoKhoaCua || '');
    }
  }, [initialData]);

  useEffect(() => {
    if (maND <= 0 && quanLyList.length > 0) {
      setMaND(quanLyList[0].MaND);
    }
  }, [maND, quanLyList]);

  const rules = useMemo(
    () => ({
      tenKhu: [
        Validators.required('tên khu trọ / cơ sở'),
        Validators.minLength('Tên khu trọ', 3),
        Validators.maxLength('Tên khu trọ', 150),
      ],
      diaChi: [
        Validators.required('địa chỉ chi tiết của khu trọ'),
        Validators.minLength('Địa chỉ chi tiết', 10),
        Validators.maxLength('Địa chỉ chi tiết', 255),
      ],
      maND: [Validators.positiveNumber('Người quản lý phụ trách', 1)],
      moTa: [Validators.maxLength('Mô tả khu trọ', 500)],
      trangThai: [],
    }),
    []
  );

  const { errors, validateField, validateAll } =
    useFormValidation<KhuTroFormValues>(rules);

  const validateCurfew = (
    enabled: boolean,
    startTime: string,
    endTime: string
  ): string => {
    const start = startTime.trim();
    const end = endTime.trim();

    if (enabled && (!start || !end)) {
      return 'Vui lòng chọn đầy đủ giờ khóa cửa và giờ mở khóa cửa khi bật giờ giới nghiêm.';
    }
    if ((start && !end) || (!start && end)) {
      return 'Vui lòng nhập đầy đủ cả hai mốc giờ khóa cửa và giờ mở khóa cửa.';
    }
    if (start && end && start === end) {
      return 'Giờ khóa cửa và giờ mở khóa cửa không được trùng nhau.';
    }
    return '';
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const resolvedMaND = maND > 0 ? maND : quanLyList[0]?.MaND || 1;
    const baseValid = validateAll({
      tenKhu,
      diaChi,
      maND: resolvedMaND,
      moTa,
      trangThai,
    });
    const cfErr = validateCurfew(batGioiNghiem, gioKhoaCua, gioMoKhoaCua);
    setCurfewError(cfErr);

    if (!baseValid || cfErr) {
      return;
    }

    const cleanStart = gioKhoaCua.trim() || null;
    const cleanEnd = gioMoKhoaCua.trim() || null;

    await onSubmit({
      TenKhu: tenKhu.trim(),
      DiaChi: diaChi.trim(),
      MoTa: moTa.trim(),
      MaND: resolvedMaND,
      ...(canChangeStatus ? { TrangThai: trangThai } : {}),
      GioKhoaCua: cleanStart,
      GioMoKhoaCua: cleanEnd,
      BatGioiNghiem: Boolean(batGioiNghiem && cleanStart && cleanEnd),
    });
  };

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 shadow-sm space-y-5"
    >
      <FormField label="Tên khu trọ / Cơ sở" required error={errors.tenKhu}>
        <input
          type="text"
          value={tenKhu}
          onChange={(e) => {
            setTenKhu(e.target.value);
            if (errors.tenKhu) validateField('tenKhu', e.target.value);
          }}
          onBlur={() => validateField('tenKhu', tenKhu)}
          placeholder="VD: Xóm Trọ Cơ sở 4 - Quận 7"
          className={`w-full px-4 py-3 border rounded-xl text-sm focus:outline-none transition ${inputErrorClass(
            errors.tenKhu
          )}`}
        />
      </FormField>

      <FormField label="Địa chỉ chi tiết" required error={errors.diaChi}>
        <input
          type="text"
          value={diaChi}
          onChange={(e) => {
            setDiaChi(e.target.value);
            if (errors.diaChi) validateField('diaChi', e.target.value);
          }}
          onBlur={() => validateField('diaChi', diaChi)}
          placeholder="Nhập số nhà, tên đường, phường/xã, quận/huyện..."
          className={`w-full px-4 py-3 border rounded-xl text-sm focus:outline-none transition ${inputErrorClass(
            errors.diaChi
          )}`}
        />
      </FormField>

      {canChangeManager && (
        <FormField
          label="Người Quản lý phụ trách khu trọ"
          required
          error={errors.maND}
        >
          <select
            value={maND}
            onChange={(e) => {
              const val = Number(e.target.value);
              setMaND(val);
              validateField('maND', val);
            }}
            className={`w-full px-4 py-3 border rounded-xl text-sm bg-white focus:outline-none transition ${inputErrorClass(
              errors.maND
            )}`}
          >
            {quanLyList.map((ql) => (
              <option key={ql.MaND} value={ql.MaND}>
                {ql.HoTen} ({ql.Email})
              </option>
            ))}
          </select>
        </FormField>
      )}

      {canChangeStatus && (
        <FormField label="Trạng thái hoạt động">
          <select
            value={trangThai}
            onChange={(e) => setTrangThai(e.target.value as KhuTroStatus)}
            className="w-full px-4 py-3 border border-slate-300 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#00FFCC]"
          >
            <option value="HoatDong">Đang hoạt động (Hiển thị công khai)</option>
            <option value="NgungHoatDong">
              Tạm ngừng hoạt động (Ẩn khỏi trang chủ)
            </option>
          </select>
        </FormField>
      )}

      {/* Khối cài đặt khung giờ giới nghiêm (khóa / mở khóa cổng tự động) */}
      <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm font-bold text-slate-900">
              Khung giờ giới nghiêm (Tự động khóa / mở khóa cổng)
            </p>
            <p className="text-xs text-slate-500">
              Đúng giờ khóa, cửa tự đóng và chặn thẻ từ, mật khẩu, NFC cho đến giờ mở khóa.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={batGioiNghiem}
              onChange={(e) => {
                const checked = e.target.checked;
                setBatGioiNghiem(checked);
                if (checked && !gioKhoaCua && !gioMoKhoaCua) {
                  setGioKhoaCua('00:00');
                  setGioMoKhoaCua('06:00');
                }
                setCurfewError('');
              }}
              className="w-4 h-4 accent-teal-600 rounded cursor-pointer"
            />
            Bật giờ giới nghiêm
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField label="Giờ khóa cửa (Bắt đầu giới nghiêm)">
            <input
              type="time"
              value={gioKhoaCua}
              onChange={(e) => {
                setGioKhoaCua(e.target.value);
                if (curfewError) setCurfewError('');
              }}
              className="w-full px-4 py-2.5 border border-slate-300 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#00FFCC]"
            />
          </FormField>

          <FormField label="Giờ mở khóa cửa (Hoạt động lại)">
            <input
              type="time"
              value={gioMoKhoaCua}
              onChange={(e) => {
                setGioMoKhoaCua(e.target.value);
                if (curfewError) setCurfewError('');
              }}
              className="w-full px-4 py-2.5 border border-slate-300 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#00FFCC]"
            />
          </FormField>
        </div>

        {curfewError && (
          <p className="text-xs font-medium text-red-600">{curfewError}</p>
        )}
      </div>

      <FormField
        label="Mô tả khu trọ"
        rightText={`${moTa.length}/500 ký tự`}
        error={errors.moTa}
      >
        <textarea
          rows={4}
          value={moTa}
          onChange={(e) => {
            setMoTa(e.target.value);
            if (errors.moTa || e.target.value.length > 500) {
              validateField('moTa', e.target.value);
            }
          }}
          onBlur={() => validateField('moTa', moTa)}
          placeholder="Mô tả đặc điểm khu trọ, vị trí gần trường/chợ..."
          className={`w-full px-4 py-3 border rounded-xl text-sm focus:outline-none transition ${inputErrorClass(
            errors.moTa
          )}`}
        />
      </FormField>

      <FormActions
        cancelHref={cancelHref}
        submitLabel={submitLabel}
        submitting={submitting}
      />
    </form>
  );
}