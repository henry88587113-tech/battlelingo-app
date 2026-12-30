import { SIM_RELAY, hash32, seededRandom } from "@/lib/tournament";
import { relayLabelOf } from "@/lib/relay";
import { GAME_MAP, gameTitleOf } from "@/lib/games";
import { tournamentStage } from "@/lib/categories";
import { decideWinner } from "@/lib/winner";
import { normalizeCountry } from "@/lib/countries";
import { liveScoreBoard, playerCardScore, savedTotalOf } from "@/lib/scoreMath";
import { botLivePlayers } from "@/lib/botLiveScore";

// 등록된 스폰서 배너가 하나도 없을 때만 쓰는 BattleLingo 자체 배너.
// (타사 로고는 절대 넣지 않는다 — 운영진이 관리자에서 등록한 배너만 방송에 나간다)
export const DEFAULT_SPONSORS = [
  {
    brand: "BATTLE LINGO",
    headline: "BATTLELINGO 한국어 월드컵",
    subcopy: "언어로 세계를 정복하라",
    accent: "#e6c46a",
  },
  {
    brand: "말문클릭",
    headline: "매일 10분, 실전 한국어 반복 학습",
    subcopy: "malmoonclick.com",
    accent: "#22d3ee",
  },
  {
    brand: "영고",
    headline: "초·중등 영어 교재 기반 학습 게임",
    subcopy: "younggo.kr",
    accent: "#a78bfa",
  },
  {
    brand: "플레이온",
    headline: "학원 관리·AI 아바타 튜터 플랫폼",
    subcopy: "playon-academy",
    accent: "#34d399",
  },
  {
    brand: "코리언클릭 국제교육원",
    headline: "해외 학습자를 위한 한국어 교육 파트너",
    subcopy: "KoreanClick",
    accent: "#f472b6",
  },
];

const FAMILY = {
  listening: "listen",
  "listening-dictation": "listen",
  typing: "type",
  "verb-typing": "type",
  "sentence-order": "order",
};

export function familyOf(gameId) {
  return FAMILY[gameId] || "choice";
}

export const PHASES = {
  listen: ["듣기", "선택", "제출"],
  type: ["보기", "입력", "제출"],
  order: ["보기", "배열", "제출"],
  choice: ["보기", "선택", "제출"],
};

// H-1: 영어(en) 대회 중계는 라벨까지 전부 영어로 나간다(한국어 혼입 0건).
export const PHASES_EN = {
  listen: ["Listen", "Choose", "Submit"],
  type: ["Read", "Type", "Submit"],
  order: ["Read", "Arrange", "Submit"],
  choice: ["Read", "Choose", "Submit"],
};

const STAGE_EN_LABELS = {
  "참가 신청": "Entry",
  "예선": "Qualifier",
  "TOP100": "Top 100",
  "TOP32": "Top 32",
  "32강 조별리그": "Group Stage",
  "32강": "Round of 32",
  "16강": "Round of 16",
  "8강": "Quarterfinals",
  "4강": "Semifinals",
  "3·4위전": "Third Place",
  "결승": "Final",
};

// 2026-12-24 (항목 #9): 상단 헤더 단계 배지가 늘 "본선 예선"으로 박혀 있었다 —
// 실제 경기의 round_label / stage_key / match_key / 방 제목에서 단계를 읽는다.
const STAGE_KO_BY_KEY = {
  R64: "64강",
  R32: "32강",
  R16: "16강",
  QF: "8강",
  SF: "4강",
  FINAL: "결승",
  ENTRY: "참가 신청",
  QUALIFIER: "예선",
};

export function stageKoOf({ match = null, room = null, tournament = null } = {}) {
  const label = String(match?.round_label || room?.round_label || "").trim();
  if (label) return label;
  const key = String(match?.stage_key || match?.match_key || "").trim().toUpperCase();
  if (key) {
    if (/^SF3|3RD|THIRD/.test(key)) return "3·4위전";
    const prefix = key.split("-")[0].replace(/S$/g, "");
    if (STAGE_KO_BY_KEY[prefix]) return STAGE_KO_BY_KEY[prefix];
    if (prefix.startsWith("R")) return `${prefix.slice(1)}강`;
  }
  // 방 제목: "… · 16강 R16-1" / "… · 결승 FINAL-1" / "… · 3·4위전 SF3-1"
  const fromTitle = String(room?.title || "").match(/·\s*(참가 신청|예선|32강 조별리그|32강|16강|8강|4강|3·4위전|결승)(?=\s|$|·)/);
  if (fromTitle) return fromTitle[1];
  if (tournament) return tournamentStage(tournament);
  return "";
}

// 결승(최종 우승) 경기인가 — stage_key==="FINAL" 또는 match_key가 FINAL… 이거나 round_label="결승".
export function isFinalStageOf({ match = null, room = null } = {}) {
  const stageKey = String(match?.stage_key || "").trim().toUpperCase();
  const matchKey = String(match?.match_key || "").trim().toUpperCase();
  const label = String(match?.round_label || room?.round_label || "").trim();
  if (stageKey === "FINAL" || /^FINAL(-|$)/.test(matchKey)) return true;
  if (label === "결승") return true;
  return /·\s*결승(?=\s|$|·)/.test(String(room?.title || ""));
}

function stageLabelFor(tournament, lang, stageKo = "") {
  if (!tournament) return lang === "en" ? "Friendly Match" : "친선 매치";
  const ko = stageKo || tournamentStage(tournament);
  if (lang !== "en") return `본선 ${ko}`;
  return `Main Bracket · ${STAGE_EN_LABELS[ko] || ko}`;
}

export function viewersFor(code) {
  const seed = String(code || "BATTLE");
  let hash = 7;
  for (let i = 0; i < seed.length; i += 1) hash = (hash * 31 + seed.charCodeAt(i)) % 9973;
  return 1800 + (hash % 900);
}

// 언어별 배너 오버라이드 ---------------------------------------------------------
// 배너에 translations: { en: { brand, headline, subcopy, image, link }, vi: {...} } 를 두면
// 상단 언어 선택기(lang)에 맞춰 그 언어의 이미지와 문구를 쓴다.
// 그 언어가 없으면 원래(한국어/영어) 값 → en 순서로 안전하게 폴백한다.
// 스폰서 배너 다국어: ko·en·id·ar·ja·zh·my·vi 8개 언어(앱 언어 선택기와 동일)
export const AD_LANGS = ["ko", "en", "id", "ar", "ja", "zh", "my", "vi"];

export function normalizeAdLang(lang) {
  const code = String(lang || "").trim().toLowerCase();
  return AD_LANGS.includes(code) ? code : "ko";
}

export function localizedBanner(item, lang) {
  const code = normalizeAdLang(lang);
  const table = item && typeof item.translations === "object" && item.translations ? item.translations : {};
  const own = table[code] && typeof table[code] === "object" ? table[code] : {};
  const english = table.en && typeof table.en === "object" ? table.en : {};
  const pick = (key) => {
    const value = own[key];
    if (typeof value === "string" && value.trim()) return value.trim();
    const base = item ? item[key] : "";
    if (typeof base === "string" && base.trim()) return base.trim();
    const fallback = english[key];
    return typeof fallback === "string" ? fallback.trim() : "";
  };
  return {
    brand: pick("brand"),
    headline: pick("headline"),
    subcopy: pick("subcopy"),
    image: pick("image"),
    link: pick("link"),
  };
}

