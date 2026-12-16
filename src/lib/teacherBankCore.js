// 👩‍🏫 교사 문제 세트 — 붙여넣기·CSV·엑셀(xlsx)에서 문항을 읽어 게임·방탈출 문항으로 바꾼다.
//
// 이 파일은 순수 함수만 담는다(브라우저 API·Firebase 없음). 그래야 배포 전 자동 차단기
// (qa-gate/gate.mjs)가 Node 에서 그대로 불러 파서·변환 규칙을 검사할 수 있다.
//
// 읽는 형식(헤더가 있으면 이름으로 열을 찾고, 없으면 열 순서로 판단한다)
//   문제 | 정답 | 오답1 | 오답2 | 오답3   → 🔒 4지선다(빈칸 채우기·방탈출 객관식)
//   단어 | 뜻                              → ⌨️ 타이핑(뜻을 직접 입력)
// 구분자는 탭 · 쉼표(,) · 세로줄(|) · 세미콜론(;)을 알아서 고른다. 따른표("")도 처리한다.
import { DEFAULT_TIER_COUNTS, ESCAPE_DOORS, hash32, normalizeTierCounts, seededRandom } from "./escapeRoom.js";
import { bossNeedAt, bossPatternFor, stepFromItem } from "./escapeMissions.js";

export const TEACHER_MAX_QUESTIONS = 500;
export const TEACHER_CODE_LENGTH = 6;
export const TEACHER_SUBJECTS = [
  { id: "ko", ko: "한국어", en: "Korean" },
  { id: "en", ko: "영어", en: "English" },
];

// 원클릭 샘플 CSV — 파일이 없어도 이 내용을 그대로 붙여넣어 바로 시작할 수 있다.
export const TEACHER_SAMPLE_ROWS = [
  ["문제", "정답", "오답1", "오답2", "오답3"],
  ["물을 마셔요", "물", "불", "말", "봄"],
  ["학교에 가요", "학교", "학원", "회사", "병원"],
  ["고마워요", "감사합니다", "미안합니다", "반갑습니다", "괜찮습니다"],
];

export const TEACHER_SAMPLE_CSV = `${TEACHER_SAMPLE_ROWS.map((row) => row.join(",")).join("\n")}\n`;

// 단어 | 뜻 형식 샘플(2칸이면 타이핑 문제가 된다).
export const TEACHER_SAMPLE_WORDS = [
  ["단어", "뜻"],
  ["사과", "apple"],
  ["학교", "school"],
  ["친구", "friend"],
];

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function makeTeacherCode(length = TEACHER_CODE_LENGTH) {
  let out = "";
  for (let i = 0; i < length; i += 1) {
    out += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  }
  return out;
}

export function normalizeTeacherCode(value) {
  return String(value || "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 8);
}

const clean = (value) => String(value ?? "").replace(/\u00a0/g, " ").trim();
const squash = (value) => clean(value).replace(/\s+/g, " ");

/* ------------------------------ 표 나누기 ------------------------------ */

const PROMPT_HEADERS = ["문제", "질문", "문제내용", "단어", "문장", "표현", "영어", "한국어", "word", "words", "question", "prompt", "sentence", "term", "front", "quiz"];
const ANSWER_HEADERS = ["정답", "답", "답안", "뜻", "의미", "해석", "answer", "meaning", "definition", "back"];
const CHOICE_HEADER = /^(오답|보기|따른답|distractor|wrong|option|choice|choices|오답\d+|보기\d+|distractor\d+|wrong\d+|option\d+|choice\d+)$/i;

function headerRole(cell) {
  const value = clean(cell).toLowerCase().replace(/[\s_()[\]]/g, "");
  if (!value) return "";
  if (CHOICE_HEADER.test(value)) return "choice";
  if (PROMPT_HEADERS.includes(value)) return "prompt";
  if (ANSWER_HEADERS.includes(value)) return "answer";
  // '오답 1' 처럼 띄어 쓴 머리글
  if (/^(오답|보기|distractor|wrong|option|choice)\d*$/i.test(value)) return "choice";
  return "";
}

/** 한 줄을 구분자로 나눈다. 따옴표로 감싼 칸 안의 구분자는 나누지 않는다. */
export function splitDelimitedLine(line, delimiter = ",") {
  const cells = [];
  let current = "";
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (quoted) {
      if (char === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          quoted = false;
        }
      } else {
        current += char;
      }
      continue;
    }
    if (char === '"' && !current.trim()) {
      quoted = true;
      continue;
    }
    if (char === delimiter) {
      cells.push(current);
      current = "";
      continue;
    }
    current += char;
  }
  cells.push(current);
  return cells.map((cell) => clean(cell));
}

