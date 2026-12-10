import { createFileRoute } from "@tanstack/react-router";
import PaymentTestResult from "@/components/admin/PaymentTestResult";

// 토스페이먼츠 테스트 결제창이 성공/실패 후 돌아오는 화면(관리자 전용).
export const Route = createFileRoute("/_authed/admin/payment-lab-result")({
  validateSearch: (search) => ({
    result: String(search?.result || ""),
    paymentKey: String(search?.paymentKey || ""),
    orderId: String(search?.orderId || ""),
    amount: String(search?.amount ?? ""),
    paymentType: String(search?.paymentType || ""),
    code: String(search?.code || ""),
    message: String(search?.message || ""),
  }),
  head: () => ({
    meta: [
      { title: "결제 테스트 결과 · 관리자 모드" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: PaymentTestResultPage,
});

function PaymentTestResultPage() {
  const search = Route.useSearch();
  return <PaymentTestResult search={search} />;
}
