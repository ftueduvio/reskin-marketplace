import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import type { BarcodeLookupResponse } from '@/types/skin-tech';

export const dynamic = 'force-dynamic';

const MISSING_INCI_MESSAGE =
  'Mã vạch chưa có đầy đủ bảng thành phần trên kho dữ liệu quốc tế. Vui lòng chụp mặt sau bao bì để quét nguyên văn chữ INCI.';

const obfProductSchema = z.object({
  product_name: z.string().nullish(),
  product_name_vi: z.string().nullish(),
  product_name_en: z.string().nullish(),
  brands: z.string().nullish(),
  image_url: z.string().nullish(),
  image_front_url: z.string().nullish(),
  ingredients_text: z.string().nullish(),
  ingredients_text_en: z.string().nullish(),
  ingredients_text_fr: z.string().nullish(),
});

const obfEnvelopeSchema = z.object({
  status: z.number().optional(),
  product: obfProductSchema.optional(),
});

/**
 * Tách chuỗi bảng thành phần INCI thật từ Open Beauty Facts thành mảng sạch,
 * giữ nguyên ngoặc đơn đi kèm tên chất (ví dụ: `Aqua (Water)`, `CI 77491 (Iron Oxides)`).
 */
function parseIngredientsText(raw: string): string[] {
  const cleaned = raw
    .replace(/^\s*(ingredients|thành phần|inci)\s*[:：\-]?\s*/i, '')
    .replace(/\r?\n/g, ', ')
    .trim();

  if (!cleaned) return [];

  const tokens: string[] = [];
  let buf = '';
  let depth = 0;

  for (let i = 0; i < cleaned.length; i += 1) {
    const ch = cleaned[i];
    if (ch === '(' || ch === '[') {
      depth += 1;
      buf += ch;
    } else if (ch === ')' || ch === ']') {
      depth = Math.max(0, depth - 1);
      buf += ch;
    } else if ((ch === ',' || ch === ';' || ch === '•') && depth === 0) {
      if (buf.trim()) tokens.push(buf.trim());
      buf = '';
    } else {
      buf += ch;
    }
  }
  if (buf.trim()) tokens.push(buf.trim());

  const seen = new Set<string>();
  const out: string[] = [];
  for (const rawItem of tokens) {
    const item = rawItem
      .replace(/^[*•\-–\s]+/, '')
      .replace(/[.*•\s]+$/, '')
      .replace(/\s{2,}/g, ' ')
      .trim();
    if (!item || item.length > 150) continue;
    const key = item.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(item);
    }
    if (out.length >= 80) break;
  }

  return out;
}

function isHttpUrl(value: string): boolean {
  if (!/^https?:\/\//i.test(value)) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

async function lookupCode(rawCode: string): Promise<NextResponse<BarcodeLookupResponse | { error: string }>> {
  const code = rawCode.trim();
  if (!code) {
    return NextResponse.json({ error: 'Thiếu tham số mã vạch hoặc nội dung mã QR.' }, { status: 400 });
  }

  // Nhánh 1 — Mã QR chứa đường link (http:// hoặc https://)
  if (isHttpUrl(code)) {
    return NextResponse.json<BarcodeLookupResponse>({
      found: true,
      type: 'qr_url',
      url: code,
      message: 'Đã nhận diện liên kết xác thực từ mã QR của hãng.',
    });
  }

  // Nhánh 2 — Mã vạch số / tuyến tính (EAN-13, EAN-8, UPC-A, CODE-128)
  // Tra cứu trực tiếp dữ liệu thật từ Open Beauty Facts — TUYỆT ĐỐI KHÔNG dùng AI bịa INCI.
  const endpoint = `https://world.openbeautyfacts.org/api/v2/product/${encodeURIComponent(code)}.json`;

  try {
    const res = await fetch(endpoint, {
      method: 'GET',
      headers: {
        'User-Agent': 'ReSkinMarketplace/1.0',
        Accept: 'application/json',
      },
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000),
    });

    if (!res.ok) {
      return NextResponse.json<BarcodeLookupResponse>({
        found: false,
        type: 'missing_inci',
        code,
        partialName: null,
        message: MISSING_INCI_MESSAGE,
      });
    }

    const rawJson: unknown = await res.json();
    const parsed = obfEnvelopeSchema.safeParse(rawJson);

    if (!parsed.success || parsed.data.status !== 1 || !parsed.data.product) {
      return NextResponse.json<BarcodeLookupResponse>({
        found: false,
        type: 'missing_inci',
        code,
        partialName: null,
        message: MISSING_INCI_MESSAGE,
      });
    }

    const p = parsed.data.product;
    const productName =
      p.product_name?.trim() ||
      p.product_name_vi?.trim() ||
      p.product_name_en?.trim() ||
      '';
    const brand = p.brands?.trim() || '';
    const imageUrl = p.image_url?.trim() || p.image_front_url?.trim() || null;
    const ingredientsText =
      p.ingredients_text?.trim() ||
      p.ingredients_text_en?.trim() ||
      p.ingredients_text_fr?.trim() ||
      '';
    const inciIngredients = parseIngredientsText(ingredientsText);

    if (productName.length > 0 && inciIngredients.length > 0) {
      return NextResponse.json<BarcodeLookupResponse>({
        found: true,
        type: 'barcode_product',
        source: 'Open Beauty Facts',
        code,
        product: {
          product_name: productName,
          brand,
          image_url: imageUrl,
          ingredients_text: ingredientsText,
          inci_ingredients: inciIngredients,
        },
      });
    }

    return NextResponse.json<BarcodeLookupResponse>({
      found: false,
      type: 'missing_inci',
      code,
      partialName: productName || null,
      partialBrand: brand || null,
      imageUrl,
      message: MISSING_INCI_MESSAGE,
    });
  } catch {
    return NextResponse.json<BarcodeLookupResponse>({
      found: false,
      type: 'missing_inci',
      code,
      partialName: null,
      message: MISSING_INCI_MESSAGE,
    });
  }
}

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get('code') ?? '';
  return lookupCode(code);
}

export async function POST(request: NextRequest) {
  let code = '';
  try {
    const body: unknown = await request.json();
    if (body && typeof body === 'object' && 'code' in body && typeof body.code === 'string') {
      code = body.code;
    }
  } catch {
    return NextResponse.json({ error: 'Nội dung yêu cầu không hợp lệ.' }, { status: 400 });
  }
  return lookupCode(code);
}

