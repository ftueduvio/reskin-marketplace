import 'server-only';

import type {
  DeliveryMethod,
  DisputeAction,
  DisputeReasonCode,
  DisputeRow,
  MessageRow,
  NotificationRow,
  OfferDiscountPercent,
  OfferRow,
  OrderRow,
  ProductRow,
  ProductStatus,
  ProfileRow,
  ReviewRow,
  VoucherRow,
  WalletTransactionRow,
  WalletTxType,
} from '@/types/database';
import { DEMO_USERS } from '@/lib/demo-users';
import { getOfflineNotifications, getOfflineProfile } from './offline-fixtures';
import { getOfflineProducts } from './offline-marketplace';
import {
  calculateEscrowQuote,
  calculatePlatformFee,
  calculateSmartOfferPrices,
} from '@/lib/domain/escrow';
import { formatVnd } from '@/lib/utils';

export interface OfflineEscrowStore {
  profiles: Map<string, ProfileRow>;
  productStatuses: Map<string, ProductStatus>;
  customProducts: ProductRow[];
  orders: OrderRow[];
  offers: OfferRow[];
  messages: MessageRow[];
  disputes: DisputeRow[];
  transactions: WalletTransactionRow[];
  notifications: NotificationRow[];
  reviews: ReviewRow[];
  vouchers: VoucherRow[];
  orderSeq: number;
}

const GLOBAL_STORE_KEY = '__reskinOfflineEscrowStore_v1';

type GlobalWithStore = typeof globalThis & {
  [GLOBAL_STORE_KEY]?: OfflineEscrowStore;
};

function createInitialVouchers(now: Date): VoucherRow[] {
  const future180 = new Date(now.getTime() + 180 * 86_400_000).toISOString();
  const created = now.toISOString();
  return [
    {
      code: 'FREESHIP12',
      description: 'Ưu đãi 12.000đ cho đơn bàn giao trực tiếp QR Handshake từ 50.000đ tại ĐH FTU.',
      discount_type: 'fixed',
      discount_value: 12_000,
      max_discount_amount: 12_000,
      min_order_amount: 50_000,
      allowed_delivery_method: 'qr_handshake',
      expires_at: future180,
      is_active: true,
      created_at: created,
    },
    {
      code: 'SHIPZERO16',
      description: 'Miễn 100% phí vận chuyển liên kết (16.000đ) cho đơn giao hàng từ 150.000đ.',
      discount_type: 'freeship',
      discount_value: 16_000,
      max_discount_amount: 16_000,
      min_order_amount: 150_000,
      allowed_delivery_method: 'delivery',
      expires_at: future180,
      is_active: true,
      created_at: created,
    },
    {
      code: 'RESKIN10',
      description: 'Giảm 10% (tối đa 25.000đ) cho mọi đơn từ 100.000đ.',
      discount_type: 'percent',
      discount_value: 10,
      max_discount_amount: 25_000,
      min_order_amount: 100_000,
      allowed_delivery_method: null,
      expires_at: future180,
      is_active: true,
      created_at: created,
    },
  ];
}

