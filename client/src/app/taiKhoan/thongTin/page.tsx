// client/src/app/taiKhoan/thongTin/page.tsx
'use client';

import { useEffect, useState, FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import ProtectedRoute from '@/components/common/ProtectedRoute';
import QuanLyHeader from '@/components/layout/QuanLyHeader';
import NguoiThueHeader from '@/components/layout/NguoiThueHeader';
import { useAlertModal } from '@/components/common/AlertModalProvider';
import { AuthService, clearClientAuthToken } from '@/services/auth.service';
import { UserProfile } from '@/types/auth.type';
import { clearRememberedCredentials } from '@/utils/rememberMe.util';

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
    return 'Ngày tháng năm sinh không hợp lệ!';
  }
  if (str > todayStr) {
    return `Ngày sinh không được lớn hơn ngày hiện tại (${formatDateVN(
      todayStr
    )})!`;
  }
  if (str < minBirthDate) {
    return `Ngày sinh không hợp lệ (không được nhỏ hơn ${formatDateVN(
      minBirthDate
    )}, tối đa ${MAX_AGE_YEARS} tuổi)!`;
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
    return 'Ngày cấp CCCD không hợp lệ!';
  }
  if (str > todayStr) {
    return `Ngày cấp CCCD không được lớn hơn ngày hiện tại (${formatDateVN(
      todayStr
    )})!`;
  }
  const cleanBirth = birthDateVal.trim();
  if (cleanBirth && isValidDateYMD(cleanBirth) && str < cleanBirth) {
    return 'Ngày cấp CCCD không được nhỏ hơn ngày sinh!';
  }
  return null;
};

