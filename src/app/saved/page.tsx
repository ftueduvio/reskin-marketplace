import type { Metadata } from 'next';
import { PageHeader } from '@/components/shared/PageHeader';
import { SavedAndWatchlistView } from '@/components/marketplace/SavedAndWatchlistView';
import { getCabinetData } from '@/lib/data/cabinet';
import {
  getMarketplaceProducts,
  getSavedProductIds,
  getUserWatchlists,
} from '@/lib/data/marketplace';
import { scoreProductsForUser } from '@/lib/domain/compatibility';

export const metadata: Metadata = { title: 'Đã lưu & Watchlist' };

interface SavedPageProps {
  readonly searchParams: Promise<{ tab?: string | string[] }>;
}

export default async function SavedPage({ searchParams }: SavedPageProps) {
  const [{ tab }, { products }, cabinet] = await Promise.all([
    searchParams,
    getMarketplaceProducts({ includeSold: true }),
    getCabinetData(),
  ]);

  const [savedIds, { watchlists }] = await Promise.all([
    getSavedProductIds(cabinet.userId),
    getUserWatchlists(cabinet.userId),
  ]);

  const savedSet = new Set(savedIds);
  const savedProducts = products.filter((p) => savedSet.has(p.id));
  const scoredSaved = scoreProductsForUser(savedProducts, cabinet.skinId, cabinet.blacklist);

  const tabParam = Array.isArray(tab) ? tab[0] : tab;
  const defaultTab = tabParam === 'watchlist' ? 'watchlist' : 'saved';

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Đã lưu & Săn hàng"
        title="Sản phẩm đã lưu & Watchlist tự động"
        description="Theo dõi các món mỹ phẩm bạn đã thả tim kèm điểm hợp da, và đặt Watchlist để ReSkin tự động báo khi có người đăng khớp giá & dung tích."
      />

      <SavedAndWatchlistView
        initialSavedItems={scoredSaved}
        initialWatchlists={watchlists}
        defaultTab={defaultTab}
      />
    </div>
  );
}
