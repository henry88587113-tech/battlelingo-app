// 2026-12-26 🎮 배틀링고 공통 인터랙티브 튜토리얼 — 5게임 단계·8개 언어 문구·표시 규칙(화면 없는 순수 JS)
//
//  · 이 파일은 JSX 없이 동작하는 순수 모듈이라 qa-gate 테스트에서 그대로 import 한다.
//  · 다른 사이트(말문클릭·영고·플레이온·PLAY ON 3D)에 복제할 때는
//    이 파일 + src/components/tutorial/ 폴더(GameTutorialOverlay · TutorialMascot · TutorialContext)만 복사하고
//    GAME_TUTORIALS 에 그 사이트 게임 단계를 추가하면 된다.
//
//  · 처음 1번만 자동 실행: localStorage 키 `bl.tutorial.v1.{gameKey}` 에 "1" 을 저장한다.
//    끝까지 보거나 [건너뛰기 >] 를 누르면 저장되어 다음부터는 바로 게임이 시작된다.
//  · 안전 가드: 공식 대회·실시간 방(liveMatch)에서는 절대 자동으로 띄우지 않는다(수동 [?] 로만).

export const TUTORIAL_LANGS = ["ko", "en", "id", "ar", "ja", "zh", "my", "vi"];
export const TUTORIAL_STORAGE_PREFIX = "bl.tutorial.v1.";

export function tutorialLang(lang) {
  const code = String(lang || "ko").trim().toLowerCase().split(/[-_]/)[0];
  return TUTORIAL_LANGS.includes(code) ? code : "ko";
}

function rowToText(row, lang) {
  const idx = TUTORIAL_LANGS.indexOf(tutorialLang(lang));
  const index = idx < 0 ? 0 : idx;
  return row[index] || row[0] || "";
}

// 공통 버튼·화살표 라벨 (8개 언어: ko, en, id, ar, ja, zh, my, vi)
export const TUTORIAL_UI = {
  skip: ["건너뛰기", "Skip", "Lewati", "تخطي", "スキップ", "跳过", "ကျော်ရန်", "Bỏ qua"],
  next: ["다음", "Next", "Lanjut", "التالي", "次へ", "下一步", "ရှေ့သို့", "Tiếp theo"],
  start: ["시작!", "Start!", "Mulai!", "ابدأ!", "スタート！", "开始！", "စတင်!", "Bắt đầu!"],
  help: ["게임 방법", "How to play", "Cara bermain", "طريقة اللعب", "遊び方", "玩法", "ကစားနည်း", "Cách chơi"],
  click: ["클릭", "Click", "Klik", "اضغط", "クリック", "点击", "နှိပ်ပါ", "Nhấn"],
  type: ["입력", "Type", "Ketik", "اكتب", "入力", "输入", "ရိုက်ပါ", "Gõ"],
  check: ["확인", "Look", "Lihat", "انظر", "確認", "查看", "ကြည့်ပါ", "Xem"],
};

export function tutorialUi(key, lang = "ko") {
  const row = TUTORIAL_UI[key];
  if (!row) return String(key || "");
  return rowToText(row, lang);
}

