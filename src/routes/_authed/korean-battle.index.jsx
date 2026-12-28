import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { ArrowUpRight, Flame, ListChecks, Trophy } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { BotBattleLauncher } from "@/components/rooms/CreateRoomDialog";
import QuickMatchLauncher from "@/components/rooms/QuickMatchLauncher";
import { useAuth } from "@/lib/AuthContext";
import { ACCENTS, GAMES, GAME_MAP } from "@/lib/games";
import { AREAS, AREA_MAP, DIFFICULTIES, TOPIK_LEVELS, areaOf, levelOf } from "@/lib/categories";
import { TOPIK_BANDS, TOPIK_TOTAL, topikCounts } from "@/lib/questionBank";
import { getQuestions } from "@/lib/server-fns";
import { QUESTION_BANK } from "@/lib/questionBank";

export const Route = createFileRoute("/_authed/korean-battle/")({
  head: () => ({
    meta: [
      { title: "한국어 배틀 · 8종 게임 · BATTLE LINGO" },
      {
        name: "description",
        content: "듣기·읽기·쓰기·말하기 4개 영역, 초급·중급·고급 난이도, TOPIK I·II 급수로 8개 종목을 골라 플레이하세요.",
      },
    ],
  }),
  // 비로그인 체험: 서버 없이 앱에 들어 있는 문제 은행으로 바로 플레이한다.
  loader: async ({ context }) => ({ questions: context.user ? await getQuestions() : QUESTION_BANK }),
  component: KoreanBattleHome,
});

const ALL = "all";

function FilterGroup({ label, options, value, onChange }) {
  return (
    <div className="flex items-center gap-2">
      <span className="shrink-0 font-display text-[9px] uppercase tracking-[0.18em] text-slate-500">{label}</span>
      <div className="no-scrollbar flex gap-1 overflow-x-auto">
        <button
          type="button"
          onClick={() => onChange(ALL)}
          className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] transition ${
            value === ALL
              ? "border-cyan-400/50 bg-cyan-400/15 text-cyan-100"
              : "border-white/10 bg-white/[0.03] text-slate-400 hover:border-white/25"
          }`}
        >
          전체
        </button>
        {options.map((option) => (
          <button
            key={option.id}
            type="button"
            onClick={() => onChange(option.id)}
            className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] transition ${
              value === option.id
                ? "border-cyan-400/50 bg-cyan-400/15 text-cyan-100"
                : "border-white/10 bg-white/[0.03] text-slate-400 hover:border-white/25"
            }`}
          >
            {option.ko}
          </button>
        ))}
      </div>
    </div>
  );
}

