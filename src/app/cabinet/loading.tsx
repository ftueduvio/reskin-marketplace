export default function CabinetLoading() {
  return (
    <div className="min-h-[60vh] space-y-5 bg-[#FAF9F6]/60">
      <div className="space-y-2">
        <div className="h-3 w-36 animate-pulse rounded-full bg-slate-200/80" />
        <div className="h-7 w-60 animate-pulse rounded-xl bg-slate-200/80" />
      </div>
      <div className="h-44 animate-pulse rounded-2xl border border-slate-200/70 bg-white" />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {[1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-48 animate-pulse rounded-2xl border border-slate-200/70 bg-white"
          />
        ))}
      </div>
    </div>
  );
}
