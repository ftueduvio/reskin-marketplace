'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  GitCompareArrows,
  MapPin,
  Plus,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import type { DigitalSkinId, UserAllergenBlacklistRow, UserCabinetItemRow } from '@/types/database';
import type { MarketplaceProduct } from '@/lib/data/marketplace';
import { evaluateCompatibility } from '@/lib/domain/compatibility';
import { detectRoutineConflicts } from '@/lib/domain/conflict';
import { calculatePaoStatus } from '@/lib/domain/pao';
import { CATEGORY_LABELS, VOLUME_TIER_LABELS } from '@/lib/marketplace-constants';
import { UNDERTONE_CHIP_LABEL_VI } from '@/lib/skin-profile-options';
import { cn, formatProductTitle, formatVnd } from '@/lib/utils';
import { PaoProgress } from '@/components/skin-tech/PaoProgress';
import { MAX_COMPARE_ITEMS, useCompare } from './CompareContext';
import { CompatibilityRing } from './CompatibilityRing';
import { ProductThumbnail } from './ProductThumbnail';
import { VerifiedBadge } from './VerifiedBadge';

interface CompareTableViewProps {
  readonly allProducts: readonly MarketplaceProduct[];
  readonly digitalSkinId: DigitalSkinId | null;
  readonly blacklist: readonly UserAllergenBlacklistRow[];
  readonly cabinetItems: readonly UserCabinetItemRow[];
  readonly referenceDate: string;
}

interface CompareRowSpec {
  readonly id: string;
  readonly label: string;
  readonly group: 1 | 2 | 3;
  readonly signature: (item: EnrichedCompareItem) => string;
  readonly render: (item: EnrichedCompareItem) => React.ReactNode;
}

interface EnrichedCompareItem {
  readonly product: MarketplaceProduct;
  readonly compatibility: ReturnType<typeof evaluateCompatibility>;
  readonly conflicts: ReturnType<typeof detectRoutineConflicts>;
  readonly pao: ReturnType<typeof calculatePaoStatus>;
}

const GROUP_META: Record<1 | 2 | 3, { title: string; subtitle: string }> = {
  1: {
    title: '1. Độ hợp da & Cảnh báo xung đột hoạt chất',
    subtitle: 'Chấm điểm cá nhân hóa theo Hồ sơ cơ địa da, Danh sách thành phần cần tránh và tủ đồ hiện tại của bạn',
  },
  2: {
    title: '2. Giá bán, Tình trạng & Hạn sử dụng',
    subtitle: 'Đối chiếu chi phí thực tế, tình trạng sản phẩm, dung tích còn lại và hạn sử dụng sau mở nắp',
  },
  3: {
    title: '3. Chứng từ 3 mức an toàn & Giao nhận tại FTU',
    subtitle: 'Xác thực 3 điểm chống hàng giả, độ uy tín người bán và hình thức bàn giao',
  },
};

