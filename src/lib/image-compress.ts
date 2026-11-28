// =====================================================================================
// ReSkin — Nén ảnh phía trình duyệt (HTML5 Canvas) tương thích cả iOS Safari & Android Chrome.
// - Thu nhỏ kích thước tối đa về 1600px (chiều dài/rộng), dung lượng < 1.5MB (tránh 413 Vercel).
// - Ưu tiên xuất WebP; nếu trình duyệt không hỗ trợ WebP (blob null hoặc type !== 'image/webp'
//   trên iOS WebKit) tự động fallback sang JPEG (image/jpeg, chất lượng khởi điểm 0.85).
// - Đọc kích thước ảnh bằng new Image() + URL.createObjectURL và giải phóng bộ nhớ sau khi vẽ.
// CHỈ gọi trong Client Component.
// =====================================================================================

export type SupportedOutputMime = 'image/webp' | 'image/jpeg';

export interface CompressImageOptions {
  /** Kích thước tối đa cho cả chiều rộng và chiều cao (mặc định 1600px). */
  readonly maxDimension?: number;
  /** Alias cũ tương thích ngược cho maxDimension. */
  readonly maxWidth?: number;
  /** Dung lượng mục tiêu tối đa tính theo byte (mặc định 1.4MB < 1.5MB). */
  readonly targetBytes?: number;
  readonly initialQuality?: number;
  readonly minQuality?: number;
}

export interface CompressedImage {
  readonly blob: Blob;
  readonly mimeType: SupportedOutputMime;
  readonly extension: 'webp' | 'jpg';
  readonly fileName: string;
  readonly width: number;
  readonly height: number;
  readonly sizeBytes: number;
  readonly originalBytes: number;
  readonly withinTarget: boolean;
}

const DEFAULTS = {
  maxDimension: 1600,
  targetBytes: 1_400_000, // < 1.5MB tránh lỗi 413 Payload Too Large trên Vercel
  initialQuality: 0.85,
  minQuality: 0.45,
} as const;

interface LoadedImageSource {
  readonly image: HTMLImageElement;
  readonly width: number;
  readonly height: number;
  readonly release: () => void;
}

/**
 * Đọc ảnh tương thích tối đa với iOS Safari / Chrome iPhone bằng `new Image()` + `URL.createObjectURL`,
 * chỉ giải phóng `URL.revokeObjectURL` sau khi đã vẽ xong lên canvas.
 */
function loadImageElement(file: Blob): Promise<LoadedImageSource> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    let released = false;
    const release = () => {
      if (!released) {
        released = true;
        URL.revokeObjectURL(objectUrl);
      }
    };

    const image = new Image();
    image.decoding = 'async';

    image.onload = () => {
      const width = image.naturalWidth || image.width;
      const height = image.naturalHeight || image.height;
      if (width <= 0 || height <= 0) {
        release();
        reject(new Error('Không đọc được kích thước ảnh.'));
        return;
      }
      resolve({ image, width, height, release });
    };

    image.onerror = () => {
      release();
      reject(new Error('Không đọc được ảnh. Hãy thử ảnh JPG/PNG/WebP khác.'));
    };

    image.src = objectUrl;
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: SupportedOutputMime,
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    try {
      canvas.toBlob(resolve, mimeType, quality);
    } catch {
      resolve(null);
    }
  });
}

function buildOutputFileName(file: File | Blob, ext: 'webp' | 'jpg'): string {
  const rawName = 'name' in file && typeof file.name === 'string' && file.name.trim()
    ? file.name.trim()
    : `reskin-photo-${Date.now()}`;
  const base = rawName.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 48) || 'photo';
  return `${base}.${ext}`;
}

function fitWithinMaxDimension(
  srcWidth: number,
  srcHeight: number,
  maxDimension: number
): { width: number; height: number } {
  const longest = Math.max(srcWidth, srcHeight);
  if (longest <= maxDimension) {
    return { width: srcWidth, height: srcHeight };
  }
  const scale = maxDimension / longest;
  return {
    width: Math.max(1, Math.round(srcWidth * scale)),
    height: Math.max(1, Math.round(srcHeight * scale)),
  };
}

/**
 * Nén và thu nhỏ ảnh phía trình duyệt (tối đa 1600px, < 1.5MB):
 * - Thử xuất WebP trước; nếu trình duyệt (iOS WebKit) trả về `null` hoặc `blob.type !== 'image/webp'`,
 *   tự động fallback sang `image/jpeg` (chất lượng 0.85) — không bao giờ ném lỗi không hỗ trợ WebP.
 */
