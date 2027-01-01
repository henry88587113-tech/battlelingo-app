// 2027-01-01 ⚡ 오늘의 10초 문제 — 로그인 없이 첫 화면에서 1초 안에 풀 수 있는 즉석 4지선다.
//   · 문항은 전부 기존 검증 문제은행(한국어 fill-blank·TOPIK 읽기 / 영어 초보자 fill-blank)에서
//     글자 하나 바꾸지 않고 그대로 가져온 것만 쓴다. 새 문제 제작 0 · AI 호출 0 · 서버 호출 0 · ₩0.
//   · 하루(KST)마다 같은 순서로 섞여, 첫 문제가 "오늘의 문제"가 된다. [다음 문제]는 그 순서를 이어 간다.
//   · qa-gate/dwell-20270101-tests.mjs 가 모든 문항이 문제은행과 100% 같은지(보기 4개·정답 1개·중복 0) 검사한다.
//   · 이 파일은 순수 함수만 둔다(브라우저 저장소는 인자로 받는다 — 테스트 가능).

export const INSTANT_QUIZ_SECONDS = 10;
export const INSTANT_QUIZ_STORAGE_KEY = "bl.instantQuiz.v1";
export const INSTANT_QUIZ_LANGS = ["ko", "en"];
export const INSTANT_QUIZ_POINTS_PER_CORRECT = 10;

