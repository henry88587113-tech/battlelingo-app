import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, ArrowUp, KeyRound, Timer, Trophy, Unlock } from "lucide-react";
import EscapeQuiz from "@/components/escape/EscapeQuiz";
import EscapeDirPad from "@/components/escape/EscapeDirPad";
import EscapeMapModal from "@/components/escape/EscapeMapModal";
import { ESCAPE_DOORS, ESCAPE_PENALTY_MS, ESCAPE_TIERS, ESCAPE_TIER_ORDER, escapeResultScore, formatEscapeTime, nearestClosedDoorGuide } from "@/lib/escapeRoom";
import { MISSION_BADGES, isStepCorrect, missionSummary, normalizeDoorMission } from "@/lib/escapeMissions";
import { buildReplacementQuestion, escapePoolFor, stepSignature } from "@/lib/escapePool";
import { recordWrongAnswers } from "@/lib/escapeWrongNotebook";
import { drawNameTag, paletteColor } from "@/components/escape/nameTag";
import { useAuth } from "@/lib/AuthContext";
import { useEscapeFocusMode } from "@/lib/escapeFocus";
import { appPath } from "@/lib/basePath";
import { saveEscapeRanking } from "@/lib/escapeRoomData";

const keyAt = (x, y) => `${x},${y}`;
const MOVE_MS = 110;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
// ⏱ 기기 시계 오차 방어 — 출발 시각이 내 시계보다 아주 멀리(최대 5초 넘게) 미래여도
// 카운트다운이 몇 분씩 길어지거나 이동이 오래 막히지 않게 한다. (경과 시간은 늘 Math.max(0, now - startAt))
const MAX_START_AHEAD_MS = 5000;
const clampStartAt = (value, nowMs = Date.now()) => (value ? Math.min(Math.max(0, Number(value) || 0), nowMs + MAX_START_AHEAD_MS) : nowMs);

// ── 중계 화면 실시간 입력 동기화 ─────────────────────────────────────
// 선수가 타이핑 글자·단어 칩·4지선다를 바꿀 때마다 300ms 디바운스로 선수 문서의 draft 에 올린다.
// 문제를 열거나 닫거나 다음 문제로 넘어갈 때(빈 입력)는 기다리지 않고 바로 비운다.
const DRAFT_DEBOUNCE_MS = 300;
const EMPTY_DRAFT = { doorId: "", stepIndex: 0, kind: "", text: "", picks: [], choice: -1 };
const draftSigOf = (draft) =>
  !draft || !draft.kind
    ? ""
    : `${draft.doorId || ""}|${Number(draft.stepIndex) || 0}|${draft.kind}|${draft.kind === "typing" ? draft.text || "" : ""}|${
        draft.kind === "order" ? (draft.picks || []).join(",") : ""
      }|${draft.kind === "choice" ? Number(draft.choice) : ""}`;

/**
 * 이번 판 응답 기록 → 결과 화면 '오답지'.
 *  · 같은 문제를 여러 번 풀었으면 하나로 묶고, 한 번이라도 틀렸으면 '틀린 문제'에 둔다.
 */
function buildEscapeSheet(log) {
  const map = new Map();
  for (const row of log || []) {
    const key = `${String(row.prompt || "")}::${String(row.answer || "")}`;
    const prev = map.get(key);
    if (!prev) {
      map.set(key, {
        ...row,
        attempts: 1,
        everWrong: !row.correct,
        wrongAnswer: row.correct ? "" : row.myAnswer,
        laterCorrect: false,
      });
    } else {
      prev.attempts += 1;
      if (!row.correct) {
        prev.everWrong = true;
        if (!prev.wrongAnswer) prev.wrongAnswer = row.myAnswer;
      } else if (prev.everWrong) {
        prev.laterCorrect = true;
      }
      prev.myAnswer = row.myAnswer;
    }
  }
  const all = [...map.values()];
  return {
    wrong: all.filter((row) => row.everWrong),
    correct: all.filter((row) => !row.everWrong),
  };
}

/* -------------------- 새로고침 이어달리기(위치·오답·연 문) -------------------- */
// 방+uid(+출발 시각)별로 마지막 위치·오답 수·연 문을 브라우저에 남긴다.
// 서버(players[uid]) 기록이 늦거나 실패해도 내 캐릭터가 시작점으로 돌아가지 않게 하는 2차 안전망.
const RESUME_PREFIX = "bl.escape.resume.v1.";

function readResume(key) {
  if (!key || typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(`${RESUME_PREFIX}${key}`);
    if (!raw) return null;
    const value = JSON.parse(raw);
    if (!value || typeof value !== "object") return null;
    return value;
  } catch {
    return null;
  }
}

function writeResume(key, value) {
  if (!key || typeof window === "undefined") return;
  try {
    window.localStorage.setItem(`${RESUME_PREFIX}${key}`, JSON.stringify({ ...value, at: Date.now() }));
  } catch {
    /* 저장소를 못 써도 플레이는 계속된다 */
  }
}

// 미로 안에서 실제로 설 수 있는 칸인가(벽·범위 밖 좌표로 복원하지 않는다).
function walkableCell(map, cell) {
  if (!map || !cell) return false;
  const x = Math.round(Number(cell.x));
  const y = Math.round(Number(cell.y));
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
  if (x < 0 || y < 0 || x >= map.cols || y >= map.rows) return false;
  return map.walls?.[y]?.[x] === 0;
}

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
 * 탭/클릭 이동 — 누른 칸까지 미로를 따라 걷는 방향 목록([dx,dy] 배열).
 * 잠긴 문 칸은 중간 경로로 지나지 않고 도착지로만 쓸 수 있다(도착하면 퀴즈가 열린다).
 */
function pathDirections(map, from, to) {
  if (!map || !from || !to) return [];
  const key = (x, y) => `${x},${y}`;
  const start = { x: Math.round(Number(from.x)), y: Math.round(Number(from.y)) };
  const goal = { x: Math.round(Number(to.x)), y: Math.round(Number(to.y)) };
  const inBounds = (x, y) => x >= 0 && y >= 0 && x < map.cols && y < map.rows;
  const walkable = (x, y) => inBounds(x, y) && map.walls?.[y]?.[x] === 0;
  if (start.x === goal.x && start.y === goal.y) return [];
  if (!walkable(goal.x, goal.y)) return [];
  const prev = new Map([[key(start.x, start.y), null]]);
  const queue = [[start.x, start.y]];
  let found = false;
  while (queue.length) {
    const [x, y] = queue.shift();
    if (x === goal.x && y === goal.y) {
      found = true;
      break;
    }
    for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
      const nx = x + dx;
      const ny = y + dy;
      if (!walkable(nx, ny)) continue;
      const door = map.doorAt?.get(key(nx, ny));
      const isGoal = nx === goal.x && ny === goal.y;
      if (door && !isGoal) continue;
      const k = key(nx, ny);
      if (prev.has(k)) continue;
      prev.set(k, { from: key(x, y), dir: [dx, dy] });
      queue.push([nx, ny]);
    }
  }
  if (!found) return [];
  const dirs = [];
  let cursor = key(goal.x, goal.y);
  let step = prev.get(cursor);
  while (step && step.from !== key(start.x, start.y)) {
    dirs.push(step.dir);
    cursor = step.from;
    step = prev.get(cursor);
  }
  if (step) dirs.push(step.dir);
  return dirs.reverse().slice(0, 140);
}

