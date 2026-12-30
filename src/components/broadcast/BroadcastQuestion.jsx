import { useEffect, useState } from "react";
import { Headphones, Lightbulb } from "lucide-react";
import BroadcastTimer from "./BroadcastTimer";
import { gameNameIn } from "@/lib/broadcastGold";
import { useLang } from "@/lib/utils";

const LETTERS = ["A", "B", "C", "D"];

function Waveform({ className = "h-10" }) {
  return (
    <div className={`flex items-end gap-1.5 ${className}`}>
      {Array.from({ length: 22 }).map((_, index) => (
        <span
          key={index}
          className="w-1.5 animate-pulse rounded-full bg-amber-200/80"
          style={{ height: `${24 + ((index * 37) % 74)}%`, animationDelay: `${index * 80}ms` }}
        />
      ))}
    </div>
  );
}

export default function BroadcastQuestion({ model }) {
  const [clockNow, setClockNow] = useState(() => Date.now());
  const [uiLang] = useLang();
  const en = model.language === "en" || uiLang === "en";
  const listen = model.family === "listen";
  const options = (model.question?.options || (model.demo ? model.question?.choices : []) || []).slice(0, 4);
  const tokens = model.question?.tokens || [];
  const isInput = options.length === 0 && (model.family === "type" || model.gameId === "listening-dictation");
  // 2026-12-24 (#7b): 경기 중 문제가 비어 있으면 "준비 중" + 자동 재시도 중임을 보여 준다.
  const promptText =
    model.question?.prompt ||
    (model.questionPending
      ? en
        ? "Loading the question… retrying automatically."
        : "문제를 불러오는 중… 자동으로 다시 시도하고 있습니다."
      : en
        ? "Preparing the question…"
        : "문제를 준비 중입니다.");
  const statusText = listen
    ? en
      ? "Now playing the question…"
      : "지금, 문제가 재생되고 있습니다..."
    : en
      ? "Typing your answer…"
      : "정답을 입력하고 있어요...";
  const gameName = gameNameIn(model.gameId, model.tickerLang || model.language || "ko") || model.gameName || model.game?.ko || "";

  // 남은 시간은 방장이 시작한 공유 종료 시각에서 100ms마다 다시 계산한다.
  useEffect(() => {
    if (!model.timerEndsAt) return undefined;
    const timer = setInterval(() => setClockNow(Date.now()), 100);
    return () => clearInterval(timer);
  }, [model.timerEndsAt]);

  const duration = model.game?.duration || 60;
  const seconds = model.timerEndsAt ? Math.max(0, Math.ceil((model.timerEndsAt - clockNow) / 1000)) : duration;
  // 2026-12-22: 타이머가 00:00 에 멈췄는데 경기가 안 끝난 유예 구간 — 00:00 대신 "정산 유예 중"을 밝힌다.
  const overtime = Boolean(model.timerEndsAt) && seconds <= 0 && !model.finished;
  const clock = `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
  const progress = Math.round((model.questionNo / Math.max(1, model.questionTotal)) * 100);
  const hint = String(model.question?.hint || "").trim();

  return (
    <div className="flex min-h-0 flex-1 gap-3">
      <div className="bt-gold relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden p-3">
        {/* 3D 글로우 문제 무대 */}
        <div className="pointer-events-none absolute inset-0 bt-stage" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[46%] bt-floor opacity-50" />
        <div className="pointer-events-none absolute bottom-[18%] left-1/2 h-[54%] w-[86%] -translate-x-1/2 rounded-[50%] border border-amber-200/20 bg-[radial-gradient(ellipse_at_center,rgba(246,222,148,0.1),transparent_66%)]" />
        <div className="pointer-events-none absolute bottom-[15%] left-1/2 h-[36%] w-[54%] -translate-x-1/2 rounded-[50%] border-t border-amber-100/25 shadow-[0_-14px_50px_-24px_rgba(246,222,148,0.9)]" />

        <div className="relative flex shrink-0 items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span className="shrink-0 rounded-md border border-amber-200/45 bg-amber-200/10 px-2.5 py-1 font-display text-[12px] font-bold tracking-[0.04em] text-amber-100">
              {en ? `Question ${model.questionNo}` : `문제 ${model.questionNo}`}
            </span>
            <span data-no-i18n className="min-w-0 truncate font-display text-[12px] tracking-[0.1em] text-slate-300/80">
              {gameName}
            </span>
            {listen && (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-cyan-400/30 bg-cyan-400/10 px-2 py-0.5 text-[11px] text-cyan-100">
                <Headphones className="h-3 w-3" /> {en ? "Listening" : "듣기"}
              </span>
            )}
            {/* 2026-12-30 (R16-1 P2⑦): relay5 는 선수마다 라운드가 달라 상단 문제가 "가장 앞선 선수(선두) 스냅샷"이다 —
                아래 선수 카드 4장과 혼동하지 않도록 기준 라운드를 배지로 밝힌다. */}
            {model.questionBasis?.round > 0 && (
              <span
                data-testid="question-basis-badge"
                className="shrink-0 rounded-md border border-sky-400/40 bg-sky-400/10 px-2 py-0.5 font-display text-[11px] font-semibold text-sky-100"
              >
                {en ? `Leader (R${model.questionBasis.round})` : `선두(R${model.questionBasis.round}) 기준`}
              </span>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <span className="rounded-md border border-white/12 bg-black/40 px-2 py-0.5 font-display text-[10.5px] text-slate-300">
              {en ? "Submitted" : "제출"} <b className="text-white">{model.submittedCount}</b> / {(model.red?.players || []).length + (model.blue?.players || []).length}
            </span>
            <span className="rounded-md border border-amber-200/30 bg-amber-200/10 px-2 py-0.5 font-display text-[10.5px] font-bold tracking-[0.1em] text-amber-100/90">
              10 P
            </span>
          </div>
        </div>

        <div className="relative mt-2 flex min-h-0 flex-1 flex-col">
          {options.length > 0 ? (
            <>
              <div className="relative flex min-h-0 flex-1 items-center justify-center px-2">
                <div className="relative w-full rounded-xl border border-amber-200/35 bg-[linear-gradient(165deg,rgba(10,17,36,0.94),rgba(5,9,20,0.96))] px-5 py-4 shadow-[0_30px_80px_-40px_rgba(0,0,0,1),inset_0_1px_0_rgba(255,241,196,0.12)]">
                  <span className="absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-amber-100/60 to-transparent" />
                  {listen && (
                    <div className="mb-2 flex items-center justify-center gap-3">
                      <span className="grid h-7 w-7 place-items-center rounded-full border border-amber-200/45 bg-amber-200/10 text-amber-100">
                        <Headphones className="h-3.5 w-3.5" />
                      </span>
                      <Waveform className="h-7" />
                    </div>
                  )}
                  <p
                    data-no-i18n
                    className="line-clamp-2 text-center text-[24px] font-bold leading-snug text-white [text-shadow:0_0_26px_rgba(246,222,148,0.25)]"
                  >
                    {listen ? statusText : promptText}
                  </p>
                  {tokens.length > 0 && !listen && (
                    <div className="mt-2 flex flex-wrap justify-center gap-1.5">
                      {tokens.slice(0, 8).map((token, index) => (
                        <span
                          key={`${token}-${index}`}
                          data-no-i18n
                          className="rounded-md border border-amber-200/30 bg-amber-200/10 px-2 py-0.5 text-[13px] font-medium text-amber-50"
                        >
                          {token}
                        </span>
                      ))}
                    </div>
                  )}
                  <span className="absolute inset-x-6 bottom-0 h-px bg-gradient-to-r from-transparent via-amber-100/25 to-transparent" />
                </div>

                {hint && (
                  <div className="absolute -left-1 bottom-1 flex max-w-[46%] items-start gap-2 rounded-xl border border-amber-200/25 bg-black/55 px-2.5 py-1.5">
                    <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full border border-amber-200/40 bg-amber-200/10 text-amber-100">
                      <Lightbulb className="h-3.5 w-3.5" />
                    </span>
                    <p data-no-i18n className="line-clamp-2 text-[11.5px] leading-snug text-amber-50/80">
                      {hint}
                    </p>
                  </div>
                )}
              </div>

              <div className="mt-2 grid shrink-0 grid-cols-2 gap-2">
                {options.map((option, index) => (
                  <div
                    key={`${option}-${index}`}
                    className="flex h-[50px] items-center gap-2.5 rounded-lg border border-amber-200/22 bg-[linear-gradient(105deg,rgba(16,25,48,0.96),rgba(7,12,26,0.94))] px-3 text-slate-100 shadow-[inset_0_1px_0_rgba(255,241,196,0.07)]"
                  >
                    <span data-no-i18n className="grid h-6 w-6 shrink-0 place-items-center rounded-md border border-amber-200/40 bg-amber-200/10 font-display text-[12px] font-bold text-amber-100">
                      {LETTERS[index]}
                    </span>
                    <span data-no-i18n className="line-clamp-1 text-[16px] font-medium">
                      {option}
                    </span>
                  </div>
                ))}
              </div>
            </>
          ) : isInput ? (
            <div className="flex min-h-0 flex-1 flex-col">
              <div className="flex shrink-0 flex-col items-center gap-1.5">
                <span className="grid h-8 w-8 place-items-center rounded-full border border-amber-200/40 bg-amber-200/10 text-amber-100">
                  <Headphones className="h-4 w-4" />
                </span>
                {listen && <Waveform className="h-7" />}
                <p className="text-[12px] text-amber-100/70">{statusText}</p>
              </div>

              <div className="flex min-h-0 flex-1 flex-col justify-center">
                <p data-no-i18n className="line-clamp-2 text-center text-[20px] font-bold leading-snug text-white">
                  {promptText}
                </p>
                <div className="mt-2 flex h-[56px] items-center justify-between rounded-xl border border-amber-200/35 bg-black/45 px-4">
                  <span className="flex items-center text-[16px] text-slate-500">
                    {en ? "Type your answer" : "정답을 입력하세요"}
                    <span className="ml-1 inline-block h-5 w-px animate-pulse bg-amber-200" />
                  </span>
                  <span className="rounded-full border border-amber-200/30 bg-amber-200/10 px-2.5 py-0.5 font-display text-[10px] text-amber-100">
                    {en ? "Typing" : "입력 중"}
                  </span>
                </div>
                {hint && (
                  <p data-no-i18n className="mt-1.5 line-clamp-1 text-[11.5px] text-amber-100/60">
                    {en ? (hint.startsWith("Hint") ? hint : `Hint · ${hint}`) : `힌트 · ${hint}`}
                  </p>
                )}
              </div>
            </div>
          ) : (
            <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3">
              <span className="grid h-9 w-9 place-items-center rounded-full border border-amber-200/40 bg-amber-200/10 text-amber-100">
                <Headphones className="h-4 w-4" />
              </span>
              <p data-no-i18n className="line-clamp-3 text-center text-[22px] font-bold leading-snug text-white">
                {promptText}
              </p>
              {tokens.length > 0 && (
                <div className="flex flex-wrap justify-center gap-2">
                  {tokens.slice(0, 8).map((token, index) => (
                    <span
                      key={`${token}-${index}`}
                      className="rounded-lg border border-amber-200/30 bg-amber-200/10 px-3 py-1.5 text-[15px] font-medium text-amber-50"
                    >
                      {token}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <BroadcastTimer clock={clock} ratio={seconds / Math.max(1, duration)} progress={progress} round={model.questionNo} total={model.questionTotal} en={en} overtime={overtime} />
    </div>
  );
}
