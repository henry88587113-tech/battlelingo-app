import { Castle, ChevronLeft, Gamepad2, History, Radio, Trophy } from "lucide-react";

// 통합 중계 레일 — 왼쪽에서 채널(대회·방탈출·연습경기)을 고르고, 그 채널의 경기를 골라
// 16:9 중계 보드로 전환한다. 운영진은 "전체 보기"로 대기·종료된 방까지 모두 본다.

export const BROADCAST_CHANNELS = [
  { id: "all", label: "통합", en: "ALL", icon: Radio },
  { id: "tournament", label: "대회 경기", en: "TOURNAMENT", icon: Trophy },
  { id: "escape", label: "방탈출 대회", en: "ESCAPE", icon: Castle },
  { id: "practice", label: "연습경기", en: "PRACTICE", icon: Gamepad2 },
];

const STATUS_TONE = {
  live: { text: "LIVE", className: "border-rose-400/50 bg-rose-500/15 text-rose-100", dot: "bg-rose-500" },
  countdown: { text: "카운트다운", className: "border-amber-400/45 bg-amber-400/12 text-amber-100", dot: "bg-amber-400" },
  waiting: { text: "대기", className: "border-emerald-400/40 bg-emerald-400/10 text-emerald-100", dot: "bg-emerald-400" },
  finished: { text: "종료", className: "border-white/15 bg-white/[0.06] text-slate-300", dot: "bg-slate-400" },
  closed: { text: "종료", className: "border-white/15 bg-white/[0.06] text-slate-300", dot: "bg-slate-400" },
  void: { text: "무효", className: "border-slate-500/30 bg-slate-500/10 text-slate-400", dot: "bg-slate-500" },
};

