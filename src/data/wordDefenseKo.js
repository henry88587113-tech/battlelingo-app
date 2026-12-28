/**
 * 👾 몬스터 단어 막기 (Word Defense) — 말문클릭 한국어 학습 문제은행
 *
 * 2026-12-28 정식 탑재 — 샘플(downloads/game-samples-20261228/03_word_defense.html)의 문제를 크게 늘리고
 * 모든 문항이 **정답 정확히 1개**가 되도록 정리한 단일 원본.
 *
 *  · WD_TENSE_BANK  : 과거(15) · 현재(15) · 미래(15) = 45문항 — 시제 단서가 분명한 자연스러운 한국어 문장
 *  · WD_MEANING_BANK: 영어 낱말·표현 → 한국어 뜻 3지선다 66문항 — answer(정답) 는 wrong(오답) 과 절대 겹치지 않는다
 *
 *  · 내용(한국어 문장·한국어 뜻)은 학습 내용이라 화면 언어와 상관없이 그대로 쓴다.
 *    화면 문구(점수·과거/현재/미래 등)는 p23-word-defense-translations.js 의 10개 언어를 쓴다.
 *  · 유료 API 0원 — 읽어주기는 브라우저 내장 speechSynthesis 만 사용한다.
 */

export const WD_TENSE_KEYS = ["past", "present", "future"];

export const WD_TENSE_BANK = {
  past: [
    "어제 학교에 갔어요.",
    "어제 친구랑 밥을 먹었어요.",
    "지난주에 영화를 봤어요.",
    "작년에 부산에 갔어요.",
    "어젯밤에 일기를 썼어요.",
    "그저께 책을 읽었어요.",
    "아침에 우유를 마셨어요.",
    "어제 도서관에서 공부했어요.",
    "지난달에 생일 파티를 했어요.",
    "어제 비가 많이 왔어요.",
    "아까 숙제를 끝냈어요.",
    "어제 선생님을 만났어요.",
    "지난 주말에 축구를 했어요.",
    "어렸을 때 고양이를 키웠어요.",
    "어제 김치찌개를 만들었어요.",
  ],
  present: [
    "지금 밥을 먹고 있어요.",
    "매일 학교에 가요.",
    "오늘 도서관에서 공부해요.",
    "지금 비가 와요.",
    "보통 아침 일곱 시에 일어나요.",
    "지금 노래를 부르고 있어요.",
    "매일 일기를 써요.",
    "오늘 친구를 만나요.",
    "지금 차를 마시고 있어요.",
    "주말마다 운동을 해요.",
    "항상 아침을 꼭 먹어요.",
    "지금 창문을 여는 중이에요.",
    "보통 지하철을 타요.",
    "오늘은 날씨가 좋아요.",
    "매주 일요일에 빨래를 해요.",
  ],
  future: [
    "내일 학교에 갈 거예요.",
    "주말에 축구를 할 거예요.",
    "내일 친구를 만날 거예요.",
    "곧 비가 올 거예요.",
    "다음 주에 여행을 갈 거예요.",
    "내일 숙제를 할 거예요.",
    "올여름에 바다에 갈 거예요.",
    "모레 시험을 볼 거예요.",
    "내일 아침에 운동할 거예요.",
    "다음 달에 이사를 갈 거예요.",
    "저녁에 피자를 먹을 거예요.",
    "주말에 부모님께 전화할 거예요.",
    "내일 오후에 회의가 있을 거예요.",
    "금요일에 친구들이 올 거예요.",
    "올겨울에 스키를 탈 거예요.",
  ],
};

/**
 * 영어 낱말·표현 → 한국어 뜻 (3지선다)
 *   prompt: 화면에 크게 보여 주는 영어 낱말/표현
 *   answer: 한국어 정답 (정확히 1개)
 *   wrong : 오답 2개 (answer·서로·정답과 모두 달라야 한다)
 */
