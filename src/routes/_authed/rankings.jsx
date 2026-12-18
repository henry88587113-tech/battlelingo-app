import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { BarChart3, Crown, KeyRound, Trophy } from "lucide-react";
import { AdBannerSlot } from "@/components/layout/AppShell";
import ProfileAvatar from "@/components/profile/ProfileAvatar";
import { useAuth } from "@/lib/AuthContext";
import { GAMES } from "@/lib/games";
import { getEscapeRankings, getRankings } from "@/lib/server-fns";
import { ESCAPE_COURSE_OPTIONS, ESCAPE_MODE_OPTIONS, escapeCourseLabel, escapeModeLabel } from "@/lib/escapeRanking";
import { formatEscapeTime } from "@/lib/escapeRoom";

export const Route = createFileRoute("/_authed/rankings")({
  head: () => ({
    meta: [
      { title: "랭킹 · BATTLE LINGO" },
      { name: "description", content: "한국어·영어 배틀 개인 및 팀 리더보드와 방탈출 전용 최단 탈출 랭킹. 실제 경기 기록으로 집계됩니다." },
    ],
  }),
  component: RankingsPage,
});

const LANGUAGES = [
  { id: "all", label: "전체" },
  { id: "ko", label: "한국어" },
  { id: "en", label: "영어" },
];

const GAME_TABS = [{ id: "all", ko: "전체" }, ...GAMES.map((game) => ({ id: game.id, ko: game.short }))];

// 상단 탭 — 개인 / 팀 / 🔑 방탈랭킹(방탈출 전용, 최단 탈출 시간 순)
const RANK_TABS = [
  { id: "personal", label: "개인", testId: "rankings-tab-personal" },
  { id: "team", label: "팀", testId: "rankings-tab-team" },
  { id: "escape", label: "🔑 방탈랭킹", testId: "rankings-tab-escape" },
];

const EMPTY_ESCAPE = { players: [], totalRuns: 0, totalEscapes: 0 };

function RankBadge({ rank }) {
  return (
    <span
      className={`inline-grid h-6 w-6 shrink-0 place-items-center rounded-full font-display text-[10px] ${
        rank === 1
          ? "bg-amber-400 text-[#1a1204]"
          : rank <= 3
            ? "bg-white/15 text-white"
            : "bg-white/5 text-slate-400"
      }`}
    >
      {rank}
    </span>
  );
}

