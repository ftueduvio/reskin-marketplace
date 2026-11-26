// =====================================================================================
// ReSkin Domain Engine — PAO Countdown & Hygiene Gate (Phân hệ 2.2 & 6)
// Tính tiến trình hạn sau mở nắp (PAO) theo 4 nấc trực quan, kiểm duyệt vệ sinh
// khi đăng bán và lọc cảnh báo <= 30 ngày cho tủ đồ cá nhân.
// Hỗ trợ truyền `referenceDate` để tua nhanh thời gian trong Simulation Sandbox.
// =====================================================================================

import type { ProductCategory, VolumeTier } from '@/types/database';

export type PaoTier = 'green' | 'yellow' | 'red' | 'expired';

export interface PaoStatusResult {
  readonly isOpened: boolean;
  readonly isExpired: boolean;
  readonly isListingAllowed: boolean;
  readonly tier: PaoTier;
  /** Phần trăm thời hạn PAO đã trôi qua (0–100) */
  readonly elapsedPercent: number;
  /** Số ngày an toàn còn lại (âm nếu đã quá hạn) */
  readonly remainingDays: number;
  /** Ngày hết an toàn (ISO YYYY-MM-DD), null nếu chưa mở nắp và không có HSD */
  readonly safeUntilDate: string | null;
  readonly remainingLabel: string;
}

export interface ListingHygieneInput {
  readonly product_category: ProductCategory;
  readonly volume_tier: VolumeTier;
  readonly is_opened: boolean;
  readonly opened_at: string | Date | null;
  readonly expiry_date: string | Date;
  readonly pao_months: number;
  readonly total_capacity_ml?: number;
  readonly remaining_capacity_ml?: number;
}

export interface ListingHygieneResult {
  readonly valid: boolean;
  readonly errors: readonly string[];
  readonly paoStatus: PaoStatusResult;
}

export interface PaoCabinetItemInput {
  readonly id: string;
  readonly product_name: string;
  readonly brand: string;
  readonly opened_at: string | null;
  readonly pao_months: number;
}

export interface ExpiringCabinetAlert {
  readonly itemId: string;
  readonly productName: string;
  readonly brand: string;
  readonly remainingDays: number;
  readonly safeUntilDate: string;
  readonly tier: Extract<PaoTier, 'red' | 'expired' | 'yellow'>;
  readonly alertMessage: string;
}

const MS_PER_DAY = 86_400_000;

/** Chuyển Date hoặc chuỗi YYYY-MM-DD / ISO sang mốc 00:00:00 UTC để tránh lệch múi giờ */
function toUtcDay(input: string | Date): Date {
  if (input instanceof Date) {
    return new Date(Date.UTC(input.getUTCFullYear(), input.getUTCMonth(), input.getUTCDate()));
  }
  const trimmed = input.trim();
  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (dateOnlyMatch) {
    const year = Number(dateOnlyMatch[1]);
    const month = Number(dateOnlyMatch[2]) - 1;
    const day = Number(dateOnlyMatch[3]);
    return new Date(Date.UTC(year, month, day));
  }
  const parsed = new Date(trimmed);
  return new Date(Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate()));
}

function formatUtcIsoDate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Cộng thêm số tháng vào ngày UTC, tự kẹp cuối tháng (vd 31/01 + 1M = 28/02) */
function addMonthsUtc(base: Date, months: number): Date {
  const targetYear = base.getUTCFullYear();
  const targetMonthIndex = base.getUTCMonth() + months;
  const normalizedYear = targetYear + Math.floor(targetMonthIndex / 12);
  const normalizedMonth = ((targetMonthIndex % 12) + 12) % 12;
  const maxDayInMonth = new Date(Date.UTC(normalizedYear, normalizedMonth + 1, 0)).getUTCDate();
  const clampedDay = Math.min(base.getUTCDate(), maxDayInMonth);
  return new Date(Date.UTC(normalizedYear, normalizedMonth, clampedDay));
}

function diffDaysUtc(later: Date, earlier: Date): number {
  return Math.round((later.getTime() - earlier.getTime()) / MS_PER_DAY);
}

