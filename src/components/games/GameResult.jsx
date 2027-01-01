import { useEffect } from "react";
import { Link, useLocation } from "@tanstack/react-router";
import { RotateCcw, ArrowLeft, Loader2, Check, Timer, LogIn } from "lucide-react";
import { trackLiveActivity } from "@/lib/liveActivityTracker";
import { useSaveStatus } from "@/components/games/SaveStatus";
import EscapeEventLink from "@/components/escape/EscapeEventLink";
import { useAuth } from "@/lib/AuthContext";
import { nickOfUser } from "@/lib/escapeEvent";
import { nextSoloGame, soloLevelOf, soloRouteInfo } from "@/lib/nextGame";
import { readLastPlay } from "@/lib/lastPlay";

function formatElapsed(ms, en = false) {
  const total = Math.max(0, Math.round((Number(ms) || 0) / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  if (en) return minutes > 0 ? `${minutes}m ${String(seconds).padStart(2, "0")}s` : `${seconds}s`;
  return minutes > 0 ? `${minutes}분 ${String(seconds).padStart(2, "0")}초` : `${seconds}초`;
}

export default function GameResult({
  label = "라운드 종료",
  score = 0,
  accuracy = 0,
  combo = 0,
  showCombo = true,
  elapsedMs = null,
  onRestart,
  onExit,
  en = false,
}) {
  const { saving, matchFlow } = useSaveStatus();
  const { user, navigateToLogin } = useAuth();
  const location = useLocation();
  // 🔁 2027-01-01 다음 1판 바로 하기 — 솔로 연습 화면(/korean-battle/typing 등)을 끝내면
  //    다음 종목으로 바로 이어진다. 매치룸·예선·대회(matchFlow)에서는 이 버튼을 그리지 않는다.
  const solo = soloRouteInfo(location.pathname);
  const nextGame = solo ? nextSoloGame(solo.lang, solo.gameId) : null;
  const nextLevel = soloLevelOf(readLastPlay());
  // 👥 관제탑 「실제 사람 실시간 활동」 — 라운드를 끝까지 마치고 결과 화면이 뜨면 완주 1건 (화면당 세션 1번 · QA·로봇 제외)
  useEffect(() => {
    try { trackLiveActivity("game_complete"); } catch (e) { /* 무시 */ }
  }, []);
  const hasElapsed = typeof elapsedMs === "number" && elapsedMs > 0;
  const tileCount = 1 + (showCombo ? 1 : 0) + (hasElapsed ? 1 : 0);
  const tileCols = tileCount >= 3 ? "grid-cols-3" : tileCount === 2 ? "grid-cols-2" : "grid-cols-1";

  return (
    <div className="panel relative overflow-hidden p-6 text-center sm:p-9">
      <div className="pointer-events-none absolute -top-16 left-1/2 h-40 w-40 -translate-x-1/2 rounded-full bg-cyan-400/20 blur-3xl" />
      <p className="eyebrow break-keep break-words">{label}</p>
      <p className="gold-text mt-3 font-display text-5xl font-bold tabular-nums">{Number(score).toLocaleString("en-US")}</p>
      <p className="mt-1 font-display text-[10px] uppercase tracking-[0.28em] text-slate-500">Final Score</p>

      <div className={`mx-auto mt-6 grid max-w-sm gap-2 ${tileCols}`}>
        <div className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-3">
          <p className="font-display text-[9px] uppercase tracking-[0.2em] text-slate-500">Accuracy</p>
          <p className="mt-1 font-display text-lg font-semibold text-cyan-300">{accuracy}%</p>
        </div>
        {showCombo && (
          <div className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-3">
            <p className="font-display text-[9px] uppercase tracking-[0.2em] text-slate-500">Max Combo</p>
            <p className="mt-1 font-display text-lg font-semibold text-amber-300">x{combo}</p>
          </div>
        )}
        {hasElapsed && (
          <div className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-3">
            <p className="flex items-center justify-center gap-1 font-display text-[9px] uppercase tracking-[0.2em] text-slate-500">
              <Timer className="h-2.5 w-2.5" /> Time
            </p>
            <p className="mt-1 font-display text-lg font-semibold text-violet-300">{formatElapsed(elapsedMs, en)}</p>
          </div>
        )}
      </div>

      {user ? (
        <p className="mt-4 break-keep break-words inline-flex items-center gap-1.5 text-[11px] text-slate-500">
          {saving ? (
            <>
              <Loader2 className="h-3 w-3 animate-spin" /> {en ? "Saving…" : "기록 저장 중…"}
            </>
          ) : (
            <>
              <Check className="h-3 w-3 text-emerald-400" /> {en ? "Score saved to the arena" : "전적이 아레나에 기록되었습니다"}
            </>
          )}
        </p>
      ) : (
        // 비로그인 체험: 결과는 그대로 보여 주고, 서버 저장·랭킹 등록은 로그인 뒤에 한다.
        <button
          type="button"
          onClick={() => navigateToLogin()}
          className="mt-4 inline-flex break-keep break-words items-center gap-1.5 rounded-full border border-cyan-400/40 bg-cyan-400/10 px-3 py-1.5 text-[11px] font-medium text-cyan-100 transition hover:bg-cyan-400/20"
        >
          <LogIn className="h-3 w-3" /> {en ? "Sign in to save your score and join the ranking" : "기록을 저장하고 랭킹에 등록하려면 로그인하세요"}
        </button>
      )}

      {matchFlow ? (
        // 2026-12-21 KHUN92: 대회/릴레이 방에서는 [다시 하기]/[나가기] 같은 단독 버튼을 숨기고
        // "다음 게임(R2/5) 자동 이동 중…" / "5게임 완료 · 상대 대기 중" 만 깔끔하게 보여 준다.
        <div
          data-testid="match-flow-note"
          className="mt-6 rounded-xl border border-emerald-400/40 bg-emerald-400/10 px-4 py-3.5 text-center"
        >
          <p className="break-keep break-words font-display text-sm font-bold text-emerald-200">
            {matchFlow.message || (en ? "Moving on automatically…" : "자동으로 이동 중…")}
          </p>
          <p className="mt-1 inline-flex items-center gap-1.5 text-[11px] text-slate-400">
            <Loader2 className="h-3 w-3 animate-spin" />
            {saving ? (en ? "Saving…" : "기록 저장 중…") : en ? "Ready" : "준비됨"}
          </p>
        </div>
      ) : (
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          {nextGame && (
            <Link
              to={nextGame.to}
              params={{ gameId: nextGame.gameId }}
              search={{ level: nextLevel }}
              data-testid="next-game-btn"
              className="inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl border border-emerald-200/80 bg-gradient-to-r from-emerald-400 via-green-400 to-lime-300 px-4 text-center text-base font-black leading-tight tracking-tight text-[#04210f] shadow-[0_0_30px_-8px_rgba(52,211,153,0.9)] ring-2 ring-emerald-200/50 transition hover:brightness-105 active:scale-[0.99] sm:w-auto"
            >
              <span className="break-keep">
                {en ? `▶ Next round · ${nextGame.title}` : `▶ 다음 1판 바로 하기 · ${nextGame.title}`}
              </span>
            </Link>
          )}
          <button
            type="button"
            onClick={onRestart}
            className="inline-flex break-keep break-words items-center gap-2 rounded-xl bg-cyan-400 px-4 py-2.5 font-display text-xs font-semibold tracking-[0.1em] text-[#04101a] transition hover:bg-cyan-300"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            {en ? "Play again" : "다시 하기"}
          </button>
          <button
            type="button"
            onClick={onExit}
            className="inline-flex break-keep break-words items-center gap-2 rounded-xl border border-white/15 px-4 py-2.5 font-display text-xs font-semibold tracking-[0.1em] text-slate-200 transition hover:border-white/30 hover:bg-white/5"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {en ? "Exit" : "나가기"}
          </button>
        </div>
      )}

      {/* 🎮 스페셜 이벤트 — 경기가 끝난 자리에서 닉네임 그대로 3:3 방탈출 팀전으로 이어진다. */}
      <EscapeEventLink nick={nickOfUser(user)} from="match" />
    </div>
  );
}