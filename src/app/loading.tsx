export default function HomeLoading() {
  return (
    <div className="min-h-[60vh] space-y-5 bg-[#FAF9F6]/60">
      <div className="space-y-2">
        <div className="h-3 w-20 animate-pulse rounded-full bg-slate-200/80" />
        <div className="h-7 w-64 animate-pulse rounded-xl bg-slate-200/80" />
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[268px_minmax(0,1fr)_280px]">
        <div className="hidden space-y-3 rounded-2xl border border-slate-200/70 bg-white p-5 lg:block">
          <div className="h-4 w-32 animate-pulse rounded bg-slate-200/80" />
          <div className="h-24 animate-pulse rounded-xl bg-slate-100" />
          <div className="h-24 animate-pulse rounded-xl bg-slate-100" />
        </div>

        <div className="space-y-3.5">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="flex flex-col gap-4 rounded-2xl border border-slate-200/70 bg-white p-4 sm:flex-row sm:p-5"
            >
              <div className="h-36 w-full shrink-0 animate-pulse rounded-xl bg-slate-100 sm:size-32" />
              <div className="flex-1 space-y-2.5">
                <div className="h-3 w-28 animate-pulse rounded bg-slate-100" />
                <div className="h-5 w-3/4 animate-pulse rounded bg-slate-200/70" />
                <div className="flex gap-2">
                  <div className="h-6 w-24 animate-pulse rounded-full bg-slate-100" />
                  <div className="h-6 w-20 animate-pulse rounded-full bg-slate-100" />
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="hidden rounded-2xl border border-slate-200/70 bg-white p-5 lg:block">
          <div className="h-4 w-28 animate-pulse rounded bg-slate-200/80" />
          <div className="mt-3 h-20 animate-pulse rounded-xl bg-slate-100" />
        </div>
      </div>
    </div>
  );
}
