'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import type {
  DeliveryMethod,
  DisputeAction,
  DisputeReasonCode,
  OfferDiscountPercent,
} from '@/types/database';
import type { ActionResult } from '@/types/skin-tech';
import { createAdminClient } from '@/lib/supabase/server';
import { getActiveDemoUser, isSupabaseConfigured } from '@/lib/demo-session';
import { getProductDetailById } from '@/lib/data/marketplace';
import {
  getOfflineEscrowStore,
  getOfflineStoreProfile,
  offlineCreateEscrowOrder,
  offlineCreateSmartOffer,
  offlineOpenDispute,
  offlineReleaseOrder,
  offlineResolveDispute,
  postOfflineLedger,
  pushOfflineNotification,
} from '@/lib/data/offline-escrow-store';
import { sanitizeChatMessage } from '@/lib/domain/chat-filter';
import { validateOfferPercent } from '@/lib/domain/escrow';
import { formatVnd, getSupabaseErrorMessage } from '@/lib/utils';

function firstIssue(err: z.ZodError): string {
  return err.issues[0]?.message ?? 'Dữ liệu không hợp lệ.';
}

function revalidateEscrowPaths(productId?: string): void {
  revalidatePath('/', 'layout');
  revalidatePath('/');
  revalidatePath('/orders');
  if (productId) {
    revalidatePath(`/products/${productId}`);
    revalidatePath(`/checkout/${productId}`);
  }
}

// -------------------------------------------------------------------------------------
// 1. Nạp nhanh tiền giả lập vào ví Demo (sim_topup_wallet)
// -------------------------------------------------------------------------------------
const topupSchema = z.number().int().min(10_000, 'Tối thiểu 10.000đ.').max(10_000_000, 'Tối đa 10.000.000đ.');

export async function topupDemoWalletAction(
  amount = 500_000
): Promise<ActionResult<{ wallet_balance: number; escrow_held_balance: number }>> {
  const parsed = topupSchema.safeParse(amount);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };

  const user = await getActiveDemoUser();

  if (isSupabaseConfigured()) {
    try {
      const admin = createAdminClient();
      const { data, error } = await admin.rpc('sim_topup_wallet', {
        p_user_id: user.id,
        p_amount: parsed.data,
      });
      if (error || !data) {
        return { ok: false, error: getSupabaseErrorMessage(error, 'Không thể nạp tiền vào ví.') };
      }
      revalidateEscrowPaths();
      return {
        ok: true,
        data: {
          wallet_balance: data.wallet_balance,
          escrow_held_balance: data.escrow_held_balance,
        },
        message: `Đã nạp +${formatVnd(parsed.data)} vào ví Demo.`,
      };
    } catch (error) {
      return { ok: false, error: getSupabaseErrorMessage(error, 'Lỗi kết nối khi nạp tiền.') };
    }
  }

  const tx = postOfflineLedger(
    user.id,
    null,
    'topup',
    parsed.data,
    0,
    `Nạp tiền giả lập ${formatVnd(parsed.data)}`
  );
  pushOfflineNotification(
    user.id,
    'wallet_topup',
    `💰 Đã nạp +${formatVnd(parsed.data)}`,
    `Số dư khả dụng mới: ${formatVnd(tx.balance_after)}.`,
    '/orders?wallet=1'
  );
  revalidateEscrowPaths();

  return {
    ok: true,
    data: { wallet_balance: tx.balance_after, escrow_held_balance: tx.escrow_held_after },
    message: `Đã nạp +${formatVnd(parsed.data)} vào ví Demo.`,
  };
}

// -------------------------------------------------------------------------------------
// 2. Tạo đơn hàng & khóa tiền Ví Escrow (lock_escrow_order)
// -------------------------------------------------------------------------------------
const createOrderSchema = z.object({
  productId: z.string().uuid('Mã sản phẩm không hợp lệ.'),
  deliveryMethod: z.enum(['delivery', 'qr_handshake']),
  shippingAddress: z.string().trim().max(240).optional().nullable(),
  meetupLocation: z.string().trim().max(160).optional().nullable(),
  meetupTime: z.string().optional().nullable(),
  voucherCode: z.string().trim().max(32).optional().nullable(),
});

