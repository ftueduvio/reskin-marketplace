'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { EscrowCheckoutView } from '@/components/escrow/EscrowCheckoutView';
import { OrdersWorkbench, type FilterTab } from '@/components/escrow/OrdersWorkbench';
import { CompareTableView } from '@/components/marketplace/CompareTableView';
import {
  ExploreMarketplace,
  type ScoredMarketplaceItem,
} from '@/components/marketplace/ExploreMarketplace';
import { ProductDetailView } from '@/components/marketplace/ProductDetailView';
import { SavedAndWatchlistView } from '@/components/marketplace/SavedAndWatchlistView';
import { SellProductForm } from '@/components/marketplace/SellProductForm';
import { PageHeader } from '@/components/shared/PageHeader';
import { useReskinData } from '@/components/shared/ReskinDataContext';
import { HomeQuizGate } from '@/components/skin/HomeQuizGate';
import {
  BatchAuditWorkbench,
  type ExistingAuditItem,
} from '@/components/skin-tech/BatchAuditWorkbench';
import { CosmeticCabinetView } from '@/components/skin-tech/CosmeticCabinetView';
import { SkinReactivityQuiz } from '@/components/skin-tech/SkinReactivityQuiz';
import { evaluateCompatibility, scoreProductsForUser } from '@/lib/domain/compatibility';
import { detectRoutineConflicts } from '@/lib/domain/conflict';
import { calculatePaoStatus } from '@/lib/domain/pao';
import type { OfferDiscountPercent } from '@/types/database';

/* =====================================================================================
   1. TRANG CHỦ KHÁM PHÁ (/) — 0ms từ RAM / localStorage
   ===================================================================================== */
export function HomePageClient({ initialQuery }: { readonly initialQuery: string }) {
  const {
    authUser,
    availableProducts,
    profile,
    blacklist,
    cabinetItems,
    savedProductIds,
    referenceDate,
  } = useReskinData();

  const scoredItems: ScoredMarketplaceItem[] = useMemo(
    () => scoreProductsForUser(availableProducts, profile.digital_skin_id, blacklist),
    [availableProducts, profile.digital_skin_id, blacklist]
  );

  return (
    <HomeQuizGate
      isServerAuthenticated={authUser !== null}
      hasSkinId={profile.digital_skin_id !== null}
    >
      <div className="animate-fade-up">
        <PageHeader
          eyebrow="Khám phá"
          title={initialQuery ? `Kết quả cho “${initialQuery}”` : 'Khám phá mỹ phẩm hợp da'}
        />

        <ExploreMarketplace
          initialItems={scoredItems}
          initialSavedIds={savedProductIds}
          initialQuery={initialQuery}
          digitalSkinId={profile.digital_skin_id}
          cabinetItems={cabinetItems}
          referenceDate={referenceDate}
        />
      </div>
    </HomeQuizGate>
  );
}

/* =====================================================================================
   2. TỦ ĐỒ SẢN PHẨM CỦA BẠN (/cabinet) — 0ms
   ===================================================================================== */
export function CabinetPageClient() {
  const { cabinetItems, blacklist, profile, referenceDate, mode } = useReskinData();

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Tủ đồ sản phẩm của bạn"
        title="Tủ đồ sản phẩm của bạn"
        description="Theo dõi hạn mở nắp, phản ứng của da và danh sách thành phần cần tránh để ReSkin chấm điểm độ hợp da chính xác."
      />
      <CosmeticCabinetView
        items={cabinetItems}
        blacklist={blacklist}
        skinId={profile.digital_skin_id}
        userName={profile.full_name}
        referenceDate={referenceDate}
        mode={mode}
      />
    </div>
  );
}

/* =====================================================================================
   3. RÀ SOÁT SẢN PHẨM ĐANG DÙNG (/cabinet/audit) — 0ms
   ===================================================================================== */
export function CabinetAuditPageClient() {
  const { cabinetItems, mode } = useReskinData();

  const existingItems: ExistingAuditItem[] = useMemo(
    () =>
      cabinetItems.map((item) => ({
        product_name: item.product_name,
        brand: item.brand,
        inci_ingredients: item.inci_ingredients,
        reaction_status: item.reaction_status,
      })),
    [cabinetItems]
  );

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Rà soát tủ đồ"
        title="Rà soát sản phẩm đang dùng"
        description="Quét vỏ hộp hoặc mã vạch, gắn nhãn Hợp da hay Kích ứng để hệ thống đối chiếu và tìm ra thành phần gây kích ứng cần tránh."
        actions={
          <Link href="/cabinet" prefetch={true} className="rs-btn-outline">
            <ArrowLeft className="size-4" aria-hidden="true" />
            Về Tủ đồ sản phẩm của bạn
          </Link>
        }
      />
      <BatchAuditWorkbench existingItems={existingItems} mode={mode} />
    </div>
  );
}

