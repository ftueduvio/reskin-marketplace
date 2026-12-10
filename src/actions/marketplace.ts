'use server';

import { cookies } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import type { ProductRow, VolumeTier, WatchlistRow } from '@/types/database';
import type { ActionResult } from '@/types/skin-tech';
import { createAdminClient } from '@/lib/supabase/server';
import { getActiveDemoUser, isSupabaseConfigured } from '@/lib/demo-session';
import { validateListingHygiene } from '@/lib/domain/pao';
import {
  DEFAULT_OFFLINE_SAVED_IDS,
  OFFLINE_PRODUCTS_COOKIE,
  getOfflineWatchlists,
  offlineWatchlistsCookieName,
  savedProductsCookieName,
} from '@/lib/data/offline-marketplace';
import { getWatchlistDemandCount } from '@/lib/data/marketplace';
import { addOfflineCustomProduct } from '@/lib/data/offline-escrow-store';
import { getSupabaseErrorMessage } from '@/lib/utils';

// -------------------------------------------------------------------------------------
// Zod Schemas (Thông báo lỗi tiếng Việt rõ ràng)
// -------------------------------------------------------------------------------------

const createProductSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, 'Tên sản phẩm cần tối thiểu 3 ký tự.')
    .max(160, 'Tên sản phẩm tối đa 160 ký tự.'),
  brand: z
    .string()
    .trim()
    .min(1, 'Vui lòng nhập tên thương hiệu.')
    .max(100, 'Thương hiệu tối đa 100 ký tự.'),
  category_slug: z.enum(['sunscreen', 'serum', 'moisturizer', 'cleanser', 'lipstick', 'cushion'], {
    error: 'Danh mục sản phẩm không hợp lệ.',
  }),
  product_category: z.enum(['skincare_liquid', 'bullet_lipstick', 'liquid_lip_cushion'], {
    error: 'Nhóm hàng kiểm chứng không hợp lệ.',
  }),
  undertone: z.enum(['Cool', 'Warm', 'Neutral', 'None']).default('None'),
  inci_ingredients: z
    .array(z.string().trim().min(1).max(150))
    .min(1, 'Cần ít nhất 1 thành phần mỹ phẩm để chấm điểm độ hợp da.')
    .max(80),
  key_highlights: z.array(z.string().trim().min(1).max(80)).max(6).default([]),
  price: z
    .number()
    .int('Giá bán phải là số nguyên (VNĐ).')
    .min(10_000, 'Giá pass tối thiểu 10.000đ.')
    .max(50_000_000, 'Giá pass tối đa 50.000.000đ.'),
  original_price: z.number().int().positive().nullable().optional(),
  total_capacity_ml: z.number().positive('Tổng dung tích phải lớn hơn 0.'),
  remaining_capacity_ml: z.number().min(0, 'Dung tích còn lại không hợp lệ.'),
  volume_tier: z.enum(['unopened_100', '90-95%', '60-80%', '30-50%']),
  is_opened: z.boolean(),
  opened_at: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày mở nắp không đúng định dạng YYYY-MM-DD.')
    .nullable(),
  expiry_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Hạn sử dụng không đúng định dạng YYYY-MM-DD.'),
  pao_months: z.number().int().min(1).max(60),
  pass_reason: z
    .string()
    .trim()
    .min(5, 'Hãy chia sẻ ngắn gọn lý do pass (tối thiểu 5 ký tự).')
    .max(500),
  meetup_area: z.string().trim().min(2).max(80).default('ĐH FTU'),
  cover_photo_url: z.string().trim().nullable().optional(),
  verification_photo_url: z.string().trim().nullable().optional(),
  invoice_url: z.string().trim().nullable().optional(),
  batch_code_url: z.string().trim().nullable().optional(),
  batch_code_text: z.string().trim().max(64).nullable().optional(),
  retailer_source: z.string().trim().max(80).nullable().optional(),
});

export type CreateProductListingInput = z.infer<typeof createProductSchema>;

const createWatchlistSchema = z.object({
  keyword: z
    .string()
    .trim()
    .min(2, 'Từ khóa săn hàng cần ít nhất 2 ký tự.')
    .max(120, 'Từ khóa tối đa 120 ký tự.'),
  brand: z.string().trim().max(100).nullable().optional(),
  max_price: z
    .number()
    .int()
    .min(20_000, 'Ngân sách tối đa từ 20.000đ trở lên.')
    .max(20_000_000)
    .nullable()
    .optional(),
  min_volume_tier: z
    .enum(['unopened_100', '90-95%', '60-80%', '30-50%'])
    .nullable()
    .optional(),
});

