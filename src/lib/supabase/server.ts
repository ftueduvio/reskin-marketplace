import 'server-only';

import { createServerClient } from '@supabase/ssr';
import { createClient as createSupabaseClient, type SupabaseClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';
import type { Database } from '@/types/database';

function getServerSupabaseEnv(): { url: string; anonKey: string } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    throw new Error(
      'Thiếu biến môi trường NEXT_PUBLIC_SUPABASE_URL hoặc NEXT_PUBLIC_SUPABASE_ANON_KEY.'
    );
  }

  return { url, anonKey };
}

/**
 * Supabase server client dùng trong React Server Components, Server Actions và Route Handlers.
 * Đọc/ghi cookie phiên người dùng theo chuẩn Next.js App Router (async cookies()).
 */
export async function createClient(): Promise<SupabaseClient<Database>> {
  const { url, anonKey } = getServerSupabaseEnv();
  const cookieStore = await cookies();

  return createServerClient<Database>(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Bỏ qua khi gọi từ Server Component (không thể ghi header cookie trực tiếp).
          // src/middleware.ts chịu trách nhiệm làm mới session cookie trước khi render.
        }
      },
    },
  });
}

/**
 * Supabase Admin client (service_role) — BỎ QUA RLS.
 * CHỈ dùng phía server cho thao tác trọng tài / tạo signed URL verification-docs / tác vụ hệ thống.
 * TUYỆT ĐỐI không import file này từ Client Component.
 */
export function createAdminClient(): SupabaseClient<Database> {
  const { url } = getServerSupabaseEnv();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!serviceRoleKey) {
    throw new Error('Thiếu biến môi trường bí mật SUPABASE_SERVICE_ROLE_KEY trên server.');
  }

  return createSupabaseClient<Database>(url, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
    global: {
      // Giới hạn thời gian chờ để trang không treo khi Supabase không truy cập được
      fetch: (input, init) =>
        fetch(input, { ...init, signal: init?.signal ?? AbortSignal.timeout(8000) }),
    },
  });
}
