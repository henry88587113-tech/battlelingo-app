// ================================================================
// AI 캐스터 — LLM 중계 멘트 생성 (younggo-voice-api /api/tutor)
// ----------------------------------------------------------------
//  · 내장 템플릿(casterLines.js)은 "정해진 문장"이라 숫자·흐름이 고정이다.
//    여기서는 지금 경기 상황(팀 점수·점수 차·역전·콤보·남은 문·추격)을
//    JSON 으로 서버에 보내 **실제 해설위원처럼 상황을 읽는 1~2문장**을 받는다.
//  · 무료 트랙(tier: free)만 쓴다. 비용 0원, 브라우저에 키 없음.
//  · 방송이 절대 멈추지 않게:
//      ① 호출은 20~25초에 한 번(역전·보스 문·완주 같은 주요 순간만 더 자주)
//      ② 응답이 늦으면 LLM_SOFT_WAIT_MS 안에서 포기 → 호출한 쪽이 내장 템플릿으로 0ms 폴백
//      ③ 429·타임아웃·네트워크 오류·빈 응답은 모두 "" 반환(던지지 않는다)
//      ④ 시간당 호출 상한(LLM_HOURLY_CAP)으로 무료 한도 소진 방지
//  · 주소에 ?casterllm=0 을 붙이면 LLM 없이 내장 템플릿만 쓴다(즉시 되돌리기 스위치).
// ================================================================

import { ESCAPE_DOORS } from "@/lib/escapeRoom";

export const CASTER_LLM_URL = "https://younggo-voice-api.vercel.app/api/tutor";

/** 응답을 이만큼 기다린다 — 넘으면 포기하고 템플릿 멘트로 간다 */
export const LLM_SOFT_WAIT_MS = 6500;
/** 일반 순간: 이 간격 안에서는 LLM 을 다시 부르지 않는다 */
const NORMAL_GAP_MS = 22000;
/** 주요 순간(역전·보스 문·완주·승리): 더 자주 불러도 된다 */
const PRIORITY_GAP_MS = 7000;
/** 시간당 호출 상한 — 무료 일일 한도를 방송 한 번이 다 먹지 않게 */
const LLM_HOURLY_CAP = 80;
/** 같은 방송에서 이만큼 지나면 시간당 카운터를 새로 센다 */
const HOUR_MS = 60 * 60 * 1000;

const PRIORITY_KINDS = new Set(["win", "victory", "lead", "boss", "bossCleared", "matchLead"]);

/** LLM 에 맡기지 않는 멘트 — 인사는 고정 문장이 더 정확하다 */
const NO_LLM_KINDS = new Set(["hello"]);

const gate = { lastAt: 0, hourStart: 0, count: 0 };

function llmDisabled() {
  if (typeof window === "undefined") return true;
  try {
    const flag = new URLSearchParams(window.location.search).get("casterllm");
    if (flag === "0" || flag === "off" || flag === "false") return true;
  } catch {
    /* 검색어를 못 읽어도 LLM 은 그대로 쓴다 */
  }
  return false;
}

/** 지금 이 순간에 LLM 을 불러도 되는가 — 간격·시간당 상한 */
export function canUseCasterLlm(kind) {
  if (llmDisabled()) return false;
  if (NO_LLM_KINDS.has(kind)) return false;
  const now = Date.now();
  if (!gate.hourStart || now - gate.hourStart > HOUR_MS) {
    gate.hourStart = now;
    gate.count = 0;
  }
  if (gate.count >= LLM_HOURLY_CAP) return false;
  const gap = PRIORITY_KINDS.has(kind) ? PRIORITY_GAP_MS : NORMAL_GAP_MS;
  return now - (gate.lastAt || 0) >= gap;
}

/** 실제로 호출을 보낸 직후에 부른다 — 간격·상한 카운터 갱신 */
function markCasterLlmCall() {
  const now = Date.now();
  if (!gate.hourStart || now - gate.hourStart > HOUR_MS) {
    gate.hourStart = now;
    gate.count = 0;
  }
  gate.lastAt = now;
  gate.count += 1;
}

/* --------------------------- 상황 요약 만들기 --------------------------- */

const num = (value) => (Number.isFinite(Number(value)) ? Number(value) : 0);