/** 본문에서 구분자를 고른다 — 탭 > 세로줄 > 세미콜론 > 쉼표 순으로 확실한 것을 먼저. */
export function detectDelimiter(text) {
  const lines = String(text || "")
    .split(/\r?\n/)
    .filter((line) => line.trim());
  const sample = lines.slice(0, 12);
  const count = (char) => sample.reduce((sum, line) => sum + line.split(char).length - 1, 0);
  const linesWith = (char) => sample.filter((line) => line.includes(char)).length;
  const candidates = [
    { char: "\t", score: count("\t") },
    { char: "|", score: count("|") },
    { char: ";", score: count(";") },
    { char: ",", score: count(",") },
  ];
  const best = candidates
    .filter((entry) => entry.score > 0 && linesWith(entry.char) >= Math.ceil(sample.length * 0.6))
    .sort((a, b) => b.score - a.score)[0];
  return best?.char || ",";
}

function looksLikeHeader(cells) {
  const roles = cells.map(headerRole);
  return roles.filter(Boolean).length >= 2 && roles.includes("answer");
}

/* ------------------------------ 문항 만들기 ------------------------------ */

function uniqueChoices(answer, distractors) {
  const seen = new Set([squash(answer).toLowerCase()]);
  const out = [clean(answer)];
  for (const item of distractors) {
    const value = clean(item);
    if (!value) continue;
    const key = squash(value).toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(value);
  }
  return out;
}

