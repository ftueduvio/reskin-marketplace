'use client';

import { useCallback, useState, useTransition } from 'react';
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
  Plus,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Tag,
} from 'lucide-react';
import type { MarketplaceProduct } from '@/lib/data/marketplace';
import type { CompatibilityResult } from '@/lib/domain/compatibility';
import type { RoutineConflict } from '@/lib/domain/conflict';
import { getInciExplanation, lookupInciEntry } from '@/lib/domain/inci-dictionary';
import type { PaoStatusResult } from '@/lib/domain/pao';
import { toggleSavedProductAction } from '@/actions/marketplace';
import {
  CATEGORY_LABELS,
  PRODUCT_CATEGORY_VERIFICATION_GUIDE,
  VOLUME_TIER_LABELS,
} from '@/lib/marketplace-constants';
import { UNDERTONE_CHIP_LABEL_VI } from '@/lib/skin-profile-options';
import { cn, formatProductTitle, formatVnd } from '@/lib/utils';
import { Modal } from '@/components/ui/Modal';
import { PaoProgress } from '@/components/skin-tech/PaoProgress';
import { AuthenticityComparisonTable } from './AuthenticityComparisonTable';
import { AuthenticityGuideModal } from './AuthenticityGuideModal';
import { CompatibilityRing } from './CompatibilityRing';
import { useCompare } from './CompareContext';
import {
  AuthenticityFeatureArtwork,
  CategoryIllustrationIcon,
  ProofMiniPreview,
} from './CosmeticVisuals';
import { ProductThumbnail } from './ProductThumbnail';
import { VerifiedBadge } from './VerifiedBadge';
import { VolumeProgress } from './VolumeProgress';

interface ProductDetailViewProps {
  readonly product: MarketplaceProduct;
  readonly compatibility: CompatibilityResult;
  readonly conflicts: readonly RoutineConflict[];
  readonly pao: PaoStatusResult;
  readonly initialSaved: boolean;
}

type GalleryTab = 'cover' | 'closeup' | 'verification' | 'batch' | 'invoice';