function createSeededStore(): OfflineEscrowStore {
  const now = new Date();
  const profiles = new Map<string, ProfileRow>();
  const transactions: WalletTransactionRow[] = [];
  const notifications: NotificationRow[] = [];

  for (const user of DEMO_USERS) {
    const profile = getOfflineProfile(user.id, null);
    profiles.set(user.id, profile);

    if (profile.wallet_balance > 0) {
      transactions.push({
        id: crypto.randomUUID(),
        user_id: user.id,
        order_id: null,
        tx_type: 'topup',
        amount: profile.wallet_balance,
        escrow_delta: 0,
        balance_after: profile.wallet_balance,
        escrow_held_after: 0,
        description: `Số dư khởi tạo mô phỏng ${formatVnd(profile.wallet_balance)}`,
        created_at: new Date(now.getTime() - 7200_000).toISOString(),
      });
    }
    notifications.push(...getOfflineNotifications(user.id, now));
  }

  const productStatuses = new Map<string, ProductStatus>();
  for (const p of getOfflineProducts(now)) {
    productStatuses.set(p.id, p.status);
  }

  // Tạo 1 tin nhắn mẫu giữa Minh Anh và Khánh Linh cho Round Lab để khung chat có ngữ cảnh
  const messages: MessageRow[] = [
    {
      id: 'e1111111-1111-4111-8111-111111111101',
      product_id: 'a0000001-0000-4000-8000-000000000001',
      sender_id: DEMO_USERS[0].id,
      receiver_id: DEMO_USERS[1].id,
      offer_id: null,
      content: 'Chị ơi tuýp Round Lab Birch Juice còn bill Shopee Mall đúng không ạ? Em học FTU có thể nhận trực tiếp 0đ ship ở Cổng chính.',
      is_filtered: false,
      created_at: new Date(now.getTime() - 3600_000).toISOString(),
    },
    {
      id: 'e1111111-1111-4111-8111-111111111102',
      product_id: 'a0000001-0000-4000-8000-000000000001',
      sender_id: DEMO_USERS[1].id,
      receiver_id: DEMO_USERS[0].id,
      offer_id: null,
      content: 'Đúng rồi em nhé, có đủ ảnh soi đèn flash + hóa đơn Shopee Mall + mã lô. Em rảnh trưa nay gặp sảnh nhà B quét QR Handshake nha!',
      is_filtered: false,
      created_at: new Date(now.getTime() - 3200_000).toISOString(),
    },
  ];

  return {
    profiles,
    productStatuses,
    customProducts: [],
    orders: [],
    offers: [],
    messages,
    disputes: [],
    transactions,
    notifications,
    reviews: [],
    vouchers: createInitialVouchers(now),
    orderSeq: 24,
  };
}

export function getOfflineEscrowStore(): OfflineEscrowStore {
  const g = globalThis as GlobalWithStore;
  if (!g[GLOBAL_STORE_KEY]) {
    g[GLOBAL_STORE_KEY] = createSeededStore();
  }
  return g[GLOBAL_STORE_KEY];
}

/** Khôi phục toàn bộ ví, đơn hàng, tin nhắn, thông báo, tranh chấp về trạng thái seed.sql ban đầu */
export function resetOfflineEscrowStore(): OfflineEscrowStore {
  const g = globalThis as GlobalWithStore;
  g[GLOBAL_STORE_KEY] = createSeededStore();
  return g[GLOBAL_STORE_KEY];
}

export function getOfflineStoreProfile(userId: string, displayName?: string): ProfileRow {
  const store = getOfflineEscrowStore();
  const existing = store.profiles.get(userId);
  if (existing) {
    if (displayName && existing.full_name !== displayName) {
      const updated = { ...existing, full_name: displayName };
      store.profiles.set(userId, updated);
      return updated;
    }
    return existing;
  }
  const created = getOfflineProfile(userId, null, displayName);
  store.profiles.set(userId, created);
  if (created.wallet_balance > 0) {
    store.transactions.unshift({
      id: crypto.randomUUID(),
      user_id: userId,
      order_id: null,
      tx_type: 'topup',
      amount: created.wallet_balance,
      escrow_delta: 0,
      balance_after: created.wallet_balance,
      escrow_held_after: 0,
      description: `Số dư chào mừng thành viên mới ${formatVnd(created.wallet_balance)}`,
      created_at: new Date().toISOString(),
    });
  }
  return created;
}

export function getOfflineStoreNotifications(userId: string): NotificationRow[] {
  const store = getOfflineEscrowStore();
  return store.notifications
    .filter((n) => n.user_id === userId)
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
}

export function getOfflineStoreProductStatus(productId: string, fallback: ProductStatus): ProductStatus {
  const store = getOfflineEscrowStore();
  return store.productStatuses.get(productId) ?? fallback;
}

