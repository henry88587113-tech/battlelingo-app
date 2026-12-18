// 25문항 방탈출 대회 — 순수 로직(미로·문 배치·문항 배분·순위).
//
// 대회 공정성의 핵심: 방 코드에 저장되는 것은 `seed` 하나뿐이고, 미로·문 위치·
// 문 등급은 이 파일이 seed로 결정적으로 다시 만든다. 그래서 참가자 전원이
// "똑같은 미로 + 똑같은 25문"으로 겨루고, 새로고침해도 같은 미로가 나온다.
//
// 이 파일은 다른 모듈을 import 하지 않는다(브라우저·Node 검증 스크립트 양쪽에서 쓴다).

export const ESCAPE_DOORS = 25;

// 미로 격자는 홀수 크기여야 한다(벽/길이 번갈아 놓이는 DFS 미로).
export const ESCAPE_MAP_COLS = 25;
export const ESCAPE_MAP_ROWS = 17;

// 문 등급 — 쉬움/보통은 돌아가는 길, 보스는 지름길에 놓인다.
export const ESCAPE_TIERS = {
  easy: {
    id: "easy",
    ko: "쉬움",
    en: "Easy",
    difficulty: "beginner",
    color: "#34d399",
    soft: "rgba(52, 211, 153, 0.18)",
    line: "rgba(52, 211, 153, 0.55)",
    questionMs: 0,
  },
  normal: {
    id: "normal",
    ko: "보통",
    en: "Normal",
    difficulty: "intermediate",
    color: "#fbbf24",
    soft: "rgba(251, 191, 36, 0.18)",
    line: "rgba(251, 191, 36, 0.55)",
  },
  boss: {
    id: "boss",
    ko: "보스",
    en: "Boss",
    difficulty: "advanced",
    color: "#fb7185",
    soft: "rgba(251, 113, 133, 0.2)",
    line: "rgba(251, 113, 133, 0.6)",
  },
};

export const ESCAPE_TIER_ORDER = ["easy", "normal", "boss"];

/* --------------------- 팀전(블루 vs 레드) — 2:2 · 3:3 ---------------------
   방 하나에 블루팀 · 레드팀이 같이 들어가 각자 미로를 달린다.
   개인 순위는 그대로 두고, 팀 합산(통과 문 수·점수)으로 이기는 팀을 가린다.
   teamMode: "solo"(개인전) · "team2v2"(블루 2 vs 레드 2) · "team3v3"(블루 3 vs 레드 3).
   방 레코드에는 teamSize(2/3)도 같이 저장한다 — teamSize 가 없던 예전 방은 teamMode로 판별. */
export const ESCAPE_TEAM_SIZE = 3; // 기본값(3:3) — teamSize를 넘기지 않는 옛 호출용
export const ESCAPE_TEAM_SIZES = [2, 3];
export const ESCAPE_TEAM_ROOM_PLAYERS = ESCAPE_TEAM_SIZE * 2; // 3:3 정원(6)
export const ESCAPE_TEAM_MODES = { team2v2: 2, team3v3: 3 };
export const ESCAPE_TEAM_ORDER = ["blue", "red"];
export const ESCAPE_TEAMS = {
  blue: {
    id: "blue",
    ko: "블루팀",
    en: "BLUE",
    short: "블루",
    icon: "🔵",
    color: "#3B82F6",
    soft: "rgba(59, 130, 246, 0.16)",
    line: "rgba(59, 130, 246, 0.55)",
  },
  red: {
    id: "red",
    ko: "레드팀",
    en: "RED",
    short: "레드",
    icon: "🔴",
    color: "#EF4444",
    soft: "rgba(239, 68, 68, 0.16)",
    line: "rgba(239, 68, 68, 0.55)",
  },
};

// 방 설정값 — "solo" | "team2v2" | "team3v3" (옛 표기 "2v2"/"3v3"도 받아 준다).
export function normalizeEscapeTeamMode(value) {
  const raw = String(value || "").trim().toLowerCase();
  if (raw === "team2v2" || raw === "2v2" || raw === "team2") return "team2v2";
  if (raw === "team3v3" || raw === "3v3" || raw === "team3") return "team3v3";
  return "solo";
}

// 팀전 모드의 한 팀 정원(개인전이면 0).
export function escapeTeamSizeOfMode(value) {
  return ESCAPE_TEAM_MODES[normalizeEscapeTeamMode(value)] || 0;
}

// 한 팀 정원(2/3) → 팀전 모드 이름. 그 밖의 값은 개인전.
export function escapeTeamModeOfSize(size) {
  const n = Math.round(Number(size) || 0);
  return ESCAPE_TEAM_SIZES.includes(n) ? `team${n}v${n}` : "solo";
}

// 팀전 모드의 방 정원(블루 + 레드).
export function escapeTeamRoomPlayersOfMode(value) {
  return escapeTeamSizeOfMode(value) * 2;
}

// 방 레코드에서 한 팀 정원을 읽는다 — teamSize가 없던 예전 방(3:3만 있던 시절)은 teamMode로 판별.
export function escapeTeamSizeOfRoom(room) {
  if (!room) return 0;
  const mode = normalizeEscapeTeamMode(room.teamMode);
  if (mode === "solo") return 0;
  const size = Math.round(Number(room.teamSize) || 0);
  if (ESCAPE_TEAM_SIZES.includes(size)) return size;
  return escapeTeamSizeOfMode(mode) || ESCAPE_TEAM_SIZE;
}