function formatRemainingLabel(remainingDays: number, tier: PaoTier, isOpened: boolean): string {
  if (tier === 'expired' || remainingDays <= 0) {
    return 'Đã quá hạn — Không được đăng';
  }
  if (!isOpened) {
    const months = Math.max(1, Math.round(remainingDays / 30));
    return `Nguyên seal — HSD còn ${months} tháng`;
  }
  if (remainingDays <= 30) {
    return `Còn ${remainingDays} ngày — Sắp hết hạn!`;
  }
  const months = Math.max(1, Math.round(remainingDays / 30));
  if (tier === 'red') {
    return `Còn ${months} tháng — Mua nhanh!`;
  }
  return `Còn ${months} tháng`;
}

/**
 * Tính trạng thái PAO và 4 nấc trực quan:
 *   * 'green'   : 0–30%
 *   * 'yellow'  : 31–79%
 *   * 'red'     : 80–99%
 *   * 'expired' : >= 100% (hoặc quá HSD)
 */
export function calculatePaoStatus(
  openedAt: string | Date | null | undefined,
  paoMonths: number,
  expiryDate?: string | Date | null,
  referenceDate: string | Date = new Date()
): PaoStatusResult {
  const refDay = toUtcDay(referenceDate);
  const expDay = expiryDate ? toUtcDay(expiryDate) : null;
  const safePaoMonths = Math.max(1, Math.trunc(paoMonths));

  // Trường hợp chưa mở nắp (nguyên seal)
  if (!openedAt) {
    if (!expDay) {
      return {
        isOpened: false,
        isExpired: false,
        isListingAllowed: true,
        tier: 'green',
        elapsedPercent: 0,
        remainingDays: safePaoMonths * 30,
        safeUntilDate: null,
        remainingLabel: 'Nguyên seal — chưa mở nắp',
      };
    }

    const remainingDays = diffDaysUtc(expDay, refDay);
    const isExpired = remainingDays <= 0;
    const tier: PaoTier = isExpired ? 'expired' : remainingDays <= 30 ? 'red' : 'green';
    return {
      isOpened: false,
      isExpired,
      isListingAllowed: !isExpired,
      tier,
      elapsedPercent: isExpired ? 100 : 0,
      remainingDays,
      safeUntilDate: formatUtcIsoDate(expDay),
      remainingLabel: formatRemainingLabel(remainingDays, tier, false),
    };
  }

  // Trường hợp đã mở nắp: safeUntil = min(openedAt + paoMonths, expiryDate)
  const openedDay = toUtcDay(openedAt);
  const paoEndDay = addMonthsUtc(openedDay, safePaoMonths);
  const safeUntil =
    expDay && expDay.getTime() < paoEndDay.getTime() ? expDay : paoEndDay;

  const totalDays = Math.max(1, diffDaysUtc(safeUntil, openedDay));
  const elapsedDays = Math.max(0, diffDaysUtc(refDay, openedDay));
  const remainingDays = diffDaysUtc(safeUntil, refDay);

  const rawPercent = Math.round((elapsedDays / totalDays) * 100);
  const isExpired = remainingDays <= 0 || rawPercent >= 100;
  const elapsedPercent = isExpired ? 100 : Math.max(0, Math.min(99, rawPercent));

  let tier: PaoTier;
  if (isExpired) {
    tier = 'expired';
  } else if (elapsedPercent <= 30) {
    tier = 'green';
  } else if (elapsedPercent <= 79) {
    tier = 'yellow';
  } else {
    tier = 'red';
  }

  return {
    isOpened: true,
    isExpired,
    isListingAllowed: !isExpired,
    tier,
    elapsedPercent,
    remainingDays,
    safeUntilDate: formatUtcIsoDate(safeUntil),
    remainingLabel: formatRemainingLabel(remainingDays, tier, true),
  };
}

/**
 * Cổng kiểm duyệt vệ sinh & hạn dùng khi người bán đăng sản phẩm (Phân hệ 2.2 & 6).
 */
