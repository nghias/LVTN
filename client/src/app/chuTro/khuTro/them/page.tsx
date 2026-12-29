'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import FormPageLayout from '@/components/common/FormPageLayout';
import KhuTroForm from '@/components/phongTro/khuTro/KhuTroForm';
import { useAlertModal } from '@/components/common/AlertModalProvider';
import { KhuTroService } from '@/services/khuTro.service';
import { QuanLyUserItem } from '@/types/phongTro.type';

export default function ThemKhuTroPage() {
  const router = useRouter();
  const { showSuccess, showError } = useAlertModal();
  const [quanLyList, setQuanLyList] = useState<QuanLyUserItem[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const navigateBack = useCallback(() => {
    if (typeof window !== 'undefined' && window.history.length > 1) {
      router.back();
    } else {
      router.push('/chuTro/khuTro');
    }
  }, [router]);

  useEffect(() => {
    KhuTroService.getDanhSachQuanLy()
      .then((res) => setQuanLyList(res.data || []))
      .catch((err: unknown) => {
        if (err instanceof Error) showError(err.message);
      });
  }, [showError]);

  return (
    <FormPageLayout
      allowedRoles={['ChuTro']}
      backHref="/chuTro/khuTro"
      backLabel="Quay lại danh sách Cơ sở"
      title="Thêm Cơ Sở Mới"
    >
      {() => (
        <KhuTroForm
          initialData={{
            maND: quanLyList[0]?.MaND || 0,
            trangThai: 'HoatDong',
            gioKhoaCua: '00:00',
            gioMoKhoaCua: '06:00',
            batGioiNghiem: false,
          }}
          quanLyList={quanLyList}
          canChangeManager
          canChangeStatus
          cancelHref="/chuTro/khuTro"
          submitting={submitting}
          submitLabel="Lưu Cơ Sở"
          onSubmit={async (payload) => {
            try {
              setSubmitting(true);
              await KhuTroService.create(payload);
              showSuccess(
                'Thêm cơ sở mới thành công!',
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