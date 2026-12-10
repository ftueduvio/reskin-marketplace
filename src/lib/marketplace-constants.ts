// =====================================================================================
// ReSkin Marketplace — Hằng số nhãn hiển thị tiếng Việt dùng chung ở Client & Server
// =====================================================================================

import type { CategorySlug, ProductCategory, VolumeTier } from '@/types/database';

export const CATEGORY_LABELS: Record<CategorySlug, string> = {
  sunscreen: 'Chống nắng',
  serum: 'Serum',
  moisturizer: 'Dưỡng ẩm',
  cleanser: 'Làm sạch',
  lipstick: 'Son môi',
  cushion: 'Cushion',
};

export const VOLUME_TIER_LABELS: Record<VolumeTier, string> = {
  unopened_100: 'Chưa mở 100%',
  '90-95%': 'Mới 90–95%',
  '60-80%': 'Còn nhiều 60–80%',
  '30-50%': 'Dưới nửa 30–50%',
};

export const VOLUME_TIER_SHORT: Record<VolumeTier, string> = {
  unopened_100: 'Chưa mở nắp',
  '90-95%': 'Còn 90–95%',
  '60-80%': 'Còn 60–80%',
  '30-50%': 'Còn 30–50%',
};

export const PRODUCT_CATEGORY_VERIFICATION_GUIDE: Record<
  ProductCategory,
  {
    readonly tabLabel: string;
    readonly title: string;
    readonly instruction: string;
    readonly requirement: string;
  }
> = {
  skincare_liquid: {
    tabLabel: 'Soi đèn flash',
    title: 'Ảnh soi đèn flash kiểm chứng dung tích',
    instruction:
      'Đặt thân chai trước đèn pin điện thoại trong phòng ánh sáng nhẹ để nhìn rõ mực dung dịch thực tế bên trong.',
    requirement: 'Bắt buộc cho sản phẩm dạng lỏng.',
  },
  bullet_lipstick: {
    tabLabel: 'Đo chiều dài son',
    title: 'Ảnh vặn hết thân son cạnh thước hoặc nắp',
    instruction:
      'Vặn hết toàn bộ thỏi son ra ngoài, đặt cạnh nắp son hoặc thước kẻ để người mua thấy rõ phần son còn lại và bề mặt đầu son.',
    requirement: 'Bắt buộc cho son thỏi.',
  },
  liquid_lip_cushion: {
    tabLabel: 'Cận đầu cọ / mút',
    title: 'Ảnh chụp cận nét đầu cọ hoặc bông mút',
    instruction:
      'Chụp cận cảnh rõ nét đầu cọ son kem hoặc bề mặt bông mút phấn nước. Chỉ duyệt hàng chưa mở nắp hoặc mới dùng thử 1–2 lần còn 90–95%.',
    requirement: 'Bắt buộc cho son kem và phấn nước.',
  },
};

export const CAMPUS_AREA_OPTIONS = ['Tất cả', 'ĐH FTU', 'Cầu Giấy', 'Đống Đa'] as const;

export const RETAILER_SOURCE_OPTIONS = [
  'Shopee Mall',
  'TikTok Shop Mall',
  'Hasaki',
  'Guardian',
  'Watsons',
  'Olive Young / Xách tay có hóa đơn',
] as const;
