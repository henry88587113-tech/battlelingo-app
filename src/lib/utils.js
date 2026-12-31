import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";
import { useEffect, useState } from "react";
import { AUTO_DICT } from "./i18n-extra.js";
import { UI_DICT, UI_PATTERNS, UI_EN_ONLY, UNIT_SUFFIX } from "./i18n-ui.js";

export function cn(...inputs) {
  return twMerge(clsx(inputs));
}

/* ==========================================================================
 * 🌐 배틀링고 UI 다국어(i18n)
 * UI 껍데기(메뉴·버튼·라벨·안내)만 8개 언어로 바꾼다.
 * 게임 문제·지문·보기·정답·듣기 대본은 사전에 없으므로 절대 번역되지 않는다.
 * 브라우저 자동번역 차단(translate="no")은 그대로 둔다.
 * ========================================================================== */

export const LANGS = [
  { code: "ko", label: "한국어", short: "KO", flag: "🇰🇷" },
  { code: "en", label: "English", short: "EN", flag: "🇺🇸" },
  { code: "id", label: "Bahasa Indonesia", short: "ID", flag: "🇮🇩" },
  { code: "ar", label: "العربية", short: "AR", flag: "🇸🇦" },
  { code: "ja", label: "日本語", short: "JA", flag: "🇯🇵" },
  { code: "zh", label: "中文", short: "ZH", flag: "🇨🇳" },
  { code: "my", label: "မြန်မာ", short: "MY", flag: "🇲🇲" },
  { code: "vi", label: "Tiếng Việt", short: "VI", flag: "🇻🇳" },
];

const LANG_ORDER = ["en", "id", "ar", "ja", "zh", "my", "vi"];

