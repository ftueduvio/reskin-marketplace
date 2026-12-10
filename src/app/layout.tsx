import type { Metadata, Viewport } from 'next';
import { Be_Vietnam_Pro } from 'next/font/google';
import { AppShell } from '@/components/shared/AppShell';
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
    'ReSkin là sàn giao dịch mỹ phẩm đã qua sử dụng cho sinh viên: chấm điểm độ hợp da theo Hồ sơ cơ địa da, xác thực 3 mức an toàn và Ví bảo chứng.',
};

export const viewport: Viewport = {
  themeColor: '#1B4332',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="vi" className={beVietnam.variable}>
      <body className="min-h-screen overflow-x-clip bg-canvas font-sans text-slate-900 antialiased">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
