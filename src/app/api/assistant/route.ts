import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getViewer } from '@/lib/data/viewer';
import { getCabinetData } from '@/lib/data/cabinet';
import { getMarketplaceProducts } from '@/lib/data/marketplace';
import { getOfflineEscrowStore } from '@/lib/data/offline-escrow-store';
import { createAdminClient } from '@/lib/supabase/server';
import { isSupabaseConfigured } from '@/lib/demo-session';
import {
  DELIVERY_SHIPPING_FEE,
  NO_SHOW_PENALTY_AMOUNT,
  classifyInciList,
  detectRoutineConflicts,
  getInciExplanation,
  scoreProductsForUser,
} from '@/lib/domain';
import {
  expandVietnameseShorthand,
  retrieveRelevantKnowledge,
  stripVietnameseDiacritics,
} from '@/lib/knowledge-retriever';
import { SKIN_TYPE_LABEL } from '@/lib/skin-profile-options';
import { callGeminiGenerateContent, hasGeminiApiKeys } from '@/lib/gemini-rotator';
import { formatProductTitle, formatVnd } from '@/lib/utils';
import type { CompatibilityTier } from '@/lib/domain/compatibility';
import type { VoucherRow } from '@/types/database';

const requestSchema = z.object({
  message: z.string().trim().min(1, 'Vui lòng nhập câu hỏi.').max(600),
});

export interface AssistantSuggestedProduct {
  readonly id: string;
  readonly title: string;
  readonly brand: string;
  readonly price: number;
  readonly score: number;
  readonly tier: CompatibilityTier;
  readonly volumeTier: string;
  readonly isVerified: boolean;
}

interface AssistantResponsePayload {
  readonly reply: string;
  readonly source: 'gemini' | 'domain';
  readonly suggestedProducts: readonly AssistantSuggestedProduct[];
}

const FALLBACK_KNOWLEDGE = [
  'Kiến thức nền tảng ReSkin: Không dùng AHA/BHA hoặc Benzoyl Peroxide chung buổi với Retinoids; chỉ dùng Retinoids buổi tối (PM); Vitamin C + Niacinamide nên chờ 15–20 phút hoặc tách sáng/tối.',
  'PAO: Chặn đăng hàng hết hạn HSD/PAO; son kem/cushion chỉ duyệt nguyên seal hoặc mới swatch 1–2 lần (90–95%).',
  'Chính sách giao dịch: 3 mức an toàn (ảnh kiểm chứng dung tích + hóa đơn chính hãng + Mã lô sản xuất); Bàn giao trực tiếp qua mã QR tại ĐH Ngoại thương (FTU) phí vận chuyển 0đ; Giao hàng nội thành 16.000đ có 24h thẩm định; Bom hàng phạt 32.000đ.',
].join('\n');

async function fetchActiveVouchers(): Promise<VoucherRow[]> {
  if (isSupabaseConfigured()) {
    try {
      const admin = createAdminClient();
      const { data } = await admin.from('vouchers').select('*').eq('is_active', true);
      if (data) return data;
    } catch {
      // fallback bên dưới
    }
  }
  return getOfflineEscrowStore().vouchers;
}

type ScoredMarketplaceProduct = ReturnType<
  typeof scoreProductsForUser<
    Awaited<ReturnType<typeof getMarketplaceProducts>>['products'][number]
  >
>[number];

function mapSuggestedProducts(items: readonly ScoredMarketplaceProduct[]): AssistantSuggestedProduct[] {
  return items.map(({ product, compatibility }) => ({
    id: product.id,
    title: formatProductTitle(product.title),
    brand: product.brand,
    price: product.price,
    score: compatibility.score,
    tier: compatibility.tier,
    volumeTier: product.volume_tier,
    isVerified: product.is_verified,
  }));
}

/**
 * Bộ phản hồi dự phòng thông minh (0ms Deterministic Domain Fallback) chạy trên câu hỏi đã giải mã
 * 130+ từ viết tắt + bỏ dấu NFD, đồng bộ 100% với tệp 09 và kho 50 sản phẩm thực tế.
 */
