// Shown to whoever is still inside when the room disappears underneath them.
export default function RoomClosedNotice({ text = "방장이 나가 방이 삭제되었습니다 · 대기실로 이동합니다" }) {
  return (
    <div className="rounded-xl border border-amber-400/40 bg-amber-400/10 px-4 py-3 text-center text-xs font-medium text-amber-100">
      {text}
    </div>
  );
}