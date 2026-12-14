/**
 * lib-gate.mjs — 배포 전 자동 차단기 공통 검사 엔진 (4개 사이트 공용 복사본)
 *
 * 이 파일은 저장소마다 같은 내용으로 복사되어 있다. 고칠 때는 4개 저장소에 함께 반영한다.
 *  · 영고(speak-young-go) · 말문클릭(korean-click-flow) · 플레이온(younggo-academy) · 배틀링고(battlelingo-app)
 *
 * 검사 항목 (하나라도 ERROR 면 exit 1 → 푸시/배포 차단)
 *  1) 빈 문자열·공백만 있는 값
 *  2) 정답 누락, 보기 중복, 정답이 보기에 0개 또는 2개 이상
 *  3) 한글 NFD 깨짐 (자모가 낱개로 풀린 문자열 — 맥에서 만든 파일에서 자주 생긴다)
 *  4) 제어문자 · 제로폭 문자 · HTML 태그/엔티티 노출 · 모지바케(Ã, ì, ë …)
 *  5) 앞뒤 공백 · 연속 공백 · 문장부호 앞 공백 · 문장부호 중복
 *  6) 문제 문장 중복, id 중복
 */

export const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;
export const ZERO_WIDTH = /[\u200B-\u200D\u2060\uFEFF]/;
export const HTML_LEAK = /<\/?[a-zA-Z][^>]*>|&(?:[a-zA-Z]{2,8}|#\d{2,5});/;
export const MOJIBAKE = /Ã[\u0080-\u00BF]|â€|ì[\u0080-\u00BF]|ë[\u0080-\u00BF]|\uFFFD/;
export const JAMO_ONLY = /^[\u3131-\u318E\u1100-\u11FF\uA960-\uA97F]+$/;

export function makeReporter(label) {
  const problems = [];
  const warnings = [];
  const stats = { errors: 0, warnings: 0 };
  return {
    label,
    problems,
    warnings,
    stats,
    fail(where, msg) {
      problems.push(`[${where}] ${msg}`);
      stats.errors += 1;
    },
    warn(where, msg) {
      warnings.push(`[${where}] ${msg}`);
      stats.warnings += 1;
    },
  };
}

/** 한 문자열의 표기 이상을 잡는다. */
export function scanText(r, where, value) {
  if (typeof value !== 'string') return;
  const s = value;
  if (!s.trim()) return r.fail(where, '빈 문자열/공백만 있음');
  if (s !== s.normalize('NFC')) r.fail(where, `한글 NFD 깨짐: "${s.slice(0, 40)}"`);
  if (CONTROL_CHARS.test(s)) r.fail(where, `제어문자 포함: ${JSON.stringify(s.slice(0, 40))}`);
  if (ZERO_WIDTH.test(s)) r.fail(where, `제로폭 문자 포함: ${JSON.stringify(s.slice(0, 40))}`);
  if (HTML_LEAK.test(s)) r.fail(where, `HTML 태그/엔티티 노출: ${JSON.stringify(s.slice(0, 60))}`);
  if (MOJIBAKE.test(s)) r.fail(where, `글자 깨짐(모지바케): ${JSON.stringify(s.slice(0, 60))}`);
  // 공백·문장부호 모양은 화면에서 티가 조금 나는 정도라 배포를 막지 않고 알림만 남긴다.
  if (s !== s.trim()) r.warn(where, `앞뒤 공백: ${JSON.stringify(s.slice(0, 40))}`);
  if (/ {2,}/.test(s)) r.warn(where, `연속 공백: ${JSON.stringify(s.slice(0, 40))}`);
  if (/(^|\s)[,?!:;]/.test(s)) r.warn(where, `문장부호 앞 공백: ${JSON.stringify(s.slice(0, 40))}`);
  if (/(?<!\.)\.\.(?!\.)|,,|;;/.test(s)) r.warn(where, `문장부호 중복: ${JSON.stringify(s.slice(0, 40))}`);
  if (JAMO_ONLY.test(s)) r.fail(where, `자모만 있는 문자열(조합 안 됨): ${JSON.stringify(s)}`);
  if (/\bundefined\b|\bNaN\b|\bnull\b/.test(s)) r.warn(where, `개발자 값 노출 의심: ${JSON.stringify(s.slice(0, 40))}`);
}

/** 객체/배열을 깊이 훑어 문자열 필드를 전수 검사한다. */
export function deepScanText(r, node, where, opts = {}) {
  const skip = new Set(opts.skipKeys || []);
  const seen = new WeakSet();
  const walk = (v, path) => {
    if (v == null) return;
    if (typeof v === 'string') return scanText(r, path, v);
    if (typeof v !== 'object') return;
    if (seen.has(v)) return;
    seen.add(v);
    if (Array.isArray(v)) {
      v.forEach((item, i) => walk(item, `${path}[${i}]`));
      return;
    }
    for (const [k, val] of Object.entries(v)) {
      if (skip.has(k)) continue;
      walk(val, `${path}.${k}`);
    }
  };
  walk(node, where);
}

const norm = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();

/** 4지선다·보기 문제 한 건 검사 (answer 가 options 안에 정확히 1개) */
export function checkChoice(r, { where, prompt, options, answer, requireChoices = 4, allowEmptyChoices = false }) {
  if (prompt != null) scanText(r, `${where} 문제`, prompt);
  if (answer == null || norm(answer) === '') return r.fail(where, '정답 누락');
  scanText(r, `${where} 정답`, String(answer));
  if (!Array.isArray(options)) {
    if (!allowEmptyChoices) r.fail(where, '보기가 배열이 아님');
    return;
  }
  if (!options.length && allowEmptyChoices) return;
  if (requireChoices && options.length !== requireChoices) {
    r.fail(where, `보기 ${requireChoices}개가 아님(${options.length})`);
  }
  const normed = options.map(norm);
  if (new Set(normed).size !== normed.length) r.fail(where, `보기 중복: ${JSON.stringify(options).slice(0, 80)}`);
  options.forEach((o, i) => scanText(r, `${where} 보기${i + 1}`, String(o)));
  const hits = normed.filter((o) => o === norm(answer)).length;
  if (hits !== 1) r.fail(where, `정답이 보기에 ${hits}개: "${answer}"`);
}

/** id·문제 문장 중복 감시기 (opts.promptWarn=true 면 문장 중복은 알림만) */
export function makeUniqueGuard(r, label, opts = {}) {
  const ids = new Map();
  const prompts = new Map();
  const promptHit = opts.promptWarn ? (w, m) => r.warn(w, m) : (w, m) => r.fail(w, m);
  return {
    id(id, where) {
      if (id == null || String(id).trim() === '') return r.fail(where, 'id 없음');
      if (ids.has(id)) r.fail(where, `id 중복: ${id} (앞: ${ids.get(id)})`);
      else ids.set(id, where);
    },
    prompt(prompt, where) {
      const p = norm(prompt);
      if (!p) return;
      if (prompts.has(p)) promptHit(where, `문제 문장 중복: "${p.slice(0, 40)}" (앞: ${prompts.get(p)})`);
      else prompts.set(p, where);
    },
    size() {
      return { ids: ids.size, prompts: prompts.size };
    },
  };
}

/* ──────────────────────────────────────────────────────────────
 * 미로 도달성 검사
 *  A) cells 형(n/e/s/w 벽) — 영고·말문클릭·플레이온
 *  B) walls 형(0/1 격자 + 문) — 배틀링고
 * ────────────────────────────────────────────────────────────── */

/** A) 시작점 → 모든 문 → 출구 BFS 도달. verifyEscapeReachability 를 그대로 쓴다. */
export function gateMazeCells(r, { courses, buildLevel, verifyReachability, courseOf, seeds }) {
  let checked = 0;
  let repaired = 0;
  for (const course of courses) {
    for (let i = 1; i <= seeds; i += 1) {
      const seed = i * 7919 + 13;
      let level;
      try {
        level = buildLevel(course.id, seed);
      } catch (e) {
        r.fail(`${course.id}#${seed}`, `미로 생성 실패: ${e.message}`);
        continue;
      }
      checked += 1;
      const reach = verifyReachability(level);
      if (!reach.ok) r.fail(`${course.id}#${seed}`, `도달 불가: ${(reach.unreachable || []).slice(0, 3).join(' / ')}`);
      if (reach.doorReachable && !reach.doorReachable.every(Boolean)) {
        r.fail(`${course.id}#${seed}`, `닿을 수 없는 문 ${reach.doorReachable.filter((x) => !x).length}개`);
      }
      if (reach.exitReachable === false) r.fail(`${course.id}#${seed}`, '출구 도달 불가');
      if (courseOf && level.doors && level.doors.length !== courseOf(course.id).doors) {
        r.fail(`${course.id}#${seed}`, `문 개수 ${level.doors.length} ≠ ${courseOf(course.id).doors}`);
      }
      if (level.repaired) repaired += 1;
    }
  }
  return { checked, repaired };
}

/** B) 배틀링고 — 문을 하나씩 열어 가며 모든 문·출구에 닿는지(validateEscapeMap) 확인 */
export function gateMazeWalls(r, { seeds, buildMap, validateMap }) {
  let checked = 0;
  let doors = 0;
  for (let seed = 1; seed <= seeds; seed += 1) {
    let map;
    try {
      map = buildMap(seed);
    } catch (e) {
      r.fail(`seed ${seed}`, `미로 생성 실패: ${e.message}`);
      continue;
    }
    checked += 1;
    const check = validateMap(map);
    if (!check.ok) r.fail(`seed ${seed}`, check.errors.slice(0, 4).join(' / '));
    doors += (map.doors || []).length;
  }
  // 같은 시드 → 같은 미로(대회 공정성)
  const a = buildMap(7);
  const b = buildMap(7);
  const sig = (m) => JSON.stringify((m.walls || []).map((row) => row.join(''))) + '|' + (m.doors || []).map((d) => `${d.x},${d.y},${d.tier}`).join(';');
  if (sig(a) !== sig(b)) r.fail('공정성', '같은 시드인데 미로가 다르게 생성됨');
  return { checked, doors };
}

/* ── 결과 출력 ─────────────────────────────────────────────── */
export function reportAndExit(r, { title }) {
  const errors = r.problems.length;
  const warnings = r.warnings.length;
  console.log('');
  console.log('─'.repeat(60));
  console.log(`${title}`);
  console.log(`검사 결과: ERROR ${errors}건 · WARN ${warnings}건`);
  if (warnings) {
    console.log('\n⚠️  경고(배포는 막지 않음)');
    r.warnings.slice(0, 20).forEach((msg) => console.log('  ·', msg));
    if (warnings > 20) console.log(`  … 외 ${warnings - 20}건`);
  }
  if (errors) {
    console.log('\n❌ 차단 — 아래 문제를 고쳐야 배포할 수 있습니다.');
    r.problems.slice(0, 60).forEach((msg) => console.log('  ·', msg));
    if (errors > 60) console.log(`  … 외 ${errors - 60}건`);
    process.exit(1);
  }
  console.log('✅ 0-error PASS — 배포해도 좋습니다.');
}
