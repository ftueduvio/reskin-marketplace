// =====================================================================================
// ReSkin Domain Engine — Cross-Elimination Blacklist (Phân hệ 1.3)
// Thuật toán hiệu tập hợp: Tập B (sản phẩm kích ứng 🔴) \ Tập A (sản phẩm hợp da 🟢)
// Xếp hạng theo tần suất xuất hiện kết hợp trọng số dị ứng -> trả về top 1–3 chất nghi ngờ.
// =====================================================================================

import type { ReactionStatus } from '@/types/database';
import {
  getAllergenWeight,
  INERT_BASE_INGREDIENTS,
  lookupInciEntry,
  normalizeInciName,
} from './inci-dictionary';

export interface AllergenCabinetItemInput {
  readonly product_name: string;
  readonly inci_ingredients: readonly string[];
  readonly reaction_status: ReactionStatus;
}

export interface AllergenCandidate {
  readonly inci_name: string;
  readonly suspect_score: number;
  readonly occurrence_count: number;
  readonly source_products: readonly string[];
  readonly reason_note: string;
}

export interface CrossEliminationOptions {
  /** Số thành phần nghi ngờ cao nhất giữ lại (mặc định 3 theo đặc tả 1–3 chất) */
  readonly maxResults?: number;
}

interface SuspectAccumulator {
  displayName: string;
  occurrenceCount: number;
  sourceProducts: Set<string>;
  allergenWeight: number;
  isInertBase: boolean;
}

/**
 * Thực thi thuật toán loại trừ chéo Tập B \ Tập A từ tủ đồ cá nhân của người dùng.
 */
export function computeCrossEliminationBlacklist(
  cabinetItems: readonly AllergenCabinetItemInput[],
  options: CrossEliminationOptions = {}
): AllergenCandidate[] {
  const maxResults = Math.max(1, Math.min(10, options.maxResults ?? 3));

  // Tập A: Hợp toàn bộ thành phần của các sản phẩm gán nhãn 'safe' (🟢)
  const safeWhitelist = new Set<string>();
  const irritatedItems: AllergenCabinetItemInput[] = [];

  for (const item of cabinetItems) {
    if (item.reaction_status === 'safe') {
      for (const raw of item.inci_ingredients) {
        const norm = normalizeInciName(raw);
        if (norm) safeWhitelist.add(norm);
        const entry = lookupInciEntry(raw);
        if (entry) safeWhitelist.add(normalizeInciName(entry.canonicalName));
      }
    } else if (item.reaction_status === 'irritated') {
      irritatedItems.push(item);
    }
  }

  if (irritatedItems.length === 0) {
    return [];
  }

  // Tập B \ Tập A: gom thành phần chỉ xuất hiện trong các chai gây kích ứng (🔴)
  const suspectMap = new Map<string, SuspectAccumulator>();

  for (const item of irritatedItems) {
    const seenInThisProduct = new Set<string>();

    for (const raw of item.inci_ingredients) {
      const norm = normalizeInciName(raw);
      if (!norm) continue;

      const entry = lookupInciEntry(raw);
      const canonicalKey = entry ? normalizeInciName(entry.canonicalName) : norm;

      if (seenInThisProduct.has(canonicalKey)) continue;
      seenInThisProduct.add(canonicalKey);

      // Loại trừ chéo: nếu chất này đã xuất hiện trong chai hợp da (Tập A) -> bỏ qua
      if (safeWhitelist.has(norm) || safeWhitelist.has(canonicalKey)) {
        continue;
      }

      const existing = suspectMap.get(canonicalKey);
      if (existing) {
        existing.occurrenceCount += 1;
        existing.sourceProducts.add(item.product_name);
      } else {
        suspectMap.set(canonicalKey, {
          displayName: entry ? entry.canonicalName : raw.trim(),
          occurrenceCount: 1,
          sourceProducts: new Set([item.product_name]),
          allergenWeight: getAllergenWeight(raw),
          isInertBase: INERT_BASE_INGREDIENTS.has(norm),
        });
      }
    }
  }

  if (suspectMap.size === 0) {
    return [];
  }

  // Ưu tiên bỏ các dung môi nền trơ (Water, Glycerin...) nếu vẫn còn nghi phạm thực sự khác
  const allSuspects = Array.from(suspectMap.values());
  const nonInert = allSuspects.filter((s) => !s.isInertBase);
  const candidates = nonInert.length > 0 ? nonInert : allSuspects;

  const totalIrritated = irritatedItems.length;

  const scored: AllergenCandidate[] = candidates.map((s) => {
    const frequencyRatio = s.occurrenceCount / totalIrritated;
    // Công thức điểm nghi ngờ 50–99 kết hợp tần suất xuất hiện (tối đa 55 điểm) + trọng số dị ứng (tối đa 40 điểm)
    const rawScore = Math.round(45 + frequencyRatio * 20 + Math.min(s.occurrenceCount - 1, 3) * 8 + s.allergenWeight * 0.85);
    const suspectScore = Math.max(50, Math.min(99, rawScore));
    const sources = Array.from(s.sourceProducts);
    const entry = lookupInciEntry(s.displayName);

    const riskSuffix = entry?.vietnameseRisk ? ` — ${entry.vietnameseRisk}.` : '';
    const reasonNote =
      sources.length === 1
        ? `Xuất hiện trong "${sources[0]}" gây kích ứng và không có trong các sản phẩm hợp da.${riskSuffix}`
        : `Lặp lại trong ${sources.length} sản phẩm gây kích ứng gồm ${sources.join(', ')} và không có trong tủ đồ hợp da.${riskSuffix}`;

    return {
      inci_name: s.displayName,
      suspect_score: suspectScore,
      occurrence_count: s.occurrenceCount,
      source_products: sources,
      reason_note: reasonNote,
    };
  });

  scored.sort((a, b) => {
    if (b.suspect_score !== a.suspect_score) return b.suspect_score - a.suspect_score;
    if (b.occurrence_count !== a.occurrence_count) return b.occurrence_count - a.occurrence_count;
    return a.inci_name.localeCompare(b.inci_name);
  });

  return scored.slice(0, maxResults);
}

