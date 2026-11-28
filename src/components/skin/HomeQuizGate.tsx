'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { LoaderCircle } from 'lucide-react';
import { syncLocalAuthSessionAction } from '@/actions/auth';
import { getActiveLocalUser } from '@/lib/auth-storage';
import { getQuizFlowState, markQuizCompleted } from '@/lib/skin-quiz-storage';

interface HomeQuizGateProps {
  readonly isServerAuthenticated: boolean;
  readonly hasSkinId: boolean;
  readonly children: React.ReactNode;
}

/**
 * Điều phối phiên truy cập tại trang chủ (/):
 * 1. Nếu chưa đăng nhập (không có `reskin_active_user` và server chưa có phiên) -> chuyển sang `/auth`.
 * 2. Nếu có `reskin_active_user` trong localStorage nhưng cookie server chưa đồng bộ -> tự đồng bộ lại.
 * 3. Nếu đã đăng nhập mà chưa làm hoặc bỏ qua khảo sát da -> chuyển sang `/skin-quiz`.
 */
export function HomeQuizGate({
  isServerAuthenticated,
  hasSkinId,
  children,
}: HomeQuizGateProps) {
  const router = useRouter();
  const [allowed, setAllowed] = useState(false);

  useEffect(() => {
    let cancelled = false;

    const verifyAccess = async () => {
      const localUser = getActiveLocalUser();

      // 1. Chưa đăng nhập -> điều hướng ngay sang /auth
      if (!localUser && !isServerAuthenticated) {
        router.replace('/auth');
        return;
      }

      // 2. Có phiên localStorage nhưng cookie server chưa có -> đồng bộ lên server rồi làm mới
      if (localUser && !isServerAuthenticated) {
        await syncLocalAuthSessionAction(localUser);
        if (!cancelled) {
          router.refresh();
        }
      }

      if (cancelled) return;

      // 3. Kiểm tra luồng khảo sát da
      const quizState = getQuizFlowState();
      if (quizState === null) {
        if (hasSkinId) {
          markQuizCompleted();
        } else {
          router.replace('/skin-quiz');
          return;
        }
      }

      if (!cancelled) {
        setAllowed(true);
      }
    };

    void verifyAccess();
    return () => {
      cancelled = true;
    };
  }, [router, isServerAuthenticated, hasSkinId]);

  if (!allowed) {
    return (
      <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-canvas text-center">
        <LoaderCircle className="size-6 animate-spin text-jade-700" aria-hidden="true" />
        <p className="text-sm font-semibold text-slate-500">Đang kiểm tra phiên đăng nhập ReSkin…</p>
      </div>
    );
  }

  return <>{children}</>;
}
