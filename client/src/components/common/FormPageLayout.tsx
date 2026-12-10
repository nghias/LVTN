// client/src/components/common/FormPageLayout.tsx
'use client';

import React, { ReactNode } from 'react';
import ProtectedRoute from './ProtectedRoute';
import BackButton from './BackButton';
import QuanLyHeader from '../layout/QuanLyHeader';
import NguoiThueHeader from '../layout/NguoiThueHeader';
import { UserProfile } from '@/types/auth.type';

interface FormPageLayoutProps {
  allowedRoles?: ('ChuTro' | 'QuanLy' | 'KhachThue')[];
  backHref: string;
  backLabel: string;
  title: string;
  subtitle?: string;
  maxWidth?: 'max-w-2xl' | 'max-w-3xl' | 'max-w-4xl';
  loading?: boolean;
  loadingText?: string;
  children: (user: UserProfile) => ReactNode;
}

export default function FormPageLayout({
  allowedRoles = ['ChuTro', 'QuanLy'],
  backHref,
  backLabel,
  title,
  subtitle,
  maxWidth = 'max-w-2xl',
  loading = false,
  loadingText = 'Đang tải dữ liệu...',
  children,
}: FormPageLayoutProps) {
  return (
    <ProtectedRoute allowedRoles={allowedRoles}>
      {(user) => (
        <div className="min-h-screen flex-1 flex flex-col bg-slate-50 text-slate-900">
          {user.Quyen === 'KhachThue' ? (
            <NguoiThueHeader user={user} />
          ) : (
            <QuanLyHeader user={user} />
          )}

          <main className={`flex-1 ${maxWidth} w-full mx-auto px-4 py-6 sm:py-10`}>
            <div className="mb-6">
              <BackButton
                fallbackHref={backHref}
                className="text-xs font-bold text-slate-600 hover:text-slate-900 inline-flex items-center gap-1 cursor-pointer bg-transparent border-0 p-0"
              />
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 mt-2">
                {title}
              </h1>
              {subtitle && (
                <p className="text-xs text-slate-500 mt-1">{subtitle}</p>
              )}
            </div>

            {loading ? (
              <div className="py-12 text-center text-sm text-slate-500">
                {loadingText}
              </div>
            ) : (
              children(user)
            )}
          </main>
        </div>
      )}
    </ProtectedRoute>
  );
}