// 게임별 단계 — target 은 게임 화면 요소의 `data-tutorial="…"` 값과 정확히 같아야 한다.
// arrow 는 TUTORIAL_UI 의 라벨 키(click · type · check) 중 하나.
export const GAME_TUTORIALS = {
  typing: {
    steps: [
      {
        target: "answer-input",
        arrow: "type",
        text: [
          "위에 보이는 문장을 그대로 따라 쳐요. 마침표는 없어도 돼요!",
          "Type the sentence you see above. You don't need periods!",
          "Ketik kalimat yang terlihat di atas. Tanda titik tidak perlu!",
          "اكتب الجملة التي تراها في الأعلى. لا تحتاج إلى النقطة!",
          "上に表示された文をそのまま入力しましょう。ピリオドはなくても大丈夫！",
          "照着上面显示的句子输入就行。句号可以不打！",
          "အပေါ်တွင် မြင်ရသော စာကြောင်းကို အတိုင်းရိုက်ထည့်ပါ။ အစက်မထည့်လည်း ရသည်!",
          "Gõ lại câu hiển thị ở trên. Không cần dấu chấm!",
        ],
      },
      {
        target: "submit-btn",
        arrow: "click",
        text: [
          "다 쳤으면 [제출] 버튼을 누르거나 Enter(↵)를 눌러요!",
          "When you finish, tap [Submit] or press Enter (↵)!",
          "Jika sudah selesai, tekan [Kirim] atau tombol Enter (↵)!",
          "عند الانتهاء، اضغط [إرسال] أو مفتاح Enter (↵)!",
          "入力できたら [提出] ボタンか Enter（↵）を押しましょう！",
          "打完后就按[提交]按钮或 Enter（↵）！",
          "[ပေးပို့] ခလုတ် သို့မဟုတ် Enter (↵) ကို နှိပ်ပါ!",
          "Gõ xong thì bấm nút [Gửi] hoặc phím Enter (↵)!",
        ],
      },
    ],
  },
  "sentence-order": {
    steps: [
      {
        target: "word-bank",
        arrow: "click",
        text: [
          "단어 조각을 순서대로 하나씩 눌러요. 위 칸에 차례대로 쌓여요!",
          "Tap the word chips one by one in the right order. They line up in the box above!",
          "Ketuk potongan kata satu per satu sesuai urutan. Kata tersusun di kotak atas!",
          "اضغط قطع الكلمات واحدة تلو الأخرى بالترتيب. تتجمع في الصندوق أعلاه!",
          "単語チップを正しい順番に1つずつ押しましょう。上の枠に並びます！",
          "按顺序逐个点击单词卡片，它们会排在上面的格子里！",
          "စကားလုံးအပိုင်းအစများကို အစဉ်လိုက် တစ်ခုချင်းနှိပ်ပါ။ အပေါ်ကွက်ထဲ စီသွားမည်!",
          "Nhấn từng mảnh từ theo đúng thứ tự. Chúng sẽ xếp vào ô phía trên!",
        ],
      },
      {
        target: "placed-area",
        arrow: "check",
        text: [
          "단어를 다 넣으면 저절로 확인돼요. 틀렸으면 [마지막 단어 되돌리기]를 눌러요!",
          "When all words are in, it checks automatically. Wrong? Tap [Undo last word]!",
          "Jika semua kata sudah masuk, otomatis diperiksa. Salah? Tekan [Urungkan kata terakhir]!",
          "عند إدخال جميع الكلمات يتم التحقق تلقائيًا. أخطأت؟ اضغط [تراجع عن آخر كلمة]!",
          "単語をすべて入れると自動で確認されます。間違えたら [最後の単語を戻す] を押しましょう！",
          "单词全部放好后会自动确认。错了就按[撤销最后一个词]！",
          "စကားလုံးအားလုံး ထည့်ပြီးလျှင် အလိုအလျောက် စစ်ဆေးမည်။ မှားလျှင် [နောက်ဆုံးစကားလုံး ပြန်ယူ] ကို နှိပ်ပါ!",
          "Đủ các từ sẽ tự chấm. Sai thì bấm [Hoàn tác từ cuối]!",
        ],
      },
    ],
  },
  "fill-blank": {
    steps: [
      {
        target: "choices",
        arrow: "click",
        text: [
          "빈칸에 들어갈 알맞은 말을 골라서 하나만 누르세요!",
          "Choose the word that fits the blank — tap just one!",
          "Pilih kata yang cocok untuk bagian kosong — ketuk satu saja!",
          "اختر الكلمة المناسبة للفراغ — اضغط واحدة فقط!",
          "空欄に入る正しい言葉を1つだけ押しましょう！",
          "选出适合空格的词，只点一个！",
          "ကွက်လပ်နှင့် ကိုက်ညီသော စကားလုံးကို တစ်ခုတည်း နှိပ်ပါ!",
          "Chọn từ điền vào chỗ trống — chỉ nhấn một đáp án!",
        ],
      },
      {
        target: "question-card",
        arrow: "check",
        text: [
          "누르면 바로 정답을 확인해요. 맞으면 점수, 틀리면 정답이 보여요!",
          "Tap and you'll see right away if it's correct. Right = points, wrong = the answer is shown!",
          "Tekan dan langsung terlihat benar atau salah. Benar = skor, salah = jawaban ditampilkan!",
          "بمجرد الضغط سترى فورًا إن كانت صحيحة. صحيحة = نقاط، خاطئة = تظهر الإجابة!",
          "押すとすぐに正解か確認できます。正解なら得点、不正解なら答えが表示されます！",
          "一点就能立刻看到对错。对了得分，错了会显示答案！",
          "နှိပ်လိုက်လျှင် မှန်/မှား ချက်ချင်းသိရမည်။ မှန်လျှင် အမှတ်၊ မှားလျှင် အဖြေပြမည်!",
          "Nhấn là biết ngay đúng hay sai. Đúng được điểm, sai sẽ hiện đáp án!",
        ],
      },
    ],
  },
  "verb-typing": {
    steps: [
      {
        target: "verb-prompt",
        arrow: "check",
        text: [
          "동사와 조건을 잘 봐요. 예: 먹다 · 과거 · 해요체 → 먹었어요!",
          "Look at the verb and the rule. e.g. go · past → went!",
          "Lihat kata kerja dan aturannya. Contoh: go · lampau → went!",
          "انظر إلى الفعل والشرط. مثال: go · الماضي → went!",
          "動詞と条件をよく見ましょう。例：먹다・過去・해요体 → 먹었어요！",
          "看清动词和条件。例：먹다·过去·해요体 → 먹었어요！",
          "ကြိယာနှင့် အခြေအနေကို သေချာကြည့်ပါ။ ဥပမာ: 먹다 · အတိတ် · 해요체 → 먹었어요!",
          "Xem kỹ động từ và điều kiện. Ví dụ: 먹다 · quá khứ · 해요체 → 먹었어요!",
        ],
      },
      {
        target: "answer-input",
        arrow: "type",
        text: [
          "조건에 맞게 바꾼 말을 입력칸에 쳐요!",
          "Type the changed form in the box!",
          "Ketik bentuk yang sudah diubah di kotak!",
          "اكتب الصيغة الصحيحة في الخانة!",
          "条件に合わせて変えた形を入力欄に入力しましょう！",
          "把变换后的词填进输入框！",
          "အခြေအနေနှင့်အညီ ပြောင်းထားသော ပုံစံကို ကွက်ထဲ ရိုက်ထည့်ပါ!",
          "Gõ dạng đã chia vào ô nhập!",
        ],
      },
      {
        target: "submit-btn",
        arrow: "click",
        text: [
          "다 쳤으면 [제출] 버튼을 누르거나 Enter(↵)를 눌러요!",
          "When you finish, tap [Submit] or press Enter (↵)!",
          "Jika sudah selesai, tekan [Kirim] atau tombol Enter (↵)!",
          "عند الانتهاء، اضغط [إرسال] أو مفتاح Enter (↵)!",
          "入力できたら [提出] ボタンか Enter（↵）を押しましょう！",
          "打完后就按[提交]按钮或 Enter（↵）！",
          "[ပေးပို့] ခလုတ် သို့မဟုတ် Enter (↵) ကို နှိပ်ပါ!",
          "Gõ xong thì bấm nút [Gửi] hoặc phím Enter (↵)!",
        ],
      },
    ],
  },
  "image-click": {
    steps: [
      {
        target: "image-prompt",
        arrow: "check",
        text: [
          "위에 나온 단어(그림)를 잘 읽어 봐요!",
          "Read the word (or picture) above carefully!",
          "Baca kata (atau gambar) di atas dengan baik!",
          "اقرأ الكلمة (أو الصورة) في الأعلى جيدًا!",
          "上に表示された単語（絵）をよく見ましょう！",
          "仔细看上面的单词（或图片）！",
          "အပေါ်က စကားလုံး (သို့) ပုံကို သေချာဖတ်ကြည့်ပါ!",
          "Đọc kỹ từ (hoặc hình) ở trên!",
        ],
      },
      {
        target: "image-choices",
        arrow: "click",
        text: [
          "문제에 맞는 그림(또는 단어) 하나를 누르세요!",
          "Tap the picture (or word) that matches!",
          "Ketuk gambar (atau kata) yang cocok!",
          "اضغط على الصورة (أو الكلمة) المطابقة!",
          "問題に合う絵（または言葉）を1つ押しましょう！",
          "点击符合题目的图片（或单词）！",
          "မေးခွန်းနှင့် ကိုက်ညီသော ပုံ (သို့) စကားလုံးကို နှိပ်ပါ!",
          "Nhấn vào hình (hoặc từ) phù hợp!",
        ],
      },
    ],
  },
};

