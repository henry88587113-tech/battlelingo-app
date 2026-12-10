import { createFileRoute } from "@tanstack/react-router";
import AdminRooms from "@/components/admin/AdminRooms";

export const Route = createFileRoute("/_authed/admin/rooms")({
  head: () => ({ meta: [{ title: "매치룸 관제 · 관리자 모드" }] }),
  component: AdminRooms,
});