import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import type { Database } from '@/types/database';

/**
 * Làm mới phiên đăng nhập Supabase Auth (SSR cookies) cho mọi request đi qua Next.js Middleware.
 * Không chặn truy cập trang công khai (sàn giao dịch, chi tiết sản phẩm); việc bảo vệ
 * từng route riêng tư được thực hiện thống nhất tại Server Components / Server Actions.
 */
export async function updateSession(request: NextRequest): Promise<NextResponse> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    return NextResponse.next({ request });
  }

  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient<Database>(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }

        supabaseResponse = NextResponse.next({ request });

        for (const { name, value, options } of cookiesToSet) {
          supabaseResponse.cookies.set(name, value, options);
        }
      },
    },
  });

  // BẮT BUỘC gọi getUser() (không dùng getSession()) để xác thực token phía server và làm mới cookie.
  await supabase.auth.getUser();

  return supabaseResponse;
}
