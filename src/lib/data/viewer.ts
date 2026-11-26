import 'server-only';

import { cache } from 'react';
import { cookies } from 'next/headers';
import type { DigitalSkinId, NotificationRow, ProfileRow } from '@/types/database';
import { createAdminClient } from '@/lib/supabase/server';
import { getActiveDemoUser, isSupabaseConfigured } from '@/lib/demo-session';
import type { DemoUserOption } from '@/lib/demo-users';
import { offlineSkinCookieName } from './offline-fixtures';
import { getOfflineStoreNotifications, getOfflineStoreProfile } from './offline-escrow-store';

export interface ViewerContext {
  readonly mode: 'live' | 'offline';
  readonly offlineReason: string | null;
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

async function buildOfflineViewer(user: DemoUserOption, reason: string): Promise<ViewerContext> {
  const skin = await readOfflineSkin(user.id);
  const storeProfile = getOfflineStoreProfile(user.id);
  const profile: ProfileRow = skin ? { ...storeProfile, digital_skin_id: skin } : storeProfile;
  const notifications = getOfflineStoreNotifications(user.id);
  return {
    mode: 'offline',
    offlineReason: reason,
    user,
    profile,
    notifications,
    unreadCount: notifications.filter((n) => !n.is_read).length,
  };
}

/** Ngữ cảnh người xem hiện tại (demo user) — cache theo từng request để Navbar & trang dùng chung. */
export const getViewer = cache(async (): Promise<ViewerContext> => {
  const user = await getActiveDemoUser();

  if (!isSupabaseConfigured()) {
    return buildOfflineViewer(
      user,
      'Chưa cấu hình Supabase (.env.local) — đang hiển thị dữ liệu mẫu chỉ-đọc.'
    );
  }

  try {
    const admin = createAdminClient();
    const [profileRes, notiRes, unreadRes] = await Promise.all([
      admin.from('profiles').select('*').eq('id', user.id).maybeSingle(),
      admin
        .from('notifications')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(8),
      admin
        .from('notifications')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', user.id)
        .eq('is_read', false),
    ]);

    if (profileRes.error || !profileRes.data) {
      throw new Error(profileRes.error?.message ?? 'Không tìm thấy hồ sơ demo — hãy chạy supabase/seed.sql.');
    }

    return {
      mode: 'live',
      offlineReason: null,
      user,
      profile: profileRes.data,
      notifications: notiRes.data ?? [],
      unreadCount: unreadRes.count ?? 0,
    };
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'lỗi không xác định';
    return buildOfflineViewer(
      user,
      `Không kết nối được cơ sở dữ liệu Supabase (${detail}). Đang hiển thị dữ liệu mẫu chỉ-đọc.`
    );
  }
});
