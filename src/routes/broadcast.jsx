import { computeBoardFit } from "@/lib/boardFit";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Castle,
  ChevronLeft,
  ChevronRight,
  Gamepad2,
  History,
  Home,
  Loader2,
  Maximize2,
  MessageSquare,
  MonitorPlay,
  QrCode,
  Radio,
  RotateCw,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { base44 } from "@/api/base44Client";
import { authQuery } from "@/lib/AuthContext";
import BroadcastBoundary from "@/components/broadcast/BroadcastBoundary";
import BroadcastStage from "@/components/broadcast/BroadcastStage";
import BroadcastChannelRail, { BROADCAST_CHANNELS, StatusPill } from "@/components/broadcast/BroadcastChannelRail";
import EscapeBroadcastBoard from "@/components/broadcast/EscapeBroadcastBoard";
import BroadcastTicker from "@/components/broadcast/BroadcastTicker";
import CasterModeSwitch from "@/components/broadcast/CasterModeSwitch";
import BroadcastSponsorBar from "@/components/broadcast/BroadcastSponsorBar";
import { useEscapeFeed, useTickerLang } from "@/hooks/useBroadcastFeed";
import { useAiCaster } from "@/hooks/useAiCaster";
import { CASTER_MODE_KEY, normalizeCasterMode } from "@/lib/casterLines";
import { unlockCasterAudio } from "@/lib/casterVoice";
import { useRoom, useRooms, useTournaments } from "@/hooks/useArenaData";
import { useRtdbLobby } from "@/hooks/useRtdbLobby";
import useProfileDirectory from "@/hooks/useProfileDirectory";
import { isAudioReady, playTestSound, unlockAudio } from "@/lib/fanfare";
import { rtdbGet, rtdbSubscribe } from "@/lib/firebase";
import { BROADCAST_ROOT, broadcastPath } from "@/lib/rtdbBroadcast";
import { OPEN_FRESH_MS, normalizeRoomStatus, openRoomsOf } from "@/lib/openRooms";
import { buildEscapeMap, rankEscapePlayers } from "@/lib/escapeRoom";
import { dedupeBracketMatches, linkedRoomOf, pickFeaturedTournament, scoreOfRoomAndLive, shouldAutoOpenMobileBoard } from "@/lib/broadcastList";
import { hydrateDoorQuestions } from "@/lib/escapePool";
import { isEscapeLobbyRoomOpen, subscribeEscapeLobby, subscribeEscapeRoom } from "@/lib/escapeRoomData";
import { DEMO_PLAYER_COUNT, escapeRoomStatus, escapeRosterRows, escapeRosterSummary } from "@/lib/escapeRoster";
import { getBroadcastConfig, getEnglishQuestions, getQuestions } from "@/lib/server-fns";
import { SIM_STAGE_LABEL, buildSimLeague, simLeagueOf, simMatchOf } from "@/lib/tournament";
import { isFinalStageOf, simPlaybackAt, simPlaybackLength } from "@/lib/broadcast";
import MatchResultBoard from "@/components/tournaments/MatchResultBoard";
import { appUrl } from "@/lib/basePath";
import { teamLiveScore } from "@/lib/scoreMath";
import { translateUi, useLang } from "@/lib/utils";

const BOARD_W = 1920;
const BOARD_H = 1080;
// 2026-12-31 (뮤즈 재검수 #3): 보드 맞춤 계산은 순수 함수(boardFit.js)로 — 좌우 잘림 0px 를 단위 테스트로 보장한다.
// (아래 BOARD_W/BOARD_H 와 같은 값이며, boardFit.js 상수를 그대로 쓴다.)
const SOUND_KEY = "bl-broadcast-sound";
// 검증용 손잡이(?castertest=1) — 라우터가 검색어를 정리하며 지워 버려도 남도록 모듈 로드 시점에 한 번 읽는다.
const CASTER_DEBUG =
  typeof window !== "undefined" && new URLSearchParams(window.location.search).get("castertest") === "1";
const FINISHED_FRESH_MS = 15 * 60 * 1000;
const FINISHED_ITEM_MS = 60 * 60 * 1000;
const RECORD_FRESH_MS = 24 * 60 * 60 * 1000;

const upper = (value) => String(value || "").trim().toUpperCase();

const STATUS_RANK = { live: 0, countdown: 1, waiting: 2, finished: 3, closed: 4, void: 5 };

export const Route = createFileRoute("/broadcast")({
  ssr: false,
  validateSearch: (search) => ({
    code: typeof search?.code === "string" ? upper(search.code) : "",
    sim: typeof search?.sim === "string" ? search.sim.trim() : "",
    match: typeof search?.match === "string" ? search.match.trim() : "",
    tournament: typeof search?.tournament === "string" ? search.tournament.trim() : "",
    channel: ["all", "tournament", "escape", "practice"].includes(search?.channel) ? search.channel : "all",
    castertest: ["1", 1, true].includes(search?.castertest) ? "1" : "",
    // ?demo=1 — 진행 중인 경기가 있어도 시연(DEMO) 보드를 그대로 보여 준다(검수·화면 점검용).
    demo: ["1", 1, true].includes(search?.demo) ? "1" : "",
  }),
  // 중계화면은 공개 화면이다. 로그인하지 않은 관중도 볼 수 있고, 운영진에게만 전체 방·연습경기
  // 필터와 질문·스폰서 설정이 더 열린다. 그래서 로그인으로 튕기지 않고 방문자 정보만 읽는다.
  beforeLoad: async ({ context }) => {
    try {
      const { user } = await context.queryClient.ensureQueryData(authQuery);
      return { user: user || null };
    } catch {
      return { user: null };
    }
  },
  loader: async ({ context }) => {
    // 문항·방송 설정은 운영진만 읽는다(비로그인 관중에게 문제은행을 내려 주지 않는다).
    if (context.user?.role !== "admin") return { questions: [], enQuestions: [], config: null };
    const [questions, enQuestions, config] = await Promise.all([
      getQuestions(),
      getEnglishQuestions(),
      getBroadcastConfig(),
    ]);
    return { questions, enQuestions, config };
  },
  head: () => ({
    meta: [
      { title: "통합 중계 · BATTLE LINGO" },
      {
        name: "description",
        content: "대회 경기·방탈출 대회·연습경기를 한 화면에서 보는 16:9 에듀스포츠 통합 중계 센터.",
      },
    ],
  }),
  component: BroadcastPage,
});

function BroadcastPage() {
  const { user } = Route.useRouteContext();
  const search = Route.useSearch();
  const data = Route.useLoaderData();
  // 대진표의 1,000명 시뮬레이션 경기는 중계 목록 없이 바로 재생한다(운영진 녹화용).
  if (search?.sim && user?.role === "admin") {
    return <SimBroadcastScreen leagueId={search.sim} matchKey={search.match} questions={data.questions || []} config={data.config} />;
  }
  return <BroadcastHub user={user} data={data} search={search} />;
}

const sortItems = (list) => list.slice().sort(byStatus);

function byStatus(a, b) {
  const diff = (STATUS_RANK[a.status] ?? 9) - (STATUS_RANK[b.status] ?? 9);
  if (diff !== 0) return diff;
  return String(a.title || "").localeCompare(String(b.title || ""));
}

const pickStatus = (...values) => {
  for (const value of values) {
    const raw = String(value || "").trim();
    if (!raw) continue;
    const status = normalizeRoomStatus(raw);
    if (status) return status;
  }
  return "";
};

// 라이브 피드만 남아 있는 지난 경기 → 중계 보드가 읽는 방 모양으로 되살린다.
function roomFromLive(code, live, item) {
  if (!live) return null;
  const players = (live.players || []).filter((player) => player && player.name);
  const reds = players.filter((player) => player.team === "red");
  const blues = players.filter((player) => player.team === "blue");
  const size = Math.max(1, reds.length, blues.length);
  const gameId = live.currentQuestion?.gameId || item?.match?.game_type || "listening";
  const total = Math.max(1, Number(live.currentQuestion?.total) || 1);
  const index = Math.max(1, Number(live.currentQuestion?.index) || 1);
  return {
    code,
    title: item?.title || `매치룸 ${code}`,
    status: live.status || "finished",
    mode: `${size}v${size}`,
    team_size: size,
    format: total > 1 ? "relay5" : "single",
    total_rounds: total,
    relay_games: [gameId],
    round_index: index,
    game_type: gameId,
    language: item?.match?.language || "ko",
    red_score: Number(live.redScore) || 0,
    blue_score: Number(live.blueScore) || 0,
    red_label: live.redTeamName || "",
    blue_label: live.blueTeamName || "",
    red_names: reds.map((player) => player.name),
    red_emails: reds.map((player) => player.email || ""),
    blue_names: blues.map((player) => player.name),
    blue_emails: blues.map((player) => player.email || ""),
    tournament_id: item?.match?.tournament_id || "",
    created_date: new Date(Number(live.updatedAt) || Date.now()).toISOString(),
  };
}

function useIsDesktop() {
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== "undefined" ? window.matchMedia("(min-width: 1024px)").matches : true,
  );
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const onChange = () => setIsDesktop(mq.matches);
    mq.addEventListener?.("change", onChange);
    return () => mq.removeEventListener?.("change", onChange);
  }, []);
  return isDesktop;
}

