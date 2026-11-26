import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { ProductDetailView } from '@/components/marketplace/ProductDetailView';
import { getCabinetData } from '@/lib/data/cabinet';
import { getProductDetailById, getSavedProductIds } from '@/lib/data/marketplace';
import { evaluateCompatibility } from '@/lib/domain/compatibility';
import { detectRoutineConflicts } from '@/lib/domain/conflict';
import { calculatePaoStatus } from '@/lib/domain/pao';
import { getSimulatedReferenceDateIso } from '@/lib/simulation-state';

interface ProductPageProps {
  readonly params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: ProductPageProps): Promise<Metadata> {
  const { id } = await params;
  const { product } = await getProductDetailById(id);
  if (!product) return { title: 'Không tìm thấy sản phẩm' };
  return { title: `${product.brand} ${product.title}` };
}

export default async function ProductDetailPage({ params }: ProductPageProps) {
  const { id } = await params;
  const [{ product }, cabinet] = await Promise.all([getProductDetailById(id), getCabinetData()]);

  if (!product) {
    notFound();
  }

  const [savedIds, referenceDate] = await Promise.all([
    getSavedProductIds(cabinet.userId),
    getSimulatedReferenceDateIso(),
  ]);

  const compatibility = evaluateCompatibility(product, cabinet.skinId, cabinet.blacklist);
  const conflicts = detectRoutineConflicts(product, cabinet.items);
  const pao = calculatePaoStatus(
    product.is_opened ? product.opened_at : null,
    product.pao_months,
    product.expiry_date,
    referenceDate
  );

  return (
    <div className="animate-fade-up space-y-5">
      <div className="flex items-center justify-between gap-3">
        <Link href="/" className="rs-btn-outline rs-btn-sm">
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          Quay lại Khám phá
        </Link>
        <p className="text-xs text-slate-400">
          Khám phá / <span className="font-semibold text-slate-600">{product.brand}</span>
        </p>
      </div>

      <ProductDetailView
        product={product}
        compatibility={compatibility}
        conflicts={conflicts}
        pao={pao}
        initialSaved={savedIds.includes(product.id)}
      />
    </div>
  );
}
