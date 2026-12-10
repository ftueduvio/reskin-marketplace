import type { Metadata } from 'next';
import { SkinQuizPageClient } from '@/components/pages/InstantPages';

export const metadata: Metadata = { title: 'Khảo sát cơ địa da 45 giây' };

export default function SkinQuizPage() {
  return <SkinQuizPageClient />;
}
