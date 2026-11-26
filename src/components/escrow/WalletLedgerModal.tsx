'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowDownLeft, ArrowUpRight, LoaderCircle, Lock, Plus, Wallet } from 'lucide-react';
import type { WalletTransactionRow, WalletTxType } from '@/types/database';
import { topupDemoWalletAction } from '@/actions/escrow';
import { cn, formatVnd } from '@/lib/utils';
import { Modal } from '@/components/ui/Modal';

interface WalletLedgerModalProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly walletBalance: number;
  readonly escrowHeldBalance: number;
  readonly transactions: readonly WalletTransactionRow[];
}

const TX_TYPE_LABELS: Record<WalletTxType, string> = {
  topup: 'Nạp tiền Demo',
  escrow_lock: 'Khóa bảo chứng',
  escrow_release: 'Giải ngân Escrow',
  refund: 'Hoàn tiền',
  penalty_compensation: 'Đền bù vi phạm',
  penalty_deduction: 'Khấu trừ chế tài',
  platform_fee: 'Phí sàn bảo chứng',
  shipping_fee: 'Phí ship chế tài',
};

const timeFormatter = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
});

/**
 * Ngăn kéo / Modal Sổ cái Ví bảo chứng Escrow (Hiển thị số dư khả dụng, tiền đang khóa & bảng wallet_transactions).
 */
export function WalletLedgerModal({
  open,
  onClose,
  walletBalance,
  escrowHeldBalance,
  transactions,
}: WalletLedgerModalProps) {
  const router = useRouter();
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const handleTopup = () => {
    setNotice(null);
    startTransition(async () => {
      const res = await topupDemoWalletAction(500_000);
      if (res.ok) {
        setNotice(res.message ?? 'Đã nạp +500.000đ vào ví Demo.');
        router.refresh();
      } else {
        setNotice(res.error);
      }
    });
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Ví bảo chứng Escrow & Sổ cái giao dịch"
      description="Mọi biến động tiền đều được ghi nhận nguyên tử vào bảng wallet_transactions."
      footer={
        <button type="button" onClick={onClose} className="rs-btn-outline">
          Đóng
        </button>
      }
    >
      <div className="space-y-4">
        {/* 2 thẻ số dư */}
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
              Nạp +500.000đ Demo
            </button>
          </div>

          <div className="rounded-2xl border border-amber-200/80 bg-amber-50/70 p-4">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-amber-800">
              <Lock className="size-3.5" aria-hidden="true" />
              Đang tạm giữ Escrow
            </p>
            <p className="mt-1.5 text-2xl font-extrabold tabular-nums text-amber-950">
              {formatVnd(escrowHeldBalance)}
            </p>
            <p className="mt-2 text-[11px] leading-relaxed text-amber-900/75">
              Tiền khóa an toàn cho các đơn đang giao hoặc chờ quét QR Handshake.
            </p>
          </div>
        </div>

        {notice && (
          <p className="rounded-xl bg-jade-50 px-3.5 py-2 text-xs font-semibold text-jade-800">
            {notice}
          </p>
        )}

        {/* Bảng lịch sử sổ cái */}
        <div>
          <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">
            Lịch sử sổ cái ({transactions.length} giao dịch gần nhất)
          </p>
          {transactions.length === 0 ? (
            <p className="rounded-xl bg-slate-50 py-8 text-center text-xs text-slate-400">
              Chưa có giao dịch ví nào.
            </p>
          ) : (
            <div className="max-h-72 overflow-y-auto rounded-xl border border-slate-200/80">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="sticky top-0 border-b border-slate-200 bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-3 py-2">Loại & Mô tả</th>
                    <th className="px-3 py-2 text-right">Biến động</th>
                    <th className="px-3 py-2 text-right">Số dư sau</th>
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
                          <p className="line-clamp-1 text-[11px] text-slate-500">{tx.description}</p>
                          <p className="mt-0.5 text-[10px] tabular-nums text-slate-400">
                            {timeFormatter.format(new Date(tx.created_at))}
                          </p>
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-right font-extrabold tabular-nums">
                          {isZeroWallet ? (
                            <span className="text-slate-500">
                              Escrow {tx.escrow_delta > 0 ? '+' : ''}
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
    </Modal>
  );
}
