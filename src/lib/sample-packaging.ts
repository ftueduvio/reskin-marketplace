// =====================================================================================
// ReSkin — 4 mẫu vỏ hộp giả lập ("Quét mẫu có sẵn") để test Batch Audit không cần ảnh thật.
// Mảng INCI mô phỏng theo bảng thành phần công bố của từng dòng sản phẩm.
// =====================================================================================

export interface SamplePackage {
  readonly id: string;
  readonly brand: string;
  readonly product_name: string;
  readonly inci_ingredients: readonly string[];
  readonly pao_months: number;
  readonly tagline: string;
  readonly suggestedReaction: 'safe' | 'irritated';
  readonly accent: string;
}

export const SAMPLE_PACKAGES: readonly SamplePackage[] = [
  {
    id: 'sample-innisfree',
    brand: 'Innisfree',
    product_name: 'Green Tea Seed Serum',
    inci_ingredients: ['Water', 'Propanediol', 'Glycerin', 'Camellia Sinensis Seed Extract', 'Alcohol Denat', 'Fragrance', 'Linalool', 'Limonene'],
    pao_months: 12,
    tagline: 'Tinh chất trà xanh · có cồn & hương liệu',
    suggestedReaction: 'irritated',
    accent: '#c2410c',
  },
  {
    id: 'sample-laneige',
    brand: 'Laneige',
    product_name: 'Lip Sleeping Mask EX Berry',
    inci_ingredients: ['Diisostearyl Malate', 'Hydrogenated Polyisobutene', 'Butyrospermum Parkii (Shea) Butter', 'Tocopherol', 'Fragrance', 'Limonene', 'Linalool'],
    pao_months: 12,
    tagline: 'Mặt nạ ngủ môi · hương dâu',
    suggestedReaction: 'irritated',
    accent: '#be123c',
  },
  {
    id: 'sample-cerave',
    brand: 'CeraVe',
    product_name: 'Hydrating Facial Cleanser',
    inci_ingredients: ['Aqua', 'Glycerin', 'Ceramide NP', 'Ceramide AP', 'Ceramide EOP', 'Niacinamide', 'Sodium Hyaluronate', 'Cholesterol'],
    pao_months: 12,
    tagline: 'Sữa rửa mặt · 3 Ceramides không hương liệu',
    suggestedReaction: 'safe',
    accent: '#0369a1',
  },
  {
    id: 'sample-ordinary',
    brand: 'The Ordinary',
    product_name: 'Niacinamide 10% + Zinc 1%',
    inci_ingredients: ['Aqua', 'Niacinamide', 'Pentylene Glycol', 'Zinc PCA', 'Dimethyl Isosorbide', 'Xanthan Gum', 'Ethoxydiglycol', 'Phenoxyethanol'],
    pao_months: 12,
    tagline: 'Serum B3 · kiềm dầu, se lỗ chân lông',
    suggestedReaction: 'safe',
    accent: '#0f766e',
  },
];

export function findSamplePackage(id: string): SamplePackage | undefined {
  return SAMPLE_PACKAGES.find((sample) => sample.id === id);
}
