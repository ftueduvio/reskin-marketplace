import 'server-only';

import { cookies } from 'next/headers';
import { DEFAULT_DEMO_USER, type DemoUserOption } from './demo-users';
import {
  CLIENT_SESSION_COOKIE_NAME,
  computeInitials,
  isValidUuid,
  normalizeLoginEmail,
  toDeterministicUuid,
  type ActiveAuthUser,
} from './auth-storage';

export const DEMO_USER_COOKIE = 'reskin_demo_user';
export const DEMO_COOKIE_MAX_AGE = 60 * 60 * 24 * 30;

export const AUTH_SESSION_COOKIE = 'reskin_auth_session';
export const AUTH_SESSION_MAX_AGE = 60 * 60 * 24 * 30;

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

/** Đọc phiên người dùng đã đăng nhập từ cookie máy chủ (ưu tiên httpOnly, fallback cookie 0ms từ client). */
export async function getAuthSessionUser(): Promise<ActiveAuthUser | null> {
  const store = await cookies();
  const raw =
    store.get(AUTH_SESSION_COOKIE)?.value ??
    store.get(CLIENT_SESSION_COOKIE_NAME)?.value;
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(decodeURIComponent(raw));
    if (
      parsed &&
      typeof parsed === 'object' &&
      typeof (parsed as ActiveAuthUser).id === 'string' &&
      typeof (parsed as ActiveAuthUser).fullName === 'string' &&
      typeof (parsed as ActiveAuthUser).email === 'string'
    ) {
      const u = parsed as ActiveAuthUser;
      // Bảo vệ tuyệt đối: không bao giờ truyền ID rác kiểu "instant-..." xuống truy vấn UUID của PostgreSQL
      const safeId = isValidUuid(u.id)
        ? u.id
        : toDeterministicUuid(normalizeLoginEmail(u.email || u.fullName));
      return {
        id: safeId,
        fullName: u.fullName,
        phone: typeof u.phone === 'string' ? u.phone : '',
        email: u.email,
        initials: u.initials || computeInitials(u.fullName),
        mode: isValidUuid(u.id) && u.mode === 'supabase' ? 'supabase' : 'local',
      };
    }
  } catch {
    // Cookie hỏng -> bỏ qua
  }
  return null;
}

/**
 * Người dùng đang hoạt động trên phiên hiện tại:
 * - Nếu đã đăng ký/đăng nhập: trả về thông tin thật của tài khoản vừa tạo.
 * - Nếu chưa có phiên (ví dụ trước khi redirect sang /auth): trả về fallback tối thiểu.
 */
export async function getActiveDemoUser(): Promise<DemoUserOption> {
  const session = await getAuthSessionUser();
  if (session) {
    return {
      id: session.id,
      fullName: session.fullName,
      shortName: session.fullName,
      initials: session.initials,
      role: 'buyer',
      roleLabel: 'Thành viên ReSkin',
      description: session.email,
    };
  }
  return DEFAULT_DEMO_USER;
}