const DICT = {
  // 왼쪽 메뉴 · 상단 헤더
  "홈": ["Home", "Beranda", "الرئيسية", "ホーム", "首页", "ပင်မ", "Trang chủ"],
  "중계화면": ["Broadcast", "Siaran", "البث المباشر", "配信画面", "直播画面", "ထုတ်လွှင့်မှု", "Phát sóng"],
  "대회": ["Tournament", "Turnamen", "البطولة", "大会", "大会", "ပြိုင်ပွဲ", "Giải đấu"],
  "한국어 배틀": ["Korean Battle", "Battle Korea", "معركة الكورية", "韓国語バトル", "韩语对决", "ကိုရီးယားတိုက်ပွဲ", "Đấu tiếng Hàn"],
  "영어 배틀": ["English Battle", "Battle Inggris", "معركة الإنجليزية", "英語バトル", "英语对决", "အင်္ဂလိပ်တိုက်ပွဲ", "Đấu tiếng Anh"],
  "랭킹": ["Ranking", "Peringkat", "التصنيف", "ランキング", "排行榜", "အဆင့်သတ်မှတ်ချက်", "Bảng xếp hạng"],
  "글로벌 커뮤니티": ["Global Community", "Komunitas Global", "المجتمع العالمي", "グローバルコミュニティ", "全球社区", "ကမ္ဘာလုံးဆိုင်ရာအသိုင်းအဝိုင်း", "Cộng đồng toàn cầu"],
  "공지사항": ["Notices", "Pengumuman", "الإعلانات", "お知らせ", "公告", "အသိပေးချက်များ", "Thông báo"],
  "자주 묻는 질문": ["FAQ", "FAQ", "الأسئلة الشائعة", "よくある質問", "常见问题", "အမေးများသော မေးခွန်းများ", "Câu hỏi thường gặp"],
  "마이페이지": ["My Page", "Halaman Saya", "صفحتي", "マイページ", "我的页面", "ကျွန်ုပ်၏စာမျက်နှာ", "Trang của tôi"],
  "관리자 모드": ["Admin Mode", "Mode Admin", "وضع المشرف", "管理者モード", "管理员模式", "စီမံခန့်ခွဲသူမုဒ်", "Chế độ quản trị"],
  "앱 설치": ["Install App", "Pasang Aplikasi", "تثبيت التطبيق", "アプリをインストール", "安装应用", "အက်ပ်ထည့်သွင်းရန်", "Cài ứng dụng"],
  "로그아웃": ["Log out", "Keluar", "تسجيل الخروج", "ログアウト", "退出登录", "ထွက်ရန်", "Đăng xuất"],
  "메뉴 열기": ["Open menu", "Buka menu", "فتح القائمة", "メニューを開く", "打开菜单", "မီနူးဖွင့်", "Mở menu"],
  "공지 알림": ["Notice alerts", "Notifikasi pengumuman", "تنبيهات الإعلانات", "お知らせ通知", "公告通知", "အသိပေးချက်များ", "Thông báo"],
  "알림 닫기": ["Close notifications", "Tutup notifikasi", "إغلاق التنبيهات", "通知を閉じる", "关闭通知", "ပိတ်", "Đóng thông báo"],
  "모두 읽음": ["Mark all read", "Tandai semua dibaca", "تحديد الكل كمقروء", "すべて既読", "全部已读", "အားလုံးဖတ်ပြီး", "Đánh dấu đã đọc"],
  "새 공지": ["New notice", "Pengumuman baru", "إعلان جديد", "新しいお知らせ", "新公告", "အသိပေးချက်အသစ်", "Thông báo mới"],
  "바로 보기": ["View", "Lihat", "عرض", "見る", "查看", "ကြည့်ရန်", "Xem"],
  "공지사항 전체 보기": ["View all notices", "Lihat semua pengumuman", "عرض كل الإعلانات", "お知らせをすべて見る", "查看全部公告", "အားလုံးကြည့်ရန်", "Xem tất cả thông báo"],
  "새로 올라온 공지가 없습니다.": ["No new notices.", "Tidak ada pengumuman baru.", "لا توجد إعلانات جديدة.", "新しいお知らせはありません。", "暂无新公告。", "အသိပေးချက်အသစ်မရှိပါ။", "Không có thông báo mới."],
  "아레나 메뉴": ["Arena menu", "Menu arena", "قائمة الساحة", "アリーナメニュー", "竞技场菜单", "အရီနာမီနူး", "Menu đấu trường"],
  "언어": ["Language", "Bahasa", "اللغة", "言語", "语言", "ဘာသာစကား", "Ngôn ngữ"],
  "언어 선택": ["Select language", "Pilih bahasa", "اختر اللغة", "言語を選択", "选择语言", "ဘာသာစကားရွေးပါ", "Chọn ngôn ngữ"],
  "언어로 세계를 정복하라. 8개 종목 · 자동 브래킷 · 라이브 중계.": ["Conquer the world with language. 8 events · auto brackets · live broadcast.", "Taklukkan dunia dengan bahasa. 8 cabang · bagan otomatis · siaran langsung.", "اهزم العالم باللغة. 8 أحداث · جداول تلقائية · بث مباشر.", "言語で世界を制覇せよ。8種目・自動ブラケット・ライブ配信。", "用语言征服世界。8 个项目 · 自动赛程 · 直播。", "ဘာသာစကားဖြင့် ကမ္ဘာကိုအောင်နိုင်ပါ။ ပွဲစဉ် ၈ မျိုး · အလိုအလျောက်ဇယား · တိုက်ရိုက်ထုတ်လွှင့်။", "Chinh phục thế giới bằng ngôn ngữ. 8 nội dung · sơ đồ tự động · phát sóng trực tiếp."],
  "자세히 보기": ["Learn more", "Selengkapnya", "المزيد", "詳しく見る", "查看详情", "အသေးစိတ်ကြည့်", "Xem thêm"],
  "공식 스폰서": ["Official sponsor", "Sponsor resmi", "الراعي الرسمي", "公式スポンサー", "官方赞助", "တရားဝင်ပံ့ပိုးသူ", "Nhà tài trợ chính thức"],
  "국내 No.1": ["No.1 in Korea", "No.1 di Korea", "الأولى في كوريا", "韓国No.1", "韩国第一", "ကိုရီးယားနံပါတ် ၁", "Số 1 Hàn Quốc"],
  "한국어 학습 앱": ["Korean learning app", "Aplikasi belajar bahasa Korea", "تطبيق تعلّم الكورية", "韓国語学習アプリ", "韩语学习应用", "ကိုရီးယားစာ သင်ယူအက်ပ်", "Ứng dụng học tiếng Hàn"],

  // 홈
  "솔로 연습": ["Solo Practice", "Latihan Solo", "تدريب فردي", "ソロ練習", "单人练习", "တစ်ကိုယ်တော်လေ့ကျင့်", "Luyện tập cá nhân"],
  "매치룸": ["Match Room", "Ruang Pertandingan", "غرفة المباراة", "マッチルーム", "对战房", "ပြိုင်ပွဲခန်း", "Phòng đấu"],
  "토너먼트": ["Tournament", "Turnamen", "البطولة", "トーナメント", "锦标赛", "ပြိုင်ပွဲ", "Giải đấu"],
  "라이브 방송": ["Live Broadcast", "Siaran Langsung", "البث المباشر", "ライブ配信", "直播", "တိုက်ရိုက်ထုတ်လွှင့်", "Phát sóng trực tiếp"],
  "세종대왕이 세계를 제패하다 · BATTLE LINGO": ["King Sejong Conquers the World · BATTLE LINGO", "Raja Sejong Menaklukkan Dunia · BATTLE LINGO", "الملك سيجونغ يفتح العالم · BATTLE LINGO", "世宗大王が世界を制す · BATTLE LINGO", "世宗大王征服世界 · BATTLE LINGO", "ဆယ်ဂျုံဘုရင် ကမ္ဘာကိုအောင်နိုင် · BATTLE LINGO", "Vua Sejong chinh phục thế giới · BATTLE LINGO"],
  "📝 TOPIK 실전": ["📝 TOPIK Mock", "📝 TOPIK Simulasi", "📝 TOPIK التجريبي", "📝 TOPIK 実戦", "📝 TOPIK 实战", "📝 TOPIK စမ်းသပ်", "📝 TOPIK Thực chiến"],
  "TOPIK I·II 실제 시험 유형 · 급수 선택": ["Real TOPIK I·II format · choose level", "Format asli TOPIK I·II · pilih level", "نوع اختبار TOPIK I·II الحقيقي · اختر المستوى", "TOPIK I·II 本番形式 · 級を選択", "TOPIK I·II 真题类型 · 选择级别", "TOPIK I·II စစ်တမ်းပုံစံ · အဆင့်ရွေး", "Đúng dạng đề TOPIK I·II · chọn cấp"],
  "8개 종목을 바로 플레이": ["Play all 8 events", "Mainkan 8 cabang", "العب الأحداث الثمانية", "8種目をすぐプレイ", "立即游玩 8 个项目", "ပွဲစဉ် ၈ မျိုးကစား", "Chơi ngay 8 nội dung"],
  "1v1 · 2v2 · 3v3 · 5판 릴레이": ["1v1 · 2v2 · 3v3 · best-of-5 relay", "1v1 · 2v2 · 3v3 · estafet 5 babak", "1ض1 · 2ض2 · 3ض3 · تتابع 5 جولات", "1v1 · 2v2 · 3v3 · 5番勝負リレー", "1v1 · 2v2 · 3v3 · 五局接力", "1v1 · 2v2 · 3v3 · ၅ ပွဲတွဲ", "1v1 · 2v2 · 3v3 · tiếp sức 5 ván"],
  "4~32팀 · TOP100 파이프라인": ["4-32 teams · TOP100 pipeline", "4-32 tim · alur TOP100", "4-32 فريقًا · مسار TOP100", "4〜32チーム · TOP100パイプライン", "4~32 支队伍 · TOP100 赛程", "အသင်း ၄-၃၂ · TOP100 လမ်းကြောင်း", "4-32 đội · quy trình TOP100"],
  "RED vs BLUE 중계 오버레이": ["RED vs BLUE broadcast overlay", "Overlay siaran RED vs BLUE", "طبقة بث RED vs BLUE", "RED vs BLUE 配信オーバーレイ", "RED vs BLUE 直播浮层", "RED vs BLUE ထုတ်လွှင့်မျက်နှာပြင်", "Lớp phủ phát sóng RED vs BLUE"],
  "빠른 시작": ["Quick Start", "Mulai Cepat", "بدء سريع", "クイックスタート", "快速开始", "အမြန်စတင်", "Bắt đầu nhanh"],
  "클릭 한 번으로 아레나 입장": ["Enter the arena in one click", "Masuk arena dengan satu klik", "ادخل الساحة بنقرة واحدة", "ワンクリックでアリーナへ", "一键进入竞技场", "တစ်ချက်နှိပ်ပြီး အရီနာဝင်ရန်", "Vào đấu trường chỉ với một chạm"],
  "지금 열린 매치": ["Open Matches Now", "Pertandingan Terbuka", "المباريات المفتوحة الآن", "開催中のマッチ", "当前开放的比赛", "ယခုဖွင့်ထားသောပွဲများ", "Trận đang mở"],
  "전체 보기": ["View all", "Lihat semua", "عرض الكل", "すべて見る", "查看全部", "အားလုံးကြည့်", "Xem tất cả"],
  "5판 릴레이": ["5-game relay", "Estafet 5 babak", "تتابع 5 جولات", "5番勝負リレー", "五局接力", "၅ ပွဲတွဲ", "Tiếp sức 5 ván"],
  "단판": ["Single match", "Satu babak", "مباراة واحدة", "単発", "单场", "တစ်ပွဲ", "Một ván"],
  "라이브 방송 화면으로 보기": ["Watch the live broadcast", "Tonton siaran langsung", "شاهد البث المباشر", "ライブ配信を見る", "观看直播", "တိုက်ရိုက်ကြည့်ရန်", "Xem phát sóng trực tiếp"],
  "대진표·실시간 결과 보기 →": ["View bracket & live results →", "Lihat bagan & hasil langsung →", "عرض الجدول والنتائج المباشرة ←", "対戦表・速報を見る →", "查看赛程与实时结果 →", "ဇယားနှင့် တိုက်ရိုက်ရလဒ်ကြည့် →", "Xem sơ đồ & kết quả trực tiếp →"],
  "대회 단계": ["Tournament Stages", "Tahapan Turnamen", "مراحل البطولة", "大会ステージ", "赛事阶段", "ပြိုင်ပွဲအဆင့်များ", "Các vòng giải đấu"],
  "브래킷 보기": ["View bracket", "Lihat bagan", "عرض الجدول", "ブラケットを見る", "查看赛程图", "ဇယားကြည့်", "Xem sơ đồ"],
  "8개 종목 아레나": ["8-Event Arena", "Arena 8 Cabang", "ساحة الأحداث الثمانية", "8種目アリーナ", "8 项竞技场", "ပွဲစဉ် ၈ မျိုး အရီနာ", "Đấu trường 8 nội dung"],
  "룸 개설 & 코드 입장": ["Create room & join by code", "Buat ruang & masuk dengan kode", "إنشاء غرفة والدخول برمز", "ルーム作成＆コード入室", "创建房间 · 代码加入", "အခန်းဖွင့် & ကုဒ်ဖြင့်ဝင်", "Tạo phòng & vào bằng mã"],
  "실시간 점수 합산": ["Live Score Totals", "Total Skor Langsung", "جمع النقاط المباشر", "リアルタイム合計", "实时累计得分", "အချိန်နှင့်တပြေးညီ စုစုပေါင်း", "Cộng điểm trực tiếp"],
  "자동 브래킷 진출": ["Automatic Bracket Advance", "Otomatis Lolos Bagan", "تقدم تلقائي في الجدول", "自動ブラケット進出", "自动晋级", "အလိုအလျောက် တက်ရန်", "Tự động vào vòng sau"],
  "브래킷 열기": ["Open bracket", "Buka bagan", "افتح الجدول", "ブラケットを開く", "打开赛程图", "ဇယားဖွင့်", "Mở sơ đồ"],

  // 한국어·영어 배틀 페이지
  "전체": ["All", "Semua", "الكل", "すべて", "全部", "အားလုံး", "Tất cả"],
  "영역": ["Skill", "Keterampilan", "المهارة", "分野", "领域", "ကျွမ်းကျင်မှု", "Kỹ năng"],
  "난이도": ["Level", "Tingkat", "المستوى", "難易度", "难度", "အခက်အခဲ", "Độ khó"],
  "전체 혼합": ["Mixed", "Campuran", "مختلط", "すべて混合", "全部混合", "အားလုံးရော", "Trộn tất cả"],
  "문제 수": ["Questions", "Jumlah soal", "عدد الأسئلة", "問題数", "题目数", "မေးခွန်းအရေအတွက်", "Số câu hỏi"],
  "게임당": ["per game", "per game", "لكل لعبة", "1ゲームあたり", "每局", "ကစားပွဲတစ်ခုလျှင်", "mỗi ván"],
  "5게임 릴레이": ["5-Game Relay", "Estafet 5 babak", "تتابع 5 جولات", "5番勝負リレー", "五局接力", "၅ ပွဲတွဲ", "Tiếp sức 5 ván"],
  "직접": ["Custom", "Kustom", "مخصص", "直接入力", "自定义", "စိတ်ကြိုက်", "Tùy chỉnh"],
  "모든 난이도의 문항을 섞어서 출제합니다.": ["Questions from every level are mixed.", "Soal dari semua tingkat dicampur.", "تُخلط أسئلة جميع المستويات.", "すべての難易度の問題を混ぜて出題します。", "混合各难度的题目出题。", "အခက်အခဲအားလုံး၏ မေးခွန်းများကို ရောစပ်တင်ဆက်ပါသည်။", "Trộn câu hỏi của mọi độ khó."],
  "급수": ["Grade", "Tingkatan", "المستوى", "級", "级别", "အဆင့်", "Cấp độ"],
  "예선 5종 연속": ["5-Event Qualifier", "Kualifikasi 5 Cabang", "تصفيات 5 أحداث", "予選5種連続", "预赛 5 项连战", "အရည်အချင်းစစ် ၅ မျိုး", "Vòng loại 5 nội dung"],
  "조건에 맞는 종목이 없습니다. 필터를 바꿔 보세요.": ["No events match. Try changing the filters.", "Tidak ada cabang yang cocok. Coba ubah filter.", "لا توجد أحداث مطابقة. جرّب تغيير عوامل التصفية.", "条件に合う種目がありません。フィルターを変えてください。", "没有符合条件的项目，请更换筛选。", "ကိုက်ညီသောပွဲမရှိပါ။ စစ်ထုတ်မှုပြောင်းပါ။", "Không có nội dung phù hợp. Hãy đổi bộ lọc."],
  "필터 초기화": ["Reset filters", "Atur ulang filter", "إعادة ضبط التصفية", "フィルターをリセット", "重置筛选", "စစ်ထုတ်မှု ပြန်လည်သတ်မှတ်", "Đặt lại bộ lọc"],
  "최근 플레이": ["Recent Play", "Baru Dimainkan", "اللعب الأخير", "最近のプレイ", "最近游玩", "မကြာသေးမီ ကစားမှု", "Vừa chơi gần đây"],
  "아직 기록이 없습니다. 첫 라운드를 시작해 보세요.": ["No records yet. Start your first round.", "Belum ada catatan. Mulai ronde pertama.", "لا سجلات بعد. ابدأ جولتك الأولى.", "まだ記録がありません。最初のラウンドを始めましょう。", "尚无记录，开始第一局吧。", "မှတ်တမ်းမရှိသေးပါ။ ပထမပွဲ စတင်ပါ။", "Chưa có kết quả. Hãy bắt đầu ván đầu tiên."],
  "실전 시작": ["Start test", "Mulai ujian", "ابدأ الاختبار", "実戦開始", "开始实战", "စမ်းသပ်မှုစတင်", "Bắt đầu thi"],
  "실제 시험지처럼": ["Like the real test paper", "Seperti lembar ujian asli", "مثل ورقة الاختبار الحقيقية", "本番の試験のように", "如同真实试卷", "စစ်တမ်းစာရွက်ကဲ့သို့", "Như đề thi thật"],
  "📝 TOPIK 실전 모드": ["📝 TOPIK Mock Mode", "📝 Mode Simulasi TOPIK", "📝 وضع اختبار TOPIK", "📝 TOPIK 実戦モード", "📝 TOPIK 实战模式", "📝 TOPIK စမ်းသပ်မုဒ်", "📝 Chế độ thi TOPIK"],
  "초급": ["Beginner", "Pemula", "مبتدئ", "初級", "初级", "အခြေခံ", "Sơ cấp"],
  "중급": ["Intermediate", "Menengah", "متوسط", "中級", "中级", "အလယ်အလတ်", "Trung cấp"],
  "고급": ["Advanced", "Mahir", "متقدم", "上級", "高级", "အဆင့်မြင့်", "Cao cấp"],
  "듣기": ["Listening", "Menyimak", "الاستماع", "聞き取り", "听力", "နားထောင်ခြင်း", "Nghe"],
  "읽기": ["Reading", "Membaca", "القراءة", "読解", "阅读", "ဖတ်ခြင်း", "Đọc"],
  "쓰기": ["Writing", "Menulis", "الكتابة", "書き取り", "写作", "ရေးခြင်း", "Viết"],
  "말하기": ["Speaking", "Berbicara", "التحدث", "スピーキング", "口语", "ပြောခြင်း", "Nói"],
  "타자": ["Typing", "Mengetik", "الكتابة السريعة", "タイピング", "打字", "စာရိုက်", "Đánh máy"],
  "문장배열": ["Sentence order", "Susun kalimat", "ترتيب الجملة", "文整序", "句子排序", "ဝါကျစီစဉ်", "Sắp xếp câu"],
  "빈칸": ["Fill blank", "Isi rumpang", "إكمال الفراغ", "空欄補充", "填空", "ကွက်လပ်ဖြည့်", "Điền trống"],
  "동사활용": ["Verb forms", "Konjugasi", "تصريف الفعل", "動詞活用", "动词变形", "ကြိယာပုံစံ", "Chia động từ"],
  "문제를 불러오지 못했습니다.": ["Could not load the questions.", "Gagal memuat soal.", "تعذر تحميل الأسئلة.", "問題を読み込めませんでした。", "无法加载题目。", "မေးခွန်းများကို မဖွင့်နိုင်ပါ။", "Không tải được câu hỏi."],
  "지원하지 않는 게임입니다.": ["This game is not supported.", "Game ini tidak didukung.", "هذه اللعبة غير مدعومة.", "このゲームには対応していません。", "不支持该游戏。", "ဤဂိမ်းကို မပံ့ပိုးပါ။", "Trò chơi không được hỗ trợ."],
  "제출": ["Submit", "Kirim", "إرسال", "送信", "提交", "တင်သွင်း", "Gửi"],
  "정답!": ["Correct!", "Benar!", "صحيح!", "正解！", "正确！", "မှန်ပါသည်!", "Chính xác!"],
  "정답입니다! +10점": ["Correct! +10", "Benar! +10", "صحيح! +10", "正解！+10点", "正确！+10 分", "မှန်ပါသည်! +10", "Chính xác! +10"],
  "+10점": ["+10 pts", "+10", "+10", "+10点", "+10 分", "+10", "+10 điểm"],
  "0점": ["0 pts", "0", "0", "0点", "0 分", "0", "0 điểm"],
  "다음 문장으로…": ["Next sentence…", "Kalimat berikutnya…", "الجملة التالية…", "次の文へ…", "下一句…", "နောက်ဝါကျ…", "Câu tiếp theo…"],
  "문장을 그대로 입력하세요": ["Type the sentence exactly", "Ketik kalimat persis", "اكتب الجملة كما هي", "文をそのまま入力", "请原样输入句子", "ဝါကျကို တိတိကျကျ ရိုက်ပါ", "Nhập đúng câu"],
  "여기에 입력하고 Enter ↵": ["Type here and press Enter ↵", "Ketik di sini lalu Enter ↵", "اكتب هنا واضغط Enter ↵", "ここに入力して Enter ↵", "在此输入并按 Enter ↵", "ဤနေရာတွင် ရိုက်ပြီး Enter ↵", "Nhập ở đây rồi Enter ↵"],
  "다 입력했으면": ["When you are done", "Jika sudah selesai", "عند الانتهاء", "入力が終わったら", "输入完成后", "ရိုက်ပြီးပါက", "Khi nhập xong"],
  "또는 제출 버튼을 누르세요. 띄어쓰기도 원문과 정확히 같아야 합니다.": ["or press Submit. Spaces must match the original exactly.", "atau tekan Kirim. Spasi harus sama persis dengan aslinya.", "أو اضغط إرسال. يجب أن تتطابق المسافات مع النص الأصلي تمامًا.", "または送信を押してください。分かち書きも原文と完全に一致する必要があります。", "或点击提交。空格也必须和原文完全一致。", "သို့မဟုတ် တင်သွင်းကို နှိပ်ပါ။ စာလုံးကြား နေရာလွတ်သည်လည်း မူရင်းနှင့် တိကျစွာ တူညီရမည်။", "hoặc nhấn Gửi. Dấu cách cũng phải khớp chính xác với câu gốc."],
  "🔊 다시 듣기": ["🔊 Replay", "🔊 Ulangi", "🔊 إعادة", "🔊 もう一度", "🔊 重听", "🔊 ပြန်နားထောင်", "🔊 Nghe lại"],
  "다시 듣기": ["Replay", "Ulangi", "إعادة الاستماع", "もう一度聞く", "重听", "ပြန်နားထောင်", "Nghe lại"],
  "정답": ["Answer", "Jawaban", "الإجابة", "正解", "答案", "အဖြေ", "Đáp án"],
  "오답": ["Wrong", "Salah", "خطأ", "不正解", "错误", "မှားသည်", "Sai"],
  "내 응답:": ["My answer:", "Jawaban saya:", "إجابتي:", "自分の回答：", "我的回答：", "ကျွန်ုပ်၏အဖြေ:", "Câu trả lời của tôi:"],
  "정답:": ["Answer:", "Jawaban:", "الإجابة:", "正解：", "答案：", "အဖြေ:", "Đáp án:"],

  // 매치룸 · 대기실 · 결과
  "매치룸 만들기": ["Create Match Room", "Buat Ruang Pertandingan", "إنشاء غرفة مباراة", "マッチルーム作成", "创建对战房", "ပြိုင်ပွဲခန်းဖွင့်", "Tạo phòng đấu"],
  "방 만들기": ["Create Room", "Buat Ruang", "إنشاء غرفة", "ルーム作成", "创建房间", "အခန်းဖွင့်", "Tạo phòng"],
  "방 나가기": ["Leave Room", "Keluar Ruang", "مغادرة الغرفة", "ルームを退出", "离开房间", "အခန်းမှထွက်", "Rời phòng"],
  "입장": ["Enter", "Masuk", "دخول", "入室", "进入", "ဝင်ရန်", "Vào"],
  "입장하기": ["Join", "Gabung", "انضم", "参加する", "加入", "ဝင်ရန်", "Tham gia"],
  "대기 중": ["Waiting", "Menunggu", "في الانتظار", "待機中", "等待中", "စောင့်ဆိုင်းနေသည်", "Đang chờ"],
  "진행 중": ["Live", "Berlangsung", "جارٍ", "進行中", "进行中", "လုပ်ဆောင်နေသည်", "Đang diễn ra"],
  "종료": ["Finished", "Selesai", "انتهت", "終了", "已结束", "ပြီးဆုံး", "Kết thúc"],
  "정원 마감": ["Full", "Penuh", "مكتمل", "満員", "满员", "ပြည့်နေသည်", "Đã đủ"],
  "종료된 경기": ["Finished match", "Pertandingan selesai", "مباراة منتهية", "終了した試合", "已结束的比赛", "ပြီးဆုံးသောပွဲ", "Trận đã kết thúc"],
  "최근 종료된 경기": ["Recently Finished", "Baru Selesai", "مباريات منتهية حديثًا", "最近終了した試合", "最近结束的比赛", "မကြာသေးမီ ပြီးဆုံးပွဲ", "Trận vừa kết thúc"],
  "룸 목록을 불러오는 중…": ["Loading rooms…", "Memuat ruang…", "جارٍ تحميل الغرف…", "ルーム一覧を読み込み中…", "正在加载房间…", "အခန်းများ ဖွင့်နေသည်…", "Đang tải phòng…"],
  "진행 중인 룸이 없습니다. 첫 번째 룸을 만들어 보세요.": ["No open rooms. Create the first one.", "Tidak ada ruang terbuka. Buat yang pertama.", "لا غرف مفتوحة. أنشئ الأولى.", "開いているルームがありません。最初のルームを作りましょう。", "暂无开放房间，创建第一个吧。", "ဖွင့်ထားသောအခန်းမရှိပါ။ ပထမဆုံးဖွင့်ပါ။", "Không có phòng mở. Hãy tạo phòng đầu tiên."],
  "실시간": ["Live", "Langsung", "مباشر", "リアルタイム", "实时", "အချိန်နှင့်တပြေးညီ", "Trực tiếp"],
  "기본": ["Basic", "Dasar", "أساسي", "基本", "基本", "အခြေခံ", "Cơ bản"],
  "방송 보기": ["Watch broadcast", "Tonton siaran", "شاهد البث", "配信を見る", "观看直播", "ထုတ်လွှင့်မှုကြည့်", "Xem phát sóng"],
  "1v1 · 1:1 승부": ["1v1 · head to head", "1v1 · satu lawan satu", "1ض1 · وجهًا لوجه", "1v1 · 一対一", "1v1 · 一对一", "1v1 · တစ်ဦးချင်း", "1v1 · đối kháng"],
  "2v2 · 2인 1팀 합산": ["2v2 · 2 players per team", "2v2 · 2 pemain per tim", "2ض2 · لاعبان لكل فريق", "2v2 · 2人1チーム", "2v2 · 两人一队", "2v2 · တစ်သင်းနှစ်ဦး", "2v2 · 2 người một đội"],
  "3v3 · 3인 1팀 합산": ["3v3 · 3 players per team", "3v3 · 3 pemain per tim", "3ض3 · ثلاثة لكل فريق", "3v3 · 3人1チーム", "3v3 · 三人一队", "3v3 · တစ်သင်းသုံးဦး", "3v3 · 3 người một đội"],
  "5게임 릴레이 · 8종목 중 5개": ["5-game relay · 5 of 8 events", "Estafet 5 babak · 5 dari 8 cabang", "تتابع 5 جولات · 5 من 8 أحداث", "5番勝負リレー · 8種目から5つ", "五局接力 · 8 项中选 5", "၅ ပွဲတွဲ · ၈ မျိုးမှ ၅", "Tiếp sức 5 ván · 5/8 nội dung"],
  "선수": ["Player", "Pemain", "لاعب", "選手", "选手", "ကစားသမား", "Tuyển thủ"],
  "관전 중": ["Spectating", "Menonton", "مشاهدة", "観戦中", "观战中", "ကြည့်ရှုနေသည်", "Đang xem"],
  "관전": ["Spectate", "Tonton", "مشاهدة", "観戦", "观战", "ကြည့်ရှု", "Xem"],
  "팀 합계": ["Team total", "Total tim", "مجموع الفريق", "チーム合計", "团队合计", "အသင်းစုစုပေါင်း", "Tổng đội"],
  "빈 슬롯": ["Empty slot", "Slot kosong", "مقعد فارغ", "空きスロット", "空位", "နေရာလွတ်", "Chỗ trống"],
  "선수 입장 대기": ["Waiting for players", "Menunggu pemain", "بانتظار اللاعبين", "選手入場待ち", "等待选手入场", "ကစားသမားများ စောင့်နေသည်", "Chờ người chơi"],
  "레드 팀/블루 팀": ["Red team / Blue team", "Tim Merah / Tim Biru", "الفريق الأحمر / الأزرق", "レッドチーム／ブルーチーム", "红队 / 蓝队", "အနီအသင်း / အပြာအသင်း", "Đội Đỏ / Đội Xanh"],
  "이번 라운드 종목": ["This round's event", "Cabang ronde ini", "حدث هذه الجولة", "今ラウンドの種目", "本轮项目", "ဤအလှည့်ပွဲစဉ်", "Nội dung vòng này"],
  "이번 라운드 종목 선택": ["Choose this round's event", "Pilih cabang ronde ini", "اختر حدث هذه الجولة", "今ラウンドの種目を選択", "选择本轮项目", "ဤအလှည့်ပွဲစဉ် ရွေးပါ", "Chọn nội dung vòng này"],
  "종목": ["Event", "Cabang", "الحدث", "種目", "项目", "ပွဲစဉ်", "Nội dung"],
  "10문제": ["10 questions", "10 soal", "10 أسئلة", "10問", "10 题", "မေးခွန်း ၁၀", "10 câu"],
  "10문제 · 시험지형": ["10 questions · test format", "10 soal · format ujian", "10 أسئلة · نمط الاختبار", "10問 · 試験形式", "10 题 · 试卷型", "မေးခွန်း ၁၀ · စာမေးပွဲပုံစံ", "10 câu · dạng đề thi"],
  "준비 완료": ["Ready", "Siap", "جاهز", "準備完了", "准备完毕", "အသင့်ဖြစ်", "Sẵn sàng"],
  "준비하기": ["Get ready", "Siapkan diri", "استعد", "準備する", "准备", "အသင့်ပြင်ရန်", "Chuẩn bị"],
  "✓ 준비 완료": ["✓ Ready", "✓ Siap", "✓ جاهز", "✓ 準備完了", "✓ 已准备", "✓ အသင့်ဖြစ်", "✓ Sẵn sàng"],
  "준비": ["Ready", "Siap", "جاهز", "準備", "准备", "အသင့်", "Sẵn sàng"],
  "게임 시작": ["Start Game", "Mulai Permainan", "بدء اللعبة", "ゲーム開始", "开始游戏", "ဂိမ်းစတင်", "Bắt đầu game"],
  "관전 중 · 채팅 가능": ["Spectating · chat available", "Menonton · bisa chat", "مشاهدة · الدردشة متاحة", "観戦中 · チャット可", "观战中 · 可聊天", "ကြည့်ရှု · ချတ်ရနိုင်သည်", "Đang xem · có thể chat"],
  "방장이 시작하면 3초 카운트다운 후 게임이 열립니다.": ["The host starts, then a 3-second countdown.", "Tuan rumah memulai, hitung mundur 3 detik.", "يبدأ المضيف ثم عد تنازلي 3 ثوانٍ.", "ホストが開始すると3秒カウントダウン後に始まります。", "房主开始后 3 秒倒计时。", "အိမ်ရှင်စတင်ပြီး ၃ စက္ကန့် ရေတွက်မည်", "Chủ phòng bắt đầu, đếm ngược 3 giây."],
  "종목을 고른 뒤 게임 시작을 누르세요.": ["Pick an event, then press Start Game.", "Pilih cabang lalu tekan Mulai Permainan.", "اختر حدثًا ثم اضغط بدء اللعبة.", "種目を選んでゲーム開始を押してください。", "选择项目后点击开始游戏。", "ပွဲစဉ်ရွေးပြီး ဂိမ်းစတင် နှိပ်ပါ။", "Chọn nội dung rồi nhấn Bắt đầu game."],
  "방장이 종목을 고르고 시작합니다.": ["The host picks the event and starts.", "Tuan rumah memilih cabang dan memulai.", "يختار المضيف الحدث ويبدأ.", "ホストが種目を選んで開始します。", "房主选择项目并开始。", "အိမ်ရှင် ပွဲစဉ်ရွေးပြီး စတင်သည်။", "Chủ phòng chọn nội dung và bắt đầu."],
  "채팅": ["Chat", "Obrolan", "الدردشة", "チャット", "聊天", "ချတ်", "Chat"],
  "초대 공유": ["Share invite", "Bagikan undangan", "مشاركة الدعوة", "招待を共有", "分享邀请", "ဖိတ်ကြားချက် မျှဝေ", "Chia sẻ lời mời"],
  "방송": ["Broadcast", "Siaran", "البث", "配信", "直播", "ထုတ်လွှင့်", "Phát sóng"],
  "무승부": ["Draw", "Seri", "تعادل", "引き分け", "平局", "သရေ", "Hòa"],
  "승리": ["Victory", "Menang", "فوز", "勝利", "胜利", "အောင်ပွဲ", "Chiến thắng"],
  "패배": ["Defeat", "Kalah", "خسارة", "敗北", "失败", "ရှုံးပွဲ", "Thất bại"],
  "결과 공유": ["Share result", "Bagikan hasil", "مشاركة النتيجة", "結果を共有", "分享结果", "ရလဒ် မျှဝေ", "Chia sẻ kết quả"],
  "배틀링고 경기 결과": ["BattleLingo Match Result", "Hasil Pertandingan BattleLingo", "نتيجة مباراة BattleLingo", "バトルリンゴ試合結果", "BattleLingo 比赛结果", "BattleLingo ပွဲရလဒ်", "Kết quả trận BattleLingo"],
  "점수": ["Score", "Skor", "النقاط", "スコア", "得分", "အမှတ်", "Điểm"],
  "소요 시간": ["Time", "Waktu", "الوقت", "所要時間", "用时", "ကြာချိန်", "Thời gian"],
  "정확도": ["Accuracy", "Akurasi", "الدقة", "正確率", "准确率", "တိကျမှု", "Độ chính xác"],
  "라운드": ["Round", "Ronde", "الجولة", "ラウンド", "回合", "အလှည့်", "Vòng"],
  "최종 합계": ["Final total", "Total akhir", "المجموع النهائي", "最終合計", "最终合计", "နောက်ဆုံးစုစုပေါင်း", "Tổng cuối"],
  "단판 기록지": ["Match report", "Laporan pertandingan", "تقرير المباراة", "単発記録", "单场记录", "တစ်ပွဲ မှတ်တမ်း", "Bảng điểm một ván"],
  "5게임 릴레이 기록지": ["Relay report", "Laporan estafet", "تقرير التتابع", "5番勝負記録", "五局接力记录", "တွဲပွဲ မှတ်တမ်း", "Bảng điểm tiếp sức"],
  "다음 라운드로": ["Next round", "Ronde berikutnya", "الجولة التالية", "次のラウンドへ", "进入下一轮", "နောက်အလှည့်", "Vòng tiếp theo"],
  "토너먼트 브래킷 보기": ["View tournament bracket", "Lihat bagan turnamen", "عرض جدول البطولة", "トーナメント表を見る", "查看锦标赛赛程", "ပြိုင်ပွဲဇယား ကြည့်", "Xem sơ đồ giải"],
  "중계 화면 열기": ["Open broadcast", "Buka siaran", "افتح البث", "配信画面を開く", "打开直播", "ထုတ်လွှင့်မျက်နှာပြင် ဖွင့်", "Mở phát sóng"],
  "라운드로 돌아가기": ["Back to round", "Kembali ke ronde", "العودة للجولة", "ラウンドに戻る", "返回本轮", "အလှည့်သို့ ပြန်သွား", "Quay lại vòng"],
  "경기가 종료되었습니다.": ["The match has ended.", "Pertandingan telah berakhir.", "انتهت المباراة.", "試合が終了しました。", "比赛已结束。", "ပွဲ ပြီးဆုံးပါပြီ။", "Trận đấu đã kết thúc."],
  "봇 채우기": ["Fill bots", "Isi bot", "ملء الروبوتات", "ボット補充", "填充机器人", "ဘော့ ဖြည့်", "Thêm bot"],
  "봇끼리만 대결": ["Bots only", "Hanya bot", "الروبوتات فقط", "ボット同士", "仅机器人对战", "ဘော့များသာ", "Chỉ bot"],
  "봇 모두 내보내기": ["Remove all bots", "Keluarkan semua bot", "إزالة كل الروبوتات", "ボットを全退出", "移除全部机器人", "ဘော့အားလုံး ဖယ်", "Xóa mọi bot"],
  "RED로 참가": ["Join as RED", "Gabung sebagai RED", "انضم كأحمر", "REDで参加", "以 RED 加入", "RED အဖြစ် ဝင်", "Vào với RED"],
  "BLUE로 참가": ["Join as BLUE", "Gabung sebagai BLUE", "انضم كأزرق", "BLUEで参加", "以 BLUE 加入", "BLUE အဖြစ် ဝင်", "Vào với BLUE"],
  "RED 승": ["RED wins", "RED menang", "فوز الأحمر", "RED 勝利", "RED 胜", "RED အနိုင်", "RED thắng"],
  "BLUE 승": ["BLUE wins", "BLUE menang", "فوز الأزرق", "BLUE 勝利", "BLUE 胜", "BLUE အနိုင်", "BLUE thắng"],
  "AI 봇과 1:1 대결": ["1:1 vs AI Bot", "1:1 lawan Bot AI", "1:1 ضد روبوت", "AIボットと1対1", "与 AI 机器人 1:1", "AI ဘော့နှင့် 1:1", "1:1 với bot AI"],
  "🤖 AI 봇과 1:1 대결": ["🤖 1:1 vs AI Bot", "🤖 1:1 lawan Bot AI", "🤖 1:1 ضد روبوت AI", "🤖 AIボットと1対1", "🤖 与 AI 机器人 1:1", "🤖 AI ဘော့နှင့် 1:1", "🤖 1:1 với bot AI"],
  "바로 시작": ["Start now", "Mulai sekarang", "ابدأ الآن", "すぐ開始", "立即开始", "ချက်ချင်း စတင်", "Bắt đầu ngay"],
  "경기 방식": ["Match Type", "Jenis Pertandingan", "نوع المباراة", "試合方式", "比赛方式", "ပွဲပုံစံ", "Thể thức"],
  "단판 (1게임)": ["Single (1 game)", "Tunggal (1 babak)", "مفردة (لعبة واحدة)", "単発（1ゲーム）", "单场（1 局）", "တစ်ပွဲ (၁ ကစား)", "Một ván (1 game)"],
  "5게임 릴레이 (5종목)": ["5-game relay (5 events)", "Estafet 5 babak (5 cabang)", "تتابع 5 جولات (5 أحداث)", "5番勝負（5種目）", "五局接力（5 项）", "၅ ပွဲတွဲ (ပွဲစဉ် ၅)", "Tiếp sức 5 ván (5 nội dung)"],
  "릴레이 종목 (5개)": ["Relay events (5)", "Cabang estafet (5)", "أحداث التتابع (5)", "リレー種目（5）", "接力项目（5）", "တွဲပွဲစဉ် (၅)", "Nội dung tiếp sức (5)"],
  "봇 난이도": ["Bot level", "Tingkat bot", "مستوى الروبوت", "ボット難易度", "机器人难度", "ဘော့ အခက်အခဲ", "Độ khó bot"],
  "연습 경기는 공식 랭킹·전적에 반영되지 않습니다.": ["Practice matches do not affect official ranking.", "Latihan tidak memengaruhi peringkat resmi.", "المباريات التدريبية لا تؤثر على التصنيف الرسمي.", "練習試合は公式ランキングに反映されません。", "练习赛不计入官方排名。", "လေ့ကျင့်ပွဲသည် တရားဝင်အဆင့်သတ်မှတ်ချက်ကို မထိခိုက်ပါ။", "Trận luyện tập không tính vào xếp hạng chính thức."],
  "예: 결승 리벤지 매치": ["e.g. Final rematch", "mis. Laga ulang final", "مثال: مباراة نهائية ثأرية", "例：決勝リベンジマッチ", "例：决赛复仇战", "ဥပမာ: ဗိုလ်လုပွဲ ပြန်ကစား", "VD: Tái đấu chung kết"],

  // 랭킹 · 공지 · 마이페이지
  "순위": ["Rank", "Peringkat", "الترتيب", "順位", "排名", "အစဉ်", "Hạng"],
  "닉네임": ["Nickname", "Nama panggilan", "الاسم المستعار", "ニックネーム", "昵称", "အမည်ပြောင်", "Biệt danh"],
  "소속팀": ["Team", "Tim", "الفريق", "所属チーム", "所属队伍", "အသင်း", "Đội"],
  "경기수": ["Matches", "Pertandingan", "المباريات", "試合数", "场次", "ပွဲအရေအတွက်", "Số trận"],
  "승률": ["Win rate", "Rasio menang", "نسبة الفوز", "勝率", "胜率", "အနိုင်ရှိနှုန်း", "Tỷ lệ thắng"],
  "누적점수": ["Total points", "Total poin", "مجموع النقاط", "累積スコア", "累计得分", "စုစုပေါင်းအမှတ်", "Tổng điểm"],
  "누적 점수": ["Total points", "Total poin", "مجموع النقاط", "累積スコア", "累计得分", "စုစုပေါင်းအမှတ်", "Tổng điểm"],
  "최고점": ["Best score", "Skor terbaik", "أفضل نتيجة", "最高スコア", "最高分", "အကောင်းဆုံးအမှတ်", "Điểm cao nhất"],
  "개인 리더보드": ["Individual leaderboard", "Peringkat individu", "ترتيب الأفراد", "個人リーダーボード", "个人排行榜", "တစ်ဦးချင်း အဆင့်ဇယား", "Bảng cá nhân"],
  "팀 리더보드": ["Team leaderboard", "Peringkat tim", "ترتيب الفرق", "チームリーダーボード", "团队排行榜", "အသင်း အဆင့်ဇယား", "Bảng đội"],
  "한국어 배틀 시작": ["Start Korean Battle", "Mulai Battle Korea", "ابدأ معركة الكورية", "韓国語バトル開始", "开始韩语对决", "ကိုရီးယားတိုက်ပွဲ စတင်", "Bắt đầu đấu tiếng Hàn"],
  "영어 배틀 시작": ["Start English Battle", "Mulai Battle Inggris", "ابدأ معركة الإنجليزية", "英語バトル開始", "开始英语对决", "အင်္ဂလိပ်တိုက်ပွဲ စတင်", "Bắt đầu đấu tiếng Anh"],
  "랭킹을 집계하는 중…": ["Calculating rankings…", "Menghitung peringkat…", "جارٍ حساب التصنيف…", "ランキング集計中…", "正在统计排名…", "အဆင့်သတ်မှတ်ချက် တွက်ချက်နေသည်…", "Đang tính xếp hạng…"],
  "아직 기록이 없습니다.": ["No records yet.", "Belum ada catatan.", "لا سجلات بعد.", "まだ記録がありません。", "暂无记录。", "မှတ်တမ်းမရှိသေးပါ။", "Chưa có kết quả."],
  "첫 라운드를 플레이하면 이곳에 순위가 표시됩니다.": ["Play your first round to appear here.", "Mainkan ronde pertama untuk muncul di sini.", "العب جولتك الأولى لتظهر هنا.", "最初のラウンドをプレイするとここに表示されます。", "完成首局后将在此显示排名。", "ပထမပွဲ ကစားပါက ဤနေရာတွင် ပြပါမည်။", "Chơi ván đầu tiên để xuất hiện ở đây."],
  "아직 종료된 팀 경기가 없습니다.": ["No finished team matches yet.", "Belum ada pertandingan tim yang selesai.", "لا مباريات فريق منتهية بعد.", "終了したチーム試合はまだありません。", "尚无已结束的团队比赛。", "ပြီးဆုံးသော အသင်းပွဲမရှိသေးပါ။", "Chưa có trận đội nào kết thúc."],
  "공지를 불러오는 중…": ["Loading notices…", "Memuat pengumuman…", "جارٍ تحميل الإعلانات…", "お知らせを読み込み中…", "正在加载公告…", "အသိပေးချက်များ ဖွင့်နေသည်…", "Đang tải thông báo…"],
  "이 분류의 공지가 없습니다.": ["No notices in this category.", "Tidak ada pengumuman di kategori ini.", "لا إعلانات في هذه الفئة.", "この分類のお知らせはありません。", "此分类暂无公告。", "ဤအမျိုးအစားတွင် အသိပေးချက်မရှိပါ။", "Không có thông báo trong mục này."],
  "고정": ["Pinned", "Disematkan", "مثبت", "固定", "置顶", "ချိတ်ထားသည်", "Ghim"],
  "업데이트": ["Update", "Pembaruan", "تحديث", "アップデート", "更新", "အပ်ဒိတ်", "Cập nhật"],
  "안내": ["Guide", "Panduan", "دليل", "案内", "指南", "လမ်းညွှန်", "Hướng dẫn"],
  "다가오는 대회 일정": ["Upcoming Tournaments", "Turnamen Mendatang", "البطولات القادمة", "今後の大会日程", "即将到来的赛事", "လာမည့်ပြိုင်ပွဲများ", "Giải đấu sắp tới"],
  "📅 대회 일정 알림": ["📅 Tournament reminder", "📅 Pengingat turnamen", "📅 تذكير البطولة", "📅 大会予定リマインダー", "📅 赛事提醒", "📅 ပြိုင်ပွဲ သတိပေးချက်", "📅 Nhắc lịch giải đấu"],
  "승": ["W", "M", "ف", "勝", "胜", "အနိုင်", "T"],
  "패": ["L", "K", "خ", "敗", "负", "ရှုံး", "B"],
  "진행": ["Live", "Berlangsung", "جارٍ", "進行中", "进行中", "လုပ်ဆောင်နေသည်", "Đang diễn ra"],
  "솔로": ["Solo", "Solo", "فردي", "ソロ", "单人", "တစ်ကိုယ်တော်", "Cá nhân"],
  "상대 미정": ["Opponent TBD", "Lawan belum ditentukan", "الخصم غير محدد", "対戦相手未定", "对手待定", "ပြိုင်ဘက် မသတ်မှတ်ရသေး", "Chưa rõ đối thủ"],
  "소속팀 미설정": ["No team set", "Tim belum diatur", "لا فريق", "チーム未設定", "未设置队伍", "အသင်း မသတ်မှတ်ရသေး", "Chưa đặt đội"],
  "경기": ["Matches", "Pertandingan", "المباريات", "試合", "比赛", "ပွဲများ", "Trận"],
  "승 / 패": ["W / L", "M / K", "ف / خ", "勝 / 敗", "胜 / 负", "အနိုင် / ရှုံး", "T / B"],
  "최근 경기 10건": ["Last 10 matches", "10 pertandingan terakhir", "آخر 10 مباريات", "最近10試合", "最近 10 场", "နောက်ဆုံးပွဲ ၁၀", "10 trận gần nhất"],
  "아직 경기 기록이 없습니다.": ["No match records yet.", "Belum ada catatan pertandingan.", "لا سجلات مباريات بعد.", "まだ試合記録がありません。", "暂无比赛记录。", "ပွဲမှတ်တမ်း မရှိသေးပါ။", "Chưa có kết quả trận."],
  "첫 라운드 시작하기": ["Start your first round", "Mulai ronde pertama", "ابدأ جولتك الأولى", "最初のラウンドを始める", "开始第一局", "ပထမပွဲ စတင်ပါ", "Bắt đầu ván đầu"],
  "게임별 최고 기록": ["Best record by game", "Rekor terbaik per game", "أفضل سجل لكل لعبة", "ゲーム別最高記録", "各游戏最高记录", "ဂိမ်းအလိုက် အကောင်းဆုံးမှတ်တမ်း", "Kỷ lục theo game"],
  "내 기록을 불러오는 중…": ["Loading your records…", "Memuat catatan Anda…", "جارٍ تحميل سجلاتك…", "記録を読み込み中…", "正在加载记录…", "မှတ်တမ်းများ ဖွင့်နေသည်…", "Đang tải kết quả…"],
  "영어 배틀 입장": ["Enter English Battle", "Masuk Battle Inggris", "دخول معركة الإنجليزية", "英語バトルへ", "进入英语对决", "အင်္ဂလိပ်တိုက်ပွဲ ဝင်", "Vào đấu tiếng Anh"],
  "한국어 배틀 입장": ["Enter Korean Battle", "Masuk Battle Korea", "دخول معركة الكورية", "韓国語バトルへ", "进入韩语对决", "ကိုရီးယားတိုက်ပွဲ ဝင်", "Vào đấu tiếng Hàn"],

  // 글로벌 커뮤니티 · 대회
  "커뮤니티 방 탐색": ["Explore Community Rooms", "Jelajahi Ruang Komunitas", "استكشف غرف المجتمع", "コミュニティルームを探す", "探索社区房间", "အသိုင်းအဝိုင်းခန်းများ ရှာဖွေ", "Khám phá phòng cộng đồng"],
  "채팅방 만들기": ["Create chat room", "Buat ruang obrolan", "إنشاء غرفة دردشة", "チャットルーム作成", "创建聊天室", "ချတ်ခန်း ဖွင့်", "Tạo phòng chat"],
  "게임방 만들기": ["Create game room", "Buat ruang game", "إنشاء غرفة لعبة", "ゲームルーム作成", "创建游戏房", "ဂိမ်းခန်း ဖွင့်", "Tạo phòng game"],
  "방 이름이나 키워드를 검색하세요...": ["Search room name or keyword...", "Cari nama ruang atau kata kunci...", "ابحث عن اسم الغرفة أو كلمة...", "ルーム名やキーワードを検索...", "搜索房间名或关键词...", "အခန်းအမည် သို့မဟုတ် စကားလုံး ရှာပါ...", "Tìm tên phòng hoặc từ khóa..."],
  "전체 언어": ["All languages", "Semua bahasa", "جميع اللغات", "すべての言語", "所有语言", "ဘာသာစကားအားလုံး", "Tất cả ngôn ngữ"],
  "전체 나라": ["All countries", "Semua negara", "جميع الدول", "すべての国", "所有国家", "နိုင်ငံအားလုံး", "Tất cả quốc gia"],
  "전체 공개 여부": ["All visibility", "Semua visibilitas", "كل الظهور", "公開設定すべて", "所有可见性", "မြင်နိုင်မှုအားလုံး", "Mọi chế độ hiển thị"],
  "공개": ["Public", "Publik", "عام", "公開", "公开", "အများမြင်နိုင်", "Công khai"],
  "비공개": ["Private", "Privat", "خاص", "非公開", "私密", "သီးသန့်", "Riêng tư"],
  "아직 열린 방이 없습니다": ["No open rooms yet", "Belum ada ruang terbuka", "لا غرف مفتوحة بعد", "まだ開いている部屋がありません", "暂无开放房间", "ဖွင့်ထားသောအခန်းမရှိသေးပါ", "Chưa có phòng mở"],
  "커뮤니티 방을 불러오는 중…": ["Loading community rooms…", "Memuat ruang komunitas…", "جارٍ تحميل غرف المجتمع…", "コミュニティルームを読み込み中…", "正在加载社区房间…", "အသိုင်းအဝိုင်းခန်းများ ဖွင့်နေသည်…", "Đang tải phòng cộng đồng…"],
  "참가 신청": ["Register", "Daftar", "التسجيل", "参加申込", "报名", "စာရင်းသွင်း", "Đăng ký"],
  "개최 준비": ["Preparing", "Persiapan", "قيد التحضير", "開催準備", "筹备中", "ပြင်ဆင်နေသည်", "Đang chuẩn bị"],
  "일정 미정": ["Schedule TBD", "Jadwal belum ditentukan", "الموعد غير محدد", "日程未定", "日程待定", "အချိန် မသတ်မှတ်ရသေး", "Chưa định lịch"],
  "상금 미정": ["Prize TBD", "Hadiah belum ditentukan", "الجائزة غير محددة", "賞金未定", "奖金待定", "ဆုကြေး မသတ်မှတ်ရသေး", "Chưa có giải thưởng"],
  "대회를 불러오는 중…": ["Loading tournaments…", "Memuat turnamen…", "جارٍ تحميل البطولات…", "大会を読み込み中…", "正在加载赛事…", "ပြိုင်ပွဲများ ဖွင့်နေသည်…", "Đang tải giải đấu…"],
  "아직 개최된 대회가 없습니다.": ["No tournaments yet.", "Belum ada turnamen.", "لا بطولات بعد.", "まだ開催された大会はありません。", "暂无赛事。", "ပြိုင်ပွဲမရှိသေးပါ။", "Chưa có giải đấu."],
  "대회 파이프라인": ["Tournament Pipeline", "Alur Turnamen", "مسار البطولة", "大会パイプライン", "赛事流程", "ပြိုင်ပွဲ လမ်းကြောင်း", "Quy trình giải đấu"],

  // 로그인 · 앱 설치
  "로그인": ["Sign in", "Masuk", "تسجيل الدخول", "ログイン", "登录", "ဝင်ရန်", "Đăng nhập"],
  "이메일": ["Email", "Email", "البريد الإلكتروني", "メール", "邮箱", "အီးမေးလ်", "Email"],
  "비밀번호": ["Password", "Kata sandi", "كلمة المرور", "パスワード", "密码", "စကားဝှက်", "Mật khẩu"],
  "회원가입": ["Sign up", "Daftar", "إنشاء حساب", "新規登録", "注册", "စာရင်းသွင်း", "Đăng ký"],
  "Google로 계속하기": ["Continue with Google", "Lanjutkan dengan Google", "المتابعة عبر Google", "Googleで続行", "使用 Google 继续", "Google ဖြင့် ဆက်လုပ်", "Tiếp tục với Google"],
  "닫기": ["Close", "Tutup", "إغلاق", "閉じる", "关闭", "ပိတ်", "Đóng"],
  "앱 설치 안내 닫기": ["Close install guide", "Tutup panduan pasang", "إغلاق دليل التثبيت", "インストール案内を閉じる", "关闭安装指南", "ထည့်သွင်းရန် လမ်းညွှန် ပိတ်", "Đóng hướng dẫn cài đặt"],

  // 게임 이름 · 난이도 · 게임 화면 라벨
  "한글 타자 배틀": ["Korean Typing Battle", "Battle Mengetik Korea", "معركة الكتابة الكورية", "韓国語タイピングバトル", "韩语打字对决", "ကိုရီးယား စာရိုက်တိုက်ပွဲ", "Đấu đánh máy tiếng Hàn"],
  "문장 배열": ["Sentence Order", "Susun Kalimat", "ترتيب الجملة", "文整序", "句子排序", "ဝါကျစီစဉ်", "Sắp xếp câu"],
  "동사 활용 타이핑": ["Verb Conjugation Typing", "Mengetik Konjugasi", "كتابة تصريف الفعل", "動詞活用タイピング", "动词变形打字", "ကြိယာပုံစံ ရိုက်ခြင်း", "Đánh máy chia động từ"],
  "빈칸 채우기": ["Fill in the Blank", "Isi Rumpang", "إكمال الفراغ", "空欄補充", "填空", "ကွက်လပ် ဖြည့်ခြင်း", "Điền vào chỗ trống"],
  "듣기 객관식": ["Listening Multiple Choice", "Pilihan Ganda Menyimak", "استماع متعدد الخيارات", "聞き取り選択", "听力选择题", "နားထောင် ရွေးချယ်ခြင်း", "Trắc nghiệm nghe"],
  "듣기 받아쓰기": ["Listening Dictation", "Dikte Menyimak", "إملاء استماع", "聞き取り書き取り", "听力听写", "နားထောင် စာရေးချခြင်း", "Nghe chép chính tả"],
  "이미지 클릭": ["Image Click", "Klik Gambar", "النقر على الصورة", "画像クリック", "图片点击", "ပုံနှိပ်ခြင်း", "Nhấn hình ảnh"],
  "한국어 티키타카": ["Korean Tikkitaka", "Tikkitaka Korea", "تيكيتاكا الكورية", "韓国語ティキタカ", "韩语对话接龙", "ကိုရီးယား တီကီတာကာ", "Tikkitaka tiếng Hàn"],
  "영어 타자 배틀": ["English Typing Battle", "Battle Mengetik Inggris", "معركة الكتابة الإنجليزية", "英語タイピングバトル", "英语打字对决", "အင်္ဂလိပ် စာရိုက်တိုက်ပွဲ", "Đấu đánh máy tiếng Anh"],
  "난이도 선택": ["Choose difficulty", "Pilih tingkat", "اختر المستوى", "難易度を選択", "选择难度", "အခက်အခဲ ရွေးပါ", "Chọn độ khó"],
  "8종 게임": ["8 Games", "8 Game", "8 ألعاب", "8種ゲーム", "8 种游戏", "ဂိမ်း ၈ မျိုး", "8 trò chơi"],
  "예선 5종": ["Qualifier 5", "Kualifikasi 5", "تصفيات 5", "予選5種", "预赛 5 项", "အရည်အချင်းစစ် ၅", "Vòng loại 5"],
  "정확도 우선": ["accuracy first", "akurasi utama", "الدقة أولًا", "正確さ優先", "准确率优先", "တိကျမှု ဦးစား", "ưu tiên chính xác"],
  "SPEED · 정확도 우선": ["SPEED · accuracy first", "SPEED · akurasi utama", "SPEED · الدقة أولًا", "SPEED · 正確さ優先", "SPEED · 准确率优先", "SPEED · တိကျမှု ဦးစား", "SPEED · ưu tiên chính xác"],
  "정답을 확인한 뒤에 보여 드립니다": ["Shown after you check the answer", "Ditampilkan setelah jawaban", "تظهر بعد التحقق من الإجابة", "答え合わせの後に表示します", "核对答案后显示", "အဖြေစစ်ပြီးမှ ပြပါမည်", "Hiện sau khi kiểm tra đáp án"],
  "예선": ["Qualifier", "Kualifikasi", "التصفيات", "予選", "预赛", "အရည်အချင်းစစ်", "Vòng loại"],
  "결승": ["Final", "Final", "النهائي", "決勝", "决赛", "ဗိုလ်လုပွဲ", "Chung kết"],
  "32강 조별리그": ["Round of 32 · Groups", "32 Besar · Grup", "دور الـ32 · مجموعات", "32強グループリーグ", "32 强小组赛", "၃၂ ဦး အဖွဲ့လိုက်", "Vòng 32 · bảng"],
  "16강": ["Round of 16", "16 Besar", "دور الـ16", "16強", "16 强", "၁၆ ဦး", "Vòng 16"],
  "8강": ["Quarterfinal", "Perempat final", "ربع النهائي", "準々決勝", "8 强", "၈ ဦး", "Tứ kết"],
  "4강": ["Semifinal", "Semifinal", "نصف النهائي", "準決勝", "4 强", "၄ ဦး", "Bán kết"],
  // 2026-12-25 (추가 지시): 마이페이지 다음 게임 대기 카운트다운·새로고침 안내
  "남은 시간": ["Time left", "Waktu tersisa", "الوقت المتبقي", "残り時間", "剩余时间", "ကျန်အချိန်", "Thời gian còn lại"],
  "다음 게임": ["Next game", "Pertandingan berikutnya", "المباراة التالية", "次の試合", "下一场比赛", "နောက်ဂိမ်း", "Trận tiếp theo"],
  "게임 시간이 되면 새로고침 후 [게임 참여] 버튼을 눌러 주세요!": ["When it's game time, refresh and tap the [Join Game] button!", "Saat waktu permainan tiba, muat ulang lalu tekan tombol [Ikut Bermain]!", "عندما يحين وقت اللعبة، حدّث الصفحة ثم اضغط زر [انضم إلى اللعبة]!", "試合時間になったら更新して［ゲーム参加］ボタンを押してください！", "到比赛时间后请刷新并点击［参加游戏］按钮！", "ဂိမ်းအချိန်ရောက်လျှင် ပြန်လည်စတင်ပြီး [ဂိမ်းပါဝင်ရန်] ခလုတ်ကို နှိပ်ပါ။", "Khi đến giờ thi, hãy làm mới rồi nhấn nút [Tham gia trận]!"],
  "🎮 게임 참여 →": ["🎮 Join Game →", "🎮 Ikut Bermain →", "🎮 انضم إلى اللعبة →", "🎮 ゲーム参加 →", "🎮 参加游戏 →", "🎮 ဂိမ်းပါဝင်ရန် →", "🎮 Tham gia trận →"],
  // 2026-12-25 instant_next_round: 라운드 종료 즉시 다음 라운드 오픈 안내
  "곧 바로 시작! 잠시 후 새로고침해 주세요": ["Starting right now! Please refresh in a moment", "Segera dimulai! Muat ulang sebentar lagi", "سيبدأ الآن! يرجى التحديث بعد لحظات", "まもなく開始！少ししてから更新してください", "马上开始！请稍后刷新", "ချက်ချင်းစမည်! ခဏနေရင် ပြန်လည်စတင်ပါ", "Sắp bắt đầu ngay! Hãy làm mới sau giây lát"],
  "곧 시작": ["Starting soon", "Segera mulai", "يبدأ قريبًا", "まもなく開始", "马上开始", "မကြာမီ စမည်", "Sắp bắt đầu"],
  "초급 · TOPIK I": ["Beginner · TOPIK I", "Pemula · TOPIK I", "مبتدئ · TOPIK I", "初級 · TOPIK I", "初级 · TOPIK I", "အခြေခံ · TOPIK I", "Sơ cấp · TOPIK I"],
  "중급 · TOPIK II": ["Intermediate · TOPIK II", "Menengah · TOPIK II", "متوسط · TOPIK II", "中級 · TOPIK II", "中级 · TOPIK II", "အလယ်အလတ် · TOPIK II", "Trung cấp · TOPIK II"],
  "고급 · TOPIK II": ["Advanced · TOPIK II", "Mahir · TOPIK II", "متقدم · TOPIK II", "上級 · TOPIK II", "高级 · TOPIK II", "အဆင့်မြင့် · TOPIK II", "Cao cấp · TOPIK II"],
  "혼자서도 실전처럼 · 단판 / 5게임 릴레이 · 초급·중급·고급 봇": ["Play like the real thing · single / 5-game relay · beginner to advanced bots", "Seperti pertandingan asli · tunggal / estafet 5 babak · bot semua level", "كالمباراة الحقيقية · مفردة / تتابع 5 جولات · روبوتات لكل مستوى", "実戦のように · 単発／5番勝負リレー · 初級〜上級ボット", "如同实战 · 单场 / 五局接力 · 各级机器人", "တကယ့်ပွဲကဲ့သို့ · တစ်ပွဲ / ၅ ပွဲတွဲ · အဆင့်အားလုံး ဘော့", "Như thi đấu thật · một ván / tiếp sức 5 ván · bot mọi cấp"],
  "속도와 정확도로 승부": ["Win with speed and accuracy", "Menang dengan kecepatan dan akurasi", "افز بالإتقان والسرعة", "速さと正確さで勝負", "速度与准确率致胜", "အမြန်နှင့် တိကျမှုဖြင့် အနိုင်", "Thắng bằng tốc độ và chính xác"],
  "제시된 문장을 입력하고 Enter(또는 제출 버튼)로 채점하세요. 띄어쓰기만 원문과 정확히 같으면 정답입니다. 마침표·문장부호는 없어도 됩니다.": ["Type the sentence and press Enter (or Submit) to score. Spaces must match the original exactly — periods and punctuation are optional.", "Ketik kalimat lalu tekan Enter (atau Kirim) untuk menilai. Spasi harus sama persis dengan aslinya — titik dan tanda baca boleh dihilangkan.", "اكتب الجملة واضغط Enter (أو إرسال) للتقييم. يجب أن تتطابق المسافات مع النص الأصلي تمامًا — النقاط وعلامات الترقيم اختيارية.", "文を入力して Enter（または送信）で採点します。分かち書き（スペース）だけ原文と完全に一致すれば正解です。ピリオドなどの句読点は省略できます。", "输入句子后按 Enter（或提交）评分。只要空格与原文完全一致就算答对，句号等标点可以省略。", "ဝါကျကို ရိုက်ပြီး Enter (သို့) တင်သွင်းဖြင့် အမှတ်ပေးသည်။ စာလုံးကြား နေရာလွတ်သာ မူရင်းနှင့် တိကျစွာ တူညီလျှင် အဖြေမှန်ဖြစ်သည်။ အစက်နှင့် သတ်ပုံသင်္ကေတများ မထည့်လည်း ရသည်။", "Chỉ cần dấu cách khớp chính xác với câu gốc là được tính đúng — dấu chấm và dấu câu có thể bỏ qua."],
  "제시된 문장을 입력하고 Enter(또는 제출 버튼)로 채점하세요. 띄어쓰기도 원문과 정확히 같아야 정답입니다.": ["Type the sentence and press Enter (or Submit) to score. Spaces must match the original exactly to be graded correct.", "Ketik kalimat lalu tekan Enter (atau Kirim) untuk menilai. Spasi harus sama persis dengan aslinya agar dianggap benar.", "اكتب الجملة واضغط Enter (أو إرسال) للتقييم. يجب أن تتطابق المسافات مع النص الأصلي تمامًا لتُحتسب الإجابة صحيحة.", "文を入力して Enter（または送信）で採点します。分かち書き（スペース）も原文と完全に一致しなければ正解になりません。", "输入句子后按 Enter（或提交）评分。空格也必须和原文完全一致才算答对。", "ဝါကျကို ရိုက်ပြီး Enter (သို့) တင်သွင်း ဖြင့် အမှတ်ပေးသည်။ စာလုံးကြား နေရာလွတ်ကိုလည်း မူရင်းနှင့် တိကျစွာ တူညီရမည်။", "Nhập câu rồi nhấn Enter (hoặc Gửi) để chấm. Dấu cách cũng phải khớp chính xác với câu gốc mới được tính là đúng."],
  "어순을 직접 조립": ["Build the word order", "Susun urutan kata", "رتّب الكلمات بنفسك", "語順を組み立てる", "自己组装语序", "စကားလုံး အစီအစဉ် တည်ဆောက်", "Tự ghép trật tự từ"],
  "흩어진 한국어 단어 칩을 올바른 순서로 탭해 완벽한 문장을 만드세요.": ["Tap the scattered Korean word chips in the right order to complete the sentence.", "Ketuk chip kata Korea yang tersebar dengan urutan benar untuk melengkapi kalimat.", "اضغط رقائق الكلمات الكورية المبعثرة بالترتيب الصحيح لإكمال الجملة.", "散らばった韓国語の単語チップを正しい順にタップして文を完成させましょう。", "按正确顺序点击散落的韩语单词卡片，组成完整句子。", "ကွဲပြားနေသော ကိုရီးယားစကားလုံးကတ်များကို အစဉ်လိုက် နှိပ်ပြီး ဝါကျဖြည့်ပါ။", "Chạm các thẻ từ tiếng Hàn theo đúng thứ tự để hoàn thành câu."],
  "시제·높임·부정 활용": ["Tense, honorifics & negation", "Kala, hormat & negasi", "الزمن والاحترام والنفي", "時制・敬語・否定の活用", "时态、敬语与否定活用", "ကာလ · ရိုသေမှု · ငြင်းပယ်မှု", "Chia thì, kính ngữ & phủ định"],
  "동사와 조건(시제·높임·부정)을 보고 알맞게 활용한 형태를 직접 입력하세요.": ["Read the verb and the condition (tense, honorific, negative) and type the correct conjugated form.", "Baca kata kerja dan kondisinya (kala, hormat, negasi) lalu ketik bentuk konjugasinya.", "اقرأ الفعل والشرط (الزمن، الاحترام، النفي) واكتب الصيغة الصحيحة.", "動詞と条件（時制・敬語・否定）を見て、正しい活用形を入力してください。", "看清动词与条件（时态、敬语、否定），输入正确的活用形式。", "ကြိယာနှင့် အခြေအနေ (ကာလ၊ ရိုသေမှု၊ ငြင်းပယ်မှု) ကို ကြည့်ပြီး မှန်ကန်သော ပုံစံကို ရိုက်ပါ။", "Đọc động từ và điều kiện (thì, kính ngữ, phủ định) rồi nhập dạng chia đúng."],
  "문장 속 빈칸 완성": ["Complete the blank", "Lengkapi rumpang", "أكمل الفراغ", "空欄を完成", "完成填空", "ကွက်လပ် ဖြည့်ပါ", "Hoàn thành chỗ trống"],
  "문장의 빈칸에 들어갈 가장 알맞은 표현을 네 개의 보기에서 고르세요.": ["Choose the best expression for the blank from four options.", "Pilih ungkapan paling tepat untuk rumpang dari empat pilihan.", "اختر التعبير الأنسب للفراغ من أربعة خيارات.", "空欄に入る最も適切な表現を4つの選択肢から選んでください。", "从四个选项中选出最适合填入空格的表达。", "ကွက်လပ်အတွက် အကောင်းဆုံး အသုံးအနှုန်းကို ရွေးချယ်စရာ လေးခုမှ ရွေးပါ။", "Chọn cách diễn đạt phù hợp nhất cho chỗ trống trong bốn lựa chọn."],
  "귀로 듣고 골라내기": ["Listen and choose", "Dengar dan pilih", "اسمع واختر", "聞いて選ぶ", "听后选择", "နားထောင်ပြီး ရွေး", "Nghe và chọn"],
  "한국어 문장을 듣고, 실제로 들은 문장과 일치하는 보기를 고르세요. 다시 듣기가 가능합니다.": ["Listen to the Korean sentence and pick the option that matches what you heard. You can replay it.", "Dengarkan kalimat Korea lalu pilih opsi yang sesuai dengan yang didengar. Bisa diulang.", "استمع إلى الجملة الكورية واختر الخيار المطابق لما سمعته. يمكن الإعادة.", "韓国語の文を聞いて、実際に聞こえた文と一致する選択肢を選んでください。もう一度聞けます。", "听韩语句子，选择与所听内容一致的选项。可以重听。", "ကိုရီးယားဝါကျကို နားထောင်ပြီး ကြားသည့်အတိုင်း ကိုက်ညီသော ရွေးချယ်စရာကို ရွေးပါ။ ပြန်နားထောင်နိုင်သည်။", "Nghe câu tiếng Hàn và chọn phương án khớp với điều bạn nghe. Có thể nghe lại."],
  "듣고 그대로 받아쓰기": ["Dictate what you hear", "Dikte yang didengar", "اكتب ما تسمعه", "聞いたまま書き取る", "听写", "ကြားသည့်အတိုင်း ရေးပါ", "Nghe và chép lại"],
  "들려주는 한국어 문장을 그대로 입력하세요. 띄어쓰기와 문장부호는 채점에서 제외됩니다.": ["Type the Korean sentence exactly as you hear it. Spacing and punctuation are not scored.", "Ketik kalimat Korea persis seperti yang didengar. Spasi dan tanda baca tidak dinilai.", "اكتب الجملة الكورية كما تسمعها. المسافات وعلامات الترقيم لا تُحتسب.", "聞こえた韓国語の文をそのまま入力してください。空白と句読点は採点に含まれません。", "请原样输入听到的韩语句子。空格和标点不计分。", "ကြားရသော ကိုရီးယားဝါကျကို တိတိကျကျ ရိုက်ပါ။ ကွက်လပ်နှင့် သင်္ကေတများ အမှတ်မပါပါ။", "Nhập đúng câu tiếng Hàn bạn nghe. Khoảng trắng và dấu câu không tính điểm."],
  "보고 고르는 단어": ["Match the picture", "Cocokkan gambar", "طابق الصورة", "絵と単語を合わせる", "看图选词", "ပုံနှင့် ကိုက်ညီအောင် ရွေး", "Ghép hình với từ"],
  "그림 카드와 한국어 단어를 서로 맞춰 보세요. 단어를 보고 그림을, 그림을 보고 단어를 고릅니다.": ["Match picture cards with Korean words. See a word and pick the picture, or see a picture and pick the word.", "Cocokkan kartu gambar dengan kata Korea. Lihat kata lalu pilih gambar, atau sebaliknya.", "طابق بطاقات الصور مع الكلمات الكورية. شاهد الكلمة واختر الصورة أو العكس.", "絵カードと韓国語の単語を合わせましょう。単語を見て絵を、絵を見て単語を選びます。", "将图片卡片与韩语单词配对。看单词选图片，或看图片选单词。", "ပုံကတ်များနှင့် ကိုရီးယားစကားလုံးများကို တွဲပါ။ စကားလုံးကြည့်ပြီး ပုံရွေး၊ ပုံကြည့်ပြီး စကားလုံးရွေးပါ။", "Ghép thẻ hình với từ tiếng Hàn. Nhìn từ chọn hình hoặc nhìn hình chọn từ."],
  "상황에 맞는 대화 선택": ["Pick the natural reply", "Pilih balasan alami", "اختر الرد الطبيعي", "自然な返答を選ぶ", "选择自然的回答", "သဘာဝကျသော အဖြေ ရွေး", "Chọn câu trả lời tự nhiên"],
  "실전 상황에서 가장 자연스러운 한국어 응답을 골라 대화를 이어가세요.": ["Choose the most natural Korean reply to keep the conversation going.", "Pilih balasan Korea paling alami untuk melanjutkan percakapan.", "اختر الرد الكوري الأكثر طبيعية لمواصلة المحادثة.", "実際の場面で最も自然な韓国語の返答を選んで会話を続けましょう。", "选择最自然的韩语回答，继续对话。", "တကယ့်အခြေအနေတွင် အသဘာဝဆုံး ကိုရီးယားအဖြေကို ရွေးပြီး စကားပြောကို ဆက်ပါ။", "Chọn câu trả lời tiếng Hàn tự nhiên nhất để tiếp tục hội thoại."],
  // 방 제목 추천 템플릿 · 남은 홈·배틀 안내 문단 (v28)
  "초보 환영": ["Welcome Beginners", "Pemula dipersilakan", "نرحب بالمبتدئين", "初心者歓迎", "新手欢迎", "အခြေခံသမားများ ကြိုဆိုပါသည်", "Chào mừng người mới"],
  "같이 연습해요": ["Let's practice together", "Ayo latihan bersama", "هيا نتدرب معًا", "一緒に練習しよう", "一起练习吧", "အတူတူ လေ့ကျင့်ကြရအောင်", "Cùng luyện tập nhé"],
  "진검승부 한판!": ["Serious match!", "Pertandingan serius!", "مباراة حقيقية!", "真剣勝負！", "来场真正的对决！", "အစစ်အမှန် တိုက်ပွဲတစ်ပွဲ!", "Một trận đấu thật sự!"],
  "TOPIK 준비방": ["TOPIK Prep Room", "Ruang Persiapan TOPIK", "غرفة التحضير لاختبار TOPIK", "TOPIK対策部屋", "TOPIK 备考房", "TOPIK ပြင်ဆင်ရေးအခန်း", "Phòng luyện thi TOPIK"],
  "스피드 대결": ["Speed Match", "Duel Kecepatan", "مبارزة السرعة", "スピード対決", "速度对决", "အမြန်နှုန်း တိုက်ပွဲ", "Đấu tốc độ"],
  "친선 매치": ["Friendly Match", "Pertandingan Persahabatan", "مباراة ودية", "親善マッチ", "友谊赛", "ခင်မင်ရင်းနှီးပွဲ", "Trận giao hữu"],
  "듣기·읽기·쓰기·말하기 4개 영역, 8개 종목. 솔로 연습부터 예선 5종 연속, 1:1·2:2·3:3 매치룸까지 이어집니다.": ["Four skills — listening, reading, writing, speaking — across 8 events. From solo practice to the 5-event qualifier and 1v1, 2v2 and 3v3 match rooms.", "Empat keterampilan — menyimak, membaca, menulis, berbicara — dalam 8 cabang. Dari latihan solo, kualifikasi 5 cabang, hingga ruang pertandingan 1v1, 2v2, dan 3v3.", "أربع مهارات — الاستماع والقراءة والكتابة والتحدث — في 8 أحداث. من التدريب الفردي إلى التصفيات الخمس المتتالية وغرف المباريات 1ض1 و2ض2 و3ض3.", "聞く・読む・書く・話す4分野、8種目。ソロ練習から予選5種連続、1対1・2対2・3対3のマッチルームまで。", "听、读、写、说四大领域，8 个项目。从单人练习到预赛 5 项连战、1:1·2:2·3:3 对战房。", "နားထောင်ခြင်း·ဖတ်ခြင်း·ရေးခြင်း·ပြောခြင်း ကျွမ်းကျင်မှု ၄ မျိုး၊ ပွဲစဉ် ၈ မျိုး။ တစ်ကိုယ်တော်လေ့ကျင့်မှုမှ အရည်အချင်းစစ် ၅ မျိုး ဆက်တိုက်၊ 1:1·2:2·3:3 ပြိုင်ပွဲခန်းများအထိ ဆက်လက်ကျင်းပသည်။", "Bốn kỹ năng — nghe, đọc, viết, nói — với 8 nội dung. Từ luyện tập cá nhân đến vòng loại 5 nội dung và phòng đấu 1v1, 2v2, 3v3."],
  "타자·문장 배열·빈칸·동사 활용·듣기·받아쓰기·이미지·티키타카 8종을 영어 문항으로 겨룹니다. 듣기와 받아쓰기는 en-US 음성으로 출제됩니다.": ["8 English events — typing, sentence order, fill-in-the-blank, verb forms, listening, dictation, image match and Tikkitaka. Listening and dictation use en-US audio.", "8 cabang bahasa Inggris — mengetik, susun kalimat, isi rumpang, konjugasi kata kerja, menyimak, dikte, cocokkan gambar, dan Tikkitaka. Menyimak dan dikte memakai audio en-US.", "ثمانية أحداث بالإنجليزية — الكتابة على لوحة المفاتيح وترتيب الجمل وملء الفراغ وتصريف الأفعال والاستماع والإملاء ومطابقة الصور وتيكيتاكا. تُطرح أسئلة الاستماع والإملاء بصوت en-US.", "タイピング・文整序・空欄補充・動詞活用・聞き取り・書き取り・画像・ティキタカの8種目を英語問題で競います。聞き取りと書き取りは en-US 音声で出題されます。", "打字、句子排序、填空、动词变形、听力、听写、图片、对话接龙 8 个项目，以英语题目对决。听力和听写使用 en-US 语音出题。", "စာရိုက်ခြင်း·ဝါကျစီစဉ်ခြင်း·ကွက်လပ်ဖြည့်ခြင်း·ကြိယာပုံစံ·နားထောင်ခြင်း·နားထောင် စာရေးချခြင်း·ပုံနှိပ်ခြင်း·တီကီတာကာ ပွဲစဉ် ၈ မျိုးကို အင်္ဂလိပ်မေးခွန်းများဖြင့် ယှဉ်ပြိုင်သည်။ နားထောင်ခြင်းနှင့် စာရေးချခြင်းကို en-US အသံဖြင့် မေးသည်။", "8 nội dung tiếng Anh — đánh máy, sắp xếp câu, điền trống, chia động từ, nghe, chép chính tả, ghép hình và Tikkitaka. Phần nghe và chép chính tả dùng âm thanh en-US."],
  "예선 → TOP100 → TOP32 → 32강 조별리그 → 16강 → 8강 → 4강 → 결승. 승자는 다음 라운드로 자동 진출합니다.": ["Qualifier → TOP100 → TOP32 → group stage of 32 → round of 16 → quarterfinal → semifinal → final. Winners advance automatically.", "Kualifikasi → TOP100 → TOP32 → fase grup 32 → 16 besar → perempat final → semifinal → final. Pemenang lolos otomatis.", "التصفيات → أفضل 100 → أفضل 32 → دور المجموعات لدور الـ32 → دور الـ16 → ربع النهائي → نصف النهائي → النهائي. يتأهل الفائز تلقائيًا إلى الجولة التالية.", "予選 → TOP100 → TOP32 → 32強グループリーグ → 16強 → 準々決勝 → 準決勝 → 決勝。勝者は自動で次のラウンドへ進みます。", "预赛 → TOP100 → TOP32 → 32 强小组赛 → 16 强 → 8 强 → 4 强 → 决赛。胜者自动晋级下一轮。", "အရည်အချင်းစစ် → TOP100 → TOP32 → ၃၂ ဦး အဖွဲ့လိုက် → ၁၆ ဦး → ၈ ဦး → ၄ ဦး → ဗိုလ်လုပွဲ။ အနိုင်ရသူသည် နောက်အလှည့်သို့ အလိုအလျောက် တက်သည်။", "Vòng loại → TOP100 → TOP32 → vòng bảng 32 → vòng 16 → tứ kết → bán kết → chung kết. Đội thắng tự động vào vòng sau."],
  "참가 신청 → 예선 → TOP100 → TOP32 → 조별리그 → 16강 → 결승. 각 단계는 이전 단계가 확정되어야 열립니다.": ["Sign-up → qualifier → TOP100 → TOP32 → group stage → round of 16 → final. Each stage opens once the previous one is confirmed.", "Pendaftaran → kualifikasi → TOP100 → TOP32 → fase grup → 16 besar → final. Tiap tahap terbuka setelah tahap sebelumnya dikonfirmasi.", "التسجيل → التصفيات → أفضل 100 → أفضل 32 → دور المجموعات → دور الـ16 → النهائي. لا تُفتح أي مرحلة إلا بعد تأكيد المرحلة السابقة.", "参加申込 → 予選 → TOP100 → TOP32 → グループリーグ → 16強 → 決勝。各ステージは前のステージが確定してから開きます。", "报名 → 预赛 → TOP100 → TOP32 → 小组赛 → 16 强 → 决赛。每个阶段需上一阶段确定后开启。", "စာရင်းသွင်းခြင်း → အရည်အချင်းစစ် → TOP100 → TOP32 → အဖွဲ့လိုက် → ၁၆ ဦး → ဗိုလ်လုပွဲ။ အဆင့်တစ်ခုစီကို ယခင်အဆင့် အတည်ဖြစ်မှ ဖွင့်သည်။", "Đăng ký → vòng loại → TOP100 → TOP32 → vòng bảng → vòng 16 → chung kết. Mỗi vòng mở khi vòng trước đã xác nhận."],
  "1v1 · 2v2 · 3v3 중 인원을 고르고 방 코드를 공유하세요. 6자리 코드만 있으면 바로 입장.": ["Pick a team size among 1v1, 2v2 and 3v3 and share the room code. A 6-digit code is all you need to join.", "Pilih jumlah pemain 1v1, 2v2, atau 3v3 lalu bagikan kode ruang. Cukup kode 6 digit untuk masuk.", "اختر عدد اللاعبين 1ض1 · 2ض2 · 3ض3 وشارك رمز الغرفة. يكفي رمز من 6 أرقام للدخول مباشرة.", "1対1・2対2・3対3から人数を選び、ルームコードを共有しましょう。6桁のコードだけで入室できます。", "从 1v1、2v2、3v3 中选择人数并分享房间代码。只需 6 位代码即可加入。", "1v1 · 2v2 · 3v3 မှ လူဦးရေကို ရွေးပြီး အခန်းကုဒ်ကို မျှဝေပါ။ ဂဏန်း ၆ လုံးပါ ကုဒ်ရှိရင် ချက်ချင်းဝင်နိုင်သည်။", "Chọn số người 1v1, 2v2, 3v3 rồi chia sẻ mã phòng. Chỉ cần mã 6 chữ số là vào được."],
  "라운드마다 기록된 점수·정확도·콤보가 팀 총점으로 즉시 누적됩니다.": ["Scores, accuracy and combos from every round add straight to the team total.", "Skor, akurasi, dan kombo tiap ronde langsung menambah total tim.", "تُضاف النقاط والدقة والكومبو المسجلة في كل جولة فورًا إلى إجمالي الفريق.", "各ラウンドのスコア・正確率・コンボがチーム合計にすぐ積み上がります。", "每回合的得分、准确率和连击都会即时累计到团队总分。", "အလှည့်တစ်ခုစီ၏ အမှတ်·တိကျမှု·ကွန်ဘိုကို အသင်းစုစုပေါင်းသို့ ချက်ချင်း ပေါင်းထည့်သည်။", "Điểm, độ chính xác và chuỗi thắng của mỗi vòng được cộng ngay vào tổng đội."],
  "경기가 끝나면 승자가 다음 매치 슬롯으로 자동 진출하고, 양 팀이 준비되면 다음 방이 열립니다.": ["When a match ends the winner advances to the next slot automatically, and the next room opens once both teams are ready.", "Saat pertandingan selesai, pemenang otomatis maju ke slot berikutnya, dan ruang berikutnya terbuka begitu kedua tim siap.", "عند انتهاء المباراة يتأهل الفائز تلقائيًا إلى خانة المباراة التالية، وتُفتح الغرفة التالية عندما يكون الفريقان جاهزين.", "試合が終わると勝者が次のスロットへ自動進出し、両チームが準備できれば次のルームが開きます。", "比赛结束后，胜者自动晋级到下一场次，双方准备好后下一个房间开启。", "ပွဲပြီးဆုံးလျှင် အနိုင်ရသူသည် နောက်ပွဲနေရာသို့ အလိုအလျောက် တက်ပြီး အသင်းနှစ်သင်း အသင့်ဖြစ်လျှင် နောက်အခန်း ဖွင့်သည်။", "Khi trận kết thúc, đội thắng tự động vào lượt tiếp theo và phòng kế tiếp mở khi cả hai đội sẵn sàng."],
  "호스트라면 8팀 데모 브래킷을 열어 자동 진행을 바로 확인해 보세요.": ["Hosts can open the 8-team demo bracket to see automatic progression right away.", "Tuan rumah bisa membuka bagan demo 8 tim untuk langsung melihat alur otomatis.", "إن كنت مضيفًا، افتح جدول البطولة التجريبي لثمانية فرق وشاهد التقدم التلقائي فورًا.", "ホストは8チームのデモブラケットを開いて自動進行をすぐ確認できます。", "主持人可打开 8 队演示赛程，立刻查看自动晋级效果。", "အိမ်ရှင်ဖြစ်လျှင် အသင်း ၈ သင်း သရုပ်ပြဇယားကို ဖွင့်ပြီး အလိုအလျောက် တက်နေမှုကို ချက်ချင်း စစ်ကြည့်ပါ။", "Chủ phòng có thể mở sơ đồ demo 8 đội để xem ngay quá trình tự động."],
  "여덟 종목 중 다섯 개를 골라 순서대로 이어 붙여 팀 총점을 겨루는 정규 리그 방식.": ["A league format where you pick five of the eight events and play them in order for a team total.", "Format liga: pilih lima dari delapan cabang lalu mainkan berurutan untuk total tim.", "نظام دوري: تختار خمسة من الأحداث الثمانية وتلعبها بالترتيب لتنافس على إجمالي الفريق.", "8種目から5つを選び、順番に続けてチーム合計を競うリーグ方式。", "从 8 个项目中选 5 个按顺序进行，比拼团队总分的联赛方式。", "ပွဲစဉ် ၈ မျိုးမှ ၅ မျိုးကို ရွေးပြီး အစဉ်လိုက် ဆက်ကစားကာ အသင်းစုစုပေါင်းကို ယှဉ်သော လိဂ်ပုံစံ။", "Thể thức giải đấu: chọn 5 trong 8 nội dung, chơi theo thứ tự và tính tổng điểm đội."],
  "한국어·영어 매치룸을 한 곳에서 확인합니다. 방을 만들면 6자리 코드가 발급되고, 코드를 공유해 팀원을 모을 수 있습니다.": ["Korean and English match rooms in one place. Creating a room issues a 6-digit code you can share to gather your team.", "Ruang pertandingan Korea dan Inggris di satu tempat. Membuat ruang memberi kode 6 digit yang bisa dibagikan untuk mengumpulkan tim.", "غرف مباريات الكورية والإنجليزية في مكان واحد. إنشاء غرفة يصدر رمزًا من 6 أرقام يمكنك مشاركته لجمع فريقك.", "韓国語・英語のマッチルームを一か所で確認できます。ルームを作ると6桁のコードが発行され、共有してチームを集められます。", "在一处查看韩语·英语对战房。创建房间即发放 6 位代码，分享即可召集队友。", "ကိုရီးယားနှင့် အင်္ဂလိပ် ပြိုင်ပွဲခန်းများကို တစ်နေရာတည်းတွင် ကြည့်နိုင်သည်။ အခန်းဖွင့်လျှင် ဂဏန်း ၆ လုံးပါ ကုဒ် ထုတ်ပေးပြီး ကုဒ်ကို မျှဝေ၍ အဖွဲ့ဝင်များ စုနိုင်သည်။", "Phòng đấu tiếng Hàn và tiếng Anh ở cùng một nơi. Tạo phòng sẽ cấp mã 6 chữ số để chia sẻ và quy tụ đồng đội."],
  "새 방과 인원 수가 새로고침 없이 갱신됩니다.": ["New rooms and player counts update without refreshing.", "Ruang baru dan jumlah pemain diperbarui tanpa muat ulang.", "تُحدَّث الغرف الجديدة وعدد اللاعبين دون تحديث الصفحة.", "新しいルームと人数は更新なしで反映されます。", "新房间和人数无需刷新即可更新。", "အခန်းအသစ်နှင့် လူဦးရေကို ပြန်မဖွင့်ဘဲ အပ်ဒိတ်ဖြစ်သည်။", "Phòng mới và số người được cập nhật mà không cần tải lại."],
  "대본은 정답을 확인한 뒤에 보여 드립니다.": ["The script appears after you check the answer.", "Transkrip ditampilkan setelah Anda memeriksa jawaban.", "يظهر النص بعد التحقق من الإجابة.", "台本は答え合わせの後に表示されます。", "原文在核对答案后显示。", "စာသားကို အဖြေစစ်ပြီးမှ ပြပါမည်။", "Bản thoại hiện ra sau khi bạn kiểm tra đáp án."],
  "실제 시험지처럼 유형 배지 + 지문·대화문 + 4지선다(①②③④)로 풉니다. 어휘·문법 · 순서 배열 · 내용 일치 · 중심 생각 · 듣기(🔊 다시 듣기) · 정답 1개당 10점 · 10문제 100점 만점": ["Solved like the real test: type badge + passage or dialogue + four choices (①②③④). Vocabulary·grammar · sentence order · matching content · main idea · listening (🔊 replay) · 10 points per correct answer · 10 questions, 100 points.", "Dikerjakan seperti ujian asli: lencana tipe + teks atau dialog + 4 pilihan (①②③④). Kosakata·tata bahasa · urutan kalimat · kesesuaian isi · gagasan utama · menyimak (🔊 ulangi) · 10 poin per jawaban benar · 10 soal, 100 poin.", "يُحل كورقة الاختبار الحقيقية: شارة النوع + نص أو حوار + أربعة خيارات (①②③④). المفردات·القواعد · ترتيب الجمل · مطابقة المحتوى · الفكرة الرئيسية · الاستماع (🔊 إعادة) · 10 نقاط لكل إجابة صحيحة · 10 أسئلة، 100 نقطة.", "本番の試験紙のように【類型バッジ】＋本文・会話文＋4択（①②③④）で解きます。語彙・文法 · 文整序 · 内容一致 · 中心思想 · 聞き取り（🔊もう一度） · 正解1問10点 · 10問100点満点", "像真实试卷一样，用【类型标签】+ 文章或对话 + 四选一（①②③④）作答。词汇·语法 · 句子排序 · 内容一致 · 中心思想 · 听力（🔊 重听） · 每题答对 10 分 · 10 题满分 100 分", "စစ်တမ်းစာရွက်ကဲ့သို့ အမျိုးအစားတံဆိပ် + စာပိုဒ်/စကားပြော + ရွေးချယ်စရာ ၄ ခု (①②③④) ဖြင့် ဖြေသည်။ စကားလုံး·သဒ္ဒါ · ဝါကျစီစဉ် · အကြောင်းအရာကိုက်ညီမှု · အဓိကအတွေး · နားထောင်ခြင်း(🔊 ပြန်နားထောင်) · အဖြေမှန် ၁ ခုလျှင် ၁၀ မှတ် · မေးခွန်း ၁၀ ခု မှတ် ၁၀၀", "Làm như đề thi thật: nhãn dạng bài + đoạn văn hoặc hội thoại + 4 lựa chọn (①②③④). Từ vựng·ngữ pháp · sắp xếp câu · khớp nội dung · ý chính · nghe (🔊 nghe lại) · 10 điểm mỗi câu đúng · 10 câu, 100 điểm."],
  "인원과 경기 방식을 고르면 6자리 코드가 발급됩니다.": ["Pick the team size and format and you get a 6-digit code.", "Pilih jumlah pemain dan format, kode 6 digit langsung terbit.", "عند اختيار عدد اللاعبين وطريقة اللعب يصدر رمز من 6 أرقام.", "人数と試合方式を選ぶと6桁のコードが発行されます。", "选择人数和比赛方式后会发放 6 位代码。", "လူဦးရေနှင့် ပွဲပုံစံကို ရွေးလျှင် ဂဏန်း ၆ လုံးပါ ကုဒ် ထုတ်ပေးသည်။", "Chọn số người và thể thức, bạn sẽ nhận mã 6 chữ số."],
  "ENGLISH BATTLE · 영어 문제로 진행됩니다.": ["ENGLISH BATTLE · played with English questions.", "ENGLISH BATTLE · dimainkan dengan soal bahasa Inggris.", "ENGLISH BATTLE · تُلعب بالأسئلة الإنجليزية.", "ENGLISH BATTLE · 英語の問題で進行します。", "ENGLISH BATTLE · 以英语题目进行。", "ENGLISH BATTLE · အင်္ဂလိပ်မေးခွန်းများဖြင့် ကစားသည်။", "ENGLISH BATTLE · thi bằng câu hỏi tiếng Anh."],
  "8개 종목 중 5개를 골라 5라운드 누적 점수로 승부합니다.": ["Pick 5 of the 8 events and win on cumulative score over 5 rounds.", "Pilih 5 dari 8 cabang, menang lewat total skor 5 ronde.", "تختار 5 من 8 أحداث وتتنافس على مجموع النقاط في 5 جولات.", "8種目から5つを選び、5ラウンドの累積スコアで競います。", "从 8 个项目中选 5 个，以 5 回合累计得分决胜负。", "ပွဲစဉ် ၈ မျိုးမှ ၅ မျိုး ရွေးပြီး အလှည့် ၅ ခု စုစုပေါင်းအမှတ်ဖြင့် ယှဉ်သည်။", "Chọn 5 trong 8 nội dung, thắng bằng tổng điểm 5 vòng."],
  "한 종목을 골라 단판으로 팀 총점을 겨룹니다.": ["Pick one event and compete for the team total in a single match.", "Pilih satu cabang, satu babak, adu total skor tim.", "تختار حدثًا واحدًا وتتنافس على إجمالي الفريق في مباراة واحدة.", "1種目を選んで単発でチーム合計を競います。", "选择一个项目，单场比拼团队总分。", "ပွဲစဉ်တစ်မျိုး ရွေးပြီး တစ်ပွဲတည်းဖြင့် အသင်းစုစုပေါင်းကို ယှဉ်သည်။", "Chọn một nội dung và thi một ván tính tổng điểm đội."],
  "선택한 난이도의 문항으로 라운드가 출제됩니다.": ["Rounds use questions from the level you choose.", "Ronde memakai soal dari tingkat yang dipilih.", "تُطرح الجولات بأسئلة المستوى الذي تختاره.", "選んだ難易度の問題でラウンドが出題されます。", "以所选难度的题目出题。", "ရွေးထားသော အခက်အခဲအဆင့်၏ မေးခွန်းများဖြင့် အလှည့်ကို ထုတ်သည်။", "Vòng đấu dùng câu hỏi ở độ khó bạn chọn."],
  "선택한 종목 하나로 단판 승부를 진행합니다.": ["A single match on the one event you choose.", "Satu babak pada cabang yang dipilih.", "مباراة واحدة على الحدث الذي تختاره.", "選んだ1種目で単発勝負を行います。", "以选定的一个项目进行单场对决。", "ရွေးထားသော ပွဲစဉ်တစ်မျိုးဖြင့် တစ်ပွဲတည်း ယှဉ်သည်။", "Thi một ván với nội dung bạn chọn."],
  "룸 열기": ["Open room", "Buka ruang", "فتح الغرفة", "ルームを開く", "开房", "အခန်းဖွင့်ရန်", "Mở phòng"],
  "빠른 방 제목": ["Quick titles", "Judul cepat", "عناوين سريعة", "クイックタイトル", "快速标题", "ခေါင်းစဉ်မြန်များ", "Tiêu đề nhanh"],
  "단판 승부": ["Single match", "Satu babak", "مباراة واحدة", "単発勝負", "单场对决", "တစ်ပွဲတည်း", "Một ván"],
  "고른 난이도의 문항으로 진행되고, 봇은 그 난이도만큼 빠르고 정확하게 풉니다.": ["Questions come from the level you pick, and the bot answers as fast and accurately as that level.", "Soal sesuai tingkat yang dipilih, dan bot menjawab secepat dan setepat tingkat itu.", "الأسئلة من المستوى الذي تختاره، ويجيب الروبوت بسرعة ودقة ذلك المستوى.", "選んだ難易度の問題で進行し、ボットはその難易度の速さと正確さで解きます。", "以所选难度的题目进行，机器人按该难度的速度与准确率作答。", "ရွေးထားသော အခက်အခဲအဆင့်၏ မေးခွန်းများဖြင့် ကစားပြီး ဘော့သည် ထိုအဆင့်အတိုင်း မြန်မြန်တိကျစွာ ဖြေသည်။", "Câu hỏi theo độ khó bạn chọn, bot trả lời nhanh và chính xác đúng mức đó."],
  "아직 영어 배틀 기록이 없습니다. 종목을 골라 첫 라운드를 시작해 보세요.": ["No English Battle records yet. Pick an event and play your first round.", "Belum ada catatan Battle Inggris. Pilih cabang dan mulai ronde pertama.", "لا سجلات لمعركة الإنجليزية بعد. اختر حدثًا وابدأ جولتك الأولى.", "まだ英語バトルの記録がありません。種目を選んで最初のラウンドを始めましょう。", "暂无英语对决记录，选择项目开始第一局吧。", "အင်္ဂလိပ်တိုက်ပွဲ မှတ်တမ်း မရှိသေးပါ။ ပွဲစဉ်ရွေးပြီး ပထမအလှည့် စတင်ပါ။", "Chưa có kết quả đấu tiếng Anh. Chọn nội dung và bắt đầu ván đầu tiên."],
  "영어 배틀 대회": ["English Battle Cup", "Turnamen Battle Inggris", "بطولة الإنجليزية", "英語バトル大会", "英语对决大赛", "အင်္ဂလိပ်တိုက်ပွဲ ပြိုင်ပွဲ", "Giải đấu tiếng Anh"],
  "4·8·16팀 브래킷으로 진행되며, 모든 매치룸은 영어 문항으로 열립니다. 참가는 관리자가 대회를 개최하면 1라운드 룸 코드를 받아 입장하는 방식입니다. 대회 목록에서 브래킷과 열린 룸을 확인하세요.": ["Runs on 4, 8 and 16-team brackets, and every match room uses English questions. When an admin opens a tournament, you join with the round-1 room code. Check the bracket and open rooms in the tournament list.", "Berjalan dengan bagan 4, 8, dan 16 tim, dan semua ruang pertandingan memakai soal bahasa Inggris. Saat admin membuka turnamen, Anda masuk dengan kode ruang babak 1. Lihat bagan dan ruang terbuka di daftar turnamen.", "يُجرى بجداول 4 و8 و16 فريقًا، وكل غرف المباريات بالأسئلة الإنجليزية. عند إقامة البطولة من المشرف تدخل برمز غرفة الجولة الأولى. تحقق من الجدول والغرف المفتوحة في قائمة البطولات.", "4・8・16チームのブラケットで行われ、すべてのマッチルームは英語問題で開きます。参加は管理者が大会を開催すると1ラウンドのルームコードを受け取って入室する方式です。大会一覧でブラケットと開いているルームを確認してください。", "以 4·8·16 支队伍的赛程进行，所有对战房都使用英语题目。管理员开设赛事后，凭第 1 轮房间代码入场。请在赛事列表中查看赛程与已开放的房间。", "အသင်း ၄·၈·၁၆ သင်း ဇယားဖြင့် ကျင်းပပြီး ပြိုင်ပွဲခန်းအားလုံးကို အင်္ဂလိပ်မေးခွန်းများဖြင့် ဖွင့်သည်။ စီမံခန့်ခွဲသူ ပြိုင်ပွဲဖွင့်လျှင် ပထမအလှည့် အခန်းကုဒ်ဖြင့် ဝင်သည်။ ပြိုင်ပွဲစာရင်းတွင် ဇယားနှင့် ဖွင့်ထားသော အခန်းများကို ကြည့်ပါ။", "Thi đấu theo sơ đồ 4, 8, 16 đội và mọi phòng đấu đều dùng câu hỏi tiếng Anh. Khi quản trị viên mở giải, bạn vào bằng mã phòng vòng 1. Xem sơ đồ và phòng đang mở trong danh sách giải đấu."],
  "전체 대회 보기": ["View all tournaments", "Lihat semua turnamen", "عرض كل البطولات", "大会をすべて見る", "查看全部赛事", "ပြိုင်ပွဲအားလုံး ကြည့်ရန်", "Xem tất cả giải đấu"],
  "영어 매치룸 입장": ["Enter English match rooms", "Masuk ruang pertandingan Inggris", "دخول غرف المباراة الإنجليزية", "英語マッチルームへ", "进入英语对战房", "အင်္ဂလိပ် ပြိုင်ပွဲခန်း ဝင်ရန်", "Vào phòng đấu tiếng Anh"],
  "대회 목록을 불러오는 중…": ["Loading tournaments…", "Memuat daftar turnamen…", "جارٍ تحميل قائمة البطولات…", "大会一覧を読み込み中…", "正在加载赛事列表…", "ပြိုင်ပွဲစာရင်း ဖွင့်နေသည်…", "Đang tải danh sách giải đấu…"],
  "아직 열린 영어 배틀 대회가 없습니다.": ["No English Battle tournaments are open yet.", "Belum ada turnamen Battle Inggris yang terbuka.", "لا بطولات إنجليزية مفتوحة حتى الآن.", "開かれている英語バトル大会はまだありません。", "暂无开放的英语对决大赛。", "ဖွင့်ထားသော အင်္ဂလိပ်တိုက်ပွဲ ပြိုင်ပွဲမရှိသေးပါ။", "Chưa có giải đấu tiếng Anh nào đang mở."],
  "관리자 모드 → 대회 관리에서 언어를 영어로 선택해 개최할 수 있습니다.": ["Open one from Admin Mode → Tournaments with the language set to English.", "Buka dari Mode Admin → Turnamen dengan bahasa Inggris dipilih.", "يمكنك إقامتها من وضع المشرف → إدارة البطولات باختيار اللغة الإنجليزية.", "管理者モード → 大会管理で言語を英語に選んで開催できます。", "可在管理员模式 → 赛事管理中选择英语语言开设。", "စီမံခန့်ခွဲသူမုဒ် → ပြိုင်ပွဲ စီမံခန့်ခွဲမှုတွင် ဘာသာစကားကို အင်္ဂလိပ်အဖြစ် ရွေးပြီး ဖွင့်နိုင်သည်။", "Có thể mở từ Chế độ quản trị → Giải đấu với ngôn ngữ là tiếng Anh."],
  // 📞 하단 푸터 — 문의 연락처·브랜드 (모든 화면 공통 · AppShell)
  "문의 전화": ["Contact phone", "Telepon kontak", "هاتف الاستفسار", "お問い合わせ電話", "咨询电话", "ဆက်သွယ်ရန် ဖုန်း", "Điện thoại liên hệ"],
  "문의 메일": ["Contact email", "Email kontak", "بريد الاستفسار", "お問い合わせメール", "咨询邮箱", "ဆက်သွယ်ရန် အီးမေးလ်", "Email liên hệ"],
  "배움누리 · 코리언클릭 국제교육원": ["BaeumNuri · KoreanClick International Education Center", "BaeumNuri · KoreanClick International Education Center", "BaeumNuri · KoreanClick International Education Center", "BaeumNuri · KoreanClick International Education Center", "BaeumNuri · KoreanClick International Education Center", "BaeumNuri · KoreanClick International Education Center", "BaeumNuri · KoreanClick International Education Center"],
};

