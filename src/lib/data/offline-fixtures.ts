// =====================================================================================
// ReSkin — Dữ liệu dự phòng (offline) phản chiếu supabase/seed.sql.
// Dùng khi chưa cấu hình Supabase hoặc chưa chạy migration, để giao diện vẫn xem được.
// An toàn import ở mọi nơi (không chứa secret).
// =====================================================================================

import type {
  DigitalSkinId,
  NotificationRow,
  ProfileRow,
  UserAllergenBlacklistRow,
  UserCabinetItemRow,
} from '@/types/database';
import { DEMO_USERS } from '@/lib/demo-users';
import {
  PEER_ACCOUNT_CAMPUS,
  PEER_ACCOUNT_NAME,
  PEER_DEFAULT_SKIN_ID,
  PEER_INITIAL_WALLET_BALANCE,
  PEER_LOCAL_USER_ID,
} from '@/lib/peer-account';

const MINH_ANH = DEMO_USERS[0].id;

export function offlineSkinCookieName(userId: string): string {
  return `reskin_offline_skin_${userId}`;
}

function isoDaysAgo(days: number, now: Date): string {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
}

const MINH_ANH_SKIN: DigitalSkinId = {
  skin_type: 'combination',
  undertone: 'Cool',
  irritation_history: ['Alcohol Denat', 'Fragrance', 'Linalool'],
  active_ingredients: ['Niacinamide', 'Retinol'],
  skin_concerns: ['acne', 'pores', 'oil_control', 'dark_spots'],
  completed_at: '2026-11-20T09:00:00Z',
};

function baseProfile(id: string, fullName: string, overrides: Partial<ProfileRow>): ProfileRow {
  return {
    id,
    full_name: fullName,
    avatar_url: null,
    campus_area: 'ĐH FTU',
    digital_skin_id: null,
    wallet_balance: 0,
    escrow_held_balance: 0,
    outstanding_penalty: 0,
    trust_score: 100,
    completed_orders_count: 0,
    total_orders_count: 0,
    avg_packing_minutes: null,
    is_banned: false,
    is_admin: false,
    no_show_strikes: 0,
    voucher_banned_until: null,
    created_at: '2026-09-27T00:00:00Z',
    updated_at: '2026-11-20T09:00:00Z',
    ...overrides,
  };
}

export function getOfflineProfile(
  userId: string,
  skinOverride: DigitalSkinId | null,
  displayName?: string
): ProfileRow {
  switch (userId) {
    case DEMO_USERS[0].id:
      return baseProfile(MINH_ANH, displayName || DEMO_USERS[0].fullName, {
        wallet_balance: 500_000,
        digital_skin_id: skinOverride ?? MINH_ANH_SKIN,
      });
    case DEMO_USERS[1].id:
      return baseProfile(userId, displayName || DEMO_USERS[1].fullName, {
        wallet_balance: 200_000,
        trust_score: 98,
        completed_orders_count: 13,
        total_orders_count: 13,
        avg_packing_minutes: 35,
        digital_skin_id: skinOverride,
      });
    case DEMO_USERS[2].id:
      return baseProfile(userId, displayName || DEMO_USERS[2].fullName, {
        wallet_balance: 150_000,
        trust_score: 96,
        completed_orders_count: 8,
        total_orders_count: 9,
        avg_packing_minutes: 48,
        digital_skin_id: skinOverride,
      });
    case DEMO_USERS[3].id:
      return baseProfile(userId, displayName || DEMO_USERS[3].fullName, {
        is_admin: true,
        digital_skin_id: skinOverride,
      });
    case PEER_LOCAL_USER_ID:
      return baseProfile(PEER_LOCAL_USER_ID, displayName || PEER_ACCOUNT_NAME, {
        campus_area: PEER_ACCOUNT_CAMPUS,
        wallet_balance: PEER_INITIAL_WALLET_BALANCE,
        trust_score: 99,
        completed_orders_count: 5,
        total_orders_count: 5,
        avg_packing_minutes: 30,
        digital_skin_id: skinOverride ?? PEER_DEFAULT_SKIN_ID,
      });
    default:
      // Tài khoản thật vừa đăng ký ở chế độ cục bộ: chưa có Digital Skin ID cho tới khi làm Quiz
      return baseProfile(userId, displayName || 'Thành viên ReSkin', {
        wallet_balance: 500_000,
        digital_skin_id: skinOverride,
      });
  }
}

