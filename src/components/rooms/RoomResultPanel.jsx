// 경기 종료 후 선수 본인에게 보여 주는 승패 패널 + 상세 기록지.
// 단판은 선수별 점수·시간·정확도, 5게임 릴레이는 라운드(종목)별 점수·시간과 합계.
import ProfileAvatar from "@/components/profile/ProfileAvatar";
import { CountryFlag } from "@/components/profile/CountryFlag";
import EscapeEventLink from "@/components/escape/EscapeEventLink";
import { useAuth } from "@/lib/AuthContext";
import { nickOfUser } from "@/lib/escapeEvent";
import EscapeEventLink from "@/components/escape/EscapeEventLink";
import { useAuth } from "@/lib/AuthContext";
import { nickOfUser } from "@/lib/escapeEvent";
import { toast } from "sonner";
import { buildScoreSheet } from "@/lib/broadcast";
import { shareBattleLink } from "@/lib/games";
import { formatSeconds } from "@/lib/winner";

const num = (value) => Number(value) || 0;
const accuracyText = (value) => (value == null ? "—" : `${Math.round(Number(value) || 0)}%`);

function rosterOf(room, players, side) {
  const emails = room?.[`${side}_emails`] || [];
  const names = room?.[`${side}_names`] || [];
  const size = Math.max(emails.length, side === "red" ? (room?.red_names || []).length : (room?.blue_names || []).length);
  return Array.from({ length: size }, (_, index) => {
    const email = emails[index] || "";
    const live = (players || []).find((player) => player && email && player.email === email);
    return {
      email,
      name: live?.name || names[index] || "",
      photo: live?.photo || "",
      country: live?.country || "",
    };
  }).filter((player) => player.name || player.email);
}

function displayNameOf(room, players, side) {
  const names = rosterOf(room, players, side)
    .map((player) => player.name || String(player.email || "").split("@")[0])
    .filter(Boolean);
  if (names.length) return names.join(" · ");
  return side === "red" ? "RED" : "BLUE";
}

const REASON_TEXT = {
  manual: "관리자 확정",
  time: "동점 · 소요 시간 우위 판정",
  answered: "동점 · 정답 제출 시각 우위 판정",
  sudden: "동점 · 서든데스(단일 정답 최속) 판정",
  lottery: "완전 동점 · 공개 추첨으로 결정됨",
  score: "점수 우위",
  draw: "점수·소요 시간 동일 · 무승부",
};