export const WD_MEANING_BANK = [
  // ── 명사 (24) ─────────────────────────────────────────────
  { prompt: "apple", answer: "사과", wrong: ["바나나", "포도"] },
  { prompt: "book", answer: "책", wrong: ["공책", "연필"] },
  { prompt: "water", answer: "물", wrong: ["불", "밥"] },
  { prompt: "school", answer: "학교", wrong: ["병원", "시장"] },
  { prompt: "cat", answer: "고양이", wrong: ["강아지", "토끼"] },
  { prompt: "dog", answer: "강아지", wrong: ["고양이", "호랑이"] },
  { prompt: "milk", answer: "우유", wrong: ["주스", "빵"] },
  { prompt: "bread", answer: "빵", wrong: ["밥", "떡"] },
  { prompt: "chair", answer: "의자", wrong: ["책상", "침대"] },
  { prompt: "train", answer: "기차", wrong: ["버스", "비행기"] },
  { prompt: "flower", answer: "꽃", wrong: ["나무", "풀"] },
  { prompt: "sun", answer: "해", wrong: ["달", "별"] },
  { prompt: "rain", answer: "비", wrong: ["눈", "바람"] },
  { prompt: "winter", answer: "겨울", wrong: ["여름", "봄"] },
  { prompt: "morning", answer: "아침", wrong: ["점심", "저녁"] },
  { prompt: "friend", answer: "친구", wrong: ["가족", "이웃"] },
  { prompt: "teacher", answer: "선생님", wrong: ["학생", "의사"] },
  { prompt: "hospital", answer: "병원", wrong: ["약국", "은행"] },
  { prompt: "market", answer: "시장", wrong: ["도서관", "공원"] },
  { prompt: "phone", answer: "전화기", wrong: ["텔레비전", "냉장고"] },
  { prompt: "bag", answer: "가방", wrong: ["신발", "모자"] },
  { prompt: "kitchen", answer: "부엌", wrong: ["화장실", "거실"] },
  { prompt: "sea", answer: "바다", wrong: ["강", "산"] },
  { prompt: "umbrella", answer: "우산", wrong: ["장갑", "양말"] },
  // ── 동사 (14) ─────────────────────────────────────────────
  { prompt: "run", answer: "달리다", wrong: ["자다", "먹다"] },
  { prompt: "eat", answer: "먹다", wrong: ["마시다", "보다"] },
  { prompt: "sleep", answer: "자다", wrong: ["일어나다", "놀다"] },
  { prompt: "drink", answer: "마시다", wrong: ["먹다", "타다"] },
  { prompt: "read", answer: "읽다", wrong: ["쓰다", "듣다"] },
  { prompt: "write", answer: "쓰다", wrong: ["읽다", "그리다"] },
  { prompt: "listen", answer: "듣다", wrong: ["말하다", "보다"] },
  { prompt: "speak", answer: "말하다", wrong: ["듣다", "걷다"] },
  { prompt: "buy", answer: "사다", wrong: ["팔다", "주다"] },
  { prompt: "give", answer: "주다", wrong: ["받다", "잡다"] },
  { prompt: "walk", answer: "걷다", wrong: ["뛰다", "앉다"] },
  { prompt: "sit", answer: "앉다", wrong: ["서다", "눕다"] },
  { prompt: "open", answer: "열다", wrong: ["닫다", "잠그다"] },
  { prompt: "wash", answer: "씻다", wrong: ["닦다", "입다"] },
  // ── 형용사·색 (12) ────────────────────────────────────────
  { prompt: "big", answer: "큰", wrong: ["작은", "빠른"] },
  { prompt: "small", answer: "작은", wrong: ["큰", "긴"] },
  { prompt: "happy", answer: "행복한", wrong: ["슬픈", "피곤한"] },
  { prompt: "sad", answer: "슬픈", wrong: ["기쁜", "화난"] },
  { prompt: "fast", answer: "빠른", wrong: ["느린", "조용한"] },
  { prompt: "slow", answer: "느린", wrong: ["빠른", "더운"] },
  { prompt: "hot", answer: "뜨거운", wrong: ["차가운", "따뜻한"] },
  { prompt: "cold", answer: "차가운", wrong: ["뜨거운", "따뜻한"] },
  { prompt: "new", answer: "새로운", wrong: ["오래된", "같은"] },
  { prompt: "many", answer: "많은", wrong: ["적은", "없는"] },
  { prompt: "red", answer: "빨간색", wrong: ["파란색", "노란색"] },
  { prompt: "blue", answer: "파란색", wrong: ["빨간색", "초록색"] },
  // ── 인사·표현 (16) ────────────────────────────────────────
  { prompt: "hello", answer: "안녕하세요", wrong: ["감사합니다", "죄송합니다"] },
  { prompt: "thank you", answer: "고마워요", wrong: ["미안해요", "괜찮아요"] },
  { prompt: "sorry", answer: "미안해요", wrong: ["고마워요", "반가워요"] },
  { prompt: "good morning", answer: "좋은 아침이에요", wrong: ["잘 자요", "안녕히 가세요"] },
  { prompt: "good night", answer: "잘 자요", wrong: ["좋은 아침이에요", "맛있게 드세요"] },
  { prompt: "excuse me", answer: "실례합니다", wrong: ["축하합니다", "환영합니다"] },
  { prompt: "nice to meet you", answer: "만나서 반가워요", wrong: ["다음에 봐요", "안녕히 계세요"] },
  { prompt: "see you tomorrow", answer: "내일 봐요", wrong: ["어제 봐요", "매일 봐요"] },
  { prompt: "how much is it?", answer: "얼마예요?", wrong: ["몇 시예요?", "어디예요?"] },
  { prompt: "I'm hungry", answer: "배고파요", wrong: ["배불러요", "목말라요"] },
  { prompt: "I'm thirsty", answer: "목말라요", wrong: ["배고파요", "졸려요"] },
  { prompt: "it's delicious", answer: "맛있어요", wrong: ["맛없어요", "매워요"] },
  { prompt: "please help me", answer: "도와주세요", wrong: ["기다려주세요", "불러주세요"] },
  { prompt: "congratulations", answer: "축하해요", wrong: ["미안해요", "고마워요"] },
  { prompt: "welcome", answer: "환영합니다", wrong: ["실례합니다", "안녕히 가세요"] },
  { prompt: "good luck", answer: "행운을 빌어요", wrong: ["조심하세요", "축하해요"] },
];
