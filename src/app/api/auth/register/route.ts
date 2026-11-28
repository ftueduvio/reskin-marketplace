import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { createAdminClient } from '@/lib/supabase/server';
import { isSupabaseConfigured } from '@/lib/demo-session';
import { computeInitials, type ActiveAuthUser } from '@/lib/auth-storage';
import { translateSupabaseAuthError } from '@/lib/auth-errors';

export const dynamic = 'force-dynamic';

const registerBodySchema = z.object({
  fullName: z.string().trim().min(2, 'Họ và tên phải có tối thiểu 2 ký tự.').max(100),
  phone: z
    .string()
    .trim()
    .regex(/^0\d{9}$/, 'Số điện thoại Việt Nam phải gồm đúng 10 chữ số và bắt đầu bằng số 0.'),
  email: z.string().trim().email('Định dạng email không hợp lệ.'),
  password: z.string().min(6, 'Mật khẩu phải có tối thiểu 6 ký tự.').max(128),
});

export type RegisterApiResponse =
  | { readonly ok: true; readonly user: ActiveAuthUser }
  | {
      readonly ok: false;
      readonly fallbackLocal?: boolean;
      readonly field?: 'email' | 'phone' | 'password';
      readonly error: string;
    };

export async function POST(request: NextRequest): Promise<NextResponse<RegisterApiResponse>> {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'Dữ liệu đăng ký không hợp lệ.' }, { status: 400 });
  }

  const parsed = registerBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: parsed.error.issues[0]?.message ?? 'Thông tin đăng ký chưa hợp lệ.',
      },
      { status: 400 }
    );
  }

  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { ok: false, fallbackLocal: true, error: 'Chưa cấu hình Supabase — dùng chế độ cục bộ.' },
      { status: 200 }
    );
  }

  const cleanEmail = parsed.data.email.toLowerCase();
  const cleanName = parsed.data.fullName;
  const cleanPhone = parsed.data.phone;

  try {
    const supabaseAdmin = createAdminClient();

    // Tạo tài khoản bằng Admin API với email_confirm: true để bỏ qua hoàn toàn giới hạn gửi email của Supabase
    const { data, error } = await supabaseAdmin.auth.admin.createUser({
      email: cleanEmail,
      password: parsed.data.password,
      email_confirm: true,
      user_metadata: {
        full_name: cleanName,
        phone: cleanPhone,
      },
    });

    if (error || !data.user) {
      const rawMsg = error?.message ?? '';
      const translated = translateSupabaseAuthError(rawMsg);
      const isDuplicate = /already registered|already been registered|already exists|duplicate/i.test(rawMsg);
      const isRateLimit = /rate limit/i.test(rawMsg);

      return NextResponse.json(
        {
          ok: false,
          field: isDuplicate ? 'email' : undefined,
          error: translated,
        },
        { status: isDuplicate ? 409 : isRateLimit ? 429 : 400 }
      );
    }

    // Lưu / đồng bộ hồ sơ người dùng vào bảng public.profiles
    await supabaseAdmin
      .from('profiles')
      .upsert(
        {
          id: data.user.id,
          full_name: cleanName,
        },
        { onConflict: 'id' }
      );

    const activeUser: ActiveAuthUser = {
      id: data.user.id,
      fullName: cleanName,
      phone: cleanPhone,
      email: data.user.email ?? cleanEmail,
      initials: computeInitials(cleanName),
      mode: 'supabase',
    };

    return NextResponse.json({ ok: true, user: activeUser }, { status: 201 });
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : '';
    // Chỉ rơi xuống cục bộ nếu thật sự không kết nối được mạng/máy chủ Supabase
    if (/fetch failed|ECONNREFUSED|ENOTFOUND|timeout|aborted/i.test(rawMsg)) {
      return NextResponse.json(
        { ok: false, fallbackLocal: true, error: 'Không kết nối được Supabase — dùng chế độ cục bộ.' },
        { status: 200 }
      );
    }
    return NextResponse.json(
      { ok: false, error: translateSupabaseAuthError(rawMsg) },
      { status: 500 }
    );
  }
}
