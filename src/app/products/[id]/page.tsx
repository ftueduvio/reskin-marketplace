import type { Metadata } from 'next';
import { ProductDetailPageClient } from '@/components/pages/InstantPages';

export const metadata: Metadata = { title: 'Chi tiết sản phẩm' };

interface ProductPageProps {
  readonly params: Promise<{ id: string }>;
}

export default async function ProductDetailPage({ params }: ProductPageProps) {
  const { id } = await params;
  return <ProductDetailPageClient productId={id} />;
}
