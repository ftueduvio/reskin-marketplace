import Link from 'next/link';
import { Hammer, type LucideIcon } from 'lucide-react';
import { PageHeader } from './PageHeader';

interface PlaceholderPageProps {
  readonly eyebrow: string;
  readonly title: string;
  readonly description: string;
  readonly stage: string;
  readonly icon: LucideIcon;
  readonly bullets: readonly string[];
  readonly links?: readonly { href: string; label: string }[];
}

/** Trang khung sạch sẽ cho các route sẽ hoàn thiện ở Giai đoạn 4 & 5 (tránh 404 khi điều hướng). */
export function PlaceholderPage({ eyebrow, title, description, stage, icon: Icon, bullets, links }: PlaceholderPageProps) {
  return (
    <div className="animate-fade-up">
      <PageHeader eyebrow={eyebrow} title={title} description={description} />
      <section className="rs-card-pad flex flex-col items-center gap-5 py-14 text-center">
        <span className="flex size-14 items-center justify-center rounded-2xl bg-forest-50 text-forest-800 ring-1 ring-forest-100">
          <Icon className="size-7" aria-hidden="true" />
        </span>
        <span className="rs-chip border-amber-200 bg-amber-50 text-amber-800">
          <Hammer className="size-3" aria-hidden="true" />
          Sẽ hoàn thiện ở {stage}
        </span>
        <ul className="max-w-md space-y-2 text-left text-sm text-slate-600">
          {bullets.map((bullet) => (
            <li key={bullet} className="flex gap-2.5">
              <span className="mt-2 size-1.5 shrink-0 rounded-full bg-jade-700" aria-hidden="true" />
              {bullet}
            </li>
          ))}
        </ul>
        {links && links.length > 0 && (
          <div className="flex flex-wrap justify-center gap-2 pt-1">
            {links.map((link) => (
              <Link key={link.href} href={link.href} className="rs-btn-outline">
                {link.label}
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
