import { Check, X } from "lucide-react";
import ProfileAvatar from "@/components/profile/ProfileAvatar";
import { CountryFlag } from "@/components/profile/CountryFlag";

const CARD_WIDTH = 220;
const CARD_HEIGHT = 320;

const LABEL = {
  waiting: "대기 중",
  ready: "준비 완료",
  select: "답 선택 중...",
  listen: "듣는 중...",
  done: "제출 완료",
  finished: "경기 종료",
};

// 선수가 실제로 풀고 있는 화면을 그대로 축소해 보여 준다.
function MiniScreen({ view, red }) {
  const total = Number(view.totalQuestions) || 0;
  const index = Math.max(0, Number(view.questionIndex) || 0);
  const result = view.lastResult;
  const progress = total ? Math.min(100, Math.round(((index + (result ? 1 : 0)) / total) * 100)) : 0;
  const options = (view.options || []).slice(0, 4);
  const typed = String(view.currentInput || "");
  const accent = red
    ? "border-rose-400/50 bg-rose-500/15 text-rose-100"
    : "border-cyan-400/50 bg-cyan-400/15 text-cyan-100";

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-1 p-2">
      <div className="flex shrink-0 items-center justify-between font-display text-[11px]">
        <span className={red ? "text-rose-300" : "text-cyan-300"}>
          Q{index + 1}
          {total ? `/${total}` : ""}
        </span>
        <span className={view.gameId === "typing" ? "hidden" : "text-slate-400"}>{Number(view.combo) || 0} 콤보</span>
      </div>

      <div className="h-1 shrink-0 overflow-hidden rounded-full bg-white/10">
        <span
          className={red ? "block h-full rounded-full bg-rose-400 transition-all duration-500" : "block h-full rounded-full bg-cyan-400 transition-all duration-500"}
          style={{ width: progress + "%" }}
        />
      </div>

      <p className="line-clamp-2 shrink-0 text-[12px] leading-snug text-slate-100">
        {view.prompt || "문제를 준비 중입니다."}
      </p>

      {options.length > 0 && (
        <div className="flex min-h-0 flex-col gap-1">
          {options.map((option, i) => {
            const active = Boolean(view.selectedOption) && option === view.selectedOption;
            const good = active && result === "correct";
            const bad = active && result === "wrong";
            const cls = good
              ? "border-emerald-400/70 bg-emerald-400/20 text-emerald-100"
              : bad
                ? "border-rose-400/70 bg-rose-500/25 text-rose-100"
                : active
                  ? accent
                  : "border-white/10 bg-white/[0.03] text-slate-300";
            return (
              <span
                key={option + i}
                className={"flex items-center gap-1 rounded-md border px-1.5 py-[2px] text-[11px] " + cls}
              >
                <span className="min-w-0 flex-1 truncate">{option}</span>
                {good && <Check className="h-2.5 w-2.5 shrink-0" />}
                {bad && <X className="h-2.5 w-2.5 shrink-0" />}
              </span>
            );
          })}
        </div>
      )}

      {(typed || options.length === 0) && (
        <div className="mt-auto flex items-center gap-1 rounded-md border border-white/10 bg-black/40 px-1.5 py-1 text-[11px] text-white">
          <span className={`min-w-0 flex-1 truncate ${typed ? "" : "text-slate-500"}`}>{typed || "입력 중…"}</span>
          <span className={`inline-block h-3 w-px shrink-0 animate-pulse ${red ? "bg-rose-300" : "bg-cyan-300"}`} />
        </div>
      )}

      <div className="flex shrink-0 items-center justify-between text-[11px]">
        {result === "correct" ? (
          <span className="font-semibold text-emerald-300">✓ 정답</span>
        ) : result === "wrong" ? (
          <span className="font-semibold text-rose-300">✗ 오답</span>
        ) : (
          <span className="text-slate-500">플레이 중</span>
        )}
        <span className="font-display font-bold tabular-nums text-white">
          {(Number(view.score) || 0).toLocaleString("en-US")}
        </span>
      </div>
    </div>
  );
}

