'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { toggleSavedProductAction } from '@/actions/marketplace';
import type { ReskinSyncPayload } from '@/app/api/sync/route';
import {
  RESKIN_SYNC_EVENT,
  computeInitials,
  getActiveLocalUser,
  setActiveLocalUser,
  type ActiveAuthUser,
} from '@/lib/auth-storage';
import type { CompactCatalogItem, MarketplaceProduct } from '@/lib/data/marketplace';
import {
  DEFAULT_OFFLINE_SAVED_IDS,
  getOfflineProducts,
  getOfflinePublicProfiles,
  getOfflineWatchlists,
} from '@/lib/data/offline-marketplace';
import type { OrdersWorkbenchData } from '@/lib/data/orders';
import type {
  DigitalSkinId,
  NotificationRow,
  ProfileRow,
  UserAllergenBlacklistRow,
  UserCabinetItemRow,
  VoucherRow,
  WatchlistRow,
} from '@/types/database';

const CACHE_STORAGE_KEY = 'reskin_local_cache_v1';
const USER_POSTS_STORAGE_KEY = 'reskin_user_posts_v1';
const SYNC_ABORT_MS = 4000;

const DEFAULT_SKIN_ID: DigitalSkinId = {
  skin_type: 'combination',
  undertone: 'Neutral',
  irritation_history: ['Alcohol Denat', 'Fragrance'],
  active_ingredients: ['Niacinamide'],
  skin_concerns: ['oil_control', 'pores'],
  completed_at: '2026-11-20T09:00:00Z',
};

const DEFAULT_VOUCHERS: readonly VoucherRow[] = [
  {
    code: 'SHIPZERO16',
    description: 'Miễn 100% phí vận chuyển liên kết (16.000đ) cho đơn giao hàng từ 150.000đ.',
    discount_type: 'freeship',
    discount_value: 16_000,
    max_discount_amount: 16_000,
    min_order_amount: 150_000,
    allowed_delivery_method: 'delivery',
    expires_at: '2027-06-01T00:00:00Z',
    is_active: true,
    created_at: '2026-11-01T00:00:00Z',
  },
  {
    code: 'RESKIN10',
    description: 'Giảm 10% (tối đa 25.000đ) cho mọi đơn từ 100.000đ.',
    discount_type: 'percent',
    discount_value: 10,
    max_discount_amount: 25_000,
    min_order_amount: 100_000,
    allowed_delivery_method: null,
    expires_at: '2027-06-01T00:00:00Z',
    is_active: true,
    created_at: '2026-11-01T00:00:00Z',
  },
];

function buildInitialCatalogProducts(): MarketplaceProduct[] {
  const now = new Date();
  const sellers = getOfflinePublicProfiles();
  return getOfflineProducts(now).map((row) => ({
    ...row,
    seller: sellers[row.seller_id] ?? null,
  }));
}

function buildDefaultProfile(user: ActiveAuthUser | null): ProfileRow {
  const nowIso = new Date().toISOString();
  return {
    id: user?.id ?? '11111111-1111-4111-8111-111111111111',
    full_name: user?.fullName ?? 'Thành viên ReSkin',
    avatar_url: null,
    campus_area: 'ĐH FTU',
    digital_skin_id: DEFAULT_SKIN_ID,
    wallet_balance: 500_000,
    escrow_held_balance: 0,
    outstanding_penalty: 0,
    trust_score: 100,
    completed_orders_count: 0,
    total_orders_count: 0,
    avg_packing_minutes: null,
    is_banned: false,
    is_admin: false,
    no_show_strikes: 0,
    voucher_banned_until: null,
    created_at: nowIso,
    updated_at: nowIso,
  };
}

function buildDefaultOrdersData(
  profile: ProfileRow,
  products: readonly MarketplaceProduct[]
): OrdersWorkbenchData {
  const productsById: Record<string, MarketplaceProduct> = {};
  for (const p of products) productsById[p.id] = p;
  const offlineProfiles = getOfflinePublicProfiles();
  const profilesById: OrdersWorkbenchData['profilesById'] = {
    [profile.id]: {
      id: profile.id,
      full_name: profile.full_name,
      campus_area: profile.campus_area,
      trust_score: profile.trust_score,
    },
    ...Object.fromEntries(
      Object.entries(offlineProfiles).map(([id, p]) => [
        id,
        {
          id: p.id,
          full_name: p.full_name,
          campus_area: p.campus_area,
          trust_score: p.trust_score,
        },
      ])
    ),
  };

  return {
    mode: 'offline',
    activeUserId: profile.id,
    activeUserName: profile.full_name,
    isAdmin: profile.is_admin,
    walletBalance: profile.wallet_balance,
    escrowHeldBalance: profile.escrow_held_balance,
    trustScore: profile.trust_score,
    voucherBannedUntil: profile.voucher_banned_until,
    orders: [],
    offers: [],
    messages: [],
    transactions: [],
    productsById,
    profilesById,
  };
}

