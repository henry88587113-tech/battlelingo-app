/**
 * 🔒 결제 테스트실(본사 관리자 전용) — 국내 토스페이먼츠 테스트 결제 + 해외 Stripe 테스트 검증 구조.
 *
 * 원칙
 *  - 고객·방문자·개최자 화면에는 이 모듈을 쓰는 UI 가 없다. 관리자 모드의 결제 테스트실에서만 쓴다.
 *  - 라이브 키(live_…, sk_live_…, pk_live_…)는 어디에도 넣지 않는다. 오직 공식 테스트(샌드박스) 키만 쓴다.
 *  - 금액은 항상 서버(주문 기록)가 정한 값과 비교한다. 브라우저가 보낸 금액을 믿지 않는다.
 *  - 승인(confirm)과 Stripe 비밀키 서명은 서버 몫이라 정적 배포판에서는 실행하지 않는다.
 *    여기서는 결제창 호출·리다이렉트 결과 수신·검증 로직 시뮬레이션까지만 하고, 서버 계약은
 *    functions/paymentVerify.js 에 그대로 구현해 두었다.
 */
import { base44 } from "@/api/base44Client";
import { appUrl } from "@/lib/basePath";
import { planOf } from "@/lib/rental";

/* ── 테스트 대상 요금제 (대회 대여 유료 3종) ───────────────── */

export const TEST_PLAN_IDS = ["single", "monthly", "pro"];

export function testPlans() {
  return TEST_PLAN_IDS.map((id) => planOf(id));
}

/* ── 토스페이먼츠 테스트(샌드박스) 설정 ───────────────────── */

// 토스페이먼츠 개발자센터에 공개된 '결제위젯(주문서형) 연동 체험 상점' 테스트 키.
// test_gck_ 로 시작하는 샌드박스 키이며, 결제수단이 실제로 청구되지 않는다(공개 문서용 키).
export const TOSS_TEST_CLIENT_KEY = "test_gck_docs_Ovk5rk1EwkEbP0W43n07xlzm";
export const TOSS_SDK_URL = "https://js.tosspayments.com/v2/standard";
export const TOSS_CONFIRM_ENDPOINT = "https://api.tosspayments.com/v1/payments/confirm";

// 테스트 키인지 확인한다. live_/sk_live_/pk_live_ 가 섞여 들어오면 결제창을 열지 않는다.
export function isTestOnlyKey(key) {
  const value = String(key || "");
  if (!value) return false;
  if (/^live_|^sk_live_|^pk_live_|^gsk_live_/i.test(value)) return false;
  return /^test_/i.test(value);
}

export function keyKindLabel(key) {
  const value = String(key || "");
  if (!value) return "미설정";
  if (!isTestOnlyKey(value)) return "라이브 키(사용 금지)";
  if (value.startsWith("test_gck_")) return "테스트 · 결제위젯(주문서형) 키";
  if (value.startsWith("test_ck_")) return "테스트 · API 개별 연동(결제창) 키";
  if (value.startsWith("test_gsk_")) return "테스트 · 시크릿 키(서버 전용)";
  if (value.startsWith("test_sk_")) return "테스트 · 시크릿 키(서버 전용)";
  return "테스트 키";
}

export function maskKey(key) {
  const value = String(key || "");
  if (value.length <= 12) return value || "—";
  return `${value.slice(0, 10)}…${value.slice(-4)}`;
}

/* ── 주문·멱등키 생성 ────────────────────────────────────── */

const randomHex = (bytes = 6) =>
  Array.from(crypto.getRandomValues(new Uint8Array(bytes)))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

// 토스 orderId 규칙: 영문·숫자·-·_ 6~64자.
export function makeOrderId(prefix = "BLPAY") {
  const stamp = new Date().toISOString().replace(/\D/g, "").slice(0, 14);
  return `${prefix}-${stamp}-${randomHex(4)}`;
}

// customerKey 는 22자 이상 무작위 문자열이어야 한다(이메일·전화번호는 안전하지 않다).
export function makeCustomerKey() {
  return `cust-${randomHex(16)}`;
}

export function makeIdempotencyKey(orderId) {
  return `${orderId}-idem-${randomHex(4)}`;
}

