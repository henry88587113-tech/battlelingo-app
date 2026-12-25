import { Globe2, ShieldCheck, Users } from "lucide-react";
import { AGE_LABELS } from "@/lib/tournament";

export default function RosterPanel({ roster }) {
  if (!roster) return null;
  return (
    <section className="panel p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="eyebrow">Public Roster</p>
          <h2 className="mt-1 text-sm font-semibold text-white">공개 명단</h2>
        </div>
        <p className="text-[10px] text-slate-500">개인정보는 연령대·공개 동의 항목만 노출됩니다</p>
      </div>

      <div className="mt-3 grid grid-cols-3 gap-2">
        <Stat icon={Users} label="신청자" value={roster.applied} tone="text-cyan-300" />
        <Stat icon={ShieldCheck} label="공식 승인" value={roster.approved} tone="text-emerald-300" />
        <Stat icon={Globe2} label="참가국" value={roster.countries} tone="text-amber-300" />
      </div>

      {roster.list.length === 0 ? (
        <p className="mt-3 rounded-xl border border-white/10 bg-white/[0.02] px-3 py-4 text-center text-[11px] text-slate-500">
          아직 승인된 참가자가 없습니다.
        </p>
      ) : (
        <div className="mt-2 text-[10px] text-slate-500">
          총 {roster.list.length}명 · 명단 상자를 스크롤해서 전체를 볼 수 있어요
        </div>
        {/* 2026-12-25: 300명 오픈 예선 대회에서 명단 300장이 페이지를 수천 px 늘려
            예선 대기실·순위표가 한참 아래로 밀리던 문제 — 목록은 상자 안에서 스크롤한다. */}
        <div className="mt-3 grid max-h-[300px] gap-1.5 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
          {roster.list.map((entry) => (
            <div
              key={entry.id}
              className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5"
            >
              <span className="flex min-w-0 items-center gap-1.5">
                <span className="font-display text-[9px] tabular-nums text-slate-500">
                  {entry.rank ? `#${entry.rank}` : "•"}
                </span>
                <span className="truncate text-[11px] text-slate-200">{entry.nickname}</span>
              </span>
              <span className="shrink-0 text-[10px] text-slate-500">
                {entry.country} · {AGE_LABELS[entry.age_band] || "-"}
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function Stat({ icon: Icon, label, value, tone }) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2">
      <p className="flex items-center gap-1 text-[9px] uppercase tracking-[0.14em] text-slate-500">
        <Icon className="h-3 w-3" /> {label}
      </p>
      <p className={`mt-0.5 font-display text-lg font-bold tabular-nums ${tone}`}>{value}</p>
    </div>
  );
}