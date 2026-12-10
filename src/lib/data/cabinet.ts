import 'server-only';

import { cache } from 'react';
import type {
  DigitalSkinId,
  UserAllergenBlacklistRow,
  UserCabinetItemRow,
} from '@/types/database';
import { createAdminClient } from '@/lib/supabase/server';
import { getOfflineBlacklist, getOfflineCabinet } from './offline-fixtures';
import { getViewer } from './viewer';

export interface CabinetData {
  readonly mode: 'live' | 'offline';
  readonly userId: string;
  readonly userName: string;
  readonly skinId: DigitalSkinId | null;
  readonly items: UserCabinetItemRow[];
  readonly blacklist: UserAllergenBlacklistRow[];
}

/** Tải tủ đồ + Danh sách thành phần cần tránh của người dùng hiện tại (cache theo request & 2 truy vấn song song). */
export const getCabinetData = cache(async (): Promise<CabinetData> => {
  const viewer = await getViewer();
  const base = {
    userId: viewer.user.id,
    userName: viewer.user.shortName,
    skinId: viewer.profile.digital_skin_id,
  };
  const now = new Date();

  if (viewer.mode === 'live') {
    try {
      const admin = createAdminClient();
      const [itemsRes, blacklistRes] = await Promise.all([
        admin
          .from('user_cabinet_items')
          .select('*')
          .eq('user_id', viewer.user.id)
          .order('created_at', { ascending: false }),
        admin
          .from('user_allergen_blacklist')
          .select('*')
          .eq('user_id', viewer.user.id)
          .order('suspect_score', { ascending: false }),
      ]);
      if (itemsRes.error) throw new Error(itemsRes.error.message);
      if (blacklistRes.error) throw new Error(blacklistRes.error.message);
      return { mode: 'live', ...base, items: itemsRes.data ?? [], blacklist: blacklistRes.data ?? [] };
    } catch {
      // rơi xuống dữ liệu mẫu bên dưới
    }
  }

  return {
    mode: 'offline',
    ...base,
    items: getOfflineCabinet(viewer.user.id, now),
    blacklist: getOfflineBlacklist(viewer.user.id, now),
  };
});