// 관리자 모드에서 등록한 스폰서 배너: 활성(active)만, order 순서대로 방송에 노출한다.
// 등록된 배너가 하나도 없을 때만 기본 배너로 폴백한다.
// 기본(폴백) 스폰서 카드의 영어 문구 — 영어 중계에서 한국어 기본 문구가 새지 않게.
// (재검수 지적: 영어 결승 중계 보드 스폰서 카드에 "한국어 월드컵 / 언어로 세계를 정복하라"가 그대로 노출)
const DEFAULT_SPONSORS_EN = [
  { brand: "BATTLE LINGO", headline: "BATTLELINGO Korean World Cup", subcopy: "Conquer the world with language" },
  { brand: "Malmoonclick", headline: "10 minutes a day, practical Korean practice", subcopy: "malmoonclick.com" },
  { brand: "Younggo", headline: "English learning games built on school textbooks", subcopy: "younggo.kr" },
  { brand: "PlayOn", headline: "Academy management · AI avatar tutor platform", subcopy: "playon-academy" },
  { brand: "KoreanClick Institute", headline: "Korean language education partner for global learners", subcopy: "KoreanClick" },
];

export function sponsorsOf(config, lang = "ko") {
  const list = (config?.sponsors || [])
    .filter((item) => item && (item.image || item.headline || item.brand || item.translations))
    // 노출 위치를 지정한 배너는 중계(또는 전체 공통)일 때만 방송 캐러셀에 나간다.
    .filter((item) => {
      const placements = Array.isArray(item.placements) ? item.placements.filter(Boolean) : [];
      return !placements.length || placements.includes("broadcast") || placements.includes("site");
    })
    .map((item, index) => ({
      brand: localizedBanner(item, lang).brand,
      headline: localizedBanner(item, lang).headline,
      subcopy: localizedBanner(item, lang).subcopy,
      accent: item.accent || "#22d3ee",
      image: localizedBanner(item, lang).image,
      link: localizedBanner(item, lang).link,
      active: item.active !== false,
      order: Number.isFinite(Number(item.order)) ? Number(item.order) : index,
      index,
    }))
    .filter((item) => item.active)
    .sort((a, b) => a.order - b.order || a.index - b.index);
  if (list.length) return list;
  if (normalizeAdLang(lang) === "en") return DEFAULT_SPONSORS.map((item, index) => ({ ...item, ...(DEFAULT_SPONSORS_EN[index] || {}) }));
  return DEFAULT_SPONSORS;
}

// ---------------------------------------------------------------- 사이트 광고 배너
// 관리자 모드(BroadcastConfig.sponsors)에서 배너마다 노출 위치(placements)를 고른다.
// 위치를 지정하지 않은 예전 배너는 중계 오른쪽 스폰서로만 나가 방송 화면이 그대로 유지된다.
export const AD_PLACEMENTS = [
  { id: "broadcast", label: "중계 오른쪽 스폰서", short: "중계" },
  { id: "home", label: "홈 배너", short: "홈" },
  { id: "room", label: "매치룸 대기·결과", short: "매치룸" },
  { id: "rankings", label: "랭킹", short: "랭킹" },
  { id: "community", label: "글로벌 커뮤니티", short: "커뮤니티" },
  { id: "site", label: "전체 사이트 공통", short: "전체" },
];

export const AD_PLACEMENT_IDS = AD_PLACEMENTS.map((placement) => placement.id);
export const DEFAULT_AD_PLACEMENT = "broadcast";

export function adPlacementLabel(id) {
  return AD_PLACEMENTS.find((placement) => placement.id === id)?.short || id;
}

export function adPlacementsOf(sponsor) {
  const list = Array.isArray(sponsor?.placements)
    ? sponsor.placements.map((value) => String(value || "").trim()).filter((value) => AD_PLACEMENT_IDS.includes(value))
    : [];
  return list.length ? Array.from(new Set(list)) : [DEFAULT_AD_PLACEMENT];
}

// 클릭 링크는 http(s)만 연다.
export function safeAdLink(link) {
  const value = String(link || "").trim();
  if (!value) return "";
  const lower = value.toLowerCase();
  return lower.startsWith("http://") || lower.startsWith("https://") ? value : "";
}

// 특정 위치(placement)에 켜진 배너만 순서대로 돌려준다. 0개면 빈 배열 → 슬롯은 아예 숨김.
export function adsFor(config, placement, lang = "ko") {
  const wanted = String(placement || "");
  return (config?.sponsors || [])
    .filter((sponsor) => sponsor && (sponsor.image || sponsor.headline || sponsor.brand || sponsor.translations))
    .filter((sponsor) => sponsor.active !== false)
    .map((sponsor, index) => ({
      brand: localizedBanner(sponsor, lang).brand,
      headline: localizedBanner(sponsor, lang).headline,
      subcopy: localizedBanner(sponsor, lang).subcopy,
      accent: sponsor.accent || "#22d3ee",
      image: localizedBanner(sponsor, lang).image,
      link: safeAdLink(localizedBanner(sponsor, lang).link),
      placements: adPlacementsOf(sponsor),
      order: Number.isFinite(Number(sponsor.order)) ? Number(sponsor.order) : index,
      index,
    }))
    .filter((ad) => ad.placements.includes(wanted) || ad.placements.includes("site"))
    .sort((a, b) => a.order - b.order || a.index - b.index)
    .slice(0, 6);
}

export function audienceStats(responses) {
  const rows = (responses || []).filter((row) => row && row.team);
  const rate = (team) => {
    const subset = rows.filter((row) => row.team === team);
    if (!subset.length) return 0;
    return Math.round((subset.filter((row) => row.correct).length / subset.length) * 100);
  };
  const correct = rows.filter((row) => row.correct).length;
  return {
    red: rate("red"),
    blue: rate("blue"),
    total: rows.length ? Math.round((correct / rows.length) * 100) : 0,
    responses: rows.length,
  };
}

const DEMO_ROOM = {
  id: "demo",
  code: "BL2026",
  title: "배틀링고 한국어 챔피언십 · 본선 8강",
  mode: "3v3",
  format: "relay5",
  status: "live",
  round_index: 4,
  round_label: "8강",
  relay_games: ["typing", "sentence-order", "fill-blank", "listening", "verb-typing"],
  game_type: "listening",
  red_label: "세종",
  blue_label: "한글",
  red_names: ["김하늘", "이도윤", "박서연"],
  red_emails: ["demo-red1@battlelingo.kr", "demo-red2@battlelingo.kr", "demo-red3@battlelingo.kr"],
  blue_names: ["최민준", "정하린", "강태오"],
  blue_emails: ["demo-blue1@battlelingo.kr", "demo-blue2@battlelingo.kr", "demo-blue3@battlelingo.kr"],
  red_score: 12,
  blue_score: 9,
};

// 시연용 경기 기록 — 선수 카드의 개인 점수 합계가 팀 스코어(12:9)와 토시 하나 안 틀리게 맞는다.
// 4게임(듣기)은 아직 진행 중이고, 지금까지 제출한 선수는 레드 1번·블루 1번 둘뿐이다.
const DEMO_SCORES = [
  { player_email: "demo-red1@battlelingo.kr", round_index: 4, game_type: "listening", team: "red", score: 5, elapsed_ms: 18400, accuracy: 100 },
  { player_email: "demo-red2@battlelingo.kr", round_index: 1, game_type: "typing", team: "red", score: 4, elapsed_ms: 41200, accuracy: 100 },
  { player_email: "demo-red3@battlelingo.kr", round_index: 2, game_type: "sentence-order", team: "red", score: 3, elapsed_ms: 52300, accuracy: 100 },
  { player_email: "demo-blue1@battlelingo.kr", round_index: 4, game_type: "listening", team: "blue", score: 3, elapsed_ms: 21700, accuracy: 100 },
  { player_email: "demo-blue2@battlelingo.kr", round_index: 1, game_type: "typing", team: "blue", score: 3, elapsed_ms: 43800, accuracy: 100 },
  { player_email: "demo-blue3@battlelingo.kr", round_index: 2, game_type: "sentence-order", team: "blue", score: 3, elapsed_ms: 56900, accuracy: 100 },
];

