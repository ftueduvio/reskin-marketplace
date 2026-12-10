import type { Metadata } from 'next';
import { CabinetAuditPageClient } from '@/components/pages/InstantPages';

export const metadata: Metadata = { title: 'Rà soát sản phẩm đang dùng' };

export default function BatchAuditPage() {
  return <CabinetAuditPageClient />;
}
