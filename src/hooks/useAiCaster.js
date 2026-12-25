import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { buildCasterLine, normalizeCasterMode } from "@/lib/casterLines";
import { dropProgressCasterItems, isProgressCasterKind, nextMatchDetection } from "@/lib/casterEvents";
import { speakCasterLine, stopCasterSpeech, unlockCasterAudio, isCasterAudioUnlocked } from "@/lib/casterVoice";
import { canUseCasterLlm, casterLlmStats, requestCasterLine } from "@/lib/casterLlm";

// ================================================================
// AI 캐스터 — 중계 데이터를 읽어 스포츠 아나운서 멘트를 실시간으로 낸다
// ----------------------------------------------------------------
//  · 데이터(방탈출 선수 상태·경기 스코어)의 변화만 보고 '핵심 순간'을 잡는다.
//      경기 시작 / 선두 교체 / 보스 문 진입·돌파 / 오답 1.5초 잠금 / 탈출·우승
//  · 멘트는 두 갈래로 만든다.
//      ① LLM(younggo-voice-api /api/tutor) — 지금 점수 차·역전·남은 문·추격을 읽은 진짜 해설
//      ② 내장 템플릿(casterLines.js) — LLM 이 늦거나 실패하면 즉시 이 문장으로 폴백
//    LLM 호출은 20~25초에 한 번(주요 순간만 더 자주)이고, 응답이 늦으면 기다리지 않고
//    템플릿으로 내보낸다 → 방송이 절대 비지 않는다.
//  · 여러 선수가 동시에 움직여도 목소리가 겹치지 않게
//      ① 큐에 담아 1회 1멘트만 발화 ② 종류별 쿨다운 ③ 같은 문장 중복 방지
//  · 모드를 끄면(off) 대기 중인 멘트를 모두 버리고 즉시 멈춘다.
//  · 캐스터가 꺼져 있어도 감지 기준선은 계속 갱신한다 → 켜자마자 옛 사건이 쏟아지지 않는다.
// ================================================================

/** 종류별 쿨다운(ms) — 같은 종류의 멘트가 이 시간 안에 반복되지 않는다 */
const COOLDOWN = {
  intro: 0,
  start: 20000,
  lead: 11000,
  door: 6000,
  boss: 7000,
  bossCleared: 7000,
  lock: 6000,
  win: 5000,
  escape: 4000,
  matchStart: 15000,
  matchLead: 12000,
  matchUpdate: 12000,
  matchRound: 9000,
  victory: 15000,
};

/** 대기 중인 멘트를 밀어내고 먼저 낼 수 있는 중요한 순간 */
const PRIORITY = new Set(["win", "victory", "boss", "bossCleared", "start"]);

const MAX_QUEUE = 3; // 발화 중 1 + 대기 2 → 목소리가 겹치지 않으면서 진행 멘트가 밀리지 않는다
const SAME_TEXT_MS = 25000; // 같은 문장 반복 금지
const GAP_MS = 700; // 멘트 사이 숨 고르기

const freshDetection = (key = "") => ({
  key,
  sawPlayers: false,
  live: false,
  leader: "",
  leaderDoors: 0,
  players: new Map(),
  escaped: new Set(),
  matchStatus: "",
  matchSide: "",
  matchRed: 0,
  matchBlue: 0,
  matchLeader: "",
  matchRound: 0,
  matchMode: false,
});

const uidOf = (row) => String(row?.uid || row?.name || "");