// =====================================================================================
// Phân tích trực quan phép toán Tập B \ Tập A (dùng cho Batch Audit — Phân hệ 1.2 & 1.3)
// =====================================================================================

export interface CrossEliminationBreakdown {
  /** Tập A (Safe Whitelist): mọi thành phần trong các sản phẩm 🟢 */
  readonly safeSet: readonly string[];
  /** Tập B (Suspect List): mọi thành phần trong các sản phẩm 🔴 */
  readonly suspectSet: readonly string[];
  /** B ∩ A: các chất bị loại trừ vì cũng có trong chai hợp da */
  readonly eliminated: readonly string[];
  /** B \ A: các chất còn lại sau loại trừ chéo (sắp theo trọng số dị ứng) */
  readonly remaining: readonly string[];
  /** Top 1–3 thủ phạm kèm suspect_score & lý do */
  readonly candidates: readonly AllergenCandidate[];
}

/**
 * Trả về đầy đủ các tập trung gian của thuật toán loại trừ chéo để giao diện giải thích
 * trực quan; `candidates` chính là kết quả của computeCrossEliminationBlacklist.
 */
export function computeCrossEliminationBreakdown(
  cabinetItems: readonly AllergenCabinetItemInput[],
  options: CrossEliminationOptions = {}
): CrossEliminationBreakdown {
  const safe = new Map<string, string>();
  const suspect = new Map<string, string>();

  for (const item of cabinetItems) {
    const target =
      item.reaction_status === 'safe' ? safe : item.reaction_status === 'irritated' ? suspect : null;
    if (!target) continue;

    for (const raw of item.inci_ingredients) {
      const norm = normalizeInciName(raw);
      if (!norm) continue;
      const entry = lookupInciEntry(raw);
      const key = entry ? normalizeInciName(entry.canonicalName) : norm;
      if (!target.has(key)) {
        target.set(key, entry ? entry.canonicalName : raw.trim());
      }
    }
  }

  const eliminated: string[] = [];
  const remainingEntries: { label: string; weight: number }[] = [];
  for (const [key, label] of suspect) {
    if (safe.has(key)) {
      eliminated.push(label);
    } else {
      remainingEntries.push({ label, weight: getAllergenWeight(label) });
    }
  }

  remainingEntries.sort((a, b) => b.weight - a.weight || a.label.localeCompare(b.label));
  eliminated.sort((a, b) => a.localeCompare(b));

  return {
    safeSet: Array.from(safe.values()).sort((a, b) => a.localeCompare(b)),
    suspectSet: Array.from(suspect.values()).sort((a, b) => a.localeCompare(b)),
    eliminated,
    remaining: remainingEntries.map((e) => e.label),
    candidates: computeCrossEliminationBlacklist(cabinetItems, options),
  };
}
