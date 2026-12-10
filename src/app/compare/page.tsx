import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { PageHeader } from '@/components/shared/PageHeader';
import { CompareTableView } from '@/components/marketplace/CompareTableView';
import { getCabinetData } from '@/lib/data/cabinet';
import { getMarketplaceProducts } from '@/lib/data/marketplace';
import { getSimulatedReferenceDateIso } from '@/lib/simulation-state';

export const metadata: Metadata = { title: 'So sánh sản phẩm' };

export default async function ComparePage() {
  const [{ products }, cabinet, referenceDate] = await Promise.all([
    getMarketplaceProducts({ includeSold: true }),
    getCabinetData(),
    getSimulatedReferenceDateIso(),
  ]);

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Khám phá / So sánh sản phẩm"
        title="So sánh sản phẩm"
        description="Đối chiếu 2–3 sản phẩm theo cột: độ hợp da, cảnh báo xung đột hoạt chất, dung tích thực tế, hạn mở nắp và chứng từ 3 mức an toàn."
        actions={
          <Link href="/" className="rs-btn-outline">
            <ArrowLeft className="size-4" aria-hidden="true" />
            Quay lại Khám phá
          </Link>
        }
      />

      <CompareTableView
        allProducts={products}
        digitalSkinId={cabinet.skinId}
        blacklist={cabinet.blacklist}
        cabinetItems={cabinet.items}
        referenceDate={referenceDate}
      />
    </div>
  );
}
