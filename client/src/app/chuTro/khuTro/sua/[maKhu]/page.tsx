'use client';

import { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import FormPageLayout from '@/components/common/FormPageLayout';
import KhuTroForm, {
  KhuTroFormValues,
} from '@/components/phongTro/khuTro/KhuTroForm';
import { useAlertModal } from '@/components/common/AlertModalProvider';
import { KhuTroService } from '@/services/khuTro.service';
import { QuanLyUserItem } from '@/types/phongTro.type';

export default function SuaKhuTroPage() {
  const params = useParams();
  const router = useRouter();
  const maKhu = Number(params.maKhu);
  const { showSuccess, showError } = useAlertModal();

  const [initialData, setInitialData] = useState<KhuTroFormValues>({
    tenKhu: '',
    diaChi: '',
    moTa: '',
    maND: 0,
    trangThai: 'HoatDong',
    gioKhoaCua: '',
    gioMoKhoaCua: '',
    batGioiNghiem: false,
  });
  const [quanLyList, setQuanLyList] = useState<QuanLyUserItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const navigateBack = useCallback(() => {
    if (typeof window !== 'undefined' && window.history.length > 1) {
      router.back();
    } else {
      router.push('/chuTro/khuTro');
    }
  }, [router]);

  useEffect(() => {
    const loadData = async () => {
      try {
        const [khuRes, qlRes] = await Promise.all([
          KhuTroService.getById(maKhu),
          KhuTroService.getDanhSachQuanLy(),
        ]);

        if (khuRes.data) {
          setInitialData({
            tenKhu: khuRes.data.TenKhu || '',
            diaChi: khuRes.data.DiaChi || '',
            moTa: khuRes.data.MoTa || '',
            maND: Number(khuRes.data.MaND) || 0,
            trangThai: khuRes.data.TrangThai || 'HoatDong',
            gioKhoaCua: khuRes.data.GioKhoaCua || '',
            gioMoKhoaCua: khuRes.data.GioMoKhoaCua || '',
            batGioiNghiem: Boolean(khuRes.data.BatGioiNghiem),
          });
        }
        setQuanLyList(qlRes.data || []);
      } catch (err: unknown) {
        if (err instanceof Error) {
          showError(err.message, 'Không có quyền truy cập', 2);
        }
        navigateBack();
      } finally {
        setLoading(false);
      }
    };
    if (maKhu) loadData();
  }, [maKhu, navigateBack, showError]);

  return (
    <FormPageLayout
      allowedRoles={['ChuTro', 'QuanLy']}
      backHref="/chuTro/khuTro"
      backLabel="Quay lại danh sách Cơ sở"
      title="Chỉnh Sửa Thông Tin Cơ Sở"
      loading={loading}
      loadingText="Đang tải thông tin cơ sở..."
    >
      {(user) => (
        <KhuTroForm
          initialData={initialData}
          quanLyList={quanLyList}
          canChangeManager={user.Quyen === 'ChuTro'}
          canChangeStatus={user.Quyen === 'ChuTro'}
          cancelHref="/chuTro/khuTro"
          submitting={submitting}
          submitLabel="Lưu Thay Đổi"
          onSubmit={async (payload) => {
            try {
              setSubmitting(true);
              await KhuTroService.update(maKhu, payload);
              showSuccess(
                'Cập nhật thông tin cơ sở thành công!',
                'Thành công',
                1.5,
                () => {
                  navigateBack();
                }
              );
            } catch (err: unknown) {
              if (err instanceof Error) showError(err.message);
            } finally {
              setSubmitting(false);
            }
          }}
        />
      )}
    </FormPageLayout>
  );
}