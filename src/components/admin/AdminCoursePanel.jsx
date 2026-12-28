import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Loader2, Lock, Play, Square } from "lucide-react";
import { toast } from "sonner";
import { closeCourse, createCoursePreset, listAdminCourses } from "@/lib/course-fns";
import { COURSE_PRESETS, courseRoundCount, kstEndOfTodayIso, normalizeCourseGames } from "@/lib/course";
import { COURSE_GAME_POOL, gameTitleOf } from "@/lib/games";

/**
 * 🏆 「대회 코스」 관리자 패널 — /admin(대회 관리) 최상단, 관리자 전용.
 *  버튼 1개([오픈])로 1종 단판전 · 3종 미니 릴레이 · 5종 풀 릴레이 코스를 연다.
 *  참가자는 「오늘의 대회」 카드 1개만 본다(새 메뉴 0개).
 */

const DIFFS = [
  { id: "beginner", ko: "초급" },
  { id: "intermediate", ko: "중급" },
  { id: "advanced", ko: "고급" },
  { id: "all", ko: "전체 혼합" },
];

function defaultEndLocal() {
  // 오늘 23:59 (KST) — datetime-local 값은 브라우저 로컬 시간으로 보여 준다.
  const iso = kstEndOfTodayIso();
  const d = new Date(iso);
  const kst = new Date(d.getTime() + 9 * 60 * 60 * 1000);
  const pad = (n) => String(n).padStart(2, "0");
  return `${kst.getUTCFullYear()}-${pad(kst.getUTCMonth() + 1)}-${pad(kst.getUTCDate())}T23:59`;
}

