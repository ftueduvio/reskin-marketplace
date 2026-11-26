'use client';

import { useEffect, useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  FastForward,
  Gavel,
  LoaderCircle,
  Lock,
  MessageCircle,
  Package,
  Percent,
  QrCode,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Tag,
  Truck,
  Wallet,
} from 'lucide-react';
import type {
  DisputeReasonCode,
  OfferDiscountPercent,
  OrderStatus,
} from '@/types/database';
import type { EnrichedOrder, OrdersWorkbenchData } from '@/lib/data/orders';
import {
  acceptSmartOfferAction,
  createSmartOfferAction,
  openDisputeAction,
  releaseEscrowAction,
  sendChatMessageAction,
  simulateExpire24hAction,
  submitOrderReviewAction,
  updateDeliveryStatusAction,
  verifyQrHandshakeAction,
} from '@/actions/escrow';
import { calculateSmartOfferPrices } from '@/lib/domain/escrow';
import { cn, formatVnd } from '@/lib/utils';
import { Modal } from '@/components/ui/Modal';
import { ProductThumbnail } from '@/components/marketplace/ProductThumbnail';
import { ArbitrationPanel } from './ArbitrationPanel';
import { WalletLedgerModal } from './WalletLedgerModal';

interface OrdersWorkbenchProps {
  readonly data: OrdersWorkbenchData;
  readonly initialOrderId: string | null;
  readonly initialProductId: string | null;
  readonly initialTab: FilterTab;
  readonly initialOpenWallet: boolean;
  readonly initialDiscount: OfferDiscountPercent | null;
}

export type FilterTab = 'all' | 'locked' | 'inspection' | 'disputed' | 'completed';

const FILTER_TABS: readonly { id: FilterTab; label: string }[] = [
  { id: 'all', label: 'Tất cả' },
  { id: 'locked', label: 'Đang khóa Escrow' },
  { id: 'inspection', label: 'Thẩm định 24h' },
  { id: 'disputed', label: 'Tranh chấp' },
  { id: 'completed', label: 'Hoàn tất' },
];

const STATUS_META: Record<OrderStatus, { label: string; tone: string }> = {
  escrow_locked: { label: 'Đã khóa Escrow', tone: 'border-jade-200 bg-jade-50 text-jade-800' },
  shipping: { label: 'Đang giao hàng', tone: 'border-sky-200 bg-sky-50 text-sky-800' },
  meetup_scheduled: { label: 'Chờ QR Handshake', tone: 'border-forest-200 bg-forest-50 text-forest-900' },
  inspection_24h: { label: 'Thẩm định 24h', tone: 'border-amber-200 bg-amber-50 text-amber-900' },
  completed: { label: 'Đã giải ngân', tone: 'border-emerald-200 bg-emerald-50 text-emerald-800' },
  disputed: { label: 'Đang tranh chấp', tone: 'border-rose-200 bg-rose-50 text-rose-700' },
  refunded: { label: 'Đã hoàn tiền', tone: 'border-slate-200 bg-slate-100 text-slate-600' },
};

const BUYER_QUICK_TEMPLATES = [
  'Ship nội thành Hà Nội được không bạn? Phí 16k đúng không?',
  'Có thể gặp trực tiếp QR Handshake ở cổng FTU lúc 12h không?',
  'Cho mình xem thêm ảnh soi đèn flash / mã lô được không?',
  'Mình gửi đề xuất trả giá nhanh, bạn xem có OK không nhé!',
  'OK mình chốt đơn qua Ví Escrow ReSkin luôn nhé!',
] as const;

const SELLER_QUICK_TEMPLATES = [
  'Ship liên kết toàn Hà Nội phí 16k (đã gồm bảo chứng 24h) nha bạn.',
  'Mình rảnh hôm nay từ 12h–14h ở sảnh Thư viện ĐH FTU nhé!',
  'Đang có bạn hỏi món này, bạn chốt sớm qua Ví Escrow để giữ slot nha.',
  'Đã thấy tiền khóa bảo chứng an toàn. Mình đang đóng gói kỹ 5 lớp!',
] as const;

const REVIEW_TAG_OPTIONS = [
  '#HàngĐúngMôTả',
  '#GóiKỹ5Lớp',
  '#ChuẩnBillMall',
  '#GiaoĐúngHẹnFTU',
] as const;

const OBJECTIVE_DISPUTE_REASONS: readonly { code: DisputeReasonCode; label: string; hint: string }[] = [
  {
    code: 'broken_leaking',
    label: 'Hàng vỡ / rò rỉ do vận chuyển',
    hint: 'Lỗi khách quan kiểm chứng được qua ảnh mở hộp.',
  },
  {
    code: 'fake_batch_mismatch',
    label: 'Batch code không khớp hóa đơn (nghi hàng giả)',
    hint: 'Mã lô dưới đáy chai sai khác so với hóa đơn Mall người bán đăng.',
  },
  {
    code: 'volume_deficit_30',
    label: 'Dung tích thực tế hụt >30% so với ảnh soi đèn flash',
    hint: 'So sánh trực tiếp ảnh soi flash khi nhận hàng với ảnh niêm yết.',
  },
];

function getStepIndex(status: OrderStatus): number {
  switch (status) {
    case 'escrow_locked':
    case 'meetup_scheduled':
      return 1;
    case 'shipping':
      return 2;
    case 'inspection_24h':
    case 'disputed':
      return 3;
    case 'completed':
    case 'refunded':
      return 4;
  }
}

