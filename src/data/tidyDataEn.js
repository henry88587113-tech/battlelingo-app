// 🧹 싹 정리 단어 퍼즐 (Tidy-Up Word Puzzle) — 영고학원 3D (영어 학습) 데이터
// · 11방(부엌 정리 · 편의점 진열 · 여행 가방 · 학교·교실 · 마트 장보기 · 병원·약국 · 집·생활 · 카페·식당 · 교통·길찾기 · 감정·날씨 · 동사 시제) × 30세트 = 카드 360장
// · 카드마다 정답 상자(분류)는 언제나 딱 1개 — 규칙: "무조건 정답은 한개야 두개가 없어"
// · cards 배열 순서 = 화면 자리(0~11) 순서 (상자 색과 자리가 섞이도록 섞어 둠)
// · word = 배우는 말(영어) · gloss = 뜻 힌트(한국어) · ex = 짧은 예문(영어, 성우 음성 MP3에 들어감)
// · bonus[cat] = 상자 4/4 완성 보너스 문장 (정답 1개 · full 은 그 상자 단어의 ex 와 똑같음)
// · 동사 read 는 과거·현재 철자가 같아 헷갈리므로 쓰지 않고 study·meet·take·drink / make·speak·write·run 으로!
// · 범용 모듈이라 import 없음 (감사 tests/tidy-audit.mjs 가 그대로 import)
export const TIDY_CONF = {
  world: 'younggo',
  targetLang: 'en',
  speechLang: 'en-US',
  otherLang: 'ko',
  progressKey: 'yg3d.tidy.progress.v1',
  soundKey: 'yg3d.tidy.muted.v1',
  lastKey: 'yg3d.tidy.last.v1',
  audioBase: './audio/tidy/',
  howtoKey: 'game.tidy',
  version: '3.0-prod',
};

// 상자(분류) 이름 — 7개국어 [ko, en, ja, zh, vi, id, es]
export const TIDY_CATS = {
  // 🍳 부엌
  waste:      { name: ['껍질·쓰레기', 'Peels & Waste', '皮・ゴミ', '果皮·垃圾', 'Vỏ · Rác', 'Kulit & Sampah', 'Cáscaras y basura'], icon: 'cat_waste', cls: 'tdcat-waste' },
  tools:      { name: ['조리도구', 'Tools', '調理器具', '厨具', 'Dụng cụ nấu', 'Alat masak', 'Utensilios'], icon: 'cat_tools', cls: 'tdcat-tools' },
  dishes:     { name: ['식기', 'Dishes', '食器', '餐具', 'Bát đĩa', 'Perlengkapan makan', 'Vajilla'], icon: 'cat_dishes', cls: 'tdcat-dishes' },
  // 🏪 편의점
  drinks:     { name: ['음료', 'Drinks', '飲み物', '饮料', 'Đồ uống', 'Minuman', 'Bebidas'], icon: 'cat_drinks', cls: 'tdcat-drinks' },
  snacks:     { name: ['간식', 'Snacks', 'おやつ', '零食', 'Đồ ăn vặt', 'Camilan', 'Aperitivos'], icon: 'cat_snacks', cls: 'tdcat-snacks' },
  ready:      { name: ['즉석식품', 'Ready Meals', '即席食品', '即食食品', 'Thực phẩm ăn liền', 'Makanan instan', 'Comida lista'], icon: 'cat_ready', cls: 'tdcat-ready' },
  // 🧳 여행 가방
  summer:     { name: ['여름옷', 'Summer Clothes', '夏服', '夏装', 'Quần áo mùa hè', 'Pakaian musim panas', 'Ropa de verano'], icon: 'cat_summer', cls: 'tdcat-summer' },
  winter:     { name: ['겨울옷', 'Winter Clothes', '冬服', '冬装', 'Quần áo mùa đông', 'Pakaian musim dingin', 'Ropa de invierno'], icon: 'cat_winter', cls: 'tdcat-winter' },
  essentials: { name: ['소품', 'Essentials', '小物', '随身小物', 'Đồ cần thiết', 'Perlengkapan', 'Esenciales'], icon: 'cat_essentials', cls: 'tdcat-essentials' },
  // ⏰ 동사 시제
  past:       { name: ['과거', 'Past', '過去', '过去', 'Quá khứ', 'Lampau', 'Pasado'], icon: 'cat_past', cls: 'tdcat-past' },
  present:    { name: ['현재', 'Present', '現在', '现在', 'Hiện tại', 'Sekarang', 'Presente'], icon: 'cat_present', cls: 'tdcat-present' },
  future:     { name: ['미래', 'Future', '未来', '将来', 'Tương lai', 'Akan datang', 'Futuro'], icon: 'cat_future', cls: 'tdcat-future' },
  // 🏫 학교·교실
  stationery: { name: ['필기구', 'Stationery', '文房具', '文具', 'Dụng cụ viết', 'Alat tulis', 'Papelería'], icon: 'cat_stationery', cls: 'tdcat-stationery' },
  books:      { name: ['책·노트', 'Books & Notes', '本・ノート', '书·笔记本', 'Sách · Vở', 'Buku & Catatan', 'Libros y cuadernos'], icon: 'cat_books', cls: 'tdcat-books' },
  classroom:  { name: ['교실 물건', 'Classroom', '教室のもの', '教室物品', 'Đồ trong lớp', 'Benda kelas', 'Cosas de clase'], icon: 'cat_classroom', cls: 'tdcat-classroom' },
  // 🛒 마트 장보기
  produce:    { name: ['과일·채소', 'Produce', '果物・野菜', '水果·蔬菜', 'Trái cây · Rau', 'Buah & Sayur', 'Frutas y verduras'], icon: 'cat_produce', cls: 'tdcat-produce' },
  meat:       { name: ['고기·해산물', 'Meat & Seafood', '肉・魚介', '肉·海鲜', 'Thịt · Hải sản', 'Daging & Seafood', 'Carne y mariscos'], icon: 'cat_meat', cls: 'tdcat-meat' },
  condiments: { name: ['양념·소스', 'Condiments', '調味料・ソース', '调味料·酱料', 'Gia vị · Nước sốt', 'Bumbu & Saus', 'Condimentos y salsas'], icon: 'cat_condiments', cls: 'tdcat-condiments' },
  // 🏥 병원·약국
  symptoms:   { name: ['증상', 'Symptoms', '症状', '症状', 'Triệu chứng', 'Gejala', 'Síntomas'], icon: 'cat_symptoms', cls: 'tdcat-symptoms' },
  exam:       { name: ['진료·검사', 'Exam & Care', '診察・検査', '诊疗·检查', 'Khám & Kiểm tra', 'Pemeriksaan', 'Consulta y pruebas'], icon: 'cat_exam', cls: 'tdcat-exam' },
  medicine:   { name: ['약·치료', 'Medicine & First Aid', '薬・治療', '药·治疗', 'Thuốc & Sơ cứu', 'Obat & P3K', 'Medicina y botiquín'], icon: 'cat_medicine', cls: 'tdcat-medicine' },
  // 🏠 집·생활
  living:    { name: ['거실·침실', 'Living & Bedroom', 'リビング・寝室', '客厅·卧室', 'Phòng khách · Phòng ngủ', 'Ruang tamu & Kamar', 'Sala y dormitorio'], icon: 'cat_living', cls: 'tdcat-living' },
  bath:      { name: ['욕실', 'Bathroom', 'お風呂場', '浴室', 'Phòng tắm', 'Kamar mandi', 'Baño'], icon: 'cat_bath', cls: 'tdcat-bath' },
  clean:     { name: ['청소·세탁', 'Cleaning & Laundry', '掃除・洗濯', '清洁·洗涤', 'Dọn dẹp · Giặt giũ', 'Bersih-bersih & Cuci', 'Limpieza y lavado'], icon: 'cat_clean', cls: 'tdcat-clean' },
  // ☕ 카페·식당
  cafedrink: { name: ['음료', 'Drinks', '飲み物', '饮料', 'Đồ uống', 'Minuman', 'Bebidas'], icon: 'cat_cafedrink', cls: 'tdcat-cafedrink' },
  dessert:   { name: ['디저트', 'Desserts', 'デザート', '甜点', 'Món tráng miệng', 'Hidangan penutup', 'Postres'], icon: 'cat_dessert', cls: 'tdcat-dessert' },
  meal:      { name: ['식사', 'Meals', '食事', '正餐', 'Món ăn', 'Makanan', 'Comidas'], icon: 'cat_meal', cls: 'tdcat-meal' },
  // 🚌 교통·길찾기
  public:    { name: ['탈것', 'Vehicles', '乗り物', '交通工具', 'Phương tiện', 'Kendaraan', 'Vehículos'], icon: 'cat_public', cls: 'tdcat-public' },
  road:      { name: ['도로·표지', 'Road & Signs', '道路・標識', '道路·标志', 'Đường · Biển báo', 'Jalan & Rambu', 'Calles y señales'], icon: 'cat_road', cls: 'tdcat-road' },
  direction: { name: ['방향·위치', 'Directions', '方向・場所', '方向·位置', 'Phương hướng · Vị trí', 'Arah & Posisi', 'Direcciones'], icon: 'cat_direction', cls: 'tdcat-direction' },
  // 🌈 감정·날씨
  mood:      { name: ['기분', 'Feelings', '気持ち', '心情', 'Cảm xúc', 'Perasaan', 'Sentimientos'], icon: 'cat_mood', cls: 'tdcat-mood' },
  express:   { name: ['표현', 'Expressions', '表現', '表达', 'Biểu cảm', 'Ekspresi', 'Expresiones'], icon: 'cat_express', cls: 'tdcat-express' },
  weather:   { name: ['날씨·계절', 'Weather & Seasons', '天気・季節', '天气·季节', 'Thời tiết · Mùa', 'Cuaca & Musim', 'Clima y estaciones'], icon: 'cat_weather', cls: 'tdcat-weather' },
};

export const TIDY_CAT_ORDER = {
  kitchen: ['waste', 'tools', 'dishes'],
  store: ['drinks', 'snacks', 'ready'],
  travel: ['summer', 'winter', 'essentials'],
  school: ['stationery', 'books', 'classroom'],
  market: ['produce', 'meat', 'condiments'],
  hospital: ['symptoms', 'exam', 'medicine'],
  home: ['living', 'bath', 'clean'],
  cafe: ['cafedrink', 'dessert', 'meal'],
  transit: ['public', 'road', 'direction'],
  feel: ['mood', 'express', 'weather'],
  verbs: ['past', 'present', 'future'],
};

