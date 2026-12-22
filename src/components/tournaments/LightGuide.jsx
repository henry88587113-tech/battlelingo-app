import { Check, Lock, Sparkles } from "lucide-react";

// ================================================================
// 🔦 불빛 순서 가이드 (초등학생 1학년 · 70살 할아버지도 1초 만에)
//   · 운영자: 큰 번호 스텝 바 ① → ② → ③ → ④
//       끝난 단계 = ✅ 완료(초록)
//       지금 누를 단계 딱 1개 = 노란 빛나는 테두리 + "👉 지금 여기 누르세요!"
//       아직 아닌 단계 = 흐리게 잠금 + "이전 단계 끝나면 불 켜져요"
//   · 참가자: 초간단 3단계 불빛 가이드 (준비 → 기다리기 → 게임 시작)
// ================================================================

const LIGHT_CSS = `
@keyframes bl-light-pulse {
  0%, 100% { box-shadow: 0 0 0 0 rgba(251, 191, 36, 0.55), 0 0 26px 2px rgba(251, 191, 36, 0.35); }
  50% { box-shadow: 0 0 0 8px rgba(251, 191, 36, 0), 0 0 42px 6px rgba(251, 191, 36, 0.75); }
}
@keyframes bl-light-pulse-green {
  0%, 100% { box-shadow: 0 0 0 0 rgba(52, 211, 153, 0.55), 0 0 26px 2px rgba(52, 211, 153, 0.35); }
  50% { box-shadow: 0 0 0 8px rgba(52, 211, 153, 0), 0 0 42px 6px rgba(52, 211, 153, 0.8); }
}
.bl-light-now { animation: bl-light-pulse 1.15s ease-in-out infinite; border-color: rgb(252 211 77) !important; background: linear-gradient(180deg, rgba(251,191,36,0.22), rgba(251,191,36,0.06)) !important; }
.bl-light-go { animation: bl-light-pulse-green 1.15s ease-in-out infinite; border-color: rgb(52 211 153) !important; background: linear-gradient(180deg, rgba(52,211,153,0.22), rgba(52,211,153,0.06)) !important; }
.bl-light-done { border-color: rgba(52, 211, 153, 0.55) !important; background: rgba(16, 185, 129, 0.12) !important; }
.bl-light-locked { opacity: 0.48; filter: saturate(0.5); }
`;

export function LightStyles() {
  return <style>{LIGHT_CSS}</style>;
}

