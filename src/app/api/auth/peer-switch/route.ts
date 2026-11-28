import { cookies } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { createAdminClient, createClient } from '@/lib/supabase/server';
import {
  AUTH_SESSION_COOKIE,
  AUTH_SESSION_MAX_AGE,
  PRIMARY_SESSION_COOKIE,
  getAuthSessionUser,
  isSupabaseConfigured,
} from '@/lib/demo-session';
import { computeInitials, type ActiveAuthUser } from '@/lib/auth-storage';
import {
  PEER_ACCOUNT_CAMPUS,
  PEER_ACCOUNT_EMAIL,
  PEER_ACCOUNT_INITIALS,
  PEER_ACCOUNT_NAME,
  PEER_ACCOUNT_PHONE,
  PEER_DEFAULT_SKIN_ID,
  PEER_INITIAL_WALLET_BALANCE,
  PEER_LOCAL_USER_ID,
  isPeerAccountEmail,
  type PeerSwitchApiResponse,
} from '@/lib/peer-account';
import { offlineSkinCookieName } from '@/lib/data/offline-fixtures';
import { getOfflineStoreProfile } from '@/lib/data/offline-escrow-store';

export const dynamic = 'force-dynamic';

const PEER_INTERNAL_PASSWORD = process.env.RESKIN_PEER_PASSWORD || 'ReSkin@2026FTU';

const primaryUserSchema = z
  .object({
    id: z.string().min(4).max(120),
    fullName: z.string().trim().min(1).max(120),
    phone: z.string().trim().max(30).default(''),
    email: z.string().trim().email(),
    initials: z.string().trim().min(1).max(4).optional(),
    mode: z.enum(['supabase', 'local']).default('local'),
  })
  .nullable()
  .optional();

const requestSchema = z.object({
  target: z.enum(['peer', 'primary']),
  primaryEmail: z.string().trim().email().nullable().optional(),
  primaryUser: primaryUserSchema,
});

async function writeCookieUser(name: string, user: ActiveAuthUser): Promise<void> {
  const store = await cookies();
  store.set(name, encodeURIComponent(JSON.stringify(user)), {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: AUTH_SESSION_MAX_AGE,
  });
}

async function readCookieUser(name: string): Promise<ActiveAuthUser | null> {
  const store = await cookies();
  const raw = store.get(name)?.value;
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(decodeURIComponent(raw));
    if (
      parsed &&
      typeof parsed === 'object' &&
      typeof (parsed as ActiveAuthUser).id === 'string' &&
      typeof (parsed as ActiveAuthUser).email === 'string'
    ) {
      return parsed as ActiveAuthUser;
    }
  } catch {
    // ignore corrupt cookie
  }
  return null;
}