// 보기 순서를 문항마다 다르게 섞되, 같은 문항은 항상 같은 순서가 되게 한다(정답 위치가 늘 1번이면 안 된다).
export function orderChoices(prompt, choices) {
  const list = [...(choices || [])];
  if (list.length < 3) return list;
  const rng = seededRandom(hash32(`teacher-choices:${squash(prompt)}`));
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

/**
 * 붙여넣기·CSV 글자를 문항 배열로 바꾼다.
 * 돌려주는 값: { questions, errors, skipped, delimiter, hasHeader }
 *   questions: [{ id, index, prompt, answer, choices, kind, row }]
 */
export function parseTeacherText(text, { delimiter } = {}) {
  const source = String(text || "").replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const rows = source
    .split("\n")
    .map((line, index) => ({ line, row: index + 1 }))
    .filter((entry) => entry.line.trim());
  const errors = [];
  if (!rows.length) return { questions: [], errors, skipped: 0, delimiter: ",", hasHeader: false };

  const picked = delimiter || detectDelimiter(source);
  const split = rows.map((entry) => ({ cells: splitDelimitedLine(entry.line, picked), row: entry.row }));
  const hasHeader = looksLikeHeader(split[0].cells);

  let promptAt = 0;
  let answerAt = 1;
  let choiceIndexes = [];
  let body = split;

  if (hasHeader) {
    const roles = split[0].cells.map(headerRole);
    promptAt = roles.indexOf("prompt");
    answerAt = roles.indexOf("answer");
    choiceIndexes = roles.map((role, index) => (role === "choice" ? index : -1)).filter((index) => index >= 0);
    body = split.slice(1);
    if (promptAt < 0) {
      errors.push({ row: split[0].row, message: "머리글에 '문제'(또는 '단어') 열이 없습니다." });
      return { questions: [], errors, skipped: body.length, delimiter: picked, hasHeader };
    }
  } else {
    // 머리글이 없으면 열 순서로: 1번=문제, 2번=정답, 3번부터=오답.
    const widest = Math.max(...split.map((entry) => entry.cells.length));
    choiceIndexes = widest >= 3 ? Array.from({ length: widest - 2 }, (_, i) => i + 2) : [];
  }

  const questions = [];
  let skipped = 0;
  for (const entry of body) {
    const cells = entry.cells;
    const prompt = clean(cells[promptAt]);
    const answer = clean(cells[answerAt]);
    if (!prompt && !answer) {
      skipped += 1;
      continue;
    }
    if (!prompt || !answer) {
      skipped += 1;
      errors.push({
        row: entry.row,
        message: !prompt ? "문제(앞 칸)가 비어 있습니다." : "정답(뒤 칸)이 비어 있습니다.",
      });
      continue;
    }
    const distractors = choiceIndexes.map((index) => clean(cells[index])).filter(Boolean);
    const kind = distractors.length ? "choice" : "typing";
    const choices = kind === "choice" ? orderChoices(prompt, uniqueChoices(answer, distractors)) : [];
    questions.push({
      id: `q${questions.length + 1}`,
      index: questions.length,
      row: entry.row,
      prompt,
      answer,
      choices,
      distractors,
      kind,
    });
    if (questions.length >= TEACHER_MAX_QUESTIONS) break;
  }

  return { questions, errors, skipped, delimiter: picked, hasHeader };
}

/** 문항 하나를 점검한다 — 게임에 넣어도 되는지(문제·정답·보기 규칙). */
export function validateTeacherQuestion(question) {
  const problems = [];
  const prompt = clean(question?.prompt);
  const answer = clean(question?.answer);
  if (!prompt) problems.push("문제가 비었습니다");
  if (!answer) problems.push("정답이 비었습니다");
  if (prompt.length > 120) problems.push("문제가 너무 깁니다(120자 이내)");
  if (answer.length > 80) problems.push("정답이 너무 깁니다(80자 이내)");
  const choices = (question?.choices || []).map(clean).filter(Boolean);
  if (question?.kind === "choice") {
    if (choices.length < 2) problems.push("보기가 2개 이상 필요합니다");
    if (choices.length > 6) problems.push("보기는 6개까지 됩니다");
    if (new Set(choices.map((choice) => squash(choice).toLowerCase())).size !== choices.length) {
      problems.push("보기가 겹칩니다");
    }
    if (choices.filter((choice) => squash(choice).toLowerCase() === squash(answer).toLowerCase()).length !== 1) {
      problems.push("정답이 보기에 정확히 1개 있어야 합니다");
    }
  }
  return problems;
}

/** 같은 문제·정답이 두 번 들어오면 뒤엣것을 버린다(붙여넣기 사고 방지). */
export function dedupeTeacherQuestions(questions) {
  const seen = new Set();
  const out = [];
  for (const question of questions || []) {
    const key = `${squash(question?.prompt).toLowerCase()}|${squash(question?.answer).toLowerCase()}`;
    if (!key.trim() || seen.has(key)) continue;
    seen.add(key);
    out.push({ ...question, id: `q${out.length + 1}`, index: out.length });
  }
  return out;
}

/** 저장·전송용으로 필요한 값만 남긴다(문항 본문 포함 — 다른 기기에서도 바로 출제된다). */
export function packTeacherQuestions(questions, limit = TEACHER_MAX_QUESTIONS) {
  return (questions || [])
    .slice(0, limit)
    .map((question, index) => ({
      id: `q${index + 1}`,
      index,
      prompt: clean(question.prompt),
      answer: clean(question.answer),
      choices: (question.choices || []).map(clean).filter(Boolean),
      kind: question.kind === "choice" ? "choice" : "typing",
    }));
}

export function teacherSetStats(questions) {
  const list = questions || [];
  const choice = list.filter((question) => question.kind === "choice").length;
  return { total: list.length, choice, typing: list.length - choice };
}

/* ------------------------------ 학습게임 문항 ------------------------------ */

// 교사 세트를 그 게임이 요구하는 문항 모양으로 바꾼다.
//   fill-blank(객관식) : 보기 그대로 (2칸짜리 세트는 보기를 만들 수 없으니 그 문항은 건너뛴다)
//   typing             : 문제를 보여 주고 정답을 입력
//   sentence-order     : 정답이 두 단어 이상일 때만(단어 칩 조립)
export function teacherGameQuestions(questions, gameId, { language = "ko", setCode = "" } = {}) {
  const out = [];
  for (const question of questions || []) {
    const problems = validateTeacherQuestion(question);
    if (problems.length) continue;
    const base = {
      id: `teacher:${setCode || "set"}:${question.id || out.length + 1}`,
      game_type: gameId,
      difficulty: "beginner",
      language,
      prompt: question.prompt,
      prompt_en: "",
      answer: question.answer,
      choices: [],
      tokens: [],
      explanation: "",
      hint: "",
      teacher_set: setCode || "",
    };
    if (gameId === "fill-blank") {
      if (question.kind !== "choice" || (question.choices || []).length < 2) continue;
      out.push({ ...base, choices: question.choices });
      continue;
    }
    if (gameId === "typing") {
      out.push(base);
      continue;
    }
    if (gameId === "sentence-order") {
      const tokens = String(question.answer).split(/\s+/).filter(Boolean);
      if (tokens.length < 2) continue;
      out.push({ ...base, prompt: question.prompt, tokens });
      continue;
    }
    // 그 밖의 게임(듣기·이미지·티키타카)은 교사 세트 출제를 지원하지 않는다.
  }
  return out;
}

/** 이 게임에 교사 세트를 쓸 수 있는가 — 세트 출제를 지원하는 게임 목록. */
export const TEACHER_GAME_IDS = ["fill-blank", "typing", "sentence-order"];

export function teacherGameReady(questions, gameId) {
  if (!TEACHER_GAME_IDS.includes(gameId)) return { ok: false, count: 0, reason: "이 게임은 교사 세트 출제를 지원하지 않습니다" };
  const list = teacherGameQuestions(questions, gameId);
  if (!list.length) {
    return {
      ok: false,
      count: 0,
      reason: gameId === "fill-blank" ? "객관식 보기가 있는 문항이 없습니다(문제|정답|오답 형식으로 올려 주세요)" : "쓸 수 있는 문항이 없습니다",
    };
  }
  return { ok: true, count: list.length, reason: "" };
}

/* ------------------------------ 방탈출 문항 ------------------------------ */

function teacherStep(question) {
  return stepFromItem(
    {
      prompt: question.prompt,
      prompt_en: "",
      choices: question.kind === "choice" ? question.choices : [],
      answer: question.answer,
      accepts: [],
      explanation: "",
      game_type: question.kind === "choice" ? "fill-blank" : "typing",
    },
    question.kind === "choice" ? "choice" : "typing",
  );
}

/**
 * 교사 세트 → 방탈출 25문(door) 문항.
 * 문항 수가 25보다 적으면 처음부터 다시 돌려(순환) 모든 문을 채운다 — 3문항 세트도 방이 열린다.
 * 보스 문은 연속 3~5문제를 같은 규칙으로 순환해 채운다.
 */
export function teacherEscapeSpecs(questions, tierCounts = DEFAULT_TIER_COUNTS, seed = 1) {
  const list = dedupeTeacherQuestions((questions || []).filter((question) => validateTeacherQuestion(question).length === 0));
  if (!list.length) return [];
  const { counts } = normalizeTierCounts(tierCounts);
  let cursor = 0;
  const next = () => {
    const question = list[cursor % list.length];
    cursor += 1;
    return question;
  };
  const specOf = (question, kind, tier) => {
    const step = teacherStep(question);
    return { question, step, kind, tier };
  };
  const out = [];

  for (const tier of ["easy", "normal"]) {
    for (let i = 0; i < counts[tier]; i += 1) {
      const question = next();
      const { step } = specOf(question, question.kind, tier);
      out.push({
        key: `teacher:${question.id || "q"}:${seed}:${out.length}`,
        tier,
        kind: step.kind,
        need: 1,
        steps: [step],
        prompt: step.prompt,
        prompt_en: step.prompt_en,
        choices: step.choices,
        tokens: step.tokens,
        answer: step.answer,
        game_type: step.game_type,
        explanation: step.explanation,
      });
    }
  }

  for (let i = 0; i < counts.boss; i += 1) {
    const need = bossNeedAt(i);
    const pattern = bossPatternFor(need);
    const steps = [];
    for (let s = 0; s < need; s += 1) {
      const question = next();
      // 보스 문은 3~5문제를 섞어야 하므로, 그 문제 종류가 패턴과 다르면 종류를 그대로 쓴다.
      const { step } = specOf(question, pattern[s] || question.kind, "boss");
      steps.push(step);
    }
    if (!steps.length) continue;
    const first = steps[0];
    out.push({
      key: `teacher:boss:${i}:${seed}`,
      tier: "boss",
      kind: "boss",
      need: steps.length,
      steps,
      prompt: first.prompt,
      prompt_en: first.prompt_en,
      choices: first.choices,
      tokens: first.tokens,
      answer: first.answer,
      game_type: first.game_type,
      explanation: first.explanation,
    });
  }

  return out.slice(0, ESCAPE_DOORS);
}

/** 방탈출 화면에 보여 줄 안내문 — "3문항을 25문에 순환 출제". */
export function teacherEscapeSummary(questions, tierCounts = DEFAULT_TIER_COUNTS) {
  const valid = dedupeTeacherQuestions((questions || []).filter((question) => validateTeacherQuestion(question).length === 0));
  const specs = teacherEscapeSpecs(valid, tierCounts, 1);
  const choice = specs.filter((spec) => spec.kind === "choice").length;
  return {
    pool: valid.length,
    doors: specs.length,
    choice,
    typing: specs.filter((spec) => spec.kind === "typing").length,
    cyclic: valid.length > 0 && valid.length < specs.length,
    complete: specs.length === ESCAPE_DOORS,
  };
}
