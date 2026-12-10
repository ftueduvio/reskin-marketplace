'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import {
  Bell,
  BellOff,
  Check,
  CircleCheck,
  Heart,
  LoaderCircle,
  Plus,
  Trash2,
} from 'lucide-react';
import type { VolumeTier, WatchlistRow } from '@/types/database';
import type { ScoredMarketplaceItem } from './ExploreMarketplace';
import {
  createWatchlistAction,
  deleteWatchlistAction,
  toggleSavedProductAction,
  toggleWatchlistAction,
} from '@/actions/marketplace';
import { VOLUME_TIER_LABELS, VOLUME_TIER_SHORT } from '@/lib/marketplace-constants';
import { cn, formatProductTitle, formatVnd } from '@/lib/utils';
import { CompatibilityRing } from './CompatibilityRing';
import { useCompare } from './CompareContext';
import { ProductThumbnail } from './ProductThumbnail';
import { VerifiedBadge } from './VerifiedBadge';

interface SavedAndWatchlistViewProps {
  readonly initialSavedItems: readonly ScoredMarketplaceItem[];
  readonly initialWatchlists: readonly WatchlistRow[];
  readonly defaultTab: 'saved' | 'watchlist';
}

export function SavedAndWatchlistView({
  initialSavedItems,
  initialWatchlists,
  defaultTab,
}: SavedAndWatchlistViewProps) {
  const [tab, setTab] = useState<'saved' | 'watchlist'>(defaultTab);
  const [savedItems, setSavedItems] = useState<ScoredMarketplaceItem[]>([...initialSavedItems]);
  const [watchlists, setWatchlists] = useState<WatchlistRow[]>([...initialWatchlists]);
  const [keyword, setKeyword] = useState('');
  const [brand, setBrand] = useState('');
  const [maxPrice, setMaxPrice] = useState<string>('180000');
  const [minVolume, setMinVolume] = useState<VolumeTier>('60-80%');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const { isInCompare, toggleCompare } = useCompare();

  const handleRemoveSaved = (productId: string) => {
    setSavedItems((prev) => prev.filter((item) => item.product.id !== productId));
    startTransition(async () => {
      await toggleSavedProductAction(productId);
    });
  };

  const handleCreateWatchlist = (event: React.FormEvent) => {
    event.preventDefault();
    setFeedback(null);
    const parsedPrice = maxPrice.trim() ? Number(maxPrice) : null;

    startTransition(async () => {
      const res = await createWatchlistAction({
        keyword,
        brand: brand.trim() || null,
        max_price: parsedPrice && Number.isFinite(parsedPrice) ? Math.trunc(parsedPrice) : null,
        min_volume_tier: minVolume,
      });

      if (!res.ok) {
        setFeedback({ type: 'err', text: res.error });
        return;
      }

      setWatchlists((prev) => [res.data.watchlist, ...prev]);
      setKeyword('');
      setBrand('');
      setFeedback({ type: 'ok', text: res.message ?? 'Đã tạo Watchlist săn hàng!' });
    });
  };

  const handleToggleWatchlist = (item: WatchlistRow) => {
    const nextActive = !item.is_active;
    setWatchlists((prev) =>
      prev.map((w) => (w.id === item.id ? { ...w, is_active: nextActive } : w))
    );
    startTransition(async () => {
      const res = await toggleWatchlistAction(item.id, nextActive);
      if (!res.ok) {
        setFeedback({ type: 'err', text: res.error });
      }
    });
  };

  const handleDeleteWatchlist = (id: string) => {
    setWatchlists((prev) => prev.filter((w) => w.id !== id));
    startTransition(async () => {
      const res = await deleteWatchlistAction(id);
      if (!res.ok) {
        setFeedback({ type: 'err', text: res.error });
      }
    });
  };

  return (
    <div className="space-y-6">
      {/* Thanh chuyển Tab */}
      <div className="inline-flex rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'saved'}
          onClick={() => setTab('saved')}
          className={cn(
            'inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition',
            tab === 'saved' ? 'bg-forest-900 text-white' : 'text-slate-600 hover:bg-slate-50'
          )}
        >
          <Heart className="size-4" aria-hidden="true" />
          Sản phẩm đã lưu
          <span
            className={cn(
              'rounded-full px-2 py-0.5 text-xs tabular-nums',
              tab === 'saved' ? 'bg-white/15 text-white' : 'bg-slate-100 text-slate-600'
            )}
          >
            {savedItems.length}
          </span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'watchlist'}
          onClick={() => setTab('watchlist')}
          className={cn(
            'inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition',
            tab === 'watchlist' ? 'bg-forest-900 text-white' : 'text-slate-600 hover:bg-slate-50'
          )}
        >
          <Bell className="size-4" aria-hidden="true" />
          Thông báo săn hàng tự động
          <span
            className={cn(
              'rounded-full px-2 py-0.5 text-xs tabular-nums',
              tab === 'watchlist' ? 'bg-white/15 text-white' : 'bg-slate-100 text-slate-600'
            )}
          >
            {watchlists.filter((w) => w.is_active).length}
          </span>
        </button>
      </div>

      {/* ================= TAB 1: SẢN PHẨM ĐÃ LƯU ================= */}
      {tab === 'saved' && (
        <section aria-label="Danh sách sản phẩm đã lưu">
          {savedItems.length === 0 ? (
            <div className="rs-card-pad flex flex-col items-center gap-3 py-14 text-center">
              <span className="flex size-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-500">
                <Heart className="size-6" aria-hidden="true" />
              </span>
              <p className="text-base font-extrabold text-slate-900">Chưa có sản phẩm nào được lưu</p>
              <p className="max-w-sm text-sm text-slate-500">
                Bấm biểu tượng trái tim trên các thẻ mỹ phẩm ở trang Khám phá để lưu lại và so sánh sau.
              </p>
              <Link href="/" className="rs-btn-primary">
                Khám phá mỹ phẩm ngay
              </Link>
            </div>
          ) : (
            <ul className="grid gap-4 md:grid-cols-2">
              {savedItems.map(({ product, compatibility }) => {
                const compared = isInCompare(product.id);
                const isAvailable = product.status === 'available';

                return (
                  <li key={product.id} className="rs-card flex flex-col gap-4 p-4 sm:flex-row">
                    <Link href={`/products/${product.id}`} className="block size-28 shrink-0">
                      <ProductThumbnail
                        src={product.cover_photo_url}
                        alt={formatProductTitle(product.title)}
                        brand={product.brand}
                        categorySlug={product.category_slug}
                        productCategory={product.product_category}
                        className="h-full w-full rounded-xl border border-slate-100"
                      />
                    </Link>

                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-slate-400">
                            <span className="uppercase text-jade-700">{product.brand}</span>
                            {product.is_verified && (
                              <VerifiedBadge variant="chip" className="!px-2 !py-0 text-[10px]" />
                            )}
                            <span
                              className={cn(
                                'rs-chip !py-0 text-[10px]',
                                isAvailable
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                  : 'border-slate-200 bg-slate-100 text-slate-500'
                              )}
                            >
                              {isAvailable ? 'Còn hàng' : 'Đã chốt'}
                            </span>
                          </div>
                          <Link
                            href={`/products/${product.id}`}
                            className="mt-0.5 block truncate text-sm font-extrabold text-slate-900 hover:text-forest-900"
                          >
                            {formatProductTitle(product.title)}
                          </Link>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleRemoveSaved(product.id)}
                          aria-label="Bỏ lưu"
                          className="rounded-lg p-1.5 text-rose-500 transition hover:bg-rose-50"
                        >
                          <Heart className="size-4 fill-current" aria-hidden="true" />
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-base font-extrabold tabular-nums text-forest-900">
                            {formatVnd(product.price)}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {VOLUME_TIER_SHORT[product.volume_tier]} · {product.meetup_area}
                          </p>
                        </div>
                        <CompatibilityRing
                          score={compatibility.score}
                          tier={compatibility.tier}
                          compact
                        />
                      </div>

                      <div className="flex gap-2 pt-1">
                        <Link href={`/products/${product.id}`} className="rs-btn-primary rs-btn-sm flex-1">
                          Xem chi tiết
                        </Link>
                        <button
                          type="button"
                          onClick={() => toggleCompare(product.id)}
                          className={cn(
                            'rs-btn-outline rs-btn-sm',
                            compared && 'border-jade-200 bg-jade-50 text-jade-800'
                          )}
                        >
                          {compared ? <Check className="size-3.5" aria-hidden="true" /> : <Plus className="size-3.5" aria-hidden="true" />}
                          So sánh
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      {/* ================= TAB 2: WATCHLIST BÁO GIÁ TỰ ĐỘNG ================= */}
      {tab === 'watchlist' && (
        <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
          {/* Form tạo Watchlist mới */}
          <form onSubmit={handleCreateWatchlist} className="rs-card-pad h-fit space-y-4">
            <div>
              <p className="rs-eyebrow">Săn hàng tự động</p>
              <h2 className="mt-0.5 text-base font-extrabold text-slate-900">
                Đặt thông báo săn hàng mới
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Khi có người đăng bán sản phẩm khớp điều kiện, ReSkin sẽ tự động gửi thông báo cho bạn.
              </p>
            </div>

            {feedback && (
              <p
                role={feedback.type === 'err' ? 'alert' : 'status'}
                className={cn(
                  'flex items-start gap-2 rounded-xl px-3.5 py-2.5 text-xs font-medium',
                  feedback.type === 'err'
                    ? 'bg-rose-50 text-rose-700'
                    : 'bg-emerald-50 text-emerald-800'
                )}
              >
                {feedback.type === 'ok' && <CircleCheck className="mt-0.5 size-4 shrink-0" aria-hidden="true" />}
                {feedback.text}
              </p>
            )}

            <label className="block text-xs font-bold text-slate-600">
              Tên sản phẩm hoặc từ khóa *
              <input
                required
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder="Nhập tên sản phẩm"
                className="rs-input mt-1.5"
              />
            </label>

            <label className="block text-xs font-bold text-slate-600">
              Thương hiệu
              <input
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="Nhập tên thương hiệu"
                className="rs-input mt-1.5"
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs font-bold text-slate-600">
                Giá tối đa
                <input
                  type="number"
                  min={20_000}
                  step={10_000}
                  value={maxPrice}
                  onChange={(e) => setMaxPrice(e.target.value)}
                  className="rs-input mt-1.5 tabular-nums"
                />
              </label>

              <label className="block text-xs font-bold text-slate-600">
                Dung tích tối thiểu
                <select
                  value={minVolume}
                  onChange={(e) => setMinVolume(e.target.value as VolumeTier)}
                  className="rs-input mt-1.5"
                >
                  <option value="30-50%">Từ 30% trở lên</option>
                  <option value="60-80%">Còn từ 60% trở lên</option>
                  <option value="90-95%">Như mới 90–95%</option>
                  <option value="unopened_100">Chỉ hàng chưa mở nắp</option>
                </select>
              </label>
            </div>

            <button
              type="submit"
              disabled={pending || keyword.trim().length < 2}
              className="rs-btn-primary w-full"
            >
              {pending ? (
                <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <Bell className="size-4" aria-hidden="true" />
              )}
              Bật báo giá tự động
            </button>
          </form>

          {/* Danh sách Watchlists hiện có */}
          <section className="space-y-3" aria-label="Danh sách thông báo săn hàng của bạn">
            {watchlists.length === 0 ? (
              <div className="rs-card-pad py-14 text-center">
                <p className="text-sm font-bold text-slate-700">Chưa có thông báo săn hàng nào</p>
                <p className="mt-1 text-xs text-slate-500">
                  Hãy tạo điều kiện săn hàng bên trái để ReSkin tự canh giúp bạn.
                </p>
              </div>
            ) : (
              watchlists.map((w) => (
                <article
                  key={w.id}
                  className={cn(
                    'rs-card flex flex-wrap items-center justify-between gap-4 p-4 transition',
                    !w.is_active && 'bg-slate-50/70 opacity-75'
                  )}
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-extrabold text-slate-900">{w.keyword}</h3>
                      {w.brand && (
                        <span className="rs-chip border-slate-200 bg-slate-50 text-slate-600">
                          {w.brand}
                        </span>
                      )}
                      <span
                        className={cn(
                          'rs-chip',
                          w.is_active
                            ? 'border-jade-200 bg-jade-50 text-jade-800'
                            : 'border-slate-200 bg-slate-100 text-slate-500'
                        )}
                      >
                        {w.is_active ? 'Đang canh hàng' : 'Đang tạm tắt'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 tabular-nums">
                      Ngân sách:{' '}
                      <span className="font-bold text-slate-700">
                        {w.max_price ? `≤ ${formatVnd(w.max_price)}` : 'Không giới hạn'}
                      </span>
                      {' · '}
                      Tình trạng:{' '}
                      <span className="font-bold text-slate-700">
                        {w.min_volume_tier ? VOLUME_TIER_LABELS[w.min_volume_tier] : 'Mọi tình trạng'}
                      </span>
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleToggleWatchlist(w)}
                      className="rs-btn-outline rs-btn-sm"
                    >
                      {w.is_active ? (
                        <>
                          <BellOff className="size-3.5" aria-hidden="true" />
                          Tạm tắt
                        </>
                      ) : (
                        <>
                          <Bell className="size-3.5 text-jade-700" aria-hidden="true" />
                          Bật lại
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteWatchlist(w.id)}
                      aria-label={`Xóa thông báo ${w.keyword}`}
                      className="rs-btn-ghost rs-btn-sm text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="size-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </article>
              ))
            )}
          </section>
        </div>
      )}
    </div>
  );
}
