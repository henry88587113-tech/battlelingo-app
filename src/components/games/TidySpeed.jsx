import { useEffect, useMemo, useRef, useState } from "react";
import GameResult from "./GameResult";
import { liveViewOf } from "@/lib/liveView";
import {
  TIDY_BG,
  TIDY_ICON,
  TIDY_BONUS_MS,
  TIDY_CHALLENGE_MS,
  TIDY_MAX_SCORE,
  TIDY_POINTS,
  TIDY_ROUND_QUESTIONS,
  TIDY_TRAY_MAX,
  buildTidyRound,
  tidyCatName,
  tidyUiOf,
  tidyUiText,
} from "@/lib/tidySpeed";

/**
 * 🧹 싹 정리 스피드 (Tidy-Up Speed) — 배틀링고 대회·대결 종목 (1:1 / 2:2 / 3:3 / AI 라이벌)
 *
 * malmun-3d-town · younggo-3d-escape `#/tidy`(v3.0-prod · 30세트 · 360장) 데이터를 그대로 쓴다.
 *  · 도전 60.0초 고정 — 첫 카드를 누르는 순간 시작 · 문장 보너스 중에는 시계 정지
 *  · 카드 정리 +10 · 트레이 구제 +5 · 문장 보너스 +10 → 만점 150점(15문항 × 10)
 *  · 같은 코스 시드 → 모든 선수가 같은 세트 · 같은 12칸 배치 · 같은 보너스 보기 순서
 *  · 시작 직후 3단계 「어떻게 하는지」 안내 카드 · ❓로 다시 보기 · 자판 입력 0%
 */

