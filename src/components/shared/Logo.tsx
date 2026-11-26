import Link from 'next/link';

interface LogoProps {
  readonly className?: string;
}

/** Logo ReSkin: giọt tinh chất + lá xanh rừng */
export function Logo({ className }: LogoProps) {
  return (
    <Link href="/" className={`group inline-flex items-center gap-2.5 ${className ?? ''}`} aria-label="ReSkin — Trang chủ">
      <span className="flex size-9 items-center justify-center rounded-xl bg-forest-900 shadow-sm ring-1 ring-forest-950/10 transition group-hover:bg-forest-800">
        <svg viewBox="0 0 24 24" className="size-5" fill="none" aria-hidden="true">
          <path
            d="M12 2.5c3.6 4.1 6 7.2 6 10.4A6 6 0 0 1 12 19a6 6 0 0 1-6-6.1c0-3.2 2.4-6.3 6-10.4Z"
            fill="#8cc8a9"
          />
          <path d="M12 7.5v11M12 12.5l3-2.2M12 15.2l-2.6-1.9" stroke="#1b4332" strokeWidth="1.5" strokeLinecap="round" />
          <circle cx="18.6" cy="5.4" r="1.6" fill="#2dd4bf" />
        </svg>
      </span>
      <span className="text-[19px] font-extrabold tracking-tight text-forest-900">
        Re<span className="text-jade-700">Skin</span>
      </span>
    </Link>
  );
}
