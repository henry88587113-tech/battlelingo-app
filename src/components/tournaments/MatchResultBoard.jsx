import { useEffect, useRef } from "react";
import { Crown, RotateCw, Trophy, Volume2, VolumeX, X } from "lucide-react";
import { playFanfare, unlockAudio } from "@/lib/fanfare";
import { fireWinConfetti } from "@/lib/confetti";

// ── WIN / LOSE 점수 비교판 + 팡파레 ────────────────────────────────────
// 경기(또는 라운드)가 끝나면 누가 이기고 누가 졌는지 한 화면에서 보여 준다.
//   왼쪽 = A(홍팀·첫 번째 선수) / 오른쪽 = B(청팀·두 번째 선수)
//   5게임 점수를 나란히 놓고, 총점이 높은 쪽에 WIN, 낮은 쪽에 LOSE 배지를 단다.
//   팡파레는 Web Audio로 직접 합성하며(외부 음원 없음), 음소거 토글로 언제든 끌 수 있다.
export default function MatchResultBoard({
  title = "경기 결과",
  subtitle = "",
  aName = "",
  bName = "",
  aCountry = "",
  bCountry = "",
  rounds = [],
  totalA = 0,
  totalB = 0,
  winnerSide = "a",
  champion = false,
  soundOn = true,
  onToggleSound,
  onReplay,
  onClose,
  children,
}) {
  const playedRef = useRef(false);
  const aWin = winnerSide === "a";

  useEffect(() => {
    if (!soundOn || playedRef.current) return;
    playedRef.current = true;
    unlockAudio();
    playFanfare();
    // 대회 결승(시상)이면 폭죽까지, 일반 경기 결과판은 팡파레 소리만.
    if (champion) fireWinConfetti({ intensity: 1.2 });
  }, [soundOn, champion]);

  const replay = () => {
    unlockAudio();
    playFanfare();
    fireWinConfetti({ intensity: champion ? 1.2 : 0.9 });
    onReplay?.();
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-[#040814]/92 p-3 backdrop-blur-sm">
      <div className="relative w-full max-w-[720px] overflow-hidden rounded-2xl border border-amber-300/30 bg-[#070e20] shadow-[0_30px_120px_-30px_rgba(246,222,148,0.35)]">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-[radial-gradient(ellipse_at_50%_0%,rgba(246,222,148,0.22),transparent_70%)]" />

        <header className="relative flex items-center gap-2 border-b border-white/10 px-4 py-2.5">
          <Trophy className="h-4 w-4 text-amber-300" />
          <div className="min-w-0">
            <p className="font-display text-[9px] uppercase tracking-[0.22em] text-amber-200/80">{champion ? "TOURNAMENT RESULT" : "MATCH RESULT"}</p>
            <h2 className="truncate text-[14px] font-bold text-white">{title}</h2>
          </div>
          <span className="ml-auto flex items-center gap-1">
            {onToggleSound && (
              <button
                type="button"
                onClick={onToggleSound}
                className="rounded-lg border border-white/12 bg-white/[0.04] p-1.5 text-slate-300 transition hover:text-white"
                title={soundOn ? "팡파레 음소거" : "팡파레 소리 켜기"}
              >
                {soundOn ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
              </button>
            )}
            <button type="button" onClick={replay} className="inline-flex items-center gap-1 rounded-lg border border-amber-300/40 bg-amber-300/10 px-2 py-1.5 font-display text-[10px] text-amber-100">
              <RotateCw className="h-3 w-3" /> 팡파레 다시
            </button>
            {onClose && (
              <button type="button" onClick={onClose} className="rounded-lg border border-white/12 bg-white/[0.04] p-1.5 text-slate-400 hover:text-white" title="닫기">
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </span>
        </header>

        <div className="relative grid grid-cols-[1fr_auto_1fr] items-stretch gap-0 px-3 py-3">
          <SidePanel name={aName} country={aCountry} total={totalA} win={aWin} label="A" />
          <div className="flex flex-col items-center justify-center px-2">
            <span className="font-display text-[9px] uppercase tracking-[0.2em] text-slate-500">VS</span>
            {subtitle && <span className="mt-1 max-w-[100px] text-center text-[8.5px] leading-tight text-slate-500">{subtitle}</span>}
          </div>
          <SidePanel name={bName} country={bCountry} total={totalB} win={!aWin} label="B" />
        </div>

        <div className="px-3 pb-2">
          <div className="overflow-hidden rounded-xl border border-white/10">
            <div className="grid grid-cols-[44px_1fr_46px_1fr_40px] items-center gap-1 bg-white/[0.04] px-2 py-1 font-display text-[8px] uppercase tracking-[0.14em] text-slate-500">
              <span>게임</span>
              <span className="text-right">A</span>
              <span className="text-center">점수 비교</span>
              <span>B</span>
              <span className="text-center">승</span>
            </div>
            {rounds.length === 0 && (
              <p className="px-3 py-4 text-center text-[11px] text-slate-500">게임별 점수가 없습니다.</p>
            )}
            {rounds.map((round, index) => {
              const aAhead = Number(round.a) > Number(round.b);
              const bAhead = Number(round.b) > Number(round.a);
              const span = Math.max(1, Number(round.a) + Number(round.b));
              return (
                <div key={index} className="grid grid-cols-[44px_1fr_46px_1fr_40px] items-center gap-1 border-t border-white/5 px-2 py-1">
                  <span className="font-display text-[9px] text-slate-500">G{index + 1}</span>
                  <span className={`text-right font-display text-[12px] tabular-nums ${aAhead ? "text-amber-200" : "text-slate-400"}`}>{Number(round.a) || 0}</span>
                  <span className="flex flex-col gap-0.5">
                    <span className="flex h-1.5 overflow-hidden rounded-full bg-white/5">
                      <span className="bg-cyan-400/70" style={{ width: `${(Number(round.a) / span) * 100}%` }} />
                      <span className="bg-rose-400/70" style={{ width: `${(Number(round.b) / span) * 100}%` }} />
                    </span>
                  </span>
                  <span className={`font-display text-[12px] tabular-nums ${bAhead ? "text-amber-200" : "text-slate-400"}`}>{Number(round.b) || 0}</span>
                  <span className={`text-center font-display text-[8px] font-bold ${aAhead ? "text-cyan-300" : bAhead ? "text-rose-300" : "text-slate-500"}`}>
                    {aAhead ? "A" : bAhead ? "B" : "—"}
                  </span>
                </div>
              );
            })}
            <div className="grid grid-cols-[44px_1fr_46px_1fr_40px] items-center gap-1 border-t-2 border-white/15 bg-white/[0.05] px-2 py-1.5">
              <span className="font-display text-[9px] font-bold text-slate-300">합계</span>
              <span className={`text-right font-display text-[15px] font-black tabular-nums ${aWin ? "text-amber-200" : "text-slate-400"}`}>{Number(totalA) || 0}</span>
              <span className="text-center font-display text-[8px] text-slate-500">TOTAL</span>
              <span className={`font-display text-[15px] font-black tabular-nums ${!aWin ? "text-amber-200" : "text-slate-400"}`}>{Number(totalB) || 0}</span>
              <span className={`text-center font-display text-[9px] font-black ${aWin ? "text-cyan-300" : "text-rose-300"}`}>{aWin ? "A" : "B"}</span>
            </div>
          </div>
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 px-4 py-2 text-[10px] text-slate-500">
          <span>{champion ? "🏆 우승 확정 · 팡파레가 울립니다" : "5게임 합산 · 동점이면 완료 시간이 빠른 쪽 승"}</span>
          {children}
        </footer>
      </div>
    </div>
  );
}

function SidePanel({ name, country, total, win, label }) {
  return (
    <div
      className={`relative overflow-hidden rounded-xl border px-3 py-2.5 ${
        win ? "border-amber-300/50 bg-gradient-to-b from-amber-300/20 to-transparent" : "border-white/10 bg-white/[0.03]"
      }`}
    >
      <div className="flex items-center gap-1.5">
        <span className={`grid h-4 w-4 place-items-center rounded-full font-display text-[8px] font-bold ${win ? "bg-amber-300 text-[#1a1204]" : "bg-white/10 text-slate-400"}`}>
          {label}
        </span>
        {country && <span className="font-display text-[9px] text-slate-500">{country}</span>}
        {win && <Crown className="ml-auto h-3.5 w-3.5 text-amber-300" />}
      </div>
      <p className={`mt-1 truncate text-[15px] font-black ${win ? "text-white" : "text-slate-300"}`} title={name}>
        {name || "TBD"}
      </p>
      <div className="mt-1 flex items-end gap-2">
        <span className={`font-display text-[30px] leading-none tabular-nums ${win ? "text-amber-200" : "text-slate-400"}`}>{Number(total) || 0}</span>
        <span
          className={`mb-1 rounded px-1.5 py-0.5 font-display text-[10px] font-black tracking-[0.12em] ${
            win ? "bg-emerald-400/25 text-emerald-100" : "bg-rose-500/20 text-rose-200"
          }`}
        >
          {win ? "WIN" : "LOSE"}
        </span>
      </div>
    </div>
  );
}
