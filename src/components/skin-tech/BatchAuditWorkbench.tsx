'use client';

import { useMemo, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Camera,
  Check,
  CircleCheck,
  ExternalLink,
  FlaskConical,
  ImagePlus,
  LoaderCircle,
  Plus,
  QrCode,
  ScanBarcode,
  ScanLine,
  ShieldAlert,
  Trash2,
  TriangleAlert,
  X,
} from 'lucide-react';
import type { ReactionStatus, UsageSlot } from '@/types/database';
import type {
  BarcodeLookupResponse,
  BatchAuditResult,
  CabinetItemInput,
} from '@/types/skin-tech';
import { scanCosmeticPackagingAction, submitBatchAuditAction } from '@/actions/skin-profile';
import { computeCrossEliminationBreakdown } from '@/lib/domain/allergen';
import { lookupInciEntry } from '@/lib/domain/inci-dictionary';
import { blobToBase64, compressImageToWebp, formatFileSize } from '@/lib/image-compress';
import { SAMPLE_PACKAGES, type SamplePackage } from '@/lib/sample-packaging';
import { PAO_MONTH_CHOICES, inferUsageSlot } from '@/lib/skin-profile-options';
import { cn } from '@/lib/utils';
import { BarcodeScannerModal } from './BarcodeScannerModal';
import { InciTagEditor } from './InciTagEditor';

export interface ExistingAuditItem {
  readonly product_name: string;
  readonly brand: string;
  readonly inci_ingredients: readonly string[];
  readonly reaction_status: ReactionStatus;
}

interface BatchAuditWorkbenchProps {
  readonly existingItems: readonly ExistingAuditItem[];
  readonly mode: 'live' | 'offline';
}

type Step = 1 | 2 | 3;

interface DraftItem {
  tempId: string;
  product_name: string;
  brand: string;
  inci_ingredients: string[];
  pao_months: number;
  opened_months_ago: number;
  usage_slot: UsageSlot;
  reaction_status: ReactionStatus | null;
  status: 'scanning' | 'ready' | 'error';
  source: 'sample' | 'vision' | 'barcode' | 'manual';
  barcodeCode?: string;
  note?: string;
  noteTone?: 'info' | 'warning' | 'error';
  thumbnail?: string;
}

type BarcodeOutcomeAlert =
  | {
      readonly kind: 'qr_url';
      readonly url: string;
      readonly message: string;
    }
  | {
      readonly kind: 'missing_inci';
      readonly code: string;
      readonly partialName: string | null;
      readonly partialBrand?: string | null;
      readonly message: string;
    };

