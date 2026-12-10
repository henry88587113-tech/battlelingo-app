import { logVisit } from "@/lib/visit-fns";
import { referrerHost, resolveSource } from "@/lib/visit-source";

// 방문 집계(클라이언트): 페이지가 바뀔 때마다 서버에 방문 1건을 남긴다.
// 서버(server fn)가 Firebase RTDB arenaV5/publicStats/visits/{KST날짜}/ 에 기록하므로
// 로그인하지 않은 게스트도 그대로 집계된다.
// 유입경로는 utm_source → 유료 medium → document.referrer → 직접 접속 순으로 정하고,
// 한 세션 안에서는 처음 들어온 경로를 계속 쓴다(내부 이동으로 경로가 direct 로 바뀌지 않게).
// 예전(2026-12-05~06) 세션 단위 방문 카운터 경로. 관리자 대시보드가 지난 날짜를
// 이어서 보여줄 때만 읽는다. 새 방문은 모두 VISITS_ROOT(공개 방문 기록)로 쌓인다.
export const ANALYTICS_ROOT = "arenaV5/analytics/daily";

const VISITOR_KEY = "bl.visitor.id";
const ATTR_KEY = "bl.attr";

const readStorage = (storage, key) => {
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
};

const writeStorage = (storage, key, value) => {
  try {
    storage.setItem(key, value);
  } catch {
    /* 저장이 막힌 브라우저(시크릿 모드 등)에서는 그냥 건너뛴다. */
  }
};

function visitorId() {
  const saved = readStorage(window.localStorage, VISITOR_KEY);
  if (saved) return saved;
  const next =
    typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : `v-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  writeStorage(window.localStorage, VISITOR_KEY, next);
  return next;
}

function storedAttribution() {
  const raw = readStorage(window.sessionStorage, ATTR_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed.source === "string" ? parsed : null;
  } catch {
    return null;
  }
}

function saveAttribution(attr) {
  writeStorage(window.sessionStorage, ATTR_KEY, JSON.stringify(attr));
  return attr;
}

function attribution() {
  const params = new URLSearchParams(window.location.search);
  const utmSource = params.get("utm_source") || "";
  const utmMedium = params.get("utm_medium") || "";
  const utmCampaign = params.get("utm_campaign") || "";

  // 새 광고·홍보 링크로 들어오면 세션 귀속을 그 경로로 새로 잡는다.
  if (utmSource || utmMedium) {
    return saveAttribution({
      source: resolveSource({ utmSource, utmMedium }),
      referrer: referrerHost(document.referrer),
      campaign: utmCampaign.slice(0, 60),
      at: Date.now(),
    });
  }

  const stored = storedAttribution();
  if (stored) return stored;

  return saveAttribution({
    source: resolveSource({ referrer: document.referrer }),
    referrer: referrerHost(document.referrer),
    campaign: "",
    at: Date.now(),
  });
}

let lastKey = "";
let lastAt = 0;

// 화면(페이지) 1회 = PV 1건. 같은 페이지를 3초 안에 다시 부른 경우만 중복으로 본다.
export function trackPageView({ path, member } = {}) {
  try {
    if (typeof window === "undefined") return;
    // 에디터 미리보기(iframe) 안에서 열린 화면은 실제 방문이 아니므로 세지 않는다.
    if (window.top && window.top !== window.self) return;
    const pagePath = String(path || window.location.pathname || "/").slice(0, 120);
    const isMember = Boolean(member);
    const key = `${pagePath}|${isMember ? "m" : "g"}`;
    const now = Date.now();
    if (key === lastKey && now - lastAt < 3000) return;
    lastKey = key;
    lastAt = now;

    const attr = attribution();
    logVisit({
      data: {
        vid: visitorId(),
        viewId: `${now.toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
        path: pagePath,
        lang: /english/i.test(pagePath) ? "en" : "ko",
        source: attr.source,
        referrer: attr.referrer,
        campaign: attr.campaign,
        member: isMember,
      },
    }).catch(() => {
      /* 집계 실패는 조용히 무시한다. */
    });
  } catch {
    /* 집계 실패는 조용히 무시한다. */
  }
}
