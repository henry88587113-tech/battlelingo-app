import { Check, Flame, X } from "lucide-react";
import ProfileAvatar from "@/components/profile/ProfileAvatar";
import { CountryFlag } from "@/components/profile/CountryFlag";
import { gameTitleOf } from "@/lib/games";

const CARD_W = 220;
const CARD_H = 318;

const LABEL = {
  waiting: "대기 중",
  ready: "준비 완료",
  select: "답 선택 중",
  listen: "듣는 중",
  done: "제출 완료",
  finished: "경기 종료",
};

const LABEL_EN = {
  waiting: "Waiting",
  ready: "Ready",
  select: "Choosing answer",
  listen: "Listening",
  done: "Submitted",
  finished: "Finished",
};

// 시연용 데모 보드에서만 쓰는 콤보·선택 연출(실제 경기에서는 선수 데이터를 그대로 쓴다).
// 선택·채점은 실제로 제출한 선수(레드 1번·블루 1번 = index 0·3)에만 표시한다.
// DEMO_SCORES 의 4라운드 제출 기록과 데모 카드가 "제출 2 / 6" 으로 똑같이 맞도록.
const DEMO_COMBOS = [3, 2, 5, 1, 2, 6];
const DEMO_PICKS = [0, -1, -1, 0, -1, -1];

// 시연 보드에서만 쓰는 선수 화면 스냅샷 — 실제 경기에서는 liveView를 그대로 쓴다.
// 채점 표시(✓ 정답 / ✗ 오답)는 반드시 실제 정답과 고른 보기를 비교해 정한다
// (예전엔 엉뚱한 보기를 골라도 'Correct'로 보이는 시연용 값이 박혀 있었다).
function demoLiveView(model, player, index) {
  const options = (model.question?.choices || model.question?.options || []).slice(0, 4);
  const useOptions = model.family !== "type" && options.length > 0;
  // 제출한 선수만 고른 답과 채점 결과를 보여 준다 — 아직 푸는 중인 선수는 선택 없음(플레이 중).
  const pick = player.submitted ? DEMO_PICKS[index % DEMO_PICKS.length] : -1;
  const selected = useOptions && pick >= 0 ? options[pick] : "";
  const answer = String(model.question?.answer || "");
  return {
    gameId: model.gameId,
    questionIndex: Math.max(0, (Number(model.questionNo) || 1) - 1),
    totalQuestions: Number(model.questionTotal) || 1,
    prompt: model.question?.prompt || "",
    options: useOptions ? options : [],
    currentInput: useOptions ? "" : player.submitted ? (model.language === "en" ? "I am going" : "도서관에 갈") : "",
    selectedOption: selected,
    lastResult: selected ? (selected === answer ? "correct" : "wrong") : null,
    score: Number(player.score) || 0,
    combo: Number(player.combo) || (player.submitted ? DEMO_COMBOS[index % DEMO_COMBOS.length] : 0),
    accuracy: player.submitted ? 100 : 0,
    elapsedMs: 0,
  };
}

