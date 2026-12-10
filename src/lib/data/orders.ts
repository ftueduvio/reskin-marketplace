import 'server-only';

import type {
  DisputeRow,
  MessageRow,
  OfferRow,
  OrderRow,
  PublicProfileRow,
  ReviewRow,
  VoucherRow,
  WalletTransactionRow,
} from '@/types/database';
import { createAdminClient } from '@/lib/supabase/server';
import { formatSellerName } from '@/lib/utils';
import { getViewer } from './viewer';
import { getMarketplaceProducts, getProductDetailById, type MarketplaceProduct } from './marketplace';
import { getOfflineEscrowStore } from './offline-escrow-store';
import { getOfflinePublicProfiles } from './offline-marketplace';

export interface EnrichedOrder extends OrderRow {
  readonly product: MarketplaceProduct | null;
  readonly buyerName: string;
  readonly sellerName: string;
  readonly dispute: DisputeRow | null;
  readonly review: ReviewRow | null;
}

export interface OrdersWorkbenchData {
  readonly mode: 'live' | 'offline';
  readonly activeUserId: string;
  readonly activeUserName: string;
  readonly isAdmin: boolean;
  readonly walletBalance: number;
  readonly escrowHeldBalance: number;
  readonly trustScore: number;
  readonly voucherBannedUntil: string | null;
  readonly orders: readonly EnrichedOrder[];
  readonly offers: readonly OfferRow[];
  readonly messages: readonly MessageRow[];
  readonly transactions: readonly WalletTransactionRow[];
  readonly productsById: Readonly<Record<string, MarketplaceProduct>>;
  readonly profilesById: Readonly<Record<string, Pick<PublicProfileRow, 'id' | 'full_name' | 'campus_area' | 'trust_score'>>>;
}

export interface CheckoutContextData {
  readonly mode: 'live' | 'offline';
  readonly product: MarketplaceProduct | null;
  readonly buyerId: string;
  readonly buyerName: string;
  readonly walletBalance: number;
  readonly escrowHeldBalance: number;
  readonly voucherBannedUntil: string | null;
  readonly vouchers: readonly VoucherRow[];
}

/** Dữ liệu cho trang /checkout/[id] */
export async function getCheckoutContext(productId: string): Promise<CheckoutContextData> {
  const [viewer, { product }] = await Promise.all([getViewer(), getProductDetailById(productId)]);

  let vouchers: VoucherRow[] = [];
  if (viewer.mode === 'live') {
    try {
      const admin = createAdminClient();
      const { data } = await admin
        .from('vouchers')
        .select('*')
        .eq('is_active', true)
        .order('min_order_amount', { ascending: true });
      vouchers = data ?? [];
    } catch {
      vouchers = getOfflineEscrowStore().vouchers;
    }
  } else {
    vouchers = getOfflineEscrowStore().vouchers;
  }

  return {
    mode: viewer.mode,
    product,
    buyerId: viewer.user.id,
    buyerName: viewer.profile.full_name || viewer.user.fullName,
    walletBalance: viewer.profile.wallet_balance,
    escrowHeldBalance: viewer.profile.escrow_held_balance,
    voucherBannedUntil: viewer.profile.voucher_banned_until,
    vouchers,
  };
}

