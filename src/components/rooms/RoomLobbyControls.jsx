import { Check, Lock, Play, Loader2 } from "lucide-react";
import { ACCENTS, GAME_MAP, SINGLE_GAMES, gameShortOf, gameTitleOf } from "@/lib/games";
import { roomText } from "@/lib/roomText";
import { getLang } from "@/lib/utils";

// Lobby controls: round/game selection (host only) and the single start entry
// point. Cards never start a game — only the start button does.
export default function RoomLobbyControls({
  isRelay,
  relay,
  round,
  onRound,
  selectedGame,
  onSelect,
  lockedGame,
  isHost,
  stats,
  onStart,
  mySide,
  ready,
  onToggleReady,
  starting,
  language = "ko",
  autoStart = false,
}) {
  const canStart = isHost && stats.allReady && !starting;
  // 2026-12-22 초록불 1개 원칙: 대회 방은 전원 준비되면 1.5초 뒤 저절로 시작한다.
  // 자동 시작 대기 중에는 [게임 시작] 버튼에 글로우(ring-cyan-glow)를 켜지 않는다(불 켜짐 0개).
  const glowStart = canStart && !autoStart;

  return (
    <div className="panel p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-display text-[10px] uppercase tracking-[0.2em] text-slate-500">
          {isRelay
            ? language === "en"
              ? `Relay Round ${round} / ${relay.length}`
              : `릴레이 라운드 ${round} / ${relay.length}`
            : lockedGame
              ? "이번 라운드 종목"
              : "이번 라운드 종목 선택"}
        </p>
        <p className="text-[11px] text-slate-500">
          {isHost ? "종목을 고른 뒤 게임 시작을 누르세요." : "방장이 종목을 고르고 시작합니다."}
        </p>
      </div>

      {isRelay ? (
        <div className="mt-3 grid grid-cols-5 gap-1.5">
          {relay.map((gameId, index) => {
            const active = round === index + 1;
            return (
              <button
                key={`${gameId}-${index}`}
                type="button"
                onClick={() => isHost && onRound(index + 1)}
                disabled={!isHost}
                className={`rounded-lg border px-1.5 py-2 text-center transition ${
                  active
                    ? "border-cyan-400/50 bg-cyan-400/10 text-cyan-200"
                    : "border-white/10 bg-white/[0.02] text-slate-500 hover:border-white/25 hover:text-slate-300"
                } ${!isHost ? "cursor-default" : ""}`}
              >
                <span className="block font-display text-[10px] font-bold">{index + 1}</span>
                <span className="mt-0.5 block truncate text-[9px]">{gameShortOf(gameId, language)}</span>
              </button>
            );
          })}
        </div>
      ) : lockedGame ? (
        (() => {
          const game = GAME_MAP[lockedGame];
          if (!game) return null;
          const Icon = game.icon;
          const accent = ACCENTS[game.accent];
          return (
            <div className="mt-3 flex items-center gap-3 rounded-xl border border-cyan-400/40 bg-cyan-400/10 px-3 py-3">
              <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-white/10 bg-black/25 ${accent.text}`}>
                <Icon className="h-4 w-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-cyan-100">{gameTitleOf(game.id, language)}</span>
                <span className="block truncate text-[11px] text-slate-400">{game.tagline}</span>
              </span>
              <span className="shrink-0 font-display text-[10px] uppercase tracking-[0.16em] text-slate-500">
                {game.exam ? "10문제" : `${game.duration}s`}
              </span>
            </div>
          );
        })()
      ) : (
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {SINGLE_GAMES.map((game) => {
            const Icon = game.icon;
            const accent = ACCENTS[game.accent];
            const active = selectedGame === game.id;
            return (
              <button
                key={game.id}
                type="button"
                onClick={() => isHost && onSelect(game.id)}
                disabled={!isHost}
                className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition ${
                  active
                    ? "border-cyan-400/50 bg-cyan-400/10"
                    : "border-white/10 bg-white/[0.03] hover:bg-white/[0.07]"
                } ${!isHost ? "cursor-default" : ""} ${accent.border}`}
              >
                <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-white/10 bg-black/25 ${accent.text}`}>
                  <Icon className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className={`block truncate text-xs font-medium ${active ? "text-cyan-100" : "text-slate-100"}`}>
                    {gameTitleOf(game.id, language)}
                  </span>
                  <span className="block font-display text-[9px] uppercase tracking-[0.16em] text-slate-500">
                    {game.exam ? "10문제 · 시험지형" : `${game.duration}s`}
                  </span>
                </span>
                {active ? <Check className="h-3.5 w-3.5 shrink-0 text-cyan-300" /> : !isHost && <Lock className="h-3 w-3 shrink-0 text-slate-600" />}
              </button>
            );
          })}
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
        {mySide ? (
          // 2026-12-21 KHUN92 — 4단계 초록불 동선의 2단계:
          //   아직 안 눌렀을 때만 큰 초록 발광 [준비하기], 누르면 회색 [준비 완료 ✓].
          <button
            type="button"
            onClick={onToggleReady}
            data-testid="btn-ready"
            data-ready={ready ? "1" : "0"}
            className={`inline-flex items-center gap-2 rounded-2xl font-display font-black tracking-[0.02em] transition ${
              ready
                ? "border border-white/15 bg-slate-500/25 px-5 py-3.5 text-base text-slate-300"
                : "animate-pulse bg-emerald-400 px-9 py-4 text-xl text-[#04120c] shadow-[0_0_38px_-4px_rgba(52,211,153,0.95)] ring-4 ring-emerald-300/50 hover:bg-emerald-300 active:scale-95"
            }`}
          >
            <Check className={`h-5 w-5 ${ready ? "hidden" : ""}`} /> {roomText(language || getLang(), ready ? "준비 완료" : "준비하기")}
          </button>
        ) : (
          <p className="inline-flex items-center gap-1.5 text-[11px] text-cyan-300/80">
            <span className="h-1.5 w-1.5 rounded-full bg-cyan-400" /> {roomText(language || getLang(), "관전 중")}
          </p>
        )}

        {isHost ? (
          <div className="flex flex-col items-end gap-1">
            <button
              type="button"
              onClick={onStart}
              disabled={!canStart}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 font-display text-sm font-semibold transition ${
                canStart
                  ? glowStart
                    ? "bg-cyan-400 text-[#04101a] ring-cyan-glow hover:bg-cyan-300"
                    : "bg-cyan-400/80 text-[#04101a]"
                  : "cursor-not-allowed border border-white/10 bg-white/[0.04] text-slate-500"
              }`}
            >
              {starting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
              게임 시작
            </button>
            {!stats.allReady && !ready && (
              <span className="font-display text-[10px] tracking-[0.1em] text-amber-300/90">
                전원 준비 필요 ({stats.readyCount}/{stats.required})
              </span>
            )}
            {ready && !stats.allReady && (
              <span className="font-display text-[10px] tracking-[0.1em] text-slate-400">
                {roomText(language || getLang(), "상대 준비 중… 모두 준비되면 자동으로 시작됩니다")}
              </span>
            )}
            {autoStart && stats.allReady && (
              <span className="font-display text-[10px] tracking-[0.1em] text-slate-400">
                {roomText(language || getLang(), "곧 경기가 시작됩니다 · 잠시만 기다려 주세요")}
              </span>
            )}
            {stats.allReady && stats.balanced && (
              <span className="font-display text-[10px] tracking-[0.1em] text-emerald-300/90">
                인원 균형 시작 가능 ({stats.balancedRequired}/{stats.balancedRequired})
              </span>
            )}
          </div>
        ) : mySide && ready ? (
          // 2026-12-22 초록불 1개 원칙: 준비를 마친 뒤에는 불 켜진 버튼 0개 — 차분한 안내 문구만.
          <span className="text-[11px] text-slate-400">
            {roomText(
              language || getLang(),
              stats.allReady ? "곧 경기가 시작됩니다 · 잠시만 기다려 주세요" : "상대 준비 중… 모두 준비되면 자동으로 시작됩니다",
            )}
          </span>
        ) : (
          <span className="text-[11px] text-slate-500">방장이 시작하면 3초 카운트다운 후 게임이 열립니다.</span>
        )}
      </div>
    </div>
  );
}