/**
 * 탑다운 미로 방탈출 플레이 화면.
 * - PC: 방향키/WASD, 모바일: 터치 조이스틱
 * - 잠긴 문에 닿으면 퀴즈 → 정답 시 문 열림, 오답 시 1.5초(ESCAPE_PENALTY_MS) 잠금 → 같은 창에서 바로 재도전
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
  // 내 진행(통과 문·오답)을 화면(순위표)에 바로 알린다 — 서버 기록(3초)을 기다리지 않게.
  onProgress = null,
  // 중계 화면 실시간 입력 표시 — 선수가 입력 중인 글자·단어 칩·4지선다를 300ms 디바운스로 보낸다.
  onDraft = null,
  // 제출 결과(정답/오답) — 중계 화면의 녹색/빨간색 강조에 쓴다.
  onResult = null,
  initialPos = null,
  initialPenalties = 0,
  resumeKey = "",
  // 🔑 방탈랭킹(방탈출 전용 완주 기록) — 로그인 사용자가 완주하면 이 모드·코스로 저장한다.
  // mode: practice(연습) · solo(개인전 방) · team(팀전 방) · qualifier(예선 기록전)
  recordMode = "practice",
  teamMode = "solo",
  recordCode = "",
  // 저장 결과(저장됨/비로그인/실패)를 부모 결과 화면에도 알려 준다.
  onRankSave = null,
}) {
  const ko = language !== "en";
  const { user } = useAuth();
  const userRef = useRef(user);
  userRef.current = user;
  const recordRef = useRef({ mode: recordMode, teamMode, code: recordCode, playerName });
  recordRef.current = { mode: recordMode, teamMode, code: recordCode, playerName };
  const onRankSaveRef = useRef(onRankSave);
  onRankSaveRef.current = onRankSave;
  // 연습(혼자 공부) vs 대회(대결방·팀전·예선) — 오답 처리와 결과 화면이 달라진다.
  const practiceMode = recordMode === "practice";
  const practiceRef = useRef(practiceMode);
  practiceRef.current = practiceMode;
  // 게임 집중 모드(2026-12-28) — 방탈출 경기 중에는 사이트 헤더·사이드바·플로팅 버튼을 덮고
  // 화면을 딱 고정한다. EscapeArena 가 화면에서 내려가면(나가기·설정으로) 원래 화면이 그대로 복구된다.
  useEscapeFocusMode(true);
  const [rankSave, setRankSave] = useState({ state: "idle" });
  const groupRef = useRef(null);
  const canvasRef = useRef(null);
  const minimapRef = useRef(null);
  const wrapRef = useRef(null);
  // 새로고침·중계 화면 왕복 뒤에도 "있던 그 자리"에서 이어 달린다.
  // 우선순위: 방 참가자 기록(players[uid].pos) → 브라우저에 남긴 마지막 칸 → 시작점.
  const resumeRef = useRef(null);
  if (resumeRef.current === null) resumeRef.current = readResume(resumeKey);
  // 이번 판 응답 기록 — 결과 화면 '오답지'(연습)에 쓰고, 재접속(F5) 뒤에도 남긴다.
  const answersLogRef = useRef(Array.isArray(resumeRef.current?.log) ? resumeRef.current.log.slice(-160) : []);
  const [answersLog, setAnswersLog] = useState(() => answersLogRef.current);
  const [sheetOpen, setSheetOpen] = useState(false);
  const restoredOpened = (() => {
    const ids = new Set((initialOpened || []).filter(Boolean));
    for (const id of resumeRef.current?.opened || []) if (typeof id === "string") ids.add(id);
    const valid = new Set((map.doors || []).map((door) => door.id));
    return [...ids].filter((id) => valid.has(id));
  })();
  // 복원할 칸은 미로 안이고, 잠기지 않은 문 위가 아니어야 한다(문 안에 끼어 시작하는 일 방지).
  const restorableCell = (cell) => {
    if (!walkableCell(map, cell)) return null;
    const point = { x: Math.round(Number(cell.x)), y: Math.round(Number(cell.y)) };
    const door = map.doorAt?.get(`${point.x},${point.y}`);
    if (door && !restoredOpened.includes(door.id)) return null;
    return point;
  };
  const restoredPosRef = useRef(null);
  if (!restoredPosRef.current) {
    for (const cell of [initialPos, resumeRef.current?.pos]) {
      const point = restorableCell(cell);
      if (point) {
        restoredPosRef.current = point;
        break;
      }
    }
  }
  const restoredPenalties = Math.max(
    Math.max(0, Math.round(Number(initialPenalties) || 0)),
    Math.max(0, Math.round(Number(resumeRef.current?.penalties) || 0)),
  );
  const savedPosRef = useRef(restoredPosRef.current);
  const wroteResumeRef = useRef(0);
  const hasMovedRef = useRef(false);
  const onDoorOpenRef = useRef(onDoorOpen);
  const openDoorRef = useRef(() => {});
  const posRef = useRef(restoredPosRef.current || { x: map.start.x, y: map.start.y });
  const moveRef = useRef(null);
  const facingRef = useRef({ x: 0, y: 1 });
  const openedRef = useRef(new Set(restoredOpened));
  const penaltiesRef = useRef(restoredPenalties);
  const finishedRef = useRef(false);
  const quizDoorRef = useRef(null);
  const quizOpenedAtRef = useRef(0);
  const penaltyUntilRef = useRef(0);
  // 대회 모드 오답 — 1.5초 잠금이 끝나면 이 새 문제로 바꿔 준다 (1.5초 뒤 문을 다시 열면 다른 문제)
  const pendingSwapRef = useRef(null);
  const startAtRef = useRef(clampStartAt(startAt));
  const elapsedRef = useRef(0);
  const presenceRef = useRef(onPresence);
  const lastPresenceAt = useRef(0);

  useEffect(() => {
    presenceRef.current = onPresence;
  }, [onPresence]);

  // ── 중계 화면 실시간 입력(타이핑 글자·단어 칩·4지선다) + 제출 결과 동기화 ──
  //  EscapeQuiz 가 입력이 바뀔 때마다 onDraft 로 알려 준다 → 300ms 디바운스로 draft 에 올린다.
  //  빈 입력(문제 열기·닫기·다음 문제)은 기다리지 않고 바로 비운다.
  const onDraftRef = useRef(onDraft);
  onDraftRef.current = onDraft;
  const onResultRef = useRef(onResult);
  onResultRef.current = onResult;
  const draftTimerRef = useRef(null);
  const draftPendingRef = useRef(null);
  const draftSentSigRef = useRef("");
  const draftLatestRef = useRef(null);

  const flushDraft = useCallback((draft) => {
    const handler = onDraftRef.current;
    if (!handler) return;
    const sig = draftSigOf(draft);
    if (sig === draftSentSigRef.current) return;
    draftSentSigRef.current = sig;
    handler(
      sig
        ? {
            doorId: draft.doorId || "",
            stepIndex: Math.max(0, Number(draft.stepIndex) || 0),
            kind: draft.kind,
            text: String(draft.text || "").slice(0, 120),
            picks: Array.isArray(draft.picks) ? draft.picks.slice(0, 24) : [],
            choice: Number.isFinite(Number(draft.choice)) ? Number(draft.choice) : -1,
          }
        : EMPTY_DRAFT,
    );
  }, []);

  const cancelDraftTimer = useCallback(() => {
    if (draftTimerRef.current) {
      clearTimeout(draftTimerRef.current);
      draftTimerRef.current = null;
    }
  }, []);

  const queueDraft = useCallback(
    (draft) => {
      if (!onDraftRef.current) return;
      draftLatestRef.current = draft && draft.kind ? draft : null;
      cancelDraftTimer();
      if (!draftSigOf(draft)) {
        draftPendingRef.current = null;
        flushDraft(null); // 빈 입력 — 기다리지 않고 바로 비운다
        return;
      }
      draftPendingRef.current = draft;
      draftTimerRef.current = setTimeout(() => {
        draftTimerRef.current = null;
        flushDraft(draftPendingRef.current);
      }, DRAFT_DEBOUNCE_MS);
    },
    [cancelDraftTimer, flushDraft],
  );

  const handleQuizDraft = useCallback(
    (draft) => {
      if (!onDraftRef.current) return;
      const door = quizDoorRef.current;
      // 문제 창이 닫힌 뒤 늦게 도착한 입력은 버린다 — 지금 열린 문의 입력만 올린다.
      if (!draft || !door || draft.doorId !== door.id) return;
      queueDraft(draft);
    },
    [queueDraft],
  );

  const publishResultNow = useCallback((result) => {
    const handler = onResultRef.current;
    if (!handler || !result) return;
    handler({
      doorId: result.doorId || "",
      stepIndex: Math.max(0, Number(result.stepIndex) || 0),
      kind: result.kind || "choice",
      correct: Boolean(result.correct),
      text: String(result.text || "").slice(0, 120),
      picks: Array.isArray(result.picks) ? result.picks.slice(0, 24) : [],
      choice: Number.isFinite(Number(result.choice)) ? Number(result.choice) : -1,
      at: Number(result.at) || Date.now(),
    });
  }, []);

  // 화면을 떠날 때 남은 디바운스 타이머를 정리한다.
  useEffect(
    () => () => {
      if (draftTimerRef.current) clearTimeout(draftTimerRef.current);
      draftTimerRef.current = null;
    },
    [],
  );

  const progressRef = useRef(onProgress);
  progressRef.current = onProgress;
  const progressSigRef = useRef("");
  const keysRef = useRef({ up: false, down: false, left: false, right: false });
  const stickRef = useRef({ x: 0, y: 0 });
  // 문제 창을 X·ESC로 닫아도, 손을 떼지 않은 이동키(자동 반복 keydown 포함) 때문에
  // 같은 문에 곧바로 다시 부딪혀 창이 즉시 다시 열리던 문제를 막는다.
  //  - 닫을 때 눌려 있던 키는 곧바로 false로 비우고,
  //  - 그 키는 실제로 손을 뗄 때(keyup)까지 눌리지 않은 것으로 본다.
  const suppressMoveKeysRef = useRef(new Set());
  // 방금 닫은 문은 400ms 동안 다시 열지 않는다(이동 애니메이션·남은 조이스틱 입력 대비).
  const reopenGuardRef = useRef({ doorId: "", until: 0 });
  const [joystickReset, setJoystickReset] = useState(0);
  // 탭/클릭 이동 — 화면의 타일을 누르면 그 칸까지 길을 따라 걷는다.
  //  · viewRef: 그리는 순간의 카메라·타일 크기(화면 좌표 → 미로 칸 변환)
  //  · clickQueueRef: 남은 이동 방향 목록(한 칸씩 이동이 끝날 때마다 하나씩 소비)
  const viewRef = useRef({ camX: 0, camY: 0, tile: 0, w: 0, h: 0 });
  const clickQueueRef = useRef([]);
  // 이동 입력(키보드·조이스틱)을 한 번에 비운다. suppress면 손을 뗄 때까지 무시 목록에 넣는다.
  const clearMoveInput = (suppress = false) => {
    const keys = keysRef.current;
    Object.keys(keys).forEach((name) => {
      if (keys[name] && suppress) suppressMoveKeysRef.current.add(name);
      keys[name] = false;
    });
    stickRef.current = { x: 0, y: 0 };
    clickQueueRef.current = [];
    // 조이스틱 썸도 가운데로 돌린다(모달이 포인터를 가로채 pointerup을 놓쳐도 굳지 않게).
    setJoystickReset((count) => count + 1);
  };
  const setStick = useCallback((vector) => {
    stickRef.current = { x: vector?.x || 0, y: vector?.y || 0 };
  }, []);
  const apiRef = useRef({ stepIntoDoor: () => {}, tryStep: () => {} });
  const openQuizRef = useRef(() => {});
  const pushPresenceRef = useRef(() => {});
  const nearDoorRef = useRef("");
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

  /** 이번 판 응답 한 건을 오답지 기록에 남긴다(맞힘·틀림 모두) */
  const logAttempt = useCallback((door, step, input, correct) => {
    if (!step) return;
    const mine = Array.isArray(input) ? input.join(" ") : String(input ?? "");
    const entry = {
      doorId: door?.id || "",
      tier: door?.tier || "",
      kind: step.kind || "choice",
      prompt: step.prompt || "",
      myAnswer: mine,
      answer: String(step.answer ?? ""),
      explanation: step.explanation || "",
      choices: step.kind === "choice" ? (step.choices || []) : [],
      correct: !!correct,
      at: Date.now(),
    };
    const next = [...answersLogRef.current, entry].slice(-160);
    answersLogRef.current = next;
    setAnswersLog(next);
  }, []);

  // 대회 모드에서 오답이 난 문은 "다른 새 문제"로 바꿔 둔다 (doorId → 질문).
  // 연습 모드에서도 [확인]을 누르면 그 문을 새 문제로 바꿔 다음에 다시 열 때 같은 문제가 나오지 않게 한다.
  const [missionSwaps, setMissionSwaps] = useState({});
  const missionSwapsRef = useRef(missionSwaps);
  missionSwapsRef.current = missionSwaps;

  const questionsByDoor = useMemo(() => {
    const out = new Map();
    (questions || []).forEach((question, index) => {
      const door = map.doors[index];
      if (door && question) out.set(door.id, question);
    });
    for (const [doorId, question] of Object.entries(missionSwaps)) {
      if (question && out.has(doorId)) out.set(doorId, question);
    }
    return out;
  }, [map, questions, missionSwaps]);
  const questionsByDoorRef = useRef(questionsByDoor);
  questionsByDoorRef.current = questionsByDoor;

  /** 이번 판에서 이미 낸 문제 서명(문제문::정답) — 대체 문제를 고를 때 건너뛴다 */
  const usedSignatures = useCallback(() => {
    const used = new Set();
    for (const q of questionsByDoorRef.current.values()) {
      const mission = normalizeDoorMission(q, q?.tier);
      if (mission) for (const step of mission.steps) used.add(stepSignature(step));
      else if (q) used.add(stepSignature(q));
    }
    return used;
  }, []);

  /** 오답이 난 문에 대체 문제를 골라 둔다 — 없으면 null (그 문의 원래 문제가 그대로 남는다) */
  const replacementFor = useCallback((door, currentMission) => {
    if (!door) return null;
    try {
      const pool = escapePoolFor(language);
      return buildReplacementQuestion(pool, {
        tier: door.tier,
        currentQuestion: currentMission,
        usedSignatures: usedSignatures(),
      });
    } catch {
      return null;
    }
  }, [language, usedSignatures]);

  // 문별 미션(4지선다·타이핑·문장 나열·보스 미션). 예전 방(문항 1개)도 그대로 읽힌다.
  // 정답이 비었거나 보기가 1개뿐인 문은 "풀 수 없는 문"이므로 미션을 붙이지 않는다
  // → 그 문은 잠그지 않고 그냥 열려 진행이 막히지 않는다.
  const doorMissions = useMemo(() => {
    const out = new Map();
    for (const door of map.doors) {
      const question = questionsByDoor.get(door.id);
      if (!question) continue;
      const mission = normalizeDoorMission(question, door.tier);
      if (!mission || !mission.steps?.length) continue;
      const playable = mission.steps.every((step) => {
        if (!step) return false;
        if (step.kind === "choice") return (step.choices || []).length >= 2 && (step.choices || []).includes(step.answer);
        if (step.kind === "order") return String(step.answer || (step.tokens || []).join(" ")).trim().length > 0;
        return String(step.answer || "").trim().length > 0;
      });
      if (playable) out.set(door.id, mission);
    }
    return out;
  }, [map, questionsByDoor]);
  const doorMissionsRef = useRef(doorMissions);
  useEffect(() => {
    doorMissionsRef.current = doorMissions;
  }, [doorMissions]);

  const [doorCount, setDoorCount] = useState(() => restoredOpened.length);
  const [playerPos, setPlayerPos] = useState(() => (restoredPosRef.current ? { ...restoredPosRef.current } : { x: map.start.x, y: map.start.y }));
  const [penalties, setPenalties] = useState(restoredPenalties);
  // 상단 HUD가 바뀌는 즉시(오답·문 통과) 순위표에도 같은 값을 쓴다.
  //  (뮤즈 재검수 FAIL: 상단 WRONG 1 인데 순위 패널은 3초 스냅샷이라 잠시 0으로 보임)
  useEffect(() => {
    const sig = `${doorCount}|${penalties}`;
    if (sig === progressSigRef.current) return;
    progressSigRef.current = sig;
    progressRef.current?.({
      doors: doorCount,
      penalties,
      score: escapeResultScore(map, [...openedRef.current]).score,
    });
  }, [doorCount, penalties, map]);
  // 바로 옆에 잠긴 문이 있으면 "문 열기" 버튼·E 키로도 들어갈 수 있게 한다.
  const [nearDoorId, setNearDoorId] = useState("");

  // 지금 진행(위치·오답·연 문)을 브라우저에 남긴다 — 새로고침·중계 화면 왕복 대비.
  const persistProgressRef = useRef(() => {});
  persistProgressRef.current = () => {
    if (!resumeKey) return;
    writeResume(resumeKey, {
      pos: { x: posRef.current.x, y: posRef.current.y },
      penalties: penaltiesRef.current,
      opened: [...openedRef.current],
      log: answersLogRef.current,
    });
  };

  // 방 참가자 기록(players[uid].pos)이 화면보다 늦게 도착해도 그 자리로 데려다준다.
  useEffect(() => {
    if (!initialPos || !walkableCell(map, initialPos)) return;
    if (hasMovedRef.current || moveRef.current || quizDoorRef.current || finishedRef.current) return;
    const target = { x: Math.round(Number(initialPos.x)), y: Math.round(Number(initialPos.y)) };
    if (posRef.current.x === target.x && posRef.current.y === target.y) return;
    posRef.current = target;
    savedPosRef.current = target;
    setPlayerPos({ ...target });
    persistProgressRef.current();
  }, [initialPos, map]);

  useEffect(() => {
    onDoorOpenRef.current = onDoorOpen;
  }, [onDoorOpen]);

  // 새로고침·탭 전환으로 화면이 사라질 때도 마지막 칸을 남긴다.
  useEffect(
    () => () => {
      persistProgressRef.current();
    },
    [],
  );

  // 복원한 위치·오답·연 문을 방 기록에도 바로 올려 중계 화면과 순위표가 어긋나지 않게 한다.
  useEffect(() => {
    const timer = setTimeout(() => pushPresenceRef.current?.(true), 900);
    return () => clearTimeout(timer);
  }, []);
  const [elapsed, setElapsed] = useState(() => Math.max(0, Date.now() - (startAt || Date.now())));
  const [quizDoor, setQuizDoor] = useState(null);
  const [lastPick, setLastPick] = useState(null);
  // 검수 로봇(window.battlelingoEscape)이 "정답/오답"을 읽을 수 있게 ref 로도 남긴다.
  const lastPickRef = useRef(null);
  useEffect(() => {
    lastPickRef.current = lastPick;
  }, [lastPick]);
  // 미션 진행 — 일반 문은 index 0 하나, 보스 문은 연속으로 맞힌 수(cleared)와 지금 문제(index).
  const [missionTick, setMissionTick] = useState({ index: 0, cleared: 0 });
  const missionRef = useRef({ index: 0, cleared: 0 });
  const [penaltyUntil, setPenaltyUntil] = useState(0);
  const [result, setResult] = useState(null);
  const [toast, setToast] = useState("");
  // 전체 지도(미니맵을 누르면 크게 보기) — 경기 중에도 열 수 있다.
  const [mapOpen, setMapOpen] = useState(false);
  const mapOpenRef = useRef(false);
  mapOpenRef.current = mapOpen;
  const [clock, setClock] = useState(0);
  const [counting, setCounting] = useState(() => Boolean(startAt && clampStartAt(startAt) > Date.now()));

  useEffect(() => {
    const safeStartAt = clampStartAt(startAt);
    startAtRef.current = safeStartAt;
    setCounting(Boolean(startAt && safeStartAt > Date.now()));
  }, [startAt]);

  // 3·2·1 카운트다운과 오답 잠금 카운트는 120ms 시계로 갱신한다.
  // 잠금이 풀리면(penaltyUntil 경과) 시계를 멈춘다 — 끝난 뒤에도 120ms 타이머가 계속 돌지 않게.
  useEffect(() => {
    if (!counting && !penaltyUntil) return undefined;
    const id = setInterval(() => {
      setClock((value) => value + 1);
      if (startAtRef.current <= Date.now()) setCounting(false);
      if (penaltyUntil && Date.now() >= penaltyUntil) {
        setPenaltyUntil(0);
        const pending = pendingSwapRef.current;
        pendingSwapRef.current = null;
        if (pending && quizDoorRef.current?.id === pending.doorId) {
          // "틀렸어요!" 1.5초가 끝나면 같은 문제가 아니라 다른 새 문제로 바꿔 준다.
          if (pending.question) {
            setMissionSwaps((prev) => ({ ...prev, [pending.doorId]: pending.question }));
          }
          setLastPick(null);
          resetMission();
          pushPresenceRef.current?.(true);
        }
      }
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

  // 미로에 들어오면 키보드 포커스를 놀이판으로 가져온다.
  // (방 화면의 닉네임 입력·버튼에 포커스가 남아 있으면 방향키·WASD가 그쪽으로 새어 나가
  //  "조이스틱만 움직인다"가 된다. 문제 모달을 열어 둔 경우에는 건드리지 않는다.)
  useEffect(() => {
    const active = document.activeElement;
    if (active && active !== document.body && !active.closest?.("[data-escape-quiz]")) {
      active.blur?.();
    }
    groupRef.current?.focus?.({ preventScroll: true });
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
      // 🔑 방탈랭킹 — 로그인 사용자의 완주만 별도 컬렉션(EscapeRecord)에 저장한다.
      // 비로그인은 저장하지 않고 안내만 띄운다(기존 "기록은 저장되지 않습니다" 유지).
      const currentUser = userRef.current;
      const meta = recordRef.current;
      if (currentUser?.email) {
        setRankSave({ state: "saving" });
        const runKey = `${meta.mode}:${resumeKey || meta.code || map.seed}:${startAtRef.current}`;
        saveEscapeRanking({
          user: currentUser,
          runKey,
          mode: meta.mode,
          teamMode: meta.teamMode,
          code: meta.code,
          language,
          map,
          payload,
          name: meta.playerName || currentUser.nickname || currentUser.full_name || "",
        }).then((outcome) => {
          const next = outcome?.state === "saved" ? { state: "saved", duplicate: Boolean(outcome.duplicate) } : outcome || { state: "error" };
          setRankSave(next);
          try {
            onRankSaveRef.current?.(next);
          } catch {
            /* 부모 콜백 오류는 저장 결과에 영향 없다 */
          }
        });
      } else {
        const next = { state: "guest" };
        setRankSave(next);
        try {
          onRankSaveRef.current?.(next);
        } catch {
          /* noop */
        }
      }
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

    // 바로 옆에 잠긴 문 id — 이동 판정이 어떤 이유로든 놓쳐도 버튼/E 키로 들어갈 수 있게.
    const adjacentLockedDoor = () => {
      const { x, y } = posRef.current;
      for (const [dx, dy] of [
        [0, -1],
        [1, 0],
        [0, 1],
        [-1, 0],
      ]) {
        const door = map.doorAt.get(keyAt(x + dx, y + dy));
        if (door && !openedRef.current.has(door.id)) return door;
      }
      return null;
    };
    const syncNearDoor = () => {
      const door = adjacentLockedDoor();
      const id = door?.id || "";
      if (id !== nearDoorRef.current) {
        nearDoorRef.current = id;
        setNearDoorId(id);
      }
    };

    const openQuiz = (door) => {
      if (!door || quizDoorRef.current || finishedRef.current) return;
      // 방금 닫은 문 — 남은 이동 입력으로 같은 프레임에 다시 열리지 않게 한다.
      if (reopenGuardRef.current.doorId === door.id && Date.now() < reopenGuardRef.current.until) return;
      // 문제가 붙지 않은 문은 잠기지 않는다 — 잠기면 그 문을 영영 지나갈 수 없다.
      if (!doorMissionsRef.current.get(door.id)) {
        setToast(ko ? `${door.id} 문은 문제 없이 열렸습니다` : `${door.id} opened`);
        openDoorRef.current?.(door);
        return;
      }
      quizDoorRef.current = door;
      quizOpenedAtRef.current = Date.now();
      pendingSwapRef.current = null;
      // 문에 닿은 순간 이동 입력을 비운다 — 창을 닫았을 때 눌린 채로 남지 않게.
      clearMoveInput(true);
      setQuizDoor(door);
      setLastPick(null);
      missionRef.current = { index: 0, cleared: 0 };
      setMissionTick({ index: 0, cleared: 0 });
      // 중계 화면에 앞 문제에서 치던 입력이 남아 있지 않게 바로 비운다.
      queueDraft(null);
      syncNearDoor();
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
        // 방금 닫은 문은 쿨다운 동안 다시 열지 않는다(키를 누른 채 닫아도 바로 재진입하지 않게).
        if (reopenGuardRef.current.doorId === door.id && Date.now() < reopenGuardRef.current.until) return;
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
      // 바로 옆에 서 있는 문 — 테두리를 밝혀 "이 문을 열 수 있다"를 분명히 보여 준다(버튼·E 키).
      if (nearDoorRef.current === door.id) {
        const pulse = 0.55 + 0.45 * Math.sin(performance.now() / 220);
        ctx.globalAlpha = pulse;
        ctx.strokeStyle = "#e0faff";
        ctx.lineWidth = Math.max(2, tile * 0.1);
        ctx.beginPath();
        ctx.roundRect(px + tile * 0.08, py + tile * 0.08, tile * 0.84, tile * 0.84, tile * 0.18);
        ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.fillStyle = "rgba(4, 16, 26, 0.85)";
        ctx.beginPath();
        ctx.roundRect(px + tile * 0.03, py + tile * 0.03, tile * 0.3, tile * 0.26, tile * 0.08);
        ctx.fill();
        ctx.fillStyle = "#a5f3fc";
        ctx.font = `bold ${Math.round(tile * 0.2)}px system-ui, sans-serif`;
        ctx.fillText("E", px + tile * 0.18, py + tile * 0.17);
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
      // 탭/클릭 이동이 화면 좌표를 미로 칸으로 바꿀 수 있게 이번 프레임의 카메라·타일 크기를 남긴다.
      viewRef.current = { camX, camY, tile, w, h };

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
            rock.addColorStop(0, "#0b1428");
            rock.addColorStop(1, "#050a16");
            ctx.fillStyle = rock;
            ctx.beginPath();
            ctx.roundRect(px + 1, py + 1, tile - 2, tile - 2, Math.max(2, tile * 0.14));
            ctx.fill();
            ctx.strokeStyle = "rgba(94, 234, 255, 0.05)";
            ctx.lineWidth = 1;
            ctx.stroke();
            continue;
          }
          if (map.walls[y][x] === 0) {
            // 바닥 — 벽과 한눈에 갈리도록 어둡고 평평하게, 칸 경계만 은은히 보이게 칠한다.
            ctx.fillStyle = (x + y) % 2 === 0 ? "#04080f" : "#060d1b";
            ctx.fillRect(px, py, tile + 0.5, tile + 0.5);
            ctx.fillStyle = "rgba(148, 163, 184, 0.14)";
            ctx.fillRect(px + tile * 0.46, py + tile * 0.46, Math.max(1, tile * 0.08), Math.max(1, tile * 0.08));
            continue;
          }
          // 벽 — 밝은 돌덩이로 띄워 바닥과 대비를 크게 둔다(뮤즈 검수 FAIL: 벽과 바닥 구분 불가).
          const grad = ctx.createLinearGradient(px, py, px, py + tile);
          grad.addColorStop(0, "#3b5a9c");
          grad.addColorStop(0.55, "#243d73");
          grad.addColorStop(1, "#15264a");
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.roundRect(px + 1, py + 1, tile - 2, tile - 2, Math.max(2, tile * 0.16));
          ctx.fill();
          // 돌 윗면 하이라이트 + 또렷한 테두리
          ctx.strokeStyle = "rgba(125, 243, 255, 0.55)";
          ctx.lineWidth = Math.max(1.5, tile * 0.05);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(px + tile * 0.16, py + tile * 0.16);
          ctx.lineTo(px + tile * 0.84, py + tile * 0.16);
          ctx.strokeStyle = "rgba(226, 248, 255, 0.32)";
          ctx.lineWidth = Math.max(1, tile * 0.03);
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

    // 그리기 오류는 화면만 잠시 쉬게 하고, 게임 로직(이동·채점·진입)은 계속 돌린다.
    // (예전에는 그리기 예외 한 번으로 루프 전체가 멈춰 "문에 들어가지지 않는" 상태가 생겼다.)
    let drawFailed = false;
    let drawFailCount = 0;
    let drawRetryAt = 0;
    const tick = (now) => {
      frameRef.current += 1;
      try {
        const move = moveRef.current;
        if (move && now - move.t0 >= move.dur) {
          posRef.current = { x: move.toX, y: move.toY };
          moveRef.current = null;
          hasMovedRef.current = true;
          savedPosRef.current = { x: move.toX, y: move.toY };
          setPlayerPos({ x: move.toX, y: move.toY });
          syncNearDoor();
          // 한 칸 움직일 때마다 브라우저에 남긴다(새로고침해도 그 자리에서 이어 달리도록).
          if (now - wroteResumeRef.current > 500) {
            wroteResumeRef.current = now;
            persistProgressRef.current();
          }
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
        if (started && !finishedRef.current && !mapOpenRef.current) {
          const dir = inputDir();
          if (dir) {
            // 키·조이스틱을 잡으면 탭으로 잡아 둔 경로는 버린다(손이 가는 대로).
            clickQueueRef.current = [];
            tryStep(dir[0], dir[1]);
          } else if (!moveRef.current && clickQueueRef.current.length) {
            // 탭/클릭으로 고른 칸까지 한 칸씩 이어 걷는다.
            const next = clickQueueRef.current.shift();
            if (next) tryStep(next[0], next[1]);
          }
          pushPresence(false);
          syncNearDoor();
          elapsedRef.current = Math.max(0, Date.now() - startAtRef.current);
          const ms = elapsedRef.current;
          if (Math.abs(ms - lastShown) > 40) {
            lastShown = ms;
            setElapsed(ms);
          }
        }
      } catch (error) {
        console.warn("[escape] 게임 로직 오류:", error?.message || error);
      }
      if (!drawFailed || now >= drawRetryAt) {
        try {
          draw(now);
          drawFailed = false;
          drawFailCount = 0;
        } catch (error) {
          drawFailed = true;
          drawFailCount += 1;
          // 2초 뒤에 한 번씩 다시 시도한다(일시적 오류면 스스로 회복).
          drawRetryAt = now + 2000;
          if (drawFailCount < 4) console.warn("[escape] 미로 그리기 오류:", error?.message || error);
        }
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
      // 미로 원본(벽·시작·출구·문 좌표) — 검증 스크립트가 실제로 걸어서 문에 들어가 본다.
      map: {
        seed: map.seed,
        cols: map.cols,
        rows: map.rows,
        start: { ...map.start },
        exit: { ...map.exit },
        walls: map.walls.map((row) => [...row]),
        doors: map.doors.map((door) => ({ id: door.id, x: door.x, y: door.y, tier: door.tier })),
      },
      doors: map.doors.map((door) => {
        const mission = doorMissions.get(door.id);
        return {
          id: door.id,
          x: door.x,
          y: door.y,
          tier: door.tier,
          kind: mission?.kind || "choice",
          need: mission?.need || 1,
          steps: (mission?.steps || []).map((step) => ({ kind: step.kind, prompt: step.prompt, answer: step.answer, accepts: step.accepts || [], tokens: step.tokens })),
        };
      }),
      open: (doorId) => {
        const door = map.doors.find((entry) => entry.id === doorId);
        if (door) openQuizRef.current(door);
        return Boolean(door);
      },
      opened: () => [...openedRef.current],
      // 검증용 — 방향키 대신 게임의 이동 판정(tryStep)을 그대로 호출한다(포커스·키 이벤트 영향 제거).
      step: (dx, dy) => {
        apiRef.current.tryStep(dx, dy);
        return Boolean(moveRef.current) || Boolean(quizDoorRef.current);
      },
      close: () => closeQuiz(),
      debug: () => ({
        keys: { ...keysRef.current },
        stick: { ...stickRef.current },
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
        nearDoor: nearDoorRef.current,
        penaltyLeft: Math.max(0, penaltyUntilRef.current - Date.now()),
      }),
    };
    return () => {
      delete window.__escapeTest;
    };
  }, [map, doorMissions]);

  // 실전 플레이 로봇(bmn-monitor)·검수용 — 주소에 ?e2e=1 이 붙었을 때만 열린다.
  // 영고·말문클릭·플레이온과 같은 이름(state·level·nextStep·move)을 내놓아
  // 관제탑 로봇이 배틀링고 방탈출도 똑같은 14개 항목으로 점검할 수 있게 한다.
  // 연습 모드 화면에서만 쓰이고 DB 쓰기는 없다(미로·문항 모두 브라우저 안에서 돈다).
  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    if (!new URLSearchParams(window.location.search || "").has("e2e")) return undefined;
    // 로봇은 "아직 안 연 첫 문"으로 걸어간다. 보스 문(연속 3~5문제)이 맨 앞에 오면
    // 한 문제씩 풀다 끝나므로, 쉬움 → 보통 → 보스 · 출발점에서 가까운 순으로 내놓는다.
    const tierRank = { easy: 0, normal: 1, boss: 2 };
    const orderedDoors = [...map.doors]
      .map((door) => ({
        door,
        dist: Math.abs(door.x - map.start.x) + Math.abs(door.y - map.start.y),
      }))
      .sort((a, b) => (tierRank[a.door.tier] ?? 1) - (tierRank[b.door.tier] ?? 1) || a.dist - b.dist)
      .map((entry) => entry.door);
    const walls = map.walls || [];
    const cells = [];
    for (let y = 0; y < map.rows; y += 1) {
      for (let x = 0; x < map.cols; x += 1) {
        cells.push({
          x,
          y,
          n: (walls[y - 1]?.[x] ?? 1) !== 0,
          e: (walls[y]?.[x + 1] ?? 1) !== 0,
          s: (walls[y + 1]?.[x] ?? 1) !== 0,
          w: (walls[y]?.[x - 1] ?? 1) !== 0,
        });
      }
    }
    // 목표 칸까지 BFS 로 첫 한 칸 방향 — 문은 "도착하면 멈추는 칸"이라 길이 항상 있다.
    const nextStep = (target) => {
      if (!target) return null;
      const from = posRef.current;
      const key = (x, y) => `${x},${y}`;
      const prev = new Map([[key(from.x, from.y), null]]);
      const queue = [[from.x, from.y]];
      let found = false;
      while (queue.length) {
        const [x, y] = queue.shift();
        if (x === target.x && y === target.y) {
          found = true;
          break;
        }
        for (const [dx, dy, d] of [[0, -1, "n"], [1, 0, "e"], [0, 1, "s"], [-1, 0, "w"]]) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= map.cols || ny >= map.rows) continue;
          if (walls[ny]?.[nx] !== 0) continue;
          const k = key(nx, ny);
          if (prev.has(k)) continue;
          prev.set(k, { from: key(x, y), dir: d });
          queue.push([nx, ny]);
        }
      }
      if (!found) return null;
      let cursor = key(target.x, target.y);
      let step = prev.get(cursor);
      while (step && step.from !== key(from.x, from.y)) {
        cursor = step.from;
        step = prev.get(cursor);
      }
      return step?.dir || null;
    };
    window.battlelingoEscape = {
      state: () => {
        const door = quizDoorRef.current;
        const mission = door ? doorMissionsRef.current.get(door.id) : null;
        const step = mission?.steps?.[Math.min(missionRef.current.index, (mission.steps?.length || 1) - 1)] || null;
        const pick = lastPickRef.current;
        return {
          screen: "play",
          pos: { x: posRef.current.x, y: posRef.current.y },
          total: ESCAPE_DOORS,
          opened: [...openedRef.current],
          correct: openedRef.current.size,
          wrong: penaltiesRef.current,
          streak: missionRef.current.cleared,
          started: startAtRef.current <= Date.now(),
          nearDoor: nearDoorRef.current,
          quiz: door
            ? {
              id: door.id,
              type: step?.kind || "choice",
              boss: mission?.kind === "boss",
              need: mission?.need || 1,
              step: missionRef.current.index,
              streak: missionRef.current.cleared,
              prompt: step?.prompt || "",
              answer: step?.answer || "",
              explanation: step?.explanation || "",
              options: step?.choices || [],
              tokens: step?.tokens || [],
              result: pick ? (pick.correct ? "정답" : "오답") : "",
              awaitingAck: !!pick?.awaitingAck,
              practice: practiceRef.current,
              penaltyLeft: Math.max(0, penaltyUntilRef.current - Date.now()),
            }
            : null,
        };
      },
      level: () => ({
        cols: map.cols,
        rows: map.rows,
        cells,
        exit: { x: map.exit.x, y: map.exit.y },
        doors: orderedDoors.map((door) => ({ id: door.id, x: door.x, y: door.y, tier: door.tier })),
      }),
      move: (dir) => {
        const delta = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] }[dir];
        if (!delta) return false;
        apiRef.current.tryStep(delta[0], delta[1]);
        return true;
      },
      nextStep,
      open: (doorId) => {
        const door = map.doors.find((entry) => entry.id === doorId);
        if (door) openQuizRef.current(door);
        return Boolean(door);
      },
      opened: () => [...openedRef.current],
      close: () => closeQuiz(),
    };
    return () => {
      delete window.battlelingoEscape;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
        // 문을 연 뒤에는 입력 중인 답안을 비운다 — 결과(정답 초록 강조)는 lastResult 로 따로 보여 준다.
        queueDraft(null);
        // 문으로 걸어 들어가기 전에 남은 이동 입력을 비운다(입력이 남아 문을 건너뛰지 않게).
        clearMoveInput(false);
        apiRef.current.stepIntoDoor(door);
        groupRef.current?.focus?.({ preventScroll: true });
      }, 420);
      persistProgressRef.current();
    },
    [onDoorOpen, queueDraft],
  );
  openDoorRef.current = openDoor;

  // 문에 붙은 미션이 사라졌다면(데이터 이상) 문을 열고 플레이를 이어간다 — 화면이 잠긴 채로 남지 않게.
  useEffect(() => {
    if (!quizDoor) return;
    if (doorMissions.get(quizDoor.id)) return;
    openDoor(quizDoor);
  }, [quizDoor, doorMissions, openDoor]);

  const submitMission = useCallback(
    (step, input) => {
      const door = quizDoorRef.current;
      if (!door) return;
      // 문을 여는 데 쓰인 탭·십자 패드 손가락이 그대로 보기 버튼을 눌러 "오답"이 되던 문제를 막는다
      // (2026-12-17 재검수 #37726). 미션이 뜬 직후 260ms 안에 들어오는 제출은 무시한다.
      if (Date.now() - quizOpenedAtRef.current < 260) return;
      if (Date.now() < penaltyUntilRef.current) return;
      const mission = doorMissionsRef.current.get(door.id);
      if (!mission) return;
      const current = missionRef.current;
      const activeStep = mission.steps[Math.min(current.index, mission.steps.length - 1)] || step;
      // 중계 화면의 초록/빨강 강조에 쓸 "선수가 낸 입력" — 정답 텍스트는 넣지 않는다.
      const stepKind = activeStep?.kind || "choice";
      const latestDraft = draftLatestRef.current;
      const draftForStep =
        latestDraft && latestDraft.doorId === door.id && Number(latestDraft.stepIndex) === current.index ? latestDraft : null;
      const submittedInput = (() => {
        if (stepKind === "typing") return { text: String(typeof input === "string" ? input : draftForStep?.text || "") };
        if (stepKind === "order") {
          return { picks: draftForStep?.kind === "order" && Array.isArray(draftForStep.picks) ? draftForStep.picks : [] };
        }
        const choices = activeStep?.choices || [];
        const picked = choices.indexOf(typeof input === "string" ? input : String(input ?? ""));
        const choiceIndex = picked >= 0 ? picked : draftForStep?.kind === "choice" ? Number(draftForStep.choice) : -1;
        return { choice: choiceIndex };
      })();
      const resultBase = {
        doorId: door.id,
        stepIndex: Math.min(current.index, Math.max(0, mission.steps.length - 1)),
        kind: stepKind,
        ...submittedInput,
      };
      // 제출하면 대기 중인 디바운스 입력은 버린다(결과에 입력이 함께 들어간다).
      cancelDraftTimer();
      if (!isStepCorrect(activeStep, input)) {
        penaltiesRef.current += 1;
        setPenalties(penaltiesRef.current);
        publishResultNow({ ...resultBase, correct: false });
        logAttempt(door, activeStep, input, false);
        // 틀린 문제는 모든 모드에서 마이페이지 오답노트(ts-fsrs 복습)에 저장한다.
        recordWrongAnswers([{
          prompt: activeStep?.prompt || "",
          userAnswer: Array.isArray(input) ? input.join(" ") : String(input ?? ""),
          correct: activeStep?.answer || "",
          explanation: activeStep?.explanation || "",
          choices: activeStep?.kind === "choice" ? (activeStep.choices || []) : [],
          tier: door.tier,
          kind: activeStep?.kind || "choice",
          doorId: door.id,
        }]);
        // 보스 미션은 한 문제라도 틀리면 연속이 끊긴다 → 1번 문제부터 다시.
        missionRef.current = { index: 0, cleared: 0 };
        setMissionTick({ index: 0, cleared: 0 });
        if (practiceRef.current) {
          // 📖 혼자 공부(연습) — 정답·해설을 읽을 때까지 창을 닫지 않는다(자동 닫힘 없음). [확인]을 눌러야 닫힌다.
          setLastPick({
            correct: false,
            value: input,
            answer: activeStep?.answer,
            explanation: activeStep?.explanation || "",
            awaitingAck: true,
          });
          pushPresenceRef.current?.(true);
          persistProgressRef.current();
          return;
        }
        // 🏆 대회(대결방·팀전·예선) — 정답을 표시하지 않고 "틀렸어요!"만. 1.5초 뒤 다른 새 문제로 바뀐다.
        setLastPick({ correct: false, value: input });
        penaltyUntilRef.current = Date.now() + ESCAPE_PENALTY_MS;
        setPenaltyUntil(penaltyUntilRef.current);
        pendingSwapRef.current = { doorId: door.id, question: replacementFor(door, mission) };
        // 중계 화면이 바로 "문 잠김"으로 바뀌도록 잠금 상태를 즉시 보낸다.
        pushPresenceRef.current?.(true);
        // 새로고침해도 누적 오답 수가 그대로 남도록 브라우저에도 적는다.
        persistProgressRef.current();
        return;
      }
      publishResultNow({ ...resultBase, correct: true });
      logAttempt(door, activeStep, input, true);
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
    [openDoor, logAttempt, replacementFor, cancelDraftTimer, publishResultNow],
  );

  const closeQuiz = () => {
    const doorId = quizDoorRef.current?.id || "";
    pendingSwapRef.current = null;
    quizDoorRef.current = null;
    setQuizDoor(null);
    setLastPick(null);
    resetMission();
    // 중계 화면에 남아 있던 입력 중인 답안을 바로 비운다.
    queueDraft(null);
    // 누르고 있던 이동키·조이스틱을 비우고, 그 키는 손을 뗄 때까지 무시한다.
    // (이걸 빼면 X를 누른 다음 프레임에 같은 문에 다시 부딪혀 창이 곧바로 다시 열렸다)
    clearMoveInput(true);
    reopenGuardRef.current = { doorId, until: Date.now() + 400 };
    // 닫은 뒤 포커스를 놀이판으로 되돌린다 — "닫으면 바로 방향키가 먹히는" 조건.
    groupRef.current?.focus?.({ preventScroll: true });
  };

  /** 📖 연습 모드 — 오답 해설을 다 본 뒤 [확인]을 누르면 그 문을 새 문제로 바꿔 두고 창을 닫는다. */
  const acknowledgePracticeWrong = useCallback(() => {
    const door = quizDoorRef.current;
    if (!door) return;
    const mission = doorMissionsRef.current.get(door.id);
    const nextQuestion = mission ? replacementFor(door, mission) : null;
    if (nextQuestion) setMissionSwaps((prev) => ({ ...prev, [door.id]: nextQuestion }));
    closeQuiz();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [replacementFor]);

  // 내 발밑(상하좌우)에 잠긴 문이 있으면 미션을 연다 — 화면 버튼과 E 키가 같이 쓴다.
  const openAdjacentDoor = useCallback(() => {
    if (finishedRef.current || quizDoorRef.current) return null;
    if (Date.now() < penaltyUntilRef.current) return null;
    const { x, y } = posRef.current;
    for (const [dx, dy] of [
      [0, -1],
      [1, 0],
      [0, 1],
      [-1, 0],
    ]) {
      const door = map.doorAt?.get(keyAt(x + dx, y + dy));
      if (door && !openedRef.current.has(door.id)) {
        openQuizRef.current(door);
        return door;
      }
    }
    return null;
  }, [map]);

  // 화면(미로)을 누르면 그 칸으로 걸어간다 — 모바일 탭·PC 클릭 모두.
  // 인접한 칸이면 한 칸, 먼 칸이면 벽을 피해 가는 길을 계산해 한 칸씩 이동한다.
  const tapToMove = useCallback(
    (event) => {
      if (finishedRef.current || quizDoorRef.current || mapOpenRef.current) return;
      if (Date.now() < penaltyUntilRef.current) return;
      if (startAtRef.current > Date.now()) return;
      const canvas = canvasRef.current;
      const view = viewRef.current;
      if (!canvas || !view?.tile) return;
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const scaleX = (view.w || rect.width) / rect.width;
      const scaleY = (view.h || rect.height) / rect.height;
      const worldX = (event.clientX - rect.left) * scaleX + view.camX;
      const worldY = (event.clientY - rect.top) * scaleY + view.camY;
      const cell = { x: Math.floor(worldX / view.tile), y: Math.floor(worldY / view.tile) };
      const here = posRef.current;
      if (cell.x === here.x && cell.y === here.y) return;
      const inside = cell.x >= 0 && cell.y >= 0 && cell.x < map.cols && cell.y < map.rows;
      const wall = !inside || map.walls?.[cell.y]?.[cell.x] !== 0;
      if (wall) {
        setToast(ko ? "벽이라 지나갈 수 없습니다" : "That cell is a wall");
        return;
      }
      const dirs = pathDirections(map, here, cell);
      if (!dirs.length) {
        setToast(ko ? "갈 수 있는 길이 없습니다" : "No path to that cell");
        return;
      }
      // 누른 순간 바로 한 칸 걷고, 나머지는 이동이 끝날 때마다 이어서 걷는다.
      clickQueueRef.current = dirs.slice(1);
      const first = dirs[0];
      apiRef.current.tryStep(first[0], first[1]);
      groupRef.current?.focus?.({ preventScroll: true });
    },
    [map, ko],
  );

  // ── 키보드 ────────────────────────────────────────────────────────
  useEffect(() => {
    const keyMap = { arrowup: "up", w: "up", arrowdown: "down", s: "down", arrowleft: "left", a: "left", arrowright: "right", d: "right" };
    const setKey = (event, value) => {
      const name = keyMap[event.key.toLowerCase()];
      if (!name) return false;
      keysRef.current[name] = value;
      return true;
    };
    // 입력창(타이핑 문제·닉네임 등)에 글자를 치는 중에는 이동키 처리에서 손을 뗀다.
    // 그렇지 않으면 friend·water·school 처럼 W·A·S·D 가 든 단어에서 그 글자가 이동키로 먹힌다.
    const TEXT_TAGS = ["INPUT", "TEXTAREA", "SELECT"];
    const isTextField = (node) => {
      if (!(node instanceof HTMLElement)) return false;
      if (node.isContentEditable) return true;
      if (TEXT_TAGS.includes(node.tagName)) return true;
      return Boolean(node.closest?.("input, textarea, select, [contenteditable='true']"));
    };
    // 키보드를 양보하는 곳은 **문제 모달 안의 입력창**뿐이다.
    // 방 화면의 닉네임 입력·버튼 등에 포커스가 남아 있어도 방향키·WASD는 항상 미로 이동으로 간다
    // (예전엔 다른 입력창에 포커스가 있으면 조이스틱만 움직였다).
    const inTextField = (event) => {
      const target = event.target;
      if (isTextField(target)) return Boolean(target.closest?.("[data-escape-quiz]"));
      const active = document.activeElement;
      if (!active || active === document.body) return false;
      if (!isTextField(active)) return false;
      return Boolean(active.closest?.("[data-escape-quiz]"));
    };
    const down = (event) => {
      // 전체 지도 창이 열려 있으면 이동키는 지도에만 쓰인다(캐릭터가 뒤에서 움직이지 않게).
      if (mapOpenRef.current) {
        if (event.key === "Escape") setMapOpen(false);
        return;
      }
      // ESC는 입력창(타이핑 문제)에 포커스가 있어도 창을 닫는다.
      if (event.key === "Escape" && quizDoorRef.current) {
        event.preventDefault();
        closeQuiz();
        return;
      }
      if (inTextField(event)) return;
      if (quizDoorRef.current) {
        const mission = doorMissions.get(quizDoorRef.current.id);
        const step = mission?.steps?.[Math.min(missionRef.current.index, mission.steps.length - 1)];
        const index = Number(event.key) - 1;
        if (Number.isInteger(index) && index >= 0 && step?.kind === "choice" && step.choices?.[index] && Date.now() >= penaltyUntilRef.current) {
          submitMission(step, step.choices[index]);
        }
        if (step) event.preventDefault();
        return;
      }
      // 바로 옆 문은 E·Enter·스페이스로도 열 수 있게 한다(이동 판정이 놓쳐도 들어갈 수 있게).
      if (event.key === "e" || event.key === "E" || event.key === "Enter" || event.key === " ") {
        const door = openAdjacentDoor();
        if (door) {
          event.preventDefault();
          return;
        }
      }
      // 방금 창을 닫으며 누르고 있던 키 — 손을 떼기 전에는 다시 눌린 것으로 보지 않는다.
      const pending = keyMap[event.key.toLowerCase()];
      if (pending && suppressMoveKeysRef.current.has(pending)) {
        event.preventDefault();
        return;
      }
      if (setKey(event, true)) {
        event.preventDefault();
        // 키를 짧게 톡 누르는 경우(로봇·모바일 키보드) 프레임 사이에 keydown/keyup 이 끝나
        // 한 칸도 못 걷지 않도록, 누른 순간 바로 한 칸을 시도한다. 누르고 있으면
        // 기존처럼 프레임마다 이어서 걷는다.
        if (startAtRef.current <= Date.now() && !moveRef.current) {
          const k = keysRef.current;
          const stick = stickRef.current;
          const dir = k.up ? [0, -1] : k.down ? [0, 1] : k.left ? [-1, 0] : k.right ? [1, 0]
            : stick.x || stick.y ? [stick.x, stick.y] : null;
          if (dir) apiRef.current.tryStep(dir[0], dir[1]);
        }
      }
    };
    const up = (event) => {
      // 입력창에 글자를 치는 중이어도, 눌렸던 이동키가 떨어지면 반드시 해제한다.
      // 여기서 return 하면 그 키가 눌린 채로 남아 문에 계속 부딪힌다(문제 창이 안 닫히던 원인).
      const held = keyMap[event.key.toLowerCase()];
      if (held) suppressMoveKeysRef.current.delete(held);
      const wasMoveKey = setKey(event, false);
      if (wasMoveKey && !inTextField(event)) event.preventDefault();
    };
    // 창을 잃으면(Alt+Tab·탭 전환·중계 화면으로 이동) 키를 놓친 것으로 본다.
    // keyup 을 받지 못하면 캐릭터가 같은 방향으로 계속 달려 문에 들어가지 못한다.
    const releaseAll = () => {
      suppressMoveKeysRef.current.clear();
      keysRef.current = { up: false, down: false, left: false, right: false };
      stickRef.current = { x: 0, y: 0 };
    };
    const onHide = () => {
      releaseAll();
      persistProgressRef.current();
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", releaseAll);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", releaseAll);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, [doorMissions, submitMission, openAdjacentDoor]);

  const penaltyRemaining = Math.max(0, penaltyUntil - Date.now());
  void clock; // 120ms 시계로 잠금 카운트를 다시 그린다.

  const remaining = useMemo(() => {
    const out = { easy: 0, normal: 0, boss: 0 };
    for (const door of map.doors) {
      if (!openedRef.current.has(door.id)) out[door.tier] += 1;
    }
    return out;
  }, [map, doorCount]);

  // 지금까지 얻은 점수 — 중계화면(팀 점수판)과 **같은 계산**(escapeResultScore: 쉬움10·보통20·보스30)을 쓴다.
  // 화면 상단에 이 값을 그대로 보여 줘 "중계는 70점인데 내 화면은 0점"이 생기지 않게 한다.
  const liveScore = useMemo(() => escapeResultScore(map, [...openedRef.current]), [map, doorCount]);

  // 남은 문의 미션 구성 — ⌨️ 타이핑 · 🧩 문장 나열 · 👑 보스 미션이 몇 개 남았는지.
  const missionLeft = useMemo(() => {
    const entries = map.doors
      .filter((door) => !openedRef.current.has(door.id))
      .map((door) => ({ kind: doorMissions.get(door.id)?.kind || "choice" }));
    return missionSummary(entries);
  }, [map, doorMissions, doorCount]);

  // 길 안내 — 아직 안 연 문 중 "실제 통로로" 가장 가까운 문까지의 걸음 수와 첫 걸음 방향(BFS).
  // 벽 너머 맨해튼 거리를 재던 예전 화살표는 벽을 가리킬 수 있었다 → 걸어갈 수 있는 길만 따라간다.
  // 표시는 미로 바깥 아래 바(미니맵 옆)의 화살표뿐 — 미로 캔버스·문 좌표 위에는 길 안내 마커를 그리지 않는다.
  const radar = useMemo(
    () => nearestClosedDoorGuide(map, posRef.current, openedRef.current),
    [map, doorCount, playerPos],
  );

  const activeQuestion = quizDoor ? questionsByDoor.get(quizDoor.id) : null;
  const resultSheet = result ? buildEscapeSheet(answersLog) : null;

  return (
    <div className="esc-stage" style={{ background: "#040814" }} data-testid="escape-stage">
      <div className={result ? "esc-stage-scroll min-h-0 flex-1 p-2.5 pt-[max(8px,env(safe-area-inset-top))] pb-[max(10px,env(safe-area-inset-bottom))]" : "flex min-h-0 flex-1 flex-col p-2.5 pt-[max(8px,env(safe-area-inset-top))] pb-[max(10px,env(safe-area-inset-bottom))]"}>
    <div className={result ? "space-y-2.5 outline-none" : "flex min-h-0 flex-1 flex-col space-y-2.5 outline-none"} ref={groupRef} tabIndex={-1} data-escape-board data-testid="escape-play">
      {/* HUD — 미로 바깥 상단 줄. 미로 칸을 1픽셀도 가리지 않는다. */}
      <div className="grid grid-cols-[1.2fr_0.8fr_0.8fr_0.75fr] items-stretch gap-1.5 sm:gap-2" data-escape-hud>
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

        {/* 점수 — 중계화면 팀 점수판과 같은 계산·같은 값(문 등급별 10·20·30점). */}
        <div data-escape-score={liveScore.score} className="flex flex-col justify-center rounded-xl border border-emerald-400/25 bg-[#050b18]/80 px-2 py-1.5 text-right">
          <p className="font-display text-[9px] uppercase tracking-[0.14em] text-emerald-300/80">{ko ? "점수" : "Score"}</p>
          <p className="font-display text-[15px] font-bold leading-tight tabular-nums text-emerald-200">
            {liveScore.score}
            <span className="text-[10px] text-slate-500">/{liveScore.maxScore}</span>
          </p>
        </div>
      </div>

      {/* 미로 — HUD가 위에 있으므로 캔버스 위에는 일시적 안내(토스트·카운트다운)만 뜬다. */}
      <div
        ref={wrapRef}
        data-escape-arena={map.seed}
        data-escape-pos={`${playerPos.x},${playerPos.y}`}
        data-escape-doors={doorCount}
        className={`relative overflow-hidden rounded-2xl border border-cyan-400/20 bg-[#040814] shadow-[0_0_50px_rgba(6,20,40,0.7)] ${compact ? "" : "min-h-[200px] flex-1"}`}
        style={compact ? { height: 300 } : undefined}
      >
        <canvas ref={canvasRef} className="block h-full w-full touch-none" onPointerDown={tapToMove} data-testid="escape-canvas" />

        {/* 바로 옆에 잠긴 문이 있으면 바로 열 수 있는 버튼 — 이동 판정이 놓쳐도 진입할 수 있게. */}
        {nearDoorId && !quizDoor && !result ? (
          <button
            type="button"
            onClick={() => openAdjacentDoor()}
            data-escape-open-near={nearDoorId}
            className="absolute bottom-2 left-2 z-10 inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/50 bg-[#04101a]/90 px-3 py-2 font-display text-[11px] font-semibold text-cyan-100 shadow-lg backdrop-blur transition hover:border-cyan-300 hover:text-white active:scale-95"
          >
            <Unlock className="h-3.5 w-3.5" />
            {ko ? `${nearDoorId} 문 열기` : `Open ${nearDoorId}`}
            <span className="rounded bg-white/10 px-1 py-0.5 text-[9px] text-slate-300">E</span>
          </button>
        ) : null}

        {toast ? (
          <div data-testid="escape-notice" className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-xl border border-amber-400/40 bg-amber-400/15 px-3 py-2 text-center text-[11px] font-medium text-amber-100 backdrop-blur">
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

      {/* 미로 아래 바 — 십자 이동 패드·미니맵·가까운 문. 미로를 가리지 않는다. */}
      <div className="flex shrink-0 items-end justify-between gap-2">
        {!result ? (
          <div className="flex items-end gap-2">
            <EscapeDirPad
              ko={ko}
              disabled={Boolean(quizDoor) || Boolean(result)}
              onStep={(dx, dy) => {
                // 카운트다운(3·2·1) 중에는 걷지 않는다 — 출발 전 이동으로 문이 먼저 열리는 일 방지.
                if (startAtRef.current > Date.now()) return;
                apiRef.current.tryStep(dx, dy);
              }}
            />
            {/* 나가기 — 풀스크린 집중 모드에서도 항상 보이는 자리 */}
            {onExit ? (
              <button
                type="button"
                onClick={onExit}
                data-testid="escape-exit"
                className="mb-1 rounded-lg border border-white/15 px-2.5 py-1.5 font-display text-[10px] text-slate-300 transition hover:border-rose-400/50 hover:text-rose-200"
              >
                {ko ? "나가기" : "Exit"}
              </button>
            ) : null}
          </div>
        ) : (
          <span />
        )}

        <p className="mb-1 hidden self-center font-display text-[9px] uppercase tracking-[0.14em] text-slate-500 md:block">
          WASD · {ko ? "방향키" : "Arrows"} · {ko ? "칸을 눌러도 이동" : "or tap a tile"}
        </p>

        <div className="ml-auto flex items-end gap-2">
          {!result && radar ? (
            <div className="mb-1 flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#050b18]/80 px-2 py-1.5 backdrop-blur" data-escape-radar={radar.dist}>
              <ArrowUp
                className="h-4 w-4 text-cyan-300"
                style={{
                  transform: `rotate(${
                    radar.dx === 1 ? 90 : radar.dx === -1 ? -90 : radar.dy === 1 ? 180 : 0
                  }deg)`,
                }}
              />
              <span className="font-display text-[10px] text-slate-300">
                {ko ? "가까운 문" : "Nearest"} {radar.dist}
              </span>
            </div>
          ) : null}

          <div className="flex flex-col items-end gap-1">
            <button
              type="button"
              onClick={() => setMapOpen(true)}
              data-testid="escape-minimap-open"
              aria-label={ko ? "전체 지도 크게 보기" : "Open full map"}
              title={ko ? "눌러서 전체 지도 크게 보기" : "Open full map"}
              className="group relative block h-[66px] w-[97px] cursor-zoom-in rounded-lg outline-none ring-cyan-400/0 transition hover:ring-2 hover:ring-cyan-400/50 focus-visible:ring-2 focus-visible:ring-cyan-400/70 md:h-[84px] md:w-[124px]"
            >
              <canvas
                ref={minimapRef}
                data-escape-minimap
                className="pointer-events-none block h-full w-full rounded-lg border border-white/10 bg-[#030712]/85"
              />
              <span className="pointer-events-none absolute inset-0 grid place-items-center rounded-lg bg-[#030712]/0 text-[9px] font-bold text-cyan-100 opacity-0 transition group-hover:bg-[#030712]/55 group-hover:opacity-100 group-focus-visible:bg-[#030712]/55 group-focus-visible:opacity-100">
                {ko ? "전체 지도" : "Full map"}
              </span>
            </button>
            <p className="font-display text-[8px] uppercase tracking-[0.14em] text-slate-600 md:hidden">{ko ? "전체 지도" : "Map"}</p>
          </div>
        </div>
      </div>

      {mapOpen ? (
        <EscapeMapModal
          map={map}
          opened={[...openedRef.current]}
          pos={playerPos}
          language={language}
          playerName={playerName}
          onClose={() => {
            setMapOpen(false);
            // 지도를 닫으면 바로 방향키·WASD로 다시 달릴 수 있게 포커스를 되돌린다.
            groupRef.current?.focus?.({ preventScroll: true });
          }}
        />
      ) : null}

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
          onAck={acknowledgePracticeWrong}
          practice={practiceMode}
          language={language}
          onDraft={handleQuizDraft}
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
          {/* 🔑 방탈랭킹 저장 결과 안내 */}
          {rankSave.state === "saved" ? (
            <p data-testid="escape-rank-saved" className="mt-2 flex flex-wrap items-center gap-1.5 rounded-lg border border-amber-300/30 bg-amber-300/10 px-2.5 py-1.5 text-[11px] text-amber-100">
              <KeyRound className="h-3.5 w-3.5 text-amber-300" />
              {ko ? "방탈랭킹에 저장됐어요 — 최단 탈출 기록에 반영됩니다." : "Saved to Escape Ranking."}
              <a href={appPath("/rankings")} className="font-semibold text-amber-200 underline underline-offset-2">
                {ko ? "방탈랭킹 보기" : "View"}
              </a>
            </p>
          ) : rankSave.state === "saving" ? (
            <p data-testid="escape-rank-saving" className="mt-2 text-[11px] text-slate-400">
              {ko ? "방탈랭킹에 기록 저장 중…" : "Saving to Escape Ranking…"}
            </p>
          ) : rankSave.state === "error" ? (
            <p data-testid="escape-rank-error" className="mt-2 rounded-lg border border-rose-400/30 bg-rose-400/10 px-2.5 py-1.5 text-[11px] text-rose-200">
              {ko ? "방탈랭킹 저장에 실패했어요. 잠시 후 다시 시도해 주세요." : "Could not save to Escape Ranking. Please try again."}
            </p>
          ) : rankSave.state === "guest" ? (
            <p data-testid="escape-rank-guest" className="mt-2 flex flex-wrap items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-[11px] text-slate-300">
              <KeyRound className="h-3.5 w-3.5 text-slate-400" />
              {ko ? "로그인하면 방탈랭킹에 완주 기록이 저장돼요." : "Sign in to save your run to the Escape Ranking."}
              <a href={appPath("/login")} className="font-semibold text-cyan-300 underline underline-offset-2">
                {ko ? "로그인" : "Sign in"}
              </a>
            </p>
          ) : null}
          {/* 📋 오답지 — 연습(혼자 공부) 결과 화면. 대회 모드는 정답 비공개라 저장된 오답노트만 안내 */}
          {resultSheet && practiceMode ? (
            <div className="mt-3 rounded-xl border border-white/10 bg-black/25 p-3" data-testid="escape-result-sheet-wrap">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[12px] font-semibold text-cyan-100">
                  📋 {ko ? "오답지" : "Answer sheet"}{" "}
                  <span className="text-[10px] text-slate-500">{ko ? "이번 판에서 푼 문제 · 내 답 · 정답 · 해설" : "This run · your answer · answer · explanation"}</span>
                </p>
                <button
                  type="button"
                  data-testid="escape-result-sheet-toggle"
                  onClick={() => setSheetOpen((v) => !v)}
                  className="rounded-lg border border-white/15 px-2.5 py-1.5 text-[11px] text-slate-200 hover:border-cyan-400/50"
                >
                  {sheetOpen
                    ? (ko ? "오답지 접기" : "Hide sheet")
                    : (ko
                      ? `오답지 펼쳐 보기 (틀린 ${resultSheet.wrong.length} · 맞힌 ${resultSheet.correct.length})`
                      : `Show sheet (${resultSheet.wrong.length} missed · ${resultSheet.correct.length} correct)`)}
                </button>
              </div>
              {sheetOpen ? (
                <div className="mt-2.5 space-y-3" data-testid="escape-result-sheet">
                  {resultSheet.wrong.length ? (
                    <section data-testid="escape-sheet-wrong">
                      <p className="mb-1.5 text-[11px] font-semibold text-rose-300">{ko ? "틀린 문제" : "Missed"} {resultSheet.wrong.length}</p>
                      <ul className="space-y-2">
                        {resultSheet.wrong.map((row, i) => (
                          <li key={`w-${i}`} data-testid="escape-sheet-item" data-result="wrong" className="rounded-lg border border-rose-400/25 bg-rose-500/[0.07] px-3 py-2">
                            <p className="text-[12.5px] font-semibold text-white">Q. {row.prompt}</p>
                            <p className="mt-1 text-[11.5px] text-rose-200">{ko ? "내 답" : "My answer"} · {row.wrongAnswer || (ko ? "(무응답)" : "(none)")}{row.laterCorrect ? (ko ? " (다시 맞힘)" : " (later correct)") : ""}</p>
                            <p className="text-[11.5px] text-emerald-200">{ko ? "정답" : "Answer"} · {row.answer}</p>
                            {row.explanation ? <p className="mt-1 text-[11px] leading-relaxed text-slate-400">💡 {row.explanation}</p> : null}
                          </li>
                        ))}
                      </ul>
                    </section>
                  ) : null}
                  {resultSheet.correct.length ? (
                    <section data-testid="escape-sheet-correct">
                      <p className="mb-1.5 text-[11px] font-semibold text-emerald-300">{ko ? "맞힌 문제" : "Correct"} {resultSheet.correct.length}</p>
                      <ul className="space-y-2">
                        {resultSheet.correct.map((row, i) => (
                          <li key={`c-${i}`} data-testid="escape-sheet-item" data-result="correct" className="rounded-lg border border-emerald-400/25 bg-emerald-500/[0.07] px-3 py-2">
                            <p className="text-[12.5px] font-semibold text-white">Q. {row.prompt}</p>
                            <p className="mt-1 text-[11.5px] text-slate-300">{ko ? "내 답" : "My answer"} · {row.myAnswer}</p>
                            <p className="text-[11.5px] text-emerald-200">{ko ? "정답" : "Answer"} · {row.answer}</p>
                            {row.explanation ? <p className="mt-1 text-[11px] leading-relaxed text-slate-400">💡 {row.explanation}</p> : null}
                          </li>
                        ))}
                      </ul>
                    </section>
                  ) : null}
                  {!resultSheet.wrong.length && !resultSheet.correct.length ? (
                    <p className="text-[11px] text-slate-400">{ko ? "이번 판에 기록된 문제가 없어요." : "No questions recorded."}</p>
                  ) : null}
                  <p className="text-[10.5px] text-slate-400">
                    {ko ? "틀린 문제는 마이페이지 오답노트에 저장돼요." : "Missed questions are saved to your notebook."}{" "}
                    <a href={appPath("/mypage")} data-testid="escape-sheet-notebook-link" className="font-semibold text-cyan-300 underline underline-offset-2">
                      {ko ? "마이페이지 오답노트에서 복습하기 →" : "Review on My Page →"}
                    </a>
                  </p>
                </div>
              ) : null}
            </div>
          ) : null}
          {result && !practiceMode ? (
            <p data-testid="escape-result-notebook-note" className="mt-2 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-[11px] text-slate-300">
              {ko ? "틀린 문제의 정답·해설은 마이페이지 오답노트에 저장됐어요." : "Missed answers are saved to your My Page notebook."}{" "}
              <a href={appPath("/mypage")} className="font-semibold text-cyan-300 underline underline-offset-2">
                {ko ? "마이페이지 오답노트에서 복습하기 →" : "Review on My Page →"}
              </a>
            </p>
          ) : null}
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
    </div>
    </div>
  );
}