export type CreateWatchlistInput = z.infer<typeof createWatchlistSchema>;

function firstIssue(error: z.ZodError): string {
  return error.issues[0]?.message ?? 'Dữ liệu không hợp lệ.';
}

async function readCookieJson<T>(name: string): Promise<T | null> {
  const store = await cookies();
  const raw = store.get(name)?.value;
  if (!raw) return null;
  try {
    return JSON.parse(decodeURIComponent(raw)) as T;
  } catch {
    return null;
  }
}

async function writeCookieJson(name: string, value: unknown): Promise<void> {
  const store = await cookies();
  store.set(name, encodeURIComponent(JSON.stringify(value)), {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 14,
  });
}

// -------------------------------------------------------------------------------------
// 1. Đăng bán sản phẩm mới (kiểm duyệt vệ sinh PAO + Tích Xanh 3 điểm)
// -------------------------------------------------------------------------------------
export async function createProductListingAction(
  input: CreateProductListingInput
): Promise<ActionResult<{ id: string; is_verified: boolean; persisted: boolean }>> {
  const parsed = createProductSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: firstIssue(parsed.error) };
  }

  const d = parsed.data;

  // Chuẩn hóa mapping category -> product_category & undertone khớp ràng buộc SQL
  const normalizedUndertone = d.product_category === 'skincare_liquid' ? 'None' : d.undertone;

  // Cổng kiểm duyệt vệ sinh & PAO (Phân hệ 2.2 & 6)
  const hygiene = validateListingHygiene({
    product_category: d.product_category,
    volume_tier: d.volume_tier,
    is_opened: d.is_opened,
    opened_at: d.opened_at,
    expiry_date: d.expiry_date,
    pao_months: d.pao_months,
    total_capacity_ml: d.total_capacity_ml,
    remaining_capacity_ml: d.remaining_capacity_ml,
  });

  if (!hygiene.valid) {
    return { ok: false, error: hygiene.errors[0] ?? 'Sản phẩm không đạt chuẩn vệ sinh hoặc hạn sử dụng.' };
  }

  if (!d.verification_photo_url) {
    return {
      ok: false,
      error: 'Bắt buộc cung cấp ảnh kiểm chứng dung tích thực tế (soi đèn flash / đo son / đầu cọ).',
    };
  }

  // Tích Xanh 3 điểm: ảnh kiểm chứng dung tích + ảnh hóa đơn Mall + ảnh Batch Code
  const hasInvoice = Boolean(d.invoice_url && d.invoice_url.length > 0);
  const hasBatch = Boolean(d.batch_code_url && d.batch_code_url.length > 0);
  const isVerified = Boolean(d.verification_photo_url && hasInvoice && hasBatch);

  const user = await getActiveDemoUser();

  if (isSupabaseConfigured()) {
    try {
      const admin = createAdminClient();
      const { data, error } = await admin
        .from('products')
        .insert({
          seller_id: user.id,
          title: d.title,
          brand: d.brand,
          category_slug: d.category_slug,
          product_category: d.product_category,
          undertone: normalizedUndertone,
          inci_ingredients: d.inci_ingredients,
          key_highlights: d.key_highlights,
          price: d.price,
          original_price: d.original_price ?? null,
          total_capacity_ml: d.total_capacity_ml,
          remaining_capacity_ml: d.remaining_capacity_ml,
          volume_tier: d.volume_tier,
          is_opened: d.is_opened,
          opened_at: d.is_opened ? d.opened_at : null,
          expiry_date: d.expiry_date,
          pao_months: d.pao_months,
          pass_reason: d.pass_reason,
          meetup_area: d.meetup_area,
          cover_photo_url: d.cover_photo_url ?? null,
          verification_photo_url: d.verification_photo_url,
          invoice_url: hasInvoice ? d.invoice_url ?? null : null,
          batch_code_url: hasBatch ? d.batch_code_url ?? null : null,
          batch_code_text: d.batch_code_text ?? null,
          retailer_source: d.retailer_source ?? null,
        })
        .select('id, is_verified')
        .single();

      if (error || !data) {
        return {
          ok: false,
          error: getSupabaseErrorMessage(error, 'Không thể đăng bài sản phẩm. Vui lòng thử lại.'),
        };
      }

      revalidatePath('/');
      revalidatePath('/', 'layout');
      revalidatePath('/sell');
      revalidatePath('/compare');
      return {
        ok: true,
        data: { id: data.id, is_verified: data.is_verified, persisted: true },
        message: data.is_verified
          ? 'Đăng bán thành công với 3 mức an toàn! Hệ thống đã tự động báo cho người đang săn sản phẩm này.'
          : 'Đăng bán thành công! Bổ sung hóa đơn chính hãng và mã lô để nhận 3 mức an toàn.',
      };
    } catch (error) {
      return {
        ok: false,
        error: getSupabaseErrorMessage(error, 'Lỗi kết nối cơ sở dữ liệu khi đăng sản phẩm.'),
      };
    }
  }

  // Chế độ ngoại tuyến: lưu bài đăng mới vào cookie (giữ tối đa 2 bài gọn nhẹ để hiển thị ngay trên /)
  const newProduct: ProductRow = {
    id: crypto.randomUUID(),
    seller_id: user.id,
    title: d.title,
    brand: d.brand,
    category_slug: d.category_slug,
    product_category: d.product_category,
    undertone: normalizedUndertone,
    inci_ingredients: d.inci_ingredients.slice(0, 15),
    key_highlights: d.key_highlights.slice(0, 4),
    price: d.price,
    original_price: d.original_price ?? null,
    total_capacity_ml: d.total_capacity_ml,
    remaining_capacity_ml: d.remaining_capacity_ml,
    volume_tier: d.volume_tier,
    is_opened: d.is_opened,
    opened_at: d.is_opened ? d.opened_at : null,
    expiry_date: d.expiry_date,
    pao_months: d.pao_months,
    pass_reason: d.pass_reason.slice(0, 180),
    meetup_area: d.meetup_area,
    cover_photo_url: d.cover_photo_url?.startsWith('http') ? d.cover_photo_url : null,
    verification_photo_url: d.verification_photo_url?.startsWith('http') ? d.verification_photo_url : null,
    invoice_url: hasInvoice ? 'demo/invoice.webp' : null,
    batch_code_url: hasBatch ? 'demo/batch.webp' : null,
    batch_code_text: d.batch_code_text ?? null,
    retailer_source: d.retailer_source ?? null,
    is_verified: isVerified,
    status: 'available',
    created_at: new Date().toISOString(),
  };

  addOfflineCustomProduct(newProduct);
  const existing = (await readCookieJson<ProductRow[]>(OFFLINE_PRODUCTS_COOKIE)) ?? [];
  await writeCookieJson(OFFLINE_PRODUCTS_COOKIE, [newProduct, ...existing].slice(0, 6));

  revalidatePath('/');
  revalidatePath('/', 'layout');
  revalidatePath('/sell');
  revalidatePath('/compare');

  return {
    ok: true,
    data: { id: newProduct.id, is_verified: isVerified, persisted: false },
    message: isVerified
      ? 'Đã đăng bài với 3 mức an toàn (chế độ xem trước ngoại tuyến).'
      : 'Đã đăng bài sản phẩm (chế độ xem trước ngoại tuyến).',
  };
}