export function addOfflineCustomProduct(product: ProductRow): void {
  const store = getOfflineEscrowStore();
  store.customProducts = [
    product,
    ...store.customProducts.filter((p) => p.id !== product.id),
  ];
  store.productStatuses.set(product.id, product.status);
}

export function getOfflineCustomProducts(): ProductRow[] {
  const store = getOfflineEscrowStore();
  if (!Array.isArray(store.customProducts)) {
    store.customProducts = [];
  }
  return store.customProducts;
}

export function pushOfflineNotification(
  userId: string,
  type: NotificationRow['type'],
  title: string,
  body: string,
  linkUrl: string
): void {
  const store = getOfflineEscrowStore();
  store.notifications.unshift({
    id: crypto.randomUUID(),
    user_id: userId,
    type,
    title,
    body,
    link_url: linkUrl,
    is_read: false,
    created_at: new Date().toISOString(),
  });
}

export function postOfflineLedger(
  userId: string,
  orderId: string | null,
  txType: WalletTxType,
  amount: number,
  escrowDelta: number,
  description: string
): WalletTransactionRow {
  const store = getOfflineEscrowStore();
  const profile = getOfflineStoreProfile(userId);
  const nextWallet = Math.max(0, profile.wallet_balance + amount);
  const nextEscrow = Math.max(0, profile.escrow_held_balance + escrowDelta);

  const updated: ProfileRow = {
    ...profile,
    wallet_balance: nextWallet,
    escrow_held_balance: nextEscrow,
    updated_at: new Date().toISOString(),
  };
  store.profiles.set(userId, updated);

  const tx: WalletTransactionRow = {
    id: crypto.randomUUID(),
    user_id: userId,
    order_id: orderId,
    tx_type: txType,
    amount,
    escrow_delta: escrowDelta,
    balance_after: nextWallet,
    escrow_held_after: nextEscrow,
    description,
    created_at: new Date().toISOString(),
  };
  store.transactions.unshift(tx);
  return tx;
}

/** Sinh mã 6 chữ số dễ đọc cho QR Handshake trong chế độ demo */
function generateSixDigitToken(): string {
  return String(Math.floor(100_000 + Math.random() * 900_000));
}

