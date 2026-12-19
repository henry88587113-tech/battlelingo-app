import { Check } from "lucide-react";
import ProfileAvatar from "@/components/profile/ProfileAvatar";
import { CountryFlag } from "@/components/profile/CountryFlag";
import { setScoreOf } from "@/lib/broadcastGold";

// 챔피언십 골드 스코어보드 — RED / 현재 스코어 / BLUE + 세트 스코어.
function SetDots({ wins, total, red }) {
  return (
    <div className="flex gap-1.5">
      {Array.from({ length: Math.max(1, total) }).map((_, index) => {
        const on = index < wins;
        return (
          <span
            key={index}
            className={`h-2.5 w-2.5 rounded-full transition ${
              on
                ? red
                  ? "bg-rose-500 shadow-[0_0_12px_rgba(244,63,94,0.95)]"
                  : "bg-sky-400 shadow-[0_0_12px_rgba(56,189,248,0.95)]"
                : "border border-white/25 bg-white/10"
            }`}
          />
        );
      })}
    </div>
  );
}

function TeamPlate({ side, model }) {
  const red = side === "red";
  const team = red ? model.red : model.blue;
  const set = setScoreOf(model);
  const players = (team.players || []).filter(Boolean);
  const solo = (Number(model.teamSize) || 3) === 1;
  const country = players.find((player) => player?.country)?.country || "";
  const label = team.label || (red ? "RED TEAM" : "BLUE TEAM");
  const members = players
    .filter((player) => player && !player.empty && player.name)
    .map((player) => player.name)
    .slice(0, 3);
  const first = players.find((player) => player && !player.empty) || null;

  return (
    <div className={`bt-gold relative flex h-full items-center gap-4 overflow-hidden px-5 ${red ? "" : "flex-row-reverse"}`}>
      <div
        className={`pointer-events-none absolute inset-0 ${
          red
            ? "bg-[linear-gradient(100deg,rgba(190,18,60,0.42),rgba(120,20,45,0.16)_46%,transparent_78%)]"
            : "bg-[linear-gradient(260deg,rgba(29,78,216,0.42),rgba(20,50,120,0.16)_46%,transparent_78%)]"
        }`}
      />
      <div className={`pointer-events-none absolute inset-y-0 ${red ? "left-0" : "right-0"} w-[3px] ${red ? "bg-rose-500/80" : "bg-sky-400/80"}`} />

      <div className="relative flex shrink-0 flex-col items-center gap-1.5">
        <SetDots wins={red ? set.red : set.blue} total={set.total} red={red} />
        <p className="font-display text-[10px] uppercase tracking-[0.2em] text-amber-200/60">{solo ? "MATCH" : `SET ${red ? set.red : set.blue}`}</p>
      </div>

      <div className={`relative min-w-0 flex-1 ${red ? "text-right" : "text-left"}`}>
        <div className={`flex items-center gap-2 ${red ? "justify-end" : "justify-start"}`}>
          {country && <CountryFlag code={country} className="h-4 w-6 rounded-[2px]" />}
          <span className={`font-display text-[11px] font-bold tracking-[0.3em] ${red ? "text-rose-300" : "text-sky-300"}`}>
            {red ? "TEAM RED" : "TEAM BLUE"}
          </span>
        </div>
        <p data-no-i18n className="mt-1.5 truncate font-display text-[34px] font-black leading-none tracking-[-0.01em] text-white" title={label}>
          {label}
        </p>
        {!solo && members.length > 0 && (
          <p data-no-i18n className="mt-1.5 truncate text-[12px] leading-none text-slate-300/80">
            {members.join(" · ")}
          </p>
        )}
        {solo && first?.name && (
          <p className="mt-1.5 flex items-center gap-1.5 text-[12px] leading-none text-slate-300/80" style={{ justifyContent: red ? "flex-start" : "flex-start" }}>
            {first.submitted && (
              <span className="inline-flex items-center gap-1 text-emerald-300">
                <Check className="h-3 w-3" /> {model.language === "en" ? "Submitted" : "제출"}
              </span>
            )}
          </p>
        )}
      </div>
    </div>
  );
}

export default function BroadcastScoreboard({ model }) {
  const en = model?.language === "en";
  const redScore = Number(model?.red?.score) || 0;
  const blueScore = Number(model?.blue?.score) || 0;
  const total = Number(model?.total) || 1;
  const rule = model?.relay
    ? en ? `${total}-game relay` : `${total}판 릴레이`
    : total > 1
      ? en ? `${total}-game total` : `${total}게임 합산`
      : en ? "Single match" : "단판 승부";

  return (
    <div className="grid h-[150px] shrink-0 gap-3" style={{ gridTemplateColumns: "minmax(0,1fr) 286px minmax(0,1fr)" }}>
      <TeamPlate side="red" model={model} />

      <div className="bt-gold relative flex flex-col items-center justify-center gap-1 overflow-hidden">
        <div className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-amber-200/70 to-transparent" />
        <p className="font-display text-[10px] font-semibold uppercase tracking-[0.32em] text-amber-200/70">{en ? "CURRENT SCORE" : "현재 스코어"}</p>
        <div
          className="flex items-baseline gap-3"
          data-testid="broadcast-score"
          data-red={redScore}
          data-blue={blueScore}
          data-demo={model?.demo ? "1" : "0"}
        >
          <span className="font-display text-[54px] font-black leading-none tabular-nums text-white [text-shadow:0_0_26px_rgba(255,90,120,0.35)]">
            {redScore.toLocaleString("en-US")}
          </span>
          <span className="font-display text-[26px] font-bold leading-none text-amber-200/60">:</span>
          <span className="font-display text-[54px] font-black leading-none tabular-nums text-white [text-shadow:0_0_26px_rgba(70,140,255,0.35)]">
            {blueScore.toLocaleString("en-US")}
          </span>
        </div>
        <p className="font-display text-[11px] uppercase tracking-[0.14em] text-slate-400">{rule}</p>
        <div className="pointer-events-none absolute inset-x-6 bottom-0 h-px bg-gradient-to-r from-transparent via-amber-200/40 to-transparent" />
      </div>

      <TeamPlate side="blue" model={model} />
    </div>
  );
}
