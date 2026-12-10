'use client';

import { useEffect, useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  LoaderCircle,
  LogOut,
  MapPin,
  Plus,
  QrCode,
  ShieldCheck,
  Tag,
  Truck,
  Wallet,
} from 'lucide-react';
import type { DeliveryMethod, VoucherRow } from '@/types/database';
import type { MarketplaceProduct } from '@/lib/data/marketplace';
import { calculateEscrowQuote } from '@/lib/domain/escrow';
import { calculatePaoStatus } from '@/lib/domain/pao';
import { signOutAccountAction } from '@/actions/auth';
import { createEscrowOrderAction, topupDemoWalletAction } from '@/actions/escrow';
import { clearActiveLocalUser } from '@/lib/auth-storage';
import { VOLUME_TIER_LABELS } from '@/lib/marketplace-constants';
import { clearQuizFlowState } from '@/lib/skin-quiz-storage';
import { cn, formatProductTitle, formatVnd } from '@/lib/utils';
import { PaoProgress } from '@/components/skin-tech/PaoProgress';
import { ProductThumbnail } from '@/components/marketplace/ProductThumbnail';
import { VerifiedBadge } from '@/components/marketplace/VerifiedBadge';
import { VolumeProgress } from '@/components/marketplace/VolumeProgress';

interface EscrowCheckoutViewProps {
  readonly product: MarketplaceProduct;
  readonly buyerId: string;
  readonly initialWalletBalance: number;
  readonly initialEscrowHeld: number;
  readonly voucherBannedUntil: string | null;
  readonly vouchers: readonly VoucherRow[];
  readonly referenceDate: string;
}

const FTU_MEETUP_SPOTS = [
  'Cổng chính ĐH FTU (91 Chùa Láng)',
  'Sảnh Thư viện ĐH FTU',
  'Sân nhà B — ĐH FTU',
] as const;

