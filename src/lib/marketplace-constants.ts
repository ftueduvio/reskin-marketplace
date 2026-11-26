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
  unopened_100: 'Nguyên seal',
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
    title: 'Ảnh soi đèn flash kiểm chứng mức nước',
    instruction:
      'Đặt thân chai trước đèn pin (flash) điện thoại trong phòng ánh sáng nhẹ để nhìn rõ mực dung dịch thực tế bên trong.',
    requirement: 'Bắt buộc cho chai lỏng (chống nắng, serum, dưỡng ẩm, sữa rửa mặt).',
  },
  bullet_lipstick: {
    tabLabel: 'Đo chiều dài son',
    title: 'Ảnh vặn kịch thân son cạnh thước hoặc nắp',
    instruction:
      'Vặn kịch toàn bộ thỏi son ra ngoài, đặt cạnh nắp son hoặc thước kẻ để người mua thấy rõ phần son còn lại và bề mặt đầu son.',
    requirement: 'Bắt buộc cho son thỏi.',
  },
  liquid_lip_cushion: {
    tabLabel: 'Cận đầu cọ / mút',
    title: 'Ảnh chụp cận nét đầu cọ hoặc bông mút',
    instruction:
      'Chụp cận cảnh rõ nét đầu cọ son kem hoặc bề mặt bông mút cushion. Chỉ duyệt hàng nguyên seal hoặc mới swatch 1–2 lần (90–95%).',
    requirement: 'Bắt buộc cho son kem / cushion (nhóm vệ sinh cao).',
  },
};

export const CAMPUS_AREA_OPTIONS = ['Tất cả', 'ĐH FTU', 'Cầu Giấy', 'Đống Đa'] as const;

export const RETAILER_SOURCE_OPTIONS = [
  'Shopee Mall',
  'TikTok Shop Mall',
  'Hasaki',
  'Guardian',
  'Watsons',
  'Olive Young / Xách tay có bill',
] as const;

export const MARKETPLACE_FAQS = [
  {
    q: 'Ví bảo chứng Escrow hoạt động thế nào?',
    a: 'Khi bạn đặt mua, 100% tiền hàng được khóa an toàn trong Ví tạm giữ ReSkin. Người bán thấy tiền đã khóa mới đóng gói (chống bom hàng). Sau khi nhận hàng, bạn có 24 giờ thẩm định trước khi tiền giải ngân cho người bán.',
  },
  {
    q: 'Soi đèn flash kiểm chứng dung tích ra sao?',
    a: 'Với chai/tuýp dạng lỏng, người bán bắt buộc chụp ảnh thân chai đặt trước đèn pin để soi rõ mức nước bên trong (như soi trứng). Với son thỏi phải vặn kịch đo cạnh nắp, còn son kem/cushion phải chụp cận đầu cọ/bông mút.',
  },
  {
    q: 'Bàn giao trực tiếp QR Handshake 0đ ship tại FTU là gì?',
    a: 'Người mua khóa trước tiền trong ví (chống bùng hẹn) và hẹn gặp tại sảnh/cổng ĐH FTU. Bạn kiểm tra sản phẩm tận tay; ưng ý thì đưa mã QR cho người bán quét để giải ngân ngay với 0đ phí vận chuyển.',
  },
  {
    q: 'Khi nào tôi được hoàn tiền 100%?',
    a: 'Trong cửa sổ thẩm định 24h, ReSkin thụ lý hoàn tiền 100% cho 3 lỗi khách quan: (1) hàng vỡ/rò rỉ khi vận chuyển, (2) batch code không khớp hóa đơn Mall (hàng giả), hoặc (3) dung tích thực tế hụt hơn 30% so với ảnh soi đèn flash.',
  },
] as const;
