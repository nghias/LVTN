// client/src/app/layout.tsx
// @ts-ignore
import './globals.css';
import React from 'react';
import { Noto_Serif } from 'next/font/google';
import { AlertModalProvider } from '@/components/common/AlertModalProvider';
import { GlobalLoadingProvider } from '@/components/common/GlobalLoadingProvider';

const notoSerif = Noto_Serif({
  subsets: ['latin', 'vietnamese'],
  weight: ['400', '500', '600', '700', '800'],
  style: ['normal', 'italic'],
  variable: '--font-app',
  display: 'swap',
});

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="vi" suppressHydrationWarning className={notoSerif.variable}>
      <body
        suppressHydrationWarning
        className={`${notoSerif.className} min-h-screen flex flex-col antialiased bg-white text-slate-900`}
      >
        <GlobalLoadingProvider>
          <AlertModalProvider>
            {children}
          </AlertModalProvider>
        </GlobalLoadingProvider>
      </body>
    </html>
  );
}