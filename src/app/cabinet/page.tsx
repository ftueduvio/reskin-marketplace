import type { Metadata } from 'next';
import { CabinetPageClient } from '@/components/pages/InstantPages';

export const metadata: Metadata = { title: 'Tủ đồ sản phẩm của bạn' };

export default function CabinetPage() {
  return <CabinetPageClient />;
}
