export default function SellLoading() {
  return (
    <div className="min-h-[60vh] space-y-5 bg-[#FAF9F6]/60">
      <div className="space-y-2">
        <div className="h-3 w-20 animate-pulse rounded-full bg-slate-200/80" />
        <div className="h-7 w-52 animate-pulse rounded-xl bg-slate-200/80" />
      </div>
      <div className="space-y-4 rounded-2xl border border-slate-200/70 bg-white p-6">
        <div className="h-5 w-44 animate-pulse rounded bg-slate-200/80" />
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="h-11 animate-pulse rounded-xl bg-slate-100" />
          <div className="h-11 animate-pulse rounded-xl bg-slate-100" />
          <div className="h-11 animate-pulse rounded-xl bg-slate-100" />
          <div className="h-11 animate-pulse rounded-xl bg-slate-100" />
        </div>
      </div>
    </div>
  );
}
