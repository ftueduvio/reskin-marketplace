'use server';

import { cookies } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database, DigitalSkinId, UserCabinetItemRow } from '@/types/database';
import type {
  ActionResult,
  BatchAuditResult,
  CabinetItemInput,
  DigitalSkinIdInput,
  SavedDigitalSkinId,
  ScanCosmeticInput,
  ScannedPackaging,
} from '@/types/skin-tech';
import { createAdminClient } from '@/lib/supabase/server';
import { getActiveDemoUser, isSupabaseConfigured } from '@/lib/demo-session';
import { getCabinetData } from '@/lib/data/cabinet';
import { offlineSkinCookieName } from '@/lib/data/offline-fixtures';
import { findSamplePackage } from '@/lib/sample-packaging';
import { callGeminiGenerateContent, hasGeminiApiKeys } from '@/lib/gemini-rotator';
import { getSupabaseErrorMessage } from '@/lib/utils';
import { computeCrossEliminationBreakdown } from '@/lib/domain/allergen';

// -------------------------------------------------------------------------------------
// Schema zod (thông báo lỗi tiếng Việt)
// -------------------------------------------------------------------------------------
const skinTypeSchema = z.enum(['oily', 'dry', 'combination', 'sensitive', 'normal'], {
  error: 'Vui lòng chọn loại da hợp lệ.',
});
const undertoneSchema = z.enum(['Cool', 'Warm', 'Neutral'], {
  error: 'Vui lòng chọn undertone hợp lệ.',
});
const tagList = (max: number, itemMax: number) =>
  z.array(z.string().trim().min(1).max(itemMax, 'Tên thành phần quá dài.')).max(max, 'Danh sách quá dài.');

const digitalSkinSchema = z.object({
  skin_type: skinTypeSchema,
  undertone: undertoneSchema,
  irritation_history: tagList(12, 60),
  active_ingredients: tagList(12, 60),
  skin_concerns: tagList(12, 40),
});

const todayIso = () => new Date().toISOString().slice(0, 10);

const cabinetItemSchema = z.object({
  product_name: z.string().trim().min(1, 'Vui lòng nhập tên sản phẩm.').max(200, 'Tên sản phẩm tối đa 200 ký tự.'),
  brand: z.string().trim().max(100, 'Tên thương hiệu tối đa 100 ký tự.').default(''),
  inci_ingredients: tagList(80, 150),
  reaction_status: z.enum(['safe', 'irritated'], { error: 'Vui lòng gắn nhãn Hợp da hoặc Kích ứng.' }),
  usage_slot: z.enum(['AM', 'PM', 'BOTH'], { error: 'Buổi sử dụng không hợp lệ.' }),
  opened_at: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày mở nắp không hợp lệ.')
    .refine((d) => d <= todayIso(), 'Ngày mở nắp không thể ở tương lai.')
    .nullable(),
  pao_months: z.number().int('PAO phải là số nguyên.').min(1, 'PAO tối thiểu 1 tháng.').max(60, 'PAO tối đa 60 tháng.'),
});

const scanInputSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('sample'), sampleId: z.string().min(1) }),
  z.object({
    kind: z.literal('image'),
    mimeType: z.enum(['image/webp', 'image/jpeg', 'image/png']),
    base64: z.string().min(100, 'Ảnh không hợp lệ.').max(2_200_000, 'Ảnh quá lớn, vui lòng chọn ảnh nhỏ hơn.'),
  }),
]);

const blacklistInputSchema = z.object({
  inci_name: z.string().trim().min(1, 'Vui lòng nhập tên thành phần.').max(150, 'Tên thành phần tối đa 150 ký tự.'),
  reason_note: z.string().trim().max(500, 'Ghi chú tối đa 500 ký tự.').optional(),
  suspect_score: z.number().int().min(0).max(100).optional(),
});

const OFFLINE_WRITE_ERROR =
  'Đang ở chế độ ngoại tuyến (chưa kết nối Supabase) nên chưa thể lưu thay đổi. Hãy cấu hình .env.local và chạy migration + seed.';