const LANG_STORAGE_KEY = "bl_lang";
const LANG_FONT_STYLE_ID = "bl-i18n-fonts";
let currentLang = "ko";
let engineStarted = false;
const langListeners = new Set();
const textOrig = new WeakMap();
const attrOrig = new WeakMap();

function normalizeLang(value) {
  if (!value) return "ko";
  if (value === "ko") return "ko";
  return LANG_ORDER.indexOf(value) >= 0 ? value : "ko";
}

// 사용자가 언어 선택기에서 직접 고른 언어(localStorage.bl_lang). 자동 선택값은 여기에 저장하지 않는다.
function storedLang() {
  if (typeof window === "undefined") return null;
  try {
    const value = window.localStorage.getItem(LANG_STORAGE_KEY);
    if (!value) return null;
    return value === "ko" || LANG_ORDER.indexOf(value) >= 0 ? value : null;
  } catch {
    return null;
  }
}

// 방문자 브라우저 언어(navigator.languages → navigator.language)를 앱 8개 언어에 맞춘다.
// 예: my-MM → my, zh-CN → zh, id-ID → id, de-DE → en(지원하지 않으면 영어).
export function detectBrowserLang() {
  if (typeof navigator === "undefined") return "en";
  const tags = [];
  const list = navigator.languages;
  if (list && list.length) tags.push(...list);
  if (navigator.language) tags.push(navigator.language);
  for (let i = 0; i < tags.length; i += 1) {
    const tag = String(tags[i] || "").toLowerCase();
    if (!tag) continue;
    const base = tag.split(/[-_]/)[0];
    // 인도네시아어는 예전 태그(in-ID)도 같은 언어로 본다. 미얀마어는 my-MM 그대로 my.
    const code = base === "in" ? "id" : base;
    if (code === "ko" || LANG_ORDER.indexOf(code) >= 0) return code;
  }
  return "en";
}