export function getGameTutorial(gameKey) {
  return GAME_TUTORIALS[gameKey] || null;
}

export function hasGameTutorial(gameKey) {
  return Boolean(GAME_TUTORIALS[gameKey]);
}

export function tutorialStepCount(gameKey) {
  return GAME_TUTORIALS[gameKey]?.steps?.length || 0;
}

// 0..count-1 로 안전하게 잘라서 돌려준다(없으면 null).
export function tutorialStep(gameKey, index) {
  const steps = GAME_TUTORIALS[gameKey]?.steps || [];
  if (!steps.length) return null;
  const safe = Math.max(0, Math.min(steps.length - 1, Number(index) || 0));
  return steps[safe];
}

export function tutorialStepText(text, lang = "ko") {
  if (Array.isArray(text)) return rowToText(text, lang);
  return String(text || "");
}

export function tutorialArrowLabel(arrow, lang = "ko") {
  return tutorialUi(arrow, lang);
}

// ── localStorage 저장 규칙 (처음 1번만 자동 실행) ─────────────────────────
export function tutorialStorageKey(gameKey) {
  return `${TUTORIAL_STORAGE_PREFIX}${gameKey}`;
}

function resolveStorage(storage) {
  if (storage) return storage;
  try {
    if (typeof window !== "undefined" && window.localStorage) return window.localStorage;
  } catch {
    /* 저장소 접근 불가 */
  }
  return null;
}

