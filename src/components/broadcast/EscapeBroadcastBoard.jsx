import { useEffect, useMemo, useState } from "react";
import { Crown, DoorOpen, Eye, Radio, TrendingUp, Trophy, Users } from "lucide-react";
import EscapeSpectatorMap from "@/components/escape/EscapeSpectatorMap";
import BroadcastTicker from "./BroadcastTicker";
import BroadcastSponsorBar from "./BroadcastSponsorBar";
import EscapeQuestionStage from "./EscapeQuestionStage";
import { ESCAPE_DOORS, ESCAPE_TIERS, formatEscapeTime, rankEscapePlayers } from "@/lib/escapeRoom";
import { useEscapeFeed, useTickerLang } from "@/hooks/useBroadcastFeed";

// ================================================================
// 방탈출 25문항 대회의 16:9 중계 보드 — 챔피언십 골드 & 딥 네이비.
// ----------------------------------------------------------------
//  화면은 딱 두 개로 나란히 놓인다(성헌님 요청: "화면이 두개 보이게").
//    왼쪽  큰 화면 : 방탈출 게임 화면 — 전체 통합 / 개인 추적 전환, 실시간 닉네임 이동,
//                   위쪽에 경과 시간·진행률.
//    오른쪽 큰 화면 : 선택한 선수가 지금 푸는 문제 — 4지선다·타이핑·나열·보스 진행,
//                   정답/오답 피드백, 아래 미니 실시간 순위(누르면 그 선수로 전환).
//  그 아래 공식 스폰서 배너 바 + 다국어 실시간 티커.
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
  escaped: { ko: "탈출 성공", en: "Escaped", tone: "border-emerald-300/60 bg-emerald-400/20 text-emerald-100", dot: "bg-emerald-400" },
};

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