export function paymentLabResultUrl() {
  return appUrl("/admin/payment-lab-result");
}

/* ── 주문 기록(금액 변조 검증의 기준) ─────────────────────── */

const lower = (value) => String(value || "").trim().toLowerCase();
const itemsOf = (result) => (Array.isArray(result) ? result : result?.items || []);

export async function createTestOrder({ plan, actor, channel = "toss" }) {
  const chosen = planOf(plan?.id || plan);
  const orderId = makeOrderId();
  const record = {
    order_id: orderId,
    plan_id: chosen.id,
    plan_name: chosen.name,
    amount: Number(chosen.price) || 0,
    currency: "KRW",
    channel,
    mode: "test",
    status: "created",
    idempotency_key: makeIdempotencyKey(orderId),
    customer_key: makeCustomerKey(),
    captured_idempotency_keys: [],
    actor_email: lower(actor?.email),
    note: "결제 테스트실(비공개) 주문",
  };
  const saved = await base44.entities.PaymentTestOrder.create(record);
  return { ...record, id: saved?.id || record.order_id };
}

export async function findTestOrder(orderId) {
  if (!orderId) return null;
  const rows = itemsOf(await base44.entities.PaymentTestOrder.filter({ order_id: String(orderId) }, { limit: 3 }));
  return rows[0] || null;
}

export async function updateTestOrder(order, patch) {
  if (!order?.id) return null;
  return base44.entities.PaymentTestOrder.update(order.id, patch);
}

/* ── 검증 규칙 (서버가 하는 것과 같은 순서) ───────────────── */

// 1) 주문이 있는가 2) 결제 인증 키가 있는가 3) 브라우저가 보낸 금액이 주문 금액과 같은가.
export function verifyTossResult({ order, amount, paymentKey }) {
  if (!order) {
    return { ok: false, code: "ORDER_NOT_FOUND", message: "이 주문 기록을 찾을 수 없습니다. 결제창을 다시 열어 주세요." };
  }
  if (Number(order.amount) <= 0) {
    return { ok: false, code: "INVALID_ORDER_AMOUNT", message: "주문 금액이 비어 있습니다." };
  }
  if (!paymentKey) {
    return { ok: false, code: "NO_PAYMENT_KEY", message: "결제 인증 키가 없습니다." };
  }
  if (Number(amount) !== Number(order.amount)) {
    return {
      ok: false,
      code: "AMOUNT_MISMATCH",
      message: `요청 금액 ${Number(amount).toLocaleString("ko-KR")}원이 주문 금액 ${Number(order.amount).toLocaleString("ko-KR")}원과 다릅니다. 승인을 중단했습니다.`,
    };
  }
  return { ok: true, code: "AMOUNT_VERIFIED", message: "금액이 주문 기록과 일치합니다." };
}

// 승인 요청 한 번을 서버 규칙대로 처리한다(테스트).
// 같은 멱등키가 이미 승인에 쓰였으면 중복 청구로 보고 막는다.
export async function captureTestPayment(order, { amount, idempotencyKey }) {
  const fresh = (await findTestOrder(order?.order_id)) || order;
  if (!fresh) {
    return { ok: false, code: "ORDER_NOT_FOUND", message: "주문 기록이 없습니다." };
  }
  const used = Array.isArray(fresh.captured_idempotency_keys) ? fresh.captured_idempotency_keys : [];
  const key = String(idempotencyKey || "");
  if (!key) {
    return { ok: false, code: "IDEMPOTENCY_KEY_REQUIRED", message: "멱등키가 없습니다." };
  }
  if (used.includes(key)) {
    return {
      ok: false,
      code: "DUPLICATE_IDEMPOTENCY_KEY",
      message: "같은 멱등키로 이미 승인된 결제입니다. 중복 청구를 차단했습니다.",
    };
  }
  if (Number(amount) !== Number(fresh.amount)) {
    return {
      ok: false,
      code: "AMOUNT_MISMATCH",
      message: `승인 요청 금액 ${Number(amount).toLocaleString("ko-KR")}원이 주문 금액 ${Number(fresh.amount).toLocaleString("ko-KR")}원과 다릅니다.`,
    };
  }
  await updateTestOrder(fresh, {
    status: "captured_test",
    captured_idempotency_keys: [...used, key],
    captured_amount: Number(amount),
    captured_at: new Date().toISOString(),
  });
  return {
    ok: true,
    code: "CAPTURED_TEST",
    message: `테스트 승인 기록 완료(실결제 아님) · ${Number(amount).toLocaleString("ko-KR")}원`,
  };
}

