import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { buildCasterLine, normalizeCasterMode } from "@/lib/casterLines";
import { speakCasterLine, stopCasterSpeech } from "@/lib/casterVoice";

// ================================================================
// AI 캐스터 — 중계 데이터를 읽어 스포츠 아나운서 멘트를 실시간으로 낸다
// ----------------------------------------------------------------
//  · 데이터(방탈출 선수 상태·경기 스코어)의 변화만 보고 '핵심 순간'을 잡는다.
//      경기 시작 / 선두 교체 / 보스 문 진입·돌파 / 오답 5초 잠금 / 탈출·우승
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
  boss: 7000,
  bossCleared: 7000,
  lock: 6000,
  win: 5000,
  escape: 4000,
  matchStart: 15000,
  matchLead: 12000,
  victory: 15000,
};

/** 대기 중인 멘트를 밀어내고 먼저 낼 수 있는 중요한 순간 */
const PRIORITY = new Set(["win", "victory", "boss", "bossCleared", "start"]);

const MAX_QUEUE = 2; // 발화 중 1 + 대기 1 → 목소리가 겹치지 않는다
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
});

const uidOf = (row) => String(row?.uid || row?.name || "");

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
 * @param {{status?:string, red?:number, blue?:number, redTeam?:string, blueTeam?:string}} [opts.match]
 * @param {boolean} [opts.debug] true 면 window.__casterTest 로 검증용 입력을 열어 준다
 */
export function useAiCaster({ mode = "off", roomKey = "", rows = [], status = "", match = null, debug = false } = {}) {
  const [caption, setCaption] = useState("");
  const [speaking, setSpeaking] = useState(false);

  // 검증용 입력(실데이터 대신) — debug 일 때만 쓰인다
  const [testRows, setTestRows] = useState(null);
  const [testStatus, setTestStatus] = useState("");
  const [testMatch, setTestMatch] = useState(null);

  const modeRef = useRef(normalizeCasterMode(mode));
  modeRef.current = normalizeCasterMode(mode);

  const queueRef = useRef([]);
  const busyRef = useRef(false);
  const cooldownRef = useRef({});
  const lastTextRef = useRef({ text: "", at: 0 });
  const detRef = useRef(freshDetection(roomKey));
  const statsRef = useRef({ spoken: 0, skipped: 0, errors: 0, lastSource: "", lastLine: "", lastKind: "" });
  const pumpRef = useRef(null);
  const firstModeRef = useRef(true);
  // 마지막 발화가 어느 경로로 나갔는지 — api(성우) / synth(브라우저 음성) / error(소리 막힘)
  const [source, setSource] = useState("");

  const effectiveRows = testRows || rows;
  const effectiveStatus = testRows ? testStatus : status;
  const effectiveMatch = testMatch || match;
  const signature = useMemo(() => rowsSignature(effectiveRows), [effectiveRows]);

  /* ------------------------------ 발화 큐 ------------------------------ */

  const pump = useCallback(async () => {
    if (busyRef.current) return;
    const item = queueRef.current.shift();
    if (!item) return;
    if (modeRef.current === "off") {
      queueRef.current = [];
      return;
    }
    busyRef.current = true;
    setSpeaking(true);
    setCaption(item.text);
    statsRef.current.lastLine = item.text;
    statsRef.current.lastKind = item.kind;
    let next = 0;
    try {
      const source = await speakCasterLine({ text: item.text, mode: item.mode });
      statsRef.current.lastSource = source;
      if (source === "cancelled") setSource((prev) => prev);
      else setSource(source);
      if (source === "error") statsRef.current.errors += 1;
      else if (source !== "cancelled") statsRef.current.spoken += 1;
    } catch {
      statsRef.current.errors += 1;
      setSource("error");
    } finally {
      busyRef.current = false;
      setSpeaking(false);
      if (queueRef.current.length && modeRef.current !== "off") next = setTimeout(() => pumpRef.current?.(), GAP_MS);
    }
    return () => clearTimeout(next);
  }, []);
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
    const text = buildCasterLine(kind, data, currentMode === "en" ? "en" : "ko", now + Math.floor(Math.random() * 13));
    if (!text) return false;
    if (!opts.force && lastTextRef.current.text === text && now - lastTextRef.current.at < SAME_TEXT_MS) {
      statsRef.current.skipped += 1;
      return false;
    }
    // 목소리가 겹치지 않게 — 대기 1건까지만. 중요한 순간은 대기 중인 멘트를 밀어낸다.
    if (queueRef.current.length >= MAX_QUEUE) {
      if (PRIORITY.has(kind)) queueRef.current = queueRef.current.slice(-1);
      else {
        statsRef.current.skipped += 1;
        return false;
      }
    }
    cooldownRef.current[kind] = now;
    lastTextRef.current = { text, at: now };
    queueRef.current.push({ text, mode: currentMode, kind });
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
      setSource("");
      firstModeRef.current = false;
      return;
    }
    // 새로고침으로 저장된 모드가 되살아난 경우엔 인사말을 내지 않는다
    //  (사용자 클릭 없이 시작된 발화는 브라우저가 막는다 — 첫 클릭 뒤부터 정상 발화)
    if (firstModeRef.current) {
      firstModeRef.current = false;
      return;
    }
    // 켠 직후 한 줄 — 오디오 잠금 해제도 이 클릭 안에서 이미 끝났다.
    setCaption("");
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
      if (activeDoor && activeKind === "boss" && before.activeDoor !== activeDoor) enqueue("boss", { name });
      if (lastDoorKind === "boss" && lastDoorId && before.lastDoorId !== lastDoorId) enqueue("bossCleared", { name });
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
      if (overtook) enqueue("lead", { name: leaderRow.name || "선수", doors });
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
    const status = String(m.status || "");
    const red = Number(m.red) || 0;
    const blue = Number(m.blue) || 0;
    const started = status === "live";
    if (started && det.matchStatus !== "live") enqueue("matchStart", {});
    const side = red === blue ? "" : red > blue ? "red" : "blue";
    const team = side === "red" ? m.redTeam || "RED" : side === "blue" ? m.blueTeam || "BLUE" : "";
    if (started && side && det.matchSide && side !== det.matchSide) enqueue("matchLead", { team, red, blue });
    if (started && side) det.matchSide = side;
    if (status === "finished" && det.matchStatus !== "finished") {
      const winner = m.winner || (red === blue ? "" : red > blue ? m.redTeam || "RED" : m.blueTeam || "BLUE");
      if (winner) enqueue("victory", { team: winner, red, blue });
    }
    det.matchStatus = status || det.matchStatus;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effectiveMatch?.status, effectiveMatch?.red, effectiveMatch?.blue, effectiveMatch?.winner, enqueue]);

  /* --------------------------- 자막 자동 지움 --------------------------- */

  useEffect(() => {
    if (!caption) return undefined;
    const timer = setTimeout(() => setCaption(""), 9000);
    return () => clearTimeout(timer);
  }, [caption]);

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
      state: () => ({
        mode: modeRef.current,
        speaking: busyRef.current,
        queued: queueRef.current.map((item) => item.text),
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
      }),
    };
    window.__casterTest = api;
    return () => {
      if (window.__casterTest === api) delete window.__casterTest;
    };
  }, [debug, emit, roomKey, caption]);

  return { caption, speaking, emit, source, errors: statsRef.current.errors };
}