// 선수가 실제로 풀고 있는 화면을 그대로 축소해 보여 준다.
function MiniScreen({ view, red, en = false }) {
  const total = Number(view.totalQuestions) || 0;
  const index = Math.max(0, Number(view.questionIndex) || 0);
  const result = view.lastResult;
  const progress = total ? Math.min(100, Math.round(((index + (result ? 1 : 0)) / total) * 100)) : 0;
  const options = (view.options || []).slice(0, 4);
  const typed = String(view.currentInput || "");
  const accent = red
    ? "border-rose-400/50 bg-rose-500/15 text-rose-100"
    : "border-sky-400/50 bg-sky-500/15 text-sky-100";

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-1 p-2">
      <div className="flex shrink-0 items-center justify-between font-display text-[10.5px]">
        <span className={red ? "text-rose-300" : "text-sky-300"}>
          Q{index + 1}
          {total ? `/${total}` : ""}
        </span>
        <span className="text-amber-200/70">{Number(view.combo) || 0} {en ? "combo" : "콤보"}</span>
      </div>

      <div className="h-1 shrink-0 overflow-hidden rounded-full bg-white/10">
        <span
          className={red ? "block h-full rounded-full bg-rose-400 transition-all duration-500" : "block h-full rounded-full bg-sky-400 transition-all duration-500"}
          style={{ width: progress + "%" }}
        />
      </div>

      <p data-no-i18n className="line-clamp-2 shrink-0 text-[11.5px] leading-snug text-slate-100">
        {view.prompt || (en ? "Preparing the question…" : "문제를 준비 중입니다.")}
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
              <span key={option + i} className={"flex items-center gap-1 rounded-md border px-1.5 py-[2px] text-[10.5px] " + cls}>
                <span data-no-i18n className="min-w-0 flex-1 truncate">
                  {option}
                </span>
                {good && <Check className="h-2.5 w-2.5 shrink-0" />}
                {bad && <X className="h-2.5 w-2.5 shrink-0" />}
              </span>
            );
          })}
        </div>
      )}

      {(typed || options.length === 0) && (
        <div className="mt-auto flex items-center gap-1 rounded-md border border-white/10 bg-black/40 px-1.5 py-1 text-[10.5px] text-white">
          <span className={`min-w-0 flex-1 truncate ${typed ? "" : "text-slate-500"}`}>{typed || (en ? "Typing…" : "입력 중…")}</span>
          <span className={`inline-block h-3 w-px shrink-0 animate-pulse ${red ? "bg-rose-300" : "bg-sky-300"}`} />
        </div>
      )}

      <div className="flex shrink-0 items-center justify-between text-[10.5px]">
        {result === "correct" ? (
          <span className="font-semibold text-emerald-300">✓ {en ? "Correct" : "정답"}</span>
        ) : result === "wrong" ? (
          <span className="font-semibold text-rose-300">✗ {en ? "Wrong" : "오답"}</span>
        ) : (
          <span className="text-slate-500">{en ? "Playing" : "플레이 중"}</span>
        )}
        <span className="font-display font-bold tabular-nums text-white">{(Number(view.score) || 0).toLocaleString("en-US")}</span>
      </div>
    </div>
  );
}