// 시연 보드의 팀 스코어는 위 기록의 합계를 그대로 쓴다(헤더 12:9 ↔ 선수 카드 합계 불일치 방지).
const demoTeamScore = (side) =>
  DEMO_SCORES.filter((row) => row.team === side).reduce((sum, row) => sum + (Number(row.score) || 0), 0);

const DEMO_QUESTION = {
  game_type: "listening",
  prompt: "도서관에 갈 거예요.",
  prompt_en: "I am going to the library.",
  choices: ["도서관에 갈 거예요.", "도서관에서 공부해요.", "도서관이 멀어요.", "도서관이 좋아요."],
  answer: "도서관에 갈 거예요.",
  hint: "장소로 이동하려는 의도를 나타내는 표현이에요.",
  difficulty: "beginner",
};

const FINISHED_STATUS = new Set(["completed", "finished"]);

// Audience rate straight from the RTDB spectator quiz (counted once per viewer).
function liveAudience(quiz) {
  const answers = Object.values(quiz?.answers || {});
  if (!answers.length) return null;
  const correctChoice = quiz?.answer || (quiz?.choices || [])[quiz?.correctIndex ?? -1] || "";
  const rate = (team) => {
    const rows = answers.filter((row) => row?.team === team);
    if (!rows.length) return 0;
    return Math.round((rows.filter((row) => row.choice === correctChoice).length / rows.length) * 100);
  };
  const correct = answers.filter((row) => row.choice === correctChoice).length;
  return {
    red: rate("red"),
    blue: rate("blue"),
    total: Math.round((correct / answers.length) * 100),
    responses: answers.length,
  };
}

// 상세 기록지: 단판은 선수별, 5게임 릴레이는 라운드(종목)별 점수·시간·정확도.
// 중계 승자 팝업과 참가자 종료창이 같은 계산을 쓰도록 한 곳에 둔다.
export function buildScoreSheet({ rows = [], lineup = [], redPlayers = [], bluePlayers = [], relay = false, language = "ko" } = {}) {
  const games = (lineup && lineup.length ? lineup : []).slice(0, 5);
  const gameList = games.length ? games : [""];
  const rowsOf = (side, roundIndex) =>
    (rows || []).filter((row) => Number(row.round_index || 1) === Number(roundIndex) && row.team === side);
  // 2026-12-25 (N1): 확정 후 지연 구제(late_reconciled)로 합산된 행 — 기록지에 "사후 반영" 배지.
  const lateOf = (list) => (list || []).some((row) => row?.late_reconciled === true);
  // 2026-12-30 (R16-1 P1④): 라운드 제한시간 만료로 자동 제출된 행(timed_out) — 기록지에 "(시간 초과)" 배지.
  const timedOutOf = (list) => (list || []).some((row) => row?.timed_out === true);
  const pack = (list) => {
    if (!list.length) return { score: 0, ms: null, accuracy: null, count: 0, late: false, timedOut: false };
    return {
      score: list.reduce((sum, row) => sum + (Number(row.score) || 0), 0),
      ms: list.reduce((sum, row) => sum + (Number(row.elapsed_ms) || 0), 0),
      accuracy: Math.round(list.reduce((sum, row) => sum + (Number(row.accuracy) || 0), 0) / list.length),
      count: list.length,
      late: lateOf(list),
      timedOut: timedOutOf(list),
    };
  };
  const rounds = gameList.map((gameId, index) => {
    const roundIndex = index + 1;
    const red = pack(rowsOf("red", roundIndex));
    const blue = pack(rowsOf("blue", roundIndex));
    return { roundIndex, gameId, title: gameTitleOf(gameId, language) || gameId || "", red, blue };
  });
  const sumOf = (side) => {
    const list = rounds.map((item) => item[side]);
    const played = list.filter((item) => item.count > 0);
    return {
      score: list.reduce((sum, item) => sum + item.score, 0),
      ms: played.length ? played.reduce((sum, item) => sum + (item.ms || 0), 0) : null,
      accuracy: played.length
        ? Math.round(played.reduce((sum, item) => sum + (item.accuracy || 0), 0) / played.length)
        : null,
      late: lateOf(rows.filter((row) => row.team === side)),
    };
  };
  const solo = [...(redPlayers || []).map((player) => ({ ...player, side: "red" })), ...(bluePlayers || []).map((player) => ({ ...player, side: "blue" }))]
    .filter((player) => player && (player.name || player.email))
    .map((player) => {
      const row = (rows || []).find((item) => item.player_email === player.email);
      return {
        name: player.name || "",
        email: player.email || "",
        photo: player.photo || "",
        country: player.country || "",
        side: player.side,
        score: Number(row?.score) || 0,
        ms: Number(row?.elapsed_ms) || 0,
        accuracy: row && row.accuracy != null ? Math.round(Number(row.accuracy) || 0) : null,
        played: Boolean(row),
        late: row?.late_reconciled === true,
        timedOut: row?.timed_out === true,
      };
    });
  return { relay: Boolean(relay), rounds, totals: { red: sumOf("red"), blue: sumOf("blue") }, solo, hasLate: lateOf(rows) };
}

