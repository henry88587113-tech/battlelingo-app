import { useEffect, useMemo, useState } from "react";
import { Crown, DoorOpen, Eye, QrCode, Radio, Timer, Trophy } from "lucide-react";
import EscapeSpectatorMap from "@/components/escape/EscapeSpectatorMap";
import ProfileAvatar from "@/components/profile/ProfileAvatar";
import BroadcastTicker from "./BroadcastTicker";
import { ESCAPE_DOORS, ESCAPE_TIERS, formatEscapeTime, rankEscapePlayers } from "@/lib/escapeRoom";
import { useEscapeFeed, useTickerLang } from "@/hooks/useBroadcastFeed";
// 방탈출 25문항 대회의 16:9 중계 보드 — 챔피언십 골드 & 딥 네이비 테마.
// 한 화면에 실시간 방 정보·2분할 선수 미로·실시간 순위·문 등급·관중 참여를 담는다.
// 실제 플레이 화면이 아니라 방 DB에 동기화된 스냅샷(3초/문 통과 시)을 그린다.

const STATUS = {
  waiting: { text: "대기 중", tone: "border-emerald-400/45 bg-emerald-400/12 text-emerald-100", dot: "bg-emerald-400" },
  countdown: { text: "카운트다운", tone: "border-amber-300/50 bg-amber-300/15 text-amber-100", dot: "bg-amber-300" },
  live: { text: "진행 중", tone: "border-rose-400/50 bg-rose-500/15 text-rose-100", dot: "bg-rose-500" },
  closed: { text: "종료", tone: "border-white/15 bg-white/[0.06] text-slate-300", dot: "bg-slate-400" },
};

function useClock(active) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!active) return undefined;
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, [active]);
  return now;
}

function statusOf(room, now) {
  const raw = String(room?.status || "waiting");
  if (raw === "countdown" && Number(room?.startedAt) && now >= Number(room.startedAt)) return "live";
  if (raw === "completed") return "closed";
  return STATUS[raw] ? raw : "waiting";
}

/* ── 선수 상태(실시간) ───────────────────────────────────────────────
   방 DB에 1.2초마다 동기화되는 값으로 "지금 무엇을 하고 있는지"를 만든다.
   activeDoor(문 id) → 퀴즈 푸는 중, lockedUntil(잠금 만료 시각) → 문 잠김, escapedMs → 탈출 완료 */
const PLAYER_STATE = {
  waiting: { ko: "대기", en: "Waiting", tone: "border-white/20 bg-white/[0.06] text-slate-300", dot: "bg-slate-400" },
  explore: { ko: "미로 탐색", en: "Exploring", tone: "border-amber-200/35 bg-amber-300/10 text-amber-100", dot: "bg-amber-300" },
  quiz: { ko: "퀴즈 푸는 중", en: "Solving", tone: "border-cyan-300/50 bg-cyan-400/15 text-cyan-100", dot: "bg-cyan-400" },
  locked: { ko: "문 잠김", en: "Locked", tone: "border-rose-400/55 bg-rose-500/20 text-rose-100", dot: "bg-rose-500" },
  escaped: { ko: "탈출 성공", en: "Escaped", tone: "border-emerald-300/60 bg-emerald-400/20 text-emerald-100", dot: "bg-emerald-400" },
};

const KIND_ICON = { choice: "🔒", typing: "⌨️", order: "🧩", boss: "👑" };

// 방에 저장된 25문항(문 순서)에서 그 문의 미션 종류를 찾는다.
function questionKindOf(questionSet, doorId) {
  const index = Number(String(doorId || "").replace(/[^0-9]/g, "")) - 1;
  const question = (questionSet || [])[index];
  if (!question) return "";
  if (question.kind) return question.kind;
  if (question.tokens?.length) return "order";
  if (question.choices?.length) return "choice";
  return "";
}

function playerStateOf(player, now) {
  if (!player) return "waiting";
  if (player.escapedMs != null) return "escaped";
  if (Number(player.lockedUntil) > now) return "locked";
  if (player.activeDoor) return "quiz";
  return "explore";
}

function stateText(state, ko, player, now) {
  const cfg = PLAYER_STATE[state] || PLAYER_STATE.waiting;
  if (state === "locked") {
    const left = Math.max(0, Number(player?.lockedUntil) - now) / 1000;
    return `${ko ? "문 잠김" : "Locked"} ${left.toFixed(1)}s`;
  }
  return ko ? cfg.ko : cfg.en;
}

