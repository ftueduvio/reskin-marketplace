'use client';

import { usePathname } from 'next/navigation';
import { ArrowRight, ChevronDown, ChevronUp, GitCompareArrows, Plus, X } from 'lucide-react';
import { formatProductTitle, formatVnd } from '@/lib/utils';
import { MAX_COMPARE_ITEMS, useCompare } from './CompareContext';
import { AddCompareModal } from './AddCompareModal';
import { CompareModal } from './CompareModal';
import { ProductThumbnail } from './ProductThumbnail';

/**
 * Màn 04 — Khay so sánh nổi dưới đáy màn hình (hiện khi có >= 1 sản phẩm, ẩn trên trang /compare).
 */
export function StickyCompareTray() {
  const pathname = usePathname();
  const {
    compareItems,
    isTrayCollapsed,
    limitWarning,
    removeFromCompare,
    clearCompare,
    openAddModal,
    openCompareModal,
    toggleTrayCollapsed,
  } = useCompare();

  const emptySlots = Math.max(0, MAX_COMPARE_ITEMS - compareItems.length);

  return (
    <>
      <AddCompareModal />
      <CompareModal />

      {compareItems.length > 0 && pathname !== '/compare' && (
        <div
          role="region"
          aria-label="Khay so sánh sản phẩm"
          className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 shadow-[0_-10px_30px_-12px_rgb(15_23_42/0.14)]"
        >
          <div className="mx-auto max-w-[1400px] px-4 py-3 lg:px-6">
            {limitWarning && (
              <p className="mb-2 rounded-lg bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-800">
                {limitWarning}
              </p>
            )}

            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="flex size-7 items-center justify-center rounded-lg bg-forest-50 text-forest-900">
                  <GitCompareArrows className="size-4" aria-hidden="true" />
                </span>
                <p className="text-sm font-extrabold text-slate-900">
                  So sánh{' '}
                  <span className="tabular-nums text-jade-700">
                    ({compareItems.length}/{MAX_COMPARE_ITEMS})
                  </span>
                </p>
                <button
                  type="button"
                  onClick={clearCompare}
                  className="ml-1 text-xs font-semibold text-slate-400 transition hover:text-rose-600"
                >
                  Xóa hết
                </button>
              </div>

              <div className="flex items-center gap-2">
                {isTrayCollapsed && (
                  <button
                    type="button"
                    onClick={openCompareModal}
                    className="rs-btn-primary rs-btn-sm"
                  >
                    So sánh ngay
                    <ArrowRight className="size-3.5" aria-hidden="true" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={toggleTrayCollapsed}
                  className="rs-btn-ghost rs-btn-sm text-slate-500"
                >
                  {isTrayCollapsed ? (
                    <>
                      Mở rộng <ChevronUp className="size-3.5" aria-hidden="true" />
                    </>
                  ) : (
                    <>
                      Thu gọn <ChevronDown className="size-3.5" aria-hidden="true" />
                    </>
                  )}
                </button>
              </div>
            </div>

            {!isTrayCollapsed && (
              <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-[repeat(3,minmax(0,1fr))_auto]">
                {compareItems.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center gap-2.5 rounded-xl border border-jade-100 bg-jade-50/40 px-2.5 py-2"
                  >
                    <ProductThumbnail
                      src={item.cover_photo_url}
                      alt={formatProductTitle(item.title)}
                      brand={item.brand}
                      categorySlug={item.category_slug}
                      productCategory={item.product_category}
                      className="size-10 shrink-0 rounded-lg border border-white shadow-xs"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold text-slate-900">
                        {formatProductTitle(item.title)}
                      </p>
                      <p className="text-[11px] font-semibold tabular-nums text-forest-900">
                        {formatVnd(item.price)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeFromCompare(item.id)}
                      aria-label={`Bỏ ${formatProductTitle(item.title)} khỏi khay so sánh`}
                      className="rounded-lg p-1 text-slate-400 transition hover:bg-white hover:text-rose-600"
                    >
                      <X className="size-4" aria-hidden="true" />
                    </button>
                  </div>
                ))}

                {Array.from({ length: emptySlots }).map((_, idx) => (
                  <button
                    key={`slot-${idx}`}
                    type="button"
                    onClick={openAddModal}
                    className="flex h-[58px] items-center justify-center gap-1.5 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 text-xs font-semibold text-slate-500 transition hover:border-jade-700 hover:bg-jade-50/40 hover:text-jade-800"
                  >
                    <Plus className="size-4" aria-hidden="true" />
                    Thêm sản phẩm
                  </button>
                ))}

                <button
                  type="button"
                  onClick={openCompareModal}
                  className="rs-btn-primary h-[58px] whitespace-nowrap px-5"
                >
                  So sánh ngay
                  <ArrowRight className="size-4" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
