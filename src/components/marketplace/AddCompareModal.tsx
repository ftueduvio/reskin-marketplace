'use client';

import { useMemo, useState } from 'react';
import { BadgeCheck, Check, Plus, Search } from 'lucide-react';
import { CATEGORY_LABELS, VOLUME_TIER_SHORT } from '@/lib/marketplace-constants';
import { cn, formatProductTitle, formatVnd } from '@/lib/utils';
import { Modal } from '@/components/ui/Modal';
import { MAX_COMPARE_ITEMS, useCompare } from './CompareContext';
import { ProductThumbnail } from './ProductThumbnail';

/**
 * Màn 05 — Modal tìm và chọn thêm sản phẩm vào khay so sánh (ưu tiên gợi ý cùng danh mục).
 */
export function AddCompareModal() {
  const { catalog, compareItems, isAddModalOpen, closeAddModal, isInCompare, toggleCompare } = useCompare();
  const [query, setQuery] = useState('');

  const primaryCategory = compareItems[0]?.category_slug ?? null;

  const { suggested, others } = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matched = catalog.filter((item) => {
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.brand.toLowerCase().includes(q) ||
        CATEGORY_LABELS[item.category_slug].toLowerCase().includes(q)
      );
    });

    if (!primaryCategory) {
      return { suggested: matched, others: [] };
    }

    return {
      suggested: matched.filter((i) => i.category_slug === primaryCategory),
      others: matched.filter((i) => i.category_slug !== primaryCategory),
    };
  }, [catalog, primaryCategory, query]);

  const isFull = compareItems.length >= MAX_COMPARE_ITEMS;

  const renderRow = (item: (typeof catalog)[number]) => {
    const selected = isInCompare(item.id);
    return (
      <li
        key={item.id}
        className="flex items-center gap-3 rounded-xl border border-slate-200/80 bg-white p-2.5 transition hover:border-slate-300"
      >
        <ProductThumbnail
          src={item.cover_photo_url}
          alt={formatProductTitle(item.title)}
          brand={item.brand}
          categorySlug={item.category_slug}
          productCategory={item.product_category}
          className="size-12 shrink-0 rounded-lg border border-slate-100"
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <p className="truncate text-sm font-bold text-slate-900">{formatProductTitle(item.title)}</p>
            {item.is_verified && <BadgeCheck className="size-4 shrink-0 text-jade-700" aria-hidden="true" />}
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            <span className="font-semibold text-forest-900 tabular-nums">{formatVnd(item.price)}</span>
            {' · '}
            {item.brand}
            {' · '}
            {VOLUME_TIER_SHORT[item.volume_tier]}
          </p>
        </div>
        <button
          type="button"
          disabled={!selected && isFull}
          onClick={() => toggleCompare(item.id)}
          className={cn(
            'rs-btn-sm shrink-0 rounded-xl font-semibold transition',
            selected
              ? 'border border-jade-200 bg-jade-50 text-jade-800 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200'
              : 'rs-btn-outline'
          )}
        >
          {selected ? (
            <>
              <Check className="size-3.5" aria-hidden="true" />
              Đã chọn
            </>
          ) : (
            <>
              <Plus className="size-3.5" aria-hidden="true" />
              Chọn
            </>
          )}
        </button>
      </li>
    );
  };

  return (
    <Modal
      open={isAddModalOpen}
      onClose={closeAddModal}
      title="Thêm sản phẩm để so sánh"
      description={`Chọn tối đa ${MAX_COMPARE_ITEMS} sản phẩm để đối chiếu độ hợp da, dung tích, hạn mở nắp và chứng từ (${compareItems.length}/${MAX_COMPARE_ITEMS}).`}
      footer={
        <button type="button" onClick={closeAddModal} className="rs-btn-primary">
          Xong ({compareItems.length}/{MAX_COMPARE_ITEMS})
        </button>
      }
    >
      <div className="space-y-4">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm tên sản phẩm hoặc thương hiệu..."
            className="rs-input pl-10"
            autoFocus
          />
        </div>

        {suggested.length > 0 && (
          <div>
            <p className="mb-2 text-xs font-bold uppercase tracking-wider text-jade-700">
              {primaryCategory
                ? `Gợi ý cùng danh mục: ${CATEGORY_LABELS[primaryCategory]}`
                : 'Sản phẩm nổi bật trên sàn'}
            </p>
            <ul className="space-y-2">{suggested.map(renderRow)}</ul>
          </div>
        )}

        {others.length > 0 && (
          <div>
            <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">Danh mục khác</p>
            <ul className="space-y-2">{others.map(renderRow)}</ul>
          </div>
        )}

        {suggested.length === 0 && others.length === 0 && (
          <p className="py-8 text-center text-sm text-slate-400">
            Không tìm thấy sản phẩm khớp với “{query}”.
          </p>
        )}
      </div>
    </Modal>
  );
}
