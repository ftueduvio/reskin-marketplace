'use client';

import type { CategorySlug } from '@/types/database';
import type { AuthenticityVisualKey } from '@/lib/authenticity-guide';
import { cn } from '@/lib/utils';

/* =====================================================================================
   1. BIỂU TƯỢNG DANH MỤC MỸ PHẨM NHIỀU SẮC THÁI (dùng trong Bộ lọc & Thẻ sản phẩm)
   ===================================================================================== */

export function CategoryIllustrationIcon({
  categorySlug,
  className,
}: {
  readonly categorySlug: CategorySlug;
  readonly className?: string;
}) {
  switch (categorySlug) {
    case 'sunscreen':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={cn('size-4 shrink-0', className)} aria-hidden="true">
          <circle cx="17.5" cy="6.5" r="3" fill="#FBBF24" />
          <path d="M17.5 2v1M17.5 10v1M13 6.5h1M21 6.5h1M14.3 3.3l.7.7M20 9l.7.7" stroke="#F59E0B" strokeWidth="1.3" strokeLinecap="round" />
          <path d="M5.5 6.5h7l-.9 11.2a1.5 1.5 0 0 1-1.5 1.3H7.9a1.5 1.5 0 0 1-1.5-1.3L5.5 6.5Z" fill="#FEF3C7" stroke="#D97706" strokeWidth="1.3" />
          <rect x="7" y="19" width="4" height="2.6" rx="0.8" fill="#F59E0B" />
          <path d="M7.2 11h3.6" stroke="#D97706" strokeWidth="1.3" strokeLinecap="round" />
        </svg>
      );
    case 'serum':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={cn('size-4 shrink-0', className)} aria-hidden="true">
          <path d="M10.5 3h3l.5 3h-4l.5-3Z" fill="#1B4332" />
          <rect x="9" y="6" width="6" height="2.2" rx="0.8" fill="#D4AF37" />
          <rect x="6.8" y="8.2" width="10.4" height="12.6" rx="3" fill="#CCFBF1" stroke="#0F766E" strokeWidth="1.3" />
          <path d="M9.5 13.5c0-1.4 2.5-3.4 2.5-3.4s2.5 2 2.5 3.4a2.5 2.5 0 1 1-5 0Z" fill="#0F766E" />
          <circle cx="11.1" cy="14" r="0.6" fill="#FFFFFF" />
        </svg>
      );
    case 'moisturizer':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={cn('size-4 shrink-0', className)} aria-hidden="true">
          <rect x="5" y="7.5" width="14" height="3.2" rx="1.4" fill="#34D399" stroke="#047857" strokeWidth="1.2" />
          <path d="M6 10.7h12v7.2a2.6 2.6 0 0 1-2.6 2.6H8.6A2.6 2.6 0 0 1 6 17.9v-7.2Z" fill="#ECFDF5" stroke="#059669" strokeWidth="1.3" />
          <path d="M8.8 15.2c1.2-1 2.4-1 3.2 0s2 1 3.2 0" stroke="#10B981" strokeWidth="1.4" strokeLinecap="round" />
          <path d="M9 5.5c1-1.3 5-1.3 6 0" stroke="#6EE7B7" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      );
    case 'cleanser':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={cn('size-4 shrink-0', className)} aria-hidden="true">
          <rect x="9.3" y="3.2" width="5.4" height="2.8" rx="1" fill="#38BDF8" stroke="#0284C7" strokeWidth="1.2" />
          <rect x="6.5" y="6.2" width="11" height="14.6" rx="3" fill="#E0F2FE" stroke="#0284C7" strokeWidth="1.3" />
          <circle cx="10.2" cy="12" r="1.5" fill="#7DD3FC" />
          <circle cx="14.2" cy="14.6" r="1.8" fill="#38BDF8" />
          <circle cx="10.4" cy="16.8" r="1" fill="#BAE6FD" />
        </svg>
      );
    case 'lipstick':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={cn('size-4 shrink-0', className)} aria-hidden="true">
          <path d="M9.6 8.5V4.4c0-.6.5-1.1 1.1-1.2l2.9-.7c.5-.1 1 .3 1 .8v5.2h-5Z" fill="#E11D48" stroke="#9F1239" strokeWidth="1.1" />
          <rect x="8.8" y="8.5" width="6.4" height="4.8" rx="0.8" fill="#FDE68A" stroke="#B45309" strokeWidth="1.2" />
          <rect x="8" y="13.3" width="8" height="7.7" rx="1.4" fill="#1B4332" />
          <path d="M10.4 15.3v3.5" stroke="#6EE7B7" strokeWidth="1.1" strokeLinecap="round" opacity="0.7" />
        </svg>
      );
    case 'cushion':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={cn('size-4 shrink-0', className)} aria-hidden="true">
          <ellipse cx="12" cy="8.5" rx="7" ry="4.6" fill="#FDE68A" stroke="#B45309" strokeWidth="1.2" />
          <ellipse cx="12" cy="8.5" rx="4.7" ry="2.8" fill="#FFFBEB" />
          <ellipse cx="12" cy="15.4" rx="7.2" ry="4.8" fill="#F5D0A9" stroke="#92400E" strokeWidth="1.2" />
          <ellipse cx="12" cy="15.2" rx="4.8" ry="2.9" fill="#E6B89C" />
          <path d="M9.5 14.5h5" stroke="#FFFFFF" strokeWidth="1.2" strokeLinecap="round" opacity="0.85" />
        </svg>
      );
  }
}

