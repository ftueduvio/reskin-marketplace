'use client';

import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { GitCompareArrows, MapPin, Plus, X } from 'lucide-react';
import { useReskinData } from '@/components/shared/ReskinDataContext';
import { PaoProgress } from '@/components/skin-tech/PaoProgress';
import { evaluateCompatibility } from '@/lib/domain/compatibility';
import { calculatePaoStatus } from '@/lib/domain/pao';
import { VOLUME_TIER_LABELS } from '@/lib/marketplace-constants';
import { formatProductTitle, formatVnd } from '@/lib/utils';
import { CompatibilityRing } from './CompatibilityRing';
import { MAX_COMPARE_ITEMS, useCompare } from './CompareContext';
import { ProductThumbnail } from './ProductThumbnail';
import { VerifiedBadge } from './VerifiedBadge';

/**
 * Hộp thoại Bảng so sánh sản phẩm trực quan mở ngay trên trang (hỗ trợ 1–3 sản phẩm),
 * đối chiếu song song 8 tiêu chí: Hình ảnh & Tên, Giá bán, Độ hợp da, Tình trạng sản phẩm,
 * Dung tích còn lại, Hạn mở nắp, Khu vực nhận hàng và Chứng từ 3 mức an toàn.
 */
export function CompareModal() {
  const {
    compareIds,
    isCompareModalOpen,
    closeCompareModal,
    removeFromCompare,
    openAddModal,
    clearCompare,
  } = useCompare();
  const { products, profile, blacklist, referenceDate } = useReskinData();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!isCompareModalOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeCompareModal();
    };
    document.addEventListener('keydown', onKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [isCompareModalOpen, closeCompareModal]);

  const enriched = useMemo(() => {
    const productMap = new Map(products.map((p) => [p.id, p]));
    return compareIds
      .map((id) => productMap.get(id))
      .filter((p): p is (typeof products)[number] => p !== undefined)
      .map((product) => ({
        product,
        cleanTitle: formatProductTitle(product.title),
        compatibility: evaluateCompatibility(product, profile.digital_skin_id, blacklist),
        pao: calculatePaoStatus(
          product.is_opened ? product.opened_at : null,
          product.pao_months,
          product.expiry_date,
          referenceDate
        ),
      }));
  }, [compareIds, products, profile.digital_skin_id, blacklist, referenceDate]);

  if (!mounted || !isCompareModalOpen || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[9995] flex items-center justify-center bg-black/50 p-3 sm:p-5"
      onClick={(e) => {
        if (e.target === e.currentTarget) closeCompareModal();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Bảng so sánh sản phẩm"
        onClick={(e) => e.stopPropagation()}
        className="relative flex max-h-[88vh] w-full max-w-5xl animate-fade-up flex-col overflow-hidden rounded-3xl border border-slate-200/90 bg-white shadow-2xl"
      >
        {/* Tiêu đề cố định */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200/80 px-5 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-forest-900 text-white">
              <GitCompareArrows className="size-4.5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-base font-extrabold text-slate-900 sm:text-lg">
                Bảng so sánh sản phẩm{' '}
                <span className="tabular-nums text-jade-700">
                  ({enriched.length}/{MAX_COMPARE_ITEMS})
                </span>
              </h2>
              <p className="text-xs text-slate-500">
                Đối chiếu trực quan giá bán, độ hợp da, tình trạng, dung tích và chứng từ
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {enriched.length > 0 && enriched.length < MAX_COMPARE_ITEMS && (
              <button
                type="button"
                onClick={openAddModal}
                className="rs-btn-outline rs-btn-sm hidden sm:inline-flex"
              >
                <Plus className="size-3.5" aria-hidden="true" />
                Thêm sản phẩm
              </button>
            )}
            <button
              type="button"
              onClick={closeCompareModal}
              aria-label="Đóng bảng so sánh"
              className="rs-btn-ghost size-9 !p-0 text-slate-500"
            >
              <X className="size-4.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Nội dung bảng so sánh cuộn mượt */}
        <div
          onWheel={(e) => e.stopPropagation()}
          className="min-h-0 flex-1 overflow-auto overscroll-contain bg-[#FAF9F6] p-4 sm:p-6 reskin-wallet-scroll"
        >
          {enriched.length === 0 ? (
            <div className="rounded-2xl border border-slate-200/80 bg-white px-6 py-12 text-center">
              <p className="text-sm font-bold text-slate-900">
                Bạn chưa chọn sản phẩm nào để so sánh
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Bấm nút “+ So sánh” trên các thẻ sản phẩm hoặc bấm nút bên dưới để chọn nhanh tối đa 3 món.
              </p>
              <button
                type="button"
                onClick={openAddModal}
                className="rs-btn-primary rs-btn-sm mt-4"
              >
                <Plus className="size-3.5" aria-hidden="true" />
                Chọn sản phẩm để so sánh
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-slate-200/80 bg-white shadow-xs">
              <table className="w-full min-w-[640px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80">
                    <th className="w-[170px] px-4 py-4 align-top font-extrabold uppercase tracking-wider text-slate-500">
                      Tiêu chí
                    </th>
                    {enriched.map(({ product, cleanTitle }) => (
                      <th
                        key={product.id}
                        className="min-w-[200px] border-l border-slate-200/80 px-4 py-4 align-top"
                      >
                        <div className="relative space-y-2.5 pr-6">
                          <button
                            type="button"
                            onClick={() => removeFromCompare(product.id)}
                            aria-label={`Bỏ ${cleanTitle}`}
                            className="absolute right-0 top-0 rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          >
                            <X className="size-3.5" aria-hidden="true" />
                          </button>

                          <Link
                            href={`/products/${product.id}`}
                            onClick={closeCompareModal}
                            className="block"
                          >
                            <ProductThumbnail
                              src={product.cover_photo_url}
                              alt={cleanTitle}
                              brand={product.brand}
                              categorySlug={product.category_slug}
                              productCategory={product.product_category}
                              className="h-24 w-full rounded-xl border border-slate-200/70"
                            />
                          </Link>

                          <div>
                            <p className="text-[10px] font-bold uppercase tracking-wider text-jade-700">
                              {product.brand}
                            </p>
                            <Link
                              href={`/products/${product.id}`}
                              onClick={closeCompareModal}
                              className="mt-0.5 line-clamp-2 text-sm font-extrabold text-slate-900 hover:text-forest-900"
                            >
                              {cleanTitle}
                            </Link>
                          </div>
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {/* Giá bán */}
                  <tr>
                    <td className="bg-slate-50/50 px-4 py-3.5 font-bold text-slate-600">
                      Giá bán
                    </td>
                    {enriched.map(({ product }) => {
                      const pct =
                        product.original_price && product.original_price > product.price
                          ? Math.round((1 - product.price / product.original_price) * 100)
                          : null;
                      return (
                        <td key={product.id} className="border-l border-slate-100 px-4 py-3.5">
                          <p className="text-base font-extrabold tabular-nums text-forest-900">
                            {formatVnd(product.price)}
                          </p>
                          {product.original_price && (
                            <p className="text-[11px] tabular-nums text-slate-400">
                              <span className="line-through">
                                {formatVnd(product.original_price)}
                              </span>
                              {pct ? (
                                <span className="ml-1.5 font-bold text-jade-700">-{pct}%</span>
                              ) : null}
                            </p>
                          )}
                        </td>
                      );
                    })}
                  </tr>

                  {/* Độ hợp da */}
                  <tr>
                    <td className="bg-slate-50/50 px-4 py-3.5 font-bold text-slate-600">
                      Độ hợp da
                    </td>
                    {enriched.map(({ product, compatibility }) => (
                      <td key={product.id} className="border-l border-slate-100 px-4 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <CompatibilityRing
                            score={compatibility.score}
                            tier={compatibility.tier}
                            compact
                          />
                          <span className="font-bold text-slate-700">
                            {compatibility.badgeLabel}
                          </span>
                        </div>
                      </td>
                    ))}
                  </tr>

                  {/* Tình trạng sản phẩm */}
                  <tr>
                    <td className="bg-slate-50/50 px-4 py-3.5 font-bold text-slate-600">
                      Tình trạng sản phẩm
                    </td>
                    {enriched.map(({ product }) => (
                      <td
                        key={product.id}
                        className="border-l border-slate-100 px-4 py-3.5 font-bold text-slate-800"
                      >
                        {product.volume_tier === 'unopened_100'
                          ? 'Chưa mở nắp'
                          : VOLUME_TIER_LABELS[product.volume_tier]}
                      </td>
                    ))}
                  </tr>

                  {/* Dung tích còn lại */}
                  <tr>
                    <td className="bg-slate-50/50 px-4 py-3.5 font-bold text-slate-600">
                      Dung tích còn lại
                    </td>
                    {enriched.map(({ product }) => {
                      const pct =
                        product.total_capacity_ml > 0
                          ? Math.round(
                              (product.remaining_capacity_ml / product.total_capacity_ml) * 100
                            )
                          : 0;
                      return (
                        <td
                          key={product.id}
                          className="border-l border-slate-100 px-4 py-3.5 font-bold tabular-nums text-slate-800"
                        >
                          {product.remaining_capacity_ml} / {product.total_capacity_ml} ml{' '}
                          <span className="font-semibold text-jade-700">· {pct}%</span>
                        </td>
                      );
                    })}
                  </tr>

                  {/* Hạn mở nắp */}
                  <tr>
                    <td className="bg-slate-50/50 px-4 py-3.5 font-bold text-slate-600">
                      Hạn mở nắp
                    </td>
                    {enriched.map(({ product, pao }) => (
                      <td key={product.id} className="border-l border-slate-100 px-4 py-3.5">
                        <PaoProgress status={pao} />
                      </td>
                    ))}
                  </tr>

                  {/* Khu vực nhận hàng */}
                  <tr>
                    <td className="bg-slate-50/50 px-4 py-3.5 font-bold text-slate-600">
                      Khu vực nhận hàng
                    </td>
                    {enriched.map(({ product }) => (
                      <td key={product.id} className="border-l border-slate-100 px-4 py-3.5">
                        <span className="inline-flex items-center gap-1 font-bold text-slate-800">
                          <MapPin className="size-3.5 text-jade-700" aria-hidden="true" />
                          {product.meetup_area}
                        </span>
                      </td>
                    ))}
                  </tr>

                  {/* Chứng từ 3 mức an toàn */}
                  <tr>
                    <td className="bg-slate-50/50 px-4 py-3.5 font-bold text-slate-600">
                      Chứng từ 3 mức an toàn
                    </td>
                    {enriched.map(({ product }) => (
                      <td key={product.id} className="border-l border-slate-100 px-4 py-3.5">
                        {product.is_verified ? (
                          <VerifiedBadge variant="chip" />
                        ) : (
                          <span className="rs-chip border-slate-200 bg-slate-50 text-slate-500">
                            Chưa đủ chứng từ
                          </span>
                        )}
                      </td>
                    ))}
                  </tr>

                  {/* Nút xem chi tiết / đặt mua */}
                  <tr>
                    <td className="bg-slate-50/50 px-4 py-3.5 font-bold text-slate-600">
                      Thao tác
                    </td>
                    {enriched.map(({ product }) => (
                      <td key={product.id} className="border-l border-slate-100 px-4 py-3.5">
                        <div className="flex gap-2">
                          <Link
                            href={`/products/${product.id}`}
                            onClick={closeCompareModal}
                            className="rs-btn-outline rs-btn-sm flex-1"
                          >
                            Xem chi tiết
                          </Link>
                          <Link
                            href={`/checkout/${product.id}`}
                            onClick={closeCompareModal}
                            className="rs-btn-primary rs-btn-sm flex-1"
                          >
                            Đặt mua
                          </Link>
                        </div>
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Chân hộp thoại cố định */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 bg-white px-5 py-3.5 sm:px-6">
          {enriched.length > 0 ? (
            <button
              type="button"
              onClick={() => {
                clearCompare();
                closeCompareModal();
              }}
              className="text-xs font-semibold text-slate-500 hover:text-rose-600"
            >
              Xóa danh sách so sánh
            </button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2">
            {enriched.length > 0 && (
              <Link
                href="/compare"
                onClick={closeCompareModal}
                className="rs-btn-outline rs-btn-sm"
              >
                Mở toàn trang
              </Link>
            )}
            <button type="button" onClick={closeCompareModal} className="rs-btn-primary rs-btn-sm">
              Đóng
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
