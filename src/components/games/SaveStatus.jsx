import { createContext, useContext } from "react";

// saving: 결과 저장이 진행 중인지
// matchFlow: 대회/릴레이 방처럼 "게임 결과 화면"이 곧바로 다음 라운드로 자동 전환되는
//            상황의 안내 문구 { message }. 있으면 GameResult 는 [다시 하기]/[나가기] 를 숨긴다.
const SaveStatusContext = createContext({ saving: false, matchFlow: null });

export default function SaveStatusProvider({ saving, matchFlow = null, children }) {
  return <SaveStatusContext.Provider value={{ saving, matchFlow }}>{children}</SaveStatusContext.Provider>;
}

export function useSaveStatus() {
  return useContext(SaveStatusContext);
}