/* =====================================================================================
   2. ẢNH MINH HỌA CẬN CẢNH 60×60 CHO CỘT "ĐẶC ĐIỂM" (nhiều lớp chiều sâu, ánh sáng)
   ===================================================================================== */

const CAP_PALETTE: Record<
  CategorySlug,
  { capMain: string; capHighlight: string; capBorder: string; bodyTint: string; bgFrom: string; bgTo: string }
> = {
  cleanser: {
    capMain: '#F9A8D4',
    capHighlight: '#FCE7F3',
    capBorder: '#DB2777',
    bodyTint: '#FCE7F3',
    bgFrom: '#FFF5F8',
    bgTo: '#FDE8F0',
  },
  sunscreen: {
    capMain: '#FBBF24',
    capHighlight: '#FEF3C7',
    capBorder: '#B45309',
    bodyTint: '#FFFBEB',
    bgFrom: '#FFFDF2',
    bgTo: '#FEF3C7',
  },
  serum: {
    capMain: '#1B4332',
    capHighlight: '#378A66',
    capBorder: '#0F2A1F',
    bodyTint: '#CCFBF1',
    bgFrom: '#F0FDFA',
    bgTo: '#DCFCE7',
  },
  moisturizer: {
    capMain: '#34D399',
    capHighlight: '#A7F3D0',
    capBorder: '#047857',
    bodyTint: '#ECFDF5',
    bgFrom: '#F0FDF4',
    bgTo: '#D1FAE5',
  },
  cushion: {
    capMain: '#E9C46A',
    capHighlight: '#FEF3C7',
    capBorder: '#92400E',
    bodyTint: '#FDE68A',
    bgFrom: '#FFFBEB',
    bgTo: '#FDE68A',
  },
  lipstick: {
    capMain: '#E11D48',
    capHighlight: '#FDA4AF',
    capBorder: '#881337',
    bodyTint: '#FDE68A',
    bgFrom: '#FFF1F2',
    bgTo: '#FFE4E6',
  },
};

