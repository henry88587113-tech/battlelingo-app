import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Languages, Trophy } from "lucide-react";
import { base44 } from "@/api/base44Client";
import ProfileEditor from "@/components/profile/ProfileEditor";
import ProfileAvatar from "@/components/profile/ProfileAvatar";
import { CountryFlag } from "@/components/profile/CountryFlag";
import { useAuth } from "@/lib/AuthContext";
import { GAMES, GAME_MAP } from "@/lib/games";
import { displayNameOf, profileCountry } from "@/lib/profile";
import { ensureMyProfile, getMyProfile } from "@/lib/profile-fns";
import { SIM_CUT_TOP100, SIM_CUT_TOP32, SIM_STAGE_LABEL, buildSimLeague, simCountdownText, simNextMatchFor } from "@/lib/tournament";
import MyTeamCard from "@/components/tournaments/MyTeamCard";
import TournamentFlowCard from "@/components/tournaments/TournamentFlowCard";
import TournamentHeroCard from "@/components/tournaments/TournamentHeroCard";
import TodayCourseCard from "@/components/tournaments/TodayCourseCard";
import TonightGuideCard from "@/components/tournaments/TonightGuideCard";
import MyBadges from "@/components/tournaments/MyBadges";
import HonorBadges from "@/components/tournaments/HonorBadges";
import NotificationSettings from "@/components/notify/NotificationSettings";
import PushToggle from "@/components/layout/PushToggle";
import ShareButton, { MYPAGE_SHARE_TEXT } from "@/components/share/ShareButton";
import EscapeWrongNotebook from "@/components/escape/EscapeWrongNotebook";
import UnifiedHistoryTab from "@/components/profile/UnifiedHistoryTab";
import { localeOf, translateUi, useLang } from "@/lib/utils";

export const Route = createFileRoute("/_authed/mypage")({
  head: () => ({
    meta: [
      { title: "마이페이지 · BATTLE LINGO" },
      { name: "description", content: "프로필, 전적, 최근 경기, 게임별 최고 기록을 확인하세요." },
    ],
  }),
  component: MyPage,
});

function formatTime(value) {
  if (!value) return "—";
  return new Date(value).toLocaleString(localeOf(), { timeZone: "Asia/Seoul", dateStyle: "short", timeStyle: "short" });
}

