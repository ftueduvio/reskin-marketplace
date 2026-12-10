'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, X } from 'lucide-react';
import type { AuthenticityProductInput } from '@/lib/authenticity-guide';
import { formatProductTitle } from '@/lib/utils';
import { AuthenticityComparisonTable } from './AuthenticityComparisonTable';

interface AuthenticityGuideModalProps {
  readonly product: AuthenticityProductInput | null;
  readonly onClose: () => void;
}

/**
 * Cửa sổ đối chiếu "HƯỚNG DẪN PHÂN BIỆT THẬT - GIẢ" cho từng sản phẩm cụ thể:
 * - Render qua createPortal(..., document.body) với z-[9999] để luôn nổi rõ trên cùng.
 * - Dùng chung bảng đối chiếu nhiều hình ảnh cận cảnh từ AuthenticityComparisonTable.
 */
export function AuthenticityGuideModal({
  product,
  onClose,
}: AuthenticityGuideModalProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!product) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [product, onClose]);

  if (!mounted || !product || typeof document === 'undefined') return null;

  const cleanTitle = formatProductTitle(product.title);

  const modalContent = (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Hướng dẫn phân biệt thật giả cho ${cleanTitle}`}
        onClick={(e) => e.stopPropagation()}
        className="relative flex max-h-[88vh] w-full max-w-4xl animate-fade-up flex-col overflow-hidden rounded-3xl border border-slate-200/90 bg-white shadow-2xl"
      >
        {/* Thanh tiêu đề cố định */}
        <div className="shrink-0 border-b border-slate-200/80 bg-white px-5 py-4 sm:px-6 sm:py-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 space-y-1.5">
              <p className="truncate text-xs font-bold uppercase tracking-wider text-jade-700">
                {product.brand} · {cleanTitle}
              </p>
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="text-base font-black uppercase tracking-tight text-slate-900 sm:text-xl">
                  HƯỚNG DẪN PHÂN BIỆT THẬT - GIẢ
                </h2>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-bold text-rose-700">
                  <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
                  Cảnh báo hàng giả
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng cửa sổ"
              className="rs-btn-ghost size-9 shrink-0 !p-0 text-slate-500"
            >
              <X className="size-4.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Vùng bảng đối chiếu nhiều ảnh minh họa có thanh trượt mượt */}
        <div
          onWheel={(e) => e.stopPropagation()}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-[#FAF9F6] p-4 sm:p-6 reskin-wallet-scroll"
        >
          <AuthenticityComparisonTable product={product} variant="modal" />
        </div>

        {/* Chân hộp thoại cố định */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-slate-200/80 bg-white px-5 py-3.5 sm:px-6">
          <p className="text-xs text-slate-500">
            Mọi đơn hàng trên ReSkin đều được bảo vệ hoàn tiền 100% nếu phát hiện hàng giả.
          </p>
          <button type="button" onClick={onClose} className="rs-btn-primary rs-btn-sm px-5">
            Đã hiểu
          </button>
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}
