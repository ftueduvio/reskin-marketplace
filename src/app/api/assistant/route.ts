import fs from 'node:fs';
import path from 'node:path';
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
import { SKIN_TYPE_LABEL } from '@/lib/skin-profile-options';
import { callGeminiGenerateContent, hasGeminiApiKeys } from '@/lib/gemini-rotator';
import { formatVnd } from '@/lib/utils';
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
  'Chính sách giao dịch: Tích Xanh 3 Điểm (ảnh kiểm chứng dung tích + hóa đơn Mall + Batch Code); QR Handshake tại FTU phí ship 0đ; Giao hàng nội thành 16.000đ có 24h thẩm định; Phí sàn 3k (<100k), 5k (100k-300k), 3% tối đa 15k (>300k); Bom hàng phạt 32.000đ.',
].join('\n');

let cachedKnowledgeBase: string | null = null;

function loadReskinKnowledgeBase(): string {
  if (cachedKnowledgeBase !== null) {
    return cachedKnowledgeBase;
  }
  try {
    const content = fs.readFileSync(
      path.join(process.cwd(), 'src/data/reskin-knowledge.md'),
      'utf-8'
    );
    cachedKnowledgeBase = content.trim() || FALLBACK_KNOWLEDGE;
  } catch {
    cachedKnowledgeBase = FALLBACK_KNOWLEDGE;
  }
  return cachedKnowledgeBase;
}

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

/**
 * Bộ phản hồi dự phòng thông minh (0ms Deterministic Domain Fallback) dùng trực tiếp
 * evaluateCompatibility, detectRoutineConflicts, inci-dictionary và escrow.ts.
 */
