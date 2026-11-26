// =====================================================================================
// ReSkin Domain Engine — Escrow & Smart Offer Calculator (Phân hệ 3 & 4)
// Đồng bộ 100% công thức số nguyên (VNĐ) với PostgreSQL RPC trong 002_escrow_rpc.sql:
//   * Phí sàn (người bán chịu khi giải ngân):
//       < 100.000đ        : 3.000đ
//       100.000–300.000đ  : 5.000đ
//       > 300.000đ        : min(15.000đ, round(3%))
//   * Phí ship: 'delivery' = 16.000đ | 'qr_handshake' = 0đ
//   * Tiền khóa bảo chứng: escrowTotal = itemPrice + shippingFee - discountAmount
//   * Smart Offer: chỉ cho phép -10% / -15% / -20% (khóa trả giá > 20%)
// =====================================================================================

import type {
  DeliveryMethod,
  OfferDiscountPercent,
  VoucherRow,
} from '@/types/database';

export const DELIVERY_SHIPPING_FEE = 16_000;
export const QR_HANDSHAKE_SHIPPING_FEE = 0;
export const NO_SHOW_PENALTY_AMOUNT = 32_000;
export const ALLOWED_OFFER_DISCOUNTS = [10, 15, 20] as const satisfies readonly OfferDiscountPercent[];

export type VoucherRuleInput = Pick<
  VoucherRow,
  | 'code'
  | 'discount_type'
  | 'discount_value'
  | 'max_discount_amount'
  | 'min_order_amount'
  | 'allowed_delivery_method'
  | 'expires_at'
  | 'is_active'
>;

export interface EscrowQuoteInput {
  readonly itemPrice: number;
  readonly deliveryMethod: DeliveryMethod;
  readonly voucher?: VoucherRuleInput | null;
  readonly isVoucherBanned?: boolean;
  readonly voucherBannedUntil?: string | Date | null;
  readonly referenceDate?: Date;
}

export interface EscrowQuoteResult {
  readonly itemPrice: number;
  readonly deliveryMethod: DeliveryMethod;
  readonly shippingFee: number;
  readonly platformFee: number;
  readonly voucherCode: string | null;
  readonly discountAmount: number;
  readonly escrowTotal: number;
  readonly sellerPayout: number;
  readonly voucherError: string | null;
}

export interface SmartOfferOption {
  readonly discountPercent: OfferDiscountPercent;
  readonly offeredPrice: number;
  readonly savingsAmount: number;
  readonly label: string;
}

export interface OfferValidationResult {
  readonly valid: boolean;
  readonly error: string | null;
}

function formatVndSimple(amount: number): string {
  return `${Math.abs(Math.trunc(amount)).toLocaleString('vi-VN')}đ`;
}

/**
 * Biểu phí sàn vi mô (khớp 100% private.calc_platform_fee trong 002_escrow_rpc.sql).
 */
export function calculatePlatformFee(itemPrice: number): number {
  const price = Math.max(0, Math.trunc(itemPrice));
  if (price === 0) return 0;

  let rawFee: number;
  if (price < 100_000) {
    rawFee = 3_000;
  } else if (price <= 300_000) {
    rawFee = 5_000;
  } else {
    // Khớp nguyên bản SQL: least(15000, (p_item_price * 3 + 50) / 100)
    rawFee = Math.min(15_000, Math.floor((price * 3 + 50) / 100));
  }

  return Math.min(price, rawFee);
}

/**
 * Cước vận chuyển (16.000đ giao hàng liên kết; 0đ cho bàn giao trực tiếp QR Handshake).
 */
export function calculateShippingFee(deliveryMethod: DeliveryMethod): number {
  return deliveryMethod === 'delivery'
    ? DELIVERY_SHIPPING_FEE
    : QR_HANDSHAKE_SHIPPING_FEE;
}

/**
 * Báo giá đầy đủ đơn bảo chứng Escrow (khớp 100% RPC public.quote_escrow_order).
 */
