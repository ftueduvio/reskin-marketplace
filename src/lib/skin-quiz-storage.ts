// =====================================================================================
// ReSkin — Trạng thái luồng Khảo sát da 45s trong sessionStorage.
// Khóa: `reskin_quiz_flow_state`
//   - null        : Mới mở phiên truy cập (chưa làm, chưa bỏ qua) -> tự chuyển sang /skin-quiz
//   - 'skipped'   : Đã bấm "Bỏ qua" -> vào trang chủ (/) và hiện thanh "Bạn chưa khảo sát da"
//   - 'completed' : Đã hoàn tất 4 bước & lưu Digital Skin ID -> vào trang chủ (/), ẩn banner
// =====================================================================================

export const QUIZ_FLOW_STORAGE_KEY = 'reskin_quiz_flow_state';

export type QuizFlowState = 'skipped' | 'completed' | null;

export function getQuizFlowState(): QuizFlowState {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(QUIZ_FLOW_STORAGE_KEY);
    if (raw === 'skipped' || raw === 'completed') return raw;
    return null;
  } catch {
    return null;
  }
}

export function setQuizFlowState(state: Exclude<QuizFlowState, null>): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(QUIZ_FLOW_STORAGE_KEY, state);
  } catch {
    // Bỏ qua khi trình duyệt chặn sessionStorage
  }
}

/** Ghi nhận trạng thái 'skipped' (không ghi đè nếu phiên hiện tại đã hoàn tất 'completed'). */
export function markQuizSkipped(): void {
  if (getQuizFlowState() === 'completed') return;
  setQuizFlowState('skipped');
}

/** Ghi nhận đã hoàn tất khảo sát và lưu Digital Skin ID. */
export function markQuizCompleted(): void {
  setQuizFlowState('completed');
}

/** Xóa trạng thái luồng khảo sát (dùng khi tạo tài khoản mới hoặc đăng xuất). */
export function clearQuizFlowState(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(QUIZ_FLOW_STORAGE_KEY);
  } catch {
    // Bỏ qua khi trình duyệt chặn sessionStorage
  }
}