// ── 한국어 32문항 (fill-blank 28 + TOPIK 읽기 4) ───────────────────────────
export const KO_INSTANT_QUIZ = [
  {"id":"ko-fb-01","source":"ko-fill-blank","level":"beginner","prompt":"저는 아침에 빵___ 먹어요.","choices":["을","를","이","가"],"answer":"을","explanation":"빵은 받침이 있어 목적격 조사 '을'을 씁니다."},
  {"id":"ko-fb-02","source":"ko-fill-blank","level":"beginner","prompt":"이것은 제 책___ 아니에요.","choices":["이","가","의","을"],"answer":"이","explanation":"'책이 아니에요'처럼 서술격 부정문에는 '이/가'를 씁니다."},
  {"id":"ko-fb-03","source":"ko-fill-blank","level":"beginner","prompt":"커피___ 주세요.","choices":["한 잔","한 권","한 명","한 마리"],"answer":"한 잔","explanation":"음료는 '잔'으로 셉니다."},
  {"id":"ko-fb-04","source":"ko-fill-blank","level":"beginner","prompt":"학교___ 갑니다.","choices":["에","의","에게","와"],"answer":"에","explanation":"도착 장소에는 방향 조사 '에'를 씁니다. ‘학교의·학교에게·학교와 갑니다’는 어색합니다."},
  {"id":"ko-fb-05","source":"ko-fill-blank","level":"beginner","prompt":"동생이 어제 학교에 ___.","choices":["갔어요","가요","갈 거예요","가세요"],"answer":"갔어요","explanation":"‘어제’는 지난 일이므로 과거형 ‘갔어요’만 맞습니다."},
  {"id":"ko-fb-06","source":"ko-fill-blank","level":"beginner","prompt":"가방___ 무거워요.","choices":["이","를","에","와"],"answer":"이","explanation":"‘가방’은 받침이 있어 주격 조사 ‘이’를 씁니다."},
  {"id":"ko-fb-07","source":"ko-fill-blank","level":"beginner","prompt":"물을 한 잔 ___.","choices":["마셨어요","마시었어요","마시요","마시어요"],"answer":"마셨어요","explanation":"‘마시다’의 과거형은 ‘마셨어요’입니다. 나머지는 쓰지 않는 형태입니다."},
  {"id":"ko-fb-08","source":"ko-fill-blank","level":"beginner","prompt":"이 옷은 너무 ___.","choices":["비싸요","비싼","비쌌","비싸서"],"answer":"비싸요","explanation":"‘너무’ 뒤에는 형용사 기본형 ‘비싸요’가 옵니다. 나머지는 문장이 끝나지 않습니다."},
  {"id":"ko-fb-09","source":"ko-fill-blank","level":"beginner","prompt":"내일 아침에 비가 ___.","choices":["오겠습니다","왔습니다","왔어요","오셨습니다"],"answer":"오겠습니다","explanation":"‘내일’은 앞으로의 일이므로 ‘오겠습니다’만 맞습니다."},
  {"id":"ko-fb-10","source":"ko-fill-blank","level":"beginner","prompt":"저는 사과___ 좋아해요.","choices":["를","가","이","에"],"answer":"를","explanation":"‘좋아해요’의 대상에는 목적격 조사 ‘를’을 씁니다."},
  {"id":"ko-fb-11","source":"ko-fill-blank","level":"beginner","prompt":"한국어___ 배우고 있어요.","choices":["를","가","에","와"],"answer":"를","explanation":"‘배우다’의 대상에는 목적격 조사 ‘를’을 씁니다."},
  {"id":"ko-fb-12","source":"ko-fill-blank","level":"beginner","prompt":"우리는 주말___ 만나요.","choices":["에","를","가","와"],"answer":"에","explanation":"시간을 나타내는 말에는 조사 ‘에’를 씁니다."},
  {"id":"ko-fb-13","source":"ko-fill-blank","level":"intermediate","prompt":"한국어를 ___ 수 있어요.","choices":["할","한","하는","했"],"answer":"할","explanation":"'-(으)ㄹ 수 있다'는 능력 표현입니다."},
  {"id":"ko-fb-14","source":"ko-fill-blank","level":"intermediate","prompt":"어제 친구를 ___.","choices":["만나요","만났어요","만날 거예요","만나서"],"answer":"만났어요","explanation":"'어제'는 과거이므로 '-았어요'를 씁니다."},
  {"id":"ko-fb-15","source":"ko-fill-blank","level":"intermediate","prompt":"저 사람은 지금 키가 ___.","choices":["커요","크어요","컸어요","클 거예요"],"answer":"커요","explanation":"ㅡ 불규칙 활용: 크다 → 커요. ‘지금’은 현재이므로 ‘커요’만 맞습니다."},
  {"id":"ko-fb-16","source":"ko-fill-blank","level":"intermediate","prompt":"비가 오___ 우산을 쓰세요.","choices":["면","으서","으냐고","자"],"answer":"면","explanation":"조건을 나타내는 '-면'이 자연스럽습니다. ‘오으서·오으냐고·오자’는 성립하지 않습니다."},
  {"id":"ko-fb-17","source":"ko-fill-blank","level":"advanced","prompt":"지난 주말에 집에서 푹 ___.","choices":["쉬어요","쉬었어요","쉴 거예요","쉬지 마세요"],"answer":"쉬었어요","explanation":"‘지난 주말’은 지난 일이므로 과거형 ‘쉬었어요’만 맞습니다."},
  {"id":"ko-fb-18","source":"ko-fill-blank","level":"advanced","prompt":"어제 본 그 영화는 정말 ___.","choices":["재미있었습니다","재미있어서","재미있는","재미있게"],"answer":"재미있었습니다","explanation":"‘어제 본’ 영화이므로 과거형 ‘재미있었습니다’가 문장을 끝맺습니다. 나머지는 뒤에 말이 이어져야 하는 형태입니다."},
  {"id":"ko-fb-19","source":"ko-fill-blank","level":"advanced","prompt":"약속 시간에 늦___ 안 됩니다.","choices":["으면","는","을","기"],"answer":"으면","explanation":"'-으면 안 되다'는 금지 표현입니다. ‘늦는·늦을·늦기 안 됩니다’는 쓰지 않습니다."},
  {"id":"ko-fb-20","source":"ko-fill-blank","level":"intermediate","prompt":"한국어를 배___ 3년이 되었어요.","choices":["운 지","우면","워서","울"],"answer":"운 지","explanation":"‘-(으)ㄴ 지’는 시간의 흐름을 나타냅니다. ‘배운 지’가 맞습니다."},
  {"id":"ko-fb-21","source":"ko-fill-blank","level":"intermediate","prompt":"시험에 합격하___ 매일 공부하고 있어요.","choices":["려고","으려고","러고","으면서"],"answer":"려고","explanation":"목적을 나타내는 ‘-(으)려고’가 알맞습니다. 모음 뒤에는 ‘-려고’만 붙습니다. ‘합격하으려고·합격하러고·합격하으면서’는 쓰지 않는 형태입니다."},
  {"id":"ko-fb-22","source":"ko-fill-blank","level":"intermediate","prompt":"이 동네는 조용한 ___ 교통이 편리합니다.","choices":["반면에","때문에","으로","이라도"],"answer":"반면에","explanation":"앞뒤 내용이 대조되므로 ‘반면에’를 씁니다. ‘조용한으로·조용한이라도·조용한 때문에’는 성립하지 않습니다."},
  {"id":"ko-fb-23","source":"ko-fill-blank","level":"intermediate","prompt":"그는 영어___ 일본어도 잘합니다.","choices":["뿐만 아니라","밖에","에게","을"],"answer":"뿐만 아니라","explanation":"‘-뿐만 아니라 …도’로 추가를 나타냅니다. ‘영어밖에·영어에게·영어을’은 ‘일본어도 잘합니다’와 이어지지 않습니다."},
  {"id":"ko-fb-24","source":"ko-fill-blank","level":"intermediate","prompt":"은행에 간 ___ 우체국에도 들렀어요.","choices":["김에","는 바람에","기 때문에","는 동안"],"answer":"김에","explanation":"어떤 일을 하는 기회에 다른 일도 함을 나타내는 ‘-은 김에’가 맞습니다. ‘간는 바람에·간기 때문에·간는 동안’은 이어지지 않습니다."},
  {"id":"ko-fb-25","source":"ko-fill-blank","level":"advanced","prompt":"약속을 한 ___ 반드시 지켜야 한다.","choices":["이상","으로","에 의해","로서"],"answer":"이상","explanation":"‘-(으)ㄴ 이상’은 앞의 사실이 전제가 됨을 나타냅니다. ‘한으로·한에 의해·한로서’는 성립하지 않습니다."},
  {"id":"ko-fb-26","source":"ko-fill-blank","level":"advanced","prompt":"이 약은 식사 ___ 드세요.","choices":["후에","에게","으로","에서"],"answer":"후에","explanation":"시간의 순서를 나타내는 ‘후에’가 알맞습니다."},
  {"id":"ko-fb-27","source":"ko-fill-blank","level":"advanced","prompt":"그는 준비를 철저히 한 ___ 좋은 결과를 얻었다.","choices":["덕분에","한데","면서","자마자"],"answer":"덕분에","explanation":"좋은 결과의 이유에는 ‘덕분에’를 씁니다. ‘한 한데·한 면서·한 자마자’는 이어지지 않습니다."},
  {"id":"ko-fb-28","source":"ko-fill-blank","level":"advanced","prompt":"숙제를 ___ 텔레비전을 볼 수 있어요.","choices":["끝내야","끝내는","끝내지","끝냄"],"answer":"끝내야","explanation":"‘-아/어야’는 앞의 조건이 꼭 필요함을 나타냅니다. ‘끝내는·끝내지·끝냄’은 뒤 문장과 이어지지 않습니다."},
  {"id":"ko-topik-01","source":"ko-topik","bankId":"TY1-02","level":"beginner","prompt":"‘크다’와 반대되는 말을 고르십시오.","choices":["많다","높다","작다","길다"],"answer":"작다","explanation":"‘크다’의 반대말은 ‘작다’입니다."},
  {"id":"ko-topik-02","source":"ko-topik","bankId":"TY1-12","level":"beginner","prompt":"‘많다’와 반대되는 말을 고르십시오.","choices":["적다","넓다","짧다","낮다"],"answer":"적다","explanation":"‘많다’의 반대말은 ‘적다’입니다."},
  {"id":"ko-topik-03","source":"ko-topik","bankId":"TY1-14","level":"beginner","prompt":"‘길다’와 반대되는 말을 고르십시오.","choices":["넓다","짧다","높다","무겁다"],"answer":"짧다","explanation":"‘길다’의 반대말은 ‘짧다’입니다."},
  {"id":"ko-topik-04","source":"ko-topik","bankId":"TY1-21","level":"beginner","prompt":"‘기쁘다’와 의미가 비슷한 것을 고르십시오.","choices":["즐겁다","슬프다","무섭다","피곤하다"],"answer":"즐겁다","explanation":"‘기쁘다’와 ‘즐겁다’는 비슷한 뜻입니다."},
];

