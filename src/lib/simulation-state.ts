import 'server-only';

import { cookies } from 'next/headers';

export const SIM_OFFSET_COOKIE = 'reskin_sim_offset_days';
export const ALLOWED_SIM_OFFSETS = [0, 25, 180, 365] as const;

export type SimOffsetDays = (typeof ALLOWED_SIM_OFFSETS)[number];

export function isAllowedSimOffset(value: number): value is SimOffsetDays {
  return (ALLOWED_SIM_OFFSETS as readonly number[]).includes(value);
}

/** Đọc độ lệch ngày mô phỏng từ cookie (mặc định 0 ngày) */
export async function getSimulationOffsetDays(): Promise<SimOffsetDays> {
  const store = await cookies();
  const raw = Number(store.get(SIM_OFFSET_COOKIE)?.value ?? '0');
  return isAllowedSimOffset(raw) ? raw : 0;
}

/** Trả về mốc thời gian hiện tại đã cộng thêm độ lệch ngày của Simulation Sandbox */
export async function getSimulatedNow(): Promise<Date> {
  const offsetDays = await getSimulationOffsetDays();
  const now = new Date();
  if (offsetDays === 0) return now;
  return new Date(now.getTime() + offsetDays * 86_400_000);
}

/** Chuỗi YYYY-MM-DD (UTC) theo mốc thời gian mô phỏng để truyền làm referenceDate cho PAO */
export async function getSimulatedReferenceDateIso(): Promise<string> {
  const simNow = await getSimulatedNow();
  return simNow.toISOString().slice(0, 10);
}
