import { createFileRoute } from "@tanstack/react-router";
import AdminBroadcast from "@/components/admin/AdminBroadcast";

export const Route = createFileRoute("/_authed/admin/broadcast")({
  head: () => ({ meta: [{ title: "방송 제어 · 관리자 모드" }] }),
  component: AdminBroadcast,
});