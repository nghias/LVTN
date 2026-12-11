// client/src/components/khachThue/KhachThueForm.tsx
'use client';

import React, { useState, useEffect, useMemo, FormEvent } from 'react';
import { FormField, FormActions } from '@/components/common/FormPrimitives';
import {
  KhachThueAccountStatus,
  KhachThuePayload,
} from '@/services/khachThue.service';
import {
  Validators,
  useFormValidation,
  inputErrorClass,
} from '@/utils/formValidation';

export interface KhachThueFormState {
  tenTK: string;
  matKhau: string;
  quyen: string;
  trangThai: KhachThueAccountStatus;
  hoTen: string;
  gioiTinh: string;
  namSinh: string;
  sdt: string;
  cccd: string;
  ngayCap: string;
  noiCap: string;
  email: string;
  ngheNghiep: string;
  diaChi: string;
}

interface KhachThueFormProps {
  mode: 'create' | 'edit';
  initialData?: Partial<KhachThueFormState>;
  isChuTro?: boolean;
  submitting: boolean;
  submitLabel: string;
  submittingLabel?: string;
  onSubmit: (payload: KhachThuePayload) => Promise<void>;
}

const MAX_AGE_YEARS = 120;

const getLocalTodayYMD = (): string => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const formatDateVN = (ymd: string): string => {
  const [y, m, d] = ymd.split('-');
  return y && m && d ? `${d}/${m}/${y}` : ymd;
};

const toDateInputValue = (val?: string | number | null): string => {
  if (val === null || val === undefined) return '';
  const str = String(val).trim();
  if (!str) return '';
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) {
    return str.slice(0, 10);
  }
  return '';
};

const isValidDateYMD = (str: string): boolean => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(str)) return false;
  const [y, m, d] = str.split('-').map(Number);
  if (y < 1000 || y > 9999) return false;
  const dt = new Date(y, m - 1, d);
  return (
    dt.getFullYear() === y &&
    dt.getMonth() + 1 === m &&
    dt.getDate() === d
  );
};

const addYearsYMD = (ymd: string, years: number): string => {
  const [y, m, d] = ymd.split('-').map(Number);
  const targetYear = y + years;
  const maxDay = new Date(targetYear, m, 0).getDate();
  const clampedDay = Math.min(d, maxDay);
  return `${targetYear}-${String(m).padStart(2, '0')}-${String(
    clampedDay
  ).padStart(2, '0')}`;
};

const validateBirthDate = (
  val: string,
  minBirthDate: string,
  todayStr: string
): string | null => {
  const str = val.trim();
  if (!str) return null;
  if (!isValidDateYMD(str)) {
    return 'Ngày tháng năm sinh không hợp lệ.';
  }
  if (str > todayStr) {
    return `Ngày sinh không được lớn hơn ngày hiện tại (${formatDateVN(
      todayStr
    )}).`;
  }
  if (str < minBirthDate) {
    return `Ngày sinh không hợp lệ (không được nhỏ hơn ${formatDateVN(
      minBirthDate
    )}, tối đa ${MAX_AGE_YEARS} tuổi).`;
  }
  return null;
};

const validateNgayCapCCCD = (
  ngayCapVal: string,
  birthDateVal: string,
  todayStr: string
): string | null => {
  const str = ngayCapVal.trim();
  if (!str) return null;
  if (!isValidDateYMD(str)) {
    return 'Ngày cấp CCCD không hợp lệ.';
  }
  if (str > todayStr) {
    return `Ngày cấp CCCD không được lớn hơn ngày hiện tại (${formatDateVN(
      todayStr
    )}).`;
  }
  const cleanBirth = birthDateVal.trim();
  if (cleanBirth && isValidDateYMD(cleanBirth) && str < cleanBirth) {
    return 'Ngày cấp CCCD không được nhỏ hơn ngày sinh.';
  }
  return null;
};

