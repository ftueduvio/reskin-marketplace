import type { Metadata } from 'next';
import { PageHeader } from '@/components/shared/PageHeader';
import { CosmeticCabinetView } from '@/components/skin-tech/CosmeticCabinetView';
import { getCabinetData } from '@/lib/data/cabinet';
import { getSimulatedReferenceDateIso } from '@/lib/simulation-state';

export const metadata: Metadata = { title: 'Tủ đồ sản phẩm của bạn' };

export default async function CabinetPage() {
  const [cabinet, referenceDate] = await Promise.all([
    getCabinetData(),
    getSimulatedReferenceDateIso(),
  ]);

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Tủ đồ sản phẩm của bạn"
        title="Tủ đồ sản phẩm của bạn"
        description="Theo dõi hạn mở nắp, phản ứng của da và danh sách thành phần cần tránh để ReSkin chấm điểm độ hợp da chính xác."
      />
      <CosmeticCabinetView
        items={cabinet.items}
        blacklist={cabinet.blacklist}
        skinId={cabinet.skinId}
        userName={cabinet.userName}
        referenceDate={referenceDate}
        mode={cabinet.mode}
      />
    </div>
  );
}