export function CompareTableView({
  allProducts,
  digitalSkinId,
  blacklist,
  cabinetItems,
  referenceDate,
}: CompareTableViewProps) {
  const { compareIds, removeFromCompare, openAddModal, clearCompare, addToCompare } = useCompare();
  const [onlyDifferences, setOnlyDifferences] = useState(false);

  const productMap = useMemo(() => {
    const map = new Map<string, MarketplaceProduct>();
    for (const p of allProducts) map.set(p.id, p);
    return map;
  }, [allProducts]);

  const enrichedItems = useMemo<EnrichedCompareItem[]>(() => {
    return compareIds
      .map((id) => productMap.get(id))
      .filter((p): p is MarketplaceProduct => p !== undefined)
      .map((product) => ({
        product,
        compatibility: evaluateCompatibility(product, digitalSkinId, blacklist),
        conflicts: detectRoutineConflicts(product, cabinetItems),
        pao: calculatePaoStatus(
          product.is_opened ? product.opened_at : null,
          product.pao_months,
          product.expiry_date,
          referenceDate
        ),
      }));
  }, [compareIds, productMap, digitalSkinId, blacklist, cabinetItems, referenceDate]);

  const rows: readonly CompareRowSpec[] = useMemo(
    () => [
      // Nhóm 1
      {
        id: 'score',
        label: 'Điểm tương thích da',
        group: 1,
        signature: (x) => `${x.compatibility.score}-${x.compatibility.tier}`,
        render: (x) => (
          <CompatibilityRing score={x.compatibility.score} tier={x.compatibility.tier} compact />
        ),
      },
      {
        id: 'why',
        label: 'Nhận xét cho da bạn',
        group: 1,
        signature: (x) => x.compatibility.whyThisFitsYou,
        render: (x) => (
          <p className="text-xs leading-relaxed text-slate-600">{x.compatibility.whyThisFitsYou}</p>
        ),
      },
      {
        id: 'blacklist',
        label: 'Thành phần cần tránh',
        group: 1,
        signature: (x) => x.compatibility.blacklistedHits.join(','),
        render: (x) =>
          x.compatibility.blacklistedHits.length === 0 ? (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
              <CheckCircle2 className="size-3.5" aria-hidden="true" />
              Không chứa thành phần cần tránh
            </span>
          ) : (
            <div className="flex flex-wrap gap-1">
              {x.compatibility.blacklistedHits.map((hit) => (
                <span key={hit} className="rs-chip border-rose-200 bg-rose-50 text-rose-700">
                  <ShieldAlert className="size-3" aria-hidden="true" />
                  {hit}
                </span>
              ))}
            </div>
          ),
      },
      {
        id: 'conflicts',
        label: 'Xung đột với tủ đồ',
        group: 1,
        signature: (x) => x.conflicts.map((c) => c.ruleId).join(','),
        render: (x) =>
          x.conflicts.length === 0 ? (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
              <CheckCircle2 className="size-3.5" aria-hidden="true" />
              An toàn với tủ đồ hiện tại
            </span>
          ) : (
            <ul className="space-y-1.5">
              {x.conflicts.map((c) => (
                <li
                  key={`${c.ruleId}-${c.conflictingCabinetItemId}`}
                  className={cn(
                    'rounded-lg border px-2.5 py-1.5 text-xs',
                    c.severity === 'high'
                      ? 'border-rose-200 bg-rose-50 text-rose-800'
                      : 'border-amber-200 bg-amber-50 text-amber-800'
                  )}
                >
                  <span className="font-bold">{c.title}</span> (với {c.conflictingProductName})
                </li>
              ))}
            </ul>
          ),
      },
      {
        id: 'undertone',
        label: 'Sắc độ màu',
        group: 1,
        signature: (x) => x.product.undertone,
        render: (x) => (
          <span className="text-xs font-semibold text-slate-700">
            {x.product.undertone === 'None'
              ? 'Không áp dụng'
              : UNDERTONE_CHIP_LABEL_VI[x.product.undertone]}
          </span>
        ),
      },

      // Nhóm 2
      {
        id: 'price',
        label: 'Giá bán lại / Giá gốc',
        group: 2,
        signature: (x) => `${x.product.price}-${x.product.original_price ?? ''}`,
        render: (x) => {
          const pct =
            x.product.original_price && x.product.original_price > x.product.price
              ? Math.round((1 - x.product.price / x.product.original_price) * 100)
              : null;
          return (
            <div>
              <p className="text-base font-extrabold tabular-nums text-forest-900">
                {formatVnd(x.product.price)}
              </p>
              {x.product.original_price && (
                <p className="text-xs text-slate-400 tabular-nums">
                  <span className="line-through">{formatVnd(x.product.original_price)}</span>
                  {pct ? <span className="ml-1.5 font-bold text-jade-700">-{pct}%</span> : null}
                </p>
              )}
            </div>
          );
        },
      },
      {
        id: 'condition',
        label: 'Tình trạng sản phẩm',
        group: 2,
        signature: (x) => x.product.volume_tier,
        render: (x) => (
          <span className="text-xs font-bold text-slate-800">
            {x.product.volume_tier === 'unopened_100'
              ? 'Chưa mở nắp'
              : VOLUME_TIER_LABELS[x.product.volume_tier]}
          </span>
        ),
      },
      {
        id: 'capacity',
        label: 'Dung tích còn lại',
        group: 2,
        signature: (x) =>
          `${x.product.remaining_capacity_ml}/${x.product.total_capacity_ml}`,
        render: (x) => (
          <span className="text-xs font-bold tabular-nums text-slate-800">
            {x.product.remaining_capacity_ml} / {x.product.total_capacity_ml} ml
          </span>
        ),
      },
      {
        id: 'pao',
        label: 'Hạn sử dụng sau mở nắp',
        group: 2,
        signature: (x) => `${x.pao.tier}-${x.pao.elapsedPercent}`,
        render: (x) => <PaoProgress status={x.pao} />,
      },
      {
        id: 'expiry',
        label: 'Hạn sử dụng trên vỏ',
        group: 2,
        signature: (x) => x.product.expiry_date,
        render: (x) => (
          <span className="text-xs font-semibold tabular-nums text-slate-700">
            {x.product.expiry_date.split('-').reverse().join('/')}
          </span>
        ),
      },

      // Nhóm 3
      {
        id: 'verified',
        label: '3 mức an toàn',
        group: 3,
        signature: (x) => String(x.product.is_verified),
        render: (x) =>
          x.product.is_verified ? (
            <VerifiedBadge variant="chip" />
          ) : (
            <span className="rs-chip border-slate-200 bg-slate-50 text-slate-500">Chưa có đủ hóa đơn</span>
          ),
      },
      {
        id: 'retailer',
        label: 'Nguồn mua / Mã lô sản xuất',
        group: 3,
        signature: (x) => `${x.product.retailer_source ?? ''}-${x.product.batch_code_text ?? ''}`,
        render: (x) => (
          <div className="space-y-0.5 text-xs">
            <p className="font-semibold text-slate-800">{x.product.retailer_source ?? 'Chưa khai báo'}</p>
            <p className="font-mono text-[11px] text-slate-500">
              Mã lô: {x.product.batch_code_text ?? '—'}
            </p>
          </div>
        ),
      },
      {
        id: 'delivery',
        label: 'Khu vực nhận hàng',
        group: 3,
        signature: (x) => `${x.product.meetup_area}-${x.product.seller?.trust_score ?? ''}`,
        render: (x) => (
          <div className="space-y-1 text-xs">
            <p className="inline-flex items-center gap-1 font-semibold text-slate-800">
              <MapPin className="size-3.5 text-jade-700" aria-hidden="true" />
              {x.product.meetup_area}
            </p>
            <p className="text-slate-500">Bàn giao trực tiếp qua mã QR 0đ · Giao liên kết 16.000đ</p>
            {x.product.seller && (
              <p className="text-[11px] text-slate-500">
                Người bán: <span className="font-semibold text-slate-700">{x.product.seller.full_name}</span> (
                <span className="tabular-nums font-bold text-forest-900">{x.product.seller.trust_score}</span>đ tín nhiệm)
              </p>
            )}
          </div>
        ),
      },
    ],
    []
  );

  // Khi chưa có sản phẩm nào trong khay -> gợi ý 2 cặp so sánh nhanh
  if (enrichedItems.length === 0) {
    const quickPair = allProducts.slice(0, 2);
    return (
      <div className="rs-card-pad flex flex-col items-center gap-4 py-14 text-center">
        <span className="flex size-14 items-center justify-center rounded-2xl bg-forest-50 text-forest-900 ring-1 ring-forest-100">
          <GitCompareArrows className="size-7" aria-hidden="true" />
        </span>
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">Khay so sánh đang trống</h2>
          <p className="mt-1 max-w-md text-sm text-slate-500">
            Chọn từ 2 đến 3 sản phẩm để đối chiếu trực quan độ hợp da, xung đột hoạt chất, dung tích thực tế và chứng từ 3 mức an toàn.
          </p>
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          <button type="button" onClick={openAddModal} className="rs-btn-primary">
            <Plus className="size-4" aria-hidden="true" />
            Chọn sản phẩm để so sánh
          </button>
          {quickPair.length === 2 && (
            <button
              type="button"
              onClick={() => {
                for (const item of quickPair) addToCompare(item.id);
              }}
              className="rs-btn-outline"
            >
              <Sparkles className="size-4 text-jade-700" aria-hidden="true" />
              Thử so sánh nhanh 2 kem chống nắng tại FTU
            </button>
          )}
        </div>
      </div>
    );
  }

  const canAddMore = enrichedItems.length < MAX_COMPARE_ITEMS;

  return (
    <div className="space-y-6">
      {/* Thanh điều khiển đầu bảng */}
      <div className="rs-card flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
        <p className="text-sm font-semibold text-slate-600">
          Đang đối chiếu{' '}
          <span className="font-extrabold tabular-nums text-forest-900">
            {enrichedItems.length} trong tối đa {MAX_COMPARE_ITEMS}
          </span>{' '}
          sản phẩm
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700 select-none">
            <input
              type="checkbox"
              checked={onlyDifferences}
              onChange={(e) => setOnlyDifferences(e.target.checked)}
              className="size-4 rounded border-slate-300 accent-forest-900"
            />
            Chỉ hiện điểm khác nhau
          </label>
          <button
            type="button"
            onClick={clearCompare}
            className="rs-btn-ghost rs-btn-sm text-slate-500 hover:text-rose-600"
          >
            Xóa khay
          </button>
        </div>
      </div>

      {/* Bảng đối chiếu cuộn ngang an toàn trên mobile */}
      <div className="rs-card overflow-x-auto">
        <table className="w-full min-w-[760px] border-collapse text-left">
          <thead>
            <tr className="border-b border-slate-200/80 bg-slate-50/70">
              <th className="w-[220px] p-5 align-bottom text-xs font-bold uppercase tracking-wider text-slate-500">
                Tiêu chí đối chiếu
              </th>
              {enrichedItems.map(({ product }) => (
                <th key={product.id} className="w-[260px] p-4 align-top">
                  <div className="relative rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-xs">
                    <button
                      type="button"
                      onClick={() => removeFromCompare(product.id)}
                      aria-label={`Bỏ ${formatProductTitle(product.title)}`}
                      className="absolute right-2.5 top-2.5 rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-rose-600"
                    >
                      <X className="size-4" aria-hidden="true" />
                    </button>
                    <ProductThumbnail
                      src={product.cover_photo_url}
                      alt={formatProductTitle(product.title)}
                      brand={product.brand}
                      categorySlug={product.category_slug}
                      productCategory={product.product_category}
                      className="mx-auto mb-3 size-24 rounded-xl border border-slate-100"
                    />
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      {product.brand} · {CATEGORY_LABELS[product.category_slug]}
                    </p>
                    <h3 className="mt-0.5 line-clamp-2 min-h-[38px] text-sm font-extrabold leading-snug text-slate-900">
                      {formatProductTitle(product.title)}
                    </h3>
                    <p className="mt-1.5 text-base font-extrabold tabular-nums text-forest-900">
                      {formatVnd(product.price)}
                    </p>
                    <div className="mt-3 flex gap-2">
                      <Link href={`/products/${product.id}`} className="rs-btn-outline rs-btn-sm flex-1">
                        Xem chi tiết
                      </Link>
                      <Link href={`/checkout/${product.id}`} className="rs-btn-primary rs-btn-sm flex-1">
                        Đặt mua
                        <ArrowRight className="size-3" aria-hidden="true" />
                      </Link>
                    </div>
                  </div>
                </th>
              ))}
              {canAddMore && (
                <th className="w-[220px] p-4 align-middle">
                  <button
                    type="button"
                    onClick={openAddModal}
                    className="flex h-[240px] w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-200 bg-white/70 p-4 text-center transition hover:border-jade-700 hover:bg-jade-50/30"
                  >
                    <span className="flex size-10 items-center justify-center rounded-xl bg-jade-50 text-jade-700">
                      <Plus className="size-5" aria-hidden="true" />
                    </span>
                    <span className="text-sm font-bold text-slate-700">Thêm sản phẩm</span>
                    <span className="text-xs text-slate-400">Chọn món cùng danh mục để đối chiếu</span>
                  </button>
                </th>
              )}
            </tr>
          </thead>

          <tbody>
            {([1, 2, 3] as const).map((groupId) => {
              const groupRows = rows.filter((row) => {
                if (row.group !== groupId) return false;
                if (!onlyDifferences || enrichedItems.length < 2) return true;
                const sigs = new Set(enrichedItems.map((item) => row.signature(item)));
                return sigs.size > 1;
              });

              if (groupRows.length === 0) return null;

              const colSpan = 1 + enrichedItems.length + (canAddMore ? 1 : 0);

              return (
                <GroupSection
                  key={groupId}
                  title={GROUP_META[groupId].title}
                  subtitle={GROUP_META[groupId].subtitle}
                  colSpan={colSpan}
                  rows={groupRows}
                  items={enrichedItems}
                  hasEmptyCol={canAddMore}
                />
              );
            })}
          </tbody>
        </table>

        {onlyDifferences && enrichedItems.length < 2 && (
          <div className="flex items-center gap-2 border-t border-slate-100 bg-amber-50/60 px-5 py-3 text-xs text-amber-800">
            <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
            Hãy thêm ít nhất 2 sản phẩm để bật bộ lọc “Chỉ hiện điểm khác nhau”.
          </div>
        )}
      </div>
    </div>
  );
}

function GroupSection({
  title,
  subtitle,
  colSpan,
  rows,
  items,
  hasEmptyCol,
}: {
  title: string;
  subtitle: string;
  colSpan: number;
  rows: readonly CompareRowSpec[];
  items: readonly EnrichedCompareItem[];
  hasEmptyCol: boolean;
}) {
  return (
    <>
      <tr className="border-y border-forest-100 bg-forest-50/70">
        <td colSpan={colSpan} className="px-5 py-3">
          <p className="text-xs font-extrabold uppercase tracking-wider text-forest-900">{title}</p>
          <p className="mt-0.5 text-[11px] text-forest-800/75">{subtitle}</p>
        </td>
      </tr>
      {rows.map((row) => (
        <tr key={row.id} className="border-b border-slate-100 last:border-b-0">
          <td className="bg-slate-50/40 px-5 py-4 align-top text-xs font-bold text-slate-700">
            {row.label}
          </td>
          {items.map((item) => (
            <td key={`${row.id}-${item.product.id}`} className="px-4 py-4 align-top">
              {row.render(item)}
            </td>
          ))}
          {hasEmptyCol && <td className="px-4 py-4 text-center text-xs text-slate-300">—</td>}
        </tr>
      ))}
    </>
  );
}