export function isEscapeTeamMode(value) {
  return normalizeEscapeTeamMode(value) !== "solo";
}

// 선수 레코드의 팀 — 없거나 이상하면 ""(개인전 선수).
export function escapeTeamOf(player) {
  const team = player?.team;
  return team === "blue" || team === "red" ? team : "";
}

export function escapeTeamColor(team, fallback = "#22d3ee") {
  return ESCAPE_TEAMS[team]?.color || fallback;
}

function escapePlayerList(players) {
  if (Array.isArray(players)) return players.filter(Boolean).map((player, index) => ({ uid: player.uid || `p${index}`, ...player }));
  return Object.entries(players || {}).map(([uid, value]) => ({ uid, ...value }));
}

// 새로 들어온 선수가 들어갈 팀 — 이미 팀이 있으면 그대로, 없으면 인원이 적은 팀(블루 우선).
// 두 팀이 모두 teamSize명(2:2는 2명, 3:3은 3명)이면 ""(자리 없음).
export function pickEscapeTeam(players, uid = "", teamSize = ESCAPE_TEAM_SIZE) {
  const size = Math.max(1, Math.round(Number(teamSize) || ESCAPE_TEAM_SIZE));
  const list = escapePlayerList(players);
  const mine = list.find((player) => player.uid === uid);
  const mineTeam = escapeTeamOf(mine);
  if (mineTeam) return mineTeam;
  const counts = { blue: 0, red: 0 };
  for (const player of list) {
    const team = escapeTeamOf(player);
    if (team) counts[team] += 1;
  }
  if (counts.blue >= size && counts.red >= size) return "";
  return counts.blue <= counts.red ? "blue" : "red";
}

// 이 선수가 지금까지 연 문으로 얻은 점수(쉬움 10·보통 20·보스 30).
// 완주 기록(score)이 있으면 그 값을 그대로 쓴다.
export function escapePlayerTeamScore(player, map) {
  if (player?.escapedMs != null && Number(player?.score) > 0) return Number(player.score);
  const openedIds = Array.isArray(player?.opened) ? player.opened : [];
  if (!map?.doors?.length || !openedIds.length) return Number(player?.score) || 0;
  const opened = new Set(openedIds);
  const byTier = { easy: 0, normal: 0, boss: 0 };
  for (const door of map.doors) {
    if (opened.has(door.id)) byTier[door.tier] += 1;
  }
  return escapeScoreOf(byTier);
}

// 팀 합산 — 통과 문 수 합 · 점수 합 · 완주 인원 · 현재 앞선 팀.
// map 이 있으면 문 등급까지 반영해 점수를 정확히 계산한다.
// teamSize: 한 팀 정원(2:2면 2 → 만점 문 수 /50, 3:3이면 3 → /75).
export function escapeTeamTotals(players, map, teamSize = ESCAPE_TEAM_SIZE) {
  const size = Math.max(1, Math.round(Number(teamSize) || ESCAPE_TEAM_SIZE));
  const list = escapePlayerList(players);
  const out = {};
  for (const team of ESCAPE_TEAM_ORDER) {
    out[team] = {
      team,
      meta: ESCAPE_TEAMS[team],
      size,
      members: [],
      doors: 0,
      score: 0,
      escaped: 0,
      maxDoors: ESCAPE_DOORS * size,
      maxScore: escapeScoreOf(DEFAULT_TIER_COUNTS) * size,
    };
  }
  for (const player of list) {
    const team = escapeTeamOf(player);
    if (!team) continue;
    const bucket = out[team];
    bucket.members.push(player);
    bucket.doors += Math.max(0, Math.min(ESCAPE_DOORS, Number(player.doors) || 0));
    if (player.escapedMs != null) bucket.escaped += 1;
    bucket.score += escapePlayerTeamScore(player, map);
  }
  const leader =
    out.blue.doors === out.red.doors
      ? out.blue.score === out.red.score
        ? ""
        : out.blue.score > out.red.score
          ? "blue"
          : "red"
      : out.blue.doors > out.red.doors
        ? "blue"
        : "red";
  return Object.assign(out, { leader, size, players: out.blue.members.length + out.red.members.length });
}

// 기본 배분: 쉬움 12 · 보통 10 · 보스 3 = 25문.
export const DEFAULT_TIER_COUNTS = { easy: 12, normal: 10, boss: 3 };

// 오답 시 문 잠금 페널티 — 1.5초. 잠금이 풀리면 같은 미션 창에서 바로 다시 도전할 수 있다.
// (5초는 문 앞에서 멈춘 것처럼 보여 답답하다는 제보로 1.5초로 단축 — 2026-12-18)
export const ESCAPE_PENALTY_MS = 1500;

// 문은 출발점에서 경로상 최소 이만큼(칸) 떨어진 곳에만 세운다.
// 첫 문이 출발 바로 옆 칸에 붙어 시작하자마자 막히는 일을 막는 안전장치.
export const ESCAPE_MIN_DOOR_DISTANCE = 3;

// 문 등급별 문제 점수 — 쉬움 10 · 보통 20 · 보스 30점.
// 기본 배분(12·10·3)이면 만점 410점. 순위는 탈출 시간이 우선이고,
// 점수는 결과 화면·현황판에 "몇 문제를 어떤 난이도로 맞혔는지" 보여 주는 값이다.
export const ESCAPE_TIER_POINTS = { easy: 10, normal: 20, boss: 30 };

