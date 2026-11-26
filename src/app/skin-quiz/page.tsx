import type { Metadata } from 'next';
import { PageHeader } from '@/components/shared/PageHeader';
import { SkinReactivityQuiz } from '@/components/skin-tech/SkinReactivityQuiz';
import { getViewer } from '@/lib/data/viewer';

export const metadata: Metadata = { title: 'Khảo sát cơ địa da 45 giây' };

export default async function SkinQuizPage() {
  const viewer = await getViewer();

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Skin Reactivity Quiz"
        title="Khảo sát cơ địa da 45 giây"
        description="4 câu hỏi nhanh để tạo Hồ sơ Da Kỹ thuật số — nền tảng chấm điểm hợp da cho mọi sản phẩm trên sàn."
      />
      <SkinReactivityQuiz hasExistingProfile={viewer.profile.digital_skin_id !== null} />
    </div>
  );
}
