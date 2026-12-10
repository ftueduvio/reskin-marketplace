import type { Metadata } from 'next';
import { SellPageClient } from '@/components/pages/InstantPages';

export const metadata: Metadata = { title: 'Đăng bán mỹ phẩm' };

export default function SellPage() {
  return <SellPageClient />;
}
