'use client';

import { useEffect, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowDownLeft, ArrowUpRight, LoaderCircle, Lock, Plus, Wallet, X } from 'lucide-react';
import type { WalletTransactionRow, WalletTxType } from '@/types/database';
import { topupDemoWalletAction } from '@/actions/escrow';
import { useReskinData } from '@/components/shared/ReskinDataContext';
import { cn, formatVnd } from '@/lib/utils';

interface WalletLedgerModalProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly walletBalance: number;
  readonly escrowHeldBalance: number;
  readonly transactions: readonly WalletTransactionRow[];
}

const TX_TYPE_LABELS: Record<WalletTxType, string> = {
  topup: 'Nạp tiền vào ví',
  escrow_lock: 'Khóa tiền bảo chứng',
  escrow_release: 'Giải ngân bảo chứng',
  refund: 'Hoàn tiền',
  penalty_compensation: 'Đền bù vi phạm',
  penalty_deduction: 'Khấu trừ chế tài',
  platform_fee: 'Phí bảo chứng nền tảng',
  shipping_fee: 'Phí vận chuyển chế tài',
};

const timeFormatter = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
});

/**
 * Modal Ví bảo chứng & Lịch sử giao dịch:
 * - Khóa cuộn trang nền khi mở (`document.body.style.overflow = 'hidden'`).
 * - Chiều cao cố định theo màn hình (`h-[82vh] max-h-[680px]`).
 * - Cố định (`shrink-0`) tiêu đề + 2 thẻ số dư ở nửa trên.
 * - Vùng Lịch sử giao dịch gần đây có thanh trượt dọc hiển thị rõ ràng (`reskin-wallet-scroll`).
 */