export function offlineCreateEscrowOrder(params: {
  productId: string;
  productTitle: string;
  sellerId: string;
  buyerId: string;
  itemPrice: number;
  offerId?: string | null;
  deliveryMethod: DeliveryMethod;
  shippingAddress?: string | null;
  meetupLocation?: string | null;
  meetupTime?: string | null;
  voucherCode?: string | null;
}): { ok: true; order: OrderRow } | { ok: false; error: string } {
  const store = getOfflineEscrowStore();
  const status = store.productStatuses.get(params.productId) ?? 'available';

  if (status !== 'available') {
    return { ok: false, error: 'Sản phẩm đã có người chốt hoặc không còn được bán.' };
  }
  if (params.sellerId === params.buyerId) {
    return { ok: false, error: 'Bạn không thể mua sản phẩm của chính mình.' };
  }

  const buyer = getOfflineStoreProfile(params.buyerId);
  const seller = getOfflineStoreProfile(params.sellerId);
  if (buyer.is_banned) return { ok: false, error: 'Tài khoản của bạn đã bị khóa.' };
  if (seller.is_banned) return { ok: false, error: 'Người bán đã bị khóa tài khoản.' };

  const voucherObj = params.voucherCode
    ? store.vouchers.find((v) => v.code === params.voucherCode?.trim().toUpperCase()) ?? null
    : null;

  if (params.voucherCode && !voucherObj) {
    return { ok: false, error: `Mã voucher ${params.voucherCode.toUpperCase()} không tồn tại.` };
  }

  const quote = calculateEscrowQuote({
    itemPrice: params.itemPrice,
    deliveryMethod: params.deliveryMethod,
    voucher: voucherObj,
    voucherBannedUntil: buyer.voucher_banned_until,
  });

  if (quote.voucherError) {
    return { ok: false, error: quote.voucherError };
  }

  if (buyer.wallet_balance < quote.escrowTotal) {
    return {
      ok: false,
      error: `Số dư ví không đủ: cần ${formatVnd(quote.escrowTotal)}, hiện có ${formatVnd(buyer.wallet_balance)}. Bấm "Nạp nhanh +500.000đ" để tiếp tục.`,
    };
  }

  const nowIso = new Date().toISOString();
  const orderCode = `#RS${String(store.orderSeq++).padStart(3, '0')}`;
  const orderId = crypto.randomUUID();
  const token = params.deliveryMethod === 'qr_handshake' ? generateSixDigitToken() : null;

  const order: OrderRow = {
    id: orderId,
    order_code: orderCode,
    product_id: params.productId,
    buyer_id: params.buyerId,
    seller_id: params.sellerId,
    offer_id: params.offerId ?? null,
    item_price: quote.itemPrice,
    shipping_fee: quote.shippingFee,
    platform_fee: quote.platformFee,
    voucher_code: quote.voucherCode,
    discount_amount: quote.discountAmount,
    escrow_total: quote.escrowTotal,
    delivery_method: params.deliveryMethod,
    shipping_address: params.deliveryMethod === 'delivery' ? (params.shippingAddress ?? '91 Chùa Láng, Đống Đa, Hà Nội') : null,
    meetup_location: params.deliveryMethod === 'qr_handshake' ? (params.meetupLocation ?? 'Cổng chính ĐH FTU') : null,
    meetup_time:
      params.deliveryMethod === 'qr_handshake'
        ? (params.meetupTime ?? new Date(Date.now() + 2 * 3_600_000).toISOString())
        : null,
    qr_handshake_token: token,
    status: params.deliveryMethod === 'qr_handshake' ? 'meetup_scheduled' : 'escrow_locked',
    packed_at: null,
    delivered_at: null,
    inspection_deadline_at: null,
    completed_at: null,
    created_at: nowIso,
    updated_at: nowIso,
  };

  store.orders.unshift(order);
  store.productStatuses.set(params.productId, 'reserved');

  postOfflineLedger(
    params.buyerId,
    orderId,
    'escrow_lock',
    -quote.escrowTotal,
    quote.escrowTotal,
    `Khóa bảo chứng đơn ${orderCode} — ${params.productTitle}`
  );

  store.profiles.set(params.sellerId, {
    ...seller,
    total_orders_count: seller.total_orders_count + 1,
  });

  // Hết hạn các offer pending khác của cùng sản phẩm
  for (const offer of store.offers) {
    if (offer.product_id === params.productId && offer.status === 'pending' && offer.id !== params.offerId) {
      offer.status = 'expired';
    }
  }

  pushOfflineNotification(
    params.sellerId,
    'order_escrow_locked',
    params.deliveryMethod === 'qr_handshake'
      ? `📅 Đơn ${orderCode}: Hẹn QR Handshake tại ${order.meetup_location}`
      : `✅ Đơn ${orderCode}: Tiền đã được khóa bảo chứng — Hãy đóng gói!`,
    `Người mua đã khóa ${formatVnd(quote.escrowTotal)} vào Ví Escrow ReSkin cho ${params.productTitle}.`,
    `/orders?orderId=${orderId}`
  );

  return { ok: true, order };
}

