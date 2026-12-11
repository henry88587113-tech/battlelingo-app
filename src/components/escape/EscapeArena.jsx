import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, ArrowUp, Timer, Trophy } from "lucide-react";
import EscapeQuiz from "@/components/escape/EscapeQuiz";
import EscapeJoystick from "@/components/escape/EscapeJoystick";
import { ESCAPE_DOORS, ESCAPE_PENALTY_MS, ESCAPE_TIERS, ESCAPE_TIER_ORDER, escapeResultScore, formatEscapeTime } from "@/lib/escapeRoom";

const keyAt = (x, y) => `${x},${y}`;
const MOVE_MS = 110;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

/**
 * 탑다운 미로 방탈출 플레이 화면.
 * - PC: 방향키/WASD, 모바일: 터치 조이스틱
 * - 잠긴 문에 닿으면 퀴즈 → 정답 시 문 열림, 오답 시 5초 잠금
 * - 문 25개를 모두 열고 탈출구에 닿으면 완주(1/1000초 기록)
 * map과 questions(문 순서와 같은 배열)는 참가자 전원이 동일하다.
 */
export default function EscapeArena({
  map,
  questions,
  startAt = 0,
  language = "ko",
  onDoorOpen,
  onFinish,
  onExit,
  resultActions = null,
  compact = false,
  initialOpened = [],
  onPresence = null,
}) {
  const ko = language !== "en";
  const canvasRef = useRef(null);
  const wrapRef = useRef(null);
  const posRef = useRef({ x: map.start.x, y: map.start.y });
  const moveRef = useRef(null);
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

  const questionsByDoor = useMemo(() => {
    const out = new Map();
    (questions || []).forEach((question, index) => {
      const door = map.doors[index];
      if (door && question) out.set(door.id, question);
    });
    return out;
  }, [map, questions]);

  const [doorCount, setDoorCount] = useState(() => (initialOpened || []).length);
  const [playerPos, setPlayerPos] = useState({ x: map.start.x, y: map.start.y });
  const [penalties, setPenalties] = useState(0);
  const [elapsed, setElapsed] = useState(() => Math.max(0, Date.now() - (startAt || Date.now())));
  const [quizDoor, setQuizDoor] = useState(null);
  const [lastPick, setLastPick] = useState(null);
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

  // ── 게임 루프: 이동·타이머·그리기 ──────────────────────────────────
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext("2d");
    let raf = 0;
    let lastShown = 0;
    let size = { w: 320, h: 320 };
    let dpr = 1;

    const resize = () => {
      const wrap = wrapRef.current;
      if (!wrap) return;
      const rect = wrap.getBoundingClientRect();
      dpr = Math.min(2.5, window.devicePixelRatio || 1);
      size = { w: Math.max(240, Math.floor(rect.width)), h: Math.max(240, Math.floor(rect.height)) };
      canvas.width = Math.floor(size.w * dpr);
      canvas.height = Math.floor(size.h * dpr);
      canvas.style.width = `${size.w}px`;
      canvas.style.height = `${size.h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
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
      const key = `${posRef.current.x},${posRef.current.y}|${quizDoorRef.current?.id || ""}|${openedRef.current.size}|${penaltiesRef.current}`;
      // 바뀐 게 없으면 3초마다 쓰지 않는다(중계 비용 절감).
      if (!force && key === lastPresenceKey && now - lastPresenceAt.current < 15000) return;
      if (!force && now - lastPresenceAt.current < 3000) return;
      lastPresenceAt.current = now;
      lastPresenceKey = key;
      presenceRef.current({
        pos: { x: posRef.current.x, y: posRef.current.y },
        activeDoor: quizDoorRef.current?.id || "",
        doors: openedRef.current.size,
        penalties: penaltiesRef.current,
      });
    };

    const openQuiz = (door) => {
      if (quizDoorRef.current) return;
      quizDoorRef.current = door;
      setQuizDoor(door);
      setLastPick(null);
      pushPresence(true);
    };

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
        openQuiz(door);
        return;
      }
      moveRef.current = { fromX: x, fromY: y, toX: nx, toY: ny, t0: performance.now(), dur: MOVE_MS };
    };

    const stepIntoDoor = (door) => {
      if (!door) return;
      const { x, y } = posRef.current;
      if (Math.abs(door.x - x) + Math.abs(door.y - y) !== 1) return;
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

    const drawLock = (px, py, tile, door) => {
      const tier = ESCAPE_TIERS[door.tier] || ESCAPE_TIERS.normal;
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
      ctx.fillText("🔒", px + tile / 2, py + tile / 2 + tile * 0.02);
      ctx.restore();
    };

    const draw = (now) => {
      const { w, h } = size;
      const tile = clamp(Math.round(Math.min(w / (compact ? 11 : 13), h / (compact ? 8 : 9.5))), 22, 54);
      const player = playerPixel(now);
      const worldW = map.cols * tile;
      const worldH = map.rows * tile;
      const camX = worldW <= w ? (worldW - w) / 2 : clamp(player.x * tile + tile / 2 - w / 2, 0, worldW - w);
      const camY = worldH <= h ? (worldH - h) / 2 : clamp(player.y * tile + tile / 2 - h / 2, 0, worldH - h);

      ctx.clearRect(0, 0, w, h);
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, "#050a16");
      bg.addColorStop(1, "#03060f");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      const startX = Math.max(0, Math.floor(camX / tile) - 1);
      const endX = Math.min(map.cols - 1, Math.ceil((camX + w) / tile) + 1);
      const startY = Math.max(0, Math.floor(camY / tile) - 1);
      const endY = Math.min(map.rows - 1, Math.ceil((camY + h) / tile) + 1);

      for (let y = startY; y <= endY; y += 1) {
        for (let x = startX; x <= endX; x += 1) {
          if (map.walls[y][x] !== 0) continue;
          const px = x * tile - camX;
          const py = y * tile - camY;
          ctx.fillStyle = (x + y) % 2 === 0 ? "#070e20" : "#081127";
          ctx.fillRect(px, py, tile + 0.5, tile + 0.5);
          ctx.fillStyle = "rgba(148, 163, 184, 0.10)";
          ctx.fillRect(px + tile * 0.46, py + tile * 0.46, Math.max(1, tile * 0.08), Math.max(1, tile * 0.08));
        }
      }

      for (let y = startY; y <= endY; y += 1) {
        for (let x = startX; x <= endX; x += 1) {
          if (map.walls[y][x] === 0) continue;
          const px = x * tile - camX;
          const py = y * tile - camY;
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
      ctx.save();
      ctx.fillStyle = "rgba(0,0,0,0.45)";
      ctx.beginPath();
      ctx.ellipse(ppx, ppy + tile * 0.28, tile * 0.26, tile * 0.12, 0, 0, Math.PI * 2);
      ctx.fill();
      const body = ctx.createLinearGradient(ppx, ppy - tile * 0.32, ppx, ppy + tile * 0.32);
      body.addColorStop(0, "#a5f3fc");
      body.addColorStop(1, "#22d3ee");
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.arc(ppx, ppy, tile * 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.9)";
      ctx.lineWidth = Math.max(1.5, tile * 0.055);
      ctx.stroke();
      ctx.fillStyle = "#04101a";
      ctx.beginPath();
      ctx.arc(ppx - tile * 0.09, ppy - tile * 0.03, tile * 0.045, 0, Math.PI * 2);
      ctx.arc(ppx + tile * 0.09, ppy - tile * 0.03, tile * 0.045, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 미니맵
      const mw = Math.min(compact ? 78 : 104, w * 0.26);
      const mh = mw * (map.rows / map.cols);
      const mx = w - mw - 10;
      const my = h - mh - 10;
      ctx.save();
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = "rgba(3, 7, 18, 0.78)";
      ctx.strokeStyle = "rgba(148, 163, 184, 0.25)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(mx, my, mw, mh, 6);
      ctx.fill();
      ctx.stroke();
      const sx = mw / map.cols;
      const sy = mh / map.rows;
      ctx.fillStyle = "rgba(148, 163, 184, 0.35)";
      for (let y = 0; y < map.rows; y += 1) {
        for (let x = 0; x < map.cols; x += 1) {
          if (map.walls[y][x] !== 0) continue;
          ctx.fillRect(mx + x * sx, my + y * sy, Math.max(1, sx - 0.2), Math.max(1, sy - 0.2));
        }
      }
      for (const door of map.doors) {
        const tier = ESCAPE_TIERS[door.tier] || ESCAPE_TIERS.normal;
        ctx.fillStyle = openedRef.current.has(door.id) ? "rgba(52, 211, 153, 0.75)" : tier.color;
        ctx.fillRect(mx + door.x * sx - 0.5, my + door.y * sy - 0.5, Math.max(1.5, sx * 1.2), Math.max(1.5, sy * 1.2));
      }
      ctx.fillStyle = allOpen ? "#34d399" : "#fb7185";
      ctx.fillRect(mx + map.exit.x * sx - 0.5, my + map.exit.y * sy - 0.5, Math.max(2, sx * 1.4), Math.max(2, sy * 1.4));
      ctx.fillStyle = "#e2f8ff";
      ctx.beginPath();
      ctx.arc(mx + (player.x + 0.5) * sx, my + (player.y + 0.5) * sy, Math.max(1.8, sx * 0.9), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    const tick = (now) => {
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
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, questionsByDoor, compact, ko]);

  const answerDoor = useCallback(
    (choice) => {
      const door = quizDoorRef.current;
      const question = door ? questionsByDoor.get(door.id) : null;
      if (!door || !question) return;
      if (Date.now() < penaltyUntilRef.current) return;
      if (choice === question.answer) {
        openedRef.current.add(door.id);
        setDoorCount(openedRef.current.size);
        setLastPick({ choice, answer: question.answer, correct: true });
        onDoorOpen?.({ doors: openedRef.current.size, penalties: penaltiesRef.current, opened: [...openedRef.current] });
        presenceRef.current?.({
          pos: { x: posRef.current.x, y: posRef.current.y },
          activeDoor: "",
          doors: openedRef.current.size,
          penalties: penaltiesRef.current,
        });
        setTimeout(() => {
          quizDoorRef.current = null;
          setQuizDoor(null);
          setLastPick(null);
          apiRef.current.stepIntoDoor(door);
        }, 420);
      } else {
        penaltiesRef.current += 1;
        setPenalties(penaltiesRef.current);
        setLastPick({ choice, answer: question.answer, correct: false });
        penaltyUntilRef.current = Date.now() + ESCAPE_PENALTY_MS;
        setPenaltyUntil(penaltyUntilRef.current);
      }
    },
    [questionsByDoor, onDoorOpen],
  );

  const closeQuiz = () => {
    quizDoorRef.current = null;
    setQuizDoor(null);
    setLastPick(null);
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
        const question = questionsByDoor.get(quizDoorRef.current.id);
        const index = Number(event.key) - 1;
        if (Number.isInteger(index) && index >= 0 && question?.choices?.[index] && Date.now() >= penaltyUntilRef.current) {
          answerDoor(question.choices[index]);
        }
        if (question) event.preventDefault();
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
  }, [questionsByDoor, answerDoor]);

  const penaltyRemaining = Math.max(0, penaltyUntil - Date.now());
  void clock; // 120ms 시계로 잠금 카운트를 다시 그린다.

  const remaining = useMemo(() => {
    const out = { easy: 0, normal: 0, boss: 0 };
    for (const door of map.doors) {
      if (!openedRef.current.has(door.id)) out[door.tier] += 1;
    }
    return out;
  }, [map, doorCount]);

  const radar = useMemo(() => {
    let best = null;
    for (const door of map.doors) {
      if (openedRef.current.has(door.id)) continue;
      const dist = Math.abs(door.x - posRef.current.x) + Math.abs(door.y - posRef.current.y);
      if (!best || dist < best.dist) best = { door, dist };
    }
    return best;
  }, [map, doorCount]);

  const activeQuestion = quizDoor ? questionsByDoor.get(quizDoor.id) : null;

  return (
    <div className="space-y-3">
      <div
        ref={wrapRef}
        data-escape-arena={map.seed}
        data-escape-pos={`${playerPos.x},${playerPos.y}`}
        data-escape-doors={doorCount}
        className="relative overflow-hidden rounded-2xl border border-cyan-400/20 bg-[#040814] shadow-[0_0_50px_rgba(6,20,40,0.7)]"
        style={{ height: compact ? 340 : "clamp(360px, 62vh, 620px)" }}
      >
        <canvas ref={canvasRef} className="block h-full w-full touch-none" />

        <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-2.5">
          <div className="rounded-xl border border-white/10 bg-[#050b18]/85 px-2.5 py-1.5 backdrop-blur">
            <p className="font-display text-[10px] uppercase tracking-[0.16em] text-slate-400">{ko ? "통과한 문" : "Doors"}</p>
            <p className="font-display text-lg font-bold tabular-nums text-white">
              {doorCount}
              <span className="text-xs text-slate-500">/{ESCAPE_DOORS}</span>
            </p>
            <div className="mt-1 flex gap-1">
              {["easy", "normal", "boss"].map((tier) => (
                <span
                  key={tier}
                  className="inline-flex items-center gap-1 rounded px-1 py-0.5 font-display text-[9px] font-semibold"
                  style={{ background: ESCAPE_TIERS[tier].soft, color: ESCAPE_TIERS[tier].color }}
                >
                  {ESCAPE_TIERS[tier][ko ? "ko" : "en"]} {remaining[tier]}
                </span>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-cyan-400/25 bg-[#050b18]/85 px-3 py-1.5 text-center backdrop-blur">
            <p className="flex items-center justify-center gap-1 font-display text-[9px] uppercase tracking-[0.18em] text-cyan-300/80">
              <Timer className="h-3 w-3" /> {ko ? "탈출 기록" : "Time"}
            </p>
            <p className="font-display text-lg font-bold tabular-nums text-cyan-100">{formatEscapeTime(elapsed)}</p>
          </div>

          <div className="rounded-xl border border-white/10 bg-[#050b18]/85 px-2.5 py-1.5 text-right backdrop-blur">
            <p className="font-display text-[10px] uppercase tracking-[0.16em] text-slate-400">{ko ? "오답" : "Misses"}</p>
            <p className={`font-display text-lg font-bold tabular-nums ${penalties ? "text-rose-300" : "text-white"}`}>{penalties}</p>
          </div>
        </div>

        {!result ? (
          <div className="pointer-events-none absolute bottom-3 right-3 flex flex-col items-end gap-1.5">
            {radar ? (
              <div className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#050b18]/85 px-2 py-1.5 backdrop-blur">
                <ArrowUp
                  className="h-4 w-4 text-cyan-300"
                  style={{
                    transform: `rotate(${
                      Math.abs(radar.door.x - posRef.current.x) >= Math.abs(radar.door.y - posRef.current.y)
                        ? radar.door.x > posRef.current.x
                          ? 90
                          : -90
                        : radar.door.y > posRef.current.y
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
            <p className="hidden rounded-lg border border-white/10 bg-[#050b18]/80 px-2 py-1 font-display text-[9px] uppercase tracking-[0.14em] text-slate-500 md:block">
              WASD · {ko ? "방향키" : "Arrows"}
            </p>
          </div>
        ) : null}

        {!result ? (
          <div className="absolute bottom-3 left-3 md:hidden">
            <EscapeJoystick
              onChange={(vector) => {
                stickRef.current = vector;
              }}
              disabled={Boolean(quizDoor)}
            />
          </div>
        ) : null}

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

      {quizDoor && activeQuestion ? (
        <EscapeQuiz
          door={quizDoor}
          question={activeQuestion}
          openedCount={doorCount}
          penaltyLeft={penaltyRemaining}
          lastPick={lastPick}
          onPick={answerDoor}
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
