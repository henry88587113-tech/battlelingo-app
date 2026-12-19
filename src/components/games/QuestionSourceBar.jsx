import { useEffect, useState } from "react";
import { GraduationCap, Loader2, Shuffle } from "lucide-react";
import { findTeacherSetByCode, listTeacherSets } from "@/lib/teacherSetData";
import { normalizeTeacherCode, teacherGameReady } from "@/lib/teacherBankCore";

/**
 * 학습게임 문제 출제 소스 — 기본 문제은행 / 내 교사 문제 세트(목록 선택 또는 코드 입력).
 * 고르면 주소에 ?set=코드 가 붙고, 이 화면이 그 세트 문항으로 게임을 시작한다.
 */
export default function QuestionSourceBar({ ko = true, gameId, teacherSet = null, loading = false, error = "", onPick, resetKey = 0 }) {
  const [sets, setSets] = useState([]);
  const [code, setCode] = useState(teacherSet?.code || "");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let alive = true;
    listTeacherSets(30)
      .then((rows) => alive && setSets(rows))
      .catch(() => alive && setSets([]));
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (teacherSet?.code) setCode(teacherSet.code);
  }, [teacherSet?.code]);

  // 새 판(다시 하기·난이도 변경) — 세트 코드 입력칸을 주소의 유효한 ?set= 값으로 되돌리고,
  // 주소에 세트 코드가 없으면 비운다. 잘못 입력한 코드가 결과 화면 뒤에 남지 않게 한다(2026-12-19).
  useEffect(() => {
    setCode(teacherSet?.code || "");
    setNotice("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetKey]);

  const loadByCode = async () => {
    const normalized = normalizeTeacherCode(code);
    if (!normalized) return;
    // 이미 이 브라우저에 있는 세트는 바로 넘긴다(불필요한 Firestore 읽기 방지).
    const local = sets.find((entry) => entry.code === normalized);
    if (local) {
      onPick?.(normalized);
      return;
    }
    setBusy(true);
    setNotice("");
    try {
      const record = await findTeacherSetByCode(normalized);
      if (!record) {
        setNotice(ko ? "그 코드의 세트를 찾지 못했습니다." : "No set with that code.");
        return;
      }
      onPick?.(normalized);
    } finally {
      setBusy(false);
    }
  };

  const ready = teacherSet?.questions?.length ? teacherGameReady(teacherSet.questions, gameId) : null;

  return (
    <div data-testid="question-source" className="rounded-2xl border border-white/10 bg-white/[0.02] p-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-display text-[10px] uppercase tracking-[0.18em] text-slate-500">{ko ? "문제 출처" : "Questions"}</span>
        <button
          type="button"
          data-testid="source-bank"
          onClick={() => onPick?.(null)}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] transition ${
            teacherSet ? "border-white/10 text-slate-400 hover:border-white/30 hover:text-white" : "border-cyan-400/50 bg-cyan-400/15 text-cyan-100"
          }`}
        >
          <Shuffle className="h-3 w-3" /> {ko ? "기본 문제은행" : "Default bank"}
        </button>
        <span className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] ${
          teacherSet ? "border-violet-400/50 bg-violet-400/15 text-violet-100" : "border-white/10 text-slate-400"
        }`}>
          <GraduationCap className="h-3 w-3" /> {ko ? "내 교사 문제 세트" : "My teacher set"}
        </span>
        {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin text-violet-300" /> : null}
      </div>

      <div className="mt-2 flex flex-wrap gap-1.5">
        {sets.length ? (
          <select
            data-testid="source-select"
            value={teacherSet?.code || ""}
            onChange={(event) => {
              if (!event.target.value) onPick?.(null);
              else onPick?.(event.target.value);
            }}
            className="min-w-0 flex-1 rounded-xl border border-white/15 bg-[#0b1220] px-3 py-2 text-[11.5px] text-white outline-none focus:border-violet-400/50"
          >
            <option value="">{ko ? "— 내 세트에서 고르기 —" : "— choose my set —"}</option>
            {sets.map((entry) => (
              <option key={entry.code} value={entry.code}>
                {entry.title} · {entry.count}
                {ko ? "문항" : "q"} · {entry.code}
              </option>
            ))}
          </select>
        ) : null}
        <input
          data-testid="source-code"
          value={code}
          onChange={(event) => setCode(event.target.value.toUpperCase())}
          maxLength={8}
          placeholder={ko ? "세트 코드" : "Set code"}
          className="w-32 rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 font-display text-[11.5px] tracking-[0.16em] text-white outline-none placeholder:text-slate-600 focus:border-violet-400/50"
        />
        <button
          type="button"
          data-testid="source-load"
          onClick={loadByCode}
          disabled={busy || !normalizeTeacherCode(code)}
          className="inline-flex items-center gap-1 rounded-xl bg-violet-400/20 px-3 py-2 text-[11px] font-medium text-violet-100 hover:bg-violet-400/30 disabled:opacity-50"
        >
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null} {ko ? "코드로 불러오기" : "Load"}
        </button>
      </div>

      {teacherSet ? (
        <p data-testid="source-loaded" className="mt-2 rounded-lg border border-violet-400/25 bg-violet-400/[0.07] px-2.5 py-2 text-[10.5px] leading-relaxed text-violet-100">
          <span data-no-i18n className="font-semibold text-white">{teacherSet.title}</span> · {teacherSet.code} · {teacherSet.questions?.length || 0}
          {ko ? "문항" : " questions"}
          {ready?.ok ? (ko ? ` → 이 게임에 ${ready.count}문항 출제` : ` → ${ready.count} questions`) : ready?.reason ? ` · ${ready.reason}` : ""}
        </p>
      ) : null}
      {notice || error ? <p className="mt-1 text-[10.5px] text-rose-300">{notice || error}</p> : null}
    </div>
  );
}
