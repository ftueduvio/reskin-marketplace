'use client';

import { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  BadgeCheck,
  Camera,
  Check,
  CheckCircle2,
  Flame,
  FlaskConical,
  LoaderCircle,
  Sparkles,
  Upload,
} from 'lucide-react';
import type { CategorySlug, ProductCategory, ProductUndertone, VolumeTier } from '@/types/database';
import { scanCosmeticPackagingAction } from '@/actions/skin-profile';
import {
  createProductListingAction,
  fetchWatchlistDemandAction,
  uploadSellerImageAction,
} from '@/actions/marketplace';
import { calculatePaoStatus, validateListingHygiene } from '@/lib/domain/pao';
import { blobToBase64, compressImageToWebp, formatFileSize } from '@/lib/image-compress';
import {
  CAMPUS_AREA_OPTIONS,
  CATEGORY_LABELS,
  PRODUCT_CATEGORY_VERIFICATION_GUIDE,
  RETAILER_SOURCE_OPTIONS,
  VOLUME_TIER_LABELS,
} from '@/lib/marketplace-constants';
import { SAMPLE_PACKAGES, type SamplePackage } from '@/lib/sample-packaging';
import { PAO_MONTH_CHOICES } from '@/lib/skin-profile-options';
import { cn, formatVnd } from '@/lib/utils';
import { InciTagEditor } from '@/components/skin-tech/InciTagEditor';
import { PaoProgress } from '@/components/skin-tech/PaoProgress';

interface SellProductFormProps {
  readonly referenceDate: string;
}

const DEMO_SAMPLE_MEDIA = {
  cover: 'https://images.unsplash.com/photo-1620916566398-39f1143ab7be?auto=format&fit=crop&w=800&q=80',
  verification: 'https://images.unsplash.com/photo-1608571423902-eed4a5ad8108?auto=format&fit=crop&w=800&q=80',
  invoice: 'demo/mall-invoice-sample.webp',
  batch: 'demo/batch-code-sample.webp',
};

function defaultExpiryIso(referenceDate: string): string {
  const base = new Date(`${referenceDate}T00:00:00Z`);
  base.setUTCMonth(base.getUTCMonth() + 18);
  return base.toISOString().slice(0, 10);
}

function defaultOpenedIso(referenceDate: string): string {
  const base = new Date(`${referenceDate}T00:00:00Z`);
  base.setUTCMonth(base.getUTCMonth() - 2);
  return base.toISOString().slice(0, 10);
}

function inferProductCategory(slug: CategorySlug, current: ProductCategory): ProductCategory {
  if (slug === 'cushion') return 'liquid_lip_cushion';
  if (slug === 'lipstick') {
    return current === 'bullet_lipstick' || current === 'liquid_lip_cushion'
      ? current
      : 'bullet_lipstick';
  }
  return 'skincare_liquid';
}