// 2026-12-22: 캐스터 멘트는 "말하는 순간"의 스코어로 다시 계산한다.
// 큐에서 1~5초 기다리는 사이 점수가 바뀌므로, 예전 점수(20~25초 전)를 인용하던 문제를 막는다.
// 경기가 이미 끝났는데 "진행 중" 멘트가 남아 있으면 버린다.
const MATCH_KINDS = new Set(["matchStart", "matchLead", "matchUpdate", "matchRound", "victory"]);
function refreshMatchItem(item, match) {
  if (!item || !MATCH_KINDS.has(item.kind)) return item;
  if (!match) return item.kind === "matchStart" ? item : null;
  const status = String(match.status || "");
  const red = Number(match.red) || 0;
  const blue = Number(match.blue) || 0;
  if (item.kind === "victory") {
    const w = String(match.winner || "").toLowerCase();
    const winner = w === "red" || w === "blue" ? (w === "red" ? match.redTeam : match.blueTeam) : red === blue ? "" : red > blue ? match.redTeam || "RED" : match.blueTeam || "BLUE";
    if (!winner) return null;
    return { ...item, data: { ...item.data, team: winner, red, blue } };
  }
  if (status !== "live") return null;
  if (item.kind === "matchUpdate" && red === 0 && blue === 0) return null;
  const side = red === blue ? "" : red > blue ? "red" : "blue";
  const team = side === "red" ? match.redTeam || "RED" : side === "blue" ? match.blueTeam || "BLUE" : "";
  return { ...item, data: { ...item.data, team, red, blue, gap: Math.abs(red - blue), tie: red === blue } };
}

const rowsSignature = (list) =>
  (list || [])
    .map((row) =>
      [
        uidOf(row),
        row?.name || "",
        Number(row?.doors) || 0,
        Number(row?.penalties) || 0,
        row?.escapedMs == null ? "" : Number(row.escapedMs),
        row?.activeDoor || "",
        row?.activeKind || "",
        row?.lastDoorId || "",
        row?.lastDoorKind || "",
      ].join(":"),
    )
    .join("|");

/**
 * @param {object} opts
 * @param {string} opts.mode "off" | "ko" | "en"
 * @param {string} [opts.roomKey] 방/경기 코드 — 바뀌면 감지를 새로 시작한다
 * @param {Array} opts.rows 방탈출 선수 행(rankEscapePlayers 결과 등)
 * @param {string} [opts.status] 방 상태(waiting·countdown·live·finished)
 * @param {{status?:string, red?:number, blue?:number, redTeam?:string, blueTeam?:string, combo?:number, comboName?:string, comboTeam?:string, clockS?:number}} [opts.match]
 * @param {boolean} [opts.debug] true 면 window.__casterTest 로 검증용 입력을 열어 준다
 */
