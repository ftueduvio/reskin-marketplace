'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  Camera,
  Flashlight,
  FlashlightOff,
  ImageUp,
  LoaderCircle,
  RefreshCw,
  ScanBarcode,
  ShieldAlert,
  X,
} from 'lucide-react';
import type { Html5Qrcode } from 'html5-qrcode';
import { cn } from '@/lib/utils';

export interface BarcodeScannerModalProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly onDecoded: (code: string) => void;
}

type CameraPhase = 'starting' | 'scanning' | 'file-scanning' | 'error';

/** Bắt buộc gắn playsInline lên thẻ <video> do html5-qrcode tạo ra để chạy mượt trên Safari iPhone. */
function enforceInlineVideo(container: HTMLElement | null): void {
  if (!container) return;
  const videos = container.querySelectorAll('video');
  videos.forEach((video) => {
    video.setAttribute('playsinline', 'true');
    video.setAttribute('webkit-playsinline', 'true');
    video.playsInline = true;
    video.muted = true;
    video.style.width = '100%';
    video.style.height = '100%';
    video.style.objectFit = 'cover';
  });
}

function stopLingeringMediaTracks(container: HTMLElement | null): void {
  if (!container) return;
  const videos = container.querySelectorAll('video');
  videos.forEach((video) => {
    const stream = video.srcObject;
    if (stream instanceof MediaStream) {
      stream.getTracks().forEach((track) => track.stop());
    }
    video.srcObject = null;
  });
}

function mapCameraError(err: unknown): string {
  if (typeof window !== 'undefined') {
    const isLocal =
      window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
    if (!window.isSecureContext && !isLocal) {
      return 'Trình duyệt chặn mở camera trên kết nối http://. Vui lòng truy cập trang qua https:// để dùng camera trực tiếp, hoặc bấm "Tải ảnh chụp mã vạch lên" ở bên dưới.';
    }
  }

  const msg = err instanceof Error ? `${err.name}: ${err.message}` : String(err ?? '');
  if (/NotAllowedError|PermissionDenied|denied/i.test(msg)) {
    return 'Chưa được cấp quyền Camera. Trên Safari (iPhone) hoặc Chrome (Android), hãy bấm biểu tượng ổ khóa/AA trên thanh địa chỉ → Cho phép Camera rồi thử lại.';
  }
  if (/NotFoundError|DevicesNotFound|Requested device not found/i.test(msg)) {
    return 'Không tìm thấy camera sau trên thiết bị này. Bạn có thể bấm "Tải ảnh chụp mã vạch lên" để quét từ ảnh có sẵn.';
  }
  if (/NotReadableError|TrackStartError/i.test(msg)) {
    return 'Camera đang được ứng dụng khác sử dụng. Hãy đóng ứng dụng đó rồi bấm "Mở lại Camera".';
  }
  return 'Không thể khởi động camera lúc này. Hãy kiểm tra quyền truy cập camera (cần kết nối https://) hoặc dùng "Tải ảnh chụp mã vạch lên".';
}