export async function createEscrowOrderAction(
  input: z.infer<typeof createOrderSchema>
): Promise<ActionResult<{ orderId: string; orderCode: string; escrowTotal: number }>> {
  const parsed = createOrderSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };

  const d = parsed.data;
  const user = await getActiveDemoUser();
  const defaultMeetupTime = new Date(Date.now() + 2 * 3_600_000).toISOString();

  if (d.deliveryMethod === 'delivery' && (!d.shippingAddress || d.shippingAddress.length < 5)) {
    return { ok: false, error: 'Vui lòng nhập địa chỉ giao hàng chi tiết.' };
  }
  if (d.deliveryMethod === 'qr_handshake' && (!d.meetupLocation || d.meetupLocation.length < 2)) {
    return { ok: false, error: 'Vui lòng chọn điểm hẹn bàn giao trực tiếp.' };
  }

  if (isSupabaseConfigured()) {
    try {
      const admin = createAdminClient();
      const { data, error } = await admin.rpc('lock_escrow_order', {
        p_product_id: d.productId,
        p_buyer_id: user.id,
        p_delivery_method: d.deliveryMethod,
        p_shipping_address: d.deliveryMethod === 'delivery' ? (d.shippingAddress ?? null) : null,
        p_meetup_location: d.deliveryMethod === 'qr_handshake' ? (d.meetupLocation ?? null) : null,
        p_meetup_time: d.deliveryMethod === 'qr_handshake' ? (d.meetupTime ?? defaultMeetupTime) : null,
        p_voucher_code: d.voucherCode?.trim() || null,
      });
      if (error || !data) {
        return { ok: false, error: getSupabaseErrorMessage(error, 'Không thể khóa tiền ví bảo chứng.') };
      }
      revalidateEscrowPaths(d.productId);
      return {
        ok: true,
        data: {
          orderId: data.order_id,
          orderCode: data.order_code,
          escrowTotal: data.escrow_total,
        },
        message: `Đã khóa bảo chứng ${formatVnd(data.escrow_total)} cho đơn ${data.order_code}.`,
      };
    } catch (error) {
      return { ok: false, error: getSupabaseErrorMessage(error, 'Không thể tạo đơn bảo chứng.') };
    }
  }

  const { product } = await getProductDetailById(d.productId);
  if (!product) return { ok: false, error: 'Không tìm thấy sản phẩm.' };

  const res = offlineCreateEscrowOrder({
    productId: product.id,
    productTitle: product.title,
    sellerId: product.seller_id,
    buyerId: user.id,
    itemPrice: product.price,
    deliveryMethod: d.deliveryMethod,
    shippingAddress: d.shippingAddress,
    meetupLocation: d.meetupLocation,
    meetupTime: d.meetupTime ?? defaultMeetupTime,
    voucherCode: d.voucherCode,
  });

  if (!res.ok) return res;
  revalidateEscrowPaths(d.productId);

  return {
    ok: true,
    data: {
      orderId: res.order.id,
      orderCode: res.order.order_code,
      escrowTotal: res.order.escrow_total,
    },
    message: `Đã khóa bảo chứng ${formatVnd(res.order.escrow_total)} cho đơn ${res.order.order_code}.`,
  };
}

// -------------------------------------------------------------------------------------
// 3. Gửi tin nhắn Chat (qua sanitizeChatMessage lọc SĐT/Zalo/FB trước khi lưu)
// -------------------------------------------------------------------------------------
const chatSchema = z.object({
  productId: z.string().uuid('Mã sản phẩm không hợp lệ.'),
  receiverId: z.string().uuid('Mã người nhận không hợp lệ.'),
  content: z.string().trim().min(1, 'Vui lòng nhập nội dung tin nhắn.').max(1500),
});

