import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { Check, Copy, Crown, Loader2, LogOut, MessagesSquare, Radio, Swords, Timer, Trophy, Users } from "lucide-react";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import GamePlayer from "@/components/games/GamePlayer";
import { AdBannerSlot } from "@/components/layout/AppShell";
import { RoomTitle } from "@/components/rooms/RoomCard";
import SaveStatusProvider from "@/components/games/SaveStatus";
import CountdownOverlay from "@/components/rooms/CountdownOverlay";
import LeaveRoomDialog from "@/components/rooms/LeaveRoomDialog";
import RoomChat from "@/components/rooms/RoomChat";
import RoomClosedNotice from "@/components/rooms/RoomClosedNotice";
import RoomLobbyControls from "@/components/rooms/RoomLobbyControls";
import RoomResultPanel from "@/components/rooms/RoomResultPanel";
import RoomTeamPanel from "@/components/rooms/RoomTeamPanel";
import RoomWalkoverNotice from "@/components/rooms/RoomWalkoverNotice";
import { ParticipantLightGuide } from "@/components/tournaments/LightGuide";
import { useMyProfile } from "@/hooks/useMyProfile";
import useProfileDirectory from "@/hooks/useProfileDirectory";
import { syncRoomPlayerName } from "@/lib/profile";
import { DIFFICULTY_MAP } from "@/lib/categories";
import { gameTitleOf, shareBattleLink, LOCAL_BANK_GAME_IDS } from "@/lib/games";
import { wordDefenseBankOf } from "@/lib/wordDefense";
import { buildTidyRound } from "@/lib/tidySpeed";
import {
  pickRoomQuestions,
  questionsPerGameOf,
  relayGamesOf,
  roomDifficultyOf,
  RELAY_FINISH_GRACE_MS,
  splitQuestionSet,
  typingSecondsFor,
} from "@/lib/relay";
import { translateUi, getLang } from "@/lib/utils";
import { roomText } from "@/lib/roomText";
import { withTimeout, withRetry, adaptiveTimeoutMs, isPermanentError } from "@/lib/asyncGuard";
import { reportUserBlock } from "@/lib/errorReporter";
import { enqueuePendingScore, flushPendingScores, pendingScoreCount } from "@/lib/pendingScores";
import { clampRoundScore, liveScoreBoard, playerCumulativeScore, rowsOfPlayer, POINTS_PER_QUESTION } from "@/lib/scoreMath";
import { appUrl } from "@/lib/basePath";
import { botLevelProfile, botSeatsOf, isBotEmail, isBotPracticeRoom } from "@/lib/bots";
import {
  COUNTDOWN_MS,
  START_FLASH_MS,
  STATUS_UI,
  gameDurationMs,
  isRoomHost,
  readyStatsOf,
  requiredPlayersOf,
  resolveRoomStatus,
} from "@/lib/roomFlow";
import { rtdbRemove, rtdbSet, rtdbSubscribe } from "@/lib/firebase";
import { useQuickQueue } from "@/hooks/useQuickQueue";
import {
  createQuickEntry,
  findQuickChallenger,
  quickEntryPath,
} from "@/lib/quickMatch";
import { publishLiveScore, subscribeConnectionState } from "@/lib/rtdbLiveScores";
import {
  bumpSubmitted,
  armLobbyAutoCleanup,
  publishJoin,
  publishLeave,
  publishLiveScores,
  publishLobbyCount,
  publishLobbyHeartbeat,
  publishPlayer,
  publishPlayerLight,
  publishPresence,
  publishRoom,
  publishState,
  removePlayer,
  removeRoomNodes,
  roomPath,
} from "@/lib/rtdbArena";
import { serverNow } from "@/lib/serverClock";
import { broadcastSnapshot, publishBroadcast } from "@/lib/rtdbBroadcast";
import { liveViewOf } from "@/lib/liveView";
import { sendRoomSystemMessage } from "@/lib/rtdbRoomChat";
import {
  clearRoomBots,
  createRoom,
  deleteRoom,
  fillRoomBots,
  finishRoom,
  joinRoom,
  leaveRoom,
  startRoomRound,
  submitBotScore,
  submitScore,
} from "@/lib/server-fns";
import { decideWinner, formatSeconds, teamElapsedFromScores, teamElapsedMs } from "@/lib/winner";

// 중계 폰 카드에 봇이 실제로 푸는 화면을 미러링하기 위한 게임별 성격과 라운드 문제 수.
const BOT_FAMILY = {
  typing: "type",
  "verb-typing": "type",
  "listening-dictation": "type",
  "sentence-order": "order",
  "fill-blank": "choice",
  listening: "choice",
  "image-click": "choice",
  tikkitaka: "choice",
  "word-defense": "choice",
  "tidy-speed": "choice",
};

// 2026-12-28 로컬 문제은행 종목(문제 서버 DB 없이 컴포넌트 안의 무료 데이터로 노는 종목)의
// 봇 시뮬레이션용 가벼운 문제 목록 — 봇의 중계 화면·정답 확률이 사람과 같은 규칙으로 돌게 한다.
function localBankBotPool(gameId, language = "ko") {
  if (gameId === "word-defense") {
    const bank = wordDefenseBankOf(language);
    const labels = language === "en" ? ["Past", "Present", "Future"] : ["과거", "현재", "미래"];
    const out = [];
    bank.tenseKeys.forEach((key, idx) => {
      (bank.tenseBank[key] || []).forEach((prompt) =>
        out.push({ id: `wd-${out.length}`, prompt, choices: labels, answer: labels[idx] }),
      );
    });
    (bank.meaningBank || []).forEach((row, idx) =>
      out.push({ id: `wd-m-${idx}`, prompt: row.prompt, choices: [row.answer, ...(row.wrong || [])], answer: row.answer }),
    );
    return out;
  }
  if (gameId === "tidy-speed") {
    const round = buildTidyRound({ language, seed: "bot", roundIndex: 1 });
    return round.cards.map((card) => ({ id: card.id, prompt: card.word, choices: round.cats, answer: card.cat }));
  }
  return [];
}
// 2026-12-24: 7초 고정 타임아웃은 느린 모바일 망(R16-1: iPhone Safari×2 · Android Chrome×1)에서
// 서버 함수 응답보다 짧았다 → 기본 12초 + 회선 상태에 따라 최대 14초(adaptiveTimeoutMs) + 멱등 재시도 1회.
// 2026-12-25(⚡ fastscore): 예전 상한 24초는 바깥 start-shim 타임아웃(15초)을 넘겨서,
// 느린 망에서는 안쪽 submitScore 타임아웃 대신 바깥 “서버 함수 응답 시간 초과 (15초)”가 먼저 끊겼다.
// 이제 안쪽 상한 14초 < 바깥 20초 로 정렬한다(재시도·오류 라벨 일관).
const SAVE_TIMEOUT_MS = 12000;
const SAVE_TIMEOUT_MAX_MS = 14000;
// 진행 상황 RTDB 전송 스로틀(2026-12-25 ⚡ fastscore: 120ms → 1,000ms + 문제 전환 시 즉시).
const PROGRESS_THROTTLE_MS = 1000;

const BOT_ROUND_QUESTIONS = {
  "word-defense": 8,
  "tidy-speed": 15,
  typing: 8,
  "verb-typing": 8,
  "sentence-order": 6,
  "listening-dictation": 6,
  "fill-blank": 6,
  listening: 6,
  "image-click": 8,
  tikkitaka: 6,
  topik: 10,
};

