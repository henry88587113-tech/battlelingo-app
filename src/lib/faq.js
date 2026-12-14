/* ==========================================================================
 * ❓ 배틀링고 FAQ (8개국어)
 *  - 일반 유저용: generalFaq(lang)  → 7개 질문·답변 + 카테고리
 *  - 대회별 맞춤: tournamentFaqData(tournament, lang) → 대회 데이터를 읽어
 *    문제 수·팀 정원·사진 필수 여부·형식·난이도·일정을 그대로 답변에 넣는다.
 * 번역 문구는 각 언어 배열이 아니라 언어별 객체에 직접 적는다(초보자 말투 유지).
 * ========================================================================== */

export const FAQ_LANGS = ["ko", "en", "id", "ar", "ja", "zh", "my", "vi"];

export function normalizeFaqLang(lang) {
  const code = String(lang || "").trim().toLowerCase();
  return FAQ_LANGS.includes(code) ? code : "ko";
}

// ================================================================ 일반 FAQ
export const GENERAL_FAQ = {
  ko: {
    eyebrow: "HELP CENTER",
    title: "자주 묻는 질문",
    subtitle: "처음 오셨다면 아래 7개만 읽어 보세요. 3분이면 충분해요.",
    allLabel: "전체",
    categories: {
      start: "시작하기",
      login: "로그인",
      game: "게임 방법",
      friends: "친구와 함께",
      help: "문제 해결",
    },
    countTemplate: "질문 {n}개",
    empty: "이 카테고리에는 질문이 없어요.",
    expand: "답변 펼치기",
    collapse: "답변 접기",
    moreTitle: "더 궁금한 게 있나요?",
    moreBody: "글로벌 커뮤니티에 남겨 주시면 운영진이 직접 답해 드려요.",
    communityButton: "커뮤니티에서 묻기",
    playButton: "바로 게임 해보기",
    items: [
      {
        id: "install",
        cat: "start",
        q: "앱을 따로 깔아야 하나요?",
        a: "아니요, 필요 없어요.",
        points: [
          "인터넷 주소 battlelingo.com 만 열면 폰·컴퓨터 어디서나 바로 돼요.",
          "홈 화면에 아이콘으로 두고 싶으면 앱 설치 버튼을 누르면 돼요(선택).",
        ],
      },
      {
        id: "cost",
        cat: "start",
        q: "돈 내야 하나요?",
        a: "아니요, 전부 무료예요.",
        points: [
          "가입·게임·랭킹·대회 신청까지 모두 무료예요.",
          "결제 창이 나오는 곳은 없어요.",
        ],
      },
      {
        id: "level",
        cat: "game",
        q: "영어나 한국어를 잘 못해도 되나요?",
        a: "네! 잘 못해도 괜찮아요.",
        points: [
          "초급 문제가 아주 많아요.",
          "AI 봇과 혼자 연습하는 모드도 있어요(상대가 없어도 연습할 수 있어요).",
          "틀려도 점수만 안 오를 뿐, 다음 문제로 계속 넘어가요.",
        ],
      },
      {
        id: "login",
        cat: "login",
        q: "로그인은 어떻게 하나요?",
        a: "버튼 한 번이면 3초 만에 끝나요.",
        points: [
          "오른쪽 위 로그인 → Google로 계속하기 버튼을 누르세요.",
          "구글 계정이 없으면 이메일로도 가입할 수 있어요.",
          "로그인해야 기록·랭킹·대회 신청이 저장돼요.",
        ],
      },
      {
        id: "howto",
        cat: "game",
        q: "게임은 어떻게 진행되나요?",
        a: "짧은 게임 5개가 이어지고, 한 판에 2~5분이면 끝나요.",
        points: [
          "빈칸 채우기·문장 순서·타자·동사 타이핑·그림 고르기, 5가지 게임이에요.",
          "문제를 풀면 바로 다음 문제로 넘어가요. 정답 1개당 10점이에요.",
          "점수가 같으면 먼저 끝낸 쪽이 이겨요.",
        ],
      },
      {
        id: "friends",
        cat: "friends",
        q: "친구랑 같이 할 수 있나요?",
        a: "네! 방을 만들고 6자리 코드만 보내면 돼요.",
        points: [
          "한국어 배틀 또는 영어 배틀에서 방 만들기를 누르세요.",
          "만들어진 6자리 방 코드를 카톡으로 친구에게 보내세요.",
          "친구는 코드를 입력하면 바로 들어와요. (3:3은 3명이 한 팀이에요.)",
        ],
      },
      {
        id: "fix",
        cat: "help",
        q: "소리가 안 나요 / 화면이 이상해요",
        a: "대부분 두 가지로 해결돼요.",
        points: [
          "폰 무음 모드를 풀고 볼륨을 올려 보세요.",
          "페이지를 새로고침(당겨서 새로고침)해 보세요.",
          "그래도 안 되면 브라우저를 최신으로 바꾸거나 Chrome으로 열어 보세요.",
        ],
      },
    ],
  },

  en: {
    eyebrow: "HELP CENTER",
    title: "Frequently asked questions",
    subtitle: "New here? Just read the seven answers below — three minutes is enough.",
    allLabel: "All",
    categories: {
      start: "Getting started",
      login: "Sign in",
      game: "How to play",
      friends: "Play with friends",
      help: "Troubleshooting",
    },
    countTemplate: "{n} questions",
    empty: "No questions in this category yet.",
    expand: "Show answer",
    collapse: "Hide answer",
    moreTitle: "Still have a question?",
    moreBody: "Post it in the Global Community and our team will answer you directly.",
    communityButton: "Ask in the community",
    playButton: "Play a game now",
    items: [
      {
        id: "install",
        cat: "start",
        q: "Do I need to install an app?",
        a: "No, you don't.",
        points: [
          "Just open battlelingo.com — it works on your phone or computer right away.",
          "If you want an icon on your home screen, tap the install app button (optional).",
        ],
      },
      {
        id: "cost",
        cat: "start",
        q: "Do I have to pay?",
        a: "No, everything is free.",
        points: [
          "Signing up, playing, rankings and tournament entry are all free.",
          "You won't see a payment window anywhere.",
        ],
      },
      {
        id: "level",
        cat: "game",
        q: "Can I join if my Korean or English is not good?",
        a: "Yes — that is completely fine.",
        points: [
          "There are plenty of beginner questions.",
          "There is also a mode where you practise alone against an AI bot.",
          "A wrong answer only means no points; you move on to the next question.",
        ],
      },
      {
        id: "login",
        cat: "login",
        q: "How do I sign in?",
        a: "One button, about three seconds.",
        points: [
          "Tap Sign in at the top right, then Continue with Google.",
          "If you don't have a Google account, you can sign up with email.",
          "Signing in saves your record, ranking and tournament entry.",
        ],
      },
      {
        id: "howto",
        cat: "game",
        q: "How does a game work?",
        a: "Five short games in a row — about two to five minutes per match.",
        points: [
          "Fill in the blank, sentence order, typing, verb typing and picture choice — five games.",
          "Answer and you move straight to the next question. 10 points per correct answer.",
          "If the score is tied, the team that finishes first wins.",
        ],
      },
      {
        id: "friends",
        cat: "friends",
        q: "Can I play with my friends?",
        a: "Yes — create a room and send the 6-character code.",
        points: [
          "Open Korean Battle or English Battle and tap Create room.",
          "Send the 6-character room code to your friends on KakaoTalk.",
          "They type the code and join right away. (3:3 means three players per team.)",
        ],
      },
      {
        id: "fix",
        cat: "help",
        q: "There is no sound / the screen looks wrong",
        a: "Two things usually fix it.",
        points: [
          "Turn off silent mode on your phone and raise the volume.",
          "Refresh the page (pull down to refresh on a phone).",
          "If it still happens, update your browser or open the site in Chrome.",
        ],
      },
    ],
  },

  id: {
    eyebrow: "PUSAT BANTUAN",
    title: "Pertanyaan yang sering diajukan",
    subtitle: "Baru di sini? Cukup baca tujuh jawaban di bawah. Tiga menit sudah cukup.",
    allLabel: "Semua",
    categories: {
      start: "Memulai",
      login: "Masuk",
      game: "Cara bermain",
      friends: "Bermain dengan teman",
      help: "Mengatasi masalah",
    },
    countTemplate: "{n} pertanyaan",
    empty: "Belum ada pertanyaan di kategori ini.",
    expand: "Lihat jawaban",
    collapse: "Tutup jawaban",
    moreTitle: "Masih ada pertanyaan?",
    moreBody: "Tulis di Komunitas Global, tim kami akan menjawab langsung.",
    communityButton: "Tanya di komunitas",
    playButton: "Main sekarang",
    items: [
      {
        id: "install",
        cat: "start",
        q: "Apakah saya harus memasang aplikasi?",
        a: "Tidak perlu.",
        points: [
          "Cukup buka battlelingo.com dan langsung bisa dipakai di HP atau komputer.",
          "Kalau ingin ikon di layar utama, tekan tombol pasang aplikasi (opsional).",
        ],
      },
      {
        id: "cost",
        cat: "start",
        q: "Apakah harus bayar?",
        a: "Tidak, semuanya gratis.",
        points: [
          "Daftar, bermain, peringkat, dan pendaftaran turnamen semuanya gratis.",
          "Tidak ada jendela pembayaran di mana pun.",
        ],
      },
      {
        id: "level",
        cat: "game",
        q: "Bahasa Korea atau Inggris saya belum lancar, boleh ikut?",
        a: "Boleh, tidak masalah sama sekali.",
        points: [
          "Ada banyak soal tingkat pemula.",
          "Ada juga mode latihan sendiri melawan bot AI.",
          "Kalau salah, hanya tidak dapat poin, lalu lanjut ke soal berikutnya.",
        ],
      },
      {
        id: "login",
        cat: "login",
        q: "Bagaimana cara masuk?",
        a: "Satu tombol, sekitar tiga detik.",
        points: [
          "Tekan Masuk di kanan atas, lalu Lanjutkan dengan Google.",
          "Kalau tidak punya akun Google, bisa daftar dengan email.",
          "Dengan masuk, catatan, peringkat, dan pendaftaran turnamen Anda tersimpan.",
        ],
      },
      {
        id: "howto",
        cat: "game",
        q: "Bagaimana permainannya?",
        a: "Lima permainan singkat berurutan, sekitar dua sampai lima menit per pertandingan.",
        points: [
          "Isi rumpang, susun kalimat, mengetik, mengetik kata kerja, dan pilih gambar — lima permainan.",
          "Setelah menjawab, langsung lanjut ke soal berikutnya. 10 poin untuk setiap jawaban benar.",
          "Kalau skor sama, tim yang selesai lebih dulu yang menang.",
        ],
      },
      {
        id: "friends",
        cat: "friends",
        q: "Bisa bermain dengan teman?",
        a: "Bisa. Buat ruang dan kirim kode 6 karakter.",
        points: [
          "Buka Battle Korea atau Battle Inggris lalu tekan Buat ruang.",
          "Kirim kode ruang 6 karakter ke teman lewat KakaoTalk.",
          "Mereka memasukkan kode dan langsung bergabung. (3:3 berarti tiga pemain per tim.)",
        ],
      },
      {
        id: "fix",
        cat: "help",
        q: "Tidak ada suara / tampilan terlihat aneh",
        a: "Biasanya dua hal ini menyelesaikannya.",
        points: [
          "Matikan mode senyap di HP dan naikkan volume.",
          "Muat ulang halaman (tarik ke bawah untuk memuat ulang).",
          "Kalau masih terjadi, perbarui browser atau buka situs di Chrome.",
        ],
      },
    ],
  },

  ar: {
    eyebrow: "مركز المساعدة",
    title: "الأسئلة الشائعة",
    subtitle: "أول مرة هنا؟ اقرأ الإجابات السبع أدناه فقط. ثلاث دقائق تكفي.",
    allLabel: "الكل",
    categories: {
      start: "البداية",
      login: "تسجيل الدخول",
      game: "طريقة اللعب",
      friends: "اللعب مع الأصدقاء",
      help: "حل المشكلات",
    },
    countTemplate: "{n} سؤالًا",
    empty: "لا توجد أسئلة في هذا القسم بعد.",
    expand: "عرض الإجابة",
    collapse: "إخفاء الإجابة",
    moreTitle: "هل لديك سؤال آخر؟",
    moreBody: "اكتبه في المجتمع العالمي وسيجيبك فريقنا مباشرة.",
    communityButton: "اسأل في المجتمع",
    playButton: "ابدأ اللعب الآن",
    items: [
      {
        id: "install",
        cat: "start",
        q: "هل يجب تثبيت تطبيق؟",
        a: "لا، لست بحاجة إلى ذلك.",
        points: [
          "افتح battlelingo.com فقط، ويعمل على الهاتف أو الكمبيوتر مباشرة.",
          "إذا أردت أيقونة على الشاشة الرئيسية، اضغط زر تثبيت التطبيق (اختياري).",
        ],
      },
      {
        id: "cost",
        cat: "start",
        q: "هل يجب أن أدفع؟",
        a: "لا، كل شيء مجاني.",
        points: [
          "التسجيل واللعب والتصنيف والتسجيل في البطولة كلها مجانية.",
          "لن تظهر لك نافذة دفع في أي مكان.",
        ],
      },
      {
        id: "level",
        cat: "game",
        q: "مستواي في الكورية أو الإنجليزية ضعيف، هل يمكنني المشاركة؟",
        a: "نعم، لا مشكلة إطلاقًا.",
        points: [
          "هناك أسئلة كثيرة للمبتدئين.",
          "وهناك أيضًا وضع تدريب تلعب فيه وحدك ضد روبوت ذكاء اصطناعي.",
          "الإجابة الخاطئة تعني فقط عدم الحصول على نقاط، ثم تنتقل إلى السؤال التالي.",
        ],
      },
      {
        id: "login",
        cat: "login",
        q: "كيف أسجّل الدخول؟",
        a: "زر واحد، حوالي ثلاث ثوانٍ.",
        points: [
          "اضغط تسجيل الدخول في أعلى اليمين، ثم المتابعة باستخدام Google.",
          "إذا لم يكن لديك حساب Google، يمكنك التسجيل بالبريد الإلكتروني.",
          "بعد تسجيل الدخول تُحفظ سجلاتك وتصنيفك وتسجيلك في البطولة.",
        ],
      },
      {
        id: "howto",
        cat: "game",
        q: "كيف تسير اللعبة؟",
        a: "خمس ألعاب قصيرة متتالية، والمباراة تستغرق من دقيقتين إلى خمس دقائق.",
        points: [
          "املأ الفراغ، رتّب الجملة، الكتابة، كتابة الفعل، واختيار الصورة — خمس ألعاب.",
          "بعد الإجابة تنتقل مباشرة إلى السؤال التالي. 10 نقاط لكل إجابة صحيحة.",
          "إذا تساوت النقاط، يفوز الفريق الذي ينتهي أولًا.",
        ],
      },
      {
        id: "friends",
        cat: "friends",
        q: "هل يمكنني اللعب مع أصدقائي؟",
        a: "نعم، أنشئ غرفة وأرسل الرمز المكوّن من 6 خانات.",
        points: [
          "افتح معركة الكورية أو معركة الإنجليزية واضغط إنشاء غرفة.",
          "أرسل رمز الغرفة المكوّن من 6 خانات إلى أصدقائك على كاكاوتوك.",
          "يُدخلون الرمز وينضمون فورًا. (3:3 يعني ثلاثة لاعبين لكل فريق.)",
        ],
      },
      {
        id: "fix",
        cat: "help",
        q: "لا يوجد صوت / الشاشة تبدو غريبة",
        a: "غالبًا يُحل الأمر بأمرين.",
        points: [
          "أوقف الوضع الصامت في الهاتف وارفع مستوى الصوت.",
          "أعد تحميل الصفحة (اسحب للأسفل للتحديث).",
          "إذا استمرت المشكلة، حدّث المتصفح أو افتح الموقع في Chrome.",
        ],
      },
    ],
  },

  ja: {
    eyebrow: "ヘルプセンター",
    title: "よくある質問",
    subtitle: "はじめての方は、下の7つだけ読めば大丈夫です。3分で足ります。",
    allLabel: "すべて",
    categories: {
      start: "はじめかた",
      login: "ログイン",
      game: "遊びかた",
      friends: "友だちと",
      help: "困ったとき",
    },
    countTemplate: "{n}件の質問",
    empty: "このカテゴリの質問はまだありません。",
    expand: "回答を見る",
    collapse: "回答を閉じる",
    moreTitle: "ほかに知りたいことはありますか？",
    moreBody: "グローバルコミュニティに書いていただければ、運営が直接お答えします。",
    communityButton: "コミュニティで質問する",
    playButton: "今すぐ遊ぶ",
    items: [
      {
        id: "install",
        cat: "start",
        q: "アプリをインストールする必要はありますか？",
        a: "いいえ、必要ありません。",
        points: [
          "battlelingo.com を開くだけで、スマホでもパソコンでもすぐに使えます。",
          "ホーム画面にアイコンを置きたいときは、アプリをインストールボタンを押してください（任意）。",
        ],
      },
      {
        id: "cost",
        cat: "start",
        q: "お金はかかりますか？",
        a: "いいえ、すべて無料です。",
        points: [
          "登録・ゲーム・ランキング・大会エントリーまですべて無料です。",
          "支払い画面はどこにも出てきません。",
        ],
      },
      {
        id: "level",
        cat: "game",
        q: "韓国語や英語が苦手でも大丈夫ですか？",
        a: "はい、まったく問題ありません。",
        points: [
          "初級の問題がたくさんあります。",
          "AIボットと一人で練習できるモードもあります。",
          "間違えても点数が入らないだけで、次の問題に進みます。",
        ],
      },
      {
        id: "login",
        cat: "login",
        q: "ログインはどうすればいいですか？",
        a: "ボタン1つ、3秒で終わります。",
        points: [
          "右上のログイン → Googleで続行 を押してください。",
          "Googleアカウントがなくても、メールで登録できます。",
          "ログインすると記録・ランキング・大会エントリーが保存されます。",
        ],
      },
      {
        id: "howto",
        cat: "game",
        q: "ゲームはどう進みますか？",
        a: "短いゲームが5つ続き、1試合2〜5分ほどです。",
        points: [
          "穴埋め・文の並べ替え・タイピング・動詞の入力・絵を選ぶ、の5種類です。",
          "答えるとすぐ次の問題に進みます。正解1問につき10点です。",
          "同点のときは、早く終えたチームの勝ちです。",
        ],
      },
      {
        id: "friends",
        cat: "friends",
        q: "友だちと一緒に遊べますか？",
        a: "はい。部屋を作って6桁のコードを送るだけです。",
        points: [
          "韓国語バトルか英語バトルで部屋を作るを押してください。",
          "できた6桁の部屋コードをカカオトークで友だちに送ってください。",
          "友だちはコードを入れるだけで参加できます。（3:3は1チーム3人です。）",
        ],
      },
      {
        id: "fix",
        cat: "help",
        q: "音が出ない／画面がおかしい",
        a: "たいていは2つの方法で解決します。",
        points: [
          "スマホのサイレントモードを解除して、音量を上げてください。",
          "ページを再読み込みしてください（下に引っ張って更新）。",
          "それでも直らないときは、ブラウザを最新にするか Chrome で開いてください。",
        ],
      },
    ],
  },

  zh: {
    eyebrow: "帮助中心",
    title: "常见问题",
    subtitle: "第一次来？只要读下面 7 条就够了，3 分钟即可。",
    allLabel: "全部",
    categories: {
      start: "开始使用",
      login: "登录",
      game: "玩法",
      friends: "和朋友一起",
      help: "问题解决",
    },
    countTemplate: "{n} 个问题",
    empty: "这个分类还没有问题。",
    expand: "查看回答",
    collapse: "收起回答",
    moreTitle: "还有想了解的吗？",
    moreBody: "留言到全球社区，运营团队会直接回复您。",
    communityButton: "到社区提问",
    playButton: "马上玩一局",
    items: [
      {
        id: "install",
        cat: "start",
        q: "需要单独安装 App 吗？",
        a: "不用。",
        points: [
          "只要打开 battlelingo.com，手机和电脑都能直接用。",
          "想在主屏幕放图标的话，点安装应用按钮即可（可选）。",
        ],
      },
      {
        id: "cost",
        cat: "start",
        q: "要付钱吗？",
        a: "不用，全部免费。",
        points: [
          "注册、游戏、排名、报名比赛全部免费。",
          "任何地方都不会出现付款窗口。",
        ],
      },
      {
        id: "level",
        cat: "game",
        q: "韩语或英语不好也可以吗？",
        a: "可以，完全没问题。",
        points: [
          "初级题目很多。",
          "还有和 AI 机器人单独练习的模式。",
          "答错只是不加分，会继续进入下一题。",
        ],
      },
      {
        id: "login",
        cat: "login",
        q: "怎么登录？",
        a: "按一个按钮，3 秒完成。",
        points: [
          "点右上角登录 → 使用 Google 继续。",
          "没有 Google 账号也可以用邮箱注册。",
          "登录后记录、排名和比赛报名都会保存。",
        ],
      },
      {
        id: "howto",
        cat: "game",
        q: "游戏怎么进行？",
        a: "连续玩 5 个小游戏，一局大约 2~5 分钟。",
        points: [
          "填空、句子排序、打字、动词输入、看图选择，共 5 种。",
          "答完马上进入下一题，每答对一题得 10 分。",
          "分数相同时，先完成的队伍获胜。",
        ],
      },
      {
        id: "friends",
        cat: "friends",
        q: "可以和朋友一起玩吗？",
        a: "可以。建一个房间，把 6 位房间码发给朋友就行。",
        points: [
          "在韩语对决或英语对决里点创建房间。",
          "把生成的 6 位房间码发给朋友。",
          "朋友输入房间码就能马上进来。（3:3 表示每队 3 人。）",
        ],
      },
      {
        id: "fix",
        cat: "help",
        q: "没有声音／画面不正常",
        a: "通常两步就能解决。",
        points: [
          "关闭手机静音模式，把音量调大。",
          "刷新页面（手机下拉刷新）。",
          "还是不行的话，把浏览器更新到最新，或换成 Chrome 打开。",
        ],
      },
    ],
  },

  my: {
    eyebrow: "အကူအညီစင်တာ",
    title: "အမေးများသော မေးခွန်းများ",
    subtitle: "ပထမဆုံး ရောက်လာတာလား။ အောက်က ၇ ချက်ကိုပဲ ဖတ်ကြည့်ပါ။ ၃ မိနစ်နဲ့ လုံလောက်ပါတယ်။",
    allLabel: "အားလုံး",
    categories: {
      start: "စတင်ရန်",
      login: "လော့ဂ်အင်",
      game: "ကစားပုံ",
      friends: "သူငယ်ချင်းနှင့်",
      help: "ပြဿနာဖြေရှင်းရန်",
    },
    countTemplate: "မေးခွန်း {n} ခု",
    empty: "ဒီအမျိုးအစားမှာ မေးခွန်း မရှိသေးပါ။",
    expand: "အဖြေကြည့်မယ်",
    collapse: "အဖြေပိတ်မယ်",
    moreTitle: "နောက်ထပ် သိချင်တာ ရှိလား။",
    moreBody: "ကမ္ဘာလုံးဆိုင်ရာ အသိုင်းအဝိုင်းမှာ ရေးထားပါ၊ ကျွန်ုပ်တို့အဖွဲ့ ကိုယ်တိုင် ဖြေပေးပါမယ်။",
    communityButton: "အသိုင်းအဝိုင်းမှာ မေးမယ်",
    playButton: "အခုပဲ ကစားမယ်",
    items: [
      {
        id: "install",
        cat: "start",
        q: "App ကို သွင်းရမလား။",
        a: "မလိုပါဘူး။",
        points: [
          "battlelingo.com ကို ဖွင့်လိုက်ရုံနဲ့ ဖုန်း ဒါမှမဟုတ် ကွန်ပျူတာမှာ ချက်ချင်း သုံးလို့ရပါတယ်။",
          "ပင်မစခရင်မှာ အိုင်ကွန်ထားချင်ရင် App သွင်းမယ် ခလုတ်ကို နှိပ်ပါ (ရွေးချယ်နိုင်သည်)။",
        ],
      },
      {
        id: "cost",
        cat: "start",
        q: "ငွေပေးရမလား။",
        a: "မလိုပါဘူး၊ အားလုံး အခမဲ့ပါ။",
        points: [
          "စာရင်းသွင်းခြင်း၊ ကစားခြင်း၊ အဆင့်သတ်မှတ်ချက်၊ ပြိုင်ပွဲ စာရင်းသွင်းခြင်း အားလုံး အခမဲ့ပါ။",
          "ငွေပေးချေမှု ဝင်းဒိုး ဘယ်နေရာမှာမှ မပေါ်ပါဘူး။",
        ],
      },
      {
        id: "level",
        cat: "game",
        q: "ကိုရီးယား ဒါမှမဟုတ် အင်္ဂလိပ်စာ မကောင်းရင် ရမလား။",
        a: "ရပါတယ်၊ လုံးဝ ပြဿနာ မရှိပါဘူး။",
        points: [
          "အစပိုင်း အဆင့် မေးခွန်းတွေ အများကြီး ရှိပါတယ်။",
          "AI ဘော့နဲ့ တစ်ယောက်တည်း လေ့ကျင့်နိုင်တဲ့ မုဒ်လည်း ရှိပါတယ်။",
          "မှားရင် အမှတ်မရတာပဲ၊ နောက်မေးခွန်းကို ဆက်သွားပါတယ်။",
        ],
      },
      {
        id: "login",
        cat: "login",
        q: "လော့ဂ်အင် ဘယ်လိုလုပ်မလဲ။",
        a: "ခလုတ်တစ်ချက်ပဲ၊ ၃ စက္ကန့်နဲ့ ပြီးပါတယ်။",
        points: [
          "ညာဘက်အပေါ်က လော့ဂ်အင် ကို နှိပ်ပြီး Google နဲ့ ဆက်သွားမယ် ကို နှိပ်ပါ။",
          "Google အကောင့် မရှိရင် အီးမေးလ်နဲ့ စာရင်းသွင်းလို့ ရပါတယ်။",
          "လော့ဂ်အင် ဝင်ထားရင် မှတ်တမ်း၊ အဆင့်သတ်မှတ်ချက်၊ ပြိုင်ပွဲ စာရင်းသွင်းမှု သိမ်းထားပါတယ်။",
        ],
      },
      {
        id: "howto",
        cat: "game",
        q: "ဂိမ်း ဘယ်လို ကစားရလဲ။",
        a: "ဂိမ်းတိုတို ၅ ခု ဆက်တိုက် ကစားရပြီး တစ်ပွဲ ၂–၅ မိနစ်လောက် ကြာပါတယ်။",
        points: [
          "ကွက်လပ်ဖြည့်၊ စာကြောင်းစီ၊ စာရိုက်၊ ကြိယာရိုက်၊ ပုံရွေး — ၅ မျိုး ပါတယ်။",
          "ဖြေပြီးတာနဲ့ နောက်မေးခွန်းကို ချက်ချင်း ဆက်သွားပါတယ်။ အဖြေမှန် တစ်ခုကို ၁၀ မှတ်။",
          "အမှတ်တူရင် အရင်ပြီးတဲ့ အသင်းက အနိုင်ရပါတယ်။",
        ],
      },
      {
        id: "friends",
        cat: "friends",
        q: "သူငယ်ချင်းနဲ့ အတူ ကစားလို့ ရလား။",
        a: "ရပါတယ်။ အခန်းဖွင့်ပြီး ဂဏန်း ၆ လုံး ကုဒ် ပို့လိုက်ရုံပါ။",
        points: [
          "ကိုရီးယားတိုက်ပွဲ ဒါမှမဟုတ် အင်္ဂလိပ်တိုက်ပွဲ မှာ အခန်းဖွင့် ကို နှိပ်ပါ။",
          "ရလာတဲ့ ဂဏန်း ၆ လုံး အခန်းကုဒ်ကို သူငယ်ချင်းဆီ ချက်အက်ပ်ကနေ ပို့ပါ။",
          "သူတို့ ကုဒ်ရိုက်ထည့်လိုက်ရင် ချက်ချင်း ဝင်လာပါတယ်။ (3:3 ဆိုတာ အသင်းတစ်သင်း ၃ ယောက်။)",
        ],
      },
      {
        id: "fix",
        cat: "help",
        q: "အသံ မထွက်ဘူး / မျက်နှာပြင် မမှန်ဘူး",
        a: "များသောအားဖြင့် နှစ်ခုနဲ့ ပြေလည်ပါတယ်။",
        points: [
          "ဖုန်းကို အသံတိတ်မုဒ် ပိတ်ပြီး အသံကို မြှင့်ပါ။",
          "စာမျက်နှာကို ပြန်လည်စတင်ပါ (ဖုန်းမှာ ဆွဲချပြီး ပြန်စတင်ပါ)။",
          "မရသေးရင် ဘရောက်ဇာကို အသစ်ဆုံးသို့ အပ်ဒိတ်လုပ်ပါ ဒါမှမဟုတ် Chrome နဲ့ ဖွင့်ပါ။",
        ],
      },
    ],
  },

  vi: {
    eyebrow: "TRUNG TÂM TRỢ GIÚP",
    title: "Câu hỏi thường gặp",
    subtitle: "Lần đầu đến? Chỉ cần đọc 7 câu trả lời bên dưới, 3 phút là đủ.",
    allLabel: "Tất cả",
    categories: {
      start: "Bắt đầu",
      login: "Đăng nhập",
      game: "Cách chơi",
      friends: "Chơi cùng bạn",
      help: "Xử lý sự cố",
    },
    countTemplate: "{n} câu hỏi",
    empty: "Danh mục này chưa có câu hỏi.",
    expand: "Xem câu trả lời",
    collapse: "Thu gọn câu trả lời",
    moreTitle: "Bạn còn thắc mắc?",
    moreBody: "Hãy đăng lên Cộng đồng toàn cầu, đội ngũ của chúng tôi sẽ trả lời trực tiếp.",
    communityButton: "Hỏi trong cộng đồng",
    playButton: "Chơi ngay",
    items: [
      {
        id: "install",
        cat: "start",
        q: "Tôi có cần cài ứng dụng không?",
        a: "Không cần.",
        points: [
          "Chỉ cần mở battlelingo.com là dùng được ngay trên điện thoại hoặc máy tính.",
          "Nếu muốn có biểu tượng trên màn hình chính, hãy nhấn nút cài ứng dụng (không bắt buộc).",
        ],
      },
      {
        id: "cost",
        cat: "start",
        q: "Tôi có phải trả tiền không?",
        a: "Không, tất cả đều miễn phí.",
        points: [
          "Đăng ký, chơi game, bảng xếp hạng và đăng ký giải đấu đều miễn phí.",
          "Sẽ không có cửa sổ thanh toán nào xuất hiện.",
        ],
      },
      {
        id: "level",
        cat: "game",
        q: "Tiếng Hàn hay tiếng Anh của tôi chưa tốt thì có sao không?",
        a: "Không sao cả.",
        points: [
          "Có rất nhiều câu hỏi mức sơ cấp.",
          "Còn có chế độ luyện tập một mình với bot AI.",
          "Trả lời sai chỉ là không có điểm, rồi chuyển sang câu tiếp theo.",
        ],
      },
      {
        id: "login",
        cat: "login",
        q: "Đăng nhập thế nào?",
        a: "Chỉ một nút, khoảng 3 giây.",
        points: [
          "Nhấn Đăng nhập ở góc trên bên phải, rồi Tiếp tục với Google.",
          "Nếu không có tài khoản Google, bạn có thể đăng ký bằng email.",
          "Đăng nhập để lưu thành tích, xếp hạng và đăng ký giải đấu.",
        ],
      },
      {
        id: "howto",
        cat: "game",
        q: "Game diễn ra thế nào?",
        a: "Năm game ngắn liên tiếp, mỗi trận khoảng 2–5 phút.",
        points: [
          "Điền chỗ trống, sắp xếp câu, gõ phím, gõ động từ và chọn hình — 5 game.",
          "Trả lời xong là sang câu tiếp theo ngay. 10 điểm cho mỗi câu đúng.",
          "Nếu bằng điểm, đội hoàn thành trước sẽ thắng.",
        ],
      },
      {
        id: "friends",
        cat: "friends",
        q: "Tôi có thể chơi cùng bạn bè không?",
        a: "Có. Tạo phòng và gửi mã 6 ký tự.",
        points: [
          "Mở Đấu tiếng Hàn hoặc Đấu tiếng Anh rồi nhấn Tạo phòng.",
          "Gửi mã phòng 6 ký tự cho bạn qua KakaoTalk.",
          "Bạn của bạn nhập mã là vào ngay. (3:3 nghĩa là 3 người mỗi đội.)",
        ],
      },
      {
        id: "fix",
        cat: "help",
        q: "Không có tiếng / màn hình trông lạ",
        a: "Thường chỉ cần hai bước.",
        points: [
          "Tắt chế độ im lặng trên điện thoại và tăng âm lượng.",
          "Tải lại trang (kéo xuống để làm mới).",
          "Nếu vẫn vậy, hãy cập nhật trình duyệt hoặc mở bằng Chrome.",
        ],
      },
    ],
  },
};