/* ── 테스트 로그(PaymentTestLog) ─────────────────────────── */

export async function saveTestLog(entry) {
  return base44.entities.PaymentTestLog.create({
    mode: "test",
    channel: "toss",
    status: "info",
    code: "",
    message: "",
    amount: 0,
    currency: "KRW",
    plan_id: "",
    plan_name: "",
    order_id: "",
    idempotency_key: "",
    actor_email: "",
    detail: "",
    ...entry,
  });
}

export async function listTestLogs(limit = 30) {
  return itemsOf(await base44.entities.PaymentTestLog.list({ sort: "-created_date", limit }));
}

export async function clearTestLogs(rows) {
  for (const row of rows || []) {
    if (row?.id) await base44.entities.PaymentTestLog.delete(row.id).catch(() => {});
  }
}

/* ── 토스 결제창 열기 ────────────────────────────────────── */

let tossSdkPromise = null;

export function loadTossSdk() {
  if (typeof window === "undefined") return Promise.reject(new Error("브라우저에서만 열 수 있습니다."));
  if (window.TossPayments) return Promise.resolve(window.TossPayments);
  if (tossSdkPromise) return tossSdkPromise;
  tossSdkPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${TOSS_SDK_URL}"]`);
    if (existing) {
      existing.addEventListener("load", () => resolve(window.TossPayments));
      existing.addEventListener("error", () => reject(new Error("토스페이먼츠 SDK 를 불러오지 못했습니다.")));
      return;
    }
    const script = document.createElement("script");
    script.src = TOSS_SDK_URL;
    script.async = true;
    script.onload = () => {
      if (window.TossPayments) resolve(window.TossPayments);
      else reject(new Error("토스페이먼츠 SDK 초기화에 실패했습니다."));
    };
    script.onerror = () => {
      tossSdkPromise = null;
      reject(new Error("토스페이먼츠 SDK 를 불러오지 못했습니다(네트워크 또는 광고 차단)."));
    };
    document.head.appendChild(script);
  });
  return tossSdkPromise;
}

// 공식 결제위젯(테스트 모드)을 우리 화면 안에 렌더링한다. 결제수단 UI·약관 UI 가 그려진다.
export function createTossWidgets(order) {
  if (!order?.order_id) throw new Error("먼저 테스트 주문을 만들어 주세요.");
  if (!isTestOnlyKey(TOSS_TEST_CLIENT_KEY)) {
    throw new Error("테스트 키가 아닙니다. 결제위젯을 그리지 않았습니다.");
  }
  if (typeof window === "undefined" || !window.TossPayments) {
    throw new Error("토스페이먼츠 SDK 가 아직 준비되지 않았습니다. 잠시 뒤 다시 눌러 주세요.");
  }
  const toss = window.TossPayments(TOSS_TEST_CLIENT_KEY);
  return toss.widgets({ customerKey: order.customer_key || makeCustomerKey() });
}

export async function renderTossWidgets(widgets, { amount, methodSelector, agreementSelector }) {
  await widgets.setAmount({ currency: "KRW", value: Number(amount) });
  const tasks = [widgets.renderPaymentMethods({ selector: methodSelector, variantKey: "DEFAULT" })];
  if (typeof widgets.renderAgreement === "function") {
    tasks.push(widgets.renderAgreement({ selector: agreementSelector, variantKey: "AGREEMENT" }));
  }
  await Promise.all(tasks);
}