const CSS = `
.ts-root{position:relative;display:flex;flex-direction:column;gap:8px;padding:10px 10px 12px;border-radius:20px;color:#243047;
  background:linear-gradient(165deg,#e8f6ff 0%,#f3ecff 52%,#fff3e2 100%);
  font-family:"Noto Sans KR","Apple SD Gothic Neo","Malgun Gothic",system-ui,-apple-system,"Segoe UI",sans-serif;
  overflow:hidden;user-select:none;-webkit-user-select:none}
.ts-root button{font-family:inherit}
.ts-top{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.ts-title{flex:1 1 auto;min-width:0;font-weight:900;font-size:16px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ts-title small{font-weight:700;font-size:11px;color:#5b6b8c;margin-left:4px}
.ts-pill{display:inline-flex;align-items:center;gap:4px;background:#fff;border:2px solid #e3ebf7;border-radius:99px;padding:3px 10px;
  font-weight:900;font-size:14px;font-variant-numeric:tabular-nums;box-shadow:0 2px 0 #dbe5f2;white-space:nowrap}
.ts-pill.warn{border-color:#fdba74;color:#c2410c}
.ts-pill.danger{border-color:#fca5a5;color:#b91c1c}
.ts-tbtn{width:38px;height:36px;border-radius:12px;background:#fff;border:2px solid #e3ebf7;font-size:18px;font-weight:900;cursor:pointer;
  display:inline-flex;align-items:center;justify-content:center;box-shadow:0 3px 0 #d5e0ee;padding:0;color:#1f2a44}
.ts-tbtn:active{transform:translateY(2px);box-shadow:none}
.ts-bar{height:10px;border-radius:99px;background:#e2e8f0;overflow:hidden;border:2px solid #fff;box-shadow:0 2px 0 #dbe5f2}
.ts-bar i{display:block;height:100%;border-radius:99px;transition:width .15s linear}
.ts-hud{display:flex;gap:6px;align-items:center;font-size:11px;font-weight:800;color:#5b6b8c}
.ts-hud b{color:#1f2a44;font-size:14px;font-variant-numeric:tabular-nums}
.ts-hint{background:#fff;border:2px solid #e3ebf7;border-radius:12px;padding:5px 10px;font-size:13px;font-weight:800;text-align:center;
  color:#334155;word-break:keep-all;min-height:32px;display:flex;align-items:center;justify-content:center}
.ts-scene{position:relative;border-radius:20px;overflow:hidden;background:#dff1ff;box-shadow:0 8px 20px rgba(31,42,68,.12),0 0 0 3px #fff;
  padding:8px;min-height:196px}
.ts-scene-bg{position:absolute;inset:0;opacity:.5;pointer-events:none}
.ts-scene-bg svg{width:100%;height:100%;display:block}
.ts-scene-g{position:relative;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px}
.ts-card{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;border-radius:14px;
  border:2px solid #fff;background:#fff;box-shadow:0 3px 0 #cfdcf0;padding:4px 2px;min-height:70px;cursor:pointer;color:#1f2a44}
.ts-card:active{transform:translateY(2px);box-shadow:none}
.ts-card.sel{border-color:#f59e0b;box-shadow:0 0 0 3px rgba(245,158,11,.35),0 3px 0 #cfdcf0;background:#fffbeb}
.ts-card.placed{visibility:hidden;pointer-events:none}
.ts-card.wrong{animation:ts-wrong .4s}
@keyframes ts-wrong{0%,100%{transform:none}25%{transform:translateX(-4px)}75%{transform:translateX(4px)}}
.ts-ico{width:34px;height:34px;display:flex;align-items:center;justify-content:center}
.ts-ico svg{width:100%;height:100%;display:block}
.ts-word{font-size:12px;font-weight:800;line-height:1.15;text-align:center;word-break:keep-all}
.ts-boxes{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}
.ts-box{position:relative;border-radius:16px;border:2px solid #fff;padding:5px 4px 6px;cursor:pointer;text-align:center;color:#1f2a44;
  box-shadow:0 4px 0 rgba(0,0,0,.12);min-height:76px;display:flex;flex-direction:column;align-items:center;gap:2px}
.ts-box:active{transform:translateY(2px);box-shadow:none}
.ts-box.c0{background:#bfdbfe}.ts-box.c1{background:#bbf7d0}.ts-box.c2{background:#fed7aa}
.ts-box.sel{outline:3px solid #f59e0b;outline-offset:0}
.ts-box.done{box-shadow:0 0 0 3px #22c55e,0 4px 0 #15803d}
.ts-box.shake{animation:ts-wrong .4s}
.ts-box-ic{width:26px;height:26px}
.ts-box-ic svg{width:100%;height:100%;display:block}
.ts-box-name{font-size:12px;font-weight:900;line-height:1.15;word-break:keep-all}
.ts-box-cnt{font-size:11px;font-weight:800;color:#334155}
.ts-minis{display:flex;gap:2px;justify-content:center}
.ts-mini{width:16px;height:16px;display:block}
.ts-mini svg{width:100%;height:100%;display:block}
.ts-tray{display:flex;align-items:center;gap:4px;background:rgba(255,255,255,.7);border-radius:14px;padding:4px 6px;border:2px dashed #cbd5e1}
.ts-tray-l{font-size:10px;font-weight:800;color:#64748b;white-space:nowrap}
.ts-slots{display:flex;gap:3px;flex:1;min-width:0}
.ts-slot{flex:1;min-width:0;height:34px;border-radius:10px;border:2px solid #e2e8f0;background:#fff;display:flex;align-items:center;
  justify-content:center;padding:2px;cursor:pointer}
.ts-slot.sel{outline:2px solid #f59e0b;background:#fffbeb}
.ts-slot.warn{background:#fef2f2;border-color:#fca5a5}
.ts-slot .ts-ico{width:26px;height:26px}
.ts-modal{position:fixed;inset:0;background:rgba(18,28,56,.66);display:flex;align-items:center;justify-content:center;padding:18px;z-index:85}
.ts-dialog{width:min(430px,100%);background:#fff;border-radius:26px;padding:18px;text-align:center;box-shadow:0 20px 60px rgba(0,0,0,.32)}
.ts-dots{display:flex;gap:8px;justify-content:center;margin-bottom:4px}
.ts-dots i{width:30px;height:8px;border-radius:99px;background:#e2e8f0;display:block}
.ts-dots i.on{background:#22c55e}
.ts-gemoji{font-size:56px;line-height:1.1}
.ts-dialog h2{margin:4px 0 6px;font-size:21px;color:#1f2a44}
.ts-dialog p{margin:0 0 12px;font-size:15px;line-height:1.5;color:#5b6b8c;word-break:keep-all}
.ts-btn{border:0;border-radius:16px;padding:13px 14px;font-size:17px;font-weight:900;cursor:pointer;color:#fff;width:100%;line-height:1.2}
.ts-btn.primary{background:linear-gradient(180deg,#4ade80,#16a34a);box-shadow:0 5px 0 #15803d}
.ts-btn.ghost{background:#eef2f7;color:#475569;box-shadow:0 5px 0 #cfd9e6}
.ts-btn:active{transform:translateY(4px);box-shadow:none}
.ts-nav{display:flex;gap:10px}
.ts-nav .ts-btn{flex:1}
.ts-nav .ts-btn.primary{flex:1.4}
.ts-choices{display:grid;gap:8px}
.ts-choice{border:2px solid #e2e8f0;border-radius:14px;background:#f8fafc;padding:12px;font-size:17px;font-weight:800;cursor:pointer;color:#1f2a44}
.ts-choice.right{border-color:#22c55e;background:#dcfce7}
.ts-choice.wrong{border-color:#f87171;background:#fee2e2}
.ts-bpoint{font-weight:900;color:#1f2a44}
.ts-btimer{height:8px;border-radius:99px;background:#e2e8f0;overflow:hidden;margin:0 0 10px}
.ts-btimer i{display:block;height:100%;background:#f59e0b}
@media (max-width:420px){.ts-card{min-height:64px}.ts-ico{width:30px;height:30px}.ts-word{font-size:11px}}
`;