function MyPage() {
  const { user } = useAuth();
  const [profile, setProfile] = useState(null);
  const [scores, setScores] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [simNext, setSimNext] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState("records");
  const seeded = useRef(false);
  const isBotEmail = (email) => String(email || "").toLowerCase().endsWith("@bot.battlelingo.local");

  const load = useCallback(async () => {
    if (!user?.email) return;
    const [mineProfile, scorePage, roomPage, simPage] = await Promise.all([
      // 프로필은 서버 함수로 읽는다. 화면 권한으로는 다른 사람이(서버가) 만들어 준 프로필이 보이지 않아
      // 새 프로필을 또 만들던 문제(중복·사진 미반영)를 없앤다.
      getMyProfile({ data: {} }).catch(() => null),
      base44.entities.GameScore.filter({ player_email: user.email }, { sort: "-created_date", limit: 80 }),
      base44.entities.MatchRoom.list({ sort: "-created_date", limit: 100 }),
      base44.entities.Tournament.filter({ pipeline: "sim" }, { sort: "-created_date", limit: 6 }).catch(() => ({ items: [] })),
    ]);
    let mine = mineProfile || null;
    if (!mine && !seeded.current && user.full_name) {
      seeded.current = true;
      // 서버가 한 번만 만든다(여러 기기에서 동시에 열어도 중복 프로필이 생기지 않는다).
      mine = await ensureMyProfile({ data: {} }).catch(() => null);
    }
    setProfile(mine);
    // 1,000명 시뮬레이션 대회에서 내 참가자의 다음 경기(경기 시각 카운트다운).
    const mySimName = displayNameOf(mine, user);
    setSimNext(
      (simPage.items || [])
        .map((row) => {
          const sim = buildSimLeague(row);
          const next = simNextMatchFor(sim, { email: user.email, name: mySimName });
          const owner = sim.entrants.find((entrant) => entrant.owner);
          if (!owner) return null;
          const ownerSecond = sim.secondStandings.find((entrant) => entrant.id === owner.id) || null;
          const inGroup = sim.groups.flatMap((group) => group.rows).find((entry) => entry.entrant.id === owner.id);
          return {
            id: row.id,
            name: row.name,
            stage: sim.stage,
            match: next ? next.match : null,
            entrant: next ? next.entrant : owner,
            owner,
            ownerSecond,
            groupLetter: inGroup ? sim.groups.find((group) => group.rows.includes(inGroup))?.letter : "",
            champion: sim.champion,
            done: sim.done,
          };
        })
        .filter(Boolean),
    );
    setScores((scorePage.items || []).filter((row) => !isBotEmail(row.player_email)));
    setRooms(
      (roomPage.items || []).filter(
        (room) =>
          [...(room.red_emails || []), ...(room.blue_emails || [])].includes(user.email) &&
          ![...(room.red_emails || []), ...(room.blue_emails || [])].some(isBotEmail),
      ),
    );
    setLoading(false);
  }, [user?.email]);

  useEffect(() => {
    load();
  }, [load]);

  const stats = useMemo(() => {
    const email = user?.email;
    const finished = rooms.filter((room) => room.status === "finished");
    const sideOf = (room) => ((room.red_emails || []).includes(email) ? "red" : "blue");
    const wins = finished.filter((room) => room.winner === sideOf(room)).length;
    const losses = finished.filter(
      (room) => (room.winner === "red" || room.winner === "blue") && room.winner !== sideOf(room),
    ).length;
    const total = scores.reduce((sum, score) => sum + (score.score || 0), 0);
    const best = scores.reduce((max, score) => Math.max(max, score.score || 0), 0);
    const perGame = {};
    scores.forEach((score) => {
      perGame[score.game_type] = Math.max(perGame[score.game_type] || 0, score.score || 0);
    });
    return {
      matches: finished.length,
      wins,
      losses,
      winRate: finished.length ? Math.round((wins / finished.length) * 100) : 0,
      total,
      best,
      perGame,
      sideOf,
    };
  }, [rooms, scores, user?.email]);

  const recent = useMemo(() => {
    return scores.slice(0, 10).map((score) => {
      const room = score.room_id ? rooms.find((item) => item.id === score.room_id) : null;
      const side = room ? stats.sideOf(room) : null;
      const opponent = room ? (side === "red" ? room.blue_label : room.red_label) : null;
      const result = room ? (room.winner === side ? "승" : room.winner ? "패" : "진행") : "솔로";
      return { ...score, opponent: opponent || (room ? "상대 미정" : "솔로 연습"), result };
    });
  }, [scores, rooms, stats]);

  // 기존 사이트 기록(내 경기 점수)을 통합 기록으로 한 번 가져오기 — 통합 탭에서 중복 없이 합쳐진다.
  const unifiedSeed = useMemo(
    () =>
      (scores || []).map((s) => ({
        id: `battlelingo:${s.id}`,
        site: "battlelingo",
        game: s.game_type || "game",
        at: s.created_date,
        minutes: (() => {
          const ms = Number(s.elapsed_ms) || 0;
          return ms > 0 && ms <= 10800000 ? Math.max(1, Math.round(ms / 60000)) : 1;
        })(),
        score: s.score || 0,
        accuracy: s.accuracy || 0,
      })),
    [scores],
  );

  const preferred = profile?.preferred_language === "en" ? "en" : "ko";
  const nickname = displayNameOf(profile, user);

  return (
    <div className="space-y-6 pb-16">
      {/* 🏆 「오늘의 대회」 카드 — 홈과 같은 컴포넌트(열린 코스가 없으면 스스로 숨는다). */}
      <TodayCourseCard />
      {/* 🎯 2026-12-25 맨 위 "내 경기 바로 입장" 히어로 — 지금 할 일 딱 하나(큰 버튼 하나) + 단계 불빛 막대.
          진행 중인 내 대회가 없으면 스스로 숨어서 기존 마이페이지를 그대로 보여 준다. */}
      <TournamentHeroCard />
      {/* 🧭 내 대회 흐름도 — 신청/승인 → 팀 합류 → 16강 → 8강 → 4강 → 결승/결과 (맨 위) */}
      <TournamentFlowCard />
      {/* 🎯 오늘 밤 대회 — 초등학생도 안 헷갈리는 1-2-3-4 참가 가이드 카드 */}
      <TonightGuideCard />
      <HonorBadges />
      <MyTeamCard />
      <MyBadges />
      <header className="flex flex-wrap items-center gap-4">
        <ProfileAvatar
          name={nickname}
          photo={profile?.profile_image_url}
          color={profile?.avatar_color}
          className="h-16 w-16 rounded-2xl"
          textClassName="text-2xl"
        />
        <div className="min-w-0">
          <p className="eyebrow">My Page</p>
          <h1 className="mt-1 flex items-center gap-2 text-2xl font-bold text-white">
            <span data-no-i18n className="truncate">{nickname}</span>
            <CountryFlag code={profileCountry(profile)} className="h-4 w-6" />
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            {profile?.team || "소속팀 미설정"} · {preferred === "en" ? "영어 배틀" : "한국어 배틀"} 선호
          </p>
        </div>
        {/* 🔗 공유하기 — 내 기록을 보고 온 친구에게 링크를 건네는 자리 */}
        <div className="ml-auto flex shrink-0 items-center gap-2">
          <ShareButton
            label="공유하기"
            title={`${nickname} · BATTLE LINGO`}
            text={MYPAGE_SHARE_TEXT}
            tone="solid"
            size="md"
          />
        </div>
      </header>

      {/* 마이페이지 탭 — 기존 내 기록 / 4개 사이트 공용 📊 통합 학습 관리 */}
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="마이페이지 탭">
        {[
          { key: "records", label: "📋 내 기록" },
          { key: "unified", label: "📊 통합 학습 관리" },
        ].map((item) => {
          const on = tab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => setTab(item.key)}
              className={`rounded-full border px-4 py-2 text-[12.5px] font-bold transition ${
                on
                  ? "border-cyan-300/60 bg-cyan-400/15 text-cyan-100"
                  : "border-white/10 bg-white/[0.03] text-slate-400 hover:border-white/25 hover:text-slate-200"
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {tab === "unified" ? (
        <UnifiedHistoryTab email={user?.email} seed={unifiedSeed} seedKey={`${unifiedSeed.length}:${scores[0]?.id || ""}`} />
      ) : (
        <>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: "경기", value: stats.matches },
          { label: "승 / 패", value: `${stats.wins} / ${stats.losses}` },
          { label: "승률", value: `${stats.winRate}%` },
          { label: "누적 점수", value: stats.total.toLocaleString("en-US") },
        ].map((item) => (
          <div key={item.label} className="panel p-4">
            <p className="text-[10px] uppercase tracking-[0.16em] text-slate-500">{item.label}</p>
            <p className="mt-1 font-display text-xl font-bold tabular-nums text-white">{item.value}</p>
          </div>
        ))}
      </div>

      {/* 📝 방탈출 오답노트 — 방탈출(연습·대결)에서 틀린 문제를 다시 보고 공부한다 (ts-fsrs 복습) */}
      <EscapeWrongNotebook />

      <Link
        to={preferred === "en" ? "/english-battle" : "/korean-battle"}
        className={`panel panel-hover flex items-center justify-between gap-3 p-4 ${
          preferred === "en" ? "border-violet-400/30" : "border-cyan-400/30"
        }`}
      >
        <div className="flex items-center gap-3">
          <span
            className={`grid h-10 w-10 place-items-center rounded-xl ${
              preferred === "en" ? "bg-violet-500/15 text-violet-200" : "bg-cyan-400/15 text-cyan-200"
            }`}
          >
            <Languages className="h-5 w-5" />
          </span>
          <div>
            <p className="text-sm font-semibold text-white">
              {preferred === "en" ? "영어 배틀 입장" : "한국어 배틀 입장"}
            </p>
            <p className="text-[11px] text-slate-500">선호 언어로 바로 이동합니다. 마이페이지에서 변경할 수 있어요.</p>
          </div>
        </div>
        <ArrowRight className="h-4 w-4 shrink-0 text-slate-500" />
      </Link>

      {simNext.map((item) => (
        <SimNextMatchCard key={item.id} item={item} />
      ))}

      {/* 공지·대회 시작 알림 설정(공지 종 드롭다운과 같은 설정을 공유한다). */}
      <NotificationSettings variant="card" />
      {/* 2026-12-22: 웹 푸시 스위치를 마이페이지에도 바로 보이게 — push.js 와 연결된 실제 토글 */}
      <section className="panel overflow-hidden rounded-2xl" data-testid="mypage-push-toggle">
        <PushToggle />
      </section>

      {loading ? (
        <div className="panel px-5 py-12 text-center text-sm text-slate-500">내 기록을 불러오는 중…</div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
          <div className="space-y-4">
            <section>
              <h2 className="mb-2.5 text-sm font-semibold text-slate-200">최근 경기 10건</h2>
              {recent.length === 0 ? (
                <div className="panel flex flex-col items-center gap-2 px-5 py-10 text-center">
                  <Trophy className="h-6 w-6 text-slate-600" />
                  <p className="text-sm text-slate-400">아직 경기 기록이 없습니다.</p>
                  <Link to="/korean-battle" className="text-[11px] text-cyan-300">
                    첫 라운드 시작하기
                  </Link>
                </div>
              ) : (
                <div className="panel divide-y divide-white/5">
                  {recent.map((row) => {
                    const game = GAME_MAP[row.game_type];
                    return (
                      <div key={row.id} className="flex items-center gap-3 px-4 py-3">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm text-slate-200">{game?.ko || row.game_type}</p>
                          <p className="truncate text-[11px] text-slate-500">
                            {row.opponent} · {formatTime(row.created_date)}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 rounded-md border px-2 py-0.5 text-[10px] ${
                            row.result === "승"
                              ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-200"
                              : row.result === "패"
                                ? "border-rose-400/30 bg-rose-500/10 text-rose-200"
                                : "border-white/10 bg-white/[0.04] text-slate-400"
                          }`}
                        >
                          {row.result}
                        </span>
                        <span className="shrink-0 font-display text-sm tabular-nums text-cyan-300">
                          {(row.score || 0).toLocaleString("en-US")}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <section>
              <h2 className="mb-2.5 text-sm font-semibold text-slate-200">게임별 최고 기록</h2>
              <div className="panel grid gap-2 p-3 sm:grid-cols-2">
                {GAMES.map((game) => (
                  <div
                    key={game.id}
                    className="flex items-center justify-between rounded-lg border border-white/5 bg-black/20 px-3 py-2"
                  >
                    <span className="truncate text-[11.5px] text-slate-300">{game.ko}</span>
                    <span className="font-display text-[11px] tabular-nums text-slate-400">
                      {(stats.perGame[game.id] || 0).toLocaleString("en-US")}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          </div>

          <ProfileEditor
            key={profile?.id || "new"}
            email={user?.email}
            userId={user?.id}
            profile={profile}
            onSaved={load}
          />
        </div>
      )}
        </>
      )}
    </div>
  );
}
// 1,000명 시뮬레이션 대회 — 내 순위(1차 → 2차 → 32강)와 다음 경기 카운트다운.
function SimNextMatchCard({ item }) {
  const [lang] = useLang();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const match = item.match;
  const target = match?.scheduledAt;
  const label = target ? simCountdownText(target, now) : "";
  const over = target ? Date.parse(target) - now <= 0 : false;
  const firstRank = item.owner?.rank || 0;
  const secondRank = item.ownerSecond?.secondRank || 0;
  const advanced = secondRank && secondRank <= SIM_CUT_TOP32;
  return (
    <Link
      to="/tournaments"
      search={{ sim: item.id }}
      className="panel panel-hover flex flex-wrap items-center justify-between gap-3 border-violet-400/30 p-4"
    >
      <div className="flex min-w-0 items-center gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-violet-400/30 bg-violet-500/15 text-violet-200">
          <Trophy className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <p className="font-display text-[9px] uppercase tracking-[0.18em] text-violet-300">
            {match ? "🧪 내 다음 경기 · 1,000명 시뮬레이션" : "🧪 내 순위 · 1,000명 시뮬레이션"}
          </p>
          <p className="mt-0.5 truncate text-sm font-semibold text-white">
            {match
              ? `${match.label} · ${match.a ? match.a.nickname : "TBD"} vs ${match.b ? match.b.nickname : "TBD"}`
              : item.done
                ? `🏆 종료 · 우승 ${item.champion || "-"}`
                : `${item.owner.nickname} · 1차 예선 ${firstRank}위${firstRank <= SIM_CUT_TOP100 ? " (TOP100 진출)" : ""}`}
          </p>
          <p className="mt-0.5 flex flex-wrap items-center gap-2 text-[10.5px] text-slate-400">
            <span>{SIM_STAGE_LABEL[item.stage] || item.stage}</span>
            <span>·</span>
            <span>내 참가자 {item.owner.nickname}</span>
            {firstRank > 0 && (
              <>
                <span>·</span>
                <span className="font-display text-cyan-200">{translateUi(`1차 ${firstRank}위`, lang)}</span>
              </>
            )}
            {secondRank > 0 && (
              <>
                <span>·</span>
                <span className="font-display text-cyan-200">
                  {translateUi(`2차 ${secondRank}위`, lang)}
                  {advanced ? translateUi(" · 32강 🎉", lang) : ""}
                </span>
              </>
            )}
            {item.groupLetter && (
              <>
                <span>·</span>
                <span className="font-display text-amber-200">{item.groupLetter}조</span>
              </>
            )}
            {target && (
              <>
                <span>·</span>
                <span>{new Date(target).toLocaleTimeString(localeOf(), { timeZone: "Asia/Seoul", hour: "2-digit", minute: "2-digit", hour12: false })} KST</span>
                <span className={over ? "font-display tabular-nums text-rose-300" : "font-display tabular-nums text-cyan-200"}>{label || "시작 대기"}</span>
              </>
            )}
          </p>
        </div>
      </div>
      <ArrowRight className="h-4 w-4 shrink-0 text-slate-500" />
    </Link>
  );
}