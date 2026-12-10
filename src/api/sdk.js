// @base44/sdk 대체 모듈. 정적(독립) 배포판에서 Base44 클라이언트 대신 로컬 클라이언트를 돌려준다.
import { createLocalClient } from "@/api/localClient";

export function createClient(_config) {
  return createLocalClient();
}

// 서버 함수 미들웨어가 쓰는 API. 요청 헤더의 토큰은 이 배포판에서 세션 저장소와 같다.
export function createClientFromRequest(_request) {
  return createLocalClient();
}

export function getAccessToken() {
  try {
    return JSON.parse(localStorage.getItem("bl.session.v1") || "null")?.token || null;
  } catch {
    return null;
  }
}

export default { createClient, createClientFromRequest, getAccessToken };
