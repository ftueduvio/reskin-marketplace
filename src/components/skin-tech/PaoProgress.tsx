'use client';

import { useState } from 'react';
import { Info } from 'lucide-react';
import type { PaoStatusResult } from '@/lib/domain/pao';
import { cn } from '@/lib/utils';

interface PaoProgressProps {
  readonly status: PaoStatusResult;
  readonly framed?: boolean;
  readonly className?: string;
}

const PAO_TOOLTIP_TEXT =
  'Tính từ ngày mở nắp lần đầu cộng với thời hạn sử dụng sau mở nắp của nhà sản xuất';

function formatDurationRemaining(remainingDays: number): string {
  if (remainingDays <= 0) return 'Đã quá hạn';
  if (remainingDays <= 30) {
    return `Còn ${Math.max(1, remainingDays)} ngày`;
  }
  const months = Math.max(1, Math.round(remainingDays / 30));
  return `Còn ${months} tháng`;
}

/**
 * Thanh hiển thị Hạn sử dụng sau mở nắp (hiển thị theo % thời hạn CÒN LẠI):
 * - Chưa mở nắp: 100% màu xanh lá, chú thích bắt đầu tính từ ngày khui seal.
 * - Còn > 70%: "Hạn dùng sau mở nắp · Còn [X] tháng" | "Còn [Y]% thời hạn" (xanh lá).
 * - Còn 30%–70%: "Đang sử dụng · Còn [X] tháng" | "Còn [Y]% thời hạn" (vàng hổ phách).
 * - Còn < 30%: "Sắp hết hạn mở nắp · Còn [X] tháng" | "Còn [Y]% thời hạn" (đỏ hồng).
 */
export function PaoProgress({ status, framed = false, className }: PaoProgressProps) {
  const [tooltipOpen, setTooltipOpen] = useState(false);

  // Trường hợp 1: Sản phẩm chưa mở nắp (nguyên seal) và còn hạn trên vỏ
  if (!status.isOpened && !status.isExpired) {
    return (
      <div
        className={cn(
          framed && 'rounded-2xl border border-slate-200/80 bg-slate-50/60 p-3.5',
          className
        )}
      >
        <div className="mb-2 flex items-center justify-between gap-2 text-xs">
          <span className="font-bold text-emerald-700">
            Tình trạng mở nắp · Chưa mở nắp (Nguyên seal)
          </span>
          <span className="shrink-0 font-bold tabular-nums text-emerald-700">
            Còn 100% thời hạn
          </span>
        </div>

        <div
          className="h-2.5 overflow-hidden rounded-full bg-slate-200/70"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={100}
          aria-label="Chưa mở nắp (Nguyên seal), còn 100% thời hạn"
        >
          <div className="h-full w-full rounded-full bg-emerald-500 transition-[width] duration-500" />
        </div>

        <p className="mt-1.5 text-[11px] leading-snug text-slate-500">
          Bắt đầu tính thời hạn mở nắp kể từ ngày khui seal
        </p>
      </div>
    );
  }

  // Trường hợp 2: Đã mở nắp hoặc đã hết hạn
  const remainingPercent = status.isExpired
    ? 0
    : Math.max(1, Math.min(100, 100 - status.elapsedPercent));
  const durationText = formatDurationRemaining(status.remainingDays);

  let leftLabel: string;
  let barClass: string;
  let textClass: string;

  if (status.isExpired) {
    leftLabel = 'Hạn dùng sau mở nắp · Đã quá hạn';
    barClass =
      'bg-[repeating-linear-gradient(45deg,#334155,#334155_6px,#475569_6px,#475569_12px)]';
    textClass = 'text-slate-700';
  } else if (remainingPercent > 70) {
    leftLabel = `Hạn dùng sau mở nắp · ${durationText}`;
    barClass = 'bg-emerald-500';
    textClass = 'text-emerald-700';
  } else if (remainingPercent >= 30) {
    leftLabel = `Đang sử dụng · ${durationText}`;
    barClass = 'bg-amber-400';
    textClass = 'text-amber-700';
  } else {
    leftLabel = `Sắp hết hạn mở nắp · ${durationText}`;
    barClass = 'bg-rose-500';
    textClass = 'text-rose-700';
  }

  const barWidth = status.isExpired ? 100 : Math.max(6, remainingPercent);
  const formattedDate = status.safeUntilDate
    ? status.safeUntilDate.split('-').reverse().join('/')
    : null;

  return (
    <div
      className={cn(
        framed && 'rounded-2xl border border-slate-200/80 bg-slate-50/60 p-3.5',
        className
      )}
    >
      <div className="mb-2 flex items-center justify-between gap-2 text-xs">
        <span className={cn('font-bold', textClass)}>{leftLabel}</span>
        <span className={cn('shrink-0 text-right font-bold tabular-nums', textClass)}>
          Còn {remainingPercent}% thời hạn
        </span>
      </div>

      <div
        className="h-2.5 overflow-hidden rounded-full bg-slate-200/70"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={remainingPercent}
        aria-label={`${leftLabel}, còn ${remainingPercent}% thời hạn`}
      >
        <div
          className={cn('h-full rounded-full transition-[width] duration-500', barClass)}
          style={{ width: `${barWidth}%` }}
        />
      </div>

      {formattedDate && (
        <div className="relative mt-1.5 inline-flex max-w-full flex-wrap items-center gap-1">
          <button
            type="button"
            data-no-press="true"
            title={PAO_TOOLTIP_TEXT}
            onClick={() => setTooltipOpen((prev) => !prev)}
            onMouseEnter={() => setTooltipOpen(true)}
            onMouseLeave={() => setTooltipOpen(false)}
            onBlur={() => setTooltipOpen(false)}
            aria-expanded={tooltipOpen}
            className="inline-flex items-center gap-1 text-left text-[11px] tabular-nums text-slate-500 transition-colors hover:text-forest-900 focus:outline-none"
          >
            <span>Khuyên dùng trước ngày: {formattedDate}</span>
            <Info className="size-3 shrink-0 text-slate-400" aria-hidden="true" />
          </button>

          {tooltipOpen && (
            <div
              role="tooltip"
              className="absolute bottom-full left-0 z-30 mb-1.5 w-64 max-w-[calc(100vw-3rem)] rounded-xl border border-slate-200 bg-slate-900 px-3 py-2 text-[11px] leading-relaxed text-white shadow-lg"
            >
              {PAO_TOOLTIP_TEXT}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
