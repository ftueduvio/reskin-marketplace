// =====================================================================================
// ReSkin Domain Engine — Routine Ingredient Conflict Matrix (Phân hệ 6)
// Đối chiếu thành phần sản phẩm đang xem với các món đang dùng ('safe') trong tủ đồ
// cá nhân (xét cả usage_slot: 'AM' | 'PM' | 'BOTH') để cảnh báo xung đột hoạt chất.
// =====================================================================================

import type { CategorySlug, ReactionStatus, UsageSlot } from '@/types/database';
import { classifyInciList, type ClassifiedInciProfile } from './inci-dictionary';

export type ConflictSeverity = 'high' | 'medium';

export type ConflictRuleId =
  | 'AHA_BHA_WITH_RETINOID'
  | 'BPO_WITH_RETINOID'
  | 'RETINOID_WITH_AM_ROUTINE'
  | 'VITAMIN_C_WITH_NIACINAMIDE';

export interface RoutineTargetProductInput {
  readonly title: string;
  readonly category_slug?: CategorySlug;
  readonly inci_ingredients: readonly string[];
  readonly intended_usage_slot?: UsageSlot;
}

export interface RoutineCabinetItemInput {
  readonly id: string;
  readonly product_name: string;
  readonly inci_ingredients: readonly string[];
  readonly reaction_status: ReactionStatus;
  readonly usage_slot: UsageSlot;
}

export interface RoutineConflict {
  readonly ruleId: ConflictRuleId;
  readonly severity: ConflictSeverity;
  readonly conflictingCabinetItemId: string;
  readonly conflictingProductName: string;
  readonly conflictingSlot: UsageSlot;
  readonly targetActives: readonly string[];
  readonly cabinetActives: readonly string[];
  readonly title: string;
  readonly warningMessage: string;
  readonly recommendation: string;
}

function hasAhaOrBha(profile: ClassifiedInciProfile): boolean {
  return profile.groups.has('aha') || profile.groups.has('bha');
}

function hasPureVitaminC(profile: ClassifiedInciProfile): boolean {
  // Chỉ cảnh báo với Vitamin C dạng Ascorbic Acid nguyên chất (isStrongActive)
  return profile.entries.some(
    (e) => e.group === 'vitamin_c' && e.isStrongActive
  );
}

function getGroupNames(
  profile: ClassifiedInciProfile,
  groups: readonly ('aha' | 'bha' | 'retinoid' | 'benzoyl_peroxide' | 'vitamin_c' | 'niacinamide')[]
): string[] {
  const groupSet = new Set<string>(groups);
  return profile.entries
    .filter((e) => groupSet.has(e.group))
    .map((e) => e.canonicalName);
}

const USAGE_SLOT_VI: Record<UsageSlot, string> = {
  AM: 'buổi sáng',
  PM: 'buổi tối',
  BOTH: 'buổi sáng và tối',
};

function slotsOverlap(a: UsageSlot, b: UsageSlot): boolean {
  if (a === 'BOTH' || b === 'BOTH') return true;
  return a === b;
}

function inferTargetSlot(
  product: RoutineTargetProductInput,
  profile: ClassifiedInciProfile
): UsageSlot {
  if (product.intended_usage_slot) return product.intended_usage_slot;
  if (product.category_slug === 'sunscreen') return 'AM';
  if (profile.groups.has('retinoid')) return 'PM';
  return 'BOTH';
}

/**
 * Quét ma trận xung đột hoạt chất giữa sản phẩm mục tiêu và tủ đồ cá nhân ('safe').
 */
