import fs from 'node:fs';
import path from 'node:path';

// =====================================================================================
// ReSkin Knowledge Retriever & Vietnamese Shorthand / Teencode Expander (120+ mappings)
// - Giải mã đầy đủ từ viết tắt & teencode tiếng Việt TRƯỚC khi chấm điểm `tu_khoa`
//   trên các tệp `.md` trong `src/data/` (01 -> 09) và TRƯỚC khi lọc sản phẩm.
// - Hỗ trợ so khớp đồng thời cả bản tiếng Việt có dấu lẫn không dấu (normalize('NFD')).
// =====================================================================================

export interface KnowledgeDocument {
  readonly fileName: string;
  readonly topic: string;
  readonly keywords: readonly string[];
  readonly keywordsAscii: readonly string[];
  readonly content: string;
  readonly headingsAscii: string;
}

export interface RetrievedKnowledge {
  readonly rawQuery: string;
  readonly expandedQuery: string;
  readonly normalizedQuery: string;
  readonly matchedFiles: readonly string[];
  readonly combinedText: string;
}

/** Bỏ dấu tiếng Việt chuẩn NFD + chuyển đ/Đ -> d để đối chiếu cả câu gõ không dấu. */
export function stripVietnameseDiacritics(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
}

/**
 * Cụm từ viết tắt & ngữ cảnh đặc thù nhiều từ — ưu tiên giải mã trước khi thay từng từ đơn.
 * (Giúp xử lý chính xác các từ đa nghĩa như `bn`, `dk`, `dt`, `h`, `bh`, `cồn`, `2`).
 */
const MULTI_WORD_SHORTHAND: readonly (readonly [RegExp, string])[] = [
  // Chào hỏi / cảm ơn / trạng từ ghép
  [/(?<![\p{L}\p{N}_])sao\s+[vz](?![\p{L}\p{N}_])/gu, 'sao vậy'],
  [/(?<![\p{L}\p{N}_])vậy\s+à(?![\p{L}\p{N}_])/gu, 'vậy'],
  [/(?<![\p{L}\p{N}_])(?:đâu|dau)\s+r(?![\p{L}\p{N}_])/gu, 'đâu rồi'],
  [/(?<![\p{L}\p{N}_])trc\s+(?:đó|do)(?![\p{L}\p{N}_])/gu, 'trước đó'],
  [/(?<![\p{L}\p{N}_])sau\s+(?:này|nay)(?![\p{L}\p{N}_])/gu, 'sau'],
  [/(?<![\p{L}\p{N}_])như\s+thế\s+nao(?![\p{L}\p{N}_])/gu, 'như thế nào'],
  [/(?<![\p{L}\p{N}_])nhu\s+the\s+nao(?![\p{L}\p{N}_])/gu, 'như thế nào'],
  [/(?<![\p{L}\p{N}_])khi\s+nao(?![\p{L}\p{N}_])/gu, 'bao giờ'],
  [/(?<![\p{L}\p{N}_])bây\s+h(?![\p{L}\p{N}_])/gu, 'bây giờ'],
  [/(?<![\p{L}\p{N}_])bay\s+h(?![\p{L}\p{N}_])/gu, 'bây giờ'],
  [/(?<![\p{L}\p{N}_])mấy\s+h(?![\p{L}\p{N}_])/gu, 'mấy giờ'],
  [/(?<![\p{L}\p{N}_])24\s*h(?![\p{L}\p{N}_])/gu, '24 giờ'],
  [/(?<![\p{L}\p{N}_])cảm\s+on(?![\p{L}\p{N}_])/gu, 'cảm ơn'],
  [/(?<![\p{L}\p{N}_])cam\s+on(?![\p{L}\p{N}_])/gu, 'cảm ơn'],
  [/(?<![\p{L}\p{N}_])cám\s+ơn(?![\p{L}\p{N}_])/gu, 'cảm ơn'],
  [/(?<![\p{L}\p{N}_])hế\s+lô(?![\p{L}\p{N}_])/gu, 'xin chào'],
  [/(?<![\p{L}\p{N}_])hê\s+lô(?![\p{L}\p{N}_])/gu, 'xin chào'],
  [/(?<![\p{L}\p{N}_])kích\s+ung(?![\p{L}\p{N}_])/gu, 'kích ứng'],
  [/(?<![\p{L}\p{N}_])kich\s+ung(?![\p{L}\p{N}_])/gu, 'kích ứng'],
  [/(?<![\p{L}\p{N}_])pha\s+ke(?![\p{L}\p{N}_])/gu, 'hàng giả'],
  [/(?<![\p{L}\p{N}_])free\s+ship(?![\p{L}\p{N}_])/gu, 'miễn phí vận chuyển'],
  [/(?<![\p{L}\p{N}_])giao\s+dịch\s+ngoài(?![\p{L}\p{N}_])/gu, 'giao dịch ngoài'],
  [/(?<![\p{L}\p{N}_])tẩy\s+da\s+chết(?![\p{L}\p{N}_])/gu, 'tẩy tế bào chết'],
  // Phân biệt `bn` trong ngữ cảnh xưng hô ("bn ơi", "bn là ai", "bn giúp") vs hỏi giá ("giá bn")
  [/(?<![\p{L}\p{N}_])bn(?=\s+(?:ơi|oi|là|la|giúp|giup|có|co|cho|tư|tu|check|soi|biết|biet|làm|lam|lm))/gu, 'bạn'],
  // Phân biệt `dk` khi nói về da ("cho dk", "da dk", "loại da dk", "mình dk") -> "da khô"
  [/(?<![\p{L}\p{N}_])(cho|da|loại da|loai da|mình|mik|mk|tui)\s+dk(?![\p{L}\p{N}_])/gu, '$1 da khô'],
  // Chuẩn hóa `cồn` đứng độc lập (không kèm "béo" hay "khô") -> `cồn khô`
  [/(?<![\p{L}\p{N}_])cồn(?!\s+(?:khô|kho|béo|beo|y\s+tế))(?![\p{L}\p{N}_])/gu, 'cồn khô'],
];

