import { useEffect, useMemo, useRef, useState } from "react";
import { Crown, DoorOpen, Eye, Flame, QrCode, Radio, Timer, TrendingUp, Trophy } from "lucide-react";
import EscapeSpectatorMap from "@/components/escape/EscapeSpectatorMap";
import EscapeTeamScoreboard from "@/components/escape/EscapeTeamScoreboard";
import EscapeFirstFinishCelebration from "@/components/escape/EscapeFirstFinishCelebration";
import { fireWinConfetti } from "@/lib/confetti";
import { playFanfare, unlockAudio } from "@/lib/fanfare";
import BroadcastTicker from "./BroadcastTicker";
import BroadcastSponsorBar, { SponsorCard } from "./BroadcastSponsorBar";
import EscapeQuestionStage from "./EscapeQuestionStage";
import AudienceQrModal, { qrImageUrl } from "./AudienceQr";
import { ESCAPE_DOORS, ESCAPE_TEAMS, ESCAPE_TIERS, escapeTeamOf, escapeTeamSizeOfRoom, formatEscapeTime, rankEscapePlayers } from "@/lib/escapeRoom";
import { demoEscapePlayers } from "@/lib/escapeDemo";
import { useEscapeFeed, useTickerLang } from "@/hooks/useBroadcastFeed";

// ================================================================
// 방탈출 25문항 대회의 16:9 중계 보드 — 챔피언십 골드 & 딥 네이비.
// ----------------------------------------------------------------
//  3단 구조 그대로(성헌님 지정 사진과 동일):
//    · 왼쪽  : 방 목록 레일(보드 밖, 접기/펼치기)
//    · 가운데: 무대 — 위에 경과 시간 + SPLIT A/B 요약, 아래를 정확히 좌우 2등분
//              SPLIT A = 방탈출 미로 게임 화면(전체 통합 / 개인 추적, 실시간 닉네임)
//              SPLIT B = 선택한 선수가 지금 푸는 문제(오답/정답 피드백)
//    · 오른쪽: 실시간 순위 · 완주/평균 문/총 오답 · 문 등급 · 공식 스폰서 · QR · 방 정보
//    · 아래  : 공식 스폰서 배너 바 + 다국어 실시간 티커
//  실제 플레이 화면이 아니라 방 DB에 동기화된 스냅샷(3초/문 통과 시)을 그린다.
// ================================================================

const STATUS = {
  waiting: { text: "대기 중", tone: "border-emerald-400/45 bg-emerald-400/12 text-emerald-100", dot: "bg-emerald-400" },
  countdown: { text: "카운트다운", tone: "border-amber-300/50 bg-amber-300/15 text-amber-100", dot: "bg-amber-300" },
  live: { text: "진행 중", tone: "border-rose-400/50 bg-rose-500/15 text-rose-100", dot: "bg-rose-500" },
  closed: { text: "종료", tone: "border-white/15 bg-white/[0.06] text-slate-300", dot: "bg-slate-400" },
};

const PLAYER_STATE = {
  waiting: { ko: "대기", en: "Waiting", tone: "border-white/20 bg-white/[0.06] text-slate-300", dot: "bg-slate-400" },
  explore: { ko: "미로 탐색", en: "Exploring", tone: "border-amber-200/35 bg-amber-300/10 text-amber-100", dot: "bg-amber-300" },
  quiz: { ko: "퀴즈 푸는 중", en: "Solving", tone: "border-cyan-300/50 bg-cyan-400/15 text-cyan-100", dot: "bg-cyan-400" },
  locked: { ko: "문 잠김", en: "Locked", tone: "border-rose-400/55 bg-rose-500/20 text-rose-100", dot: "bg-rose-500" },
  correct: { ko: "정답!", en: "Correct!", tone: "border-emerald-300/70 bg-emerald-400/25 text-emerald-50", dot: "bg-emerald-300" },
  escaped: { ko: "탈출 성공", en: "Escaped", tone: "border-emerald-300/60 bg-emerald-400/20 text-emerald-100", dot: "bg-emerald-400" },
};

