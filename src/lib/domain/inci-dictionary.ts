// =====================================================================================
// ReSkin Domain Engine — Từ điển thành phần INCI chuẩn hóa (0ms latency, thuần TS)
// Dùng chung cho Compatibility Match, Cross-Elimination Blacklist và Routine Conflict.
// =====================================================================================

import type { SkinType } from '@/types/database';

export type InciGroup =
  | 'aha'
  | 'bha'
  | 'pha'
  | 'retinoid'
  | 'vitamin_c'
  | 'niacinamide'
  | 'benzoyl_peroxide'
  | 'azelaic_acid'
  | 'drying_alcohol'
  | 'fragrance'
  | 'comedogenic'
  | 'soothing'
  | 'hydrating';

export interface InciEntry {
  readonly canonicalName: string;
  readonly aliases: readonly string[];
  readonly group: InciGroup;
  readonly isStrongActive: boolean;
  readonly isIrritant: boolean;
  /** Trọng số xác suất gây kích ứng (0–40) dùng xếp hạng Cross-Elimination Blacklist */
  readonly allergenWeight: number;
  readonly vietnameseBenefit: string;
  readonly vietnameseRisk?: string;
  readonly suitableForSkinTypes?: readonly SkinType[];
  readonly helpfulForConcerns?: readonly string[];
}