/**
 * Từ điển 130+ từ viết tắt & teencode tiếng Việt chuẩn hóa (khớp theo ranh giới từ Unicode
 * nên KHÔNG làm hỏng từ hợp lệ như `150k`, `vitamin`, `bha`, `aha`, `spf`).
 */
export const VIETNAMESE_SHORTHAND_MAP: Readonly<Record<string, string>> = {
  // --- 1. Đại từ, từ để hỏi & trạng từ giao tiếp (58 từ) ---
  j: 'gì',
  gj: 'gì',
  zi: 'gì',
  zì: 'gì',
  ntn: 'như thế nào',
  tn: 'như thế nào',
  tnao: 'như thế nào',
  lsao: 'làm sao',
  v: 'vậy',
  z: 'vậy',
  zậy: 'vậy',
  vại: 'vậy',
  mik: 'mình',
  mk: 'mình',
  m: 'mình',
  tui: 'mình',
  t: 'mình',
  b: 'bạn',
  cậu: 'bạn',
  bn: 'bao nhiêu',
  bnh: 'bao nhiêu',
  bnhiu: 'bao nhiêu',
  nhiu: 'nhiều',
  nhìu: 'nhiều',
  bh: 'bao giờ',
  r: 'rồi',
  òi: 'rồi',
  rùi: 'rồi',
  cx: 'cũng',
  cug: 'cũng',
  vs: 'với',
  vơi: 'với',
  lm: 'làm',
  lam: 'làm',
  bik: 'biết',
  bt: 'biết',
  bít: 'biết',
  bit: 'biết',
  đag: 'đang',
  dag: 'đang',
  dg: 'đang',
  dang: 'đang',
  trc: 'trước',
  ko: 'không',
  k: 'không',
  kh: 'không',
  kg: 'không',
  hk: 'không',
  k0: 'không',
  hok: 'không',
  hem: 'không',
  khum: 'không',
  dc: 'được',
  đc: 'được',
  dk: 'được',
  đk: 'được',
  chx: 'chưa',
  ng: 'người',
  ngta: 'người ta',
  mn: 'mọi người',
  mng: 'mọi người',
  tks: 'cảm ơn',
  thanks: 'cảm ơn',
  thank: 'cảm ơn',
  thx: 'cảm ơn',
  ty: 'cảm ơn',
  hi: 'xin chào',
  hello: 'xin chào',
  helo: 'xin chào',
  hilo: 'xin chào',
  ib: 'nhắn tin',
  inb: 'nhắn tin',
  nt: 'nhắn tin',
  rep: 'trả lời',
  tl: 'trả lời',
  oke: 'đồng ý',
  okla: 'đồng ý',
  okie: 'đồng ý',
  oki: 'đồng ý',
  okela: 'đồng ý',
  mún: 'muốn',
  mun: 'muốn',
  thík: 'thích',
  thik: 'thích',
  thix: 'thích',
  lun: 'luôn',
  wa: 'quá',
  wá: 'quá',
  qá: 'quá',
  h: 'giờ',

  // --- 2. Thuật ngữ Mỹ phẩm, Thành phần & Chăm sóc da (34 từ) ---
  sp: 'sản phẩm',
  sanpham: 'sản phẩm',
  mp: 'mỹ phẩm',
  mypham: 'mỹ phẩm',
  kcn: 'kem chống nắng',
  chongnang: 'kem chống nắng',
  srm: 'sữa rửa mặt',
  ruamat: 'sữa rửa mặt',
  tbc: 'tẩy tế bào chết',
  tdc: 'tẩy tế bào chết',
  ttbc: 'tẩy tế bào chết',
  kd: 'kem dưỡng ẩm',
  kda: 'kem dưỡng ẩm',
  kduong: 'kem dưỡng ẩm',
  tt: 'tẩy trang',
  ntt: 'tẩy trang',
  toner: 'nước cân bằng',
  ncb: 'nước cân bằng',
  sr: 'serum',
  srum: 'serum',
  tp: 'thành phần',
  tphan: 'thành phần',
  btp: 'bảng thành phần',
  hsd: 'hạn sử dụng',
  exp: 'hạn sử dụng',
  nsx: 'ngày sản xuất',
  mfg: 'ngày sản xuất',
  pao: 'hạn mở nắp',
  sz: 'dung tích',
  dt: 'dung tích',
  dd: 'da dầu',
  dhh: 'da hỗn hợp',
  dnc: 'da nhạy cảm',
  ka: 'kích ứng',
  hl: 'hương liệu',

  // --- 3. Thuật ngữ Giao dịch, Thanh toán & Vận chuyển trên ReSkin (38 từ) ---
  pass: 'bán lại',
  pas: 'bán lại',
  '2hand': 'đồ đã qua sử dụng',
  secondhand: 'đồ đã qua sử dụng',
  auth: 'chính hãng',
  au: 'chính hãng',
  real: 'chính hãng',
  fake: 'hàng giả',
  phake: 'hàng giả',
  rep11: 'hàng giả',
  bill: 'hóa đơn',
  hd: 'hóa đơn',
  hđ: 'hóa đơn',
  ck: 'chuyển khoản',
  chuyenkhoan: 'chuyển khoản',
  stk: 'số tài khoản',
  sdt: 'số điện thoại',
  sđt: 'số điện thoại',
  ship: 'vận chuyển',
  freeship: 'miễn phí vận chuyển',
  fs: 'miễn phí vận chuyển',
  fship: 'miễn phí vận chuyển',
  gd: 'giao dịch',
  gdtt: 'giao dịch trực tiếp',
  gtt: 'giao dịch trực tiếp',
  qr: 'quét mã qr',
  vc: 'mã giảm giá',
  vch: 'mã giảm giá',
  bom: 'bom hàng',
  ftu: 'đại học ngoại thương',
  cg: 'cầu giấy',
  đđ: 'đống đa',
  sv: 'sinh viên',
  ss: 'so sánh',
  sosanh: 'so sánh',
  tg: 'trả giá',
  tragia: 'trả giá',
  mc: 'mặc cả',
  kn: 'khiếu nại',
  khieunai: 'khiếu nại',
  tv: 'tư vấn',
  tuvan: 'tư vấn',
  ktra: 'kiểm tra',
  kt: 'kiểm tra',
  rv: 'đánh giá',
  zl: 'zalo',
  tk: 'tài khoản',
  mkhau: 'mật khẩu',
  in4: 'thông tin',
};

