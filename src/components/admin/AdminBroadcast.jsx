import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  ImagePlus,
  Loader2,
  Plus,
  RotateCcw,
  Save,
  Trash2,
} from "lucide-react";
import { GAME_MAP } from "@/lib/games";
import { base44 } from "@/api/base44Client";
import { AD_PLACEMENTS, DEFAULT_SPONSORS, adPlacementsOf } from "@/lib/broadcast";
import {
  adminResetViewerResponses,
  getBroadcastConfig,
  getQuestions,
  saveBroadcastConfig,
} from "@/lib/server-fns";

const EMPTY = {
  sponsor_text: "BATTLE LINGO · KOREAN WORLD CUP",
  quiz_prompt: "",
  quiz_choices: ["", "", "", ""],
  quiz_answer: "",
  quiz_open: true,
  quiz_reveal: false,
};

const BLANK_BANNER = {
  brand: "",
  headline: "",
  subcopy: "",
  accent: "#22d3ee",
  image: "",
  link: "",
  active: true,
  placements: ["broadcast"],
};

function normalizeBanners(config) {
  const list = (config?.sponsors || []).filter(Boolean);
  const source = list.length ? list : DEFAULT_SPONSORS;
  return source.map((item, index) => ({
    brand: item.brand || "",
    headline: item.headline || "",
    subcopy: item.subcopy || "",
    accent: item.accent || "#22d3ee",
    image: item.image || "",
    link: item.link || "",
    active: item.active !== false,
    placements: adPlacementsOf(item),
    translations: item.translations && typeof item.translations === "object" ? item.translations : {},
    order: Number.isFinite(Number(item.order)) ? Number(item.order) : index,
  }));
}