export function escapeScoreOf(countsByTier) {
  return ESCAPE_TIER_ORDER.reduce(
    (sum, tier) => sum + (Number(countsByTier?.[tier]) || 0) * (ESCAPE_TIER_POINTS[tier] || 0),
    0,
  );
}

// 열린 문 id 목록과 미로 문 등급으로 점수·정답 수·등급별 내역을 계산한다.
export function escapeResultScore(map, openedIds = []) {
  const opened = new Set(openedIds);
  const byTier = { easy: 0, normal: 0, boss: 0 };
  for (const door of map?.doors || []) {
    if (opened.has(door.id)) byTier[door.tier] += 1;
  }
  const correct = byTier.easy + byTier.normal + byTier.boss;
  const maxScore = escapeScoreOf(map?.tierCounts || DEFAULT_TIER_COUNTS);
  return { correct, byTier, score: escapeScoreOf(byTier), maxScore };
}

// 대회 생성/대기실에서 난이도 배분을 검사한다.
export function normalizeTierCounts(input) {
  const raw = { ...DEFAULT_TIER_COUNTS, ...(input || {}) };
  const counts = {};
  let total = 0;
  for (const tier of ESCAPE_TIER_ORDER) {
    const value = Math.max(0, Math.round(Number(raw[tier]) || 0));
    counts[tier] = value;
    total += value;
  }
  return { counts, total, ok: total === ESCAPE_DOORS && counts.boss >= 1 };
}

/* ------------------------------ 결정적 난수 ------------------------------ */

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

function shuffled(list, rng) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/* ------------------------------ 미로 ------------------------------ */

const keyOf = (x, y) => `${x},${y}`;

const DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

function openNeighbors(walls, cols, rows, x, y, blocked) {
  const out = [];
  for (const [dx, dy] of DIRS) {
    const nx = x + dx;
    const ny = y + dy;
    if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
    if (walls[ny][nx] !== 0) continue;
    if (blocked && blocked(nx, ny)) continue;
    out.push([nx, ny]);
  }
  return out;
}

// start → 모든 칸 최단거리(BFS). 도달 불가면 Infinity.
function bfsFrom(walls, cols, rows, start, blocked) {
  const dist = new Map([[keyOf(start.x, start.y), 0]]);
  const queue = [[start.x, start.y]];
  for (let head = 0; head < queue.length; head += 1) {
    const [x, y] = queue[head];
    const d = dist.get(keyOf(x, y));
    for (const [nx, ny] of openNeighbors(walls, cols, rows, x, y, blocked)) {
      const k = keyOf(nx, ny);
      if (dist.has(k)) continue;
      dist.set(k, d + 1);
      queue.push([nx, ny]);
    }
  }
  return dist;
}

function openCellCount(walls, cols, rows) {
  let n = 0;
  for (let y = 0; y < rows; y += 1) for (let x = 0; x < cols; x += 1) if (walls[y][x] === 0) n += 1;
  return n;
}

/* ------------------------- 문 배치: 미로 전체 균등 분산 -------------------------
   문 25개가 한쪽(출발점 근처·위쪽 복도 등)에 몰리지 않도록 미로를 4×4 구역으로
   나누고, 구역마다 돌아가며 하나씩 놓는다(16구역 → 한 구역에 1~2개).
   4×4는 미로의 사분면(상하좌우)과 정확히 맞아떨어져 25문이 네 사분면에 고르게 깔린다.
   구역 안에서도 이미 뽑힌 문에서 가장 먼 후보를 골라 문끼리 붙지 않게 하고,
   최소 맨해튼 간격 4칸을 우선하고, 그 간격으로 자리가 모자라면 3칸까지 내려간다. */
export const ESCAPE_DOOR_REGION_COLS = 4;
export const ESCAPE_DOOR_REGION_ROWS = 4;

function doorRegionOf(cell, cols, rows) {
  const rx = Math.min(ESCAPE_DOOR_REGION_COLS - 1, Math.floor((cell.x * ESCAPE_DOOR_REGION_COLS) / cols));
  const ry = Math.min(ESCAPE_DOOR_REGION_ROWS - 1, Math.floor((cell.y * ESCAPE_DOOR_REGION_ROWS) / rows));
  return ry * ESCAPE_DOOR_REGION_COLS + rx;
}

// 바깥(검증 스크립트·배포 차단기)에서 문 구역을 확인할 때 쓰는 공개 헬퍼.
export function escapeDoorRegionOf(x, y, cols = ESCAPE_MAP_COLS, rows = ESCAPE_MAP_ROWS) {
  return doorRegionOf({ x, y }, cols, rows);
}

// 미로 사분면 — 4×4 구역 격자에서 그대로 읽는다(구역 2×2 = 사분면 하나).
// 격자 경계와 어긋나지 않게 해야 보스 사분면 배분이 실제 화면 위치와 맞는다.
function doorQuadrantOf(cell, cols, rows) {
  const region = doorRegionOf(cell, cols, rows);
  const rx = region % ESCAPE_DOOR_REGION_COLS;
  const ry = Math.floor(region / ESCAPE_DOOR_REGION_COLS);
  const left = rx < ESCAPE_DOOR_REGION_COLS / 2;
  const top = ry < ESCAPE_DOOR_REGION_ROWS / 2;
  return `${top ? "n" : "s"}${left ? "w" : "e"}`;
}

