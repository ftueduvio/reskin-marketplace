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
import {
  CLIENT_SESSION_COOKIE_NAME,
  computeInitials,
  deriveDisplayName,
  isValidUuid,
  normalizeLoginEmail,
  toDeterministicUuid,
  type ActiveAuthUser,
} from '@/lib/auth-storage';
import { translateSupabaseAuthError } from '@/lib/auth-errors';
import { offlineSkinCookieName } from '@/lib/data/offline-fixtures';
import type { DigitalSkinId } from '@/types/database';

const DEFAULT_INSTANT_SKIN_ID: DigitalSkinId = {
  skin_type: 'combination',
  undertone: 'Neutral',
  irritation_history: ['Alcohol Denat', 'Fragrance'],
  active_ingredients: ['Niacinamide'],
  skin_concerns: ['oil_control', 'pores'],
  completed_at: '2026-11-20T09:00:00Z',
};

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
  email: z.string().trim().min(1, 'Vui lòng nhập tài khoản hoặc email.'),
  password: z.string().min(1, 'Vui lòng nhập mật khẩu.'),
});

const localSessionSchema = z.object({
  id: z.string().min(4).max(120),
  fullName: z.string().trim().min(1).max(100),
  phone: z.string().trim().max(20),
  email: z.string().trim().min(1).max(160),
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

async function ensureOfflineDefaultSkinCookie(userId: string): Promise<void> {
  const store = await cookies();
  const key = offlineSkinCookieName(userId);
  if (!store.get(key)?.value) {
    store.set(key, encodeURIComponent(JSON.stringify(DEFAULT_INSTANT_SKIN_ID)), {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: AUTH_SESSION_MAX_AGE,
    });
  }
}

function mapSupabaseAuthError(message: string): string {
  return translateSupabaseAuthError(message);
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

/**
 * Đăng nhập thuận tiện — không chặn sai mật khẩu:
 * - Nếu khớp tài khoản Supabase (kể cả khi nhập mật khẩu bất kỳ), kích hoạt ngay phiên hợp lệ với đúng hồ sơ Supabase.
 * - Nếu chưa có tài khoản trên Supabase, tự khởi tạo hồ sơ hợp lệ (số dư 500.000đ + Hồ sơ cơ địa da mặc định) để vào thẳng.
 */
export async function signInAccountAction(input: {
  email: string;
  password: string;
}): Promise<ServerAuthResult> {
  const parsed = signInSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Vui lòng nhập tài khoản và mật khẩu.' };
  }

  const rawIdentifier = parsed.data.email.trim();
  const normalizedEmail = normalizeLoginEmail(rawIdentifier);
  const derivedName = deriveDisplayName(rawIdentifier);

  if (!isSupabaseConfigured()) {
    const instantUser: ActiveAuthUser = {
      id: toDeterministicUuid(normalizedEmail),
      fullName: derivedName,
      phone: /^0\d{9}$/.test(rawIdentifier.replace(/[\s.-]/g, ''))
        ? rawIdentifier.replace(/[\s.-]/g, '')
        : '',
      email: normalizedEmail,
      initials: computeInitials(derivedName),
      mode: 'local',
    };
    await writeSessionCookie(instantUser);
    await ensureOfflineDefaultSkinCookie(instantUser.id);
    revalidatePath('/', 'layout');
    return { ok: true, user: instantUser, hasSkinId: true };
  }

  try {
    const admin = createAdminClient();
    let matchedUserId: string | null = null;
    let matchedEmail = normalizedEmail;
    let matchedFullName = '';
    let matchedPhone = '';
    let hasSkinId = false;

    // 1. Thử đăng nhập trực tiếp qua Supabase Auth nếu mật khẩu hợp lệ
    if (rawIdentifier.includes('@') && parsed.data.password.length >= 6) {
      try {
        const supabase = await createClient();
        const { data } = await supabase.auth.signInWithPassword({
          email: normalizedEmail,
          password: parsed.data.password,
        });
        if (data.user) {
          matchedUserId = data.user.id;
          matchedEmail = data.user.email ?? normalizedEmail;
          const meta = (data.user.user_metadata ?? {}) as Record<string, unknown>;
          if (typeof meta.full_name === 'string' && meta.full_name.trim()) {
            matchedFullName = meta.full_name.trim();
          }
          if (typeof meta.phone === 'string') {
            matchedPhone = meta.phone.trim();
          } else if (data.user.phone) {
            matchedPhone = data.user.phone;
          }
        }
      } catch {
        // Không chặn lỗi sai mật khẩu -> tra cứu tài khoản bên dưới
      }
    }

    // 2. Nếu chưa khớp mật khẩu hoặc nhập tài khoản tự do -> tìm theo email có sẵn trên Supabase
    if (!matchedUserId) {
      try {
        const { data: listed } = await admin.auth.admin.listUsers({ page: 1, perPage: 200 });
        const found = (listed?.users ?? []).find(
          (u) =>
            u.email?.toLowerCase() === normalizedEmail ||
            (typeof u.user_metadata?.full_name === 'string' &&
              u.user_metadata.full_name.trim().toLowerCase() === rawIdentifier.toLowerCase())
        );
        if (found) {
          matchedUserId = found.id;
          matchedEmail = found.email ?? normalizedEmail;
          const meta = (found.user_metadata ?? {}) as Record<string, unknown>;
          if (typeof meta.full_name === 'string' && meta.full_name.trim()) {
            matchedFullName = meta.full_name.trim();
          }
          if (typeof meta.phone === 'string') {
            matchedPhone = meta.phone.trim();
          }
        }
      } catch {
        // Tiếp tục tạo nhanh tài khoản nếu cần
      }
    }

    // 3. Nếu là tài khoản hoàn toàn mới -> tạo nhanh trên Supabase (số dư 500.000đ + Hồ sơ da mặc định)
    if (!matchedUserId) {
      try {
        const safePassword =
          parsed.data.password.length >= 8
            ? parsed.data.password
            : `${parsed.data.password}ReSkin2026!`;
        const { data: created } = await admin.auth.admin.createUser({
          email: normalizedEmail,
          password: safePassword,
          email_confirm: true,
          user_metadata: {
            full_name: derivedName,
            email: normalizedEmail,
          },
        });
        if (created?.user) {
          matchedUserId = created.user.id;
          matchedEmail = created.user.email ?? normalizedEmail;
          matchedFullName = derivedName;
        }
      } catch {
        // Rơi xuống phiên cục bộ hợp lệ bên dưới nếu Supabase từ chối tạo email nội bộ
      }
    }

    if (matchedUserId) {
      try {
        const { data: profile } = await admin
          .from('profiles')
          .select('full_name, digital_skin_id, wallet_balance')
          .eq('id', matchedUserId)
          .maybeSingle();

        if (profile?.full_name) {
          matchedFullName = profile.full_name;
        }
        hasSkinId = profile?.digital_skin_id !== null && profile?.digital_skin_id !== undefined;

        const patch: {
          id: string;
          full_name: string;
          digital_skin_id?: DigitalSkinId;
        } = {
          id: matchedUserId,
          full_name: matchedFullName || derivedName,
        };
        if (!hasSkinId) {
          patch.digital_skin_id = DEFAULT_INSTANT_SKIN_ID;
          hasSkinId = true;
        }

        await admin.from('profiles').upsert(patch, { onConflict: 'id' });

        // Cấp số dư ví mặc định 500.000đ nếu tài khoản mới hoặc số dư đang bằng 0đ
        if (!profile || profile.wallet_balance === 0) {
          await admin.rpc('sim_topup_wallet', {
            p_user_id: matchedUserId,
            p_amount: 500_000,
          });
        }
      } catch {
        // Bỏ qua lỗi phụ khi đồng bộ profile
      }

      const finalName = matchedFullName || derivedName;
      const activeUser: ActiveAuthUser = {
        id: matchedUserId,
        fullName: finalName,
        phone: matchedPhone,
        email: matchedEmail,
        initials: computeInitials(finalName),
        mode: 'supabase',
      };

      await writeSessionCookie(activeUser);
      await ensureOfflineDefaultSkinCookie(activeUser.id);
      revalidatePath('/', 'layout');
      return { ok: true, user: activeUser, hasSkinId: true };
    }
  } catch {
    // Dự phòng mượt xuống phiên cục bộ bên dưới
  }

  // Fallback tối hậu: luôn cấp phiên với UUID v4 hợp lệ (không bao giờ sinh chuỗi "instant-...")
  const fallbackUser: ActiveAuthUser = {
    id: toDeterministicUuid(normalizedEmail),
    fullName: derivedName,
    phone: /^0\d{9}$/.test(rawIdentifier.replace(/[\s.-]/g, ''))
      ? rawIdentifier.replace(/[\s.-]/g, '')
      : '',
    email: normalizedEmail,
    initials: computeInitials(derivedName),
    mode: 'local',
  };
  await writeSessionCookie(fallbackUser);
  await ensureOfflineDefaultSkinCookie(fallbackUser.id);
  revalidatePath('/', 'layout');
  return { ok: true, user: fallbackUser, hasSkinId: true };
}

/** Đồng bộ phiên người dùng cục bộ (localStorage) lên cookie server — luôn đảm bảo ID đúng chuẩn UUID. */
export async function syncLocalAuthSessionAction(
  user: ActiveAuthUser
): Promise<{ ok: true; user: ActiveAuthUser } | { ok: false; error: string }> {
  const parsed = localSessionSchema.safeParse(user);
  if (!parsed.success) {
    return { ok: false, error: 'Phiên đăng nhập không hợp lệ.' };
  }

  const sanitizedUser: ActiveAuthUser = isValidUuid(parsed.data.id)
    ? parsed.data
    : {
        ...parsed.data,
        id: toDeterministicUuid(normalizeLoginEmail(parsed.data.email || parsed.data.fullName)),
      };

  await writeSessionCookie(sanitizedUser);
  await ensureOfflineDefaultSkinCookie(sanitizedUser.id);
  revalidatePath('/', 'layout');
  return { ok: true, user: sanitizedUser };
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
  store.delete(CLIENT_SESSION_COOKIE_NAME);
  revalidatePath('/', 'layout');
  return { ok: true };
}