export function hasSeenTutorial(gameKey, storage) {
  const store = resolveStorage(storage);
  if (!store || !gameKey) return false;
  try {
    return store.getItem(tutorialStorageKey(gameKey)) === "1";
  } catch {
    return false;
  }
}

export function markTutorialSeen(gameKey, storage) {
  const store = resolveStorage(storage);
  if (!store || !gameKey) return false;
  try {
    store.setItem(tutorialStorageKey(gameKey), "1");
    return true;
  } catch {
    return false;
  }
}

export function resetTutorialSeen(gameKey, storage) {
  const store = resolveStorage(storage);
  if (!store || !gameKey) return false;
  try {
    store.removeItem(tutorialStorageKey(gameKey));
    return true;
  } catch {
    return false;
  }
}

// 자동 실행 규칙 — 공식 대회·실시간 방(liveMatch)이나 auto=false(공식 예선)면 무슨 일이 있어도 자동으로 띄우지 않는다.
export function shouldAutoShowTutorial({ gameKey, liveMatch = false, auto = true, storage } = {}) {
  if (!auto || liveMatch) return false;
  if (!hasGameTutorial(gameKey)) return false;
  const store = resolveStorage(storage);
  if (!store) return false; // 서버 렌더·저장소 불가 환경에서는 자동 표시하지 않는다
  return !hasSeenTutorial(gameKey, store);
}

// [다음 >] 한 번 누를 때의 다음 단계 — 마지막이면 finished=true.
export function advanceTutorialStep(index, total) {
  const count = Math.max(1, Number(total) || 1);
  const current = Math.max(0, Math.min(count - 1, Number(index) || 0));
  if (current + 1 >= count) return { index: count - 1, finished: true };
  return { index: current + 1, finished: false };
}

const clamp = (value, min, max) => Math.min(Math.max(value, min), Math.max(min, max));

