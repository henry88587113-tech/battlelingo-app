// 방·경기 화면의 새 UI 문구 8개 언어 사전 (ko, en, id, ar, ja, zh, my, vi)
// — 기존 자동번역 DOM 엔진과 별개로, 새로 만든 문구는 여기서 직접 7개 언어를 보장한다.

const ORDER = ["ko", "en", "id", "ar", "ja", "zh", "my", "vi"];

const TABLE = {
  "입장하세요!": ["입장하세요!", "Join now!", "Masuk sekarang!", "ادخل الآن!", "入場してください！", "请入场！", "ယခုဝင်ပါ!", "Vào ngay!"],
  "입장 완료 ✓": ["입장 완료 ✓", "Joined ✓", "Sudah masuk ✓", "تم الدخول ✓", "入場済み ✓", "已入场 ✓", "ဝင်ရောက်ပြီး ✓", "Đã vào ✓"],
  "곧 시작! 화면의 초록 버튼을 누르세요": [
    "곧 시작! 화면의 초록 버튼을 누르세요",
    "Starting soon! Tap the green button on screen.",
    "Segera mulai! Tekan tombol hijau di layar.",
    "يبدأ قريبًا! اضغط الزر الأخضر على الشاشة.",
    "まもなく開始！画面の緑のボタンを押してください。",
    "即将开始！请按屏幕上的绿色按钮。",
    "မကြာမီစမည်။ မျက်နှာပြင်ရှိ အစိမ်းရောင်ခလုတ်ကို နှိပ်ပါ။",
    "Sắp bắt đầu! Hãy bấm nút màu xanh trên màn hình.",
  ],
  "경기가 시작되었습니다": ["경기가 시작되었습니다", "The match has started", "Pertandingan telah dimulai", "لقد بدأت المباراة", "試合が始まりました", "比赛已开始", "ပွဲစဉ်စတင်ပြီ", "Trận đấu đã bắt đầu"],
  "곧 경기가 시작됩니다 · 잠시만 기다려 주세요": [
    "곧 경기가 시작됩니다 · 잠시만 기다려 주세요",
    "The match starts soon · Please wait a moment",
    "Pertandingan segera dimulai · Mohon tunggu sebentar",
    "تبدأ المباراة قريبًا · يرجى الانتظار لحظة",
    "まもなく試合が始まります · 少々お待ちください",
    "比赛即将开始 · 请稍候",
    "မကြာမီ ပွဲစဉ်စတင်မည် · ခဏစောင့်ပါ",
    "Trận đấu sắp bắt đầu · Vui lòng chờ chút",
  ],
  "관전 중": ["관전 중", "Spectating", "Menonton", "مشاهدة", "観戦中", "观战中", "ကြည့်ရှုနေသည်", "Đang xem"],
  "준비하기": ["준비하기", "Ready up", "Siap", "استعد", "準備する", "准备", "အသင့်ပြင်ရန်", "Sẵn sàng"],
  "준비 완료 ✓": ["준비 완료 ✓", "Ready ✓", "Siap ✓", "جاهز ✓", "準備完了 ✓", "准备完成 ✓", "အသင့်ဖြစ်ပြီ ✓", "Đã sẵn sàng ✓"],
  "이 방 명단에 없는 이메일이에요!": [
    "이 방 명단에 없는 이메일이에요!",
    "This email is not on this room's roster!",
    "Email ini tidak ada di daftar ruangan ini!",
    "هذا البريد الإلكتروني غير موجود في قائمة هذه الغرفة!",
    "このメールアドレスはこの部屋の名簿にありません！",
    "此邮箱不在该房间的名单中！",
    "ဤအီးမေးလ်သည် ဤအခန်းစာရင်းတွင် မရှိပါ!",
    "Email này không có trong danh sách phòng này!",
  ],
  "현재": ["현재", "Signed in as", "Saat ini", "الحالي", "現在", "当前", "လက်ရှိ", "Hiện tại"],
  "로그아웃 · 계정 바꾸기": [
    "로그아웃 · 계정 바꾸기",
    "Log out · Switch account",
    "Keluar · Ganti akun",
    "تسجيل الخروج · تبديل الحساب",
    "ログアウト · アカウント変更",
    "退出登录 · 更换账号",
    "ထွက်ရန် · အကောင့်ပြောင်းရန်",
    "Đăng xuất · Đổi tài khoản",
  ],
  "이번 판 점수": ["이번 판 점수", "This round", "Babak ini", "هذه الجولة", "このラウンド", "本局得分", "ဤအလှည့်အမှတ်", "Điểm ván này"],
  "팀 합계(누적)": ["팀 합계(누적)", "Team total (cumulative)", "Total tim (kumulatif)", "مجموع الفريق (تراكمي)", "チーム合計（累積）", "团队总分（累计）", "အသင်းစုစုပေါင်း (စုပေါင်း)", "Tổng đội (lũy kế)"],
  "다음 게임 자동 이동 중…": [
    "다음 게임({next}/{total}) 자동 이동 중…",
    "Moving to game {next}/{total} automatically…",
    "Otomatis pindah ke game {next}/{total}…",
    "الانتقال تلقائيًا إلى اللعبة {next}/{total}…",
    "次のゲーム（{next}/{total}）へ自動移動中…",
    "正在自动进入下一局（{next}/{total}）…",
    "နောက်ဂိမ်း ({next}/{total}) သို့ အလိုအလျောက်ရွှေ့နေသည်…",
    "Đang tự động chuyển sang ván {next}/{total}…",
  ],
  "게임 완료 · 상대 대기 중": [
    "{total}게임 완료 · 상대 대기 중",
    "{total} games done · Waiting for the opponent",
    "{total} game selesai · Menunggu lawan",
    "اكتملت {total} ألعاب · بانتظار الخصم",
    "{total}ゲーム完了 · 相手を待っています",
    "{total} 局完成 · 等待对手",
    "ဂိမ်း {total} ခုပြီးစီး · ဆန့်ကျင်ဘက်ကိုစောင့်နေသည်",
    "Xong {total} ván · Đang chờ đối thủ",
  ],
  "결과 집계 중…": ["결과 집계 중…", "Tallying results…", "Menghitung hasil…", "جارٍ احتساب النتائج…", "結果を集計中…", "正在汇总结果…", "ရလဒ်များကို စုစည်းနေသည်…", "Đang tổng hợp kết quả…"],
  "저장이 지연되어 자동으로 다시 전송합니다…": [
    "저장이 지연되어 자동으로 다시 전송합니다…",
    "Saving is delayed — we'll resend automatically…",
    "Penyimpanan tertunda — akan dikirim ulang otomatis…",
    "تأخر الحفظ — سنعيد الإرسال تلقائيًا…",
    "保存が遅れています — 自動的に再送します…",
    "保存延迟 — 将自动重发…",
    "သိမ်းဆည်းမှုနောက်ကျနေသည် — အလိုအလျောက်ပြန်ပို့မည်…",
    "Lưu bị chậm — sẽ tự động gửi lại…",
  ],
  "🏆 승리했어요!": ["🏆 승리했어요!", "🏆 You won!", "🏆 Kamu menang!", "🏆 لقد فزت!", "🏆 勝利しました！", "🏆 你赢了！", "🏆 သင်အောင်ပြီ!", "🏆 Bạn đã thắng!"],
  "🏆 우승!": ["🏆 우승!", "🏆 Champions!", "🏆 Juara!", "🏆 البطل!", "🏆 優勝！", "🏆 冠军！", "🏆 ချန်ပီယံ!", "🏆 Vô địch!"],
  "아쉽게 탈락했어요": ["아쉽게 탈락했어요", "Eliminated this time", "Tersingkir kali ini", "تم الإقصاء هذه المرة", "残念ながら敗退しました", "很遗憾被淘汰了", "ဤတစ်ကြိမ် ထွက်ခဲ့ရသည်", "Lần này bạn đã bị loại"],
  "🤝 무승부입니다": ["🤝 무승부입니다", "🤝 It's a draw", "🤝 Hasilnya seri", "🤝 إنها تعادل", "🤝 引き分けです", "🤝 平局", "🤝 သရေကျသည်", "🤝 Hòa"],
  "다음 라운드 가기 →": ["다음 라운드 가기 →", "Next round →", "Babak berikutnya →", "الجولة التالية ←", "次のラウンドへ →", "前往下一轮 →", "နောက်အလှည့်သို့ →", "Vào vòng tiếp →"],
  "관전하기": ["관전하기", "Watch", "Tonton", "مشاهدة", "観戦する", "观战", "ကြည့်ရန်", "Xem"],
  "결과 공유": ["결과 공유", "Share result", "Bagikan hasil", "مشاركة النتيجة", "結果を共有", "分享结果", "ရလဒ်မျှဝေရန်", "Chia sẻ kết quả"],
  "결과 문구가 복사되었어요!": ["결과 문구가 복사되었어요!", "Result copied!", "Hasil disalin!", "تم نسخ النتيجة!", "結果をコピーしました！", "结果已复制！", "ရလဒ်ကူးယူပြီး!", "Đã sao chép kết quả!"],
  "결과를 공유하지 못했어요.": ["결과를 공유하지 못했어요.", "Could not share the result.", "Gagal membagikan hasil.", "تعذر مشاركة النتيجة.", "結果を共有できませんでした。", "无法分享结果。", "ရလဒ်မျှဝေ၍မရပါ။", "Không thể chia sẻ kết quả."],
  "축하합니다! 이번 경기의 승자는 당신입니다.": [
    "축하합니다! 이번 경기의 승자는 당신입니다.",
    "Congratulations! You are the winner of this match.",
    "Selamat! Kamu pemenang pertandingan ini.",
    "تهانينا! أنت الفائز بهذه المباراة.",
    "おめでとうございます！この試合の勝者はあなたです。",
    "恭喜！你是本场胜者。",
    "ဂုဏ်ယူပါတယ်! ဤပွဲ၏အောင်သူသည် သင်ဖြစ်သည်။",
    "Chúc mừng! Bạn là người thắng trận này.",
  ],
  "대회 우승을 축하해요!": ["대회 우승을 축하해요!", "Congratulations on winning the tournament!", "Selamat menjuarai turnamen!", "تهانينا على الفوز بالبطولة!", "大会優勝おめでとうございます！", "祝贺你夺得冠军！", "ပြိုင်ပွဲချန်ပီယံဖြစ်သည့်အတွက် ဂုဏ်ယူပါသည်!", "Chúc mừng vô địch giải đấu!"],
  "양 팀이 같은 성적을 냈습니다.": ["양 팀이 같은 성적을 냈습니다.", "Both teams finished level.", "Kedua tim finis imbang.", "تعادلت الفريقان.", "両チームは同成績でした。", "两队成绩相同。", "နှစ်သင်းလုံး တူညီစွာပြီးစီးသည်။", "Hai đội có thành tích ngang nhau."],
  "다음 경기에서 만나요!": ["다음 경기에서 만나요!", "See you in the next match!", "Sampai jumpa di pertandingan berikutnya!", "نراك في المباراة القادمة!", "次の試合で会いましょう！", "下场比赛见！", "နောက်ပွဲစဉ်တွင် တွေ့ကြမည်!", "Hẹn gặp lại ở trận sau!"],
  "다음 라운드 상대가 정해지면 이 버튼으로 이동해요.": [
    "다음 라운드 상대가 정해지면 이 버튼으로 이동해요.",
    "When your next-round opponent is decided, this button takes you there.",
    "Saat lawan babak berikutnya ditentukan, tombol ini membawamu ke sana.",
    "عند تحديد خصم الجولة التالية، ينقلك هذا الزر إليه.",
    "次のラウンドの相手が決まると、このボタンで移動できます。",
    "下一轮对手确定后，按此按钮即可前往。",
    "နောက်အလှည့် ဆန့်ကျင်ဘက်ကို သတ်မှတ်ပြီးလျှင် ဤခလုတ်ဖြင့် သွားပါ။",
    "Khi đối thủ vòng sau được xác định, nút này sẽ đưa bạn tới đó.",
  ],
  "대회 페이지 보기": ["대회 페이지 보기", "View tournament", "Lihat turnamen", "عرض البطولة", "大会ページを見る", "查看赛事页", "ပြိုင်ပွဲစာမျက်နှာကြည့်ရန်", "Xem trang giải đấu"],
  "안내": ["안내", "Guide", "Panduan", "إرشاد", "案内", "说明", "လမ်းညွှန်", "Hướng dẫn"],
  "아래 버튼을 누르세요": ["아래 버튼을 누르세요", "Tap the button below", "Tekan tombol di bawah", "اضغط الزر أدناه", "下のボタンを押してください", "请按下方按钮", "အောက်ရှိခလုတ်ကို နှိပ်ပါ", "Hãy bấm nút bên dưới"],
};

