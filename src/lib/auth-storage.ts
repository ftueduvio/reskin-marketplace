// =====================================================================================
// ReSkin — Hệ thống tài khoản cục bộ (localStorage) & kiểm tra hợp lệ real-time.
// Khóa lưu trữ:
//   - `reskin_users`       : Danh sách tài khoản đã đăng ký trên trình duyệt
//   - `reskin_active_user` : Phiên người dùng đang đăng nhập (không chứa mật khẩu)
// =====================================================================================

export const USERS_STORAGE_KEY = 'reskin_users';
export const ACTIVE_USER_STORAGE_KEY = 'reskin_active_user';
export const CLIENT_SESSION_COOKIE_NAME = 'reskin_client_session';
export const PLAY_INTRO_SESSION_KEY = 'reskin_play_intro';
export const INTRO_PENDING_SESSION_KEY = 'reskin_intro_pending';
export const INTRO_DONE_SESSION_KEY = 'reskin_intro_done';
export const RESKIN_SYNC_EVENT = 'reskin:sync-needed';

/** Ghi cookie phiên tức thì phía trình duyệt (0ms) để server API/Actions đọc được ngay không cần chờ round-trip. */
export function writeClientAuthCookie(user: ActiveAuthUser): void {
  if (typeof document === 'undefined') return;
  try {
    const encoded = encodeURIComponent(JSON.stringify(user));
    document.cookie = `${CLIENT_SESSION_COOKIE_NAME}=${encoded}; path=/; max-age=${60 * 60 * 24 * 30}; samesite=lax`;
  } catch {
    // Bỏ qua nếu trình duyệt chặn cookie
  }
}

export function clearClientAuthCookie(): void {
  if (typeof document === 'undefined') return;
  try {
    document.cookie = `${CLIENT_SESSION_COOKIE_NAME}=; path=/; max-age=0; samesite=lax`;
  } catch {
    // Bỏ qua
  }
}

/** Phát sự kiện nhắc ReskinDataProvider đồng bộ ngầm lại từ Supabase. */
export function notifyReskinDataSync(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(RESKIN_SYNC_EVENT));
}

export const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Kiểm tra chuỗi có đúng chuẩn UUID RFC 4122 (ngăn tuyệt đối lỗi PostgreSQL 22P02). */
export function isValidUuid(value: string | null | undefined): value is string {
  return typeof value === 'string' && UUID_REGEX.test(value.trim());
}

/** Chuẩn hóa tài khoản/email đăng nhập: nếu thiếu @ thì tự ghép @gmail.com. */
export function normalizeLoginEmail(rawIdentifier: string): string {
  const trimmed = rawIdentifier.trim().toLowerCase();
  if (trimmed.includes('@')) {
    return trimmed;
  }
  const slug = trimmed
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9._-]/g, '');
  return `${slug || 'member'}@gmail.com`;
}

