import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { BadgeCheck, Building2, Check, CircleSlash, Loader2, Mail, Phone, Plus, RefreshCw, School, Users, X } from "lucide-react";
import { toast } from "sonner";
import AdminOnlyNotice from "@/components/admin/AdminOnlyNotice";
import { useAuth } from "@/lib/AuthContext";
import { RENTAL_PLANS, planOf, teamCapOf } from "@/lib/rental";
import {
  adjustOrganizerProfile,
  decideRentalApplication,
  listOrganizerProfiles,
  listRentalApplications,
} from "@/lib/rentalData";

export const Route = createFileRoute("/_authed/admin/rental")({
  head: () => ({ meta: [{ title: "대여 관리 · 관리자 모드" }] }),
  component: AdminRentalPage,
});

const STATUS_UI = {
  pending: { label: "확인 중", tone: "border-amber-400/40 bg-amber-400/10 text-amber-200" },
  approved: { label: "승인", tone: "border-emerald-400/40 bg-emerald-400/10 text-emerald-200" },
  rejected: { label: "보류", tone: "border-rose-400/30 bg-rose-400/10 text-rose-200" },
};

function AdminRentalPage() {
  const { user } = useAuth();
  const [applications, setApplications] = useState([]);
  const [profiles, setProfiles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");

  const load = useCallback(async () => {
    try {
      const [apps, pros] = await Promise.all([listRentalApplications(), listOrganizerProfiles()]);
      setApplications(apps);
      setProfiles(pros);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const pending = useMemo(() => applications.filter((row) => row.status === "pending"), [applications]);

  const decide = async (application, decision) => {
    const key = `${application.id}:${decision}`;
    setBusy(key);
    try {
      await decideRentalApplication(application, decision, user);
      toast.success(decision === "approved" ? `"${application.org_name}" 개최자 권한을 열었습니다.` : "신청을 보류 처리했습니다.");
      await load();
    } catch (error) {
      toast.error(error?.message || "처리하지 못했습니다.");
    } finally {
      setBusy("");
    }
  };

  const bump = async (profile, delta) => {
    setBusy(profile.id);
    try {
      const current = typeof profile.tournaments_left === "number" ? profile.tournaments_left : 0;
      await adjustOrganizerProfile(profile, { tournaments_left: Math.max(0, current + delta) });
      await load();
      toast.success("남은 대회 횟수를 조정했습니다.");
    } catch (error) {
      toast.error(error?.message || "조정하지 못했습니다.");
    } finally {
      setBusy("");
    }
  };

  const changePlan = async (profile, planId) => {
    setBusy(profile.id);
    try {
      const plan = planOf(planId);
      await adjustOrganizerProfile(profile, {
        plan: plan.id,
        max_teams: teamCapOf(plan.id),
        tournaments_left: plan.tournaments,
      });
      await load();
      toast.success("플랜을 바꿨습니다.");
    } catch (error) {
      toast.error(error?.message || "플랜을 바꾸지 못했습니다.");
    } finally {
      setBusy("");
    }
  };

  if (user?.role !== "admin") return <AdminOnlyNotice />;

  if (loading) {
    return (
      <div className="panel flex items-center justify-center gap-2 px-5 py-14 text-sm text-slate-400">
        <Loader2 className="h-4 w-4 animate-spin" /> 대여 신청을 불러오는 중…
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">B2B</p>
          <h1 className="mt-1.5 text-xl font-bold text-white sm:text-2xl">대여 관리</h1>
          <p className="mt-1 text-[12px] text-slate-400">
            대회 대여 신청을 확인하고 1클릭으로 개최자 권한을 엽니다. 승인된 기관만 대회 스튜디오를 쓸 수 있습니다.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={load}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 px-3 py-2 text-[11px] text-slate-300 hover:border-cyan-400/40 hover:text-cyan-200"
          >
            <RefreshCw className="h-3.5 w-3.5" /> 새로고침
          </button>
          <Link to="/studio" className="rounded-xl border border-violet-400/30 bg-violet-500/10 px-3 py-2 text-[11px] text-violet-100 hover:bg-violet-500/20">
            스튜디오 열기
          </Link>
        </div>
      </header>

      <div className="grid gap-2 sm:grid-cols-3">
        {[
          { label: "확인 대기", value: pending.length, tone: "text-amber-200" },
          { label: "승인된 개최자", value: profiles.length, tone: "text-cyan-200" },
          { label: "전체 신청", value: applications.length, tone: "text-slate-200" },
        ].map((card) => (
          <div key={card.label} className="panel px-4 py-3">
            <p className="font-display text-[9.5px] uppercase tracking-[0.16em] text-slate-500">{card.label}</p>
            <p className={`mt-1 font-display text-2xl font-bold ${card.tone}`}>{card.value}</p>
          </div>
        ))}
      </div>

      <section className="space-y-2">
        <h2 className="font-display text-[10px] uppercase tracking-[0.18em] text-slate-400">신청 목록</h2>
        {applications.length === 0 ? (
          <p className="panel px-4 py-10 text-center text-[12px] text-slate-400">아직 대여 신청이 없습니다.</p>
        ) : (
          <ul className="space-y-2">
            {applications.map((row) => {
              const status = STATUS_UI[row.status] || STATUS_UI.pending;
              return (
                <li key={row.id} className="panel p-3.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-[13.5px] font-semibold text-white">{row.org_name}</p>
                        <span className={`rounded-full border px-2 py-0.5 font-display text-[9px] ${status.tone}`}>{status.label}</span>
                        <span className="rounded-full border border-white/10 px-2 py-0.5 text-[9.5px] text-slate-300">
                          {row.org_type === "academy" ? "학원" : row.org_type === "teacher" ? "강사" : "학교"}
                        </span>
                        <span className="rounded-full border border-white/10 px-2 py-0.5 text-[9.5px] text-slate-300">
                          {planOf(row.plan).name} · {planOf(row.plan).priceLabel}
                        </span>
                        {row.tax_invoice && (
                          <span className="rounded-full border border-violet-400/30 bg-violet-500/10 px-2 py-0.5 text-[9.5px] text-violet-200">세금계산서</span>
                        )}
                      </div>
                      <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-400">
                        <span className="inline-flex items-center gap-1"><Building2 className="h-3 w-3" /> {row.contact_name}</span>
                        <span className="inline-flex items-center gap-1"><Mail className="h-3 w-3" /> {row.email}</span>
                        <span className="inline-flex items-center gap-1"><Phone className="h-3 w-3" /> {row.phone}</span>
                      </p>
                      {row.memo && <p className="mt-1.5 rounded-lg border border-white/5 bg-white/[0.02] px-2 py-1 text-[10.5px] text-slate-400">{row.memo}</p>}
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {row.status !== "approved" && (
                        <button
                          type="button"
                          onClick={() => decide(row, "approved")}
                          disabled={busy === `${row.id}:approved`}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-400 px-3 py-2 font-display text-[10.5px] font-bold text-[#04101a] transition hover:bg-emerald-300 disabled:opacity-60"
                        >
                          {busy === `${row.id}:approved` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />} 1클릭 승인
                        </button>
                      )}
                      {row.status !== "rejected" && (
                        <button
                          type="button"
                          onClick={() => decide(row, "rejected")}
                          disabled={busy === `${row.id}:rejected`}
                          className="inline-flex items-center gap-1 rounded-xl border border-rose-400/30 bg-rose-500/10 px-2.5 py-2 text-[10.5px] text-rose-200 transition hover:bg-rose-500/20 disabled:opacity-60"
                        >
                          <X className="h-3.5 w-3.5" /> 보류
                        </button>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="space-y-2">
        <h2 className="font-display text-[10px] uppercase tracking-[0.18em] text-slate-400">개최자(기관) 권한</h2>
        {profiles.length === 0 ? (
          <p className="panel px-4 py-10 text-center text-[12px] text-slate-400">아직 승인된 개최자가 없습니다.</p>
        ) : (
          <ul className="space-y-2">
            {profiles.map((row) => (
              <li key={row.id} className="panel flex flex-wrap items-center justify-between gap-3 p-3.5">
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 text-[13px] font-semibold text-white">
                    <School className="h-3.5 w-3.5 text-cyan-300" /> {row.org_name || "(기관명 없음)"}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-400">{row.user_email}</p>
                  <p className="mt-1 flex flex-wrap items-center gap-2 text-[10.5px] text-slate-500">
                    <span className="inline-flex items-center gap-1"><BadgeCheck className="h-3 w-3 text-emerald-300" /> {planOf(row.plan).name}</span>
                    <span className="inline-flex items-center gap-1"><Users className="h-3 w-3" /> 최대 {row.max_teams || teamCapOf(row.plan)}팀</span>
                    <span className="inline-flex items-center gap-1">
                      남은 대회 {typeof row.tournaments_left === "number" ? `${row.tournaments_left}회` : "무제한"}
                    </span>
                    {row.status === "paused" && <span className="inline-flex items-center gap-1 text-rose-300"><CircleSlash className="h-3 w-3" /> 일시정지</span>}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <select
                    value={row.plan}
                    onChange={(event) => changePlan(row, event.target.value)}
                    disabled={busy === row.id}
                    className="rounded-lg border border-white/15 bg-[#070d24] px-2 py-1.5 text-[10.5px] text-slate-200 focus:border-cyan-400/50 focus:outline-none"
                  >
                    {RENTAL_PLANS.filter((plan) => plan.id !== "agency").map((plan) => (
                      <option key={plan.id} value={plan.id}>
                        {plan.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => bump(row, 1)}
                    disabled={busy === row.id || typeof row.tournaments_left !== "number"}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2 py-1.5 text-[10.5px] text-slate-300 hover:border-cyan-400/40 hover:text-cyan-200 disabled:opacity-40"
                  >
                    <Plus className="h-3 w-3" /> 1회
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
