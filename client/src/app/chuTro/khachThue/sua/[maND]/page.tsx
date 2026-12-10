// client/src/app/chuTro/khachThue/sua/[maND]/page.tsx
'use client';

import { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import FormPageLayout from '@/components/common/FormPageLayout';
import KhachThueForm, {
  KhachThueFormState,
} from '@/components/khachThue/KhachThueForm';
import { useAlertModal } from '@/components/common/AlertModalProvider';
import {
  KhachThueAccountStatus,
  KhachThueService,
} from '@/services/khachThue.service';

export default function SuaKhachThuePage() {
  const params = useParams();
  const router = useRouter();
  const maND = params?.maND as string;
  const { showSuccess, showError } = useAlertModal();

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [initialData, setInitialData] = useState<Partial<KhachThueFormState>>(
    {}
  );

  const navigateBack = useCallback(() => {
    if (typeof window !== 'undefined' && window.history.length > 1) {
      router.back();
    } else {
      router.push('/chuTro/khachThue');
    }
  }, [router]);

  useEffect(() => {
    if (!maND) return;
    const fetchDetail = async () => {
      try {
        setLoading(true);
        const data = await KhachThueService.getDetail(maND);
        setInitialData({
          tenTK: data.TenTK || '',
          quyen: data.Quyen || 'KhachThue',
          trangThai: (data.TrangThai as KhachThueAccountStatus) || 'HoatDong',
          hoTen: data.HoTen || '',
          gioiTinh: data.GioiTinh || 'Nam',
          namSinh: data.NamSinh ? String(data.NamSinh) : '',
          sdt: data.SDT || '',
          cccd: data.CCCD || '',
          ngayCap: data.NgayCap ? String(data.NgayCap).slice(0, 10) : '',
          noiCap: data.NoiCap || '',
          email: data.Email || '',
          ngheNghiep: data.NgheNghiep || '',
          diaChi: data.DiaChi || '',
        });
      } catch (err: unknown) {
        showError(
          err instanceof Error
            ? err.message
            : 'Không thể tải thông tin khách thuê'
        );
        navigateBack();
      } finally {
        setLoading(false);
      }
    };
    fetchDetail();
  }, [maND, navigateBack, showError]);

  return (
    <FormPageLayout
      allowedRoles={['ChuTro', 'QuanLy']}
      backHref="/chuTro/khachThue"
      backLabel="Quay lại danh sách Khách thuê"
      title="Chỉnh Sửa Hồ Sơ Khách Thuê"
      subtitle="Cập nhật hồ sơ định danh cá nhân & trạng thái tài khoản (Tên đăng nhập được cố định)"
      maxWidth="max-w-4xl"
      loading={loading}
      loadingText="Đang tải thông tin khách thuê..."
    >
      {(user) => (
        <KhachThueForm
          mode="edit"
          initialData={initialData}
          isChuTro={user?.Quyen === 'ChuTro'}
          submitting={submitting}
          submitLabel="Lưu cập nhật"
          submittingLabel="Đang lưu..."
          onSubmit={async (payload) => {
            try {
              setSubmitting(true);
              await KhachThueService.update(maND, payload);
              showSuccess(
                'Cập nhật thông tin khách thuê thành công!',
                'Thành công',
                1.5,
                () => {
                  navigateBack();
                }
              );
            } catch (err: unknown) {
              showError(
                err instanceof Error
                  ? err.message
                  : 'Cập nhật hồ sơ khách thuê thất bại!'
              );
            } finally {
              setSubmitting(false);
            }
          }}
        />
      )}
    </FormPageLayout>
  );
}