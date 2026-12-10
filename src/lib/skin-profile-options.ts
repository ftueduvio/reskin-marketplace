// =====================================================================================
// ReSkin — Lựa chọn Skin Reactivity Quiz & tiện ích tủ đồ (an toàn import ở Client).
// Giá trị lưu vào digital_skin_id được chọn để khớp bộ nhận diện trong
// src/lib/domain/compatibility.ts (resolveIrritationHistory / hasActiveExperience).
// =====================================================================================

import type { SkinType, Undertone, UsageSlot } from '@/types/database';
import { classifyInciList } from '@/lib/domain/inci-dictionary';

export const SKIN_TYPE_LABEL: Record<SkinType, string> = {
  oily: 'Da dầu',
  dry: 'Da khô',
  combination: 'Da hỗn hợp',
  sensitive: 'Da nhạy cảm',
  normal: 'Da thường',
};

export const UNDERTONE_LABEL_VI: Record<Undertone, string> = {
  Cool: 'Sắc độ da lạnh',
  Warm: 'Sắc độ da ấm',
  Neutral: 'Sắc độ da trung tính',
};

export const UNDERTONE_CHIP_LABEL_VI: Record<Undertone, string> = {
  Cool: 'Sắc độ lạnh',
  Warm: 'Sắc độ ấm',
  Neutral: 'Sắc độ trung tính',
};

export interface SkinTypeOption {
  readonly value: Extract<SkinType, 'oily' | 'dry' | 'combination' | 'sensitive'>;
  readonly label: string;
  readonly description: string;
}

export const SKIN_TYPE_OPTIONS: readonly SkinTypeOption[] = [
  { value: 'oily', label: 'Da dầu', description: 'Bóng nhờn cả khuôn mặt, lỗ chân lông to, dễ nổi mụn.' },
  { value: 'dry', label: 'Da khô', description: 'Căng rát, bong tróc nhẹ, nhanh xỉn màu sau khi rửa mặt.' },
  { value: 'combination', label: 'Da hỗn hợp', description: 'Vùng chữ T dầu, hai má bình thường hoặc hơi khô.' },
  { value: 'sensitive', label: 'Da nhạy cảm', description: 'Dễ đỏ, châm chích, phản ứng với sản phẩm mới.' },
];

export interface UndertoneOption {
  readonly value: Undertone;
  readonly label: string;
  readonly veinColor: string;
  readonly veinHint: string;
  readonly sunHint: string;
}

export const UNDERTONE_OPTIONS: readonly UndertoneOption[] = [
  {
    value: 'Cool',
    label: 'Sắc độ da lạnh',
    veinColor: 'linear-gradient(90deg,#4f6bd8,#7c5cc9)',
    veinHint: 'Mạch máu cổ tay xanh dương hoặc tím.',
    sunHint: 'Dễ ửng đỏ hoặc cháy nắng, ít khi rám nâu.',
  },
  {
    value: 'Warm',
    label: 'Sắc độ da ấm',
    veinColor: 'linear-gradient(90deg,#4f9d4a,#8aa83a)',
    veinHint: 'Mạch máu cổ tay xanh lá hoặc xanh olive.',
    sunHint: 'Dễ rám nâu vàng, ít khi cháy đỏ.',
  },
  {
    value: 'Neutral',
    label: 'Sắc độ da trung tính',
    veinColor: 'linear-gradient(90deg,#4f6bd8,#4f9d4a)',
    veinHint: 'Lẫn cả xanh dương và xanh lá, khó phân biệt.',
    sunHint: 'Lúc đỏ lúc rám, bắt nắng mức vừa phải.',
  },
];

export interface IrritationOption {
  readonly id: string;
  readonly label: string;
  readonly description: string;
  /** Giá trị INCI/nhóm lưu vào irritation_history ([] = chưa từng kích ứng) */
  readonly values: readonly string[];
}

export const IRRITATION_OPTIONS: readonly IrritationOption[] = [
  { id: 'alcohol', label: 'Cồn khô', description: 'Alcohol Denat., SD Alcohol, Ethanol — gây châm chích, khô căng.', values: ['Alcohol Denat'] },
  { id: 'fragrance', label: 'Hương liệu / Tinh dầu', description: 'Fragrance, Parfum, Linalool, Limonene — gây đỏ, ngứa.', values: ['Fragrance'] },
  { id: 'acid', label: 'Acid nồng độ cao', description: 'AHA/BHA/Glycolic đậm đặc — bỏng rát, bong tróc.', values: ['Acid nồng độ cao'] },
  { id: 'comedogenic', label: 'Chất gây bít tắc lỗ chân lông', description: 'Isopropyl Myristate, Cocoa Butter, dầu khoáng — mụn ẩn.', values: ['Isopropyl Myristate'] },
  { id: 'none', label: 'Chưa từng kích ứng', description: 'Da bạn chưa có phản ứng rõ rệt với thành phần nào.', values: [] },
];

export interface ActiveOption {
  readonly id: string;
  readonly label: string;
  readonly description: string;
  readonly values: readonly string[];
}

export const ACTIVE_OPTIONS: readonly ActiveOption[] = [
  { id: 'retinoid', label: 'Retinol / Retinoids', description: 'Retinol, Retinal, Adapalene, Tretinoin.', values: ['Retinol'] },
  { id: 'aha_bha', label: 'AHA / BHA', description: 'Glycolic, Lactic, Salicylic Acid…', values: ['AHA', 'BHA'] },
  { id: 'vitamin_c', label: 'Vitamin C', description: 'Ascorbic Acid và các dẫn xuất.', values: ['Vitamin C'] },
  { id: 'niacinamide', label: 'Niacinamide', description: 'Vitamin B3 kiềm dầu, se lỗ chân lông.', values: ['Niacinamide'] },
  { id: 'bpo', label: 'Benzoyl Peroxide', description: 'Kem chấm mụn viêm sưng.', values: ['Benzoyl Peroxide'] },
  { id: 'none', label: 'Không dùng hoạt chất mạnh', description: 'Chăm sóc cơ bản: sữa rửa mặt, dưỡng ẩm, chống nắng.', values: [] },
];

/** Suy ra mục tiêu chăm sóc da từ loại da (quiz 4 bước không hỏi riêng) */
export function deriveSkinConcerns(skinType: SkinType): string[] {
  switch (skinType) {
    case 'oily':
      return ['oil_control', 'pores', 'acne'];
    case 'dry':
      return ['dryness', 'hydration', 'barrier'];
    case 'combination':
      return ['oil_control', 'pores', 'hydration'];
    case 'sensitive':
      return ['redness', 'sensitivity', 'barrier'];
    default:
      return ['hydration', 'dullness'];
  }
}

/** Gợi ý buổi dùng: chống nắng → AM; chứa Retinoids → PM; còn lại → BOTH */
export function inferUsageSlot(productName: string, inci: readonly string[]): UsageSlot {
  if (/spf|sun|chống nắng|sunscreen/i.test(productName)) return 'AM';
  if (classifyInciList(inci).groups.has('retinoid')) return 'PM';
  return 'BOTH';
}

export const PAO_MONTH_CHOICES = [3, 6, 9, 12, 18, 24, 36] as const;