export function offlineReleaseOrder(orderId: string): {
  ok: true;
  order: OrderRow;
  sellerPayout: number;
} | { ok: false; error: string } {
  const store = getOfflineEscrowStore();
  const order = store.orders.find((o) => o.id === orderId);
  if (!order) return { ok: false, error: 'Không tìm thấy đơn hàng.' };

  const nowIso = new Date().toISOString();
  const payout = Math.max(0, order.item_price - order.platform_fee);

  // Người mua giải phóng tiền đang tạm giữ
  postOfflineLedger(
    order.buyer_id,
    order.id,
    'escrow_release',
    0,
    -order.escrow_total,
    `Giải ngân bảo chứng đơn ${order.order_code} cho người bán`
  );

  // Người bán nhận tiền hàng trừ phí sàn
  postOfflineLedger(
    order.seller_id,
    order.id,
    'escrow_release',
    order.item_price,
    0,
    `Nhận tiền hàng đơn ${order.order_code}`
  );
  postOfflineLedger(
    order.seller_id,
    order.id,
    'platform_fee',
    -order.platform_fee,
    0,
    `Phí sàn bảo chứng đơn ${order.order_code}`
  );

  order.status = 'completed';
  order.delivered_at = order.delivered_at ?? nowIso;
  order.completed_at = nowIso;
  order.updated_at = nowIso;

  store.productStatuses.set(order.product_id, 'sold');
  const seller = getOfflineStoreProfile(order.seller_id);
  store.profiles.set(order.seller_id, {
    ...seller,
    completed_orders_count: seller.completed_orders_count + 1,
    trust_score: Math.min(100, seller.trust_score + 1),
  });

  pushOfflineNotification(
    order.seller_id,
    'order_completed',
    `💸 Đã giải ngân ${formatVnd(payout)}`,
    `Đơn ${order.order_code} hoàn tất. Tiền đã cộng vào ví khả dụng của bạn.`,
    `/orders?orderId=${order.id}`
  );
  pushOfflineNotification(
    order.buyer_id,
    'order_completed',
    `🎉 Đơn ${order.order_code} đã hoàn tất`,
    'Cảm ơn bạn đã giao dịch an toàn qua Ví bảo chứng ReSkin!',
    `/orders?orderId=${order.id}`
  );

  return { ok: true, order, sellerPayout: payout };
}

export function offlineCreateSmartOffer(params: {
  productId: string;
  productTitle: string;
  listPrice: number;
  buyerId: string;
  sellerId: string;
  discountPercent: OfferDiscountPercent;
}): OfferRow {
  const store = getOfflineEscrowStore();
  const options = calculateSmartOfferPrices(params.listPrice);
  const chosen = options.find((o) => o.discountPercent === params.discountPercent) ?? options[0]!;
  const now = new Date();

  // Hết hạn offer pending cũ của chính người mua này cho cùng sản phẩm
  for (const existing of store.offers) {
    if (
      existing.product_id === params.productId &&
      existing.buyer_id === params.buyerId &&
      existing.status === 'pending'
    ) {
      existing.status = 'expired';
    }
  }

  const offer: OfferRow = {
    id: crypto.randomUUID(),
    product_id: params.productId,
    buyer_id: params.buyerId,
    seller_id: params.sellerId,
    discount_percent: params.discountPercent,
    offered_price: chosen.offeredPrice,
    status: 'pending',
    expires_at: new Date(now.getTime() + 24 * 3_600_000).toISOString(),
    created_at: now.toISOString(),
  };
  store.offers.unshift(offer);

  store.messages.push({
    id: crypto.randomUUID(),
    product_id: params.productId,
    sender_id: params.buyerId,
    receiver_id: params.sellerId,
    offer_id: offer.id,
    content: `Đề xuất trả giá -${params.discountPercent}%: ${formatVnd(chosen.offeredPrice)} cho ${params.productTitle}`,
    is_filtered: false,
    created_at: now.toISOString(),
  });

  pushOfflineNotification(
    params.sellerId,
    'offer_received',
    `💬 Trả giá -${params.discountPercent}%: ${formatVnd(chosen.offeredPrice)}`,
    `Có đề nghị mua ${params.productTitle} với giá ${formatVnd(chosen.offeredPrice)}. Bấm Đồng ý để khóa đơn ngay.`,
    `/orders?productId=${params.productId}`
  );

  return offer;
}

