// 경기 종료 후 선수 본인에게 보여 주는 승패 패널 + 상세 기록지.
// 2026-12-21 KHUN92 전면 재작성:
//   · 패자 화면에도 "🏆 (상대팀) 승리하셨습니다!" 가 뜨던 문구 제거 → won 기준으로 나눈다.
//   · 승자: 큰 금색 "🏆 승리했어요!" / 우승이면 "🏆 우승!" + 초록 발광 [다음 라운드 가기 →]
//   · 패자: 큰 "아쉽게 탈락했어요" + [관전하기] [결과 공유]
//   · 최종 합계는 ALWAYS 화면에 보이는 라운드 행들의 합(sheet.totals)과 같다.
import { useEffect } from "react";
import { useNavigate, Link } from "@tanstack/react-router";
import ProfileAvatar from "@/components/profile/ProfileAvatar";
import { CountryFlag } from "@/components/profile/CountryFlag";
import EscapeEventLink from "@/components/escape/EscapeEventLink";
import { useAuth } from "@/lib/AuthContext";
import { nickOfUser } from "@/lib/escapeEvent";
import { toast } from "sonner";
import { buildScoreSheet } from "@/lib/broadcast";
import { buildResultOutcome } from "@/lib/resultOutcome";
import { isBotEmail, isBotRoom } from "@/lib/bots";
import { shareBattleLink } from "@/lib/games";
import { appUrl } from "@/lib/basePath";
import { formatSeconds } from "@/lib/winner";
import { roomText, roomRoundLabel } from "@/lib/roomText";
import { getLang, translateUi } from "@/lib/utils";
import { flushPendingScoresGlobalNow } from "@/lib/pendingScoreFlush";

const num = (value) => Number(value) || 0;
const accuracyText = (value) => (value == null ? "—" : `${Math.round(Number(value) || 0)}%`);

function rosterOf(room, players, side) {
  const emails = room?.[`${side}_emails`] || [];
  const names = room?.[`${side}_names`] || [];
  const size = Math.max(emails.length, names.length);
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
  ko: {
    manual: "관리자 확정",
    time: "동점 · 소요 시간 우위 판정",
    answered: "동점 · 정답 제출 시각 우위 판정",
    sudden: "동점 · 서든데스(단일 정답 최속) 판정",
    lottery: "완전 동점 · 공개 추첨으로 결정됨",
    score: "점수 우위",
    draw: "점수·소요 시간 동일 · 무승부",
  },
  en: {
    manual: "Confirmed by staff",
    time: "Tie · decided by faster total time",
    answered: "Tie · decided by earlier submission time",
    sudden: "Tie · decided by sudden death (fastest single answer)",
    lottery: "Dead tie · decided by public draw",
    score: "Higher score",
    draw: "Equal score and time · draw",
  },
};

/**
 * 결과 패널이 보여 줄 승패 화면 상태를 계산한다(단위 테스트용 순수 함수).
 * buildResultOutcome 은 @/lib/resultOutcome 에서 가져온다.
 */

