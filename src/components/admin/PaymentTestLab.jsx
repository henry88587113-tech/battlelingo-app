import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  FlaskConical,
  Globe2,
  KeyRound,
  Loader2,
  Lock,
  RefreshCw,
  ShieldCheck,
  ShieldX,
  Terminal,
} from "lucide-react";
import { toast } from "sonner";
import AdminOnlyNotice from "@/components/admin/AdminOnlyNotice";
import { useAuth } from "@/lib/AuthContext";
import { localeOf } from "@/lib/utils";
import {
  PAYMENT_LAB_BADGE,
  STRIPE_SERVER_CONTRACT,
  TOSS_TEST_CLIENT_KEY,
  captureTestPayment,
  createTestOrder,
  createTossWidgets,
  isTestOnlyKey,
  keyKindLabel,
  listTestLogs,
  loadTossSdk,
  maskKey,
  renderTossWidgets,
  requestTossWidgetPayment,
  runStripeSimulation,
  saveTestLog,
  stripeState,
  testPlans,
  verifyTossResult,
} from "@/lib/paymentTest";

const won = (value) => {
  const n = Number(value || 0).toLocaleString(localeOf());
  return localeOf() === "ko-KR" ? `${n}원` : `₩${n}`;
};

const STATUS_UI = {
  passed: { label: "통과", tone: "border-emerald-400/40 bg-emerald-400/10 text-emerald-200" },
  authorized: { label: "인증 완료", tone: "border-cyan-400/40 bg-cyan-400/10 text-cyan-200" },
  captured_test: { label: "테스트 승인", tone: "border-cyan-400/40 bg-cyan-400/10 text-cyan-200" },
  blocked: { label: "차단", tone: "border-amber-400/40 bg-amber-400/10 text-amber-200" },
  canceled: { label: "취소", tone: "border-slate-400/30 bg-slate-400/10 text-slate-300" },
  failed: { label: "실패", tone: "border-rose-400/40 bg-rose-400/10 text-rose-200" },
  check: { label: "확인 필요", tone: "border-amber-400/40 bg-amber-400/10 text-amber-200" },
  info: { label: "기록", tone: "border-white/10 bg-white/[0.04] text-slate-300" },
};

const CHANNEL_LABEL = { toss: "토스(국내)", stripe: "Stripe(해외)" };

const timeLabel = (value) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString(localeOf(), {
    timeZone: "Asia/Seoul",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
};

function ResultRow({ label, ok, code, message }) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2.5">
      <div className="flex items-start justify-between gap-2">
        <p className="text-[12px] font-medium text-slate-200">{label}</p>
        <span
          className={`shrink-0 rounded-full border px-2 py-0.5 font-display text-[9px] ${
            ok ? "border-emerald-400/40 bg-emerald-400/10 text-emerald-200" : "border-amber-400/40 bg-amber-400/10 text-amber-200"
          }`}
        >
          {ok ? "통과" : "차단"}
        </span>
      </div>
      <p className="mt-1 font-mono text-[10.5px] text-slate-400">{code}</p>
      {message && <p className="mt-1 text-[11px] leading-relaxed text-slate-400">{message}</p>}
    </div>
  );
}