// -------------------------------------------------------------------------------------
// 2. Lưu / Bỏ lưu sản phẩm yêu thích (trái tim)
// -------------------------------------------------------------------------------------
export async function toggleSavedProductAction(
  productId: string
): Promise<ActionResult<{ saved: boolean; savedIds: string[] }>> {
  const parsed = z.string().uuid('Mã sản phẩm không hợp lệ.').safeParse(productId);
  if (!parsed.success) {
    return { ok: false, error: firstIssue(parsed.error) };
  }

  const user = await getActiveDemoUser();
  const cookieKey = savedProductsCookieName(user.id);
  const existing = await readCookieJson<string[]>(cookieKey);

  const currentList = Array.isArray(existing)
    ? existing
    : !isSupabaseConfigured() && user.id === '11111111-1111-4111-8111-111111111111'
      ? [...DEFAULT_OFFLINE_SAVED_IDS]
      : [];

  const exists = currentList.includes(parsed.data);
  const nextIds = exists
    ? currentList.filter((id) => id !== parsed.data)
    : [parsed.data, ...currentList].slice(0, 40);

  await writeCookieJson(cookieKey, nextIds);

  revalidatePath('/');
  revalidatePath('/saved');
  revalidatePath(`/products/${parsed.data}`);

  return {
    ok: true,
    data: { saved: !exists, savedIds: nextIds },
    message: exists ? 'Đã bỏ lưu sản phẩm.' : 'Đã lưu vào danh sách yêu thích.',
  };
}

