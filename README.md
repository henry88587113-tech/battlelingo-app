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

## 👩‍🏫 교사 문제 올리기 (내 문제로 게임·방탈출 출제)

선생님이 쓰던 문제를 그대로 올려 우리 반 학생들이 그 문제로 플레이하게 합니다.

- 화면: `/teacher-bank` (사이드바 **교사 문제 올리기**, 방탈출 입구 카드, 한국어 배틀 상단 배너)
- 올리는 방법 — ① 복사 붙여넣기 ② 엑셀(.xlsx)/CSV 파일 ③ 한 문항씩
  - `문제 | 정답 | 오답1 | 오답2 | 오답3` → 🔒 4지선다, `단어 | 뜻` 두 칸 → ⌨️ 타이핑
  - 구분자(탭·쉼표·`|`·세미콜론)와 머리글(`문제/정답/오답`)은 자동 인식, 따옴표 안의 쉼표도 안전
  - 엑셀은 라이브러리 없이 브라우저에서 직접 읽습니다(`src/lib/spreadsheet.js`, DecompressionStream). 한국 엑셀 기본 저장(CP949) CSV도 읽습니다.
- 저장: 세트 이름·과목·6자리 코드 → Firestore `TeacherSet`(`battlelingo-app-gh`) + 이 브라우저 `localStorage`
- 출제
  - 학습게임: `/korean-battle/{fill-blank|typing|sentence-order}?set=코드` — 게임 화면 위 **문제 출처**에서 세트 선택 또는 코드 입력
  - 방탈출: `/escape?set=코드` — 방 만들기의 **내 교사 문제 세트**에서 고르면 문 25개를 교사 문항으로 순환 출제
  - 예선 기록전: 만든 시점의 25문을 대회 레코드(`EscapeEvent.teacher_questions`)에 저장 → 세트를 지워도 출제 유지

검증: `node qa-gate/gate.mjs`(6번 교사 문제 파서·변환) · `node scripts/teacher-bank-live.mjs`(업로드→게임→방탈출→정리 라이브 검증, `scripts/fixtures/teacher-sample.xlsx` 사용)

## ❓ 사용법 가이드 팝업 (교사·원장·운영진)

모르는 화면에서 바로 순서를 볼 수 있게, 화면마다 **[❓ 사용법]** 버튼을 두고 팝업으로 3~6단계를 보여 줍니다.
팝업 아래 **[📋 문구 복사]** 를 누르면 학생·참가자·기관에 카톡으로 그대로 보낼 안내문이 복사됩니다(지금 주소로 링크가 만들어진다).

- 내용: `src/lib/usageGuides.js` — 화면별 `steps` · `tip` · `kakao` · 경로→안내 매핑(`guideIdForPath`, `hasPageGuide`)
- 화면: `src/components/help/UsageGuide.jsx` — `UsageGuideButton` / `UsageGuideDialog`
  (자동번역이 한글을 건드리지 않게 `translate="no" data-no-i18n`, 카드의 `backdrop-filter`에 팝업이 갇히지 않게 `document.body` 포털)
- 붙인 곳: `/teacher-bank` · `/escape`(+`/escape/manage` 는 주최자용으로 자동 전환) · `/rental` · `/admin`(탭별 8종) · 그 밖의 화면은 헤더의 ❓(전체 사용법)
- 가이드 추가: `USAGE_GUIDES` 에 항목을 넣고 `ROUTE_GUIDES`(또는 화면에서 `guideId`)로 연결하면 끝. 새 문구는 초등학생이 읽어도 알아듣게 3~5단계로 씁니다.
- 검증: `scripts/verify-usage-guide.mjs`(브라우저로 버튼→팝업→복사→닫기), `scripts/verify-guide-switch.mjs`(탭별 안내 전환)

## 운영진 체험 계정

- `<운영진 이메일>` / `<운영진 비밀번호>` (첫 가동 시 자동 생성, 관리자 권한 — 값은 `VITE_DEMO_ADMIN_EMAIL`·`VITE_DEMO_ADMIN_PASSWORD` 환경변수로 설정)
- 소유자 이메일(`henry88587113@gmail.com`)로 가입하면 자동으로 관리자 권한을 받습니다.