export async function compressImageToWebp(
  file: File | Blob,
  options: CompressImageOptions = {}
): Promise<CompressedImage> {
  if (typeof document === 'undefined') {
    throw new Error('Tiện ích nén ảnh chỉ chạy được trên trình duyệt.');
  }
  if (file.type && !file.type.startsWith('image/')) {
    throw new Error('Tệp được chọn không phải là ảnh.');
  }

  const maxDimension = options.maxDimension ?? options.maxWidth ?? DEFAULTS.maxDimension;
  const targetBytes = options.targetBytes ?? DEFAULTS.targetBytes;
  const minQuality = options.minQuality ?? DEFAULTS.minQuality;
  const initialQuality = options.initialQuality ?? DEFAULTS.initialQuality;

  const loaded = await loadImageElement(file);

  try {
    let { width, height } = fitWithinMaxDimension(loaded.width, loaded.height, maxDimension);
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Trình duyệt không hỗ trợ Canvas để nén ảnh.');

    let activeMime: SupportedOutputMime = 'image/webp';
    let quality = initialQuality;
    let bestBlob: Blob | null = null;
    let bestMime: SupportedOutputMime = 'image/webp';

    const drawToCanvas = (w: number, h: number, fillWhiteBg: boolean) => {
      canvas.width = w;
      canvas.height = h;
      if (fillWhiteBg) {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, w, h);
      } else {
        ctx.clearRect(0, 0, w, h);
      }
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(loaded.image, 0, 0, w, h);
    };

    for (let resizeRound = 0; resizeRound < 4; resizeRound += 1) {
      drawToCanvas(width, height, activeMime === 'image/jpeg');

      for (let q = quality; q >= minQuality - 1e-6; q -= 0.1) {
        const clampedQ = Number(Math.max(minQuality, Math.min(0.95, q)).toFixed(2));
        let blob = await canvasToBlob(canvas, activeMime, clampedQ);

        // Nếu WebP không được hỗ trợ trên iOS WebKit (null hoặc trả về image/png) -> tự động chuyển sang JPEG 0.85
        if (activeMime === 'image/webp' && (!blob || blob.type !== 'image/webp')) {
          activeMime = 'image/jpeg';
          drawToCanvas(width, height, true);
          const jpegStartQ = Math.min(0.85, clampedQ);
          blob = await canvasToBlob(canvas, 'image/jpeg', jpegStartQ);
        }

        if (!blob) continue;

        const actualMime: SupportedOutputMime =
          blob.type === 'image/webp' ? 'image/webp' : 'image/jpeg';
        bestBlob = blob;
        bestMime = actualMime;

        if (blob.size <= targetBytes) {
          const ext = actualMime === 'image/webp' ? 'webp' : 'jpg';
          return {
            blob,
            mimeType: actualMime,
            extension: ext,
            fileName: buildOutputFileName(file, ext),
            width,
            height,
            sizeBytes: blob.size,
            originalBytes: file.size,
            withinTarget: true,
          };
        }
      }

      // Vẫn vượt dung lượng mục tiêu -> thu nhỏ thêm 20% mỗi vòng rồi nén lại
      width = Math.max(480, Math.round(width * 0.8));
      height = Math.max(1, Math.round((loaded.height * width) / loaded.width));
      quality = Math.min(0.75, quality);
    }

    if (!bestBlob) {
      throw new Error('Không thể xử lý ảnh trên thiết bị này. Vui lòng thử chọn ảnh khác.');
    }

    const ext = bestMime === 'image/webp' ? 'webp' : 'jpg';
    return {
      blob: bestBlob,
      mimeType: bestMime,
      extension: ext,
      fileName: buildOutputFileName(file, ext),
      width,
      height,
      sizeBytes: bestBlob.size,
      originalBytes: file.size,
      withinTarget: bestBlob.size <= targetBytes,
    };
  } finally {
    // Giải phóng URL.createObjectURL sau khi đã vẽ xong lên canvas
    loaded.release();
  }
}

/** Blob -> chuỗi base64 (không kèm tiền tố data:) để gửi qua Server Action */
export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Không đọc được dữ liệu ảnh.'));
    reader.onload = () => {
      const result = reader.result;
      if (typeof result !== 'string') {
        reject(new Error('Không đọc được dữ liệu ảnh.'));
        return;
      }
      const commaIndex = result.indexOf(',');
      resolve(commaIndex >= 0 ? result.slice(commaIndex + 1) : result);
    };
    reader.readAsDataURL(blob);
  });
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