export function calculateEscrowQuote(input: EscrowQuoteInput): EscrowQuoteResult {
  const itemPrice = Math.max(0, Math.trunc(input.itemPrice));
  const shippingFee = calculateShippingFee(input.deliveryMethod);
  const platformFee = calculatePlatformFee(itemPrice);
  const now = input.referenceDate ?? new Date();

  let discountAmount = 0;
  let appliedVoucherCode: string | null = null;
  let voucherError: string | null = null;

  const voucher = input.voucher ?? null;
  if (voucher) {
    const bannedByDate =
      input.voucherBannedUntil != null &&
      new Date(input.voucherBannedUntil).getTime() > now.getTime();
    const isBanned = Boolean(input.isVoucherBanned) || bannedByDate;

    if (isBanned) {
      voucherError =
        'Tài khoản đang bị khóa sử dụng voucher 30 ngày do khiếu nại sai sự thật.';
    } else if (!voucher.is_active) {
      voucherError = `Mã voucher ${voucher.code} không tồn tại hoặc đã ngừng áp dụng.`;
    } else if (new Date(voucher.expires_at).getTime() <= now.getTime()) {
      voucherError = `Mã voucher ${voucher.code} đã hết hạn.`;
    } else if (itemPrice < voucher.min_order_amount) {
      voucherError = `Mã ${voucher.code} chỉ áp dụng cho đơn từ ${formatVndSimple(voucher.min_order_amount)}.`;
    } else if (
      voucher.allowed_delivery_method !== null &&
      voucher.allowed_delivery_method !== input.deliveryMethod
    ) {
      const methodName =
        voucher.allowed_delivery_method === 'qr_handshake'
          ? 'Bàn giao trực tiếp (QR Handshake)'
          : 'Giao hàng liên kết';
      voucherError = `Mã ${voucher.code} chỉ áp dụng cho hình thức ${methodName}.`;
    } else if (voucher.discount_type === 'freeship' && shippingFee === 0) {
      voucherError = `Đơn này không có phí vận chuyển nên không thể dùng mã freeship ${voucher.code}.`;
    } else {
      let computed = 0;
      if (voucher.discount_type === 'fixed') {
        computed = Math.min(voucher.discount_value, itemPrice);
      } else if (voucher.discount_type === 'percent') {
        // Khớp nguyên bản SQL: least(p_item_price * v.discount_value / 100, coalesce(max_discount_amount, p_item_price))
        const pctAmount = Math.floor((itemPrice * voucher.discount_value) / 100);
        computed = Math.min(pctAmount, voucher.max_discount_amount ?? itemPrice);
      } else if (voucher.discount_type === 'freeship') {
        computed = Math.min(voucher.discount_value, shippingFee);
      }
      discountAmount = Math.max(0, Math.trunc(computed));
      appliedVoucherCode = discountAmount > 0 ? voucher.code : null;
    }
  }

  const escrowTotal = Math.max(0, itemPrice + shippingFee - discountAmount);
  const sellerPayout = Math.max(0, itemPrice - platformFee);

  return {
    itemPrice,
    deliveryMethod: input.deliveryMethod,
    shippingFee,
    platformFee,
    voucherCode: appliedVoucherCode,
    discountAmount,
    escrowTotal,
    sellerPayout,
    voucherError,
  };
}

/**
 * Kiểm tra phần trăm trả giá: khóa cứng chỉ cho phép -10% / -15% / -20%.
 */
export function validateOfferPercent(percent: number): OfferValidationResult {
  if (!Number.isInteger(percent) || percent <= 0) {
    return {
      valid: false,
      error: 'Mức trả giá không hợp lệ.',
    };
  }
  if (percent > 20) {
    return {
      valid: false,
      error: 'Hệ thống khóa quyền trả giá vượt quá -20% để bảo vệ người bán không bị ép giá.',
    };
  }
  if (percent !== 10 && percent !== 15 && percent !== 20) {
    return {
      valid: false,
      error: 'Chỉ hỗ trợ 3 mức đề xuất nhanh: -10%, -15% hoặc -20%.',
    };
  }
  return { valid: true, error: null };
}

/**
 * Tính 3 mức Smart Offer Cards (-10%, -15%, -20%) khớp 100% SQL private.calc_offer_price.
 */
export function calculateSmartOfferPrices(listPrice: number): SmartOfferOption[] {
  const price = Math.max(0, Math.trunc(listPrice));
  return ALLOWED_OFFER_DISCOUNTS.map((discountPercent) => {
    const offeredPrice = Math.floor((price * (100 - discountPercent) + 50) / 100);
    return {
      discountPercent,
      offeredPrice,
      savingsAmount: Math.max(0, price - offeredPrice),
      label: `-${discountPercent}%`,
    };
  });
}
