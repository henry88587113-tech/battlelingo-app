import { createFileRoute } from "@tanstack/react-router";
import AdminQuestions from "@/components/admin/AdminQuestions";

export const Route = createFileRoute("/_authed/admin/questions")({
  head: () => ({ meta: [{ title: "문제 은행 · 관리자 모드" }] }),
  component: AdminQuestions,
});