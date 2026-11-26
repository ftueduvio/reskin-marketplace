// =====================================================================================
// ReSkin — Danh sách tài khoản demo (khớp supabase/seed.sql). An toàn import ở Client.
// CHỈ dành cho môi trường mô phỏng: chuyển vai 1 chạm, không cần mật khẩu.
// =====================================================================================

export type DemoRole = 'buyer' | 'seller' | 'arbiter';

export interface DemoUserOption {
  readonly id: string;
  readonly fullName: string;
  readonly shortName: string;
  readonly initials: string;
  readonly role: DemoRole;
  readonly roleLabel: string;
  readonly description: string;
}

export const DEMO_USERS = [
  {
    id: '11111111-1111-4111-8111-111111111111',
    fullName: 'Minh Anh',
    shortName: 'Minh Anh',
    initials: 'MA',
    role: 'buyer',
    roleLabel: 'Người mua',
    description: 'Sinh viên ĐH FTU · Da hỗn hợp · Cool tone',
  },
  {
    id: '22222222-2222-4222-8222-222222222222',
    fullName: 'Khánh Linh (FTU K62)',
    shortName: 'Khánh Linh',
    initials: 'KL',
    role: 'seller',
    roleLabel: 'Người bán FTU',
    description: 'Người bán uy tín · 13 đơn thành công',
  },
  {
    id: '33333333-3333-4333-8333-333333333333',
    fullName: 'Thảo Vy (FTU K61)',
    shortName: 'Thảo Vy',
    initials: 'TV',
    role: 'seller',
    roleLabel: 'Người bán FTU',
    description: 'Người bán uy tín · 8 đơn thành công',
  },
  {
    id: '44444444-4444-4444-8444-444444444444',
    fullName: 'Trọng tài ReSkin',
    shortName: 'Trọng tài',
    initials: 'TT',
    role: 'arbiter',
    roleLabel: 'Trọng tài',
    description: 'Duyệt khiếu nại & chế tài',
  },
] as const satisfies readonly DemoUserOption[];

export const DEFAULT_DEMO_USER = DEMO_USERS[0];
export const DEFAULT_DEMO_USER_ID: string = DEFAULT_DEMO_USER.id;

export function findDemoUser(id: string | null | undefined): DemoUserOption | undefined {
  if (!id) return undefined;
  return DEMO_USERS.find((user) => user.id === id);
}
