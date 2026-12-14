// 방탈출 "실제로 걸어서 25문을 모두 열 수 있는가" 검증 — 100개 이상 시드.
// 실행: node scripts/escape-entry-verify.mjs [seeds]
//
// 화면(EscapeArena)과 같은 규칙을 그대로 쓴다.
//  - 잠긴 문은 지나갈 수 없다(문 칸으로 걸어 들어가면 미션 → 정답이면 열림)
//  - 모든 문은 비단절점이라 다른 문을 모두 잠근 상태에서도 그 문의 이웃 칸에는 걸어갈 수 있다
//  → 그 이웃 칸에 서서 문 쪽으로 한 칸 걸으면 미션이 뜬다(=진입).
// 그러므로 "걸어서 갈 수 있는 이웃이 하나라도 있는가"를 매 단계 확인하면 진입 실패가 0건임이 증명된다.
import {
  ESCAPE_DOORS,
  DEFAULT_TIER_COUNTS,
  buildEscapeMap,
  validateEscapeMap,
} from "../src/lib/escapeRoom.js";
import {
  escapePoolFor,
  autoEscapeSelection,
  resolveEscapeQuestionSet,
} from "../src/lib/escapePool.js";
import { attachQuestionsToDoors } from "../src/lib/escapeRoom.js";
import { normalizeDoorMission } from "../src/lib/escapeMissions.js";

const SEEDS = Number(process.argv[2] || 200);
const KEY = (x, y) => `${x},${y}`;
const DIRS = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];

function walkable(map, x, y) {
  if (x < 0 || y < 0 || x >= map.cols || y >= map.rows) return false;
  return map.walls[y][x] === 0;
}

// 시작점 → 갈 수 있는 칸(잠긴 문은 막힌 칸으로 본다).
function reachable(map, opened) {
  const seen = new Map([[KEY(map.start.x, map.start.y), 0]]);
  const queue = [[map.start.x, map.start.y]];
  for (let head = 0; head < queue.length; head += 1) {
    const [x, y] = queue[head];
    const d = seen.get(KEY(x, y));
    for (const [dx, dy] of DIRS) {
      const nx = x + dx;
      const ny = y + dy;
      if (!walkable(map, nx, ny)) continue;
      const door = map.doorAt.get(KEY(nx, ny));
      if (door && !opened.has(door.id)) continue;
      const k = KEY(nx, ny);
      if (seen.has(k)) continue;
      seen.set(k, d + 1);
      queue.push([nx, ny]);
    }
  }
  return seen;
}

// 문의 이웃 중 지금 갈 수 있는 칸(서서 문 쪽으로 걸어 들어갈 수 있는 자리).
function approachCells(map, door, canReach) {
  return DIRS.map(([dx, dy]) => [door.x + dx, door.y + dy]).filter(
    ([x, y]) => walkable(map, x, y) && canReach.has(KEY(x, y)),
  );
}

const failures = [];
let adjacencyPairs = 0;
let minApproach = 99;
const kindTotals = { easy: 0, normal: 0, boss: 0 };