// ── 운영자용: ① 참가팀 → ② 대진표 → ③ 방 열기·경기 → ④ 우승자 ──────
export function AdminLightGuide({ tournament, matches = [], stages = [], busy = "", onAction }) {
  if (!tournament) return null;
  const en = tournament.language === "en";
  const realMatches = (matches || []).filter((m) => m && m.result !== "BYE");
  const bracketReady = (matches || []).length > 0;
  const settled = (m) => ["finished", "void"].includes(String(m?.status || ""));
  const allDone = bracketReady && realMatches.length > 0 && realMatches.every(settled);
  const champion = tournament.champion || tournament.status === "finished";
  const rosterCount =
    (tournament.team_rosters || []).filter((row) => String(row?.label || "").trim()).length ||
    (tournament.teams || []).filter(Boolean).length;
  const entryDone = bracketReady || rosterCount >= 2;
  const entryConfirmed = (stages || []).find((row) => row.key === "ENTRY")?.status === "CONFIRMED";
  const step1Done = bracketReady || (rosterCount >= 2 && entryConfirmed);

  const t = (ko, eng) => (en ? eng : ko);
  const steps = [
    {
      no: "①",
      title: t("참가팀 명단 확인", "Team roster"),
      hint: t("팀 명단을 붙여넣고 [명단 등록]을 누르면 돼요!", "Paste the team list and press [Register teams]."),
      done: step1Done || rosterCount >= 2,
      active: rosterCount < 2 && !bracketReady,
      action: null,
    },
    {
      no: "②",
      title: t("대진표 만들기", "Create the bracket"),
      hint: t("누르면 16강~결승 대진표가 저절로 만들어져요!", "One press builds every match automatically!"),
      done: bracketReady,
      active: (step1Done || rosterCount >= 2) && !bracketReady,
      action: { key: "bracket", label: t("대진표 만들기", "Create bracket") },
    },
    {
      no: "③",
      title: t("경기 방 열고 경기 진행", "Open rooms · play"),
      hint: t("누르면 모든 팀 방이 자동으로 열려요! 경기는 자동으로 진행돼요.", "One press opens every team room! Matches then run automatically."),
      done: allDone || Boolean(champion),
      active: bracketReady && !allDone && !champion,
      action: { key: "round-now", label: t("방 열기", "Open rooms") },
    },
    {
      no: "④",
      title: t("우승자 발표 · 대회 끝", "Winner · finish"),
      hint: t("모든 경기가 끝나면 우승자가 자동으로 기록돼요!", "When every match ends, the winner is recorded automatically!"),
      done: Boolean(champion),
      active: allDone && !champion,
      action: { key: "auto", label: t("결과 확인", "Check result") },
    },
  ];

  return (
    <div className="rounded-2xl border border-white/10 bg-[#070c1c]/80 p-3" data-testid="admin-light-guide">
      <LightStyles />
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <Sparkles className="h-4 w-4 text-amber-300" />
        <p className="font-display text-[12px] font-bold uppercase tracking-[0.18em] text-amber-200">
          {t("불빛 순서 가이드", "LIGHT STEP GUIDE")}
        </p>
        <span className="text-[11px] text-slate-400">
          {t("불이 켜진 단계 하나만 순서대로 누르면 됩니다", "Press only the glowing step, one at a time")}
        </span>
      </div>
      <ol className="grid gap-2 md:grid-cols-4">
        {steps.map((step, index) => {
          // 2026-12-22: 초록불 1개 원칙 — 단계 카드 자체는 빛나지 않는다.
          // 실제로 누를 수 있는 버튼(아래) 하나에만 빛이 켜지고, 지금 단계 카드는 차분한 강조만.
          const cls = step.done
            ? "bl-light-done"
            : step.active
              ? index >= 2
                ? "border-emerald-400/60 bg-emerald-400/[0.08]"
                : "border-amber-300/60 bg-amber-300/[0.08]"
              : "bl-light-locked";
          return (
            <li
              key={step.no}
              data-step={index + 1}
              data-state={step.done ? "done" : step.active ? "active" : "locked"}
              className={`relative rounded-xl border-2 border-white/10 px-3 py-2.5 transition ${cls}`}
            >
              <div className="flex items-center gap-2">
                <span
                  className={`grid h-8 w-8 shrink-0 place-items-center rounded-full font-display text-[16px] font-black ${
                    step.done ? "bg-emerald-400 text-[#04120c]" : step.active ? "bg-amber-300 text-[#1a1204]" : "bg-white/10 text-slate-400"
                  }`}
                >
                  {step.done ? <Check className="h-4 w-4" /> : step.no}
                </span>
                <p className={`min-w-0 flex-1 text-[13px] font-bold leading-tight ${step.done ? "text-emerald-200" : step.active ? "text-amber-100" : "text-slate-400"}`}>
                  {step.title}
                </p>
              </div>

              {step.done && (
                <p className="mt-1.5 text-[11px] font-semibold text-emerald-300">{t("✅ 완료", "✅ Done")}</p>
              )}
              {!step.done && step.active && (
                <>
                  <p className="mt-1.5 text-[12px] font-black text-amber-200">👉 {t("지금 여기 누르세요!", "Press here now!")}</p>
                  <p className="mt-0.5 text-[11px] leading-snug text-amber-100/85">{step.hint}</p>
                  {step.action && onAction && (
                    <button
                      type="button"
                      disabled={busy === step.action.key}
                      onClick={() => onAction(step.action.key)}
                      className="mt-2 w-full rounded-lg bg-amber-300 px-3 py-2 font-display text-[13px] font-black text-[#1a1204] shadow-[0_0_20px_-6px_rgba(251,191,36,0.95)] transition hover:bg-amber-200 disabled:opacity-60"
                    >
                      {step.action.label}
                    </button>
                  )}
                </>
              )}
              {!step.done && !step.active && (
                <p className="mt-1.5 inline-flex items-center gap-1 text-[10.5px] text-slate-500">
                  <Lock className="h-3 w-3" /> {t("이전 단계 끝나면 불 켜져요", "Lights up after the previous step")}
                </p>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

// ── 참가자용: 1 준비 → 2 기다리기 → 3 게임 시작 ─────────────────────
export function ParticipantLightGuide({ language = "ko", step = 1, present = 0, required = 6, readyCount = 0, note = "" }) {
  const en = language === "en";
  const t = (ko, eng) => (en ? eng : ko);
  const steps = [
    { n: 1, title: t("준비 버튼 누르기", "Press Ready"), hint: t("아래 반짝이는 [준비] 버튼을 누르세요!", "Tap the glowing [Ready] button below!") },
    {
      n: 2,
      title: t("잠깐만 기다리세요", "Just a moment"),
      hint:
        Number(required) > 0
          ? `${t("지금 입장", "Joined")} ${present}/${required}${en ? "" : "명"} · ${t("모두 모이면 저절로 시작돼요", "Starts automatically when everyone is in")}`
          : t("시간이 되면 방이 열려요. 조금만 기다려 주세요!", "Your room opens on schedule. Please wait a moment!"),
    },
    { n: 3, title: t("게임 시작!", "Game Start!"), hint: t("이제 게임을 풀면 돼요!", "Time to play!") },
  ];

  // 2026-12-22 초록불 1개 원칙: 이 카드들은 누를 수 없는 안내판이다.
  // 카드에는 pulse·글로우·강조 테두리를 전혀 켜지 않고, 실제로 누를 수 있는
  // 버튼([준비하기] 등) 딱 하나에만 불이 들어오게 한다(안내 카드를 눌러 헷갈리던 문제).
  return (
    <div className="rounded-2xl border border-white/10 bg-[#070c1c]/85 p-2.5" data-testid="participant-light-guide">
      <div className="mb-1.5 flex items-center justify-between gap-2 px-1">
        <span className="rounded-md border border-dashed border-white/20 px-1.5 py-0.5 font-display text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400">
          {t("안내", "Guide")}
        </span>
        <span className="text-[10px] text-slate-500">{t("아래 버튼을 누르세요", "Tap the button below")}</span>
      </div>
      <div className="pointer-events-none select-none grid gap-1.5 sm:grid-cols-3">
        {steps.map((item) => {
          const done = step > item.n;
          const active = step === item.n;
          const cls = done
            ? "border-white/10 bg-white/[0.02] opacity-80"
            : active
              ? "border-white/15 bg-white/[0.04]"
              : "border-white/10 bg-white/[0.015] opacity-50";
          return (
            <div
              key={item.n}
              data-step={item.n}
              data-state={done ? "done" : active ? "active" : "locked"}
              data-nonclickable="1"
              className={`rounded-xl border px-2.5 py-2 ${cls}`}
            >
              <div className="flex items-center gap-2">
                <span
                  className={`grid h-7 w-7 shrink-0 place-items-center rounded-full font-display text-[14px] font-black ${
                    done ? "bg-white/10 text-emerald-300" : active ? "bg-white/10 text-slate-200" : "bg-white/5 text-slate-500"
                  }`}
                >
                  {done ? <Check className="h-3.5 w-3.5" /> : item.n}
                </span>
                <p className={`min-w-0 flex-1 text-[12px] font-bold leading-tight ${done ? "text-slate-400" : active ? "text-slate-200" : "text-slate-500"}`}>
                  {t("안내", "Guide")} {item.n} · {item.title}
                </p>
              </div>
              {done ? (
                <p className="mt-1 text-[10.5px] font-semibold text-emerald-300/80">{t("✅ 완료", "✅ Done")}</p>
              ) : active ? (
                <p className="mt-1 text-[10.5px] leading-snug text-slate-400">{item.hint}</p>
              ) : (
                <p className="mt-1 text-[10px] text-slate-500">{t("이전 단계가 끝나면 이어서 안내해요", "Continues after the previous step")}</p>
              )}
            </div>
          );
        })}
      </div>
      {note ? <p className="mt-1.5 text-center text-[10.5px] text-slate-400">{note}</p> : null}
    </div>
  );
}
