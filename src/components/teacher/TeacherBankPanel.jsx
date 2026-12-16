import { useMemo, useRef, useState } from "react";
import { Check, ClipboardPaste, Copy, Download, FileSpreadsheet, Link2, Loader2, Plus, Trash2, Upload } from "lucide-react";
import {
  TEACHER_SAMPLE_CSV,
  TEACHER_SAMPLE_WORDS,
  TEACHER_SUBJECTS,
  dedupeTeacherQuestions,
  parseTeacherText,
  teacherSetStats,
  teacherEscapeSummary,
  teacherGameReady,
  validateTeacherQuestion,
} from "@/lib/teacherBankCore";
import { createTeacherSet } from "@/lib/teacherSetData";
import { fileToText } from "@/lib/spreadsheet";
import { appUrl } from "@/lib/basePath";
import { useLang } from "@/lib/utils";

/**
 * 👩‍🏫 교사 문제 올리기 — 파일(CSV·엑셀)·붙여넣기·한 문항씩, 세 가지 방법을 한 화면에 둔다.
 * 올린 문항은 세트 코드로 저장되어 학습게임과 방탈출에서 바로 출제된다.
 */
export default function TeacherBankPanel({ user = null, onSaved = null, defaultSubject = "ko" }) {
  const [uiLang] = useLang();
  const ko = uiLang !== "en";

  const [tab, setTab] = useState("paste");
  const [paste, setPaste] = useState("");
  const [title, setTitle] = useState("");
  const [subject, setSubject] = useState(defaultSubject);
  const [questions, setQuestions] = useState([]);
  const [errors, setErrors] = useState([]);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [fileName, setFileName] = useState("");
  const [created, setCreated] = useState(null);
  const [copied, setCopied] = useState("");
  const [one, setOne] = useState({ prompt: "", answer: "", d1: "", d2: "", d3: "" });
  const fileRef = useRef(null);

  const stats = useMemo(() => teacherSetStats(questions), [questions]);
  const escapeSummary = useMemo(() => teacherEscapeSummary(questions), [questions]);
  const fillBlank = useMemo(() => teacherGameReady(questions, "fill-blank"), [questions]);
  const typing = useMemo(() => teacherGameReady(questions, "typing"), [questions]);

  const mergeQuestions = (incoming) => {
    setQuestions((current) => dedupeTeacherQuestions([...current, ...incoming]));
  };

  const readText = (text, label) => {
    const parsed = parseTeacherText(text);
    if (/^\s*(문제|질문|단어|word|question)/i.test(text) || parsed.questions.length) {
      /* 아래에서 결과를 알린다 */
    }
    if (!parsed.questions.length) {
      setErrors(parsed.errors.length ? parsed.errors.slice(0, 6) : [{ row: 0, message: ko ? "읽을 수 있는 문항이 없습니다." : "No questions found." }]);
      setNotice("");
      return;
    }
    mergeQuestions(parsed.questions);
    setErrors(parsed.errors.slice(0, 6));
    setNotice(
      ko
        ? `${label}에서 ${parsed.questions.length}문항을 읽었습니다.${parsed.skipped ? ` (건너뜀 ${parsed.skipped}줄)` : ""}`
        : `Read ${parsed.questions.length} questions from ${label}.`,
    );
    setCreated(null);
  };

  const onFile = async (file) => {
    if (!file) return;
    setBusy(true);
    setErrors([]);
    setNotice("");
    setFileName(file.name);
    try {
      const text = await fileToText(file);
      readText(text, file.name);
    } catch (error) {
      setErrors([{ row: 0, message: String(error?.message || error) }]);
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const addOne = () => {
    const prompt = one.prompt.trim();
    const answer = one.answer.trim();
    if (!prompt || !answer) {
      setNotice(ko ? "문제와 정답을 먼저 적어 주세요." : "Write the question and answer first.");
      return;
    }
    const distractors = [one.d1, one.d2, one.d3].map((value) => value.trim()).filter(Boolean);
    const question = {
      prompt,
      answer,
      kind: distractors.length ? "choice" : "typing",
      choices: distractors.length ? [answer, ...distractors] : [],
    };
    mergeQuestions([question]);
    setOne({ prompt: "", answer: "", d1: "", d2: "", d3: "" });
    setNotice(ko ? "1문항을 추가했습니다." : "One question added.");
    setCreated(null);
  };

  const downloadSample = () => {
    const csv = `\uFEFF${TEACHER_SAMPLE_CSV}`;
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "배틀링고_문제_샘플.csv";
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  const save = async () => {
    const valid = questions.filter((question) => validateTeacherQuestion(question).length === 0);
    if (!valid.length) {
      setNotice(ko ? "저장할 문항이 없습니다. 먼저 문항을 읽어 주세요." : "Nothing to save yet.");
      return;
    }
    setBusy(true);
    setNotice("");
    try {
      const record = await createTeacherSet({ title, subject, questions: valid, author: user });
      setCreated(record);
      setQuestions([]);
      onSaved?.(record);
    } catch (error) {
      setNotice(String(error?.message || error));
    } finally {
      setBusy(false);
    }
  };

  const copy = async (text, key) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      setTimeout(() => setCopied(""), 1600);
    } catch {
      setCopied("");
    }
  };

  const removeAt = (index) => {
    setQuestions((current) => current.filter((_, at) => at !== index).map((question, at) => ({ ...question, id: `q${at + 1}`, index: at })));
    setCreated(null);
  };

  const TABS = [
    { id: "paste", icon: ClipboardPaste, ko: "복사 붙여넣기", en: "Paste" },
    { id: "file", icon: FileSpreadsheet, ko: "엑셀 · CSV", en: "Excel · CSV" },
    { id: "one", icon: Plus, ko: "한 문항씩", en: "One by one" },
  ];

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-cyan-400/20 bg-cyan-400/[0.05] p-3 text-[11px] leading-relaxed text-slate-300">
        <p className="font-semibold text-cyan-100">
          {ko ? "문제를 올리면 바로 게임·방탈출 문제가 됩니다" : "Your questions become game and escape questions"}
        </p>
        <p className="mt-1">
          {ko ? (
            <>
              한 줄에 <b className="text-white">문제 | 정답 | 오답1 | 오답2 | 오답3</b> 순서로 적으면 4지선다,{" "}
              <b className="text-white">단어 | 뜻</b> 두 칸이면 타이핑 문제가 됩니다. 엑셀·CSV 파일을 그대로 올려도 됩니다.
            </>
          ) : (
            <>One row of question | answer | wrong1 | wrong2 | wrong3 becomes multiple choice; two columns become typing.</>
          )}
        </p>
      </div>

      <div className="flex flex-wrap gap-1 rounded-xl border border-white/10 bg-black/25 p-1">
        {TABS.map((entry) => {
          const Icon = entry.icon;
          const active = tab === entry.id;
          return (
            <button
              key={entry.id}
              type="button"
              data-testid={`teacher-tab-${entry.id}`}
              onClick={() => setTab(entry.id)}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2 text-[11px] font-medium transition ${
                active ? "bg-cyan-400 text-[#04101a]" : "text-slate-400 hover:bg-white/5"
              }`}
            >
              <Icon className="h-3.5 w-3.5" /> {ko ? entry.ko : entry.en}
            </button>
          );
        })}
      </div>

      {tab === "paste" ? (
        <div className="space-y-2">
          <textarea
            data-testid="teacher-paste"
            value={paste}
            onChange={(event) => setPaste(event.target.value)}
            rows={7}
            spellCheck={false}
            placeholder={
              ko
                ? "문제,정답,오답1,오답2,오답3\n물을 마셔요,물,불,말,봄\n학교에 가요,학교,학원,회사,병원"
                : "question,answer,wrong1,wrong2,wrong3"
            }
            className="w-full rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2.5 font-mono text-[12px] leading-6 text-white outline-none placeholder:text-slate-600 focus:border-cyan-400/50"
          />
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              data-testid="teacher-parse"
              onClick={() => readText(paste, ko ? "붙여넣은 글" : "pasted text")}
              className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-400 px-3 py-2 font-display text-[11px] font-semibold text-[#04101a] hover:bg-cyan-300"
            >
              <Check className="h-3.5 w-3.5" /> {ko ? "문항으로 읽기" : "Read questions"}
            </button>
            <button
              type="button"
              data-testid="teacher-sample-fill"
              onClick={() => setPaste(TEACHER_SAMPLE_CSV.trim())}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 px-3 py-2 text-[11px] text-slate-300 hover:border-white/35 hover:text-white"
            >
              {ko ? "예시 채우기" : "Fill example"}
            </button>
            <button
              type="button"
              onClick={() => setPaste(TEACHER_SAMPLE_WORDS.map((row) => row.join(",")).join("\n"))}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 px-3 py-2 text-[11px] text-slate-300 hover:border-white/35 hover:text-white"
            >
              {ko ? "단어 | 뜻 예시" : "Word | meaning"}
            </button>
          </div>
        </div>
      ) : null}

      {tab === "file" ? (
        <div className="space-y-2">
          <label className="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-white/20 bg-white/[0.02] px-4 py-7 text-center transition hover:border-cyan-400/50">
            <Upload className="h-5 w-5 text-cyan-300" />
            <span className="text-[12px] font-medium text-white">{ko ? "엑셀(.xlsx) 또는 CSV 파일 올리기" : "Upload Excel (.xlsx) or CSV"}</span>
            <span className="text-[10px] text-slate-500">{ko ? "첫 줄에 [문제, 정답, 오답1, 오답2, 오답3] 머리글이 있으면 자동으로 알아봅니다." : "A header row is detected automatically."}</span>
            <input
              ref={fileRef}
              type="file"
              data-testid="teacher-file"
              accept=".csv,.tsv,.txt,.xlsx,.xlsm"
              className="hidden"
              onChange={(event) => onFile(event.target.files?.[0])}
            />
            {fileName ? <span className="text-[10px] text-cyan-200">{fileName}</span> : null}
          </label>
          <button
            type="button"
            data-testid="teacher-sample-download"
            onClick={downloadSample}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 px-3 py-2 text-[11px] text-slate-300 hover:border-white/35 hover:text-white"
          >
            <Download className="h-3.5 w-3.5" /> {ko ? "샘플 CSV 다운로드" : "Download sample CSV"}
          </button>
        </div>
      ) : null}

      {tab === "one" ? (
        <div className="space-y-2">
          <input
            data-testid="teacher-one-prompt"
            value={one.prompt}
            onChange={(event) => setOne({ ...one, prompt: event.target.value })}
            placeholder={ko ? "문제 (예: 물을 마셔요)" : "Question"}
            className="w-full rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-[12px] text-white outline-none placeholder:text-slate-600 focus:border-cyan-400/50"
          />
          <input
            data-testid="teacher-one-answer"
            value={one.answer}
            onChange={(event) => setOne({ ...one, answer: event.target.value })}
            placeholder={ko ? "정답 (예: 물)" : "Answer"}
            className="w-full rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-[12px] text-white outline-none placeholder:text-slate-600 focus:border-cyan-400/50"
          />
          <div className="grid gap-2 sm:grid-cols-3">
            {[
              { key: "d1", label: ko ? "오답 1" : "Wrong 1" },
              { key: "d2", label: ko ? "오답 2" : "Wrong 2" },
              { key: "d3", label: ko ? "오답 3 (선택)" : "Wrong 3 (optional)" },
            ].map((field) => (
              <input
                key={field.key}
                value={one[field.key]}
                onChange={(event) => setOne({ ...one, [field.key]: event.target.value })}
                placeholder={field.label}
                className="w-full rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-[12px] text-white outline-none placeholder:text-slate-600 focus:border-cyan-400/50"
              />
            ))}
          </div>
          <button
            type="button"
            data-testid="teacher-one-add"
            onClick={addOne}
            className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/40 bg-cyan-400/10 px-3 py-2 text-[11px] font-medium text-cyan-100 hover:bg-cyan-400/20"
          >
            <Plus className="h-3.5 w-3.5" /> {ko ? "이 문항 추가" : "Add question"}
          </button>
        </div>
      ) : null}

      {notice ? <p className="text-[11px] text-emerald-300">{notice}</p> : null}
      {errors.length ? (
        <ul className="space-y-0.5 rounded-xl border border-amber-400/25 bg-amber-400/[0.06] px-3 py-2 text-[11px] text-amber-200">
          {errors.map((error, index) => (
            <li key={`${error.row}-${index}`}>{error.row ? `${error.row}행: ` : ""}{error.message}</li>
          ))}
        </ul>
      ) : null}

      <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[12px] font-semibold text-white">
            {ko ? "올린 문항" : "Questions"}{" "}
            <span data-testid="teacher-count" className="font-display text-cyan-300">
              {stats.total}
            </span>
            <span className="ml-1 text-[10px] font-normal text-slate-500">
              {ko ? `객관식 ${stats.choice} · 타이핑 ${stats.typing}` : `choice ${stats.choice} · typing ${stats.typing}`}
            </span>
          </p>
          {questions.length ? (
            <button type="button" onClick={() => { setQuestions([]); setCreated(null); }} className="text-[10px] text-slate-400 hover:text-rose-300">
              {ko ? "전체 지우기" : "Clear"}
            </button>
          ) : null}
        </div>
        {questions.length ? (
          <ul className="mt-2 max-h-64 space-y-1 overflow-auto pr-1">
            {questions.map((question, index) => {
              const problems = validateTeacherQuestion(question);
              return (
                <li key={`${question.id}-${index}`} className="flex items-start gap-2 rounded-lg border border-white/8 bg-black/20 px-2 py-1.5">
                  <span className="mt-0.5 font-display text-[9px] text-slate-500">{index + 1}</span>
                  <span className="min-w-0 flex-1">
                    <span data-no-i18n className="block truncate text-[11px] text-white">{question.prompt}</span>
                    <span data-no-i18n className="block truncate text-[10px] text-emerald-300/90">
                      {question.answer}
                      {question.kind === "choice" ? ` · ${ko ? "보기" : "choices"} ${question.choices.length}` : ` · ${ko ? "타이핑" : "typing"}`}
                      {problems.length ? ` · ⚠️ ${problems[0]}` : ""}
                    </span>
                  </span>
                  <button type="button" onClick={() => removeAt(index)} aria-label={ko ? "문항 삭제" : "Remove"} className="shrink-0 text-slate-500 hover:text-rose-300">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="mt-2 rounded-lg border border-dashed border-white/10 px-3 py-4 text-center text-[11px] text-slate-500">
            {ko ? "\"...\" 위 방법으로 문제를 올리면 여기에 쌓입니다." : "Add questions above."}
          </p>
        )}

        {questions.length ? (
          <p className="mt-2 rounded-lg border border-cyan-400/20 bg-cyan-400/[0.06] px-2.5 py-2 text-[10.5px] leading-relaxed text-cyan-100">
            {ko
              ? `방탈출: 이 ${escapeSummary.pool}문항을 문 25개에 순환 출제합니다${escapeSummary.cyclic ? " (문항이 25보다 적어 반복됩니다)" : ""}. 학습게임: 객관식 ${fillBlank.count}문항 · 타이핑 ${typing.count}문항으로 출제할 수 있습니다.`
              : `Escape: ${escapeSummary.pool} questions fill 25 doors. Game: ${fillBlank.count} multiple-choice · ${typing.count} typing.`}
          </p>
        ) : null}
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <div>
          <p className="mb-1 text-[10px] uppercase tracking-[0.18em] text-slate-500">{ko ? "세트 이름" : "Set name"}</p>
          <input
            data-testid="teacher-title"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            maxLength={60}
            placeholder={ko ? "예: 3학년 2반 받아쓰기" : "e.g. Grade 3 dictation"}
            className="w-full rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-[12px] text-white outline-none placeholder:text-slate-600 focus:border-cyan-400/50"
          />
        </div>
        <div>
          <p className="mb-1 text-[10px] uppercase tracking-[0.18em] text-slate-500">{ko ? "과목" : "Subject"}</p>
          <div className="flex gap-1 rounded-xl border border-white/10 bg-black/25 p-1">
            {TEACHER_SUBJECTS.map((entry) => (
              <button
                key={entry.id}
                type="button"
                data-testid={`teacher-subject-${entry.id}`}
                onClick={() => setSubject(entry.id)}
                className={`flex-1 rounded-lg py-1.5 text-[11px] transition ${
                  subject === entry.id ? "bg-white/15 text-white" : "text-slate-400 hover:bg-white/5"
                }`}
              >
                {ko ? entry.ko : entry.en}
              </button>
            ))}
          </div>
        </div>
      </div>

      <button
        type="button"
        data-testid="teacher-save"
        onClick={save}
        disabled={busy || !questions.length}
        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-cyan-400 py-3 font-display text-sm font-semibold text-[#04101a] transition hover:bg-cyan-300 disabled:opacity-50"
      >
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
        {ko ? "문제 세트 만들기 (코드 발급)" : "Create question set (get code)"}
      </button>

      {created ? (
        <div data-testid="teacher-created" className="space-y-2 rounded-2xl border border-emerald-400/40 bg-emerald-400/[0.08] p-3">
          <p className="text-[12px] font-semibold text-emerald-100">
            {ko ? "세트가 만들어졌습니다" : "Set created"} · {created.title} · {created.count}
            {ko ? "문항" : ""}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-lg bg-black/40 px-3 py-1.5 font-display text-lg font-bold tracking-[0.22em] text-white" data-testid="teacher-created-code">
              {created.code}
            </span>
            <button
              type="button"
              onClick={() => copy(created.code, "code")}
              className="inline-flex items-center gap-1 rounded-lg border border-white/20 px-2 py-1.5 text-[10px] text-slate-200 hover:border-white/40"
            >
              <Copy className="h-3 w-3" /> {copied === "code" ? (ko ? "복사됨" : "Copied") : ko ? "코드 복사" : "Copy code"}
            </button>
            <button
              type="button"
              onClick={() => copy(appUrl(`/teacher-bank?set=${created.code}`), "link")}
              className="inline-flex items-center gap-1 rounded-lg border border-white/20 px-2 py-1.5 text-[10px] text-slate-200 hover:border-white/40"
            >
              <Link2 className="h-3 w-3" /> {copied === "link" ? (ko ? "복사됨" : "Copied") : ko ? "세트 링크 복사" : "Copy link"}
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <a
              data-testid="teacher-play-choice"
              href={appUrl(`/korean-battle/fill-blank?set=${created.code}`)}
              className="rounded-lg bg-cyan-400/15 px-2.5 py-1.5 text-[11px] font-medium text-cyan-100 hover:bg-cyan-400/25"
            >
              {ko ? "🔒 객관식으로 풀기" : "🔒 Play as quiz"}
            </a>
            <a
              data-testid="teacher-play-typing"
              href={appUrl(`/korean-battle/typing?set=${created.code}`)}
              className="rounded-lg bg-cyan-400/15 px-2.5 py-1.5 text-[11px] font-medium text-cyan-100 hover:bg-cyan-400/25"
            >
              {ko ? "⌨️ 타이핑으로 풀기" : "⌨️ Play as typing"}
            </a>
            <a
              data-testid="teacher-play-escape"
              href={appUrl(`/escape?set=${created.code}`)}
              className="rounded-lg bg-violet-400/15 px-2.5 py-1.5 text-[11px] font-medium text-violet-100 hover:bg-violet-400/25"
            >
              {ko ? "🚪 방탈출 방으로 풀기" : "🚪 Play as escape"}
            </a>
          </div>
          {created.cloud === false ? (
            <p className="text-[10px] text-amber-200">
              {ko
                ? "지금은 이 브라우저에만 저장됐습니다(인터넷 저장소 연결 실패). 코드로 다른 기기에서 열려면 네트워크 상태를 확인해 다시 저장해 주세요."
                : "Saved in this browser only (cloud save failed)."}
            </p>
          ) : (
            <p className="text-[10px] text-slate-400">
              {ko ? "이 코드를 학생에게 주면 같은 문제로 게임·방탈출을 풀 수 있습니다." : "Share this code with students."}
            </p>
          )}
        </div>
      ) : null}
    </div>
  );
}
