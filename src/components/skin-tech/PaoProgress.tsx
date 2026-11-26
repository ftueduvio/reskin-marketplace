import type { PaoStatusResult, PaoTier } from '@/lib/domain/pao';
import { cn } from '@/lib/utils';

const TIER_STYLE: Record<PaoTier, { bar: string; text: string; label: string }> = {
  green: { bar: 'bg-emerald-500', text: 'text-emerald-700', label: 'An toàn' },
  yellow: { bar: 'bg-amber-400', text: 'text-amber-700', label: 'Đang dùng' },
  red: { bar: 'bg-rose-500', text: 'text-rose-700', label: 'Sắp hết hạn' },
  expired: { bar: 'bg-slate-700', text: 'text-slate-800', label: 'Hết hạn' },
};

interface PaoProgressProps {
  readonly status: PaoStatusResult;
  readonly className?: string;
}

/** Thanh tiến trình PAO 4 nấc: Xanh (0–30%) · Vàng (31–79%) · Đỏ (80–99%) · Hết hạn (≥100%). */
export function PaoProgress({ status, className }: PaoProgressProps) {
  if (!status.isOpened) {
    return (
      <div className={className}>
        <div className="mb-1.5 flex items-center justify-between text-xs">
          <span className="font-semibold text-slate-500">PAO</span>
          <span className="text-slate-400">Chưa mở nắp — chưa đếm ngược</span>
        </div>
        <div className="h-2 rounded-full bg-slate-100" />
      </div>
    );
  }

  const style = TIER_STYLE[status.tier];
  const width = Math.max(status.isExpired ? 100 : 4, status.elapsedPercent);

  return (
    <div className={className}>
      <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
        <span className={cn('font-semibold', style.text)}>
          {style.label} · <span className="tabular-nums">{status.elapsedPercent}%</span>
        </span>
        <span className={cn('truncate text-right font-medium tabular-nums', style.text)}>{status.remainingLabel}</span>
      </div>
      <div
        className="h-2 overflow-hidden rounded-full bg-slate-100"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={status.elapsedPercent}
        aria-label={`Tiến trình PAO: ${status.remainingLabel}`}
      >
        <div
          className={cn(
            'h-full rounded-full transition-[width] duration-500',
            style.bar,
            status.isExpired && 'bg-[repeating-linear-gradient(45deg,#334155,#334155_6px,#475569_6px,#475569_12px)]'
          )}
          style={{ width: `${width}%` }}
        />
      </div>
      {status.safeUntilDate && (
        <p className="mt-1 text-[11px] tabular-nums text-slate-400">Hết hạn an toàn: {status.safeUntilDate.split('-').reverse().join('/')}</p>
      )}
    </div>
  );
}