function buildDeterministicReply(params: {
  question: string;
  userName: string;
  skinSummary: string;
  scoredProducts: ReturnType<typeof scoreProductsForUser<Awaited<ReturnType<typeof getMarketplaceProducts>>['products'][number]>>;
  blacklist: Awaited<ReturnType<typeof getCabinetData>>['blacklist'];
  cabinetItems: Awaited<ReturnType<typeof getCabinetData>>['items'];
  vouchers: readonly VoucherRow[];
}): AssistantResponsePayload {
  const q = params.question.toLowerCase();

  // 1. Hỏi về xung đột hoạt chất (BHA/AHA + Retinol, Vitamin C + Niacinamide, Benzoyl Peroxide)
  if (
    /(bha|aha|salicylic|glycolic|benzoyl|vitamin c|ascorbic).*(retinol|retinoid|niacinamide)|(retinol|retinoid).*(bha|aha|sáng|buổi sáng|spf|chống nắng)|xung đột|chung buổi/i.test(
      q
    )
  ) {
    const targetIngredients: string[] = [];
    if (/bha|salicylic/i.test(q)) targetIngredients.push('Salicylic Acid');
    if (/aha|glycolic/i.test(q)) targetIngredients.push('Glycolic Acid');
    if (/benzoyl|bpo/i.test(q)) targetIngredients.push('Benzoyl Peroxide');
    if (/vitamin c|ascorbic/i.test(q)) targetIngredients.push('Ascorbic Acid');
    if (/retinol|retinoid/i.test(q)) targetIngredients.push('Retinol');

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
        '⚠️ Quy tắc an toàn Routine ReSkin:\n• **AHA/BHA + Retinol:** Không dùng cùng buổi (dễ bỏng rát, bong tróc) → nên dùng **xen kẽ tối lẻ / tối chẵn**.\n• **Benzoyl Peroxide + Retinol:** Oxy hóa vô hiệu hóa nhau → tách BPO sáng, Retinol tối.\n• **Vitamin C + Niacinamide:** Nên đợi 15–20 phút giữa hai lớp hoặc tách sáng/tối nếu da nhạy cảm.',
      source: 'domain',
      suggestedProducts: [],
    };
  }

  // 2. Giải thích Personal Blacklist hoặc thành phần INCI
  if (/blacklist|dị ứng|kích ứng|thành phần|inci|linalool|fragrance|cồn/i.test(q) && !/không chứa|lọc|tìm/i.test(q)) {
    if (params.blacklist.length === 0) {
      return {
        reply: `Hiện Personal Blacklist của ${params.userName} chưa có chất nào. Bạn hãy vào **Tủ đồ da → Kiểm toán sản phẩm** (/cabinet/audit) để hệ thống tự chạy phép hiệu Tập B \\ Tập A và lọc 1–3 chất nghi ngờ cao nhất nhé!`,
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

  // 3. Hỏi về QR Handshake, Ví Escrow, Voucher FREESHIP12 hoặc Bom hàng
  if (/qr|handshake|escrow|bảo chứng|ship|voucher|freeship12|bom hàng|khiếu nại|phí sàn/i.test(q)) {
    if (/bom hàng|bùng hẹn|tranh chấp|khiếu nại/i.test(q)) {
      return {
        reply: `⚖️ **Cơ chế bảo vệ & chế tài ReSkin:**\n1. Nếu người mua **bom hàng / bùng hẹn**: Hệ thống trích ngay **${formatVnd(NO_SHOW_PENALTY_AMOUNT)}** từ tiền khóa Escrow đền bù người bán, cộng 1 gậy vi phạm và mở bán lại sản phẩm.\n2. Nếu nhận hàng **vỡ/rò rỉ, sai Batch Code (hàng giả) hoặc hụt dung tích >30%**: Mở khiếu nại trong **24 giờ thẩm định** để Trọng tài hoàn tiền **100%**.\n3. Khiếu nại cảm tính (không hợp mùi/màu, đổi ý) sẽ bị từ chối và khóa voucher 30 ngày nếu cố tình gian dối.`,
        source: 'domain',
        suggestedProducts: [],
      };
    }

    const freeship = params.vouchers.find((v) => v.code === 'FREESHIP12');
    const voucherNote = freeship
      ? `\n\n🎟️ **Voucher đang mở:** Mã \`${freeship.code}\` — ${freeship.description}`
      : '';

    return {
      reply: `🤝 **Cơ chế QR Handshake 0đ ship & Ví Escrow ReSkin:**\n1. Người mua khóa 100% tiền vào **Ví tạm giữ Escrow** trước khi hẹn gặp tại sảnh/cổng ĐH FTU (chống bùng hẹn tuyệt đối).\n2. Gặp trực tiếp kiểm tra sản phẩm tận tay (check mã lô, soi đèn flash).\n3. Ưng ý → Người mua đưa **mã QR / mã 6 số** cho người bán quét → tiền giải ngân tức thì với **0đ phí vận chuyển**!\n4. Nếu chọn Giao hàng liên kết nội thành: phí ship cố định **${formatVnd(DELIVERY_SHIPPING_FEE)}** kèm **24 giờ thẩm định**.\n5. Phí bảo chứng sàn vi mô (người bán chịu khi hoàn tất): **3.000đ** (<100k), **5.000đ** (100k–300k), **3% tối đa 15.000đ** (>300k).${voucherNote}`,
      source: 'domain',
      suggestedProducts: [],
    };
  }

  // 4. Tìm kiếm / Gợi ý sản phẩm hợp da nhất (lọc theo giá, không cồn/hương liệu, danh mục)
  let candidates = [...params.scoredProducts];

  // Lọc ngân sách nếu người dùng nhắc số tiền (vd "dưới 180k", "200.000")
  const budgetMatch = /(?:dưới|<=|<|tối đa)\s*(\d{2,3})\s*k/i.exec(q);
  if (budgetMatch?.[1]) {
    const limit = Number(budgetMatch[1]) * 1000;
    candidates = candidates.filter((c) => c.product.price <= limit);
  }

  // Lọc không cồn / không hương liệu
  if (/không.*(cồn|alcohol|hương liệu|fragrance)|lành tính/i.test(q)) {
    candidates = candidates.filter(({ product }) => {
      const classified = classifyInciList(product.inci_ingredients);
      return !classified.groups.has('drying_alcohol') && !classified.groups.has('fragrance');
    });
  }

  // Lọc theo danh mục nếu nhắc tới
  if (/chống nắng|spf|sun/i.test(q)) {
    candidates = candidates.filter((c) => c.product.category_slug === 'sunscreen');
  } else if (/serum/i.test(q)) {
    candidates = candidates.filter((c) => c.product.category_slug === 'serum');
  } else if (/son/i.test(q)) {
    candidates = candidates.filter((c) => c.product.category_slug === 'lipstick');
  } else if (/cushion/i.test(q)) {
    candidates = candidates.filter((c) => c.product.category_slug === 'cushion');
  }

  candidates.sort((a, b) => {
    if (b.compatibility.score !== a.compatibility.score) {
      return b.compatibility.score - a.compatibility.score;
    }
    return Number(b.product.is_verified) - Number(a.product.is_verified);
  });

  const top = candidates.slice(0, 3);
  const suggestedProducts: AssistantSuggestedProduct[] = top.map(({ product, compatibility }) => ({
    id: product.id,
    title: product.title,
    brand: product.brand,
    price: product.price,
    score: compatibility.score,
    tier: compatibility.tier,
    volumeTier: product.volume_tier,
    isVerified: product.is_verified,
  }));

  if (top.length === 0) {
    return {
      reply:
        'Mình chưa tìm thấy sản phẩm đang mở bán nào khớp đúng điều kiện vừa lọc. Bạn hãy tạo **Watchlist báo giá tự động** ở mục Đã lưu (/saved?tab=watchlist) để ReSkin báo ngay khi có người đăng nhé!',
      source: 'domain',
      suggestedProducts: [],
    };
  }

  const lines = top.map(
    ({ product, compatibility }, i) =>
      `${i + 1}. **${product.brand} ${product.title}** — **${formatVnd(product.price)}** · Skin Match **${compatibility.score}/100**\n   _${compatibility.whyThisFitsYou}_`
  );

  return {
    reply: `✨ Dựa trên hồ sơ **${params.skinSummary}** của ${params.userName}, đây là top sản phẩm hợp da nhất đang mở bán tại ĐH FTU:\n\n${lines.join('\n\n')}`,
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

  const [viewer, cabinet, { products }, vouchers] = await Promise.all([
    getViewer(),
    getCabinetData(),
    getMarketplaceProducts(),
    fetchActiveVouchers(),
  ]);

  const scoredProducts = scoreProductsForUser(products, cabinet.skinId, cabinet.blacklist);
  const skinSummary = cabinet.skinId
    ? `${SKIN_TYPE_LABEL[cabinet.skinId.skin_type]} · Undertone ${cabinet.skinId.undertone}`
    : 'Chưa thiết lập Digital Skin ID';

  const fallback = buildDeterministicReply({
    question: parsed.data.message,
    userName: viewer.user.shortName,
    skinSummary,
    scoredProducts,
    blacklist: cabinet.blacklist,
    cabinetItems: cabinet.items,
    vouchers,
  });

  if (!hasGeminiApiKeys()) {
    return NextResponse.json(fallback);
  }

  // Gọi Gemini qua Round-Robin Rotator (ưu tiên gemini-4-hydrogen, dự phòng gemini-3.5-flash-lite)
  try {
    const topCatalogContext = [...scoredProducts]
      .sort((a, b) => b.compatibility.score - a.compatibility.score)
      .slice(0, 12)
      .map(
        ({ product, compatibility }) =>
          `- [${product.category_slug}] ${product.brand} ${product.title} | Giá ${formatVnd(product.price)} | ${product.volume_tier} | ${product.meetup_area} | Tích Xanh: ${product.is_verified ? 'Có' : 'Chưa'} | Skin Match: ${compatibility.score}/100 (${compatibility.whyThisFitsYou})`
      )
      .join('\n');

    const knowledgeBase = loadReskinKnowledgeBase();

    const systemPrompt = [
      'Bạn là Trợ lý ReSkin AI — chuyên gia Skin-Tech & Giao dịch bảo chứng Escrow tại ĐH FTU.',
      'Trả lời ngắn gọn (tối đa 180 từ), tự nhiên bằng tiếng Việt, dùng gạch đầu dòng rõ ràng, chỉ dựa trên bộ kiến thức nền tảng và dữ liệu thật của người dùng dưới đây.',
      '',
      '=== KIẾN THỨC NỀN TẢNG RESKIN ===',
      knowledgeBase,
      '',
      '=== NGỮ CẢNH NGƯỜI DÙNG & SÀN HIỆN TẠI ===',
      `Người dùng: ${viewer.user.shortName} (${skinSummary}).`,
      `Personal Blacklist: ${cabinet.blacklist.map((b) => `${b.inci_name} (${b.suspect_score}%)`).join(', ') || 'Trống'}.`,
      `Tủ đồ đang dùng: ${cabinet.items.filter((i) => i.reaction_status === 'safe').map((i) => `${i.product_name} (${i.usage_slot})`).join(', ') || 'Trống'}.`,
      `Sản phẩm đang mở bán (${scoredProducts.length} món, top 12 hợp da nhất):\n${topCatalogContext}`,
      `Voucher đang hoạt động: ${vouchers.map((v) => `${v.code} (${v.description})`).join('; ')}.`,
    ].join('\n');

    const rotated = await callGeminiGenerateContent({
      timeoutMs: 14_000,
      body: {
        system_instruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: parsed.data.message }] }],
        generationConfig: { temperature: 0.3, maxOutputTokens: 450 },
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