export default function AdminBroadcast() {
  const [loading, setLoading] = useState(true);
  const [questions, setQuestions] = useState([]);
  const [form, setForm] = useState(EMPTY);
  const [banners, setBanners] = useState([]);
  const [responses, setResponses] = useState(0);
  const [streak, setStreak] = useState(0);
  const [picked, setPicked] = useState("");
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(-1);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const fileRefs = useRef([]);

  useEffect(() => {
    let alive = true;
    Promise.all([getBroadcastConfig(), getQuestions()])
      .then(([config, all]) => {
        if (!alive) return;
        setQuestions((Array.isArray(all) ? all : []).filter((question) => (question.choices || []).length > 1));
        if (config) {
          setForm({
            sponsor_text: config.sponsor_text || EMPTY.sponsor_text,
            quiz_prompt: config.quiz_prompt || "",
            quiz_choices: [...(config.quiz_choices || []), "", "", "", ""].slice(0, 4),
            quiz_answer: config.quiz_answer || "",
            quiz_open: config.quiz_open !== false,
            quiz_reveal: Boolean(config.quiz_reveal),
          });
          setBanners(normalizeBanners(config));
          setResponses((config.quiz_responses || []).length);
          setStreak(config.quiz_streak || 0);
        } else {
          setBanners(normalizeBanners(null));
        }
      })
      .catch(() => {})
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, []);

  const save = async () => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await saveBroadcastConfig({
        data: {
          sponsor_text: form.sponsor_text.trim(),
          sponsors: banners
            .map((banner, index) => ({
              brand: (banner.brand || "").trim(),
              headline: (banner.headline || "").trim(),
              subcopy: (banner.subcopy || "").trim(),
              accent: banner.accent || "#22d3ee",
              image: (banner.image || "").trim(),
              link: (banner.link || "").trim(),
              active: banner.active !== false,
              placements: (banner.placements || []).length ? banner.placements : ["broadcast"],
              // 언어별 문구·이미지는 관리자 화면에서 저장해도 지워지지 않게 그대로 넘긴다.
              translations: banner.translations && typeof banner.translations === "object" ? banner.translations : {},
              order: index,
            }))
            .filter((banner) => banner.brand || banner.headline || banner.image),
          quiz_prompt: form.quiz_prompt.trim(),
          quiz_choices: form.quiz_choices.map((choice) => choice.trim()).filter(Boolean),
          quiz_answer: form.quiz_answer.trim(),
          quiz_open: form.quiz_open,
          quiz_reveal: form.quiz_reveal,
        },
      });
      setNotice("방송 설정을 저장했습니다. /broadcast 화면에 바로 반영됩니다.");
    } catch (err) {
      setError(err?.message || "저장하지 못했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const resetStreak = async () => {
    setBusy(true);
    try {
      await saveBroadcastConfig({ data: { quiz_streak: 0 } });
      setStreak(0);
      setNotice("관전자 퀴즈 스트릭을 초기화했습니다.");
    } catch (err) {
      setError(err?.message || "초기화하지 못했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const resetResponses = async () => {
    setBusy(true);
    try {
      const result = await adminResetViewerResponses();
      setResponses(0);
      setNotice(`관중 응답 ${result?.cleared || 0}건을 초기화했습니다.`);
    } catch (err) {
      setError(err?.message || "응답을 초기화하지 못했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const pickQuestion = (value) => {
    setPicked(value);
    const question = questions[Number(value)];
    if (!question) return;
    setForm((current) => ({
      ...current,
      quiz_prompt: question.prompt,
      quiz_choices: [...(question.choices || []), "", "", "", ""].slice(0, 4),
      quiz_answer: question.answer,
      quiz_reveal: false,
    }));
  };

  const patchBanner = (index, key, value) => {
    setBanners((current) => current.map((item, position) => (position === index ? { ...item, [key]: value } : item)));
  };

  const addBanner = () => {
    setBanners((current) => [...current, { ...BLANK_BANNER }]);
    setNotice("");
  };

  const removeBanner = (index) => {
    setBanners((current) => current.filter((_, position) => position !== index));
  };

  const moveBanner = (index, direction) => {
    setBanners((current) => {
      const next = [...current];
      const target = index + direction;
      if (target < 0 || target >= next.length) return current;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  // 노출 위치는 여러 곳을 동시에 고를 수 있다(전체 사이트 공통 포함).
  const togglePlacement = (index, id) => {
    setBanners((current) =>
      current.map((item, position) => {
        if (position !== index) return item;
        const list = Array.isArray(item.placements) ? item.placements : [];
        const next = list.includes(id) ? list.filter((value) => value !== id) : [...list, id];
        return { ...item, placements: next };
      }),
    );
  };

  const uploadImage = async (index, file) => {
    if (!file) return;
    setUploading(index);
    setError("");
    setNotice("");
    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      if (!file_url) throw new Error("업로드 결과 URL이 없습니다.");
      patchBanner(index, "image", file_url);
      setNotice("이미지를 업로드했습니다. 아래 저장 버튼을 누르면 방송에 반영됩니다.");
    } catch (err) {
      setError(
        `이미지 업로드에 실패했습니다. 이미지 URL을 직접 입력해 주세요. (${err?.message || "업로드 오류"})`,
      );
    } finally {
      setUploading(-1);
    }
  };

  if (loading) {
    return <div className="panel px-5 py-12 text-center text-sm text-slate-500">방송 설정을 불러오는 중…</div>;
  }

  const activeCount = banners.filter((banner) => banner.active !== false).length;

  return (
    <div className="space-y-4">
      <div>
        <p className="eyebrow">Broadcast Control</p>
        <h2 className="mt-1.5 text-lg font-semibold text-white">방송 제어</h2>
        <p className="mt-1 text-xs text-slate-500">
          공식 스폰서 배너와 관전자 퀴즈를 관리합니다. 배너마다 노출 위치를 골라 중계·홈·매치룸·랭킹·커뮤니티에 띄울 수 있습니다.
        </p>
      </div>

      {error && <p className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">{error}</p>}
      {notice && <p className="rounded-xl border border-emerald-400/30 bg-emerald-400/10 px-4 py-2.5 text-xs text-emerald-200">{notice}</p>}

      <div className="panel space-y-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="font-display text-[10px] uppercase tracking-[0.2em] text-slate-400">Official Sponsors</p>
            <p className="mt-1 text-[11px] text-slate-500">
              총 {banners.length}개 · 사용 중 {activeCount}개 · 8초마다 자동 전환 · 방송 우측 캐러셀
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <Link
              to="/broadcast"
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-2.5 py-1.5 text-[11px] text-slate-300 transition hover:bg-white/5"
            >
              중계화면에서 보기
            </Link>
            <button
              type="button"
              onClick={addBanner}
              className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/40 bg-cyan-400/10 px-2.5 py-1.5 text-[11px] font-semibold text-cyan-100 transition hover:bg-cyan-400/20"
            >
              <Plus className="h-3.5 w-3.5" /> 배너 추가
            </button>
          </div>
        </div>

        {banners.length === 0 ? (
          <p className="rounded-xl border border-dashed border-white/15 px-4 py-6 text-center text-xs text-slate-500">
            등록된 스폰서 배너가 없습니다. 지금은 방송에 기본 배너 3개가 표시됩니다.
          </p>
        ) : (
          <div className="space-y-2.5">
            {banners.map((banner, index) => (
              <div
                key={index}
                className={`rounded-xl border p-3 ${
                  banner.active === false ? "border-white/5 bg-white/[0.01] opacity-60" : "border-white/10 bg-white/[0.03]"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-display text-[10px] uppercase tracking-[0.16em] text-slate-400">
                    Banner {index + 1}
                    {banner.active === false && <span className="ml-2 text-slate-500">· 사용 안 함</span>}
                  </span>
                  <div className="flex items-center gap-1">
                    <input
                      type="color"
                      value={banner.accent || "#22d3ee"}
                      onChange={(event) => patchBanner(index, "accent", event.target.value)}
                      className="h-6 w-8 cursor-pointer rounded border border-white/15 bg-transparent"
                      aria-label={`배너 ${index + 1} 강조색`}
                    />
                    <button
                      type="button"
                      onClick={() => moveBanner(index, -1)}
                      disabled={index === 0}
                      aria-label="위로 이동"
                      className="grid h-7 w-7 place-items-center rounded border border-white/15 text-slate-300 transition hover:bg-white/5 disabled:opacity-30"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveBanner(index, 1)}
                      disabled={index === banners.length - 1}
                      aria-label="아래로 이동"
                      className="grid h-7 w-7 place-items-center rounded border border-white/15 text-slate-300 transition hover:bg-white/5 disabled:opacity-30"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => patchBanner(index, "active", banner.active === false)}
                      className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] transition ${
                        banner.active === false
                          ? "border-white/15 text-slate-400 hover:bg-white/5"
                          : "border-emerald-400/40 bg-emerald-400/10 text-emerald-200"
                      }`}
                    >
                      {banner.active === false ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                      {banner.active === false ? "숨김" : "사용 중"}
                    </button>
                    <button
                      type="button"
                      onClick={() => removeBanner(index)}
                      aria-label="배너 삭제"
                      className="grid h-7 w-7 place-items-center rounded border border-rose-400/30 text-rose-300 transition hover:bg-rose-500/10"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="mt-2 flex flex-col gap-2 lg:flex-row">
                  <div className="flex w-full shrink-0 gap-2 lg:w-[240px]">
                    <div
                      className="grid h-[74px] w-[130px] shrink-0 place-items-center overflow-hidden rounded-lg border border-white/10"
                      style={{
                        background: `radial-gradient(circle at 30% 20%, ${banner.accent || "#22d3ee"}55, transparent 65%), #0a1230`,
                      }}
                    >
                      {banner.image ? (
                        <img src={banner.image} alt={`배너 ${index + 1} 미리보기`} className="h-full w-full object-cover" />
                      ) : (
                        <span className="font-display text-[18px] font-bold text-white/70">
                          {(banner.brand || "B").slice(0, 1).toUpperCase()}
                        </span>
                      )}
                    </div>
                    <div className="flex min-w-0 flex-1 flex-col gap-1">
                      <input
                        ref={(node) => {
                          fileRefs.current[index] = node;
                        }}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(event) => {
                          const file = event.target.files?.[0];
                          event.target.value = "";
                          uploadImage(index, file);
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => fileRefs.current[index]?.click()}
                        disabled={uploading === index}
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/15 px-2 py-1.5 text-[11px] text-slate-200 transition hover:bg-white/5 disabled:opacity-50"
                      >
                        {uploading === index ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ImagePlus className="h-3.5 w-3.5" />}
                        이미지 업로드
                      </button>
                      <input
                        value={banner.image || ""}
                        onChange={(event) => patchBanner(index, "image", event.target.value)}
                        maxLength={600}
                        placeholder="또는 이미지 URL"
                        className="w-full rounded-lg border border-white/15 bg-white/[0.04] px-2 py-1.5 text-[11px] text-white"
                      />
                    </div>
                  </div>

                  <div className="grid flex-1 gap-1.5 sm:grid-cols-2">
                    <input
                      value={banner.brand || ""}
                      onChange={(event) => patchBanner(index, "brand", event.target.value)}
                      maxLength={60}
                      placeholder="스폰서명 (브랜드)"
                      className="w-full rounded-lg border border-white/15 bg-white/[0.04] px-2.5 py-1.5 text-xs text-white"
                    />
                    <input
                      value={banner.headline || ""}
                      onChange={(event) => patchBanner(index, "headline", event.target.value)}
                      maxLength={160}
                      placeholder="제목 (예: 국내 No.1 한국어 학습 앱)"
                      className="w-full rounded-lg border border-white/15 bg-white/[0.04] px-2.5 py-1.5 text-xs text-white"
                    />
                    <input
                      value={banner.subcopy || ""}
                      onChange={(event) => patchBanner(index, "subcopy", event.target.value)}
                      maxLength={160}
                      placeholder="부제 · 설명"
                      className="w-full rounded-lg border border-white/15 bg-white/[0.04] px-2.5 py-1.5 text-[11px] text-slate-200"
                    />
                    <input
                      value={banner.link || ""}
                      onChange={(event) => patchBanner(index, "link", event.target.value)}
                      maxLength={400}
                      placeholder="클릭 링크 (선택, https://…)"
                      className="w-full rounded-lg border border-white/15 bg-white/[0.04] px-2.5 py-1.5 text-[11px] text-cyan-200"
                    />
                  </div>
                </div>

                <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-white/5 pt-2">
                  <span className="font-display text-[10px] uppercase tracking-[0.16em] text-slate-500">
                    노출 위치
                  </span>
                  {AD_PLACEMENTS.map((placement) => {
                    const on = (banner.placements || []).includes(placement.id);
                    return (
                      <button
                        key={placement.id}
                        type="button"
                        onClick={() => togglePlacement(index, placement.id)}
                        title={placement.label}
                        aria-pressed={on}
                        className={
                          "rounded-full border px-2 py-0.5 text-[10.5px] transition " +
                          (on
                            ? "border-cyan-400/50 bg-cyan-400/15 text-cyan-100"
                            : "border-white/10 bg-white/[0.02] text-slate-400 hover:border-white/25")
                        }
                      >
                        {on ? "✓ " : ""}
                        {placement.label}
                      </button>
                    );
                  })}
                  {(banner.placements || []).length === 0 && (
                    <span className="text-[10px] text-slate-500">위치를 고르지 않으면 중계 오른쪽 스폰서로만 나갑니다.</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        <p className="text-[11px] text-slate-500">
          체크한 순서대로 방송에 노출됩니다. `숨김`으로 두면 저장해도 방송에 나오지 않고, 모든 배너를 숨기면 기본 배너가 표시됩니다.
          아래 노출 위치가 비어 있으면 중계 오른쪽 스폰서로만 나가고, "전체 사이트 공통"을 켜면 홈·매치룸·랭킹·커뮤니티에도 함께 나갑니다.
        </p>
      </div>

      <div className="panel space-y-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-display text-[10px] uppercase tracking-[0.2em] text-slate-400">Viewer Quiz</p>
          <span className="font-display text-[10px] uppercase tracking-[0.16em] text-slate-500">
            응답 {responses}건 · 연속 {streak} · {form.quiz_open ? "응답 열림" : "응답 마감"} ·{" "}
            {form.quiz_reveal ? "정답 공개" : "정답 비공개"}
          </span>
        </div>

        <label className="block text-[11px] text-slate-400">
          문제 은행에서 선택
          <select
            value={picked}
            onChange={(event) => pickQuestion(event.target.value)}
            className="mt-1 w-full rounded-lg border border-white/15 bg-[#0a1130] px-2.5 py-2 text-xs text-white"
          >
            <option value="">직접 입력</option>
            {questions.map((question, index) => (
              <option key={question.id} value={index}>
                [{GAME_MAP[question.game_type]?.short || question.game_type}] {question.prompt}
              </option>
            ))}
          </select>
        </label>

        <label className="block text-[11px] text-slate-400">
          질문
          <textarea
            value={form.quiz_prompt}
            onChange={(event) => setForm({ ...form, quiz_prompt: event.target.value })}
            rows={2}
            className="mt-1 w-full rounded-lg border border-white/15 bg-white/[0.04] px-3 py-2 text-sm text-white"
          />
        </label>

        <div className="grid gap-2 sm:grid-cols-2">
          {form.quiz_choices.map((choice, index) => (
            <label key={index} className="block text-[11px] text-slate-400">
              보기 {index + 1}
              <input
                value={choice}
                onChange={(event) => {
                  const next = [...form.quiz_choices];
                  next[index] = event.target.value;
                  setForm({ ...form, quiz_choices: next });
                }}
                className="mt-1 w-full rounded-lg border border-white/15 bg-white/[0.04] px-2.5 py-2 text-sm text-white"
              />
            </label>
          ))}
        </div>

        <label className="block text-[11px] text-slate-400">
          정답
          <select
            value={form.quiz_answer}
            onChange={(event) => setForm({ ...form, quiz_answer: event.target.value })}
            className="mt-1 w-full rounded-lg border border-white/15 bg-[#0a1130] px-2.5 py-2 text-xs text-white"
          >
            <option value="">선택</option>
            {form.quiz_choices
              .map((choice) => choice.trim())
              .filter(Boolean)
              .map((choice) => (
                <option key={choice} value={choice}>
                  {choice}
                </option>
              ))}
          </select>
        </label>

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setForm({ ...form, quiz_open: !form.quiz_open })}
            className={`rounded-lg border px-3 py-1.5 text-[11px] transition ${
              form.quiz_open
                ? "border-emerald-400/40 bg-emerald-400/10 text-emerald-200"
                : "border-white/15 text-slate-400 hover:bg-white/5"
            }`}
          >
            {form.quiz_open ? "응답 열림" : "응답 마감"}
          </button>
          <button
            type="button"
            onClick={() => setForm({ ...form, quiz_reveal: !form.quiz_reveal })}
            className={`rounded-lg border px-3 py-1.5 text-[11px] transition ${
              form.quiz_reveal
                ? "border-amber-400/40 bg-amber-400/10 text-amber-200"
                : "border-white/15 text-slate-400 hover:bg-white/5"
            }`}
          >
            {form.quiz_reveal ? "정답 공개 중" : "정답 숨김"}
          </button>
          <button
            type="button"
            onClick={resetStreak}
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-[11px] text-slate-300 transition hover:bg-white/5 disabled:opacity-50"
          >
            <RotateCcw className="h-3 w-3" /> 스트릭 초기화
          </button>
          <button
            type="button"
            onClick={resetResponses}
            disabled={busy || responses === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-[11px] text-slate-300 transition hover:bg-white/5 disabled:opacity-50"
          >
            <RotateCcw className="h-3 w-3" /> 관중 응답 초기화
          </button>
        </div>

        <p className="text-[11px] text-slate-500">
          관중은 /quiz 페이지에서 응원 팀을 고르고 답합니다. 응답은 방송 우측의 실시간 관중 정답률에 반영됩니다.
        </p>
      </div>

      <button
        type="button"
        onClick={save}
        disabled={busy || !form.sponsor_text.trim()}
        className="inline-flex items-center gap-2 rounded-xl bg-cyan-400 px-4 py-2.5 font-display text-xs font-semibold text-[#04101a] transition hover:bg-cyan-300 disabled:opacity-60"
      >
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
        방송 설정 저장
      </button>
    </div>
  );
}
