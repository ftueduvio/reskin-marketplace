'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Archive,
  ArrowLeftRight,
  ChevronDown,
  LoaderCircle,
  LogOut,
  Mail,
  Phone,
  Sparkles,
} from 'lucide-react';
import { signOutAccountAction } from '@/actions/auth';
import {
  clearActiveLocalUser,
  computeInitials,
  getActiveLocalUser,
  type ActiveAuthUser,
} from '@/lib/auth-storage';
import {
  PEER_ACCOUNT_INITIALS,
  PEER_ACCOUNT_NAME,
  PRIMARY_ACCOUNT_EMAIL_KEY,
  PRIMARY_ACCOUNT_SNAPSHOT_KEY,
  getPrimaryAccountSnapshot,
  isPeerAccountEmail,
  savePrimaryAccountSnapshot,
  switchPeerAccountClient,
} from '@/lib/peer-account';
import { clearQuizFlowState } from '@/lib/skin-quiz-storage';
import { cn, formatVnd } from '@/lib/utils';

interface ProfileMenuProps {
  readonly userId: string;
  readonly userName: string;
  readonly initials: string;
  readonly email: string | null;
  readonly phone: string | null;
  readonly skinLabel: string | null;
  readonly walletBalance: number;
}

export function ProfileMenu({
  userId,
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
  const [primarySnapshot, setPrimarySnapshot] = useState<ActiveAuthUser | null>(null);
  const [switchError, setSwitchError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [switching, startSwitchTransition] = useTransition();
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const active = getActiveLocalUser();
    setLocalUser(active);
    if (email && !isPeerAccountEmail(email)) {
      savePrimaryAccountSnapshot({
        id: userId,
        fullName: userName,
        email,
        phone: phone ?? '',
        initials: initials || computeInitials(userName),
        mode: active?.mode ?? 'local',
      });
    }
    setPrimarySnapshot(getPrimaryAccountSnapshot());
  }, [userId, userName, initials, email, phone]);

  useEffect(() => {
    if (!open) return;
    setPrimarySnapshot(getPrimaryAccountSnapshot());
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

  // Ưu tiên dữ liệu server vừa đồng bộ (sau peer-switch hoặc đăng nhập) để tên/avatar đổi ngay
  const displayEmail = email || localUser?.email || null;
  const displayName = userName || localUser?.fullName || 'Thành viên ReSkin';
  const displayInitials = computeInitials(displayName) || initials;
  const displayPhone = phone || localUser?.phone || null;
  const displaySkin = skinLabel ?? 'Chưa khảo sát';

  const isCurrentlyPeer = isPeerAccountEmail(displayEmail);
  const primaryName = primarySnapshot?.fullName || 'Tài khoản chính';
  const primaryInitials = primarySnapshot?.initials || computeInitials(primaryName);
  const busy = pending || switching;

  const handlePeerSwitch = () => {
    setSwitchError(null);
    startSwitchTransition(async () => {
      const target = isCurrentlyPeer ? 'primary' : 'peer';
      const res = await switchPeerAccountClient(target, {
        id: userId,
        fullName: displayName,
        email: displayEmail,
        phone: displayPhone,
        initials: displayInitials,
      });

      if (!res.ok) {
        setSwitchError(res.error);
        return;
      }

      setLocalUser(res.user);
      setPrimarySnapshot(getPrimaryAccountSnapshot());
      setOpen(false);
      router.refresh();
    });
  };

  const handleLogout = () => {
    startTransition(async () => {
      await signOutAccountAction();
      clearActiveLocalUser();
      clearQuizFlowState();
      try {
        window.localStorage.removeItem(PRIMARY_ACCOUNT_EMAIL_KEY);
        window.localStorage.removeItem(PRIMARY_ACCOUNT_SNAPSHOT_KEY);
      } catch {
        // ignore storage errors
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
        onClick={() => {
          setSwitchError(null);
          setOpen((v) => !v);
        }}
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white pl-1 pr-2 transition hover:bg-slate-50 sm:h-10 sm:gap-2 sm:pl-1.5 sm:pr-2.5"
      >
        <span
          className={cn(
            'flex size-7 items-center justify-center rounded-lg text-[11px] font-bold text-white',
            isCurrentlyPeer ? 'bg-jade-700' : 'bg-forest-900'
          )}
        >
          {busy ? (
            <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
          ) : (
            displayInitials
          )}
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
          className="absolute right-0 top-12 z-50 w-[min(92vw,312px)] animate-pop-in overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-pop"
        >
          <div className="space-y-2 border-b border-slate-100 bg-slate-50/70 px-4 py-3.5">
            <div className="flex items-center gap-2.5">
              <span
                className={cn(
                  'flex size-9 shrink-0 items-center justify-center rounded-xl text-xs font-extrabold text-white',
                  isCurrentlyPeer ? 'bg-jade-700' : 'bg-forest-900'
                )}
              >
                {displayInitials}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <p className="truncate text-sm font-bold text-slate-900">{displayName}</p>
                  {isCurrentlyPeer && (
                    <span className="shrink-0 rounded-md bg-jade-100 px-1.5 py-0.5 text-[10px] font-bold text-jade-800">
                      Đối ứng
                    </span>
                  )}
                </div>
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

          <div className="space-y-2.5 p-3">
            <div className="grid grid-cols-2 gap-2">
              <Link
                href="/skin-quiz"
                onClick={() => setOpen(false)}
                className="rs-btn-outline rs-btn-sm"
              >
                <Sparkles className="size-3.5" aria-hidden="true" />
                Hồ sơ da
              </Link>
              <Link
                href="/cabinet"
                onClick={() => setOpen(false)}
                className="rs-btn-outline rs-btn-sm"
              >
                <Archive className="size-3.5" aria-hidden="true" />
                Tủ đồ da
              </Link>
            </div>

            {/* Chuyển nhanh tài khoản thực hành 2 chiều */}
            <div className="rounded-xl border border-jade-200/80 bg-jade-50/50 p-2.5">
              <p className="mb-2 flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-jade-800">
                <ArrowLeftRight className="size-3" aria-hidden="true" />
                Chuyển nhanh tài khoản thực hành (2 chiều)
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={handlePeerSwitch}
                className="flex w-full items-center gap-2.5 rounded-xl border border-forest-900/15 bg-white px-2.5 py-2 text-left transition hover:border-jade-600 hover:bg-jade-50/60 disabled:opacity-50"
              >
                <span
                  className={cn(
                    'flex size-8 shrink-0 items-center justify-center rounded-lg text-[11px] font-extrabold text-white',
                    isCurrentlyPeer ? 'bg-forest-900' : 'bg-jade-700'
                  )}
                >
                  {switching ? (
                    <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
                  ) : isCurrentlyPeer ? (
                    primaryInitials
                  ) : (
                    PEER_ACCOUNT_INITIALS
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-bold text-slate-900">
                    {isCurrentlyPeer
                      ? `Quay lại ${primaryName}`
                      : `Chuyển sang ${PEER_ACCOUNT_NAME} (Đối tác mua/bán)`}
                  </span>
                  <span className="block truncate text-[11px] text-slate-500">
                    {isCurrentlyPeer
                      ? 'Trở về tài khoản chính · không cần nhập lại mật khẩu'
                      : 'Ví sẵn 1.000.000đ · Da hỗn hợp · ĐH FTU'}
                  </span>
                </span>
              </button>
              {switchError && (
                <p role="alert" className="mt-1.5 text-[11px] font-semibold text-rose-600">
                  {switchError}
                </p>
              )}
            </div>

            <button
              type="button"
              disabled={busy}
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