for (let seed = 1; seed <= SEEDS; seed += 1) {
  const map = buildEscapeMap(seed, DEFAULT_TIER_COUNTS);
  const check = validateEscapeMap(map);
  if (!check.ok) {
    failures.push({ seed, stage: "map", errors: check.errors.slice(0, 3) });
    continue;
  }
  const opened = new Set();
  const order = [];
  let unopened = [...map.doors];
  let guard = 0;
  while (unopened.length && guard < 200) {
    guard += 1;
    const canReach = reachable(map, opened);
    // 지금 걸어가서 바로 열 수 있는 문을 하나 연다(플레이어가 하는 일과 같다).
    const next = unopened.find((door) => approachCells(map, door, canReach).length > 0);
    if (!next) {
      failures.push({
        seed,
        stage: "stuck",
        remaining: unopened.map((door) => `${door.id}@${door.x},${door.y}`).slice(0, 6),
        pos: [...canReach.keys()].length,
      });
      break;
    }
    minApproach = Math.min(minApproach, approachCells(map, next, canReach).length);
    opened.add(next.id);
    order.push(next.id);
    unopened = unopened.filter((door) => door.id !== next.id);
  }
  if (opened.size !== ESCAPE_DOORS) {
    if (!failures.some((item) => item.seed === seed)) failures.push({ seed, stage: "count", doors: opened.size });
    continue;
  }
  // 25문을 다 열면 출구에 걸어가 탈출할 수 있어야 한다.
  const finalReach = reachable(map, opened);
  if (!finalReach.has(KEY(map.exit.x, map.exit.y))) {
    failures.push({ seed, stage: "exit", exit: `${map.exit.x},${map.exit.y}` });
  }
  // 문끼리 붙어 있는 쌍(정보용) — 붙어 있어도 위 규칙으로 모두 열린다.
  for (let i = 0; i < map.doors.length; i += 1) {
    for (let j = i + 1; j < map.doors.length; j += 1) {
      const a = map.doors[i];
      const b = map.doors[j];
      if (Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1) adjacencyPairs += 1;
    }
  }
  for (const door of map.doors) kindTotals[door.tier] += 1;
}

console.log(
  JSON.stringify(
    {
      seeds: SEEDS,
      failures: failures.length,
      firstFailures: failures.slice(0, 5),
      doorsChecked: Object.values(kindTotals).reduce((a, b) => a + b, 0),
      tiers: kindTotals,
      adjacencyPairs,
      minApproachNeighbors: minApproach,
    },
    null,
    2,
  ),
);

/* ───────── 문항이 25개 문에 정확히 하나씩 붙는지(화면과 같은 index 규칙) ───────── */
const PRESETS = [
  { name: "standard", counts: DEFAULT_TIER_COUNTS },
  { name: "easy", counts: { easy: 15, normal: 8, boss: 2 } },
  { name: "boss", counts: { easy: 9, normal: 11, boss: 5 } },
];
const questionProblems = [];
for (const language of ["ko", "en"]) {
  const pool = escapePoolFor(language);
  for (const preset of PRESETS) {
    for (let seed = 1; seed <= 40; seed += 1) {
      const map = buildEscapeMap(seed * 7 + 3, preset.counts);
      const selection = autoEscapeSelection(pool, preset.counts, seed);
      const resolved = resolveEscapeQuestionSet(pool, selection, preset.counts, seed);
      const questions = attachQuestionsToDoors(map, resolved);
      if (questions.length !== map.doors.length) {
        questionProblems.push({ language, preset: preset.name, seed, why: `length ${questions.length}` });
        continue;
      }
      map.doors.forEach((door, index) => {
        const question = questions[index];
        if (!question) {
          questionProblems.push({ language, preset: preset.name, seed, why: `${door.id} no question` });
          return;
        }
        if (question.tier !== door.tier) {
          questionProblems.push({ language, preset: preset.name, seed, why: `${door.id} tier ${question.tier}!=${door.tier}` });
        }
        const mission = normalizeDoorMission(question, door.tier);
        if (!mission || !mission.steps?.length) {
          questionProblems.push({ language, preset: preset.name, seed, why: `${door.id} no mission` });
        }
        const step = mission?.steps?.[0];
        if (step && step.kind === "order" && (step.tokens || []).length < 2) {
          questionProblems.push({ language, preset: preset.name, seed, why: `${door.id} order tokens<2` });
        }
        if (mission?.kind === "boss" && mission.need < 3) {
          questionProblems.push({ language, preset: preset.name, seed, why: `${door.id} boss need ${mission.need}` });
        }
      });
    }
  }
}
console.log(JSON.stringify({ questionProblems: questionProblems.length, first: questionProblems.slice(0, 5) }, null, 2));
process.exitCode = failures.length || questionProblems.length ? 1 : 0;
