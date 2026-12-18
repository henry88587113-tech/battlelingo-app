import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  BadgeCheck,
  Building2,
  Check,
  ClipboardList,
  GraduationCap,
  Loader2,
  Rocket,
  School,
  Sparkles,
  Trophy,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/lib/AuthContext";
import UsageGuideButton from "@/components/help/UsageGuide";
import { appPath } from "@/lib/basePath";
import { RENTAL_PLANS, planOf } from "@/lib/rental";
import { listRentalApplications, organizerProfileFor, startFreeTrial, submitRentalApplication } from "@/lib/rentalData";
import { getSalesRef, sendBattlelingoSalesLead } from "@/lib/salesLead";

export const Route = createFileRoute("/_authed/rental/")({
  head: () => ({
    meta: [
      { title: "대회 대여 · 학교·학원 | BATTLE LINGO" },
      {
        name: "description",
        content: "학교·학원·강사를 위한 배틀링고 대회 대여. 전용 초대 링크, 기관 로고 중계, 내 문제 CSV 출제, 성적 리포트까지.",
      },
    ],
  }),
  component: RentalPage,
});

const ORG_TYPES = [
  { id: "school", label: "학교", icon: School },
  { id: "academy", label: "학원", icon: GraduationCap },
  { id: "teacher", label: "강사", icon: Building2 },
];

const STEPS = [
  { icon: ClipboardList, title: "1. 신청", text: "기관과 플랜을 남기면 본사가 확인하고 개최자 권한을 열어 드립니다." },
  { icon: Sparkles, title: "2. 스튜디오에서 개설", text: "기관 로고·대표색, 우리 문제은행 또는 내 문제 CSV로 대회를 만듭니다." },
  { icon: Trophy, title: "3. 초대 링크로 참가", text: "학생은 링크·QR로 들어와 팀을 등록하고, 경기는 매치룸에서 진행됩니다." },
  { icon: BadgeCheck, title: "4. 중계·리포트", text: "기관 로고가 걸린 중계 화면과 종료 후 성적 리포트를 받습니다." },
];

const PLAN_ACCENT = {
  emerald: "from-emerald-400/20 text-emerald-200 border-emerald-400/30",
  cyan: "from-cyan-400/20 text-cyan-200 border-cyan-400/30",
  violet: "from-violet-400/20 text-violet-200 border-violet-400/30",
  amber: "from-amber-400/20 text-amber-200 border-amber-400/30",
  rose: "from-rose-400/20 text-rose-200 border-rose-400/30",
};

function RentalPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [plan, setPlan] = useState("single");
  const [orgType, setOrgType] = useState("school");
  const [form, setForm] = useState({ orgName: "", contactName: "", email: "", phone: "", taxInvoice: false, memo: "" });
  const [busy, setBusy] = useState(false);
  const [trialBusy, setTrialBusy] = useState(false);
  const [profile, setProfile] = useState(null);
  const [applications, setApplications] = useState([]);

  const myApplications = useMemo(() => {
    if (!user?.email) return [];
    const target = String(user.email).toLowerCase();
    return applications.filter(
      (row) => String(row.user_email || "").toLowerCase() === target || String(row.email || "").toLowerCase() === target,
    );
  }, [applications, user?.email]);

  const load = useCallback(async () => {
    if (!user?.email) return;
    try {
      const [rows, found] = await Promise.all([listRentalApplications(), organizerProfileFor(user.email)]);
      setApplications(rows);
      setProfile(found);
    } catch {
      /* 대여 신청 목록을 못 읽어도 안내 화면은 그대로 쓴다 */
    }
  }, [user?.email]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (user?.email) {
      setForm((prev) => ({ ...prev, email: prev.email || user.email }));
    }
  }, [user?.email]);

  const choosePlan = (planId) => {
    setPlan(planId);
    document.getElementById("rental-apply")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const submit = async (event) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      await submitRentalApplication({
        ...form,
        orgType,
        plan,
        userEmail: user?.email || "",
      });
      // 통합 영업센터(영업사원 25% 정산)로도 같은 신청을 보낸다. 실패해도 아래 성공 흐름은 그대로.
      sendBattlelingoSalesLead({
        name: form.contactName,
        phone: form.phone,
        email: form.email,
        orgName: form.orgName,
        program: `대회 대여 · ${planOf(plan).name}`,
        memo: form.memo,
        refCode: getSalesRef(),
      }).catch(() => {});
      toast.success("대여 신청을 접수했습니다. 확인 후 개최자 권한을 열어 드립니다.");
      setForm({ orgName: "", contactName: "", email: user?.email || "", phone: "", taxInvoice: false, memo: "" });
      await load();
    } catch (error) {
      toast.error(error?.message || "신청을 접수하지 못했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const tryFree = async () => {
    if (trialBusy) return;
    if (!user) {
      window.location.assign(appPath("/login?returnTo=/rental"));
      return;
    }
    setTrialBusy(true);
    try {
      await startFreeTrial(user, form.orgName);
      toast.success("무료 체험 개최자 권한을 열었습니다. 스튜디오로 이동합니다.");
      navigate({ to: "/studio" });
    } catch (error) {
      toast.error(error?.message || "무료 체험을 시작하지 못했습니다.");
    } finally {
      setTrialBusy(false);
    }
  };

  return (
    <div className="space-y-10 pb-20">
      {/* HERO */}
      <section className="panel relative overflow-hidden px-5 py-8 sm:px-8 sm:py-10">
        <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-cyan-400/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-28 left-1/3 h-64 w-64 rounded-full bg-violet-500/15 blur-3xl" />
        <div className="relative max-w-3xl">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/30 bg-cyan-400/10 px-3 py-1 font-display text-[10px] uppercase tracking-[0.22em] text-cyan-200">
              <School className="h-3 w-3" /> B2B · 학교 · 학원 · 강사
            </span>
            {/* ❓ 사용법 — 대여 신청 5단계 + 기관에 보낼 안내문 복사 */}
            <UsageGuideButton guideId="rental" testId="rental-usage-guide" />
          </div>
          <h1 className="mt-4 text-2xl font-bold leading-tight text-white sm:text-4xl">
            우리 학교·우리 학원만의
            <br />
            <span className="bg-gradient-to-r from-cyan-300 via-cyan-200 to-violet-300 bg-clip-text text-transparent">
              배틀링고 대회
            </span>
            를 하루 만에
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-300 sm:text-[15px]">
            기관 로고가 걸린 대회 화면, 전용 초대 링크와 QR, 우리가 만든 문제 CSV 출제, 끝나면 성적 리포트까지.
            공식 배틀링고 대회와 100% 분리된 대여 대회로 진행됩니다.
          </p>
          <div className="mt-6 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => choosePlan("trial")}
              className="inline-flex items-center gap-2 rounded-xl bg-cyan-400 px-4 py-2.5 font-display text-xs font-bold tracking-[0.08em] text-[#04101a] transition hover:bg-cyan-300"
            >
              <Sparkles className="h-4 w-4" /> 무료로 1회 체험
            </button>
            <button
              type="button"
              onClick={() => document.getElementById("rental-plans")?.scrollIntoView({ behavior: "smooth" })}
              className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/[0.04] px-4 py-2.5 font-display text-xs font-semibold tracking-[0.08em] text-slate-200 transition hover:border-cyan-400/40 hover:text-cyan-200"
            >
              요금제 보기 <ArrowRight className="h-3.5 w-3.5" />
            </button>
            {(profile || user?.role === "admin") && (
              <Link
                to="/studio"
                className="inline-flex items-center gap-2 rounded-xl border border-violet-400/40 bg-violet-500/15 px-4 py-2.5 font-display text-xs font-semibold tracking-[0.08em] text-violet-100 transition hover:bg-violet-500/25"
              >
                🏫 대회 스튜디오 열기
              </Link>
            )}
          </div>
          <div className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-[11px] text-slate-400">
            <span className="inline-flex items-center gap-1.5"><Check className="h-3.5 w-3.5 text-emerald-300" /> 공식 대회·랭킹과 완전 분리</span>
            <span className="inline-flex items-center gap-1.5"><Check className="h-3.5 w-3.5 text-emerald-300" /> 한국어·영어 모두</span>
            <span className="inline-flex items-center gap-1.5"><Check className="h-3.5 w-3.5 text-emerald-300" /> 설치 없이 브라우저로 참가</span>
          </div>
        </div>
      </section>

      {/* PLANS */}
      <section id="rental-plans" className="scroll-mt-20 space-y-4">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="eyebrow">요금제 안내</p>
            <h2 className="mt-1.5 text-xl font-bold text-white sm:text-2xl">요금제</h2>
            <p className="mt-1 text-xs text-slate-400">팀 수와 횟수만 다릅니다. 모든 플랜에 전용 초대 링크·QR·성적 리포트가 포함됩니다.</p>
          </div>
          <span className="rounded-full border border-emerald-400/30 bg-emerald-400/10 px-3 py-1 font-display text-[10px] tracking-[0.14em] text-emerald-200">
            첫 대회는 무료 체험으로
          </span>
        </header>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {RENTAL_PLANS.map((item) => {
            const selected = plan === item.id;
            return (
              <article
                key={item.id}
                className={`relative flex flex-col overflow-hidden rounded-2xl border bg-gradient-to-br to-transparent p-4 transition ${
                  selected ? "border-cyan-400/60 from-cyan-400/10" : "border-white/10 from-white/[0.03] hover:border-white/25"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-white">{item.name}</h3>
                  </div>
                  <span className={`shrink-0 rounded-full border px-2 py-0.5 font-display text-[9px] tracking-[0.12em] ${PLAN_ACCENT[item.accent] || PLAN_ACCENT.cyan}`}>
                    {item.badge}
                  </span>
                </div>
                <p className="mt-3 font-display text-xl font-bold text-white">{item.priceLabel}</p>
                <p className="mt-0.5 text-[11px] text-slate-400">{item.tagline}</p>
                <ul className="mt-3 flex-1 space-y-1.5">
                  {item.features.map((feature) => (
                    <li key={feature} className="flex items-start gap-1.5 text-[11.5px] text-slate-300">
                      <Check className="mt-0.5 h-3 w-3 shrink-0 text-emerald-300" /> {feature}
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  onClick={() => choosePlan(item.id)}
                  className={`mt-4 inline-flex h-9 items-center justify-center gap-1 rounded-xl px-3 font-display text-[11px] font-semibold tracking-[0.06em] transition ${
                    selected
                      ? "bg-cyan-400 text-[#04101a] hover:bg-cyan-300"
                      : "border border-white/15 text-slate-200 hover:border-cyan-400/40 hover:text-cyan-200"
                  }`}
                >
                  이 플랜 신청 <ArrowRight className="h-3 w-3" />
                </button>
              </article>
            );
          })}
        </div>
        <p className="text-[11px] leading-relaxed text-slate-500">
          * 결제는 본사 확인 후 안내드립니다. 세금계산서 발행이 가능하며, 행사 대행은 일정·규모에 따라 견적을 드립니다.
        </p>
      </section>

      {/* STEPS */}
      <section className="space-y-3">
        <p className="eyebrow">진행 방법</p>
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((step) => {
            const Icon = step.icon;
            return (
              <div key={step.title} className="panel p-4">
                <span className="grid h-9 w-9 place-items-center rounded-xl border border-cyan-400/30 bg-cyan-400/10 text-cyan-200">
                  <Icon className="h-4 w-4" />
                </span>
                <p className="mt-2.5 text-[13px] font-semibold text-white">{step.title}</p>
                <p className="mt-1 text-[11.5px] leading-relaxed text-slate-400">{step.text}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* APPLY */}
      <section id="rental-apply" className="scroll-mt-20 grid gap-4 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.75fr)]">
        <form onSubmit={submit} className="panel space-y-4 p-5 sm:p-6">
          <header>
            <p className="eyebrow">신청서</p>
            <h2 className="mt-1.5 text-xl font-bold text-white">대여 신청</h2>
            <p className="mt-1 text-xs text-slate-400">남겨 주시면 본사에서 확인하고 개최자 권한을 열어 드립니다. 영업일 기준 1일 이내 연락드립니다.</p>
          </header>

          <div>
            <p className="mb-1.5 font-display text-[10px] uppercase tracking-[0.18em] text-slate-500">기관 구분</p>
            <div className="grid grid-cols-3 gap-1.5">
              {ORG_TYPES.map((type) => {
                const Icon = type.icon;
                const active = orgType === type.id;
                return (
                  <button
                    key={type.id}
                    type="button"
                    onClick={() => setOrgType(type.id)}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-2 py-2 text-xs transition ${
                      active ? "border-cyan-400/60 bg-cyan-400/15 text-cyan-100" : "border-white/10 bg-white/[0.03] text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" /> {type.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-[11px] text-slate-400">기관명 *</span>
              <input
                required
                aria-required="true"
                value={form.orgName}
                onChange={(event) => setForm((prev) => ({ ...prev, orgName: event.target.value }))}
                placeholder="예: 한빛초등학교 · 김선생 국어학원"
                maxLength={60}
                className="w-full rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-sm text-white placeholder:text-slate-600 focus:border-cyan-400/50 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] text-slate-400">담당자 *</span>
              <input
                required
                aria-required="true"
                value={form.contactName}
                onChange={(event) => setForm((prev) => ({ ...prev, contactName: event.target.value }))}
                placeholder="이름"
                maxLength={30}
                className="w-full rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-sm text-white placeholder:text-slate-600 focus:border-cyan-400/50 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] text-slate-400">이메일 *</span>
              <input
                required
                aria-required="true"
                type="email"
                value={form.email}
                onChange={(event) => setForm((prev) => ({ ...prev, email: event.target.value }))}
                placeholder="school@example.com"
                className="w-full rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-sm text-white placeholder:text-slate-600 focus:border-cyan-400/50 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] text-slate-400">연락처 *</span>
              <input
                required
                aria-required="true"
                type="tel"
                inputMode="tel"
                value={form.phone}
                onChange={(event) => setForm((prev) => ({ ...prev, phone: event.target.value }))}
                placeholder="010-0000-0000"
                className="w-full rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-sm text-white placeholder:text-slate-600 focus:border-cyan-400/50 focus:outline-none"
              />
            </label>
          </div>

          <div>
            <p className="mb-1.5 font-display text-[10px] uppercase tracking-[0.18em] text-slate-500">희망 플랜 *</p>
            <div className="flex flex-wrap gap-1.5">
              {RENTAL_PLANS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setPlan(item.id)}
                  className={`rounded-full border px-3 py-1.5 text-[11px] transition ${
                    plan === item.id
                      ? "border-cyan-400/60 bg-cyan-400/15 text-cyan-100"
                      : "border-white/10 bg-white/[0.03] text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {item.name} · {item.priceLabel}
                </button>
              ))}
            </div>
          </div>

          <label className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2.5">
            <input
              type="checkbox"
              checked={form.taxInvoice}
              onChange={(event) => setForm((prev) => ({ ...prev, taxInvoice: event.target.checked }))}
              className="h-4 w-4 rounded border-white/30 bg-transparent accent-cyan-400"
            />
            <span className="text-xs text-slate-300">세금계산서 발행이 필요합니다</span>
          </label>

          <label className="block">
            <span className="mb-1 block text-[11px] text-slate-400">문의 내용 (선택)</span>
            <textarea
              value={form.memo}
              onChange={(event) => setForm((prev) => ({ ...prev, memo: event.target.value }))}
              rows={3}
              placeholder="예: 12월 19일 3학년 6개 반, 32팀, 한국어 퀴즈로 진행하고 싶습니다."
              maxLength={600}
              className="w-full resize-y rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-sm text-white placeholder:text-slate-600 focus:border-cyan-400/50 focus:outline-none"
            />
          </label>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-2 rounded-xl bg-cyan-400 px-4 py-2.5 font-display text-xs font-bold tracking-[0.08em] text-[#04101a] transition hover:bg-cyan-300 disabled:opacity-60"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ClipboardList className="h-4 w-4" />} 신청서 보내기
            </button>
            <button
              type="button"
              onClick={tryFree}
              disabled={trialBusy}
              className="inline-flex items-center gap-2 rounded-xl border border-emerald-400/40 bg-emerald-400/10 px-4 py-2.5 font-display text-xs font-semibold text-emerald-100 transition hover:bg-emerald-400/20 disabled:opacity-60"
            >
              {trialBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Rocket className="h-4 w-4" />} 로그인하고 무료 체험 바로 시작
            </button>
          </div>
          <p className="text-[10.5px] text-slate-500">
            무료 체험은 회원 1회·최대 8팀이며, 결제 없이 스튜디오에서 바로 대회를 열 수 있습니다.
          </p>
        </form>

        <aside className="space-y-3">
          <div className="panel p-4">
            <p className="font-display text-[10px] uppercase tracking-[0.18em] text-slate-500">내 신청</p>
            {!user?.email ? (
              <p className="mt-2 text-[11.5px] leading-relaxed text-slate-400">
                로그인하면 신청 상태를 확인할 수 있습니다.{" "}
                <a href={appPath("/login?returnTo=/rental")} className="text-cyan-300 hover:text-cyan-200">
                  로그인
                </a>
              </p>
            ) : myApplications.length === 0 ? (
              <p className="mt-2 text-[11.5px] text-slate-400">아직 신청한 대여가 없습니다.</p>
            ) : (
              <ul className="mt-2 space-y-2">
                {myApplications.map((row) => (
                  <li key={row.id} className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-[12px] font-medium text-white">{row.org_name}</p>
                      <span
                        className={`shrink-0 rounded-full border px-2 py-0.5 font-display text-[9px] ${
                          row.status === "approved"
                            ? "border-emerald-400/40 bg-emerald-400/10 text-emerald-200"
                            : row.status === "rejected"
                              ? "border-rose-400/30 bg-rose-400/10 text-rose-200"
                              : "border-amber-400/30 bg-amber-400/10 text-amber-200"
                        }`}
                      >
                        {row.status === "approved" ? "승인됨" : row.status === "rejected" ? "보류" : "확인 중"}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[10.5px] text-slate-500">
                      {planOf(row.plan).name} · {row.email}
                    </p>
                  </li>
                ))}
              </ul>
            )}
            {profile && (
              <div className="mt-3 rounded-xl border border-cyan-400/25 bg-cyan-400/[0.06] px-3 py-2.5">
                <p className="text-[11px] text-cyan-100">
                  개최자 권한이 열려 있습니다 · {planOf(profile.plan).name}
                </p>
                <p className="mt-0.5 text-[10.5px] text-slate-400">
                  남은 대회 {typeof profile.tournaments_left === "number" ? `${profile.tournaments_left}회` : "무제한"} · 최대 {profile.max_teams}팀
                </p>
                <Link to="/studio" className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-cyan-300 hover:text-cyan-200">
                  스튜디오로 이동 <ArrowRight className="h-3 w-3" />
                </Link>
              </div>
            )}
          </div>

          <div className="panel p-4">
            <p className="font-display text-[10px] uppercase tracking-[0.18em] text-slate-500">운영 문의</p>
            <p className="mt-2 text-[11.5px] leading-relaxed text-slate-400">
              학교 행사·축제·수업 시간 대회는 일정과 인원을 알려 주시면 맞춰 준비합니다.
            </p>
            <p className="mt-2 text-[11.5px] text-slate-300">
              이메일 <a href="mailto:henry7113@gmail.com" className="text-cyan-300 underline-offset-2 hover:text-cyan-200 hover:underline">henry7113@gmail.com</a>
            </p>
            <p className="mt-1 text-[10.5px] text-slate-500">평일 10:00–18:00 (KST)</p>
          </div>
        </aside>
      </section>
    </div>
  );
}
