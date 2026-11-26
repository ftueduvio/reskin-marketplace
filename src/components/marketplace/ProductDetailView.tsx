'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  BadgeCheck,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  FileCheck2,
  FlaskConical,
  Heart,
  MapPin,
  Maximize2,
  MessageCircle,
  PackageCheck,
  Percent,
  Plus,
  QrCode,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Tag,
} from 'lucide-react';
import type { MarketplaceProduct } from '@/lib/data/marketplace';
import type { CompatibilityResult } from '@/lib/domain/compatibility';
import type { RoutineConflict } from '@/lib/domain/conflict';
import { getInciExplanation, lookupInciEntry } from '@/lib/domain/inci-dictionary';
import { calculateSmartOfferPrices } from '@/lib/domain/escrow';
import type { PaoStatusResult } from '@/lib/domain/pao';
import { toggleSavedProductAction } from '@/actions/marketplace';
import {
  CATEGORY_LABELS,
  PRODUCT_CATEGORY_VERIFICATION_GUIDE,
  VOLUME_TIER_LABELS,
} from '@/lib/marketplace-constants';
import { cn, formatVnd } from '@/lib/utils';
import { Modal } from '@/components/ui/Modal';
import { PaoProgress } from '@/components/skin-tech/PaoProgress';
import { CompatibilityRing } from './CompatibilityRing';
import { useCompare } from './CompareContext';
import { ProductThumbnail } from './ProductThumbnail';

interface ProductDetailViewProps {
  readonly product: MarketplaceProduct;
  readonly compatibility: CompatibilityResult;
  readonly conflicts: readonly RoutineConflict[];
  readonly pao: PaoStatusResult;
  readonly initialSaved: boolean;
}

type GalleryTab = 'cover' | 'verification' | 'batch' | 'invoice';

