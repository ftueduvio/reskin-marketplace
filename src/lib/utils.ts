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
