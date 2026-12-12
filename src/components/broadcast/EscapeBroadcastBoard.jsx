import { useEffect, useMemo, useState } from "react";
import { Crown, DoorOpen, Eye, MessageSquare, QrCode, Radio, Timer, Trophy } from "lucide-react";
import EscapeSpectatorMap from "@/components/escape/EscapeSpectatorMap";
import ProfileAvatar from "@/components/profile/ProfileAvatar";
import { ESCAPE_DOORS, ESCAPE_TIERS, formatEscapeTime, rankEscapePlayers } from "@/lib/escapeRoom";

// 방탈출 25문항 대회의 16:9 중계 보드.
// 한 화면에 실시간 방 정보·2분할 선수 미로·실시간 순위·문 등급·관중 참여를 담는다.
// 실제 플레이 화면이 아니라 방 DB에 동기화된 스냅샷(3초/문 통과 시)을 그린다.

const STATUS = {
  waiting: { text: "대기 중", tone: "border-emerald-400/45 bg-emerald-400/12 text-emerald-100", dot: "bg-emerald-400" },
  countdown: { text: "카운트다운", tone: "border-amber-400/50 bg-amber-400/15 text-amber-100", dot: "bg-amber-400" },
  live: { text: "진행 중", tone: "border-rose-400/50 bg-rose-500/15 text-rose-100", dot: "bg-rose-500" },
  closed: { text: "종료", tone: "border-white/15 bg-white/[0.06] text-slate-300", dot: "bg-slate-400" },
};

