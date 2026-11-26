import { Info } from 'lucide-react';
import { getViewer } from '@/lib/data/viewer';

/** Dải thông báo khi chưa kết nối Supabase: giao diện vẫn chạy với dữ liệu mẫu chỉ-đọc. */
export async function OfflineBanner() {
  const viewer = await getViewer();
  if (viewer.mode === 'live') return null;

  return (
    <div className="border-b border-amber-200/80 bg-amber-50">
      <div className="mx-auto flex max-w-[1400px] items-start gap-2.5 px-4 py-2 text-xs leading-relaxed text-amber-900 lg:px-6">
        <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
        <p>
          <span className="font-semibold">Chế độ xem trước ngoại tuyến.</span> {viewer.offlineReason} Để lưu dữ liệu thật: sao chép{' '}
          <code className="rounded bg-amber-100 px-1 py-0.5 font-mono">.env.example</code> thành{' '}
          <code className="rounded bg-amber-100 px-1 py-0.5 font-mono">.env.local</code>, điền khóa Supabase rồi chạy 3 migration + seed.
        </p>
      </div>
    </div>
  );
}
