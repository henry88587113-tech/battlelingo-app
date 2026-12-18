import { useMemo, useRef } from "react";
import { CheckCircle2, DoorOpen, Lock, Timer, Trophy, XCircle } from "lucide-react";
import { ESCAPE_DOORS, ESCAPE_TEAMS, ESCAPE_TIERS, escapeTeamOf, formatEscapeTime } from "@/lib/escapeRoom";
import { MISSION_BADGES, shuffledTokens } from "@/lib/escapeMissions";

// ================================================================
// 오른쪽 큰 화면 — 선택한 선수가 "지금 실제로 풀고 있는 문제"
// ----------------------------------------------------------------
//  방 레코드의 questionSet(25문) + 선수 상태(activeDoor·activeStepIndex·missionNeed·
//  lockedUntil·lastDoorId·lastDoorAt) + 실시간 입력(draft) + 제출 결과(lastResult) 로 그린다.
//  · 4지선다 / 타이핑 / 문장 나열 / 보스(연속 미션) 네 가지를 선수 화면과 같은 순서로 보여 준다.
//  · 선수가 입력 중인 글자(draft.text)와 누른 단어 칩(draft.picks)을 실시간으로 보여 주고,
//    제출하면 1.5초 동안 카드 전체를 정답=녹색 / 오답=빨간색으로 강조한다(정답 텍스트는 공개하지 않음).
//  · 아래 피드백 띠에서 정답(문 통과) · 오답(1.5초 잠금) · 탈출을 크게 알린다.
// ================================================================

const KIND_ICON = { choice: "🔒", typing: "⌨️", order: "🧩", boss: "👑" };
const FRESH_MS = 1500; // 정답/오답 강조 유지(ms)
const RESULT_HOLD_MS = 1500; // lastResult 가 "방금 낸 결과"인지 보는 창(ms)

