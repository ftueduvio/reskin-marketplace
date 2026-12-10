import type { CategorySlug, ProductCategory } from '@/types/database';

export type AuthenticityVisualKey = 'packaging' | 'batch' | 'security-seal' | 'texture';

export interface AuthenticityRow {
  readonly id: AuthenticityVisualKey;
  readonly feature: string;
  readonly authenticVisualCaption: string;
  readonly fakeVisualCaption: string;
  readonly authenticPoints: readonly string[];
  readonly fakePoints: readonly string[];
}

export interface AuthenticityProductInput {
  readonly brand: string;
  readonly title: string;
  readonly category_slug: CategorySlug;
  readonly product_category: ProductCategory;
  readonly batch_code_text?: string | null;
}

const TEXTURE_AND_SCENT_BY_CATEGORY: Record<
  CategorySlug,
  {
    readonly featureTitle: string;
    readonly authenticVisualCaption: string;
    readonly fakeVisualCaption: string;
    readonly authenticPoints: readonly string[];
    readonly fakePoints: readonly string[];
  }
> = {
  cleanser: {
    featureTitle: 'Bọt nước & Kết cấu',
    authenticVisualCaption: 'Bọt khí nhỏ li ti, tan nhanh và trong suốt',
    fakeVisualCaption: 'Bọt to dày như xà phòng, đục và lâu tan',
    authenticPoints: [
      'Lắc nhẹ tạo bọt nhỏ li ti, tan nhanh sau 3 đến 5 giây',
      'Không có cặn lắng và mùi dịu nhẹ',
    ],
    fakePoints: [
      'Tạo bọt to nhiều như xà phòng, lâu tan',
      'Có mùi cồn nồng hắc',
    ],
  },
  sunscreen: {
    featureTitle: 'Chất kem & Mùi hương',
    authenticVisualCaption: 'Chất kem mịn đều, tán mướt không vón cục',
    fakeVisualCaption: 'Kem tách nước, đặc quánh gây vệt trắng bệch',
    authenticPoints: [
      'Chất kem mềm mịn, tán đều thấm nhanh không vón cục',
      'Mùi hương dịu nhẹ đặc trưng',
    ],
    fakePoints: [
      'Chất kem tách nước hoặc đặc quánh gây vệt trắng bệch',
      'Mùi hóa chất hắc',
    ],
  },
  serum: {
    featureTitle: 'Tinh chất & Ống hút',
    authenticVisualCaption: 'Giọt tinh chất trong đồng nhất, thấm nhanh',
    fakeVisualCaption: 'Dung dịch đục lợn cợn hoặc loãng bất thường',
    authenticPoints: [
      'Tinh chất đồng nhất, thẩm thấu nhanh không bết dính',
      'Ống nhỏ giọt hút chắc chắn',
    ],
    fakePoints: [
      'Dung dịch quá lỏng hoặc đục bất thường',
      'Nhờn rít lâu khô, mùi hương liệu nồng',
    ],
  },
  moisturizer: {
    featureTitle: 'Chất kem & Độ ẩm',
    authenticVisualCaption: 'Kem mềm mướt đồng nhất, tan êm trên da',
    fakeVisualCaption: 'Kem lợn cợn tách dầu, nặng mặt và bí da',
    authenticPoints: [
      'Chất kem mịn mướt, tan êm trên da và giữ ẩm tự nhiên',
      'Hương thơm dịu nhẹ dễ chịu',
    ],
    fakePoints: [
      'Chất kem lợn cợn, gây bóng dầu nặng mặt',
      'Có mùi hắc khó chịu',
    ],
  },
  cushion: {
    featureTitle: 'Lõi phấn & Bông mút',
    authenticVisualCaption: 'Lõi phấn ẩm mịn, bông mút đàn hồi đều kem',
    fakeVisualCaption: 'Lõi khô cứng hoặc chảy dầu, mút thô ráp',
    authenticPoints: [
      'Lõi phấn ẩm mịn, bông mút mềm đàn hồi tốt',
      'Tán lên da tệp màu tự nhiên',
    ],
    fakePoints: [
      'Lõi phấn khô cứng hoặc chảy dầu',
      'Bông mút thô ráp và dễ làm mốc nền',
    ],
  },
  lipstick: {
    featureTitle: 'Chất son & Sắc màu',
    authenticVisualCaption: 'Đầu son mịn mượt, lên màu chuẩn đồng nhất',
    fakeVisualCaption: 'Son bột vón cục, lệch màu và nặng mùi sáp',
    authenticPoints: [
      'Chất son mịn mượt, lên màu chuẩn xác',
      'Thân son cầm đầm chắc tay',
    ],
    fakePoints: [
      'Chất son bột dễ vón cục, màu sắc sai lệch',
      'Có mùi sáp nồng',
    ],
  },
};

