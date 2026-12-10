import type { Metadata } from 'next';
import { PageHeader } from '@/components/shared/PageHeader';
import { SellProductForm } from '@/components/marketplace/SellProductForm';
import { getSimulatedReferenceDateIso } from '@/lib/simulation-state';

export const metadata: Metadata = { title: 'Đăng bán mỹ phẩm' };

export default async function SellPage() {
  const referenceDate = await getSimulatedReferenceDateIso();

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Đăng bán"
        title="Đăng bán mỹ phẩm"
        description="Điền thông tin sản phẩm và tải ảnh xác thực để đăng bán an toàn trên ReSkin."
      />
      <SellProductForm referenceDate={referenceDate} />
    </div>
  );
}
