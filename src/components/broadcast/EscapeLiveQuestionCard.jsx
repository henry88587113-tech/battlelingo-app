import { useMemo } from "react";
import { Crown, DoorOpen, Lock, Timer, Trophy } from "lucide-react";
import { ESCAPE_DOORS, ESCAPE_TIERS, formatEscapeTime } from "@/lib/escapeRoom";
import { MISSION_BADGES, shuffledTokens } from "@/lib/escapeMissions";
import { hydrateDoorQuestions } from "@/lib/escapePool";

// 중계 오른쪽 — 선택한 선수가 "지금 실제로 풀고 있는 문제"를 그대로 보여 준다.
// 방 레코드의 questionSet(25문)과 선수 상태(activeDoor·activeStepIndex·lockedUntil)만으로 그리므로
// 추가 읽기·쓰기 없이 1.2초 동기화 그대로 실시간으로 따라온다.

const KIND_ICON = { choice: "🔒", typing: "⌨️", order: "🧩", boss: "👑" };

function missionOf(question) {
  if (!question) return null;
  const steps = Array.isArray(question.steps) && question.steps.length ? question.steps : [question];
  const isBoss = question.kind === "boss" || question.tier === "boss";
  return {
    kind: isBoss ? "boss" : question.kind || steps[0].kind || "choice",
    need: isBoss ? Math.max(1, Number(question.need) || steps.length) : 1,
    steps,
  };
}

function StepBody({ step, ko }) {
  if (!step) {
    return <p className="text-[13px] text-slate-400">{ko ? "문제 정보를 불러오는 중…" : "Loading the question…"}</p>;
  }
  if (step.kind === "choice") {
    return (
      <div className="grid gap-1.5">
        {step.prompt ? <p className="mb-0.5 text-[14.5px] font-semibold leading-snug text-white">{step.prompt}</p> : null}
        {(step.choices || []).map((choice, index) => (
          <div
            key={`${choice}-${index}`}
            className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-[13.5px] text-slate-100"
          >
            <span className="grid h-5 w-5 shrink-0 place-items-center rounded bg-white/10 font-display text-[10px] text-slate-300">
              {index + 1}
            </span>
            <span className="min-w-0 flex-1 leading-snug">{choice}</span>
          </div>
        ))}
      </div>
    );
  }
  if (step.kind === "typing") {
    const copy = String(step.prompt || "").replace(/\s+/g, " ").trim() === String(step.answer || "").replace(/\s+/g, " ").trim();
    return (
      <div className="space-y-2">
        <div className="rounded-lg border border-cyan-400/30 bg-cyan-400/[0.08] px-2.5 py-2">
          <p className="font-display text-[10px] uppercase tracking-[0.16em] text-cyan-200/80">
            {copy ? (ko ? "이 문장을 그대로 입력" : "Type this sentence") : ko ? "정답을 입력" : "Type the answer"}
          </p>
          <p className="mt-1 text-[14.5px] font-semibold leading-relaxed text-white">{step.prompt}</p>
          {step.prompt_en ? <p className="mt-1 text-[11.5px] text-slate-400">{step.prompt_en}</p> : null}
        </div>
        <div className="flex items-center gap-2 rounded-lg border border-white/15 bg-black/30 px-2.5 py-2 font-display text-[12.5px] text-slate-400">
          <span className="animate-pulse">⌨️</span> {ko ? "선수가 입력 중입니다…" : "typing…"}
        </div>
      </div>
    );
  }
  if (step.kind === "order") {
    const chips = shuffledTokens(step);
    return (
      <div className="space-y-2">
        {step.prompt_en ? (
          <p className="rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-[12.5px] text-slate-300">
            {step.prompt_en}
          </p>
        ) : null}
        <div className="flex flex-wrap gap-1.5">
          {chips.map((token, index) => (
            <span key={`${token}-${index}`} className="rounded-lg border border-white/15 bg-white/[0.06] px-2 py-1 text-[13px] text-slate-100">
              {token}
            </span>
          ))}
        </div>
        <p className="text-[11.5px] text-slate-500">{ko ? "단어 칩을 순서대로 눌러 문장을 조립하는 중" : "assembling word chips in order"}</p>
      </div>
    );
  }
  return <p className="text-[13px] text-slate-300">{step.prompt}</p>;
}

