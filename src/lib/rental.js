// 🏫 대회 대여(B2B) — 요금제·초대 코드·문제 CSV·대진표·리포트 계산.
// 공식 대회(scope: "official")와 완전히 분리된 대여 대회(scope: "rental")가 쓰는 순수 함수 모음.
// 화면(대여 안내·스튜디오·초대·중계)과 데이터 생성이 같은 규칙을 쓰도록 여기에 모은다.

export const RENTAL_SCOPE = "rental";
export const OFFICIAL_SCOPE = "official";

export const RENTAL_PLANS = [
  {
    id: "trial",
    name: "무료 체험",
    en: "Free Trial",
    price: 0,
    priceLabel: "0원",
    tournaments: 1,
    maxTeams: 8,
    badge: "1회 무료",
    tagline: "처음이면 부담 없이",
    features: ["대회 1회", "최대 8팀", "우리 문제은행 출제", "전용 초대 링크·QR", "성적 리포트"],
    accent: "emerald",
  },
  {
    id: "single",
    name: "1회 대여권",
    en: "Single Pass",
    price: 29000,
    priceLabel: "29,000원",
    tournaments: 1,
    maxTeams: 32,
    badge: "1회",
    tagline: "한 번의 학급·학원 대회",
    features: ["대회 1회", "최대 32팀", "내 문제 CSV 출제", "성적 리포트"],
    accent: "cyan",
  },
  {
    id: "monthly",
    name: "강사·학원 월정액",
    en: "Monthly",
    price: 49000,
    priceLabel: "월 49,000원",
    tournaments: 4,
    maxTeams: 32,
    badge: "월 4회",
    tagline: "매주 돌리는 정기 대회",
    features: ["월 4회", "최대 32팀", "기관 로고·대표색", "전용 초대 링크·QR", "성적 리포트"],
    accent: "violet",
  },
  {
    id: "pro",
    name: "학교·학원 프로",
    en: "School Pro",
    price: 199000,
    priceLabel: "월 199,000원",
    tournaments: null, // 무제한
    maxTeams: 64,
    badge: "무제한",
    tagline: "학기 내내 쓰는 학교 전용",
    features: ["대회 무제한", "최대 64팀", "로고·중계 커스텀", "전용 초대 링크·QR", "성적 리포트 · 우선 지원"],
    accent: "amber",
  },
  {
    id: "agency",
    name: "행사 대행",
    en: "Event Agency",
    price: null,
    priceLabel: "문의",
    tournaments: null,
    maxTeams: 128,
    badge: "문의",
    tagline: "운영진이 직접 진행",
    features: ["전담 운영", "현장 진행·중계", "맞춤 문제 제작", "전용 초대 링크·QR", "성적 리포트·시상 자료"],
    accent: "rose",
  },
];

export const RENTAL_PLAN_MAP = RENTAL_PLANS.reduce((acc, plan) => {
  acc[plan.id] = plan;
  return acc;
}, {});

export function planOf(planId) {
  return RENTAL_PLAN_MAP[planId] || RENTAL_PLAN_MAP.trial;
}

// 플랜의 팀 상한. 행사 대행은 128팀까지 열어 둔다.
export function teamCapOf(planId) {
  return planOf(planId).maxTeams || 8;
}

export function tournamentsLeftLabel(left) {
  if (left === null || left === undefined) return "무제한";
  return `${Math.max(0, Number(left) || 0)}회`;
}

/* ── 초대 코드 ─────────────────────────────────────────────── */