export const TIDY_ROOMS = [
  // ============================================================
  // 🍳 1. 부엌 정리 — 2세트 (24장)
  // ============================================================
  {
    id: 'kitchen', emoji: '🍳', kind: 'items',
    sets: [
      {
        id: '1',
        cards: [
          { id: 'k1_orange',     cat: 'waste',  word: 'orange peel',    gloss: '오렌지 껍질', ex: 'Toss the orange peel after you eat.' },
          { id: 'k1_bowl',       cat: 'dishes', word: 'bowl',           gloss: '그릇',        ex: 'Put rice in the bowl.' },
          { id: 'k1_chopsticks', cat: 'dishes', word: 'chopsticks',     gloss: '젓가락',      ex: 'Eat noodles with chopsticks.' },
          { id: 'k1_mug',        cat: 'dishes', word: 'mug',            gloss: '머그컵',      ex: 'Drink warm tea from a mug.' },
          { id: 'k1_banana',     cat: 'waste',  word: 'banana peel',    gloss: '바나나 껍질', ex: 'Throw the banana peel in the trash.' },
          { id: 'k1_onion',      cat: 'waste',  word: 'onion skin',     gloss: '양파 껍질',   ex: 'Peel off the onion skin.' },
          { id: 'k1_board',      cat: 'tools',  word: 'cutting board',  gloss: '도마',        ex: 'Chop the vegetables on the cutting board.' },
          { id: 'k1_eggshell',   cat: 'waste',  word: 'eggshell',       gloss: '달걀 껍질',   ex: 'Eggshells break very easily.' },
          { id: 'k1_knife',      cat: 'tools',  word: 'chef knife',     gloss: '부엌칼',      ex: 'Chop the vegetables with a chef knife.' },
          { id: 'k1_scissors',   cat: 'tools',  word: 'scissors',       gloss: '가위',        ex: 'Cut the seaweed with scissors.' },
          { id: 'k1_peeler',     cat: 'tools',  word: 'peeler',         gloss: '필러',        ex: 'Peel the potato with a peeler.' },
          { id: 'k1_spoon',      cat: 'dishes', word: 'spoon',          gloss: '숟가락',      ex: 'Scoop the soup with a spoon.' },
        ],
        bonus: {
          waste:  { wordId: 'k1_banana', q: 'Throw the banana ___ in the trash.',      full: 'Throw the banana peel in the trash.',          ans: 'peel',         opts: ['peel', 'cutting board', 'spoon'] },
          tools:  { wordId: 'k1_board',  q: 'Chop the vegetables on the ___.',        full: 'Chop the vegetables on the cutting board.',    ans: 'cutting board', opts: ['cutting board', 'bowl', 'mug'] },
          dishes: { wordId: 'k1_mug',    q: 'Drink warm tea from a ___.',             full: 'Drink warm tea from a mug.',                   ans: 'mug',          opts: ['mug', 'peeler', 'onion skin'] },
        },
      },
      {
        id: '2',
        cards: [
          { id: 'k2_applecore', cat: 'waste',  word: 'apple core',     gloss: '사과 심지',   ex: 'Throw the apple core in the trash.' },
          { id: 'k2_plate',     cat: 'dishes', word: 'plate',          gloss: '접시',        ex: 'Put the fruit on the plate.' },
          { id: 'k2_fork',      cat: 'dishes', word: 'fork',           gloss: '포크',        ex: 'Eat the cake with a fork.' },
          { id: 'k2_wineglass', cat: 'dishes', word: 'wine glass',     gloss: '와인잔',      ex: 'Pour the wine into the wine glass.' },
          { id: 'k2_teabag',    cat: 'waste',  word: 'tea bag',        gloss: '티백',        ex: 'Throw the used tea bag in the trash.' },
          { id: 'k2_fishbone',  cat: 'waste',  word: 'fish bone',      gloss: '생선 가시',   ex: 'Pick the fish bones out.' },
          { id: 'k2_ladle',     cat: 'tools',  word: 'ladle',          gloss: '국자',        ex: 'Scoop the soup with a ladle.' },
          { id: 'k2_coffee',    cat: 'waste',  word: 'coffee grounds', gloss: '커피 찌꺼기', ex: 'Throw the coffee grounds in the trash.' },
          { id: 'k2_whisk',     cat: 'tools',  word: 'whisk',          gloss: '거품기',      ex: 'Beat the eggs with a whisk.' },
          { id: 'k2_spatula',   cat: 'tools',  word: 'spatula',        gloss: '뒤집개',      ex: 'Flip the pancake with a spatula.' },
          { id: 'k2_tongs',     cat: 'tools',  word: 'tongs',          gloss: '집게',        ex: 'Pick up the meat with tongs.' },
          { id: 'k2_cup',       cat: 'dishes', word: 'cup',            gloss: '컵',          ex: 'Pour water into the cup.' },
        ],
        bonus: {
          waste:  { wordId: 'k2_teabag', q: 'Throw the used tea ___ in the trash.', full: 'Throw the used tea bag in the trash.', ans: 'bag',   opts: ['bag', 'plate', 'ladle'] },
          tools:  { wordId: 'k2_ladle',  q: 'Scoop the soup with a ___.',          full: 'Scoop the soup with a ladle.',         ans: 'ladle', opts: ['ladle', 'fork', 'wine glass'] },
          dishes: { wordId: 'k2_cup',    q: 'Pour water into the ___.',            full: 'Pour water into the cup.',             ans: 'cup',   opts: ['cup', 'spatula', 'tea bag'] },
        },
      },
    ],
  },
  // ============================================================
  // 🏪 2. 편의점 진열 — 2세트 (24장)
  // ============================================================
  {
    id: 'store', emoji: '🏪', kind: 'items',
    sets: [
      {
        id: '1',
        cards: [
          { id: 's1_milk',       cat: 'drinks', word: 'milk',             gloss: '우유',        ex: 'Drink a glass of milk.' },
          { id: 's1_chips',      cat: 'snacks', word: 'potato chips',     gloss: '감자칩',      ex: 'Crunch on potato chips.' },
          { id: 's1_chocopie',   cat: 'snacks', word: 'choco pie',        gloss: '초코파이',    ex: 'Eat a sweet choco pie as a snack.' },
          { id: 's1_candy',      cat: 'snacks', word: 'candy',            gloss: '사탕',        ex: 'The candy melts in your mouth.' },
          { id: 's1_bananamilk', cat: 'drinks', word: 'banana milk',      gloss: '바나나맛 우유', ex: 'Banana milk is sweet.' },
          { id: 's1_cola',       cat: 'drinks', word: 'cola',             gloss: '콜라',        ex: 'Cola tastes fizzy.' },
          { id: 's1_cookie',     cat: 'snacks', word: 'cookie',           gloss: '쿠키',        ex: 'Dunk the cookie in milk.' },
          { id: 's1_water',      cat: 'drinks', word: 'bottled water',    gloss: '생수',        ex: "I drink bottled water when I'm thirsty." },
          { id: 's1_ramen',      cat: 'ready',  word: 'cup ramen',        gloss: '컵라면',      ex: 'Pour hot water and eat the cup ramen.' },
          { id: 's1_kimbap',     cat: 'ready',  word: 'kimbap',           gloss: '김밥',        ex: 'I eat kimbap for lunch.' },
          { id: 's1_riceball',   cat: 'ready',  word: 'triangle rice ball', gloss: '삼각김밥',  ex: 'Eat a triangle rice ball as a snack.' },
          { id: 's1_hotbar',     cat: 'ready',  word: 'hot bar',          gloss: '핫바',        ex: 'Heat the hot bar in the microwave.' },
        ],
        bonus: {
          drinks: { wordId: 's1_water',    q: "I drink ___ when I'm thirsty.",   full: "I drink bottled water when I'm thirsty.", ans: 'bottled water', opts: ['bottled water', 'potato chips', 'kimbap'] },
          snacks: { wordId: 's1_chocopie', q: 'Eat a sweet ___ as a snack.',      full: 'Eat a sweet choco pie as a snack.',       ans: 'choco pie',     opts: ['choco pie', 'milk', 'cup ramen'] },
          ready:  { wordId: 's1_kimbap',   q: 'I eat ___ for lunch.',             full: 'I eat kimbap for lunch.',                 ans: 'kimbap',        opts: ['kimbap', 'candy', 'cola'] },
        },
      },
      {
        id: '2',
        cards: [
          { id: 's2_oj',         cat: 'drinks', word: 'orange juice',    gloss: '오렌지주스',  ex: 'I drink orange juice for breakfast.' },
          { id: 's2_jelly',      cat: 'snacks', word: 'jelly',           gloss: '젤리',        ex: 'The jelly is soft and chewy.' },
          { id: 's2_chocolate',  cat: 'snacks', word: 'chocolate bar',   gloss: '초콜릿',      ex: 'Eat a piece of chocolate bar.' },
          { id: 's2_popcorn',    cat: 'snacks', word: 'popcorn',         gloss: '팝콘',        ex: 'Eat popcorn at the movies.' },
          { id: 's2_icedcoffee', cat: 'drinks', word: 'iced coffee',     gloss: '아이스커피',  ex: 'I drink iced coffee on hot days.' },
          { id: 's2_greentea',   cat: 'drinks', word: 'green tea',       gloss: '녹차',        ex: 'Drink a warm cup of green tea.' },
          { id: 's2_crackers',   cat: 'snacks', word: 'crackers',        gloss: '크래커',      ex: 'Crackers are crispy.' },
          { id: 's2_sparkling',  cat: 'drinks', word: 'sparkling water', gloss: '탄산수',      ex: 'Drink cold sparkling water.' },
          { id: 's2_bento',      cat: 'ready',  word: 'bento box',       gloss: '도시락',      ex: 'Heat the bento box in the microwave.' },
          { id: 's2_sandwich',   cat: 'ready',  word: 'sandwich',        gloss: '샌드위치',    ex: 'Cut the sandwich in half.' },
          { id: 's2_tteokbokki', cat: 'ready',  word: 'tteokbokki cup',  gloss: '떡볶이 컵',   ex: 'Eat a spicy tteokbokki cup.' },
          { id: 's2_sausage',    cat: 'ready',  word: 'sausage skewer',  gloss: '소시지 꼬치', ex: 'The sausage skewer is warm.' },
        ],
        bonus: {
          drinks: { wordId: 's2_greentea', q: 'Drink a warm cup of ___.',        full: 'Drink a warm cup of green tea.',         ans: 'green tea',       opts: ['green tea', 'popcorn', 'sandwich'] },
          snacks: { wordId: 's2_popcorn',  q: 'Eat ___ at the movies.',           full: 'Eat popcorn at the movies.',             ans: 'popcorn',         opts: ['popcorn', 'green tea', 'bento box'] },
          ready:  { wordId: 's2_sandwich', q: 'Cut the ___ in half.',             full: 'Cut the sandwich in half.',              ans: 'sandwich',        opts: ['sandwich', 'jelly', 'sparkling water'] },
        },
      },
    ],
  },
  // ============================================================
  // 🧳 3. 여행 가방 — 2세트 (24장)
  // ============================================================
  {
    id: 'travel', emoji: '🧳', kind: 'items',
    sets: [
      {
        id: '1',
        cards: [
          { id: 't1_tshirt',     cat: 'summer',     word: 't-shirt',        gloss: '반팔 티셔츠',   ex: "I wear a t-shirt when it's hot." },
          { id: 't1_cap',        cat: 'summer',     word: 'sun cap',        gloss: '챙모자',        ex: 'I wear a sun cap under the bright sun.' },
          { id: 't1_coat',       cat: 'winter',     word: 'wool coat',      gloss: '코트',          ex: "I wear a wool coat when it's cold." },
          { id: 't1_gloves',     cat: 'winter',     word: 'gloves',         gloss: '장갑',          ex: 'I wear gloves in winter.' },
          { id: 't1_shorts',     cat: 'summer',     word: 'shorts',         gloss: '반바지',        ex: 'I wear shorts in summer.' },
          { id: 't1_sunglasses', cat: 'summer',     word: 'sunglasses',     gloss: '선글라스',      ex: 'I wear sunglasses in bright sunlight.' },
          { id: 't1_scarf',      cat: 'winter',     word: 'scarf',          gloss: '목도리',        ex: "I wrap a scarf around my neck when it's cold." },
          { id: 't1_beanie',     cat: 'winter',     word: 'beanie',         gloss: '비니',          ex: 'A beanie keeps my head warm.' },
          { id: 't1_charger',    cat: 'essentials', word: 'phone charger',  gloss: '휴대폰 충전기', ex: 'I pack my phone charger.' },
          { id: 't1_passport',   cat: 'essentials', word: 'passport',       gloss: '여권',          ex: 'I show my passport at the airport.' },
          { id: 't1_toothbrush', cat: 'essentials', word: 'toothbrush',     gloss: '칫솔',          ex: 'I brush my teeth with a toothbrush at the hotel.' },
          { id: 't1_umbrella',   cat: 'essentials', word: 'umbrella',       gloss: '우산',          ex: 'I take an umbrella because it may rain.' },
        ],
        bonus: {
          summer:     { wordId: 't1_tshirt',   q: "I wear a ___ when it's hot.",                       full: "I wear a t-shirt when it's hot.",              ans: 't-shirt',  opts: ['t-shirt', 'wool coat', 'scarf'] },
          winter:     { wordId: 't1_scarf',    q: "I wrap a ___ around my neck when it's cold.",       full: "I wrap a scarf around my neck when it's cold.", ans: 'scarf',    opts: ['scarf', 'shorts', 'sunglasses'] },
          essentials: { wordId: 't1_passport', q: 'I show my ___ at the airport.',                    full: 'I show my passport at the airport.',           ans: 'passport', opts: ['passport', 'umbrella', 'gloves'] },
        },
      },
      {
        id: '2',
        cards: [
          { id: 't2_swimsuit',     cat: 'summer',     word: 'swimsuit',       gloss: '수영복',        ex: 'I wear a swimsuit at the beach in summer.' },
          { id: 't2_sandals',      cat: 'summer',     word: 'sandals',        gloss: '샌들',          ex: 'I wear sandals in summer.' },
          { id: 't2_padded',       cat: 'winter',     word: 'padded jacket',  gloss: '패딩 점퍼',     ex: 'I wear a padded jacket in winter.' },
          { id: 't2_earmuffs',     cat: 'winter',     word: 'earmuffs',       gloss: '귀마개',        ex: 'I wear earmuffs when the wind blows.' },
          { id: 't2_tanktop',      cat: 'summer',     word: 'tank top',       gloss: '민소매 티셔츠', ex: 'I wear a tank top on hot days.' },
          { id: 't2_linen',        cat: 'summer',     word: 'linen shirt',    gloss: '린넨 셔츠',     ex: 'I wear a cool linen shirt.' },
          { id: 't2_sweater',      cat: 'winter',     word: 'knit sweater',   gloss: '니트 스웨터',   ex: 'I wear a warm knit sweater.' },
          { id: 't2_thermalsocks', cat: 'winter',     word: 'thermal socks',  gloss: '보온 양말',     ex: 'Thermal socks keep my feet warm.' },
          { id: 't2_powerbank',    cat: 'essentials', word: 'power bank',     gloss: '보조 배터리',   ex: 'I put a power bank in my bag.' },
          { id: 't2_ticket',       cat: 'essentials', word: 'boarding ticket', gloss: '탑승권',       ex: 'I show my boarding ticket at the gate.' },
          { id: 't2_camera',       cat: 'essentials', word: 'camera',         gloss: '카메라',        ex: 'I take pictures with a camera on trips.' },
          { id: 't2_neckpillow',   cat: 'essentials', word: 'neck pillow',    gloss: '목베개',        ex: 'I sleep on the plane with a neck pillow.' },
        ],
        bonus: {
          summer:     { wordId: 't2_sandals', q: 'I wear ___ in summer.',       full: 'I wear sandals in summer.',         ans: 'sandals',        opts: ['sandals', 'padded jacket', 'earmuffs'] },
          winter:     { wordId: 't2_sweater', q: 'I wear a warm ___.',           full: 'I wear a warm knit sweater.',       ans: 'knit sweater',   opts: ['knit sweater', 'sandals', 'swimsuit'] },
          essentials: { wordId: 't2_ticket',  q: 'I show my ___ at the gate.',   full: 'I show my boarding ticket at the gate.', ans: 'boarding ticket', opts: ['boarding ticket', 'neck pillow', 'linen shirt'] },
        },
      },
    ],
  },
  // ============================================================
  // 🏫 school — 2세트 (24장)
  // ============================================================
  {
    id: 'school', emoji: '🏫', kind: 'items',
    sets: [
      {
        id: '1',
        cards: [
          { id: 'sc1_pencil', cat: 'stationery', word: 'pencil', gloss: '연필', ex: 'I write my name with a pencil.' },
          { id: 'sc1_desk', cat: 'classroom', word: 'desk', gloss: '책상', ex: 'I sit at my desk to study.' },
          { id: 'sc1_notebook', cat: 'books', word: 'notebook', gloss: '공책', ex: 'I write new words in my notebook.' },
          { id: 'sc1_highlighter', cat: 'stationery', word: 'highlighter', gloss: '형광펜', ex: 'I mark important words with a highlighter.' },
          { id: 'sc1_chalkboard', cat: 'classroom', word: 'chalkboard', gloss: '칠판', ex: 'The teacher writes on the chalkboard.' },
          { id: 'sc1_eraser', cat: 'stationery', word: 'eraser', gloss: '지우개', ex: 'I rub out the mistake with an eraser.' },
          { id: 'sc1_textbook', cat: 'books', word: 'textbook', gloss: '교과서', ex: 'Open your textbook to page ten.' },
          { id: 'sc1_ballpointpen', cat: 'stationery', word: 'ballpoint pen', gloss: '볼펜', ex: 'I sign my name with a ballpoint pen.' },
          { id: 'sc1_clock', cat: 'classroom', word: 'clock', gloss: '시계', ex: 'The clock on the wall says three.' },
          { id: 'sc1_dictionary', cat: 'books', word: 'dictionary', gloss: '사전', ex: 'Look up new words in a dictionary.' },
          { id: 'sc1_workbook', cat: 'books', word: 'workbook', gloss: '문제집', ex: 'I solve the problems in my workbook.' },
          { id: 'sc1_chair', cat: 'classroom', word: 'chair', gloss: '의자', ex: 'I sit on a chair in class.' },
        ],
        bonus: {
          stationery: { wordId: 'sc1_pencil', q: 'I write my name with a ___.', full: 'I write my name with a pencil.', ans: 'pencil', opts: ['pencil', 'chalkboard', 'textbook'] },
          books: { wordId: 'sc1_dictionary', q: 'Look up new words in a ___.', full: 'Look up new words in a dictionary.', ans: 'dictionary', opts: ['dictionary', 'highlighter', 'chair'] },
          classroom: { wordId: 'sc1_chalkboard', q: 'The teacher writes on the ___.', full: 'The teacher writes on the chalkboard.', ans: 'chalkboard', opts: ['chalkboard', 'eraser', 'ballpoint pen'] },
        },
      },
      {
        id: '2',
        cards: [
          { id: 'sc2_ruler', cat: 'stationery', word: 'ruler', gloss: '자', ex: 'Draw a straight line with a ruler.' },
          { id: 'sc2_backpack', cat: 'classroom', word: 'backpack', gloss: '책가방', ex: 'I put my books in my backpack.' },
          { id: 'sc2_diary', cat: 'books', word: 'diary', gloss: '일기장', ex: 'I write about my day in my diary.' },
          { id: 'sc2_crayon', cat: 'stationery', word: 'crayon', gloss: '크레용', ex: 'Color the picture with a crayon.' },
          { id: 'sc2_globe', cat: 'classroom', word: 'globe', gloss: '지구본', ex: 'Find your country on the globe.' },
          { id: 'sc2_gluestick', cat: 'stationery', word: 'glue stick', gloss: '딱풀', ex: 'Stick the paper with a glue stick.' },
          { id: 'sc2_comic', cat: 'books', word: 'comic book', gloss: '만화책', ex: 'I read a comic book at break time.' },
          { id: 'sc2_marker', cat: 'stationery', word: 'marker', gloss: '마커펜', ex: 'Write a big title with a marker.' },
          { id: 'sc2_locker', cat: 'classroom', word: 'locker', gloss: '사물함', ex: 'I keep my bag in my locker.' },
          { id: 'sc2_map', cat: 'books', word: 'map', gloss: '지도', ex: 'Find our town on the map.' },
          { id: 'sc2_newspaper', cat: 'books', word: 'newspaper', gloss: '신문', ex: 'My dad reads a newspaper every morning.' },
          { id: 'sc2_projector', cat: 'classroom', word: 'projector', gloss: '프로젝터', ex: 'The projector shows the screen on the wall.' },
        ],
        bonus: {
          stationery: { wordId: 'sc2_ruler', q: 'Draw a straight line with a ___.', full: 'Draw a straight line with a ruler.', ans: 'ruler', opts: ['ruler', 'diary', 'locker'] },
          books: { wordId: 'sc2_diary', q: 'I write about my day in my ___.', full: 'I write about my day in my diary.', ans: 'diary', opts: ['diary', 'glue stick', 'projector'] },
          classroom: { wordId: 'sc2_projector', q: 'The ___ shows the screen on the wall.', full: 'The projector shows the screen on the wall.', ans: 'projector', opts: ['projector', 'crayon', 'comic book'] },
        },
      },
    ],
  },
  // ============================================================
  // 🛒 market — 2세트 (24장)
  // ============================================================
  {
    id: 'market', emoji: '🛒', kind: 'items',
    sets: [
      {
        id: '1',
        cards: [
          { id: 'mk1_apple', cat: 'produce', word: 'apple', gloss: '사과', ex: 'I eat an apple every morning.' },
          { id: 'mk1_beef', cat: 'meat', word: 'beef', gloss: '소고기', ex: 'We grill beef for dinner.' },
          { id: 'mk1_soysauce', cat: 'condiments', word: 'soy sauce', gloss: '간장', ex: 'Add soy sauce to the soup.' },
          { id: 'mk1_salt', cat: 'condiments', word: 'salt', gloss: '소금', ex: 'Put a little salt in the pot.' },
          { id: 'mk1_banana', cat: 'produce', word: 'banana', gloss: '바나나', ex: 'The banana is sweet and soft.' },
          { id: 'mk1_shrimp', cat: 'meat', word: 'shrimp', gloss: '새우', ex: 'Fry the shrimp until crispy.' },
          { id: 'mk1_carrot', cat: 'produce', word: 'carrot', gloss: '당근', ex: 'Rabbits love a crunchy carrot.' },
          { id: 'mk1_ketchup', cat: 'condiments', word: 'ketchup', gloss: '케첩', ex: 'Put ketchup on your fries.' },
          { id: 'mk1_pork', cat: 'meat', word: 'pork', gloss: '돼지고기', ex: 'Grill the pork on the pan.' },
          { id: 'mk1_sugar', cat: 'condiments', word: 'sugar', gloss: '설탕', ex: 'Add a spoon of sugar to my tea.' },
          { id: 'mk1_onion', cat: 'produce', word: 'onion', gloss: '양파', ex: 'Cutting an onion makes me cry.' },
          { id: 'mk1_salmon', cat: 'meat', word: 'salmon', gloss: '연어', ex: 'I ate fresh salmon for lunch.' },
        ],
        bonus: {
          produce: { wordId: 'mk1_apple', q: 'I eat an ___ every morning.', full: 'I eat an apple every morning.', ans: 'apple', opts: ['apple', 'beef', 'soy sauce'] },
          meat: { wordId: 'mk1_beef', q: 'We grill ___ for dinner.', full: 'We grill beef for dinner.', ans: 'beef', opts: ['beef', 'banana', 'ketchup'] },
          condiments: { wordId: 'mk1_soysauce', q: 'Add ___ to the soup.', full: 'Add soy sauce to the soup.', ans: 'soy sauce', opts: ['soy sauce', 'shrimp', 'carrot'] },
        },
      },
      {
        id: '2',
        cards: [
          { id: 'mk2_strawberry', cat: 'produce', word: 'strawberry', gloss: '딸기', ex: 'I pick a ripe strawberry in spring.' },
          { id: 'mk2_chicken', cat: 'meat', word: 'chicken', gloss: '닭고기', ex: 'We roast a whole chicken for dinner.' },
          { id: 'mk2_vinegar', cat: 'condiments', word: 'vinegar', gloss: '식초', ex: 'Add a spoon of vinegar to the water.' },
          { id: 'mk2_pepper', cat: 'condiments', word: 'black pepper', gloss: '후추', ex: 'Sprinkle black pepper on the soup.' },
          { id: 'mk2_grape', cat: 'produce', word: 'grape', gloss: '포도', ex: 'I wash each grape before eating.' },
          { id: 'mk2_squid', cat: 'meat', word: 'squid', gloss: '오징어', ex: 'Cut the squid into long pieces.' },
          { id: 'mk2_broccoli', cat: 'produce', word: 'broccoli', gloss: '브로콜리', ex: 'Boil the broccoli for two minutes.' },
          { id: 'mk2_honey', cat: 'condiments', word: 'honey', gloss: '꿀', ex: 'Spread honey on the bread.' },
          { id: 'mk2_sausage', cat: 'meat', word: 'sausage', gloss: '소시지', ex: 'Fry the sausage in a pan.' },
          { id: 'mk2_mustard', cat: 'condiments', word: 'mustard', gloss: '겨자', ex: 'Put mustard on my sandwich.' },
          { id: 'mk2_potato', cat: 'produce', word: 'potato', gloss: '감자', ex: 'Peel the potato with a knife.' },
          { id: 'mk2_crab', cat: 'meat', word: 'crab', gloss: '꽃게', ex: 'The crab walks sideways on the beach.' },
        ],
        bonus: {
          produce: { wordId: 'mk2_strawberry', q: 'I pick a ripe ___ in spring.', full: 'I pick a ripe strawberry in spring.', ans: 'strawberry', opts: ['strawberry', 'chicken', 'vinegar'] },
          meat: { wordId: 'mk2_chicken', q: 'We roast a whole ___ for dinner.', full: 'We roast a whole chicken for dinner.', ans: 'chicken', opts: ['chicken', 'grape', 'black pepper'] },
          condiments: { wordId: 'mk2_vinegar', q: 'Add a spoon of ___ to the water.', full: 'Add a spoon of vinegar to the water.', ans: 'vinegar', opts: ['vinegar', 'squid', 'broccoli'] },
        },
      },
    ],
  },
  // ============================================================
  // 🏥 hospital — 2세트 (24장)
  // ============================================================
  {
    id: 'hospital', emoji: '🏥', kind: 'items',
    sets: [
      {
        id: '1',
        cards: [
          { id: 'hp1_fever', cat: 'symptoms', word: 'fever', gloss: '열', ex: 'I have a high fever and feel hot.' },
          { id: 'hp1_thermometer', cat: 'exam', word: 'thermometer', gloss: '체온계', ex: 'The nurse checks my temperature with a thermometer.' },
          { id: 'hp1_pill', cat: 'medicine', word: 'pill', gloss: '알약', ex: 'Take one pill after lunch.' },
          { id: 'hp1_cough', cat: 'symptoms', word: 'cough', gloss: '기침', ex: 'I have a bad cough at night.' },
          { id: 'hp1_stethoscope', cat: 'exam', word: 'stethoscope', gloss: '청진기', ex: 'The doctor listens with a stethoscope.' },
          { id: 'hp1_syrup', cat: 'medicine', word: 'cough syrup', gloss: '감기 시럽', ex: 'Take a spoon of cough syrup.' },
          { id: 'hp1_headache', cat: 'symptoms', word: 'headache', gloss: '두통', ex: 'I have a headache after class.' },
          { id: 'hp1_bloodtest', cat: 'exam', word: 'blood test', gloss: '피 검사', ex: 'The doctor orders a blood test.' },
          { id: 'hp1_bandage', cat: 'medicine', word: 'bandage', gloss: '반창고', ex: 'Put a bandage on the cut.' },
          { id: 'hp1_stomachache', cat: 'symptoms', word: 'stomachache', gloss: '복통', ex: 'I have a stomachache after eating too much.' },
          { id: 'hp1_xray', cat: 'exam', word: 'X-ray', gloss: '엑스레이', ex: 'The doctor takes an X-ray of my arm.' },
          { id: 'hp1_ointment', cat: 'medicine', word: 'ointment', gloss: '연고', ex: 'Put some ointment on the scratch.' },
        ],
        bonus: {
          symptoms: { wordId: 'hp1_fever', q: 'I have a high ___ and feel hot.', full: 'I have a high fever and feel hot.', ans: 'fever', opts: ['fever', 'thermometer', 'pill'] },
          exam: { wordId: 'hp1_stethoscope', q: 'The doctor listens with a ___.', full: 'The doctor listens with a stethoscope.', ans: 'stethoscope', opts: ['stethoscope', 'cough', 'bandage'] },
          medicine: { wordId: 'hp1_pill', q: 'Take one ___ after lunch.', full: 'Take one pill after lunch.', ans: 'pill', opts: ['pill', 'headache', 'X-ray'] },
        },
      },
      {
        id: '2',
        cards: [
          { id: 'hp2_sneeze', cat: 'symptoms', word: 'sneeze', gloss: '재채기', ex: 'Dust makes me sneeze all morning.' },
          { id: 'hp2_bp', cat: 'exam', word: 'blood pressure', gloss: '혈압', ex: 'The nurse checks my blood pressure.' },
          { id: 'hp2_eyedrops', cat: 'medicine', word: 'eye drops', gloss: '안약', ex: 'Put in eye drops twice a day.' },
          { id: 'hp2_runny', cat: 'symptoms', word: 'runny nose', gloss: '콧물', ex: 'I have a cold and a runny nose.' },
          { id: 'hp2_injection', cat: 'exam', word: 'injection', gloss: '주사', ex: 'The injection did not hurt at all.' },
          { id: 'hp2_icepack', cat: 'medicine', word: 'ice pack', gloss: '냉찜질 팩', ex: 'Put an ice pack on the swollen knee.' },
          { id: 'hp2_dizzy', cat: 'symptoms', word: 'dizziness', gloss: '어지럼증', ex: 'I felt dizziness when I stood up.' },
          { id: 'hp2_checkup', cat: 'exam', word: 'checkup', gloss: '건강검진', ex: 'I go to the hospital for a checkup.' },
          { id: 'hp2_vitamin', cat: 'medicine', word: 'vitamin', gloss: '비타민', ex: 'Take a vitamin with breakfast.' },
          { id: 'hp2_toothache', cat: 'symptoms', word: 'toothache', gloss: '치통', ex: 'I have a toothache in my back tooth.' },
          { id: 'hp2_mask', cat: 'exam', word: 'mask', gloss: '마스크', ex: 'Wear a mask at the hospital.' },
          { id: 'hp2_cast', cat: 'medicine', word: 'cast', gloss: '깁스', ex: 'He has a cast on his broken leg.' },
        ],
        bonus: {
          symptoms: { wordId: 'hp2_sneeze', q: 'Dust makes me ___ all morning.', full: 'Dust makes me sneeze all morning.', ans: 'sneeze', opts: ['sneeze', 'blood pressure', 'eye drops'] },
          exam: { wordId: 'hp2_bp', q: 'The nurse checks my ___.', full: 'The nurse checks my blood pressure.', ans: 'blood pressure', opts: ['blood pressure', 'runny nose', 'ice pack'] },
          medicine: { wordId: 'hp2_vitamin', q: 'Take a ___ with breakfast.', full: 'Take a vitamin with breakfast.', ans: 'vitamin', opts: ['vitamin', 'dizziness', 'mask'] },
        },
      },
    ],
  },
  // ============================================================
  // 🏠 home — 2세트 (24장)
  // ============================================================
  {
    id: 'home', emoji: '🏠', kind: 'items',
    sets: [
      {
        id: '1',
        cards: [
          { id: 'hm1_sofa', cat: 'living', word: 'sofa', gloss: '소파', ex: 'I sit on the sofa and rest.' },
          { id: 'hm1_towel', cat: 'bath', word: 'towel', gloss: '수건', ex: 'I dry my hands with a towel.' },
          { id: 'hm1_broom', cat: 'clean', word: 'broom', gloss: '빗자루', ex: 'I sweep the floor with a broom.' },
          { id: 'hm1_tv', cat: 'living', word: 'television', gloss: '텔레비전', ex: 'We watch dramas on television.' },
          { id: 'hm1_shampoo', cat: 'bath', word: 'shampoo', gloss: '샴푸', ex: 'I wash my hair with shampoo.' },
          { id: 'hm1_vacuum', cat: 'clean', word: 'vacuum cleaner', gloss: '청소기', ex: 'I clean the carpet with a vacuum cleaner.' },
          { id: 'hm1_remote', cat: 'living', word: 'remote control', gloss: '리모컨', ex: 'I change the channel with the remote control.' },
          { id: 'hm1_soap', cat: 'bath', word: 'soap', gloss: '비누', ex: 'I wash my hands with soap.' },
          { id: 'hm1_sponge', cat: 'clean', word: 'sponge', gloss: '수세미', ex: 'I scrub the dishes with a sponge.' },
          { id: 'hm1_cushion', cat: 'living', word: 'cushion', gloss: '쿠션', ex: 'I lean on a soft cushion.' },
          { id: 'hm1_mirror', cat: 'bath', word: 'mirror', gloss: '거울', ex: 'I brush my hair in front of the mirror.' },
          { id: 'hm1_dustpan', cat: 'clean', word: 'dustpan', gloss: '쓰레받기', ex: 'I collect the dust in a dustpan.' },
        ],
        bonus: {
          living: { wordId: 'hm1_sofa', q: 'I sit on the ___ and rest.', full: 'I sit on the sofa and rest.', ans: 'sofa', opts: ['sofa', 'towel', 'broom'] },
          bath: { wordId: 'hm1_towel', q: 'I dry my hands with a ___.', full: 'I dry my hands with a towel.', ans: 'towel', opts: ['towel', 'sofa', 'vacuum cleaner'] },
          clean: { wordId: 'hm1_vacuum', q: 'I clean the carpet with a ___.', full: 'I clean the carpet with a vacuum cleaner.', ans: 'vacuum cleaner', opts: ['vacuum cleaner', 'mirror', 'shampoo'] },
        },
      },
      {
        id: '2',
        cards: [
          { id: 'hm2_bed', cat: 'living', word: 'bed', gloss: '침대', ex: 'I get out of bed in the morning.' },
          { id: 'hm2_toothpaste', cat: 'bath', word: 'toothpaste', gloss: '치약', ex: 'I brush my teeth with toothpaste.' },
          { id: 'hm2_bucket', cat: 'clean', word: 'bucket', gloss: '양동이', ex: 'I fill the bucket with water.' },
          { id: 'hm2_pillow', cat: 'living', word: 'pillow', gloss: '베개', ex: 'I sleep with my head on a pillow.' },
          { id: 'hm2_comb', cat: 'bath', word: 'comb', gloss: '빗', ex: 'I comb my hair with a comb.' },
          { id: 'hm2_laundrybasket', cat: 'clean', word: 'laundry basket', gloss: '빨래 바구니', ex: 'I put the clothes in the laundry basket.' },
          { id: 'hm2_blanket', cat: 'living', word: 'blanket', gloss: '이불', ex: 'I pull up the blanket when it is cold.' },
          { id: 'hm2_dryer', cat: 'bath', word: 'hair dryer', gloss: '헤어드라이어', ex: 'I dry my hair with a hair dryer.' },
          { id: 'hm2_rag', cat: 'clean', word: 'rag', gloss: '걸레', ex: 'I wipe the window with a rag.' },
          { id: 'hm2_wardrobe', cat: 'living', word: 'wardrobe', gloss: '옷장', ex: 'I put my clothes in the wardrobe.' },
          { id: 'hm2_bathtub', cat: 'bath', word: 'bathtub', gloss: '욕조', ex: 'I fill the bathtub with warm water.' },
          { id: 'hm2_iron', cat: 'clean', word: 'iron', gloss: '다리미', ex: 'I press the shirt with an iron.' },
        ],
        bonus: {
          living: { wordId: 'hm2_bed', q: 'I get out of ___ in the morning.', full: 'I get out of bed in the morning.', ans: 'bed', opts: ['bed', 'comb', 'iron'] },
          bath: { wordId: 'hm2_dryer', q: 'I dry my hair with a ___.', full: 'I dry my hair with a hair dryer.', ans: 'hair dryer', opts: ['hair dryer', 'blanket', 'bucket'] },
          clean: { wordId: 'hm2_iron', q: 'I press the shirt with an ___.', full: 'I press the shirt with an iron.', ans: 'iron', opts: ['iron', 'pillow', 'toothpaste'] },
        },
      },
    ],
  },
  // ============================================================
  // ☕ cafe — 2세트 (24장)
  // ============================================================
  {
    id: 'cafe', emoji: '☕', kind: 'items',
    sets: [
      {
        id: '1',
        cards: [
          { id: 'cf1_americano', cat: 'cafedrink', word: 'americano', gloss: '아메리카노', ex: 'I order a hot americano.' },
          { id: 'cf1_donut', cat: 'dessert', word: 'donut', gloss: '도넛', ex: 'The donut is covered in chocolate.' },
          { id: 'cf1_pasta', cat: 'meal', word: 'pasta', gloss: '파스타', ex: 'I have pasta for lunch.' },
          { id: 'cf1_latte', cat: 'cafedrink', word: 'cafe latte', gloss: '카페라떼', ex: 'The cafe latte has lots of milk foam.' },
          { id: 'cf1_cake', cat: 'dessert', word: 'cake', gloss: '케이크', ex: 'We eat cake on birthdays.' },
          { id: 'cf1_burger', cat: 'meal', word: 'hamburger', gloss: '햄버거', ex: 'I order a hamburger and fries.' },
          { id: 'cf1_lemonade', cat: 'cafedrink', word: 'lemonade', gloss: '레몬에이드', ex: 'The lemonade is cold and refreshing.' },
          { id: 'cf1_macaron', cat: 'dessert', word: 'macaron', gloss: '마카롱', ex: 'A macaron is small and sweet.' },
          { id: 'cf1_pizza', cat: 'meal', word: 'pizza', gloss: '피자', ex: 'I share a pizza with my friends.' },
          { id: 'cf1_icedtea', cat: 'cafedrink', word: 'iced tea', gloss: '아이스티', ex: 'I drink iced tea at lunch.' },
          { id: 'cf1_waffle', cat: 'dessert', word: 'waffle', gloss: '와플', ex: 'I put ice cream on the waffle.' },
          { id: 'cf1_salad', cat: 'meal', word: 'salad', gloss: '샐러드', ex: 'I eat a light salad for breakfast.' },
        ],
        bonus: {
          cafedrink: { wordId: 'cf1_americano', q: 'I order a hot ___.', full: 'I order a hot americano.', ans: 'americano', opts: ['americano', 'donut', 'pasta'] },
          dessert: { wordId: 'cf1_cake', q: 'We eat ___ on birthdays.', full: 'We eat cake on birthdays.', ans: 'cake', opts: ['cake', 'lemonade', 'salad'] },
          meal: { wordId: 'cf1_pasta', q: 'I have ___ for lunch.', full: 'I have pasta for lunch.', ans: 'pasta', opts: ['pasta', 'macaron', 'iced tea'] },
        },
      },
      {
        id: '2',
        cards: [
          { id: 'cf2_smoothie', cat: 'cafedrink', word: 'smoothie', gloss: '스무디', ex: 'I drink a glass of strawberry smoothie.' },
          { id: 'cf2_pudding', cat: 'dessert', word: 'pudding', gloss: '푸딩', ex: 'The pudding wobbles on the plate.' },
          { id: 'cf2_bibimbap', cat: 'meal', word: 'bibimbap', gloss: '비빔밥', ex: 'Mix the bibimbap well before eating.' },
          { id: 'cf2_milktea', cat: 'cafedrink', word: 'milk tea', gloss: '밀크티', ex: 'The milk tea has tapioca pearls.' },
          { id: 'cf2_tiramisu', cat: 'dessert', word: 'tiramisu', gloss: '티라미수', ex: 'The tiramisu tastes like coffee.' },
          { id: 'cf2_steak', cat: 'meal', word: 'steak', gloss: '스테이크', ex: 'I ask for the steak cooked medium.' },
          { id: 'cf2_espresso', cat: 'cafedrink', word: 'espresso', gloss: '에스프레소', ex: 'An espresso is very small and strong.' },
          { id: 'cf2_brownie', cat: 'dessert', word: 'brownie', gloss: '브라우니', ex: 'The brownie is rich and chocolatey.' },
          { id: 'cf2_cutlet', cat: 'meal', word: 'pork cutlet', gloss: '돈가스', ex: 'I pour sauce on the crispy pork cutlet.' },
          { id: 'cf2_hotchoco', cat: 'cafedrink', word: 'hot chocolate', gloss: '핫초코', ex: 'I love hot chocolate on a cold day.' },
          { id: 'cf2_croissant', cat: 'dessert', word: 'croissant', gloss: '크루아상', ex: 'The croissant is crispy outside.' },
          { id: 'cf2_udon', cat: 'meal', word: 'udon', gloss: '우동', ex: 'I sip the warm udon broth.' },
        ],
        bonus: {
          cafedrink: { wordId: 'cf2_smoothie', q: 'I drink a glass of strawberry ___.', full: 'I drink a glass of strawberry smoothie.', ans: 'smoothie', opts: ['smoothie', 'brownie', 'steak'] },
          dessert: { wordId: 'cf2_pudding', q: 'The ___ wobbles on the plate.', full: 'The pudding wobbles on the plate.', ans: 'pudding', opts: ['pudding', 'milk tea', 'udon'] },
          meal: { wordId: 'cf2_bibimbap', q: 'Mix the ___ well before eating.', full: 'Mix the bibimbap well before eating.', ans: 'bibimbap', opts: ['bibimbap', 'croissant', 'espresso'] },
        },
      },
    ],
  },
  // ============================================================
  // 🚌 transit — 2세트 (24장)
  // ============================================================
  {
    id: 'transit', emoji: '🚌', kind: 'items',
    sets: [
      {
        id: '1',
        cards: [
          { id: 'tr1_bus', cat: 'public', word: 'bus', gloss: '버스', ex: 'I take the bus to school.' },
          { id: 'tr1_crosswalk', cat: 'road', word: 'crosswalk', gloss: '횡단보도', ex: 'I wait for the green light at the crosswalk.' },
          { id: 'tr1_left', cat: 'direction', word: 'left', gloss: '왼쪽', ex: 'Walk to the left.' },
          { id: 'tr1_subway', cat: 'public', word: 'subway', gloss: '지하철', ex: 'The subway is fast and convenient.' },
          { id: 'tr1_trafficlight', cat: 'road', word: 'traffic light', gloss: '신호등', ex: 'Stop when the traffic light is red.' },
          { id: 'tr1_right', cat: 'direction', word: 'right', gloss: '오른쪽', ex: 'Go to the right.' },
          { id: 'tr1_taxi', cat: 'public', word: 'taxi', gloss: '택시', ex: 'It rained, so I took a taxi.' },
          { id: 'tr1_streetlamp', cat: 'road', word: 'street lamp', gloss: '가로등', ex: 'The street lamp turns on at night.' },
          { id: 'tr1_straight', cat: 'direction', word: 'straight', gloss: '직진', ex: 'Go straight past the traffic light.' },
          { id: 'tr1_train', cat: 'public', word: 'train', gloss: '기차', ex: 'I take the train to Busan.' },
          { id: 'tr1_overpass', cat: 'road', word: 'overpass', gloss: '육교', ex: 'I cross the road over the overpass.' },
          { id: 'tr1_uturn', cat: 'direction', word: 'U-turn', gloss: '유턴', ex: 'Make a U-turn at the corner.' },
        ],
        bonus: {
          public: { wordId: 'tr1_subway', q: 'The ___ is fast and convenient.', full: 'The subway is fast and convenient.', ans: 'subway', opts: ['subway', 'crosswalk', 'left'] },
          road: { wordId: 'tr1_crosswalk', q: 'I wait for the green light at the ___.', full: 'I wait for the green light at the crosswalk.', ans: 'crosswalk', opts: ['crosswalk', 'taxi', 'right'] },
          direction: { wordId: 'tr1_left', q: 'Walk to the ___.', full: 'Walk to the left.', ans: 'left', opts: ['left', 'train', 'overpass'] },
        },
      },
      {
        id: '2',
        cards: [
          { id: 'tr2_bicycle', cat: 'public', word: 'bicycle', gloss: '자전거', ex: 'I ride a bicycle to the park.' },
          { id: 'tr2_underpass', cat: 'road', word: 'underpass', gloss: '지하도', ex: 'I cross the road safely through the underpass.' },
          { id: 'tr2_exit', cat: 'direction', word: 'exit', gloss: '출구', ex: 'I go out through the subway exit.' },
          { id: 'tr2_airplane', cat: 'public', word: 'airplane', gloss: '비행기', ex: 'The airplane flies above the clouds.' },
          { id: 'tr2_intersection', cat: 'road', word: 'intersection', gloss: '교차로', ex: 'I turn left at the intersection.' },
          { id: 'tr2_entrance', cat: 'direction', word: 'entrance', gloss: '입구', ex: 'I meet my friend at the building entrance.' },
          { id: 'tr2_boat', cat: 'public', word: 'boat', gloss: '보트', ex: 'We ride a boat on the lake.' },
          { id: 'tr2_tunnel', cat: 'road', word: 'tunnel', gloss: '터널', ex: 'The tunnel is dark and long.' },
          { id: 'tr2_stairs', cat: 'direction', word: 'stairs', gloss: '계단', ex: 'Go down the stairs to the subway.' },
          { id: 'tr2_motorcycle', cat: 'public', word: 'motorcycle', gloss: '오토바이', ex: 'A motorcycle passes by quickly.' },
          { id: 'tr2_sidewalk', cat: 'road', word: 'sidewalk', gloss: '인도', ex: 'Walk on the sidewalk.' },
          { id: 'tr2_across', cat: 'direction', word: 'opposite side', gloss: '건너편', ex: 'There is a pharmacy on the opposite side.' },
        ],
        bonus: {
          public: { wordId: 'tr2_bicycle', q: 'I ride a ___ to the park.', full: 'I ride a bicycle to the park.', ans: 'bicycle', opts: ['bicycle', 'tunnel', 'exit'] },
          road: { wordId: 'tr2_tunnel', q: 'The ___ is dark and long.', full: 'The tunnel is dark and long.', ans: 'tunnel', opts: ['tunnel', 'airplane', 'entrance'] },
          direction: { wordId: 'tr2_exit', q: 'I go out through the subway ___.', full: 'I go out through the subway exit.', ans: 'exit', opts: ['exit', 'bicycle', 'intersection'] },
        },
      },
    ],
  },
  // ============================================================
  // 🌈 feel — 2세트 (24장)
  // ============================================================
  {
    id: 'feel', emoji: '🌈', kind: 'items',
    sets: [
      {
        id: '1',
        cards: [
          { id: 'fe1_joy', cat: 'mood', word: 'joy', gloss: '기쁨', ex: 'I feel great joy when I pass the test.' },
          { id: 'fe1_smile', cat: 'express', word: 'smile', gloss: '미소', ex: 'He gives a warm smile.' },
          { id: 'fe1_spring', cat: 'weather', word: 'spring', gloss: '봄', ex: 'Many flowers bloom in spring.' },
          { id: 'fe1_sadness', cat: 'mood', word: 'sadness', gloss: '슬픔', ex: 'Sadness fills me when my friend leaves.' },
          { id: 'fe1_tears', cat: 'express', word: 'tears', gloss: '눈물', ex: 'Tears fill my eyes at the good news.' },
          { id: 'fe1_summer', cat: 'weather', word: 'summer', gloss: '여름', ex: 'In summer we swim in the sea.' },
          { id: 'fe1_worry', cat: 'mood', word: 'worry', gloss: '걱정', ex: 'Worry fills my mind before the test.' },
          { id: 'fe1_laughter', cat: 'express', word: 'laughter', gloss: '웃음', ex: 'Laughter fills the classroom.' },
          { id: 'fe1_autumn', cat: 'weather', word: 'autumn', gloss: '가을', ex: 'The leaves turn red and gold in autumn.' },
          { id: 'fe1_surprise', cat: 'mood', word: 'surprise', gloss: '놀람', ex: 'I screamed in surprise at the party.' },
          { id: 'fe1_sigh', cat: 'express', word: 'sigh', gloss: '한숨', ex: 'I let out a sigh over the hard homework.' },
          { id: 'fe1_winter', cat: 'weather', word: 'winter', gloss: '겨울', ex: 'It snows often in winter.' },
        ],
        bonus: {
          mood: { wordId: 'fe1_joy', q: 'I feel great ___ when I pass the test.', full: 'I feel great joy when I pass the test.', ans: 'joy', opts: ['joy', 'smile', 'spring'] },
          express: { wordId: 'fe1_smile', q: 'He gives a warm ___.', full: 'He gives a warm smile.', ans: 'smile', opts: ['smile', 'sadness', 'sigh'] },
          weather: { wordId: 'fe1_spring', q: 'Many flowers bloom in ___.', full: 'Many flowers bloom in spring.', ans: 'spring', opts: ['spring', 'tears', 'laughter'] },
        },
      },
      {
        id: '2',
        cards: [
          { id: 'fe2_shyness', cat: 'mood', word: 'shyness', gloss: '부끄러움', ex: 'Shyness makes her cheeks red.' },
          { id: 'fe2_greeting', cat: 'express', word: 'greeting', gloss: '인사', ex: 'I say a friendly greeting to my neighbor.' },
          { id: 'fe2_rain', cat: 'weather', word: 'rain', gloss: '비', ex: 'I open my umbrella because of the rain.' },
          { id: 'fe2_tiredness', cat: 'mood', word: 'tiredness', gloss: '피곤함', ex: 'I feel tiredness after a long day.' },
          { id: 'fe2_handshake', cat: 'express', word: 'handshake', gloss: '악수', ex: 'They shared a warm handshake.' },
          { id: 'fe2_snow', cat: 'weather', word: 'snow', gloss: '눈', ex: 'White snow falls outside the window.' },
          { id: 'fe2_excitement', cat: 'mood', word: 'excitement', gloss: '설렘', ex: 'I feel full of excitement before the trip.' },
          { id: 'fe2_hug', cat: 'express', word: 'hug', gloss: '포옹', ex: 'Grandma gave me a warm hug.' },
          { id: 'fe2_wind', cat: 'weather', word: 'wind', gloss: '바람', ex: 'The wind blows coolly.' },
          { id: 'fe2_fear', cat: 'mood', word: 'fear', gloss: '무서움', ex: 'I feel fear in a dark room.' },
          { id: 'fe2_applause', cat: 'express', word: 'applause', gloss: '박수', ex: 'Loud applause filled the hall after the show.' },
          { id: 'fe2_cloud', cat: 'weather', word: 'cloud', gloss: '구름', ex: 'White clouds float in the sky.' },
        ],
        bonus: {
          mood: { wordId: 'fe2_excitement', q: 'I feel full of ___ before the trip.', full: 'I feel full of excitement before the trip.', ans: 'excitement', opts: ['excitement', 'greeting', 'wind'] },
          express: { wordId: 'fe2_applause', q: 'Loud ___ filled the hall after the show.', full: 'Loud applause filled the hall after the show.', ans: 'applause', opts: ['applause', 'shyness', 'rain'] },
          weather: { wordId: 'fe2_snow', q: 'White ___ falls outside the window.', full: 'White snow falls outside the window.', ans: 'snow', opts: ['snow', 'hug', 'tiredness'] },
        },
      },
    ],
  },
  // ============================================================
  // ⏰ 동사 시제 정리 — 10세트 (120장) · 40개 동사 × 3시제
  //   과거·현재·미래 모양과 소리가 모두 다르도록 고른 동사만 (read 같은 동형 과거 금지!)
  // ============================================================
  {
    id: 'verbs', emoji: '⏰', kind: 'verbs',
    sets: [
      {
        id: '1',
        cards: [
          { id: 'v1_past_go',   cat: 'past',    verb: 'go',   icon: 'v_go',   word: 'went',     gloss: '갔어요',     ex: 'Yesterday I went to school.' },
          { id: 'v1_pres_eat',  cat: 'present', verb: 'eat',  icon: 'v_eat',  word: 'eat',      gloss: '먹어요',     ex: 'Every day I eat breakfast.' },
          { id: 'v1_fut_see',   cat: 'future',  verb: 'see',  icon: 'v_see',  word: 'will see', gloss: '볼 거예요',  ex: 'Tomorrow I will see a doctor.' },
          { id: 'v1_pres_buy',  cat: 'present', verb: 'buy',  icon: 'v_buy',  word: 'buy',      gloss: '사요',       ex: 'Every day I buy snacks.' },
          { id: 'v1_past_eat',  cat: 'past',    verb: 'eat',  icon: 'v_eat',  word: 'ate',      gloss: '먹었어요',   ex: 'Yesterday I ate an apple.' },
          { id: 'v1_pres_go',   cat: 'present', verb: 'go',   icon: 'v_go',   word: 'go',       gloss: '가요',       ex: 'Every day I go to school.' },
          { id: 'v1_fut_go',    cat: 'future',  verb: 'go',   icon: 'v_go',   word: 'will go',  gloss: '갈 거예요',  ex: 'Tomorrow I will go to school.' },
          { id: 'v1_fut_buy',   cat: 'future',  verb: 'buy',  icon: 'v_buy',  word: 'will buy', gloss: '살 거예요',  ex: 'Tomorrow I will buy a new bag.' },
          { id: 'v1_past_see',  cat: 'past',    verb: 'see',  icon: 'v_see',  word: 'saw',      gloss: '봤어요',     ex: 'Yesterday I saw a movie.' },
          { id: 'v1_pres_see',  cat: 'present', verb: 'see',  icon: 'v_see',  word: 'see',      gloss: '봐요',       ex: 'Every day I see my friends.' },
          { id: 'v1_fut_eat',   cat: 'future',  verb: 'eat',  icon: 'v_eat',  word: 'will eat', gloss: '먹을 거예요', ex: 'Tomorrow I will eat pizza.' },
          { id: 'v1_past_buy',  cat: 'past',    verb: 'buy',  icon: 'v_buy',  word: 'bought',   gloss: '샀어요',     ex: 'Yesterday I bought a book.' },
        ],
        bonus: {
          past:    { wordId: 'v1_past_go', q: 'Yesterday I ___ to school.',  full: 'Yesterday I went to school.',      ans: 'went',    opts: ['went', 'go', 'will go'] },
          present: { wordId: 'v1_pres_go', q: 'Every day I ___ to school.',  full: 'Every day I go to school.',        ans: 'go',      opts: ['go', 'went', 'will go'] },
          future:  { wordId: 'v1_fut_go',  q: 'Tomorrow I ___ to school.',   full: 'Tomorrow I will go to school.',    ans: 'will go', opts: ['will go', 'go', 'went'] },
        },
      },
      {
        id: '2',
        cards: [
          { id: 'v2_past_study', cat: 'past',    verb: 'study', icon: 'v_study', word: 'studied',   gloss: '공부했어요',   ex: 'Yesterday I studied English.' },
          { id: 'v2_pres_take',  cat: 'present', verb: 'take',  icon: 'v_take',  word: 'take',      gloss: '타요',        ex: 'Every day I take the bus.' },
          { id: 'v2_fut_meet',   cat: 'future',  verb: 'meet',  icon: 'v_meet',  word: 'will meet', gloss: '만날 거예요',  ex: 'Tomorrow I will meet my cousin.' },
          { id: 'v2_pres_drink', cat: 'present', verb: 'drink', icon: 'v_drink', word: 'drink',     gloss: '마셔요',      ex: 'Every day I drink water.' },
          { id: 'v2_past_take',  cat: 'past',    verb: 'take',  icon: 'v_take',  word: 'took',      gloss: '탔어요',      ex: 'Yesterday I took the bus.' },
          { id: 'v2_pres_study', cat: 'present', verb: 'study', icon: 'v_study', word: 'study',     gloss: '공부해요',    ex: 'Every day I study English.' },
          { id: 'v2_fut_study',  cat: 'future',  verb: 'study', icon: 'v_study', word: 'will study', gloss: '공부할 거예요', ex: 'Tomorrow I will study math.' },
          { id: 'v2_fut_drink',  cat: 'future',  verb: 'drink', icon: 'v_drink', word: 'will drink', gloss: '마실 거예요', ex: 'Tomorrow I will drink tea.' },
          { id: 'v2_past_meet',  cat: 'past',    verb: 'meet',  icon: 'v_meet',  word: 'met',       gloss: '만났어요',    ex: 'Yesterday I met my teacher.' },
          { id: 'v2_pres_meet',  cat: 'present', verb: 'meet',  icon: 'v_meet',  word: 'meet',      gloss: '만나요',      ex: 'Every day I meet my friends.' },
          { id: 'v2_fut_take',   cat: 'future',  verb: 'take',  icon: 'v_take',  word: 'will take', gloss: '탈 거예요',   ex: 'Tomorrow I will take a taxi.' },
          { id: 'v2_past_drink', cat: 'past',    verb: 'drink', icon: 'v_drink', word: 'drank',     gloss: '마셨어요',    ex: 'Yesterday I drank milk.' },
        ],
        bonus: {
          past:    { wordId: 'v2_past_study', q: 'Yesterday I ___ English.', full: 'Yesterday I studied English.',   ans: 'studied',    opts: ['studied', 'study', 'will study'] },
          present: { wordId: 'v2_pres_study', q: 'Every day I ___ English.', full: 'Every day I study English.',     ans: 'study',      opts: ['study', 'studied', 'will study'] },
          future:  { wordId: 'v2_fut_study',  q: 'Tomorrow I ___ math.',     full: 'Tomorrow I will study math.',    ans: 'will study', opts: ['will study', 'study', 'studied'] },
        },
      },
      {
        id: '3',
        cards: [
          { id: 'v3_past_make',  cat: 'past',    verb: 'make',  icon: 'v_make',  word: 'made',      gloss: '만들었어요',  ex: 'Yesterday I made a cake.' },
          { id: 'v3_pres_speak', cat: 'present', verb: 'speak', icon: 'v_speak', word: 'speak',     gloss: '말해요',      ex: 'Every day I speak English.' },
          { id: 'v3_fut_run',    cat: 'future',  verb: 'run',   icon: 'v_run',   word: 'will run',  gloss: '달릴 거예요', ex: 'Tomorrow I will run in the park.' },
          { id: 'v3_pres_write', cat: 'present', verb: 'write', icon: 'v_write', word: 'write',     gloss: '써요',        ex: 'Every day I write a diary.' },
          { id: 'v3_past_speak', cat: 'past',    verb: 'speak', icon: 'v_speak', word: 'spoke',     gloss: '말했어요',    ex: 'Yesterday I spoke English.' },
          { id: 'v3_pres_make',  cat: 'present', verb: 'make',  icon: 'v_make',  word: 'make',      gloss: '만들어요',    ex: 'Every day I make breakfast.' },
          { id: 'v3_fut_make',   cat: 'future',  verb: 'make',  icon: 'v_make',  word: 'will make', gloss: '만들 거예요', ex: 'Tomorrow I will make kimbap.' },
          { id: 'v3_fut_write',  cat: 'future',  verb: 'write', icon: 'v_write', word: 'will write', gloss: '쓸 거예요',  ex: 'Tomorrow I will write an email.' },
          { id: 'v3_past_run',   cat: 'past',    verb: 'run',   icon: 'v_run',   word: 'ran',       gloss: '달렸어요',    ex: 'Yesterday I ran in the park.' },
          { id: 'v3_pres_run',   cat: 'present', verb: 'run',   icon: 'v_run',   word: 'run',       gloss: '달려요',      ex: 'Every day I run in the park.' },
          { id: 'v3_fut_speak',  cat: 'future',  verb: 'speak', icon: 'v_speak', word: 'will speak', gloss: '말할 거예요', ex: 'Tomorrow I will speak with my teacher.' },
          { id: 'v3_past_write', cat: 'past',    verb: 'write', icon: 'v_write', word: 'wrote',     gloss: '썼어요',      ex: 'Yesterday I wrote a letter.' },
        ],
        bonus: {
          past:    { wordId: 'v3_past_make', q: 'Yesterday I ___ a cake.',   full: 'Yesterday I made a cake.',     ans: 'made',      opts: ['made', 'make', 'will make'] },
          present: { wordId: 'v3_pres_make', q: 'Every day I ___ breakfast.', full: 'Every day I make breakfast.',  ans: 'make',      opts: ['make', 'made', 'will make'] },
          future:  { wordId: 'v3_fut_make',  q: 'Tomorrow I ___ kimbap.',    full: 'Tomorrow I will make kimbap.', ans: 'will make', opts: ['will make', 'make', 'made'] },
        },
      },
      {
        id: '4',
        cards: [
          { id: 'v4_past_walk', cat: 'past', verb: 'walk', icon: 'v_walk', word: 'walked', gloss: '걸었어요', ex: 'Yesterday I walked to school.' },
          { id: 'v4_pres_jump', cat: 'present', verb: 'jump', icon: 'v_jump', word: 'jump', gloss: '뛰어요', ex: 'Every day I jump rope in gym class.' },
          { id: 'v4_fut_laugh', cat: 'future', verb: 'laugh', icon: 'v_laugh', word: 'will laugh', gloss: '웃을 거예요', ex: 'Tomorrow we will laugh at funny cartoons.' },
          { id: 'v4_pres_cry', cat: 'present', verb: 'cry', icon: 'v_cry', word: 'cry', gloss: '울어요', ex: 'Babies cry when they are hungry.' },
          { id: 'v4_past_jump', cat: 'past', verb: 'jump', icon: 'v_jump', word: 'jumped', gloss: '뛰었어요', ex: 'Yesterday I jumped high in gym class.' },
          { id: 'v4_pres_walk', cat: 'present', verb: 'walk', icon: 'v_walk', word: 'walk', gloss: '걸어요', ex: 'Every day I walk to school.' },
          { id: 'v4_fut_walk', cat: 'future', verb: 'walk', icon: 'v_walk', word: 'will walk', gloss: '걸을 거예요', ex: 'Tomorrow I will walk to school.' },
          { id: 'v4_fut_cry', cat: 'future', verb: 'cry', icon: 'v_cry', word: 'will cry', gloss: '울 거예요', ex: 'Tomorrow I will cry at the sad movie.' },
          { id: 'v4_past_laugh', cat: 'past', verb: 'laugh', icon: 'v_laugh', word: 'laughed', gloss: '웃었어요', ex: 'Yesterday I laughed at a funny cartoon.' },
          { id: 'v4_pres_laugh', cat: 'present', verb: 'laugh', icon: 'v_laugh', word: 'laugh', gloss: '웃어요', ex: 'We laugh at funny cartoons every day.' },
          { id: 'v4_fut_jump', cat: 'future', verb: 'jump', icon: 'v_jump', word: 'will jump', gloss: '뛸 거예요', ex: 'Tomorrow I will jump rope in gym class.' },
          { id: 'v4_past_cry', cat: 'past', verb: 'cry', icon: 'v_cry', word: 'cried', gloss: '울었어요', ex: 'Yesterday I cried at the sad movie.' },
        ],
        bonus: {
          past: { wordId: 'v4_past_walk', q: 'Yesterday I ___ to school.', full: 'Yesterday I walked to school.', ans: 'walked', opts: ['walked', 'walk', 'will walk'] },
          present: { wordId: 'v4_pres_walk', q: 'Every day I ___ to school.', full: 'Every day I walk to school.', ans: 'walk', opts: ['walk', 'walked', 'will walk'] },
          future: { wordId: 'v4_fut_walk', q: 'Tomorrow I ___ to school.', full: 'Tomorrow I will walk to school.', ans: 'will walk', opts: ['will walk', 'walk', 'walked'] },
        },
      },
      {
        id: '5',
        cards: [
          { id: 'v5_past_learn', cat: 'past', verb: 'learn', icon: 'v_learn', word: 'learned', gloss: '배웠어요', ex: 'Yesterday I learned ten new words.' },
          { id: 'v5_pres_teach', cat: 'present', verb: 'teach', icon: 'v_teach', word: 'teach', gloss: '가르쳐요', ex: 'I teach my little brother English every day.' },
          { id: 'v5_fut_open', cat: 'future', verb: 'open', icon: 'v_open', word: 'will open', gloss: '열 거예요', ex: 'Tomorrow I will open the window.' },
          { id: 'v5_pres_close', cat: 'present', verb: 'close', icon: 'v_close', word: 'close', gloss: '닫아요', ex: 'Every day I close the door.' },
          { id: 'v5_past_teach', cat: 'past', verb: 'teach', icon: 'v_teach', word: 'taught', gloss: '가르쳤어요', ex: 'Yesterday I taught my little brother English.' },
          { id: 'v5_pres_learn', cat: 'present', verb: 'learn', icon: 'v_learn', word: 'learn', gloss: '배워요', ex: 'Every day I learn ten new words.' },
          { id: 'v5_fut_learn', cat: 'future', verb: 'learn', icon: 'v_learn', word: 'will learn', gloss: '배울 거예요', ex: 'Tomorrow I will learn ten new words.' },
          { id: 'v5_fut_close', cat: 'future', verb: 'close', icon: 'v_close', word: 'will close', gloss: '닫을 거예요', ex: 'Tomorrow I will close the door.' },
          { id: 'v5_past_open', cat: 'past', verb: 'open', icon: 'v_open', word: 'opened', gloss: '열었어요', ex: 'Yesterday I opened the window.' },
          { id: 'v5_pres_open', cat: 'present', verb: 'open', icon: 'v_open', word: 'open', gloss: '열어요', ex: 'Every day I open the window.' },
          { id: 'v5_fut_teach', cat: 'future', verb: 'teach', icon: 'v_teach', word: 'will teach', gloss: '가르칠 거예요', ex: 'Tomorrow I will teach my little brother English.' },
          { id: 'v5_past_close', cat: 'past', verb: 'close', icon: 'v_close', word: 'closed', gloss: '닫았어요', ex: 'Yesterday I closed the door.' },
        ],
        bonus: {
          past: { wordId: 'v5_past_learn', q: 'Yesterday I ___ ten new words.', full: 'Yesterday I learned ten new words.', ans: 'learned', opts: ['learned', 'learn', 'will learn'] },
          present: { wordId: 'v5_pres_learn', q: 'Every day I ___ ten new words.', full: 'Every day I learn ten new words.', ans: 'learn', opts: ['learn', 'learned', 'will learn'] },
          future: { wordId: 'v5_fut_learn', q: 'Tomorrow I ___ ten new words.', full: 'Tomorrow I will learn ten new words.', ans: 'will learn', opts: ['will learn', 'learn', 'learned'] },
        },
      },
      {
        id: '6',
        cards: [
          { id: 'v6_past_find', cat: 'past', verb: 'find', icon: 'v_find', word: 'found', gloss: '찾았어요', ex: 'Yesterday I found my lost key.' },
          { id: 'v6_pres_wash', cat: 'present', verb: 'wash', icon: 'v_wash', word: 'wash', gloss: '씻어요', ex: 'Every day I wash my hands.' },
          { id: 'v6_fut_cook', cat: 'future', verb: 'cook', icon: 'v_cook', word: 'will cook', gloss: '요리할 거예요', ex: 'Tomorrow I will cook dinner with my mom.' },
          { id: 'v6_pres_clean', cat: 'present', verb: 'clean', icon: 'v_clean', word: 'clean', gloss: '청소해요', ex: 'Every day I clean my room.' },
          { id: 'v6_past_wash', cat: 'past', verb: 'wash', icon: 'v_wash', word: 'washed', gloss: '씻었어요', ex: 'Yesterday I washed my hands.' },
          { id: 'v6_pres_find', cat: 'present', verb: 'find', icon: 'v_find', word: 'find', gloss: '찾아요', ex: 'Every day I find new words in the book.' },
          { id: 'v6_fut_find', cat: 'future', verb: 'find', icon: 'v_find', word: 'will find', gloss: '찾을 거예요', ex: 'Tomorrow I will find my lost key.' },
          { id: 'v6_fut_clean', cat: 'future', verb: 'clean', icon: 'v_clean', word: 'will clean', gloss: '청소할 거예요', ex: 'Tomorrow I will clean my room.' },
          { id: 'v6_past_cook', cat: 'past', verb: 'cook', icon: 'v_cook', word: 'cooked', gloss: '요리했어요', ex: 'Yesterday I cooked fried rice.' },
          { id: 'v6_pres_cook', cat: 'present', verb: 'cook', icon: 'v_cook', word: 'cook', gloss: '요리해요', ex: 'Every day I cook dinner with my mom.' },
          { id: 'v6_fut_wash', cat: 'future', verb: 'wash', icon: 'v_wash', word: 'will wash', gloss: '씻을 거예요', ex: 'Tomorrow I will wash my hands.' },
          { id: 'v6_past_clean', cat: 'past', verb: 'clean', icon: 'v_clean', word: 'cleaned', gloss: '청소했어요', ex: 'Yesterday I cleaned my room.' },
        ],
        bonus: {
          past: { wordId: 'v6_past_find', q: 'Yesterday I ___ my lost key.', full: 'Yesterday I found my lost key.', ans: 'found', opts: ['found', 'find', 'will find'] },
          present: { wordId: 'v6_pres_find', q: 'Every day I ___ new words in the book.', full: 'Every day I find new words in the book.', ans: 'find', opts: ['find', 'found', 'will find'] },
          future: { wordId: 'v6_fut_find', q: 'Tomorrow I ___ my lost key.', full: 'Tomorrow I will find my lost key.', ans: 'will find', opts: ['will find', 'find', 'found'] },
        },
      },
      {
        id: '7',
        cards: [
          { id: 'v7_past_getup', cat: 'past', verb: 'getup', icon: 'v_getup', word: 'got up', gloss: '일어났어요', ex: 'Yesterday I got up at seven in the morning.' },
          { id: 'v7_pres_brush', cat: 'present', verb: 'brush', icon: 'v_brush', word: 'brush', gloss: '양치해요', ex: 'I brush my teeth before sleeping.' },
          { id: 'v7_fut_wear', cat: 'future', verb: 'wear', icon: 'v_wear', word: 'will wear', gloss: '입을 거예요', ex: 'Tomorrow I will wear my new dress.' },
          { id: 'v7_pres_takeoff', cat: 'present', verb: 'takeoff', icon: 'v_takeoff', word: 'take off', gloss: '벗어요', ex: 'I take off my shoes at the door.' },
          { id: 'v7_past_brush', cat: 'past', verb: 'brush', icon: 'v_brush', word: 'brushed', gloss: '양치했어요', ex: 'Yesterday I brushed my teeth before bed.' },
          { id: 'v7_pres_getup', cat: 'present', verb: 'getup', icon: 'v_getup', word: 'get up', gloss: '일어나요', ex: 'Every day I get up at seven in the morning.' },
          { id: 'v7_fut_getup', cat: 'future', verb: 'getup', icon: 'v_getup', word: 'will get up', gloss: '일어날 거예요', ex: 'Tomorrow I will get up early in the morning.' },
          { id: 'v7_fut_takeoff', cat: 'future', verb: 'takeoff', icon: 'v_takeoff', word: 'will take off', gloss: '벗을 거예요', ex: 'When it gets warm, I will take off my coat.' },
          { id: 'v7_past_wear', cat: 'past', verb: 'wear', icon: 'v_wear', word: 'wore', gloss: '입었어요', ex: 'Yesterday I wore my new coat.' },
          { id: 'v7_pres_wear', cat: 'present', verb: 'wear', icon: 'v_wear', word: 'wear', gloss: '입어요', ex: 'I wear warm clothes when it is cold.' },
          { id: 'v7_fut_brush', cat: 'future', verb: 'brush', icon: 'v_brush', word: 'will brush', gloss: '양치할 거예요', ex: 'Tonight I will brush my teeth after dinner.' },
          { id: 'v7_past_takeoff', cat: 'past', verb: 'takeoff', icon: 'v_takeoff', word: 'took off', gloss: '벗었어요', ex: 'Yesterday I took off my shoes at the door.' },
        ],
        bonus: {
          past: { wordId: 'v7_past_getup', q: 'Yesterday I ___ at seven in the morning.', full: 'Yesterday I got up at seven in the morning.', ans: 'got up', opts: ['got up', 'get up', 'will get up'] },
          present: { wordId: 'v7_pres_getup', q: 'Every day I ___ at seven in the morning.', full: 'Every day I get up at seven in the morning.', ans: 'get up', opts: ['get up', 'got up', 'will get up'] },
          future: { wordId: 'v7_fut_getup', q: 'Tomorrow I ___ early in the morning.', full: 'Tomorrow I will get up early in the morning.', ans: 'will get up', opts: ['will get up', 'get up', 'got up'] },
        },
      },
      {
        id: '8',
        cards: [
          { id: 'v8_past_tidy', cat: 'past', verb: 'tidy', icon: 'v_tidy', word: 'tidied up', gloss: '치웠어요', ex: 'Yesterday I tidied up my messy room.' },
          { id: 'v8_pres_wipe', cat: 'present', verb: 'wipe', icon: 'v_wipe', word: 'wipe', gloss: '닦아요', ex: 'I wipe my hands before eating.' },
          { id: 'v8_fut_laundry', cat: 'future', verb: 'laundry', icon: 'v_laundry', word: 'will do the laundry', gloss: '빨래할 거예요', ex: 'Tomorrow I will do the laundry in the morning.' },
          { id: 'v8_pres_dishes', cat: 'present', verb: 'dishes', icon: 'v_dishes', word: 'do the dishes', gloss: '설거지해요', ex: 'Every night I do the dishes after dinner.' },
          { id: 'v8_past_wipe', cat: 'past', verb: 'wipe', icon: 'v_wipe', word: 'wiped', gloss: '닦았어요', ex: 'Yesterday I wiped the desk clean.' },
          { id: 'v8_pres_tidy', cat: 'present', verb: 'tidy', icon: 'v_tidy', word: 'tidy up', gloss: '치워요', ex: 'Every day I tidy up my desk after school.' },
          { id: 'v8_fut_tidy', cat: 'future', verb: 'tidy', icon: 'v_tidy', word: 'will tidy up', gloss: '치울 거예요', ex: 'Tomorrow I will tidy up the whole house.' },
          { id: 'v8_fut_dishes', cat: 'future', verb: 'dishes', icon: 'v_dishes', word: 'will do the dishes', gloss: '설거지할 거예요', ex: 'Tonight I will do the dishes after dinner.' },
          { id: 'v8_past_laundry', cat: 'past', verb: 'laundry', icon: 'v_laundry', word: 'did the laundry', gloss: '빨래했어요', ex: 'Yesterday I did the laundry with my mom.' },
          { id: 'v8_pres_laundry', cat: 'present', verb: 'laundry', icon: 'v_laundry', word: 'do the laundry', gloss: '빨래해요', ex: 'On Saturdays I do the laundry with my mom.' },
          { id: 'v8_fut_wipe', cat: 'future', verb: 'wipe', icon: 'v_wipe', word: 'will wipe', gloss: '닦을 거예요', ex: 'Tonight I will wipe the window.' },
          { id: 'v8_past_dishes', cat: 'past', verb: 'dishes', icon: 'v_dishes', word: 'did the dishes', gloss: '설거지했어요', ex: 'Yesterday I did the dishes after dinner.' },
        ],
        bonus: {
          past: { wordId: 'v8_past_tidy', q: 'Yesterday I ___ my messy room.', full: 'Yesterday I tidied up my messy room.', ans: 'tidied up', opts: ['tidied up', 'tidy up', 'will tidy up'] },
          present: { wordId: 'v8_pres_tidy', q: 'Every day I ___ my desk after school.', full: 'Every day I tidy up my desk after school.', ans: 'tidy up', opts: ['tidy up', 'tidied up', 'will tidy up'] },
          future: { wordId: 'v8_fut_tidy', q: 'Tomorrow I ___ the whole house.', full: 'Tomorrow I will tidy up the whole house.', ans: 'will tidy up', opts: ['will tidy up', 'tidy up', 'tidied up'] },
        },
      },
      {
        id: '9',
        cards: [
          { id: 'v9_past_send', cat: 'past', verb: 'send', icon: 'v_send', word: 'sent', gloss: '보냈어요', ex: 'Yesterday I sent a photo to my friend.' },
          { id: 'v9_pres_receive', cat: 'present', verb: 'receive', icon: 'v_receive', word: 'receive', gloss: '받아요', ex: 'I receive a letter on my birthday.' },
          { id: 'v9_fut_take', cat: 'future', verb: 'take', icon: 'v_take', word: 'will take', gloss: '찍을 거예요', ex: 'Tomorrow I will take a picture at the beach.' },
          { id: 'v9_pres_press', cat: 'present', verb: 'press', icon: 'v_press', word: 'press', gloss: '눌러요', ex: 'Press the green button to play the song.' },
          { id: 'v9_past_receive', cat: 'past', verb: 'receive', icon: 'v_receive', word: 'received', gloss: '받았어요', ex: 'Yesterday I received a gift from my friend.' },
          { id: 'v9_pres_send', cat: 'present', verb: 'send', icon: 'v_send', word: 'send', gloss: '보내요', ex: 'Every weekend I send a letter to my grandma.' },
          { id: 'v9_fut_send', cat: 'future', verb: 'send', icon: 'v_send', word: 'will send', gloss: '보낼 거예요', ex: 'Tomorrow I will send a message to my friend.' },
          { id: 'v9_fut_press', cat: 'future', verb: 'press', icon: 'v_press', word: 'will press', gloss: '누를 거예요', ex: 'When I arrive, I will press the doorbell.' },
          { id: 'v9_past_take', cat: 'past', verb: 'take', icon: 'v_take', word: 'took', gloss: '찍었어요', ex: 'Yesterday I took a picture of flowers in the park.' },
          { id: 'v9_pres_take', cat: 'present', verb: 'take', icon: 'v_take', word: 'take', gloss: '찍어요', ex: 'I take pictures with my phone every day.' },
          { id: 'v9_fut_receive', cat: 'future', verb: 'receive', icon: 'v_receive', word: 'will receive', gloss: '받을 거예요', ex: 'Tomorrow I will receive a package at home.' },
          { id: 'v9_past_press', cat: 'past', verb: 'press', icon: 'v_press', word: 'pressed', gloss: '눌렀어요', ex: 'Yesterday I pressed the doorbell.' },
        ],
        bonus: {
          past: { wordId: 'v9_past_send', q: 'Yesterday I ___ a photo to my friend.', full: 'Yesterday I sent a photo to my friend.', ans: 'sent', opts: ['sent', 'send', 'will send'] },
          present: { wordId: 'v9_pres_send', q: 'Every weekend I ___ a letter to my grandma.', full: 'Every weekend I send a letter to my grandma.', ans: 'send', opts: ['send', 'sent', 'will send'] },
          future: { wordId: 'v9_fut_send', q: 'Tomorrow I ___ a message to my friend.', full: 'Tomorrow I will send a message to my friend.', ans: 'will send', opts: ['will send', 'send', 'sent'] },
        },
      },
      {
        id: '10',
        cards: [
          { id: 'v10_past_wait', cat: 'past', verb: 'wait', icon: 'v_wait', word: 'waited', gloss: '기다렸어요', ex: 'Yesterday I waited twenty minutes at the bus stop.' },
          { id: 'v10_pres_ride', cat: 'present', verb: 'ride', icon: 'v_ride', word: 'ride', gloss: '타요', ex: 'When the weather is nice, I ride a bike.' },
          { id: 'v10_fut_getoff', cat: 'future', verb: 'getoff', icon: 'v_getoff', word: 'will get off', gloss: '내릴 거예요', ex: 'Tomorrow I will get off at the next station.' },
          { id: 'v10_pres_exercise', cat: 'present', verb: 'exercise', icon: 'v_exercise', word: 'exercise', gloss: '운동해요', ex: 'I exercise every morning to stay healthy.' },
          { id: 'v10_past_ride', cat: 'past', verb: 'ride', icon: 'v_ride', word: 'rode', gloss: '탔어요', ex: 'Yesterday I rode a bike in the park.' },
          { id: 'v10_pres_wait', cat: 'present', verb: 'wait', icon: 'v_wait', word: 'wait', gloss: '기다려요', ex: 'I wait for my friend in front of the station.' },
          { id: 'v10_fut_wait', cat: 'future', verb: 'wait', icon: 'v_wait', word: 'will wait', gloss: '기다릴 거예요', ex: 'Tomorrow I will wait for my friend at the station.' },
          { id: 'v10_fut_exercise', cat: 'future', verb: 'exercise', icon: 'v_exercise', word: 'will exercise', gloss: '운동할 거예요', ex: 'Tomorrow I will exercise at the gym after work.' },
          { id: 'v10_past_getoff', cat: 'past', verb: 'getoff', icon: 'v_getoff', word: 'got off', gloss: '내렸어요', ex: 'Yesterday I got off the bus at the school stop.' },
          { id: 'v10_pres_getoff', cat: 'present', verb: 'getoff', icon: 'v_getoff', word: 'get off', gloss: '내려요', ex: 'I get off the bus near my house.' },
          { id: 'v10_fut_ride', cat: 'future', verb: 'ride', icon: 'v_ride', word: 'will ride', gloss: '탈 거예요', ex: 'On the weekend I will ride a bike by the river.' },
          { id: 'v10_past_exercise', cat: 'past', verb: 'exercise', icon: 'v_exercise', word: 'exercised', gloss: '운동했어요', ex: 'Yesterday I exercised for an hour in the park.' },
        ],
        bonus: {
          past: { wordId: 'v10_past_wait', q: 'Yesterday I ___ twenty minutes at the bus stop.', full: 'Yesterday I waited twenty minutes at the bus stop.', ans: 'waited', opts: ['waited', 'wait', 'will wait'] },
          present: { wordId: 'v10_pres_wait', q: 'I ___ for my friend in front of the station.', full: 'I wait for my friend in front of the station.', ans: 'wait', opts: ['wait', 'waited', 'will wait'] },
          future: { wordId: 'v10_fut_wait', q: 'Tomorrow I ___ for my friend at the station.', full: 'Tomorrow I will wait for my friend at the station.', ans: 'will wait', opts: ['will wait', 'wait', 'waited'] },
        },
      },
    ],
  },
];

// 세트를 펼친 전체 순서 (부엌1 → … → 감정·날씨2 → 동사10) = 30세트 · 360장
export const TIDY_FLAT = TIDY_ROOMS.flatMap((r) => r.sets.map((s) => ({ roomId: r.id, setId: s.id })));
export const TIDY_TOTAL_SETS = TIDY_FLAT.length;
export const TIDY_TOTAL_CARDS = TIDY_ROOMS.reduce((n, r) => n + r.sets.reduce((m, s) => m + s.cards.length, 0), 0);

export function tidyRoom(id) { return TIDY_ROOMS.find((r) => r.id === id) || TIDY_ROOMS[0]; }
export function tidySet(roomId, setId) { const r = tidyRoom(roomId); return r.sets.find((s) => s.id === String(setId)) || r.sets[0]; }
export function tidyNextSet(roomId, setId) {
  const i = TIDY_FLAT.findIndex((x) => x.roomId === roomId && x.setId === String(setId));
  return i >= 0 && i < TIDY_FLAT.length - 1 ? TIDY_FLAT[i + 1] : null;
}
