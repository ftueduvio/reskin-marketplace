'use client';

import { memo } from 'react';
import Link from 'next/link';
import { AlertTriangle, Check, Heart, MapPin, Plus, ShieldCheck } from 'lucide-react';
import type { MarketplaceProduct } from '@/lib/data/marketplace';
import type { CompatibilityResult } from '@/lib/domain/compatibility';
import type { RoutineConflict } from '@/lib/domain/conflict';
import type { PaoStatusResult, PaoTier } from '@/lib/domain/pao';
import { CATEGORY_LABELS, VOLUME_TIER_LABELS } from '@/lib/marketplace-constants';
import { UNDERTONE_CHIP_LABEL_VI } from '@/lib/skin-profile-options';
import { cn, formatVnd } from '@/lib/utils';
import { CompatibilityRing } from './CompatibilityRing';
import { CategoryIllustrationIcon, ProofMiniPreview } from './CosmeticVisuals';
import { ProductThumbnail } from './ProductThumbnail';
import { VerifiedBadge } from './VerifiedBadge';

const PAO_BAR_COLOR: Record<PaoTier, string> = {
  green: 'bg-emerald-500',
  yellow: 'bg-amber-400',
  red: 'bg-rose-500',
  expired: 'bg-slate-600',
};

export interface MarketplaceProductCardProps {
  readonly product: MarketplaceProduct;
  readonly cleanTitle: string;
  readonly compatibility: CompatibilityResult;
  readonly pao: PaoStatusResult;
  readonly topConflict: RoutineConflict | null;
  readonly isUserPost: boolean;
  readonly isTopMatch: boolean;
  readonly saved: boolean;
  readonly compared: boolean;
  readonly onToggleSave: (productId: string) => void;
  readonly onToggleCompare: (productId: string) => void;
  readonly onOpenAuthenticity: (product: MarketplaceProduct) => void;
}

/**
 * Thẻ sản phẩm bọc React.memo + content-visibility: auto (rs-product-card)
 * để thao tác lọc/tìm kiếm/thả tim phản hồi dưới 16ms ở 60Hz.
 */
