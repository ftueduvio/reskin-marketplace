import type { Metadata } from 'next';
import { PageHeader } from '@/components/shared/PageHeader';
import { OrdersWorkbench, type FilterTab } from '@/components/escrow/OrdersWorkbench';
import { getOrdersWorkbenchData } from '@/lib/data/orders';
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
  const [params, data] = await Promise.all([searchParams, getOrdersWorkbenchData()]);

  const tabRaw = firstParam(params.tab);
  const initialTab: FilterTab =
    tabRaw === 'locked' || tabRaw === 'inspection' || tabRaw === 'disputed' || tabRaw === 'completed'
      ? tabRaw
      : 'all';

  const discNum = Number(firstParam(params.discount));
  const initialDiscount: OfferDiscountPercent | null =
    discNum === 10 || discNum === 15 || discNum === 20 ? discNum : null;

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Giao dịch bảo chứng · Màn 08, 09 & 10"
        title="Đơn hàng, QR Handshake & Ví Escrow"
        description="Theo dõi tiến trình khóa tiền bảo chứng, quét mã QR bàn giao 0đ ship tại ĐH FTU, cửa sổ thẩm định 24 giờ, thương lượng Smart Offer và Trọng tài ReSkin."
      />

      <OrdersWorkbench
        data={data}
        initialOrderId={firstParam(params.orderId)}
        initialProductId={firstParam(params.productId)}
        initialTab={initialTab}
        initialOpenWallet={firstParam(params.wallet) === '1'}
        initialDiscount={initialDiscount}
      />
    </div>
  );
}