export function AuthenticityFeatureArtwork({
  visualKey,
  categorySlug,
  className,
}: {
  readonly visualKey: AuthenticityVisualKey;
  readonly categorySlug: CategorySlug;
  readonly className?: string;
}) {
  const pal = CAP_PALETTE[categorySlug];

  return (
    <div
      className={cn(
        'relative flex size-[60px] shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-xs',
        className
      )}
      style={{
        background: `linear-gradient(145deg, ${pal.bgFrom} 0%, #FFFFFF 55%, ${pal.bgTo} 100%)`,
      }}
    >
      {visualKey === 'packaging' && (
        <svg viewBox="0 0 64 64" className="size-full" aria-hidden="true">
          <defs>
            <linearGradient id={`cap-${categorySlug}`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor={pal.capBorder} stopOpacity="0.85" />
              <stop offset="32%" stopColor={pal.capHighlight} />
              <stop offset="68%" stopColor={pal.capMain} />
              <stop offset="100%" stopColor={pal.capBorder} />
            </linearGradient>
            <linearGradient id={`body-${categorySlug}`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.95" />
              <stop offset="50%" stopColor={pal.bodyTint} />
              <stop offset="100%" stopColor="#CBD5E1" stopOpacity="0.5" />
            </linearGradient>
          </defs>
          {/* Đổ bóng mềm */}
          <ellipse cx="32" cy="56" rx="18" ry="3.5" fill="#0F172A" opacity="0.1" />
          {/* Vai chai và thân trên */}
          <path
            d="M14 38c0-6 5-9 11-10h14c6 1 11 4 11 10v16H14V38Z"
            fill={`url(#body-${categorySlug})`}
            stroke="#94A3B8"
            strokeWidth="1.2"
          />
          {/* Cổ chai & khớp niêm phong */}
          <rect x="23" y="24" width="18" height="5" rx="1.5" fill="#E2E8F0" stroke="#94A3B8" strokeWidth="1" />
          <line x1="25" y1="26.5" x2="39" y2="26.5" stroke="#0F766E" strokeWidth="1.2" strokeDasharray="2 1.5" />
          {/* Nắp chai 3D */}
          <rect
            x="21"
            y="10"
            width="22"
            height="14.5"
            rx="3.5"
            fill={`url(#cap-${categorySlug})`}
            stroke={pal.capBorder}
            strokeWidth="1.1"
          />
          {/* Vệt sáng bóng trên nắp */}
          <rect x="24.5" y="12.5" width="3.5" height="9.5" rx="1.75" fill="#FFFFFF" opacity="0.65" />
          {/* Tem niêm phong xanh ngọc sắc nét */}
          <path d="M29.5 22h5v11l-2.5-2-2.5 2V22Z" fill="#0F766E" opacity="0.92" />
          <path d="M31 25.5l1 1 2-2" stroke="#FFFFFF" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
          {/* Nhãn in sắc nét trên vai chai */}
          <rect x="20" y="40" width="24" height="3.2" rx="1.6" fill="#1B4332" opacity="0.78" />
          <rect x="24" y="46" width="16" height="2" rx="1" fill="#64748B" opacity="0.55" />
        </svg>
      )}

      {visualKey === 'security-seal' && (
        <svg viewBox="0 0 64 64" className="size-full" aria-hidden="true">
          <defs>
            <linearGradient id="holo-seal" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#A7F3D0" />
              <stop offset="35%" stopColor="#93C5FD" />
              <stop offset="70%" stopColor="#FDE68A" />
              <stop offset="100%" stopColor="#F9A8D4" />
            </linearGradient>
          </defs>
          {/* Nhãn mã vạch sắc nét */}
          <rect x="6" y="16" width="34" height="32" rx="4" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.2" />
          <g fill="#0F172A">
            <rect x="10" y="21" width="2" height="17" />
            <rect x="13.5" y="21" width="1" height="17" />
            <rect x="16" y="21" width="2.6" height="17" />
            <rect x="20" y="21" width="1.1" height="17" />
            <rect x="22.5" y="21" width="2" height="17" />
            <rect x="26" y="21" width="1" height="17" />
            <rect x="28.5" y="21" width="2.8" height="17" />
            <rect x="33" y="21" width="1.2" height="17" />
            <rect x="35.5" y="21" width="1.4" height="17" />
          </g>
          <rect x="11" y="41" width="24" height="2.4" rx="1.2" fill="#64748B" opacity="0.6" />
          {/* Tem chống giả ánh kim đa sắc */}
          <rect
            x="33"
            y="24"
            width="25"
            height="25"
            rx="6"
            fill="url(#holo-seal)"
            stroke="#0F766E"
            strokeWidth="1.3"
          />
          <path d="M36 28l19 17" stroke="#FFFFFF" strokeWidth="2" opacity="0.5" />
          <path
            d="M45.5 30l5.5 2.4v4.4c0 3.3-2.3 5.9-5.5 6.8-3.2-.9-5.5-3.5-5.5-6.8v-4.4L45.5 30Z"
            fill="#1B4332"
            opacity="0.92"
          />
          <path d="M43 36.8l1.8 1.8 3.6-3.8" stroke="#A7F3D0" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}

      {visualKey === 'batch' && (
        <svg viewBox="0 0 64 64" className="size-full" aria-hidden="true">
          <defs>
            <radialGradient id="base-glass" cx="42%" cy="38%" r="60%">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="65%" stopColor="#E2E8F0" />
              <stop offset="100%" stopColor="#94A3B8" stopOpacity="0.65" />
            </radialGradient>
          </defs>
          {/* Đáy chai tròn cận cảnh */}
          <circle cx="32" cy="32" r="24" fill="url(#base-glass)" stroke="#64748B" strokeWidth="1.3" />
          <circle cx="32" cy="32" r="18.5" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1.1" />
          {/* Khung mã lô dập nổi sắc nét */}
          <rect x="14.5" y="24.5" width="35" height="15" rx="4" fill="#1B4332" />
          <text
            x="32"
            y="34.5"
            textAnchor="middle"
            fill="#ECFDF5"
            fontSize="8.8"
            fontWeight="800"
            fontFamily="ui-monospace, SFMono-Regular, monospace"
            letterSpacing="0.8"
          >
            L26B08
          </text>
          {/* Kính lúp soi mã lô nhỏ góc dưới phải */}
          <circle cx="48" cy="48" r="8" fill="#0F766E" stroke="#FFFFFF" strokeWidth="2" />
          <path d="M45.2 48l1.8 1.8 3.6-3.8" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}

      {visualKey === 'texture' && (
        <svg viewBox="0 0 64 64" className="size-full" aria-hidden="true">
          {categorySlug === 'cleanser' && (
            <>
              <circle cx="32" cy="32" r="23" fill="#E0F2FE" stroke="#7DD3FC" strokeWidth="1.4" />
              <circle cx="32" cy="32" r="18" fill="#F0F9FF" />
              {/* Bọt khí nhỏ li ti tinh khiết */}
              <circle cx="24" cy="26" r="4.2" fill="#FFFFFF" stroke="#38BDF8" strokeWidth="1.1" />
              <circle cx="22.8" cy="24.8" r="1.2" fill="#BAE6FD" />
              <circle cx="36" cy="23" r="3.2" fill="#FFFFFF" stroke="#38BDF8" strokeWidth="1" />
              <circle cx="41" cy="34" r="4.8" fill="#FFFFFF" stroke="#0EA5E9" strokeWidth="1.1" />
              <circle cx="39.5" cy="32.5" r="1.3" fill="#BAE6FD" />
              <circle cx="29" cy="39" r="3.6" fill="#FFFFFF" stroke="#38BDF8" strokeWidth="1" />
              <circle cx="21" cy="36" r="2.2" fill="#FFFFFF" stroke="#7DD3FC" strokeWidth="0.9" />
              <circle cx="34" cy="31" r="2.4" fill="#FFFFFF" stroke="#7DD3FC" strokeWidth="0.9" />
            </>
          )}
          {categorySlug === 'sunscreen' && (
            <>
              <rect x="8" y="8" width="48" height="48" rx="14" fill="#FFFBEB" />
              {/* Vệt kem chống nắng mịn mướt */}
              <path
                d="M15 41c4-14 14-24 28-23 6 .4 9 4.5 7 9.5-2.6 6.4-10.5 7.5-15.5 11.5-4.5 3.6-12 7.5-16.5 5.5-2.2-1-3.5-2.1-3-3.5Z"
                fill="#FFFFFF"
                stroke="#F59E0B"
                strokeWidth="1.4"
              />
              <path
                d="M21 37c4.5-9.5 12-14.5 22-14"
                stroke="#FDE68A"
                strokeWidth="3.2"
                strokeLinecap="round"
              />
              <circle cx="46" cy="19" r="3.5" fill="#FBBF24" opacity="0.85" />
            </>
          )}
          {categorySlug === 'serum' && (
            <>
              <circle cx="32" cy="34" r="21" fill="#F0FDFA" stroke="#99F6E4" strokeWidth="1.2" />
              {/* Đầu ống nhỏ giọt */}
              <path d="M29 6h6l-1.3 11.5h-3.4L29 6Z" fill="#CBD5E1" stroke="#64748B" strokeWidth="1" />
              {/* Giọt tinh chất trong suốt căng bóng */}
              <path
                d="M32 21c0 0 13 13.5 13 22a13 13 0 1 1-26 0c0-8.5 13-22 13-22Z"
                fill="#14B8A6"
                fillOpacity="0.22"
                stroke="#0F766E"
                strokeWidth="1.6"
              />
              <path d="M26 37c-1.8 4.2.4 9 4.5 10.5" stroke="#FFFFFF" strokeWidth="2.8" strokeLinecap="round" />
              <circle cx="26.5" cy="33" r="1.8" fill="#FFFFFF" />
            </>
          )}
          {categorySlug === 'moisturizer' && (
            <>
              <circle cx="32" cy="32" r="23" fill="#ECFDF5" stroke="#A7F3D0" strokeWidth="1.3" />
              {/* Xoáy kem dưỡng ẩm mịn bóng */}
              <path
                d="M16 39c0-9 8-17 17-17 3 0 4.8-3.8 2.2-6.5 6.8 1.4 12.8 8 12.8 16.5 0 9.5-7.6 16-16.5 16-8.4 0-15.5-3.6-15.5-9Z"
                fill="#FFFFFF"
                stroke="#10B981"
                strokeWidth="1.5"
              />
              <path d="M22 39c2.5-6.2 8.5-9.5 15.5-8.5" stroke="#A7F3D0" strokeWidth="2.6" strokeLinecap="round" />
            </>
          )}
          {categorySlug === 'cushion' && (
            <>
              <circle cx="32" cy="32" r="23" fill="#FDE68A" stroke="#D97706" strokeWidth="1.3" />
              {/* Lõi mút tổ ong phấn nước */}
              <circle cx="32" cy="32" r="17.5" fill="#E8B99B" stroke="#B45309" strokeWidth="1" />
              <g fill="#C88D6B" opacity="0.65">
                <circle cx="24" cy="25" r="1.4" />
                <circle cx="32" cy="23" r="1.4" />
                <circle cx="40" cy="26" r="1.4" />
                <circle cx="23" cy="33" r="1.4" />
                <circle cx="31" cy="32" r="1.4" />
                <circle cx="39" cy="34" r="1.4" />
                <circle cx="27" cy="40" r="1.4" />
                <circle cx="35" cy="41" r="1.4" />
              </g>
              {/* Bông mút mềm góc trên phải */}
              <ellipse cx="43" cy="41" rx="11" ry="8" transform="rotate(-22 43 41)" fill="#FFFBEB" stroke="#D97706" strokeWidth="1.1" />
              <path d="M36 41h13" stroke="#E9C46A" strokeWidth="2.2" strokeLinecap="round" />
            </>
          )}
          {categorySlug === 'lipstick' && (
            <>
              <rect x="8" y="8" width="48" height="48" rx="14" fill="#FFF1F2" />
              {/* Vệt son mịn mượt */}
              <path
                d="M14 44c5-12 16-24 31-26 4-.5 6 3 4 7-4 8-14 17-27 22-4 1.6-9 .8-8-3Z"
                fill="#E11D48"
                opacity="0.9"
              />
              <path d="M21 39c5.5-8.5 14-14.5 23-16.5" stroke="#FDA4AF" strokeWidth="2.6" strokeLinecap="round" />
              {/* Đầu thỏi son góc phải */}
              <rect x="37" y="34" width="11" height="16" rx="2.5" fill="#FDE68A" stroke="#B45309" strokeWidth="1.1" />
              <path d="M38.5 34v-7c0-.7.6-1.3 1.3-1.4l5.2-1c.8-.1 1.5.4 1.5 1.2V34h-8Z" fill="#BE123C" />
            </>
          )}
        </svg>
      )}
    </div>
  );
}

/* =====================================================================================
   3. THẺ ẢNH ĐỐI CHIẾU MINI TRONG CỘT HÀNG CHÍNH HÃNG vs HÀNG GIẢ
   ===================================================================================== */

export function AuthenticityComparisonMiniVisual({
  visualKey,
  categorySlug,
  variant,
  caption,
}: {
  readonly visualKey: AuthenticityVisualKey;
  readonly categorySlug: CategorySlug;
  readonly variant: 'authentic' | 'fake';
  readonly caption: string;
}) {
  const isReal = variant === 'authentic';

  return (
    <div
      className={cn(
        'mb-2.5 flex items-center gap-2.5 rounded-xl border p-2',
        isReal
          ? 'border-emerald-200/80 bg-white/95'
          : 'border-rose-200/80 bg-white/95'
      )}
    >
      <div
        className={cn(
          'flex h-10 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border',
          isReal
            ? 'border-emerald-200 bg-emerald-50/60'
            : 'border-rose-200 bg-rose-50/60'
        )}
      >
        <svg viewBox="0 0 48 40" className="size-full" aria-hidden="true">
          {visualKey === 'packaging' &&
            (isReal ? (
              <>
                <rect x="14" y="6" width="20" height="11" rx="2.5" fill="#1B4332" />
                <rect x="17" y="8" width="2.5" height="7" rx="1" fill="#A7F3D0" opacity="0.7" />
                <rect x="12" y="17" width="24" height="17" rx="3" fill="#FFFFFF" stroke="#0F766E" strokeWidth="1.3" />
                <rect x="17" y="22" width="14" height="2.4" rx="1.2" fill="#1B4332" />
                <rect x="19" y="27" width="10" height="1.8" rx="0.9" fill="#64748B" />
              </>
            ) : (
              <>
                {/* Nắp nghiêng hở khớp + nhựa thừa */}
                <g transform="rotate(-7 24 12)">
                  <rect x="14" y="5" width="20" height="10" rx="2" fill="#FB7185" stroke="#BE123C" strokeWidth="1" />
                </g>
                <path d="M12 18h24v16H12V18Z" fill="#FFF1F2" stroke="#F43F5E" strokeWidth="1.2" strokeDasharray="2.5 1.5" />
                <rect x="17" y="23" width="13" height="2.6" rx="1" fill="#FDA4AF" />
                <rect x="19" y="27.5" width="9" height="2" rx="1" fill="#FECDD3" />
              </>
            ))}

          {visualKey === 'security-seal' &&
            (isReal ? (
              <>
                <rect x="6" y="9" width="22" height="22" rx="3" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1" />
                <g fill="#0F172A">
                  <rect x="9" y="13" width="1.6" height="14" />
                  <rect x="12" y="13" width="1" height="14" />
                  <rect x="14.5" y="13" width="2.2" height="14" />
                  <rect x="18" y="13" width="1.2" height="14" />
                  <rect x="20.5" y="13" width="2" height="14" />
                  <rect x="24" y="13" width="1.2" height="14" />
                </g>
                <rect x="26" y="12" width="16" height="16" rx="4" fill="#34D399" stroke="#047857" strokeWidth="1.1" />
                <path d="M30.5 20l2.3 2.3 4.7-5" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              </>
            ) : (
              <>
                <rect x="7" y="10" width="22" height="20" rx="3" fill="#F8FAFC" stroke="#FDA4AF" strokeWidth="1" />
                <g fill="#94A3B8" opacity="0.55">
                  <rect x="10" y="14" width="3" height="12" />
                  <rect x="15" y="14" width="4" height="12" />
                  <rect x="21" y="14" width="3.5" height="12" />
                </g>
                <circle cx="35" cy="20" r="7.5" fill="#FFE4E6" stroke="#E11D48" strokeWidth="1.2" />
                <path d="M32.3 17.3l5.4 5.4M37.7 17.3l-5.4 5.4" stroke="#E11D48" strokeWidth="1.6" strokeLinecap="round" />
              </>
            ))}

          {visualKey === 'batch' &&
            (isReal ? (
              <>
                <rect x="5" y="10" width="38" height="20" rx="5" fill="#1B4332" />
                <text
                  x="24"
                  y="23"
                  textAnchor="middle"
                  fill="#ECFDF5"
                  fontSize="8.5"
                  fontWeight="800"
                  fontFamily="ui-monospace, SFMono-Regular, monospace"
                >
                  L26B08
                </text>
              </>
            ) : (
              <>
                <rect x="5" y="10" width="38" height="20" rx="5" fill="#FFF1F2" stroke="#FDA4AF" strokeWidth="1.2" strokeDasharray="3 2" />
                <text
                  x="24"
                  y="23"
                  textAnchor="middle"
                  fill="#E11D48"
                  opacity="0.55"
                  fontSize="8"
                  fontWeight="700"
                  fontFamily="ui-monospace, SFMono-Regular, monospace"
                >
                  ??--##
                </text>
              </>
            ))}

          {visualKey === 'texture' &&
            (isReal ? (
              <>
                <circle cx="24" cy="20" r="14" fill="#FFFFFF" stroke="#10B981" strokeWidth="1.3" />
                {categorySlug === 'cleanser' ? (
                  <>
                    <circle cx="20" cy="18" r="2.2" fill="#E0F2FE" stroke="#0EA5E9" strokeWidth="0.9" />
                    <circle cx="27" cy="16" r="1.8" fill="#E0F2FE" stroke="#0EA5E9" strokeWidth="0.9" />
                    <circle cx="24" cy="24" r="2.1" fill="#E0F2FE" stroke="#0EA5E9" strokeWidth="0.9" />
                  </>
                ) : categorySlug === 'lipstick' ? (
                  <path d="M14 24c4-7 12-10 20-9" stroke="#E11D48" strokeWidth="5" strokeLinecap="round" />
                ) : (
                  <path d="M14 23c4-6 12-8 20-6" stroke="#10B981" strokeWidth="4.5" strokeLinecap="round" opacity="0.7" />
                )}
              </>
            ) : (
              <>
                <circle cx="24" cy="20" r="14" fill="#FFF1F2" stroke="#F43F5E" strokeWidth="1.2" />
                <circle cx="19" cy="17" r="4.8" fill="#FECDD3" stroke="#E11D48" strokeWidth="1" />
                <circle cx="28" cy="22" r="5.4" fill="#FDA4AF" stroke="#E11D48" strokeWidth="1" />
                <circle cx="24" cy="15" r="3" fill="#FFE4E6" stroke="#F43F5E" strokeWidth="0.9" />
              </>
            ))}
        </svg>
      </div>
      <p
        className={cn(
          'min-w-0 flex-1 text-[11px] font-bold leading-snug',
          isReal ? 'text-emerald-900' : 'text-rose-900'
        )}
      >
        {caption}
      </p>
    </div>
  );
}

/* =====================================================================================
   4. ẢNH CHỨNG THỰC THU NHỎ (28×28 TRÊN THẺ SẢN PHẨM · 68×68 TRÊN TRANG CHI TIẾT)
   ===================================================================================== */

export function ProofMiniPreview({
  kind,
  categorySlug,
  photoUrl,
  verified = true,
  size = 'sm',
  className,
}: {
  readonly kind: 'closeup' | 'flash' | 'batch' | 'invoice';
  readonly categorySlug: CategorySlug;
  readonly photoUrl?: string | null;
  readonly verified?: boolean;
  readonly size?: 'sm' | 'lg';
  readonly className?: string;
}) {
  const isLg = size === 'lg';
  const pal = CAP_PALETTE[categorySlug];

  return (
    <span
      className={cn(
        'relative inline-flex shrink-0 items-center justify-center overflow-hidden border bg-white',
        isLg ? 'size-[68px] rounded-xl' : 'size-7 rounded-lg',
        verified ? 'border-jade-200' : 'border-slate-200 opacity-70',
        className
      )}
    >
      {kind === 'closeup' && (
        <span
          className="flex size-full items-center justify-center"
          style={{ background: `linear-gradient(145deg, ${pal.bgFrom}, ${pal.bgTo})` }}
        >
          {photoUrl ? (
            <img
              src={photoUrl}
              alt=""
              loading="lazy"
              decoding="async"
              className="size-full scale-125 object-cover object-top"
            />
          ) : (
            <svg viewBox="0 0 40 40" className="size-4/5" aria-hidden="true">
              <rect x="12" y="6" width="16" height="10" rx="2.5" fill={pal.capMain} stroke={pal.capBorder} strokeWidth="1.2" />
              <rect x="9" y="16" width="22" height="18" rx="3.5" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="1.2" />
              <path d="M18 14h4v8l-2-1.5-2 1.5v-8Z" fill="#0F766E" />
            </svg>
          )}
        </span>
      )}

      {kind === 'flash' && (
        <span className="relative flex size-full items-center justify-center bg-gradient-to-br from-forest-900 to-jade-700">
          {photoUrl ? (
            <img
              src={photoUrl}
              alt=""
              loading="lazy"
              decoding="async"
              className="size-full object-cover opacity-85"
            />
          ) : null}
          <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-forest-950/65 via-transparent to-amber-300/20" />
          <svg
            viewBox="0 0 28 28"
            className={cn('relative z-10', isLg ? 'size-7' : 'size-4')}
            aria-hidden="true"
          >
            <circle cx="14" cy="14" r="11" fill="#FDE68A" fillOpacity="0.28" />
            <path
              d="M15.4 5.5 8.5 15h5l-1 7.5L19.5 13h-5l.9-7.5Z"
              fill="#FDE68A"
              stroke="#B45309"
              strokeWidth="0.9"
              strokeLinejoin="round"
            />
          </svg>
        </span>
      )}

      {kind === 'batch' && (
        <span className="flex size-full flex-col items-center justify-center bg-gradient-to-br from-slate-800 to-forest-950 p-1 text-white">
          <svg viewBox="0 0 36 28" className={isLg ? 'h-9 w-11' : 'size-5'} aria-hidden="true">
            <rect x="2" y="4" width="32" height="20" rx="4" fill="#1B4332" stroke="#6EE7B7" strokeWidth="1.4" />
            <g fill="#ECFDF5">
              <rect x="6" y="8" width="2" height="12" />
              <rect x="9.5" y="8" width="1.2" height="12" />
              <rect x="12.5" y="8" width="2.4" height="12" />
              <rect x="16.5" y="8" width="1.2" height="12" />
              <rect x="19.5" y="8" width="2" height="12" />
              <rect x="23" y="8" width="2.6" height="12" />
              <rect x="27.5" y="8" width="1.5" height="12" />
            </g>
          </svg>
        </span>
      )}

      {kind === 'invoice' && (
        <span className="flex size-full items-center justify-center bg-gradient-to-br from-jade-50 to-emerald-100 p-1">
          <svg viewBox="0 0 36 36" className={isLg ? 'size-10' : 'size-5'} aria-hidden="true">
            <path
              d="M8 5h20v26l-3.3-2.2L21.3 31 18 28.8 14.7 31l-3.4-2.2L8 31V5Z"
              fill="#FFFFFF"
              stroke="#0F766E"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <line x1="12" y1="11.5" x2="24" y2="11.5" stroke="#1B4332" strokeWidth="1.8" strokeLinecap="round" />
            <line x1="12" y1="16.5" x2="21" y2="16.5" stroke="#94A3B8" strokeWidth="1.6" strokeLinecap="round" />
            <circle cx="22.5" cy="22.5" r="4.2" fill="#10B981" />
            <path d="M20.8 22.5l1.2 1.2 2.4-2.5" stroke="#FFFFFF" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      )}
    </span>
  );
}
