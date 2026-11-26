'use server';

import { cookies } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import type { ActionResult } from '@/types/skin-tech';
import { createAdminClient } from '@/lib/supabase/server';
import { getActiveDemoUser, isSupabaseConfigured } from '@/lib/demo-session';
import { DEMO_USERS } from '@/lib/demo-users';
import { getCabinetData } from '@/lib/data/cabinet';
import { offlineSkinCookieName } from '@/lib/data/offline-fixtures';
import {
  OFFLINE_PRODUCTS_COOKIE,
  offlineWatchlistsCookieName,
  savedProductsCookieName,
} from '@/lib/data/offline-marketplace';
import {
  getOfflineEscrowStore,
  offlineReleaseOrder,
  pushOfflineNotification,
  resetOfflineEscrowStore,
} from '@/lib/data/offline-escrow-store';
import { getExpiringCabinetAlerts } from '@/lib/domain/pao';
import {
  SIM_OFFSET_COOKIE,
  getSimulatedReferenceDateIso,
  type SimOffsetDays,
} from '@/lib/simulation-state';
import { getSupabaseErrorMessage } from '@/lib/utils';

const offsetSchema = z.union([
  z.literal(0),
  z.literal(25),
  z.literal(180),
  z.literal(365),
]);

function revalidateAllMainRoutes(): void {
  revalidatePath('/', 'layout');
  revalidatePath('/');
  revalidatePath('/cabinet');
  revalidatePath('/cabinet/audit');
  revalidatePath('/compare');
  revalidatePath('/orders');
  revalidatePath('/saved');
  revalidatePath('/sell');
}

// -------------------------------------------------------------------------------------
// 1. Chỉnh mốc thời gian giả lập (+0 / +25 / +180 / +365 ngày)
// -------------------------------------------------------------------------------------
export async function setSimulationOffsetDaysAction(
  days: number
): Promise<ActionResult<{ offsetDays: SimOffsetDays; simulatedDate: string }>> {
  const parsed = offsetSchema.safeParse(days);
  if (!parsed.success) {
    return { ok: false, error: 'Mốc tua thời gian chỉ hỗ trợ: 0, 25, 180 hoặc 365 ngày.' };
  }

  const store = await cookies();
  store.set(SIM_OFFSET_COOKIE, String(parsed.data), {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 7,
  });

  const simDate = new Date(Date.now() + parsed.data * 86_400_000).toISOString().slice(0, 10);
  revalidateAllMainRoutes();

  return {
    ok: true,
    data: { offsetDays: parsed.data, simulatedDate: simDate },
    message:
      parsed.data === 0
        ? 'Đã đưa đồng hồ mô phỏng về ngày thực tế (+0 ngày).'
        : `Đã tua thời gian mô phỏng thêm +${parsed.data} ngày (mốc ${simDate.split('-').reverse().join('/')}).`,
  };
}

// -------------------------------------------------------------------------------------
// 2. Quét tủ đồ cá nhân theo mốc giả lập -> tạo thông báo cảnh báo PAO <= 30 ngày
// -------------------------------------------------------------------------------------
export async function triggerPaoExpirySweepAction(): Promise<
  ActionResult<{ createdCount: number; simulatedDate: string }>
> {
  const [user, cabinet, refIso] = await Promise.all([
    getActiveDemoUser(),
    getCabinetData(),
    getSimulatedReferenceDateIso(),
  ]);

  const alerts = getExpiringCabinetAlerts(cabinet.items, refIso, 30);

  if (isSupabaseConfigured()) {
    try {
      const admin = createAdminClient();
      const { data, error } = await admin.rpc('generate_pao_alerts', {
        p_as_of: refIso,
      });
      if (error) {
        return {
          ok: false,
          error: getSupabaseErrorMessage(error, 'Không thể quét cảnh báo PAO trong cơ sở dữ liệu.'),
        };
      }
      const createdCount = typeof data === 'number' ? data : 0;
      revalidateAllMainRoutes();
      return {
        ok: true,
        data: { createdCount, simulatedDate: refIso },
        message:
          createdCount > 0
            ? `Đã tạo ${createdCount} thông báo cảnh báo PAO mới (mốc ${refIso.split('-').reverse().join('/')}).`
            : `Đã kiểm tra tủ đồ tại mốc ${refIso.split('-').reverse().join('/')} (${alerts.length} món sắp/đã hết PAO).`,
      };
    } catch (error) {
      return {
        ok: false,
        error: getSupabaseErrorMessage(error, 'Lỗi kết nối khi quét cảnh báo PAO.'),
      };
    }
  }

  let createdCount = 0;
  for (const alert of alerts) {
    pushOfflineNotification(
      user.id,
      'pao_warning',
      alert.tier === 'expired'
        ? `⛔ ${alert.productName} đã quá hạn PAO`
        : `⚠️ ${alert.productName} còn ${alert.remainingDays} ngày PAO`,
      alert.alertMessage,
      `/cabinet#item-${alert.itemId}`
    );
    createdCount += 1;
  }

  revalidateAllMainRoutes();
  return {
    ok: true,
    data: { createdCount, simulatedDate: refIso },
    message:
      createdCount > 0
        ? `Đã bắn ${createdCount} cảnh báo PAO vào chuông thông báo (mốc ${refIso.split('-').reverse().join('/')}).`
        : `Không có món nào trong tủ đồ của ${user.shortName} còn ≤ 30 ngày PAO tại mốc này. Hãy thử tua +180 hoặc +365 ngày!`,
  };
}

