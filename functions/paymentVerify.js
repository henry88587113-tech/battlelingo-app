/**
 * functions/paymentVerify.js — 결제 서버 검증 템플릿 (배포 전 · 코드만 준비)
 *
 * 이 파일은 GitHub Pages 정적 배포판에서 실행되지 않습니다. 결제 승인(confirm)과
 * Stripe 비밀키 서명 검증은 브라우저에서 할 수 없어, Firebase Functions(Blaze)로
 * 올릴 때 그대로 쓰도록 계약과 코드를 맞춰 둔 템플릿입니다.
 *
 * 절대 원칙
 *  - 라이브 키를 코드·저장소·클라이언트에 넣지 않는다. 키는 Functions 환경변수로만 둔다.
 *  - 금액은 항상 서버의 PLAN_TABLE 에서 다시 계산한다. 클라이언트가 보낸 amount 는 참고값일 뿐이다.
 *  - 승인·지급은 멱등하게 처리한다(같은 멱등키·같은 이벤트 id 는 한 번만).
 *
 * 배포 예시
 *   firebase functions:secrets:set TOSS_SECRET_KEY        # test_sk_… (테스트) / live_sk_… (실서비스, 별도 승인 후)
 *   firebase functions:secrets:set STRIPE_SECRET_KEY      # sk_test_… (테스트) / sk_live_… (실서비스, 별도 승인 후)
 *   firebase functions:secrets:set STRIPE_WEBHOOK_SECRET  # whsec_…
 *   firebase deploy --only functions:paymentVerify
 *
 * 필요한 패키지(functions/package.json)
 *   firebase-admin, firebase-functions, stripe
 */
import { onRequest } from "firebase-functions/v2/https";
import { defineSecret } from "firebase-functions/params";
import { initializeApp } from "firebase-admin/app";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import Stripe from "stripe";

initializeApp();
const db = getFirestore();

const TOSS_SECRET_KEY = defineSecret("TOSS_SECRET_KEY");
const STRIPE_SECRET_KEY = defineSecret("STRIPE_SECRET_KEY");
const STRIPE_WEBHOOK_SECRET = defineSecret("STRIPE_WEBHOOK_SECRET");

/* ── 서버가 정하는 금액표 (클라이언트 값을 믿지 않는다) ───────────── */
const PLAN_TABLE = {
  single: { name: "1회 대여권", amount: 29000, currency: "KRW" },
  monthly: { name: "강사·학원 월정액", amount: 49000, currency: "KRW" },
  pro: { name: "학교·학원 프로", amount: 199000, currency: "KRW" },
};

const json = (res, status, body) => res.status(status).json(body);