function useTicker(active) {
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
    <div
      className={`flex h-[112px] min-w-0 flex-1 flex-col justify-center gap-1.5 rounded-2xl border px-4 ${
        cyan
          ? "border-cyan-400/45 bg-gradient-to-r from-cyan-500/35 via-cyan-500/10 to-transparent shadow-[0_0_46px_-16px_rgba(0,204,255,0.95)]"
          : "border-violet-400/45 bg-gradient-to-l from-violet-500/35 via-violet-500/10 to-transparent shadow-[0_0_46px_-16px_rgba(139,92,246,0.95)]"
      }`}
    >
      <div className={`flex items-center justify-between gap-2 ${cyan ? "" : "flex-row-reverse"}`}>
        <span
          className={`rounded-md border px-2 py-0.5 font-display text-[10px] font-bold tracking-[0.16em] ${
            cyan ? "border-cyan-400/60 bg-cyan-500/20 text-cyan-100" : "border-violet-400/60 bg-violet-500/20 text-violet-100"
          }`}
        >
          {slot}
        </span>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-display text-[11px] font-bold tracking-[0.1em] ${
            escaped ? "border-emerald-400/50 bg-emerald-400/15 text-emerald-100" : "border-white/15 bg-white/[0.06] text-slate-200"
          }`}
        >
          <span className={`h-1.5 w-1.5 rounded-full ${escaped ? "bg-emerald-400" : cyan ? "bg-cyan-400" : "bg-violet-400"}`} />
          {escaped ? "탈출 완료" : player ? "탐색 중" : "대기"}
        </span>
      </div>
      <div className={`flex items-end justify-between gap-3 ${cyan ? "" : "flex-row-reverse"}`}>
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
      <div className="mt-0.5 h-2 overflow-hidden rounded-full bg-white/10">
        <div
          className={`h-full rounded-full ${escaped ? "bg-emerald-400" : cyan ? "bg-gradient-to-r from-cyan-400 to-cyan-200" : "bg-gradient-to-r from-violet-400 to-violet-200"}`}
          style={{ width: `${(doors / ESCAPE_DOORS) * 100}%` }}
        />
      </div>
      <div className={`flex items-center justify-between gap-2 text-[13px] ${cyan ? "" : "flex-row-reverse"}`}>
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
        active ? "bg-cyan-400/[0.10]" : "hover:bg-white/[0.04]"
      }`}
    >
      <span
        className={`grid h-6 w-6 shrink-0 place-items-center rounded-md font-display text-[12px] font-bold ${
          row.rank === 1
            ? "bg-amber-400 text-[#1a1204]"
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
          <p data-no-i18n className="truncate text-[15px] font-semibold text-slate-100">
            {row.name || "PLAYER"}
          </p>
          {active && <span className="shrink-0 rounded bg-cyan-400/20 px-1 py-0.5 font-display text-[9px] font-bold text-cyan-100">SPLIT</span>}
        </div>
        <div className="mt-1 flex items-center gap-2">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
            <div className={`h-full rounded-full ${row.escaped ? "bg-emerald-400" : "bg-cyan-400/80"}`} style={{ width: `${(doors / ESCAPE_DOORS) * 100}%` }} />
          </div>
          <span className="shrink-0 font-display text-[12px] tabular-nums text-slate-400">{doors}/{ESCAPE_DOORS}</span>
        </div>
      </div>
      <span className={`shrink-0 font-display text-[13px] tabular-nums ${row.escaped ? "text-emerald-200" : "text-slate-400"}`}>
        {row.escaped ? formatEscapeTime(row.escapedMs) : "탐색 중"}
      </span>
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
}) {
  const now = useTicker(Boolean(room));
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

  const ticker = useMemo(() => {
    if (!rows.length) return ["아직 참가자가 없습니다. 대기실에서 선수를 기다리고 있습니다."];
    const lead = rows[0];
    const lines = [];
    lines.push(`지금은 방탈출 25문항 미로 레이스입니다! ${rows.length}명의 선수가 25개의 문을 열며 탈출을 노리고 있습니다.`);
    if (lead) {
      lines.push(
        lead.escaped
          ? `가장 빠른 선수는 ${lead.name} 선수, 기록은 ${formatEscapeTime(lead.escapedMs)}입니다!`
          : `현재 선두는 ${lead.name} 선수 — 문 ${Math.min(ESCAPE_DOORS, Number(lead.doors) || 0)}/${ESCAPE_DOORS}을 열었습니다.`,
      );
    }
    if (escapedRows.length) {
      lines.push(`지금까지 ${escapedRows.length}명이 탈출에 성공했습니다. ${escapedRows.map((row) => row.name).slice(0, 3).join(", ")} 선수가 기록을 남겼습니다!`);
    }
    const alive = rows.length - escapedRows.length;
    if (alive > 0) lines.push(`${alive}명의 선수가 아직 미로를 탐색 중입니다. 보스 문에서 실수가 나오면 5초 페널티!`);
    const activeDoor = rows.find((row) => row.activeDoor);
    if (activeDoor) lines.push(`${activeDoor.name} 선수가 ${activeDoor.activeDoor} 문 퀴즈에 도전하고 있습니다. 관중도 QR로 함께 풀어보세요!`);
    lines.push(`문 등급은 쉬움 ${tierCounts.easy || 0} · 보통 ${tierCounts.normal || 0} · 보스 ${tierCounts.boss || 0} — 탈출 시간이 우선, 점수는 문 수와 오답 수로 계산됩니다.`);
    return lines;
  }, [rows, escapedRows, tierCounts]);

  const qrSrc = siteUrl
    ? `https://api.qrserver.com/v1/create-qr-code/?size=190x190&bgcolor=ffffff&color=050a1c&ecc=M&data=${encodeURIComponent(siteUrl)}`
    : "";

  return (
    <div
      translate="no"
      className="notranslate relative flex h-[1080px] w-[1920px] flex-col gap-3 overflow-hidden bg-[#060b1e] p-3 text-slate-100"
    >
      <div className="pointer-events-none absolute inset-y-0 left-0 w-[760px] bg-[radial-gradient(circle_at_top_left,rgba(255,30,66,0.18),transparent_66%)]" />
      <div className="pointer-events-none absolute inset-y-0 right-0 w-[760px] bg-[radial-gradient(circle_at_top_right,rgba(0,204,255,0.18),transparent_66%)]" />
      <div className="pointer-events-none absolute inset-0 opacity-[0.12] arena-grid" />

      {/* 상단 헤더 */}
      <header className="grid h-[72px] shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-4 rounded-2xl border border-cyan-400/20 bg-[rgba(10,18,40,0.85)] px-5 shadow-[0_0_50px_-26px_rgba(34,211,238,0.9)]">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-violet-400 via-violet-600 to-indigo-700 text-white shadow-[0_0_26px_-6px_rgba(139,92,246,0.95)]">
            <MessageSquare className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className="font-display text-[23px] font-bold leading-none tracking-[0.02em] text-white">BattleLingo</p>
            <p className="mt-1 truncate text-[15px] leading-none text-slate-400">방탈출 챔피언십 · 25문항 미로 레이스</p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-full border border-white/15 bg-white/[0.05] px-6 py-2 shadow-[inset_0_0_20px_-12px_rgba(34,211,238,0.9)]">
          <span className="font-display text-[16px] font-semibold text-slate-300">25문항 방탈출</span>
          <span className="h-4 w-px bg-white/15" />
          <span className="font-display text-[16px] font-semibold text-slate-300">{room?.language === "en" ? "English" : "한국어"}</span>
          <span className="h-4 w-px bg-white/15" />
          <span className="font-display text-[16px] font-bold text-white">CODE {room?.code || "----"}</span>
        </div>

        <div className="flex items-center justify-end gap-3">
          <span className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 font-display text-[15px] font-bold tracking-[0.12em] ${ui.tone}`}>
            <span className={`h-2 w-2 rounded-full ${ui.dot} ${status === "live" ? "animate-pulse" : ""}`} />
            {status === "live" ? "LIVE" : ui.text}
          </span>
          <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-black/40 px-3.5 py-1.5 font-display text-[15px] tabular-nums text-slate-200">
            <Eye className="h-4 w-4 text-slate-400" /> {(rows.length || 0).toLocaleString("en-US")}
          </span>
        </div>
      </header>

      <div className="relative grid min-h-0 flex-1 gap-3" style={{ gridTemplateColumns: "minmax(0,1fr) 375px" }}>
        <div className="flex min-h-0 flex-col gap-3">
          {/* 경과 시간 + 2분할 집중 선수 */}
          <div className="flex h-[112px] shrink-0 items-center gap-3">
            <div className="flex h-[112px] w-[286px] shrink-0 flex-col justify-center rounded-2xl border border-white/12 bg-[rgba(10,18,40,0.85)] px-4">
              <p className="font-display text-[13px] font-semibold uppercase tracking-[0.18em] text-slate-400">경과 시간</p>
              <p className="mt-1 font-display text-[40px] font-bold leading-none tabular-nums text-white">
                {formatEscapeTime(elapsed)}
              </p>
              <p className="mt-1.5 flex items-center gap-1.5 text-[13px] text-slate-400">
                <DoorOpen className="h-3.5 w-3.5 text-cyan-300" />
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
                <div
                  key={index}
                  className={`flex min-h-0 flex-col overflow-hidden rounded-2xl border bg-[#040814] ${
                    cyan ? "border-cyan-400/30" : "border-violet-400/30"
                  }`}
                >
                  <div
                    className={`flex h-[56px] shrink-0 items-center gap-2.5 border-b px-3 ${
                      cyan ? "border-cyan-400/20 bg-cyan-400/[0.07]" : "border-violet-400/20 bg-violet-400/[0.07]"
                    }`}
                  >
                    <span
                      className={`rounded-md border px-2 py-0.5 font-display text-[11px] font-bold tracking-[0.16em] ${
                        cyan ? "border-cyan-400/60 bg-cyan-500/20 text-cyan-100" : "border-violet-400/60 bg-violet-500/20 text-violet-100"
                      }`}
                    >
                      SPLIT {cyan ? "A" : "B"}
                    </span>
                    {showLiveBadge && !escaped && (
                      <span className="inline-flex items-center gap-1 rounded bg-rose-500/20 px-1.5 py-0.5 font-display text-[11px] font-bold uppercase tracking-[0.12em] text-rose-200">
                        <Radio className="h-3 w-3" /> LIVE
                      </span>
                    )}
                    <p data-no-i18n className="min-w-0 flex-1 truncate text-[20px] font-bold text-white">
                      {player?.name || "선수 대기"}
                    </p>
                    <span className={`shrink-0 font-display text-[17px] font-bold tabular-nums ${cyan ? "text-cyan-200" : "text-violet-200"}`}>
                      문 {doors}/{ESCAPE_DOORS}
                    </span>
                    <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-white/10 bg-black/30 px-2 py-1 font-display text-[14px] tabular-nums text-slate-200">
                      <Timer className="h-3.5 w-3.5 text-slate-400" />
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
                  <div className="flex h-[44px] shrink-0 items-center gap-3 border-t border-white/10 bg-[#050b18]/80 px-3 text-[13px] text-slate-400">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-emerald-400" /> 연 문
                    </span>
                    {["easy", "normal", "boss"].map((tier) => (
                      <span key={tier} className="inline-flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full" style={{ background: ESCAPE_TIERS[tier].color }} /> {ESCAPE_TIERS[tier].ko}
                      </span>
                    ))}
                    <span className="ml-auto font-display text-[13px] text-slate-500">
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
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-white/10 bg-[rgba(10,18,40,0.85)]">
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 px-3 py-2.5">
              <p className="inline-flex items-center gap-1.5 font-display text-[13px] font-semibold uppercase tracking-[0.16em] text-slate-300">
                <Trophy className="h-4 w-4 text-amber-300" /> 실시간 순위
              </p>
              <span className="font-display text-[12px] text-slate-400">{rows.length}명</span>
            </div>
            <div className="min-h-0 flex-1 overflow-hidden">
              {rows.length === 0 ? (
                <p className="px-3 py-8 text-center text-[14px] text-slate-500">참가자를 기다리는 중입니다.</p>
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
            <div className="shrink-0 border-t border-white/10 bg-black/20 px-3 py-2 text-[12px] leading-relaxed text-slate-400">
              <p className="inline-flex items-center gap-1.5 font-display text-[11px] uppercase tracking-[0.14em] text-slate-300">
                <DoorOpen className="h-3.5 w-3.5 text-cyan-300" /> 진행 규칙
              </p>
              <p className="mt-1">25개 문 · 오답 5초 잠금 · 탈출 시간 우선, 동률은 문 수·오답 순</p>
            </div>
            <div className="grid shrink-0 grid-cols-3 gap-2 border-t border-white/10 bg-black/25 px-2.5 py-2">
              {[
                { label: "완주", value: `${escapedRows.length}/${rows.length || 0}` },
                {
                  label: "평균 문",
                  value: rows.length ? (rows.reduce((sum, row) => sum + Math.min(ESCAPE_DOORS, Number(row.doors) || 0), 0) / rows.length).toFixed(1) : "0",
                },
                { label: "총 오답", value: rows.reduce((sum, row) => sum + (Number(row.penalties) || 0), 0) },
              ].map((stat) => (
                <div key={stat.label} className="rounded-lg border border-white/10 bg-white/[0.03] px-2 py-1.5 text-center">
                  <p className="font-display text-[11px] uppercase tracking-[0.12em] text-slate-400">{stat.label}</p>
                  <p className="font-display text-[18px] font-bold tabular-nums text-white">{stat.value}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="shrink-0 rounded-2xl border border-white/10 bg-[rgba(10,18,40,0.85)] p-3">
            <p className="font-display text-[13px] font-semibold uppercase tracking-[0.16em] text-slate-400">문 등급</p>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {["easy", "normal", "boss"].map((tier) => {
                const info = ESCAPE_TIERS[tier];
                return (
                  <div key={tier} className="rounded-xl border border-white/10 bg-white/[0.03] px-2 py-1.5 text-center">
                    <span className="mx-auto block h-1.5 w-8 rounded-full" style={{ background: info.color }} />
                    <p className="mt-1 text-[13px] font-semibold" style={{ color: info.color }}>
                      {info.ko}
                    </p>
                    <p className="font-display text-[15px] font-bold tabular-nums text-white">{tierCounts[tier] || 0}</p>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex h-[116px] shrink-0 items-center gap-3 rounded-2xl border border-white/10 bg-[rgba(10,18,40,0.85)] p-3">
            <div className="min-w-0 flex-1">
              <p className="text-[16px] font-bold leading-snug text-white">관중도 함께 풀어보세요!</p>
              <p className="mt-1 text-[13px] leading-snug text-slate-400">QR로 접속해 배틀링고 방탈출에 바로 도전!</p>
            </div>
            {qrSrc ? (
              <img src={qrSrc} alt="배틀링고 접속 QR" className="h-[92px] w-[92px] shrink-0 rounded-lg border border-cyan-400/40 bg-white p-1" />
            ) : (
              <span className="grid h-[92px] w-[92px] shrink-0 place-items-center rounded-lg border border-cyan-400/40 text-slate-600">
                <QrCode className="h-8 w-8" />
              </span>
            )}
          </div>

          <div className="flex h-[104px] shrink-0 flex-col justify-center rounded-2xl border border-amber-400/20 bg-[rgba(10,18,40,0.85)] px-3">
            <p className="inline-flex items-center gap-1.5 font-display text-[12px] font-semibold uppercase tracking-[0.16em] text-amber-300">
              <Radio className="h-4 w-4" /> 방탈출 대회 정보
            </p>
            <p className="mt-1.5 line-clamp-1 text-[17px] font-bold leading-snug text-white">{room?.title || "25문항 방탈출 대회"}</p>
            <p className="mt-0.5 line-clamp-1 text-[13px] text-slate-400">
              {eventName || `${room?.maxPlayers || 16}명 정원 · 방 코드 ${room?.code || "-"}`}
            </p>
          </div>
        </div>
      </div>

      {/* 하단 해설 티커 */}
      <div className="flex h-[52px] shrink-0 items-center gap-3 rounded-2xl border border-white/10 bg-black/50 px-3">
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-violet-600 px-4 py-1.5 font-display text-[15px] font-bold text-white shadow-[0_0_26px_-10px_rgba(139,92,246,0.95)]">
          <Radio className="h-4 w-4" /> 실시간 해설
        </span>
        <div className="relative flex-1 overflow-hidden">
          <div className="flex w-max animate-[ticker_35s_linear_infinite] gap-16 whitespace-nowrap text-[16px] text-slate-300">
            <span>{ticker.join("   ·   ")}</span>
            <span aria-hidden="true">{ticker.join("   ·   ")}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