// -------------------------------------------------------------------------------------
// Tiện ích nội bộ
// -------------------------------------------------------------------------------------
function firstIssue(error: z.ZodError): string {
  return error.issues[0]?.message ?? 'Dữ liệu không hợp lệ.';
}

interface WriteContext {
  readonly userId: string;
  readonly admin: SupabaseClient<Database> | null;
}

async function getWriteContext(): Promise<WriteContext> {
  const user = await getActiveDemoUser();
  if (!isSupabaseConfigured()) return { userId: user.id, admin: null };
  try {
    return { userId: user.id, admin: createAdminClient() };
  } catch {
    return { userId: user.id, admin: null };
  }
}

function revalidateSkinPages(): void {
  revalidatePath('/', 'layout');
  revalidatePath('/cabinet');
  revalidatePath('/cabinet/audit');
  revalidatePath('/skin-quiz');
}

function itemKey(name: string, brand: string): string {
  return `${name.trim().toLowerCase()}|${brand.trim().toLowerCase()}`;
}

function dedupeTags(values: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of values) {
    const value = raw.trim();
    const key = value.toLowerCase();
    if (value && !seen.has(key)) {
      seen.add(key);
      out.push(value);
    }
  }
  return out;
}

// -------------------------------------------------------------------------------------
// 1. Digital Skin ID
// -------------------------------------------------------------------------------------
export async function saveDigitalSkinIdAction(
  input: DigitalSkinIdInput
): Promise<ActionResult<SavedDigitalSkinId>> {
  const parsed = digitalSkinSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };

  const skinId: DigitalSkinId = {
    skin_type: parsed.data.skin_type,
    undertone: parsed.data.undertone,
    irritation_history: dedupeTags(parsed.data.irritation_history),
    active_ingredients: dedupeTags(parsed.data.active_ingredients),
    skin_concerns: dedupeTags(parsed.data.skin_concerns),
    completed_at: new Date().toISOString(),
  };

  const { userId, admin } = await getWriteContext();

  if (!admin) {
    // Chế độ ngoại tuyến: lưu Digital Skin ID vào cookie để trải nghiệm quiz → tủ đồ vẫn liền mạch
    const store = await cookies();
    store.set(offlineSkinCookieName(userId), encodeURIComponent(JSON.stringify(skinId)), {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 7,
    });
    revalidateSkinPages();
    return {
      ok: true,
      data: { skinId, persisted: false },
      message: 'Đã tạo Digital Skin ID (chế độ ngoại tuyến — lưu tạm trên trình duyệt).',
    };
  }

  const { error } = await admin.from('profiles').update({ digital_skin_id: skinId }).eq('id', userId);
  if (error) {
    return { ok: false, error: getSupabaseErrorMessage(error, 'Không thể lưu Digital Skin ID. Vui lòng thử lại.') };
  }

  revalidateSkinPages();
  return { ok: true, data: { skinId, persisted: true }, message: 'Đã lưu Digital Skin ID vào hồ sơ của bạn.' };
}

// -------------------------------------------------------------------------------------
// 2. Quét vỏ hộp (Vision OCR) — khóa chặt chống bịa, luôn đổ ra form để người dùng xác nhận
// -------------------------------------------------------------------------------------
const visionResultSchema = z.object({
  brand: z.string().trim().max(100).default(''),
  product_name: z.string().trim().max(200).default(''),
  inci_ingredients: z.array(z.string().trim().min(1).max(150)).max(80).default([]),
  pao_months: z.number().int().min(1).max(60).nullish(),
  readable: z.boolean().default(true),
  warning: z.string().trim().max(400).default(''),
});

const geminiEnvelopeSchema = z.object({
  candidates: z
    .array(
      z.object({
        content: z.object({ parts: z.array(z.object({ text: z.string().optional() })) }),
      })
    )
    .min(1),
});

