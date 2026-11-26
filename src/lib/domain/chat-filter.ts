// =====================================================================================
// ReSkin Domain Engine — Anti-Bypass Chat Filter (Phân hệ 5.2)
// Lọc & che số điện thoại (cả dạng chèn dấu, khoảng trắng, chữ số tiếng Việt) và link/
// từ khóa lôi kéo giao dịch ngoài sàn (Zalo, Facebook, Telegram, Instagram, URL...).
// Chạy tại Server Action trước khi ghi DB (0ms latency, thuần Regex).
// =====================================================================================

export const CHAT_MASK_PLACEHOLDER =
  '[Đã ẩn thông tin liên hệ để bảo vệ giao dịch]';

export type ChatFilterReason =
  | 'phone_number'
  | 'spelled_phone_number'
  | 'external_url'
  | 'off_platform_keyword';

export interface ChatFilterResult {
  readonly sanitized: string;
  readonly isFiltered: boolean;
  readonly matchedReasons: readonly ChatFilterReason[];
  readonly matchCount: number;
}

/**
 * SĐT Việt Nam dạng số (đầu 03/05/07/08/09 hoặc +84/84 theo sau bởi 3/5/7/8/9 và 8 chữ số),
 * cho phép chèn dấu chấm, gạch ngang, khoảng trắng, ngoặc, gạch chéo giữa các chữ số.
 */
const NUMERIC_VN_PHONE_REGEX =
  /(?<![\p{L}\d])(?:\+?84|0)[\s.\-_/()]*[35789](?:[\s.\-_/()]*\d){8}(?![\p{L}\d])/gu;

/**
 * URL đầy đủ hoặc tên miền trần phổ biến (.vn, .com, .net, .org, .me, .io, .gg, bit.ly, t.me...).
 */
const EXTERNAL_URL_REGEX =
  /(?:https?:\/\/|www\.)[^\s]+|(?<![\p{L}\d@])(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:vn|com|net|org|me|io|co|gg|ly|link|app|shop|store)(?:\/[^\s]*)?(?![\p{L}\d])/giu;

/**
 * Từ khóa nền tảng ngoài sàn (kể cả viết tắt / lách luật phổ biến tại Việt Nam).
 */
const OFF_PLATFORM_KEYWORD_REGEX =
  /(?<![\p{L}\d])(?:zalo|z\.a\.l\.o|z\s*a\s*l\s*o|zl|zép\s*lào|zep\s*lao|facebook|f\s*a\s*c\s*e\s*b\s*o\s*o\s*k|fb|f\.b|messenger|telegram|tele|instagram|insta|tiktok)(?![\p{L}\d])/giu;

/** Bảng ánh xạ chữ số tiếng Việt (có dấu & không dấu) sang ký tự số '0'..'9' */
const VIETNAMESE_DIGIT_MAP: ReadonlyMap<string, string> = new Map([
  ['0', '0'],
  ['không', '0'],
  ['khong', '0'],
  ['ko', '0'],
  ['o', '0'],
  ['1', '1'],
  ['một', '1'],
  ['mot', '1'],
  ['mốt', '1'],
  ['2', '2'],
  ['hai', '2'],
  ['3', '3'],
  ['ba', '3'],
  ['4', '4'],
  ['bốn', '4'],
  ['bon', '4'],
  ['tư', '4'],
  ['tu', '4'],
  ['5', '5'],
  ['năm', '5'],
  ['nam', '5'],
  ['lăm', '5'],
  ['lam', '5'],
  ['nhăm', '5'],
  ['6', '6'],
  ['sáu', '6'],
  ['sau', '6'],
  ['7', '7'],
  ['bảy', '7'],
  ['bay', '7'],
  ['bẩy', '7'],
  ['8', '8'],
  ['tám', '8'],
  ['tam', '8'],
  ['9', '9'],
  ['chín', '9'],
  ['chin', '9'],
]);

interface TokenSpan {
  readonly start: number;
  readonly end: number;
  readonly digits: string;
}

/** Chuyển 1 token thành chuỗi chữ số nếu nó là chữ số tiếng Việt hoặc dãy số thuần */
function tokenToDigits(rawToken: string): string | null {
  const lower = rawToken.toLowerCase();
  if (/^\d+$/.test(lower)) return lower;
  const mapped = VIETNAMESE_DIGIT_MAP.get(lower);
  return mapped ?? null;
}

function isValidVnPhoneDigits(digits: string): boolean {
  if (/^0[35789]\d{8}$/.test(digits)) return true;
  if (/^84[35789]\d{8}$/.test(digits)) return true;
  return false;
}

