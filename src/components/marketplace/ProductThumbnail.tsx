'use client';

import { memo, useState } from 'react';
import type { CategorySlug, ProductCategory } from '@/types/database';
import { cn } from '@/lib/utils';

interface ProductThumbnailProps {
  readonly src: string | null | undefined;
  readonly alt: string;
  readonly brand: string;
  readonly categorySlug: CategorySlug;
  readonly productCategory: ProductCategory;
  readonly className?: string;
}

const PALETTE: Record<CategorySlug, { bg: string; cap: string; body: string; label: string }> = {
  sunscreen: { bg: 'from-emerald-50 to-teal-50', cap: '#1b4332', body: '#ffffff', label: 'SPF 50+' },
  serum: { bg: 'from-cyan-50 to-slate-100', cap: '#0f766e', body: '#ffffff', label: 'SERUM' },
  moisturizer: { bg: 'from-amber-50 to-orange-50', cap: '#1f4a39', body: '#ffffff', label: 'CREAM' },
  cleanser: { bg: 'from-sky-50 to-teal-50', cap: '#0f766e', body: '#ffffff', label: 'WASH' },
  lipstick: { bg: 'from-rose-50 to-pink-50', cap: '#881337', body: '#e11d48', label: 'LIP' },
  cushion: { bg: 'from-stone-100 to-amber-50', cap: '#44403c', body: '#f5f5f4', label: 'CUSHION' },
};

function CosmeticIllustration({
  brand,
  categorySlug,
  productCategory,
}: {
  brand: string;
  categorySlug: CategorySlug;
  productCategory: ProductCategory;
}) {
  const theme = PALETTE[categorySlug];
  const shortBrand = brand.slice(0, 12).toUpperCase();

  return (
    <div
      className={cn(
        'flex h-full w-full flex-col items-center justify-center bg-gradient-to-br p-3 select-none',
        theme.bg
      )}
    >
      <svg viewBox="0 0 80 88" className="h-3/4 w-auto drop-shadow-xs" aria-hidden="true">
        {productCategory === 'bullet_lipstick' || categorySlug === 'lipstick' ? (
          <>
            <rect x="28" y="42" width="24" height="36" rx="4" fill="#1e293b" />
            <rect x="31" y="28" width="18" height="16" rx="2" fill="#cbd5e1" />
            <path d="M33 28V14c0-3 14-6 14 2v12H33Z" fill={theme.body} />
          </>
        ) : categorySlug === 'cushion' ? (
          <>
            <circle cx="40" cy="46" r="26" fill={theme.body} stroke="#d6d3d1" strokeWidth="2.5" />
            <circle cx="40" cy="46" r="18" fill="#fde68a" opacity="0.55" />
            <text x="40" y="49" textAnchor="middle" fontSize="6.5" fontWeight="700" fill="#44403c">
              {shortBrand.slice(0, 8)}
            </text>
          </>
        ) : categorySlug === 'serum' ? (
          <>
            <rect x="36" y="10" width="8" height="12" rx="3" fill={theme.cap} />
            <rect x="32" y="21" width="16" height="6" rx="2" fill="#334155" />
            <rect x="24" y="27" width="32" height="50" rx="8" fill={theme.body} stroke="#cbd5e1" strokeWidth="2" />
            <rect x="28" y="41" width="24" height="22" rx="3" fill="#f1f5f9" />
            <text x="40" y="54" textAnchor="middle" fontSize="5.5" fontWeight="700" fill="#0f172a">
              {shortBrand.slice(0, 8)}
            </text>
          </>
        ) : (
          <>
            <path d="M22 14h36l-4 54H26L22 14Z" fill={theme.body} stroke="#cbd5e1" strokeWidth="2" />
            <rect x="30" y="68" width="20" height="10" rx="3" fill={theme.cap} />
            <text x="40" y="38" textAnchor="middle" fontSize="5.5" fontWeight="800" fill="#1b4332">
              {shortBrand.slice(0, 9)}
            </text>
            <text x="40" y="48" textAnchor="middle" fontSize="5" fontWeight="600" fill="#0f766e">
              {theme.label}
            </text>
          </>
        )}
      </svg>
    </div>
  );
}

/**
 * Ảnh sản phẩm mỹ phẩm có fallback SVG minh họa chai/tuýp/thỏi sắc nét nếu ảnh ngoài chưa tải được.
 */
export const ProductThumbnail = memo(function ProductThumbnail({
  src,
  alt,
  brand,
  categorySlug,
  productCategory,
  className,
}: ProductThumbnailProps) {
  const [failed, setFailed] = useState(false);
  const showImage = Boolean(src) && !failed;

  return (
    <div className={cn('relative overflow-hidden bg-slate-50', className)}>
      {showImage ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src ?? ''}
          alt={alt}
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover transition-transform duration-300 will-change-transform group-hover:scale-[1.03]"
        />
      ) : (
        <CosmeticIllustration
          brand={brand}
          categorySlug={categorySlug}
          productCategory={productCategory}
        />
      )}
    </div>
  );
});
