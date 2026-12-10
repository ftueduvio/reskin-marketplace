import 'server-only';

import { cache } from 'react';
import { cookies } from 'next/headers';
import type {
  CategorySlug,
  ProductCategory,
  ProductRow,
  PublicProfileRow,
  VolumeTier,
  WatchlistRow,
} from '@/types/database';
import { createAdminClient } from '@/lib/supabase/server';
import { formatSellerName } from '@/lib/utils';
import { getViewer } from './viewer';
import {
  DEFAULT_OFFLINE_SAVED_IDS,
  OFFLINE_PRODUCTS_COOKIE,
  countMatchingWatchlistDemand,
  getOfflineProducts,
  getOfflinePublicProfiles,
  getOfflineWatchlists,
  offlineWatchlistsCookieName,
  savedProductsCookieName,
} from './offline-marketplace';
import {
  getOfflineCustomProducts,
  getOfflineEscrowStore,
  getOfflineStoreProductStatus,
} from './offline-escrow-store';

export interface MarketplaceProduct extends ProductRow {
  readonly seller: PublicProfileRow | null;
}

export interface CompactCatalogItem {
  readonly id: string;
  readonly title: string;
  readonly brand: string;
  readonly category_slug: CategorySlug;
  readonly product_category: ProductCategory;
  readonly price: number;
  readonly volume_tier: VolumeTier;
  readonly is_opened: boolean;
  readonly is_verified: boolean;
  readonly cover_photo_url: string | null;
  readonly meetup_area: string;
}

async function readCookieJson<T>(name: string): Promise<T | null> {
  const store = await cookies();
  const raw = store.get(name)?.value;
  if (!raw) return null;
  try {
    return JSON.parse(decodeURIComponent(raw)) as T;
  } catch {
    return null;
  }
}

/** Danh sách productId đã thả tim của user hiện tại (lưu theo cookie httpOnly cho cả live & offline) */
export async function getSavedProductIds(userId: string): Promise<string[]> {
  const fromCookie = await readCookieJson<string[]>(savedProductsCookieName(userId));
  if (Array.isArray(fromCookie)) {
    return fromCookie.filter((id): id is string => typeof id === 'string');
  }
  const viewer = await getViewer();
  return viewer.mode === 'offline' && userId === '11111111-1111-4111-8111-111111111111'
    ? [...DEFAULT_OFFLINE_SAVED_IDS]
    : [];
}

async function readOfflineCustomProducts(): Promise<ProductRow[]> {
  const items = await readCookieJson<ProductRow[]>(OFFLINE_PRODUCTS_COOKIE);
  return Array.isArray(items) ? items : [];
}

const getMarketplaceProductsCached = cache(
  async (includeSold: boolean): Promise<{ mode: 'live' | 'offline'; products: MarketplaceProduct[] }> => {
    const viewer = await getViewer();

    if (viewer.mode === 'live') {
      try {
        const admin = createAdminClient();
        const productQuery = admin
          .from('products')
          .select('*')
          .order('created_at', { ascending: false });

        const { data: rows, error } = includeSold
          ? await productQuery.neq('status', 'rejected_expired')
          : await productQuery.eq('status', 'available');

        if (error) throw error;

        const sellerIds = Array.from(new Set((rows ?? []).map((p) => p.seller_id)));
        const sellerMap = new Map<string, PublicProfileRow>();

        if (sellerIds.length > 0) {
          const { data: sellers, error: sellerErr } = await admin
            .from('public_profiles')
            .select('*')
            .in('id', sellerIds);
          if (!sellerErr && sellers) {
            for (const seller of sellers) {
              sellerMap.set(seller.id, {
                ...seller,
                full_name: formatSellerName(seller.full_name),
              });
            }
          }
        }

        const products: MarketplaceProduct[] = (rows ?? []).map((row) => ({
          ...row,
          seller: sellerMap.get(row.seller_id) ?? null,
        }));

        return { mode: 'live', products };
      } catch {
        // fallback về dữ liệu mẫu bên dưới
      }
    }

    const now = new Date();
    const sellers = getOfflinePublicProfiles();
    const store = getOfflineEscrowStore();
    const cookieCustom = await readOfflineCustomProducts();
    const memoryCustom = getOfflineCustomProducts();

    // Gộp bài đăng mới của cả 2 tài khoản (memory store + cookie), khử trùng theo id
    const seenIds = new Set<string>();
    const allRows: ProductRow[] = [];
    for (const row of [...memoryCustom, ...cookieCustom, ...getOfflineProducts(now)]) {
      if (seenIds.has(row.id)) continue;
      seenIds.add(row.id);
      allRows.push(row);
    }

    const resolveOfflineSeller = (sellerId: string): PublicProfileRow | null => {
      const fixed = sellers[sellerId];
      if (fixed) return fixed;
      const fromStore = store.profiles.get(sellerId);
      if (!fromStore) return null;
      const completionRate =
        fromStore.total_orders_count > 0
          ? Math.round((fromStore.completed_orders_count / fromStore.total_orders_count) * 100)
          : 100;
      return {
        id: fromStore.id,
        full_name: fromStore.full_name,
        avatar_url: fromStore.avatar_url,
        campus_area: fromStore.campus_area,
        trust_score: fromStore.trust_score,
        completed_orders_count: fromStore.completed_orders_count,
        total_orders_count: fromStore.total_orders_count,
        completion_rate: completionRate,
        avg_packing_minutes: fromStore.avg_packing_minutes,
        is_banned: fromStore.is_banned,
        review_tags: [],
        review_count: 0,
        created_at: fromStore.created_at,
      };
    };

    const products: MarketplaceProduct[] = allRows
      .map((row) => ({
        ...row,
        status: getOfflineStoreProductStatus(row.id, row.status),
        seller: resolveOfflineSeller(row.seller_id),
      }))
      .filter((row) =>
        includeSold ? row.status !== 'rejected_expired' : row.status === 'available'
      );

    return { mode: 'offline', products };
  }
);