export default function RoomArena({ room, scores, questions, user, onChanged, onReloadQuestions = null, exitTo = "/rooms" }) {
  const { logout } = useAuth();
  const lang = getLang();
  const tUi = useCallback((key, vars) => roomText(lang, key, vars), [lang]);
  // M-5: 기기 시계가 틀린 폰도 유예·카운트다운을 서버 시각 기준으로 계산한다.
  const [clockNow, setClockNow] = useState(() => serverNow());
  const [selectedGame, setSelectedGame] = useState(room.game_type || "typing");
  const [round, setRound] = useState(room.round_index || 1);
  // 대회 릴레이 "무대기 직진": 내 게임 진행은 방 라운드가 아니라 내 진도(myRaceRound).
  const [myRaceRound, setMyRaceRound] = useState(1);
  const [runKey, setRunKey] = useState(0);
  const [hiddenGame, setHiddenGame] = useState("");
  const [chatOpen, setChatOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [copied, setCopied] = useState(false);
  const [confirmWinner, setConfirmWinner] = useState("");
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [closed, setClosed] = useState("");
  const [liveProgress, setLiveProgress] = useState(null);
  // RTDB 실시간 연결 상태(정상 온라인일 땐 true — 배너 없음).
  const [connected, setConnected] = useState(true);
  const [botBusy, setBotBusy] = useState(false);
  const [joiningCue, setJoiningCue] = useState(false);
  const [quickSwitchBusy, setQuickSwitchBusy] = useState(false);
  const quickKeepRef = useRef(false);
  const quickJoinedAtRef = useRef(0);
  const [bracketInfo, setBracketInfo] = useState({ tournament: null, bracketMatch: null, nextMatch: null });
  const navigate = useNavigate();
  const leavingRef = useRef(false);
  const sysRef = useRef(new Set());
  const roomSeenRef = useRef(false);
  const runStartRef = useRef(0);
  const autoJoinedRef = useRef("");
  const autoJoinRef = useRef("");
  const seatSyncRef = useRef("");
  const flippedRef = useRef("");
  const autoRoundRef = useRef("");
  const tickerRef = useRef([]);
  const progressSentAtRef = useRef(0);
  const progressTimerRef = useRef(0);
  const progressPendingRef = useRef(null);
  const progressSentIndexRef = useRef(-1);
  const playersRef = useRef([]);
  const simRef = useRef(null);
  const simKeyRef = useRef("");
  const simBaseRef = useRef({ red: 0, blue: 0 });
  const advanceGuardRef = useRef("");
  const botAutoStartRef = useRef(0);
  const botAutoRef = useRef("");

  const players = room.live_players || [];
  playersRef.current = players;
  const scoresRef = useRef([]);
  scoresRef.current = scores || [];
  const botPlayers = useMemo(
    () => players.filter((player) => player.isBot || isBotEmail(player.email)),
    [players],
  );
  const teamSize = room.team_size || 1;
  const isRelay = room.format === "relay5";
  const relay = relayGamesOf(room);
  // 대회 경기(1:1·2:2·3:3 공통)는 무대기 직진 + 선완주 60초 마감 규칙으로 진행한다.
  const isRace = Boolean(room.tournament_id) && isRelay;
  const mySide = (room.red_emails || []).includes(user?.email)
    ? "red"
    : (room.blue_emails || []).includes(user?.email)
      ? "blue"
      : null;
  const me = players.find((player) => player.email === user?.email) || null;
  const ready = Boolean(me?.ready);
  // 유예가 지난 뒤의 균형 시작(2v2·1v1) 판단까지 같은 가드에서 한다.
  const stats = readyStatsOf(players, room, clockNow);
  const isHost = isRoomHost(room, user);
  // 일반 유저가 만든 AI 봇 연습 방 — 방장 화면이 봇을 대신 플레이한다.
  const botRoom = isBotPracticeRoom(room);
  // ⚡ 3초 즉시매칭으로 출발한 AI 라이벌 방(자유 매치) — 실제 도전자 배너·자동 준비·대기열 하트비트 대상.
  // 공식 대회(tournament_id) 방은 botRoom 이 아니므로 절대 들어오지 않는다.
  const quickAiRoom = Boolean(room.quick_match) && botRoom && !room.tournament_id;
  const quickLang = room.language === "en" ? "en" : "ko";
  // ⚡ 빠른 대전 AI 라이벌 방일 때만 대기열을 구독한다 — 가벼운 단일 리스너 1개.
  const { entries: quickEntries, now: quickNow } = useQuickQueue(quickLang, quickAiRoom && Boolean(user?.id));
  const quickChallenger = useMemo(
    () => (quickAiRoom && user?.id ? findQuickChallenger(quickEntries, user.id, quickNow, user.email) : null),
    [quickAiRoom, quickEntries, user?.id, user?.email, quickNow],
  );
  const directory = useProfileDirectory();
  const { name: myName, photo: myPhoto } = useMyProfile();

  // 마이페이지에서 저장한 닉네임(디렉터리)이 계정 이름보다 항상 우선이다.
  const dirRow = directory.forEmail(user?.email);
  const dirName = dirRow?.name || "";
  const displayName = dirName || myName || user?.full_name || user?.email || "선수";
  const [dirTick, setDirTick] = useState(0);
  const dirTickRef = useRef(0);
  const nameSyncedRef = useRef("");
  // 2026-12-22: 누적 점수는 판이 진행되는 동안 절대 줄지 않는다(느린 망에서 이전 라운드 저장이
  // 화면에 오기 전에 다음 라운드가 시작돼 합계가 직전 판 점수만큼 튀어 내려가던 버그 방지).
  // 2026-12-23: 단조 하한을 팀 합계가 아니라 '선수 카드' 단위로 둔다 — 팀 합계는 항상 카드 합이다.
  const scoreFloorRef = useRef({ key: "", bySide: { red: {}, blue: {} } });
  const playerFloorRef = useRef({ key: "", byEmail: {} });
  const messageTimerRef = useRef(0);

  // Tournament rooms list their rosters by name only (red_names/blue_names), so
  // the roster side is matched on email OR the player's own names.
  const rosterSide = useMemo(() => {
    if (!user?.email) return null;
    if ((room.red_emails || []).includes(user.email)) return "red";
    if ((room.blue_emails || []).includes(user.email)) return "blue";
    const mine = [user.full_name, myName, directory.forEmail(user.email)?.name]
      .filter(Boolean)
      .map((name) => String(name).trim().toLowerCase());
    const has = (list) => (list || []).some((name) => mine.includes(String(name || "").trim().toLowerCase()));
    if (has(room.red_names)) return "red";
    if (has(room.blue_names)) return "blue";
    return null;
  }, [room.red_emails, room.blue_emails, room.red_names, room.blue_names, user, myName, directory]);

  // Free seats count who actually joined, not the pre-filled roster names.
  const openSlots = (side) =>
    Math.max(0, teamSize - ((side === "red" ? room.red_emails : room.blue_emails) || []).length);

  // This relay round's progress, used by the host's force-advance control.
  const rosterEmails = [...(room.red_emails || []), ...(room.blue_emails || [])].filter(Boolean);
  const roundSubmitted = new Set(
    (scores || [])
      // 2026-12-29: 봇 라이브 투영 행(live_bot)은 제출로 세지 않는다 — 실제로 제출한 사람만 센다.
      .filter((entry) => entry?.live_bot !== true && Number(entry.round_index || 1) === Number(round))
      .map((entry) => entry.player_email),
  ).size;
  const roundPending = rosterEmails.length > 0 && roundSubmitted < rosterEmails.length;

  // waiting → countdown → live → finished, all derived from absolute times.
  const status = resolveRoomStatus(room, clockNow);
  const countdownEndsAt = Number(room.countdown_ends_at) || 0;
  const pendingGameId = room.pending_game_id || "";
  const activeGameId = status === "live" ? room.live_game_id || pendingGameId : "";
  const timerEndsAt = status === "live" ? Number(room.timer_ends_at) || 0 : 0;
  const remaining = timerEndsAt ? Math.max(0, Math.ceil((timerEndsAt - clockNow) / 1000)) : 0;
  const statusUi = STATUS_UI[status] || STATUS_UI.waiting;
  const playable = status !== "finished";

  // 방에 저장된 난이도·게임당 문제 수. 문제 수만큼 라운드 제한 시간도 늘린다.
  const roomLevel = roomDifficultyOf(room.difficulty);
  const perGameCount = questionsPerGameOf(room);
  const roundMsOf = (gameId) => {
    // 2026-12-22: 타자 배틀은 문항당 18초(최소 60초) — TypingBattle 의 제한 시간과 같은 공식.
    if (gameId === "typing") {
      return typingSecondsFor(perGameCount || 0) * 1000;
    }
    // 2026-12-28 🧹 싹 정리 스피드 — 도전 60.0초 고정(문항 수 설정과 무관).
    if (gameId === "tidy-speed") return 60000; 
    if (gameId === "word-defense" && !perGameCount) return 60000;
    const base = gameDurationMs(gameId);
    if (!perGameCount) return base;
    const perDefault = BOT_ROUND_QUESTIONS[gameId] || 6;
    return Math.max(5000, Math.round((base * perGameCount) / perDefault));
  };

  useEffect(() => {
    const timer = setInterval(() => setClockNow(serverNow()), 300);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (room.round_index) setRound(room.round_index);
  }, [room.round_index]);

  const pushTicker = (text) => {
    tickerRef.current = [
      { id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, text, at: Date.now() },
      ...tickerRef.current,
    ].slice(0, 6);
  };

  // Join the running round on the shared clock (late join included).
  // 2026-12-21 KHUN92: runStartRef 는 방 시작 시각(room.started_at)이 아니라
  // "내가 이 라운드를 실제로 시작한 순간"으로 잡는다(실제 풀이 시간 기록).
  useEffect(() => {
    if (status !== "live" || !activeGameId) return;
    if (autoJoinedRef.current === activeGameId) return;
    autoJoinedRef.current = activeGameId;
    runStartRef.current = serverNow();
    setLiveProgress(null);
    setHiddenGame("");
    setRunKey((key) => key + 1);
  }, [status, activeGameId]);

  // Countdown over: one elected client flips the room to live for everyone.
  useEffect(() => {
    if (status !== "live" || !pendingGameId) return;
    const key = `${pendingGameId}:${countdownEndsAt}`;
    if (flippedRef.current === key) return;
    const elected = isHost || players[0]?.uid === user?.id;
    if (!elected) return;
    flippedRef.current = key;
    const startedAt = countdownEndsAt || serverNow();
    publishState(
      room,
      {
        status: "live",
        phase: "playing",
        gameId: pendingGameId,
        pendingGameId: "",
        startedAt,
        // 대회 릴레이는 5게임 전체가 한 세션이다(개별 게임 시간은 게임 화면이 지킨다).
        timerEndsAt:
          startedAt +
          (isRace
            ? relay.reduce((sum, gameId) => sum + roundMsOf(gameId), 0) + 2 * 60000
            : roundMsOf(pendingGameId)),
        submittedCount: 0,
      },
      { status: "live" },
    );
    startRoomRound({
      data: { roomId: room.id, gameType: pendingGameId, roundIndex: room.round_index || round },
    })
      .then(() => onChanged())
      .catch(() => {});
    // A spectating host has no slot: never publish a team-less player node for
    // them, and clear one left over from a previous seat.
    if (user?.id) {
      if (mySide) publishPlayer(room.code, user.id, { status: "typing", ready: false }, selfIdentity());
      else removePlayer(room.code, user.id);
      // 2026-12-21 KHUN92: 라운드 시작 시 ready 를 비우고, 다른 좌석의 상태도
      // 라이브 상태로 맞춘다(중계 카드가 "준비 완료"에 멈춰 보이지 않게).
      players.forEach((player) => {
        if (!player?.uid || player.uid === user.id) return;
        if (player.status === "ready" || player.status === "waiting") {
          publishPlayer(room.code, player.uid, { status: "playing", ready: false }).catch(() => {});
        }
      });
    }
    pushTicker(`${gameTitleOf(pendingGameId, room.language)} 라운드가 시작되었습니다!`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, pendingGameId, countdownEndsAt, isHost]);

  // One join line per player. The RTDB key is uid + joinedAt, so a refresh, a
  // re-subscribe or a StrictMode double render writes the same node, never more.
  const playerKey = players.map((player) => `${player.uid}:${player.joinedAt}:${player.name}`).join(",");

  // 프로필 디렉터리가 늦게 도착하면 잠시 후 한 번 더 시도해 이름을 확정한다.
  useEffect(() => {
    if (dirName || !user?.email || dirTickRef.current >= 3) return undefined;
    const timer = setTimeout(() => {
      dirTickRef.current += 1;
      setDirTick((tick) => tick + 1);
    }, 800);
    return () => clearTimeout(timer);
  }, [dirName, user?.email, dirTick]);

  // 확정된 닉네임·국기로 이 방의 내 플레이어 노드를 덮어쓴다(중계·채팅 이름까지 동일).
  const inSeat = Boolean(me);
  useEffect(() => {
    if (!room?.code || !user?.id || !dirName || !inSeat) return;
    const key = `${room.code}:${user.id}:${dirName}`;
    if (nameSyncedRef.current === key) return;
    nameSyncedRef.current = key;
    syncRoomPlayerName(room.code, user.id, dirName, dirRow?.photo || "", dirRow?.country).catch(() => {});
  }, [room?.code, user?.id, dirName, dirRow?.photo, dirRow?.country, inSeat]);

  useEffect(() => {
    if (!room?.code) return;
    // 디렉터리(닉네임) 로딩 전에는 입장 메시지를 미루고, 늦으면 재시도 후 표시한다.
    if (!dirName && dirTick < 3) return;
    players.forEach((player) => {
      if (!player.uid || !player.joinedAt) return;
      if (player.team !== "red" && player.team !== "blue") return;
      const key = `join:${player.uid}:${player.joinedAt}`;
      if (sysRef.current.has(key)) return;
      sysRef.current.add(key);
      sendRoomSystemMessage(room.code, {
        uid: player.uid,
        event: "join",
        at: Number(player.joinedAt),
        text: roomText(getLang(), "{name}님이 입장했습니다.", {
          name: directory.forEmail(player.email)?.name || player.name || player.email || (getLang() === "en" ? "Player" : "선수"),
        }),
      });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room?.code, playerKey, dirName, dirTick]);

  // The room disappearing from the RTDB (the host left) closes it for everyone
  // still inside: a short notice, then back to the lobby.
  useEffect(() => {
    if (!room?.code) return undefined;
    return rtdbSubscribe(
      roomPath(room.code),
      (value) => {
        if (value) {
          roomSeenRef.current = true;
          return;
        }
        if (roomSeenRef.current && !leavingRef.current) setClosed("deleted");
      },
      () => {},
    );
  }, [room?.code]);

  useEffect(() => {
    if (!closed) return undefined;
    const timer = setTimeout(() => navigate({ to: exitTo }), 1500);
    return () => clearTimeout(timer);
  }, [closed, navigate, exitTo]);

  const totals = useMemo(() => {
    const map = {};
    scores.forEach((entry) => {
      const record = map[entry.player_email] || { score: 0, accuracy: 0, runs: 0 };
      record.score += entry.score || 0;
      record.accuracy += entry.accuracy || 0;
      record.runs += 1;
      map[entry.player_email] = record;
    });
    Object.values(map).forEach((record) => {
      record.accuracy = record.runs ? Math.round(record.accuracy / record.runs) : 0;
    });
    return map;
  }, [scores]);

  // 2026-12-23: 참가자 화면 점수의 단일 기준(liveScoreBoard) —
  //   선수 카드 점수 = GameScore 합계 + 이번 판 진행 점수(만점 상한)
  //   팀 합계        = 같은 팀 선수 카드 점수의 합 (따로 계산하지 않는다)
  //   → 팀 합계 === 카드 합 이 어떤 지연 상태에서도 구조적으로 성립한다.
  //   (예전: 카드=RTDB live.score, 팀 합계=teamLiveScore+room.red_score → 430:30 vs 440:50 로 갈렸다)
  const rawScoreBoard = useMemo(
    () => liveScoreBoard({ rows: scores, players, room, finished: status === "finished" }),
    [scores, players, room, status],
  );
  // 2026-12-22: 라이브 중 카드 점수는 단조(줄지 않음) — -50 깜박임 제거.
  // 2026-12-23: 단조 하한을 카드 단위로 적용한 뒤 팀 합계를 카드 합으로 다시 계산한다(둘은 항상 같다).
  const scoreBoard = useMemo(() => {
    if (status === "finished") return rawScoreBoard;
    const key = `${room.id}:cards`;
    if (scoreFloorRef.current.key !== key) scoreFloorRef.current = { key, bySide: { red: {}, blue: {} } };
    const floor = scoreFloorRef.current.bySide;
    const out = {
      red: { total: 0, byEmail: {}, emails: rawScoreBoard.red.emails },
      blue: { total: 0, byEmail: {}, emails: rawScoreBoard.blue.emails },
    };
    ["red", "blue"].forEach((side) => {
      let total = 0;
      rawScoreBoard[side].emails.forEach((email) => {
        const value = Math.max(Number(floor[side][email]) || 0, Number(rawScoreBoard[side].byEmail[email]) || 0);
        floor[side][email] = value;
        out[side].byEmail[email] = value;
        total += value;
      });
      out[side].total = Math.round(total);
    });
    return out;
  }, [rawScoreBoard, status, room.id]);
  const liveTotals = useMemo(() => ({ red: scoreBoard.red.total, blue: scoreBoard.blue.total }), [scoreBoard]);
  // 저장된 시험지 점수(GameScore) 합계 — 결과·방송·브래킷의 최종 기준.
  const scoreTotals = useMemo(() => {
    const sum = (side) =>
      (scores || []).filter((row) => row.team === side).reduce((total, row) => total + (Number(row.score) || 0), 0);
    return { red: sum("red"), blue: sum("blue") };
  }, [scores]);

  // 안내 배너는 잠깐만 — 다음 라운드 내내 남지 않게 타이머로 지운다.
  const flashMessage = useCallback((text, ms = 1600) => {
    setMessage(text);
    if (messageTimerRef.current) clearTimeout(messageTimerRef.current);
    messageTimerRef.current = setTimeout(() => {
      messageTimerRef.current = 0;
      setMessage((cur) => (cur === text ? "" : cur));
    }, ms);
  }, []);
  useEffect(() => () => clearTimeout(messageTimerRef.current), []);

  // 내 RTDB 누적 점수도 단조 — 느린 망에서 잠깐 낮게 계산돼도 내려쓰지 않는다.
  const monotonicPlayerScore = useCallback(
    (email, next) => {
      if (playerFloorRef.current.key !== room.id) playerFloorRef.current = { key: room.id, byEmail: {} };
      const map = playerFloorRef.current.byEmail;
      const key = String(email || "").toLowerCase();
      const value = Math.max(Number(map[key]) || 0, Number(next) || 0);
      map[key] = value;
      return value;
    },
    [room.id],
  );

  // 팀 이름 대신 실제 선수 닉네임을 보여 주기 위한 표시 이름.
  // 2026-12-22: 대회 등록 명단에 남은 플레이스홀더("1팀 선수1")는 버리고 실제 닉네임을 고른다.
  const actualNamesFor = (side) => {
    const emailsSide = (side === "red" ? room.red_emails : room.blue_emails) || [];
    const namesSide = (side === "red" ? room.red_names : room.blue_names) || [];
    const isPlaceholder = (value) => /^\d+\s*팀\s*선수\s*\d+$/.test(String(value || "").trim());
    const names = emailsSide
      .map((email, index) => {
        const player = players.find((entry) => entry && String(entry.email || "").toLowerCase() === String(email || "").toLowerCase());
        const dirName = directory.forEmail(email)?.name;
        const fallback = !isPlaceholder(namesSide[index]) ? namesSide[index] : "";
        return player?.name || dirName || fallback || String(email || "").split("@")[0];
      })
      .filter(Boolean);
    if (names.length) return names;
    const real = namesSide.filter((value) => value && !isPlaceholder(value));
    if (real.length) return real;
    return namesSide.filter(Boolean);
  };
  const sideDisplayName = (side) => actualNamesFor(side).join(" · ") || (side === "red" ? "RED" : "BLUE");

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(room.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      setError("코드를 복사하지 못했습니다.");
    }
  };

  // 📤 초대 공유 — 휴대폰은 공유 시트, PC는 링크 복사.
  const shareRoomInvite = async () => {
    const ko = room.language !== "en";
    const result = await shareBattleLink({
      title: ko ? "배틀링고(BATTLE LINGO) 한 판 붙자!" : "BATTLE LINGO — let's battle!",
      text: ko
        ? `${room.title || "매치룸"} 방에서 대결해요! (방 코드: ${room.code})`
        : `Let's battle in "${room.title || "Match room"}"! (Room code: ${room.code})`,
      url: appUrl(`/rooms/${room.code}`),
    });
    if (result.status === "copied") toast(ko ? "초대 링크가 복사되었어요!" : "Invite link copied!");
    else if (result.status === "failed") toast(ko ? "초대 링크를 공유하지 못했어요." : "Could not share the invite link.");
  };

  const join = async (side) => {
    setBusy(true);
    setError("");
    try {
      const updated = await joinRoom({ data: { code: room.code, team: side } });
      await publishJoin(
        updated,
        {
          ...user,
          nickname: directory.forEmail(user?.email)?.name || myName || user?.full_name,
          country: directory.forEmail(user?.email)?.country || "",
        },
        side,
      );
      onChanged();
    } catch (err) {
      setError(err?.message || "참가하지 못했습니다.");
    } finally {
      setBusy(false);
    }
  };

  // 로스터 좌석으로 이미 배정된 대회 참가자(팀 명단에 이메일이 있는 경우)는
  // joinRoom 을 거치지 않고 화면만 열게 된다. 그때도 RTDB 좌석에 이름·이메일·팀을
  // 남겨야 서버의 입장 판정이 "입장"으로 읽는다.
  useEffect(() => {
    if (!user?.id || !mySide || me || status === "finished") return;
    const key = `${room.id}:${mySide}:seat`;
    if (seatSyncRef.current === key) return;
    seatSyncRef.current = key;
    publishJoin(room, { ...user, nickname: displayName }, mySide).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, mySide, me, room.id, status]);

  // A rostered player entering their tournament room joins their side by itself.
  useEffect(() => {
    if (!user?.email || mySide || !rosterSide || status === "finished") return;
    if (openSlots(rosterSide) <= 0) return;
    const key = `${room.id}:${rosterSide}`;
    if (autoJoinRef.current === key) return;
    autoJoinRef.current = key;
    join(rosterSide);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.email, mySide, rosterSide, status, room.id, room.red_emails, room.blue_emails]);

  // 내 좌석 기록에는 항상 이름·이메일·팀을 함께 남긴다.
  // (ready/status 만 있는 부분 기록은 서버의 입장 판정에서 "미입장"으로 읽힌다.)
  const selfIdentity = () => ({
    name: displayName,
    email: user?.email || "",
    team: mySide || "red",
    score: Number(me?.score) || 0,
    combo: 0,
    accuracy: 0,
    status: "waiting",
    ready: false,
    elapsedMs: 0,
    joinedAt: Number(me?.joinedAt) || serverNow(),
  });

  const toggleReady = async () => {
    if (!user?.id || !mySide) return;
    await publishPlayer(
      room.code,
      user.id,
      { ready: !ready, status: ready ? "waiting" : "ready" },
      selfIdentity(),
    );
  };

  // ⚡ 빠른 대전 방(AI 라이벌·사람 모두): 도착하면 준비 버튼 없이 자동으로 준비 완료.
  //   · AI 라이벌 방 → 봇도 준비돼 있어 바로 카운트다운 · 사람 방 → 두 사람 모두 자동 준비되면 바로 카운트다운.
  useEffect(() => {
    if (!room.quick_match || status !== "waiting" || !user?.id || !mySide || ready) return;
    publishPlayer(room.code, user.id, { ready: true, status: "ready" }, { ...selfIdentity(), ready: true })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room.quick_match, status, user?.id, mySide, ready, room.code]);

  // ⚡ 빠른 대전 AI 라이벌 방: 내 대기열 항목을 status "ai" 로 유지한다(20초 하트비트).
  // 사람이 들어오면 그 사람 화면과 내 화면의 "실제 도전자 입장" 배너가 이 항목으로 서로를 찾는다.
  // 방을 떠나면(대결 전환으로 옮겨가는 경우 제외) 내 항목을 지운다.
  useEffect(() => {
    if (!quickAiRoom || !isHost || !user?.id) return undefined;
    const joinedAt = quickJoinedAtRef.current || serverNow();
    quickJoinedAtRef.current = joinedAt;
    const entry = createQuickEntry(user, {
      name: displayName,
      language: quickLang,
      gameId: room.game_type || selectedGame || "typing",
      difficulty: room.difficulty || "intermediate",
      status: "ai",
      roomCode: room.code,
      joinedAt,
    });
    rtdbSet(quickEntryPath(quickLang, user.id), entry).catch(() => {});
    const beat = setInterval(() => {
      rtdbSet(quickEntryPath(quickLang, user.id), { ...entry, updatedAt: serverNow() }).catch(() => {});
    }, 20000);
    const onPageHide = () => {
      if (!quickKeepRef.current) rtdbRemove(quickEntryPath(quickLang, user.id)).catch(() => {});
    };
    window.addEventListener("pagehide", onPageHide);
    return () => {
      clearInterval(beat);
      window.removeEventListener("pagehide", onPageHide);
      if (!quickKeepRef.current) rtdbRemove(quickEntryPath(quickLang, user.id)).catch(() => {});
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quickAiRoom, isHost, user?.id, room.code, room.language]);

  // 🔥 AI 라이벌 경기 도중/종료 뒤 실제 도전자가 잡히면 원클릭 대결 전환:
  //   · 상대가 나를 지목해 방을 만들었으면(invited) → 그 방에 입장
  //   · 대기 중인 사람이면(challenger) → 내가 1:1 사람 방을 만들고 상대에게 초대를 남긴다
  //   · 지금 AI 연습방은 삭제하고 새 사람 방으로 이동한다.
  const quickSwitchToHuman = async () => {
    if (!quickChallenger || quickSwitchBusy || !user?.id) return;
    setQuickSwitchBusy(true);
    try {
      const challengerUid = quickChallenger.entry?.uid || "";
      let targetCode = "";
      if (quickChallenger.kind === "invited" && quickChallenger.entry?.roomCode) {
        const updated = await joinRoom({ data: { code: quickChallenger.entry.roomCode } });
        await publishJoin(updated, { ...user, nickname: displayName }).catch(() => {});
        targetCode = updated.code;
        // invited 는 상대가 이미 만든 방으로 들어가는 것 — 내 옛 항목은 지운다.
        quickKeepRef.current = true;
        await rtdbRemove(quickEntryPath(quickLang, user.id)).catch(() => {});
      } else {
        const created = await createRoom({
          data: {
            title: "⚡ 빠른 대전",
            mode: "1v1",
            format: "single",
            difficulty: roomLevel,
            questionsPerGame: perGameCount || 4,
            language: quickLang,
            gameId: room.game_type || selectedGame || "typing",
            quickMatch: true,
          },
        });
        await publishRoom(created).catch(() => {});
        await publishJoin(created, { ...user, nickname: displayName }).catch(() => {});
        targetCode = created.code;
        quickKeepRef.current = true;
        const invite = createQuickEntry(user, {
          name: displayName,
          language: quickLang,
          gameId: room.game_type || selectedGame || "typing",
          difficulty: room.difficulty || "intermediate",
          status: "matched",
          roomCode: targetCode,
          partnerUid: challengerUid,
          joinedAt: quickJoinedAtRef.current || serverNow(),
        });
        await rtdbSet(quickEntryPath(quickLang, user.id), invite).catch(() => {});
      }
      toast(`${translateUi("🔥 실제 도전자와 대결! 방으로 이동합니다", lang)} (${targetCode})`);
      // ⚠️ 새 사람 방으로 먼저 이동한 뒤에 옛 AI 방을 지운다.
      // (지우고 나서 이동하면 옛 방 구독이 "방 사라짐"으로 읽어 새 방 화면을 매치룸 목록으로 내보낸다)
      const oldCode = room.code;
      navigate({ to: "/rooms/$code", params: { code: targetCode } });
      setTimeout(() => {
        deleteRoom({ data: { code: oldCode } }).catch(() => {});
        removeRoomNodes(oldCode).catch(() => {});
      }, 900);
    } catch (err) {
      toast.error(err?.message || translateUi("대결 방을 만들지 못했습니다.", lang));
      setQuickSwitchBusy(false);
    }
  };

  // 1단계 초록불: 카운트다운 중 [입장하세요!] 를 누르면 joined = true 로 표시한다.
  const joinFromCue = async () => {
    if (!user?.id || !mySide || joiningCue) return;
    setJoiningCue(true);
    try {
      await publishJoin(room, { ...user, nickname: displayName }, mySide);
      await publishPlayer(room.code, user.id, { joined: true }, selfIdentity());
      onChanged?.();
    } catch {
      /* 이미 들어간 경우 무시 */
    } finally {
      setJoiningCue(false);
    }
  };

  // AI 봇 연습 방: 봇 자리가 비어 있으면(새로고침·재입장) 봇을 다시 앉혀 둔다.
  useEffect(() => {
    if (!botRoom || !isHost || status !== "waiting" || !user?.id) return;
    botSeatsOf(room).forEach((seat) => {
      if (players.some((player) => player.email === seat.email)) return;
      publishPlayer(room.code, seat.uid, {
        name: seat.name,
        email: seat.email,
        team: seat.team,
        isBot: true,
        ready: true,
        status: "waiting",
        score: 0,
        combo: 0,
        accuracy: 0,
        elapsedMs: 0,
        currentPrompt: "",
        joinedAt: Date.now(),
      }).catch(() => {});
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [botRoom, isHost, status, playerKey, room.code, user?.id]);

  // Leaving: announce it, free the slot in Base44 and RTDB, then remove the room
  // when the host left or nobody is left. Tournament rooms always survive.
  const leave = async () => {
    if (!user?.id || leavingRef.current) return;
    leavingRef.current = true;
    setLeaving(true);
    const at = Date.now();
    const myLabel =
      directory.forEmail(user.email)?.name || me?.name || myName || user.full_name || user.email || "선수";
    try {
      await sendRoomSystemMessage(room.code, {
        uid: user.id,
        event: "leave",
        at,
        text: `${myLabel}님이 나갔습니다.`,
      });
      const result = await leaveRoom({ data: { code: room.code } });
      await publishLeave(room.code, result?.room, user.id);

      const updated = result?.room;
      const emptied = updated
        ? !(updated.red_emails || []).length && !(updated.blue_emails || []).length
        : false;
      if (room.tournament_id) {
        if (isHost) {
          await sendRoomSystemMessage(room.code, {
            uid: user.id,
            event: "hostleave",
            at: at + 1,
            text: "방장이 나갔습니다.",
          });
        }
      // 일반 참가자 퇴장은 emptied 여부와 무관하게 방을 삭제하지 않고 슬롯만 비운다.
      } else if (isHost) {
        if (isHost && !emptied) {
          await sendRoomSystemMessage(room.code, {
            uid: user.id,
            event: "delete",
            at: at + 1,
            text: "방장이 방을 나가서 방이 삭제되었습니다.",
          });
          // Give the other screens a moment to show the line before the node goes.
          await new Promise((resolve) => setTimeout(resolve, 250));
        }
        await deleteRoom({ data: { code: room.code } });
        await removeRoomNodes(room.code);
      }
    } catch (err) {
      console.warn("[room] leave failed:", err?.message || err);
    } finally {
      toast("방에서 나갔습니다");
      navigate({ to: exitTo });
    }
  };

  // Spectators leave straight away; players and the host get the confirmation.
  const requestLeave = () => {
    if (!mySide && !me) {
      leave();
      return;
    }
    setLeaveOpen(true);
  };

  const roundGame = relay[Math.min(Math.max(round, 1), relay.length) - 1];
  const gameForStart = isRelay ? roundGame : selectedGame || room.game_type || "typing";
  // 대회 릴레이에서 내가 지금 플레이할 종목(내 진도 기준). 5게임을 마치면 null.
  const raceGameId = isRace ? relay[Math.min(Math.max(myRaceRound, 1), relay.length) - 1] : "";
  const raceDone = isRace && myRaceRound > relay.length;
  const playGameId = isRace ? (raceDone ? "" : raceGameId) : activeGameId;

  const startRound = async () => {
    if (!isHost || !stats.allReady || starting) return;
    const gameId = gameForStart;
    if (!gameId) return;
    setStarting(true);
    setError("");
    try {
      const now = serverNow();
      await publishState(
        room,
        {
          status: "countdown",
          phase: "countdown",
          countdownStartedAt: now,
          finishDeadlineAt: 0,
          countdownEndsAt: now + COUNTDOWN_MS,
          pendingGameId: gameId,
          startedBy: user?.email || "",
          timerEndsAt: 0,
          gameId: "",
          submittedCount: 0,
          currentRound: round,
        },
        { status: "countdown" },
      );
    } catch {
      setError("게임을 시작하지 못했습니다. 잠시 후 다시 시도해 주세요.");
    } finally {
      setStarting(false);
    }
  };

  // Host escape hatch: move on when a player never submits the current round.
  const forceNextRound = async () => {
    if (!isHost || !isRelay || round >= relay.length) return;
    const nextRound = round + 1;
    setMessage(`ROUND ${round} 건너뜀 · 다음 종목 ${gameTitleOf(relay[round], room.language)}(으)로 이동합니다.`);
    setRound(nextRound);
    autoJoinedRef.current = "";
    // The record follows the skip too, so the new round's scores get their own rows.
    await startRoomRound({
      data: { roomId: room.id, gameType: activeGameId || gameForStart, roundIndex: nextRound },
    }).catch(() => {});
    await publishState(
      room,
      { status: "waiting", phase: "waiting", currentRound: nextRound, gameId: "", pendingGameId: "", timerEndsAt: 0 },
      { status: "waiting" },
    );
  };

  // Tournament rooms start by themselves once every player is ready.
  // 2026-12-21 KHUN92: 종료(finished)·시작 이력(started_at>0)·기존 GameScore 행이 있는
  // 대회 방은 어떤 경우에도 자동으로 다시 시작하지 않는다.
  // 2026-12-29: 봇 라이브 투영 행(live_bot)은 아직 저장된 실제 점수 행이 아니다 — "이미 시작한 방" 판정에 쓰지 않는다.
  const scoresCount = (scores || []).filter((entry) => entry?.live_bot !== true).length;
  // 2026-12-23: round_index(단계 순번: QF=2·SF=3·결승=4)로 판단하던 것을 뺀다 — 8강부터는
  // 방을 열자마자 "이미 시작한 방"으로 오판되어 전원 준비돼도 자동 시작되지 않았다.
  // 실제 시작 이력(started_at·기존 점수)만 본다.
  const tournamentStarted = Number(room.started_at) > 0 || scoresCount > 0;
  useEffect(() => {
    if (!room.tournament_id || !isHost || status !== "waiting" || !stats.allReady) return undefined;
    if (room.status === "finished" || tournamentStarted) return undefined;
    const key = `${room.code}:${room.round_index || 1}:${room.started_at || 0}:${gameForStart}`;
    if (autoRoundRef.current === key) return undefined;
    const timer = setTimeout(() => {
      autoRoundRef.current = key;
      startRound();
    }, 1500);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room.tournament_id, isHost, status, stats.allReady, round, gameForStart, room.status, tournamentStarted]);

  // AI 봇 연습 방: 내가 준비를 누르고 봇도 준비되면 곧바로 카운트다운을 건다.
  useEffect(() => {
    if (!botRoom || !isHost || status !== "waiting" || !stats.allReady) return undefined;
    const key = `${room.code}:${round}`;
    if (botAutoRef.current === key) return undefined;
    const timer = setTimeout(() => {
      botAutoRef.current = key;
      startRound();
    }, 900);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [botRoom, isHost, status, stats.allReady, round, room.code]);

  // ⚡ 빠른 대전 사람 방(1:1): 두 사람 모두 자동 준비되면 방장 화면이 곧바로 카운트다운을 건다.
  //   (공식 대회 방은 quick_match 가 없어 절대 들어오지 않는다)
  const quickHumanStartRef = useRef("");
  useEffect(() => {
    if (!room.quick_match || botRoom || room.tournament_id || !isHost || status !== "waiting" || !stats.allReady) {
      return undefined;
    }
    const key = `${room.code}:${round}`;
    if (quickHumanStartRef.current === key) return undefined;
    const timer = setTimeout(() => {
      quickHumanStartRef.current = key;
      startRound();
    }, 900);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room.quick_match, botRoom, room.tournament_id, isHost, status, stats.allReady, round, room.code]);

  // 대회 경기는 예선과 겹치지 않는 문항 세트(phase 1)만 쓴다.
  const roomQuestions = useMemo(
    () => (room.tournament_id ? splitQuestionSet(questions, room.tournament_id, 1) : questions),
    [questions, room.tournament_id],
  );
  const poolFor = (gameId) => pickRoomQuestions(roomQuestions, gameId, roomLevel, perGameCount);

  // 2026-12-21 KHUN92: 대회 릴레이 5게임의 문제 세트를 경기 시작 시점에 한 번에 준비해 둔다 —
  // R1→R2→R3→R4→R5 전환이 Slow 3G 에서도 추가 로딩 없이 0초에 가깝게 넘어간다.
  const relayKey = (relay || []).join(",");
  const relayPools = useMemo(() => {
    const map = {};
    (relay || []).forEach((gameId) => {
      map[gameId] = pickRoomQuestions(roomQuestions, gameId, roomLevel, perGameCount);
    });
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomQuestions, room.difficulty, room.questions_per_game, relayKey]);

  // 실제로 그 게임에 출제되는 문항 수(게임 컴포넌트의 limit 과 같은 값) — 만점 = 문항 수 × 10점.
  const roundCountOf = (gameId) => {
    if (!gameId) return 0;
    // 🧹 싹 정리 스피드 = 카드 12 + 문장 보너스 3 = 15문항(150점 만점) 고정.
    if (gameId === "tidy-speed") return 15;
    // 👾 몬스터 단어 막기 = 방 문제 수(없으면 8).
    if (gameId === "word-defense") {
      return perGameCount > 0 ? Math.min(20, perGameCount) : 8;
    }
    const pool = isRace ? relayPools[gameId] : poolFor(gameId);
    const poolLen = Array.isArray(pool) ? pool.length : 0;
    return perGameCount > 0 ? Math.min(perGameCount, poolLen) : poolLen;
  };

  // One stable array per game/difficulty: a fresh array every render would
  // reshuffle the questions inside the game components.
  const activeQuestions = useMemo(
    () => (isRace ? relayPools[raceGameId] || [] : poolFor(playGameId)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [relayPools, raceGameId, playGameId, roomQuestions, room.difficulty, room.questions_per_game],
  );

  // ── 2026-12-24 (주은 양 피드백 #2b): 경기 중 문제가 비어 보이면 자동 재동기화 ──
  // "경기가 시작됐는데 문제가 안 보이고, 새로고침하면 다시 나온다" — 방 라이브 스냅샷이 늦거나
  // 문제 목록 재조회가 빠졌을 때 새로고침 없이 몇 초 안에 문제가 뜨게 짧은 재시도 루프를 돈다.
  const playingPhase = status === "live" || String(room.live_phase || "") === "playing";
  const missingLiveGame = playingPhase && Boolean(mySide || me) && !playGameId && !raceDone;
  // 2026-12-28 새 종목(몬스터 단어 막기·싹 정리 스피드)은 서버 문제 없이 컴포넌트 안의 데이터로 돈다 —
  // 문제 재조회 대상에서 뺀다(빈 문제 목록을 기다리지 않는다).
  const isLocalBankGame = LOCAL_BANK_GAME_IDS.includes(playGameId);
  const missingLiveQuestion =
    playingPhase &&
    Boolean(mySide || me) &&
    Boolean(playGameId) &&
    hiddenGame !== playGameId &&
    !isLocalBankGame &&
    !(activeQuestions && activeQuestions.length > 0);
  const questionRetryRef = useRef({ key: "", tries: 0 });
  const [questionRetryTick, setQuestionRetryTick] = useState(0);
  const questionRetryKey = `${room.id}|${playGameId || ""}|${playingPhase ? "1" : "0"}`;
  useEffect(() => {
    if (!missingLiveGame && !missingLiveQuestion) {
      questionRetryRef.current = { key: "", tries: 0 };
      return undefined;
    }
    if (questionRetryRef.current.key !== questionRetryKey) questionRetryRef.current = { key: questionRetryKey, tries: 0 };
    if (questionRetryRef.current.tries >= 8) return undefined;
    const delay = 900 + questionRetryRef.current.tries * 500;
    const timer = setTimeout(() => {
      questionRetryRef.current.tries += 1;
      onReloadQuestions?.();
      onChanged?.();
      setQuestionRetryTick((n) => n + 1);
    }, delay);
    return () => clearTimeout(timer);
  }, [missingLiveGame, missingLiveQuestion, questionRetryKey, questionRetryTick, onReloadQuestions, onChanged]);

  // 대회 릴레이: 이미 제출한 게임 수 다음 게임부터 이어서 시작한다(새로고침·재접속).
  // 2026-12-23: 예전에는 방 입장 후 한 번만 계산(raceInitRef)해서, 새로고침 직후
  // 아직 전송 중이던(pendingScores) 판이 뒤늦게 저장되면 그 판을 다시 풀게 됐다.
  // 이제 scores 가 바뀔 때마다 다시 보되, 낙관적 진행(myRaceRound)보다 뒤로는 가지 않는다.
  useEffect(() => {
    if (!isRace || status !== "live" || !user?.email) return;
    const done = new Set(
      (scores || [])
        .filter((row) => String(row.player_email || "").toLowerCase() === String(user.email).toLowerCase())
        .map((row) => Number(row.round_index) || 1),
    );
    let next = 1;
    while (next <= relay.length && done.has(next)) next += 1;
    if (next > myRaceRound) {
      setMyRaceRound(next);
      setRunKey((key) => key + 1);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isRace, status, room.id, user?.email, scores]);

  // Live progress reaches the broadcast through the RTDB player node, so a
  // running game never leaves the broadcast screen frozen.
  // 2026-12-21 KHUN92: RTDB 에 보내는 단일 공식 —
  //   score(누적) = GameScore 합계(이번 라운드 제외) + 이번 판 점수(문항 수×10점 상한).
  //   내가 방금 쓴 누적을 다시 읽어 더하는 피드백 루프를 절대 만들지 않는다.
  const flushProgress = () => {
    const pending = progressPendingRef.current;
    if (!pending || !user?.id || !room?.code) return;
    progressPendingRef.current = null;
    progressSentAtRef.current = Date.now();
    progressSentIndexRef.current = Number(pending.questionIndex ?? -1);
    // 2026-12-25(⚡ fastscore): 진행 표시는 가벼운 머지로 — 트랜잭션(3왕복×재시도)을 1초마다 쓰지 않는다.
    publishPlayerLight(room.code, user.id, {
      score: pending.score,
      roundScore: pending.roundScore,
      roundIndex: pending.roundIndex,
      roundMax: pending.roundMax,
      combo: pending.combo,
      accuracy: pending.accuracy,
      status: "playing",
      currentPrompt: pending.prompt,
      liveView: pending.liveView,
      questionIndex: pending.questionIndex,
      totalQuestions: pending.totalQuestions,
    }).catch(() => {});
  };

  const handleProgress = (progress) => {
    if (!progress) return;
    const playedRound = isRace ? myRaceRound : round;
    const playedGame = isRace ? playGameId : activeGameId;
    const questionCount = roundCountOf(playedGame || gameForStart);
    // 한 라운드에 절대 만점을 넘을 수 없다(문제당 10점 × 문항 수).
    const roundScore = clampRoundScore(progress.score, questionCount);
    const roundMax = questionCount * POINTS_PER_QUESTION;
    const existingRound = rowsOfPlayer(scores, user?.email).find(
      (row) => Number(row.round_index || 1) === Number(playedRound),
    );
    const cumulative = monotonicPlayerScore(
      user?.email,
      playerCumulativeScore({
        rows: scores,
        email: user?.email || "",
        roundIndex: playedRound,
        roundScore,
        questionCount,
        existingRoundScore: Number(existingRound?.score) || 0,
      }),
    );
    // 2026-12-22: 이번 라운드 세대 정보를 liveView 안에 함께 묶는다 — 카드 헤더와
    // 미니 화면이 서로 다른 세대(0 vs 40)를 섞어 보지 않게.
    const liveView = progress.liveView
      ? { ...progress.liveView, roundIndex: playedRound, roundScore, roundMax }
      : null;
    const next = {
      score: cumulative,
      roundScore,
      roundIndex: playedRound,
      roundMax,
      combo: Math.round(Number(progress.combo) || 0),
      accuracy: Math.round(Number(progress.accuracy) || 0),
      prompt: String(progress.prompt || ""),
      liveView,
      questionIndex: Number(progress.liveView?.questionIndex ?? 0),
      totalQuestions: Number(progress.liveView?.totalQuestions ?? 0),
    };
    setLiveProgress(next);
    progressPendingRef.current = next;
    // 2026-12-25(⚡ fastscore): 점수는 1,000ms 스로틀(leading + trailing), 문제가 바뀔 때(index)는 즉시.
    // 예전에는 120ms 마다 RTDB 트랜잭션을 쐈다 — 트랜잭션 충돌·재시도·읽기 폭주의 원인이었다.
    const elapsed = Date.now() - progressSentAtRef.current;
    const indexChanged = Number(next.questionIndex ?? -1) !== Number(progressSentIndexRef.current);
    if (elapsed >= PROGRESS_THROTTLE_MS || indexChanged) {
      if (progressTimerRef.current) {
        clearTimeout(progressTimerRef.current);
        progressTimerRef.current = 0;
      }
      flushProgress();
    } else if (!progressTimerRef.current) {
      progressTimerRef.current = setTimeout(() => {
        progressTimerRef.current = 0;
        flushProgress();
      }, PROGRESS_THROTTLE_MS - elapsed);
    }
  };

  // ------------------------------------------------------- admin test bots

  const rosterCountOf = (source) =>
    [...(source?.red_emails || []), ...(source?.blue_emails || [])].filter(Boolean).length;

  const fillBots = async (mode) => {
    if (!isHost || user?.role !== "admin") {
      setError("관리자 방장만 테스트 봇을 채울 수 있습니다.");
      return;
    }
    setBotBusy(true);
    setError("");
    try {
      const res = await fillRoomBots({ data: { roomId: room.id, mode } });
      const bots = res?.bots || [];
      for (const bot of bots) {
        await publishPlayer(room.code, bot.uid, {
          name: bot.name,
          email: bot.email,
          team: bot.team,
          isBot: true,
          ready: true,
          status: "waiting",
          score: 0,
          combo: 0,
          accuracy: 0,
          elapsedMs: 0,
          currentPrompt: "",
          joinedAt: Date.now(),
        });
      }
      if (mode === "spectate" && user?.id) await removePlayer(room.code, user.id);
      await publishLobbyCount(room.code, rosterCountOf(res?.room));
      setMessage(
        mode === "spectate"
          ? "봇끼리 대결 준비 완료 · 방장은 관전합니다."
          : "테스트 봇으로 빈 자리를 채웠습니다.",
      );
      onChanged();
    } catch (err) {
      setError(err?.message || "테스트 봇을 채우지 못했습니다.");
    } finally {
      setBotBusy(false);
    }
  };

  const clearBots = async () => {
    if (!isHost || user?.role !== "admin") {
      setError("관리자 방장만 테스트 봇을 내보낼 수 있습니다.");
      return;
    }
    setBotBusy(true);
    setError("");
    try {
      const res = await clearRoomBots({ data: { roomId: room.id } });
      for (const bot of botPlayers) await removePlayer(room.code, bot.uid);
      await publishLobbyCount(room.code, rosterCountOf(res?.room));
      setMessage("테스트 봇을 모두 내보냈습니다.");
      onChanged();
    } catch (err) {
      setError(err?.message || "테스트 봇을 내보내지 못했습니다.");
    } finally {
      setBotBusy(false);
    }
  };

  // Relay progress: one guarded advance per round, and a bot-only room starts the
  // next round by itself once every seat is ready again.
  const advanceAfterRound = async (saved) => {
    if (!isRelay) {
      setMessage("모든 선수 제출 완료 · 경기가 자동으로 종료됩니다.");
      return;
    }
    if (round < relay.length) {
      const guardKey = `${room.code}:${round}`;
      if (advanceGuardRef.current === guardKey) return;
      advanceGuardRef.current = guardKey;
      const nextRound = round + 1;
      setMessage(`ROUND ${round} 완료 · 다음 종목 ${gameTitleOf(relay[round], room.language)}(으)로 이동합니다.`);
      setRound(nextRound);
      autoJoinedRef.current = "";
      const roster = [...(room.red_emails || []), ...(room.blue_emails || [])].filter(Boolean);
      if (roster.length && roster.every((email) => isBotEmail(email))) {
        botAutoStartRef.current = nextRound;
      }
      await publishState(
        room,
        { status: "waiting", phase: "waiting", currentRound: nextRound, gameId: "", pendingGameId: "", timerEndsAt: 0 },
        { status: "waiting" },
      );
      return;
    }
    await publishState(
      room,
      { status: "waiting", phase: "waiting", gameId: "", pendingGameId: "", timerEndsAt: 0 },
      { status: "waiting" },
    );
    setMessage("마지막 라운드 완료 · 경기가 자동으로 종료됩니다.");
  };

  // The host's client plays the bots (admin test bots, and any user's AI bot
  // practice room): each one builds a score, reports it live and submits it
  // once its own clock runs out.
  useEffect(() => {
    if (status !== "live" || !activeGameId || !isHost) return undefined;
    if (!botPlayers.length || (user?.role !== "admin" && !botRoom)) return undefined;
    const level = botLevelProfile(room);

    // 2026-12-28 로컬 문제은행 종목은 서버 문제 목록이 비어 있다 → 컴포넌트용 봇 문제 목록을 만든다.
    const roomLang = room.language === "en" ? "en" : "ko";
    const pool = activeQuestions && activeQuestions.length
      ? activeQuestions
      : localBankBotPool(activeGameId, roomLang);
    const family = BOT_FAMILY[activeGameId] || "choice";
    // 한 라운드(한 종목) 안에서 봇이 실제로 넘기는 문제 수 — 게임 컴포넌트의 문제 수와 맞춘다.
    const roundTotal = activeGameId === "tidy-speed"
      ? 15
      : Math.max(
          4,
          Math.min(
            pool.length || 6,
            perGameCount || BOT_ROUND_QUESTIONS[activeGameId] || 6,
          ),
        );
    const optionsOf = (question) => {
      if (!question) return [];
      if (family === "order") return question.tokens || [];
      if (Array.isArray(question.cards) && question.cards.length) {
        return question.cards.map((card) => card?.label || "").filter(Boolean);
      }
      return question.choices || [];
    };
    const answerOf = (question) => String(question?.answer || question?.prompt || "");
    const questionAt = (offset, index) => (pool.length ? pool[(offset + index) % pool.length] : null);
    // 사람이 한 문제를 마친 것처럼: 정답/오답을 잠깐 보여 주고 다음 문제로 넘어간다.
    const settle = (state, correct, now) => {
      state.result = correct ? "correct" : "wrong";
      state.resultUntil = now + 800 + Math.round(Math.random() * 500);
      state.roundScore = (state.roundScore || 0) + (correct ? 10 : 0);
      if (correct) {
        state.score += 10;
        state.combo += 1;
        state.accuracy = Math.min(99, state.accuracy + 1);
      } else {
        state.combo = 0;
        state.accuracy = Math.max(Math.round(level.accuracy * 100) - 12, state.accuracy - 2);
      }
    };
    const botView = (state, elapsedMs, lastResult = null) =>
      liveViewOf({
        gameId: activeGameId,
        questionIndex: state.qIndex,
        totalQuestions: roundTotal,
        prompt: state.question?.prompt || state.question?.answer || "",
        hint: state.question?.hint || "",
        answer: state.question?.answer || "",
        options: optionsOf(state.question),
        currentInput: state.input,
        selectedOption: state.selected,
        lastResult: lastResult || state.result,
        score: state.score,
        combo: state.combo,
        accuracy: state.accuracy,
        elapsedMs,
      });
    // 2026-12-28 ⚡: 진행 중 봇의 점수·화면 갱신은 가벼운 머지(publishPlayerLight — 트랜잭션 아님)로 보낸다.
    // (600ms 마다 publishPlayer 트랜잭션이 겹쳐 Firestore failed-precondition 이 쌓이며 봇이 멈추던 문제)
    const publishBot = (bot, state, elapsedMs) =>
      publishPlayerLight(room.code, bot.uid, {
        score: state.base + state.score,
        roundScore: state.roundScore ?? state.score,
        roundIndex: isRace ? state.round : round,
        roundMax: roundTotal * POINTS_PER_QUESTION,
        combo: state.combo,
        accuracy: state.accuracy,
        elapsedMs,
        status: "playing",
        currentPrompt: state.question?.prompt || state.question?.answer || "",
        liveView: botView(state, elapsedMs),
        questionIndex: state.qIndex,
        totalQuestions: roundTotal,
        isBot: true,
      }).catch(() => {});
    // 대회 릴레이(레이스)는 봇도 한 세션으로 5게임을 연속으로 치른다.
    const key = isRace ? `${room.code}:race:${activeGameId}` : `${room.code}:${round}:${activeGameId}`;
    if (simKeyRef.current !== key) {
      simKeyRef.current = key;
      const now = Date.now();
      const map = new Map();
      botPlayers.forEach((bot, index) => {
        const offset = Math.floor(Math.random() * Math.max(1, pool.length));
        map.set(bot.uid, {
          // 이전 라운드까지의 개인 누적 점수: 라운드가 바뀌어도 팀 합계가 떨어지지 않는다.
          base: Number(bot.score) || 0,
          round: 1,
          score: 0,
          combo: 0,
          accuracy: Math.round(level.accuracy * 100) + Math.round(Math.random() * 3),
          offset,
          qIndex: 0,
          question: questionAt(offset, 0),
          input: "",
          selected: "",
          result: null,
          resultUntil: 0,
          nextAt: now + (700 + Math.random() * 1200) / level.speed,
          // 제한 시간 안에서 난이도별로 점수를 마감한다(초급=끝까지, 고급=빨리).
          submitAt:
            now +
            Math.min(
              Math.max(
                4000,
                Math.round(roundMsOf(activeGameId) * level.submitAt) + Math.round(Math.random() * 900),
              ),
              Math.max(4000, roundMsOf(activeGameId) - 400),
            ) +
            index * 300,
          done: false,
          accelerated: false,
        });
      });
      simRef.current = map;
      // 이 라운드 이전까지의 누적 점수: 라운드가 바뀌어도 상단 점수가 0으로 떨어지지 않게 한다.
      simBaseRef.current = { red: Number(room.red_score) || 0, blue: Number(room.blue_score) || 0 };
    }

    const timer = setInterval(() => {
      const sim = simRef.current;
      if (!sim) return;
      const now = Date.now();
      const start = runStartRef.current || now;

      botPlayers.forEach((bot) => {
        const state = sim.get(bot.uid);
        if (!state || state.done) return;
        const elapsedMs = Math.max(1, now - start);
        // ⚡ 빠른 대전: 사람이 먼저 제출하면 봇도 곧바로 마감해 "한 판"이 길어지지 않게 한다.
        if (room.quick_match && !state.accelerated) {
          const humanSubmitted =
            playersRef.current.some(
              (player) => player && !player.isBot && !isBotEmail(player.email) && player.status === "submitted",
            ) ||
            (scoresRef.current || []).some(
              (row) =>
                row &&
                !isBotEmail(row.player_email) &&
                Number(row.round_index || 1) === Number(round),
            );
          if (humanSubmitted) {
            state.accelerated = true;
            state.submitAt = Math.min(state.submitAt, now + 1200 + Math.round(Math.random() * 800));
            if (state.nextAt > state.submitAt) state.nextAt = now;
          }
        }
        if (now >= state.submitAt) {
          const playedRound = isRace ? state.round : round;
          const roundScore = state.roundScore ?? state.score;
          publishPlayer(room.code, bot.uid, {
            score: state.base + state.score,
            roundScore,
            roundIndex: playedRound,
            roundMax: roundTotal * POINTS_PER_QUESTION,
            combo: state.combo,
            accuracy: state.accuracy,
            elapsedMs,
            status: "submitted",
            currentPrompt: state.question?.prompt || state.question?.answer || "",
            liveView: botView(state, elapsedMs, "correct"),
            questionIndex: state.qIndex,
            totalQuestions: roundTotal,
            isBot: true,
          }).catch(() => {});
          pushTicker(`${bot.name || "BOT"} 제출 · ${state.score.toLocaleString("en-US")}점`);
          // 레이스에서는 봇도 상대를 기다리지 않고 다음 게임으로 넘어간다.
          if (isRace && state.round < relay.length) {
            state.round += 1;
            state.roundScore = 0;
            state.qIndex = 0;
            state.question = questionAt(state.offset + state.round, 0);
            state.input = "";
            state.selected = "";
            state.result = null;
            state.nextAt = now + 500 + Math.random() * 500;
            const roundMs = roundMsOf(relay[state.round - 1]);
            state.submitAt = now + Math.max(4000, Math.round(roundMs * level.submitAt) + Math.round(Math.random() * 600));
          } else {
            state.done = true;
          }
          submitBotScore({
            data: {
              roomId: room.id,
              botEmail: bot.email || `${bot.uid}@bot.battlelingo.local`,
              botName: bot.name,
              gameType: isRace ? relay[playedRound - 1] : activeGameId,
              score: roundScore,
              accuracy: state.accuracy,
              combo: state.combo,
              roundIndex: playedRound,
              elapsedMs,
            },
          })
            .then((saved) => {
              if (saved?.autoFinished || saved?.room?.status === "finished") {
                publishState(saved.room, { phase: "finished", timerEndsAt: 0 }, { status: "finished" }).catch(() => {});
                onChanged();
                return;
              }
              if (saved?.room) publishState(saved.room, { phase: "playing" }).catch(() => {});
              onChanged();
              if (!isRace && saved?.roundComplete) advanceAfterRound(saved);
            })
            .catch(() => {});
          return;
        }

        if (state.result) {
          // 오답/정답 피드백을 보여 준 뒤 다음 문제로.
          if (now >= state.resultUntil) {
            state.qIndex = (state.qIndex + 1) % roundTotal;
            state.question = questionAt(state.offset, state.qIndex);
            state.input = "";
            state.selected = "";
            state.result = null;
            state.nextAt = now + (350 + Math.random() * 450) / level.speed;
            publishBot(bot, state, elapsedMs);
          }
          return;
        }

        if (now < state.nextAt) return;

        const text = answerOf(state.question);
        if (family === "type") {
          // 한 글자씩 늘려 입력하는 모습을 중계로 그대로 보낸다(난이도가 높을수록 빠르게).
          const step = Math.max(1, Math.round(level.speed * (1 + Math.random() * 2)));
          const nextLength = Math.min(text.length, state.input.length + step);
          state.input = text.slice(0, nextLength);
          if (state.input.length >= text.length) settle(state, Math.random() < level.accuracy, now);
        } else if (family === "order") {
          const tokens = state.question?.tokens || [];
          const placed = state.input ? state.input.split(" ").filter(Boolean) : [];
          const nextToken = tokens.find((token) => !placed.includes(token)) || tokens[0] || "";
          if (nextToken) placed.push(nextToken);
          state.input = placed.join(" ");
          state.selected = nextToken;
          if (tokens.length > 0 && placed.length >= tokens.length) settle(state, Math.random() < level.accuracy, now);
        } else {
          // 객관식·듣기·이미지: 보기를 실제로 고르고 정답/오답 피드백까지 보여 준다.
          const choices = optionsOf(state.question);
          const answer = String(state.question?.answer || "");
          const correct = Math.random() < level.accuracy;
          state.selected =
            (correct ? answer : choices.find((choice) => choice && choice !== answer)) || answer || choices[0] || "";
          settle(state, correct && Boolean(state.selected), now);
        }
        state.nextAt = now + (450 + Math.random() * 450) / level.speed;
        publishBot(bot, state, elapsedMs);
      });

      const teamScore = (side) =>
        botPlayers
          .filter((bot) => bot.team === side)
          .reduce((sum, bot) => sum + (sim.get(bot.uid)?.score || 0), 0);
      const base = simBaseRef.current;
      publishLiveScores(room.code, base.red + teamScore("red"), base.blue + teamScore("blue")).catch(() => {});
    }, 600);

    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, activeGameId, isHost, user?.role, round, room.code, botPlayers.length, botRoom, room.difficulty]);

  // Bot-only room: the next relay round starts once the bots are ready again.
  useEffect(() => {
    if (!botAutoStartRef.current) return undefined;
    if (!isHost || status !== "waiting" || !stats.allReady || round !== botAutoStartRef.current) return undefined;
    botAutoStartRef.current = 0;
    const timer = setTimeout(() => startRound(), 1800);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isHost, status, stats.allReady, round]);

  // 연결 상태 배너: 실제 오프라인/재연결 중일 때만 보인다(RTDB .info/connected + online/offline).
  useEffect(() => subscribeConnectionState((ok) => setConnected(ok !== false)), []);

  // RTDB 단일 통로(arenaV5/live/{code}/scores/{email}/R{n})에 이번 라운드 점수를 즉시 기록한다.
  // 실패(오프라인·타임아웃)하면 null 을 돌려주고, 호출자가 localStorage 큐에 남겨 재전송한다.
  const publishLiveScoreNow = useCallback(
    (payload) => {
      if (!room?.code || !user?.email || !payload) return Promise.resolve(null);
      const roundIndex = Number(payload.roundIndex) || 1;
      return publishLiveScore({
        code: room.code,
        email: user.email,
        roundIndex,
        score: payload.score,
        accuracy: payload.accuracy,
        combo: payload.combo,
        elapsedMs: payload.elapsedMs || 0,
        total: payload.total || 0,
        correct: Math.max(0, Math.round((Number(payload.total) || 0) * ((Number(payload.accuracy) || 0) / 100))),
        submittedAt: payload.submittedAt || Date.now(),
        idemKey: payload.idemKey || `${room.id}:${String(user.email || "").toLowerCase()}:${roundIndex}`,
        gameType: payload.gameType || "",
        team: mySide || "",
        name: displayName,
      }).catch(() => null);
    },
    [room?.code, room?.id, user?.email, mySide, displayName],
  );

  // 저장 실패(타임아웃·오프라인)로 브라우저 큐에 쌓인 점수를 다시 보낸다.
  const flushQueueRef = useRef(null);
  const flushRetryRef = useRef(0);
  const flushQueue = useCallback(() => {
    if (!user?.email || !room?.id) return Promise.resolve();
    return flushPendingScores(
      room.id,
      user.email,
      async (item) => {
        // ① 단일 통로(RTDB) 먼저 — 실패하면 큐에 남겨 재시도한다.
        const liveSaved = await publishLiveScoreNow(item);
        if (!liveSaved) throw new Error("rtdb-live-score-retry");
        const saved = await withRetry(
          () =>
            submitScore({
              data: {
                roomId: item.roomId,
                gameType: item.gameType,
                score: item.score,
                accuracy: item.accuracy,
                combo: item.combo,
                roundIndex: item.roundIndex,
                elapsedMs: item.elapsedMs || 0,
                submittedAt: item.submittedAt || item.at || Date.now(),
                total: item.total || 0,
                idemKey: item.idemKey || `${item.roomId}:${String(user?.email || "").toLowerCase()}:${Number(item.roundIndex) || 1}`,
              },
            }),
          {
            attempts: 2,
            baseDelayMs: 900,
            timeoutMs: adaptiveTimeoutMs(SAVE_TIMEOUT_MS, { maxMs: SAVE_TIMEOUT_MAX_MS }),
            label: "submitScore",
            shouldRetry: (e) => !isPermanentError(e),
          },
        );
        if (saved?.lateExpired) {
          onChanged?.();
          return;
        }
        if (saved?.lateReconciled) {
          onChanged?.();
          return;
        }
        if (saved?.autoFinished || saved?.room?.status === "finished") {
          await withTimeout(
            publishState(saved.room, { phase: "finished", timerEndsAt: 0 }, { status: "finished" }),
            4000,
            "publishState",
          ).catch(() => {});
        }
        onChanged?.();
      },
      { isPermanent: isPermanentError },
    )
      .then((res) => {
        // 2026-12-23: 실패로 큐에 남으면 화면이 살아 있는 동안 계속 다시 보낸다.
        // (예전에는 실패 직후 3.5초 뒤 한 번만 더 시도하고 다음 이벤트가 올 때까지 멈췄다.)
        // 다음 이벤트(온라인 복귀·다음 라운드 완료·60초 마감)에서도 즉시 다시 돌린다.
        if (res?.left > 0) {
          if (flushRetryRef.current) clearTimeout(flushRetryRef.current);
          flushRetryRef.current = setTimeout(() => {
            flushRetryRef.current = 0;
            flushQueueRef.current?.();
          }, 4000);
        }
        return res;
      })
      .catch(() => {});
  }, [room?.id, user?.email, onChanged, publishLiveScoreNow]);
  flushQueueRef.current = flushQueue;

  // 온라인 복귀·방 입장·탭 복귀 시 재시도 큐를 비우고, 방 상태를 즉시 다시 동기화한다.
  // (2026-12-24 주은 양 피드백 #2 — 탭을 뒤로 보냤다 돌아오거나 방에 늦게 들어와도
  //  새로고침 없이 바로 라이브 화면으로 들어간다. Firestore + RTDB 재동기화)
  useEffect(() => {
    flushQueue();
    const onOnline = () => flushQueue();
    const onVisible = () => {
      if (typeof document === "undefined" || document.visibilityState === "visible") {
        flushQueue();
        onChanged?.();
      }
    };
    const onPageShow = () => {
      flushQueue();
      onChanged?.();
    };
    window.addEventListener("online", onOnline);
    window.addEventListener("pageshow", onPageShow);
    window.addEventListener("focus", onVisible);
    document.addEventListener("visibilitychange", onVisible);
    // 큐에 남은 항목이 있으면 보이는 동안 8초마다 다시 보낸다(탭을 켜 둔 느린 망 대비).
    const timer = setInterval(() => {
      if (pendingScoreCount(room?.id, user?.email) > 0) flushQueueRef.current?.();
    }, 8000);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("pageshow", onPageShow);
      window.removeEventListener("focus", onVisible);
      document.removeEventListener("visibilitychange", onVisible);
      clearInterval(timer);
    };
  }, [flushQueue, room?.id, user?.email, onChanged]);

  // 화면을 떠나면 예약된 재전송 타이머를 정리한다.
  useEffect(
    () => () => {
      if (flushRetryRef.current) clearTimeout(flushRetryRef.current);
      flushRetryRef.current = 0;
    },
    [],
  );

  const handleComplete = (result) => {
    // 2026-12-28 ⚡: 제출 직후 늦게 도착하는 진행 표시(flushProgress · status "playing")가
    // 방금 쓴 "submitted" 스냅샷을 덮지 않게 예약된 진행 전송을 먼저 취소한다.
    if (progressTimerRef.current) {
      clearTimeout(progressTimerRef.current);
      progressTimerRef.current = 0;
    }
    progressPendingRef.current = null;
    const playedRound = isRace ? myRaceRound : round;
    const playedGame = isRace ? playGameId : activeGameId;
    const questionCount = roundCountOf(playedGame || gameForStart);
    // 이번 판 점수는 그 라운드 만점(문항 수 × 10점)으로 자른다.
    const roundScore = clampRoundScore(result.score, questionCount);
    // 2026-12-21 KHUN92: runStartRef 는 이 선수가 이 라운드를 실제로 시작한 시각이다.
    // 상한은 1초 오차 보정용으로만 남긴다.
    const rawElapsed = runStartRef.current ? Math.max(1, serverNow() - runStartRef.current) : 0;
    const elapsedMs =
      playedGame === "tidy-speed" && Number(result.elapsedMs) > 0
        ? Math.min(60000, Math.max(1, Math.round(Number(result.elapsedMs))))
        : Math.min(rawElapsed, roundMsOf(playedGame || gameForStart) + 2000);
    const existingRound = rowsOfPlayer(scores, user?.email).find(
      (row) => Number(row.round_index || 1) === Number(playedRound),
    );
    const cumulative = monotonicPlayerScore(
      user?.email,
      playerCumulativeScore({
        rows: scores,
        email: user?.email || "",
        roundIndex: playedRound,
        roundScore,
        questionCount,
        existingRoundScore: Number(existingRound?.score) || 0,
      }),
    );
    const payload = {
      roomId: room.id,
      gameType: playedGame,
      score: roundScore,
      accuracy: Math.round(Number(result.accuracy) || 0),
      combo: Math.round(Number(result.combo) || 0),
      roundIndex: playedRound,
      elapsedMs,
      submittedAt: Date.now(),
      // 2026-12-28 🧹 싹 정리 스피드 — 동점 기준(남은 0.1초)·같은 시드 검수용 필드
      ...(playedGame === "tidy-speed"
        ? {
            timeLeftMs: Math.max(0, Math.min(60000, Math.round(Number(result.timeLeftMs) || 0))),
            tidySet: String(result.setKey || "").slice(0, 40),
            tidySeed: String(room.seed || room.id || "").slice(0, 80),
            tidyWrong: Math.max(0, Math.min(99, Math.round(Number(result.wrongCount) || 0))),
            tidySlots: Array.isArray(result.slots) ? result.slots.slice(0, 12).map((s) => String(s).slice(0, 60)) : [],
          }
        : {}),
    };
    setSaving(true);

    // ── 낙관적 전환: 저장을 기다리지 않고 바로 다음 게임으로 ──
    // (Slow 3G·저장 지연에서도 "기록 저장 중…" 화면이 영원히 멈추지 않는다)
    if (isRace) {
      const nextRound = playedRound + 1;
      if (nextRound <= relay.length) {
        setMyRaceRound(nextRound);
        autoJoinedRef.current = "";
        runStartRef.current = serverNow();
        setLiveProgress(null);
        setHiddenGame("");
        setRunKey((key) => key + 1);
        pushTicker(tUi("GAME {n}/{total} 완료 · 다음 게임 시작", { n: playedRound, total: relay.length }));
        // 2026-12-22: 다음 라운드 내내 남지 않게 잠깐만 보여 주고 지운다.
        flashMessage(tUi("GAME {n}/{total} 완료 · 바로 다음 게임으로 이동합니다.", { n: playedRound, total: relay.length }), 1400);
      } else {
        setMyRaceRound(relay.length + 1);
        setLiveProgress(null);
        pushTicker(tUi("{total}게임 완료 · 상대 팀을 기다립니다", { total: relay.length }));
        setMessage(tUi("{total}게임을 모두 마쳤습니다. 상대 팀이 끝나면 마감됩니다.", { total: relay.length }));
      }
    }

    // 내 RTDB 노드에 이번 판 점수(상한 걸림)와 누적(단일 공식)을 즉시 남긴다.
    if (user?.id) {
      publishPlayer(room.code, user.id, {
        score: cumulative,
        roundScore,
        roundIndex: playedRound,
        roundMax: questionCount * POINTS_PER_QUESTION,
        combo: payload.combo,
        accuracy: payload.accuracy,
        elapsedMs,
        status: "submitted",
        currentPrompt: "",
        liveView: null,
      }).catch(() => {});
    }

    // RTDB 단일 통로(경기 중 점수의 진실)에 즉시 기록 — Firestore 저장(submitScore)을 기다리지 않는다.
    // 이미 Firestore 를 묶고 있지 않으므로 느린 망에서도 점수는 수십 ms 안에 RTDB 에 도착한다.
    const queuedItem = { ...payload, roomCode: room.code, email: user?.email || "", idemKey: `${room.id}:${String(user?.email || "").toLowerCase()}:${Number(playedRound) || 1}`, at: Date.now(), total: questionCount };
    publishLiveScoreNow({ ...payload, total: questionCount }).then((liveSaved) => {
      // RTDB 쓰기가 실패(오프라인·타임아웃)하면 localStorage 큐로 남겨 재연결 시 자동 재전송한다.
      if (!liveSaved) enqueuePendingScore(queuedItem);
    }).catch(() => enqueuePendingScore(queuedItem));

    // 저장은 백그라운드에서 — 반드시 타임아웃을 건다.
    (async () => {
      try {
        // 멱등 재시도(결정적 idemKey + max) — 느린 망에서 한 번 더 보낸다.
        const saved = await withRetry(() => submitScore({ data: payload }), {
          attempts: 2,
          baseDelayMs: 900,
          timeoutMs: adaptiveTimeoutMs(SAVE_TIMEOUT_MS, { maxMs: SAVE_TIMEOUT_MAX_MS }),
          label: "submitScore",
          shouldRetry: (e) => !isPermanentError(e),
        });
        if (user?.id && me?.status !== "submitted") bumpSubmitted(room.code).catch(() => {});
        if (saved?.lateReconciled) {
          // 2026-12-22: 방이 이미 확정된 뒤 도착한 점수 — 버리지 않고 조정(reconcile)으로 반영된다.
          onChanged?.();
          setMessage(tUi("지연 제출 점수가 반영되었습니다."));
          return;
        }
        if (saved?.autoFinished || saved?.room?.status === "finished") {
          await withTimeout(
            publishState(saved.room, { phase: "finished", timerEndsAt: 0 }, { status: "finished" }),
            4000,
            "publishState",
          ).catch(() => {});
          players.forEach((player) => {
            if (player.uid) publishPlayer(room.code, player.uid, { status: "finished" }).catch(() => {});
          });
          onChanged?.();
          setMessage(tUi("경기가 종료되었습니다."));
          return;
        }
        if (saved?.room) {
          await withTimeout(
            publishState(saved.room, {
              phase: "playing",
              ...(saved.finishDeadlineAt || saved.room.finish_deadline_at
                ? { finishDeadlineAt: saved.finishDeadlineAt || saved.room.finish_deadline_at }
                : {}),
            }),
            4000,
            "publishState",
          ).catch(() => {});
        }
        onChanged?.();

        if (!isRace) {
          if (saved?.roundComplete) {
            // Only a fully submitted round moves on: another player's game is never cut off.
            await advanceAfterRound(saved);
          } else if (isRelay) {
            const progress = `${saved?.submittedPlayers ?? roundSubmitted}/${saved?.expectedPlayers ?? rosterEmails.length}`;
            setMessage(tUi("다른 선수 제출을 기다리는 중입니다 ({progress})", { progress }));
          }
        }
        flushQueue();
      } catch (err) {
        // 🚨 조용한 점수 저장 실패 신고 — 관제탑 「사용자 실시간 막힘」 카드에 바로 뜬다(개인정보 0)
        reportUserBlock({
          site: "battlelingo",
          action: "score_save",
          code: err?.code || (isPermanentError(err) ? "save-permanent" : "save-timeout"),
          message: err?.message || "점수를 저장하지 못했습니다.",
        });
        if (isPermanentError(err)) {
          setError(err?.message || "점수를 저장하지 못했습니다.");
        } else {
          // 타임아웃·오프라인 → 브라우저에 남기고 다음 라운드/재연결 때 자동 재전송.
          enqueuePendingScore({ ...payload, roomCode: room.code, email: user?.email || "", at: Date.now() });
          setMessage(tUi("저장이 지연되어 자동으로 다시 전송합니다…"));
          // 2026-12-21 KHUN92: 모든 제출이 느린 망에서 타임아웃돼도 큐가 저절로 다시 나가게.
          setTimeout(() => flushQueue(), 3500);
        }
      } finally {
        setSaving(false);
      }
    })();
  };

  const handleFinish = async (winner) => {
    setBusy(true);
    setError("");
    try {
      // 2026-12-22: 경기를 닫기 전에 이 기기에 남은 지연 점수 큐를 먼저 비운다.
      await flushQueue().catch(() => {});
      const maxMs = roundMsOf(activeGameId || gameForStart);
      // Stored rows first; the live RTDB timing is only a fallback.
      const fromRows = teamElapsedFromScores(scores, room, maxMs);
      const redElapsed = fromRows.red || teamElapsedMs(players, "red", maxMs);
      const blueElapsed = fromRows.blue || teamElapsedMs(players, "blue", maxMs);
      // 저장 전에 라이브 합계까지 반영한 최종 점수(0으로 저장되는 일 방지).
      const finalRed = Math.max(liveTotals.red, Number(room.red_score) || 0);
      const finalBlue = Math.max(liveTotals.blue, Number(room.blue_score) || 0);
      const preview = decideWinner({
        redScore: finalRed,
        blueScore: finalBlue,
        redMs: redElapsed,
        blueMs: blueElapsed,
        maxMs,
      });
      if (winner && preview.side !== "draw" && preview.side !== winner && confirmWinner !== winner) {
        setConfirmWinner(winner);
        setError(
          `시간 비교 결과 ${preview.side.toUpperCase()} 우위입니다 (${preview.detail}). 한 번 더 누르면 ${winner.toUpperCase()} 승으로 확정됩니다.`,
        );
        setBusy(false);
        return;
      }

      const saved = await finishRoom({
        data: {
          roomId: room.id,
          redScore: finalRed,
          blueScore: finalBlue,
          ...(winner ? { winner } : {}),
          redElapsedMs: redElapsed || 0,
          blueElapsedMs: blueElapsed || 0,
        },
      });
      if (saved?.room) {
        const decided = saved.decision || preview;
        pushTicker(
          `경기 종료 · RED ${(saved.room.red_score || 0).toLocaleString("en-US")} : ${(
            saved.room.blue_score || 0
          ).toLocaleString("en-US")} BLUE · ${decided.detail}`,
        );
        await publishState(saved.room, { phase: "finished", timerEndsAt: 0 }, { status: "finished" });
        players.forEach((player) => {
          if (player.uid) publishPlayer(room.code, player.uid, { status: "finished" });
        });
      }
      onChanged();
      setMessage(
        room.tournament_id
          ? tUi("경기가 종료되었습니다. 승자가 다음 라운드로 자동 진출합니다.")
          : tUi("경기가 종료되었습니다."),
      );
    } catch (err) {
      setError(err?.message || "경기를 종료하지 못했습니다.");
    } finally {
      setBusy(false);
    }
  };

  // 안전 폴백: 서버 응답의 autoFinished를 놓쳐도 방장 화면이 스스로 확정한다.
  const autoFinishRef = useRef("");
  useEffect(() => {
    if (status !== "live" || !isHost || saving || busy) return undefined;
    if (!rosterEmails.length) return undefined;
    if (isRelay && round < relay.length) return undefined;
    const allSubmitted = rosterEmails.every((email) =>
      players.some((player) => player.email === email && player.status === "submitted"),
    );
    if (!allSubmitted) return undefined;
    const key = `${room.code}:${round}`;
    if (autoFinishRef.current === key) return undefined;
    const timer = setTimeout(() => {
      autoFinishRef.current = key;
      handleFinish();
    }, 1500);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, isHost, saving, busy, players, rosterEmails, isRelay, round, room.code]);

  // ── 선완주 60초 마감 ────────────────────────────────────────────
  // 한쪽(팀 전원)이 5게임을 먼저 끝내면 서버가 finish_deadline_at 을 남긴다.
  // 그 시각이 지나면 접속 중인 클라이언트 중 먼저 도착한 쪽이 그 시점 점수로 확정한다
  // (서버는 이미 finished 면 다시 확정하지 않으므로 중복 호출이 안전).
  // 2026-12-22: 마감 시각은 한 번 잡히면 다시 늦춰지지 않는다(상대 득점마다 60초가
  // 42→59 로 되돌아가던 문제 방지) — 서버 CAS 와 클라이언트 앵커 둘 다 단조.
  const deadlineAnchorRef = useRef({ roomId: "", at: 0 });
  const rawDeadlineAt = Number(room.finish_deadline_at) || 0;
  if (deadlineAnchorRef.current.roomId !== room.id) deadlineAnchorRef.current = { roomId: room.id, at: 0 };
  if (rawDeadlineAt > 0) {
    const prevAt = deadlineAnchorRef.current.at;
    deadlineAnchorRef.current.at = prevAt > 0 ? Math.min(prevAt, rawDeadlineAt) : rawDeadlineAt;
  }
  const deadlineAt = status === "finished" ? 0 : deadlineAnchorRef.current.at || rawDeadlineAt;
  const deadlineLeft = deadlineAt ? Math.max(0, Math.ceil((deadlineAt - clockNow) / 1000)) : 0;
  const autoCloseRef = useRef("");
  useEffect(() => {
    if (!isRace || !deadlineAt || status === "finished") return undefined;
    const key = `${room.id}:${deadlineAt}`;
    // 2026-12-21 KHUN92: 긴 setTimeout 한 방 대신 2초 간격 확인으로 바꿈다 —
    // 60초 타이머가 백그라운드 탭 썰로틀·재스케줄로 날아가거나, 느린 망에서
    // finishRoom 이 일시 오류를 내도 다음 틱에 반드시 다시 닫힌다.
    if (autoCloseRef.current && autoCloseRef.current !== key) autoCloseRef.current = "";
    const tryClose = async () => {
      if (autoCloseRef.current === key) return;
      if (serverNow() < deadlineAt - 500) return;
      autoCloseRef.current = key;
      try {
        // 2026-12-22: 마감 확정 전에 이 기기의 지연 점수 큐 + RTDB 제출 흔적을 먼저 반영한다.
        await flushQueue().catch(() => {});
        const saved = await finishRoom({
          data: { roomId: room.id },
        });
        if (saved?.room) {
          await publishState(saved.room, { phase: "finished", timerEndsAt: 0 }, { status: "finished" }).catch(() => {});
          onChanged?.();
          setMessage(tUi("60초 마감 · 그 시점 점수로 경기가 종료되었습니다."));
        }
      } catch (err) {
        const st = Number(err?.status || err?.response?.status || 0);
        // 영구 오류(권한·이미 종료 등)는 반복하지 않고, 일시 오류·타임아웃은 2초 뒤 재시도.
        if (st === 400 || st === 403 || st === 404 || st === 409) return;
        autoCloseRef.current = "";
      }
    };
    tryClose();
    const timer = setInterval(tryClose, 2000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isRace, deadlineAt, status, room.id]);

  const submittedLive = players.filter((player) => player.status === "submitted").length;
  // My own live progress first, then any player whose RTDB node carries a prompt.
  const livePrompt = liveProgress?.prompt || players.find((player) => player.currentPrompt)?.currentPrompt || "";
  const broadcastKey = [
    room.code,
    status,
    room.red_score,
    room.blue_score,
    scoreTotals.red,
    scoreTotals.blue,
    round,
    players.length,
    stats.readyCount,
    submittedLive,
    tickerRef.current.length,
    livePrompt,
    liveProgress?.combo,
    liveProgress?.accuracy,
    JSON.stringify(liveProgress?.liveView || null),
    players
      .map(
        (player) =>
          `${player.uid}:${player.name || ""}:${player.score}:${player.roundScore ?? ""}:${player.roundIndex ?? ""}:${
            player.status
          }:${player.elapsedMs}:${player.currentPrompt || ""}:${player.ready ? 1 : 0}:${player.combo ?? 0}:${
            player.accuracy ?? 0
          }:${player.questionIndex ?? ""}:${player.totalQuestions ?? ""}:${player.liveView?.gameId || ""}:${
            player.liveView?.questionIndex ?? ""
          }:${player.liveView?.lastResult || ""}:${player.liveView?.currentInput || ""}:${
            player.liveView?.selectedOption || ""
          }:${player.liveView?.combo ?? player.combo ?? ""}:${player.liveView?.score ?? ""}`,
      )
      .join(","),
  ].join("|");

  // 2026-12-28 ⚡: 중계 스냅샷은 300ms 디바운스 + 한 번에 하나만 전송한다.
  // (타이핑 중 liveProgress.liveView 가 글자마다 바뀌어 publishBroadcast 트랜잭션이 겹치면
  //  Firestore failed-precondition 재시도가 폭주해 방 저장 전체가 밀렸다 — 빠른 대전 한 판이
  //  30초가 넘게 끝나지 않던 원인. 같은 경로에 동시에 두 트랜잭션을 보내지 않으면 바로 성공한다.)
  const broadcastTimerRef = useRef(0);
  const broadcastBusyRef = useRef(false);
  const broadcastPendingRef = useRef(null);
  const broadcastFlushRef = useRef(null);
  broadcastFlushRef.current = () => {
    if (broadcastBusyRef.current) return;
    const next = broadcastPendingRef.current;
    if (!next) return;
    broadcastPendingRef.current = null;
    broadcastBusyRef.current = true;
    publishBroadcast(next.code, next.payload)
      .catch(() => null)
      .finally(() => {
        broadcastBusyRef.current = false;
        if (broadcastPendingRef.current) {
          // 남은 최신 스냅샷이 있으면 잠깐 뒤 한 번만 — 연속 변경 중에도 트랜잭션이 겹치지 않는다.
          broadcastTimerRef.current = setTimeout(() => {
            broadcastTimerRef.current = 0;
            broadcastFlushRef.current?.();
          }, 150);
        }
      });
  };

  useEffect(() => {
    // 2026-12-21 KHUN92: 중계 스냅샷은 단일 작성자(호스트)만 올린다 — 4대의 폰이
    // 서로 낡은 값으로 덮어쓰던 문제 방지(rev 단조 가드도 publishBroadcast 안에 있음).
    if (!room?.code || !room?.id || !isHost) return;
    broadcastPendingRef.current = {
      code: room.code,
      payload: broadcastSnapshot({
        // H-6 + KHUN92: 점수 단일 기준 — GameScore 합계 + 상한 걸린 이번 판 점수.
        room: {
          ...room,
          status,
          red_score: liveTotals.red,
          blue_score: liveTotals.blue,
        },
        players,
        round,
        total: isRelay ? relay.length : 1,
        question: {
          prompt: livePrompt,
          options: liveProgress?.liveView?.options || [],
          gameId: liveProgress?.liveView?.gameId || activeGameId || gameForStart,
          index: liveProgress?.liveView?.questionIndex ?? round,
          total: liveProgress?.liveView?.totalQuestions || (isRelay ? relay.length : 1),
        },
        ticker: tickerRef.current,
        submittedCount: submittedLive,
        maxMs: roundMsOf(activeGameId || gameForStart),
      }),
    };
    if (broadcastTimerRef.current) clearTimeout(broadcastTimerRef.current);
    broadcastTimerRef.current = setTimeout(() => {
      broadcastTimerRef.current = 0;
      broadcastFlushRef.current?.();
    }, 300);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [broadcastKey, isHost]);

  useEffect(
    () => () => {
      if (broadcastTimerRef.current) clearTimeout(broadcastTimerRef.current);
      broadcastTimerRef.current = 0;
    },
    [],
  );

  // 중계·다른 기기 화면이 곧바로 읽도록 진행 중 팀 점수를 방 노드에도 남긴다.
  useEffect(() => {
    if (!room?.code || !isHost) return undefined;
    const timer = setTimeout(() => {
      publishLiveScores(room.code, liveTotals.red, liveTotals.blue).catch(() => {});
    }, 120);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room?.code, isHost, status, liveTotals.red, liveTotals.blue]);

  const raceStartRef = useRef("");
  const gamePaneRef = useRef(null);

  // ── 2026-12-25 (N4): 방이 바뀌면 이전 방의 모든 일시 상태를 비운다 ─────────────────
  // 같은 라우트(/rooms/$code)에서 다음 경기 방으로 이동하면 컴포넌트가 재마운트되지 않아
  // 이전 방의 “60초 마감…”·“5게임 완료…” 문구, 티커, 마감 시각, 점수 하한이 새 방에
  // 잔상으로 남았다(8강 첫 화면 “5게임 완료”, 결승 첫 화면 “60초 마감” 배너).
  // rooms.$code.jsx 의 key={room.id} 로도 새로 마운트되고, 여기서는 이중 안전장치로 지운다.
  const lastRoomIdRef = useRef(room.id);
  useEffect(() => {
    if (!room?.id || lastRoomIdRef.current === room.id) return;
    lastRoomIdRef.current = room.id;
    if (messageTimerRef.current) clearTimeout(messageTimerRef.current);
    messageTimerRef.current = 0;
    setMessage("");
    setError("");
    setLiveProgress(null);
    setHiddenGame("");
    setMyRaceRound(1);
    setRunKey((key) => key + 1);
    setConfirmWinner("");
    setClosed("");
    setJoiningCue(false);
    setLeaving(false);
    setBracketInfo({ tournament: null, bracketMatch: null, nextMatch: null });
    tickerRef.current = [];
    autoJoinedRef.current = "";
    autoJoinRef.current = "";
    seatSyncRef.current = "";
    flippedRef.current = "";
    autoRoundRef.current = "";
    raceStartRef.current = "";
    advanceGuardRef.current = "";
    deadlineAnchorRef.current = { roomId: room.id, at: 0 };
    scoreFloorRef.current = { key: "", bySide: { red: {}, blue: {} } };
    playerFloorRef.current = { key: "", byEmail: {} };
    simBaseRef.current = { red: 0, blue: 0 };
  }, [room?.id]);

  // ── 2026-12-25 (N6): 새 게임/라운드가 시작되면 게임 패널 맨 위로 스크롤을 되돌려 ─────
  // 모바일에서 이전 라운드 입력창 포커스로 내려간 스크롤 위치탓에 문제 프롬프트·진행바가
  // 고정 점수바 위에 가려지던 결승 G2 1·2번(단어 칩만 보이던 순간)을 막는다.
  useEffect(() => {
    if (status !== "live" || !playGameId) return undefined;
    const node = gamePaneRef.current;
    if (!node || typeof node.scrollIntoView !== "function") return undefined;
    const timer = setTimeout(() => {
      try {
        node.scrollIntoView({ block: "start", behavior: "auto" });
      } catch {
        /* noop */
      }
    }, 60);
    return () => clearTimeout(timer);
  }, [status, playGameId, runKey, myRaceRound]);

  // 2026-12-21 KHUN92: 대회 릴레이에서 runStartRef 는 "내가 이 라운드를 실제로 시작한
  // 순간(serverNow)"으로 라운드마다 새로 잡는다 — room.started_at(방 시작 시각)을 쓰지 않는다.
  useEffect(() => {
    if (!isRace || status !== "live" || raceDone) return;
    const key = `${room.id}:${myRaceRound}`;
    if (raceStartRef.current === key) return;
    raceStartRef.current = key;
    runStartRef.current = serverNow();
    setLiveProgress(null);
    setHiddenGame("");
    // 2026-12-22: 새 라운드가 시작되면 직전 "GAME n/5 완료" 안내가 남아 있지 않게 지운다.
    setMessage((cur) => (/^GAME \d+\/\d+/.test(String(cur || "")) ? "" : cur));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isRace, status, raceDone, room.id, myRaceRound]);

  // 2026-12-21 KHUN92: 결과 화면의 다음 라운드 버튼을 위해 대회·대진 정보를 읽는다.
  useEffect(() => {
    let alive = true;
    if (!room?.tournament_id) {
      setBracketInfo({ tournament: null, bracketMatch: null, nextMatch: null });
      return undefined;
    }
    if (status !== "finished") return undefined;
    const load = async () => {
      try {
        const [tour, page] = await Promise.all([
          withTimeout(base44.entities.Tournament.get(room.tournament_id), 6000, "Tournament").catch(() => null),
          withTimeout(
            base44.entities.BracketMatch.filter({ tournament_id: room.tournament_id }, { limit: 200 }),
            6000,
            "BracketMatch",
          ).catch(() => ({ items: [] })),
        ]);
        if (!alive) return;
        const matches = page?.items || [];
        const code = String(room.code || "").toUpperCase();
        const match =
          matches.find((m) => String(m.room_code || "").toUpperCase() === code) ||
          matches.find((m) => m.id === room.bracket_match_id) ||
          (tour?.bracket || []).find((m) => String(m.room_code || "").toUpperCase() === code) ||
          null;
        const nextKey = match?.next_match_key || match?.next_match_id || "";
        const nextMatch = nextKey
          ? matches.find((m) => m.match_key === nextKey || m.id === nextKey) ||
            (tour?.bracket || []).find((m) => m.match_key === nextKey) ||
            null
          : null;
        setBracketInfo({ tournament: tour, bracketMatch: match, nextMatch });
      } catch {
        /* 결과 화면은 대진 정보 없이도 동작한다 */
      }
    };
    load();
    const timer = setInterval(load, 8000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [room?.tournament_id, room?.code, room?.bracket_match_id, status]);

  // H-5: 상대 팀이 먼저 5게임을 마쳐 60초 마감이 걸린 순간 — 큰 배너로 알린다.
  // 2026-12-25 (N7): 먼저 완주한 본인 팀 화면에는 “상대 팀 완주!”가 아니라 “내 팀 완주!”를 보여 준다.
  const opponentDoneBanner = isRace && status === "live" && deadlineAt > 0 && deadlineLeft > 0 && (
    <div
      className={`rounded-2xl border-2 px-4 py-3 text-center max-sm:px-3 max-sm:py-1.5 ${
        raceDone ? "border-emerald-400/60 bg-emerald-400/15" : "animate-pulse border-rose-400/70 bg-rose-500/20"
      }`}
      data-testid="race-deadline-banner"
      data-race-done={raceDone ? "mine" : "opponent"}
    >
      <p className={`font-display text-[20px] font-black tracking-[0.04em] max-sm:text-[13px] ${raceDone ? "text-emerald-100" : "text-rose-100"}`}>
        {raceDone
          ? `내 팀 완주! 상대 팀을 기다리는 중 · ${deadlineLeft}초 뒤 마감됩니다`
          : `상대 팀 완주! ${deadlineLeft}초 남음 — 최대한 빨리 제출하세요!`}
      </p>
      <p className="mt-1 text-[12px] text-slate-200 max-sm:hidden">
        {raceDone
          ? "상대 팀이 마치지 않으면 그 시점 점수로 경기가 종료됩니다."
          : "60초가 지나면 그 시점 점수로 경기가 끝나요. 지금 점수도 계속 반영됩니다."}
      </p>
    </div>
  );

  const finishBar = isHost && playable && status === "live" && !room.tournament_id && (
    <div className="panel flex flex-wrap items-center justify-between gap-2 px-4 py-3">
      <span className="text-[11px] text-slate-500">호스트 전용 · 양 팀 점수를 확정하고 경기를 종료합니다.</span>
      <div className="flex gap-1.5">
        <button
          type="button"
          onClick={() => handleFinish("red")}
          disabled={busy}
          className="rounded-lg border border-rose-400/40 bg-rose-500/10 px-3 py-1.5 text-[11px] font-medium text-rose-200 transition hover:bg-rose-500/20 disabled:opacity-60"
        >
          RED 승
        </button>
        <button
          type="button"
          onClick={() => handleFinish("blue")}
          disabled={busy}
          className="rounded-lg border border-cyan-400/40 bg-cyan-400/10 px-3 py-1.5 text-[11px] font-medium text-cyan-200 transition hover:bg-cyan-400/20 disabled:opacity-60"
        >
          BLUE 승
        </button>
        <button
          type="button"
          onClick={() => handleFinish()}
          disabled={busy}
          className="inline-flex items-center gap-1.5 rounded-lg bg-amber-400 px-3 py-1.5 font-display text-[11px] font-semibold text-[#1a1204] transition hover:bg-amber-300 disabled:opacity-60"
        >
          {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Trophy className="h-3 w-3" />}
          점수 확정
        </button>
      </div>
    </div>
  );

  const presentCount = players.filter((player) => player && (player.team === "red" || player.team === "blue")).length;
  const requiredCount = requiredPlayersOf(room);
  // 참가자 3단계 불빛: 1 준비 버튼 → 2 기다리기(입장 N/M명) → 3 게임 시작
  const lightStep = status === "live" || status === "finished" ? 3 : ready ? (stats.allReady ? 3 : 2) : 1;

  // 2026-12-21 KHUN92: 명단에 없는 이메일로 들어온 경우 — 작은 "관전 중" 대신 큰 노란 경고 카드.
  const hasRoster = rosterEmails.length > 0 || (room.red_names || []).length > 0 || (room.blue_names || []).length > 0;
  const wrongEmail = Boolean(user?.email) && !mySide && rosterSide === null && hasRoster;
  const joinedNow = Boolean(me?.joined);
  const playedRoundNow = isRace ? myRaceRound : round;
  const myRoundScoreShown =
    liveProgress?.roundScore != null
      ? liveProgress.roundScore
      : Number(
          rowsOfPlayer(scores, user?.email).find((row) => Number(row.round_index || 1) === Number(playedRoundNow))?.score,
        ) || 0;
  // 대회·릴레이 방에서는 결과 화면의 [다시 하기]/[나가기]를 숨기고 자동 전환 안내만 보여 준다.
  const matchFlow = isRelay || room.tournament_id
    ? {
        message: isRace
          ? myRaceRound <= relay.length
            ? tUi("다음 게임 자동 이동 중…", { next: myRaceRound, total: relay.length })
            : tUi("게임 완료 · 상대 대기 중", { total: relay.length })
          : tUi("결과 집계 중…"),
      }
    : null;
  const switchAccount = () => {
    try {
      base44.auth.logout(appUrl("/login"));
    } catch {
      logout?.();
    }
  };

  const chat = (
    <RoomChat
      room={room}
      user={user}
      mySide={mySide}
      name={myName}
      photo={myPhoto}
      height={status === "waiting" ? "h-[300px]" : "h-[240px]"}
      bare={status !== "waiting"}
    />
  );

  const teams = (
    <div className="grid gap-3 sm:grid-cols-[1fr_auto_1fr] sm:items-center">
      <RoomTeamPanel
        side="red"
        room={room}
        players={players}
        teamSize={teamSize}
        directory={directory}
        totals={totals}
        liveTotals={liveTotals}
        scoreBoard={scoreBoard}
        mySide={mySide}
        busy={busy}
        onJoin={join}
        playable={playable && status === "waiting"}
      />
      <div className="flex items-center justify-center py-1 sm:flex-col">
        <span className="font-display text-lg font-bold tracking-[0.2em] text-slate-600">VS</span>
        <span className="ml-2 font-display text-[9px] uppercase tracking-[0.2em] text-slate-600 sm:ml-0 sm:mt-1">
          {mySide ? tUi("{side} 소속", { side: mySide.toUpperCase() }) : tUi("관전 중")}
        </span>
      </div>
      <RoomTeamPanel
        side="blue"
        room={room}
        players={players}
        teamSize={teamSize}
        directory={directory}
        totals={totals}
        liveTotals={liveTotals}
        scoreBoard={scoreBoard}
        mySide={mySide}
        busy={busy}
        onJoin={join}
        playable={playable && status === "waiting"}
      />
    </div>
  );

  // 방에 머무는 동안 로비에 생존 신호를 남긴다(중계화면은 최근 3분 신호가 있는 방만 오픈으로 본다).
  // M-2: playersCount 는 실제 입장자 수(players.length) — 로스터 수(6)를 넣지 않는다.
  useEffect(() => {
    if (!room?.code) return undefined;
    const beat = () => publishLobbyHeartbeat(room, players.length);
    beat();
    const timer = setInterval(beat, 25000);
    return () => clearInterval(timer);
  }, [room?.code, room?.red_emails, room?.blue_emails, players.length]);

  // M-1: 30초 하트비트 — arenaV5/presence/<uid> lastSeen + 방 플레이어 노드 lastSeen
  // 컨트롤 타워가 이 초록불(90초 이내)로 온라인/미접속을 보여 준다.
  useEffect(() => {
    if (!room?.code || !user?.id) return undefined;
    const beat = () => {
      publishPresence(user, { roomCode: room.code, tournamentId: room.tournament_id || "" }).catch(() => {});
      if (me) publishPlayer(room.code, user.id, { lastSeen: serverNow() }).catch(() => {});
    };
    beat();
    const timer = setInterval(beat, 30000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room?.code, room?.tournament_id, user?.id, Boolean(me)]);

  useEffect(() => {
    if (!room?.code || !isHost) return undefined;
    armLobbyAutoCleanup(room.code);
    return undefined;
  }, [room?.code, isHost]);

  // 2026-12-22: 휴대폰에서 경기 중에는 문제 카드를 첫 화면 맨 위에 고정한다.
  // 상단 헤더·팀 카드·안내 박스를 모바일에서 숨기고 1줄 점수 바만 남긴다(데스크톱은 그대로).
  const livePlaying =
    status === "live" &&
    Boolean(mySide || me) &&
    Boolean(playGameId) &&
    hiddenGame !== playGameId &&
    !(isRace && raceDone);

  return (
    <div
      className={`mx-auto max-w-5xl pb-16 ${
        livePlaying ? "bl-room-play space-y-2 max-sm:-mt-3 max-sm:pb-8 sm:space-y-4" : "space-y-4"
      }`}
    >
      {/* 🔥 AI 라이벌 경기 도중·종료 뒤 실제 도전자가 대기열에 잡히면 — 화면 맨 위, 겹치지 않는 작은 배너 + 원클릭 대결 전환 */}
      {quickAiRoom && quickChallenger && (
        <div
          data-testid="quickmatch-human-banner"
          role="status"
          className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-400/70 bg-gradient-to-r from-[#2b1c07] via-[#211607] to-[#161006] px-3.5 py-2.5 shadow-[0_14px_36px_-10px_rgba(0,0,0,0.95)] ${
            // 게임 중(데스크톱)에는 화면이 게임 패널로 스크롤돼 있어도 헤더 바로 아래에 붙어 보이게.
            // (모바일은 점수 바가 top-16 에 고정이라 겹치지 않게 흐름 그대로 — 한 화면에 다 보인다)
            livePlaying ? "sm:sticky sm:top-16 sm:z-30" : ""
          }`}
        >
          <p className="min-w-0 flex-1 text-[12px] font-bold leading-snug text-amber-50 sm:text-[13px]">
            {quickChallenger.kind === "invited"
              ? translateUi("🔥 실제 도전자 입장! 지금 바로 붙을까요?", lang)
              : translateUi("🔥 실제 도전자 입장! 다음 판 바로 붙을까요?", lang)}
            {quickChallenger.entry?.name ? (
              <span className="ml-1.5 font-medium text-amber-100/80">{quickChallenger.entry.name}</span>
            ) : null}
          </p>
          <button
            type="button"
            data-testid="quickmatch-switch-btn"
            onClick={quickSwitchToHuman}
            disabled={quickSwitchBusy}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-amber-300 px-4 py-2 font-display text-xs font-black text-[#1a1204] transition hover:bg-amber-200 active:scale-95 disabled:opacity-60"
          >
            {quickSwitchBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Swords className="h-3.5 w-3.5" />}
            {translateUi("대결하기", lang)}
          </button>
        </div>
      )}
      {closed && (
        <div className="fixed inset-x-0 top-0 z-[120] flex justify-center px-4 pt-3">
          <RoomClosedNotice />
        </div>
      )}
      <div className={`${livePlaying ? "hidden sm:flex " : "flex "}flex-wrap items-start justify-between gap-3`}>
        <div>
          {room.rental_org && (
            <div className="mb-1.5 flex items-center gap-2">
              {room.rental_logo ? (
                <img src={room.rental_logo} alt={room.rental_org} className="h-7 w-7 rounded-lg border border-white/15 bg-white object-contain p-0.5" />
              ) : (
                <span
                  className="grid h-7 w-7 place-items-center rounded-lg font-display text-[11px] font-bold text-[#04101a]"
                  style={{ background: room.rental_color || "#22d3ee" }}
                >
                  {String(room.rental_org).slice(0, 1)}
                </span>
              )}
              <span className="font-display text-[10px] uppercase tracking-[0.16em] text-slate-300">
                {room.rental_org} · 기관 대회
              </span>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5 font-display text-[9px] uppercase tracking-[0.18em] text-slate-400">
              {room.mode} · {isRelay ? "5판 릴레이" : "단판"}
            </span>
            {room.difficulty && (
              <span className="rounded-full border border-violet-400/25 bg-violet-500/10 px-2.5 py-0.5 font-display text-[9px] uppercase tracking-[0.18em] text-violet-200">
                {translateUi(roomLevel === "all" ? "전체 혼합" : DIFFICULTY_MAP[roomLevel]?.ko || "")}
              </span>
            )}
            {perGameCount > 0 && (
              <span className="rounded-full border border-emerald-400/25 bg-emerald-500/10 px-2.5 py-0.5 font-display text-[9px] uppercase tracking-[0.18em] text-emerald-200">
                {translateUi(`게임당 ${perGameCount}문제`)}
              </span>
            )}
            {room.quick_match && (
              <span
                data-testid="quick-match-room-badge"
                className="rounded-full border border-cyan-400/40 bg-cyan-400/15 px-2.5 py-0.5 font-display text-[9px] uppercase tracking-[0.18em] text-cyan-100"
              >
                ⚡ {translateUi("빠른 대전", lang)}
              </span>
            )}
            {botRoom && (
              <span
                data-testid="ai-rival-badge"
                className="rounded-full border border-fuchsia-400/50 bg-fuchsia-500/20 px-2.5 py-0.5 font-display text-[9px] uppercase tracking-[0.18em] text-fuchsia-100"
              >
                {room.quick_match ? translateUi("🤖 AI 라이벌", lang) : translateUi("🤖 AI 봇 대결", lang)}
              </span>
            )}
            <span className={`rounded-full border px-2.5 py-0.5 font-display text-[9px] uppercase tracking-[0.18em] ${statusUi.tone}`}>
              {statusUi.text}
            </span>
            {room.round_label && (
              <span className="rounded-full border border-amber-400/25 bg-amber-400/10 px-2.5 py-0.5 font-display text-[9px] uppercase tracking-[0.18em] text-amber-200">
                {room.round_label}
              </span>
            )}
            {timerEndsAt > 0 && remaining > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full border border-cyan-400/30 bg-cyan-400/10 px-2.5 py-0.5 font-display text-[9px] tabular-nums tracking-[0.18em] text-cyan-200">
                <Timer className="h-3 w-3" /> {Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, "0")}
              </span>
            )}
          </div>
          <h1 className="mt-2 text-xl font-bold text-white sm:text-2xl"><RoomTitle title={room.title} /></h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-col items-end gap-0.5">
            <span className="font-display text-[9px] tracking-[0.14em] text-amber-300/80">
              HOST {directory.forEmail(room.host_email)?.name || room.host_name || "-"}
            </span>
            <span className="font-display text-[10px] tracking-[0.16em] text-slate-400">
              READY {stats.readyCount}/{stats.balanced ? stats.balancedRequired : stats.required}
            </span>
            {status === "waiting" && stats.present < stats.required && (
              <span className="font-display text-[9px] tracking-[0.14em] text-slate-600">
                {tUi("{present}/{required} 입장", { present: stats.present, required: stats.required })}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={copyCode}
            className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 font-display text-xs tracking-[0.2em] text-cyan-300 transition hover:border-cyan-400/40"
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {room.code}
          </button>
          <button
            type="button"
            onClick={shareRoomInvite}
            className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/30 bg-cyan-400/10 px-3 py-2 font-display text-[11px] font-semibold text-cyan-200 transition hover:bg-cyan-400/20"
          >
            📤 {room.language === "en" ? "Share invite" : "초대 공유"}
          </button>
          {status === "waiting" && !mySide && openSlots("red") > 0 && (
            <button
              type="button"
              onClick={() => join("red")}
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-400/40 bg-rose-500/10 px-3 py-2 font-display text-[11px] font-semibold text-rose-200 transition hover:bg-rose-500/20 disabled:opacity-60"
            >
              <Users className="h-3.5 w-3.5" /> RED로 참가
            </button>
          )}
          {status === "waiting" && !mySide && openSlots("blue") > 0 && (
            <button
              type="button"
              onClick={() => join("blue")}
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/40 bg-cyan-400/10 px-3 py-2 font-display text-[11px] font-semibold text-cyan-200 transition hover:bg-cyan-400/20 disabled:opacity-60"
            >
              <Users className="h-3.5 w-3.5" /> BLUE로 참가
            </button>
          )}
          <button
            type="button"
            onClick={requestLeave}
            disabled={leaving}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-2 font-display text-[11px] font-semibold text-rose-200 transition hover:bg-rose-500/20 disabled:opacity-60"
          >
            <LogOut className="h-3.5 w-3.5" /> 방 나가기
          </button>
          {user?.role === "admin" && (
            <Link
              to="/broadcast" search={{ code: room.code }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-2 font-display text-[11px] font-semibold text-rose-200 transition hover:bg-rose-500/20"
            >
              <Radio className="h-3.5 w-3.5" /> 방송
            </Link>
          )}
        </div>
      </div>

      <RoomWalkoverNotice room={room} present={presentCount} status={status} />

      {wrongEmail && (
        <div
          data-testid="wrong-email-warning"
          className="rounded-2xl border-4 border-amber-300 bg-amber-300/15 px-4 py-5 text-center shadow-[0_0_36px_-6px_rgba(251,191,36,0.9)]"
        >
          <p className="text-2xl font-black leading-tight text-amber-100 sm:text-3xl">
            ⚠️ {tUi("이 방 명단에 없는 이메일이에요!")}
          </p>
          <p className="mt-2 break-all text-sm font-semibold text-amber-50">
            {tUi("현재")}: {user?.email}
          </p>
          <button
            type="button"
            onClick={switchAccount}
            data-testid="btn-switch-account"
            className="mt-4 rounded-xl bg-amber-300 px-6 py-3 font-display text-sm font-black text-[#1a1204] shadow-[0_0_24px_-4px_rgba(251,191,36,0.95)] transition hover:bg-amber-200 active:scale-95"
          >
            🔄 {tUi("로그아웃 · 계정 바꾸기")}
          </button>
        </div>
      )}

      {status === "finished" && (
        <RoomResultPanel
          room={room}
          mySide={mySide}
          scores={scores}
          players={players}
          games={isRelay ? relay : []}
          teamSize={teamSize}
          tournament={bracketInfo.tournament}
          bracketMatch={bracketInfo.bracketMatch}
          nextMatch={bracketInfo.nextMatch}
        />
      )}

      {status === "finished" && !mySide && (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-3 ${
            room.winner === "draw"
              ? "border-slate-500/30 bg-slate-500/10 text-slate-200"
              : room.winner === "red"
                ? "border-rose-400/40 bg-rose-500/10 text-rose-100"
                : "border-cyan-400/40 bg-cyan-400/10 text-cyan-100"
          }`}
        >
          <p className="inline-flex items-center gap-2 font-display text-sm font-bold">
            <Crown className="h-4 w-4" />
            {room.winner === "draw"
              ? "무승부"
              : `${sideDisplayName(room.winner)} 승리`}
          </p>
          <div className="text-right">
            <p className="font-display text-xs tabular-nums">
              {(room.red_score || 0).toLocaleString("en-US")} : {(room.blue_score || 0).toLocaleString("en-US")}
            </p>
            {room.winner_reason && room.winner_reason !== "manual" && (
              <p className="mt-0.5 font-display text-[10px] text-slate-300">
                {room.winner_reason === "time"
                  ? `${formatSeconds(room.red_elapsed_ms, lang)} vs ${formatSeconds(room.blue_elapsed_ms, lang)} · ${translateUi("시간 우위 승")}`
                  : room.winner_reason === "score"
                    ? "점수 우위 승"
                    : "점수·시간 동일 · 무승부"}
              </p>
            )}
          </div>
        </div>
      )}

      {/* 종료 결과 화면 아래쪽 배너(플레이 중에는 숨긴다). */}
      {status === "finished" && <AdBannerSlot placement="room" />}

      {error && <p className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">{error}</p>}
      {!connected && (
        <p
          data-testid="rtdb-reconnect-banner"
          role="status"
          className="rounded-xl border border-amber-400/40 bg-amber-400/10 px-4 py-2.5 text-xs font-semibold text-amber-200"
        >
          {tUi("연결 불안정 — 자동 재연결 중...")}
        </p>
      )}
      {message && (
        <p className="rounded-xl border border-emerald-400/30 bg-emerald-400/10 px-4 py-2.5 text-xs text-emerald-200">{message}</p>
      )}

      {status === "waiting" ? (
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
          <div className="space-y-3">
            {mySide && (
              <ParticipantLightGuide
                language={room.language}
                step={lightStep}
                present={presentCount}
                required={requiredCount}
                readyCount={stats.readyCount}
              />
            )}
            {teams}
            {isHost && user?.role === "admin" && (
              <div className="panel space-y-2 px-4 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-display text-[10px] font-semibold uppercase tracking-[0.2em] text-amber-300">
                    ADMIN · TEST BOTS
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => fillBots("fill")}
                      disabled={botBusy}
                      className="rounded-lg border border-amber-400/40 bg-amber-400/10 px-3 py-1.5 font-display text-[11px] font-semibold text-amber-200 transition hover:bg-amber-400/20 disabled:opacity-50"
                    >
                      봇 채우기
                    </button>
                    <button
                      type="button"
                      onClick={() => fillBots("spectate")}
                      disabled={botBusy}
                      className="rounded-lg border border-violet-400/40 bg-violet-500/10 px-3 py-1.5 font-display text-[11px] font-semibold text-violet-200 transition hover:bg-violet-500/20 disabled:opacity-50"
                    >
                      봇끼리만 대결
                    </button>
                    {botPlayers.length > 0 && (
                      <button
                        type="button"
                        onClick={clearBots}
                        disabled={botBusy}
                        className="rounded-lg border border-white/15 bg-white/[0.04] px-3 py-1.5 font-display text-[11px] font-semibold text-slate-300 transition hover:bg-white/[0.08] disabled:opacity-50"
                      >
                        봇 모두 내보내기
                      </button>
                    )}
                  </div>
                </div>
                {botPlayers.length > 0 && (
                  <p className="text-[11px] text-slate-500">
                    현재 봇 {botPlayers.length}명 · {botPlayers.map((bot) => bot.name || bot.email).join(", ")}
                  </p>
                )}
              </div>
            )}
            <RoomLobbyControls
              language={room.language}
              isRelay={isRelay}
              relay={relay}
              round={round}
              onRound={setRound}
              selectedGame={isRelay ? roundGame : selectedGame}
              onSelect={setSelectedGame}
              lockedGame={isRelay ? "" : gameForStart}
              isHost={isHost}
              stats={stats}
              onStart={startRound}
              mySide={mySide}
              ready={ready}
              onToggleReady={toggleReady}
              starting={starting}
              autoStart={Boolean(room.tournament_id)}
            />
            {isHost && isRelay && round < relay.length && roundPending && (
              <div className="panel flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                <span className="text-[11px] text-slate-500">
                  ROUND {round} 미제출 {rosterEmails.length - roundSubmitted}명 · 기다리지 않고 다음 라운드로 넘길 수 있습니다.
                </span>
                <button
                  type="button"
                  onClick={forceNextRound}
                  className="rounded-lg border border-cyan-400/40 bg-cyan-400/10 px-3 py-1.5 font-display text-[11px] font-semibold text-cyan-200 transition hover:bg-cyan-400/20"
                >
                  다음 라운드로
                </button>
              </div>
            )}
            {finishBar}
            {room.tournament_id && (
              <Link
                to="/tournaments/$tournamentId"
                params={{ tournamentId: room.tournament_id }}
                className="inline-flex items-center gap-1.5 text-[11px] text-amber-300 hover:text-amber-200"
              >
                <Trophy className="h-3 w-3" /> 토너먼트 브래킷 보기
              </Link>
            )}
            {/* 대기 중에만 배너: 플레이 중에는 집중을 방해하지 않는다. */}
            <AdBannerSlot placement="room" />
          </div>
          <div className="lg:sticky lg:top-20">{chat}</div>
        </div>
      ) : (
        <div className="space-y-3 max-sm:space-y-2">
          <div className={livePlaying ? "max-sm:hidden" : ""}>{teams}</div>

          {status === "live" && (mySide || me) && (
            <div
              className={`panel flex flex-wrap items-center justify-center gap-x-5 gap-y-1 px-4 py-2.5 ${
                livePlaying
                  ? "max-sm:sticky max-sm:top-16 max-sm:z-20 max-sm:h-11 max-sm:flex-nowrap max-sm:items-center max-sm:justify-between max-sm:gap-x-2 max-sm:overflow-hidden max-sm:rounded-xl max-sm:bg-[#070c1c]/95 max-sm:px-3 max-sm:py-0"
                  : ""
              }`}
              data-testid="live-score-hud"
            >
              {isRace && (
                <span className="hidden shrink-0 whitespace-nowrap font-display text-[11px] font-bold tracking-[0.06em] text-cyan-200 max-sm:inline">
                  G{Math.min(myRaceRound, relay.length)}/{relay.length}
                </span>
              )}
              <span className="whitespace-nowrap font-display text-[12px] font-bold tracking-[0.08em] text-slate-300 max-sm:text-[10px]">
                {tUi("이번 판 점수")}
                <b data-testid="hud-round-score" className="ml-1 text-[16px] tabular-nums text-amber-200 max-sm:ml-0.5 max-sm:text-[15px]">
                  {myRoundScoreShown}
                </b>
              </span>
              <span className="whitespace-nowrap font-display text-[12px] font-bold tracking-[0.08em] text-slate-300 max-sm:text-[10px]">
                {tUi("팀 합계(누적)")}
                <b data-testid="hud-team-red" className="ml-1 text-[16px] tabular-nums text-rose-200 max-sm:ml-0.5 max-sm:text-[15px]">
                  {liveTotals.red.toLocaleString("en-US")}
                </b>
                <span className="mx-1 text-slate-500 max-sm:mx-0.5">:</span>
                <b data-testid="hud-team-blue" className="text-[16px] tabular-nums text-cyan-200 max-sm:text-[15px]">
                  {liveTotals.blue.toLocaleString("en-US")}
                </b>
              </span>
              {isRace && deadlineAt > 0 && (
                <span className="hidden shrink-0 whitespace-nowrap font-display text-[11px] tabular-nums text-rose-300 max-sm:inline">
                  ⏱{deadlineLeft}s
                </span>
              )}
            </div>
          )}

          {isRace && status === "live" && (
            <div className={`panel flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 ${livePlaying ? "max-sm:hidden" : ""}`}>
              <span className="font-display text-[11px] tracking-[0.14em] text-cyan-200">
                GAME {Math.min(myRaceRound, relay.length)}/{relay.length} · {gameTitleOf(raceGameId || relay[relay.length - 1], room.language)}
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {relay.map((gameId, index) => (
                  <span
                    key={`${gameId}-${index}`}
                    className={`rounded-full px-2 py-0.5 font-display text-[9px] tracking-[0.1em] ${
                      index + 1 < myRaceRound || raceDone
                        ? "bg-emerald-400/20 text-emerald-200"
                        : index + 1 === myRaceRound
                          ? "bg-amber-400/25 text-amber-100"
                          : "bg-white/[0.06] text-slate-500"
                    }`}
                  >
                    {gameTitleOf(gameId, room.language)}
                  </span>
                ))}
              </div>
              {deadlineAt > 0 && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-400/50 bg-rose-500/15 px-2.5 py-1 font-display text-[10px] tabular-nums text-rose-200">
                  <Timer className="h-3 w-3" /> 상대 마감까지 {deadlineLeft}초
                </span>
              )}
            </div>
          )}

          {isRace && status === "live" && deadlineAt > 0 && deadlineLeft > 0 && opponentDoneBanner}
          {isRace && status === "live" && deadlineAt > 0 && deadlineLeft <= 0 && (
            <div className="rounded-2xl border border-amber-400/50 bg-amber-400/10 px-4 py-2.5 text-center text-[12px] text-amber-100">
              마감 시각이 지났습니다 — 경기를 확정하는 중입니다…
            </div>
          )}

          {status === "live" && (mySide || me) && playGameId && hiddenGame !== playGameId && missingLiveQuestion && (
            <div className="panel space-y-2 px-4 py-8 text-center" data-testid="room-question-resync">
              <span className="inline-flex items-center gap-2 text-sm font-semibold text-cyan-200">
                <Loader2 className="h-4 w-4 animate-spin" /> 문제를 불러오는 중…
              </span>
              <p className="text-xs text-slate-400">자동으로 다시 불러오고 있습니다. 잠시만 기다려 주세요.</p>
            </div>
          )}

          {status === "live" && botRoom && (
            <div
              data-testid="ai-rival-game-badge"
              role="note"
              className={`flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 rounded-xl border border-fuchsia-400/50 bg-fuchsia-500/15 px-3 py-1.5 text-center text-[11px] font-bold text-fuchsia-100 ${
                livePlaying ? "max-sm:py-1 max-sm:text-[10px]" : ""
              }`}
            >
              <span className="rounded-md bg-fuchsia-400/25 px-1.5 py-0.5 font-display text-[10px] tracking-[0.1em]">
                {translateUi("🤖 AI 라이벌", lang)}
              </span>
              <span className="font-medium text-fuchsia-100/85">
                {translateUi("연습 경기 · 공식 랭킹·대회 기록 제외", lang)}
              </span>
            </div>
          )}

          {status === "live" && (mySide || me) && playGameId && hiddenGame !== playGameId && !missingLiveQuestion && (
            <div ref={gamePaneRef} className="scroll-mt-36" data-testid="game-pane">
              <SaveStatusProvider saving={saving} matchFlow={matchFlow}>
                <GamePlayer
                  key={`${playGameId}-${runKey}`}
                  gameId={playGameId}
                  questions={activeQuestions}
                  count={perGameCount || undefined}
                  language={room.language === "en" ? "en" : "ko"}
                  seed={room.seed || room.id || ""}
                  roundIndex={isRace ? myRaceRound : round}
                  liveMatch
                  onComplete={handleComplete}
                  onProgress={handleProgress}
                  onRestart={() => setRunKey((key) => key + 1)}
                  onExit={() => setHiddenGame(playGameId)}
                />
              </SaveStatusProvider>
            </div>
          )}

          {isRace && raceDone && status === "live" && (
            <div className="panel space-y-2 px-4 py-6 text-center">
              <p className="font-display text-sm font-bold tracking-[0.12em] text-emerald-200">
                {relay.length}게임 완료
              </p>
              <p className="text-xs text-slate-400">
                {deadlineAt > 0
                  ? deadlineLeft > 0
                    ? `내 팀 완주! 상대 팀을 기다리는 중 · ${deadlineLeft}초 뒤 마감 · 그 시점 점수로 경기가 종료됩니다.`
                    : "마감 시각이 지났습니다 — 그 시점 점수로 경기를 확정합니다."
                  : "상대 팀이 5게임을 마치면 바로 마감됩니다."}
              </p>
              <p className="font-display text-2xl font-bold tabular-nums text-white">
                {(liveTotals.red || 0).toLocaleString("en-US")} : {(liveTotals.blue || 0).toLocaleString("en-US")}
              </p>
            </div>
          )}

          {status === "live" && !mySide && !me && !wrongEmail && (
            <div className="panel space-y-2 px-4 py-6 text-center">
              <p className="font-display text-sm font-bold tracking-[0.12em] text-cyan-200">관전 중</p>
              <p className="text-xs text-slate-500">
                경기가 진행 중입니다. 아래 팀 점수로 실시간 현황을 확인할 수 있습니다.
              </p>
              {user?.role === "admin" && (
                <Link
                  to="/broadcast" search={{ code: room.code }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-2 font-display text-[11px] font-semibold text-rose-200 transition hover:bg-rose-500/20"
                >
                  <Radio className="h-3.5 w-3.5" /> 중계 화면 열기
                </Link>
              )}
            </div>
          )}

          {status === "live" && playGameId && hiddenGame === playGameId && (
            <button
              type="button"
              onClick={() => setHiddenGame("")}
              className="panel w-full px-4 py-6 text-center text-xs text-cyan-300 transition hover:border-cyan-400/40"
            >
              라운드로 돌아가기
            </button>
          )}

          {status === "live" && !playGameId && !raceDone && (
            <p className="panel px-4 py-6 text-center text-xs text-slate-500" data-testid="room-game-resync">
              <Loader2 className="mr-1.5 inline h-3.5 w-3.5 animate-spin" /> 라운드를 준비하는 중입니다. 잠시만 기다려 주세요.
            </p>
          )}

          <div className="panel overflow-hidden">
            <button
              type="button"
              onClick={() => setChatOpen((open) => !open)}
              className="flex w-full items-center justify-between px-4 py-2.5 text-left"
            >
              <span className="inline-flex items-center gap-2 text-xs font-medium text-slate-200">
                <MessagesSquare className="h-3.5 w-3.5 text-cyan-300" /> 채팅
              </span>
              <span className="font-display text-[10px] uppercase tracking-[0.18em] text-slate-500">
                {chatOpen ? "닫기" : "열기"}
              </span>
            </button>
            {chatOpen && <div className="border-t border-white/10 p-2.5">{chat}</div>}
          </div>

          {finishBar}
        </div>
      )}

      {status === "countdown" && (
        <CountdownOverlay
          room={room}
          now={clockNow}
          language={lang}
          isPlayer={Boolean(mySide)}
          joined={joinedNow}
          onJoin={joinFromCue}
          joining={joiningCue}
          redNames={actualNamesFor("red")}
          blueNames={actualNamesFor("blue")}
        />
      )}
      {status === "live" && countdownEndsAt > 0 && clockNow < countdownEndsAt + START_FLASH_MS && (
        <CountdownOverlay
          room={room}
          now={clockNow}
          language={lang}
          isPlayer={Boolean(mySide)}
          joined
          redNames={actualNamesFor("red")}
          blueNames={actualNamesFor("blue")}
        />
      )}

      <LeaveRoomDialog
        open={leaveOpen}
        onOpenChange={setLeaveOpen}
        isHost={isHost}
        tournament={Boolean(room.tournament_id)}
        busy={leaving}
        onConfirm={leave}
      />
    </div>
  );
}