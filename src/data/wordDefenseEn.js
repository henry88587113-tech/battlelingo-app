/**
 * 👾 몬스터 단어 막기 (Word Defense) — 영고 영어 학습 문제은행
 *
 * 2026-12-28 정식 탑재 — 샘플(downloads/game-samples-20261228/03_word_defense.html)의 문제를 크게 늘리고
 * 모든 문항이 **정답 정확히 1개**가 되도록 정리한 단일 원본.
 *
 *  · WD_TENSE_BANK  : Past(15) · Present(15) · Future(15) = 45문항 — 시제 단서가 분명한 자연스러운 영어 문장
 *  · WD_MEANING_BANK: 한국어 낱말·표현 → 영어 뜻 3지선다 66문항 — answer(정답) 는 wrong(오답) 과 절대 겹치지 않는다
 *
 *  · 내용(영어 문장·영어 선택지)은 학습 내용이라 화면 언어와 상관없이 그대로 쓴다.
 *    화면 문구(점수·Past/Present/Future 등)는 i18n-messages/wordDefense.js 의 7개 언어를 쓴다.
 *  · 유료 API 0원 — 읽어주기는 브라우저 내장 speechSynthesis 만 사용한다.
 */

export const WD_TENSE_KEYS = ["past", "present", "future"];

export const WD_TENSE_BANK = {
  past: [
    "I went to school yesterday.",
    "We watched a movie last night.",
    "She ate lunch an hour ago.",
    "He played soccer yesterday.",
    "I finished my homework.",
    "They visited Grandma last week.",
    "I wrote a letter yesterday.",
    "It rained last night.",
    "We studied English together yesterday.",
    "She called her mom this morning.",
    "I bought a new phone last month.",
    "They moved to Seoul two years ago.",
    "He cleaned his room last Saturday.",
    "We cooked dinner together last night.",
    "I saw a rainbow yesterday afternoon.",
  ],
  present: [
    "I go to school every day.",
    "She eats lunch at noon.",
    "We watch TV every evening.",
    "He plays soccer on Saturdays.",
    "I do my homework after dinner.",
    "They sing a song every morning.",
    "I read a book every night.",
    "It is sunny today.",
    "She always brushes her teeth before bed.",
    "My dad works at a hospital.",
    "We usually walk to school.",
    "He studies English on Mondays.",
    "The sun rises in the east.",
    "I drink two cups of water every day.",
    "They live in Busan.",
  ],
  future: [
    "I will go to school tomorrow.",
    "She will eat lunch soon.",
    "We will watch a movie tonight.",
    "He will play soccer tomorrow.",
    "I will do my homework later.",
    "They will visit Grandma next week.",
    "It will rain tomorrow.",
    "I will read this book tonight.",
    "We are going to have a party on Friday.",
    "She will call you after school.",
    "I will buy a gift for my mom this weekend.",
    "They will travel to Jeju next month.",
    "He is going to study math tonight.",
    "We will meet at the station at six.",
    "I am going to learn the guitar next year.",
  ],
};

/**
 * 한국어 낱말·표현 → 영어 뜻 (3지선다)
 *   prompt: 화면에 크게 보여 주는 한국어 낱말/표현
 *   answer: 영어 정답 (정확히 1개)
 *   wrong : 오답 2개 (answer·서로·정답과 모두 달라야 한다)
 */
