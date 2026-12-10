'use client';

import { usePathname } from 'next/navigation';
import { PostLoginIntroOrchestrator } from '@/components/intro/PostLoginIntroOrchestrator';
import { CompareProvider } from '@/components/marketplace/CompareContext';
import { StickyCompareTray } from '@/components/marketplace/StickyCompareTray';
import { SKIN_TYPE_LABEL, UNDERTONE_LABEL_VI } from '@/lib/skin-profile-options';
import { AiSkinAssistantDrawer } from './AiSkinAssistantDrawer';
import { AuthSessionProvider } from './AuthSessionContext';
import { Footer } from './Footer';
import { Navbar } from './Navbar';
import { OfflineBanner } from './OfflineBanner';
import { ReskinDataProvider, useReskinData } from './ReskinDataContext';

interface AppShellProps {
  readonly children: React.ReactNode;
}

function AppShellInner({ children }: AppShellProps) {
  const pathname = usePathname();
  const { authUser, profile } = useReskinData();

  const isStandalone =
    pathname === '/skin-quiz' ||
    pathname?.startsWith('/skin-quiz/') ||
    pathname === '/auth' ||
    pathname?.startsWith('/auth/');

  const userName = profile.full_name || authUser?.fullName || 'Thành viên ReSkin';
  const skinSummary = profile.digital_skin_id
    ? `${SKIN_TYPE_LABEL[profile.digital_skin_id.skin_type]} · ${UNDERTONE_LABEL_VI[profile.digital_skin_id.undertone]}`
    : 'Chưa khảo sát';

  return (
    <AuthSessionProvider
      initialAuthenticated={authUser !== null}
      initialHasSkinId={profile.digital_skin_id !== null}
    >
      {isStandalone ? (
        <div className="min-h-screen overflow-x-clip bg-canvas">{children}</div>
      ) : (
        <div className="min-h-screen overflow-x-clip">
          <Navbar />
          <OfflineBanner />
          <main className="mx-auto w-full max-w-[1400px] px-3.5 pb-24 pt-5 sm:px-4 sm:pb-12 sm:pt-6 lg:px-6">
            {children}
          </main>
          <Footer />
          <StickyCompareTray />
          <AiSkinAssistantDrawer userName={userName} skinSummary={skinSummary} />
          <PostLoginIntroOrchestrator />
        </div>
      )}
    </AuthSessionProvider>
  );
}

/**
 * Khung giao diện tổng thể Local-First:
 * - Bọc ReskinDataProvider + CompareProvider toàn ứng dụng (0ms khởi tạo từ RAM/localStorage, đồng bộ ngầm Supabase).
 * - Không chặn SSR khi chuyển đổi giữa các tab Khám phá / Tủ đồ / Đã lưu / Giao dịch / Đăng bán.
 */
export function AppShell({ children }: AppShellProps) {
  return (
    <ReskinDataProvider>
      <CompareProvider>
        <AppShellInner>{children}</AppShellInner>
      </CompareProvider>
    </ReskinDataProvider>
  );
}
