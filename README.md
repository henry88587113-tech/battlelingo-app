# 배틀링고 (BattleLingo) — GitHub + Firebase 독립 배포판

`battlelingo.com`(Base44)의 최신 소스(v43.3, 2026-12-10 export)를 **읽기 전용**으로 가져와
Base44 런타임 없이 동작하도록 옮긴 정적 웹앱입니다. 디자인·메뉴·8종 게임·매치룸·
토너먼트·마이페이지 명예 등록증·관리자 페이지를 원본 그대로 유지했습니다.

- 라이브: https://henry88587113-tech.github.io/battlelingo-app/
- 데이터: Firebase 새 프로젝트 `battlelingo-app-gh` (Spark, asia-northeast3 Firestore)
  — 운영 배틀링고(`battlelingo-7f5e1` / `battle-lingo-v5`)와 완전히 분리되어 있습니다.

## 원본을 건드리지 않았습니다

소스는 Base44 API `coding/export-to-zip`(읽기 전용 GET)로만 내려받았고,
`battlelingo.com` 앱·운영 DB·12/19 리허설 데이터에는 어떤 쓰기도 하지 않았습니다.

## 이식 방식

| Base44 | 이 배포판 |
| --- | --- |
| `@base44/sdk` (entities/auth) | `src/api/localClient.js` — Firestore 어댑터(+localStorage 폴백) |
| `createServerFn` (TanStack Start 서버) | `src/local/start-shim.jsx` — 같은 핸들러를 브라우저에서 실행 |
| Firebase RTDB `battle-lingo-v5/arenaV5` | `src/lib/firebase.js` — Firestore 문서(`_rt`) 기반 실시간 다리 |
| Base44 파일 업로드 | 이미지 축소 후 data URL 저장 |
| 메일 OTP / 소셜 로그인 | 정적 배포용 이메일·비밀번호 가입/로그인 (Firebase Auth 연결 시 Google 로그인) |
| `base44:runtime` secrets | `src/config/firebase.js`의 공개 웹 설정 |

## 개발

```bash
node ./node_modules/vite/bin/vite.js build       # 기본 base=/battlelingo-app/
VITE_BASE=/ node ./node_modules/vite/bin/vite.js build --outDir dist-local   # 로컬 확인
python3 scripts/serve.py 8098 dist-local          # SPA fallback 정적 서버
bash scripts/deploy-gh-pages.sh                   # gh-pages 배포
```

## 운영진 체험 계정

- `admin@battlelingo.app` / `BattleLingo!2026` (첫 가동 시 자동 생성, 관리자 권한)
- 소유자 이메일(`henry88587113@gmail.com`)로 가입하면 자동으로 관리자 권한을 받습니다.