// 0/O, 1/I 처럼 헷갈리는 글자는 뺀다. 칠판·종이에 적어 줘도 틀리지 않게.
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function makeInviteCode(length = 6) {
  const bytes = new Uint8Array(length);
  if (typeof crypto !== "undefined" && crypto.getRandomValues) crypto.getRandomValues(bytes);
  else for (let i = 0; i < length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  return Array.from(bytes)
    .map((value) => CODE_ALPHABET[value % CODE_ALPHABET.length])
    .join("");
}

export function normalizeInviteCode(code) {
  return String(code || "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
}

export function invitePathOf(code) {
  return `/rental/join/${normalizeInviteCode(code)}`;
}

/* ── 내 문제(CSV·엑셀 붙여넣기) ─────────────────────────────── */

export const RENTAL_QUESTION_SAMPLE = [
  "난이도,문제,보기1,보기2,보기3,보기4,정답",
  "초급,다음 중 높임말로 알맞은 것은?,먹어요,드세요,먹자,먹었다,드세요",
  "중급,빈칸에 알맞은 말을 고르세요. '비가 오___ 우산을 쓰세요.',면,서,고,지만,면",
  "고급,다음 대화의 응답으로 가장 알맞은 것은? '늦어서 죄송합니다.',괜찮습니다. 천천히 오세요.,다음에 오세요.,안 됩니다.,모르겠습니다.,괜찮습니다. 천천히 오세요.",
].join("\n");

export function rentalSampleCsv() {
  // 엑셀에서 바로 열리도록 UTF-8 BOM 을 붙인다.
  return `\uFEFF${RENTAL_QUESTION_SAMPLE}`;
}

const DIFFICULTY_ALIASES = {
  초급: "beginner",
  쉬움: "beginner",
  하: "beginner",
  beginner: "beginner",
  easy: "beginner",
  중급: "intermediate",
  보통: "intermediate",
  중: "intermediate",
  intermediate: "intermediate",
  medium: "intermediate",
  고급: "advanced",
  어려움: "advanced",
  상: "advanced",
  advanced: "advanced",
  hard: "advanced",
};

const OPTION_MARKS = ["①", "②", "③", "④"];

function splitCsvLine(line) {
  // 탭(엑셀 붙여넣기)이 있으면 탭, 없으면 쉼표. 따옴표로 감싼 값도 처리한다.
  const sep = line.includes("\t") ? "\t" : ",";
  const cells = [];
  let current = "";
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (char === '"') {
      if (quoted && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        quoted = !quoted;
      }
    } else if (char === sep && !quoted) {
      cells.push(current);
      current = "";
    } else {
      current += char;
    }
  }
  cells.push(current);
  return cells.map((cell) => cell.trim());
}

const HEADER_WORDS = ["난이도", "문제", "보기", "정답", "difficulty", "prompt", "question", "choice", "answer", "game", "게임", "유형"];

function looksLikeHeader(cells) {
  return cells.some((cell) => HEADER_WORDS.some((word) => String(cell).toLowerCase().includes(word)));
}

function difficultyOf(raw) {
  const key = String(raw || "").trim().toLowerCase();
  return DIFFICULTY_ALIASES[key] || DIFFICULTY_ALIASES[String(raw || "").trim()] || "intermediate";
}

function answerIndexOf(raw, choices) {
  const answer = String(raw || "").trim();
  if (!answer) return -1;
  const markIndex = OPTION_MARKS.indexOf(answer);
  if (markIndex >= 0) return markIndex;
  if (/^[1-4]$/.test(answer)) return Number(answer) - 1;
  const exact = choices.findIndex((choice) => String(choice).trim() === answer);
  if (exact >= 0) return exact;
  const loose = choices.findIndex(
    (choice) => String(choice).replace(/\s+/g, "") === answer.replace(/\s+/g, ""),
  );
  return loose;
}

// CSV/TSV → 대여 대회 전용 4지선다 문항.
// 지원 형식
//   ① 난이도,문제,보기1,보기2,보기3,보기4,정답            (7열, 권장)
//   ② 난이도,문제,보기(보기1|보기2|보기3|보기4),정답       (4열)
//   ③ 게임,난이도,문제,보기,정답                          (5열, 게임 열은 무시)
// 돌려주는 문항은 게임 엔진의 시험지형 4지선다(topik) 문항으로 만든다.
export function parseRentalQuestions(text, { language = "ko" } = {}) {
  const raw = String(text || "").replace(/\r\n?/g, "\n").trim();
  if (!raw) return { questions: [], errors: ["문제 데이터가 비어 있습니다."], rows: 0 };

  const lines = raw.split("\n").filter((line) => line.trim() && !line.trim().startsWith("#"));
  const rows = [];
  const errors = [];
  let start = 0;
  const firstCells = splitCsvLine(lines[0] || "");
  if (lines.length && looksLikeHeader(firstCells)) start = 1;

  for (let index = start; index < lines.length; index += 1) {
    const lineNo = index + 1;
    const cells = splitCsvLine(lines[index]);
    if (!cells.some(Boolean)) continue;

    let difficultyRaw = "";
    let prompt = "";
    let choices = [];
    let answerRaw = "";

    if (cells.length >= 6) {
      // ① 7열(또는 게임 열이 붙은 8열): 마지막이 정답, 그 앞 4개가 보기, 그 앞이 문제.
      const answer = cells[cells.length - 1];
      const optionCells = cells.slice(cells.length - 5, cells.length - 1);
      prompt = cells.slice(1, cells.length - 5).join(", ").trim();
      difficultyRaw = cells[0];
      // 첫 칸이 난이도가 아니면 게임명일 수 있다 → 난이도는 두 번째 칸.
      if (!DIFFICULTY_ALIASES[String(difficultyRaw).toLowerCase()] && !DIFFICULTY_ALIASES[String(difficultyRaw).trim()]) {
        difficultyRaw = cells[1];
        prompt = cells.slice(2, cells.length - 5).join(", ").trim();
      }
      choices = optionCells;
      answerRaw = answer;
    } else if (cells.length === 5) {
      // ③ 게임,난이도,문제,보기,정답
      difficultyRaw = cells[1];
      prompt = cells[2];
      choices = String(cells[3] || "").split("|").map((value) => value.trim());
      answerRaw = cells[4];
    } else if (cells.length === 4) {
      // ② 난이도,문제,보기|보기|보기|보기,정답
      difficultyRaw = cells[0];
      prompt = cells[1];
      choices = String(cells[2] || "").split("|").map((value) => value.trim());
      answerRaw = cells[3];
    } else {
      errors.push(`${lineNo}행: 열이 ${cells.length}개뿐입니다. 난이도·문제·보기4개·정답을 넣어 주세요.`);
      continue;
    }

    prompt = String(prompt || "").trim();
    choices = choices.map((choice) => String(choice || "").trim());
    if (!prompt) {
      errors.push(`${lineNo}행: 문제 문장이 비어 있습니다.`);
      continue;
    }
    if (choices.filter(Boolean).length !== 4) {
      errors.push(`${lineNo}행: 보기는 정확히 4개여야 합니다(지금 ${choices.filter(Boolean).length}개).`);
      continue;
    }
    if (choices.some((choice) => !choice)) {
      errors.push(`${lineNo}행: 빈 보기가 있습니다. 4개를 모두 채워 주세요.`);
      continue;
    }
    const answerIndex = answerIndexOf(answerRaw, choices);
    if (answerIndex < 0) {
      errors.push(`${lineNo}행: 정답 "${answerRaw}"이(가) 보기 4개 안에 없습니다.`);
      continue;
    }

    rows.push({
      index: rows.length + 1,
      lineNo,
      difficulty: difficultyOf(difficultyRaw),
      prompt,
      choices,
      answer: choices[answerIndex],
      answerIndex,
    });
  }

  if (!rows.length && !errors.length) errors.push("읽을 수 있는 문제 행이 없습니다.");

  const questions = rows.map((row, index) => ({
    id: `rental-q-${index + 1}-${row.lineNo}`,
    game_type: "topik",
    language: language === "en" ? "en" : "ko",
    difficulty: row.difficulty,
    type: "대회 출제",
    section: "읽기",
    passage: "",
    prompt: row.prompt,
    prompt_en: "",
    hint: "",
    choices: row.choices,
    answer: row.answer,
    explanation: "",
    points: 10,
    // 방 화면은 대회 문항을 round: "final"(본선 세트)로 걸러 쓴다. 대여 대회는 전부 본선 세트.
    round: "final",
  }));

  return { questions, errors, rows: rows.length };
}

/* ── 대진표 ───────────────────────────────────────────────── */

const ROUND_KEYS_BY_SIZE = {
  2: ["FINAL"],
  4: ["SF", "FINAL"],
  8: ["QF", "SF", "FINAL"],
  16: ["R16", "QF", "SF", "FINAL"],
  32: ["R32", "R16", "QF", "SF", "FINAL"],
  64: ["R64", "R32", "R16", "QF", "SF", "FINAL"],
  128: ["R128", "R64", "R32", "R16", "QF", "SF", "FINAL"],
};

export const RENTAL_ROUND_LABELS = {
  R128: "128강",
  R64: "64강",
  R32: "32강",
  R16: "16강",
  QF: "8강",
  SF: "4강",
  FINAL: "결승",
};

export function roundKeysForTeams(teamCount) {
  const n = Math.max(2, Number(teamCount) || 2);
  const size = 2 ** Math.ceil(Math.log2(n));
  return ROUND_KEYS_BY_SIZE[size] || ROUND_KEYS_BY_SIZE[64];
}

// 팀 목록 → 1라운드 대진. 부전승은 1라운드에만 생긴다.
export function createBracket(teams = []) {
  const list = (teams || []).filter(Boolean);
  const keys = roundKeysForTeams(list.length);
  const size = 2 ** (keys.length - 1 + 1); // 2^(라운드 수)
  const firstSlots = size / 2;
  const matches = [];

  for (let round = 0; round < keys.length; round += 1) {
    const key = keys[round];
    const count = firstSlots / 2 ** round;
    for (let slot = 0; slot < count; slot += 1) {
      const id = `${key}-${slot + 1}`;
      const match = {
        id,
        round_index: round,
        round_key: key,
        round_label: RENTAL_ROUND_LABELS[key] || `라운드 ${round + 1}`,
        slot,
        team_a_id: "",
        team_a_name: "",
        team_b_id: "",
        team_b_name: "",
        winner_team_id: "",
        status: "pending",
        room_code: "",
        room_id: "",
        score_a: 0,
        score_b: 0,
      };
      if (round === 0) {
        const a = list[slot * 2] || null;
        const b = list[slot * 2 + 1] || null;
        match.team_a_id = a?.id || "";
        match.team_a_name = a?.name || "";
        match.team_b_id = b?.id || "";
        match.team_b_name = b?.name || "";
        if (!a && !b) match.status = "empty";
        else if (a && !b) {
          match.winner_team_id = a.id;
          match.status = "bye";
        } else if (!a && b) {
          match.winner_team_id = b.id;
          match.status = "bye";
        }
      }
      matches.push(match);
    }
  }
  return syncBracket(matches);
}

// 앞 라운드 승자를 다음 라운드에 채운다. 부전승도 여기서 자동으로 올라간다.
export function syncBracket(matches = []) {
  const list = (matches || []).map((row) => ({ ...row }));
  const byRound = {};
  list.forEach((row) => {
    byRound[row.round_index] = byRound[row.round_index] || [];
    byRound[row.round_index].push(row);
  });
  const rounds = Object.keys(byRound)
    .map(Number)
    .sort((a, b) => a - b);

  rounds.forEach((round, position) => {
    if (position === 0) return;
    const prev = byRound[rounds[position - 1]] || [];
    (byRound[round] || []).forEach((match) => {
      const feederA = prev[match.slot * 2];
      const feederB = prev[match.slot * 2 + 1];
      match.team_a_id = feederA?.winner_team_id || "";
      match.team_a_name = feederA?.winner_team_id
        ? feederA.winner_team_id === feederA.team_a_id
          ? feederA.team_a_name
          : feederA.team_b_name
        : "";
      match.team_b_id = feederB?.winner_team_id || "";
      match.team_b_name = feederB?.winner_team_id
        ? feederB.winner_team_id === feederB.team_a_id
          ? feederB.team_a_name
          : feederB.team_b_name
        : "";
      if (match.status === "done" || match.status === "live") return;
      if (match.team_a_id && !match.team_b_id) {
        match.winner_team_id = match.team_a_id;
        match.status = "bye";
      } else if (!match.team_a_id && match.team_b_id) {
        match.winner_team_id = match.team_b_id;
        match.status = "bye";
      } else if (!match.team_a_id && !match.team_b_id) {
        match.winner_team_id = "";
        match.status = "empty";
      } else {
        match.winner_team_id = "";
        match.status = "pending";
      }
    });
  });
  return list;
}

// 앞 라운드가 모두 끝난 라운드만 "지금 열 수 있는 라운드"다.
export function playableRoundOf(matches = []) {
  const rounds = [...new Set((matches || []).map((row) => row.round_index))].sort((a, b) => a - b);
  for (const round of rounds) {
    const rows = matches.filter((row) => row.round_index === round);
    const pending = rows.filter((row) => row.status === "pending" || row.status === "live");
    if (pending.length) return round;
  }
  return rounds.length ? rounds[rounds.length - 1] : 0;
}

// 사람이 읽는 다음 경기/진행 상태.
export function matchStatusOf(match) {
  if (!match) return { label: "없음", tone: "slate" };
  if (match.status === "done") return { label: "종료", tone: "slate" };
  if (match.status === "live") return { label: "진행 중", tone: "cyan" };
  if (match.status === "bye") return { label: "부전승", tone: "violet" };
  if (match.status === "empty") return { label: "비어 있음", tone: "slate" };
  return { label: "대기", tone: "amber" };
}

/* ── 성적 리포트 ──────────────────────────────────────────── */

export function rentalReport({ tournament, teams = [], matches = [] } = {}) {
  const teamMap = new Map((teams || []).map((team) => [team.id, team]));
  const rows = (teams || []).map((team) => ({
    id: team.id,
    name: team.name,
    players: team.players || [],
    wins: 0,
    losses: 0,
    rounds: 0,
    reached: "",
    best: 0,
  }));
  const byId = new Map(rows.map((row) => [row.id, row]));
  const played = [];

  (matches || [])
    .filter((match) => match.status === "done" && match.winner_team_id)
    .forEach((match) => {
      const a = byId.get(match.team_a_id);
      const b = byId.get(match.team_b_id);
      const winnerId = match.winner_team_id;
      const loserId = winnerId === match.team_a_id ? match.team_b_id : match.team_a_id;
      const winner = byId.get(winnerId);
      const loser = byId.get(loserId);
      if (winner) {
        winner.wins += 1;
        winner.rounds += 1;
        if (match.round_index + 1 >= winner.best) {
          winner.best = match.round_index + 1;
          winner.reached = match.round_label || winner.reached;
        }
      }
      if (loser) {
        loser.losses += 1;
        loser.rounds += 1;
        if (match.round_index + 1 >= loser.best) {
          loser.best = match.round_index + 1;
          loser.reached = match.round_label || loser.reached;
        }
      }
      played.push({
        round_label: match.round_label,
        team_a: match.team_a_name || teamMap.get(match.team_a_id)?.name || "",
        team_b: match.team_b_name || teamMap.get(match.team_b_id)?.name || "",
        score_a: Number(match.score_a) || 0,
        score_b: Number(match.score_b) || 0,
        winner: winner?.name || "",
        room_code: match.room_code || "",
      });
    });

  const finalMatch = (matches || []).find((match) => match.round_key === "FINAL");
  const championId = finalMatch?.status === "done" ? finalMatch.winner_team_id : "";
  const champion = byId.get(championId) || null;
  const runnerUpId = finalMatch && championId
    ? championId === finalMatch.team_a_id
      ? finalMatch.team_b_id
      : finalMatch.team_a_id
    : "";
  const runnerUp = byId.get(runnerUpId) || null;
  const semiRound = (matches || []).filter((match) => match.round_key === "SF" && match.status === "done");
  const thirdCandidates = semiRound
    .map((match) => (match.winner_team_id === match.team_a_id ? match.team_b_id : match.team_a_id))
    .map((id) => byId.get(id))
    .filter(Boolean);

  const standings = [...rows]
    .map((row) => ({
      ...row,
      reached: row.reached || roundLabelForBest(row.best),
    }))
    .sort((a, b) => b.wins - a.wins || b.best - a.best || a.name.localeCompare(b.name));

  return {
    tournament: tournament?.name || "",
    finished: tournament?.status === "finished",
    champion: champion ? { id: champion.id, name: champion.name, players: champion.players } : null,
    runnerUp: runnerUp ? { id: runnerUp.id, name: runnerUp.name, players: runnerUp.players } : null,
    third: thirdCandidates.map((row) => ({ id: row.id, name: row.name })),
    standings,
    matches: played,
    teams: teams.length,
    playedCount: played.length,
    createdAt: new Date().toISOString(),
  };
}

function roundLabelForBest(best = 0) {
  if (!best) return "참가";
  const labels = ["1라운드", "1라운드", "16강", "8강", "4강", "결승"];
  return labels[Math.min(best, labels.length - 1)] || "참가";
}

export function reportTextOf(report) {
  if (!report) return "";
  const lines = [];
  lines.push(`🏫 ${report.tournament} — 최종 성적 리포트`);
  lines.push(`참가 ${report.teams}팀 · 경기 ${report.playedCount}경기`);
  if (report.champion) lines.push(`🏆 우승: ${report.champion.name}`);
  if (report.runnerUp) lines.push(`🥈 준우승: ${report.runnerUp.name}`);
  if (report.third?.length) lines.push(`🥉 3위: ${report.third.map((row) => row.name).join(", ")}`);
  lines.push("");
  lines.push("순위 | 팀 | 승 | 패 | 도달 라운드");
  report.standings.slice(0, 20).forEach((row, index) => {
    lines.push(`${index + 1}. ${row.name} | ${row.wins}승 ${row.losses}패 | ${row.reached}`);
  });
  return lines.join("\n");
}

/* ── 표시 도우미 ──────────────────────────────────────────── */

export function formatKstDateTime(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("ko-KR", {
    timeZone: "Asia/Seoul",
    month: "long",
    day: "numeric",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}
