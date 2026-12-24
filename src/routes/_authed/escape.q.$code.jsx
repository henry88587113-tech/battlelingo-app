import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Copy,
  Crown,
  Download,
  Loader2,
  Play,
  RefreshCw,
  Trophy,
  Users,
} from "lucide-react";
import EscapeArena from "@/components/escape/EscapeArena";
import EscapeLeaderboard from "@/components/escape/EscapeLeaderboard";
import { useAuth } from "@/lib/AuthContext";
import {
  ESCAPE_DOORS,
  ESCAPE_TIERS,
  attachQuestionsToDoors,
  buildEscapeMap,
  formatEscapeTime,
  rankEscapePlayers,
} from "@/lib/escapeRoom";
import { escapePoolFor, resolveEscapeQuestionSet, spreadEscapeQuestionSet, unpackEscapeSelection } from "@/lib/escapePool";
import {
  createEscapeMainTournament,
  escapePlayerOf,
  fetchEscapeResults,
  findEscapeEventByCode,
  getEscapeResult,
  qualifyEscapeEvent,
  submitEscapeResult,
  updateEscapeEvent,
} from "@/lib/escapeRoomData";
import { formatKst } from "@/lib/tournament";
import { appUrl } from "@/lib/basePath";
import { OWNER_EMAILS } from "@/config/firebase";

export const Route = createFileRoute("/_authed/escape/q/$code")({
  head: () => ({
    meta: [
      { title: "방탈출 예선 기록전 · BATTLE LINGO" },
      { name: "description", content: "1회 도전으로 완주 기록을 제출하는 방탈출 예선. 상위 N명이 본선 토너먼트에 진출합니다." },
    ],
  }),
  component: EscapeQualifierPage,
});

const TOP_N_OPTIONS = [8, 16, 32, 100];