/** Không bao giờ lưu chuỗi ảnh base64 nặng vào localStorage để tránh treo luồng chính */
function stripHeavyBase64(product: MarketplaceProduct): MarketplaceProduct {
  const cleanUrl = (url: string | null) =>
    url && url.startsWith('data:') && url.length > 80_000 ? null : url;
  return {
    ...product,
    cover_photo_url: cleanUrl(product.cover_photo_url),
    verification_photo_url: cleanUrl(product.verification_photo_url),
    invoice_url: cleanUrl(product.invoice_url),
    batch_code_url: cleanUrl(product.batch_code_url),
  };
}

interface PersistedCache {
  readonly userId: string;
  readonly profile: ProfileRow;
  readonly savedProductIds: readonly string[];
  readonly cabinetItems: readonly UserCabinetItemRow[];
  readonly blacklist: readonly UserAllergenBlacklistRow[];
  readonly watchlists: readonly WatchlistRow[];
  readonly notifications: readonly NotificationRow[];
  readonly unreadCount: number;
}

function readCachedUserPosts(): MarketplaceProduct[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(USER_POSTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as MarketplaceProduct[]) : [];
  } catch {
    return [];
  }
}

function writeCachedUserPosts(posts: readonly MarketplaceProduct[]): void {
  if (typeof window === 'undefined') return;
  try {
    const safe = posts.slice(0, 12).map(stripHeavyBase64);
    window.localStorage.setItem(USER_POSTS_STORAGE_KEY, JSON.stringify(safe));
  } catch {
    // Bỏ qua khi storage đầy
  }
}

function readPersistedCache(expectedUserId?: string): PersistedCache | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(CACHE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedCache;
    if (!parsed || typeof parsed !== 'object' || !parsed.profile) return null;
    if (expectedUserId && parsed.userId !== expectedUserId) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writePersistedCache(cache: PersistedCache): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CACHE_STORAGE_KEY, JSON.stringify(cache));
  } catch {
    // Bỏ qua khi trình duyệt chặn hoặc hết dung lượng
  }
}

export interface ReskinDataContextValue {
  readonly mode: 'live' | 'offline';
  readonly synced: boolean;
  readonly authUser: ActiveAuthUser | null;
  readonly profile: ProfileRow;
  readonly products: readonly MarketplaceProduct[];
  readonly availableProducts: readonly MarketplaceProduct[];
  readonly compactCatalog: readonly CompactCatalogItem[];
  readonly cabinetItems: readonly UserCabinetItemRow[];
  readonly blacklist: readonly UserAllergenBlacklistRow[];
  readonly ordersData: OrdersWorkbenchData;
  readonly vouchers: readonly VoucherRow[];
  readonly savedProductIds: readonly string[];
  readonly watchlists: readonly WatchlistRow[];
  readonly notifications: readonly NotificationRow[];
  readonly unreadCount: number;
  readonly referenceDate: string;
  readonly syncNow: () => void;
  readonly toggleSavedOptimistic: (productId: string) => void;
  readonly prependOptimisticProduct: (product: MarketplaceProduct) => void;
  readonly applyOptimisticSkinId: (skinId: DigitalSkinId) => void;
  readonly applyOptimisticWalletDelta: (walletDelta: number, escrowDelta?: number) => void;
}

const ReskinDataContext = createContext<ReskinDataContextValue | null>(null);

