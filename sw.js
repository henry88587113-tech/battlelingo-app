// 배틀링고 서비스워커 — 설치(PWA)와 알림을 한 워커가 맡는다.
//  · fetch: 캐시하지 않고 항상 최신 배포본을 그대로 통과시킨다(경기 중 옛 번들이 물리지 않게).
//  · notificationclick: 열려 있는 앱 탭이 있으면 그 탭을 알림의 주소로 옮겨 준다.
//  · push: 원격 웹 푸시(VAPID · younggo-voice-api /api/push)가 오면 앱이 완전히 꺼져 있어도 OS 알림을 띄운다.
// 2026-12-23 원격 웹 푸시(VAPID) 수신 + 앱 꺼진 상태 알림 — 워커 내용이 바뀌어 기존 설치 기기도 새 워커로 갱신된다.
// 2026-12-24 사용자 실시간 막힘(user_block) 신고 연동 — 앱이 아니라 오류수집기만 바뀌어도 설치 기기 SW 를 갱신한다.
// 2026-12-25 1:1·300명 오픈 예선→16강 — auto_approve 즉시 승인 / 오픈 파이프라인 라운드 자동 확정 / 300명 명단 60초 캐시
// 2026-12-25 마이페이지 맨 위 "내 경기 바로 입장" 히어로 + 단계 불빛 막대(진행 단계만 순서대로 불이 켜짐) / 탈락 안내
// 2026-12-25 12/25 2차 대회 버그 3건 수리 — 진출 red/blue↔team_a/b 이름 매핑 · 늦은점수 승자뒤집힘 진출팀 정정 ·
//            사람vs봇 조기정산 RTDB 합산 · 마이페이지 히어로 '16강 승리·8강 대기' + fresh 캐시 + 끝난 방 입장 차단 · 3:3 방탈출 배너 3:3 전용
// 2026-12-25 🛡️ 부정행위 일괄 차단 — 받아쓰기(ListeningDictation)·방탈출 타이핑(EscapeQuiz)에 typingGuard 적용 ·
//            paste/drop/dragover · beforeinput(inputType: insertFromPaste·insertFromDrop·insertReplacementText·insertFromYank) ·
//            음성 받아쓰기 버스트(조합 0.3초 내 8글자 포함) 차단 · autoComplete/autoCorrect/autoCapitalize/spellCheck 해제 ·
//            채점 중 readOnly 로 모바일 키보드 유지 + 다음 문제 재포커스
// 2026-12-25 ⚡ 라운드 종료 즉시 다음 라운드 자동 오픈(instant_next_round) — 직전 라운드 CONFIRMED 즉시
//            다음 라운드 경기 scheduled_at=now · 방 바로 개설(4강→결승+3·4위전) · 봇 vs 봇 즉시 정산 · 마이페이지 "곧 바로 시작!"
// 2026-12-25 🚨 IME 핫픽스(GTPXPC 2:2 대회 모바일 한글 자판 멈춤) — insertReplacementText beforeinput 무조건 차단 제거
//            (6글자+ 추가 교체만) · keydown 없는 모바일 한글 조합/2~4글자 단어 확정을 받아쓰기로 오판하던 누적 5글자 ·
//            비조합 2글자 차단 제거 → 한 이벤트 공백 제외 8글자+ 버스트만 차단 · 차단 시 입력창(DOM) 롤백 동기화
// 2026-12-25 imefix.2 "마침표없이 가자"(나이지리아팀 피드백) — 문장부호(. ? ! ,)는 무시하고 띄어쓰기만 엄격 채점
//            · 안내 문구(8개 언어) 갱신 · 더블스페이스 마침표(insertReplacementText) 음성 경고 오탐 회귀 테스트
// 2026-12-25 ⚡ fastscore — submitScore 직렬 8→4~5왕복(병렬 조회·단건 404 제거·중복 라이브 미러 제거·auth.me 단건 조회·tx 재시도 축소)
//            · 진행 쓰기 120ms→1,000ms + 문제 전환 즉시 · 진행 표시 가벼운 머지(publishPlayerLight) · GameScore(room_id)/MatchRoom(code) 조건 구독만
//            · rtdbSubscribe 스냅샷 재질의 제거 · 타임아웃 정합(안쪽 14초 < 바깥 20초)
// 2026-12-26 🎮 인터랙티브 튜토리얼(5게임) — 캐릭터+말풍선+스포트라이트+노란 화살표 · 처음 1번만 자동(bl.tutorial.v1.{game}) · [?] 다시보기
//            · 실시간 대회 방(liveMatch)·공식 예선에서는 자동 미표시 · 튜토리얼 보는 동안 게임 타이머 일시정지 · 8개 언어
// 2026-12-26 📅 AI 안내 도우미: 현재 한국 시각(Asia/Seoul) 날짜·요일 자동 반영 — "오늘 무슨 요일이야?" 로컬 즉답 + /api/tutor 지시문 [CURRENT TIME] 블록
// 2026-12-26 🃏 고스톱 UX P0 — 홈 가장 밝은 버튼은 [▶ 바로 한 판](마지막 언어·종목·난이도 localStorage 기억 · 공유하기는 조용한 보조) ·
//            듣기 음성 미지원/실패 시 "음성을 불러오지 못했어요 — 문장을 보고 풀어 주세요" + 문장 텍스트 폴백 ·
//            정답 순간 탁 붙는 애니메이션 + 점수 팝업(+10 · 연속 콤보) · 뜻(번역)은 답 고른 뒤 공개
// 2026-12-26 🛠️ 1:1·2:2 대회 결함 B1~B4 수리 — 결승 확정 뒤 champion·status=finished 누락(대진표 읽기 캐시) ·
//            2:2 3·4위전이 "4강 패자 없음 VOID"로 닫히던 경합 · 경기 확정 시 MatchRoom·match.confirm 감사로그 누락 ·
//            관리자 [삭제]가 하위 데이터(대진표·단계·명단·점수·감사로그·자동 공지)를 남기던 문제 ·
//            방 연결 쓰기 실패 시 고아 경기방 정리 · 삭제 도중 되살아난 하위 행 잔존 스위프 · 다음 방 연결 때 이전 고아 방 정리
// 2026-12-27 📊 live_activity 실사용·재방문 집계 — vid(익명 방문자 ID, localStorage bl_vid) · is_internal(운영진·테스트 계정·로봇,
//            ?internal=1 로 이 브라우저 기억 · ?internal=0 해제) · visit 문서에 returning(D1+ 재방문) 추가
// 2026-12-28 ⚡ 3초 즉시매칭 — 빠른 대전(대기열 arenaV5/quickmatch/<lang> 단일 리스너) · 3초 뒤 로컬 AI 라이벌(초급·중급·고수)
//            즉시 출발 · 실제 도전자 입장 시 원클릭 대결 전환 · AI 라이벌 배지(상대 카드·게임 화면·결과 화면) · 공식 랭킹·대회 제외
// 2026-12-28 🏆 대회 코스 프리셋(1종 단판·3종 미니·5종 풀 릴레이 · 「오늘의 대회」 카드 1개 · 스탬프 합산 · /course/$courseId)
//            + 👾 몬스터 단어 막기 · 🧹 싹 정리 스피드 (1:1·2:2·3:3·AI 라이벌) + 뮤즈 검수 4건(문장 배열 accepts·듣기 음성 2단 체인·전 종목 3단계 안내·티키타카 15초/언어 메뉴 일시정지)
// 2026-12-28 🎵 전 게임 무료 BGM — Web Audio 합성 루프(bright·mystery · ₩0) + TTS/MP3/효과음 자동 덕킹(0.06) + 마이크 음소거(0) +
//            상단 🎵/🔇 토글(localStorage bl_bgm_v1) · 첫 제스처에서 AudioContext.resume
// 2026-12-28 🔊 BGM 3배 증폭(bright 0.36 · calm 0.26 · mystery 0.28 · duck 0.06) + DynamicsCompressor 리미터 + 고음 배음 보강 ·
//            첫 탭이 🎵 토글 버튼일 때 곧바로 🔇(음소거)로 꺼지던 버그 수리(첫 탭은 켜기만) · click·touchend 제스처 추가
// 2026-12-28 📱 모바일 헤더 수리(360·390px) — 상단 '🔑 로그인' 버튼이 화면 밖으로 잘리던 버그: 헤더 오른쪽 묶음 모바일 간격 gap-1 ·
//            로그인 버튼 whitespace-nowrap/shrink-0 · 앱 설치 글자 라벨은 sm 이상만(좁은 폰은 📲 아이콘) · 언어 버튼 좁은 화면에선 🌐 아이콘만
// 2026-12-31 📞 사이트 공통 하단 푸터 — 문의 전화 010-3337-8858(tel:+821033378858) · 문의 메일 henry88587113@gmail.com(mailto) · 배움누리 · 코리언클릭 국제교육원 (AppShell 전 페이지 공통 · 8개 언어)
// 2026-12-31 📧 푸터 문의 메일 교체: henry88587113@gmail.com → contact@battlelingo.com (회사 메일 개통 · AppShell 8개 언어)
// 2027-01-01 🔍 전수 감사 수리(D7·D10): 구 용어 → 에듀스포츠(SEO meta·manifest·head) ·
//            영어초보 fill-blank en-beg-fb-f26 문제문 한글 괄호 누출 제거(뜻 단서는 hint/prompt_en 유지)
// 2027-01-01 ⚡ 오늘의 10초 문제 + 🔁 다음 1판 바로 하기(체류시간↑·이탈↓, ₩0):
//            · 홈(/)·로그인(/login) 맨 위에 로그인 없이 1초 안에 푸는 4지선다 1문제(오늘의 10초 문제 · 한국어/English 탭 ·
//              10초 타이머 · 즉시 정답/오답 · 연속/오늘 점수 · [▶ 1판 더 (타이핑 배틀)] · [점수 저장·로그인])
//            · 문항은 기존 검증 문제은행 그대로(instantQuiz.js) · 저장은 localStorage만(서버 호출 0 · AI 0)
//            · 솔로 연습 결과 화면(8종·TOPIK·방탈출 연습·스펠링 비·예선 5종 연습)에 [▶ 다음 1판 바로 하기] 버튼 추가
const SW_VERSION = "2027-01-01-dwell.1";
// 2026-12-30 🛠️ R16-1(4Z8XK3) 교차 검수 P0~P2 전체 수리:
//  P0① 미전송 점수(localStorage 큐) 재전송을 앱 루트 전역 엔진(pendingScoreFlush.js)으로 이동 — 결과 화면 이동 후에도 계속 전송 ·
//       미저장 판정에 선수 노드 roundIndex/score 불일치 확장 · finalize 불일치 경고·재시도 마킹(rescore_pending)
//  P0② 마이크 받아쓰기 0오탐 차단 — compositionEnd 기준점=compositionStart 스냅샷 · 자모 무전이 완성형 음절 스트림
//       (Android Gboard/삼성 + iOS Safari/Chrome insertCompositionText/insertText) · 섀도우 진단 로그(dedupe)
//  P1③ 국가 기본값 KR 제거(normalizeCountry("")==="") · 모든 publishJoin 에 프로필 country · 중계는 프로필 국가 우선
//  P1④ 라운드 소요시간 = 실제 경과(rawElapsed) · 캡은 capped_elapsed_ms 분리 · timed_out "(시간 초과)" 배지
//  P1⑤ 중계 문제 패널 보기 배지 data-no-i18n · P2⑥ 관제탑 진행중/종료(봇 자동) 배지 · P2⑦ 중계 상단 "선두(RN) 기준" 배지
// 2026-12-31 🛠️ 뮤즈 자동검수 FAIL 31건 중 배틀링고 5건 수리 (muse31.1):
//  · 즉시 1판 → Practice vs AI(비로그인) 버튼 무반응 → 로그인 안내 메시지 표시(quick-match-error) ·
//  · 한국어 티키타카 생일/숙제 문항의 복수 정답 보기 교체 · 영어 초급 Fill in the Blank apple 문항의 the 보기 교체 ·
//  · The cat is ___ the sofa.(en-beg-fb-f26) 문장에 한국어 뜻 단서 병기
// 2026-12-31 🔧 뮤즈 재검수 FAIL 4건 수리 (r16fix.2):
//  ① 중계 보드 좌우 잘림 0px — BoardFit/recompute: scale 내림 + 실제 크기 ≤ 컨테이너 + left/top 항상 ≥ 0 (translate(-50%,-50%) 제거) · boardFit.js
//  ② window.__blPendingScoreFlush — index.html 조기 스텁(__stub)로 HTML 파싱 시점부터 존재 · main.jsx 맨 먼저 설치 · 스텁 요청 이어 실행
//  ③ 받아쓰기 차단 시 통째 롤백 — 스트림 앵커(syllableRun.anchor)로 되돌려 "방이 추워서 닫아요." 찌꺼기 제거 · 차단 뒤 4초 스트림(dictation-streak) · 문장부호는 스트림을 끊지 않음
//  ④ 중계 스폰서 탭 — flex-1 말줄임 칩 → 점(dot) + 지금 스폰서 이름(말줄임 없음)
// 2026-12-30 🌍 live_activity 익명 3칸 — 시간대 tz(국가 추정) · 언어 lang(en-NG·ko-KR) · 유입경로 src(?from=/?utm_source= · 탭 첫 진입 1회 기억) · IP 저장 0%
// 2026-12-30 🛠️ 중계 종료 직전 1초 봇 점수 깜빡임(420→370→420) 수리 — 방이 finished 로 바뀐 직후
//            봇 정산 GameScore 마지막 행이 화면에 도착하기 전(≈1초) 중계가 일부 정산 합(370)을 그리던 것:
//            방의 공식 최종 점수가 같은 시드 봇 정산 점수와 정확히 같을 때만, 아직 오지 않은 (봇 선수, 라운드)
//            칸을 같은 시드 점수로 메워(botSettlementBridgeRows) 봇 점수가 뒤로 떨어지지 않게.
//            RTDB 만 finished 로 먼저 온 순간에도 pushRoomFinished 공식 점수(redScore/blueScore)를 채택(roomMerge).
//            공식 점수가 시뮬레이션과 다르면(기권·수동 확정·몰수) 다리 행 0 — 공식 기록만 표시.
// 2026-12-30 📺 중계화면 실시간 문제풀이(봇 vs 사람 · 사람 vs 사람):
//  ① 봇 선수 카드가 사람처럼 실시간으로 푼다 — Q1/5→Q5/5 · 문제 텍스트 · 타자(한 글자씩)/보기 선택 ·
//            ✓정답/✗오답 배지 · COMBO ×n · 누적 점수 · 팀 스코어 · 승률(MOMENTUM)이 함께 움직인다.
//            종료 정산(settleBotMatch)과 같은 시드·문항별 정답(outcomes)을 쓰고, 진행은 방 시작 시각 경과 시간 +
//            사람 진행도 혼합(사람이 멈춰도 봇은 계속, 사람이 5게임을 마치면 정산 점수와 정확히 일치 — 초과 0).
//            봇 가상 상태는 Firestore 쓰기 0건(₩0) · 제출 카운트·이미 시작 판정에서 제외(live_bot).
//  ② 사람 vs 사람(한국 빠른 망 + 나이지리아 느린 망) — 호스트 중계 스냅샷 재발행 키에
//            다른 선수의 liveView(현재 입력·선택·정답/오답·콤보·문항 번호)가 빠져 있어 느린 망 선수의 타자가
//            다음 정답까지 멈춰 보이던 누락 수정. 중계 화면은 방 노드(arenaV5/rooms/{code}/players) 선수를 직접 합쳐
//            양 팀 모두의 입력·선택·점수·승률 바를 실시간으로 그린다.
// 2026-12-29 🚨 23:00 2:2 대회 실기기 버그 4종 수리 — SW 를 갱신해 설치된 기기에도 반영:
//  ① 무한 로딩(나이지리아 2번째 선수) — index.html 이 12초마다 자동 새로고침해 느린 망에서 2.9MB 번들 다운로드를
//            처음부터 다시 받게 하던 것을 없앰(다운로드 중에는 절대 끊지 않고 [계속 기다리기/🧹 캐시 비우고 다시 열기/👉 새로고침] 안내).
//            진짜 오류(스크립트 404·조각 import 실패·vite:preloadError)엔 캐시·SW 를 1회 비우고 _blcb 새 주소로 자동 복구.
//  ② 마이크 받아쓰기 우회(주은 양) — typingGuard 가 한 이벤트 두 단어+ 삽입, 그리고 2초 안에 단어 덩어리(2글자+)만으로
//            10글자+ 쌓이는 스트림(한 글자 진행 없음)을 받아쓰기로 차단(손 타자 0오탐 — Gboard·삼성·iOS 한 글자씩 조합 통과).
//  ③ 중계 봇 실시간 점수 — 사람 vs 봇 대회 방에서 종료 정산과 같은 시드로 봇 점수를 시뮬레이션해, 사람 진영 진행도에 맞춰
//            10점씩 실시간 상승(봇 0:270 멈춤 → 종료 때만 390). 최종 합계 = 종료 정산 점수와 정확히 일치.
//  ④ skip_qualifier 팀 가이드 — '4 팀 예선'·'본선 진출' 잠금 카드 숨김.
// 2026-12-29 🎯 방문자 잡기 홈 (1버튼 + 4큰카드 + 더보기) — 첫 화면은 [▶ 지금 바로 1판 하기] 1버튼 + 2×2 큰 카드 4개
//            (⚡ 즉시 1판 3초 AI 라이벌 · 🐝 스펠링 비 · 🏆 실시간 대회 · 🎓 학습·3D) + 📂 더보기(전체 메뉴) 접힘.
//            기존 홈 섹션(히어로·빠른 대전·3D·설치·퀵액션·라이브·게임쇼케이스·아레나 펄스)은 더보기 안에 그대로 보존(삭제 0).
// 2026-12-29 🐝 배틀링고 한·영 스펠링 비 정식 탑재 — /spelling-bee (한국어 60 + English 60 = 120단어 · 정적 MP3 240개) ·
//            채점 = 타일 탭/키보드 100% · 정답 뒤 "🎤 한 번 따라 말해 보세요!" 선택 보너스(하트·점수 차감 0) ·
//            3하트·콤보·20초 타이머 · 3단계 안내 카드 · 한 판 완료 시 통합 학습 이력(student_history) 자동 저장
self.SW_VERSION = SW_VERSION;
self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

