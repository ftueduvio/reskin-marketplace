'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { InstantLoginApiResponse } from '@/app/api/auth/instant-login/route';
import {
  getActiveLocalUser,
  isValidUuid,
  setActiveLocalUser,
} from '@/lib/auth-storage';

interface AuthSessionContextValue {
  readonly isAuthenticated: boolean;
  readonly hasSkinId: boolean;
  readonly sessionVerified: boolean;
  readonly markSessionVerified: () => void;
}

const AuthSessionContext = createContext<AuthSessionContextValue>({
  isAuthenticated: false,
  hasSkinId: false,
  sessionVerified: false,
  markSessionVerified: () => {},
});

interface AuthSessionProviderProps {
  readonly initialAuthenticated: boolean;
  readonly initialHasSkinId: boolean;
  readonly children: React.ReactNode;
}

/**
 * Giữ trạng thái phiên đăng nhập đã xác thực trong React Context xuyên suốt quá trình
 * chuyển đổi giữa các tab (Khám phá, Tủ đồ sản phẩm của bạn, Đã lưu, Giao dịch) và tự động
 * làm mới phiên nếu phát hiện mã ID cũ không đúng chuẩn UUID (vd: "instant-...").
 */
export function AuthSessionProvider({
  initialAuthenticated,
  initialHasSkinId,
  children,
}: AuthSessionProviderProps) {
  const router = useRouter();
  const [sessionVerified, setSessionVerified] = useState<boolean>(
    initialAuthenticated && initialHasSkinId
  );

  useEffect(() => {
    const localUser = getActiveLocalUser();
    if (!localUser || isValidUuid(localUser.id)) return;

    let cancelled = false;
    const healInvalidUuidSession = async () => {
      try {
        const res = await fetch('/api/auth/instant-login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            identifier: localUser.email || localUser.fullName,
            password: '',
          }),
        });
        const payload = (await res.json()) as InstantLoginApiResponse;
        if (!cancelled && payload.ok) {
          setActiveLocalUser(payload.user);
          router.refresh();
        }
      } catch {
        // Bỏ qua nếu đang mất mạng
      }
    };

    void healInvalidUuidSession();
    return () => {
      cancelled = true;
    };
  }, [router]);

  const markSessionVerified = useCallback(() => {
    setSessionVerified(true);
  }, []);

  const value = useMemo<AuthSessionContextValue>(
    () => ({
      isAuthenticated: initialAuthenticated,
      hasSkinId: initialHasSkinId,
      sessionVerified,
      markSessionVerified,
    }),
    [initialAuthenticated, initialHasSkinId, sessionVerified, markSessionVerified]
  );

  return <AuthSessionContext.Provider value={value}>{children}</AuthSessionContext.Provider>;
}

export function useAuthSession(): AuthSessionContextValue {
  return useContext(AuthSessionContext);
}