const VISION_SYSTEM_INSTRUCTION = [
  'Bạn là hệ thống OCR trích xuất văn bản nguyên văn (verbatim) từ ảnh bao bì mỹ phẩm cho sàn ReSkin.',
  'QUY TẮC TUYỆT ĐỐI CHỐNG SUY DIỄN:',
  '1. CHỈ trích xuất nguyên văn các thành phần INCI thực sự nhìn thấy rõ ràng từng chữ trên ảnh bao bì.',
  '2. TUYỆT ĐỐI KHÔNG suy đoán, tự bổ sung hoặc lấy công thức INCI từ trí nhớ dựa trên tên sản phẩm, thương hiệu hay bao bì mặt trước.',
  '3. Nếu ảnh bị mờ, rung, lóa đèn, khuất chữ hoặc chỉ chụp mặt trước không có bảng thành phần (Ingredients / Thành phần / INCI): BẮT BUỘC trả về inci_ingredients = [], readable = false, và ghi rõ warning bằng tiếng Việt yêu cầu người dùng chụp rõ mặt sau có in bảng thành phần.',
  '4. Chỉ trả về JSON đúng cấu trúc yêu cầu, không thêm giải thích ngoài JSON.',
].join('\n');

const VISION_PROMPT = [
  'Hãy đọc nguyên văn văn bản nhìn thấy rõ trên ảnh bao bì mỹ phẩm và trích xuất JSON:',
  '- brand: thương hiệu nhìn thấy trên bao bì (để chuỗi rỗng "" nếu không đọc rõ)',
  '- product_name: tên sản phẩm nhìn thấy trên bao bì (để chuỗi rỗng "" nếu không đọc rõ)',
  '- inci_ingredients: mảng các thành phần INCI đọc được NGUYÊN VĂN theo đúng thứ tự in trên ảnh. Nếu không nhìn rõ bảng thành phần hoặc ảnh chỉ chụp mặt trước -> BẮT BUỘC trả mảng rỗng [].',
  '- pao_months: số tháng PAO trên biểu tượng hũ mở nắp (ví dụ 12M -> 12). Nếu không thấy -> trả 12.',
  '- readable: true nếu đọc rõ bảng thành phần INCI trên ảnh; false nếu ảnh mờ, lóa, khuất chữ hoặc không chụp mặt bảng thành phần.',
  '- warning: nếu readable = false hoặc inci_ingredients rỗng, ghi cảnh báo tiếng Việt ngắn gọn yêu cầu chụp rõ mặt sau bao bì có bảng thành phần; nếu đọc rõ thì để "".',
].join('\n');