export function offlineOpenDispute(params: {
  orderId: string;
  reporterId: string;
  reasonCode: DisputeReasonCode;
  description: string;
  evidenceUrls: string[];
}): { ok: true; dispute: DisputeRow } | { ok: false; error: string } {
  const store = getOfflineEscrowStore();
  const order = store.orders.find((o) => o.id === params.orderId);
  if (!order) return { ok: false, error: 'Không tìm thấy đơn hàng.' };
  if (order.status !== 'inspection_24h') {
    return { ok: false, error: 'Chỉ mở khiếu nại khi đơn đang ở cửa sổ thẩm định 24 giờ.' };
  }

  const dispute: DisputeRow = {
    id: crypto.randomUUID(),
    order_id: order.id,
    reporter_id: params.reporterId,
    reason_code: params.reasonCode,
    evidence_urls: params.evidenceUrls.length > 0 ? params.evidenceUrls : ['demo/dispute-evidence.webp'],
    description: params.description,
    admin_note: null,
    status: 'open',
    created_at: new Date().toISOString(),
    resolved_at: null,
  };

  store.disputes.unshift(dispute);
  order.status = 'disputed';
  order.updated_at = new Date().toISOString();

  pushOfflineNotification(
    order.seller_id,
    'dispute_opened',
    `⚖️ Đơn ${order.order_code} đang bị khiếu nại`,
    'Tiền bảo chứng tiếp tục được giữ cho đến khi Trọng tài ReSkin phán quyết.',
    `/orders?orderId=${order.id}`
  );
  pushOfflineNotification(
    DEMO_USERS[3].id,
    'dispute_opened',
    `⚖️ Hồ sơ tranh chấp mới · ${order.order_code}`,
    `Người mua khiếu nại lý do ${params.reasonCode}. Cần Trọng tài xem xét.`,
    `/orders?tab=disputed&orderId=${order.id}`
  );

  return { ok: true, dispute };
}

