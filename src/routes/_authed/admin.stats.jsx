import { createFileRoute } from "@tanstack/react-router";
import AdminStats from "@/components/admin/AdminStats";

export const Route = createFileRoute("/_authed/admin/stats")({
  head: () => ({ meta: [{ title: "마케팅 통계 · 관리자 모드" }] }),
  component: AdminStats,
});