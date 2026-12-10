'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import {
  Ban,
  CheckCircle2,
  Gavel,
  LoaderCircle,
  Scale,
  ShieldAlert,
  Truck,
  UserX,
} from 'lucide-react';
import type { DisputeAction, DisputeReasonCode } from '@/types/database';
import type { EnrichedOrder } from '@/lib/data/orders';
import { resolveDisputeAction } from '@/actions/escrow';
import { cn, formatProductTitle, formatVnd } from '@/lib/utils';
import { ProductThumbnail } from '@/components/marketplace/ProductThumbnail';

interface ArbitrationPanelProps {
  readonly disputedOrders: readonly EnrichedOrder[];
  readonly isAdmin: boolean;
}

const REASON_LABELS: Record<DisputeReasonCode, string> = {
  broken_leaking: 'Hàng vỡ hoặc rò rỉ do vận chuyển',
  fake_batch_mismatch: 'Mã lô sản xuất không khớp hóa đơn',
  volume_deficit_30: 'Dung tích thực tế hụt hơn 30% so với ảnh soi đèn flash',
};

const RESOLUTION_BRANCHES: readonly {
  readonly action: DisputeAction;
  readonly label: string;
  readonly sub: string;
  readonly tone: string;
  readonly icon: typeof Ban;
}[] = [
  {
    action: 'approve_fake_or_expired',
    label: '1. Xác nhận hàng giả hoặc quá hạn',
    sub: 'Hoàn 100% người mua · Khóa vĩnh viễn tài khoản người bán',
    tone: 'border-rose-300 bg-rose-50 text-rose-900 hover:bg-rose-100',
    icon: Ban,
  },
  {
    action: 'approve_volume_deficit',
    label: '2. Khai khống dung tích hơn 30%',
    sub: 'Hoàn 100% người mua · Phạt người bán 32.000đ phí vận chuyển và trừ 20 điểm uy tín',
    tone: 'border-amber-300 bg-amber-50 text-amber-950 hover:bg-amber-100',
    icon: ShieldAlert,
  },
  {
    action: 'reject_false_dispute',
    label: '3. Bác khiếu nại sai sự thật',
    sub: 'Giải ngân ngay cho người bán · Khóa mã ưu đãi người mua 30 ngày',
    tone: 'border-jade-200 bg-jade-50 text-forest-900 hover:bg-jade-100',
    icon: CheckCircle2,
  },
  {
    action: 'buyer_no_show',
    label: '4. Bom hàng hoặc không đến hẹn',
    sub: 'Trích 32.000đ đền bù người bán · Hoàn phần còn lại · Ghi nhận 1 lần vi phạm',
    tone: 'border-violet-200 bg-violet-50 text-violet-900 hover:bg-violet-100',
    icon: UserX,
  },
  {
    action: 'approve_shipping_damage',
    label: '5. Lỗi vỡ hoặc rò rỉ do vận chuyển',
    sub: 'Hoàn 100% người mua · Không trừ điểm tín nhiệm người bán',
    tone: 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100',
    icon: Truck,
  },
];

/**
 * Màn 10 — Bảng Trọng tài ReSkin đối chiếu chứng từ 3 điểm vs bằng chứng khiếu nại và thực thi chế tài.
 */
