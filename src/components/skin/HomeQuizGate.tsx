'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { InstantLoginApiResponse } from '@/app/api/auth/instant-login/route';
import { useAuthSession } from '@/components/shared/AuthSessionContext';
import {
  getActiveLocalUser,
  isValidUuid,
  notifyReskinDataSync,
  setActiveLocalUser,
} from '@/lib/auth-storage';

interface HomeQuizGateProps {
  readonly isServerAuthenticated: boolean;
  readonly hasSkinId: boolean;
  readonly children: React.ReactNode;
}

/**
 * Điều phối phiên truy cập tại trang chủ (/) theo mô hình Local-First 0ms:
 * - Hiển thị giao diện ngay lập tức ở khung hình đầu tiên (không bao giờ hiện màn hình trắng hay spinner chặn).
 * - Chỉ chuyển sang /auth nếu chưa có phiên trong cả localStorage lẫn server.
 * - Tự động đồng bộ ngầm nếu phát hiện ID cũ không đúng chuẩn UUID.
 */
export function HomeQuizGate({
  isServerAuthenticated,
  children,
}: HomeQuizGateProps) {
  const router = useRouter();
  const { markSessionVerified } = useAuthSession();
  const [redirecting, setRedirecting] = useState(false);

  useEffect(() => {
    const localUser = getActiveLocalUser();

    if (!localUser && !isServerAuthenticated) {
      setRedirecting(true);
      router.replace('/auth');
      return;
    }

    markSessionVerified();

    // Tự chữa lành ngầm nếu localStorage còn sót mã ID cũ không phải UUID
    if (localUser && !isValidUuid(localUser.id)) {
      void fetch('/api/auth/instant-login', {
        method: 'POST',
        keepalive: true,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: localUser.email || localUser.fullName,
          password: '',
        }),
      })
        .then((res) => (res.ok ? (res.json() as Promise<InstantLoginApiResponse>) : null))
        .then((payload) => {
          if (payload?.ok) {
            setActiveLocalUser(payload.user);
            notifyReskinDataSync();
          }
        })
        .catch(() => {
          // Bỏ qua khi offline
        });
    }
  }, [router, isServerAuthenticated, markSessionVerified]);

  if (redirecting) return null;

  return <>{children}</>;
}
