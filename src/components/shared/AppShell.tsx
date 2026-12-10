'use client';

import { usePathname } from 'next/navigation';
import { PostLoginIntroOrchestrator } from '@/components/intro/PostLoginIntroOrchestrator';
import { AuthSessionProvider } from './AuthSessionContext';

interface AppShellProps {
  readonly navbar: React.ReactNode;
  readonly offlineBanner: React.ReactNode;
  readonly footer: React.ReactNode;
  readonly floatingWidgets: React.ReactNode;
  readonly initialAuthenticated: boolean;
  readonly initialHasSkinId: boolean;
  readonly children: React.ReactNode;
}

/**
 * Khung giao diện tổng thể:
 * - Trên /skin-quiz & /auth: hiển thị màn hình độc lập hoàn toàn.
 * - Trên các trang sàn còn lại: giữ nguyên bố cục Marketplace đầy đủ và lưu phiên trong AuthSessionProvider.
 */
export function AppShell({
  navbar,
  offlineBanner,
  footer,
  floatingWidgets,
  initialAuthenticated,
  initialHasSkinId,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const isStandalone =
    pathname === '/skin-quiz' ||
    pathname?.startsWith('/skin-quiz/') ||
    pathname === '/auth' ||
    pathname?.startsWith('/auth/');

  return (
    <AuthSessionProvider
      initialAuthenticated={initialAuthenticated}
      initialHasSkinId={initialHasSkinId}
    >
      {isStandalone ? (
        <div className="min-h-screen overflow-x-clip bg-canvas">{children}</div>
      ) : (
        <div className="min-h-screen overflow-x-clip">
          {navbar}
          {offlineBanner}
          <main className="mx-auto w-full max-w-[1400px] px-3.5 pb-24 pt-5 sm:px-4 sm:pb-12 sm:pt-6 lg:px-6">
            {children}
          </main>
          {footer}
          {floatingWidgets}
          <PostLoginIntroOrchestrator />
        </div>
      )}
    </AuthSessionProvider>
  );
}