export function ProductDetailView({
  product,
  compatibility,
  conflicts,
  pao,
  initialSaved,
}: ProductDetailViewProps) {
  const [activeTab, setActiveTab] = useState<GalleryTab>('cover');
  const [zoomOpen, setZoomOpen] = useState(false);
  const [docsOpen, setDocsOpen] = useState(false);
  const [inciOpen, setInciOpen] = useState(false);
  const [saved, setSaved] = useState(initialSaved);
  const [, startSaveTransition] = useTransition();

  const { isInCompare, toggleCompare } = useCompare();
  const compared = isInCompare(product.id);

  const verificationGuide = PRODUCT_CATEGORY_VERIFICATION_GUIDE[product.product_category];
  const smartOffers = calculateSmartOfferPrices(product.price);
  const discountPct =
    product.original_price && product.original_price > product.price
      ? Math.round((1 - product.price / product.original_price) * 100)
      : null;

  const tabs: { id: GalleryTab; label: string; badge: string; hasMedia: boolean }[] = [
    { id: 'cover', label: 'Ảnh sản phẩm', badge: 'Ảnh thật', hasMedia: Boolean(product.cover_photo_url) },
    {
      id: 'verification',
      label: verificationGuide.tabLabel,
      badge: 'Kiểm chứng dung tích',
      hasMedia: Boolean(product.verification_photo_url),
    },
    {
      id: 'batch',
      label: 'Mã lô (Batch)',
      badge: product.batch_code_text ?? 'Chưa có mã lô',
      hasMedia: Boolean(product.batch_code_url || product.batch_code_text),
    },
    {
      id: 'invoice',
      label: 'Hóa đơn Mall',
      badge: product.retailer_source ?? 'Chưa cung cấp',
      hasMedia: Boolean(product.invoice_url),
    },
  ];

  const handleToggleSave = () => {
    setSaved((v) => !v);
    startSaveTransition(async () => {
      const res = await toggleSavedProductAction(product.id);
      if (res.ok) setSaved(res.data.saved);
    });
  };

  const renderStageVisual = (large = false) => {
    if (activeTab === 'cover') {
      return (
        <ProductThumbnail
          src={product.cover_photo_url}
          alt={product.title}
          brand={product.brand}
          categorySlug={product.category_slug}
          productCategory={product.product_category}
          className={cn('w-full rounded-2xl', large ? 'h-[62vh]' : 'aspect-[4/3]')}
        />
      );
    }

    if (activeTab === 'verification') {
      return (
        <div
          className={cn(
            'relative overflow-hidden rounded-2xl bg-slate-900',
            large ? 'h-[62vh]' : 'aspect-[4/3]'
          )}
        >
          <ProductThumbnail
            src={product.verification_photo_url ?? product.cover_photo_url}
            alt={verificationGuide.title}
            brand={product.brand}
            categorySlug={product.category_slug}
            productCategory={product.product_category}
            className="h-full w-full opacity-85"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-900/20 to-transparent" />
          <div className="absolute inset-x-4 bottom-4 rounded-xl bg-white/95 p-3.5 shadow-sm backdrop-blur-xs">
            <p className="text-xs font-extrabold text-forest-900">
              🔦 {verificationGuide.title}
            </p>
            <p className="mt-0.5 text-xs text-slate-600">
              Mức dung tích xác nhận:{' '}
              <span className="font-bold tabular-nums text-slate-900">
                {product.remaining_capacity_ml} / {product.total_capacity_ml} ml (
                {VOLUME_TIER_LABELS[product.volume_tier]})
              </span>
            </p>
          </div>
        </div>
      );
    }

    if (activeTab === 'batch') {
      return (
        <div
          className={cn(
            'flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-gradient-to-br from-slate-900 to-forest-950 p-6 text-center text-white',
            large ? 'h-[54vh]' : 'aspect-[4/3]'
          )}
        >
          <span className="rs-chip border-white/20 bg-white/10 text-jade-100">
            <FileCheck2 className="size-3.5" aria-hidden="true" />
            Ảnh cận cảnh Mã lô sản xuất (Batch Code)
          </span>
          <p className="mt-5 rounded-2xl border border-white/20 bg-white/10 px-6 py-4 font-mono text-2xl font-extrabold tracking-[0.18em] text-white">
            {product.batch_code_text ?? 'CHƯA CUNG CẤP'}
          </p>
          <p className="mt-4 max-w-sm text-xs leading-relaxed text-slate-300">
            {product.batch_code_url
              ? 'Ảnh gốc lưu trong bucket bảo mật verification-docs. Trong 24h thẩm định, người mua đối chiếu mã dập đáy chai với mã trên.'
              : 'Người bán chưa tải ảnh mã lô cho sản phẩm này.'}
          </p>
        </div>
      );
    }

    // invoice tab
    return (
      <div
        className={cn(
          'flex flex-col items-center justify-center rounded-2xl border border-jade-100 bg-gradient-to-br from-jade-50 to-forest-50 p-6 text-center',
          large ? 'h-[54vh]' : 'aspect-[4/3]'
        )}
      >
        <span className="flex size-12 items-center justify-center rounded-2xl bg-forest-900 text-white shadow-sm">
          <BadgeCheck className="size-6" aria-hidden="true" />
        </span>
        <p className="mt-3 text-sm font-extrabold text-forest-900">
          {product.invoice_url
            ? `Hóa đơn điện tử chính hãng · ${product.retailer_source ?? 'Mall'}`
            : 'Người bán chưa đính kèm hóa đơn Mall'}
        </p>
        {product.invoice_url ? (
          <div className="mt-4 w-full max-w-sm rounded-xl border border-slate-200 bg-white p-4 text-left text-xs shadow-xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <span className="font-bold text-slate-900">{product.retailer_source ?? 'Mall Official'}</span>
              <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">
                Đã che SĐT & giá
              </span>
            </div>
            <p className="mt-2 font-semibold text-slate-800">{product.brand} — {product.title}</p>
            <p className="mt-1 font-mono text-[11px] text-slate-500">
              Batch khớp đơn: {product.batch_code_text ?? 'Đang đối chiếu'}
            </p>
          </div>
        ) : (
          <p className="mt-2 max-w-xs text-xs text-slate-500">
            Bạn vẫn được bảo vệ bởi Ví Escrow & cửa sổ thẩm định 24 giờ khi nhận hàng.
          </p>
        )}
      </div>
    );
  };

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.02fr)_minmax(0,1fr)]">
      {/* ================= CỘT TRÁI: TRÌNH KIỂM CHỨNG 3 ĐIỂM & HỒ SƠ NGƯỜI BÁN ================= */}
      <div className="space-y-5">
        <section className="rs-card-pad space-y-3" aria-label="Trình kiểm chứng trực quan 3 điểm">
          <div className="relative">
            {renderStageVisual(false)}
            <button
              type="button"
              onClick={() => setZoomOpen(true)}
              className="absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-xl bg-white/90 px-3 py-1.5 text-xs font-bold text-slate-800 shadow-sm backdrop-blur-xs transition hover:bg-white"
            >
              <Maximize2 className="size-3.5" aria-hidden="true" />
              Phóng to đối chiếu
            </button>
          </div>

          {/* 4 tab góc nhìn kiểm chứng */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="tablist" aria-label="Góc nhìn kiểm chứng">
            {tabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(tab.id)}
                  className={cn(
                    'rounded-xl border px-3 py-2 text-left transition',
                    active
                      ? 'border-forest-900 bg-forest-50 ring-1 ring-forest-900'
                      : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                  )}
                >
                  <p className="truncate text-xs font-bold text-slate-900">{tab.label}</p>
                  <p
                    className={cn(
                      'mt-0.5 truncate text-[10px] font-medium',
                      tab.hasMedia ? 'text-jade-700' : 'text-slate-400'
                    )}
                  >
                    {tab.badge}
                  </p>
                </button>
              );
            })}
          </div>
        </section>

        {/* Thẻ Hồ sơ tín nhiệm người bán (Tính năng 4.3) */}
        <section className="rs-card-pad space-y-4" aria-label="Hồ sơ tín nhiệm người bán">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-forest-900 text-sm font-extrabold text-white">
                {(product.seller?.full_name ?? 'RS').slice(0, 2).toUpperCase()}
              </span>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-jade-700">
                  Hồ sơ tín nhiệm người bán
                </p>
                <h2 className="text-base font-extrabold text-slate-900">
                  {product.seller?.full_name ?? 'Thành viên ReSkin'}
                </h2>
                <p className="mt-0.5 inline-flex items-center gap-1 text-xs text-slate-500">
                  <MapPin className="size-3.5 text-jade-700" aria-hidden="true" />
                  Khu vực: {product.seller?.campus_area ?? product.meetup_area}
                </p>
              </div>
            </div>
            <div className="rounded-xl border border-jade-100 bg-jade-50 px-3 py-1.5 text-right">
              <p className="text-[10px] font-bold uppercase tracking-wider text-jade-700">Tín nhiệm</p>
              <p className="text-base font-extrabold tabular-nums text-forest-900">
                {product.seller?.trust_score ?? 100}/100
              </p>
            </div>
          </div>

          {product.pass_reason && (
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-4 py-3 text-xs leading-relaxed text-slate-700">
              <span className="font-bold text-slate-900">Lý do pass: </span>
              “{product.pass_reason}”
            </div>
          )}

          {/* 3 chỉ số tín nhiệm công khai */}
          <div className="grid grid-cols-3 gap-2.5 text-center">
            <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-3">
              <PackageCheck className="mx-auto size-4 text-jade-700" aria-hidden="true" />
              <p className="mt-1 text-base font-extrabold tabular-nums text-slate-900">
                {product.seller?.completed_orders_count ?? 0}
              </p>
              <p className="text-[11px] text-slate-500">Đơn thành công</p>
            </div>
            <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-3">
              <CheckCircle2 className="mx-auto size-4 text-emerald-600" aria-hidden="true" />
              <p className="mt-1 text-base font-extrabold tabular-nums text-slate-900">
                {product.seller?.completion_rate != null ? `${product.seller.completion_rate}%` : '100%'}
              </p>
              <p className="text-[11px] text-slate-500">Tỷ lệ hoàn tất</p>
            </div>
            <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-3">
              <Clock className="mx-auto size-4 text-forest-700" aria-hidden="true" />
              <p className="mt-1 text-base font-extrabold tabular-nums text-slate-900">
                {product.seller?.avg_packing_minutes ?? 35}p
              </p>
              <p className="text-[11px] text-slate-500">Đóng hàng TB</p>
            </div>
          </div>

          {/* Tag đánh giá từ người mua trước */}
          {product.seller && product.seller.review_tags.length > 0 && (
            <div>
              <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Tag đánh giá từ người mua trước
              </p>
              <div className="flex flex-wrap gap-1.5">
                {product.seller.review_tags.map((rt) => (
                  <span key={rt.tag} className="rs-chip border-forest-200 bg-forest-50 text-forest-900">
                    <Tag className="size-3 text-jade-700" aria-hidden="true" />
                    {rt.tag}
                    <span className="ml-0.5 tabular-nums opacity-65">({rt.count})</span>
                  </span>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* ================= CỘT PHẢI: PHÂN TÍCH TƯƠNG THÍCH, ROUTINE & HÀNH ĐỘNG ================= */}
      <div className="space-y-4">
        {/* Thông tin giá, dung tích & PAO */}
        <section className="rs-card-pad space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rs-chip border-jade-100 bg-jade-50 text-jade-800">
              {product.brand}
            </span>
            <span className="rs-chip border-slate-200 bg-slate-50 text-slate-600">
              {CATEGORY_LABELS[product.category_slug]}
            </span>
            {product.undertone !== 'None' && (
              <span className="rs-chip border-violet-200 bg-violet-50 text-violet-700">
                #{product.undertone}Tone
              </span>
            )}
            {product.is_verified && (
              <span className="rs-chip border-forest-200 bg-forest-50 text-forest-900">
                <BadgeCheck className="size-3.5 text-jade-700" aria-hidden="true" />
                Tích Xanh 3 Điểm
              </span>
            )}
          </div>

          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
              {product.title}
            </h1>
            <div className="mt-2 flex flex-wrap items-baseline gap-3">
              <p className="text-3xl font-extrabold tabular-nums text-forest-900">
                {formatVnd(product.price)}
              </p>
              {product.original_price && (
                <>
                  <span className="text-sm tabular-nums text-slate-400 line-through">
                    {formatVnd(product.original_price)}
                  </span>
                  {discountPct && (
                    <span className="rounded-lg bg-jade-50 px-2 py-0.5 text-xs font-extrabold tabular-nums text-jade-800">
                      Tiết kiệm {discountPct}%
                    </span>
                  )}
                </>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 text-xs">
            <div>
              <p className="text-slate-400">Tình trạng & Dung tích</p>
              <p className="mt-0.5 font-bold text-slate-900 tabular-nums">
                {VOLUME_TIER_LABELS[product.volume_tier]} · {product.remaining_capacity_ml}/
                {product.total_capacity_ml} ml
              </p>
            </div>
            <div>
              <p className="text-slate-400">Hạn sử dụng & Khu vực</p>
              <p className="mt-0.5 font-bold text-slate-900 tabular-nums">
                HSD {product.expiry_date.split('-').reverse().join('/')} · {product.meetup_area}
              </p>
            </div>
          </div>

          <PaoProgress status={pao} />
        </section>

        {/* Thẻ phân tích điểm tương thích */}
        <section className="rs-card-pad space-y-3" aria-label="Phân tích tương thích làn da">
          <div className="flex items-center gap-4">
            <CompatibilityRing score={compatibility.score} tier={compatibility.tier} />
            <div className="min-w-0 flex-1 space-y-1">
              <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-jade-700">
                <Sparkles className="size-3.5" aria-hidden="true" />
                Skin Match Analysis · {compatibility.badgeLabel}
              </p>
              <p className="text-sm font-semibold leading-relaxed text-slate-800">
                {compatibility.whyThisFitsYou}
              </p>
            </div>
          </div>

          {compatibility.matchedBenefits.length > 0 && (
            <ul className="space-y-1.5 rounded-xl bg-jade-50/50 p-3.5 text-xs text-forest-900">
              {compatibility.matchedBenefits.map((benefit) => (
                <li key={benefit} className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-jade-700" aria-hidden="true" />
                  <span>{benefit}</span>
                </li>
              ))}
            </ul>
          )}

          {compatibility.warnings.length > 0 && (
            <ul className="space-y-1.5 rounded-xl border border-rose-200/80 bg-rose-50/70 p-3.5 text-xs text-rose-900">
              {compatibility.warnings.map((warn) => (
                <li key={warn} className="flex items-start gap-2">
                  <ShieldAlert className="mt-0.5 size-3.5 shrink-0 text-rose-600" aria-hidden="true" />
                  <span>{warn}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Banner Cảnh báo Xung đột Routine tự động (Phân hệ 6) */}
        {conflicts.length > 0 && (
          <section
            role="alert"
            className="overflow-hidden rounded-2xl border border-amber-300/80 bg-gradient-to-r from-amber-50 to-rose-50"
          >
            <div className="flex items-center gap-2.5 border-b border-amber-200/70 px-4 py-3">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-white">
                <AlertTriangle className="size-4" aria-hidden="true" />
              </span>
              <div>
                <p className="text-xs font-extrabold uppercase tracking-wider text-amber-950">
                  Cảnh báo xung đột Routine với Tủ đồ cá nhân
                </p>
                <p className="text-[11px] text-amber-900/80">
                  Phát hiện {conflicts.length} cặp hoạt chất cần tách buổi/ngày
                </p>
              </div>
            </div>
            <ul className="divide-y divide-amber-200/60">
              {conflicts.map((conflict) => (
                <li key={`${conflict.ruleId}-${conflict.conflictingCabinetItemId}`} className="p-4 text-xs">
                  <p className="font-extrabold text-rose-900">{conflict.title}</p>
                  <p className="mt-1 leading-relaxed text-slate-700">{conflict.warningMessage}</p>
                  <p className="mt-1.5 rounded-lg bg-white/80 px-3 py-2 font-semibold text-forest-900">
                    💡 Khuyến nghị: {conflict.recommendation}
                  </p>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Accordion Chứng từ & Thành phần INCI */}
        <section className="rs-card divide-y divide-slate-100 overflow-hidden">
          <div>
            <button
              type="button"
              onClick={() => setDocsOpen((v) => !v)}
              aria-expanded={docsOpen}
              className="flex w-full items-center justify-between px-5 py-3.5 text-left text-sm font-bold text-slate-900 transition hover:bg-slate-50"
            >
              <span className="flex items-center gap-2">
                <ShieldCheck className="size-4 text-jade-700" aria-hidden="true" />
                Chứng từ người bán & Mã lô
              </span>
              <ChevronDown
                className={cn('size-4 text-slate-400 transition', docsOpen && 'rotate-180')}
                aria-hidden="true"
              />
            </button>
            {docsOpen && (
              <div className="space-y-2 border-t border-slate-100 bg-slate-50/50 px-5 py-4 text-xs text-slate-600">
                <p>
                  • <span className="font-semibold text-slate-800">Nguồn mua:</span>{' '}
                  {product.retailer_source ?? 'Chưa khai báo'}
                </p>
                <p>
                  • <span className="font-semibold text-slate-800">Mã lô (Batch Code):</span>{' '}
                  <span className="font-mono font-bold text-slate-900">
                    {product.batch_code_text ?? 'Chưa có'}
                  </span>
                </p>
                <p>
                  • <span className="font-semibold text-slate-800">Bảo vệ giao dịch:</span> Tiền được giữ trong Ví Escrow ReSkin, mở khóa 24h thẩm định hoặc bàn giao QR Handshake 0đ tại {product.meetup_area}.
                </p>
              </div>
            )}
          </div>

          <div>
            <button
              type="button"
              onClick={() => setInciOpen((v) => !v)}
              aria-expanded={inciOpen}
              className="flex w-full items-center justify-between px-5 py-3.5 text-left text-sm font-bold text-slate-900 transition hover:bg-slate-50"
            >
              <span className="flex items-center gap-2">
                <FlaskConical className="size-4 text-jade-700" aria-hidden="true" />
                Phân tích bảng thành phần INCI đầy đủ ({product.inci_ingredients.length} chất)
              </span>
              <ChevronDown
                className={cn('size-4 text-slate-400 transition', inciOpen && 'rotate-180')}
                aria-hidden="true"
              />
            </button>
            {inciOpen && (
              <div className="space-y-2 border-t border-slate-100 bg-slate-50/50 px-5 py-4">
                <ul className="space-y-2">
                  {product.inci_ingredients.map((raw) => {
                    const info = getInciExplanation(raw);
                    const entry = lookupInciEntry(raw);
                    const isBlacklisted = compatibility.blacklistedHits.some(
                      (h) => h.toLowerCase() === raw.toLowerCase() || h.toLowerCase() === info.label.toLowerCase()
                    );
                    return (
                      <li
                        key={raw}
                        className={cn(
                          'rounded-xl border bg-white p-3 text-xs',
                          isBlacklisted
                            ? 'border-rose-300 bg-rose-50/60'
                            : entry?.isStrongActive
                              ? 'border-violet-200'
                              : 'border-slate-200/80'
                        )}
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-slate-900">{raw}</span>
                          {isBlacklisted && (
                            <span className="rs-chip border-rose-200 bg-rose-100 !py-0 text-[10px] text-rose-800">
                              Trong Blacklist
                            </span>
                          )}
                          {entry?.isStrongActive && (
                            <span className="rs-chip border-violet-200 bg-violet-50 !py-0 text-[10px] text-violet-700">
                              Hoạt chất mạnh
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-slate-600">{info.benefit}</p>
                        {info.risk && (
                          <p className="mt-0.5 text-[11px] font-medium text-amber-800">
                            Lưu ý: {info.risk}
                          </p>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>
        </section>

        {/* Cụm nút hành động chính */}
        <section className="rs-card-pad space-y-3" aria-label="Hành động mua bán">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <button
              type="button"
              onClick={handleToggleSave}
              className={cn(
                'rs-btn-outline rs-btn-sm',
                saved && 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
              )}
            >
              <Heart className={cn('size-3.5', saved && 'fill-current')} aria-hidden="true" />
              {saved ? 'Đã lưu' : 'Lưu Wishlist'}
            </button>

            <Link
              href={`/orders?productId=${product.id}&openChat=1`}
              className="rs-btn-outline rs-btn-sm"
            >
              <MessageCircle className="size-3.5" aria-hidden="true" />
              Nhắn người bán
            </Link>

            <button
              type="button"
              onClick={() => toggleCompare(product.id)}
              className={cn(
                'rs-btn-outline rs-btn-sm col-span-2 sm:col-span-1',
                compared && 'border-jade-200 bg-jade-50 text-jade-800'
              )}
            >
              {compared ? (
                <>
                  <Check className="size-3.5" aria-hidden="true" />
                  Đang so sánh
                </>
              ) : (
                <>
                  <Plus className="size-3.5" aria-hidden="true" />
                  So sánh
                </>
              )}
            </button>
          </div>

          {/* Trả giá nhanh -10% / -15% / -20% */}
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3">
            <p className="mb-2 flex items-center gap-1.5 text-xs font-bold text-slate-700">
              <Percent className="size-3.5 text-jade-700" aria-hidden="true" />
              Trả giá nhanh (Smart Offer — khóa tối đa -20%)
            </p>
            <div className="grid grid-cols-3 gap-2">
              {smartOffers.map((opt) => (
                <Link
                  key={opt.discountPercent}
                  href={`/orders?productId=${product.id}&offer=1&discount=${opt.discountPercent}`}
                  className="rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-center transition hover:border-jade-700 hover:bg-jade-50/50"
                >
                  <p className="text-[11px] font-extrabold text-jade-700">{opt.label}</p>
                  <p className="text-xs font-extrabold tabular-nums text-slate-900">
                    {formatVnd(opt.offeredPrice)}
                  </p>
                </Link>
              ))}
            </div>
          </div>

          <Link href={`/checkout/${product.id}`} className="rs-btn-primary h-12 w-full text-base">
            <QrCode className="size-4" aria-hidden="true" />
            Đặt mua bảo chứng · {formatVnd(product.price)}
          </Link>
          <p className="text-center text-[11px] text-slate-500">
            Hỗ trợ QR Handshake 0đ ship tại {product.meetup_area} hoặc Giao hàng liên kết 16.000đ · Hoàn tiền 100% nếu sai mô tả
          </p>
        </section>
      </div>

      {/* Modal phóng to đối chiếu chứng từ */}
      <Modal
        open={zoomOpen}
        onClose={() => setZoomOpen(false)}
        title={`Kiểm chứng 3 điểm — ${tabs.find((t) => t.id === activeTab)?.label ?? ''}`}
        description={`${product.brand} · ${product.title}`}
      >
        {renderStageVisual(true)}
      </Modal>
    </div>
  );
}