function PaymentLabBody() {
  const { user } = useAuth();
  const plans = useMemo(() => testPlans(), []);
  const [planId, setPlanId] = useState(plans[0]?.id || "single");
  const [order, setOrder] = useState(null);
  const [busy, setBusy] = useState("");
  const [logs, setLogs] = useState([]);
  const [idemResult, setIdemResult] = useState(null);
  const [tamperResult, setTamperResult] = useState(null);
  const [stripeResult, setStripeResult] = useState(null);
  const [sdkReady, setSdkReady] = useState(false);
  const [sdkError, setSdkError] = useState("");
  const [lastError, setLastError] = useState(null);
  const [widgetState, setWidgetState] = useState("idle");
  const [widgetError, setWidgetError] = useState("");
  const widgetsRef = useRef(null);
  const stripe = stripeState();
  const plan = plans.find((row) => row.id === planId) || plans[0];

  // 결제창은 클릭 직후에만 열리므로 SDK 를 미리 받아 둔다(팝업 차단 방지).
  useEffect(() => {
    let cancelled = false;
    loadTossSdk()
      .then(() => !cancelled && setSdkReady(true))
      .catch((error) => !cancelled && setSdkError(error?.message || "토스페이먼츠 SDK 를 불러오지 못했습니다."));
    return () => {
      cancelled = true;
    };
  }, []);

  const loadLogs = useCallback(async () => {
    try {
      setLogs(await listTestLogs(25));
    } catch (error) {
      toast.error(error?.message || "테스트 로그를 불러오지 못했습니다.");
    }
  }, []);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const prepareOrder = async () => {
    const created = await createTestOrder({ plan, actor: user, channel: "toss" });
    setOrder(created);
    await saveTestLog({
      channel: "toss",
      status: "info",
      code: "ORDER_CREATED",
      message: "테스트 주문 생성(금액 고정)",
      amount: created.amount,
      plan_id: created.plan_id,
      plan_name: created.plan_name,
      order_id: created.order_id,
      idempotency_key: created.idempotency_key,
      actor_email: user?.email || "",
    });
    await loadLogs();
    return created;
  };

  // 주문이 생기면 그 금액으로 공식 결제위젯(결제수단·약관)을 우리 화면에 그린다.
  useEffect(() => {
    if (!order) {
      widgetsRef.current = null;
      setWidgetState("idle");
      const box = document.querySelector("#paylab-payment-methods");
      if (box) box.innerHTML = "";
      const agree = document.querySelector("#paylab-agreement");
      if (agree) agree.innerHTML = "";
      return undefined;
    }
    if (!sdkReady) return undefined;
    let cancelled = false;
    setWidgetState("rendering");
    setWidgetError("");
    const methodBox = document.querySelector("#paylab-payment-methods");
    if (methodBox) methodBox.innerHTML = "";
    const agreeBox = document.querySelector("#paylab-agreement");
    if (agreeBox) agreeBox.innerHTML = "";
    (async () => {
      try {
        const widgets = createTossWidgets(order);
        widgetsRef.current = widgets;
        await renderTossWidgets(widgets, {
          amount: order.amount,
          methodSelector: "#paylab-payment-methods",
          agreementSelector: "#paylab-agreement",
        });
        if (!cancelled) setWidgetState("ready");
      } catch (error) {
        if (cancelled) return;
        widgetsRef.current = null;
        setWidgetState("error");
        setWidgetError(`${error?.code || "WIDGET_ERROR"} · ${error?.message || "결제위젯을 그리지 못했습니다."}`);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [order, sdkReady]);

  const openToss = () => {
    if (!order) {
      toast.error("먼저 ① 테스트 주문을 만들어 주세요.");
      return;
    }
    if (!widgetsRef.current) {
      toast.error("결제위젯이 아직 준비되지 않았습니다. 잠시 뒤 다시 눌러 주세요.");
      return;
    }
    setLastError(null);
    setBusy("toss");
    try {
      // 여기서 await 를 하지 않아야 결제창이 열린다.
      const pending = requestTossWidgetPayment(widgetsRef.current, order);
      Promise.resolve(pending)
        .catch((error) => handleTossError(error))
        .finally(() => setBusy(""));
    } catch (error) {
      handleTossError(error);
    }
  };

  const handleTossError = async (error) => {
    const code = error?.code || "TOSS_WINDOW_FAILED";
    const message = error?.message || "토스페이먼츠 테스트 결제창을 열지 못했습니다.";
    const detail = [error?.name, error?.errorType, error?.instanceId].filter(Boolean).join(" · ");
    setBusy("");
    setLastError({ code, message, detail });
    toast.error(message);
    try {
      await saveTestLog({
        channel: "toss",
        // 사용자가 결제창에서 취소한 것은 실패가 아니라 취소로 남긴다.
        status: /CANCEL/i.test(code) ? "canceled" : "failed",
        code,
        message,
        detail,
        amount: order?.amount || plan?.price || 0,
        plan_id: order?.plan_id || plan?.id || "",
        plan_name: order?.plan_name || plan?.name || "",
        order_id: order?.order_id || "",
        actor_email: user?.email || "",
      });
      await loadLogs();
    } catch {
      /* 로그 저장 실패는 화면 오류로만 남긴다 */
    }
  };

  const runIdempotency = async () => {
    setBusy("idem");
    setIdemResult(null);
    try {
      const created = await createTestOrder({ plan, actor: user, channel: "toss" });
      const first = await captureTestPayment(created, {
        amount: created.amount,
        idempotencyKey: created.idempotency_key,
      });
      const second = await captureTestPayment(created, {
        amount: created.amount,
        idempotencyKey: created.idempotency_key,
      });
      const passed = first.ok && !second.ok && second.code === "DUPLICATE_IDEMPOTENCY_KEY";
      setIdemResult({ order: created, first, second, passed });
      await saveTestLog({
        channel: "toss",
        status: passed ? "passed" : "check",
        code: passed ? "IDEMPOTENCY_TEST_PASSED" : "IDEMPOTENCY_TEST_CHECK",
        message: `1차 ${first.code} · 2차 ${second.code}`,
        amount: created.amount,
        plan_id: created.plan_id,
        plan_name: created.plan_name,
        order_id: created.order_id,
        idempotency_key: created.idempotency_key,
        actor_email: user?.email || "",
      });
      await loadLogs();
    } catch (error) {
      toast.error(error?.message || "중복 결제 차단 테스트를 실행하지 못했습니다.");
    } finally {
      setBusy("");
    }
  };

  const runTamper = async () => {
    setBusy("tamper");
    setTamperResult(null);
    try {
      const created = await createTestOrder({ plan, actor: user, channel: "toss" });
      const tampered = 100;
      // 1) 결제창 결과 검증 단계에서 막히는지
      const redirectCheck = verifyTossResult({
        order: created,
        amount: tampered,
        paymentKey: "test_payment_key_for_verification",
      });
      // 2) 승인 단계에서 막히는지
      const captureCheck = await captureTestPayment(created, {
        amount: tampered,
        idempotencyKey: created.idempotency_key,
      });
      const passed = !redirectCheck.ok && !captureCheck.ok && captureCheck.code === "AMOUNT_MISMATCH";
      setTamperResult({ order: created, redirectCheck, captureCheck, passed, tampered });
      await saveTestLog({
        channel: "toss",
        status: passed ? "passed" : "check",
        code: passed ? "AMOUNT_TAMPER_TEST_PASSED" : "AMOUNT_TAMPER_TEST_CHECK",
        message: `정상 ${won(created.amount)} → 변조 요청 ${won(tampered)} 차단 결과: ${captureCheck.code}`,
        amount: created.amount,
        plan_id: created.plan_id,
        plan_name: created.plan_name,
        order_id: created.order_id,
        idempotency_key: created.idempotency_key,
        actor_email: user?.email || "",
      });
      await loadLogs();
    } catch (error) {
      toast.error(error?.message || "금액 변조 차단 테스트를 실행하지 못했습니다.");
    } finally {
      setBusy("");
    }
  };

  const runStripe = async () => {
    setBusy("stripe");
    setStripeResult(null);
    try {
      const result = await runStripeSimulation({ plan, actor: user });
      setStripeResult(result);
      await loadLogs();
    } catch (error) {
      toast.error(error?.message || "Stripe 검증 구조를 실행하지 못했습니다.");
    } finally {
      setBusy("");
    }
  };

  return (
    <div className="space-y-4">
      <header className="space-y-2">
        <p className="eyebrow flex items-center gap-1.5">
          <FlaskConical className="h-3 w-3" /> Payment Lab · Admin Only
        </p>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="mt-1.5 text-xl font-bold text-white sm:text-2xl">결제 테스트실</h1>
            <p className="mt-1 max-w-2xl text-[12px] leading-relaxed text-slate-400">
              대회 대여 요금제(29,000원·49,000원·199,000원)로 국내·해외 결제 흐름을 미리 돌려 봅니다.
              실제 돈은 나가지 않으며, 이 화면은 관리자 계정에서만 열립니다.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-400/10 px-3 py-1.5 font-display text-[10px] font-bold text-amber-200">
            <Lock className="h-3 w-3" /> {PAYMENT_LAB_BADGE}
          </span>
        </div>
      </header>

      <div className="flex items-start gap-2 rounded-xl border border-amber-400/25 bg-amber-400/[0.06] px-3.5 py-3">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
        <p className="text-[11.5px] leading-relaxed text-amber-100/90">
          고객·방문자·개최자 화면에는 결제 UI 나 링크가 없습니다. 주소를 직접 열어도 관리자 권한이 없으면
          차단되며, 여기서 쓰는 키는 토스페이먼츠 테스트(샌드박스) 키뿐입니다. 라이브 키는 넣지 않습니다.
        </p>
      </div>

      {/* 1. 요금제 선택 */}
      <section className="panel space-y-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-[10px] uppercase tracking-[0.18em] text-slate-400">1. 테스트 요금제</h2>
          <span className="text-[10.5px] text-slate-500">금액은 주문 기록에 고정되고, 결제창에는 이 금액만 전달됩니다.</span>
        </div>
        <div className="grid gap-2 sm:grid-cols-3">
          {plans.map((row) => {
            const active = row.id === planId;
            return (
              <button
                key={row.id}
                type="button"
                onClick={() => {
                  setPlanId(row.id);
                  setOrder(null);
                }}
                className={`rounded-xl border px-3.5 py-3 text-left transition ${
                  active
                    ? "border-cyan-400/60 bg-cyan-400/10"
                    : "border-white/10 bg-white/[0.02] hover:border-white/25"
                }`}
              >
                <p className="text-[12px] font-semibold text-white">{row.name}</p>
                <p className={`mt-1 font-display text-lg font-bold ${active ? "text-cyan-200" : "text-slate-200"}`}>
                  {row.priceLabel}
                </p>
                <p className="mt-0.5 text-[10.5px] text-slate-500">{`최대 ${row.maxTeams}팀 · ${row.en}`}</p>
              </button>
            );
          })}
        </div>
      </section>

      {/* 2. 국내 결제 */}
      <section className="panel space-y-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-1.5 font-display text-[10px] uppercase tracking-[0.18em] text-slate-400">
            <CreditCard className="h-3 w-3" /> 2. 국내 결제 · 토스페이먼츠 테스트 모드
          </h2>
          <span className="inline-flex items-center gap-1 rounded-full border border-cyan-400/30 bg-cyan-400/10 px-2 py-0.5 text-[9.5px] text-cyan-200">
            <KeyRound className="h-3 w-3" /> {keyKindLabel(TOSS_TEST_CLIENT_KEY)}
          </span>
        </div>

        <div className="grid gap-2 sm:grid-cols-3">
          <div className="rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2.5">
            <p className="font-display text-[9px] uppercase tracking-[0.16em] text-slate-500">클라이언트 키</p>
            <p className="mt-1 font-mono text-[11px] text-slate-200">{maskKey(TOSS_TEST_CLIENT_KEY)}</p>
            <p className="mt-0.5 text-[10px] text-emerald-300">
              {isTestOnlyKey(TOSS_TEST_CLIENT_KEY) ? "테스트 키 확인 · 실결제 아님" : "테스트 키 아님 · 차단"}
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2.5">
            <p className="font-display text-[9px] uppercase tracking-[0.16em] text-slate-500">주문 기록</p>
            <p className="mt-1 font-mono text-[11px] text-slate-200">{order?.order_id || "아직 없음"}</p>
            <p className="mt-0.5 text-[10px] text-slate-500">
              {order ? `${won(order.amount)} · ${order.plan_name}` : "결제창을 열면 자동 생성"}
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2.5">
            <p className="font-display text-[9px] uppercase tracking-[0.16em] text-slate-500">멱등키</p>
            <p className="mt-1 truncate font-mono text-[11px] text-slate-200">{order?.idempotency_key || "—"}</p>
            <p className="mt-0.5 text-[10px] text-slate-500">같은 키로는 두 번 승인되지 않습니다.</p>
          </div>
        </div>

        <ol className="grid gap-2 text-[11px] text-slate-400 sm:grid-cols-3">
          <li className="rounded-lg border border-white/5 bg-white/[0.02] px-3 py-2">① 주문 생성 — 금액을 주문 기록에 고정</li>
          <li className="rounded-lg border border-white/5 bg-white/[0.02] px-3 py-2">② 결제위젯 — 공식 테스트 결제수단·약관 UI</li>
          <li className="rounded-lg border border-white/5 bg-white/[0.02] px-3 py-2">③ 결제 요청 — 인증 후 결과 화면으로 복귀</li>
        </ol>

        <div className="rounded-xl border border-white/10 bg-white px-3 py-3">
          <div id="paylab-payment-methods" className="min-h-[64px]" />
          <div id="paylab-agreement" className="mt-2" />
          {widgetState !== "ready" && (
            <p className="text-[11px] leading-relaxed text-slate-500">
              {widgetState === "rendering"
                ? "토스페이먼츠 결제위젯을 불러오는 중…"
                : widgetState === "error"
                  ? `결제위젯 오류: ${widgetError}`
                  : "① 주문을 만들면 여기에 토스페이먼츠 결제수단(테스트)이 나타납니다."}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={async () => {
              setBusy("order");
              try {
                await prepareOrder();
                toast.success("테스트 주문을 만들었습니다.");
              } catch (error) {
                toast.error(error?.message || "주문을 만들지 못했습니다.");
              } finally {
                setBusy("");
              }
            }}
            disabled={Boolean(busy) || Boolean(order)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 px-3 py-2 text-[11px] text-slate-300 hover:border-cyan-400/40 hover:text-cyan-200 disabled:opacity-50"
          >
            {busy === "order" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Terminal className="h-3.5 w-3.5" />}
            {order ? "① 주문 만들었음" : "① 테스트 주문 만들기"}
          </button>
          <button
            type="button"
            onClick={openToss}
            disabled={Boolean(busy) || !order || widgetState !== "ready"}
            className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-400 px-4 py-2 font-display text-[11px] font-bold text-[#04101a] transition hover:bg-cyan-300 disabled:opacity-60"
          >
            {busy === "toss" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CreditCard className="h-3.5 w-3.5" />}
            ② 테스트 결제창 열기
          </button>
          {order && (
            <button
              type="button"
              onClick={async () => {
                setOrder(null);
                setLastError(null);
                setBusy("order");
                try {
                  await prepareOrder();
                  toast.success("새 테스트 주문을 만들었습니다.");
                } catch (error) {
                  toast.error(error?.message || "주문을 만들지 못했습니다.");
                } finally {
                  setBusy("");
                }
              }}
              disabled={Boolean(busy)}
              className="rounded-xl border border-white/10 px-2.5 py-2 text-[10.5px] text-slate-400 hover:border-white/25 hover:text-slate-200 disabled:opacity-50"
            >
              주문 다시 만들기
            </button>
          )}
          <span className="text-[10.5px] text-slate-500">
            {sdkError
              ? `SDK 오류: ${sdkError}`
              : widgetState === "ready"
                ? "결제수단을 고르고 ② 를 누르면 테스트 결제창이 열립니다(승인·청구 없음)."
                : "토스페이먼츠 테스트 결제위젯 준비 중…"}
          </span>
        </div>

        {lastError && (
          <div className="space-y-1 rounded-xl border border-rose-400/30 bg-rose-500/[0.07] px-3 py-2.5">
            <p className="text-[11.5px] font-semibold text-rose-200">마지막 결제창 오류</p>
            <p className="font-mono text-[10.5px] text-rose-200/80">{lastError.code}</p>
            <p className="text-[11px] leading-relaxed text-rose-100/80">{lastError.message}</p>
            {lastError.detail && <p className="font-mono text-[10px] text-rose-200/60">{lastError.detail}</p>}
            <p className="text-[10.5px] leading-relaxed text-slate-400">
              팝업이 차단되었다면 주소창 오른쪽의 팝업 허용을 켜고 다시 눌러 주세요.
            </p>
          </div>
        )}

        <p className="rounded-lg border border-white/5 bg-white/[0.02] px-3 py-2 text-[10.5px] leading-relaxed text-slate-500">
          결제 <strong className="text-slate-300">승인(confirm)</strong>은 시크릿 키가 필요한 서버 단계입니다.
          정적 배포판에서는 승인 API 를 호출하지 않고, 결제창 인증 결과(성공·취소·실패)만 기록합니다.
          승인 코드는 <code className="text-slate-300">functions/paymentVerify.js</code> 에 준비해 두었습니다.
        </p>
      </section>

      {/* 3. 해외 결제 */}
      <section className="panel space-y-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-1.5 font-display text-[10px] uppercase tracking-[0.18em] text-slate-400">
            <Globe2 className="h-3 w-3" /> 3. 해외 결제 · Stripe 테스트 모드
          </h2>
          <span
            className={`rounded-full border px-2 py-0.5 text-[9.5px] ${
              stripe.configured
                ? "border-emerald-400/40 bg-emerald-400/10 text-emerald-200"
                : "border-amber-400/40 bg-amber-400/10 text-amber-200"
            }`}
          >
            {stripe.modeLabel}
          </span>
        </div>

        <div className="grid gap-2 sm:grid-cols-3">
          <div className="rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2.5">
            <p className="font-display text-[9px] uppercase tracking-[0.16em] text-slate-500">Publishable 키</p>
            <p className="mt-1 font-mono text-[11px] text-slate-200">{stripe.keyLabel}</p>
            <p className="mt-0.5 text-[10px] text-slate-500">pk_test_ 설정 시 실제 테스트 결제창 연결</p>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2.5">
            <p className="font-display text-[9px] uppercase tracking-[0.16em] text-slate-500">Webhook 검증</p>
            <p className="mt-1 text-[11px] text-slate-200">Stripe-Signature + 이벤트 id</p>
            <p className="mt-0.5 text-[10px] text-slate-500">서버 시크릿은 환경변수로만</p>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2.5">
            <p className="font-display text-[9px] uppercase tracking-[0.16em] text-slate-500">서버 코드</p>
            <p className="mt-1 font-mono text-[11px] text-slate-200">{stripe.endpoint}</p>
            <p className="mt-0.5 text-[10px] text-slate-500">배포 전 템플릿(미실행)</p>
          </div>
        </div>

        <div className="grid gap-2 sm:grid-cols-3">
          {STRIPE_SERVER_CONTRACT.map((step) => (
            <div key={step.stage} className="rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2.5">
              <p className="text-[11.5px] font-semibold text-slate-200">{step.stage}</p>
              <p className="mt-0.5 font-mono text-[9.5px] text-cyan-300/80">{step.endpoint}</p>
              <p className="mt-1 text-[10.5px] leading-relaxed text-slate-400">{step.rule}</p>
              <p className="mt-1 text-[10.5px] leading-relaxed text-slate-500">{step.guard}</p>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={runStripe}
            disabled={Boolean(busy)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-violet-400/40 bg-violet-500/10 px-4 py-2 text-[11px] text-violet-100 hover:bg-violet-500/20 disabled:opacity-60"
          >
            {busy === "stripe" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ShieldCheck className="h-3.5 w-3.5" />}
            Stripe 검증 구조 실행 (시뮬레이션)
          </button>
          <span className="text-[10.5px] text-slate-500">실제 Stripe 호출 없이 서버 검증 순서·차단 규칙만 확인합니다.</span>
        </div>

        {stripeResult && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-[10.5px] text-slate-400">
              <span className="font-mono">{stripeResult.orderId}</span>
              <span className="font-mono text-slate-500">{stripeResult.intentId}</span>
              <span
                className={`rounded-full border px-2 py-0.5 font-display text-[9px] ${
                  stripeResult.passed
                    ? "border-emerald-400/40 bg-emerald-400/10 text-emerald-200"
                    : "border-amber-400/40 bg-amber-400/10 text-amber-200"
                }`}
              >
                {stripeResult.passed ? "검증 순서 통과" : "확인 필요"}
              </span>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {stripeResult.steps.map((step) => (
                <ResultRow key={step.name} label={step.name} ok={step.ok} code={step.code} message={step.message} />
              ))}
            </div>
          </div>
        )}
      </section>

      {/* 4. 안정성 테스트 */}
      <section className="panel space-y-3 p-4">
        <h2 className="flex items-center gap-1.5 font-display text-[10px] uppercase tracking-[0.18em] text-slate-400">
          <ShieldCheck className="h-3 w-3" /> 4. 결제 안정성 테스트
        </h2>

        <div className="grid gap-2 lg:grid-cols-2">
          <div className="space-y-2 rounded-xl border border-white/10 bg-white/[0.02] p-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[12px] font-semibold text-white">중복 결제 차단 (멱등키)</p>
                <p className="mt-0.5 text-[10.5px] leading-relaxed text-slate-400">
                  같은 주문에 같은 멱등키로 두 번 승인을 요청합니다. 첫 요청만 통과하고 두 번째는 중복으로
                  막혀야 합니다.
                </p>
              </div>
              <KeyRound className="h-4 w-4 shrink-0 text-cyan-300" />
            </div>
            <button
              type="button"
              onClick={runIdempotency}
              disabled={Boolean(busy)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/40 bg-cyan-400/10 px-3 py-1.5 text-[10.5px] text-cyan-100 hover:bg-cyan-400/20 disabled:opacity-60"
            >
              {busy === "idem" ? <Loader2 className="h-3 w-3 animate-spin" /> : <RefreshCw className="h-3 w-3" />}
              중복 결제 차단 테스트
            </button>
            {idemResult && (
              <div className="space-y-1.5">
                <ResultRow label={`1차 승인 요청 · ${won(idemResult.order.amount)}`} ok={idemResult.first.ok} code={idemResult.first.code} message={idemResult.first.message} />
                <ResultRow label="2차 승인 요청 (같은 멱등키)" ok={idemResult.second.ok} code={idemResult.second.code} message={idemResult.second.message} />
                <p className={`flex items-center gap-1.5 text-[10.5px] ${idemResult.passed ? "text-emerald-300" : "text-amber-300"}`}>
                  {idemResult.passed ? <CheckCircle2 className="h-3 w-3" /> : <ShieldX className="h-3 w-3" />}
                  {idemResult.passed ? "이중 청구가 차단되었습니다." : "결과를 확인해 주세요."}
                </p>
              </div>
            )}
          </div>

          <div className="space-y-2 rounded-xl border border-white/10 bg-white/[0.02] p-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[12px] font-semibold text-white">금액 변조 시도 차단</p>
                <p className="mt-0.5 text-[10.5px] leading-relaxed text-slate-400">
                  정상 {won(plan?.price)} 주문에 100원을 보내 봅니다. 결제창 결과 검증과 승인 단계 모두에서
                  막혀야 합니다.
                </p>
              </div>
              <ShieldX className="h-4 w-4 shrink-0 text-rose-300" />
            </div>
            <button
              type="button"
              onClick={runTamper}
              disabled={Boolean(busy)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-400/40 bg-rose-500/10 px-3 py-1.5 text-[10.5px] text-rose-100 hover:bg-rose-500/20 disabled:opacity-60"
            >
              {busy === "tamper" ? <Loader2 className="h-3 w-3 animate-spin" /> : <ShieldX className="h-3 w-3" />}
              금액 변조 차단 테스트
            </button>
            {tamperResult && (
              <div className="space-y-1.5">
                <ResultRow
                  label="결제창 결과 금액 검증"
                  ok={tamperResult.redirectCheck.ok}
                  code={tamperResult.redirectCheck.code}
                  message={tamperResult.redirectCheck.message}
                />
                <ResultRow
                  label="승인 단계 금액 검증"
                  ok={tamperResult.captureCheck.ok}
                  code={tamperResult.captureCheck.code}
                  message={tamperResult.captureCheck.message}
                />
                <p className={`flex items-center gap-1.5 text-[10.5px] ${tamperResult.passed ? "text-emerald-300" : "text-amber-300"}`}>
                  {tamperResult.passed ? <CheckCircle2 className="h-3 w-3" /> : <ShieldX className="h-3 w-3" />}
                  {tamperResult.passed ? `변조된 ${won(tamperResult.tampered)} 결제가 차단되었습니다.` : "결과를 확인해 주세요."}
                </p>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 5. 로그 */}
      <section className="panel space-y-2 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-[10px] uppercase tracking-[0.18em] text-slate-400">5. 테스트 로그 · PaymentTestLog</h2>
          <button
            type="button"
            onClick={loadLogs}
            className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-2.5 py-1.5 text-[10px] text-slate-300 hover:border-cyan-400/40 hover:text-cyan-200"
          >
            <RefreshCw className="h-3 w-3" /> 새로고침
          </button>
        </div>
        {logs.length === 0 ? (
          <p className="rounded-xl border border-white/5 bg-white/[0.02] px-3 py-8 text-center text-[11px] text-slate-500">
            아직 테스트 기록이 없습니다. 위에서 테스트를 실행해 보세요.
          </p>
        ) : (
          <ul className="divide-y divide-white/5">
            {logs.map((row) => {
              const ui = STATUS_UI[row.status] || STATUS_UI.info;
              return (
                <li key={row.id} className="flex flex-wrap items-start justify-between gap-2 py-2">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-1.5 text-[11.5px] text-slate-200">
                      <span className="font-display text-[9.5px] uppercase tracking-[0.12em] text-slate-500">
                        {CHANNEL_LABEL[row.channel] || row.channel}
                      </span>
                      <span className={`rounded-full border px-1.5 py-0.5 text-[9px] ${ui.tone}`}>{ui.label}</span>
                      <span className="font-mono text-[10px] text-slate-500">{row.code}</span>
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-slate-400">{row.message}</p>
                    <p className="mt-0.5 font-mono text-[9.5px] text-slate-600">
                      {row.order_id || "—"} · {row.idempotency_key || "—"}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="font-display text-[11px] text-slate-200">{row.amount ? won(row.amount) : "—"}</p>
                    <p className="font-mono text-[9.5px] text-slate-500">{timeLabel(row.created_date)}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <p className="text-[10.5px] leading-relaxed text-slate-500">
        이 화면의 주소는 <code className="text-slate-400">/admin/payment-lab</code> 이고, 관리자 메뉴에서만 보입니다.
        고객 안내 페이지(<Link to="/rental" className="text-slate-400 underline decoration-white/20">대회 대여</Link>)에는
        결제 버튼이 없으며, 실제 결제 안내는 본사 확인 후에 진행합니다.
      </p>
    </div>
  );
}

export default function PaymentTestLab() {
  const { user, isLoadingAuth } = useAuth();

  if (isLoadingAuth) {
    return (
      <div className="panel flex items-center justify-center gap-2 px-5 py-14 text-sm text-slate-400">
        <Loader2 className="h-4 w-4 animate-spin" /> 권한을 확인하는 중…
      </div>
    );
  }

  if (user?.role !== "admin") return <AdminOnlyNotice />;

  return <PaymentLabBody />;
}