export default function EscapeLiveQuestionCard({ room, player, now = Date.now(), ko = true }) {
  const doorId = player?.activeDoor || "";
  const doorIndex = Number(String(doorId).replace(/[^0-9]/g, "")) - 1;
  // 선수 화면(EscapeArena → hydrateDoorQuestions)과 같은 보기 순서를 쓰기 위해 같은 함수로 펼친다.
  const questions = useMemo(
    () => hydrateDoorQuestions(room?.questionSet || [], { seed: room?.mapSeed || 1, language: room?.language }),
    [room?.questionSet, room?.mapSeed, room?.language],
  );
  const question = doorIndex >= 0 ? questions[doorIndex] : null;
  const mission = useMemo(() => missionOf(question), [question]);
  const stepIndex = Math.max(0, Math.min(Number(player?.activeStepIndex) || 0, (mission?.steps?.length || 1) - 1));
  const step = mission?.steps?.[stepIndex] || null;
  const tier = ESCAPE_TIERS[question?.tier] || ESCAPE_TIERS.normal;
  const doors = Math.min(ESCAPE_DOORS, Number(player?.doors) || 0);
  const escaped = player?.escapedMs != null;
  const lockLeft = Math.max(0, Number(player?.lockedUntil) - now);
  const badge = MISSION_BADGES[mission?.kind === "boss" ? "boss" : mission?.kind || "choice"] || MISSION_BADGES.choice;

  if (!player) {
    return (
      <div className="bt-gold flex h-[360px] shrink-0 flex-col items-center justify-center gap-2 p-4 text-center">
        <DoorOpen className="h-7 w-7 text-amber-200/60" />
        <p className="text-[13.5px] text-slate-400">{ko ? "오른쪽 순위표에서 선수를 선택하세요." : "Pick a player on the ranking."}</p>
      </div>
    );
  }

  if (escaped) {
    return (
      <div className="bt-gold relative flex h-[360px] shrink-0 flex-col justify-center gap-3 overflow-hidden p-4">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,rgba(16,185,129,0.35),transparent_65%)]" />
        <div className="relative text-center">
          <p className="text-[34px] leading-none">🎉</p>
          <p data-no-i18n className="mt-1 font-display text-[20px] font-black text-white">
            {player.name}
          </p>
          <p className="mt-1 font-display text-[14px] font-bold text-emerald-200">{ko ? "탈출 완료!" : "ESCAPED!"}</p>
        </div>
        <div className="relative grid grid-cols-2 gap-2">
          <div className="bt-gold-soft px-2 py-2 text-center">
            <p className="font-display text-[10px] uppercase tracking-[0.12em] text-slate-400">{ko ? "기록" : "Time"}</p>
            <p className="font-display text-[19px] font-bold tabular-nums text-emerald-200">{formatEscapeTime(player.escapedMs)}</p>
          </div>
          <div className="bt-gold-soft px-2 py-2 text-center">
            <p className="font-display text-[10px] uppercase tracking-[0.12em] text-slate-400">{ko ? "오답" : "Misses"}</p>
            <p className="font-display text-[19px] font-bold tabular-nums text-rose-200">{Number(player.penalties) || 0}</p>
          </div>
        </div>
        <p className="relative flex items-center justify-center gap-1.5 text-[12px] text-slate-400">
          <Trophy className="h-3.5 w-3.5 text-amber-300" /> {ko ? "문" : "Doors"} {doors}/{ESCAPE_DOORS}
        </p>
      </div>
    );
  }

  return (
    <div className="bt-gold flex h-[360px] shrink-0 flex-col overflow-hidden">
      <div className="flex shrink-0 items-center gap-2 border-b border-amber-200/20 px-3 py-2">
        <span className="rounded-md border border-cyan-400/50 bg-cyan-500/15 px-2 py-0.5 font-display text-[10px] font-bold tracking-[0.14em] text-cyan-100">
          {ko ? "지금 푸는 문제" : "LIVE QUESTION"}
        </span>
        <p data-no-i18n className="min-w-0 flex-1 truncate text-[14px] font-bold text-white">
          {player.name}
        </p>
        <span className="shrink-0 font-display text-[12px] tabular-nums text-slate-400">
          {doors}/{ESCAPE_DOORS}
        </span>
      </div>

      <div className="min-h-0 flex-1 overflow-hidden px-3 py-2.5">
        {doorId && step ? (
          <div className="flex h-full flex-col gap-2">
            <div className="flex items-center gap-2">
              <span className="rounded-md px-1.5 py-0.5 font-display text-[10.5px] font-bold" style={{ background: tier.soft, color: tier.color }}>
                {badge.icon} {mission.kind === "boss" ? (ko ? "보스 미션" : "Boss") : ko ? badge.ko : badge.en}
              </span>
              <span className="font-display text-[11px] text-slate-400">{doorId}</span>
              {mission.kind === "boss" ? (
                <span className="ml-auto rounded-lg border border-amber-300/40 bg-amber-300/10 px-2 py-0.5 font-display text-[11px] font-bold text-amber-100">
                  {stepIndex}/{mission.need}
                </span>
              ) : null}
            </div>

            {mission.kind === "boss" ? (
              <div className="flex gap-1">
                {Array.from({ length: mission.need }).map((_, segment) => (
                  <span
                    key={segment}
                    className="h-1.5 flex-1 rounded-full"
                    style={{ background: segment < stepIndex ? "#fbbf24" : "rgba(255,255,255,0.14)" }}
                  />
                ))}
              </div>
            ) : null}

            {lockLeft > 0 ? (
              <div className="flex items-center gap-2 rounded-lg border border-rose-400/50 bg-rose-500/15 px-2.5 py-1.5 font-display text-[13px] font-bold text-rose-100">
                <Lock className="h-4 w-4" /> {ko ? "오답 1.5초 잠금" : "Wrong · locked"} {(lockLeft / 1000).toFixed(1)}s
                <span className="ml-auto inline-flex items-center gap-1 text-[11px] font-normal text-rose-200/80">
                  <Timer className="h-3 w-3" /> {(lockLeft / 1000).toFixed(1)}s
                </span>
              </div>
            ) : null}

            <div className="min-h-0 flex-1 overflow-hidden">
              <StepBody step={step} ko={ko} />
            </div>
          </div>
        ) : (
          <div className="flex h-full flex-col justify-center gap-2 text-center">
            <p className="text-[26px] leading-none">🏃</p>
            <p className="font-display text-[14px] font-bold text-white">{ko ? "미로 이동 중" : "Exploring the maze"}</p>
            <p className="text-[12px] text-slate-400">
              {ko ? "지금까지" : "so far"}{" "}
              <span className="font-display font-bold text-cyan-200">{doors}/{ESCAPE_DOORS}</span> {ko ? "문 통과" : "doors"}
            </p>
            {player.lastDoorId ? (
              <p className="text-[11.5px] text-slate-500">
                {ko ? "최근 문" : "last"} {KIND_ICON[player.lastDoorKind] || "🚪"} {player.lastDoorId}
              </p>
            ) : null}
          </div>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-2 border-t border-amber-200/15 bg-black/25 px-3 py-1.5 text-[11px] text-slate-400">
        <Crown className="h-3.5 w-3.5 text-amber-300" />
        {ko ? "오답" : "Misses"} <span className="font-display font-bold text-rose-200">{Number(player.penalties) || 0}</span>
        <span className="ml-auto font-display text-slate-500">{ko ? "1.2초 동기화" : "sync 1.2s"}</span>
      </div>
    </div>
  );
}
