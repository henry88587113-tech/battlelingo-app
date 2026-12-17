import { useEffect } from "react";

/**
 * 게임 화면(미로·조이스틱·미니맵)에서는 우하단 플로팅 위젯(💬 AI·🐛 버그 신고)을 숨긴다.
 * (2026-12-17 테스크 #6 — 플로팅 버튼이 미니맵과 조작 버튼을 가리고, 서로 같은 자리에 겹쳤다.)
 *  · GamePlayer(8종 게임)와 EscapeArena(방탈출)가 켜고, 화면을 떠날 때 끈다.
 *  · 여러 곳이 동시에 켤 수 있어 개수로 센다.
 *  · 숨기는 것은 화면 표시뿐이고, 신고는 화면 안의 🐛 신고 버튼(window.__blBugOpen)으로 그대로 된다.
 */
let holders = 0;

export function useGameplayMode(active = true) {
  useEffect(() => {
    if (!active || typeof document === "undefined") return undefined;
    holders += 1;
    document.body.classList.add("bl-gameplay");
    return () => {
      holders = Math.max(0, holders - 1);
      if (!holders) document.body.classList.remove("bl-gameplay");
    };
  }, [active]);
}

export default useGameplayMode;
