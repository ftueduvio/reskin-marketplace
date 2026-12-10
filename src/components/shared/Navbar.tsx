'use client';

import Link from 'next/link';
import { Plus, Search, Wallet } from 'lucide-react';
import { computeInitials } from '@/lib/auth-storage';
import { SKIN_TYPE_LABEL } from '@/lib/skin-profile-options';
import { formatVnd } from '@/lib/utils';
import { Logo } from './Logo';
import { NavLinks } from './NavLinks';
import { NotificationBell } from './NotificationBell';
import { ProfileMenu } from './ProfileMenu';
import { useReskinData } from './ReskinDataContext';

function formatCompactWallet(balance: number): string {
  if (balance <= 0) return '0đ';
  if (balance >= 1_000_000) {
    const m = balance / 1_000_000;
    return `${Number.isInteger(m) ? m : m.toFixed(1)}tr`;
  }
  if (balance >= 1_000) {
    return `${Math.round(balance / 1_000)}k`;
  }
  return `${balance}đ`;
}

/** Top Navbar 0ms Local-First: đọc trực tiếp từ ReskinDataProvider, gắn prefetch={true} cho mọi tuyến đường. */
export function Navbar() {
  const { profile, authUser, notifications, unreadCount } = useReskinData();
  const displayName = profile.full_name || authUser?.fullName || 'Thành viên ReSkin';
  const initials = authUser?.initials || computeInitials(displayName);
  const skinLabel = profile.digital_skin_id
    ? SKIN_TYPE_LABEL[profile.digital_skin_id.skin_type]
    : null;

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 shadow-[0_1px_2px_rgb(15_23_42/0.03)]">
      <div className="mx-auto flex max-w-[1400px] flex-wrap items-center gap-x-2 gap-y-2.5 px-3 py-2.5 sm:gap-x-4 sm:gap-y-3 sm:px-4 sm:py-3 lg:px-6">
        <Logo />

        <form
          action="/"
          method="get"
          role="search"
          className="order-3 flex w-full items-center gap-2 md:order-none md:max-w-2xl md:flex-1"
        >
          <label htmlFor="global-search" className="sr-only">
            Tìm kiếm sản phẩm
          </label>
          <div className="relative min-w-0 flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400 sm:left-3.5"
              aria-hidden="true"
            />
            <input
              id="global-search"
              name="q"
              type="search"
              autoComplete="off"
              placeholder="Tìm tên sản phẩm, thành phần mỹ phẩm, hãng..."
              className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-jade-700 focus:bg-white focus:outline-none focus:ring-2 focus:ring-jade-700/15 sm:h-11 sm:pl-10"
            />
          </div>
          <button type="submit" className="rs-btn-accent h-10 shrink-0 px-4 sm:h-11 sm:px-5">
            Tìm
          </button>
        </form>

        <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
          <Link href="/sell" prefetch={true} className="rs-btn-primary hidden h-10 sm:inline-flex">
            <Plus className="size-4" aria-hidden="true" />
            Đăng bán
          </Link>
          <Link
            href="/sell"
            prefetch={true}
            className="rs-btn-primary size-9 shrink-0 !p-0 sm:hidden"
            aria-label="Đăng bán"
          >
            <Plus className="size-4.5" aria-hidden="true" />
          </Link>

          <NotificationBell notifications={notifications} unreadCount={unreadCount} />

          {/* Badge số dư ví gọn trên mobile/tablet (< lg) */}
          <Link
            href="/orders?wallet=1"
            prefetch={true}
            className="inline-flex h-9 items-center gap-1 rounded-xl border border-slate-200 bg-white px-2 text-xs font-bold tabular-nums text-forest-900 transition hover:border-jade-200 hover:bg-jade-50/50 sm:h-10 sm:px-2.5 lg:hidden"
            title="Mở lịch sử Ví bảo chứng"
          >
            <Wallet className="size-3.5 shrink-0 text-jade-700" aria-hidden="true" />
            <span>{formatCompactWallet(profile.wallet_balance)}</span>
          </Link>

          {/* Badge số dư ví đầy đủ trên desktop (>= lg) */}
          <Link
            href="/orders?wallet=1"
            prefetch={true}
            className="hidden h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold tabular-nums text-forest-900 transition hover:border-jade-200 hover:bg-jade-50/50 lg:flex"
            title={
              profile.escrow_held_balance > 0
                ? `Khả dụng ${formatVnd(profile.wallet_balance)} · Đang tạm giữ ${formatVnd(profile.escrow_held_balance)}`
                : 'Mở lịch sử Ví bảo chứng'
            }
          >
            <Wallet className="size-4 text-jade-700" aria-hidden="true" />
            <span>{formatVnd(profile.wallet_balance)}</span>
            {profile.escrow_held_balance > 0 && (
              <span className="rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                Khóa {formatVnd(profile.escrow_held_balance)}
              </span>
            )}
          </Link>

          <ProfileMenu
            userName={displayName}
            initials={initials}
            email={authUser?.email ?? null}
            phone={authUser?.phone ?? null}
            skinLabel={skinLabel}
            walletBalance={profile.wallet_balance}
          />
        </div>
      </div>

      <NavLinks />
    </header>
  );
}
