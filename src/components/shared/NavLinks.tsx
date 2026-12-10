'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Archive, Bookmark, Compass, ReceiptText, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

interface NavItem {
  readonly href: string;
  readonly label: string;
  readonly icon: LucideIcon;
}

const NAV_ITEMS: readonly NavItem[] = [
  { href: '/', label: 'Khám phá', icon: Compass },
  { href: '/cabinet', label: 'Tủ đồ sản phẩm của bạn', icon: Archive },
  { href: '/saved', label: 'Đã lưu', icon: Bookmark },
  { href: '/orders', label: 'Giao dịch', icon: ReceiptText },
];

export function NavLinks() {
  const pathname = usePathname();

  return (
    <nav aria-label="Điều hướng chính" className="border-t border-slate-100">
      <ul className="mx-auto flex max-w-[1400px] items-center justify-between gap-0.5 overflow-x-auto px-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:justify-start sm:gap-1 sm:px-4 lg:px-6">
        {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
          const active =
            href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`);
          return (
            <li key={href} className="shrink-0">
              <Link
                href={href}
                prefetch={true}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'relative inline-flex items-center gap-1 whitespace-nowrap rounded-lg px-1.5 py-2.5 text-[11px] font-semibold transition-colors sm:gap-2 sm:px-3.5 sm:text-sm sm:font-medium',
                  active ? 'text-forest-900' : 'text-slate-500 hover:text-slate-900'
                )}
              >
                <Icon
                  className={cn('size-3 shrink-0 sm:size-4', active ? 'text-jade-700' : 'text-slate-400')}
                  aria-hidden="true"
                />
                <span>{label}</span>
                {active && (
                  <span className="absolute inset-x-1.5 -bottom-px h-0.5 rounded-full bg-forest-900 sm:inset-x-3" />
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