export const INCI_DICTIONARY: readonly InciEntry[] = [
  // --- AHA ---
  {
    canonicalName: 'Glycolic Acid',
    aliases: ['glycolic acid', 'aha'],
    group: 'aha',
    isStrongActive: true,
    isIrritant: false,
    allergenWeight: 18,
    vietnameseBenefit: 'Tẩy tế bào chết bề mặt, làm sáng và mịn kết cấu da (AHA).',
    vietnameseRisk: 'Acid mạnh có thể gây châm chích trên da nhạy cảm hoặc khi dùng chung Retinol.',
    suitableForSkinTypes: ['oily', 'combination', 'normal'],
    helpfulForConcerns: ['dark_spots', 'texture', 'dullness'],
  },
  {
    canonicalName: 'Lactic Acid',
    aliases: ['lactic acid'],
    group: 'aha',
    isStrongActive: true,
    isIrritant: false,
    allergenWeight: 15,
    vietnameseBenefit: 'Tẩy da chết dịu nhẹ hơn Glycolic, hỗ trợ giữ ẩm bề mặt (AHA).',
    vietnameseRisk: 'Có thể gây kích ứng nếu kết hợp cùng buổi với Retinoids.',
    suitableForSkinTypes: ['dry', 'combination', 'normal'],
    helpfulForConcerns: ['dark_spots', 'texture'],
  },
  {
    canonicalName: 'Mandelic Acid',
    aliases: ['mandelic acid'],
    group: 'aha',
    isStrongActive: true,
    isIrritant: false,
    allergenWeight: 14,
    vietnameseBenefit: 'AHA phân tử lớn thấm chậm, hỗ trợ đều màu da và giảm mụn ẩn.',
    vietnameseRisk: 'Cần làm quen từ từ khi da nhạy cảm hoặc đang dùng Retinol.',
    suitableForSkinTypes: ['oily', 'combination', 'sensitive'],
    helpfulForConcerns: ['acne', 'dark_spots'],
  },

  // --- BHA ---
  {
    canonicalName: 'Salicylic Acid',
    aliases: ['salicylic acid', 'bha', 'capryloyl salicylic acid'],
    group: 'bha',
    isStrongActive: true,
    isIrritant: false,
    allergenWeight: 18,
    vietnameseBenefit: 'Tan trong dầu, làm sạch sâu lỗ chân lông và giảm mụn đầu đen/mụn viêm (BHA).',
    vietnameseRisk: 'Có thể gây khô căng hoặc đẩy mụn; tránh dùng chung buổi với Retinoids.',
    suitableForSkinTypes: ['oily', 'combination'],
    helpfulForConcerns: ['acne', 'blackheads', 'pores', 'oil_control'],
  },
  {
    canonicalName: 'Betaine Salicylate',
    aliases: ['betaine salicylate'],
    group: 'bha',
    isStrongActive: true,
    isIrritant: false,
    allergenWeight: 15,
    vietnameseBenefit: 'Dẫn xuất BHA dịu nhẹ giúp thông thoáng lỗ chân lông và giảm mụn đầu đen.',
    vietnameseRisk: 'Hoạt chất acid nên không nên xếp lớp cùng buổi với Retinol.',
    suitableForSkinTypes: ['oily', 'combination'],
    helpfulForConcerns: ['acne', 'blackheads', 'pores'],
  },

  // --- PHA ---
  {
    canonicalName: 'Gluconolactone',
    aliases: ['gluconolactone', 'lactobionic acid', 'pha'],
    group: 'pha',
    isStrongActive: false,
    isIrritant: false,
    allergenWeight: 8,
    vietnameseBenefit: 'Tẩy da chết thế hệ mới (PHA) dịu nhẹ, cấp ẩm tốt cho da nhạy cảm.',
    suitableForSkinTypes: ['sensitive', 'dry', 'combination', 'normal'],
    helpfulForConcerns: ['texture', 'pores'],
  },

  // --- Retinoids ---
  {
    canonicalName: 'Retinol',
    aliases: ['retinol', 'retinyl palmitate'],
    group: 'retinoid',
    isStrongActive: true,
    isIrritant: false,
    allergenWeight: 22,
    vietnameseBenefit: 'Tái tạo tế bào, cải thiện mụn, lỗ chân lông và dấu hiệu lão hóa.',
    vietnameseRisk: 'Hoạt chất mạnh dễ gây khô bong, nhạy cảm nắng; chỉ dùng buổi tối.',
    suitableForSkinTypes: ['oily', 'combination', 'normal'],
    helpfulForConcerns: ['acne', 'pores', 'aging', 'dark_spots'],
  },
  {
    canonicalName: 'Retinal',
    aliases: ['retinal', 'retinaldehyde'],
    group: 'retinoid',
    isStrongActive: true,
    isIrritant: false,
    allergenWeight: 24,
    vietnameseBenefit: 'Dẫn xuất Vitamin A hiệu lực nhanh hơn Retinol, hỗ trợ trị mụn và chống lão hóa.',
    vietnameseRisk: 'Cần làm quen tần suất thấp và chống nắng kỹ vào ban ngày.',
    suitableForSkinTypes: ['oily', 'combination', 'normal'],
    helpfulForConcerns: ['acne', 'aging'],
  },
  {
    canonicalName: 'Tretinoin',
    aliases: ['tretinoin', 'retinoic acid'],
    group: 'retinoid',
    isStrongActive: true,
    isIrritant: false,
    allergenWeight: 28,
    vietnameseBenefit: 'Retinoid đặc trị mạnh nhất cho mụn và tái tạo bề mặt da.',
    vietnameseRisk: 'Nguy cơ kích ứng cao nếu chưa quen hoặc kết hợp sai với AHA/BHA/Benzoyl Peroxide.',
    suitableForSkinTypes: ['oily', 'combination'],
    helpfulForConcerns: ['acne', 'aging'],
  },
  {
    canonicalName: 'Adapalene',
    aliases: ['adapalene'],
    group: 'retinoid',
    isStrongActive: true,
    isIrritant: false,
    allergenWeight: 25,
    vietnameseBenefit: 'Retinoid thế hệ 3 chuyên biệt cho da mụn ẩn và mụn viêm.',
    vietnameseRisk: 'Gây khô rát giai đoạn đầu, cần dưỡng ẩm phục hồi đi kèm.',
    suitableForSkinTypes: ['oily', 'combination'],
    helpfulForConcerns: ['acne', 'blackheads'],
  },
  {
    canonicalName: 'Hydroxypinacolone Retinoate',
    aliases: ['hydroxypinacolone retinoate', 'granactive retinoid'],
    group: 'retinoid',
    isStrongActive: true,
    isIrritant: false,
    allergenWeight: 18,
    vietnameseBenefit: 'Retinoid ester ít kích ứng hơn Retinol truyền thống, phù hợp người mới.',
    vietnameseRisk: 'Vẫn nên dùng riêng buổi tối và tránh chồng trực tiếp với acid mạnh.',
    suitableForSkinTypes: ['combination', 'normal', 'dry'],
    helpfulForConcerns: ['aging', 'texture'],
  },

  // --- Vitamin C ---
  {
    canonicalName: 'Ascorbic Acid',
    aliases: ['ascorbic acid', 'l-ascorbic acid', 'vitamin c'],
    group: 'vitamin_c',
    isStrongActive: true,
    isIrritant: false,
    allergenWeight: 16,
    vietnameseBenefit: 'Chống oxy hóa, làm sáng da và mờ thâm sau mụn hiệu quả.',
    vietnameseRisk: 'Dạng nguyên chất pH thấp có thể gây châm chích nhẹ trên da nhạy cảm.',
    suitableForSkinTypes: ['normal', 'combination', 'oily'],
    helpfulForConcerns: ['dark_spots', 'dullness', 'pigmentation'],
  },
  {
    canonicalName: 'Ethyl Ascorbic Acid',
    aliases: ['ethyl ascorbic acid', '3-o-ethyl ascorbic acid', 'sodium ascorbyl phosphate', 'ascorbyl glucoside'],
    group: 'vitamin_c',
    isStrongActive: false,
    isIrritant: false,
    allergenWeight: 10,
    vietnameseBenefit: 'Dẫn xuất Vitamin C ổn định và dịu nhẹ, hỗ trợ sáng da đều màu.',
    suitableForSkinTypes: ['normal', 'combination', 'dry', 'sensitive', 'oily'],
    helpfulForConcerns: ['dark_spots', 'dullness'],
  },

  // --- Niacinamide ---
  {
    canonicalName: 'Niacinamide',
    aliases: ['niacinamide', 'nicotinamide', 'vitamin b3'],
    group: 'niacinamide',
    isStrongActive: false,
    isIrritant: false,
    allergenWeight: 8,
    vietnameseBenefit: 'Kiềm dầu, thu nhỏ lỗ chân lông, củng cố hàng rào da và mờ thâm.',
    suitableForSkinTypes: ['oily', 'combination', 'normal', 'dry', 'sensitive'],
    helpfulForConcerns: ['oil_control', 'pores', 'acne', 'dark_spots'],
  },

  // --- Benzoyl Peroxide ---
  {
    canonicalName: 'Benzoyl Peroxide',
    aliases: ['benzoyl peroxide', 'bpo'],
    group: 'benzoyl_peroxide',
    isStrongActive: true,
    isIrritant: false,
    allergenWeight: 24,
    vietnameseBenefit: 'Diệt khuẩn gây mụn C. acnes nhanh, chuyên trị mụn viêm sưng.',
    vietnameseRisk: 'Dễ gây khô bong và làm vô hiệu hóa Retinol nếu thoa chung buổi.',
    suitableForSkinTypes: ['oily', 'combination'],
    helpfulForConcerns: ['acne'],
  },

  // --- Azelaic Acid ---
  {
    canonicalName: 'Azelaic Acid',
    aliases: ['azelaic acid', 'potassium azeloyl diglycinate'],
    group: 'azelaic_acid',
    isStrongActive: false,
    isIrritant: false,
    allergenWeight: 12,
    vietnameseBenefit: 'Giảm đỏ, kháng viêm mụn và làm mờ thâm đỏ/thâm nâu dịu nhẹ.',
    suitableForSkinTypes: ['oily', 'combination', 'sensitive', 'normal'],
    helpfulForConcerns: ['acne', 'dark_spots', 'redness'],
  },

  // --- Cồn khô (Drying Alcohol) ---
  {
    canonicalName: 'Alcohol Denat',
    aliases: ['alcohol denat', 'alcohol denat.', 'sd alcohol', 'sd alcohol 40', 'sd alcohol 40-b', 'ethanol', 'denatured alcohol'],
    group: 'drying_alcohol',
    isStrongActive: false,
    isIrritant: true,
    allergenWeight: 32,
    vietnameseBenefit: 'Giúp kết cấu thấm nhanh và khô ráo tức thì.',
    vietnameseRisk: 'Cồn khô dễ làm suy yếu hàng rào ẩm, gây châm chích da nhạy cảm/khô.',
  },

  // --- Hương liệu & Tinh dầu (Fragrance) ---
  {
    canonicalName: 'Fragrance',
    aliases: ['fragrance', 'parfum', 'aroma', 'perfume'],
    group: 'fragrance',
    isStrongActive: false,
    isIrritant: true,
    allergenWeight: 36,
    vietnameseBenefit: 'Tạo mùi hương dễ chịu cho sản phẩm.',
    vietnameseRisk: 'Hương liệu tổng hợp là nguyên nhân hàng đầu gây kích ứng, mẩn đỏ.',
  },
  {
    canonicalName: 'Linalool',
    aliases: ['linalool'],
    group: 'fragrance',
    isStrongActive: false,
    isIrritant: true,
    allergenWeight: 38,
    vietnameseBenefit: 'Thành phần tạo mùi tự nhiên từ tinh dầu hoa cỏ.',
    vietnameseRisk: 'Dễ bị oxy hóa ngoài không khí, khả năng gây viêm da tiếp xúc cao.',
  },
  {
    canonicalName: 'Limonene',
    aliases: ['limonene', 'd-limonene'],
    group: 'fragrance',
    isStrongActive: false,
    isIrritant: true,
    allergenWeight: 34,
    vietnameseBenefit: 'Hương cam chanh tự nhiên từ vỏ quả.',
    vietnameseRisk: 'Có thể gây kích ứng trên làn da nhạy cảm hoặc da đang treatment.',
  },
  {
    canonicalName: 'Geraniol',
    aliases: ['geraniol', 'citronellol', 'eugenol'],
    group: 'fragrance',
    isStrongActive: false,
    isIrritant: true,
    allergenWeight: 33,
    vietnameseBenefit: 'Hương liệu nhóm tinh dầu hoa hồng.',
    vietnameseRisk: 'Thuộc danh mục chất tạo mùi dễ gây dị ứng cần lưu ý.',
  },

  // --- Chất dễ gây bít tắc (Comedogenic) ---
  {
    canonicalName: 'Isopropyl Myristate',
    aliases: ['isopropyl myristate', 'isopropyl palmitate'],
    group: 'comedogenic',
    isStrongActive: false,
    isIrritant: true,
    allergenWeight: 30,
    vietnameseBenefit: 'Làm mềm da và giúp kem tán mượt hơn.',
    vietnameseRisk: 'Chỉ số gây bít tắc lỗ chân lông cao, dễ gây mụn ẩn ở da dầu/hỗn hợp.',
  },
  {
    canonicalName: 'Cocoa Butter',
    aliases: ['cocoa butter', 'theobroma cacao seed butter', 'cocos nucifera (coconut) oil', 'coconut oil', 'mineral oil'],
    group: 'comedogenic',
    isStrongActive: false,
    isIrritant: true,
    allergenWeight: 26,
    vietnameseBenefit: 'Khóa ẩm đậm đặc cho vùng da rất khô hoặc môi.',
    vietnameseRisk: 'Kết cấu dày có thể gây bí da mặt trên nền da dầu, da dễ lên mụn.',
  },

  // --- Làm dịu & Phục hồi ---
  {
    canonicalName: 'Centella Asiatica Extract',
    aliases: ['centella asiatica extract', 'madecassoside', 'asiaticoside', 'panthenol', 'allantoin'],
    group: 'soothing',
    isStrongActive: false,
    isIrritant: false,
    allergenWeight: 2,
    vietnameseBenefit: 'Làm dịu mẩn đỏ, phục hồi da tổn thương và giảm kích ứng.',
    suitableForSkinTypes: ['sensitive', 'oily', 'combination', 'dry', 'normal'],
    helpfulForConcerns: ['redness', 'acne', 'sensitivity'],
  },
  {
    canonicalName: 'Zinc PCA',
    aliases: ['zinc pca', 'zinc oxide'],
    group: 'soothing',
    isStrongActive: false,
    isIrritant: false,
    allergenWeight: 4,
    vietnameseBenefit: 'Kiểm soát bã nhờn, kháng viêm nhẹ và hỗ trợ giảm mụn.',
    suitableForSkinTypes: ['oily', 'combination', 'sensitive'],
    helpfulForConcerns: ['oil_control', 'acne', 'pores'],
  },

  // --- Cấp ẩm & Hàng rào bảo vệ ---
  {
    canonicalName: 'Ceramide NP',
    aliases: ['ceramide np', 'ceramide ap', 'ceramide eop', 'ceramide', 'sodium hyaluronate', 'hyaluronic acid', 'squalane', 'betula platyphylla japonica juice', 'oryza sativa (rice) extract'],
    group: 'hydrating',
    isStrongActive: false,
    isIrritant: false,
    allergenWeight: 2,
    vietnameseBenefit: 'Cấp ẩm sâu và củng cố hàng rào bảo vệ da khỏe mạnh.',
    suitableForSkinTypes: ['dry', 'sensitive', 'combination', 'normal', 'oily'],
    helpfulForConcerns: ['dryness', 'hydration', 'barrier'],
  },
] as const;