// 구역별 문 수 배분 — 문이 있는 구역마다 1개씩 먼저, 남는 문은 후보가 2개 이상인
// 구역에 seed로 정한 순서대로 하나씩 더 준다(특정 모서리만 늘 받는 치우침 방지).
function planRegionQuotas(regions, total, seed = 1) {
  let left = total;
  for (const region of regions) {
    if (left <= 0) break;
    region.quota = 1;
    left -= 1;
  }
  const extraOrder = regions
    .filter((region) => region.cells.length > 1)
    .map((region) => ({ region, score: hash32(`escape-door-quota:${seed}:${region.index}`) }))
    .sort((a, b) => a.score - b.score || a.region.index - b.region.index)
    .map((entry) => entry.region);
  let guard = 0;
  while (left > 0 && guard < 200) {
    let moved = false;
    for (const region of extraOrder) {
      if (left <= 0) break;
      if (region.quota >= region.cells.length || region.quota >= 3) continue;
      region.quota += 1;
      left -= 1;
      moved = true;
    }
    if (!moved) break;
    guard += 1;
  }
  return left;
}

// 미로 전체에 문을 고르게 깔아 뽑는다(위치만).
function pickDoorsAcrossRegions(candidates, cols, rows, total, seed = 1) {
  const buckets = new Map();
  for (const cell of candidates) {
    const region = doorRegionOf(cell, cols, rows);
    if (!buckets.has(region)) buckets.set(region, []);
    buckets.get(region).push({ ...cell, region, quadrant: doorQuadrantOf(cell, cols, rows) });
  }
  const regions = [...buckets.entries()]
    .map(([index, cells]) => ({ index, cells, target: 0, taken: 0 }))
    .sort((a, b) => a.index - b.index);
  planRegionQuotas(regions, total, seed);
  for (const region of regions) region.target = region.quota;

  const picked = [];
  const taken = new Set();
  const gapToPicked = (cell) =>
    picked.reduce((min, p) => Math.min(min, Math.abs(p.x - cell.x) + Math.abs(p.y - cell.y)), 999);
  const shortOf = () => regions.reduce((sum, region) => sum + Math.max(0, region.target - region.taken), 0);

  // 구역 안에서 "이미 뽑힌 문에서 가장 먼 후보"를 하나 고른다.
  const takeFrom = (region, gap) => {
    let best = null;
    let bestGap = -1;
    for (const cell of region.cells) {
      if (taken.has(keyOf(cell.x, cell.y))) continue;
      const gapNow = gapToPicked(cell);
      if (gapNow < gap) continue;
      if (gapNow > bestGap || (gapNow === bestGap && best && (cell.x < best.x || (cell.x === best.x && cell.y < best.y)))) {
        bestGap = gapNow;
        best = cell;
      }
    }
    if (!best) return null;
    taken.add(keyOf(best.x, best.y));
    picked.push(best);
    region.taken += 1;
    return best;
  };

  // 이 간격으로 구역마다 돌아가며 한 개씩 채운다.
  const fillAtGap = (gap) => {
    let moved = true;
    while (moved && picked.length < total) {
      moved = false;
      for (const region of regions) {
        if (picked.length >= total) break;
        if (region.taken >= region.target) continue;
        if (takeFrom(region, gap)) moved = true;
      }
    }
  };

  // 이 간격으로는 자기 몫을 못 채운 구역의 몫을, 자리가 남은 다른 구역이 대신 받는다.
  // (구역마다 고르게 놓는 것을 우선하되, 문끼리 붙는 것보다는 낫다.)
  const absorbShortfall = () => {
    const short = shortOf();
    if (!short) return false;
    const donors = regions
      .filter((region) => region.taken < region.cells.length && region.target <= region.taken)
      .map((region) => ({ region, score: hash32(`escape-door-absorb:${seed}:${region.index}`) }))
      .sort((a, b) => a.score - b.score || a.region.index - b.region.index)
      .map((entry) => entry.region);
    let pool = short;
    let moved = false;
    while (pool > 0) {
      let any = false;
      for (const region of donors) {
        if (pool <= 0) break;
        if (region.target >= 4 || region.target >= region.cells.length) continue;
        region.target += 1;
        pool -= 1;
        moved = true;
        any = true;
      }
      if (!any) break;
    }
    return moved;
  };

  // 간격 4 → 3으로 먼저 구역 몫을 그대로 채우고, 그 간격으로 다 못 놓으면
  // 그때만 몫을 다른 구역에 넘긴다(문끼리 붙는 것보다 구역이 조금 더 차는 편이 낫다).
  for (const gap of [4, 3]) {
    if (picked.length >= total) break;
    fillAtGap(gap);
  }
  let guard = 0;
  while (picked.length < total && guard < 6) {
    guard += 1;
    if (!absorbShortfall()) break;
    const before = picked.length;
    for (const gap of [3, 2, 1]) {
      fillAtGap(gap);
      if (picked.length > before) break;
    }
    if (picked.length === before) break;
  }

  // 구역 후보가 모자란 극단 seed — 남은 후보에서 가장 먼 곳부터 채워 25개를 지킨다.
  if (picked.length < total) {
    const byGapDesc = [...candidates].sort(
      (a, b) => gapToPicked(b) - gapToPicked(a) || a.y - b.y || a.x - b.x,
    );
    for (const cell of byGapDesc) {
      if (picked.length >= total) break;
      if (taken.has(keyOf(cell.x, cell.y))) continue;
      taken.add(keyOf(cell.x, cell.y));
      picked.push({ ...cell, region: doorRegionOf(cell, cols, rows), quadrant: doorQuadrantOf(cell, cols, rows) });
    }
  }

  return picked;
}

