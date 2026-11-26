import Link from 'next/link';
import { Compass } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="rs-card-pad mx-auto flex max-w-lg flex-col items-center gap-4 py-16 text-center">
      <span className="flex size-14 items-center justify-center rounded-2xl bg-forest-50 text-forest-800 ring-1 ring-forest-100">
        <Compass className="size-7" aria-hidden="true" />
      </span>
      <h1 className="text-xl font-extrabold text-slate-900">Không tìm thấy trang</h1>
      <p className="text-sm text-slate-500">Đường dẫn bạn truy cập không tồn tại hoặc đã được di chuyển.</p>
      <Link href="/" className="rs-btn-primary">
        Về trang Khám phá
      </Link>
    </div>
  );
}