// -------------------------------------------------------------------------------------
// 3. Tua nhanh hết 24h thẩm định cho mọi đơn đang ở trạng thái inspection_24h
// -------------------------------------------------------------------------------------
export async function triggerAutoReleaseExpiredOrdersAction(): Promise<
  ActionResult<{ releasedCount: number }>
> {
  if (isSupabaseConfigured()) {
    try {
      const admin = createAdminClient();
      const { data: rows, error } = await admin
        .from('orders')
        .select('id')
        .eq('status', 'inspection_24h');
      if (error) {
        return {
          ok: false,
          error: getSupabaseErrorMessage(error, 'Không thể truy vấn đơn thẩm định 24h.'),
        };
      }

      let releasedCount = 0;
      for (const row of rows ?? []) {
        const { error: relErr } = await admin.rpc('sim_expire_inspection_window', {
          p_order_id: row.id,
        });
        if (!relErr) releasedCount += 1;
      }

      revalidateAllMainRoutes();
      return {
        ok: true,
        data: { releasedCount },
        message:
          releasedCount > 0
            ? `Đã tua nhanh hết 24h và tự động giải ngân ${releasedCount} đơn hàng cho người bán!`
            : 'Hiện không có đơn nào đang ở trạng thái Thẩm định 24h.',
      };
    } catch (error) {
      return {
        ok: false,
        error: getSupabaseErrorMessage(error, 'Lỗi khi giải ngân tự động.'),
      };
    }
  }

  const store = getOfflineEscrowStore();
  const inspecting = store.orders.filter((o) => o.status === 'inspection_24h');
  let releasedCount = 0;
  for (const order of inspecting) {
    order.inspection_deadline_at = new Date(Date.now() - 1000).toISOString();
    const res = offlineReleaseOrder(order.id);
    if (res.ok) releasedCount += 1;
  }

  revalidateAllMainRoutes();
  return {
    ok: true,
    data: { releasedCount },
    message:
      releasedCount > 0
        ? `Đã tua nhanh hết 24h và tự động giải ngân ${releasedCount} đơn hàng!`
        : 'Hiện không có đơn nào đang ở cửa sổ Thẩm định 24h. Hãy tạo 1 đơn giao hàng và bấm "Xác nhận đã giao" trước.',
  };
}

// -------------------------------------------------------------------------------------
// 4. Reset toàn bộ dữ liệu mô phỏng về trạng thái seed.sql ban đầu
// -------------------------------------------------------------------------------------
export async function resetDemoSandboxAction(): Promise<ActionResult<{ reset: true }>> {
  const cookieStore = await cookies();
  cookieStore.delete(SIM_OFFSET_COOKIE);
  cookieStore.delete(OFFLINE_PRODUCTS_COOKIE);

  for (const u of DEMO_USERS) {
    cookieStore.delete(offlineSkinCookieName(u.id));
    cookieStore.delete(savedProductsCookieName(u.id));
    cookieStore.delete(offlineWatchlistsCookieName(u.id));
  }

  resetOfflineEscrowStore();
  revalidateAllMainRoutes();

  return {
    ok: true,
    data: { reset: true },
    message: 'Đã đặt lại đồng hồ về +0 ngày và khôi phục toàn bộ ví, đơn hàng, tin nhắn về trạng thái mẫu ban đầu!',
  };
}
