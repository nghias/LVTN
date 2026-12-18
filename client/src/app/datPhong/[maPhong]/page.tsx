// client/src/app/datPhong/[maPhong]/page.tsx
'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import HomeHeader from '@/components/layout/homeHeader';
import AppFooter from '@/components/layout/AppFooter';
import { datPhongService } from '@/services/datPhong.service';
import { PhongDatCocInfo } from '@/types/datPhong.type';

const formatVND = (amount: number) =>
  `${Math.round(amount || 0).toLocaleString('vi-VN')}đ`;

const DEPOSIT_RATE = 0.15;

const calculateFixedDeposit = (giaPhong: number) => {
  const price = Number(giaPhong) || 0;
  if (price <= 0) return 0;
  return Math.round((price * DEPOSIT_RATE) / 1000) * 1000;
};

const MORNING_SLOTS = [
  '08:00',
  '08:30',
  '09:00',
  '09:30',
  '10:00',
  '10:30',
  '11:00',
  '11:30',
] as const;

const AFTERNOON_SLOTS = [
  '13:30',
  '14:00',
  '14:30',
  '15:00',
  '15:30',
  '16:00',
  '16:30',
  '17:00',
  '17:30',
] as const;

const BUSINESS_TIME_SLOTS = [...MORNING_SLOTS, ...AFTERNOON_SLOTS] as const;
const VALID_SLOT_SET = new Set<string>(BUSINESS_TIME_SLOTS);

const MIN_LEAD_MINUTES = 30;
const MAX_VISIT_DAYS = 7;
const MAX_NOTE_LENGTH = 300;

const VIETNAM_NAME_REGEX = /^[a-zA-ZÀ-ỹ\s]+$/;
const VIETNAM_PHONE_REGEX =
  /^(0|\+84)(3[2-9]|5[25689]|7[06-9]|8[1-9]|9[0-9])[0-9]{7}$/;
const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

// Danh sách tên miền phổ biến & bản đồ các lỗi gõ nhầm thường gặp
const COMMON_EMAIL_DOMAINS = [
  'gmail.com',
  'yahoo.com',
  'yahoo.com.vn',
  'outlook.com',
  'hotmail.com',
  'icloud.com',
  'live.com',
] as const;

const EMAIL_DOMAIN_TYPO_MAP: Record<string, string> = {
  'gamil.com': 'gmail.com',
  'gmial.com': 'gmail.com',
  'gnail.com': 'gmail.com',
  'gmal.com': 'gmail.com',
  'gmai.com': 'gmail.com',
  'gmali.com': 'gmail.com',
  'gmaill.com': 'gmail.com',
  'gimail.com': 'gmail.com',
  'gamail.com': 'gmail.com',
  'gmail.co': 'gmail.com',
  'gmail.con': 'gmail.com',
  'gmail.cm': 'gmail.com',
  'gmail.om': 'gmail.com',
  'gmail.cmo': 'gmail.com',
  'gmail.ocm': 'gmail.com',
  'gmail.vn': 'gmail.com',
  'gmail.com.vn': 'gmail.com',
  'yaho.com': 'yahoo.com',
  'yhoo.com': 'yahoo.com',
  'yahoo.con': 'yahoo.com',
  'yahoo.co': 'yahoo.com',
  'yahoo.cm': 'yahoo.com',
  'yahoo.vn': 'yahoo.com.vn',
  'hotmal.com': 'hotmail.com',
  'hotmial.com': 'hotmail.com',
  'hotmail.con': 'hotmail.com',
  'hotmail.co': 'hotmail.com',
  'outlok.com': 'outlook.com',
  'outllok.com': 'outlook.com',
  'outloo.com': 'outlook.com',
  'outlook.con': 'outlook.com',
  'outlook.co': 'outlook.com',
  'iclod.com': 'icloud.com',
  'icoud.com': 'icloud.com',
  'icloud.con': 'icloud.com',
  'icloud.co': 'icloud.com',
};

const levenshteinDistance = (a: string, b: string): number => {
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () =>
    Array(n + 1).fill(0)
  );
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
    }
  }
  return dp[m][n];
};

const getEmailDomainSuggestion = (
  rawEmail: string
): { typedDomain: string; suggestedDomain: string; suggestedEmail: string } | null => {
  const cleaned = rawEmail.trim().toLowerCase();
  const atIndex = cleaned.lastIndexOf('@');
  if (atIndex <= 0) return null;

  const localPart = cleaned.slice(0, atIndex);
  const domain = cleaned.slice(atIndex + 1);
  if (!domain || !domain.includes('.')) return null;

  if ((COMMON_EMAIL_DOMAINS as readonly string[]).includes(domain)) {
    return null;
  }

  if (EMAIL_DOMAIN_TYPO_MAP[domain]) {
    const suggestedDomain = EMAIL_DOMAIN_TYPO_MAP[domain];
    return {
      typedDomain: domain,
      suggestedDomain,
      suggestedEmail: `${localPart}@${suggestedDomain}`,
    };
  }

  // So khớp gần đúng (lệch 1-2 ký tự) với các tên miền phổ biến
  if (domain.length >= 6) {
    let bestDomain: string | null = null;
    let bestDist = Infinity;

    for (const candidate of COMMON_EMAIL_DOMAINS) {
      const dist = levenshteinDistance(domain, candidate);
      if (dist > 0 && dist <= 2 && dist < bestDist) {
        bestDist = dist;
        bestDomain = candidate;
      }
    }

    if (bestDomain) {
      return {
        typedDomain: domain,
        suggestedDomain: bestDomain,
        suggestedEmail: `${localPart}@${bestDomain}`,
      };
    }
  }

  return null;
};