export async function sendChatMessageAction(
  input: z.infer<typeof chatSchema>
): Promise<ActionResult<{ id: string; content: string; wasFiltered: boolean }>> {
  const parsed = chatSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };

  const user = await getActiveDemoUser();
  if (user.id === parsed.data.receiverId) {
    return { ok: false, error: 'Không thể tự nhắn tin cho chính mình.' };
  }

  // Lọc SĐT, chữ số tiếng Việt & link ngoài sàn ngay tại Server Action
  const filtered = sanitizeChatMessage(parsed.data.content);

  if (isSupabaseConfigured()) {
    try {
      const admin = createAdminClient();
      const { data, error } = await admin
        .from('messages')
        .insert({
          product_id: parsed.data.productId,
          sender_id: user.id,
          receiver_id: parsed.data.receiverId,
          content: filtered.sanitized,
        })
        .select('id, content, is_filtered')
        .single();

      if (error || !data) {
        return { ok: false, error: getSupabaseErrorMessage(error, 'Không thể gửi tin nhắn.') };
      }
      revalidatePath('/orders');
      return {
        ok: true,
        data: {
          id: data.id,
          content: data.content,
          wasFiltered: filtered.isFiltered || data.is_filtered,
        },
      };
    } catch (error) {
      return { ok: false, error: getSupabaseErrorMessage(error, 'Không thể gửi tin nhắn.') };
    }
  }

  const store = getOfflineEscrowStore();
  const msg = {
    id: crypto.randomUUID(),
    product_id: parsed.data.productId,
    sender_id: user.id,
    receiver_id: parsed.data.receiverId,
    offer_id: null,
    content: filtered.sanitized,
    is_filtered: filtered.isFiltered,
    created_at: new Date().toISOString(),
  };
  store.messages.push(msg);
  revalidatePath('/orders');

  return {
    ok: true,
    data: { id: msg.id, content: msg.content, wasFiltered: msg.is_filtered },
  };
}

// -------------------------------------------------------------------------------------
// 4. Smart Offer (-10% / -15% / -20%) & Chấp nhận khóa đơn
// -------------------------------------------------------------------------------------
const createOfferSchema = z.object({
  productId: z.string().uuid('Mã sản phẩm không hợp lệ.'),
  sellerId: z.string().uuid('Mã người bán không hợp lệ.'),
  discountPercent: z.number().int(),
});

export async function createSmartOfferAction(
  input: z.infer<typeof createOfferSchema>
): Promise<ActionResult<{ offerId: string; offeredPrice: number }>> {
  const parsed = createOfferSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };

  const validation = validateOfferPercent(parsed.data.discountPercent);
  if (!validation.valid) {
    return { ok: false, error: validation.error ?? 'Mức trả giá không hợp lệ.' };
  }
  const discountPercent = parsed.data.discountPercent as OfferDiscountPercent;

  const user = await getActiveDemoUser();
  if (user.id === parsed.data.sellerId) {
    return { ok: false, error: 'Bạn không thể tự trả giá sản phẩm của chính mình.' };
  }

  const { product } = await getProductDetailById(parsed.data.productId);
  if (!product || product.status !== 'available') {
    return { ok: false, error: 'Sản phẩm không còn mở bán để trả giá.' };
  }

  if (isSupabaseConfigured()) {
    try {
      const admin = createAdminClient();
      const offeredPrice = Math.floor((product.price * (100 - discountPercent) + 50) / 100);
      const { data: offer, error } = await admin
        .from('offers')
        .insert({
          product_id: product.id,
          buyer_id: user.id,
          seller_id: product.seller_id,
          discount_percent: discountPercent,
          offered_price: offeredPrice,
        })
        .select('id, offered_price')
        .single();

      if (error || !offer) {
        return { ok: false, error: getSupabaseErrorMessage(error, 'Không thể gửi đề xuất trả giá.') };
      }

      await admin.from('messages').insert({
        product_id: product.id,
        sender_id: user.id,
        receiver_id: product.seller_id,
        offer_id: offer.id,
        content: `Đề xuất trả giá -${discountPercent}%: ${formatVnd(offer.offered_price)} cho ${product.title}`,
      });

      revalidatePath('/orders');
      return {
        ok: true,
        data: { offerId: offer.id, offeredPrice: offer.offered_price },
        message: `Đã gửi đề xuất -${discountPercent}% (${formatVnd(offer.offered_price)}) vào khung chat.`,
      };
    } catch (error) {
      return { ok: false, error: getSupabaseErrorMessage(error, 'Không thể gửi đề xuất trả giá.') };
    }
  }

  const offer = offlineCreateSmartOffer({
    productId: product.id,
    productTitle: product.title,
    listPrice: product.price,
    buyerId: user.id,
    sellerId: product.seller_id,
    discountPercent,
  });

  revalidatePath('/orders');
  return {
    ok: true,
    data: { offerId: offer.id, offeredPrice: offer.offered_price },
    message: `Đã gửi đề xuất -${discountPercent}% (${formatVnd(offer.offered_price)}) vào khung chat.`,
  };
}

