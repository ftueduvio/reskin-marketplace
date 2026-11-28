'use server';

import { cookies } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createAdminClient, createClient } from '@/lib/supabase/server';
import {
  AUTH_SESSION_COOKIE,
  AUTH_SESSION_MAX_AGE,
  isSupabaseConfigured,
} from '@/lib/demo-session';
import { computeInitials, type ActiveAuthUser } from '@/lib/auth-storage';

const signUpSchema = z.object({
  fullName: z.string().trim().min(2, 'Họ và tên phải có tối thiểu 2 ký tự.').max(100),
  phone: z
    .string()
    .trim()
    .regex(/^0\d{9}$/, 'Số điện thoại Việt Nam phải gồm 10 chữ số và bắt đầu bằng số 0.'),
  email: z.string().trim().email('Định dạng email không hợp lệ.'),
  password: z.string().min(6, 'Mật khẩu phải có tối thiểu 6 ký tự.').max(128),
});

const signInSchema = z.object({
  email: z.string().trim().email('Vui lòng nhập địa chỉ email hợp lệ.'),
  password: z.string().min(6, 'Mật khẩu phải có tối thiểu 6 ký tự.'),
});

const localSessionSchema = z.object({
  id: z.string().min(4).max(120),
  fullName: z.string().trim().min(2).max(100),
  phone: z.string().trim().max(20),
  email: z.string().trim().email(),
  initials: z.string().trim().min(1).max(4),
  mode: z.enum(['supabase', 'local']),
});

export type ServerAuthResult =
  | { readonly ok: true; readonly user: ActiveAuthUser; readonly hasSkinId?: boolean }
  | { readonly ok: false; readonly fallbackLocal?: boolean; readonly error: string };

async function writeSessionCookie(user: ActiveAuthUser): Promise<void> {
  const store = await cookies();
  store.set(AUTH_SESSION_COOKIE, encodeURIComponent(JSON.stringify(user)), {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: AUTH_SESSION_MAX_AGE,
  });
}

function mapSupabaseAuthError(message: string): string {
  if (/already registered|already exists|duplicate/i.test(message)) {
    return 'Email này đã được đăng ký. Vui lòng dùng email khác hoặc chuyển sang Đăng nhập.';
  }
  if (/invalid login credentials|invalid credentials/i.test(message)) {
    return 'Email hoặc mật khẩu chưa chính xác. Vui lòng kiểm tra lại.';
  }
  if (/email not confirmed/i.test(message)) {
    return 'Tài khoản cần xác nhận email trước khi đăng nhập.';
  }
  return message || 'Không thể xác thực lúc này. Vui lòng thử lại.';
}

/** Đăng ký tài khoản qua Supabase Auth (nếu đã cấu hình Supabase); nếu chưa cấu hình -> báo client dùng localStorage. */
export async function signUpAccountAction(input: {
  fullName: string;
  phone: string;
  email: string;
  password: string;
}): Promise<ServerAuthResult> {
  const parsed = signUpSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Thông tin đăng ký chưa hợp lệ.' };
  }

  if (!isSupabaseConfigured()) {
    return { ok: false, fallbackLocal: true, error: 'Chế độ cục bộ.' };
  }

  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.signUp({
      email: parsed.data.email.toLowerCase(),
      password: parsed.data.password,
      options: {
        data: {
          full_name: parsed.data.fullName,
          phone: parsed.data.phone,
          email: parsed.data.email.toLowerCase(),
        },
      },
    });

    if (error || !data.user) {
      return { ok: false, error: mapSupabaseAuthError(error?.message ?? '') };
    }

    // Đồng bộ họ tên vào bảng public.profiles (dùng admin client để tránh lỗi RLS khi chưa bật confirm email)
    try {
      const admin = createAdminClient();
      await admin
        .from('profiles')
        .upsert(
          {
            id: data.user.id,
            full_name: parsed.data.fullName,
          },
          { onConflict: 'id' }
        );
    } catch {
      // Trigger handle_new_user đã tạo profile từ raw_user_meta_data
    }

    const activeUser: ActiveAuthUser = {
      id: data.user.id,
      fullName: parsed.data.fullName,
      phone: parsed.data.phone,
      email: parsed.data.email.toLowerCase(),
      initials: computeInitials(parsed.data.fullName),
      mode: 'supabase',
    };

    await writeSessionCookie(activeUser);
    revalidatePath('/', 'layout');
    return { ok: true, user: activeUser, hasSkinId: false };
  } catch {
    return { ok: false, fallbackLocal: true, error: 'Không kết nối được Supabase — chuyển sang chế độ cục bộ.' };
  }
}

