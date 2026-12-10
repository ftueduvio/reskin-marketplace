export default function ProductDetailLoading() {
  return (
    <div className="min-h-[60vh] space-y-5 bg-[#FAF9F6]/60">
      <div className="h-8 w-36 animate-pulse rounded-xl bg-slate-200/80" />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
        <div className="space-y-4 rounded-2xl border border-slate-200/70 bg-white p-5">
          <div className="aspect-[4/3] w-full animate-pulse rounded-2xl bg-slate-100" />
          <div className="grid grid-cols-4 gap-2">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-12 animate-pulse rounded-xl bg-slate-100" />
            ))}
          </div>
        </div>
        <div className="space-y-4 rounded-2xl border border-slate-200/70 bg-white p-5">
          <div className="h-6 w-3/4 animate-pulse rounded-lg bg-slate-200/80" />
          <div className="h-9 w-40 animate-pulse rounded-lg bg-slate-200/80" />
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-16 animate-pulse rounded-xl bg-slate-100" />
            ))}
          </div>
          <div className="h-20 animate-pulse rounded-2xl bg-slate-100" />
          <div className="h-20 animate-pulse rounded-2xl bg-slate-100" />
        </div>
      </div>
    </div>
  );
}
