'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { LoaderCircle } from 'lucide-react';
import { getQuizFlowState } from '@/lib/skin-quiz-storage';

interface HomeQuizGateProps {
  readonly children: React.ReactNode;
}

/**
 * Điều phối lần truy cập đầu tiên vào trang chủ (/):
 * - Nếu `sessionStorage.reskin_quiz_flow_state` chưa có giá trị (chưa làm & chưa bỏ qua)
 *   -> tự động chuyển hướng sang trang khảo sát riêng biệt `/skin-quiz`.
 * - Nếu đã `skipped` hoặc `completed` -> hiển thị đầy đủ giao diện trang chủ.
 */
export function HomeQuizGate({ children }: HomeQuizGateProps) {
  const router = useRouter();
  const [allowed, setAllowed] = useState(false);

  useEffect(() => {
    const state = getQuizFlowState();
    if (state === null) {
      router.replace('/skin-quiz');
      return;
    }
    setAllowed(true);
  }, [router]);

  if (!allowed) {
    return (
      <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-canvas text-center">
        <LoaderCircle className="size-6 animate-spin text-jade-700" aria-hidden="true" />
        <p className="text-sm font-semibold text-slate-500">
          Đang mở trang khảo sát cơ địa da…
        </p>
      </div>
    );
  }

  return <>{children}</>;
}