async function requireAdmin(req) {
  const header = req.get("authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) return { ok: false, reason: "NO_TOKEN" };
  const { getAuth } = await import("firebase-admin/auth");
  const decoded = await getAuth().verifyIdToken(token);
  const snap = await db.collection("User").where("email", "==", String(decoded.email || "").toLowerCase()).limit(1).get();
  const role = snap.empty ? "" : snap.docs[0].data().role;
  if (role !== "admin") return { ok: false, reason: "NOT_ADMIN" };
  return { ok: true, email: decoded.email };
}

/* ── 1) 토스페이먼츠 승인 ─────────────────────────────────────── */

export const tossConfirm = onRequest({ secrets: [TOSS_SECRET_KEY], cors: true }, async (req, res) => {
  if (req.method !== "POST") return json(res, 405, { ok: false, code: "METHOD_NOT_ALLOWED" });
  const gate = await requireAdmin(req).catch(() => ({ ok: false, reason: "AUTH_FAILED" }));
  if (!gate.ok) return json(res, 403, { ok: false, code: gate.reason });

  const { paymentKey, orderId, amount } = req.body || {};
  if (!paymentKey || !orderId || amount === undefined) {
    return json(res, 400, { ok: false, code: "MISSING_PARAMS" });
  }

  // 주문은 결제창을 열기 전에 서버가 만들어 둔 기록이다(금액 변조 검증의 기준).
  const orderRef = db.collection("PaymentTestOrder").doc(String(orderId));
  const orderSnap = await orderRef.get();
  if (!orderSnap.exists) return json(res, 404, { ok: false, code: "ORDER_NOT_FOUND" });
  const order = orderSnap.data();

  if (Number(amount) !== Number(order.amount)) {
    await orderRef.set({ status: "blocked", blocked_reason: "AMOUNT_MISMATCH", updated_date: new Date().toISOString() }, { merge: true });
    return json(res, 400, { ok: false, code: "AMOUNT_MISMATCH", message: "요청 금액이 주문 금액과 다릅니다." });
  }

  // 멱등: 같은 주문이 이미 승인됐으면 다시 승인하지 않는다.
  const seenKey = String(order.idempotency_key || "");
  if ((order.captured_idempotency_keys || []).includes(seenKey)) {
    return json(res, 409, { ok: false, code: "DUPLICATE_IDEMPOTENCY_KEY" });
  }

  const basic = Buffer.from(`${TOSS_SECRET_KEY.value()}:`).toString("base64");
  const tossRes = await fetch("https://api.tosspayments.com/v1/payments/confirm", {
    method: "POST",
    headers: { Authorization: `Basic ${basic}`, "Content-Type": "application/json" },
    body: JSON.stringify({ paymentKey, orderId, amount: Number(amount) }),
  });
  const tossBody = await tossRes.json();

  if (!tossRes.ok) {
    await orderRef.set({ status: "failed", failure_code: tossBody.code || "TOSS_CONFIRM_FAILED" }, { merge: true });
    return json(res, 502, { ok: false, code: tossBody.code || "TOSS_CONFIRM_FAILED", message: tossBody.message || "" });
  }

  await orderRef.set(
    {
      status: "paid",
      payment_key: paymentKey,
      captured_idempotency_keys: FieldValue.arrayUnion(seenKey),
      captured_amount: Number(amount),
      paid_at: new Date().toISOString(),
    },
    { merge: true },
  );
  await db.collection("PaymentTestLog").add({
    mode: "test",
    channel: "toss",
    status: "captured",
    code: "TOSS_CONFIRMED",
    message: "서버 승인 완료",
    amount: Number(amount),
    order_id: orderId,
    created_date: new Date().toISOString(),
  });
  return json(res, 200, { ok: true, code: "TOSS_CONFIRMED", paymentKey });
});

/* ── 2) Stripe PaymentIntent 생성 ────────────────────────────── */

export const createStripeIntent = onRequest({ secrets: [STRIPE_SECRET_KEY], cors: true }, async (req, res) => {
  if (req.method !== "POST") return json(res, 405, { ok: false, code: "METHOD_NOT_ALLOWED" });
  const gate = await requireAdmin(req).catch(() => ({ ok: false, reason: "AUTH_FAILED" }));
  if (!gate.ok) return json(res, 403, { ok: false, code: gate.reason });

  const { planId, orderId, amount } = req.body || {};
  const plan = PLAN_TABLE[String(planId || "")];
  if (!plan) return json(res, 400, { ok: false, code: "UNKNOWN_PLAN" });
  if (amount !== undefined && Number(amount) !== plan.amount) {
    return json(res, 400, { ok: false, code: "AMOUNT_MISMATCH" });
  }

  const stripe = new Stripe(STRIPE_SECRET_KEY.value(), { apiVersion: "2024-06-20" });
  const intent = await stripe.paymentIntents.create(
    {
      amount: plan.amount,
      currency: plan.currency.toLowerCase(),
      metadata: { orderId: String(orderId || ""), planId: plan.name, mode: "test" },
      automatic_payment_methods: { enabled: true },
    },
    // 같은 주문의 재요청은 같은 멱등키로 보내 Stripe 가 이중 생성을 막는다.
    { idempotencyKey: `intent:${orderId}` },
  );

  await db.collection("PaymentTestOrder").doc(String(orderId)).set(
    { order_id: String(orderId), plan_id: String(planId), amount: plan.amount, currency: plan.currency, mode: "test", channel: "stripe", status: "intent_created", stripe_intent_id: intent.id, updated_date: new Date().toISOString() },
    { merge: true },
  );
  return json(res, 200, { ok: true, clientSecret: intent.client_secret, intentId: intent.id });
});

/* ── 3) Stripe Webhook (서명 검증 + 금액 재검증 + 이벤트 중복 방지) ── */

export const stripeWebhook = onRequest({ secrets: [STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET] }, async (req, res) => {
  if (req.method !== "POST") return json(res, 405, { ok: false });
  const stripe = new Stripe(STRIPE_SECRET_KEY.value(), { apiVersion: "2024-06-20" });

  let event;
  try {
    event = stripe.webhooks.constructEvent(req.rawBody, req.get("stripe-signature"), STRIPE_WEBHOOK_SECRET.value());
  } catch (error) {
    return json(res, 400, { ok: false, code: "SIGNATURE_INVALID", message: error.message });
  }

  if (event.type !== "payment_intent.succeeded") return json(res, 200, { ok: true, ignored: event.type });

  const intent = event.data.object;
  const orderId = intent.metadata?.orderId || "";
  const orderRef = db.collection("PaymentTestOrder").doc(orderId);
  const orderSnap = await orderRef.get();
  if (!orderSnap.exists) return json(res, 200, { ok: false, code: "ORDER_NOT_FOUND" });
  const order = orderSnap.data();

  // 같은 이벤트가 두 번 와도 지급은 한 번만.
  if ((order.processed_event_ids || []).includes(event.id)) {
    return json(res, 200, { ok: true, code: "DUPLICATE_EVENT" });
  }

  if (Number(intent.amount) !== Number(order.amount) || String(intent.currency).toUpperCase() !== String(order.currency).toUpperCase()) {
    await orderRef.set({ status: "review", review_reason: "AMOUNT_MISMATCH", updated_date: new Date().toISOString() }, { merge: true });
    return json(res, 200, { ok: false, code: "AMOUNT_MISMATCH" });
  }

  await orderRef.set(
    { status: "paid", processed_event_ids: FieldValue.arrayUnion(event.id), paid_at: new Date().toISOString() },
    { merge: true },
  );
  return json(res, 200, { ok: true, code: "STRIPE_PAID" });
});
