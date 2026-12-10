'use client';

import { useState, useTransition } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Clock,
  Contrast,
  Droplets,
  LoaderCircle,
  ShieldAlert,
  Sparkles,
  Wind,
  type LucideIcon,
} from 'lucide-react';
import type { SkinType, Undertone } from '@/types/database';
import type { SavedDigitalSkinId } from '@/types/skin-tech';
import { saveDigitalSkinIdAction } from '@/actions/skin-profile';
import {
  ACTIVE_OPTIONS,
  IRRITATION_OPTIONS,
  SKIN_TYPE_OPTIONS,
  UNDERTONE_OPTIONS,
  deriveSkinConcerns,
} from '@/lib/skin-profile-options';
import { markQuizCompleted } from '@/lib/skin-quiz-storage';
import { cn } from '@/lib/utils';

const SKIN_ICON: Record<string, LucideIcon> = {
  oily: Droplets,
  dry: Wind,
  combination: Contrast,
  sensitive: ShieldAlert,
};

const STEP_TITLES = [
  {
    title: 'Loại da của bạn là gì?',
    hint: 'Chọn 1 mô tả đúng nhất với làn da bạn vào cuối ngày.',
  },
  {
    title: 'Sắc độ da của bạn là gì?',
    hint: 'Dùng để gợi ý màu son và phấn nước phù hợp. Nhìn mạch máu ở cổ tay dưới ánh sáng tự nhiên.',
  },
  {
    title: 'Bạn từng kích ứng với gì?',
    hint: 'Chọn tất cả những gì từng khiến da đỏ, ngứa, châm chích hoặc nổi mụn.',
  },
  {
    title: 'Bạn đang dùng hoạt chất nào?',
    hint: 'Giúp ReSkin cảnh báo xung đột khi bạn xem sản phẩm khác.',
  },
] as const;

interface ChoiceCardProps {
  readonly selected: boolean;
  readonly onClick: () => void;
  readonly title: string;
  readonly description: string;
  readonly leading?: React.ReactNode;
  readonly multi?: boolean;
}

function ChoiceCard({ selected, onClick, title, description, leading, multi }: ChoiceCardProps) {
  return (
    <button
      type="button"
      role={multi ? 'checkbox' : 'radio'}
      aria-checked={selected}
      onClick={onClick}
      className={cn(
        'group relative flex w-full items-start gap-3.5 rounded-2xl border p-4 text-left transition',
        selected
          ? 'border-forest-900 bg-forest-50 ring-1 ring-forest-900'
          : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60'
      )}
    >
      {leading}
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-bold text-slate-900">{title}</span>
        <span className="mt-0.5 block text-xs leading-relaxed text-slate-500">{description}</span>
      </span>
      <span
        className={cn(
          'mt-0.5 flex size-5 shrink-0 items-center justify-center border transition',
          multi ? 'rounded-md' : 'rounded-full',
          selected ? 'border-forest-900 bg-forest-900 text-white' : 'border-slate-300 bg-white'
        )}
        aria-hidden="true"
      >
        {selected && <Check className="size-3.5" />}
      </span>
    </button>
  );
}

export interface InlineSkinQuizProps {
  readonly hasExistingProfile: boolean;
  /** Callback khi người dùng bấm nút "Bỏ qua" ở góc trên bên phải thẻ khảo sát */
  readonly onSkip?: () => void;
  /** Callback ngay sau khi lưu thành công Digital Skin ID */
  readonly onComplete?: (saved: SavedDigitalSkinId, message: string | null) => void;
}

