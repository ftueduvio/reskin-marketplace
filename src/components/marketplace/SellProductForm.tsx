'use client';

import { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  BadgeCheck,
  Check,
  CheckCircle2,
  ExternalLink,
  Flame,
  ImagePlus,
  LoaderCircle,
  QrCode,
  Sparkles,
  Upload,
} from 'lucide-react';
import type { CategorySlug, ProductCategory, ProductUndertone, VolumeTier } from '@/types/database';
import type { BarcodeLookupResponse } from '@/types/skin-tech';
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
import { PAO_MONTH_CHOICES } from '@/lib/skin-profile-options';
import { cn, formatVnd } from '@/lib/utils';
import { BarcodeScannerModal } from '@/components/skin-tech/BarcodeScannerModal';
import { InciTagEditor } from '@/components/skin-tech/InciTagEditor';
import { PaoProgress } from '@/components/skin-tech/PaoProgress';
import { useReskinData } from '@/components/shared/ReskinDataContext';
import { VolumeProgress } from './VolumeProgress';

interface SellProductFormProps {
  readonly referenceDate: string;
}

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
  const { profile, prependOptimisticProduct, syncNow } = useReskinData();
  // Bước 1: Thông tin sản phẩm
  const [title, setTitle] = useState('');
  const [brand, setBrand] = useState('');
  const [categorySlug, setCategorySlug] = useState<CategorySlug>('serum');
  const [productCategory, setProductCategory] = useState<ProductCategory>('skincare_liquid');
  const [undertone, setUndertone] = useState<ProductUndertone>('None');
  const [inci, setInci] = useState<string[]>([]);
  const [paoMonths, setPaoMonths] = useState<number>(12);

  // Bước 2: Giá bán, dung tích và chứng từ xác thực
  const [price, setPrice] = useState<number>(160_000);
  const [originalPrice, setOriginalPrice] = useState<number>(350_000);
  const [totalCapacity, setTotalCapacity] = useState<number>(50);
  const [remainingCapacity, setRemainingCapacity] = useState<number>(45);
  const [isOpened, setIsOpened] = useState<boolean>(true);
  const [volumeTier, setVolumeTier] = useState<VolumeTier>('90-95%');
  const [openedAt, setOpenedAt] = useState<string>(() => defaultOpenedIso(referenceDate));
  const [expiryDate, setExpiryDate] = useState<string>(() => defaultExpiryIso(referenceDate));
  const [passReason, setPassReason] = useState<string>(
    'Đổi sang sản phẩm mới nên bán lại, bảo quản kỹ ở nơi khô ráo.'
  );
  const [meetupArea, setMeetupArea] = useState<string>('ĐH FTU');

  // Chứng từ 3 điểm
  const [coverPhotoUrl, setCoverPhotoUrl] = useState<string | null>(null);
  const [verificationPhotoUrl, setVerificationPhotoUrl] = useState<string | null>(null);
  const [invoiceUrl, setInvoiceUrl] = useState<string | null>(null);
  const [batchCodeUrl, setBatchCodeUrl] = useState<string | null>(null);
  const [batchCodeText, setBatchCodeText] = useState<string>('');
  const [retailerSource, setRetailerSource] = useState<string>('Shopee Mall');

  // Trạng thái quét mã QR / ảnh & gửi biểu mẫu
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [qrLinkUrl, setQrLinkUrl] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [scanNote, setScanNote] = useState<string | null>(null);
  const [scanTone, setScanTone] = useState<'info' | 'warning'>('info');
  const [demandCount, setDemandCount] = useState<number>(0);
  const [error, setError] = useState<string | null>(null);
  const [createdResult, setCreatedResult] = useState<{
    id: string;
    is_verified: boolean;
    message: string;
  } | null>(null);
  const [pending, startTransition] = useTransition();

  const packagingFileRef = useRef<HTMLInputElement>(null);
  const verifyFileRef = useRef<HTMLInputElement>(null);
  const invoiceFileRef = useRef<HTMLInputElement>(null);
  const batchFileRef = useRef<HTMLInputElement>(null);

  // Đếm nhu cầu người đang tìm sản phẩm tương tự (debounce 350ms)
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

  // Kiểm duyệt hạn sử dụng & vệ sinh theo thời gian thực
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

  const handleQrOrBarcodeDecoded = async (code: string) => {
    setQrModalOpen(false);
    setScanning(true);
    setError(null);
    setQrLinkUrl(null);
    setScanTone('info');
    setScanNote(`Đang tra cứu thông tin sản phẩm từ mã ${code}…`);

    try {
      const res = await fetch(`/api/barcode-lookup?code=${encodeURIComponent(code)}`, {
        method: 'GET',
        cache: 'no-store',
      });
      if (!res.ok) {
        setScanTone('warning');
        setScanNote(
          'Mã sản phẩm chưa có đầy đủ dữ liệu thành phần. Bạn có thể tải ảnh mặt sau bao bì hoặc nhập trực tiếp thông tin bên dưới.'
        );
        return;
      }

      const payload = (await res.json()) as BarcodeLookupResponse;
      if (payload.type === 'barcode_product') {
        const { product } = payload;
        if (product.product_name) setTitle(product.product_name);
        if (product.brand) setBrand(product.brand);
        if (product.inci_ingredients.length > 0) setInci([...product.inci_ingredients]);
        if (product.image_url) setCoverPhotoUrl(product.image_url);
        setScanTone('info');
        setScanNote(
          `Đã tự động điền thông tin cho ${product.brand ? `${product.brand} ` : ''}${product.product_name} từ mã ${payload.code}. Bạn có thể kiểm tra và chỉnh sửa lại bên dưới.`
        );
        return;
      }

      if (payload.type === 'qr_url') {
        setQrLinkUrl(payload.url);
        setScanTone('info');
        setScanNote(
          'Mã QR này dẫn tới trang xác thực chính hãng của sản phẩm. Bạn có thể mở liên kết để kiểm tra hoặc tải ảnh mặt sau bao bì để tự động điền bảng thành phần.'
        );
        return;
      }

      if (payload.partialName) setTitle(payload.partialName);
      if (payload.partialBrand) setBrand(payload.partialBrand);
      setScanTone('warning');
      setScanNote(
        payload.partialName
          ? `Đã nhận diện tên "${payload.partialName}" nhưng mã chưa có đủ bảng thành phần. Hãy tải ảnh mặt sau bao bì hoặc nhập thêm thành phần bên dưới.`
          : 'Mã quét chưa có dữ liệu bảng thành phần trên kho tra cứu. Bạn có thể tải ảnh mặt sau bao bì hoặc nhập trực tiếp bên dưới.'
      );
    } catch {
      setScanTone('warning');
      setScanNote(
        'Không thể tra cứu mã lúc này. Bạn có thể tải ảnh mặt sau bao bì hoặc nhập thông tin sản phẩm bên dưới.'
      );
    } finally {
      setScanning(false);
    }
  };

  const handleScanPackagingImage = async (file: File | undefined) => {
    if (!file) return;
    setScanning(true);
    setScanTone('info');
    setScanNote('Đang xử lý ảnh và trích xuất tên sản phẩm, thương hiệu và bảng thành phần…');
    setError(null);
    try {
      const compressed = await compressImageToWebp(file, {
        maxDimension: 1600,
        targetBytes: 1_200_000,
      });
      const previewUrl = URL.createObjectURL(compressed.blob);
      setCoverPhotoUrl(previewUrl);
      const base64 = await blobToBase64(compressed.blob);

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
        if (res.data.inci_ingredients.length > 0) {
          setScanTone('info');
          setScanNote('Đã tự động điền thông tin sản phẩm và bảng thành phần từ ảnh bao bì.');
        } else {
          setScanTone('warning');
          setScanNote(
            res.data.warning ??
              res.message ??
              'Đã lưu ảnh sản phẩm nhưng chưa đọc rõ chữ bảng thành phần. Vui lòng kiểm tra hoặc nhập bổ sung bên dưới.'
          );
        }
      } else {
        setScanTone('warning');
        setScanNote(`Đã lưu ảnh sản phẩm (${formatFileSize(compressed.sizeBytes)}). ${res.error}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không xử lý được ảnh bao bì.');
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

      setScanTone('info');
      setScanNote(`Đã tải thành công ${label} (${formatFileSize(compressed.sizeBytes)}).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : `Không đọc được ${label}.`);
    }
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
          willGetVerifiedBadge ? '3 mức an toàn' : 'Ví bảo chứng ReSkin',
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

      // Cập nhật lạc quan vào kho RAM toàn cục để sản phẩm mới hiện ngay ở đầu trang / (0ms)
      prependOptimisticProduct({
        id: res.data.id,
        seller_id: profile.id,
        title,
        brand,
        category_slug: categorySlug,
        product_category: productCategory,
        undertone: productCategory === 'skincare_liquid' ? 'None' : undertone,
        inci_ingredients: [...inci],
        key_highlights: [
          VOLUME_TIER_LABELS[volumeTier],
          res.data.is_verified ? '3 mức an toàn' : 'Ví bảo chứng ReSkin',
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
        is_verified: res.data.is_verified,
        status: 'available',
        created_at: new Date().toISOString(),
        seller: {
          id: profile.id,
          full_name: profile.full_name,
          avatar_url: profile.avatar_url,
          campus_area: profile.campus_area,
          trust_score: profile.trust_score,
          completed_orders_count: profile.completed_orders_count,
          total_orders_count: profile.total_orders_count,
          completion_rate: 100,
          avg_packing_minutes: profile.avg_packing_minutes,
          is_banned: profile.is_banned,
          review_tags: [],
          review_count: 0,
          created_at: profile.created_at,
        },
      });
      syncNow();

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
            Đã cấp chứng nhận 3 mức an toàn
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
    <>
      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Thông báo nhu cầu người đang tìm sản phẩm tương tự */}
        {demandCount > 0 && (
          <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-amber-200 bg-gradient-to-r from-amber-50 to-orange-50 px-5 py-3.5">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-white">
              <Flame className="size-5" aria-hidden="true" />
            </span>
            <p className="text-sm font-semibold text-amber-950">
              Hiện có{' '}
              <span className="font-extrabold tabular-nums text-rose-700">{demandCount} người</span>{' '}
              đang tìm sản phẩm tương tự trên ReSkin — đăng ngay để hệ thống tự gửi thông báo cho họ!
            </p>
          </div>
        )}

        {/* ================= BƯỚC 1: THÔNG TIN SẢN PHẨM ================= */}
        <section className="rs-card-pad space-y-5">
          <div className="space-y-3 border-b border-slate-100 pb-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-extrabold text-slate-900">
                Bước 1 · Thông tin sản phẩm
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={scanning}
                  onClick={() => setQrModalOpen(true)}
                  className="rs-btn-accent rs-btn-sm"
                >
                  {scanning ? (
                    <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <QrCode className="size-4" aria-hidden="true" />
                  )}
                  Quét mã QR sản phẩm
                </button>
                <button
                  type="button"
                  disabled={scanning}
                  onClick={() => packagingFileRef.current?.click()}
                  className="rs-btn-outline rs-btn-sm"
                >
                  <ImagePlus className="size-4" aria-hidden="true" />
                  Tải ảnh bao bì
                </button>
                <input
                  ref={packagingFileRef}
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  onChange={(e) => {
                    void handleScanPackagingImage(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
              </div>
            </div>
            <p className="text-xs leading-relaxed text-slate-500">
              Quét hoặc tải ảnh mã QR in trên bao bì để tự động điền tên sản phẩm, thương hiệu và bảng thành phần.
            </p>
          </div>

          {scanNote && (
            <div
              role="status"
              className={cn(
                'space-y-2 rounded-xl px-3.5 py-2.5 text-xs font-medium',
                scanTone === 'warning'
                  ? 'border border-amber-200 bg-amber-50 text-amber-900'
                  : 'bg-jade-50 text-jade-800'
              )}
            >
              <p className="flex items-start gap-2">
                <Sparkles className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                <span>{scanNote}</span>
              </p>
              {qrLinkUrl && (
                <a
                  href={qrLinkUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-bold text-forest-900 underline underline-offset-2"
                >
                  Mở liên kết xác thực của hãng
                  <ExternalLink className="size-3" aria-hidden="true" />
                </a>
              )}
            </div>
          )}

          {/* Các ô thông tin sản phẩm */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <label className="block text-xs font-bold text-slate-600 sm:col-span-2">
              Tên sản phẩm *
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Nhập tên sản phẩm"
                className="rs-input mt-1.5"
              />
            </label>
            <label className="block text-xs font-bold text-slate-600">
              Thương hiệu *
              <input
                required
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="Nhập tên thương hiệu"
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
                Dạng son
                <select
                  value={productCategory}
                  onChange={(e) => setProductCategory(e.target.value as ProductCategory)}
                  className="rs-input mt-1.5"
                >
                  <option value="bullet_lipstick">Son thỏi</option>
                  <option value="liquid_lip_cushion">Son kem và son tint</option>
                </select>
              </label>
            )}

            {productCategory !== 'skincare_liquid' && (
              <label className="block text-xs font-bold text-slate-600">
                Sắc độ màu
                <select
                  value={undertone}
                  onChange={(e) => setUndertone(e.target.value as ProductUndertone)}
                  className="rs-input mt-1.5"
                >
                  <option value="Cool">Sắc độ lạnh</option>
                  <option value="Warm">Sắc độ ấm</option>
                  <option value="Neutral">Sắc độ trung tính</option>
                </select>
              </label>
            )}

            <label className="block text-xs font-bold text-slate-600">
              Hạn sử dụng sau mở nắp
              <select
                value={paoMonths}
                onChange={(e) => setPaoMonths(Number(e.target.value))}
                className="rs-input mt-1.5 tabular-nums"
              >
                {PAO_MONTH_CHOICES.map((m) => (
                  <option key={m} value={m}>
                    {m} tháng
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div>
            <p className="mb-1.5 text-xs font-bold text-slate-600">Bảng thành phần *</p>
            <InciTagEditor value={inci} onChange={setInci} />
          </div>
        </section>

        {/* ================= BƯỚC 2: GIÁ BÁN & CHỨNG TỪ XÁC THỰC ================= */}
        <section className="rs-card-pad space-y-5">
          <div className="border-b border-slate-100 pb-4">
            <h2 className="text-lg font-extrabold text-slate-900">
              Bước 2 · Giá bán &amp; Chứng từ xác thực
            </h2>
          </div>

          {/* Giá & Dung tích */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <label className="block text-xs font-bold text-slate-600">
              Giá bán lại *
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
              Giá gốc lúc mua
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
              Tổng dung tích *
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
              Dung tích còn lại ước tính *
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

          {/* Trạng thái mở nắp & Hạn sử dụng */}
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
                  Chưa mở nắp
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
              Mức dung tích còn lại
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
              Hạn sử dụng trên vỏ *
              <input
                type="date"
                required
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                className="rs-input mt-1.5 tabular-nums"
              />
            </label>
          </div>

          {/* 2 thanh tiến trình trực quan: Dung tích còn lại + Hạn sử dụng sau mở nắp */}
          <div className="space-y-3">
            <VolumeProgress
              remainingVolume={remainingCapacity}
              totalVolume={totalCapacity}
              framed
            />
            <PaoProgress status={livePao} framed />
            {!hygiene.valid && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800"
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

          {/* 3 khung chứng từ xác thực */}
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

            {/* Chứng từ 2: Hóa đơn chính hãng */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-extrabold text-slate-900">2. Ảnh hóa đơn mua hàng chính hãng</p>
                {invoiceUrl && (
                  <span className="rs-chip border-emerald-200 bg-emerald-50 !py-0 text-[10px] text-emerald-700">
                    <Check className="size-3" aria-hidden="true" /> Đã tải
                  </span>
                )}
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                Tải ảnh hóa đơn mua hàng chính hãng từ Shopee Mall, Hasaki, Guardian hoặc Watsons.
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
                {invoiceUrl ? 'Đổi ảnh hóa đơn' : 'Tải ảnh hóa đơn'}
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
                    'ảnh hóa đơn chính hãng',
                    'invoice'
                  );
                  e.target.value = '';
                }}
              />
            </div>

            {/* Chứng từ 3: Mã lô sản xuất */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-extrabold text-slate-900">3. Ảnh cận cảnh Mã lô sản xuất</p>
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
                placeholder="Nhập mã lô sản xuất"
                className="rs-input mt-2 !py-1.5 font-mono text-xs"
              />
              <button
                type="button"
                onClick={() => batchFileRef.current?.click()}
                className="rs-btn-outline rs-btn-sm mt-2 w-full"
              >
                <Upload className="size-3.5" aria-hidden="true" />
                {batchCodeUrl ? 'Đổi ảnh mã lô' : 'Tải ảnh mã lô sản xuất'}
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
                    'ảnh mã lô sản xuất',
                    'batch'
                  );
                  e.target.value = '';
                }}
              />
            </div>
          </div>

          {/* Lý do bán lại & khu vực bàn giao */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_240px]">
            <label className="block text-xs font-bold text-slate-600">
              Lý do bán lại *
              <textarea
                rows={2}
                required
                value={passReason}
                onChange={(e) => setPassReason(e.target.value)}
                placeholder="Chia sẻ trung thực lý do bạn muốn bán lại sản phẩm..."
                className="rs-input mt-1.5 min-h-[72px] resize-y leading-relaxed"
              />
            </label>
            <label className="block text-xs font-bold text-slate-600">
              Khu vực nhận hàng trực tiếp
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
                  ? 'Đủ 3 chứng từ → Tự động cấp 3 mức an toàn'
                  : 'Thiếu hóa đơn hoặc mã lô → Đăng chưa có 3 mức an toàn'}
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

      {/* Modal quét mã QR / mã vạch sản phẩm bằng camera hoặc tải ảnh */}
      <BarcodeScannerModal
        open={qrModalOpen}
        onClose={() => setQrModalOpen(false)}
        onDecoded={(code) => void handleQrOrBarcodeDecoded(code)}
      />
    </>
  );
}
