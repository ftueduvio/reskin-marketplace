// =====================================================================================
// ReSkin Domain Engine — Compatibility Match Engine (Phân hệ 1.4)
// Chấm điểm tương thích 0–100% hoàn toàn bằng hàm thuần TypeScript (0ms latency).
//   * 90–100% ('green') : An toàn, hợp nền da & tone màu
//   * 70–89%  ('yellow'): Không dính blacklist nhưng chứa hoạt chất mạnh cần làm quen
//   * < 70%   ('red')   : Dính Personal Blacklist / tiền sử kích ứng / lệch tone makeup
// =====================================================================================

import type {
  DigitalSkinId,
  ProductCategory,
  ProductRow,
  ProductUndertone,
  SkinType,
  UserAllergenBlacklistRow,
} from '@/types/database';
import {
  classifyInciList,
  lookupInciEntry,
  normalizeInciName,
  type InciGroup,
} from './inci-dictionary';

export type CompatibilityTier = 'green' | 'yellow' | 'red';

export type CompatibilityBadgeLabel =
  | 'Hợp da bạn'
  | 'Cần lưu ý'
  | 'Không khuyến nghị';

export interface CompatibilityProductInput {
  readonly id: string;
  readonly title: string;
  readonly product_category: ProductCategory;
  readonly undertone: ProductUndertone;
  readonly inci_ingredients: readonly string[];
}

export type BlacklistEntryInput = Pick<
  UserAllergenBlacklistRow,
  'inci_name' | 'suspect_score'
>;

export interface CompatibilityResult {
  readonly score: number;
  readonly tier: CompatibilityTier;
  readonly badgeLabel: CompatibilityBadgeLabel;
  readonly whyThisFitsYou: string;
  readonly matchedBenefits: readonly string[];
  readonly warnings: readonly string[];
  readonly blacklistedHits: readonly string[];
  readonly toneMismatch: boolean;
  readonly strongActivesFound: readonly string[];
}

export interface ScoredProduct<T extends CompatibilityProductInput = ProductRow> {
  readonly product: T;
  readonly compatibility: CompatibilityResult;
}

const SKIN_TYPE_LABEL_VI: Record<SkinType, string> = {
  oily: 'da dầu',
  dry: 'da khô',
  combination: 'da hỗn hợp',
  sensitive: 'da nhạy cảm',
  normal: 'da thường',
};

const UNDERTONE_LABEL_LOWER: Record<Exclude<ProductUndertone, 'None'>, string> = {
  Cool: 'sắc độ da lạnh',
  Warm: 'sắc độ da ấm',
  Neutral: 'sắc độ da trung tính',
};

function clampScore(value: number, min = 0, max = 100): number {
  return Math.max(min, Math.min(max, Math.round(value)));
}

/** Chuyển chuỗi tiền sử kích ứng (tiếng Việt hoặc INCI) sang tập nhóm / tên INCI chuẩn hóa */
function resolveIrritationHistory(history: readonly string[]): {
  groups: Set<InciGroup>;
  names: Set<string>;
} {
  const groups = new Set<InciGroup>();
  const names = new Set<string>();

  for (const item of history) {
    const norm = normalizeInciName(item);
    if (!norm) continue;
    names.add(norm);

    const entry = lookupInciEntry(item);
    if (entry) {
      groups.add(entry.group);
    }

    if (norm.includes('cồn') || norm.includes('alcohol') || norm.includes('ethanol')) {
      groups.add('drying_alcohol');
    }
    if (
      norm.includes('hương liệu') ||
      norm.includes('fragrance') ||
      norm.includes('parfum') ||
      norm.includes('tinh dầu')
    ) {
      groups.add('fragrance');
    }
    if (norm.includes('acid') || norm.includes('aha') || norm.includes('bha')) {
      groups.add('aha');
      groups.add('bha');
    }
    if (norm.includes('retinol') || norm.includes('retinoid')) {
      groups.add('retinoid');
    }
    if (norm.includes('dầu khoáng') || norm.includes('mineral oil') || norm.includes('bít tắc')) {
      groups.add('comedogenic');
    }
  }

  return { groups, names };
}