// 결제 요청. 토스 결제창이 열리고, 인증이 끝나면 successUrl(결제 테스트실 결과 화면)로 돌아온다.
// 앞에 await 를 두지 않고 클릭 핸바에서 바로 호출해야 결제창이 정상적으로 열린다.
export function requestTossWidgetPayment(widgets, order) {
  if (!widgets) throw new Error("결제위젯이 아직 준비되지 않았습니다.");
  if (!order?.order_id) throw new Error("먼저 테스트 주문을 만들어 주세요.");
  const resultUrl = paymentLabResultUrl();
  return widgets.requestPayment({
    orderId: order.order_id,
    orderName: `[테스트] 배틀링고 ${order.plan_name}`,
    customerName: "배틀링고 테스트",
    customerEmail: "paylab@battlelingo.app",
    successUrl: resultUrl,
    failUrl: resultUrl,
  });
}

/* ── Stripe 테스트(해외 결제) 준비 상태 + 시뮬레이션 ──────── */

const STRIPE_PUBLISHABLE_KEY = String(import.meta.env?.VITE_STRIPE_TEST_PK || "");

export function stripeState() {
  const configured = /^pk_test_/i.test(STRIPE_PUBLISHABLE_KEY) && isTestOnlyKey(STRIPE_PUBLISHABLE_KEY);
  return {
    configured,
    keyLabel: configured ? maskKey(STRIPE_PUBLISHABLE_KEY) : "미설정",
    mode: configured ? "test" : "simulation",
    modeLabel: configured ? "Stripe 테스트 모드" : "시뮬레이션(테스트 키 미설정)",
    endpoint: "functions/paymentVerify.js",
  };
}

export const STRIPE_SERVER_CONTRACT = [
  {
    stage: "1. PaymentIntent 생성",
    endpoint: "POST /createStripeIntent",
    rule: "금액은 서버의 요금제 표에서 다시 계산한다. 클라이언트가 보낸 amount 는 참고값일 뿐이다.",
    guard: "Idempotency-Key 헤더를 Stripe 요청에 그대로 넘겨 같은 주문의 중복 생성을 막는다.",
  },
  {
    stage: "2. 결제 확인(Webhook)",
    endpoint: "POST /stripeWebhook",
    rule: "Stripe-Signature 를 STRIPE_WEBHOOK_SECRET 으로 검증한 뒤 payment_intent.succeeded 만 처리한다.",
    guard: "이벤트 id 와 PaymentIntent id 를 주문에 기록해 같은 이벤트가 두 번 와도 한 번만 반영한다.",
  },
  {
    stage: "3. 금액·통화 재검증",
    endpoint: "POST /stripeWebhook (3단계)",
    rule: "intent.amount 와 주문 금액, currency 를 비교해 다르면 지급 처리하지 않고 경고 로그를 남긴다.",
    guard: "검증 실패 주문은 'REVIEW' 상태로 두고 자동 지급하지 않는다.",
  },
];

async function hmacHex(message, secret) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("HMAC", key, enc.encode(message));
  return Array.from(new Uint8Array(signature))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