// ── 오른쪽 아래 미니 실시간 순위 — 누르면 그 선수의 문제 화면으로 바뀐다.
function MiniRankCard({ row, active, onPick, now = Date.now(), ko = true, questionSet = [] }) {
  const doors = Math.min(ESCAPE_DOORS, Number(row.doors) || 0);
  const state = playerStateOf(row, now);
  const cfg = PLAYER_STATE[state] || PLAYER_STATE.waiting;
  const lastKind = row.lastDoorKind || questionKindOf(questionSet, row.lastDoorId);
  return (
    <button
      type="button"
      onClick={onPick}
      title={stateText(state, ko, row, now)}
      className={`relative flex min-w-0 flex-col justify-center gap-1.5 overflow-hidden rounded-xl border px-2.5 py-1.5 text-left transition ${
        active ? "border-amber-300/70 bg-amber-300/[0.13]" : "border-white/10 bg-white/[0.04] hover:border-white/30"
      }`}
    >
      <div className="flex min-w-0 items-center gap-1.5">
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
        <p data-no-i18n className="min-w-0 flex-1 truncate text-[13.5px] font-bold text-white">
          {row.name || "PLAYER"}
        </p>
        {lastKind ? <span className="shrink-0 text-[10.5px] leading-none opacity-80">{KIND_ICON[lastKind] || "🎯"}</span> : null}
        <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${cfg.dot}`} />
      </div>
      <div className="flex items-center gap-1.5">
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
          <div
            className={`h-full rounded-full ${row.escaped ? "bg-emerald-400" : "bg-gradient-to-r from-amber-300 to-amber-200"}`}
            style={{ width: `${(doors / ESCAPE_DOORS) * 100}%` }}
          />
        </div>
        <span className="shrink-0 font-display text-[11px] tabular-nums text-slate-400">
          {row.escaped ? formatEscapeTime(row.escapedMs) : state === "locked" ? `${(Math.max(0, Number(row.lockedUntil) - now) / 1000).toFixed(1)}s` : `${doors}/${ESCAPE_DOORS}`}
        </span>
      </div>
      {active && (
        <span className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-gradient-to-r from-amber-300 via-amber-200 to-transparent" />
      )}
    </button>
  );
}

export default function EscapeBroadcastBoard({
  room,
  players = [],
  focusUids = [],
  onFocus,
  map,
  siteUrl = "",
  eventName = "",
  config = null,
}) {
  const now = useClock(Boolean(room));
  const status = statusOf(room, now);
  const ui = STATUS[status] || STATUS.waiting;
  const startedAt = Number(room?.startedAt) || 0;
  const elapsed = startedAt ? Math.max(0, now - startedAt) : 0;
  // 왼쪽 미로: 기본은 전체 통합, 선수를 고르면 그 선수 추적.
  const [viewMode, setViewMode] = useState("all");
  const [selectedUid, setSelectedUid] = useState("");

  const rows = useMemo(() => {
    const byUid = {};
    players.forEach((player, index) => {
      byUid[player.uid || `p${index}`] = player;
    });
    // 닉네임·문 수·탈출 기록은 표준 순위 규칙(탈출 기록 → 문 수 → 오답)을 그대로 쓴다.
    return rankEscapePlayers(byUid).map((row, index) => ({ ...row, rank: index + 1 }));
  }, [players]);

  const escapedRows = rows.filter((row) => row.escaped);
  const runningCount = rows.filter((row) => !row.escaped).length;
  const focus = focusUids.map((uid) => rows.find((row) => row.uid === uid)).filter(Boolean);
  const selectedRow = rows.find((row) => row.uid === selectedUid) || focus[0] || rows[0] || null;
  const progress = rows.length ? Math.round((escapedRows.length / rows.length) * 100) : 0;
  const averageDoors = rows.length
    ? (rows.reduce((sum, row) => sum + Math.min(ESCAPE_DOORS, Number(row.doors) || 0), 0) / rows.length).toFixed(1)
    : "0.0";
  const misses = rows.reduce((sum, row) => sum + (Number(row.penalties) || 0), 0);

  const ko = room?.language !== "en";
  const [tickerLang, setTickerLang] = useTickerLang();
  const feed = useEscapeFeed({ rows, lang: tickerLang, eventName: eventName || room?.title || "" });

  const qrSrc = siteUrl
    ? `https://api.qrserver.com/v1/create-qr-code/?size=180x180&bgcolor=ffffff&color=050a1c&ecc=M&data=${encodeURIComponent(siteUrl)}`
    : "";

  const pickPlayer = (uid) => {
    if (!uid) return;
    setSelectedUid(uid);
    onFocus?.(uid);
    setViewMode("single");
  };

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

        <div className="ml-auto flex items-center justify-end gap-3">
          {qrSrc ? (
            <span className="flex shrink-0 items-center gap-2 rounded-xl border border-amber-200/25 bg-black/35 px-2 py-1">
              <img src={qrSrc} alt="배틀링고 접속 QR" className="h-9 w-9 rounded bg-white p-0.5" />
              <span className="flex flex-col leading-none">
                <span className="font-display text-[10px] font-bold tracking-[0.1em] text-amber-100/90">관중 참여</span>
                <span className="mt-0.5 font-display text-[8.5px] uppercase tracking-[0.14em] text-slate-500">JOIN QR</span>
              </span>
            </span>
          ) : null}
          <span className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 font-display text-[13px] font-bold tracking-[0.14em] ${ui.tone}`}>
            <span className={`h-2 w-2 rounded-full ${ui.dot} ${status === "live" ? "animate-pulse" : ""}`} />
            {status === "live" ? "LIVE" : ui.text}
          </span>
          <span className="inline-flex items-center gap-2 rounded-full border border-amber-200/20 bg-black/40 px-3.5 py-1.5 font-display text-[13px] tabular-nums text-slate-200">
            <Eye className="h-4 w-4 text-amber-200/70" /> {(rows.length || 0).toLocaleString("en-US")}
          </span>
        </div>
      </header>

      {/* ── 좌우 2분할 대형 화면 ─────────────────────────────── */}
      <div className="relative grid min-h-0 flex-1 grid-cols-2 gap-3">
        {/* 왼쪽 — 방탈출 게임 화면 */}
        <div className="flex min-h-0 min-w-0 flex-col gap-[10px]">
          <div className="flex h-[96px] shrink-0 gap-[10px]">
            <div className="bt-gold relative flex w-[248px] shrink-0 flex-col justify-center overflow-hidden px-4">
              <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_20%_10%,rgba(246,222,148,0.14),transparent_62%)]" />
              <p className="relative font-display text-[10.5px] font-semibold uppercase tracking-[0.2em] text-amber-100/70">경과 시간</p>
              <p className="relative mt-1 font-display text-[34px] font-black leading-none tabular-nums text-white">
                {formatEscapeTime(elapsed)}
              </p>
              <p className="relative mt-1.5 flex items-center gap-1.5 text-[12px] leading-none text-slate-400">
                <DoorOpen className="h-3.5 w-3.5 text-amber-200" />
                완주 <span className="font-display font-bold text-emerald-200">{escapedRows.length}</span> / {rows.length || 0}명
              </p>
            </div>

            <div className="bt-gold relative flex min-w-0 flex-1 items-center gap-4 overflow-hidden px-4">
              <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_80%_10%,rgba(34,211,238,0.12),transparent_62%)]" />
              <div className="relative shrink-0">
                <p className="font-display text-[10.5px] font-semibold uppercase tracking-[0.2em] text-amber-100/70">진행률</p>
                <p className="mt-1 flex items-baseline gap-1.5">
                  <span className="font-display text-[30px] font-black leading-none tabular-nums text-white">{progress}</span>
                  <span className="font-display text-[15px] font-bold text-amber-200/80">%</span>
                </p>
                <p className="mt-1.5 flex items-center gap-1.5 text-[12px] leading-none text-slate-400">
                  <Users className="h-3.5 w-3.5 text-cyan-300" /> 달리는 중 <span className="font-display font-bold text-cyan-200">{runningCount}</span>명
                </p>
              </div>
              <div className="relative min-w-0 flex-1">
                <div className="h-3 overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-emerald-400 via-emerald-300 to-amber-200"
                    style={{ width: `${progress}%` }}
                  />
                </div>
                <div className="mt-2 flex items-center justify-between gap-3 text-[11.5px] leading-none text-slate-400">
                  <span className="inline-flex items-center gap-1">
                    <TrendingUp className="h-3.5 w-3.5 text-amber-200" /> 평균 문 <span className="font-display font-bold text-amber-100">{averageDoors}</span>
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Trophy className="h-3.5 w-3.5 text-rose-300" /> 총 오답 <span className="font-display font-bold text-rose-200">{misses}</span>
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* 미로 — 전체 통합(기본) / 개인 추적 전환 */}
          <div className="bt-gold-dark flex h-[696px] min-h-0 flex-col overflow-hidden">
            <div
              className={`flex h-[50px] shrink-0 items-center gap-2.5 border-b px-3 ${
                viewMode === "all" ? "border-cyan-400/25 bg-cyan-400/[0.06]" : "border-violet-400/25 bg-violet-400/[0.06]"
              }`}
            >
              <div className="flex shrink-0 gap-1 rounded-lg border border-white/15 bg-black/35 p-0.5">
                {[
                  { id: "all", label: "🌐 전체 통합" },
                  { id: "single", label: "👤 개인 추적" },
                ].map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => setViewMode(option.id)}
                    className={`rounded-md px-2.5 py-1 font-display text-[12px] font-bold transition ${
                      viewMode === option.id ? "bg-amber-300 text-[#1a1204]" : "text-slate-300 hover:text-white"
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
              <p data-no-i18n className="min-w-0 flex-1 truncate text-[15px] font-bold text-white">
                {viewMode === "all"
                  ? `🌐 전체 통합 · ${runningCount}명 달리는 중`
                  : `👤 ${selectedRow?.name || "선수 대기"} 개인 추적`}
              </p>
              {viewMode === "single" ? (
                <span className="shrink-0 rounded-lg border border-amber-200/20 bg-black/35 px-2 py-1 font-display text-[12.5px] tabular-nums text-amber-100">
                  문 {Math.min(ESCAPE_DOORS, Number(selectedRow?.doors) || 0)}/{ESCAPE_DOORS}
                </span>
              ) : (
                <span className="shrink-0 rounded-lg border border-emerald-300/25 bg-emerald-400/10 px-2 py-1 font-display text-[12px] tabular-nums text-emerald-100">
                  완주 {escapedRows.length}/{rows.length || 0}
                </span>
              )}
            </div>
            <EscapeSpectatorMap
              bare
              map={map}
              player={viewMode === "single" ? selectedRow : null}
              others={viewMode === "all" ? rows : rows.filter((row) => row.uid !== selectedRow?.uid)}
              accent="#22d3ee"
              showAll={viewMode === "all"}
              language={room?.language}
              startedAt={startedAt}
              now={now}
              heightClass="h-[612px] w-full"
            />
            <div className="flex h-[34px] shrink-0 items-center gap-3 border-t border-amber-200/15 bg-[#050b18]/80 px-3 text-[12px] text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-emerald-400" /> 연 문
              </span>
              {["easy", "normal", "boss"].map((tier) => (
                <span key={tier} className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full" style={{ background: ESCAPE_TIERS[tier].color }} /> {ESCAPE_TIERS[tier].ko}
                </span>
              ))}
              <span className="ml-auto font-display text-[11.5px] text-slate-500">
                {viewMode === "all"
                  ? "선수마다 다른 색 · 닉네임 · 1.2초 동기화"
                  : selectedRow?.activeDoor
                    ? `${KIND_ICON[selectedRow?.activeKind || questionKindOf(room?.questionSet, selectedRow.activeDoor)] || "🔒"} ${selectedRow.activeDoor} 푸는 중`
                    : "닉네임·위치 1.2초 동기화"}
              </span>
            </div>
          </div>
        </div>

        {/* 오른쪽 — 선택한 선수가 지금 푸는 문제 + 미니 순위 */}
        <div className="flex min-h-0 min-w-0 flex-col gap-[10px]">
          <EscapeQuestionStage room={room} player={selectedRow} now={now} ko={ko} />

          <div className="bt-gold flex h-[194px] min-h-0 flex-col overflow-hidden">
            <div className="flex h-[30px] shrink-0 items-center gap-2 border-b border-amber-200/20 px-3">
              <p className="inline-flex items-center gap-1.5 font-display text-[11.5px] font-semibold uppercase tracking-[0.16em] text-amber-100/90">
                <Trophy className="h-4 w-4 text-amber-300" /> 실시간 순위
              </p>
              <span className="font-display text-[11px] text-slate-400">{rows.length}명</span>
              <span className="ml-auto inline-flex items-center gap-1 font-display text-[10.5px] text-slate-500">
                <Radio className="h-3 w-3 text-rose-400" /> 선수를 누르면 그 선수 문제로 전환
              </span>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-2.5 py-2">
              {rows.length === 0 ? (
                <p className="py-8 text-center text-[13px] text-slate-500">참가자를 기다리는 중입니다.</p>
              ) : (
                <div className="grid grid-cols-5 gap-2">
                  {rows.slice(0, 10).map((row) => (
                    <MiniRankCard
                      key={row.uid}
                      row={row}
                      active={row.uid === selectedRow?.uid}
                      onPick={() => pickPlayer(row.uid)}
                      now={now}
                      ko={ko}
                      questionSet={room?.questionSet}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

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
    </div>
  );
}