const langKey = (lang) => {
  const code = String(lang || "ko").trim().toLowerCase().split(/[-_]/)[0];
  return ORDER.includes(code) ? code : "ko";
};

export function roomText(lang, key, vars = null) {
  const idx = ORDER.indexOf(langKey(lang));
  const row = TABLE[key];
  let text = row ? row[idx] || row[1] || key : key;
  if (vars) {
    text = text.replace(/\{(\w+)\}/g, (_, name) => (vars[name] == null ? "" : String(vars[name])));
  }
  return text;
}

export function hasRoomText(key) {
  return Boolean(TABLE[key]);
}

// 라운드 이름(DB 의 round_label: "결승"·"4강"·"16강" …)을 UI 언어로 바꿔 준다.
const ROUND_EN = {
  "결승": "Final",
  "준결승": "Semifinal",
  "4강": "Semifinal",
  "8강": "Quarterfinal",
  "16강": "Round of 16",
  "32강": "Round of 32",
  "64강": "Round of 64",
  "3·4위전": "Third-place match",
  "예선": "Qualifier",
  "조별리그": "Group stage",
  "TOP100": "Top 100",
  "TOP32": "Top 32",
};

export function roomRoundLabel(lang, label) {
  const code = langKey(lang);
  const text = String(label || "");
  if (code === "ko") return text;
  return ROUND_EN[text] || text;
}