/** Xác định người dùng đã quen dùng hoạt chất thuộc nhóm đang xét chưa */
function hasActiveExperience(
  activeIngredients: readonly string[],
  group: InciGroup
): boolean {
  for (const raw of activeIngredients) {
    const norm = normalizeInciName(raw);
    const entry = lookupInciEntry(raw);
    if (entry && entry.group === group) return true;
    if (group === 'aha' && norm.includes('aha')) return true;
    if (group === 'bha' && norm.includes('bha')) return true;
    if (group === 'retinoid' && norm.includes('retin')) return true;
    if (group === 'vitamin_c' && (norm.includes('vitamin c') || norm.includes('ascorb'))) {
      return true;
    }
    if (group === 'benzoyl_peroxide' && (norm.includes('benzoyl') || norm === 'bpo')) {
      return true;
    }
  }
  return false;
}

/**
 * Chấm điểm tương thích giữa 1 sản phẩm với Digital Skin ID & Personal Blacklist của người mua.
 */
export function evaluateCompatibility(
  product: CompatibilityProductInput,
  digitalSkinId: DigitalSkinId | null,
  blacklist: readonly BlacklistEntryInput[] = []
): CompatibilityResult {
  const classified = classifyInciList(product.inci_ingredients);
  const matchedBenefits: string[] = [];
  const warnings: string[] = [];
  const blacklistedHits: string[] = [];
  const strongActivesFound = classified.strongActives.map((e) => e.canonicalName);

  // 1. Đối chiếu Personal Blacklist
  const normalizedBlacklist = new Map<string, string>();
  for (const item of blacklist) {
    const norm = normalizeInciName(item.inci_name);
    if (norm) normalizedBlacklist.set(norm, item.inci_name);
  }

  for (const rawInci of product.inci_ingredients) {
    const norm = normalizeInciName(rawInci);
    const directHit = normalizedBlacklist.get(norm);
    if (directHit) {
      if (!blacklistedHits.includes(directHit)) blacklistedHits.push(directHit);
      continue;
    }
    // Kiểm tra khớp theo tên chuẩn trong từ điển (vd: "Parfum" khớp Blacklist "Fragrance")
    const entry = lookupInciEntry(rawInci);
    if (entry) {
      const canonicalHit = normalizedBlacklist.get(normalizeInciName(entry.canonicalName));
      if (canonicalHit && !blacklistedHits.includes(canonicalHit)) {
        blacklistedHits.push(canonicalHit);
      }
    }
  }

  let hasRedFlag = false;
  let score = digitalSkinId ? 93 : 90;

  if (blacklistedHits.length > 0) {
    hasRedFlag = true;
    score -= 35 + Math.min(20, (blacklistedHits.length - 1) * 10);
    warnings.push(
      `Chứa thành phần trong Danh sách thành phần cần tránh của bạn: ${blacklistedHits.join(', ')}.`
    );
  }

  // 2. Đối chiếu tiền sử kích ứng từ Digital Skin ID
  const irritationHits: string[] = [];
  if (digitalSkinId && digitalSkinId.irritation_history.length > 0) {
    const resolved = resolveIrritationHistory(digitalSkinId.irritation_history);

    for (const rawInci of product.inci_ingredients) {
      const norm = normalizeInciName(rawInci);
      const entry = lookupInciEntry(rawInci);
      const matchedDirect = resolved.names.has(norm);
      const matchedGroup =
        entry !== null &&
        entry.isIrritant &&
        resolved.groups.has(entry.group);

      if (matchedDirect || matchedGroup) {
        const label = entry ? entry.canonicalName : rawInci.trim();
        if (!irritationHits.includes(label) && !blacklistedHits.includes(label)) {
          irritationHits.push(label);
        }
      }
    }

    if (irritationHits.length > 0) {
      hasRedFlag = true;
      score -= 30 + Math.min(15, (irritationHits.length - 1) * 8);
      warnings.push(
        `Chứa thành phần trùng tiền sử kích ứng: ${irritationHits.join(', ')}.`
      );
    }
  }

  // 3. Đối chiếu Undertone cho nhóm trang điểm (son / cushion)
  let toneMismatch = false;
  const isMakeup = product.product_category !== 'skincare_liquid';
  if (isMakeup && product.undertone !== 'None' && digitalSkinId) {
    if (product.undertone === digitalSkinId.undertone) {
      score += 4;
      matchedBenefits.push(`Khớp chuẩn ${UNDERTONE_LABEL_LOWER[digitalSkinId.undertone]} của bạn`);
    } else if (
      product.undertone === 'Neutral' ||
      digitalSkinId.undertone === 'Neutral'
    ) {
      score += 1;
      matchedBenefits.push('Sắc độ hài hòa, dễ dùng với nền da của bạn');
    } else {
      toneMismatch = true;
      hasRedFlag = true;
      score -= 34;
      warnings.push(
        `Lệch sắc độ màu: sản phẩm thuộc ${UNDERTONE_LABEL_LOWER[product.undertone]} trong khi da bạn là ${UNDERTONE_LABEL_LOWER[digitalSkinId.undertone]}.`
      );
    }
  }

  // 4. Đánh giá hoạt chất đặc trị nồng độ mạnh (AHA/BHA, Retinoids, Benzoyl Peroxide, Vitamin C nguyên chất)
  let needsCautionActive = false;
  if (classified.strongActives.length > 0) {
    const isSensitive = digitalSkinId?.skin_type === 'sensitive';
    const unfamiliarActives = classified.strongActives.filter((entry) => {
      if (!digitalSkinId) return true;
      return !hasActiveExperience(digitalSkinId.active_ingredients, entry.group);
    });

    if (isSensitive || unfamiliarActives.length > 0) {
      needsCautionActive = true;
      const activeNames = (
        unfamiliarActives.length > 0 ? unfamiliarActives : classified.strongActives
      )
        .map((e) => e.canonicalName)
        .join(', ');
      warnings.push(
        isSensitive
          ? `Chứa hoạt chất mạnh ${activeNames} trên nền da nhạy cảm — cần thử vùng nhỏ và dùng tần suất thấp.`
          : `Chứa hoạt chất đặc trị ${activeNames} chưa có trong quy trình chăm sóc da của bạn — nên làm quen từ từ 2–3 lần mỗi tuần.`
      );
    }
  }

  // 5. Ghi nhận lợi ích tích cực theo nền da & mục tiêu
  if (!classified.groups.has('drying_alcohol') && !classified.groups.has('fragrance')) {
    matchedBenefits.push('Không chứa cồn khô & hương liệu');
    score += 2;
  } else if (!classified.groups.has('drying_alcohol')) {
    matchedBenefits.push('Không chứa cồn khô');
  } else if (!classified.groups.has('fragrance')) {
    matchedBenefits.push('Không chứa hương liệu');
  }

  if (digitalSkinId) {
    const userConcerns = new Set(
      digitalSkinId.skin_concerns.map((c) => normalizeInciName(c))
    );

    // Cảnh báo nhẹ chất bít tắc cho da dầu / hỗn hợp (chưa đến mức đỏ nếu không trong blacklist)
    if (
      (digitalSkinId.skin_type === 'oily' || digitalSkinId.skin_type === 'combination') &&
      classified.groups.has('comedogenic')
    ) {
      score -= 6;
      warnings.push('Có thành phần dưỡng ẩm đậm đặc dễ gây bí nếu dùng cho da dầu/hỗn hợp.');
    }

    for (const entry of classified.entries) {
      if (entry.isIrritant) continue;

      const fitsSkin =
        entry.suitableForSkinTypes?.includes(digitalSkinId.skin_type) ?? false;
      const fitsConcern =
        entry.helpfulForConcerns?.some((c) => userConcerns.has(normalizeInciName(c))) ??
        false;

      if (fitsConcern) {
        score += 2;
        if (entry.group === 'niacinamide') {
          matchedBenefits.push('Kiểm soát dầu thừa & hỗ trợ se khít lỗ chân lông');
        } else if (entry.group === 'soothing') {
          matchedBenefits.push('Làm dịu da và hỗ trợ giảm đỏ mụn');
        } else if (entry.group === 'hydrating') {
          matchedBenefits.push('Cấp ẩm cân bằng & bảo vệ hàng rào da');
        } else if (entry.group === 'bha') {
          matchedBenefits.push('Hỗ trợ làm sạch sâu lỗ chân lông & giảm mụn ẩn');
        } else if (entry.group === 'vitamin_c') {
          matchedBenefits.push('Hỗ trợ làm sáng và mờ thâm mụn');
        }
      } else if (fitsSkin && matchedBenefits.length < 3) {
        score += 1;
      }
    }
  }

  // Khử trùng lặp matchedBenefits (tối đa 4 dòng gọn đẹp cho thẻ sản phẩm)
  const uniqueBenefits = Array.from(new Set(matchedBenefits)).slice(0, 4);

  // 6. Chốt khoảng điểm theo 3 phân tầng bắt buộc của Phân hệ 1.4
  let finalScore: number;
  let tier: CompatibilityTier;
  let badgeLabel: CompatibilityBadgeLabel;

  if (hasRedFlag) {
    finalScore = clampScore(Math.min(score, 64), 15, 69);
    tier = 'red';
    badgeLabel = 'Không khuyến nghị';
  } else if (needsCautionActive) {
    const baseYellow = digitalSkinId?.skin_type === 'sensitive' ? 76 : 82;
    const adjusted = Math.min(88, Math.max(72, baseYellow + (uniqueBenefits.length - 1) * 2));
    finalScore = clampScore(adjusted, 70, 89);
    tier = 'yellow';
    badgeLabel = 'Cần lưu ý';
  } else {
    finalScore = clampScore(Math.max(score, 90), 90, 100);
    tier = 'green';
    badgeLabel = 'Hợp da bạn';
  }

  // 7. Tổng hợp câu giải thích tự nhiên "Why this fits you"
  const whyThisFitsYou = buildWhyThisFitsYou({
    tier,
    digitalSkinId,
    uniqueBenefits,
    blacklistedHits,
    irritationHits,
    toneMismatch,
    productUndertone: product.undertone,
    strongActivesFound,
  });

  return {
    score: finalScore,
    tier,
    badgeLabel,
    whyThisFitsYou,
    matchedBenefits: uniqueBenefits,
    warnings,
    blacklistedHits,
    toneMismatch,
    strongActivesFound,
  };
}

