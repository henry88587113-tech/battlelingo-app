import { createContext, useContext } from "react";

// GamePlayer 가 제공하는 튜토리얼 손잡이 — GameHud 의 [?] 버튼이 이걸 읽는다.
// 값: { hasTutorial, openTutorial(), helpLabel } | null (게임 밖에서 GameHud 를 쓸 때)
export const TutorialContext = createContext(null);

export function useTutorial() {
  return useContext(TutorialContext);
}
