import { Flag, Timer, Trophy } from "lucide-react";
import ProfileAvatar from "@/components/profile/ProfileAvatar";
import { CountryFlag } from "@/components/profile/CountryFlag";

export default function BroadcastResult({ model, onShowCeremony }) {
  const { red, blue } = model;
  const en = model.language === "en";
  const draw = model.winnerSide === "draw";
  // 0:0 인데 승자가 없는 종료(집계 누락·무득점) — "무승부" 대신 별도 표시.
  const noWinner = !draw && !model.winnerSide;
  const winnerTone =
    model.winnerSide === "red"
      ? "border-rose-400/45 bg-rose-500/12 text-rose-100"
      : model.winnerSide === "blue"
        ? "border-sky-400/45 bg-sky-500/12 text-sky-100"
        : "border-white/20 bg-white/[0.06] text-slate-200";

  return (
    <div className="bt-gold relative flex min-h-0 flex-1 flex-col overflow-hidden p-5">
      <div className="pointer-events-none absolute inset-0 bt-stage" />
      <div className="flex shrink-0 items-center justify-between">
        <div className="flex items-center gap-3">          <span className="inline-flex items-center gap-2 rounded-full border border-amber-300/45 bg-amber-400/12 px-4 py-1.5 font-display text-[17px] font-bold tracking-[0.12em] text-amber-200">
            <Flag className="h-4 w-4" /> {en ? "FINISHED" : "경기 종료 · FINISHED"}
          </span>
          <span className="font-display text-[15px] text-slate-400">
            {model.mode.replace("v", ":")} · {model.stage}
          </span>
        </div>
        <div className="flex items-center gap-3">
          {onShowCeremony && (
            <button
              type="button"
              onClick={onShowCeremony}
              className="rounded-lg border border-amber-300/50 bg-amber-400/12 px-3 py-1.5 font-display text-[13px] font-semibold text-amber-200 transition hover:bg-amber-400/25"
            >
              🏆 {en ? "Replay the victory ceremony" : "우승 세리머니 다시 보기"}
            </button>
          )}
          <span className="font-display text-[15px] tracking-[0.18em] text-slate-400">{en ? "FINAL SCORE" : "최종 스코어"}</span>
        </div>
      </div>

      <div className="mt-3 flex min-h-0 flex-1 items-center justify-center gap-8">
        <div className="flex w-[360px] flex-col items-end">
          <span className="rounded-md border border-rose-400/50 px-2 py-0.5 font-display text-[11px] font-bold tracking-[0.24em] text-rose-300">
            RED
          </span>
          <span className="mt-1 w-full truncate text-right text-[26px] font-bold leading-tight text-white">
            {red.label}
          </span>
          <div className="mt-2 flex flex-wrap items-center justify-end gap-1.5">
            {(red.players || [])
              .filter((player) => player && !player.empty && (player.name || player.email))
              .slice(0, 3)
              .map((player, index) => (
                <span
                  key={`red-chip-${index}`}
                  className="flex items-center gap-1 rounded-md border border-white/15 bg-white/[0.05] px-1.5 py-0.5 text-[12px] text-slate-200"
                >
                  <ProfileAvatar name={player.name} photo={player.photo} color="rose" className="h-4 w-4" textClassName="text-[8px]" />
                  <CountryFlag code={player.country} className="h-3 w-4" />
                  <span className="max-w-[110px] truncate">{player.name || "—"}</span>
                </span>
              ))}
          </div>
        </div>

        <div className="flex items-baseline gap-5">
          <span className="font-display text-[100px] font-bold leading-none tabular-nums text-rose-200">
            {red.score.toLocaleString("en-US")}
          </span>
          <span className="font-display text-[52px] font-bold leading-none text-slate-600">:</span>
          <span className="font-display text-[100px] font-bold leading-none tabular-nums text-sky-200">
            {blue.score.toLocaleString("en-US")}
          </span>
        </div>

        <div className="flex w-[360px] flex-col items-start">
          <span className="rounded-md border border-sky-400/50 px-2 py-0.5 font-display text-[11px] font-bold tracking-[0.24em] text-sky-300">
            BLUE
          </span>
          <span className="mt-1 w-full truncate text-[26px] font-bold leading-tight text-white">{blue.label}</span>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {(blue.players || [])
              .filter((player) => player && !player.empty && (player.name || player.email))
              .slice(0, 3)
              .map((player, index) => (
                <span
                  key={`blue-chip-${index}`}
                  className="flex items-center gap-1 rounded-md border border-white/15 bg-white/[0.05] px-1.5 py-0.5 text-[12px] text-slate-200"
                >
                  <ProfileAvatar name={player.name} photo={player.photo} color="sky" className="h-4 w-4" textClassName="text-[8px]" />
                  <CountryFlag code={player.country} className="h-3 w-4" />
                  <span className="max-w-[110px] truncate">{player.name || "—"}</span>
                </span>
              ))}
          </div>
        </div>
      </div>

      <div className="mt-3 flex shrink-0 flex-col items-center justify-center gap-2">
        <span
          className={`inline-flex items-center gap-3 rounded-2xl border px-8 py-3 font-display text-[30px] font-bold ${winnerTone}`}
        >
          <Trophy className="h-7 w-7" />
          {draw
            ? en ? "Draw" : "무승부"
            : noWinner
              ? en ? "No score" : "무득점 종료"
              : model.isFinal
                ? `${en ? "🏆 CHAMPION" : "🏆 최종 우승"} · ${model.winnerLabel}`
                : `${en ? "Winner" : "승자"} · ${model.winnerLabel}`}
        </span>
        {model.winnerReason !== "manual" && (
          <span className="inline-flex items-center gap-2 rounded-xl border border-amber-200/35 bg-amber-200/10 px-4 py-1.5 font-display text-[15px] text-amber-100">
            <Timer className="h-4 w-4" />
            {en
              ? model.winnerReason === "forfeit"
                ? model.decision.detail || "Win by forfeit"
                : model.winnerReason === "time"
                  ? `${model.redMs && model.blueMs ? `${(model.redMs / 1000).toFixed(1)}s vs ${(model.blueMs / 1000).toFixed(1)}s · ` : ""}Faster finish on a tie`
                  : model.winnerReason === "score"
                    ? "Higher score · faster team wins a tie"
                    : model.winnerReason === "lottery"
                      ? "Public draw (tied on score and time)"
                      : "Tied on score and time"
              : model.winnerReason === "time"
                ? `${model.decision.detail} · 동점 시간 우위`
                : model.winnerReason === "score"
                  ? "점수 우위 승 · 동점 시 소요 시간이 짧은 팀 승"
                  : model.winnerReason === "none"
                    ? (model.decision?.detail || "무득점 종료")
                    : "점수·소요 시간 동일 · 무승부"}
          </span>
        )}
        {model.winnerReason === "manual" && (
          <span className="rounded-xl border border-white/15 bg-white/[0.06] px-4 py-1.5 font-display text-[13px] text-slate-300">
            {en ? `Admin decision · ${model.decision.detail}` : `관리자 확정 · 참고 판정 ${model.decision.detail}`}
          </span>
        )}
      </div>
    </div>
  );
}