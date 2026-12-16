import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Copy, Loader2, RefreshCw, Trash2, Users } from "lucide-react";
import TeacherBankPanel from "@/components/teacher/TeacherBankPanel";
import UsageGuideButton from "@/components/help/UsageGuide";
import { useAuth } from "@/lib/AuthContext";
import { deleteTeacherSet, findTeacherSetByCode, listTeacherSets } from "@/lib/teacherSetData";
import { teacherSetStats } from "@/lib/teacherBankCore";
import { appUrl } from "@/lib/basePath";
import { useLang } from "@/lib/utils";

export const Route = createFileRoute("/_authed/teacher-bank")({
  validateSearch: (search) => ({ set: typeof search.set === "string" ? search.set : "" }),
  head: () => ({
    meta: [
      { title: "교사 문제 올리기 · BATTLE LINGO" },
      { name: "description", content: "선생님이 만든 문제를 엑셀·CSV·붙여넣기로 올려 게임과 방탈출 문제로 바로 출제하세요." },
    ],
  }),
  component: TeacherBankPage,
});

function TeacherBankPage() {
  const { user } = useAuth();
  const { set: setParam } = Route.useSearch();
  const navigate = useNavigate();
  const [uiLang] = useLang();
  const ko = uiLang !== "en";

  const [sets, setSets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState("");
  const [shared, setShared] = useState(null);
  const [sharedError, setSharedError] = useState("");
  const [listNotice, setListNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setSets(await listTeacherSets(40));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // 다른 선생님이 준 코드로 들어온 경우(?set=CODE) — 그 세트를 보여 주고 바로 풀 수 있게 한다.
  useEffect(() => {
    let alive = true;
    if (!setParam) {
      setShared(null);
      return () => {
        alive = false;
      };
    }
    findTeacherSetByCode(setParam)
      .then((record) => {
        if (!alive) return;
        if (record) setShared(record);
        else setSharedError(ko ? "그 코드의 문제 세트를 찾지 못했습니다." : "No set with that code.");
      })
      .catch(() => alive && setSharedError(ko ? "세트를 불러오지 못했습니다." : "Could not load the set."));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setParam, ko]);

  const copy = async (text, key) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      setTimeout(() => setCopied(""), 1600);
    } catch {
      setCopied("");
    }
  };

  const remove = async (entry) => {
    const ok = window.confirm(ko ? `"${entry.title}" 세트를 지울까요?` : `Delete "${entry.title}"?`);
    if (!ok) return;
    setListNotice("");
    const result = await deleteTeacherSet(entry);
    if (entry.cloud && result.deleted === 0) {
      setListNotice(
        ko
          ? `화면 목록에서는 지웠지만 서버 저장본을 지우지 못했습니다${result.error ? ` (${result.error})` : ""}. 잠시 뒤 새로고침해 확인해 주세요.`
          : "Removed here, but the server copy could not be deleted.",
      );
    }
    await load();
  };

  const sharedStats = useMemo(() => (shared ? teacherSetStats(shared.questions) : null), [shared]);

  return (
    <div className="mx-auto max-w-3xl space-y-5 pb-16">
      <header>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <p className="eyebrow">Teacher · Question Bank</p>
          {/* ❓ 사용법 — 문제 올리기 6단계 + 학생에게 보낼 카톡 문구(세트 코드가 있으면 자동으로 채운다). */}
          <UsageGuideButton guideId="teacher-bank" vars={{ code: sets[0]?.code }} testId="teacher-usage-guide" />
        </div>
        <h1 className="mt-2 text-2xl font-bold text-white sm:text-3xl">👩‍🏫 교사 문제 올리기</h1>
        <p className="mt-2 max-w-2xl text-sm text-slate-400">
          {ko
            ? "선생님이 쓰던 문제(엑셀·CSV·복사 붙여넣기)를 그대로 올리면, 세트 코드 하나로 우리 반 학생들이 그 문제로 학습게임과 방탈출을 풀 수 있습니다."
            : "Upload your own questions (Excel, CSV or paste) and your class can play them as games and an escape room with one code."}
        </p>
      </header>

      {setParam ? (
        <section data-testid="teacher-shared-set" className="panel space-y-2 p-4">
          <p className="font-display text-[10px] uppercase tracking-[0.2em] text-slate-500">
            {ko ? "받은 세트 코드" : "Shared set"} · {setParam.toUpperCase()}
          </p>
          {sharedError ? (
            <p className="text-[12px] text-rose-300">{sharedError}</p>
          ) : !shared ? (
            <p className="flex items-center gap-2 text-[12px] text-slate-500">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> {ko ? "세트를 불러오는 중..." : "Loading…"}
            </p>
          ) : (
            <>
              <p data-no-i18n className="text-sm font-semibold text-white">
                {shared.title} · {sharedStats.total}
                {ko ? "문항" : " questions"}
              </p>
              <div className="flex flex-wrap gap-1.5">
                <Link
                  to="/korean-battle/$gameId"
                  params={{ gameId: "fill-blank" }}
                  search={{ set: shared.code }}
                  className="rounded-lg bg-cyan-400/15 px-2.5 py-1.5 text-[11px] font-medium text-cyan-100 hover:bg-cyan-400/25"
                >
                  {ko ? "🔒 객관식으로 풀기" : "🔒 Play as quiz"}
                </Link>
                <Link
                  to="/korean-battle/$gameId"
                  params={{ gameId: "typing" }}
                  search={{ set: shared.code }}
                  className="rounded-lg bg-cyan-400/15 px-2.5 py-1.5 text-[11px] font-medium text-cyan-100 hover:bg-cyan-400/25"
                >
                  {ko ? "⌨️ 타이핑으로 풀기" : "⌨️ Play as typing"}
                </Link>
                <Link to="/escape" search={{ set: shared.code }} className="rounded-lg bg-violet-400/15 px-2.5 py-1.5 text-[11px] font-medium text-violet-100 hover:bg-violet-400/25">
                  {ko ? "🚪 방탈출 방 만들기" : "🚪 Create escape room"}
                </Link>
              </div>
            </>
          )}
        </section>
      ) : null}

      <section className="panel p-4 sm:p-5">
        <TeacherBankPanel user={user} onSaved={load} />
      </section>

      <section className="panel p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-cyan-300" />
            <h2 className="text-sm font-semibold text-white">{ko ? "내 문제 세트" : "My question sets"}</h2>
          </div>
          <button type="button" onClick={load} className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-white">
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> {ko ? "새로고침" : "Refresh"}
          </button>
        </div>
        {listNotice ? <p className="mt-2 text-[11px] text-amber-300">{listNotice}</p> : null}
        {sets.length === 0 ? (
          <p className="mt-3 rounded-xl border border-dashed border-white/10 px-3 py-6 text-center text-[11px] text-slate-500">
            {loading ? (ko ? "불러오는 중..." : "Loading…") : ko ? "아직 만든 세트가 없습니다. 위에서 문제를 올려 보세요." : "No sets yet."}
          </p>
        ) : (
          <ul className="mt-3 space-y-1.5">
            {sets.map((entry) => (
              <li key={entry.code} data-testid={`teacher-set-${entry.code}`} className="flex flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2">
                <span className="rounded bg-white/5 px-1.5 py-0.5 font-display text-[10px] tracking-[0.16em] text-cyan-200">{entry.code}</span>
                <span data-no-i18n className="min-w-0 flex-1 truncate text-[12px] text-white">
                  {entry.title}
                  <span className="ml-1 text-[10px] text-slate-500">
                    · {entry.count}
                    {ko ? "문항" : "q"} · {entry.subject === "en" ? "English" : "한국어"}
                    {entry.cloud ? "" : ko ? " · 이 브라우저" : " · local"}
                  </span>
                </span>
                <div className="flex gap-1">
                  <Link
                    to="/korean-battle/$gameId"
                    params={{ gameId: "fill-blank" }}
                    search={{ set: entry.code }}
                    className="rounded-lg bg-cyan-400/15 px-2 py-1 text-[10px] font-medium text-cyan-100 hover:bg-cyan-400/25"
                  >
                    {ko ? "객관식" : "Quiz"}
                  </Link>
                  <Link
                    to="/korean-battle/$gameId"
                    params={{ gameId: "typing" }}
                    search={{ set: entry.code }}
                    className="rounded-lg bg-cyan-400/15 px-2 py-1 text-[10px] font-medium text-cyan-100 hover:bg-cyan-400/25"
                  >
                    {ko ? "타이핑" : "Typing"}
                  </Link>
                  <button
                    type="button"
                    onClick={() => navigate({ to: "/escape", search: { set: entry.code } })}
                    className="rounded-lg bg-violet-400/15 px-2 py-1 text-[10px] font-medium text-violet-100 hover:bg-violet-400/25"
                  >
                    {ko ? "방탈출" : "Escape"}
                  </button>
                  <button
                    type="button"
                    onClick={() => copy(appUrl(`/teacher-bank?set=${entry.code}`), entry.code)}
                    className="rounded-lg border border-white/10 px-2 py-1 text-[10px] text-slate-300 hover:border-white/30"
                  >
                    {copied === entry.code ? (ko ? "복사됨" : "Copied") : <Copy className="h-3 w-3" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => remove(entry)}
                    aria-label={ko ? "세트 삭제" : "Delete set"}
                    className="rounded-lg border border-white/10 px-2 py-1 text-[10px] text-slate-500 hover:border-rose-400/40 hover:text-rose-200"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
