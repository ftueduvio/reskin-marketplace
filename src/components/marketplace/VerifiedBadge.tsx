'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { BadgeCheck, Camera, FileCheck2, Info, ReceiptText, X } from 'lucide-react';
import { cn } from '@/lib/utils';

interface VerifiedBadgeProps {
  readonly variant?: 'chip' | 'overlay';
  readonly className?: string;
}

const VERIFICATION_LAYERS = [
  {
    step: '1',
    icon: ReceiptText,
    title: 'Hóa đơn mua chính hãng',
    description:
      'Xác nhận nguồn gốc từ gian hàng uy tín như Shopee Mall, Hasaki, Guardian hoặc Watsons.',
  },
  {
    step: '2',
    icon: FileCheck2,
    title: 'Mã lô sản xuất',
    description:
      'Đối chiếu hạn dùng chuẩn và mã dập đáy chai để chống tráo vỏ thật ruột giả.',
  },
  {
    step: '3',
    icon: Camera,
    title: 'Ảnh thực tế soi đèn flash / đầu cọ',
    description:
      'Kiểm chứng trực quan dung tích còn lại và tình trạng vệ sinh sản phẩm.',
  },
] as const;

interface PopoverCoords {
  top: number;
  left: number;
  width: number;
  placement: 'bottom' | 'top';
}

/**
 * Huy hiệu "3 mức an toàn" tương tác (hover trên máy tính, chạm/bấm trên điện thoại)
 * hiển thị Popover giải thích 3 lớp kiểm chứng bằng tiếng Việt dễ hiểu.
 */
export function VerifiedBadge({ variant = 'chip', className }: VerifiedBadgeProps) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<PopoverCoords | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const popoverId = useId();

  const clearCloseTimer = () => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  const updatePosition = useCallback(() => {
    const el = triggerRef.current;
    if (!el || typeof window === 'undefined') return;
    const rect = el.getBoundingClientRect();
    const viewportW = window.innerWidth;
    const viewportH = window.innerHeight;
    const width = Math.min(328, viewportW - 24);
    const estimatedHeight = 250;

    let left = rect.left;
    if (left + width > viewportW - 12) {
      left = viewportW - width - 12;
    }
    if (left < 12) {
      left = 12;
    }

    const spaceBelow = viewportH - rect.bottom;
    const placement: 'bottom' | 'top' =
      spaceBelow < estimatedHeight && rect.top > estimatedHeight ? 'top' : 'bottom';
    const top = placement === 'bottom' ? rect.bottom + 8 : rect.top - 8;

    setCoords({ top, left, width, placement });
  }, []);

  const openPopover = useCallback(() => {
    clearCloseTimer();
    updatePosition();
    setOpen(true);
  }, [updatePosition]);

  const scheduleClose = useCallback(() => {
    clearCloseTimer();
    closeTimerRef.current = setTimeout(() => {
      setOpen(false);
    }, 140);
  }, []);

  useEffect(() => {
    if (!open) return;
    updatePosition();

    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        popoverRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    const onReposition = () => updatePosition();

    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('scroll', onReposition, true);
    window.addEventListener('resize', onReposition);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('scroll', onReposition, true);
      window.removeEventListener('resize', onReposition);
    };
  }, [open, updatePosition]);

  useEffect(() => () => clearCloseTimer(), []);

  const handleClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    clearCloseTimer();
    if (open) {
      setOpen(false);
    } else {
      updatePosition();
      setOpen(true);
    }
  };

  const popoverNode =
    open && coords && typeof document !== 'undefined'
      ? createPortal(
          <div
            ref={popoverRef}
            id={popoverId}
            role="dialog"
            aria-label="Giải thích 3 mức an toàn"
            onMouseEnter={clearCloseTimer}
            onMouseLeave={scheduleClose}
            onClick={(e) => e.stopPropagation()}
            style={{
              position: 'fixed',
              top: coords.top,
              left: coords.left,
              width: coords.width,
              transform: coords.placement === 'top' ? 'translateY(-100%)' : undefined,
            }}
            className="z-[90] animate-pop-in rounded-2xl border border-jade-200/90 bg-white p-4 text-left shadow-pop"
          >
            <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-2.5">
              <div className="flex items-center gap-2">
                <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-forest-900 text-jade-100">
                  <BadgeCheck className="size-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-xs font-extrabold text-forest-900">3 mức an toàn</p>
                  <p className="text-[11px] text-slate-500">
                    3 lớp kiểm chứng minh bạch trước khi mở bán
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Đóng giải thích 3 mức an toàn"
                className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            </div>

            <ol className="mt-3 space-y-2.5">
              {VERIFICATION_LAYERS.map((layer) => {
                const Icon = layer.icon;
                return (
                  <li key={layer.step} className="flex items-start gap-2.5">
                    <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-lg bg-jade-50 text-jade-700 ring-1 ring-jade-100">
                      <Icon className="size-3.5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 text-[11px] leading-relaxed text-slate-600">
                      <span className="font-bold text-slate-900">
                        {layer.step}. {layer.title}:{' '}
                      </span>
                      {layer.description}
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>,
          document.body
        )
      : null;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={handleClick}
        onMouseEnter={openPopover}
        onMouseLeave={scheduleClose}
        aria-expanded={open}
        aria-controls={open ? popoverId : undefined}
        aria-haspopup="dialog"
        className={cn(
          'inline-flex cursor-pointer items-center gap-1 rounded-full transition focus:outline-none focus-visible:ring-2 focus-visible:ring-jade-600/40',
          variant === 'overlay'
            ? 'bg-forest-900/92 px-2 py-0.5 text-[10px] font-bold text-white shadow-xs backdrop-blur-xs hover:bg-forest-800'
            : 'border border-jade-200 bg-jade-50 px-2.5 py-1 text-xs font-semibold text-jade-800 hover:border-jade-400 hover:bg-jade-100/80',
          className
        )}
      >
        <BadgeCheck
          className={cn(
            'shrink-0',
            variant === 'overlay' ? 'size-3 text-jade-100' : 'size-3.5 text-jade-700'
          )}
          aria-hidden="true"
        />
        <span>3 mức an toàn</span>
        <Info
          className={cn(
            'shrink-0 opacity-75',
            variant === 'overlay' ? 'size-2.5 text-jade-100' : 'size-3 text-jade-700'
          )}
          aria-hidden="true"
        />
      </button>
      {popoverNode}
    </>
  );
}