export function buildBroadcastModel({ room, scores, config, questions, tournaments, live, profiles, lang, scoresLoading = false, match = null, nowMs = 0 }) {
  const demo = !room;
  // Profile photos from the live profile directory, matched by email then name.
  const photoOf = (email, name) => {
    const row =
      (email && profiles?.byEmail?.[String(email).toLowerCase()]) || (name && profiles?.byName?.[name]) || null;
    return row?.photo || "";
  };
  // 이메일로 찾은 디렉터리 닉네임이 저장된 이름보다 우선한다.
  const nameOf = (email, name) => {
    const row = (email && profiles?.byEmail?.[String(email).toLowerCase()]) || null;
    return row?.nickname || name || "";
  };
  const countryOf = (email, name) => {
    const row =
      (email && profiles?.byEmail?.[String(email).toLowerCase()]) || (name && profiles?.byName?.[name]) || null;
    return normalizeCountry(row?.country);
  };
  const source = room || DEMO_ROOM;
  const finished = !demo && FINISHED_STATUS.has(source.status);
  const teamSize = source.team_size || Number(String(source.mode || "3v3")[0]) || 3;
  const rows = demo ? DEMO_SCORES : scores || [];
  const rowList = Array.isArray(rows) ? rows : [];
  // ── 2026-12-23: 종료된 방의 '0:0 무승부' 플래시/오판 원천 차단 ─────────────
  //  · scoresLoading(= 이 방 GameScore 를 아직 안 읽음): 결과지를 확정하지 않고
  //    "집계 중…" 상태로 둔다. winnerSide=null · decision.reason="pending".
  //  · scores 는 다 읽었는데 빈 배열인데 DB 에 점수/승자가 있음: 그 행은 아직 저장되지
  //    않은 것이므로 room.red_score/blue_score/winner 로 폴백한다(0:0 이 아니다).
  //  · rows 가 하나라도 있으면 그 합을 쓴다(GameScore 가 단일 진실).
  const dbRed = Math.max(0, Math.round(Number(source.red_score) || 0));
  const dbBlue = Math.max(0, Math.round(Number(source.blue_score) || 0));
  const dbHasScore = dbRed + dbBlue > 0;
  const dbWinner = ["red", "blue", "draw"].includes(source.winner) ? source.winner : "";
  const settling = finished && Boolean(scoresLoading);
  // rows 가 비었는데 DB 요약에 점수/승자가 있으면 그 값으로 결과를 확정한다.
  const dbFallback = finished && !settling && rowList.length === 0 && (dbHasScore || Boolean(dbWinner));
  const relay = source.format === "relay5";
  const lineup = relay ? (source.relay_games || []).slice(0, 5) : [source.game_type || "typing"];
  // 라이브 피드에서 복원한 경기 기록은 실제 문항 수(total_rounds)를 그대로 보여 준다.
  const total = demo ? Math.max(1, lineup.length) : Math.max(1, Number(source.total_rounds) || (relay ? Math.max(1, lineup.length) : 1));
  const scoreRound = source.round_index || 1;
  const round = demo ? Math.min(4, total) : Math.min(Math.max(scoreRound, 1), total);
  const baseGameId = relay ? lineup[round - 1] || source.game_type || "typing" : source.game_type || "typing";
  // ── 2026-12-21 KHUN92: 중계에 보여 줄 '지금 진행 중인 게임'은 전역 round_index 가 아니라
  //    실제로 선수가 풀고 있는 liveView.gameId 에서 고른다 — 라벨(게임명)과 문제 본문이
  //    서로 다른 게임으로 어굿나지 않게.
  // ── 2026-12-30: 사람 vs 봇 대회 — 봇 진영은 방에 들어와 liveView 를 쓰지 않는다.
  //    종료 정산과 같은 시드(botLiveScore.js)로 봇 카드의 실시간 풀이(문제·타자/선택·정답/오답·
  //    콤보·점수)를 합성해 사람 선수 카드와 같은 모양(live.players)으로 합친다.
  //    live_bot 표시가 붙어 제출 카운트·입장 판정에서는 계속 빠진다(가상 상태 · Firestore 쓰기 0).
  const humanLivePlayers = (live?.players || []).filter((player) => player && player.name && player.live_bot !== true);
  const botTournament = (tournaments || []).find((item) => item.id === source.tournament_id) ||
    (match?.tournament_id ? (tournaments || []).find((item) => item.id === match.tournament_id) : null) ||
    null;
  let botPlayersLive = [];
  if (!demo && !finished && match && botTournament) {
    try {
      botPlayersLive = botLivePlayers({
        tournament: botTournament,
        match,
        room: source,
        rows: rowList,
        players: source.live_players || [],
        questions: questions || [],
        now: Number(nowMs) > 0 ? Number(nowMs) : Date.now(),
      });
    } catch {
      botPlayersLive = [];
    }
  }
  const livePlayersAll = botPlayersLive.length ? [...humanLivePlayers, ...botPlayersLive] : humanLivePlayers;
  // 2026-12-23 RTDB 단일 통로: 중계 스코어보드도 참가자 폰과 같은 liveScoreBoard 로 계산한다.
  // rows = Firestore GameScore + RTDB 점수 트리(arenaV5/live/{code}/scores)의 합친 행.
  // → 개인 카드 합 === 팀 합계 === 참가자 폰 스코어보드 (동일한 식·동일한 데이터).
  const liveBoard = liveScoreBoard({ rows: rowList, players: livePlayersAll, room: source, finished });
  // 무대의 문제 스냅샷은 사람 선수의 liveView 에서만 고른다(봇 합성 스냅샷은 카드 전용).
  const liveViewList = humanLivePlayers
    .map((player) => ({ player, view: player?.liveView }))
    .filter(({ view }) => view && (view.gameId || view.prompt || (view.options || []).length));
  // ── 2026-12-24 (R16-1 사고): 중계 무대의 게임 라벨·문제·보기·문항 번호는
  //    반드시 "한 선수의 한 스냅샷"에서만 나온다. 예전에는 liveAny.prompt(어떤 선수의 R1 타이핑)와
  //    live.currentQuestion.options(호스트의 R2 문장 나열)을 섞어 서로 다른 라운드가 한 화면에 붙었다.
  const stageSnapshot = (() => {
    if (finished) return null;
    const withBody = liveViewList.filter(({ view }) => String(view.prompt || "").trim() || (view.options || []).length);
    const poolList = withBody.length ? withBody : liveViewList;
    if (!poolList.length) return null;
    // 가장 높은 라운드(최근에 시작한 문제)의 스냅샷 하나를 고른다 — 같은 라운드면 먼저 들어온 선수.
    const picked = poolList
      .map((entry, index) => ({
        ...entry,
        order: Number(entry.view.roundIndex ?? entry.player?.roundIndex) || 0,
        index,
      }))
      .sort((a, b) => b.order - a.order || a.index - b.index)[0];
    return {
      source: "player",
      gameId: String(picked.view.gameId || "").trim(),
      prompt: String(picked.view.prompt || "").trim(),
      options: Array.isArray(picked.view.options) ? picked.view.options.slice(0, 4) : [],
      hint: String(picked.view.hint || "").trim(),
      answer: String(picked.view.answer || "").trim(),
      questionIndex: Number(picked.view.questionIndex),
      totalQuestions: Number(picked.view.totalQuestions) || 0,
      // 2026-12-30 (R16-1 P2⑦): 이 스냅샷이 어느 라운드(선두) 기준인지 — 중계 상단에 "선두(R{N}) 기준" 배지.
      leaderRound: Math.max(1, Number(picked.order) || 0),
      leaderName: String(picked.player?.name || "").trim(),
    };
  })();
  const roomSnapshot = (() => {
    if (finished) return null;
    const q = live?.currentQuestion;
    if (!q) return null;
    const prompt = String(q.prompt || "").trim();
    const options = Array.isArray(q.options) ? q.options.slice(0, 4) : [];
    if (!prompt && !options.length) return null;
    return {
      source: "room",
      gameId: String(q.gameId || "").trim(),
      prompt,
      options,
      hint: String(q.hint || "").trim(),
      answer: String(q.answer || "").trim(),
      questionIndex: Number(q.index),
      totalQuestions: Number(q.total) || 0,
    };
  })();
  // 선수 스냅샷이 하나도 없을 때만 방 스냅샷을 통째로 쓴다 — 두 출처의 필드를 섞지 않는다.
  const stageSource = stageSnapshot || roomSnapshot;
  const liveGameId = !finished && stageSource?.gameId ? String(stageSource.gameId) : "";
  const gameId = liveGameId || baseGameId;
  const game = GAME_MAP[gameId] || GAME_MAP.typing;
  const family = familyOf(gameId);
  const liveRoundNo = Math.max(1, lineup.indexOf(gameId) + 1);
  const displayRound = liveGameId ? liveRoundNo : round;

  // 레이스 중에는 선수마다 진행 중인 라운드가 다르다 — 헤더에 보여 줄 분포.
  const roundDistribution = lineup.map((itemGameId, index) => {
    const count = humanLivePlayers.filter((player) => {
      const ownGame = player?.liveView?.gameId || "";
      if (ownGame) return ownGame === itemGameId;
      const ownRound = Number(player?.roundIndex) || 0;
      return ownRound === index + 1;
    }).length;
    return { round: index + 1, gameId: itemGameId, title: gameTitleOf(itemGameId, source.language === "en" ? "en" : "ko"), count };
  });
  const activeRoundForSubmit = liveGameId ? liveRoundNo : scoreRound;
  // 2026-12-22: "제출 x/4" 가 라이브 점수·카드와 맞지 않게 0에 묶여 있지 않게 —
  //  · 이미 제출 완료(status=submitted)  · 이번 문제를 채점받아 카드에 ✓/✗ 가 뜨(lastResult)
  //  · 자기 현재 라운드의 GameScore 행이 저장됨 — 셋 중 하나면 제출/채점된 선수로 센다.
  const liveByEmail = new Map(livePlayersAll.map((player) => [String(player.email || "").toLowerCase(), player]));
  const submitted = new Set(
    rows
      // 2026-12-29: 봇 라이브 투영 행(live_bot)은 "사람이 제출한 행"이 아니다 — 제출 카운트에서 뺀다.
      .filter((row) => row?.live_bot !== true && row.round_index === activeRoundForSubmit && (!row.game_type || row.game_type === gameId))
      .map((row) => String(row.player_email || "").toLowerCase()),
  );
  const answeredEmails = new Set();
  livePlayersAll.forEach((player) => {
    if (player?.live_bot === true) return; // 봇 라이브 가상 선수는 "제출" 카운트에 넣지 않는다
    const email = String(player.email || "").toLowerCase();
    if (!email) return;
    const result = String(player?.liveView?.lastResult || "");
    const ownRound = Number(player?.liveView?.roundIndex ?? player?.roundIndex) || 0;
    const ownGame = String(player?.liveView?.gameId || "");
    const hasOwnRoundRow =
      ownRound > 0 &&
      rows.some(
        (row) =>
          row?.live_bot !== true &&
          String(row.player_email || "").toLowerCase() === email &&
          Number(row.round_index || 1) === ownRound &&
          (!ownGame || !row.game_type || row.game_type === ownGame),
      );
    if (player.status === "submitted" || result === "correct" || result === "wrong" || hasOwnRoundRow) {
      answeredEmails.add(email);
    }
  });
  const isSubmittedEmail = (email) => {
    const key = String(email || "").toLowerCase();
    return submitted.has(key) || answeredEmails.has(key);
  };
  const isPlaceholderName = (value) => /^\d+\s*팀\s*선수\s*\d+$/.test(String(value || "").trim());

  // A finished room keeps its full slot count (3:3 → 3 per side) even when the
  // roster was never filled in, so the phone column never collapses.
  const roster = (side) => {
    const names = source[`${side}_names`] || [];
    const size = finished ? teamSize : names.length;
    return Array.from({ length: size }, (_, index) => {
      const email = (source[`${side}_emails`] || [])[index] || `${side}-${index}`;
      let name = nameOf(email, names[index] || "");
      // 2026-12-22: 등록 명함의 플레이스홀더("1팀 선수1") 대신 실시간 선수 이름(닉네임)을 보여 준다.
      if (isPlaceholderName(name)) {
        const livePlayer = liveByEmail.get(String(email || "").toLowerCase());
        const liveName = livePlayer?.name && !isPlaceholderName(livePlayer.name) ? nameOf(email, livePlayer.name) : "";
        name = liveName || String(email || "").split("@")[0] || name;
      }
      const personal = savedTotalOf(rows, email);
      return {
        name,
        email,
        photo: photoOf(email, name),
        country: countryOf(email, name),
        ready: false,
        score: personal,
        submitted: isSubmittedEmail(email),
        side,
        slot: index,
        empty: finished && !name,
      };
    });
  };

  const baseRed = roster("red");
  const baseBlue = roster("blue");

  // The live RTDB roster overlays the stored roster by email (never shrinks it).
  const fromLive = (side) =>
    livePlayersAll
      .filter((player) => player.team === side)
      .map((player, index) => ({
        name: nameOf(player.email || "", player.name),
        email: player.email || "",
        photo: photoOf(player.email || "", player.name),
        // 2026-12-30 (R16-1 P1③): 프로필 디렉터리 국가가 있으면 그 값이 우선이다 —
        // 예전 기본값 "KR" 로 굳은 RTDB 선수 노드 값이 프로필(예: NG)을 가리지 않게.
        country: normalizeCountry(
          profiles?.byEmail?.[String(player.email || "").toLowerCase()]?.country || player.country || "",
        ),
        ready: !!player.ready,
        // 2026-12-21 KHUN92: 카드 점수 = GameScore 합계 + 상한 걸린 이번 판 점수.
        // (RTDB의 누적 score를 그대로 쓰면 피드백 루프로 부풀려진 값이 카드에 남았다)
        // 경기 종료 뒤에는 진행 점수를 빼고 GameScore 합계만 — 브래킷 확정 점수와 정확히 같게.
        // 2026-12-22: 라이브 카드 점수는 단조(max) — 저장 행이 화면에 오기 전 다음 라운드가 시작돼도
        //  카드·팀 스코어가 직전 판 점수만큼 되돌아가던 롤백(12회)을 막는다.
        score: (() => {
          const key = String(player.email || "").toLowerCase();
          const fromBoard = liveBoard?.[side]?.byEmail?.[key];
          if (typeof fromBoard === "number") return fromBoard;
          return finished
            ? savedTotalOf(rows, player.email || "")
            : playerCardScore(rows, { ...player, email: player.email || "", totalQuestions: player?.liveView?.totalQuestions });
        })(),
        submitted: player.live_bot === true ? false : isSubmittedEmail(player.email || "") || player.status === "submitted",
        side,
        slot: index,
        status: player.status || "waiting",
        combo: Number(player.combo) || 0,
        accuracy: Number(player.accuracy) || 0,
        elapsedMs: Number(player.elapsedMs) || 0,
        liveView: player.liveView || null,
        empty: false,
      }));

  const mergeRoster = (base, liveSide) => {
    const byEmail = new Map(liveSide.map((player) => [String(player.email || "").toLowerCase(), player]));
    const merged = base.map((entry) => {
      const key = String(entry.email || "").toLowerCase();
      const live = byEmail.get(key);
      if (!live) return entry;
      byEmail.delete(key);
      return { ...entry, ...live, slot: entry.slot, empty: false };
    });
    for (const leftover of byEmail.values()) merged.push({ ...leftover, slot: merged.length });
    return merged;
  };

  const redPlayers = livePlayersAll.length ? mergeRoster(baseRed, fromLive("red")) : baseRed;
  const bluePlayers = livePlayersAll.length ? mergeRoster(baseBlue, fromLive("blue")) : baseBlue;
  // 제출 현황 카운트는 화면의 선수 카드(제출 상태)와 항상 같은 수여야 한다.
  const submittedCount = [...redPlayers, ...bluePlayers].filter((player) => player.submitted).length;

  const pool = demo ? [] : (questions || []).filter((question) => question.game_type === gameId);
  const poolQuestion = pool.length ? pool[(Math.max(1, displayRound) - 1) % pool.length] : DEMO_QUESTION;
  // H-1: 방 언어를 따른다 — 영어 대회면 모든 중계 라벨·종목명·티커가 영어.
  const roomLang = source.language === "en" ? "en" : "ko";
  const en = roomLang === "en";
  // H-2 + 2026-12-24: 힌트·정답·보기·문항 번호까지 모두 같은 스냅샷(stageSource) 안에서만 가져온다.
  const liveOptions = stageSource?.options || [];
  const liveQuestionPrompt = stageSource?.prompt || "";
  const liveHint =
    stageSource?.hint ||
    (liveQuestionPrompt && String(poolQuestion?.prompt || "").trim() === liveQuestionPrompt ? String(poolQuestion?.hint || "").trim() : "");
  const liveAnswer =
    stageSource?.answer ||
    (liveQuestionPrompt && String(poolQuestion?.prompt || "").trim() === liveQuestionPrompt ? String(poolQuestion?.answer || "").trim() : "");
  const liveQuestionNo = Number(stageSource?.questionIndex);
  const question = stageSource && (liveQuestionPrompt || liveOptions.length)
    ? {
        prompt: liveQuestionPrompt || poolQuestion.prompt,
        prompt_en: poolQuestion?.prompt_en || "",
        explanation: poolQuestion?.explanation || "",
        options: liveOptions,
        choices: liveOptions,
        hint: liveHint,
        answer: liveAnswer,
        ...(familyOf(gameId) === "order"
          ? { tokens: liveOptions.length ? liveOptions : liveQuestionPrompt.split(/\s+/).filter(Boolean) }
          : {}),
      }
    : poolQuestion;

  const tournament =
    (tournaments || []).find((item) => item.id === source.tournament_id) ||
    (match?.tournament_id ? (tournaments || []).find((item) => item.id === match.tournament_id) : null) ||
    (tournaments || []).find((item) => item.status === "live") ||
    null;
  // #9: 상단 헤더 단계 배지 = 실제 경기(round_label/stage_key/match_key/방 제목)에서 읽는다.
  const stageKo = tournament ? stageKoOf({ match, room: source, tournament }) : "";
  const isFinal = isFinalStageOf({ match, room: source });
  const stage = stageLabelFor(tournament, roomLang, stageKo);
  const gameTitle = gameTitleOf(gameId, roomLang);
  const gameTagline = en ? game.enTagline || game.enSub || game.en || gameTitle : game.tagline || "";
  const gameDesc = en
    ? game.enDesc || `${game.enTagline || game.enSub || game.en || gameTitle}.`
    : game.desc || "";
  const phases = en ? PHASES_EN[family] : PHASES[family];

  const redScore = demo
    ? demoTeamScore("red")
    : settling || dbFallback
      ? dbRed
      : Math.round(redPlayers.reduce((sum, player) => sum + (Number(player.score) || 0), 0));
  const blueScore = demo
    ? demoTeamScore("blue")
    : settling || dbFallback
      ? dbBlue
      : Math.round(bluePlayers.reduce((sum, player) => sum + (Number(player.score) || 0), 0));
  const phase = submittedCount > 0 ? 2 : 1;
  const firstSubmitted = [...redPlayers, ...bluePlayers].find((player) => player.submitted);

  // Same rule everywhere: score first, then the faster finish on a tie.
  // M-3: 대기·미시작·몰수 방에는 가짜 "시간 우위 승"을 만들지 않는다.
  const roomStatus = live?.status || source.status || "waiting";
  const noScoreDetail = en ? "Finished with no score" : "무득점 종료";
  const decision = (() => {
    // 이 방 GameScore 를 아직 읽기 전 — 결과를 확정하지 않는다.
    if (settling) {
      return { side: "", reason: "pending", detail: en ? "Calculating…" : "집계 중…" };
    }
    if (!finished && (roomStatus === "waiting" || roomStatus === "countdown")) {
      return { side: "draw", reason: "waiting", detail: roomStatus === "countdown" ? "카운트다운" : "대기 중" };
    }
    if (finished && (source.winner_reason === "forfeit" || source.result === "FORFEIT")) {
      return { side: source.winner || "", reason: "forfeit", detail: en ? "Win by forfeit" : "기권 승" };
    }
    if (finished && source.winner_reason === "double_forfeit") {
      return { side: "draw", reason: "forfeit", detail: en ? "Double forfeit" : "양 팀 미입장 · 무효" };
    }
    if (dbFallback) {
      // GameScore 행이 하나도 없지만 DB 에 확정 점수/승자가 있다 — 그 요약값으로 판정.
      const side = dbWinner || (dbRed > dbBlue ? "red" : dbBlue > dbRed ? "blue" : "");
      if (!side || side === "draw") return { side: "", reason: "none", detail: noScoreDetail };
      return { side, reason: "score", detail: `점수 우위 · ${Math.max(dbRed, dbBlue).toLocaleString("en-US")} : ${Math.min(dbRed, dbBlue).toLocaleString("en-US")}` };
    }
    if (Number(redScore) === 0 && Number(blueScore) === 0 && !source.winner_reason) {
      // 0:0 — 무승부로 선언하지 않는다(집계 누락과 구분되지 않으면 "무득점 종료"로만 표시).
      return { side: "", reason: "none", detail: finished ? noScoreDetail : "" };
    }
    return decideWinner({
      redScore,
      blueScore,
      redMs: source.red_elapsed_ms,
      blueMs: source.blue_elapsed_ms,
    });
  })();

  const winnerSide = !finished || settling
    ? null
    : source.winner === "red" || source.winner === "blue" || source.winner === "draw"
      ? source.winner
      : decision.side || null;
  const namesOf = (list) => (list || []).filter((player) => player && player.name).map((player) => player.name);
  // 팀전은 방에 저장된 팀명(대회 대진의 팀 라벨)을 먼저 쓴다. 1:1 은 선수 닉네임.
  const teamNameOf = (side) => {
    const raw = side === "red" ? source.red_label : source.blue_label;
    const label = String(raw || "").trim();
    return teamSize > 1 ? label : "";
  };
  const labelOf = (side, list) => teamNameOf(side) || namesOf(list).join(" · ") || (side === "red" ? "RED" : "BLUE");
  const winnerLabel =
    winnerSide === "red"
      ? labelOf("red", redPlayers)
      : winnerSide === "blue"
        ? labelOf("blue", bluePlayers)
        : winnerSide === "draw"
          ? en ? "Draw" : "무승부"
          : "—";

  // 세리머니 팝업용 승자 정보: 1:1은 선수 닉네임, 팀전은 팀명 + 팀원.
  const winnerSquad = winnerSide === "red" ? redPlayers : winnerSide === "blue" ? bluePlayers : [];
  const winnerNames = winnerSquad.filter((player) => player.name).map((player) => player.name);
  const soloWinner = teamSize === 1 || winnerNames.length === 1;
  const winnerName = winnerSide === "draw" ? "무승부" : winnerSide ? (soloWinner ? winnerNames[0] || winnerLabel : winnerLabel) : "";
  const winnerMembers = !winnerSide || winnerSide === "draw" || soloWinner ? [] : winnerNames;

  const liveTickerRaw = (live?.ticker || []).map((entry) => entry?.text).filter(Boolean);
  // 2026-12-22: 종료 뒤 티커에는 "지금 다시 계산한 단일 최종 스코어"만 흐르게 한다.
  // 라이브 이벤트(440:0 시절의 옛 최종 문구·늦게 쏟아진 정답 이벤트)를 섞지 않는다.
  const settlingLine = en ? "Calculating the final score…" : "최종 점수를 집계하는 중입니다…";
  const finalTickerLine = settling
    ? settlingLine
    : en
      ? `Match finished. Final score RED ${redScore.toLocaleString("en-US")} : ${blueScore.toLocaleString("en-US")} BLUE. ${
          winnerSide === "draw" ? "The match ended in a draw." : winnerSide ? `Winner: ${winnerLabel}` : decision.detail
        } · ${decision.detail}`
      : `경기가 종료되었습니다. 최종 스코어 RED ${redScore.toLocaleString("en-US")} : ${blueScore.toLocaleString("en-US")} BLUE. ${
          winnerSide === "draw" ? "무승부로 경기가 마무리되었습니다." : winnerSide ? `승자: ${winnerLabel}` : decision.detail
        } · ${decision.detail}`;
  const liveTicker = finished ? [finalTickerLine] : liveTickerRaw;
  const ticker = finished
    ? [finalTickerLine]
    : liveTicker.length
      ? liveTicker
      : en
        ? [
            `Now playing: ${gameTitle}! ${source.mode.replace("v", ":")} · ${stage} · Score RED ${redScore.toLocaleString("en-US")} : ${blueScore.toLocaleString("en-US")} BLUE.`,
            firstSubmitted
              ? `${firstSubmitted.side === "red" ? "RED" : "BLUE"} team player #${firstSubmitted.slot + 1} ${firstSubmitted.name} was the first to submit!`
              : "No submissions yet. Both teams are focused on the questions!",
            submittedCount
              ? `${submittedCount} players have submitted; the rest are making their final choice.`
              : "Waiting for the first submission.",
            `${gameTitle}: ${gameTagline}. Flow: ${phases.join(" → ")}.`,
            `GAME ${displayRound} / ${total} · ${relay ? "5-game relay" : "Single match"} · Join the audience quiz with the QR code!`,
          ]
        : [
            `지금은 ${game.ko} 라운드입니다! ${source.mode.replace("v", ":")} ${stage}, 현재 스코어 RED ${redScore.toLocaleString("en-US")} : ${blueScore.toLocaleString("en-US")} BLUE.`,
            firstSubmitted
              ? `${firstSubmitted.side === "red" ? "레드" : "블루"}팀 ${firstSubmitted.slot + 1}번 ${firstSubmitted.name} 선수가 가장 먼저 답을 제출했습니다!`
              : "아직 제출한 선수가 없습니다. 양 팀 모두 집중해서 문제를 풀고 있습니다!",
            submittedCount
              ? `현재 ${submittedCount}명이 제출을 마쳤고, 남은 선수들은 마지막 선택을 준비하고 있습니다.`
              : "첫 제출을 기다리는 긴장감이 흐르고 있습니다.",
            `${game.ko}는 ${game.tagline}. ${phases.join(" → ")} 순서로 진행됩니다.`,
            `GAME ${displayRound} / ${total} · ${relay ? "5판 릴레이" : "단판 승부"} · 관중도 QR로 함께 풀어보세요!`,
          ];

  const viewers = viewersFor(source.code);
  // 시연 보드의 관중 참여 — "LIVE 0 · 참가자 0"처럼 빈 값이 보이지 않도록
  // 시청자 수보다 작은 참여 수와 정답률을 넣는다(실제 경기에서는 RTDB 관중 퀴즈 값과 설정값을 쓴다).
  const demoAudience = {
    red: 64,
    blue: 57,
    total: 61,
    responses: Math.max(1, Math.round(viewers * 0.41)),
  };

  return {
    demo,
    finished,
    settling,
    dbFallback,
    teamSize,
    winnerSide,
    winnerLabel,
    winnerName,
    winnerMembers,
    room: source,
    mode: source.mode,
    relay,
    round: displayRound,
    total,
    roundDistribution,
    game,
    gameId,
    gameName: gameTitle,
    gameTagline,
    gameDesc,
    language: roomLang,
    lang: roomLang,
    family,
    phases,
    phase,
    question,
    questionNo:
      Number.isFinite(liveQuestionNo) && (liveQuestionPrompt || liveOptions.length)
        ? liveQuestionNo + 1
        : displayRound,
    questionTotal: stageSource?.totalQuestions || live?.currentQuestion?.total || total,
    // 2026-12-30 (R16-1 P2⑦): relay5 상단 문제 패널이 "한 선수(가장 앞선 라운드) 스냅샷"임을 알리는 배지 근거.
    questionBasis: stageSnapshot && stageSnapshot.source === "player" && relay
      ? { round: Number(stageSnapshot.leaderRound) || 0, name: stageSnapshot.leaderName || "" }
      : null,
    timerEndsAt: live?.timerEndsAt || 0,
    countdownEndsAt: Number(live?.countdownEndsAt) || Number(source.countdown_ends_at) || 0,
    decision,
    winnerReason: source.winner_reason || decision.reason,
    redMs: source.red_elapsed_ms || decision.redMs,
    blueMs: source.blue_elapsed_ms || decision.blueMs,
    red: { players: redPlayers, score: redScore, label: labelOf("red", redPlayers), members: namesOf(redPlayers) },
    blue: { players: bluePlayers, score: blueScore, label: labelOf("blue", bluePlayers), members: namesOf(bluePlayers) },
    sheet: buildScoreSheet({ rows: demo ? [] : rows, lineup, redPlayers, bluePlayers, relay, language: source.language === "en" ? "en" : "ko" }),
    submittedCount,
    stage,
    stageKo,
    isFinal,
    roundLabel: String(match?.round_label || source.round_label || "").trim(),
    matchKey: String(match?.match_key || "").trim(),
    stageKey: String(match?.stage_key || "").trim(),
    tournament,
    ticker,
    sponsors: sponsorsOf(config, lang || "ko"),
    audience: demo ? demoAudience : liveAudience(live?.spectatorQuiz) || audienceStats(config?.quiz_responses),
    liveQuiz: live?.spectatorQuiz || null,
    teamAccuracy: live?.accuracy || null,
    viewers,
    quiz: config || null,
  };
}// ================================================================
// 1,000명 시뮬레이션 경기 재생 엔진 (기존 16:9 중계 보드 그대로)
// ================================================================
const SIM_ROUND_MS = 24000;
const SIM_COUNTDOWN_MS = 6000;
const SIM_FALLBACK_Q = {
  typing: { prompt: "오늘은 친구와 도서관에 갑니다.", choices: [] },
  "sentence-order": { prompt: "저는 매일 아침 한국어를 공부해요.", choices: [] },
  "fill-blank": { prompt: "주말에 친구를 ___ 만났어요.", choices: ["만나서", "만나고", "만나면", "만났지만"] },
  "verb-typing": { prompt: "가다 → (과거형)", choices: [] },
  listening: { prompt: "도서관에 갈 거예요.", choices: ["도서관에 갈 거예요.", "도서관에서 공부해요.", "도서관이 멀어요.", "도서관이 좋아요."] },
};