export async function acceptSmartOfferAction(
  offerId: string,
  deliveryMethod: DeliveryMethod = 'qr_handshake'
): Promise<ActionResult<{ orderId: string; orderCode: string }>> {
  const parsed = z.string().uuid('Mã đề xuất không hợp lệ.').safeParse(offerId);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };

  const user = await getActiveDemoUser();
  const meetupTime = new Date(Date.now() + 2 * 3_600_000).toISOString();

  if (isSupabaseConfigured()) {
    try {
      const admin = createAdminClient();
      const { data, error } = await admin.rpc('accept_smart_offer_and_lock', {
        p_offer_id: parsed.data,
        p_seller_id: user.id,
        p_delivery_method: deliveryMethod,
        p_shipping_address: deliveryMethod === 'delivery' ? '91 Chùa Láng, Đống Đa, Hà Nội' : null,
        p_meetup_location: deliveryMethod === 'qr_handshake' ? 'Cổng chính ĐH FTU' : null,
        p_meetup_time: deliveryMethod === 'qr_handshake' ? meetupTime : null,
      });

      if (error || !data) {
        return { ok: false, error: getSupabaseErrorMessage(error, 'Không thể chấp nhận đề xuất giá.') };
      }

      revalidateEscrowPaths(data.product_id);
      return {
        ok: true,
        data: { orderId: data.order_id, orderCode: data.order_code },
        message: `Đã đồng ý giá ưu đãi và tự động khóa đơn ${data.order_code}!`,
      };
    } catch (error) {
      return { ok: false, error: getSupabaseErrorMessage(error, 'Không thể chấp nhận đề xuất.') };
    }
  }

  const store = getOfflineEscrowStore();
  const offer = store.offers.find((f) => f.id === parsed.data);
  if (!offer) return { ok: false, error: 'Không tìm thấy đề xuất trả giá.' };
  if (offer.seller_id !== user.id) return { ok: false, error: 'Chỉ người bán mới có thể đồng ý đề xuất này.' };
  if (offer.status !== 'pending') return { ok: false, error: 'Đề xuất trả giá đã được xử lý trước đó.' };

  const { product } = await getProductDetailById(offer.product_id);
  if (!product) return { ok: false, error: 'Không tìm thấy sản phẩm.' };

  const orderRes = offlineCreateEscrowOrder({
    productId: product.id,
    productTitle: product.title,
    sellerId: offer.seller_id,
    buyerId: offer.buyer_id,
    itemPrice: offer.offered_price,
    offerId: offer.id,
    deliveryMethod,
    meetupLocation: 'Cổng chính ĐH FTU',
    meetupTime,
  });

  if (!orderRes.ok) return orderRes;

  offer.status = 'accepted';
  revalidateEscrowPaths(product.id);

  return {
    ok: true,
    data: { orderId: orderRes.order.id, orderCode: orderRes.order.order_code },
    message: `Đã đồng ý mức giá ${formatVnd(offer.offered_price)} và khóa bảo chứng đơn ${orderRes.order.order_code}!`,
  };
}

// -------------------------------------------------------------------------------------
// 5. Xác thực QR Handshake (confirm_qr_handshake — giải ngân 0đ ship ngay lập tức)
// -------------------------------------------------------------------------------------
const qrSchema = z.object({
  orderId: z.string().uuid('Mã đơn hàng không hợp lệ.'),
  token: z.string().trim().min(4, 'Vui lòng nhập mã xác nhận bàn giao qua mã QR.'),
});

