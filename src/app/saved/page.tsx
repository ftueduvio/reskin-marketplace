import type { Metadata } from 'next';
import { SavedPageClient } from '@/components/pages/InstantPages';

export const metadata: Metadata = { title: 'Danh sách yêu thích & Săn hàng' };

interface SavedPageProps {
  readonly searchParams: Promise<{ tab?: string | string[] }>;
}

export default async function SavedPage({ searchParams }: SavedPageProps) {
  const { tab } = await searchParams;
  const tabParam = Array.isArray(tab) ? tab[0] : tab;
  const defaultTab = tabParam === 'watchlist' ? 'watchlist' : 'saved';

  return <SavedPageClient defaultTab={defaultTab} />;
}
