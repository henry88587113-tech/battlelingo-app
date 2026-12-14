import { useMemo, useState } from "react";
import { Check, Search, Shuffle, Trash2, Wand2 } from "lucide-react";
import {
  ESCAPE_TIERS,
  ESCAPE_TIER_ORDER,
  normalizeTierCounts,
} from "@/lib/escapeRoom";
import { MISSION_BADGES } from "@/lib/escapeMissions";
import { useLang } from "@/lib/utils";
import {
  autoEscapeSelection,
  escapePoolFor,
  escapePoolStats,
  escapeSelectionStatus,
  fillEscapeSelection,
} from "@/lib/escapePool";

// 대회 주최자가 25문항을 직접 고르거나, 난이도별로 자동 배분하는 화면.
export default function EscapeQuestionPicker({ language = "ko", tierCounts, selection, onChange, disabled = false }) {
  const [uiLang] = useLang();
  const ko = uiLang !== "en";
  const pool = useMemo(() => escapePoolFor(language), [language]);
  const stats = useMemo(() => escapePoolStats(language, tierCounts), [language, tierCounts]);
  const status = useMemo(() => escapeSelectionStatus(pool, selection, tierCounts), [pool, selection, tierCounts]);
  const { counts } = normalizeTierCounts(tierCounts);
  const [tier, setTier] = useState("all");
  const [query, setQuery] = useState("");

  const selectedKeys = useMemo(() => new Set((selection || []).map((item) => item.key)), [selection]);
  const byKey = useMemo(() => new Map(pool.map((item) => [item.key, item])), [pool]);

  const rows = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return pool.filter((item) => {
      if (tier !== "all" && item.tier !== tier) return false;
      if (!needle) return true;
      return `${item.prompt} ${item.answer}`.toLowerCase().includes(needle);
    });
  }, [pool, tier, query]);

  const toggle = (item) => {
    if (disabled) return;
    if (selectedKeys.has(item.key)) {
      onChange((selection || []).filter((entry) => entry.key !== item.key));
      return;
    }
    const picked = status.picked[item.tier] || 0;
    if (picked >= counts[item.tier]) return; // 이 등급은 이미 정원
    onChange([...(selection || []), { key: item.key, tier: item.tier }]);
  };

  const autoFill = () => {
    if (disabled) return;
    onChange(fillEscapeSelection(pool, selection, tierCounts, Date.now() % 100000));
  };

  const allAuto = () => {
    if (disabled) return;
    onChange(autoEscapeSelection(pool, tierCounts, Date.now() % 100000));
  };

  return (
    <div className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.02] p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-display text-[10px] uppercase tracking-[0.2em] text-slate-500">
            {ko ? "25문항 선택" : "25 questions"}
          </p>
          <p className="mt-0.5 text-[12px] text-slate-300">
            <span className={status.complete ? "text-emerald-300" : "text-amber-300"}>{status.total}</span>/25
            {status.complete ? (ko ? " · 준비 완료" : " · ready") : ko ? " · 문항을 채워 주세요" : " · fill the slots"}
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={allAuto}
            disabled={disabled}
            className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/35 bg-cyan-400/10 px-2.5 py-1.5 text-[11px] text-cyan-100 transition hover:bg-cyan-400/20 disabled:opacity-50"
          >
            <Shuffle className="h-3.5 w-3.5" /> {ko ? "자동 배분" : "Auto"}
          </button>
          <button
            type="button"
            onClick={autoFill}
            disabled={disabled}
            className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1.5 text-[11px] text-slate-300 transition hover:border-white/35 disabled:opacity-50"
          >
            <Wand2 className="h-3.5 w-3.5" /> {ko ? "빈칸 채우기" : "Fill gaps"}
          </button>
          <button
            type="button"
            onClick={() => onChange([])}
            disabled={disabled || !selection?.length}
            className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1.5 text-[11px] text-slate-400 transition hover:border-rose-400/40 hover:text-rose-200 disabled:opacity-40"
          >
            <Trash2 className="h-3.5 w-3.5" /> {ko ? "비우기" : "Clear"}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-1.5">
        {ESCAPE_TIER_ORDER.map((key) => {
          const meta = ESCAPE_TIERS[key];
          const picked = status.picked[key] || 0;
          const need = counts[key];
          const enough = stats[key]?.ok;
          return (
            <div
              key={key}
              className="rounded-xl border px-2 py-1.5"
              style={{ borderColor: `${meta.color}55`, background: meta.soft }}
            >
              <p className="font-display text-[9px] uppercase tracking-[0.14em]" style={{ color: meta.color }}>
                {ko ? meta.ko : meta.en}
              </p>
              <p className="font-display text-[13px] font-bold tabular-nums text-white">
                {picked}
                <span className="text-[10px] text-slate-400">/{need}</span>
              </p>
              <p className={`text-[9px] ${enough ? "text-slate-500" : "text-rose-300"}`}>
                {ko ? "은행" : "pool"} {stats[key]?.available ?? 0}
              </p>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {["all", ...ESCAPE_TIER_ORDER].map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => setTier(key)}
            className={`rounded-full border px-2.5 py-1 text-[11px] transition ${
              tier === key
                ? "border-cyan-400/50 bg-cyan-400/15 text-cyan-100"
                : "border-white/10 bg-white/[0.03] text-slate-400 hover:border-white/25"
            }`}
          >
            {key === "all" ? (ko ? "전체" : "All") : ko ? ESCAPE_TIERS[key].ko : ESCAPE_TIERS[key].en}
          </button>
        ))}
        <label className="ml-auto flex items-center gap-1 rounded-lg border border-white/10 bg-black/30 px-2 py-1">
          <Search className="h-3.5 w-3.5 text-slate-500" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={ko ? "문항 검색" : "Search"}
            className="w-24 bg-transparent text-[11px] text-white outline-none placeholder:text-slate-600"
          />
        </label>
      </div>

      <div className="max-h-64 space-y-1 overflow-y-auto pr-1">
        {rows.length === 0 ? (
          <p className="py-6 text-center text-[11px] text-slate-500">{ko ? "조건에 맞는 문항이 없습니다." : "No matching questions."}</p>
        ) : (
          rows.map((item) => {
            const picked = selectedKeys.has(item.key);
            const meta = ESCAPE_TIERS[item.tier];
            const full = !picked && (status.picked[item.tier] || 0) >= counts[item.tier];
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => toggle(item)}
                disabled={disabled || full}
                className={`flex w-full items-start gap-2 rounded-xl border px-2.5 py-2 text-left transition ${
                  picked
                    ? "border-cyan-400/40 bg-cyan-400/10"
                    : full
                      ? "border-white/5 bg-white/[0.01] opacity-40"
                      : "border-white/10 bg-white/[0.02] hover:border-white/25"
                }`}
              >
                <span
                  className="mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded"
                  style={{ background: picked ? meta.color : "rgba(255,255,255,0.08)" }}
                >
                  {picked ? <Check className="h-3 w-3 text-[#04101a]" /> : null}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12px] text-slate-200">{item.prompt}</span>
                  <span className="mt-0.5 block truncate text-[10px] text-slate-500">
                    <span style={{ color: meta.color }}>{ko ? meta.ko : meta.en}</span> ·{" "}
                    {MISSION_BADGES[item.kind]?.icon} {item.kind === "typing" ? (ko ? "타이핑" : "typing") : item.kind === "order" ? (ko ? "문장 나열" : "order") : ko ? "4지선다" : "choice"} ·{" "}
                    {ko ? "정답" : "answer"} {item.answer}
                  </span>
                </span>
              </button>
            );
          })
        )}
      </div>

      {!status.complete && selection?.length ? (
        <p className="text-[11px] text-amber-300/90">
          {ko
            ? `등급별로 쉬움 ${status.picked.easy}/${counts.easy} · 보통 ${status.picked.normal}/${counts.normal} · 보스 ${status.picked.boss}/${counts.boss} 를 정확히 맞춰야 합니다.`
            : `Set exactly easy ${status.picked.easy}/${counts.easy}, normal ${status.picked.normal}/${counts.normal}, boss ${status.picked.boss}/${counts.boss}.`}
        </p>
      ) : null}
      {byKey.size === 0 ? <p className="text-[11px] text-rose-300">{ko ? "문항 풀을 불러오지 못했습니다." : "Question pool unavailable."}</p> : null}
    </div>
  );
}