/** Sinh UUID v4 chuẩn RFC 4122 (an toàn trên cả trình duyệt lẫn server). */
export function generateValidUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16);
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/** Sinh UUID v4 tất định từ chuỗi định danh (chỉ dùng cho chế độ cục bộ không có Supabase). */
export function toDeterministicUuid(seed: string): string {
  const input = `reskin-uuid-v1:${seed.trim().toLowerCase()}`;
  const words = [0x811c9dc5, 0x9e3779b1, 0x85ebca6b, 0xc2b2ae35];
  for (let i = 0; i < input.length; i += 1) {
    const ch = input.charCodeAt(i);
    for (let k = 0; k < 4; k += 1) {
      const cur = words[k] ?? 0;
      words[k] = Math.imul(cur ^ (ch + k * 31), 0x01000193) >>> 0;
    }
  }
  const hex = words.map((w) => (w >>> 0).toString(16).padStart(8, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

/** Suy luận tên hiển thị gọn gàng từ email hoặc tên đăng nhập khi đăng nhập nhanh. */
export function deriveDisplayName(identifier: string): string {
  const trimmed = identifier.trim();
  if (!trimmed) return 'Thành viên ReSkin';

  if (/^0\d{9}$/.test(trimmed.replace(/[\s.-]/g, ''))) {
    return `Thành viên ${trimmed.replace(/[\s.-]/g, '').slice(-4)}`;
  }

  const base = trimmed.includes('@') ? (trimmed.split('@')[0] ?? trimmed) : trimmed;
  const words = base
    .replace(/[._-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);

  if (words.length === 0) return 'Thành viên ReSkin';
  return words
    .map((w) => {
      const chars = Array.from(w);
      const first = chars[0];
      return first ? first.toLocaleUpperCase('vi-VN') + chars.slice(1).join('') : w;
    })
    .join(' ');
}

export interface StoredLocalUser {
  readonly id: string;
  readonly fullName: string;
  readonly phone: string;
  readonly email: string;
  readonly passwordHash: string;
  readonly initials: string;
  readonly createdAt: string;
}

export interface ActiveAuthUser {
  readonly id: string;
  readonly fullName: string;
  readonly phone: string;
  readonly email: string;
  readonly initials: string;
  readonly mode: 'supabase' | 'local';
}

export interface PasswordStrength {
  readonly score: 0 | 1 | 2 | 3 | 4;
  readonly label: string;
  readonly barClass: string;
  readonly textClass: string;
}

/** Tự động lấy 2 chữ cái đầu từ Họ và tên làm avatar hiển thị trên Navbar. */
export function computeInitials(fullName: string): string {
  const words = fullName
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 0);

  const firstWord = words[0];
  if (!firstWord) return 'RS';
  if (words.length === 1) {
    return firstWord.slice(0, 2).toUpperCase();
  }
  const lastWord = words[words.length - 1] ?? firstWord;
  const first = firstWord[0] ?? 'R';
  const last = lastWord[0] ?? 'S';
  return `${first}${last}`.toUpperCase();
}

export function validateFullName(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return 'Vui lòng nhập họ và tên.';
  if (trimmed.length < 2) return 'Họ và tên phải có tối thiểu 2 ký tự.';
  if (trimmed.length > 100) return 'Họ và tên tối đa 100 ký tự.';
  return null;
}

export function validateVietnamPhone(value: string): string | null {
  const normalized = value.replace(/[\s.-]/g, '');
  if (!normalized) return 'Vui lòng nhập số điện thoại.';
  if (!/^0\d{9}$/.test(normalized)) {
    return 'Số điện thoại Việt Nam phải gồm đúng 10 chữ số và bắt đầu bằng số 0.';
  }
  return null;
}

export function normalizePhone(value: string): string {
  return value.replace(/[\s.-]/g, '').trim();
}

export function validateEmail(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return 'Vui lòng nhập địa chỉ email.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed)) {
    return 'Định dạng email chưa hợp lệ (ví dụ: tenban@gmail.com).';
  }
  return null;
}

export function validatePassword(value: string): string | null {
  if (!value) return 'Vui lòng nhập mật khẩu.';
  if (value.length < 6) return 'Mật khẩu phải có tối thiểu 6 ký tự.';
  return null;
}

export function evaluatePasswordStrength(password: string): PasswordStrength {
  if (!password) {
    return { score: 0, label: '', barClass: 'bg-slate-200', textClass: 'text-slate-400' };
  }

  let points = 0;
  if (password.length >= 6) points += 1;
  if (password.length >= 10) points += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) points += 1;
  if (/\d/.test(password) && /[^A-Za-z0-9]/.test(password)) points += 1;
  else if (/\d/.test(password) && password.length >= 8) points = Math.max(points, 2);

  if (password.length < 6) {
    return { score: 1, label: 'Quá ngắn', barClass: 'bg-rose-500', textClass: 'text-rose-600' };
  }
  if (points <= 1) {
    return { score: 1, label: 'Yếu', barClass: 'bg-rose-500', textClass: 'text-rose-600' };
  }
  if (points === 2) {
    return { score: 2, label: 'Trung bình', barClass: 'bg-amber-500', textClass: 'text-amber-700' };
  }
  if (points === 3) {
    return { score: 3, label: 'Khá mạnh', barClass: 'bg-jade-600', textClass: 'text-jade-700' };
  }
  return { score: 4, label: 'Rất mạnh', barClass: 'bg-emerald-600', textClass: 'text-emerald-700' };
}

/** Băm mật khẩu SHA-256 (có dự phòng thuần JS khi chạy ở non-secure context http:// LAN). */
export async function hashPassword(password: string): Promise<string> {
  const salted = `reskin_v1:${password}`;
  if (typeof window !== 'undefined' && window.crypto?.subtle) {
    try {
      const encoded = new TextEncoder().encode(salted);
      const digest = await window.crypto.subtle.digest('SHA-256', encoded);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    } catch {
      // Rơi xuống hàm băm dự phòng bên dưới
    }
  }
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < salted.length; i += 1) {
    const ch = salted.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `fb_${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0).toString(16).padStart(8, '0')}`;
}

export function readLocalUsers(): StoredLocalUser[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(USERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (u): u is StoredLocalUser =>
        Boolean(u) &&
        typeof u === 'object' &&
        typeof (u as StoredLocalUser).id === 'string' &&
        typeof (u as StoredLocalUser).email === 'string' &&
        typeof (u as StoredLocalUser).passwordHash === 'string'
    );
  } catch {
    return [];
  }
}

export function isLocalEmailTaken(email: string): boolean {
  const norm = email.trim().toLowerCase();
  if (!norm) return false;
  return readLocalUsers().some((u) => u.email.toLowerCase() === norm);
}