export async function verifyQrHandshakeAction(
  input: z.infer<typeof qrSchema>
): Promise<ActionResult<{ orderCode: string; sellerPayout: number }>> {
  const parsed = qrSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };

  const user = await getActiveDemoUser();

  if (isSupabaseConfigured()) {
    try {
      const admin = createAdminClient();
      // Cho phép nhập mã 6 ký tự cuối hoặc mã đầy đủ
      const { data: orderRow } = await admin
        .from('orders')
        .select('id, seller_id, qr_handshake_token')
        .eq('id', parsed.data.orderId)
        .maybeSingle();

      if (!orderRow) return { ok: false, error: 'Không tìm thấy đơn hàng.' };
      if (orderRow.seller_id !== user.id && !user.role.includes('arbiter')) {
        return { ok: false, error: 'Chỉ người bán mới xác nhận quét mã bàn giao trực tiếp.' };
      }

      const fullToken = orderRow.qr_handshake_token ?? '';
      const cleanInput = parsed.data.token.trim().toUpperCase();
      const shortCode = fullToken.slice(-6).toUpperCase();
      const matchedToken =
        cleanInput === fullToken.toUpperCase() || cleanInput === shortCode
          ? fullToken
          : parsed.data.token.trim();

      const { data, error } = await admin.rpc('confirm_qr_handshake', {
        p_order_id: parsed.data.orderId,
        p_token: matchedToken,
      });
      if (error || !data) {
        return { ok: false, error: getSupabaseErrorMessage(error, 'Mã xác nhận bàn giao không đúng.') };
      }
      revalidateEscrowPaths(data.product_id);
      return {
        ok: true,
        data: { orderCode: data.order_code, sellerPayout: data.seller_payout },
        message: `Xác nhận QR Handshake thành công! Đã giải ngân ${formatVnd(data.seller_payout)} vào ví người bán.`,
      };
    } catch (error) {
      return { ok: false, error: getSupabaseErrorMessage(error, 'Không thể xác thực mã QR.') };
    }
  }

  const store = getOfflineEscrowStore();
  const order = store.orders.find((o) => o.id === parsed.data.orderId);
  if (!order) return { ok: false, error: 'Không tìm thấy đơn hàng.' };
  if (order.status !== 'meetup_scheduled') {
    return { ok: false, error: 'Đơn không ở trạng thái chờ bàn giao trực tiếp qua mã QR.' };
  }
  if (order.seller_id !== user.id && user.role !== 'arbiter') {
    return { ok: false, error: 'Hãy chuyển vai sang Người bán trên Navbar để nhập mã QR và nhận tiền.' };
  }
  const clean = parsed.data.token.trim().toUpperCase();
  const expected = (order.qr_handshake_token ?? '').toUpperCase();
  if (!expected || (clean !== expected && clean !== expected.slice(-6))) {
    return { ok: false, error: 'Mã xác nhận 6 số không đúng. Vui lòng đối chiếu lại mã trên màn hình người mua.' };
  }

  const res = offlineReleaseOrder(order.id);
  if (!res.ok) return res;
  revalidateEscrowPaths(order.product_id);

  return {
    ok: true,
    data: { orderCode: res.order.order_code, sellerPayout: res.sellerPayout },
    message: `Khớp mã QR Handshake! Đã giải ngân ${formatVnd(res.sellerPayout)} (0đ ship) vào ví người bán.`,
  };
}

