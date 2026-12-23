// 방문 유입경로 분류표. 클라이언트(집계)와 관리자 대시보드(표시)가 같은 이름을 쓴다.
export const VISITS_ROOT = "arenaV5/publicStats/visits";

export const SOURCE_LIST = [
  { key: "youtube", label: "유튜브", color: "#f87171" },
  { key: "shorts", label: "유튜브 쇼츠", color: "#fb923c" },
  { key: "instagram", label: "인스타그램", color: "#e879f9" },
  { key: "tiktok", label: "틱톡", color: "#22d3ee" },
  { key: "facebook", label: "페이스북", color: "#60a5fa" },
  { key: "x", label: "X (트위터)", color: "#cbd5e1" },
  { key: "threads", label: "스레드", color: "#a78bfa" },
  { key: "naver", label: "네이버", color: "#34d399" },
  { key: "daum", label: "다음", color: "#fbbf24" },
  { key: "google", label: "구글 검색", color: "#38bdf8" },
  { key: "kakao", label: "카카오", color: "#facc15" },
  { key: "band", label: "밴드", color: "#4ade80" },
  { key: "ads", label: "광고 (유료)", color: "#fb7185" },
  { key: "direct", label: "직접 접속", color: "#64748b" },
  { key: "other", label: "기타", color: "#475569" },
];

const BY_KEY = new Map(SOURCE_LIST.map((row) => [row.key, row]));

export function sourceLabel(key) {
  return BY_KEY.get(key)?.label || `기타 (${key})`;
}

export function sourceColor(key) {
  return BY_KEY.get(key)?.color || "#475569";
}

export function sourceOrder(key) {
  const index = SOURCE_LIST.findIndex((row) => row.key === key);
  return index < 0 ? SOURCE_LIST.length : index;
}

// utm_source 값과 흔한 표기를 하나의 키로 모은다.
const ALIAS = {
  youtube: "youtube",
  yt: "youtube",
  youtubechannel: "youtube",
  "youtube.com": "youtube",
  ytb: "youtube",
  shorts: "shorts",
  short: "shorts",
  ytshorts: "shorts",
  "youtube-shorts": "shorts",
  instagram: "instagram",
  insta: "instagram",
  ig: "instagram",
  "instagram.com": "instagram",
  reels: "instagram",
  facebook: "facebook",
  fb: "facebook",
  "facebook.com": "facebook",
  meta: "facebook",
  tiktok: "tiktok",
  tt: "tiktok",
  "tiktok.com": "tiktok",
  x: "x",
  twitter: "x",
  "twitter.com": "x",
  "x.com": "x",
  tweet: "x",
  threads: "threads",
  "threads.net": "threads",
  naver: "naver",
  "naver.com": "naver",
  blog: "naver",
  "blog.naver": "naver",
  cafe: "naver",
  daum: "daum",
  "daum.net": "daum",
  tistory: "daum",
  google: "google",
  "google.com": "google",
  googlesearch: "google",
  kakao: "kakao",
  kakaoopenchat: "kakao",
  "open.kakao": "kakao",
  band: "band",
  "band.us": "band",
  ads: "ads",
  ad: "ads",
  adwords: "ads",
  "google-ads": "ads",
  googleads: "ads",
  ppc: "ads",
  cpc: "ads",
  metaads: "ads",
  "naver-ads": "ads",
  newsletter: "other",
  email: "other",
};

const HOST_MAP = [
  ["youtube.com", "youtube"],
  ["youtu.be", "youtube"],
  ["instagram.com", "instagram"],
  ["ig.me", "instagram"],
  ["facebook.com", "facebook"],
  ["fb.me", "facebook"],
  ["fb.com", "facebook"],
  ["tiktok.com", "tiktok"],
  ["twitter.com", "x"],
  ["x.com", "x"],
  ["t.co", "x"],
  ["threads.net", "threads"],
  ["threads.com", "threads"],
  ["naver.com", "naver"],
  ["daum.net", "daum"],
  ["kakao.com", "kakao"],
  ["band.us", "band"],
  ["band.com", "band"],
];

const SELF_HOSTS = ["battlelingo.com", "henry88587113-tech.github.io", "base44.com", "base44.app", "battle-lingo-arena.base44.app"];

// utm_source 로 들어온 임의 캠페인 이름도 키로 쓸 수 있게 하는 형식 제한.
const SAFE_SOURCE = /^[a-z0-9._-]{2,24}$/;

const PAID_MEDIUMS = new Set(["cpc", "ppc", "paid", "paid_social", "paid-search", "display", "ads", "ad", "banner"]);

function hostOfUrl(value) {
  const text = String(value || "").trim();
  if (!text) return "";
  // utm_source 에 "youtube.com" 처럼 도메인만 적힌 경우도 호스트로 읽는다.
  const candidate = /^[a-z]+:\/\//i.test(text) ? text : `https://${text}`;
  try {
    return new URL(candidate).hostname.replace(/^www\./i, "").toLowerCase();
  } catch {
    return "";
  }
}

function hostMatches(host, domain) {
  return host === domain || host.endsWith(`.${domain}`);
}

export function sourceFromReferrer(referrer) {
  const host = hostOfUrl(referrer);
  if (!host) return "";
  if (SELF_HOSTS.some((domain) => hostMatches(host, domain))) return "";
  let path = "";
  try {
    path = new URL(referrer).pathname.toLowerCase();
  } catch {
    path = "";
  }
  if (hostMatches(host, "youtube.com") || hostMatches(host, "youtu.be")) {
    return path.includes("/shorts") ? "shorts" : "youtube";
  }
  if (hostMatches(host, "google.co") || host.startsWith("google.") || host.includes(".google.")) return "google";
  for (const [domain, key] of HOST_MAP) {
    if (hostMatches(host, domain)) return key;
  }
  return "other";
}

export function sourceFromUtm(utmSource, utmMedium) {
  const raw = String(utmSource || "").trim().toLowerCase().replace(/^https?:\/\//i, "");
  const compact = raw.replace(/[\s_-]+/g, "");
  const medium = String(utmMedium || "").trim().toLowerCase();
  let key = ALIAS[raw] || ALIAS[compact] || "";
  if (!key) {
    const host = hostOfUrl(raw);
    key = hostFromMap(host);
  }
  if (key === "youtube" && medium.includes("short")) return "shorts";
  if (key) return key;
  if (PAID_MEDIUMS.has(medium)) return "ads";
  // 모르는 utm_source 는 그 이름을 그대로 남겨 "기타 (이름)"으로 보여 준다.
  return SAFE_SOURCE.test(raw) ? raw : "";
}

function hostFromMap(host) {
  if (!host) return "";
  if (hostMatches(host, "youtube.com") || hostMatches(host, "youtu.be")) return "youtube";
  if (host.startsWith("google.") || host.includes(".google.")) return "google";
  for (const [domain, key] of HOST_MAP) {
    if (hostMatches(host, domain)) return key;
  }
  return "";
}

// 우선순위: utm_source → 유료 medium → document.referrer → 직접 접속.
export function resolveSource({ utmSource, utmMedium, referrer } = {}) {
  const fromUtm = sourceFromUtm(utmSource, utmMedium);
  if (fromUtm) return fromUtm;
  const fromRef = sourceFromReferrer(referrer);
  if (fromRef) return fromRef;
  if (String(utmSource || "").trim() || String(utmMedium || "").trim()) return "other";
  return "direct";
}

export function referrerHost(referrer) {
  const host = hostOfUrl(referrer);
  if (!host) return "";
  if (SELF_HOSTS.some((domain) => hostMatches(host, domain))) return "";
  return host.slice(0, 80);
}