export const WD_MEANING_BANK = [
  // ── 명사 (24) ─────────────────────────────────────────────
  { prompt: "사과", answer: "apple", wrong: ["banana", "grape"] },
  { prompt: "책", answer: "book", wrong: ["notebook", "pencil"] },
  { prompt: "물", answer: "water", wrong: ["fire", "rice"] },
  { prompt: "학교", answer: "school", wrong: ["hospital", "market"] },
  { prompt: "고양이", answer: "cat", wrong: ["dog", "rabbit"] },
  { prompt: "강아지", answer: "dog", wrong: ["cat", "tiger"] },
  { prompt: "우유", answer: "milk", wrong: ["juice", "bread"] },
  { prompt: "빵", answer: "bread", wrong: ["rice", "cake"] },
  { prompt: "의자", answer: "chair", wrong: ["desk", "bed"] },
  { prompt: "기차", answer: "train", wrong: ["bus", "plane"] },
  { prompt: "꽃", answer: "flower", wrong: ["tree", "grass"] },
  { prompt: "해", answer: "sun", wrong: ["moon", "star"] },
  { prompt: "비", answer: "rain", wrong: ["snow", "wind"] },
  { prompt: "겨울", answer: "winter", wrong: ["summer", "spring"] },
  { prompt: "아침", answer: "morning", wrong: ["lunch", "evening"] },
  { prompt: "친구", answer: "friend", wrong: ["family", "neighbor"] },
  { prompt: "선생님", answer: "teacher", wrong: ["student", "doctor"] },
  { prompt: "병원", answer: "hospital", wrong: ["pharmacy", "bank"] },
  { prompt: "시장", answer: "market", wrong: ["library", "park"] },
  { prompt: "전화기", answer: "phone", wrong: ["television", "refrigerator"] },
  { prompt: "가방", answer: "bag", wrong: ["shoes", "hat"] },
  { prompt: "부엌", answer: "kitchen", wrong: ["bathroom", "living room"] },
  { prompt: "바다", answer: "sea", wrong: ["river", "mountain"] },
  { prompt: "우산", answer: "umbrella", wrong: ["gloves", "socks"] },
  // ── 동사 (14) ─────────────────────────────────────────────
  { prompt: "달리다", answer: "run", wrong: ["sleep", "eat"] },
  { prompt: "먹다", answer: "eat", wrong: ["drink", "see"] },
  { prompt: "자다", answer: "sleep", wrong: ["wake up", "play"] },
  { prompt: "마시다", answer: "drink", wrong: ["eat", "ride"] },
  { prompt: "읽다", answer: "read", wrong: ["write", "listen"] },
  { prompt: "쓰다", answer: "write", wrong: ["read", "draw"] },
  { prompt: "듣다", answer: "listen", wrong: ["speak", "see"] },
  { prompt: "말하다", answer: "speak", wrong: ["listen", "walk"] },
  { prompt: "사다", answer: "buy", wrong: ["sell", "give"] },
  { prompt: "주다", answer: "give", wrong: ["receive", "catch"] },
  { prompt: "걷다", answer: "walk", wrong: ["run", "sit"] },
  { prompt: "앉다", answer: "sit", wrong: ["stand", "lie down"] },
  { prompt: "열다", answer: "open", wrong: ["close", "lock"] },
  { prompt: "씻다", answer: "wash", wrong: ["wipe", "wear"] },
  // ── 형용사·색 (12) ────────────────────────────────────────
  { prompt: "큰", answer: "big", wrong: ["small", "fast"] },
  { prompt: "작은", answer: "small", wrong: ["big", "long"] },
  { prompt: "행복한", answer: "happy", wrong: ["sad", "tired"] },
  { prompt: "슬픈", answer: "sad", wrong: ["glad", "angry"] },
  { prompt: "빠른", answer: "fast", wrong: ["slow", "quiet"] },
  { prompt: "느린", answer: "slow", wrong: ["fast", "hot"] },
  { prompt: "뜨거운", answer: "hot", wrong: ["cold", "warm"] },
  { prompt: "차가운", answer: "cold", wrong: ["hot", "warm"] },
  { prompt: "새로운", answer: "new", wrong: ["old", "same"] },
  { prompt: "많은", answer: "many", wrong: ["few", "none"] },
  { prompt: "빨간색", answer: "red", wrong: ["blue", "yellow"] },
  { prompt: "파란색", answer: "blue", wrong: ["red", "green"] },
  // ── 인사·표현 (16) ────────────────────────────────────────
  { prompt: "안녕하세요", answer: "Hello", wrong: ["Thank you", "Sorry"] },
  { prompt: "고마워요", answer: "Thank you", wrong: ["Sorry", "That's okay"] },
  { prompt: "미안해요", answer: "Sorry", wrong: ["Thank you", "Nice to meet you"] },
  { prompt: "좋은 아침이에요", answer: "Good morning", wrong: ["Good night", "Goodbye"] },
  { prompt: "잘 자요", answer: "Good night", wrong: ["Good morning", "Enjoy your meal"] },
  { prompt: "실례합니다", answer: "Excuse me", wrong: ["Congratulations", "Welcome"] },
  { prompt: "만나서 반가워요", answer: "Nice to meet you", wrong: ["See you later", "Goodbye"] },
  { prompt: "내일 봐요", answer: "See you tomorrow", wrong: ["See you yesterday", "See you every day"] },
  { prompt: "얼마예요?", answer: "How much is it?", wrong: ["What time is it?", "Where is it?"] },
  { prompt: "배고파요", answer: "I'm hungry", wrong: ["I'm full", "I'm thirsty"] },
  { prompt: "목말라요", answer: "I'm thirsty", wrong: ["I'm hungry", "I'm sleepy"] },
  { prompt: "맛있어요", answer: "It's delicious", wrong: ["It's not tasty", "It's spicy"] },
  { prompt: "도와주세요", answer: "Please help me", wrong: ["Please wait", "Please call me"] },
  { prompt: "축하해요", answer: "Congratulations", wrong: ["I'm sorry", "Thank you"] },
  { prompt: "환영합니다", answer: "Welcome", wrong: ["Excuse me", "Goodbye"] },
  { prompt: "행운을 빌어요", answer: "Good luck", wrong: ["Be careful", "Congratulations"] },
];