function buildWhyThisFitsYou(ctx: {
  tier: CompatibilityTier;
  digitalSkinId: DigitalSkinId | null;
  uniqueBenefits: readonly string[];
  blacklistedHits: readonly string[];
  irritationHits: readonly string[];
  toneMismatch: boolean;
  productUndertone: ProductUndertone;
  strongActivesFound: readonly string[];
}): string {
  const skinLabel = ctx.digitalSkinId
    ? SKIN_TYPE_LABEL_VI[ctx.digitalSkinId.skin_type]
    : 'làn da của bạn';

  if (ctx.tier === 'red') {
    const reasons: string[] = [];
    if (ctx.blacklistedHits.length > 0) {
      reasons.push(`chứa ${ctx.blacklistedHits.join(', ')} nằm trong Danh sách thành phần cần tránh`);
    }
    if (ctx.irritationHits.length > 0) {
      reasons.push(`trùng tiền sử kích ứng: ${ctx.irritationHits.join(', ')}`);
    }
    if (ctx.toneMismatch && ctx.digitalSkinId && ctx.productUndertone !== 'None') {
      reasons.push(
        `lệch sắc độ màu giữa ${UNDERTONE_LABEL_LOWER[ctx.productUndertone]} và ${UNDERTONE_LABEL_LOWER[ctx.digitalSkinId.undertone]}`
      );
    }
    return `Không khuyến nghị cho ${skinLabel} vì ${reasons.join(' và ')}.`;
  }

  if (ctx.tier === 'yellow') {
    const actives = ctx.strongActivesFound.join(', ');
    return `Không chứa chất gây kích ứng nhưng có hoạt chất mạnh ${actives} — phù hợp ${skinLabel} nếu bắt đầu từ tần suất thấp.`;
  }

  const topReasons = ctx.uniqueBenefits.slice(0, 2);
  if (topReasons.length === 0) {
    return `Bảng thành phần an toàn, không xung đột với hồ sơ ${skinLabel}.`;
  }
  const joined = topReasons
    .map((r, idx) => (idx === 0 ? r : r.charAt(0).toLowerCase() + r.slice(1)))
    .join(', ');
  return `${joined} — an toàn tuyệt đối cho ${skinLabel}.`;
}

/**
 * Chấm điểm hàng loạt danh sách sản phẩm trong 1 lần duyệt bộ nhớ (không gây N+1 query ở RSC).
 */
export function scoreProductsForUser<T extends CompatibilityProductInput>(
  products: readonly T[],
  digitalSkinId: DigitalSkinId | null,
  blacklist: readonly BlacklistEntryInput[] = []
): ScoredProduct<T>[] {
  return products.map((product) => ({
    product,
    compatibility: evaluateCompatibility(product, digitalSkinId, blacklist),
  }));
}
