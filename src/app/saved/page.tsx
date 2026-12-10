import type { Metadata } from 'next';
import { PageHeader } from '@/components/shared/PageHeader';
import { SavedAndWatchlistView } from '@/components/marketplace/SavedAndWatchlistView';
import { getCabinetData } from '@/lib/data/cabinet';
import { getActiveDemoUser } from '@/lib/demo-session';
import {
  getMarketplaceProducts,
  getSavedProductIds,
  getUserWatchlists,
} from '@/lib/data/marketplace';
import { scoreProductsForUser } from '@/lib/domain/compatibility';

export const metadata: Metadata = { title: 'Danh sách yêu thích & Săn hàng' };

interface SavedPageProps {
  readonly searchParams: Promise<{ tab?: string | string[] }>;
}

export default async function SavedPage({ searchParams }: SavedPageProps) {
  const activeUser = await getActiveDemoUser();
  const [{ tab }, { products }, cabinet, savedIds, { watchlists }] = await Promise.all([
    searchParams,
    getMarketplaceProducts({ includeSold: true }),
    getCabinetData(),
    getSavedProductIds(activeUser.id),
    getUserWatchlists(activeUser.id),
  ]);

  const savedSet = new Set(savedIds);
  const savedProducts = products.filter((p) => savedSet.has(p.id));
  const scoredSaved = scoreProductsForUser(savedProducts, cabinet.skinId, cabinet.blacklist);

  const tabParam = Array.isArray(tab) ? tab[0] : tab;
  const defaultTab = tabParam === 'watchlist' ? 'watchlist' : 'saved';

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