export const EN_INSTANT_QUIZ = [
  {"id":"en-fb-01","source":"en-beginner","bankId":"en-beg-fb-p01","level":"beginner","prompt":"He ___ to school every morning.","choices":["goes","go","going","to go"],"answer":"goes","hint":"그는 매일 아침 학교에 가요."},
  {"id":"en-fb-02","source":"en-beginner","bankId":"en-beg-fb-p02","level":"beginner","prompt":"My sister ___ a red bike.","choices":["has","have","having","to have"],"answer":"has","hint":"내 여동생은 빨간 자전거를 가지고 있어요."},
  {"id":"en-fb-03","source":"en-beginner","bankId":"en-beg-fb-p03","level":"beginner","prompt":"There ___ a cat under the table.","choices":["is","are","am","be"],"answer":"is","hint":"탁자 밑에 고양이가 한 마리 있어요."},
  {"id":"en-fb-04","source":"en-beginner","bankId":"en-beg-fb-p04","level":"beginner","prompt":"We ___ soccer after school.","choices":["play","plays","playing","to play"],"answer":"play","hint":"우리는 방과 후에 축구를 해요."},
  {"id":"en-fb-05","source":"en-beginner","bankId":"en-beg-fb-p05","level":"beginner","prompt":"___ apple a day is good for you.","choices":["An","A","Two","Much"],"answer":"An","hint":"하루에 사과 하나는 몸에 좋아요."},
  {"id":"en-fb-06","source":"en-beginner","bankId":"en-beg-fb-p06","level":"beginner","prompt":"This is ___ pencil.","choices":["my","me","I","mine"],"answer":"my","hint":"이것은 내 연필이에요."},
  {"id":"en-fb-07","source":"en-beginner","bankId":"en-beg-fb-p07","level":"beginner","prompt":"She is afraid ___ dogs.","choices":["of","on","at","for"],"answer":"of","hint":"그녀는 개를 무서워해요."},
  {"id":"en-fb-08","source":"en-beginner","bankId":"en-beg-fb-p08","level":"beginner","prompt":"I go to school ___ bus.","choices":["by","in","on","with"],"answer":"by","hint":"나는 버스로 학교에 가요."},
  {"id":"en-fb-09","source":"en-beginner","bankId":"en-beg-fb-p09","level":"beginner","prompt":"He is good ___ math.","choices":["at","in","on","of"],"answer":"at","hint":"그는 수학을 잘해요."},
  {"id":"en-fb-10","source":"en-beginner","bankId":"en-beg-fb-p11","level":"beginner","prompt":"We have ___ orange in the fridge.","choices":["an","a","two","much"],"answer":"an","hint":"냉장고에 오렌지가 하나 있어요."},
  {"id":"en-fb-11","source":"en-beginner","bankId":"en-beg-fb-p12","level":"beginner","prompt":"My shoes ___ dirty.","choices":["are","is","am","be"],"answer":"are","hint":"내 신발이 더러워요."},
  {"id":"en-fb-12","source":"en-beginner","bankId":"en-beg-fb-p13","level":"beginner","prompt":"She ___ her homework now.","choices":["is doing","do","does","did"],"answer":"is doing","hint":"그녀는 지금 숙제를 하고 있어요."},
  {"id":"en-fb-13","source":"en-beginner","bankId":"en-beg-fb-p14","level":"beginner","prompt":"I want ___ water, please.","choices":["some","any","many","a few"],"answer":"some","hint":"물 좀 주세요."},
  {"id":"en-fb-14","source":"en-beginner","bankId":"en-beg-fb-p15","level":"beginner","prompt":"My father ___ TV every evening.","choices":["watches","watch","watching","to watch"],"answer":"watches","hint":"아버지는 매일 저녁 TV를 보세요."},
  {"id":"en-fb-15","source":"en-beginner","bankId":"en-beg-fb-p17","level":"beginner","prompt":"___ you like apples?","choices":["Do","Does","Is","Are"],"answer":"Do","hint":"너는 사과를 좋아하니?"},
  {"id":"en-fb-16","source":"en-beginner","bankId":"en-beg-fb-p18","level":"beginner","prompt":"It ___ raining now.","choices":["is","are","do","does"],"answer":"is","hint":"지금 비가 오고 있어요."},
  {"id":"en-fb-17","source":"en-beginner","bankId":"en-beg-fb-p19","level":"beginner","prompt":"She can ___ very fast.","choices":["run","runs","running","ran"],"answer":"run","hint":"그녀는 아주 빨리 달릴 수 있어요."},
  {"id":"en-fb-18","source":"en-beginner","bankId":"en-beg-fb-p20","level":"beginner","prompt":"We ___ to the park yesterday.","choices":["went","go","goes","going"],"answer":"went","hint":"우리는 어제 공원에 갔어요."},
  {"id":"en-fb-19","source":"en-beginner","bankId":"en-beg-fb-p21","level":"beginner","prompt":"I am taller ___ my sister.","choices":["than","then","that","as"],"answer":"than","hint":"나는 여동생보다 키가 커요."},
  {"id":"en-fb-20","source":"en-beginner","bankId":"en-beg-fb-p23","level":"beginner","prompt":"Please give ___ the ball.","choices":["me","I","my","mine"],"answer":"me","hint":"나에게 공을 주세요."},
  {"id":"en-fb-21","source":"en-beginner","bankId":"en-beg-fb-p24","level":"beginner","prompt":"Please put the milk ___ the fridge.","choices":["in","on","at","of"],"answer":"in","hint":"우유를 냉장고에 넣어 주세요."},
  {"id":"en-fb-22","source":"en-beginner","bankId":"en-beg-fb-p26","level":"beginner","prompt":"He is the ___ boy in our class.","choices":["tallest","tall","taller","most tall"],"answer":"tallest","hint":"그는 우리 반에서 키가 가장 큰 소년이에요."},
  {"id":"en-fb-23","source":"en-beginner","bankId":"en-beg-fb-p28","level":"beginner","prompt":"She goes to bed ___ nine.","choices":["at","in","on","to"],"answer":"at","hint":"그녀는 아홉 시에 잠자리에 들어요."},
  {"id":"en-fb-24","source":"en-beginner","bankId":"en-beg-fb-p30","level":"beginner","prompt":"The players are ready ___ the game.","choices":["for","to","at","of"],"answer":"for","hint":"선수들은 경기 준비가 되었어요."},
  {"id":"en-fb-25","source":"en-beginner","bankId":"en-beg-fb-f01","level":"beginner","prompt":"The children ___ in the yard.","choices":["are playing","is playing","are play","playing"],"answer":"are playing","hint":"아이들이 마당에서 놀고 있어요."},
  {"id":"en-fb-26","source":"en-beginner","bankId":"en-beg-fb-f02","level":"beginner","prompt":"She ___ a letter last night.","choices":["wrote","write","writes","writing"],"answer":"wrote","hint":"그녀는 어젯밤 편지를 썼어요."},
  {"id":"en-fb-27","source":"en-beginner","bankId":"en-beg-fb-f03","level":"beginner","prompt":"My brother is ___ than me.","choices":["taller","tall","tallest","more tall"],"answer":"taller","hint":"내 남동생은 나보다 키가 커요."},
  {"id":"en-fb-28","source":"en-beginner","bankId":"en-beg-fb-f06","level":"beginner","prompt":"She is ___ the bus stop.","choices":["at","in","on","of"],"answer":"at","hint":"그녀는 버스 정류장에 있어요."},
  {"id":"en-fb-29","source":"en-beginner","bankId":"en-beg-fb-f07","level":"beginner","prompt":"I will see you ___ Monday.","choices":["on","in","at","to"],"answer":"on","hint":"월요일에 만나요."},
  {"id":"en-fb-30","source":"en-beginner","bankId":"en-beg-fb-f08","level":"beginner","prompt":"There ___ many people in the park.","choices":["are","is","am","be"],"answer":"are","hint":"공원에 사람이 많아요."},
  {"id":"en-fb-31","source":"en-beginner","bankId":"en-beg-fb-f13","level":"beginner","prompt":"I ___ my keys this morning.","choices":["lost","lose","loses","losing"],"answer":"lost","hint":"나는 오늘 아침 열쇠를 잃어버렸어요."},
  {"id":"en-fb-32","source":"en-beginner","bankId":"en-beg-fb-f15","level":"beginner","prompt":"Please be quiet. The baby ___ now.","choices":["is sleeping","sleep","sleeping","slept"],"answer":"is sleeping","hint":"조용히 해 주세요. 아기가 자고 있어요."},
  {"id":"en-fb-33","source":"en-beginner","bankId":"en-beg-fb-f16","level":"beginner","prompt":"I have two ___ in my bag.","choices":["books","book","a book","booking"],"answer":"books","hint":"내 가방에 책이 두 권 있어요."},
  {"id":"en-fb-34","source":"en-beginner","bankId":"en-beg-fb-f17","level":"beginner","prompt":"My sister can ___ the piano.","choices":["play","plays","playing","played"],"answer":"play","hint":"내 여동생은 피아노를 칠 수 있어요."},
  {"id":"en-fb-35","source":"en-beginner","bankId":"en-beg-fb-f19","level":"beginner","prompt":"He ___ his homework yesterday.","choices":["finished","finish","finishes","finishing"],"answer":"finished","hint":"그는 어제 숙제를 끝냈어요."},
  {"id":"en-fb-36","source":"en-beginner","bankId":"en-beg-fb-f22","level":"beginner","prompt":"My father ___ tea every morning.","choices":["drinks","drink","drinking","to drink"],"answer":"drinks","hint":"아버지는 매일 아침 차를 마셔요."},
  {"id":"en-fb-37","source":"en-beginner","bankId":"en-beg-fb-f23","level":"beginner","prompt":"We ___ to the zoo last Sunday.","choices":["went","go","goes","going"],"answer":"went","hint":"우리는 지난 일요일에 동물원에 갔어요."},
  {"id":"en-fb-38","source":"en-beginner","bankId":"en-beg-fb-f24","level":"beginner","prompt":"She is very good ___ drawing.","choices":["at","in","on","for"],"answer":"at","hint":"그녀는 그림을 아주 잘 그려요."},
  {"id":"en-fb-39","source":"en-beginner","bankId":"en-beg-fb-f25","level":"beginner","prompt":"I am waiting ___ my friend.","choices":["for","at","to","of"],"answer":"for","hint":"나는 친구를 기다리고 있어요."},
  {"id":"en-fb-40","source":"en-beginner","bankId":"en-beg-fb-f26","level":"beginner","prompt":"The cat is ___ the sofa.","choices":["on","in","at","of"],"answer":"on","hint":"고양이가 소파 위에 있어요."},
  {"id":"en-fb-41","source":"en-beginner","bankId":"en-beg-fb-f27","level":"beginner","prompt":"He was born ___ 2010.","choices":["in","on","at","to"],"answer":"in","hint":"그는 2010년에 태어났어요."},
  {"id":"en-fb-42","source":"en-beginner","bankId":"en-beg-fb-f28","level":"beginner","prompt":"I would like ___ cup of tea.","choices":["a","an","some","many"],"answer":"a","hint":"차 한 잔 주세요."},
];