export function generalFaq(lang) {
  return GENERAL_FAQ[normalizeFaqLang(lang)] || GENERAL_FAQ.ko;
}

// ============================================================ 날짜 표기
const DATE_LOCALE = {
  ko: "ko-KR",
  en: "en-US",
  id: "id-ID",
  ar: "ar-EG",
  ja: "ja-JP",
  zh: "zh-CN",
  my: "my-MM",
  vi: "vi-VN",
};

// 대회 일정은 항상 KST 기준으로 적고, 각 언어 표기법으로만 바꾼다.
export function formatFaqDate(value, lang) {
  const time = Date.parse(value || "");
  if (!Number.isFinite(time)) return "";
  const locale = DATE_LOCALE[normalizeFaqLang(lang)] || "ko-KR";
  try {
    return (
      new Date(time).toLocaleString(locale, {
        month: "long",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Asia/Seoul",
      }) + " (KST)"
    );
  } catch {
    return "";
  }
}

// ========================================================== 대회별 FAQ
export const TOURNAMENT_FAQ = {
  ko: {
    title: "대회 자주 묻는 질문",
    subtitle: "이 대회에만 해당하는 내용이에요. 신청 전에 3분만 읽어 보세요.",
    rehearsalBadge: "리허설(연습 경기)",
    rehearsalLabel: "대회 성격",
    factsTitle: "이 대회 정보",
    facts: {
      kind: "참가 방식",
      kind3: "3:3 팀전",
      kind2: "2:2 팀전",
      kind1: "개인전 (1:1)",
      formatRelay: "5게임 릴레이",
      formatSingle: "단판",
      cap: "정원",
      capValue: "{size}팀 · 팀당 {teamSize}명",
      capValueSolo: "{size}명",
      capNote: "현재 {entered}팀 확정 · 잔여 {slots}팀 접수 중",
      capNoteSolo: "현재 {entered}명 확정 · 잔여 {slots}명 접수 중",
      perGame: "게임당 문제",
      perGameValue: "{perGame}문제 · 5게임 총 {total}문제",
      perGameValueSingle: "{perGame}문제",
      difficulty: "난이도",
      diffBeginner: "초급",
      diffIntermediate: "중급",
      diffAdvanced: "고급",
      diffAll: "전체",
      photo: "등록증 사진",
      photoYes: "필수",
      photoNo: "선택",
      prize: "상금·상품",
      close: "신청 마감",
      start: "대회 시작",
      quick: "빠른 안내",
    },
    expand: "답변 펼치기",
    collapse: "답변 접기",
    moreHelp: "더 궁금하면 자주 묻는 질문에서 확인하세요.",
    faqLink: "일반 FAQ 보기",
    items: {
      apply: {
        q: "팀장 1명만 신청하면 되나요?",
        leadTeam: "네, 팀장 1명만 신청하면 돼요.",
        pointsTeam: [
          "팀장이 팀 이름과 팀원 {teamSize}명 이름을 적으면 6자리 팀 코드가 떠요.",
          "그 코드만 친구에게 보내면 팀 완성! 친구는 따로 신청하지 않아도 돼요.",
        ],
        leadSolo: "개인전이라 각자 신청하면 돼요.",
        pointsSolo: [
          "대회 화면에서 참가 신청 버튼을 누르면 끝이에요.",
          "가입은 Google 버튼 한 번이면 돼요.",
        ],
      },
      signup: {
        q: "친구들도 가입해야 하나요?",
        lead: "네, 각자 한 번만 가입하면 돼요.",
        points: [
          "Google 버튼 한 번 누르고 받은 팀 코드를 입력하면 합류 완료예요.",
          "가입은 무료이고 3초면 끝나요.",
        ],
      },
      matchday: {
        q: "경기 당일엔 어디로 들어가요?",
        lead: "시작 10분 전까지 로그인하고, 마이페이지에서 버튼 하나만 누르면 돼요.",
        points: [
          "로그인 → 마이페이지 → 내 다음 경기 버튼을 누르세요.",
          "경기 방은 시작 10분 전에 자동으로 열려요.",
        ],
      },
      late: {
        q: "한 명이 늦거나 안 오면 어떻게 되나요?",
        lead: "경기 시작 5분 안에 팀원이 다 들어오지 않으면 그 팀은 몰수 처리돼요.",
        points: [
          "5분까지는 기다려 줘요. 시작 10분 전에는 다 같이 접속해 두는 게 안전해요.",
          "한 명이 못 들어오면 그 팀은 몰수패예요.",
        ],
      },
      finish: {
        q: "우리 팀이 먼저 끝나면요?",
        leadRelay: "상대 팀에 60초 카운트다운이 뜨고, 60초 뒤 자동으로 끝나요.",
        pointsRelay: [
          "5게임을 먼저 끝낸 팀이 나오면 남은 팀에게 60초를 줘요.",
          "60초가 끝나면 그 시점 점수로 순위가 정해져요.",
        ],
        leadSingle: "우리 팀 점수가 바로 확정되고 결과가 나와요.",
        pointsSingle: ["점수가 같으면 먼저 끝낸 팀이 이겨요."],
      },
      badge: {
        q: "참가 등록증은 어디서 받나요?",
        lead: "신청·합류 후 마이페이지에서 바로 저장할 수 있어요.",
        points: [
          "마이페이지에서 내 참가 등록증 이미지를 저장(다운로드)하면 돼요.",
          "이 대회는 사진이 필수예요. 등록증을 받기 전에 마이페이지에서 사진을 먼저 올려 주세요.",
        ],
        pointsNoPhoto: [
          "마이페이지에서 내 참가 등록증 이미지를 저장(다운로드)하면 돼요.",
          "이 대회는 사진이 선택이에요. 사진을 안 올려도 등록증이 나와요.",
        ],
      },
      quizzes: {
        q: "문제는 몇 개 나오고 얼마나 걸리나요?",
        leadRelay: "게임당 {perGame}문제, 5게임이라 총 {total}문제예요. 난이도는 {difficulty}예요.",
        leadSingle: "문제는 {perGame}문제이고 난이도는 {difficulty}예요.",
        points: [
          "한 판은 보통 2~5분이면 끝나요.",
          "정답 1개당 10점이고, 점수가 같으면 먼저 끝낸 팀이 이겨요.",
        ],
      },
    },
  },

  en: {
    title: "Tournament FAQ",
    subtitle: "This page is only about this tournament. Three minutes before you enter.",
    rehearsalBadge: "Rehearsal (practice match)",
    rehearsalLabel: "Event type",
    factsTitle: "This tournament at a glance",
    facts: {
      kind: "Format",
      kind3: "3:3 team battle",
      kind2: "2:2 team battle",
      kind1: "Solo (1:1)",
      formatRelay: "5-game relay",
      formatSingle: "Single game",
      cap: "Field",
      capValue: "{size} teams · {teamSize} players each",
      capValueSolo: "{size} players",
      capNote: "{entered} confirmed · {slots} still open",
      capNoteSolo: "{entered} confirmed · {slots} still open",
      perGame: "Questions per game",
      perGameValue: "{perGame} per game · {total} in total (5 games)",
      perGameValueSingle: "{perGame} questions",
      difficulty: "Difficulty",
      diffBeginner: "Beginner",
      diffIntermediate: "Intermediate",
      diffAdvanced: "Advanced",
      diffAll: "Mixed",
      photo: "ID photo",
      photoYes: "Required",
      photoNo: "Optional",
      prize: "Prizes",
      close: "Entry closes",
      start: "Starts",
      quick: "Quick facts",
    },
    expand: "Show answer",
    collapse: "Hide answer",
    moreHelp: "More questions? See the general FAQ.",
    faqLink: "Open the general FAQ",
    items: {
      apply: {
        q: "Does only the team leader have to enter?",
        leadTeam: "Yes — only the team leader needs to enter.",
        pointsTeam: [
          "The leader types the team name and the names of {teamSize} players, and a 6-character team code appears.",
          "Send that code to your friends and the team is complete. They don't have to enter separately.",
        ],
        leadSolo: "This is a solo event, so each player enters for themselves.",
        pointsSolo: ["Open the tournament page and tap Enter tournament.", "Signing up takes one Google button."],
      },
      signup: {
        q: "Do my friends need to sign up too?",
        lead: "Yes — each player signs up once.",
        points: [
          "One tap on the Google button, then type the team code you received, and you are in.",
          "Signing up is free and takes about three seconds.",
        ],
      },
      matchday: {
        q: "Where do I go on match day?",
        lead: "Sign in 10 minutes before the start and tap one button on My Page.",
        points: [
          "Sign in → My Page → tap My next match.",
          "The match room opens automatically 10 minutes before the start.",
        ],
      },
      late: {
        q: "What if one player is late or doesn't show up?",
        lead: "If the whole team is not in the room within 5 minutes of the start, that team is disqualified.",
        points: [
          "We wait up to 5 minutes. It is safest to have everyone online 10 minutes before the start.",
          "If even one player cannot join, the team takes a forfeit loss.",
        ],
      },
      finish: {
        q: "What if our team finishes first?",
        leadRelay: "The other team gets a 60-second countdown, then the match ends automatically.",
        pointsRelay: [
          "When a team finishes all 5 games first, the remaining team gets 60 seconds.",
          "When the 60 seconds end, the ranking is set by the score at that moment.",
        ],
        leadSingle: "Your team's score is confirmed and the result appears right away.",
        pointsSingle: ["If the score is tied, the team that finished first wins."],
      },
      badge: {
        q: "Where do I get my participation certificate?",
        lead: "After entering and joining, you can save it from My Page.",
        points: [
          "Save (download) your participation certificate image on My Page.",
          "A photo is required for this tournament. Upload it on My Page before you get the certificate.",
        ],
        pointsNoPhoto: [
          "Save (download) your participation certificate image on My Page.",
          "A photo is optional for this tournament, so the certificate is issued without one.",
        ],
      },
      quizzes: {
        q: "How many questions are there, and how long does it take?",
        leadRelay:
          "{perGame} questions per game, so {total} in total across 5 games. The difficulty is {difficulty}.",
        leadSingle: "There are {perGame} questions and the difficulty is {difficulty}.",
        points: [
          "One match usually takes 2 to 5 minutes.",
          "10 points per correct answer, and on a tie the team that finished first wins.",
        ],
      },
    },
  },

  id: {
    title: "FAQ Turnamen",
    subtitle: "Halaman ini khusus untuk turnamen ini. Tiga menit sebelum mendaftar.",
    rehearsalBadge: "Gladi bersih (latihan)",
    rehearsalLabel: "Jenis acara",
    factsTitle: "Ringkasan turnamen ini",
    facts: {
      kind: "Format",
      kind3: "Pertandingan tim 3:3",
      kind2: "Pertandingan tim 2:2",
      kind1: "Perorangan (1:1)",
      formatRelay: "Relay 5 permainan",
      formatSingle: "Satu permainan",
      cap: "Kuota",
      capValue: "{size} tim · {teamSize} pemain per tim",
      capValueSolo: "{size} pemain",
      perGame: "Soal per permainan",
      perGameValue: "{perGame} per permainan · total {total} (5 permainan)",
      perGameValueSingle: "{perGame} soal",
      difficulty: "Tingkat kesulitan",
      diffBeginner: "Pemula",
      diffIntermediate: "Menengah",
      diffAdvanced: "Lanjutan",
      diffAll: "Campuran",
      photo: "Foto kartu peserta",
      photoYes: "Wajib",
      photoNo: "Opsional",
      prize: "Hadiah",
      close: "Pendaftaran ditutup",
      start: "Mulai",
      quick: "Info singkat",
    },
    expand: "Lihat jawaban",
    collapse: "Tutup jawaban",
    moreHelp: "Masih ada pertanyaan? Lihat FAQ umum.",
    faqLink: "Buka FAQ umum",
    items: {
      apply: {
        q: "Apakah cukup ketua tim yang mendaftar?",
        leadTeam: "Ya, cukup ketua tim yang mendaftar.",
        pointsTeam: [
          "Ketua menulis nama tim dan nama {teamSize} pemain, lalu muncul kode tim 6 karakter.",
          "Kirim kode itu ke teman, tim pun lengkap. Mereka tidak perlu mendaftar sendiri.",
        ],
        leadSolo: "Ini turnamen perorangan, jadi setiap pemain mendaftar sendiri.",
        pointsSolo: [
          "Buka halaman turnamen dan tekan Daftar turnamen.",
          "Pendaftaran cukup satu tombol Google.",
        ],
      },
      signup: {
        q: "Apakah teman juga harus mendaftar?",
        lead: "Ya, setiap pemain mendaftar sekali.",
        points: [
          "Tekan tombol Google sekali, masukkan kode tim yang diterima, lalu langsung bergabung.",
          "Pendaftaran gratis dan hanya sekitar tiga detik.",
        ],
      },
      matchday: {
        q: "Di mana saya masuk pada hari pertandingan?",
        lead: "Masuk 10 menit sebelum mulai dan tekan satu tombol di Halaman Saya.",
        points: [
          "Masuk → Halaman Saya → tekan Pertandingan berikutnya.",
          "Ruang pertandingan terbuka otomatis 10 menit sebelum mulai.",
        ],
      },
      late: {
        q: "Bagaimana kalau satu pemain terlambat atau tidak datang?",
        lead: "Kalau seluruh tim belum masuk dalam 5 menit setelah mulai, tim itu didiskualifikasi.",
        points: [
          "Kami menunggu sampai 5 menit. Paling aman semua sudah online 10 menit sebelum mulai.",
          "Kalau satu pemain saja tidak bisa masuk, tim kalah WO.",
        ],
      },
      finish: {
        q: "Bagaimana kalau tim kami selesai lebih dulu?",
        leadRelay: "Tim lawan mendapat hitungan mundur 60 detik, lalu pertandingan berakhir otomatis.",
        pointsRelay: [
          "Jika sebuah tim menyelesaikan 5 permainan lebih dulu, tim lain mendapat 60 detik.",
          "Setelah 60 detik, peringkat ditentukan oleh skor saat itu.",
        ],
        leadSingle: "Skor tim Anda langsung dikunci dan hasilnya muncul.",
        pointsSingle: ["Kalau skor sama, tim yang selesai lebih dulu menang."],
      },
      badge: {
        q: "Di mana saya mendapat kartu peserta?",
        lead: "Setelah mendaftar dan bergabung, simpan langsung dari Halaman Saya.",
        points: [
          "Simpan (unduh) gambar kartu peserta Anda di Halaman Saya.",
          "Turnamen ini mewajibkan foto. Unggah foto di Halaman Saya sebelum mengambil kartu.",
        ],
        pointsNoPhoto: [
          "Simpan (unduh) gambar kartu peserta Anda di Halaman Saya.",
          "Foto bersifat opsional di turnamen ini, jadi kartu tetap terbit tanpa foto.",
        ],
      },
      quizzes: {
        q: "Berapa banyak soal dan berapa lama?",
        leadRelay: "{perGame} soal per permainan, jadi total {total} soal dalam 5 permainan. Kesulitannya {difficulty}.",
        leadSingle: "Ada {perGame} soal dan tingkat kesulitannya {difficulty}.",
        points: [
          "Satu pertandingan biasanya 2 sampai 5 menit.",
          "10 poin per jawaban benar, dan jika skor sama tim yang selesai lebih dulu menang.",
        ],
      },
    },
  },

  ar: {
    title: "أسئلة البطولة الشائعة",
    subtitle: "هذه الصفحة خاصة بهذه البطولة فقط. ثلاث دقائق قبل التسجيل.",
    rehearsalBadge: "تجربة (مباراة تدريبية)",
    rehearsalLabel: "نوع البطولة",
    factsTitle: "معلومات البطولة باختصار",
    facts: {
      kind: "نظام المشاركة",
      kind3: "مباراة فرق 3:3",
      kind2: "مباراة فرق 2:2",
      kind1: "فردي (1:1)",
      formatRelay: "تتابع 5 ألعاب",
      formatSingle: "لعبة واحدة",
      cap: "العدد",
      capValue: "{size} فريقًا · {teamSize} لاعبين لكل فريق",
      capValueSolo: "{size} لاعبًا",
      perGame: "الأسئلة في كل لعبة",
      perGameValue: "{perGame} في اللعبة · المجموع {total} (5 ألعاب)",
      perGameValueSingle: "{perGame} سؤالًا",
      difficulty: "الصعوبة",
      diffBeginner: "مبتدئ",
      diffIntermediate: "متوسط",
      diffAdvanced: "متقدم",
      diffAll: "متنوع",
      photo: "صورة البطاقة",
      photoYes: "إلزامية",
      photoNo: "اختيارية",
      prize: "الجوائز",
      close: "إغلاق التسجيل",
      start: "البداية",
      quick: "معلومات سريعة",
    },
    expand: "عرض الإجابة",
    collapse: "إخفاء الإجابة",
    moreHelp: "هل لديك سؤال آخر؟ راجع الأسئلة الشائعة العامة.",
    faqLink: "فتح الأسئلة الشائعة",
    items: {
      apply: {
        q: "هل يكفي أن يسجّل قائد الفريق وحده؟",
        leadTeam: "نعم، يكفي أن يسجّل قائد الفريق وحده.",
        pointsTeam: [
          "يكتب القائد اسم الفريق وأسماء {teamSize} لاعبين، فيظهر رمز فريق من 6 خانات.",
          "أرسل الرمز إلى أصدقائك ليصبح الفريق كاملًا، ولا يحتاجون إلى تسجيل منفصل.",
        ],
        leadSolo: "هذه بطولة فردية، فيسجّل كل لاعب بنفسه.",
        pointsSolo: ["افتح صفحة البطولة واضغط التسجيل في البطولة.", "التسجيل بضغطة واحدة على زر Google."],
      },
      signup: {
        q: "هل يجب أن يسجّل أصدقائي أيضًا؟",
        lead: "نعم، كل لاعب يسجّل مرة واحدة.",
        points: [
          "اضغط زر Google مرة، ثم أدخل رمز الفريق الذي استلمته، وتنضم فورًا.",
          "التسجيل مجاني ويستغرق نحو ثلاث ثوانٍ.",
        ],
      },
      matchday: {
        q: "أين أدخل يوم المباراة؟",
        lead: "سجّل الدخول قبل البداية بـ 10 دقائق واضغط زرًا واحدًا في صفحتي.",
        points: [
          "تسجيل الدخول → صفحتي → اضغط مباراتي التالية.",
          "تُفتح غرفة المباراة تلقائيًا قبل البداية بـ 10 دقائق.",
        ],
      },
      late: {
        q: "ماذا يحدث إذا تأخر لاعب أو لم يحضر؟",
        lead: "إذا لم يدخل الفريق كاملًا خلال 5 دقائق من البداية، يُستبعد الفريق.",
        points: [
          "ننتظر حتى 5 دقائق. الأفضل أن يكون الجميع متصلين قبل البداية بـ 10 دقائق.",
          "إذا لم يستطع لاعب واحد الدخول، يخسر الفريق بالانسحاب.",
        ],
      },
      finish: {
        q: "ماذا لو انتهى فريقنا أولًا؟",
        leadRelay: "يظهر للفريق الآخر عدّ تنازلي 60 ثانية، ثم تنتهي المباراة تلقائيًا.",
        pointsRelay: [
          "إذا أنهى فريق الألعاب الخمس أولًا، يحصل الفريق الآخر على 60 ثانية.",
          "بعد انتهاء الستين ثانية، يُحدَّد الترتيب بالنقاط في تلك اللحظة.",
        ],
        leadSingle: "تُثبَّت نقاط فريقك وتظهر النتيجة فورًا.",
        pointsSingle: ["إذا تساوت النقاط، يفوز الفريق الذي انتهى أولًا."],
      },
      badge: {
        q: "من أين أحصل على بطاقة المشاركة؟",
        lead: "بعد التسجيل والانضمام يمكنك حفظها من صفحتي.",
        points: [
          "احفظ (نزّل) صورة بطاقة مشاركتك من صفحتي.",
          "الصورة إلزامية في هذه البطولة. ارفع صورتك في صفحتي قبل استلام البطاقة.",
        ],
        pointsNoPhoto: [
          "احفظ (نزّل) صورة بطاقة مشاركتك من صفحتي.",
          "الصورة اختيارية في هذه البطولة، وتصدر البطاقة بدونها.",
        ],
      },
      quizzes: {
        q: "كم عدد الأسئلة وكم تستغرق؟",
        leadRelay: "{perGame} سؤالًا في كل لعبة، أي {total} سؤالًا في 5 ألعاب. الصعوبة {difficulty}.",
        leadSingle: "عدد الأسئلة {perGame} والصعوبة {difficulty}.",
        points: [
          "المباراة الواحدة تستغرق عادة من دقيقتين إلى خمس دقائق.",
          "10 نقاط لكل إجابة صحيحة، وعند التعادل يفوز الفريق الذي انتهى أولًا.",
        ],
      },
    },
  },

  ja: {
    title: "大会のよくある質問",
    subtitle: "この大会だけの内容です。申し込み前に3分だけ読んでください。",
    rehearsalBadge: "リハーサル（練習試合）",
    rehearsalLabel: "大会の性格",
    factsTitle: "この大会の情報",
    facts: {
      kind: "参加形式",
      kind3: "3:3 チーム戦",
      kind2: "2:2 チーム戦",
      kind1: "個人戦（1:1）",
      formatRelay: "5ゲームリレー",
      formatSingle: "単発勝負",
      cap: "募集",
      capValue: "{size}チーム · 1チーム{teamSize}人",
      capValueSolo: "{size}人",
      perGame: "1ゲームの問題数",
      perGameValue: "1ゲーム{perGame}問 · 5ゲームで合計{total}問",
      perGameValueSingle: "{perGame}問",
      difficulty: "難易度",
      diffBeginner: "初級",
      diffIntermediate: "中級",
      diffAdvanced: "上級",
      diffAll: "すべて",
      photo: "参加証の写真",
      photoYes: "必須",
      photoNo: "任意",
      prize: "賞金・賞品",
      close: "申し込み締切",
      start: "開始",
      quick: "かんたん案内",
    },
    expand: "回答を見る",
    collapse: "回答を閉じる",
    moreHelp: "もっと知りたいときは、よくある質問を見てください。",
    faqLink: "一般FAQを見る",
    items: {
      apply: {
        q: "チームリーダー1人だけ申し込めばいいですか？",
        leadTeam: "はい、リーダー1人だけ申し込めば大丈夫です。",
        pointsTeam: [
          "リーダーがチーム名とメンバー{teamSize}人の名前を入力すると、6桁のチームコードが出ます。",
          "そのコードを友だちに送ればチーム完成です。友だちは別に申し込む必要はありません。",
        ],
        leadSolo: "個人戦なので、それぞれが申し込んでください。",
        pointsSolo: ["大会の画面で参加申し込みボタンを押せば終わりです。", "登録はGoogleボタン1つで済みます。"],
      },
      signup: {
        q: "友だちも登録が必要ですか？",
        lead: "はい、それぞれ1回だけ登録が必要です。",
        points: [
          "Googleボタンを1回押して、受け取ったチームコードを入れるだけで参加できます。",
          "登録は無料で、3秒で終わります。",
        ],
      },
      matchday: {
        q: "試合当日はどこから入りますか？",
        lead: "開始10分前までにログインし、マイページでボタンを1つ押すだけです。",
        points: ["ログイン → マイページ → 次の試合 ボタンを押してください。", "試合の部屋は開始10分前に自動で開きます。"],
      },
      late: {
        q: "1人が遅れたり来なかったらどうなりますか？",
        lead: "開始から5分以内にチーム全員が入らないと、そのチームは失格になります。",
        points: [
          "5分までは待ちます。開始10分前には全員そろっておくのが安全です。",
          "1人でも入れないと、そのチームは不戦敗です。",
        ],
      },
      finish: {
        q: "自分たちのチームが先に終わったら？",
        leadRelay: "相手チームに60秒のカウントダウンが出て、60秒後に自動で終わります。",
        pointsRelay: [
          "5ゲームを先に終えたチームが出ると、残りのチームに60秒が与えられます。",
          "60秒が終わると、その時点の点数で順位が決まります。",
        ],
        leadSingle: "自分たちのチームの点数がすぐに確定し、結果が出ます。",
        pointsSingle: ["同点なら、先に終えたチームの勝ちです。"],
      },
      badge: {
        q: "参加証はどこでもらえますか？",
        lead: "申し込み・参加後にマイページからすぐ保存できます。",
        points: [
          "マイページで自分の参加証画像を保存（ダウンロード）してください。",
          "この大会は写真が必須です。参加証を受け取る前に、マイページで写真をアップロードしてください。",
        ],
        pointsNoPhoto: [
          "マイページで自分の参加証画像を保存（ダウンロード）してください。",
          "この大会は写真が任意なので、写真がなくても参加証が出ます。",
        ],
      },
      quizzes: {
        q: "問題は何問出て、どのくらいかかりますか？",
        leadRelay: "1ゲーム{perGame}問、5ゲームで合計{total}問です。難易度は{difficulty}です。",
        leadSingle: "問題は{perGame}問で、難易度は{difficulty}です。",
        points: [
          "1試合はふつう2〜5分で終わります。",
          "正解1問につき10点、同点なら先に終えたチームの勝ちです。",
        ],
      },
    },
  },

  zh: {
    title: "比赛常见问题",
    subtitle: "这里只讲这一场比赛。报名前花 3 分钟看一下就够了。",
    rehearsalBadge: "彩排（练习赛）",
    rehearsalLabel: "比赛性质",
    factsTitle: "本场比赛信息",
    facts: {
      kind: "参赛形式",
      kind3: "3:3 团队赛",
      kind2: "2:2 团队赛",
      kind1: "个人赛（1:1）",
      formatRelay: "5 局接力",
      formatSingle: "单局",
      cap: "名额",
      capValue: "{size} 队 · 每队 {teamSize} 人",
      capValueSolo: "{size} 人",
      perGame: "每局题量",
      perGameValue: "每局 {perGame} 题 · 5 局共 {total} 题",
      perGameValueSingle: "{perGame} 题",
      difficulty: "难度",
      diffBeginner: "初级",
      diffIntermediate: "中级",
      diffAdvanced: "高级",
      diffAll: "全部",
      photo: "参赛证照片",
      photoYes: "必需",
      photoNo: "可选",
      prize: "奖金·奖品",
      close: "报名截止",
      start: "比赛开始",
      quick: "快速了解",
    },
    expand: "查看回答",
    collapse: "收起回答",
    moreHelp: "还想了解更多？请看常见问题。",
    faqLink: "查看一般 FAQ",
    items: {
      apply: {
        q: "只由队长一人报名就可以吗？",
        leadTeam: "可以，只由队长一人报名就行。",
        pointsTeam: [
          "队长填写队名和 {teamSize} 位队员的姓名后，会出现 6 位队伍码。",
          "把这个码发给朋友，队伍就组好了，朋友不用另外报名。",
        ],
        leadSolo: "这是个人赛，各人自己报名。",
        pointsSolo: ["在比赛页面点报名参赛按钮即可。", "注册只需要按一次 Google 按钮。"],
      },
      signup: {
        q: "朋友也要注册吗？",
        lead: "要，每人注册一次就行。",
        points: [
          "按一次 Google 按钮，输入收到的队伍码，就加入完成。",
          "注册免费，3 秒就能完成。",
        ],
      },
      matchday: {
        q: "比赛当天从哪里进入？",
        lead: "开始前 10 分钟登录，在“我的页面”按一个按钮就行。",
        points: ["登录 → 我的页面 → 点“我的下一场比赛”。", "比赛房间会在开始前 10 分钟自动开放。"],
      },
      late: {
        q: "有一人迟到或不来会怎样？",
        lead: "开始后 5 分钟内队员没有全部进入，该队就会被判弃权。",
        points: ["我们会等到 5 分钟。建议开始前 10 分钟全员先上线。", "哪怕只有一人进不来，该队也会被判负。"],
      },
      finish: {
        q: "我们队先完成会怎样？",
        leadRelay: "对手会出现 60 秒倒计时，60 秒后自动结束。",
        pointsRelay: ["先打完 5 局的队伍出现后，剩下的队伍会得到 60 秒。", "60 秒结束时，按当时的分数排名。"],
        leadSingle: "我们队的分数会立刻确定并显示结果。",
        pointsSingle: ["分数相同时，先完成的队伍获胜。"],
      },
      badge: {
        q: "参赛证在哪里领取？",
        lead: "报名并加入后，可以马上在“我的页面”保存。",
        points: [
          "在“我的页面”保存（下载）自己的参赛证图片即可。",
          "本场比赛的照片是必需的。领取参赛证前，请先在“我的页面”上传照片。",
        ],
        pointsNoPhoto: [
          "在“我的页面”保存（下载）自己的参赛证图片即可。",
          "本场比赛的照片是可选的，不上传照片也能拿到参赛证。",
        ],
      },
      quizzes: {
        q: "有多少题，要花多久？",
        leadRelay: "每局 {perGame} 题，5 局共 {total} 题，难度为{difficulty}。",
        leadSingle: "共 {perGame} 题，难度为{difficulty}。",
        points: ["一局通常 2~5 分钟结束。", "每答对一题得 10 分，分数相同时先完成的队伍获胜。"],
      },
    },
  },

  my: {
    title: "ပြိုင်ပွဲ အမေးများသော မေးခွန်းများ",
    subtitle: "ဒီစာမျက်နှာက ဒီပြိုင်ပွဲအတွက်ပဲ ဖြစ်ပါတယ်။ စာရင်းမသွင်းခင် ၃ မိနစ် ဖတ်ကြည့်ပါ။",
    rehearsalBadge: "အစမ်းလေ့ကျင့်ပွဲ",
    rehearsalLabel: "ပြိုင်ပွဲ အမျိုးအစား",
    factsTitle: "ဒီပြိုင်ပွဲ အချက်အလက်",
    facts: {
      kind: "ပါဝင်ပုံ",
      kind3: "3:3 အသင်းတိုက်ပွဲ",
      kind2: "2:2 အသင်းတိုက်ပွဲ",
      kind1: "တစ်ဦးချင်း (1:1)",
      formatRelay: "၅ ဂိမ်း ဆက်တိုက်",
      formatSingle: "တစ်ပွဲတည်း",
      cap: "ခေါ်ယူမှု",
      capValue: "အသင်း {size} သင်း · တစ်သင်း {teamSize} ယောက်",
      capValueSolo: "လူ {size} ယောက်",
      perGame: "တစ်ဂိမ်း မေးခွန်း",
      perGameValue: "တစ်ဂိမ်း {perGame} ခု · ၅ ဂိမ်း စုစုပေါင်း {total} ခု",
      perGameValueSingle: "မေးခွန်း {perGame} ခု",
      difficulty: "အခက်အခဲ",
      diffBeginner: "အစပိုင်း",
      diffIntermediate: "အလယ်အလတ်",
      diffAdvanced: "အဆင့်မြင့်",
      diffAll: "အားလုံး",
      photo: "ပါဝင်ခွင့်ကတ် ဓာတ်ပုံ",
      photoYes: "မဖြစ်မနေ",
      photoNo: "ရွေးချယ်နိုင်",
      prize: "ဆုနှင့် လက်ဆောင်",
      close: "စာရင်းပိတ်ချိန်",
      start: "စတင်ချိန်",
      quick: "အမြန် အချက်အလက်",
    },
    expand: "အဖြေကြည့်မယ်",
    collapse: "အဖြေပိတ်မယ်",
    moreHelp: "နောက်ထပ် သိချင်ရင် အမေးများသော မေးခွန်းများကို ကြည့်ပါ။",
    faqLink: "အထွေထွေ FAQ ကြည့်မယ်",
    items: {
      apply: {
        q: "အသင်းခေါင်းဆောင် တစ်ယောက်တည်း စာရင်းသွင်းရုံနဲ့ ရလား။",
        leadTeam: "ရပါတယ်။ အသင်းခေါင်းဆောင် တစ်ယောက်တည်း စာရင်းသွင်းရုံပါ။",
        pointsTeam: [
          "ခေါင်းဆောင်က အသင်းနာမည်နဲ့ အသင်းသား {teamSize} ယောက်ရဲ့ နာမည်ကို ရေးထည့်ရင် ဂဏန်း ၆ လုံး အသင်းကုဒ် ပေါ်လာပါတယ်။",
          "အဲဒီကုဒ်ကို သူငယ်ချင်းဆီ ပို့လိုက်ရင် အသင်း ပြီးပါပြီ။ သူတို့ သီးခြား စာရင်းသွင်းစရာ မလိုပါဘူး။",
        ],
        leadSolo: "ဒါက တစ်ဦးချင်း ပြိုင်ပွဲမို့ ကိုယ်တိုင် စာရင်းသွင်းရပါတယ်။",
        pointsSolo: [
          "ပြိုင်ပွဲ စာမျက်နှာမှာ ပါဝင်မယ် ခလုတ်ကို နှိပ်ရုံပါ။",
          "စာရင်းသွင်းဖို့ Google ခလုတ် တစ်ချက်ပဲ လိုပါတယ်။",
        ],
      },
      signup: {
        q: "သူငယ်ချင်းတွေလည်း စာရင်းသွင်းရမလား။",
        lead: "ဟုတ်ပါတယ်။ တစ်ယောက်ကို တစ်ခါ စာရင်းသွင်းရပါတယ်။",
        points: [
          "Google ခလုတ် တစ်ချက် နှိပ်ပြီး ရလာတဲ့ အသင်းကုဒ်ကို ရိုက်ထည့်ရင် ပါဝင်ပြီးပါပြီ။",
          "စာရင်းသွင်းခြင်း အခမဲ့ဖြစ်ပြီး ၃ စက္ကန့်နဲ့ ပြီးပါတယ်။",
        ],
      },
      matchday: {
        q: "ပွဲရက်နေ့မှာ ဘယ်ကနေ ဝင်ရမလဲ။",
        lead: "စတင်ချိန် ၁၀ မိနစ် အလိုမှာ လော့ဂ်အင်ဝင်ပြီး ကျွန်ုပ်၏စာမျက်နှာမှာ ခလုတ်တစ်ခု နှိပ်ရုံပါ။",
        points: [
          "လော့ဂ်အင် → ကျွန်ုပ်၏စာမျက်နှာ → ကျွန်ုပ်၏ နောက်ပွဲ ခလုတ်ကို နှိပ်ပါ။",
          "ပွဲအခန်းက စတင်ချိန် ၁၀ မိနစ် အလိုမှာ အလိုအလျောက် ပွင့်ပါတယ်။",
        ],
      },
      late: {
        q: "တစ်ယောက် နောက်ကျရင် ဒါမှမဟုတ် မလာရင် ဘယ်လိုဖြစ်မလဲ။",
        lead: "စတင်ပြီး ၅ မိနစ်အတွင်း အသင်းသား အားလုံး မဝင်ရင် အဲဒီအသင်းကို အရှုံးပေးပါတယ်။",
        points: [
          "၅ မိနစ်အထိ စောင့်ပါတယ်။ စတင်ချိန် ၁၀ မိနစ် အလိုမှာ အားလုံး အွန်လိုင်းရှိနေတာ အကောင်းဆုံးပါ။",
          "တစ်ယောက်တောင် မဝင်နိုင်ရင် အဲဒီအသင်း အရှုံးပါ။",
        ],
      },
      finish: {
        q: "ကျွန်ုပ်တို့အသင်း အရင်ပြီးရင် ဘယ်လိုလဲ။",
        leadRelay: "ပြိုင်ဘက်အသင်းမှာ စက္ကန့် ၆၀ အတိုချေ ပေါ်လာပြီး ၆၀ စက္ကန့်နောက် အလိုအလျောက် ပြီးပါတယ်။",
        pointsRelay: [
          "၅ ဂိမ်းကို အရင်ပြီးတဲ့ အသင်း ပေါ်လာရင် ကျန်အသင်းကို စက္ကန့် ၆၀ ပေးပါတယ်။",
          "၆၀ စက္ကန့် ပြီးတဲ့အခါ အဲဒီအချိန် အမှတ်နဲ့ အစဉ်သတ်မှတ်ပါတယ်။",
        ],
        leadSingle: "အသင်းအမှတ် ချက်ချင်း အတည်ဖြစ်ပြီး ရလဒ် ထွက်ပါတယ်။",
        pointsSingle: ["အမှတ်တူရင် အရင်ပြီးတဲ့ အသင်းက အနိုင်ရပါတယ်။"],
      },
      badge: {
        q: "ပါဝင်ခွင့်ကတ် ဘယ်မှာ ရမလဲ။",
        lead: "စာရင်းသွင်းပြီး ပါဝင်ပြီးနောက် ကျွန်ုပ်၏စာမျက်နှာမှာ ချက်ချင်း သိမ်းလို့ရပါတယ်။",
        points: [
          "ကျွန်ုပ်၏စာမျက်နှာမှာ ကိုယ့်ပါဝင်ခွင့်ကတ် ပုံကို သိမ်း(ဒေါင်းလုဒ်)လိုက်ပါ။",
          "ဒီပြိုင်ပွဲမှာ ဓာတ်ပုံ မဖြစ်မနေ လိုပါတယ်။ ကတ်မယူခင် ကျွန်ုပ်၏စာမျက်နှာမှာ ဓာတ်ပုံ အရင်တင်ပါ။",
        ],
        pointsNoPhoto: [
          "ကျွန်ုပ်၏စာမျက်နှာမှာ ကိုယ့်ပါဝင်ခွင့်ကတ် ပုံကို သိမ်း(ဒေါင်းလုဒ်)လိုက်ပါ။",
          "ဒီပြိုင်ပွဲမှာ ဓာတ်ပုံ ရွေးချယ်နိုင်တာမို့ ဓာတ်ပုံမပါလည်း ကတ် ထွက်ပါတယ်။",
        ],
      },
      quizzes: {
        q: "မေးခွန်း ဘယ်နှခု ထွက်ပြီး ဘယ်လောက် ကြာမလဲ။",
        leadRelay: "တစ်ဂိမ်း {perGame} ခု၊ ၅ ဂိမ်း စုစုပေါင်း {total} ခု ပါ။ အခက်အခဲက {difficulty} ပါ။",
        leadSingle: "မေးခွန်း {perGame} ခု ရှိပြီး အခက်အခဲက {difficulty} ပါ။",
        points: [
          "တစ်ပွဲက များသောအားဖြင့် ၂–၅ မိနစ် ကြာပါတယ်။",
          "အဖြေမှန် တစ်ခုကို ၁၀ မှတ်၊ အမှတ်တူရင် အရင်ပြီးတဲ့ အသင်းက အနိုင်ရပါတယ်။",
        ],
      },
    },
  },

  vi: {
    title: "Câu hỏi thường gặp về giải đấu",
    subtitle: "Trang này chỉ nói về giải đấu này. Đọc 3 phút trước khi đăng ký.",
    rehearsalBadge: "Tổng duyệt (trận luyện tập)",
    rehearsalLabel: "Tính chất giải",
    factsTitle: "Thông tin giải đấu",
    facts: {
      kind: "Hình thức",
      kind3: "Đồng đội 3:3",
      kind2: "Đồng đội 2:2",
      kind1: "Cá nhân (1:1)",
      formatRelay: "Tiếp sức 5 game",
      formatSingle: "Một game",
      cap: "Quy mô",
      capValue: "{size} đội · {teamSize} người mỗi đội",
      capValueSolo: "{size} người",
      perGame: "Số câu mỗi game",
      perGameValue: "{perGame} câu mỗi game · tổng {total} câu (5 game)",
      perGameValueSingle: "{perGame} câu",
      difficulty: "Độ khó",
      diffBeginner: "Sơ cấp",
      diffIntermediate: "Trung cấp",
      diffAdvanced: "Nâng cao",
      diffAll: "Tất cả",
      photo: "Ảnh thẻ tham dự",
      photoYes: "Bắt buộc",
      photoNo: "Không bắt buộc",
      prize: "Giải thưởng",
      close: "Hạn đăng ký",
      start: "Bắt đầu",
      quick: "Thông tin nhanh",
    },
    expand: "Xem câu trả lời",
    collapse: "Thu gọn câu trả lời",
    moreHelp: "Còn thắc mắc? Xem phần câu hỏi thường gặp.",
    faqLink: "Mở FAQ chung",
    items: {
      apply: {
        q: "Chỉ đội trưởng đăng ký là được phải không?",
        leadTeam: "Đúng, chỉ cần đội trưởng đăng ký.",
        pointsTeam: [
          "Đội trưởng nhập tên đội và tên {teamSize} thành viên, hệ thống sẽ hiện mã đội 6 ký tự.",
          "Gửi mã đó cho bạn bè là đội hoàn tất. Họ không cần đăng ký riêng.",
        ],
        leadSolo: "Đây là giải cá nhân nên mỗi người tự đăng ký.",
        pointsSolo: ["Mở trang giải đấu và nhấn nút đăng ký tham gia.", "Đăng ký chỉ cần một nút Google."],
      },
      signup: {
        q: "Bạn bè cũng phải đăng ký à?",
        lead: "Đúng, mỗi người đăng ký một lần.",
        points: [
          "Nhấn nút Google một lần, nhập mã đội đã nhận là tham gia xong.",
          "Đăng ký miễn phí và chỉ mất khoảng 3 giây.",
        ],
      },
      matchday: {
        q: "Ngày thi đấu vào ở đâu?",
        lead: "Đăng nhập trước giờ bắt đầu 10 phút và nhấn một nút ở Trang của tôi.",
        points: ["Đăng nhập → Trang của tôi → nhấn Trận tiếp theo của tôi.", "Phòng thi đấu tự mở trước giờ bắt đầu 10 phút."],
      },
      late: {
        q: "Nếu một người đến muộn hoặc không vào thì sao?",
        lead: "Nếu trong 5 phút sau khi bắt đầu mà đội chưa vào đủ, đội đó bị xử thua.",
        points: [
          "Chúng tôi chờ tối đa 5 phút. An toàn nhất là mọi người online trước 10 phút.",
          "Chỉ cần một người không vào được, đội đó bị xử thua.",
        ],
      },
      finish: {
        q: "Nếu đội mình xong trước thì sao?",
        leadRelay: "Đội đối thủ sẽ thấy đếm ngược 60 giây, hết 60 giây trận tự kết thúc.",
        pointsRelay: [
          "Khi một đội hoàn thành đủ 5 game trước, đội còn lại được 60 giây.",
          "Hết 60 giây, thứ hạng tính theo điểm tại thời điểm đó.",
        ],
        leadSingle: "Điểm của đội bạn được chốt ngay và kết quả hiện ra.",
        pointsSingle: ["Nếu bằng điểm, đội hoàn thành trước thắng."],
      },
      badge: {
        q: "Nhận thẻ tham dự ở đâu?",
        lead: "Sau khi đăng ký và tham gia, bạn lưu ngay ở Trang của tôi.",
        points: [
          "Lưu (tải) ảnh thẻ tham dự của bạn ở Trang của tôi.",
          "Giải này bắt buộc có ảnh. Hãy tải ảnh ở Trang của tôi trước khi nhận thẻ.",
        ],
        pointsNoPhoto: [
          "Lưu (tải) ảnh thẻ tham dự của bạn ở Trang của tôi.",
          "Giải này không bắt buộc ảnh, nên không có ảnh vẫn nhận được thẻ.",
        ],
      },
      quizzes: {
        q: "Có bao nhiêu câu và mất bao lâu?",
        leadRelay: "Mỗi game {perGame} câu, 5 game tổng {total} câu. Độ khó {difficulty}.",
        leadSingle: "Có {perGame} câu và độ khó {difficulty}.",
        points: ["Một trận thường mất 2 đến 5 phút.", "10 điểm mỗi câu đúng, bằng điểm thì đội xong trước thắng."],
      },
    },
  },
};