export function ProductDetailView({
  product,
  compatibility,
  conflicts,
  pao,
  initialSaved,
}: ProductDetailViewProps) {
  const [activeTab, setActiveTab] = useState<GalleryTab>('cover');
  const [zoomOpen, setZoomOpen] = useState(false);
  const [authenticityOpen, setAuthenticityOpen] = useState(false);
  const handleCloseAuthenticity = useCallback(() => setAuthenticityOpen(false), []);
  const [inciOpen, setInciOpen] = useState(false);
  const [saved, setSaved] = useState(initialSaved);
  const [, startSaveTransition] = useTransition();

  const cleanTitle = formatProductTitle(product.title);

  const { isInCompare, toggleCompare } = useCompare();
  const compared = isInCompare(product.id);

  const verificationGuide = PRODUCT_CATEGORY_VERIFICATION_GUIDE[product.product_category];
  const discountPct =
    product.original_price && product.original_price > product.price
      ? Math.round((1 - product.price / product.original_price) * 100)
      : null;

  const tabs: {
    id: GalleryTab;
    label: string;
    shortLabel: string;
    hasMedia: boolean;
  }[] = [
    {
      id: 'cover',
      label: 'Ảnh tổng thể sản phẩm',
      shortLabel: 'Tổng thể',
      hasMedia: Boolean(product.cover_photo_url),
    },
    {
      id: 'closeup',
      label: 'Ảnh cận cảnh nắp chai & bao bì',
      shortLabel: 'Nắp & vỏ',
      hasMedia: true,
    },
    {
      id: 'verification',
      label: 'Ảnh soi đèn flash mức dung tích',
      shortLabel: 'Soi flash',
      hasMedia: Boolean(product.verification_photo_url),
    },
    {
      id: 'batch',
      label: 'Ảnh cận cảnh mã lô & tem chống giả',
      shortLabel: 'Mã lô & tem',
      hasMedia: Boolean(product.batch_code_url || product.batch_code_text),
    },
    {
      id: 'invoice',
      label: 'Ảnh hóa đơn mua hàng chính hãng',
      shortLabel: 'Hóa đơn',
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
          alt={cleanTitle}
          brand={product.brand}
          categorySlug={product.category_slug}
          productCategory={product.product_category}
          className={cn('w-full rounded-2xl', large ? 'h-[62vh]' : 'aspect-[4/3]')}
        />
      );
    }

    if (activeTab === 'closeup') {
      return (
        <div
          className={cn(
            'relative overflow-hidden rounded-2xl border border-slate-200/80 bg-gradient-to-br from-forest-50 via-white to-jade-50',
            large ? 'h-[62vh]' : 'aspect-[4/3]'
          )}
        >
          {product.cover_photo_url ? (
            <img
              src={product.cover_photo_url}
              alt={`Cận cảnh nắp chai và bao bì ${cleanTitle}`}
              className="h-full w-full scale-125 object-cover object-top"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center">
              <AuthenticityFeatureArtwork
                visualKey="packaging"
                categorySlug={product.category_slug}
                className="size-36 rounded-3xl"
              />
            </div>
          )}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/75 via-transparent to-transparent" />
          <div className="absolute inset-x-4 bottom-4 flex items-center gap-3 rounded-xl bg-white/95 p-3 shadow-sm">
            <AuthenticityFeatureArtwork
              visualKey="packaging"
              categorySlug={product.category_slug}
              className="size-12 rounded-xl"
            />
            <div className="min-w-0">
              <p className="text-xs font-extrabold text-forest-900">
                Cận cảnh nắp chai & bao bì {product.brand}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-600">
                Kiểm tra khớp nắp đóng khít, nét chữ in sắc sảo và tem niêm phong nguyên vẹn.
              </p>
            </div>
          </div>
        </div>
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
          <div className="absolute inset-x-4 bottom-4 rounded-xl bg-white/95 p-3.5 shadow-sm">
            <p className="text-xs font-extrabold text-forest-900">
              {verificationGuide.title}
            </p>
            <p className="mt-0.5 text-xs text-slate-600">
              Mức dung tích xác nhận:{' '}
              <span className="font-bold tabular-nums text-slate-900">
                {product.remaining_capacity_ml} / {product.total_capacity_ml} ml ·{' '}
                {VOLUME_TIER_LABELS[product.volume_tier]}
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
          <div className="mb-3 flex items-center gap-2.5">
            <AuthenticityFeatureArtwork
              visualKey="batch"
              categorySlug={product.category_slug}
              className="size-12 rounded-xl border-white/20"
            />
            <AuthenticityFeatureArtwork
              visualKey="security-seal"
              categorySlug={product.category_slug}
              className="size-12 rounded-xl border-white/20"
            />
          </div>
          <span className="rs-chip border-white/20 bg-white/10 text-jade-100">
            <FileCheck2 className="size-3.5" aria-hidden="true" />
            Ảnh cận cảnh mã lô & tem chống giả
          </span>
          <p className="mt-4 rounded-2xl border border-white/20 bg-white/10 px-6 py-3.5 font-mono text-2xl font-extrabold tracking-[0.18em] text-white">
            {product.batch_code_text ?? 'CHƯA CUNG CẤP'}
          </p>
          <p className="mt-3 max-w-sm text-xs leading-relaxed text-slate-300">
            {product.batch_code_url
              ? 'Ảnh mã lô đã được xác thực. Trong 24 giờ kiểm tra hàng, người mua đối chiếu mã dập đáy chai với mã trên.'
              : 'Người bán chưa tải ảnh mã lô sản xuất cho sản phẩm này.'}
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
            ? `Hóa đơn điện tử chính hãng · ${product.retailer_source ?? 'Gian hàng chính hãng'}`
            : 'Người bán chưa đính kèm hóa đơn chính hãng'}
        </p>
        {product.invoice_url ? (
          <div className="mt-4 w-full max-w-sm rounded-xl border border-slate-200 bg-white p-4 text-left text-xs shadow-xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <span className="font-bold text-slate-900">{product.retailer_source ?? 'Gian hàng chính hãng'}</span>
              <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">
                Đã che SĐT và giá
              </span>
            </div>
            <p className="mt-2 font-semibold text-slate-800">{product.brand} — {cleanTitle}</p>
            <p className="mt-1 font-mono text-[11px] text-slate-500">
              Mã lô sản xuất khớp đơn: {product.batch_code_text ?? 'Đang đối chiếu'}
            </p>
          </div>
        ) : (
          <p className="mt-2 max-w-xs text-xs text-slate-500">
            Bạn vẫn được bảo vệ bởi Ví bảo chứng và 24 giờ kiểm tra hàng khi nhận.
          </p>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.02fr)_minmax(0,1fr)]">
        {/* ================= CỘT TRÁI: TRÌNH KIỂM CHỨNG 5 GÓC ẢNH & HỒ SƠ NGƯỜI BÁN ================= */}
        <div className="space-y-5">
          <section className="rs-card-pad space-y-3.5" aria-label="Trình kiểm chứng trực quan nhiều góc độ">
            <div className="relative">
              {renderStageVisual(false)}
              <button
                type="button"
                onClick={() => setZoomOpen(true)}
                className="absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-xl bg-white/95 px-3 py-1.5 text-xs font-bold text-slate-800 shadow-sm transition-colors hover:bg-white"
              >
                <Maximize2 className="size-3.5" aria-hidden="true" />
                Phóng to đối chiếu
              </button>
            </div>

            {/* Dải 5 ô ảnh thu nhỏ vuông 68px × 68px ngay dưới ảnh chính */}
            <div
              className="flex items-start gap-2.5 overflow-x-auto pb-1 scrollbar-none"
              role="tablist"
              aria-label="5 góc ảnh sản phẩm và chứng thực"
            >
              {tabs.map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    aria-label={tab.label}
                    onClick={() => setActiveTab(tab.id)}
                    className="group flex shrink-0 flex-col items-center gap-1.5 text-center"
                  >
                    <span
                      className={cn(
                        'relative block size-[68px] overflow-hidden rounded-xl transition-colors',
                        active
                          ? 'border-2 border-forest-900 ring-2 ring-forest-900/15'
                          : 'border border-slate-200 hover:border-jade-600'
                      )}
                    >
                      {tab.id === 'cover' && (
                        <ProductThumbnail
                          src={product.cover_photo_url}
                          alt={tab.label}
                          brand={product.brand}
                          categorySlug={product.category_slug}
                          productCategory={product.product_category}
                          className="size-full rounded-none"
                        />
                      )}
                      {tab.id === 'closeup' && (
                        <ProofMiniPreview
                          kind="closeup"
                          categorySlug={product.category_slug}
                          photoUrl={product.cover_photo_url}
                          verified={tab.hasMedia}
                          size="lg"
                          className="size-full rounded-none border-0"
                        />
                      )}
                      {tab.id === 'verification' && (
                        <ProofMiniPreview
                          kind="flash"
                          categorySlug={product.category_slug}
                          photoUrl={product.verification_photo_url ?? product.cover_photo_url}
                          verified={tab.hasMedia}
                          size="lg"
                          className="size-full rounded-none border-0"
                        />
                      )}
                      {tab.id === 'batch' && (
                        <ProofMiniPreview
                          kind="batch"
                          categorySlug={product.category_slug}
                          verified={tab.hasMedia}
                          size="lg"
                          className="size-full rounded-none border-0"
                        />
                      )}
                      {tab.id === 'invoice' && (
                        <ProofMiniPreview
                          kind="invoice"
                          categorySlug={product.category_slug}
                          verified={tab.hasMedia}
                          size="lg"
                          className="size-full rounded-none border-0"
                        />
                      )}
                    </span>
                    <span
                      className={cn(
                        'w-[70px] truncate text-[11px] font-bold leading-tight',
                        active ? 'text-forest-900' : 'text-slate-500 group-hover:text-slate-800'
                      )}
                    >
                      {tab.shortLabel}
                    </span>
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
              <CategoryIllustrationIcon categorySlug={product.category_slug} className="size-3.5" />
              {CATEGORY_LABELS[product.category_slug]}
            </span>
            {product.undertone !== 'None' && (
              <span className="rs-chip border-violet-200 bg-violet-50 text-violet-700">
                {UNDERTONE_CHIP_LABEL_VI[product.undertone]}
              </span>
            )}
            {product.is_verified && <VerifiedBadge variant="chip" />}
          </div>

          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
              {cleanTitle}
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

          {/* 4 ô thông số độc lập: Tình trạng · Dung tích còn lại · Hạn sử dụng · Khu vực nhận hàng */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 text-xs">
              <p className="text-[11px] font-medium text-slate-400">Tình trạng</p>
              <p className="mt-1 font-bold text-slate-900">
                {product.volume_tier === 'unopened_100'
                  ? 'Chưa mở nắp'
                  : VOLUME_TIER_LABELS[product.volume_tier]}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 text-xs">
              <p className="text-[11px] font-medium text-slate-400">Dung tích còn lại</p>
              <p className="mt-1 font-bold tabular-nums text-slate-900">
                {product.remaining_capacity_ml} / {product.total_capacity_ml} ml
              </p>
            </div>
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 text-xs">
              <p className="text-[11px] font-medium text-slate-400">Hạn sử dụng</p>
              <p className="mt-1 font-bold tabular-nums text-slate-900">
                {product.expiry_date.split('-').reverse().join('/')}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 text-xs">
              <p className="text-[11px] font-medium text-slate-400">Khu vực nhận hàng</p>
              <p className="mt-1 font-bold text-slate-900">{product.meetup_area}</p>
            </div>
          </div>

          {/* 2 thanh tiến trình riêng biệt xếp dọc: Dung tích còn lại + Hạn sử dụng sau mở nắp */}
          <div className="space-y-3">
            <VolumeProgress
              remainingVolume={product.remaining_capacity_ml}
              totalVolume={product.total_capacity_ml}
              framed
            />
            <PaoProgress status={pao} framed />
          </div>
        </section>

        {/* Thẻ phân tích điểm tương thích */}
        <section className="rs-card-pad space-y-3" aria-label="Phân tích tương thích làn da">
          <div className="flex items-center gap-4">
            <CompatibilityRing score={compatibility.score} tier={compatibility.tier} />
            <div className="min-w-0 flex-1 space-y-1">
              <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-jade-700">
                <Sparkles className="size-3.5" aria-hidden="true" />
                Phân tích độ hợp da · {compatibility.badgeLabel}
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
                  Cảnh báo xung đột hoạt chất với Tủ đồ cá nhân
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

        {/* Accordion Phân tích bảng thành phần INCI */}
        <section className="rs-card overflow-hidden">
          <div>
            <button
              type="button"
              onClick={() => setInciOpen((v) => !v)}
              aria-expanded={inciOpen}
              className="flex w-full items-center justify-between px-5 py-3.5 text-left text-sm font-bold text-slate-900 transition hover:bg-slate-50"
            >
              <span className="flex items-center gap-2">
                <FlaskConical className="size-4 text-jade-700" aria-hidden="true" />
                Phân tích bảng thành phần đầy đủ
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
                              Thành phần cần tránh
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
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleToggleSave}
              className={cn(
                'rs-btn-outline rs-btn-sm',
                saved && 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
              )}
            >
              <Heart className={cn('size-3.5', saved && 'fill-current')} aria-hidden="true" />
              {saved ? 'Đã lưu' : 'Lưu yêu thích'}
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
              aria-pressed={compared}
              className={cn(
                'rs-btn-outline rs-btn-sm',
                compared && 'border-jade-600 bg-jade-50 text-jade-800 ring-1 ring-jade-600/30'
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

            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setAuthenticityOpen(true);
              }}
              className="rs-btn-outline rs-btn-sm border-jade-200 bg-forest-50/75 text-forest-900 hover:border-jade-600 hover:bg-jade-50"
            >
              <ShieldCheck className="size-3.5 text-jade-700" aria-hidden="true" />
              Nhận biết hàng giả
            </button>
          </div>

          <Link href={`/checkout/${product.id}`} prefetch={true} className="rs-btn-primary h-12 w-full text-base">
            Đặt mua
          </Link>

          {/* Dải biểu tượng cam kết trực quan ngay dưới nút Đặt mua */}
          <div className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200/80 bg-slate-50/75 px-3.5 py-2.5 text-[11px] font-semibold text-slate-700 sm:grid-cols-3">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="size-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
              Cam kết chính hãng
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="size-3.5 shrink-0 text-jade-700" aria-hidden="true" />
              Kiểm chứng thực tế
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Check className="size-3.5 shrink-0 text-forest-900 stroke-[2.5]" aria-hidden="true" />
              Hoàn tiền 100% nếu sai mô tả
            </span>
          </div>
        </section>
      </div>
      </div>

      {/* Bảng Hướng dẫn phân biệt thật - giả hiển thị trực tiếp dưới thông tin sản phẩm */}
      <AuthenticityComparisonTable product={product} variant="inline" />

      {/* Modal phóng to đối chiếu chứng từ */}
      <Modal
        open={zoomOpen}
        onClose={() => setZoomOpen(false)}
        title={`Kiểm chứng trực quan — ${tabs.find((t) => t.id === activeTab)?.label ?? ''}`}
        description={`${product.brand} · ${cleanTitle}`}
      >
        {renderStageVisual(true)}
      </Modal>

      {/* Cửa sổ Hướng dẫn phân biệt thật - giả */}
      <AuthenticityGuideModal
        product={authenticityOpen ? product : null}
        onClose={handleCloseAuthenticity}
      />
    </div>
  );
}