function ThongTinCaNhanContent({ user }: { user: UserProfile }) {
  const router = useRouter();
  const { showSuccess, showError, showConfirm } = useAlertModal();

  const [loading, setLoading] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [loggingOutAll, setLoggingOutAll] = useState<boolean>(false);

  const [tenTK, setTenTK] = useState<string>(user.TenTK || '');
  const [quyen, setQuyen] = useState<string>(user.Quyen || '');
  const [hoTen, setHoTen] = useState<string>(user.HoTen || '');
  const [gioiTinh, setGioiTinh] = useState<string>(user.GioiTinh || 'Nam');
  const [namSinh, setNamSinh] = useState<string>(
    toDateInputValue(user.NamSinh)
  );
  const [cccd, setCccd] = useState<string>(user.CCCD || '');
  const [ngayCap, setNgayCap] = useState<string>(
    toDateInputValue(user.NgayCap)
  );
  const [noiCap, setNoiCap] = useState<string>(user.NoiCap || '');
  const [sdt, setSdt] = useState<string>(user.SDT || '');
  const [email, setEmail] = useState<string>(user.Email || '');
  const [ngheNghiep, setNgheNghiep] = useState<string>(user.NgheNghiep || '');
  const [diaChi, setDiaChi] = useState<string>(user.DiaChi || '');

  const todayStr = getLocalTodayYMD();
  const minBirthDate = addYearsYMD(todayStr, -MAX_AGE_YEARS);
  const minNgayCap = namSinh && isValidDateYMD(namSinh) ? namSinh : undefined;

  useEffect(() => {
    const fetchProfile = async () => {
      try {
        setLoading(true);
        const result = await AuthService.getProfile();
        const u = result.data?.user;
        if (u) {
          setTenTK(u.TenTK || user.TenTK || '');
          setQuyen(u.Quyen || user.Quyen || '');
          setHoTen(u.HoTen || user.HoTen || '');
          setGioiTinh(u.GioiTinh || 'Nam');
          setNamSinh(toDateInputValue(u.NamSinh));
          setCccd(u.CCCD || '');
          setNgayCap(toDateInputValue(u.NgayCap));
          setNoiCap(u.NoiCap || '');
          setSdt(u.SDT || '');
          setEmail(u.Email || '');
          setNgheNghiep(u.NgheNghiep || '');
          setDiaChi(u.DiaChi || '');
        }
      } catch {
        // Giữ thông tin cơ bản từ phiên đăng nhập nếu chưa tải được chi tiết
      } finally {
        setLoading(false);
      }
    };

    fetchProfile();
  }, [user]);

  const formatRoleLabel = (role: string) => {
    if (role === 'ChuTro') return 'Chủ trọ';
    if (role === 'QuanLy') return 'Quản lý cơ sở';
    return 'Khách thuê';
  };

  const handleLogoutAllDevices = () => {
    showConfirm(
      'Tất cả phiên đăng nhập trên điện thoại và máy tính khác sẽ bị thu hồi ngay lập tức. Bạn có chắc chắn muốn tiếp tục không?',
      'Đăng xuất khỏi mọi thiết bị',
      async () => {
        try {
          setLoggingOutAll(true);
          await AuthService.logoutAll();
          clearRememberedCredentials();
          clearClientAuthToken();
          showSuccess(
            'Đã đăng xuất khỏi tất cả thiết bị thành công! Vui lòng đăng nhập lại.',
            'Hoàn tất',
            2,
            () => {
              router.replace('/auth');
            }
          );
        } catch (err: unknown) {
          showError(
            err instanceof Error
              ? err.message
              : 'Không thể đăng xuất khỏi các thiết bị lúc này.'
          );
        } finally {
          setLoggingOutAll(false);
        }
      },
      'Xác nhận đăng xuất',
      'Hủy'
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleanHoTen = hoTen.trim();
    const cleanSdt = sdt.trim();
    const cleanCccd = cccd.trim();
    const cleanEmail = email.trim();
    const cleanNamSinh = namSinh.trim();
    const cleanNgayCap = ngayCap.trim();

    if (!cleanHoTen) {
      showError('Vui lòng nhập họ và tên đầy đủ!');
      return;
    }
    if (!cleanSdt || !/^0(3|5|7|8|9)\d{8}$/.test(cleanSdt)) {
      showError(
        'Số điện thoại không hợp lệ (phải gồm 10 chữ số chuẩn nhà mạng Việt Nam)!'
      );
      return;
    }
    if (cleanCccd && !/^\d{12}$/.test(cleanCccd)) {
      showError('Số CCCD / Định danh phải bao gồm đúng 12 chữ số!');
      return;
    }
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      showError('Địa chỉ Email cá nhân không đúng định dạng!');
      return;
    }

    const birthErr = validateBirthDate(cleanNamSinh, minBirthDate, todayStr);
    if (birthErr) {
      showError(birthErr);
      return;
    }

    const ngayCapErr = validateNgayCapCCCD(cleanNgayCap, cleanNamSinh, todayStr);
    if (ngayCapErr) {
      showError(ngayCapErr);
      return;
    }

    try {
      setSubmitting(true);
      await AuthService.updateProfile({
        HoTen: cleanHoTen,
        GioiTinh: gioiTinh,
        NamSinh: cleanNamSinh || null,
        CCCD: cleanCccd || null,
        NgayCap: cleanNgayCap || null,
        NoiCap: noiCap.trim() || null,
        SDT: cleanSdt,
        Email: cleanEmail || null,
        NgheNghiep: ngheNghiep.trim() || null,
        DiaChi: diaChi.trim() || null,
      });

      showSuccess('Cập nhật hồ sơ thông tin cá nhân thành công!');
    } catch (err: unknown) {
      showError(
        err instanceof Error
          ? err.message
          : 'Không thể cập nhật thông tin cá nhân lúc này.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="mb-6 space-y-3">
        <button
          type="button"
          onClick={() => router.back()}
          className="text-xs font-bold text-slate-600 hover:text-slate-900 cursor-pointer"
        >
          ← Quay lại trang trước
        </button>

        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <Link
            href="/taiKhoan/thongTin"
            className="px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap bg-[#00FFCC] text-slate-900 border border-teal-300 no-underline"
          >
            Thông tin cá nhân
          </Link>
          <Link
            href="/taiKhoan/doiMatKhau"
            className="px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap bg-slate-100 text-slate-600 hover:bg-slate-200 no-underline"
          >
            Đổi mật khẩu
          </Link>
          <Link
            href="/taiKhoan/quenMatKhau"
            className="px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap bg-slate-100 text-slate-600 hover:bg-slate-200 no-underline"
          >
            Quên mật khẩu
          </Link>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            Hồ Sơ Thông Tin Cá Nhân
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Thông tin định danh dùng để liên hệ, lập hợp đồng thuê phòng và khai báo tạm trú
          </p>
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        noValidate
        autoComplete="off"
        className="bg-white rounded-3xl border border-slate-200/80 shadow-xs p-5 sm:p-8 space-y-6"
      >
        {/* Khối thông tin tài khoản (Khóa chỉnh sửa) */}
        <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 border border-slate-200/80 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1.5">
              Tên tài khoản đăng nhập (Cố định)
            </label>
            <input
              type="text"
              value={tenTK}
              disabled
              readOnly
              className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-100 text-slate-700 font-bold text-sm cursor-not-allowed"
            />
            <p className="text-[11px] text-slate-500 mt-1">
              Tên đăng nhập hệ thống được cấp tự động và không thể chỉnh sửa.
            </p>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1.5">
              Phân quyền hệ thống
            </label>
            <div className="h-[42px] flex items-center">
              <span className="inline-flex items-center px-4 py-2 rounded-full bg-[#00FFCC]/30 border border-teal-300 text-slate-900 font-bold text-xs">
                {formatRoleLabel(quyen)}
              </span>
            </div>
          </div>
        </div>

        {/* Khối thông tin định danh & liên hệ */}
        <div className="space-y-4">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800 border-b border-slate-100 pb-2.5">
            Thông tin định danh & Liên hệ
          </h2>

          {loading ? (
            <div className="py-8 text-center text-sm text-slate-500">
              Đang tải thông tin cá nhân...
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="sm:col-span-2 lg:col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Họ và tên đầy đủ <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={hoTen}
                  onChange={(e) => setHoTen(e.target.value)}
                  placeholder="Nhập họ và tên đầy đủ"
                  className="w-full min-w-0 px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-900 bg-white focus:outline-none focus:border-teal-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Giới tính
                </label>
                <select
                  value={gioiTinh}
                  onChange={(e) => setGioiTinh(e.target.value)}
                  className="w-full min-w-0 px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-900 bg-white focus:outline-none focus:border-teal-500"
                >
                  <option value="Nam">Nam</option>
                  <option value="Nữ">Nữ</option>
                  <option value="Khác">Khác</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Ngày sinh
                </label>
                <input
                  type="date"
                  min={minBirthDate}
                  max={todayStr}
                  value={namSinh}
                  onChange={(e) => setNamSinh(e.target.value)}
                  className="w-full min-w-0 px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-900 bg-white focus:outline-none focus:border-teal-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Số điện thoại <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={sdt}
                  onChange={(e) => setSdt(e.target.value)}
                  placeholder="VD: 0931493785"
                  className="w-full min-w-0 px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-900 bg-white focus:outline-none focus:border-teal-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Số CCCD / Định danh
                </label>
                <input
                  type="text"
                  value={cccd}
                  onChange={(e) => setCccd(e.target.value)}
                  placeholder="Nhập 12 số CCCD / ĐDCN"
                  className="w-full min-w-0 px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-900 bg-white focus:outline-none focus:border-teal-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Ngày cấp CCCD
                </label>
                <input
                  type="date"
                  min={minNgayCap}
                  max={todayStr}
                  value={ngayCap}
                  onChange={(e) => setNgayCap(e.target.value)}
                  className="w-full min-w-0 px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-900 bg-white focus:outline-none focus:border-teal-500"
                />
              </div>

              <div className="sm:col-span-2 lg:col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Nơi cấp CCCD
                </label>
                <input
                  type="text"
                  value={noiCap}
                  onChange={(e) => setNoiCap(e.target.value)}
                  placeholder="VD: Cục Cảnh sát QLHC về TTXH (có thể để trống)"
                  className="w-full min-w-0 px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-900 bg-white focus:outline-none focus:border-teal-500"
                />
              </div>

              <div className="sm:col-span-2 lg:col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Địa chỉ Email cá nhân (Nhận OTP & thông báo)
                </label>
                <input
                  type="email"
                  name="profile-personal-email"
                  autoComplete="off"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="example@gmail.com"
                  className="w-full min-w-0 px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-900 bg-white focus:outline-none focus:border-teal-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Nghề nghiệp hiện tại
                </label>
                <input
                  type="text"
                  value={ngheNghiep}
                  onChange={(e) => setNgheNghiep(e.target.value)}
                  placeholder="VD: Sinh viên, Học sinh, Nhân viên..."
                  className="w-full min-w-0 px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-900 bg-white focus:outline-none focus:border-teal-500"
                />
              </div>

              <div className="sm:col-span-2 lg:col-span-3">
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Địa chỉ thường trú / Quê quán
                </label>
                <input
                  type="text"
                  value={diaChi}
                  onChange={(e) => setDiaChi(e.target.value)}
                  placeholder="Nhập địa chỉ thường trú đầy đủ trên CCCD"
                  className="w-full min-w-0 px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-900 bg-white focus:outline-none focus:border-teal-500"
                />
              </div>
            </div>
          )}
        </div>

        <div className="pt-4 border-t border-slate-100 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3">
          <button
            type="button"
            onClick={handleLogoutAllDevices}
            disabled={loggingOutAll || submitting}
            className="px-5 py-3 rounded-full border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs transition cursor-pointer disabled:opacity-50"
          >
            {loggingOutAll
              ? 'Đang thu hồi phiên...'
              : 'Đăng xuất khỏi mọi thiết bị'}
          </button>

          <button
            type="submit"
            disabled={submitting || loading || loggingOutAll}
            className="px-7 py-3 rounded-full bg-[#00FFCC] hover:bg-[#00e6b8] text-slate-900 border border-teal-300 font-bold text-xs shadow-xs transition cursor-pointer disabled:opacity-50"
          >
            {submitting ? 'Đang lưu...' : 'Lưu thông tin cá nhân'}
          </button>
        </div>
      </form>
    </main>
  );
}

export default function ThongTinCaNhanPage() {
  return (
    <ProtectedRoute allowedRoles={['ChuTro', 'QuanLy', 'KhachThue']}>
      {(user) => (
        <div className="min-h-screen bg-slate-50 flex flex-col">
          {user.Quyen === 'KhachThue' ? (
            <NguoiThueHeader user={user} />
          ) : (
            <QuanLyHeader user={user} />
          )}
          <ThongTinCaNhanContent user={user} />
        </div>
      )}
    </ProtectedRoute>
  );
}