function fill(text, vars) {
  return String(text == null ? "" : text).replace(/\{(\w+)\}/g, (all, key) =>
    vars[key] == null ? "" : String(vars[key]),
  );
}

// 대회 데이터 → 화면에 바로 그릴 수 있는 FAQ 묶음
export function tournamentFaqData(tournament, lang, options = {}) {
  const code = normalizeFaqLang(lang);
  const L = TOURNAMENT_FAQ[code] || TOURNAMENT_FAQ.ko;
  const t = tournament || {};
  const includePrize = options.includePrize !== false;

  const mode = String(t.mode || "3v3");
  const teamSize = Math.max(1, Number(mode[0]) || 3);
  const teamGame = teamSize > 1;
  const relay = String(t.format || "single") === "relay5";
  const gameCount = relay ? Math.max(1, (t.relay_games || []).length || 5) : 1;
  const perGame = Math.max(1, Number(t.questions_per_game) || 10);
  const total = perGame * gameCount;
  // 정원은 team_capacity(예: 16팀), 현재 확정 팀 수는 size(예: 14팀)로 따로 표기한다
  // (2026-12-14 재검수: "14팀 모집" 같은 혼용 제거).
  const capacity = Number(t.team_capacity) || Number(t.size) || 0;
  const entered = Number(t.size) || 0;
  const size = capacity;
  const photoRequired = Boolean(t.photo_required);
  const name = String(t.name || "");
  const rehearsal = /리허설|rehearsal|リハーサル|彩排| rehearsal |tổng duyệt/i.test(name);

  const difficultyKey =
    t.difficulty === "beginner"
      ? "diffBeginner"
      : t.difficulty === "intermediate"
        ? "diffIntermediate"
        : t.difficulty === "advanced"
          ? "diffAdvanced"
          : "diffAll";

  const modeLabel = teamSize === 3 ? L.facts.kind3 : teamSize === 2 ? L.facts.kind2 : L.facts.kind1;
  const vars = {
    teamSize,
    size,
    entered,
    slots: Math.max(0, capacity - entered),
    perGame,
    total,
    difficulty: L.facts[difficultyKey],
    mode: modeLabel,
  };

  const facts = [
    {
      label: L.facts.kind,
      value: modeLabel + " · " + (relay ? L.facts.formatRelay : L.facts.formatSingle),
    },
  ];
  if (size) {
    const capValue = fill(teamGame ? L.facts.capValue : L.facts.capValueSolo, vars);
    const capNote = teamGame ? L.facts.capNote : L.facts.capNoteSolo;
    const note = capNote && capacity > entered && entered > 0 ? fill(capNote, vars) : "";
    facts.push({
      label: L.facts.cap,
      value: note ? `${capValue} (${note})` : capValue,
    });
  }
  facts.push({
    label: L.facts.perGame,
    value: fill(relay ? L.facts.perGameValue : L.facts.perGameValueSingle, vars),
  });
  facts.push({ label: L.facts.difficulty, value: L.facts[difficultyKey] });
  facts.push({
    label: L.facts.photo,
    value: photoRequired ? L.facts.photoYes : L.facts.photoNo,
  });
  if (rehearsal) facts.push({ label: L.rehearsalLabel, value: L.rehearsalBadge });
  // 리허설(연습 경기)은 상품이 전단지·현장 안내로 따로 정해지므로 DB prize(옛 값)를 노출하지 않는다.
  if (includePrize && !rehearsal && String(t.prize || "").trim()) {
    facts.push({ label: L.facts.prize, value: String(t.prize).trim() });
  }
  const closeText = formatFaqDate(t.registration_close_at, code);
  if (closeText) facts.push({ label: L.facts.close, value: closeText });
  const startText = formatFaqDate(t.starts_at, code);
  if (startText) facts.push({ label: L.facts.start, value: startText });

  const items = L.items;
  const list = [
    {
      id: "apply",
      q: items.apply.q,
      a: teamGame ? fill(items.apply.leadTeam, vars) : fill(items.apply.leadSolo, vars),
      points: (teamGame ? items.apply.pointsTeam : items.apply.pointsSolo).map((p) => fill(p, vars)),
    },
    { id: "signup", q: items.signup.q, a: fill(items.signup.lead, vars), points: items.signup.points.map((p) => fill(p, vars)) },
    {
      id: "matchday",
      q: items.matchday.q,
      a: fill(items.matchday.lead, vars),
      points: items.matchday.points.map((p) => fill(p, vars)),
    },
    { id: "late", q: items.late.q, a: fill(items.late.lead, vars), points: items.late.points.map((p) => fill(p, vars)) },
    {
      id: "finish",
      q: items.finish.q,
      a: fill(relay ? items.finish.leadRelay : items.finish.leadSingle, vars),
      points: (relay ? items.finish.pointsRelay : items.finish.pointsSingle).map((p) => fill(p, vars)),
    },
    {
      id: "badge",
      q: items.badge.q,
      a: fill(items.badge.lead, vars),
      points: (photoRequired ? items.badge.points : items.badge.pointsNoPhoto).map((p) => fill(p, vars)),
    },
    {
      id: "quizzes",
      q: items.quizzes.q,
      a: fill(relay ? items.quizzes.leadRelay : items.quizzes.leadSingle, vars),
      points: items.quizzes.points.map((p) => fill(p, vars)),
    },
  ];

  return {
    lang: code,
    title: L.title,
    subtitle: L.subtitle,
    badge: rehearsal ? L.rehearsalBadge : "",
    factsTitle: L.factsTitle,
    facts,
    expand: L.expand,
    collapse: L.collapse,
    moreHelp: L.moreHelp,
    faqLink: L.faqLink,
    items: list,
  };
}
