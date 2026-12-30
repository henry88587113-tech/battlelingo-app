// 국적 표시에 쓰는 국가 목록과 국기 헬퍼. 프로필·방·중계가 같은 코드 체계를 쓴다.
export const COUNTRIES = [
  { code: "KR", ko: "대한민국", en: "South Korea" },
  { code: "US", ko: "미국", en: "United States" },
  { code: "JP", ko: "일본", en: "Japan" },
  { code: "CN", ko: "중국", en: "China" },
  { code: "VN", ko: "베트남", en: "Vietnam" },
  { code: "TH", ko: "태국", en: "Thailand" },
  { code: "PH", ko: "필리핀", en: "Philippines" },
  { code: "ID", ko: "인도네시아", en: "Indonesia" },
  { code: "MY", ko: "말레이시아", en: "Malaysia" },
  { code: "MN", ko: "몽골", en: "Mongolia" },
  { code: "TW", ko: "대만", en: "Taiwan" },
  { code: "HK", ko: "홍콩", en: "Hong Kong" },
  { code: "IN", ko: "인도", en: "India" },
  { code: "RU", ko: "러시아", en: "Russia" },
  { code: "UZ", ko: "우즈베키스탄", en: "Uzbekistan" },
  { code: "KZ", ko: "카자흐스탄", en: "Kazakhstan" },
  { code: "AU", ko: "호주", en: "Australia" },
  { code: "GB", ko: "영국", en: "United Kingdom" },
  { code: "FR", ko: "프랑스", en: "France" },
  { code: "DE", ko: "독일", en: "Germany" },
  { code: "ES", ko: "스페인", en: "Spain" },
  { code: "BR", ko: "브라질", en: "Brazil" },
  { code: "MX", ko: "멕시코", en: "Mexico" },
  { code: "CA", ko: "캐나다", en: "Canada" },
  { code: "EG", ko: "이집트", en: "Egypt" },
  { code: "TR", ko: "튀르키예", en: "Türkiye" },
  { code: "MM", ko: "미얀마", en: "Myanmar" },
  { code: "NP", ko: "네팔", en: "Nepal" },
  { code: "KH", ko: "캄보디아", en: "Cambodia" },
  { code: "LA", ko: "라오스", en: "Laos" },
  { code: "NG", ko: "나이지리아", en: "Nigeria" },
];

// 2026-12-30 (R16-1 P1③): 빈 값·미등록 국가에 "KR" 을 억지로 붙이지 않는다.
// (나이지리아 선수 노드가 기본값 "KR" 로 굳어 중계에 🇰🇷 가 뜨던 버그)
// 빈 값은 "" — 국기를 숨기고, 국가명 표시는 중립 문구를 쓴다.
export const DEFAULT_COUNTRY = "KR"; // 호환용 상수(더 이상 빈 값의 기본값으로 쓰지 않는다)
export const UNKNOWN_COUNTRY = { code: "", ko: "국가 미설정", en: "Not set" };

const BY_CODE = new Map(COUNTRIES.map((item) => [item.code, item]));

export function normalizeCountry(code) {
  const key = String(code || "").trim().toUpperCase();
  return BY_CODE.has(key) ? key : "";
}

export function countryOf(code) {
  return BY_CODE.get(normalizeCountry(code)) || UNKNOWN_COUNTRY;
}

// KR → 🇰🇷 (지역 표시 문자 2개). 빈 값이면 "" — 국기 없음.
export function flagEmoji(code) {
  const cc = normalizeCountry(code);
  if (!cc) return "";
  return String.fromCodePoint(...[...cc].map((char) => 0x1f1e6 + char.charCodeAt(0) - 65));
}

export function flagUrl(code, width = 40) {
  const cc = normalizeCountry(code);
  if (!cc) return "";
  return `https://flagcdn.com/w${width}/${cc.toLowerCase()}.png`;
}