import { NextResponse } from 'next/server';
import { getCabinetData } from '@/lib/data/cabinet';
import {
  getMarketplaceProducts,
  getSavedProductIds,
  getUserWatchlists,
  type MarketplaceProduct,
} from '@/lib/data/marketplace';
import { getOfflineEscrowStore } from '@/lib/data/offline-escrow-store';
import { getOrdersWorkbenchData, type OrdersWorkbenchData } from '@/lib/data/orders';
import { getViewer } from '@/lib/data/viewer';
import { getActiveDemoUser, isSupabaseConfigured } from '@/lib/demo-session';
import { getSimulatedReferenceDateIso } from '@/lib/simulation-state';
import { createAdminClient } from '@/lib/supabase/server';
import type {
  NotificationRow,
  ProfileRow,
  UserAllergenBlacklistRow,
  UserCabinetItemRow,
  VoucherRow,
  WatchlistRow,
} from '@/types/database';

export const dynamic = 'force-dynamic';

const SYNC_TIMEOUT_MS = 4000;

export interface ReskinSyncPayload {
  readonly ok: true;
  readonly mode: 'live' | 'offline';
  readonly isAuthenticated: boolean;
  readonly userId: string;
  readonly userName: string;
  readonly authEmail: string | null;
  readonly authPhone: string | null;
  readonly profile: ProfileRow;
  readonly products: readonly MarketplaceProduct[];
  readonly cabinetItems: readonly UserCabinetItemRow[];
  readonly blacklist: readonly UserAllergenBlacklistRow[];
  readonly ordersData: OrdersWorkbenchData;
  readonly vouchers: readonly VoucherRow[];
  readonly savedProductIds: readonly string[];
  readonly watchlists: readonly WatchlistRow[];
  readonly notifications: readonly NotificationRow[];
  readonly unreadCount: number;
  readonly referenceDate: string;
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('SYNC_TIMEOUT')), ms);
    promise.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e) => {
        clearTimeout(timer);
        reject(e);
      }
    );
  });
}

async function fetchVouchersSafe(): Promise<VoucherRow[]> {
  if (isSupabaseConfigured()) {
    try {
      const admin = createAdminClient();
      const { data } = await admin
        .from('vouchers')
        .select('*')
        .eq('is_active', true)
        .order('min_order_amount', { ascending: true });
      if (data && data.length > 0) return data;
    } catch {
      // Fallback bên dưới
    }
  }
  return getOfflineEscrowStore().vouchers;
}

/**
 * GET /api/sync
 * Đồng bộ ngầm toàn bộ dữ liệu ứng dụng trong 1 đợt Promise.allSettled duy nhất
 * với bộ đếm ngắt tối đa 4000ms để trình duyệt luôn mượt 0ms theo kiến trúc Local-First.
 */
export async function GET(): Promise<NextResponse> {
  try {
    const activeUser = await getActiveDemoUser();

    const results = await withTimeout(
      Promise.allSettled([
        getViewer(),
        getMarketplaceProducts({ includeSold: true }),
        getCabinetData(),
        getOrdersWorkbenchData(),
        getSavedProductIds(activeUser.id),
        getUserWatchlists(activeUser.id),
        fetchVouchersSafe(),
        getSimulatedReferenceDateIso(),
      ]),
      SYNC_TIMEOUT_MS
    );

    const viewer = results[0].status === 'fulfilled' ? results[0].value : null;
    const market = results[1].status === 'fulfilled' ? results[1].value : null;
    const cabinet = results[2].status === 'fulfilled' ? results[2].value : null;
    const ordersData = results[3].status === 'fulfilled' ? results[3].value : null;
    const savedIds = results[4].status === 'fulfilled' ? results[4].value : [];
    const watchlistsRes = results[5].status === 'fulfilled' ? results[5].value : null;
    const vouchers = results[6].status === 'fulfilled' ? results[6].value : getOfflineEscrowStore().vouchers;
    const referenceDate =
      results[7].status === 'fulfilled'
        ? results[7].value
        : new Date().toISOString().slice(0, 10);

    if (!viewer || !market || !cabinet || !ordersData) {
      return NextResponse.json({ ok: false, reason: 'partial_timeout' }, { status: 200 });
    }

    const payload: ReskinSyncPayload = {
      ok: true,
      mode: viewer.mode,
      isAuthenticated: viewer.isAuthenticated,
      userId: viewer.user.id,
      userName: viewer.profile.full_name || viewer.user.fullName,
      authEmail: viewer.authEmail,
      authPhone: viewer.authPhone,
      profile: viewer.profile,
      products: market.products,
      cabinetItems: cabinet.items,
      blacklist: cabinet.blacklist,
      ordersData,
      vouchers,
      savedProductIds: savedIds,
      watchlists: watchlistsRes?.watchlists ?? [],
      notifications: viewer.notifications,
      unreadCount: viewer.unreadCount,
      referenceDate,
    };

    return NextResponse.json(payload, {
      headers: {
        'Cache-Control': 'private, no-store',
      },
    });
  } catch {
    return NextResponse.json({ ok: false, reason: 'timeout' }, { status: 200 });
  }
}