// 등급 배분 — 보스는 서로 다른 사분면·구역에(지름길 상위), 쉬움·보통은 구역 순서대로 번갈아
// 놓아 같은 등급이 한쪽에 몰리지 않게 한다(등급별 수량은 정확히 지킨다).
// nearKeys(출발점에서 가까운 문 몇 개)는 보스로 쓰지 않는다 — 첫 문부터 3~5문제 보스가
// 나오면 너무 가혹하고, 미로를 어느 정도 건너야 보스가 보이는 편이 자연스럽다.
function assignDoorTiers(cells, counts, seed = 1, nearKeys = new Set()) {
  const bossCount = Math.max(0, Math.round(Number(counts?.boss) || 0));
  const bySavingDesc = [...cells].sort((a, b) => b.saving - a.saving || a.y - b.y || a.x - b.x);
  const bosses = new Set();
  const bossRegions = new Set();
  const quadrants = ["nw", "ne", "sw", "se"];
  const isNear = (cell) => nearKeys.has(`${cell.x},${cell.y}`);
  const available = bySavingDesc.filter((cell) => !isNear(cell));
  // seed마다 사분면 시작점을 돌려, 어느 한 사분면에만 보스가 몰리는 일을 막는다.
  // (hash32의 낮은 비트는 짧은 문자열에서 치우치므로 위쪽 비트를 쓴다.)
  const turn = Math.floor((hash32(`escape-door-boss:${seed}`) / 4294967296) * quadrants.length) % quadrants.length;
  const quadOrder = [...quadrants.slice(turn), ...quadrants.slice(0, turn)];
  for (const quadrant of quadOrder) {
    if (bosses.size >= bossCount) break;
    const cell = available.find((pick) => pick.quadrant === quadrant && !bossRegions.has(pick.region));
    if (!cell) continue;
    bossRegions.add(cell.region);
    bosses.add(cell);
  }
  for (const cell of available) {
    if (bosses.size >= bossCount) break;
    if (bossRegions.has(cell.region)) continue;
    bossRegions.add(cell.region);
    bosses.add(cell);
  }
  for (const cell of available) {
    if (bosses.size >= bossCount) break;
    bosses.add(cell);
  }
  // 보스로 쓸 수 있는 문이 모자라는 극단적 경우에만 가까운 문도 보스로 쓴다.
  for (const cell of bySavingDesc) {
    if (bosses.size >= bossCount) break;
    bosses.add(cell);
  }

  const rest = cells
    .filter((cell) => !bosses.has(cell))
    .sort((a, b) => a.region - b.region || a.saving - b.saving || a.y - b.y || a.x - b.x);
  const easyTotal = Math.max(0, Math.round(Number(counts?.easy) || 0));
  const normalTotal = Math.max(0, Math.round(Number(counts?.normal) || 0));
  let easyLeft = easyTotal;
  let normalLeft = normalTotal;
  const tierOf = new Map();

  for (const cell of rest) {
    let tier;
    if (easyLeft > normalLeft) tier = "easy";
    else if (normalLeft > 0) tier = "normal";
    else tier = "easy";
    if (tier === "easy") easyLeft = Math.max(0, easyLeft - 1);
    else normalLeft = Math.max(0, normalLeft - 1);
    tierOf.set(cell, tier);
  }

  return cells.map((cell) => ({ ...cell, tier: tierOf.get(cell) || "boss" }));
}

/**
 * seed 하나로 미로·출발점·탈출구·25개 문을 결정적으로 만든다.
 * - 문은 미로 전체에 구역별로 고르게 깔리고(한쪽 몰림 없음), 보스는 서로 다른
 *   사분면·구역의 지름길에, 쉬움·보통은 번갈아 놓인다.
 * - 문 칸은 지도에서 없애도 나머지가 모두 이어지는 칸(비단절점)만 쓴다 → 문에 막혀
 *   다른 문을 영영 못 여는 일이 없다.
 */