// -------------------------------------------------------------------------------------
// 6. Cập nhật trạng thái Giao hàng (mark_order_shipped / mark_order_delivered)
// -------------------------------------------------------------------------------------
export async function updateDeliveryStatusAction(input: {
  orderId: string;
  action: 'ship' | 'deliver';
}): Promise<ActionResult<{ status: string }>> {
  const parsed = z
    .object({ orderId: z.string().uuid(), action: z.enum(['ship', 'deliver']) })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };

  const user = await getActiveDemoUser();

  if (isSupabaseConfigured()) {
    try {
      const admin = createAdminClient();
      const fn = parsed.data.action === 'ship' ? 'mark_order_shipped' : 'mark_order_delivered';
      const { data, error } = await admin.rpc(fn, { p_order_id: parsed.data.orderId });
      if (error || !data) {
        return { ok: false, error: getSupabaseErrorMessage(error, 'Không thể cập nhật vận chuyển.') };
      }
      revalidateEscrowPaths(data.product_id);
      return {
        ok: true,
        data: { status: data.status },
        message:
          parsed.data.action === 'ship'
            ? 'Đã xác nhận đóng gói và bàn giao cho đơn vị vận chuyển.'
            : 'Đơn đã giao thành công — bắt đầu cửa sổ thẩm định 24 giờ!',
      };
    } catch (error) {
      return { ok: false, error: getSupabaseErrorMessage(error, 'Không thể cập nhật trạng thái đơn.') };
    }
  }

  const store = getOfflineEscrowStore();
  const order = store.orders.find((o) => o.id === parsed.data.orderId);
  if (!order) return { ok: false, error: 'Không tìm thấy đơn hàng.' };

  const now = new Date();
  if (parsed.data.action === 'ship') {
    if (order.seller_id !== user.id && user.role !== 'arbiter') {
      return { ok: false, error: 'Chỉ người bán mới xác nhận gửi hàng.' };
    }
    if (order.status !== 'escrow_locked') {
      return { ok: false, error: 'Đơn không ở trạng thái chờ đóng gói.' };
    }
    order.status = 'shipping';
    order.packed_at = now.toISOString();
    order.updated_at = now.toISOString();
    pushOfflineNotification(
      order.buyer_id,
      'order_shipping',
      `🚚 Đơn ${order.order_code} đang được giao`,
      'Người bán đã đóng gói kỹ và giao cho bưu tá.',
      `/orders?orderId=${order.id}`
    );
  } else {
    if (order.status !== 'shipping') {
      return { ok: false, error: 'Đơn chưa ở trạng thái đang giao hàng.' };
    }
    order.status = 'inspection_24h';
    order.delivered_at = now.toISOString();
    order.inspection_deadline_at = new Date(now.getTime() + 24 * 3_600_000).toISOString();
    order.updated_at = now.toISOString();
    pushOfflineNotification(
      order.buyer_id,
      'order_delivered',
      `📦 Đơn ${order.order_code} đã giao — bắt đầu 24h thẩm định`,
      'Kiểm tra batch code, mùi, kết cấu và soi đèn flash trước khi giải ngân.',
      `/orders?orderId=${order.id}`
    );
  }

  revalidateEscrowPaths(order.product_id);
  return {
    ok: true,
    data: { status: order.status },
    message:
      parsed.data.action === 'ship'
        ? 'Đã xác nhận đóng gói và gửi hàng.'
        : 'Đơn đã giao — mở cửa sổ thẩm định 24 giờ cho người mua.',
  };
}

// -------------------------------------------------------------------------------------
// 7. Giải ngân Ví Escrow (Người mua hài lòng hoặc Tua nhanh hết 24h Demo)
// -------------------------------------------------------------------------------------
export async function releaseEscrowAction(
  orderId: string
): Promise<ActionResult<{ sellerPayout: number }>> {
  const parsed = z.string().uuid('Mã đơn hàng không hợp lệ.').safeParse(orderId);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };

  const user = await getActiveDemoUser();

  if (isSupabaseConfigured()) {
    try {
      const admin = createAdminClient();
      const { data, error } = await admin.rpc('release_escrow_funds', {
        p_order_id: parsed.data,
      });
      if (error || !data) {
        return { ok: false, error: getSupabaseErrorMessage(error, 'Không thể giải ngân đơn hàng.') };
      }
      revalidateEscrowPaths(data.product_id);
      return {
        ok: true,
        data: { sellerPayout: data.seller_payout },
        message: `Đã giải ngân ${formatVnd(data.seller_payout)} cho người bán và thêm sản phẩm vào Tủ đồ PAO!`,
      };
    } catch (error) {
      return { ok: false, error: getSupabaseErrorMessage(error, 'Không thể giải ngân đơn hàng.') };
    }
  }

  const store = getOfflineEscrowStore();
  const order = store.orders.find((o) => o.id === parsed.data);
  if (!order) return { ok: false, error: 'Không tìm thấy đơn hàng.' };
  if (order.buyer_id !== user.id && user.role !== 'arbiter') {
    return { ok: false, error: 'Chỉ người mua mới xác nhận giải ngân trong thời gian thẩm định.' };
  }
  if (order.status !== 'inspection_24h' && order.status !== 'shipping') {
    return { ok: false, error: 'Đơn chưa đến bước nhận hàng để giải ngân.' };
  }

  const res = offlineReleaseOrder(order.id);
  if (!res.ok) return res;
  revalidateEscrowPaths(order.product_id);

  return {
    ok: true,
    data: { sellerPayout: res.sellerPayout },
    message: `Đã giải ngân ${formatVnd(res.sellerPayout)} cho người bán!`,
  };
}

