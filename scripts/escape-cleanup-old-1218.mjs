/**
 * escape-cleanup-old-1218.mjs — 배틀링고 이식판(battlelingo-app-gh)의 오래된 방탈출 방 이력 일괄 삭제
 *   · 대상: _rt 컬렉션에서 path 가 `arenaV5/escape/rooms/*` · `lobby/*` · `results/*` 인 문서 전부
 *   · 보존: 성헌님이 학생들과 진행하신 방 `EHUDT9` (rooms·lobby·results 모두 그대로 둔다)
 *   · 본 대회(6b1656b5a577e5fc7dee2f4e)는 다른 Firebase 프로젝트(battle-lingo-v5)라 이 스크립트가 건드리지 않는다.
 *
 * 사용: node scripts/escape-cleanup-old-1218.mjs          (미리보기 — 지울 개수만 센다)
 *       node scripts/escape-cleanup-old-1218.mjs --apply  (실제 삭제)
 */
const KEY = process.env.FS_KEY || 'AIzaSyC8pjfIjxip0xc-PY9Dl-HSU4YHv-raXGM';
const PROJECT = 'battlelingo-app-gh';
const base = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`;
const APPLY = process.argv.includes('--apply');
const KEEP = new Set(String(process.env.KEEP || 'EHUDT9').toUpperCase().split(',').map((s) => s.trim()).filter(Boolean));

async function listEscapeDocs() {
  const out = [];
  let token = '';
  do {
    const url = `${base}/_rt?key=${KEY}&pageSize=300${token ? `&pageToken=${token}` : ''}`;
    const res = await fetch(url);
    const data = await res.json();
    if (data.error) throw new Error(`list _rt: ${data.error.message}`);
    for (const d of data.documents || []) {
      const id = d.name.split('/').pop();
      const p = d.fields?.path?.stringValue || d.fields?.p?.stringValue || '';
      if (p.startsWith('arenaV5/escape/')) out.push({ id, name: d.name, path: p });
    }
    token = data.nextPageToken || '';
  } while (token);
  return out;
}

function codeOf(path) {
  const m = String(path).match(/^arenaV5\/escape\/(?:rooms|lobby|results)\/([A-Z0-9]+)/);
  return m ? m[1] : '';
}

const docs = await listEscapeDocs();
const keep = docs.filter((d) => KEEP.has(codeOf(d.path)));
const targets = docs.filter((d) => !KEEP.has(codeOf(d.path)));
const codes = new Set(targets.map((d) => codeOf(d.path)).filter(Boolean));
console.log(`arenaV5/escape _rt 문서: 전체 ${docs.length} · 보존(${[...KEEP].join(',')}) ${keep.length} · 삭제 대상 ${targets.length} (방 ${codes.size}개)`);

if (!APPLY) {
  console.log('미리보기 — 실제로 지우려면 --apply');
  console.log('대상 방 코드:', [...codes].sort().join(' '));
} else {
  // Firestore :commit 으로 500개씩 묶어 삭제
  let deleted = 0;
  for (let i = 0; i < targets.length; i += 500) {
    const chunk = targets.slice(i, i + 500);
    const writes = chunk.map((d) => ({ delete: d.name }));
    const res = await fetch(`${base}:commit?key=${KEY}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ writes }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok || body.error) {
      console.log(`chunk ${i} 실패:`, res.status, body.error?.message || '');
      // 실패한 묶음은 하나씩 지워 본다
      for (const d of chunk) {
        const r = await fetch(`${base}/_rt/${d.id}?key=${KEY}`, { method: 'DELETE' });
        if (r.ok || r.status === 404) deleted += 1;
      }
    } else {
      deleted += chunk.length;
    }
    console.log(`  삭제 ${Math.min(i + 500, targets.length)}/${targets.length}`);
  }
  const after = await listEscapeDocs();
  const afterKeep = after.filter((d) => KEEP.has(codeOf(d.path))).length;
  console.log(`✅ 삭제 완료 · 요청 ${deleted}건 · 남은 escape 문서 ${after.length} (보존 ${afterKeep}건)`);
}
