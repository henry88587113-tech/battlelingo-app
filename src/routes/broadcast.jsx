import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Home, Loader2, Lock, MonitorPlay, Radio, RotateCw } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { AuthGateError, requireSignedIn } from "@/components/auth/AuthGate";
import BroadcastBoundary from "@/components/broadcast/BroadcastBoundary";
import BroadcastStage from "@/components/broadcast/BroadcastStage";
import ProfileAvatar from "@/components/profile/ProfileAvatar";
import { CountryFlag } from "@/components/profile/CountryFlag";
import { useRoom, useRooms, useTournaments } from "@/hooks/useArenaData";
import { useRtdbLobby } from "@/hooks/useRtdbLobby";
import useProfileDirectory from "@/hooks/useProfileDirectory";
import { isAudioReady, playTestSound, unlockAudio } from "@/lib/fanfare";
import { rtdbSubscribe } from "@/lib/firebase";
import { BROADCAST_ROOT } from "@/lib/rtdbBroadcast";
import { OPEN_FRESH_MS, normalizeRoomStatus, openRoomsOf } from "@/lib/openRooms";
import { getBroadcastConfig, getEnglishQuestions, getQuestions } from "@/lib/server-fns";
import { SIM_STAGE_LABEL, buildSimLeague, simLeagueOf, simMatchOf } from "@/lib/tournament";
import { questionsPerGameOf, roomDifficultyLabel } from "@/lib/relay";
import { simPlaybackAt, simPlaybackLength } from "@/lib/broadcast";

const BOARD_W = 1920;
const BOARD_H = 1080;
const SOUND_KEY = "bl-broadcast-sound";
const FINISHED_FRESH_MS = 15 * 60 * 1000;

const STATUS_UI = {
  live: {
    text: "LIVE",
    tone: "border-rose-400/50 bg-rose-500/15 text-rose-100",
    dot: "bg-rose-500",
    pulse: true,
  },
  countdown: {
    text: "카운트다운",
    tone: "border-amber-400/50 bg-amber-400/15 text-amber-100",
    dot: "bg-amber-400",
  },
  waiting: {
    text: "대기 중",
    tone: "border-emerald-400/40 bg-emerald-400/10 text-emerald-100",
    dot: "bg-emerald-400",
  },
  finished: {
    text: "방금 종료",
    tone: "border-white/15 bg-white/[0.06] text-slate-300",
    dot: "bg-slate-400",
  },
};

export const Route = createFileRoute("/broadcast")({
  ssr: false,
  validateSearch: (search) => ({
    code: typeof search?.code === "string" ? search.code.trim().toUpperCase() : "",
    sim: typeof search?.sim === "string" ? search.sim.trim() : "",
    match: typeof search?.match === "string" ? search.match.trim() : "",
    tournament: typeof search?.tournament === "string" ? search.tournament.trim() : "",
  }),
  beforeLoad: requireSignedIn,
  errorComponent: AuthGateError,
  head: () => ({
    meta: [
      { title: "라이브 방송 · BATTLE LINGO" },
      {
        name: "description",
        content: "RED vs BLUE 스코어보드, 선수 폰 카드, 스폰서·관중 참여가 담긴 16:9 이스포츠 중계 화면.",
      },
    ],
  }),
  loader: async ({ context }) => {
    // A non-admin visitor never triggers the question/config reads.
    if (context.user?.role !== "admin") return { questions: [], enQuestions: [], config: null, locked: true };
    const [questions, enQuestions, config] = await Promise.all([
      getQuestions(),
      getEnglishQuestions(),
      getBroadcastConfig(),
    ]);
    return { questions, enQuestions, config };
  },
  component: BroadcastPage,
});

function BroadcastPage() {
  const { user } = Route.useRouteContext();
  const search = Route.useSearch();
  const { questions, config } = Route.useLoaderData();
  if (user?.role !== "admin") return <BroadcastLocked />;
  // 대진표에서 넘긴 1,000명 시뮬레이션 경기는 목록 없이 바로 재생한다.
  if (search?.sim) {
    return <SimBroadcastScreen leagueId={search.sim} matchKey={search.match} questions={questions || []} config={config} />;
  }
  return <AdminBroadcastPage />;
}

