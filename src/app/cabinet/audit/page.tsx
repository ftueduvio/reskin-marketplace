import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { PageHeader } from '@/components/shared/PageHeader';
import { BatchAuditWorkbench, type ExistingAuditItem } from '@/components/skin-tech/BatchAuditWorkbench';
import { getCabinetData } from '@/lib/data/cabinet';

export const metadata: Metadata = { title: 'Rà soát sản phẩm đang dùng' };

export default async function BatchAuditPage() {
  const cabinet = await getCabinetData();
  const existingItems: ExistingAuditItem[] = cabinet.items.map((item) => ({
    product_name: item.product_name,
    brand: item.brand,
    inci_ingredients: item.inci_ingredients,
    reaction_status: item.reaction_status,
  }));

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Rà soát tủ đồ"
        title="Rà soát sản phẩm đang dùng"
        description="Quét vỏ hộp hoặc mã vạch, gắn nhãn Hợp da hay Kích ứng để hệ thống đối chiếu và tìm ra thành phần gây kích ứng cần tránh."
        actions={
          <Link href="/cabinet" className="rs-btn-outline">
            <ArrowLeft className="size-4" aria-hidden="true" />
            Về Tủ đồ sản phẩm của bạn
          </Link>
        }
      />
      <BatchAuditWorkbench existingItems={existingItems} mode={cabinet.mode} />
    </div>
  );
}
