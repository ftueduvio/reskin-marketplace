export default function OrdersLoading() {
  return (
    <div className="min-h-[60vh] space-y-5 bg-[#FAF9F6]/60">
      <div className="space-y-2">
        <div className="h-3 w-28 animate-pulse rounded-full bg-slate-200/80" />
        <div className="h-7 w-72 animate-pulse rounded-xl bg-slate-200/80" />
      </div>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.15fr)_380px]">
        <div className="space-y-4">
          <div className="h-28 animate-pulse rounded-2xl border border-slate-200/70 bg-white" />
          <div className="h-64 animate-pulse rounded-2xl border border-slate-200/70 bg-white" />
        </div>
        <div className="h-96 animate-pulse rounded-2xl border border-slate-200/70 bg-white" />
      </div>
    </div>
  );
}