export const MarketplaceProductCard = memo(function MarketplaceProductCard({
  product,
  cleanTitle,
  compatibility,
  pao,
  topConflict,
  isUserPost,
  isTopMatch,
  saved,
  compared,
  onToggleSave,
  onToggleCompare,
  onOpenAuthenticity,
}: MarketplaceProductCardProps) {
  const discountPct =
    product.original_price && product.original_price > product.price
      ? Math.round((1 - product.price / product.original_price) * 100)
      : null;

  return (
    <li
      className={cn(
        'rs-product-card group rs-card relative overflow-hidden p-4 transition-colors hover:border-slate-300 sm:p-5',
        isTopMatch && 'border-jade-600/50 ring-1 ring-jade-600/20'
      )}
    >
      {isTopMatch && (
        <div className="mb-3 flex items-center justify-between border-b border-jade-100 pb-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-jade-800">
            <span className="rounded-md bg-jade-700 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
              #1
            </span>
            Hợp da nhất với bạn
          </span>
          <span className="text-[11px] text-slate-400">Đối chiếu từ Hồ sơ cơ địa da</span>
        </div>
      )}

      <div className="flex flex-col gap-4 sm:flex-row">
        {/* Ảnh sản phẩm */}
        <div className="relative h-44 w-full shrink-0 sm:size-32">
          <Link
            href={`/products/${product.id}`}
            data-no-press="true"
            className="block h-full w-full"
          >
            <ProductThumbnail
              src={product.cover_photo_url}
              alt={cleanTitle}
              brand={product.brand}
              categorySlug={product.category_slug}
              productCategory={product.product_category}
              className="h-full w-full rounded-xl border border-slate-200/70"
            />
          </Link>
          {product.is_verified && (
            <VerifiedBadge variant="overlay" className="absolute left-2 top-2 z-10" />
          )}
        </div>

        {/* Thông tin chính */}
        <div className="min-w-0 flex-1 space-y-2.5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-slate-400">
                <span className="uppercase tracking-wider text-jade-700">{product.brand}</span>
                {isUserPost && (
                  <span className="rounded-md bg-emerald-100 px-1.5 py-0.5 text-[10px] font-extrabold text-emerald-800">
                    Mới đăng
                  </span>
                )}
                <span>·</span>
                <span className="inline-flex items-center gap-1 text-slate-600">
                  <CategoryIllustrationIcon categorySlug={product.category_slug} className="size-3.5" />
                  {CATEGORY_LABELS[product.category_slug]}
                </span>
                <span>·</span>
                <span className="inline-flex items-center gap-0.5 text-slate-500">
                  <MapPin className="size-3" aria-hidden="true" />
                  {product.meetup_area}
                </span>
              </div>
              <Link
                href={`/products/${product.id}`}
                data-no-press="true"
                className="mt-0.5 block text-base font-extrabold leading-snug text-slate-900 transition-colors group-hover:text-forest-900"
              >
                {cleanTitle}
              </Link>
            </div>

            {/* Nút tim Lưu nhanh */}
            <button
              type="button"
              onClick={() => onToggleSave(product.id)}
              aria-label={saved ? 'Bỏ lưu sản phẩm' : 'Lưu sản phẩm'}
              className={cn(
                'flex size-9 shrink-0 items-center justify-center rounded-xl border',
                saved
                  ? 'border-rose-200 bg-rose-50 text-rose-600'
                  : 'border-slate-200 bg-white text-slate-400 hover:border-slate-300 hover:text-rose-500'
              )}
            >
              <Heart className={cn('size-4', saved && 'fill-current')} aria-hidden="true" />
            </button>
          </div>

          {/* Metadata độc lập: Tình trạng · Dung tích còn lại · Sắc độ · 3 mức an toàn · Hạn mở nắp */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="rs-chip border-slate-200 bg-slate-50 font-semibold text-slate-700">
              {product.volume_tier === 'unopened_100'
                ? 'Chưa mở nắp'
                : VOLUME_TIER_LABELS[product.volume_tier]}
            </span>
            <span className="rs-chip border-slate-200 bg-white font-semibold tabular-nums text-slate-700">
              {product.remaining_capacity_ml} / {product.total_capacity_ml} ml
            </span>
            {product.undertone !== 'None' && (
              <span className="rs-chip border-violet-200 bg-violet-50 text-violet-700">
                {UNDERTONE_CHIP_LABEL_VI[product.undertone]}
              </span>
            )}
            {product.is_verified && <VerifiedBadge variant="chip" />}
            {pao.isOpened && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600">
                <span className="h-1.5 w-10 overflow-hidden rounded-full bg-slate-100">
                  <span
                    className={cn('block h-full rounded-full', PAO_BAR_COLOR[pao.tier])}
                    style={{
                      width: `${pao.isExpired ? 0 : Math.max(8, 100 - pao.elapsedPercent)}%`,
                    }}
                  />
                </span>
                <span className="tabular-nums">
                  Hạn mở nắp {pao.remainingLabel.charAt(0).toLowerCase() + pao.remainingLabel.slice(1)}
                </span>
              </span>
            )}
          </div>

          {/* Cảnh báo xung đột hoạt chất nếu có */}
          {topConflict && (
            <div
              className={cn(
                'flex items-start gap-2 rounded-xl border px-3 py-2 text-xs leading-relaxed',
                topConflict.severity === 'high'
                  ? 'border-rose-200 bg-rose-50/80 text-rose-800'
                  : 'border-amber-200 bg-amber-50/80 text-amber-900'
              )}
            >
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
              <span>
                <span className="font-bold">{topConflict.title}: </span>
                {topConflict.recommendation}
              </span>
            </div>
          )}

          {/* Dải 3 ảnh chứng thực thu nhỏ 28×28 + Nút Nhận biết hàng giả */}
          <div className="flex flex-wrap items-center gap-2.5 pt-0.5">
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onOpenAuthenticity(product);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-jade-200 bg-forest-50/75 px-3 py-1.5 text-xs font-bold text-forest-900 transition-colors hover:border-jade-600 hover:bg-jade-50"
            >
              <ShieldCheck className="size-3.5 shrink-0 text-jade-700" aria-hidden="true" />
              Nhận biết hàng giả
            </button>

            <Link
              href={`/products/${product.id}`}
              data-no-press="true"
              aria-label="Xem bộ ảnh chứng thực sản phẩm"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200/80 bg-slate-50/70 px-2 py-1 transition-colors hover:border-jade-300 hover:bg-white"
            >
              <span className="inline-flex items-center gap-1">
                <ProofMiniPreview
                  kind="flash"
                  categorySlug={product.category_slug}
                  photoUrl={product.verification_photo_url ?? product.cover_photo_url}
                  verified={Boolean(product.verification_photo_url || product.cover_photo_url)}
                  size="sm"
                />
                <ProofMiniPreview
                  kind="batch"
                  categorySlug={product.category_slug}
                  verified={Boolean(product.batch_code_url || product.batch_code_text)}
                  size="sm"
                />
                <ProofMiniPreview
                  kind="invoice"
                  categorySlug={product.category_slug}
                  verified={Boolean(product.invoice_url)}
                  size="sm"
                />
              </span>
              <span className="hidden text-[11px] font-semibold text-slate-600 sm:inline">
                Ảnh chứng thực
              </span>
            </Link>
          </div>
        </div>

        {/* Cột phải trong thẻ: Điểm Độ hợp da + Giá + Nút hành động */}
        <div className="flex shrink-0 flex-row items-center justify-between gap-3 border-t border-slate-100 pt-3 sm:w-[172px] sm:flex-col sm:items-end sm:border-l sm:border-t-0 sm:pl-4 sm:pt-0">
          <CompatibilityRing score={compatibility.score} tier={compatibility.tier} compact />

          <div className="text-right">
            <p className="text-lg font-extrabold tabular-nums text-forest-900">
              {formatVnd(product.price)}
            </p>
            {product.original_price && (
              <p className="text-xs tabular-nums text-slate-400">
                <span className="line-through">{formatVnd(product.original_price)}</span>
                {discountPct ? (
                  <span className="ml-1 font-bold text-jade-700">-{discountPct}%</span>
                ) : null}
              </p>
            )}
          </div>

          <div className="flex w-full items-center gap-1.5 sm:flex-col">
            <Link
              href={`/products/${product.id}`}
              className="rs-btn-primary rs-btn-sm flex-1 sm:w-full"
            >
              Xem chi tiết
            </Link>
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onToggleCompare(product.id);
              }}
              aria-pressed={compared}
              className={cn(
                'rs-btn-sm flex-1 rounded-xl border font-semibold sm:w-full',
                compared
                  ? 'border-jade-600 bg-jade-50 text-jade-800 ring-1 ring-jade-600/30'
                  : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50'
              )}
            >
              {compared ? (
                <>
                  <Check className="size-3.5" aria-hidden="true" />
                  Đã chọn so sánh
                </>
              ) : (
                <>
                  <Plus className="size-3.5" aria-hidden="true" />
                  So sánh
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </li>
  );
});
