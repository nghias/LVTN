// client/src/components/features/hopDong/XuatBanCung.tsx
'use client';

import React, { useEffect, useState } from 'react';
import { hopDongService } from '@/services/hopDong.service';
import { ChiTietHopDongFull } from '@/types/hopDong.type';
import HopDongPdfModal from '@/components/features/hopDong/HopDongPdf';
import { useAlertModal } from '@/components/common/AlertModalProvider';

interface XuatBanCungModalProps {
  maHDT: number | null;
  onClose: () => void;
}

export default function XuatBanCungModal({
  maHDT,
  onClose,
}: XuatBanCungModalProps) {
  const { showError } = useAlertModal();
  const [chiTietBanCung, setChiTietBanCung] =
    useState<ChiTietHopDongFull | null>(null);
  const [dangChuanBi, setDangChuanBi] = useState<boolean>(false);

  useEffect(() => {
    if (!maHDT) {
      setChiTietBanCung(null);
      return;
    }

    let isCancelled = false;
    setDangChuanBi(true);

    hopDongService
      .xemChiTiet(maHDT)
      .then((data) => {
        if (!isCancelled) {
          setChiTietBanCung(data);
        }
      })
      .catch((error: any) => {
        if (!isCancelled) {
          showError(
            error?.message || 'Không thể chuẩn bị file hợp đồng để tải về'
          );
          onClose();
        }
      })
      .finally(() => {
        if (!isCancelled) {
          setDangChuanBi(false);
        }
      });

    return () => {
      isCancelled = true;
    };
  }, [maHDT, onClose, showError]);

  if (!maHDT) return null;

  if (dangChuanBi) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-[1px]">
        <div className="rounded-2xl border border-teal-300 bg-white px-6 py-4 text-sm font-bold text-teal-800 shadow-lg">
          Đang chuẩn bị và tải file PDF hợp đồng #{maHDT} về máy...
        </div>
      </div>
    );
  }

  if (!chiTietBanCung) return null;

  const handleClose = () => {
    setChiTietBanCung(null);
    onClose();
  };

  return (
    <HopDongPdfModal
      hopDong={chiTietBanCung}
      tuDongTaiPdf={true}
      onAfterAutoDownload={handleClose}
      onClose={handleClose}
    />
  );
}