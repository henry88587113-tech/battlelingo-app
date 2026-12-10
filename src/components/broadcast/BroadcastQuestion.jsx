import { useEffect, useState } from "react";
import { Headphones } from "lucide-react";
import BroadcastTimer from "./BroadcastTimer";

const LETTERS = ["A", "B", "C", "D"];

function Waveform({ className = "h-14" }) {
  return (
    <div className={`flex items-end gap-1.5 ${className}`}>
      {Array.from({ length: 26 }).map((_, index) => (
        <span
          key={index}
          className="w-1.5 animate-pulse rounded-full bg-cyan-300/80"
          style={{ height: `${24 + ((index * 37) % 74)}%`, animationDelay: `${index * 80}ms` }}
        />
      ))}
    </div>
  );
}

export default function BroadcastQuestion({ model }) {
  const [clockNow, setClockNow] = useState(() => Date.now());
  const listen = model.family === "listen";
  const options = (model.question?.options || []).slice(0, 4);
  const tokens = model.question?.tokens || [];
  const isInput = options.length === 0 && (model.family === "type" || model.gameId === "listening-dictation");
  const promptText = model.question?.prompt || "문제를 준비 중입니다.";
  const statusText = listen ? "지금, 문제가 재생되고 있습니다..." : "정답을 입력하고 있어요...";

  // 남은 시간은 방장이 시작한 공유 종료 시각에서 100ms마다 다시 계산한다.
  useEffect(() => {
    if (!model.timerEndsAt) return undefined;
    const timer = setInterval(() => setClockNow(Date.now()), 100);
    return () => clearInterval(timer);
  }, [model.timerEndsAt]);

  const duration = model.game?.duration || 60;
  const seconds = model.timerEndsAt ? Math.max(0, Math.ceil((model.timerEndsAt - clockNow) / 1000)) : duration;
  const span = duration;
  const clock = `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
  const progress = Math.round((model.questionNo / model.questionTotal) * 100);

  return (
    <div className="flex min-h-0 gap-3">
      <div className="flex min-h-0 min-w-0 flex-1 flex-col rounded-2xl border border-cyan-400/20 bg-[rgba(10,18,40,0.85)] p-3.5 shadow-[0_0_50px_-26px_rgba(34,211,238,0.9)]">
        <div className="flex shrink-0 items-center justify-between">
          <span className="rounded-full border border-cyan-400/40 bg-cyan-400/10 px-4 py-1 font-display text-[16px] font-bold text-cyan-200">
            Q {model.questionNo} / {model.questionTotal}
          </span>
          {listen && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.05] px-4 py-1 font-display text-[15px] text-slate-300">
              <Headphones className="h-4 w-4 text-cyan-300" /> 듣기 문제
            </span>
          )}
        </div>

        <div className="mt-3 flex min-h-0 flex-1 flex-col rounded-xl border border-white/10 bg-black/25 p-4">
          {options.length > 0 ? (
            <>
              <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-cyan-400/40 bg-cyan-400/10 text-cyan-300 shadow-[0_0_28px_-10px_rgba(34,211,238,0.95)]">
                  <Headphones className="h-5 w-5" />
                </span>
                {listen && <Waveform />}
                <p className="line-clamp-3 text-center text-[20px] font-bold leading-snug text-cyan-100/90">
                  {listen ? statusText : promptText}
                </p>
              </div>

              <div className="grid shrink-0 grid-cols-2 gap-2.5">
                {options.map((option, index) => (
                  <div
                    key={`${option}-${index}`}
                    className="flex h-[56px] items-center gap-3 rounded-xl border border-white/12 bg-gradient-to-r from-[#0b1330] to-[#0a1a3a] px-4 text-slate-100"
                  >
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-white/20 bg-black/40 font-display text-[13px] font-bold">
                      {LETTERS[index]}
                    </span>
                    <span className="line-clamp-1 text-[17px] font-medium">{option}</span>
                  </div>
                ))}
              </div>
            </>
          ) : isInput ? (
            <div className="flex min-h-0 flex-1 flex-col">
              <div className="flex shrink-0 flex-col items-center gap-2">
                <span className="grid h-10 w-10 place-items-center rounded-full border border-cyan-400/40 bg-cyan-400/10 text-cyan-300">
                  <Headphones className="h-4 w-4" />
                </span>
                {listen && <Waveform className="h-9" />}
                <p className="text-[14px] text-cyan-200/80">{statusText}</p>
              </div>

              <div className="flex min-h-0 flex-1 flex-col justify-center">
                <p className="line-clamp-2 text-center text-[20px] font-bold leading-snug text-white">{promptText}</p>

                <div className="mt-3 flex h-[72px] items-center justify-between rounded-xl border border-cyan-400/35 bg-black/40 px-4">
                  <span className="flex items-center text-[18px] text-slate-500">
                    정답을 입력하세요
                    <span className="ml-1 inline-block h-6 w-px animate-pulse bg-cyan-300" />
                  </span>
                  <span className="rounded-full border border-cyan-400/30 bg-cyan-400/10 px-2.5 py-0.5 font-display text-[11px] text-cyan-200">
                    입력 중
                  </span>
                </div>

                <p className="mt-2 line-clamp-1 text-[12px] text-slate-500">
                  힌트 · {model.question?.hint || "문장의 흐름을 떠올려 보세요."}
                </p>
              </div>
            </div>
          ) : (
            <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-4">
              <span className="grid h-11 w-11 place-items-center rounded-full border border-cyan-400/40 bg-cyan-400/10 text-cyan-300">
                <Headphones className="h-5 w-5" />
              </span>
              <p className="line-clamp-3 text-center text-[20px] font-bold leading-snug text-white">{promptText}</p>
              {tokens.length > 0 && (
                <div className="flex flex-wrap justify-center gap-2">
                  {tokens.map((token, index) => (
                    <span
                      key={`${token}-${index}`}
                      className="rounded-lg border border-cyan-400/30 bg-cyan-400/10 px-3 py-1.5 text-[15px] font-medium text-cyan-100"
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

      <BroadcastTimer
        clock={clock}
        ratio={Math.max(0, Math.min(1, seconds / span))}
        progress={progress}
        round={model.questionNo}
        total={model.questionTotal}
      />
    </div>
  );
}