export function buildEscapeMap(seed = 1, tierCounts = DEFAULT_TIER_COUNTS) {
  const { counts } = normalizeTierCounts(tierCounts);
  const cols = ESCAPE_MAP_COLS;
  const rows = ESCAPE_MAP_ROWS;
  const rng = seededRandom(hash32(`escape-map:${seed}`));

  // 1) 모든 칸이 벽인 격자에서 DFS(재귀 백트래커)로 미로를 판다.
  const walls = Array.from({ length: rows }, () => Array(cols).fill(1));
  const CX = (cols - 1) / 2;
  const CY = (rows - 1) / 2;
  const cellToTile = (cx, cy) => [cx * 2 + 1, cy * 2 + 1];

  const visited = new Set(["0,0"]);
  const stack = [[0, 0]];
  const [sx, sy] = cellToTile(0, 0);
  walls[sy][sx] = 0;

  while (stack.length) {
    const [cx, cy] = stack[stack.length - 1];
    const options = DIRS.filter(([dx, dy]) => {
      const nx = cx + dx;
      const ny = cy + dy;
      return nx >= 0 && nx < CX && ny >= 0 && ny < CY && !visited.has(`${nx},${ny}`);
    });
    if (!options.length) {
      stack.pop();
      continue;
    }
    const [dx, dy] = options[Math.floor(rng() * options.length)];
    const nx = cx + dx;
    const ny = cy + dy;
    const [tx, ty] = cellToTile(cx, cy);
    walls[ty + dy][tx + dx] = 0; // 벽 하나 제거
    const [ntx, nty] = cellToTile(nx, ny);
    walls[nty][ntx] = 0;
    visited.add(`${nx},${ny}`);
    stack.push([nx, ny]);
  }

  // 2) 벽을 일부 더 열어 순환로(갈림길·돌아가기)를 만든다.
  const braidWalls = [];
  for (let cy = 0; cy < CY; cy += 1) {
    for (let cx = 0; cx < CX; cx += 1) {
      for (const [dx, dy] of [
        [1, 0],
        [0, 1],
      ]) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx >= CX || ny >= CY) continue;
        const [tx, ty] = cellToTile(cx, cy);
        if (walls[ty + dy][tx + dx]) braidWalls.push([tx + dx, ty + dy]);
      }
    }
  }
  const braidOpen = Math.max(8, Math.round(braidWalls.length * 0.26));
  for (const [x, y] of shuffled(braidWalls, rng).slice(0, braidOpen)) walls[y][x] = 0;

  const start = { x: sx, y: sy };

  // 3) 출발점에서 가장 먼 막다른 칸을 탈출구로.
  const distFromStart = bfsFrom(walls, cols, rows, start);
  let exit = start;
  let exitScore = -1;
  for (let y = 1; y < rows; y += 2) {
    for (let x = 1; x < cols; x += 2) {
      if (walls[y][x] !== 0) continue;
      const d = distFromStart.get(keyOf(x, y));
      if (!Number.isFinite(d)) continue;
      const degree = openNeighbors(walls, cols, rows, x, y).length;
      const score = d + (degree === 1 ? 100 : 0);
      if (score > exitScore) {
        exitScore = score;
        exit = { x, y };
      }
    }
  }

  const direct = distFromStart.get(keyOf(exit.x, exit.y)) || 999;
  const totalOpen = openCellCount(walls, cols, rows);

  // 4) 문 후보: 복도(이웃 2개)이면서, 없애도 나머지가 이어지는 칸.
  const candidates = [];
  for (let y = 1; y < rows - 1; y += 1) {
    for (let x = 1; x < cols - 1; x += 1) {
      if (walls[y][x] !== 0) continue;
      if ((x === start.x && y === start.y) || (x === exit.x && y === exit.y)) continue;
      // 출발점에서 경로상 1~2칸짜리(바로 옆·두 칸) 칸은 문 후보에서 뺀다 → 첫 문은 최소 3칸 걸어야 만난다.
      // (출발 칸 바로 옆은 문으로 쓰지 않는다는 재검수 #37726 수정을 더 넓힌 안전장치 —
      //  경로상 거리로 재서, 바로 옆·두 칸에서 시작하자마자 막히는 일을 막는다)
      if ((distFromStart.get(keyOf(x, y)) ?? 0) < ESCAPE_MIN_DOOR_DISTANCE) continue;
      if (openNeighbors(walls, cols, rows, x, y).length !== 2) continue;
      candidates.push({ x, y });
    }
  }

  const scored = [];
  for (const cell of candidates) {
    const blocked = (bx, by) => bx === cell.x && by === cell.y;
    // 이 칸을 막았을 때 출발점에서 탈출구까지 돌아가는 거리
    const detourDist = bfsFrom(walls, cols, rows, start, blocked);
    const detour = detourDist.get(keyOf(exit.x, exit.y));
    if (!Number.isFinite(detour)) continue; // 단절점 → 문으로 쓰지 않는다
    const reached = detourDist.size;
    if (reached < totalOpen - 1) continue; // 다른 칸이 고립된다 → 제외
    const viaCell = (distFromStart.get(keyOf(cell.x, cell.y)) || 0) + (bfsFrom(walls, cols, rows, cell, blocked).get(keyOf(exit.x, exit.y)) || 0);
    // saving: 이 문을 지나면 줄어드는 이동 칸 수(클수록 지름길)
    scored.push({ ...cell, saving: Math.max(0, detour - direct), viaCell });
  }

  // 5) 문 25개 — 미로 전체 구역에 골고루 나눠 놓고 등급도 섞는다(아래 헬퍼).
  //    위치·등급 모두 seed로만 정해지므로 참가자 전원이 같은 문을 본다.
  const placed = pickDoorsAcrossRegions(scored, cols, rows, ESCAPE_DOORS, seed);
  const nearKeys = new Set(
    [...placed]
      .sort((a, b) => (distFromStart.get(keyOf(a.x, a.y)) || 0) - (distFromStart.get(keyOf(b.x, b.y)) || 0) || a.y - b.y || a.x - b.x)
      .slice(0, 4)
      .map((cell) => keyOf(cell.x, cell.y)),
  );
  const chosen = assignDoorTiers(placed, counts, seed, nearKeys);

  const doors = chosen
    .map((door) => ({ ...door, dist: distFromStart.get(keyOf(door.x, door.y)) || 0 }))
    .sort((a, b) => a.dist - b.dist || a.y - b.y || a.x - b.x)
    .map((door, index) => ({ ...door, id: `D${String(index + 1).padStart(2, "0")}` }));

  const doorAt = new Map(doors.map((door) => [keyOf(door.x, door.y), door]));

  return {
    seed,
    cols,
    rows,
    walls,
    start,
    exit,
    doors,
    doorAt,
    tierCounts: counts,
    directDistance: direct,
  };
}