/**
 * Tạo bảng đối chiếu nhận biết hàng chính hãng và hàng giả theo từng thương hiệu và danh mục,
 * kèm chú thích hình ảnh đối chiếu trực quan, thuần tiếng Việt không dùng dấu ngoặc đơn.
 */
export function getAuthenticityComparison(
  product: AuthenticityProductInput
): readonly AuthenticityRow[] {
  const brandLabel = product.brand.trim() || 'hãng sản xuất';
  const textureSpec = TEXTURE_AND_SCENT_BY_CATEGORY[product.category_slug];

  return [
    {
      id: 'packaging',
      feature: 'Nắp chai & Bao bì',
      authenticVisualCaption: 'Nắp khít chắc chắn, viền mượt và chữ sắc nét',
      fakeVisualCaption: 'Nắp lỏng lệch khớp, lộ nhựa thừa và chữ nhòe',
      authenticPoints: [
        `Chất liệu vỏ ${brandLabel} dày dặn, màu sắc đồng nhất, chữ in sắc nét không lem mực`,
        'Khớp nắp đóng khít chắc chắn và không có viền nhựa thừa',
      ],
      fakePoints: [
        'Vỏ mỏng nhẹ, màu sắc lệch tông hoặc quá gắt',
        'Nét chữ in mờ nhòe dễ bong tróc, nắp đóng lỏng lẻo và có nhựa thừa',
      ],
    },
    {
      id: 'security-seal',
      feature: 'Mã vạch & Tem xác thực',
      authenticVisualCaption: 'Mã vạch rõ nét kèm tem ánh kim đa sắc',
      fakeVisualCaption: 'Tem in giấy mờ, mã vạch nhòe dễ sao chép',
      authenticPoints: [
        'Tem bảo mật dán phẳng sắc nét, chứa lớp mã hóa riêng biệt',
        'Quét kiểm tra nguồn gốc và xác nhận lần đầu trên ứng dụng xác thực của hãng',
      ],
      fakePoints: [
        'Không có tem chống giả hoặc tem chỉ là nhãn giấy in thông thường',
        'Khi quét hiện cảnh báo mã tem đã bị sao chép nhiều lần',
      ],
    },
    {
      id: 'batch',
      feature: 'Mã lô sản xuất',
      authenticVisualCaption: 'Ký tự dập chìm hoặc khắc rõ nét dưới đáy',
      fakeVisualCaption: 'In mực thường dễ trôi hoặc thiếu mã lô',
      authenticPoints: [
        'Mã lô được dập chìm hoặc in laser rõ nét dưới đáy chai hoặc đuôi tuýp',
        `Không trôi khi chà nhẹ và tra cứu ra đúng ngày sản xuất của hãng ${brandLabel}`,
      ],
      fakePoints: [
        'Không có mã lô hoặc chỉ in mực thường dễ nhòe',
        'Dãy ký tự sai quy chuẩn nên không tra cứu ra ngày sản xuất hợp lệ',
      ],
    },
    {
      id: 'texture',
      feature: textureSpec.featureTitle,
      authenticVisualCaption: textureSpec.authenticVisualCaption,
      fakeVisualCaption: textureSpec.fakeVisualCaption,
      authenticPoints: textureSpec.authenticPoints,
      fakePoints: textureSpec.fakePoints,
    },
  ];
}