export function ReskinDataProvider({ children }: { readonly children: React.ReactNode }) {
  const initialProducts = useMemo(() => buildInitialCatalogProducts(), []);
  const [mode, setMode] = useState<'live' | 'offline'>('offline');
  const [synced, setSynced] = useState(false);
  const [authUser, setAuthUser] = useState<ActiveAuthUser | null>(null);
  const [profile, setProfile] = useState<ProfileRow>(() => buildDefaultProfile(null));
  const [products, setProducts] = useState<MarketplaceProduct[]>(initialProducts);
  const [cabinetItems, setCabinetItems] = useState<UserCabinetItemRow[]>([]);
  const [blacklist, setBlacklist] = useState<UserAllergenBlacklistRow[]>([]);
  const [ordersData, setOrdersData] = useState<OrdersWorkbenchData>(() =>
    buildDefaultOrdersData(buildDefaultProfile(null), initialProducts)
  );
  const [vouchers, setVouchers] = useState<readonly VoucherRow[]>(DEFAULT_VOUCHERS);
  const [savedProductIds, setSavedProductIds] = useState<string[]>([...DEFAULT_OFFLINE_SAVED_IDS]);
  const [watchlists, setWatchlists] = useState<WatchlistRow[]>(() =>
    getOfflineWatchlists(new Date()).filter((w) => w.user_id === '11111111-1111-4111-8111-111111111111')
  );
  const [notifications, setNotifications] = useState<NotificationRow[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [referenceDate, setReferenceDate] = useState<string>(() =>
    new Date().toISOString().slice(0, 10)
  );

  const syncInFlightRef = useRef(false);

  // 1. Nạp tức thì 0ms từ localStorage khi mount (Stale-While-Revalidate)
  useEffect(() => {
    const localUser = getActiveLocalUser();
    setAuthUser(localUser);

    const userPosts = readCachedUserPosts();
    if (userPosts.length > 0) {
      setProducts((prev) => {
        const seen = new Set<string>();
        const merged: MarketplaceProduct[] = [];
        for (const p of [...userPosts, ...prev]) {
          if (seen.has(p.id)) continue;
          seen.add(p.id);
          merged.push(p);
        }
        return merged;
      });
    }

    const cached = readPersistedCache(localUser?.id);
    if (cached) {
      setProfile(cached.profile);
      setSavedProductIds([...cached.savedProductIds]);
      setCabinetItems([...cached.cabinetItems]);
      setBlacklist([...cached.blacklist]);
      setWatchlists([...cached.watchlists]);
      setNotifications([...cached.notifications]);
      setUnreadCount(cached.unreadCount);
    } else if (localUser) {
      const freshProfile = buildDefaultProfile(localUser);
      setProfile(freshProfile);
      setOrdersData((prev) => ({
        ...prev,
        activeUserId: freshProfile.id,
        activeUserName: freshProfile.full_name,
        walletBalance: freshProfile.wallet_balance,
      }));
    }
  }, []);

  // 2. Đồng bộ ngầm với Supabase qua GET /api/sync (AbortController 4000ms)
  const syncNow = useCallback(() => {
    if (typeof window === 'undefined' || syncInFlightRef.current) return;
    syncInFlightRef.current = true;

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), SYNC_ABORT_MS);

    void fetch('/api/sync', {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: ReskinSyncPayload | { ok: false } | null) => {
        if (!data || !data.ok) return;

        setMode(data.mode);
        setSynced(true);
        setProfile(data.profile);
        setCabinetItems([...data.cabinetItems]);
        setBlacklist([...data.blacklist]);
        setOrdersData(data.ordersData);
        setVouchers(data.vouchers);
        setSavedProductIds([...data.savedProductIds]);
        setWatchlists([...data.watchlists]);
        setNotifications([...data.notifications]);
        setUnreadCount(data.unreadCount);
        setReferenceDate(data.referenceDate);

        // Hợp nhất sản phẩm Supabase + sản phẩm vừa đăng cục bộ (khử trùng theo id)
        const cachedPosts = readCachedUserPosts();
        const mergedProducts: MarketplaceProduct[] = [];
        const seenIds = new Set<string>();
        for (const p of [...data.products, ...cachedPosts]) {
          if (seenIds.has(p.id)) continue;
          seenIds.add(p.id);
          mergedProducts.push(p);
        }
        setProducts(mergedProducts);

        // Cập nhật lại authUser nếu server đã trả tên thật / UUID thật từ Supabase
        if (data.isAuthenticated) {
          const syncedUser: ActiveAuthUser = {
            id: data.userId,
            fullName: data.userName,
            phone: data.authPhone ?? '',
            email: data.authEmail ?? '',
            initials: computeInitials(data.userName),
            mode: data.mode === 'live' ? 'supabase' : 'local',
          };
          setAuthUser(syncedUser);
          setActiveLocalUser(syncedUser);
        }

        writePersistedCache({
          userId: data.userId,
          profile: data.profile,
          savedProductIds: data.savedProductIds,
          cabinetItems: data.cabinetItems,
          blacklist: data.blacklist,
          watchlists: data.watchlists,
          notifications: data.notifications,
          unreadCount: data.unreadCount,
        });
      })
      .catch(() => {
        // Mạng chậm / quá 4000ms -> tiếp tục vận hành mượt bằng dữ liệu đệm RAM/localStorage
      })
      .finally(() => {
        window.clearTimeout(timeoutId);
        syncInFlightRef.current = false;
      });
  }, []);

  useEffect(() => {
    syncNow();
    const onSyncEvent = () => {
      const localUser = getActiveLocalUser();
      if (localUser) {
        setAuthUser(localUser);
        setProfile((prev) => ({
          ...prev,
          id: localUser.id,
          full_name: localUser.fullName,
        }));
      }
      syncNow();
    };
    window.addEventListener(RESKIN_SYNC_EVENT, onSyncEvent);
    return () => {
      window.removeEventListener(RESKIN_SYNC_EVENT, onSyncEvent);
    };
  }, [syncNow]);

  // Cập nhật lạc quan: Lưu / Bỏ lưu yêu thích tức thì 0ms
  const toggleSavedOptimistic = useCallback((productId: string) => {
    setSavedProductIds((prev) =>
      prev.includes(productId) ? prev.filter((id) => id !== productId) : [productId, ...prev]
    );
    void toggleSavedProductAction(productId)
      .then((res) => {
        if (res.ok) {
          setSavedProductIds(res.data.savedIds);
        }
      })
      .catch(() => {
        // Giữ nguyên trạng thái lạc quan khi offline
      });
  }, []);

  // Cập nhật lạc quan: Thêm bài đăng bán mới lên đầu sàn tức thì 0ms
  const prependOptimisticProduct = useCallback((product: MarketplaceProduct) => {
    setProducts((prev) => {
      const next = [product, ...prev.filter((p) => p.id !== product.id)];
      const existingPosts = readCachedUserPosts().filter((p) => p.id !== product.id);
      writeCachedUserPosts([product, ...existingPosts]);
      return next;
    });
  }, []);

  // Cập nhật lạc quan: Hồ sơ cơ địa da ngay lập tức
  const applyOptimisticSkinId = useCallback((skinId: DigitalSkinId) => {
    setProfile((prev) => ({ ...prev, digital_skin_id: skinId }));
  }, []);

  // Cập nhật lạc quan: Số dư ví bảo chứng
  const applyOptimisticWalletDelta = useCallback((walletDelta: number, escrowDelta = 0) => {
    setProfile((prev) => ({
      ...prev,
      wallet_balance: Math.max(0, prev.wallet_balance + walletDelta),
      escrow_held_balance: Math.max(0, prev.escrow_held_balance + escrowDelta),
    }));
    setOrdersData((prev) => ({
      ...prev,
      walletBalance: Math.max(0, prev.walletBalance + walletDelta),
      escrowHeldBalance: Math.max(0, prev.escrowHeldBalance + escrowDelta),
    }));
  }, []);

  const availableProducts = useMemo(
    () => products.filter((p) => p.status === 'available'),
    [products]
  );

  const compactCatalog = useMemo<CompactCatalogItem[]>(
    () =>
      availableProducts.map((p) => ({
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
      })),
    [availableProducts]
  );

  const value = useMemo<ReskinDataContextValue>(
    () => ({
      mode,
      synced,
      authUser,
      profile,
      products,
      availableProducts,
      compactCatalog,
      cabinetItems,
      blacklist,
      ordersData,
      vouchers,
      savedProductIds,
      watchlists,
      notifications,
      unreadCount,
      referenceDate,
      syncNow,
      toggleSavedOptimistic,
      prependOptimisticProduct,
      applyOptimisticSkinId,
      applyOptimisticWalletDelta,
    }),
    [
      mode,
      synced,
      authUser,
      profile,
      products,
      availableProducts,
      compactCatalog,
      cabinetItems,
      blacklist,
      ordersData,
      vouchers,
      savedProductIds,
      watchlists,
      notifications,
      unreadCount,
      referenceDate,
      syncNow,
      toggleSavedOptimistic,
      prependOptimisticProduct,
      applyOptimisticSkinId,
      applyOptimisticWalletDelta,
    ]
  );

  return <ReskinDataContext.Provider value={value}>{children}</ReskinDataContext.Provider>;
}

export function useReskinData(): ReskinDataContextValue {
  const ctx = useContext(ReskinDataContext);
  if (!ctx) {
    throw new Error('useReskinData phải được dùng bên trong ReskinDataProvider.');
  }
  return ctx;
}
