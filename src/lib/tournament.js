import { normalizeCountry } from "./countries.js";

export const STAGE_META = {
  ENTRY: { ko: "참가 신청", en: "ENTRY", short: "신청" },
  QUALIFIER: { ko: "예선", en: "QUALIFIER", short: "예선" },
  TOP100: { ko: "TOP100", en: "TOP 100", short: "100" },
  TOP32: { ko: "TOP32", en: "TOP 32", short: "32" },
  GROUP: { ko: "조별리그", en: "GROUP", short: "조" },
  R64: { ko: "64강", en: "R64", short: "64" },
  R32: { ko: "32강", en: "R32", short: "32" },
  R16: { ko: "16강", en: "R16", short: "16" },
  QF: { ko: "8강", en: "QF", short: "8" },
  SF: { ko: "4강", en: "SF", short: "4" },
  FINAL: { ko: "결승", en: "FINAL", short: "결" },
};

export const STAGE_STATUS = {
  LOCKED: { label: "잠김", tone: "border-white/10 bg-white/[0.03] text-slate-500" },
  OPEN: { label: "오픈", tone: "border-cyan-400/40 bg-cyan-400/10 text-cyan-200" },
  IN_PROGRESS: { label: "진행 중", tone: "border-amber-400/40 bg-amber-400/10 text-amber-200" },
  PROVISIONAL: { label: "가결과", tone: "border-violet-400/40 bg-violet-400/10 text-violet-200" },
  CONFIRMED: { label: "확정", tone: "border-emerald-400/40 bg-emerald-400/10 text-emerald-200" },
};

// ── 2026-12-25 (N7): 대회 상세 페이지의 라운드 상태는 '시각 추정'이 아니라
//    실제 BracketMatch.status 에서 정한다. (8강 QF-1 을 막 마친 23:15 에 "8강 시작 전·
//    16강 시작 미정"으로 보이던 문제)
//  · 3·4위전(SF3-1)은 결승 진출과 무관하므로 진행 상태에서 뺀다.
//  · state: "live"(경기 중) | "running"(일부 종료·나머지 대기) | "upcoming"(시작 전) | "done"(모든 라운드 종료)
export const BRACKET_STAGE_ORDER = ["R64", "R32", "R16", "QF", "SF", "FINAL"];
export function bracketRoundStatus(matches = [], stages = []) {
  const rows = (matches || []).filter(
    (m) => m && m.match_key && String(m.match_key) !== "SF3-1" && String(m.stage_key || "") !== "QUALIFIER" && !/^SF3/i.test(String(m.match_key)),
  );
  if (!rows.length) return null;
  const keys = BRACKET_STAGE_ORDER.filter((key) => rows.some((m) => String(m.stage_key || "") === key));
  if (!keys.length) return null;
  const settled = (m) => ["finished", "void", "bye"].includes(String(m.status || ""));
  const live = (m) => ["live"].includes(String(m.status || ""));
  const summaryOf = (key) => {
    const list = rows.filter((m) => String(m.stage_key || "") === key);
    return {
      key,
      label: STAGE_META[key]?.ko || key,
      total: list.length,
      done: list.filter(settled).length,
      live: list.filter(live).length,
      started: list.some((m) => settled(m) || live(m) || m.room_id || ["ready", "live"].includes(String(m.status || ""))),
    };
  };
  const current = keys.map(summaryOf).find((s) => s.done < s.total) || null;
  if (!current) {
    const last = summaryOf(keys[keys.length - 1]);
    return { ...last, state: "done", text: `${last.label} 종료`, next: null };
  }
  const index = keys.indexOf(current.key);
  const nextKey = keys[index + 1] || "";
  const next = nextKey ? summaryOf(nextKey) : null;
  const state = current.live > 0 || current.started ? "running" : "upcoming";
  let text;
  if (state === "upcoming") text = `${current.label} 시작 전`;
  else if (next && current.done > 0 && current.done < current.total) text = `${current.label} 진행 중 (${current.done}/${current.total})`;
  else text = `${current.label} 진행 중`;
  return { ...current, state, text, next };
}

export const ENTRY_STATUS = {
  PENDING: { label: "인증 대기", tone: "border-slate-500/40 bg-slate-500/10 text-slate-300" },
  VERIFIED: { label: "인증 완료", tone: "border-cyan-400/40 bg-cyan-400/10 text-cyan-200" },
  APPROVED: { label: "승인", tone: "border-emerald-400/40 bg-emerald-400/10 text-emerald-200" },
  REVIEW: { label: "검토 중", tone: "border-amber-400/40 bg-amber-400/10 text-amber-200" },
  REJECTED: { label: "반려", tone: "border-rose-400/40 bg-rose-500/10 text-rose-200" },
  DISQUALIFIED: { label: "실격", tone: "border-rose-400/40 bg-rose-500/10 text-rose-200" },
};

