import { cn } from '@/lib/utils';

interface VolumeProgressProps {
  readonly remainingVolume: number;
  readonly totalVolume: number;
  readonly unit?: string;
  readonly showCaption?: boolean;
  readonly framed?: boolean;
  readonly className?: string;
}

/**
 * Thanh hiển thị Dung tích còn lại tách biệt hoàn toàn với thanh Hạn sử dụng sau mở nắp:
 * - Tỷ lệ % tính trực tiếp từ remainingVolume / totalVolume.
 * - Màu xanh ngọc ReSkin khi >= 60%, màu vàng hổ phách khi < 60%.
 */
export function VolumeProgress({
  remainingVolume,
  totalVolume,
  unit = 'ml',
  showCaption = true,
  framed = true,
  className,
}: VolumeProgressProps) {
  const safeTotal = totalVolume > 0 ? totalVolume : 1;
  const clampedRemaining = Math.max(0, Math.min(safeTotal, remainingVolume));
  const percent = Math.max(0, Math.min(100, Math.round((clampedRemaining / safeTotal) * 100)));
  const isHigh = percent >= 60;

  return (
    <div
      className={cn(
        framed && 'rounded-2xl border border-slate-200/80 bg-slate-50/60 p-3.5',
        className
      )}
    >
      <div className="mb-2 flex items-center justify-between gap-2 text-xs">
        <span className={cn('font-bold', isHigh ? 'text-jade-800' : 'text-amber-700')}>
          Dung tích còn lại · <span className="tabular-nums">{percent}%</span>
        </span>
        <span className="shrink-0 font-bold tabular-nums text-slate-800">
          {remainingVolume} / {totalVolume} {unit}
        </span>
      </div>

      <div
        className="h-2.5 overflow-hidden rounded-full bg-slate-200/70"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-label={`Dung tích còn lại: ${percent}% (${remainingVolume}/${totalVolume} ${unit})`}
      >
        <div
          className={cn(
            'h-full rounded-full transition-[width] duration-500',
            isHigh ? 'bg-jade-600' : 'bg-amber-400'
          )}
          style={{ width: `${Math.max(percent > 0 ? 4 : 0, percent)}%` }}
        />
      </div>

      {showCaption && (
        <p className="mt-1.5 text-[11px] leading-snug text-slate-500">
          Đã kiểm chứng thực tế qua ảnh soi đèn flash / cận cảnh đầu cọ
        </p>
      )}
    </div>
  );
}