function EscapeQualifierPage() {
  const { code: rawCode } = Route.useParams();
  const code = String(rawCode || "").toUpperCase();
  const { user } = useAuth();
  const navigate = useNavigate();
  const player = useMemo(() => escapePlayerOf(user), [user]);
  const isAdmin = Boolean(user?.email && OWNER_EMAILS.includes(String(user.email).toLowerCase()));

  const [event, setEvent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [results, setResults] = useState([]);
  const [loadingResults, setLoadingResults] = useState(false);
  const [myResult, setMyResult] = useState(null);
  // 🔑 방탈랭킹 저장 결과 — EscapeArena 가 완주 후 알려 준다(saved·guest·error).
  const [rankSave, setRankSave] = useState({ state: "idle" });
  const [phase, setPhase] = useState("intro");
  const [run, setRun] = useState(null);
  const [nickname, setNickname] = useState(player.guest ? "" : player.name);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [topN, setTopN] = useState(16);
  const [qualifyBusy, setQualifyBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const isHost = Boolean(event && (event.host_email === String(user?.email || "").toLowerCase() || isAdmin));

  const loadEvent = useCallback(async () => {
    setLoading(true);
    try {
      const found = await findEscapeEventByCode(code);
      setEvent(found);
      if (found?.id) setTopN(Number(found.qualified_count) || 16);
    } finally {
      setLoading(false);
    }
  }, [code]);

  const loadResults = useCallback(async () => {
    if (!code) return;
    setLoadingResults(true);
    try {
      const list = await fetchEscapeResults(code);
      setResults(list);
    } catch {
      setResults([]);
    } finally {
      setLoadingResults(false);
    }
  }, [code]);

  useEffect(() => {
    loadEvent();
    loadResults();
  }, [loadEvent, loadResults]);

  useEffect(() => {
    if (!autoRefresh) return undefined;
    const id = setInterval(loadResults, 30000);
    return () => clearInterval(id);
  }, [autoRefresh, loadResults]);

  useEffect(() => {
    let alive = true;
    getEscapeResult(code, player.uid).then((value) => {
      if (!alive) return;
      if (value) {
        setMyResult(value);
        setPhase("submitted");
      }
    });
    return () => {
      alive = false;
    };
  }, [code, player.uid]);

  const map = useMemo(() => {
    if (!event) return null;
    try {
      return buildEscapeMap(event.map_seed || 1, event.tier_counts || undefined);
    } catch {
      return null;
    }
  }, [event]);

  const questions = useMemo(() => {
    if (!event || !map) return [];
    // 선생님이 올린 세트로 연 예선 — 문항 본문을 대회 레코드에 함께 저장해 두었으므로 그대로 붙인다.
    const teacherBodies = Array.isArray(event.teacher_questions) ? event.teacher_questions.filter(Boolean) : [];
    if (teacherBodies.length) {
      return spreadEscapeQuestionSet(
        attachQuestionsToDoors(map, teacherBodies).filter(Boolean),
        event.map_seed || 1,
      );
    }
    const selection = unpackEscapeSelection(event.selection);
    const pool = escapePoolFor(event.language);
    // 미션 배치·보스 미션 문제 수는 대회 seed로 정해져 참가자 전원이 같은 구성을 받는다.
    const resolved = resolveEscapeQuestionSet(pool, selection, event.tier_counts || undefined, event.map_seed || 1);
    return attachQuestionsToDoors(map, resolved);
  }, [event, map]);

  const ranked = useMemo(
    () =>
      rankEscapePlayers(
        Object.fromEntries(results.map((row) => [row.uid, { ...row, name: row.name || "PLAYER" }])),
      ),
    [results],
  );
  const qualified = event?.qualified || [];

  const startRun = async () => {
    if (!event) return;
    setBusy(true);
    setError("");
    try {
      const existing = await getEscapeResult(code, player.uid);
      if (existing) {
        setMyResult(existing);
        setPhase("submitted");
        return;
      }
      const entry = { ...player, name: (nickname || "").trim() || player.name };
      setRun({ map, questions, startAt: Date.now() + 3200, player: entry });
      setPhase("playing");
    } catch (err) {
      setError(err?.message || "시작하지 못했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const onFinish = async (payload) => {
    try {
      const entry = run?.player || player;
      const response = await submitEscapeResult(code, entry, payload);
      setMyResult(response.result || payload);
      setPhase("submitted");
      loadResults();
    } catch (err) {
      setError(err?.message || "기록을 제출하지 못했습니다.");
      setPhase("submitted");
    }
  };

  const confirmQualify = async () => {
    if (!event) return;
    const picks = ranked.slice(0, Math.min(topN, ranked.length));
    if (!picks.length) {
      setError("선발할 기록이 없습니다.");
      return;
    }
    setQualifyBusy(true);
    setError("");
    try {
      await qualifyEscapeEvent(event, picks);
      await loadEvent();
    } catch (err) {
      setError(err?.message || "선발을 확정하지 못했습니다.");
    } finally {
      setQualifyBusy(false);
    }
  };

  const makeMainTournament = async () => {
    if (!event || !qualified.length) return;
    setQualifyBusy(true);
    setError("");
    try {
      const tournament = await createEscapeMainTournament(event, qualified, {
        email: user?.email,
        name: user?.nickname || user?.full_name || user?.email,
      });
      await updateEscapeEvent(event.id, { main_tournament_id: tournament.id });
      await loadEvent();
      navigate({ to: "/tournaments/$tournamentId", params: { tournamentId: tournament.id } });
    } catch (err) {
      setError(err?.message || "본선 대회를 만들지 못했습니다.");
    } finally {
      setQualifyBusy(false);
    }
  };

  const copyRoster = async () => {
    const text = qualified
      .map((row) => `${row.rank}. ${row.name} — ${row.doors}/${ESCAPE_DOORS} · ${row.escaped_ms == null ? "미완주" : formatEscapeTime(row.escaped_ms)}`)
      .join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  const downloadRoster = () => {
    const header = "rank,name,doors,escape_ms,escape_time,penalties\n";
    const body = qualified
      .map((row) => `${row.rank},"${String(row.name || "").replace(/"/g, '""')}",${row.doors},${row.escaped_ms ?? ""},${row.escaped_ms == null ? "" : formatEscapeTime(row.escaped_ms)},${row.penalties}`)
      .join("\n");
    const blob = new Blob([header + body], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${code}-qualified.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return (
      <div className="panel grid place-items-center gap-2 p-10 text-slate-400">
        <Loader2 className="h-5 w-5 animate-spin" />
        <p className="text-[11px]">예선 대회를 불러오는 중...</p>
      </div>
    );
  }

  if (!event) {
    return (
      <div className="panel space-y-3 p-6 text-center">
        <p className="text-sm font-semibold text-white">예선 대회를 찾을 수 없습니다</p>
        <p className="text-[11px] text-slate-400">코드 {code} · 대회가 삭제되었거나 주소가 다릅니다.</p>
        <Link to="/escape" className="inline-block rounded-xl bg-cyan-400 px-4 py-2 text-xs font-semibold text-[#04101a]">
          방탈출 입구로
        </Link>
      </div>
    );
  }

  if (event.mode !== "qualifier") {
    return (
      <div className="panel space-y-3 p-6 text-center">
        <p className="text-sm font-semibold text-white">이 코드는 대기실형 대회입니다</p>
        <button
          type="button"
          onClick={() => navigate({ to: "/escape/room/$code", params: { code } })}
          className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-400 px-4 py-2 text-xs font-semibold text-[#04101a]"
        >
          대기실로 이동 <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>
    );
  }

  const tierCounts = event.tier_counts || map?.tierCounts || {};

  return (
    <div className="space-y-4">
      <div className="panel p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="eyebrow text-amber-300/80">Escape Qualifier · {code}</p>
            <h2 data-no-i18n className="mt-1 text-lg font-bold text-white">
              {event.name}
            </h2>
            <p className="mt-1 text-[11px] text-slate-400">
              {event.language === "en" ? "English" : "한국어"} · 정원 {event.capacity}명 · 참가 {results.length}명
              {event.starts_at ? ` · ${formatKst(event.starts_at)}` : ""} ·{" "}
              {event.status === "qualified" ? `선발 ${event.qualified_count}명 확정` : "참가 접수"}
            </p>
            {event.question_source === "teacher" ? (
              <p data-testid="qualifier-teacher-set" className="mt-1 inline-flex items-center gap-1 rounded-md border border-violet-400/30 bg-violet-400/10 px-2 py-0.5 text-[10px] text-violet-100">
                👩‍🏫 교사 문제 세트{event.teacher_set_title ? ` · ${event.teacher_set_title}` : ""}
                {event.teacher_set_code ? ` (${event.teacher_set_code})` : ""}
              </p>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(appUrl(`/escape/q/${code}`));
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1600);
                } catch {
                  setCopied(false);
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-2.5 py-1.5 text-[11px] text-slate-300 hover:border-white/35"
            >
              <Copy className="h-3.5 w-3.5" /> {copied ? "복사됨" : "참가 링크"}
            </button>
            <button
              type="button"
              onClick={() => setAutoRefresh((value) => !value)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] ${
                autoRefresh ? "border-cyan-400/40 bg-cyan-400/10 text-cyan-100" : "border-white/15 text-slate-400"
              }`}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingResults ? "animate-spin" : ""}`} /> 30초 자동 {autoRefresh ? "ON" : "OFF"}
            </button>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {["easy", "normal", "boss"].map((tier) => (
            <span
              key={tier}
              className="rounded-lg px-2 py-1 font-display text-[10px] font-semibold"
              style={{ background: ESCAPE_TIERS[tier].soft, color: ESCAPE_TIERS[tier].color }}
            >
              {ESCAPE_TIERS[tier].ko} {tierCounts[tier] || 0}
            </span>
          ))}
          <span className="rounded-lg border border-white/10 px-2 py-1 font-display text-[10px] text-slate-400">문 {ESCAPE_DOORS}개 · 미로 #{event.map_seed}</span>
          <span className="rounded-lg border border-white/10 px-2 py-1 font-display text-[10px] text-slate-400">오답 1.5초 잠금</span>
          <span className="rounded-lg border border-cyan-400/25 bg-cyan-400/10 px-2 py-1 font-display text-[10px] text-cyan-100">
            🔒 4지선다 · ⌨️ 타이핑 · 🧩 문장 나열 · 👑 보스 미션
          </span>
        </div>
      </div>

      {error ? <p className="text-[11px] text-rose-400">{error}</p> : null}

      {/* 참가 / 내 기록 */}
      {phase === "intro" ? (
        <section className="panel space-y-3 p-4 sm:p-5">
          <div className="flex items-center gap-2">
            <Play className="h-4 w-4 text-cyan-300" />
            <h3 className="text-sm font-semibold text-white">1회 도전 · 기록 제출</h3>
          </div>
          <p className="text-[11px] leading-relaxed text-slate-400">
            각자 같은 미로·같은 25문으로 한 번 달립니다. 문마다 <span className="text-cyan-200">4지선다·타이핑·문장 나열</span> 미션이 번갈아 나오고,
            <span className="text-amber-200"> 보스 문은 연속 3~5문제</span>를 맞혀야 열립니다. 완주하면 문 25개 + 탈출 시간(1/1000초)이 한 번만
            저장되고, 그 기록으로 순위를 정합니다.
          </p>
          <div className="flex flex-wrap items-end gap-2">
            <label className="min-w-[160px] flex-1">
              <span className="mb-1 block font-display text-[10px] uppercase tracking-[0.2em] text-slate-500">표시 이름</span>
              <input
                value={nickname}
                onChange={(input) => setNickname(input.target.value)}
                maxLength={20}
                placeholder="닉네임"
                className="w-full rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-sm text-white outline-none placeholder:text-slate-600 focus:border-cyan-400/50"
              />
            </label>
            <button
              type="button"
              onClick={startRun}
              disabled={busy || !map || questions.length < ESCAPE_DOORS}
              className="inline-flex items-center gap-2 rounded-xl bg-cyan-400 px-4 py-2.5 font-display text-xs font-semibold text-[#04101a] transition hover:bg-cyan-300 disabled:opacity-50"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trophy className="h-4 w-4" />} 도전 시작
            </button>
          </div>
          {myResult ? (
            <p className="text-[11px] text-amber-300">이미 제출한 기록이 있습니다 · {formatEscapeTime(myResult.escapedMs)}</p>
          ) : null}
        </section>
      ) : null}

      {phase === "playing" && run?.map ? (
        <EscapeArena
          key={`${code}-${run.startAt}`}
          map={run.map}
          questions={run.questions}
          startAt={run.startAt}
          language={event.language}
          playerName={run?.player?.name || player.name}
          onFinish={onFinish}
          onExit={() => setPhase(myResult ? "submitted" : "intro")}
          recordMode="qualifier"
          teamMode="solo"
          recordCode={code}
          onRankSave={setRankSave}
        />
      ) : null}

      {phase === "submitted" ? (
        <section className="panel border-emerald-400/25 bg-emerald-500/[0.06] p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-emerald-300" />
              <div>
                <p className="text-sm font-semibold text-white">기록 제출 완료</p>
                <p className="text-[11px] text-slate-400">
                  {myResult?.doors ?? 0}/{ESCAPE_DOORS}문 · 오답 {myResult?.penalties ?? 0} · 1인 1회
                </p>
              </div>
            </div>
            <p className="rounded-lg border border-white/10 px-2 py-1 font-display text-[10px] text-slate-400">수정 불가</p>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-1.5">
            <div className="rounded-xl border border-white/10 bg-black/20 px-2 py-2 text-center">
              <p className="font-display text-[9px] uppercase tracking-[0.14em] text-slate-500">탈출 시간</p>
              <p className="font-display text-base font-bold tabular-nums text-emerald-200">
                {myResult?.escapedMs != null ? formatEscapeTime(myResult.escapedMs) : "미완주"}
              </p>
            </div>
            <div className="rounded-xl border border-white/10 bg-black/20 px-2 py-2 text-center">
              <p className="font-display text-[9px] uppercase tracking-[0.14em] text-slate-500">문제 점수</p>
              <p className="font-display text-base font-bold tabular-nums text-cyan-200">{myResult?.score ?? 0}</p>
            </div>
            <div className="rounded-xl border border-white/10 bg-black/20 px-2 py-2 text-center">
              <p className="font-display text-[9px] uppercase tracking-[0.14em] text-slate-500">정답 / 오답</p>
              <p className="font-display text-base font-bold tabular-nums text-white">
                {myResult?.correct ?? myResult?.doors ?? 0}
                <span className="text-[11px] text-rose-300"> / {myResult?.penalties ?? 0}</span>
              </p>
            </div>
          </div>
          <p className="mt-2 text-[11px] text-slate-500">
            순위표는 필요할 때 새로고침됩니다. 주최자가 상위 N명을 선발하면 본선 토너먼트 진출 명단이 확정됩니다.
          </p>
          {rankSave.state === "saved" ? (
            <p data-testid="escape-rank-saved" className="mt-2 flex flex-wrap items-center gap-1.5 rounded-lg border border-amber-300/30 bg-amber-300/10 px-2.5 py-1.5 text-[11px] text-amber-100">
              🔑 방탈랭킹에 저장됐어요.
              <Link to="/rankings" className="font-semibold text-amber-200 underline underline-offset-2">방탈랭킹 보기</Link>
            </p>
          ) : rankSave.state === "guest" ? (
            <p data-testid="escape-rank-guest" className="mt-2 flex flex-wrap items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-[11px] text-slate-300">
              🔑 로그인하면 방탈랭킹에 완주 기록이 저장돼요.
              <Link to="/login" className="font-semibold text-cyan-300 underline underline-offset-2">로그인</Link>
            </p>
          ) : rankSave.state === "error" ? (
            <p data-testid="escape-rank-error" className="mt-2 rounded-lg border border-rose-400/30 bg-rose-400/10 px-2.5 py-1.5 text-[11px] text-rose-200">
              방탈랭킹 저장에 실패했어요.
            </p>
          ) : null}
        </section>
      ) : null}

      {/* 순위표 */}
      <section className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-cyan-300" />
            <h3 className="text-sm font-semibold text-white">예선 순위표</h3>
            <span className="text-[11px] text-slate-500">
              {ranked.length}명 기록 · {ranked.filter((row) => row.escaped).length}명 완주
            </span>
          </div>
          <button
            type="button"
            onClick={loadResults}
            className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-white"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingResults ? "animate-spin" : ""}`} /> 새로고침
          </button>
        </div>
        <EscapeLeaderboard
          players={results}
          language={event.language}
          meUid={player.uid}
          limit={200}
          emptyText="아직 제출된 기록이 없습니다. 첫 도전자가 되어 보세요."
        />
        {ranked.length > 200 ? (
          <p className="text-[11px] text-slate-500">전체 {ranked.length}명 중 상위 200명을 표시합니다.</p>
        ) : null}
      </section>

      {/* 주최자: 상위 N명 선발 */}
      {isHost ? (
        <section className="panel border-amber-400/25 bg-amber-400/[0.04] p-4 sm:p-5">
          <div className="flex items-center gap-2">
            <Crown className="h-4 w-4 text-amber-300" />
            <h3 className="text-sm font-semibold text-white">주최자 · 상위 N명 선발</h3>
          </div>
          <p className="mt-1 text-[11px] text-slate-400">
            순위표 상위 N명을 본선 진출자로 확정합니다. 8·16·32명은 곧바로 본선 5게임 릴레이 토너먼트(1:1)를 만들 수 있습니다.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            {TOP_N_OPTIONS.map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setTopN(value)}
                className={`rounded-lg border px-2.5 py-1.5 text-[11px] transition ${
                  topN === value ? "border-amber-400/60 bg-amber-400/15 text-amber-100" : "border-white/10 text-slate-400 hover:border-white/25"
                }`}
              >
                TOP {value}
              </button>
            ))}
            <button
              type="button"
              onClick={confirmQualify}
              disabled={qualifyBusy || ranked.length === 0}
              className="ml-auto inline-flex items-center gap-1.5 rounded-lg bg-amber-400 px-3 py-1.5 font-display text-[11px] font-semibold text-[#1a1204] transition hover:bg-amber-300 disabled:opacity-50"
            >
              {qualifyBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trophy className="h-3.5 w-3.5" />} 상위 {Math.min(topN, ranked.length)}명 선발 확정
            </button>
          </div>

          {qualified.length ? (
            <div className="mt-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-display text-[11px] uppercase tracking-[0.16em] text-amber-200">선발 명단 {qualified.length}명</p>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={copyRoster}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2 py-1 text-[10px] text-slate-300 hover:border-white/35"
                  >
                    <Copy className="h-3 w-3" /> {copied ? "복사됨" : "복사"}
                  </button>
                  <button
                    type="button"
                    onClick={downloadRoster}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2 py-1 text-[10px] text-slate-300 hover:border-white/35"
                  >
                    <Download className="h-3 w-3" /> CSV
                  </button>
                  <button
                    type="button"
                    onClick={makeMainTournament}
                    disabled={qualifyBusy || ![8, 16, 32].includes(qualified.length)}
                    className="inline-flex items-center gap-1 rounded-lg bg-cyan-400 px-2 py-1 font-display text-[10px] font-semibold text-[#04101a] disabled:opacity-50"
                  >
                    <ArrowRight className="h-3 w-3" /> 본선 토너먼트 만들기
                  </button>
                </div>
              </div>
              <div className="max-h-56 overflow-y-auto rounded-xl border border-white/10">
                <table className="w-full text-[11px]">
                  <thead className="bg-white/[0.04] text-slate-400">
                    <tr>
                      <th className="px-2 py-1.5 text-left">순위</th>
                      <th className="px-2 py-1.5 text-left">이름</th>
                      <th className="px-2 py-1.5 text-right">문</th>
                      <th className="px-2 py-1.5 text-right">기록</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {qualified.map((row) => (
                      <tr key={`${row.rank}-${row.name}`}>
                        <td className="px-2 py-1.5 text-slate-400">{row.rank}</td>
                        <td data-no-i18n className="px-2 py-1.5 text-white">
                          {row.name}
                        </td>
                        <td className="px-2 py-1.5 text-right text-slate-400">
                          {row.doors}/{ESCAPE_DOORS}
                        </td>
                        <td className="px-2 py-1.5 text-right font-display tabular-nums text-emerald-200">
                          {row.escaped_ms == null ? "-" : formatEscapeTime(row.escaped_ms)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {qualified.length > 32 ? (
                <p className="text-[10px] text-slate-500">
                  TOP {qualified.length}은 명단·CSV로 확정됩니다. 본선 토너먼트는 8·16·32명 선발에서 만들 수 있습니다.
                </p>
              ) : null}
              {event.main_tournament_id ? (
                <Link
                  to="/tournaments/$tournamentId"
                  params={{ tournamentId: event.main_tournament_id }}
                  className="inline-flex items-center gap-1 text-[11px] text-cyan-300 hover:underline"
                >
                  연결된 본선 대회 열기 <ArrowRight className="h-3 w-3" />
                </Link>
              ) : null}
            </div>
          ) : (
            <p className="mt-3 flex items-center gap-1.5 text-[11px] text-slate-500">
              <Clock className="h-3.5 w-3.5" /> 아직 선발을 확정하지 않았습니다.
            </p>
          )}
        </section>
      ) : null}
    </div>
  );
}
