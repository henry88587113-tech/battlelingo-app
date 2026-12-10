import { useEffect, useMemo, useState } from "react";
import { Loader2, Pencil, Plus, Trash2, Upload, X } from "lucide-react";
import { GAMES, GAME_IDS, GAME_MAP } from "@/lib/games";
import {
  adminDeleteQuestion,
  adminImportQuestions,
  adminSaveQuestion,
  getEnglishQuestions,
  getQuestions,
} from "@/lib/server-fns";

const EMPTY = {
  id: "",
  game_type: "typing",
  language: "ko",
  difficulty: "beginner",
  prompt: "",
  prompt_en: "",
  answer: "",
  choices: "",
  tokens: "",
  image: "",
  explanation: "",
};

function splitLine(line) {
  const out = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          cur += '"';
          i += 1;
        } else quoted = false;
      } else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  out.push(cur);
  return out.map((cell) => cell.trim());
}

function parseBulk(text) {
  const raw = (text || "").trim();
  if (!raw) return { rows: [], error: "" };
  if (raw.startsWith("[")) {
    try {
      const data = JSON.parse(raw);
      if (!Array.isArray(data)) return { rows: [], error: "JSON 최상위는 배열이어야 합니다." };
      return {
        rows: data.map((row) => ({
          game_type: row.game_type || row.game || "",
          difficulty: row.difficulty || "beginner",
          prompt: row.prompt || "",
          prompt_en: row.prompt_en || row.hint || "",
          answer: row.answer || "",
          choices: row.choices || row.options || "",
          tokens: row.tokens || "",
          image: row.image || "",
          hint: row.hint || "",
        })),
        error: "",
      };
    } catch (err) {
      return { rows: [], error: `JSON 오류: ${err.message}` };
    }
  }

  const lines = raw.split(/\r?\n/).filter((line) => line.trim());
  if (lines.length < 2) return { rows: [], error: "CSV에는 헤더 줄과 데이터 줄이 필요합니다." };
  const header = splitLine(lines[0]).map((cell) => cell.toLowerCase());
  const at = (name) => header.indexOf(name);
  const gI = at("game");
  const pI = at("prompt");
  const aI = at("answer");
  if (gI < 0 || pI < 0 || aI < 0) return { rows: [], error: "CSV 헤더에 game, prompt, answer 열이 필요합니다." };
  const dI = at("difficulty");
  const oI = at("options");
  const hI = at("hint");

  const rows = lines.slice(1).map((line) => {
    const cells = splitLine(line);
    return {
      game_type: cells[gI] || "",
      difficulty: dI >= 0 ? cells[dI] : "beginner",
      prompt: cells[pI] || "",
      answer: cells[aI] || "",
      choices: oI >= 0 ? cells[oI] : "",
      hint: hI >= 0 ? cells[hI] : "",
    };
  });
  return { rows, error: "" };
}

