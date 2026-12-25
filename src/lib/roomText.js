// 방·경기 화면의 새 UI 문구 8개 언어 사전 (ko, en, id, ar, ja, zh, my, vi)
// — 기존 자동번역 DOM 엔진과 별개로, 새로 만든 문구는 여기서 직접 7개 언어를 보장한다.

const ORDER = ["ko", "en", "id", "ar", "ja", "zh", "my", "vi"];

const TABLE = {
  "연결 불안정 — 자동 재연결 중...": [
    "연결 불안정 — 자동 재연결 중...",
    "Connection unstable — reconnecting automatically…",
    "Koneksi tidak stabil — menyambung ulang otomatis…",
    "الاتصال غير مستقر — إعادة الاتصال تلقائيًا…",
    "接続が不安定です — 自動的に再接続中…",
    "连接不稳定 — 正在自动重连…",
    "ချိတ်ဆက်မှု မတည်ငြိမ်ပါ — အလိုအလျောက် ပြန်ချိတ်ဆက်နေသည်…",
    "Kết nối không ổn định — đang tự động kết nối lại…",
  ],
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
  "준비 완료": ["준비 완료", "Ready", "Siap", "جاهز", "準備完了", "准备完成", "အသင့်ဖြစ်ပြီ", "Đã sẵn sàng"],
  "준비 완료 ✓": ["준비 완료 ✓", "Ready ✓", "Siap ✓", "جاهز ✓", "準備完了 ✓", "准备完成 ✓", "အသင့်ဖြစ်ပြီ ✓", "Đã sẵn sàng ✓"],
  "상대 준비 중… 모두 준비되면 자동으로 시작됩니다": [
    "상대 준비 중… 모두 준비되면 자동으로 시작됩니다",
    "Waiting for the other players… the match starts automatically when everyone is ready",
    "Menunggu pemain lain… pertandingan dimulai otomatis saat semua siap",
    "في انتظار اللاعبين الآخرين… تبدأ المباراة تلقائيًا عندما يكون الجميع مستعدين",
    "相手の準備を待っています… 全員が準備できると自動的に始まります",
    "等待其他选手准备… 全员准备后自动开始",
    "အခြားကစားသမားများ အသင့်ဖြစ်ရန် စောင့်နေသည်… အားလုံးအသင့်ဖြစ်ပါက အလိုအလျောက်စမည်",
    "Đang chờ đối thủ chuẩn bị… trận đấu sẽ tự động bắt đầu khi mọi người sẵn sàng",
  ],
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
  "{name}님이 입장했습니다.": ["{name}님이 입장했습니다.", "{name} joined.", "{name} bergabung.", "انضم {name}.", "{name}さんが入場しました。", "{name} 已入场。", "{name} ဝင်ရောက်ခဲ့သည်။", "{name} đã vào."],
  "{side} 소속": ["{side} 소속", "{side} side", "Sisi {side}", "فريق {side}", "{side} チーム", "{side} 队", "{side} အသင်း", "Đội {side}"],
  "{present}/{required} 입장": ["{present}/{required} 입장", "{present}/{required} joined", "{present}/{required} bergabung", "{present}/{required} انضم", "{present}/{required} 入場", "{present}/{required} 已入场", "{present}/{required} ဝင်ပြီး", "{present}/{required} đã vào"],
  "선수 입장 대기": ["선수 입장 대기", "Waiting for player", "Menunggu pemain", "في انتظار اللاعب", "選手入場待ち", "等待选手入场", "ကစားသမားကို စောင့်နေသည်", "Đang chờ người chơi"],
  "GAME {n}/{total} 완료 · 다음 게임 시작": ["GAME {n}/{total} 완료 · 다음 게임 시작", "Game {n}/{total} done · next game starts", "Game {n}/{total} selesai · game berikutnya dimulai", "انتهت اللعبة {n}/{total} · تبدأ اللعبة التالية", "GAME {n}/{total} 完了 · 次のゲーム開始", "GAME {n}/{total} 完成 · 下一游戏开始", "GAME {n}/{total} ပြီး · နောက်ဂိမ်းစမည်", "Game {n}/{total} xong · trận sau bắt đầu"],
  "GAME {n}/{total} 완료 · 바로 다음 게임으로 이동합니다.": ["GAME {n}/{total} 완료 · 바로 다음 게임으로 이동합니다.", "Game {n}/{total} done · moving to the next game now.", "Game {n}/{total} selesai · langsung ke game berikutnya.", "انتهت اللعبة {n}/{total} · ننتقل الآن إلى اللعبة التالية.", "GAME {n}/{total} 完了 · すぐに次のゲームへ移ります。", "GAME {n}/{total} 完成 · 马上进入下一游戏。", "GAME {n}/{total} ပြီး · ချက်ချင်း နောက်ဂိမ်းသို့ သွားမည်။", "Game {n}/{total} xong · chuyển ngay sang trận tiếp theo."],
  "{total}게임 완료 · 상대 팀을 기다립니다": ["{total}게임 완료 · 상대 팀을 기다립니다", "All {total} games done · waiting for the other team", "{total} game selesai · menunggu tim lawan", "انتهت {total} ألعاب · في انتظار الفريق الآخر", "{total}ゲーム完了 · 相手チームを待っています", "{total} 场完成 · 等待对方队伍", "{total} ဂိမ်းပြီး · ပြိုင်ဘက်အသင်းကို စောင့်နေသည်", "Xong {total} trận · đang chờ đội bạn"],
  "{total}게임을 모두 마쳤습니다. 상대 팀이 끝나면 마감됩니다.": ["{total}게임을 모두 마쳤습니다. 상대 팀이 끝나면 마감됩니다.", "You finished all {total} games. The match closes when the other team finishes.", "Anda menyelesaikan semua {total} game. Pertandingan ditutup saat tim lawan selesai.", "أكملت جميع الألعاب ({total}). تُغلق المباراة عندما ينتهي الفريق الآخر.", "{total}ゲームをすべて終えました。相手チームが終わると締め切られます。", "你已完成全部 {total} 场。对方队伍完成后比赛结束。", "ဂိမ်း {total} ခုလုံး ပြီးပါပြီ။ ပြိုင်ဘက်အသင်းပြီးလျှင် ပိတ်မည်။", "Bạn đã hoàn thành cả {total} trận. Trận sẽ đóng khi đội bạn hoàn thành."],
  "경기가 종료되었습니다.": ["경기가 종료되었습니다.", "The match has ended.", "Pertandingan telah berakhir.", "انتهت المباراة.", "試合が終了しました。", "比赛已结束。", "ပွဲစဉ် ပြီးဆုံးပါပြီ။", "Trận đấu đã kết thúc."],
  "지연 제출 점수가 반영되었습니다.": ["지연 제출 점수가 반영되었습니다.", "Your delayed score has been applied.", "Skor tertunda Anda telah diterapkan.", "تم تطبيق نتيجتك المتأخرة.", "遅れて届いたスコアが反映されました。", "延迟提交的得分已计入。", "နောက်ကျတင်သွင်းသောအမှတ်ကို ထည့်သွင်းပြီးပါပြီ။", "Điểm nộp muộn của bạn đã được tính."],
  "{n}초 타임어택 · 답한 만큼 점수": ["{n}초 타임어택 · 답한 만큼 점수", "{n}s time attack · +10 for each answer", "Serangan waktu {n} dtk · +10 per jawaban", "تحدي {n} ثانية · +10 لكل إجابة", "{n}秒タイムアタック · 答えた分だけ得点", "{n} 秒限时 · 答对多少得多少分", "{n} စက္ကန့် အချိန်တိုစမ်းသပ် · ဖြေသလောက် အမှတ်", "Thử thách {n} giây · đúng câu nào được điểm câu đó"],
  "다른 선수 제출을 기다리는 중입니다 ({progress})": ["다른 선수 제출을 기다리는 중입니다 ({progress})", "Waiting for other players to submit ({progress})", "Menunggu pemain lain mengumpulkan ({progress})", "في انتظار تسليم اللاعبين الآخرين ({progress})", "他の選手の提出を待っています ({progress})", "正在等待其他选手提交（{progress}）", "အခြားကစားသမားများ တင်သွင်းရန် စောင့်နေသည် ({progress})", "Đang chờ người chơi khác nộp bài ({progress})"],
  "경기가 종료되었습니다. 승자가 다음 라운드로 자동 진출합니다.": ["경기가 종료되었습니다. 승자가 다음 라운드로 자동 진출합니다.", "The match has ended. The winner advances to the next round automatically.", "Pertandingan berakhir. Pemenang otomatis maju ke babak berikutnya.", "انتهت المباراة. يتأهل الفائز تلقائيًا إلى الدور التالي.", "試合が終了しました。勝者は自動的に次のラウンドへ進みます。", "比赛已结束。胜者自动晋级下一轮。", "ပွဲစဉ် ပြီးဆုံးပါပြီ။ အနိုင်ရသူ နောက်အဆင့်သို့ အလိုအလျောက် တက်မည်။", "Trận đấu đã kết thúc. Đội thắng tự động vào vòng sau."],
  "60초 마감 · 그 시점 점수로 경기가 종료되었습니다.": ["60초 마감 · 그 시점 점수로 경기가 종료되었습니다.", "60-second cutoff · the match ended with the score at that moment.", "Batas 60 detik · pertandingan berakhir dengan skor saat itu.", "انتهاء 60 ثانية · انتهت المباراة بالنتيجة عند تلك اللحظة.", "60秒締切 · その時点のスコアで試合終了となりました。", "60 秒截止 · 按当时比分结束比赛。", "60 စက္ကန့် ကုန်ဆုံး · ထိုအချိန်ရမှတ်ဖြင့် ပွဲပြီးဆုံးသည်။", "Hết 60 giây · trận đấu kết thúc với tỷ số tại thời điểm đó."],
  "음성 입력·복사 붙여넣기는 대회에서 금지됩니다. 직접 타이핑해 주세요!": [
    "음성 입력·복사 붙여넣기는 대회에서 금지됩니다. 직접 타이핑해 주세요!",
    "Voice input and copy-paste are not allowed in the tournament. Please type it yourself!",
    "Input suara dan tempel-salin tidak diizinkan dalam turnamen. Silakan ketik sendiri!",
    "يُمنع الإدخال الصوتي والنسخ واللصق في البطولة. يُرجى الكتابة يدويًا!",
    "音声入力・コピー＆ペーストは大会では禁止されています。ご自分で入力してください！",
    "比赛中禁止使用语音输入和复制粘贴。请自己打字！",
    "ပြိုင်ပွဲတွင် အသံဖြင့်ထည့်သွင်းခြင်းနှင့် ကူးယူ–ကပ်ခြင်းကို တားမြစ်ထားသည်။ ကိုယ်တိုင် ရိုက်ထည့်ပါ။",
    "Nhập bằng giọng nói và sao chép–dán bị cấm trong giải đấu. Hãy tự gõ!",
  ],
  "띄어쓰기도 확인해 보세요!": [
    "띄어쓰기도 확인해 보세요!",
    "Check the spacing too!",
    "Periksa juga spasinya!",
    "تحقق من المسافات أيضًا!",
    "分かち書き（スペース）も確認してみてください！",
    "也请检查一下空格！",
    "စာလုံးကြား နေရာလွတ်ကိုလည်း စစ်ကြည့်ပါ။",
    "Hãy kiểm tra cả dấu cách nữa nhé!",
  ],
  "{n}초 남았습니다 · 곧 다음 게임으로 이동합니다": [
    "{n}초 남았습니다 · 곧 다음 게임으로 이동합니다",
    "{n} seconds left · moving to the next game soon",
    "Tersisa {n} detik · segera pindah ke game berikutnya",
    "متبقٍ {n} ثانية · سننتقل إلى اللعبة التالية قريبًا",
    "残り{n}秒 · まもなく次のゲームへ移動します",
    "还剩 {n} 秒 · 即将进入下一游戏",
    "{n} စက္ကန့် ကျန်သည် · မကြာမီ နောက်ဂိမ်းသို့ ပြောင်းမည်",
    "Còn {n} giây · sắp chuyển sang trận tiếp theo",
  ],
  "띄어쓰기도 원문과 정확히 같아야 정답입니다.": [
    "띄어쓰기도 원문과 정확히 같아야 정답입니다.",
    "Spacing must match the original exactly to be graded correct.",
    "Spasi harus sama persis dengan aslinya agar dianggap benar.",
    "يجب أن تتطابق المسافات مع النص الأصلي تمامًا لتُحتسب الإجابة صحيحة.",
    "分かち書きも原文と完全に一致しなければ正解になりません。",
    "空格也必须和原文完全一致才算答对。",
    "စာလုံးကြား နေရာလွတ်ကိုလည်း မူရင်းနှင့် တိကျစွာ တူညီရမည်။",
    "Dấu cách cũng phải khớp chính xác với câu gốc mới được tính là đúng.",
  ],
  // 2026-12-25 (N8): 마침표까지 원문과 정확히 같아야 정답 — 문장부호 안내를 분명히 적는다.
  "띄어쓰기와 문장부호(.)까지 원문과 정확히 같아야 정답입니다.": [
    "띄어쓰기와 문장부호(.)까지 원문과 정확히 같아야 정답입니다.",
    "Spaces and punctuation (.) must match the original exactly to be graded correct.",
    "Spasi dan tanda baca (.) harus sama persis dengan aslinya agar dianggap benar.",
    "يجب أن تتطابق المسافات وعلامات الترقيم (.) مع النص الأصلي تمامًا لتُحتسب الإجابة صحيحة.",
    "分かち書きと句読点（.）も原文と完全に一致しなければ正解になりません。",
    "空格和标点（.）也必须和原文完全一致才算答对。",
    "စာလုံးကြား နေရာလွတ်နှင့် သင်္ကေတ (.) လည်း မူရင်းနှင့် တိကျစွာ တူညီရမည်။",
    "Dấu cách và dấu câu (.) cũng phải khớp chính xác với câu gốc mới được tính là đúng.",
  ],
  // N7: 먼저 완주한 본인 팀 화면 문구
  "내 팀 완주! 상대 팀을 기다리는 중": [
    "내 팀 완주! 상대 팀을 기다리는 중",
    "Our team finished! Waiting for the other team",
    "Tim kita selesai! Menunggu tim lawan",
    "فريقنا أنهى! بانتظار الفريق الآخر",
    "自チームが完了！相手チームを待っています",
    "我方已完成！等待对方队伍",
    "ကျွန်ုပ်တို့အသင်း ပြီးဆုံးပြီ! ပြိုင်ဘက်အသင်းကို စောင့်နေသည်",
    "Đội mình đã xong! Đang chờ đội đối thủ",
  ],
  "띄어쓰기·문장부호를 확인해 보세요!": [
    "띄어쓰기·문장부호를 확인해 보세요!",
    "Check your spaces and punctuation!",
    "Periksa spasi dan tanda baca!",
    "تحقق من المسافات وعلامات الترقيم!",
    "分かち書きと句読点を確認してください！",
    "请检查空格和标点！",
    "စာလုံးကြား နေရာလွတ်နှင့် သင်္ကေတကို စစ်ပါ!",
    "Hãy kiểm tra dấu cách và dấu câu!",
  ],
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