export function useAiCaster({ mode = "off", roomKey = "", rows = [], status = "", match = null, debug = false, demo = false } = {}) {
  const [caption, setCaption] = useState("");
  const [captionKind, setCaptionKind] = useState("");
  const [speaking, setSpeaking] = useState(false);

  // 검증용 입력(실데이터 대신) — debug 일 때만 쓰인다
  const [testRows, setTestRows] = useState(null);
  const [testStatus, setTestStatus] = useState("");
  const [testMatch, setTestMatch] = useState(null);

  const modeRef = useRef(normalizeCasterMode(mode));
  modeRef.current = normalizeCasterMode(mode);

  const queueRef = useRef([]); // 대기 중인 멘트
  const headRef = useRef(null); // 지금 문장을 만들거나 발화 중인 멘트
  const busyRef = useRef(false);
  const cooldownRef = useRef({});
  const lastTextRef = useRef({ text: "", at: 0 });
  const lastSigRef = useRef({ sig: "", at: 0 });
  const detRef = useRef(freshDetection(roomKey));
  const statsRef = useRef({
    spoken: 0,
    skipped: 0,
    errors: 0,
    lastSource: "",
    lastLine: "",
    lastKind: "",
    llm: 0,
    template: 0,
    lastOrigin: "",
  });
  const pumpRef = useRef(null);
  const firstModeRef = useRef(true);
  // 마지막 발화가 어느 경로로 나갔는지 — api(성우) / synth(브라우저 음성) / error(소리 막힘)
  const [source, setSource] = useState("");
  // 마지막 멘트가 LLM 이 만든 것인지(자막 옆 LLM 배지)
  const [llm, setLlm] = useState(false);
  // 캐스터는 켜져 있는데 브라우저가 아직 소리를 잠그고 있는 상태 — 화면에 "소리 다시 켜기" 안내를 띄운다.
  // (새로고침하면 저장된 모드가 되살아나는데, 그때는 사용자 클릭이 없어 발화가 막힌다 → 안내도 없이 조용하던 문제)
  const [needsTap, setNeedsTap] = useState(false);

  const effectiveRows = testRows || rows;
  const effectiveStatus = testRows ? testStatus : status;
  const effectiveMatch = testMatch || match;
  const signature = useMemo(() => rowsSignature(effectiveRows), [effectiveRows]);

  // LLM 에 보낼 상황 스냅샷 — 렌더마다 최신값으로 갱신한다
  const snapshotRef = useRef({ rows: [], match: null });
  snapshotRef.current = { rows: effectiveRows || [], match: effectiveMatch || null };

  /* ------------------------------ 발화 큐 ------------------------------ */

  // 멘트 한 줄 만들기 — LLM 먼저, 실패·지연이면 내장 템플릿(0ms 폴백)
  const makeLine = useCallback(async (item) => {
    const language = item.mode === "en" ? "en" : "ko";
    const snapshot = snapshotRef.current;
    if (item.useLlm) {
      try {
        const line = await requestCasterLine({
          kind: item.kind,
          data: item.data,
          rows: snapshot.rows,
          match: snapshot.match,
          language,
        });
        const text = String(line || "").trim();
        if (text) return { text, origin: "llm" };
      } catch {
        /* 어떤 오류든 템플릿으로 내려간다 */
      }
    }
    const text = buildCasterLine(item.kind, item.data, language, Date.now() + Math.floor(Math.random() * 13));
    return { text, origin: "template" };
  }, []);

  const pump = useCallback(async () => {
    if (busyRef.current) return;
    const queued = queueRef.current.shift();
    if (!queued) return;
    if (modeRef.current === "off") {
      queueRef.current = [];
      return;
    }
    // 말하기 직전 최신 스코어로 다시 확인 — 옛 점수 인용·종료 후 진행 멘트를 막는다.
    const item = refreshMatchItem(queued, snapshotRef.current.match);
    if (!item) {
      if (queueRef.current.length && modeRef.current !== "off") setTimeout(() => pumpRef.current?.(), 60);
      return;
    }
    // 2026-12-25 (N5): 경기가 이미 끝났으면 진행 중 멘트는 말하기 직전에 또 한 번 막는다.
    if (item.kind && isProgressCasterKind(item.kind) && String(snapshotRef.current.match?.status || "") === "finished") {
      if (queueRef.current.length && modeRef.current !== "off") setTimeout(() => pumpRef.current?.(), 60);
      return;
    }
    busyRef.current = true;
    headRef.current = item;
    let made = { text: "", origin: "template" };
    try {
      made = await makeLine(item);
    } catch {
      made = { text: "", origin: "template" };
    }
    if (modeRef.current === "off") {
      // 문장을 만드는 사이 캐스터가 꺼졌다 — 소리 내지 않고 버린다.
      busyRef.current = false;
      headRef.current = null;
      queueRef.current = [];
      return;
    }
    let text = String(made.text || "").trim();
    if (!text) {
      text = buildCasterLine(item.kind, item.data, item.mode === "en" ? "en" : "ko", Date.now());
    }
    setSpeaking(true);
    setCaption(text);
    setCaptionKind(item.kind || "");
    setLlm(made.origin === "llm");
    statsRef.current.lastLine = text;
    statsRef.current.lastKind = item.kind;
    statsRef.current.lastOrigin = made.origin;
    if (made.origin === "llm") statsRef.current.llm += 1;
    else statsRef.current.template += 1;
    let next = 0;
    try {
      const voiceSource = await speakCasterLine({ text, mode: item.mode });
      statsRef.current.lastSource = voiceSource;
      if (voiceSource === "cancelled") setSource((prev) => prev);
      else setSource(voiceSource);
      if (voiceSource === "api" || voiceSource === "synth") {
        setNeedsTap(false);
        statsRef.current.spoken += 1;
      } else if (voiceSource === "error") {
        statsRef.current.errors += 1;
        // 브라우저가 소리를 막은 상태 — 사용자 클릭으로 풀릴 때까지 안내를 유지한다.
        if (!isCasterAudioUnlocked()) setNeedsTap(true);
      }
    } catch {
      statsRef.current.errors += 1;
      setSource("error");
      if (!isCasterAudioUnlocked()) setNeedsTap(true);
    } finally {
      busyRef.current = false;
      headRef.current = null;
      setSpeaking(false);
      if (queueRef.current.length && modeRef.current !== "off") next = setTimeout(() => pumpRef.current?.(), GAP_MS);
    }
    return () => clearTimeout(next);
  }, [makeLine]);
  pumpRef.current = pump;

  const enqueue = useCallback((kind, data = {}, opts = {}) => {
    const currentMode = modeRef.current;
    if (currentMode === "off" && !opts.force) return false;
    const now = Date.now();
    const cooldown = COOLDOWN[kind] ?? 8000;
    if (!opts.force && now - (cooldownRef.current[kind] || 0) < cooldown) {
      statsRef.current.skipped += 1;
      return false;
    }
    const language = currentMode === "en" ? "en" : "ko";
    // 중복 판정은 문장이 아니라 '사건' 기준 — LLM 문장은 매번 달라서 문장 비교가 안 통한다.
    const sig = [kind, data?.name || "", data?.doors ?? "", data?.team ?? "", data?.red ?? "", data?.blue ?? "", data?.tick ?? ""].join("|");
    if (!opts.force && lastSigRef.current.sig === sig && now - lastSigRef.current.at < SAME_TEXT_MS) {
      statsRef.current.skipped += 1;
      return false;
    }
    const template = buildCasterLine(kind, data, language, now + Math.floor(Math.random() * 13));
    if (!opts.force && !template) return false;
    // 목소리가 겹치지 않게 — 대기 2건까지. 넘치면 오래된 '진행' 멘트를 밀어내고 최신 상황을 남긴다.
    if (queueRef.current.length >= MAX_QUEUE) {
      if (PRIORITY.has(kind)) queueRef.current = queueRef.current.slice(-1);
      else if (queueRef.current.some((item) => !PRIORITY.has(item.kind))) {
        // 가장 오래된 비중요 멘트 하나를 버리고 새 멘트를 넣는다(도입 인사 뒤에 진행 멘트가 계속 이어지게).
        const dropAt = queueRef.current.findIndex((item) => !PRIORITY.has(item.kind));
        queueRef.current.splice(dropAt, 1);
        statsRef.current.skipped += 1;
      } else {
        statsRef.current.skipped += 1;
        return false;
      }
    }
    const useLlm = !opts.force && opts.llm !== false && canUseCasterLlm(kind);
    cooldownRef.current[kind] = now;
    lastSigRef.current = { sig, at: now };
    lastTextRef.current = { text: template, at: now };
    queueRef.current.push({ kind, data: { ...data }, mode: currentMode, useLlm });
    pumpRef.current?.();
    return true;
  }, []);

  /* --------------------------- 모드 전환 처리 --------------------------- */

  useEffect(() => {
    const next = normalizeCasterMode(mode);
    queueRef.current = [];
    stopCasterSpeech();
    setSpeaking(false);
    if (next === "off") {
      setCaption("");
      setCaptionKind("");
      setSource("");
      setLlm(false);
      firstModeRef.current = false;
      return;
    }
    // 새로고침으로 저장된 모드가 되살아난 경우엔 인사말을 내지 않는다
    //  (사용자 클릭 없이 시작된 발화는 브라우저가 막아 조용할 뿐이다) → 대신 "소리 켜기" 안내를 띄우고
    //  첫 클릭(화면 아무 곳)에서 잠금을 풀고 인사를 낸다.
    if (firstModeRef.current) {
      firstModeRef.current = false;
      if (!isCasterAudioUnlocked()) {
        setNeedsTap(true);
        setCaption("");
        setSource("error");
      }
      return;
    }
    // 켠 직후 한 줄 — 오디오 잠금 해제도 이 클릭 안에서 이미 끝났다.
    setCaption("");
    setNeedsTap(false);
    cooldownRef.current = {};
    setSource("");
    // "켰다"는 것이 바로 전달되도록 고정 인사(hello)를 먼저 낸다 — "자, 캐스터 마이크 켰습니다!"
    enqueue("hello", {}, { force: true });
  }, [mode, enqueue]);

  /* ------------------------------ 순간 감지 ------------------------------ */

  useEffect(() => {
    const list = (effectiveRows || []).filter(Boolean);
    if (detRef.current.key !== roomKey) {
      detRef.current = freshDetection(roomKey);
    }
    const det = detRef.current;

    if (!list.length) {
      det.sawPlayers = false;
      det.leader = "";
      det.players = new Map();
      return;
    }

    // ① 경기 시작 — 선수가 처음 들어왔거나, 방이 LIVE 로 바뀐 순간
    if (!det.sawPlayers) {
      det.sawPlayers = true;
      enqueue("start", { count: list.length });
    }
    const isLive = effectiveStatus === "live";
    if (isLive && !det.live) {
      det.live = true;
      enqueue("start", { count: list.length });
    }
    if (isLive) det.live = true;

    // ② 선수별 변화 — 오답 잠금 · 보스 문 진입/돌파 · 탈출
    const nextPlayers = new Map();
    const escapes = [];
    list.forEach((row) => {
      const uid = uidOf(row);
      if (!uid) return;
      const doors = Math.min(25, Number(row.doors) || 0);
      const penalties = Number(row.penalties) || 0;
      const escapedMs = row.escapedMs == null || !Number.isFinite(Number(row.escapedMs)) ? null : Number(row.escapedMs);
      const activeDoor = String(row.activeDoor || "");
      const activeKind = String(row.activeKind || "");
      const lastDoorId = String(row.lastDoorId || "");
      const lastDoorKind = String(row.lastDoorKind || "");
      const name = row.name || "선수";
      const before = det.players.get(uid);
      nextPlayers.set(uid, { doors, penalties, escapedMs, activeDoor, activeKind, lastDoorId, lastDoorKind, name });
      if (!before) return;

      if (escapedMs != null && before.escapedMs == null) {
        escapes.push({ uid, name, escapedMs });
        return;
      }
      if (penalties > before.penalties) enqueue("lock", { name });
      // 문을 하나 열 때마다 진행 멘트 — 도입 인사로 끝나지 않고 실제 플레이를 계속 말한다.
      if (doors > before.doors) {
        enqueue("door", { name, doors, left: Math.max(0, 25 - doors), team: row.team || "" });
      }
      if (activeDoor && activeKind === "boss" && before.activeDoor !== activeDoor) enqueue("boss", { name, team: row.team || "" });
      if (lastDoorKind === "boss" && lastDoorId && before.lastDoorId !== lastDoorId) enqueue("bossCleared", { name, team: row.team || "" });
    });
    det.players = nextPlayers;

    // 탈출 — 이 방에서 첫 탈출은 '우승', 그 뒤는 '탈출 성공'
    escapes
      .sort((a, b) => a.escapedMs - b.escapedMs)
      .forEach((escape) => {
        if (det.escaped.has(escape.uid)) return;
        det.escaped.add(escape.uid);
        const first = det.escaped.size === 1;
        enqueue(first ? "win" : "escape", { name: escape.name, timeMs: escape.escapedMs });
      });

    // ③ 선두 교체 — 문을 1개 이상 연 선수 중 맨 앞이 바뀐 순간
    const running = list
      .filter((row) => row.escapedMs == null && (Number(row.doors) || 0) > 0)
      .slice()
      .sort(
        (a, b) =>
          (Number(b.doors) || 0) - (Number(a.doors) || 0) ||
          (Number(a.penalties) || 0) - (Number(b.penalties) || 0),
      );
    const leaderRow = running[0];
    if (leaderRow) {
      const uid = uidOf(leaderRow);
      const doors = Number(leaderRow.doors) || 0;
      // 진짜 '역전'만 멘트로 낸다 — 선두가 탈출해 빠지거나 뒤에서 올라온 경우는
      // 관중이 보기엔 순위표가 조용히 바뀐 것뿐이라 소리로 외치지 않는다.
      const overtook = det.leader && uid && uid !== det.leader && doors > (det.leaderDoors || 0);
      if (overtook) enqueue("lead", { name: leaderRow.name || "선수", doors, team: leaderRow.team || "" });
      if (uid) {
        det.leader = uid;
        det.leaderDoors = doors;
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, effectiveStatus, roomKey, enqueue]);

  /* ------------------------- 대회 경기(3:3 등) 감지 ------------------------- */

  useEffect(() => {
    const m = effectiveMatch;
    if (!m) return;
    const det = detRef.current;
    // 2026-12-21 KHUN92: mode 를 의존성에 넣는다 — 캐스터를 켤 때(off→on)
    // 이미 경기 중이면 현재 스코어를 즉시 말한다.
    const { detection, events } = nextMatchDetection(det, m, modeRef.current !== "off");
    detRef.current = detection;
    events.forEach((event) => enqueue(event.kind, event.data, event.opts || {}));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effectiveMatch?.status, effectiveMatch?.red, effectiveMatch?.blue, effectiveMatch?.winner, effectiveMatch?.round, mode, enqueue]);

  /* ------------- 경기 중 주기적 진행 멘트 (15~20초 간격) ------------- */
  useEffect(() => {
    if (normalizeCasterMode(mode) === "off" || needsTap) return undefined;
    const timer = setInterval(() => {
      const m = snapshotRef.current.match;
      if (!m || String(m.status || "") !== "live") return;
      const red = Number(m.red) || 0;
      const blue = Number(m.blue) || 0;
      if (red === 0 && blue === 0) return; // 0:0 에는 "동점" 멘트를 내지 않는다
      const side = red === blue ? "" : red > blue ? "red" : "blue";
      const team = side === "red" ? m.redTeam || "RED" : side === "blue" ? m.blueTeam || "BLUE" : "";
      enqueue("matchUpdate", {
        team,
        red,
        blue,
        gap: Math.abs(red - blue),
        tie: red === blue,
        prev: {},
        tick: String(Math.floor(Date.now() / 17000)),
      });
    }, 17000);
    return () => clearInterval(timer);
  }, [mode, needsTap, enqueue]);

  /* --------------------------- 자막 자동 지움 --------------------------- */

  useEffect(() => {
    if (!caption) return undefined;
    const timer = setTimeout(() => {
      setCaption("");
      setCaptionKind("");
    }, 12000);
    return () => clearTimeout(timer);
  }, [caption]);

  // 2026-12-25 (N5): 경기가 종료되면 대기 중인 '진행 중' 멘트를 모두 버리고,
  // 지금 떠 있는 진행 자막도 즉시 지운다 — 우승 오버레이 위에 "경기 계속됩니다!"가 남던 문제.
  const matchStatus = String(effectiveMatch?.status || "");
  useEffect(() => {
    if (matchStatus !== "finished") return;
    queueRef.current = dropProgressCasterItems(queueRef.current, "finished");
    const head = headRef.current;
    if (head && isProgressCasterKind(head.kind)) {
      stopCasterSpeech();
      setSpeaking(false);
    }
    if (isProgressCasterKind(captionKind)) {
      setCaption("");
      setCaptionKind("");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matchStatus, captionKind]);

  /* ------------------- 소리 막힘 안내 → 다시 켜기 ------------------- */

  // 화면 어디를 누르든(첫 클릭) 소리 잠금을 풀고, 캐스터가 켜져 있으면 인사를 한 번 낸다.
  // 새로고침 뒤 "켜짐" 상태인데 조용하던 상황을 사용자 클릭 한 번으로 바로잡는다.
  useEffect(() => {
    if (!needsTap) return undefined;
    const unlock = () => {
      unlockCasterAudio();
      if (isCasterAudioUnlocked()) {
        setNeedsTap(false);
        setSource("");
        cooldownRef.current = {};
        enqueue("hello", {}, { force: true });
      }
    };
    window.addEventListener("pointerdown", unlock, { once: true });
    window.addEventListener("keydown", unlock, { once: true });
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, [needsTap, enqueue]);

  // 2026-12-22: 가짜 시연 캐스터 멘트(김하늘·최민준·이도윤) 제거 —
  // 대회 로비에서 실제 경기를 기다리는 동안 있지도 않은 선수들의 매치멘트가
  // 나가던 문제를 막는다. 캐스터는 실제 경기 피드가 들어올 때만 말한다.

  // [소리 다시 켜기] — 오디오 잠금을 풀고, 안내를 바로 내린 뒤 인사말을 한 번 더 발화한다.
  // (예전엔 새 멘트가 성공해야만 안내가 사라졌는데, 큐가 밀리면 안내가 계속 남아 있었다.)
  const retry = useCallback(() => {
    // 이 클릭(사용자 제스처) 안에서 오디오 잠금을 먼저 풀어야 다음 멘트가 실제로 들린다.
    unlockCasterAudio();
    setNeedsTap(false);
    setSource("");
    queueRef.current = [];
    cooldownRef.current = {};
    enqueue("hello", {}, { force: true });
  }, [enqueue]);

  /* --------------------------- 검증용 손잡이 --------------------------- */

  const emit = useCallback((kind, data = {}) => enqueue(kind, data, { force: true }), [enqueue]);

  useEffect(() => {
    if (!debug || typeof window === "undefined") return undefined;
    const api = {
      feed: (list) => setTestRows(Array.isArray(list) ? list : null),
      status: (value) => setTestStatus(String(value || "")),
      reset: (list) => {
        // 한 번의 상태 갱신으로 '새 기준선'을 세운다 — 순차 호출 시 실데이터가 잠깐 섞이지 않게.
        setTestRows(Array.isArray(list) ? list : null);
        setTestStatus(Array.isArray(list) ? "live" : "");
        detRef.current = freshDetection(roomKey);
      },
      emit,
      match: (value) => setTestMatch(value || null),
      llm: () => casterLlmStats(),
      state: () => ({
        mode: modeRef.current,
        speaking: busyRef.current,
        queued: [...queueRef.current, ...(headRef.current ? [headRef.current] : [])].map((item) => item.text || item.kind),
        caption,
        tracked: detRef.current.players.size,
        leader: detRef.current.leader,
        escaped: detRef.current.escaped.size,
        matchStatus: detRef.current.matchStatus,
        matchSide: detRef.current.matchSide,
        spoken: statsRef.current.spoken,
        skipped: statsRef.current.skipped,
        errors: statsRef.current.errors,
        lastSource: statsRef.current.lastSource,
        lastLine: statsRef.current.lastLine,
        lastKind: statsRef.current.lastKind,
        lastOrigin: statsRef.current.lastOrigin,
        llmLines: statsRef.current.llm,
        templateLines: statsRef.current.template,
        captionIsLlm: llm,
      }),
    };
    window.__casterTest = api;
    return () => {
      if (window.__casterTest === api) delete window.__casterTest;
    };
  }, [debug, emit, roomKey, caption, llm]);

  // 종료된 경기에서는 진행 자막을 내보내지 않는다(이중 안전장치).
  const visibleCaption = matchStatus === "finished" && isProgressCasterKind(captionKind) ? "" : caption;
  return { caption: visibleCaption, speaking, emit, retry, source, llm, errors: statsRef.current.errors, needsTap };
}