function PhoneCard({ player, model, status }) {
  const red = player.side === "red";
  const finished = status === "finished";
  const Icon = model.game.icon;
  // 대기실(대기·카운트다운)에서는 준비 상태를 배지로 보여 준다.
  const lobbyPhase =
    !finished && (model.room?.status === "waiting" || model.room?.status === "countdown");

  return (
    <div
      className={`relative flex flex-col overflow-hidden rounded-[24px] border-2 bg-[#070c1e] ${
        red
          ? "border-rose-500/55 shadow-[0_0_38px_-14px_rgba(255,30,66,0.95)]"
          : "border-cyan-400/55 shadow-[0_0_38px_-14px_rgba(0,204,255,0.95)]"
      }`}
      style={{ width: CARD_WIDTH, height: CARD_HEIGHT }}
    >
      <div className="mx-auto mt-2 h-1.5 w-16 shrink-0 rounded-full bg-white/15" />

      <div className="mt-2 flex shrink-0 items-center justify-between px-3">
        <span className={`font-display text-[12px] font-bold tracking-[0.12em] ${red ? "text-rose-300" : "text-cyan-300"}`}>
          {red ? "RED" : "BLUE"} P{player.slot + 1}
        </span>
        {finished ? (
          <span className="inline-flex items-center gap-1 font-display text-[11px] text-amber-300">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-300" /> 종료
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 font-display text-[11px] text-emerald-300">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" /> LIVE
          </span>
        )}
      </div>

      <div className="mt-1.5 flex shrink-0 items-center gap-1.5 px-3">
        {player.photo && (
          <ProfileAvatar
            name={player.name}
            photo={player.photo}
            className="h-[18px] w-[18px]"
            textClassName="text-[9px]"
          />
        )}
        {!player.empty && <CountryFlag code={player.country} className="h-3.5 w-5" />}
        <span className={`truncate text-[16px] font-semibold ${player.empty ? "text-slate-500" : "text-white"}`}>
          {player.empty ? "빈 슬롯" : player.name}
        </span>
      </div>

      {lobbyPhase && !player.empty && (
        <div className="mt-1 flex shrink-0 items-center px-3">
          <span
            className={`rounded-full border px-1.5 py-0.5 font-display text-[11px] tracking-[0.08em] ${
              player.ready
                ? "border-emerald-400/40 bg-emerald-400/10 text-emerald-300"
                : "border-white/10 bg-white/[0.04] text-slate-400"
            }`}
          >
            {player.ready ? "✓ 준비 완료" : "대기 중"}
          </span>
        </div>
      )}

      <div className="mt-1.5 flex shrink-0 items-center gap-1.5 px-3 text-[12px] text-slate-400">
        <Icon className="h-3.5 w-3.5 shrink-0" />
        <span className="truncate">
          {model.game.ko} Q{model.questionNo}/{model.questionTotal}
        </span>
        <span className="ml-auto shrink-0 font-display text-[13px] font-bold tabular-nums text-white">
          {(player.score || 0).toLocaleString("en-US")}
        </span>
      </div>

      <div
        className={`mx-3 mt-2 flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-white/[0.07] bg-gradient-to-b ${
          red ? "from-rose-500/[0.09] to-black/40" : "from-cyan-500/[0.09] to-black/40"
        }`}
      >
        {player.liveView ? (
          <MiniScreen view={player.liveView} red={red} />
        ) : (
          <div className="flex flex-1 items-center justify-center px-2">
            <p className={`text-center text-[12px] ${finished ? "font-semibold text-amber-200" : "text-slate-400"}`}>
              {LABEL[status] || "선택 중..."}
            </p>
          </div>
        )}
      </div>

      <div className="mt-auto shrink-0 px-3 pb-3">
        <div
          className={`flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-[13px] font-medium ${
            finished
              ? "bg-amber-400/12 text-amber-200"
              : status === "done"
                ? "bg-emerald-400/15 text-emerald-200"
                : red
                  ? "bg-rose-500/10 text-rose-200"
                  : "bg-cyan-400/10 text-cyan-200"
          }`}
        >
          {status === "done" && <Check className="h-4 w-4" />}
          {finished ? "경기 종료" : status === "done" ? "답 제출 완료" : LABEL[status] || "플레이 중"}
        </div>
      </div>
    </div>
  );
}

function Group({ side, players, model, grow = true }) {
  const red = side === "red";
  return (
    <div
      className={`flex ${grow ? "flex-1" : ""} items-center justify-around rounded-2xl border p-2 ${
        red ? "border-rose-500/25 bg-rose-500/[0.05]" : "border-cyan-400/25 bg-cyan-500/[0.05]"
      }`}
    >
      {players.map((player) => {
        const liveStatus =
          player.status === "submitted"
            ? "done"
            : player.status === "typing"
              ? "select"
              : player.status === "ready"
                ? "ready"
                : player.status === "waiting"
                  ? "waiting"
                  : "";
        const status = model.finished
          ? "finished"
          : player.submitted
            ? "done"
            : liveStatus ||
              (model.demo
                ? player.slot === 1
                  ? "select"
                  : "listen"
                : model.family === "listen"
                  ? "listen"
                  : "select");
        return <PhoneCard key={`${side}-${player.email || player.slot}`} player={player} model={model} status={status} />;
      })}
    </div>
  );
}

export default function BroadcastPhoneCards({ model }) {
  // Finished rooms keep their full slot count (3:3 → 6 cards, 2:2 → 4, 1:1 → 2).
  const limit = model.finished ? model.teamSize : 3;
  const red = model.red.players.slice(0, limit).map((player, index) => ({ ...player, side: "red", slot: index }));
  const blue = model.blue.players.slice(0, limit).map((player, index) => ({ ...player, side: "blue", slot: index }));

  // 1:1은 두 대를 가운데로 모으고, 팀전은 양 팀이 화면 폭을 나눠 쓴다.
  const solo = red.length <= 1 && blue.length <= 1;

  return (
    <div className="flex h-[336px] shrink-0 items-center justify-center gap-7">
      {red.length === 0 && blue.length === 0 ? (
        <div className="flex h-full flex-1 items-center justify-center rounded-2xl border border-white/10 bg-[rgba(6,11,30,0.55)]">
          <p className="text-[15px] text-slate-500">선수 입장 대기 중</p>
        </div>
      ) : (
        <>
          {red.length > 0 && <Group side="red" players={red} model={model} grow={!solo} />}
          {blue.length > 0 && <Group side="blue" players={blue} model={model} grow={!solo} />}
        </>
      )}
    </div>
  );
}