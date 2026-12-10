import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

/** Gộp class Tailwind gọn gàng, loại bỏ xung đột utility */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

/** Định dạng tiền tệ VNĐ dạng nguyên: 165000 -> "165.000đ" */
export function formatVnd(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.trunc(amount) : 0;
  const sign = safe < 0 ? '-' : '';
  return `${sign}${Math.abs(safe).toLocaleString('vi-VN')}đ`;
}

/**
 * Chuẩn hóa tên sản phẩm hiển thị gọn đẹp, tự nhiên:
 * - Gỡ bỏ đuôi mã màu rườm rà (" - Màu #1966 Rouge Libre", "(#21 Light Beige · #NeutralTone)", "(#03 Linen)")
 * - Gỡ bỏ hashtag tone màu trùng lặp trong tiêu đề (#NeutralTone / #WarmTone / #CoolTone)
 * - Gỡ bỏ các cụm chỉ số chống nắng kỹ thuật rườm rà khỏi tiêu đề (SPF 50+ PA+++, SPF50+, SPF 35, PA++++...)
 * - Viết hoa chữ cái đầu nếu người dùng tự đăng nhập chữ thường
 */
export function formatProductTitle(rawTitle: string): string {
  let cleaned = rawTitle.trim().replace(/\s+/g, ' ');
  if (!cleaned) return '';

  // Xóa đuôi " - Màu #..." hoặc " - Màu ..." đi kèm ký hiệu mã màu
  cleaned = cleaned.replace(/\s*[-–—]\s*Màu\s+#.*$/gi, '');

  // Xóa cụm ngoặc chứa mã màu/hashtag như "(#1966 Rouge Libre · #WarmTone)" hoặc "(#21 Light Beige)"
  cleaned = cleaned.replace(/\s*\(\s*#[^)]+\)\s*/gi, ' ');

  // Xóa mọi hashtag tone màu rời kèm dấu ngăn cách dư thừa
  cleaned = cleaned.replace(/\s*[·|•\-]?\s*#(?:neutral|warm|cool)tone\b/gi, '');

  // Xóa các cụm chỉ số chống nắng như "SPF 50+ PA+++", "SPF50+", "SPF 34", "PA++++", "PA+++"
  cleaned = cleaned.replace(/\bSPF\s*\d+\+?(?:\s*\/?\s*PA\+{1,4})?/gi, ' ');
  cleaned = cleaned.replace(/\bPA\+{1,4}(?=\s|$|[,.)\-–—/])/gi, ' ');

  // Dọn dấu ngoặc rỗng hoặc dấu ngăn cách thừa ở cuối
  cleaned = cleaned
    .replace(/\(\s*\)/g, '')
    .replace(/\s+[·|•\-–—/]\s*$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  // Viết hoa chữ cái đầu tiên nếu là chữ thường (hỗ trợ tiếng Việt có dấu)
  if (/^\p{Ll}/u.test(cleaned)) {
    const chars = Array.from(cleaned);
    const first = chars[0];
    if (first) {
      cleaned = first.toLocaleUpperCase('vi-VN') + chars.slice(1).join('');
    }
  }

  return cleaned;
}

/**
 * Làm sạch tên hiển thị của người dùng / người bán:
 * - Gỡ bỏ ký hiệu khóa/lớp trong ngoặc như "(FTU K61)", "(FTU K62)" để tên hiển thị tự nhiên.
 */
export function formatSellerName(rawName: string | null | undefined, fallback = 'Thành viên ReSkin'): string {
  if (!rawName) return fallback;
  const cleaned = rawName
    .replace(/\s*\(\s*FTU\s*K\d+\s*\)/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || fallback;
}

interface PostgrestLikeError {
  message?: string;
  code?: string;
  hint?: string | null;
  details?: string | null;
}

/**
 * Chuẩn hóa lỗi Supabase / PostgreSQL thành thông báo tiếng Việt thân thiện cho UI.
 * Các hàm RPC trong 002_escrow_rpc.sql đã trả message tiếng Việt kèm `hint = RESKIN_*`.
 */
export function getSupabaseErrorMessage(
  error: unknown,
  fallback = 'Đã xảy ra lỗi hệ thống. Vui lòng thử lại sau.'
): string {
  if (!error || typeof error !== 'object') {
    return fallback;
  }

  const err = error as PostgrestLikeError;

  if (err.hint?.startsWith('RESKIN_') && err.message) {
    return err.message;
  }

  switch (err.code) {
    case '23505':
      return 'Dữ liệu đã tồn tại hoặc sản phẩm vừa được người khác chốt đơn.';
    case '23503':
      return 'Dữ liệu tham chiếu không còn tồn tại.';
    case '23514':
      return 'Dữ liệu không đáp ứng điều kiện hợp lệ của hệ thống.';
    case '42501':
      return 'Bạn không có quyền thực hiện thao tác này.';
    case 'PGRST116':
      return 'Không tìm thấy bản ghi yêu cầu.';
    default:
      return err.message && err.message.trim().length > 0 ? err.message : fallback;
  }
}
