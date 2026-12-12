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

// 좌/우 대결 패널 — 지금 집중해서 보여 주는 두 선수.
function FocusPanel({ player, slot, tone }) {
  const cyan = tone === "cyan";
  const doors = Math.min(ESCAPE_DOORS, Number(player?.doors) || 0);
  const escaped = player?.escapedMs != null;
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
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-display text-[10.5px] font-bold tracking-[0.1em] ${
            escaped ? "border-emerald-400/50 bg-emerald-400/15 text-emerald-100" : "border-amber-200/25 bg-white/[0.05] text-slate-200"
          }`}
        >
          <span className={`h-1.5 w-1.5 rounded-full ${escaped ? "bg-emerald-400" : cyan ? "bg-cyan-400" : "bg-violet-400"}`} />
          {escaped ? "탈출 완료" : player ? "탐색 중" : "대기"}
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
        <span className="inline-flex items-center gap-1.5 text-slate-400">
          <Timer className="h-3.5 w-3.5" />
          {escaped ? `기록 ${formatEscapeTime(player.escapedMs)}` : player?.activeDoor ? `${player.activeDoor} 문 도전 중` : "미로 탐색"}
        </span>
        <span className="font-display tabular-nums text-slate-400">
          오답 <span className={cyan ? "text-cyan-200" : "text-violet-200"}>{Number(player?.penalties) || 0}</span>
        </span>
      </div>
    </div>
  );
}

function RankRow({ row, active, onPick }) {
  const doors = Math.min(ESCAPE_DOORS, Number(row.doors) || 0);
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
      <span className={`shrink-0 font-display text-[12.5px] tabular-nums ${row.escaped ? "text-emerald-200" : "text-slate-400"}`}>
        {row.escaped ? formatEscapeTime(row.escapedMs) : "탐색 중"}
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
            <FocusPanel player={slotA} slot="SPLIT A" tone="cyan" />
            <FocusPanel player={slotB} slot="SPLIT B" tone="violet" />
          </div>

          {/* 2분할 선수 미로 */}
          <div className="grid min-h-0 flex-1 gap-3" style={{ gridTemplateColumns: "1fr 1fr" }}>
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
                    <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-amber-200/20 bg-black/35 px-2 py-1 font-display text-[13px] tabular-nums text-amber-100">
                      <Timer className="h-3.5 w-3.5 text-amber-200/70" />
                      {escaped ? formatEscapeTime(player.escapedMs) : formatEscapeTime(startedAt ? elapsed : 0)}
                    </span>
                  </div>
                  <EscapeSpectatorMap
                    bare
                    map={map}
                    player={player}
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
                      {escaped ? `탈출 기록 ${formatEscapeTime(player.escapedMs)}` : player?.activeDoor ? `${player.activeDoor} 문 도전 중` : "위치·상태 3초 동기화"}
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
