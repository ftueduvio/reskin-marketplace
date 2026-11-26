'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Archive, Check, ChevronDown, LoaderCircle, Sparkles } from 'lucide-react';
import { switchDemoUser } from '@/actions/demo-session';
import { DEMO_USERS } from '@/lib/demo-users';
import { cn, formatVnd } from '@/lib/utils';

interface ProfileMenuProps {
  readonly activeUserId: string;
  readonly userName: string;
  readonly roleLabel: string;
  readonly initials: string;
  readonly skinLabel: string | null;
  readonly walletBalance: number;
}

const ROLE_BADGE: Record<string, string> = {
  buyer: 'bg-jade-50 text-jade-800 border-jade-100',
  seller: 'bg-amber-50 text-amber-800 border-amber-100',
  arbiter: 'bg-violet-50 text-violet-800 border-violet-100',
};

export function ProfileMenu({ activeUserId, userName, roleLabel, initials, skinLabel, walletBalance }: ProfileMenuProps) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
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

  const switchTo = (userId: string) => {
    if (userId === activeUserId) {
      setOpen(false);
      return;
    }
    setError(null);
    startTransition(async () => {
      const result = await switchDemoUser(userId);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setOpen(false);
      router.refresh();
    });
  };

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white pl-1.5 pr-2.5 transition hover:bg-slate-50"
      >
        <span className="flex size-7 items-center justify-center rounded-lg bg-forest-900 text-[11px] font-bold text-white">
          {pending ? <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" /> : initials}
        </span>
        <span className="hidden max-w-[190px] truncate text-sm font-semibold text-slate-800 md:block">
          {userName}
          <span className="font-medium text-slate-400"> · {skinLabel ?? roleLabel}</span>
        </span>
        <ChevronDown className={cn('size-4 text-slate-400 transition', open && 'rotate-180')} aria-hidden="true" />
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Chuyển vai demo"
          className="absolute right-0 top-12 z-50 w-[min(92vw,330px)] animate-pop-in overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-pop"
        >
          <div className="border-b border-slate-100 bg-slate-50/70 px-4 py-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Chuyển vai demo (không cần mật khẩu)</p>
            <p className="mt-1 text-sm tabular-nums text-slate-600">
              Số dư ví: <span className="font-bold text-forest-900">{formatVnd(walletBalance)}</span>
            </p>
          </div>

          <ul className="p-1.5">
            {DEMO_USERS.map((user) => {
              const active = user.id === activeUserId;
              return (
                <li key={user.id}>
                  <button
                    type="button"
                    role="menuitemradio"
                    aria-checked={active}
                    disabled={pending}
                    onClick={() => switchTo(user.id)}
                    className={cn(
                      'flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition',
                      active ? 'bg-forest-50' : 'hover:bg-slate-50'
                    )}
                  >
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-forest-900 text-xs font-bold text-white">
                      {user.initials}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className="truncate text-sm font-semibold text-slate-900">{user.shortName}</span>
                        <span className={cn('rs-chip !px-1.5 !py-0 text-[10px]', ROLE_BADGE[user.role])}>{user.roleLabel}</span>
                      </span>
                      <span className="block truncate text-xs text-slate-500">{user.description}</span>
                    </span>
                    {active && <Check className="size-4 shrink-0 text-jade-700" aria-hidden="true" />}
                  </button>
                </li>
              );
            })}
          </ul>

          {error && <p className="mx-3 mb-2 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</p>}

          <div className="grid grid-cols-2 gap-2 border-t border-slate-100 p-3">
            <Link href="/skin-quiz" onClick={() => setOpen(false)} className="rs-btn-outline rs-btn-sm">
              <Sparkles className="size-3.5" aria-hidden="true" />
              Hồ sơ da
            </Link>
            <Link href="/cabinet" onClick={() => setOpen(false)} className="rs-btn-outline rs-btn-sm">
              <Archive className="size-3.5" aria-hidden="true" />
              Tủ đồ da
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
