// 👩‍🏫 교사 문제 세트 저장소.
//
//  · Firestore(`battlelingo-app-gh`) 의 `TeacherSet` 컬렉션 — 코드만 알면 다른 기기·학생 폰에서도
//    같은 세트로 게임·방탈출을 열 수 있다. (12/19 본 대회 데이터 `battle-lingo-v5` 와 완전히 분리)
//  · 이 브라우저 `localStorage` — 방금 올린 세트를 인터넷 없이도 바로 출제하고, 목록도 남긴다.
//
// 저장 모양(문서 1건):
//   { code, title, subject: "ko"|"en", language, count, questions: [...], author_name, author_email }
import { base44 } from "@/api/base44Client";
import { makeTeacherCode, normalizeTeacherCode, packTeacherQuestions, teacherSetStats } from "@/lib/teacherBankCore";

const ENTITY = "TeacherSet";
const MINE_KEY = "bl.teacher.sets.v1";
const SET_KEY = (code) => `bl.teacher.set.${normalizeTeacherCode(code)}`;

function readJson(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

/** 이 브라우저에서 만든 세트 목록(코드·제목만) — 인터넷이 없어도 보인다. */
export function myTeacherSets() {
  const list = readJson(MINE_KEY, []);
  return Array.isArray(list) ? list.filter((entry) => entry?.code) : [];
}

function rememberMine(entry) {
  const list = myTeacherSets().filter((row) => row.code !== entry.code);
  list.unshift({ code: entry.code, title: entry.title, subject: entry.subject, count: entry.count, savedAt: Date.now(), cloud: Boolean(entry.cloud) });
  writeJson(MINE_KEY, list.slice(0, 40));
}

function rememberQuestions(code, record) {
  if (!code) return;
  writeJson(SET_KEY(code), {
    code,
    title: record.title,
    subject: record.subject,
    language: record.language,
    count: record.count,
    questions: record.questions,
    cachedAt: Date.now(),
  });
}

export function forgetTeacherSet(code) {
  try {
    window.localStorage.removeItem(SET_KEY(normalizeTeacherCode(code)));
  } catch {
    /* 저장소를 못 써도 목록에서는 지운다 */
  }
  writeJson(
    MINE_KEY,
    myTeacherSets().filter((row) => row.code !== normalizeTeacherCode(code)),
  );
}

/** 이 브라우저에 캐시된 세트(인터넷 없이도 출제). */
export function cachedTeacherSet(code) {
  const record = readJson(SET_KEY(code), null);
  if (!record?.questions?.length) return null;
  return { ...record, code: normalizeTeacherCode(record.code || code), cached: true };
}

/** 세트를 만든다 — 코드를 붙이고 Firestore + localStorage 양쪽에 저장한다. */
export async function createTeacherSet({ title, subject = "ko", questions = [], author = null }) {
  const list = packTeacherQuestions(questions);
  if (!list.length) throw new Error("저장할 문항이 없습니다.");
  const code = makeTeacherCode();
  const record = {
    code,
    title: String(title || "").trim().slice(0, 60) || (subject === "en" ? "My question set" : "내 문제 세트"),
    subject: subject === "en" ? "en" : "ko",
    language: subject === "en" ? "en" : "ko",
    count: list.length,
    questions: list,
    author_name: String(author?.full_name || author?.nickname || author?.email || "").slice(0, 80),
    author_email: String(author?.email || "").toLowerCase(),
  };
  // localStorage 먼저 — Firestore 가 막혀도 이 브라우저에서는 바로 쓸 수 있다.
  rememberQuestions(code, record);
  rememberMine({ ...record, cloud: false });
  try {
    const saved = await base44.entities[ENTITY].create(record);
    rememberMine({ ...record, cloud: true });
    return { ...record, id: saved?.id || "", cloud: true };
  } catch (error) {
    console.warn("[teacherSet] Firestore 저장 실패 — 이 브라우저에만 저장했습니다", error?.message || error);
    return { ...record, id: "", cloud: false, cloudError: String(error?.message || error || "") };
  }
}

/** 코드로 세트를 찾는다 — 캐시 → Firestore 순. */
export async function findTeacherSetByCode(rawCode) {
  const code = normalizeTeacherCode(rawCode);
  if (!code) return null;
  const cached = cachedTeacherSet(code);
  if (cached) return cached;
  try {
    const page = await base44.entities[ENTITY].filter({ code }, { limit: 1 });
    const record = (page.items || [])[0];
    if (record?.questions?.length) {
      const normalized = { ...record, code, count: record.questions.length };
      rememberQuestions(code, normalized);
      return { ...normalized, cached: false };
    }
  } catch (error) {
    console.warn("[teacherSet] Firestore 조회 실패", error?.message || error);
  }
  return null;
}

/** 내 세트 목록 — 이 브라우저에서 만든 것 + Firestore 최근 것(같은 코드는 한 번만). */
export async function listTeacherSets(limit = 40) {
  const mine = myTeacherSets();
  let cloud = [];
  try {
    const page = await base44.entities[ENTITY].list({ sort: "-created_date", limit });
    cloud = (page.items || []).filter((row) => row?.code && row?.questions?.length);
  } catch {
    cloud = [];
  }
  // 같은 코드라도 Firestore 문서 id를 반드시 붙인다 — 삭제·갱신이 id로 이어진다.
  const cloudByCode = new Map(cloud.map((row) => [normalizeTeacherCode(row.code), row]));
  const seen = new Set();
  const out = [];
  for (const row of [...mine, ...cloud]) {
    const code = normalizeTeacherCode(row.code);
    if (!code || seen.has(code)) continue;
    seen.add(code);
    const cloudRow = cloudByCode.get(code);
    const stats = teacherSetStats(row.questions || cloudRow?.questions || []);
    out.push({
      id: cloudRow?.id || row.id || "",
      code,
      title: row.title || cloudRow?.title || "내 문제 세트",
      subject: (row.subject || cloudRow?.subject) === "en" ? "en" : "ko",
      count: row.count || cloudRow?.count || stats.total,
      mine: mine.some((entry) => entry.code === code),
      cloud: Boolean(cloudRow?.id || row.id),
      createdAt: row.created_at || row.created_date || cloudRow?.created_date || row.savedAt || "",
    });
  }
  return out;
}

/** 세트를 지운다 — Firestore 문서와 이 브라우저 저장본을 함께 지우고, 실제로 지워졌는지 확인한다. */
export async function deleteTeacherSet(set) {
  const code = normalizeTeacherCode(set?.code);
  forgetTeacherSet(code);
  const result = { deleted: 0, error: "" };
  const removeByCode = async () => {
    const page = await base44.entities[ENTITY].filter({ code }, { limit: 5 });
    const items = (Array.isArray(page) ? page : page.items || []).filter((record) => record?.id);
    for (const record of items) {
      await base44.entities[ENTITY].delete(record.id);
      result.deleted += 1;
    }
    return items.length;
  };
  try {
    // 1) 목록이 준 문서 id로 바로 지운다.
    if (set?.id) {
      await base44.entities[ENTITY].delete(set.id);
      result.deleted += 1;
    }
    // 2) 코드로 한 번 더 찾아 지운다(목록 캐시·다른 기기에서 만든 문서 포함).
    await removeByCode();
    // 3) 정말 지워졌는지 확인 — 남아 있으면 한 번 더(강제 재조회).
    const left = await base44.entities[ENTITY].filter({ code }, { limit: 5 });
    const remaining = (Array.isArray(left) ? left : left.items || []).filter((record) => record?.id);
    if (remaining.length) await removeByCode();
  } catch (error) {
    result.error = String(error?.message || error);
    console.warn("[teacherSet] 삭제 실패", result.error);
  }
  return result;
}