export function BarcodeScannerModal({ open, onClose, onDecoded }: BarcodeScannerModalProps) {
  const reactId = useId().replace(/:/g, '');
  const readerId = `reskin-barcode-reader-${reactId}`;

  const [phase, setPhase] = useState<CameraPhase>('starting');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const handledRef = useRef(false);
  const mountedRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const stopAndCleanup = useCallback(async () => {
    const scanner = scannerRef.current;
    const container = typeof document !== 'undefined' ? document.getElementById(readerId) : null;

    if (scanner) {
      try {
        if (scanner.isScanning) {
          await scanner.stop();
        }
      } catch {
        // Bỏ qua lỗi khi camera đã dừng từ trước
      }
      try {
        scanner.clear();
      } catch {
        // Bỏ qua nếu DOM đã unmount
      }
      scannerRef.current = null;
    }

    stopLingeringMediaTracks(container);
    setTorchSupported(false);
    setTorchOn(false);
  }, [readerId]);

  const handleClose = useCallback(() => {
    void stopAndCleanup().finally(() => {
      onClose();
    });
  }, [onClose, stopAndCleanup]);

  const startLiveCamera = useCallback(async () => {
    if (!mountedRef.current) return;
    handledRef.current = false;
    setErrorMessage(null);
    setPhase('starting');

    if (typeof window !== 'undefined') {
      const isLocal =
        window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
      if (!window.isSecureContext && !isLocal) {
        setPhase('error');
        setErrorMessage(
          'Trình duyệt di động chỉ cho phép mở Camera trên kết nối bảo mật https:// (hoặc localhost). Hãy mở ReSkin qua https:// hoặc bấm "Tải ảnh chụp mã vạch lên" bên dưới.'
        );
        return;
      }
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setPhase('error');
        setErrorMessage(
          'Trình duyệt chưa hỗ trợ truy cập camera trực tiếp. Vui lòng dùng Safari/Chrome mới nhất qua https:// hoặc bấm "Tải ảnh chụp mã vạch lên".'
        );
        return;
      }
    }

    await stopAndCleanup();
    if (!mountedRef.current) return;

    const container = document.getElementById(readerId);
    if (!container) return;

    let observer: MutationObserver | null = null;

    try {
      const { Html5Qrcode: Html5QrcodeCtor, Html5QrcodeSupportedFormats } = await import(
        'html5-qrcode'
      );
      if (!mountedRef.current) return;

      const scanner = new Html5QrcodeCtor(readerId, {
        verbose: false,
        useBarCodeDetectorIfSupported: true,
        formatsToSupport: [
          Html5QrcodeSupportedFormats.EAN_13,
          Html5QrcodeSupportedFormats.EAN_8,
          Html5QrcodeSupportedFormats.UPC_A,
          Html5QrcodeSupportedFormats.UPC_E,
          Html5QrcodeSupportedFormats.CODE_128,
          Html5QrcodeSupportedFormats.CODE_39,
          Html5QrcodeSupportedFormats.QR_CODE,
        ],
      });
      scannerRef.current = scanner;

      observer = new MutationObserver(() => enforceInlineVideo(container));
      observer.observe(container, { childList: true, subtree: true });

      await scanner.start(
        { facingMode: 'environment' },
        {
          fps: 10,
          qrbox: (viewfinderWidth, viewfinderHeight) => ({
            width: Math.max(180, Math.min(280, Math.floor(viewfinderWidth * 0.84))),
            height: Math.max(110, Math.min(165, Math.floor(viewfinderHeight * 0.46))),
          }),
          disableFlip: false,
        },
        (decodedText) => {
          if (handledRef.current) return;
          const cleaned = decodedText.trim();
          if (!cleaned) return;
          handledRef.current = true;
          void stopAndCleanup().finally(() => {
            onDecoded(cleaned);
          });
        },
        () => {
          // Bỏ qua lỗi từng khung hình chưa thấy mã
        }
      );

      enforceInlineVideo(container);
      observer.disconnect();
      observer = null;

      if (!mountedRef.current) {
        await stopAndCleanup();
        return;
      }

      setPhase('scanning');

      // Kiểm tra thiết bị có hỗ trợ bật/tắt đèn flash (torch) không
      try {
        const capabilities = scanner.getRunningTrackCameraCapabilities();
        const torch = capabilities.torchFeature();
        if (torch.isSupported()) {
          setTorchSupported(true);
          setTorchOn(Boolean(torch.value()));
        }
      } catch {
        setTorchSupported(false);
      }
    } catch (err) {
      observer?.disconnect();
      await stopAndCleanup();
      if (!mountedRef.current) return;
      setPhase('error');
      setErrorMessage(mapCameraError(err));
    }
  }, [onDecoded, readerId, stopAndCleanup]);

  useEffect(() => {
    if (!open) return;
    mountedRef.current = true;
    void startLiveCamera();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose();
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      mountedRef.current = false;
      window.removeEventListener('keydown', onKeyDown);
      void stopAndCleanup();
    };
  }, [open, startLiveCamera, stopAndCleanup, handleClose]);

  const toggleTorch = async () => {
    const scanner = scannerRef.current;
    if (!scanner || !scanner.isScanning) return;
    try {
      const torch = scanner.getRunningTrackCameraCapabilities().torchFeature();
      if (!torch.isSupported()) return;
      const next = !torchOn;
      await torch.apply(next);
      setTorchOn(next);
    } catch {
      setTorchSupported(false);
    }
  };

  const handleBarcodeImageUpload = async (file: File | undefined) => {
    if (!file) return;
    setErrorMessage(null);
    setPhase('file-scanning');

    try {
      // Dừng camera trực tiếp trước khi dùng scanFile(file, true)
      await stopAndCleanup();
      if (!mountedRef.current) return;

      const { Html5Qrcode: Html5QrcodeCtor, Html5QrcodeSupportedFormats } = await import(
        'html5-qrcode'
      );
      if (!mountedRef.current) return;

      const scanner = new Html5QrcodeCtor(readerId, {
        verbose: false,
        useBarCodeDetectorIfSupported: true,
        formatsToSupport: [
          Html5QrcodeSupportedFormats.EAN_13,
          Html5QrcodeSupportedFormats.EAN_8,
          Html5QrcodeSupportedFormats.UPC_A,
          Html5QrcodeSupportedFormats.UPC_E,
          Html5QrcodeSupportedFormats.CODE_128,
          Html5QrcodeSupportedFormats.CODE_39,
          Html5QrcodeSupportedFormats.QR_CODE,
        ],
      });
      scannerRef.current = scanner;

      const decodedText = await scanner.scanFile(file, true);
      const cleaned = decodedText.trim();
      if (!cleaned) {
        throw new Error('Empty decoded text');
      }

      handledRef.current = true;
      await stopAndCleanup();
      onDecoded(cleaned);
    } catch {
      await stopAndCleanup();
      if (!mountedRef.current) return;
      setPhase('error');
      setErrorMessage(
        'Không đọc được mã vạch hoặc mã QR trong ảnh này. Hãy chụp cận, thẳng, tránh bóng lóa trên thân chai tròn hoặc thử mở lại Camera.'
      );
    }
  };

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Quét mã vạch và mã QR bằng Camera"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div className="flex w-full max-w-md animate-pop-in flex-col overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-pop">
        {/* Header modal */}
        <div className="flex items-center justify-between gap-3 bg-gradient-to-r from-forest-900 to-jade-700 px-5 py-3.5 text-white">
          <div className="flex items-center gap-2.5">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-white/15">
              <ScanBarcode className="size-5 text-jade-100" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-sm font-extrabold leading-tight">Quét mã vạch / QR</h2>
              <p className="text-[11px] text-jade-100">
                Hỗ trợ EAN-13, UPC-A, CODE-128 & QR chính hãng
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Đóng khung quét camera"
            className="rounded-xl p-1.5 text-white/80 transition hover:bg-white/15 hover:text-white"
          >
            <X className="size-5" aria-hidden="true" />
          </button>
        </div>

        {/* Khung ngắm Camera + Vùng căn chỉnh mã vạch */}
        <div className="relative aspect-[4/3] w-full overflow-hidden bg-slate-950">
          <div
            id={readerId}
            className={cn(
              'h-full w-full [&>video]:h-full [&>video]:w-full [&>video]:object-cover [&_#qr-shaded-region]:!border-slate-950/55',
              phase === 'error' && 'opacity-0'
            )}
          />

          {/* Khung căn chỉnh mã vạch rõ nét ở giữa màn hình khi đang quét */}
          {phase === 'scanning' && (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <div className="relative h-36 w-[78%] max-w-[270px] rounded-2xl border border-white/30">
                <span className="absolute -left-0.5 -top-0.5 h-6 w-6 rounded-tl-2xl border-l-4 border-t-4 border-jade-100" />
                <span className="absolute -right-0.5 -top-0.5 h-6 w-6 rounded-tr-2xl border-r-4 border-t-4 border-jade-100" />
                <span className="absolute -bottom-0.5 -left-0.5 h-6 w-6 rounded-bl-2xl border-b-4 border-l-4 border-jade-100" />
                <span className="absolute -bottom-0.5 -right-0.5 h-6 w-6 rounded-br-2xl border-b-4 border-r-4 border-jade-100" />
                <span className="absolute inset-x-3 top-1/2 h-0.5 -translate-y-1/2 animate-pulse rounded-full bg-jade-100/90 shadow-[0_0_8px_#99f6e4]" />
              </div>
              <p className="mt-3 rounded-full bg-slate-950/70 px-3 py-1 text-[11px] font-semibold text-white backdrop-blur-xs">
                Đưa mã vạch hoặc mã QR vào giữa khung
              </p>
            </div>
          )}

          {(phase === 'starting' || phase === 'file-scanning') && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 bg-slate-950/80 text-white">
              <LoaderCircle className="size-7 animate-spin text-jade-100" aria-hidden="true" />
              <p className="text-xs font-semibold">
                {phase === 'file-scanning'
                  ? 'Đang giải mã mã vạch / QR từ ảnh…'
                  : 'Đang mở camera sau…'}
              </p>
            </div>
          )}

          {phase === 'error' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-slate-900 p-6 text-center text-white">
              <span className="flex size-11 items-center justify-center rounded-2xl bg-amber-500/20 text-amber-300">
                <ShieldAlert className="size-6" aria-hidden="true" />
              </span>
              <p className="text-xs leading-relaxed text-slate-200">{errorMessage}</p>
              <button
                type="button"
                onClick={() => void startLiveCamera()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-white/25"
              >
                <RefreshCw className="size-3.5" aria-hidden="true" />
                Mở lại Camera
              </button>
            </div>
          )}
        </div>

        {/* Điều khiển: Bật/tắt đèn flash (nếu hỗ trợ) + Tải ảnh chụp mã vạch lên */}
        <div className="space-y-3 p-4 sm:p-5">
          <div className="flex flex-wrap items-center gap-2">
            {torchSupported && phase === 'scanning' && (
              <button
                type="button"
                onClick={() => void toggleTorch()}
                className={cn(
                  'rs-btn-sm flex-1 rounded-xl border font-semibold transition',
                  torchOn
                    ? 'border-amber-300 bg-amber-50 text-amber-900'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                )}
              >
                {torchOn ? (
                  <>
                    <FlashlightOff className="size-4" aria-hidden="true" />
                    Tắt đèn flash
                  </>
                ) : (
                  <>
                    <Flashlight className="size-4" aria-hidden="true" />
                    Bật đèn flash
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={phase === 'file-scanning'}
              className="rs-btn-outline rs-btn-sm flex-1"
            >
              <ImageUp className="size-4 text-jade-700" aria-hidden="true" />
              Tải ảnh chụp mã vạch lên
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="sr-only"
              aria-label="Tải ảnh chụp mã vạch lên"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                void handleBarcodeImageUpload(file);
              }}
            />
          </div>

          <p className="flex items-start gap-2 rounded-xl bg-slate-50 px-3 py-2 text-[11px] leading-relaxed text-slate-500">
            <Camera className="mt-0.5 size-3.5 shrink-0 text-jade-700" aria-hidden="true" />
            <span>
              Chai tròn bóng khó bắt nét trực tiếp? Chụp ảnh mã vạch rõ nét rồi chọn{' '}
              <strong className="text-slate-700">“Tải ảnh chụp mã vạch lên”</strong>. Dữ liệu chỉ
              lấy từ kho quốc tế <strong className="text-slate-700">Open Beauty Facts</strong>,
              không tự suy đoán thành phần.
            </span>
          </p>
        </div>
      </div>
    </div>
  );
}
