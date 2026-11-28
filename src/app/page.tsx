import { PageHeader } from '@/components/shared/PageHeader';
import { HomeQuizGate } from '@/components/skin/HomeQuizGate';
import {
  ExploreMarketplace,
  type ScoredMarketplaceItem,
} from '@/components/marketplace/ExploreMarketplace';
import { getCabinetData } from '@/lib/data/cabinet';
import { getMarketplaceProducts, getSavedProductIds } from '@/lib/data/marketplace';
import { getViewer } from '@/lib/data/viewer';
import { scoreProductsForUser } from '@/lib/domain/compatibility';
import { getSimulatedReferenceDateIso } from '@/lib/simulation-state';

interface HomePageProps {
  readonly searchParams: Promise<{ q?: string | string[] }>;
}

export default async function HomePage({ searchParams }: HomePageProps) {
  const [{ q }, { products }, cabinet, viewer, referenceDate] = await Promise.all([
    searchParams,
    getMarketplaceProducts(),
    getCabinetData(),
    getViewer(),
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
    <HomeQuizGate
      isServerAuthenticated={viewer.isAuthenticated}
      hasSkinId={cabinet.skinId !== null}
    >
      <div className="animate-fade-up">
        <PageHeader
          eyebrow="Khám phá · Skin-Tech Marketplace"
          title={query ? `Kết quả cho “${query}”` : 'Khám phá mỹ phẩm hợp da'}
        />

        <ExploreMarketplace
          initialItems={scoredItems}
          initialSavedIds={savedIds}
          initialQuery={query}
          digitalSkinId={cabinet.skinId}
          cabinetItems={cabinet.items}
          referenceDate={referenceDate}
        />
      </div>
    </HomeQuizGate>
  );
}
