import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Copy, DoorOpen, Flag, Loader2, Lock, LogIn, LogOut, Play, RefreshCw, Trophy, Users } from "lucide-react";
import EscapeArena from "@/components/escape/EscapeArena";
import EscapeLeaderboard from "@/components/escape/EscapeLeaderboard";
import EscapeSpectatorMap from "@/components/escape/EscapeSpectatorMap";
import EscapeStatusBoard from "@/components/escape/EscapeStatusBoard";
import EscapeTeamScoreboard from "@/components/escape/EscapeTeamScoreboard";
import EscapeQuestionStage from "@/components/broadcast/EscapeQuestionStage";
import EscapeFirstFinishCelebration from "@/components/escape/EscapeFirstFinishCelebration";
import { fireWinConfetti } from "@/lib/confetti";
import { playFanfare, unlockAudio } from "@/lib/fanfare";
import { trackLiveActivity } from "@/lib/liveActivityTracker";
import { reportUserBlock } from "@/lib/errorReporter";
import { useAuth } from "@/lib/AuthContext";
import { ESCAPE_DOORS, ESCAPE_TEAMS, ESCAPE_TIERS, buildEscapeMap, escapeTeamModeOfSize, escapeTeamOf, escapeTeamSizeOfRoom, formatEscapeTime } from "@/lib/escapeRoom";
import {
  escapePlayerOf,
  escapeNameOf,
  escapeRoomCapacity,
  rememberEscapeName,
  closeEscapeRoom,
  claimEscapeFirstFinish,
  joinEscapeRoom,
  leaveEscapeRoom,
  markEscapeRoomLive,
  publishEscapeDoor,
  publishEscapeDraft,
  publishEscapeFinish,
  publishEscapePresence,
  publishEscapeResult,
  resolveEscapeHost,
  removeEscapeRoom,
  setEscapeHostWatching,
  startEscapeRoom,
  subscribeEscapeRoom,
  switchEscapeTeam,
  syncEscapeLobby,
} from "@/lib/escapeRoomData";
import { appPath, appUrl } from "@/lib/basePath";
import { ESCAPE_EVENT_TEAM_LABEL, readEscapeEventQuery } from "@/lib/escapeEvent";
import { hydrateDoorQuestions } from "@/lib/escapePool";
import { ESCAPE_COUNTDOWN_CAP_MS, escapeCountdownLeftMs, escapeRunStarted } from "@/lib/escapeRoster";
import { MISSION_BADGES, missionSummary, normalizeDoorMission } from "@/lib/escapeMissions";

export const Route = createFileRoute("/_authed/escape/room/$code")({
  head: () => ({
    meta: [
      { title: "방탈출 대기실 · BATTLE LINGO" },
      { name: "description", content: "25문항 방탈출 대기실. 방장이 시작하면 3·2·1 동시 출발합니다." },
    ],
  }),
  component: EscapeRoomPage,
});

const BOARD_REFRESH_MS = 3000;
// 참가할 수 있는 방 상태(대기·카운트다운·진행 중). 끝난 방(closed)·마감된 방에는 '늦게 합류'를 보여 주지 않는다.
const JOINABLE_STATUS = new Set(["waiting", "countdown", "live"]);

// 🔐 로그인·회원가입 필수 — 비로그인으로 초대 링크(/escape/room/$code)를 열면
// 게스트(게스트T9 등)로 자동 입장시키지 않고, 안내 카드 + [로그인 · 무료 회원가입하고 방 들어가기] 버튼을 보여 준다.
// 버튼은 지금 주소(쿼리 ?nick=·team=·from= 포함)를 returnTo 로 들고 /login 으로 가고,
// 로그인·회원가입을 마치면 그 주소로 자동 복귀해 대기실에 바로 합류한다.
function EscapeRoomPage() {
  const { code: rawCode } = Route.useParams();
  const code = String(rawCode || "").toUpperCase();
  const { user, isLoadingAuth } = useAuth();
  if (isLoadingAuth) {
    return (
      <div className="panel grid place-items-center gap-2 p-10 text-slate-400">
        <Loader2 className="h-5 w-5 animate-spin" />
        <p className="text-[11px]">대기실을 불러오는 중...</p>
      </div>
    );
  }
  if (!user) return <EscapeLoginGate code={code} />;
  return <EscapeRoomLobby code={code} user={user} />;
}