/* ------------------------------ 미로 검증 ------------------------------ */

// 참가자 전원이 같은 미로를 받는지, 25문을 모두 열 수 있는지 확인한다.
export function validateEscapeMap(map) {
  const errors = [];
  if (!map) return { ok: false, errors: ["no map"] };
  const { walls, cols, rows, start, exit, doors } = map;
  if (doors.length !== ESCAPE_DOORS) errors.push(`door count ${doors.length} != ${ESCAPE_DOORS}`);
  if (walls[start.y][start.x] !== 0) errors.push("start is wall");
  if (walls[exit.y][exit.x] !== 0) errors.push("exit is wall");

  const all = bfsFrom(walls, cols, rows, start);
  if (!all.has(keyOf(exit.x, exit.y))) errors.push("exit unreachable");
  for (const door of doors) {
    if (!all.has(keyOf(door.x, door.y))) errors.push(`door ${door.id} unreachable`);
  }

  // 문마다: 앞의 문들을 모두 연 상태에서 그 문에 닿을 수 있어야 한다.
  const opened = new Set();
  for (const door of doors) {
    const dist = bfsFrom(walls, cols, rows, start, (x, y) => {
      const k = keyOf(x, y);
      if (opened.has(k)) return false;
      return map.doorAt.has(k) && !(x === door.x && y === door.y);
    });
    if (!dist.has(keyOf(door.x, door.y))) errors.push(`door ${door.id} blocked by other doors`);
    opened.add(keyOf(door.x, door.y));
  }

  // 어떤 문도 단절점이 아니어야 한다(막혀도 돌아갈 길이 있다).
  for (const door of doors) {
    const dist = bfsFrom(walls, cols, rows, start, (x, y) => x === door.x && y === door.y);
    if (!dist.has(keyOf(exit.x, exit.y))) errors.push(`door ${door.id} is a cut vertex`);
  }

  // 첫 문이 출발점 바로 옆에 붙지 않는다 — 모든 문이 경로상 3칸 이상 떨어져 있어야 한다.
  for (const door of doors) {
    if ((all.get(keyOf(door.x, door.y)) ?? 0) < ESCAPE_MIN_DOOR_DISTANCE) {
      errors.push(`door ${door.id} too close to start (${all.get(keyOf(door.x, door.y))})`);
    }
  }

  const tiers = { easy: 0, normal: 0, boss: 0 };
  for (const door of doors) tiers[door.tier] += 1;
  for (const tier of ESCAPE_TIER_ORDER) {
    if (tiers[tier] !== (map.tierCounts?.[tier] ?? DEFAULT_TIER_COUNTS[tier])) {
      errors.push(`tier ${tier} ${tiers[tier]} != ${map.tierCounts?.[tier]}`);
    }
  }

  return { ok: errors.length === 0, errors, tiers, openCells: all.size };
}

/**
 * 길 안내 — 지금 칸에서 "아직 안 연 문" 중 실제로 걸어갈 수 있는 가장 가까운 문과
 * 그 문까지의 걸음 수, 그리고 최단 경로의 첫 걸음 방향을 찾는다.
 * 벽을 통과하는 직선(맨해튼) 거리가 아니라 통로만 따라가므로 화살표가 벽을 가리키지 않는다.
 * 반환: { door, dist, dx, dy } (dx·dy = 첫 걸음 방향) · 없으면 null.
 */
export function nearestClosedDoorGuide(map, from, openedIds = []) {
  if (!map || !from) return null;
  const opened = openedIds instanceof Set ? openedIds : new Set(openedIds || []);
  const closed = new Map(
    (map.doors || []).filter((door) => door && !opened.has(door.id)).map((door) => [keyOf(door.x, door.y), door]),
  );
  if (!closed.size) return null;
  const sx = Math.round(Number(from.x));
  const sy = Math.round(Number(from.y));
  if (!Number.isFinite(sx) || !Number.isFinite(sy)) return null;
  if (sx < 0 || sy < 0 || sx >= map.cols || sy >= map.rows || map.walls?.[sy]?.[sx] !== 0) return null;

  const dist = new Map([[keyOf(sx, sy), 0]]);
  const firstStep = new Map();
  const queue = [[sx, sy]];
  for (let head = 0; head < queue.length; head += 1) {
    const [x, y] = queue[head];
    const d = dist.get(keyOf(x, y));
    for (const [dx, dy] of DIRS) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= map.cols || ny >= map.rows) continue;
      if (map.walls?.[ny]?.[nx] !== 0) continue;
      const k = keyOf(nx, ny);
      if (dist.has(k)) continue;
      dist.set(k, d + 1);
      const step = d === 0 ? [dx, dy] : firstStep.get(keyOf(x, y));
      firstStep.set(k, step);
      if (closed.has(k)) return { door: closed.get(k), dist: d + 1, dx: step[0], dy: step[1] };
      queue.push([nx, ny]);
    }
  }
  return null;
}