export default function KhachThueForm({
  mode,
  initialData,
  isChuTro = false,
  submitting,
  submitLabel,
  submittingLabel = 'Đang lưu...',
  onSubmit,
}: KhachThueFormProps) {
  const [tenTK, setTenTK] = useState(initialData?.tenTK || '');
  const [matKhau, setMatKhau] = useState(initialData?.matKhau || '');
  const [quyen, setQuyen] = useState(initialData?.quyen || 'KhachThue');
  const [trangThai, setTrangThai] = useState<KhachThueAccountStatus>(
    initialData?.trangThai || 'HoatDong'
  );
  const [showPassword, setShowPassword] = useState(false);

  const [hoTen, setHoTen] = useState(initialData?.hoTen || '');
  const [gioiTinh, setGioiTinh] = useState(initialData?.gioiTinh || 'Nam');
  const [namSinh, setNamSinh] = useState(
    toDateInputValue(initialData?.namSinh)
  );
  const [sdt, setSdt] = useState(initialData?.sdt || '');
  const [cccd, setCccd] = useState(initialData?.cccd || '');
  const [ngayCap, setNgayCap] = useState(
    toDateInputValue(initialData?.ngayCap)
  );
  // Không điền sẵn Nơi cấp CCCD khi tạo mới (có thể để trống)
  const [noiCap, setNoiCap] = useState(initialData?.noiCap || '');
  // Không điền sẵn Email khi tạo mới
  const [email, setEmail] = useState(
    mode === 'create' ? '' : initialData?.email || ''
  );
  const [ngheNghiep, setNgheNghiep] = useState(initialData?.ngheNghiep || '');
  const [diaChi, setDiaChi] = useState(initialData?.diaChi || '');

  const todayStr = getLocalTodayYMD();
  const minBirthDate = addYearsYMD(todayStr, -MAX_AGE_YEARS);
  const minNgayCap = namSinh && isValidDateYMD(namSinh) ? namSinh : undefined;
  const currentYear2Digits = String(new Date().getFullYear()).slice(-2);

  useEffect(() => {
    if (!initialData) return;
    if (initialData.tenTK !== undefined) setTenTK(initialData.tenTK);
    if (initialData.quyen !== undefined)
      setQuyen(initialData.quyen || 'KhachThue');
    if (initialData.trangThai !== undefined)
      setTrangThai(initialData.trangThai || 'HoatDong');
    if (initialData.hoTen !== undefined) setHoTen(initialData.hoTen);
    if (initialData.gioiTinh !== undefined)
      setGioiTinh(initialData.gioiTinh || 'Nam');
    if (initialData.namSinh !== undefined)
      setNamSinh(toDateInputValue(initialData.namSinh));
    if (initialData.sdt !== undefined) setSdt(initialData.sdt);
    if (initialData.cccd !== undefined) setCccd(initialData.cccd);
    if (initialData.ngayCap !== undefined)
      setNgayCap(toDateInputValue(initialData.ngayCap));
    if (initialData.noiCap !== undefined) setNoiCap(initialData.noiCap || '');
    if (initialData.email !== undefined) setEmail(initialData.email || '');
    if (initialData.ngheNghiep !== undefined)
      setNgheNghiep(initialData.ngheNghiep);
    if (initialData.diaChi !== undefined) setDiaChi(initialData.diaChi);
  }, [initialData]);

  // Bộ luật validation theo đúng ngày/tháng/năm (không bắt buộc >= 18 tuổi, không chặn mốc 14 tuổi CCCD)
  const validationRules = useMemo(
    () => ({
      matKhau:
        mode === 'create'
          ? [
              Validators.required('mật khẩu khởi tạo'),
              Validators.minLength('Mật khẩu khởi tạo', 6),
              Validators.maxLength('Mật khẩu khởi tạo', 50),
            ]
          : [],
      hoTen: [
        Validators.required('họ và tên đầy đủ của khách thuê'),
        Validators.minLength('Họ và tên', 2),
        Validators.maxLength('Họ và tên', 100),
      ],
      namSinh: [
        (val: unknown) =>
          validateBirthDate(String(val ?? ''), minBirthDate, todayStr),
      ],
      ngayCap: [
        (val: unknown) =>
          validateNgayCapCCCD(String(val ?? ''), namSinh, todayStr),
      ],
      sdt: [Validators.required('số điện thoại liên hệ'), Validators.phoneVN()],
      cccd: [Validators.cccd12()],
      noiCap: [Validators.maxLength('Nơi cấp CCCD', 150)],
      email: [Validators.email(), Validators.maxLength('Email', 100)],
      ngheNghiep: [Validators.maxLength('Nghề nghiệp', 100)],
      diaChi: [Validators.maxLength('Địa chỉ thường trú', 255)],
    }),
    [mode, namSinh, minBirthDate, todayStr]
  );

  const { errors, validateField, validateAll } =
    useFormValidation<KhachThueFormState>(validationRules);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();

    const isValid = validateAll({
      tenTK,
      matKhau,
      quyen,
      trangThai,
      hoTen,
      gioiTinh,
      namSinh,
      sdt,
      cccd,
      ngayCap,
      noiCap,
      email,
      ngheNghiep,
      diaChi,
    });

    if (!isValid) return;

    await onSubmit({
      ...(mode === 'create' ? { MatKhau: matKhau.trim() } : {}),
      ...(isChuTro ? { Quyen: quyen } : {}),
      TrangThai: trangThai,
      HoTen: hoTen.trim(),
      GioiTinh: gioiTinh,
      NamSinh: namSinh.trim() || null,
      SDT: sdt.trim(),
      CCCD: cccd.trim() || undefined,
      NgayCap: ngayCap.trim() || null,
      NoiCap: noiCap.trim() || undefined,
      Email: email.trim() || undefined,
      NgheNghiep: ngheNghiep.trim() || undefined,
      DiaChi: diaChi.trim() || undefined,
    });
  };

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      autoComplete="off"
      className="bg-white rounded-3xl border border-slate-200/80 shadow-xs p-5 sm:p-8 space-y-6"
    >
      {/* 1. Thông tin tài khoản đăng nhập */}
      <div className="space-y-4">
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800 border-b border-slate-100 pb-2.5">
          1. Thông tin tài khoản đăng nhập
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {mode === 'create' ? (
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-700">
                Tên tài khoản đăng nhập
              </label>
              <div className="px-3.5 py-2.5 rounded-xl border border-dashed border-teal-300 bg-teal-50/60 text-xs text-slate-700 leading-relaxed">
                <span className="font-bold text-teal-800">
                  Tự động cấp phát ({`xt${currentYear2Digits}xxxx@thexomtro.com.vn`})
                </span>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Hệ thống tự khởi tạo tên tài khoản duy nhất ngay khi lưu và cố định vĩnh viễn.
                </p>
              </div>
            </div>
          ) : (
            <FormField label="Tên tài khoản đăng nhập (Cố định)">
              <input
                type="text"
                value={tenTK}
                disabled
                readOnly
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-100 text-sm font-bold text-slate-700 cursor-not-allowed"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                Tên đăng nhập do hệ thống tự cấp phát và không thể chỉnh sửa.
              </p>
            </FormField>
          )}

          {mode === 'create' && (
            <FormField
              label="Mật khẩu khởi tạo"
              required
              error={errors.matKhau}
            >
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  name="tenant-initial-password"
                  autoComplete="new-password"
                  value={matKhau}
                  onChange={(e) => {
                    const val = e.target.value;
                    setMatKhau(val);
                    if (errors.matKhau) validateField('matKhau', val);
                  }}
                  onBlur={() => validateField('matKhau', matKhau)}
                  placeholder="Ít nhất 6 ký tự"
                  className={`w-full pl-3.5 pr-16 py-2.5 rounded-xl border text-sm font-semibold text-slate-900 focus:outline-none transition ${inputErrorClass(
                    errors.matKhau
                  )}`}
                />
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-bold text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  {showPassword ? 'Ẩn' : 'Hiện'}
                </button>
              </div>
            </FormField>
          )}

          {isChuTro && (
            <FormField label="Phân quyền tài khoản">
              <select
                value={quyen}
                onChange={(e) => setQuyen(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-[#00FFCC]"
              >
                <option value="KhachThue">Khách thuê</option>
                <option value="QuanLy">Quản lý cơ sở</option>
              </select>
              <p className="text-[11px] text-slate-500 mt-1">
                Chỉ Chủ trọ mới có quyền phân cấp hoặc đổi quyền tài khoản.
              </p>
            </FormField>
          )}

          <FormField label="Trạng thái tài khoản">
            <select
              value={trangThai}
              onChange={(e) =>
                setTrangThai(e.target.value as KhachThueAccountStatus)
              }
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-[#00FFCC]"
            >
              <option value="HoatDong">Hoạt động</option>
              <option value="BiKhoa">Bị khóa</option>
              <option value="NgungHoatDong">Ngừng hoạt động</option>
            </select>
            <p className="text-[11px] text-slate-500 mt-1">
              Chuyển sang Bị khóa hoặc Ngừng hoạt động sẽ tự thu hồi phiên đăng nhập hiện tại.
            </p>
          </FormField>
        </div>
      </div>

      {/* 2. Thông tin định danh cá nhân */}
      <div className="space-y-4">
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800 border-b border-slate-100 pb-2.5">
          2. Hồ sơ định danh & Liên hệ cá nhân
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div className="sm:col-span-2 lg:col-span-2">
            <FormField label="Họ và tên đầy đủ" required error={errors.hoTen}>
              <input
                type="text"
                value={hoTen}
                onChange={(e) => {
                  const val = e.target.value;
                  setHoTen(val);
                  if (errors.hoTen) validateField('hoTen', val);
                }}
                onBlur={() => validateField('hoTen', hoTen)}
                placeholder="VD: Nguyễn Văn An"
                className={`w-full px-3.5 py-2.5 rounded-xl border text-sm font-semibold text-slate-900 focus:outline-none transition ${inputErrorClass(
                  errors.hoTen
                )}`}
              />
            </FormField>
          </div>

          <FormField label="Giới tính">
            <select
              value={gioiTinh}
              onChange={(e) => setGioiTinh(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-[#00FFCC]"
            >
              <option value="Nam">Nam</option>
              <option value="Nữ">Nữ</option>
              <option value="Khác">Khác</option>
            </select>
          </FormField>

          <FormField label="Ngày sinh" error={errors.namSinh}>
            <input
              type="date"
              min={minBirthDate}
              max={todayStr}
              value={namSinh}
              onChange={(e) => {
                const val = e.target.value;
                setNamSinh(val);
                if (errors.namSinh) validateField('namSinh', val);
              }}
              onBlur={() => validateField('namSinh', namSinh)}
              className={`w-full px-3.5 py-2.5 rounded-xl border bg-white text-sm font-semibold text-slate-900 focus:outline-none transition ${inputErrorClass(
                errors.namSinh
              )}`}
            />
          </FormField>

          <FormField label="Số điện thoại" required error={errors.sdt}>
            <input
              type="tel"
              inputMode="numeric"
              maxLength={10}
              value={sdt}
              onChange={(e) => {
                const val = e.target.value.replace(/\D/g, '');
                setSdt(val);
                if (errors.sdt) validateField('sdt', val);
              }}
              onBlur={() => validateField('sdt', sdt)}
              placeholder="0901234567"
              className={`w-full px-3.5 py-2.5 rounded-xl border text-sm font-semibold text-slate-900 focus:outline-none transition ${inputErrorClass(
                errors.sdt
              )}`}
            />
          </FormField>

          <FormField label="Số CCCD / Định danh (12 số)" error={errors.cccd}>
            <input
              type="text"
              inputMode="numeric"
              maxLength={12}
              value={cccd}
              onChange={(e) => {
                const val = e.target.value.replace(/\D/g, '');
                setCccd(val);
                if (errors.cccd) validateField('cccd', val);
              }}
              onBlur={() => validateField('cccd', cccd)}
              placeholder="Nhập 12 chữ số CCCD / ĐDCN"
              className={`w-full px-3.5 py-2.5 rounded-xl border text-sm font-semibold text-slate-900 focus:outline-none transition ${inputErrorClass(
                errors.cccd
              )}`}
            />
          </FormField>

          <FormField label="Ngày cấp CCCD" error={errors.ngayCap}>
            <input
              type="date"
              min={minNgayCap}
              max={todayStr}
              value={ngayCap}
              onChange={(e) => {
                const val = e.target.value;
                setNgayCap(val);
                if (errors.ngayCap) validateField('ngayCap', val);
              }}
              onBlur={() => validateField('ngayCap', ngayCap)}
              className={`w-full px-3.5 py-2.5 rounded-xl border bg-white text-sm font-semibold text-slate-900 focus:outline-none transition ${inputErrorClass(
                errors.ngayCap
              )}`}
            />
          </FormField>

          <div className="sm:col-span-2 lg:col-span-2">
            <FormField label="Nơi cấp CCCD" error={errors.noiCap}>
              <input
                type="text"
                name="tenant-cccd-issuer"
                autoComplete="off"
                value={noiCap}
                onChange={(e) => {
                  setNoiCap(e.target.value);
                  if (errors.noiCap) validateField('noiCap', e.target.value);
                }}
                onBlur={() => validateField('noiCap', noiCap)}
                placeholder="VD: Cục Cảnh sát QLHC về TTXH (có thể để trống)"
                className={`w-full px-3.5 py-2.5 rounded-xl border text-sm font-semibold text-slate-900 focus:outline-none transition ${inputErrorClass(
                  errors.noiCap
                )}`}
              />
            </FormField>
          </div>

          <div className="sm:col-span-2 lg:col-span-2">
            <FormField
              label="Địa chỉ Email cá nhân (Nhận OTP & thông báo)"
              error={errors.email}
            >
              <input
                type="email"
                name="tenant-contact-email"
                autoComplete="off"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (errors.email) validateField('email', e.target.value);
                }}
                onBlur={() => validateField('email', email)}
                placeholder="example@gmail.com (có thể để trống)"
                className={`w-full px-3.5 py-2.5 rounded-xl border text-sm font-semibold text-slate-900 focus:outline-none transition ${inputErrorClass(
                  errors.email
                )}`}
              />
            </FormField>
          </div>

          <FormField label="Nghề nghiệp" error={errors.ngheNghiep}>
            <input
              type="text"
              value={ngheNghiep}
              onChange={(e) => {
                setNgheNghiep(e.target.value);
                if (errors.ngheNghiep)
                  validateField('ngheNghiep', e.target.value);
              }}
              onBlur={() => validateField('ngheNghiep', ngheNghiep)}
              placeholder="VD: Sinh viên, Học sinh, Nhân viên..."
              className={`w-full px-3.5 py-2.5 rounded-xl border text-sm font-semibold text-slate-900 focus:outline-none transition ${inputErrorClass(
                errors.ngheNghiep
              )}`}
            />
          </FormField>

          <div className="sm:col-span-2 lg:col-span-3">
            <FormField
              label="Địa chỉ thường trú / Quê quán"
              error={errors.diaChi}
            >
              <input
                type="text"
                value={diaChi}
                onChange={(e) => {
                  setDiaChi(e.target.value);
                  if (errors.diaChi) validateField('diaChi', e.target.value);
                }}
                onBlur={() => validateField('diaChi', diaChi)}
                placeholder="Nhập địa chỉ thường trú trên CCCD"
                className={`w-full px-3.5 py-2.5 rounded-xl border text-sm font-semibold text-slate-900 focus:outline-none transition ${inputErrorClass(
                  errors.diaChi
                )}`}
              />
            </FormField>
          </div>
        </div>
      </div>

      <FormActions
        cancelHref="/chuTro/khachThue"
        submitLabel={submitLabel}
        submittingLabel={submittingLabel}
        submitting={submitting}
      />
    </form>
  );
}