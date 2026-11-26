import { PageHeader } from '@/components/shared/PageHeader';
import {
  ExploreMarketplace,
  type ScoredMarketplaceItem,
} from '@/components/marketplace/ExploreMarketplace';
import { getCabinetData } from '@/lib/data/cabinet';
import { getMarketplaceProducts, getSavedProductIds } from '@/lib/data/marketplace';
import { scoreProductsForUser } from '@/lib/domain/compatibility';
import { getSimulatedReferenceDateIso } from '@/lib/simulation-state';

interface HomePageProps {
  readonly searchParams: Promise<{ q?: string | string[] }>;
}

export default async function HomePage({ searchParams }: HomePageProps) {
  const [{ q }, { products }, cabinet, referenceDate] = await Promise.all([
    searchParams,
    getMarketplaceProducts(),
    getCabinetData(),
    getSimulatedReferenceDateIso(),
  ]);

  const savedIds = await getSavedProductIds(cabinet.userId);
  const query = (Array.isArray(q) ? q[0] : q)?.trim() ?? '';

  // Chấm điểm toàn bộ danh sách 1 lần duy nhất trong bộ nhớ (0ms latency, không N+1 query)
  const scoredItems: ScoredMarketplaceItem[] = scoreProductsForUser(
    products,
    cabinet.skinId,
    cabinet.blacklist
  );

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Khám phá · Skin-Tech Marketplace"
        title={query ? `Kết quả cho “${query}”` : 'Khám phá mỹ phẩm hợp da'}
        description="Mỹ phẩm pass chính hãng tại ĐH FTU — chấm điểm tương thích theo Digital Skin ID, kiểm chứng 3 điểm và bảo chứng Escrow 2 chiều."
      />

      <ExploreMarketplace
        initialItems={scoredItems}
        initialSavedIds={savedIds}
        initialQuery={query}
        digitalSkinId={cabinet.skinId}
        referenceDate={referenceDate}
      />
    </div>
  );
}
