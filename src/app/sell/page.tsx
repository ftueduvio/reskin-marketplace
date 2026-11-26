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
        eyebrow="Đăng bán · Tiêu chuẩn 3 điểm"
        title="Đăng bán mỹ phẩm dưới 30 giây"
        description="AI Auto-fill tự điền tên, hãng, PAO & INCI từ ảnh vỏ hộp; hệ thống tự động kiểm duyệt hạn mở nắp, tiêu chuẩn vệ sinh và báo nhu cầu người đang săn."
      />
      <SellProductForm referenceDate={referenceDate} />
    </div>
  );
}
