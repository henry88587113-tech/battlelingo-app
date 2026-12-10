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

## 앱 설치 · 알림

**앱 설치(PWA)** — 홈 상단의 `📲 배틀링고를 앱으로 설치` 카드, 모바일 헤더의 `📲 앱 설치`, 사이드바 하단 `앱 설치` 세 곳에서 시작합니다.
안드로이드 크롬·PC 크롬/엣지에서는 브라우저의 설치 창이 바로 뜨고(`beforeinstallprompt`), 아이폰 사파리처럼 설치 창이 없는 환경에서는
`공유(□↑) → 홈 화면에 추가` / `⋮ → 앱 설치` 안내 모달이 뜹니다. 이미 설치된 상태에서는 버튼이 사라집니다.

**알림** — 공지 종(🔔) 드롭다운과 마이페이지의 같은 설정을 씁니다.

| 설정 | 동작 |
| --- | --- |
| 새 공지사항 알림 | 관리자가 공지를 올리면 OS 알림 + 인앱 알림(`Announcement` 실시간 구독) |
| 대회 시작 시간 알림 | `Tournament.starts_at` 20초 폴링, 고른 시점(30분 전·10분 전·시작 정각, 다중 선택)에 알림 |
| 지금 테스트 알림 울리기 | 권한 요청 → 실제 `showNotification` 호출(권한이 막히면 앱 안 알림으로 미리보기) |
| 최근 알림 | 이 기기에서 울린 알림 기록(최대 8건) |

중복 방지는 `knownNotices`(공지 id)와 `tour:{대회id}:{시점}` 마커를 localStorage 에 남기는 방식입니다.
관리자는 **공지사항 관리**·**컨트롤 타워**의 `🔔 공지/대회 푸시 발송`으로 `PushBroadcast` 를 기록하고,
앱을 열어 둔 구독 기기가 즉시 알림을 띄웁니다. 구독 기기는 `PushToken`, 발송 기록은 `PushBroadcast` 컬렉션에 남습니다.

> 무료 Spark 플랜에는 앱이 **완전히 꺼진** 기기로 보내는 FCM 발송 서버(Cloud Functions)가 없습니다.
> 지금 알림은 앱·탭을 열어 둔 기기에 뜨고, FCM 토큰(VAPID)은 저장해 두므로 발송 서버를 붙이면 그대로 이어집니다.

## 운영진 체험 계정

- `admin@battlelingo.app` / `BattleLingo!2026` (첫 가동 시 자동 생성, 관리자 권한)
- 소유자 이메일(`henry88587113@gmail.com`)로 가입하면 자동으로 관리자 권한을 받습니다.