function KoreanBattleHome() {
  const { questions } = Route.useLoaderData();
  const { user } = useAuth();
  const [scores, setScores] = useState([]);
  const [area, setArea] = useState(ALL);
  const [difficulty, setDifficulty] = useState(ALL);
  const [topik, setTopik] = useState(ALL);
  const topikCountsByBand = useMemo(() => topikCounts(), []);

  useEffect(() => {
    if (!user?.email) return;
    base44.entities.GameScore.filter({ player_email: user.email }, { sort: "-created_date", limit: 40 }).then(
      (page) => setScores(page.items || []),
    );
  }, [user?.email]);

  const stats = useMemo(() => {
    const map = {};
    (questions || []).forEach((question) => {
      const entry = map[question.game_type] || { levels: {}, bands: {} };
      if (question.difficulty) entry.levels[question.difficulty] = (entry.levels[question.difficulty] || 0) + 1;
      const band = question.level || levelOf(question.difficulty);
      entry.bands[band] = (entry.bands[band] || 0) + 1;
      map[question.game_type] = entry;
    });
    return map;
  }, [questions]);

  const filtered = GAMES.filter((game) => {
    if (area !== ALL && areaOf(game.id) !== area) return false;
    const stat = stats[game.id] || { levels: {}, bands: {} };
    if (difficulty !== ALL && !stat.levels[difficulty]) return false;
    if (topik !== ALL && !stat.bands[topik]) return false;
    return true;
  });

  const bestOf = (gameId) =>
    scores
      .filter((score) => score.game_type === gameId && (score.language || "ko") === "ko")
      .reduce((max, score) => Math.max(max, score.score || 0), 0);

  const reset = () => {
    setArea(ALL);
    setDifficulty(ALL);
    setTopik(ALL);
  };

  return (
    <div className="space-y-7">
      {/* 👩‍🏫 교사 문제 올리기 — 선생님이 올린 문제를 이 화면의 게임들로 바로 출제한다. */}
      <section
        data-testid="teacher-bank-banner"
        className="panel flex flex-wrap items-center justify-between gap-3 border-emerald-400/25 bg-gradient-to-br from-emerald-500/10 to-transparent p-4"
      >
        <div className="min-w-0">
          <p className="eyebrow text-emerald-200">Teacher · My questions</p>
          <h2 className="mt-1 text-sm font-semibold text-white">👩‍🏫 선생님 문제로 게임하기</h2>
          <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
            엑셀·CSV·복사 붙여넣기로 문제를 올리면 세트 코드 하나로 빈칸·타이핑·방탈출에서 바로 출제됩니다.
          </p>
        </div>
        <Link
          to="/teacher-bank"
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-emerald-400/20 px-3 py-2 font-display text-[11px] font-semibold text-emerald-100 transition hover:bg-emerald-400/30"
        >
          교사 문제 올리기 <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
      </section>

      {/* 📝 TOPIK 전용 모드 — 8종 미니게임과 별도로 실제 시험지형 4지선다로 진행 */}
      <section className="panel relative overflow-hidden border-violet-400/25 bg-gradient-to-br from-violet-600/15 via-cyan-500/5 to-transparent p-4 sm:p-5">
        <div className="pointer-events-none absolute -right-16 -top-20 h-48 w-48 rounded-full bg-violet-500/20 blur-3xl" />
        <div className="relative flex flex-wrap items-end justify-between gap-2">
          <div className="min-w-0">
            <p className="eyebrow text-violet-200">TOPIK Exam Mode</p>
            <h2 className="mt-1.5 text-lg font-semibold text-white">📝 TOPIK 실전 모드</h2>
            <p className="mt-1.5 max-w-2xl text-xs leading-relaxed text-slate-300">
              실제 시험지처럼 유형 배지 + 지문·대화문 + 4지선다(①②③④)로 풉니다. 어휘·문법 · 순서 배열 · 내용 일치 · 중심 생각 · 듣기(🔊 다시 듣기) · 정답 1개당 10점 · 10문제 100점 만점
            </p>
          </div>
          <span className="shrink-0 rounded-full border border-violet-400/30 bg-violet-500/10 px-3 py-1 text-[11px] text-violet-200">
            {`${TOPIK_TOTAL}문제 수록`}
          </span>
        </div>
        <div className="relative mt-3 grid gap-2 sm:grid-cols-3">
          {TOPIK_BANDS.map((band) => (
            <Link
              key={band.id}
              to="/korean-battle/$gameId"
              params={{ gameId: "topik" }}
              search={{ level: band.id }}
              className="group rounded-xl border border-white/10 bg-white/[0.03] p-3.5 transition hover:border-violet-400/50 hover:bg-white/[0.07]"
            >
              <p className="font-display text-[9px] uppercase tracking-[0.18em] text-violet-200/80">{band.label}</p>
              <p className="mt-1 text-sm font-semibold text-white">{band.ko}</p>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-400">{band.desc}</p>
              <p className="mt-2.5 flex items-center justify-between text-[11px] text-slate-500">
                <span>{`${topikCountsByBand[band.id] || 0}문제 수록`}</span>
                <span className="inline-flex items-center gap-1 font-display text-[10px] uppercase tracking-[0.12em] text-cyan-200 group-hover:text-white">
                  실전 시작 <ArrowUpRight className="h-3 w-3" />
                </span>
              </p>
            </Link>
          ))}
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="panel flex flex-1 flex-wrap gap-2.5 p-3.5">
          <FilterGroup label="영역" options={AREAS} value={area} onChange={setArea} />
          <FilterGroup label="난이도" options={DIFFICULTIES} value={difficulty} onChange={setDifficulty} />
          <FilterGroup label="급수" options={TOPIK_LEVELS} value={topik} onChange={setTopik} />
        </div>
        <Link
          to="/korean-battle/preliminary"
          className="inline-flex items-center gap-2 rounded-xl border border-violet-400/30 bg-violet-500/10 px-4 py-2.5 font-display text-xs font-semibold text-violet-200 transition hover:bg-violet-500/20"
        >
          <ListChecks className="h-4 w-4" /> 예선 5종 연속
        </Link>
        <QuickMatchLauncher language="ko" />
        <BotBattleLauncher language="ko" />
      </div>

      {filtered.length === 0 ? (
        <div className="panel flex flex-col items-center gap-3 px-6 py-14 text-center">
          <p className="text-sm text-slate-400">조건에 맞는 종목이 없습니다. 필터를 바꿔 보세요.</p>
          <button
            type="button"
            onClick={reset}
            className="rounded-lg border border-cyan-400/40 bg-cyan-400/10 px-3 py-1.5 text-[11px] text-cyan-200"
          >
            필터 초기화
          </button>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((game) => {
            const Icon = game.icon;
            const accent = ACCENTS[game.accent];
            const best = bestOf(game.id);
            const stat = stats[game.id] || { levels: {} };
            const bands = [...new Set(DIFFICULTIES.filter((d) => stat.levels[d.id]).map((d) => d.topik))];
            return (
              <Link
                key={game.id}
                to="/korean-battle/$gameId"
                params={{ gameId: game.id }}
                className={`group relative overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03] p-5 transition-all duration-300 hover:-translate-y-0.5 hover:bg-white/[0.06] ${accent.border}`}
              >
                <div className={`absolute -right-12 -top-12 h-28 w-28 rounded-full bg-gradient-to-br ${accent.glow} to-transparent blur-2xl`} />
                <div className="relative flex items-start justify-between">
                  <div className={`grid h-11 w-11 place-items-center rounded-xl border border-white/10 bg-black/25 ${accent.text}`}>
                    <Icon className="h-5 w-5" />
                  </div>
                  <ArrowUpRight className="h-4 w-4 text-slate-600 transition group-hover:text-white" />
                </div>
                <h2 className="relative mt-4 text-base font-semibold text-white">{game.ko}</h2>
                <p className="word-keep relative font-display text-[10px] uppercase tracking-[0.18em] text-slate-500">{game.en}</p>
                <p className="relative mt-2.5 text-xs leading-relaxed text-slate-400">{game.desc}</p>

                <div className="relative mt-3 flex flex-wrap items-center gap-1">
                  <span className="rounded-md border border-cyan-400/25 bg-cyan-400/10 px-1.5 py-0.5 text-[10px] text-cyan-200">
                    {AREA_MAP[areaOf(game.id)]?.ko}
                  </span>
                  {DIFFICULTIES.filter((d) => stat.levels[d.id]).map((d) => (
                    <span key={d.id} className="rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-[10px] text-slate-400">
                      {d.ko}
                    </span>
                  ))}
                  {bands.map((band) => (
                    <span key={band} className="rounded-md border border-violet-400/25 bg-violet-500/10 px-1.5 py-0.5 font-display text-[9px] text-violet-200">
                      {band === "topik1" ? "TOPIK I" : "TOPIK II"}
                    </span>
                  ))}
                </div>

                <div className="relative mt-3 flex items-center justify-start gap-3 border-t border-white/10 pt-3 sm:justify-between">
                  <span className="inline-flex items-center gap-1.5 font-display text-[10px] uppercase tracking-[0.16em] text-slate-500">
                    <Flame className="h-3.5 w-3.5" /> {game.duration}s
                  </span>
                  {/* 모바일에서는 PLAY/BEST 를 왼쪽으로 모은다 — 카드 오른쪽 아래 모서리의
                      플로팅 버튼(AI·🐛)이 글자를 가리지 않게(2026-12-17 재검수 #37758). */}
                  <span className={`font-display text-xs font-semibold tabular-nums ${accent.text}`}>
                    {best > 0 ? best.toLocaleString("en-US") : "PLAY"}
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      )}

      <section>
        <div className="mb-3 flex items-end justify-between">
          <div>
            <p className="eyebrow">Recent Runs</p>
            <h2 className="mt-1.5 text-lg font-semibold text-white">최근 플레이</h2>
          </div>
          <span className="text-xs text-slate-500">{user ? `${scores.length}회 기록` : "로그인하면 내 기록이 쌓입니다"}</span>
        </div>

        {scores.length === 0 ? (
          <div className="panel flex flex-col items-center gap-2 px-6 py-10 text-center">
            <Trophy className="h-6 w-6 text-slate-600" />
            <p className="text-sm text-slate-400">
              {user ? "아직 기록이 없습니다. 첫 라운드를 시작해 보세요." : "지금 바로 플레이할 수 있어요. 로그인하면 점수가 저장되고 랭킹에 오릅니다."}
            </p>
          </div>
        ) : (
          <div className="panel divide-y divide-white/5">
            {scores.slice(0, 8).map((score) => {
              const game = GAME_MAP[score.game_type];
              return (
                <div key={score.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm text-slate-200">{game?.ko || score.game_type}</p>
                    <p className="text-[11px] text-slate-500">
                      정확도 {score.accuracy}%{score.game_type === "typing" ? "" : ` · 최대 콤보 x${score.combo_max || 0}`}
                      {score.mode === "room" ? " · 매치룸" : score.mode === "tournament" ? " · 대회" : " · 솔로"}
                    </p>
                  </div>
                  <p className="font-display text-sm font-semibold tabular-nums text-cyan-300">
                    {(score.score || 0).toLocaleString("en-US")}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