/* =====================================================================================
   4. ĐÃ LƯU & SĂN HÀNG (/saved) — 0ms
   ===================================================================================== */
export function SavedPageClient({ defaultTab }: { readonly defaultTab: 'saved' | 'watchlist' }) {
  const { products, savedProductIds, watchlists, profile, blacklist } = useReskinData();

  const scoredSaved = useMemo(() => {
    const savedSet = new Set(savedProductIds);
    const savedProducts = products.filter((p) => savedSet.has(p.id));
    return scoreProductsForUser(savedProducts, profile.digital_skin_id, blacklist);
  }, [products, savedProductIds, profile.digital_skin_id, blacklist]);

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Danh sách yêu thích"
        title="Sản phẩm đã lưu & Thông báo săn hàng"
        description="Theo dõi các món mỹ phẩm bạn yêu thích kèm điểm độ hợp da và đặt thông báo tự động khi có người đăng khớp giá và dung tích."
      />
      <SavedAndWatchlistView
        initialSavedItems={scoredSaved}
        initialWatchlists={watchlists}
        defaultTab={defaultTab}
      />
    </div>
  );
}

/* =====================================================================================
   5. GIAO DỊCH & VÍ BẢO CHỨNG (/orders) — 0ms
   ===================================================================================== */
export function OrdersPageClient(props: {
  readonly initialOrderId: string | null;
  readonly initialProductId: string | null;
  readonly initialTab: FilterTab;
  readonly initialOpenWallet: boolean;
  readonly initialDiscount: OfferDiscountPercent | null;
}) {
  const { ordersData } = useReskinData();

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Giao dịch bảo chứng"
        title="Đơn hàng & Ví bảo chứng"
        description="Theo dõi tiến trình đơn hàng, nhận hàng trực tiếp, thời gian kiểm tra hàng 24 giờ và Ví bảo chứng."
      />
      <OrdersWorkbench
        data={ordersData}
        initialOrderId={props.initialOrderId}
        initialProductId={props.initialProductId}
        initialTab={props.initialTab}
        initialOpenWallet={props.initialOpenWallet}
        initialDiscount={props.initialDiscount}
      />
    </div>
  );
}

/* =====================================================================================
   6. ĐĂNG BÁN (/sell) — 0ms
   ===================================================================================== */
export function SellPageClient() {
  const { referenceDate } = useReskinData();

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Đăng bán"
        title="Đăng bán mỹ phẩm"
        description="Điền thông tin sản phẩm và tải ảnh xác thực để đăng bán an toàn trên ReSkin."
      />
      <SellProductForm referenceDate={referenceDate} />
    </div>
  );
}

/* =====================================================================================
   7. CHI TIẾT SẢN PHẨM (/products/[id]) — 0ms
   ===================================================================================== */
export function ProductDetailPageClient({ productId }: { readonly productId: string }) {
  const { products, profile, blacklist, cabinetItems, savedProductIds, referenceDate } =
    useReskinData();

  const product = useMemo(
    () => products.find((p) => p.id === productId) ?? null,
    [products, productId]
  );

  if (!product) {
    return (
      <div className="rs-card-pad mx-auto max-w-xl py-14 text-center">
        <p className="text-base font-extrabold text-slate-900">Không tìm thấy sản phẩm</p>
        <p className="mt-1.5 text-sm text-slate-500">
          Sản phẩm này có thể đã được bán hoặc không còn mở trên sàn.
        </p>
        <Link href="/" prefetch={true} className="rs-btn-primary mt-5 inline-flex">
          <ArrowLeft className="size-4" aria-hidden="true" />
          Quay lại Khám phá
        </Link>
      </div>
    );
  }

  const compatibility = evaluateCompatibility(product, profile.digital_skin_id, blacklist);
  const conflicts = detectRoutineConflicts(product, cabinetItems);
  const pao = calculatePaoStatus(
    product.is_opened ? product.opened_at : null,
    product.pao_months,
    product.expiry_date,
    referenceDate
  );

  return (
    <div className="animate-fade-up space-y-5">
      <div className="flex items-center justify-between gap-3">
        <Link href="/" prefetch={true} className="rs-btn-outline rs-btn-sm">
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          Quay lại Khám phá
        </Link>
        <p className="text-xs text-slate-400">
          Khám phá / <span className="font-semibold text-slate-600">{product.brand}</span>
        </p>
      </div>

      <ProductDetailView
        product={product}
        compatibility={compatibility}
        conflicts={conflicts}
        pao={pao}
        initialSaved={savedProductIds.includes(product.id)}
      />
    </div>
  );
}

