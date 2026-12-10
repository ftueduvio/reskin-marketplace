import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { PageHeader } from '@/components/shared/PageHeader';
import { EscrowCheckoutView } from '@/components/escrow/EscrowCheckoutView';
import { getCheckoutContext } from '@/lib/data/orders';
import { getSimulatedReferenceDateIso } from '@/lib/simulation-state';

export const metadata: Metadata = { title: 'Thanh toán bảo chứng' };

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
        eyebrow="Thanh toán bảo chứng"
        title="Xác nhận & Khóa tiền Ví bảo chứng"
        description="Chọn bàn giao trực tiếp qua mã QR miễn phí vận chuyển tại ĐH FTU hoặc giao hàng liên kết 16.000đ có 24 giờ kiểm tra hàng."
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
        initialWalletBalance={ctx.walletBalance}
        initialEscrowHeld={ctx.escrowHeldBalance}
        voucherBannedUntil={ctx.voucherBannedUntil}
        vouchers={ctx.vouchers}
        referenceDate={referenceDate}
      />
    </div>
  );
}
