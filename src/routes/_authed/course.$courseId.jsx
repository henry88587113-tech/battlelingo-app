import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Check, Loader2, Play, Trophy } from "lucide-react";
import { toast } from "sonner";
import GamePlayer from "@/components/games/GamePlayer";
import SaveStatusProvider from "@/components/games/SaveStatus";
import { getCourseState, joinCourse, startCourse, submitCourseRound } from "@/lib/course-fns";
import { courseHeadline, courseRoundHint } from "@/lib/course";
import { gameTitleOf } from "@/lib/games";
import { QUESTION_BANK } from "@/lib/questionBank";
import { pickRoomQuestions, roomDifficultyOf } from "@/lib/relay";

export const Route = createFileRoute("/_authed/course/$courseId")({
  head: () => ({ meta: [{ title: "오늘의 대회 · BATTLE LINGO" }] }),
  component: CoursePage,
});

function fmtScore(n) {
  return Number(n || 0).toLocaleString("en-US");
}

function CoursePage() {
  const { courseId } = Route.useParams();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [phase, setPhase] = useState("intro"); // intro | playing | stamped
  const [playRound, setPlayRound] = useState(1);
  const [runKey, setRunKey] = useState(0);
  const [saving, setSaving] = useState(false);
  const [justStamped, setJustStamped] = useState(null); // { roundIndex, score, roundMax, complete }
  const [pendingPayload, setPendingPayload] = useState(null);
  const autoNextRef = useRef(0);

  const load = useCallback(async () => {
    try {
      const res = await getCourseState({ data: { courseId } });
      setData(res);
      setError("");
      return res;
    } catch (err) {
      setError(err?.message || "대회 정보를 불러오지 못했습니다.");
      return null;
    } finally {
      setLoading(false);
    }
  }, [courseId]);

  useEffect(() => {
    load().then((res) => {
      if (res?.nextRound) setPlayRound(res.nextRound);
    });
    return () => window.clearTimeout(autoNextRef.current);
  }, [load]);

  const course = data?.course;
  const lang = course?.language === "en" ? "en" : "ko";
  const en = lang === "en";
  const rounds = course?.rounds || [];
  const total = rounds.length || 1;
  const stamps = data?.stamps || [];
  const stampByRound = useMemo(() => {
    const map = {};
    stamps.forEach((s) => {
      map[Number(s.roundIndex)] = s;
    });
    return map;
  }, [stamps]);
  const stampCount = stamps.length;
  const complete = stampCount >= total && total > 0;
  const currentRound = rounds.find((r) => r.roundIndex === playRound) || rounds[0] || null;
  const closed = Boolean(data?.closed);
  const budgetExpired = Boolean(data?.budgetExpired);

  // 라운드 문제 목록(서버 문제은행 게임만) — tidy/word-defense 는 컴포넌트 안의 무료 데이터
  const roundQuestions = useMemo(() => {
    if (!currentRound || !course) return [];
    if (["tidy-speed", "word-defense"].includes(currentRound.gameId)) return [];
    return pickRoomQuestions(QUESTION_BANK, currentRound.gameId, roomDifficultyOf(course.difficulty), currentRound.count || 10);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentRound?.gameId, currentRound?.count, course?.difficulty]);

  const join = async () => {
    setBusy("join");
    setError("");
    try {
      await joinCourse({ data: { courseId } });
      toast.success(en ? "Joined! Tap [Start]." : "참가 완료! [시작]을 눌러 주세요.");
      await load();
    } catch (err) {
      setError(err?.message || "참가하지 못했습니다.");
    } finally {
      setBusy("");
    }
  };

  const beginRound = async () => {
    if (!currentRound || closed || complete || budgetExpired) return;
    setBusy("start");
    setError("");
    try {
      if (!Number(data?.entry?.course_started_at)) {
        await startCourse({ data: { courseId } });
        await load();
      }
      setRunKey((k) => k + 1);
      setPhase("playing");
    } catch (err) {
      setError(err?.message || "시작하지 못했습니다.");
    } finally {
      setBusy("");
    }
  };

  const saveRound = async (payload) => {
    setSaving(true);
    setError("");
    try {
      const res = await submitCourseRound({ data: payload });
      setData((prev) => ({ ...prev, ...res, closed: prev?.closed }));
      setPendingPayload(null);
      setJustStamped({
        roundIndex: payload.roundIndex,
        score: res.savedScore,
        roundMax: res.roundMax,
        complete: res.complete,
        timeLeftMs: payload.timeLeftMs,
      });
      setPhase("stamped");
      const next = res.nextRound;
      if (!res.complete && next) {
        window.clearTimeout(autoNextRef.current);
        autoNextRef.current = window.setTimeout(() => {
          setPlayRound(next);
          setJustStamped(null);
          setPhase("intro");
        }, 2600);
      }
    } catch (err) {
      setError(err?.message || "도장을 저장하지 못했습니다. 다시 눌러 주세요.");
      setPendingPayload(payload);
    } finally {
      setSaving(false);
    }
  };

  const handleComplete = (result) => {
    if (!currentRound) return;
    const roundIndex = currentRound.roundIndex;
    const payload = {
      courseId,
      roundIndex,
      score: Math.max(0, Math.min(currentRound.maxScore, Math.round(Number(result?.score) || 0))),
      accuracy: Math.round(Number(result?.accuracy) || 0),
      combo: Math.round(Number(result?.combo) || 0),
      elapsedMs: Math.max(0, Math.round(Number(result?.elapsedMs) || 0)),
      ...(currentRound.gameId === "tidy-speed"
        ? {
            timeLeftMs: Math.max(0, Math.min(60000, Math.round(Number(result?.timeLeftMs) || 0))),
            tidySet: String(result?.setKey || "").slice(0, 40),
            tidyWrong: Math.max(0, Math.min(99, Math.round(Number(result?.wrongCount) || 0))),
            tidySlots: Array.isArray(result?.slots) ? result.slots.slice(0, 12) : [],
          }
        : {}),
    };
    saveRound(payload);
  };

  const goNext = () => {
    window.clearTimeout(autoNextRef.current);
    const next = Math.min(total, stampCount + 1);
    setPlayRound(next);
    setJustStamped(null);
    setPhase("intro");
  };

  if (loading) {
    return (
      <div className="panel px-5 py-12 text-center text-sm text-slate-400">
        <Loader2 className="mr-1.5 inline h-4 w-4 animate-spin" /> 오늘의 대회를 불러오는 중…
      </div>
    );
  }

  if (!course) {
    return (
      <div className="panel space-y-3 px-5 py-10 text-center" data-testid="course-missing">
        <p className="text-sm text-slate-300">{error || "오늘의 대회를 찾을 수 없습니다."}</p>
        <Link to="/" className="text-[12px] text-cyan-300">홈으로 돌아가기</Link>
      </div>
    );
  }

  const entry = data?.entry;
  const actionRound = currentRound && !stampByRound[currentRound.roundIndex] ? currentRound : rounds.find((r) => !stampByRound[r.roundIndex]) || null;
  const showResultBoard = complete || closed || budgetExpired || (!entry && closed);

  return (
    <div className="mx-auto max-w-3xl space-y-4 pb-16" data-testid="course-page">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => navigate({ to: "/" })}
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 px-2.5 py-1.5 text-[11px] text-slate-400 hover:border-white/25 hover:text-slate-200"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> {en ? "Home" : "홈"}
        </button>
        <span className="rounded-full border border-amber-400/30 bg-amber-400/10 px-2.5 py-1 text-[10px] font-semibold text-amber-100">
          {closed ? (en ? "Finished" : "오늘 대회 끝") : en ? "Open now" : "지금 열림"}
        </span>
      </div>

      <header className="panel space-y-3 border-amber-400/30 p-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div className="min-w-0">
            <p className="eyebrow">🏆 {en ? "Today's Event" : "오늘의 대회"}</p>
            <h1 className="mt-1 break-keep text-xl font-bold text-white sm:text-2xl" data-testid="course-title">
              {courseHeadline(course, lang)}
            </h1>
            <p className="mt-0.5 truncate text-[11px] text-slate-500">{course.name}</p>
          </div>
          <div className="text-right">
            <p className="font-display text-2xl font-bold tabular-nums text-amber-300" data-testid="course-total">{fmtScore(data?.total)}</p>
            <p className="text-[10px] text-slate-500">
              {en ? "My total" : "내 점수"} · {data?.rank ? `${en ? "Rank" : "순위"} ${data.rank}/${data.players}` : ""}
            </p>
          </div>
        </div>

        {/* 도장 칸 ①..N — 완료 초록 ✓ · 지금 금빛 맥박 · 대기 회색 */}
        <div className="flex flex-wrap items-center gap-2" data-testid="course-stamps">
          {rounds.map((r) => {
            const st = stampByRound[r.roundIndex];
            const isNow = !st && r.roundIndex === (actionRound?.roundIndex || -1) && !showResultBoard;
            return (
              <div key={r.roundIndex} className="flex items-center gap-1.5">
                <span
                  className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-[11px] font-bold ${
                    st
                      ? "bg-emerald-400 text-[#052e16]"
                      : isNow
                        ? "animate-pulse bg-amber-300 text-[#3a2500]"
                        : "border border-white/15 bg-white/5 text-slate-500"
                  }`}
                  data-testid={`course-stamp-${r.roundIndex}`}
                  data-stamped={st ? "1" : "0"}
                >
                  {st ? "✓" : r.roundIndex}
                </span>
                <span className={`text-[11px] ${st ? "text-emerald-200" : isNow ? "font-semibold text-amber-200" : "text-slate-500"}`}>
                  {st ? `${fmtScore(st.score)}${en ? " pts" : "점"}` : gameTitleOf(r.gameId, lang)}
                </span>
              </div>
            );
          })}
          <span className="ml-auto font-display text-xs tabular-nums text-slate-300" data-testid="course-stamp-count">
            {stampCount}/{total}
          </span>
        </div>

        {!budgetExpired && data?.budgetEndsAt > 0 && (
          <p className="text-[11px] text-slate-400" data-testid="course-budget">
            ⏱ {en ? "Time budget left" : "남은 시간"} {Math.max(0, Math.ceil((data.remainingMs || 0) / 60000))}
            {en ? " min" : "분"} · {en ? "ends" : "마감"} {course.ends_at ? new Date(course.ends_at).toLocaleTimeString("ko-KR", { timeZone: "Asia/Seoul", hour: "2-digit", minute: "2-digit", hour12: false }) : ""}
          </p>
        )}
      </header>

      {error && (
        <div className="panel border-rose-400/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-100" data-testid="course-error">
          {error}
          {pendingPayload && (
            <button
              type="button"
              onClick={() => saveRound(pendingPayload)}
              disabled={saving}
              className="ml-2 rounded-lg border border-rose-300/40 px-2 py-1 font-semibold"
            >
              {saving ? "저장 중…" : "다시 저장"}
            </button>
          )}
        </div>
      )}

      {/* 1) 아직 참가 전 → [참가] 큰 버튼 하나 */}
      {!entry && !closed && (
        <section className="panel space-y-3 p-5 text-center" data-testid="course-join-panel">
          <p className="text-sm text-slate-300">
            {en ? "One tap to join — no form to fill in!" : "1번 누르면 참가 끝! 입력할 내용은 없어요."}
          </p>
          <p className="text-[12px] text-slate-500">
            {rounds.map((r) => `${r.roundIndex}. ${gameTitleOf(r.gameId, lang)} (${r.count}${en ? " q" : "문항"})`).join(" → ")}
          </p>
          <button
            type="button"
            onClick={join}
            disabled={busy === "join"}
            data-testid="course-join-btn"
            className="inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-400 px-4 text-lg font-extrabold text-[#1a1204] shadow-lg disabled:opacity-60"
          >
            {busy === "join" ? <Loader2 className="h-5 w-5 animate-spin" /> : null}
            {en ? "Join" : "참가"}
          </button>
        </section>
      )}

      {/* 2) 코스 결과판 — 완주 · 마감 · 예산 종료 */}
      {entry && showResultBoard && (
        <section className="panel space-y-3 p-4" data-testid="course-result-board">
          <h2 className="flex items-center gap-1.5 text-base font-bold text-white">
            <Trophy className="h-4 w-4 text-amber-300" />
            {complete ? (en ? `${total}/${total} Complete!` : `${total}/${total} 완성!`) : budgetExpired ? (en ? "⏰ Time's up!" : "⏰ 시간 종료!") : (en ? "Today's event finished" : "오늘 대회 끝")}
            <span className="ml-auto font-display text-lg tabular-nums text-amber-300">{fmtScore(data?.total)}{en ? " pts" : "점"}</span>
          </h2>
          <div className="divide-y divide-white/5 rounded-xl border border-white/10">
            {rounds.map((r) => {
              const st = stampByRound[r.roundIndex];
              return (
                <div key={r.roundIndex} className="flex items-center gap-3 px-3 py-2.5 text-xs">
                  <span className={`grid h-6 w-6 place-items-center rounded-full text-[11px] font-bold ${st ? "bg-emerald-400 text-[#052e16]" : "border border-white/15 text-slate-500"}`}>
                    {st ? "✓" : r.roundIndex}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-slate-200">{gameTitleOf(r.gameId, lang)}</span>
                  {st ? (
                    <span className="font-display tabular-nums text-emerald-200">{fmtScore(st.score)} / {r.maxScore}</span>
                  ) : (
                    <span className="text-slate-500">{en ? "Not played" : "미완료"}</span>
                  )}
                </div>
              );
            })}
          </div>
          {(data?.board || []).length > 0 && (
            <div className="rounded-xl border border-white/10 px-3 py-2">
              <p className="mb-1 font-display text-[10px] uppercase tracking-[0.16em] text-slate-500">{en ? "Today's ranking" : "오늘 순위"}</p>
              {data.board.slice(0, 5).map((row, i) => (
                <p key={i} className={`flex justify-between py-0.5 text-[12px] ${row.me ? "font-bold text-amber-200" : "text-slate-300"}`}>
                  <span>{i + 1}. {row.name}{row.me ? (en ? " (me)" : " (나)") : ""}</span>
                  <span className="tabular-nums">{fmtScore(row.total)}</span>
                </p>
              ))}
            </div>
          )}
        </section>
      )}

      {/* 3) 지금 할 종목 — 큰 [시작] 버튼 하나 */}
      {entry && !showResultBoard && phase === "intro" && actionRound && (
        <section className="panel space-y-3 p-5 text-center" data-testid="course-intro-panel">
          <p className="font-display text-[10px] uppercase tracking-[0.2em] text-slate-500">
            {en ? `Game ${actionRound.roundIndex} / ${total}` : `${actionRound.roundIndex} / ${total} 종목`}
          </p>
          <h2 className="text-xl font-bold text-white sm:text-2xl" data-testid="course-current-game">
            {gameTitleOf(actionRound.gameId, lang)}
          </h2>
          <p className="text-[13px] font-medium text-slate-300">{courseRoundHint(actionRound.gameId, lang)}</p>
          <p className="text-[11px] text-slate-500">
            {actionRound.count}{en ? " questions" : "문항"} · {en ? "max" : "만점"} {actionRound.maxScore}{en ? " pts" : "점"} ·{" "}
            {actionRound.gameId === "tidy-speed" ? (en ? "60 s fixed" : "60초 고정") : `${actionRound.count * 7}~`}
          </p>
          <p className="text-[11px] text-amber-200/80">{en ? "A 3-step How-to-play card appears first." : "시작을 누르면 「어떻게 하는지」 3단계 안내 카드가 먼저 나와요."}</p>
          <button
            type="button"
            onClick={beginRound}
            disabled={busy === "start"}
            data-testid="course-start-btn"
            className="inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-cyan-400 to-violet-500 px-4 text-lg font-extrabold text-[#04101a] shadow-lg disabled:opacity-60"
          >
            {busy === "start" ? <Loader2 className="h-5 w-5 animate-spin" /> : <Play className="h-5 w-5" />}
            {en ? "Start" : "시작"}
          </button>
        </section>
      )}

      {/* 4) 도장 찍힘 — ✅ 도장! n/N + [다음 종목] */}
      {entry && phase === "stamped" && justStamped && (
        <section className="panel space-y-3 p-5 text-center" data-testid="course-stamped-panel">
          <div className="text-5xl">✅</div>
          <h2 className="text-xl font-bold text-white" data-testid="course-stamped-title">
            {justStamped.complete
              ? (en ? `${total}/${total} Complete!` : `${total}/${total} 완성!`)
              : (en ? `Stamped! ${justStamped.roundIndex}/${total}` : `도장! ${justStamped.roundIndex}/${total}`)}
          </h2>
          <p className="font-display text-2xl font-bold tabular-nums text-amber-300">
            +{fmtScore(justStamped.score)} <span className="text-xs text-slate-500">/ {justStamped.roundMax}</span>
          </p>
          {saving ? (
            <p className="text-[11px] text-slate-500"><Loader2 className="mr-1 inline h-3 w-3 animate-spin" />{en ? "Saving stamp…" : "도장 저장 중…"}</p>
          ) : justStamped.complete ? (
            <button
              type="button"
              onClick={() => { setJustStamped(null); setPhase("intro"); }}
              data-testid="course-result-btn"
              className="inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-400 px-4 text-lg font-extrabold text-[#1a1204]"
            >
              <Trophy className="h-5 w-5" /> {en ? "See results" : "결과 보기"}
            </button>
          ) : (
            <button
              type="button"
              onClick={goNext}
              data-testid="course-next-btn"
              className="inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-cyan-400 to-violet-500 px-4 text-lg font-extrabold text-[#04101a]"
            >
              <Check className="h-5 w-5" /> {en ? "Next game →" : "다음 종목 →"}
            </button>
          )}
        </section>
      )}

      {/* 5) 실제 게임 — 기존 GamePlayer 그대로(3단계 안내 카드 · 자동 채점 · 저장) */}
      {entry && phase === "playing" && actionRound && (
        <div data-testid="course-game-pane">
          <SaveStatusProvider saving={saving} matchFlow={false}>
            <GamePlayer
              key={`${actionRound.gameId}-${actionRound.roundIndex}-${runKey}`}
              gameId={actionRound.gameId}
              questions={roundQuestions}
              count={actionRound.count}
              language={lang}
              sessionKey={`course:${course.id}:${actionRound.roundIndex}`}
              seed={course.seed || course.id}
              roundIndex={actionRound.roundIndex}
              onComplete={handleComplete}
              onProgress={() => {}}
              onRestart={() => setRunKey((k) => k + 1)}
              onExit={() => setPhase("intro")}
            />
          </SaveStatusProvider>
        </div>
      )}
    </div>
  );
}
