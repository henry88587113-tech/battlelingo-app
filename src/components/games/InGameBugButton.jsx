/**
 * 게임 화면 안의 🐛 신고 버튼.
 *  · 게임 중에는 우하단 플로팅 🐛(미니맵을 가림)을 숨기므로, 화면 위쪽 HUD 줄에서 바로 신고한다.
 *  · 누르면 전역 버그 신고 창(errorReporter 의 window.__blBugOpen)이 열린다.
 */
export default function InGameBugButton({ ko = true, className = "" }) {
  const label = ko ? "신고" : "Report";
  return (
    <button
      type="button"
      data-testid="ingame-bug-report"
      title={ko ? "문제가 있으면 알려 주세요" : "Report a problem"}
      onClick={() => {
        try {
          window.__blBugOpen?.();
        } catch {
          /* 신고 창을 못 열어도 게임은 계속된다 */
        }
      }}
      className={`inline-flex items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1.5 text-[11px] text-slate-300 transition hover:border-rose-400/45 hover:text-rose-100 ${className}`}
    >
      🐛 {label}
    </button>
  );
}