// 이번 방문에 실제로 쓸 언어: 저장된 사용자 선택 > 브라우저 언어 자동 선택.
// 서버 렌더(SEO 기본값)는 ko 그대로 두고, 클라이언트 마운트 뒤 startI18n이 이 값으로 바꾼다.
export function resolveLang() {
  if (typeof window === "undefined") return "ko";
  return storedLang() || detectBrowserLang();
}

export function getLang() {
  if (typeof window === "undefined") return "ko";
  // 사용자가 고른 값은 첫 렌더부터 그대로 쓴다(기존 동작).
  const saved = storedLang();
  if (saved) return saved;
  // 자동 선택값은 아직 정해지기 전(마운트 전)에는 SSR 기본값 ko를 돌려줘 하이드레이션이 어긋나지 않게 한다.
  return currentLang;
}

// 현재 UI 언어에 맞는 날짜·숫자 로케일 (영어 화면에서 "12. 11. 오전" 이 나오지 않게)
export function localeOf(code = getLang()) {
  const map = {
    ko: "ko-KR", en: "en-US", id: "id-ID", ar: "ar-EG",
    ja: "ja-JP", zh: "zh-CN", my: "my-MM", vi: "vi-VN",
  };
  return map[normalizeLang(code)] || "en-US";
}

export function langLabel(code) {
  const found = LANGS.find((item) => item.code === code);
  return found ? found.label : "한국어";
}

