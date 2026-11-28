import type { Metadata, Viewport } from 'next';
import { Be_Vietnam_Pro } from 'next/font/google';
import { Navbar } from '@/components/shared/Navbar';
import { OfflineBanner } from '@/components/shared/OfflineBanner';
import { Footer } from '@/components/shared/Footer';
import { AppShell } from '@/components/shared/AppShell';
import { AiSkinAssistantDrawer } from '@/components/shared/AiSkinAssistantDrawer';
import { CompareProvider } from '@/components/marketplace/CompareContext';
import { StickyCompareTray } from '@/components/marketplace/StickyCompareTray';
import { SimulationSandboxBar } from '@/components/simulation/SimulationSandboxBar';
import { getCompactCatalog } from '@/lib/data/marketplace';
import { getViewer } from '@/lib/data/viewer';
import {
  getSimulatedReferenceDateIso,
  getSimulationOffsetDays,
} from '@/lib/simulation-state';
import { SKIN_TYPE_LABEL } from '@/lib/skin-profile-options';
import './globals.css';

const beVietnam = Be_Vietnam_Pro({
  subsets: ['latin', 'vietnamese'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-be-vietnam',
  display: 'swap',
});

export const metadata: Metadata = {
  title: {
    default: 'ReSkin — Sàn pass mỹ phẩm hợp da, có bảo chứng',
    template: '%s · ReSkin',
  },
  description:
    'ReSkin là sàn giao dịch mỹ phẩm đã qua sử dụng cho sinh viên: chấm điểm hợp da theo Digital Skin ID, xác thực 3 điểm và ví bảo chứng Escrow.',
};

export const viewport: Viewport = {
  themeColor: '#1B4332',
  width: 'device-width',
  initialScale: 1,
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const [catalog, viewer, simOffsetDays, simulatedDateIso] = await Promise.all([
    getCompactCatalog(),
    getViewer(),
    getSimulationOffsetDays(),
    getSimulatedReferenceDateIso(),
  ]);

  const skinSummary = viewer.profile.digital_skin_id
    ? `${SKIN_TYPE_LABEL[viewer.profile.digital_skin_id.skin_type]} · ${viewer.profile.digital_skin_id.undertone}`
    : viewer.user.roleLabel;

  return (
    <html lang="vi" className={beVietnam.variable}>
      <body className="min-h-screen bg-canvas font-sans text-slate-900 antialiased">
        <CompareProvider catalog={catalog}>
          <AppShell
            navbar={<Navbar />}
            offlineBanner={<OfflineBanner />}
            footer={<Footer />}
            floatingWidgets={
              <>
                <StickyCompareTray />
                <SimulationSandboxBar
                  initialOffsetDays={simOffsetDays}
                  simulatedDateIso={simulatedDateIso}
                />
                <AiSkinAssistantDrawer
                  userName={viewer.user.shortName}
                  skinSummary={skinSummary}
                />
              </>
            }
          >
            {children}
          </AppShell>
        </CompareProvider>
      </body>
    </html>
  );
}
