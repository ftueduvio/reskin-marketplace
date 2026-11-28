// =====================================================================================
// ReSkin — Bộ chuyển đổi thông báo lỗi Supabase Auth sang tiếng Việt tự nhiên.
// =====================================================================================

export function translateSupabaseAuthError(rawMessage: string | null | undefined): string {
  const message = (rawMessage ?? '').trim();
  if (!message) {
    return 'Không thể xác thực lúc này. Vui lòng thử lại sau.';
  }

  if (/email rate limit exceeded|over_email_send_rate_limit|email.*rate\s*limit/i.test(message)) {
    return 'Hệ thống đang tạm giới hạn lượt gửi email. Vui lòng thử lại sau ít phút.';
  }

  if (/user already registered|already been registered|email.*already exists|already registered|duplicate/i.test(message)) {
    return 'Email này đã được đăng ký. Vui lòng chuyển sang tab Đăng nhập.';
  }

  if (/invalid login credentials|invalid credentials/i.test(message)) {
    return 'Email hoặc mật khẩu chưa chính xác.';
  }

  if (/email not confirmed/i.test(message)) {
    return 'Tài khoản chưa được xác nhận email. Vui lòng kiểm tra hộp thư của bạn.';
  }

  if (/password.*(short|at least|length)/i.test(message)) {
    return 'Mật khẩu phải có tối thiểu 6 ký tự.';
  }

  if (/unable to validate email|invalid email|email address.*invalid/i.test(message)) {
    return 'Định dạng email không hợp lệ.';
  }

  if (/signup.*disabled|signups not allowed/i.test(message)) {
    return 'Chức năng đăng ký tài khoản đang tạm khóa.';
  }

  if (/too many requests|rate limit/i.test(message)) {
    return 'Bạn đang gửi yêu cầu quá nhanh. Vui lòng thử lại sau ít phút.';
  }

  // Nếu chuỗi đã là tiếng Việt sẵn thì giữ nguyên
  if (/[àáảãạăắằẳẵặâấầẩẫậđèéẻẽẹêếềểễệìíỉĩịòóỏõọôốồổỗộơớờởỡợùúủũụưứừửữựỳýỷỹỵ]/i.test(message)) {
    return message;
  }

  return 'Không thể xác thực lúc này. Vui lòng kiểm tra lại thông tin và thử lại.';
}