/** Đảm bảo tài khoản Huyền Trang tồn tại, có Digital Skin ID và số dư khởi tạo 1.000.000đ trên Supabase. */
async function ensureSupabasePeerAccount(): Promise<{
  user: ActiveAuthUser;
  hasSkinId: boolean;
}> {
  const admin = createAdminClient();

  // 1. Tìm hoặc tạo tài khoản auth.users với email_confirm: true
  let peerUserId: string | null = null;
  const { data: listed } = await admin.auth.admin.listUsers({ page: 1, perPage: 200 });
  const existing = listed?.users?.find(
    (u) => (u.email ?? '').toLowerCase() === PEER_ACCOUNT_EMAIL
  );

  if (existing) {
    peerUserId = existing.id;
  } else {
    const { data: created, error: createErr } = await admin.auth.admin.createUser({
      email: PEER_ACCOUNT_EMAIL,
      password: PEER_INTERNAL_PASSWORD,
      email_confirm: true,
      user_metadata: {
        full_name: PEER_ACCOUNT_NAME,
        phone: PEER_ACCOUNT_PHONE,
      },
    });
    if (createErr || !created.user) {
      throw new Error(createErr?.message ?? 'Không thể khởi tạo tài khoản đối ứng Huyền Trang.');
    }
    peerUserId = created.user.id;
  }

  // 2. Đảm bảo public.profiles có đầy đủ thông tin + Digital Skin ID
  const { data: existingProfile } = await admin
    .from('profiles')
    .select('id, wallet_balance, digital_skin_id')
    .eq('id', peerUserId)
    .maybeSingle();

  const targetSkinId = existingProfile?.digital_skin_id ?? PEER_DEFAULT_SKIN_ID;

  await admin.from('profiles').upsert(
    {
      id: peerUserId,
      full_name: PEER_ACCOUNT_NAME,
      campus_area: PEER_ACCOUNT_CAMPUS,
      digital_skin_id: targetSkinId,
    },
    { onConflict: 'id' }
  );

  // 3. Nếu tài khoản mới tạo hoặc số dư hiện tại bằng 0đ -> cấp sẵn 1.000.000đ qua RPC để ghi đủ sổ cái wallet_transactions
  const currentBalance = existingProfile?.wallet_balance ?? 0;
  if (currentBalance <= 0) {
    await admin.rpc('sim_topup_wallet', {
      p_user_id: peerUserId,
      p_amount: PEER_INITIAL_WALLET_BALANCE,
    });
  }

  // 4. Đăng nhập SSR cookie cho Huyền Trang (an toàn phía server, không lộ mật khẩu ra client)
  try {
    const supabase = await createClient();
    await supabase.auth.signInWithPassword({
      email: PEER_ACCOUNT_EMAIL,
      password: PEER_INTERNAL_PASSWORD,
    });
  } catch {
    // Cookie phiên reskin_auth_session vẫn đảm bảo mọi Server Component & Server Action đồng bộ 100%
  }

  return {
    user: {
      id: peerUserId,
      fullName: PEER_ACCOUNT_NAME,
      phone: PEER_ACCOUNT_PHONE,
      email: PEER_ACCOUNT_EMAIL,
      initials: PEER_ACCOUNT_INITIALS,
      mode: 'supabase',
    },
    hasSkinId: true,
  };
}

/** Chuyển ngược về tài khoản chính gần nhất trên Supabase mà không cần gõ lại mật khẩu. */
async function resolveSupabasePrimaryAccount(
  primaryEmail: string | null | undefined,
  primaryCookie: ActiveAuthUser | null
): Promise<{ user: ActiveAuthUser; hasSkinId: boolean } | null> {
  const targetEmail = (primaryEmail ?? primaryCookie?.email ?? '').trim().toLowerCase();
  if (!targetEmail || isPeerAccountEmail(targetEmail)) {
    return null;
  }

  const admin = createAdminClient();
  const { data: listed } = await admin.auth.admin.listUsers({ page: 1, perPage: 200 });
  const matched = listed?.users?.find((u) => (u.email ?? '').toLowerCase() === targetEmail);
  if (!matched) {
    return null;
  }

  const { data: profile } = await admin
    .from('profiles')
    .select('full_name, digital_skin_id')
    .eq('id', matched.id)
    .maybeSingle();

  const meta = (matched.user_metadata ?? {}) as Record<string, unknown>;
  const fullName =
    profile?.full_name?.trim() ||
    (typeof meta.full_name === 'string' && meta.full_name.trim()) ||
    primaryCookie?.fullName ||
    targetEmail.split('@')[0] ||
    'Thành viên ReSkin';
  const phone =
    (typeof meta.phone === 'string' && meta.phone.trim()) ||
    matched.phone ||
    primaryCookie?.phone ||
    '';

  return {
    user: {
      id: matched.id,
      fullName,
      phone,
      email: matched.email ?? targetEmail,
      initials: computeInitials(fullName),
      mode: 'supabase',
    },
    hasSkinId: profile?.digital_skin_id !== null && profile?.digital_skin_id !== undefined,
  };
}

