// client/src/app/chuTro/khachThue/them/page.tsx
'use client';

import { useCallback, useState } from 'react';
import { useRouter } from 'next/navigation';
import FormPageLayout from '@/components/common/FormPageLayout';
import BackButton from '@/components/common/BackButton';
import KhachThueForm from '@/components/khachThue/KhachThueForm';
import { useAlertModal } from '@/components/common/AlertModalProvider';
import { KhachThueService } from '@/services/khachThue.service';

interface CreatedAccountInfo {
  hoTen: string;
  tenTK: string;
  matKhau: string;
  quyen?: string;
}

export default function ThemKhachThuePage() {
  const router = useRouter();
  const { showSuccess, showError } = useAlertModal();
  const [submitting, setSubmitting] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const [createdAccount, setCreatedAccount] =
    useState<CreatedAccountInfo | null>(null);

  const navigateBack = useCallback(() => {
    if (typeof window !== 'undefined' && window.history.length > 1) {
      router.back();
    } else {
      router.push('/chuTro/khachThue');
    }
  }, [router]);

  const handleCopy = async (label: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showSuccess(`Đã sao chép ${label}!`, 'Đã sao chép', 1.2);
    } catch {
      showError('Không thể sao chép tự động, vui lòng bôi đen để sao chép.');
    }
  };

  return (
    <FormPageLayout
      allowedRoles={['ChuTro', 'QuanLy']}
      backHref="/chuTro/khachThue"
      backLabel="Quay lại danh sách Khách thuê"
      title="Tạo Tài Khoản & Hồ Sơ Khách Thuê"
      subtitle="Hệ thống tự động khởi tạo tên tài khoản đăng nhập duy nhất và mã hóa hồ sơ cá nhân"
      maxWidth="max-w-4xl"
    >
      {(user) =>
        createdAccount ? (
          <div className="bg-white rounded-3xl border border-teal-200 shadow-xs p-6 sm:p-8 space-y-6">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-full bg-[#00FFCC] text-slate-900 flex items-center justify-center font-bold text-lg shrink-0">
                ✓
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Khởi tạo tài khoản{' '}
                  {createdAccount.quyen === 'QuanLy'
                    ? 'quản lý cơ sở'
                    : 'khách thuê'}{' '}
                  thành công!
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Hãy sao chép thông tin đăng nhập dưới đây để gửi cho{' '}
                  <strong className="text-slate-800">
                    {createdAccount.hoTen}
                  </strong>
                  .
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-4 rounded-2xl bg-teal-50/70 border border-teal-200 space-y-2">
                <span className="block text-[11px] font-bold uppercase tracking-wider text-teal-800">
                  Tên tài khoản đăng nhập (Cố định)
                </span>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-slate-900 break-all">
                    {createdAccount.tenTK}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      handleCopy('tên đăng nhập', createdAccount.tenTK)
                    }
                    className="px-3 py-1.5 rounded-lg bg-[#00FFCC] hover:bg-[#00e6b8] border border-teal-300 text-slate-900 text-xs font-bold shrink-0 cursor-pointer"
                  >
                    Copy
                  </button>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  Mật khẩu khởi tạo
                </span>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-slate-900 break-all">
                    {createdAccount.matKhau}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      handleCopy('mật khẩu khởi tạo', createdAccount.matKhau)
                    }
                    className="px-3 py-1.5 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-bold shrink-0 cursor-pointer"
                  >
                    Copy
                  </button>
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() =>
                  handleCopy(
                    'toàn bộ thông tin đăng nhập',
                    `Tài khoản Xóm Trọ của ${createdAccount.hoTen}:\n- Tên đăng nhập: ${createdAccount.tenTK}\n- Mật khẩu khởi tạo: ${createdAccount.matKhau}\n(Vui lòng đổi mật khẩu sau khi đăng nhập lần đầu)`
                  )
                }
                className="px-5 py-2.5 rounded-full border border-teal-400 bg-teal-50 hover:bg-teal-100 text-teal-900 text-xs font-bold cursor-pointer"
              >
                Sao chép toàn bộ để gửi khách
              </button>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setCreatedAccount(null);
                    setFormKey((k) => k + 1);
                  }}
                  className="px-5 py-2.5 rounded-full border border-slate-300 text-slate-700 hover:bg-slate-100 text-xs font-bold cursor-pointer"
                >
                  + Thêm khách khác
                </button>
                <BackButton
                  fallbackHref="/chuTro/khachThue"
                  label="Về danh sách Khách thuê"
                  className="px-6 py-2.5 rounded-full bg-[#00FFCC] hover:bg-[#00e6b8] border border-teal-300 text-slate-900 text-xs font-bold shadow-xs cursor-pointer"
                />
              </div>
            </div>
          </div>
        ) : (
          <KhachThueForm
            key={formKey}
            mode="create"
            isChuTro={user?.Quyen === 'ChuTro'}
            submitting={submitting}
            submitLabel="Tạo tài khoản khách thuê"
            submittingLabel="Đang tạo..."
            onSubmit={async (payload) => {
              try {
                setSubmitting(true);
                const res = await KhachThueService.create(payload);
                const generatedTenTK = res.data?.TenTK || '';

                if (generatedTenTK) {
                  setCreatedAccount({
                    hoTen: payload.HoTen,
                    tenTK: generatedTenTK,
                    matKhau: payload.MatKhau || '',
                    quyen: res.data?.Quyen || payload.Quyen || 'KhachThue',
                  });
                } else {
                  showSuccess(
                    res.message ||
                      'Tạo tài khoản và hồ sơ khách thuê thành công!',
                    'Thành công',
                    1.5,
                    () => navigateBack()
                  );
                }
              } catch (err: unknown) {
                showError(
                  err instanceof Error
                    ? err.message
                    : 'Tạo tài khoản khách thuê thất bại!'
                );
              } finally {
                setSubmitting(false);
              }
            }}
          />
        )
      }
    </FormPageLayout>
  );
}