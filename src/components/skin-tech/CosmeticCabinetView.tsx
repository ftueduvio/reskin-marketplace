'use client';

import { useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import {
  Archive,
  CircleCheck,
  Moon,
  Plus,
  RefreshCcw,
  ScanLine,
  ShieldAlert,
  Sparkles,
  Sun,
  SunMoon,
  Trash2,
  TriangleAlert,
  X,
} from 'lucide-react';
import type {
  DigitalSkinId,
  ReactionStatus,
  UsageSlot,
  UserAllergenBlacklistRow,
  UserCabinetItemRow,
} from '@/types/database';
import {
  addBlacklistEntryAction,
  addManualCabinetItemAction,
  removeBlacklistEntryAction,
  removeCabinetItemAction,
} from '@/actions/skin-profile';
import { classifyInciList } from '@/lib/domain/inci-dictionary';
import { calculatePaoStatus, getExpiringCabinetAlerts } from '@/lib/domain/pao';
import { PAO_MONTH_CHOICES } from '@/lib/skin-profile-options';
import { cn, formatProductTitle } from '@/lib/utils';
import { Modal } from '@/components/ui/Modal';
import { DigitalSkinIdCard } from './DigitalSkinIdCard';
import { InciTagEditor } from './InciTagEditor';
import { PaoProgress } from './PaoProgress';

interface CosmeticCabinetViewProps {
  readonly items: readonly UserCabinetItemRow[];
  readonly blacklist: readonly UserAllergenBlacklistRow[];
  readonly skinId: DigitalSkinId | null;
  readonly userName: string;
  readonly referenceDate: string;
  readonly mode: 'live' | 'offline';
}

type StatusFilter = 'all' | ReactionStatus;
type SlotFilter = 'all' | UsageSlot;

const STATUS_FILTERS: readonly { value: StatusFilter; label: string }[] = [
  { value: 'all', label: 'Tất cả' },
  { value: 'safe', label: 'Đang dùng - Hợp da' },
  { value: 'irritated', label: 'Đã loại - Kích ứng' },
];

const SLOT_FILTERS: readonly { value: SlotFilter; label: string; icon: typeof Sun | null }[] = [
  { value: 'all', label: 'Mọi buổi', icon: null },
  { value: 'AM', label: 'Buổi sáng', icon: Sun },
  { value: 'PM', label: 'Buổi tối', icon: Moon },
  { value: 'BOTH', label: 'Cả hai', icon: SunMoon },
];

const SLOT_LABEL: Record<UsageSlot, string> = { AM: 'Buổi sáng', PM: 'Buổi tối', BOTH: 'Cả hai buổi' };

interface Notice {
  readonly type: 'success' | 'error';
  readonly text: string;
}

function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: readonly { value: T; label: string; icon?: typeof Sun | null }[];
  onChange: (next: T) => void;
  label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-white p-1">
      {options.map((option) => {
        const Icon = option.icon ?? null;
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(option.value)}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition',
              active ? 'bg-forest-900 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'
            )}
          >
            {Icon && <Icon className="size-3.5" aria-hidden="true" />}
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

export function CosmeticCabinetView({ items, blacklist, skinId, userName, referenceDate, mode }: CosmeticCabinetViewProps) {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [slotFilter, setSlotFilter] = useState<SlotFilter>('all');
  const [notice, setNotice] = useState<Notice | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [blacklistName, setBlacklistName] = useState('');
  const [blacklistReason, setBlacklistReason] = useState('');
  const [pending, startTransition] = useTransition();

  // Form thêm thủ công
  const [form, setForm] = useState({
    product_name: '',
    brand: '',
    inci: [] as string[],
    reaction_status: 'safe' as ReactionStatus,
    usage_slot: 'BOTH' as UsageSlot,
    opened_at: '',
    pao_months: 12,
  });

  const alerts = useMemo(
    () => getExpiringCabinetAlerts(items, referenceDate, 30),
    [items, referenceDate]
  );

  const visibleItems = useMemo(
    () =>
      items.filter(
        (item) =>
          (statusFilter === 'all' || item.reaction_status === statusFilter) &&
          (slotFilter === 'all' || item.usage_slot === slotFilter)
      ),
    [items, statusFilter, slotFilter]
  );

  const run = (task: () => Promise<{ ok: true; message?: string } | { ok: false; error: string }>, onDone?: () => void) => {
    setNotice(null);
    startTransition(async () => {
      const response = await task();
      if (response.ok) {
        setNotice({ type: 'success', text: response.message ?? 'Đã cập nhật.' });
        onDone?.();
      } else {
        setNotice({ type: 'error', text: response.error });
      }
    });
  };

  const submitManual = () => {
    run(
      () =>
        addManualCabinetItemAction({
          product_name: form.product_name,
          brand: form.brand,
          inci_ingredients: form.inci,
          reaction_status: form.reaction_status,
          usage_slot: form.usage_slot,
          opened_at: form.opened_at || null,
          pao_months: form.pao_months,
        }),
      () => {
        setModalOpen(false);
        setForm({ product_name: '', brand: '', inci: [], reaction_status: 'safe', usage_slot: 'BOTH', opened_at: '', pao_months: 12 });
      }
    );
  };

  const addBlacklist = () => {
    run(
      () => addBlacklistEntryAction({ inci_name: blacklistName, reason_note: blacklistReason }),
      () => {
        setBlacklistName('');
        setBlacklistReason('');
      }
    );
  };

  return (
    <div className="space-y-6">
      {notice && (
        <p
          role={notice.type === 'error' ? 'alert' : 'status'}
          className={cn(
            'flex items-start gap-2 rounded-xl px-4 py-3 text-sm',
            notice.type === 'error' ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-800'
          )}
        >
          {notice.type === 'error' ? <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" /> : <CircleCheck className="mt-0.5 size-4 shrink-0" aria-hidden="true" />}
          {notice.text}
        </p>
      )}

      {/* ===== Khối đầu trang: Digital Skin ID + Personal Blacklist ===== */}
      <div className="grid gap-6 xl:grid-cols-2">
        <div className="space-y-3">
          {skinId ? (
            <DigitalSkinIdCard skinId={skinId} userName={userName} />
          ) : (
            <section className="rs-card-pad flex h-full flex-col items-start justify-center gap-3">
              <span className="flex size-11 items-center justify-center rounded-xl bg-jade-50 text-jade-700">
                <Sparkles className="size-5" aria-hidden="true" />
              </span>
              <h2 className="text-base font-extrabold text-slate-900">Chưa có Hồ sơ cơ địa da</h2>
              <p className="text-sm text-slate-500">Hoàn thành khảo sát 45 giây để ReSkin chấm điểm độ hợp da và cảnh báo xung đột hoạt chất cho bạn.</p>
            </section>
          )}
          <div className="flex flex-wrap gap-2">
            <Link href="/skin-quiz" className="rs-btn-outline">
              <RefreshCcw className="size-4" aria-hidden="true" />
              {skinId ? 'Cập nhật khảo sát da' : 'Khảo sát cơ địa da'}
            </Link>
            <Link href="/cabinet/audit" className="rs-btn-primary">
              <ScanLine className="size-4" aria-hidden="true" />
              Rà soát sản phẩm đang dùng
            </Link>
          </div>
        </div>

        <section className="rs-card-pad" aria-label="Danh sách thành phần cần tránh">
          <div className="flex items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900">
              <ShieldAlert className="size-[18px] text-rose-600" aria-hidden="true" />
              Danh sách thành phần cần tránh
            </h2>
            <span className="rs-chip border-rose-200 bg-rose-50 tabular-nums text-rose-700">{blacklist.length} chất</span>
          </div>
          <p className="mt-1 text-xs text-slate-500">Sản phẩm chứa các thành phần này sẽ được cảnh báo không khuyến nghị trên sàn giao dịch.</p>

          <ul className="mt-4 grid gap-2 sm:grid-cols-2">
            {blacklist.length === 0 && (
              <li className="rounded-xl bg-slate-50 px-4 py-6 text-center text-sm text-slate-400 sm:col-span-2">
                Chưa có thành phần nào cần tránh.
              </li>
            )}
            {blacklist.map((entry) => (
              <li key={entry.id} className="group relative rounded-xl border border-rose-200 bg-rose-50/60 p-3">
                <div className="flex items-start justify-between gap-2">
                  <p className="min-w-0 truncate text-sm font-bold text-rose-800">{entry.inci_name}</p>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <span className="text-xs font-extrabold tabular-nums text-rose-700">{entry.suspect_score}%</span>
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() => run(() => removeBlacklistEntryAction(entry.id))}
                      className="rounded-full p-1 text-rose-400 transition hover:bg-rose-100 hover:text-rose-700"
                      aria-label={`Gỡ ${entry.inci_name} khỏi danh sách thành phần cần tránh`}
                    >
                      <X className="size-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
                {entry.reason_note && <p className="mt-1 line-clamp-3 text-[11px] leading-relaxed text-rose-900/70">{entry.reason_note}</p>}
              </li>
            ))}
          </ul>

          <form
            onSubmit={(event) => {
              event.preventDefault();
              addBlacklist();
            }}
            className="mt-4 flex flex-col gap-2 sm:flex-row"
          >
            <input
              value={blacklistName}
              onChange={(e) => setBlacklistName(e.target.value)}
              placeholder="Tên thành phần"
              aria-label="Tên thành phần cần tránh"
              className="rs-input sm:flex-1"
            />
            <input
              value={blacklistReason}
              onChange={(e) => setBlacklistReason(e.target.value)}
              placeholder="Lý do"
              aria-label="Lý do cần tránh"
              className="rs-input sm:flex-1"
            />
            <button type="submit" disabled={pending || blacklistName.trim().length === 0} className="rs-btn-outline shrink-0">
              <Plus className="size-4" aria-hidden="true" />
              Thêm
            </button>
          </form>
        </section>
      </div>

      {/* ===== Banner cảnh báo PAO ===== */}
      {alerts.length > 0 && (
        <section role="alert" className="overflow-hidden rounded-2xl border border-rose-200 bg-gradient-to-r from-rose-50 to-orange-50">
          <div className="flex items-center gap-3 border-b border-rose-200/70 px-5 py-3">
            <span className="flex size-9 items-center justify-center rounded-xl bg-rose-600 text-white">
              <TriangleAlert className="size-[18px]" aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm font-extrabold text-rose-900">Cảnh báo hạn mở nắp</p>
              <p className="text-xs text-rose-800/80">
                <span className="font-bold tabular-nums">{alerts.length}</span> sản phẩm còn dưới 30 ngày hoặc đã quá hạn — nên dùng hết hoặc ngừng sử dụng.
              </p>
            </div>
          </div>
          <ul className="divide-y divide-rose-200/60">
            {alerts.map((alert) => (
              <li key={alert.itemId} className="flex items-center justify-between gap-3 px-5 py-2.5 text-sm text-rose-950">
                <span className="min-w-0 truncate">{alert.alertMessage}</span>
                <span className={cn('rs-chip shrink-0 tabular-nums', alert.tier === 'expired' ? 'border-slate-300 bg-slate-800 text-white' : 'border-rose-300 bg-white text-rose-700')}>
                  {alert.tier === 'expired' ? 'Hết hạn' : `${alert.remainingDays} ngày`}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* ===== Lưới sản phẩm ===== */}
      <section aria-label="Sản phẩm trong tủ đồ">
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <h2 className="mr-auto text-lg font-extrabold text-slate-900">
            Sản phẩm trong tủ <span className="text-sm font-semibold tabular-nums text-slate-400">({visibleItems.length}/{items.length})</span>
          </h2>
          <Segmented value={statusFilter} options={STATUS_FILTERS} onChange={setStatusFilter} label="Lọc theo trạng thái" />
          <Segmented value={slotFilter} options={SLOT_FILTERS} onChange={setSlotFilter} label="Lọc theo buổi sử dụng" />
          <button type="button" onClick={() => setModalOpen(true)} className="rs-btn-primary" disabled={mode === 'offline'} title={mode === 'offline' ? 'Cần kết nối Supabase để lưu' : undefined}>
            <Plus className="size-4" aria-hidden="true" />
            Thêm món
          </button>
        </div>

        {visibleItems.length === 0 ? (
          <div className="rs-card flex flex-col items-center gap-3 px-6 py-16 text-center">
            <span className="flex size-12 items-center justify-center rounded-2xl bg-forest-50 text-forest-800">
              <Archive className="size-6" aria-hidden="true" />
            </span>
            <p className="text-sm font-semibold text-slate-700">{items.length === 0 ? 'Tủ đồ đang trống' : 'Không có sản phẩm phù hợp bộ lọc'}</p>
            <p className="max-w-sm text-xs text-slate-500">Rà soát sản phẩm đang dùng hoặc thêm thủ công để bắt đầu theo dõi hạn mở nắp.</p>
            <Link href="/cabinet/audit" className="rs-btn-primary">
              Rà soát sản phẩm đang dùng
            </Link>
          </div>
        ) : (
          <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {visibleItems.map((item) => {
              const pao = calculatePaoStatus(item.opened_at, item.pao_months, null, referenceDate);
              const badges = classifyInciList(item.inci_ingredients).entries
                .filter((e) => e.isStrongActive || e.isIrritant || e.group === 'niacinamide')
                .slice(0, 4);
              const safe = item.reaction_status === 'safe';
              return (
                <li key={item.id} id={`item-${item.id}`} className="rs-card flex flex-col gap-4 p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-[11px] font-semibold uppercase tracking-wider text-slate-400">{item.brand || 'Chưa rõ hãng'}</p>
                      <h3 className="mt-0.5 line-clamp-2 text-[15px] font-bold leading-snug text-slate-900">
                        {formatProductTitle(item.product_name)}
                      </h3>
                    </div>
                    <span className={cn('rs-chip shrink-0', safe ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-rose-200 bg-rose-50 text-rose-700')}>
                      {safe ? '🟢 Hợp da' : '🔴 Kích ứng'}
                    </span>
                  </div>

                  <PaoProgress status={pao} />

                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rs-chip border-slate-200 bg-slate-50 text-slate-600">{SLOT_LABEL[item.usage_slot]}</span>
                    {badges.map((entry) => (
                      <span
                        key={entry.canonicalName}
                        className={cn(
                          'rs-chip',
                          entry.isIrritant ? 'border-amber-200 bg-amber-50 text-amber-800' : entry.isStrongActive ? 'border-violet-200 bg-violet-50 text-violet-700' : 'border-jade-100 bg-jade-50 text-jade-800'
                        )}
                        title={entry.vietnameseBenefit}
                      >
                        {entry.canonicalName}
                      </span>
                    ))}
                    <span className="text-[11px] tabular-nums text-slate-400">{item.inci_ingredients.length} thành phần</span>
                  </div>

                  <div className="mt-auto flex justify-end border-t border-slate-100 pt-3">
                    {confirmDeleteId === item.id ? (
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-slate-500">Xóa món này?</span>
                        <button
                          type="button"
                          disabled={pending}
                          onClick={() => run(() => removeCabinetItemAction(item.id), () => setConfirmDeleteId(null))}
                          className="rs-btn-danger rs-btn-sm"
                        >
                          Xóa
                        </button>
                        <button type="button" onClick={() => setConfirmDeleteId(null)} className="rs-btn-ghost rs-btn-sm">
                          Hủy
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(item.id)}
                        disabled={mode === 'offline'}
                        className="rs-btn-ghost rs-btn-sm text-slate-500 disabled:opacity-40"
                        aria-label={`Xóa ${item.product_name} khỏi tủ đồ`}
                      >
                        <Trash2 className="size-3.5" aria-hidden="true" />
                        Xóa
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* ===== Modal thêm món thủ công ===== */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Thêm món vào tủ đồ"
        description="Nhập thông tin sản phẩm bạn đang có để theo dõi hạn mở nắp và lọc thành phần gây kích ứng."
        footer={
          <>
            <button type="button" onClick={() => setModalOpen(false)} className="rs-btn-ghost" disabled={pending}>
              Hủy
            </button>
            <button type="button" onClick={submitManual} className="rs-btn-primary" disabled={pending || form.product_name.trim().length === 0}>
              Thêm vào tủ đồ
            </button>
          </>
        }
      >
        <div className="space-y-4">
          {notice?.type === 'error' && (
            <p role="alert" className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
              {notice.text}
            </p>
          )}
          <div className="grid gap-3 sm:grid-cols-[1fr_170px]">
            <label className="block text-xs font-semibold text-slate-500">
              Tên sản phẩm *
              <input value={form.product_name} onChange={(e) => setForm((f) => ({ ...f, product_name: e.target.value }))} className="rs-input mt-1.5" placeholder="Nhập tên sản phẩm" />
            </label>
            <label className="block text-xs font-semibold text-slate-500">
              Thương hiệu
              <input value={form.brand} onChange={(e) => setForm((f) => ({ ...f, brand: e.target.value }))} className="rs-input mt-1.5" placeholder="Nhập tên thương hiệu" />
            </label>
          </div>
          <div>
            <p className="mb-1.5 text-xs font-semibold text-slate-500">Bảng thành phần</p>
            <InciTagEditor value={form.inci} onChange={(inci) => setForm((f) => ({ ...f, inci }))} />
          </div>
          <div>
            <p className="mb-1.5 text-xs font-semibold text-slate-500">Phản ứng của da</p>
            <Segmented
              value={form.reaction_status}
              options={[
                { value: 'safe', label: '🟢 Hợp da' },
                { value: 'irritated', label: '🔴 Kích ứng' },
              ]}
              onChange={(reaction_status) => setForm((f) => ({ ...f, reaction_status }))}
              label="Phản ứng của da"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="block text-xs font-semibold text-slate-500">
              Buổi sử dụng
              <select value={form.usage_slot} onChange={(e) => setForm((f) => ({ ...f, usage_slot: e.target.value as UsageSlot }))} className="rs-input mt-1.5">
                <option value="AM">Buổi sáng</option>
                <option value="PM">Buổi tối</option>
                <option value="BOTH">Cả hai buổi</option>
              </select>
            </label>
            <label className="block text-xs font-semibold text-slate-500">
              Ngày mở nắp
              <input
                type="date"
                value={form.opened_at}
                max={referenceDate}
                onChange={(e) => setForm((f) => ({ ...f, opened_at: e.target.value }))}
                className="rs-input mt-1.5 tabular-nums"
              />
            </label>
            <label className="block text-xs font-semibold text-slate-500">
              Hạn sử dụng sau mở nắp
              <select value={form.pao_months} onChange={(e) => setForm((f) => ({ ...f, pao_months: Number(e.target.value) }))} className="rs-input mt-1.5 tabular-nums">
                {PAO_MONTH_CHOICES.map((m) => (
                  <option key={m} value={m}>
                    {m} tháng
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>
      </Modal>
    </div>
  );
}