function BroadcastHub({ user, data, search }) {
  const isAdmin = user?.role === "admin";
  // 2026-12-22: 중계 크롬도 화면 언어를 따른다 — EN 화면에 한글 UI 가 남지 않게.
  const [uiLang] = useLang();
  const tUi = (text) => translateUi(text, uiLang);
  const isDesktop = useIsDesktop();
  const navigate = Route.useNavigate();
  const directory = useProfileDirectory();

  const [channel, setChannel] = useState(search?.tournament ? "tournament" : search?.channel || "all");
  const [selection, setSelection] = useState(search?.code ? `room:${upper(search.code)}` : "");
  // 자동 선택(또는 자동 전환)으로 고른 경기 키 — 운영진·관중이 직접 고른 경기와 구분한다.
  const autoKeyRef = useRef("");
  const [tournamentFilter, setTournamentFilter] = useState(search?.tournament || "");
  const forceDemo = search?.demo === "1";
  const [roundFilter, setRoundFilter] = useState("");
  const [showAll, setShowAll] = useState(isAdmin);
  // 운영진은 16강 전체를 10초씩 돌려 보는 것이 기본이지만, 특정 방/경기 링크로 들어왔을 때는
  // 그 화면을 계속 보여 준다(링크를 열자마자 다른 방으로 넘어가 버리면 점검이 안 된다).
  const [autoRotate, setAutoRotate] = useState(isAdmin && !search?.code && !search?.sim);
  const [mobileOpen, setMobileOpen] = useState(false);
  // 왼쪽 방 목록(레일) 접기/펼치기 — 16:9 중계 화면을 화면 끝까지 넓게 볼 때 접는다.
  // 처음 열면 접힌 채로 시작해 가운데 2분할 중계가 바로 크게 보이고, 필요할 때 왼쪽 가장자리 "방 목록" 버튼으로 펼친다.
  const [railOpen, setRailOpen] = useState(false);
  const [nowTick, setNowTick] = useState(Date.now());
  const [soundOn, setSoundOn] = useState(true);
  const [audioReady, setAudioReady] = useState(false);
  const [liveByCode, setLiveByCode] = useState({});
  const [matches, setMatches] = useState([]);
  const [matchesLoading, setMatchesLoading] = useState(true);
  const [escapeRows, setEscapeRows] = useState([]);
  const [escapeLoading, setEscapeLoading] = useState(true);
  const [escapeRoom, setEscapeRoom] = useState(null);
  const [focusUids, setFocusUids] = useState([]);
  const [lobbyWaitOver, setLobbyWaitOver] = useState(false);
  const [origin, setOrigin] = useState("");
  // AI 캐스터 모드(off·ko·en) — 운영진이 방송 중에 켜고 끈다(선택은 브라우저에 기억).
  const [casterMode, setCasterMode] = useState("off");

  useEffect(() => {
    try {
      setCasterMode(normalizeCasterMode(window.localStorage.getItem(CASTER_MODE_KEY)));
    } catch {
      /* 저장소를 못 읽으면 꺼진 상태로 시작 */
    }
  }, []);

  // ── 풀스크린 송출(LED·유튜브) — 보드만 화면 100%로 채우고 왼쪽 레일·브라우저 크롬을 숨긴다.
  //    Esc 또는 우측 상단 복귀 버튼으로 돌아온다.
  const [fullscreen, setFullscreen] = useState(false);

  // 중계 화면에서는 우하단 플로팅 위젯(💬 AI · 🐛 버그 신고)을 숨긴다 —
  // 티커 언어 선택기·방 입장 버튼을 가리지 않고, 송출/녹화 화면에도 남지 않게.
  useEffect(() => {
    if (typeof document === "undefined") return undefined;
    document.body.classList.add("bl-caster-screen");
    return () => document.body.classList.remove("bl-caster-screen");
  }, []);
  const shellRef = useRef(null);

  const exitFullscreen = () => {
    setFullscreen(false);
    if (typeof document !== "undefined" && document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  const enterFullscreen = () => {
    setFullscreen(true);
    const node = shellRef.current;
    if (node?.requestFullscreen) node.requestFullscreen().catch(() => {});
  };

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === "Escape") exitFullscreen();
    };
    const onFullscreenChange = () => {
      if (!document.fullscreenElement) setFullscreen(false);
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("fullscreenchange", onFullscreenChange);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("fullscreenchange", onFullscreenChange);
    };
  }, []);

  const { rooms, loading: roomsLoading, reload: reloadRooms } = useRooms(80);
  const { entries: lobbyEntries, synced: lobbySynced, failed: lobbyFailed } = useRtdbLobby();
  const { tournaments } = useTournaments();

  useEffect(() => {
    // QR·링크가 사이트 루트(/)가 아니라 지금 배포 경로 전체(/battlelingo-app/)를 가리키게 한다.
    // (예전에는 origin 만 넣어 QR 이 https://…github.io/ 로 열려 404 가 났다 — 2026-12-18 재검수)
    setOrigin(appUrl("/"));
    const timer = setInterval(() => setNowTick(Date.now()), 15000);
    return () => clearInterval(timer);
  }, []);

  // 중계 화면은 전체 뷰포트를 쓴다(페이지 스크롤 없음).
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  // 효과음 설정(기본 켜짐) — 브라우저 자동재생 정책은 첫 클릭에서 풀린다.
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

  // RTDB 로비가 늦어도 화면이 멈추지 않게.
  useEffect(() => {
    const timer = setTimeout(() => setLobbyWaitOver(true), 4000);
    return () => clearTimeout(timer);
  }, []);
  const lobbyReady = lobbySynced || lobbyFailed || lobbyWaitOver;
  useEffect(() => {
    if (lobbyReady) reloadRooms();
  }, [lobbyReady, reloadRooms]);

  // 대회 대진(BracketMatch) 전체 — 16강처럼 여러 경기가 동시에 돌 때 한 목록으로 본다.
  useEffect(() => {
    let alive = true;
    const load = async () => {
      const page = await base44.entities.BracketMatch.list({ sort: "round", limit: 400 }).catch(() => ({ items: [] }));
      if (!alive) return;
      setMatches(page.items || []);
      setMatchesLoading(false);
    };
    load();
    const unsubscribe = base44.entities.BracketMatch.subscribe(() => load());
    return () => {
      alive = false;
      unsubscribe();
    };
  }, []);

  // 방탈출 대회 실시간 방(로비 요약) — 방을 고르면 그 방의 전체 상태를 따로 구독한다.
  useEffect(() => {
    let stop = null;
    try {
      stop = subscribeEscapeLobby((rows) => {
        setEscapeRows(rows || []);
        setEscapeLoading(false);
      });
    } catch {
      setEscapeLoading(false);
    }
    return () => stop?.();
  }, []);

  // 매치룸 라이브 피드(arenaV5/broadcast/{코드}) — 목록 카드와 보드가 같은 값을 쓴다.
  useEffect(
    () =>
      rtdbSubscribe(
        BROADCAST_ROOT,
        (value) => setLiveByCode(value && typeof value === "object" ? value : {}),
        () => setLiveByCode({}),
      ),
    [],
  );

  const roomByCode = useMemo(() => {
    const map = new Map();
    (rooms || []).forEach((room) => {
      const code = upper(room.code);
      if (code) map.set(code, room);
    });
    return map;
  }, [rooms]);

  const lobbyByCode = useMemo(() => {
    const map = new Map();
    (lobbyEntries || []).forEach((entry) => {
      const code = upper(entry?.code);
      if (code) map.set(code, entry);
    });
    return map;
  }, [lobbyEntries]);

  // ── ?code= 딥링크 직행 조회 (2026-12-24 뮤즈 FAIL #1) ─────────────────────
  // 중계 목록(최근 80방)과 종료 15분 신선도 창은 "목록에 보여 줄 방" 기준이다.
  // ?code= 로 특정 방을 지정해 들어온 관중은 그 창과 무관하게 그 방을 코드로 직접 찾아
  // 실제 스코어보드(예: RN2Z7U 490:240)를 보여 줘야 한다 — Waiting 대기 판으로 떨어지지 않는다.
  const linkedCode = upper(search?.code);
  const [linkedRoom, setLinkedRoom] = useState(null);
  // 2026-12-24 뮤즈 FAIL #1 (모바일 3회 재현): 모바일(<1024px)은 채널 탭 + 목록이 먼저 보이고
  // 스코어보드는 mobileOpen 전체화면에만 있었다. ?code= 딥링크로 들어왔는데 mobileOpen 이 꺼진 채
  // 시작하면 코드는 URL·선택에 있는데 화면엔 기본 목록이 그대로 나온다(예: RN2Z7U 490:240 누락).
  // 딥링크면 모바일에서도 그 방 보드를 바로 연다. (닫으면 '목록' 버튼으로 돌아갈 수 있다)
  useEffect(() => {
    if (shouldAutoOpenMobileBoard(isDesktop, linkedCode)) setMobileOpen(true);
  }, [isDesktop, linkedCode]);
  useEffect(() => {
    if (!linkedCode) {
      setLinkedRoom(null);
      return undefined;
    }
    let alive = true;
    setLinkedRoom(null);
    base44.entities.MatchRoom.filter({ code: linkedCode }, { sort: "-created_date", limit: 1 })
      .then((page) => {
        if (alive) setLinkedRoom(page?.items?.[0] || null);
      })
      .catch(() => {
        if (alive) setLinkedRoom(null);
      });
    return () => {
      alive = false;
    };
  }, [linkedCode]);

  const openRooms = useMemo(
    () => openRoomsOf(rooms, lobbyEntries, lobbySynced, nowTick),
    [rooms, lobbyEntries, lobbySynced, nowTick],
  );

  // 종료된 방도 최근 15분은 보드와 승리 세리머니를 확인할 수 있게 남긴다.
  const finishedRooms = useMemo(
    () =>
      (rooms || [])
        .map((item) => ({ ...item, code: upper(item.code) }))
        .filter((item) => item.code)
        .map((item) => {
          const lobby = lobbyByCode.get(item.code);
          const finished =
            normalizeRoomStatus(item.status) === "finished" || normalizeRoomStatus(lobby?.status) === "finished";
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

  const statusOfMatch = (match) => {
    const code = upper(match?.room_code);
    const live = code ? liveByCode[code] : null;
    const status = pickStatus(roomByCode.get(code)?.status, lobbyByCode.get(code)?.status, live?.status);
    if (["live", "countdown", "waiting"].includes(status)) return status;
    if (status === "finished") return "finished";
    if (match?.status === "finished") return "finished";
    if (match?.status === "void") return "void";
    return "waiting";
  };

  const scoreOfMatch = (match) => {
    const code = upper(match?.room_code);
    const room = code ? roomByCode.get(code) : null;
    const live = code ? liveByCode[code] : null;
    return {
      red: Math.max(Number(match?.team_score_a) || 0, Number(room?.red_score) || 0, Number(live?.redScore) || 0),
      blue: Math.max(Number(match?.team_score_b) || 0, Number(room?.blue_score) || 0, Number(live?.blueScore) || 0),
    };
  };

  const tournamentById = useMemo(() => {
    const map = new Map();
    (tournaments || []).forEach((row) => map.set(row.id, row));
    return map;
  }, [tournaments]);

  // ── 대회 경기 ─────────────────────────────────────────────────────
  // 기본은 "지금 대회" 하나만: 진행 중(live) 대회 → 없으면 가장 최근 대회.
  // (지난 테스트 대회의 봇 대진은 이름이 똑같아, 함께 쌓이면 R16-2 카드가 여러 장으로 중복돼 보였다.
  //  ?tournament=ID 를 명시하면 그 대회만 보여 준다.)
  const featuredTournament = useMemo(() => pickFeaturedTournament(tournaments), [tournaments]);
  const scopeTournamentId = tournamentFilter || featuredTournament?.id || "";
  // 같은 대회·같은 슬롯의 복제 BracketMatch 행은 실제 점수·승자가 있는 한 행만 남긴다.
  const scopedMatches = useMemo(() => dedupeBracketMatches(matches), [matches]);

  const tournamentItems = useMemo(() => {
    const list = [];
    scopedMatches.forEach((match) => {
      const tournament = tournamentById.get(match.tournament_id);
      if (!tournament) return; // 시뮬레이션·대여 대회 제외
      if (scopeTournamentId && tournament.id !== scopeTournamentId) return;
      const round = match.round_label || match.stage_key || "";
      if (roundFilter && round !== roundFilter) return;
      const code = upper(match.room_code);
      const status = statusOfMatch(match);
      if (!isAdmin && !code && status !== "finished") return; // 공개: 방이 열린 경기·결과만
      const score = scoreOfMatch(match);
      const players = [...(match.players_a || []), ...(match.players_b || [])].filter(Boolean);
      const teamSize = Math.max(1, (match.players_a || []).filter(Boolean).length, (match.players_b || []).filter(Boolean).length);
      list.push({
        key: `match:${match.id || match.match_key}`,
        kind: "match",
        code,
        match,
        status,
        statusLabel: status === "finished" && match.winner ? `${match.winner} 승` : "",
        badge: [round, match.match_key].filter(Boolean).join(" · "),
        title: `${match.team_a || "미정"} vs ${match.team_b || "미정"}`,
        subtitle: players.length ? players.slice(0, 4).join(" · ") : `${teamSize}v${teamSize} · 팀원 미정`,
        score: `${score.red} : ${score.blue}`,
        enterable: Boolean(code),
      });
    });
    return list.sort(byStatus);
  }, [scopedMatches, tournamentById, scopeTournamentId, roundFilter, isAdmin, roomByCode, liveByCode, lobbyByCode]);

  const roundOptions = useMemo(() => {
    const counts = new Map();
    scopedMatches.forEach((match) => {
      if (scopeTournamentId && match.tournament_id !== scopeTournamentId) return;
      if (!tournamentById.get(match.tournament_id)) return;
      const round = match.round_label || match.stage_key || "";
      if (!round) return;
      counts.set(round, (counts.get(round) || 0) + 1);
    });
    return [...counts.entries()].map(([key, count]) => ({ key, label: `${key} ${count}` }));
  }, [scopedMatches, tournamentById, scopeTournamentId]);

  // ── 방탈출 대회 ───────────────────────────────────────────────────
  const escapeItems = useMemo(() => {
    const list = [];
    (escapeRows || []).forEach((row) => {
      const code = upper(row?.code);
      if (!code) return;
      // 카운트다운이 출발 시각을 넘겼으면 LIVE 로 보여 준다(중계 화면과 같은 기준).
      const status = escapeRoomStatus({ ...row, status: row.status }, nowTick);
      const updated = Number(row.updatedAt) || 0;
      const age = updated ? nowTick - updated : 0;
      if (!isAdmin || !showAll) {
        if (!["live", "countdown", "waiting"].includes(status)) return;
        // 오래된 대기 방(30분 이상 갱신 없음)·빈 대기 방은 목록에서 내린다 — 관리자 '전체 보기'에서는 남겨 둔다.
        if (!isEscapeLobbyRoomOpen({ ...row, status }, nowTick)) return;
        if (status !== "waiting" && updated && age > 3 * 60 * 60 * 1000) return;
      } else if (updated && age > RECORD_FRESH_MS) {
        return;
      }
      list.push({
        key: `escape:${code}`,
        kind: "escape",
        code,
        status,
        badge: `CODE ${code}`,
        title: row.title || "25문항 방탈출 대회",
        subtitle: row.demo
          ? `${DEMO_PLAYER_COUNT}명(가상 주자) · 방장 ${row.hostName || "-"}`
          : `${Number(row.playerCount) || 0}/${Number(row.maxPlayers) || 16}명 · 방장 ${row.hostName || "-"}`,
        enterable: true,
      });
    });
    return list.sort(byStatus);
  }, [escapeRows, isAdmin, showAll, nowTick]);

  // ── 연습경기(대회에 속하지 않은 매치룸) ───────────────────────────
  const practiceItems = useMemo(() => {
    const seen = new Set();
    const list = [];
    const push = (room, status) => {
      const code = upper(room.code);
      if (!code || seen.has(code)) return;
      seen.add(code);
      const live = liveByCode[code] || null;
      const teamSize = Number(room.team_size) || Number(String(room.mode || "1v1").charAt(0)) || 1;
      const reds = (room.red_names || []).filter(Boolean);
      const blues = (room.blue_names || []).filter(Boolean);
      list.push({
        key: `room:${code}`,
        kind: "room",
        code,
        status,
        badge: `${room.language === "en" ? "ENGLISH" : "한국어"} · ${teamSize}v${teamSize} · CODE ${code}`,
        title: room.title || `${teamSize}v${teamSize} 매치룸`,
        subtitle: [...reds, ...blues].slice(0, 4).join(" · ") || "선수 입장 대기 중",
        score: `${Math.max(Number(room.red_score) || 0, Number(live?.redScore) || 0)} : ${Math.max(Number(room.blue_score) || 0, Number(live?.blueScore) || 0)}`,
        enterable: true,
      });
    };

    if (showAll && isAdmin) {
      (rooms || []).forEach((room) => {
        if (room.tournament_id && !room.rental_id) return; // 대회 경기는 대회 채널에서
        push(room, pickStatus(room.status) || "waiting");
      });
    } else {
      openRooms.forEach((room) => {
        if (room.tournament_id && !room.rental_id) return;
        push(room, room.liveStatus);
      });
      finishedRooms.forEach((room) => {
        if (room.tournament_id && !room.rental_id) return;
        push(room, "finished");
      });
    }
    return list.sort(byStatus);
  }, [rooms, openRooms, finishedRooms, liveByCode, isAdmin, showAll]);

  // ── 최근 중계(방 기록이 지워져도 남아 있는 라이브 피드) ───────────
  const historyItems = useMemo(() => {
    // 지난 중계(라이브 피드 기록)는 운영진만 본다. 관중 화면은 지금 진행 중인 공개 경기에 집중한다.
    if (!isAdmin) return [];
    const list = [];
    Object.entries(liveByCode || {}).forEach(([code, live]) => {
      if (!live || typeof live !== "object") return;
      const normalized = upper(code);
      if (!normalized) return;
      if (roomByCode.has(normalized)) return;
      if ((escapeRows || []).some((row) => upper(row.code) === normalized)) return;
      const status = pickStatus(live.status);
      if (!["live", "countdown", "waiting", "finished"].includes(status)) return;
      const updated = Number(live.updatedAt) || 0;
      if (!updated) return;
      if (nowTick - updated > RECORD_FRESH_MS) return;
      const players = (live.players || []).filter((player) => player && player.name);
      if (players.length < 2) return; // 선수 없는 빈 피드는 기록으로 보지 않는다
      const reds = players.filter((player) => player.team === "red").map((player) => player.name);
      const blues = players.filter((player) => player.team === "blue").map((player) => player.name);
      // 10분 넘게 갱신이 없는 피드는 끝난 경기다 — LIVE로 보여 주지 않는다.
      const stale = nowTick - updated > 10 * 60 * 1000;
      const totalScore = (Number(live.redScore) || 0) + (Number(live.blueScore) || 0);
      // 오래된 0:0 피드(빈 검수 방)는 기록으로 남기지 않는다.
      if (stale && totalScore === 0) return;
      list.push({
        key: `record:${normalized}`,
        kind: "record",
        code: normalized,
        status: stale ? "finished" : status,
        statusLabel: stale ? "지난 중계" : "",
        badge: `CODE ${normalized}`,
        title: `${live.redTeamName || "RED"} vs ${live.blueTeamName || "BLUE"}`,
        subtitle: [...reds, ...blues].slice(0, 4).join(" · ") || "라이브 피드",
        score: `${Number(live.redScore) || 0} : ${Number(live.blueScore) || 0}`,
        updatedAt: updated,
        enterable: true,
      });
    });
    return list.sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 12);
  }, [liveByCode, roomByCode, escapeRows, nowTick, isAdmin]);

  const counts = {
    tournament: tournamentItems.length,
    escape: escapeItems.length,
    practice: practiceItems.length,
    all: tournamentItems.length + escapeItems.length + practiceItems.length + historyItems.length,
    live: [...tournamentItems, ...escapeItems, ...practiceItems].filter((item) => item.status === "live").length,
  };

  const sections = useMemo(() => {
    const slice = (list) => (channel === "all" ? list.slice(0, 8) : list);
    if (channel === "tournament") {
      return [{ id: "tournament", label: tournamentFilter ? "선택한 대회" : "대회 경기", icon: Trophy, items: slice(tournamentItems) }];
    }
    if (channel === "escape") {
      return [{ id: "escape", label: "방탈출 대회", icon: Castle, items: sortItems(escapeItems) }];
    }
    if (channel === "practice") {
      return [{ id: "practice", label: "연습경기", icon: Gamepad2, items: sortItems(practiceItems) }];
    }
    return [
      { id: "tournament", label: "대회 경기", icon: Trophy, items: slice(sortItems(tournamentItems)) },
      { id: "escape", label: "방탈출 대회", icon: Castle, items: slice(sortItems(escapeItems)) },
      { id: "practice", label: "연습경기", icon: Gamepad2, items: slice(sortItems(practiceItems)) },
      { id: "history", label: "최근 중계", icon: History, items: historyItems.slice(0, 6) },
    ];
  }, [channel, tournamentItems, escapeItems, practiceItems, historyItems, tournamentFilter]);

  const channelItems = useMemo(() => sections.flatMap((section) => section.items), [sections]);

  const adhocItem = useMemo(() => {
    if (!selection.startsWith("room:")) return null;
    const code = selection.slice(5);
    if (!code) return null;
    // 방탈출 링크(?channel=escape&code=)는 방탈출 방으로 연다.
    const escapeRow = (escapeRows || []).find((row) => upper(row.code) === code);
    if (escapeRow) {
      return {
        key: `escape:${code}`,
        kind: "escape",
        code,
        status: escapeRow.status || "waiting",
        badge: `CODE ${code}`,
        title: escapeRow.title || "25문항 방탈출 대회",
        subtitle: escapeRow.demo
          ? `${DEMO_PLAYER_COUNT}명(가상 주자) · 방장 ${escapeRow.hostName || "-"}`
          : `${Number(escapeRow.playerCount) || 0}/${Number(escapeRow.maxPlayers) || 16}명 · 방장 ${escapeRow.hostName || "-"}`,
        enterable: true,
      };
    }
    // ?code= 로 들어온 방은 목록(최근 80방)에 없어도 코드로 직접 조회한 방(linkedRoom)으로 찾는다.
    const room = linkedRoomOf(code, roomByCode, linkedRoom);
    const live = liveByCode[code];
    if (room) {
      const status = pickStatus(room.status, lobbyByCode.get(code)?.status, live?.status) || "waiting";
      const score = scoreOfRoomAndLive(room, live);
      return {
        key: `room:${code}`,
        kind: "room",
        code,
        room,
        status,
        badge: `CODE ${code}`,
        title: room.title || `매치룸 ${code}`,
        subtitle: "직접 선택한 방",
        score: `${score.red} : ${score.blue}`,
        enterable: true,
      };
    }
    if (live) {
      return {
        key: `record:${code}`,
        kind: "record",
        code,
        status: pickStatus(live.status) || "finished",
        badge: `CODE ${code}`,
        title: `${live.redTeamName || "RED"} vs ${live.blueTeamName || "BLUE"}`,
        subtitle: "라이브 피드",
        score: `${Number(live.redScore) || 0} : ${Number(live.blueScore) || 0}`,
        enterable: true,
      };
    }
    // 목록에 아직 없어도(방금 만든 방·오래된 방) 코드로 바로 들어온 중계는 그대로 연다.
    // (직접 조회 결과를 기다리는 동안에는 "불러오는 중"으로 둔다 — 종료된 방을 대기로 표시하지 않는다.)
    return {
      key: `room:${code}`,
      kind: "room",
      code,
      status: "waiting",
      loading: true,
      badge: `CODE ${code}`,
      title: `매치룸 ${code}`,
      subtitle: "방 정보를 불러오는 중",
      enterable: true,
    };
  }, [selection, roomByCode, linkedRoom, lobbyByCode, liveByCode, escapeRows]);

  const activeItem = useMemo(
    () => channelItems.find((item) => item.key === selection) || null,
    [channelItems, selection],
  );
  const selectedItem = forceDemo ? null : activeItem || adhocItem;
  // 모바일 목록에도 딥링크·직접 선택한 방(목록 80방 밖의 종료 경기 등)을 카드로 보여 준다 —
  // 보드에서 '목록'으로 닫은 뒤에도 그 방을 다시 열 수 있게.
  const adhocListCard = adhocItem && !channelItems.some((item) => item.key === adhocItem.key) ? adhocItem : null;

  // 고른 경기가 목록에서 사라졌으면 선택을 비우고, 새 채널에서는 진행 중인 경기를 자동 선택한다.
  useEffect(() => {
    if (!selection) return;
    if (selectedItem) return;
    // 방·대진 목록이 아직 도착하기 전에 지우면 ?code= 딥링크가 사라진다. 로딩이 끝난 뒤에만 판단한다.
    if (roomsLoading || !lobbyReady || matchesLoading) return;
    setSelection("");
  }, [selection, selectedItem, roomsLoading, lobbyReady, matchesLoading]);

  useEffect(() => {
    if (selection || forceDemo) return;
    const pool = channelItems.filter((item) => item.enterable);
    // 화면에 들어오자마자 보여 줄 것은 "지금 진행 중"인 경기뿐이다. 없으면 데모 보드.
    const first = pool.find((item) => item.status === "live") || pool.find((item) => item.status === "countdown");
    if (first) {
      autoKeyRef.current = first.key;
      setSelection(first.key);
    }
  }, [channelItems, selection, forceDemo]);

  const activeCode = selectedItem && selectedItem.kind !== "escape" ? selectedItem.code : "";
  const liveActive = activeCode ? liveByCode[activeCode] || null : null;
  const { room: dbRoom, scores, scoresLoading, reload: reloadRoom } = useRoom(activeCode);

  const roomReady = Boolean(dbRoom) && upper(dbRoom.code) === upper(activeCode);
  const lastGoodRef = useRef({ code: "", room: null });
  if (roomReady) lastGoodRef.current = { code: activeCode, room: dbRoom };
  const baseRoom = roomReady
    ? dbRoom
    : lastGoodRef.current.code === activeCode
      ? lastGoodRef.current.room
      : null;
  const stageRoom =
    baseRoom || (selectedItem && liveActive ? roomFromLive(activeCode, liveActive, selectedItem) : null);
  // 2026-12-30: 선수 카드의 실시간 입력(타자·보기 선택·정답/오답·콤보)은 각 폰이 방 노드
  // (arenaV5/rooms/{code}/players)에 직접 쓴다. 호스트의 중계 스냅샷(arenaV5/broadcast)만
  // 기다리면 느린 망(나이지리아 등) 선수의 글자 입력이 다음 정답까지 멈춰 보이므로,
  // 방 노드의 선수(더 신선한 직접 통로)를 중계 스냅샷 위에 합쳐 쓴다.
  const stageLive = useMemo(() => {
    const base = liveActive || null;
    const roomPlayers = (stageRoom?.live_players || []).filter(
      (player) => player && (player.team === "red" || player.team === "blue"),
    );
    if (!roomPlayers.length) return base;
    const baseList = (base?.players || []).filter((player) => player && player.name);
    const roomByEmail = new Map();
    roomPlayers.forEach((player) => {
      const key = String(player.email || "").trim().toLowerCase();
      if (key && !roomByEmail.has(key)) roomByEmail.set(key, player);
    });
    const seen = new Set();
    const merged = baseList.map((player) => {
      const key = String(player.email || "").trim().toLowerCase();
      const livePlayer = key ? roomByEmail.get(key) : null;
      if (!livePlayer) return player;
      seen.add(key);
      return {
        ...player,
        ...livePlayer,
        liveView: livePlayer.liveView || player.liveView || null,
      };
    });
    roomByEmail.forEach((player, key) => {
      if (!seen.has(key)) merged.push(player);
    });
    return { ...(base || {}), status: base?.status || stageRoom?.status || "live", players: merged };
  }, [liveActive, stageRoom]);
  // #9: 지금 중계 중인 경기의 대진 행 — 상단 단계 배지(16강/8강/4강/3·4위전/결승)·결승 판정에 쓴다.
  const activeMatch = useMemo(() => {
    if (selectedItem?.match) return selectedItem.match;
    if (!activeCode && !stageRoom?.bracket_match_id) return null;
    return (
      scopedMatches.find(
        (m) =>
          (activeCode && upper(m.room_code) === upper(activeCode)) ||
          (stageRoom?.bracket_match_id && m.id === stageRoom.bracket_match_id),
      ) || null
    );
  }, [selectedItem, activeCode, stageRoom?.bracket_match_id, scopedMatches]);
  // #7b: 경기(phase playing)인데 중계 무대에 보여 줄 문제가 비어 있으면 짧은 재시도 루프로
  // RTDB 중계 스냅샷 + 방 상태를 다시 읽는다 — 새로고침 없이 몇 초 안에 문제가 뜨게.
  const stageStatusNow = pickStatus(stageRoom?.status, liveActive?.status) || "";
  const stagePhaseNow = String(stageRoom?.live_phase || "").toLowerCase();
  const stageActiveNow = (stageStatusNow === "live" || stagePhaseNow === "playing") && selectedItem?.kind !== "escape";
  const stageQuestionBlank = useMemo(() => {
    if (!stageActiveNow || !stageRoom) return false;
    const players = stageLive?.players || [];
    const hasPlayerQuestion = players.some(
      (p) => p?.liveView && (String(p.liveView.prompt || "").trim() || (p.liveView.options || []).length),
    );
    const q = stageLive?.currentQuestion || {};
    const hasRoomQuestion = Boolean(String(q.prompt || "").trim() || (q.options || []).length);
    return !hasPlayerQuestion && !hasRoomQuestion;
  }, [stageActiveNow, stageRoom, stageLive]);
  const stageSyncRef = useRef({ key: "", tries: 0 });
  const [stageSyncTick, setStageSyncTick] = useState(0);
  useEffect(() => {
    if (!stageQuestionBlank) {
      stageSyncRef.current = { key: "", tries: 0 };
      return undefined;
    }
    const key = upper(activeCode);
    if (!key) return undefined;
    if (stageSyncRef.current.key !== key) stageSyncRef.current = { key, tries: 0 };
    if (stageSyncRef.current.tries >= 8) return undefined;
    const delay = 1000 + stageSyncRef.current.tries * 500;
    const timer = setTimeout(async () => {
      stageSyncRef.current.tries += 1;
      try {
        const value = await rtdbGet(broadcastPath(key));
        if (value && typeof value === "object") setLiveByCode((prev) => ({ ...(prev || {}), [key]: value }));
      } catch {
        /* 다음 재시도 */
      }
      try {
        reloadRoom?.();
      } catch {
        /* noop */
      }
      setStageSyncTick((n) => n + 1);
    }, delay);
    return () => clearTimeout(timer);
  }, [stageQuestionBlank, activeCode, stageSyncTick, reloadRoom]);
  const stageQuestions = (stageRoom?.language || "ko") === "en" ? data.enQuestions || [] : data.questions || [];
  const stageTournaments = useMemo(() => {
    const list = [...(tournaments || [])];
    const tournament = selectedItem?.match ? tournamentById.get(selectedItem.match.tournament_id) : null;
    if (tournament && !list.some((row) => row.id === tournament.id)) list.push(tournament);
    return list;
  }, [tournaments, selectedItem, tournamentById]);

  // 방탈출 방 전체 구독(선택했을 때만).
  useEffect(() => {
    if (selectedItem?.kind !== "escape") {
      setEscapeRoom(null);
      return undefined;
    }
    let alive = true;
    const stop = subscribeEscapeRoom(selectedItem.code, (value) => {
      if (!alive) return;
      setEscapeRoom(value && value.code ? value : null);
    });
    return () => {
      alive = false;
      stop?.();
    };
  }, [selectedItem?.kind, selectedItem?.code]);

  const escapePlayers = useMemo(
    () => Object.entries(escapeRoom?.players || {}).map(([uid, value]) => ({ uid, ...value })),
    [escapeRoom],
  );
  const escapeMapSeed = Number(escapeRoom?.mapSeed) || 0;
  const escapeTierKey = `${escapeRoom?.tierCounts?.easy ?? 12}-${escapeRoom?.tierCounts?.normal ?? 10}-${escapeRoom?.tierCounts?.boss ?? 3}`;
  // SPLIT B(지금 푸는 문제)는 보스 문의 단계(steps)까지 있어야 문제를 다 보여 준다 — 방과 같은 방식으로 채운다.
  const escapeQuestionKey = `${escapeMapSeed}|${escapeRoom?.questionSet?.length || 0}|${escapeRoom?.language || "ko"}`;
  const escapeQuestions = useMemo(
    () =>
      hydrateDoorQuestions(escapeRoom?.questionSet || [], {
        seed: escapeRoom?.mapSeed || 1,
        language: escapeRoom?.language,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [escapeQuestionKey],
  );
  const escapeMap = useMemo(() => {
    if (!escapeRoom) return null;
    try {
      return buildEscapeMap(escapeRoom.mapSeed, escapeRoom.tierCounts || undefined);
    } catch {
      return null;
    }
    // 중계화면은 0.5초마다 다시 그리는 부모라서, 미로는 seed가 바뀔 때만 만든다(캔버스 깜박임 방지).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [escapeMapSeed, escapeTierKey]);

  // 2분할 집중 선수: 순위 상위 2명을 기본으로 잡고, 순위표에서 바꿀 수 있다.
  useEffect(() => {
    if (!escapeRoom) return;
    const ranked = rankEscapePlayers(escapeRoom.players || {}).map((row) => row.uid);
    setFocusUids((prev) => {
      const keep = prev.filter((uid) => ranked.includes(uid));
      if (keep.length >= 2) return keep.slice(0, 2);
      const add = ranked.filter((uid) => !keep.includes(uid)).slice(0, 2 - keep.length);
      return [...keep, ...add];
    });
  }, [escapeRoom]);

  const focusEscape = (uid) => {
    if (!uid) return;
    setFocusUids((prev) => {
      if (prev.includes(uid)) return prev;
      if (prev.length < 2) return [...prev, uid];
      return [prev[1], uid];
    });
  };

  // ── AI 캐스터(한·영) — 중계 데이터에서 핵심 순간을 잡아 실시간 아나운서 멘트를 낸다.
  //    방탈출은 선수 상태(문·오답·탈출), 대회 경기는 양 팀 스코어를 본다.
  const casterRows = useMemo(() => {
    if (selectedItem?.kind !== "escape" || !escapeRoom) return [];
    return rankEscapePlayers(escapeRoom.players || {});
  }, [selectedItem?.kind, escapeRoom]);
  const casterStatus =
    selectedItem?.kind === "escape"
      ? escapeRoom?.status || selectedItem?.status || ""
      : pickStatus(stageRoom?.status, liveActive?.status) || "";
  // 가장 뜨거운 콤보(3연속 이상) — 대회 경기 해설에 "4연속 정답!"을 넣기 위해 라이브 선수에서 고른다.
  const casterCombo = useMemo(() => {
    const players = liveActive?.players || [];
    let best = null;
    players.forEach((player) => {
      const combo = Number(player?.combo) || 0;
      if (combo < 3) return;
      if (!best || combo > best.combo) {
        best = { combo, comboName: player?.name || "", comboTeam: player?.team || "" };
      }
    });
    return best || {};
  }, [liveActive]);
  const casterMatch = (() => {
    if (selectedItem?.kind === "escape" || !stageRoom) return null;
    const livePlayers = liveActive?.players || [];
    // 2026-12-21 KHUN92: 캐스터가 읽는 스코어는 실시간 단일 기준(GameScore 합 + 상한 걸린 이번 판 점수).
    // 경기 종료 뒤에는 진행 점수를 빼고 GameScore 합계만 쓴다.
    const progressPlayers = casterStatus === "finished" ? [] : livePlayers;
    const red = teamLiveScore(scores || [], progressPlayers, "red");
    const blue = teamLiveScore(scores || [], progressPlayers, "blue");
    const rounds = livePlayers.map((player) => Number(player?.roundIndex) || 0).filter((value) => value > 0);
    const round = Math.max(Number(stageRoom.round_index) || 1, ...rounds);
    return {
      status: casterStatus,
      red,
      blue,
      round,
      winner: stageRoom.winner || "",
      redTeam: stageRoom.red_label || (stageRoom.red_names || [])[0] || "RED",
      blueTeam: stageRoom.blue_label || (stageRoom.blue_names || [])[0] || "BLUE",
      // #9: 결승 중계인지 캐스터가 알 수 있게 대회 단계 정보를 넘긴다.
      isFinal: isFinalStageOf({ match: activeMatch, room: stageRoom }),
      stageKey: activeMatch?.stage_key || "",
      matchKey: activeMatch?.match_key || "",
      roundLabel: activeMatch?.round_label || stageRoom.round_label || "",
      // 지금 가장 뜨거운 콤보 — LLM 해설이 "4연속 정답"을 말할 수 있게 넘긴다.
      ...casterCombo,
    };
  })();
  const caster = useAiCaster({
    mode: casterMode,
    roomKey: selectedItem ? `${selectedItem.kind}:${selectedItem.code || ""}` : "",
    rows: casterRows,
    status: casterStatus,
    match: casterMatch,
    // 시연 보드(DEMO)에서는 실제 경기가 없어도 캐스터가 진행 멘트를 내도록 한다.
    demo: !selectedItem && channel !== "escape",
    debug: CASTER_DEBUG || ["1", 1, true].includes(search?.castertest),
  });

  const changeCasterMode = (next) => {
    const value = normalizeCasterMode(next);
    const same = value === casterMode;
    setCasterMode(value);
    try {
      window.localStorage.setItem(CASTER_MODE_KEY, value);
    } catch {
      /* 저장 실패는 이번 세션에만 영향 */
    }
    // 켜는 클릭 안에서 오디오 잠금을 풀어야 이후 멘트가 소리로 나온다.
    if (value !== "off") {
      unlockCasterAudio();
      // 생존된 모드(새로고침으로 되살아나 조용한 상태)나 같은 언어를 다시 눌렀을 때도
      // "켜졌다"는 것이 바로 보이고 들리도록 고정 인사를 다시 낸다.
      if (same) caster.emit("hello", {});
    }
  };

  const switchChannel = (id) => {
    setChannel(id);
    setSelection("");
    setMobileOpen(false);
    setRoundFilter("");
    navigate({
      to: "/broadcast",
      search: { channel: id, tournament: id === "tournament" ? tournamentFilter : "" },
      replace: true,
    });
  };

  const selectItem = (item) => {
    if (!item?.enterable) return;
    autoKeyRef.current = ""; // 직접 고른 경기는 자동 전환하지 않는다
    setSelection(item.key);
    if (!isDesktop) setMobileOpen(true);
    navigate({
      to: "/broadcast",
      search: { channel, code: item.code || "", tournament: tournamentFilter || "" },
      replace: true,
    });
  };

  const clearTournament = () => {
    setTournamentFilter("");
    setRoundFilter("");
    setSelection("");
    navigate({ to: "/broadcast", search: { channel }, replace: true });
  };

  // 진행 중인 경기 자동 순환(10초) — 운영진이 16강 전체를 돌려 볼 때 쓴다.
  useEffect(() => {
    if (!autoRotate || channelItems.length < 2) return undefined;
    const timer = setInterval(() => {
      const liveOnes = channelItems.filter((item) => item.enterable && item.status === "live");
      if (liveOnes.length < 2) return;
      setSelection((current) => {
        const index = liveOnes.findIndex((item) => item.key === current);
        const next = liveOnes[(index + 1) % liveOnes.length];
        return next ? next.key : current;
      });
    }, 10000);
    return () => clearInterval(timer);
  }, [autoRotate, channelItems]);

  // 경기 결과 화면을 보고 있는 "자동 선택" 중이고 다른 경기가 LIVE 가 되면 그 경기로 자동 전환한다
  // (16강 → 8강 → 4강 → 결승을 손대지 않아도 따라간다). 직접 고른 경기는 건드리지 않는다.
  const autoFollowNext = (() => {
    if (!selectedItem || selectedItem.kind !== "match") return null;
    if (autoKeyRef.current !== selectedItem.key) return null;
    if (["live", "countdown"].includes(selectedItem.status)) return null;
    return (
      channelItems.find(
        (item) =>
          item.key !== selectedItem.key &&
          item.enterable &&
          item.kind === "match" &&
          ["live", "countdown"].includes(item.status),
      ) || null
    );
  })();
  const autoFollowKey = autoFollowNext?.key || "";
  const autoFollowCode = autoFollowNext?.code || "";
  useEffect(() => {
    if (!autoFollowKey) return undefined;
    // 결과 화면을 잠깐 보여 준 뒤 다음 경기로 넘어간다.
    const timer = setTimeout(() => {
      autoKeyRef.current = autoFollowKey;
      setSelection(autoFollowKey);
      navigate({
        to: "/broadcast",
        search: { channel, code: autoFollowCode, tournament: tournamentFilter || "" },
        replace: true,
      });
    }, 8000);
    return () => clearTimeout(timer);
  }, [autoFollowKey, autoFollowCode, channel, tournamentFilter, navigate]);

  const refresh = () => {
    reloadRooms();
    if (activeCode) reloadRoom();
    setNowTick(Date.now());
  };

  const channelDef = BROADCAST_CHANNELS.find((entry) => entry.id === channel) || BROADCAST_CHANNELS[0];
  const tournamentName = tournamentFilter ? tournamentById.get(tournamentFilter)?.name || "" : "";
  const activeIndex = channelItems.findIndex((item) => item.key === selection);

  const stepSelection = (delta) => {
    const pool = channelItems.filter((item) => item.enterable);
    if (!pool.length) return;
    const index = pool.findIndex((item) => item.key === selection);
    const next = pool[((index < 0 ? 0 : index + delta) + pool.length) % pool.length];
    if (next) selectItem(next);
  };

  const siteUrl = origin || "";

  // 대회 전용 링크(?channel=tournament&tournament=ID)로 들어왔는데 아직 진행 중인 경기가 없으면
  // 데모 미리보기 대신 그 대회의 시작 카운트다운 판을 보여 준다(경기가 시작되면 자동으로 라이브 중계로 전환).
  const waitingTournament =
    channel === "tournament" && tournamentFilter ? tournamentById.get(tournamentFilter) || null : null;
  const waitingBoard = !forceDemo && !selectedItem && Boolean(waitingTournament);

  // 보드 내용 — 방탈출은 좌우 2분할(게임 화면 + 지금 푸는 문제) 대형 화면, 나머지는 기존 16:9 에듀스포츠 보드.
  let boardContent = null;
  let boardNote = "";
  if (selectedItem?.kind === "escape") {
    if (escapeRoom) {
      boardContent = (
        <EscapeBroadcastBoard
          room={escapeRoom}
          map={escapeMap}
          questions={escapeQuestions}
          players={escapePlayers}
          focusUids={focusUids}
          onFocus={focusEscape}
          siteUrl={siteUrl}
          eventName={tournamentName || escapeRoom.title}
          config={data.config}
          soundOn={soundOn}
        />
      );
    } else {
      boardNote = "방탈출 방 정보를 불러오는 중…";
    }
  } else if (selectedItem && !stageRoom) {
    boardNote = "경기 정보를 불러오는 중…";
  } else if (channel === "escape" && !selectedItem) {
    boardContent = <EscapeWaitingBoard siteUrl={siteUrl} config={data.config} />;
  } else if (waitingBoard) {
    boardContent = <TournamentWaitingBoard tournament={waitingTournament} matches={scopedMatches} />;
  } else {
    if (!selectedItem) boardNote = "";
    boardContent = (
      <BroadcastBoundary resetKey={`${activeCode}:${liveActive?.status || stageRoom?.status || ""}`}>
        <BroadcastStage
          room={stageRoom}
          match={activeMatch}
          questionPending={stageQuestionBlank}
          scores={scores}
          scoresLoading={scoresLoading}
          config={data.config}
          questions={stageQuestions}
          tournaments={stageTournaments}
          live={stageLive}
          soundOn={soundOn}
        />
      </BroadcastBoundary>
    );
  }
  const isDemo = !selectedItem && !waitingBoard && channel !== "escape";

  // 방탈출 — 상태·인원을 보드와 같은 계산처(escapeRoster)에서 가져온다.
  // 상단 방 바·메인 보드·보드 아래 참가 바가 같은 숫자를 적도록.
  const escapeView = useMemo(() => {
    if (selectedItem?.kind !== "escape" || !escapeRoom) return null;
    const rows = escapeRosterRows({ room: escapeRoom, players: escapePlayers, map: escapeMap, now: nowTick });
    return {
      status: escapeRoomStatus(escapeRoom, nowTick),
      summary: escapeRosterSummary(rows),
      demo: Boolean(escapeRoom.demo),
    };
  }, [selectedItem?.kind, escapeRoom, escapePlayers, escapeMap, nowTick]);

  const itemStatus = escapeView?.status || selectedItem?.status;
  const statusText = selectedItem
    ? escapeView
      ? { live: "LIVE", countdown: tUi("카운트다운"), waiting: tUi("대기"), closed: tUi("종료") }[escapeView.status] || tUi("대기")
      : selectedItem.loading
        ? tUi("불러오는 중…")
        : selectedItem.statusLabel || { live: "LIVE", countdown: tUi("카운트다운"), waiting: tUi("대기"), finished: tUi("종료"), closed: tUi("종료") }[selectedItem.status] || tUi("대기")
    : waitingBoard
      ? tUi("시작 전")
      : tUi("미리보기");

  return (
    <div
      ref={shellRef}
      className={`fixed inset-0 z-50 flex flex-col overflow-hidden text-slate-100 ${fullscreen ? "bg-black" : "bg-[#050a18]"}`}
    >
      {fullscreen ? (
        <div className="relative flex min-h-0 flex-1 flex-col bg-black">
          <div className="relative min-h-0 flex-1">
            {boardContent ? <BoardFit>{boardContent}</BoardFit> : <BoardLoading text={boardNote} />}
          </div>
          <button
            type="button"
            onClick={exitFullscreen}
            className="absolute right-2 top-1.5 inline-flex items-center gap-1 rounded-md border border-amber-200/30 bg-black/70 px-2 py-1 font-display text-[10px] font-semibold tracking-[0.04em] text-amber-100/80 opacity-0 transition hover:opacity-100 focus-visible:opacity-100"
          >
            <X className="h-3 w-3" /> 송출 종료 · Esc
          </button>
        </div>
      ) : (
        <>
      <header className="flex min-h-14 shrink-0 flex-wrap items-center gap-x-2.5 gap-y-1 border-b border-amber-200/15 bg-[#04070f] px-3 py-1.5 sm:px-4">
        <Link
          to="/"
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-[12px] text-slate-300 transition hover:border-cyan-400/40 hover:text-white"
        >
          <Home className="h-4 w-4" /> <span className="hidden sm:inline">로비</span>
        </Link>
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-rose-400/35 bg-rose-500/15">
          <Radio className="h-4 w-4 text-rose-300" />
        </span>
        <div className="min-w-0">
          <p className="font-display text-[14px] font-bold leading-tight tracking-[0.1em] text-white">
            중계 센터 <span className="hidden text-[11px] font-semibold text-rose-300 sm:inline">BROADCAST</span>
          </p>
          <p className="truncate text-[10.5px] leading-tight text-slate-400">
            <span>{tUi("대회 · 방탈출 · 연습경기 통합 중계")}</span>{" "}
            <span>{isAdmin ? tUi("· 운영진 전체 보기") : tUi("· 공개 경기")}</span>
          </p>
        </div>

        <div className="ml-auto flex shrink-0 items-center gap-1.5 whitespace-nowrap">
          <button
            type="button"
            onClick={enterFullscreen}
            title="왼쪽 레일과 브라우저 크롬을 숨기고 16:9 방송 보드만 화면에 꽉 채웁니다 (Esc로 복귀)"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-amber-200/45 bg-gradient-to-b from-amber-200/25 to-amber-500/10 px-2.5 py-1.5 font-display text-[11.5px] font-bold tracking-[0.02em] text-amber-100 shadow-[0_0_26px_-12px_rgba(246,222,148,0.95)] transition hover:border-amber-200/80 hover:from-amber-200/35 hover:text-white sm:px-3"
          >
            <MonitorPlay className="h-4 w-4" />
            <span className="hidden sm:inline">📺 풀스크린 송출</span>
            <span className="sm:hidden">📺 송출</span>
          </button>
          <span className="hidden items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 font-display text-[11px] text-slate-300 md:inline-flex">
            {isDemo ? (
              <>
                <span className="h-1.5 w-1.5 rounded-full bg-amber-300" />
                DEMO <span className="font-bold text-amber-200">시연</span>
              </>
            ) : waitingBoard ? (
              <>
                <span className="h-1.5 w-1.5 rounded-full bg-amber-300" />
                대회 <span className="font-bold text-amber-200">시작 전</span>
              </>
            ) : (
              <>
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-rose-500" />
                LIVE <span className="font-bold text-rose-200">{counts.live}</span>
              </>
            )}
          </span>
          {isAdmin && (
            <Link
              to="/admin/broadcast"
              className="hidden items-center gap-1.5 rounded-lg border border-violet-400/30 bg-violet-500/10 px-2.5 py-1.5 text-[11px] text-violet-100 transition hover:bg-violet-500/20 lg:inline-flex"
            >
              <MonitorPlay className="h-3.5 w-3.5" /> 방송 제어
            </Link>
          )}
          <button
            type="button"
            onClick={toggleSound}
            className="hidden h-9 items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 font-display text-[11px] text-slate-300 transition hover:border-amber-400/40 hover:text-white sm:inline-flex"
          >
            {soundOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            {soundOn ? (audioReady ? "효과음" : "효과음 · 클릭") : "음소거"}
          </button>
          {/* AI 캐스터 — 캐스터 없이 / 한국어 / 영어 (효과음 버튼 바로 옆) */}
          <CasterModeSwitch
            mode={casterMode}
            onChange={changeCasterMode}
            caption={caster.caption}
            speaking={caster.speaking}
            source={caster.source}
            llm={caster.llm}
            needsTap={caster.needsTap}
            onRetry={() => {
              // 소리 잠금 해제 + 안내 내리기 + 인사말 재발화를 한 번에(캐스터 훅의 retry).
              unlockCasterAudio();
              caster.retry();
            }}
          />
          <button
            type="button"
            onClick={refresh}
            aria-label="새로고침"
            className="hidden h-9 w-9 shrink-0 place-items-center rounded-lg border border-white/10 bg-white/[0.04] text-slate-300 transition hover:border-cyan-400/40 hover:text-white sm:grid"
          >
            <RotateCw className="h-4 w-4" />
          </button>
        </div>
      </header>

      <div className="relative flex min-h-0 flex-1">
        {isDesktop && railOpen && (
          <BroadcastChannelRail
            channel={channel}
            onChannel={switchChannel}
            counts={counts}
            sections={sections}
            selectionKey={selection}
            onSelect={selectItem}
            isAdmin={isAdmin}
            showAll={showAll}
            onToggleAll={setShowAll}
            rounds={roundOptions}
            roundFilter={roundFilter}
            onRound={(value) => {
              setRoundFilter(value);
              setSelection("");
            }}
            tournamentName={tournamentName}
            onClearTournament={clearTournament}
            onCollapse={() => setRailOpen(false)}
            loading={(roomsLoading && !lobbyReady) || (channel === "escape" ? escapeLoading : matchesLoading && !matches.length)}
          />
        )}

        {/* 방 목록을 접었을 때 — 흐름 안의 얇은 세로 띠로 다시 펼친다.
            (예전에는 absolute 로 보드 위에 떠 있어 보기 A/B·문제 안내를 가렸다 — 2026-12-18 재검수)
            레이아웃 칸을 따로 차지하므로 16:9 보드·문제 영역과 겹치지 않는다. */}
        {isDesktop && !railOpen && (
          <div className="relative z-20 flex w-8 shrink-0 flex-col items-center justify-center border-r border-white/10 bg-[#070d20]">
            <button
              type="button"
              onClick={() => setRailOpen(true)}
              title="방 목록 펼치기"
              aria-label="방 목록 펼치기"
              className="inline-flex h-28 w-7 flex-col items-center justify-center gap-1 rounded-md border border-cyan-400/40 bg-cyan-400/[0.06] font-display text-[10.5px] font-semibold text-cyan-100 transition hover:border-cyan-300 hover:bg-cyan-400/15"
            >
              <ChevronRight className="h-3.5 w-3.5" />
              <span className="[writing-mode:vertical-rl] tracking-[0.16em]">방 목록</span>
            </button>
          </div>
        )}

        <main className="flex min-w-0 flex-1 flex-col">
          {/* 보드 위 얇은 상태 바 — 채널·경기·라운드·다음 경기 */}
          <div className="flex h-11 shrink-0 items-center gap-2 border-b border-white/10 bg-[#070d20] px-2.5">
            <span className="shrink-0 rounded-md border border-cyan-400/35 bg-cyan-400/10 px-2 py-0.5 font-display text-[10px] font-semibold tracking-[0.14em] text-cyan-200">
              {tUi(channelDef.label)}
            </span>
            <p data-no-i18n className="min-w-0 truncate text-[12px] font-semibold text-white">
              {selectedItem?.title || (waitingBoard ? waitingTournament?.name || tournamentName : tUi("16:9 통합 중계 프리뷰"))}
            </p>
            {selectedItem?.badge && (
              <span className="hidden shrink-0 rounded border border-white/10 bg-white/[0.03] px-1.5 py-0.5 font-display text-[10px] text-slate-400 sm:inline">
                {selectedItem.badge}
              </span>
            )}
            <StatusPill status={itemStatus || "waiting"} label={statusText} />
            {isDemo && (
              <span className="hidden shrink-0 rounded-full border border-amber-400/40 bg-amber-400/10 px-2 py-0.5 font-display text-[10px] font-bold text-amber-200 sm:inline-block">
                {tUi("DEMO 미리보기")}
              </span>
            )}

            <div className="ml-auto flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => stepSelection(-1)}
                aria-label="이전 경기"
                className="grid h-7 w-7 place-items-center rounded-md border border-white/10 text-slate-300 transition hover:border-cyan-400/40 hover:text-white"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="min-w-[44px] text-center font-display text-[10px] tabular-nums text-slate-400">
                {activeIndex >= 0 ? `${activeIndex + 1} / ${channelItems.length}` : `- / ${channelItems.length}`}
              </span>
              <button
                type="button"
                onClick={() => stepSelection(1)}
                aria-label="다음 경기"
                className="grid h-7 w-7 place-items-center rounded-md border border-white/10 text-slate-300 transition hover:border-cyan-400/40 hover:text-white"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
              <label className="ml-1 hidden cursor-pointer items-center gap-1.5 rounded-md border border-white/10 bg-white/[0.03] px-2 py-1 text-[10.5px] text-slate-300 lg:inline-flex">
                <input type="checkbox" checked={autoRotate} onChange={(event) => setAutoRotate(event.target.checked)} className="h-3 w-3 accent-cyan-400" />
                {tUi("자동 순환 10초")}
              </label>
            </div>
          </div>

          {/* 데스크톱 보드 */}
          {isDesktop && (
          <div className="flex min-h-0 flex-1 overflow-hidden p-3 lg:flex-col">
            <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#050a18]">
              {boardContent ? <BoardFit>{boardContent}</BoardFit> : <BoardLoading text={boardNote} />}
            </div>
            <div className="mt-2 flex shrink-0 flex-wrap items-center gap-2 text-[11px] text-slate-500">
              <span className="inline-flex items-center gap-1">
                <Users className="h-3.5 w-3.5" />{" "}
                {escapeView
                  ? tUi(`전체 ${escapeView.summary.total}명 참가${escapeView.demo ? " (가상 주자)" : ""}`)
                  : selectedItem?.subtitle || tUi("관중 공개 중계")}
              </span>
              {selectedItem?.code && <span className="font-display tracking-[0.12em]">CODE {selectedItem.code}</span>}
              {selectedItem?.kind === "match" && (
                <Link
                  to="/tournaments/$tournamentId"
                  params={{ tournamentId: selectedItem.match.tournament_id }}
                  className="ml-auto inline-flex items-center gap-1 text-cyan-300 transition hover:text-cyan-200"
                >
                  <Trophy className="h-3.5 w-3.5" /> {tUi("대진표에서 보기")}
                </Link>
              )}
              {selectedItem?.kind === "escape" && (
                <Link
                  to="/escape/room/$code"
                  params={{ code: selectedItem.code }}
                  className="ml-auto inline-flex items-center gap-1 text-cyan-300 transition hover:text-cyan-200"
                >
                  <Castle className="h-3.5 w-3.5" /> {tUi("방탈출 방 입장")}
                </Link>
              )}
              {selectedItem?.kind === "room" && (
                <Link
                  to="/rooms/$code"
                  params={{ code: selectedItem.code }}
                  className="ml-auto inline-flex items-center gap-1 text-cyan-300 transition hover:text-cyan-200"
                >
                  <ArrowRight className="h-3.5 w-3.5" /> {tUi("매치룸으로 이동")}
                </Link>
              )}
            </div>
          </div>
          )}

          {/* 모바일 — 채널 탭 + 경기 목록 */}
          {!isDesktop && (
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="no-scrollbar flex shrink-0 gap-1.5 overflow-x-auto border-b border-white/10 bg-[#070d20] px-2.5 py-2">
              {BROADCAST_CHANNELS.map((entry) => {
                const Icon = entry.icon;
                const active = channel === entry.id;
                return (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => switchChannel(entry.id)}
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11.5px] font-semibold transition ${
                      active ? "border-cyan-400/70 bg-cyan-400/12 text-cyan-100" : "border-white/10 bg-white/[0.03] text-slate-400"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" /> {tUi(entry.label)}
                    {counts[entry.id] > 0 && <span className="rounded-full bg-white/10 px-1 font-display text-[9px] text-slate-200">{counts[entry.id]}</span>}
                  </button>
                );
              })}
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
              {isAdmin && (
                <label className="mb-2 flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-violet-400/25 bg-violet-500/10 px-2.5 py-2 text-[11px] text-violet-100">
                  <span>운영진 전체 보기 (대기·종료 포함)</span>
                  <input type="checkbox" checked={Boolean(showAll)} onChange={(event) => setShowAll(event.target.checked)} className="h-3.5 w-3.5 accent-violet-400" />
                </label>
              )}
              {adhocListCard && (
                <div className="mb-3">
                  <p className="mb-1.5 font-display text-[10px] font-semibold uppercase tracking-[0.18em] text-cyan-200/80">
                    {tUi("직접 선택한 방")}
                  </p>
                  <button
                    type="button"
                    onClick={() => selectItem(adhocListCard)}
                    className={`w-full rounded-xl border px-3 py-2.5 text-left transition ${
                      selection === adhocListCard.key ? "border-cyan-400/70 bg-cyan-400/10" : "border-white/10 bg-white/[0.03]"
                    } ${adhocListCard.enterable ? "" : "opacity-60"}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <StatusPill status={adhocListCard.status} label={adhocListCard.statusLabel} />
                      <span className="truncate font-display text-[10px] text-slate-500">{adhocListCard.badge}</span>
                    </div>
                    <p data-no-i18n className="mt-1 truncate text-[14px] font-bold text-white">{adhocListCard.title}</p>
                    <div className="mt-0.5 flex items-center justify-between gap-2">
                      <p data-no-i18n className="min-w-0 truncate text-[11px] text-slate-400">{adhocListCard.subtitle}</p>
                      {adhocListCard.score && <span className="shrink-0 font-display text-[13px] font-bold tabular-nums text-white">{adhocListCard.score}</span>}
                    </div>
                  </button>
                </div>
              )}
              {sections.map((section) =>
                section.items.length === 0 ? null : (
                  <div key={section.id} className="mb-3">
                    <p className="mb-1.5 font-display text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400">
                      {tUi(section.label)} · {section.items.length}
                    </p>
                    <div className="space-y-1.5">
                      {section.items.map((item) => (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => selectItem(item)}
                          className={`w-full rounded-xl border px-3 py-2.5 text-left transition ${
                            selection === item.key ? "border-cyan-400/70 bg-cyan-400/10" : "border-white/10 bg-white/[0.03]"
                          } ${item.enterable ? "" : "opacity-60"}`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <StatusPill status={item.status} label={item.statusLabel} />
                            <span className="truncate font-display text-[10px] text-slate-500">{item.badge}</span>
                          </div>
                          <p data-no-i18n className="mt-1 truncate text-[14px] font-bold text-white">{item.title}</p>
                          <div className="mt-0.5 flex items-center justify-between gap-2">
                            <p data-no-i18n className="min-w-0 truncate text-[11px] text-slate-400">{item.subtitle}</p>
                            {item.score && <span className="shrink-0 font-display text-[13px] font-bold tabular-nums text-white">{item.score}</span>}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                ),
              )}
              {!adhocListCard && sections.every((section) => section.items.length === 0) && (
                <div className="mt-10 rounded-2xl border border-white/10 bg-white/[0.02] px-5 py-10 text-center">
                  <Radio className="mx-auto h-7 w-7 text-cyan-300/70" />
                  <p className="mt-3 text-[14px] font-semibold text-white">
                    {waitingBoard ? tUi("아직 경기가 시작되지 않았습니다") : tUi("지금 중계할 경기가 없습니다")}
                  </p>
                  <p className="mt-1 text-[12px] leading-relaxed text-slate-400">
                    {waitingBoard
                      ? "16:9 시작 카운트다운 판을 보세요 · 경기가 시작되면 자동으로 라이브 중계로 바뀝니다."
                      : "대회·방탈출·연습경기 방이 열리면 실시간으로 여기에 나타납니다."}
                  </p>
                  <button
                    type="button"
                    onClick={() => setMobileOpen(true)}
                    className="mt-4 inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/40 bg-cyan-400/12 px-4 py-2 text-[12px] font-semibold text-cyan-100"
                  >
                    <MonitorPlay className="h-4 w-4" /> {waitingBoard ? tUi("16:9 시작 카운트다운 보기") : tUi("16:9 데모 중계 미리보기")}
                  </button>
                </div>
              )}
            </div>
          </div>
          )}
        </main>
      </div>

      {/* 모바일 전체화면 보드 */}
      {!isDesktop && mobileOpen && (
        <div className="fixed inset-0 z-[60] flex flex-col bg-[#060b1e] text-slate-100">
          <div className="flex h-12 shrink-0 items-center gap-2 border-b border-white/10 px-2.5">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-[12px] text-slate-300"
            >
              <ArrowLeft className="h-4 w-4" /> 목록
            </button>
            <p data-no-i18n className="min-w-0 flex-1 truncate text-[12px] font-semibold text-white">
              {selectedItem?.title || (waitingBoard ? waitingTournament?.name || tournamentName : "통합 중계")}
            </p>
            <button
              type="button"
              onClick={() => stepSelection(-1)}
              aria-label="이전 경기"
              className="grid h-8 w-8 shrink-0 place-items-center rounded-md border border-white/10 text-slate-300"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => stepSelection(1)}
              aria-label="다음 경기"
              className="grid h-8 w-8 shrink-0 place-items-center rounded-md border border-white/10 text-slate-300"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          <div className="w-full shrink-0 border-b border-white/10 bg-black/40" style={{ aspectRatio: "16 / 9" }}>
            {boardContent ? <BoardFit fit="width">{boardContent}</BoardFit> : <BoardLoading text={boardNote} />}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-3">
            <div className="flex items-center gap-2">
              <StatusPill status={itemStatus || "waiting"} label={statusText} />
              {selectedItem?.badge && <span className="truncate font-display text-[10px] text-slate-500">{selectedItem.badge}</span>}
            </div>
            <p data-no-i18n className="mt-2 text-[14px] font-semibold text-white">{selectedItem?.title || (waitingBoard ? waitingTournament?.name || tournamentName : "16:9 통합 중계 프리뷰")}</p>
            <p data-no-i18n className="mt-1 text-[12px] leading-relaxed text-slate-400">{selectedItem?.subtitle || (waitingBoard ? tUi("16:9 시작 카운트다운 · 시작되면 자동으로 라이브 중계로 바뀝니다.") : tUi("경기를 고르면 이 화면에서 16:9 중계로 전환됩니다."))}</p>
            <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
              모바일에서는 16:9 보드를 화면 폭에 맞춰 축소해 보여 줍니다. 가로로 돌리면 더 크게 볼 수 있습니다.
            </p>
            {isDemo && (
              <p className="mt-2 rounded-lg border border-amber-400/30 bg-amber-400/10 px-2.5 py-2 text-[11px] text-amber-100">
                지금은 진행 중인 경기가 없어 데모 보드를 보여 주고 있습니다.
              </p>
            )}
            {channelItems.length > 1 && (
              <div className="mt-4">
                <p className="mb-1.5 font-display text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400">
                  다른 중계 · {channelItems.length}
                </p>
                <div className="space-y-1.5">
                  {channelItems.filter((item) => item.key !== selection).slice(0, 6).map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => selectItem(item)}
                      className="w-full rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-left"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <StatusPill status={item.status} label={item.statusLabel} />
                        <span className="truncate font-display text-[10px] text-slate-500">{item.badge}</span>
                      </div>
                      <p data-no-i18n className="mt-1 truncate text-[13px] font-semibold text-white">{item.title}</p>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
}

// 1920x1080 보드를 잘림·스크롤 없이 영역에 맞춰 축소한다(transform만 사용).
// 2026-12-31 (뮤즈 재검수 #3): 가운데 정렬을 translate(-50%,-50%) 대신 계산된 left/top(항상 ≥ 0)으로 한다.
// 컨테이너가 보드보다 좁아지면(반올림 오차 포함) 좌표가 음수로 밀려 좌측이 잘리던 여지를 없앴다 —
// scale 은 아래로 내림, 실제 그려지는 폭은 컨테이너 이하로 자른다(computeBoardFit).
function BoardFit({ children, fit = "contain" }) {
  const ref = useRef(null);
  const [box, setBox] = useState({ width: 0, height: 0 });

  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return undefined;
    const calc = () => {
      const rect = node.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      setBox((prev) => (prev.width === rect.width && prev.height === rect.height ? prev : { width: rect.width, height: rect.height }));
    };
    calc();
    const observer = new ResizeObserver(calc);
    observer.observe(node);
    window.addEventListener("resize", calc);
    // 웹폰트가 늦게 도착해 줄바꿈·높이가 바뀌면 다시 맞춘다.
    try {
      document.fonts?.ready?.then(calc).catch(() => {});
    } catch {
      /* 폰트 API 없는 환경은 무시 */
    }
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", calc);
    };
  }, [fit]);

  const fitInfo = computeBoardFit({ width: box.width, height: box.height, fit });
  return (
    <div ref={ref} data-testid="board-fit" className="relative h-full w-full overflow-hidden">
      <div
        data-testid="board-fit-frame"
        data-scale={fitInfo ? fitInfo.scale : ""}
        className="absolute"
        style={
          fitInfo
            ? {
                left: `${fitInfo.left}px`,
                top: `${fitInfo.top}px`,
                width: BOARD_W,
                height: BOARD_H,
                transform: `scale(${fitInfo.scale})`,
                transformOrigin: "top left",
              }
            : { left: 0, top: 0, width: BOARD_W, height: BOARD_H, transform: "scale(0.5)", transformOrigin: "top left", visibility: "hidden" }
        }
      >
        {children}
      </div>
    </div>
  );
}

// 방탈출 채널에 진행 중인 방이 없을 때의 16:9 대기 보드 — 빈 검은 화면 대신 안내를 그린다.
function EscapeWaitingBoard({ siteUrl = "", config = null }) {
  const [lang, setLang] = useTickerLang();
  const lines = useEscapeFeed({ rows: [], lang, eventName: "BATTLELINGO 방탈출 챔피언십" });
  const qrSrc = siteUrl
    ? `https://api.qrserver.com/v1/create-qr-code/?size=240x240&bgcolor=ffffff&color=050a1c&ecc=M&data=${encodeURIComponent(siteUrl)}`
    : "";

  return (
    <div translate="no" className="notranslate bt-navy relative flex h-[1080px] w-[1920px] flex-col gap-3 overflow-hidden p-3 text-slate-100">
      <div className="pointer-events-none absolute -left-32 top-0 h-[720px] w-[860px] bg-[radial-gradient(circle_at_top_left,rgba(8,145,178,0.22),transparent_66%)]" />
      <div className="pointer-events-none absolute -right-32 top-0 h-[720px] w-[860px] bg-[radial-gradient(circle_at_top_right,rgba(109,40,217,0.2),transparent_66%)]" />
      <div className="pointer-events-none absolute inset-0 opacity-[0.09] arena-grid" />

      <header className="bt-gold relative flex h-[72px] shrink-0 items-center gap-3 overflow-hidden px-5">
        <div className="pointer-events-none absolute inset-x-16 top-0 h-px bg-gradient-to-r from-transparent via-amber-100/60 to-transparent" />
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-amber-200/60 bg-[radial-gradient(circle_at_35%_28%,#fdf3c8,#c9a250_52%,#6d5218)] font-display text-[17px] font-black text-[#0a0f1e] shadow-[0_0_30px_-8px_rgba(246,222,148,0.95)]">
          BL
        </span>
        <div>
          <p className="font-display text-[24px] font-black leading-none tracking-[0.08em] gold-text">BATTLELINGO</p>
          <p className="mt-1 text-[10px] uppercase leading-none tracking-[0.3em] text-amber-100/60">Escape Championship</p>
        </div>
        <div className="ml-2 flex items-center gap-3 rounded-full border border-amber-200/25 bg-black/35 px-5 py-2 shadow-[inset_0_1px_0_rgba(255,241,196,0.12)]">
          <span className="font-display text-[14px] font-semibold text-slate-300">25문항 방탈출</span>
          <span className="h-4 w-px bg-amber-200/25" />
          <span className="font-display text-[14px] font-semibold text-slate-300">미로 레이스</span>
          <span className="h-4 w-px bg-amber-200/25" />
          <span className="font-display text-[14px] font-bold text-white">ESCAPE 25</span>
        </div>

        <span className="ml-auto inline-flex items-center gap-2 rounded-full border border-amber-200/25 bg-black/35 px-4 py-1.5 font-display text-[14px] text-slate-200">
          <Castle className="h-4 w-4 text-amber-200" /> ESCAPE 25
        </span>
      </header>

      <div className="relative flex min-h-0 flex-1 items-center justify-center">
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[46%] bt-floor opacity-40" />
        <div className="bt-gold relative flex max-w-[1400px] items-center gap-12 overflow-hidden px-14 py-16">
          <span aria-hidden="true" className="pointer-events-none absolute -right-6 top-1/2 -translate-y-1/2 font-display text-[260px] font-black leading-none text-white/[0.03]">
            25
          </span>
          <div className="pointer-events-none absolute inset-0 bt-stage" />
          <div className="relative grid h-[220px] w-[220px] shrink-0 place-items-center rounded-3xl border border-amber-200/40 bg-amber-200/10">
            <Castle className="h-[110px] w-[110px] text-amber-200" />
          </div>
          <div className="relative min-w-0">
            <p className="font-display text-[12px] uppercase tracking-[0.3em] text-amber-200/80">Escape Broadcast</p>
            <h1 className="mt-2 text-[44px] font-black leading-tight text-white">방탈출 대회 중계 대기 중</h1>
            <p className="mt-4 text-[19px] leading-relaxed text-slate-300">
              방탈출 방이 시작되면 이 화면이 <b className="text-amber-200">좌우 2분할 대회 화면</b>으로 바뀝니다.
              <br />
              왼쪽에는 선수들이 달리는 미로, 오른쪽에는 선택한 선수가 지금 푸는 문제가 실시간으로 뜽니다.
            </p>
            <div className="mt-5 flex flex-wrap gap-2 text-[15px] text-slate-300">
              {["실시간 방", "좌우 2분할 화면", "지금 푸는 문제", "스폰서 배너", "실시간 순위", "문 등급 · 페널티"].map((label) => (
                <span key={label} className="rounded-full border border-amber-200/25 bg-white/[0.04] px-3 py-1">
                  {label}
                </span>
              ))}
            </div>
          </div>
          <div className="relative shrink-0 text-center">
            {qrSrc ? (
              <img src={qrSrc} alt="배틀링고 접속 QR" className="h-[190px] w-[190px] rounded-xl border border-amber-200/40 bg-white p-2" />
            ) : (
              <span className="grid h-[190px] w-[190px] place-items-center rounded-xl border border-amber-200/40 text-slate-600">
                <QrCode className="h-12 w-12" />
              </span>
            )}
            <p className="mt-2 text-[15px] font-semibold text-white">관중 참여 QR</p>
            <p className="text-[13px] text-slate-400">방탈출 대회 바로 입장</p>
          </div>
        </div>
      </div>

      <BroadcastSponsorBar config={config} sponsorText="BATTLELINGO 방탈출 챔피언십 · ESCAPE 25" />

      <BroadcastTicker lines={lines} lang={lang} onLang={setLang} program="BATTLELINGO 방탈출 챔피언십" next="ESCAPE 25" />
    </div>
  );
}

// 2026.12.21 (월) 23:00 KST — 대회 시작 카운트다운 판(16:9)에 쓰는 고정 표기.
function kstBoardLabel(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const get = (type) => parts.find((part) => part.type === type)?.value || "";
  return `${get("year")}.${get("month")}.${get("day")} (${get("weekday")}) ${get("hour")}:${get("minute")} KST`;
}

function WaitingDigit({ value, label }) {
  return (
    <div className="min-w-[150px] rounded-2xl border border-amber-200/30 bg-black/45 px-5 py-4 text-center shadow-[inset_0_1px_0_rgba(255,241,196,0.12)]">
      <p className="font-display text-[104px] font-black leading-none tabular-nums text-white">{value}</p>
      <p className="mt-2 font-display text-[15px] uppercase tracking-[0.3em] text-amber-200/70">{label}</p>
    </div>
  );
}

// 대회 전용 중계 링크(?channel=tournament&tournament=ID)로 들어왔는데 아직 진행 중인 경기가 없을 때 보여 주는
// 시작 전 카운트다운 판. 경기가 LIVE 가 되면 BroadcastHub 가 자동으로 라이브 중계 보드로 바꾼다.
function TournamentWaitingBoard({ tournament, matches = [] }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const startsMs = Date.parse(tournament?.starts_at || "");
  const startValid = Number.isFinite(startsMs);
  const openMs = startValid ? startsMs - 10 * 60000 : 0;
  const started = startValid && now >= startsMs;
  const doorsOpen = startValid && now >= openMs;
  const diff = startValid ? Math.max(0, startsMs - now) : 0;
  const total = Math.floor(diff / 1000);
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const pad = (n) => String(n).padStart(2, "0");
  const r16 = matches
    .filter((m) => m.tournament_id === tournament?.id && m.stage_key === "R16")
    .sort((a, b) => String(a.match_key || "").localeCompare(String(b.match_key || "")));
  const relayCount = (tournament?.relay_games || []).length || 5;
  const teamCount = Number(tournament?.size) || Number(tournament?.team_capacity) || 0;
  const perGame = Number(tournament?.questions_per_game) || 5;
  const openLabel = startValid ? kstBoardLabel(new Date(startsMs - 10 * 60000).toISOString()) : "";
  const modeLabel = String(tournament?.mode || "").toUpperCase();

  return (
    <div translate="no" className="notranslate bt-navy relative flex h-[1080px] w-[1920px] flex-col gap-5 overflow-hidden p-12 text-slate-100">
      <div className="pointer-events-none absolute -left-32 top-0 h-[720px] w-[860px] bg-[radial-gradient(circle_at_top_left,rgba(190,18,60,0.22),transparent_66%)]" />
      <div className="pointer-events-none absolute -right-32 top-0 h-[720px] w-[860px] bg-[radial-gradient(circle_at_top_right,rgba(29,78,216,0.22),transparent_66%)]" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[420px] bg-[radial-gradient(ellipse_at_50%_120%,rgba(246,222,148,0.14),transparent_68%)]" />
      <div className="pointer-events-none absolute inset-0 opacity-[0.09] arena-grid" />

      <header className="bt-gold relative flex h-[84px] shrink-0 items-center gap-4 overflow-hidden px-6">
        <div className="pointer-events-none absolute inset-x-16 top-0 h-px bg-gradient-to-r from-transparent via-amber-100/60 to-transparent" />
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full border border-amber-200/60 bg-[radial-gradient(circle_at_35%_28%,#fdf3c8,#c9a250_52%,#6d5218)] font-display text-[18px] font-black text-[#0a0f1e] shadow-[0_0_30px_-8px_rgba(246,222,148,0.95)]">
          BL
        </span>
        <div>
          <p className="font-display text-[26px] font-black leading-none tracking-[0.08em] gold-text">BATTLELINGO</p>
          <p className="mt-1 text-[11px] uppercase leading-none tracking-[0.3em] text-amber-100/60">Korean Language World Cup</p>
        </div>
        <div className="ml-3 flex items-center gap-3 rounded-full border border-amber-200/25 bg-black/35 px-5 py-2">
          <span className="font-display text-[15px] font-semibold text-slate-300">{modeLabel} 팀전</span>
          <span className="h-4 w-px bg-amber-200/25" />
          <span className="font-display text-[15px] font-semibold text-slate-300">{relayCount}게임 릴레이</span>
          <span className="h-4 w-px bg-amber-200/25" />
          <span className="font-display text-[15px] font-bold text-white">{teamCount}팀</span>
        </div>
        <span className="ml-auto inline-flex items-center gap-2 rounded-full border border-amber-200/40 bg-amber-200/10 px-5 py-2 font-display text-[17px] font-bold text-amber-100">
          <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-amber-300" />
          {started ? "곧 경기 시작" : doorsOpen ? "선수 입장 중 · 곧 시작" : "대회 시작 전"}
        </span>
      </header>

      <section className="bt-gold relative flex min-h-0 flex-1 flex-col items-center justify-center overflow-hidden px-10 py-6 text-center">
        <div className="pointer-events-none absolute inset-0 bt-stage" />
        <p className="relative font-display text-[17px] uppercase tracking-[0.36em] text-amber-200/80">Tournament Countdown</p>
        <h1 className="relative mt-3 max-w-[1650px] text-[54px] font-black leading-tight text-white">{tournament?.name || "BATTLE LINGO"}</h1>
        <p className="relative mt-3 text-[21px] text-slate-300">
          {teamCount}팀 · {modeLabel} 팀전 · {relayCount}게임 릴레이 · 게임당 {perGame}문제 · 한국어
        </p>

        {startValid ? (
          <>
            <p className="relative mt-8 font-display text-[26px] font-bold text-amber-200">
              {started ? "선수 준비를 기다리는 중" : `${kstBoardLabel(tournament.starts_at)} 시작까지`}
            </p>
            <div className="relative mt-4 flex items-end gap-4">
              {days > 0 && <WaitingDigit value={pad(days)} label="일" />}
              <WaitingDigit value={pad(hours)} label="시간" />
              <span className="pb-10 font-display text-[72px] font-black leading-none text-amber-200/50">:</span>
              <WaitingDigit value={pad(minutes)} label="분" />
              <span className="pb-10 font-display text-[72px] font-black leading-none text-amber-200/50">:</span>
              <WaitingDigit value={pad(seconds)} label="초" />
            </div>
            <p className="relative mt-5 text-[21px] font-semibold text-white">
              대회 시작 {kstBoardLabel(tournament.starts_at)} · 방 열림 {openLabel}
            </p>
            <p className="relative mt-1.5 text-[17px] text-slate-400">
              {started
                ? "선수들이 방에서 [준비]를 누르면 경기가 시작됩니다 · 경기가 시작되면 이 화면이 자동으로 라이브 중계로 바뀝니다."
                : doorsOpen
                  ? "10분 전 입장 시간입니다 · 선수 입장 → [준비] → 자동 시작 · 경기가 시작되면 이 화면이 자동으로 라이브 중계로 바뀝니다."
                  : "방은 시작 10분 전에 자동으로 열립니다 · 경기가 시작되면 이 화면이 자동으로 라이브 중계로 바뀝니다."}
            </p>
          </>
        ) : (
          <p className="relative mt-8 text-[24px] text-slate-300">대회 시작 시각은 운영진이 공지합니다.</p>
        )}
      </section>

      {r16.length > 0 && (
        <section className="relative shrink-0">
          <p className="mb-2 font-display text-[13px] uppercase tracking-[0.26em] text-amber-200/70">Round of 16 · 16강 {r16.length}경기</p>
          <div className="grid grid-cols-4 gap-2.5">
            {r16.map((m) => (
              <div key={m.id || m.match_key} className="bt-gold-soft px-4 py-2.5">
                <p className="font-display text-[11px] tracking-[0.16em] text-amber-200/75">
                  {m.round_label || "16강"} · {m.match_key}
                </p>
                <p data-no-i18n className="mt-1 truncate text-[18px] font-semibold text-white">
                  {m.team_a || "TBD"} <span className="text-slate-500">vs</span> {m.team_b || "TBD"}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function BoardLoading({ text = "중계 화면을 준비하는 중…" }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 text-slate-500">
      <Loader2 className="h-5 w-5 animate-spin text-cyan-300" />
      <p className="text-[13px]">{text || "중계 화면을 준비하는 중…"}</p>
    </div>
  );
}

// ---------------------------------------------------------------- 1,000명 시뮬레이션 경기 중계
// 대진표의 "이 경기 중계 보기"가 넘긴 경기 하나를 기존 16:9 중계 보드 그대로 재생한다(녹화용).
function SimBroadcastScreen({ leagueId, matchKey, questions, config }) {
  const [record, setRecord] = useState(null);
  const [loading, setLoading] = useState(true);
  const [elapsed, setElapsed] = useState(0);
  const [speed, setSpeed] = useState(1);
  const [replayKey, setReplayKey] = useState(0);
  const [soundOn, setSoundOn] = useState(true);
  const [resultOpen, setResultOpen] = useState(false);
  const wrapRef = useRef(null);
  // 2026-12-31 (뮤즈 재검수 #3): 시뮬 중계 보드도 같은 맞춤 계산(computeBoardFit)으로 — 좌우 잘림 0px.
  const [simBox, setSimBox] = useState({ width: 0, height: 0 });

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
      if (width > 0 && height > 0) setSimBox((prev) => (prev.width === width && prev.height === height ? prev : { width, height }));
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

  // 재생이 끝나면 승패 점수판을 한 번 띄운다(누가 WIN / LOSE인지 + 팡파레).
  const finished = Boolean(frame?.meta?.finished);
  useEffect(() => {
    if (finished) setResultOpen(true);
  }, [finished, matchKey, replayKey]);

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
          {finished && match && (
            <button
              type="button"
              onClick={() => setResultOpen(true)}
              className="shrink-0 rounded-lg border border-amber-400/60 bg-amber-400/20 px-3 py-1.5 font-display text-[12px] font-bold text-amber-100 transition hover:bg-amber-400/30"
            >
              🏆 승패 점수판
            </button>
          )}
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
            data-testid="board-fit-frame"
            className="absolute"
            style={(() => {
              const info = computeBoardFit({ width: simBox.width, height: simBox.height, fit: "contain" });
              return info
                ? { left: `${info.left}px`, top: `${info.top}px`, width: BOARD_W, height: BOARD_H, transform: `scale(${info.scale})`, transformOrigin: "top left" }
                : { left: 0, top: 0, width: BOARD_W, height: BOARD_H, transform: "scale(0.5)", transformOrigin: "top left", visibility: "hidden" };
            })()}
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
                hideCeremony
              />
            </BroadcastBoundary>
          </div>
        )}
      </div>

      {resultOpen && match && (
        <MatchResultBoard
          title={`${match.label} · ${match.a?.nickname || "TBD"} vs ${match.b?.nickname || "TBD"}`}
          subtitle={`${SIM_STAGE_LABEL[match.stage] || match.stage} · 5게임 합산`}
          aName={match.a?.nickname}
          bName={match.b?.nickname}
          aCountry={match.a?.country}
          bCountry={match.b?.country}
          rounds={match.rounds || []}
          totalA={match.totalA}
          totalB={match.totalB}
          winnerSide={match.winnerSide}
          champion={match.stage === "FINAL"}
          soundOn={soundOn}
          onToggleSound={() => setSoundOn((value) => !value)}
          onClose={() => setResultOpen(false)}
        >
          <Link
            to="/tournaments"
            search={{ sim: leagueId }}
            className="rounded-lg border border-cyan-400/40 bg-cyan-400/10 px-2 py-1 font-display text-[10px] text-cyan-100"
          >
            대진표로 돌아가기
          </Link>
        </MatchResultBoard>
      )}
    </div>
  );
}