function PhoneCard({ player, model, status, index }) {
  const red = player.side === "red";
  const finished = model.finished || status === "finished";
  const Icon = model.game.icon;
  const lobbyPhase = !finished && (model.room?.status === "waiting" || model.room?.status === "countdown");
  const view = player.liveView || (model.demo ? demoLiveView(model, player, index) : null);
  const combo = Number(player.combo) || (model.demo ? DEMO_COMBOS[index % DEMO_COMBOS.length] : 0);
  const result = view?.lastResult || null;
  const glowing = !finished && result === "correct";
  const warning = !finished && result === "wrong";
  const en = model.language === "en";
  // 2026-12-24 (R16-1): 카드의 종목 라벨은 그 선수 자신의 스냅샷(liveView.gameId / roundIndex)에서 고른다 —
  // 전역 model.game(다른 선수의 R1 타이핑)을 쓰면 점수는 R2+R3(100)인데 라벨만 R1 로 뒤처져 보였다.
  const lineup = (model.room?.relay_games || model.room?.relayGames || []).slice(0, 5);
  const viewRound = Number(view?.roundIndex ?? player.roundIndex) || 0;
  const ownGameId = String(view?.gameId || "").trim() || (viewRound > 0 ? lineup[viewRound - 1] || "" : "") || model.gameId;
  const cardGameName = ownGameId
    ? gameTitleOf(ownGameId, en ? "en" : "ko") || (en ? model.gameName || model.game.enTitle || model.game.ko : model.game.ko)
    : en
      ? model.gameName || model.game.enTitle || model.game.ko
      : model.game.ko;
  const labelOf = (key) => (en ? LABEL_EN[key] : LABEL[key]) || (en ? "Choosing…" : "선택 중...");
  const answerText = view?.selectedOption
    ? `${en ? "Answer" : "답"}: ${view.selectedOption}`
    : player.submitted
      ? `${en ? "Answer" : "답"}: ${en ? "Submitted" : "제출 완료"}`
      : view?.currentInput
        ? `${en ? "Answer" : "답"}: ${view.currentInput}`
        : labelOf(status);

  return (
    <div
      data-testid="broadcast-player-card"
      data-side={player.side || ""}
      data-score={Number(player.score) || 0}
      data-result={result || ""}
      data-name={player.name || ""}
      className={`relative flex flex-col overflow-hidden rounded-[16px] border bg-[linear-gradient(180deg,#0a1224,#050a18)] ${
        red ? "border-rose-500/45" : "border-sky-400/45"
      } ${glowing ? "bt-flame" : warning ? "bt-warn" : finished ? "border-amber-300/35" : red ? "shadow-[0_0_34px_-16px_rgba(244,63,94,0.95)]" : "shadow-[0_0_34px_-16px_rgba(56,189,248,0.95)]"}`}
      style={{ width: CARD_W, height: CARD_H }}
    >
      <div className={`pointer-events-none absolute inset-0 ${red ? "bg-[linear-gradient(180deg,rgba(190,18,60,0.18),transparent_45%)]" : "bg-[linear-gradient(180deg,rgba(29,78,216,0.18),transparent_45%)]"}`} />
      <div className={`absolute inset-x-0 top-0 h-[3px] ${red ? "bg-gradient-to-r from-rose-600 via-rose-400 to-rose-600" : "bg-gradient-to-r from-blue-600 via-sky-400 to-blue-600"}`} />

      {glowing && (
        <span className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_100%,rgba(16,185,129,0.28),transparent_62%)]" />
      )}

      <div className="relative flex shrink-0 items-center gap-1.5 px-2.5 pt-2.5">
        <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-md font-display text-[10px] font-bold ${red ? "bg-rose-500/25 text-rose-100" : "bg-sky-500/25 text-sky-100"}`}>
          {player.slot + 1}
        </span>
        {player.photo ? (
          <ProfileAvatar name={player.name} photo={player.photo} className="h-5 w-5" textClassName="text-[9px]" />
        ) : null}
        {!player.empty && <CountryFlag code={player.country} className="h-3 w-4 rounded-[1px]" />}
        <p data-no-i18n className={`min-w-0 flex-1 truncate text-[13.5px] font-bold ${player.empty ? "text-slate-500" : "text-white"}`}>
          {player.empty ? (en ? "Open slot" : "빈 슬롯") : player.name || "PLAYER"}
        </p>
        <span className="shrink-0 font-display text-[15px] font-black tabular-nums text-white">
          {(player.score || 0).toLocaleString("en-US")}
        </span>
      </div>

      <div className="relative mt-1 flex shrink-0 items-center gap-1.5 px-2.5">
        {finished ? (
          <span className="inline-flex items-center gap-1 font-display text-[10px] text-amber-300">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-300" /> {en ? "END" : "종료"}
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 font-display text-[10px] font-bold tracking-[0.12em] text-emerald-300">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" /> LIVE
          </span>
        )}
        <span className="min-w-0 flex-1 truncate text-[10.5px] text-slate-400">
          <Icon className="mr-1 inline h-3 w-3 align-[-2px]" />
          {cardGameName}
        </span>
      </div>

      {lobbyPhase && !player.empty && (
        <div className="relative mt-1 flex shrink-0 items-center px-2.5">
          <span
            className={`rounded-full border px-1.5 py-0.5 font-display text-[10px] tracking-[0.08em] ${
              player.ready ? "border-emerald-400/40 bg-emerald-400/10 text-emerald-300" : "border-white/10 bg-white/[0.04] text-slate-400"
            }`}
          >
            {player.ready ? (en ? "✓ Ready" : "✓ 준비 완료") : en ? "Waiting" : "대기 중"}
          </span>
        </div>
      )}

      <div
        className={`relative mx-2.5 mt-1.5 flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border ${
          glowing ? "border-emerald-400/40" : warning ? "border-rose-400/45" : "border-white/[0.08]"
        } ${red ? "bg-gradient-to-b from-rose-500/[0.08] to-black/45" : "bg-gradient-to-b from-sky-500/[0.08] to-black/45"}`}
      >
        {view ? (
          <MiniScreen view={{ ...view, combo }} red={red} en={en} />
        ) : (
          <div className="flex flex-1 items-center justify-center px-2">
            <p className={`text-center text-[11.5px] ${finished ? "font-semibold text-amber-200" : "text-slate-400"}`}>
              {labelOf(status)}
            </p>
          </div>
        )}
      </div>

      <div className="relative mt-1.5 flex shrink-0 items-stretch gap-1.5 px-2.5 pb-2.5">
        <div
          className={`flex min-w-0 flex-1 items-center justify-center truncate rounded-md border px-1.5 py-1.5 text-[11.5px] font-semibold ${
            glowing
              ? "border-emerald-400/50 bg-emerald-400/15 text-emerald-200"
              : warning
                ? "border-rose-400/55 bg-rose-500/20 text-rose-100"
                : finished
                  ? "border-amber-300/30 bg-amber-300/10 text-amber-200"
                  : red
                    ? "border-rose-400/25 bg-rose-500/10 text-rose-100"
                    : "border-sky-400/25 bg-sky-500/10 text-sky-100"
          }`}
        >
          <span data-no-i18n className="truncate">
            {finished ? (en ? "Match finished" : "경기 종료") : answerText}
          </span>
        </div>

        {combo >= 2 && !finished ? (
          <span
            className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-1.5 py-1.5 font-display text-[11px] font-black tracking-[0.04em] ${
              glowing
                ? "border-emerald-300/70 bg-emerald-400/20 text-emerald-100 shadow-[0_0_22px_-6px_rgba(16,185,129,0.95)]"
                : "border-amber-200/45 bg-amber-200/12 text-amber-100"
            }`}
          >
            <Flame className={`h-3 w-3 ${glowing ? "animate-ember text-emerald-300" : "text-amber-300"}`} /> COMBO ×{combo}
          </span>
        ) : (
          <span className="inline-flex shrink-0 items-center rounded-md border border-white/10 bg-white/[0.03] px-1.5 py-1.5 font-display text-[10px] tracking-[0.08em] text-slate-500">
            COMBO
          </span>
        )}
      </div>
    </div>
  );
}

