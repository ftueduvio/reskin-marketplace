'use client';

import { usePathname } from 'next/navigation';

interface AppShellProps {
  readonly navbar: React.ReactNode;
  readonly offlineBanner: React.ReactNode;
  readonly footer: React.ReactNode;
  readonly floatingWidgets: React.ReactNode;
  readonly children: React.ReactNode;
}

/**
 * Khung giao diện tổng thể:
 * - Trên /skin-quiz: hiển thị màn hình độc lập hoàn toàn (ẩn Navbar, ô tìm kiếm, banner, Footer & widget nổi).
 * - Trên các trang sàn còn lại: giữ nguyên bố cục Marketplace đầy đủ.
 */
export function AppShell({
  navbar,
  offlineBanner,
  footer,
  floatingWidgets,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const isStandalone =
    pathname === '/skin-quiz' ||
    pathname?.startsWith('/skin-quiz/') ||
    pathname === '/auth' ||
    pathname?.startsWith('/auth/');

  if (isStandalone) {
    return <div className="min-h-screen overflow-x-clip bg-canvas">{children}</div>;
  }

  return (
    <div className="min-h-screen overflow-x-clip">
      {navbar}
      {offlineBanner}
      <main className="mx-auto w-full max-w-[1400px] px-3.5 pb-24 pt-5 sm:px-4 sm:pb-12 sm:pt-6 lg:px-6">
        {children}
      </main>
      {footer}
      {floatingWidgets}
    </div>
  );
}