// 방 만들기 모달의 빠른 추천 방 제목 6개 (다른 언어 화면에서도 같은 문구로 보인다)
export const ROOM_TITLE_PRESETS = [
  "초보 환영",
  "같이 연습해요",
  "진검승부 한판!",
  "TOPIK 준비방",
  "스피드 대결",
  "친선 매치",
];

// 숫자가 들어가는 라벨은 패턴으로 바꾼다. (예: 5문항으로 진행, 36문제 수록)
// 사람이 쓴 패턴(src/lib/i18n-ui.js)이 먼저 걸리도록 앞에 붙인다.
const PATTERNS = [
  ...UI_PATTERNS,
  [/^(\d+)문항으로 진행$/, ["{n} questions", "{n} soal", "{n} أسئلة", "{n}問で進行", "{n} 题", "မေးခွန်း {n} ခု", "{n} câu"]],
  [/^(\d+)문제 수록$/, ["{n} questions", "{n} soal", "{n} أسئلة", "{n}問収録", "{n} 题", "မေးခွန်း {n} ခု", "{n} câu"]],
  [/^(\d+)회 기록$/, ["{n} runs", "{n} kali", "{n} سجل", "{n}回", "{n} 次记录", "{n} ကြိမ်", "{n} lần"]],
  [/^(\d+)명 참가$/, ["{n} joined", "{n} pemain", "{n} لاعبين", "{n}人参加", "{n} 人参加", "{n} ဦး", "{n} người"]],
  [/^(\d+)초$/, ["{n}s", "{n}s", "{n} ث", "{n}秒", "{n} 秒", "{n} စက္ကန့်", "{n} giây"]],
  [/^([0-9]+)초 라운드$/, ["{n}s round", "{n}d", "{n} ثانية", "{n}秒ラウンド", "{n} 秒回合", "{n} စက္ကန့်", "{n} giây"]],
  [/^(\d+)문항$/, ["{n} questions", "{n} soal", "{n} أسئلة", "{n}問", "{n} 题", "မေးခွန်း {n} ခု", "{n} câu"]],
  [/^게임당 (\d+)문제$/, ["{n} questions per game", "{n} soal per game", "{n} أسئلة لكل لعبة", "1ゲーム{n}問", "每局 {n} 题", "ကစားပွဲတစ်ခုလျှင် မေးခွန်း {n} ခု", "{n} câu mỗi ván"]],
  [/^총 (\d+)문제$/, ["{n} questions total", "total {n} soal", "{n} سؤالًا إجمالًا", "合計{n}問", "共 {n} 题", "စုစုပေါင်း မေးခွန်း {n} ခု", "tổng {n} câu"]],
  [/^전원 준비 필요 \((\d+)\/(\d+)\)$/, ["All ready ({n}/{n2})", "Semua siap ({n}/{n2})", "الجميع جاهز ({n}/{n2})", "全員準備必要（{n}/{n2}）", "全员准备（{n}/{n2}）", "အားလုံးအသင့် ({n}/{n2})", "Tất cả sẵn sàng ({n}/{n2})"]],
  [/^릴레이 라운드 (\d+) \/ (\d+)$/, ["Relay round {n} / {n2}", "Ronde estafet {n} / {n2}", "جولة التتابع {n} / {n2}", "リレーラウンド {n} / {n2}", "接力回合 {n} / {n2}", "တွဲပွဲ အလှည့် {n} / {n2}", "Vòng tiếp sức {n} / {n2}"]],
  [/^(.+?)의 (1v1|2v2|3v3) 룸$/, ["{n}'s {n2} room", "Ruang {n2} milik {n}", "غرفة {n2} لـ{n}", "{n}の{n2}ルーム", "{n}的 {n2} 房间", "{n}၏ {n2} အခန်း", "Phòng {n2} của {n}"]],
];

