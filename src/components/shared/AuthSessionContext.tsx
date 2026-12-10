'use client';

import { createContext, useCallback, useContext, useMemo, useState } from 'react';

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
 * chuyển đổi giữa các tab (Khám phá, Tủ đồ da, Đã lưu, Giao dịch) để không hiện màn hình chờ chặn giao diện.
 */
export function AuthSessionProvider({
  initialAuthenticated,
  initialHasSkinId,
  children,
}: AuthSessionProviderProps) {
  const [sessionVerified, setSessionVerified] = useState<boolean>(
    initialAuthenticated && initialHasSkinId
  );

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
