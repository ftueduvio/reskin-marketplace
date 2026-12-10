import type { Metadata } from 'next';
import { CheckoutPageClient } from '@/components/pages/InstantPages';

export const metadata: Metadata = { title: 'Thanh toán bảo chứng' };

interface CheckoutPageProps {
  readonly params: Promise<{ id: string }>;
}

export default async function CheckoutPage({ params }: CheckoutPageProps) {
  const { id } = await params;
  return <CheckoutPageClient productId={id} />;
}