export function detectRoutineConflicts(
  targetProduct: RoutineTargetProductInput,
  cabinetItems: readonly RoutineCabinetItemInput[]
): RoutineConflict[] {
  const targetProfile = classifyInciList(targetProduct.inci_ingredients);
  const targetSlot = inferTargetSlot(targetProduct, targetProfile);

  const safeCabinet = cabinetItems.filter((item) => item.reaction_status === 'safe');
  if (safeCabinet.length === 0) {
    return [];
  }

  const conflicts: RoutineConflict[] = [];
  const seenKeys = new Set<string>();

  const pushConflict = (conflict: RoutineConflict): void => {
    const key = `${conflict.ruleId}:${conflict.conflictingCabinetItemId}`;
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    conflicts.push(conflict);
  };

  const targetHasAhaBha = hasAhaOrBha(targetProfile);
  const targetHasRetinoid = targetProfile.groups.has('retinoid');
  const targetHasBpo = targetProfile.groups.has('benzoyl_peroxide');
  const targetHasVitC = hasPureVitaminC(targetProfile);
  const targetHasNiacinamide = targetProfile.groups.has('niacinamide');

  for (const cabItem of safeCabinet) {
    const cabProfile = classifyInciList(cabItem.inci_ingredients);
    const overlap = slotsOverlap(targetSlot, cabItem.usage_slot);

    const cabHasAhaBha = hasAhaOrBha(cabProfile);
    const cabHasRetinoid = cabProfile.groups.has('retinoid');
    const cabHasBpo = cabProfile.groups.has('benzoyl_peroxide');
    const cabHasVitC = hasPureVitaminC(cabProfile);
    const cabHasNiacinamide = cabProfile.groups.has('niacinamide');

    // Quy tắc 1: AHA/BHA + Retinol/Retinoids (Nguy cơ cao)
    if (overlap && ((targetHasAhaBha && cabHasRetinoid) || (targetHasRetinoid && cabHasAhaBha))) {
      const targetActives = targetHasAhaBha
        ? getGroupNames(targetProfile, ['aha', 'bha'])
        : getGroupNames(targetProfile, ['retinoid']);
      const cabinetActives = cabHasRetinoid
        ? getGroupNames(cabProfile, ['retinoid'])
        : getGroupNames(cabProfile, ['aha', 'bha']);

      pushConflict({
        ruleId: 'AHA_BHA_WITH_RETINOID',
        severity: 'high',
        conflictingCabinetItemId: cabItem.id,
        conflictingProductName: cabItem.product_name,
        conflictingSlot: cabItem.usage_slot,
        targetActives,
        cabinetActives,
        title: 'Xung đột mạnh: AHA/BHA và Retinoids',
        warningMessage: `Sản phẩm này chứa ${targetActives.join(', ')}. Tủ đồ ${USAGE_SLOT_VI[cabItem.usage_slot]} của bạn đang dùng "${cabItem.product_name}" chứa ${cabinetActives.join(', ')}. Dùng cùng buổi có thể gây kích ứng mạnh hoặc bỏng rát da.`,
        recommendation: 'Nên dùng xen kẽ ngày hoặc tách riêng buổi sáng và buổi tối.',
      });
    }

    // Quy tắc 2: Benzoyl Peroxide + Retinol/Retinoids (Nguy cơ cao)
    if (overlap && ((targetHasBpo && cabHasRetinoid) || (targetHasRetinoid && cabHasBpo))) {
      const targetActives = targetHasBpo
        ? getGroupNames(targetProfile, ['benzoyl_peroxide'])
        : getGroupNames(targetProfile, ['retinoid']);
      const cabinetActives = cabHasRetinoid
        ? getGroupNames(cabProfile, ['retinoid'])
        : getGroupNames(cabProfile, ['benzoyl_peroxide']);

      pushConflict({
        ruleId: 'BPO_WITH_RETINOID',
        severity: 'high',
        conflictingCabinetItemId: cabItem.id,
        conflictingProductName: cabItem.product_name,
        conflictingSlot: cabItem.usage_slot,
        targetActives,
        cabinetActives,
        title: 'Xung đột mạnh: Benzoyl Peroxide và Retinoids',
        warningMessage: `${targetActives.join(', ')} và ${cabinetActives.join(', ')} trong "${cabItem.product_name}" có thể oxy hóa làm giảm hiệu quả và gây khô bong mạnh khi thoa cùng buổi.`,
        recommendation: 'Tách Benzoyl Peroxide sang buổi sáng kèm chống nắng và giữ Retinoids ở buổi tối, hoặc dùng cách ngày.',
      });
    }

    // Quy tắc 3: Retinol/Retinoids + sản phẩm dùng buổi sáng ('AM')
    if (
      (targetHasRetinoid && cabItem.usage_slot === 'AM') ||
      (targetSlot === 'AM' && cabHasRetinoid && (cabItem.usage_slot === 'AM' || cabItem.usage_slot === 'BOTH'))
    ) {
      const targetActives = targetHasRetinoid
        ? getGroupNames(targetProfile, ['retinoid'])
        : [targetProduct.title];
      const cabinetActives = cabHasRetinoid
        ? getGroupNames(cabProfile, ['retinoid'])
        : [cabItem.product_name];

      pushConflict({
        ruleId: 'RETINOID_WITH_AM_ROUTINE',
        severity: 'high',
        conflictingCabinetItemId: cabItem.id,
        conflictingProductName: cabItem.product_name,
        conflictingSlot: cabItem.usage_slot,
        targetActives,
        cabinetActives,
        title: 'Cảnh báo lịch dùng: Retinoids vào buổi sáng',
        warningMessage: `Retinoids dễ bị phân hủy dưới tia UV và làm da nhạy cảm ánh nắng khi kết hợp cùng sản phẩm buổi sáng "${cabItem.product_name}".`,
        recommendation: 'Chỉ sử dụng Retinoids vào buổi tối và thoa kem chống nắng SPF 50+ đầy đủ vào buổi sáng.',
      });
    }

    // Quy tắc 4: Vitamin C (Ascorbic Acid) + Niacinamide (Mức trung bình)
    if (overlap && ((targetHasVitC && cabHasNiacinamide) || (targetHasNiacinamide && cabHasVitC))) {
      const targetActives = targetHasVitC
        ? getGroupNames(targetProfile, ['vitamin_c'])
        : getGroupNames(targetProfile, ['niacinamide']);
      const cabinetActives = cabHasNiacinamide
        ? getGroupNames(cabProfile, ['niacinamide'])
        : getGroupNames(cabProfile, ['vitamin_c']);

      pushConflict({
        ruleId: 'VITAMIN_C_WITH_NIACINAMIDE',
        severity: 'medium',
        conflictingCabinetItemId: cabItem.id,
        conflictingProductName: cabItem.product_name,
        conflictingSlot: cabItem.usage_slot,
        targetActives,
        cabinetActives,
        title: 'Lưu ý kết hợp: Vitamin C và Niacinamide',
        warningMessage: `Sản phẩm chứa ${targetActives.join(', ')} khi xếp lớp ngay với "${cabItem.product_name}" chứa ${cabinetActives.join(', ')} có thể gây ửng đỏ nhẹ ở làn da nhạy cảm do chênh lệch pH.`,
        recommendation: 'Chờ cách nhau 15–20 phút giữa hai lớp hoặc tách Vitamin C dùng buổi sáng và Niacinamide dùng buổi tối.',
      });
    }
  }

  // Sắp xếp cảnh báo mức 'high' lên trước 'medium'
  conflicts.sort((a, b) => {
    if (a.severity === b.severity) return 0;
    return a.severity === 'high' ? -1 : 1;
  });

  return conflicts;
}
