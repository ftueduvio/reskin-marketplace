// =====================================================================================
// ReSkin — Dữ liệu dự phòng (offline) cho Sàn giao dịch, Người bán FTU & Watchlists
// Phản chiếu 100% 50 sản phẩm + 2 người bán uy tín + watchlists trong supabase/seed.sql
// để localhost:3005 hoạt động trọn vẹn ngay cả khi chưa cấu hình .env.local.
// =====================================================================================

import type { ProductRow, PublicProfileRow, WatchlistRow } from '@/types/database';
import { DEMO_USERS } from '@/lib/demo-users';
import { CATALOG_50, VERIFIED_PRODUCT_PHOTOS } from '@/data/catalog-50';

const MINH_ANH = DEMO_USERS[0].id;
const KHANH_LINH = DEMO_USERS[1].id;
const THAO_VY = DEMO_USERS[2].id;
const ARBITER = DEMO_USERS[3].id;
const HAI_YEN = '55555555-5555-4555-8555-555555555555';

export function savedProductsCookieName(userId: string): string {
  return `reskin_saved_${userId}`;
}

export function offlineWatchlistsCookieName(userId: string): string {
  return `reskin_watchlists_${userId}`;
}

export const OFFLINE_PRODUCTS_COOKIE = 'reskin_offline_products';

function isoOffsetDays(deltaDays: number, now: Date): string {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return d.toISOString().slice(0, 10);
}

export function getOfflinePublicProfiles(): Record<string, PublicProfileRow> {
  return {
    [KHANH_LINH]: {
      id: KHANH_LINH,
      full_name: 'Khánh Linh (FTU K62)',
      avatar_url: 'https://i.pravatar.cc/160?img=32',
      campus_area: 'ĐH FTU',
      trust_score: 98,
      completed_orders_count: 14,
      total_orders_count: 14,
      completion_rate: 100,
      avg_packing_minutes: 35,
      is_banned: false,
      review_tags: [
        { tag: '#HàngĐúngMôTả', count: 12 },
        { tag: '#GóiKỹ5Lớp', count: 9 },
        { tag: '#ChuẩnBillMall', count: 11 },
      ],
      review_count: 14,
      created_at: '2026-07-20T08:00:00Z',
    },
    [THAO_VY]: {
      id: THAO_VY,
      full_name: 'Thảo Vy (FTU K61)',
      avatar_url: 'https://i.pravatar.cc/160?img=25',
      campus_area: 'ĐH FTU',
      trust_score: 96,
      completed_orders_count: 9,
      total_orders_count: 10,
      completion_rate: 90,
      avg_packing_minutes: 48,
      is_banned: false,
      review_tags: [
        { tag: '#HàngĐúngMôTả', count: 8 },
        { tag: '#ChuẩnBillMall', count: 7 },
        { tag: '#GiaoĐúngHẹnFTU', count: 5 },
      ],
      review_count: 9,
      created_at: '2026-08-10T08:00:00Z',
    },
    [MINH_ANH]: {
      id: MINH_ANH,
      full_name: 'Minh Anh',
      avatar_url: 'https://i.pravatar.cc/160?img=47',
      campus_area: 'ĐH FTU',
      trust_score: 100,
      completed_orders_count: 2,
      total_orders_count: 2,
      completion_rate: 100,
      avg_packing_minutes: 30,
      is_banned: false,
      review_tags: [{ tag: '#HàngĐúngMôTả', count: 2 }],
      review_count: 2,
      created_at: '2026-09-25T08:00:00Z',
    },
    [ARBITER]: {
      id: ARBITER,
      full_name: 'Trọng tài ReSkin',
      avatar_url: null,
      campus_area: 'ĐH FTU',
      trust_score: 100,
      completed_orders_count: 0,
      total_orders_count: 0,
      completion_rate: null,
      avg_packing_minutes: null,
      is_banned: false,
      review_tags: [],
      review_count: 0,
      created_at: '2026-05-01T08:00:00Z',
    },
  };
}

