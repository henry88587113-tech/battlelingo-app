import { createFileRoute } from "@tanstack/react-router";
import AdminMembers from "@/components/admin/AdminMembers";

export const Route = createFileRoute("/_authed/admin/members")({
  head: () => ({ meta: [{ title: "회원관리 · 관리자 모드" }] }),
  component: AdminMembers,
});