// 좌/우 대결 패널 — 지금 집중해서 보여 주는 두 선수.
function FocusPanel({ player, slot, tone, now = Date.now(), questionSet = [], ko = true }) {
  const cyan = tone === "cyan";
  const doors = Math.min(ESCAPE_DOORS, Number(player?.doors) || 0);
  const escaped = player?.escapedMs != null;
  const state = playerStateOf(player, now);
  const stateCfg = PLAYER_STATE[state] || PLAYER_STATE.waiting;
  const activeKind = player?.activeKind || questionKindOf(questionSet, player?.activeDoor);
  const lastKind = player?.lastDoorKind || questionKindOf(questionSet, player?.lastDoorId);
  return (
    <div className={`bt-gold relative flex h-[112px] min-w-0 flex-1 flex-col justify-center gap-1.5 overflow-hidden px-4`}>
      <div
        className={`pointer-events-none absolute inset-0 ${
          cyan
            ? "bg-[linear-gradient(100deg,rgba(8,145,178,0.34),rgba(8,60,90,0.12)_46%,transparent_80%)]"
            : "bg-[linear-gradient(260deg,rgba(109,40,217,0.32),rgba(45,25,90,0.12)_46%,transparent_80%)]"
        }`}
      />
      <div className={`pointer-events-none absolute inset-y-0 ${cyan ? "left-0 bg-cyan-400/70" : "right-0 bg-violet-400/70"} w-[2px]`} />

      <div className={`relative flex items-center justify-between gap-2 ${cyan ? "" : "flex-row-reverse"}`}>
        <span
          className={`rounded-md border px-2 py-0.5 font-display text-[10px] font-bold tracking-[0.16em] ${
            cyan ? "border-cyan-400/60 bg-cyan-500/20 text-cyan-100" : "border-violet-400/60 bg-violet-500/20 text-violet-100"
          }`}
        >
          {slot}
        </span>
        <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-display text-[10.5px] font-bold tracking-[0.1em] ${stateCfg.tone}`}>
          <span className={`h-1.5 w-1.5 rounded-full ${stateCfg.dot} ${state === "locked" || state === "quiz" ? "animate-pulse" : ""}`} />
          {escaped ? (ko ? "탈출 완료 🎉" : "Escaped 🎉") : stateText(state, ko, player, now)}
        </span>
      </div>

      <div className={`relative flex items-end justify-between gap-3 ${cyan ? "" : "flex-row-reverse"}`}>
        <div className={`flex min-w-0 items-center gap-2 ${cyan ? "" : "flex-row-reverse"}`}>
          <ProfileAvatar
            name={player?.name || "?"}
            photo=""
            color={cyan ? "cyan" : "violet"}
            className="h-7 w-7 shrink-0 border border-white/25"
            textClassName="text-[12px]"
          />
          <p data-no-i18n className="min-w-0 truncate font-display text-[24px] font-bold leading-none text-white">
            {player?.name || "선수 대기"}
          </p>
          {lastKind ? (
            <span
              title={ko ? "최근 푼 문제" : "last solved"}
              className="shrink-0 rounded-md border border-white/15 bg-black/35 px-1.5 py-0.5 text-[12px] leading-none"
            >
              {KIND_ICON[lastKind] || "🎯"}
            </span>
          ) : null}
        </div>
        <p className="shrink-0 font-display text-[22px] font-bold leading-none tabular-nums text-white">
          <span className={cyan ? "text-cyan-200" : "text-violet-200"}>{doors}</span>
          <span className="text-[15px] text-slate-400"> / {ESCAPE_DOORS}</span>
        </p>
      </div>

      <div className="relative mt-0.5 h-2 overflow-hidden rounded-full bg-white/10">
        <div
          className={`h-full rounded-full ${escaped ? "bg-emerald-400" : cyan ? "bg-gradient-to-r from-cyan-400 to-cyan-200" : "bg-gradient-to-r from-violet-400 to-violet-200"}`}
          style={{ width: `${(doors / ESCAPE_DOORS) * 100}%` }}
        />
      </div>

      <div className={`relative flex items-center justify-between gap-2 text-[12.5px] ${cyan ? "" : "flex-row-reverse"}`}>
        <span className="inline-flex min-w-0 items-center gap-1.5 text-slate-400">
          <Timer className="h-3.5 w-3.5" />
          {escaped
            ? `${ko ? "기록" : "Time"} ${formatEscapeTime(player.escapedMs)}`
            : state === "quiz"
              ? `${KIND_ICON[activeKind] || "🔒"} ${player.activeDoor} ${ko ? "푸는 중" : "solving"}`
              : state === "locked"
                ? `🔒 ${ko ? "오답 · 잠금" : "wrong · locked"} ${(Math.max(0, Number(player.lockedUntil) - now) / 1000).toFixed(1)}s`
                : ko
                  ? "미로 탐색"
                  : "Exploring"}
        </span>
        <span className="font-display tabular-nums text-slate-400">
          {ko ? "오답" : "Misses"} <span className={cyan ? "text-cyan-200" : "text-violet-200"}>{Number(player?.penalties) || 0}</span>
        </span>
      </div>
    </div>
  );
}

function RankRow({ row, active, onPick, now = Date.now(), ko = true, questionSet = [] }) {
  const doors = Math.min(ESCAPE_DOORS, Number(row.doors) || 0);
  const state = playerStateOf(row, now);
  const cfg = PLAYER_STATE[state] || PLAYER_STATE.waiting;
  const lastKind = row.lastDoorKind || questionKindOf(questionSet, row.lastDoorId);
  return (
    <button
      type="button"
      onClick={onPick}
      className={`flex w-full items-center gap-2.5 border-b border-white/5 px-3 py-2 text-left transition last:border-0 ${
        active ? "bg-amber-200/[0.08]" : "hover:bg-white/[0.04]"
      }`}
    >
      <span
        className={`grid h-6 w-6 shrink-0 place-items-center rounded-md font-display text-[12px] font-bold ${
          row.rank === 1
            ? "bg-gradient-to-br from-amber-200 to-amber-400 text-[#1a1204]"
            : row.rank === 2
              ? "bg-slate-300 text-[#101623]"
              : row.rank === 3
                ? "bg-amber-700 text-white"
                : "bg-white/10 text-slate-300"
        }`}
      >
        {row.rank === 1 ? <Crown className="h-3.5 w-3.5" /> : row.rank}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <p data-no-i18n className="truncate text-[14.5px] font-semibold text-slate-100">
            {row.name || "PLAYER"}
          </p>
          {lastKind ? <span className="shrink-0 text-[11px] leading-none opacity-80">{KIND_ICON[lastKind] || "🎯"}</span> : null}
          {active && <span className="shrink-0 rounded bg-amber-300/20 px-1 py-0.5 font-display text-[9px] font-bold text-amber-100">SPLIT</span>}
        </div>
        <div className="mt-1 flex items-center gap-2">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
            <div
              className={`h-full rounded-full ${row.escaped ? "bg-emerald-400" : "bg-gradient-to-r from-amber-300 to-amber-200"}`}
              style={{ width: `${(doors / ESCAPE_DOORS) * 100}%` }}
            />
          </div>
          <span className="shrink-0 font-display text-[11.5px] tabular-nums text-slate-400">{doors}/{ESCAPE_DOORS}</span>
        </div>
      </div>
      <span className={`shrink-0 rounded-lg border px-1.5 py-0.5 font-display text-[10.5px] font-bold tabular-nums ${cfg.tone}`}>
        {row.escaped ? formatEscapeTime(row.escapedMs) : stateText(state, ko, row, now)}
      </span>
    </button>
  );
}

export default function EscapeBroadcastBoard({ room, players = [], focusUids = [], onFocus, map, siteUrl = "", eventName = "" }) {
  const now = useClock(Boolean(room));
  const status = statusOf(room, now);
  const ui = STATUS[status] || STATUS.waiting;
  const startedAt = Number(room?.startedAt) || 0;
  const elapsed = startedAt ? Math.max(0, now - startedAt) : 0;

  const rows = useMemo(() => {
    const byUid = {};
    players.forEach((player, index) => {
      byUid[player.uid || `p${index}`] = player;
    });
    // 닉네임·문 수·탈출 기록은 표준 순위 규칙(탈출 기록 → 문 수 → 오답)을 그대로 쓴다.
    return rankEscapePlayers(byUid).map((row, index) => ({ ...row, rank: index + 1 }));
  }, [players]);

  const escapedRows = rows.filter((row) => row.escaped);
  const focus = focusUids.map((uid) => rows.find((row) => row.uid === uid)).filter(Boolean);
  const slotA = focus[0] || rows[0] || null;
  const slotB = focus[1] || rows.find((row) => row.uid !== slotA?.uid) || null;

  const tierCounts = room?.tierCounts || { easy: 12, normal: 10, boss: 3 };
  const showLiveBadge = status === "live";
  const ko = room?.language !== "en";
  // 방금 탈출한 선수 — 상단 배너로 화려하게 알린다(15초).
  const freshEscape = rows
    .filter((row) => row.escapedMs != null && Number(row.finishedAt) > 0 && now - Number(row.finishedAt) < 15000)
    .sort((a, b) => Number(b.finishedAt) - Number(a.finishedAt))[0];
  const escapeRank = freshEscape ? rows.filter((row) => row.escapedMs != null && Number(row.escapedMs) <= Number(freshEscape.escapedMs)).length : 0;

  const [tickerLang, setTickerLang] = useTickerLang();
  const feed = useEscapeFeed({ rows, lang: tickerLang, eventName: eventName || room?.title || "" });

  const qrSrc = siteUrl
    ? `https://api.qrserver.com/v1/create-qr-code/?size=200x200&bgcolor=ffffff&color=050a1c&ecc=M&data=${encodeURIComponent(siteUrl)}`
    : "";

  return (
    <div
      translate="no"
      className="notranslate bt-navy relative flex h-[1080px] w-[1920px] flex-col gap-3 overflow-hidden p-3 text-slate-100"
    >
      <div className="pointer-events-none absolute -left-32 top-0 h-[720px] w-[860px] bg-[radial-gradient(circle_at_top_left,rgba(8,145,178,0.22),transparent_66%)]" />
      <div className="pointer-events-none absolute -right-32 top-0 h-[720px] w-[860px] bg-[radial-gradient(circle_at_top_right,rgba(109,40,217,0.2),transparent_66%)]" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[420px] bg-[radial-gradient(ellipse_at_50%_120%,rgba(246,222,148,0.14),transparent_68%)]" />
      <div className="pointer-events-none absolute inset-0 opacity-[0.09] arena-grid" />

      {/* 상단 헤더 */}
      <header className="bt-gold relative flex h-[72px] shrink-0 items-center gap-4 overflow-hidden px-5">
        <div className="pointer-events-none absolute inset-x-16 top-0 h-px bg-gradient-to-r from-transparent via-amber-100/60 to-transparent" />
        <div className="flex min-w-0 items-center gap-3">
          <span className="relative grid h-11 w-11 shrink-0 place-items-center rounded-full border border-amber-200/60 bg-[radial-gradient(circle_at_35%_28%,#fdf3c8,#c9a250_52%,#6d5218)] font-display text-[17px] font-black text-[#0a0f1e] shadow-[0_0_30px_-8px_rgba(246,222,148,0.95)]">
            BL
          </span>
          <div className="min-w-0">
            <p className="font-display text-[24px] font-black leading-none tracking-[0.08em] gold-text">BATTLELINGO</p>
            <p className="mt-1 truncate font-display text-[10px] uppercase leading-none tracking-[0.3em] text-amber-100/60">
              Escape Championship · 25 Doors
            </p>
          </div>
        </div>

        <div className="ml-2 flex items-center gap-3 rounded-full border border-amber-200/25 bg-black/35 px-5 py-2 shadow-[inset_0_1px_0_rgba(255,241,196,0.12)]">
          <span className="font-display text-[14px] font-semibold text-slate-300">25문항 방탈출</span>
          <span className="h-4 w-px bg-amber-200/25" />
          <span className="font-display text-[14px] font-semibold text-slate-300">{room?.language === "en" ? "English" : "한국어"}</span>
          <span className="h-4 w-px bg-amber-200/25" />
          <span className="font-display text-[14px] font-bold text-white">CODE {room?.code || "----"}</span>
        </div>

        <div className="ml-auto flex items-center justify-end gap-3">
          <span className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 font-display text-[13px] font-bold tracking-[0.14em] ${ui.tone}`}>
            <span className={`h-2 w-2 rounded-full ${ui.dot} ${status === "live" ? "animate-pulse" : ""}`} />
            {status === "live" ? "LIVE" : ui.text}
          </span>
          <span className="inline-flex items-center gap-2 rounded-full border border-amber-200/20 bg-black/40 px-3.5 py-1.5 font-display text-[13px] tabular-nums text-slate-200">
            <Eye className="h-4 w-4 text-amber-200/70" /> {(rows.length || 0).toLocaleString("en-US")}
          </span>
        </div>
      </header>

      <div className="relative grid min-h-0 flex-1 gap-3" style={{ gridTemplateColumns: "minmax(0,1fr) 375px" }}>
        <div className="flex min-h-0 flex-col gap-3">
          {/* 경과 시간 + 2분할 집중 선수 */}
          <div className="flex h-[112px] shrink-0 items-center gap-3">
            <div className="bt-gold relative flex h-[112px] w-[286px] shrink-0 flex-col justify-center overflow-hidden px-4">
              <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_20%_10%,rgba(246,222,148,0.14),transparent_62%)]" />
              <p className="relative font-display text-[11px] font-semibold uppercase tracking-[0.2em] text-amber-100/70">경과 시간</p>
              <p className="relative mt-1 font-display text-[38px] font-black leading-none tabular-nums text-white">
                {formatEscapeTime(elapsed)}
              </p>
              <p className="relative mt-1.5 flex items-center gap-1.5 text-[12.5px] text-slate-400">
                <DoorOpen className="h-3.5 w-3.5 text-amber-200" />
                완주 <span className="font-display font-bold text-emerald-200">{escapedRows.length}</span> / {rows.length || 0}명
              </p>
            </div>
            <FocusPanel player={slotA} slot="SPLIT A" tone="cyan" now={now} questionSet={room?.questionSet} ko={ko} />
            <FocusPanel player={slotB} slot="SPLIT B" tone="violet" now={now} questionSet={room?.questionSet} ko={ko} />
          </div>

          {/* 2분할 선수 미로 */}
          <div className="relative grid min-h-0 flex-1 gap-3" style={{ gridTemplateColumns: "1fr 1fr" }}>
            {/* 탈출 배너 — 방금 누가 탈출했는지 화면 위에 띄운다. */}
            {freshEscape ? (
              <div className="pointer-events-none absolute left-1/2 top-2 z-30 -translate-x-1/2">
                <div className="flex items-center gap-3 rounded-2xl border border-emerald-300/70 bg-[linear-gradient(100deg,rgba(16,185,129,0.95),rgba(202,138,4,0.92))] px-6 py-2.5 shadow-[0_12px_40px_-8px_rgba(16,185,129,0.85)]">
                  <span className="animate-pulse text-[26px] leading-none">🎉</span>
                  <div className="min-w-0">
                    <p data-no-i18n className="truncate font-display text-[20px] font-black leading-none text-white drop-shadow">
                      {freshEscape.name} {ko ? "탈출 성공!" : "ESCAPED!"}
                    </p>
                    <p className="mt-1 font-display text-[13px] font-bold tabular-nums text-emerald-50">
                      {ko ? "기록" : "TIME"} {formatEscapeTime(freshEscape.escapedMs)} · {ko ? "현재" : "now"} {escapeRank}
                      {ko ? "위" : "#"}
                    </p>
                  </div>
                </div>
              </div>
            ) : null}
            {[slotA, slotB].map((player, index) => {
              const cyan = index === 0;
              const doors = Math.min(ESCAPE_DOORS, Number(player?.doors) || 0);
              const escaped = player?.escapedMs != null;
              return (
                <div key={index} className="bt-gold-dark flex min-h-0 flex-col overflow-hidden">
                  <div
                    className={`flex h-[54px] shrink-0 items-center gap-2.5 border-b px-3 ${
                      cyan ? "border-cyan-400/20 bg-cyan-400/[0.06]" : "border-violet-400/20 bg-violet-400/[0.06]"
                    }`}
                  >
                    <span
                      className={`rounded-md border px-2 py-0.5 font-display text-[10.5px] font-bold tracking-[0.16em] ${
                        cyan ? "border-cyan-400/60 bg-cyan-500/20 text-cyan-100" : "border-violet-400/60 bg-violet-500/20 text-violet-100"
                      }`}
                    >
                      SPLIT {cyan ? "A" : "B"}
                    </span>
                    {showLiveBadge && !escaped && (
                      <span className="inline-flex items-center gap-1 rounded bg-rose-500/20 px-1.5 py-0.5 font-display text-[10.5px] font-bold uppercase tracking-[0.12em] text-rose-200">
                        <Radio className="h-3 w-3" /> LIVE
                      </span>
                    )}
                    <p data-no-i18n className="min-w-0 flex-1 truncate text-[19px] font-bold text-white">
                      {player?.name || "선수 대기"}
                    </p>
                    <span className={`shrink-0 font-display text-[16px] font-bold tabular-nums ${cyan ? "text-cyan-200" : "text-violet-200"}`}>
                      문 {doors}/{ESCAPE_DOORS}
                    </span>
                    {(() => {
                      const state = playerStateOf(player, now);
                      const cfg = PLAYER_STATE[state] || PLAYER_STATE.waiting;
                      return (
                        <span className={`inline-flex shrink-0 items-center gap-1 rounded-lg border px-2 py-1 font-display text-[12px] font-bold ${cfg.tone}`}>
                          <span className={`h-1.5 w-1.5 rounded-full ${cfg.dot} ${state === "quiz" || state === "locked" ? "animate-pulse" : ""}`} />
                          {state === "quiz"
                            ? `${KIND_ICON[player?.activeKind || questionKindOf(room?.questionSet, player?.activeDoor)] || "🔒"} ${stateText(state, ko, player, now)}`
                            : state === "escaped"
                              ? `🎉 ${ko ? "탈출" : "Escaped"}`
                              : stateText(state, ko, player, now)}
                        </span>
                      );
                    })()}
                    <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-amber-200/20 bg-black/35 px-2 py-1 font-display text-[13px] tabular-nums text-amber-100">
                      <Timer className="h-3.5 w-3.5 text-amber-200/70" />
                      {escaped ? formatEscapeTime(player.escapedMs) : formatEscapeTime(startedAt ? elapsed : 0)}
                    </span>
                  </div>
                  <EscapeSpectatorMap
                    bare
                    map={map}
                    player={player}
                    others={rows.filter((row) => row.uid !== player?.uid)}
                    accent={cyan ? "#22d3ee" : "#a78bfa"}
                    language={room?.language}
                    startedAt={startedAt}
                    now={now}
                    heightClass="h-[660px] w-full"
                  />
                  <div className="flex h-[44px] shrink-0 items-center gap-3 border-t border-amber-200/15 bg-[#050b18]/80 px-3 text-[12.5px] text-slate-400">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-emerald-400" /> 연 문
                    </span>
                    {["easy", "normal", "boss"].map((tier) => (
                      <span key={tier} className="inline-flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full" style={{ background: ESCAPE_TIERS[tier].color }} /> {ESCAPE_TIERS[tier].ko}
                      </span>
                    ))}
                    <span className="ml-auto font-display text-[12px] text-slate-500">
                      {escaped
                        ? `${ko ? "탈출 기록" : "Escaped in"} ${formatEscapeTime(player.escapedMs)}`
                        : player?.activeDoor
                          ? `${KIND_ICON[player?.activeKind || questionKindOf(room?.questionSet, player.activeDoor)] || "🔒"} ${player.activeDoor} ${ko ? "푸는 중" : "solving"}`
                          : `${ko ? "닉네임·위치 1.2초 동기화" : "name · position sync 1.2s"}`}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* 우측 열 */}
        <div className="flex min-h-0 flex-col gap-3">
          <div className="bt-gold flex min-h-0 flex-1 flex-col overflow-hidden">
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-amber-200/20 px-3 py-2.5">
              <p className="inline-flex items-center gap-1.5 font-display text-[12px] font-semibold uppercase tracking-[0.16em] text-amber-100/90">
                <Trophy className="h-4 w-4 text-amber-300" /> 실시간 순위
              </p>
              <span className="font-display text-[11.5px] text-slate-400">{rows.length}명</span>
            </div>
            <div className="min-h-0 flex-1 overflow-hidden">
              {rows.length === 0 ? (
                <p className="px-3 py-8 text-center text-[13.5px] text-slate-500">참가자를 기다리는 중입니다.</p>
              ) : (
                rows.slice(0, 9).map((row) => (
                  <RankRow
                    key={row.uid}
                    row={row}
                    active={row.uid === slotA?.uid || row.uid === slotB?.uid}
                    onPick={() => onFocus?.(row.uid)}
                    now={now}
                    ko={ko}
                    questionSet={room?.questionSet}
                  />
                ))
              )}
            </div>
            <div className="shrink-0 border-t border-amber-200/15 bg-black/25 px-3 py-2 text-[11.5px] leading-relaxed text-slate-400">
              <p className="inline-flex items-center gap-1.5 font-display text-[10.5px] uppercase tracking-[0.14em] text-slate-300">
                <DoorOpen className="h-3.5 w-3.5 text-amber-200" /> 진행 규칙
              </p>
              <p className="mt-1">25개 문 · 오답 5초 잠금 · 탈출 시간 우선, 동률은 문 수·오답 순</p>
            </div>
            <div className="grid shrink-0 grid-cols-3 gap-2 border-t border-amber-200/15 bg-black/30 px-2.5 py-2">
              {[
                { label: "완주", value: `${escapedRows.length}/${rows.length || 0}` },
                {
                  label: "평균 문",
                  value: rows.length ? (rows.reduce((sum, row) => sum + Math.min(ESCAPE_DOORS, Number(row.doors) || 0), 0) / rows.length).toFixed(1) : "0",
                },
                { label: "총 오답", value: rows.reduce((sum, row) => sum + (Number(row.penalties) || 0), 0) },
              ].map((stat) => (
                <div key={stat.label} className="bt-gold-soft px-2 py-1.5 text-center">
                  <p className="font-display text-[10px] uppercase tracking-[0.12em] text-slate-400">{stat.label}</p>
                  <p className="font-display text-[17px] font-bold tabular-nums text-white">{stat.value}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="bt-gold shrink-0 p-3">
            <p className="font-display text-[12px] font-semibold uppercase tracking-[0.16em] text-amber-100/80">문 등급</p>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {["easy", "normal", "boss"].map((tier) => {
                const info = ESCAPE_TIERS[tier];
                return (
                  <div key={tier} className="bt-gold-soft px-2 py-1.5 text-center">
                    <span className="mx-auto block h-1.5 w-8 rounded-full" style={{ background: info.color }} />
                    <p className="mt-1 text-[12.5px] font-semibold" style={{ color: info.color }}>
                      {info.ko}
                    </p>
                    <p className="font-display text-[14.5px] font-bold tabular-nums text-white">{tierCounts[tier] || 0}</p>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="bt-gold flex h-[128px] shrink-0 items-center gap-3 p-3">
            <div className="min-w-0 flex-1">
              <p className="font-display text-[10px] uppercase tracking-[0.2em] text-amber-100/70">JOIN THE AUDIENCE</p>
              <p className="mt-1 text-[15px] font-bold leading-snug text-white">관중도 함께 풀어보세요!</p>
              <p className="mt-1 text-[11.5px] leading-snug text-slate-400">QR로 접속해 배틀링고 방탈출에 바로 도전!</p>
            </div>
            {qrSrc ? (
              <img src={qrSrc} alt="배틀링고 접속 QR" className="h-[100px] w-[100px] shrink-0 rounded-lg border border-amber-200/40 bg-white p-1" />
            ) : (
              <span className="grid h-[100px] w-[100px] shrink-0 place-items-center rounded-lg border border-amber-200/40 text-slate-600">
                <QrCode className="h-8 w-8" />
              </span>
            )}
          </div>

          <div className="bt-gold flex h-[116px] shrink-0 flex-col justify-center px-3">
            <p className="inline-flex items-center gap-1.5 font-display text-[11px] font-semibold uppercase tracking-[0.16em] text-amber-200">
              <Radio className="h-4 w-4" /> 방탈출 대회 정보
            </p>
            <p data-no-i18n className="mt-1.5 line-clamp-1 text-[16px] font-bold leading-snug text-white">{room?.title || "25문항 방탈출 대회"}</p>
            <p data-no-i18n className="mt-0.5 line-clamp-1 text-[12px] text-slate-400">
              {eventName && eventName !== (room?.title || "")
                ? eventName
                : `${room?.maxPlayers || 16}명 정원 · 방 코드 ${room?.code || "-"}`}
            </p>
          </div>
        </div>
      </div>

      <BroadcastTicker
        lines={feed}
        lang={tickerLang}
        onLang={setTickerLang}
        program={eventName || room?.title || "BATTLELINGO ESCAPE CHAMPIONSHIP"}
        next={room?.code ? `CODE ${room.code}` : ""}
      />
    </div>
  );
}
