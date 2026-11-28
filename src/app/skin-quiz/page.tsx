import type { Metadata } from 'next';
import { SkinReactivityQuiz } from '@/components/skin-tech/SkinReactivityQuiz';
import { getViewer } from '@/lib/data/viewer';

export const metadata: Metadata = { title: 'Khảo sát cơ địa da 45 giây' };

export default async function SkinQuizPage() {
  const viewer = await getViewer();

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-canvas px-4 py-8 sm:py-12">
      {/* Logo ReSkin tối giản căn giữa phía trên */}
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
          Cá nhân hóa điểm hợp da và lọc kích ứng theo Digital Skin ID của riêng bạn
        </p>
      </header>

      {/* Thẻ khảo sát 4 bước căn giữa màn hình */}
      <SkinReactivityQuiz hasExistingProfile={viewer.profile.digital_skin_id !== null} />
    </div>
  );
}