const appBase = new URL("./", self.location.href).href;

// 원격 웹 푸시(VAPID · 표준 Web Push) 수신 — 앱·탭이 완전히 꺼져 있어도 이 이벤트가 깨워 준다.
// younggo-voice-api /api/push(0원 Vercel 서버)가 보낸 { title, body, url, icon, badge, tag, data, actions } 를 표시한다.
self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    try {
      payload = { body: event.data ? event.data.text() : "" };
    } catch {
      payload = {};
    }
  }
  const extra = payload && typeof payload.data === "object" && payload.data ? payload.data : {};
  const title = payload?.title || payload?.notification?.title || "배틀링고";
  const body = payload?.body || payload?.notification?.body || "새 소식이 도착했습니다.";
  const icon = payload?.icon || new URL("./icons/icon-192.png", self.location.href).href;
  const rawUrl = payload?.url || extra.url || "/";
  let target = rawUrl;
  try {
    target = new URL(rawUrl, appBase).href;
  } catch {
    target = appBase;
  }
  const options = {
    body,
    icon,
    badge: payload?.badge || icon,
    data: { ...extra, url: target },
    timestamp: payload?.timestamp || Date.now(),
  };
  if (payload?.tag) {
    options.tag = String(payload.tag);
    options.renotify = true;
  }
  if (Array.isArray(payload?.actions) && payload.actions.length) {
    options.actions = payload.actions.slice(0, 2);
  }
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = event.notification?.data?.url || appBase;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(async (list) => {
      const existing = list.find((client) => client.url.includes(new URL(appBase).pathname));
      if (!existing) return self.clients.openWindow(target);
      try {
        await existing.navigate(target);
      } catch {
        /* 이동이 막힌 탭이면 포커스만 한다 */
      }
      return existing.focus();
    }),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;
  event.respondWith(fetch(req, { cache: "no-store" }));
});
