import { Link } from "@tanstack/react-router";
import { Swords, Gauge, Trophy } from "lucide-react";

const STEPS = [
  {
    icon: Swords,
    step: "01",
    ko: "룸 개설 & 코드 입장",
    en: "Create / Join",
    desc: "1v1 · 2v2 · 3v3 중 인원을 고르고 방 코드를 공유하세요. 6자리 코드만 있으면 바로 입장.",
  },
  {
    icon: Gauge,
    step: "02",
    ko: "실시간 점수 합산",
    en: "Live Scoring",
    desc: "라운드마다 기록된 점수·정확도·콤보가 팀 총점으로 즉시 누적됩니다.",
  },
  {
    icon: Trophy,
    step: "03",
    ko: "자동 브래킷 진출",
    en: "Auto Advance",
    desc: "경기가 끝나면 승자가 다음 매치 슬롯으로 자동 진출하고, 양 팀이 준비되면 다음 방이 열립니다.",
  },
];

export default function ArenaPulse() {
  return (
    <section className="grid gap-3 lg:grid-cols-3">
      {STEPS.map((s) => {
        const Icon = s.icon;
        return (
          <div key={s.step} className="panel relative overflow-hidden p-5">
            <span className="absolute right-4 top-3 font-display text-4xl font-bold text-white/[0.05]">{s.step}</span>
            <div className="grid h-9 w-9 place-items-center rounded-lg border border-cyan-400/25 bg-cyan-400/10 text-cyan-300">
              <Icon className="h-4 w-4" />
            </div>
            <h3 className="mt-3.5 text-sm font-semibold text-white">{s.ko}</h3>
            <p className="font-display text-[9px] uppercase tracking-[0.2em] text-slate-500">{s.en}</p>
            <p className="mt-2 text-[11.5px] leading-relaxed text-slate-400">{s.desc}</p>
          </div>
        );
      })}

      <div className="lg:col-span-3">
        <div className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-amber-400/20 bg-gradient-to-r from-amber-400/[0.08] via-transparent to-violet-500/[0.08] px-5 py-4 sm:flex-row sm:items-center">
          <div>
            <p className="font-display text-[10px] uppercase tracking-[0.24em] text-amber-300">Host Console</p>
            <p className="mt-1 text-sm text-slate-200">호스트라면 8팀 데모 브래킷을 열어 자동 진행을 바로 확인해 보세요.</p>
          </div>
          <Link
            to="/tournaments"
            className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-amber-400/40 bg-amber-400/10 px-4 py-2 font-display text-xs font-semibold tracking-[0.12em] text-amber-200 transition hover:bg-amber-400/20"
          >
            브래킷 열기
          </Link>
        </div>
      </div>
    </section>
  );
}