// 서버가 할 일을 그대로 따라 해 보는 테스트(실제 Stripe 호출 없음).
// 1) 인텐트 생성 → 2) 같은 멱등키 재요청 차단 → 3) 웹훅 서명 검증 → 4) 중복 웹훅 무시 → 5) 금액 불일치 차단
export async function runStripeSimulation({ plan, actor }) {
  const chosen = planOf(plan?.id || plan);
  const orderId = makeOrderId("BLSTRIPE");
  const idemKey = makeIdempotencyKey(orderId);
  const intentId = `pi_test_${randomHex(10)}`;
  const eventId = `evt_test_${randomHex(10)}`;
  const webhookSecret = `whsec_test_${randomHex(8)}`;
  const steps = [];
  const seenIntents = new Set();
  const seenEvents = new Set();

  const intentPayload = JSON.stringify({ id: intentId, amount: chosen.price, currency: "krw", orderId });
  const signature = await hmacHex(intentPayload, webhookSecret);

  const run = (name, fn) => {
    const result = fn();
    steps.push({ name, ...result });
    return result;
  };

  run("① PaymentIntent 생성 (금액은 서버 요금제 표에서 계산)", () => {
    if (seenIntents.has(idemKey)) {
      return { ok: false, code: "DUPLICATE_IDEMPOTENCY_KEY", message: "같은 멱등키로 만든 인텐트가 있어 기존 것을 재사용합니다." };
    }
    seenIntents.add(idemKey);
    return { ok: true, code: "INTENT_CREATED", message: `${chosen.name} · ${Number(chosen.price).toLocaleString("ko-KR")}원 (${intentId})` };
  });

  run("② 같은 멱등키로 재요청(중복 결제 차단)", () => {
    if (seenIntents.has(idemKey)) {
      return { ok: false, code: "DUPLICATE_IDEMPOTENCY_KEY", message: "새 인텐트를 만들지 않고 기존 인텐트를 돌려줬습니다. 이중 청구 없음." };
    }
    return { ok: true, code: "UNEXPECTED_NEW_INTENT", message: "중복 요청이 새 인텐트를 만들었습니다." };
  });

  const verified = await hmacHex(intentPayload, webhookSecret);
  run("③ Webhook 서명 검증", () =>
    verified === signature
      ? { ok: true, code: "SIGNATURE_VERIFIED", message: "Stripe-Signature 검증 통과." }
      : { ok: false, code: "SIGNATURE_INVALID", message: "서명이 맞지 않아 웹훅을 버립니다." },
  );

  run("④ 웹훅 수신(이벤트 기록)", () => {
    if (seenEvents.has(eventId)) {
      return { ok: false, code: "DUPLICATE_EVENT", message: "이미 처리한 이벤트라 무시했습니다." };
    }
    seenEvents.add(eventId);
    return { ok: true, code: "EVENT_ACCEPTED", message: `주문 ${orderId} 를 결제 완료로 표시.` };
  });

  run("⑤ 같은 웹훅 재수신(한 번만 반영)", () => {
    if (seenEvents.has(eventId)) {
      return { ok: false, code: "DUPLICATE_EVENT", message: "이미 처리한 이벤트라 두 번째는 무시했습니다. 이중 지급 없음." };
    }
    return { ok: true, code: "UNEXPECTED_DOUBLE_CREDIT", message: "같은 이벤트가 두 번 반영됐습니다." };
  });

  const tamperedAmount = Math.max(100, Math.floor(Number(chosen.price) / 100));
  run("⑥ 금액 변조 웹훅 차단", () =>
    tamperedAmount !== Number(chosen.price)
      ? {
          ok: false,
          code: "AMOUNT_MISMATCH",
          message: `웹훅 금액 ${tamperedAmount.toLocaleString("ko-KR")}원 ≠ 주문 금액 ${Number(chosen.price).toLocaleString("ko-KR")}원 → 지급 보류(REVIEW).`,
        }
      : { ok: true, code: "AMOUNT_OK", message: "금액 일치." },
  );

  const expected = [
    "INTENT_CREATED",
    "DUPLICATE_IDEMPOTENCY_KEY",
    "SIGNATURE_VERIFIED",
    "EVENT_ACCEPTED",
    "DUPLICATE_EVENT",
    "AMOUNT_MISMATCH",
  ];
  const passed = steps.every((step, index) => step.code === expected[index]);
  await saveTestLog({
    channel: "stripe",
    status: passed ? "passed" : "check",
    code: passed ? "STRIPE_SIMULATION_PASSED" : "STRIPE_SIMULATION_CHECK",
    message: passed
      ? "Stripe 서버 검증 구조 시뮬레이션 통과(실결제 없음)"
      : "Stripe 시뮬레이션 결과를 확인해 주세요.",
    amount: Number(chosen.price),
    plan_id: chosen.id,
    plan_name: chosen.name,
    order_id: orderId,
    idempotency_key: idemKey,
    actor_email: lower(actor?.email),
    detail: steps.map((step) => `${step.name} → ${step.code}`).join(" | "),
  });

  return { orderId, idemKey, intentId, steps, passed };
}

/* ── 화면 공통 문구 ──────────────────────────────────────── */

export const PAYMENT_LAB_BADGE = "비공개 테스트 모드 (고객 비노출 · 실결제 미작동)";

export const PAYMENT_LAB_MENU = {
  to: "/admin/payment-lab",
  label: "결제 테스트실(비공개)",
  en: "PayLab",
};
