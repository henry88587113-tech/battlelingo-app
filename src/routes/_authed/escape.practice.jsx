import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Gamepad2, RotateCcw, Sparkles } from "lucide-react";
import EscapeArena from "@/components/escape/EscapeArena";
import { DEFAULT_TIER_COUNTS, ESCAPE_DOORS, attachQuestionsToDoors, buildEscapeMap } from "@/lib/escapeRoom";
import { autoEscapeSelection, escapePoolFor, resolveEscapeQuestionSet } from "@/lib/escapePool";
import { MISSION_BADGES, missionSummary, normalizeDoorMission } from "@/lib/escapeMissions";
import { useLang } from "@/lib/utils";

export const Route = createFileRoute("/_authed/escape/practice")({
  head: () => ({
    meta: [
      { title: "방탈출 연습 모드 · 25문항 · BATTLE LINGO" },
      { name: "description", content: "로그인 없이 바로 체험하는 25문항 방탈출 연습 모드. 같은 미로 규칙으로 혼자 기록을 재 보세요." },
    ],
  }),
  component: EscapePractice,
});

const PRESETS = [
  { id: "easy", label: "쉬움 위주", en: "Easy", counts: { easy: 15, normal: 8, boss: 2 } },
  { id: "standard", label: "표준", en: "Standard", counts: DEFAULT_TIER_COUNTS },
  { id: "boss", label: "보스 위주", en: "Boss", counts: { easy: 9, normal: 11, boss: 5 } },
];

// 검수·재현용 — 주소에 `?seed=1116` 처럼 시드를 주면 같은 미로·같은 문항으로 다시 시작한다.
// (뮤즈 재검수에서 "연습 D19 타이핑"이 어느 판인지 다시 찾기 위한 통로 — 값이 없으면 늘 무작위)
function seedFromUrl() {
  try {
    const raw = new URLSearchParams(window.location.search || "").get("seed");
    const value = Number(raw);
    return Number.isFinite(value) && value > 0 ? Math.trunc(value) : 0;
  } catch (error) {
    return 0;
  }
}

// 새로고침(F5)해도 진행 중인 연습 판을 그대로 이어 간다 — 판 구성(시드·코스·문제 언어)을
// 브라우저에 남겨 두고, 다시 열 때 같은 시드로 미로·문항을 다시 만든다.
// 문 진행도(연 문·위치·오답)는 EscapeArena 의 resumeKey 저장이 따로 복원한다.
const PRACTICE_RUN_KEY = "bl.escape.practice.run.v1";
const PRACTICE_RUN_TTL_MS = 6 * 60 * 60 * 1000;

function readPracticeRun() {
  try {
    const raw = window.localStorage.getItem(PRACTICE_RUN_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw);
    if (!value || typeof value !== "object") return null;
    const seed = Number(value.seed);
    if (!Number.isFinite(seed) || seed <= 0) return null;
    if (!value.at || Date.now() - Number(value.at) > PRACTICE_RUN_TTL_MS) {
      window.localStorage.removeItem(PRACTICE_RUN_KEY);
      return null;
    }
    return {
      seed: Math.trunc(seed),
      preset: PRESETS.some((item) => item.id === value.preset) ? value.preset : "standard",
      language: value.language === "en" ? "en" : "ko",
      startAt: Number(value.startAt) || Date.now(),
    };
  } catch {
    return null;
  }
}

function buildPracticeRun({ seed, preset: presetId, language: lang, startAt }) {
  const tierCounts = PRESETS.find((item) => item.id === presetId)?.counts || DEFAULT_TIER_COUNTS;
  const map = buildEscapeMap(seed, tierCounts);
  const pool = escapePoolFor(lang);
  const selection = autoEscapeSelection(pool, tierCounts, seed);
  const resolved = resolveEscapeQuestionSet(pool, selection, tierCounts, seed);
  const questions = attachQuestionsToDoors(map, resolved);
  return { map, questions, seed, preset: presetId, language: lang, counts: tierCounts, startAt };
}

function savePracticeRun(state) {
  try {
    window.localStorage.setItem(
      PRACTICE_RUN_KEY,
      JSON.stringify({ seed: state.seed, preset: state.preset, language: state.language, startAt: state.startAt, at: Date.now() }),
    );
  } catch {
    /* 저장소를 못 써도 이번 판은 그대로 진행된다 */
  }
}

function clearPracticeRun(seed) {
  try {
    window.localStorage.removeItem(PRACTICE_RUN_KEY);
    if (seed) window.localStorage.removeItem(`bl.escape.resume.v1.practice:${seed}`);
  } catch {
    /* noop */
  }
}

