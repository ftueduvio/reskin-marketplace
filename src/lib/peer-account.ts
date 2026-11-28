// =====================================================================================
// ReSkin — Cấu hình & tiện ích Tài khoản đối ứng thực hành 2 chiều ("Huyền Trang").
// An toàn import ở cả Client và Server (không chứa mật khẩu nội bộ hay secret).
// =====================================================================================

import type { DigitalSkinId } from '@/types/database';
import {
  computeInitials,
  getActiveLocalUser,
  setActiveLocalUser,
  type ActiveAuthUser,
} from './auth-storage';
import { setQuizFlowState } from './skin-quiz-storage';

export const PEER_ACCOUNT_EMAIL = 'huyentrang.ftu@gmail.com';
export const PEER_ACCOUNT_NAME = 'Huyền Trang';
export const PEER_ACCOUNT_PHONE = '0988123456';
export const PEER_ACCOUNT_CAMPUS = 'ĐH FTU';
export const PEER_ACCOUNT_INITIALS = 'HT';
export const PEER_LOCAL_USER_ID = '99999999-9999-4999-8999-999999999901';
export const PEER_INITIAL_WALLET_BALANCE = 1_000_000;

export const PRIMARY_ACCOUNT_EMAIL_KEY = 'reskin_primary_account_email';
export const PRIMARY_ACCOUNT_SNAPSHOT_KEY = 'reskin_primary_account_snapshot';

export const PEER_DEFAULT_SKIN_ID: DigitalSkinId = {
  skin_type: 'combination',
  undertone: 'Neutral',
  irritation_history: ['Alcohol Denat', 'Fragrance'],
  active_ingredients: ['Niacinamide'],
  skin_concerns: ['oil_control', 'pores', 'hydration'],
  completed_at: '2026-11-28T00:00:00Z',
};

export function isPeerAccountEmail(email: string | null | undefined): boolean {
  return (email ?? '').trim().toLowerCase() === PEER_ACCOUNT_EMAIL;
}

export function savePrimaryAccountSnapshot(user: ActiveAuthUser): void {
  if (typeof window === 'undefined') return;
  if (isPeerAccountEmail(user.email)) return;
  try {
    window.localStorage.setItem(PRIMARY_ACCOUNT_EMAIL_KEY, user.email.trim().toLowerCase());
    window.localStorage.setItem(PRIMARY_ACCOUNT_SNAPSHOT_KEY, JSON.stringify(user));
  } catch {
    // Bỏ qua khi trình duyệt chặn storage
  }
}

export function getPrimaryAccountEmail(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(PRIMARY_ACCOUNT_EMAIL_KEY)?.trim();
    return raw && raw.length > 0 ? raw : null;
  } catch {
    return null;
  }
}

export function getPrimaryAccountSnapshot(): ActiveAuthUser | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(PRIMARY_ACCOUNT_SNAPSHOT_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed === 'object' &&
      typeof (parsed as ActiveAuthUser).id === 'string' &&
      typeof (parsed as ActiveAuthUser).fullName === 'string' &&
      typeof (parsed as ActiveAuthUser).email === 'string'
    ) {
      const u = parsed as ActiveAuthUser;
      return {
        ...u,
        initials: u.initials || computeInitials(u.fullName),
      };
    }
    return null;
  } catch {
    return null;
  }
}

export type PeerSwitchApiResponse =
  | { readonly ok: true; readonly user: ActiveAuthUser; readonly hasSkinId: boolean }
  | { readonly ok: false; readonly error: string };

/**
 * Chuyển đổi 1 chạm giữa tài khoản chính (vd: Lãnh Bình A9) và tài khoản đối ứng Huyền Trang.
 * Tự động lưu phiên chính vào localStorage (`reskin_primary_account_email`) trước khi chuyển.
 */
export async function switchPeerAccountClient(
  target: 'peer' | 'primary',
  currentFallback?: {
    id?: string;
    fullName?: string;
    email?: string | null;
    phone?: string | null;
    initials?: string;
  }
): Promise<PeerSwitchApiResponse> {
  const activeLocal = getActiveLocalUser();

  if (target === 'peer') {
    if (activeLocal && !isPeerAccountEmail(activeLocal.email)) {
      savePrimaryAccountSnapshot(activeLocal);
    } else if (
      currentFallback?.id &&
      currentFallback.fullName &&
      currentFallback.email &&
      !isPeerAccountEmail(currentFallback.email)
    ) {
      savePrimaryAccountSnapshot({
        id: currentFallback.id,
        fullName: currentFallback.fullName,
        email: currentFallback.email,
        phone: currentFallback.phone ?? '',
        initials: currentFallback.initials || computeInitials(currentFallback.fullName),
        mode: 'local',
      });
    }
  }

  const primaryEmail = getPrimaryAccountEmail();
  const primaryUser = getPrimaryAccountSnapshot();

  try {
    const res = await fetch('/api/auth/peer-switch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        target,
        primaryEmail,
        primaryUser,
      }),
    });
    const payload = (await res.json()) as PeerSwitchApiResponse;
    if (!payload.ok) {
      return payload;
    }

    setActiveLocalUser(payload.user);
    setQuizFlowState(payload.hasSkinId ? 'completed' : 'skipped');
    return payload;
  } catch {
    return {
      ok: false,
      error: 'Không thể chuyển đổi tài khoản lúc này. Vui lòng thử lại.',
    };
  }
}