/**
 * Lấy toàn bộ sản phẩm đang mở bán kèm hồ sơ tín nhiệm người bán (cache theo request để không truy vấn lặp giữa Layout & Page).
 */
export async function getMarketplaceProducts(options?: {
  includeSold?: boolean;
}): Promise<{ mode: 'live' | 'offline'; products: MarketplaceProduct[] }> {
  return getMarketplaceProductsCached(Boolean(options?.includeSold));
}

/** Chi tiết 1 sản phẩm theo id (kèm hồ sơ người bán). */
export async function getProductDetailById(id: string): Promise<{
  mode: 'live' | 'offline';
  product: MarketplaceProduct | null;
}> {
  const viewer = await getViewer();

  if (viewer.mode === 'live') {
    try {
      const admin = createAdminClient();
      const { data: row, error } = await admin
        .from('products')
        .select('*')
        .eq('id', id)
        .maybeSingle();

      if (error) throw error;
      if (!row) return { mode: 'live', product: null };

      const { data: seller } = await admin
        .from('public_profiles')
        .select('*')
        .eq('id', row.seller_id)
        .maybeSingle();

      return {
        mode: 'live',
        product: {
          ...row,
          seller: seller ? { ...seller, full_name: formatSellerName(seller.full_name) } : null,
        },
      };
    } catch {
      // fallback bên dưới
    }
  }

  const { products } = await getMarketplaceProducts({ includeSold: true });
  return {
    mode: 'offline',
    product: products.find((p) => p.id === id) ?? null,
  };
}

/** Danh sách rút gọn phục vụ AddCompareModal và StickyCompareTray trên toàn ứng dụng */
export async function getCompactCatalog(): Promise<CompactCatalogItem[]> {
  const { products } = await getMarketplaceProducts();
  return products.map((p) => ({
    id: p.id,
    title: p.title,
    brand: p.brand,
    category_slug: p.category_slug,
    product_category: p.product_category,
    price: p.price,
    volume_tier: p.volume_tier,
    is_opened: p.is_opened,
    is_verified: p.is_verified,
    cover_photo_url: p.cover_photo_url,
    meetup_area: p.meetup_area,
  }));
}

/** Watchlists của người dùng hiện tại */
export async function getUserWatchlists(userId: string): Promise<{
  mode: 'live' | 'offline';
  watchlists: WatchlistRow[];
}> {
  const viewer = await getViewer();

  if (viewer.mode === 'live') {
    try {
      const admin = createAdminClient();
      const { data, error } = await admin
        .from('watchlists')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false });

      if (error) throw error;
      return { mode: 'live', watchlists: data ?? [] };
    } catch {
      // fallback bên dưới
    }
  }

  const fromCookie = await readCookieJson<WatchlistRow[]>(offlineWatchlistsCookieName(userId));
  if (Array.isArray(fromCookie)) {
    return { mode: 'offline', watchlists: fromCookie };
  }

  return {
    mode: 'offline',
    watchlists: getOfflineWatchlists().filter((w) => w.user_id === userId),
  };
}

/** Reverse Wishlist: Đếm số người đang tìm sản phẩm tương tự (gọi RPC get_watchlist_demand ở live mode) */
export async function getWatchlistDemandCount(
  title: string,
  brand?: string | null,
  excludeUserId?: string
): Promise<number> {
  const cleanTitle = title.trim();
  const cleanBrand = brand?.trim() || null;
  if (!cleanTitle && !cleanBrand) return 0;

  const viewer = await getViewer();
  if (viewer.mode === 'live') {
    try {
      const admin = createAdminClient();
      const { data, error } = await admin.rpc('get_watchlist_demand', {
        p_title: cleanTitle || cleanBrand || '',
        p_brand: cleanBrand,
      });
      if (!error && typeof data === 'number') {
        return data;
      }
    } catch {
      // fallback bên dưới
    }
  }

  const allWatchlists = getOfflineWatchlists();
  return countMatchingWatchlistDemand(cleanTitle, cleanBrand, allWatchlists, excludeUserId);
}