function EscapePractice() {
  const [uiLang] = useLang();
  const ko = uiLang !== "en";
  // 저장된 연습 판이 있으면 새로고침 뒤에도 설정 화면 대신 그 판으로 돌아간다.
  const [restored] = useState(() => readPracticeRun());
  const [language, setLanguage] = useState(restored?.language || "ko");
  const [preset, setPreset] = useState(restored?.preset || "standard");
  const [run, setRun] = useState(() => (restored ? buildPracticeRun(restored) : null));
  const [lastResult, setLastResult] = useState(null);

  const counts = useMemo(() => PRESETS.find((item) => item.id === preset)?.counts || DEFAULT_TIER_COUNTS, [preset]);

  const start = () => {
    const seed = seedFromUrl() || Math.floor(Math.random() * 900000) + 1000;
    const built = buildPracticeRun({ seed, preset, language, startAt: Date.now() + 3200 });
    savePracticeRun(built);
    setLastResult(null);
    setRun(built);
  };

  const goSettings = () => {
    clearPracticeRun(run?.seed);
    setLastResult(null);
    setRun(null);
  };

  const runMissions = useMemo(() => {
    if (!run?.questions) return null;
    return missionSummary(
      run.questions.filter(Boolean).map((question) => ({ kind: normalizeDoorMission(question, question.tier)?.kind || "choice" })),
    );
  }, [run]);

  return (
    <div className="space-y-4">
      {!run ? (
        <section className="panel space-y-4 p-4 sm:p-5" data-testid="escape-setup">
          <div className="flex items-center gap-2">
            <Gamepad2 className="h-4 w-4 text-cyan-300" />
            <h2 className="text-sm font-semibold text-white">{ko ? "연습 모드 설정" : "Practice setup"}</h2>
          </div>
          <p className="text-[11px] leading-relaxed text-slate-400">
            {ko
              ? `혼자 공부하는 연습 모드입니다(문 ${ESCAPE_DOORS}개 · 같은 미로). 틀리면 정답과 해설을 천천히 읽고 [확인]을 눌러 계속하세요 — 창이 저절로 닫히지 않습니다. 끝나면 결과 화면의 오답지로 이번 판의 맞힌 문제·틀린 문제를 다시 보고, 틀린 문제는 마이페이지 오답노트에서 복습합니다. (1:1·팀전·예선 대회 방에서는 정답을 알려 주지 않고 1.5초 뒤 다른 새 문제가 나옵니다.) 로그인하면 완주 기록이 🔑 방탈랭킹에 저장되고, 로그아웃 상태에서는 저장되지 않습니다.`
              : `Solo study practice (${ESCAPE_DOORS} doors · same maze). A miss shows the answer and explanation — the window stays until you tap OK. After the run, the answer sheet lists every question you solved, and missed questions are saved to your My Page notebook for review. (In 1:1, team and qualifier rooms the answer stays hidden and a different question appears after 1.5s.) Sign in to save your finish to the Escape Ranking.`}
          </p>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <p className="mb-1.5 font-display text-[10px] uppercase tracking-[0.2em] text-slate-500">{ko ? "문제 언어" : "Question language"}</p>
              <div className="flex gap-1 rounded-xl border border-white/10 bg-black/25 p-1">
                {[
                  { id: "ko", label: ko ? "한국어" : "Korean" },
                  { id: "en", label: "English" },
                ].map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => setLanguage(option.id)}
                    className={`flex-1 rounded-lg py-2 text-[11px] transition ${
                      language === option.id ? "bg-cyan-400 text-[#04101a]" : "text-slate-400 hover:bg-white/5"
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <p className="mb-1.5 font-display text-[10px] uppercase tracking-[0.2em] text-slate-500">{ko ? "난이도" : "Difficulty"}</p>
              <div className="flex gap-1 rounded-xl border border-white/10 bg-black/25 p-1">
                {PRESETS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    data-testid={`escape-course-${item.id}`}
                    onClick={() => setPreset(item.id)}
                    className={`flex-1 rounded-lg py-2 text-[11px] transition ${
                      preset === item.id ? "bg-white/15 text-white" : "text-slate-400 hover:bg-white/5"
                    }`}
                  >
                    {ko ? item.label : item.en}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2 text-[11px] text-slate-400">
            <Sparkles className="h-3.5 w-3.5 text-cyan-300" />
            {ko ? "이번 판 구성" : "This run"} · {ko ? "쉬움" : "Easy"} {counts.easy} · {ko ? "보통" : "Normal"} {counts.normal} ·{" "}
            {ko ? "보스" : "Boss"} {counts.boss}
          </div>

          <div className="grid gap-1.5 rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2 text-[11px] text-slate-400 sm:grid-cols-2">
            {["choice", "typing", "order", "boss"].map((kind) => (
              <p key={kind} className="flex items-center gap-1.5">
                <span className="text-[13px] leading-none">{MISSION_BADGES[kind].icon}</span>
                <span className="font-medium text-slate-200">
                  {kind === "boss"
                    ? ko
                      ? "보스 미션 · 연속 3~5문제"
                      : "Boss mission · 3–5 in a row"
                    : ko
                      ? MISSION_BADGES[kind].ko
                      : MISSION_BADGES[kind].en}
                </span>
                <span className="text-slate-500">
                  {kind === "choice"
                    ? ko
                      ? "보기 4개에서 고르기"
                      : "Pick from 4 choices"
                    : kind === "typing"
                      ? ko
                        ? "문장을 그대로 입력"
                        : "Type the sentence"
                      : kind === "order"
                        ? ko
                          ? "단어 칩으로 문장 조립"
                          : "Build it with chips"
                        : ko
                          ? "틀리면 처음부터"
                          : "Miss one and restart"}
                </span>
              </p>
            ))}
          </div>

          <button
            type="button"
            onClick={start}
            data-testid="escape-solo-start"
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-cyan-400 py-3 font-display text-sm font-semibold text-[#04101a] transition hover:bg-cyan-300"
          >
            <Gamepad2 className="h-4 w-4" /> {ko ? "연습 시작" : "Start practice"}
          </button>

          <div className="grid gap-2 text-[11px] text-slate-500 sm:grid-cols-2">
            <p>· PC: 방향키 / WASD · 모바일: 화면 왼쪽 조이스틱</p>
            <p>· 미로를 누르면 그 칸까지 걸어갑니다(벽은 피해 갑니다)</p>
            <p>· 문에 닿으면 미션 · 시간 제한 없이 풀고, 정답이면 열리고 오답이면 1.5초 잠금</p>
            <p>· 미니맵(오른쪽 아래)과 가까운 문 화살표를 보세요</p>
            <p>· 문 25개를 모두 열어야 EXIT가 열립니다</p>
          </div>
        </section>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-display text-[11px] uppercase tracking-[0.2em] text-cyan-300/80">
              {ko ? "연습 모드" : "Practice"} · #{run.seed}
            </p>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={start}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-2.5 py-1.5 text-[11px] text-slate-300 transition hover:border-cyan-400/40"
              >
                <RotateCcw className="h-3.5 w-3.5" /> {ko ? "새 미로" : "New maze"}
              </button>
              <button
                type="button"
                onClick={goSettings}
                className="rounded-lg border border-white/15 px-2.5 py-1.5 text-[11px] text-slate-400 transition hover:border-white/35"
              >
                {ko ? "설정으로" : "Settings"}
              </button>
            </div>
          </div>

          {runMissions ? (
            <div className="flex flex-wrap gap-1.5 text-[10px] text-slate-400" data-run-missions>
              {["choice", "typing", "order", "boss"].map((kind) =>
                runMissions[kind] ? (
                  <span key={kind} className="rounded-lg border border-white/10 bg-white/[0.03] px-2 py-1">
                    {MISSION_BADGES[kind].icon} {ko ? MISSION_BADGES[kind].ko : MISSION_BADGES[kind].en} {runMissions[kind]}
                  </span>
                ) : null,
              )}
            </div>
          ) : null}

          {/* 🔁 2027-01-01 다음 1판 바로 하기 — 탈출 성공 화면(resultActions)에서 새 미로로 곧장 한 판 더(이탈 0). */}
          <EscapeArena
            key={run.seed}
            map={run.map}
            questions={run.questions}
            startAt={run.startAt}
            language={language}
            playerName={ko ? "나" : "Me"}
            resumeKey={`practice:${run.seed}`}
            recordMode="practice"
            teamMode="solo"
            onExit={goSettings}
            onFinish={(payload) => {
              clearPracticeRun(run.seed);
              setLastResult(payload);
            }}
            resultActions={
              <button
                type="button"
                data-testid="escape-next-round"
                onClick={start}
                className="min-h-[48px] rounded-xl border border-emerald-200/80 bg-gradient-to-r from-emerald-400 via-green-400 to-lime-300 px-4 py-2.5 font-display text-sm font-black text-[#04210f] shadow-[0_0_26px_-8px_rgba(52,211,153,0.9)] ring-2 ring-emerald-200/50 transition hover:brightness-105 active:scale-[0.99]"
              >
                {ko ? "▶ 다음 1판 바로 하기 (새 미로)" : "▶ Next round (new maze)"}
              </button>
            }
          />

          {lastResult ? (
            <p className="text-center text-[11px] text-slate-500">
              {ko ? "다음엔 더 빠르게! 새 미로로 다시 도전해 보세요." : "Faster next time — try a new maze."}{" "}
              <button type="button" onClick={start} className="font-semibold text-emerald-300 hover:underline">
                {ko ? "▶ 다음 1판 바로 하기" : "▶ Next round"}
              </button>
              {" · "}
              <Link to="/escape" className="text-cyan-300 hover:underline">
                {ko ? "대회 방 만들기" : "Host a room"}
              </Link>
            </p>
          ) : null}
        </div>
      )}
    </div>
  );
}