export function StatusPill({ status, label }) {
  const tone = STATUS_TONE[status] || STATUS_TONE.waiting;
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-0.5 font-display text-[10px] font-bold tracking-[0.12em] ${tone.className}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${tone.dot} ${status === "live" ? "animate-pulse" : ""}`} />
      {label || tone.text}
    </span>
  );
}

// 경기·방 한 줄 — 누르면 그 중계로 전환한다.
export function BroadcastItemRow({ item, active, onSelect }) {
  const disabled = item.enterable === false;
  return (
    <button
      type="button"
      onClick={() => !disabled && onSelect?.(item)}
      className={`group w-full rounded-xl border px-2.5 py-2 text-left transition ${
        active
          ? "border-cyan-400/70 bg-cyan-400/10 shadow-[0_0_20px_-8px_rgba(34,211,238,0.95)]"
          : "border-white/10 bg-white/[0.03] hover:border-cyan-400/40 hover:bg-cyan-400/[0.06]"
      } ${disabled ? "cursor-default opacity-60" : ""}`}
    >
      <div className="flex items-center justify-between gap-2">
        <StatusPill status={item.status} label={item.statusLabel} />
        <span className="min-w-0 truncate font-display text-[10px] tracking-[0.1em] text-slate-500">{item.badge || ""}</span>
      </div>
      <p data-no-i18n className="mt-1 truncate text-[13px] font-bold leading-tight text-white">
        {item.title}
      </p>
      <div className="mt-0.5 flex items-center justify-between gap-2">
        <p data-no-i18n className="min-w-0 truncate text-[11px] leading-tight text-slate-400">{item.subtitle || "—"}</p>
        {item.score && (
          <span className="shrink-0 rounded-md border border-white/10 bg-black/30 px-1.5 py-0.5 font-display text-[12px] font-bold tabular-nums text-white">
            {item.score}
          </span>
        )}
      </div>
    </button>
  );
}

function SectionHeader({ icon: Icon, label, count }) {
  return (
    <div className="mb-1.5 mt-3 flex items-center gap-1.5 first:mt-0">
      {Icon && <Icon className="h-3.5 w-3.5 text-cyan-300/80" />}
      <p className="font-display text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400">{label}</p>
      <span className="ml-auto rounded-full border border-white/10 bg-white/[0.04] px-1.5 py-0.5 font-display text-[10px] tabular-nums text-slate-400">
        {count}
      </span>
    </div>
  );
}

export default function BroadcastChannelRail({
  channel,
  onChannel,
  counts = {},
  sections = [],
  selectionKey,
  onSelect,
  isAdmin,
  showAll,
  onToggleAll,
  rounds = [],
  roundFilter = "",
  onRound,
  tournamentName = "",
  onClearTournament,
  onCollapse,
  loading = false,
}) {
  return (
    <aside className="flex h-full min-h-0 w-[330px] shrink-0 flex-col border-r border-white/10 bg-[#070d20]">
      <div className="shrink-0 border-b border-white/10 px-3 py-3">
        <div className="flex items-center gap-2">
          <p className="min-w-0 flex-1 font-display text-[10px] uppercase tracking-[0.2em] text-cyan-300">Broadcast Channels</p>
          {onCollapse && (
            <button
              type="button"
              onClick={onCollapse}
              title="방 목록 접기 — 16:9 중계 화면을 넓게 봅니다"
              aria-label="방 목록 접기"
              className="inline-flex shrink-0 items-center gap-1 rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-1 font-display text-[10px] text-slate-400 transition hover:border-cyan-400/40 hover:text-white"
            >
              접기 <ChevronLeft className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        <div className="mt-2 grid grid-cols-2 gap-1.5">
          {BROADCAST_CHANNELS.map((entry) => {
            const Icon = entry.icon;
            const active = channel === entry.id;
            const live = entry.id === "all" ? counts.live || 0 : 0;
            return (
              <button
                key={entry.id}
                type="button"
                onClick={() => onChannel?.(entry.id)}
                className={`relative flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left transition ${
                  active
                    ? "border-cyan-400/70 bg-cyan-400/12 text-cyan-100 shadow-[0_0_22px_-8px_rgba(34,211,238,0.95)]"
                    : "border-white/10 bg-white/[0.03] text-slate-300 hover:border-cyan-400/40"
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${active ? "text-cyan-300" : "text-slate-500"}`} />
                <span className="min-w-0">
                  <span className="block truncate text-[12px] font-semibold leading-tight">{entry.label}</span>
                  <span className="block font-display text-[9px] uppercase tracking-[0.14em] text-slate-500">{entry.en}</span>
                </span>
                {counts[entry.id] > 0 && (
                  <span className="absolute right-1.5 top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-white/10 px-1 font-display text-[9px] font-bold tabular-nums text-slate-200">
                    {counts[entry.id]}
                  </span>
                )}
                {live > 0 && <span className="absolute -left-0.5 top-1/2 h-6 w-[3px] -translate-y-1/2 rounded-full bg-rose-500" />}
              </button>
            );
          })}
        </div>

        {isAdmin && (
          <label className="mt-2.5 flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-violet-400/25 bg-violet-500/10 px-2.5 py-1.5 text-[11px] text-violet-100">
            <span className="inline-flex items-center gap-1.5">
              <Radio className="h-3.5 w-3.5" /> 운영진 전체 보기
            </span>
            <input type="checkbox" checked={Boolean(showAll)} onChange={(event) => onToggleAll?.(event.target.checked)} className="h-3.5 w-3.5 accent-violet-400" />
          </label>
        )}

        {tournamentName && (
          <div className="mt-2 flex items-center gap-1.5 rounded-lg border border-amber-400/25 bg-amber-400/10 px-2 py-1">
            <Trophy className="h-3 w-3 shrink-0 text-amber-300" />
            <p className="min-w-0 flex-1 truncate text-[11px] text-amber-100">{tournamentName}</p>
            <button type="button" onClick={() => onClearTournament?.()} className="shrink-0 rounded px-1 text-[11px] text-amber-200/80 hover:text-white">
              ✕
            </button>
          </div>
        )}

        {rounds.length > 1 && (
          <div className="mt-2 flex flex-wrap gap-1">
            {[{ key: "", label: "전체" }, ...rounds].map((round) => (
              <button
                key={round.key || "all"}
                type="button"
                onClick={() => onRound?.(round.key)}
                className={`rounded-md border px-2 py-0.5 font-display text-[10px] font-semibold transition ${
                  roundFilter === round.key ? "border-cyan-400/70 bg-cyan-400/15 text-cyan-100" : "border-white/10 text-slate-400 hover:border-white/25"
                }`}
              >
                {round.label}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-2.5 py-2.5">
        {loading ? (
          <div className="flex flex-col items-center gap-2 py-10 text-slate-500">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-cyan-400/30 border-t-cyan-300" />
            <p className="text-[11px]">중계 목록을 불러오는 중…</p>
          </div>
        ) : sections.length === 0 || sections.every((section) => section.items.length === 0) ? (
          <div className="rounded-xl border border-white/10 bg-white/[0.02] px-3 py-8 text-center">
            <p className="text-[12px] text-slate-400">지금 중계할 경기가 없습니다.</p>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-500">방이 열리면 실시간으로 이 목록에 나타납니다.</p>
          </div>
        ) : (
          sections.map((section) =>
            section.items.length === 0 ? null : (
              <div key={section.id}>
                <SectionHeader icon={section.icon || History} label={section.label} count={section.items.length} />
                <div className="space-y-1.5">
                  {section.items.map((item) => (
                    <BroadcastItemRow
                      key={item.key}
                      item={item}
                      active={selectionKey === item.key}
                      onSelect={onSelect}
                    />
                  ))}
                </div>
              </div>
            ),
          )
        )}
      </div>
    </aside>
  );
}