export function EscrowCheckoutView({
  product,
  buyerId,
  initialWalletBalance,
  initialEscrowHeld,
  voucherBannedUntil,
  vouchers,
  referenceDate,
}: EscrowCheckoutViewProps) {
  const router = useRouter();
  const [deliveryMethod, setDeliveryMethod] = useState<DeliveryMethod>('qr_handshake');
  const [meetupLocation, setMeetupLocation] = useState<string>(FTU_MEETUP_SPOTS[0]);
  const [meetupNoteTime, setMeetupNoteTime] = useState<string>('Hôm nay · 16:00');
  const [shippingAddress, setShippingAddress] = useState<string>(
    'KTX Đại học Ngoại thương, 91 Chùa Láng, Đống Đa, Hà Nội'
  );
  const [voucherInput, setVoucherInput] = useState<string>('FREESHIP12');
  const [walletBalance, setWalletBalance] = useState<number>(initialWalletBalance);
  const [error, setError] = useState<string | null>(null);
  const [topupNotice, setTopupNotice] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [topupPending, startTopupTransition] = useTransition();
  const [logoutPending, startLogoutTransition] = useTransition();

  useEffect(() => {
    setWalletBalance(initialWalletBalance);
    setError(null);
    setTopupNotice(null);
  }, [initialWalletBalance, buyerId]);

  const handleLogoutToSwitchAccount = () => {
    startLogoutTransition(async () => {
      await signOutAccountAction();
      clearActiveLocalUser();
      clearQuizFlowState();
      router.replace('/auth');
      router.refresh();
    });
  };

  const pao = useMemo(
    () =>
      calculatePaoStatus(
        product.is_opened ? product.opened_at : null,
        product.pao_months,
        product.expiry_date,
        referenceDate
      ),
    [product, referenceDate]
  );

  const selectedVoucher = useMemo(() => {
    const code = voucherInput.trim().toUpperCase();
    if (!code) return null;
    return vouchers.find((v) => v.code === code) ?? null;
  }, [voucherInput, vouchers]);

  const quote = useMemo(
    () =>
      calculateEscrowQuote({
        itemPrice: product.price,
        deliveryMethod,
        voucher: selectedVoucher,
        voucherBannedUntil,
      }),
    [product.price, deliveryMethod, selectedVoucher, voucherBannedUntil]
  );

  const isOwnProduct = product.seller_id === buyerId;
  const isUnavailable = product.status !== 'available';
  const insufficientFunds = walletBalance < quote.escrowTotal;
  const unknownVoucher =
    voucherInput.trim().length > 0 && !selectedVoucher
      ? `Mã ${voucherInput.trim().toUpperCase()} không tồn tại trong hệ thống.`
      : null;

  const handleQuickTopup = () => {
    setError(null);
    setTopupNotice(null);
    startTopupTransition(async () => {
      const res = await topupDemoWalletAction(500_000);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setWalletBalance(res.data.wallet_balance);
      setTopupNotice(res.message ?? 'Đã nạp thêm 500.000đ vào Ví bảo chứng.');
      router.refresh();
    });
  };

  const handleConfirmEscrow = () => {
    setError(null);
    startTransition(async () => {
      const res = await createEscrowOrderAction({
        productId: product.id,
        deliveryMethod,
        shippingAddress: deliveryMethod === 'delivery' ? shippingAddress : null,
        meetupLocation:
          deliveryMethod === 'qr_handshake' ? `${meetupLocation} (${meetupNoteTime})` : null,
        voucherCode: quote.voucherCode,
      });

      if (!res.ok) {
        setError(res.error);
        return;
      }

      router.push(`/orders?orderId=${res.data.orderId}`);
      router.refresh();
    });
  };

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.15fr)_400px]">
      {/* ================= CỘT TRÁI: SẢN PHẨM + PHƯƠNG THỨC NHẬN + VOUCHER ================= */}
      <div className="space-y-5">
        {/* Thông tin sản phẩm */}
        <section className="rs-card-pad space-y-4">
          <div className="flex flex-col gap-4 sm:flex-row">
            <ProductThumbnail
              src={product.cover_photo_url}
              alt={formatProductTitle(product.title)}
              brand={product.brand}
              categorySlug={product.category_slug}
              productCategory={product.product_category}
              className="size-24 shrink-0 rounded-2xl border border-slate-100"
            />
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-jade-700">
                  {product.brand}
                </span>
                {product.is_verified && <VerifiedBadge variant="chip" className="!py-0.5 text-[11px]" />}
              </div>
              <h2 className="text-base font-extrabold text-slate-900">
                {formatProductTitle(product.title)}
              </h2>
              <p className="text-xs text-slate-500">
                Người bán:{' '}
                <span className="font-semibold text-slate-700">
                  {product.seller?.full_name ?? 'Thành viên ReSkin'}
                </span>
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-2.5 text-xs">
              <p className="text-[11px] text-slate-400">Tình trạng</p>
              <p className="mt-0.5 font-bold text-slate-900">
                {product.volume_tier === 'unopened_100'
                  ? 'Chưa mở nắp'
                  : VOLUME_TIER_LABELS[product.volume_tier]}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-2.5 text-xs">
              <p className="text-[11px] text-slate-400">Dung tích còn lại</p>
              <p className="mt-0.5 font-bold tabular-nums text-slate-900">
                {product.remaining_capacity_ml} / {product.total_capacity_ml} ml
              </p>
            </div>
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-2.5 text-xs">
              <p className="text-[11px] text-slate-400">Hạn sử dụng</p>
              <p className="mt-0.5 font-bold tabular-nums text-slate-900">
                {product.expiry_date.split('-').reverse().join('/')}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-2.5 text-xs">
              <p className="text-[11px] text-slate-400">Khu vực nhận hàng</p>
              <p className="mt-0.5 font-bold text-slate-900">{product.meetup_area}</p>
            </div>
          </div>

          <div className="space-y-3">
            <VolumeProgress
              remainingVolume={product.remaining_capacity_ml}
              totalVolume={product.total_capacity_ml}
              framed
            />
            <PaoProgress status={pao} framed />
          </div>
        </section>

        {/* Chọn phương thức nhận hàng (Màn 07) */}
        <section className="rs-card-pad space-y-4">
          <div>
            <p className="rs-eyebrow">Bước 1 · Chọn cách nhận hàng</p>
            <h2 className="mt-0.5 text-base font-extrabold text-slate-900">
              Bàn giao trực tiếp 0đ ship hoặc Giao hàng liên kết
            </h2>
          </div>

          <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Phương thức nhận hàng">
            {/* Thẻ 1: QR Handshake */}
            <button
              type="button"
              role="radio"
              aria-checked={deliveryMethod === 'qr_handshake'}
              onClick={() => {
                setDeliveryMethod('qr_handshake');
                if (voucherInput === 'SHIPZERO16') setVoucherInput('FREESHIP12');
              }}
              className={cn(
                'flex flex-col gap-2 rounded-2xl border p-4 text-left transition',
                deliveryMethod === 'qr_handshake'
                  ? 'border-forest-900 bg-forest-50 ring-1 ring-forest-900'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex size-9 items-center justify-center rounded-xl bg-forest-900 text-white">
                  <QrCode className="size-4" aria-hidden="true" />
                </span>
                <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-extrabold tabular-nums text-emerald-800">
                  Miễn phí 0đ
                </span>
              </div>
              <div>
                <p className="text-sm font-extrabold text-slate-900">
                  Bàn giao trực tiếp qua mã QR tại ĐH FTU
                </p>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  Khóa trước tiền trong ví, kiểm tra hàng tận tay rồi quét mã QR để giải ngân tức thì.
                </p>
              </div>
            </button>

            {/* Thẻ 2: Giao hàng nội thành */}
            <button
              type="button"
              role="radio"
              aria-checked={deliveryMethod === 'delivery'}
              onClick={() => {
                setDeliveryMethod('delivery');
                if (voucherInput === 'FREESHIP12') setVoucherInput('SHIPZERO16');
              }}
              className={cn(
                'flex flex-col gap-2 rounded-2xl border p-4 text-left transition',
                deliveryMethod === 'delivery'
                  ? 'border-forest-900 bg-forest-50 ring-1 ring-forest-900'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex size-9 items-center justify-center rounded-xl bg-jade-700 text-white">
                  <Truck className="size-4" aria-hidden="true" />
                </span>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-extrabold tabular-nums text-slate-700">
                  16.000đ
                </span>
              </div>
              <div>
                <p className="text-sm font-extrabold text-slate-900">
                  Giao hàng nội thành Hà Nội
                </p>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  Cước liên kết ưu đãi 16k. Mở cửa sổ thẩm định 24 giờ sau khi nhận hàng trước khi giải ngân.
                </p>
              </div>
            </button>
          </div>

          {/* Điểm hẹn FTU hoặc Địa chỉ giao hàng */}
          {deliveryMethod === 'qr_handshake' ? (
            <div className="space-y-3 rounded-2xl border border-jade-100 bg-jade-50/40 p-4">
              <p className="flex items-center gap-1.5 text-xs font-extrabold text-forest-900">
                <MapPin className="size-3.5 text-jade-700" aria-hidden="true" />
                Chọn điểm hẹn bàn giao tại ĐH FTU
              </p>
              <div className="flex flex-wrap gap-2">
                {FTU_MEETUP_SPOTS.map((spot) => (
                  <button
                    key={spot}
                    type="button"
                    onClick={() => setMeetupLocation(spot)}
                    className={cn(
                      'rounded-xl border px-3 py-1.5 text-xs font-semibold transition',
                      meetupLocation === spot
                        ? 'border-forest-900 bg-forest-900 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                    )}
                  >
                    {spot}
                  </button>
                ))}
              </div>
              <label className="block text-xs font-bold text-slate-600">
                Khung giờ dự kiến
                <input
                  value={meetupNoteTime}
                  onChange={(e) => setMeetupNoteTime(e.target.value)}
                  className="rs-input mt-1.5"
                  placeholder="Hôm nay · 16:00"
                />
              </label>
            </div>
          ) : (
            <label className="block text-xs font-bold text-slate-600">
              Địa chỉ nhận hàng chi tiết *
              <input
                value={shippingAddress}
                onChange={(e) => setShippingAddress(e.target.value)}
                className="rs-input mt-1.5"
                placeholder="Số nhà, ngõ, phường, quận, Hà Nội..."
              />
            </label>
          )}
        </section>

        {/* Mã giảm giá Voucher */}
        <section className="rs-card-pad space-y-3">
          <p className="flex items-center gap-1.5 text-sm font-extrabold text-slate-900">
            <Tag className="size-4 text-jade-700" aria-hidden="true" />
            Mã ưu đãi ReSkin
          </p>
          <div className="flex gap-2">
            <input
              value={voucherInput}
              onChange={(e) => setVoucherInput(e.target.value.toUpperCase())}
              placeholder="Nhập mã ưu đãi"
              className="rs-input font-mono uppercase"
            />
            {voucherInput && (
              <button
                type="button"
                onClick={() => setVoucherInput('')}
                className="rs-btn-outline shrink-0"
              >
                Bỏ mã
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            {vouchers.map((v) => {
              const active = voucherInput.trim().toUpperCase() === v.code;
              return (
                <button
                  key={v.code}
                  type="button"
                  onClick={() => setVoucherInput(v.code)}
                  className={cn(
                    'rounded-xl border px-3 py-1.5 text-left transition',
                    active
                      ? 'border-jade-700 bg-jade-50 text-jade-900'
                      : 'border-slate-200 bg-slate-50/70 text-slate-700 hover:border-slate-300'
                  )}
                >
                  <p className="font-mono text-xs font-extrabold">{v.code}</p>
                  <p className="text-[10px] text-slate-500">
                    Đơn từ {formatVnd(v.min_order_amount)}
                    {v.allowed_delivery_method === 'qr_handshake'
                      ? ' · Bàn giao mã QR'
                      : v.allowed_delivery_method === 'delivery'
                        ? ' · Giao hàng'
                        : ' · Mọi hình thức'}
                  </p>
                </button>
              );
            })}
          </div>

          {(quote.voucherError || unknownVoucher) && (
            <p className="rounded-xl bg-amber-50 px-3.5 py-2 text-xs font-medium text-amber-800">
              {quote.voucherError ?? unknownVoucher}
            </p>
          )}
          {quote.discountAmount > 0 && (
            <p className="flex items-center gap-1.5 text-xs font-bold text-emerald-700">
              <CheckCircle2 className="size-4" aria-hidden="true" />
              Đã áp dụng {quote.voucherCode}: giảm -{formatVnd(quote.discountAmount)}!
            </p>
          )}
        </section>
      </div>

      {/* ================= CỘT PHẢI: BẢNG KÊ VÍ ESCROW MINH BẠCH ================= */}
      <aside className="rs-card-pad space-y-4 lg:sticky lg:top-32">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
          <span className="flex size-8 items-center justify-center rounded-xl bg-forest-900 text-white">
            <ShieldCheck className="size-4" aria-hidden="true" />
          </span>
          <div>
            <p className="text-sm font-extrabold text-slate-900">Bảng kê Ví bảo chứng</p>
            <p className="text-[11px] text-slate-500">Minh bạch toàn bộ chi phí trước khi xác nhận</p>
          </div>
        </div>

        <dl className="space-y-2.5 text-sm">
          <div className="flex items-center justify-between text-slate-600">
            <dt>Giá sản phẩm</dt>
            <dd className="font-bold tabular-nums text-slate-900">{formatVnd(quote.itemPrice)}</dd>
          </div>
          <div className="flex items-center justify-between text-slate-600">
            <dt>
              Phí vận chuyển · {deliveryMethod === 'qr_handshake' ? 'Bàn giao qua mã QR' : 'Giao hàng liên kết'}
            </dt>
            <dd className="font-bold tabular-nums text-slate-900">
              {quote.shippingFee === 0 ? (
                <span className="text-emerald-700">0đ</span>
              ) : (
                formatVnd(quote.shippingFee)
              )}
            </dd>
          </div>
          {quote.discountAmount > 0 && (
            <div className="flex items-center justify-between text-emerald-700">
              <dt>Giảm giá ưu đãi · {quote.voucherCode}</dt>
              <dd className="font-bold tabular-nums">-{formatVnd(quote.discountAmount)}</dd>
            </div>
          )}
          <div className="flex items-center justify-between text-xs text-slate-400">
            <dt>Phí bảo chứng nền tảng</dt>
            <dd className="font-semibold tabular-nums">{formatVnd(quote.platformFee)}</dd>
          </div>

          <div className="flex items-baseline justify-between border-t border-slate-200 pt-3">
            <dt className="text-sm font-extrabold text-slate-900">Tổng khóa vào Ví bảo chứng</dt>
            <dd className="text-2xl font-extrabold tabular-nums text-forest-900">
              {formatVnd(quote.escrowTotal)}
            </dd>
          </div>
        </dl>

        {/* Số dư ví hiện tại của người mua */}
        <div
          className={cn(
            'rounded-2xl border p-3.5',
            insufficientFunds
              ? 'border-rose-200 bg-rose-50/70'
              : 'border-jade-100 bg-jade-50/50'
          )}
        >
          <div className="flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1.5 font-bold text-slate-700">
              <Wallet className="size-3.5 text-jade-700" aria-hidden="true" />
              Số dư khả dụng của bạn
            </span>
            <span
              className={cn(
                'text-sm font-extrabold tabular-nums',
                insufficientFunds ? 'text-rose-700' : 'text-forest-900'
              )}
            >
              {formatVnd(walletBalance)}
            </span>
          </div>
          {initialEscrowHeld > 0 && (
            <p className="mt-1 text-[11px] tabular-nums text-slate-500">
              Đang tạm giữ bảo chứng các đơn khác: {formatVnd(initialEscrowHeld)}
            </p>
          )}
          {insufficientFunds && (
            <div className="mt-3 space-y-2">
              <p className="text-xs font-semibold text-rose-700">
                Thiếu {formatVnd(quote.escrowTotal - walletBalance)} để khóa đơn này.
              </p>
              <button
                type="button"
                disabled={topupPending}
                onClick={handleQuickTopup}
                className="rs-btn-accent rs-btn-sm w-full"
              >
                {topupPending ? (
                  <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Plus className="size-3.5" aria-hidden="true" />
                )}
                Nạp thêm 500.000đ vào Ví bảo chứng
              </button>
            </div>
          )}
          {topupNotice && (
            <p className="mt-2 text-xs font-bold text-emerald-700">{topupNotice}</p>
          )}
        </div>

        {isOwnProduct && (
          <div
            role="alert"
            className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50/80 p-3.5"
          >
            <div className="flex items-start gap-2 text-xs font-semibold text-amber-900">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-700" aria-hidden="true" />
              <span>
                Đây là sản phẩm do chính bạn đăng bán. Bạn không thể tự đặt mua sản phẩm của mình.
              </span>
            </div>
            <div className="flex flex-col gap-2">
              <Link
                href={`/products/${product.id}`}
                className="rs-btn-outline rs-btn-sm h-9 w-full justify-center bg-white text-xs font-bold"
              >
                <ArrowLeft className="size-3.5" aria-hidden="true" />
                Quay lại trang sản phẩm
              </Link>
              <button
                type="button"
                disabled={logoutPending}
                onClick={handleLogoutToSwitchAccount}
                className="flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-white px-3 text-xs font-bold text-rose-700 transition hover:bg-rose-50 disabled:opacity-50"
              >
                {logoutPending ? (
                  <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <LogOut className="size-3.5" aria-hidden="true" />
                )}
                Đăng xuất để đổi tài khoản khác
              </button>
            </div>
          </div>
        )}

        {(error || (!isOwnProduct && isUnavailable)) && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700"
          >
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>
              {error ?? 'Sản phẩm đã được người khác chốt đơn hoặc không còn mở bán.'}
            </span>
          </div>
        )}

        <button
          type="button"
          disabled={pending || insufficientFunds || isOwnProduct || isUnavailable}
          onClick={handleConfirmEscrow}
          className="rs-btn-primary h-12 w-full text-sm"
        >
          {pending ? (
            <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
          ) : (
            <ShieldCheck className="size-4" aria-hidden="true" />
          )}
          Xác nhận & Khóa tiền bảo chứng
          <ArrowRight className="size-4" aria-hidden="true" />
        </button>

        <p className="text-center text-[11px] leading-relaxed text-slate-500">
          Tiền được giữ an toàn trong Ví bảo chứng ReSkin — người bán chỉ nhận được sau khi bạn xác nhận nhận hàng hoặc bàn giao trực tiếp qua mã QR.
        </p>

        <Link href={`/products/${product.id}`} className="rs-btn-ghost rs-btn-sm w-full">
          Quay lại chi tiết sản phẩm
        </Link>
      </aside>
    </div>
  );
}
