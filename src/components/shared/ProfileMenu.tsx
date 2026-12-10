'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Archive, ChevronDown, LoaderCircle, LogOut, Mail, Phone, Sparkles } from 'lucide-react';
import { signOutAccountAction } from '@/actions/auth';
import {
  INTRO_DONE_SESSION_KEY,
  INTRO_PENDING_SESSION_KEY,
  PLAY_INTRO_SESSION_KEY,
  clearActiveLocalUser,
  computeInitials,
  getActiveLocalUser,
  type ActiveAuthUser,
} from '@/lib/auth-storage';
import { clearQuizFlowState } from '@/lib/skin-quiz-storage';
import { cn, formatVnd } from '@/lib/utils';

interface ProfileMenuProps {
  readonly userName: string;
  readonly initials: string;
  readonly email: string | null;
  readonly phone: string | null;
  readonly skinLabel: string | null;
  readonly walletBalance: number;
}

export function ProfileMenu({
  userName,
  initials,
  email,
  phone,
  skinLabel,
  walletBalance,
}: ProfileMenuProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [localUser, setLocalUser] = useState<ActiveAuthUser | null>(null);
  const [pending, startTransition] = useTransition();
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setLocalUser(getActiveLocalUser());
  }, [userName, email]);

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

  const displayName = userName || localUser?.fullName || 'Thành viên ReSkin';
  const displayInitials = computeInitials(displayName) || initials;
  const displayEmail = email || localUser?.email || null;
  const displayPhone = phone || localUser?.phone || null;
  const displaySkin = skinLabel ?? 'Chưa khảo sát';

  const handleLogout = () => {
    startTransition(async () => {
      await signOutAccountAction();
      clearActiveLocalUser();
      clearQuizFlowState();
      try {
        window.sessionStorage.removeItem(PLAY_INTRO_SESSION_KEY);
        window.sessionStorage.removeItem(INTRO_PENDING_SESSION_KEY);
        window.sessionStorage.removeItem(INTRO_DONE_SESSION_KEY);
      } catch {
        // Bỏ qua
      }
      setOpen(false);
      router.replace('/auth');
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
        className="flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white pl-1 pr-2 transition hover:bg-slate-50 sm:h-10 sm:gap-2 sm:pl-1.5 sm:pr-2.5"
      >
        <span className="flex size-7 items-center justify-center rounded-lg bg-forest-900 text-[11px] font-bold text-white">
          {pending ? <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" /> : displayInitials}
        </span>
        <span className="hidden max-w-[210px] truncate text-sm font-semibold text-slate-800 md:block">
          {displayName}
          <span className="font-medium text-slate-400"> · {displaySkin}</span>
        </span>
        <ChevronDown
          className={cn('size-4 text-slate-400 transition', open && 'rotate-180')}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Tài khoản cá nhân"
          className="absolute right-0 top-12 z-50 w-[min(92vw,300px)] animate-pop-in overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-pop"
        >
          <div className="space-y-2 border-b border-slate-100 bg-slate-50/70 px-4 py-3.5">
            <div className="flex items-center gap-2.5">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-forest-900 text-xs font-extrabold text-white">
                {displayInitials}
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-slate-900">{displayName}</p>
                <p className="truncate text-xs font-medium text-jade-700">{displaySkin}</p>
              </div>
            </div>

            {(displayEmail || displayPhone) && (
              <div className="space-y-1 pt-0.5 text-xs text-slate-500">
                {displayEmail && (
                  <p className="flex items-center gap-1.5 truncate">
                    <Mail className="size-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                    <span className="truncate">{displayEmail}</span>
                  </p>
                )}
                {displayPhone && (
                  <p className="flex items-center gap-1.5 tabular-nums">
                    <Phone className="size-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                    <span>{displayPhone}</span>
                  </p>
                )}
              </div>
            )}

            <p className="border-t border-slate-200/60 pt-2 text-sm tabular-nums text-slate-600">
              Số dư ví: <span className="font-bold text-forest-900">{formatVnd(walletBalance)}</span>
            </p>
          </div>

          <div className="space-y-2 p-3">
            <div className="flex flex-col gap-1.5">
              <Link
                href="/skin-quiz"
                onClick={() => setOpen(false)}
                className="rs-btn-outline rs-btn-sm w-full justify-center"
              >
                <Sparkles className="size-3.5" aria-hidden="true" />
                Hồ sơ da
              </Link>
              <Link
                href="/cabinet"
                onClick={() => setOpen(false)}
                className="rs-btn-outline rs-btn-sm w-full justify-center"
              >
                <Archive className="size-3.5" aria-hidden="true" />
                Tủ đồ sản phẩm của bạn
              </Link>
            </div>

            <button
              type="button"
              disabled={pending}
              onClick={handleLogout}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50/70 px-3 py-2 text-xs font-bold text-rose-700 transition hover:bg-rose-100 disabled:opacity-50"
            >
              {pending ? (
                <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <LogOut className="size-3.5" aria-hidden="true" />
              )}
              Đăng xuất
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