export function validateListingHygiene(
  input: ListingHygieneInput,
  referenceDate: string | Date = new Date()
): ListingHygieneResult {
  const errors: string[] = [];

  const paoStatus = calculatePaoStatus(
    input.is_opened ? input.opened_at : null,
    input.pao_months,
    input.expiry_date,
    referenceDate
  );

  // 1. Chặn hàng đã hết HSD hoặc quá hạn PAO
  if (paoStatus.isExpired) {
    errors.push(
      input.is_opened
        ? `Sản phẩm đã quá hạn an toàn sau mở nắp (PAO ${input.pao_months}M) hoặc quá hạn sử dụng — không được phép đăng bán.`
        : 'Sản phẩm đã quá hạn sử dụng (HSD) — không được phép đăng bán.'
    );
  }

  // 2. Nhất quán trạng thái mở nắp
  if (input.is_opened && !input.opened_at) {
    errors.push('Vui lòng chọn ngày mở nắp lần đầu đối với sản phẩm đã mở.');
  }
  if (input.is_opened && input.volume_tier === 'unopened_100') {
    errors.push('Sản phẩm đã mở nắp không thể chọn tình trạng "Nguyên seal 100%".');
  }
  if (!input.is_opened && input.volume_tier !== 'unopened_100') {
    errors.push('Sản phẩm chưa mở nắp phải có tình trạng "Nguyên seal 100%".');
  }

  // 3. Quy chuẩn vệ sinh nhóm son kem / cushion (chỉ duyệt nguyên seal hoặc mới swatch 1–2 lần)
  if (
    input.product_category === 'liquid_lip_cushion' &&
    input.volume_tier !== 'unopened_100' &&
    input.volume_tier !== '90-95%'
  ) {
    errors.push(
      'Nhóm son kem / cushion có nguy cơ vệ sinh cao — chỉ duyệt hàng nguyên seal hoặc mới swatch 1–2 lần (90–95%) kèm ảnh đầu cọ/bông mút rõ nét.'
    );
  }

  // 4. Dung tích hợp lệ
  if (
    input.total_capacity_ml !== undefined &&
    input.remaining_capacity_ml !== undefined &&
    input.remaining_capacity_ml > input.total_capacity_ml
  ) {
    errors.push('Dung tích còn lại không thể lớn hơn tổng dung tích chai.');
  }

  return {
    valid: errors.length === 0,
    errors,
    paoStatus,
  };
}

/**
 * Lọc các sản phẩm trong tủ đồ cá nhân sắp hết PAO (<= thresholdDays, mặc định 30 ngày) hoặc đã quá hạn.
 */
export function getExpiringCabinetAlerts(
  cabinetItems: readonly PaoCabinetItemInput[],
  referenceDate: string | Date = new Date(),
  thresholdDays = 30
): ExpiringCabinetAlert[] {
  const alerts: ExpiringCabinetAlert[] = [];

  for (const item of cabinetItems) {
    if (!item.opened_at) continue;

    const status = calculatePaoStatus(item.opened_at, item.pao_months, null, referenceDate);
    if (!status.safeUntilDate || status.remainingDays > thresholdDays) {
      continue;
    }

    const alertTier: Extract<PaoTier, 'red' | 'expired' | 'yellow'> =
      status.isExpired ? 'expired' : status.tier === 'yellow' ? 'yellow' : 'red';

    const alertMessage = status.isExpired
      ? `⛔ ${item.product_name} đã quá hạn PAO (${Math.abs(status.remainingDays)} ngày trước) — nên ngừng sử dụng để tránh kích ứng da.`
      : `⚠️ ${item.product_name} của bạn còn ${status.remainingDays} ngày PAO (hết hạn an toàn ${status.safeUntilDate}).`;

    alerts.push({
      itemId: item.id,
      productName: item.product_name,
      brand: item.brand,
      remainingDays: status.remainingDays,
      safeUntilDate: status.safeUntilDate,
      tier: alertTier,
      alertMessage,
    });
  }

  alerts.sort((a, b) => a.remainingDays - b.remainingDays);
  return alerts;
}