/** Tập dung môi nền trơ hiếm khi là nguyên nhân dị ứng đơn lẻ */
export const INERT_BASE_INGREDIENTS: ReadonlySet<string> = new Set([
  'water',
  'aqua',
  'eau',
  'glycerin',
  'butylene glycol',
  'propanediol',
  'pentylene glycol',
  '1,2-hexanediol',
  'dimethicone',
  'xanthan gum',
]);

/** Chuẩn hóa tên thành phần INCI để so khớp không phân biệt hoa/thường và khoảng trắng thừa */
export function normalizeInciName(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/\.+$/, '');
}

const EXACT_ALIAS_MAP: ReadonlyMap<string, InciEntry> = (() => {
  const map = new Map<string, InciEntry>();
  for (const entry of INCI_DICTIONARY) {
    map.set(normalizeInciName(entry.canonicalName), entry);
    for (const alias of entry.aliases) {
      map.set(normalizeInciName(alias), entry);
    }
  }
  return map;
})();

/** Tra cứu mục từ điển INCI (ưu tiên khớp chính xác, sau đó khớp chuỗi con có nghĩa) */
export function lookupInciEntry(raw: string): InciEntry | null {
  const norm = normalizeInciName(raw);
  if (!norm) return null;

  const exact = EXACT_ALIAS_MAP.get(norm);
  if (exact) return exact;

  // Khớp chuỗi con (ví dụ "Salicylic Acid 2%" hoặc "Perfume/Fragrance")
  for (const entry of INCI_DICTIONARY) {
    for (const alias of entry.aliases) {
      const normAlias = normalizeInciName(alias);
      if (normAlias.length >= 4 && norm.includes(normAlias)) {
        return entry;
      }
    }
  }

  return null;
}