// 스포트라이트·말풍선·화살표 자리 계산(순수 함수 — 화면 없이 테스트).
//  · spot  : 대상 버튼/영역을 감싸는 노란 테두리 구멍
//  · bubble: 대상 아래(공간 없으면 위)에 뜨는 크림색 말풍선
//  · arrow : 대상을 가리키는 노란 화살표 (오른쪽 → 왼쪽 → 위 → 아래 순으로 자리 있는 쪽)
export function resolveTutorialPlacement({
  rect,
  viewport,
  bubble,
  margin = 12,
  gap = 12,
  pad = 8,
  arrowRoom = 112,
} = {}) {
  if (!rect || !viewport) return null;
  const vw = Math.max(1, Number(viewport.width) || 0);
  const vh = Math.max(1, Number(viewport.height) || 0);
  const left = Number(rect.left);
  const top = Number(rect.top);
  const width = Math.max(0, Number(rect.width) || 0);
  const height = Math.max(0, Number(rect.height) || 0);
  if (!Number.isFinite(left) || !Number.isFinite(top)) return null;

  const spotW = Math.min(Math.max(24, vw - 8), Math.max(24, width + pad * 2));
  const spotH = Math.min(Math.max(24, vh - 8), Math.max(24, height + pad * 2));
  const spotLeft = clamp(left - pad, 4, Math.max(4, vw - spotW - 4));
  const spotTop = clamp(top - pad, 4, Math.max(4, vh - spotH - 4));
  const spot = { left: spotLeft, top: spotTop, width: spotW, height: spotH };

  const bubbleW = Math.min(360, Math.max(220, Number(bubble?.width) || 320), Math.max(200, vw - margin * 2));
  const bubbleH = Math.max(90, Number(bubble?.height) || 150);

  const arrowSize = 44;
  const rightRoom = vw - (spotLeft + spotW);
  const leftRoom = spotLeft;
  const topRoom = spotTop;
  const bottomRoom = vh - (spotTop + spotH);
  const belowTop = spotTop + spotH + gap;
  const aboveTop = spotTop - gap - bubbleH;
  const fitsBelow = belowTop + bubbleH <= vh - margin;
  const fitsAbove = aboveTop >= margin;
  const canRight = rightRoom >= arrowRoom;
  const canLeft = leftRoom >= arrowRoom;
  const canTop = topRoom >= arrowSize + 10;
  const canBottom = bottomRoom >= arrowSize + 10;

  // 1) 화살표 자리 — 옆(오른쪽 → 왼쪽)이 넉넉하면 옆, 아니면 말풍선과 겹치지 않는 위/아래
  let side = "";
  let placement = "";
  if (canRight) side = "right";
  else if (canLeft) side = "left";
  if (side) {
    if (fitsBelow) placement = "below";
    else if (fitsAbove) placement = "above";
    else placement = spotTop + spotH / 2 < vh / 2 ? "below" : "above";
  } else if (canTop && fitsBelow) {
    side = "top";
    placement = "below";
  } else if (canBottom && fitsAbove) {
    side = "bottom";
    placement = "above";
  } else if (canTop) {
    side = "top";
    placement = "above";
  } else if (canBottom) {
    side = "bottom";
    placement = "below";
  } else {
    side = fitsBelow ? "bottom" : "top";
    placement = fitsBelow ? "below" : "above";
  }

  // 2) 말풍선 자리 — 정한 방향 → 화면 안으로 클램프
  //    화살표와 같은 쪽(위/아래)이면 화살표가 들어갈 틈(arrowSize + gap)을 비워 두고 말풍선을 더 밀어 낸다.
  let idealTop = placement === "below" ? belowTop : aboveTop;
  if (placement === "above" && side === "top") idealTop = aboveTop - (arrowSize + gap);
  if (placement === "below" && side === "bottom") idealTop = belowTop + (arrowSize + gap);
  const bubbleTop = clamp(
    idealTop,
    margin,
    Math.max(margin, vh - margin - bubbleH),
  );
  const bubbleLeft = clamp(
    spotLeft + spotW / 2 - bubbleW / 2,
    margin,
    Math.max(margin, vw - margin - bubbleW),
  );
  const bubblePos = { left: bubbleLeft, top: bubbleTop, width: bubbleW, height: bubbleH, placement };

  let arrowLeft = 0;
  let arrowTop = 0;
  if (side === "right") {
    arrowLeft = spotLeft + spotW + 8;
    arrowTop = spotTop + spotH / 2 - arrowSize / 2;
  } else if (side === "left") {
    arrowLeft = spotLeft - 8 - arrowSize;
    arrowTop = spotTop + spotH / 2 - arrowSize / 2;
  } else if (side === "top") {
    arrowLeft = clamp(spotLeft + spotW / 2 - arrowSize / 2, margin, Math.max(margin, vw - margin - arrowSize));
    arrowTop = spotTop - 8 - arrowSize;
  } else {
    arrowLeft = clamp(spotLeft + spotW / 2 - arrowSize / 2, margin, Math.max(margin, vw - margin - arrowSize));
    arrowTop = spotTop + spotH + 8;
  }
  arrowLeft = clamp(arrowLeft, 4, Math.max(4, vw - 4 - arrowSize));
  arrowTop = clamp(arrowTop, 4, Math.max(4, vh - 4 - arrowSize));

  return {
    spot,
    bubble: bubblePos,
    arrow: { side, left: arrowLeft, top: arrowTop, size: arrowSize },
    viewport: { width: vw, height: vh },
  };
}