// 선수가 아직 문을 열지 않았을 때 — 미로에서 가장 가까운(아직 안 연) 문까지의 거리.
// 미로 좌표는 방 DB에 1.2초마다 올라오는 스냅샷(pos)을 쓴다.
function nearestDoorOf(map, player) {
  if (!map?.doors?.length || !player?.pos) return null;
  const x = Number(player.pos.x);
  const y = Number(player.pos.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  const opened = new Set(player.opened || []);
  let best = null;
  for (const door of map.doors) {
    if (opened.has(door.id)) continue;
    const dist = Math.abs(door.x - x) + Math.abs(door.y - y);
    if (!best || dist < best.dist) best = { door, dist };
  }
  return best;
}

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

/* ── 4지선다 — 선수가 고른 보기만 초록(정답)/빨강(오답)으로 표시한다.
      정답 보기는 미리 알려 주지 않는다(다른 선수가 보고 베끼지 않게). ── */
function ChoiceBody({ step, ko, input, state }) {
  if (!step) return null;
  const settled = state === "correct" || state === "wrong";
  const solved = state === "correct";
  const pickedIndex = settled && input ? Number(input.choice) : -1;
  return (
    <div className="flex min-h-0 flex-1 flex-col justify-center gap-2.5">
      {step.prompt ? (
        <p data-no-i18n className="mb-0.5 text-[25px] font-bold leading-snug text-white">
          {step.prompt}
        </p>
      ) : null}
      {(step.choices || []).map((choice, index) => {
        const picked = index === pickedIndex;
        return (
          <div
            key={`${choice}-${index}`}
            data-choice-picked={picked ? "1" : "0"}
            className={`flex items-center gap-3 rounded-xl border px-3.5 py-3 transition-all duration-150 ${
              picked
                ? solved
                  ? "border-emerald-300 bg-emerald-400/25 ring-2 ring-emerald-300/70"
                  : "border-rose-300 bg-rose-500/25 ring-2 ring-rose-300/70"
                : "border-white/12 bg-white/[0.045]"
            }`}
          >
            <span
              className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg border font-display text-[15px] font-bold ${
                picked
                  ? solved
                    ? "border-emerald-200/70 bg-emerald-400/35 text-emerald-50"
                    : "border-rose-200/70 bg-rose-500/35 text-rose-50"
                  : "border-cyan-300/30 bg-cyan-400/15 text-cyan-100"
              }`}
            >
              {index + 1}
            </span>
            <span data-no-i18n className="min-w-0 flex-1 text-[20px] font-semibold leading-snug text-white">
              {choice}
            </span>
            {picked ? (
              <span className={`shrink-0 text-[20px] ${solved ? "text-emerald-200" : "text-rose-200"}`}>
                {solved ? "✅" : "❌"}
              </span>
            ) : null}
          </div>
        );
      })}
      <p className="text-[11.5px] text-slate-500">
        {ko ? "선수가 4지선다 보기 중 하나를 고르는 중입니다." : "The player is picking one of the four choices."}
      </p>
    </div>
  );
}

/* ── 타이핑 — 선수가 친 글자가 한 칸씩 실시간으로 채워진다(한글 조합 포함). ── */
function TypingBody({ step, ko, input, state }) {
  if (!step) return null;
  const answer = String(step.answer || "");
  const answerLen = Array.from(answer).length;
  const typed = input?.kind === "typing" ? String(input.text || "") : "";
  const chars = Array.from(typed);
  const solved = state === "correct";
  const wrong = state === "wrong";
  const solving = state === "solving";
  const cells = Math.min(40, Math.max(6, answerLen || 8, chars.length + (solving ? 1 : 0)));
  const copy = String(step.prompt || "").replace(/\s+/g, " ").trim() === answer.replace(/\s+/g, " ").trim();
  return (
    <div className="flex min-h-0 flex-1 flex-col justify-center gap-4">
      <div
        className={`rounded-xl border px-3.5 py-3 ${
          solved
            ? "border-emerald-400/55 bg-emerald-400/[0.10]"
            : wrong
              ? "border-rose-400/55 bg-rose-400/[0.10]"
              : "border-cyan-400/30 bg-cyan-400/[0.07]"
        }`}
      >
        <p
          className={`font-display text-[10.5px] uppercase tracking-[0.18em] ${
            solved ? "text-emerald-200/90" : wrong ? "text-rose-200/90" : "text-cyan-200/80"
          }`}
        >
          {copy ? (ko ? "이 문장을 그대로 입력" : "Type this sentence") : ko ? "정답을 입력" : "Type the answer"}
        </p>
        <p data-no-i18n className="mt-1.5 text-[19px] font-semibold leading-snug text-white">{step.prompt}</p>
        {step.prompt_en ? (
          <p data-no-i18n className="mt-1 text-[13px] leading-snug text-slate-400">{step.prompt_en}</p>
        ) : null}
      </div>

      {/* 입력칸 — 선수가 친 글자가 실시간으로 채워진다 */}
      <div className="flex flex-wrap gap-1.5" data-escape-typing-cells data-typed={typed}>
        {Array.from({ length: cells }).map((_, index) => {
          const ch = chars[index];
          const filled = ch != null;
          const isCaret = solving && index === chars.length;
          const tone = filled
            ? solved
              ? "border-emerald-300/85 bg-emerald-400/25 text-emerald-50"
              : wrong
                ? "border-rose-300/85 bg-rose-500/25 text-rose-50"
                : "border-cyan-300/75 bg-cyan-400/20 text-white"
            : solved
              ? "border-emerald-300/30 bg-emerald-400/[0.06]"
              : wrong
                ? "border-rose-300/30 bg-rose-500/[0.06]"
                : "border-white/20 bg-white/[0.06]";
          return (
            <span
              key={index}
              data-typing-cell={filled ? "1" : "0"}
              className={`grid h-8 min-w-[22px] place-items-center rounded border px-1 text-[16px] font-bold leading-none transition-colors duration-150 ${tone} ${
                isCaret ? "animate-pulse !border-cyan-200/90" : ""
              }`}
            >
              {filled ? (ch === " " ? "\u00A0" : ch) : ""}
            </span>
          );
        })}
      </div>

      <div
        data-escape-typing-answer={typed}
        className={`mt-auto flex items-center gap-2 rounded-xl border px-3.5 py-2.5 font-display text-[14px] ${
          solved
            ? "border-emerald-300/75 bg-emerald-500/15 text-emerald-50"
            : wrong
              ? "border-rose-300/75 bg-rose-500/15 text-rose-50"
              : "border-white/15 bg-black/30 text-slate-300"
        }`}
      >
        <span className={solved || wrong ? "" : "animate-pulse text-cyan-300"}>{solved ? "✅" : wrong ? "❌" : "⌨️"}</span>
        <span data-no-i18n className="min-w-0 flex-1 truncate text-[17px] font-bold">
          {solved
            ? ko
              ? "정답!"
              : "Correct!"
            : wrong
              ? ko
                ? "오답"
                : "Wrong"
              : typed
                ? `${typed}▍`
                : ko
                  ? "선수가 정답을 입력하고 있습니다…"
                  : "The player is typing…"}
        </span>
        <span className="ml-auto inline-flex shrink-0 items-center gap-1 text-[11.5px] font-normal text-slate-500">
          <Timer className="h-3.5 w-3.5" /> {ko ? `${chars.length}자` : `${chars.length} chars`}
        </span>
      </div>
    </div>
  );
}

/* ── 문장 나열 — 선수가 누른 칩이 아래 보기에서 위 조립 칸으로 하나씩 올라온다. ── */
function OrderBody({ step, ko, input, state }) {
  if (!step) return null;
  const chips = shuffledTokens(step);
  const rawPicks = Array.isArray(input?.picks) ? input.picks : [];
  const picks = rawPicks.filter((index) => Number.isInteger(index) && index >= 0 && index < chips.length);
  const placed = picks.map((chipIndex) => ({ chipIndex, token: chips[chipIndex] }));
  const used = new Set(picks);
  const solved = state === "correct";
  const wrong = state === "wrong";
  const placedTone = solved
    ? "border-emerald-300 bg-emerald-400/25 text-emerald-50"
    : wrong
      ? "border-rose-300 bg-rose-500/25 text-rose-50"
      : "border-cyan-300/75 bg-cyan-400/20 text-cyan-50";
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      {step.prompt_en ? (
        <p data-no-i18n className="rounded-xl border border-white/12 bg-white/[0.04] px-3.5 py-2.5 text-[15px] font-semibold leading-snug text-slate-200">
          {step.prompt_en}
        </p>
      ) : null}

      {/* 위: 조립 칸 — 선수가 누른 칩이 아래에서 여기로 올라온다 */}
      <div className="flex min-h-0 flex-1 flex-col gap-1.5">
        <p
          className={`font-display text-[10.5px] uppercase tracking-[0.18em] ${
            solved ? "text-emerald-200/90" : wrong ? "text-rose-200/90" : "text-cyan-200/80"
          }`}
        >
          {ko ? "조립 칸" : "Assembled"}
        </p>
        <div
          data-escape-order-assembly
          data-placed={placed.map((entry) => entry.token).join("|")}
          className={`flex min-h-[60px] flex-wrap content-start items-center gap-2 rounded-xl border px-3 py-2 transition-colors duration-150 ${
            solved
              ? "border-emerald-300/80 bg-emerald-500/15"
              : wrong
                ? "border-rose-300/80 bg-rose-500/15"
                : "border-cyan-400/35 bg-[#040a18]"
          }`}
        >
          {placed.length === 0 ? (
            <span className="text-[13px] text-slate-500">
              {ko ? "선수가 단어 칩을 누르면 여기에 하나씩 올라옵니다" : "Chips rise here as the player taps them"}
            </span>
          ) : (
            placed.map(({ chipIndex, token }, position) => (
              <span
                key={`${chipIndex}-${position}`}
                data-placed-chip={token}
                className={`animate-in fade-in slide-in-from-bottom-2 zoom-in-95 duration-200 rounded-xl border px-3 py-2 text-[20px] font-bold leading-none ${placedTone}`}
              >
                {token}
              </span>
            ))
          )}
        </div>

        {/* 아래: 보기 칩 — 누른 칩은 흐려지고, 남은 칩만 선명하다 */}
        <p className="mt-1 font-display text-[10.5px] uppercase tracking-[0.18em] text-amber-100/70">
          {ko ? "보기 칩" : "Word chips"}
        </p>
        <div className="flex flex-wrap gap-2" data-escape-order-chips>
          {chips.map((token, index) => {
            const isUsed = used.has(index);
            return (
              <span
                key={`${token}-${index}`}
                data-no-i18n
                data-chip-used={isUsed ? "1" : "0"}
                className={`rounded-xl border px-3 py-2 text-[18px] font-semibold transition-all duration-200 ${
                  isUsed
                    ? "scale-90 border-white/10 bg-white/[0.02] text-slate-600 opacity-45"
                    : "border-amber-200/30 bg-white/[0.07] text-white"
                }`}
              >
                {token}
              </span>
            );
          })}
        </div>
      </div>

      <p className="mt-auto text-[11.5px] text-slate-500">
        {ko ? "단어 칩을 순서대로 눌러 문장을 조립하는 중입니다." : "The player is assembling the word chips in order."}
      </p>
    </div>
  );
}

function StepBody({ step, ko, mission, input, state }) {
  if (!step) return <p className="text-[14px] text-slate-400">{ko ? "문제 정보를 불러오는 중…" : "Loading the question…"}</p>;
  if (mission?.kind === "boss") {
    const inner = step.kind || "choice";
    if (inner === "typing") return <TypingBody step={step} ko={ko} input={input} state={state} />;
    if (inner === "order") return <OrderBody step={step} ko={ko} input={input} state={state} />;
    return <ChoiceBody step={step} ko={ko} input={input} state={state} />;
  }
  if (step.kind === "typing") return <TypingBody step={step} ko={ko} input={input} state={state} />;
  if (step.kind === "order") return <OrderBody step={step} ko={ko} input={input} state={state} />;
  if (step.kind === "choice") return <ChoiceBody step={step} ko={ko} input={input} state={state} />;
  return <p data-no-i18n className="text-[18px] leading-snug text-slate-200">{step.prompt}</p>;
}

const STATE_TONE = {
  solving: "border-cyan-300/55 bg-cyan-400/15 text-cyan-100",
  wrong: "border-rose-300 bg-rose-500/35 text-rose-50",
  correct: "border-emerald-300 bg-emerald-400/35 text-emerald-50",
  escaped: "border-emerald-300/60 bg-emerald-400/18 text-emerald-100",
  exploring: "border-amber-200/45 bg-amber-300/12 text-amber-100",
  lobby: "border-emerald-300/45 bg-emerald-400/12 text-emerald-100",
  waiting: "border-white/20 bg-white/[0.06] text-slate-300",
};

const STATE_TEXT = {
  solving: { ko: "퀴즈 푸는 중", en: "Solving" },
  wrong: { ko: "❌ 오답", en: "❌ Wrong" },
  correct: { ko: "✅ 정답!", en: "✅ Correct!" },
  escaped: { ko: "탈출 완료", en: "Escaped" },
  exploring: { ko: "미로 탐색", en: "Exploring" },
  lobby: { ko: "대기실", en: "Lobby" },
  waiting: { ko: "대기", en: "Waiting" },
};

function FeedbackStrip({ state, player, now, ko, doors, nearest = null, doorId = "", lockLeft: lockLeftProp = null }) {
  const lockLeft = lockLeftProp != null ? lockLeftProp : Math.max(0, Number(player?.lockedUntil) - now);
  if (state === "wrong") {
    return (
      <div
        data-escape-feedback="wrong"
        className="relative flex h-[92px] shrink-0 items-center gap-3 overflow-hidden border-t-2 border-rose-300/80 bg-rose-600/30 px-4"
      >
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_12%_50%,rgba(244,63,94,0.45),transparent_62%)]" />
        <XCircle className="relative h-11 w-11 shrink-0 text-rose-200" />
        <div className="relative min-w-0">
          <p className="font-display text-[24px] font-black leading-none text-rose-50">
            ❌ {ko ? "오답" : "WRONG"}
            {lockLeft > 0 ? (ko ? " · 1.5초 잠금" : " · 1.5s lock") : ""}
          </p>
          <p className="mt-1 text-[12.5px] leading-none text-rose-100/85">
            {lockLeft > 0
              ? ko
                ? "1.5초 뒤에 다시 도전할 수 있어요"
                : "Retry in 1.5 seconds"
              : ko
                ? "곧 다음 문제가 나옵니다"
                : "The next question is coming"}
            {doorId ? ` · ${doorId}` : ""}
          </p>
        </div>
        {lockLeft > 0 ? (
          <p className="relative ml-auto font-display text-[38px] font-black leading-none tabular-nums text-white">
            {(lockLeft / 1000).toFixed(1)}
            <span className="ml-1 text-[15px] font-bold text-rose-200">s</span>
          </p>
        ) : null}
      </div>
    );
  }
  if (state === "escaped") {
    return (
      <div
        data-escape-feedback="escaped"
        className="relative flex h-[92px] shrink-0 items-center gap-3 overflow-hidden border-t border-emerald-300/35 bg-emerald-500/18 px-4"
      >
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_12%_50%,rgba(16,185,129,0.35),transparent_62%)]" />
        <Trophy className="relative h-11 w-11 shrink-0 text-emerald-300" />
        <div className="relative min-w-0">
          <p className="font-display text-[22px] font-black leading-none text-emerald-50">{ko ? "탈출 성공! 🎉" : "ESCAPED! 🎉"}</p>
          <p className="mt-1 text-[12.5px] leading-none text-emerald-100/80">
            {ko ? "25개의 문을 모두 열었습니다" : "All 25 doors cleared"} · {ko ? "오답" : "misses"} {Number(player?.penalties) || 0}
          </p>
        </div>
        <p className="relative ml-auto font-display text-[34px] font-black leading-none tabular-nums text-white">
          {formatEscapeTime(player?.escapedMs)}
        </p>
      </div>
    );
  }
  if (state === "correct") {
    return (
      <div
        data-escape-feedback="correct"
        className="relative flex h-[92px] shrink-0 items-center gap-3 overflow-hidden border-t-2 border-emerald-300/85 bg-emerald-500/28 px-4"
      >
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_12%_50%,rgba(16,185,129,0.5),transparent_62%)]" />
        <CheckCircle2 className="relative h-11 w-11 shrink-0 text-emerald-200" />
        <div className="relative min-w-0">
          <p className="font-display text-[24px] font-black leading-none text-emerald-50">✅ {ko ? "정답!" : "CORRECT!"}</p>
          <p className="mt-1 text-[12.5px] leading-none text-emerald-100/85">
            {doorId || ""} {ko ? "통과" : "cleared"} · {ko ? "다음 문으로 이동" : "moving to the next door"}
          </p>
        </div>
        <p className="relative ml-auto font-display text-[30px] font-black leading-none tabular-nums text-white">
          {doors}
          <span className="text-[15px] font-bold text-emerald-200/80"> / {ESCAPE_DOORS}</span>
        </p>
      </div>
    );
  }
  if (state === "lobby") {
    return (
      <div
        data-escape-feedback="lobby"
        className="flex h-[92px] shrink-0 items-center gap-3 border-t border-emerald-300/25 bg-emerald-400/[0.07] px-4"
      >
        <Timer className="h-10 w-10 shrink-0 text-emerald-200/85" />
        <div className="min-w-0">
          <p className="font-display text-[21px] font-black leading-none text-emerald-50">{ko ? "경기 시작을 기다리는 중" : "Waiting for the start"}</p>
          <p className="mt-1 text-[12.5px] leading-none text-emerald-100/70">
            {ko ? "방장이 시작을 누르면 미로가 열리고, 문에 닿는 순간 문제가 여기에 뜹니다" : "The maze opens when the host starts; questions appear here"}
          </p>
        </div>
        <p className="relative ml-auto inline-flex items-center gap-1 font-display text-[12px] text-emerald-200/70">
          <Timer className="h-3.5 w-3.5" /> {ko ? "1.2초 동기화" : "sync 1.2s"}
        </p>
      </div>
    );
  }
  if (state === "exploring") {
    return (
      <div
        data-escape-feedback="exploring"
        className="flex h-[92px] shrink-0 items-center gap-3 border-t border-amber-200/25 bg-amber-300/[0.07] px-4"
      >
        <DoorOpen className="h-10 w-10 shrink-0 text-amber-200/80" />
        <div className="min-w-0">
          <p className="font-display text-[21px] font-black leading-none text-amber-50">{ko ? "다음 문을 찾는 중" : "Looking for the next door"}</p>
          <p className="mt-1 text-[12.5px] leading-none text-amber-100/70">
            {nearest
              ? ko
                ? `가장 가까운 ${nearest.door.id} 문까지 ${nearest.dist}칸 · 문에 닿으면 문제가 여기에 뜹니다`
                : `${nearest.dist} tiles to ${nearest.door.id} · the question appears on arrival`
              : ko
                ? "미로에서 문에 닿으면 문제가 여기에 뜹니다"
                : "A question appears here when the player reaches a door"}
          </p>
        </div>
        <div className="ml-auto text-right">
          <p className="font-display text-[10px] uppercase tracking-[0.16em] text-slate-500">{ko ? "지금까지" : "SO FAR"}</p>
          <p className="font-display text-[26px] font-black leading-none tabular-nums text-white">
            {doors}
            <span className="text-[14px] font-bold text-slate-500"> / {ESCAPE_DOORS}</span>
          </p>
        </div>
      </div>
    );
  }
  return (
    <div
      data-escape-feedback="solving"
      className="flex h-[92px] shrink-0 items-center gap-3 border-t border-cyan-400/30 bg-cyan-400/[0.08] px-4"
    >
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-cyan-300/40 bg-cyan-400/15">
        <Lock className="h-5 w-5 text-cyan-200" />
      </span>
      <div className="min-w-0">
        <p className="font-display text-[21px] font-black leading-none text-cyan-50">
          {doorId ? `${doorId} ${ko ? "푸는 중" : "solving"}` : ko ? "문제를 준비하는 중" : "Preparing a question"}
        </p>
        <p className="mt-1 text-[12.5px] leading-none text-cyan-100/70">
          {ko ? "선수의 화면과 같은 문제를 1.2초 동기화로 보여 줍니다" : "Same question as the player, synced every 1.2s"}
        </p>
      </div>
      <p className="relative ml-auto inline-flex items-center gap-1 font-display text-[12px] text-cyan-200/70">
        <Timer className="h-3.5 w-3.5" /> {ko ? "1.2초 동기화" : "sync 1.2s"}
      </p>
    </div>
  );
}

// 정답/오답 카드 색 — 중계 카드 전체(테두리·배경·발광)를 선명하게 바꾼다.
const CARD_TONE = { correct: "bt-quiz-correct", wrong: "bt-quiz-wrong" };

export default function EscapeQuestionStage({ room, player, now = Date.now(), ko = true, questions = null, map = null }) {
  const doorId = player?.activeDoor || "";
  const doorIndex = Number(String(doorId).replace(/[^0-9]/g, "")) - 1;
  // 보스 문은 steps 를 채운(hydrate) 문항이 필요하다 — 넘겨받은 목록이 있으면 그것을 먼저 쓴다.
  const questionSet = Array.isArray(questions) && questions.length ? questions : room?.questionSet || [];
  const question = doorIndex >= 0 ? questionSet[doorIndex] : null;
  const nearest = useMemo(() => nearestDoorOf(map, player), [map, player?.pos?.x, player?.pos?.y, player?.opened]);
  const nearestTier = nearest ? ESCAPE_TIERS[nearest.door.tier] || ESCAPE_TIERS.normal : null;
  const mission = useMemo(() => missionOf(question), [question]);
  const stepIndex = Math.max(0, Math.min(Number(player?.activeStepIndex) || 0, (mission?.steps?.length || 1) - 1));
  const step = mission?.steps?.[stepIndex] || null;
  const doors = Math.min(ESCAPE_DOORS, Number(player?.doors) || 0);
  const lockLeftRaw = Math.max(0, Number(player?.lockedUntil) - now);
  const escaped = player?.escapedMs != null;
  const lastDoorAt = Number(player?.lastDoorAt) || 0;

  // ── 제출 결과(lastResult) — 1.5초 동안 카드를 정답(녹색)/오답(빨간색)으로 강조한다 ──
  //  · 선수 기기와 중계 기기의 시계가 어긋나도 보이도록, 중계 화면이 처음 본 순간부터 1.5초를 잰다.
  //  · 중계 화면을 늦게 열었을 때(이미 한참 전 결과)는 새것으로 치지 않는다.
  const lastResult = player?.lastResult && typeof player.lastResult === "object" ? player.lastResult : null;
  const resultSig =
    lastResult && lastResult.doorId
      ? `${lastResult.doorId}|${Number(lastResult.stepIndex) || 0}|${Number(lastResult.at) || 0}|${lastResult.correct ? 1 : 0}`
      : "";
  const resultSeenRef = useRef({ sig: "", firstAt: 0, stale: false });
  if (resultSig && resultSeenRef.current.sig !== resultSig) {
    const at = Number(lastResult.at) || 0;
    const delta = at ? now - at : 0;
    const stale = at > 0 && delta > RESULT_HOLD_MS && delta < 10 * 60 * 1000;
    resultSeenRef.current = { sig: resultSig, firstAt: Date.now(), stale };
  }
  const resultAge = resultSig ? Date.now() - resultSeenRef.current.firstAt : Infinity;
  const resultFresh = Boolean(resultSig) && !resultSeenRef.current.stale && resultAge >= 0 && resultAge < RESULT_HOLD_MS;
  // 오답 결과(lastResult)가 먼저 도착하고 잠금 시각(lockedUntil)이 아직 따라오지 않은 순간에도
  // "오답 · 1.5초 잠금"을 그대로 보여 준다 — 남은 잠금은 결과 창의 남은 시간으로 채운다.
  const resultWrongLockLeft = resultFresh && lastResult && lastResult.correct === false ? Math.max(0, RESULT_HOLD_MS - resultAge) : 0;
  const lockLeft = Math.max(lockLeftRaw, resultWrongLockLeft);
  // lastResult 가 없는 예전 기록용 안전망 — 문 연 시각이 1.5초 안이면 정답으로 본다.
  const freshCorrect = !escaped && lockLeft <= 0 && lastDoorAt > 0 && now - lastDoorAt < FRESH_MS;

  const resultDoorIndex = lastResult?.doorId ? Number(String(lastResult.doorId).replace(/[^0-9]/g, "")) - 1 : -1;
  const resultQuestion = resultFresh && resultDoorIndex >= 0 ? questionSet[resultDoorIndex] || null : null;
  const resultMission = useMemo(() => missionOf(resultQuestion), [resultQuestion]);
  const resultStepIndex = lastResult ? Math.max(0, Number(lastResult.stepIndex) || 0) : 0;
  const resultSteps = resultMission?.steps || [];
  const resultStep = resultSteps.length ? resultSteps[Math.min(resultStepIndex, resultSteps.length - 1)] : null;
  const showResult = resultFresh && Boolean(resultQuestion) && Boolean(resultStep);

  // 결과가 떠 있는 1.5초 동안은 "그 문제"를 그대로 보여 준다 —
  // 정답이면 문이 이미 열려 activeDoor 가 비고, 보스 문이면 다음 단계로 넘어가 있으므로
  // lastResult 에 적힌 문·단계를 기준으로 그린다.
  const viewDoorId = showResult ? String(lastResult.doorId) : doorId;
  const viewQuestion = showResult ? resultQuestion : question;
  const viewMission = showResult ? resultMission : mission;
  const viewStepIndex = showResult ? Math.min(resultStepIndex, Math.max(0, resultSteps.length - 1)) : stepIndex;
  const viewStep = showResult ? resultStep : step;
  const tier = ESCAPE_TIERS[viewQuestion?.tier] || ESCAPE_TIERS.normal;

  // ── 실시간 입력(draft) — 지금 보고 있는 문제·단계와 맞을 때만 보여 준다 ──
  const rawDraft = player?.draft && typeof player.draft === "object" ? player.draft : null;
  const draft =
    !showResult && rawDraft?.kind && rawDraft.doorId === viewDoorId && (Number(rawDraft.stepIndex) || 0) === viewStepIndex
      ? rawDraft
      : null;
  const shownInput = showResult
    ? {
        kind: lastResult.kind || viewStep?.kind || "choice",
        text: String(lastResult.text || ""),
        picks: Array.isArray(lastResult.picks) ? lastResult.picks : [],
        choice: Number.isFinite(Number(lastResult.choice)) ? Number(lastResult.choice) : -1,
      }
    : draft
      ? {
          kind: draft.kind,
          text: String(draft.text || ""),
          picks: Array.isArray(draft.picks) ? draft.picks : [],
          choice: Number.isFinite(Number(draft.choice)) ? Number(draft.choice) : -1,
        }
      : null;

  // 방이 아직 시작 전(대기실)인지 — 이때 미로는 열려 있지 않으므로 "미로를 달리는 중"이 아니라 대기실로 보여 준다.
  const roomStatus = String(room?.status || "waiting");
  const startedAtMs = Number(room?.startedAt) || 0;
  const roomStarted =
    roomStatus === "live" ||
    roomStatus === "playing" ||
    (roomStatus === "countdown" && startedAtMs > 0 && now >= startedAtMs) ||
    escaped ||
    Boolean(doorId) ||
    lastDoorAt > 0 ||
    Number(player?.doors) > 0;

  const state = !player
    ? "waiting"
    : escaped
      ? "escaped"
      : lockLeft > 0
        ? "wrong"
        : showResult
          ? lastResult.correct
            ? "correct"
            : "wrong"
          : viewDoorId && viewStep
            ? "solving"
            : freshCorrect
              ? "correct"
              : !roomStarted
                ? "lobby"
                : "exploring";

  const badge = MISSION_BADGES[viewMission?.kind === "boss" ? "boss" : viewMission?.kind || "choice"] || MISSION_BADGES.choice;

  return (
    <div
      data-escape-question-player={player?.uid || ""}
      data-escape-question-door={viewDoorId || ""}
      data-escape-question-state={state}
      data-escape-question-result={showResult ? (lastResult.correct ? "correct" : "wrong") : ""}
      className={`relative flex h-full min-h-0 flex-col overflow-hidden transition-[box-shadow,border-color,background] duration-150 ${
        CARD_TONE[state] || "bt-gold"
      }`}
    >
      {/* 패널 머리 — 누구의 어떤 문제인지 */}
      <div className="relative flex h-[58px] shrink-0 items-center gap-2.5 border-b border-amber-200/20 px-3.5">
        <span className="shrink-0 rounded-md border border-cyan-400/50 bg-cyan-500/15 px-2 py-1 font-display text-[10.5px] font-bold tracking-[0.14em] text-cyan-100">
          {ko ? "지금 푸는 문제" : "LIVE QUESTION"}
        </span>
        <p data-no-i18n className="min-w-0 flex-1 truncate font-display text-[23px] font-black leading-none text-white">
          {player?.name || (ko ? "선수 대기" : "Waiting")}
        </p>
        {escapeTeamOf(player) ? (
          <span
            className="shrink-0 rounded-md px-2 py-1 font-display text-[11px] font-bold leading-none"
            style={{ background: ESCAPE_TEAMS[escapeTeamOf(player)].soft, color: ESCAPE_TEAMS[escapeTeamOf(player)].color }}
          >
            {ESCAPE_TEAMS[escapeTeamOf(player)].icon} {ko ? ESCAPE_TEAMS[escapeTeamOf(player)].ko : ESCAPE_TEAMS[escapeTeamOf(player)].en}
          </span>
        ) : null}
        <span
          data-escape-question-badge
          className={`shrink-0 rounded-full border px-2.5 py-1 font-display text-[11.5px] font-bold ${STATE_TONE[state]}`}
        >
          {ko ? STATE_TEXT[state].ko : STATE_TEXT[state].en}
        </span>
        <span className="shrink-0 font-display text-[13px] tabular-nums text-slate-400">
          {doors}
          <span className="text-slate-600"> / {ESCAPE_DOORS}</span>
        </span>
      </div>

      {/* 문제 본문 */}
      <div className="relative flex min-h-0 flex-1 flex-col gap-2.5 px-3.5 py-3">
        {!player ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
            <DoorOpen className="h-9 w-9 text-amber-200/60" />
            <p className="font-display text-[17px] font-bold text-white">
              {ko ? "아래 실시간 순위에서 선수를 눌러 주세요" : "Pick a player in the ranking below"}
            </p>
            <p className="text-[13px] text-slate-400">
              {ko ? "그 선수가 지금 푸는 문제가 이 화면에 그대로 뜹니다." : "Their live question shows up here."}
            </p>
          </div>
        ) : state === "escaped" ? (
          <div className="relative flex h-full flex-col items-center justify-center gap-2 text-center">
            <p className="text-[44px] leading-none">🎉</p>
            <p data-no-i18n className="font-display text-[26px] font-black text-white">{player.name}</p>
            <p className="font-display text-[15px] font-bold text-emerald-200">{ko ? "탈출 완료! 수고했어요" : "ESCAPED!"}</p>
            <div className="mt-1 grid w-full max-w-[520px] grid-cols-3 gap-2">
              {[
                { label: ko ? "기록" : "Time", value: formatEscapeTime(player.escapedMs) },
                { label: ko ? "문" : "Doors", value: `${doors}/${ESCAPE_DOORS}` },
                { label: ko ? "오답" : "Misses", value: Number(player.penalties) || 0 },
              ].map((item) => (
                <div key={item.label} className="bt-gold-soft px-2 py-2">
                  <p className="font-display text-[10px] uppercase tracking-[0.12em] text-slate-400">{item.label}</p>
                  <p className="font-display text-[19px] font-bold tabular-nums text-white">{item.value}</p>
                </div>
              ))}
            </div>
          </div>
        ) : state === "lobby" ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
            <p className="text-[40px] leading-none">⏳</p>
            <p className="font-display text-[23px] font-black text-white">
              {ko ? "대기실 · 경기 시작을 기다리는 중" : "Lobby · waiting for the start"}
            </p>
            <p data-no-i18n className="text-[13.5px] text-slate-400">
              {player?.name || (ko ? "선수" : "Player")}
              {ko ? " 님은 대기실에 있습니다. 방장이 시작하면 미로가 열리고, 문에 닿는 순간 문제가 이 화면에 뜹니다." : " is in the lobby. When the host starts, the maze opens and questions appear here."}
            </p>
            <div className="mt-1 inline-flex items-center gap-2 rounded-xl border border-emerald-300/30 bg-emerald-400/[0.08] px-3 py-2">
              <Timer className="h-4 w-4 shrink-0 text-emerald-200" />
              <span className="font-display text-[12.5px] font-bold text-emerald-100">
                {roomStatus === "countdown" ? (ko ? "곧 출발합니다" : "Starting soon") : ko ? "아직 시작 전" : "Not started yet"}
              </span>
              <span className="font-display text-[11.5px] text-slate-400">{ko ? `문 ${doors}/${ESCAPE_DOORS}` : `${doors}/${ESCAPE_DOORS}`}</span>
            </div>
          </div>
        ) : state === "exploring" ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
            <p className="text-[40px] leading-none">🏃</p>
            <p className="font-display text-[21px] font-black text-white">{ko ? "미로를 달리는 중" : "Running the maze"}</p>
            <p className="text-[13px] text-slate-400">
              {ko ? "문에 닿는 순간 문제가 이 화면에 뜹니다." : "The question appears the moment they reach a door."}
            </p>
            {nearest ? (
              <div className="mt-1 inline-flex flex-wrap items-center justify-center gap-2 rounded-xl border border-amber-200/30 bg-amber-300/[0.08] px-3 py-2">
                <DoorOpen className="h-4 w-4 shrink-0 text-amber-200" />
                <span className="font-display text-[12.5px] font-bold text-amber-100">
                  {ko ? "가장 가까운 문" : "Nearest door"} · <span data-no-i18n>{nearest.door.id}</span>
                </span>
                <span
                  className="rounded px-1.5 py-0.5 font-display text-[11px] font-bold leading-none"
                  style={{ background: nearestTier.soft, color: nearestTier.color }}
                >
                  {nearestTier.ko}
                </span>
                <span className="font-display text-[11.5px] tabular-nums text-slate-300">
                  {nearest.dist}
                  {ko ? "칸 앞" : " tiles away"}
                </span>
              </div>
            ) : (
              <p className="text-[12px] text-slate-500">
                {ko ? "선수 위치를 기다리는 중입니다 — 곧 문제가 뜹니다." : "Waiting for the player's position — the question follows."}
              </p>
            )}
          </div>
        ) : viewDoorId && viewStep ? (
          <>
            {/* 등급 · 미션 종류 · 문 번호 */}
            <div className="flex shrink-0 items-center gap-2">
              <span
                className="rounded-md px-2 py-1 font-display text-[11.5px] font-bold leading-none"
                style={{ background: tier.soft, color: tier.color }}
              >
                {tier.ko}
              </span>
              <span className="rounded-md border border-white/15 bg-white/[0.05] px-2 py-1 font-display text-[11.5px] font-bold leading-none text-slate-200">
                {badge.icon} {viewMission.kind === "boss" ? (ko ? "보스 미션" : "Boss mission") : ko ? badge.ko : badge.en}
              </span>
              <span className="rounded-md border border-amber-200/25 bg-black/35 px-2 py-1 font-display text-[11.5px] font-bold leading-none tracking-[0.08em] text-amber-100">
                {viewDoorId}
              </span>
              {viewMission.kind === "boss" ? (
                <span className="ml-auto inline-flex items-center gap-2">
                  <span className="flex gap-1">
                    {Array.from({ length: viewMission.need }).map((_, segment) => (
                      <span
                        key={segment}
                        className="h-1.5 w-6 rounded-full"
                        style={{ background: segment <= viewStepIndex ? "#fbbf24" : "rgba(255,255,255,0.16)" }}
                      />
                    ))}
                  </span>
                  <span className="font-display text-[12px] font-bold tabular-nums text-amber-100">
                    {viewStepIndex + 1}/{viewMission.need}
                  </span>
                </span>
              ) : null}
            </div>

            {/* 문제 문장 — 4지선다는 보기 카드 안에서 함께 가운데로 모아 띄운다. */}
            {viewStep.prompt && viewStep.kind !== "typing" && viewStep.kind !== "choice" ? (
              <p data-no-i18n className="shrink-0 text-[26px] font-bold leading-snug text-white">
                {viewStep.prompt}
              </p>
            ) : null}

            <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
              <StepBody step={viewStep} ko={ko} mission={viewMission} input={shownInput} state={state} />
            </div>
          </>
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
            <p className="text-[34px] leading-none">⌛</p>
            <p className="font-display text-[18px] font-bold text-white">{ko ? "문제를 준비하는 중" : "Preparing a question"}</p>
            <p className="text-[12.5px] text-slate-400">{ko ? "곧 이 화면에 문제가 뜹니다." : "The question will appear here."}</p>
          </div>
        )}
      </div>

      <FeedbackStrip state={state} player={player} now={now} ko={ko} doors={doors} nearest={nearest} doorId={viewDoorId} lockLeft={lockLeft} />
    </div>
  );
}
