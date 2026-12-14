import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, ArrowUp, Timer, Trophy } from "lucide-react";
import EscapeQuiz from "@/components/escape/EscapeQuiz";
import EscapeJoystick from "@/components/escape/EscapeJoystick";
import { ESCAPE_DOORS, ESCAPE_PENALTY_MS, ESCAPE_TIERS, ESCAPE_TIER_ORDER, escapeResultScore, formatEscapeTime } from "@/lib/escapeRoom";
import { MISSION_BADGES, isStepCorrect, missionSummary, normalizeDoorMission } from "@/lib/escapeMissions";
import { drawNameTag, paletteColor } from "@/components/escape/nameTag";

const keyAt = (x, y) => `${x},${y}`;
const MOVE_MS = 110;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

// 아주 오래된 브라우저(크롬 99 미만·구형 안드로이드 웹뷰)에는 roundRect가 없다 → 없으면 직접 그린다.
// (없을 때 매 프레임 예외가 나면 미로 캔버스가 검게 멈춘다.)
function ensureRoundRect(ctx) {
  if (!ctx || typeof ctx.roundRect === "function") return;
  ctx.roundRect = function roundRect(x, y, w, h, radii) {
    const raw = Array.isArray(radii) ? radii[0] : radii;
    const r = Math.max(0, Math.min(Number(raw) || 0, Math.abs(w) / 2, Math.abs(h) / 2));
    this.moveTo(x + r, y);
    this.lineTo(x + w - r, y);
    this.arcTo(x + w, y, x + w, y + r, r);
    this.lineTo(x + w, y + h - r);
    this.arcTo(x + w, y + h, x + w - r, y + h, r);
    this.lineTo(x + r, y + h);
    this.arcTo(x, y + h, x, y + h - r, r);
    this.lineTo(x, y + r);
    this.arcTo(x, y, x + r, y, r);
    return this;
  };
}

// 화면에 한 번에 보여 줄 타일 수.
// 모바일은 좁게(확대) 잡아 아바타·문을 크게 보여 주고, 데스크톱은 넓게 잡는다.
function viewTiles(w, compact) {
  if (compact) return { cols: 9, rows: 7 };
  if (w < 520) return { cols: 9, rows: 10 };
  if (w < 820) return { cols: 13, rows: 10 };
  return { cols: 17, rows: 11 };
}

/**
 * 탑다운 미로 방탈출 플레이 화면.
 * - PC: 방향키/WASD, 모바일: 터치 조이스틱
 * - 잠긴 문에 닿으면 퀴즈 → 정답 시 문 열림, 오답 시 5초 잠금
 * - 문 25개를 모두 열고 탈출구에 닿으면 완주(1/1000초 기록)
 * - 카메라가 아바타를 화면 중앙에 고정(확대 추적)하고, 전체 지도는 미니맵으로 본다.
 * - HUD(통과한 문·탈출 기록·오답)는 미로 바깥 상단, 조이스틱·미니맵은 미로 아래 바에 둔다.
 * map과 questions(문 순서와 같은 배열)는 참가자 전원이 동일하다.
 */