export function ArbitrationPanel({ disputedOrders, isAdmin }: ArbitrationPanelProps) {
  const router = useRouter();
  const [notesByOrder, setNotesByOrder] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [pendingOrderId, setPendingOrderId] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const handleResolve = (orderId: string, action: DisputeAction) => {
    setFeedback(null);
    setPendingOrderId(orderId);
    startTransition(async () => {
      const res = await resolveDisputeAction({
        orderId,
        action,
        adminNote: notesByOrder[orderId] ?? 'Đã đối chiếu chứng từ 3 điểm và bằng chứng thực tế.',
      });
      setPendingOrderId(null);
      if (!res.ok) {
        setFeedback({ type: 'err', text: res.error });
        return;
      }
      setFeedback({ type: 'ok', text: res.message ?? res.data.summary });
      router.refresh();
    });
  };

  return (
    <section className="space-y-4" aria-label="Bảng Trọng tài tranh chấp ReSkin">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-violet-200 bg-gradient-to-r from-violet-50 to-slate-50 px-5 py-4">
        <div className="flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-xl bg-violet-700 text-white">
            <Scale className="size-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-sm font-extrabold text-slate-900">
              Trung tâm xử lý tranh chấp ReSkin
            </p>
            <p className="text-xs text-slate-600">
              {isAdmin
                ? 'Bạn có quyền xem xét chứng từ và ban hành quyết định xử lý Ví bảo chứng.'
                : 'Chỉ quản trị viên ReSkin mới có quyền ban hành quyết định xử lý khiếu nại.'}
            </p>
          </div>
        </div>
        <span className="rs-chip border-violet-200 bg-white font-bold tabular-nums text-violet-800">
          {disputedOrders.length} hồ sơ đang mở
        </span>
      </div>

      {feedback && (
        <p
          role={feedback.type === 'err' ? 'alert' : 'status'}
          className={cn(
            'rounded-xl px-4 py-3 text-sm font-semibold',
            feedback.type === 'err' ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-800'
          )}
        >
          {feedback.text}
        </p>
      )}

      {disputedOrders.length === 0 ? (
        <div className="rs-card-pad py-12 text-center">
          <Gavel className="mx-auto size-8 text-slate-300" aria-hidden="true" />
          <p className="mt-2 text-sm font-bold text-slate-700">Hiện không có hồ sơ khiếu nại nào chờ xử lý</p>
          <p className="mt-1 text-xs text-slate-500">
            Khi người mua mở khiếu nại trong cửa sổ thẩm định 24h, hồ sơ đối chiếu 2 chiều sẽ hiện ngay tại đây.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {disputedOrders.map((order) => (
            <article key={order.id} className="rs-card-pad space-y-5">
              {/* Đầu hồ sơ */}
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-extrabold text-forest-900">
                      {order.order_code}
                    </span>
                    <span className="rs-chip border-rose-200 bg-rose-50 text-rose-700">
                      Đang đóng băng {formatVnd(order.escrow_total)}
                    </span>
                  </div>
                  <h3 className="mt-1 text-base font-extrabold text-slate-900">
                    {order.product ? formatProductTitle(order.product.title) : 'Sản phẩm mỹ phẩm'}
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Người mua: <span className="font-semibold text-slate-700">{order.buyerName}</span>
                    {' · '}
                    Người bán: <span className="font-semibold text-slate-700">{order.sellerName}</span>
                  </p>
                </div>
                {order.dispute && (
                  <span className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-900">
                    Lý do: {REASON_LABELS[order.dispute.reason_code]}
                  </span>
                )}
              </div>

              {/* Đối chiếu 2 cột: Chứng từ 3 điểm ban đầu vs Bằng chứng khiếu nại */}
              <div className="grid gap-4 md:grid-cols-2">
                <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4">
                  <p className="mb-2 text-xs font-extrabold uppercase tracking-wider text-jade-700">
                    Chứng từ 3 điểm ban đầu của người bán
                  </p>
                  <div className="flex gap-3">
                    {order.product && (
                      <ProductThumbnail
                        src={order.product.verification_photo_url ?? order.product.cover_photo_url}
                        alt={formatProductTitle(order.product.title)}
                        brand={order.product.brand}
                        categorySlug={order.product.category_slug}
                        productCategory={order.product.product_category}
                        className="size-20 shrink-0 rounded-xl border border-white shadow-xs"
                      />
                    )}
                    <div className="space-y-1 text-xs text-slate-600">
                      <p>
                        Dung tích công bố:{' '}
                        <span className="font-bold tabular-nums text-slate-900">
                          {order.product?.remaining_capacity_ml}/{order.product?.total_capacity_ml} ml
                        </span>
                      </p>
                      <p>
                        Mã lô sản xuất:{' '}
                        <span className="font-mono font-bold text-slate-900">
                          {order.product?.batch_code_text ?? 'Không có'}
                        </span>
                      </p>
                      <p>
                        Nguồn hóa đơn:{' '}
                        <span className="font-semibold text-slate-800">
                          {order.product?.retailer_source ?? 'Chưa cung cấp'}
                        </span>
                      </p>
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl border border-rose-200/80 bg-rose-50/40 p-4">
                  <p className="mb-2 text-xs font-extrabold uppercase tracking-wider text-rose-700">
                    Bằng chứng khiếu nại của người mua
                  </p>
                  <p className="text-xs leading-relaxed text-slate-800">
                    “{order.dispute?.description ?? 'Người mua báo cáo sản phẩm không đúng tình trạng kiểm chứng.'}”
                  </p>
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {(order.dispute?.evidence_urls ?? []).map((url, idx) => (
                      <span
                        key={`${url}-${idx}`}
                        className="rs-chip border-rose-200 bg-white font-mono text-[10px] text-rose-800"
                      >
                        Bằng chứng #{idx + 1}: {url.split('/').pop()}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              {/* Ghi chú trọng tài + 4+1 nhánh chế tài */}
              <div className="space-y-3">
                <label className="block text-xs font-bold text-slate-600">
                  Ghi chú biên bản phán quyết của Trọng tài
                  <input
                    value={notesByOrder[order.id] ?? ''}
                    onChange={(e) =>
                      setNotesByOrder((prev) => ({ ...prev, [order.id]: e.target.value }))
                    }
                    placeholder="Nhập ghi chú kết quả đối chiếu chứng từ..."
                    className="rs-input mt-1.5"
                  />
                </label>

                <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {RESOLUTION_BRANCHES.map((branch) => {
                    const Icon = branch.icon;
                    const busy = pending && pendingOrderId === order.id;
                    return (
                      <button
                        key={branch.action}
                        type="button"
                        disabled={!isAdmin || busy}
                        onClick={() => handleResolve(order.id, branch.action)}
                        className={cn(
                          'flex flex-col items-start gap-1 rounded-xl border p-3 text-left transition disabled:cursor-not-allowed disabled:opacity-50',
                          branch.tone
                        )}
                      >
                        <span className="flex items-center gap-1.5 text-xs font-extrabold">
                          {busy ? (
                            <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
                          ) : (
                            <Icon className="size-3.5" aria-hidden="true" />
                          )}
                          {branch.label}
                        </span>
                        <span className="text-[11px] leading-snug opacity-85">{branch.sub}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
