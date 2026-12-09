// client/src/components/features/hopDong/XemPdfHopDong.tsx
"use client";

import React, { useEffect, useState } from "react";
import { hopDongService } from "@/services/hopDong.service";
import { ChiTietHopDongFull } from "@/types/hopDong.type";
import HopDongPdfModal from "@/components/features/hopDong/HopDongPdf";
import { useAlertModal } from "@/components/common/AlertModalProvider";

interface XemPdfHopDongModalProps {
  maHDT: number | null;
  onClose: () => void;
}

export default function XemPdfHopDongModal({
  maHDT,
  onClose,
}: XemPdfHopDongModalProps) {
  const { showError } = useAlertModal();
  const [chiTietPdf, setChiTietPdf] = useState<ChiTietHopDongFull | null>(null);
  const [dangTai, setDangTai] = useState<boolean>(false);

  useEffect(() => {
    if (!maHDT) {
      setChiTietPdf(null);
      return;
    }

    let cancelled = false;
    setDangTai(true);
    hopDongService
      .xemChiTiet(maHDT)
      .then((data) => {
        if (!cancelled) setChiTietPdf(data);
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          showError(
            error instanceof Error
              ? error.message
              : "Không thể mở chi tiết hợp đồng PDF"
          );
          onClose();
        }
      })
      .finally(() => {
        if (!cancelled) setDangTai(false);
      });

    return () => {
      cancelled = true;
    };
  }, [maHDT, onClose, showError]);

  if (!maHDT) return null;

  if (dangTai) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-[1px]">
        <div className="rounded-2xl border border-teal-200 bg-white px-6 py-4 text-sm font-semibold text-teal-800 shadow-lg">
          Đang tải bản xem PDF hợp đồng #{maHDT}...
        </div>
      </div>
    );
  }

  if (!chiTietPdf) return null;

  return (
    <HopDongPdfModal
      hopDong={chiTietPdf}
      tuDongTaiPdf={false}
      onClose={() => {
        setChiTietPdf(null);
        onClose();
      }}
    />
  );
}