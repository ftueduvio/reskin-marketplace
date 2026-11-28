'use client';

import { useEffect, useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowRight,
  BadgeCheck,
  CheckCircle2,
  LoaderCircle,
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
import { createEscrowOrderAction, topupDemoWalletAction } from '@/actions/escrow';
import { VOLUME_TIER_LABELS } from '@/lib/marketplace-constants';
import {
  PEER_ACCOUNT_NAME,
  getPrimaryAccountSnapshot,
  isPeerAccountEmail,
  switchPeerAccountClient,
} from '@/lib/peer-account';
import { cn, formatVnd } from '@/lib/utils';
import { PaoProgress } from '@/components/skin-tech/PaoProgress';
import { ProductThumbnail } from '@/components/marketplace/ProductThumbnail';

interface EscrowCheckoutViewProps {
  readonly product: MarketplaceProduct;
  readonly buyerId: string;
  readonly buyerName: string;
  readonly buyerEmail: string | null;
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
  buyerName,
  buyerEmail,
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
  const [primaryName, setPrimaryName] = useState<string>('Tài khoản chính');
  const [error, setError] = useState<string | null>(null);
  const [topupNotice, setTopupNotice] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [topupPending, startTopupTransition] = useTransition();
  const [switchPending, startSwitchTransition] = useTransition();

  useEffect(() => {
    setWalletBalance(initialWalletBalance);
    setError(null);
    setTopupNotice(null);
    const snap = getPrimaryAccountSnapshot();
    if (snap?.fullName) {
      setPrimaryName(snap.fullName);
    }
  }, [initialWalletBalance, buyerId]);

  const isCurrentlyPeer = isPeerAccountEmail(buyerEmail);

  const handleQuickPeerSwitch = () => {
    setError(null);
    startSwitchTransition(async () => {
      const target = isCurrentlyPeer ? 'primary' : 'peer';
      const res = await switchPeerAccountClient(target, {
        id: buyerId,
        fullName: buyerName,
        email: buyerEmail,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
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
      setTopupNotice(res.message ?? 'Đã nạp +500.000đ vào ví Demo.');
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
              alt={product.title}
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
                {product.is_verified && (
                  <span className="rs-chip border-jade-200 bg-jade-50 !py-0.5 text-[11px] text-jade-800">
                    <BadgeCheck className="size-3.5" aria-hidden="true" />
                    Tích Xanh 3 Điểm
                  </span>
                )}
              </div>
              <h2 className="text-base font-extrabold text-slate-900">{product.title}</h2>
              <p className="text-xs text-slate-500 tabular-nums">
                {VOLUME_TIER_LABELS[product.volume_tier]} · Còn {product.remaining_capacity_ml}/
                {product.total_capacity_ml} ml · Người bán:{' '}
                <span className="font-semibold text-slate-700">
                  {product.seller?.full_name ?? 'Thành viên FTU'}
                </span>
              </p>
              <PaoProgress status={pao} className="pt-1" />
            </div>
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
                  Gặp trực tiếp QR Handshake tại ĐH FTU
                </p>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  Khóa trước tiền ví chống bùng hẹn, kiểm tra hàng tận tay rồi quét QR giải ngân tức thì.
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
                  placeholder="Vd: Hôm nay · 16:00"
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
              placeholder="Nhập mã (vd: FREESHIP12)"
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
                      ? ' · QR Handshake'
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
            <p className="text-sm font-extrabold text-slate-900">Bảng kê Ví bảo chứng Escrow</p>
            <p className="text-[11px] text-slate-500">100% đồng bộ công thức PostgreSQL RPC</p>
          </div>
        </div>

        <dl className="space-y-2.5 text-sm">
          <div className="flex items-center justify-between text-slate-600">
            <dt>Giá sản phẩm</dt>
            <dd className="font-bold tabular-nums text-slate-900">{formatVnd(quote.itemPrice)}</dd>
          </div>
          <div className="flex items-center justify-between text-slate-600">
            <dt>
              Phí vận chuyển ({deliveryMethod === 'qr_handshake' ? 'QR Handshake' : 'Liên kết'})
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
              <dt>Giảm giá Voucher ({quote.voucherCode})</dt>
              <dd className="font-bold tabular-nums">-{formatVnd(quote.discountAmount)}</dd>
            </div>
          )}
          <div className="flex items-center justify-between text-xs text-slate-400">
            <dt>Phí bảo chứng nền tảng (người bán chịu khi giải ngân)</dt>
            <dd className="font-semibold tabular-nums">{formatVnd(quote.platformFee)}</dd>
          </div>

          <div className="flex items-baseline justify-between border-t border-slate-200 pt-3">
            <dt className="text-sm font-extrabold text-slate-900">Tổng khóa vào Ví Escrow</dt>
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
              Đang tạm giữ Escrow các đơn khác: {formatVnd(initialEscrowHeld)}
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
                Nạp nhanh +500.000đ vào ví Demo
              </button>
            </div>
          )}
          {topupNotice && (
            <p className="mt-2 text-xs font-bold text-emerald-700">{topupNotice}</p>
          )}
        </div>

        {isOwnProduct && (
          <div
            role="status"
            className="space-y-3 rounded-2xl border border-jade-200 bg-jade-50/70 p-3.5"
          >
            <div className="flex items-start gap-2 text-xs font-semibold text-forest-900">
              <ArrowLeftRight className="mt-0.5 size-4 shrink-0 text-jade-700" aria-hidden="true" />
              <span>
                Bạn đang xem sản phẩm do chính mình đăng bán. Chuyển sang tài khoản đối ứng để đặt mua thử:
              </span>
            </div>
            <button
              type="button"
              disabled={switchPending}
              onClick={handleQuickPeerSwitch}
              className="rs-btn-primary rs-btn-sm h-10 w-full text-xs font-bold"
            >
              {switchPending ? (
                <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <ArrowLeftRight className="size-3.5" aria-hidden="true" />
              )}
              {isCurrentlyPeer
                ? `Quay lại ${primaryName} & Mua ngay`
                : `Chuyển sang ${PEER_ACCOUNT_NAME} & Mua ngay`}
            </button>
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
          Xác nhận & Khóa tiền Escrow
          <ArrowRight className="size-4" aria-hidden="true" />
        </button>

        <p className="text-center text-[11px] leading-relaxed text-slate-500">
          Tiền được đóng băng an toàn trong ví ReSkin — người bán chưa thể rút cho đến khi bạn xác nhận nhận hàng hoặc quét mã QR Handshake.
        </p>

        <Link href={`/products/${product.id}`} className="rs-btn-ghost rs-btn-sm w-full">
          Quay lại chi tiết sản phẩm
        </Link>
      </aside>
    </div>
  );
}
