'use client';

import { useState, useTransition } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import {
  BellRing,
  CalendarClock,
  ChevronDown,
  FastForward,
  FlaskConical,
  LoaderCircle,
  Plus,
  RotateCcw,
} from 'lucide-react';
import type { SimOffsetDays } from '@/lib/simulation-state';
import {
  resetDemoSandboxAction,
  setSimulationOffsetDaysAction,
  triggerAutoReleaseExpiredOrdersAction,
  triggerPaoExpirySweepAction,
} from '@/actions/simulation';
import { topupDemoWalletAction } from '@/actions/escrow';
import { useCompare } from '@/components/marketplace/CompareContext';
import { cn } from '@/lib/utils';

interface SimulationSandboxBarProps {
  readonly initialOffsetDays: SimOffsetDays;
  readonly simulatedDateIso: string;
}

const OFFSET_BUTTONS: readonly { days: SimOffsetDays; label: string }[] = [
  { days: 0, label: '+0 ngày' },
  { days: 25, label: '+25 ngày' },
  { days: 180, label: '+6 tháng' },
  { days: 365, label: '+12 tháng' },
];

/**
 * Thanh công cụ mô phỏng nổi góc dưới bên trái (Simulation Sandbox Bar).
 * Tự động nâng lên khi StickyCompareTray đang mở để không che khuất thao tác so sánh.
 */
export function SimulationSandboxBar({
  initialOffsetDays,
  simulatedDateIso,
}: SimulationSandboxBarProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { compareItems, isTrayCollapsed } = useCompare();

  const [open, setOpen] = useState(false);
  const [offsetDays, setOffsetDays] = useState<SimOffsetDays>(initialOffsetDays);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const trayVisible = compareItems.length > 0 && pathname !== '/compare';
  const bottomOffsetClass = trayVisible
    ? isTrayCollapsed
      ? 'bottom-16'
      : 'bottom-28 sm:bottom-24'
    : 'bottom-4';

  const run = (
    task: () => Promise<{ ok: true; message?: string } | { ok: false; error: string }>,
    onDone?: () => void
  ) => {
    setFeedback(null);
    startTransition(async () => {
      const res = await task();
      if (!res.ok) {
        setFeedback({ type: 'err', text: res.error });
        return;
      }
      setFeedback({ type: 'ok', text: res.message ?? 'Đã thực thi mô phỏng.' });
      onDone?.();
      router.refresh();
    });
  };

  return (
    <div
      className={cn(
        'fixed left-4 z-40 transition-[bottom] duration-200',
        bottomOffsetClass
      )}
    >
      {open ? (
        <div
          role="dialog"
          aria-label="Bảng điều khiển Simulation Sandbox"
          className="w-[min(92vw,340px)] animate-pop-in overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-pop"
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-slate-100 bg-forest-900 px-4 py-3 text-white">
            <div className="flex items-center gap-2">
              <FlaskConical className="size-4 text-jade-100" aria-hidden="true" />
              <div>
                <p className="text-xs font-extrabold tracking-wide">Sandbox Mô phỏng</p>
                <p className="text-[10px] tabular-nums text-forest-200">
                  Mốc ngày: {simulatedDateIso.split('-').reverse().join('/')}
                  {offsetDays > 0 ? ` (+${offsetDays} ngày)` : ' (Thực tế)'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-lg p-1 text-forest-200 transition hover:bg-white/10 hover:text-white"
              aria-label="Thu gọn Sandbox"
            >
              <ChevronDown className="size-4" aria-hidden="true" />
            </button>
          </div>

          <div className="space-y-3.5 p-4">
            {/* 1. Mốc tua thời gian PAO */}
            <div>
              <p className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <CalendarClock className="size-3.5 text-jade-700" aria-hidden="true" />
                Tua đồng hồ mô phỏng PAO
              </p>
              <div className="grid grid-cols-4 gap-1.5">
                {OFFSET_BUTTONS.map((btn) => {
                  const active = offsetDays === btn.days;
                  return (
                    <button
                      key={btn.days}
                      type="button"
                      disabled={pending}
                      onClick={() =>
                        run(
                          () => setSimulationOffsetDaysAction(btn.days),
                          () => setOffsetDays(btn.days)
                        )
                      }
                      className={cn(
                        'rounded-xl border px-1.5 py-1.5 text-[11px] font-bold tabular-nums transition',
                        active
                          ? 'border-forest-900 bg-forest-900 text-white'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-jade-700'
                      )}
                    >
                      {btn.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. Các nút thao tác 1 chạm */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={pending}
                onClick={() => run(() => triggerPaoExpirySweepAction())}
                className="rs-btn-outline rs-btn-sm justify-start border-amber-200 bg-amber-50/70 text-amber-950 hover:bg-amber-100"
              >
                <BellRing className="size-3.5 shrink-0 text-amber-700" aria-hidden="true" />
                Quét cảnh báo PAO
              </button>

              <button
                type="button"
                disabled={pending}
                onClick={() => run(() => triggerAutoReleaseExpiredOrdersAction())}
                className="rs-btn-outline rs-btn-sm justify-start border-jade-200 bg-jade-50/70 text-forest-900 hover:bg-jade-100"
              >
                <FastForward className="size-3.5 shrink-0 text-jade-700" aria-hidden="true" />
                Tua hết 24h Escrow
              </button>

              <button
                type="button"
                disabled={pending}
                onClick={() => run(() => topupDemoWalletAction(500_000))}
                className="rs-btn-outline rs-btn-sm justify-start"
              >
                <Plus className="size-3.5 shrink-0 text-jade-700" aria-hidden="true" />
                Nạp +500.000đ ví
              </button>

              <button
                type="button"
                disabled={pending}
                onClick={() =>
                  run(
                    () => resetDemoSandboxAction(),
                    () => setOffsetDays(0)
                  )
                }
                className="rs-btn-outline rs-btn-sm justify-start border-rose-200 text-rose-700 hover:bg-rose-50"
              >
                <RotateCcw className="size-3.5 shrink-0" aria-hidden="true" />
                Reset dữ liệu mẫu
              </button>
            </div>

            {pending && (
              <p className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                <LoaderCircle className="size-3.5 animate-spin text-jade-700" aria-hidden="true" />
                Đang cập nhật trạng thái mô phỏng…
              </p>
            )}

            {feedback && !pending && (
              <p
                className={cn(
                  'rounded-xl px-3 py-2 text-[11px] font-semibold leading-relaxed',
                  feedback.type === 'err'
                    ? 'bg-rose-50 text-rose-700'
                    : 'bg-emerald-50 text-emerald-800'
                )}
              >
                {feedback.text}
              </p>
            )}
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex h-11 items-center gap-2 rounded-full border border-slate-200 bg-white/95 px-4 text-xs font-extrabold text-forest-900 shadow-pop backdrop-blur-md transition hover:border-jade-700 hover:bg-forest-50"
        >
          <span className="flex size-6 items-center justify-center rounded-full bg-forest-900 text-white">
            <FlaskConical className="size-3.5" aria-hidden="true" />
          </span>
          <span>Sandbox Mô phỏng</span>
          {offsetDays > 0 && (
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold tabular-nums text-amber-900">
              +{offsetDays}d
            </span>
          )}
        </button>
      )}
    </div>
  );
}
