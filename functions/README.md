# 결제 검증 서버 템플릿 (배포 전)

`paymentVerify.js` 는 **정적(GitHub Pages) 배포판에서 실행되지 않습니다.** 결제 승인(confirm)과
Stripe 비밀키 서명 검증은 브라우저에서 할 수 없어서, Firebase Functions(Blaze)로 올릴 때 쓸 코드와
계약을 미리 맞춰 둔 파일입니다. 앱의 결제 테스트실(`/admin/payment-lab`, 관리자 전용)은 이 계약을
화면에 그대로 보여 주고, 정적 배포판에서는 결제창 호출·리다이렉트 결과 수신·멱등/금액 검증 시뮬레이션까지만
실행합니다.

## 엔드포인트 계약

| 단계 | 엔드포인트 | 하는 일 | 막는 것 |
| --- | --- | --- | --- |
| 1 | `POST /tossConfirm` | `paymentKey·orderId·amount` 로 토스 승인 API 호출 | 주문 금액과 다른 amount, 같은 멱등키 재승인 |
| 2 | `POST /createStripeIntent` | 서버 금액표로 PaymentIntent 생성 | 클라이언트 amount 변조, 같은 주문 이중 생성 |
| 3 | `POST /stripeWebhook` | Stripe 서명 검증 후 `payment_intent.succeeded` 처리 | 서명 위조, 같은 이벤트 중복 지급, 금액·통화 불일치 |

세 엔드포인트 모두 `Authorization: Bearer <Firebase ID token>` 을 요구하고, Firestore `User.role === "admin"`
인 계정만 통과시킵니다(웹훅은 Stripe 서명으로 인증).

## 배포 절차 (실서비스 전 별도 승인 필요)

```bash
cd functions
npm init -y
npm i firebase-admin firebase-functions stripe

firebase functions:secrets:set TOSS_SECRET_KEY        # test_sk_… (테스트) — 라이브 키는 대표 승인 후에만
firebase functions:secrets:set STRIPE_SECRET_KEY      # sk_test_…
firebase functions:secrets:set STRIPE_WEBHOOK_SECRET  # whsec_…
firebase deploy --only functions:paymentVerify
```

Blaze(종량제)로 올리면 호출당 과금이 생깁니다. 결제 테스트는 하루 수십 건 수준이라 비용은 거의 0원이지만,
배포 전에 예산 알림을 확인해 주세요.

## Firestore 보안 규칙 권장안

```js
match /PaymentTestOrder/{doc} {
  allow read, write: if request.auth != null
    && get(/databases/$(database)/documents/User/$(request.auth.uid)).data.role == "admin";
}
match /PaymentTestLog/{doc} {
  allow read, create: if request.auth != null
    && get(/databases/$(database)/documents/User/$(request.auth.uid)).data.role == "admin";
  allow update, delete: if false;
}
```

지금 정적 배포판은 익명 인증으로 Firestore 에 쓰기 때문에, 위 규칙을 그대로 켜면 결제 테스트실의 로그
저장이 막힙니다. 규칙을 강화할 때는 관리자 로그인 토큰을 쓰도록 앱의 저장 계층(`src/api/localClient.js`)을
함께 바꿔야 합니다.

## 키 종류

- 토스페이먼츠: `test_ck_…`(결제창 클라이언트 키), `test_sk_…`(승인용 시크릿 — 서버만)
- Stripe: `pk_test_…`(브라우저), `sk_test_…`(서버만)
- `live_…`, `sk_live_…`, `pk_live_…` 는 코드·저장소·클라이언트 어디에도 넣지 않습니다.