/**
 * Phát hiện và thay thế SĐT viết bằng chữ số tiếng Việt hoặc pha trộn số + chữ
 * (vd: "không chín một hai ba bốn năm sáu bảy tám", "0 chín 8 hai 123 456").
 */
function maskSpelledVietnamesePhones(text: string): { result: string; count: number } {
  const tokenRegex = /[\p{L}\d]+/gu;
  const tokens: { start: number; end: number; digits: string | null }[] = [];

  for (const match of text.matchAll(tokenRegex)) {
    const raw = match[0];
    const start = match.index ?? 0;
    tokens.push({
      start,
      end: start + raw.length,
      digits: tokenToDigits(raw),
    });
  }

  const spansToMask: { start: number; end: number }[] = [];
  let i = 0;

  while (i < tokens.length) {
    const first = tokens[i];
    if (!first || first.digits === null) {
      i += 1;
      continue;
    }

    // Thu thập chuỗi liên tiếp các token chữ số (chỉ ngăn bởi khoảng trắng / dấu câu nhẹ)
    const run: TokenSpan[] = [{ start: first.start, end: first.end, digits: first.digits }];
    let j = i + 1;
    while (j < tokens.length) {
      const prev = tokens[j - 1];
      const curr = tokens[j];
      if (!prev || !curr || curr.digits === null) break;

      const between = text.slice(prev.end, curr.start);
      if (!/^[\s.,\-_/()]+$/.test(between)) break;

      run.push({ start: curr.start, end: curr.end, digits: curr.digits });
      j += 1;
    }

    // Quét cửa sổ trượt trên chuỗi run để bắt đúng dãy 10–11 chữ số đầu mạng VN
    let matchedInRun = false;
    for (let s = 0; s < run.length; s += 1) {
      let acc = '';
      for (let e = s; e < run.length; e += 1) {
        const piece = run[e];
        if (!piece) break;
        acc += piece.digits;
        if (acc.length > 11) break;
        if ((acc.length === 10 || acc.length === 11) && isValidVnPhoneDigits(acc)) {
          const startSpan = run[s];
          if (startSpan) {
            spansToMask.push({ start: startSpan.start, end: piece.end });
            matchedInRun = true;
          }
          break;
        }
      }
      if (matchedInRun) break;
    }

    i = j;
  }

  if (spansToMask.length === 0) {
    return { result: text, count: 0 };
  }

  // Thay thế từ phải sang trái để giữ nguyên offset
  let out = text;
  for (let idx = spansToMask.length - 1; idx >= 0; idx -= 1) {
    const span = spansToMask[idx];
    if (!span) continue;
    out = out.slice(0, span.start) + CHAT_MASK_PLACEHOLDER + out.slice(span.end);
  }

  return { result: out, count: spansToMask.length };
}

/**
 * Lọc và che thông tin liên hệ / link ngoài sàn khỏi tin nhắn chat.
 */
export function sanitizeChatMessage(rawText: string): ChatFilterResult {
  const reasons = new Set<ChatFilterReason>();
  let matchCount = 0;
  let current = rawText;

  // 1. URL & tên miền ngoài
  current = current.replace(EXTERNAL_URL_REGEX, () => {
    reasons.add('external_url');
    matchCount += 1;
    return CHAT_MASK_PLACEHOLDER;
  });

  // 2. SĐT dạng số (kể cả chèn dấu chấm/gạch/khoảng trắng)
  current = current.replace(NUMERIC_VN_PHONE_REGEX, () => {
    reasons.add('phone_number');
    matchCount += 1;
    return CHAT_MASK_PLACEHOLDER;
  });

  // 3. SĐT viết bằng chữ số tiếng Việt hoặc pha trộn
  const spelled = maskSpelledVietnamesePhones(current);
  if (spelled.count > 0) {
    reasons.add('spelled_phone_number');
    matchCount += spelled.count;
    current = spelled.result;
  }

  // 4. Từ khóa lôi kéo sang nền tảng ngoài sàn
  current = current.replace(OFF_PLATFORM_KEYWORD_REGEX, () => {
    reasons.add('off_platform_keyword');
    matchCount += 1;
    return CHAT_MASK_PLACEHOLDER;
  });

  // Gộp các placeholder đứng sát nhau do lọc liên tiếp (vd: "zalo 0912345678") cho gọn gàng
  const escapedPlaceholder = CHAT_MASK_PLACEHOLDER.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const duplicatePlaceholderRegex = new RegExp(
    `(?:${escapedPlaceholder}[\\s:,-]*){2,}`,
    'g'
  );
  current = current.replace(duplicatePlaceholderRegex, `${CHAT_MASK_PLACEHOLDER} `).trim();

  return {
    sanitized: current,
    isFiltered: matchCount > 0,
    matchedReasons: Array.from(reasons),
    matchCount,
  };
}