/**
 * Chuẩn hóa tiền xử lý: chuyển về chữ thường và giải mã chính xác 130+ từ viết tắt/teencode
 * theo ranh giới từ Unicode để không làm hỏng từ hợp lệ (vd: `150k`, `2 món`, `bha`, `vitamin`).
 */
export function expandVietnameseShorthand(rawQuery: string): string {
  let text = rawQuery.trim().toLowerCase();
  if (!text) return '';

  // Teencode "2" (= hi / xin chào) chỉ khi đứng làm lời chào ("2", "2 bạn", "2 shop", "2 mn")
  if (/^2(?:[\s,!?.]+(?:bạn|ban|shop|mn|mng|mọi người|moi nguoi|ad|admin|reskin))?[\s!?.]*$/iu.test(text)) {
    text = text.replace(/^2/, 'xin chào');
  }

  for (const [pattern, replacement] of MULTI_WORD_SHORTHAND) {
    text = text.replace(pattern, replacement);
  }

  // Tách token chữ+số Unicode và thay thế từng từ khớp chính xác
  text = text.replace(/[\p{L}\p{N}]+/gu, (token) => {
    const mapped = VIETNAMESE_SHORTHAND_MAP[token];
    return mapped ?? token;
  });

  return text.replace(/\s{2,}/g, ' ').trim();
}