export function isLocalPhoneTaken(phone: string): boolean {
  const norm = normalizePhone(phone);
  if (!norm) return false;
  return readLocalUsers().some((u) => normalizePhone(u.phone) === norm);
}

export function getActiveLocalUser(): ActiveAuthUser | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(ACTIVE_USER_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed === 'object' &&
      typeof (parsed as ActiveAuthUser).id === 'string' &&
      typeof (parsed as ActiveAuthUser).fullName === 'string' &&
      typeof (parsed as ActiveAuthUser).email === 'string'
    ) {
      return parsed as ActiveAuthUser;
    }
    return null;
  } catch {
    return null;
  }
}

export function setActiveLocalUser(user: ActiveAuthUser): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ACTIVE_USER_STORAGE_KEY, JSON.stringify(user));
  } catch {
    // Bỏ qua khi trình duyệt chặn storage
  }
  writeClientAuthCookie(user);
}

export function clearActiveLocalUser(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(ACTIVE_USER_STORAGE_KEY);
  } catch {
    // Bỏ qua khi trình duyệt chặn storage
  }
  clearClientAuthCookie();
}

export type LocalAuthOutcome =
  | { readonly ok: true; readonly user: ActiveAuthUser }
  | { readonly ok: false; readonly field?: 'email' | 'phone' | 'password'; readonly error: string };

export async function registerLocalUser(input: {
  fullName: string;
  phone: string;
  email: string;
  password: string;
}): Promise<LocalAuthOutcome> {
  const fullName = input.fullName.trim();
  const phone = normalizePhone(input.phone);
  const email = input.email.trim().toLowerCase();

  const users = readLocalUsers();
  if (users.some((u) => u.email.toLowerCase() === email)) {
    return {
      ok: false,
      field: 'email',
      error: 'Email này đã tồn tại trên hệ thống. Vui lòng dùng email khác hoặc chuyển sang Đăng nhập.',
    };
  }
  if (users.some((u) => normalizePhone(u.phone) === phone)) {
    return {
      ok: false,
      field: 'phone',
      error: 'Số điện thoại này đã được sử dụng cho một tài khoản khác.',
    };
  }

  const passwordHash = await hashPassword(input.password);
  const initials = computeInitials(fullName);
  const id = generateValidUuid();

  const record: StoredLocalUser = {
    id,
    fullName,
    phone,
    email,
    passwordHash,
    initials,
    createdAt: new Date().toISOString(),
  };

  try {
    window.localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify([record, ...users]));
  } catch {
    return { ok: false, error: 'Không thể lưu tài khoản vào trình duyệt. Vui lòng kiểm tra bộ nhớ.' };
  }

  const active: ActiveAuthUser = {
    id: record.id,
    fullName: record.fullName,
    phone: record.phone,
    email: record.email,
    initials: record.initials,
    mode: 'local',
  };
  setActiveLocalUser(active);
  return { ok: true, user: active };
}

export async function loginLocalUser(input: {
  identifier: string;
  password: string;
}): Promise<LocalAuthOutcome> {
  const idRaw = input.identifier.trim();
  if (!idRaw) {
    return {
      ok: false,
      field: 'email',
      error: 'Vui lòng nhập tài khoản hoặc email.',
    };
  }

  const idEmail = idRaw.toLowerCase();
  const idPhone = normalizePhone(idRaw);

  const users = readLocalUsers();
  const matched = users.find(
    (u) =>
      u.email.toLowerCase() === idEmail ||
      (idPhone.length === 10 && normalizePhone(u.phone) === idPhone) ||
      u.fullName.trim().toLowerCase() === idEmail
  );

  // Đăng nhập thuận tiện: không chặn sai mật khẩu, luôn đảm bảo UUID chuẩn RFC 4122
  if (matched) {
    const safeId = isValidUuid(matched.id) ? matched.id : toDeterministicUuid(matched.email);
    const active: ActiveAuthUser = {
      id: safeId,
      fullName: matched.fullName,
      phone: matched.phone,
      email: matched.email,
      initials: matched.initials || computeInitials(matched.fullName),
      mode: 'local',
    };
    setActiveLocalUser(active);
    return { ok: true, user: active };
  }

  const displayName = deriveDisplayName(idRaw);
  const resolvedEmail = normalizeLoginEmail(idRaw);
  const active: ActiveAuthUser = {
    id: toDeterministicUuid(resolvedEmail),
    fullName: displayName,
    phone: /^0\d{9}$/.test(idPhone) ? idPhone : '',
    email: resolvedEmail,
    initials: computeInitials(displayName),
    mode: 'local',
  };
  setActiveLocalUser(active);
  return { ok: true, user: active };
}
