import { createFileRoute } from "@tanstack/react-router";
import AdminMemberHistory from "@/components/admin/AdminMemberHistory";

export const Route = createFileRoute("/_authed/admin/member-history")({
  head: () => ({ meta: [{ title: "회원 게임이력 · 관리자 모드" }] }),
  component: AdminMemberHistory,
});