async function callGeminiVision(mimeType: string, base64: string): Promise<ScannedPackaging> {
  if (!hasGeminiApiKeys()) {
    throw new Error(
      'Chưa cấu hình GEMINI_API_KEYS hoặc GEMINI_API_KEY nên chưa quét được ảnh thật. Hãy dùng "Quét mã vạch / QR bằng Camera", "Quét mẫu có sẵn" hoặc nhập tay.'
    );
  }

  const rotated = await callGeminiGenerateContent({
    timeoutMs: 30_000,
    body: {
      systemInstruction: {
        parts: [{ text: VISION_SYSTEM_INSTRUCTION }],
      },
      contents: [
        {
          parts: [
            { text: VISION_PROMPT },
            { inline_data: { mime_type: mimeType, data: base64 } },
          ],
        },
      ],
      generationConfig: {
        temperature: 0,
        responseMimeType: 'application/json',
        responseSchema: {
          type: 'OBJECT',
          properties: {
            brand: { type: 'STRING' },
            product_name: { type: 'STRING' },
            inci_ingredients: { type: 'ARRAY', items: { type: 'STRING' } },
            pao_months: { type: 'INTEGER' },
            readable: { type: 'BOOLEAN' },
            warning: { type: 'STRING' },
          },
          required: ['brand', 'product_name', 'inci_ingredients', 'pao_months', 'readable', 'warning'],
        },
      },
    },
  });

  if (!rotated.ok) {
    throw new Error(
      rotated.status
        ? `Dịch vụ nhận diện ảnh trả lỗi (${rotated.status}). Vui lòng thử lại hoặc nhập tay.`
        : `${rotated.error} Vui lòng thử lại hoặc nhập tay.`
    );
  }

  const envelope = geminiEnvelopeSchema.safeParse(rotated.data);
  const text = envelope.success
    ? envelope.data.candidates[0]?.content.parts.map((p) => p.text ?? '').join('')
    : undefined;
  if (!text) throw new Error('Không đọc được phản hồi từ dịch vụ nhận diện ảnh. Vui lòng nhập tay.');

  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error('Kết quả nhận diện không hợp lệ. Vui lòng nhập tay.');
  }
  const result = visionResultSchema.safeParse(json);
  if (!result.success) throw new Error('Kết quả nhận diện không hợp lệ. Vui lòng nhập tay.');

  const cleanedInci = result.data.readable ? dedupeTags(result.data.inci_ingredients) : [];
  const warningText =
    cleanedInci.length === 0
      ? result.data.warning ||
        'Không nhìn rõ bảng thành phần INCI trên ảnh (ảnh bị mờ, khuất chữ hoặc chưa chụp mặt sau). Hệ thống không tự suy đoán — vui lòng chụp rõ mặt sau bao bì.'
      : undefined;

  return {
    brand: result.data.brand,
    product_name: result.data.product_name,
    inci_ingredients: cleanedInci,
    pao_months: result.data.pao_months ?? 12,
    source: 'vision',
    readable: cleanedInci.length > 0,
    warning: warningText,
  };
}

export async function scanCosmeticPackagingAction(
  input: ScanCosmeticInput
): Promise<ActionResult<ScannedPackaging>> {
  const parsed = scanInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };

  if (parsed.data.kind === 'sample') {
    const sample = findSamplePackage(parsed.data.sampleId);
    if (!sample) return { ok: false, error: 'Không tìm thấy mẫu vỏ hộp đã chọn.' };
    return {
      ok: true,
      data: {
        brand: sample.brand,
        product_name: sample.product_name,
        inci_ingredients: sample.inci_ingredients,
        pao_months: sample.pao_months,
        source: 'sample',
        readable: true,
      },
      message: 'Đã đọc mẫu vỏ hộp có sẵn.',
    };
  }

  try {
    const data = await callGeminiVision(parsed.data.mimeType, parsed.data.base64);
    return {
      ok: true,
      data,
      message:
        data.inci_ingredients.length > 0
          ? 'Đã trích xuất nguyên văn bảng thành phần INCI. Hãy đối chiếu lại với bao bì trước khi lưu.'
          : (data.warning ??
              'Không nhìn rõ bảng thành phần INCI trên ảnh. Vui lòng chụp rõ mặt sau bao bì hoặc nhập tay.'),
    };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Không quét được ảnh. Vui lòng nhập tay.',
    };
  }
}

// -------------------------------------------------------------------------------------
// 3. Batch Audit: lưu tủ đồ + Cross-Elimination → cập nhật Personal Blacklist
// -------------------------------------------------------------------------------------
const batchAuditSchema = z.object({
  items: z.array(cabinetItemSchema).min(1, 'Hãy thêm ít nhất 1 sản phẩm.').max(20, 'Mỗi lần kiểm toán tối đa 20 sản phẩm.'),
});

