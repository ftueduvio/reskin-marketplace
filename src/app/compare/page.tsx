import type { Metadata } from 'next';
import { ComparePageClient } from '@/components/pages/InstantPages';

export const metadata: Metadata = { title: 'So sánh sản phẩm' };

export default function ComparePage() {
  return <ComparePageClient />;
}