export function getOfflineProducts(now: Date = new Date()): ProductRow[] {
  return CATALOG_50.map((spec, idx) => {
    const sellerId = spec.seller === 'khanhlinh' ? KHANH_LINH : THAO_VY;
    const isOpened = spec.volume_tier !== 'unopened_100';
    const coverPhoto =
      VERIFIED_PRODUCT_PHOTOS[spec.cover_idx] ?? VERIFIED_PRODUCT_PHOTOS[0];
    const verifyPhoto =
      VERIFIED_PRODUCT_PHOTOS[spec.verify_idx] ?? VERIFIED_PRODUCT_PHOTOS[11];

    return {
      id: spec.id,
      seller_id: sellerId,
      title: spec.title,
      brand: spec.brand,
      category_slug: spec.category_slug,
      product_category: spec.product_category,
      undertone: spec.undertone,
      inci_ingredients: [...spec.inci],
      key_highlights: [...spec.highlights],
      price: spec.price,
      original_price: spec.original_price,
      total_capacity_ml: spec.total_ml,
      remaining_capacity_ml: spec.remaining_ml,
      volume_tier: spec.volume_tier,
      is_opened: isOpened,
      opened_at:
        isOpened && spec.opened_days_ago !== null
          ? isoOffsetDays(-spec.opened_days_ago, now)
          : null,
      expiry_date: isoOffsetDays(spec.expiry_days_ahead, now),
      pao_months: spec.pao_months,
      pass_reason: spec.pass_reason,
      meetup_area: spec.meetup_area,
      cover_photo_url: coverPhoto,
      verification_photo_url: verifyPhoto,
      invoice_url: spec.is_verified ? `${sellerId}/products/${spec.id.slice(-8)}/invoice.webp` : null,
      batch_code_url: spec.is_verified ? `${sellerId}/products/${spec.id.slice(-8)}/batch.webp` : null,
      batch_code_text: spec.batch_code,
      retailer_source: spec.retailer,
      is_verified: spec.is_verified,
      status: 'available',
      created_at: new Date(now.getTime() - (idx + 1) * 2 * 3_600_000).toISOString(),
    };
  });
}

export function getOfflineWatchlists(now: Date = new Date()): WatchlistRow[] {
  const created = now.toISOString();
  return [
    {
      id: 'd1111111-1111-4111-8111-111111111101',
      user_id: MINH_ANH,
      keyword: 'Laneige Lip Sleeping Mask',
      brand: 'Laneige',
      max_price: 180_000,
      min_volume_tier: '60-80%',
      is_active: true,
      created_at: created,
    },
    {
      id: 'd1111111-1111-4111-8111-111111111102',
      user_id: HAI_YEN,
      keyword: 'Laneige Lip Sleeping Mask',
      brand: 'Laneige',
      max_price: 200_000,
      min_volume_tier: '60-80%',
      is_active: true,
      created_at: created,
    },
    {
      id: 'd1111111-1111-4111-8111-111111111103',
      user_id: MINH_ANH,
      keyword: 'Anessa SPF 50',
      brand: 'Anessa',
      max_price: 200_000,
      min_volume_tier: '60-80%',
      is_active: true,
      created_at: created,
    },
    {
      id: 'd1111111-1111-4111-8111-111111111104',
      user_id: HAI_YEN,
      keyword: 'Centella Air-Fit',
      brand: 'SKIN1004',
      max_price: 180_000,
      min_volume_tier: '90-95%',
      is_active: true,
      created_at: created,
    },
  ];
}

/** Mặc định Minh Anh đã thả tim 2 sản phẩm phổ biến để test ngay trang /saved */
export const DEFAULT_OFFLINE_SAVED_IDS: readonly string[] = [
  'a0000001-0000-4000-8000-000000000001',
  'a0000001-0000-4000-8000-000000000004',
];

/** Tính nhu cầu Reverse Wishlist khớp nguyên tắc RPC get_watchlist_demand trong 002_escrow_rpc.sql */
export function countMatchingWatchlistDemand(
  title: string,
  brand: string | null | undefined,
  watchlists: readonly WatchlistRow[],
  excludeUserId?: string
): number {
  const haystack = `${brand ?? ''} ${title}`.toLowerCase();
  const normalizedBrand = brand?.trim().toLowerCase() ?? null;
  const users = new Set<string>();

  for (const w of watchlists) {
    if (!w.is_active) continue;
    if (excludeUserId && w.user_id === excludeUserId) continue;

    const tokens = w.keyword.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (tokens.length === 0) continue;
    const allTokensMatch = tokens.every((tok) => haystack.includes(tok));
    if (!allTokensMatch) continue;

    if (w.brand && normalizedBrand && w.brand.trim().toLowerCase() !== normalizedBrand) {
      continue;
    }

    users.add(w.user_id);
  }

  return users.size;
}
