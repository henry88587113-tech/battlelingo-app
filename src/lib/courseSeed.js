// courseSeed.js — 대회 코스 공평성 공유 시드(같은 코스 = 같은 세트·같은 배치·같은 보기 순서)
//
// 설계서 COURSE_PRESET_DESIGN.md §7.5 참조.
//  · hashSeed 는 기존 relay.js questionHash 와 같은 식(×31)이다.
//  · 난수는 mulberry32 — 대회 모드에서 Math.random 을 한 번도 쓰지 않는다.

export function hashSeed(value) {
  let h = 0;
  const s = String(value || "");
  for (let i = 0; i < s.length; i += 1) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

export function mulberry32(a) {
  let seed = a | 0;
  return function next() {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Fisher–Yates (뒤→앞) */
export function seededShuffle(list, seed) {
  const rng = mulberry32(seed);
  const a = [...(list || [])];
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** 30세트(또는 totalSets)의 중복 없는 셔플 순서 — 1..N 라운드에 차례로 배정한다. */
export function courseDeck(seed, totalSets = 30) {
  return seededShuffle(
    [...Array(totalSets).keys()],
    hashSeed(`${seed}|deck`),
  );
}

/** 대회 시드·라운드로 정해지는 tidy-speed 세트 인덱스(0..totalSets-1) */
export function tidyDeckIndex(seed, roundIndex = 1, totalSets = 30) {
  const deck = courseDeck(seed, totalSets);
  const r = Math.max(1, Math.round(Number(roundIndex) || 1));
  return deck[(r - 1) % deck.length];
}

/** 같은 세트의 12장 배치 순서(화면 자리 0..11) */
export function tidyLayoutFor(seed, roundIndex, cardIds = []) {
  return seededShuffle(cardIds, hashSeed(`${seed}|r${Math.max(1, Number(roundIndex) || 1)}|layout`));
}

/** 상자(cat) 완성 보너스 보기 순서 [0,1,2] 순열 */
export function tidyBonusOrder(seed, roundIndex, cat) {
  return seededShuffle([0, 1, 2], hashSeed(`${seed}|r${Math.max(1, Number(roundIndex) || 1)}|bonus|${cat}`));
}
