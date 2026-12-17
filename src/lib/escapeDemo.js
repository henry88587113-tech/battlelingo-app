// ── 30명 방탈출 중계 데모 ─────────────────────────────────────────────
// 컨트롤 타워에서 여는 "30명 방탈출 테스트" 방은 실제 참가자 30명을 모으지 않아도
// 중계 화면에서 30명이 한 미로를 달리는 모습을 그대로 점검할 수 있어야 한다.
// 이 파일은 미로의 시작→출구 최단 경로를 구해, 30명이 서로 다른 속도로 그 길을
// 따라 움직이는 "가상 주자"를 만든다. DB에는 아무것도 쓰지 않는다(비용 0).
const DEMO_NAMES = [
  "민수", "지훈", "서연", "하늘", "도윤", "예준", "지우", "수아", "Alex", "Emma",
  "Haruto", "Yui", "Wei", "Mei", "Linh", "Minh", "Rizky", "Putri", "Namo", "Ploy",
  "Marco", "Angel", "Kyaw", "Thiri", "Aiman", "Nurul", "Bat", "Sarnai", "Aarav", "Zeynep",
];

function bfsPath(map) {
  if (!map?.walls?.length) return [map?.start || { x: 0, y: 0 }];
  const { cols, rows, walls, start, exit } = map;
  const key = (x, y) => `${x},${y}`;
  const from = start || { x: 1, y: 1 };
  const to = exit || { x: cols - 2, y: rows - 2 };
  const queue = [from];
  const prev = new Map([[key(from.x, from.y), null]]);
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  while (queue.length) {
    const cell = queue.shift();
    if (cell.x === to.x && cell.y === to.y) break;
    for (const [dx, dy] of dirs) {
      const nx = cell.x + dx;
      const ny = cell.y + dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      if (walls[ny]?.[nx] !== 0) continue;
      const k = key(nx, ny);
      if (prev.has(k)) continue;
      prev.set(k, cell);
      queue.push({ x: nx, y: ny });
    }
  }
  const path = [];
  let cursor = to;
  if (!prev.has(key(to.x, to.y))) return [from, to];
  while (cursor) {
    path.push({ x: cursor.x, y: cursor.y });
    cursor = prev.get(key(cursor.x, cursor.y));
  }
  path.reverse();
  return path.length ? path : [from];
}

const cache = new Map();

export function demoEscapePlayers({ map, count = 30, startedAt = 0, now = Date.now(), seed = 1 } = {}) {
  if (!map) return {};
  const cacheKey = `${seed}:${map.cols}x${map.rows}:${map.doors?.length || 0}`;
  let path = cache.get(cacheKey);
  if (!path) {
    path = bfsPath(map);
    cache.set(cacheKey, path);
  }
  const start = startedAt || now;
  const players = {};
  for (let index = 0; index < count; index += 1) {
    const uid = `demo-${index + 1}`;
    // 30명 중 속도가 제각각 — 빠른 선수는 2분, 느린 선수는 4분대에 탈출한다.
    const speed = 0.85 + ((index * 37) % 23) / 16; // 0.85 ~ 2.2
    const duration = 130000 * speed;
    const delay = ((index * 13) % 12) * 900;
    const elapsed = Math.max(0, now - start - delay);
    // 데모 방은 계속 돌아가게 한다(모두 탈출하면 잠시 쉬었다가 다시 달린다).
    const cycle = (elapsed / duration) % 1.15;
    const p = Math.min(1, cycle);
    const step = Math.floor(p * (path.length - 1));
    const cell = path[Math.min(path.length - 1, Math.max(0, step))];
    const doors = Math.min(25, Math.floor(p * 25));
    players[uid] = {
      uid,
      name: DEMO_NAMES[index % DEMO_NAMES.length],
      pos: { x: cell.x, y: cell.y },
      doors,
      penalties: (index * 7) % 6,
      escapedMs: p >= 1 ? Math.round(duration + index * 120) : null,
      activeDoor: p < 1 ? `D${String(Math.min(25, doors + 1)).padStart(2, "0")}` : "",
      activeKind: ["choice", "typing", "order", "boss"][index % 4],
      updatedAt: now,
      demo: true,
    };
  }
  return players;
}
