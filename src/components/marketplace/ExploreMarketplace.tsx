'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ChevronDown,
  Filter,
  GitCompareArrows,
  Plus,
  RotateCcw,
  X,
} from 'lucide-react';
import type { CategorySlug, DigitalSkinId, VolumeTier } from '@/types/database';
import type { MarketplaceProduct } from '@/lib/data/marketplace';
import type { CompatibilityResult } from '@/lib/domain/compatibility';
import {
  detectRoutineConflicts,
  type RoutineCabinetItemInput,
} from '@/lib/domain/conflict';
import { calculatePaoStatus } from '@/lib/domain/pao';
import { useReskinData } from '@/components/shared/ReskinDataContext';
import {
  CAMPUS_AREA_OPTIONS,
  CATEGORY_LABELS,
  VOLUME_TIER_LABELS,
  VOLUME_TIER_SHORT,
} from '@/lib/marketplace-constants';
import { getQuizFlowState, type QuizFlowState } from '@/lib/skin-quiz-storage';
import { cn, formatProductTitle, formatVnd } from '@/lib/utils';
import { AuthenticityGuideModal } from './AuthenticityGuideModal';
import { MAX_COMPARE_ITEMS, useCompare } from './CompareContext';
import { CategoryIllustrationIcon } from './CosmeticVisuals';
import { MarketplaceProductCard } from './MarketplaceProductCard';
import { ProductThumbnail } from './ProductThumbnail';

export interface ScoredMarketplaceItem {
  readonly product: MarketplaceProduct;
  readonly compatibility: CompatibilityResult;
}

interface ExploreMarketplaceProps {
  readonly initialItems: readonly ScoredMarketplaceItem[];
  readonly initialSavedIds: readonly string[];
  readonly initialQuery: string;
  readonly digitalSkinId: DigitalSkinId | null;
  readonly cabinetItems: readonly RoutineCabinetItemInput[];
  readonly referenceDate: string;
}

type SortKey = 'match' | 'price_asc' | 'price_desc' | 'newest';

const ACTIVE_TO_ROUTINE: Record<string, { inci: string; slot: 'AM' | 'PM' | 'BOTH' }> = {
  retinol: { inci: 'Retinol', slot: 'PM' },
  aha: { inci: 'Glycolic Acid', slot: 'PM' },
  bha: { inci: 'Salicylic Acid', slot: 'PM' },
  'vitamin c': { inci: 'Ascorbic Acid', slot: 'AM' },
  niacinamide: { inci: 'Niacinamide', slot: 'BOTH' },
  'benzoyl peroxide': { inci: 'Benzoyl Peroxide', slot: 'PM' },
};

function buildEffectiveRoutineItems(
  cabinetItems: readonly RoutineCabinetItemInput[],
  skinId: DigitalSkinId | null
): RoutineCabinetItemInput[] {
  const safeCabinet = cabinetItems.filter((item) => item.reaction_status === 'safe');
  if (!skinId || skinId.active_ingredients.length === 0) {
    return safeCabinet;
  }

  const existingInci = new Set(
    safeCabinet.flatMap((item) => item.inci_ingredients.map((i) => i.trim().toLowerCase()))
  );

  const bySlot: Record<'AM' | 'PM' | 'BOTH', string[]> = { AM: [], PM: [], BOTH: [] };
  for (const raw of skinId.active_ingredients) {
    const mapped = ACTIVE_TO_ROUTINE[raw.trim().toLowerCase()];
    if (!mapped) continue;
    if (existingInci.has(mapped.inci.toLowerCase())) continue;
    bySlot[mapped.slot].push(mapped.inci);
  }

  const synthetic: RoutineCabinetItemInput[] = [];
  (['AM', 'PM', 'BOTH'] as const).forEach((slot) => {
    if (bySlot[slot].length > 0) {
      synthetic.push({
        id: `skin-id-actives-${slot}`,
        product_name: 'Quy trình đang dùng theo Hồ sơ cơ địa da',
        inci_ingredients: bySlot[slot],
        reaction_status: 'safe',
        usage_slot: slot,
      });
    }
  });

  return [...safeCabinet, ...synthetic];
}

const CATEGORY_ORDER: readonly CategorySlug[] = [
  'sunscreen',
  'serum',
  'moisturizer',
  'cleanser',
  'lipstick',
  'cushion',
];