const BONUS_SECONDS = 30;

function deductTray(tray, id) {
  return tray.filter((x) => x !== id);
}

export default function TidySpeed({
  language = "ko",
  seed = "",
  roundIndex = 1,
  paused = false,
  recordKey = "",
  onComplete,
  onProgress,
  onRestart,
  onExit,
}) {
  const lang = language === "en" ? "en" : "ko";
  const ui = useMemo(() => tidyUiOf(lang), [lang]);
  const round = useMemo(() => buildTidyRound({ language: lang, seed, roundIndex }), [lang, seed, roundIndex]);
  const { pack, set, room, roomName, setKey, cards, cats, bonusOrder } = round;

  const itemMap = useMemo(() => {
    const map = {};
    cards.forEach((c) => {
      map[c.id] = c;
    });
    return map;
  }, [cards]);

  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const onProgressRef = useRef(onProgress);
  onProgressRef.current = onProgress;
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const [phase, setPhase] = useState("guide"); // guide | playing | bonus | done
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const [guideStep, setGuideStep] = useState(0);
  const [selected, setSelected] = useState(null); // {id, from}
  const [placed, setPlaced] = useState({}); // id -> true
  const [boxes, setBoxes] = useState(() => Object.fromEntries(cats.map((c) => [c, []])));
  const [tray, setTray] = useState([]);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [wrongCount, setWrongCount] = useState(0);
  const [hint, setHint] = useState("");
  const [flash, setFlash] = useState({}); // box shake / card wrong
  const [timeLeftMs, setTimeLeftMs] = useState(TIDY_CHALLENGE_MS);
  const [bonus, setBonus] = useState(null); // { cat, order, chosen, leftMs }
  const [result, setResult] = useState(null);

  const startedRef = useRef(false);
  const timeLeftRef = useRef(TIDY_CHALLENGE_MS);
  const lastTickRef = useRef(0);
  const finishedRef = useRef(false);
  const bonusLeftRef = useRef(0);
  const bonusTimerRef = useRef(0);
  const flashTimerRef = useRef(0);

  // 최신 값을 엔진·타이머가 읽게
  const stateRef = useRef({});
  stateRef.current = { placed, boxes, tray, score, combo, maxCombo, correctCount, wrongCount, selected, bonus, cards, cats, bonusOrder, itemMap };

  const accuracyNow = (correct = correctCount) => Math.round((correct / TIDY_ROUND_QUESTIONS) * 100);

  function emitProgress(next = {}) {
    const s = { ...stateRef.current, ...next };
    const totalPlaced = Object.keys(s.placed || {}).length;
    const sel = s.selected && s.selected.from === "scene" ? s.itemMap[s.selected.id] : null;
    const hintItem = sel || cards[Math.min(totalPlaced, cards.length - 1)];
    onProgressRef.current?.({
      score: s.score,
      combo: s.combo,
      accuracy: accuracyNow(s.correctCount),
      prompt: hintItem?.word || "",
      liveView: liveViewOf({
        gameId: "tidy-speed",
        questionIndex: totalPlaced,
        totalQuestions: TIDY_ROUND_QUESTIONS,
        prompt: hintItem?.word || "",
        hint: hintItem ? hintItem.gloss || "" : "",
        answer: hintItem ? tidyCatName(pack, hintItem.cat, lang) : "",
        options: s.cats.map((c) => tidyCatName(pack, c, lang)),
        selectedOption: s.selected?.id ? s.itemMap[s.selected.id]?.word || "" : "",
        lastResult: null,
        score: s.score,
        combo: s.combo,
        accuracy: accuracyNow(s.correctCount),
        elapsedMs: TIDY_CHALLENGE_MS - timeLeftRef.current,
      }),
    });
  }

  useEffect(() => {
    emitProgress();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [score, combo, placed, boxes, tray, bonus]);

  useEffect(
    () => () => {
      window.clearInterval(bonusTimerRef.current);
      window.clearTimeout(flashTimerRef.current);
    },
    [],
  );

  // ── 메인 60초 시계: 첫 카드를 누른 순간부터 흐른다(보너스·안내 중에는 멈춤) ──
  useEffect(() => {
    const tick = window.setInterval(() => {
      if (phaseRef.current !== "playing" || pausedRef.current || !startedRef.current) {
        lastTickRef.current = 0;
        return;
      }
      const now = Date.now();
      if (!lastTickRef.current) lastTickRef.current = now;
      const dt = Math.min(400, now - lastTickRef.current);
      lastTickRef.current = now;
      const next = Math.max(0, timeLeftRef.current - dt);
      timeLeftRef.current = next;
      setTimeLeftMs(next);
      if (next <= 0) finish("timeout");
    }, 120);
    return () => window.clearInterval(tick);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function flashBox(cat, cardId) {
    setFlash({ cat, cardId });
    window.clearTimeout(flashTimerRef.current);
    flashTimerRef.current = window.setTimeout(() => setFlash({}), 460);
  }

  function finish(reason = "clear") {
    if (finishedRef.current) return;
    finishedRef.current = true;
    const s = stateRef.current;
    const timeLeft = Math.max(0, Math.round(timeLeftRef.current / 100) * 100);
    const elapsedMs = Math.max(0, TIDY_CHALLENGE_MS - timeLeft);
    const slots = s.cards.map((c) => c.id);
    const payload = {
      score: Math.min(TIDY_MAX_SCORE, s.score),
      accuracy: Math.round((s.correctCount / TIDY_ROUND_QUESTIONS) * 100),
      combo: s.maxCombo,
      elapsedMs,
      timeLeftMs: timeLeft,
      wrongCount: s.wrongCount,
      setKey,
      slots,
      reason,
    };
    window.clearInterval(bonusTimerRef.current);
    setBonus(null);
    phaseRef.current = "done";
    setPhase("done");
    if (reason === "timeout") setHint(ui.timeUp);
    onCompleteRef.current?.(payload);
    setResult(payload);
  }

  function openBonus(cat) {
    const order = bonusOrder[cat] || [0, 1, 2];
    bonusLeftRef.current = TIDY_BONUS_MS;
    setPhase("bonus");
    phaseRef.current = "bonus";
    setSelected(null);
    setBonus({ cat, order, chosen: null, leftMs: TIDY_BONUS_MS });
    window.clearInterval(bonusTimerRef.current);
    const startedAt = Date.now();
    bonusTimerRef.current = window.setInterval(() => {
      const left = Math.max(0, TIDY_BONUS_MS - (Date.now() - startedAt));
      bonusLeftRef.current = left;
      setBonus((b) => (b ? { ...b, leftMs: left } : b));
      if (left <= 0) {
        window.clearInterval(bonusTimerRef.current);
        setBonus((b) => (b && b.chosen === null ? { ...b, chosen: -1, leftMs: 0 } : b));
      }
    }, 150);
  }

  function placeCard(id, cat, from) {
    const s = stateRef.current;
    const card = s.itemMap[id];
    if (!card) return;
    const rescue = from === "tray";
    const pts = rescue ? TIDY_POINTS.rescue : TIDY_POINTS.place;
    const nextPlaced = { ...s.placed, [id]: true };
    const nextBoxes = { ...s.boxes, [cat]: [...(s.boxes[cat] || []), id] };
    const nextTray = rescue ? deductTray(s.tray, id) : s.tray;
    const nextCombo = rescue ? s.combo : s.combo + 1;
    const nextMaxCombo = Math.max(s.maxCombo, nextCombo);
    const nextScore = s.score + pts;
    const nextCorrect = s.correctCount + 1;
    setSelected(null);
    setPlaced(nextPlaced);
    setBoxes(nextBoxes);
    setTray(nextTray);
    setScore(nextScore);
    setCombo(nextCombo);
    setMaxCombo(nextMaxCombo);
    setCorrectCount(nextCorrect);
    setHint(
      rescue
        ? tidyUiText(ui, ui.rescueHint, { w: card.word })
        : tidyUiText(ui, ui.placedHint, { w: card.word }),
    );
    stateRef.current = {
      ...s,
      placed: nextPlaced,
      boxes: nextBoxes,
      tray: nextTray,
      score: nextScore,
      combo: nextCombo,
      maxCombo: nextMaxCombo,
      correctCount: nextCorrect,
      selected: null,
    };
    emitProgress();
    if (nextBoxes[cat].length === 4) {
      // 상자 4/4 완성 → 문장 보너스
      window.setTimeout(() => {
        if (finishedRef.current) return;
        openBonus(cat);
      }, 320);
      return;
    }
    const allDone = Object.keys(nextPlaced).length >= cards.length;
    if (allDone) window.setTimeout(() => finish("clear"), 260);
  }

  function wrongCard(id, cat, from) {
    const s = stateRef.current;
    const card = s.itemMap[id];
    const nextWrong = s.wrongCount + 1;
    setWrongCount(nextWrong);
    setCombo(0);
    flashBox(cat, id);
    setFlash({ cat, cardId: id, from });
    window.clearTimeout(flashTimerRef.current);
    flashTimerRef.current = window.setTimeout(() => setFlash({}), 460);
    setHint(tidyUiText(ui, ui.wrongHint, { w: card?.word || "", c: tidyCatName(pack, card?.cat || cat, lang) }));
    if (from === "tray") {
      setSelected(null);
      stateRef.current = { ...s, wrongCount: nextWrong, combo: 0, selected: null };
      emitProgress();
      return;
    }
    if (s.tray.length >= TIDY_TRAY_MAX) {
      setHint(ui.trayFull);
      setSelected(null);
      stateRef.current = { ...s, wrongCount: nextWrong, combo: 0, selected: null };
      emitProgress();
      return;
    }
    const nextTray = [...s.tray, id];
    setTray(nextTray);
    setSelected(null);
    stateRef.current = { ...s, tray: nextTray, wrongCount: nextWrong, combo: 0, selected: null };
    emitProgress();
  }

  function selectCard(id, from) {
    if (phaseRef.current !== "playing" || pausedRef.current) return;
    if (from === "scene" && stateRef.current.placed[id]) return;
    if (from === "tray" && !stateRef.current.tray.includes(id)) return;
    if (!startedRef.current) {
      startedRef.current = true;
      lastTickRef.current = Date.now();
    }
    setSelected((cur) => (cur && cur.id === id && cur.from === from ? null : { id, from }));
  }

  function onBoxTap(cat) {
    if (phaseRef.current !== "playing" || pausedRef.current) return;
    const sel = stateRef.current.selected;
    if (!sel) {
      setHint(ui.pickHint);
      flashBox(cat, "");
      return;
    }
    const card = stateRef.current.itemMap[sel.id];
    if (!card) return;
    if (card.cat === cat) placeCard(sel.id, cat, sel.from);
    else wrongCard(sel.id, cat, sel.from);
  }

  function bonusChoose(idx) {
    const b = stateRef.current.bonus;
    if (!b || b.chosen !== null) return;
    // 보기 순열 보정: tidy 데이터의 opts[0] 이 정답이므로, 화면에 놓인 보기 idx 의 원래 자리(b.order[idx])가 0 이면 정답.
    const correct = b.order[idx] === 0;
    window.clearInterval(bonusTimerRef.current);
    setBonus({ ...b, chosen: idx, leftMs: bonusLeftRef.current });
    if (correct) {
      const s = stateRef.current;
      const nextScore = s.score + TIDY_POINTS.bonus;
      const nextCorrect = s.correctCount + 1;
      setScore(nextScore);
      setCorrectCount(nextCorrect);
      stateRef.current = { ...s, score: nextScore, correctCount: nextCorrect };
      emitProgress();
    }
  }

  function bonusContinue() {
    const b = stateRef.current.bonus;
    if (!b) return;
    const correct = b.chosen >= 0 && b.order[b.chosen] === 0;
    const s = stateRef.current;
    setBonus(null);
    setPhase("playing");
    phaseRef.current = "playing";
    lastTickRef.current = Date.now();
    if (correct && s.tray.length > 0) {
      // 문장 보너스 정답 → 트레이 1장 구제(+5)
      const id = s.tray[0];
      const card = s.itemMap[id];
      if (card) {
        placeCard(id, card.cat, "tray");
        return;
      }
    }
    if (Object.keys(s.placed).length >= cards.length) finish("clear");
  }

  function restartInternal() {
    if (onRestart) {
      onRestart();
      return;
    }
    window.location.reload();
  }

  // 정리 완료(12장) 확인 — 보너스가 모두 끝났는데 시간 종료 전에 마지막 카드가 들어간 경우
  const placedCount = Object.keys(placed).length;
  const allDoneNow = placedCount >= cards.length && phase === "playing" && !bonus;
  useEffect(() => {
    if (allDoneNow) {
      const t = window.setTimeout(() => finish("clear"), 300);
      return () => window.clearTimeout(t);
    }
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allDoneNow]);

  const timeSec = Math.ceil(timeLeftMs / 1000);
  const ratio = Math.max(0, Math.min(1, timeLeftMs / TIDY_CHALLENGE_MS));
  const barColor = ratio > 0.5 ? "#22c55e" : ratio > 0.25 ? "#f59e0b" : "#ef4444";
  const pillClass = timeSec <= 10 ? "danger" : timeSec <= 25 ? "warn" : "";
  const bonusQ = bonus ? set.bonus[bonus.cat] : null;
  const bonusOpts = bonusQ ? bonus.order.map((i) => bonusQ.opts[i]) : [];

  if (result) {
    return (
      <GameResult
        en={lang === "en"}
        label={result.reason === "timeout" ? (lang === "en" ? "Time's up" : "시간 종료") : (lang === "en" ? "Tidy-Up finished" : "싹 정리 완료")}
        score={result.score}
        accuracy={result.accuracy}
        combo={result.combo}
        elapsedMs={result.elapsedMs}
        recordKey={recordKey}
        onRestart={onRestart || restartInternal}
        onExit={onExit}
      />
    );
  }

  const guideSteps = ui.guide;
  const gs = guideSteps[Math.min(guideStep, 2)] || guideSteps[0];
  const catIconOf = (cat) => TIDY_ICON[pack.TIDY_CATS?.[cat]?.icon || `cat_${cat}`] || "";
  const iconOf = (card) => TIDY_ICON[card?.icon || card?.id] || "";
  const bgSvg = TIDY_BG[room.id] || "";

  return (
    <div className="ts-root notranslate" data-testid="ts-root" data-no-i18n dir="ltr">
      <style>{CSS}</style>
      <div className="ts-top">
        <div className="ts-title">
          🧹 {ui.title} <small>{roomName} · {lang === "en" ? `Set ${set.id}` : `${set.id}세트`}</small>
        </div>
        <span className={`ts-pill ${pillClass}`} data-testid="ts-timer">⏱ {timeSec}s</span>
        <button type="button" className="ts-tbtn" onClick={() => onExit?.()} aria-label={lang === "en" ? "Exit" : "나가기"} data-testid="ts-exit-btn">🏠</button>
        <button
          type="button"
          className="ts-tbtn"
          aria-label={ui.help}
          data-testid="ts-help-btn"
          onClick={() => {
            if (phaseRef.current === "playing") {
              phaseRef.current = "guide";
              setPhase("guide");
            }
            setGuideStep(0);
          }}
        >
          ❓
        </button>
      </div>

      <div className="ts-bar" aria-hidden="true">
        <i data-testid="ts-bar-fill" style={{ width: `${ratio * 100}%`, background: barColor }} />
      </div>

      <div className="ts-hud">
        <span>{ui.score} <b data-testid="ts-score">{score}</b></span>
        <span>{ui.combo} <b data-testid="ts-combo">x{combo}</b></span>
        <span style={{ marginLeft: "auto" }} data-testid="ts-progress">
          {placedCount}/12 · {lang === "en" ? "tray" : "트레이"} {tray.length}/{TIDY_TRAY_MAX}
        </span>
      </div>

      <div className="ts-hint" data-testid="ts-hint">{hint || ui.placeHint}</div>

      <div className="ts-scene" data-testid="ts-scene">
        <div className="ts-scene-bg" aria-hidden="true" dangerouslySetInnerHTML={{ __html: bgSvg }} />
        <div className="ts-scene-g">
          {cards.map((card) => {
            const isPlaced = Boolean(placed[card.id]);
            const isSel = Boolean(selected && selected.from === "scene" && selected.id === card.id);
            return (
              <button
                key={card.id}
                type="button"
                className={`ts-card${isSel ? " sel" : ""}${isPlaced ? " placed" : ""}${flash.cardId === card.id ? " wrong" : ""}`}
                data-testid={`ts-card-${card.id}`}
                data-placed={isPlaced ? "1" : "0"}
                disabled={isPlaced}
                onClick={() => selectCard(card.id, "scene")}
              >
                <span className="ts-ico" dangerouslySetInnerHTML={{ __html: iconOf(card) }} />
                <span className="ts-word">{card.word}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="ts-boxes" data-testid="ts-boxes">
        {cats.map((cat, idx) => {
          const got = boxes[cat] || [];
          const isDone = got.length >= 4;
          return (
            <button
              key={cat}
              type="button"
              className={`ts-box c${idx}${isDone ? " done" : ""}${flash.cat === cat ? " shake" : ""}`}
              data-testid={`ts-box-${cat}`}
              data-count={got.length}
              onClick={() => onBoxTap(cat)}
            >
              <span className="ts-box-ic" dangerouslySetInnerHTML={{ __html: catIconOf(cat) }} />
              <span className="ts-box-name">{tidyCatName(pack, cat, lang)}</span>
              <span className="ts-box-cnt">{got.length}/4</span>
              <span className="ts-minis">
                {[0, 1, 2, 3].map((i) => (
                  <span key={i} className="ts-mini" dangerouslySetInnerHTML={{ __html: got[i] ? iconOf(itemMap[got[i]]) : "" }} />
                ))}
              </span>
            </button>
          );
        })}
      </div>

      <div className="ts-tray" data-testid="ts-tray">
        <span className="ts-tray-l">{ui.tray}</span>
        <span className="ts-slots">
          {Array.from({ length: TIDY_TRAY_MAX }).map((_, i) => {
            const id = tray[i];
            const card = id ? itemMap[id] : null;
            const isSel = Boolean(selected && selected.from === "tray" && selected.id === id);
            return (
              <button
                key={i}
                type="button"
                className={`ts-slot${isSel ? " sel" : ""}${card ? " warn" : ""}`}
                data-testid={`ts-slot-${i}`}
                disabled={!card}
                onClick={() => card && selectCard(id, "tray")}
              >
                {card && <span className="ts-ico" dangerouslySetInnerHTML={{ __html: iconOf(card) }} />}
              </button>
            );
          })}
        </span>
      </div>

      {phase === "guide" && (
        <div className="ts-modal" role="dialog" aria-modal="true" aria-label={ui.title} data-testid="ts-guide">
          <div className="ts-dialog">
            <div className="ts-dots" aria-hidden="true">
              {[0, 1, 2].map((i) => (
                <i key={i} className={i <= guideStep ? "on" : ""} />
              ))}
            </div>
            <div className="ts-gemoji" data-testid="ts-guide-emoji">{gs.e}</div>
            <h2 data-testid="ts-guide-title">{gs.title}</h2>
            <p data-testid="ts-guide-desc">{gs.desc}</p>
            <div className="ts-nav">
              <button
                type="button"
                className="ts-btn ghost"
                style={guideStep === 0 ? { visibility: "hidden" } : undefined}
                onClick={() => setGuideStep((s) => Math.max(0, s - 1))}
                data-testid="ts-guide-prev"
              >
                ◀ {ui.prev}
              </button>
              <button
                type="button"
                className="ts-btn primary"
                onClick={() => {
                  if (guideStep < 2) setGuideStep((s) => s + 1);
                  else {
                    phaseRef.current = "playing";
                    setPhase("playing");
                  }
                }}
                data-testid="ts-guide-next"
              >
                {guideStep === 2 ? ui.start : ui.next + " ▶"}
              </button>
            </div>
            <div style={{ marginTop: 8, fontSize: 12, fontWeight: 700, color: "#94a3b8" }} data-testid="ts-guide-step">
              {guideStep + 1} / 3
            </div>
          </div>
        </div>
      )}

      {phase === "bonus" && bonus && bonusQ && (
        <div className="ts-modal" role="dialog" aria-modal="true" aria-label={ui.bonusTitle} data-testid="ts-bonus">
          <div className="ts-dialog">
            <div className="ts-gemoji">{bonus.chosen === null ? "✨" : bonus.order[bonus.chosen] === 0 ? "🎉" : "😅"}</div>
            <h2>{ui.bonusTitle}</h2>
            <p>{tidyUiText(ui, ui.bonusSub, { c: tidyCatName(pack, bonus.cat, lang) })}</p>
            <div className="ts-btimer" aria-hidden="true">
              <i style={{ width: `${Math.max(0, (bonus.leftMs / TIDY_BONUS_MS) * 100)}%` }} />
            </div>
            <p style={{ fontSize: 18, fontWeight: 900, color: "#1f2a44" }} data-testid="ts-bonus-q">{bonusQ.q}</p>
            <div className="ts-choices">
              {bonusOpts.map((opt, i) => {
                let cls = "";
                if (bonus.chosen !== null) {
                  if (bonus.order[i] === 0) cls = " right";
                  else if (bonus.chosen === i) cls = " wrong";
                }
                return (
                  <button
                    key={`${opt}-${i}`}
                    type="button"
                    className={`ts-choice${cls}`}
                    data-testid={`ts-bonus-opt-${i}`}
                    disabled={bonus.chosen !== null}
                    onClick={() => bonusChoose(i)}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>
            {bonus.chosen !== null && (
              <div style={{ marginTop: 10 }}>
                <p style={{ marginBottom: 10, fontWeight: 900, color: bonus.chosen >= 0 && bonus.order[bonus.chosen] === 0 ? "#15803d" : "#b91c1c" }} data-testid="ts-bonus-result">
                  {bonus.chosen >= 0 && bonus.order[bonus.chosen] === 0 ? ui.bonusRight : ui.bonusWrong} {bonus.chosen >= 0 && bonus.order[bonus.chosen] === 0 ? "" : bonusQ.ans}
                </p>
                <button type="button" className="ts-btn primary" data-testid="ts-bonus-continue" onClick={bonusContinue}>
                  {ui.bonusContinue}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