export function SellProductForm({ referenceDate }: SellProductFormProps) {
  // Bước 1: Thông tin sản phẩm (tự điền từ AI Scanner hoặc mẫu)
  const [title, setTitle] = useState('');
  const [brand, setBrand] = useState('');
  const [categorySlug, setCategorySlug] = useState<CategorySlug>('serum');
  const [productCategory, setProductCategory] = useState<ProductCategory>('skincare_liquid');
  const [undertone, setUndertone] = useState<ProductUndertone>('None');
  const [inci, setInci] = useState<string[]>([]);
  const [paoMonths, setPaoMonths] = useState<number>(12);

  // Bước 2: Giá, dung tích, PAO & chứng từ 3 điểm
  const [price, setPrice] = useState<number>(160_000);
  const [originalPrice, setOriginalPrice] = useState<number>(350_000);
  const [totalCapacity, setTotalCapacity] = useState<number>(50);
  const [remainingCapacity, setRemainingCapacity] = useState<number>(45);
  const [isOpened, setIsOpened] = useState<boolean>(true);
  const [volumeTier, setVolumeTier] = useState<VolumeTier>('90-95%');
  const [openedAt, setOpenedAt] = useState<string>(() => defaultOpenedIso(referenceDate));
  const [expiryDate, setExpiryDate] = useState<string>(() => defaultExpiryIso(referenceDate));
  const [passReason, setPassReason] = useState<string>(
    'Đổi sang routine mới nên pass lại, bảo quản kỹ ở nơi khô ráo.'
  );
  const [meetupArea, setMeetupArea] = useState<string>('ĐH FTU');

  // Chứng từ 3 điểm
  const [coverPhotoUrl, setCoverPhotoUrl] = useState<string | null>(null);
  const [verificationPhotoUrl, setVerificationPhotoUrl] = useState<string | null>(null);
  const [invoiceUrl, setInvoiceUrl] = useState<string | null>(null);
  const [batchCodeUrl, setBatchCodeUrl] = useState<string | null>(null);
  const [batchCodeText, setBatchCodeText] = useState<string>('');
  const [retailerSource, setRetailerSource] = useState<string>('Shopee Mall');

  // Trạng thái scanner & submit
  const [scanning, setScanning] = useState(false);
  const [scanNote, setScanNote] = useState<string | null>(null);
  const [demandCount, setDemandCount] = useState<number>(0);
  const [error, setError] = useState<string | null>(null);
  const [createdResult, setCreatedResult] = useState<{
    id: string;
    is_verified: boolean;
    message: string;
  } | null>(null);
  const [pending, startTransition] = useTransition();

  const scanFileRef = useRef<HTMLInputElement>(null);
  const verifyFileRef = useRef<HTMLInputElement>(null);
  const invoiceFileRef = useRef<HTMLInputElement>(null);
  const batchFileRef = useRef<HTMLInputElement>(null);

  // Reverse Wishlist Demand (debounce 350ms khi gõ tên / thương hiệu)
  useEffect(() => {
    const cleanTitle = title.trim();
    const cleanBrand = brand.trim();
    if (cleanTitle.length < 2 && cleanBrand.length < 2) {
      setDemandCount(0);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      const res = await fetchWatchlistDemandAction({ title: cleanTitle, brand: cleanBrand || null });
      if (!cancelled && res.ok) {
        setDemandCount(res.data.count);
      }
    }, 350);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [title, brand]);

  // Kiểm duyệt PAO & vệ sinh theo thời gian thực
  const hygiene = useMemo(
    () =>
      validateListingHygiene(
        {
          product_category: productCategory,
          volume_tier: volumeTier,
          is_opened: isOpened,
          opened_at: isOpened ? openedAt : null,
          expiry_date: expiryDate,
          pao_months: paoMonths,
          total_capacity_ml: totalCapacity,
          remaining_capacity_ml: remainingCapacity,
        },
        referenceDate
      ),
    [
      productCategory,
      volumeTier,
      isOpened,
      openedAt,
      expiryDate,
      paoMonths,
      totalCapacity,
      remainingCapacity,
      referenceDate,
    ]
  );

  const livePao = useMemo(
    () => calculatePaoStatus(isOpened ? openedAt : null, paoMonths, expiryDate, referenceDate),
    [isOpened, openedAt, paoMonths, expiryDate, referenceDate]
  );

  const verificationGuide = PRODUCT_CATEGORY_VERIFICATION_GUIDE[productCategory];
  const willGetVerifiedBadge = Boolean(verificationPhotoUrl && invoiceUrl && batchCodeUrl);

  const handleCategoryChange = (nextSlug: CategorySlug) => {
    setCategorySlug(nextSlug);
    const nextProdCat = inferProductCategory(nextSlug, productCategory);
    setProductCategory(nextProdCat);
    if (nextProdCat === 'skincare_liquid') {
      setUndertone('None');
    } else if (undertone === 'None') {
      setUndertone('Cool');
    }
  };

  const handleOpenedToggle = (opened: boolean) => {
    setIsOpened(opened);
    if (!opened) {
      setVolumeTier('unopened_100');
      setRemainingCapacity(totalCapacity);
    } else {
      setVolumeTier('90-95%');
      setRemainingCapacity(Math.round(totalCapacity * 0.9 * 10) / 10);
    }
  };

  const handleScanSample = async (sample: SamplePackage) => {
    setScanning(true);
    setScanNote(null);
    setError(null);
    const res = await scanCosmeticPackagingAction({ kind: 'sample', sampleId: sample.id });
    setScanning(false);
    if (!res.ok) {
      setScanNote(res.error);
      return;
    }
    setBrand(res.data.brand);
    setTitle(res.data.product_name);
    setInci([...res.data.inci_ingredients]);
    setPaoMonths(res.data.pao_months);
    if (/lip sleeping mask|cream/i.test(res.data.product_name)) {
      handleCategoryChange('moisturizer');
    } else if (/cleanser/i.test(res.data.product_name)) {
      handleCategoryChange('cleanser');
    } else {
      handleCategoryChange('serum');
    }
    setCoverPhotoUrl(DEMO_SAMPLE_MEDIA.cover);
    setScanNote(`AI Scanner đã điền sẵn thông tin cho ${res.data.brand} ${res.data.product_name} (< 1s). Bạn có thể chỉnh sửa lại bên dưới.`);
  };

  const handleScanImageFile = async (file: File | undefined) => {
    if (!file) return;
    setScanning(true);
    setScanNote('Đang tối ưu kích thước ảnh và đọc vỏ hộp bằng AI Scanner…');
    setError(null);
    try {
      const compressed = await compressImageToWebp(file, {
        maxDimension: 1600,
        targetBytes: 1_200_000,
      });
      const formatLabel = compressed.mimeType === 'image/webp' ? 'WebP' : 'JPEG';
      const previewUrl = URL.createObjectURL(compressed.blob);
      setCoverPhotoUrl(previewUrl);
      const base64 = await blobToBase64(compressed.blob);

      // Song song: đọc OCR với đúng mimeType thực tế + tải ảnh bìa lên Storage nếu đã cấu hình Supabase
      const [res, uploaded] = await Promise.all([
        scanCosmeticPackagingAction({
          kind: 'image',
          mimeType: compressed.mimeType,
          base64,
        }),
        uploadSellerImageAction({
          bucket: 'product-media',
          slot: 'cover',
          mimeType: compressed.mimeType,
          fileName: compressed.fileName,
          base64,
        }),
      ]);

      if (uploaded.ok) {
        setCoverPhotoUrl(uploaded.data.url);
      }

      if (res.ok) {
        if (res.data.brand) setBrand(res.data.brand);
        if (res.data.product_name) setTitle(res.data.product_name);
        if (res.data.inci_ingredients.length > 0) setInci([...res.data.inci_ingredients]);
        setPaoMonths(res.data.pao_months);
        setScanNote(
          res.data.inci_ingredients.length > 0
            ? `Đã tối ưu ảnh ${formatLabel} (${compressed.width}×${compressed.height}px · ${formatFileSize(compressed.sizeBytes)}) và điền sẵn thông tin OCR.`
            : `Đã lưu ảnh bìa ${formatLabel} (${formatFileSize(compressed.sizeBytes)}). ${res.data.warning ?? res.message ?? ''}`
        );
      } else {
        setScanNote(
          `Đã tối ưu ảnh bìa ${formatLabel} (${formatFileSize(compressed.sizeBytes)}). ${res.error}`
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không xử lý được ảnh vỏ hộp.');
      setScanNote(null);
    } finally {
      setScanning(false);
    }
  };

  const handleCompressDocUpload = async (
    file: File | undefined,
    setter: (val: string) => void,
    label: string,
    slot: 'verification' | 'invoice' | 'batch'
  ) => {
    if (!file) return;
    setError(null);
    try {
      const compressed = await compressImageToWebp(file, {
        maxDimension: 1600,
        targetBytes: 1_400_000,
      });
      const formatLabel = compressed.mimeType === 'image/webp' ? 'WebP' : 'JPEG';
      const preview = URL.createObjectURL(compressed.blob);
      setter(preview);

      const base64 = await blobToBase64(compressed.blob);
      const uploaded = await uploadSellerImageAction({
        bucket: slot === 'verification' ? 'product-media' : 'verification-docs',
        slot,
        mimeType: compressed.mimeType,
        fileName: compressed.fileName,
        base64,
      });
      if (uploaded.ok) {
        setter(uploaded.data.url);
      }

      setScanNote(
        `Đã tối ưu ${label} sang ${formatLabel} (${compressed.width}×${compressed.height}px · ${formatFileSize(compressed.sizeBytes)}).`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : `Không đọc được ${label}.`);
    }
  };

  const fillDemoVerificationDocs = () => {
    setCoverPhotoUrl((prev) => prev ?? DEMO_SAMPLE_MEDIA.cover);
    setVerificationPhotoUrl(DEMO_SAMPLE_MEDIA.verification);
    setInvoiceUrl(DEMO_SAMPLE_MEDIA.invoice);
    setBatchCodeUrl(DEMO_SAMPLE_MEDIA.batch);
    if (!batchCodeText.trim()) setBatchCodeText('RS26FTU08');
    setRetailerSource('Shopee Mall');
    setError(null);
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);

    startTransition(async () => {
      const res = await createProductListingAction({
        title,
        brand,
        category_slug: categorySlug,
        product_category: productCategory,
        undertone: productCategory === 'skincare_liquid' ? 'None' : undertone,
        inci_ingredients: inci,
        key_highlights: [
          VOLUME_TIER_LABELS[volumeTier],
          willGetVerifiedBadge ? 'Tích Xanh 3 Điểm' : 'Bảo chứng Escrow',
          `Nhận tại ${meetupArea}`,
        ],
        price,
        original_price: originalPrice > price ? originalPrice : null,
        total_capacity_ml: totalCapacity,
        remaining_capacity_ml: remainingCapacity,
        volume_tier: volumeTier,
        is_opened: isOpened,
        opened_at: isOpened ? openedAt : null,
        expiry_date: expiryDate,
        pao_months: paoMonths,
        pass_reason: passReason,
        meetup_area: meetupArea,
        cover_photo_url: coverPhotoUrl,
        verification_photo_url: verificationPhotoUrl,
        invoice_url: invoiceUrl,
        batch_code_url: batchCodeUrl,
        batch_code_text: batchCodeText.trim() || null,
        retailer_source: retailerSource.trim() || null,
      });

      if (!res.ok) {
        setError(res.error);
        return;
      }

      setCreatedResult({
        id: res.data.id,
        is_verified: res.data.is_verified,
        message: res.message ?? 'Đã đăng sản phẩm thành công!',
      });
    });
  };

  if (createdResult) {
    return (
      <div className="rs-card-pad mx-auto max-w-2xl animate-fade-up space-y-5 py-10 text-center">
        <span className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100">
          <CheckCircle2 className="size-7" aria-hidden="true" />
        </span>
        <div>
          <h2 className="text-xl font-extrabold text-slate-900">Đăng bán thành công!</h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600">{createdResult.message}</p>
        </div>
        {createdResult.is_verified && (
          <span className="rs-chip border-jade-200 bg-jade-50 text-jade-800">
            <BadgeCheck className="size-4" aria-hidden="true" />
            Đã cấp Tích Xanh Xác Thực 3 Điểm
          </span>
        )}
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <Link href={`/products/${createdResult.id}`} className="rs-btn-primary">
            Xem bài đăng vừa tạo
          </Link>
          <Link href="/" className="rs-btn-outline">
            Về trang Khám phá
          </Link>
          <button
            type="button"
            onClick={() => setCreatedResult(null)}
            className="rs-btn-ghost"
          >
            Đăng thêm sản phẩm
          </button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Reverse Wishlist Demand Banner (động lực đăng bán) */}
      {demandCount > 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-amber-200 bg-gradient-to-r from-amber-50 to-orange-50 px-5 py-3.5">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-white">
            <Flame className="size-5" aria-hidden="true" />
          </span>
          <p className="text-sm font-semibold text-amber-950">
            Reverse Wishlist: Hiện có{' '}
            <span className="font-extrabold tabular-nums text-rose-700">{demandCount} người</span>{' '}
            đang tìm sản phẩm tương tự trên ReSkin — đăng ngay để hệ thống tự bắn thông báo cho họ!
          </p>
        </div>
      )}

      {/* ================= BƯỚC 1: AI AUTO-FILL SCANNER ================= */}
      <section className="rs-card-pad space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <p className="rs-eyebrow">Bước 1 · Tự động điền dưới 30 giây</p>
            <h2 className="mt-0.5 text-lg font-extrabold text-slate-900">
              AI Auto-fill Scanner & Bảng thành phần INCI
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={scanning}
              onClick={() => scanFileRef.current?.click()}
              className="rs-btn-accent rs-btn-sm"
            >
              {scanning ? (
                <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <Camera className="size-4" aria-hidden="true" />
              )}
              Quét ảnh vỏ hộp
            </button>
            <input
              ref={scanFileRef}
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={(e) => {
                void handleScanImageFile(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </div>
        </div>

        {/* 4 mẫu quét nhanh */}
        <div>
          <p className="mb-2 text-xs font-semibold text-slate-500">
            Hoặc bấm chọn nhanh 1 trong 4 mẫu có sẵn để AI tự điền tên, hãng, PAO & INCI:
          </p>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {SAMPLE_PACKAGES.map((sample) => (
              <button
                key={sample.id}
                type="button"
                disabled={scanning}
                onClick={() => void handleScanSample(sample)}
                className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50/60 p-2.5 text-left transition hover:border-jade-700 hover:bg-jade-50/40"
              >
                <span
                  className="flex size-9 shrink-0 items-center justify-center rounded-lg text-white"
                  style={{ backgroundColor: sample.accent }}
                >
                  <FlaskConical className="size-4" aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-xs font-bold text-slate-900">
                    {sample.product_name}
                  </span>
                  <span className="block truncate text-[11px] text-slate-500">{sample.brand}</span>
                </span>
              </button>
            ))}
          </div>
        </div>

        {scanNote && (
          <p className="flex items-center gap-2 rounded-xl bg-jade-50 px-3.5 py-2.5 text-xs font-medium text-jade-800">
            <Sparkles className="size-4 shrink-0" aria-hidden="true" />
            {scanNote}
          </p>
        )}

        {/* Các ô thông tin đã điền (cho phép sửa tay) */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className="block text-xs font-bold text-slate-600 sm:col-span-2">
            Tên sản phẩm *
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Vd: Laneige Lip Sleeping Mask EX Berry 20g"
              className="rs-input mt-1.5"
            />
          </label>
          <label className="block text-xs font-bold text-slate-600">
            Thương hiệu *
            <input
              required
              value={brand}
              onChange={(e) => setBrand(e.target.value)}
              placeholder="Vd: Laneige"
              className="rs-input mt-1.5"
            />
          </label>
          <label className="block text-xs font-bold text-slate-600">
            Danh mục *
            <select
              value={categorySlug}
              onChange={(e) => handleCategoryChange(e.target.value as CategorySlug)}
              className="rs-input mt-1.5"
            >
              {(Object.keys(CATEGORY_LABELS) as CategorySlug[]).map((slug) => (
                <option key={slug} value={slug}>
                  {CATEGORY_LABELS[slug]}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          {categorySlug === 'lipstick' && (
            <label className="block text-xs font-bold text-slate-600">
              Dạng son (chọn đúng quy chuẩn vệ sinh)
              <select
                value={productCategory}
                onChange={(e) => setProductCategory(e.target.value as ProductCategory)}
                className="rs-input mt-1.5"
              >
                <option value="bullet_lipstick">Son thỏi (đo chiều dài cạnh nắp)</option>
                <option value="liquid_lip_cushion">Son kem / tint (cận đầu cọ, chỉ duyệt mới swatch)</option>
              </select>
            </label>
          )}

          {productCategory !== 'skincare_liquid' && (
            <label className="block text-xs font-bold text-slate-600">
              Hệ màu Undertone
              <select
                value={undertone}
                onChange={(e) => setUndertone(e.target.value as ProductUndertone)}
                className="rs-input mt-1.5"
              >
                <option value="Cool">#CoolTone (Lạnh)</option>
                <option value="Warm">#WarmTone (Ấm)</option>
                <option value="Neutral">#NeutralTone (Trung tính)</option>
              </select>
            </label>
          )}

          <label className="block text-xs font-bold text-slate-600">
            Hạn sau mở nắp tiêu chuẩn (PAO)
            <select
              value={paoMonths}
              onChange={(e) => setPaoMonths(Number(e.target.value))}
              className="rs-input mt-1.5 tabular-nums"
            >
              {PAO_MONTH_CHOICES.map((m) => (
                <option key={m} value={m}>
                  {m}M ({m} tháng)
                </option>
              ))}
            </select>
          </label>
        </div>

        <div>
          <p className="mb-1.5 text-xs font-bold text-slate-600">
            Bảng thành phần INCI * (<span className="tabular-nums">{inci.length}</span> chất — dùng để chấm điểm hợp da cho người mua)
          </p>
          <InciTagEditor value={inci} onChange={setInci} />
        </div>
      </section>

      {/* ================= BƯỚC 2: DUNG TÍCH, PAO & CHỨNG TỪ 3 ĐIỂM ================= */}
      <section className="rs-card-pad space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <p className="rs-eyebrow">Bước 2 · Kiểm chứng trực quan & Chống hàng giả</p>
            <h2 className="mt-0.5 text-lg font-extrabold text-slate-900">
              Giá bán, Dung tích PAO & Bộ chứng từ 3 điểm
            </h2>
          </div>
          <button
            type="button"
            onClick={fillDemoVerificationDocs}
            className="rs-btn-outline rs-btn-sm border-jade-200 bg-jade-50 text-jade-800 hover:bg-jade-100"
          >
            <Sparkles className="size-3.5" aria-hidden="true" />
            Dùng bộ chứng từ mẫu để test nhanh
          </button>
        </div>

        {/* Giá & Khu vực */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className="block text-xs font-bold text-slate-600">
            Giá pass (VNĐ) *
            <input
              type="number"
              required
              min={10_000}
              step={5_000}
              value={price}
              onChange={(e) => setPrice(Number(e.target.value))}
              className="rs-input mt-1.5 tabular-nums"
            />
          </label>
          <label className="block text-xs font-bold text-slate-600">
            Giá gốc lúc mua (VNĐ)
            <input
              type="number"
              min={0}
              step={5_000}
              value={originalPrice}
              onChange={(e) => setOriginalPrice(Number(e.target.value))}
              className="rs-input mt-1.5 tabular-nums"
            />
          </label>
          <label className="block text-xs font-bold text-slate-600">
            Tổng dung tích (ml / g) *
            <input
              type="number"
              required
              min={1}
              step={0.5}
              value={totalCapacity}
              onChange={(e) => setTotalCapacity(Number(e.target.value))}
              className="rs-input mt-1.5 tabular-nums"
            />
          </label>
          <label className="block text-xs font-bold text-slate-600">
            Còn lại ước tính (ml / g) *
            <input
              type="number"
              required
              min={0}
              max={totalCapacity}
              step={0.5}
              value={remainingCapacity}
              onChange={(e) => setRemainingCapacity(Number(e.target.value))}
              className="rs-input mt-1.5 tabular-nums"
            />
          </label>
        </div>

        {/* Trạng thái mở nắp, PAO & HSD */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="text-xs font-bold text-slate-600">
            Tình trạng mở nắp
            <div className="mt-1.5 grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => handleOpenedToggle(false)}
                className={cn(
                  'rounded-xl border py-2.5 text-xs font-bold transition',
                  !isOpened
                    ? 'border-forest-900 bg-forest-900 text-white'
                    : 'border-slate-200 bg-white text-slate-600'
                )}
              >
                Nguyên seal
              </button>
              <button
                type="button"
                onClick={() => handleOpenedToggle(true)}
                className={cn(
                  'rounded-xl border py-2.5 text-xs font-bold transition',
                  isOpened
                    ? 'border-forest-900 bg-forest-900 text-white'
                    : 'border-slate-200 bg-white text-slate-600'
                )}
              >
                Đã mở nắp
              </button>
            </div>
          </div>

          <label className="block text-xs font-bold text-slate-600">
            Nấc dung tích còn lại
            <select
              value={volumeTier}
              disabled={!isOpened}
              onChange={(e) => setVolumeTier(e.target.value as VolumeTier)}
              className="rs-input mt-1.5"
            >
              {!isOpened ? (
                <option value="unopened_100">{VOLUME_TIER_LABELS.unopened_100}</option>
              ) : (
                <>
                  <option value="90-95%">{VOLUME_TIER_LABELS['90-95%']}</option>
                  <option value="60-80%">{VOLUME_TIER_LABELS['60-80%']}</option>
                  <option value="30-50%">{VOLUME_TIER_LABELS['30-50%']}</option>
                </>
              )}
            </select>
          </label>

          {isOpened && (
            <label className="block text-xs font-bold text-slate-600">
              Ngày mở nắp lần đầu *
              <input
                type="date"
                required
                max={referenceDate}
                value={openedAt}
                onChange={(e) => setOpenedAt(e.target.value)}
                className="rs-input mt-1.5 tabular-nums"
              />
            </label>
          )}

          <label className="block text-xs font-bold text-slate-600">
            Hạn sử dụng trên vỏ (HSD) *
            <input
              type="date"
              required
              value={expiryDate}
              onChange={(e) => setExpiryDate(e.target.value)}
              className="rs-input mt-1.5 tabular-nums"
            />
          </label>
        </div>

        {/* Thanh PAO thời gian thực + cảnh báo chặn nếu vi phạm */}
        <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4">
          <PaoProgress status={livePao} />
          {!hygiene.valid && (
            <div
              role="alert"
              className="mt-3 flex items-start gap-2.5 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800"
            >
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-rose-600" aria-hidden="true" />
              <ul className="space-y-1">
                {hygiene.errors.map((err) => (
                  <li key={err}>{err}</li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* 3 khung chứng từ (1 cột gọn trên mobile, 3 cột trên desktop) */}
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-3 lg:gap-4">
          {/* Chứng từ 1: Ảnh kiểm chứng dung tích */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-extrabold text-slate-900">1. {verificationGuide.title} *</p>
              {verificationPhotoUrl && (
                <span className="rs-chip border-emerald-200 bg-emerald-50 !py-0 text-[10px] text-emerald-700">
                  <Check className="size-3" aria-hidden="true" /> Đã tải
                </span>
              )}
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
              {verificationGuide.instruction}
            </p>
            <button
              type="button"
              onClick={() => verifyFileRef.current?.click()}
              className="rs-btn-outline rs-btn-sm mt-3 w-full"
            >
              <Upload className="size-3.5" aria-hidden="true" />
              {verificationPhotoUrl ? 'Đổi ảnh kiểm chứng' : `Tải ${verificationGuide.tabLabel}`}
            </button>
            <input
              ref={verifyFileRef}
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={(e) => {
                void handleCompressDocUpload(
                  e.target.files?.[0],
                  (u) => setVerificationPhotoUrl(u),
                  'ảnh kiểm chứng dung tích',
                  'verification'
                );
                e.target.value = '';
              }}
            />
          </div>

          {/* Chứng từ 2: Hóa đơn Mall */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-extrabold text-slate-900">2. Ảnh hóa đơn điện tử Mall</p>
              {invoiceUrl && (
                <span className="rs-chip border-emerald-200 bg-emerald-50 !py-0 text-[10px] text-emerald-700">
                  <Check className="size-3" aria-hidden="true" /> Đã tải
                </span>
              )}
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
              Ảnh đơn Shopee Mall, Hasaki, Guardian… (có thể che SĐT/giá nhưng giữ rõ tên sản phẩm & nguồn chính hãng).
            </p>
            <select
              value={retailerSource}
              onChange={(e) => setRetailerSource(e.target.value)}
              className="rs-input mt-2 !py-1.5 text-xs"
            >
              {RETAILER_SOURCE_OPTIONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => invoiceFileRef.current?.click()}
              className="rs-btn-outline rs-btn-sm mt-2 w-full"
            >
              <Upload className="size-3.5" aria-hidden="true" />
              {invoiceUrl ? 'Đổi ảnh hóa đơn' : 'Tải ảnh hóa đơn Mall'}
            </button>
            <input
              ref={invoiceFileRef}
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={(e) => {
                void handleCompressDocUpload(
                  e.target.files?.[0],
                  (u) => setInvoiceUrl(u),
                  'ảnh hóa đơn Mall',
                  'invoice'
                );
                e.target.value = '';
              }}
            />
          </div>

          {/* Chứng từ 3: Mã lô Batch Code */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-extrabold text-slate-900">3. Ảnh cận cảnh Mã lô (Batch Code)</p>
              {batchCodeUrl && (
                <span className="rs-chip border-emerald-200 bg-emerald-50 !py-0 text-[10px] text-emerald-700">
                  <Check className="size-3" aria-hidden="true" /> Đã tải
                </span>
              )}
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
              Chụp rõ mã lô dập dưới đáy chai hoặc vỏ hộp để đối chiếu khi người mua nhận hàng.
            </p>
            <input
              value={batchCodeText}
              onChange={(e) => setBatchCodeText(e.target.value.toUpperCase())}
              placeholder="Nhập mã lô (vd: RL26B08A)"
              className="rs-input mt-2 !py-1.5 font-mono text-xs"
            />
            <button
              type="button"
              onClick={() => batchFileRef.current?.click()}
              className="rs-btn-outline rs-btn-sm mt-2 w-full"
            >
              <Upload className="size-3.5" aria-hidden="true" />
              {batchCodeUrl ? 'Đổi ảnh mã lô' : 'Tải ảnh Batch Code'}
            </button>
            <input
              ref={batchFileRef}
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={(e) => {
                void handleCompressDocUpload(
                  e.target.files?.[0],
                  (u) => setBatchCodeUrl(u),
                  'ảnh mã lô',
                  'batch'
                );
                e.target.value = '';
              }}
            />
          </div>
        </div>

        {/* Lý do pass & khu vực bàn giao */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_220px]">
          <label className="block text-xs font-bold text-slate-600">
            Lý do pass *
            <textarea
              rows={2}
              required
              value={passReason}
              onChange={(e) => setPassReason(e.target.value)}
              placeholder="Chia sẻ trung thực lý do bạn muốn pass lại..."
              className="rs-input mt-1.5 min-h-[72px] resize-y leading-relaxed"
            />
          </label>
          <label className="block text-xs font-bold text-slate-600">
            Khu vực bàn giao QR Handshake
            <select
              value={meetupArea}
              onChange={(e) => setMeetupArea(e.target.value)}
              className="rs-input mt-1.5"
            >
              {CAMPUS_AREA_OPTIONS.filter((a) => a !== 'Tất cả').map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </label>
        </div>

        {error && (
          <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
            {error}
          </p>
        )}

        {/* Thanh tổng kết & nút đăng bán */}
        <div className="flex flex-col gap-2.5 border-t border-slate-100 pt-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-4">
          <div className="flex items-center gap-2.5 text-xs">
            <span
              className={cn(
                'rs-chip',
                willGetVerifiedBadge
                  ? 'border-jade-200 bg-jade-50 text-jade-800'
                  : 'border-slate-200 bg-slate-50 text-slate-500'
              )}
            >
              <BadgeCheck className="size-3.5 shrink-0" aria-hidden="true" />
              {willGetVerifiedBadge
                ? 'Đủ 3 chứng từ → Tự động cấp Tích Xanh Xác Thực'
                : 'Thiếu hóa đơn/mã lô → Đăng không Tích Xanh'}
            </span>
          </div>

          <button
            type="submit"
            disabled={pending || !hygiene.valid || title.trim().length < 3 || inci.length === 0}
            className="rs-btn-primary h-12 w-full px-7 sm:w-auto"
          >
            {pending ? (
              <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <Check className="size-4" aria-hidden="true" />
            )}
            Đăng bán ngay · {formatVnd(price)}
          </button>
        </div>
      </section>
    </form>
  );
}
