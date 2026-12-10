import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { createAdminClient } from '@/lib/supabase/server';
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
import { offlineSkinCookieName } from '@/lib/data/offline-fixtures';
import type { DigitalSkinId, ProfileRow } from '@/types/database';

export const dynamic = 'force-dynamic';

const INSTANT_LOGIN_TIMEOUT_MS = 4000;

const instantLoginSchema = z.object({
  identifier: z.string().trim().min(1, 'Vui lòng nhập tài khoản hoặc email.').max(160),
  password: z.string().max(128).optional().default(''),
  fullName: z.string().trim().max(100).optional(),
  phone: z.string().trim().max(20).optional(),
});

const DEFAULT_INSTANT_SKIN_ID: DigitalSkinId = {
  skin_type: 'combination',
  undertone: 'Neutral',
  irritation_history: ['Alcohol Denat', 'Fragrance'],
  active_ingredients: ['Niacinamide'],
  skin_concerns: ['oil_control', 'pores'],
  completed_at: '2026-11-20T09:00:00Z',
};

export type InstantLoginApiResponse =
  | {
      readonly ok: true;
      readonly user: ActiveAuthUser;
      readonly profile?: ProfileRow | null;
      readonly hasSkinId: boolean;
    }
  | {
      readonly ok: false;
      readonly error: string;
    };

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error('INSTANT_LOGIN_TIMEOUT'));
    }, ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function attachSessionCookies(
  response: NextResponse<InstantLoginApiResponse>,
  user: ActiveAuthUser
): NextResponse<InstantLoginApiResponse> {
  const serialized = encodeURIComponent(JSON.stringify(user));
  response.cookies.set(AUTH_SESSION_COOKIE, serialized, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: AUTH_SESSION_MAX_AGE,
  });
  response.cookies.set(CLIENT_SESSION_COOKIE_NAME, serialized, {
    httpOnly: false,
    sameSite: 'lax',
    path: '/',
    maxAge: AUTH_SESSION_MAX_AGE,
  });
  response.cookies.set(
    offlineSkinCookieName(user.id),
    encodeURIComponent(JSON.stringify(DEFAULT_INSTANT_SKIN_ID)),
    {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: AUTH_SESSION_MAX_AGE,
    }
  );
  return response;
}

/**
 * Tra cứu O(1) người dùng Supabase KHÔNG dùng listUsers():
 * 1. Tra cứu trực tiếp bảng public.profiles theo khóa chính deterministicId (hoặc full_name với limit(1)).
 * 2. Tra cứu O(1) theo chỉ mục email qua auth.admin.generateLink({ type: 'magiclink', email }) (không gửi email).
 * 3. Chỉ gọi auth.admin.createUser khi thực sự chưa có tài khoản.
 */