function simLineup(league) {
  const games = (league?.games || []).filter(Boolean);
  return games.length === 5 ? games : SIM_RELAY;
}

function simSidePlayers(entrant) {
  if (!entrant) return [];
  return entrant.players?.length ? entrant.players : [{ nickname: entrant.nickname, country: entrant.country }];
}

function simEmail(league, entrant, index) {
  return `${String(league?.id || "SIM").slice(0, 8)}-${entrant?.id || "X"}-${index}@sim.battlelingo.local`;
}

function simSplit(total, parts) {
  if (parts <= 1) return [total];
  const each = Math.floor(total / parts);
  const out = Array.from({ length: parts }, () => each);
  out[0] += total - each * parts;
  return out;
}

function simQuestions(questions, gameId) {
  const pool = (questions || []).filter((question) => question.game_type === gameId);
  if (pool.length) return pool;
  const fallback = SIM_FALLBACK_Q[gameId] || SIM_FALLBACK_Q.typing;
  return [{ prompt: fallback.prompt, choices: fallback.choices, tokens: [] }];
}

export function simPlaybackLength(league) {
  return SIM_COUNTDOWN_MS + simLineup(league).length * SIM_ROUND_MS;
}

export function simScoresOf(league, match) {
  const lineup = simLineup(league);
  const rows = [];
  (match?.rounds || []).forEach((round, index) => {
    const reds = simSidePlayers(match.a);
    const blues = simSidePlayers(match.b);
    const a = simSplit(round.a, reds.length);
    const b = simSplit(round.b, blues.length);
    reds.forEach((player, slot) =>
      rows.push({ player_email: simEmail(league, match.a, slot), round_index: index + 1, game_type: lineup[index], team: "red", score: a[slot], elapsed_ms: Math.round((match.elapsedA || 60000) / 5), accuracy: 100 }),
    );
    blues.forEach((player, slot) =>
      rows.push({ player_email: simEmail(league, match.b, slot), round_index: index + 1, game_type: lineup[index], team: "blue", score: b[slot], elapsed_ms: Math.round((match.elapsedB || 60000) / 5), accuracy: 100 }),
    );
  });
  return rows;
}
export function simPlaybackAt({ league, match, questions, elapsed = 0 }) {
  const lineup = simLineup(league);
  const totalRounds = lineup.length;
  const started = elapsed >= SIM_COUNTDOWN_MS;
  const raw = Math.max(0, elapsed - SIM_COUNTDOWN_MS);
  const finished = started && raw >= totalRounds * SIM_ROUND_MS;
  const activeRound = finished ? totalRounds : started ? Math.min(totalRounds, Math.floor(raw / SIM_ROUND_MS) + 1) : 1;
  const roundElapsed = started ? raw - (activeRound - 1) * SIM_ROUND_MS : 0;
  const gameId = lineup[activeRound - 1] || lineup[0];
  const pool = simQuestions(questions, gameId);
  const questionIndex = finished ? 3 : Math.min(3, Math.floor((roundElapsed / SIM_ROUND_MS) * 4));
  const question = pool[((activeRound - 1) * 4 + questionIndex) % pool.length];
  const prompt = String(question?.prompt || "");
  const options = (Array.isArray(question?.choices) ? question.choices : question?.tokens || []).slice(0, 4);
  const seed = hash32(`${league?.id || "sim"}:${match?.key || "m"}`);

  const roundScore = (side, roundNumber) => {
    const row = match?.rounds?.[roundNumber - 1];
    if (!row) return 0;
    return side === "red" ? row.a : row.b;
  };

  const build = (entrant, side) => {
    const list = simSidePlayers(entrant);
    return list.map((player, slot) => {
      const rng = seededRandom(seed + hash32(`${side}${slot}`));
      const pace = 0.55 + rng() * 0.75;
      const submitAt = 4200 * pace;
      let score = 0;
      let submitted = false;
      for (let r = 1; r <= totalRounds; r += 1) {
        const part = simSplit(roundScore(side, r), list.length)[slot] || 0;
        const done = finished || (started && (r < activeRound || (r === activeRound && roundElapsed >= submitAt)));
        if (!done) {
          if (r === activeRound) submitted = false;
          break;
        }
        score += part;
        if (r === activeRound) submitted = true;
      }
      if (finished) submitted = true;
      const typed = prompt.slice(0, Math.max(0, Math.round(prompt.length * Math.min(1, roundElapsed / (SIM_ROUND_MS * 0.6)))));
      const choice = options.length ? options[(slot + activeRound) % options.length] : "";
      const reveal = options.length > 0 && roundElapsed > 12000;
      return {
        name: player.nickname,
        email: simEmail(league, entrant, slot),
        country: player.country || entrant?.country || "KR",
        ready: started,
        score,
        submitted,
        team: side,
        side,
        slot,
        status: submitted ? "submitted" : started ? "playing" : "waiting",
        combo: Math.min(12, Math.floor(roundElapsed / 2500) + slot),
        accuracy: 100,
        elapsedMs: finished ? (side === "red" ? match?.elapsedA : match?.elapsedB) || 0 : roundElapsed,
        liveView: {
          gameId,
          questionIndex,
          totalQuestions: 4,
          prompt,
          options,
          currentInput: gameId === "typing" || gameId === "verb-typing" ? typed : "",
          selectedOption: options.length ? (reveal ? options[(activeRound + slot) % options.length] : choice) : "",
          lastResult: reveal ? "correct" : null,
          score,
          combo: Math.min(12, Math.floor(roundElapsed / 2500) + slot),
          accuracy: 100,
          elapsedMs: roundElapsed,
        },
      };
    });
  };

  const red = build(match?.a, "red");
  const blue = build(match?.b, "blue");
  const completed = (side) => {
    let sum = 0;
    const upto = finished ? totalRounds : started ? activeRound - 1 : 0;
    for (let r = 1; r <= upto; r += 1) sum += roundScore(side, r);
    return sum;
  };
  const partial = (side, players) => {
    if (!started || finished || !players.length) return 0;
    const sent = players.filter((player) => player.submitted).length;
    return Math.round((roundScore(side, activeRound) * sent) / players.length);
  };
  const redScore = finished ? match?.totalA || 0 : completed("red") + partial("red", red);
  const blueScore = finished ? match?.totalB || 0 : completed("blue") + partial("blue", blue);
  const submittedCount = [...red, ...blue].filter((player) => player.submitted).length;
  const redNames = simSidePlayers(match?.a).map((player) => player.nickname);
  const blueNames = simSidePlayers(match?.b).map((player) => player.nickname);
  const teamSize = Math.max(1, redNames.length, blueNames.length);
  const roundLabel = match?.label || "";
  const status = finished ? "finished" : started ? "live" : "countdown";

  return {
    meta: { started, finished, roundIndex: activeRound, totalRounds },
    room: {
      id: `sim-${match?.key || "match"}`,
      code: String(match?.key || "SIM").replace(/-/g, ""),
      title: `${league?.name || "1,000명 대회"} · ${roundLabel}`,
      mode: teamSize > 1 ? "3v3" : "1v1",
      format: "relay5",
      difficulty: "intermediate",
      language: "ko",
      status,
      team_size: teamSize,
      red_label: match?.a?.nickname || "RED",
      blue_label: match?.b?.nickname || "BLUE",
      red_names: redNames,
      blue_names: blueNames,
      red_emails: redNames.map((name, index) => simEmail(league, match?.a, index)),
      blue_emails: blueNames.map((name, index) => simEmail(league, match?.b, index)),
      red_score: redScore,
      blue_score: blueScore,
      round_index: Math.max(1, Math.min(totalRounds, activeRound)),
      game_type: gameId,
      relay_games: lineup,
      tournament_id: league?.id || "",
      round_label: roundLabel,
      red_elapsed_ms: match?.elapsedA || 0,
      blue_elapsed_ms: match?.elapsedB || 0,
      winner: finished ? (match?.winnerSide === "b" ? "blue" : "red") : "",
    },
    scores: simScoresOf(league, match),
    live: {
      status,
      redScore,
      blueScore,
      players: [...red, ...blue],
      submittedCount,
      currentQuestion: { index: questionIndex + 1, total: 4, prompt, options },
      timerEndsAt: started && !finished ? Date.now() + Math.max(0, SIM_ROUND_MS - roundElapsed) : 0,
      countdownEndsAt: started ? 0 : Date.now() + (SIM_COUNTDOWN_MS - elapsed),
      accuracy: { red: 100, blue: 100 },
      ticker: (finished
        ? [
            `경기가 종료되었습니다! ${match?.a?.nickname} ${(match?.totalA || 0).toLocaleString("en-US")} : ${(match?.totalB || 0).toLocaleString("en-US")} ${match?.b?.nickname}`,
            `승자: ${match?.winner || ""} · 결과가 대진표에 반영됩니다.`,
            "모든 점수는 5게임 합산, 동점이면 완료 시간이 빠른 쪽이 승리합니다.",
          ]
        : [
            `지금은 ${relayLabelOf(gameId)} 라운드입니다! ${roundLabel} GAME ${activeRound} / ${totalRounds}`,
            submittedCount ? `현재 ${submittedCount}명이 제출을 마쳤습니다. 스코어 ${redScore} : ${blueScore}` : "양 팀 모두 첫 문제를 푸는 중입니다.",
            "1,000명 다국적 대회 · 예선을 통과한 본선 무대입니다.",
          ]
      ).map((text) => ({ text })),
    },
  };
}