export interface ClassifiedInciProfile {
  readonly groups: ReadonlySet<InciGroup>;
  readonly entries: readonly InciEntry[];
  readonly strongActives: readonly InciEntry[];
  readonly irritants: readonly InciEntry[];
  readonly soothing: readonly InciEntry[];
  readonly hydrating: readonly InciEntry[];
  readonly normalizedNames: ReadonlySet<string>;
}

/** Phân loại toàn bộ bảng thành phần INCI trong 1 lượt duyệt */
export function classifyInciList(ingredients: readonly string[]): ClassifiedInciProfile {
  const groups = new Set<InciGroup>();
  const normalizedNames = new Set<string>();
  const seenCanonicals = new Set<string>();
  const entries: InciEntry[] = [];
  const strongActives: InciEntry[] = [];
  const irritants: InciEntry[] = [];
  const soothing: InciEntry[] = [];
  const hydrating: InciEntry[] = [];

  for (const raw of ingredients) {
    const norm = normalizeInciName(raw);
    if (!norm) continue;
    normalizedNames.add(norm);

    const entry = lookupInciEntry(raw);
    if (!entry || seenCanonicals.has(entry.canonicalName)) continue;

    seenCanonicals.add(entry.canonicalName);
    entries.push(entry);
    groups.add(entry.group);

    if (entry.isStrongActive) strongActives.push(entry);
    if (entry.isIrritant) irritants.push(entry);
    if (entry.group === 'soothing') soothing.push(entry);
    if (entry.group === 'hydrating') hydrating.push(entry);
  }

  return {
    groups,
    entries,
    strongActives,
    irritants,
    soothing,
    hydrating,
    normalizedNames,
  };
}

/** Lấy trọng số nguy cơ dị ứng dùng cho thuật toán loại trừ chéo (mặc định 12 nếu không có trong từ điển) */
export function getAllergenWeight(raw: string): number {
  const entry = lookupInciEntry(raw);
  if (entry) return entry.allergenWeight;
  return INERT_BASE_INGREDIENTS.has(normalizeInciName(raw)) ? 2 : 12;
}

export interface InciExplanation {
  readonly label: string;
  readonly group: InciGroup | null;
  readonly benefit: string;
  readonly risk?: string;
}

/** Giải thích ngắn gọn công dụng / rủi ro của một thành phần bằng tiếng Việt cho thẻ sản phẩm */
export function getInciExplanation(raw: string): InciExplanation {
  const entry = lookupInciEntry(raw);
  if (!entry) {
    return {
      label: raw.trim(),
      group: null,
      benefit: 'Thành phần nền/hỗ trợ công thức tiêu chuẩn theo danh mục INCI.',
    };
  }
  return {
    label: entry.canonicalName,
    group: entry.group,
    benefit: entry.vietnameseBenefit,
    ...(entry.vietnameseRisk ? { risk: entry.vietnameseRisk } : {}),
  };
}
