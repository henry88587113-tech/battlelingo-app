import { Crown, Users } from "lucide-react";
import ProfileAvatar from "@/components/profile/ProfileAvatar";
import { CountryFlag } from "@/components/profile/CountryFlag";
import { formatSeconds } from "@/lib/winner";
import { isBotEmail } from "@/lib/bots";
import { getLang, translateUi } from "@/lib/utils";
import { roomText } from "@/lib/roomText";

const LIVE_STATUS = {
  waiting: { text: "대기", tone: "border-white/10 bg-white/[0.04] text-slate-400" },
  ready: { text: "준비", tone: "border-emerald-400/30 bg-emerald-400/10 text-emerald-300" },
  typing: { text: "입력 중", tone: "border-cyan-400/30 bg-cyan-400/10 text-cyan-300" },
  submitted: { text: "제출", tone: "border-violet-400/30 bg-violet-500/10 text-violet-200" },
  finished: { text: "종료", tone: "border-slate-500/30 bg-slate-500/10 text-slate-300" },
};

// 팀 박스: 상단 점수 옆에 '레드 팀/블루 팀'이 아니라 실제 선수 닉네임·국기·프로필을 크게 보여 준다.
// 팀 색상은 작은 RED / BLUE 배지로만 구분한다.
export default function RoomTeamPanel({
  side,
  room,
  players,
  teamSize,
  directory,
  totals,
  mySide,
  busy,
  onJoin,
  playable,
  liveTotals,
  scoreBoard,
}) {
  const isRed = side === "red";
  const solo = Number(teamSize) === 1;
  const stored = Number(isRed ? room.red_score : room.blue_score) || 0;
  // 2026-12-23: 팀 합계 = 단일 스코어보드의 팀 합계(= 소속 선수 카드 점수 합).
  // RoomArena 가 liveScoreBoard 로 계산해 넘긴다 — 개인 카드와 팀 합계가 다른 식을 쓰지 않는다.
  const boardSide = scoreBoard ? (isRed ? scoreBoard.red : scoreBoard.blue) : null;
  const liveSide = boardSide ? Number(boardSide.total) || 0 : liveTotals ? (isRed ? liveTotals.red : liveTotals.blue) : 0;
  // 진행 중에는 RTDB 선수 점수 합계가 저장된 팀 점수보다 크다.
  const total = boardSide ? liveSide : Math.max(stored, Number(liveSide) || 0);
  const emails = (isRed ? room.red_emails : room.blue_emails) || [];
  const names = (isRed ? room.red_names : room.blue_names) || [];
  const sidePlayers = players.filter((player) => player.team === side);

  const slots = Array.from({ length: teamSize }, (_, index) => {
    const player = sidePlayers[index];
    if (player) return { name: player.name || player.email || `P${index + 1}`, email: player.email || "", live: player };
    const email = emails[index] || "";
    return {
      name: names[index] || "",
      email,
      live: email ? players.find((entry) => entry.email === email) || null : null,
    };
  });

  // Seats are free when nobody has actually joined, even if a roster name is listed.
  const canJoin = playable && !mySide && emails.length < teamSize;
  // 준비 상태는 대기실(대기/카운트다운)에서만 배지로 보여 준다.
  const lobbyPhase = room.status === "waiting" || room.status === "countdown";
  const winner = room.winner === side;

  const resolveSlot = (slot) => {
    if (!slot) return { name: "", email: "", live: null, photo: "", country: "", score: 0, statusUi: null };
    const live = slot.live;
    const stats = slot.email ? totals[slot.email] : null;
    const profile = directory.forEmail(slot.email);
    // 저장된 닉네임이 슬롯의 옛 이름보다 우선한다.
    const name = slot.name ? profile?.name || slot.name : "";
    // 2026-12-23: 카드 점수도 단일 스코어보드(저장 GameScore 합 + 상한 걸린 진행 점수)만 쓴다.
    //   RTDB live.score(각 폰이 따로 계산한 누적)를 카드에 따로 쓰면 팀 합계와 갈렸다.
    const emailKey = String(slot.email || "").trim().toLowerCase();
    const boardScore = boardSide && emailKey && boardSide.byEmail ? boardSide.byEmail[emailKey] : undefined;
    return {
      name,
      email: slot.email,
      live,
      photo: name ? live?.photo || profile?.photo || "" : "",
      country: profile?.country || live?.country || "KR",
      score:
        boardScore != null
          ? Number(boardScore) || 0
          : live
            ? Number(live.score) || 0
            : stats?.score || 0,
      statusUi: live ? LIVE_STATUS[live.status] || LIVE_STATUS.waiting : null,
    };
  };

  const soloSlot = solo ? resolveSlot(slots[0]) : null;
  const soloIsBot = Boolean(soloSlot?.email && isBotEmail(soloSlot.email));
  const readyBadge = soloSlot?.live ? (
    <span
      className={`rounded-full border px-1.5 py-0.5 font-display text-[9px] tracking-[0.1em] ${
        soloSlot.live.ready
          ? "border-emerald-400/40 bg-emerald-400/10 text-emerald-300"
          : "border-white/10 bg-white/[0.04] text-slate-400"
      }`}
    >
      {soloSlot.live.ready ? "✓ 준비 완료" : "대기 중"}
    </span>
  ) : null;

  return (
    <div
      className={`relative overflow-hidden rounded-2xl border p-4 ${
        isRed ? "border-rose-400/25 bg-rose-500/[0.06]" : "border-cyan-400/25 bg-cyan-400/[0.06]"
      }`}
    >
      <div className="flex items-center justify-between">
        <span
          className={`rounded-md border px-1.5 py-0.5 font-display text-[9px] uppercase tracking-[0.2em] ${
            isRed ? "border-rose-400/50 text-rose-300" : "border-cyan-400/50 text-cyan-300"
          }`}
        >
          {isRed ? "RED" : "BLUE"}
        </span>
        {winner && <Crown className="h-4 w-4 text-amber-300" />}
      </div>

      {solo ? (
        <div className="mt-2 flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <div className="relative shrink-0">
              <ProfileAvatar
                name={soloSlot?.name}
                photo={soloSlot?.photo}
                color={isRed ? "rose" : "cyan"}
                className="h-10 w-10 border border-white/25"
                textClassName="text-[13px]"
              />
              {soloSlot?.name && (
                <span className="absolute -bottom-1 -right-1 overflow-hidden rounded-[3px] ring-2 ring-[#0a0f24]">
                  {soloIsBot ? (
                    <span className="grid h-3.5 w-5 place-items-center bg-fuchsia-500 text-[8px] font-bold text-white">AI</span>
                  ) : (
                    <CountryFlag code={soloSlot.country} className="h-3.5 w-5" />
                  )}
                </span>
              )}
            </div>
            <div className="min-w-0">
              <p className="flex min-w-0 items-center gap-1.5">
                {!soloIsBot && <CountryFlag code={soloSlot?.country} className="h-3.5 w-5" />}
                <span className="truncate font-display text-[17px] font-bold leading-tight text-white">
                  {soloSlot?.name || roomText(getLang(), "선수 입장 대기")}
                </span>
                {soloIsBot && (
                  <span
                    data-testid="ai-rival-opponent-badge"
                    className="shrink-0 rounded-md border border-fuchsia-400/60 bg-fuchsia-500/25 px-1.5 py-0.5 font-display text-[9px] font-bold tracking-[0.02em] text-fuchsia-100"
                  >
                    {translateUi("🤖 AI 라이벌", getLang())}
                  </span>
                )}
              </p>
              <p className="mt-0.5 flex items-center gap-1.5 text-[10px] text-slate-400">
                {lobbyPhase ? readyBadge : soloSlot?.statusUi ? (
                  <span className={`rounded-full border px-1.5 py-0.5 font-display text-[9px] tracking-[0.1em] ${soloSlot.statusUi.tone}`}>
                    {soloSlot.statusUi.text}
                  </span>
                ) : null}
                {soloSlot?.live?.elapsedMs > 0 && soloSlot.live.status === "submitted" && (
                  <span className="font-display tabular-nums text-[10px] text-amber-300">
                    {formatSeconds(soloSlot.live.elapsedMs, getLang())}
                  </span>
                )}
                <span className="text-slate-500">개인 {soloSlot?.score ? soloSlot.score.toLocaleString("en-US") : 0}점</span>
              </p>
            </div>
          </div>
          <p className="shrink-0 font-display text-[34px] font-bold leading-none tabular-nums text-white">
            {total.toLocaleString("en-US")}
          </p>
        </div>
      ) : (
        <>
          <p className="mt-0.5 text-[10px] text-slate-500">팀 합계</p>
          <p className="mt-1 font-display text-3xl font-bold tabular-nums text-white">{total.toLocaleString("en-US")}</p>

          <div className="mt-3 space-y-1.5">
            {slots.map((slot, index) => {
              const info = resolveSlot(slot);
              const displayName = info.name;
              return (
                <div
                  key={index}
                  className={`flex items-center justify-between rounded-lg border px-2.5 py-1.5 text-[11px] ${
                    displayName ? "border-white/10 bg-black/25 text-slate-200" : "border-dashed border-white/10 text-slate-600"
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-1.5">
                    {info.photo && (
                      <ProfileAvatar name={displayName} photo={info.photo} className="h-5 w-5" textClassName="text-[9px]" />
                    )}
                    {displayName && !isBotEmail(info.email) && <CountryFlag code={info.country} className="h-3.5 w-5" />}
                    <span className="min-w-0 truncate font-semibold">{displayName || "빈 슬롯"}</span>
                    {displayName && isBotEmail(info.email) && (
                      <span className="shrink-0 rounded border border-fuchsia-400/60 bg-fuchsia-500/25 px-1 py-0.5 font-display text-[8px] font-bold text-fuchsia-100">
                        {translateUi("🤖 AI 라이벌", getLang())}
                      </span>
                    )}
                  </span>
                  <span className="flex shrink-0 items-center gap-1.5">
                    {displayName && <span className="font-display tabular-nums text-slate-400">{info.score.toLocaleString("en-US")}</span>}
                    {info.live?.elapsedMs > 0 && info.live.status === "submitted" && (info.live.ready || room.status !== "waiting") && (
                      <span className="font-display tabular-nums text-[9px] text-amber-300">{formatSeconds(info.live.elapsedMs, getLang())}</span>
                    )}
                    {lobbyPhase && info.live ? (
                      <span
                        className={`rounded-full border px-1.5 py-0.5 font-display text-[9px] tracking-[0.1em] ${
                          info.live.ready
                            ? "border-emerald-400/40 bg-emerald-400/10 text-emerald-300"
                            : "border-white/10 bg-white/[0.04] text-slate-400"
                        }`}
                      >
                        {info.live.ready ? "✓ 준비 완료" : "대기 중"}
                      </span>
                    ) : (
                      info.statusUi && (
                        <span className={`rounded-full border px-1.5 py-0.5 font-display text-[9px] tracking-[0.1em] ${info.statusUi.tone}`}>
                          {info.statusUi.text}
                        </span>
                      )
                    )}
                  </span>
                </div>
              );
            })}
          </div>
        </>
      )}

      {canJoin && (
        <button
          type="button"
          onClick={() => onJoin(side)}
          disabled={busy}
          className={`mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-[11px] font-medium transition ${
            isRed
              ? "border-rose-400/40 bg-rose-500/10 text-rose-200 hover:bg-rose-500/20"
              : "border-cyan-400/40 bg-cyan-400/10 text-cyan-200 hover:bg-cyan-400/20"
          } disabled:opacity-60`}
        >
          <Users className="h-3.5 w-3.5" /> {isRed ? "RED" : "BLUE"} 팀 참가
        </button>
      )}
    </div>
  );
}