function buildDeterministicReply(params: {
  rawQuestion: string;
  expandedQuestion: string;
  normalizedQuestion: string;
  userName: string;
  hasSkinId: boolean;
  skinSummary: string;
  scoredProducts: readonly ScoredMarketplaceProduct[];
  blacklist: Awaited<ReturnType<typeof getCabinetData>>['blacklist'];
  cabinetItems: Awaited<ReturnType<typeof getCabinetData>>['items'];
  vouchers: readonly VoucherRow[];
}): AssistantResponsePayload {
  const qAscii = params.normalizedQuestion;
  const combined = `${params.expandedQuestion} ${qAscii}`;

  // 0a. Cảm ơn / Tạm biệt / Xác nhận
  if (
    /^(?:cam on|cam on ban|cam on shop|dong y|hieu roi|da hieu|tam biet|bye|bai)(?:\s+[\p{L}\p{N}]+){0,4}[!.?]*$/u.test(
      qAscii
    )
  ) {
    return {
      reply:
        'Không có gì đâu ạ! Rất vui được hỗ trợ bạn. Chúc bạn luôn rạng rỡ và tìm được món mỹ phẩm chân ái trên ReSkin. Cần soi thành phần hay tìm đồ gì cứ gọi mình bất cứ lúc nào nhé!',
      source: 'domain',
      suggestedProducts: [],
    };
  }

  // 0b. Chào hỏi đơn thuần & chào theo bối cảnh sinh viên
  if (/(cuu minh|help me|toi roi con truc|dem roi con truc|chao buoi sang)/i.test(qAscii)) {
    return {
      reply:
        'Chào bạn, **Trợ lý ReSkin AI** hoạt động 24/7 kể cả nửa đêm cày deadline! Bạn đang cần soi bảng thành phần gấp, tìm đồ skincare chữa cháy hay gặp vấn đề với đơn hàng nào cứ nhắn mình hỗ trợ ngay nhé.',
      source: 'domain',
      suggestedProducts: [],
    };
  }

  if (
    /^(?:xin chao|chao ban|chao shop|chao|alo|co ai o day khong|co ai khong)(?:\s+[\p{L}\p{N}]+){0,3}[!.?]*$/u.test(
      qAscii
    )
  ) {
    if (params.hasSkinId) {
      return {
        reply: `Chào **${params.userName}**! Mình là **Trợ lý ReSkin AI** trực 24/7 đây. Mình đã kết nối sẵn với **Hồ sơ Da (${params.skinSummary})** của bạn để lọc thành phần kích ứng và chấm điểm hợp da tự động. Hôm nay bạn đang muốn tìm mỹ phẩm gì, kiểm tra bảng thành phần hay cần hướng dẫn đăng bán?`,
        source: 'domain',
        suggestedProducts: [],
      };
    }
    return {
      reply: `Chào **${params.userName}**! Mình là **Trợ lý ReSkin AI** — trợ lý tìm mỹ phẩm hợp da và bảo vệ giao dịch trên ReSkin. Để mình chấm điểm độ hợp da chuẩn nhất cho toàn bộ 50 sản phẩm, bạn có thể làm nhanh bài **Khảo sát da 45 giây** ở đầu trang chủ, hoặc nhắn trực tiếp loại da và món đồ bạn đang tìm ngay tại đây nhé!`,
      source: 'domain',
      suggestedProducts: [],
    };
  }

  // 0c. Hỏi về danh tính AI / độ tin cậy dữ liệu
  if (/(nguoi that hay ai|ban la nguoi hay ai|lay du lieu o dau|co bia thong tin)/i.test(qAscii)) {
    return {
      reply:
        'Mình là trợ lý trí tuệ nhân tạo chuyên biệt của **ReSkin**, được kết nối trực tiếp với kho dữ liệu bảng thành phần INCI đã xác thực trên sàn, quy chuẩn kiểm chứng 3 điểm và trạng thái Ví bảo chứng. Mình chỉ đối chiếu từ bảng thành phần thật và dữ liệu thực tế trên hệ thống, tuyệt đối không tự suy đoán hay bịa đặt công dụng sản phẩm.',
      source: 'domain',
      suggestedProducts: [],
    };
  }

  // 0d. Hỏi năng lực của Trợ lý AI (7 nhóm năng lực theo tệp 09)
  if (
    /(ban la ai|tro ly la ai|giup gi|giup duoc gi|ho tro gi|lam duoc gi|lam duoc nhung gi|hoi ban duoc gi|tinh nang cua ban)/i.test(
      qAscii
    )
  ) {
    return {
      reply: [
        'Mình là **Trợ lý ReSkin AI** — mình có thể hỗ trợ bạn tức thì **7 nhóm việc** sau:',
        '1. **Tìm mỹ phẩm hợp da theo ngân sách:** Lọc theo loại da, sắc độ da, dung tích, khu vực (*ĐH FTU, Cầu Giấy, Đống Đa*) và giá.',
        '2. **Soi bảng thành phần INCI & lọc dị ứng:** Kiểm tra cồn khô, hương liệu và Personal Blacklist.',
        '3. **Cảnh báo xung đột hoạt chất:** Phát hiện rủi ro khi dùng chung Retinol, BHA, AHA, Vitamin C, Benzoyl Peroxide.',
        '4. **Kiểm tra hạn mở nắp (PAO) & soi đèn flash:** Giải thích hạn dùng thực tế và quy chuẩn vệ sinh.',
        '5. **Tra mã giảm giá & giao nhận 0đ:** Điều kiện mã `FREESHIP12`, `SHIPZERO16`, `RESKIN10` và điểm hẹn QR Handshake.',
        '6. **Hướng dẫn đăng bán đạt 3 mức an toàn:** Quét vỏ hộp/mã vạch, chụp hóa đơn, mã lô sản xuất và ảnh soi đèn flash.',
        '7. **Bảo vệ giao dịch Escrow 24h:** Giữ tiền 24 giờ thẩm định, báo bom hàng đền bù 32.000đ và khiếu nại Trọng tài.',
      ].join('\n'),
      source: 'domain',
      suggestedProducts: [],
    };
  }

  // 0e. Hướng dẫn sử dụng website cho người mới (theo Phần 2 tệp 09)
  if (
    /(dung web|su dung web|huong dan su dung|cach dung|cach mua|cach ban|bat dau tu dau|nguoi moi|moi vao trang)/i.test(
      qAscii
    )
  ) {
    return {
      reply: [
        'Lộ trình 4 bước dùng **ReSkin** gọn nhẹ cho bạn mới:',
        '1. **Bước 1 — Tạo Hồ sơ Da (45 giây):** Hoàn thành 4 câu hỏi về loại da, sắc độ da, lịch sử kích ứng và hoạt chất đang dùng để hệ thống chấm điểm tương thích (0–100) cho toàn bộ 50 sản phẩm.',
        '2. **Bước 2 — Lọc & So sánh:** Dùng **Bộ lọc thông minh** bên trái (khu vực ĐH FTU / Cầu Giấy / Đống Đa, nhóm sản phẩm, dung tích, 3 mức an toàn). Bấm **`+ So sánh`** tối đa 3 món hoặc **Trả giá** ngay trên trang sản phẩm.',
        '3. **Bước 3 — Đặt mua qua Ví bảo chứng:** Tiền được khóa tạm giữ trên ReSkin. Gặp mặt đồng kiểm & quét mã QR (**0đ vận chuyển**) hoặc giao nội thành, có thêm **24 giờ thẩm định** trước khi giải ngân.',
        '4. **Bước 4 — Đăng bán & Tủ đồ sản phẩm của bạn:** Bấm **`+ Đăng bán`** để quét vỏ hộp đạt **3 mức an toàn**, hoặc vào **Tủ đồ sản phẩm của bạn → Rà soát sản phẩm đang dùng** để quét mã vạch (Open Beauty Facts) tìm chất gây kích ứng.',
      ].join('\n'),
      source: 'domain',
      suggestedProducts: [],
    };
  }

  // 0f. Lỗi camera / quét mã vạch
  if (/(loi camera|man hinh.*den|khong hien camera|quet ma vach)/i.test(qAscii)) {
    return {
      reply:
        '📷 **Khắc phục nhanh khi quét mã vạch bằng Camera:**\n1. Đảm bảo bạn đang truy cập qua đường dẫn bảo mật **`https://`** (trình duyệt di động chặn camera trên `http://`).\n2. Cấp quyền **Cho phép truy cập Camera** cho Safari/Chrome trong cài đặt trang web.\n3. Nếu chai nhựa tròn bóng khó bắt nét, hãy bấm nút **Tải ảnh chụp mã vạch lên** ngay trong khung quét để hệ thống giải mã từ ảnh!',
      source: 'domain',
      suggestedProducts: [],
    };
  }

  // 0g. Thắc mắc vệ sinh / soi đèn flash / giao dịch ngoài
  if (/(giao dich ngoai|chuyen khoan rieng|ket ban zalo|zalo)/i.test(qAscii)) {
    return {
      reply:
        '🛡️ **Tuyệt đối không nên giao dịch ngoài sàn!** Nếu chuyển khoản riêng qua Zalo/ngân hàng ngoài ReSkin, bạn sẽ mất toàn bộ quyền bảo vệ của **Ví bảo chứng 24 giờ**, không được hoàn tiền 100% khi gặp hàng giả và không được đền bù **32.000đ** nếu bị bùng hẹn.',
      source: 'domain',
      suggestedProducts: [],
    };
  }

  if (/(ve sinh khong|mat ve sinh|sach khong|nhiem khuan|soi den flash)/i.test(qAscii)) {
    return {
      reply: [
        '🧼 **Quy chuẩn vệ sinh & kiểm chứng dung tích trên ReSkin:**',
        '• **Cấm tuyệt đối:** Mascara đã mở, kẻ mắt nước, son kem/son bóng đầu cọ chạm môi và mỹ phẩm tự chiết.',
        '• **Chỉ duyệt bao bì an toàn:** Chai vòi pump, tuýp bóp, ống nhỏ giọt, son thỏi đã khử khuẩn bề mặt và cushion kèm mút sạch.',
        '• **Soi đèn flash chai đục:** Người bán tắt đèn phòng, áp sát đèn flash điện thoại sau lưng chai để hiện rõ vạch chất lỏng thật bên trong trước khi bạn đặt mua.',
      ].join('\n'),
      source: 'domain',
      suggestedProducts: [],
    };
  }

  // 0h. Độ uy tín / sợ hàng giả hoặc mất tiền
  if (
    /(uy tin khong|co uy tin|lua dao|so hang gia|so mat tien|co an toan khong)/i.test(qAscii) &&
    !/tim|goi y|duoi \d/i.test(qAscii)
  ) {
    return {
      reply: [
        'Bạn hoàn toàn yên tâm — bạn **không phải chuyển tiền trực tiếp cho người bán** trước khi nhận hàng! ReSkin bảo vệ qua 3 lớp:',
        '1. **Ví bảo chứng 2 chiều:** Tiền được khóa tạm giữ trên sàn; chỉ giải ngân sau khi bạn nhận hàng và hết **24 giờ thẩm định**.',
        '2. **3 mức an toàn:** Đối chiếu hóa đơn chính hãng, mã lô sản xuất và ảnh soi đèn flash thực tế.',
        '3. **Trọng tài 3 bên:** Phát hiện hàng giả, sai dung tích hoặc biến chất trong 24h → bấm **Khiếu nại** để đóng băng tiền và hoàn **100%**.',
      ].join('\n'),
      source: 'domain',
      suggestedProducts: [],
    };
  }

  // 0i. Tư vấn skincare sinh viên / thức khuya ôn thi / phục hồi da kích ứng
  if (/(thuc khuya|on thi|deadline|phuc hoi da|bong troc|do rat)/i.test(qAscii)) {
    const isRecovery = /(phuc hoi|bong troc|do rat|kich ung)/i.test(qAscii);
    const picks = [...params.scoredProducts]
      .filter(({ product }) => {
        const c = classifyInciList(product.inci_ingredients);
        return !c.groups.has('drying_alcohol') && !c.groups.has('fragrance');
      })
      .sort((a, b) => b.compatibility.score - a.compatibility.score)
      .slice(0, 3);

    return {
      reply: isRecovery
        ? '🌿 **Phục hồi da đỏ rát / kích ứng treatment:** Tạm ngưng AHA, BHA, Retinol và Vitamin C nguyên chất trong 5–7 ngày. Chuyển về chu trình tối giản gồm **Panthenol (B5), Rau má (Centella), Ceramide, Hyaluronic Acid** và tránh tuyệt đối cồn khô & hương liệu. Gợi ý 3 món lành tính đang sẵn hàng trên sàn:'
        : '📚 **Chữa cháy da thức khuya ôn thi / chạy deadline:** Làm sạch kỹ mỗi tối với tẩy trang không cồn + sữa rửa mặt dịu nhẹ, bổ sung **Niacinamide (4–5%)** hoặc **BHA (1–2%)** 2–3 tối/tuần kết hợp gel dưỡng thấm nhanh. Gợi ý 3 món hợp da bạn đang có sẵn:',
      source: 'domain',
      suggestedProducts: mapSuggestedProducts(picks),
    };
  }

  if (/(moi tap skincare|quy trinh duong da|cham soc da co ban|skincare co ban|bat dau skincare)/i.test(qAscii)) {
    const budgetPicks = [...params.scoredProducts]
      .filter(
        (c) =>
          c.product.price <= 165_000 &&
          ['cleanser', 'moisturizer', 'sunscreen'].includes(c.product.category_slug)
      )
      .sort((a, b) => b.compatibility.score - a.compatibility.score)
      .slice(0, 3);
    return {
      reply: [
        'Với bạn mới tập skincare & ngân sách sinh viên, chỉ cần tập trung **3 bước nền tảng**:',
        '1. **Làm sạch dịu nhẹ:** Tẩy trang không cồn + sữa rửa mặt pH 5.5.',
        `2. **Dưỡng ẩm phục hồi:** Kết cấu hợp nền da (**${params.skinSummary}**).`,
        '3. **Chống nắng ban ngày:** SPF 50+ đều đặn mỗi sáng.',
        budgetPicks.length > 0
          ? '\nDưới đây là 3 sản phẩm giá mềm hợp da bạn nhất đang có trên sàn:'
          : '',
      ]
        .filter(Boolean)
        .join('\n'),
      source: 'domain',
      suggestedProducts: mapSuggestedProducts(budgetPicks),
    };
  }

  // 1. Xung đột hoạt chất
  if (
    /(bha|aha|salicylic|glycolic|benzoyl|vitamin c|ascorbic).*(retinol|retinoid|niacinamide)|(retinol|retinoid).*(bha|aha|sang|buoi sang|spf|chong nang)|xung dot|chung buoi/i.test(
      qAscii
    )
  ) {
    const targetIngredients: string[] = [];
    if (/bha|salicylic/i.test(qAscii)) targetIngredients.push('Salicylic Acid');
    if (/aha|glycolic/i.test(qAscii)) targetIngredients.push('Glycolic Acid');
    if (/benzoyl|bpo/i.test(qAscii)) targetIngredients.push('Benzoyl Peroxide');
    if (/vitamin c|ascorbic/i.test(qAscii)) targetIngredients.push('Ascorbic Acid');
    if (/retinol|retinoid/i.test(qAscii)) targetIngredients.push('Retinol');

    const virtualCabinet = [
      ...params.cabinetItems,
      ...(params.cabinetItems.some((i) =>
        i.inci_ingredients.some((x) => x.toLowerCase().includes('retin'))
      )
        ? []
        : [
            {
              id: 'virtual-retinol',
              product_name: 'Retinol buổi tối',
              inci_ingredients: ['Retinol'],
              reaction_status: 'safe' as const,
              usage_slot: 'PM' as const,
            },
          ]),
    ];

    const conflicts = detectRoutineConflicts(
      {
        title: 'Hoạt chất bạn hỏi',
        inci_ingredients: targetIngredients.length > 0 ? targetIngredients : ['Salicylic Acid'],
      },
      virtualCabinet
    );

    if (conflicts.length > 0) {
      const lines = conflicts.slice(0, 2).map(
        (c, i) =>
          `${i + 1}. **${c.title}**\n   • ${c.warningMessage}\n   • 💡 ${c.recommendation}`
      );
      return {
        reply: `⛔ **Không nên dùng chung buổi!** Dựa trên ma trận xung đột hoạt chất & tủ đồ hiện tại của ${params.userName}:\n\n${lines.join('\n\n')}`,
        source: 'domain',
        suggestedProducts: [],
      };
    }

    return {
      reply:
        '⚠️ Quy tắc an toàn Routine ReSkin:\n• **AHA/BHA + Retinol:** Không dùng cùng buổi → dùng **xen kẽ tối lẻ / tối chẵn**.\n• **Benzoyl Peroxide + Retinol:** Oxy hóa vô hiệu hóa nhau → tách BPO sáng, Retinol tối.\n• **Vitamin C + Niacinamide:** Chờ 15–20 phút giữa hai lớp hoặc tách sáng/tối nếu da nhạy cảm.',
      source: 'domain',
      suggestedProducts: [],
    };
  }

  // 2. Giải thích Personal Blacklist hoặc thành phần INCI
  if (
    /(blacklist|di ung|kich ung|thanh phan|inci|linalool|fragrance|con kho)/i.test(qAscii) &&
    !/(khong.*(con|alcohol|huong lieu|fragrance)|loc|tim|san pham nao|goi y|duoi \d)/i.test(qAscii)
  ) {
    if (params.blacklist.length === 0) {
      return {
        reply: `Hiện danh sách thành phần cần tránh của **${params.userName}** chưa có chất nào. Bạn hãy vào **Tủ đồ sản phẩm của bạn → Rà soát sản phẩm đang dùng** (/cabinet/audit) để quét mã vạch/vỏ hộp và hệ thống tự lọc 1–3 chất nghi ngờ cao nhất nhé!`,
        source: 'domain',
        suggestedProducts: [],
      };
    }
    const details = params.blacklist.map((b) => {
      const info = getInciExplanation(b.inci_name);
      return `• **${b.inci_name}** (nghi ngờ ${b.suspect_score}%): ${info.risk ?? info.benefit}`;
    });
    return {
      reply: `🛡️ **Phân tích Personal Blacklist của ${params.userName} (${params.skinSummary}):**\n\n${details.join('\n')}\n\nMọi sản phẩm chứa các chất trên sẽ tự động bị gắn cảnh báo 🔴 **Tránh dùng (<70%)** trên sàn giao dịch.`,
      source: 'domain',
      suggestedProducts: [],
    };
  }

  // 3. QR Handshake, Giao dịch trực tiếp, Ví Escrow, Voucher, Bom hàng / Khiếu nại
  if (
    /(quet ma qr|handshake|giao dich truc tiep|escrow|bao chung|van chuyen|mien phi van chuyen|voucher|ma giam gia|freeship12|bom hang|khieu nai|phi san)/i.test(
      qAscii
    )
  ) {
    if (/(bom hang|bung hen|tranh chap|khieu nai)/i.test(qAscii)) {
      return {
        reply: `⚖️ **Cơ chế bảo vệ & chế tài ReSkin:**\n1. Nếu người mua **bom hàng / bùng hẹn**: Hệ thống trích ngay **${formatVnd(NO_SHOW_PENALTY_AMOUNT)}** từ tiền khóa Escrow đền bù người bán, cộng 1 gậy vi phạm và mở bán lại sản phẩm.\n2. Nếu nhận hàng **vỡ/rò rỉ, sai Batch Code (hàng giả) hoặc hụt dung tích >30%**: Mở khiếu nại trong **24 giờ thẩm định** để Trọng tài hoàn tiền **100%**.\n3. Khiếu nại cảm tính sẽ bị từ chối và khóa mã giảm giá 30 ngày nếu cố tình gian dối.`,
        source: 'domain',
        suggestedProducts: [],
      };
    }

    const freeship = params.vouchers.find((v) => v.code === 'FREESHIP12');
    const voucherNote = freeship
      ? `\n\n🎟️ **Voucher đang mở:** Mã \`${freeship.code}\` — ${freeship.description}`
      : '';

    return {
      reply: `🤝 **Giao dịch trực tiếp QR Handshake 0đ & Ví Escrow ReSkin:**\n1. Người mua khóa 100% tiền vào **Ví tạm giữ Escrow** trước khi hẹn gặp tại ĐH Ngoại thương (FTU), Cầu Giấy hoặc Đống Đa.\n2. Gặp mặt đồng kiểm vỏ hộp, mã lô và dung tích thực.\n3. Ưng ý → Quét **mã QR / OTP 6 số** xác nhận bàn giao với **0đ phí vận chuyển**, kèm **24 giờ thẩm định** trước khi giải ngân!\n4. Giao hàng nội thành: phí cố định **${formatVnd(DELIVERY_SHIPPING_FEE)}** kèm 24h thẩm định.${voucherNote}`,
      source: 'domain',
      suggestedProducts: [],
    };
  }

  // 4. Tìm kiếm / Lọc sản phẩm (trên chuỗi đã giải mã 130+ từ viết tắt & bỏ dấu)
  let candidates = [...params.scoredProducts];

  // Lọc ngân sách ("dưới 150k", "duoi 200k", "< 180.000")
  const budgetMatchK = /(?:duoi|<=|<|toi da|tam|khoang)\s*(\d{2,3})\s*k\b/i.exec(qAscii);
  const budgetMatchVnd = /(?:duoi|<=|<|toi da)\s*(\d{2,3})[.,](\d{3})/i.exec(qAscii);
  if (budgetMatchK?.[1]) {
    const limit = Number(budgetMatchK[1]) * 1000;
    candidates = candidates.filter((c) => c.product.price <= limit);
  } else if (budgetMatchVnd?.[1] && budgetMatchVnd?.[2]) {
    const limit = Number(`${budgetMatchVnd[1]}${budgetMatchVnd[2]}`);
    candidates = candidates.filter((c) => c.product.price <= limit);
  }

  // Lọc không cồn / không hương liệu
  if (/(khong).*(con|alcohol|huong lieu|fragrance)|lanh tinh/i.test(qAscii)) {
    const avoidAlcohol = /(con|alcohol)/i.test(qAscii);
    const avoidFragrance = /(huong lieu|fragrance)/i.test(qAscii);
    candidates = candidates.filter(({ product }) => {
      const classified = classifyInciList(product.inci_ingredients);
      if (avoidAlcohol && classified.groups.has('drying_alcohol')) return false;
      if (avoidFragrance && classified.groups.has('fragrance')) return false;
      if (!avoidAlcohol && !avoidFragrance) {
        return !classified.groups.has('drying_alcohol') && !classified.groups.has('fragrance');
      }
      return true;
    });
  }

  // Lọc theo danh mục (đã giải mã kcn/srm/tt/kd/kda/tbc...)
  if (/(kem chong nang|chong nang|spf|sun)/i.test(qAscii)) {
    candidates = candidates.filter((c) => c.product.category_slug === 'sunscreen');
  } else if (/(serum|tinh chat|bha|aha|niacinamide|vitamin c)/i.test(qAscii)) {
    candidates = candidates.filter((c) => c.product.category_slug === 'serum');
  } else if (/(kem duong am|kem duong|duong am)/i.test(qAscii)) {
    candidates = candidates.filter((c) => c.product.category_slug === 'moisturizer');
  } else if (/(sua rua mat|tay trang|lam sach)/i.test(qAscii)) {
    candidates = candidates.filter((c) => c.product.category_slug === 'cleanser');
  } else if (/\bson\b|moi/i.test(qAscii)) {
    candidates = candidates.filter((c) => c.product.category_slug === 'lipstick');
  } else if (/cushion|phan nuoc/i.test(qAscii)) {
    candidates = candidates.filter((c) => c.product.category_slug === 'cushion');
  }

  // Lọc theo khu vực (đã giải mã ftu/cg/đđ)
  if (/dai hoc ngoai thuong|\bftu\b|chua lang/i.test(combined)) {
    candidates = candidates.filter((c) => c.product.meetup_area === 'ĐH FTU');
  } else if (/cau giay/i.test(qAscii)) {
    candidates = candidates.filter((c) => c.product.meetup_area === 'Cầu Giấy');
  } else if (/dong da/i.test(qAscii)) {
    candidates = candidates.filter((c) => c.product.meetup_area === 'Đống Đa');
  }

  candidates.sort((a, b) => {
    if (b.compatibility.score !== a.compatibility.score) {
      return b.compatibility.score - a.compatibility.score;
    }
    if (Number(b.product.is_verified) !== Number(a.product.is_verified)) {
      return Number(b.product.is_verified) - Number(a.product.is_verified);
    }
    return a.product.price - b.product.price;
  });

  const top = candidates.slice(0, 3);
  const suggestedProducts = mapSuggestedProducts(top);

  if (top.length === 0) {
    return {
      reply:
        'Mình chưa tìm thấy sản phẩm đang mở bán nào khớp đúng điều kiện vừa lọc. Bạn có thể nới nhẹ ngân sách hoặc tạo **Watchlist báo giá tự động** ở mục Đã lưu (/saved?tab=watchlist) để ReSkin báo ngay khi có người đăng nhé!',
      source: 'domain',
      suggestedProducts: [],
    };
  }

  const lines = top.map(
    ({ product, compatibility }, i) =>
      `${i + 1}. **${product.brand} ${formatProductTitle(product.title)}** — **${formatVnd(product.price)}** · Độ hợp da **${compatibility.score}/100**\n   _${compatibility.whyThisFitsYou}_`
  );

  return {
    reply: `✨ Dựa trên hồ sơ **${params.skinSummary}** của **${params.userName}**, đây là top sản phẩm phù hợp nhất đang mở bán trên ReSkin:\n\n${lines.join('\n\n')}`,
    source: 'domain',
    suggestedProducts,
  };
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Yêu cầu JSON không hợp lệ.' }, { status: 400 });
  }

  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Câu hỏi không hợp lệ.' },
      { status: 400 }
    );
  }

  const rawMessage = parsed.data.message;
  const expandedQuery = expandVietnameseShorthand(rawMessage);
  const normalizedQuery = stripVietnameseDiacritics(expandedQuery);

  const [viewer, cabinet, { products }, vouchers] = await Promise.all([
    getViewer(),
    getCabinetData(),
    getMarketplaceProducts(),
    fetchActiveVouchers(),
  ]);

  const scoredProducts = scoreProductsForUser(products, cabinet.skinId, cabinet.blacklist);
  const hasSkinId = cabinet.skinId !== null;
  const skinSummary = cabinet.skinId
    ? `${SKIN_TYPE_LABEL[cabinet.skinId.skin_type]} · Undertone ${cabinet.skinId.undertone}`
    : 'Chưa khảo sát da';

  const fallback = buildDeterministicReply({
    rawQuestion: rawMessage,
    expandedQuestion: expandedQuery,
    normalizedQuestion: normalizedQuery,
    userName: viewer.profile.full_name || viewer.user.shortName,
    hasSkinId,
    skinSummary,
    scoredProducts,
    blacklist: cabinet.blacklist,
    cabinetItems: cabinet.items,
    vouchers,
  });

  if (!hasGeminiApiKeys()) {
    return NextResponse.json(fallback);
  }

  // Truy xuất các tệp .md khớp từ khóa trong src/data/ (đã giải mã 130+ từ viết tắt trước khi chấm điểm)
  const retrieved = retrieveRelevantKnowledge(rawMessage, { maxDocs: 3 });
  const knowledgeContext = retrieved.combinedText || FALLBACK_KNOWLEDGE;

  try {
    const topCatalogContext = [...scoredProducts]
      .sort((a, b) => b.compatibility.score - a.compatibility.score)
      .slice(0, 12)
      .map(
        ({ product, compatibility }) =>
          `- [${product.category_slug}] ${product.brand} ${formatProductTitle(product.title)} | Giá ${formatVnd(product.price)} | ${product.volume_tier} | ${product.meetup_area} | 3 mức an toàn: ${product.is_verified ? 'Có' : 'Chưa'} | Độ hợp da: ${compatibility.score}/100 (${compatibility.whyThisFitsYou})`
      )
      .join('\n');

    const matchedContext =
      fallback.suggestedProducts.length > 0
        ? `\nSản phẩm lọc khớp trực tiếp yêu cầu hiện tại (từ kho ${scoredProducts.length} món):\n${fallback.suggestedProducts
            .map(
              (p) =>
                `- ${p.brand} ${formatProductTitle(p.title)} | Giá ${formatVnd(p.price)} | Độ hợp da ${p.score}/100 | ${p.volumeTier} | 3 mức an toàn: ${p.isVerified ? 'Có' : 'Chưa'}`
            )
            .join('\n')}`
        : '';

    const systemPrompt = [
      'Bạn là Trợ lý ReSkin AI — chuyên viên tư vấn mỹ phẩm & bảo vệ giao dịch thực thụ trên sàn trao đổi mỹ phẩm ReSkin.',
      'QUY TẮC GIAO TIẾP BẮT BUỘC:',
      '- Luôn xưng "mình" và gọi người dùng là "bạn", giọng điệu tự nhiên, ấm áp, gần gũi như chuyên viên tư vấn mỹ phẩm thực thụ (không cứng nhắc kiểu tổng đài).',
      '- Tự động hiểu mượt câu hỏi viết tắt, teencode và câu gõ không dấu tiếng Việt (ví dụ: j/zi = gì, ntn = như thế nào, v/z = vậy, ko/k/kh/khum = không, dc/đc = được, mik/mk/tui = mình, sp = sản phẩm, mp = mỹ phẩm, kcn = kem chống nắng, srm = sữa rửa mặt, kd/kda = kem dưỡng ẩm, tt = tẩy trang, tp = thành phần, hsd = hạn sử dụng, fs = miễn phí vận chuyển, gdtt = giao dịch trực tiếp, auth = chính hãng, fake = hàng giả, pass = bán lại, bill = hóa đơn).',
      '- TUYỆT ĐỐI KHÔNG bao giờ hỏi vặn lại kiểu "bạn viết tắt chữ này nghĩa là gì?" khi ngữ cảnh đã rõ.',
      '- Đi thẳng vào trọng tâm câu hỏi trong 2–4 câu đầu (tối đa ~180 từ), dùng gạch đầu dòng rõ ràng, luôn đối chiếu với Hồ sơ Da Kỹ thuật số của người dùng và kho 50 sản phẩm thật đang mở bán trên sàn. Không tự bịa sản phẩm hay thành phần không có trong dữ liệu.',
      '',
      '=== TRI THỨC RESKIN KHỚP CÂU HỎI ===',
      knowledgeContext,
      '',
      '=== HỒ SƠ DA & KHO 50 SẢN PHẨM HIỆN TẠI ===',
      `Người dùng: ${viewer.profile.full_name || viewer.user.shortName} (${skinSummary}).`,
      `Personal Blacklist: ${cabinet.blacklist.map((b) => `${b.inci_name} (${b.suspect_score}%)`).join(', ') || 'Trống'}.`,
      `Tủ đồ đang dùng: ${cabinet.items.filter((i) => i.reaction_status === 'safe').map((i) => `${i.product_name} (${i.usage_slot})`).join(', ') || 'Trống'}.`,
      `Kho sàn hiện có ${scoredProducts.length} sản phẩm đang mở bán (top 12 hợp da nhất):\n${topCatalogContext}${matchedContext}`,
      `Voucher đang hoạt động: ${vouchers.map((v) => `${v.code} (${v.description})`).join('; ')}.`,
    ].join('\n');

    const userPrompt =
      expandedQuery !== rawMessage.trim().toLowerCase()
        ? `Tin nhắn gốc của người dùng: "${rawMessage}"\n(Nội dung đã giải mã viết tắt: "${expandedQuery}")`
        : rawMessage;

    const rotated = await callGeminiGenerateContent({
      timeoutMs: 14_000,
      body: {
        system_instruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        generationConfig: { temperature: 0.3, maxOutputTokens: 480 },
      },
    });

    if (!rotated.ok) {
      return NextResponse.json(fallback);
    }

    const json = rotated.data as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const aiText = json.candidates?.[0]?.content?.parts
      ?.map((p) => p.text ?? '')
      .join('')
      .trim();

    if (!aiText) {
      return NextResponse.json(fallback);
    }

    return NextResponse.json({
      reply: aiText,
      source: 'gemini',
      suggestedProducts: fallback.suggestedProducts,
    } satisfies AssistantResponsePayload);
  } catch {
    return NextResponse.json(fallback);
  }
}
