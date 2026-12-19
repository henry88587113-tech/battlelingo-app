import { Fragment } from "react";
import { Check, ChevronRight, Eye, GripVertical, Headphones, Keyboard, MousePointerClick, Send } from "lucide-react";

const STEP_ICONS = {
  듣기: Headphones,
  보기: Eye,
  선택: MousePointerClick,
  입력: Keyboard,
  배열: GripVertical,
  제출: Send,
  Listen: Headphones,
  Read: Eye,
  Choose: MousePointerClick,
  Type: Keyboard,
  Arrange: GripVertical,
  Submit: Send,
};

export default function BroadcastGamePanel({ model }) {
  const Icon = model.game.icon;
  const en = model.language === "en";
  const progress = Math.round((model.round / model.total) * 100);
  const totalPlayers = model.red.players.length + model.blue.players.length;
  const submitPct = totalPlayers ? Math.round((model.submittedCount / totalPlayers) * 100) : 0;
  const gameName = en ? model.gameName || model.game.enTitle || model.game.en || model.game.ko : model.game.ko;
  const gameTagline = en ? model.gameTagline || model.game.enTagline || "" : model.game.tagline;
  const gameDesc = en ? model.gameDesc || model.gameTagline || "" : model.game.desc;

  return (
    <div className="flex min-h-0 flex-col gap-3">
      <div className="shrink-0 rounded-2xl border border-cyan-400/20 bg-[rgba(10,18,40,0.85)] p-3.5 shadow-[0_0_44px_-30px_rgba(34,211,238,0.9)]">
        <p className="font-display text-[13px] font-semibold uppercase tracking-[0.2em] text-slate-400">
          {en ? "Now Playing" : "현재 게임"}
        </p>

        <div className="mt-2.5 flex items-center gap-2.5">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-cyan-400/35 bg-cyan-400/10 text-cyan-300 shadow-[0_0_26px_-12px_rgba(34,211,238,0.95)]">
            <Icon className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-[18px] font-bold text-white">{gameName}</p>
            <p className="mt-0.5 truncate text-[12px] text-cyan-200/80">{gameTagline}</p>
          </div>
        </div>

        <p className="mt-2 line-clamp-2 text-[13px] leading-relaxed text-slate-400">{gameDesc}</p>

        <div className="mt-2.5">
          <div className="flex items-center justify-between text-[12px] text-slate-400">
            <span>{en ? "Round Progress" : "라운드 진행"}</span>
            <span className="font-display font-bold tabular-nums text-slate-200">
              {model.round} / {model.total}
            </span>
          </div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-cyan-200 shadow-[0_0_14px_rgba(34,211,238,0.9)]"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      </div>

      <div className="shrink-0 rounded-2xl border border-white/10 bg-[rgba(10,18,40,0.85)] p-3.5">
        <p className="font-display text-[13px] font-semibold uppercase tracking-[0.2em] text-slate-400">
          {en ? "Live Phase" : "진행 상황"}
        </p>
        <div className="mt-3 flex items-center">
          {model.phases.map((label, index) => {
            const done = index < model.phase;
            const active = index === model.phase;
            const StepIcon = STEP_ICONS[label] || Eye;
            return (
              <Fragment key={label}>
                {index > 0 && (
                  <ChevronRight
                    className={`mx-0.5 h-4 w-4 shrink-0 ${done || active ? "text-cyan-400/70" : "text-slate-600"}`}
                  />
                )}
                <div className="flex flex-1 flex-col items-center gap-1.5">
                  <span
                    className={`grid h-10 w-10 place-items-center rounded-full border-2 ${
                      done
                        ? "border-emerald-400/70 bg-emerald-400/15 text-emerald-200"
                        : active
                          ? "border-cyan-400/80 bg-cyan-400/15 text-cyan-100 shadow-[0_0_22px_-2px_rgba(34,211,238,0.95)] ring-4 ring-cyan-400/20"
                          : "border-white/15 bg-white/[0.03] text-slate-500"
                    }`}
                  >
                    {done ? <Check className="h-4 w-4" /> : <StepIcon className="h-4 w-4" />}
                  </span>
                  <span
                    className={`text-[12px] ${
                      active ? "font-semibold text-cyan-200" : done ? "text-emerald-200/80" : "text-slate-500"
                    }`}
                  >
                    {label}
                  </span>
                </div>
              </Fragment>
            );
          })}
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col justify-center rounded-2xl border border-white/10 bg-[rgba(10,18,40,0.85)] p-3.5">
        <div className="flex items-end justify-between">
          <span className="font-display text-[13px] font-semibold uppercase tracking-[0.16em] text-slate-400">
            {en ? "Submissions" : "제출 현황"}
          </span>
          <span className="font-display text-[18px] font-bold leading-none tabular-nums text-white">
            {model.submittedCount} / {totalPlayers}
          </span>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full rounded-full bg-gradient-to-r from-violet-400 to-cyan-300"
            style={{ width: `${submitPct}%` }}
          />
        </div>
        <p className="mt-2 line-clamp-1 text-[12px] text-slate-500">
          {model.submittedCount === totalPlayers && totalPlayers > 0
            ? en
              ? "All players have submitted."
              : "모든 선수가 제출을 마쳤습니다."
            : en
              ? `${totalPlayers - model.submittedCount} players are still choosing their answer.`
              : `${totalPlayers - model.submittedCount}명의 선수가 아직 답을 고르는 중입니다.`}
        </p>
      </div>
    </div>
  );
}