export function InlineSkinQuiz({
  hasExistingProfile,
  onSkip,
  onComplete,
}: InlineSkinQuizProps) {
  const [step, setStep] = useState(0);
  const [skinType, setSkinType] = useState<SkinType | null>(null);
  const [undertone, setUndertone] = useState<Undertone | null>(null);
  const [irritation, setIrritation] = useState<string[]>([]);
  const [actives, setActives] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const toggleExclusive = (current: string[], id: string): string[] => {
    if (id === 'none') return current.includes('none') ? [] : ['none'];
    const withoutNone = current.filter((x) => x !== 'none');
    return withoutNone.includes(id) ? withoutNone.filter((x) => x !== id) : [...withoutNone, id];
  };

  const canContinue =
    (step === 0 && skinType !== null) ||
    (step === 1 && undertone !== null) ||
    (step === 2 && irritation.length > 0) ||
    (step === 3 && actives.length > 0);

  const progress = Math.round(((step + (canContinue ? 1 : 0)) / 4) * 100);

  const finish = () => {
    if (!skinType || !undertone) return;
    setError(null);
    startTransition(async () => {
      const response = await saveDigitalSkinIdAction({
        skin_type: skinType,
        undertone,
        irritation_history: IRRITATION_OPTIONS.filter((o) => irritation.includes(o.id)).flatMap((o) => [...o.values]),
        active_ingredients: ACTIVE_OPTIONS.filter((o) => actives.includes(o.id)).flatMap((o) => [...o.values]),
        skin_concerns: deriveSkinConcerns(skinType),
      });
      if (!response.ok) {
        setError(response.error);
        return;
      }
      markQuizCompleted();
      onComplete?.(response.data, response.message ?? null);
    });
  };

  const meta = STEP_TITLES[step] ?? STEP_TITLES[0];

  return (
    <section aria-label="Khảo sát cơ địa da 45 giây" className="w-full max-w-3xl">
      <div className="rs-card overflow-hidden border-jade-200/80 shadow-pop ring-1 ring-jade-100/70">
        {/* Header tiến độ + nút Bỏ qua */}
        <div className="border-b border-slate-100 bg-gradient-to-r from-jade-50/60 via-white to-forest-50/40 px-5 py-4 sm:px-6">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-forest-900 px-2.5 py-0.5 text-[11px] font-bold text-white">
                <Sparkles className="size-3 text-jade-100" aria-hidden="true" />
                Khảo sát cơ địa da
              </span>
              <span className="font-bold uppercase tracking-wider text-jade-700">
                Bước <span className="tabular-nums">{step + 1}</span>/4
              </span>
            </div>

            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1.5 font-medium text-slate-400">
                <Clock className="size-3.5" aria-hidden="true" />
                ~45 giây · <span className="tabular-nums">{progress}%</span>
              </span>
              {onSkip && (
                <button
                  type="button"
                  onClick={onSkip}
                  disabled={pending}
                  className="rounded-lg px-2.5 py-1 text-xs font-semibold text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 disabled:opacity-50"
                >
                  Bỏ qua
                </button>
              )}
            </div>
          </div>

          <div
            className="h-2 overflow-hidden rounded-full bg-slate-100"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress}
            aria-label="Tiến độ quiz"
          >
            <div
              className="h-full rounded-full bg-gradient-to-r from-forest-900 to-jade-700 transition-[width] duration-500"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>

        {/* Nội dung từng bước */}
        <div key={step} className="animate-fade-up px-5 py-6 sm:px-6">
          {hasExistingProfile && step === 0 && (
            <p className="mb-4 rounded-xl bg-jade-50 px-3.5 py-2.5 text-xs text-jade-800">
              Bạn đã có Hồ sơ cơ địa da. Hoàn thành lại khảo sát sẽ cập nhật hồ sơ hiện tại.
            </p>
          )}
          <h1 className="text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl">
            {meta.title}
          </h1>
          <p className="mt-1 text-sm text-slate-500">{meta.hint}</p>

          <div
            className="mt-5 grid gap-3 sm:grid-cols-2"
            role={step === 2 || step === 3 ? 'group' : 'radiogroup'}
            aria-label={meta.title}
          >
            {step === 0 &&
              SKIN_TYPE_OPTIONS.map((option) => {
                const Icon = SKIN_ICON[option.value] ?? Droplets;
                return (
                  <ChoiceCard
                    key={option.value}
                    selected={skinType === option.value}
                    onClick={() => setSkinType(option.value)}
                    title={option.label}
                    description={option.description}
                    leading={
                      <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-jade-50 text-jade-700">
                        <Icon className="size-5" aria-hidden="true" />
                      </span>
                    }
                  />
                );
              })}

            {step === 1 &&
              UNDERTONE_OPTIONS.map((option) => (
                <ChoiceCard
                  key={option.value}
                  selected={undertone === option.value}
                  onClick={() => setUndertone(option.value)}
                  title={option.label}
                  description={`${option.veinHint} ${option.sunHint}`}
                  leading={
                    <span className="flex w-14 shrink-0 flex-col items-center gap-1.5 pt-1" aria-hidden="true">
                      <span className="relative block h-9 w-full overflow-hidden rounded-lg bg-gradient-to-b from-orange-100 to-orange-200 ring-1 ring-orange-200/60">
                        <span
                          className="absolute inset-x-1.5 top-1/2 h-1 -translate-y-1/2 rounded-full"
                          style={{ background: option.veinColor }}
                        />
                        <span
                          className="absolute inset-x-3 top-[30%] h-0.5 rounded-full opacity-60"
                          style={{ background: option.veinColor }}
                        />
                      </span>
                      <span className="text-[10px] font-semibold text-slate-400">Cổ tay</span>
                    </span>
                  }
                />
              ))}

            {step === 2 &&
              IRRITATION_OPTIONS.map((option) => (
                <ChoiceCard
                  key={option.id}
                  multi
                  selected={irritation.includes(option.id)}
                  onClick={() => setIrritation((prev) => toggleExclusive(prev, option.id))}
                  title={option.label}
                  description={option.description}
                />
              ))}

            {step === 3 &&
              ACTIVE_OPTIONS.map((option) => (
                <ChoiceCard
                  key={option.id}
                  multi
                  selected={actives.includes(option.id)}
                  onClick={() => setActives((prev) => toggleExclusive(prev, option.id))}
                  title={option.label}
                  description={option.description}
                />
              ))}
          </div>

          {error && (
            <p role="alert" className="mt-4 rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
              {error}
            </p>
          )}
        </div>

        {/* Footer điều hướng bước */}
        <div className="flex items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/60 px-5 py-4 sm:px-6">
          <button
            type="button"
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            disabled={step === 0 || pending}
            className="rs-btn-ghost"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Quay lại
          </button>
          {step < 3 ? (
            <button
              type="button"
              onClick={() => setStep((s) => s + 1)}
              disabled={!canContinue}
              className="rs-btn-primary"
            >
              Tiếp tục
              <ArrowRight className="size-4" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              onClick={finish}
              disabled={!canContinue || pending}
              className="rs-btn-primary"
            >
              {pending ? (
                <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <Check className="size-4" aria-hidden="true" />
              )}
              Lưu Hồ sơ cơ địa da
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
