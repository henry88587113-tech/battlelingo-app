import { Link } from "@tanstack/react-router";
import { ArrowUpRight, Clock } from "lucide-react";
import { ACCENTS, GAMES } from "@/lib/games";

export default function GameShowcase() {
  return (
    <section>
      <div className="mb-4 flex items-end justify-between">
        <div>
          <p className="eyebrow">Game Modes</p>
          <h2 className="mt-1.5 text-xl font-semibold text-white">8개 종목 아레나</h2>
        </div>
        <Link
          to="/games"
          className="inline-flex items-center gap-1 text-xs font-medium text-cyan-300 transition hover:text-cyan-200"
        >
          전체 보기 <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {GAMES.map((game) => {
          const Icon = game.icon;
          const accent = ACCENTS[game.accent];
          return (
            <Link
              key={game.id}
              to="/games/$gameId"
              params={{ gameId: game.id }}
              className={`group relative overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03] p-5 transition-all duration-300 hover:-translate-y-0.5 hover:bg-white/[0.06] ${accent.border}`}
            >
              <div className={`absolute -right-12 -top-12 h-28 w-28 rounded-full bg-gradient-to-br ${accent.glow} to-transparent blur-2xl`} />
              <div className="relative flex items-start justify-between">
                <div className={`grid h-11 w-11 place-items-center rounded-xl border border-white/10 bg-black/25 ${accent.text}`}>
                  <Icon className="h-5 w-5" />
                </div>
                <span className={`rounded-full border px-2 py-0.5 font-display text-[9px] uppercase tracking-[0.16em] ${accent.chip}`}>
                  {game.tagline}
                </span>
              </div>
              <h3 className="relative mt-4 text-base font-semibold text-white">{game.ko}</h3>
              <p className="word-keep relative font-display text-[10px] uppercase tracking-[0.18em] text-slate-500">{game.en}</p>
              <p className="relative mt-2.5 text-xs leading-relaxed text-slate-400">{game.desc}</p>
              <div className="relative mt-4 flex items-center justify-between border-t border-white/10 pt-3">
                <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-500">
                  <Clock className="h-3.5 w-3.5" />
                  {`${game.duration}초 라운드`}
                </span>
                <span className={`font-display text-[10px] uppercase tracking-[0.18em] ${accent.text} opacity-0 transition group-hover:opacity-100`}>
                  Play →
                </span>
              </div>
            </Link>
          );
        })}

        <div className="relative flex flex-col justify-between overflow-hidden rounded-2xl border border-dashed border-white/15 bg-gradient-to-br from-violet-600/10 to-cyan-500/5 p-5">
          <div>
            <p className="eyebrow text-[9px]">Relay Format</p>
            <h3 className="mt-3 text-base font-semibold text-white">5판 릴레이</h3>
            <p className="mt-2 text-xs leading-relaxed text-slate-400">
              여덟 종목 중 다섯 개를 골라 순서대로 이어 붙여 팀 총점을 겨루는 정규 리그 방식.
            </p>
          </div>
          <div className="mt-4 flex flex-wrap gap-1.5">
            {["타자", "문장배열", "빈칸", "동사활용", "듣기"].map((label, i) => (
              <span
                key={label}
                className="rounded-md border border-white/10 bg-black/30 px-2 py-1 font-display text-[9px] tracking-[0.1em] text-slate-300"
              >
                {i + 1}. {label}
              </span>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}