export default function AdminQuestions() {
  const [language, setLanguage] = useState("ko");
  const [gameType, setGameType] = useState("typing");
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(null);
  const [bulk, setBulk] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = async () => {
    const [korean, english] = await Promise.all([getQuestions(), getEnglishQuestions()]);
    setItems([...(Array.isArray(korean) ? korean : []), ...(Array.isArray(english) ? english : [])]);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const parsed = useMemo(() => parseBulk(bulk), [bulk]);
  const validRows = useMemo(
    () =>
      parsed.rows
        .map((row) => ({
          ...row,
          game_type: String(row.game_type || "").trim(),
          prompt: String(row.prompt || "").trim(),
          answer: String(row.answer || "").trim(),
        }))
        .filter((row) => GAME_IDS.includes(row.game_type) && row.prompt && row.answer),
    [parsed.rows],
  );

  const list = items.filter(
    (item) => item.game_type === gameType && (item.language || "ko") === language,
  );

  const openNew = () => {
    setForm({ ...EMPTY, game_type: gameType, language });
    setError("");
  };

  const openEdit = (question) => {
    setForm({
      id: question.id,
      game_type: question.game_type,
      language: question.language || "ko",
      difficulty: question.difficulty || "beginner",
      prompt: question.prompt || "",
      prompt_en: question.prompt_en || "",
      answer: question.answer || "",
      choices: (question.choices || []).join(" | "),
      tokens: (question.tokens || []).join(" | "),
      image: question.image || "",
      explanation: question.explanation || "",
    });
    setError("");
  };

  const save = async () => {
    setBusy(true);
    setError("");
    try {
      await adminSaveQuestion({
        data: {
          id: form.id || undefined,
          game_type: form.game_type,
          language: form.language,
          difficulty: form.difficulty,
          prompt: form.prompt,
          prompt_en: form.prompt_en,
          answer: form.answer,
          choices: form.choices ? form.choices.split("|").map((s) => s.trim()).filter(Boolean) : [],
          tokens: form.tokens ? form.tokens.split("|").map((s) => s.trim()).filter(Boolean) : [],
          image: form.image,
          explanation: form.explanation,
          points: 100,
        },
      });
      setForm(null);
      setNotice("문제를 저장했습니다.");
      await load();
    } catch (err) {
      setError(err?.message || "문제를 저장하지 못했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (question) => {
    if (!window.confirm("이 문제를 삭제할까요?")) return;
    setBusy(true);
    try {
      await adminDeleteQuestion({ data: { id: question.id } });
      setNotice("문제를 삭제했습니다.");
      await load();
    } catch (err) {
      setError(err?.message || "삭제하지 못했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const importRows = async () => {
    if (!validRows.length) return;
    setBusy(true);
    setError("");
    try {
      const result = await adminImportQuestions({ data: { rows: validRows } });
      setNotice(`${result.created}개 문제를 가져왔습니다.`);
      setBulk("");
      await load();
    } catch (err) {
      setError(err?.message || "가져오지 못했습니다.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Question Bank</p>
          <h2 className="mt-1.5 text-lg font-semibold text-white">문제 은행</h2>
          <p className="mt-1 text-xs text-slate-500">8개 종목의 문제를 직접 추가·수정하고, JSON/CSV로 한 번에 가져옵니다.</p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center gap-2 rounded-xl bg-cyan-400 px-4 py-2.5 font-display text-xs font-semibold tracking-[0.1em] text-[#04101a] transition hover:bg-cyan-300"
        >
          <Plus className="h-4 w-4" /> 문제 추가
        </button>
      </div>

      <div className="flex gap-1.5">
        {[
          { id: "ko", label: "한국어 문항", en: "KO" },
          { id: "en", label: "영어 문항", en: "EN" },
        ].map((option) => (
          <button
            key={option.id}
            type="button"
            onClick={() => setLanguage(option.id)}
            className={`rounded-lg border px-3 py-2 text-[11px] transition ${
              language === option.id
                ? "border-violet-400/50 bg-violet-500/15 text-violet-100"
                : "border-white/10 bg-white/[0.03] text-slate-400 hover:border-white/25"
            }`}
          >
            {option.label}
            <span className="ml-1.5 font-display text-[9px] tracking-[0.14em] opacity-60">{option.en}</span>
          </button>
        ))}
      </div>

      <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1">
        {GAMES.map((game) => {
          const count = items.filter(
            (item) => item.game_type === game.id && (item.language || "ko") === language,
          ).length;
          const active = gameType === game.id;
          return (
            <button
              key={game.id}
              type="button"
              onClick={() => setGameType(game.id)}
              className={`shrink-0 rounded-lg border px-3 py-2 text-[11px] transition ${
                active
                  ? "border-cyan-400/50 bg-cyan-400/10 text-cyan-100"
                  : "border-white/10 bg-white/[0.03] text-slate-400 hover:border-white/25"
              }`}
            >
              {game.ko}
              <span className="ml-1.5 font-display text-[9px] text-slate-500">{count}</span>
            </button>
          );
        })}
      </div>

      {error && <p className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">{error}</p>}
      {notice && <p className="rounded-xl border border-emerald-400/30 bg-emerald-400/10 px-4 py-2.5 text-xs text-emerald-200">{notice}</p>}

      {form && (
        <div className="panel space-y-3 p-4">
          <div className="flex items-center justify-between">
            <p className="font-display text-[10px] uppercase tracking-[0.2em] text-slate-400">
              {form.id ? "문제 수정" : "새 문제"}
            </p>
            <button type="button" onClick={() => setForm(null)} className="text-slate-500 hover:text-white">
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid gap-2 sm:grid-cols-3">
            <label className="text-[11px] text-slate-400">
              언어
              <select
                value={form.language || "ko"}
                onChange={(event) => setForm({ ...form, language: event.target.value })}
                className="mt-1 w-full rounded-lg border border-white/15 bg-[#0a1130] px-2.5 py-2 text-xs text-white"
              >
                <option value="ko">한국어 (KO)</option>
                <option value="en">영어 (EN)</option>
              </select>
            </label>
            <label className="text-[11px] text-slate-400">
              게임
              <select
                value={form.game_type}
                onChange={(event) => setForm({ ...form, game_type: event.target.value })}
                className="mt-1 w-full rounded-lg border border-white/15 bg-[#0a1130] px-2.5 py-2 text-xs text-white"
              >
                {GAMES.map((game) => (
                  <option key={game.id} value={game.id}>
                    {game.ko}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-[11px] text-slate-400">
              난이도
              <select
                value={form.difficulty}
                onChange={(event) => setForm({ ...form, difficulty: event.target.value })}
                className="mt-1 w-full rounded-lg border border-white/15 bg-[#0a1130] px-2.5 py-2 text-xs text-white"
              >
                <option value="beginner">beginner</option>
                <option value="intermediate">intermediate</option>
                <option value="advanced">advanced</option>
              </select>
            </label>
          </div>

          <label className="block text-[11px] text-slate-400">
            문제 (prompt)
            <textarea
              value={form.prompt}
              onChange={(event) => setForm({ ...form, prompt: event.target.value })}
              rows={2}
              className="mt-1 w-full rounded-lg border border-white/15 bg-white/[0.04] px-2.5 py-2 text-sm text-white"
            />
          </label>

          <div className="grid gap-2 sm:grid-cols-2">
            <label className="block text-[11px] text-slate-400">
              정답 (answer)
              <input
                value={form.answer}
                onChange={(event) => setForm({ ...form, answer: event.target.value })}
                className="mt-1 w-full rounded-lg border border-white/15 bg-white/[0.04] px-2.5 py-2 text-sm text-white"
              />
            </label>
            <label className="block text-[11px] text-slate-400">
              영어 힌트 (prompt_en)
              <input
                value={form.prompt_en}
                onChange={(event) => setForm({ ...form, prompt_en: event.target.value })}
                className="mt-1 w-full rounded-lg border border-white/15 bg-white/[0.04] px-2.5 py-2 text-sm text-white"
              />
            </label>
          </div>

          <label className="block text-[11px] text-slate-400">
            보기 ( | 로 구분 · 객관식 게임)
            <input
              value={form.choices}
              onChange={(event) => setForm({ ...form, choices: event.target.value })}
              placeholder="을 | 를 | 이 | 가"
              className="mt-1 w-full rounded-lg border border-white/15 bg-white/[0.04] px-2.5 py-2 text-sm text-white"
            />
          </label>

          <div className="grid gap-2 sm:grid-cols-2">
            <label className="block text-[11px] text-slate-400">
              단어 칩 ( | 로 구분 · 문장 배열)
              <input
                value={form.tokens}
                onChange={(event) => setForm({ ...form, tokens: event.target.value })}
                placeholder="저는 | 매일 | 공부해요"
                className="mt-1 w-full rounded-lg border border-white/15 bg-white/[0.04] px-2.5 py-2 text-sm text-white"
              />
            </label>
            <label className="block text-[11px] text-slate-400">
              이모지 (이미지 클릭)
              <input
                value={form.image}
                onChange={(event) => setForm({ ...form, image: event.target.value })}
                placeholder="🌧️"
                className="mt-1 w-full rounded-lg border border-white/15 bg-white/[0.04] px-2.5 py-2 text-sm text-white"
              />
            </label>
          </div>

          <label className="block text-[11px] text-slate-400">
            해설 (선택)
            <input
              value={form.explanation}
              onChange={(event) => setForm({ ...form, explanation: event.target.value })}
              className="mt-1 w-full rounded-lg border border-white/15 bg-white/[0.04] px-2.5 py-2 text-sm text-white"
            />
          </label>

          <button
            type="button"
            onClick={save}
            disabled={busy || !form.prompt.trim() || !form.answer.trim()}
            className="inline-flex items-center gap-2 rounded-xl bg-cyan-400 px-4 py-2.5 font-display text-xs font-semibold text-[#04101a] transition hover:bg-cyan-300 disabled:opacity-60"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            저장
          </button>
        </div>
      )}

      <div className="panel divide-y divide-white/5">
        {loading ? (
          <p className="px-4 py-10 text-center text-sm text-slate-500">불러오는 중…</p>
        ) : list.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-slate-400">이 종목에는 아직 문제가 없습니다.</p>
        ) : (
          list.map((question) => (
            <div key={question.id} className="flex items-start gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm text-slate-100">{question.prompt}</p>
                <p className="mt-0.5 truncate text-[11px] text-emerald-300/90">정답 · {question.answer}</p>
                <p className="mt-0.5 truncate text-[10px] text-slate-500">
                  {question.difficulty || "beginner"}
                  {question.choices?.length ? ` · 보기: ${question.choices.join(" / ")}` : ""}
                  {question.tokens?.length ? ` · 단어 ${question.tokens.length}개` : ""}
                  {question.image ? ` · ${question.image}` : ""}
                </p>
              </div>
              <div className="flex shrink-0 gap-1">
                <button
                  type="button"
                  onClick={() => openEdit(question)}
                  className="rounded-md border border-white/15 p-1.5 text-slate-300 transition hover:bg-white/5"
                >
                  <Pencil className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => remove(question)}
                  className="rounded-md border border-rose-400/30 p-1.5 text-rose-200 transition hover:bg-rose-500/10"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      <div className="panel space-y-3 p-4">
        <div>
          <p className="font-display text-[10px] uppercase tracking-[0.2em] text-slate-400">Bulk Import</p>
          <p className="mt-1 text-[11px] text-slate-500">
            JSON 배열 또는 CSV를 붙여 넣으세요. CSV 열: game, difficulty, prompt, answer, options, hint
          </p>
        </div>
        <textarea
          value={bulk}
          onChange={(event) => setBulk(event.target.value)}
          rows={5}
          placeholder={'[{"game":"fill-blank","difficulty":"beginner","prompt":"저는 빵___ 먹어요.","answer":"을","choices":["을","를"]}]'}
          className="w-full rounded-lg border border-white/15 bg-black/30 px-3 py-2 font-mono text-[11px] text-slate-200"
        />

        {parsed.error && <p className="text-xs text-rose-300">{parsed.error}</p>}

        {!parsed.error && parsed.rows.length > 0 && (
          <div className="rounded-xl border border-white/10 bg-black/25 p-3 text-[11px]">
            <p className="text-slate-300">
              가져올 문제 <span className="font-display text-cyan-300">{validRows.length}</span>개 / 전체{" "}
              {parsed.rows.length}개
            </p>
            <ul className="mt-1.5 space-y-0.5 text-slate-500">
              {validRows.slice(0, 3).map((row, index) => (
                <li key={index} className="truncate">
                  · [{GAME_MAP[row.game_type]?.ko || row.game_type}] {row.prompt} → {row.answer}
                </li>
              ))}
            </ul>
            {validRows.length < parsed.rows.length && (
              <p className="mt-1.5 text-amber-300">
                {parsed.rows.length - validRows.length}개 행은 게임 종류·prompt·answer가 올바르지 않아 제외됩니다.
              </p>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={importRows}
          disabled={busy || !validRows.length}
          className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-4 py-2.5 font-display text-xs font-semibold text-[#1a1204] transition hover:bg-amber-300 disabled:opacity-50"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
          {validRows.length}개 가져오기
        </button>
      </div>
    </div>
  );
}