function DraftThumbnail({ src, alt }: { readonly src?: string; readonly alt: string }) {
  const [broken, setBroken] = useState(false);

  if (!src || broken) {
    return (
      <span className="flex size-14 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-400">
        <FlaskConical className="size-6" aria-hidden="true" />
      </span>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      onError={() => setBroken(true)}
      className="size-14 shrink-0 rounded-xl bg-white object-cover ring-1 ring-slate-200"
    />
  );
}

const MAX_DRAFTS = 12;
const OPENED_CHOICES = [
  { value: 0, label: 'Chưa mở nắp' },
  { value: 1, label: '1 tháng trước' },
  { value: 2, label: '2 tháng trước' },
  { value: 3, label: '3 tháng trước' },
  { value: 6, label: '6 tháng trước' },
  { value: 9, label: '9 tháng trước' },
  { value: 12, label: '12 tháng trước' },
] as const;

const STEPS = [
  { id: 1, label: 'Quét sản phẩm' },
  { id: 2, label: 'Gắn nhãn' },
  { id: 3, label: 'Loại trừ chéo' },
] as const;

function openedAtFromMonths(months: number): string | null {
  if (months <= 0) return null;
  const date = new Date();
  date.setUTCMonth(date.getUTCMonth() - months);
  return date.toISOString().slice(0, 10);
}

function itemKey(name: string, brand: string): string {
  return `${name.trim().toLowerCase()}|${brand.trim().toLowerCase()}`;
}

function makeDraft(partial: Partial<DraftItem> = {}): DraftItem {
  return {
    tempId: crypto.randomUUID(),
    product_name: '',
    brand: '',
    inci_ingredients: [],
    pao_months: 12,
    opened_months_ago: 2,
    usage_slot: 'BOTH',
    reaction_status: null,
    status: 'ready',
    source: 'manual',
    ...partial,
  };
}

export function BatchAuditWorkbench({ existingItems, mode }: BatchAuditWorkbenchProps) {
  const [step, setStep] = useState<Step>(1);
  const [drafts, setDrafts] = useState<DraftItem[]>([]);
  const [cursor, setCursor] = useState(0);
  const [dragX, setDragX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [dropActive, setDropActive] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saved, setSaved] = useState<{ result: BatchAuditResult; message: string } | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [barcodeLookupPending, setBarcodeLookupPending] = useState<string | null>(null);
  const [barcodeOutcome, setBarcodeOutcome] = useState<BarcodeOutcomeAlert | null>(null);
  const [pending, startTransition] = useTransition();
  const startX = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const backLabelInputRef = useRef<HTMLInputElement>(null);

  const updateDraft = (tempId: string, patch: Partial<DraftItem>) =>
    setDrafts((prev) => prev.map((d) => (d.tempId === tempId ? { ...d, ...patch } : d)));

  const removeDraft = (tempId: string) => {
    setDrafts((prev) => {
      const target = prev.find((d) => d.tempId === tempId);
      if (target?.thumbnail?.startsWith('blob:')) URL.revokeObjectURL(target.thumbnail);
      return prev.filter((d) => d.tempId !== tempId);
    });
  };

  // ------------------------------------------------------------ Bước 1: quét / thêm
  const addSample = async (sample: SamplePackage) => {
    if (drafts.length >= MAX_DRAFTS) {
      setNotice(`Tối đa ${MAX_DRAFTS} sản phẩm mỗi lần kiểm toán.`);
      return;
    }
    setNotice(null);
    const draft = makeDraft({
      product_name: sample.product_name,
      brand: sample.brand,
      status: 'scanning',
      source: 'sample',
    });
    setDrafts((prev) => [...prev, draft]);

    const response = await scanCosmeticPackagingAction({ kind: 'sample', sampleId: sample.id });
    if (response.ok) {
      updateDraft(draft.tempId, {
        product_name: response.data.product_name,
        brand: response.data.brand,
        inci_ingredients: [...response.data.inci_ingredients],
        pao_months: response.data.pao_months,
        usage_slot: inferUsageSlot(response.data.product_name, response.data.inci_ingredients),
        status: 'ready',
      });
    } else {
      updateDraft(draft.tempId, { status: 'error', note: response.error });
    }
  };

  const addManual = () => {
    if (drafts.length >= MAX_DRAFTS) {
      setNotice(`Tối đa ${MAX_DRAFTS} sản phẩm mỗi lần kiểm toán.`);
      return;
    }
    setNotice(null);
    setDrafts((prev) => [...prev, makeDraft()]);
  };

  const scanFile = async (
    file: File,
    fallbackMeta?: { productName?: string | null; brand?: string | null }
  ) => {
    const thumbnail = URL.createObjectURL(file);
    const draft = makeDraft({
      product_name: fallbackMeta?.productName ?? '',
      brand: fallbackMeta?.brand ?? '',
      status: 'scanning',
      source: 'vision',
      thumbnail,
      note: 'Đang nén ảnh & đọc nguyên văn bảng thành phần INCI…',
    });
    setDrafts((prev) => [...prev, draft]);
    try {
      const compressed = await compressImageToWebp(file, {
        maxDimension: 1600,
        targetBytes: 1_200_000,
      });
      const base64 = await blobToBase64(compressed.blob);
      const response = await scanCosmeticPackagingAction({
        kind: 'image',
        mimeType: compressed.mimeType,
        base64,
      });
      const formatLabel = compressed.mimeType === 'image/webp' ? 'WebP' : 'JPEG';
      const sizeNote = `Ảnh đã tối ưu ${formatLabel} ${compressed.width}×${compressed.height}px · ${formatFileSize(compressed.sizeBytes)}`;
      if (response.ok) {
        const finalName = response.data.product_name || fallbackMeta?.productName || '';
        const finalBrand = response.data.brand || fallbackMeta?.brand || '';
        const hasInci = response.data.inci_ingredients.length > 0;
        updateDraft(draft.tempId, {
          product_name: finalName,
          brand: finalBrand,
          inci_ingredients: [...response.data.inci_ingredients],
          pao_months: response.data.pao_months,
          usage_slot: inferUsageSlot(finalName, response.data.inci_ingredients),
          status: 'ready',
          noteTone: hasInci ? 'info' : 'warning',
          note: hasInci
            ? `${sizeNote}. Đã trích xuất nguyên văn từ ảnh — hãy kiểm tra lại trước khi tiếp tục.`
            : `${response.data.warning ?? response.message ?? 'Không nhìn rõ bảng thành phần INCI trên ảnh. Vui lòng chụp rõ mặt sau bao bì.'} (${sizeNote})`,
        });
      } else {
        updateDraft(draft.tempId, {
          status: 'error',
          noteTone: 'error',
          note: `${response.error} (${sizeNote})`,
        });
      }
    } catch (error) {
      updateDraft(draft.tempId, {
        status: 'error',
        noteTone: 'error',
        note: error instanceof Error ? error.message : 'Không xử lý được ảnh này.',
      });
    }
  };

  const handleBarcodeDecoded = async (code: string) => {
    setScannerOpen(false);
    setBarcodeOutcome(null);
    setNotice(null);

    if (drafts.length >= MAX_DRAFTS) {
      setNotice(`Tối đa ${MAX_DRAFTS} sản phẩm mỗi lần kiểm toán.`);
      return;
    }

    setBarcodeLookupPending(code);
    try {
      const res = await fetch(`/api/barcode-lookup?code=${encodeURIComponent(code)}`, {
        method: 'GET',
        cache: 'no-store',
      });
      if (!res.ok) {
        setBarcodeOutcome({
          kind: 'missing_inci',
          code,
          partialName: null,
          message:
            'Mã vạch chưa có đầy đủ bảng thành phần trên kho dữ liệu quốc tế. Vui lòng chụp mặt sau bao bì để quét nguyên văn chữ INCI.',
        });
        return;
      }

      const payload = (await res.json()) as BarcodeLookupResponse;
      if (payload.type === 'barcode_product') {
        const { product } = payload;
        const draft = makeDraft({
          product_name: product.product_name,
          brand: product.brand,
          inci_ingredients: [...product.inci_ingredients],
          pao_months: 12,
          usage_slot: inferUsageSlot(product.product_name, product.inci_ingredients),
          status: 'ready',
          source: 'barcode',
          barcodeCode: payload.code,
          thumbnail: product.image_url ?? undefined,
          noteTone: 'info',
          note: `Tra cứu trực tiếp từ mã vạch ${payload.code} trên Open Beauty Facts. Bạn có thể kiểm tra và chỉnh sửa trước khi sang Bước 2.`,
        });
        setDrafts((prev) => [draft, ...prev]);
        return;
      }

      if (payload.type === 'qr_url') {
        setBarcodeOutcome({
          kind: 'qr_url',
          url: payload.url,
          message: payload.message,
        });
        return;
      }

      setBarcodeOutcome({
        kind: 'missing_inci',
        code: payload.code,
        partialName: payload.partialName,
        partialBrand: payload.partialBrand,
        message: payload.message,
      });
    } catch {
      setBarcodeOutcome({
        kind: 'missing_inci',
        code,
        partialName: null,
        message:
          'Không thể tra cứu mã vạch lúc này. Vui lòng chụp mặt sau bao bì để quét nguyên văn chữ INCI.',
      });
    } finally {
      setBarcodeLookupPending(null);
    }
  };

  const handleFiles = (
    fileList: FileList | File[] | null,
    fallbackMeta?: { productName?: string | null; brand?: string | null }
  ) => {
    if (!fileList) return;
    const files = Array.from(fileList).filter((f) => f.type.startsWith('image/'));
    const room = MAX_DRAFTS - drafts.length;
    if (files.length === 0) {
      setNotice('Vui lòng chọn tệp ảnh (JPG, PNG hoặc WebP).');
      return;
    }
    if (files.length > room) setNotice(`Chỉ thêm được ${Math.max(room, 0)} ảnh nữa (tối đa ${MAX_DRAFTS} sản phẩm).`);
    else setNotice(null);
    files.slice(0, Math.max(room, 0)).forEach((file) => void scanFile(file, fallbackMeta));
  };

  const canContinueToLabel =
    drafts.length > 0 &&
    drafts.every((d) => d.status !== 'scanning' && d.product_name.trim().length > 0 && d.inci_ingredients.length > 0);

  // ------------------------------------------------------------ Bước 2: gắn nhãn
  const labeledCount = drafts.filter((d) => d.reaction_status !== null).length;
  const allLabeled = drafts.length > 0 && labeledCount === drafts.length;
  const current = drafts[Math.min(cursor, drafts.length - 1)];

  const labelCurrent = (status: ReactionStatus) => {
    if (!current) return;
    const index = drafts.findIndex((d) => d.tempId === current.tempId);
    updateDraft(current.tempId, { reaction_status: status });
    const nextUnlabeled = drafts.findIndex((d, i) => i !== index && d.reaction_status === null);
    if (nextUnlabeled >= 0) setCursor(nextUnlabeled);
    else if (index < drafts.length - 1) setCursor(index + 1);
  };

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    startX.current = event.clientX;
    setDragging(true);
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (startX.current !== null) setDragX(event.clientX - startX.current);
  };
  const onPointerUp = () => {
    const dx = dragX;
    startX.current = null;
    setDragging(false);
    setDragX(0);
    if (dx > 90) labelCurrent('safe');
    else if (dx < -90) labelCurrent('irritated');
  };

  // ------------------------------------------------------------ Bước 3: B \ A
  const breakdown = useMemo(() => {
    if (step !== 3) return null;
    const merged = new Map<string, { product_name: string; inci_ingredients: readonly string[]; reaction_status: ReactionStatus }>();
    for (const item of existingItems) merged.set(itemKey(item.product_name, item.brand), item);
    for (const draft of drafts) {
      if (draft.reaction_status) {
        merged.set(itemKey(draft.product_name, draft.brand), {
          product_name: draft.product_name,
          inci_ingredients: draft.inci_ingredients,
          reaction_status: draft.reaction_status,
        });
      }
    }
    return computeCrossEliminationBreakdown(Array.from(merged.values()));
  }, [step, drafts, existingItems]);

  const submit = () => {
    setSaveError(null);
    const items: CabinetItemInput[] = drafts.flatMap((d) =>
      d.reaction_status
        ? [
            {
              product_name: d.product_name.trim(),
              brand: d.brand.trim(),
              inci_ingredients: d.inci_ingredients,
              reaction_status: d.reaction_status,
              usage_slot: d.usage_slot,
              opened_at: openedAtFromMonths(d.opened_months_ago),
              pao_months: d.pao_months,
            },
          ]
        : []
    );
    startTransition(async () => {
      const response = await submitBatchAuditAction({ items });
      if (!response.ok) {
        setSaveError(response.error);
        return;
      }
      setSaved({ result: response.data, message: response.message ?? 'Đã lưu kết quả kiểm toán.' });
    });
  };

  const restart = () => {
    drafts.forEach((d) => d.thumbnail?.startsWith('blob:') && URL.revokeObjectURL(d.thumbnail));
    setDrafts([]);
    setCursor(0);
    setSaved(null);
    setSaveError(null);
    setNotice(null);
    setBarcodeOutcome(null);
    setStep(1);
  };

  // ============================================================ Render
  return (
    <div className="space-y-6">
      {/* Thanh bước */}
      <ol className="rs-card flex items-center gap-2 p-3 sm:gap-4 sm:p-4" aria-label="Các bước kiểm toán">
        {STEPS.map((s, index) => {
          const active = step === s.id;
          const done = step > s.id || (saved !== null && s.id === 3);
          return (
            <li key={s.id} className="flex flex-1 items-center gap-2.5 sm:gap-3">
              <span
                className={cn(
                  'flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-bold tabular-nums transition',
                  done ? 'bg-jade-700 text-white' : active ? 'bg-forest-900 text-white' : 'bg-slate-100 text-slate-400'
                )}
              >
                {done ? <Check className="size-4" aria-hidden="true" /> : s.id}
              </span>
              <span className={cn('hidden text-sm font-semibold sm:block', active ? 'text-slate-900' : 'text-slate-400')}>{s.label}</span>
              {index < STEPS.length - 1 && <span className="h-px flex-1 bg-slate-200" aria-hidden="true" />}
            </li>
          );
        })}
      </ol>

      {/* ============================ BƯỚC 1 ============================ */}
      {step === 1 && (
        <div className="grid animate-fade-up gap-6 xl:grid-cols-[400px_1fr]">
          <div className="space-y-4">
            <section className="rs-card-pad">
              <h2 className="text-sm font-bold text-slate-900">Tải ảnh vỏ hộp mỹ phẩm</h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">
                Chọn nhiều ảnh mặt sau/vỏ hộp. Ảnh được nén WebP (≤1200px, &lt;300KB) ngay trên trình duyệt trước khi OCR.
              </p>
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDropActive(true);
                }}
                onDragLeave={() => setDropActive(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDropActive(false);
                  handleFiles(e.dataTransfer.files);
                }}
                className={cn(
                  'mt-3 flex flex-col items-center gap-2.5 rounded-2xl border-2 border-dashed px-4 py-7 text-center transition',
                  dropActive ? 'border-jade-700 bg-jade-50' : 'border-slate-200 bg-slate-50/60'
                )}
              >
                <ImagePlus className="size-7 text-slate-400" aria-hidden="true" />
                <p className="text-sm font-semibold text-slate-700">Kéo thả ảnh mặt sau hoặc quét mã vạch</p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="rs-btn-outline rs-btn-sm"
                  >
                    Chọn ảnh từ thiết bị
                  </button>
                  <button
                    type="button"
                    onClick={() => setScannerOpen(true)}
                    disabled={barcodeLookupPending !== null}
                    className="rs-btn-primary rs-btn-sm"
                  >
                    <ScanBarcode className="size-4" aria-hidden="true" />
                    Quét mã vạch / QR bằng Camera
                  </button>
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  className="sr-only"
                  aria-label="Chọn ảnh vỏ hộp"
                  onChange={(e) => {
                    handleFiles(e.target.files);
                    e.target.value = '';
                  }}
                />
                <input
                  ref={backLabelInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="sr-only"
                  aria-label="Chụp ảnh mặt sau bao bì để quét INCI"
                  onChange={(e) => {
                    const meta =
                      barcodeOutcome?.kind === 'missing_inci'
                        ? {
                            productName: barcodeOutcome.partialName,
                            brand: barcodeOutcome.partialBrand,
                          }
                        : undefined;
                    handleFiles(e.target.files, meta);
                    setBarcodeOutcome(null);
                    e.target.value = '';
                  }}
                />
              </div>
            </section>

            <section className="rs-card-pad">
              <h2 className="text-sm font-bold text-slate-900">Quét mẫu có sẵn</h2>
              <p className="mt-1 text-xs text-slate-500">Bấm chọn nhanh chai mẫu để test ngay — không cần ảnh thật.</p>
              <ul className="mt-3 space-y-2">
                {SAMPLE_PACKAGES.map((sample) => (
                  <li key={sample.id}>
                    <button
                      type="button"
                      onClick={() => void addSample(sample)}
                      className="flex w-full items-center gap-3 rounded-xl border border-slate-200 bg-white p-2.5 text-left transition hover:border-slate-300 hover:bg-slate-50"
                    >
                      <span
                        className="flex size-11 shrink-0 items-center justify-center rounded-lg text-white"
                        style={{ backgroundColor: sample.accent }}
                      >
                        <FlaskConical className="size-5" aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-slate-900">{sample.product_name}</span>
                        <span className="block truncate text-xs text-slate-500">
                          {sample.brand} · {sample.tagline}
                        </span>
                      </span>
                      <Plus className="size-4 shrink-0 text-slate-400" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
              <button type="button" onClick={addManual} className="rs-btn-ghost mt-3 w-full border border-dashed border-slate-200">
                <Plus className="size-4" aria-hidden="true" />
                Thêm sản phẩm thủ công
              </button>
            </section>
          </div>

          <section aria-label="Danh sách sản phẩm đã quét" className="space-y-4">
            {notice && (
              <p role="status" className="rounded-xl bg-amber-50 px-3.5 py-2.5 text-sm text-amber-800">
                {notice}
              </p>
            )}

            {barcodeLookupPending && (
              <div
                role="status"
                className="rs-card flex items-center gap-3 border-jade-200 bg-jade-50/60 px-4 py-3 text-sm font-semibold text-forest-900"
              >
                <LoaderCircle className="size-4 shrink-0 animate-spin text-jade-700" aria-hidden="true" />
                <span>
                  Đang tra cứu mã <span className="font-mono tabular-nums">{barcodeLookupPending}</span> trên
                  kho dữ liệu quốc tế Open Beauty Facts…
                </span>
              </div>
            )}

            {/* Kết quả mã QR đường link xác thực của hãng */}
            {barcodeOutcome?.kind === 'qr_url' && (
              <div
                role="status"
                className="rs-card-pad space-y-3 border-jade-200 bg-jade-50/50"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-forest-900 text-white">
                      <QrCode className="size-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-forest-900">{barcodeOutcome.message}</p>
                      <p className="mt-0.5 break-all font-mono text-xs text-slate-600">
                        {barcodeOutcome.url}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setBarcodeOutcome(null)}
                    aria-label="Đóng thông báo mã QR"
                    className="rounded-lg p-1 text-slate-400 transition hover:bg-white hover:text-slate-700"
                  >
                    <X className="size-4" aria-hidden="true" />
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={barcodeOutcome.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rs-btn-primary rs-btn-sm"
                  >
                    Mở liên kết xác thực của hãng
                    <ExternalLink className="size-3.5" aria-hidden="true" />
                  </a>
                  <button
                    type="button"
                    onClick={() => backLabelInputRef.current?.click()}
                    className="rs-btn-outline rs-btn-sm"
                  >
                    <Camera className="size-3.5 text-jade-700" aria-hidden="true" />
                    Chụp mặt sau để phân tích INCI
                  </button>
                </div>
              </div>
            )}

            {/* Kết quả mã vạch chưa có đủ INCI trên Open Beauty Facts — KHÔNG bịa thành phần */}
            {barcodeOutcome?.kind === 'missing_inci' && (
              <div
                role="status"
                className="rs-card-pad space-y-3 border-amber-200 bg-amber-50/70"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
                      <TriangleAlert className="size-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-amber-950">
                        Chưa đủ bảng INCI cho mã{' '}
                        <span className="font-mono tabular-nums">{barcodeOutcome.code}</span>
                        {barcodeOutcome.partialName ? ` (${barcodeOutcome.partialName})` : ''}
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-amber-900">
                        {barcodeOutcome.message}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setBarcodeOutcome(null)}
                    aria-label="Đóng thông báo mã vạch"
                    className="rounded-lg p-1 text-amber-700/70 transition hover:bg-white/70 hover:text-amber-950"
                  >
                    <X className="size-4" aria-hidden="true" />
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => backLabelInputRef.current?.click()}
                    className="rs-btn-primary rs-btn-sm"
                  >
                    <Camera className="size-3.5" aria-hidden="true" />
                    Chụp mặt sau để quét INCI thật
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="rs-btn-outline rs-btn-sm"
                  >
                    <ImagePlus className="size-3.5" aria-hidden="true" />
                    Tải ảnh mặt sau từ thư viện
                  </button>
                </div>
              </div>
            )}

            {drafts.length === 0 ? (
              <div className="rs-card flex flex-col items-center gap-3 px-6 py-16 text-center">
                <span className="flex size-12 items-center justify-center rounded-2xl bg-forest-50 text-forest-800">
                  <ScanLine className="size-6" aria-hidden="true" />
                </span>
                <p className="text-sm font-semibold text-slate-700">Chưa có sản phẩm nào</p>
                <p className="max-w-sm text-xs text-slate-500">
                  Quét mã vạch bằng Camera, tải ảnh mặt sau vỏ hộp hoặc chọn chai mẫu ở bên trái. Mọi dữ liệu luôn hiển thị rõ nguồn để bạn kiểm tra và chỉnh sửa.
                </p>
              </div>
            ) : (
              drafts.map((draft) => (
                <article key={draft.tempId} className="rs-card-pad space-y-4">
                  {draft.source === 'barcode' && (
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-jade-100 pb-2.5">
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-jade-200 bg-jade-50 px-2.5 py-1 text-[11px] font-bold text-forest-900">
                        <BadgeCheck className="size-3.5 text-jade-700" aria-hidden="true" />
                        Dữ liệu thật qua mã vạch (Open Beauty Facts)
                      </span>
                      {draft.barcodeCode && (
                        <span className="font-mono text-[11px] font-semibold tabular-nums text-slate-400">
                          EAN/UPC: {draft.barcodeCode}
                        </span>
                      )}
                    </div>
                  )}

                  <div className="flex items-start gap-3">
                    <DraftThumbnail
                      src={draft.thumbnail}
                      alt={draft.product_name ? `Ảnh ${draft.product_name}` : 'Ảnh vỏ hộp đã tải lên'}
                    />
                    <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-[1fr_180px]">
                      <input
                        value={draft.product_name}
                        onChange={(e) => updateDraft(draft.tempId, { product_name: e.target.value })}
                        placeholder="Tên sản phẩm"
                        aria-label="Tên sản phẩm"
                        className="rs-input font-semibold"
                        disabled={draft.status === 'scanning'}
                      />
                      <input
                        value={draft.brand}
                        onChange={(e) => updateDraft(draft.tempId, { brand: e.target.value })}
                        placeholder="Thương hiệu"
                        aria-label="Thương hiệu"
                        className="rs-input"
                        disabled={draft.status === 'scanning'}
                      />
                    </div>
                    <button type="button" onClick={() => removeDraft(draft.tempId)} className="rs-btn-ghost size-9 shrink-0 !p-0" aria-label="Xóa sản phẩm này">
                      <Trash2 className="size-4" aria-hidden="true" />
                    </button>
                  </div>

                  {draft.status === 'scanning' ? (
                    <p className="flex items-center gap-2 text-sm text-slate-500">
                      <LoaderCircle className="size-4 animate-spin text-jade-700" aria-hidden="true" />
                      {draft.note ?? 'Đang đọc tên và bảng thành phần INCI…'}
                    </p>
                  ) : (
                    <>
                      {draft.note && (
                        <p
                          className={cn(
                            'flex items-start gap-2 rounded-lg px-3 py-2 text-xs',
                            draft.status === 'error' || draft.noteTone === 'error'
                              ? 'bg-rose-50 text-rose-700'
                              : draft.noteTone === 'warning'
                                ? 'border border-amber-200/80 bg-amber-50 text-amber-900'
                                : 'bg-slate-50 text-slate-500'
                          )}
                        >
                          {(draft.status === 'error' ||
                            draft.noteTone === 'error' ||
                            draft.noteTone === 'warning') && (
                            <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                          )}
                          <span>{draft.note}</span>
                        </p>
                      )}
                      <div>
                        <p className="mb-1.5 text-xs font-semibold text-slate-500">
                          Thành phần INCI (<span className="tabular-nums">{draft.inci_ingredients.length}</span>) — chỉnh sửa/thêm bớt nếu OCR chưa chính xác
                        </p>
                        <InciTagEditor value={draft.inci_ingredients} onChange={(next) => updateDraft(draft.tempId, { inci_ingredients: next })} />
                      </div>
                      <div className="grid gap-3 sm:grid-cols-3">
                        <label className="block text-xs font-semibold text-slate-500">
                          Đã mở nắp
                          <select
                            value={draft.opened_months_ago}
                            onChange={(e) => updateDraft(draft.tempId, { opened_months_ago: Number(e.target.value) })}
                            className="rs-input mt-1.5"
                          >
                            {OPENED_CHOICES.map((c) => (
                              <option key={c.value} value={c.value}>
                                {c.label}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="block text-xs font-semibold text-slate-500">
                          PAO (tháng)
                          <select
                            value={draft.pao_months}
                            onChange={(e) => updateDraft(draft.tempId, { pao_months: Number(e.target.value) })}
                            className="rs-input mt-1.5 tabular-nums"
                          >
                            {PAO_MONTH_CHOICES.map((m) => (
                              <option key={m} value={m}>
                                {m}M
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="block text-xs font-semibold text-slate-500">
                          Buổi sử dụng
                          <select
                            value={draft.usage_slot}
                            onChange={(e) => updateDraft(draft.tempId, { usage_slot: e.target.value as UsageSlot })}
                            className="rs-input mt-1.5"
                          >
                            <option value="AM">Sáng (AM)</option>
                            <option value="PM">Tối (PM)</option>
                            <option value="BOTH">Cả hai</option>
                          </select>
                        </label>
                      </div>
                    </>
                  )}
                </article>
              ))
            )}

            <div className="flex justify-end">
              <button
                type="button"
                disabled={!canContinueToLabel}
                onClick={() => {
                  setCursor(Math.max(0, drafts.findIndex((d) => d.reaction_status === null)));
                  setStep(2);
                }}
                className="rs-btn-primary"
              >
                Tiếp tục gắn nhãn (<span className="tabular-nums">{drafts.length}</span>)
                <ArrowRight className="size-4" aria-hidden="true" />
              </button>
            </div>
            {drafts.length > 0 && !canContinueToLabel && !drafts.some((d) => d.status === 'scanning') && (
              <p className="text-right text-xs text-slate-400">Mỗi sản phẩm cần có tên và ít nhất 1 thành phần INCI.</p>
            )}
          </section>
        </div>
      )}

      {/* ============================ BƯỚC 2 ============================ */}
      {step === 2 && current && (
        <div className="mx-auto max-w-2xl animate-fade-up space-y-5">
          <p className="text-center text-sm text-slate-500">
            Đã gắn nhãn <span className="font-bold tabular-nums text-slate-900">{labeledCount}/{drafts.length}</span> · Vuốt phải = Hợp da · Vuốt trái = Kích ứng
          </p>

          <div className="relative">
            <div
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
              style={{
                transform: `translateX(${dragX}px) rotate(${dragX / 28}deg)`,
                transition: dragging ? 'none' : 'transform 0.25s ease',
                touchAction: 'pan-y',
              }}
              className="rs-card relative cursor-grab select-none overflow-hidden active:cursor-grabbing"
            >
              <div
                className="pointer-events-none absolute inset-0 bg-emerald-500/15"
                style={{ opacity: Math.min(1, Math.max(0, dragX / 120)) }}
              />
              <div
                className="pointer-events-none absolute inset-0 bg-rose-500/15"
                style={{ opacity: Math.min(1, Math.max(0, -dragX / 120)) }}
              />
              <div className="relative space-y-4 p-6">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">{current.brand || 'Chưa rõ hãng'}</p>
                    <h2 className="mt-0.5 text-xl font-extrabold leading-tight text-slate-900">{current.product_name}</h2>
                  </div>
                  {current.reaction_status && (
                    <span
                      className={cn(
                        'rs-chip shrink-0',
                        current.reaction_status === 'safe' ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-rose-200 bg-rose-50 text-rose-700'
                      )}
                    >
                      {current.reaction_status === 'safe' ? '🟢 Hợp da' : '🔴 Kích ứng'}
                    </span>
                  )}
                </div>
                <div>
                  <p className="mb-2 text-xs font-semibold text-slate-500">
                    <span className="tabular-nums">{current.inci_ingredients.length}</span> thành phần INCI
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {current.inci_ingredients.map((tag) => {
                      const entry = lookupInciEntry(tag);
                      return (
                        <span
                          key={tag}
                          className={cn(
                            'rs-chip',
                            entry?.isIrritant
                              ? 'border-amber-200 bg-amber-50 text-amber-800'
                              : entry?.isStrongActive
                                ? 'border-violet-200 bg-violet-50 text-violet-700'
                                : 'border-slate-200 bg-slate-50 text-slate-600'
                          )}
                        >
                          {tag}
                        </span>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => labelCurrent('irritated')}
              className="flex h-14 items-center justify-center gap-2 rounded-2xl bg-rose-600 text-sm font-bold text-white shadow-sm transition hover:bg-rose-700"
            >
              <X className="size-5" aria-hidden="true" />
              Kích ứng / Bỏ xó
            </button>
            <button
              type="button"
              onClick={() => labelCurrent('safe')}
              className="flex h-14 items-center justify-center gap-2 rounded-2xl bg-emerald-600 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700"
            >
              <Check className="size-5" aria-hidden="true" />
              Hợp da (Đang dùng ổn)
            </button>
          </div>

          <div className="flex items-center justify-center gap-1.5" role="tablist" aria-label="Chọn sản phẩm">
            {drafts.map((d, i) => (
              <button
                key={d.tempId}
                type="button"
                role="tab"
                aria-selected={i === cursor}
                aria-label={`Sản phẩm ${i + 1}: ${d.product_name}`}
                onClick={() => setCursor(i)}
                className={cn(
                  'size-3 rounded-full transition',
                  d.reaction_status === 'safe' ? 'bg-emerald-500' : d.reaction_status === 'irritated' ? 'bg-rose-500' : 'bg-slate-300',
                  i === cursor && 'scale-125 ring-2 ring-forest-900/30 ring-offset-2'
                )}
              />
            ))}
          </div>

          <div className="flex items-center justify-between">
            <button type="button" onClick={() => setStep(1)} className="rs-btn-ghost">
              <ArrowLeft className="size-4" aria-hidden="true" />
              Chỉnh sửa sản phẩm
            </button>
            <button type="button" disabled={!allLabeled} onClick={() => setStep(3)} className="rs-btn-primary">
              Xem phép loại trừ chéo
              <ArrowRight className="size-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* ============================ BƯỚC 3 ============================ */}
      {step === 3 && breakdown && (
        <div className="animate-fade-up space-y-5">
          <section className="rs-card-pad">
            <p className="rs-eyebrow">Thuật toán loại trừ chéo</p>
            <h2 className="mt-1 text-lg font-extrabold text-slate-900">
              Tập nghi ngờ = <span className="text-rose-600">Tập B (Kích ứng)</span> \ <span className="text-emerald-600">Tập A (Hợp da)</span>
            </h2>
            <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-slate-500">
              Chất nào xuất hiện cả trong chai hợp da lẫn chai kích ứng thì không phải nguyên nhân (bị loại). Những chất chỉ nằm trong Tập B và lặp lại nhiều nhất được khóa vào
              Personal Blacklist (tối đa 3 chất).
            </p>
          </section>

          <div className="grid gap-4 lg:grid-cols-3">
            <section className="rs-card-pad border-emerald-200/70">
              <h3 className="flex items-center justify-between text-sm font-bold text-emerald-700">
                🟢 Tập A · Safe Whitelist
                <span className="rs-chip border-emerald-200 bg-emerald-50 tabular-nums text-emerald-700">{breakdown.safeSet.length}</span>
              </h3>
              <div className="mt-3 flex max-h-56 flex-wrap gap-1.5 overflow-y-auto">
                {breakdown.safeSet.length === 0 ? (
                  <p className="text-xs text-slate-400">Chưa có sản phẩm hợp da.</p>
                ) : (
                  breakdown.safeSet.map((name) => (
                    <span key={name} className="rs-chip border-emerald-200 bg-emerald-50 text-emerald-800">
                      {name}
                    </span>
                  ))
                )}
              </div>
            </section>

            <section className="rs-card-pad border-rose-200/70">
              <h3 className="flex items-center justify-between text-sm font-bold text-rose-700">
                🔴 Tập B · Suspect List
                <span className="rs-chip border-rose-200 bg-rose-50 tabular-nums text-rose-700">{breakdown.suspectSet.length}</span>
              </h3>
              <div className="mt-3 flex max-h-56 flex-wrap gap-1.5 overflow-y-auto">
                {breakdown.suspectSet.length === 0 ? (
                  <p className="text-xs text-slate-400">Chưa có sản phẩm kích ứng.</p>
                ) : (
                  breakdown.suspectSet.map((name) => {
                    const eliminated = breakdown.eliminated.includes(name);
                    return (
                      <span
                        key={name}
                        className={cn(
                          'rs-chip',
                          eliminated ? 'border-slate-200 bg-slate-50 text-slate-400 line-through' : 'border-rose-200 bg-rose-50 text-rose-800'
                        )}
                        title={eliminated ? 'Bị loại: cũng có trong sản phẩm hợp da' : undefined}
                      >
                        {name}
                      </span>
                    );
                  })
                )}
              </div>
              {breakdown.eliminated.length > 0 && (
                <p className="mt-3 text-[11px] text-slate-400">
                  Gạch ngang = bị loại vì cũng nằm trong Tập A (<span className="tabular-nums">{breakdown.eliminated.length}</span> chất).
                </p>
              )}
            </section>

            <section className="rs-card-pad border-jade-100 bg-jade-50/40">
              <h3 className="flex items-center justify-between text-sm font-bold text-jade-800">
                B \ A · Còn lại sau loại trừ
                <span className="rs-chip border-jade-100 bg-white tabular-nums text-jade-800">{breakdown.remaining.length}</span>
              </h3>
              <div className="mt-3 flex max-h-56 flex-wrap gap-1.5 overflow-y-auto">
                {breakdown.remaining.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    {breakdown.suspectSet.length === 0
                      ? 'Cần ít nhất 1 sản phẩm kích ứng để có Tập B.'
                      : 'Mọi chất trong Tập B đều có mặt ở chai hợp da — không kết luận được thủ phạm.'}
                  </p>
                ) : (
                  breakdown.remaining.map((name) => (
                    <span key={name} className="rs-chip border-jade-100 bg-white text-jade-800">
                      {name}
                    </span>
                  ))
                )}
              </div>
            </section>
          </div>

          <section className="rs-card-pad">
            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <ShieldAlert className="size-4 text-rose-600" aria-hidden="true" />
              Thủ phạm bị khóa vào Personal Blacklist
            </h3>
            {breakdown.candidates.length === 0 ? (
              <p className="mt-3 rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-500">
                Chưa có chất nào đủ cơ sở để đưa vào Blacklist. Hãy thêm sản phẩm hợp da/kích ứng để thuật toán thu hẹp phạm vi.
              </p>
            ) : (
              <ol className="mt-3 grid gap-3 md:grid-cols-3">
                {breakdown.candidates.map((candidate, index) => (
                  <li key={candidate.inci_name} className="rounded-2xl border border-rose-200 bg-rose-50/60 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex size-6 items-center justify-center rounded-full bg-rose-600 text-xs font-bold tabular-nums text-white">{index + 1}</span>
                      <span className="text-lg font-extrabold tabular-nums text-rose-700">{candidate.suspect_score}%</span>
                    </div>
                    <p className="mt-2 text-base font-extrabold text-slate-900">{candidate.inci_name}</p>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-rose-100">
                      <div className="h-full rounded-full bg-rose-500" style={{ width: `${candidate.suspect_score}%` }} />
                    </div>
                    <p className="mt-2.5 text-xs leading-relaxed text-slate-600">{candidate.reason_note}</p>
                  </li>
                ))}
              </ol>
            )}
          </section>

          {saveError && (
            <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">
              {saveError}
            </p>
          )}

          {saved ? (
            <section className="rs-card-pad flex flex-col items-center gap-3 border-emerald-200 bg-emerald-50/50 text-center">
              <CircleCheck className="size-9 text-emerald-600" aria-hidden="true" />
              <p className="text-base font-extrabold text-slate-900">{saved.message}</p>
              <p className="text-sm text-slate-500">
                Thêm mới <span className="font-bold tabular-nums">{saved.result.savedCount}</span> · Cập nhật <span className="font-bold tabular-nums">{saved.result.updatedCount}</span> sản phẩm
                {!saved.result.persisted && mode === 'offline' ? ' (chưa lưu vào cơ sở dữ liệu)' : ''}.
              </p>
              <div className="flex flex-wrap justify-center gap-2 pt-1">
                <Link href="/cabinet" className="rs-btn-primary">
                  Xem Tủ đồ cá nhân
                </Link>
                <button type="button" onClick={restart} className="rs-btn-outline">
                  Kiểm toán thêm
                </button>
              </div>
            </section>
          ) : (
            <div className="flex items-center justify-between">
              <button type="button" onClick={() => setStep(2)} className="rs-btn-ghost" disabled={pending}>
                <ArrowLeft className="size-4" aria-hidden="true" />
                Gắn nhãn lại
              </button>
              <button type="button" onClick={submit} disabled={pending} className="rs-btn-primary">
                {pending ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <Check className="size-4" aria-hidden="true" />}
                Lưu vào tủ đồ & khóa Blacklist
              </button>
            </div>
          )}
        </div>
      )}

      {/* Modal quét mã vạch / QR bằng Camera sau (hỗ trợ Safari iOS & Chrome Android) */}
      <BarcodeScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onDecoded={(code) => void handleBarcodeDecoded(code)}
      />
    </div>
  );
}
