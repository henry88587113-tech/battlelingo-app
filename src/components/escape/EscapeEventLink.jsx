// 👉 [스페셜 이벤트] 3:3 방탈출 팀전 바로 입장하기 — 경기 결과 화면 공용 버튼.
// 누르면 내 닉네임(과 응원 팀)을 들고 방탈출로 넘어간다 → 대기실 닉네임 자동 입력.
import { DoorOpen, Sparkles } from "lucide-react";
import { appPath } from "@/lib/basePath";
import { getLang } from "@/lib/utils";
import { ESCAPE_EVENT_LABEL, ESCAPE_EVENT_TEAM_LABEL, escapeEventPath, normalizeEscapeEventTeam, normalizeEscapeEventNick } from "@/lib/escapeEvent";

const EN_LABEL = "👉 [Special Event] Join the new 3:3 Escape team battle now";

export default function EscapeEventLink({
  nick = "",
  team = "",
  from = "match",
  variant = "button",
  className = "",
  label = ESCAPE_EVENT_LABEL,
  note = "",
}) {
  // GitHub Pages 하위 경로(/battlelingo-app/)를 붙인 실제 주소 — 하위 경로가 빠지면 404가 난다.
  const href = appPath(escapeEventPath({ nick, team, from }));
  const cleanNick = normalizeEscapeEventNick(nick);
  const cleanTeam = normalizeEscapeEventTeam(team);
  const en = getLang() === "en";
  const shownLabel = en && label === ESCAPE_EVENT_LABEL ? EN_LABEL : label;
  const teamEn = cleanTeam === "blue" ? "Blue" : cleanTeam === "red" ? "Red" : "";

  if (variant === "inline") {
    return (
      <a
        href={href}
        data-testid="escape-event-link"
        data-nick={cleanNick}
        data-team={cleanTeam}
        className={`inline-flex break-keep break-words items-center gap-1.5 rounded-xl border border-amber-300/50 bg-amber-300/10 px-3 py-1.5 font-display text-[11px] font-semibold text-amber-100 transition hover:border-amber-300/80 hover:bg-amber-300/20 ${className}`}
      >
        <Sparkles className="h-3.5 w-3.5" /> {shownLabel}
      </a>
    );
  }

  if (variant === "panel") {
    return (
      <section
        className={`panel border-amber-300/35 bg-gradient-to-br from-amber-400/[0.12] via-transparent to-cyan-400/[0.06] p-4 ${className}`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 font-display text-[10px] uppercase tracking-[0.22em] text-amber-200">
              <Sparkles className="h-3.5 w-3.5" /> Special Event
            </p>
            <p className="mt-1 text-sm font-semibold text-white">🎮 3:3 방탈출 팀전 (블루 vs 레드)</p>
            <p className="mt-1 break-keep break-words text-[11px] leading-relaxed text-slate-400">
              경기가 끝났습니다. 닉네임 그대로 방탈출 대기실로 이어지니 다시 입력할 필요 없습니다.
              {cleanNick ? (
                <>
                  {" "}
                  <span className="text-cyan-200">닉네임 {cleanNick}</span>
                  {cleanTeam ? <span className="text-amber-200"> · {ESCAPE_EVENT_TEAM_LABEL[cleanTeam]}팀 자동 배정</span> : null}
                </>
              ) : null}
            </p>
          </div>
          <a
            href={href}
            data-testid="escape-event-link"
            data-nick={cleanNick}
            data-team={cleanTeam}
            className="inline-flex max-w-full break-keep break-words shrink-0 items-center gap-2 rounded-xl bg-amber-300 px-4 py-2.5 text-center font-display text-[12px] font-bold tracking-[0.02em] text-[#1a1204] transition hover:bg-amber-200"
          >
            <DoorOpen className="h-4 w-4" /> {label}
          </a>
        </div>
      </section>
    );
  }

  return (
    <div className={`mt-4 ${className}`}>
      <a
        href={href}
        data-testid="escape-event-link"
        data-nick={cleanNick}
        data-team={cleanTeam}
        className="group flex w-full break-keep break-words items-center justify-center gap-2 rounded-2xl border border-amber-300/60 bg-gradient-to-r from-amber-400/25 via-amber-300/15 to-cyan-400/20 px-4 py-3.5 text-center font-display text-[13px] font-bold text-amber-50 shadow-[0_0_24px_-10px_rgba(251,191,36,0.9)] transition hover:border-amber-200 hover:from-amber-300/35 hover:to-cyan-300/25"
      >
        <Sparkles className="h-4 w-4 shrink-0 text-amber-200 transition group-hover:scale-110" />
        <span data-no-i18n className="min-w-0 break-keep break-words">{shownLabel}</span>
      </a>
      <p className="mt-1.5 break-keep break-words text-center text-[10px] text-slate-400">
        {en
          ? `${cleanNick ? `Enters automatically as ${cleanNick}` : "Enters automatically with your nickname"} · 🔵 Blue 3 vs 🔴 Red 3 · 25 questions${cleanTeam ? ` · ${teamEn} team first` : ""}`
          : `${cleanNick ? `닉네임 ${cleanNick} 그대로 자동 입장` : "닉네임 그대로 자동 입장"} · 🔵 블루 3 vs 🔴 레드 3 · 25문${cleanTeam ? ` · ${ESCAPE_EVENT_TEAM_LABEL[cleanTeam]}팀 우선 배정` : ""}`}
      </p>
      {note ? <p className="mt-1 break-keep break-words text-center text-[10px] text-amber-200/80">{note}</p> : null}
    </div>
  );
}