export default function RoomResultPanel({ room, mySide, scores = [], players = [], games = [], teamSize = 1 }) {
  const { user } = useAuth();
  if (!mySide) return null;

  const relay = (games || []).length > 1;
  const lineup = (games && games.length ? games : [room?.game_type || "typing"]).slice(0, 5);
  const redPlayers = rosterOf(room, players, "red");
  const bluePlayers = rosterOf(room, players, "blue");
  const sheet = buildScoreSheet({
    rows: scores,
    lineup,
    redPlayers: redPlayers.map((player) => ({ ...player })),
    bluePlayers: bluePlayers.map((player) => ({ ...player })),
    relay,
    language: room?.language === "en" ? "en" : "ko",
  });

  const winner = room?.winner || "draw";
  const draw = winner === "draw";
  const won = !draw && winner === mySide;
  const redLabel = displayNameOf(room, players, "red");
  const blueLabel = displayNameOf(room, players, "blue");
  const winnerLabel = draw ? "무승부" : winner === "red" ? redLabel : blueLabel;
  const redScore = num(room?.red_score);
  const blueScore = num(room?.blue_score);
  // 기록지의 라운드별 소요 시간 합을 우선한다(라이브 폴백으로 저장된 값과 어긋나지 않게).
  const redMs = sheet.totals.red.ms || num(room?.red_elapsed_ms);
  const blueMs = sheet.totals.blue.ms || num(room?.blue_elapsed_ms);
  const mine = mySide === "red" ? { label: redLabel, score: redScore, ms: redMs } : { label: blueLabel, score: blueScore, ms: blueMs };
  const other = mySide === "red" ? { label: blueLabel, score: blueScore, ms: blueMs } : { label: redLabel, score: redScore, ms: redMs };

  const panelTone = draw
    ? "border-slate-500/30 bg-slate-500/10"
    : won
      ? "border-emerald-400/40 bg-emerald-400/10"
      : "border-rose-400/40 bg-rose-500/10";

  // 📤 결과 공유 — 내 승패·점수·상대 닉네임을 한 줄로, 링크는 사이트 링크.
  const shareResult = async () => {
    const ko = room?.language !== "en";
    const scoreText = `${mine.score.toLocaleString("en-US")} : ${other.score.toLocaleString("en-US")}`;
    const title = ko ? "배틀링고 경기 결과" : "BATTLE LINGO match result";
    const text = ko
      ? draw
        ? `배틀링고에서 ${scoreText}으로 무승부했어요! (상대: ${other.label}) 나도 도전해 볼래요?`
        : `배틀링고에서 ${scoreText}으로 ${won ? "승리" : "패배"}했어요! (상대: ${other.label}) 나도 도전해 볼래요?`
      : draw
        ? `I drew ${scoreText} in BATTLE LINGO! (vs ${other.label}) Want to try?`
        : `I ${won ? "won" : "lost"} ${scoreText} in BATTLE LINGO! (vs ${other.label}) Want to try?`;
    const result = await shareBattleLink({ title, text, url: window.location.origin });
    if (result.status === "copied") toast(ko ? "결과 문구가 복사되었어요!" : "Result copied!");
    else if (result.status === "failed") toast(ko ? "결과를 공유하지 못했어요." : "Could not share the result.");
  };

  return (
    <div className={`rounded-2xl border px-4 py-5 sm:px-6 ${panelTone}`}>
      <div className="text-center">
        <p className={`font-display font-bold ${draw ? "text-3xl text-slate-200" : won ? "gold-text text-3xl sm:text-4xl" : "text-2xl text-slate-200"}`}>
          {draw ? "🤝 무승부입니다" : `🏆 ${winnerLabel} 승리하셨습니다!`}
        </p>
        <p className="mt-1.5 text-[11px] text-slate-400">
          {REASON_TEXT[room?.winner_reason] || (draw ? REASON_TEXT.draw : REASON_TEXT.score)}
        </p>
        <p className={`mt-2 font-display text-sm font-semibold ${won ? "text-emerald-300" : draw ? "text-slate-300" : "text-rose-300"}`}>
          {draw ? "양 팀이 같은 성적을 냈습니다." : won ? "축하합니다! 이번 경기의 승자는 당신입니다." : "아쉽게 패배했습니다. 다음 경기에서 만나요!"}
        </p>
        <button
          type="button"
          onClick={shareResult}
          className="mt-3 inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/[0.06] px-3 py-1.5 font-display text-[11px] font-semibold text-white transition hover:border-cyan-400/50 hover:bg-cyan-400/10 hover:text-cyan-100"
        >
          📤 {room?.language === "en" ? "Share result" : "결과 공유"}
        </button>
      </div>

      {/* 총점수 · 총 소요 시간 요약 */}
      <div className="mt-4 grid grid-cols-[1fr_auto_1fr] items-center gap-2 rounded-xl border border-white/10 bg-black/20 px-3 py-3">
        <div className="min-w-0 text-right">
          <p className="truncate font-display text-[11px] tracking-[0.12em] text-rose-300">RED · {redLabel}</p>
          <p className="font-display text-2xl font-bold tabular-nums text-white">
            {redScore.toLocaleString("en-US")}
            <span className="ml-1 text-[11px] font-medium text-rose-200/80">
              {redMs ? `(${formatSeconds(redMs)})` : ""}
            </span>
          </p>
        </div>
        <p className="font-display text-lg font-bold text-slate-600">VS</p>
        <div className="min-w-0 text-left">
          <p className="truncate font-display text-[11px] tracking-[0.12em] text-cyan-300">BLUE · {blueLabel}</p>
          <p className="font-display text-2xl font-bold tabular-nums text-white">
            {blueScore.toLocaleString("en-US")}
            <span className="ml-1 text-[11px] font-medium text-cyan-200/80">
              {blueMs ? `(${formatSeconds(blueMs)})` : ""}
            </span>
          </p>
        </div>
      </div>
      <p className="mt-1.5 text-center text-[10px] text-slate-500">
        내 기록 · {mine.label} {mine.score.toLocaleString("en-US")}점
        {mine.ms ? ` / ${formatSeconds(mine.ms)}` : ""} · 상대 {other.score.toLocaleString("en-US")}점
        {other.ms ? ` / ${formatSeconds(other.ms)}` : ""}
      </p>

      {/* 상세 기록지 */}
      {!relay ? (
        <div className="mt-4 overflow-hidden rounded-xl border border-white/10">
          <div className="flex items-center justify-between bg-white/[0.05] px-3 py-2">
            <span className="font-display text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-300">단판 기록지</span>
            <span className="font-display text-[10px] text-slate-500">{sheet.solo.length}명</span>
          </div>
          <table className="w-full text-[11px]">
            <thead>
              <tr className="border-t border-white/10 bg-black/20 font-display text-[9px] uppercase tracking-[0.14em] text-slate-400">
                <th className="px-3 py-1.5 text-left">선수</th>
                <th className="px-2 py-1.5 text-right">점수</th>
                <th className="px-2 py-1.5 text-right">소요 시간</th>
                <th className="px-3 py-1.5 text-right">정확도</th>
              </tr>
            </thead>
            <tbody>
              {sheet.solo.map((player, index) => {
                const red = player.side === "red";
                const isWinner = !draw && player.side === winner;
                return (
                  <tr key={`${player.name}-${index}`} className={`border-t border-white/[0.06] ${isWinner ? "bg-amber-400/[0.06]" : ""}`}>
                    <td className="px-3 py-2">
                      <span className="flex min-w-0 items-center gap-1.5">
                        <span className={`rounded border px-1 py-0.5 font-display text-[8px] ${red ? "border-rose-400/40 text-rose-300" : "border-cyan-400/40 text-cyan-300"}`}>
                          {red ? "RED" : "BLUE"}
                        </span>
                        <ProfileAvatar name={player.name} photo={player.photo} className="h-5 w-5" textClassName="text-[9px]" />
                        <CountryFlag code={player.country} className="h-3 w-4" />
                        <span className="min-w-0 truncate text-slate-100">{player.name || "선수"}</span>
                      </span>
                    </td>
                    <td className="px-2 py-2 text-right font-display tabular-nums text-white">{player.score.toLocaleString("en-US")}</td>
                    <td className="px-2 py-2 text-right font-display tabular-nums text-amber-200">{player.played ? formatSeconds(player.ms) : "—"}</td>
                    <td className="px-3 py-2 text-right font-display tabular-nums text-slate-300">{accuracyText(player.accuracy)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="mt-4 overflow-hidden rounded-xl border border-white/10">
          <div className="flex items-center justify-between bg-white/[0.05] px-3 py-2">
            <span className="font-display text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-300">
              5게임 릴레이 기록지
            </span>
            <span className="font-display text-[10px] text-slate-500">
              {sheet.rounds.filter((item) => item.red.count || item.blue.count).length} / {sheet.rounds.length} 라운드
            </span>
          </div>
          <table className="w-full text-[11px]">
            <thead>
              <tr className="border-t border-white/10 bg-black/20 font-display text-[9px] uppercase tracking-[0.14em] text-slate-400">
                <th className="px-2 py-1.5 text-left">라운드</th>
                <th className="px-2 py-1.5 text-left">종목</th>
                <th className="px-2 py-1.5 text-right text-rose-300">RED 점수</th>
                <th className="px-2 py-1.5 text-right">시간</th>
                <th className="px-2 py-1.5 text-right text-cyan-300">BLUE 점수</th>
                <th className="px-2 py-1.5 text-right">시간</th>
              </tr>
            </thead>
            <tbody>
              {sheet.rounds.map((item) => (
                <tr key={item.roundIndex} className="border-t border-white/[0.06]">
                  <td className="px-2 py-2 font-display text-[10px] text-slate-400">R{item.roundIndex}</td>
                  <td className="px-2 py-2 text-slate-200">{item.title || "—"}</td>
                  <td className="px-2 py-2 text-right font-display tabular-nums text-white">
                    {item.red.count ? item.red.score.toLocaleString("en-US") : "—"}
                  </td>
                  <td className="px-2 py-2 text-right font-display tabular-nums text-amber-200">
                    {item.red.ms ? formatSeconds(item.red.ms) : "—"}
                  </td>
                  <td className="px-2 py-2 text-right font-display tabular-nums text-white">
                    {item.blue.count ? item.blue.score.toLocaleString("en-US") : "—"}
                  </td>
                  <td className="px-2 py-2 text-right font-display tabular-nums text-amber-200">
                    {item.blue.ms ? formatSeconds(item.blue.ms) : "—"}
                  </td>
                </tr>
              ))}
              <tr className="border-t-2 border-white/25 bg-white/[0.06] font-bold">
                <td className="px-2 py-2.5 font-display text-[10px] text-amber-200" colSpan={2}>
                  최종 합계
                </td>
                <td className="px-2 py-2.5 text-right font-display text-[13px] tabular-nums text-rose-200">
                  {redScore.toLocaleString("en-US")}
                </td>
                <td className="px-2 py-2.5 text-right font-display tabular-nums text-amber-200">
                  {redMs ? formatSeconds(redMs) : "—"}
                </td>
                <td className="px-2 py-2.5 text-right font-display text-[13px] tabular-nums text-cyan-200">
                  {blueScore.toLocaleString("en-US")}
                </td>
                <td className="px-2 py-2.5 text-right font-display tabular-nums text-amber-200">
                  {blueMs ? formatSeconds(blueMs) : "—"}
                </td>
              </tr>
            </tbody>
          </table>
          <div className="grid grid-cols-2 gap-2 border-t border-white/10 bg-black/20 px-3 py-2 text-[10px]">
            <p className="min-w-0 truncate text-rose-300">
              RED · {redLabel} · 정확도 {accuracyText(sheet.totals.red.accuracy)}
            </p>
            <p className="min-w-0 truncate text-right text-cyan-300">
              BLUE · {blueLabel} · 정확도 {accuracyText(sheet.totals.blue.accuracy)}
            </p>
          </div>
        </div>
      )}

      {/* 🎮 스페셜 이벤트 — 끝난 경기의 닉네임·팀을 그대로 들고 3:3 방탈출 팀전으로 이어진다. */}
      <EscapeEventLink nick={nickOfUser(user)} team={mySide} from="match" />
    </div>
  );
}