/** Đăng nhập qua Supabase Auth (nếu đã cấu hình Supabase); nếu chưa -> báo client xác thực bằng localStorage. */
export async function signInAccountAction(input: {
  email: string;
  password: string;
}): Promise<ServerAuthResult> {
  if (!isSupabaseConfigured()) {
    return { ok: false, fallbackLocal: true, error: 'Chế độ cục bộ.' };
  }

  const parsed = signInSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Thông tin đăng nhập chưa hợp lệ.' };
  }

  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.signInWithPassword({
      email: parsed.data.email.toLowerCase(),
      password: parsed.data.password,
    });

    if (error || !data.user) {
      return { ok: false, error: mapSupabaseAuthError(error?.message ?? '') };
    }

    const meta = (data.user.user_metadata ?? {}) as Record<string, unknown>;
    let fullName = typeof meta.full_name === 'string' && meta.full_name.trim() ? meta.full_name.trim() : '';
    const phone = typeof meta.phone === 'string' ? meta.phone.trim() : data.user.phone ?? '';
    let hasSkinId = false;

    try {
      const admin = createAdminClient();
      const { data: profile } = await admin
        .from('profiles')
        .select('full_name, digital_skin_id')
        .eq('id', data.user.id)
        .maybeSingle();
      if (profile?.full_name) fullName = profile.full_name;
      hasSkinId = profile?.digital_skin_id !== null && profile?.digital_skin_id !== undefined;
    } catch {
      // Dùng metadata từ auth.user
    }

    if (!fullName) {
      fullName = parsed.data.email.split('@')[0] ?? 'Thành viên ReSkin';
    }

    const activeUser: ActiveAuthUser = {
      id: data.user.id,
      fullName,
      phone,
      email: data.user.email ?? parsed.data.email.toLowerCase(),
      initials: computeInitials(fullName),
      mode: 'supabase',
    };

    await writeSessionCookie(activeUser);
    revalidatePath('/', 'layout');
    return { ok: true, user: activeUser, hasSkinId };
  } catch {
    return { ok: false, fallbackLocal: true, error: 'Không kết nối được Supabase — chuyển sang chế độ cục bộ.' };
  }
}

/** Đồng bộ phiên người dùng cục bộ (localStorage) lên cookie server để Navbar/Trang chủ/Tủ đồ đọc khớp 100%. */
export async function syncLocalAuthSessionAction(
  user: ActiveAuthUser
): Promise<{ ok: true } | { ok: false; error: string }> {
  const parsed = localSessionSchema.safeParse(user);
  if (!parsed.success) {
    return { ok: false, error: 'Phiên đăng nhập không hợp lệ.' };
  }

  await writeSessionCookie(parsed.data);
  revalidatePath('/', 'layout');
  return { ok: true };
}

/** Đăng xuất khỏi cả Supabase Auth (nếu có) lẫn cookie phiên máy chủ. */
export async function signOutAccountAction(): Promise<{ ok: true }> {
  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      await supabase.auth.signOut();
    } catch {
      // Bỏ qua lỗi mạng khi đăng xuất
    }
  }

  const store = await cookies();
  store.delete(AUTH_SESSION_COOKIE);
  revalidatePath('/', 'layout');
  return { ok: true };
}