export const AGE_BANDS = [
  { value: "teens", label: "10대" },
  { value: "20s", label: "20대" },
  { value: "30s", label: "30대" },
  { value: "40s", label: "40대" },
  { value: "50s_plus", label: "50대 이상" },
];

export const AGE_LABELS = Object.fromEntries(AGE_BANDS.map((band) => [band.value, band.label]));

const KST = "Asia/Seoul";

export function formatKst(value) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return `${new Intl.DateTimeFormat("ko-KR", {
    timeZone: KST,
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date)} KST`;
}

export function formatLocal(value) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return new Intl.DateTimeFormat(undefined, {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function formatSlot(value) {
  return `${formatKst(value)} · ${formatLocal(value)}`;
}

export function formatBoth(value) {
  if (!value) return "-";
  return `${formatKst(value)} (${formatLocal(value)})`;
}

export function countdownText(target, now) {
  if (!target) return "";
  const diff = new Date(target).getTime() - now;
  if (Number.isNaN(diff)) return "";
  if (diff <= 0) return "마감";
  const totalMinutes = Math.floor(diff / 60000);
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;
  if (days > 0) return `${days}일 ${hours}시간 남음`;
  if (hours > 0) return `${hours}시간 ${minutes}분 남음`;
  return `${Math.max(1, minutes)}분 남음`;
}

// 단계 open_at 날짜로 "1일차 / 2일차 / 3일차"를 계산한다(운영진이 입력한 일시 기준).
const KST_DAY = new Intl.DateTimeFormat("en-CA", { timeZone: KST, year: "numeric", month: "2-digit", day: "2-digit" });

export function stageDayLabels(stages = []) {
  const days = [];
  (stages || []).forEach((stage) => {
    const ms = Date.parse(stage?.open_at || "");
    if (!Number.isFinite(ms)) return;
    const day = KST_DAY.format(new Date(ms));
    if (!days.includes(day)) days.push(day);
  });
  const sorted = [...days].sort();
  return (stage) => {
    const ms = Date.parse(stage?.open_at || "");
    if (!Number.isFinite(ms)) return "";
    const index = sorted.indexOf(KST_DAY.format(new Date(ms)));
    return index >= 0 ? `${index + 1}일차` : "";
  };
}

export function slotOptions(stage, count = 8) {
  const start = stage?.open_at ? new Date(stage.open_at).getTime() : Date.now();
  const close = stage?.close_at ? new Date(stage.close_at).getTime() : start + 3 * 86400000;
  const span = Math.max(3600000, close - start);
  const step = span / (count + 1);
  return Array.from({ length: count }, (_, index) => new Date(start + step * (index + 1)).toISOString());
}

export function groupLetter(index) {
  return String.fromCharCode(65 + index);
}// ================================================================
// 1,000명 다국적 대회 시뮬레이션 (예선 → 32강 조별 → 결승)
// ================================================================
// 1,000명 다국적 대회 시뮬레이션 — 시드 하나로 예선 → 32강 조별 → 16강 → 8강 → 4강 → 결승까지
// 전부 결정적으로 다시 계산한다. DB에는 진행 단계(stage)와 단계 시작 시각만 두므로
// 참가자 1,000명·점수·대진표를 저장하지 않아도 되고, 공식 랭킹(GameScore)과도 완전히 분리된다.

// 성헌님 확정 대회 흐름: 1차 예선(1,000→100) → 2차 선발(100→32) → 32강 조별(A~H) → 16강 교차 → 결승
export const SIM_STAGE_ORDER = ["QUALIFIER", "TOP100", "GROUP", "R16", "QF", "SF", "FINAL"];

// 1차 예선 통과 인원 / 2차 선발(32강) 인원
export const SIM_CUT_TOP100 = 100;
export const SIM_CUT_TOP32 = 32;
// 32강 조별리그에 불참한 선수를 대신하는 차순위 인원(2차 선발 33위부터)
export const SIM_RESERVE_COUNT = 8;

export const SIM_STAGE_LABEL = {
  QUALIFIER: "1차 예선",
  TOP100: "2차 선발",
  GROUP: "32강 조별",
  R16: "16강",
  QF: "8강",
  SF: "4강",
  FINAL: "결승",
  DONE: "종료",
};

export const SIM_KNOCKOUT = {
  R16: { label: "16강", matches: 8, next: "QF" },
  QF: { label: "8강", matches: 4, next: "SF" },
  SF: { label: "4강", matches: 2, next: "FINAL" },
  FINAL: { label: "결승", matches: 1, next: "" },
};

export const SIM_RELAY = ["typing", "sentence-order", "fill-blank", "verb-typing", "listening"];
export const SIM_GROUP_LETTERS = ["A", "B", "C", "D", "E", "F", "G", "H"];
// 32강 조별리그에서 재접속 실패(불참)로 부전승 처리되는 경기 — 실제 대회에서도 일어나는 상황을 규칙대로 보여 준다.
//   key: "G-<조>-<경기번호>"  absent: "a" | "b" (불참한 쪽)
export const SIM_WALKOVERS = { "G-F-3": "b" };
export const SIM_MATCH_GAP_MS = 6 * 60 * 1000;
export const SIM_GROUP_GAP_MS = 3 * 60 * 1000;
export const SIM_LEAD_MS = 3 * 60 * 1000;

// ---------------------------------------------------------------- 결정적 난수
export function hash32(text) {
  let h = 2166136261;
  const value = String(text);
  for (let i = 0; i < value.length; i += 1) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function seededRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

// ---------------------------------------------------------------- 국가별 닉네임 풀
// 실제 대회처럼 보이도록 나라별로 흔히 쓰는 이름을 코드와 함께 붙인다. (🇰🇷 민수_KR)
export const SIM_COUNTRIES = [
  { code: "KR", weight: 150, names: ["민수", "지훈", "서연", "하늘", "도윤", "예준", "지우", "수아", "하준", "유나", "태윤", "채원", "시우", "다은", "준서", "소율", "건우", "미나", "현우", "나연", "성민", "지아", "동현", "혜린"] },
  { code: "US", weight: 78, names: ["Alex", "Emma", "Mason", "Olivia", "Ethan", "Ava", "Noah", "Mia", "Lucas", "Zoe", "Ryan", "Chloe", "Jayden", "Grace", "Logan", "Nora"] },
  { code: "JP", weight: 74, names: ["Haruto", "Yui", "Sota", "Aoi", "Ren", "Hina", "Kaito", "Sakura", "Yuto", "Mei", "Riku", "Akari", "Takumi", "Nanami", "Kenta", "Ayaka"] },
  { code: "CN", weight: 66, names: ["Wei", "Mei", "Jun", "Xinyi", "Hao", "Yuting", "Lei", "Jing", "Ming", "Lan", "Tao", "Fang", "Bo", "Qian"] },
  { code: "VN", weight: 64, names: ["Linh", "Minh", "Anh", "Khanh", "Huy", "Thao", "Nam", "Trang", "Duc", "Mai", "Phuc", "Ngan"] },
  { code: "ID", weight: 58, names: ["Rizky", "Putri", "Bayu", "Sari", "Dimas", "Ayu", "Fajar", "Nabila", "Arif", "Dewi", "Yoga", "Intan"] },
  { code: "TH", weight: 48, names: ["Namo", "Ploy", "Kiet", "Fah", "Ton", "Mai", "Bank", "Nan", "Dew", "Ice", "Oat", "Praew"] },
  { code: "PH", weight: 44, names: ["Marco", "Angel", "Jay", "Kyla", "Carlo", "Bea", "Miguel", "Nikki", "Paulo", "Trisha"] },
  { code: "MM", weight: 40, names: ["Kyaw", "Thiri", "Aung", "Su", "Zaw", "Nandar", "Min", "Hnin", "Ko", "Ei", "Tun", "May"] },
  { code: "MY", weight: 32, names: ["Aiman", "Nurul", "Haziq", "Siti", "Firdaus", "Aisyah", "Adib", "Farah"] },
  { code: "MN", weight: 28, names: ["Bat", "Sarnai", "Temujin", "Oyun", "Anu", "Bold", "Nomin", "Erkhem"] },
  { code: "IN", weight: 30, names: ["Aarav", "Diya", "Rohan", "Ananya", "Vikram", "Priya", "Arjun", "Sneha"] },
  { code: "TW", weight: 26, names: ["Yuchen", "Hsin", "Chia", "Weiting", "Pohan", "Meiling"] },
  { code: "UZ", weight: 22, names: ["Aziz", "Nilufar", "Bekzod", "Dilnoza", "Sardor", "Gulnoza"] },
  { code: "KZ", weight: 20, names: ["Arman", "Aigerim", "Daniyar", "Zarina", "Yerlan", "Dana"] },
  { code: "RU", weight: 20, names: ["Ivan", "Anna", "Dmitri", "Sofia", "Pavel", "Elena"] },
  { code: "TR", weight: 18, names: ["Emre", "Zeynep", "Kerem", "Elif", "Burak", "Selin"] },
  { code: "SA", weight: 18, names: ["Omar", "Fatima", "Khalid", "Noor", "Faisal", "Layla"] },
  { code: "EG", weight: 16, names: ["Ahmed", "Mariam", "Youssef", "Salma", "Karim", "Nour"] },
  { code: "FR", weight: 16, names: ["Lucas", "Camille", "Hugo", "Lea", "Louis", "Manon"] },
  { code: "DE", weight: 16, names: ["Leon", "Lena", "Felix", "Mila", "Jonas", "Emma"] },
  { code: "GB", weight: 16, names: ["Oliver", "Sophie", "Harry", "Emily", "Jack", "Freya"] },
  { code: "BR", weight: 16, names: ["Mateus", "Ana", "Gabriel", "Julia", "Rafael", "Beatriz"] },
  { code: "MX", weight: 14, names: ["Diego", "Valeria", "Emiliano", "Camila", "Luis", "Ximena"] },
  { code: "CA", weight: 14, names: ["Liam", "Chloe", "Owen", "Ella", "Noah", "Avery"] },
  { code: "AU", weight: 12, names: ["Jack", "Matilda", "Lachlan", "Sienna", "Harvey", "Ruby"] },
  { code: "ES", weight: 12, names: ["Alvaro", "Lucia", "Pablo", "Marta", "Javier", "Elena"] },
  { code: "NP", weight: 12, names: ["Aayush", "Srijana", "Bikash", "Pooja", "Sujan", "Anisha"] },
  { code: "KH", weight: 10, names: ["Sokha", "Dara", "Vichea", "Sreyneang", "Rithy", "Bopha"] },
  { code: "LA", weight: 10, names: ["Khamla", "Noy", "Somchai", "Vanh", "Khamphanh", "Bounmy"] },
  { code: "NG", weight: 10, names: ["Chidi", "Amara", "Tunde", "Ngozi", "Emeka", "Zainab"] },
  { code: "HK", weight: 8, names: ["Ka", "Wing", "Ho", "Sze", "Chun", "Yan"] },
];

const TOTAL_WEIGHT = SIM_COUNTRIES.reduce((sum, country) => sum + country.weight, 0);

function pickCountry(roll) {
  let cursor = roll * TOTAL_WEIGHT;
  for (const country of SIM_COUNTRIES) {
    cursor -= country.weight;
    if (cursor <= 0) return country;
  }
  return SIM_COUNTRIES[0];
}

function makeNickname(country, name, used) {
  const base = `${name}_${country.code}`;
  if (!used.has(base)) {
    used.add(base);
    return base;
  }
  for (let n = 2; n < 60; n += 1) {
    const next = `${name}${n}_${country.code}`;
    if (!used.has(next)) {
      used.add(next);
      return next;
    }
  }
  const fallback = `${name}${used.size}_${country.code}`;
  used.add(fallback);
  return fallback;
}

function skillOf(roll) {
  // 대부분 40~80% 구간에 몰리고 상위권이 얇게 형성되는 분포.
  return clamp(0.36 + 0.6 * Math.pow(roll, 0.82), 0.3, 0.99);
}

function scoresOf(skill, rng) {
  const scores = SIM_RELAY.map(() => clamp(Math.round(100 * (skill + (rng() - 0.5) * 0.2)), 0, 100));
  const total = scores.reduce((sum, value) => sum + value, 0);
  const accuracy = clamp(Math.round(skill * 100 + (rng() - 0.5) * 6), 0, 100);
  const durationMs = Math.round(24000 + (1 - skill) * 68000 + rng() * 9000);
  return { scores, total, accuracy, durationMs };
}
// ---------------------------------------------------------------- 참가자 생성
// Tournament 엔티티 행(pipeline "sim")을 시뮬레이션 리그 모양으로 읽는다.
export function simLeagueOf(record) {
  if (!record) return null;
  const games = Array.isArray(record.relay_games) && record.relay_games.filter(Boolean).length === SIM_RELAY.length
    ? record.relay_games.filter(Boolean)
    : SIM_RELAY;
  return {
    ...record,
    seed: Number(record.sim_seed) || 1,
    stage: record.sim_stage || "QUALIFIER",
    stage_times: record.sim_stage_times || {},
    mode: record.mode === "3v3" ? "team3" : "solo",
    player_count: Number(record.sim_players) || 1000,
    owner_name: record.sim_owner_name || "",
    owner_country: record.sim_owner_country || "KR",
    owner_email: record.sim_owner_email || "",
    games,
  };
}

export function simPlayerCount(league) {
  const teamMode = league?.mode === "team3" || league?.mode === "3v3";
  const base = Number(league?.player_count || league?.sim_players) || 1000;
  if (!teamMode) return base;
  const teams = Math.max(1, Math.floor(base / 3));
  return teams * 3;
}

function buildParticipants(league) {
  const seed = Number(league?.seed) || 1;
  const teamMode = league?.mode === "team3";
  const count = simPlayerCount(league);
  const used = new Set();
  const ownerName = String(league?.owner_name || "").trim();
  const ownerCountry = normalizeCountry(league?.owner_country);
  const list = [];

  for (let index = 0; index < count; index += 1) {
    const rng = seededRandom(hash32(`${seed}:player:${index}`));
    const country = pickCountry(rng());
    const name = country.names[Math.floor(rng() * country.names.length) % country.names.length];
    let nickname = makeNickname(country, name, used);
    let countryCode = country.code;
    let skill = skillOf(rng());
    if (index === 0 && ownerName) {
      nickname = used.has(ownerName) ? `${ownerName}_OWN` : ownerName;
      used.add(nickname);
      countryCode = ownerCountry;
      skill = 0.9 + rng() * 0.07;
    }
    const stats = scoresOf(skill, rng);
    list.push({
      index,
      id: `P${String(index + 1).padStart(4, "0")}`,
      nickname,
      country: countryCode,
      owner: index === 0 && Boolean(ownerName),
      skill,
      ...stats,
    });
  }
  if (!teamMode) return list;

  const teams = [];
  for (let i = 0; i < list.length; i += 3) {
    const players = list.slice(i, i + 3);
    if (!players.length) break;
    const captain = players.reduce((best, player) => (player.skill > best.skill ? player : best), players[0]);
    const total = players.reduce((sum, player) => sum + player.total, 0);
    const accuracy = Math.round(players.reduce((sum, player) => sum + player.accuracy, 0) / players.length);
    const durationMs = Math.round(players.reduce((sum, player) => sum + player.durationMs, 0) / players.length);
    teams.push({
      index: teams.length,
      id: `T${String(teams.length + 1).padStart(3, "0")}`,
      nickname: `팀 ${captain.nickname}`,
      country: captain.country,
      team: true,
      owner: players.some((player) => player.owner),
      players: players.map((player) => ({ nickname: player.nickname, country: player.country })),
      skill: captain.skill,
      scores: players.reduce((acc, player) => acc.map((value, i) => value + player.scores[i]), [0, 0, 0, 0, 0]),
      total,
      accuracy,
      durationMs,
    });
  }
  return teams;
}

// 동점 컷오프 규칙(성헌님 확정): 점수 우선 → 소요 시간이 빠른 순 → 정확도 → 닉네임.
export function rankEntrants(entrants) {
  return [...entrants]
    .sort(
      (a, b) =>
        b.total - a.total ||
        a.durationMs - b.durationMs ||
        b.accuracy - a.accuracy ||
        a.nickname.localeCompare(b.nickname),
    )
    .map((entrant, index) => ({ ...entrant, rank: index + 1 }));
}

// 2차 선발(100명 기록전) — 예선과 같은 5종목을 한 번 더 치르고 점수·시간을 새로 낸다.
// 예선 점수를 그대로 쓰지 않고 다시 계산해야 "2차 선발"이 실제 대회처럼 보인다(결정적 시드).
export function simSecondScores(entrant, seed) {
  const rng = seededRandom(hash32(`${seed}:second:${entrant.id}`));
  const scores = SIM_RELAY.map(() => clamp(Math.round(100 * (entrant.skill + (rng() - 0.5) * 0.24)), 0, 100));
  const total = scores.reduce((sum, value) => sum + value, 0);
  const accuracy = clamp(Math.round(entrant.skill * 100 + (rng() - 0.5) * 5), 0, 100);
  const durationMs = Math.round(21000 + (1 - entrant.skill) * 60000 + rng() * 8000);
  return { secondScores: scores, secondTotal: total, secondAccuracy: accuracy, secondDurationMs: durationMs };
}

// ---------------------------------------------------------------- 경기 점수
function splitScore(total, parts) {
  if (parts <= 1) return [total];
  const each = Math.floor(total / parts);
  const out = Array.from({ length: parts }, () => each);
  out[0] += total - each * parts;
  return out;
}

export function simMatchResult(seed, matchKey, a, b) {
  const rng = seededRandom(hash32(`${seed}:match:${matchKey}`));
  const rounds = SIM_RELAY.map(() => {
    const scoreA = clamp(Math.round(a.skill * 40 + (rng() - 0.5) * 14), 4, 40);
    const scoreB = clamp(Math.round(b.skill * 40 + (rng() - 0.5) * 14), 4, 40);
    return { a: scoreA, b: scoreB };
  });
  let totalA = rounds.reduce((sum, round) => sum + round.a, 0);
  let totalB = rounds.reduce((sum, round) => sum + round.b, 0);
  if (totalA === totalB) {
    // 동점이면 완료 시간이 빠른 쪽 — 그래도 같으면 시드로 결정한다.
    if (rng() < 0.5) {
      totalA += 1;
      rounds[rounds.length - 1].a += 1;
    } else {
      totalB += 1;
      rounds[rounds.length - 1].b += 1;
    }
  }
  const elapsedA = Math.round((1 - a.skill) * 62000 + rng() * 7000);
  const elapsedB = Math.round((1 - b.skill) * 62000 + rng() * 7000);
  return {
    rounds,
    totalA,
    totalB,
    elapsedA,
    elapsedB,
    winnerSide: totalA > totalB ? "a" : "b",
    winner: totalA > totalB ? a.nickname : b.nickname,
    winnerEntrant: totalA > totalB ? a : b,
  };
}

function groupMatchesOf(seed, groups, stageTimes, revealed) {
  const base = Number.isFinite(Date.parse(stageTimes?.GROUP || ""))
    ? Date.parse(stageTimes.GROUP) + SIM_LEAD_MS
    : 0;
  const rows = [];
  let order = 0;
  groups.forEach((group) => {
    const [s1, s2, s3, s4] = group.rows;
    if (!s1 || !s2 || !s3 || !s4) return;
    const pairs = [
      [s1, s2],
      [s3, s4],
      [s1, s3],
      [s4, s2],
      [s1, s4],
      [s2, s3],
    ];
    pairs.forEach(([a, b], index) => {
      const key = `G-${group.letter}-${index + 1}`;
      const absent = SIM_WALKOVERS[key];
      if (absent) {
        // 불참(재접속 실패) → 상대 부전승 3-0. 경기 점수는 0점 처리하되 표에는 승/패로 남긴다.
        const winnerSide = absent === "a" ? "b" : "a";
        const rounds = SIM_RELAY.map(() => ({ a: 0, b: 0 }));
        rows.push({
          key,
          stage: "GROUP",
          group: group.letter,
          label: `${group.letter}조 ${index + 1}경기`,
          a,
          b,
          rounds,
          totalA: absent === "a" ? 0 : 15,
          totalB: absent === "b" ? 0 : 15,
          elapsedA: absent === "a" ? 0 : 12000,
          elapsedB: absent === "b" ? 0 : 12000,
          winnerSide,
          winner: winnerSide === "a" ? a.nickname : b.nickname,
          winnerEntrant: winnerSide === "a" ? a : b,
          walkover: true,
          absentSide: absent,
          absentName: absent === "a" ? a.nickname : b.nickname,
          finished: Boolean(revealed),
          scheduled: !revealed,
          scheduledAt: base ? new Date(base + order * SIM_GROUP_GAP_MS).toISOString() : "",
        });
      } else {
        const result = simMatchResult(seed, key, a, b);
        rows.push({
          key,
          stage: "GROUP",
          group: group.letter,
          label: `${group.letter}조 ${index + 1}경기`,
          a,
          b,
          ...result,
          finished: Boolean(revealed),
          scheduled: !revealed,
          scheduledAt: base ? new Date(base + order * SIM_GROUP_GAP_MS).toISOString() : "",
        });
      }
      order += 1;
    });
  });
  return rows;
}

function groupTableOf(group, matches) {
  const table = new Map(
    group.rows.map((row) => [row.id, { entrant: row, wins: 0, losses: 0, points: 0, diff: 0, played: 0 }]),
  );
  matches
    .filter((match) => match.group === group.letter)
    .forEach((match) => {
      const a = table.get(match.a.id);
      const b = table.get(match.b.id);
      if (!a || !b) return;
      a.played += 1;
      b.played += 1;
      a.diff += match.totalA - match.totalB;
      b.diff += match.totalB - match.totalA;
      if (match.winnerSide === "a") {
        a.wins += 1;
        a.points += 3;
        b.losses += 1;
      } else {
        b.wins += 1;
        b.points += 3;
        a.losses += 1;
      }
    });
  return [...table.values()].sort(
    (x, y) =>
      y.points - x.points ||
      y.diff - x.diff ||
      (y.entrant.secondTotal || y.entrant.total) - (x.entrant.secondTotal || x.entrant.total) ||
      x.entrant.nickname.localeCompare(y.entrant.nickname),
  );
}
function knockoutPairs(stage, seeds) {
  if (stage === "R16") {
    // A1-B2, B1-A2, C1-D2, D1-C2, E1-F2, F1-E2, G1-H2, H1-G2
    const pairs = [];
    for (let i = 0; i < SIM_GROUP_LETTERS.length; i += 2) {
      const first = SIM_GROUP_LETTERS[i];
      const second = SIM_GROUP_LETTERS[i + 1];
      pairs.push([{ seed: `${first}1`, slot: seeds?.[`${first}1`] }, { seed: `${second}2`, slot: seeds?.[`${second}2`] }]);
      pairs.push([{ seed: `${second}1`, slot: seeds?.[`${second}1`] }, { seed: `${first}2`, slot: seeds?.[`${first}2`] }]);
    }
    return pairs;
  }
  const previous = stage === "QF" ? "R16" : stage === "SF" ? "QF" : "SF";
  const count = SIM_KNOCKOUT[previous].matches;
  const pairs = [];
  for (let i = 0; i < count; i += 2) {
    pairs.push([
      { from: `${previous}-${i + 1}` },
      { from: `${previous}-${i + 2}` },
    ]);
  }
  return pairs;
}

const KNOCKOUT_ORDER = ["R16", "QF", "SF", "FINAL"];

// ---------------------------------------------------------------- 전체 대진 계산
export function buildSimLeague(record) {
  if (!record) return null;
  const league = record.sim_seed !== undefined || record.pipeline === "sim" ? simLeagueOf(record) : record;
  const seed = Number(league.seed) || 1;
  const stage = league.stage === "DONE" ? "DONE" : SIM_STAGE_ORDER.includes(league.stage) ? league.stage : "QUALIFIER";
  const done = stage === "DONE";
  const stageIndex = done ? SIM_STAGE_ORDER.length : SIM_STAGE_ORDER.indexOf(stage);
  const completed = (key) => stageIndex > SIM_STAGE_ORDER.indexOf(key);
  const stageTimes = league.stage_times || {};
  const teamMode = league.mode === "team3";

  const entrants = rankEntrants(buildParticipants(league));
  // 1차 예선(1,000명) 상위 100명 → 2차 선발 기록전
  const qualifierTop = entrants.slice(0, SIM_CUT_TOP100);
  const secondStandings = rankEntrants(
    qualifierTop.map((entrant) => ({ ...entrant, ...simSecondScores(entrant, seed) })),
  );
  const secondTop = secondStandings.slice(0, SIM_CUT_TOP32);
  const reserves = secondStandings.slice(SIM_CUT_TOP32, SIM_CUT_TOP32 + SIM_RESERVE_COUNT);

  // 32강 불참 → 차순위 승계: 2차 선발 상위 32명 중 불참자 자리에 33위부터 올린다.
  const noShowSlots = secondTop.length >= SIM_CUT_TOP32 ? [11, 26] : [];
  const promotions = [];
  let reserveCursor = 0;
  const qualified = secondTop.map((entrant, index) => {
    if (!noShowSlots.includes(index) || reserveCursor >= reserves.length) return entrant;
    const replacement = reserves[reserveCursor];
    reserveCursor += 1;
    promotions.push({ out: entrant, in: replacement, slot: index + 1 });
    return { ...replacement, promoted: true, replacedRank: index + 1, replacedNickname: entrant.nickname };
  });

  // 32강 조별 자동 배정 — Pot 1~4 스네이크(1~8 → A~H, 9~16 → H~A, ...)
  const groups = SIM_GROUP_LETTERS.map((letter) => ({ letter, rows: [] }));
  qualified.forEach((entrant, index) => {
    const pot = Math.floor(index / 8);
    const position = index % 8;
    const groupIndex = pot % 2 === 0 ? position : 7 - position;
    groups[groupIndex].rows.push(entrant);
  });

  const drawn = stageIndex >= SIM_STAGE_ORDER.indexOf("GROUP");
  const groupMatches = drawn ? groupMatchesOf(seed, groups, stageTimes, completed("GROUP")) : [];
  const groupTables = groups.map((group) => ({
    letter: group.letter,
    rows: drawn
      ? groupTableOf(group, completed("GROUP") ? groupMatches : []).map((row) => ({
          ...row,
          revealed: completed("GROUP"),
        }))
      : group.rows.map((entrant) => ({ entrant, wins: 0, losses: 0, points: 0, diff: 0, played: 0, revealed: false })),
  }));

  // 16강 시드: 각 조 1·2위
  const seeds = {};
  if (completed("GROUP")) {
    groupTables.forEach((table) => {
      if (table.rows[0]) seeds[`${table.letter}1`] = table.rows[0].entrant;
      if (table.rows[1]) seeds[`${table.letter}2`] = table.rows[1].entrant;
    });
  }

  const knockout = [];
  const winnersByStage = {};
  KNOCKOUT_ORDER.forEach((key, order) => {
    const pairs = knockoutPairs(key, seeds);
    const base = Number.isFinite(Date.parse(stageTimes?.[key] || "")) ? Date.parse(stageTimes[key]) + SIM_LEAD_MS : 0;
    const rows = pairs.map(([slotA, slotB], index) => {
      const matchKey = `${key}-${index + 1}`;
      let a = slotA.slot || null;
      let b = slotB.slot || null;
      if (slotA.from) a = winnersByStage[slotA.from] || null;
      if (slotB.from) b = winnersByStage[slotB.from] || null;
      const aLabel = a ? a.nickname : slotA.from ? `${SIM_STAGE_LABEL[slotA.from.split("-")[0]]} ${slotA.from.split("-")[1]} 승자` : seedLabel(slotA.seed);
      const bLabel = b ? b.nickname : slotB.from ? `${SIM_STAGE_LABEL[slotB.from.split("-")[0]]} ${slotB.from.split("-")[1]} 승자` : seedLabel(slotB.seed);
      const result = a && b ? simMatchResult(seed, matchKey, a, b) : null;
      const finished = Boolean(result) && completed(key);
      // 이전 라운드가 실제로 끝났을 때만 승자를 다음 슬롯에 올린다(결과 미리 노출 금지).
      if (result && completed(key)) winnersByStage[matchKey] = result.winnerEntrant;
      return {
        key: matchKey,
        stage: key,
        round: order + 1,
        label: `${SIM_KNOCKOUT[key].label} ${index + 1}경기`,
        a,
        b,
        aLabel,
        bLabel,
        ...(result || {}),
        finished,
        scheduled: Boolean(a && b) && !finished,
        scheduledAt:
          base && a && b ? new Date(base + index * SIM_MATCH_GAP_MS).toISOString() : "",
        nextKey: SIM_KNOCKOUT[key].next ? `${SIM_KNOCKOUT[key].next}-${Math.floor(index / 2) + 1}` : "",
      };
    });
    knockout.push(...rows);
  });

  const finalMatch = knockout.find((match) => match.stage === "FINAL");
  const champion = done && finalMatch ? finalMatch.winner || "" : "";
  const runnerUp = done && finalMatch && finalMatch.a && finalMatch.b ? runnerUpOf(finalMatch) : "";

  const currentKey = done ? "DONE" : stage;
  const currentMatches = knockout.filter((match) => match.stage === currentKey);
  const nextMatch =
    currentMatches.find((match) => match.scheduled) ||
    groupMatches.find((match) => !completed("GROUP")) ||
    null;

  return {
    league,
    seed,
    stage: currentKey,
    stageIndex,
    done,
    teamMode,
    entrants,
    qualifierTop,
    secondStandings,
    secondTop,
    reserves,
    promotions,
    qualified,
    groups: groupTables,
    groupMatches,
    groupLookup: new Map(groupMatches.map((match) => [match.key, match])),
    seeds,
    knockout,
    knockoutByStage: Object.fromEntries(
      KNOCKOUT_ORDER.map((key) => [key, knockout.filter((match) => match.stage === key)]),
    ),
    champion,
    runnerUp,
    nextMatch,
    totalPlayers: teamMode ? entrants.reduce((sum, team) => sum + (team.players?.length || 0), 0) : entrants.length,
    teamCount: teamMode ? entrants.length : 0,
    countryCount: new Set(
      entrants.flatMap((entrant) => (entrant.players || [entrant]).map((player) => player.country)),
    ).size,
  };
}

function runnerUpOf(match) {
  const loser = match.winnerSide === "a" ? match.b : match.a;
  return loser?.nickname || "";
}

function seedLabel(seed) {
  if (!seed) return "TBD";
  const letter = seed.slice(0, 1);
  const place = seed.slice(1);
  return `${letter}조 ${place}위`;
}

// ---------------------------------------------------------------- 조회 헬퍼
export function simMatchOf(sim, matchKey) {
  if (!sim || !matchKey) return null;
  return (
    sim.knockout.find((match) => match.key === matchKey) ||
    sim.groupMatches.find((match) => match.key === matchKey) ||
    null
  );
}

export function simNextStageOf(stage) {
  const index = SIM_STAGE_ORDER.indexOf(stage);
  if (index < 0 || index >= SIM_STAGE_ORDER.length - 1) return "DONE";
  return SIM_STAGE_ORDER[index + 1];
}

export function simCountdownText(target, now = Date.now()) {
  const at = Date.parse(target || "");
  if (!Number.isFinite(at)) return "";
  const diff = at - now;
  if (diff <= 0) return "시작 시간 경과";
  const total = Math.floor(diff / 1000);
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const pad = (value) => String(value).padStart(2, "0");
  if (days > 0) return `D-${days} ${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
}

// 마이페이지·헤더용: 참가자(또는 소유자)의 다음 경기.
export function simNextMatchFor(sim, { email = "", name = "" } = {}) {
  if (!sim) return null;
  const owner = sim.league;
  const isOwner =
    (email && String(owner.owner_email || "").toLowerCase() === String(email).toLowerCase()) ||
    (name && String(owner.owner_name || "").toLowerCase() === String(name).toLowerCase());
  const target = isOwner ? sim.entrants.find((entrant) => entrant.owner) : null;
  if (!target) return null;
  const candidates = [...sim.knockout.filter((match) => match.scheduled), ...sim.groupMatches];
  const mine = candidates.find(
    (match) =>
      (match.a && match.a.id === target.id) || (match.b && match.b.id === target.id),
  );
  return mine ? { match: mine, entrant: target } : null;
}