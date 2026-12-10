'use client';

import { AlertTriangle, Check, CheckCircle2, X } from 'lucide-react';
import {
  getAuthenticityComparison,
  type AuthenticityProductInput,
} from '@/lib/authenticity-guide';
import { formatProductTitle } from '@/lib/utils';
import {
  AuthenticityComparisonMiniVisual,
  AuthenticityFeatureArtwork,
} from './CosmeticVisuals';

interface AuthenticityComparisonTableProps {
  readonly product: AuthenticityProductInput;
  /** 'inline' dùng trực tiếp trên trang chi tiết /products/[id], 'modal' dùng bên trong hộp thoại */
  readonly variant?: 'inline' | 'modal';
}

/**
 * Bảng đối chiếu trực quan "HƯỚNG DẪN PHÂN BIỆT THẬT - GIẢ" dùng chung:
 * - Cột Đặc điểm hiển thị ảnh minh họa cận cảnh 60×60 sắc nét có chiều sâu.
 * - Cột HÀNG CHÍNH HÃNG & HÀNG GIẢ hiển thị thẻ ảnh đối chiếu mini cùng danh sách dấu ✓ / ✕.
 * - Tự động xếp gọn theo thẻ từng đặc điểm trên màn hình điện thoại.
 */
export function AuthenticityComparisonTable({
  product,
  variant = 'inline',
}: AuthenticityComparisonTableProps) {
  const cleanTitle = formatProductTitle(product.title);
  const rows = getAuthenticityComparison(product);

  const tableBody = (
    <>
      {/* Chế độ máy tính & máy tính bảng (>= md): Bảng 3 cột trực quan */}
      <div className="hidden overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs md:block">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/95">
              <th className="w-[26%] px-5 py-3.5 text-xs font-extrabold uppercase tracking-wider text-slate-600">
                Đặc điểm
              </th>
              <th className="w-[37%] border-l border-slate-200/80 bg-emerald-50/45 px-5 py-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-emerald-900">
                    <CheckCircle2 className="size-4 shrink-0 text-emerald-600" aria-hidden="true" />
                    HÀNG CHÍNH HÃNG
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300/80 bg-emerald-600 px-2.5 py-0.5 text-[11px] font-bold text-white shadow-2xs">
                    <Check className="size-3 stroke-[2.6]" aria-hidden="true" />
                    Chính Hãng
                  </span>
                </div>
              </th>
              <th className="w-[37%] border-l border-slate-200/80 bg-rose-50/45 px-5 py-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-rose-900">
                    <span className="flex size-4 shrink-0 items-center justify-center rounded-full bg-rose-100 text-rose-600">
                      <X className="size-3 stroke-[2.8]" aria-hidden="true" />
                    </span>
                    HÀNG GIẢ
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full border border-rose-300/80 bg-rose-600 px-2.5 py-0.5 text-[11px] font-bold text-white shadow-2xs">
                    <X className="size-3 stroke-[2.6]" aria-hidden="true" />
                    Hàng Giả
                  </span>
                </div>
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-200/80">
            {rows.map((row) => (
              <tr key={row.id} className="align-top">
                <td className="px-5 py-4">
                  <div className="flex items-center gap-3.5">
                    <AuthenticityFeatureArtwork
                      visualKey={row.id}
                      categorySlug={product.category_slug}
                    />
                    <span className="text-sm font-extrabold leading-snug text-slate-900">
                      {row.feature}
                    </span>
                  </div>
                </td>

                <td className="border-l border-slate-200/80 bg-emerald-50/20 px-5 py-4">
                  <AuthenticityComparisonMiniVisual
                    visualKey={row.id}
                    categorySlug={product.category_slug}
                    variant="authentic"
                    caption={row.authenticVisualCaption}
                  />
                  <ul className="space-y-1.5">
                    {row.authenticPoints.map((point) => (
                      <li
                        key={point}
                        className="flex items-start gap-2 text-xs leading-relaxed text-slate-700"
                      >
                        <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                          <Check className="size-3 stroke-[2.6]" aria-hidden="true" />
                        </span>
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                </td>

                <td className="border-l border-slate-200/80 bg-rose-50/20 px-5 py-4">
                  <AuthenticityComparisonMiniVisual
                    visualKey={row.id}
                    categorySlug={product.category_slug}
                    variant="fake"
                    caption={row.fakeVisualCaption}
                  />
                  <ul className="space-y-1.5">
                    {row.fakePoints.map((point) => (
                      <li
                        key={point}
                        className="flex items-start gap-2 text-xs leading-relaxed text-slate-700"
                      >
                        <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full bg-rose-100 text-rose-700">
                          <X className="size-3 stroke-[2.6]" aria-hidden="true" />
                        </span>
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Chế độ điện thoại (< md): Xếp gọn từng đặc điểm kèm ảnh minh họa 60×60 */}
      <div className="space-y-3.5 md:hidden">
        {rows.map((row) => (
          <article
            key={row.id}
            className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs"
          >
            <div className="flex items-center gap-3 border-b border-slate-100 bg-slate-50/80 px-4 py-3">
              <AuthenticityFeatureArtwork
                visualKey={row.id}
                categorySlug={product.category_slug}
                className="size-12"
              />
              <h3 className="text-sm font-extrabold text-slate-900">{row.feature}</h3>
            </div>

            <div className="divide-y divide-slate-100">
              <div className="bg-emerald-50/25 px-4 py-3">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-emerald-900">
                    <CheckCircle2 className="size-3.5 text-emerald-600" aria-hidden="true" />
                    HÀNG CHÍNH HÃNG
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-0.5 text-[10px] font-bold text-white">
                    <Check className="size-2.5 stroke-[2.6]" aria-hidden="true" />
                    Chính Hãng
                  </span>
                </div>
                <AuthenticityComparisonMiniVisual
                  visualKey={row.id}
                  categorySlug={product.category_slug}
                  variant="authentic"
                  caption={row.authenticVisualCaption}
                />
                <ul className="space-y-1.5">
                  {row.authenticPoints.map((point) => (
                    <li
                      key={point}
                      className="flex items-start gap-2 text-xs leading-relaxed text-slate-700"
                    >
                      <Check
                        className="mt-0.5 size-3.5 shrink-0 text-emerald-600 stroke-[2.6]"
                        aria-hidden="true"
                      />
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="bg-rose-50/25 px-4 py-3">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-rose-900">
                    <X className="size-3.5 text-rose-600 stroke-[2.8]" aria-hidden="true" />
                    HÀNG GIẢ
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-rose-600 px-2.5 py-0.5 text-[10px] font-bold text-white">
                    <X className="size-2.5 stroke-[2.6]" aria-hidden="true" />
                    Hàng Giả
                  </span>
                </div>
                <AuthenticityComparisonMiniVisual
                  visualKey={row.id}
                  categorySlug={product.category_slug}
                  variant="fake"
                  caption={row.fakeVisualCaption}
                />
                <ul className="space-y-1.5">
                  {row.fakePoints.map((point) => (
                    <li
                      key={point}
                      className="flex items-start gap-2 text-xs leading-relaxed text-slate-700"
                    >
                      <X
                        className="mt-0.5 size-3.5 shrink-0 text-rose-600 stroke-[2.6]"
                        aria-hidden="true"
                      />
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </article>
        ))}
      </div>
    </>
  );

  if (variant === 'modal') {
    return tableBody;
  }

  return (
    <section
      id="huong-dan-phan-biet-that-gia"
      aria-label={`Hướng dẫn phân biệt thật giả cho ${cleanTitle}`}
      className="rs-card overflow-hidden"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 bg-white px-5 py-4 sm:px-6 sm:py-5">
        <div className="min-w-0">
          <p className="truncate text-[11px] font-bold uppercase tracking-wider text-jade-700">
            {product.brand} · {cleanTitle}
          </p>
          <h2 className="mt-0.5 text-base font-black uppercase tracking-tight text-slate-900 sm:text-xl">
            HƯỚNG DẪN PHÂN BIỆT THẬT - GIẢ
          </h2>
        </div>

        <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-3.5 py-1.5 text-xs font-bold text-rose-700">
          <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
          Cảnh báo hàng giả
        </span>
      </div>

      <div className="bg-[#FAF9F6] p-4 sm:p-6">{tableBody}</div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 bg-white px-5 py-3 text-xs text-slate-500 sm:px-6">
        <span>
          Mọi đơn hàng trên ReSkin đều được bảo vệ hoàn tiền 100% nếu phát hiện hàng giả hoặc sai mô tả.
        </span>
      </div>
    </section>
  );
}