export async function simulateExpire24hAction(
  orderId: string
): Promise<ActionResult<{ sellerPayout: number }>> {
  const parsed = z.string().uuid('Mã đơn hàng không hợp lệ.').safeParse(orderId);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };

  if (isSupabaseConfigured()) {
    try {
      const admin = createAdminClient();
      const { data, error } = await admin.rpc('sim_expire_inspection_window', {
        p_order_id: parsed.data,
      });
      if (error || !data) {
        return { ok: false, error: getSupabaseErrorMessage(error, 'Không thể tua nhanh hết 24h.') };
      }
      revalidateEscrowPaths(data.product_id);
      return {
        ok: true,
        data: { sellerPayout: data.seller_payout },
        message: `Đã tua nhanh hết 24h thẩm định — hệ thống tự động giải ngân ${formatVnd(data.seller_payout)} cho người bán.`,
      };
    } catch (error) {
      return { ok: false, error: getSupabaseErrorMessage(error, 'Không thể tua nhanh hết 24h.') };
    }
  }

  const store = getOfflineEscrowStore();
  const order = store.orders.find((o) => o.id === parsed.data);
  if (!order || order.status !== 'inspection_24h') {
    return { ok: false, error: 'Đơn không ở trong cửa sổ thẩm định 24 giờ.' };
  }
  order.inspection_deadline_at = new Date(Date.now() - 1000).toISOString();
  const res = offlineReleaseOrder(order.id);
  if (!res.ok) return res;
  revalidateEscrowPaths(order.product_id);

  return {
    ok: true,
    data: { sellerPayout: res.sellerPayout },
    message: `Đã tua nhanh hết 24h — tiền ${formatVnd(res.sellerPayout)} tự động giải ngân cho người bán!`,
  };
}

// -------------------------------------------------------------------------------------
// 8. Mở khiếu nại & Phán quyết Trọng tài 4 chế tài (Phân hệ 5.1 & 5.2)
// -------------------------------------------------------------------------------------
const openDisputeSchema = z.object({
  orderId: z.string().uuid(),
  reasonCode: z.enum(['broken_leaking', 'fake_batch_mismatch', 'volume_deficit_30']),
  description: z.string().trim().min(5, 'Mô tả chi tiết lỗi (tối thiểu 5 ký tự).').max(1000),
  evidenceUrls: z.array(z.string().min(1)).min(1, 'Cần tối thiểu 1 ảnh/video bằng chứng.').max(10),
});

export async function openDisputeAction(
  input: z.infer<typeof openDisputeSchema>
): Promise<ActionResult<{ disputeId: string }>> {
  const parsed = openDisputeSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };

  const user = await getActiveDemoUser();

  if (isSupabaseConfigured()) {
    try {
      const admin = createAdminClient();
      const { data, error } = await admin.rpc('open_dispute', {
        p_order_id: parsed.data.orderId,
        p_reason_code: parsed.data.reasonCode as DisputeReasonCode,
        p_evidence_urls: parsed.data.evidenceUrls,
        p_description: parsed.data.description,
      });
      if (error || !data) {
        return { ok: false, error: getSupabaseErrorMessage(error, 'Không thể gửi khiếu nại.') };
      }
      revalidateEscrowPaths(data.product_id);
      return {
        ok: true,
        data: { disputeId: data.dispute_id },
        message: 'Đã mở hồ sơ khiếu nại! Tiền bảo chứng tiếp tục được đóng băng chờ Trọng tài ReSkin phán quyết.',
      };
    } catch (error) {
      return { ok: false, error: getSupabaseErrorMessage(error, 'Không thể mở khiếu nại.') };
    }
  }

  const res = offlineOpenDispute({
    orderId: parsed.data.orderId,
    reporterId: user.id,
    reasonCode: parsed.data.reasonCode,
    description: parsed.data.description,
    evidenceUrls: parsed.data.evidenceUrls,
  });
  if (!res.ok) return res;

  revalidateEscrowPaths();
  return {
    ok: true,
    data: { disputeId: res.dispute.id },
    message: 'Đã mở hồ sơ khiếu nại! Hãy chuyển vai sang "Trọng tài ReSkin" trên Navbar để xem xét phán quyết.',
  };
}

const resolveDisputeSchema = z.object({
  orderId: z.string().uuid(),
  action: z.enum([
    'approve_fake_or_expired',
    'approve_volume_deficit',
    'buyer_no_show',
    'reject_false_dispute',
    'approve_shipping_damage',
  ]),
  adminNote: z.string().trim().max(500).default(''),
});