const pad2 = (n: number) => String(n).padStart(2, '0');

const toLocalDateString = (d: Date) =>
  `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

const formatDateVN = (d: Date) =>
  `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()}`;

const getStartOfDay = (d: Date) =>
  new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);

const getMaxVisitDateEnd = (now: Date) =>
  new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + MAX_VISIT_DAYS,
    23,
    59,
    59,
    999
  );

const parseLocalDateTime = (dateStr: string, timeStr: string): Date | null => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr) || !/^\d{2}:\d{2}$/.test(timeStr)) {
    return null;
  }
  const [y, m, day] = dateStr.split('-').map(Number);
  const [hh, mm] = timeStr.split(':').map(Number);
  const dt = new Date(y, m - 1, day, hh, mm, 0, 0);
  if (
    dt.getFullYear() !== y ||
    dt.getMonth() !== m - 1 ||
    dt.getDate() !== day ||
    dt.getHours() !== hh ||
    dt.getMinutes() !== mm
  ) {
    return null;
  }
  return dt;
};

const isSlotAllowedForDate = (dateStr: string, timeStr: string, now: Date) => {
  if (!VALID_SLOT_SET.has(timeStr)) return false;
  const dt = parseLocalDateTime(dateStr, timeStr);
  if (!dt) return false;

  const minTime = new Date(now.getTime() + MIN_LEAD_MINUTES * 60 * 1000);
  const maxTime = getMaxVisitDateEnd(now);
  return dt >= minTime && dt <= maxTime;
};

const getAvailableSlotsForDate = (dateStr: string, now: Date) =>
  BUSINESS_TIME_SLOTS.filter((slot) => isSlotAllowedForDate(dateStr, slot, now));

const normalizePhone = (raw: string) => {
  const cleaned = raw.replace(/[\s.-]/g, '');
  if (cleaned.startsWith('+84')) return `0${cleaned.slice(3)}`;
  return cleaned;
};

type FieldName =
  | 'hoTenKhach'
  | 'sdt'
  | 'email'
  | 'confirmEmail'
  | 'ngayHenXem'
  | 'ghiChu';
type FieldErrors = Partial<Record<FieldName, string>>;

export default function DatPhongPage() {
  const params = useParams();
  const router = useRouter();
  const maPhong = Number(params.maPhong);

  const [loadingRoom, setLoadingRoom] = useState(true);
  const [roomError, setRoomError] = useState<string | null>(null);
  const [room, setRoom] = useState<PhongDatCocInfo | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [now, setNow] = useState<Date | null>(null);

  const [hoTenKhach, setHoTenKhach] = useState('');
  const [sdt, setSdt] = useState('');
  const [email, setEmail] = useState('');
  const [confirmEmail, setConfirmEmail] = useState('');
  const [pasteBlockedNotice, setPasteBlockedNotice] = useState(false);
  const [ngayHen, setNgayHen] = useState('');
  const [gioHen, setGioHen] = useState('09:00');
  const [ghiChu, setGhiChu] = useState('');

  const [errors, setErrors] = useState<FieldErrors>({});
  const [touched, setTouched] = useState<Partial<Record<FieldName, boolean>>>({});

  const fieldRefs = {
    hoTenKhach: useRef<HTMLInputElement>(null),
    sdt: useRef<HTMLInputElement>(null),
    email: useRef<HTMLInputElement>(null),
    confirmEmail: useRef<HTMLInputElement>(null),
    ngayHenXem: useRef<HTMLInputElement>(null),
    ghiChu: useRef<HTMLTextAreaElement>(null),
  };

  useEffect(() => {
    const current = new Date();
    setNow(current);

    const tomorrow = new Date(current);
    tomorrow.setDate(tomorrow.getDate() + 1);
    setNgayHen(toLocalDateString(tomorrow));
    setGioHen('09:00');

    const timer = setInterval(() => {
      setNow(new Date());
    }, 60 * 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!maPhong || Number.isNaN(maPhong)) {
      setRoomError('Thông tin phòng không hợp lệ.');
      setLoadingRoom(false);
      return;
    }

    setLoadingRoom(true);
    setRoomError(null);
    datPhongService
      .layThongTinPhong(maPhong)
      .then((res) => {
        setRoom(res.data);
      })
      .catch((err: any) => {
        setRoomError(err?.message || 'Không tìm thấy phòng trọ.');
      })
      .finally(() => setLoadingRoom(false));
  }, [maPhong]);

  const fixedDeposit = useMemo(() => {
    if (!room) return 0;
    return room.SoTienCocQuyDinh ?? calculateFixedDeposit(room.Gia);
  }, [room]);

  const emailDomainSuggestion = useMemo(
    () => getEmailDomainSuggestion(email),
    [email]
  );

  const isEmailMatched = useMemo(() => {
    const cleanEmail = email.trim().toLowerCase();
    const cleanConfirm = confirmEmail.trim().toLowerCase();
    return (
      Boolean(cleanEmail) &&
      EMAIL_REGEX.test(cleanEmail) &&
      cleanEmail === cleanConfirm
    );
  }, [email, confirmEmail]);

  const { minVisitDate, maxVisitDate } = useMemo(() => {
    if (!now) return { minVisitDate: '', maxVisitDate: '' };

    const candidates: string[] = [];
    for (let offset = 0; offset <= MAX_VISIT_DAYS; offset++) {
      const d = new Date(now);
      d.setDate(d.getDate() + offset);
      const ds = toLocalDateString(d);
      if (getAvailableSlotsForDate(ds, now).length > 0) {
        candidates.push(ds);
      }
    }

    if (candidates.length === 0) {
      const tomorrow = new Date(now);
      tomorrow.setDate(tomorrow.getDate() + 1);
      const fallback = toLocalDateString(tomorrow);
      return { minVisitDate: fallback, maxVisitDate: fallback };
    }

    return {
      minVisitDate: candidates[0],
      maxVisitDate: candidates[candidates.length - 1],
    };
  }, [now]);

  const availableSlotsForSelectedDate = useMemo(() => {
    if (!now || !ngayHen) return [];
    return getAvailableSlotsForDate(ngayHen, now);
  }, [now, ngayHen]);

  const validateField = (
    field: FieldName,
    overrides?: {
      hoTenKhach?: string;
      sdt?: string;
      email?: string;
      confirmEmail?: string;
      ngayHen?: string;
      gioHen?: string;
      ghiChu?: string;
    }
  ): string | undefined => {
    const valHoTen = overrides?.hoTenKhach ?? hoTenKhach;
    const valSdt = overrides?.sdt ?? sdt;
    const valEmail = overrides?.email ?? email;
    const valConfirmEmail = overrides?.confirmEmail ?? confirmEmail;
    const valNgay = overrides?.ngayHen ?? ngayHen;
    const valGio = overrides?.gioHen ?? gioHen;
    const valGhiChu = overrides?.ghiChu ?? ghiChu;

    switch (field) {
      case 'hoTenKhach': {
        const cleaned = valHoTen.trim().replace(/\s+/g, ' ');
        if (!cleaned) return 'Vui lòng nhập họ và tên.';
        if (cleaned.length < 2) return 'Họ và tên phải có ít nhất 2 ký tự.';
        if (cleaned.length > 100) return 'Họ và tên không được vượt quá 100 ký tự.';
        if (!VIETNAM_NAME_REGEX.test(cleaned)) {
          return 'Họ và tên chỉ được chứa chữ cái và khoảng trắng (không chứa số hay ký tự đặc biệt).';
        }
        if (cleaned.split(' ').length < 2) {
          return 'Vui lòng nhập đầy đủ họ và tên (tối thiểu 2 từ, VD: Nguyễn Văn A).';
        }
        return undefined;
      }

      case 'sdt': {
        const cleaned = valSdt.trim().replace(/[\s.-]/g, '');
        if (!cleaned) return 'Vui lòng nhập số điện thoại liên hệ.';
        if (!VIETNAM_PHONE_REGEX.test(cleaned)) {
          return 'Số điện thoại không hợp lệ (đủ 10 số, đầu số di động VN như 03x, 05x, 07x, 08x, 09x).';
        }
        return undefined;
      }

      case 'email': {
        const cleaned = valEmail.trim();
        if (!cleaned) return 'Vui lòng nhập Email để nhận biên lai đặt cọc.';
        if (cleaned.length > 150) return 'Email không được vượt quá 150 ký tự.';
        if (/\s/.test(cleaned) || !EMAIL_REGEX.test(cleaned)) {
          return 'Định dạng Email không hợp lệ (VD: nguyenvana@gmail.com).';
        }
        return undefined;
      }

      case 'confirmEmail': {
        const cleanedConfirm = valConfirmEmail.trim().toLowerCase();
        const cleanedEmail = valEmail.trim().toLowerCase();
        if (!cleanedConfirm) {
          return 'Vui lòng nhập lại Email để xác nhận chính xác.';
        }
        if (cleanedConfirm !== cleanedEmail) {
          return 'Email xác nhận không khớp với Email nhận hóa đơn phía trên.';
        }
        return undefined;
      }

      case 'ngayHenXem': {
        if (!valNgay) return 'Vui lòng chọn ngày hẹn xem phòng.';

        const parsedDate = parseLocalDateTime(valNgay, '00:00');
        if (!parsedDate) return 'Ngày hẹn xem phòng không hợp lệ.';

        const currentTime = now ?? new Date();
        const todayStart = getStartOfDay(currentTime);
        const maxDateEnd = getMaxVisitDateEnd(currentTime);

        if (parsedDate < todayStart) {
          return 'Ngày hẹn xem phòng không được nhỏ hơn ngày hôm nay.';
        }
        if (parsedDate > maxDateEnd) {
          return `Ngày hẹn xem phòng tối đa là ${MAX_VISIT_DAYS} ngày kể từ ngày đặt cọc (đến hết ngày ${formatDateVN(
            maxDateEnd
          )}).`;
        }
        if (getAvailableSlotsForDate(valNgay, currentTime).length === 0) {
          return 'Ngày đã chọn không còn khung giờ hành chính khả dụng. Vui lòng chọn ngày khác.';
        }

        if (!valGio) return 'Vui lòng chọn khung giờ hẹn xem phòng.';
        if (!VALID_SLOT_SET.has(valGio)) {
          return 'Chỉ hỗ trợ đặt lịch trong giờ hành chính (08:00–11:30, 13:30–17:30) với phút 00 hoặc 30.';
        }

        const dt = parseLocalDateTime(valNgay, valGio);
        if (!dt) return 'Ngày giờ hẹn xem phòng không hợp lệ.';

        const minTime = new Date(
          currentTime.getTime() + MIN_LEAD_MINUTES * 60 * 1000
        );

        if (dt < minTime) {
          return `Vui lòng chọn thời gian cách hiện tại ít nhất ${MIN_LEAD_MINUTES} phút.`;
        }
        if (dt > maxDateEnd) {
          return `Ngày hẹn xem phòng tối đa là ${MAX_VISIT_DAYS} ngày kể từ ngày đặt cọc (đến hết ngày ${formatDateVN(
            maxDateEnd
          )}).`;
        }
        return undefined;
      }

      case 'ghiChu': {
        if (valGhiChu.trim().length > MAX_NOTE_LENGTH) {
          return `Ghi chú không được vượt quá ${MAX_NOTE_LENGTH} ký tự.`;
        }
        return undefined;
      }
    }
  };

  const handleBlur = (field: FieldName) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
    setErrors((prev) => ({ ...prev, [field]: validateField(field) }));
  };

  const handleApplyEmailSuggestion = (suggestedEmail: string) => {
    setEmail(suggestedEmail);
    setSubmitError(null);
    setTouched((prev) => ({ ...prev, email: true }));
    setErrors((prev) => ({
      ...prev,
      email: validateField('email', { email: suggestedEmail }),
      ...(touched.confirmEmail || confirmEmail
        ? {
            confirmEmail: validateField('confirmEmail', {
              email: suggestedEmail,
              confirmEmail,
            }),
          }
        : {}),
    }));
  };

  const handleDateChange = (newDate: string) => {
    setNgayHen(newDate);
    setSubmitError(null);

    const currentTime = now ?? new Date();
    const validSlots = newDate
      ? getAvailableSlotsForDate(newDate, currentTime)
      : [];

    let nextTime = gioHen;
    if (validSlots.length > 0 && !validSlots.includes(gioHen as any)) {
      nextTime = validSlots[0];
      setGioHen(nextTime);
    } else if (validSlots.length === 0) {
      nextTime = '';
      setGioHen('');
    }

    setTouched((prev) => ({ ...prev, ngayHenXem: true }));
    setErrors((prev) => ({
      ...prev,
      ngayHenXem: validateField('ngayHenXem', {
        ngayHen: newDate,
        gioHen: nextTime,
      }),
    }));
  };

  const handleTimeChange = (newTime: string) => {
    setGioHen(newTime);
    setSubmitError(null);
    setTouched((prev) => ({ ...prev, ngayHenXem: true }));
    setErrors((prev) => ({
      ...prev,
      ngayHenXem: validateField('ngayHenXem', { gioHen: newTime }),
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!room) return;
    setSubmitError(null);

    if (fixedDeposit <= 0) {
      setSubmitError('Phòng hiện chưa có giá thuê hợp lệ để tính tiền cọc 15%.');
      return;
    }

    const fieldsOrder: FieldName[] = [
      'hoTenKhach',
      'sdt',
      'email',
      'confirmEmail',
      'ngayHenXem',
      'ghiChu',
    ];

    const nextErrors: FieldErrors = {};
    const allTouched: Partial<Record<FieldName, boolean>> = {};

    for (const f of fieldsOrder) {
      allTouched[f] = true;
      const err = validateField(f);
      if (err) nextErrors[f] = err;
    }

    setTouched(allTouched);
    setErrors(nextErrors);

    const firstInvalidField = fieldsOrder.find((f) => Boolean(nextErrors[f]));
    if (firstInvalidField) {
      const targetEl = fieldRefs[firstInvalidField].current;
      targetEl?.focus();
      targetEl?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    const normalizedName = hoTenKhach.trim().replace(/\s+/g, ' ');
    const normalizedSdt = normalizePhone(sdt.trim());
    const normalizedEmail = email.trim().toLowerCase();
    const ngayHenXem = `${ngayHen}T${gioHen}`;

    try {
      setSubmitting(true);
      const res = await datPhongService.taoYeuCau({
        MaPhong: room.MaPhong,
        HoTenKhach: normalizedName,
        SDT: normalizedSdt,
        Email: normalizedEmail,
        NgayHenXem: ngayHenXem,
        SoTienCoc: fixedDeposit,
        GhiChu: ghiChu.trim() || undefined,
      });

      if (res.data) {
        try {
          localStorage.setItem(
            `payos_qr_${res.data.maTraCuu}`,
            JSON.stringify({
              qrResult: res.data,
              room: {
                MaPhong: room.MaPhong,
                TenPhong: room.TenPhong,
                TenKhu: room.TenKhu,
                DiaChi: room.DiaChi,
                DienTich: room.DienTich,
                Gia: room.Gia,
              },
            })
          );
        } catch {
          // Bỏ qua nếu trình duyệt chặn storage
        }

        const paymentUrl = `/datPhong/hoaDon?maTraCuu=${encodeURIComponent(
          res.data.maTraCuu
        )}&token=${encodeURIComponent(res.data.tokenTraCuu)}`;

        router.push(paymentUrl);
      }
    } catch (err: any) {
      setSubmitError(
        err?.message || 'Không thể tạo mã thanh toán. Vui lòng thử lại.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const isRoomEmpty = room
    ? typeof room.CoTheDatCoc === 'boolean'
      ? room.CoTheDatCoc
      : String(room.TrangThai || '').trim() === 'Trong'
    : false;

  const unavailableLabel =
    room?.DangDuocGiuCoc ||
    room?.DangChoLapHopDong ||
    room?.TrangThai === 'DaDatCoc'
      ? 'Đang được giữ chỗ'
      : room?.TrangThai === 'DangThue'
        ? 'Đang cho thuê'
        : room?.TrangThai === 'BaoTri'
          ? 'Đang bảo trì'
          : 'Không còn trống';

  const getInputClass = (hasError: boolean, extra = '') =>
    `w-full rounded-xl border px-3.5 py-2.5 text-sm transition focus:outline-none ${
      hasError
        ? 'border-rose-400 bg-rose-50/50 focus:border-rose-500 focus:bg-white ring-2 ring-rose-100'
        : 'border-slate-200 bg-slate-50 focus:border-teal-500 focus:bg-white'
    } ${extra}`;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <HomeHeader />

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 py-6 sm:py-10 space-y-5">
        <div className="flex items-center justify-between gap-2">
          <Link
            href="/"
            className="text-xs font-bold text-slate-600 hover:text-teal-700 no-underline"
          >
            ← Quay lại danh sách phòng trống
          </Link>
        </div>

        {loadingRoom ? (
          <div className="rounded-3xl border border-slate-200 bg-white p-12 text-center text-sm font-semibold text-slate-500">
            Đang tải thông tin phòng...
          </div>
        ) : roomError || !room ? (
          <div className="rounded-3xl border border-rose-200 bg-rose-50 p-8 text-center space-y-3">
            <h1 className="text-base font-bold text-rose-800">
              {roomError || 'Không tìm thấy phòng trọ.'}
            </h1>
            <Link
              href="/"
              className="inline-block rounded-xl bg-[#00FFCC] hover:bg-[#00e6b8] border border-teal-300 px-5 py-2.5 text-xs font-bold text-slate-900 no-underline"
            >
              Về trang chủ
            </Link>
          </div>
        ) : !isRoomEmpty ? (
          <div className="rounded-3xl border border-amber-200 bg-amber-50 p-8 text-center space-y-2.5">
            <span className="inline-block rounded-full bg-amber-200 px-3 py-1 text-xs font-bold text-amber-900">
              {unavailableLabel}
            </span>
            <h1 className="text-lg font-extrabold text-slate-900">
              Phòng {room.TenPhong} ({room.TenKhu}) hiện không còn trống
            </h1>
            <p className="text-xs text-slate-600">
              Phòng này đã có khách đặt cọc giữ chỗ hoặc đang được thuê. Vui lòng chọn phòng trống khác.
            </p>
            <Link
              href="/"
              className="inline-block rounded-xl bg-[#00FFCC] hover:bg-[#00e6b8] border border-teal-300 px-5 py-2.5 text-xs font-bold text-slate-900 no-underline"
            >
              Xem các phòng đang trống khác
            </Link>
          </div>
        ) : (
          <div className="rounded-3xl border border-slate-200 bg-white shadow-sm overflow-hidden">
            <div className="bg-[#00FFCC] border-b border-teal-300 px-6 py-5 text-slate-900">
              <span className="inline-block rounded-full bg-white/70 border border-teal-300 px-3 py-0.5 text-[11px] font-bold text-slate-900">
                {room.TenKhu}
              </span>
              <h1 className="mt-1.5 text-xl sm:text-2xl font-bold">
                Đặt Cọc Giữ Phòng {room.TenPhong}
              </h1>
              <p className="text-xs text-slate-800 mt-1">
                {room.DiaChi} • Diện tích {room.DienTich} m² • Giá thuê{' '}
                <b>{formatVND(room.Gia)}/tháng</b>
              </p>
            </div>

            <div className="p-6 sm:p-8">
              <form onSubmit={handleSubmit} noValidate className="space-y-4">
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600 leading-relaxed">
                  Mức đặt cọc giữ chỗ được quy định cố định bằng <b>15% giá thuê phòng</b>.
                  Phòng chỉ được khóa giữ chỗ sau khi PayOS xác nhận nhận đủ đúng số tiền cọc
                  (mã QR có hiệu lực trong <b>15 phút</b>). Bạn có thể chọn ngày hẹn xem phòng
                  trong vòng <b>tối đa {MAX_VISIT_DAYS} ngày</b> kể từ ngày đặt cọc; khi đến xem
                  đúng hẹn trong khung giờ hành chính, quản lý sẽ <b>hoàn lại 100% tiền cọc</b> dù
                  chốt thuê hay không.
                </div>

                {submitError && (
                  <div
                    role="alert"
                    className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700"
                  >
                    {submitError}
                  </div>
                )}

                {/* Họ tên & Số điện thoại */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="hoTenKhach"
                      className="block text-xs font-bold text-slate-700 mb-1"
                    >
                      Họ và tên <span className="text-rose-500">*</span>
                    </label>
                    <input
                      ref={fieldRefs.hoTenKhach}
                      id="hoTenKhach"
                      type="text"
                      maxLength={100}
                      autoComplete="name"
                      placeholder="Nguyễn Văn A"
                      value={hoTenKhach}
                      aria-invalid={Boolean(
                        touched.hoTenKhach && errors.hoTenKhach
                      )}
                      onChange={(e) => {
                        const val = e.target.value;
                        setHoTenKhach(val);
                        setSubmitError(null);
                        if (touched.hoTenKhach) {
                          setErrors((prev) => ({
                            ...prev,
                            hoTenKhach: validateField('hoTenKhach', {
                              hoTenKhach: val,
                            }),
                          }));
                        }
                      }}
                      onBlur={() => handleBlur('hoTenKhach')}
                      className={getInputClass(
                        Boolean(touched.hoTenKhach && errors.hoTenKhach)
                      )}
                    />
                    {touched.hoTenKhach && errors.hoTenKhach && (
                      <p className="mt-1 text-xs font-medium text-rose-600">
                        {errors.hoTenKhach}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="sdt"
                      className="block text-xs font-bold text-slate-700 mb-1"
                    >
                      Số điện thoại <span className="text-rose-500">*</span>
                    </label>
                    <input
                      ref={fieldRefs.sdt}
                      id="sdt"
                      type="tel"
                      inputMode="tel"
                      maxLength={15}
                      autoComplete="tel"
                      placeholder="0901234567"
                      value={sdt}
                      aria-invalid={Boolean(touched.sdt && errors.sdt)}
                      onChange={(e) => {
                        const val = e.target.value.replace(/[^\d+\s]/g, '');
                        setSdt(val);
                        setSubmitError(null);
                        if (touched.sdt) {
                          setErrors((prev) => ({
                            ...prev,
                            sdt: validateField('sdt', { sdt: val }),
                          }));
                        }
                      }}
                      onBlur={() => handleBlur('sdt')}
                      className={getInputClass(Boolean(touched.sdt && errors.sdt))}
                    />
                    {touched.sdt && errors.sdt && (
                      <p className="mt-1 text-xs font-medium text-rose-600">
                        {errors.sdt}
                      </p>
                    )}
                  </div>
                </div>

                {/* Khối cảnh báo tầm quan trọng của Email + 2 ô nhập & xác nhận Email */}
                <div className="rounded-2xl border border-amber-300 bg-amber-50/60 p-4 space-y-3">
                  <div
                    role="note"
                    className="flex items-start gap-2.5 text-xs text-amber-950 leading-relaxed"
                  >
                    <span className="shrink-0 mt-0.5 inline-flex h-5 w-5 items-center justify-center rounded-full bg-amber-200 text-amber-900 font-extrabold text-[11px]">
                      !
                    </span>
                    <p>
                      <b className="text-amber-950">
                        Email rất quan trọng trong quá trình đặt cọc — vui lòng nhập thật chính xác:
                      </b>{' '}
                      Hệ thống sẽ gửi <b>Biên lai đặt cọc điện tử</b>, <b>Mã tra cứu hoàn cọc 100%</b>,
                      thông tin liên hệ Quản lý cơ sở và các thông báo hoàn tiền/hết hạn giữ phòng về địa
                      chỉ Email này. Nhập sai Email có thể khiến bạn không nhận được hóa đơn đối soát.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="email"
                        className="block text-xs font-bold text-slate-700 mb-1"
                      >
                        Email nhận hóa đơn <span className="text-rose-500">*</span>
                      </label>
                      <input
                        ref={fieldRefs.email}
                        id="email"
                        type="email"
                        maxLength={150}
                        autoComplete="email"
                        spellCheck={false}
                        placeholder="ban@gmail.com"
                        value={email}
                        aria-invalid={Boolean(touched.email && errors.email)}
                        onChange={(e) => {
                          const val = e.target.value;
                          setEmail(val);
                          setSubmitError(null);
                          if (touched.email) {
                            setErrors((prev) => ({
                              ...prev,
                              email: validateField('email', { email: val }),
                            }));
                          }
                          if (touched.confirmEmail || confirmEmail) {
                            setErrors((prev) => ({
                              ...prev,
                              confirmEmail: validateField('confirmEmail', {
                                email: val,
                                confirmEmail,
                              }),
                            }));
                          }
                        }}
                        onBlur={() => handleBlur('email')}
                        className={getInputClass(
                          Boolean(touched.email && errors.email),
                          'bg-white'
                        )}
                      />

                      {touched.email && errors.email && (
                        <p className="mt-1 text-xs font-medium text-rose-600">
                          {errors.email}
                        </p>
                      )}

                      {/* Cảnh báo gõ nhầm tên miền Email */}
                      {emailDomainSuggestion && (
                        <div
                          role="alert"
                          className="mt-2 rounded-xl border border-amber-400 bg-white px-3 py-2 text-xs text-amber-950 shadow-2xs space-y-1.5"
                        >
                          <p className="leading-snug">
                            Có vẻ bạn gõ nhầm tên miền{' '}
                            <b className="text-rose-600">
                              @{emailDomainSuggestion.typedDomain}
                            </b>
                            . Ý bạn là{' '}
                            <b className="text-teal-700 break-all">
                              {emailDomainSuggestion.suggestedEmail}
                            </b>
                            ?
                          </p>
                          <button
                            type="button"
                            onClick={() =>
                              handleApplyEmailSuggestion(
                                emailDomainSuggestion.suggestedEmail
                              )
                            }
                            className="inline-flex items-center rounded-lg bg-[#00FFCC] hover:bg-[#00e6b8] border border-teal-300 px-2.5 py-1 text-[11px] font-bold text-slate-900 cursor-pointer transition"
                          >
                            Sửa thành {emailDomainSuggestion.suggestedEmail}
                          </button>
                        </div>
                      )}
                    </div>

                    <div>
                      <label
                        htmlFor="confirmEmail"
                        className="block text-xs font-bold text-slate-700 mb-1"
                      >
                        Xác nhận lại Email <span className="text-rose-500">*</span>
                      </label>
                      <input
                        ref={fieldRefs.confirmEmail}
                        id="confirmEmail"
                        type="email"
                        maxLength={150}
                        autoComplete="off"
                        spellCheck={false}
                        placeholder="Nhập lại đúng địa chỉ Email bên trái"
                        value={confirmEmail}
                        aria-invalid={Boolean(
                          touched.confirmEmail && errors.confirmEmail
                        )}
                        onPaste={(e) => {
                          e.preventDefault();
                          setPasteBlockedNotice(true);
                        }}
                        onChange={(e) => {
                          const val = e.target.value;
                          setConfirmEmail(val);
                          setPasteBlockedNotice(false);
                          setSubmitError(null);
                          if (touched.confirmEmail || val.length > 0) {
                            setTouched((prev) => ({
                              ...prev,
                              confirmEmail: true,
                            }));
                            setErrors((prev) => ({
                              ...prev,
                              confirmEmail: validateField('confirmEmail', {
                                confirmEmail: val,
                              }),
                            }));
                          }
                        }}
                        onBlur={() => handleBlur('confirmEmail')}
                        className={getInputClass(
                          Boolean(touched.confirmEmail && errors.confirmEmail),
                          'bg-white'
                        )}
                      />

                      {touched.confirmEmail && errors.confirmEmail ? (
                        <p className="mt-1 text-xs font-medium text-rose-600">
                          {errors.confirmEmail}
                        </p>
                      ) : pasteBlockedNotice ? (
                        <p className="mt-1 text-[11px] font-semibold text-amber-800">
                          Vui lòng tự gõ lại địa chỉ Email (không sao chép/dán) để tránh sai chính tả.
                        </p>
                      ) : isEmailMatched ? (
                        <p className="mt-1 text-[11px] font-bold text-emerald-700">
                          ✓ Địa chỉ Email xác nhận đã khớp.
                        </p>
                      ) : (
                        <p className="mt-1 text-[11px] text-slate-500">
                          Tự gõ lại Email một lần nữa để đảm bảo nhận đúng hóa đơn.
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                {/* Ngày & giờ hẹn xem phòng */}
                <div>
                  <label
                    htmlFor="ngayHen"
                    className="block text-xs font-bold text-slate-700 mb-1"
                  >
                    Ngày &amp; giờ hẹn xem phòng{' '}
                    <span className="text-rose-500">*</span>
                  </label>
                  <div className="grid grid-cols-12 gap-2">
                    <input
                      ref={fieldRefs.ngayHenXem}
                      id="ngayHen"
                      type="date"
                      min={minVisitDate}
                      max={maxVisitDate}
                      value={ngayHen}
                      aria-invalid={Boolean(
                        touched.ngayHenXem && errors.ngayHenXem
                      )}
                      onChange={(e) => handleDateChange(e.target.value)}
                      onBlur={() => handleBlur('ngayHenXem')}
                      className={`col-span-7 sm:col-span-6 ${getInputClass(
                        Boolean(touched.ngayHenXem && errors.ngayHenXem)
                      )}`}
                    />

                    <select
                      id="gioHen"
                      aria-label="Giờ hẹn xem phòng"
                      value={gioHen}
                      disabled={availableSlotsForSelectedDate.length === 0}
                      aria-invalid={Boolean(
                        touched.ngayHenXem && errors.ngayHenXem
                      )}
                      onChange={(e) => handleTimeChange(e.target.value)}
                      onBlur={() => handleBlur('ngayHenXem')}
                      className={`col-span-5 sm:col-span-6 font-semibold ${getInputClass(
                        Boolean(touched.ngayHenXem && errors.ngayHenXem),
                        'px-2.5 cursor-pointer disabled:opacity-60'
                      )}`}
                    >
                      {availableSlotsForSelectedDate.length === 0 ? (
                        <option value="">Không khả dụng</option>
                      ) : (
                        <>
                          <optgroup label="Buổi sáng (08:00 - 11:30)">
                            {MORNING_SLOTS.map((slot) => {
                              const allowed =
                                availableSlotsForSelectedDate.includes(slot);
                              return (
                                <option
                                  key={slot}
                                  value={slot}
                                  disabled={!allowed}
                                >
                                  {slot} {!allowed ? '(Đã qua)' : ''}
                                </option>
                              );
                            })}
                          </optgroup>
                          <optgroup label="Buổi chiều (13:30 - 17:30)">
                            {AFTERNOON_SLOTS.map((slot) => {
                              const allowed =
                                availableSlotsForSelectedDate.includes(slot);
                              return (
                                <option
                                  key={slot}
                                  value={slot}
                                  disabled={!allowed}
                                >
                                  {slot} {!allowed ? '(Đã qua)' : ''}
                                </option>
                              );
                            })}
                          </optgroup>
                        </>
                      )}
                    </select>
                  </div>
                  {touched.ngayHenXem && errors.ngayHenXem ? (
                    <p className="mt-1 text-xs font-medium text-rose-600">
                      {errors.ngayHenXem}
                    </p>
                  ) : (
                    <p className="mt-1 text-[11px] text-slate-500">
                      Giờ hành chính: 08:00–11:30 &amp; 13:30–17:30 (phút 00 hoặc 30, tối đa {MAX_VISIT_DAYS} ngày kể từ hôm nay).
                    </p>
                  )}
                </div>

                {/* Số tiền đặt cọc cố định 15% */}
                <div className="rounded-2xl border border-teal-200 bg-teal-50/70 p-4 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold text-slate-700">
                        Số tiền đặt cọc giữ chỗ (cố định 15% giá thuê phòng)
                      </p>
                      <p className="text-[11px] text-slate-600 mt-0.5">
                        15% × {formatVND(room.Gia)} ={' '}
                        <span className="font-bold text-teal-800">
                          {formatVND(fixedDeposit)}
                        </span>
                      </p>
                    </div>
                    <div className="rounded-xl bg-white border border-teal-300 px-4 py-2 text-right">
                      <span className="block text-[10px] font-bold uppercase tracking-wide text-teal-700">
                        Cần thanh toán
                      </span>
                      <span className="text-lg font-extrabold text-teal-800">
                        {formatVND(fixedDeposit)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Lưu ý chuyển khoản & hướng dẫn tải hóa đơn sau khi chuyển khoản */}
                <div
                  role="note"
                  className="rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3.5 text-xs text-amber-900 leading-relaxed space-y-2"
                >
                  <div>
                    <p className="font-bold text-amber-950">
                      Lưu ý quan trọng khi chuyển khoản VietQR:
                    </p>
                    <ul className="list-disc pl-4 mt-1 space-y-0.5">
                      <li>
                        Vui lòng giữ nguyên <b>đúng số tiền {formatVND(fixedDeposit)}</b> và{' '}
                        <b>đúng nội dung chuyển khoản</b> trên mã QR, không tự ý sửa đổi trên ứng dụng ngân hàng.
                      </li>
                      <li>
                        Nếu chuyển <b>thiếu tiền</b>, hệ thống sẽ tự động cảnh báo và{' '}
                        <b>chưa khóa giữ phòng</b> cho đến khi nhận đủ số tiền quy định.
                      </li>
                      <li>
                        Nếu chuyển <b>thừa tiền</b>, hệ thống sẽ ghi nhận cảnh báo để quản lý đối soát và hoàn lại phần chênh lệch cho bạn.
                      </li>
                    </ul>
                  </div>

                  <div className="border-t border-amber-200 pt-2">
                    <p className="font-bold text-amber-950">
                      Hướng dẫn tải &amp; lưu hóa đơn sau khi đã chuyển khoản:
                    </p>
                    <ol className="list-decimal pl-4 mt-1 space-y-0.5">
                      <li>
                        Sau khi chuyển khoản thành công trên ứng dụng ngân hàng, <b>vui lòng giữ nguyên trình duyệt khoảng 3–5 giây</b> để hệ thống tự động xác nhận và chuyển sang trang <b>Biên Lai Đặt Cọc</b>.
                      </li>
                      <li>
                        Trên trang biên lai, bấm nút <b>&ldquo;⬇ Tải hóa đơn về máy&rdquo;</b> (hoặc <b>&ldquo;In / Lưu PDF&rdquo;</b> / chụp ảnh màn hình) để lưu lại Mã tra cứu ngay lập tức.
                      </li>
                      <li>
                        Biên lai cũng được gửi song song về Email bạn đã đăng ký (kiểm tra thêm mục <b>Spam / Thư rác</b> nếu chưa thấy trong Hộp thư đến).
                      </li>
                    </ol>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label
                      htmlFor="ghiChu"
                      className="block text-xs font-bold text-slate-700"
                    >
                      Ghi chú thêm (tùy chọn)
                    </label>
                    <span
                      className={`text-[11px] font-medium ${
                        ghiChu.length > MAX_NOTE_LENGTH
                          ? 'text-rose-600 font-bold'
                          : 'text-slate-400'
                      }`}
                    >
                      {ghiChu.length}/{MAX_NOTE_LENGTH}
                    </span>
                  </div>
                  <textarea
                    ref={fieldRefs.ghiChu}
                    id="ghiChu"
                    rows={2}
                    maxLength={MAX_NOTE_LENGTH + 20}
                    value={ghiChu}
                    aria-invalid={Boolean(touched.ghiChu && errors.ghiChu)}
                    onChange={(e) => {
                      const val = e.target.value;
                      setGhiChu(val);
                      if (touched.ghiChu || val.length > MAX_NOTE_LENGTH) {
                        setTouched((prev) => ({ ...prev, ghiChu: true }));
                        setErrors((prev) => ({
                          ...prev,
                          ghiChu: validateField('ghiChu', { ghiChu: val }),
                        }));
                      }
                    }}
                    onBlur={() => handleBlur('ghiChu')}
                    placeholder="VD: Chiều tan làm ghé xem phòng cùng bạn..."
                    className={getInputClass(
                      Boolean(touched.ghiChu && errors.ghiChu),
                      'py-2'
                    )}
                  />
                  {touched.ghiChu && errors.ghiChu && (
                    <p className="mt-1 text-xs font-medium text-rose-600">
                      {errors.ghiChu}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-end gap-3 pt-2">
                  <Link
                    href="/"
                    className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 no-underline"
                  >
                    Hủy
                  </Link>
                  <button
                    type="submit"
                    disabled={submitting || fixedDeposit <= 0}
                    className="rounded-xl bg-[#00FFCC] hover:bg-[#00e6b8] border border-teal-300 px-6 py-2.5 text-xs font-bold text-slate-900 shadow-xs disabled:opacity-60 cursor-pointer"
                  >
                    {submitting
                      ? 'Đang tạo mã VietQR...'
                      : `Tạo mã QR Đặt Cọc (${formatVND(fixedDeposit)})`}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </main>

      <AppFooter />
    </div>
  );
}