export function offlineResolveDispute(params: {
  orderId: string;
  action: DisputeAction;
  adminNote: string;
}): { ok: true; summary: string } | { ok: false; error: string } {
  const store = getOfflineEscrowStore();
  const order = store.orders.find((o) => o.id === params.orderId);
  if (!order) return { ok: false, error: 'Không tìm thấy đơn hàng.' };
  const dispute = store.disputes.find((d) => d.order_id === order.id);
  const nowIso = new Date().toISOString();

  const refundBuyerFull = (reason: string) => {
    postOfflineLedger(
      order.buyer_id,
      order.id,
      'refund',
      order.escrow_total,
      -order.escrow_total,
      `Hoàn 100% bảo chứng đơn ${order.order_code} — ${reason}`
    );
    order.status = 'refunded';
    order.completed_at = nowIso;
    order.updated_at = nowIso;
  };

  switch (params.action) {
    case 'approve_fake_or_expired': {
      refundBuyerFull('trọng tài xác nhận hàng giả / tráo ruột / hết PAO');
      const seller = getOfflineStoreProfile(order.seller_id);
      store.profiles.set(order.seller_id, {
        ...seller,
        trust_score: 0,
        is_banned: true,
        voucher_banned_until: new Date(Date.now() + 365 * 86_400_000).toISOString(),
      });
      store.productStatuses.set(order.product_id, 'rejected_expired');
      if (dispute) {
        dispute.status = 'approved_refund';
        dispute.admin_note = params.adminNote;
        dispute.resolved_at = nowIso;
      }
      pushOfflineNotification(
        order.buyer_id,
        'order_refunded',
        `↩️ Đã hoàn ${formatVnd(order.escrow_total)}`,
        `Trọng tài chấp thuận khiếu nại đơn ${order.order_code}. Tài khoản vi phạm đã bị khóa.`,
        `/orders?orderId=${order.id}`
      );
      return { ok: true, summary: 'Đã hoàn 100% cho người mua và khóa tài khoản vi phạm (Trust Score = 0).' };
    }

    case 'approve_volume_deficit': {
      refundBuyerFull('khai khống dung tích hụt >30%');
      const seller = getOfflineStoreProfile(order.seller_id);
      const deduction = Math.min(32_000, seller.wallet_balance);
      if (deduction > 0) {
        postOfflineLedger(
          order.seller_id,
          order.id,
          'shipping_fee',
          -deduction,
          0,
          `Chịu phí ship 2 chiều 32.000đ — khai khống dung tích đơn ${order.order_code}`
        );
      }
      const updatedSeller = getOfflineStoreProfile(order.seller_id);
      store.profiles.set(order.seller_id, {
        ...updatedSeller,
        trust_score: Math.max(0, updatedSeller.trust_score - 20),
      });
      store.productStatuses.set(order.product_id, 'rejected_expired');
      if (dispute) {
        dispute.status = 'seller_misrep_penalty';
        dispute.admin_note = params.adminNote;
        dispute.resolved_at = nowIso;
      }
      return { ok: true, summary: 'Đã hoàn 100% người mua, khấu trừ 32.000đ ship 2 chiều và trừ 20 điểm uy tín người bán.' };
    }

    case 'reject_false_dispute': {
      if (dispute) {
        dispute.status = 'rejected_release';
        dispute.admin_note = params.adminNote;
        dispute.resolved_at = nowIso;
      }
      offlineReleaseOrder(order.id);
      const buyer = getOfflineStoreProfile(order.buyer_id);
      store.profiles.set(order.buyer_id, {
        ...buyer,
        voucher_banned_until: new Date(Date.now() + 30 * 86_400_000).toISOString(),
      });
      pushOfflineNotification(
        order.buyer_id,
        'dispute_resolved',
        `Khiếu nại đơn ${order.order_code} bị bác`,
        'Tiền đã giải ngân cho người bán và tài khoản bị khóa voucher 30 ngày.',
        `/orders?orderId=${order.id}`
      );
      return { ok: true, summary: 'Đã bác khiếu nại, giải ngân cho người bán và khóa voucher người mua 30 ngày.' };
    }

    case 'buyer_no_show': {
      refundBuyerFull('đơn hủy do bom hàng / bùng hẹn');
      const penalty = Math.min(32_000, order.escrow_total);
      if (penalty > 0) {
        postOfflineLedger(
          order.buyer_id,
          order.id,
          'penalty_deduction',
          -penalty,
          0,
          `Phạt bom hàng / bùng hẹn đơn ${order.order_code}`
        );
        postOfflineLedger(
          order.seller_id,
          order.id,
          'penalty_compensation',
          penalty,
          0,
          `Đền bù bom hàng / bùng hẹn đơn ${order.order_code}`
        );
      }
      const buyer = getOfflineStoreProfile(order.buyer_id);
      store.profiles.set(order.buyer_id, {
        ...buyer,
        no_show_strikes: buyer.no_show_strikes + 1,
      });
      store.productStatuses.set(order.product_id, 'available');
      if (dispute && dispute.status === 'open') {
        dispute.status = 'rejected_release';
        dispute.admin_note = params.adminNote;
        dispute.resolved_at = nowIso;
      }
      return { ok: true, summary: `Đã trích ${formatVnd(penalty)} đền bù người bán, hoàn phần còn lại cho người mua và mở bán lại sản phẩm.` };
    }

    case 'approve_shipping_damage': {
      refundBuyerFull('hàng vỡ / rò rỉ do vận chuyển');
      store.productStatuses.set(order.product_id, 'rejected_expired');
      if (dispute) {
        dispute.status = 'approved_refund';
        dispute.admin_note = params.adminNote;
        dispute.resolved_at = nowIso;
      }
      return { ok: true, summary: 'Đã hoàn 100% cho người mua (lỗi vận chuyển — không trừ điểm uy tín người bán).' };
    }
  }
}

export function getOfflinePlatformFeePreview(itemPrice: number): number {
  return calculatePlatformFee(itemPrice);
}
