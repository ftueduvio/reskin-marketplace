import { memo } from 'react';
import type { CompatibilityTier } from '@/lib/domain/compatibility';
import { cn } from '@/lib/utils';

interface CompatibilityRingProps {
  readonly score: number;
  readonly tier: CompatibilityTier;
  readonly compact?: boolean;
  readonly className?: string;
}

const TIER_META: Record<
  CompatibilityTier,
  {
    readonly stroke: string;
    readonly track: string;
    readonly text: string;
    readonly bg: string;
    readonly border: string;
    readonly shortLabel: string;
  }
> = {
  green: {
    stroke: '#0f766e',
    track: '#ccfbf1',
    text: 'text-jade-800',
    bg: 'bg-jade-50/70',
    border: 'border-jade-100',
    shortLabel: 'Rất hợp',
  },
  yellow: {
    stroke: '#d97706',
    track: '#fef3c7',
    text: 'text-amber-800',
    bg: 'bg-amber-50/70',
    border: 'border-amber-200/80',
    shortLabel: 'Cân nhắc',
  },
  red: {
    stroke: '#e11d48',
    track: '#ffe4e6',
    text: 'text-rose-700',
    bg: 'bg-rose-50/70',
    border: 'border-rose-200/80',
    shortLabel: 'Tránh dùng',
  },
};

/**
 * Vòng tròn điểm tương thích làn da kiểu Trynest (91/100 Rất hợp · 82/100 Cân nhắc · 55/100 Tránh dùng).
 */
export const CompatibilityRing = memo(function CompatibilityRing({ score, tier, compact = false, className }: CompatibilityRingProps) {
  const meta = TIER_META[tier];
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const radius = compact ? 15 : 22;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  if (compact) {
    return (
      <div
        className={cn(
          'inline-flex items-center gap-2 rounded-xl border px-2.5 py-1.5',
          meta.bg,
          meta.border,
          className
        )}
      >
        <svg width="36" height="36" viewBox="0 0 36 36" className="-rotate-90 shrink-0" aria-hidden="true">
          <circle cx="18" cy="18" r={radius} fill="none" stroke={meta.track} strokeWidth="3.5" />
          <circle
            cx="18"
            cy="18"
            r={radius}
            fill="none"
            stroke={meta.stroke}
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
          />
        </svg>
        <div className="leading-tight">
          <p className={cn('text-sm font-extrabold tabular-nums', meta.text)}>
            {clamped}
            <span className="text-[11px] font-semibold opacity-60">/100</span>
          </p>
          <p className={cn('text-[11px] font-semibold', meta.text)}>{meta.shortLabel}</p>
        </div>
      </div>
    );
  }

  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded-2xl border px-4 py-3 text-center',
        meta.bg,
        meta.border,
        className
      )}
    >
      <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">Độ hợp da</p>
      <div className="relative flex size-14 items-center justify-center">
        <svg width="56" height="56" viewBox="0 0 56 56" className="-rotate-90" aria-hidden="true">
          <circle cx="28" cy="28" r={radius} fill="none" stroke={meta.track} strokeWidth="4.5" />
          <circle
            cx="28"
            cy="28"
            r={radius}
            fill="none"
            stroke={meta.stroke}
            strokeWidth="4.5"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
          />
        </svg>
        <span className={cn('absolute text-base font-extrabold tabular-nums', meta.text)}>{clamped}</span>
      </div>
      <p className={cn('mt-1 text-xs font-bold', meta.text)}>{meta.shortLabel}</p>
    </div>
  );
});