// -------------------------------------------------------------------------------------
// 3. Tạo & Bật/Tắt Watchlist săn hàng tự động
// -------------------------------------------------------------------------------------
export async function createWatchlistAction(
  input: CreateWatchlistInput
): Promise<ActionResult<{ watchlist: WatchlistRow; persisted: boolean }>> {
  const parsed = createWatchlistSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: firstIssue(parsed.error) };
  }

  const user = await getActiveDemoUser();
  const brand = parsed.data.brand?.trim() || null;
  const maxPrice = parsed.data.max_price ?? null;
  const minVolume: VolumeTier | null = parsed.data.min_volume_tier ?? null;

  if (isSupabaseConfigured()) {
    try {
      const admin = createAdminClient();
      const { data, error } = await admin
        .from('watchlists')
        .insert({
          user_id: user.id,
          keyword: parsed.data.keyword,
          brand,
          max_price: maxPrice,
          min_volume_tier: minVolume,
          is_active: true,
        })
        .select('*')
        .single();

      if (error || !data) {
        return { ok: false, error: getSupabaseErrorMessage(error, 'Không thể tạo thông báo săn hàng.') };
      }

      revalidatePath('/saved');
      revalidatePath('/sell');
      return {
        ok: true,
        data: { watchlist: data, persisted: true },
        message: 'Đã bật thông báo săn hàng! ReSkin sẽ báo ngay khi có bài đăng khớp điều kiện.',
      };
    } catch (error) {
      return { ok: false, error: getSupabaseErrorMessage(error, 'Không thể tạo thông báo săn hàng.') };
    }
  }

  const newWatchlist: WatchlistRow = {
    id: crypto.randomUUID(),
    user_id: user.id,
    keyword: parsed.data.keyword,
    brand,
    max_price: maxPrice,
    min_volume_tier: minVolume,
    is_active: true,
    created_at: new Date().toISOString(),
  };

  const cookieKey = offlineWatchlistsCookieName(user.id);
  const current =
    (await readCookieJson<WatchlistRow[]>(cookieKey)) ??
    getOfflineWatchlists().filter((w) => w.user_id === user.id);

  await writeCookieJson(cookieKey, [newWatchlist, ...current].slice(0, 12));
  revalidatePath('/saved');

  return {
    ok: true,
    data: { watchlist: newWatchlist, persisted: false },
    message: 'Đã tạo thông báo săn hàng.',
  };
}

export async function toggleWatchlistAction(
  id: string,
  isActive: boolean
): Promise<ActionResult<{ id: string; is_active: boolean }>> {
  const parsed = z.string().uuid('Mã thông báo săn hàng không hợp lệ.').safeParse(id);
  if (!parsed.success) {
    return { ok: false, error: firstIssue(parsed.error) };
  }

  const user = await getActiveDemoUser();

  if (isSupabaseConfigured()) {
    try {
      const admin = createAdminClient();
      const { error } = await admin
        .from('watchlists')
        .update({ is_active: isActive })
        .eq('id', parsed.data)
        .eq('user_id', user.id);

      if (error) {
        return { ok: false, error: getSupabaseErrorMessage(error, 'Không thể cập nhật thông báo săn hàng.') };
      }

      revalidatePath('/saved');
      return {
        ok: true,
        data: { id: parsed.data, is_active: isActive },
        message: isActive ? 'Đã bật lại thông báo săn hàng.' : 'Đã tạm tắt thông báo săn hàng.',
      };
    } catch (error) {
      return { ok: false, error: getSupabaseErrorMessage(error, 'Không thể cập nhật thông báo săn hàng.') };
    }
  }

  const cookieKey = offlineWatchlistsCookieName(user.id);
  const current =
    (await readCookieJson<WatchlistRow[]>(cookieKey)) ??
    getOfflineWatchlists().filter((w) => w.user_id === user.id);

  const updated = current.map((w) => (w.id === parsed.data ? { ...w, is_active: isActive } : w));
  await writeCookieJson(cookieKey, updated);
  revalidatePath('/saved');

  return {
    ok: true,
    data: { id: parsed.data, is_active: isActive },
    message: isActive ? 'Đã bật lại thông báo săn hàng.' : 'Đã tạm tắt thông báo săn hàng.',
  };
}

