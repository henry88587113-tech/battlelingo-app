import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Bell,
  BellOff,
  ChevronDown,
  ChevronRight,
  Clock,
  DoorOpen,
  Gauge,
  Loader2,
  Radio,
  RotateCcw,
  ShieldCheck,
  Swords,
  Trophy,
  UserX,
  Volume2,
  X,
} from "lucide-react";
import { base44 } from "@/api/base44Client";
import AdminPushSender from "@/components/admin/AdminPushSender";
import WorldCupControlTower from "@/components/admin/WorldCupControlTower";
import { AdminLightGuide } from "@/components/tournaments/LightGuide";
import { getControlBoard, getControlMatchDetail, listControlTournaments } from "@/lib/control-fns";
import { playAlertSound, playAlertTest, unlockAlertSound } from "@/lib/controlAlertSound";
import {
  adminForfeit,
  adminOpenMatchRoom,
  adminReopenMatch,
  adminReportMatch,
  adminStartBracket,
  adminStartRoundNow,
  runTournamentScheduler,
} from "@/lib/tournament-fns";
import { rtdbSubscribe } from "@/lib/firebase";
import { PRESENCE_ROOT, roomPath } from "@/lib/rtdbArena";
import { isBotMatchOf } from "@/lib/controlBotFilter";
import { controlMatchBadge } from "@/lib/controlBadge";

const SOUND_KEY = "battlelingo.control.sound";
const TICK_MS = 5000;
const SAFETY_REFRESH_MS = 60000;
const ALERT_COOLDOWN_MS = 90000;

const pad2 = (value) => String(value).padStart(2, "0");
const clockOf = (value) => {
  const at = Date.parse(value || "");
  if (!Number.isFinite(at)) return "";
  const date = new Date(at);
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
};

function elapsedOf(match, now) {
  const at = Date.parse(match.scheduled_at || "");
  if (!Number.isFinite(at)) return null;
  return Math.floor((now - at) / 60000);
}

function elapsedLabel(match, now) {
  const minutes = elapsedOf(match, now);
  if (minutes == null) return "일정 미정";
  if (minutes < 0) return `${Math.abs(minutes)}분 후 시작`;
  if (minutes === 0) return "곧 시작";
  return `${minutes}분 경과`;
}

const STATUS_LABEL = {
  pending: "대기",
  scheduled: "예정",
  ready: "준비",
  live: "진행",
  finished: "종료",
  void: "무효",
};

const TEAM_SIZE_BY_MODE = { "1v1": 1, "2v2": 2, "3v3": 3 };

function expectedPlayersOf(match, room) {
  if (room?.team_size) return room.team_size * 2;
  return (TEAM_SIZE_BY_MODE[match.mode] || 3) * 2;
}

// 팀 라벨 → 등록 팀(TeamRegistration) / RTDB 좌석 이메일 순서를 합쳐 선수 줄을 만든다.
function sidesOf(match, room, teamByLabel) {
  const build = (players, emails, label) => {
    const team = teamByLabel.get(label);
    const rosterMembers = team?.members || [];
    const names = players?.length ? players : rosterMembers.map((member) => member.name);
    const mails = emails?.length ? emails : rosterMembers.map((member) => member.email);
    const size = Math.max(names.length, mails.length);
    return Array.from({ length: size }, (_, index) => ({
      name: names[index] || mails[index] || "",
      email: String(mails[index] || "").toLowerCase(),
    }));
  };
  return { a: build(match.players_a, room?.red_emails, match.team_a), b: build(match.players_b, room?.blue_emails, match.team_b) };
}

function presenceIndex(players) {
  if (players === undefined) return undefined; // 아직 구독 전
  if (players === null) return null; // 구독 실패
  const byEmail = new Map();
  Object.values(players).forEach((player) => {
    const email = String(player?.email || "").trim().toLowerCase();
    if (email) byEmail.set(email, player);
  });
  return byEmail;
}

function entryOf(player, index) {
  if (!player?.email) return { state: "unknown", at: 0 };
  if (index === undefined) return { state: "unknown", at: 0 };
  if (index === null) return { state: "unknown", at: 0 };
  const found = index.get(player.email);
  if (!found) return { state: "out", at: 0 };
  return { state: "in", at: Number(found.joinedAt) || 0 };
}

// 2026-12-24: 봇 경기(봇 vs 봇 · 사람 vs 봇의 봇 진영)는 자동 정산 대상 —
// "0명 입장 · 복구 필요" 빨간 경고를 띄우지 않는다(카드로는 계속 볼 수 있다 — 🤖 봇 배지).
function matchAlerts({ match, room, sides, index, now, graceDefault, botMatch = false }) {
  const alerts = [];
  if (!match.team_a || !match.team_b) return alerts;
  if (match.result === "BYE" || ["finished", "void"].includes(match.status)) return alerts;
  // 봇 경기(봇 vs 봇 · 사람 vs 봇의 봇 진영)는 자동 정산 대상 — 빨간 복구 경고를 띄우지 않는다.
  if (botMatch) return alerts;
  const scheduled = Date.parse(match.scheduled_at || "");
  const hasSchedule = Number.isFinite(scheduled);
  const minutes = hasSchedule ? Math.floor((now - scheduled) / 60000) : null;
  const grace = Number(match.grace_minutes) || Number(graceDefault) || 5;
  const opened = Boolean(match.room_code);

  if (!opened) {
    if (hasSchedule && minutes >= 1) {
      alerts.push({
        key: `${match.id}:no-room`,
        type: "no-room",
        level: minutes >= 2 ? "danger" : "warn",
        match,
        text: `${match.round_label || match.stage_key} ${match.match_key} · 방이 열리지 않음 (${minutes}분 경과)`,
      });
    }
    return alerts;
  }

  const all = [...sides.a, ...sides.b];
  const entries = all.map((player) => entryOf(player, index));
  const known = entries.some((entry) => entry.state !== "unknown");
  const missing = entries.filter((entry) => entry.state === "out").length;
  const present = entries.filter((entry) => entry.state === "in").length;

  if (known && hasSchedule) {
    if (minutes >= grace && missing > 0) {
      alerts.push({
        key: `${match.id}:late-over`,
        type: "late-over",
        level: "danger",
        match,
        text: `${match.round_label || match.stage_key} ${match.match_key} · ${missing}명 미입장 (유예 ${grace}분 초과 · ${minutes}분 경과)`,
      });
    } else if (minutes >= grace - 1 && missing > 0) {
      alerts.push({
        key: `${match.id}:late-soon`,
        type: "late-soon",
        level: "warn",
        match,
        text: `${match.round_label || match.stage_key} ${match.match_key} · ${missing}명 미입장 (유예 ${grace}분 임박)`,
      });
    } else if (minutes >= 2 && present === 0) {
      alerts.push({
        key: `${match.id}:empty-room`,
        type: "empty-room",
        level: "danger",
        match,
        text: `${match.round_label || match.stage_key} ${match.match_key} · 아직 0명 입장 (${minutes}분 경과)`,
      });
    }
  }

  if (match.status === "live") {
    const startedAt = Number(room?.started_at) || 0;
    const base = startedAt || scheduled;
    if (Number.isFinite(base) && now - base > 5 * 60000) {
      const spent = Math.floor((now - base) / 60000);
      alerts.push({
        key: `${match.id}:overrun`,
        type: "overrun",
        level: "warn",
        silent: true, // 5게임 릴레이는 5분을 조금 넘기기 쉽다 — 화면 표시만 하고 소리는 울리지 않는다.
        match,
        text: `${match.round_label || match.stage_key} ${match.match_key} · 5분 초과 미종료 (${spent}분)`,
      });
    }
  }

  return alerts;
}

