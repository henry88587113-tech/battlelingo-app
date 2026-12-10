import { Check } from "lucide-react";
import ProfileAvatar from "@/components/profile/ProfileAvatar";
import { CountryFlag } from "@/components/profile/CountryFlag";

function SubmittedDot({ submitted }) {
  if (!submitted) return null;
  return (
    <span className="absolute -bottom-1 -left-1 grid h-[15px] w-[15px] place-items-center rounded-full border border-emerald-200/80 bg-emerald-400 text-[#04120a]">
      <Check className="h-2 w-2" strokeWidth={4} />
    </span>
  );
}

// 1:1 — 큰 프로필 사진 + 국기 + 닉네임, 작은 RED / BLUE 라벨.
function SoloPanel({ side, team }) {
  const red = side === "red";
  const player = (team.players || [])[0] || {};
  return (
    <div
      className={`flex h-[88px] w-[600px] shrink-0 items-center gap-4 rounded-2xl border px-5 ${
        red
          ? "border-rose-500/45 bg-gradient-to-r from-rose-600/40 via-rose-600/12 to-transparent shadow-[0_0_46px_-16px_rgba(255,30,66,0.95)]"
          : "flex-row-reverse border-cyan-400/45 bg-gradient-to-l from-cyan-500/35 via-cyan-500/10 to-transparent shadow-[0_0_46px_-16px_rgba(0,204,255,0.95)]"
      }`}
    >
      <div className="relative shrink-0">
        <ProfileAvatar
          name={player.name}
          photo={player.photo}
          color={red ? "rose" : "cyan"}
          className="h-[60px] w-[60px] border-2 border-white/30"
          textClassName="text-lg"
        />
        <span className="absolute -bottom-1 -right-1 overflow-hidden rounded-[3px] ring-2 ring-[#060b1e]">
          <CountryFlag code={player.country} className="h-3.5 w-5" />
        </span>
        <SubmittedDot submitted={player.submitted} />
      </div>

      <div className={`min-w-0 flex-1 ${red ? "text-left" : "text-right"}`}>
        <p
          className={`font-display text-[11px] font-bold tracking-[0.26em] ${
            red ? "text-rose-300" : "text-cyan-300"
          }`}
        >
          {red ? "RED" : "BLUE"}
        </p>
        <p className="mt-1 truncate font-display text-[26px] font-bold leading-none text-white">
          {player.name || "선수 입장 대기"}
        </p>
      </div>

      <p className="shrink-0 font-display text-[44px] font-bold leading-none tabular-nums text-white">
        {(team.score || 0).toLocaleString("en-US")}
      </p>
    </div>
  );
}

function MemberCard({ player, red }) {
  return (
    <div className="flex w-[118px] shrink-0 flex-col items-center gap-1">
      <div className="relative">
        <ProfileAvatar
          name={player?.name}
          photo={player?.photo}
          color={red ? "rose" : "cyan"}
          className="h-11 w-11 border border-white/25"
          textClassName="text-[14px]"
        />
        <span className="absolute -bottom-1 -right-1 overflow-hidden rounded-[3px] ring-2 ring-[#0a0f24]">
          <CountryFlag code={player?.country} className="h-3.5 w-5" />
        </span>
        <SubmittedDot submitted={player?.submitted} />
      </div>
      <p className="w-full truncate text-center font-display text-[13px] font-bold leading-none text-white">
        {player?.name || "빈 슬롯"}
      </p>
    </div>
  );
}

// 2:2 · 3:3 — 색상 배지 아래 팀원 프로필·국기·닉네임.
function TeamPanel({ side, team, size }) {
  const red = side === "red";
  const members = Array.from({ length: size }, (_, index) => (team.players || [])[index] || null);
  return (
    <div
      className={`flex h-[96px] w-[600px] shrink-0 items-center gap-3 rounded-2xl border px-4 ${
        red
          ? "border-rose-500/45 bg-gradient-to-r from-rose-600/40 via-rose-600/12 to-transparent shadow-[0_0_46px_-16px_rgba(255,30,66,0.95)]"
          : "flex-row-reverse border-cyan-400/45 bg-gradient-to-l from-cyan-500/35 via-cyan-500/10 to-transparent shadow-[0_0_46px_-16px_rgba(0,204,255,0.95)]"
      }`}
    >
      <div className="flex w-[150px] shrink-0 flex-col gap-1">
        <span
          className={`w-fit rounded-md border px-2 py-0.5 font-display text-[9px] font-bold tracking-[0.16em] ${
            red ? "border-rose-400/60 bg-rose-500/20 text-rose-100" : "border-cyan-400/60 bg-cyan-500/20 text-cyan-100"
          }`}
        >
          {red ? "RED" : "BLUE"}
        </span>
        {/* 팀명 + 팀원 3명 닢네임 묶음: 개인 카드 대신 팀 단위로 보여준다 */}
        <p className="line-clamp-2 font-display text-[15px] font-bold leading-tight text-white" title={team.label || ""}>
          {team.label || (red ? "RED TEAM" : "BLUE TEAM")}
        </p>
      </div>

      <div className={`flex min-w-0 flex-1 items-center gap-1 ${red ? "" : "flex-row-reverse"}`}>
        {members.map((player, index) => (
          <MemberCard key={`${side}-${index}`} player={player} red={red} />
        ))}
      </div>

      <p className="shrink-0 font-display text-[38px] font-bold leading-none tabular-nums text-white">
        {(team.score || 0).toLocaleString("en-US")}
      </p>
    </div>
  );
}

export default function BroadcastScoreboard({ model }) {
  const size = Number(model.teamSize) || Number(String(model.mode || "3v3").charAt(0)) || 3;
  const solo = size === 1;
  return (
    <div className="flex shrink-0 items-center">
      {solo ? <SoloPanel side="red" team={model.red} /> : <TeamPanel side="red" team={model.red} size={size} />}

      <div className="flex min-w-0 flex-1 justify-center">
        <p className="font-display text-[42px] font-bold italic leading-none tracking-[0.06em] text-white [text-shadow:0_0_28px_rgba(120,170,255,0.65)]">
          VS
        </p>
      </div>

      {solo ? <SoloPanel side="blue" team={model.blue} /> : <TeamPanel side="blue" team={model.blue} size={size} />}
    </div>
  );
}