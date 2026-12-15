/**
 * aiHelpSite.js — 배틀링고(battlelingo-app) 💬 AI 안내 도우미 지식
 *
 * 엔진은 `aiHelpWidget.js`. 여기에는 이 사이트의 링크·사실·질문 칩·내장 FAQ 만 둔다.
 *  · 링크는 이 사이트에서 실제로 열리는 주소만 넣는다(없는 주소를 AI가 지어내지 못하게).
 *  · 가격·날짜·전화번호는 적지 않는다. 화면에 있는 안내로 보내는 것이 원칙.
 */
// Vite 가 넣어 주는 base('/battlelingo-app/')를 쓴다. 일반 브라우저 모듈로 열어도 터지지 않게 감싼다.
const BASE = String((import.meta.env && import.meta.env.BASE_URL) || '/').replace(/\/$/, '');
const at = (path) => `${BASE}${path}`;

export const AI_HELP_SITE = {
  apiSite: 'battlelingo',
  name: { ko: '배틀링고', en: 'BattleLingo' },
  links: {
    tournaments: { ko: '대회 참가 안내', en: 'Tournaments', href: at('/tournaments') },
    escape: { ko: '방탈출 하러 가기', en: 'Escape room', href: at('/escape') },
    escapePractice: { ko: '방탈출 연습', en: 'Escape practice', href: at('/escape/practice') },
    rental: { ko: '대회 대여 안내', en: 'Tournament rental', href: at('/rental') },
    faq: { ko: '자주 묻는 질문', en: 'FAQ', href: at('/faq') },
    rankings: { ko: '랭킹 보기', en: 'Rankings', href: at('/rankings') },
    games: { ko: '게임 모아보기', en: 'All games', href: at('/games') },
    koreanBattle: { ko: '한국어 배틀', en: 'Korean battle', href: at('/korean-battle') },
    englishBattle: { ko: '영어 배틀', en: 'English battle', href: at('/english-battle') },
    login: { ko: '로그인', en: 'Log in', href: at('/login') },
    register: { ko: '회원가입', en: 'Sign up', href: at('/register') },
    guide: {
      ko: '30초 사용 가이드',
      en: '30-second guide',
      href: 'https://henry88587113-tech.github.io/battlelingo-learn/guide/battlelingo.html',
    },
    learn: {
      ko: '배틀링고 학습 자료',
      en: 'BattleLingo learning site',
      href: 'https://henry88587113-tech.github.io/battlelingo-learn/',
    },
  },
  facts: [
    '- 배틀링고는 폰 브라우저에서 설치 없이 쓰는 실시간 팀 배틀 사이트다. 6자리 방 코드로 같은 방에 들어간다.',
    '- 3:3 방탈출(미로의 잠긴 문에 닿으면 문제가 열리고, 정답을 맞히면 문이 열린다)과 8종 게임, 한국어 배틀·영어 배틀이 있다.',
    '- 참가 흐름은 3단계다: 방 만들기(또는 코드 입력) → 3·2·1 신호 뒤 문제 풀기 → 위쪽 점수판과 최종 순위 확인.',
    '- 대회 당일에는 시작 20분 전에 미리 접속해 두는 것을 권장한다.',
    '- 점수판은 경기 중 실시간으로 올라가고, 끝나면 순위가 나온다. 전체 랭킹 메뉴도 있다.',
    '- 선생님은 2분할 중계 화면으로 참가자 전원을 한 화면에서 확인할 수 있다.',
    '- 마이페이지·커뮤니티·관리자처럼 계정이 필요한 기능은 로그인 후에 쓸 수 있다. 대회·방탈출·랭킹·FAQ·게임·대회 대여 안내는 로그인 없이 볼 수 있다.',
    '- 학교·학원·기관 단체 대회는 "대회 대여" 안내 페이지에서 문의한다.',
    '- 30초 사용 가이드(영상 + 그림 3단계)는 배틀링고 학습 사이트 가이드 페이지에 있다.',
    '- 대회 일정과 참가비는 대회마다 달라서 대회 화면에 적힌 안내를 봐야 한다. 확정된 숫자를 외워서 말하지 않는다.',
  ].join('\n'),
  introLinks: ['guide'],
  fallbackLinks: ['guide', 'faq'],
  chips: [
    { ko: '대회 참가 어떻게 해요?', en: 'How do I join a tournament?' },
    { ko: '방탈출 25문 하는 법', en: 'How does the escape room work?' },
    { ko: '가맹·학교 대여 문의', en: 'School / academy rental' },
    { ko: '사용 가이드 보기', en: 'Show the guide' },
  ],
  intents: [
    {
      id: 'join-tournament',
      strong: ['대회 참가', '참가 신청', '대회'],
      keywords: {
        ko: ['대회', '참가', '참가신청', '토너먼트', '출전', '경기 참가', '신청'],
        en: ['tournament', 'join a tournament', 'compete', 'enter the', 'sign up'],
      },
      answer: {
        ko: '대회 참가는 [대회 참가 안내]에서 지금 열려 있는 대회를 고르고 팀을 등록하면 돼요. 대회 당일에는 시작 20분 전에 미리 접속해 두시면 안전합니다.',
        en: 'Open Tournaments, pick an open tournament and register your team. On the day, join about 20 minutes early so nothing is rushed.',
      },
      links: ['tournaments', 'faq', 'guide'],
      followups: {
        ko: ['방 코드는 어디서 받아요?', '팀은 몇 명이에요?', '대회 일정은 어디서 봐요?'],
        en: ['Where do I get a room code?', 'How big is a team?'],
      },
    },
    {
      id: 'room-code',
      keywords: {
        ko: ['방 코드', '코드', '초대', '방 만들기', '입장', '들어가기', '6자리'],
        en: ['room code', 'invite code', 'create room', 'join room', 'code'],
      },
      answer: {
        ko: '방은 새로 만들거나, 선생님이 준 6자리 코드를 넣으면 같은 방으로 바로 들어가요. 홈 화면에서 방 만들기 또는 코드 입력을 고르시면 됩니다.',
        en: 'Create a room, or type the 6-letter code your teacher gave you — you land in the same room instantly.',
      },
      links: ['guide', 'faq'],
      followups: {
        ko: ['방탈출은 어떻게 해요?', '점수는 어떻게 올라가요?'],
        en: ['How does the escape room work?'],
      },
    },
    {
      id: 'escape',
      strong: ['방탈출'],
      keywords: {
        ko: ['방탈출', '미로', '탈출', '25문', '25 문제', '문 열기', '잠긴 문'],
        en: ['escape', 'maze', 'escape room', 'doors'],
      },
      answer: {
        ko: '방탈출은 3:3 팀전이에요. 미로의 잠긴 문에 닿으면 문제가 열리고, 정답을 맞히면 문이 열립니다. 먼저 혼자 해 보시려면 방탈출 연습으로 들어가 보세요.',
        en: 'Escape rooms are 3v3: touch a locked door, answer the question, and the door opens. Try Escape practice first if you want to learn solo.',
      },
      links: ['escape', 'escapePractice', 'guide'],
      followups: {
        ko: ['점수는 어떻게 올라가요?', '방 코드는 어디서 받아요?'],
        en: ['How is the score counted?'],
      },
    },
    {
      id: 'rental',
      strong: ['가맹', '대여', '학교', '단체'],
      keywords: {
        ko: ['대여', '가맹', '학교', '학원', '단체', '기관', '행사', '수업에'],
        en: ['rental', 'school', 'academy', 'franchise', 'group', 'organization', 'event'],
      },
      answer: {
        ko: '학교·학원·기관 단체 대회는 [대회 대여 안내]에서 신청하실 수 있어요. 인원과 희망 날짜를 남기면 담당자가 확인해 드립니다.',
        en: 'For school, academy or company events, use Tournament rental — leave your headcount and preferred date and the team will confirm.',
      },
      links: ['rental', 'guide', 'faq'],
      followups: {
        ko: ['사용 가이드 보기', '자주 묻는 질문', '대회 참가 어떻게 해요?'],
        en: ['Show the guide', 'FAQ'],
      },
    },
    {
      id: 'guide',
      strong: ['가이드', '사용법'],
      keywords: {
        ko: ['가이드', '사용법', '사용 가이드', '어떻게 하', '설명', '30초', '설명서'],
        en: ['guide', 'how to use', 'manual', 'tutorial', 'instructions'],
      },
      answer: {
        ko: '30초 사용 가이드에 영상과 그림 3단계가 있어요. 방 코드로 시작하는 방법부터 점수 확인까지 한눈에 보실 수 있습니다.',
        en: 'The 30-second guide has a video and three pictures: from the room code to the final score.',
      },
      links: ['guide', 'learn'],
      followups: {
        ko: ['대회 참가 어떻게 해요?', '방탈출 25문 하는 법'],
        en: ['How do I join a tournament?'],
      },
    },
    {
      id: 'login',
      strong: ['로그인', '회원가입'],
      keywords: {
        ko: ['로그인', '회원가입', '가입', '계정', '비밀번호', '아이디'],
        en: ['login', 'log in', 'sign up', 'register', 'account', 'password'],
      },
      answer: {
        ko: '로그인과 회원가입은 화면 오른쪽 위 메뉴에서 하실 수 있어요. 이메일로 1분이면 됩니다. 비밀번호를 잊으셨으면 로그인 화면의 비밀번호 찾기를 써 주세요.',
        en: 'Use the top-right menu to log in or sign up — email is enough. Forgot your password? Use "forgot password" on the login screen.',
      },
      links: ['login', 'register'],
      followups: {
        ko: ['대회 참가 어떻게 해요?', '사용 가이드 보기'],
        en: ['How do I join a tournament?'],
      },
    },
    {
      id: 'ranking',
      strong: ['랭킹', '순위'],
      keywords: {
        ko: ['랭킹', '순위', '점수', '기록', '등수'],
        en: ['ranking', 'leaderboard', 'score', 'points'],
      },
      answer: {
        ko: '점수판은 경기 중 위쪽에 실시간으로 올라가고, 끝나면 우리 팀 순위가 나와요. 전체 랭킹은 [랭킹 보기]에서 확인하실 수 있습니다.',
        en: 'The scoreboard climbs live during the match and the ranking appears at the end. Overall rankings are under Rankings.',
      },
      links: ['rankings', 'tournaments'],
      followups: {
        ko: ['대회 참가 어떻게 해요?'],
        en: ['How do I join a tournament?'],
      },
    },
    {
      id: 'games',
      strong: ['게임'],
      keywords: {
        ko: ['게임', '게임 종류', '종류', '무슨 게임', '몇 개'],
        en: ['games', 'what games', 'game list', 'kinds of games'],
      },
      answer: {
        ko: '한국어 배틀·영어 배틀과 8종 게임, 3:3 방탈출이 있어요. [게임 모아보기]에서 종류를 고르면 바로 시작할 수 있습니다.',
        en: 'There are Korean and English battles, 8 games and 3v3 escape rooms. Pick one under All games and start right away.',
      },
      links: ['games', 'koreanBattle', 'englishBattle'],
      followups: {
        ko: ['방탈출 25문 하는 법', '랭킹 보기'],
        en: ['How does the escape room work?'],
      },
    },
    {
      id: 'schedule',
      keywords: {
        ko: ['일정', '언제', '날짜', '몇 시', '시간'],
        en: ['schedule', 'when', 'date', 'time'],
      },
      answer: {
        ko: '대회 일정은 [대회 참가 안내]에 열려 있는 대회 목록으로 확인하실 수 있어요. 제가 날짜를 외워서 말씀드리면 틀릴 수 있어서, 화면에 있는 일정을 봐 주세요.',
        en: 'Dates are listed under Tournaments. I would rather not recite a date from memory — please check the schedule on that screen.',
      },
      links: ['tournaments', 'faq'],
      followups: {
        ko: ['대회 참가 어떻게 해요?'],
        en: ['How do I join a tournament?'],
      },
    },
    {
      id: 'cost',
      keywords: {
        ko: ['요금', '비용', '얼마', '가격', '무료', '결제'],
        en: ['price', 'cost', 'free', 'pay', 'how much'],
      },
      answer: {
        ko: '대회 참가비는 대회마다 달라서, 열려 있는 대회 화면에 적힌 안내를 봐 주세요. 학교·학원 단체는 [대회 대여 안내]로 견적을 받으실 수 있습니다.',
        en: 'Fees differ per tournament — check the note on the tournament screen. For school or academy groups, request a quote through Tournament rental.',
      },
      links: ['tournaments', 'rental'],
      followups: {
        ko: ['가맹·학교 대여 문의'],
        en: ['School / academy rental'],
      },
    },
    {
      id: 'trouble',
      strong: ['오류', '버그', '안 돼', '에러'],
      keywords: {
        ko: ['오류', '에러', '버그', '안 돼', '안돼', '먹통', '안 열려', '로딩', '멈춰'],
        en: ['bug', 'error', 'not working', "doesn't work", 'broken', 'crash', 'stuck'],
      },
      answer: {
        ko: '불편을 드려 죄송해요. 화면 오른쪽 아래 🐛 버튼으로 알려 주시면 지금 화면 주소와 함께 개발팀에 바로 전달됩니다. 잠시 뒤 새로고침해 보시는 것도 도움이 됩니다.',
        en: 'Sorry about that. Tap the 🐛 button at the bottom right — it sends your current page address straight to the team. A refresh sometimes fixes it too.',
      },
      links: ['faq', 'guide'],
      followups: {
        ko: ['자주 묻는 질문', '사용 가이드 보기'],
        en: ['FAQ'],
      },
    },
    {
      id: 'contact',
      strong: ['문의', '상담', '연락'],
      keywords: {
        ko: ['문의', '연락', '전화', '이메일', '상담', '사람'],
        en: ['contact', 'inquiry', 'email', 'phone', 'support', 'human'],
      },
      answer: {
        ko: '문의는 [자주 묻는 질문]과 [대회 대여 안내]를 먼저 봐 주세요. 그래도 해결이 안 되면 화면 오른쪽 아래 🐛 버튼에 연락처를 남겨 주시면 담당자가 확인합니다.',
        en: 'Check the FAQ and Tournament rental first. If it is still unclear, leave your contact in the 🐛 report and the team will get back to you.',
      },
      links: ['faq', 'rental'],
      followups: {
        ko: ['대회 참가 어떻게 해요?'],
        en: ['How do I join a tournament?'],
      },
    },
  ],
};

export default AI_HELP_SITE;