const VOLUME_ORDER: readonly VolumeTier[] = ['unopened_100', '90-95%', '60-80%', '30-50%'];

const SEED_PRODUCT_ID_PREFIX = 'a0000001-0000-4000-8000-';

function isUserPostedProduct(productId: string): boolean {
  return !productId.startsWith(SEED_PRODUCT_ID_PREFIX);
}

export function ExploreMarketplace({
  initialItems,
  initialSavedIds,
  initialQuery,
  digitalSkinId,
  cabinetItems,
  referenceDate,
}: ExploreMarketplaceProps) {
  const [area, setArea] = useState<string>('Tất cả');
  const [selectedCategories, setSelectedCategories] = useState<CategorySlug[]>([]);
  const [selectedVolumes, setSelectedVolumes] = useState<VolumeTier[]>([]);
  const [maxBudget, setMaxBudget] = useState<number>(500_000);
  const [onlyVerified, setOnlyVerified] = useState(false);
  const [onlyHighMatch, setOnlyHighMatch] = useState(false);
  const [sortBy, setSortBy] = useState<SortKey>('match');
  const [query, setQuery] = useState(initialQuery);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [quizFlowState, setQuizFlowState] = useState<QuizFlowState>('skipped');

  const { toggleSavedOptimistic } = useReskinData();
  const [savedIds, setSavedIds] = useState<string[]>([...initialSavedIds]);

  useEffect(() => {
    setSavedIds([...initialSavedIds]);
  }, [initialSavedIds]);

  useEffect(() => {
    setQuizFlowState(getQuizFlowState());
  }, []);

  const {
    compareItems,
    limitWarning,
    isInCompare,
    toggleCompare,
    removeFromCompare,
    clearCompare,
    openAddModal,
    openCompareModal,
  } = useCompare();

  const [authenticityProduct, setAuthenticityProduct] = useState<MarketplaceProduct | null>(null);
  const [compareGuideNotice, setCompareGuideNotice] = useState<string | null>(null);

  useEffect(() => {
    if (compareItems.length > 0 && compareGuideNotice) {
      setCompareGuideNotice(null);
    }
  }, [compareItems.length, compareGuideNotice]);

  const handleOpenAuthenticity = useCallback((product: MarketplaceProduct) => {
    setAuthenticityProduct(product);
  }, []);

  const handleCloseAuthenticity = useCallback(() => {
    setAuthenticityProduct(null);
  }, []);

  const handleOpenCompareClick = () => {
    if (compareItems.length === 0) {
      setCompareGuideNotice(
        'Bạn chưa chọn sản phẩm nào. Hãy bấm “+ So sánh” trên ít nhất 1 thẻ sản phẩm hoặc bấm dấu + để chọn nhanh.'
      );
      return;
    }
    setCompareGuideNotice(null);
    openCompareModal();
  };

  const effectiveRoutineItems = useMemo(
    () => buildEffectiveRoutineItems(cabinetItems, digitalSkinId),
    [cabinetItems, digitalSkinId]
  );

  const toggleCategory = (slug: CategorySlug) => {
    setSelectedCategories((prev) =>
      prev.includes(slug) ? prev.filter((c) => c !== slug) : [...prev, slug]
    );
  };

  const toggleVolume = (tier: VolumeTier) => {
    setSelectedVolumes((prev) =>
      prev.includes(tier) ? prev.filter((v) => v !== tier) : [...prev, tier]
    );
  };

  const resetFilters = () => {
    setArea('Tất cả');
    setSelectedCategories([]);
    setSelectedVolumes([]);
    setMaxBudget(500_000);
    setOnlyVerified(false);
    setOnlyHighMatch(false);
    setQuery('');
  };

  const activeFilterCount =
    (area !== 'Tất cả' ? 1 : 0) +
    selectedCategories.length +
    selectedVolumes.length +
    (maxBudget < 500_000 ? 1 : 0) +
    (onlyVerified ? 1 : 0) +
    (onlyHighMatch ? 1 : 0);

  const hasActiveFilters = activeFilterCount > 0 || query.trim().length > 0;

  const savedSet = useMemo(() => new Set(savedIds), [savedIds]);

  // Tính sẵn PAO, xung đột hoạt chất, tiêu đề sạch và chuỗi tìm kiếm 1 lần trong useMemo
  const preparedItems = useMemo(
    () =>
      initialItems.map(({ product, compatibility }) => {
        const cleanTitle = formatProductTitle(product.title);
        const pao = calculatePaoStatus(
          product.is_opened ? product.opened_at : null,
          product.pao_months,
          product.expiry_date,
          referenceDate
        );
        const routineConflicts = detectRoutineConflicts(
          {
            title: product.title,
            category_slug: product.category_slug,
            inci_ingredients: product.inci_ingredients,
          },
          effectiveRoutineItems
        );
        const searchHaystack = `${product.brand} ${cleanTitle} ${product.title} ${product.inci_ingredients.join(' ')} ${product.meetup_area}`.toLowerCase();
        return {
          product,
          cleanTitle,
          compatibility,
          pao,
          topConflict: routineConflicts[0] ?? null,
          isUserPost: isUserPostedProduct(product.id),
          searchHaystack,
        };
      }),
    [initialItems, effectiveRoutineItems, referenceDate]
  );

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();

    const list = preparedItems.filter(({ product, compatibility, searchHaystack }) => {
      if (area !== 'Tất cả' && product.meetup_area !== area) return false;
      if (selectedCategories.length > 0 && !selectedCategories.includes(product.category_slug)) {
        return false;
      }
      if (selectedVolumes.length > 0 && !selectedVolumes.includes(product.volume_tier)) {
        return false;
      }
      if (maxBudget < 500_000 && product.price > maxBudget) return false;
      if (onlyVerified && !product.is_verified) return false;
      if (onlyHighMatch && compatibility.score < 90) return false;
      if (q && !searchHaystack.includes(q)) return false;
      return true;
    });

    const sorted = [...list];
    sorted.sort((a, b) => {
      switch (sortBy) {
        case 'price_asc':
          return a.product.price - b.product.price;
        case 'price_desc':
          return b.product.price - a.product.price;
        case 'newest':
          return new Date(b.product.created_at).getTime() - new Date(a.product.created_at).getTime();
        case 'match':
        default: {
          if (a.isUserPost !== b.isUserPost) {
            return a.isUserPost ? -1 : 1;
          }
          if (a.isUserPost && b.isUserPost) {
            return new Date(b.product.created_at).getTime() - new Date(a.product.created_at).getTime();
          }
          if (b.compatibility.score !== a.compatibility.score) {
            return b.compatibility.score - a.compatibility.score;
          }
          if (Number(b.product.is_verified) !== Number(a.product.is_verified)) {
            return Number(b.product.is_verified) - Number(a.product.is_verified);
          }
          return a.product.price - b.product.price;
        }
      }
    });

    return sorted;
  }, [
    preparedItems,
    area,
    selectedCategories,
    selectedVolumes,
    maxBudget,
    onlyVerified,
    onlyHighMatch,
    query,
    sortBy,
  ]);

  const handleToggleSave = useCallback(
    (productId: string) => {
      setSavedIds((prev) =>
        prev.includes(productId) ? prev.filter((id) => id !== productId) : [productId, ...prev]
      );
      toggleSavedOptimistic(productId);
    },
    [toggleSavedOptimistic]
  );

  const showSkippedBanner = digitalSkinId === null || (quizFlowState === 'skipped' && digitalSkinId === null);

  return (
    <div className="space-y-5">
      {/* Thanh nhắc khảo sát da khi người dùng chưa hoàn tất khảo sát */}
      {showSkippedBanner && (
        <div className="flex flex-col gap-3 rounded-2xl border border-jade-100 bg-gradient-to-r from-jade-50 to-forest-50 p-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-5">
          <p className="w-full text-sm leading-relaxed text-forest-900 sm:min-w-0 sm:flex-1">
            <span className="font-bold text-forest-900">Bạn chưa khảo sát da</span>
            {' - Kiểm tra nhanh độ hợp da và kích ứng'}
          </p>
          <Link
            href="/skin-quiz"
            className="inline-flex w-full shrink-0 items-center justify-center rounded-full bg-forest-900 px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-forest-800 active:bg-forest-950 sm:w-auto"
          >
            Khảo sát da
          </Link>
        </div>
      )}

      {/* Thanh điều khiển Bộ lọc thông minh + Sắp xếp gọn 1 hàng trên Mobile (< lg) */}
      <div className="flex items-center gap-2 lg:hidden">
        <button
          type="button"
          onClick={() => setMobileFiltersOpen((v) => !v)}
          aria-expanded={mobileFiltersOpen}
          className={cn(
            'flex h-10 flex-1 items-center justify-between gap-2 rounded-xl border px-3 text-xs font-bold transition',
            mobileFiltersOpen || activeFilterCount > 0
              ? 'border-forest-900 bg-forest-50 text-forest-900'
              : 'border-slate-200 bg-white text-slate-800'
          )}
        >
          <span className="inline-flex items-center gap-1.5">
            <Filter className="size-3.5 text-jade-700" aria-hidden="true" />
            <span>Bộ lọc ({activeFilterCount})</span>
          </span>
          <ChevronDown
            className={cn('size-4 text-slate-500 transition', mobileFiltersOpen && 'rotate-180')}
            aria-hidden="true"
          />
        </button>

        <label className="flex h-10 flex-1 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-500">
          <span className="sr-only">Sắp xếp</span>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortKey)}
            className="w-full bg-transparent text-xs font-bold text-slate-800 focus:outline-none"
          >
            <option value="match">Phù hợp da nhất</option>
            <option value="price_asc">Giá thấp → cao</option>
            <option value="price_desc">Giá cao → thấp</option>
            <option value="newest">Mới đăng nhất</option>
          </select>
        </label>
      </div>

      {/* Bố cục 3 cột độc lập chuẩn Trynest */}
      <div className="grid items-start gap-6 lg:grid-cols-[268px_minmax(0,1fr)_280px] xl:grid-cols-[268px_minmax(0,1fr)_304px]">
        {/* ================= CỘT TRÁI: BỘ LỌC THÔNG MINH (gọn thả xuống trên mobile, cuộn độc lập trên desktop) ================= */}
        <aside
          className={cn(
            mobileFiltersOpen ? 'block animate-fade-up' : 'hidden',
            'max-h-none overflow-visible overscroll-contain lg:sticky lg:top-[128px] lg:block lg:max-h-[calc(100vh-144px)] lg:overflow-y-auto lg:pb-6 lg:pr-1.5 reskin-sidebar-scroll'
          )}
          aria-label="Bộ lọc thông minh"
        >
          <div className="rs-card-pad space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <p className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
              <Filter className="size-4 text-jade-700" aria-hidden="true" />
              Bộ lọc thông minh
            </p>
            <button
              type="button"
              onClick={resetFilters}
              disabled={!hasActiveFilters}
              className="inline-flex items-center gap-1 text-xs font-semibold text-jade-700 transition hover:text-forest-900 disabled:text-slate-300"
            >
              <RotateCcw className="size-3" aria-hidden="true" />
              Đặt lại
            </button>
          </div>

          {/* Khu vực nhận */}
          <div>
            <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">
              Khu vực nhận
            </p>
            <div className="flex flex-wrap gap-1.5">
              {CAMPUS_AREA_OPTIONS.map((opt) => {
                const active = area === opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setArea(opt)}
                    className={cn(
                      'rounded-xl border px-3 py-1.5 text-xs font-semibold transition',
                      active
                        ? 'border-forest-900 bg-forest-900 text-white'
                        : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50'
                    )}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Danh mục */}
          <div>
            <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">
              Loại sản phẩm
            </p>
            <div className="flex flex-wrap gap-1.5">
              {CATEGORY_ORDER.map((slug) => {
                const active = selectedCategories.includes(slug);
                return (
                  <button
                    key={slug}
                    type="button"
                    onClick={() => toggleCategory(slug)}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition-colors',
                      active
                        ? 'border-jade-700 bg-jade-50 text-jade-800'
                        : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50'
                    )}
                  >
                    <CategoryIllustrationIcon categorySlug={slug} className="size-4" />
                    <span>{CATEGORY_LABELS[slug]}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Tình trạng sản phẩm */}
          <div>
            <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">
              Tình trạng sản phẩm
            </p>
            <div className="space-y-1.5">
              {VOLUME_ORDER.map((tier) => {
                const checked = selectedVolumes.includes(tier);
                return (
                  <label
                    key={tier}
                    className="flex cursor-pointer items-center gap-2.5 rounded-lg px-1.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleVolume(tier)}
                      className="size-4 rounded border-slate-300 accent-forest-900"
                    />
                    <span>{VOLUME_TIER_LABELS[tier]}</span>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Ngân sách */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Ngân sách tối đa
              </p>
              <span className="text-xs font-extrabold tabular-nums text-forest-900">
                {maxBudget >= 500_000 ? '500.000đ+' : formatVnd(maxBudget)}
              </span>
            </div>
            <input
              type="range"
              min={50_000}
              max={500_000}
              step={10_000}
              value={maxBudget}
              onChange={(e) => setMaxBudget(Number(e.target.value))}
              aria-label="Ngân sách tối đa"
              className="w-full cursor-pointer accent-jade-700"
            />
            <div className="mt-1 flex justify-between text-[11px] tabular-nums text-slate-400">
              <span>50k</span>
              <span>250k</span>
              <span>500k+</span>
            </div>
          </div>

          {/* 2 nút gạt chất lượng (chuẩn Trynest toggles) */}
          <div className="space-y-3 border-t border-slate-100 pt-4">
            <label className="flex cursor-pointer items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-slate-800">Chỉ hiện 3 mức an toàn</p>
                <p className="text-[11px] text-slate-400">Có ảnh kiểm chứng, hóa đơn chính hãng và mã lô sản xuất</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={onlyVerified}
                onClick={() => setOnlyVerified((v) => !v)}
                className={cn(
                  'relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors',
                  onlyVerified ? 'bg-jade-700' : 'bg-slate-200'
                )}
              >
                <span
                  className={cn(
                    'mt-0.5 inline-block size-5 rounded-full bg-white shadow-xs transition-transform',
                    onlyVerified ? 'translate-x-5.5' : 'translate-x-0.5'
                  )}
                />
              </button>
            </label>

            <label className="flex cursor-pointer items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-slate-800">Chỉ hiện Hợp da 90%+</p>
                <p className="text-[11px] text-slate-400">An toàn theo Hồ sơ cơ địa da</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={onlyHighMatch}
                onClick={() => setOnlyHighMatch((v) => !v)}
                className={cn(
                  'relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors',
                  onlyHighMatch ? 'bg-forest-900' : 'bg-slate-200'
                )}
              >
                <span
                  className={cn(
                    'mt-0.5 inline-block size-5 rounded-full bg-white shadow-xs transition-transform',
                    onlyHighMatch ? 'translate-x-5.5' : 'translate-x-0.5'
                  )}
                />
              </button>
            </label>
          </div>

            <div className="hidden rounded-xl bg-forest-900 px-4 py-2.5 text-center text-xs font-bold text-white tabular-nums lg:block">
              Đang hiện {filteredItems.length} / {initialItems.length} sản phẩm
            </div>
            <div className="grid grid-cols-2 gap-2 pt-1 lg:hidden">
              <button
                type="button"
                onClick={resetFilters}
                disabled={!hasActiveFilters}
                className="rs-btn-outline rs-btn-sm justify-center"
              >
                Đặt lại
              </button>
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                className="rs-btn-primary rs-btn-sm justify-center tabular-nums"
              >
                Áp dụng ({filteredItems.length})
              </button>
            </div>
          </div>
        </aside>

        {/* ================= CỘT GIỮA: DANH SÁCH THẺ NGANG TRYNEST ================= */}
        <section className="min-w-0 flex-1 space-y-4" aria-label="Danh sách sản phẩm">
          {/* Thanh thống kê + Filter chips + Sắp xếp */}
          <div className="rs-card px-4 py-3.5 sm:px-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-extrabold text-slate-900">
                  <span className="tabular-nums text-jade-700">{filteredItems.length}</span> sản phẩm phù hợp bộ lọc
                </p>
                <p className="text-xs text-slate-500">
                  Xếp hạng tự động theo độ tương thích làn da & xác thực 3 mức an toàn
                </p>
              </div>
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                Sắp xếp:
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortKey)}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 focus:border-jade-700 focus:outline-none"
                >
                  <option value="match">Phù hợp da nhất</option>
                  <option value="price_asc">Giá thấp đến cao</option>
                  <option value="price_desc">Giá cao đến thấp</option>
                  <option value="newest">Mới đăng nhất</option>
                </select>
              </label>
            </div>

            {/* Thanh danh mục nhanh kèm biểu tượng minh họa mỹ phẩm */}
            <div className="mt-3 flex items-center gap-1.5 overflow-x-auto border-t border-slate-100 pt-3 scrollbar-none">
              {CATEGORY_ORDER.map((slug) => {
                const active = selectedCategories.includes(slug);
                return (
                  <button
                    key={`bar-${slug}`}
                    type="button"
                    onClick={() => toggleCategory(slug)}
                    className={cn(
                      'inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold transition-colors',
                      active
                        ? 'border-forest-900 bg-forest-900 text-white'
                        : 'border-slate-200/90 bg-slate-50/75 text-slate-700 hover:border-jade-600 hover:bg-white'
                    )}
                  >
                    <CategoryIllustrationIcon categorySlug={slug} className="size-4" />
                    <span>{CATEGORY_LABELS[slug]}</span>
                  </button>
                );
              })}
            </div>

            {hasActiveFilters && (
              <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-3">
                {query.trim() && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    className="rs-chip border-forest-200 bg-forest-50 text-forest-900"
                  >
                    Từ khóa: “{query.trim()}”
                    <X className="size-3" aria-hidden="true" />
                  </button>
                )}
                {area !== 'Tất cả' && (
                  <button
                    type="button"
                    onClick={() => setArea('Tất cả')}
                    className="rs-chip border-jade-100 bg-jade-50 text-jade-800"
                  >
                    Khu vực: {area}
                    <X className="size-3" aria-hidden="true" />
                  </button>
                )}
                {selectedCategories.map((slug) => (
                  <button
                    key={slug}
                    type="button"
                    onClick={() => toggleCategory(slug)}
                    className="rs-chip border-jade-100 bg-jade-50 text-jade-800"
                  >
                    {CATEGORY_LABELS[slug]}
                    <X className="size-3" aria-hidden="true" />
                  </button>
                ))}
                {selectedVolumes.map((tier) => (
                  <button
                    key={tier}
                    type="button"
                    onClick={() => toggleVolume(tier)}
                    className="rs-chip border-slate-200 bg-slate-100 text-slate-700"
                  >
                    {VOLUME_TIER_SHORT[tier]}
                    <X className="size-3" aria-hidden="true" />
                  </button>
                ))}
                {maxBudget < 500_000 && (
                  <button
                    type="button"
                    onClick={() => setMaxBudget(500_000)}
                    className="rs-chip border-slate-200 bg-slate-100 tabular-nums text-slate-700"
                  >
                    Dưới {formatVnd(maxBudget)}
                    <X className="size-3" aria-hidden="true" />
                  </button>
                )}
                {onlyVerified && (
                  <button
                    type="button"
                    onClick={() => setOnlyVerified(false)}
                    className="rs-chip border-jade-200 bg-jade-50 text-jade-800"
                  >
                    3 mức an toàn
                    <X className="size-3" aria-hidden="true" />
                  </button>
                )}
                {onlyHighMatch && (
                  <button
                    type="button"
                    onClick={() => setOnlyHighMatch(false)}
                    className="rs-chip border-emerald-200 bg-emerald-50 text-emerald-800"
                  >
                    Hợp da 90%+
                    <X className="size-3" aria-hidden="true" />
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Danh sách thẻ ngang */}
          {filteredItems.length === 0 ? (
            <div className="rs-card-pad flex flex-col items-center gap-3 py-14 text-center">
              <p className="text-base font-extrabold text-slate-900">Không tìm thấy sản phẩm phù hợp</p>
              <p className="max-w-md text-sm text-slate-500">
                Thử nới lỏng ngân sách, bỏ bớt bộ lọc hoặc đặt thông báo săn hàng để ReSkin tự báo khi có người đăng.
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                <button type="button" onClick={resetFilters} className="rs-btn-outline">
                  Đặt lại bộ lọc
                </button>
                <Link href="/saved?tab=watchlist" className="rs-btn-primary">
                  Đặt thông báo săn hàng
                </Link>
              </div>
            </div>
          ) : (
            <ul className="space-y-3.5">
              {filteredItems.map((entry, index) => (
                <MarketplaceProductCard
                  key={entry.product.id}
                  product={entry.product}
                  cleanTitle={entry.cleanTitle}
                  compatibility={entry.compatibility}
                  pao={entry.pao}
                  topConflict={entry.topConflict}
                  isUserPost={entry.isUserPost}
                  isTopMatch={sortBy === 'match' && index === 0 && entry.compatibility.score >= 90}
                  saved={savedSet.has(entry.product.id)}
                  compared={isInCompare(entry.product.id)}
                  onToggleSave={handleToggleSave}
                  onToggleCompare={toggleCompare}
                  onOpenAuthenticity={handleOpenAuthenticity}
                />
              ))}
            </ul>
          )}
        </section>

        {/* ================= CỘT PHẢI: KHAY SO SÁNH TÓM TẮT (cuộn độc lập) ================= */}
        <aside className="max-h-none space-y-4 overflow-visible overscroll-contain lg:sticky lg:top-[128px] lg:max-h-[calc(100vh-144px)] lg:overflow-y-auto lg:pb-28 lg:pr-1.5 reskin-sidebar-scroll">
          {/* Thẻ tóm tắt Khay so sánh (Trynest top-right panel) */}
          <section className="rs-card-pad" aria-label="Tóm tắt khay so sánh">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-1.5 text-sm font-extrabold text-slate-900">
                <GitCompareArrows className="size-4 text-jade-700" aria-hidden="true" />
                So sánh{' '}
                <span className="tabular-nums text-jade-700">
                  ({compareItems.length}/{MAX_COMPARE_ITEMS})
                </span>
              </h2>
              {compareItems.length > 0 && (
                <button
                  type="button"
                  onClick={clearCompare}
                  className="text-xs font-semibold text-slate-400 hover:text-rose-600"
                >
                  Xóa hết
                </button>
              )}
            </div>

            {compareItems.length === 0 ? (
              <p className="mt-2.5 text-xs leading-relaxed text-slate-500">
                Bấm <span className="font-semibold text-slate-700">“+ So sánh”</span> trên thẻ sản phẩm để đối chiếu độ hợp da, dung tích, hạn mở nắp và chứng từ cạnh nhau.
              </p>
            ) : (
              <div className="mt-3 grid grid-cols-3 gap-2">
                {compareItems.map((item) => (
                  <div
                    key={item.id}
                    className="relative rounded-xl border border-slate-200/80 bg-slate-50/60 p-2 text-center"
                  >
                    <button
                      type="button"
                      onClick={() => removeFromCompare(item.id)}
                      aria-label={`Bỏ ${formatProductTitle(item.title)}`}
                      className="absolute right-1 top-1 rounded-full bg-white p-0.5 text-slate-400 shadow-xs hover:text-rose-600"
                    >
                      <X className="size-3" aria-hidden="true" />
                    </button>
                    <ProductThumbnail
                      src={item.cover_photo_url}
                      alt={formatProductTitle(item.title)}
                      brand={item.brand}
                      categorySlug={item.category_slug}
                      productCategory={item.product_category}
                      className="mx-auto mb-1.5 size-12 rounded-lg"
                    />
                    <p className="line-clamp-2 text-[10px] font-bold leading-tight text-slate-800">
                      {formatProductTitle(item.title)}
                    </p>
                  </div>
                ))}
                {Array.from({ length: MAX_COMPARE_ITEMS - compareItems.length }).map((_, i) => (
                  <button
                    key={`empty-${i}`}
                    type="button"
                    onClick={openAddModal}
                    className="flex flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-slate-300 bg-white p-2 text-[10px] font-semibold text-slate-400 transition hover:border-jade-700 hover:text-jade-700"
                  >
                    <Plus className="size-4" aria-hidden="true" />
                    Thêm
                  </button>
                ))}
              </div>
            )}

            {(limitWarning || compareGuideNotice) && (
              <p
                role="status"
                className="mt-2.5 rounded-xl border border-amber-200/80 bg-amber-50 px-3 py-2 text-[11px] font-medium leading-relaxed text-amber-900"
              >
                {limitWarning ?? compareGuideNotice}
              </p>
            )}

            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={handleOpenCompareClick}
                className={cn(
                  'rs-btn-sm flex-1 justify-center text-center',
                  compareItems.length >= 1 ? 'rs-btn-primary' : 'rs-btn-outline'
                )}
              >
                Mở bảng so sánh
              </button>
              {compareItems.length < MAX_COMPARE_ITEMS && (
                <button
                  type="button"
                  onClick={() => {
                    setCompareGuideNotice(null);
                    openAddModal();
                  }}
                  aria-label="Chọn thêm sản phẩm để so sánh"
                  className="rs-btn-outline rs-btn-sm"
                >
                  <Plus className="size-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </section>
        </aside>
      </div>

      {/* Cửa sổ Hướng dẫn phân biệt thật - giả theo từng sản phẩm */}
      <AuthenticityGuideModal
        product={authenticityProduct}
        onClose={handleCloseAuthenticity}
      />
    </div>
  );
}