function parseFrontmatter(raw: string): {
  topic: string;
  keywords: string[];
  body: string;
} | null {
  const normalized = raw.replace(/\r\n/g, '\n');
  const match = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(normalized);
  if (!match) return null;

  const header = match[1] ?? '';
  let body = (match[2] ?? '').trim();

  // Bỏ mục bảng từ điển viết tắt (PHẦN 6) khỏi ngữ cảnh LLM để tiết kiệm token vì code đã giải mã sẵn
  const dictSectionIdx = body.indexOf('## PHẦN 6: TỪ ĐIỂN');
  if (dictSectionIdx > 0) {
    body = body.slice(0, dictSectionIdx).trim();
  }

  const topicMatch = /^chu_de:\s*(.+)$/m.exec(header);
  const topic = (topicMatch?.[1] ?? '').trim();

  let keywords: string[] = [];
  const inlineKwMatch = /^tu_khoa:\s*\[([^\]]*)\]/m.exec(header);
  if (inlineKwMatch?.[1] !== undefined) {
    keywords = inlineKwMatch[1]
      .split(',')
      .map((k) => k.trim().replace(/^["']|["']$/g, ''))
      .filter((k) => k.length > 0);
  } else {
    const blockMatch = /^tu_khoa:\s*\n((?:\s*-\s*.+\n?)+)/m.exec(header);
    if (blockMatch?.[1]) {
      keywords = blockMatch[1]
        .split('\n')
        .map((line) => line.replace(/^\s*-\s*/, '').trim().replace(/^["']|["']$/g, ''))
        .filter((k) => k.length > 0);
    }
  }

  if (keywords.length === 0) return null;
  return { topic, keywords, body };
}

let cachedDocs: readonly KnowledgeDocument[] | null = null;

/** Nạp toàn bộ tệp `.md` có frontmatter `tu_khoa` trong `src/data/` (gồm cả `01` đến `09`). */
export function loadKnowledgeDocuments(): readonly KnowledgeDocument[] {
  if (cachedDocs !== null) return cachedDocs;

  const dataDir = path.join(process.cwd(), 'src/data');
  try {
    const files = fs
      .readdirSync(dataDir)
      .filter((name) => name.endsWith('.md'))
      .sort((a, b) => a.localeCompare(b));

    const docs: KnowledgeDocument[] = [];
    for (const fileName of files) {
      const fullPath = path.join(dataDir, fileName);
      const raw = fs.readFileSync(fullPath, 'utf-8');
      const parsed = parseFrontmatter(raw);
      if (!parsed) continue;

      const headings = parsed.body
        .split('\n')
        .filter((line) => /^#{1,3}\s+/.test(line))
        .join(' ');

      docs.push({
        fileName,
        topic: parsed.topic,
        keywords: parsed.keywords.map((k) => k.toLowerCase()),
        keywordsAscii: parsed.keywords.map((k) => stripVietnameseDiacritics(k.toLowerCase())),
        content: parsed.body,
        headingsAscii: stripVietnameseDiacritics(`${parsed.topic} ${headings}`.toLowerCase()),
      });
    }

    cachedDocs = docs;
    return cachedDocs;
  } catch {
    cachedDocs = [];
    return cachedDocs;
  }
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function containsWholePhrase(haystack: string, needle: string): boolean {
  if (!needle) return false;
  const regex = new RegExp(`(?<![\\p{L}\\p{N}_])${escapeRegExp(needle)}(?![\\p{L}\\p{N}_])`, 'u');
  return regex.test(haystack);
}

/**
 * Truy xuất các tài liệu kiến thức phù hợp nhất từ `src/data/*.md`:
 * - Giải mã 130+ từ viết tắt bằng `expandVietnameseShorthand` TRƯỚC khi chấm điểm `tu_khoa`.
 * - So khớp song song cả bản tiếng Việt có dấu lẫn bản bỏ dấu NFD.
 */
export function retrieveRelevantKnowledge(
  rawQuery: string,
  options?: { readonly maxDocs?: number }
): RetrievedKnowledge {
  const maxDocs = options?.maxDocs ?? 3;
  const rawLower = rawQuery.trim().toLowerCase();
  const expandedQuery = expandVietnameseShorthand(rawQuery);
  const rawAscii = stripVietnameseDiacritics(rawLower);
  const normalizedQuery = stripVietnameseDiacritics(expandedQuery);

  const docs = loadKnowledgeDocuments();
  if (docs.length === 0) {
    return {
      rawQuery,
      expandedQuery,
      normalizedQuery,
      matchedFiles: [],
      combinedText: '',
    };
  }

  const meaningfulTokens = Array.from(
    new Set(normalizedQuery.split(/[^a-z0-9]+/).filter((t) => t.length >= 2))
  );

  const scored = docs.map((doc) => {
    let score = 0;

    for (let i = 0; i < doc.keywords.length; i += 1) {
      const kw = doc.keywords[i] ?? '';
      const kwAscii = doc.keywordsAscii[i] ?? '';
      const wordBonus = kwAscii.split(/\s+/).length * 2;

      if (containsWholePhrase(expandedQuery, kw) || containsWholePhrase(rawLower, kw)) {
        score += 12 + wordBonus;
      } else if (
        containsWholePhrase(normalizedQuery, kwAscii) ||
        containsWholePhrase(rawAscii, kwAscii)
      ) {
        score += 10 + wordBonus;
      }
    }

    for (const token of meaningfulTokens) {
      if (containsWholePhrase(doc.headingsAscii, token)) {
        score += 2;
      }
    }

    return { doc, score };
  });

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.doc.fileName.localeCompare(b.doc.fileName);
  });

  const matched = scored.filter((item) => item.score > 0).slice(0, maxDocs);

  const selected =
    matched.length > 0
      ? matched.map((m) => m.doc)
      : docs.filter((d) => d.fileName.startsWith('09-') || d.fileName.startsWith('01-'));

  const combinedText = selected
    .map((d) => `[Tài liệu: ${d.fileName} — ${d.topic}]\n${d.content}`)
    .join('\n\n---\n\n');

  return {
    rawQuery,
    expandedQuery,
    normalizedQuery,
    matchedFiles: selected.map((d) => d.fileName),
    combinedText,
  };
}