export const INSTANT_QUIZ_BANK = { ko: KO_INSTANT_QUIZ, en: EN_INSTANT_QUIZ };

// ── 날짜·난수(하루 고정 순서) ──────────────────────────────────────────────
// 한국 시간(KST = UTC+9) 기준 YYYY-MM-DD. 서버 시간대와 무관하게 같은 날은 같은 문제가 된다.
export function kstDateString(now = new Date()) {
  const t = now instanceof Date ? now.getTime() : Number(now);
  return new Date(t + 9 * 3600 * 1000).toISOString().slice(0, 10);
}

export function hashSeed(text) {
  const s = String(text ?? "");
  let h = 2166136261;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function seededShuffle(list, seed) {
  const out = Array.isArray(list) ? list.slice() : [];
  const rnd = mulberry32(seed);
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rnd() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function normalizeInstantLang(lang) {
  return lang === "en" ? "en" : "ko";
}

// 그날 그 언어의 문제 순서(같은 날·같은 언어 → 항상 같음).
// 초급(초1·70대도 바로 풀 수 있는 것)을 앞에 두고, 그 뒤에 중·고급을 섞어 이어 붙인다.
// → 그날의 첫 문제("오늘의 10초 문제")는 언제나 초급이라 누구나 3초 안에 시작할 수 있다.
export function dailyQuizOrder(lang, dateStr) {
  const key = normalizeInstantLang(lang);
  const bank = INSTANT_QUIZ_BANK[key] || [];
  const easy = bank.filter((q) => q.level === "beginner");
  const rest = bank.filter((q) => q.level !== "beginner");
  return [
    ...seededShuffle(easy, hashSeed(`${dateStr}:${key}:easy`)),
    ...seededShuffle(rest, hashSeed(`${dateStr}:${key}:rest`)),
  ];
}

// index번째 문제(0부터, 문제 수를 넘으면 처음으로 돌아간다).
export function instantQuizQuestion(lang, index = 0, dateStr) {
  const order = dailyQuizOrder(lang, dateStr);
  if (!order.length) return null;
  const n = order.length;
  const i = ((Math.trunc(Number(index) || 0) % n) + n) % n;
  return order[i];
}

export function isInstantCorrect(question, choice) {
  return Boolean(question) && choice !== null && choice !== undefined && choice === question.answer;
}

// ── 오늘의 미니 점수·연속 정답(브라우저 localStorage · 서버 저장 0) ─────────
export function emptyLangStats() {
  return { streak: 0, best: 0, correct: 0, answered: 0 };
}

export function emptyInstantStats(date = kstDateString()) {
  return { date, ko: emptyLangStats(), en: emptyLangStats() };
}

function clampCount(value) {
  const n = Math.trunc(Number(value) || 0);
  return n > 0 ? n : 0;
}

export function normalizeInstantStats(raw, date = kstDateString()) {
  if (!raw || typeof raw !== "object" || raw.date !== date) return emptyInstantStats(date);
  const readLang = (v) => ({
    streak: clampCount(v?.streak),
    best: clampCount(v?.best),
    correct: clampCount(v?.correct),
    answered: clampCount(v?.answered),
  });
  return { date, ko: readLang(raw.ko), en: readLang(raw.en) };
}

function safeStorage(storage) {
  if (storage) return storage;
  try {
    return typeof globalThis !== "undefined" ? globalThis.localStorage : undefined;
  } catch {
    return undefined;
  }
}

export function readInstantStats(now = new Date(), storage) {
  const date = kstDateString(now);
  try {
    const s = safeStorage(storage);
    const raw = s && typeof s.getItem === "function" ? s.getItem(INSTANT_QUIZ_STORAGE_KEY) : null;
    return normalizeInstantStats(raw ? JSON.parse(raw) : null, date);
  } catch {
    return emptyInstantStats(date);
  }
}

// 정답 1개 → 연속 +1 · 오답/시간초과 → 연속 0(오늘 최고 연속은 best에 남음). 날짜가 바뀌면 새로 시작.
export function recordInstantAnswer(stats, lang, correct, date = kstDateString()) {
  const base = normalizeInstantStats(stats, date);
  const key = normalizeInstantLang(lang);
  const cur = base[key];
  const streak = correct ? cur.streak + 1 : 0;
  return {
    ...base,
    [key]: {
      streak,
      best: Math.max(cur.best, streak),
      correct: cur.correct + (correct ? 1 : 0),
      answered: cur.answered + 1,
    },
  };
}

export function instantScoreOf(langStats) {
  return (clampCount(langStats?.correct)) * INSTANT_QUIZ_POINTS_PER_CORRECT;
}

export function writeInstantStats(stats, storage) {
  try {
    const s = safeStorage(storage);
    if (s && typeof s.setItem === "function") s.setItem(INSTANT_QUIZ_STORAGE_KEY, JSON.stringify(stats));
  } catch {
    /* 저장소 장애 — 오늘의 점수만 기억 못 할 뿐 퀴즈는 그대로 진행 */
  }
  return stats;
}
