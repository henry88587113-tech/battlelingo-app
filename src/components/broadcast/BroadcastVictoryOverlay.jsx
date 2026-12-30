// 경기 종료 순간 중계 화면 위에 뜨는 우승 세리머니 팝업 + 상세 기록지.
// 단판은 선수별 점수·시간·정확도, 5게임 릴레이는 라운드(종목)별 점수·시간과 합계.
import ProfileAvatar from "@/components/profile/ProfileAvatar";
import { CountryFlag } from "@/components/profile/CountryFlag";
import { formatSeconds } from "@/lib/winner";

const num = (value) => Number(value) || 0;
const accuracyText = (value) => (value == null ? "—" : `${Math.round(Number(value) || 0)}%`);

function PlayerChip({ player, red }) {
  if (!player) return null;
  return (
    <span className="flex min-w-0 items-center gap-1.5">
      <ProfileAvatar
        name={player.name}
        photo={player.photo}
        color={red ? "rose" : "cyan"}
        className="h-6 w-6 border border-white/25"
        textClassName="text-[10px]"
      />
      <CountryFlag code={player.country} className="h-3.5 w-5" />
      <span className="min-w-0 truncate">{player.name || "—"}</span>
    </span>
  );
}

export default function BroadcastVictoryOverlay({ model, onClose, onReplay }) {
  const en = model.language === "en";
  const draw = model.winnerSide === "draw";
  const reason = en
    ? draw
      ? "Draw · tied on score and time"
      : model.winnerReason === "time"
        ? `Tied · faster finish wins (${String(model.decision?.detail || "").split(" · ")[0]})`
        : model.winnerReason === "score"
          ? `Higher score · ${num(model.red.score).toLocaleString("en-US")} : ${num(model.blue.score).toLocaleString("en-US")}`
          : model.winnerReason === "manual"
            ? "Admin decision"
            : model.winnerReason === "forfeit"
              ? "Win by forfeit"
              : "Exact tie"
    : draw
      ? "무승부입니다 · 점수와 소요 시간이 모두 같습니다"
      : model.winnerReason === "time"
        ? `동점 · 소요 시간 우위 승 (${String(model.decision?.detail || "").split(" · ")[0]})`
        : model.winnerReason === "score"
          ? `점수 우위 승 · ${num(model.red.score).toLocaleString("en-US")} : ${num(model.blue.score).toLocaleString("en-US")}`
          : model.winnerReason === "manual"
            ? "관리자 확정 승"
            : "완전 동률";

  const sheet = model.sheet || { relay: false, rounds: [], totals: { red: {}, blue: {} }, solo: [] };
  const relay = Boolean(sheet.relay);
  const rounds = sheet.rounds || [];
  // 2026-12-25 (N1): 확정 후 지연 구제(late_reconciled)로 합산된 라운드 — "사후 반영" 배지.
  const lateLabel = en ? "Late added" : "사후 반영";
  const lateTag = (key) => (
    <span data-testid={`late-badge-${key}`} className="ml-1.5 rounded bg-amber-300/20 px-1.5 py-0.5 font-display text-[10px] font-semibold text-amber-200">
      {lateLabel}
    </span>
  );
  // 2026-12-30 (R16-1 P1④): 라운드 제한시간 만료 자동 제출 — 기록지 시간 옆 "(시간 초과)" 배지.
  const timeoutLabel = en ? "(time up)" : "(시간 초과)";
  const timeoutTag = (key) => (
    <span data-testid={`timeout-badge-${key}`} className="ml-1 rounded bg-rose-400/20 px-1 py-0.5 font-display text-[9px] font-semibold text-rose-200">
      {timeoutLabel}
    </span>
  );
  const redName = model.red?.label || "RED";
  const blueName = model.blue?.label || "BLUE";
  // 기록지의 라운드별 소요 시간 합을 우선한다.
  const redMs = num(sheet.totals?.red?.ms) || num(model.redMs);
  const blueMs = num(sheet.totals?.blue?.ms) || num(model.blueMs);

  return (
    <div className="absolute inset-0 z-[70] flex items-center justify-center" onClick={onClose} role="presentation">
      <div className="absolute inset-0 bg-[rgba(3,7,18,0.78)] backdrop-blur-sm" />
      <div
        onClick={(event) => event.stopPropagation()}
        className="relative flex max-h-[1000px] w-[1420px] flex-col rounded-3xl border-2 border-amber-300/60 bg-[#0a1330] px-10 py-7 shadow-[0_0_140px_-18px_rgba(251,191,36,0.9)]"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="닫기"
          className="absolute right-4 top-3 font-display text-[26px] leading-none text-slate-400 transition hover:text-white"
        >
          ×
        </button>

        {/* 승자 헤더 */}
        <div className="shrink-0 text-center">
          <div className="text-[62px] leading-none">🏆</div>
          <p className="mt-1 font-display text-[40px] font-bold leading-tight gold-text">
            {draw
              ? en
                ? "It's a draw"
                : "무승부입니다"
              : model.isFinal
                ? en
                  ? `🏆 CHAMPIONS! ${model.winnerName}`
                  : `🏆 최종 우승! ${model.winnerName}`
                : en
                  ? `${model.winnerName} wins!`
                  : `${model.winnerName} 승리!`}
          </p>
          <p className="mt-1.5 font-display text-[15px] text-amber-200">{reason}</p>
        </div>

        {/* 총점수 · 총 소요 시간 */}
        <div className="mt-4 grid shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-3 rounded-2xl border border-white/15 bg-black/30 px-6 py-3">
          <div className={`min-w-0 ${draw ? "" : model.winnerSide === "red" ? "rounded-xl ring-1 ring-amber-300/40" : ""}`}>
            <div className="flex items-center justify-end gap-2">
              <p className="truncate font-display text-[13px] tracking-[0.14em] text-rose-300">RED</p>
              <p className="truncate font-display text-[19px] font-bold text-white">{redName}</p>
            </div>
            <p className="text-right font-display text-[52px] font-bold leading-none tabular-nums text-rose-200">
              {num(model.red.score).toLocaleString("en-US")}
              <span className="ml-2 align-middle text-[17px] font-semibold text-amber-200">{redMs ? formatSeconds(redMs) : ""}</span>
            </p>
          </div>
          <div className="px-2 text-center">
            <p className="font-display text-[34px] font-bold italic leading-none text-slate-500">VS</p>
            <p className="mt-1 font-display text-[10px] tracking-[0.18em] text-slate-500">{relay ? "5 GAME RELAY" : "SINGLE MATCH"}</p>
          </div>
          <div className={`min-w-0 ${draw ? "" : model.winnerSide === "blue" ? "rounded-xl ring-1 ring-amber-300/40" : ""}`}>
            <div className="flex items-center gap-2">
              <p className="truncate font-display text-[19px] font-bold text-white">{blueName}</p>
              <p className="truncate font-display text-[13px] tracking-[0.14em] text-cyan-300">BLUE</p>
            </div>
            <p className="font-display text-[52px] font-bold leading-none tabular-nums text-cyan-200">
              {num(model.blue.score).toLocaleString("en-US")}
              <span className="ml-2 align-middle text-[17px] font-semibold text-amber-200">{blueMs ? formatSeconds(blueMs) : ""}</span>
            </p>
          </div>
        </div>

        {/* 상세 기록지 */}
        <div className="mt-4 min-h-0 flex-1 overflow-hidden rounded-2xl border border-white/15">
          <div className="flex items-center justify-between bg-white/[0.06] px-5 py-2">
            <span className="font-display text-[13px] font-bold uppercase tracking-[0.2em] text-slate-200">
              {en ? (relay ? "5-GAME RELAY · OFFICIAL SCORECARD" : "SINGLE MATCH · OFFICIAL SCORECARD") : relay ? "5게임 릴레이 공식 기록지" : "단판 공식 기록지"}
            </span>
            <span className="font-display text-[11px] text-slate-500">
              {relay ? en ? `${rounds.filter((item) => (item.red?.count || 0) + (item.blue?.count || 0) > 0).length} / ${rounds.length} rounds` : `${rounds.filter((item) => (item.red?.count || 0) + (item.blue?.count || 0) > 0).length} / ${rounds.length} 라운드` : en ? `${(sheet.solo || []).length} players` : `${(sheet.solo || []).length}명 참가`}
            </span>
          </div>

          {relay ? (
            <table className="w-full table-fixed text-[14px]">
              <thead>
                <tr className="border-t border-white/10 bg-black/25 font-display text-[11px] uppercase tracking-[0.16em] text-slate-400">
                  <th className="w-[80px] px-4 py-2 text-left">{en ? "Round" : "라운드"}</th>
                  <th className="px-3 py-2 text-left">{en ? "Game" : "종목"}</th>
                  <th className="w-[150px] px-3 py-2 text-right text-rose-300">{en ? "RED Score" : "RED 점수"}</th>
                  <th className="w-[130px] px-3 py-2 text-right">{en ? "RED Time" : "RED 시간"}</th>
                  <th className="w-[150px] px-3 py-2 text-right text-cyan-300">{en ? "BLUE Score" : "BLUE 점수"}</th>
                  <th className="w-[130px] px-4 py-2 text-right">{en ? "BLUE Time" : "BLUE 시간"}</th>
                </tr>
              </thead>
              <tbody>
                {rounds.map((item) => (
                  <tr key={item.roundIndex} className="border-t border-white/[0.07]">
                    <td className="px-4 py-2 font-display text-[12px] text-slate-400">R{item.roundIndex}</td>
                    <td className="truncate px-3 py-2 text-slate-100">{item.title || "—"}</td>
                    <td className="px-3 py-2 text-right font-display tabular-nums text-white">
                      {item.red?.count ? num(item.red.score).toLocaleString("en-US") : "—"}
                      {item.red?.late && lateTag(`red-${item.roundIndex}`)}
                    </td>
                    <td className="px-3 py-2 text-right font-display tabular-nums text-amber-200">
                      {item.red?.ms ? formatSeconds(item.red.ms) : "—"}
                      {item.red?.timedOut && timeoutTag(`red-${item.roundIndex}`)}
                    </td>
                    <td className="px-3 py-2 text-right font-display tabular-nums text-white">
                      {item.blue?.count ? num(item.blue.score).toLocaleString("en-US") : "—"}
                      {item.blue?.late && lateTag(`blue-${item.roundIndex}`)}
                    </td>
                    <td className="px-4 py-2 text-right font-display tabular-nums text-amber-200">
                      {item.blue?.ms ? formatSeconds(item.blue.ms) : "—"}
                      {item.blue?.timedOut && timeoutTag(`blue-${item.roundIndex}`)}
                    </td>
                  </tr>
                ))}
                <tr className="border-t-2 border-amber-300/40 bg-amber-400/[0.07] font-bold">
                  <td className="px-4 py-3 font-display text-[12px] text-amber-200" colSpan={2}>
                    {en ? "TOTAL" : "최종 합계"}
                    {sheet.hasLate && lateTag("total")}
                  </td>
                  <td className="px-3 py-3 text-right font-display text-[20px] tabular-nums text-rose-200">
                    {num(model.red.score).toLocaleString("en-US")}
                  </td>
                  <td className="px-3 py-3 text-right font-display text-[15px] tabular-nums text-amber-200">
                    {redMs ? formatSeconds(redMs) : "—"}
                  </td>
                  <td className="px-3 py-3 text-right font-display text-[20px] tabular-nums text-cyan-200">
                    {num(model.blue.score).toLocaleString("en-US")}
                  </td>
                  <td className="px-4 py-3 text-right font-display text-[15px] tabular-nums text-amber-200">
                    {blueMs ? formatSeconds(blueMs) : "—"}
                  </td>
                </tr>
              </tbody>
            </table>
          ) : (
            <table className="w-full table-fixed text-[14px]">
              <thead>
                <tr className="border-t border-white/10 bg-black/25 font-display text-[11px] uppercase tracking-[0.16em] text-slate-400">
                  <th className="w-[120px] px-4 py-2 text-left">{en ? "Team" : "팀"}</th>
                  <th className="px-3 py-2 text-left">{en ? "Player" : "선수"}</th>
                  <th className="w-[160px] px-3 py-2 text-right">{en ? "Score" : "점수"}</th>
                  <th className="w-[160px] px-3 py-2 text-right">{en ? "Time" : "소요 시간"}</th>
                  <th className="w-[150px] px-4 py-2 text-right">{en ? "Accuracy" : "정확도"}</th>
                </tr>
              </thead>
              <tbody>
                {(sheet.solo || []).map((player, index) => {
                  const red = player.side === "red";
                  const isWinner = !draw && player.side === model.winnerSide;
                  return (
                    <tr
                      key={`${player.name}-${index}`}
                      className={`border-t border-white/[0.07] ${isWinner ? "bg-amber-400/[0.07]" : ""}`}
                    >
                      <td className="px-4 py-2.5">
                        <span
                          className={`inline-flex rounded-md border px-2 py-0.5 font-display text-[10px] tracking-[0.14em] ${
                            red ? "border-rose-400/50 text-rose-200" : "border-cyan-400/50 text-cyan-200"
                          }`}
                        >
                          {red ? "RED" : "BLUE"}
                        </span>
                      </td>
                      <td className="px-3 py-2.5">
                        <PlayerChip player={player} red={red} />
                      </td>
                      <td className="px-3 py-2.5 text-right font-display text-[18px] tabular-nums text-white">
                        {num(player.score).toLocaleString("en-US")}
                        {player.late && lateTag(`solo-${index}`)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-display tabular-nums text-amber-200">
                        {player.played ? formatSeconds(player.ms) : "—"}
                        {player.timedOut && timeoutTag(`solo-${index}`)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-display tabular-nums text-slate-300">
                        {accuracyText(player.accuracy)}
                      </td>
                    </tr>
                  );
                })}
                <tr className="border-t-2 border-amber-300/40 bg-amber-400/[0.07] font-bold">
                  <td className="px-4 py-3 font-display text-[12px] text-amber-200" colSpan={2}>
                    {en ? "Team total" : "팀 합계"}
                  </td>
                  <td className="px-3 py-3 text-right font-display text-[18px] tabular-nums">
                    <span className="text-rose-200">{num(model.red.score).toLocaleString("en-US")}</span>
                    <span className="mx-2 text-slate-500">:</span>
                    <span className="text-cyan-200">{num(model.blue.score).toLocaleString("en-US")}</span>
                  </td>
                  <td className="px-3 py-3 text-right font-display text-[15px] tabular-nums text-amber-200">
                    {redMs ? formatSeconds(redMs) : "—"} / {blueMs ? formatSeconds(blueMs) : "—"}
                  </td>
                  <td className="px-4 py-3 text-right font-display text-[13px] tabular-nums text-slate-300">
                    {accuracyText(sheet.totals?.red?.accuracy)} / {accuracyText(sheet.totals?.blue?.accuracy)}
                  </td>
                </tr>
              </tbody>
            </table>
          )}
        </div>

        <div className="mt-4 flex shrink-0 items-center justify-center gap-3">
          <button
            type="button"
            onClick={onReplay}
            className="rounded-xl border border-amber-300/60 bg-amber-400/15 px-6 py-2.5 font-display text-[16px] font-semibold text-amber-200 transition hover:bg-amber-400/25"
          >
            {en ? "Replay fanfare" : "팡파레 다시 듣기"}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-white/15 bg-white/[0.05] px-6 py-2.5 font-display text-[16px] text-slate-200 transition hover:border-white/30"
          >
            {en ? "Close" : "닫기"}
          </button>
        </div>
      </div>
    </div>
  );
}
