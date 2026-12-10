'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Bell, CheckCheck } from 'lucide-react';
import type { NotificationRow } from '@/types/database';
import { markNotificationsReadAction } from '@/actions/notifications';
import { cn, formatProductTitle } from '@/lib/utils';

interface NotificationBellProps {
  readonly notifications: readonly NotificationRow[];
  readonly unreadCount: number;
}

const timeFormatter = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
});

export function NotificationBell({ notifications, unreadCount }: NotificationBellProps) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const markAllRead = () => {
    startTransition(async () => {
      await markNotificationsReadAction();
      router.refresh();
    });
  };

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={unreadCount > 0 ? `Thông báo (${unreadCount} chưa đọc)` : 'Thông báo'}
        className="relative flex size-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50"
      >
        <Bell className="size-[18px]" aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="absolute -right-1.5 -top-1.5 flex min-w-5 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold leading-5 tabular-nums text-white ring-2 ring-white">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Danh sách thông báo"
          className="absolute right-0 top-12 z-50 w-[min(92vw,380px)] animate-pop-in overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-pop"
        >
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <p className="text-sm font-bold text-slate-900">Thông báo</p>
            <button
              type="button"
              onClick={markAllRead}
              disabled={pending || unreadCount === 0}
              className="inline-flex items-center gap-1 text-xs font-semibold text-jade-700 transition hover:text-jade-800 disabled:text-slate-300"
            >
              <CheckCheck className="size-3.5" aria-hidden="true" />
              Đánh dấu đã đọc
            </button>
          </div>

          <ul className="max-h-[360px] divide-y divide-slate-100 overflow-y-auto">
            {notifications.length === 0 && (
              <li className="px-4 py-10 text-center text-sm text-slate-400">Bạn chưa có thông báo nào.</li>
            )}
            {notifications.map((n) => {
              const content = (
                <div className="flex gap-3 px-4 py-3">
                  <span
                    className={cn('mt-1.5 size-2 shrink-0 rounded-full', n.is_read ? 'bg-slate-200' : 'bg-jade-700')}
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1">
                    <p className={cn('text-sm leading-snug', n.is_read ? 'text-slate-600' : 'font-semibold text-slate-900')}>
                      {formatProductTitle(n.title)}
                    </p>
                    {n.body && (
                      <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-slate-500">
                        {formatProductTitle(n.body)}
                      </p>
                    )}
                    <p className="mt-1 text-[11px] tabular-nums text-slate-400">
                      {timeFormatter.format(new Date(n.created_at))}
                    </p>
                  </div>
                </div>
              );
              return (
                <li key={n.id}>
                  {n.link_url ? (
                    <Link href={n.link_url} onClick={() => setOpen(false)} className="block transition hover:bg-slate-50">
                      {content}
                    </Link>
                  ) : (
                    content
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