/** Dữ liệu tổng hợp cho trang /orders (Đơn hàng, QR Handshake, Smart Offer, Chat, Ví & Trọng tài) */
export async function getOrdersWorkbenchData(): Promise<OrdersWorkbenchData> {
  const [viewer, { products }] = await Promise.all([
    getViewer(),
    getMarketplaceProducts({ includeSold: true }),
  ]);

  const productsById: Record<string, MarketplaceProduct> = {};
  for (const p of products) {
    productsById[p.id] = p;
  }

  const isAdmin = viewer.profile.is_admin;
  const userId = viewer.user.id;

  if (viewer.mode === 'live') {
    try {
      const admin = createAdminClient();
      const orderFilter = isAdmin
        ? admin.from('orders').select('*').order('created_at', { ascending: false }).limit(50)
        : admin
            .from('orders')
            .select('*')
            .or(`buyer_id.eq.${userId},seller_id.eq.${userId}`)
            .order('created_at', { ascending: false })
            .limit(50);

      const [ordersRes, offersRes, messagesRes, txRes, profilesRes] = await Promise.all([
        orderFilter,
        isAdmin
          ? admin.from('offers').select('*').order('created_at', { ascending: false }).limit(60)
          : admin
              .from('offers')
              .select('*')
              .or(`buyer_id.eq.${userId},seller_id.eq.${userId}`)
              .order('created_at', { ascending: false })
              .limit(60),
        isAdmin
          ? admin.from('messages').select('*').order('created_at', { ascending: true }).limit(200)
          : admin
              .from('messages')
              .select('*')
              .or(`sender_id.eq.${userId},receiver_id.eq.${userId}`)
              .order('created_at', { ascending: true })
              .limit(200),
        admin
          .from('wallet_transactions')
          .select('*')
          .eq('user_id', userId)
          .order('created_at', { ascending: false })
          .limit(50),
        admin.from('public_profiles').select('id, full_name, campus_area, trust_score'),
      ]);

      const rawOrders = ordersRes.data ?? [];
      const orderIds = rawOrders.map((o) => o.id);

      const [disputesRes, reviewsRes] =
        orderIds.length > 0
          ? await Promise.all([
              admin.from('disputes').select('*').in('order_id', orderIds),
              admin.from('reviews').select('*').in('order_id', orderIds),
            ])
          : [{ data: [] as DisputeRow[] }, { data: [] as ReviewRow[] }];

      const disputeMap = new Map<string, DisputeRow>();
      for (const d of disputesRes.data ?? []) disputeMap.set(d.order_id, d);

      const reviewMap = new Map<string, ReviewRow>();
      for (const r of reviewsRes.data ?? []) reviewMap.set(r.order_id, r);

      const profilesById: Record<string, Pick<PublicProfileRow, 'id' | 'full_name' | 'campus_area' | 'trust_score'>> = {};
      for (const p of profilesRes.data ?? []) {
        profilesById[p.id] = {
          ...p,
          full_name: formatSellerName(p.full_name),
        };
      }

      const enriched: EnrichedOrder[] = rawOrders.map((o) => ({
        ...o,
        // Chỉ trả qr_handshake_token cho người mua (hoặc trọng tài) để giữ nguyên bảo mật
        qr_handshake_token: o.buyer_id === userId || isAdmin ? o.qr_handshake_token : null,
        product: productsById[o.product_id] ?? null,
        buyerName: profilesById[o.buyer_id]?.full_name ?? 'Người mua',
        sellerName: profilesById[o.seller_id]?.full_name ?? 'Người bán',
        dispute: disputeMap.get(o.id) ?? null,
        review: reviewMap.get(o.id) ?? null,
      }));

      return {
        mode: 'live',
        activeUserId: userId,
        activeUserName: viewer.profile.full_name || viewer.user.fullName,
        isAdmin,
        walletBalance: viewer.profile.wallet_balance,
        escrowHeldBalance: viewer.profile.escrow_held_balance,
        trustScore: viewer.profile.trust_score,
        voucherBannedUntil: viewer.profile.voucher_banned_until,
        orders: enriched,
        offers: offersRes.data ?? [],
        messages: messagesRes.data ?? [],
        transactions: txRes.data ?? [],
        productsById,
        profilesById,
      };
    } catch {
      // fallback về offline store bên dưới
    }
  }

  const store = getOfflineEscrowStore();
  const offlineProfiles = getOfflinePublicProfiles();
  const profilesById: Record<string, Pick<PublicProfileRow, 'id' | 'full_name' | 'campus_area' | 'trust_score'>> = {};

  for (const [id, pub] of Object.entries(offlineProfiles)) {
    const liveP = store.profiles.get(id);
    profilesById[id] = {
      id,
      full_name: formatSellerName(liveP?.full_name ?? pub.full_name),
      campus_area: liveP?.campus_area ?? pub.campus_area,
      trust_score: liveP?.trust_score ?? pub.trust_score,
    };
  }
  for (const [id, liveP] of store.profiles.entries()) {
    if (!profilesById[id]) {
      profilesById[id] = {
        id,
        full_name: formatSellerName(liveP.full_name),
        campus_area: liveP.campus_area,
        trust_score: liveP.trust_score,
      };
    }
  }

  const visibleOrders = isAdmin
    ? store.orders
    : store.orders.filter((o) => o.buyer_id === userId || o.seller_id === userId);

  const enriched: EnrichedOrder[] = visibleOrders.map((o) => ({
    ...o,
    qr_handshake_token: o.buyer_id === userId || isAdmin ? o.qr_handshake_token : null,
    product: productsById[o.product_id] ?? null,
    buyerName: profilesById[o.buyer_id]?.full_name ?? 'Người mua',
    sellerName: profilesById[o.seller_id]?.full_name ?? 'Người bán',
    dispute: store.disputes.find((d) => d.order_id === o.id) ?? null,
    review: store.reviews.find((r) => r.order_id === o.id) ?? null,
  }));

  const visibleOffers = isAdmin
    ? store.offers
    : store.offers.filter((f) => f.buyer_id === userId || f.seller_id === userId);

  const visibleMessages = isAdmin
    ? store.messages
    : store.messages.filter((m) => m.sender_id === userId || m.receiver_id === userId);

  const visibleTransactions = store.transactions.filter((t) => t.user_id === userId);

  return {
    mode: 'offline',
    activeUserId: userId,
    activeUserName: viewer.profile.full_name || viewer.user.fullName,
    isAdmin,
    walletBalance: viewer.profile.wallet_balance,
    escrowHeldBalance: viewer.profile.escrow_held_balance,
    trustScore: viewer.profile.trust_score,
    voucherBannedUntil: viewer.profile.voucher_banned_until,
    orders: enriched,
    offers: visibleOffers,
    messages: visibleMessages,
    transactions: visibleTransactions,
    productsById,
    profilesById,
  };
}