export default function RoomResultPanel({
  room,
  mySide,
  scores = [],
  players = [],
  games = [],
  teamSize = 1,
  tournament = null,
  bracketMatch = null,
  nextMatch = null,
}) {
  const { user } = useAuth();
  const navigate = useNavigate();
  // 2026-12-30 (R16-1 P0①): 결과 화면에 다시 들어오면 이 기기의 미전송(지연) 점수를 즉시 재전송한다 —
  // 확정 뒤 도착한 점수는 서버가 late_reconcile 로 반영한다.
  useEffect(() => {
    flushPendingScoresGlobalNow();
  }, [room?.id, user?.email]);
  if (!mySide) return null;

  const lang = getLang();
  const t = (key, vars) => roomText(lang, key, vars);
  // 🤖 AI 라이벌(로컬 봇) 연습 경기 — 결과 화면에도 분명하게 배지 + 공식 기록 제외 안내를 보여 준다.
  const aiRival = isBotRoom(room);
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

  const outcome = buildResultOutcome({
    room,
    mySide,
    scores,
    relay,
    redPlayers,
    bluePlayers,
    lineup,
    tournament,
    bracketMatch,
    nextMatch,
  });
  const { draw, won, champion, redScore, blueScore, isFinal } = outcome;
  // 2026-12-25 (N1): 확정 후 지연 구제(late_reconciled)로 합산된 라운드 표시.
  const lateLabel = lang === "en" ? "Late added" : "사후 반영";
  // 2026-12-30 (R16-1 P1④): 라운드 제한시간 만료 자동 제출 — 시간 옆 "(시간 초과)" 배지.
  const timeoutLabel = lang === "en" ? "(time up)" : "(시간 초과)";

  const redLabel = displayNameOf(room, players, "red");
  const blueLabel = displayNameOf(room, players, "blue");
  const redMs = sheet.totals.red.ms || num(room?.red_elapsed_ms);
  const blueMs = sheet.totals.blue.ms || num(room?.blue_elapsed_ms);
  const mine = mySide === "red" ? { label: redLabel, score: redScore, ms: redMs } : { label: blueLabel, score: blueScore, ms: blueMs };
  const other = mySide === "red" ? { label: blueLabel, score: blueScore, ms: blueMs } : { label: redLabel, score: redScore, ms: redMs };
  const reasonTable = REASON_TEXT[lang === "en" ? "en" : "ko"];

  const panelTone = draw
    ? "border-slate-500/30 bg-slate-500/10"
    : won
      ? "border-amber-300/50 bg-[radial-gradient(circle_at_50%_0%,rgba(246,222,148,0.20),rgba(16,185,129,0.08)_45%,rgba(5,10,24,0.2))]"
      : "border-rose-400/40 bg-rose-500/10";

  const shareResult = async () => {
    const ko = room?.language !== "en" && lang !== "en";
    const scoreText = `${mine.score.toLocaleString("en-US")} : ${other.score.toLocaleString("en-US")}`;
    const title = ko ? "배틀링고 경기 결과" : "BATTLE LINGO match result";
    const text = ko
      ? draw
        ? `배틀링고에서 ${scoreText}으로 무승부했어요! (상대: ${other.label}) 나도 도전해 볼래요?`
        : `배틀링고에서 ${scoreText}으로 ${won ? "승리" : "패배"}했어요! (상대: ${other.label}) 나도 도전해 볼래요?`
      : draw
        ? `I drew ${scoreText} in BATTLE LINGO! (vs ${other.label}) Want to try?`
        : `I ${won ? "won" : "lost"} ${scoreText} in BATTLE LINGO! (vs ${other.label}) Want to try?`;
    const result = await shareBattleLink({ title, text, url: appUrl("/") });
    if (result.status === "copied") toast(t("결과 문구가 복사되었어요!"));
    else if (result.status === "failed") toast(t("결과를 공유하지 못했어요."));
  };

  const goNextRound = () => {
    if (nextMatch?.room_code) {
      navigate({ to: "/rooms/$code", params: { code: String(nextMatch.room_code).toUpperCase() } });
    } else if (tournament?.id) {
      navigate({ to: "/tournaments/$tournamentId", params: { tournamentId: tournament.id } });
    }
  };

  const watchLink = tournament?.id
    ? { to: "/tournaments/$tournamentId", params: { tournamentId: tournament.id } }
    : { to: "/broadcast", search: { code: room?.code || "" } };

  const shareButton = (
    <button
      type="button"
      data-testid="btn-share-result"
      onClick={shareResult}
      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/20 bg-white/[0.06] px-4 py-2.5 font-display text-xs font-semibold text-white transition hover:border-cyan-400/50 hover:bg-cyan-400/10 hover:text-cyan-100"
    >
      📤 {t("결과 공유")}
    </button>
  );

  return (
    <div className={`rounded-2xl border px-4 py-5 sm:px-6 ${panelTone}`} data-testid="room-result-panel" data-outcome={draw ? "draw" : won ? (champion ? "champion" : "won") : "lost"}>
      {/* ── 큰 승패 배너 ────────────────────────────────────────── */}
      <div className="text-center">
        {draw ? (
          <p data-testid="result-title" className="font-display text-3xl font-bold text-slate-200 sm:text-4xl">
            {t("🤝 무승부입니다")}
          </p>
        ) : won ? (
          <p
            data-testid="result-title"
            className={`font-display font-black leading-tight gold-text drop-shadow ${champion ? "text-4xl sm:text-6xl" : "text-4xl sm:text-5xl"}`}
          >
            {champion ? t("🏆 우승!") : t("🏆 승리했어요!")}
          </p>
        ) : (
          <p data-testid="result-title" className="font-display text-4xl font-black leading-tight text-rose-100 sm:text-5xl">
            {t("아쉽게 탈락했어요")}
          </p>
        )}

        <p className="mt-2 text-[11px] text-slate-400">
          {room?.round_label ? `${roomRoundLabel(lang, room.round_label)} · ` : ""}
          {reasonTable[room?.winner_reason] || (draw ? reasonTable.draw : reasonTable.score)}
        </p>
        <p className={`mt-2 font-display text-sm font-semibold ${draw ? "text-slate-300" : won ? "text-amber-200" : "text-rose-200"}`}>
          {draw
            ? t("양 팀이 같은 성적을 냈습니다.")
            : won
              ? champion
                ? t("대회 우승을 축하해요!")
                : t("축하합니다! 이번 경기의 승자는 당신입니다.")
              : t("다음 경기에서 만나요!")}
        </p>

        {aiRival && (
          <p
            data-testid="ai-rival-result-badge"
            className="mt-3 inline-flex flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5 rounded-full border border-fuchsia-400/50 bg-fuchsia-500/15 px-3 py-1 text-[11px] font-bold text-fuchsia-100"
          >
            <span>{translateUi("🤖 AI 라이벌", lang)}</span>
            <span className="font-medium text-fuchsia-100/80">
              · {translateUi("연습 경기 · 공식 랭킹·대회 기록 제외", lang)}
            </span>
          </p>
        )}

        {/* 승자: 다음 라운드 가기 / 패자: 관전하기 + 결과 공유 */}
        {!draw && won && (
          <div className="mt-5 flex flex-col items-center gap-2">
            {tournament?.id && !champion && !isFinal && (
              <button
                type="button"
                data-testid="btn-next-round"
                onClick={goNextRound}
                className="animate-pulse rounded-2xl bg-emerald-400 px-8 py-4 font-display text-lg font-black text-[#04120c] shadow-[0_0_42px_-4px_rgba(52,211,153,0.95)] ring-4 ring-emerald-300/55 transition hover:bg-emerald-300 active:scale-95"
              >
                {t("다음 라운드 가기 →")}
              </button>
            )}
            {tournament?.id && !champion && !isFinal && !nextMatch?.room_code && (
              <p className="max-w-md text-[11px] text-slate-400">{t("다음 라운드 상대가 정해지면 이 버튼으로 이동해요.")}</p>
            )}
            {tournament?.id && isFinal && !champion && (
              <Link
                to="/tournaments/$tournamentId"
                params={{ tournamentId: tournament.id }}
                data-testid="btn-final-result"
                className="rounded-2xl border border-amber-300/60 bg-amber-400/15 px-7 py-3.5 font-display text-base font-black text-amber-100 shadow-[0_0_36px_-8px_rgba(251,191,36,0.8)] transition hover:bg-amber-400/25"
              >
                {lang === "en" ? "🏆 View final results →" : "🏆 최종 결과 보기 →"}
              </Link>
            )}
            <div className="flex flex-wrap justify-center gap-2">
              {champion && tournament?.id && (
                <Link
                  to="/tournaments/$tournamentId"
                  params={{ tournamentId: tournament.id }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300/50 bg-amber-300/15 px-4 py-2.5 font-display text-xs font-semibold text-amber-100 transition hover:bg-amber-300/25"
                >
                  🏆 {t("대회 페이지 보기")}
                </Link>
              )}
              {shareButton}
            </div>
          </div>
        )}
        {!won && (
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Link
              to={watchLink.to}
              params={watchLink.params}
              search={watchLink.search}
              data-testid="btn-watch"
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-cyan-400/40 bg-cyan-400/10 px-4 py-2.5 font-display text-xs font-semibold text-cyan-100 transition hover:bg-cyan-400/20"
            >
              👀 {t("관전하기")}
            </Link>
            {shareButton}
          </div>
        )}
      </div>

      {/* 총점수 · 총 소요 시간 요약 */}
      <div className="mt-5 grid grid-cols-[1fr_auto_1fr] items-center gap-2 rounded-xl border border-white/10 bg-black/20 px-3 py-3">
        <div className="min-w-0 text-right">
          <p className="truncate font-display text-[11px] tracking-[0.12em] text-rose-300">RED · {redLabel}</p>
          <p data-testid="result-red-score" className="font-display text-2xl font-bold tabular-nums text-white">
            {redScore.toLocaleString("en-US")}
            <span className="ml-1 text-[11px] font-medium text-rose-200/80">{redMs ? `(${formatSeconds(redMs, lang)})` : ""}</span>
          </p>
        </div>
        <p className="font-display text-lg font-bold text-slate-600">VS</p>
        <div className="min-w-0 text-left">
          <p className="truncate font-display text-[11px] tracking-[0.12em] text-cyan-300">BLUE · {blueLabel}</p>
          <p data-testid="result-blue-score" className="font-display text-2xl font-bold tabular-nums text-white">
            {blueScore.toLocaleString("en-US")}
            <span className="ml-1 text-[11px] font-medium text-cyan-200/80">{blueMs ? `(${formatSeconds(blueMs, lang)})` : ""}</span>
          </p>
        </div>
      </div>
      <p className="mt-1.5 text-center text-[10px] text-slate-500">
        {lang === "en" ? "My record" : "내 기록"} · {mine.label} {mine.score.toLocaleString("en-US")}
        {mine.ms ? ` / ${formatSeconds(mine.ms, lang)}` : ""} · {lang === "en" ? "Opponent" : "상대"} {other.score.toLocaleString("en-US")}
        {other.ms ? ` / ${formatSeconds(other.ms, lang)}` : ""}
      </p>

      {/* 상세 기록지 */}
      {!relay ? (
        <div className="mt-4 overflow-hidden rounded-xl border border-white/10">
          <div className="flex items-center justify-between bg-white/[0.05] px-3 py-2">
            <span className="font-display text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-300">
              {lang === "en" ? "Single match score sheet" : "단판 기록지"}
            </span>
            <span className="font-display text-[10px] text-slate-500">{sheet.solo.length}명</span>
          </div>
          <table className="w-full text-[11px]">
            <thead>
              <tr className="border-t border-white/10 bg-black/20 font-display text-[9px] uppercase tracking-[0.14em] text-slate-400">
                <th className="px-3 py-1.5 text-left">{lang === "en" ? "Player" : "선수"}</th>
                <th className="px-2 py-1.5 text-right">{lang === "en" ? "Score" : "점수"}</th>
                <th className="px-2 py-1.5 text-right">{lang === "en" ? "Time" : "소요 시간"}</th>
                <th className="px-3 py-1.5 text-right">{lang === "en" ? "Accuracy" : "정확도"}</th>
              </tr>
            </thead>
            <tbody>
              {sheet.solo.map((player, index) => {
                const red = player.side === "red";
                const isWinner = !draw && player.side === (room?.winner || "");
                return (
                  <tr key={`${player.name}-${index}`} className={`border-t border-white/[0.06] ${isWinner ? "bg-amber-400/[0.06]" : ""}`}>
                    <td className="px-3 py-2">
                      <span className="flex min-w-0 items-center gap-1.5">
                        <span className={`rounded border px-1 py-0.5 font-display text-[8px] ${red ? "border-rose-400/40 text-rose-300" : "border-cyan-400/40 text-cyan-300"}`}>
                          {red ? "RED" : "BLUE"}
                        </span>
                        <ProfileAvatar name={player.name} photo={player.photo} className="h-5 w-5" textClassName="text-[9px]" />
                        {!isBotEmail(player.email) && <CountryFlag code={player.country} className="h-3 w-4" />}
                        <span className="min-w-0 truncate text-slate-100">{player.name || "선수"}</span>
                        {isBotEmail(player.email) && (
                          <span className="shrink-0 rounded border border-fuchsia-400/60 bg-fuchsia-500/25 px-1 py-0.5 font-display text-[8px] font-bold text-fuchsia-100">
                            {translateUi("🤖 AI 라이벌", lang)}
                          </span>
                        )}
                      </span>
                    </td>
                    <td className="px-2 py-2 text-right font-display tabular-nums text-white">{player.score.toLocaleString("en-US")}{player.late && <span data-testid="late-badge-solo" className="ml-1 rounded bg-amber-300/20 px-1 py-0.5 text-[8px] font-semibold text-amber-200">{lateLabel}</span>}</td>
                    <td className="px-2 py-2 text-right font-display tabular-nums text-amber-200">
                      {player.played ? formatSeconds(player.ms, lang) : "—"}
                      {player.timedOut && (
                        <span data-testid={`timeout-badge-solo-${index}`} className="ml-1 rounded bg-rose-400/20 px-1 py-0.5 text-[8px] font-semibold text-rose-200">
                          {timeoutLabel}
                        </span>
                      )}
                    </td>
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
              {lang === "en" ? "5-game relay score sheet" : "5게임 릴레이 기록지"}
            </span>
            <span className="font-display text-[10px] text-slate-500">
              {sheet.rounds.filter((item) => item.red.count || item.blue.count).length} / {sheet.rounds.length} {lang === "en" ? "rounds" : "라운드"}
            </span>
          </div>
          <table className="w-full text-[11px]">
            <thead>
              <tr className="border-t border-white/10 bg-black/20 font-display text-[9px] uppercase tracking-[0.14em] text-slate-400">
                <th className="px-2 py-1.5 text-left">{lang === "en" ? "Round" : "라운드"}</th>
                <th className="px-2 py-1.5 text-left">{lang === "en" ? "Game" : "종목"}</th>
                <th className="px-2 py-1.5 text-right text-rose-300">RED</th>
                <th className="px-2 py-1.5 text-right">{lang === "en" ? "Time" : "시간"}</th>
                <th className="px-2 py-1.5 text-right text-cyan-300">BLUE</th>
                <th className="px-2 py-1.5 text-right">{lang === "en" ? "Time" : "시간"}</th>
              </tr>
            </thead>
            <tbody>
              {sheet.rounds.map((item) => (
                <tr key={item.roundIndex} className="border-t border-white/[0.06]">
                  <td className="px-2 py-2 font-display text-[10px] text-slate-400">R{item.roundIndex}</td>
                  <td className="px-2 py-2 text-slate-200">{item.title || "—"}</td>
                  <td data-testid={`round-red-${item.roundIndex}`} className="px-2 py-2 text-right font-display tabular-nums text-white">
                    {item.red.count ? item.red.score.toLocaleString("en-US") : "—"}
                    {item.red.late && (
                      <span data-testid={`late-red-${item.roundIndex}`} className="ml-1 rounded bg-amber-300/20 px-1 py-0.5 text-[8px] font-semibold text-amber-200">{lateLabel}</span>
                    )}
                  </td>
                  <td className="px-2 py-2 text-right font-display tabular-nums text-amber-200">
                    {item.red.ms ? formatSeconds(item.red.ms, lang) : "—"}
                    {item.red.timedOut && (
                      <span data-testid={`timeout-badge-red-${item.roundIndex}`} className="ml-1 rounded bg-rose-400/20 px-1 py-0.5 text-[8px] font-semibold text-rose-200">
                        {timeoutLabel}
                      </span>
                    )}
                  </td>
                  <td data-testid={`round-blue-${item.roundIndex}`} className="px-2 py-2 text-right font-display tabular-nums text-white">
                    {item.blue.count ? item.blue.score.toLocaleString("en-US") : "—"}
                    {item.blue.late && (
                      <span data-testid={`late-blue-${item.roundIndex}`} className="ml-1 rounded bg-amber-300/20 px-1 py-0.5 text-[8px] font-semibold text-amber-200">{lateLabel}</span>
                    )}
                  </td>
                  <td className="px-2 py-2 text-right font-display tabular-nums text-amber-200">
                    {item.blue.ms ? formatSeconds(item.blue.ms, lang) : "—"}
                    {item.blue.timedOut && (
                      <span data-testid={`timeout-badge-blue-${item.roundIndex}`} className="ml-1 rounded bg-rose-400/20 px-1 py-0.5 text-[8px] font-semibold text-rose-200">
                        {timeoutLabel}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
              <tr className="border-t-2 border-white/25 bg-white/[0.06] font-bold">
                <td className="px-2 py-2.5 font-display text-[10px] text-amber-200" colSpan={2}>
                  {lang === "en" ? "FINAL TOTAL" : "최종 합계"}
                  {sheet.hasLate && (
                    <span data-testid="late-badge-total" className="ml-1.5 rounded bg-amber-300/20 px-1 py-0.5 text-[8px] font-semibold text-amber-200">{lateLabel}</span>
                  )}
                </td>
                <td data-testid="sheet-total-red" className="px-2 py-2.5 text-right font-display text-[13px] tabular-nums text-rose-200">
                  {redScore.toLocaleString("en-US")}
                </td>
                <td className="px-2 py-2.5 text-right font-display tabular-nums text-amber-200">{redMs ? formatSeconds(redMs, lang) : "—"}</td>
                <td data-testid="sheet-total-blue" className="px-2 py-2.5 text-right font-display text-[13px] tabular-nums text-cyan-200">
                  {blueScore.toLocaleString("en-US")}
                </td>
                <td className="px-2 py-2.5 text-right font-display tabular-nums text-amber-200">{blueMs ? formatSeconds(blueMs, lang) : "—"}</td>
              </tr>
            </tbody>
          </table>
          <div className="grid grid-cols-2 gap-2 border-t border-white/10 bg-black/20 px-3 py-2 text-[10px]">
            <p className="min-w-0 truncate text-rose-300">
              RED · {redLabel} · {lang === "en" ? "Accuracy" : "정확도"} {accuracyText(sheet.totals.red.accuracy)}
            </p>
            <p className="min-w-0 truncate text-right text-cyan-300">
              BLUE · {blueLabel} · {lang === "en" ? "Accuracy" : "정확도"} {accuracyText(sheet.totals.blue.accuracy)}
            </p>
          </div>
        </div>
      )}

      {/* 🎮 스페셜 이벤트 — 끝난 경기의 닉네임·팀을 그대로 들고 3:3 방탈출 팀전으로 이어진다. */}
      <EscapeEventLink nick={nickOfUser(user)} team={mySide} from="match" />
      {/* (EN 은 EscapeEventLink 가 자체적으로 영어 문구를 고른다) */}
    </div>
  );
}
