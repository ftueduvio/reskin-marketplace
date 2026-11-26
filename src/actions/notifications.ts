'use server';

import { revalidatePath } from 'next/cache';
import { createAdminClient } from '@/lib/supabase/server';
import { getActiveDemoUser, isSupabaseConfigured } from '@/lib/demo-session';
import { getSupabaseErrorMessage } from '@/lib/utils';
import type { ActionResult } from '@/types/skin-tech';

/** Đánh dấu toàn bộ thông báo của người dùng demo hiện tại là đã đọc. */
export async function markNotificationsReadAction(): Promise<ActionResult<{ updated: boolean }>> {
  if (!isSupabaseConfigured()) {
    return { ok: true, data: { updated: false } };
  }
  try {
    const user = await getActiveDemoUser();
    const admin = createAdminClient();
    const { error } = await admin
      .from('notifications')
      .update({ is_read: true })
      .eq('user_id', user.id)
      .eq('is_read', false);
    if (error) {
      return { ok: false, error: getSupabaseErrorMessage(error, 'Không thể đánh dấu đã đọc.') };
    }
    revalidatePath('/', 'layout');
    return { ok: true, data: { updated: true } };
  } catch (error) {
    return { ok: false, error: getSupabaseErrorMessage(error, 'Không thể đánh dấu đã đọc.') };
  }
}