/** Đồng hồ đếm ngược 24:00:00 cho cửa sổ thẩm định */
function InspectionCountdown({ deadlineIso }: { deadlineIso: string | null }) {
  const [remainingSec, setRemainingSec] = useState<number>(() => {
    if (!deadlineIso) return 24 * 3600;
    return Math.max(0, Math.floor((new Date(deadlineIso).getTime() - Date.now()) / 1000));
  });

  useEffect(() => {
    if (!deadlineIso) return;
    const tick = () => {
      setRemainingSec(Math.max(0, Math.floor((new Date(deadlineIso).getTime() - Date.now()) / 1000)));
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [deadlineIso]);

  const hrs = String(Math.floor(remainingSec / 3600)).padStart(2, '0');
  const mins = String(Math.floor((remainingSec % 3600) / 60)).padStart(2, '0');
  const secs = String(remainingSec % 60).padStart(2, '0');

  return (
    <span className="font-mono text-lg font-extrabold tracking-wider tabular-nums text-amber-950">
      {hrs}:{mins}:{secs}
    </span>
  );
}

/** Ma trận QR trực quan sinh quyết định từ mã token */
function VisualQrBox({ token }: { token: string }) {
  const cells = useMemo(() => {
    const grid: boolean[] = [];
    let seed = 0;
    for (let i = 0; i < token.length; i += 1) seed = (seed * 31 + token.charCodeAt(i)) >>> 0;
    for (let r = 0; r < 9; r += 1) {
      for (let c = 0; c < 9; c += 1) {
        const corner = (r < 3 && c < 3) || (r < 3 && c > 5) || (r > 5 && c < 3);
        if (corner) {
          grid.push(!(r === 1 && c === 1) && !(r === 1 && c === 7) && !(r === 7 && c === 1));
        } else {
          seed = (seed * 1664525 + 1013904223) >>> 0;
          grid.push((seed & 1) === 1);
        }
      }
    }
    return grid;
  }, [token]);

  return (
    <svg viewBox="0 0 90 90" className="size-28 rounded-xl bg-white p-2 ring-1 ring-slate-200" aria-label={`Mã QR ${token}`}>
      {cells.map((filled, idx) => {
        if (!filled) return null;
        const r = Math.floor(idx / 9);
        const c = idx % 9;
        return <rect key={idx} x={c * 10} y={r * 10} width={8.5} height={8.5} rx={1.5} fill="#1B4332" />;
      })}
    </svg>
  );
}

export function OrdersWorkbench({
  data,
  initialOrderId,
  initialProductId,
  initialTab,
  initialOpenWallet,
  initialDiscount,
}: OrdersWorkbenchProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<FilterTab>(
    data.isAdmin && data.orders.some((o) => o.status === 'disputed') ? 'disputed' : initialTab
  );
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(
    initialOrderId ?? data.orders[0]?.id ?? null
  );
  const [activeProductId, setActiveProductId] = useState<string | null>(
    initialProductId ??
      data.orders.find((o) => o.id === (initialOrderId ?? data.orders[0]?.id))?.product_id ??
      Object.keys(data.productsById)[0] ??
      null
  );
  const [walletOpen, setWalletOpen] = useState<boolean>(initialOpenWallet);
  const [disputeModalOpen, setDisputeModalOpen] = useState(false);

  // Inputs
  const [qrInput, setQrInput] = useState('');
  const [chatInput, setChatInput] = useState('');
  const [chatFilteredAlert, setChatFilteredAlert] = useState(false);
  const [disputeReason, setDisputeReason] = useState<DisputeReasonCode>('volume_deficit_30');
  const [disputeDesc, setDisputeDesc] = useState('');
  const [selectedReviewTags, setSelectedReviewTags] = useState<string[]>(['#HàngĐúngMôTả', '#ChuẩnBillMall']);
  const [reviewComment, setReviewComment] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  // Đồng bộ lựa chọn đơn khi đổi vai demo hoặc vừa tạo đơn mới
  useEffect(() => {
    if (initialOrderId && data.orders.some((o) => o.id === initialOrderId)) {
      setSelectedOrderId(initialOrderId);
    } else if (!selectedOrderId || !data.orders.some((o) => o.id === selectedOrderId)) {
      setSelectedOrderId(data.orders[0]?.id ?? null);
    }
  }, [data.orders, initialOrderId, selectedOrderId]);

  const filteredOrders = useMemo(() => {
    return data.orders.filter((o) => {
      switch (activeTab) {
        case 'locked':
          return o.status === 'escrow_locked' || o.status === 'shipping' || o.status === 'meetup_scheduled';
        case 'inspection':
          return o.status === 'inspection_24h';
        case 'disputed':
          return o.status === 'disputed';
        case 'completed':
          return o.status === 'completed' || o.status === 'refunded';
        case 'all':
        default:
          return true;
      }
    });
  }, [data.orders, activeTab]);

  const selectedOrder: EnrichedOrder | null =
    data.orders.find((o) => o.id === selectedOrderId) ?? filteredOrders[0] ?? null;

  // Sản phẩm hiện đang chat/thương lượng (ưu tiên từ query productId nếu chưa có đơn, hoặc theo đơn đang chọn)
  const chatProductId = initialProductId && !initialOrderId ? initialProductId : (selectedOrder?.product_id ?? activeProductId);
  const chatProduct = chatProductId ? data.productsById[chatProductId] ?? null : null;

  const threadMessages = useMemo(() => {
    if (!chatProductId) return [];
    return data.messages.filter((m) => m.product_id === chatProductId);
  }, [data.messages, chatProductId]);

  const productOffers = useMemo(() => {
    if (!chatProductId) return [];
    return data.offers.filter((f) => f.product_id === chatProductId);
  }, [data.offers, chatProductId]);

  const isSellerOfChatProduct = chatProduct?.seller_id === data.activeUserId;
  const chatPartnerId = useMemo(() => {
    if (selectedOrder && selectedOrder.product_id === chatProductId) {
      return selectedOrder.buyer_id === data.activeUserId
        ? selectedOrder.seller_id
        : selectedOrder.buyer_id;
    }
    if (!chatProduct) return null;
    if (chatProduct.seller_id !== data.activeUserId) return chatProduct.seller_id;
    const otherMsg = threadMessages.find((m) => m.sender_id !== data.activeUserId);
    const otherOffer = productOffers.find((f) => f.buyer_id !== data.activeUserId);
    return otherOffer?.buyer_id ?? otherMsg?.sender_id ?? '11111111-1111-4111-8111-111111111111';
  }, [selectedOrder, chatProductId, chatProduct, data.activeUserId, threadMessages, productOffers]);

  const runAction = (
    fn: () => Promise<{ ok: true; message?: string } | { ok: false; error: string }>,
    onSuccess?: () => void
  ) => {
    setFeedback(null);
    startTransition(async () => {
      const res = await fn();
      if (!res.ok) {
        setFeedback({ type: 'err', text: res.error });
        return;
      }
      if (res.message) setFeedback({ type: 'ok', text: res.message });
      onSuccess?.();
      router.refresh();
    });
  };

  const handleSendChat = (textToSend?: string) => {
    const content = (textToSend ?? chatInput).trim();
    if (!content || !chatProductId || !chatPartnerId) return;
    setChatFilteredAlert(false);
    startTransition(async () => {
      const res = await sendChatMessageAction({
        productId: chatProductId,
        receiverId: chatPartnerId,
        content,
      });
      if (!res.ok) {
        setFeedback({ type: 'err', text: res.error });
        return;
      }
      setChatInput('');
      if (res.data.wasFiltered) setChatFilteredAlert(true);
      router.refresh();
    });
  };

  const handleSendOffer = (discountPercent: OfferDiscountPercent) => {
    if (!chatProduct) return;
    runAction(() =>
      createSmartOfferAction({
        productId: chatProduct.id,
        sellerId: chatProduct.seller_id,
        discountPercent,
      })
    );
  };

  const handleAcceptOffer = (offerId: string) => {
    setFeedback(null);
    startTransition(async () => {
      const res = await acceptSmartOfferAction(offerId, 'qr_handshake');
      if (!res.ok) {
        setFeedback({ type: 'err', text: res.error });
        return;
      }
      setSelectedOrderId(res.data.orderId);
      setFeedback({ type: 'ok', text: res.message ?? 'Đã chốt giá & khóa bảo chứng!' });
      router.refresh();
    });
  };

  const handleOpenDispute = () => {
    if (!selectedOrder) return;
    runAction(
      () =>
        openDisputeAction({
          orderId: selectedOrder.id,
          reasonCode: disputeReason,
          description:
            disputeDesc.trim() ||
            'Sản phẩm nhận thực tế không đúng với ảnh soi đèn flash / chứng từ ban đầu.',
          evidenceUrls: ['disputes/photo-unboxing-1.webp', 'disputes/flash-check-2.webp'],
        }),
      () => {
        setDisputeModalOpen(false);
        setDisputeDesc('');
      }
    );
  };

  const disputedOrders = data.orders.filter((o) => o.status === 'disputed');
  const smartOfferOptions = chatProduct ? calculateSmartOfferPrices(chatProduct.price) : [];

  return (
    <div className="space-y-6">
      {/* Thanh tab lọc + Nút mở Ngăn kéo Ví Escrow */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="inline-flex flex-wrap gap-1 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xs"
          role="tablist"
        >
          {FILTER_TABS.map((t) => {
            const count =
              t.id === 'all'
                ? data.orders.length
                : t.id === 'disputed'
                  ? disputedOrders.length
                  : data.orders.filter((o) =>
                      t.id === 'locked'
                        ? ['escrow_locked', 'shipping', 'meetup_scheduled'].includes(o.status)
                        : t.id === 'inspection'
                          ? o.status === 'inspection_24h'
                          : ['completed', 'refunded'].includes(o.status)
                    ).length;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(t.id)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition',
                  active ? 'bg-forest-900 text-white' : 'text-slate-600 hover:bg-slate-50'
                )}
              >
                {t.id === 'disputed' && <Gavel className="size-3.5" aria-hidden="true" />}
                {t.label}
                <span
                  className={cn(
                    'rounded-full px-1.5 py-0.5 text-[10px] tabular-nums',
                    active ? 'bg-white/15 text-white' : 'bg-slate-100 text-slate-600'
                  )}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setWalletOpen(true)}
          className="rs-btn-outline border-jade-200 bg-white text-forest-900 hover:bg-jade-50"
        >
          <Wallet className="size-4 text-jade-700" aria-hidden="true" />
          <span>
            Ví Escrow: <strong className="tabular-nums">{formatVnd(data.walletBalance)}</strong>
            {data.escrowHeldBalance > 0 && (
              <span className="ml-1.5 rounded-md bg-amber-100 px-1.5 py-0.5 text-[11px] font-bold tabular-nums text-amber-900">
                Khóa {formatVnd(data.escrowHeldBalance)}
              </span>
            )}
          </span>
        </button>
      </div>

      {feedback && (
        <p
          role={feedback.type === 'err' ? 'alert' : 'status'}
          className={cn(
            'flex items-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold',
            feedback.type === 'err'
              ? 'border border-rose-200 bg-rose-50 text-rose-700'
              : 'border border-emerald-200 bg-emerald-50 text-emerald-800'
          )}
        >
          {feedback.type === 'err' ? (
            <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
          )}
          {feedback.text}
        </p>
      )}

      {/* Bảng Trọng tài ReSkin khi chọn tab Tranh chấp hoặc ở vai Trọng tài */}
      {(activeTab === 'disputed' || data.isAdmin) && (
        <ArbitrationPanel disputedOrders={disputedOrders} isAdmin={data.isAdmin} />
      )}

      {/* Danh sách chọn nhanh đơn hàng (nếu có >= 1 đơn) */}
      {filteredOrders.length > 0 && (
        <div className="scrollbar-none flex gap-2.5 overflow-x-auto pb-1">
          {filteredOrders.map((order) => {
            const active = selectedOrder?.id === order.id;
            const meta = STATUS_META[order.status];
            return (
              <button
                key={order.id}
                type="button"
                onClick={() => {
                  setSelectedOrderId(order.id);
                  setActiveProductId(order.product_id);
                }}
                className={cn(
                  'flex min-w-[240px] shrink-0 items-center gap-3 rounded-2xl border p-3 text-left transition',
                  active
                    ? 'border-forest-900 bg-forest-50/70 ring-1 ring-forest-900'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                )}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-extrabold text-forest-900">
                      {order.order_code}
                    </span>
                    <span className={cn('rs-chip !px-2 !py-0 text-[10px]', meta.tone)}>
                      {meta.label}
                    </span>
                  </div>
                  <p className="mt-1 truncate text-xs font-bold text-slate-900">
                    {order.product?.title ?? 'Đơn mỹ phẩm'}
                  </p>
                  <p className="mt-0.5 text-[11px] font-semibold tabular-nums text-slate-500">
                    {formatVnd(order.escrow_total)} ·{' '}
                    {order.delivery_method === 'qr_handshake' ? 'QR 0đ ship' : 'Giao hàng 16k'}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* ================= BỐ CỤC 2 CỘT CHÍNH: ĐƠN HÀNG ESCROW & CHAT / SMART OFFER ================= */}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        {/* CỘT TRÁI: TIẾN TRÌNH ĐƠN HÀNG & HÀNH ĐỘNG THEO VAI TRÒ */}
        <div className="space-y-4">
          {selectedOrder ? (
            <section className="rs-card-pad space-y-5">
              {/* Header đơn hàng */}
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                <div className="flex items-center gap-3">
                  {selectedOrder.product && (
                    <ProductThumbnail
                      src={selectedOrder.product.cover_photo_url}
                      alt={selectedOrder.product.title}
                      brand={selectedOrder.product.brand}
                      categorySlug={selectedOrder.product.category_slug}
                      productCategory={selectedOrder.product.product_category}
                      className="size-16 shrink-0 rounded-xl border border-slate-100"
                    />
                  )}
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-mono text-lg font-extrabold text-forest-900">
                        Đơn mua · {selectedOrder.order_code}
                      </h2>
                      <span className={cn('rs-chip', STATUS_META[selectedOrder.status].tone)}>
                        {STATUS_META[selectedOrder.status].label}
                      </span>
                    </div>
                    <p className="mt-0.5 text-sm font-bold text-slate-900">
                      {selectedOrder.product?.title ?? 'Sản phẩm mỹ phẩm'}
                    </p>
                    <p className="text-xs text-slate-500">
                      Mua: <strong>{selectedOrder.buyerName}</strong> · Bán:{' '}
                      <strong>{selectedOrder.sellerName}</strong>
                    </p>
                  </div>
                </div>

                <div className="text-right">
                  <p className="text-[11px] uppercase tracking-wider text-slate-400">Khóa Escrow</p>
                  <p className="text-xl font-extrabold tabular-nums text-forest-900">
                    {formatVnd(selectedOrder.escrow_total)}
                  </p>
                </div>
              </div>

              {/* Thanh tiến trình 4 bước (Màn 09) */}
              <ol className="grid grid-cols-4 gap-2" aria-label="Tiến trình giao dịch">
                {['Khóa Escrow', 'Giao nhận', 'Thẩm định 24h', 'Giải ngân'].map((label, idx) => {
                  const stepNum = idx + 1;
                  const currentStep = getStepIndex(selectedOrder.status);
                  const done = currentStep > stepNum || selectedOrder.status === 'completed';
                  const active = currentStep === stepNum && selectedOrder.status !== 'completed';
                  return (
                    <li
                      key={label}
                      className={cn(
                        'rounded-xl border px-2.5 py-2 text-center text-[11px] font-bold transition',
                        done
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                          : active
                            ? 'border-forest-900 bg-forest-900 text-white'
                            : 'border-slate-200 bg-slate-50 text-slate-400'
                      )}
                    >
                      <span className="tabular-nums">{stepNum}.</span> {label}
                    </li>
                  );
                })}
              </ol>

              {/* KHU VỰC 1: QR HANDSHAKE (0đ ship) */}
              {selectedOrder.delivery_method === 'qr_handshake' &&
                selectedOrder.status === 'meetup_scheduled' && (
                  <div className="space-y-4 rounded-2xl border border-jade-200 bg-gradient-to-br from-jade-50/70 to-forest-50/70 p-5">
                    <div className="flex items-center gap-2 text-sm font-extrabold text-forest-900">
                      <QrCode className="size-5 text-jade-700" aria-hidden="true" />
                      Bàn giao trực tiếp QR Handshake (0đ ship)
                    </div>
                    <p className="text-xs text-slate-600">
                      Điểm hẹn: <strong className="text-slate-900">{selectedOrder.meetup_location}</strong>
                    </p>

                    {selectedOrder.buyer_id === data.activeUserId ? (
                      <div className="flex flex-col items-center gap-4 rounded-2xl border border-white bg-white p-4 shadow-xs sm:flex-row">
                        <VisualQrBox token={selectedOrder.qr_handshake_token ?? '000000'} />
                        <div className="flex-1 text-center sm:text-left">
                          <p className="text-xs font-bold uppercase tracking-wider text-jade-700">
                            Mã xác nhận 6 số của người mua
                          </p>
                          <p className="mt-1 font-mono text-3xl font-extrabold tracking-[0.22em] tabular-nums text-forest-900">
                            {(selectedOrder.qr_handshake_token ?? '------').slice(-6)}
                          </p>
                          <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
                            Kiểm tra đúng sản phẩm tại điểm hẹn, sau đó đưa mã này cho người bán nhập/quét để giải ngân ngay. (Gợi ý demo: chuyển vai sang{' '}
                            <strong>{selectedOrder.sellerName}</strong> trên Navbar để nhập mã này!)
                          </p>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-3 rounded-2xl border border-white bg-white p-4 shadow-xs">
                        <p className="text-xs font-bold text-slate-800">
                          Vai Người bán: Nhập mã xác nhận 6 số từ màn hình người mua để nhận tiền ngay
                        </p>
                        <div className="flex flex-col gap-2 sm:flex-row">
                          <input
                            value={qrInput}
                            onChange={(e) => setQrInput(e.target.value.toUpperCase())}
                            placeholder="Nhập mã 6 ký tự (vd: 482916)"
                            className="rs-input font-mono text-base font-bold tracking-widest uppercase sm:flex-1"
                          />
                          <button
                            type="button"
                            disabled={pending || qrInput.trim().length < 4}
                            onClick={() =>
                              runAction(
                                () =>
                                  verifyQrHandshakeAction({
                                    orderId: selectedOrder.id,
                                    token: qrInput,
                                  }),
                                () => setQrInput('')
                              )
                            }
                            className="rs-btn-primary shrink-0"
                          >
                            {pending ? (
                              <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                            ) : (
                              <Check className="size-4" aria-hidden="true" />
                            )}
                            Xác nhận đã giao & Giải ngân ngay
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

              {/* KHU VỰC 2: GIAO HÀNG LIÊN KẾT (escrow_locked / shipping) */}
              {selectedOrder.delivery_method === 'delivery' &&
                (selectedOrder.status === 'escrow_locked' || selectedOrder.status === 'shipping') && (
                  <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <p className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
                        <Truck className="size-4 text-jade-700" aria-hidden="true" />
                        {selectedOrder.status === 'escrow_locked'
                          ? 'Tiền đã khóa an toàn — Chờ người bán đóng gói'
                          : 'Đơn hàng đang trên đường giao đến bạn'}
                      </p>
                    </div>
                    <p className="text-xs text-slate-600">
                      Địa chỉ giao: <strong>{selectedOrder.shipping_address}</strong>
                    </p>

                    <div className="flex flex-wrap gap-2 pt-1">
                      {selectedOrder.status === 'escrow_locked' &&
                        (selectedOrder.seller_id === data.activeUserId || data.isAdmin) && (
                          <button
                            type="button"
                            disabled={pending}
                            onClick={() =>
                              runAction(() =>
                                updateDeliveryStatusAction({
                                  orderId: selectedOrder.id,
                                  action: 'ship',
                                })
                              )
                            }
                            className="rs-btn-primary"
                          >
                            <Package className="size-4" aria-hidden="true" />
                            Xác nhận gửi hàng
                          </button>
                        )}
                      {selectedOrder.status === 'shipping' && (
                        <button
                          type="button"
                          disabled={pending}
                          onClick={() =>
                            runAction(() =>
                              updateDeliveryStatusAction({
                                orderId: selectedOrder.id,
                                action: 'deliver',
                              })
                            )
                          }
                          className="rs-btn-accent"
                        >
                          <CheckCircle2 className="size-4" aria-hidden="true" />
                          Xác nhận đã giao (Mở 24h thẩm định)
                        </button>
                      )}
                      {selectedOrder.status === 'escrow_locked' &&
                        selectedOrder.buyer_id === data.activeUserId && (
                          <p className="text-xs italic text-slate-500">
                            Gợi ý demo: Chuyển vai trên Navbar sang <strong>{selectedOrder.sellerName}</strong> để bấm “Xác nhận gửi hàng”.
                          </p>
                        )}
                    </div>
                  </div>
                )}

              {/* KHU VỰC 3: CỬA SỔ THẨM ĐỊNH 24 GIỜ (Màn 09) */}
              {selectedOrder.status === 'inspection_24h' && (
                <div className="space-y-4 rounded-2xl border border-amber-300/80 bg-gradient-to-br from-amber-50 to-orange-50/60 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <Clock className="size-5 text-amber-700" aria-hidden="true" />
                      <div>
                        <p className="text-sm font-extrabold text-amber-950">
                          Cửa sổ thẩm định 24 giờ đang mở
                        </p>
                        <p className="text-xs text-amber-900/80">
                          Đối chiếu batch code, mùi hương, kết cấu và soi đèn flash dung tích trước khi giải ngân.
                        </p>
                      </div>
                    </div>
                    <div className="rounded-xl border border-amber-200 bg-white px-3.5 py-2 text-right">
                      <p className="text-[10px] font-bold uppercase text-amber-700">Tự giải ngân sau</p>
                      <InspectionCountdown deadlineIso={selectedOrder.inspection_deadline_at} />
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2.5">
                    {(selectedOrder.buyer_id === data.activeUserId || data.isAdmin) && (
                      <>
                        <button
                          type="button"
                          disabled={pending}
                          onClick={() => runAction(() => releaseEscrowAction(selectedOrder.id))}
                          className="rs-btn-primary flex-1"
                        >
                          <CheckCircle2 className="size-4" aria-hidden="true" />
                          Đã kiểm tra & Giải ngân cho người bán
                        </button>
                        <button
                          type="button"
                          disabled={pending}
                          onClick={() => setDisputeModalOpen(true)}
                          className="rs-btn-danger"
                        >
                          <ShieldAlert className="size-4" aria-hidden="true" />
                          Khiếu nại hàng lỗi / Sai mô tả
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() => runAction(() => simulateExpire24hAction(selectedOrder.id))}
                      className="rs-btn-outline rs-btn-sm border-amber-300 bg-white text-amber-900 hover:bg-amber-100"
                    >
                      <FastForward className="size-3.5" aria-hidden="true" />
                      Tua nhanh hết 24h (Demo)
                    </button>
                  </div>
                </div>
              )}

              {/* KHU VỰC 4: ĐƠN HOÀN TẤT + ĐÁNH GIÁ TAG TÍN NHIỆM */}
              {selectedOrder.status === 'completed' && (
                <div className="space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4">
                  <p className="flex items-center gap-2 text-sm font-extrabold text-emerald-900">
                    <CheckCircle2 className="size-5 text-emerald-600" aria-hidden="true" />
                    Giao dịch hoàn tất! Người bán đã nhận{' '}
                    <span className="tabular-nums">
                      {formatVnd(selectedOrder.item_price - selectedOrder.platform_fee)}
                    </span>
                  </p>

                  {selectedOrder.buyer_id === data.activeUserId && !selectedOrder.review && (
                    <div className="space-y-2.5 rounded-xl border border-emerald-200/70 bg-white p-3.5">
                      <p className="text-xs font-bold text-slate-800">
                        Gắn tag đánh giá tín nhiệm cho {selectedOrder.sellerName}:
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {REVIEW_TAG_OPTIONS.map((tag) => {
                          const on = selectedReviewTags.includes(tag);
                          return (
                            <button
                              key={tag}
                              type="button"
                              onClick={() =>
                                setSelectedReviewTags((prev) =>
                                  on ? prev.filter((t) => t !== tag) : [...prev, tag]
                                )
                              }
                              className={cn(
                                'rs-chip cursor-pointer transition',
                                on
                                  ? 'border-forest-900 bg-forest-900 text-white'
                                  : 'border-slate-200 bg-slate-50 text-slate-600'
                              )}
                            >
                              <Tag className="size-3" aria-hidden="true" />
                              {tag}
                            </button>
                          );
                        })}
                      </div>
                      <div className="flex gap-2">
                        <input
                          value={reviewComment}
                          onChange={(e) => setReviewComment(e.target.value)}
                          placeholder="Nhận xét ngắn (tùy chọn)..."
                          className="rs-input !py-2 text-xs"
                        />
                        <button
                          type="button"
                          disabled={pending || selectedReviewTags.length === 0}
                          onClick={() =>
                            runAction(() =>
                              submitOrderReviewAction({
                                orderId: selectedOrder.id,
                                sellerId: selectedOrder.seller_id,
                                tags: selectedReviewTags,
                                comment: reviewComment.trim() || undefined,
                              })
                            )
                          }
                          className="rs-btn-primary rs-btn-sm shrink-0"
                        >
                          Gửi đánh giá
                        </button>
                      </div>
                    </div>
                  )}

                  {selectedOrder.review && (
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-emerald-800">
                      <span className="font-semibold">Đã đánh giá:</span>
                      {selectedOrder.review.tags.map((t) => (
                        <span key={t} className="rs-chip border-emerald-200 bg-white text-emerald-800">
                          {t}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Chi tiết dòng tiền đơn */}
              <div className="grid grid-cols-2 gap-2 rounded-xl border border-slate-100 bg-slate-50/70 p-3 text-xs sm:grid-cols-4">
                <div>
                  <p className="text-slate-400">Tiền hàng</p>
                  <p className="font-bold tabular-nums text-slate-900">
                    {formatVnd(selectedOrder.item_price)}
                  </p>
                </div>
                <div>
                  <p className="text-slate-400">Phí ship</p>
                  <p className="font-bold tabular-nums text-slate-900">
                    {formatVnd(selectedOrder.shipping_fee)}
                  </p>
                </div>
                <div>
                  <p className="text-slate-400">Giảm voucher</p>
                  <p className="font-bold tabular-nums text-emerald-700">
                    -{formatVnd(selectedOrder.discount_amount)}
                  </p>
                </div>
                <div>
                  <p className="text-slate-400">Phí sàn bảo chứng</p>
                  <p className="font-bold tabular-nums text-slate-700">
                    {formatVnd(selectedOrder.platform_fee)}
                  </p>
                </div>
              </div>
            </section>
          ) : (
            <section className="rs-card-pad flex flex-col items-center gap-3 py-14 text-center">
              <span className="flex size-12 items-center justify-center rounded-2xl bg-forest-50 text-forest-900">
                <Lock className="size-6" aria-hidden="true" />
              </span>
              <h2 className="text-base font-extrabold text-slate-900">Chưa có đơn hàng bảo chứng nào</h2>
              <p className="max-w-sm text-xs leading-relaxed text-slate-500">
                Bạn có thể thương lượng giá nhanh (-10% / -15% / -20%) ở khung Chat bên phải hoặc chọn một sản phẩm trên sàn để đặt mua bảo chứng Escrow.
              </p>
              <Link href="/" className="rs-btn-primary">
                Khám phá mỹ phẩm ngay
              </Link>
            </section>
          )}
        </div>

        {/* ================= CỘT PHẢI: KHUNG CHAT REALTIME & SMART OFFER ================= */}
        <section className="rs-card flex flex-col overflow-hidden" aria-label="Chat giao dịch & Smart Offer">
          {/* Header sản phẩm đang trao đổi */}
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/70 px-4 py-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <MessageCircle className="size-4 shrink-0 text-jade-700" aria-hidden="true" />
              <div className="min-w-0">
                <p className="truncate text-xs font-extrabold text-slate-900">
                  {chatProduct ? `${chatProduct.brand} · ${chatProduct.title}` : 'Chat bảo chứng ReSkin'}
                </p>
                <p className="text-[11px] text-slate-500">
                  AI tự lọc & che SĐT / Zalo / Facebook để chống giao dịch chui
                </p>
              </div>
            </div>
            {chatProduct && (
              <span className="shrink-0 text-xs font-extrabold tabular-nums text-forest-900">
                {formatVnd(chatProduct.price)}
              </span>
            )}
          </div>

          {/* Luồng tin nhắn & Thẻ Smart Offer */}
          <div className="max-h-[380px] min-h-[260px] flex-1 space-y-3 overflow-y-auto p-4">
            {threadMessages.length === 0 ? (
              <p className="py-10 text-center text-xs text-slate-400">
                Bắt đầu trao đổi bằng tin mẫu 1 chạm hoặc gửi đề xuất trả giá nhanh bên dưới.
              </p>
            ) : (
              threadMessages.map((msg) => {
                const mine = msg.sender_id === data.activeUserId;
                const linkedOffer = msg.offer_id
                  ? productOffers.find((f) => f.id === msg.offer_id) ?? null
                  : null;

                return (
                  <div key={msg.id} className={cn('flex flex-col', mine ? 'items-end' : 'items-start')}>
                    {linkedOffer ? (
                      <div className="w-full max-w-[88%] rounded-2xl border border-jade-200 bg-jade-50/60 p-3.5 shadow-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1 text-[11px] font-extrabold uppercase text-jade-800">
                            <Percent className="size-3.5" aria-hidden="true" />
                            Smart Offer (-{linkedOffer.discount_percent}%)
                          </span>
                          <span
                            className={cn(
                              'rs-chip !py-0 text-[10px]',
                              linkedOffer.status === 'accepted'
                                ? 'border-emerald-200 bg-emerald-100 text-emerald-800'
                                : linkedOffer.status === 'pending'
                                  ? 'border-amber-200 bg-amber-50 text-amber-800'
                                  : 'border-slate-200 bg-slate-100 text-slate-500'
                            )}
                          >
                            {linkedOffer.status === 'pending'
                              ? 'Đang chờ duyệt'
                              : linkedOffer.status === 'accepted'
                                ? 'Đã chốt đơn'
                                : 'Hết hiệu lực'}
                          </span>
                        </div>
                        <p className="mt-1.5 text-lg font-extrabold tabular-nums text-forest-900">
                          {formatVnd(linkedOffer.offered_price)}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-600">{msg.content}</p>

                        {linkedOffer.status === 'pending' &&
                          linkedOffer.seller_id === data.activeUserId && (
                            <button
                              type="button"
                              disabled={pending}
                              onClick={() => handleAcceptOffer(linkedOffer.id)}
                              className="rs-btn-primary rs-btn-sm mt-3 w-full"
                            >
                              {pending ? (
                                <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
                              ) : (
                                <ShieldCheck className="size-3.5" aria-hidden="true" />
                              )}
                              Chấp nhận giá & Khóa đơn ngay
                            </button>
                          )}
                      </div>
                    ) : (
                      <div
                        className={cn(
                          'max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed',
                          mine
                            ? 'rounded-br-sm bg-forest-900 text-white'
                            : 'rounded-bl-sm border border-slate-200/80 bg-slate-50 text-slate-800'
                        )}
                      >
                        <p>{msg.content}</p>
                        {msg.is_filtered && (
                          <p
                            className={cn(
                              'mt-1.5 flex items-center gap-1 text-[10px] font-bold',
                              mine ? 'text-amber-200' : 'text-amber-700'
                            )}
                          >
                            <ShieldAlert className="size-3" aria-hidden="true" />
                            Đã ẩn SĐT/link ngoài để bảo vệ giao dịch bảo chứng
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {chatFilteredAlert && (
            <div className="border-t border-amber-200 bg-amber-50 px-4 py-2 text-[11px] font-semibold text-amber-900">
              🛡️ Hệ thống đã tự động ẩn thông tin liên hệ ngoài sàn (SĐT / Zalo / Facebook) để giữ quyền bảo chứng Escrow cho bạn.
            </div>
          )}

          {/* Thanh Smart Offer -10% / -15% / -20% cho người mua */}
          {chatProduct && chatProduct.status === 'available' && !isSellerOfChatProduct && (
            <div className="border-t border-slate-100 bg-jade-50/40 px-4 py-2.5">
              <p className="mb-1.5 flex items-center gap-1 text-[11px] font-bold text-forest-900">
                <Sparkles className="size-3.5 text-jade-700" aria-hidden="true" />
                Trả giá nhanh 1 chạm (khóa tối đa -20%)
              </p>
              <div className="grid grid-cols-3 gap-1.5">
                {smartOfferOptions.map((opt) => (
                  <button
                    key={opt.discountPercent}
                    type="button"
                    disabled={pending}
                    onClick={() => handleSendOffer(opt.discountPercent)}
                    className={cn(
                      'rounded-xl border px-2 py-1.5 text-center transition',
                      initialDiscount === opt.discountPercent
                        ? 'border-forest-900 bg-forest-900 text-white'
                        : 'border-jade-200 bg-white text-slate-800 hover:border-jade-700 hover:bg-jade-50'
                    )}
                  >
                    <span className="block text-[10px] font-extrabold">{opt.label}</span>
                    <span className="block text-xs font-extrabold tabular-nums">
                      {formatVnd(opt.offeredPrice)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Bộ mẫu tin nhắn nhanh 1 chạm (5 mẫu Người mua / 4 mẫu Người bán) */}
          <div className="border-t border-slate-100 bg-slate-50/60 px-4 py-2">
            <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Tin mẫu nhanh 1 chạm ({isSellerOfChatProduct ? 'Người bán' : 'Người mua'})
            </p>
            <div className="scrollbar-none flex gap-1.5 overflow-x-auto pb-1">
              {(isSellerOfChatProduct ? SELLER_QUICK_TEMPLATES : BUYER_QUICK_TEMPLATES).map((tpl) => (
                <button
                  key={tpl}
                  type="button"
                  disabled={pending}
                  onClick={() => handleSendChat(tpl)}
                  className="shrink-0 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 transition hover:border-jade-700 hover:text-forest-900"
                >
                  {tpl}
                </button>
              ))}
            </div>
          </div>

          {/* Ô nhập tin nhắn */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendChat();
            }}
            className="flex items-center gap-2 border-t border-slate-200/80 bg-white p-3"
          >
            <input
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="Nhập tin nhắn (thử gõ SĐT hoặc link Zalo để test lọc)..."
              className="rs-input !py-2 text-xs"
            />
            <button
              type="submit"
              disabled={pending || chatInput.trim().length === 0 || !chatProductId}
              className="rs-btn-primary size-9 shrink-0 !p-0"
              aria-label="Gửi tin nhắn"
            >
              <Send className="size-4" aria-hidden="true" />
            </button>
          </form>
        </section>
      </div>

      {/* Modal Sổ cái Ví Escrow */}
      <WalletLedgerModal
        open={walletOpen}
        onClose={() => setWalletOpen(false)}
        walletBalance={data.walletBalance}
        escrowHeldBalance={data.escrowHeldBalance}
        transactions={data.transactions}
      />

      {/* Modal gửi khiếu nại khách quan (Phân hệ 5.1) */}
      <Modal
        open={disputeModalOpen}
        onClose={() => setDisputeModalOpen(false)}
        title="Gửi khiếu nại hàng lỗi / sai mô tả"
        description="ReSkin chỉ thụ lý 3 lý do khách quan kiểm chứng được bằng ảnh/video trong cửa sổ 24h."
        footer={
          <>
            <button type="button" onClick={() => setDisputeModalOpen(false)} className="rs-btn-ghost">
              Hủy
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={handleOpenDispute}
              className="rs-btn-danger"
            >
              {pending ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : null}
              Đóng băng tiền & Gửi Trọng tài
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="space-y-2">
            <p className="text-xs font-bold text-slate-700">Chọn 1 trong 3 lý do khách quan được thụ lý:</p>
            {OBJECTIVE_DISPUTE_REASONS.map((r) => (
              <label
                key={r.code}
                className={cn(
                  'flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 text-xs transition',
                  disputeReason === r.code
                    ? 'border-rose-400 bg-rose-50/70'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                )}
              >
                <input
                  type="radio"
                  name="disputeReason"
                  checked={disputeReason === r.code}
                  onChange={() => setDisputeReason(r.code)}
                  className="mt-0.5 accent-rose-600"
                />
                <span>
                  <span className="block font-bold text-slate-900">{r.label}</span>
                  <span className="mt-0.5 block text-slate-500">{r.hint}</span>
                </span>
              </label>
            ))}
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-[11px] text-slate-500">
            <strong className="text-slate-700">Không thụ lý các lý do cảm tính:</strong> Không thích mùi hương · Đánh lên môi không hợp phong cách · Đổi ý không muốn mua nữa. (Khiếu nại gian dối bị khóa voucher 30 ngày.)
          </div>

          <label className="block text-xs font-bold text-slate-700">
            Mô tả bằng chứng đối chiếu *
            <textarea
              rows={3}
              value={disputeDesc}
              onChange={(e) => setDisputeDesc(e.target.value)}
              placeholder="Vd: Soi đèn flash thực tế chỉ còn ~40% thay vì 90% như ảnh người bán đăng..."
              className="rs-input mt-1.5"
            />
          </label>
        </div>
      </Modal>
    </div>
  );
}
