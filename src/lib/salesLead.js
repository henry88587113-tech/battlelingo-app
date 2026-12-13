/**
 * 배틀링고 대회 대여 신청 → 통합 영업센터(playon-academy Firestore) sales_leads 저장.
 *
 * 배틀링고 GitHub 배포판은 자체 Firebase(battlelingo-app-gh)를 쓰므로,
 * 영업센터 쪽은 Firebase SDK 앱을 하나 더 띄우지 않고 REST 로 바로 쓴다.
 * (playon-academy 규칙: 익명 세션만 있으면 sales_leads 쓰기 허용)
 *
 * 영업사원 링크: https://…/battlelingo-app/rental?ref=사원코드
 */
const API_KEY = "AIzaSyC9HzfiqS21HlJfK31lkr7YpIV4HLUTMqQ";
const FIRESTORE = "https://firestore.googleapis.com/v1/projects/playon-academy/databases/(default)/documents";

const REF_KEY = "bl_sales_ref_v1";
const REF_KEEP_MS = 90 * 24 * 60 * 60 * 1000;

export function captureSalesRef() {
  let code = "";
  try {
    code = new URLSearchParams(window.location.search).get("ref") || "";
    if (!code) {
      const hash = window.location.hash || "";
      const qi = hash.indexOf("?");
      if (qi >= 0) code = new URLSearchParams(hash.slice(qi + 1)).get("ref") || "";
    }
    if (code) localStorage.setItem(REF_KEY, JSON.stringify({ code: code.trim(), at: Date.now() }));
  } catch (e) { /* 무시 */ }
  return getSalesRef();
}

export function getSalesRef() {
  try {
    const saved = JSON.parse(localStorage.getItem(REF_KEY) || "null");
    if (saved && saved.code && Date.now() - Number(saved.at || 0) < REF_KEEP_MS) return saved.code;
  } catch (e) { /* 무시 */ }
  return "";
}

let tokenPromise = null;

function anonToken() {
  if (tokenPromise) return tokenPromise;
  tokenPromise = fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${API_KEY}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ returnSecureToken: true }),
  })
    .then((res) => res.json().then((data) => (data && data.idToken ? data.idToken : Promise.reject(new Error(data?.error?.message || "auth_failed")))))
    .catch((error) => {
      tokenPromise = null;
      throw error;
    });
  return tokenPromise;
}

function toFields(record) {
  const fields = {};
  Object.entries(record).forEach(([key, value]) => {
    if (value === undefined || value === null) return;
    if (typeof value === "boolean") fields[key] = { booleanValue: value };
    else if (typeof value === "number") fields[key] = { integerValue: String(Math.round(value)) };
    else fields[key] = { stringValue: String(value) };
  });
  return fields;
}

/**
 * 대회 대여 신청을 영업센터 sales_leads(type:'battlelingo')로도 보낸다.
 * 실패해도 원래 대여 신청은 이미 저장됐으므로 화면을 막지 않는다.
 */
export async function sendBattlelingoSalesLead(lead) {
  try {
    const token = await anonToken();
    const now = new Date().toISOString();
    const record = {
      type: "battlelingo",
      brand: "배틀링고",
      status: "new",
      source: "battlelingo_rental",
      refCode: lead.refCode || getSalesRef(),
      name: lead.name || "",
      phone: lead.phone || "",
      email: lead.email || "",
      program: lead.program || "대회 대여",
      orgName: lead.orgName || "",
      memo: lead.memo || "",
      preferredCallTime: lead.preferredCallTime || "",
      page: "battlelingo_rental",
      createdAt: now,
      updatedAt: now,
    };
    const res = await fetch(`${FIRESTORE}/sales_leads`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ fields: toFields(record) }),
    });
    if (!res.ok) return { ok: false, error: `http_${res.status}` };
    const data = await res.json();
    return { ok: true, id: String(data?.name || "").split("/").pop() };
  } catch (error) {
    return { ok: false, error: error?.message || "save_failed" };
  }
}