export default function AdminCoursePanel() {
  const [courses, setCourses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [form, setForm] = useState(null);

  const load = useCallback(async () => {
    try {
      const rows = await listAdminCourses();
      setCourses(Array.isArray(rows) ? rows : []);
    } catch (err) {
      setCourses([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const openCourse = useMemo(() => courses.find((c) => ["open", "live"].includes(String(c.status || ""))), [courses]);

  const openDialog = (preset) => {
    setForm({
      preset: preset.id,
      rounds: preset.rounds,
      name: preset.nameKo,
      games: [...preset.defaultGames],
      language: "ko",
      difficulty: preset.difficulty,
      questionsPerGame: preset.questions,
      timeBudgetMin: preset.minutes,
      endsLocal: defaultEndLocal(),
    });
  };

  const toggleGame = (id) => {
    setForm((cur) => {
      if (!cur) return cur;
      if (cur.games.includes(id)) return { ...cur, games: cur.games.filter((g) => g !== id) };
      if (cur.games.length >= cur.rounds) return { ...cur, games: [...cur.games.slice(0, cur.rounds - 1), id] };
      return { ...cur, games: [...cur.games, id] };
    });
  };

  const submit = async () => {
    if (!form) return;
    if (form.games.length !== form.rounds) {
      toast.error(`${form.rounds}개 종목을 골라 주세요.`);
      return;
    }
    if (openCourse && !window.confirm(`지금 열린 대회(${openCourse.name})가 있어요.\n새 대회로 덮어쓸까요?`)) return;
    setBusy("create");
    try {
      const endsAt = form.endsLocal ? new Date(form.endsLocal).toISOString() : kstEndOfTodayIso();
      await createCoursePreset({
        data: {
          preset: form.preset,
          name: form.name?.trim() || undefined,
          games: normalizeCourseGames(form.preset, form.games),
          language: form.language,
          difficulty: form.difficulty,
          questionsPerGame: Number(form.questionsPerGame) || 10,
          timeBudgetMin: Number(form.timeBudgetMin) || 3,
          endsAt,
        },
      });
      toast.success("오늘의 대회를 열었어요! 참가자 화면에 카드가 바로 뜹니다.");
      setForm(null);
      await load();
    } catch (err) {
      toast.error(err?.message || "대회를 열지 못했습니다.");
    } finally {
      setBusy("");
    }
  };

  const closeNow = async (courseId) => {
    if (!window.confirm("오늘의 대회를 닫을까요? 참가자는 결과만 볼 수 있어요.")) return;
    setBusy("close");
    try {
      await closeCourse({ data: { courseId } });
      toast.success("오늘의 대회를 닫았습니다.");
      await load();
    } catch (err) {
      toast.error(err?.message || "닫지 못했습니다.");
    } finally {
      setBusy("");
    }
  };

  return (
    <section data-testid="admin-course-panel" className="panel space-y-3 border-amber-400/25 p-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="eyebrow">Today&apos;s Event · Course Presets</p>
          <h2 className="mt-1 flex items-center gap-1.5 text-base font-semibold text-white">🏆 대회 코스 (관리자)</h2>
          <p className="mt-0.5 text-[11px] text-slate-500">버튼 하나만 누르면 종목·시간이 자동으로 채워집니다. 참가자는 「오늘의 대회」 카드 1개만 봅니다.</p>
        </div>
        {loading && <Loader2 className="h-4 w-4 animate-spin text-slate-500" />}
      </div>

      {openCourse ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-400/30 bg-emerald-400/10 px-3 py-2.5" data-testid="admin-course-open">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-emerald-100">🟢 지금 열림 · {openCourse.name}</p>
            <p className="mt-0.5 text-[11px] text-emerald-200/80">
              {(openCourse.games || []).map((id) => gameTitleOf(id, "ko")).join(" → ")} · {openCourse.time_budget_min}분 컷 · 참가 {openCourse.players || 0}명 · 시드 {openCourse.seed}
            </p>
          </div>
          <button
            type="button"
            onClick={() => closeNow(openCourse.id)}
            disabled={busy === "close"}
            data-testid="admin-course-close"
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-400/40 bg-rose-500/10 px-3 py-1.5 text-[11px] font-semibold text-rose-100 transition hover:bg-rose-500/20 disabled:opacity-60"
          >
            {busy === "close" ? <Loader2 className="h-3 w-3 animate-spin" /> : <Square className="h-3 w-3" />} 닫기
          </button>
        </div>
      ) : (
        <p className="text-[11px] text-slate-500" data-testid="admin-course-none">지금 열린 대회가 없어요. 아래 프리셋 버튼 중 하나를 누르세요.</p>
      )}

      <div className="grid gap-2 sm:grid-cols-3">
        {COURSE_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            onClick={() => openDialog(preset)}
            data-testid={`admin-course-preset-${preset.id}`}
            className="group rounded-2xl border border-white/10 bg-white/[0.03] p-3 text-left transition hover:border-amber-400/50 hover:bg-amber-400/[0.07]"
          >
            <p className="text-sm font-bold text-white">{preset.emoji} {preset.ko}</p>
            <p className="mt-0.5 text-[11px] font-semibold text-amber-200">{preset.line}</p>
            <p className="mt-1 text-[10px] leading-relaxed text-slate-400">{preset.hint}</p>
          </button>
        ))}
      </div>

      {form && typeof document !== "undefined" && createPortal(
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/70 p-4" data-testid="admin-course-dialog">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-white/10 bg-[#0b132b] p-4 shadow-2xl">
            <h3 className="text-base font-bold text-white">
              {COURSE_PRESETS.find((p) => p.id === form.preset)?.emoji} {COURSE_PRESETS.find((p) => p.id === form.preset)?.ko} 열기
            </h3>

            <label className="mt-3 block text-[11px] text-slate-400">
              대회 이름
              <input
                type="text"
                value={form.name}
                maxLength={60}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="mt-1 w-full rounded-lg border border-white/15 bg-white/[0.05] px-3 py-2 text-sm text-white outline-none focus:border-amber-400/60"
              />
            </label>

            <p className="mt-3 text-[11px] text-slate-400">종목 ({form.games.length}/{form.rounds} · 누른 순서대로 1→{form.rounds}라운드)</p>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {COURSE_GAME_POOL.map((id) => {
                const idx = form.games.indexOf(id);
                const active = idx >= 0;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => toggleGame(id)}
                    data-testid={`admin-course-game-${id}`}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] transition ${
                      active ? "border-amber-400/60 bg-amber-400/15 text-amber-100" : "border-white/10 bg-white/[0.03] text-slate-400 hover:border-white/25"
                    }`}
                  >
                    {active && <span className="grid h-4 w-4 place-items-center rounded-full bg-amber-400 text-[9px] font-bold text-[#1a1204]">{idx + 1}</span>}
                    {gameTitleOf(id, "ko")}
                  </button>
                );
              })}
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2">
              <label className="text-[11px] text-slate-400">
                방 언어
                <select
                  value={form.language}
                  onChange={(e) => setForm({ ...form, language: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-white/15 bg-[#0b132b] px-2 py-2 text-sm text-white"
                >
                  <option value="ko">한국어 (ko)</option>
                  <option value="en">English (en)</option>
                </select>
              </label>
              <label className="text-[11px] text-slate-400">
                난이도
                <select
                  value={form.difficulty}
                  onChange={(e) => setForm({ ...form, difficulty: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-white/15 bg-[#0b132b] px-2 py-2 text-sm text-white"
                >
                  {DIFFS.map((d) => (
                    <option key={d.id} value={d.id}>{d.ko}</option>
                  ))}
                </select>
              </label>
              <label className="text-[11px] text-slate-400">
                종목당 문제 수 (tidy 15 고정)
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={form.questionsPerGame}
                  onChange={(e) => setForm({ ...form, questionsPerGame: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-white/15 bg-white/[0.05] px-2 py-2 text-sm text-white"
                />
              </label>
              <label className="text-[11px] text-slate-400">
                코스 예산(분)
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={form.timeBudgetMin}
                  onChange={(e) => setForm({ ...form, timeBudgetMin: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-white/15 bg-white/[0.05] px-2 py-2 text-sm text-white"
                />
              </label>
            </div>

            <label className="mt-3 block text-[11px] text-slate-400">
              마감 시각 (기본 오늘 23:59)
              <input
                type="datetime-local"
                value={form.endsLocal}
                onChange={(e) => setForm({ ...form, endsLocal: e.target.value })}
                className="mt-1 w-full rounded-lg border border-white/15 bg-white/[0.05] px-2 py-2 text-sm text-white"
              />
            </label>

            <div className="mt-3 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-[11px] text-slate-400">
              <p className="flex items-center gap-1"><Lock className="h-3 w-3" /> 고정 규칙: 문제당 10점 · 종목 끝날 때마다 도장(최고점 유지) · 스탬프 합산</p>
              <p className="mt-1">
                미리보기: {form.games.map((id, i) => {
                  const count = courseRoundCount(id, { questionsPerGame: Number(form.questionsPerGame) || 10, difficulty: form.difficulty });
                  return `${i + 1}. ${gameTitleOf(id, "ko")} ${count}문항/${count * 10}점`;
                }).join(" · ")}
              </p>
            </div>

            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => setForm(null)}
                className="flex-1 rounded-xl border border-white/15 px-3 py-2.5 text-sm text-slate-300 hover:bg-white/5"
              >
                취소
              </button>
              <button
                type="button"
                onClick={submit}
                disabled={busy === "create"}
                data-testid="admin-course-create"
                className="inline-flex flex-[1.6] items-center justify-center gap-1.5 rounded-xl bg-amber-400 px-3 py-2.5 text-sm font-bold text-[#1a1204] transition hover:bg-amber-300 disabled:opacity-60"
              >
                {busy === "create" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />} 오픈
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </section>
  );
}
