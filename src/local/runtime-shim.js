// base44:runtime 대체 모듈. 운영 서버의 비밀값 저장소 대신 브라우저에서는 아무 값도 돌려주지 않는다.
import { FIREBASE_CONFIG } from "@/config/firebase";

const VALUES = {
  GOOGLE_API_KEY: FIREBASE_CONFIG.apiKey || "",
};

export const secrets = {
  get(key) {
    return VALUES[key] ?? "";
  },
  reduce(fn, initial) {
    return Object.values(VALUES).reduce(fn, initial);
  },
};

export default { secrets };
