/**
 * start-shim.jsx — @tanstack/react-start 대체 모듈(정적 SPA 배포판).
 *
 * Base44 앱은 서버 함수(createServerFn)를 TanStack Start 의 서버에서 실행한다.
 * GitHub Pages 처럼 서버가 없는 정적 배포에서는 같은 함수를 브라우저에서 그대로 실행한다.
 *   - createServerFn({method}).middleware([...]).validator(z).handler(fn)  →  호출 가능한 async 함수
 *   - createMiddleware({type}).client(...).server(...)                    →  미들웨어 기술자
 *   - createStart(cb)                                                     →  전역 미들웨어 등록
 * 핸들러가 받는 context.getBase44() 는 로컬 Base44 클라이언트다.
 */
import { createLocalClient } from "@/api/localClient";

let startConfig = { requestMiddleware: [], functionMiddleware: [] };

export function createStart(configure) {
  const config = typeof configure === "function" ? configure() : configure || {};
  startConfig = {
    requestMiddleware: config.requestMiddleware || [],
    functionMiddleware: config.functionMiddleware || [],
  };
  return { options: config };
}

export function createMiddleware(options = {}) {
  const middleware = {
    __type: options.type || "function",
    options,
    serverFn: null,
    clientFn: null,
    client(fn) {
      middleware.clientFn = fn;
      return middleware;
    },
    server(fn) {
      middleware.serverFn = fn;
      return middleware;
    },
    middleware(list) {
      middleware.middlewares = list;
      return middleware;
    },
  };
  return middleware;
}

function currentRequest() {
  let token = null;
  try {
    token = JSON.parse(localStorage.getItem("bl.session.v1") || "null")?.token || null;
  } catch {
    token = null;
  }
  const headers = new Headers();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  return new Request(typeof window === "undefined" ? "http://localhost/" : window.location.href, { headers });
}

async function runChain(list, index, context, data, handler) {
  if (index >= list.length) return handler({ context, data });
  const middleware = list[index];
  let advanced = false;
  const next = (options = {}) => {
    advanced = true;
    return runChain(list, index + 1, { ...context, ...(options?.context || {}) }, data, handler);
  };
  const serverFn = middleware?.serverFn;
  if (typeof serverFn !== "function") return next();
  // 미들웨어가 next() 를 부르지 않고 직접 응답을 돌려준 경우(예: 401 Response) 그대로 전달한다.
  return serverFn({ context, data, next, request: currentRequest() });
}

function normalizeData(schema, data) {
  if (!schema) return data;
  if (typeof schema === "function" && !schema.parse) return schema(data);
  if (typeof schema.parse === "function") return schema.parse(data);
  if (typeof schema.parseAsync === "function") return schema.parseAsync(data);
  return data;
}

// 2026-12-21 KHUN92: 어떤 서버 함수든 Promise 가 영원히 붙잡히지 않게 상한을 둔다.
// (호출부에서 더 짧은 상한(저장 타임아웃)을 따로 씌울 수도 있다.)
// 2026-12-25(⚡ fastscore): 15초 → 20초. 호출부 adaptiveTimeoutMs 상한(14초)보다 반드시
// 길어야 안쪽 submitScore 타임아웃·재시도가 먼저 일관되게 동작한다(예전엔 15초가 먼저 끊어 라벨 불일치).
const SERVER_FN_TIMEOUT_MS = 20000;

function withServerTimeout(promise, ms, label) {
  let timer = null;
  const guard = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const error = new Error(`${label} 응답 시간 초과 (${Math.round(ms / 1000)}초)`);
      error.code = "timeout";
      error.status = 504;
      error.isTimeout = true;
      reject(error);
    }, ms);
  });
  return Promise.race([Promise.resolve(promise), guard]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

export function createServerFn(_options = {}) {
  const builder = { middlewares: [], validator: null, handler: null };

  const api = {
    middleware(list) {
      builder.middlewares = [...builder.middlewares, ...(list || [])];
      return api;
    },
    validator(schema) {
      builder.validator = schema;
      return api;
    },
    inputValidator(schema) {
      builder.validator = schema;
      return api;
    },
    handler(fn) {
      builder.handler = fn;
      const callable = async (args = {}) => {
        const data = normalizeData(builder.validator, args?.data);
        const base44 = createLocalClient();
        const context = { getBase44: () => base44 };
        const chain = [...startConfig.functionMiddleware, ...builder.middlewares];
        return withServerTimeout(runChain(chain, 0, context, data, builder.handler), SERVER_FN_TIMEOUT_MS, "서버 함수");
      };
      callable.__isServerFn = true;
      return callable;
    },
  };
  return api;
}

// 사용하지 않는 Start API의 안전한 대체제.
export function createServerOnlyFn(fn) {
  return fn;
}
export function createClientOnlyFn(fn) {
  return fn;
}
export function createIsomorphicFn() {
  const api = {
    client: (fn) => {
      api.__fn = fn;
      return api;
    },
    server: () => api,
  };
  return api;
}
