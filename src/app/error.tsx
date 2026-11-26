'use client';

import { TriangleAlert } from 'lucide-react';

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="rs-card-pad mx-auto flex max-w-lg flex-col items-center gap-4 py-16 text-center">
      <span className="flex size-14 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 ring-1 ring-rose-100">
        <TriangleAlert className="size-7" aria-hidden="true" />
      </span>
      <h1 className="text-xl font-extrabold text-slate-900">Đã xảy ra lỗi</h1>
      <p className="text-sm text-slate-500">Rất tiếc, trang không tải được. Vui lòng thử lại.</p>
      <button type="button" onClick={reset} className="rs-btn-primary">
        Thử lại
      </button>
    </div>
  );
}
