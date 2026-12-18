/**
 * aiHelpSite.js — 배틀링고(battlelingo-app) 💬 AI 안내 도우미 지식 (2026-12-17 v3)
 *
 * 엔진은 `aiHelpWidget.js`. 여기에는 이 사이트의 링크·사실(FACT SHEET)·질문 칩·내장 FAQ 만 둔다.
 *  · 이 사이트는 TanStack Router 라서 주소가 `#` 없이 `/escape` 처럼 붙는다.
 *    GitHub Pages 하위 경로(`/battlelingo-app/`)를 고려해 `appPath()` 로 주소를 만든다.
 *  · FACTS는 실제 소스(AppShell 메뉴 · escape 화면 · 대회 FAQ lib/faq.js · rental/studio 화면)에서
 *    확인한 것만 적는다. 대회 일정·정원은 페이지에 표시되는 값이라 여기에 고정해 적지 않는다.
 */
import { appPath } from '@/lib/basePath';

const L = (path) => appPath(path);

export const AI_HELP_SITE = {
  apiSite: 'battlelingo',
  url: 'https://battlelingo.com',
  hashRoutes: false,
  name: { ko: '배틀링고', en: 'BattleLingo' },
  links: {
    korean: { ko: '한국어 배틀', en: 'Korean', href: L('/korean-battle') },
    english: { ko: '영어 배틀', en: 'English', href: L('/english-battle') },
    escape: { ko: '방탈출 대회', en: 'Escape 25', href: L('/escape') },
    escapePractice: { ko: '방탈출 연습 모드', en: 'Escape practice', href: L('/escape/practice') },
    escapeManage: { ko: '방탈출 주최자 화면', en: 'Escape host screen', href: L('/escape/manage') },
    tournaments: { ko: '대회', en: 'Tournament', href: L('/tournaments') },
    teamRegister: { ko: '팀 신청', en: 'Team entry', href: L('/team-register') },
    rental: { ko: '대회 대여', en: 'Rental', href: L('/rental') },
    studio: { ko: '대회 스튜디오', en: 'Studio', href: L('/studio') },
    broadcast: { ko: '중계화면', en: 'Broadcast', href: L('/broadcast') },
    rankings: { ko: '랭킹', en: 'Ranking', href: L('/rankings') },
    community: { ko: '글로벌 커뮤니티', en: 'Community', href: L('/community') },
    faq: { ko: '자주 묻는 질문', en: 'FAQ', href: L('/faq') },
    notices: { ko: '공지사항', en: 'Notice', href: L('/announcements') },
    mypage: { ko: '마이페이지', en: 'My Page', href: L('/mypage') },
    login: { ko: '로그인', en: 'Log in', href: L('/login') },
    register: { ko: '회원가입', en: 'Sign up', href: L('/register') },
    practice: { ko: '연습', en: 'Practice', href: L('/practice') },
    home: { ko: '홈', en: 'Home', href: L('/') },
  },
  facts: [
    '- 배틀링고는 한국어·영어로 1:1·2:2·3:3 실시간 배틀을 즐기는 무료 언어 배틀 게임 플랫폼이다. 주소는 battlelingo.com 이다.',
    '- 왼쪽 메뉴: 홈, 중계화면, 대회, 대회 대여, 대회 스튜디오(회원 전용), 한국어 배틀, 영어 배틀, 방탈출 대회, 랭킹, 글로벌 커뮤니티, 공지사항, 자주 묻는 질문, 마이페이지, 관리자 모드(관리자만).',
    '- 가입·게임·랭킹·대회 신청이 모두 무료이고 결제 창이 없다. 앱을 따로 설치하지 않아도 웹에서 바로 된다(홈 화면 설치 버튼은 선택).',
    '- 로그인은 오른쪽 위 로그인 → Google로 계속하기(또는 이메일 가입)로 3초면 된다. 로그인해야 기록·랭킹·대회 신청이 저장된다.',
    '- 한국어 배틀·영어 배틀에는 8종 게임이 있다: 한글 타자, 문장 나열, 동사 타이핑, 빈칸 채우기, 듣기, 받아쓰기, 그림 고르기, 티키타카. 난이도는 초급·중급·고급이다.',
    '- 한국어 배틀·영어 배틀 화면에서 연습(혼자 또는 AI 봇)과 예선 기록전, 매치룸을 고를 수 있고, 매치룸은 1:1·2:2·3:3으로 만든다.',
    '- 홈의 빠른 시작에는 TOPIK 실전 모드(TOPIK I·II 시험지형 4지선다), 솔로 연습, 매치룸, 토너먼트, 대회 대여, 라이브 방송이 있다.',
    '- AI 봇과 1:1 대결로 혼자서도 단판이나 5게임 릴레이를 초급·중급·고급 봇과 해 볼 수 있다.',
    '- 대회 단계는 예선 → TOP100 → TOP32 → 32강 조별리그 → 16강 → 8강 → 4강 → 결승 순으로, 이긴 팀이 다음 라운드로 자동 진출한다.',
    '- 방을 만들면 6자리 방 코드가 나온다. 친구에게 그 코드를 보내면 친구가 코드를 입력해 바로 들어온다. 3:3은 한 팀 3명이다.',
    '- 방탈출 대회는 미로에서 잠긴 문 25개를 풀고 탈출하는 게임이다. 세 가지로 들어간다: 연습 모드(혼자 바로 체험, 문 25개, 1.5초 페널티), 방 만들기(인원 설정·대기실·3·2·1 동시 출발), 주최자 화면(예선 기록전 개최·25문항 선택·상위 N명 선발).',
    '- 방탈출 문제는 4지선다·타이핑·문장 나열이 번갈아 나오고, 보스 문은 타이핑·객관식·나열을 섞어 연속 3~5문제를 맞혀야 열린다(하나라도 틀리면 처음부터).',
    '- 대회는 대회 목록에서 대회를 열고 참가 신청을 누르는 방식이다. 팀전은 팀장 1명만 신청하면 되고, 팀 이름과 팀원 이름을 적으면 6자리 팀 코드가 나와 친구에게 보내면 된다(친구도 가입은 필요).',
    '- 경기 당일에는 시작 10분 전까지 로그인하고 마이페이지에서 내 다음 경기 버튼을 누르면 된다. 경기 방은 시작 10분 전에 자동으로 열리고, 시작 5분 안에 팀원이 모두 들어오지 않으면 그 팀은 몰수 처리된다.',
    '- 점수는 정답 1개당 10점이고, 점수가 같으면 먼저 끝낸 팀이 이긴다. 5게임 릴레이에서 한 팀이 먼저 끝나면 남은 팀에 60초가 주어진다.',
    '- 참가 등록증은 마이페이지에서 내 등록증 이미지를 저장(PNG)하면 된다. 대회에 따라 사진이 필수이거나 선택이다.',
    '- 대회 대여는 학교·학원·강사가 자기 대회를 열도록 배틀링고를 빌려 주는 서비스다. 전용 초대 링크, 기관 로고가 들어간 중계, 내 문제 CSV 출제, 성적 리포트를 제공한다.',
    '- 대회 스튜디오는 회원이 대회를 준비·개최하는 도구다(참가 링크·QR 만들기 등).',
    '- 중계화면은 로그인하지 않은 관중도 열린 대회·경기를 실시간으로 볼 수 있는 화면이다.',
    '- 랭킹, 글로벌 커뮤니티(게시판·채팅·챌린지), 공지사항, 자주 묻는 질문(8개국어 7문항)이 있다.',
    '- 문의는 글로벌 커뮤니티 게시판에 남기면 운영진이 직접 답한다. 사이트 오류는 화면 오른쪽 아래 🐛 버그 신고 버튼으로 알린다.',
    '- 화면 언어는 8개국어를 지원한다. 초보자도 AI 봇과 연습할 수 있고, 틀려도 점수만 안 오를 뿐 다음 문제로 넘어간다.',
    '- 배틀링고에는 AI 아바타와 화상 통화·전화 연결 기능이 없다. 그 기능은 자매 서비스(영고·말문클릭)에 있고, 배틀링고는 대회·게임을 직접 플레이하는 사이트다.',
    '- 배틀링고에는 오답노트 기능이 없다. 틀린 문제는 라운드가 끝나면 그 화면에서 정답과 해설로 확인하고, 쌓이는 기록은 랭킹·마이페이지의 점수다.',
    '- 다른 사이트(영고·말문클릭·플레이온)의 메뉴·요금·기능을 배틀링고 기능처럼 안내하지 않는다. 이 사이트에 없으면 없다고 말한다.',
    '- 대회 일정·정원·마감은 대회 페이지에 표시되는 값이니, 이 도우미는 날짜를 외워서 말하지 않고 대회 페이지로 안내한다.',
  ].join('\n'),
  introLinks: ['faq'],
  guideLinks: ['escape', 'tournaments', 'korean', 'faq'],
  fallbackLinks: ['faq', 'community'],
  unknown: {
    ko: '그 부분은 제가 화면 기준으로 딱 잘라 말하기 어려워요. 대신 지금 가장 많이 찾으시는 곳을 아래에 바로 걸어 뒀어요 — 어느 쪽이 궁금하세요?',
    en: "I can't pin that down from the screen, but these are the places people look for most — which one do you need?",
  },
  chips: [
    { ko: '방탈출은 어떻게 참여해요?', en: 'How do I join the escape room?' },
    { ko: '대회는 어떻게 신청해요?', en: 'How do I enter a tournament?' },
    { ko: '친구랑 같이 하려면?', en: 'How do I play with friends?' },
    { ko: '돈 내야 하나요?', en: 'Do I have to pay?' },
  ],
  intents: [
    {
      id: 'escape',
      strong: ['방탈출', '미로', '연습 모드'],
      keywords: {
        ko: ['방탈출', '미로', '탈출', '문', '보스', '주최', '연습'],
        en: ['escape', 'maze', 'door', 'boss'],
      },
      answer: {
        ko: '[방탈출 대회]는 미로에서 잠긴 문 25개를 푸는 게임이에요. 혼자 바로 해 보시려면 [연습 모드]를 누르면 되고, 친구와 하려면 [방 만들기]로 인원을 정해 3·2·1 동시 출발하면 됩니다. 선생님·운영진이면 [주최자 화면]에서 예선 기록전을 열 수 있어요 — 어떤 방식으로 해 보시겠어요?',
        en: 'Escape 25 is a maze with 25 locked doors: tap Practice to try alone, or Create room to set the player count and start 3-2-1 together. Hosts can run qualifiers from the host screen. Which one would you like?',
      },
      links: ['escape', 'escapePractice', 'escapeManage'],
      followups: {
        ko: ['방 코드는 어떻게 알려 줘요?', '대회도 열 수 있어요?'],
        en: ['How do I share the room code?', 'Can I host a tournament?'],
      },
    },
    {
      id: 'tournament',
      strong: ['대회 신청', '참가 신청', '대회'],
      keywords: {
        ko: ['대회', '신청', '참가', '팀', '등록증', '예선', '본선'],
        en: ['tournament', 'enter', 'apply', 'team', 'certificate', 'qualifier'],
      },
      answer: {
        ko: '[대회] 목록에서 원하는 대회를 열고 [참가 신청]을 누르면 됩니다. 팀전은 팀장 1명이 팀 이름과 팀원 이름을 적으면 6자리 팀 코드가 나오고, 그 코드를 친구에게 보내면 팀이 완성돼요. 경기 당일에는 시작 10분 전에 마이페이지에서 [내 다음 경기]를 누르면 됩니다.',
        en: 'Open a tournament and tap Enter: the team leader types the team name and members, gets a 6-character code, and sends it to friends. On match day sign in 10 minutes early and tap My next match on My page.',
      },
      links: ['tournaments', 'teamRegister', 'mypage'],
      followups: {
        ko: ['경기 당일에 어디로 들어가요?', '등록증은 어디서 받아요?'],
        en: ['Where do I go on match day?', 'Where is my certificate?'],
      },
    },
    {
      id: 'teambattle',
      strong: ['방 코드', '친구', '같이'],
      keywords: {
        ko: ['친구', '같이', '방', '코드', '3대3', '3:3', '팀전', '매치'],
        en: ['friend', 'together', 'room', 'code', '3v3', 'team'],
      },
      answer: {
        ko: '[한국어 배틀]이나 [영어 배틀]에서 방을 만들면 6자리 방 코드가 나와요. 그 코드를 카톡으로 보내면 친구가 코드를 입력해 바로 들어오고, 3:3은 한 팀 3명입니다. 1:1·2:2도 같은 방법이에요.',
        en: 'Create a room in Korean or English battle and share the 6-character code — friends join by typing it. 3v3 means three players per team, and 1:1 or 2:2 works the same way.',
      },
      links: ['korean', 'english'],
      followups: {
        ko: ['게임은 어떻게 진행돼요?', '혼자 연습할 수 있어요?'],
        en: ['How does a match work?', 'Can I practise alone?'],
      },
    },
    {
      id: 'games',
      strong: ['게임', '종목'],
      keywords: {
        ko: ['게임', '종목', '타자', '듣기', '받아쓰기', '티키타카', '난이도', '연습'],
        en: ['game', 'event', 'typing', 'listening', 'dictation', 'tikkitaka', 'practice'],
      },
      answer: {
        ko: '배틀링고에는 8종 게임이 있어요 — 한글 타자, 문장 나열, 동사 타이핑, 빈칸 채우기, 듣기, 받아쓰기, 그림 고르기, 티키타카입니다. 난이도는 초급·중급·고급이고, 상대가 없어도 AI 봇과 연습할 수 있어요. 어떤 게임이 궁금하세요?',
        en: 'There are 8 games: Korean typing, sentence order, verb typing, fill-in-the-blank, listening, dictation, picture choice and tikkitaka — at three levels, with AI-bot practice if no opponent is around.',
      },
      links: ['korean', 'english', 'practice'],
      followups: {
        ko: ['친구랑 3:3 하려면?', '초보인데 괜찮아요?'],
        en: ['How do I play 3v3 with friends?', 'I am a beginner — is that OK?'],
      },
    },
    {
      id: 'matchday',
      strong: ['경기 당일', '내 다음 경기', '경기 방', '몰수'],
      keywords: {
        ko: ['경기', '당일', '들어가', '입장', '시작', '10분', '늦', '몰수', '다음 경기'],
        en: ['match day', 'enter', 'next match', 'late', 'forfeit', '10 minutes'],
      },
      answer: {
        ko: '경기 당일에는 시작 10분 전까지 로그인하고 [마이페이지]에서 [내 다음 경기] 버튼을 누르면 돼요. 경기 방은 시작 10분 전에 자동으로 열리고, 시작 5분 안에 팀원이 모두 들어오지 않으면 그 팀은 몰수 처리됩니다.',
        en: 'On match day sign in 10 minutes early and tap My next match on My page — the room opens 10 minutes before the start, and a team not fully in within 5 minutes forfeits.',
      },
      links: ['mypage', 'tournaments'],
      followups: {
        ko: ['팀 코드는 어떻게 보내요?', '등록증은 어디서 받아요?'],
        en: ['How do I share the team code?', 'Where is my certificate?'],
      },
    },
    {
      id: 'rental',
      strong: ['대회 대여', '대여', '대회 열', '대회 개최', '학교 대회', '학원 대회', '우리 학교'],
      keywords: {
        ko: ['대여', '학교', '학원', '강사', '기관', '우리 반', '수업'],
        en: ['rental', 'school', 'academy', 'teacher', 'class'],
      },
      answer: {
        ko: '[대회 대여]는 학교·학원·강사가 자기 대회를 열도록 배틀링고를 빌려 쓰는 서비스예요. 전용 초대 링크, 기관 로고가 들어간 중계, 내 문제 CSV 출제, 성적 리포트까지 제공합니다. 학교인지 학원인지 알려 주시면 그에 맞게 안내해 드릴게요.',
        en: 'Tournament rental lets a school, academy or teacher run their own event — invite link, logo on the broadcast, your own CSV questions and a score report. Is it for a school or an academy?',
      },
      links: ['rental', 'studio'],
      followups: {
        ko: ['내 문제로 출제할 수 있어요?', '중계도 우리 로고로 되나요?'],
        en: ['Can I use my own questions?', 'Can the broadcast show my logo?'],
      },
    },
    {
      id: 'broadcast',
      strong: ['중계', '관중', '방송'],
      keywords: {
        ko: ['중계', '관중', '방송', '실시간', '보기', '스튜디오'],
        en: ['broadcast', 'live', 'watch', 'stream', 'studio'],
      },
      answer: {
        ko: '[중계화면]은 로그인하지 않아도 열린 대회·경기를 실시간으로 볼 수 있는 화면이에요. 운영진이 대회를 열면 방 목록과 순위, 선택 선수 문제 화면이 함께 나옵니다. 지금 열려 있는 대회를 보시겠어요?',
        en: 'The broadcast screen shows running matches live without signing in — room list, rankings and the selected player screen. Would you like to see what is open now?',
      },
      links: ['broadcast', 'tournaments'],
      followups: {
        ko: ['우리 대회도 중계할 수 있어요?', '대회 대여가 뭐예요?'],
        en: ['Can our event be broadcast?', 'What is tournament rental?'],
      },
    },
    {
      id: 'cost',
      strong: ['무료', '돈', '결제', '요금'],
      keywords: {
        ko: ['무료', '돈', '결제', '요금', '가격', '비용', '얼마'],
        en: ['free', 'pay', 'price', 'cost', 'payment'],
      },
      answer: {
        ko: '배틀링고는 가입·게임·랭킹·대회 신청까지 모두 무료이고 결제 창이 나오지 않아요. 앱 설치도 필요 없이 battlelingo.com 을 열면 바로 됩니다 — 지금 한 판 해 보시겠어요?',
        en: 'Everything is free — sign-up, games, ranking and tournament entry — and no payment window appears. No app install needed either. Shall we play a round?',
      },
      links: ['korean', 'english'],
      followups: {
        ko: ['로그인은 어떻게 해요?', '대회 신청도 무료예요?'],
        en: ['How do I sign in?', 'Is tournament entry free too?'],
      },
    },
    {
      id: 'login',
      strong: ['로그인', '가입'],
      keywords: {
        ko: ['로그인', '가입', '회원', '구글', '계정', '비밀번호'],
        en: ['login', 'sign in', 'sign up', 'google', 'account', 'password'],
      },
      answer: {
        ko: '오른쪽 위 [로그인] → [Google로 계속하기]를 누르면 3초면 끝나요. 구글 계정이 없으면 이메일로도 가입할 수 있고, 로그인해야 기록·랭킹·대회 신청이 저장됩니다.',
        en: 'Tap Log in at the top right, then Continue with Google — about three seconds. Email sign-up works too, and signing in saves your record, ranking and tournament entry.',
      },
      links: ['login', 'register'],
      followups: {
        ko: ['기록은 어디서 봐요?', '대회 신청하려면 로그인해야 해요?'],
        en: ['Where do I see my record?', 'Do I need to sign in to enter?'],
      },
    },
    {
      id: 'certificate',
      strong: ['등록증', '참가증'],
      keywords: {
        ko: ['등록증', '참가증', '사진', 'png', '저장'],
        en: ['certificate', 'badge', 'photo', 'download'],
      },
      answer: {
        ko: '참가 등록증은 [마이페이지]에서 내 등록증 이미지를 저장(PNG)하면 됩니다. 대회에 따라 사진이 필수이거나 선택이라, 사진이 필요한 대회는 마이페이지에서 먼저 올려 주세요.',
        en: 'Save your participation certificate as an image on My page. Some tournaments require a photo, some make it optional — upload it on My page first if required.',
      },
      links: ['mypage', 'tournaments'],
      followups: {
        ko: ['경기 당일엔 어디로 들어가요?', '사진은 어디서 올려요?'],
        en: ['Where do I go on match day?', 'Where do I upload a photo?'],
      },
    },
    {
      id: 'community',
      strong: ['커뮤니티', '문의', '공지'],
      keywords: {
        ko: ['커뮤니티', '문의', '질문', '공지', '게시판', '채팅', '챌린지'],
        en: ['community', 'question', 'notice', 'board', 'chat', 'challenge'],
      },
      answer: {
        ko: '궁금한 것은 [글로벌 커뮤니티] 게시판에 남기면 운영진이 직접 답해 드려요. [자주 묻는 질문]에는 8개국어로 7개 답변이 정리돼 있고, 사이트 오류는 화면 오른쪽 아래 🐛 버그 신고로 알려 주세요.',
        en: 'Post in the global community and the team answers directly; the FAQ has seven answers in eight languages, and 🐛 at the bottom right reports site errors.',
      },
      links: ['community', 'faq', 'notices'],
      followups: {
        ko: ['자주 묻는 질문 보여 주세요', '버그 신고는 어떻게 해요?'],
        en: ['Show me the FAQ', 'How do I report a bug?'],
      },
    },
    {
      id: 'ranking',
      strong: ['랭킹', '순위', '기록'],
      keywords: {
        ko: ['랭킹', '순위', '기록', '점수', '마이페이지'],
        en: ['ranking', 'rank', 'record', 'score', 'my page'],
      },
      answer: {
        ko: '순위는 [랭킹]에서 보고, 내 기록과 다음 경기는 [마이페이지]에서 확인해요. 로그인해야 기록이 쌓이니, 로그인되어 있는지 먼저 확인해 보세요.',
        en: 'Rankings are under Ranking; your own record and next match are on My page. Records only build up while you are signed in.',
      },
      links: ['rankings', 'mypage'],
      followups: {
        ko: ['점수는 어떻게 매겨요?', '대회 기록도 보여요?'],
        en: ['How is the score counted?', 'Do tournament results show too?'],
      },
    },
    {
      id: 'english-battle',
      strong: ['영어 배틀', 'english battle', '영어배틀'],
      keywords: {
        ko: ['영어', 'english', '영어배틀'],
        en: ['english', 'english battle'],
      },
      answer: {
        ko: '영어 배틀은 왼쪽 메뉴 [영어 배틀]에서 들어가요. 초급·중급·고급을 고르고 8종 게임 중 하나를 누르면 바로 시작되고, 혼자 할 때는 [AI 봇과 1:1 대결]을 쓰면 됩니다.',
        en: 'Open English battle from the left menu, pick Beginner·Intermediate·Advanced, then tap any of the eight games. Playing alone? Use the AI bot 1v1.',
      },
      links: ['english', 'practice', 'faq'],
      followups: {
        ko: ['AI 봇과 대결은 어떻게 해요?', '친구랑 3:3 하려면?'],
        en: ['How does the AI bot match work?', 'How do I play 3v3 with friends?'],
      },
    },
    {
      id: 'korean-battle',
      strong: ['한국어 배틀', 'korean battle', '한국어배틀'],
      keywords: {
        ko: ['한국어', 'korean'],
        en: ['korean', 'korean battle'],
      },
      answer: {
        ko: '한국어 배틀은 왼쪽 메뉴 [한국어 배틀]에서 들어가요. TOPIK 실전·초급·중급·고급 중에 고르고, 8종 게임을 혼자 또는 친구와 함께 할 수 있습니다.',
        en: 'Korean battle is in the left menu: choose TOPIK, Beginner, Intermediate or Advanced, then play any of the eight games alone or with friends.',
      },
      links: ['korean', 'practice', 'rankings'],
      followups: {
        ko: ['TOPIK 실전은 뭐예요?', '랭킹은 어디서 봐요?'],
        en: ['What is TOPIK mode?', 'Where is the ranking?'],
      },
    },
    {
      id: 'avatar-call',
      strong: ['아바타', '화상 통화', '영상 통화', '전화', '음성 통화', 'AI 선생님'],
      keywords: {
        ko: ['아바타', '화상', '영상통화', '전화', '통화', '음성', '선생님', '튜터', '대화'],
        en: ['avatar', 'video call', 'voice call', 'call', 'tutor', 'speaking partner'],
      },
      answer: {
        ko: '배틀링고에는 AI 아바타와 화상·음성 통화 기능이 없어요. 그 기능은 자매 서비스(영고·말문클릭)에 있고, 여기서는 AI 봇과 1:1 대결로 혼자 말하기 연습을 할 수 있습니다. AI 봇과 한 판 해 보시겠어요?',
        en: 'BattleLingo itself has no AI avatar or video/voice call — that lives in our sister services. Here you can practise solo against the AI bot in a 1v1 battle. Shall we try a round?',
      },
      links: ['korean', 'english', 'practice'],
      followups: {
        ko: ['AI 봇과 대결은 어떻게 해요?', '영어 배틀도 혼자 할 수 있어요?'],
        en: ['How does the AI bot match work?', 'Can I practise English alone?'],
      },
    },
    {
      id: 'wrong-note',
      strong: ['오답노트', '오답 노트', '틀린 문제', '틀린문제'],
      keywords: {
        ko: ['오답노트', '오답', '틀린', '틀렸', '복습', '다시 보기', '해설'],
        en: ['wrong answer', 'wrong answers', 'review mistakes', 'mistake', 'explanation'],
      },
      answer: {
        ko: '배틀링고에는 오답노트 기능이 따로 없어요. 틀린 문제는 라운드가 끝날 때 나오는 결과 화면에서 정답과 해설로 바로 확인하시고, 쌓인 점수와 순위는 랭킹·마이페이지에서 보시면 됩니다.',
        en: 'There is no separate wrong-answer notebook here. The round result screen shows the correct answer with the explanation, and your scores and rank stay under Ranking and My Page.',
      },
      links: ['rankings', 'mypage', 'korean'],
      followups: {
        ko: ['내 기록은 어디서 봐요?', '다시 풀려면 어디로 가요?'],
        en: ['Where do I see my record?', 'Where do I play again?'],
      },
    },
    {
      id: 'trouble',
      strong: ['오류', '버그', '소리', '먹통'],
      keywords: {
        ko: ['오류', '에러', '버그', '안 돼', '안돼', '소리', '먹통', '느려', '안 보', '멈춰'],
        en: ['bug', 'error', 'not working', "doesn't work", 'sound', 'slow', 'stuck'],
      },
      answer: {
        ko: '불편을 드려 죄송해요. 먼저 폰 무음 모드를 풀고 볼륨을 올리거나 새로고침을 해 보시고, 그래도 안 되면 화면 오른쪽 아래 🐛 버튼으로 알려 주세요 — 지금 화면 주소와 함께 개발팀에 전달됩니다. 어떤 화면에서 그러셨어요?',
        en: 'Sorry about that. Turn off silent mode and refresh first; if it still happens, tap 🐛 at the bottom right and it sends your page address to the team. Which screen was it?',
      },
      links: ['faq', 'community'],
      followups: {
        ko: ['자주 묻는 질문 보여 주세요', '문제가 생긴 화면 알려줄게요'],
        en: ['Show me the FAQ', 'I will tell you the screen'],
      },
    },
    {
      id: 'faq',
      strong: ['가이드', '사용법', '처음'],
      keywords: {
        ko: ['가이드', '사용법', '어떻게 하', '처음', '설명'],
        en: ['guide', 'how to', 'start', 'first time'],
      },
      answer: {
        ko: '처음이면 [자주 묻는 질문]의 7개 답변만 읽어 보세요 — 3분이면 충분해요. 그다음 [한국어 배틀]에서 AI 봇과 한 판 해 보시면 바로 감이 잡힙니다.',
        en: 'Start with the seven FAQ answers — three minutes is enough. Then play one round against the AI bot in Korean battle.',
      },
      links: ['faq', 'korean', 'english'],
      followups: {
        ko: ['초보인데 괜찮아요?', '대회는 어떻게 신청해요?'],
        en: ['I am a beginner — is that OK?', 'How do I enter a tournament?'],
      },
    },
  ],
};

export default AI_HELP_SITE;