export async function resolveDisputeAction(
  input: z.infer<typeof resolveDisputeSchema>
): Promise<ActionResult<{ summary: string }>> {
  const parsed = resolveDisputeSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };

  const user = await getActiveDemoUser();
  if (user.role !== 'arbiter' && parsed.data.action !== 'buyer_no_show') {
    return { ok: false, error: 'Hãy chuyển vai trên Navbar sang "Trọng tài ReSkin" để ban hành phán quyết.' };
  }

  if (isSupabaseConfigured()) {
    try {
      const admin = createAdminClient();
      const { data, error } = await admin.rpc('resolve_dispute_or_penalty', {
        p_order_id: parsed.data.orderId,
        p_action: parsed.data.action as DisputeAction,
        p_admin_note: parsed.data.adminNote || null,
      });
      if (error || !data) {
        return { ok: false, error: getSupabaseErrorMessage(error, 'Không thể thực thi phán quyết.') };
      }
      revalidateEscrowPaths(data.product_id);
      return {
        ok: true,
        data: { summary: `Đã thực thi phán quyết (${parsed.data.action}) cho đơn ${data.order_code}.` },
        message: `Đã ban hành phán quyết Trọng tài cho đơn ${data.order_code}!`,
      };
    } catch (error) {
      return { ok: false, error: getSupabaseErrorMessage(error, 'Không thể xử lý tranh chấp.') };
    }
  }

  const res = offlineResolveDispute({
    orderId: parsed.data.orderId,
    action: parsed.data.action,
    adminNote: parsed.data.adminNote || 'Phán quyết Trọng tài ReSkin',
  });
  if (!res.ok) return res;

  revalidateEscrowPaths();
  return { ok: true, data: { summary: res.summary }, message: res.summary };
}

// -------------------------------------------------------------------------------------
// 9. Gắn tag đánh giá sau khi đơn hoàn tất (#HàngĐúngMôTả, #GóiKỹ5Lớp, #ChuẩnBillMall)
// -------------------------------------------------------------------------------------
const reviewSchema = z.object({
  orderId: z.string().uuid(),
  sellerId: z.string().uuid(),
  tags: z.array(z.string().min(2)).min(1, 'Hãy chọn ít nhất 1 tag đánh giá.').max(6),
  comment: z.string().trim().max(500).optional(),
});

export async function submitOrderReviewAction(
  input: z.infer<typeof reviewSchema>
): Promise<ActionResult<{ id: string }>> {
  const parsed = reviewSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };

  const user = await getActiveDemoUser();

  if (isSupabaseConfigured()) {
    try {
      const admin = createAdminClient();
      const { data, error } = await admin
        .from('reviews')
        .insert({
          order_id: parsed.data.orderId,
          reviewer_id: user.id,
          seller_id: parsed.data.sellerId,
          tags: parsed.data.tags,
          comment: parsed.data.comment ?? null,
        })
        .select('id')
        .single();
      if (error || !data) {
        return { ok: false, error: getSupabaseErrorMessage(error, 'Không thể gửi đánh giá.') };
      }
      revalidatePath('/orders');
      return { ok: true, data: { id: data.id }, message: 'Cảm ơn bạn đã đánh giá tín nhiệm người bán!' };
    } catch (error) {
      return { ok: false, error: getSupabaseErrorMessage(error, 'Không thể gửi đánh giá.') };
    }
  }

  const store = getOfflineEscrowStore();
  const review = {
    id: crypto.randomUUID(),
    order_id: parsed.data.orderId,
    reviewer_id: user.id,
    seller_id: parsed.data.sellerId,
    tags: parsed.data.tags,
    comment: parsed.data.comment ?? null,
    created_at: new Date().toISOString(),
  };
  store.reviews.unshift(review);
  const seller = getOfflineStoreProfile(parsed.data.sellerId);
  store.profiles.set(parsed.data.sellerId, {
    ...seller,
    trust_score: Math.min(100, seller.trust_score + 1),
  });
  revalidatePath('/orders');
  return { ok: true, data: { id: review.id }, message: 'Đã ghi nhận tag đánh giá cho người bán!' };
}