export async function submitBatchAuditAction(input: {
  items: CabinetItemInput[];
}): Promise<ActionResult<BatchAuditResult>> {
  const parsed = batchAuditSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };

  const missingInci = parsed.data.items.find((item) => item.inci_ingredients.length === 0);
  if (missingInci) {
    return { ok: false, error: `"${missingInci.product_name}" chưa có thành phần INCI — hãy bổ sung để lọc chất dị ứng chính xác.` };
  }

  const { userId, admin } = await getWriteContext();
  const existing = await getCabinetData();
  const existingByKey = new Map<string, UserCabinetItemRow>(
    existing.items.map((row) => [itemKey(row.product_name, row.brand), row])
  );

  // Hợp nhất tủ đồ hiện có + sản phẩm mới (sản phẩm trùng tên/hãng được cập nhật)
  const merged = new Map<string, { product_name: string; inci_ingredients: string[]; reaction_status: 'safe' | 'irritated' }>();
  for (const row of existing.items) {
    merged.set(itemKey(row.product_name, row.brand), {
      product_name: row.product_name,
      inci_ingredients: row.inci_ingredients,
      reaction_status: row.reaction_status,
    });
  }

  let savedCount = 0;
  let updatedCount = 0;
  const inserts: Database['public']['Tables']['user_cabinet_items']['Insert'][] = [];
  const updates: { id: string; item: CabinetItemInput }[] = [];

  for (const item of parsed.data.items) {
    const key = itemKey(item.product_name, item.brand);
    merged.set(key, {
      product_name: item.product_name,
      inci_ingredients: item.inci_ingredients,
      reaction_status: item.reaction_status,
    });
    const found = existingByKey.get(key);
    if (found) {
      updates.push({ id: found.id, item });
      updatedCount += 1;
    } else {
      inserts.push({
        user_id: userId,
        product_name: item.product_name,
        brand: item.brand,
        inci_ingredients: item.inci_ingredients,
        reaction_status: item.reaction_status,
        usage_slot: item.usage_slot,
        opened_at: item.opened_at,
        pao_months: item.pao_months,
      });
      savedCount += 1;
    }
  }

  const breakdown = computeCrossEliminationBreakdown(Array.from(merged.values()));
  const resultData: BatchAuditResult = {
    savedCount,
    updatedCount,
    persisted: false,
    breakdown: {
      safeSet: breakdown.safeSet,
      suspectSet: breakdown.suspectSet,
      eliminated: breakdown.eliminated,
      remaining: breakdown.remaining,
    },
    suspects: breakdown.candidates,
  };

  if (!admin || existing.mode === 'offline') {
    return {
      ok: true,
      data: resultData,
      message: 'Đã tính loại trừ chéo (chế độ ngoại tuyến — kết quả chưa được lưu vào cơ sở dữ liệu).',
    };
  }

  try {
    if (inserts.length > 0) {
      const { error } = await admin.from('user_cabinet_items').insert(inserts);
      if (error) throw error;
    }
    for (const { id, item } of updates) {
      const { error } = await admin
        .from('user_cabinet_items')
        .update({
          inci_ingredients: item.inci_ingredients,
          reaction_status: item.reaction_status,
          usage_slot: item.usage_slot,
          opened_at: item.opened_at,
          pao_months: item.pao_months,
        })
        .eq('id', id)
        .eq('user_id', userId);
      if (error) throw error;
    }

    if (breakdown.candidates.length > 0) {
      const { error } = await admin.from('user_allergen_blacklist').upsert(
        breakdown.candidates.map((candidate) => ({
          user_id: userId,
          inci_name: candidate.inci_name.slice(0, 150),
          suspect_score: candidate.suspect_score,
          reason_note: candidate.reason_note.slice(0, 480),
        })),
        { onConflict: 'user_id,inci_name' }
      );
      if (error) throw error;
    }
  } catch (error) {
    return { ok: false, error: getSupabaseErrorMessage(error, 'Không thể lưu kết quả kiểm toán. Vui lòng thử lại.') };
  }

  revalidateSkinPages();
  return {
    ok: true,
    data: { ...resultData, persisted: true },
    message:
      breakdown.candidates.length > 0
        ? `Đã lưu tủ đồ và khóa ${breakdown.candidates.length} thành phần nghi ngờ vào Personal Blacklist.`
        : 'Đã lưu tủ đồ. Chưa có thành phần nào đủ cơ sở để đưa vào Blacklist.',
  };
}