export function getOfflineCabinet(userId: string, now: Date): UserCabinetItemRow[] {
  if (userId !== MINH_ANH) return [];
  return [
    {
      id: 'c1111111-1111-4111-8111-111111111101',
      user_id: MINH_ANH,
      source_order_id: null,
      product_name: "Paula's Choice Clinical 0.3% Retinol + 2% Bakuchiol",
      brand: "Paula's Choice",
      inci_ingredients: ['Water', 'Dimethicone', 'Glycerin', 'Bakuchiol', 'Retinol', 'Peptides', 'Ceramide NP', 'Panthenol', 'Allantoin'],
      reaction_status: 'safe',
      usage_slot: 'PM',
      opened_at: isoDaysAgo(340, now),
      pao_months: 12,
      created_at: now.toISOString(),
    },
    {
      id: 'c1111111-1111-4111-8111-111111111102',
      user_id: MINH_ANH,
      source_order_id: null,
      product_name: 'Innisfree Green Tea Seed Serum (bản cũ)',
      brand: 'Innisfree',
      inci_ingredients: ['Water', 'Propanediol', 'Glycerin', 'Camellia Sinensis Seed Extract', 'Alcohol Denat', 'Fragrance', 'Linalool', 'Limonene'],
      reaction_status: 'irritated',
      usage_slot: 'BOTH',
      opened_at: isoDaysAgo(90, now),
      pao_months: 12,
      created_at: now.toISOString(),
    },
  ];
}

export function getOfflineBlacklist(userId: string, now: Date): UserAllergenBlacklistRow[] {
  if (userId !== MINH_ANH) return [];
  const updated = now.toISOString();
  return [
    { id: 'b1111111-1111-4111-8111-111111111101', user_id: userId, inci_name: 'Linalool', suspect_score: 92, reason_note: 'Xuất hiện trong Innisfree Green Tea Seed Serum (kích ứng), không có trong các sản phẩm hợp da.', updated_at: updated },
    { id: 'b1111111-1111-4111-8111-111111111102', user_id: userId, inci_name: 'Fragrance', suspect_score: 88, reason_note: 'Hương liệu tổng hợp có trong lịch sử kích ứng và sản phẩm gắn nhãn đỏ.', updated_at: updated },
    { id: 'b1111111-1111-4111-8111-111111111103', user_id: userId, inci_name: 'Alcohol Denat', suspect_score: 84, reason_note: 'Cồn khô gây châm chích vùng má da hỗn hợp.', updated_at: updated },
  ];
}

export function getOfflineNotifications(userId: string, now: Date): NotificationRow[] {
  if (userId !== MINH_ANH) return [];
  return [
    {
      id: 'n1111111-1111-4111-8111-111111111101',
      user_id: userId,
      type: 'pao_warning',
      title: "⚠️ Paula's Choice Retinol của bạn còn 25 ngày PAO",
      body: 'Hãy ưu tiên dùng hết trước khi sản phẩm quá hạn sau mở nắp.',
      link_url: '/cabinet',
      is_read: false,
      created_at: now.toISOString(),
    },
    {
      id: 'n1111111-1111-4111-8111-111111111102',
      user_id: userId,
      type: 'system',
      title: 'Chào mừng đến ReSkin 🌿',
      body: 'Làm Quiz 45 giây để hệ thống chấm điểm hợp da cho từng sản phẩm.',
      link_url: '/skin-quiz',
      is_read: false,
      created_at: now.toISOString(),
    },
  ];
}
