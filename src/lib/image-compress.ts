// =====================================================================================
// ReSkin — Nén ảnh phía trình duyệt (HTML5 Canvas) sang WebP trước khi upload Supabase Storage.
// Mục tiêu: chiều rộng tối đa 1200px, dung lượng < 300KB. CHỈ gọi trong Client Component.
// =====================================================================================

export interface CompressImageOptions {
  readonly maxWidth?: number;
  readonly targetBytes?: number;
  readonly initialQuality?: number;
  readonly minQuality?: number;
}

export interface CompressedImage {
  readonly blob: Blob;
  readonly mimeType: 'image/webp';
  readonly width: number;
  readonly height: number;
  readonly sizeBytes: number;
  readonly originalBytes: number;
  readonly withinTarget: boolean;
}

const DEFAULTS = {
  maxWidth: 1200,
  targetBytes: 300 * 1024,
  initialQuality: 0.85,
  minQuality: 0.4,
} as const;

async function loadBitmap(file: Blob): Promise<{ source: CanvasImageSource; width: number; height: number; release: () => void }> {
  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(file);
    return { source: bitmap, width: bitmap.width, height: bitmap.height, release: () => bitmap.close() };
  }
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.decoding = 'async';
    image.src = url;
    await image.decode();
    return { source: image, width: image.naturalWidth, height: image.naturalHeight, release: () => undefined };
  } finally {
    URL.revokeObjectURL(url);
  }
}

function canvasToBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', quality));
}

/**
 * Nén ảnh về WebP: thu nhỏ theo chiều rộng tối đa, rồi hạ dần chất lượng (và kích thước nếu cần)
 * cho tới khi < targetBytes. Ném Error tiếng Việt nếu trình duyệt không hỗ trợ.
 */
export async function compressImageToWebp(
  file: File | Blob,
  options: CompressImageOptions = {}
): Promise<CompressedImage> {
  if (typeof document === 'undefined') {
    throw new Error('Tiện ích nén ảnh chỉ chạy được trên trình duyệt.');
  }
  if (!file.type.startsWith('image/')) {
    throw new Error('Tệp được chọn không phải là ảnh.');
  }

  const maxWidth = options.maxWidth ?? DEFAULTS.maxWidth;
  const targetBytes = options.targetBytes ?? DEFAULTS.targetBytes;
  const minQuality = options.minQuality ?? DEFAULTS.minQuality;
  let quality = options.initialQuality ?? DEFAULTS.initialQuality;

  let bitmap: Awaited<ReturnType<typeof loadBitmap>>;
  try {
    bitmap = await loadBitmap(file);
  } catch {
    throw new Error('Không đọc được ảnh. Hãy thử ảnh JPG/PNG/WebP khác.');
  }

  try {
    let width = Math.min(bitmap.width, maxWidth);
    let height = Math.max(1, Math.round((bitmap.height * width) / bitmap.width));
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Trình duyệt không hỗ trợ Canvas để nén ảnh.');

    let best: Blob | null = null;

    for (let resizeRound = 0; resizeRound < 4; resizeRound += 1) {
      canvas.width = width;
      canvas.height = height;
      ctx.clearRect(0, 0, width, height);
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(bitmap.source, 0, 0, width, height);

      for (let q = quality; q >= minQuality - 1e-6; q -= 0.1) {
        const blob = await canvasToBlob(canvas, Number(q.toFixed(2)));
        if (!blob || blob.type !== 'image/webp') {
          throw new Error('Trình duyệt không hỗ trợ xuất ảnh WebP. Vui lòng dùng Chrome/Edge/Firefox/Safari mới.');
        }
        best = blob;
        if (blob.size <= targetBytes) {
          return {
            blob,
            mimeType: 'image/webp',
            width,
            height,
            sizeBytes: blob.size,
            originalBytes: file.size,
            withinTarget: true,
          };
        }
      }

      // Vẫn lớn hơn mục tiêu ở chất lượng tối thiểu -> thu nhỏ thêm 15% rồi thử lại
      width = Math.max(320, Math.round(width * 0.85));
      height = Math.max(1, Math.round((bitmap.height * width) / bitmap.width));
      quality = Math.min(0.7, quality);
    }

    if (!best) throw new Error('Nén ảnh thất bại. Vui lòng thử ảnh khác.');
    return {
      blob: best,
      mimeType: 'image/webp',
      width,
      height,
      sizeBytes: best.size,
      originalBytes: file.size,
      withinTarget: best.size <= targetBytes,
    };
  } finally {
    bitmap.release();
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
