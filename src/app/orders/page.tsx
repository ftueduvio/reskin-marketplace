import type { Metadata } from 'next';
import { OrdersPageClient } from '@/components/pages/InstantPages';
import type { FilterTab } from '@/components/escrow/OrdersWorkbench';
import type { OfferDiscountPercent } from '@/types/database';

export const metadata: Metadata = { title: 'Giao dịch & Ví bảo chứng' };

interface OrdersPageProps {
  readonly searchParams: Promise<{
    orderId?: string | string[];
    productId?: string | string[];
    tab?: string | string[];
    wallet?: string | string[];
    discount?: string | string[];
  }>;
}

function firstParam(val: string | string[] | undefined): string | null {
  if (!val) return null;
  return Array.isArray(val) ? (val[0] ?? null) : val;
}

export default async function OrdersPage({ searchParams }: OrdersPageProps) {
  const params = await searchParams;
  const tabRaw = firstParam(params.tab);
  const initialTab: FilterTab =
    tabRaw === 'locked' || tabRaw === 'inspection' || tabRaw === 'disputed' || tabRaw === 'completed'
      ? tabRaw
      : 'all';

  const discNum = Number(firstParam(params.discount));
  const initialDiscount: OfferDiscountPercent | null =
    discNum === 10 || discNum === 15 || discNum === 20 ? discNum : null;

  return (
    <OrdersPageClient
      initialOrderId={firstParam(params.orderId)}
      initialProductId={firstParam(params.productId)}
      initialTab={initialTab}
      initialOpenWallet={firstParam(params.wallet) === '1'}
      initialDiscount={initialDiscount}
    />
  );
}