// -------------------------------------------------------------------------------------
// 4. Tủ đồ: thêm thủ công / xóa
// -------------------------------------------------------------------------------------
export async function addManualCabinetItemAction(
  input: CabinetItemInput
): Promise<ActionResult<{ id: string }>> {
  const parsed = cabinetItemSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };

  const { userId, admin } = await getWriteContext();
  if (!admin) return { ok: false, error: OFFLINE_WRITE_ERROR };

  const { data, error } = await admin
    .from('user_cabinet_items')
    .insert({
      user_id: userId,
      product_name: parsed.data.product_name,
      brand: parsed.data.brand,
      inci_ingredients: dedupeTags(parsed.data.inci_ingredients),
      reaction_status: parsed.data.reaction_status,
      usage_slot: parsed.data.usage_slot,
      opened_at: parsed.data.opened_at,
      pao_months: parsed.data.pao_months,
    })
    .select('id')
    .single();

  if (error || !data) {
    return { ok: false, error: getSupabaseErrorMessage(error, 'Không thể thêm sản phẩm vào tủ đồ.') };
  }
  revalidateSkinPages();
  return { ok: true, data: { id: data.id }, message: 'Đã thêm sản phẩm vào tủ đồ.' };
}

export async function removeCabinetItemAction(id: string): Promise<ActionResult<{ id: string }>> {
  const parsed = z.string().uuid('Mã sản phẩm không hợp lệ.').safeParse(id);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };

  const { userId, admin } = await getWriteContext();
  if (!admin) return { ok: false, error: OFFLINE_WRITE_ERROR };

  const { error } = await admin.from('user_cabinet_items').delete().eq('id', parsed.data).eq('user_id', userId);
  if (error) return { ok: false, error: getSupabaseErrorMessage(error, 'Không thể xóa sản phẩm.') };

  revalidateSkinPages();
  return { ok: true, data: { id: parsed.data }, message: 'Đã xóa sản phẩm khỏi tủ đồ.' };
}

// -------------------------------------------------------------------------------------
// 5. Personal Blacklist: thêm thủ công / xóa bớt
// -------------------------------------------------------------------------------------
export async function addBlacklistEntryAction(input: {
  inci_name: string;
  reason_note?: string;
  suspect_score?: number;
}): Promise<ActionResult<{ inci_name: string }>> {
  const parsed = blacklistInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };

  const { userId, admin } = await getWriteContext();
  if (!admin) return { ok: false, error: OFFLINE_WRITE_ERROR };

  const { error } = await admin.from('user_allergen_blacklist').upsert(
    {
      user_id: userId,
      inci_name: parsed.data.inci_name,
      suspect_score: parsed.data.suspect_score ?? 80,
      reason_note: parsed.data.reason_note?.length ? parsed.data.reason_note : 'Bạn tự thêm vào Blacklist.',
    },
    { onConflict: 'user_id,inci_name' }
  );
  if (error) return { ok: false, error: getSupabaseErrorMessage(error, 'Không thể thêm vào Blacklist.') };

  revalidateSkinPages();
  return { ok: true, data: { inci_name: parsed.data.inci_name }, message: `Đã thêm ${parsed.data.inci_name} vào Blacklist.` };
}

export async function removeBlacklistEntryAction(id: string): Promise<ActionResult<{ id: string }>> {
  const parsed = z.string().uuid('Mã thành phần không hợp lệ.').safeParse(id);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };

  const { userId, admin } = await getWriteContext();
  if (!admin) return { ok: false, error: OFFLINE_WRITE_ERROR };

  const { error } = await admin.from('user_allergen_blacklist').delete().eq('id', parsed.data).eq('user_id', userId);
  if (error) return { ok: false, error: getSupabaseErrorMessage(error, 'Không thể xóa khỏi Blacklist.') };

  revalidateSkinPages();
  return { ok: true, data: { id: parsed.data }, message: 'Đã gỡ thành phần khỏi Blacklist.' };
}