export async function POST(request: NextRequest): Promise<NextResponse<PeerSwitchApiResponse>> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'Yêu cầu JSON không hợp lệ.' }, { status: 400 });
  }

  const parsed = requestSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: 'Tham số chuyển đổi tài khoản không hợp lệ.' },
      { status: 400 }
    );
  }

  const currentSession = await getAuthSessionUser();

  // Lưu lại phiên tài khoản chính trên cookie server trước khi chuyển sang Huyền Trang
  if (parsed.data.target === 'peer' && currentSession && !isPeerAccountEmail(currentSession.email)) {
    await writeCookieUser(PRIMARY_SESSION_COOKIE, currentSession);
  }

  const primaryCookie = await readCookieUser(PRIMARY_SESSION_COOKIE);
  const store = await cookies();

  // ================= NHÁNH 1: SUPABASE LIVE MODE =================
  if (isSupabaseConfigured()) {
    try {
      if (parsed.data.target === 'peer') {
        const result = await ensureSupabasePeerAccount();
        await writeCookieUser(AUTH_SESSION_COOKIE, result.user);
        revalidatePath('/', 'layout');
        return NextResponse.json({ ok: true, user: result.user, hasSkinId: result.hasSkinId });
      }

      // Chuyển ngược về tài khoản chính
      const restored = await resolveSupabasePrimaryAccount(
        parsed.data.primaryEmail ?? parsed.data.primaryUser?.email,
        primaryCookie
      );
      if (restored) {
        await writeCookieUser(AUTH_SESSION_COOKIE, restored.user);
        revalidatePath('/', 'layout');
        return NextResponse.json({ ok: true, user: restored.user, hasSkinId: restored.hasSkinId });
      }
    } catch {
      // Nếu Supabase tạm gián đoạn -> rơi xuống nhánh fallback cục bộ bên dưới
    }
  }

  // ================= NHÁNH 2: FALLBACK CỤC BỘ =================
  if (parsed.data.target === 'peer') {
    const peerProfile = getOfflineStoreProfile(PEER_LOCAL_USER_ID, PEER_ACCOUNT_NAME);
    const peerUser: ActiveAuthUser = {
      id: PEER_LOCAL_USER_ID,
      fullName: PEER_ACCOUNT_NAME,
      phone: PEER_ACCOUNT_PHONE,
      email: PEER_ACCOUNT_EMAIL,
      initials: PEER_ACCOUNT_INITIALS,
      mode: 'local',
    };

    await writeCookieUser(AUTH_SESSION_COOKIE, peerUser);
    // Đảm bảo Huyền Trang có sẵn Digital Skin ID ở chế độ cục bộ
    const skinCookieName = offlineSkinCookieName(PEER_LOCAL_USER_ID);
    if (!store.get(skinCookieName)?.value) {
      store.set(
        skinCookieName,
        encodeURIComponent(JSON.stringify(peerProfile.digital_skin_id ?? PEER_DEFAULT_SKIN_ID)),
        {
          httpOnly: true,
          sameSite: 'lax',
          path: '/',
          maxAge: 60 * 60 * 24 * 14,
        }
      );
    }

    revalidatePath('/', 'layout');
    return NextResponse.json({ ok: true, user: peerUser, hasSkinId: true });
  }

  // Quay lại tài khoản chính ở chế độ cục bộ
  const fallbackPrimary = primaryCookie ?? (parsed.data.primaryUser
    ? {
        id: parsed.data.primaryUser.id,
        fullName: parsed.data.primaryUser.fullName,
        phone: parsed.data.primaryUser.phone,
        email: parsed.data.primaryUser.email,
        initials:
          parsed.data.primaryUser.initials || computeInitials(parsed.data.primaryUser.fullName),
        mode: parsed.data.primaryUser.mode,
      }
    : null);

  if (!fallbackPrimary || isPeerAccountEmail(fallbackPrimary.email)) {
    return NextResponse.json(
      {
        ok: false,
        error: 'Chưa lưu tài khoản chính trước đó. Vui lòng đăng nhập lại bằng tài khoản chính của bạn.',
      },
      { status: 400 }
    );
  }

  const primaryProfile = getOfflineStoreProfile(fallbackPrimary.id, fallbackPrimary.fullName);
  const primarySkinCookie = store.get(offlineSkinCookieName(fallbackPrimary.id))?.value;
  const hasPrimarySkin = Boolean(primarySkinCookie || primaryProfile.digital_skin_id);

  await writeCookieUser(AUTH_SESSION_COOKIE, fallbackPrimary);
  revalidatePath('/', 'layout');
  return NextResponse.json({ ok: true, user: fallbackPrimary, hasSkinId: hasPrimarySkin });
}