/** 순간별로 해설이 꼭 짚어야 하는 것 — LLM 이 두루뭉술하게 넘어가지 않게 */
const FOCUS = {
  start: "Open the race: name the leader and the doors ahead (if all_at_start, say the players are level on the start line — no leader yet).",
  lead: "Say the lead change out loud and the exact door gap.",
  door: "Say who just cleared a door, how many doors they have now, and how many are left (call a door '문', never '방').",
  boss: "Say who reached the boss door and how many doors are left.",
  bossCleared: "Say the boss door is broken and the escape is close.",
  lock: "Say the 5-second lockout and what it costs right now.",
  win: "Announce the winner and say the finish time exactly as it appears in time.",
  escape: "Announce the escape and the finish time.",
  matchStart: "Open the match and name both teams.",
  matchLead: "Say which team leads, the score, the gap, and whether it is a comeback.",
  victory: "Announce the winning team and the final score.",
};

/** "1분 48초" / "1 minute 48 seconds" */
function speakMs(ms, language) {
  const total = Math.max(0, Math.round(num(ms) / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return language === "en"
    ? `${m ? `${m} minute${m === 1 ? "" : "s"} ` : ""}${s} second${s === 1 ? "" : "s"}`
    : `${m ? `${m}분 ` : ""}${s}초`;
}

/**
 * 경기 데이터를 LLM 이 읽을 짧은 JSON 으로 바꾼다.
 * 숫자는 전부 실제 값 — LLM 이 지어내지 않도록 없는 값은 넣지 않는다.
 */
export function buildCasterSituation({ kind = "", data = {}, rows = [], match = null, language = "en" } = {}) {
  const s = { event: kind };
  const list = (rows || []).filter(Boolean);
  const teamRoom = list.some((row) => row.team === "blue" || row.team === "red");

  if (list.length) {
    const players = list
      .map((row) => ({
        name: String(row.name || "PLAYER"),
        team: row.team ? String(row.team) : "",
        doors: Math.min(ESCAPE_DOORS, num(row.doors)),
        doors_left: Math.max(0, ESCAPE_DOORS - Math.min(ESCAPE_DOORS, num(row.doors))),
        misses: num(row.penalties),
        escaped: row.escapedMs != null ? speakMs(row.escapedMs, language) : "",
        at_boss_door: row.activeKind === "boss" || row.lastDoorKind === "boss",
      }))
      .sort((a, b) => b.doors - a.doors || a.misses - b.misses)
      .slice(0, 4);
    s.race = { doors_total: ESCAPE_DOORS, players };
    if (players.length && !players.some((row) => row.doors > 0)) {
      // 아직 아무도 문을 열지 않았다 — '선두'를 지어내지 않는다(6명이 같은 줄에 서 있는 상태).
      s.race.all_at_start = true;
      s.race.escaped_count = list.filter((row) => row.escapedMs != null).length;
      s.race.runners = list.filter((row) => row.escapedMs == null).length;
    } else if (players.length) {
      s.race.leader = players[0].name;
      s.race.leader_doors = players[0].doors;
      s.race.leader_doors_left = players[0].doors_left;
      if (players[1]) {
        s.race.chaser = players[1].name;
        s.race.chase_gap_doors = Math.max(0, players[0].doors - players[1].doors);
      }
      s.race.escaped_count = list.filter((row) => row.escapedMs != null).length;
      s.race.runners = list.filter((row) => row.escapedMs == null).length;
    }
    if (teamRoom) {
      const sum = (side) => list.filter((row) => row.team === side).reduce((acc, row) => acc + Math.min(ESCAPE_DOORS, num(row.doors)), 0);
      const blue = sum("blue");
      const red = sum("red");
      s.teams = { blue_doors: blue, red_doors: red, leader: blue === red ? "" : blue > red ? "BLUE" : "RED", gap_doors: Math.abs(blue - red) };
    }
  }

  if (match && !list.length) {
    const red = num(match.red);
    const blue = num(match.blue);
    s.match = {
      red_team: String(match.redTeam || "RED"),
      blue_team: String(match.blueTeam || "BLUE"),
      red_score: red,
      blue_score: blue,
      leader: red === blue ? "" : red > blue ? String(match.redTeam || "RED") : String(match.blueTeam || "BLUE"),
      gap: Math.abs(red - blue),
      tied: red === blue,
    };
    if (match.prev) {
      const pr = num(match.prev.red);
      const pb = num(match.prev.blue);
      if (Math.abs(pr - pb) > Math.abs(red - blue) || (pr !== pb && red === blue)) s.match.comeback = true;
      if (match.prev.leader && s.match.leader && match.prev.leader !== s.match.leader) s.match.lead_changed = true;
    }
    if (num(match.combo) >= 3) {
      s.match.combo = num(match.combo);
      if (match.comboName) s.match.combo_by = String(match.comboName);
      if (match.comboTeam) s.match.combo_team = String(match.comboTeam);
    }
    if (typeof match.clockS === "number") s.match.clock = speakMs(match.clockS * 1000, language);
    // #9: 결승 경기면 LLM 해설도 "결승 중계 · 최종 우승"을 분명히 말한다.
    if (match.isFinal) s.match.is_final = true;
    if (match.roundLabel) s.match.stage = String(match.roundLabel);
    if (match.stageKey) s.match.stage_key = String(match.stageKey);
    if (match.matchKey) s.match.match_key = String(match.matchKey);
  }

  if (data?.name) s.player = String(data.name);
  if (data?.doors != null) s.player_doors = num(data.doors);
  if (data?.left != null) s.player_doors_left = num(data.left);
  if (data?.team) s.player_team = String(data.team);
  if (kind === "win" || kind === "escape") {
    if (data?.timeMs != null) s.time = speakMs(data.timeMs, language);
  }
  if (kind === "victory") {
    if (data?.team) s.winner = String(data.team);
    if (data?.red != null && data?.blue != null) s.final = { red: num(data.red), blue: num(data.blue) };
  }
  if (kind === "start" && data?.count) s.player_count = num(data.count);
  if (data?.lastLine) s.last_line = String(data.lastLine);
  const isFinal = Boolean(data?.final) || (match && match.isFinal === true);
  if (isFinal) s.is_final = true;
  if (data?.stage) s.stage = String(data.stage);
  if (FOCUS[kind]) s.focus = FOCUS[kind];
  if (isFinal && kind === "matchStart") {
    s.focus =
      language === "en"
        ? "This is the GRAND FINAL broadcast — say 'grand final' explicitly, then open the match and name both teams."
        : "이것은 결승 중계입니다 — '결승 중계/결승전'을 분명히 말하고 양 팀 이름과 함께 경기 시작을 알리세요.";
  }
  if (isFinal && kind === "victory") {
    s.focus =
      language === "en"
        ? "This is the GRAND FINAL — celebrate the CHAMPIONS (overall winner) explicitly with the final score."
        : "이것은 결승 중계입니다 — 우승 팀을 '최종 우승'으로 축하하며 최종 스코어를 말하세요.";
  }
  return s;
}

/* ------------------------------ 지시문 ------------------------------ */

const SYS_EN =
  "You are the live English play-by-play caster for BattleLingo, an online language-battle championship. " +
  "You get the current game state as JSON and call the action like a top esports/sports caster: urgent, fun, specific. " +
  'Reply with ONE JSON object only: {"line": "..."}. ' +
  '"line" = 1-2 short spoken sentences, at most 26 words, in English. ' +
  "Use ONLY the numbers and names in the JSON (scores, gap, doors left, chase gap, combo, finish time). " +
  "Name who is ahead and who is chasing; if it is a comeback or a lead change, say it out loud. " +
  "Write numbers the way a person speaks them (\"four to two\", not \"4-2\"). " +
  "Never invent players, times, or scores that are not in the JSON. " +
  'If the JSON has "focus", do exactly that. If it has a finish "time", say it. ' +
  'If "last_line" is given, do not repeat it. No markdown, no emoji, no extra keys.';

const SYS_KO =
  "너는 배틀링고 언어 배틀 대회의 실시간 한국어 스포츠 캐스터다. " +
  "경기 상황을 JSON으로 받아 최고의 해설위원처럼 열정적이고 구체적으로 중계한다. " +
  'JSON 객체 하나만 출력한다: {"line": "..."}. ' +
  '"line" 은 1~2문장, 80자 이내의 자연스러운 한국어 해설. ' +
  "JSON에 있는 숫자와 이름만 사용한다(점수, 점수 차, 남은 문, 추격 차이, 콤보, 완주 기록). " +
  // 방탈출의 door 는 '방'이 아니라 '문'이다 — 해설이 "방 1개를 열었고"처럼 어색해지지 않게 못 박는다.
  "문항의 '문(door)'은 반드시 '문'이라고 말한다('방'이나 '룸'이라고 하지 않는다). " +
  "누가 앞서고 누가 쫓는지 말하고, 역전이나 동점이면 반드시 소리 내어 말한다. " +
  "없는 선수·기록·점수를 지어내지 않는다. " +
  'JSON에 "focus"가 있으면 그것을 반드시 말하고, 완주 "time"이 있으면 그 기록을 읽어 준다. ' +
  '"last_line" 이 있으면 같은 문장을 반복하지 않는다. 마크다운·이모지·다른 키 금지.';

function systemPrompt(language) {
  return language === "ko" ? SYS_KO : SYS_EN;
}

/* ---------------------------- 응답 정리 ---------------------------- */

const PUNCT_FIX = [
  [/[\u2018\u2019\u201B]/g, "'"],
  [/[\u201C\u201D\u201F]/g, '"'],
  [/[\u2010\u2011\u2012\u2013\u2014\u2015]/g, "-"],
  [/\u2026/g, "..."],
  [/[\u00A0\u2007\u202F]/g, " "],
];

/** LLM 문장을 자막·TTS에 바로 쓸 수 있게 다듬는다 */
export function cleanCasterLine(raw, language = "en") {
  let text = String(raw || "");
  PUNCT_FIX.forEach(([re, to]) => {
    text = text.replace(re, to);
  });
  text = text
    .replace(/```[a-z]*|```/gi, " ")
    .replace(/[*_#`]+/g, " ")
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  text = text.replace(/^["'“”\s]+|["'“”\s]+$/g, "").trim();
  // 문장 2개까지만 — 3문장이 오면 방송이 늘어진다
  const sentences = text.match(/[^.!?]+[.!?]+["']?|[^.!?]+$/g) || [text];
  if (sentences.length > 2) text = sentences.slice(0, 2).join(" ").trim();
  const limit = language === "ko" ? 170 : 240;
  if (text.length > limit) {
    const cut = text.slice(0, limit);
    const end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("! "), cut.lastIndexOf("? "), cut.lastIndexOf("다. "));
    text = (end > limit * 0.5 ? cut.slice(0, end + 1) : cut).trim();
  }
  return text;
}

function lineOf(payload) {
  const data = payload?.data && typeof payload.data === "object" ? payload.data : {};
  return (
    data.line ||
    data.caster ||
    data.commentary ||
    data.reply ||
    data.text ||
    payload?.reply ||
    ""
  );
}

/* ----------------------------- 호출 ----------------------------- */

/**
 * 지금 상황을 LLM 에 보내 중계 멘트 한 줄을 받는다.
 * 실패·지연·상한 초과는 모두 "" → 부른 쪽이 내장 템플릿으로 폴백한다.
 * @returns {Promise<string>}
 */
export async function requestCasterLine({ kind = "", data = {}, rows = [], match = null, language = "en", timeoutMs = LLM_SOFT_WAIT_MS } = {}) {
  if (typeof fetch !== "function") return "";
  if (!canUseCasterLlm(kind)) return "";
  const lang = language === "ko" ? "ko" : "en";
  const situation = buildCasterSituation({ kind, data, rows, match, language: lang });
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.max(1500, timeoutMs));
  markCasterLlmCall();
  try {
    const res = await fetch(CASTER_LLM_URL, {
      method: "POST",
      mode: "cors",
      signal: controller.signal,
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        site: "younggo",
        tier: "free",
        lang,
        outputMode: "raw",
        maxTokens: 160,
        temperature: 0.95,
        systemPrompt: systemPrompt(lang),
        messages: [{ role: "user", content: JSON.stringify(situation) }],
      }),
    });
    if (!res.ok) return "";
    const payload = await res.json();
    if (!payload || payload.ok === false) return "";
    return cleanCasterLine(lineOf(payload), lang);
  } catch {
    return "";
  } finally {
    clearTimeout(timer);
  }
}

/** 검증·진단용 — 지금까지 몇 번 불렀는지 */
export function casterLlmStats() {
  return { ...gate, cap: LLM_HOURLY_CAP, disabled: llmDisabled() };
}