export async function deleteWatchlistAction(id: string): Promise<ActionResult<{ id: string }>> {
  const parsed = z.string().uuid('Mã thông báo săn hàng không hợp lệ.').safeParse(id);
  if (!parsed.success) {
    return { ok: false, error: firstIssue(parsed.error) };
  }

  const user = await getActiveDemoUser();

  if (isSupabaseConfigured()) {
    try {
      const admin = createAdminClient();
      const { error } = await admin
        .from('watchlists')
        .delete()
        .eq('id', parsed.data)
        .eq('user_id', user.id);

      if (error) {
        return { ok: false, error: getSupabaseErrorMessage(error, 'Không thể xóa thông báo săn hàng.') };
      }

      revalidatePath('/saved');
      return { ok: true, data: { id: parsed.data }, message: 'Đã xóa thông báo săn hàng.' };
    } catch (error) {
      return { ok: false, error: getSupabaseErrorMessage(error, 'Không thể xóa thông báo săn hàng.') };
    }
  }

  const cookieKey = offlineWatchlistsCookieName(user.id);
  const current =
    (await readCookieJson<WatchlistRow[]>(cookieKey)) ??
    getOfflineWatchlists().filter((w) => w.user_id === user.id);

  await writeCookieJson(
    cookieKey,
    current.filter((w) => w.id !== parsed.data)
  );
  revalidatePath('/saved');

  return { ok: true, data: { id: parsed.data }, message: 'Đã xóa thông báo săn hàng.' };
}

// -------------------------------------------------------------------------------------
// 4. Reverse Wishlist Demand (hiển thị trên form đăng bán)
// -------------------------------------------------------------------------------------
export async function fetchWatchlistDemandAction(input: {
  title: string;
  brand?: string | null;
}): Promise<ActionResult<{ count: number }>> {
  const user = await getActiveDemoUser();
  const count = await getWatchlistDemandCount(input.title, input.brand, user.id);
  return { ok: true, data: { count } };
}

// -------------------------------------------------------------------------------------
// 5. Tải ảnh sản phẩm / chứng từ lên Supabase Storage với contentType & đuôi file động
//    (hỗ trợ cả image/webp lẫn image/jpeg fallback từ iOS Safari/Chrome iPhone)
// -------------------------------------------------------------------------------------
const uploadSellerImageSchema = z.object({
  bucket: z.enum(['product-media', 'verification-docs']),
  slot: z.enum(['cover', 'verification', 'invoice', 'batch']),
  mimeType: z.enum(['image/webp', 'image/jpeg']),
  fileName: z.string().trim().min(1).max(120),
  base64: z.string().min(100, 'Dữ liệu ảnh không hợp lệ.').max(2_400_000, 'Ảnh vượt giới hạn dung lượng.'),
});

export async function uploadSellerImageAction(input: {
  bucket: 'product-media' | 'verification-docs';
  slot: 'cover' | 'verification' | 'invoice' | 'batch';
  mimeType: 'image/webp' | 'image/jpeg';
  fileName: string;
  base64: string;
}): Promise<ActionResult<{ url: string; path: string; persisted: boolean }>> {
  const parsed = uploadSellerImageSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: firstIssue(parsed.error) };
  }

  if (!isSupabaseConfigured()) {
    return { ok: false, error: 'Chế độ cục bộ — dùng ảnh xem trước trên trình duyệt.' };
  }

  const user = await getActiveDemoUser();
  const ext = parsed.data.mimeType === 'image/webp' ? 'webp' : 'jpg';
  const safeBase = parsed.data.fileName.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 32) || parsed.data.slot;
  const storagePath = `${user.id}/listings/${Date.now()}-${parsed.data.slot}-${safeBase}.${ext}`;

  try {
    const admin = createAdminClient();
    const buffer = Buffer.from(parsed.data.base64, 'base64');
    const { error } = await admin.storage.from(parsed.data.bucket).upload(storagePath, buffer, {
      contentType: parsed.data.mimeType,
      upsert: true,
    });

    if (error) {
      return { ok: false, error: getSupabaseErrorMessage(error, 'Không thể tải ảnh lên kho lưu trữ.') };
    }

    if (parsed.data.bucket === 'product-media') {
      const { data: pub } = admin.storage.from('product-media').getPublicUrl(storagePath);
      return {
        ok: true,
        data: { url: pub.publicUrl, path: storagePath, persisted: true },
      };
    }

    return {
      ok: true,
      data: { url: storagePath, path: storagePath, persisted: true },
    };
  } catch (err) {
    return {
      ok: false,
      error: getSupabaseErrorMessage(err, 'Không thể kết nối kho lưu trữ ảnh.'),
    };
  }
}