function RankingsPage() {
  const { user } = useAuth();
  const [tab, setTab] = useState("personal");
  const [language, setLanguage] = useState("all");
  const [gameType, setGameType] = useState("all");
  const [course, setCourse] = useState("all");
  const [mode, setMode] = useState("all");
  const [data, setData] = useState({ personal: [], teams: [], totalRuns: 0 });
  const [escapeData, setEscapeData] = useState(EMPTY_ESCAPE);
  const [loading, setLoading] = useState(true);
  const [blocked, setBlocked] = useState(false);

  useEffect(() => {
    let alive = true;
    // 비로그인 방문자: 집계 API가 막히므로 빈 표를 그리지 않고 바로 안내를 보여 준다.
    if (!user?.email) {
      setLoading(false);
      setBlocked(true);
      setData({ personal: [], teams: [], totalRuns: 0 });
      setEscapeData(EMPTY_ESCAPE);
      return undefined;
    }
    setLoading(true);
    setBlocked(false);
    const request =
      tab === "escape"
        ? getEscapeRankings({ data: { language, course, mode } }).then((result) => {
            if (!alive) return;
            setEscapeData(result || EMPTY_ESCAPE);
          })
        : getRankings({ data: { language, gameType } }).then((result) => {
            if (!alive) return;
            setData(result || { personal: [], teams: [], totalRuns: 0 });
          });
    request
      .then(() => {
        if (!alive) return;
        setLoading(false);
      })
      .catch(() => {
        // 비로그인(401) 상태에서는 집계 API가 막히므로 무한 로딩 대신 안내를 띄운다.
        if (!alive) return;
        if (tab === "escape") setEscapeData(EMPTY_ESCAPE);
        else setData({ personal: [], teams: [], totalRuns: 0 });
        setBlocked(true);
        setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [tab, language, gameType, course, mode, user?.email]);

  const personalEmpty = !loading && !blocked && data.personal.length === 0;
  const escapeEmpty = !loading && !blocked && escapeData.players.length === 0;
  const totalBadge =
    tab === "escape" ? `${escapeData.totalEscapes} Escapes` : `${data.totalRuns} Runs`;

  return (
    <div className="space-y-6 pb-16">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Leaderboard</p>
          <h1 className="mt-2 text-2xl font-bold text-white sm:text-3xl">랭킹</h1>
          <p className="mt-2 max-w-2xl break-keep break-words text-sm text-slate-400">
            솔로 연습과 매치룸에서 기록된 실제 점수만 집계합니다. 경기 수·승률은 종료된 매치룸 기준이며,
            방탈출 완주 기록은 <span className="text-cyan-200">🔑 방탈랭킹</span> 탭에서 최단 탈출 시간으로 따로 집계됩니다.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 font-display text-[10px] uppercase tracking-[0.18em] text-slate-400">
          <BarChart3 className="h-3 w-3" /> {totalBadge}
        </span>
      </header>

      {/* 상단 탭: 개인 / 팀 / 🔑 방탈랭킹 */}
      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="랭킹 종류">
        {RANK_TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            data-testid={item.testId}
            onClick={() => setTab(item.id)}
            className={`rounded-xl border px-4 py-2 text-xs font-semibold transition ${
              tab === item.id
                ? item.id === "escape"
                  ? "border-amber-300/60 bg-amber-300/15 text-amber-100"
                  : "border-cyan-400/50 bg-cyan-400/15 text-cyan-100"
                : "border-white/10 bg-white/[0.03] text-slate-400 hover:border-white/25"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {blocked ? (
        <div className="panel flex flex-col items-center gap-3 px-5 py-12 text-center">
          <Trophy className="h-6 w-6 text-slate-600" />
          <p className="text-sm text-slate-300">랭킹은 로그인 후 확인할 수 있어요.</p>
          <p className="text-[11px] text-slate-500">
            {tab === "escape"
              ? "로그인하면 방탈출 완주 기록이 방탈랭킹에 저장되고, 최단 탈출 시간 순위를 볼 수 있어요."
              : "전적을 남기고 랭킹에 등록하려면 로그인해 주세요."}
          </p>
          <Link to="/login" className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/40 bg-cyan-400/10 px-3.5 py-2 font-display text-[11.5px] font-semibold text-cyan-100">
            🔑 로그인
          </Link>
        </div>
      ) : (
      <div className="space-y-2">
        <div className="flex flex-wrap gap-1.5">
          {LANGUAGES.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setLanguage(item.id)}
              data-testid={`rankings-language-${item.id}`}
              className={`rounded-lg border px-3 py-1.5 text-[11px] transition ${
                language === item.id
                  ? "border-cyan-400/50 bg-cyan-400/10 text-cyan-100"
                  : "border-white/10 bg-white/[0.03] text-slate-400 hover:border-white/25"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
        {tab === "escape" ? (
          <div className="space-y-1.5" data-testid="escape-ranking-filters">
            <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-1">
              <span className="shrink-0 pr-1 font-display text-[10px] uppercase tracking-[0.16em] text-slate-500">코스</span>
              {ESCAPE_COURSE_OPTIONS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setCourse(item.id)}
                  data-testid={`escape-course-${item.id}`}
                  className={`shrink-0 rounded-lg border px-3 py-1.5 text-[11px] transition ${
                    course === item.id
                      ? "border-amber-300/50 bg-amber-300/10 text-amber-100"
                      : "border-white/10 bg-white/[0.03] text-slate-400 hover:border-white/25"
                  }`}
                >
                  {item.ko}
                </button>
              ))}
            </div>
            <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-1">
              <span className="shrink-0 pr-1 font-display text-[10px] uppercase tracking-[0.16em] text-slate-500">모드</span>
              {ESCAPE_MODE_OPTIONS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setMode(item.id)}
                  data-testid={`escape-mode-${item.id}`}
                  className={`shrink-0 rounded-lg border px-3 py-1.5 text-[11px] transition ${
                    mode === item.id
                      ? "border-violet-400/50 bg-violet-500/15 text-violet-100"
                      : "border-white/10 bg-white/[0.03] text-slate-400 hover:border-white/25"
                  }`}
                >
                  {item.ko}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1">
            {GAME_TABS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setGameType(item.id)}
                className={`shrink-0 rounded-lg border px-3 py-1.5 text-[11px] transition ${
                  gameType === item.id
                    ? "border-violet-400/50 bg-violet-500/15 text-violet-100"
                    : "border-white/10 bg-white/[0.03] text-slate-400 hover:border-white/25"
                }`}
              >
                {item.ko}
              </button>
            ))}
          </div>
        )}
      </div>
      )}

      {loading ? (
        <div className="panel px-5 py-14 text-center text-sm text-slate-500">
          {tab === "escape" ? "방탈출 기록을 집계하는 중…" : "랭킹을 집계하는 중…"}
        </div>
      ) : blocked ? null : tab === "escape" ? (
        escapeEmpty ? (
          <div className="panel flex flex-col items-center gap-3 px-6 py-14 text-center" data-testid="escape-ranking-empty">
            <KeyRound className="h-7 w-7 text-amber-300/70" />
            <p className="text-sm text-slate-300">아직 방탈출 완주 기록이 없습니다.</p>
            <p className="text-[11px] text-slate-500">
              로그인한 상태로 방탈출을 완주하면 최단 탈출 시간·점수·탈출 횟수가 이곳에 저장됩니다.
            </p>
            <div className="mt-1 flex flex-wrap justify-center gap-2">
              <Link
                to="/escape"
                className="rounded-xl bg-amber-300 px-4 py-2.5 font-display text-xs font-semibold text-[#1a1204] transition hover:bg-amber-200"
              >
                🔑 방탈출 도전하기
              </Link>
            </div>
          </div>
        ) : (
          <section data-testid="escape-ranking">
            <h2 className="mb-2.5 flex items-center gap-1.5 text-sm font-semibold text-slate-200">
              <KeyRound className="h-3.5 w-3.5 text-amber-300" /> 방탈출 랭킹
              <span className="text-[11px] font-normal text-slate-500">최단 탈출 시간 순 · {escapeData.totalEscapes}회 완주</span>
            </h2>
            {/* 모바일: 카드 */}
            <div className="panel divide-y divide-white/5 sm:hidden" data-testid="escape-ranking-cards">
              {escapeData.players.map((row) => {
                const mine = user?.email && row.email === String(user.email).toLowerCase();
                return (
                  <div key={`em-${row.email}`} className={`flex items-center gap-3 px-3 py-2.5 ${mine ? "bg-amber-300/10" : ""}`}>
                    <RankBadge rank={row.rank} />
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-1.5 text-[13px] font-medium text-slate-200">
                        <span className="min-w-0 truncate">{row.name}</span>
                        {mine && <span className="shrink-0 text-[9px] text-amber-300">ME</span>}
                      </p>
                      <p className="mt-0.5 truncate text-[10px] text-slate-500">
                        {escapeCourseLabel(row.course)} · {escapeModeLabel(row.mode, row.teamMode)} · {row.language === "en" ? "영어" : "한국어"}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="font-display text-[13px] font-semibold tabular-nums text-emerald-300">
                        {formatEscapeTime(row.bestMs)}
                      </p>
                      <p className="text-[9.5px] tabular-nums text-slate-500">
                        {row.bestScore}점 · {row.escapes}회
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
            {/* 데스크톱: 표 */}
            <div className="panel hidden overflow-x-auto sm:block">
              <table className="w-full min-w-[760px] text-left text-xs" data-testid="escape-ranking-table">
                <thead>
                  <tr className="border-b border-white/10 text-[10px] uppercase tracking-[0.14em] text-slate-500">
                    <th className="px-3 py-2.5 font-medium">순위</th>
                    <th className="px-3 py-2.5 font-medium">닉네임</th>
                    <th className="px-3 py-2.5 font-medium">코스</th>
                    <th className="px-3 py-2.5 font-medium">모드</th>
                    <th className="px-3 py-2.5 text-right font-medium">최단 탈출 시간</th>
                    <th className="px-3 py-2.5 text-right font-medium">점수</th>
                    <th className="px-3 py-2.5 text-right font-medium">탈출 횟수</th>
                  </tr>
                </thead>
                <tbody>
                  {escapeData.players.map((row) => {
                    const mine = user?.email && row.email === String(user.email).toLowerCase();
                    return (
                      <tr
                        key={row.email}
                        data-testid="escape-ranking-row"
                        className={`border-b border-white/5 last:border-0 ${
                          mine ? "bg-amber-300/10 text-amber-100" : "text-slate-300"
                        }`}
                      >
                        <td className="px-3 py-2.5">
                          <RankBadge rank={row.rank} />
                        </td>
                        <td className="max-w-[200px] px-3 py-2.5 font-medium">
                          <span className="flex items-center gap-2">
                            <ProfileAvatar
                              name={row.name}
                              photo={row.avatar}
                              className="h-6 w-6"
                              textClassName="text-[10px]"
                            />
                            <span className="min-w-0 truncate">{row.name}</span>
                            {mine && <span className="shrink-0 text-[9px] text-amber-300">ME</span>}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-slate-400">{escapeCourseLabel(row.course)}</td>
                        <td className="px-3 py-2.5 text-slate-400">
                          {escapeModeLabel(row.mode, row.teamMode)}
                          <span className="ml-1 text-[10px] text-slate-600">{row.language === "en" ? "영어" : "한국어"}</span>
                        </td>
                        <td className="px-3 py-2.5 text-right font-display font-semibold tabular-nums text-emerald-300">
                          {formatEscapeTime(row.bestMs)}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-cyan-300">{row.bestScore}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-slate-300">{row.escapes}회</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )
      ) : personalEmpty ? (
        <div className="panel flex flex-col items-center gap-3 px-6 py-14 text-center">
          <Trophy className="h-7 w-7 text-slate-600" />
          <p className="text-sm text-slate-300">아직 기록이 없습니다.</p>
          <p className="text-[11px] text-slate-500">첫 라운드를 플레이하면 이곳에 순위가 표시됩니다.</p>
          <div className="mt-1 flex flex-wrap justify-center gap-2">
            <Link
              to="/korean-battle"
              className="rounded-xl bg-cyan-400 px-4 py-2.5 font-display text-xs font-semibold text-[#04101a] transition hover:bg-cyan-300"
            >
              한국어 배틀 시작
            </Link>
            <Link
              to="/english-battle"
              className="rounded-xl border border-violet-400/40 bg-violet-500/10 px-4 py-2.5 font-display text-xs font-semibold text-violet-200 transition hover:bg-violet-500/20"
            >
              영어 배틀 시작
            </Link>
          </div>
        </div>
      ) : tab === "personal" ? (
        <section data-testid="personal-ranking">
          <h2 className="mb-2.5 text-sm font-semibold text-slate-200">개인 리더보드</h2>
          {/* 모바일: 표 대신 카드로 보여 점수 열이 화면 밖으로 잘리지 않게 한다(2026-12-14). */}
          <div className="panel divide-y divide-white/5 sm:hidden">
            {data.personal.map((row) => {
              const mine = user?.email && row.email === user.email;
              return (
                <div key={`m-${row.email}`} className={`flex items-center gap-3 px-3 py-2.5 ${mine ? "bg-cyan-400/10" : ""}`}>
                  <RankBadge rank={row.rank} />
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 text-[13px] font-medium text-slate-200">
                      <span className="min-w-0 truncate">{row.name}</span>
                      {mine && <span className="shrink-0 text-[9px] text-cyan-300">ME</span>}
                    </p>
                    <p className="mt-0.5 truncate text-[10px] text-slate-500">
                      {row.team ? `${row.team} · ` : ""}
                      {row.matches || 0}경기 · {row.matches ? `승률 ${row.winRate}%` : "승률 —"}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="font-display text-[13px] font-semibold tabular-nums text-cyan-300">
                      {row.total.toLocaleString("en-US")}
                    </p>
                    <p className="text-[9.5px] tabular-nums text-slate-500">최고 {row.best.toLocaleString("en-US")}</p>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="panel hidden overflow-x-auto sm:block">
            <table className="w-full min-w-[720px] text-left text-xs" data-testid="personal-ranking-table">
              <thead>
                <tr className="border-b border-white/10 text-[10px] uppercase tracking-[0.14em] text-slate-500">
                  <th className="px-3 py-2.5 font-medium">순위</th>
                  <th className="px-3 py-2.5 font-medium">닉네임</th>
                  <th className="px-3 py-2.5 font-medium">소속팀</th>
                  <th className="px-3 py-2.5 text-right font-medium">경기수</th>
                  <th className="px-3 py-2.5 text-right font-medium">승률</th>
                  <th className="px-3 py-2.5 text-right font-medium">누적점수</th>
                  <th className="px-3 py-2.5 text-right font-medium">최고점</th>
                </tr>
              </thead>
              <tbody>
                {data.personal.map((row) => {
                  const mine = user?.email && row.email === user.email;
                  return (
                    <tr
                      key={row.email}
                      data-testid="personal-ranking-row"
                      className={`border-b border-white/5 last:border-0 ${
                        mine ? "bg-cyan-400/10 text-cyan-100" : "text-slate-300"
                      }`}
                    >
                      <td className="px-3 py-2.5">
                        <RankBadge rank={row.rank} />
                      </td>
                      <td className="max-w-[180px] px-3 py-2.5 font-medium">
                        <span className="flex items-center gap-2">
                          <ProfileAvatar
                            name={row.name}
                            photo={row.avatar}
                            className="h-6 w-6"
                            textClassName="text-[10px]"
                          />
                          <span className="min-w-0 truncate">{row.name}</span>
                          {mine && <span className="shrink-0 text-[9px] text-cyan-300">ME</span>}
                        </span>
                      </td>
                      <td className="max-w-[140px] truncate px-3 py-2.5 text-slate-500">{row.team || "—"}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{row.matches || 0}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{row.matches ? `${row.winRate}%` : "—"}</td>
                      <td className="px-3 py-2.5 text-right font-display tabular-nums text-cyan-300">
                        {row.total.toLocaleString("en-US")}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-slate-400">
                        {row.best.toLocaleString("en-US")}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        <section data-testid="team-ranking">
          <h2 className="mb-2.5 flex items-center gap-1.5 text-sm font-semibold text-slate-200">
            <Crown className="h-3.5 w-3.5 text-amber-300" /> 팀 리더보드
          </h2>
          {data.teams.length === 0 ? (
            <div className="panel px-5 py-8 text-center text-[11px] text-slate-500">
              아직 종료된 팀 경기가 없습니다. 매치룸에서 팀 이름을 설정하고 경기를 마치면 집계됩니다.
            </div>
          ) : (
            <div className="panel divide-y divide-white/5">
              {data.teams.map((row) => (
                <div key={row.name} className="flex items-center gap-3 px-4 py-3">
                  <RankBadge rank={row.rank} />
                  <p className="min-w-0 flex-1 truncate text-sm text-slate-200">{row.name}</p>
                  <span className="shrink-0 text-[11px] text-slate-500">{row.games}경기</span>
                  <span className="shrink-0 text-[11px] text-slate-500">승률 {row.winRate}%</span>
                  <span className="shrink-0 font-display text-sm tabular-nums text-amber-300">
                    {row.points.toLocaleString("en-US")}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      <AdBannerSlot placement="rankings" />
    </div>
  );
}