// 자동 생성 사전(화면에 실제로 나오는 문장 전체) → 손으로 쓴 사전 순으로 덮어쓴다.
Object.assign(DICT, AUTO_DICT, UI_DICT);
// 영어만 다듬은 문장(UI_EN_ONLY)은 기존 번역의 영어 칸만 바꾼다.
Object.keys(UI_EN_ONLY).forEach((ko) => {
  const en = UI_EN_ONLY[ko];
  const row = DICT[ko];
  if (row) row[0] = en;
  else DICT[ko] = [en, en, en, en, en, en, en];
});
// JSX 줄바꿈·들여쓰기로 공백이 늘어난 문단도 같은 문구로 찾도록 공백을 하나로 접는다.
function squeeze(text) {
  return text.replace(/\s+/g, " ").trim();
}

let NORM_DICT = null;

function dictRow(core) {
  const row = DICT[core];
  if (row) return row;
  if (!NORM_DICT) {
    NORM_DICT = {};
    Object.keys(DICT).forEach((key) => {
      NORM_DICT[squeeze(key)] = DICT[key];
    });
  }
  return NORM_DICT[squeeze(core)] || null;
}

function applyPattern(template, match) {
  return template.replace(/\{n(\d)?\}/g, (all, digit) => match[digit ? Number(digit) : 1] || "");
}


