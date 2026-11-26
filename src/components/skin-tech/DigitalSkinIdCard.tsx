import { Fingerprint } from 'lucide-react';
import type { DigitalSkinId } from '@/types/database';
import { SKIN_TYPE_LABEL } from '@/lib/skin-profile-options';
import { cn } from '@/lib/utils';

const CONCERN_LABEL: Record<string, string> = {
  oil_control: 'Kiểm soát dầu',
  pores: 'Se khít lỗ chân lông',
  acne: 'Mụn',
  dark_spots: 'Thâm sạm',
  dryness: 'Khô da',
  hydration: 'Cấp ẩm',
  barrier: 'Hàng rào da',
  redness: 'Ửng đỏ',
  sensitivity: 'Nhạy cảm',
  dullness: 'Xỉn màu',
  blackheads: 'Mụn đầu đen',
};

const UNDERTONE_DOT: Record<DigitalSkinId['undertone'], string> = {
  Cool: 'bg-indigo-400',
  Warm: 'bg-amber-400',
  Neutral: 'bg-emerald-400',
};

interface DigitalSkinIdCardProps {
  readonly skinId: DigitalSkinId;
  readonly userName?: string;
  readonly className?: string;
}

function ChipRow({ label, items, tone }: { label: string; items: readonly string[]; tone: string }) {
  return (
    <div>
      <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">{label}</p>
      <div className="flex flex-wrap gap-1.5">
        {items.length === 0 ? (
          <span className="rs-chip border-slate-200 bg-slate-50 text-slate-500">Không có</span>
        ) : (
          items.map((item) => (
            <span key={item} className={cn('rs-chip', tone)}>
              {item}
            </span>
          ))
        )}
      </div>
    </div>
  );
}

/** Thẻ "Hồ sơ Da Kỹ thuật số (Digital Skin ID)" dùng ở màn kết quả Quiz và đầu trang Tủ đồ. */
export function DigitalSkinIdCard({ skinId, userName, className }: DigitalSkinIdCardProps) {
  return (
    <section
      aria-label="Hồ sơ Da Kỹ thuật số"
      className={cn('overflow-hidden rounded-2xl border border-forest-900/10 bg-white shadow-card', className)}
    >
      <div className="flex items-center gap-3 bg-gradient-to-r from-forest-900 to-forest-800 px-5 py-4 text-white">
        <span className="flex size-10 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/15">
          <Fingerprint className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-forest-200">Digital Skin ID</p>
          <p className="truncate text-lg font-extrabold leading-tight">
            {userName ? `${userName} · ` : ''}
            {SKIN_TYPE_LABEL[skinId.skin_type]}
          </p>
        </div>
        <span className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold ring-1 ring-white/15">
          <span className={cn('size-2 rounded-full', UNDERTONE_DOT[skinId.undertone])} />
          Undertone {skinId.undertone}
        </span>
      </div>
      <div className="grid gap-4 p-5 sm:grid-cols-2">
        <ChipRow label="Lịch sử kích ứng" items={skinId.irritation_history} tone="border-rose-200 bg-rose-50 text-rose-700" />
        <ChipRow label="Hoạt chất đang dùng" items={skinId.active_ingredients} tone="border-violet-200 bg-violet-50 text-violet-700" />
        <div className="sm:col-span-2">
          <ChipRow
            label="Mục tiêu chăm sóc da"
            items={skinId.skin_concerns.map((c) => CONCERN_LABEL[c] ?? c)}
            tone="border-jade-100 bg-jade-50 text-jade-800"
          />
        </div>
      </div>
    </section>
  );
}
