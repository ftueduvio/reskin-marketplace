import type { Metadata } from 'next';
import { PageHeader } from '@/components/shared/PageHeader';
import { CosmeticCabinetView } from '@/components/skin-tech/CosmeticCabinetView';
import { getCabinetData } from '@/lib/data/cabinet';
import { getSimulatedReferenceDateIso } from '@/lib/simulation-state';

export const metadata: Metadata = { title: 'Tủ đồ da' };

export default async function CabinetPage() {
  const [cabinet, referenceDate] = await Promise.all([
    getCabinetData(),
    getSimulatedReferenceDateIso(),
  ]);

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Tủ đồ da · My Cosmetic Cabinet"
        title="Tủ đồ mỹ phẩm cá nhân"
        description="Theo dõi hạn mở nắp (PAO), phản ứng của da và danh sách chất cần tránh để ReSkin chấm điểm hợp da chính xác."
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