function translateCore(core, lang) {
  const index = LANG_ORDER.indexOf(lang);
  if (index < 0) return null;
  const row = dictRow(core);
  if (row) return row[index] || null;
  for (let i = 0; i < PATTERNS.length; i += 1) {
    const match = core.match(PATTERNS[i][0]);
    if (match) return applyPattern(PATTERNS[i][1][index], match);
  }
  return null;
}
// 코드에서 직접 쓰는 번역 헬퍼 (사전에 없으면 원문 그대로 돌려준다).
export function translateUi(text, lang = getLang()) {
  if (!text) return "";
  const target = normalizeLang(lang);
  if (target === "ko") return text;
  const translated = translateText(text, target);
  return translated === null ? text : translated;
}



// 앞뒤 공백은 그대로 두고 가운데 글자만 번역한다(JSX 줄바꿈 보존).
function translateText(raw, lang) {
  if (!raw || lang === "ko") return null;
  const match = /^(\s*)([\s\S]*?)(\s*)$/.exec(raw);
  const core = match[2];
  if (!core) return null;
  const translated = translateCore(core, lang);
  if (!translated) return null;
  return match[1] + translated + match[3];
}

function parentIsSkipped(element) {
  if (!element || !element.closest) return false;
  return !!element.closest("[data-no-i18n], .notranslate-skip");
}

