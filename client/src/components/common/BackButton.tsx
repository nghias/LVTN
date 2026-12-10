// client/src/components/common/BackButton.tsx
'use client';

import React from 'react';
import { useRouter } from 'next/navigation';

interface BackButtonProps {
  fallbackHref: string;
  label?: string;
  className?: string;
}

export default function BackButton({
  fallbackHref,
  label = '← Quay lại danh sách',
  className = 'text-xs font-bold text-slate-600 hover:text-slate-900 cursor-pointer bg-transparent border-0 p-0',
}: BackButtonProps) {
  const router = useRouter();

  const handleBack = () => {
    const sameOriginReferrer =
      typeof document !== 'undefined' &&
      document.referrer &&
      document.referrer.startsWith(window.location.origin);

    if (typeof window !== 'undefined' && window.history.length > 1 && sameOriginReferrer) {
      router.back();
    } else {
      router.push(fallbackHref);
    }
  };

  return (
    <button type="button" onClick={handleBack} className={className}>
      {label}
    </button>
  );
}