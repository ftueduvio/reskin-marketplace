import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { PageHeader } from '@/components/shared/PageHeader';
import { EscrowCheckoutView } from '@/components/escrow/EscrowCheckoutView';
import { getCheckoutContext } from '@/lib/data/orders';
import { getSimulatedReferenceDateIso } from '@/lib/simulation-state';

export const metadata: Metadata = { title: 'Thanh toán bảo chứng Escrow' };

interface CheckoutPageProps {
  readonly params: Promise<{ id: string }>;
}

export default async function CheckoutPage({ params }: CheckoutPageProps) {
  const { id } = await params;
  const [ctx, referenceDate] = await Promise.all([
    getCheckoutContext(id),
    getSimulatedReferenceDateIso(),
  ]);

  if (!ctx.product) {
    notFound();
  }

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Thanh toán bảo chứng · Màn 07"
        title="Xác nhận & Khóa tiền Ví Escrow"
        description="Chọn gặp trực tiếp QR Handshake 0đ ship tại ĐH FTU hoặc giao hàng liên kết 16.000đ có 24 giờ thẩm định."
        actions={
          <Link href={`/products/${ctx.product.id}`} className="rs-btn-outline">
            <ArrowLeft className="size-4" aria-hidden="true" />
            Quay lại sản phẩm
          </Link>
        }
      />

      <EscrowCheckoutView
        product={ctx.product}
        buyerId={ctx.buyerId}
        buyerName={ctx.buyerName}
        buyerEmail={ctx.buyerEmail}
        initialWalletBalance={ctx.walletBalance}
        initialEscrowHeld={ctx.escrowHeldBalance}
        voucherBannedUntil={ctx.voucherBannedUntil}
        vouchers={ctx.vouchers}
        referenceDate={referenceDate}
      />
    </div>
  );
}