// 앞 텍스트가 숫자로 끝나면(예: {n}개) 단위 표를 쓴다.
function prevEndsWithDigit(node) {
  let prev = node.previousSibling;
  while (prev && prev.nodeType === 3 && !prev.nodeValue.trim()) prev = prev.previousSibling;
  let text = prev && prev.nodeType === 3 ? prev.nodeValue : "";
  if (!text) {
    const el = node.parentElement && node.parentElement.previousSibling;
    if (el && el.nodeType === 1) text = el.textContent || "";
  }
  return /[\d,.]\s*$/.test(text);
}

function handleTextNode(node, lang) {
  const parent = node.parentElement;
  if (!parent) return;
  const tag = parent.tagName;
  if (tag === "SCRIPT" || tag === "STYLE" || tag === "NOSCRIPT") return;
  if (parentIsSkipped(parent)) return;

  const current = node.nodeValue;
  if (!current) return;
  const record = textOrig.get(node);
  const base = record && current === record.translated ? record.ko : current;
  let translated = null;
  const unitRow = lang !== "ko" ? UNIT_SUFFIX[squeeze(base)] : null;
  if (unitRow && prevEndsWithDigit(node)) {
    const value = unitRow[LANG_ORDER.indexOf(lang)];
    if (value) translated = value;
  }
  if (translated === null) translated = translateText(base, lang);

  if (translated === null) {
    // 번역이 없는 새 글자로 바뀐 경우(문제가 다음 문항으로 넘어간 경우 등)에는
    // 예전 원문(record.ko)으로 되돌리지 않는다 — 되돌리면 직전 문항의 번역이 남아
    // 문제와 보기가 서로 다른 문항으로 섞여 보인다(2026-12-17 수정).
    if (record && current === record.translated && current !== record.ko) node.nodeValue = record.ko;
    if (record) textOrig.delete(node);
    return;
  }
  if (current !== translated) {
    node.nodeValue = translated;
    textOrig.set(node, { ko: base, translated });
  }
  if (lang === "ar") {
    if (!parent.hasAttribute("dir")) {
      parent.setAttribute("dir", "auto");
      parent.setAttribute("data-bl-dir", "1");
    }
  } else if (parent.getAttribute("data-bl-dir") === "1") {
    parent.removeAttribute("dir");
    parent.removeAttribute("data-bl-dir");
  }
}

const TRANSLATED_ATTRS = ["placeholder", "aria-label", "title", "alt"];

function handleAttributes(element, lang) {
  if (!element.getAttribute) return;
  if (parentIsSkipped(element)) return;
  for (let i = 0; i < TRANSLATED_ATTRS.length; i += 1) {
    const name = TRANSLATED_ATTRS[i];
    const value = element.getAttribute(name);
    if (!value) continue;
    let store = attrOrig.get(element);
    if (!store) {
      store = {};
      attrOrig.set(element, store);
    }
    const record = store[name];
    const base = record && value === record.translated ? record.ko : value;
    const translated = translateText(base, lang);
    if (translated === null) {
      if (record && value !== record.ko) element.setAttribute(name, record.ko);
      delete store[name];
      continue;
    }
    if (value !== translated) {
      element.setAttribute(name, translated);
      store[name] = { ko: base, translated };
    }
  }
}

function walk(node, lang) {
  if (!node) return;
  if (node.nodeType === 3) {
    handleTextNode(node, lang);
    return;
  }
  if (node.nodeType !== 1) return;
  handleAttributes(node, lang);
  let child = node.firstChild;
  while (child) {
    walk(child, lang);
    child = child.nextSibling;
  }
}

function ensureFontStyle() {
  if (typeof document === "undefined") return;
  if (document.getElementById(LANG_FONT_STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = LANG_FONT_STYLE_ID;
  style.textContent =
    ':root[data-bl-lang="my"] body, :root[data-bl-lang="my"] button, :root[data-bl-lang="my"] input { font-family: "Noto Sans Myanmar", "Padauk", "Myanmar Text", "Pyidaungsu", system-ui, sans-serif; }' +
    ':root[data-bl-lang="ar"] body, :root[data-bl-lang="ar"] button, :root[data-bl-lang="ar"] input { font-family: "Noto Sans Arabic", "Segoe UI", Tahoma, system-ui, sans-serif; }';
  document.head.appendChild(style);
}

export function applyLang(lang) {
  currentLang = normalizeLang(lang);
  if (typeof document === "undefined") return currentLang;
  const root = document.documentElement;
  root.setAttribute("data-bl-lang", currentLang);
  root.setAttribute("lang", currentLang === "zh" ? "zh-CN" : currentLang);
  ensureFontStyle();
  walk(document.body, currentLang);
  return currentLang;
}

// 처음 한 번만: 저장된 언어로 전체 화면을 번역하고, 새로 그려지는 DOM도 계속 번역한다.
export function startI18n() {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  if (engineStarted) return;
  engineStarted = true;
  // 자동 언어 선택은 여기(마운트 후)에서만 정한다. SSR/첫 클라이언트 렌더는 ko로 같다.
  currentLang = resolveLang();
  applyLang(currentLang);
  // 자동 선택값도 언어 선택기·화면이 바로 따라가도록 알린다.
  notifyLang(currentLang);
  const observer = new MutationObserver((mutations) => {
    if (currentLang === "ko") return;
    for (let i = 0; i < mutations.length; i += 1) {
      const mutation = mutations[i];
      if (mutation.type === "characterData") {
        handleTextNode(mutation.target, currentLang);
        continue;
      }
      const added = mutation.addedNodes;
      for (let j = 0; j < added.length; j += 1) walk(added[j], currentLang);
    }
  });
  observer.observe(document.body, { subtree: true, childList: true, characterData: true });
}

export function setLang(code) {
  const lang = normalizeLang(code);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      /* 저장 실패해도 이번 세션에는 적용한다 */
    }
  }
  applyLang(lang);
  notifyLang(lang);
  return lang;
}

function notifyLang(lang) {
  langListeners.forEach((listener) => {
    try {
      listener(lang);
    } catch {
      /* 리스너 오류는 화면과 무관하다 */
    }
  });
}

export function subscribeLang(listener) {
  langListeners.add(listener);
  return () => {
    langListeners.delete(listener);
  };
}

export function useLang() {
  const [lang, setLangState] = useState(() => getLang());
  useEffect(() => subscribeLang(setLangState), []);
  return [lang, setLang];
}

// ================================================================
// 방 제목 전용 경량 번역 (사전에 없는 유저 자유 입력 제목만)
// ================================================================
const ROOM_TITLE_KEY = "bl-room-title-dict-v1";
const ROOM_TITLE_MAX = 400;

let cache = null;
let pending = null;

function loadCache() {
  if (cache) return cache;
  try {
    cache = JSON.parse(window.localStorage.getItem(ROOM_TITLE_KEY) || "{}") || {};
  } catch {
    cache = {};
  }
  return cache;
}

function saveCache() {
  if (!cache) return;
  try {
    const keys = Object.keys(cache);
    if (keys.length > ROOM_TITLE_MAX) {
      keys.slice(0, keys.length - ROOM_TITLE_MAX).forEach((key) => delete cache[key]);
    }
    window.localStorage.setItem(ROOM_TITLE_KEY, JSON.stringify(cache));
  } catch {
    /* 저장 실패는 화면에 영향을 주지 않는다 */
  }
}

export function cachedRoomTitle(text, lang) {
  if (!text || !lang || lang === "ko") return "";
  return loadCache()[`${lang}::${text}`] || "";
}

export function translateRoomTitle(text, lang) {
  const value = String(text || "").trim();
  if (!value || !lang || lang === "ko") return Promise.resolve(value);

  const key = `${lang}::${value}`;
  const store = loadCache();
  if (store[key]) return Promise.resolve(store[key]);

  pending = pending || new Map();
  if (pending.has(key)) return pending.get(key);

  const url =
    "https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&dt=t" +
    `&tl=${encodeURIComponent(lang)}&q=${encodeURIComponent(value)}`;

  const job = fetch(url)
    .then((response) => (response.ok ? response.json() : null))
    .then((data) => {
      const out = Array.isArray(data?.[0])
        ? data[0]
            .map((part) => (Array.isArray(part) ? part[0] || "" : ""))
            .join("")
            .trim()
        : "";
      if (out) {
        store[key] = out;
        saveCache();
        return out;
      }
      return value;
    })
    .catch(() => value)
    .finally(() => pending.delete(key));

  pending.set(key, job);
  return job;
}