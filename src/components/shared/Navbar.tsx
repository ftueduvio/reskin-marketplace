import Link from 'next/link';
import { Plus, Search, Wallet } from 'lucide-react';
import { getViewer } from '@/lib/data/viewer';
import { SKIN_TYPE_LABEL } from '@/lib/skin-profile-options';
import { formatVnd } from '@/lib/utils';
import { Logo } from './Logo';
import { NavLinks } from './NavLinks';
import { NotificationBell } from './NotificationBell';
import { ProfileMenu } from './ProfileMenu';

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

/** Top Navbar đồng bộ Wireframe 01 & Trynest: logo · tìm kiếm lớn · đăng bán · chuông · ví · hồ sơ. */
export async function Navbar() {
  const viewer = await getViewer();
  const skinLabel = viewer.profile.digital_skin_id
    ? SKIN_TYPE_LABEL[viewer.profile.digital_skin_id.skin_type]
    : null;

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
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
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400 sm:left-3.5" aria-hidden="true" />
            <input
              id="global-search"
              name="q"
              type="search"
              autoComplete="off"
              placeholder="Tìm tên SP, thành phần INCI, hãng..."
              className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-jade-700 focus:bg-white focus:outline-none focus:ring-2 focus:ring-jade-700/15 sm:h-11 sm:pl-10"
            />
          </div>
          <button type="submit" className="rs-btn-accent h-10 shrink-0 px-4 sm:h-11 sm:px-5">
            Tìm
          </button>
        </form>

        <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
          <Link href="/sell" className="rs-btn-primary hidden h-10 sm:inline-flex">
            <Plus className="size-4" aria-hidden="true" />
            Đăng bán
          </Link>
          <Link href="/sell" className="rs-btn-primary size-9 shrink-0 !p-0 sm:hidden" aria-label="Đăng bán">
            <Plus className="size-4.5" aria-hidden="true" />
          </Link>

          <NotificationBell notifications={viewer.notifications} unreadCount={viewer.unreadCount} />

          {/* Badge số dư ví gọn trên mobile/tablet (< lg) */}
          <Link
            href="/orders?wallet=1"
            className="inline-flex h-9 items-center gap-1 rounded-xl border border-slate-200 bg-white px-2 text-xs font-bold tabular-nums text-forest-900 transition hover:border-jade-200 hover:bg-jade-50/50 sm:h-10 sm:px-2.5 lg:hidden"
            title="Mở Sổ cái Ví bảo chứng Escrow"
          >
            <Wallet className="size-3.5 shrink-0 text-jade-700" aria-hidden="true" />
            <span>{formatCompactWallet(viewer.profile.wallet_balance)}</span>
          </Link>

          {/* Badge số dư ví đầy đủ trên desktop (>= lg) */}
          <Link
            href="/orders?wallet=1"
            className="hidden h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold tabular-nums text-forest-900 transition hover:border-jade-200 hover:bg-jade-50/50 lg:flex"
            title={
              viewer.profile.escrow_held_balance > 0
                ? `Khả dụng ${formatVnd(viewer.profile.wallet_balance)} · Đang khóa Escrow ${formatVnd(viewer.profile.escrow_held_balance)}`
                : 'Mở Sổ cái Ví bảo chứng Escrow'
            }
          >
            <Wallet className="size-4 text-jade-700" aria-hidden="true" />
            <span>{formatVnd(viewer.profile.wallet_balance)}</span>
            {viewer.profile.escrow_held_balance > 0 && (
              <span className="rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                Khóa {formatVnd(viewer.profile.escrow_held_balance)}
              </span>
            )}
          </Link>

          <ProfileMenu
            userId={viewer.user.id}
            userName={viewer.profile.full_name || viewer.user.shortName}
            initials={viewer.user.initials}
            email={viewer.authEmail}
            phone={viewer.authPhone}
            skinLabel={skinLabel}
            walletBalance={viewer.profile.wallet_balance}
          />
        </div>
      </div>

      <NavLinks />
    </header>
  );
}
