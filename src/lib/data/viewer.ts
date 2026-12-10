import 'server-only';

import { cache } from 'react';
import { cookies } from 'next/headers';
import type { DigitalSkinId, NotificationRow, ProfileRow } from '@/types/database';
import { createAdminClient } from '@/lib/supabase/server';
import {
  getActiveDemoUser,
  getAuthSessionUser,
  isSupabaseConfigured,
} from '@/lib/demo-session';
import { isValidUuid, normalizeLoginEmail } from '@/lib/auth-storage';
import type { DemoUserOption } from '@/lib/demo-users';
import { offlineSkinCookieName } from './offline-fixtures';
import { getOfflineStoreNotifications, getOfflineStoreProfile } from './offline-escrow-store';

export interface ViewerContext {
  readonly mode: 'live' | 'offline';
  readonly offlineReason: string | null;
  readonly isAuthenticated: boolean;
  readonly authEmail: string | null;
  readonly authPhone: string | null;
  readonly user: DemoUserOption;
  readonly profile: ProfileRow;
  readonly notifications: NotificationRow[];
  readonly unreadCount: number;
}

async function readOfflineSkin(userId: string): Promise<DigitalSkinId | null> {
  const store = await cookies();
  const raw = store.get(offlineSkinCookieName(userId))?.value;
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(decodeURIComponent(raw));
    if (parsed && typeof parsed === 'object' && 'skin_type' in parsed && 'undertone' in parsed) {
      return parsed as DigitalSkinId;
    }
  } catch {
    // cookie hỏng -> bỏ qua
  }
  return null;
}

async function buildOfflineViewer(
  user: DemoUserOption,
  reason: string,
  authInfo: { isAuthenticated: boolean; email: string | null; phone: string | null }
): Promise<ViewerContext> {
  const skin = await readOfflineSkin(user.id);
  const storeProfile = getOfflineStoreProfile(user.id, user.fullName);
  const profile: ProfileRow = skin ? { ...storeProfile, digital_skin_id: skin } : storeProfile;
  const notifications = getOfflineStoreNotifications(user.id);
  return {
    mode: 'offline',
    offlineReason: reason,
    isAuthenticated: authInfo.isAuthenticated,
    authEmail: authInfo.email,
    authPhone: authInfo.phone,
    user,
    profile,
    notifications,
    unreadCount: notifications.filter((n) => !n.is_read).length,
  };
}

/** Ngữ cảnh người xem hiện tại — cache theo từng request để Navbar & trang dùng chung. */
export const getViewer = cache(async (): Promise<ViewerContext> => {
  const [session, user] = await Promise.all([getAuthSessionUser(), getActiveDemoUser()]);
  const authInfo = {
    isAuthenticated: session !== null,
    email: session?.email ?? null,
    phone: session?.phone ?? null,
  };

  if (!isSupabaseConfigured()) {
    return buildOfflineViewer(
      user,
      'Chưa cấu hình Supabase (.env.local) — đang chạy ở chế độ dữ liệu cục bộ.',
      authInfo
    );
  }

  try {
    const admin = createAdminClient();
    let effectiveUserId = user.id;

    // Tra cứu O(1) theo email bằng generateLink (KHÔNG dùng listUsers gây chậm) nếu phiên cục bộ chưa khớp UUID Supabase
    if (!isValidUuid(effectiveUserId) || (session && session.mode === 'local' && session.email)) {
      const targetEmail = session?.email ? normalizeLoginEmail(session.email) : '';
      if (targetEmail) {
        try {
          const { data: linkData } = await admin.auth.admin.generateLink({
            type: 'magiclink',
            email: targetEmail,
          });
          if (linkData?.user && isValidUuid(linkData.user.id)) {
            effectiveUserId = linkData.user.id;
          }
        } catch {
          // Chưa có user trên Supabase -> tiếp tục kiểm tra profiles
        }
      }
    }

    if (!isValidUuid(effectiveUserId)) {
      throw new Error('Phiên đăng nhập chưa có mã UUID hợp lệ.');
    }

    const [profileRes, notiRes, unreadRes] = await Promise.all([
      admin.from('profiles').select('*').eq('id', effectiveUserId).maybeSingle(),
      admin
        .from('notifications')
        .select('*')
        .eq('user_id', effectiveUserId)
        .order('created_at', { ascending: false })
        .limit(8),
      admin
        .from('notifications')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', effectiveUserId)
        .eq('is_read', false),
    ]);

    if (profileRes.error || !profileRes.data) {
      throw new Error(profileRes.error?.message ?? 'Không tìm thấy hồ sơ người dùng trên Supabase.');
    }

    const resolvedUser: DemoUserOption =
      effectiveUserId === user.id
        ? user
        : {
            ...user,
            id: effectiveUserId,
            fullName: profileRes.data.full_name || user.fullName,
            shortName: profileRes.data.full_name || user.shortName,
          };

    return {
      mode: 'live',
      offlineReason: null,
      isAuthenticated: authInfo.isAuthenticated,
      authEmail: authInfo.email,
      authPhone: authInfo.phone,
      user: resolvedUser,
      profile: profileRes.data,
      notifications: notiRes.data ?? [],
      unreadCount: unreadRes.count ?? 0,
    };
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'lỗi không xác định';
    return buildOfflineViewer(
      user,
      `Không kết nối được cơ sở dữ liệu Supabase (${detail}). Đang chạy ở chế độ cục bộ.`,
      authInfo
    );
  }
});