function groupStatus(player, model) {
  if (model.finished) return "finished";
  if (player.submitted) return "done";
  if (player.status === "submitted") return "done";
  // 2026-12-21 KHUN92: 방이 이미 LIVE 인데 RTDB 상태가 ready/waiting 로 남아
  // 카드가 "준비 완료"에 멈춰 보이던 문제 — 라이브 중에는 방 상태에서 파생해
  // 실제로 풀고 있는 상태(선택/듣기)로 보여 준다.
  const lobbyPhase = model.room?.status === "waiting" || model.room?.status === "countdown";
  if (lobbyPhase) {
    if (player.status === "ready") return "ready";
    if (player.status === "waiting") return "waiting";
  }
  if (player.status === "typing") return "select";
  if (model.demo) return player.slot === 1 ? "select" : "listen";
  return model.family === "listen" ? "listen" : "select";
}

export default function BroadcastPhoneCards({ model }) {
  const limit = model.finished ? model.teamSize : 3;
  const red = model.red.players.slice(0, limit).map((player, index) => ({ ...player, side: "red", slot: index }));
  const blue = model.blue.players.slice(0, limit).map((player, index) => ({ ...player, side: "blue", slot: index }));
  const all = [
    ...red.map((player, index) => ({ player, index })),
    ...blue.map((player, index) => ({ player, index: red.length + index })),
  ];

  if (!red.length && !blue.length) {
    return (
      <div className="bt-gold flex h-[336px] shrink-0 items-center justify-center">
        <p className="text-[15px] text-slate-500">{model.language === "en" ? "Waiting for players to join" : "선수 입장 대기 중"}</p>
      </div>
    );
  }

  return (
    <div className="flex h-[336px] shrink-0 items-center justify-center">
      <div className="flex items-center gap-3">
        {all.map(({ player, index }) => (
          <PhoneCard key={`${player.side}-${player.email || player.slot}`} player={player} model={model} status={groupStatus(player, model)} index={index} />
        ))}
      </div>
    </div>
  );
}
