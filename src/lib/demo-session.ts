import 'server-only';

import { cookies } from 'next/headers';
import { DEFAULT_DEMO_USER, findDemoUser, type DemoUserOption } from './demo-users';

/**
 * Cơ chế Demo Active User: lưu user_id đang chọn vào cookie (httpOnly) thay vì đăng nhập mật khẩu.
 * Chỉ chấp nhận user_id nằm trong danh sách DEMO_USERS (whitelist) — không tin giá trị tùy ý từ client.
 * LƯU Ý: Gỡ cơ chế này và dùng Supabase Auth thật trước khi đưa lên môi trường production.
 */
export const DEMO_USER_COOKIE = 'reskin_demo_user';
export const DEMO_COOKIE_MAX_AGE = 60 * 60 * 24 * 30;

export async function getActiveDemoUser(): Promise<DemoUserOption> {
  const store = await cookies();
  return findDemoUser(store.get(DEMO_USER_COOKIE)?.value) ?? DEFAULT_DEMO_USER;
}

function isRealValue(value: string | undefined): value is string {
  if (!value) return false;
  const trimmed = value.trim();
  return trimmed.length > 0 && !/your-|changeme|example/i.test(trimmed);
}

/** Supabase đã được cấu hình thật (URL + service role key, không phải giá trị mẫu của .env.example)? */
export function isSupabaseConfigured(): boolean {
  return (
    isRealValue(process.env.NEXT_PUBLIC_SUPABASE_URL) &&
    isRealValue(process.env.SUPABASE_SERVICE_ROLE_KEY)
  );
}