// 미로·문 배치 지문(같은 seed면 같은 값). 서로 다른 화면이 같은 미로인지 비교할 때 쓴다.
export function escapeMapSignature(map) {
  const wallText = (map?.walls || []).map((row) => row.join("")).join("");
  const doorText = (map?.doors || []).map((door) => `${door.id}:${door.x},${door.y}:${door.tier}`).join("|");
  return `${map?.seed}#${hash32(wallText).toString(36)}#${hash32(doorText).toString(36)}`;
}

/* ------------------------------ 문항 배분 ------------------------------ */

// pool: [{ key, difficulty, prompt, prompt_en, choices, answer, ... }]
// selection: [{ key, tier }] — 25개(등급별 수량은 tierCounts와 같아야 한다).
export function resolveQuestionSet(pool, selection, tierCounts = DEFAULT_TIER_COUNTS) {
  const byKey = new Map((pool || []).map((item) => [item.key, item]));
  const buckets = { easy: [], normal: [], boss: [] };
  for (const pick of selection || []) {
    const question = byKey.get(pick.key);
    if (!question) continue;
    buckets[pick.tier]?.push({ ...question, tier: pick.tier });
  }
  const { counts } = normalizeTierCounts(tierCounts);
  const ordered = [];
  for (const tier of ESCAPE_TIER_ORDER) {
    ordered.push(...buckets[tier].slice(0, counts[tier]));
  }
  return ordered;
}

// 문 등급 순서대로 뽑힌 문항을 미로의 문(D01~D25)에 차례로 붙인다.
// 방에 저장하는 순서 = map.doors 순서 → 화면은 index로 바로 찾는다.
// 일반 문(쉬움·보통)은 구역(지도 위치) 순서로 붙인다 — 미션 종류(타이핑·문장 나열)가
// 등급 안에서 골고루 배치되므로 종류도 미로 전체에 섞여 나온다.
// 보스 문은 가까운 문부터 차례로(3→4→5문제) — 어려워지는 순서를 지킨다.
export function attachQuestionsToDoors(map, questionSet) {
  const buckets = { easy: [], normal: [], boss: [] };
  for (const question of questionSet || []) {
    if (buckets[question.tier]) buckets[question.tier].push(question);
  }
  const doors = map?.doors || [];
  const cols = map?.cols || ESCAPE_MAP_COLS;
  const rows = map?.rows || ESCAPE_MAP_ROWS;
  const byDoorId = new Map();
  for (const tier of ESCAPE_TIER_ORDER) {
    const doorsOfTier = doors.filter((door) => door.tier === tier);
    const ordered = tier === "boss"
      ? doorsOfTier
      : [...doorsOfTier].sort((a, b) => doorRegionOf(a, cols, rows) - doorRegionOf(b, cols, rows) || a.y - b.y || a.x - b.x);
    ordered.forEach((door, index) => {
      const question = buckets[tier][index];
      if (question) byDoorId.set(door.id, question);
    });
  }
  return doors.map((door) => {
    const question = byDoorId.get(door.id);
    return question ? { ...question, doorId: door.id, tier: door.tier } : null;
  });
}

// 방에 저장할 형태(정답 포함) — 참가자 전원이 같은 문항을 받는다.
export function packQuestionSet(questionSet) {
  return (questionSet || []).map((item, index) => ({
    doorId: `D${String(index + 1).padStart(2, "0")}`,
    tier: item.tier,
    prompt: item.prompt,
    prompt_en: item.prompt_en || item.hint || "",
    choices: item.choices || [],
    answer: item.answer,
    game_type: item.game_type || "",
    explanation: item.explanation || "",
  }));
}

/* ------------------------------ 시간·순위 ------------------------------ */

// 1/1000초까지 표시: 02:41.337
export function formatEscapeTime(ms) {
  if (ms == null || !Number.isFinite(Number(ms))) return "-";
  const value = Math.max(0, Math.round(Number(ms)));
  const minutes = Math.floor(value / 60000);
  const seconds = Math.floor((value % 60000) / 1000);
  const millis = value % 1000;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}.${String(millis).padStart(3, "0")}`;
}

// 순위: 탈출 완료(빠른 시간) → 문 통과 수 → 오답(페널티) 적은 순 → 이름.
export function rankEscapePlayers(players) {
  const list = Object.entries(players || {}).map(([uid, player]) => ({ uid, ...player }));
  const done = list
    .filter((player) => player.escapedMs != null && Number.isFinite(Number(player.escapedMs)))
    .sort((a, b) => Number(a.escapedMs) - Number(b.escapedMs) || (b.doors || 0) - (a.doors || 0));
  const running = list
    .filter((player) => !(player.escapedMs != null && Number.isFinite(Number(player.escapedMs))))
    .sort(
      (a, b) =>
        (b.doors || 0) - (a.doors || 0) ||
        (a.penalties || 0) - (b.penalties || 0) ||
        String(a.name || "").localeCompare(String(b.name || "")),
    );
  return [...done, ...running].map((player, index) => ({ ...player, rank: index + 1, escaped: player.escapedMs != null }));
}

export function escapePlayerSummary(player, doorsTotal = ESCAPE_DOORS) {
  const doors = Math.max(0, Number(player?.doors) || 0);
  return `${doors}/${doorsTotal}`;
}
