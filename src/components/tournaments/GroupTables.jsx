export default function GroupTables({ groups = [] }) {
  if (!groups.length) return null;
  return (
    <section className="panel p-4">
      <div className="flex items-center justify-between">
        <div>
          <p className="eyebrow">Group Stage</p>
          <h2 className="mt-1 text-sm font-semibold text-white">조별 순위표</h2>
        </div>
        <p className="text-[10px] text-slate-500">각 조 1·2위가 16강 진출</p>
      </div>

      <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {groups.map((group) => (
          <div key={group.letter} className="rounded-xl border border-white/10 bg-white/[0.03]">
            <p className="border-b border-white/10 px-2.5 py-1.5 font-display text-[10px] uppercase tracking-[0.18em] text-cyan-200">
              GROUP {group.letter}
            </p>
            <div className="divide-y divide-white/5">
              {group.rows.map((row, index) => (
                <div key={row.id} className="flex items-center justify-between gap-2 px-2.5 py-1.5">
                  <span className="flex min-w-0 items-center gap-1.5">
                    <span
                      className={`grid h-4 w-4 shrink-0 place-items-center rounded-full font-display text-[8px] font-bold ${
                        index < 2 ? "bg-emerald-400/20 text-emerald-200" : "bg-white/5 text-slate-500"
                      }`}
                    >
                      {index + 1}
                    </span>
                    <span className="truncate text-[11px] text-slate-200">{row.nickname}</span>
                  </span>
                  <span className="shrink-0 font-display text-[10px] tabular-nums text-slate-400">
                    {(row.group_score || 0).toLocaleString("en-US")}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}