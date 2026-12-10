import { createFileRoute } from "@tanstack/react-router";
import PaymentTestLab from "@/components/admin/PaymentTestLab";

// 🔒 본사 관리자 전용 결제 테스트실. 사이드바·일반 화면에는 링크를 노출하지 않는다.
// 관리자 모드 안에서만 탭으로 보이고, 관리자가 아니면 화면 자체가 차단된다.
export const Route = createFileRoute("/_authed/admin/payment-lab")({
  head: () => ({
    meta: [
      { title: "결제 테스트실(비공개) · 관리자 모드" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: PaymentTestLab,
});