// 제출 결과(정답) 가 방금 올라온 선수 — 중계 SPLIT A/B 카드 배지를 1.5초 동안 초록으로 보여 준다.
const RESULT_FRESH_MS = 1500;
function freshCorrectOf(player, now) {
  const res = player?.lastResult;
  if (!res || !res.doorId || !res.correct) return false;
  const at = Number(res.at) || 0;
  if (!at) return false;
  const delta = now - at;
  return delta >= 0 && delta < RESULT_FRESH_MS;
}

const KIND_ICON = { choice: "🔒", typing: "⌨️", order: "🧩", boss: "👑" };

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
function playerStateOf(player, now) {
  if (!player) return "waiting";
  if (player.escapedMs != null) return "escaped";
  if (Number(player.lockedUntil) > now) return "locked";
  if (freshCorrectOf(player, now)) return "correct";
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

// ── 무대 위 SPLIT A / SPLIT B 요약 카드 ─────────────────────────────
function SplitCard({ tone = "cyan", label, player, now = Date.now(), ko = true, subtitle = "", right = "", footer = "" }) {
  const cyan = tone === "cyan";
  const state = playerStateOf(player, now);
  const cfg = PLAYER_STATE[state] || PLAYER_STATE.waiting;
  const doors = Math.min(ESCAPE_DOORS, Number(player?.doors) || 0);
  return (
    <div className="bt-gold relative flex h-[96px] min-w-0 flex-1 flex-col justify-center gap-1 overflow-hidden px-3.5">
      <div
        className={`pointer-events-none absolute inset-0 ${
          cyan
            ? "bg-[linear-gradient(100deg,rgba(8,145,178,0.30),rgba(8,60,90,0.10)_52%,transparent_84%)]"
            : "bg-[linear-gradient(100deg,rgba(109,40,217,0.30),rgba(45,25,90,0.10)_52%,transparent_84%)]"
        }`}
      />
      <div className={`pointer-events-none absolute inset-y-0 left-0 w-[2px] ${cyan ? "bg-cyan-400/70" : "bg-violet-400/70"}`} />

      <div className="relative flex items-center justify-between gap-2">
        <span
          className={`rounded-md border px-1.5 py-0.5 font-display text-[9.5px] font-bold tracking-[0.14em] ${
            cyan ? "border-cyan-400/60 bg-cyan-500/20 text-cyan-100" : "border-violet-400/60 bg-violet-500/20 text-violet-100"
          }`}
        >
          {label}
        </span>
        <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-display text-[10px] font-bold ${cfg.tone}`}>
          <span className={`h-1.5 w-1.5 rounded-full ${cfg.dot} ${state === "locked" || state === "quiz" ? "animate-pulse" : ""}`} />
          {player?.escapedMs != null ? (ko ? "탈출 완료" : "Escaped") : stateText(state, ko, player, now)}
        </span>
      </div>

      <div className="relative flex items-end justify-between gap-2">
        <p className="flex min-w-0 items-center gap-1.5">
          {escapeTeamOf(player) ? (
            <span
              className="shrink-0 rounded px-1.5 py-0.5 font-display text-[10px] font-bold leading-none"
              style={{ background: ESCAPE_TEAMS[escapeTeamOf(player)].soft, color: ESCAPE_TEAMS[escapeTeamOf(player)].color }}
            >
              {ESCAPE_TEAMS[escapeTeamOf(player)].icon} {ESCAPE_TEAMS[escapeTeamOf(player)].ko}
            </span>
          ) : null}
          <span data-no-i18n className="min-w-0 truncate font-display text-[21px] font-bold leading-none text-white">
            {player?.name || (ko ? "선수 대기" : "Waiting")}
          </span>
        </p>
        <p className="shrink-0 font-display text-[19px] font-bold leading-none tabular-nums text-white">
          <span className={cyan ? "text-cyan-200" : "text-violet-200"}>{doors}</span>
          <span className="text-[13px] text-slate-400"> / {ESCAPE_DOORS}</span>
        </p>
      </div>

      <div className="relative flex items-center justify-between gap-2 text-[11px] leading-none text-slate-400">
        <span data-no-i18n className="min-w-0 truncate">{subtitle}</span>
        <span className="shrink-0 font-display">{right || footer}</span>
      </div>
    </div>
  );
}

// ── 오른쪽 사이드바 — 실시간 순위 한 줄(누르면 SPLIT B 선수가 바뀐다) ──
function RankRow({ row, active, onPick, now = Date.now(), ko = true, questionSet = [] }) {
  const doors = Math.min(ESCAPE_DOORS, Number(row.doors) || 0);
  const state = playerStateOf(row, now);
  const cfg = PLAYER_STATE[state] || PLAYER_STATE.waiting;
  const lastKind = row.lastDoorKind || questionKindOf(questionSet, row.lastDoorId);
  return (
    <button
      type="button"
      onClick={onPick}
      title={stateText(state, ko, row, now)}
      className={`flex w-full items-center gap-2 border-b border-white/5 px-2.5 py-1.5 text-left transition last:border-0 ${
        active ? "bg-amber-200/[0.09]" : "hover:bg-white/[0.04]"
      }`}
    >
      {escapeTeamOf(row) ? (
        <span className="h-6 w-[3px] shrink-0 rounded-full" style={{ background: ESCAPE_TEAMS[escapeTeamOf(row)].color }} />
      ) : null}
      <span
        className={`grid h-5 w-5 shrink-0 place-items-center rounded font-display text-[10.5px] font-bold ${
          row.rank === 1
            ? "bg-gradient-to-br from-amber-200 to-amber-400 text-[#1a1204]"
            : row.rank === 2
              ? "bg-slate-300 text-[#101623]"
              : row.rank === 3
                ? "bg-amber-700 text-white"
                : "bg-white/10 text-slate-300"
        }`}
      >
        {row.rank === 1 ? <Crown className="h-3 w-3" /> : row.rank}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1">
          <p data-no-i18n className="min-w-0 truncate text-[12.5px] font-semibold text-slate-100">
            {row.name || "PLAYER"}
          </p>
          {lastKind ? <span className="shrink-0 text-[9.5px] leading-none opacity-80">{KIND_ICON[lastKind] || "🎯"}</span> : null}
          {active && <span className="shrink-0 rounded bg-amber-300/20 px-1 py-0.5 font-display text-[8.5px] font-bold text-amber-100">SPLIT B</span>}
          <span className={`ml-auto h-1.5 w-1.5 shrink-0 rounded-full ${cfg.dot}`} />
        </div>
        <div className="mt-1 flex items-center gap-1.5">
          <div className="h-1 flex-1 overflow-hidden rounded-full bg-white/10">
            <div
              className={`h-full rounded-full ${row.escaped ? "bg-emerald-400" : "bg-gradient-to-r from-amber-300 to-amber-200"}`}
              style={{ width: `${(doors / ESCAPE_DOORS) * 100}%` }}
            />
          </div>
          <span className="shrink-0 font-display text-[10px] tabular-nums text-slate-400">{doors}/{ESCAPE_DOORS}</span>
        </div>
      </div>
    </button>
  );
}

export default function EscapeBroadcastBoard({
  room,
  players = [],
  focusUids = [],
  onFocus,
  map,
  questions = null,
  siteUrl = "",
  eventName = "",
  config = null,
  soundOn = true,
}) {
  const now = useClock(Boolean(room));
  const status = statusOf(room, now);
  // 아직 시작 전(대기실)인지 — 미로가 열리지 않았으므로 "달리는 중" 대신 대기실로 보여 준다.
  const inLobby = status === "waiting";
  const ui = STATUS[status] || STATUS.waiting;
  const startedAt = Number(room?.startedAt) || 0;
  const elapsed = startedAt ? Math.max(0, now - startedAt) : 0;
  // SPLIT A 미로: 기본은 전체 통합, 선수를 고르면 그 선수 추적.
  const [viewMode, setViewMode] = useState("all");
  const [selectedUid, setSelectedUid] = useState("");

  const rows = useMemo(() => {
    // 데모 방(컨트롤 타워에서 연 30명 테스트)은 방장 1명만 있어도 30명이 달린다.
    // (2026-12-18 06시 병합 때 빠졌던 30명 중계 복원)
    if (room?.demo && players.length <= 1 && map) {
      return rankEscapePlayers(
        demoEscapePlayers({ map, count: 30, startedAt: startedAt || now, now, seed: room.mapSeed || 1 }),
      ).map((row, index) => ({ ...row, rank: index + 1 }));
    }
    const byUid = {};
    players.forEach((player, index) => {
      byUid[player.uid || `p${index}`] = player;
    });
    // 닉네임·문 수·탈출 기록은 표준 순위 규칙(탈출 기록 → 문 수 → 오답)을 그대로 쓴다.
    return rankEscapePlayers(byUid).map((row, index) => ({ ...row, rank: index + 1 }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [players, room?.demo, room?.mapSeed, map, startedAt, Math.floor(now / 500)]);

  const escapedRows = rows.filter((row) => row.escaped);
  const runningCount = rows.filter((row) => !row.escaped).length;
  const focus = focusUids.map((uid) => rows.find((row) => row.uid === uid)).filter(Boolean);
  // 기본 대상 — 손으로 고른 선수 → 지금 문제를 풀고 있는 선수 → 달리는 선수 → 집중 선수 → 1순위.
  // (탈출을 마친 선수만 잡혀 오른쪽에 "탈출 완료" 카드만 뜨는 일을 막는다.)
  const explicitRow = rows.find((row) => row.uid === selectedUid) || null;
  // 방금 정답을 낸 선수 → 지금 문제를 풀고 있는 선수 → 달리는 선수 → 집중 선수 → 1순위.
  const answeringRow = rows.find((row) => row.escapedMs == null && freshCorrectOf(row, now)) || null;
  const liveRow =
    answeringRow || rows.find((row) => row.escapedMs == null && row.activeDoor) || rows.find((row) => row.escapedMs == null) || null;
  const selectedRow = explicitRow || liveRow || focus[0] || rows[0] || null;
  const averageDoors = rows.length
    ? (rows.reduce((sum, row) => sum + Math.min(ESCAPE_DOORS, Number(row.doors) || 0), 0) / rows.length).toFixed(1)
    : "0.0";
  const misses = rows.reduce((sum, row) => sum + (Number(row.penalties) || 0), 0);
  const tierCounts = room?.tierCounts || { easy: 12, normal: 10, boss: 3 };

  const ko = room?.language !== "en";
  const teamSize = escapeTeamSizeOfRoom(room);
  const teamRoom = teamSize > 0;

  // 🎉 1등 완주 축하 — 방에 기록된 firstFinish(방마다 한 번)를 중계 화면에서 처음 본 순간 딱 한 번 띄운다.
  //   팡파레 폭죽 + 효과음 + "🎉 [닉네임] 님이 1등으로 탈출했습니다!" 배너(3.8초 뒤 자동 닫힘·[확인] 가능)
  const firstFinish = room?.firstFinish && room.firstFinish.uid ? room.firstFinish : null;
  const [firstOpen, setFirstOpen] = useState(false);
  const firstCelebratedRef = useRef("");
  useEffect(() => {
    if (!firstFinish) return;
    const key = `${firstFinish.uid}|${Number(firstFinish.at) || 0}`;
    if (firstCelebratedRef.current === key) return;
    firstCelebratedRef.current = key;
    // 이미 한참 전에 난 1등(60초 이상 전) — 중계를 늦게 열었을 때 다시 띄우지 않는다.
    const age = Date.now() - (Number(firstFinish.at) || 0);
    if (age > 60000) return;
    setFirstOpen(true);
    fireWinConfetti({ intensity: 1.6 });
    if (soundOn) {
      unlockAudio();
      playFanfare();
    }
  }, [firstFinish?.uid, firstFinish?.at, soundOn]); // eslint-disable-line react-hooks/exhaustive-deps
  const [tickerLang, setTickerLang] = useTickerLang();
  const feed = useEscapeFeed({ rows, lang: tickerLang, eventName: eventName || room?.title || "" });

  // QR 은 1920→화면 축소율(0.5~0.75)을 감안해 기본 카드에서도 크게 그린다.
  // 카드를 누르면 화면 중앙에 초대형 QR 모달이 뜬다(AudienceQrModal).
  const qrSrc = qrImageUrl(siteUrl, 560);
  const [qrZoom, setQrZoom] = useState(false);

  const pickPlayer = (uid) => {
    if (!uid) return;
    setSelectedUid(uid);
    onFocus?.(uid);
    setViewMode("single");
  };

  const selectedState = playerStateOf(selectedRow, now);
  const activeKind = selectedRow?.activeKind || questionKindOf(room?.questionSet, selectedRow?.activeDoor);

  return (
    <div
      translate="no"
      className="notranslate bt-navy relative flex h-[1080px] w-[1920px] flex-col gap-3 overflow-hidden p-3 text-slate-100"
    >
      <div className="pointer-events-none absolute -left-32 top-0 h-[720px] w-[860px] bg-[radial-gradient(circle_at_top_left,rgba(8,145,178,0.22),transparent_66%)]" />
      <div className="pointer-events-none absolute -right-32 top-0 h-[720px] w-[860px] bg-[radial-gradient(circle_at_top_right,rgba(109,40,217,0.2),transparent_66%)]" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[420px] bg-[radial-gradient(ellipse_at_50%_120%,rgba(246,222,148,0.14),transparent_68%)]" />
      <div className="pointer-events-none absolute inset-0 opacity-[0.09] arena-grid" />

      {/* ── 상단 헤더 ─────────────────────────────────────────── */}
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

        {teamRoom ? (
          <EscapeTeamScoreboard players={rows} map={map} language={room?.language} compact teamSize={teamSize} className="shrink-0" />
        ) : null}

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

      {/* ── 3단: 가운데 무대(2등분) + 오른쪽 사이드바 ────────── */}
      <div className="relative grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_404px] gap-3">
        {/* 가운데 무대 */}
        <div className="flex min-h-0 min-w-0 flex-col gap-[10px]">
          {/* 경과 시간 + SPLIT A/B 요약 */}
          <div className="flex h-[96px] shrink-0 gap-[10px]">
            <div className="bt-gold relative flex w-[200px] shrink-0 flex-col justify-center overflow-hidden px-3.5">
              <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_20%_10%,rgba(246,222,148,0.14),transparent_62%)]" />
              <p className="relative font-display text-[10px] font-semibold uppercase tracking-[0.2em] text-amber-100/70">경과 시간</p>
              <p className="relative mt-1 font-display text-[29px] font-black leading-none tabular-nums text-white">
                {formatEscapeTime(elapsed)}
              </p>
              <p className="relative mt-1.5 flex items-center gap-1.5 text-[11.5px] leading-none text-slate-400">
                <DoorOpen className="h-3.5 w-3.5 text-amber-200" />
                완주 <span className="font-display font-bold text-emerald-200">{escapedRows.length}</span> / {rows.length || 0}명
              </p>
            </div>

            <SplitCard
              tone="cyan"
              label="SPLIT A"
              player={selectedRow}
              now={now}
              ko={ko}
              subtitle={
                viewMode === "all"
                  ? inLobby
                    ? `🌐 전체 통합 · 대기실 ${rows.length}명`
                    : `🌐 전체 통합 · ${runningCount}명 달리는 중`
                  : `👤 ${selectedRow?.name || "선수"} 개인 추적`
              }
              right={viewMode === "all" ? `완주 ${escapedRows.length}/${rows.length || 0}` : `오답 ${Number(selectedRow?.penalties) || 0}`}
            />

            <SplitCard
              tone="violet"
              label="SPLIT B"
              player={selectedRow}
              now={now}
              ko={ko}
              subtitle={
                inLobby && !selectedRow?.activeDoor
                  ? ko ? "대기실 · 경기 시작 전" : "Lobby · not started"
                  : selectedRow?.activeDoor
                    ? `${KIND_ICON[activeKind] || "🔒"} ${selectedRow.activeDoor} ${ko ? "푸는 중" : "solving"}`
                    : selectedRow?.escapedMs != null
                      ? ko ? "탈출 완료 · 기록" : "escaped"
                      : ko ? "다음 문을 찾는 중" : "looking for a door"
              }
              right={`오답 ${Number(selectedRow?.penalties) || 0}`}
            />
          </div>

          {/* 좌우 2등분 — SPLIT A 미로 / SPLIT B 지금 푸는 문제 */}
          <div className="grid min-h-0 flex-1 grid-cols-2 gap-[10px]">
            {/* SPLIT A — 방탈출 게임 화면 */}
            <div className="bt-gold-dark flex min-h-0 min-w-0 flex-col overflow-hidden">
              <div
                className={`flex h-[50px] shrink-0 items-center gap-2 border-b px-2.5 ${
                  viewMode === "all" ? "border-cyan-400/25 bg-cyan-400/[0.06]" : "border-violet-400/25 bg-violet-400/[0.06]"
                }`}
              >
                <span className="shrink-0 rounded border border-cyan-400/50 bg-cyan-500/15 px-1.5 py-0.5 font-display text-[9.5px] font-bold tracking-[0.12em] text-cyan-100">
                  SPLIT A
                </span>
                <div className="flex shrink-0 gap-0.5 rounded-md border border-white/15 bg-black/35 p-0.5">
                  {[
                    { id: "all", label: "🌐 전체 통합" },
                    { id: "single", label: "👤 개인 추적" },
                  ].map((option) => (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => setViewMode(option.id)}
                      className={`rounded px-1.5 py-0.5 font-display text-[10.5px] font-bold transition ${
                        viewMode === option.id ? "bg-amber-300 text-[#1a1204]" : "text-slate-300 hover:text-white"
                      }`}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
                <p data-no-i18n className="min-w-0 flex-1 truncate text-[12.5px] font-bold text-white">
                  {viewMode === "all" ? (inLobby ? `${rows.length}명 대기실` : `${runningCount}명 달리는 중`) : selectedRow?.name || "선수 대기"}
                </p>
                <span className="shrink-0 rounded border border-amber-200/20 bg-black/35 px-1.5 py-0.5 font-display text-[10.5px] tabular-nums text-amber-100">
                  {viewMode === "single"
                    ? `문 ${Math.min(ESCAPE_DOORS, Number(selectedRow?.doors) || 0)}/${ESCAPE_DOORS}`
                    : `완주 ${escapedRows.length}/${rows.length || 0}`}
                </span>
                <span className="hidden shrink-0 items-center gap-1 font-display text-[10.5px] tabular-nums text-slate-400 sm:inline-flex">
                  <Timer className="h-3 w-3" /> {formatEscapeTime(elapsed)}
                </span>
              </div>
              <EscapeSpectatorMap
                bare
                map={map}
                player={viewMode === "single" ? selectedRow : null}
                others={viewMode === "all" ? rows : rows.filter((row) => row.uid !== selectedRow?.uid)}
                accent="#22d3ee"
                showAll={viewMode === "all"}
                labelTop={5}
                language={room?.language}
                startedAt={startedAt}
                now={now}
                heightClass="h-[612px] w-full"
                onSelectPlayer={pickPlayer}
              />
              <div className="flex h-[34px] shrink-0 items-center gap-2.5 border-t border-amber-200/15 bg-[#050b18]/80 px-2.5 text-[11px] text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-emerald-400" /> 연 문
                </span>
                {["easy", "normal", "boss"].map((tier) => (
                  <span key={tier} className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full" style={{ background: ESCAPE_TIERS[tier].color }} /> {ESCAPE_TIERS[tier].ko}
                  </span>
                ))}
                <span data-testid="escape-broadcast-exit-legend" className="inline-flex items-center gap-1.5 text-amber-200">
                  <span className="h-2.5 w-2.5 rounded-sm bg-amber-300 ring-1 ring-amber-100/70" /> 🚪 EXIT 출구
                </span>
                <span className="ml-auto truncate font-display text-[10.5px] text-slate-500">
                  {viewMode === "all"
                    ? "선수 아이콘을 클릭하면 오른쪽이 그 선수 문제로 바뀝니다"
                    : "아이콘 클릭 · 닉네임·위치 1.2초 동기화"}
                </span>
              </div>
            </div>

            {/* SPLIT B — 선택한 선수가 지금 푸는 문제 */}
            <div className="min-h-0 min-w-0">
              <EscapeQuestionStage room={room} player={selectedRow} now={now} ko={ko} questions={questions} map={map} />
            </div>
          </div>
        </div>

        {/* 오른쪽 사이드바 */}
        <aside className="flex min-h-0 flex-col gap-2">
          <div className="bt-gold flex min-h-0 flex-1 flex-col overflow-hidden">
            <div className="flex h-[26px] shrink-0 items-center gap-1.5 border-b border-amber-200/20 px-2.5">
              <p className="inline-flex items-center gap-1 font-display text-[10.5px] font-semibold uppercase tracking-[0.14em] text-amber-100/90">
                <Trophy className="h-3.5 w-3.5 text-amber-300" /> 실시간 순위
              </p>
              <span className="font-display text-[10px] text-slate-400">{rows.length}명</span>
              <span className="ml-auto inline-flex items-center gap-1 font-display text-[9px] text-slate-500">
                <Radio className="h-2.5 w-2.5 text-rose-400" /> 누르면 SPLIT B 전환
              </span>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">
              {rows.length === 0 ? (
                <p className="px-3 py-8 text-center text-[12px] text-slate-500">참가자를 기다리는 중입니다.</p>
              ) : (
                rows.slice(0, Math.max(12, Math.min(30, rows.length))).map((row) => (
                  <RankRow
                    key={row.uid}
                    row={row}
                    active={row.uid === selectedRow?.uid}
                    onPick={() => pickPlayer(row.uid)}
                    now={now}
                    ko={ko}
                    questionSet={room?.questionSet}
                  />
                ))
              )}
            </div>
          </div>

          {/* 완주 / 평균 문 / 총 오답 */}
          <div className="grid h-[64px] shrink-0 grid-cols-3 gap-2">
            {[
              { label: "완주", value: `${escapedRows.length}/${rows.length || 0}` },
              { label: "평균 문", value: averageDoors },
              { label: "총 오답", value: misses },
            ].map((stat) => (
              <div key={stat.label} className="bt-gold-soft flex flex-col items-center justify-center gap-1">
                <p className="font-display text-[9px] uppercase tracking-[0.1em] text-slate-400">{stat.label}</p>
                <p className="font-display text-[17px] font-black leading-none tabular-nums text-white">{stat.value}</p>
              </div>
            ))}
          </div>

          {/* 문 등급 */}
          <div className="bt-gold flex h-[58px] shrink-0 items-center gap-2 px-2.5">
            <span className="font-display text-[9px] uppercase leading-tight tracking-[0.1em] text-slate-400">
              문
              <br />
              등급
            </span>
            {["easy", "normal", "boss"].map((tier) => (
              <div key={tier} className="flex min-w-0 flex-1 flex-col items-center gap-0.5">
                <span className="h-1.5 w-6 rounded-full" style={{ background: ESCAPE_TIERS[tier].color }} />
                <span className="truncate text-[10px] text-slate-400">{ESCAPE_TIERS[tier].ko}</span>
                <span className="font-display text-[12px] font-bold leading-none tabular-nums text-white">
                  {Number(tierCounts[tier]) || 0}
                </span>
              </div>
            ))}
          </div>

          {/* 공식 스폰서 배너 전용 공간 (관리자 배너 연동) */}
          <SponsorCard config={config} />

          {/* 관중 QR — 기본 크기부터 큼직하게, 누르면 중앙에 초대형 QR */}
          <button
            type="button"
            onClick={() => setQrZoom(true)}
            title="눌러서 QR 크게 보기"
            className="bt-gold group/qr relative flex h-[148px] shrink-0 items-center gap-3 px-2.5 text-left transition hover:ring-1 hover:ring-amber-200/50"
          >
            {qrSrc ? (
              <img
                src={qrSrc}
                alt="배틀링고 접속 QR"
                className="h-[124px] w-[124px] shrink-0 rounded-xl border border-amber-200/40 bg-white p-2"
              />
            ) : (
              <span className="grid h-[124px] w-[124px] shrink-0 place-items-center rounded-xl border border-amber-200/40 text-slate-600">
                <QrCode className="h-12 w-12" />
              </span>
            )}
            <div className="min-w-0 flex-1 leading-tight">
              <p className="font-display text-[9.5px] uppercase tracking-[0.18em] text-amber-100/60">Join the audience</p>
              <p className="mt-1 truncate text-[14px] font-bold text-white">관중도 함께 풀어보세요!</p>
              <p className="mt-1 line-clamp-2 text-[11px] leading-snug text-slate-400">
                휴대폰으로 QR을 찍으면 중계·참여 화면이 열립니다
              </p>
              <p className="mt-1.5 inline-flex items-center gap-1 rounded-md border border-amber-200/30 bg-black/35 px-1.5 py-0.5 font-display text-[10px] font-bold text-amber-100 group-hover/qr:border-amber-200/70">
                <QrCode className="h-3 w-3" /> QR 크게 보기
              </p>
            </div>
          </button>

          {/* 방 정보 */}
          <div className="bt-gold flex h-[52px] shrink-0 items-center gap-2 px-2.5">
            <Flame className="h-4 w-4 shrink-0 text-amber-300" />
            <div className="min-w-0 flex-1 leading-tight">
              <p data-no-i18n className="truncate text-[12px] font-bold text-white">
                {eventName || room?.title || "25문항 방탈출 대회"}
              </p>
              <p className="mt-0.5 truncate font-display text-[9.5px] text-slate-400">
                {room?.hostName ? `방장 ${room.hostName} · ` : ""}CODE {room?.code || "-"}
              </p>
            </div>
            <span className="shrink-0 rounded-md border border-cyan-400/40 bg-cyan-400/10 px-1.5 py-0.5 font-display text-[9.5px] font-bold text-cyan-100">
              {runningCount}명 경주
            </span>
          </div>
        </aside>
      </div>

      {/* ── 관중 QR 확대 모달 ─────────────────────────────────── */}
      <AudienceQrModal
        open={qrZoom}
        onClose={() => setQrZoom(false)}
        siteUrl={siteUrl}
        code={room?.code || ""}
        label="관중 참여 QR"
      />

      {/* ── 공식 스폰서 배너 바 ───────────────────────────────── */}
      <BroadcastSponsorBar config={config} sponsorText={`${eventName || room?.title || "BATTLELINGO"} · ESCAPE 25`} />

      {/* ── 다국어 실시간 티커 ───────────────────────────────── */}
      <BroadcastTicker
        lines={feed}
        lang={tickerLang}
        onLang={setTickerLang}
        program={eventName || room?.title || "BATTLELINGO ESCAPE CHAMPIONSHIP"}
        next={room?.code ? `CODE ${room.code}` : ""}
      />

      {/* ── 🎉 1등 완주 축하 팡파레 (한 경기당 1번) ─────────────── */}
      {firstOpen && firstFinish ? (
        <EscapeFirstFinishCelebration
          finish={firstFinish}
          ko={ko}
          variant="broadcast"
          onClose={() => setFirstOpen(false)}
        />
      ) : null}
    </div>
  );
}
