import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { getTodayCourse, joinCourse } from "@/lib/course-fns";
import { courseHeadline, courseStampState } from "@/lib/course";
import { useAuth } from "@/lib/AuthContext";
import { useLang, translateUi } from "@/lib/utils";
import { gameTitleOf } from "@/lib/games";

/**
 * 🏆 「오늘의 대회」 카드 1개 — 홈 최상단 + 마이페이지 맨 위(같은 컴포넌트, 두 자리).
 *
 *  ① 예정 / ② 참가 가능 → [참가]  →  ③ 참가 완료 → [입장]  →  ③-b 이어하기 → [이어서 입장]  →  ④ 끝남 → [결과 보기]
 *  · 열린 코스가 없고 예정 코스도 없으면 카드는 스스로 숨는다(null).
 *  · 참가자 메뉴는 하나도 늘리지 않는다 — 이 카드가 유일한 새 진입점.
 */
export default function TodayCourseCard({ className = "" }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [lang] = useLang();
  const en = lang === "en";
  const t = (text) => translateUi(text, lang);
  const [state, setState] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await getTodayCourse();
      setState(res || { course: null });
    } catch {
      setState({ course: null });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const onVisible = () => {
      if (typeof document === "undefined" || document.visibilityState === "visible") load();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [load]);

  if (loading || !state?.course) return null;

  const course = state.course;
  const games = course.games || course.relay_games || [];
  const total = course.roundCount || games.length || 1;
  const stamps = state.stamps || [];
  const stampCount = stamps.length;
  const doneRounds = new Set(stamps.map((s) => Number(s.roundIndex)));
  const entry = state.entry;
  const open = Boolean(state.open);
  const startsAt = Date.parse(course.starts_at || "") || 0;
  const now = Number(state.serverNow) || Date.now();
  const uiState = courseStampState({
    status: open ? "open" : "closed",
    entry,
    stampCount,
    total,
    startsAt,
    now,
  });

  const startLabel = startsAt
    ? new Date(startsAt).toLocaleTimeString("ko-KR", { timeZone: "Asia/Seoul", hour: "2-digit", minute: "2-digit", hour12: false })
    : "";
  const badge = uiState === "upcoming" ? (en ? `Starts ${startLabel}` : `오늘 ${startLabel} 시작`) : open ? (en ? "Open now" : "지금 열림") : (en ? "Finished" : "오늘 대회 끝");

  const joinNow = async () => {
    if (!user) {
      navigate({ to: "/login" });
      return;
    }
    setBusy(true);
    try {
      await joinCourse({ data: { courseId: course.id } });
      toast.success(en ? "You joined today's event!" : "참가 완료! [입장]을 눌러 시작해요!");
      await load();
    } catch (err) {
      toast.error(err?.message || (en ? "Could not join." : "참가하지 못했습니다."));
    } finally {
      setBusy(false);
    }
  };

  const goCourse = () => navigate({ to: "/course/$courseId", params: { courseId: course.id } });

  let actionLabel = "";
  let helper = "";
  let onClick = goCourse;
  if (uiState === "upcoming") {
    actionLabel = entry ? (en ? "Enter" : "입장") : en ? "Join" : "참가";
    helper = entry ? (en ? `${startLabel} start · ${total} games` : `오늘 ${startLabel} 시작 · ${total}종목`) : en ? "One tap to join!" : "1번 누르면 참가 끝!";
    onClick = entry ? goCourse : joinNow;
  } else if (uiState === "open") {
    actionLabel = en ? "Join" : "참가";
    helper = en ? "One tap to join!" : "1번 누르면 참가 끝!";
    onClick = joinNow;
  } else if (uiState === "joined") {
    actionLabel = en ? "Enter" : "입장";
    helper = en ? `${course.time_budget_min || 3} min is enough!` : `${course.time_budget_min || 3}분이면 끝!`;
    onClick = goCourse;
  } else if (uiState === "resume") {
    actionLabel = en ? "Continue" : "이어서 입장";
    helper = en ? `Continue from game ${stampCount + 1}` : `${stampCount + 1}번 종목부터 계속해요`;
    onClick = goCourse;
  } else if (uiState === "done") {
    actionLabel = en ? "See results" : "결과 보기";
    helper = en ? `${total}/${total} complete!` : `${total}/${total} 완성!`;
    onClick = goCourse;
  } else {
    actionLabel = en ? "See results" : "결과 보기";
    helper = en ? `${stampCount}/${total} stamped` : `${stampCount}/${total}까지 찍었어요`;
    onClick = goCourse;
  }

  return (
    <section
      data-testid="today-course-card"
      className={`panel relative overflow-hidden border-amber-400/35 bg-gradient-to-br from-amber-400/[0.10] via-transparent to-transparent p-4 ${className}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="inline-flex items-center gap-1.5 font-display text-[10px] uppercase tracking-[0.18em] text-amber-200">
          <span aria-hidden="true">🏆</span> {en ? "Today's Event" : "오늘의 대회"}
        </p>
        <span className="rounded-full border border-amber-400/30 bg-amber-400/10 px-2 py-0.5 text-[10px] font-semibold text-amber-100" data-testid="today-course-badge">
          {badge}
        </span>
      </div>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-lg font-bold text-white sm:text-xl" data-testid="today-course-headline">
          {courseHeadline(course, en ? "en" : "ko")}
        </h3>
        <div className="flex items-center gap-1" aria-label={en ? "Stamps" : "도장"} data-testid="today-course-stamps">
          {Array.from({ length: total }).map((_, i) => {
            const done = doneRounds.has(i + 1);
            const current = !done && i + 1 === stampCount + 1 && (uiState === "joined" || uiState === "resume");
            return (
              <span
                key={i}
                className={`grid h-5 w-5 place-items-center rounded-full text-[10px] font-bold ${
                  done
                    ? "bg-emerald-400 text-[#052e16]"
                    : current
                      ? "animate-pulse bg-amber-300 text-[#3a2500]"
                      : "border border-white/15 bg-white/5 text-slate-500"
                }`}
                data-stamped={done ? "1" : "0"}
              >
                {done ? "✓" : i + 1}
              </span>
            );
          })}
          <span className="ml-1 font-display text-xs tabular-nums text-slate-300" data-testid="today-course-count">
            {stampCount}/{total}
          </span>
        </div>
      </div>

      <p className="mt-1 truncate text-[11px] text-slate-400" data-testid="today-course-games">
        {games.map((id) => gameTitleOf(id, en ? "en" : "ko")).join(" → ")}
        {state.total > 0 ? ` · ${en ? "My total" : "내 점수"} ${state.total}${en ? " pts" : "점"}` : ""}
      </p>

      <button
        type="button"
        onClick={onClick}
        disabled={busy}
        data-testid="today-course-action"
        className="mt-3 inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-400 px-4 text-lg font-extrabold text-[#1a1204] shadow-lg shadow-amber-500/20 transition hover:from-amber-300 hover:to-orange-300 disabled:opacity-60"
      >
        {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : null}
        {actionLabel}
      </button>
      <p className="mt-1.5 text-center text-[11px] font-medium text-slate-400" data-testid="today-course-helper">
        {t(helper)}
      </p>
    </section>
  );
}