/* =====================================================================================
   8. THANH TOÁN BẢO CHỨNG (/checkout/[id]) — 0ms
   ===================================================================================== */
export function CheckoutPageClient({ productId }: { readonly productId: string }) {
  const { products, profile, vouchers, referenceDate } = useReskinData();

  const product = useMemo(
    () => products.find((p) => p.id === productId) ?? null,
    [products, productId]
  );

  if (!product) {
    return (
      <div className="rs-card-pad mx-auto max-w-xl py-14 text-center">
        <p className="text-base font-extrabold text-slate-900">Không tìm thấy sản phẩm để thanh toán</p>
        <Link href="/" prefetch={true} className="rs-btn-primary mt-5 inline-flex">
          <ArrowLeft className="size-4" aria-hidden="true" />
          Quay lại Khám phá
        </Link>
      </div>
    );
  }

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Thanh toán bảo chứng"
        title="Xác nhận đặt hàng"
        description="Chọn nhận hàng trực tiếp miễn phí vận chuyển tại khu vực hoặc giao hàng liên kết 16.000đ có 24 giờ kiểm tra hàng."
        actions={
          <Link href={`/products/${product.id}`} prefetch={true} className="rs-btn-outline">
            <ArrowLeft className="size-4" aria-hidden="true" />
            Quay lại sản phẩm
          </Link>
        }
      />

      <EscrowCheckoutView
        product={product}
        buyerId={profile.id}
        initialWalletBalance={profile.wallet_balance}
        initialEscrowHeld={profile.escrow_held_balance}
        voucherBannedUntil={profile.voucher_banned_until}
        vouchers={vouchers}
        referenceDate={referenceDate}
      />
    </div>
  );
}

/* =====================================================================================
   9. SO SÁNH SẢN PHẨM (/compare) — 0ms
   ===================================================================================== */
export function ComparePageClient() {
  const { products, profile, blacklist, cabinetItems, referenceDate } = useReskinData();

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Khám phá / So sánh sản phẩm"
        title="So sánh sản phẩm"
        description="Đối chiếu 2–3 sản phẩm theo cột: độ hợp da, cảnh báo xung đột hoạt chất, dung tích thực tế, hạn mở nắp và chứng từ 3 mức an toàn."
        actions={
          <Link href="/" prefetch={true} className="rs-btn-outline">
            <ArrowLeft className="size-4" aria-hidden="true" />
            Quay lại Khám phá
          </Link>
        }
      />

      <CompareTableView
        allProducts={products}
        digitalSkinId={profile.digital_skin_id}
        blacklist={blacklist}
        cabinetItems={cabinetItems}
        referenceDate={referenceDate}
      />
    </div>
  );
}

/* =====================================================================================
   10. KHẢO SÁT CƠ ĐỊA DA (/skin-quiz) — 0ms
   ===================================================================================== */
export function SkinQuizPageClient() {
  const { profile } = useReskinData();

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-canvas px-4 py-8 sm:py-12">
      <header className="mb-6 flex flex-col items-center text-center sm:mb-8">
        <div className="inline-flex items-center gap-2.5" aria-label="ReSkin">
          <span className="flex size-10 items-center justify-center rounded-xl bg-forest-900 shadow-sm ring-1 ring-forest-950/10">
            <svg viewBox="0 0 24 24" className="size-5" fill="none" aria-hidden="true">
              <path
                d="M12 2.5c3.6 4.1 6 7.2 6 10.4A6 6 0 0 1 12 19a6 6 0 0 1-6-6.1c0-3.2 2.4-6.3 6-10.4Z"
                fill="#8cc8a9"
              />
              <path
                d="M12 7.5v11M12 12.5l3-2.2M12 15.2l-2.6-1.9"
                stroke="#1b4332"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
              <circle cx="18.6" cy="5.4" r="1.6" fill="#2dd4bf" />
            </svg>
          </span>
          <span className="text-2xl font-extrabold tracking-tight text-forest-900">
            Re<span className="text-jade-700">Skin</span>
          </span>
        </div>
        <p className="mt-2 text-xs font-medium text-slate-500">
          Cá nhân hóa độ hợp da và lọc kích ứng theo Hồ sơ cơ địa da của riêng bạn
        </p>
      </header>

      <SkinReactivityQuiz hasExistingProfile={profile.digital_skin_id !== null} />
    </div>
  );
}