/** 비로그인 초대 링크 입장 안내 — 로그인/회원가입 뒤 원래 방(쿼리 포함)으로 자동 복귀한다. */
function EscapeLoginGate({ code }) {
  const navigate = useNavigate();
  const goLogin = () => {
    // 실제 주소창 주소(하위 경로 /battlelingo-app + 쿼리)를 그대로 되돌아올 주소로 넘긴다.
    const here = typeof window !== "undefined" ? window.location.pathname + window.location.search : `/escape/room/${code}`;
    navigate({ to: "/login", search: { returnTo: here } });
  };
  return (
    <div
      data-testid="escape-login-required"
      className="panel mx-auto max-w-xl space-y-4 border-cyan-400/30 bg-gradient-to-br from-cyan-500/[0.12] via-transparent to-violet-500/[0.10] p-6 text-center sm:p-8"
    >
      <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-cyan-400/15 text-cyan-200">
        <Lock className="h-7 w-7" />
      </span>
      <div className="space-y-1.5">
        <p className="eyebrow text-cyan-300/80">Escape Room · {code}</p>
        <h2 className="text-lg font-bold text-white sm:text-xl">방탈출 대회/대결에 참가하려면 로그인·회원가입이 필요해요</h2>
        <p className="text-[12px] leading-relaxed text-slate-400">
          초대받은 방 대기실에 들어가려면 먼저 로그인하거나 무료 회원가입을 해 주세요. 로그인·가입을 마치면 이 방으로 자동으로 돌아와 바로 합류합니다.
        </p>
      </div>
      <button
        type="button"
        data-testid="escape-login-cta"
        onClick={goLogin}
        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-cyan-400 px-5 py-3.5 font-display text-sm font-bold text-[#04101a] shadow-[0_10px_30px_-10px_rgba(34,211,238,0.9)] transition hover:bg-cyan-300 sm:w-auto"
      >
        <LogIn className="h-4 w-4" /> 로그인 · 무료 회원가입하고 방 들어가기
      </button>
      <p className="text-[11px] text-slate-500">
        로그인 없이 혼자 체험하려면{" "}
        <a href={appPath("/escape/practice")} className="font-semibold text-cyan-300 underline underline-offset-2">
          연습 모드
        </a>
        를 이용하세요.
      </p>
    </div>
  );
}

/** 🔒 잠금 방(학원·학교 전용) 입구 — 방장에게 받은 비밀번호를 넣거나, 초대 링크(열쇠 포함)로 들어온다. */
function EscapeLockGate({ room, error, onUnlock }) {
  const [pw, setPw] = useState("");
  const submit = (event) => {
    event.preventDefault();
    onUnlock(pw);
  };
  return (
    <div
      data-testid="escape-room-locked"
      className="panel mx-auto max-w-xl space-y-4 border-amber-400/35 bg-gradient-to-br from-amber-400/[0.10] via-transparent to-cyan-500/[0.06] p-6 text-center sm:p-8"
    >
      <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-amber-300/15 text-amber-200">
        <Lock className="h-7 w-7" />
      </span>
      <div className="space-y-1.5">
        <p className="eyebrow text-amber-200/80">Escape Room · {room.code}</p>
        <h2 className="text-lg font-bold text-white sm:text-xl">🔒 잠금 방 — 비밀번호 또는 초대 링크가 필요해요</h2>
        <p data-no-i18n className="text-sm font-semibold text-amber-100">{room.title}</p>
        <p className="text-[12px] leading-relaxed text-slate-400">
          학원·학교 전용 잠금 방입니다. 방장에게 받은 비밀번호를 입력하거나, 받은 초대 링크로 들어와 주세요.
        </p>
      </div>
      <form onSubmit={submit} className="flex flex-wrap items-center justify-center gap-2">
        <input
          data-testid="escape-lock-password"
          type="password"
          value={pw}
          onChange={(event) => setPw(event.target.value.slice(0, 24))}
          maxLength={24}
          placeholder="방 비밀번호"
          autoFocus
          className="w-44 rounded-xl border border-white/20 bg-[#040a18] px-3 py-2.5 text-center font-display text-sm text-white outline-none placeholder:text-slate-600 focus:border-amber-300/70"
        />
        <button
          type="submit"
          data-testid="escape-lock-submit"
          className="rounded-xl bg-amber-300 px-4 py-2.5 font-display text-sm font-bold text-[#1a1204] transition hover:bg-amber-200"
        >
          입장하기
        </button>
      </form>
      {error ? (
        <p data-testid="escape-lock-error" className="text-[11px] text-rose-400">
          {error}
        </p>
      ) : null}
      <p className="text-[11px] text-slate-500">초대 링크에는 방 열쇠가 들어 있어, 링크로 들어오면 비밀번호를 따로 넣지 않아도 됩니다.</p>
    </div>
  );
}

function EscapeRoomLobby({ code, user }) {
  const navigate = useNavigate();
  const player = useMemo(() => escapePlayerOf(user), [user]);
  // 🎮 경기 결과 화면에서 넘겨준 닉네임·팀 — 대기실 입장과 팀 배정에 그대로 쓴다.
  const incoming = useMemo(() => readEscapeEventQuery(), []);

  const [room, setRoom] = useState(null);
  const [loading, setLoading] = useState(true);
  const [boardPlayers, setBoardPlayers] = useState([]);
  // 내 화면의 즉시값(통과 문·오답) — 3초 순위표 스냅샷이 따라오기 전까지 내 행에 먼저 쓴다.
  const [myLive, setMyLive] = useState(null);
  const [result, setResult] = useState(null);
  // 🔑 방탈랭킹 저장 결과 — EscapeArena 가 완주 후 알려 준다(saved·guest·error).
  const [rankSave, setRankSave] = useState({ state: "idle" });
  const [tab, setTab] = useState("maze");
  const [selectedUid, setSelectedUid] = useState("");
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  // 팀 바꾸기 요청이 도는 동안 같은 버튼을 여러 번 누르지 않게 막는다(옮기는 중 표시).
  const [switchingTeam, setSwitchingTeam] = useState("");
  // 🔒 잠금 방 — 비밀번호를 맞혔거나 그 탭에서 이미 한 번 열었으면 들어간다(새로고침해도 유지).
  const [unlockedByPassword, setUnlockedByPassword] = useState(false);
  const [lockError, setLockError] = useState("");
  const [error, setError] = useState("");
  const [spectate, setSpectate] = useState(false);
  const joinedRef = useRef(false);
  // 중계 대상 — 사용자가 순위 행을 직접 눌렀는지. 직접 고른 선수는 자동 전환에서 건드리지 않는다.
  const pickedByUserRef = useRef(false);
  const lastBoardAt = useRef(0);
  const [now, setNow] = useState(Date.now());
  // ⏱ 기기 시계 오차 방어 — 방장 PC 시계와 내 기기 시계가 달라도 카운트다운·출발이 멈추지 않게.
  //  countdownAnchor: 내 화면에 카운트다운이 뜬 순간부터 최대 5초로 묶은 종료 시각(내 시계).
  //  localStart: 방이 live 가 됐을 때 내 시계 기준으로 잡은 출발선(시계가 느려 startedAt 이 미래일 때).
  const [countdownAnchor, setCountdownAnchor] = useState({ startedAt: 0, endsAt: 0 });
  const [localStart, setLocalStart] = useState({ startedAt: 0, at: 0 });
  // 내 닉네임 — 중계 화면에 이 이름이 따라다닌다(게스트도 구분되게).
  const [nickname, setNickname] = useState(() => incoming.nick || (user?.id ? player.name : escapeNameOf()));
  const displayName = (nickname || "").trim() || player.name;

  // 결과 화면이 넘겨준 닉네임은 저장해서 새로고침·새 탭에서도 유지한다.
  useEffect(() => {
    if (incoming.nick) rememberEscapeName(incoming.nick);
  }, [incoming.nick]);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const stop = subscribeEscapeRoom(code, (value) => {
      setRoom(value && value.code ? value : null);
      setLoading(false);
    });
    return () => stop?.();
  }, [code]);

  // 3초 간격으로만 순위표를 다시 그린다(읽기·렌더 부담 최소화).
  useEffect(() => {
    if (!room?.players) return;
    const stamp = Date.now();
    if (stamp - lastBoardAt.current < BOARD_REFRESH_MS) return;
    lastBoardAt.current = stamp;
    setBoardPlayers(Object.entries(room.players).map(([uid, value]) => ({ uid, ...value })));
  }, [room]);

  const me = room?.players?.[player.uid] || null;

  // 🎉 1등 완주 축하 — 방에 기록된 firstFinish(방마다 한 번)를 이 화면에서 처음 본 순간 딱 한 번 띄운다.
  //   폭죽(confetti) + 팡파레(효과음) + [닉네임] 님이 1등으로 탈출했습니다! 배너(3.8초 뒤 자동 닫힘)
  const firstFinish = room?.firstFinish && room.firstFinish.uid ? room.firstFinish : null;
  const [firstOpen, setFirstOpen] = useState(false);
  const firstCelebratedRef = useRef("");
  useEffect(() => {
    if (!firstFinish) return;
    const key = `${firstFinish.uid}|${Number(firstFinish.at) || 0}`;
    if (firstCelebratedRef.current === key) return;
    firstCelebratedRef.current = key;
    // 이미 한참 전에 난 1등(60초 이상 전) — 새로고침·늦은 입장 때 다시 띄우지 않는다.
    const age = Date.now() - (Number(firstFinish.at) || 0);
    if (age > 60000) return;
    try {
      const seen = window.sessionStorage.getItem(`bl.escape.firstFinishSeen.v1.${code}`);
      if (seen === key) return;
      window.sessionStorage.setItem(`bl.escape.firstFinishSeen.v1.${code}`, key);
    } catch {
      /* 저장소를 못 써도 이번 화면에는 띄운다 */
    }
    setFirstOpen(true);
    fireWinConfetti({ intensity: 1.5 });
    unlockAudio();
    playFanfare();
  }, [firstFinish?.uid, firstFinish?.at, code]); // eslint-disable-line react-hooks/exhaustive-deps

  // 브라우저 자동재생 정책 — 방 안에서 첫 클릭·키 입력이 있을 때 효과음 잠금을 풀어 둔다(팡파레가 바로 울리게).
  useEffect(() => {
    const wake = () => unlockAudio();
    window.addEventListener("pointerdown", wake, { passive: true });
    window.addEventListener("keydown", wake);
    return () => {
      window.removeEventListener("pointerdown", wake);
      window.removeEventListener("keydown", wake);
    };
  }, []);
  // 순위표 행 — 내 행은 상단 HUD와 같은 즉시값으로 덮어 3초 지연을 없앤다.
  const boardRows = useMemo(() => {
    if (!myLive) return boardPlayers;
    return boardPlayers.map((row) => (row.uid === player.uid
      ? { ...row, doors: Math.max(Number(row.doors) || 0, Number(myLive.doors) || 0), penalties: Number(myLive.penalties) || 0 }
      : row));
  }, [boardPlayers, myLive, player.uid]);
  // 🎮 결과 화면이 정해 준 팀으로 대기실에서 한 번만 맞춘다(그 팀이 이미 찼으면 자동 배정을 그대로 둔다).
  const teamAppliedRef = useRef(false);
  useEffect(() => {
    if (teamAppliedRef.current) return;
    if (!incoming.team || !room || !me) return;
    if (room.status !== "waiting") {
      teamAppliedRef.current = true;
      return;
    }
    if (escapeTeamSizeOfRoom(room) <= 0) {
      teamAppliedRef.current = true;
      return;
    }
    if (me.team === incoming.team) {
      teamAppliedRef.current = true;
      return;
    }
    teamAppliedRef.current = true;
    switchEscapeTeam(code, player.uid, incoming.team).catch(() => {});
  }, [room, me, incoming.team, code, player.uid]);
  // 방장 판별: uid → 방을 만든 브라우저 열쇠 → (방장이 명단에 없으면) 첫 참가자.
  const hostCheck = room ? resolveEscapeHost(room, player) : { isHost: false };
  const isHost = hostCheck.isHost;
  // 🔒 잠금 방(학원·학교 전용) — 방장 · 이미 들어온 선수 · 초대 링크(?invite=열쇠) · 비밀번호를 맞힌 사람만 들어간다.
  const lockedRoom = Boolean(room?.locked);
  const inviteParam = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("invite") || "" : "";
  const inviteOk = Boolean(room?.inviteKey) && inviteParam === room.inviteKey;
  const unlocked = !lockedRoom || isHost || Boolean(me) || inviteOk || unlockedByPassword;
  useEffect(() => {
    if (!lockedRoom || unlockedByPassword) return;
    try {
      if (window.sessionStorage.getItem(`bl.escape.unlocked.${code}`) === "1") setUnlockedByPassword(true);
    } catch {
      /* 저장소를 못 써도 비밀번호를 다시 넣으면 된다 */
    }
  }, [lockedRoom, unlockedByPassword, code]);
  const tryUnlock = (value) => {
    const input = String(value || "").trim();
    if (!input) {
      setLockError("비밀번호를 입력해 주세요.");
      return;
    }
    if (input !== String(room?.roomPassword || "")) {
      setLockError("비밀번호가 맞지 않습니다. 방장에게 다시 확인해 주세요.");
      return;
    }
    setLockError("");
    setUnlockedByPassword(true);
    try {
      window.sessionStorage.setItem(`bl.escape.unlocked.${code}`, "1");
    } catch {
      /* 저장소를 못 쓰면 이번 화면에서만 기억한다 */
    }
  };
  const hostMissing = Boolean(room?.hostUid) && !Object.keys(room?.players || {}).includes(room.hostUid);
  const roomStartedAt = Number(room?.startedAt) || 0;
  const roomLive = room?.status === "live";
  // 방 상태가 live 면 기기 시계와 무관하게 즉시 미로가 열린다(기기 시계가 몇 분 느린 참가자가 "곧 시작합니다"에 갇히던 버그).
  const started = escapeRunStarted(room, now);
  // 카운트다운은 내 화면에 카운트다운이 뜬 순간부터 최대 5초 — 방장 기기와의 시계 오차로 10초·1분씩 늘어나지 않게.
  const countdownLeft =
    room?.status !== "countdown" || !roomStartedAt
      ? 0
      : countdownAnchor.startedAt === roomStartedAt
        ? Math.min(ESCAPE_COUNTDOWN_CAP_MS, Math.max(0, countdownAnchor.endsAt - now))
        : escapeCountdownLeftMs(room, now);
  const showCountdown = Boolean(room?.status === "countdown" && countdownLeft > 0);
  // 카운트다운이 끝났는데도 live로 넘어가지 못한 경우(방장 화면이 닫혔거나 쓰기가 실패) — 누구든 다시 시작할 수 있게
  const startStuck = Boolean(room?.status === "countdown" && !showCountdown);
  // EscapeArena·순위표·관전 지도가 쓰는 출발 시각(내 기기 시계 기준).
  // 내 시계가 방장보다 느려 room.startedAt 이 아직 미래면 live 를 처음 본 순간을 출발선으로 삼는다
  // (그렇지 않으면 started=true 여도 EscapeArena 안의 이동 게이트(startAt <= Date.now())에 막혀 못 걷는다).
  const startAtClient = roomStartedAt
    ? localStart.startedAt === roomStartedAt
      ? Math.min(roomStartedAt, localStart.at)
      : roomLive
        ? Math.min(roomStartedAt, now)
        : roomStartedAt
    : 0;
  // 이번 판에서 남긴 위치만 복원한다 — 방을 다시 시작했는데 예전 판 위치로 끖고 가지 않게.
  const sameRunPos = me?.pos && (!startAtClient || Number(me?.seenAt || 0) >= startAtClient) ? me.pos : null;

  // 방장 화면이 출발 시각이 지났는지 확인해 상태를 live로 확정한다.
  useEffect(() => {
    if (!room || !isHost) return;
    if (room.status !== "countdown") return;
    if (!room.startedAt || now < room.startedAt) return;
    markEscapeRoomLive(code).catch(() => {});
  }, [room, isHost, now, code]);

  // ⏱ 기기 시계 오차 방어 — 카운트다운 종료 시각을 '내 화면에 뜬 순간 + 최대 5초'로 고정한다.
  // (기기 시계가 5분 느리면 startedAt - now 가 5분+3.2초가 되어 '5'에서 몇 분씩 멈추던 문제)
  useEffect(() => {
    if (room?.status !== "countdown" || !roomStartedAt) return;
    setCountdownAnchor((prev) => {
      if (prev.startedAt === roomStartedAt) return prev;
      const left = Math.min(Math.max(0, roomStartedAt - Date.now()), ESCAPE_COUNTDOWN_CAP_MS);
      return { startedAt: roomStartedAt, endsAt: Date.now() + left };
    });
  }, [room?.status, roomStartedAt]);

  // ⏱ 방이 live 가 되면 내 시계 기준 출발선을 한 번만 잡는다 — 시계가 느린 기기도 즉시 출발·경과 시간 계산.
  useEffect(() => {
    if (!roomLive || !roomStartedAt) return;
    setLocalStart((prev) => {
      if (prev.startedAt === roomStartedAt) return prev;
      return { startedAt: roomStartedAt, at: Math.min(roomStartedAt, Date.now()) };
    });
  }, [roomLive, roomStartedAt]);

  // 중계 목록 카드의 인원("2/6명")이 대기실과 어긋나지 않게, 방장 화면이 20초마다 로비 요약을
  // 방 기록에서 다시 쓴다(예전에 목록만 0/6명으로 남던 문제).
  useEffect(() => {
    if (!room || !isHost) return undefined;
    if (!["waiting", "countdown", "live"].includes(room.status)) return undefined;
    const timer = setInterval(() => {
      syncEscapeLobby(code).catch(() => {});
    }, 20000);
    return () => clearInterval(timer);
    // room 스냅샷은 1.2초마다 새 객체라, 상태가 바뀔 때만 타이머를 다시 건다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isHost, code, room?.status]);

  // 대기실 단계에서만 자동 입장한다. 이미 시작된 방은 관전(중계)이 기본이고,
  // 늦게 합류하려면 "참가하기"를 눌러야 한다.
  // 방장이 '선수로 안 뛰고 관전·진행만' 하기로 해 둔 방(hostWatching)이면 자동 입장하지 않는다.
  useEffect(() => {
    if (!room || spectate) return undefined;
    if (joinedRef.current) return undefined;
    if (room.status !== "waiting") return undefined;
    if (isHost && room.hostWatching) return undefined;
    // 🔒 잠금 방 — 비밀번호(또는 초대 링크의 열쇠)를 통과하기 전에는 선수로 입장하지 않는다.
    if (!unlocked) return undefined;
    joinedRef.current = true;
    // 정원이 찼으면 조용히 넘기지 않고 그 사실을 화면에 남긴다(관전은 그대로 가능).
    joinEscapeRoom(code, { ...player, name: displayName }).catch((err) => {
      const msg = err?.message || "";
      if (/가득/.test(msg)) {
        joinedRef.current = false;
        setError(msg);
      }
    });
    return undefined;
  }, [room, spectate, isHost, unlocked, code, player, displayName]);

  // 방장이 관전·진행만 하기로 해 둔 방(hostWatching)은 새로고침·다시 열기 후에도
  // 선수로 다시 들어가지 않고 관전 상태로 이어 간다.
  useEffect(() => {
    if (!room || !isHost) return;
    if (room.status !== "waiting") return;
    if (room.hostWatching && !joinedRef.current) setSpectate(true);
  }, [room, isHost]);

  const joinNow = async () => {
    joinedRef.current = true;
    setSpectate(false);
    try {
      rememberEscapeName(nickname);
      // 관전 중이던 방장이 선수로 돌아오면 '관전 중' 표시를 먼저 내린다.
      if (isHost && room?.hostWatching) await setEscapeHostWatching(code, false);
      await joinEscapeRoom(code, { ...player, name: displayName });
    } catch (err) {
      // 정원이 찼으면 그 사실을 그대로 알려 준다(조융한 실패 금지).
      setError(err?.message || "참가하지 못했습니다.");
      reportUserBlock({ site: "battlelingo", action: "room_join", code: err?.code || (/가득/.test(err?.message || "") ? "room-full" : "room-join-failed"), message: err?.message || "참가하지 못했습니다." });
    }
  };

  // 선수로 안 뛰고 관전·진행만 하기 — 선수 명단에서 빠지고(인원·팀 정원·완주 집계에서 제외),
  // 방장은 방·방장 권한(시작·방 닫기·초대 링크)을 그대로 유지한다.
  const startSpectating = async () => {
    setError("");
    setSpectate(true);
    joinedRef.current = true;
    try {
      if (isHost) await setEscapeHostWatching(code, true);
      await leaveEscapeRoom(code, player.uid, { keepRoom: true });
    } catch (err) {
      setError(err?.message || "관전으로 전환하지 못했습니다.");
    }
  };

  // 닉네임을 바꾸면 참가 기록에 바로 반영한다(중계 화면 이름도 같이 바뀐다).
  const applyNickname = async () => {
    const saved = rememberEscapeName(nickname);
    setNickname(saved);
    // 관전 중에는 선수로 다시 들어가지 않는다(이름만 저장).
    if (spectate) return;
    const nextName = saved || player.name;
    if (me?.name === nextName) return; // 이미 같은 이름이면 다시 쓰지 않는다(불필요한 쓰기·충돌 방지)
    try {
      await joinEscapeRoom(code, { ...player, name: nextName });
      joinedRef.current = true;
    } catch {
      /* noop */
    }
  };

  const mapSeed = Number(room?.mapSeed) || 0;
  const tierKey = `${room?.tierCounts?.easy ?? 12}-${room?.tierCounts?.normal ?? 10}-${room?.tierCounts?.boss ?? 3}`;
  const map = useMemo(() => {
    if (!room) return null;
    try {
      return buildEscapeMap(room.mapSeed, room.tierCounts || undefined);
    } catch {
      return null;
    }
    // 방 스냅샷은 1.2초마다 새 객체로 오므로, 미로는 seed가 바뀔 때만 다시 만든다(깜박임·낭비 방지).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapSeed, tierKey]);

  const questionKey = `${mapSeed}|${room?.questionSet?.length || 0}|${room?.language || "ko"}`;
  const questions = useMemo(
    () =>
      hydrateDoorQuestions(room?.questionSet || [], {
        seed: room?.mapSeed || 1,
        language: room?.language,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [questionKey],
  );

  const missionMix = useMemo(
    () =>
      missionSummary(
        (questions || [])
          .filter(Boolean)
          .map((question) => ({ kind: normalizeDoorMission(question, question.tier)?.kind || "choice" })),
      ),
    [questions],
  );

  const copyLink = async () => {
    // 🔒 잠금 방은 초대 링크에 열쇠(?invite=)를 넣어 보낸다 — 링크를 받은 사람은 비밀번호 없이 바로 들어온다.
    const invitePath = room?.locked && room?.inviteKey ? `/escape/room/${code}?invite=${encodeURIComponent(room.inviteKey)}` : `/escape/room/${code}`;
    try {
      await navigator.clipboard.writeText(appUrl(invitePath));
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  const start = async () => {
    setError("");
    // 팀전은 양 팀에 최소 1명씩 있어야 시작한다(빈 팀으로 달리면 그 팀은 아예 출발선에 서지 못한다).
    const size = escapeTeamSizeOfRoom(room);
    if (size) {
      const counts = { blue: 0, red: 0 };
      Object.values(room?.players || {}).forEach((entry) => {
        const team = escapeTeamOf(entry);
        if (team) counts[team] += 1;
      });
      if (!counts.blue || !counts.red) {
        const missing = !counts.blue ? (!counts.red ? "블루·레드" : "블루") : "레드";
        setError(`${missing} 팀에 선수가 없어 시작할 수 없습니다. 두 팀 모두 최소 1명이 필요합니다.`);
        return;
      }
    }
    setBusy(true);
    try {
      await startEscapeRoom(code, 3200);
    } catch (err) {
      setError(err?.message || "시작하지 못했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const leave = async () => {
    setBusy(true);
    try {
      if (isHost && !me) {
        // 관전 중인 방장이 나가기 — 선수 명단에 없으므로 방을 지우지 않는다.
        // 선수가 남아 있으면 방장 감시 표시만 내려 다음 사람이 이어받게 하고, 빈 방이면 정리한다.
        if (players.length) await setEscapeHostWatching(code, false);
        else await removeEscapeRoom(code);
      } else {
        await leaveEscapeRoom(code, player.uid);
      }
    } finally {
      setBusy(false);
      navigate({ to: "/escape" });
    }
  };

  const closeRoom = async () => {
    setBusy(true);
    try {
      await closeEscapeRoom(code);
    } finally {
      setBusy(false);
    }
  };

  const onDoorOpen = useCallback(
    (payload) => {
      publishEscapeDoor(code, player.uid, payload).catch(() => {});
    },
    [code, player.uid],
  );

  const onFinish = useCallback(
    (payload) => {
      setResult(payload);
      // 👥 관제탑 「실제 사람 실시간 활동」 — 방탈출 탈출 성공 = 완주 1건 (화면당 세션 1번 · QA·로봇 제외)
      try { trackLiveActivity("game_complete"); } catch (e) { /* 무시 */ }
      publishEscapeFinish(code, player.uid, payload).catch(() => {});
      // 🎉 가장 먼저 탈출한 선수라면 방에 "1등 완주"를 한 번만 기록한다 — 방 안·중계 화면의 축하 팡파레가 뜬다.
      claimEscapeFirstFinish(code, {
        uid: player.uid,
        name: me?.name || displayName,
        team: escapeTeamOf(me) || "",
        escapedMs: payload?.escapedMs,
      }).catch(() => {});
    },
    [code, player.uid, me, displayName],
  );

  // 위치·상태 스냅샷(3초/문 앞) — 중계 화면이 이 값으로 왼쪽 화면을 그린다.
  const onPresence = useCallback(
    (payload) => {
      publishEscapePresence(code, player.uid, payload).catch(() => {});
    },
    [code, player.uid],
  );

  // 중계 화면 실시간 입력(타이핑 글자·단어 칩·4지선다) — 300ms 디바운스로 선수 문서의 draft 에 올린다.
  const onDraft = useCallback(
    (payload) => {
      publishEscapeDraft(code, player.uid, payload).catch(() => {});
    },
    [code, player.uid],
  );

  // 제출 결과(정답/오답) — 중계 화면이 1.5초 동안 카드를 초록/빨강으로 강조한다.
  const onResult = useCallback(
    (payload) => {
      publishEscapeResult(code, player.uid, payload).catch(() => {});
    },
    [code, player.uid],
  );

  // 실시간 선수 목록(1.2초 갱신) — 순위표용 3초 스냅샷(boardPlayers)보다 먼저 최신 상태를 잡는다.
  const livePlayers = useMemo(
    () => Object.entries(room?.players || {}).map(([uid, value]) => ({ uid, ...value })),
    [room?.players],
  );
  // 입장 요청이 서버에 닿기 전 잠깐 "0/6명"으로 보이던 문제 — 대기실에서는 나를 먼저 넣어
  // 인원·팀 배정이 처음부터 맞게 보이게 한다(기록에 들어오면 그 값이 그대로 대체된다).
  const selfPending = Boolean(room) && !me && !spectate && unlocked && !(isHost && room?.hostWatching) && room.status === "waiting" && !error;
  const playersView = useMemo(() => {
    if (!selfPending) return livePlayers;
    const self = {
      uid: player.uid,
      name: displayName,
      email: player.email || "",
      guest: Boolean(player.guest),
      team: incoming.team || "",
      doors: 0,
      penalties: 0,
      opened: [],
      escapedMs: null,
      joinedAt: Date.now(),
      pendingJoin: true,
    };
    return [self, ...livePlayers];
  }, [selfPending, livePlayers, player.uid, player.email, player.guest, displayName, incoming.team]);

  // 중계 대상이 사라지거나 이미 탈출했으면(더 볼 문제가 없음) 아직 달리는 선수로 되돌린다.
  // - 사용자가 행을 눌러 고른 선수는 그대로 유지한다.
  // - 보고 있던 선수가 문을 열지 않았는데 다른 선수가 문제를 풀고 있으면 그 선수로 옮긴다.
  //   (중계 오른쪽이 "지금 푸는 문제"로 비지 않게 — 방금 문을 연 선수를 우선한다)
  // - 아무도 안 골랐으면 지금 문제를 풀고 있는 선수 → 달리는 선수 → 1순위 순으로 잡는다.
  useEffect(() => {
    if (!livePlayers.length) return;
    // 사용자가 미로 아이콘이나 순위 행으로 직접 고른 선수는 그 선수가 잠깐 목록에서 빠져도
    // 중계가 임의로 다른 선수로 바꾸지 않는다(클릭한 화면이 곧바로 되돌아가던 문제).
    if (pickedByUserRef.current) return;
    const chosen = livePlayers.find((entry) => entry.uid === selectedUid) || null;
    const solving = livePlayers.find((entry) => entry.escapedMs == null && entry.activeDoor) || null;
    if (solving && !(chosen && chosen.escapedMs == null && chosen.activeDoor)) {
      if (solving.uid !== selectedUid) setSelectedUid(solving.uid);
      return;
    }
    if (chosen && chosen.escapedMs == null) return;
    const next = chosen || livePlayers[0];
    if (next && next.uid !== selectedUid) setSelectedUid(next.uid);
  }, [livePlayers, selectedUid]);

  if (loading) {
    return (
      <div className="panel grid place-items-center gap-2 p-10 text-slate-400">
        <Loader2 className="h-5 w-5 animate-spin" />
        <p className="text-[11px]">대기실을 불러오는 중...</p>
      </div>
    );
  }

  if (!room) {
    return (
      <div className="panel space-y-3 p-6 text-center">
        <p className="text-sm font-semibold text-white">방을 찾을 수 없습니다</p>
        <p className="text-[11px] text-slate-400">코드 {code} · 방이 닫혔거나 주소가 다릅니다.</p>
        <button
          type="button"
          onClick={() => navigate({ to: "/escape" })}
          className="rounded-xl bg-cyan-400 px-4 py-2 text-xs font-semibold text-[#04101a]"
        >
          방탈출 입구로
        </button>
      </div>
    );
  }

  // 🔒 잠금 방(학원·학교 전용) — 방장·이미 들어온 선수·초대 링크(열쇠)·비밀번호를 맞힌 사람만 대기실로 들어간다.
  if (!unlocked) {
    return <EscapeLockGate room={room} error={lockError} onUnlock={tryUnlock} />;
  }

  const players = playersView;
  const inGame = Boolean(me) && !spectate && room.status !== "closed";
  const showMaze = inGame && started && map;  // 지금 푸는 문제는 1.2초마다 갱신되는 실시간 값(players)에서 먼저 찾는다(3초 순위표 지연을 피함).
  const selectedPlayer = players.find((entry) => entry.uid === selectedUid) || boardPlayers.find((entry) => entry.uid === selectedUid) || null;
  const pickCastPlayer = (uid) => {
    if (!uid) return;
    pickedByUserRef.current = true;
    setSelectedUid(uid);
  };
  const teamSize = escapeTeamSizeOfRoom(room);
  const teamRoom = teamSize > 0;
  // 팀전 시작 조건 — 블루·레드 두 팀 모두 최소 1명이 있어야 시작할 수 있다.
  // (예전에는 1명만 있어도 시작 버튼이 눌려 레드 팀이 빈 채로 경기가 열렸다.)
  const teamCounts = { blue: 0, red: 0 };
  players.forEach((entry) => {
    const team = escapeTeamOf(entry);
    if (team) teamCounts[team] += 1;
  });
  const teamStartReady = !teamRoom || (teamCounts.blue > 0 && teamCounts.red > 0);
  const startReady = players.length > 0 && teamStartReady;
  const startBlockReason = teamStartReady
    ? players.length > 0
      ? ""
      : "참가자가 없습니다. 먼저 대기실에 들어와 주세요."
    : `${
        !teamCounts.blue && !teamCounts.red ? "블루·레드" : !teamCounts.blue ? "블루" : "레드"
      } 팀에 선수가 없습니다 · 두 팀 모두 최소 1명이 필요합니다 (지금 🔵 ${teamCounts.blue} · 🔴 ${teamCounts.red})`;
  // 내 팀(현재 내가 배정된 팀) — 팀 선택 바·로스터 카드에서 '현재 내 팀 ✓' / '[이 팀으로 옮기기]' 를 가른다.
  const myTeam = escapeTeamOf(players.find((entry) => entry.uid === player.uid));
  const switchTeam = async (team) => {
    if (!team || team === myTeam || switchingTeam) return;
    setError("");
    setSwitchingTeam(team);
    try {
      await switchEscapeTeam(code, player.uid, team);
    } catch (err) {
      setError(err?.message || "팀을 바꾸지 못했습니다.");
    } finally {
      setSwitchingTeam("");
    }
  };
  const liveTab = tab === "maze" && !inGame ? "cast" : tab;

  return (
    <div className="space-y-4">
      {/* 헤더 */}
      <div className="panel flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="min-w-0">
          <p className="eyebrow">Escape Room · {code}</p>
          <h2 data-no-i18n className="mt-1 truncate text-lg font-bold text-white">
            {room.title}
          </h2>
          <p className="mt-1 text-[11px] text-slate-400">
            {room.language === "en" ? "English" : "한국어"} ·{" "}
            {room.locked ? (
              <span data-testid="escape-room-locked-badge" className="font-semibold text-amber-200">
                🔒 잠금 방 ·{" "}
              </span>
            ) : null}
            {teamRoom ? (
              <span className="font-semibold text-amber-200">
                🔵 {ESCAPE_TEAMS.blue.ko} {teamSize} vs 🔴 {ESCAPE_TEAMS.red.ko} {teamSize} · {teamSize}:{teamSize} 팀전
              </span>
            ) : null}
            {teamRoom ? " · " : ""}
            <span data-testid="escape-room-capacity">{players.length}/{escapeRoomCapacity(room)}명</span> ·{" "}
            {room.status === "waiting"
              ? "대기 중"
              : room.status === "countdown"
                ? "곧 시작"
                : room.status === "live"
                  ? "진행 중"
                  : "종료"}
            {room.questionSet?.length ? ` · 문 ${ESCAPE_DOORS}개 · 4지선다·타이핑·문장 나열 + 보스 미션` : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={copyLink}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-2.5 py-1.5 text-[11px] text-slate-300 transition hover:border-white/35"
          >
            <Copy className="h-3.5 w-3.5" /> {copied ? "복사됨" : "초대 링크"}
          </button>
          {(!inGame || spectate) && JOINABLE_STATUS.has(room.status) ? (
            <button
              type="button"
              onClick={joinNow}
              data-testid="escape-join-late"
              className="rounded-lg border border-cyan-400/40 bg-cyan-400/10 px-2.5 py-1.5 text-[11px] text-cyan-100"
            >
              {room.status === "waiting" ? "참가하기" : "늦게 합류"}
            </button>
          ) : null}
          {room.status === "waiting" ? (
            <button
              type="button"
              onClick={leave}
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-2.5 py-1.5 text-[11px] text-slate-400 transition hover:border-rose-400/40 hover:text-rose-200"
            >
              <LogOut className="h-3.5 w-3.5" /> 나가기
            </button>
          ) : null}
          {isHost && room.status === "waiting" ? (
            <button
              type="button"
              onClick={start}
              disabled={busy || !startReady}
              title={startReady ? "" : startBlockReason}
              data-testid="escape-start-top"
              className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-400 px-3 py-1.5 font-display text-[11px] font-semibold text-[#04101a] transition hover:bg-cyan-300 disabled:opacity-50"
            >
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />} 시작 (3·2·1)
            </button>
          ) : null}
          {isHost && room.status !== "waiting" && room.status !== "closed" ? (
            <button
              type="button"
              onClick={closeRoom}
              disabled={busy}
              className="rounded-lg border border-white/15 px-2.5 py-1.5 text-[11px] text-slate-400 hover:border-rose-400/40 hover:text-rose-200"
            >
              방 닫기
            </button>
          ) : null}
        </div>
      </div>

      {error ? <p className="text-[11px] text-rose-400">{error}</p> : null}

      {/* 방장 시작 CTA — 대기실 상단에 크게. (시작 버튼을 찾지 못해 못 여는 일이 없게) */}
      {room.status === "waiting" && isHost ? (
        <section className="panel scroll-mt-24 border-cyan-400/40 bg-gradient-to-r from-cyan-500/15 via-cyan-500/5 to-transparent p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="font-display text-[10px] uppercase tracking-[0.2em] text-cyan-300/80">HOST · START</p>
              <p className="mt-1 text-sm font-bold text-white">준비되면 🚀 게임 시작을 누르세요</p>
              <p className="mt-1 text-[11px] text-slate-400">
                3·2·1 카운트다운 뒤 참가자 전원이 같은 미로에서 동시에 출발합니다. (참가 {players.length}명
                {teamRoom ? ` · 🔵 ${teamCounts.blue}/${teamSize} · 🔴 ${teamCounts.red}/${teamSize}` : ""})
              </p>
              {hostCheck.reason === "takeover" ? (
                <p className="mt-1 text-[10px] text-amber-300">원래 방장이 이 방에 없어 첫 참가자에게 방장 권한이 있습니다.</p>
              ) : null}
            </div>
            <button
              type="button"
              onClick={start}
              disabled={busy || !startReady}
              title={startReady ? "" : startBlockReason}
              data-testid="escape-start-cta"
              className="inline-flex w-full shrink-0 items-center justify-center gap-2 rounded-xl bg-cyan-400 px-6 py-3.5 font-display text-base font-bold text-[#04101a] shadow-[0_10px_30px_-10px_rgba(34,211,238,0.9)] transition hover:bg-cyan-300 disabled:opacity-50 sm:w-auto"
            >
              {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <Play className="h-5 w-5" />} 🚀 게임 시작 (3·2·1)
            </button>
          </div>
          {startReady ? null : (
            <p data-testid="escape-start-blocked" className="mt-2 rounded-lg border border-amber-400/40 bg-amber-400/10 px-3 py-2 text-[11px] text-amber-100">
              ⚠ {startBlockReason}
            </p>
          )}
        </section>
      ) : null}

      {startStuck ? (
        <section className="panel border-amber-400/45 bg-amber-400/[0.08] p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] text-amber-100">카운트다운이 끝났는데 경기가 시작되지 않았습니다. 시작을 다시 눌러 주세요.</p>
            <button
              type="button"
              onClick={start}
              disabled={busy}
              className="rounded-lg bg-amber-400 px-3 py-2 font-display text-[12px] font-bold text-[#1a1204] disabled:opacity-50"
            >
              🚀 지금 시작
            </button>
          </div>
        </section>
      ) : null}

      {room.status === "closed" ? (
        <div className="panel space-y-2 p-6 text-center">
          <p className="text-sm font-semibold text-white">방이 닫혔습니다</p>
          <p className="text-[11px] text-slate-400">수고하셨습니다. 아래 순위표에서 최종 기록을 확인하세요.</p>
          <div className="flex flex-wrap justify-center gap-2">
            <a
              href={appPath("/rooms")}
              data-testid="escape-after-next-match"
              className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-400 px-4 py-2.5 font-display text-[12px] font-bold text-[#04101a] transition hover:bg-cyan-300"
            >
              ▶ 다음 경기 바로가기
            </a>
            <a
              href={appPath("/escape")}
              data-testid="escape-after-new-room"
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 px-4 py-2.5 font-display text-[12px] font-semibold text-slate-100 transition hover:border-cyan-400/50 hover:bg-white/5"
            >
              🔁 새 방탈출 시작
            </a>
          </div>
          <EscapeLeaderboard players={boardRows} language={room.language} meUid={player.uid} showHeader={false} teamSize={teamSize} />
        </div>
      ) : null}

      {/* 대기실 */}
      {room.status === "waiting" ? (
        <div className="grid gap-3 lg:grid-cols-[1.1fr_1fr]">
          <section className="panel p-4">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-cyan-300" />
              <h3 className="text-sm font-semibold text-white">대기실 참가자</h3>
            </div>
            <div className="mt-2 flex flex-wrap items-end gap-2 rounded-xl border border-cyan-400/25 bg-cyan-400/[0.06] px-3 py-2">
              <label className="min-w-[140px] flex-1">
                <span className="mb-1 block font-display text-[10px] uppercase tracking-[0.18em] text-cyan-200/80">내 닉네임</span>
                <input
                  value={nickname}
                  onChange={(event) => setNickname(event.target.value.slice(0, 16))}
                  onBlur={applyNickname}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      applyNickname();
                    }
                  }}
                  maxLength={16}
                  placeholder="예: 민지"
                  className="w-full rounded-lg border border-white/15 bg-[#040a18] px-2.5 py-1.5 text-[13px] text-white outline-none placeholder:text-slate-600 focus:border-cyan-300/70"
                />
              </label>
              <p className="pb-1 text-[10px] text-slate-400">이 이름이 미로와 중계 화면에 따라붙습니다.</p>
            </div>
            {incoming.from || incoming.nick ? (
              <div
                data-testid="escape-event-banner"
                className="mt-2 flex flex-wrap items-center gap-1.5 rounded-xl border border-amber-300/40 bg-amber-300/[0.08] px-3 py-2 text-[11px] text-amber-100"
              >
                <span className="font-display text-[9px] font-bold uppercase tracking-[0.16em] text-amber-200">Special Event</span>
                경기 결과에서 이어졌습니다 · 닉네임 <b className="text-white">{displayName}</b>
                {teamRoom && me?.team ? <span>· {ESCAPE_EVENT_TEAM_LABEL[me.team]}팀</span> : null}
              </div>
            ) : null}
            <p className="mt-1 text-[11px] text-slate-500">
              방장이 <span className="text-cyan-200">시작</span>을 누르면 전원이 같은 시각에 3·2·1로 출발합니다. 같은 미로·같은 25문이 적용되며, 문마다 4지선다·타이핑·문장 나열 미션과 보스 문(연속 3~5문제)이 번갈아 나옵니다.
            </p>

            {/* 팀전(2:2·3:3) — 블루 vs 레드 배정 현황과 팀 바꾸기 */}
            {teamRoom ? (
              <div className="mt-3 space-y-2">
                <EscapeTeamScoreboard players={players} language={room.language} teamSize={teamSize} />
                {/* 내 팀 선택 바 — 누구나 한눈에 보고 1클릭으로 팀을 옮긴다 */}
                <div data-testid="escape-team-switch-bar" className="rounded-xl border border-white/12 bg-white/[0.03] p-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-display text-[10px] uppercase tracking-[0.16em] text-slate-300">내 팀 선택</p>
                    {myTeam ? (
                      <span
                        data-testid="escape-my-team"
                        className="ml-auto inline-flex items-center gap-1 rounded-md border border-emerald-400/45 bg-emerald-400/10 px-2 py-0.5 font-display text-[10.5px] font-bold text-emerald-200"
                      >
                        현재 내 팀 ✓ {ESCAPE_TEAMS[myTeam].icon} {ESCAPE_TEAMS[myTeam].ko}
                      </span>
                    ) : (
                      <span className="ml-auto text-[10px] text-slate-500">팀 배정 중…</span>
                    )}
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    {["blue", "red"].map((teamId) => {
                      const meta = ESCAPE_TEAMS[teamId];
                      const mine = myTeam === teamId;
                      const full = !mine && teamCounts[teamId] >= teamSize;
                      const moving = switchingTeam === teamId;
                      return (
                        <button
                          key={teamId}
                          type="button"
                          data-testid={`escape-team-switch-${teamId}`}
                          aria-pressed={mine}
                          onClick={() => switchTeam(teamId)}
                          disabled={!myTeam || mine || full || Boolean(switchingTeam)}
                          className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border px-2 py-2 font-display text-[11.5px] font-semibold transition ${
                            mine
                              ? "cursor-default border-emerald-400/60 bg-emerald-400/15 text-emerald-100"
                              : full
                                ? "cursor-not-allowed border-white/10 bg-white/[0.02] text-slate-500"
                                : "border-white/25 bg-white/[0.04] text-white hover:bg-white/10"
                          }`}
                          style={mine || full ? undefined : { borderColor: meta.line }}
                        >
                          {moving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                          {mine
                            ? `현재 내 팀 ✓ ${meta.icon} ${meta.ko}`
                            : `${meta.icon} ${meta.ko}으로 옮기기${full ? " (만원)" : ""}`}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {["blue", "red"].map((teamId) => {
                    const meta = ESCAPE_TEAMS[teamId];
                    const members = players.filter((entry) => escapeTeamOf(entry) === teamId);
                    const mine = myTeam === teamId;
                    const full = members.length >= teamSize;
                    return (
                      <div
                        key={teamId}
                        data-escape-team-roster={teamId}
                        className="rounded-xl border px-2.5 py-2"
                        style={{ borderColor: meta.line, background: meta.soft }}
                      >
                        <p className="flex items-center gap-1.5 font-display text-[11px] font-bold" style={{ color: meta.color }}>
                          {meta.icon} {meta.ko}
                          <span className="ml-auto text-slate-400">{members.length}/{teamSize}</span>
                        </p>
                        {mine ? (
                          <p data-testid="escape-team-current-badge" className="mt-1.5 rounded-lg border border-emerald-400/40 bg-emerald-400/10 px-2 py-1.5 text-center font-display text-[10.5px] font-semibold text-emerald-200">
                            현재 내 팀 ✓
                          </p>
                        ) : (
                          <button
                            type="button"
                            data-testid={`escape-team-move-${teamId}`}
                            onClick={() => switchTeam(teamId)}
                            disabled={full || !myTeam || Boolean(switchingTeam)}
                            className={`mt-1.5 w-full rounded-lg border px-2 py-1.5 font-display text-[10.5px] font-semibold transition ${
                              full
                                ? "cursor-not-allowed border-white/10 bg-white/[0.02] text-slate-500"
                                : "bg-white/[0.05] text-white hover:bg-white/10"
                            }`}
                            style={full ? undefined : { borderColor: meta.line }}
                          >
                            {switchingTeam === teamId ? "옮기는 중…" : full ? `${meta.ko} 만원 · 자리 없음` : "▶ 이 팀으로 옮기기"}
                          </button>
                        )}
                        <ul className="mt-1.5 space-y-1">
                          {members.map((entry) => (
                            <li key={entry.uid} className="flex items-center gap-1.5 text-[11.5px] text-slate-200">
                              <span data-no-i18n className="min-w-0 flex-1 truncate">{entry.name}</span>
                              {entry.uid === player.uid ? (
                                <span data-no-i18n className="rounded bg-cyan-400/25 px-1 font-display text-[8px] font-bold text-cyan-100">나</span>
                              ) : null}
                              {entry.uid === room.hostUid ? (
                                <span className="rounded bg-amber-400/20 px-1 font-display text-[8px] font-bold text-amber-200">HOST</span>
                              ) : null}
                            </li>
                          ))}
                          {Array.from({ length: Math.max(0, teamSize - members.length) }).map((_, index) => (
                            <li key={`empty-${teamId}-${index}`} className="text-[10.5px] text-slate-500">
                              빈 자리 — 친구를 초대하세요
                            </li>
                          ))}
                        </ul>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : null}

            <ul className="mt-3 space-y-1.5">
              {players.map((entry) => (
                <li
                  key={entry.uid}
                  className={`flex items-center gap-2 rounded-xl border px-3 py-2 ${
                    entry.uid === room.hostUid ? "border-amber-400/35 bg-amber-400/[0.07]" : "border-white/10 bg-white/[0.02]"
                  }`}
                >
                  <span className="grid h-7 w-7 place-items-center rounded-lg bg-white/10 font-display text-[10px] text-slate-200">
                    {(entry.name || "P").slice(0, 1)}
                  </span>
                  <span data-no-i18n className="min-w-0 flex-1 truncate text-[12px] text-white">
                    {entry.name}
                  </span>
                  {escapeTeamOf(entry) ? (
                    <span
                      className="shrink-0 rounded px-1.5 py-0.5 font-display text-[9px] font-bold"
                      style={{ background: ESCAPE_TEAMS[escapeTeamOf(entry)].soft, color: ESCAPE_TEAMS[escapeTeamOf(entry)].color }}
                    >
                      {ESCAPE_TEAMS[escapeTeamOf(entry)].icon} {ESCAPE_TEAMS[escapeTeamOf(entry)].ko}
                    </span>
                  ) : null}
                  {entry.uid === room.hostUid ? (
                    <span className="rounded bg-amber-400/20 px-1.5 py-0.5 font-display text-[9px] font-bold text-amber-200">HOST</span>
                  ) : null}
                  {entry.guest ? <span className="font-display text-[9px] text-slate-500">GUEST</span> : null}
                </li>
              ))}
              {players.length === 0 ? (
                <li className="rounded-xl border border-dashed border-white/10 px-3 py-6 text-center text-[11px] text-slate-500">
                  아직 참가자가 없습니다.
                </li>
              ) : null}
            </ul>
            {spectate ? (
              <div className="mt-3 space-y-2">
                <p
                  data-testid="escape-spectating-note"
                  className="rounded-lg border border-cyan-400/25 bg-cyan-400/[0.06] px-3 py-2 text-[11px] text-cyan-100"
                >
                  👀 관전·진행만 하는 중 — 선수 명단·정원·팀 인원에서 빠져 있습니다.
                  {isHost ? " 시작·방 닫기·초대 링크는 그대로 쓸 수 있습니다." : ""}
                </p>
                {room.status === "waiting" ? (
                  <button
                    type="button"
                    data-testid="escape-join-spectate"
                    onClick={joinNow}
                    disabled={busy}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/45 bg-cyan-400/12 px-3.5 py-2 font-display text-[11.5px] font-semibold text-cyan-100 transition hover:bg-cyan-400/20 disabled:opacity-50"
                  >
                    <Play className="h-3.5 w-3.5" /> 나도 선수로 참가하기
                  </button>
                ) : null}
              </div>
            ) : (
              <button
                type="button"
                data-testid="escape-spectate-only"
                onClick={startSpectating}
                disabled={busy}
                className="mt-3 text-[11px] text-slate-500 underline-offset-2 hover:text-slate-300 hover:underline"
              >
                {isHost ? "선수로 안 뛰고 관전·진행만 하기" : "참가하지 않고 관전만 하기"}
              </button>
            )}
          </section>

          <section className="panel p-4">
            <div className="flex items-center gap-2">
              <Trophy className="h-4 w-4 text-amber-300" />
              <h3 className="text-sm font-semibold text-white">구성 미리보기</h3>
            </div>
            <div className="mt-3 space-y-2 text-[11px] text-slate-400">
              <div className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2">
                <span>문 구성</span>
                <span className="flex gap-1.5">
                  {["easy", "normal", "boss"].map((tier) => (
                    <span
                      key={tier}
                      className="rounded px-1.5 py-0.5 font-display text-[10px] font-semibold"
                      style={{ background: ESCAPE_TIERS[tier].soft, color: ESCAPE_TIERS[tier].color }}
                    >
                      {ESCAPE_TIERS[tier].ko} {map?.tierCounts?.[tier] || 0}
                    </span>
                  ))}
                </span>
              </div>
              <div className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2">
                <span>미로</span>
                <span className="font-display text-[10px] text-slate-300">seed #{room.mapSeed}</span>
              </div>
              <div className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2">
                <span>미션 구성</span>
                <span className="flex gap-1.5">
                  {["typing", "order", "boss"].map((kind) => (
                    <span
                      key={kind}
                      className="rounded border border-white/10 bg-white/[0.04] px-1.5 py-0.5 font-display text-[10px] text-slate-300"
                    >
                      {MISSION_BADGES[kind].icon} {missionMix[kind] || 0}
                    </span>
                  ))}
                </span>
              </div>
              <div className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2">
                <span>오답 페널티</span>
                <span className="font-display text-[10px] text-slate-300">1.5초 잠금</span>
              </div>
            </div>
            {map ? (
              <div className="mt-3 h-28 overflow-hidden rounded-xl border border-white/10 bg-[#040814]">
                <pre className="translate-y-[-1px] font-mono text-[5px] leading-[5px] text-slate-500">
                  {map.walls
                    .map((row, y) =>
                      row
                        .map((cell, x) => {
                          if (x === map.start.x && y === map.start.y) return "S";
                          if (x === map.exit.x && y === map.exit.y) return "E";
                          return cell ? "#" : "·";
                        })
                        .join(""),
                    )
                    .join("\n")}
                </pre>
              </div>
            ) : null}
          </section>
        </div>
      ) : null}

      {/* 경기 */}
      {room.status !== "waiting" && room.status !== "closed" ? (
        <>
          <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
            {[
              ...(inGame ? [{ id: "maze", label: "내 미로" }] : []),
              { id: "cast", label: "중계 (2분할)" },
              { id: "board", label: "순위표" },
            ].map((option) => (
              <button
                key={option.id}
                type="button"
                onClick={() => setTab(option.id)}
                className={`shrink-0 rounded-lg border px-3 py-1.5 text-[11px] transition ${
                  liveTab === option.id
                    ? "border-cyan-400/50 bg-cyan-400/15 text-cyan-100"
                    : "border-white/10 bg-white/[0.02] text-slate-400"
                }`}
              >
                {option.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                lastBoardAt.current = 0;
                setBoardPlayers(Object.entries(room.players || {}).map(([uid, value]) => ({ uid, ...value })));
              }}
              className="ml-auto inline-flex shrink-0 items-center gap-1 rounded-lg border border-white/10 px-2.5 py-1.5 text-[10px] text-slate-500 hover:text-white"
            >
              <RefreshCw className="h-3 w-3" /> 3초 갱신
            </button>
          </div>

          {liveTab === "maze" ? (
            <div className="grid gap-3 md:grid-cols-[1.6fr_1fr]">
              <div>
                {showMaze && !result ? (
                  <EscapeArena
                    key={`${code}-${room.startedAt}`}
                    map={map}
                    questions={questions}
                    startAt={startAtClient || room.startedAt}
                    language={room.language}
                    playerName={me?.name || displayName}
                    initialOpened={me?.opened || []}
                    initialPos={sameRunPos}
                    initialPenalties={Number(me?.penalties) || 0}
                    resumeKey={`${code}:${player.uid}:${Number(room.startedAt) || 0}`}
                    onDoorOpen={onDoorOpen}
                    onFinish={onFinish}
                    onPresence={onPresence}
                    onDraft={onDraft}
                    onResult={onResult}
                    onProgress={setMyLive}
                    recordMode={teamRoom ? "team" : "solo"}
                    teamMode={teamRoom ? escapeTeamModeOfSize(teamSize) : "solo"}
                    recordCode={code}
                    onRankSave={setRankSave}
                    onExit={leave}
                  />
                ) : showMaze && result ? (
                  <div className="panel border-emerald-400/30 p-4">
                    <p className="text-sm font-semibold text-emerald-200">탈출 완료 · 순위표에서 확인하세요</p>
                    <p className="mt-1 text-[11px] text-slate-400">
                      {formatEscapeTime(result.escapedMs)} · 문 {result.doors}/{ESCAPE_DOORS} · 점수 {result.score ?? 0} · 오답 {result.penalties}
                    </p>
                    {rankSave.state === "saved" ? (
                      <p data-testid="escape-rank-saved" className="mt-2 inline-flex flex-wrap items-center gap-1.5 rounded-lg border border-amber-300/30 bg-amber-300/10 px-2.5 py-1.5 text-[11px] text-amber-100">
                        🔑 방탈랭킹에 저장됐어요.
                        <a href={appPath("/rankings")} className="font-semibold text-amber-200 underline underline-offset-2">방탈랭킹 보기</a>
                      </p>
                    ) : rankSave.state === "guest" ? (
                      <p data-testid="escape-rank-guest" className="mt-2 inline-flex flex-wrap items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-[11px] text-slate-300">
                        🔑 로그인하면 방탈랭킹에 완주 기록이 저장돼요.
                        <a href={appPath("/login")} className="font-semibold text-cyan-300 underline underline-offset-2">로그인</a>
                      </p>
                    ) : rankSave.state === "error" ? (
                      <p data-testid="escape-rank-error" className="mt-2 inline-flex rounded-lg border border-rose-400/30 bg-rose-400/10 px-2.5 py-1.5 text-[11px] text-rose-200">
                        방탈랭킹 저장에 실패했어요.
                      </p>
                    ) : null}
                    <div className="mt-3 flex flex-wrap gap-2">
                      <a
                        href={appPath("/rooms")}
                        data-testid="escape-after-next-match"
                        className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-400 px-4 py-2.5 font-display text-[12px] font-bold text-[#04101a] transition hover:bg-cyan-300"
                      >
                        ▶ 다음 경기 바로가기
                      </a>
                      <a
                        href={appPath("/escape")}
                        data-testid="escape-after-new-room"
                        className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 px-4 py-2.5 font-display text-[12px] font-semibold text-slate-100 transition hover:border-cyan-400/50 hover:bg-white/5"
                      >
                        🔁 새 방탈출 시작
                      </a>
                    </div>
                  </div>
                ) : (
                  <div className="panel grid min-h-[280px] place-items-center p-6 text-center">
                    <div>
                      <DoorOpen className="mx-auto h-8 w-8 text-cyan-300/70" />
                      <p className="mt-2 text-sm font-semibold text-white">{inGame ? "곧 시작합니다" : "관전 중"}</p>
                      <p className="mt-1 text-[11px] text-slate-400">
                        {inGame ? "잠시 후 미로가 열립니다." : "중계 탭에서 선수를 골라 미로를 실시간으로 볼 수 있습니다."}
                      </p>
                      {!inGame && JOINABLE_STATUS.has(room.status) ? (
                        <button
                          type="button"
                          onClick={joinNow}
                          disabled={busy}
                          className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-cyan-400 px-4 py-2.5 font-display text-[12px] font-bold text-[#04101a] disabled:opacity-50"
                        >
                          <Play className="h-4 w-4" /> {room.status === "waiting" ? "참가하기" : "지금 합류해서 함께 달리기"}
                        </button>
                      ) : null}
                    </div>
                  </div>
                )}
              </div>
              <div className="space-y-2">
                <EscapeLeaderboard players={boardRows} language={room.language} meUid={player.uid} startedAt={startAtClient || room.startedAt} teamSize={teamSize} />
                <div className="rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2 text-[10px] leading-relaxed text-slate-500">
                  <Flag className="mb-1 inline h-3 w-3 text-emerald-400" /> 먼저 탈출한 순서대로 1·2·3위가 정해집니다. 아직 달리는 중인 참가자는 통과 문 수로 줄을 섭니다.
                </div>
              </div>
            </div>
          ) : null}

          {liveTab === "cast" ? (
            <div className="space-y-3">
              {teamRoom ? <EscapeTeamScoreboard players={players} map={map} language={room.language} teamSize={teamSize} /> : null}
            <div className="grid gap-3 lg:grid-cols-[1.45fr_1fr]">
              {/* SPLIT A — 미로(전체 통합). 누구를 보든 전체 위치가 그대로 보인다. */}
              <section className="min-w-0 space-y-2">
                <div className="flex items-center gap-2">
                  <span className="shrink-0 rounded-md border border-cyan-400/50 bg-cyan-500/15 px-1.5 py-0.5 font-display text-[9.5px] font-bold tracking-[0.12em] text-cyan-100">
                    SPLIT A
                  </span>
                  <p className="min-w-0 flex-1 truncate text-[11px] text-slate-400">
                    미로 · {players.filter((entry) => entry.escapedMs == null).length}명 달리는 중 · 1.2초 동기화 · {" "}
                    <span className="text-cyan-200">선수 아이콘을 클릭하면 오른쪽이 그 선수로 바뀝니다</span>
                  </p>
                </div>
                <EscapeSpectatorMap
                  map={map}
                  player={selectedPlayer}
                  others={players.filter((entry) => entry.uid !== selectedUid)}
                  language={room.language}
                  startedAt={startAtClient || room.startedAt}
                  now={now}
                  heightClass="h-[300px] w-full sm:h-[360px]"
                  onSelectPlayer={pickCastPlayer}
                />
              </section>

              {/* SPLIT B — 선택한 선수가 지금 푸는 문제. 아래 선수 현황 행을 누르면 바로 그 선수로 바뀐다. */}
              <section className="flex min-w-0 flex-col gap-2">
                <div className="flex items-center gap-2">
                  <span className="shrink-0 rounded-md border border-violet-400/50 bg-violet-500/15 px-1.5 py-0.5 font-display text-[9.5px] font-bold tracking-[0.12em] text-violet-100">
                    SPLIT B
                  </span>
                  <p data-no-i18n className="min-w-0 flex-1 truncate text-[11px] font-semibold text-slate-300">
                    {selectedPlayer?.name || (room.language === "en" ? "Waiting for a player" : "선수 대기")}
                    {selectedPlayer?.activeDoor ? ` · ${selectedPlayer.activeDoor}` : ""}
                  </p>
                  <p className="shrink-0 text-[10px] text-slate-500">
                    {room.language === "en" ? "click a player to switch" : "선수 아이콘·행을 누르면 전환"}
                  </p>
                </div>
                <div className="h-[420px] min-h-0">
                  <EscapeQuestionStage
                    room={room}
                    player={selectedPlayer}
                    now={now}
                    ko={room.language !== "en"}
                    questions={questions}
                    map={map}
                  />
                </div>
                <EscapeStatusBoard
                  players={players}
                  language={room.language}
                  startedAt={startAtClient || room.startedAt}
                  selectedUid={selectedUid}
                  onSelect={pickCastPlayer}
                  now={now}
                />
              </section>
            </div>
            </div>
          ) : null}

          {liveTab === "board" ? (
            <EscapeLeaderboard players={boardRows} language={room.language} meUid={player.uid} startedAt={startAtClient || room.startedAt} limit={200} teamSize={teamSize} />
          ) : null}
        </>
      ) : null}

      {showCountdown ? (
        <div className="fixed inset-0 z-[150] grid place-items-center bg-[#04060f]/92 backdrop-blur">
          <div className="text-center">
            <p className="font-display text-[11px] uppercase tracking-[0.4em] text-cyan-300/80">Escape 25</p>
            <p className="mt-3 animate-countdown font-display text-8xl font-bold tabular-nums text-white">
              {Math.max(1, Math.ceil(countdownLeft / 1000))}
            </p>
            <p className="mt-3 text-xs text-slate-400">같은 미로 · 같은 25문 · 동시 출발</p>
          </div>
        </div>
      ) : null}

      {/* 🎉 1등 완주 축하 — 방 안의 모든 참가자·관전자 화면에 한 번만(3.8초 뒤 또는 [확인]) */}
      {firstOpen && firstFinish ? (
        <EscapeFirstFinishCelebration
          finish={firstFinish}
          ko={room?.language !== "en"}
          variant="room"
          onClose={() => setFirstOpen(false)}
        />
      ) : null}
    </div>
  );
}
