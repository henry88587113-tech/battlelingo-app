import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { AlertTriangle, ArrowLeft, CheckCircle2, Loader2, Lock, ReceiptText, ShieldX } from "lucide-react";
import AdminOnlyNotice from "@/components/admin/AdminOnlyNotice";
import { useAuth } from "@/lib/AuthContext";
import { localeOf } from "@/lib/utils";
import {
  PAYMENT_LAB_BADGE,
  findTestOrder,
  maskKey,
  saveTestLog,
  updateTestOrder,
  verifyTossResult,
} from "@/lib/paymentTest";

const won = (value) => {
  const n = Number(value || 0).toLocaleString(localeOf());
  return localeOf() === "ko-KR" ? `${n}원` : `₩${n}`;
};

// 리다이렉트가 두 번 와도 로그를 한 번만 남긴다(새로고침·재마운트 대비).
const logged = new Set();

function ResultBody({ search }) {
  const { user } = useAuth();
  const [state, setState] = useState({ phase: "checking" });

  useEffect(() => {
    let cancelled = false;
    const logKey = `${search.orderId || ""}:${search.paymentKey || search.code || ""}`;

    (async () => {
      if (!search.orderId && !search.paymentKey && !search.code) {
        setState({
          phase: "empty",
          title: "결제 결과가 없습니다",
          message: "결제 테스트실에서 결제창을 열어 테스트를 실행해 주세요.",
          ok: false,
        });
        return;
      }

      const order = await findTestOrder(search.orderId);
      const failed = search.result === "fail" || Boolean(search.code);
      const amount = Number(search.amount || 0);
      const displayAmount = amount || Number(order?.amount) || 0;
      // 이미 처리한 주문이면(새로고침 포함) 로그를 다시 쌓지 않는다.
      const alreadyHandled = Boolean(order?.authenticated_at) || ["authenticated", "failed", "blocked"].includes(order?.status);

      if (failed) {
        const code = search.code || "PAY_FAILED";
        const message = search.message || "결제가 완료되지 않았습니다.";
        if (!alreadyHandled && !logged.has(logKey)) {
          logged.add(logKey);
          await saveTestLog({
            channel: "toss",
            status: /CANCEL/i.test(code) ? "canceled" : "failed",
            code,
            message,
            amount: displayAmount,
            plan_id: order?.plan_id || "",
            plan_name: order?.plan_name || "",
            order_id: search.orderId || "",
            idempotency_key: order?.idempotency_key || "",
            actor_email: user?.email || "",
          });
          await updateTestOrder(order, { status: "failed", failure_code: code });
        }
        if (cancelled) return;
        setState({
          phase: "done",
          ok: false,
          title: /CANCEL/i.test(code) ? "결제를 취소했습니다" : "결제가 실패했습니다",
          message,
          code,
          amount: displayAmount,
          orderId: search.orderId,
          paymentKey: search.paymentKey,
        });
        return;
      }

      const check = verifyTossResult({ order, amount, paymentKey: search.paymentKey });
      if (!alreadyHandled && !logged.has(logKey)) {
        logged.add(logKey);
        await saveTestLog({
          channel: "toss",
          status: check.ok ? "authorized" : "blocked",
          code: check.ok ? "TOSS_AUTHENTICATED" : check.code,
          message: check.ok
            ? "테스트 결제창 인증 완료 — 승인(confirm)은 서버 단계 · 실결제 없음"
            : check.message,
          amount: displayAmount,
          plan_id: order?.plan_id || "",
          plan_name: order?.plan_name || "",
          order_id: search.orderId || "",
          idempotency_key: order?.idempotency_key || "",
          actor_email: user?.email || "",
        });
        await updateTestOrder(order, {
          status: check.ok ? "authenticated" : "blocked",
          payment_key: search.paymentKey || "",
          authenticated_at: new Date().toISOString(),
        });
      }
      if (cancelled) return;
      setState({
        phase: "done",
        ok: check.ok,
        title: check.ok ? "테스트 결제창 인증 완료" : "금액이 맞지 않아 막았습니다",
        message: check.ok
          ? "결제창에서 인증이 끝났습니다. 승인(confirm)은 시크릿 키가 필요한 서버 단계라 아직 실행하지 않았고, 실제 금액은 청구되지 않았습니다."
          : check.message,
        code: check.code,
        amount: displayAmount,
        orderId: search.orderId,
        paymentKey: search.paymentKey,
      });
    })().catch((error) => {
      if (cancelled) return;
      setState({
        phase: "done",
        ok: false,
        title: "결과를 처리하지 못했습니다",
        message: error?.message || "잠시 후 결제 테스트실에서 다시 확인해 주세요.",
        code: error?.code || "RESULT_HANDLE_FAILED",
      });
    });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (state.phase === "checking") {
    return (
      <div className="panel flex items-center justify-center gap-2 px-5 py-14 text-sm text-slate-400">
        <Loader2 className="h-4 w-4 animate-spin" /> 결제 결과를 확인하는 중…
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl space-y-3">
      <p className="eyebrow flex items-center gap-1.5">
        <ReceiptText className="h-3 w-3" /> Payment Lab Result · Admin Only
      </p>
      <div className="panel space-y-3 p-5">
        <div className="flex items-start gap-3">
          <div
            className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl border ${
              state.ok ? "border-emerald-400/30 bg-emerald-400/10" : "border-amber-400/30 bg-amber-400/10"
            }`}
          >
            {state.ok ? (
              <CheckCircle2 className="h-5 w-5 text-emerald-300" />
            ) : state.phase === "empty" ? (
              <AlertTriangle className="h-5 w-5 text-amber-300" />
            ) : (
              <ShieldX className="h-5 w-5 text-amber-300" />
            )}
          </div>
          <div className="min-w-0">
            <h1 className="text-lg font-bold text-white">{state.title}</h1>
            <p className="mt-1 text-[11.5px] leading-relaxed text-slate-400">{state.message}</p>
          </div>
        </div>

        <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-400/10 px-3 py-1 font-display text-[9.5px] font-bold text-amber-200">
          <Lock className="h-3 w-3" /> {PAYMENT_LAB_BADGE}
        </span>

        <dl className="grid gap-2 text-[11px] sm:grid-cols-2">
          <div className="rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2">
            <dt className="font-display text-[9px] uppercase tracking-[0.16em] text-slate-500">금액(주문 기준)</dt>
            <dd className="mt-0.5 font-display text-sm text-slate-100">{state.amount ? won(state.amount) : "—"}</dd>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2">
            <dt className="font-display text-[9px] uppercase tracking-[0.16em] text-slate-500">결과 코드</dt>
            <dd className="mt-0.5 font-mono text-[11px] text-slate-200">{state.code || "—"}</dd>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2">
            <dt className="font-display text-[9px] uppercase tracking-[0.16em] text-slate-500">주문 ID</dt>
            <dd className="mt-0.5 truncate font-mono text-[11px] text-slate-200">{state.orderId || "—"}</dd>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2">
            <dt className="font-display text-[9px] uppercase tracking-[0.16em] text-slate-500">결제 인증 키</dt>
            <dd className="mt-0.5 truncate font-mono text-[11px] text-slate-200">
              {state.paymentKey ? maskKey(state.paymentKey) : "—"}
            </dd>
          </div>
        </dl>

        <Link
          to="/admin/payment-lab"
          className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/40 bg-cyan-400/10 px-3.5 py-2 text-[11px] text-cyan-100 hover:bg-cyan-400/20"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> 결제 테스트실로 돌아가기
        </Link>
      </div>
    </div>
  );
}

export default function PaymentTestResult({ search }) {
  const { user, isLoadingAuth } = useAuth();

  if (isLoadingAuth) {
    return (
      <div className="panel flex items-center justify-center gap-2 px-5 py-14 text-sm text-slate-400">
        <Loader2 className="h-4 w-4 animate-spin" /> 권한을 확인하는 중…
      </div>
    );
  }

  if (user?.role !== "admin") return <AdminOnlyNotice />;

  return <ResultBody search={search || {}} />;
}