export function WalletLedgerModal({
  open,
  onClose,
  walletBalance,
  escrowHeldBalance,
  transactions,
}: WalletLedgerModalProps) {
  const router = useRouter();
  const { applyOptimisticWalletDelta, syncNow } = useReskinData();
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [open, onClose]);

  const handleTopup = () => {
    setNotice(null);
    startTransition(async () => {
      const res = await topupDemoWalletAction(500_000);
      if (res.ok) {
        applyOptimisticWalletDelta(500_000, 0);
        setNotice(res.message ?? 'Đã nạp thêm 500.000đ vào Ví bảo chứng.');
        syncNow();
        router.refresh();
      } else {
        setNotice(res.error);
      }
    });
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        type="button"
        data-no-press="true"
        aria-label="Đóng cửa sổ Ví bảo chứng"
        onClick={onClose}
        className="fixed inset-0 bg-slate-900/45"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="Ví bảo chứng và Lịch sử giao dịch"
        className="relative flex h-[82vh] max-h-[680px] w-full max-w-2xl animate-fade-up flex-col overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-2xl"
      >
        {/* Tiêu đề cố định */}
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-slate-100 px-5 py-4 sm:px-6">
          <div>
            <h2 className="text-base font-extrabold text-slate-900">
              Ví bảo chứng &amp; Lịch sử giao dịch
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Theo dõi số dư khả dụng, tiền đang tạm giữ và lịch sử biến động minh bạch.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rs-btn-ghost size-8 shrink-0 !p-0"
            aria-label="Đóng hộp thoại"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        {/* 2 thẻ số dư cố định ở nửa trên */}
        <div className="shrink-0 space-y-3 border-b border-slate-100 px-5 py-4 sm:px-6">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-2xl border border-jade-100 bg-gradient-to-br from-forest-900 to-forest-800 p-4 text-white">
              <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-forest-200">
                <Wallet className="size-3.5" aria-hidden="true" />
                Số dư khả dụng
              </p>
              <p className="mt-1.5 text-2xl font-extrabold tabular-nums">
                {formatVnd(walletBalance)}
              </p>
              <button
                type="button"
                disabled={pending}
                onClick={handleTopup}
                className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-white/25"
              >
                {pending ? (
                  <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Plus className="size-3.5" aria-hidden="true" />
                )}
                Nạp thêm 500.000đ
              </button>
            </div>

            <div className="rounded-2xl border border-amber-200/80 bg-amber-50/70 p-4">
              <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-amber-800">
                <Lock className="size-3.5" aria-hidden="true" />
                Đang tạm giữ bảo chứng
              </p>
              <p className="mt-1.5 text-2xl font-extrabold tabular-nums text-amber-950">
                {formatVnd(escrowHeldBalance)}
              </p>
              <p className="mt-2 text-[11px] leading-relaxed text-amber-900/75">
                Tiền giữ an toàn cho các đơn đang giao hoặc chờ nhận hàng trực tiếp.
              </p>
            </div>
          </div>

          {notice && (
            <p className="rounded-xl bg-jade-50 px-3.5 py-2 text-xs font-semibold text-jade-800">
              {notice}
            </p>
          )}
        </div>

        {/* Khu vực LỊCH SỬ GIAO DỊCH GẦN ĐÂY có thanh trượt dọc hiển thị rõ ràng */}
        <div className="flex min-h-0 flex-1 flex-col px-5 pt-4 sm:px-6">
          <p className="mb-2.5 shrink-0 text-xs font-bold uppercase tracking-wider text-slate-500">
            Lịch sử giao dịch gần đây
          </p>

          <div
            onWheel={(e) => e.stopPropagation()}
            className="min-h-0 flex-1 overflow-y-scroll overscroll-contain pb-6 pr-2 reskin-wallet-scroll"
          >
            {transactions.length === 0 ? (
              <p className="rounded-xl bg-slate-50 py-10 text-center text-xs text-slate-400">
                Chưa có giao dịch ví nào.
              </p>
            ) : (
              <div className="overflow-hidden rounded-xl border border-slate-200/80">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-3 py-2.5">Loại &amp; Mô tả</th>
                      <th className="px-3 py-2.5 text-right">Biến động</th>
                      <th className="px-3 py-2.5 text-right">Số dư sau</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {transactions.map((tx) => {
                      const isPositive = tx.amount > 0;
                      const isZeroWallet = tx.amount === 0;
                      return (
                        <tr key={tx.id} className="hover:bg-slate-50/70">
                          <td className="px-3 py-2.5">
                            <p className="font-bold text-slate-800">
                              {TX_TYPE_LABELS[tx.tx_type] ?? tx.tx_type}
                            </p>
                            <p className="text-[11px] leading-snug text-slate-500">
                              {tx.description}
                            </p>
                            <p className="mt-0.5 text-[10px] tabular-nums text-slate-400">
                              {timeFormatter.format(new Date(tx.created_at))}
                            </p>
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5 text-right font-extrabold tabular-nums">
                            {isZeroWallet ? (
                              <span className="text-slate-500">
                                Tạm giữ {tx.escrow_delta > 0 ? '+' : ''}
                                {formatVnd(tx.escrow_delta)}
                              </span>
                            ) : (
                              <span
                                className={cn(
                                  'inline-flex items-center gap-0.5',
                                  isPositive ? 'text-emerald-700' : 'text-rose-600'
                                )}
                              >
                                {isPositive ? (
                                  <ArrowDownLeft className="size-3" aria-hidden="true" />
                                ) : (
                                  <ArrowUpRight className="size-3" aria-hidden="true" />
                                )}
                                {isPositive ? '+' : ''}
                                {formatVnd(tx.amount)}
                              </span>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5 text-right font-semibold tabular-nums text-slate-700">
                            {formatVnd(tx.balance_after)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Footer cố định */}
        <div className="flex shrink-0 justify-end gap-2 border-t border-slate-100 bg-slate-50/60 px-5 py-3 sm:px-6">
          <button type="button" onClick={onClose} className="rs-btn-outline">
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
}
