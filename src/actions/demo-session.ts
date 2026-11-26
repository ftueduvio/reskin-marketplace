'use server';

import { cookies } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { DEMO_COOKIE_MAX_AGE, DEMO_USER_COOKIE } from '@/lib/demo-session';
import { findDemoUser } from '@/lib/demo-users';
import type { ActionResult } from '@/types/skin-tech';

/**
 * Chuyển nhanh vai demo (Người mua / Người bán / Trọng tài) bằng cookie — không cần mật khẩu.
 * Chỉ chấp nhận user_id nằm trong danh sách DEMO_USERS.
 */
export async function switchDemoUser(userId: string): Promise<ActionResult<{ userId: string }>> {
  const target = findDemoUser(userId);
  if (!target) {
    return { ok: false, error: 'Tài khoản demo không hợp lệ.' };
  }

  const store = await cookies();
  store.set(DEMO_USER_COOKIE, target.id, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: DEMO_COOKIE_MAX_AGE,
  });

  revalidatePath('/', 'layout');
  return { ok: true, data: { userId: target.id }, message: `Đã chuyển sang ${target.fullName}.` };
}
