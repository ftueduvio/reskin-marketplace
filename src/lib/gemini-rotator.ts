import 'server-only';

// =====================================================================================
// ReSkin — Gemini API Key Round-Robin Rotator & Model Failover
// - Đọc danh sách khóa từ process.env.GEMINI_API_KEYS (phân tách dấu phẩy, trim, chấp
//   nhận cả định dạng AQ. và AIzaSy), gộp thêm process.env.GEMINI_API_KEY nếu chưa trùng.
// - Xoay vòng Round-Robin qua các khóa; tự động chuyển sang khóa kế tiếp khi gặp 429/403/503.
// - Ưu tiên model "gemini-4-hydrogen", dự phòng "gemini-3.5-flash-lite".
// - Tuyệt đối không ghi log hoặc trả giá trị khóa API ra client.
// =====================================================================================

export const DEFAULT_GEMINI_MODELS = [
  'gemini-4-hydrogen',
  'gemini-3.5-flash-lite',
] as const;

const ROTATABLE_HTTP_STATUSES = new Set([403, 429, 503]);

interface RotatorState {
  cursor: number;
  /** Lưu mốc thời gian hết tạm nghỉ (ms) cho từng chỉ số khóa khi bị 429/403/503 */
  cooldownUntil: Map<string, number>;
}

const GLOBAL_KEY = '__reskinGeminiRotatorState_v1';

type GlobalWithRotator = typeof globalThis & {
  [GLOBAL_KEY]?: RotatorState;
};

function getRotatorState(): RotatorState {
  const g = globalThis as GlobalWithRotator;
  if (!g[GLOBAL_KEY]) {
    g[GLOBAL_KEY] = {
      cursor: 0,
      cooldownUntil: new Map<string, number>(),
    };
  }
  return g[GLOBAL_KEY];
}

function isUsableApiKey(raw: string): boolean {
  const key = raw.trim();
  if (key.length < 10) return false;
  if (/your[-_]|changeme|placeholder|example/i.test(key)) return false;
  // Chấp nhận rõ ràng các định dạng AQ. / AIzaSy cũng như khóa API chuẩn không chứa khoảng trắng
  if (/\s/.test(key)) return false;
  return key.startsWith('AQ.') || key.startsWith('AIzaSy') || key.length >= 20;
}

/** Trích xuất danh sách khóa Gemini hợp lệ (không trùng lặp) từ GEMINI_API_KEYS + GEMINI_API_KEY */
export function getConfiguredGeminiKeys(): string[] {
  const rawList: string[] = [];

  const multi = process.env.GEMINI_API_KEYS;
  if (multi) {
    for (const piece of multi.split(',')) {
      rawList.push(piece.trim());
    }
  }

  const single = process.env.GEMINI_API_KEY;
  if (single) {
    rawList.push(single.trim());
  }

  const seen = new Set<string>();
  const keys: string[] = [];
  for (const item of rawList) {
    if (!isUsableApiKey(item) || seen.has(item)) continue;
    seen.add(item);
    keys.push(item);
  }

  return keys;
}

export function hasGeminiApiKeys(): boolean {
  return getConfiguredGeminiKeys().length > 0;
}

function resolveModelChain(overrideModels?: readonly string[]): string[] {
  const list: string[] = [];
  if (overrideModels && overrideModels.length > 0) {
    list.push(...overrideModels);
  } else {
    const envModel = process.env.GEMINI_MODEL?.trim();
    if (envModel) list.push(envModel);
    list.push(...DEFAULT_GEMINI_MODELS);
  }
  return Array.from(new Set(list.filter(Boolean)));
}

/** Sắp xếp thứ tự thử khóa theo Round-Robin, ưu tiên khóa chưa bị cooldown */
function pickRoundRobinOrder(keys: readonly string[]): number[] {
  const state = getRotatorState();
  const count = keys.length;
  if (count === 0) return [];

  const start = state.cursor % count;
  state.cursor = (start + 1) % count;

  const now = Date.now();
  const ready: number[] = [];
  const cooling: number[] = [];

  for (let offset = 0; offset < count; offset += 1) {
    const idx = (start + offset) % count;
    const key = keys[idx];
    if (!key) continue;
    const until = state.cooldownUntil.get(key) ?? 0;
    if (until > now) {
      cooling.push(idx);
    } else {
      ready.push(idx);
    }
  }

  return [...ready, ...cooling];
}

function markKeyCooldown(key: string, status: number): void {
  const state = getRotatorState();
  const durationMs = status === 403 ? 5 * 60_000 : 60_000;
  state.cooldownUntil.set(key, Date.now() + durationMs);
}

export interface GeminiGenerateContentParams {
  readonly body: Record<string, unknown>;
  readonly timeoutMs?: number;
  readonly models?: readonly string[];
}

export type GeminiGenerateContentResult =
  | {
      readonly ok: true;
      readonly data: unknown;
      readonly model: string;
      readonly keyIndex: number;
    }
  | {
      readonly ok: false;
      readonly error: string;
      readonly status?: number;
    };

/**
 * Gọi Gemini generateContent với Round-Robin API Keys & tự động failover khi gặp 429/403/503.
 */
export async function callGeminiGenerateContent(
  params: GeminiGenerateContentParams
): Promise<GeminiGenerateContentResult> {
  const keys = getConfiguredGeminiKeys();
  if (keys.length === 0) {
    return {
      ok: false,
      error: 'Chưa cấu hình GEMINI_API_KEYS hoặc GEMINI_API_KEY trên máy chủ.',
    };
  }

  const models = resolveModelChain(params.models);
  const timeoutMs = params.timeoutMs ?? 18_000;
  let lastStatus: number | undefined;

  for (const model of models) {
    const order = pickRoundRobinOrder(keys);

    for (const keyIndex of order) {
      const apiKey = keys[keyIndex];
      if (!apiKey) continue;

      try {
        const response = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-goog-api-key': apiKey,
            },
            body: JSON.stringify(params.body),
            signal: AbortSignal.timeout(timeoutMs),
            cache: 'no-store',
          }
        );

        if (response.ok) {
          const data: unknown = await response.json();
          return { ok: true, data, model, keyIndex };
        }

        lastStatus = response.status;

        if (ROTATABLE_HTTP_STATUSES.has(response.status)) {
          markKeyCooldown(apiKey, response.status);
          continue; // Xoay sang khóa kế tiếp ngay lập tức
        }

        // Model không tồn tại / không hỗ trợ trên endpoint (404 / 400) -> chuyển sang model dự phòng
        if (response.status === 404 || response.status === 400) {
          break;
        }

        // Các lỗi 5xx khác -> thử khóa kế tiếp
        if (response.status >= 500) {
          markKeyCooldown(apiKey, 503);
          continue;
        }

        break;
      } catch {
        // Timeout hoặc lỗi mạng tạm thời -> xoay sang khóa kế tiếp
        lastStatus = 503;
        continue;
      }
    }
  }

  return {
    ok: false,
    status: lastStatus,
    error: lastStatus
      ? `Dịch vụ AI đang quá tải hoặc tạm giới hạn (HTTP ${lastStatus}). Vui lòng thử lại sau.`
      : 'Không thể kết nối dịch vụ Gemini AI lúc này.',
  };
}