export default function EscapeArena({
  map,
  questions,
  startAt = 0,
  language = "ko",
  playerName = "",
  onDoorOpen,
  onFinish,
  onExit,
  resultActions = null,
  compact = false,
  initialOpened = [],
  onPresence = null,
}) {
  const ko = language !== "en";
  const groupRef = useRef(null);
  const canvasRef = useRef(null);
  const minimapRef = useRef(null);
  const wrapRef = useRef(null);
  const posRef = useRef({ x: map.start.x, y: map.start.y });
  const moveRef = useRef(null);
  const facingRef = useRef({ x: 0, y: 1 });
  const openedRef = useRef(new Set(initialOpened || []));
  const penaltiesRef = useRef(0);
  const finishedRef = useRef(false);
  const quizDoorRef = useRef(null);
  const penaltyUntilRef = useRef(0);
  const startAtRef = useRef(startAt || Date.now());
  const elapsedRef = useRef(0);
  const presenceRef = useRef(onPresence);
  const lastPresenceAt = useRef(0);

  useEffect(() => {
    presenceRef.current = onPresence;
  }, [onPresence]);
  const keysRef = useRef({ up: false, down: false, left: false, right: false });
  const stickRef = useRef({ x: 0, y: 0 });
  const apiRef = useRef({ stepIntoDoor: () => {}, tryStep: () => {} });
  const openQuizRef = useRef(() => {});
  const pushPresenceRef = useRef(() => {});
  // 게임 루프 생존 확인용 프레임 카운터(검증 훅에서만 읽는다).
  const frameRef = useRef(0);
  const playerNameRef = useRef(playerName);
  useEffect(() => {
    playerNameRef.current = playerName;
  }, [playerName]);

  const resetMission = () => {
    missionRef.current = { index: 0, cleared: 0 };
    setMissionTick({ index: 0, cleared: 0 });
  };

  const questionsByDoor = useMemo(() => {
    const out = new Map();
    (questions || []).forEach((question, index) => {
      const door = map.doors[index];
      if (door && question) out.set(door.id, question);
    });
    return out;
  }, [map, questions]);

  // 문별 미션(4지선다·타이핑·문장 나열·보스 미션). 예전 방(문항 1개)도 그대로 읽힌다.
  const doorMissions = useMemo(() => {
    const out = new Map();
    for (const door of map.doors) {
      const question = questionsByDoor.get(door.id);
      if (question) out.set(door.id, normalizeDoorMission(question, door.tier));
    }
    return out;
  }, [map, questionsByDoor]);
  const doorMissionsRef = useRef(doorMissions);
  useEffect(() => {
    doorMissionsRef.current = doorMissions;
  }, [doorMissions]);

  const [doorCount, setDoorCount] = useState(() => (initialOpened || []).length);
  const [playerPos, setPlayerPos] = useState({ x: map.start.x, y: map.start.y });
  const [penalties, setPenalties] = useState(0);
  const [elapsed, setElapsed] = useState(() => Math.max(0, Date.now() - (startAt || Date.now())));
  const [quizDoor, setQuizDoor] = useState(null);
  const [lastPick, setLastPick] = useState(null);
  // 미션 진행 — 일반 문은 index 0 하나, 보스 문은 연속으로 맞힌 수(cleared)와 지금 문제(index).
  const [missionTick, setMissionTick] = useState({ index: 0, cleared: 0 });
  const missionRef = useRef({ index: 0, cleared: 0 });
  const [penaltyUntil, setPenaltyUntil] = useState(0);
  const [result, setResult] = useState(null);
  const [toast, setToast] = useState("");
  const [clock, setClock] = useState(0);
  const [counting, setCounting] = useState(() => Boolean(startAt && startAt > Date.now()));

  useEffect(() => {
    startAtRef.current = startAt || Date.now();
    setCounting(Boolean(startAt && startAt > Date.now()));
  }, [startAt]);

  // 3·2·1 카운트다운과 오답 잠금 카운트는 120ms 시계로 갱신한다.
  useEffect(() => {
    if (!counting && !penaltyUntil) return undefined;
    const id = setInterval(() => {
      setClock((value) => value + 1);
      if (startAtRef.current <= Date.now()) setCounting(false);
    }, 120);
    return () => clearInterval(id);
  }, [counting, penaltyUntil]);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(""), 2200);
    return () => clearTimeout(timer);
  }, [toast]);

  // 플레이가 시작되면 놀이판이 화면 안에 다 들어오도록 한 번만 스크롤한다(조이스틱이 화면 밖으로 나가지 않게).
  useEffect(() => {
    const group = groupRef.current;
    if (!group) return;
    const rect = group.getBoundingClientRect();
    if (rect.top >= 0 && rect.bottom <= window.innerHeight) return;
    group.scrollIntoView({ behavior: "smooth", block: "center" });
  }, []);

  // ── 게임 루프: 이동·타이머·그리기 ──────────────────────────────────
  // 깜박임 방지: 부모(방 화면)가 상태를 자주 새로 받아 map 객체 참조가 바뀌어도
  // 캔버스를 다시 잡지 않도록, 루프는 mapRef 를 읽고 seed 가 바뀔 때만 다시 시작한다.
  const mapRef = useRef(map);
  mapRef.current = map;
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const map = mapRef.current;
    const ctx = canvas.getContext("2d");
    ensureRoundRect(ctx);
    let raf = 0;
    let lastShown = 0;
    let size = { w: 320, h: 320 };
    let miniSize = { w: 0, h: 0 };
    let dpr = 1;
    let lastMiniKey = "";

    const resize = () => {
      const wrap = wrapRef.current;
      if (!wrap) return;
      const rect = wrap.getBoundingClientRect();
      dpr = Math.min(2.5, window.devicePixelRatio || 1);
      const next = { w: Math.max(220, Math.floor(rect.width)), h: Math.max(200, Math.floor(rect.height)) };
      // 크기가 그대로면 다시 잡지 않는다(불필요한 캔버스 초기화 → 깜박임 방지).
      if (next.w === size.w && next.h === size.h) return;
      size = next;
      const bw = Math.floor(size.w * dpr);
      const bh = Math.floor(size.h * dpr);
      if (canvas.width !== bw || canvas.height !== bh) {
        canvas.width = bw;
        canvas.height = bh;
      }
      // canvas.style.width/height 는 CSS(h-full w-full)에 맡긴다.
      // px 로 고정하면 그리드 열 폭이 캔버스에 밀려 늘어나는 피드백 루프(무한 확장·깜박임)가 생긴다.
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const mini = minimapRef.current;
      if (mini) {
        const mrect = mini.getBoundingClientRect();
        miniSize = { w: Math.max(60, Math.floor(mrect.width)), h: Math.max(40, Math.floor(mrect.height)) };
        const mw = Math.floor(miniSize.w * dpr);
        const mh = Math.floor(miniSize.h * dpr);
        if (mini.width !== mw || mini.height !== mh) {
          mini.width = mw;
          mini.height = mh;
          lastMiniKey = ""; // 크기가 바뀌면 미니맵을 다시 그린다.
        }
      }
    };
    resize();
    const observer = new ResizeObserver(resize);
    if (wrapRef.current) observer.observe(wrapRef.current);

    const finishRun = () => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      const escapedMs = Math.max(0, Date.now() - startAtRef.current);
      const scored = escapeResultScore(map, [...openedRef.current]);
      const payload = {
        escapedMs,
        doors: openedRef.current.size,
        penalties: penaltiesRef.current,
        opened: [...openedRef.current],
        score: scored.score,
        maxScore: scored.maxScore,
        correct: scored.correct,
        byTier: scored.byTier,
      };
      elapsedRef.current = escapedMs;
      setResult(payload);
      setElapsed(escapedMs);
      onFinish?.(payload);
    };

    let lastPresenceKey = "";
    const pushPresence = (force = false) => {
      if (!presenceRef.current) return;
      const now = Date.now();
      const activeMission = quizDoorRef.current ? doorMissionsRef.current.get(quizDoorRef.current.id) : null;
      const activeKind = quizDoorRef.current ? activeMission?.kind || "choice" : "";
      const missionNeed = quizDoorRef.current ? activeMission?.need || 1 : 0;
      const activeStepIndex = quizDoorRef.current ? missionRef.current.index : 0;
      const lockedUntil = penaltyUntilRef.current > now ? penaltyUntilRef.current : 0;
      const key = `${posRef.current.x},${posRef.current.y}|${quizDoorRef.current?.id || ""}|${activeKind}|${activeStepIndex}|${lockedUntil}|${openedRef.current.size}|${penaltiesRef.current}`;
      // 바뀐 게 없으면 자주 쓰지 않는다(중계 비용 절감). 위치는 1.2초 간격으로 신선하게 유지한다.
      if (!force && key === lastPresenceKey && now - lastPresenceAt.current < 8000) return;
      if (!force && now - lastPresenceAt.current < 1200) return;
      lastPresenceAt.current = now;
      lastPresenceKey = key;
      presenceRef.current({
        pos: { x: posRef.current.x, y: posRef.current.y },
        activeDoor: quizDoorRef.current?.id || "",
        activeKind: activeKind || "",
        activeStepIndex,
        missionNeed,
        lockedUntil,
        doors: openedRef.current.size,
        penalties: penaltiesRef.current,
      });
    };
    pushPresenceRef.current = pushPresence;

    const openQuiz = (door) => {
      if (quizDoorRef.current) return;
      quizDoorRef.current = door;
      setQuizDoor(door);
      setLastPick(null);
      missionRef.current = { index: 0, cleared: 0 };
      setMissionTick({ index: 0, cleared: 0 });
      pushPresence(true);
    };
    openQuizRef.current = openQuiz;

    const tryStep = (dx, dy) => {
      if (finishedRef.current || quizDoorRef.current) return;
      if (Date.now() < penaltyUntilRef.current) return;
      if (moveRef.current) return;
      const { x, y } = posRef.current;
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= map.cols || ny >= map.rows) return;
      if (map.walls[ny][nx] !== 0) return;
      const door = map.doorAt.get(keyAt(nx, ny));
      if (door && !openedRef.current.has(door.id)) {
        if (dx) facingRef.current = { x: dx, y: 0 };
        else facingRef.current = { x: 0, y: dy };
        openQuiz(door);
        return;
      }
      if (dx) facingRef.current = { x: dx, y: 0 };
      else facingRef.current = { x: 0, y: dy };
      moveRef.current = { fromX: x, fromY: y, toX: nx, toY: ny, t0: performance.now(), dur: MOVE_MS };
    };

    const stepIntoDoor = (door) => {
      if (!door) return;
      const { x, y } = posRef.current;
      if (Math.abs(door.x - x) + Math.abs(door.y - y) !== 1) return;
      facingRef.current = { x: door.x - x, y: door.y - y };
      moveRef.current = { fromX: x, fromY: y, toX: door.x, toY: door.y, t0: performance.now(), dur: MOVE_MS };
    };

    apiRef.current = { stepIntoDoor, tryStep };

    const inputDir = () => {
      const keys = keysRef.current;
      if (keys.up) return [0, -1];
      if (keys.down) return [0, 1];
      if (keys.left) return [-1, 0];
      if (keys.right) return [1, 0];
      const stick = stickRef.current;
      if (stick.x || stick.y) return [stick.x, stick.y];
      return null;
    };

    const playerPixel = (now) => {
      const move = moveRef.current;
      if (!move) return { x: posRef.current.x, y: posRef.current.y };
      const t = clamp((now - move.t0) / move.dur, 0, 1);
      const ease = t * t * (3 - 2 * t);
      return { x: move.fromX + (move.toX - move.fromX) * ease, y: move.fromY + (move.toY - move.fromY) * ease };
    };

    // 문 위의 미션 배지 — 🔒 4지선다 · ⌨️ 타이핑 · 🧩 문장 나열 · 👑 보스 미션(진행 수 표시).
    const drawLock = (px, py, tile, door) => {
      const tier = ESCAPE_TIERS[door.tier] || ESCAPE_TIERS.normal;
      const mission = doorMissionsRef.current.get(door.id);
      const kind = mission?.kind || "choice";
      const badge = MISSION_BADGES[kind] || MISSION_BADGES.choice;
      ctx.save();
      ctx.fillStyle = tier.soft;
      ctx.strokeStyle = tier.line;
      ctx.lineWidth = Math.max(1.5, tile * 0.06);
      ctx.beginPath();
      ctx.roundRect(px + tile * 0.14, py + tile * 0.14, tile * 0.72, tile * 0.72, tile * 0.14);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = tier.color;
      ctx.font = `${Math.round(tile * 0.4)}px system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const glyphY = kind === "boss" ? py + tile / 2 - tile * 0.02 : py + tile / 2 + tile * 0.02;
      ctx.fillText(badge.icon, px + tile / 2, glyphY);
      // 지금 도전 중인 보스 문은 "2/5"를 함께 보여 준다.
      if (kind === "boss" && mission?.need) {
        const live = quizDoorRef.current?.id === door.id ? missionRef.current.cleared : 0;
        ctx.fillStyle = "#fde68a";
        ctx.font = `bold ${Math.round(tile * 0.2)}px system-ui, sans-serif`;
        ctx.fillText(`${live}/${mission.need}`, px + tile / 2, py + tile * 0.76);
      }
      ctx.restore();
    };

    // 아바타 — 눈·표정·모자·발·망토가 있는 미니 탐험가 캐릭터.
    // 타일보다 살짝 크게 그려 좁은 폰 화면에서도 "내 아바타"가 한눈에 보이게 한다.
    const drawAvatar = (cx, cy, tile, now, moving) => {
      const face = facingRef.current;
      const bob = moving ? Math.sin(now / 90) * tile * 0.05 : Math.sin(now / 520) * tile * 0.025;
      const stride = moving ? Math.sin(now / 90) : 0;
      const pulse = 0.5 + 0.5 * Math.sin(now / 460);
      const headR = tile * 0.32;
      const headY = cy - tile * 0.18 + bob;

      ctx.save();
      ctx.lineJoin = "round";

      // 1) 바닥 발광 링 + 후광 — 어두운 미로에서 한눈에 "내 아바타"로 보이게.
      const halo = ctx.createRadialGradient(cx, cy + tile * 0.16, tile * 0.05, cx, cy + tile * 0.16, tile * 0.78);
      halo.addColorStop(0, `rgba(125, 243, 255, ${0.3 + pulse * 0.16})`);
      halo.addColorStop(0.5, "rgba(34, 211, 238, 0.14)");
      halo.addColorStop(1, "rgba(34, 211, 238, 0)");
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, cy + tile * 0.16, tile * 0.78, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = `rgba(165, 243, 252, ${0.45 + pulse * 0.35})`;
      ctx.lineWidth = Math.max(1.4, tile * 0.055);
      ctx.beginPath();
      ctx.ellipse(cx, cy + tile * 0.22, tile * (0.46 + pulse * 0.03), tile * 0.26, 0, 0, Math.PI * 2);
      ctx.stroke();

      // 2) 그림자
      ctx.fillStyle = "rgba(0,0,0,0.5)";
      ctx.beginPath();
      ctx.ellipse(cx, cy + tile * 0.34, tile * 0.23, tile * 0.08, 0, 0, Math.PI * 2);
      ctx.fill();

      // 3) 발 — 걸을 때 번갈아 들린다.
      ctx.fillStyle = "#0e7490";
      ctx.beginPath();
      ctx.ellipse(cx - tile * 0.12, cy + tile * 0.31 - Math.max(0, stride) * tile * 0.07, tile * 0.085, tile * 0.055, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(cx + tile * 0.12, cy + tile * 0.31 - Math.max(0, -stride) * tile * 0.07, tile * 0.085, tile * 0.055, 0, 0, Math.PI * 2);
      ctx.fill();

      // 4) 망토/배낭 (바라보는 반대쪽으로 살짝 보인다)
      ctx.fillStyle = "rgba(12, 95, 120, 0.98)";
      ctx.beginPath();
      ctx.ellipse(
        cx - face.x * tile * 0.15,
        cy + tile * 0.06 + bob - face.y * tile * 0.09,
        tile * 0.21,
        tile * 0.2,
        0,
        0,
        Math.PI * 2,
      );
      ctx.fill();

      // 5) 몸통
      const bodyGrad = ctx.createLinearGradient(cx, cy + bob, cx, cy + tile * 0.34 + bob);
      bodyGrad.addColorStop(0, "#a5f3fc");
      bodyGrad.addColorStop(1, "#0891b2");
      ctx.fillStyle = bodyGrad;
      ctx.beginPath();
      ctx.roundRect(cx - tile * 0.21, cy + tile * 0.04 + bob, tile * 0.42, tile * 0.3, tile * 0.14);
      ctx.fill();
      ctx.strokeStyle = "rgba(4, 40, 58, 0.9)";
      ctx.lineWidth = Math.max(1.2, tile * 0.04);
      ctx.stroke();
      // 가슴 배지
      ctx.fillStyle = "rgba(253, 224, 71, 0.98)";
      ctx.beginPath();
      ctx.arc(cx, cy + tile * 0.18 + bob, tile * 0.06, 0, Math.PI * 2);
      ctx.fill();

      // 6) 머리
      const faceGrad = ctx.createRadialGradient(cx - headR * 0.35, headY - headR * 0.45, headR * 0.2, cx, headY, headR * 1.05);
      faceGrad.addColorStop(0, "#ffffff");
      faceGrad.addColorStop(1, "#c7f0ff");
      ctx.fillStyle = faceGrad;
      ctx.beginPath();
      ctx.arc(cx, headY, headR, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(4, 40, 58, 0.95)";
      ctx.lineWidth = Math.max(1.2, tile * 0.038);
      ctx.stroke();

      // 목도리 — 머리와 몸을 갈라 주고 색을 더한다.
      ctx.fillStyle = "#fb7185";
      ctx.beginPath();
      ctx.ellipse(cx + face.x * tile * 0.03, headY + headR * 0.92, headR * 0.62, headR * 0.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#f43f5e";
      ctx.beginPath();
      ctx.ellipse(cx + headR * 0.5 + face.x * tile * 0.05, headY + headR * 1.08, headR * 0.18, headR * 0.26, 0.5, 0, Math.PI * 2);
      ctx.fill();

      // 7) 탐험가 모자 — 주황색이라 파란 미로에서 확실히 눈에 띈다.
      ctx.fillStyle = "#f59e0b";
      ctx.beginPath();
      ctx.arc(cx, headY - headR * 0.04, headR * 1.04, Math.PI * 1.02, Math.PI * 1.98);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "rgba(120, 53, 15, 0.85)";
      ctx.lineWidth = Math.max(1, tile * 0.028);
      ctx.stroke();
      // 모자 챙 — 바라보는 쪽으로 살짝 기울인다.
      ctx.fillStyle = "#fbbf24";
      ctx.beginPath();
      ctx.ellipse(cx + face.x * headR * 0.22, headY - headR * 0.3, headR * 1.06, headR * 0.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(120, 53, 15, 0.85)";
      ctx.lineWidth = Math.max(1, tile * 0.026);
      ctx.stroke();

      // 8) 눈 (바라보는 방향으로 시선 이동) + 하이라이트
      const eyeX = cx + face.x * headR * 0.16;
      const eyeY = headY + headR * 0.24 + face.y * headR * 0.14;
      ctx.fillStyle = "#08283a";
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(eyeX + side * headR * 0.36, eyeY, headR * 0.18, headR * 0.24, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = "rgba(255,255,255,0.95)";
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(eyeX + side * headR * 0.36 + headR * 0.06, eyeY - headR * 0.09, headR * 0.07, 0, Math.PI * 2);
        ctx.fill();
      }

      // 9) 웃는 입 + 볼
      ctx.strokeStyle = "#08283a";
      ctx.lineWidth = Math.max(1.2, tile * 0.035);
      ctx.beginPath();
      ctx.arc(eyeX, eyeY + headR * 0.3, headR * 0.27, Math.PI * 0.12, Math.PI * 0.88);
      ctx.stroke();
      ctx.fillStyle = "rgba(251, 113, 133, 0.5)";
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(eyeX + side * headR * 0.72, eyeY + headR * 0.18, headR * 0.12, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    };

    const drawMinimap = (camX, camY, tile, visibleW, visibleH) => {
      const mini = minimapRef.current;
      if (!mini || !miniSize.w) return;
      const key = `${posRef.current.x},${posRef.current.y}|${openedRef.current.size}|${miniSize.w}x${miniSize.h}|${Math.round(tile)}`;
      if (key === lastMiniKey) return;
      lastMiniKey = key;
      const mctx = mini.getContext("2d");
      const mw = miniSize.w;
      const mh = miniSize.h;
      mctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      mctx.clearRect(0, 0, mw, mh);
      mctx.fillStyle = "rgba(3, 7, 18, 0.9)";
      mctx.fillRect(0, 0, mw, mh);
      const sx = mw / map.cols;
      const sy = mh / map.rows;
      mctx.fillStyle = "rgba(148, 163, 184, 0.34)";
      for (let y = 0; y < map.rows; y += 1) {
        for (let x = 0; x < map.cols; x += 1) {
          if (map.walls[y][x] !== 0) continue;
          mctx.fillRect(x * sx, y * sy, Math.max(1, sx - 0.2), Math.max(1, sy - 0.2));
        }
      }
      for (const door of map.doors) {
        const tier = ESCAPE_TIERS[door.tier] || ESCAPE_TIERS.normal;
        mctx.fillStyle = openedRef.current.has(door.id) ? "rgba(52, 211, 153, 0.8)" : tier.color;
        mctx.fillRect(door.x * sx - 0.5, door.y * sy - 0.5, Math.max(1.5, sx * 1.2), Math.max(1.5, sy * 1.2));
      }
      const allOpen = openedRef.current.size >= ESCAPE_DOORS;
      mctx.fillStyle = allOpen ? "#34d399" : "#fb7185";
      mctx.fillRect(map.exit.x * sx - 0.5, map.exit.y * sy - 0.5, Math.max(2, sx * 1.4), Math.max(2, sy * 1.4));
      // 지금 보이는 구간 표시
      mctx.strokeStyle = "rgba(34, 211, 238, 0.6)";
      mctx.lineWidth = 1;
      mctx.strokeRect((camX / tile) * sx, (camY / tile) * sy, (visibleW / tile) * sx, (visibleH / tile) * sy);
      mctx.fillStyle = "#e2f8ff";
      mctx.beginPath();
      mctx.arc((posRef.current.x + 0.5) * sx, (posRef.current.y + 0.5) * sy, Math.max(1.8, sx * 0.9), 0, Math.PI * 2);
      mctx.fill();
    };

    const draw = (now) => {
      const { w, h } = size;
      const view = viewTiles(w, compact);
      const tile = clamp(Math.min(w / view.cols, h / view.rows), 18, 72);
      const player = playerPixel(now);
      const worldW = map.cols * tile;
      const worldH = map.rows * tile;
      // 모바일(좁은 화면)은 아바타를 항상 화면 중앙에 고정하고,
      // 넓은 화면은 아바타가 화면 밖으로 나가지 않게 미로 안에서만 카메라를 움직인다.
      const followCenter = w < 520;
      const camTargetX = player.x * tile + tile / 2 - w / 2;
      const camTargetY = player.y * tile + tile / 2 - h / 2;
      const camX = worldW <= w ? (worldW - w) / 2 : followCenter ? camTargetX : clamp(camTargetX, 0, worldW - w);
      const camY = worldH <= h ? (worldH - h) / 2 : followCenter ? camTargetY : clamp(camTargetY, 0, worldH - h);

      ctx.clearRect(0, 0, w, h);
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, "#050a16");
      bg.addColorStop(1, "#03060f");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      const startX = Math.floor(camX / tile) - 1;
      const endX = Math.ceil((camX + w) / tile) + 1;
      const startY = Math.floor(camY / tile) - 1;
      const endY = Math.ceil((camY + h) / tile) + 1;

      for (let y = startY; y <= endY; y += 1) {
        for (let x = startX; x <= endX; x += 1) {
          const px = x * tile - camX;
          const py = y * tile - camY;
          const outside = x < 0 || y < 0 || x >= map.cols || y >= map.rows;
          if (outside) {
            // 미로 바깥은 두꺼운 암반 벽 — 카메라가 아바타를 중앙에 두어도 빈 화면이 보이지 않고,
            // 미로의 벽과 이어져 "동굴을 파낸 미로"처럼 보인다.
            const rock = ctx.createLinearGradient(px, py, px, py + tile);
            rock.addColorStop(0, "#141f42");
            rock.addColorStop(1, "#0a1128");
            ctx.fillStyle = rock;
            ctx.beginPath();
            ctx.roundRect(px + 1, py + 1, tile - 2, tile - 2, Math.max(2, tile * 0.14));
            ctx.fill();
            ctx.strokeStyle = "rgba(94, 234, 255, 0.07)";
            ctx.lineWidth = 1;
            ctx.stroke();
            continue;
          }
          if (map.walls[y][x] === 0) {
            ctx.fillStyle = (x + y) % 2 === 0 ? "#070e20" : "#081127";
            ctx.fillRect(px, py, tile + 0.5, tile + 0.5);
            ctx.fillStyle = "rgba(148, 163, 184, 0.10)";
            ctx.fillRect(px + tile * 0.46, py + tile * 0.46, Math.max(1, tile * 0.08), Math.max(1, tile * 0.08));
            continue;
          }
          const grad = ctx.createLinearGradient(px, py, px, py + tile);
          grad.addColorStop(0, "#16224a");
          grad.addColorStop(1, "#0a1128");
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.roundRect(px + 1, py + 1, tile - 2, tile - 2, Math.max(2, tile * 0.14));
          ctx.fill();
          ctx.strokeStyle = "rgba(94, 234, 255, 0.10)";
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      }

      // 미로 경계 — 화면 밖으로 나간 부분과 구분되게.
      ctx.strokeStyle = "rgba(56, 189, 248, 0.32)";
      ctx.lineWidth = 2;
      ctx.strokeRect(-camX, -camY, worldW, worldH);

      for (const door of map.doors) {
        if (door.x < startX - 1 || door.x > endX + 1 || door.y < startY - 1 || door.y > endY + 1) continue;
        const px = door.x * tile - camX;
        const py = door.y * tile - camY;
        if (openedRef.current.has(door.id)) {
          const tier = ESCAPE_TIERS[door.tier] || ESCAPE_TIERS.normal;
          ctx.save();
          ctx.strokeStyle = tier.line;
          ctx.globalAlpha = 0.32;
          ctx.lineWidth = Math.max(1, tile * 0.05);
          ctx.beginPath();
          ctx.moveTo(px + tile * 0.18, py + tile * 0.82);
          ctx.lineTo(px + tile * 0.82, py + tile * 0.82);
          ctx.stroke();
          ctx.globalAlpha = 0.55;
          ctx.fillStyle = tier.color;
          ctx.font = `${Math.round(tile * 0.3)}px system-ui, sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText("✓", px + tile / 2, py + tile / 2);
          ctx.restore();
          continue;
        }
        drawLock(px, py, tile, door);
      }

      const exitPx = map.exit.x * tile - camX + tile / 2;
      const exitPy = map.exit.y * tile - camY + tile / 2;
      const allOpen = openedRef.current.size >= ESCAPE_DOORS;
      const glow = ctx.createRadialGradient(exitPx, exitPy, tile * 0.1, exitPx, exitPy, tile * 1.15);
      glow.addColorStop(0, allOpen ? "rgba(52, 211, 153, 0.85)" : "rgba(244, 63, 94, 0.35)");
      glow.addColorStop(1, "rgba(5, 10, 22, 0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(exitPx, exitPy, tile * 1.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = allOpen ? "#34d399" : "#f43f5e";
      ctx.lineWidth = Math.max(2, tile * 0.09);
      ctx.beginPath();
      ctx.arc(exitPx, exitPy, tile * 0.32, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = allOpen ? "#d1fae5" : "#fecdd3";
      ctx.font = `bold ${Math.round(tile * 0.24)}px system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("EXIT", exitPx, exitPy);

      const ppx = player.x * tile - camX + tile / 2;
      const ppy = player.y * tile - camY + tile / 2;

      // 바깥으로 갈수록 살짝 어두워져 아바타(화면 중앙)에 시선이 모인다.
      const vig = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.36, w / 2, h / 2, Math.max(w, h) * 0.72);
      vig.addColorStop(0, "rgba(2, 6, 16, 0)");
      vig.addColorStop(1, "rgba(2, 6, 16, 0.34)");
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);

      const moving = Boolean(moveRef.current) || Boolean(inputDir());
      drawAvatar(ppx, ppy, tile, now, moving);
      // 닉네임 말풍선 — 아바타 머리 위에 붙어 같이 움직인다.
      drawNameTag(ctx, ppx, ppy - tile * 0.58, {
        text: playerNameRef.current || (ko ? "나" : "Me"),
        color: paletteColor(playerNameRef.current || "me", "#7df3ff"),
        fontPx: Math.max(10, tile * 0.3),
        maxWidth: Math.min(230, w * 0.62),
      });

      // 검증용 좌표(아바타가 화면 중앙에 있는지) — 테스트 스크립트가 읽는다.
      canvas.dataset.avatar = `${Math.round(ppx)},${Math.round(ppy)}`;
      canvas.dataset.avatarSize = `${w}x${h}`;
      canvas.dataset.tile = tile.toFixed(1);
      // 검증용 — 닉네임 배지가 그려졌는지, 지금 서 있는 칸.
      canvas.dataset.playerName = playerNameRef.current || (ko ? "나" : "Me");
      canvas.dataset.playerPos = `${posRef.current.x},${posRef.current.y}`;

      drawMinimap(camX, camY, tile, w, h);
    };

    let drawFailed = false;
    const tick = (now) => {
      if (drawFailed) {
        raf = requestAnimationFrame(tick);
        return;
      }
      frameRef.current += 1;
      try {
      const move = moveRef.current;
      if (move && now - move.t0 >= move.dur) {
        posRef.current = { x: move.toX, y: move.toY };
        moveRef.current = null;
        setPlayerPos({ x: move.toX, y: move.toY });
        const isExit = posRef.current.x === map.exit.x && posRef.current.y === map.exit.y;
        if (isExit) {
          if (openedRef.current.size >= ESCAPE_DOORS) finishRun();
          else
            setToast(
              ko
                ? `탈출구가 잠겨 있습니다 · 남은 문 ${ESCAPE_DOORS - openedRef.current.size}개`
                : `Exit locked · ${ESCAPE_DOORS - openedRef.current.size} doors left`,
            );
        }
      }
      const started = startAtRef.current <= Date.now();
      if (started && !finishedRef.current) {
        const dir = inputDir();
        if (dir) tryStep(dir[0], dir[1]);
        pushPresence(false);
        elapsedRef.current = Math.max(0, Date.now() - startAtRef.current);
        const ms = elapsedRef.current;
        if (Math.abs(ms - lastShown) > 40) {
          lastShown = ms;
          setElapsed(ms);
        }
      }
      draw(now);
      } catch (error) {
        // 그리기 오류가 나도 게임 로직(이동·채점)은 살려 둔다 — 화면만 다음 프레임에 다시 시도한다.
        drawFailed = true;
        console.warn("[escape] 미로 그리기 오류:", error?.message || error);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map?.seed, compact, ko]);

  // 검증(Playwright)용 — 주소에 ?e2e=1 이 붙었을 때만 열린다.
  // 미로를 걷지 않고도 문 하나를 바로 열어 채점·연속 미션·문 열림을 확인할 수 있게 한다.
  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    if (!new URLSearchParams(window.location.search || "").has("e2e")) return undefined;
    window.__escapeTest = {
      doors: map.doors.map((door) => {
        const mission = doorMissions.get(door.id);
        return {
          id: door.id,
          tier: door.tier,
          kind: mission?.kind || "choice",
          need: mission?.need || 1,
          steps: (mission?.steps || []).map((step) => ({ kind: step.kind, answer: step.answer, tokens: step.tokens })),
        };
      }),
      open: (doorId) => {
        const door = map.doors.find((entry) => entry.id === doorId);
        if (door) openQuizRef.current(door);
        return Boolean(door);
      },
      close: () => closeQuiz(),
      debug: () => ({
        keys: { ...keysRef.current },
        start: map.start,
        pos: { ...posRef.current },
        size: { w: map.cols, h: map.rows },
        neighbors: [
          [0, -1],
          [0, 1],
          [-1, 0],
          [1, 0],
        ].map(([dx, dy]) => {
          const nx = posRef.current.x + dx;
          const ny = posRef.current.y + dy;
          const wall = map.walls?.[ny]?.[nx];
          return `${nx},${ny}=${wall === undefined ? "out" : wall}${map.doorAt?.has(`${nx},${ny}`) ? "(door)" : ""}`;
        }),
      }),
      state: () => ({
        doors: openedRef.current.size,
        penalties: penaltiesRef.current,
        ...missionRef.current,
        pos: `${posRef.current.x},${posRef.current.y}`,
        frames: frameRef.current,
        started: startAtRef.current <= Date.now(),
        moving: Boolean(moveRef.current),
        quiz: quizDoorRef.current?.id || "",
        penaltyLeft: Math.max(0, penaltyUntilRef.current - Date.now()),
      }),
    };
    return () => {
      delete window.__escapeTest;
    };
  }, [map, doorMissions]);

  // 문 하나를 연다 — 보스 미션은 마지막 문제까지 연속으로 맞혔을 때만.
  const openDoor = useCallback(
    (door) => {
      const kind = doorMissionsRef.current.get(door.id)?.kind || "choice";
      openedRef.current.add(door.id);
      setDoorCount(openedRef.current.size);
      onDoorOpen?.({
        doors: openedRef.current.size,
        penalties: penaltiesRef.current,
        opened: [...openedRef.current],
        lastDoorId: door.id,
        lastDoorKind: kind,
        lastDoorAt: Date.now(),
      });
      presenceRef.current?.({
        pos: { x: posRef.current.x, y: posRef.current.y },
        activeDoor: "",
        activeKind: "",
        lockedUntil: 0,
        doors: openedRef.current.size,
        penalties: penaltiesRef.current,
      });
      setTimeout(() => {
        quizDoorRef.current = null;
        setQuizDoor(null);
        setLastPick(null);
        missionRef.current = { index: 0, cleared: 0 };
        setMissionTick({ index: 0, cleared: 0 });
        apiRef.current.stepIntoDoor(door);
      }, 420);
    },
    [onDoorOpen],
  );

  const submitMission = useCallback(
    (step, input) => {
      const door = quizDoorRef.current;
      if (!door) return;
      if (Date.now() < penaltyUntilRef.current) return;
      const mission = doorMissionsRef.current.get(door.id);
      if (!mission) return;
      const current = missionRef.current;
      const activeStep = mission.steps[Math.min(current.index, mission.steps.length - 1)] || step;
      if (!isStepCorrect(activeStep, input)) {
        penaltiesRef.current += 1;
        setPenalties(penaltiesRef.current);
        // 보스 미션은 한 문제라도 틀리면 연속이 끊긴다 → 1번 문제부터 다시.
        missionRef.current = { index: 0, cleared: 0 };
        setMissionTick({ index: 0, cleared: 0 });
        setLastPick({ correct: false, value: input, answer: activeStep?.answer });
        penaltyUntilRef.current = Date.now() + ESCAPE_PENALTY_MS;
        setPenaltyUntil(penaltyUntilRef.current);
        // 중계 화면이 바로 "문 잠김"으로 바뀌도록 잠금 상태를 즉시 보낸다.
        pushPresenceRef.current?.(true);
        return;
      }
      const cleared = mission.kind === "boss" ? current.cleared + 1 : 1;
      if (mission.kind === "boss" && cleared < mission.need) {
        const next = { index: Math.min(current.index + 1, mission.need - 1), cleared };
        missionRef.current = next;
        setMissionTick(next);
        setLastPick({ correct: true, value: input, answer: activeStep?.answer });
        // 중계 화면이 "지금 몇 번째 문제를 푸는지" 바로 따라오게 한다.
        pushPresenceRef.current?.(true);
        return;
      }
      setLastPick({ correct: true, value: input, answer: activeStep?.answer });
      openDoor(door);
    },
    [openDoor],
  );

  const closeQuiz = () => {
    quizDoorRef.current = null;
    setQuizDoor(null);
    setLastPick(null);
    resetMission();
  };

  // ── 키보드 ────────────────────────────────────────────────────────
  useEffect(() => {
    const keyMap = { arrowup: "up", w: "up", arrowdown: "down", s: "down", arrowleft: "left", a: "left", arrowright: "right", d: "right" };
    const setKey = (event, value) => {
      const name = keyMap[event.key.toLowerCase()];
      if (!name) return false;
      keysRef.current[name] = value;
      return true;
    };
    const down = (event) => {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
      if (quizDoorRef.current) {
        if (event.key === "Escape") {
          closeQuiz();
          return;
        }
        const mission = doorMissions.get(quizDoorRef.current.id);
        const step = mission?.steps?.[Math.min(missionRef.current.index, mission.steps.length - 1)];
        const index = Number(event.key) - 1;
        if (Number.isInteger(index) && index >= 0 && step?.kind === "choice" && step.choices?.[index] && Date.now() >= penaltyUntilRef.current) {
          submitMission(step, step.choices[index]);
        }
        if (step) event.preventDefault();
        return;
      }
      if (setKey(event, true)) event.preventDefault();
    };
    const up = (event) => {
      if (setKey(event, false)) event.preventDefault();
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, [doorMissions, submitMission]);

  const penaltyRemaining = Math.max(0, penaltyUntil - Date.now());
  void clock; // 120ms 시계로 잠금 카운트를 다시 그린다.

  const remaining = useMemo(() => {
    const out = { easy: 0, normal: 0, boss: 0 };
    for (const door of map.doors) {
      if (!openedRef.current.has(door.id)) out[door.tier] += 1;
    }
    return out;
  }, [map, doorCount]);

  // 남은 문의 미션 구성 — ⌨️ 타이핑 · 🧩 문장 나열 · 👑 보스 미션이 몇 개 남았는지.
  const missionLeft = useMemo(() => {
    const entries = map.doors
      .filter((door) => !openedRef.current.has(door.id))
      .map((door) => ({ kind: doorMissions.get(door.id)?.kind || "choice" }));
    return missionSummary(entries);
  }, [map, doorMissions, doorCount]);

  const radar = useMemo(() => {
    let best = null;
    for (const door of map.doors) {
      if (openedRef.current.has(door.id)) continue;
      const dist = Math.abs(door.x - posRef.current.x) + Math.abs(door.y - posRef.current.y);
      if (!best || dist < best.dist) best = { door, dist };
    }
    return best;
  }, [map, doorCount, playerPos]);

  const activeQuestion = quizDoor ? questionsByDoor.get(quizDoor.id) : null;

  return (
    <div className="space-y-2.5" ref={groupRef} data-escape-board>
      {/* HUD — 미로 바깥 상단 줄. 미로 칸을 1픽셀도 가리지 않는다. */}
      <div className="grid grid-cols-[1.25fr_1fr_0.75fr] items-stretch gap-1.5 sm:gap-2" data-escape-hud>
        <div className="rounded-xl border border-white/10 bg-[#050b18]/80 px-2 py-1.5">
          <p className="font-display text-[9px] uppercase tracking-[0.14em] text-slate-400">{ko ? "통과한 문" : "Doors"}</p>
          <p className="font-display text-[15px] font-bold leading-tight tabular-nums text-white">
            {doorCount}
            <span className="text-[10px] text-slate-500">/{ESCAPE_DOORS}</span>
          </p>
          <div className="mt-0.5 flex flex-wrap gap-1">
            {["easy", "normal", "boss"].map((tier) => (
              <span
                key={tier}
                className="inline-flex items-center gap-0.5 rounded px-1 py-0.5 font-display text-[8px] font-semibold leading-none"
                style={{ background: ESCAPE_TIERS[tier].soft, color: ESCAPE_TIERS[tier].color }}
              >
                {ESCAPE_TIERS[tier][ko ? "ko" : "en"]} {remaining[tier]}
              </span>
            ))}
          </div>
          <div className="mt-1 flex flex-wrap gap-1" data-escape-missions>
            {["typing", "order", "boss"].map((kind) =>
              missionLeft[kind] ? (
                <span
                  key={kind}
                  className="inline-flex items-center gap-0.5 rounded border border-white/10 bg-white/[0.04] px-1 py-0.5 font-display text-[8px] leading-none text-slate-300"
                >
                  {MISSION_BADGES[kind].icon} {missionLeft[kind]}
                </span>
              ) : null,
            )}
          </div>
        </div>

        <div className="flex flex-col justify-center rounded-xl border border-cyan-400/25 bg-[#050b18]/80 px-2 py-1.5 text-center">
          <p className="flex items-center justify-center gap-1 font-display text-[8px] uppercase tracking-[0.12em] text-cyan-300/80">
            <Timer className="h-2.5 w-2.5" /> {ko ? "탈출 기록" : "Time"}
          </p>
          <p className="font-display text-[15px] font-bold leading-tight tabular-nums text-cyan-100">{formatEscapeTime(elapsed)}</p>
        </div>

        <div className="flex flex-col justify-center rounded-xl border border-white/10 bg-[#050b18]/80 px-2 py-1.5 text-right">
          <p className="font-display text-[9px] uppercase tracking-[0.14em] text-slate-400">{ko ? "오답" : "Misses"}</p>
          <p className={`font-display text-[15px] font-bold leading-tight tabular-nums ${penalties ? "text-rose-300" : "text-white"}`}>
            {penalties}
          </p>
        </div>
      </div>

      {/* 미로 — HUD가 위에 있으므로 캔버스 위에는 일시적 안내(토스트·카운트다운)만 뜬다. */}
      <div
        ref={wrapRef}
        data-escape-arena={map.seed}
        data-escape-pos={`${playerPos.x},${playerPos.y}`}
        data-escape-doors={doorCount}
        className="relative overflow-hidden rounded-2xl border border-cyan-400/20 bg-[#040814] shadow-[0_0_50px_rgba(6,20,40,0.7)]"
        style={{ height: compact ? 300 : "clamp(300px, 54vh, 560px)" }}
      >
        <canvas ref={canvasRef} className="block h-full w-full touch-none" />

        {toast ? (
          <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-xl border border-amber-400/40 bg-amber-400/15 px-3 py-2 text-center text-[11px] font-medium text-amber-100 backdrop-blur">
            <AlertTriangle className="mx-auto mb-1 h-4 w-4" />
            {toast}
          </div>
        ) : null}

        {counting ? (
          <div className="pointer-events-none absolute inset-0 grid place-items-center bg-[#040814]/85 backdrop-blur-sm">
            <div className="text-center">
              <p className="font-display text-[10px] uppercase tracking-[0.36em] text-cyan-300/80">{ko ? "동시 출발" : "Ready"}</p>
              <p className="mt-2 animate-countdown font-display text-6xl font-bold text-white">
                {Math.max(1, Math.ceil((startAtRef.current - Date.now()) / 1000))}
              </p>
              <p className="mt-2 text-[11px] text-slate-400">{ko ? "3 · 2 · 1 후 문이 열립니다" : "Doors open after 3 · 2 · 1"}</p>
            </div>
          </div>
        ) : null}
      </div>

      {/* 미로 아래 바 — 조이스틱·미니맵·가까운 문. 미로를 가리지 않는다. */}
      <div className="flex items-end justify-between gap-2">
        {!result ? (
          <div className="md:hidden">
            <EscapeJoystick
              onChange={(vector) => {
                stickRef.current = vector;
              }}
              disabled={Boolean(quizDoor)}
            />
          </div>
        ) : (
          <span />
        )}

        <p className="mb-1 hidden self-center font-display text-[9px] uppercase tracking-[0.14em] text-slate-500 md:block">
          WASD · {ko ? "방향키" : "Arrows"}
        </p>

        <div className="ml-auto flex items-end gap-2">
          {!result && radar ? (
            <div className="mb-1 flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#050b18]/80 px-2 py-1.5 backdrop-blur" data-escape-radar={radar.dist}>
              <ArrowUp
                className="h-4 w-4 text-cyan-300"
                style={{
                  transform: `rotate(${
                    Math.abs(radar.door.x - playerPos.x) >= Math.abs(radar.door.y - playerPos.y)
                      ? radar.door.x > playerPos.x
                        ? 90
                        : -90
                      : radar.door.y > playerPos.y
                        ? 180
                        : 0
                  }deg)`,
                }}
              />
              <span className="font-display text-[10px] text-slate-300">
                {ko ? "가까운 문" : "Nearest"} {radar.dist}
              </span>
            </div>
          ) : null}

          <div className="flex flex-col items-end gap-1">
            <div className="h-[66px] w-[97px] md:h-[84px] md:w-[124px]">
              <canvas
                ref={minimapRef}
                data-escape-minimap
                className="block h-full w-full rounded-lg border border-white/10 bg-[#030712]/85"
              />
            </div>
            <p className="font-display text-[8px] uppercase tracking-[0.14em] text-slate-600 md:hidden">{ko ? "전체 지도" : "Map"}</p>
          </div>
        </div>
      </div>

      {quizDoor && activeQuestion ? (
        <EscapeQuiz
          door={quizDoor}
          question={activeQuestion}
          openedCount={doorCount}
          penaltyLeft={penaltyRemaining}
          lastPick={lastPick}
          index={missionTick.index}
          cleared={missionTick.cleared}
          onSubmit={submitMission}
          onClose={closeQuiz}
          language={language}
        />
      ) : null}

      {result ? (
        <div className="panel border-emerald-400/30 bg-gradient-to-br from-emerald-500/10 via-cyan-500/5 to-transparent p-4">
          <div className="flex items-center gap-2">
            <Trophy className="h-5 w-5 text-emerald-300" />
            <p className="font-display text-sm font-bold text-white">
              {ko ? "탈출 성공!" : "Escaped!"}{" "}
              <span className="tabular-nums text-emerald-200">{formatEscapeTime(result.escapedMs)}</span>
            </p>
          </div>
          <div className="mt-2 grid grid-cols-3 gap-1.5">
            <div className="rounded-xl border border-white/10 bg-black/20 px-2 py-1.5 text-center">
              <p className="font-display text-[9px] uppercase tracking-[0.14em] text-slate-500">{ko ? "문제 점수" : "Score"}</p>
              <p className="font-display text-base font-bold tabular-nums text-cyan-200">
                {result.score ?? 0}
                <span className="text-[10px] text-slate-500">/{result.maxScore ?? 0}</span>
              </p>
            </div>
            <div className="rounded-xl border border-white/10 bg-black/20 px-2 py-1.5 text-center">
              <p className="font-display text-[9px] uppercase tracking-[0.14em] text-slate-500">{ko ? "정답" : "Correct"}</p>
              <p className="font-display text-base font-bold tabular-nums text-white">
                {result.correct ?? result.doors}
                <span className="text-[10px] text-slate-500">/{ESCAPE_DOORS}</span>
              </p>
            </div>
            <div className="rounded-xl border border-white/10 bg-black/20 px-2 py-1.5 text-center">
              <p className="font-display text-[9px] uppercase tracking-[0.14em] text-slate-500">{ko ? "오답" : "Misses"}</p>
              <p className="font-display text-base font-bold tabular-nums text-rose-200">{result.penalties ?? 0}</p>
            </div>
          </div>
          <div className="mt-1.5 flex flex-wrap gap-2 text-[10px] text-slate-500">
            {ESCAPE_TIER_ORDER.map((tier) => (
              <span key={tier} className="inline-flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full" style={{ background: ESCAPE_TIERS[tier].color }} />
                {ESCAPE_TIERS[tier][ko ? "ko" : "en"]} {result.byTier?.[tier] ?? 0}
              </span>
            ))}
            <span>· {ko ? "1/1000초까지 기록" : "to 1/1000s"}</span>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {resultActions}
            {onExit ? (
              <button
                type="button"
                onClick={onExit}
                className="rounded-xl border border-white/15 px-3 py-2 text-[11px] text-slate-300 transition hover:border-white/35"
              >
                {ko ? "나가기" : "Exit"}
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