async function resolveSupabaseAccountFast(params: {
  readonly normalizedEmail: string;
  readonly rawIdentifier: string;
  readonly deterministicId: string;
  readonly derivedName: string;
  readonly phone: string;
  readonly password: string;
}): Promise<{ user: ActiveAuthUser; profile: ProfileRow | null } | null> {
  const supabaseAdmin = createAdminClient();
  let resolvedId: string | null = null;
  let resolvedEmail = params.normalizedEmail;
  let resolvedName = params.derivedName;
  let resolvedPhone = params.phone;
  let existingProfile: ProfileRow | null = null;

  // 1. Tra cứu trực tiếp bảng public.profiles theo PK deterministicId (O(1))
  const { data: byPk } = await supabaseAdmin
    .from('profiles')
    .select('*')
    .eq('id', params.deterministicId)
    .limit(1)
    .maybeSingle();

  if (byPk && isValidUuid(byPk.id)) {
    resolvedId = byPk.id;
    resolvedName = byPk.full_name || resolvedName;
    existingProfile = byPk;
  }

  // 2. Nếu chưa thấy theo PK -> tra cứu O(1) theo email trong auth.users qua generateLink (không quét listUsers, không gửi email)
  if (!resolvedId) {
    try {
      const { data: linkData } = await supabaseAdmin.auth.admin.generateLink({
        type: 'magiclink',
        email: params.normalizedEmail,
      });
      if (linkData?.user && isValidUuid(linkData.user.id)) {
        resolvedId = linkData.user.id;
        resolvedEmail = linkData.user.email ?? params.normalizedEmail;
        const meta = (linkData.user.user_metadata ?? {}) as Record<string, unknown>;
        if (typeof meta.full_name === 'string' && meta.full_name.trim()) {
          resolvedName = meta.full_name.trim();
        }
        if (typeof meta.phone === 'string' && meta.phone.trim()) {
          resolvedPhone = meta.phone.trim();
        } else if (linkData.user.phone) {
          resolvedPhone = linkData.user.phone;
        }
      }
    } catch {
      // Tài khoản chưa tồn tại -> tạo mới ở bước 4
    }
  }

  // 3. Trường hợp người dùng nhập thẳng Họ tên (không có @) khớp trong public.profiles
  if (!resolvedId && !params.rawIdentifier.includes('@')) {
    const { data: byName } = await supabaseAdmin
      .from('profiles')
      .select('*')
      .ilike('full_name', params.rawIdentifier)
      .limit(1)
      .maybeSingle();

    if (byName && isValidUuid(byName.id)) {
      resolvedId = byName.id;
      resolvedName = byName.full_name || resolvedName;
      existingProfile = byName;
    }
  }

  // 4. Chưa có tài khoản trên Supabase -> tạo mới với email_confirm: true
  if (!resolvedId) {
    const safePassword =
      params.password.trim().length >= 6 ? params.password.trim() : 'ReSkin@2026';
    const { data: created } = await supabaseAdmin.auth.admin.createUser({
      email: params.normalizedEmail,
      password: safePassword,
      email_confirm: true,
      user_metadata: {
        full_name: resolvedName,
        phone: resolvedPhone,
        email: params.normalizedEmail,
      },
    });
    if (created?.user && isValidUuid(created.user.id)) {
      resolvedId = created.user.id;
      resolvedEmail = created.user.email ?? params.normalizedEmail;
    }
  }

  if (!resolvedId || !isValidUuid(resolvedId)) {
    return null;
  }

  // Lấy hồ sơ hiện tại nếu chưa đọc
  if (!existingProfile) {
    const { data: prof } = await supabaseAdmin
      .from('profiles')
      .select('*')
      .eq('id', resolvedId)
      .limit(1)
      .maybeSingle();
    existingProfile = prof ?? null;
  }

  const finalName =
    (existingProfile?.full_name && existingProfile.full_name.trim()) || resolvedName;
  const hasExistingSkin =
    existingProfile?.digital_skin_id !== null &&
    existingProfile?.digital_skin_id !== undefined;

  if (!existingProfile || !hasExistingSkin) {
    await supabaseAdmin.from('profiles').upsert(
      {
        id: resolvedId,
        full_name: finalName,
        digital_skin_id: hasExistingSkin
          ? existingProfile?.digital_skin_id
          : DEFAULT_INSTANT_SKIN_ID,
      },
      { onConflict: 'id' }
    );
  }

  // Cấp số dư khởi tạo 500.000đ nếu tài khoản mới hoặc số dư đang 0đ
  if (!existingProfile || existingProfile.wallet_balance === 0) {
    try {
      await supabaseAdmin.rpc('sim_topup_wallet', {
        p_user_id: resolvedId,
        p_amount: 500_000,
      });
    } catch {
      // Bỏ qua lỗi phụ khi nạp số dư khởi tạo
    }
  }

  // Đọc lại bản ghi profile mới nhất sau khi đồng bộ
  const { data: freshProfile } = await supabaseAdmin
    .from('profiles')
    .select('*')
    .eq('id', resolvedId)
    .limit(1)
    .maybeSingle();

  const user: ActiveAuthUser = {
    id: resolvedId,
    fullName: freshProfile?.full_name || finalName,
    phone: resolvedPhone,
    email: resolvedEmail,
    initials: computeInitials(freshProfile?.full_name || finalName),
    mode: 'supabase',
  };

  return { user, profile: freshProfile ?? existingProfile };
}

/**
 * POST /api/auth/instant-login
 * Tối ưu tốc độ O(1) (không dùng listUsers, giới hạn tối đa 4000ms) cho đồng bộ ngầm sau khi đăng nhập 0ms.
 */
export async function POST(
  request: NextRequest
): Promise<NextResponse<InstantLoginApiResponse>> {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Dữ liệu đăng nhập không hợp lệ.' },
      { status: 400 }
    );
  }

  const parsed = instantLoginSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message ?? 'Vui lòng nhập tài khoản hoặc email.' },
      { status: 400 }
    );
  }

  const rawIdentifier = parsed.data.identifier.trim();
  const normalizedEmail = normalizeLoginEmail(rawIdentifier);
  const deterministicId = toDeterministicUuid(normalizedEmail);
  const derivedName = parsed.data.fullName?.trim() || deriveDisplayName(rawIdentifier);
  const phoneGuess =
    parsed.data.phone?.trim() ||
    (/^0\d{9}$/.test(rawIdentifier.replace(/[\s.-]/g, ''))
      ? rawIdentifier.replace(/[\s.-]/g, '')
      : '');

  if (isSupabaseConfigured()) {
    try {
      const result = await withTimeout(
        resolveSupabaseAccountFast({
          normalizedEmail,
          rawIdentifier,
          deterministicId,
          derivedName,
          phone: phoneGuess,
          password: parsed.data.password,
        }),
        INSTANT_LOGIN_TIMEOUT_MS
      );

      if (result) {
        const res = NextResponse.json<InstantLoginApiResponse>({
          ok: true,
          user: result.user,
          profile: result.profile,
          hasSkinId: true,
        });
        return attachSessionCookies(res, result.user);
      }
    } catch {
      // Vượt quá 4000ms hoặc Supabase tạm chậm -> trả về ngay phiên UUID tất định hợp lệ
    }
  }

  const fallbackUser: ActiveAuthUser = {
    id: deterministicId,
    fullName: derivedName,
    phone: phoneGuess,
    email: normalizedEmail,
    initials: computeInitials(derivedName),
    mode: 'local',
  };
  const res = NextResponse.json<InstantLoginApiResponse>({
    ok: true,
    user: fallbackUser,
    hasSkinId: true,
  });
  return attachSessionCookies(res, fallbackUser);
}
