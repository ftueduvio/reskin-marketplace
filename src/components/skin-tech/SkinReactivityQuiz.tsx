'use client';

import { useRouter } from 'next/navigation';
import { InlineSkinQuiz } from '@/components/skin/InlineSkinQuiz';
import { markQuizSkipped } from '@/lib/skin-quiz-storage';

interface SkinReactivityQuizProps {
  readonly hasExistingProfile: boolean;
}

/**
 * Trang khảo sát cơ địa da 45s độc lập (/skin-quiz):
 * - Bấm "Bỏ qua": lưu trạng thái `skipped` vào sessionStorage và chuyển sang trang chủ (/).
 * - Hoàn thành 4 bước & bấm lưu: lưu Digital Skin ID, lưu trạng thái `completed` và chuyển sang trang chủ (/).
 */
export function SkinReactivityQuiz({ hasExistingProfile }: SkinReactivityQuizProps) {
  const router = useRouter();

  const handleSkip = () => {
    markQuizSkipped();
    router.push('/');
  };

  const handleComplete = () => {
    router.push('/');
    router.refresh();
  };

  return (
    <InlineSkinQuiz
      hasExistingProfile={hasExistingProfile}
      onSkip={handleSkip}
      onComplete={handleComplete}
    />
  );
}
