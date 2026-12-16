import { useEffect, useMemo, useState } from "react";
import { GraduationCap, Loader2, RefreshCw } from "lucide-react";
import { findTeacherSetByCode, listTeacherSets } from "@/lib/teacherSetData";
import { normalizeTeacherCode, teacherEscapeSummary } from "@/lib/teacherBankCore";

/**
 * 방탈출 만들기에서 '내 교사 문제 세트'를 고르는 칸.
 * 목록에서 고르거나, 다른 선생님이 준 6자리 코드를 넣어 불러온다.
 */
export default function TeacherSetPicker({ ko = true, value = null, onChange, presetCode = "" }) {
  const [sets, setSets] = useState([]);
  const [code, setCode] = useState(String(presetCode || "").toUpperCase());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [listLoading, setListLoading] = useState(true);

  const loadList = async () => {
    setListLoading(true);
    try {
      setSets(await listTeacherSets(30));
    } catch {
      setSets([]);
    } finally {
      setListLoading(false);
    }
  };

  useEffect(() => {
    loadList();
  }, []);

  const loadCode = async (raw) => {
    const normalized = normalizeTeacherCode(raw);
    if (!normalized) return;
    setLoading(true);
    setError("");
    try {
      const record = await findTeacherSetByCode(normalized);
      if (!record) {
        setError(ko ? "그 코드의 문제 세트를 찾지 못했습니다." : "No set with that code.");
        onChange?.(null);
        return;
      }
      setCode(normalized);
      onChange?.(record);
    } catch (err) {
      setError(String(err?.message || err));
    } finally {
      setLoading(false);
    }
  };

  // 주소로 코드를 받고 들어온 경우(?set=CODE) 한 번 자동으로 불러온다.
  useEffect(() => {
    if (!presetCode) return;
    if (value?.code === normalizeTeacherCode(presetCode)) return;
    loadCode(presetCode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [presetCode]);

  const summary = useMemo(() => (value?.questions?.length ? teacherEscapeSummary(value.questions) : null), [value]);

  return (
    <div className="space-y-2 rounded-2xl border border-violet-400/25 bg-violet-400/[0.05] p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-[11px] font-semibold text-violet-100">
          <GraduationCap className="h-3.5 w-3.5" /> {ko ? "내 교사 문제 세트" : "My teacher question set"}
        </p>
        <button type="button" onClick={loadList} className="inline-flex items-center gap-1 text-[10px] text-slate-400 hover:text-white">
          <RefreshCw className={`h-3 w-3 ${listLoading ? "animate-spin" : ""}`} /> {ko ? "목록 새로고침" : "Refresh"}
        </button>
      </div>

      {sets.length ? (
        <select
          data-testid="escape-teacher-select"
          value={value?.code || ""}
          onChange={(event) => {
            const picked = sets.find((entry) => entry.code === event.target.value);
            if (!picked) {
              onChange?.(null);
              return;
            }
            setCode(picked.code);
            loadCode(picked.code);
          }}
          className="w-full rounded-xl border border-white/15 bg-[#0b1220] px-3 py-2 text-[12px] text-white outline-none focus:border-violet-400/50"
        >
          <option value="">{ko ? "— 세트를 고르세요 —" : "— choose a set —"}</option>
          {sets.map((entry) => (
            <option key={entry.code} value={entry.code}>
              {entry.title} · {entry.count}
              {ko ? "문항" : "q"} · {entry.code}
            </option>
          ))}
        </select>
      ) : (
        <p className="text-[10.5px] text-slate-500">
          {listLoading ? (ko ? "세트 목록을 불러오는 중..." : "Loading…") : ko ? "아직 만든 세트가 없습니다. 아래에 코드를 넣거나 교사 문제 올리기에서 먼저 만들어 주세요." : "No sets yet."}
        </p>
      )}

      <div className="flex gap-1.5">
        <input
          data-testid="escape-teacher-code"
          value={code}
          onChange={(event) => setCode(event.target.value.toUpperCase())}
          maxLength={8}
          placeholder={ko ? "세트 코드 6자리 (예: AB12CD)" : "Set code"}
          className="w-full rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 font-display text-[12px] tracking-[0.18em] text-white outline-none placeholder:text-slate-600 focus:border-violet-400/50"
        />
        <button
          type="button"
          data-testid="escape-teacher-load"
          onClick={() => loadCode(code)}
          disabled={loading || !normalizeTeacherCode(code)}
          className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-violet-400/20 px-3 py-2 text-[11px] font-medium text-violet-100 hover:bg-violet-400/30 disabled:opacity-50"
        >
          {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null} {ko ? "불러오기" : "Load"}
        </button>
      </div>

      {error ? <p className="text-[11px] text-rose-300">{error}</p> : null}

      {value?.questions?.length ? (
        <p data-testid="escape-teacher-loaded" className="rounded-lg border border-white/10 bg-black/25 px-2.5 py-2 text-[10.5px] leading-relaxed text-slate-300">
          <span data-no-i18n className="font-semibold text-white">{value.title}</span> · {value.code} · {value.questions.length}
          {ko ? "문항" : " questions"}
          {summary
            ? ko
              ? ` → 문 25개에 순환 출제${summary.cyclic ? ` (${summary.pool}문항을 반복)` : ""}`
              : ` → fills 25 doors`
            : ""}
        </p>
      ) : null}
    </div>
  );
}