// The broadcast board owns RTDB listeners, so only the admin page below mounts it.
function AdminBroadcastPage() {
  const { questions, enQuestions, config: initialConfig } = Route.useLoaderData();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const initialCode = String(search?.code || "").toUpperCase();
  const tournamentId = String(search?.tournament || "").trim();
  // 목록을 먼저 보여 주고, 방을 골라야 중계 화면으로 들어간다.
  // 매치룸의 방송 버튼처럼 ?code=로 들어오면 그 방으로 바로 입장한다.
  const [view, setView] = useState(initialCode ? "board" : "list");
  const [selected, setSelected] = useState(initialCode);
  const [config, setConfig] = useState(initialConfig);
  const { rooms, loading: roomsLoading, reload: reloadRooms } = useRooms();
  const { entries: lobbyEntries, synced: lobbySynced, failed: lobbyFailed } = useRtdbLobby();
  const { tournaments } = useTournaments();
  const directory = useProfileDirectory();
  const [scale, setScale] = useState(1);
  const [lobbyWaitOver, setLobbyWaitOver] = useState(false);
  const [nowTick, setNowTick] = useState(Date.now());
  const [soundOn, setSoundOn] = useState(true);
  const [audioReady, setAudioReady] = useState(false);
  const wrapRef = useRef(null);

  // ── 대회 중계 모드 (?tournament=<id>) ────────────────────────────────
  // 16강 8경기가 동시에 돌 때 운영진이 모든 경기를 볼 수 있어야 한다.
  // 대진표의 경기 목록을 띄우고, 클릭 전환 + 10초 자동 순환을 제공한다.
  const [tournament, setTournament] = useState(null);
  const [matches, setMatches] = useState([]);
  const [roundFilter, setRoundFilter] = useState("");
  const [autoRotate, setAutoRotate] = useState(true);

  useEffect(() => {
    if (!tournamentId) {
      setTournament(null);
      setMatches([]);
      return undefined;
    }
    let alive = true;
    const loadMatches = async () => {
      const [record, page] = await Promise.all([
        base44.entities.Tournament.get(tournamentId).catch(() => null),
        base44.entities.BracketMatch.filter({ tournament_id: tournamentId }, { sort: "round", limit: 200 }).catch(() => ({ items: [] })),
      ]);
      if (!alive) return;
      setTournament(record);
      setMatches(
        (page.items || []).slice().sort((a, b) => (a.round || 0) - (b.round || 0) || String(a.match_key).localeCompare(String(b.match_key))),
      );
    };
    loadMatches();
    const unsubscribe = base44.entities.BracketMatch.subscribe(() => loadMatches());
    return () => {
      alive = false;
      unsubscribe();
    };
  }, [tournamentId]);

  const tournamentRounds = useMemo(() => {
    const keys = [];
    matches.forEach((row) => {
      const label = row.round_label || row.stage_key || "";
      if (label && !keys.includes(label)) keys.push(label);
    });
    return keys;
  }, [matches]);

  // 중계 효과음 설정(기본 켜짐)과 브라우저 자동재생 정책 해제.
  useEffect(() => {
    setSoundOn(window.localStorage.getItem(SOUND_KEY) !== "0");
    unlockAudio();
    const sync = () => setAudioReady(isAudioReady());
    sync();
    const tick = setInterval(sync, 1500);
    window.addEventListener("pointerdown", sync);
    window.addEventListener("keydown", sync);
    return () => {
      clearInterval(tick);
      window.removeEventListener("pointerdown", sync);
      window.removeEventListener("keydown", sync);
    };
  }, []);

  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    window.localStorage.setItem(SOUND_KEY, next ? "1" : "0");
    if (next) {
      unlockAudio();
      playTestSound();
      setAudioReady(isAudioReady());
    }
  };

  useEffect(() => {
    const unsubscribe = base44.entities.BroadcastConfig.subscribe(async () => {
      const fresh = await getBroadcastConfig();
      setConfig(fresh);
    });
    return unsubscribe;
  }, []);

  // RTDB 로비 응답이 늦거나 끊겨도 화면이 멈춰 있지 않게.
  useEffect(() => {
    const timer = setTimeout(() => setLobbyWaitOver(true), 4000);
    return () => clearTimeout(timer);
  }, []);
  const lobbyReady = lobbySynced || lobbyFailed || lobbyWaitOver;
  useEffect(() => {
    if (lobbyReady) reloadRooms();
  }, [lobbyReady]);

  // The broadcast owns the whole viewport: no page scrollbar while it is mounted.
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  // Fit the 1920x1080 board into the available area by transform only.
  useLayoutEffect(() => {
    const node = wrapRef.current;
    if (!node) return undefined;
    const fit = () => {
      const { width, height } = node.getBoundingClientRect();
      if (width > 0 && height > 0) setScale(Math.min(width / BOARD_W, height / BOARD_H));
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(node);
    window.addEventListener("resize", fit);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", fit);
    };
  }, [view, selected]);

  const openRooms = useMemo(
    () => openRoomsOf(rooms, lobbyEntries, lobbySynced, nowTick),
    [rooms, lobbyEntries, lobbySynced, nowTick],
  );
  useEffect(() => {
    const timer = setInterval(() => setNowTick(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  // RTDB 로비 노드(코드 → 엔트리): 종료 여부와 생존 여부를 DB와 함께 판정한다.
  const lobbyByCode = useMemo(() => {
    const map = new Map();
    (lobbyEntries || []).forEach((entry) => {
      const code = String(entry?.code || "").trim().toUpperCase();
      if (code) map.set(code, entry);
    });
    return map;
  }, [lobbyEntries]);

  // 대회 경기 → 방 상태·점수 (DB 방 + RTDB 라이브 + 대진표 기록을 합쳐서 본다).
  const roomOfMatch = (match) => {
    const code = String(match?.room_code || "").trim().toUpperCase();
    if (!code) return null;
    return rooms.find((item) => String(item.code || "").trim().toUpperCase() === code) || null;
  };
  const statusOfMatch = (match) => {
    const code = String(match?.room_code || "").trim().toUpperCase();
    const room = roomOfMatch(match);
    const lobby = code ? lobbyByCode.get(code) : null;
    const liveStatus = normalizeRoomStatus(room?.status) || normalizeRoomStatus(lobby?.status);
    if (["live", "countdown", "waiting", "finished"].includes(liveStatus)) return liveStatus;
    return match?.status === "finished" ? "finished" : match?.status === "void" ? "void" : "waiting";
  };
  const scoreOfMatch = (match) => {
    const code = String(match?.room_code || "").trim().toUpperCase();
    const room = roomOfMatch(match);
    const liveRow = code ? liveByCode[code] || null : null;
    return {
      red: Math.max(Number(match?.team_score_a) || 0, Number(room?.red_score) || 0, Number(liveRow?.redScore) || 0),
      blue: Math.max(Number(match?.team_score_b) || 0, Number(room?.blue_score) || 0, Number(liveRow?.blueScore) || 0),
    };
  };
  const visibleMatches = useMemo(
    () => (roundFilter ? matches.filter((row) => (row.round_label || row.stage_key) === roundFilter) : matches),
    [matches, roundFilter],
  );

  // 종료된 방도 최근 15분 이내면 목록에 남겨 결과 보드와 승리 세리머니를 확인할 수 있게 한다.
  // DB status(finished/completed)와 RTDB lobby status 둘 다 종료로 인정한다.
  const finishedRooms = useMemo(
    () =>
      rooms
        .map((item) => ({ ...item, code: String(item.code || "").trim().toUpperCase() }))
        .filter((item) => item.code)
        .map((item) => {
          const lobby = lobbyByCode.get(item.code);
          const finished =
            normalizeRoomStatus(item.status) === "finished" ||
            normalizeRoomStatus(lobby?.status) === "finished";
          if (!finished) return null;
          const dbAt = Date.parse(item.updated_date || item.created_date || "");
          const at = Math.max(Number.isFinite(dbAt) ? dbAt : 0, Number(lobby?.updatedAt) || 0);
          if (!at || nowTick - at > FINISHED_FRESH_MS) return null;
          return { ...item, liveStatus: "finished", finishedAt: at };
        })
        .filter(Boolean)
        .sort((a, b) => b.finishedAt - a.finishedAt),
    [rooms, lobbyByCode, nowTick],
  );

  const stripRooms = useMemo(() => {
    const codes = new Set(openRooms.map((item) => item.code));
    return [...openRooms, ...finishedRooms.filter((item) => !codes.has(item.code))];
  }, [openRooms, finishedRooms]);

  // 선택한 방이 종료되어 목록에서 빠져도, 방장이 남아 lobby 노드가 살아 있으면
  // 종료 보드와 승리 세리머니를 계속 보여준다.
  const selectedAlive = useMemo(() => {
    if (!selected) return false;
    if (stripRooms.some((item) => item.code === selected)) return true;
    const lobby = lobbyByCode.get(selected);
    const seen = Number(lobby?.updatedAt) || 0;
    if (lobby && seen > 0 && nowTick - seen <= OPEN_FRESH_MS) return true;
    const db = rooms.find((item) => String(item.code || "").trim().toUpperCase() === selected);
    if (db) {
      const dbStatus = normalizeRoomStatus(db.status);
      // 대회 방은 RTDB 로비 노드가 없어도 DB 에 방이 있으면 유효하다.
      if (!["finished", "closed", "deleted"].includes(dbStatus)) return true;
      const at = Date.parse(db.updated_date || db.created_date || "");
      if (Number.isFinite(at) && nowTick - at <= FINISHED_FRESH_MS) return true;
    }
    return false;
  }, [selected, stripRooms, lobbyByCode, rooms, nowTick]);

  const showList = () => {
    setSelected("");
    setView("list");
    navigate({ to: "/broadcast", search: tournamentId ? { tournament: tournamentId } : {}, replace: true });
  };

  // 고른 방의 풀스크린 중계화면으로 입장한다.
  const enterRoom = (code) => {
    const next = String(code || "").trim().toUpperCase();
    if (!next) return;
    setSelected(next);
    setView("board");
    navigate({ to: "/broadcast", search: tournamentId ? { code: next, tournament: tournamentId } : { code: next }, replace: true });
  };

  // 진행 중인 경기 자동 순환 — 10초마다 다음 경기로 넘어간다.
  // 라이브 경기가 있으면 그 안에서 돌고, 없으면 방이 열린 경기 전체를 돈다.
  useEffect(() => {
    if (!tournamentId || !autoRotate || view !== "board") return undefined;
    const pool = matches.filter((row) => row.room_code && row.team_a && row.team_b && row.status !== "void");
    if (pool.length < 2) return undefined;
    const timer = setInterval(() => {
      const liveOnes = pool.filter((row) => statusOfMatch(row) === "live");
      const list = liveOnes.length ? liveOnes : pool;
      const index = list.findIndex((row) => String(row.room_code).toUpperCase() === selected);
      const next = list[(index + 1) % list.length];
      const code = String(next?.room_code || "").toUpperCase();
      if (code && code !== selected) enterRoom(code);
    }, 10000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tournamentId, autoRotate, view, matches, selected, rooms]);

  // 실제로 삭제된 방(lobby·DB 모두 사라짐)이면 목록으로 돌려보낸다.
  // 방 목록이 아직 로드되기 전에는 판단하지 않는다(입장 직후 목록으로 튕기지 않게).
  useEffect(() => {
    if (view !== "board") return;
    if (!selected) {
      setView("list");
      return;
    }
    if (roomsLoading || !lobbyReady) return;
    // 대회 중계 모드에서는 목록으로 자동 복귀하지 않는다(운영진이 고른 경기를 유지).
    if (tournamentId) return;
    if (!selectedAlive) showList();
  }, [view, selected, selectedAlive, roomsLoading, lobbyReady]);

  const activeCode = view === "board" ? selected : "";
  const activeAlive = Boolean(selected) && selectedAlive;
  const { room, scores, reload: reloadRoom } = useRoom(activeCode);

  const roomReady = Boolean(room) && String(room.code || "").toUpperCase() === String(activeCode).toUpperCase();

  // 방을 새로 고르거나 갱신되는 찰나에 보드가 사라져 빈 화면이 되지 않도록,
  // 같은 방의 마지막 정상 스냅샷을 그대로 유지한다.
  const lastGoodRef = useRef({ code: "", room: null });
  if (roomReady) lastGoodRef.current = { code: activeCode, room };
  const stageRoom = roomReady
    ? room
    : lastGoodRef.current.code === activeCode
      ? lastGoodRef.current.room
      : null;
  const stageQuestions = (stageRoom?.language || "ko") === "en" ? enQuestions : questions;
  const boardState = activeAlive && stageRoom ? "board" : "waiting";

  // Live broadcast feed written by the room (arenaV5/broadcast/{code}).
  // 목록 카드의 실시간 점수까지 한 번에 받으려고 루트를 구독한다.
  const [liveByCode, setLiveByCode] = useState({});
  useEffect(
    () =>
      rtdbSubscribe(
        BROADCAST_ROOT,
        (value) => setLiveByCode(value && typeof value === "object" ? value : {}),
        () => setLiveByCode({}),
      ),
    [],
  );
  const live = activeCode ? liveByCode[activeCode] || null : null;

  const refresh = () => {
    reloadRooms();
    if (activeCode) reloadRoom();
    setNowTick(Date.now());
  };

  if (view === "list") {
    const listLoading = roomsLoading || !lobbyReady;
    return (
      <div className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-[#060b1e] text-slate-100">
        <div className="flex h-14 shrink-0 items-center gap-3 border-b border-white/10 px-4">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-cyan-400/35 bg-cyan-400/10">
            <Radio className="h-4 w-4 text-cyan-300" />
          </span>
          <div className="min-w-0">
            <h1 className="font-display text-[15px] font-bold leading-tight tracking-[0.08em] text-white">중계 화면</h1>
            <p className="text-[11px] leading-tight text-slate-400">중계할 방을 골라 입장하세요</p>
          </div>

          <div className="ml-auto flex items-center gap-2">
            {!listLoading && (
              <span className="hidden rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1.5 font-display text-[12px] text-slate-300 sm:inline-block">
                중계 가능 <span className="font-bold text-cyan-200">{stripRooms.length}</span>개
              </span>
            )}
            <button
              type="button"
              onClick={refresh}
              aria-label="새로고침"
              className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-white/10 bg-white/[0.04] text-slate-300 transition hover:border-cyan-400/40 hover:text-white"
            >
              <RotateCw className="h-4 w-4" />
            </button>
            <Link
              to="/"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1.5 text-[13px] text-slate-300 transition hover:border-cyan-400/40 hover:text-white"
            >
              <Home className="h-4 w-4" /> 로비
            </Link>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {tournamentId ? (
            <div className="mx-auto w-full max-w-[1600px] px-4 py-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-display text-[10px] uppercase tracking-[0.2em] text-cyan-300">Tournament Broadcast</p>
                  <h2 className="mt-1 truncate text-[20px] font-bold text-white">{tournament?.name || "대회 중계"}</h2>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    경기를 누르면 그 방 중계로 전환됩니다 · 진행 중인 경기는 10초마다 자동으로 순환합니다
                  </p>
                </div>
                <label className="inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-[12px] text-slate-200">
                  <input type="checkbox" checked={autoRotate} onChange={(event) => setAutoRotate(event.target.checked)} className="h-3.5 w-3.5 accent-cyan-400" />
                  자동 순환 (10초)
                </label>
              </div>

              <div className="mt-3 flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setRoundFilter("")}
                  className={`rounded-lg border px-3 py-1 font-display text-[11px] font-semibold transition ${roundFilter === "" ? "border-cyan-400/70 bg-cyan-400/15 text-cyan-100" : "border-white/10 bg-white/[0.03] text-slate-400 hover:border-white/25"}`}
                >
                  전체 {matches.length}
                </button>
                {tournamentRounds.map((round) => (
                  <button
                    key={round}
                    type="button"
                    onClick={() => setRoundFilter(round)}
                    className={`rounded-lg border px-3 py-1 font-display text-[11px] font-semibold transition ${roundFilter === round ? "border-cyan-400/70 bg-cyan-400/15 text-cyan-100" : "border-white/10 bg-white/[0.03] text-slate-400 hover:border-white/25"}`}
                  >
                    {round} {matches.filter((row) => (row.round_label || row.stage_key) === round).length}
                  </button>
                ))}
              </div>

              {matches.length === 0 ? (
                <p className="mt-10 rounded-2xl border border-white/10 bg-white/[0.03] px-6 py-10 text-center text-[13px] text-slate-400">
                  아직 생성된 대진이 없습니다. 예선이 확정되면 본선 경기가 여기에 나타납니다.
                </p>
              ) : (
                <div className="mt-4 grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
                  {visibleMatches.map((match) => (
                    <TournamentMatchCard
                      key={match.id || match.match_key}
                      match={match}
                      liveStatus={statusOfMatch(match)}
                      score={scoreOfMatch(match)}
                      active={false}
                      onEnter={enterRoom}
                    />
                  ))}
                </div>
              )}
            </div>
          ) : listLoading ? (
            <BroadcastListLoading />
          ) : stripRooms.length === 0 ? (
            <BroadcastListEmpty onRefresh={refresh} />
          ) : (
            <div className="mx-auto w-full max-w-[1600px] px-4 py-5">
              <div className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-3">
                {stripRooms.map((item) => (
                  <BroadcastRoomCard
                    key={item.id || item.code}
                    room={item}
                    live={liveByCode[item.code] || null}
                    directory={directory}
                    onEnter={enterRoom}
                  />
                ))}
              </div>
              <p className="mt-6 pb-4 text-center text-[12px] text-slate-500">
                대기·카운트다운 중인 방과 경기 중인 방이 실시간으로 여기에 나타납니다.
              </p>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-[#060b1e] text-slate-100">
      <div className="flex h-12 shrink-0 items-center gap-3 border-b border-white/10 px-4">
        <button
          type="button"
          onClick={showList}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-cyan-400/40 bg-cyan-400/10 px-3 py-1.5 text-[13px] font-semibold text-cyan-100 transition hover:border-cyan-300/70 hover:bg-cyan-400/20 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" /> 중계 목록으로
        </button>

        <div className="no-scrollbar ml-auto flex items-center gap-2 overflow-x-auto">
          {stripRooms.map((item) => {
            const active = activeCode === item.code;
            const statusText =
              item.liveStatus === "live"
                ? "LIVE"
                : item.liveStatus === "countdown"
                  ? "카운트다운"
                  : item.liveStatus === "finished"
                    ? "종료"
                    : "대기";
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => enterRoom(item.code)}
                className={`shrink-0 rounded-lg border px-3 py-1 text-left transition ${
                  active
                    ? "border-cyan-400/70 bg-cyan-400/10 text-cyan-100 shadow-[0_0_18px_-4px_rgba(34,211,238,0.85)]"
                    : "border-white/10 bg-white/[0.03] text-slate-400 hover:border-white/25"
                }`}
              >
                <span className="block font-display text-[13px] font-bold tracking-[0.1em]">{item.code}</span>
                <span className="block text-[11px] opacity-70">
                  {item.mode} · {statusText}
                </span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={toggleSound}
          className="shrink-0 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1.5 font-display text-[12px] text-slate-300 transition hover:border-amber-400/40 hover:text-white"
        >
          {!soundOn ? "🔇 음소거" : audioReady ? "🔊 중계 효과음 켜짐" : "🔊 효과음 · 클릭해서 활성화"}
        </button>

        <button
          type="button"
          onClick={refresh}
          aria-label="새로고침"
          className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-white/10 bg-white/[0.04] text-slate-300 transition hover:border-cyan-400/40 hover:text-white"
        >
          <RotateCw className="h-4 w-4" />
        </button>
      </div>

      <div className="flex min-h-0 flex-1 overflow-hidden">
        {tournamentId && (
          <aside className="hidden w-[320px] shrink-0 flex-col border-r border-white/10 bg-[#070d20] xl:flex">
            <div className="shrink-0 border-b border-white/10 px-3 py-2">
              <p className="truncate font-display text-[10px] uppercase tracking-[0.18em] text-cyan-300">
                {tournament?.name || "대회 중계"}
              </p>
              <div className="mt-1.5 flex items-center justify-between gap-2">
                <span className="font-display text-[11px] text-slate-400">{visibleMatches.length}경기</span>
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-slate-300">
                  <input type="checkbox" checked={autoRotate} onChange={(event) => setAutoRotate(event.target.checked)} className="h-3 w-3 accent-cyan-400" />
                  자동 순환
                </label>
              </div>
              <div className="mt-1.5 flex flex-wrap gap-1">
                <button
                  type="button"
                  onClick={() => setRoundFilter("")}
                  className={`rounded border px-1.5 py-0.5 font-display text-[10px] ${roundFilter === "" ? "border-cyan-400/70 bg-cyan-400/15 text-cyan-100" : "border-white/10 text-slate-400"}`}
                >
                  전체
                </button>
                {tournamentRounds.map((round) => (
                  <button
                    key={round}
                    type="button"
                    onClick={() => setRoundFilter(round)}
                    className={`rounded border px-1.5 py-0.5 font-display text-[10px] ${roundFilter === round ? "border-cyan-400/70 bg-cyan-400/15 text-cyan-100" : "border-white/10 text-slate-400"}`}
                  >
                    {round}
                  </button>
                ))}
              </div>
            </div>
            <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto p-2">
              {visibleMatches.map((match) => (
                <TournamentMatchCard
                  key={match.id || match.match_key}
                  match={match}
                  liveStatus={statusOfMatch(match)}
                  score={scoreOfMatch(match)}
                  active={activeCode === String(match.room_code || "").toUpperCase()}
                  compact
                  onEnter={enterRoom}
                />
              ))}
            </div>
          </aside>
        )}
        <div ref={wrapRef} className="relative min-h-0 flex-1 overflow-hidden">
        {boardState === "board" ? (
          <div
            className="absolute left-1/2 top-1/2"
            style={{
              width: BOARD_W,
              height: BOARD_H,
              transform: `translate(-50%, -50%) scale(${scale})`,
              transformOrigin: "center center",
            }}
          >
            <BroadcastBoundary resetKey={`${activeCode}:${live?.status || stageRoom?.status || ""}`}>
              <BroadcastStage
                room={stageRoom}
                scores={scores}
                config={config}
                questions={stageQuestions}
                tournaments={tournaments}
                live={live}
                soundOn={soundOn}
              />
            </BroadcastBoundary>
          </div>
        ) : (
          <BroadcastWaiting />
        )}
        </div>
      </div>
    </div>
  );
}

// 대회 경기 한 줄 — 팀명 + 팀원 3명 + 상태 + 점수. 누르면 그 방 중계로 전환.
function TournamentMatchCard({ match, liveStatus, score, active, compact = false, onEnter }) {
  const ui = {
    live: { text: "진행 중", tone: "border-rose-400/50 bg-rose-500/15 text-rose-100" },
    countdown: { text: "카운트다운", tone: "border-amber-400/40 bg-amber-400/10 text-amber-100" },
    waiting: { text: "대기", tone: "border-emerald-400/40 bg-emerald-400/10 text-emerald-100" },
    finished: { text: match.winner ? `종료 · ${match.winner} 승` : "종료", tone: "border-white/15 bg-white/[0.06] text-slate-300" },
    void: { text: "무효", tone: "border-slate-500/30 bg-slate-500/10 text-slate-400" },
  }[liveStatus] || { text: "대기", tone: "border-white/15 bg-white/[0.06] text-slate-300" };
  const canEnter = Boolean(match.room_code) && liveStatus !== "void";
  return (
    <button
      type="button"
      disabled={!canEnter}
      onClick={() => canEnter && onEnter(match.room_code)}
      className={`w-full rounded-xl border p-2.5 text-left transition ${
        active
          ? "border-cyan-400/70 bg-cyan-400/10 shadow-[0_0_18px_-6px_rgba(34,211,238,0.9)]"
          : "border-white/10 bg-white/[0.03] hover:border-cyan-400/40 hover:bg-cyan-400/[0.06]"
      } ${canEnter ? "" : "cursor-default opacity-70"}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-display text-[10px] tracking-[0.14em] text-slate-500">
          {match.match_key}
          {match.round_label ? ` · ${match.round_label}` : ""}
        </span>
        <span className={`shrink-0 rounded-full border px-2 py-0.5 font-display text-[9px] font-bold ${ui.tone}`}>{ui.text}</span>
      </div>
      <div className="mt-1.5 flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-bold leading-tight text-rose-100">{match.team_a || "미정"}</p>
          <p className="truncate text-[10px] leading-tight text-slate-400">
            {(match.players_a || []).filter(Boolean).join(" · ") || "팀원 미정"}
          </p>
        </div>
        <div className="shrink-0 rounded-md border border-white/10 bg-black/30 px-2 py-0.5 text-center font-display text-[15px] font-bold tabular-nums text-white">
          {score.red} : {score.blue}
        </div>
        <div className="min-w-0 flex-1 text-right">
          <p className="truncate text-[13px] font-bold leading-tight text-cyan-100">{match.team_b || "미정"}</p>
          <p className="truncate text-[10px] leading-tight text-slate-400">
            {(match.players_b || []).filter(Boolean).join(" · ") || "팀원 미정"}
          </p>
        </div>
      </div>
      {!compact && (
        <p className="mt-1.5 text-[10px] text-slate-500">
          {match.room_code ? `방 ${match.room_code} · 눌러서 중계 입장` : "방 열리기 전"}
        </p>
      )}
    </button>
  );
}

// 중계 가능한 방 하나 — 제목·코드·종목·규모·상태·선수 프로필/국기/닉네임·실시간 점수.
function BroadcastRoomCard({ room, live, directory, onEnter }) {
  const code = room.code;
  const status = room.liveStatus || normalizeRoomStatus(room.status);
  const ui = STATUS_UI[status] || STATUS_UI.waiting;
  const teamSize = Number(room.team_size) || Number(String(room.mode || "1v1").charAt(0)) || 1;
  const sizeLabel = `${teamSize}v${teamSize}`;
  const modeLabel = room.format === "relay5" ? "5게임 릴레이" : "단판";
  const levelLabel = room.difficulty ? roomDifficultyLabel(room.difficulty) : "";
  const perGame = questionsPerGameOf(room);
  const redScore = Math.max(Number(room.red_score) || 0, Number(live?.redScore) || 0);
  const blueScore = Math.max(Number(room.blue_score) || 0, Number(live?.blueScore) || 0);
  const redSeats = seatsOf(room, "red", teamSize, directory);
  const blueSeats = seatsOf(room, "blue", teamSize, directory);

  return (
    <article className="group relative flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br from-white/[0.07] via-white/[0.03] to-transparent p-4 shadow-[0_24px_70px_-50px_rgba(34,211,238,0.9)] transition hover:border-cyan-400/40">
      <div className="flex items-center justify-between gap-2">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-display text-[11px] font-bold tracking-[0.14em] ${ui.tone}`}
        >
          <span className="relative flex h-1.5 w-1.5">
            {ui.pulse && <span className={`absolute inline-flex h-full w-full animate-ping rounded-full ${ui.dot} opacity-70`} />}
            <span className={`relative inline-flex h-1.5 w-1.5 rounded-full ${ui.dot}`} />
          </span>
          {ui.text}
        </span>

        <div className="flex items-center gap-1.5 font-display text-[10px] tracking-[0.14em] text-slate-400">
          <span className={room.language === "en" ? "text-violet-300" : "text-cyan-300"}>
            {room.language === "en" ? "ENGLISH" : "한국어"}
          </span>
          <span className="text-slate-600">·</span>
          <span>{sizeLabel}</span>
          <span className="text-slate-600">·</span>
          <span>{modeLabel}</span>
          {levelLabel && (
            <>
              <span className="text-slate-600">·</span>
              <span className="text-violet-300">{levelLabel}</span>
            </>
          )}
          {perGame > 0 && (
            <>
              <span className="text-slate-600">·</span>
              <span className="text-emerald-300">게임당 {perGame}문제</span>
            </>
          )}
        </div>
      </div>

      <h3 className="mt-2 truncate text-[18px] font-bold leading-tight text-white">
        {room.title || `${sizeLabel} ${modeLabel} 매치룸`}
      </h3>
      <p className="mt-0.5 font-display text-[11px] tracking-[0.18em] text-cyan-300/70">CODE {code}</p>

      <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/25 px-3 py-2.5">
        <TeamSeats seats={redSeats} side="red" label={teamSize > 1 ? room.red_label : ""} />
        <div className="flex shrink-0 items-baseline gap-1 px-1 font-display">
          <span className="text-[24px] font-bold leading-none tabular-nums text-rose-200">{redScore}</span>
          <span className="text-[14px] leading-none text-slate-500">:</span>
          <span className="text-[24px] font-bold leading-none tabular-nums text-cyan-200">{blueScore}</span>
        </div>
        <TeamSeats seats={blueSeats} side="blue" label={teamSize > 1 ? room.blue_label : ""} />
      </div>

      <button
        type="button"
        onClick={() => onEnter(code)}
        className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-cyan-400/45 bg-cyan-400/15 py-2.5 text-[13px] font-bold text-cyan-100 transition hover:border-cyan-300/70 hover:bg-cyan-400/25 hover:text-white"
      >
        <MonitorPlay className="h-4 w-4" /> 중계 입장하기
        <ArrowRight className="h-3.5 w-3.5 opacity-70 transition group-hover:translate-x-0.5" />
      </button>
    </article>
  );
}

// 방 하나의 한 팀 자리 — 팀명 + 팀원 사진·국기·닉네임 묶음.
function TeamSeats({ seats, side, label = "" }) {
  const red = side === "red";
  if (!seats.length) {
    return (
      <div className={`flex min-w-0 flex-1 ${red ? "" : "justify-end"}`}>
        <span className="text-[11px] text-slate-500">선수 대기 중</span>
      </div>
    );
  }
  return (
    <div
      className={`flex min-w-0 flex-1 flex-col gap-0.5 ${red ? "items-start" : "items-end"}`}
    >
      {label && (
        <p className={`w-full truncate text-[11px] font-bold ${red ? "text-left text-rose-100" : "text-right text-cyan-100"}`} title={label}>
          {label}
        </p>
      )}
    <div
      className={`flex w-full min-w-0 items-center gap-1 overflow-hidden ${
        red ? "justify-start" : "justify-end flex-row-reverse"
      }`}
    >
      {seats.map((player, index) => (
        <div key={`${side}-${index}`} className="flex min-w-0 max-w-[58px] flex-1 flex-col items-center gap-1">
          <div className="relative">
            <ProfileAvatar
              name={player.name}
              photo={player.photo}
              color={red ? "rose" : "cyan"}
              className="h-9 w-9 border border-white/25"
              textClassName="text-[12px]"
            />
            <span className="absolute -bottom-1 -right-1 overflow-hidden rounded-[2px] ring-2 ring-[#0a1228]">
              <CountryFlag code={player.country} className="h-3 w-4" />
            </span>
          </div>
          <p className="w-full truncate text-center text-[10px] font-semibold leading-none text-white/85">
            {player.name || "—"}
          </p>
        </div>
      ))}
    </div>
    </div>
  );
}

function seatsOf(room, side, teamSize, directory) {
  const emails = (side === "red" ? room.red_emails : room.blue_emails) || [];
  const names = (side === "red" ? room.red_names : room.blue_names) || [];
  return Array.from({ length: Math.max(1, teamSize) }, (_, index) => {
    const email = String(emails[index] || "");
    const listed = String(names[index] || "");
    if (!email && !listed) return null;
    const profile = email ? directory.forEmail(email) : directory.forName(listed);
    return {
      name: profile?.name || listed || email.split("@")[0],
      photo: profile?.photo || "",
      country: profile?.country || "KR",
    };
  }).filter(Boolean);
}

function BroadcastListLoading() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 text-slate-500">
      <span className="h-5 w-5 animate-spin rounded-full border-2 border-cyan-400/30 border-t-cyan-300" />
      <p className="text-sm">중계 가능한 방 목록을 불러오는 중…</p>
    </div>
  );
}

function BroadcastListEmpty({ onRefresh }) {
  return (
    <div className="flex h-full items-center justify-center px-6 py-10">
      <div className="w-full max-w-[600px] rounded-3xl border border-white/10 bg-white/[0.03] px-10 py-12 text-center shadow-[0_40px_90px_-50px_rgba(34,211,238,0.55)]">
        <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl border border-cyan-400/30 bg-cyan-400/10">
          <Radio className="h-7 w-7 text-cyan-300" />
        </div>

        <h2 className="mt-6 text-[26px] font-bold leading-tight text-white">
          현재 진행 중이거나 오픈된 중계 방이 없습니다
        </h2>
        <p className="mt-3 text-[15px] leading-relaxed text-slate-400">
          대기실에서 새 방을 만들면 이 중계 목록에 바로 나타납니다.
          <br />
          대기·카운트다운·경기 진행·종료 직후까지 실시간으로 중계됩니다.
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-2">
          <Link
            to="/rooms"
            className="inline-flex items-center gap-2 rounded-xl border border-cyan-400/40 bg-cyan-400/15 px-5 py-2.5 text-[13px] font-semibold text-cyan-100 transition hover:bg-cyan-400/25"
          >
            <MonitorPlay className="h-4 w-4" /> 대기실로 이동
          </Link>
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-5 py-2.5 text-[13px] text-slate-300 transition hover:border-white/25 hover:text-white"
          >
            <RotateCw className="h-4 w-4" /> 새로고침
          </button>
        </div>
      </div>
    </div>
  );
}

function BroadcastWaiting() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 text-slate-500">
      <span className="h-5 w-5 animate-spin rounded-full border-2 border-cyan-400/30 border-t-cyan-300" />
      <p className="text-sm">중계 화면을 준비하는 중…</p>
    </div>
  );
}

function BroadcastLocked() {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#060b1e] px-4 py-10 text-slate-100">
      <div className="panel w-full max-w-lg p-8 text-center">
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl border border-rose-400/30 bg-rose-500/10">
          <Lock className="h-6 w-6 text-rose-300" />
        </div>
        <h1 className="mt-5 text-xl font-bold text-white">운영진 전용 방송 송출 화면입니다</h1>
        <p className="mt-3 text-sm leading-relaxed text-slate-400">
          시청자는 공식 방송(유튜브) 및 대진표·랭킹을 이용해 주세요.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
          <Link
            to="/tournaments"
            className="rounded-xl border border-amber-400/30 bg-amber-400/10 px-4 py-2 font-display text-[11px] font-semibold text-amber-200 transition hover:bg-amber-400/20"
          >
            대진표
          </Link>
          <Link
            to="/rankings"
            className="rounded-xl border border-cyan-400/30 bg-cyan-400/10 px-4 py-2 font-display text-[11px] font-semibold text-cyan-200 transition hover:bg-cyan-400/20"
          >
            랭킹
          </Link>
          <Link
            to="/"
            className="rounded-xl border border-white/15 bg-white/[0.04] px-4 py-2 font-display text-[11px] font-semibold text-slate-200 transition hover:border-cyan-400/40"
          >
            홈
          </Link>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- 1,000명 시뮬레이션 경기 중계
// 대진표의 "이 경기 중계 보기"가 넘긴 경기 하나를 기존 16:9 중계 보드 그대로 재생한다(녹화용).
// 다국적 닉네임·국기·폰 카드·실시간 점수·우승 팡파레까지 실제 중계와 같은 화면을 쓴다.
function SimBroadcastScreen({ leagueId, matchKey, questions, config }) {
  const [record, setRecord] = useState(null);
  const [loading, setLoading] = useState(true);
  const [elapsed, setElapsed] = useState(0);
  const [speed, setSpeed] = useState(1);
  const [replayKey, setReplayKey] = useState(0);
  const [soundOn, setSoundOn] = useState(true);
  const [scale, setScale] = useState(1);
  const wrapRef = useRef(null);

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    base44.entities.Tournament.get(leagueId)
      .then((row) => {
        if (alive) setRecord(row && row.pipeline === "sim" ? row : null);
      })
      .catch(() => {
        if (alive) setRecord(null);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [leagueId]);

  useLayoutEffect(() => {
    const node = wrapRef.current;
    if (!node) return undefined;
    const fit = () => {
      const { width, height } = node.getBoundingClientRect();
      if (width > 0 && height > 0) setScale(Math.min(width / BOARD_W, height / BOARD_H));
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(node);
    window.addEventListener("resize", fit);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", fit);
    };
  }, []);

  const sim = useMemo(() => (record ? buildSimLeague(record) : null), [record]);
  const match = useMemo(() => (sim ? simMatchOf(sim, matchKey) : null), [sim, matchKey]);
  const length = useMemo(() => (record ? simPlaybackLength(simLeagueOf(record)) : 0), [record]);

  // 재생 시계: 실제 경과 시간 x 배속. 처음부터 버튼이 replayKey로 다시 시작한다.
  useEffect(() => {
    if (!match) return undefined;
    const start = Date.now();
    setElapsed(0);
    const timer = setInterval(() => {
      const next = (Date.now() - start) * speed;
      setElapsed(next > length + 4000 ? length + 4000 : next);
    }, 200);
    return () => clearInterval(timer);
  }, [match, length, speed, replayKey]);

  const frame = useMemo(
    () => (sim && match ? simPlaybackAt({ league: sim.league, match, questions, elapsed }) : null),
    [sim, match, questions, elapsed],
  );

  const syntheticTournament = useMemo(
    () =>
      sim
        ? {
            id: leagueId,
            name: sim.league.name,
            status: frame && frame.meta.finished ? "finished" : "live",
            current_round: 1,
            champion: sim.champion,
            bracket: [{ round: 1, round_label: SIM_STAGE_LABEL[sim.stage] || "예선" }],
          }
        : null,
    [sim, frame, leagueId],
  );

  return (
    <div className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-[#060b1e] text-slate-100">
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-white/10 px-4">
        <Link
          to="/tournaments"
          search={{ sim: leagueId }}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-cyan-400/40 bg-cyan-400/10 px-3 py-1.5 text-[13px] font-semibold text-cyan-100 transition hover:border-cyan-300/70 hover:bg-cyan-400/20 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" /> 대진표로
        </Link>
        <span className="min-w-0 truncate rounded-lg border border-violet-400/30 bg-violet-500/10 px-3 py-1 font-display text-[12px] text-violet-100">
          🧪 시뮬레이션 중계 · {match ? match.label : matchKey}
        </span>
        <div className="ml-auto flex items-center gap-1.5">
          <button type="button" onClick={() => setReplayKey((value) => value + 1)} className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.05] px-3 py-1.5 font-display text-[12px] text-slate-200 transition hover:border-cyan-400/40">
            <RotateCw className="h-3.5 w-3.5" /> 처음부터
          </button>
          {[1, 2, 5].map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => {
                setSpeed(value);
                setReplayKey((key) => key + 1);
              }}
              className={speed === value ? "rounded-lg border border-amber-400/60 bg-amber-400/20 px-2.5 py-1.5 font-display text-[11px] text-amber-100" : "rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 font-display text-[11px] text-slate-400 hover:border-white/25"}
            >
              {value}x
            </button>
          ))}
          <button type="button" onClick={() => setSoundOn((value) => !value)} className="shrink-0 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1.5 font-display text-[12px] text-slate-300 transition hover:border-amber-400/40 hover:text-white">
            {soundOn ? "🔊 효과음" : "🔇 음소거"}
          </button>
        </div>
      </div>

      <div ref={wrapRef} className="relative min-h-0 flex-1 overflow-hidden">
        {loading ? (
          <div className="flex h-full items-center justify-center gap-2 text-sm text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin" /> 시뮬레이션 경기를 불러오는 중…
          </div>
        ) : !frame || !syntheticTournament ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-sm text-slate-400">
            <p>경기를 찾을 수 없습니다.</p>
            <p className="text-[11px] text-slate-500">대진표에서 다시 선택해 주세요.</p>
          </div>
        ) : (
          <div
            className="absolute left-1/2 top-1/2"
            style={{
              width: BOARD_W,
              height: BOARD_H,
              transform: "translate(-50%, -50%) scale(" + scale + ")",
              transformOrigin: "center center",
            }}
          >
            <BroadcastBoundary resetKey={"sim:" + leagueId + ":" + matchKey}>
              <BroadcastStage
                room={frame.room}
                scores={frame.scores}
                config={config}
                questions={questions}
                tournaments={[syntheticTournament]}
                live={frame.live}
                soundOn={soundOn}
              />
            </BroadcastBoundary>
          </div>
        )}
      </div>
    </div>
  );
}