function toneOf({ match, alerts, known, present, expected }) {
  if (["finished", "void"].includes(match.status)) return "done";
  if (alerts.some((alert) => alert.level === "danger")) return "danger";
  const warn = alerts.length > 0;
  if (!match.room_code) return "idle";
  if (!known) return match.status === "live" ? "live" : "idle";
  if (present === 0) return "zero";
  if (present >= expected) return warn ? "warn" : "full";
  return "partial";
}

const TONE_CLASSES = {
  full: "border-emerald-400/45 bg-emerald-400/[0.07]",
  partial: "border-amber-400/45 bg-amber-400/[0.06]",
  zero: "border-rose-500/50 bg-rose-500/[0.08]",
  danger: "border-rose-500/60 bg-rose-500/[0.1]",
  warn: "border-amber-400/40 bg-amber-400/[0.05]",
  idle: "border-white/10 bg-white/[0.02]",
  live: "border-sky-400/50 bg-sky-400/[0.06]",
  done: "border-white/10 bg-white/[0.015] opacity-70",
};

export default function ControlTower({ tournamentId, onSelect }) {
  const [list, setList] = useState([]);
  const [listError, setListError] = useState("");
  const [board, setBoard] = useState(null);
  const [boardError, setBoardError] = useState("");
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState("all");
  const [compact, setCompact] = useState(false);
  const [collapsed, setCollapsed] = useState({});
  const [detailId, setDetailId] = useState("");
  const [presence, setPresence] = useState({});
  const [onlineMap, setOnlineMap] = useState({});
  const [guideBusy, setGuideBusy] = useState("");
  const [soundOn, setSoundOn] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [lastSync, setLastSync] = useState(0);
  const [actionNote, setActionNote] = useState("");
  const [recoveryBusy, setRecoveryBusy] = useState("");
  const [recoveryConfirm, setRecoveryConfirm] = useState("");
  const [pushOpen, setPushOpen] = useState(false);
  const lastSoundRef = useRef({});
  const firstAlertRef = useRef(true);

  // ── 대회 목록 ──────────────────────────────────────────────
  useEffect(() => {
    let alive = true;
    listControlTournaments()
      .then((rows) => {
        if (!alive) return;
        setList(rows || []);
        setListError("");
      })
      .catch((error) => {
        if (!alive) return;
        setListError(error?.status === 403 ? "관리자만 열 수 있는 화면입니다." : error?.message || "대회 목록을 불러오지 못했습니다.");
      });
    return () => {
      alive = false;
    };
  }, []);

  // 기본 선택: 진행 중(live) → 오늘 예정 → 가장 가까운 예정 → 가장 최근 대회
  useEffect(() => {
    if (tournamentId || !list.length) return;
    const today = new Date();
    const todayKey = `${today.getFullYear()}-${pad2(today.getMonth() + 1)}-${pad2(today.getDate())}`;
    const at = (row) => Date.parse(row.starts_at || row.created_date || "") || 0;
    const live = list.filter((row) => row.status === "live").sort((a, b) => at(b) - at(a))[0];
    const later = list.filter((row) => at(row) >= Date.now()).sort((a, b) => at(a) - at(b));
    const todayNext = later.find((row) => {
      const start = new Date(at(row));
      return `${start.getFullYear()}-${pad2(start.getMonth() + 1)}-${pad2(start.getDate())}` === todayKey;
    });
    const pick = live || todayNext || later[0] || list[0];
    if (pick) onSelect?.(pick.id, { replace: true });
  }, [list, tournamentId, onSelect]);

  const selected = useMemo(() => list.find((row) => row.id === tournamentId) || null, [list, tournamentId]);

  // ── 현황판 데이터 ───────────────────────────────────────────
  const loadBoard = useCallback(async () => {
    if (!tournamentId) return;
    try {
      const data = await getControlBoard({ data: { tournamentId } });
      setBoard(data);
      setBoardError("");
      setLastSync(Date.now());
    } catch (error) {
      setBoardError(error?.status === 403 ? "관리자만 열 수 있는 화면입니다." : error?.message || "현황을 불러오지 못했습니다.");
    }
  }, [tournamentId]);

  useEffect(() => {
    if (!tournamentId) {
      setBoard(null);
      return;
    }
    let alive = true;
    setLoading(true);
    setBoard(null);
    setPresence({});
    setDetailId("");
    getControlBoard({ data: { tournamentId } })
      .then((data) => {
        if (!alive) return;
        setBoard(data);
        setBoardError("");
        setLastSync(Date.now());
      })
      .catch((error) => {
        if (!alive) return;
        setBoardError(error?.status === 403 ? "관리자만 열 수 있는 화면입니다." : error?.message || "현황을 불러오지 못했습니다.");
      })
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [tournamentId]);

  const liveTournament = board?.tournament ? board.tournament.status !== "finished" : false;
  const showLive = Boolean(tournamentId) && liveTournament;

  // 실시간: Base44 엔티티 구독(경기·방·대회) — 바뀐 것만 모아 1.5초에 한 번 다시 읽는다.
  useEffect(() => {
    if (!tournamentId || !showLive) return undefined;
    let timer = 0;
    const schedule = () => {
      if (timer) return;
      timer = window.setTimeout(() => {
        timer = 0;
        loadBoard().catch(() => {});
      }, 1500);
    };
    const unsubs = [
      base44.entities.BracketMatch.subscribe((event) => {
        const data = event?.data;
        if (data?.tournament_id && data.tournament_id !== tournamentId) return;
        schedule();
      }),
      base44.entities.MatchRoom.subscribe((event) => {
        const data = event?.data;
        if (!data?.tournament_id || data.tournament_id !== tournamentId) return;
        schedule();
      }),
      base44.entities.Tournament.subscribe((event) => {
        const data = event?.data;
        if (data?.id && data.id !== tournamentId) return;
        schedule();
      }),
    ];
    return () => {
      if (timer) window.clearTimeout(timer);
      unsubs.forEach((stop) => {
        try {
          stop();
        } catch {
          /* ignore */
        }
      });
    };
  }, [tournamentId, showLive, loadBoard]);

  // 안전망: 60초에 한 번만 다시 읽는다(폴링으로 읽기를 늘리지 않는다).
  useEffect(() => {
    if (!tournamentId || !showLive) return undefined;
    const timer = window.setInterval(() => loadBoard().catch(() => {}), SAFETY_REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [tournamentId, showLive, loadBoard]);

  // 시계 — 경과 시간·유예 판정 (5초마다)
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), TICK_MS);
    return () => window.clearInterval(timer);
  }, []);

  // ── RTDB 좌석(입장) 구독 — 방 코드 단위 ─────────────────────
  const roomCodes = useMemo(
    () => [...new Set((board?.matches || []).map((match) => match.room_code).filter(Boolean))],
    [board?.matches],
  );
  const codeKey = roomCodes.join(",");
  useEffect(() => {
    setPresence({});
    if (!codeKey || !showLive) return undefined;
    const codes = codeKey.split(",").filter(Boolean);
    const stops = codes.map((code) =>
      rtdbSubscribe(
        `${roomPath(code)}/players`,
        (value) => setPresence((prev) => ({ ...prev, [code]: value || {} })),
        () => setPresence((prev) => ({ ...prev, [code]: null })),
      ),
    );
    return () => stops.forEach((stop) => stop());
  }, [codeKey, showLive]);

  // ── M-1: 실시간 접속(하트비트) 구독 — arenaV5/presence ──────────
  useEffect(() => {
    if (!tournamentId) return undefined;
    return rtdbSubscribe(
      PRESENCE_ROOT,
      (value) => setOnlineMap(value && typeof value === "object" ? value : {}),
      () => setOnlineMap({}),
    );
  }, [tournamentId]);

  // ── 파생값 ────────────────────────────────────────────────
  const teamByLabel = useMemo(() => {
    const map = new Map();
    (board?.teams || []).forEach((team) => {
      if (team.team_name) map.set(team.team_name, team);
    });
    return map;
  }, [board?.teams]);

  const koByLabel = useMemo(() => {
    const map = new Map();
    (board?.teams || []).forEach((team) => {
      if (team.team_name && team.team_name_ko) map.set(team.team_name, team.team_name_ko);
    });
    return map;
  }, [board?.teams]);
  const teamName = useCallback((label) => koByLabel.get(label) || label || "TBD", [koByLabel]);

  const roomByCode = useMemo(() => {
    const map = new Map();
    (board?.rooms || []).forEach((room) => {
      if (room.code) map.set(String(room.code).toUpperCase(), room);
    });
    return map;
  }, [board?.rooms]);

  const graceDefault = board?.tournament?.walkover_grace_minutes || 5;

  // 경기마다 카드 계산값(선수·입장·경고)을 한 번에 만든다(렌더마다 반복 계산 방지).
  const cards = useMemo(() => {
    return (board?.matches || [])
      // 부전승(BYE)은 자동 통과라 운영할 것이 없다 — 카드에서 빼고 숫자로만 보여 준다.
      .filter((match) => match.result !== "BYE")
      .map((match) => {
      // 방 코드는 경기 레코드가 정본이다(재개로 방을 새로 열면 경기가 새 코드를 가진다).
      // 같은 경기의 옛 MatchRoom 레코드가 남아 있어도 잘못 집지 않는다.
      const code = String(match.room_code || "").toUpperCase();
      const room = code ? roomByCode.get(code) || null : null;
      const index = presenceIndex(code ? presence[code] : undefined);
      const sides = sidesOf(match, room, teamByLabel);
      const botMatch = isBotMatchOf(sides, match, teamByLabel);
      const alerts = matchAlerts({ match, room: room || {}, sides, index, now, graceDefault, botMatch });
      const all = [...sides.a, ...sides.b];
      const entries = all.map((player) => entryOf(player, index));
      const known = entries.some((entry) => entry.state !== "unknown");
      const present = entries.filter((entry) => entry.state === "in").length;
      const expected = expectedPlayersOf(match, room);
      // 2026-12-30 (R16-1 P2⑥): 카드 배지 = BracketMatch.status + 방(MatchRoom).status 동기화 · 봇 자동 경기 라벨 분리.
      const badge = controlMatchBadge({ match, room, botMatch });
      return {
        match,
        room,
        code,
        index,
        sides,
        botMatch,
        alerts,
        known,
        present,
        expected,
        missing: entries.filter((entry) => entry.state === "out").length,
        tone: toneOf({ match, alerts, known, present, expected }),
        badge,
        statusKey: badge.key,
      };
    });
  }, [board?.matches, roomByCode, presence, teamByLabel, now, graceDefault]);

  const byeCount = useMemo(() => (board?.matches || []).filter((match) => match.result === "BYE").length, [board?.matches]);

  // M-1: 지금 접속 중(90초 안에 하트비트)인 인원과 미접속 인원(명단 기준)
  const onlineStats = useMemo(() => {
    const nowMs = Date.now();
    const codes = new Set(roomCodes.map((code) => String(code).toUpperCase()));
    const live = Object.values(onlineMap || {}).filter((row) => row && nowMs - Number(row.lastSeen || 0) <= 90000);
    const seenEmails = new Set(live.map((row) => String(row.email || "").toLowerCase()).filter(Boolean));
    const mine = live.filter(
      (row) =>
        (row.tournamentId && row.tournamentId === tournamentId) ||
        (row.roomCode && codes.has(String(row.roomCode).toUpperCase())),
    );
    const expected = new Set();
    (board?.teams || []).forEach((team) => (team.members || []).forEach((member) => member.email && expected.add(String(member.email).toLowerCase())));
    const expectedOnline = [...expected].filter((email) => seenEmails.has(email)).length;
    return {
      online: mine.length,
      onlineEmails: seenEmails,
      expected: expected.size,
      offline: Math.max(0, expected.size - expectedOnline),
    };
  }, [onlineMap, roomCodes, board?.teams, tournamentId]);

  // 🔦 불빛 순서 가이드 버튼 → 같은 동작 경로
  const runGuide = async (key) => {
    if (!tournamentId) return;
    setGuideBusy(key);
    setActionNote("");
    try {
      if (key === "bracket") await adminStartBracket({ data: { tournamentId } });
      else if (key === "round-now") await adminStartRoundNow({ data: { tournamentId } });
      else if (key === "auto") await runTournamentScheduler({ data: { tournamentId } });
      await loadBoard();
    } catch (error) {
      setActionNote(error?.message || "처리하지 못했습니다.");
    } finally {
      setGuideBusy("");
    }
  };

  const summary = useMemo(() => {
    const total = cards.length;
    const done = cards.filter((card) => card.badge?.done ?? ["finished", "void"].includes(card.match.status)).length;
    const going = cards.filter((card) => card.badge?.live || card.badge?.key === "ready").length;
    const waiting = total - done - going;
    const problem = cards.filter((card) => card.alerts.length > 0).length;
    return { total, done, going, waiting, problem };
  }, [cards]);

  const alerts = useMemo(
    () => cards.flatMap((card) => card.alerts).sort((a, b) => (a.level === b.level ? 0 : a.level === "danger" ? -1 : 1)),
    [cards],
  );
  const alertKey = alerts.map((alert) => `${alert.key}:${alert.level}`).join("|");

  // ── 경고음 ───────────────────────────────────────────────
  useEffect(() => {
    try {
      setSoundOn(window.localStorage.getItem(SOUND_KEY) === "1");
    } catch {
      setSoundOn(false);
    }
  }, []);

  useEffect(() => {
    if (!soundOn) return;
    if (firstAlertRef.current) {
      firstAlertRef.current = false;
      return;
    }
    if (!alerts.length) return;
    const stamp = Date.now();
    const fresh = alerts.filter((alert) => {
      if (alert.silent) return false;
      const last = lastSoundRef.current[alert.key] || 0;
      return stamp - last > ALERT_COOLDOWN_MS;
    });
    if (!fresh.length) return;
    const level = fresh.some((alert) => alert.level === "danger") ? "danger" : "warn";
    if (playAlertSound(level)) fresh.forEach((alert) => (lastSoundRef.current[alert.key] = stamp));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [alertKey, soundOn]);

  const toggleSound = () => {
    const next = !soundOn;
    if (next) {
      unlockAlertSound();
      playAlertTest();
    }
    setSoundOn(next);
    try {
      window.localStorage.setItem(SOUND_KEY, next ? "1" : "0");
    } catch {
      /* ignore */
    }
  };

  // ── 라운드 묶음/접기 ─────────────────────────────────────
  const rounds = useMemo(() => {
    const map = new Map();
    cards.forEach((card) => {
      const key = card.match.round;
      if (!map.has(key)) map.set(key, { round: key, label: card.match.round_label || `ROUND ${key}`, cards: [] });
      map.get(key).cards.push(card);
    });
    return [...map.values()].sort((a, b) => a.round - b.round);
  }, [cards]);

  const activeRound = useMemo(() => {
    const open = rounds.find((group) => group.cards.some((card) => !(card.badge?.done ?? ["finished", "void"].includes(card.match.status))));
    return open?.round ?? rounds[rounds.length - 1]?.round ?? 0;
  }, [rounds]);

  const resetCollapse = useCallback(() => {
    if (!rounds.length) return;
    const next = {};
    rounds.forEach((group) => {
      const empty = group.cards.every((card) => !card.match.team_a && !card.match.team_b);
      // 팀이 하나도 안 정해진 라운드(다음 라운드)는 접어 두고, 경기가 20개를 넘으면
      // 지금 라운드만 펼친다(100경기 대회 렌더 부담 줄이기).
      next[group.round] = empty || (cards.length > 20 && group.round !== activeRound);
    });
    setCollapsed(next);
    if (cards.length > 20) setCompact(true);
    // 라운드 구성(대회)이 바뀔 때만 다시 계산한다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tournamentId, rounds.length, cards.length, activeRound]);

  useEffect(() => {
    resetCollapse();
  }, [resetCollapse]);

  // 복구 필요: 양 팀은 정해졌는데 ① 예정 시각이 지나도록 방이 안 열렸거나
  // ② 방은 열렸는데 경기가 끝나지 않은 채 문제(미입장 등)가 있는 경기만 모은다.
  const recovery = useMemo(() => {
    return cards.filter((card) => {
      const both = card.match.team_a && card.match.team_b;
      if (!both || ["finished", "void"].includes(card.match.status) || card.match.result === "BYE") return false;
      if (card.botMatch) return false;
      if (!card.code) {
        const at = Date.parse(card.match.scheduled_at || "");
        return Number.isFinite(at) && Date.now() - at > 60000;
      }
      return (card.badge ? card.badge.live || card.badge.key === "ready" : ["ready", "live"].includes(card.match.status)) && card.alerts.length > 0;
    });
  }, [cards]);

  const visibleCards = useMemo(() => {
    const isDone = (card) => card.badge?.done ?? ["finished", "void"].includes(card.match.status);
    const isGoing = (card) => (card.badge ? card.badge.live || card.badge.key === "ready" : ["ready", "live"].includes(card.match.status));
    if (filter === "all") return cards;
    if (filter === "problem") return cards.filter((card) => card.alerts.length > 0);
    if (filter === "going") return cards.filter(isGoing);
    if (filter === "waiting") return cards.filter((card) => !isGoing(card) && !isDone(card));
    if (filter === "done") return cards.filter(isDone);
    return cards;
  }, [cards, filter]);

  const visibleRounds = useMemo(() => {
    const allow = new Set(visibleCards.map((card) => card.match.id));
    return rounds
      .map((group) => ({ ...group, cards: group.cards.filter((card) => allow.has(card.match.id)) }))
      .filter((group) => group.cards.length > 0);
  }, [rounds, visibleCards]);

  const detailCard = useMemo(() => cards.find((card) => card.match.id === detailId) || null, [cards, detailId]);

  const onActionDone = async (message) => {
    setActionNote(message || "");
    await loadBoard().catch(() => {});
  };

  const openRoomNow = async (card) => {
    setRecoveryBusy(card.match.id);
    setActionNote("");
    try {
      await adminOpenMatchRoom({ data: { matchId: card.match.id } });
      setActionNote(`${card.match.match_key} 방을 열었습니다.`);
      await loadBoard();
    } catch (error) {
      setActionNote(error?.message || "방을 열지 못했습니다.");
    } finally {
      setRecoveryBusy("");
    }
  };

  const reopenNow = async (card) => {
    if (!recoveryConfirm || recoveryConfirm !== card.match.id) {
      setRecoveryConfirm(card.match.id);
      setActionNote(`${card.match.match_key} 방 재개는 점수를 초기화하고 새 방을 엽니다. 한 번 더 누르면 실행됩니다.`);
      return;
    }
    setRecoveryConfirm("");
    setRecoveryBusy(card.match.id);
    try {
      await adminReopenMatch({ data: { matchId: card.match.id, reason: "컨트롤 타워 복구" } });
      setActionNote(`${card.match.match_key} 경기를 다시 열었습니다.`);
      await loadBoard();
    } catch (error) {
      setActionNote(error?.message || "경기를 다시 열지 못했습니다.");
    } finally {
      setRecoveryBusy("");
    }
  };

  const selectClass =
    "max-w-full rounded-lg border border-white/12 bg-[#0b1220] px-2.5 py-2 text-xs text-slate-100 outline-none focus:border-cyan-400/50";

  if (listError) {
    return (
      <div className="panel px-5 py-10 text-center">
        <ShieldCheck className="mx-auto h-6 w-6 text-rose-300" />
        <p className="mt-3 text-sm text-rose-200">{listError}</p>
        <p className="mt-1 text-xs text-slate-500">관리자 계정으로 로그인해야 열 수 있습니다.</p>
      </div>
    );
  }

  return (
    <div className="space-y-3 pb-24">
      {/* 대회 선택 + 도구 */}
      <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-3 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex w-full min-w-0 items-center gap-2 sm:w-auto sm:flex-1">
            <Trophy className="h-4 w-4 shrink-0 text-amber-300" />
            <select
              value={tournamentId || ""}
              onChange={(event) => onSelect?.(event.target.value)}
              className={`${selectClass} min-w-0 flex-1`}
              aria-label="대회 선택"
            >
              {!list.length && <option value="">대회를 불러오는 중…</option>}
              {list.map((row) => {
                const state = row.status === "live" ? "진행" : row.status === "finished" ? "종료" : "준비";
                const teams = row.teamCount ? `${row.teamCount}팀` : row.size ? `${row.size}팀` : "0팀";
                const round = row.current_round ? ` · ${row.current_round}라운드` : "";
                return (
                  <option key={row.id} value={row.id}>
                    {row.name || "(이름 없음)"} · {state} · {teams}
                    {round}
                  </option>
                );
              })}
            </select>
          </div>
          <button
            type="button"
            onClick={toggleSound}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-2 text-[11px] transition ${
              soundOn
                ? "border-emerald-400/50 bg-emerald-400/10 text-emerald-200"
                : "border-white/12 bg-white/[0.03] text-slate-400 hover:text-slate-200"
            }`}
            title="경고음 켜기/끄기"
          >
            {soundOn ? <Bell className="h-3.5 w-3.5" /> : <BellOff className="h-3.5 w-3.5" />}
            {soundOn ? "소리 켜짐" : "🔔 소리 켜기"}
          </button>
          <button
            type="button"
            onClick={() => setCompact((value) => !value)}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.03] px-2.5 py-2 text-[11px] text-slate-300 transition hover:text-white"
            title="카드 밀도"
          >
            <Gauge className="h-3.5 w-3.5" />
            {compact ? "크게" : "촘촘히"}
          </button>
          <button
            type="button"
            onClick={() => loadBoard()}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-cyan-400/40 bg-cyan-400/10 px-2.5 py-2 text-[11px] text-cyan-100 transition hover:bg-cyan-400/20"
          >
            {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RotateCcw className="h-3.5 w-3.5" />}
            새로고침
          </button>
          <button
            type="button"
            onClick={() => setPushOpen((open) => !open)}
            aria-expanded={pushOpen}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-400/10 px-2.5 py-2 text-[11px] text-amber-100 transition hover:bg-amber-400/20"
            title="공지·대회 푸시 발송"
          >
            🔔 푸시 발송
          </button>
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] text-slate-500">
          <span>{selected?.name || board?.tournament?.name || "대회를 선택하세요"}</span>
          {board?.tournament && (
            <>
              <span className="text-slate-600">·</span>
              <span>{board.tournament.mode} · {board.tournament.size}팀</span>
              {board.tournament.starts_at && (
                <>
                  <span className="text-slate-600">·</span>
                  <span>{clockOf(board.tournament.starts_at)} 시작</span>
                </>
              )}
              <span className="text-slate-600">·</span>
              <span>{showLive ? "실시간" : "지난 대회(1회 조회)"}</span>
              {lastSync > 0 && (
                <>
                  <span className="text-slate-600">·</span>
                  <span>{clockOf(new Date(lastSync).toISOString())} 갱신</span>
                </>
              )}
            </>
          )}
        </div>
      </div>

      {pushOpen && (
        <AdminPushSender
          tournament={selected || board?.tournament || null}
          onSent={() => setPushOpen(false)}
        />
      )}

      <WorldCupControlTower />

      {boardError && (
        <p className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">{boardError}</p>
      )}

      {/* 🔦 운영자 불빛 순서 가이드 (① 참가팀 → ② 대진표 → ③ 방 열기 → ④ 우승자) */}
      {board && (
        <AdminLightGuide
          tournament={board.tournament}
          matches={board.matches || []}
          stages={board.stages || []}
          busy={guideBusy}
          onAction={runGuide}
        />
      )}

      {/* 요약 · 경고 띠 (모바일에서 위에 고정) */}
      {board && (
        <div className="sticky top-0 z-20 -mx-1 space-y-1.5 bg-[#070b14]/95 px-1 py-1.5 backdrop-blur">
          <div className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px]">
              <span className="text-cyan-200">진행중 {summary.going}</span>
              <span className="text-slate-500">·</span>
              <span className="text-slate-300">대기 {summary.waiting}</span>
              <span className="text-slate-500">·</span>
              <span className="text-slate-400">종료 {summary.done}</span>
              <span className="text-slate-500">·</span>
              <span className={summary.problem ? "font-semibold text-rose-300" : "text-slate-500"}>⚠ 문제 {summary.problem}</span>
              <span className="text-slate-500">·</span>
              {/* M-1: 실시간 온라인 초록불 / 미접속 인원 */}
              <span className="inline-flex items-center gap-1 text-emerald-300" title="30초 하트비트를 보낸 접속 인원">
                <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.95)]" />
                온라인 {onlineStats.online}
              </span>
              <span className="text-slate-500">·</span>
              <span className={onlineStats.offline > 0 ? "text-slate-400" : "text-slate-500"} title="명단 중 아직 접속하지 않은 인원">
                ⚪ 미접속 {onlineStats.offline}
              </span>
            </div>
            <span className="shrink-0 font-display text-[9px] uppercase tracking-[0.16em] text-slate-600">
              {summary.total}경기{byeCount ? ` · 부전승 ${byeCount}` : ""}
            </span>
          </div>

          {alerts.length > 0 && (
            <button
              type="button"
              onClick={() => setFilter("problem")}
              className="flex w-full items-start gap-2 rounded-xl border border-rose-500/60 bg-rose-600/20 px-3 py-2 text-left text-[11px] text-rose-100 shadow-[0_0_20px_rgba(244,63,94,0.15)]"
            >
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 animate-pulse text-rose-300" />
              <span className="min-w-0 flex-1">
                {alerts.slice(0, 3).map((alert) => (
                  <span key={alert.key} className="block truncate">
                    ⚠ {alert.text}
                  </span>
                ))}
                {alerts.length > 3 && <span className="block text-rose-200/80">…외 {alerts.length - 3}건 · 눌러서 문제만 보기</span>}
              </span>
              <ChevronRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-300" />
            </button>
          )}
        </div>
      )}

      {/* 필터 */}
      {board && cards.length > 0 && (
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
          {[
            { key: "all", label: `전체 ${cards.length}` },
            { key: "going", label: `진행중 ${summary.going}` },
            { key: "waiting", label: `대기 ${summary.waiting}` },
            { key: "done", label: `종료 ${summary.done}` },
            { key: "problem", label: `⚠ 문제만 ${summary.problem}` },
          ].map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setFilter(item.key)}
              className={`shrink-0 rounded-lg border px-2.5 py-1.5 text-[11px] transition ${
                filter === item.key
                  ? item.key === "problem"
                    ? "border-rose-400/70 bg-rose-500/20 text-rose-100"
                    : "border-cyan-400/60 bg-cyan-400/15 text-cyan-100"
                  : "border-white/10 bg-white/[0.03] text-slate-400 hover:text-slate-200"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}

      {actionNote && (
        <p className="rounded-lg border border-emerald-400/30 bg-emerald-400/10 px-3 py-1.5 text-[11px] text-emerald-200">{actionNote}</p>
      )}

      {/* 복구 필요 — 양 팀이 정해졌는데 방이 안 열렸거나, 열린 뒤 문제가 있는 경기만 */}
      {recovery.length > 0 && (
        <div className="rounded-xl border border-amber-400/40 bg-amber-400/[0.06] px-3 py-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-semibold text-amber-100">⚠ 복구 필요 {recovery.length}경기</p>
            <span className="font-display text-[9px] uppercase tracking-[0.14em] text-amber-200/70">미개설 · 미종료</span>
          </div>
          <ul className="mt-1 space-y-1">
            {recovery.slice(0, 6).map((card) => (
              <li key={card.match.id} className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
                <button
                  type="button"
                  onClick={() => setDetailId(card.match.id)}
                  className="min-w-0 flex-1 basis-[60%] truncate text-left text-[10px] text-slate-200 hover:text-white"
                >
                  <span className="font-display text-[9px] text-slate-400">{card.match.round_label} {card.match.match_key}</span>{" "}
                  {teamName(card.match.team_a)} <span className="text-slate-500">vs</span> {teamName(card.match.team_b)}
                  <span className="ml-1 text-amber-200/80">{card.code ? "경기 미종료" : "방 미개설"}</span>
                </button>
                {!card.code && (
                  <button
                    type="button"
                    disabled={recoveryBusy === card.match.id}
                    onClick={() => openRoomNow(card)}
                    className="shrink-0 rounded border border-amber-400/50 bg-amber-400/15 px-1.5 py-0.5 text-[9px] text-amber-100 hover:bg-amber-400/25 disabled:opacity-50"
                  >
                    {recoveryBusy === card.match.id ? "…" : "방 열기"}
                  </button>
                )}
                <button
                  type="button"
                  disabled={recoveryBusy === card.match.id}
                  onClick={() => reopenNow(card)}
                  className={`shrink-0 rounded border px-1.5 py-0.5 text-[9px] disabled:opacity-50 ${
                    recoveryConfirm === card.match.id
                      ? "border-rose-400 bg-rose-500/30 text-rose-100"
                      : "border-white/15 text-slate-300 hover:text-white"
                  }`}
                >
                  {recoveryConfirm === card.match.id ? "재개 확인" : "방 재개"}
                </button>
              </li>
            ))}
          </ul>
          {recovery.length > 6 && <p className="mt-1 text-[9px] text-amber-200/70">…외 {recovery.length - 6}경기 · ⚠ 문제만에서 모두 볼 수 있습니다</p>}
        </div>
      )}

      {/* 카드 */}
      {loading && !board ? (
        <div className="panel flex items-center justify-center gap-2 px-5 py-16 text-sm text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" /> 현황을 불러오는 중…
        </div>
      ) : board && cards.length === 0 ? (
        <div className="panel px-5 py-12 text-center">
          <Swords className="mx-auto h-6 w-6 text-slate-600" />
          <p className="mt-3 text-sm text-slate-300">아직 생성된 경기가 없습니다.</p>
          <p className="mt-1 text-xs text-slate-500">
            {board.tournament?.teamCount === 0
              ? "참가 팀이 0팀입니다. 팀 신청이 들어오면 여기에 경기 카드가 표시됩니다."
              : "대진표를 만들면(브래킷 생성) 경기 카드가 라운드별로 표시됩니다."}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {visibleRounds.map((group) => {
            const closed = collapsed[group.round];
            const problems = group.cards.filter((card) => card.alerts.length > 0).length;
            const doneCount = group.cards.filter((card) => card.badge?.done ?? ["finished", "void"].includes(card.match.status)).length;
            return (
              <section key={group.round} className="rounded-2xl border border-white/10 bg-white/[0.015]">
                <button
                  type="button"
                  onClick={() => setCollapsed((prev) => ({ ...prev, [group.round]: !prev[group.round] }))}
                  className="flex w-full items-center gap-2 px-3 py-2 text-left"
                >
                  {closed ? <ChevronRight className="h-3.5 w-3.5 text-slate-500" /> : <ChevronDown className="h-3.5 w-3.5 text-slate-400" />}
                  <span className="text-xs font-semibold text-slate-100">{group.label}</span>
                  <span className="text-[10px] text-slate-500">
                    {group.cards.length}경기 · {doneCount}종료
                  </span>
                  {problems > 0 && (
                    <span className="ml-auto rounded border border-rose-400/50 bg-rose-500/15 px-1.5 py-0.5 text-[10px] text-rose-200">
                      ⚠ {problems}
                    </span>
                  )}
                  {group.round === activeRound && problems === 0 && (
                    <span className="ml-auto inline-flex items-center gap-1 text-[9px] uppercase tracking-[0.14em] text-cyan-300/80">
                      <Radio className="h-2.5 w-2.5" /> now
                    </span>
                  )}
                </button>
                {!closed && (
                  <div className={`grid gap-1.5 px-1.5 pb-2 ${compact ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" : "grid-cols-1 sm:grid-cols-2 xl:grid-cols-3"}`}>
                    {group.cards.map((card) => (
                      <MatchCard
                        key={card.match.id}
                        card={card}
                        compact={compact}
                        teamName={teamName}
                        now={now}
                        showLive={showLive}
                        onOpen={() => setDetailId(card.match.id)}
                      />
                    ))}
                  </div>
                )}
              </section>
            );
          })}
          {!visibleRounds.length && (
            <p className="rounded-xl border border-white/10 bg-white/[0.02] px-4 py-8 text-center text-xs text-slate-500">
              이 필터에 해당하는 경기가 없습니다.
            </p>
          )}
        </div>
      )}

      {detailCard && (
        <MatchDetail
          card={detailCard}
          teamName={teamName}
          now={now}
          onClose={() => setDetailId("")}
          onDone={onActionDone}
        />
      )}
    </div>
  );
}

function PresenceDot({ state, label }) {
  const tone = state === "in" ? "text-emerald-300" : state === "out" ? "text-rose-300" : "text-slate-600";
  return (
    <span className={`inline-flex items-center gap-1 ${tone}`} title={label}>
      <span aria-hidden>{state === "in" ? "●" : state === "out" ? "○" : "·"}</span>
      <span className="truncate">{label}</span>
    </span>
  );
}

function MatchCard({ card, compact, teamName, now, onOpen, showLive }) {
  const { match, room, sides, index, tone, alerts, present, expected, code } = card;
  // 2026-12-30 (R16-1 P2⑥): 방이 라이브인데 대진표 상태가 ready 로 남아 있으면 "진행중" — 봇 자동 경기는 "종료 (봇 자동)".
  const badge = card.badge || controlMatchBadge({ match, room, botMatch: card.botMatch });
  const done = badge.done;
  const live = badge.live;
  const buildLabel = match.result === "BYE" ? "부전승" : badge.label;
  const score = done && match.winner ? `${match.winner === match.team_a ? "A" : "B"} 승 · ${match.team_score_a} : ${match.team_score_b}` : "";
  const border = live ? "border-sky-400/60 ring-1 ring-sky-400/30" : TONE_CLASSES[tone] || TONE_CLASSES.idle;

  const TeamLine = ({ side, label }) => {
    const players = side === "a" ? sides.a : sides.b;
    const missing = players.filter((player) => entryOf(player, index).state === "out").length;
    const inCount = players.filter((player) => entryOf(player, index).state === "in").length;
    return (
      <div className={`flex items-start gap-1.5 ${compact ? "text-[10px]" : "text-[11px]"}`}>
        <span className="w-3 shrink-0 pt-0.5 font-display text-[9px] text-slate-500">{side.toUpperCase()}</span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className={`truncate font-semibold ${match.winner && match.winner === label ? "text-amber-200" : "text-slate-100"}`}>
              {teamName(label)}
            </span>
            {!done && players.length > 0 && card.known && (
              <span className={`shrink-0 font-display text-[9px] ${inCount === players.length ? "text-emerald-300" : "text-slate-400"}`}>
                {inCount}/{players.length}
              </span>
            )}
            {!done && card.known && missing > 0 && <span className="shrink-0 rounded bg-rose-500/15 px-1 text-[9px] text-rose-300">{missing}미입장</span>}
          </div>
          {!compact && !done && players.length > 0 && (
            <div className="mt-0.5 flex flex-wrap gap-x-2 gap-y-0.5 text-[10px]">
              {players.map((player, i) => (
                <PresenceDot key={`${player.name}-${i}`} state={entryOf(player, index).state} label={player.name || player.email} />
              ))}
            </div>
          )}
          {done && (side === "a" ? match.players_a : match.players_b)?.length > 0 && (
            <p className="mt-0.5 truncate text-[9px] text-slate-500">{(side === "a" ? match.players_a : match.players_b).join(" · ")}</p>
          )}
        </div>
      </div>
    );
  };

  return (
    <button
      type="button"
      onClick={onOpen}
      className={`w-full rounded-xl border px-2.5 text-left transition hover:border-white/30 ${border} ${compact ? "py-1.5" : "py-2"}`}
    >
      <div className="flex items-center justify-between gap-1">
        <span className="truncate font-display text-[9px] uppercase tracking-[0.14em] text-slate-400">
          {match.round_label || match.stage_key} · {match.match_key}
        </span>
        <span className="flex shrink-0 items-center gap-1">
          {alerts.length > 0 && <AlertTriangle className="h-3 w-3 text-rose-300" />}
          {card.botMatch && !done && (
            <span className="rounded bg-fuchsia-500/15 px-1.5 py-0.5 font-display text-[9px] text-fuchsia-200" title="봇 자동 경기 — 스케줄러가 자동 정산">🤖 봇</span>
          )}
          <span className={`rounded px-1.5 py-0.5 font-display text-[9px] ${live ? "bg-sky-400/20 text-sky-200" : done ? "bg-white/5 text-slate-400" : "bg-white/5 text-slate-300"}`}>
            {buildLabel}
          </span>
        </span>
      </div>

      <div className="mt-1 space-y-0.5">
        <TeamLine side="a" label={match.team_a} />
        <TeamLine side="b" label={match.team_b} />
      </div>

      <div className={`mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[9px] text-slate-500 ${compact ? "" : "border-t border-white/5 pt-1"}`}>
        <span className="inline-flex items-center gap-1 tabular-nums">
          <Clock className="h-2.5 w-2.5" /> {elapsedLabel(match, now)}
        </span>
        {!done && card.known && (
          <span className={`tabular-nums ${present === 0 ? "text-rose-300" : present >= expected ? "text-emerald-300" : "text-amber-300"}`}>
            입장 {present}/{expected}
          </span>
        )}
        {!done && !card.known && code && showLive && <span className="text-slate-500">입장 확인 중…</span>}
        {code ? (
          <span className="font-display tracking-[0.1em] text-cyan-300/90">{code}</span>
        ) : (
          <span className="text-slate-600">방 미개설</span>
        )}
        {score && <span className="ml-auto font-semibold text-amber-200">{score}</span>}
        {!score && match.result && match.result !== "BYE" && <span className="ml-auto text-rose-300">{match.result}</span>}
      </div>
    </button>
  );
}

function MatchDetail({ card, teamName, now, onClose, onDone }) {
  const { match, room, sides, index } = card;
  const [detail, setDetail] = useState(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const teamSize = TEAM_SIZE_BY_MODE[match.mode] || 3;
  const [scoresA, setScoresA] = useState(() => Array.from({ length: teamSize }, (_, i) => String(match.scores_a?.[i] ?? "")));
  const [scoresB, setScoresB] = useState(() => Array.from({ length: teamSize }, (_, i) => String(match.scores_b?.[i] ?? "")));
  const [confirmSide, setConfirmSide] = useState("");
  const [confirmReopen, setConfirmReopen] = useState(false);

  useEffect(() => {
    let alive = true;
    getControlMatchDetail({ data: { matchId: match.id } })
      .then((data) => alive && setDetail(data))
      .catch(() => alive && setDetail(null));
    return () => {
      alive = false;
    };
  }, [match.id]);

  const run = async (key, action, message) => {
    setBusy(key);
    setError("");
    try {
      await action();
      await onDone?.(message || "처리했습니다.");
      onClose();
    } catch (err) {
      setError(err?.message || "처리하지 못했습니다.");
    } finally {
      setBusy("");
    }
  };

  const sum = (list) => list.reduce((total, value) => total + (Number(value) || 0), 0);
  const sumA = sum(scoresA);
  const sumB = sum(scoresB);
  const done = ["finished", "void"].includes(match.status);
  const canOpen = Boolean(match.team_a && match.team_b) && !match.room_code;
  const canReopen = Boolean(match.team_a && match.team_b);

  const scores = detail?.scores || [];
  const rounds = [...new Set(scores.map((row) => row.round_index || 0))].sort((a, b) => a - b);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true">
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-white/12 bg-[#0a0f1a] sm:rounded-2xl">
        <div className="flex items-start justify-between gap-2 border-b border-white/10 px-4 py-3">
          <div className="min-w-0">
            <p className="font-display text-[10px] uppercase tracking-[0.16em] text-slate-500">
              {match.round_label || match.stage_key} · {match.match_key}
            </p>
            <p className="mt-0.5 truncate text-sm font-semibold text-white">
              {teamName(match.team_a)} <span className="text-slate-500">vs</span> {teamName(match.team_b)}
            </p>
            <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-slate-500">
              <span data-testid="control-detail-status">{card.badge?.label || STATUS_LABEL[match.status] || match.status}</span>
              <span>· {elapsedLabel(match, now)}</span>
              {match.scheduled_at && <span>· 예정 {clockOf(match.scheduled_at)}</span>}
              {card.code && <span>· 방 {card.code}</span>}
              {match.result && <span>· {match.result}</span>}
            </p>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg border border-white/10 p-1.5 text-slate-400 hover:text-white" aria-label="닫기">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-3">
          {done && match.winner && (
            <p className="mb-3 rounded-lg border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-xs text-amber-100">
              결과 · {teamName(match.winner)} 승 ({match.team_score_a} : {match.team_score_b})
              {match.result ? ` · ${match.result}` : ""}
            </p>
          )}

          <div className="grid gap-2 sm:grid-cols-2">
            {["a", "b"].map((side) => {
              const players = side === "a" ? sides.a : sides.b;
              const label = side === "a" ? match.team_a : match.team_b;
              return (
                <div key={side} className="rounded-xl border border-white/10 bg-white/[0.03] px-2.5 py-2">
                  <p className="truncate text-xs font-semibold text-slate-100">
                    <span className="mr-1 text-[9px] text-slate-500">{side.toUpperCase()}</span>
                    {teamName(label)}
                  </p>
                  <ul className="mt-1 space-y-1">
                    {players.map((player, i) => {
                      const entry = entryOf(player, index);
                      return (
                        <li key={`${player.name}-${i}`} className="flex items-center justify-between gap-1 text-[11px]">
                          <span className="flex min-w-0 items-center gap-1.5">
                            <span className={entry.state === "in" ? "text-emerald-300" : entry.state === "out" ? "text-rose-300" : "text-slate-600"}>
                              {entry.state === "in" ? "●" : entry.state === "out" ? "○" : "·"}
                            </span>
                            <span className="truncate text-slate-200">{player.name || player.email || "-"}</span>
                          </span>
                          <span className="shrink-0 text-[9px] tabular-nums text-slate-500">
                            {entry.state === "in" ? (entry.at ? `${clockOf(new Date(entry.at).toISOString())} 입장` : "입장") : entry.state === "out" ? "미입장" : "-"}
                          </span>
                        </li>
                      );
                    })}
                    {!players.length && <li className="text-[10px] text-slate-500">명단 없음</li>}
                  </ul>
                </div>
              );
            })}
          </div>

          <div className="mt-3">
            <p className="font-display text-[9px] uppercase tracking-[0.16em] text-slate-500">문제별 점수</p>
            {!detail ? (
              <p className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-500">
                <Loader2 className="h-3 w-3 animate-spin" /> 불러오는 중…
              </p>
            ) : scores.length === 0 ? (
              <p className="mt-1 text-[11px] text-slate-500">{room ? "아직 제출된 점수가 없습니다." : "방이 열리지 않아 점수가 없습니다."}</p>
            ) : (
              <div className="mt-1 overflow-x-auto">
                <table className="w-full text-left text-[10px]">
                  <thead className="text-[9px] uppercase tracking-[0.12em] text-slate-500">
                    <tr>
                      <th className="px-1 py-0.5">게임</th>
                      <th className="px-1 py-0.5">팀</th>
                      <th className="px-1 py-0.5">선수</th>
                      <th className="px-1 py-0.5 text-right">점수</th>
                      <th className="px-1 py-0.5 text-right">정답</th>
                      <th className="px-1 py-0.5">제출</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {scores.map((row) => (
                      <tr key={row.id}>
                        <td className="px-1 py-0.5 text-slate-400">{row.round_index ? `${row.round_index}게임` : "-"}</td>
                        <td className="px-1 py-0.5 text-slate-400">{row.team === "red" ? "A" : row.team === "blue" ? "B" : "-"}</td>
                        <td className="px-1 py-0.5 text-slate-200">{row.player_name || row.player_email}</td>
                        <td className="px-1 py-0.5 text-right tabular-nums text-slate-100">{row.score}</td>
                        <td className="px-1 py-0.5 text-right tabular-nums text-slate-400">{row.total ? `${row.correct}/${row.total}` : row.correct}</td>
                        <td className="px-1 py-0.5 tabular-nums text-slate-500">
                          {row.answered_at ? clockOf(new Date(row.answered_at).toISOString()) : clockOf(row.created_date)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {rounds.length > 1 && <p className="mt-1 text-[9px] text-slate-600">{rounds.length}게임 제출 기록</p>}
          </div>

          <div className="mt-3 rounded-xl border border-white/10 bg-white/[0.02] p-2.5">
            <p className="font-display text-[9px] uppercase tracking-[0.16em] text-slate-500">수동 점수 입력 (기존 함수)</p>
            <div className="mt-1.5 grid gap-2 sm:grid-cols-2">
              {[
                { key: "a", label: teamName(match.team_a), values: scoresA, set: setScoresA, total: sumA },
                { key: "b", label: teamName(match.team_b), values: scoresB, set: setScoresB, total: sumB },
              ].map((side) => (
                <div key={side.key} className="flex items-center gap-1">
                  <span className="w-3 font-display text-[9px] text-slate-500">{side.key.toUpperCase()}</span>
                  <span className="min-w-0 flex-1 truncate text-[10px] text-slate-300">{side.label}</span>
                  {side.values.map((value, i) => (
                    <input
                      key={i}
                      inputMode="numeric"
                      value={value}
                      onChange={(event) => side.set((prev) => prev.map((row, index2) => (index2 === i ? event.target.value.replace(/[^0-9]/g, "") : row)))}
                      className="w-10 rounded border border-white/12 bg-black/30 px-1 py-0.5 text-center text-[10px] text-slate-100 outline-none"
                      placeholder="-"
                      aria-label={`${side.label} 선수 ${i + 1} 점수`}
                    />
                  ))}
                  <span className="w-8 text-right text-[10px] tabular-nums text-amber-200">{side.total}</span>
                </div>
              ))}
            </div>
            <button
              type="button"
              disabled={Boolean(busy)}
              onClick={() =>
                run(
                  "score",
                  () =>
                    adminReportMatch({
                      data: {
                        matchId: match.id,
                        scoresA: scoresA.slice(0, TEAM_SIZE_BY_MODE[match.mode] || 3).map((value) => Number(value) || 0),
                        scoresB: scoresB.slice(0, TEAM_SIZE_BY_MODE[match.mode] || 3).map((value) => Number(value) || 0),
                        reason: "컨트롤 타워 수동 점수",
                      },
                    }),
                  "점수를 반영했습니다.",
                )
              }
              className="mt-2 w-full rounded-lg border border-cyan-400/40 bg-cyan-400/10 py-1.5 text-[11px] text-cyan-100 transition hover:bg-cyan-400/20 disabled:opacity-60"
            >
              {busy === "score" ? <Loader2 className="mx-auto h-3 w-3 animate-spin" /> : "점수 저장 · 승자 자동 판정"}
            </button>
          </div>

          {error && <p className="mt-2 rounded-lg border border-rose-400/30 bg-rose-500/10 px-2 py-1.5 text-[11px] text-rose-200">{error}</p>}
        </div>

        <div className="border-t border-white/10 px-4 py-2.5">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              disabled={!canOpen || Boolean(busy)}
              onClick={() => run("open", () => adminOpenMatchRoom({ data: { matchId: match.id } }), "방을 열었습니다.")}
              className="inline-flex items-center gap-1 rounded-lg border border-amber-400/40 bg-amber-400/10 px-2.5 py-1.5 text-[11px] text-amber-100 transition hover:bg-amber-400/20 disabled:opacity-40"
            >
              {busy === "open" ? <Loader2 className="h-3 w-3 animate-spin" /> : <DoorOpen className="h-3 w-3" />} 방 열기
            </button>
            <button
              type="button"
              disabled={!canReopen || Boolean(busy)}
              onClick={() => {
                if (!confirmReopen) {
                  setConfirmReopen(true);
                  setError("방 재개는 점수를 0으로 되돌리고 새 방을 엽니다. 한 번 더 누르면 실행됩니다.");
                  return;
                }
                run("reopen", () => adminReopenMatch({ data: { matchId: match.id, reason: "컨트롤 타워 방 재개" } }), "경기를 다시 열었습니다.");
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-sky-400/40 bg-sky-400/10 px-2.5 py-1.5 text-[11px] text-sky-100 transition hover:bg-sky-400/20 disabled:opacity-40"
            >
              {busy === "reopen" ? <Loader2 className="h-3 w-3 animate-spin" /> : <RotateCcw className="h-3 w-3" />} 방 재개
            </button>
            <span className="ml-auto flex items-center gap-1">
              {["a", "b"].map((side) => (
                <button
                  key={side}
                  type="button"
                  disabled={done || Boolean(busy)}
                  onClick={() => {
                    if (confirmSide !== side) {
                      setConfirmSide(side);
                      setError(`${side.toUpperCase()} 팀 몰수 처리입니다. 한 번 더 누르면 확정됩니다.`);
                      return;
                    }
                    run(
                      `forfeit-${side}`,
                      () =>
                        adminForfeit({
                          data: { matchId: match.id, side, reason: "컨트롤 타워 몰수 처리" },
                        }),
                      "몰수 처리했습니다.",
                    );
                  }}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-[10px] transition disabled:opacity-40 ${
                    confirmSide === side ? "border-rose-500 bg-rose-500/30 text-rose-100" : "border-white/12 bg-white/[0.03] text-slate-400 hover:text-rose-200"
                  }`}
                >
                  <UserX className="h-3 w-3" /> {side.toUpperCase()} 몰수
                </button>
              ))}
            </span>
          </div>
          <p className="mt-1 text-[9px] text-slate-600">모든 버튼은 기존 관리자 함수입니다. 이 화면 자체는 읽기 전용입니다.</p>
        </div>
      </div>
    </div>
  );
}
