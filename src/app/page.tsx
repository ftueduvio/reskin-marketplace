import { HomePageClient } from '@/components/pages/InstantPages';

interface HomePageProps {
  readonly searchParams: Promise<{ q?: string | string[] }>;
}

export default async function HomePage({ searchParams }: HomePageProps) {
  const { q } = await searchParams;
  const query = (Array.isArray(q) ? q[0] : q)?.trim() ?? '';

  return <HomePageClient initialQuery={query} />;
}
