// 배틀링고 한·영 스펠링 비 (BattleLingo Spelling Bee) — 정식 공용 게임 엔진
//   · 채점 = 100% 타일 탭 / 실제 키보드 (음성 인식은 채점에 쓰지 않는다)
//   · 정답 뒤 "🎤 한 번 따라 말해 보세요!" = 선택 보너스 (SpeechRecognition · 틀려도 하트·점수 그대로)
//   · 첫 화면 3단계 안내 카드 (초1·70대 3초 이해) · 3하트 · 콤보 · 20초 타이머(끄기 가능)
//   · 단어 120개 (한국어 60 + English 60 = easy/medium/hard 각 20) · 정적 MP3 (audioBase + ko0w.mp3 …)
//   · 브라우저 내장 Web Audio 효과음만 사용 (₩0 · 외부 API 0)
//
// 사용:
//   import { mountSpellingBee } from '@/lib/spellingBeeEngine';
//   const inst = mountSpellingBee(el, { audioBase, lang: 'ko', defaultMode: 'ko', defaultLevel: 'easy', onComplete });
//   inst.destroy();
import { SB_WORDS, SB_WORDS_PER_LEVEL, SB_LEVEL_KEYS } from './spellingBeeData.js';

/* ───────────────────────── 자모 표 ───────────────────────── */
const CONS = ['ㄱ', 'ㄴ', 'ㄷ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅅ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ', 'ㄲ', 'ㄸ', 'ㅃ', 'ㅆ', 'ㅉ'];
const VOWS = ['ㅏ', 'ㅑ', 'ㅓ', 'ㅕ', 'ㅗ', 'ㅛ', 'ㅜ', 'ㅠ', 'ㅡ', 'ㅣ', 'ㅐ', 'ㅔ'];
const V_MERGE = { ㅗㅏ: 'ㅘ', ㅗㅐ: 'ㅙ', ㅗㅣ: 'ㅚ', ㅜㅓ: 'ㅝ', ㅜㅔ: 'ㅞ', ㅜㅣ: 'ㅟ', ㅡㅣ: 'ㅢ' };
const V_ALL = ['ㅏ', 'ㅐ', 'ㅑ', 'ㅒ', 'ㅓ', 'ㅔ', 'ㅕ', 'ㅖ', 'ㅗ', 'ㅘ', 'ㅙ', 'ㅚ', 'ㅛ', 'ㅜ', 'ㅝ', 'ㅞ', 'ㅟ', 'ㅠ', 'ㅡ', 'ㅢ', 'ㅣ'];
const V_SPLIT = { 'ㅘ': 'ㅗㅏ', 'ㅙ': 'ㅗㅐ', 'ㅚ': 'ㅗㅣ', 'ㅝ': 'ㅜㅓ', 'ㅞ': 'ㅜㅔ', 'ㅟ': 'ㅜㅣ', 'ㅢ': 'ㅡㅣ' };
const L_ALL = ['ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
const T_ALL = ['', 'ㄱ', 'ㄲ', 'ㄳ', 'ㄴ', 'ㄵ', 'ㄶ', 'ㄷ', 'ㄹ', 'ㄺ', 'ㄻ', 'ㄼ', 'ㄽ', 'ㄾ', 'ㄿ', 'ㅀ', 'ㅁ', 'ㅂ', 'ㅄ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
const QWERTY = {
  q: 'ㅂ', w: 'ㅈ', e: 'ㄷ', r: 'ㄱ', t: 'ㅅ', a: 'ㅁ', s: 'ㄴ', d: 'ㅇ', f: 'ㄹ', g: 'ㅎ', z: 'ㅋ', x: 'ㅌ', c: 'ㅊ', v: 'ㅍ',
  h: 'ㅗ', j: 'ㅓ', k: 'ㅏ', l: 'ㅣ', b: 'ㅠ', n: 'ㅜ', m: 'ㅡ', y: 'ㅛ', u: 'ㅕ', i: 'ㅑ', o: 'ㅐ', p: 'ㅔ',
  Q: 'ㅃ', W: 'ㅉ', E: 'ㄸ', R: 'ㄲ', T: 'ㅆ', O: 'ㅒ', P: 'ㅖ',
};
const HEART_MAX = 3;
const TIMER_SECONDS = 20;

/* ───────────────────────── 문구 (ko / en) ───────────────────────── */
const STR = {
  ko: {
    brandEn: 'BattleLingo',
    brandBadge: 'Spelling Bee',
    brandKo: '배틀링고 한·영 스펠링 비',
    tagline: '듣고 · 한 글자씩 쓰고 · 콤보를 쌓아요!',
    modeKo: '한국어', modeKoSub: '자모 스펠링 비', modeEn: 'English', modeEnSub: 'Spelling Bee',
    modeAria: '언어 모드',
    levelLabel: '난이도', levelEasy: '쉬움', levelMed: '보통', levelHard: '어려움', levelUnit: '20단어',
    guideHead: '🎯 이렇게 해요!', guideBadge: '초1 · 70대도 3초 이해',
    g1t: '단어 듣기', g1s: 'AI가 단어를 또박또박 읽어 줘요',
    g2t: '한 글자씩 입력', g2s: '자모·알파벳을 콕콕! 큰 버튼이나 키보드로',
    g3t: '3하트 생존 · 콤보 쌓기!', g3s: '틀리면 하트 1개 감소 · 연속 정답 콤보!',
    guideBonus: '정답을 맞히면 🎤 따라 말하기 보너스! (틀려도 하트·점수 그대로)',
    timerOn: '⏱️ 20초 타이머', timerOnSub: '켜짐 · 끄면 천천히 연습해요', timerOffSub: '꺼짐 · 시간 제한 없이 연습해요',
    start: '▶ 시작하기',
    footnote: '₩0 무료 · 한국어 60 + English 60 = 120단어 · 듣기 음성 제공',
    modeChipKo: '한국어 스펠링 비', modeChipEn: 'English Spelling Bee',
    progress: '문제', heartsAria: (n) => `남은 하트 ${n}개`,
    score: (n) => `⭐ ${n}점`, combo: (n) => `🔥 콤보 ${n}`,
    listen: '단어 듣기', listenSub: '다시 듣기',
    lReplay: '다시 듣기', lSlow: '천천히 듣기', lMean: '뜻 보기', lEx: '예문 보기',
    promptKo0: '단어를 듣고 자모를 순서대로 눌러 보세요! 겹모음은 두 번(ㅗ+ㅏ=ㅘ, ㅡ+ㅣ=ㅢ)',
    promptEn0: '단어를 듣고 알파벳을 순서대로 눌러 보세요!',
    promptFull: '다 됐어요! ✔ 확인을 눌러요',
    promptNextKo: (a, b) => `좋아요! 이어서 다음 자모를 눌러요 (${a} / ${b})`,
    promptNextEn: (a, b) => `좋아요! 이어서 다음 알파벳을 눌러요 (${a} / ${b})`,
    promptCompare: '아래에서 정답과 내 답을 비교해 봐요 👇',
    erase: '⌫ 지우기', check: '✔ 확인',
    hintMean: '💡 뜻', hintEx: '📖 예문',
    hintExNote: '🔊 예문을 소리로 들려줘요! 빈칸에 들어간 단어를 잘 들어 보세요.',
    fbWrong: '😅 아쉬워요! 정답을 확인해요', fbTimeout: '⏰ 시간이 다 됐어요! 정답을 확인해요',
    fbAnswer: '정답',
    unitKo: '자모', unitEn: '글자',
    fbTimeMsg: '아쉽게 시간이 다 됐어요! 다음엔 빨리 눌러 봐요 💪',
    fbTimeoutMsg: (n, u) => `⏰ 시간 초과! ${n}번째 ${u}부터 달랐어요.`,
    fbWrongMsg: (n, u, mine, right, more) => `${n}번째 ${u}가 달라요: 내 답 '${mine}' → 정답 '${right}'${more ? ` (다른 곳 ${more}군데 더!)` : ''}`,
    fbNext: '다음 문제 ▶', fbResult: '결과 보기 🏁',
    ccCorrect: '정답! 🎉', ccGain: (n) => `+${n}점`, ccCombo: (n) => `🔥 ${n}콤보 달성!`,
    bonusBtn: '🎤 한 번 따라 말해 보세요!', bonusSub: '보너스 · 틀려도 하트·점수 그대로예요',
    bonusListening: '🎤 듣고 있어요… 단어를 말해 보세요!',
    bonusHit: '🎉 잘 들었어요! 발음 최고예요!',
    bonusMiss: (heard) => `🎤 '${heard}' 로 들렸어요. 한 번 더 말해 볼까요? (보너스라 괜찮아요!)`,
    bonusNoSpeech: '🎤 소리가 안 들렸어요. 한 번 더 말해 볼까요?',
    bonusErr: '🎤 지금은 따라 말하기를 쓸 수 없어요. 그냥 다음 문제로 넘어가요!',
    bonusUnsupported: '이 브라우저는 따라 말하기를 지원하지 않아요. 그냥 다음 문제로 넘어가요! (하트·점수 그대로)',
    next: '다음 문제 ▶', nextResult: '결과 보기 🏁',
    toastFull: '글자 수가 다 찼어요! ✔ 확인을 눌러요',
    toastSlow: '🐢 천천히 들려줘요',
    toastTapListen: '🔊 단어 듣기 버튼을 눌러 주세요',
    sumClearT: (n) => `${n}문제 완주! 정말 잘했어요!`, sumOverT: '하트를 다 썼어요! 다시 도전해요!',
    sumSub: (modeLabel, c) => `${modeLabel} · ${c}문제 맞힘`,
    sumScore: '점수', sumCorrect: '정답 / 도전', sumAcc: '정확도', sumCombo: '최고 콤보',
    sumMissed: '📝 다시 볼 단어', sumNone: '완벽해요! 틀린 단어가 없어요 🎉',
    sumRight: '정답', sumMine: '내 답', sumNone2: '없음', sumTimeout: '시간 초과', sumTimeoutMark: ' (⏰)',
    retry: '🔁 다시 도전하기', toHome: '🏠 모드 바꾸기',
    nextGame: '▶ 다음 1판 바로 하기 · 타이핑 배틀',
    savedNote: '이 판의 기록은 내 학습 이력에 자동으로 저장돼요.',
    levelName: { easy: '쉬움', medium: '보통', hard: '어려움' },
  },
  en: {
    brandEn: 'BattleLingo',
    brandBadge: 'Spelling Bee',
    brandKo: 'BattleLingo Korean · English Spelling Bee',
    tagline: 'Listen, spell letter by letter, and build combos!',
    modeKo: '한국어', modeKoSub: 'Jamo Spelling Bee', modeEn: 'English', modeEnSub: 'Spelling Bee',
    modeAria: 'Language mode',
    levelLabel: 'Level', levelEasy: 'Easy', levelMed: 'Medium', levelHard: 'Hard', levelUnit: '20 words',
    guideHead: '🎯 How to play', guideBadge: 'Easy in 3 seconds',
    g1t: 'Listen to the word', g1s: 'A clear voice reads the word aloud',
    g2t: 'Type letter by letter', g2s: 'Tap big tiles or use the keyboard',
    g3t: '3 hearts · build combos!', g3s: 'A wrong answer costs 1 heart · streak = combo!',
    guideBonus: 'After a correct answer: 🎤 Say it aloud bonus! (never costs hearts or points)',
    timerOn: '⏱️ 20-second timer', timerOnSub: 'On · turn off to practise slowly', timerOffSub: 'Off · no time limit',
    start: '▶ Start',
    footnote: 'Free ($0) · Korean 60 + English 60 = 120 words · audio included',
    modeChipKo: '한국어 스펠링 비', modeChipEn: 'English Spelling Bee',
    progress: 'Word', heartsAria: (n) => `${n} hearts left`,
    score: (n) => `⭐ ${n} pts`, combo: (n) => `🔥 Combo ${n}`,
    listen: 'Listen', listenSub: 'Play again',
    lReplay: 'Repeat', lSlow: 'Slow 0.7×', lMean: 'Meaning', lEx: 'Example',
    promptKo0: 'Listen, then tap the jamo in order! Compound vowels take two taps (ㅗ+ㅏ=ㅘ, ㅡ+ㅣ=ㅢ)',
    promptEn0: 'Listen to the word, then tap the letters in order!',
    promptFull: 'All done! Press ✔ Check',
    promptNextKo: (a, b) => `Good! Tap the next jamo (${a} / ${b})`,
    promptNextEn: (a, b) => `Good! Tap the next letter (${a} / ${b})`,
    promptCompare: 'Compare your answer with the correct one below 👇',
    erase: '⌫ Undo', check: '✔ Check',
    hintMean: '💡 Meaning', hintEx: '📖 Example',
    hintExNote: '🔊 The example is read aloud — listen for the missing word.',
    fbWrong: '😅 Not quite! Let’s check the answer', fbTimeout: '⏰ Time is up! Let’s check the answer',
    fbAnswer: 'Answer',
    unitKo: 'jamo', unitEn: 'letter',
    fbTimeMsg: 'Time ran out! Try to tap faster next time 💪',
    fbTimeoutMsg: (n, u) => `⏰ Time is up! It differs from the ${n}${n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'} ${u}.`,
    fbWrongMsg: (n, u, mine, right, more) => `${n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`} ${u} is different: you wrote '${mine}' → answer '${right}'${more ? ` (${more} more different!)` : ''}`,
    fbNext: 'Next ▶', fbResult: 'See results 🏁',
    ccCorrect: 'Correct! 🎉', ccGain: (n) => `+${n} pts`, ccCombo: (n) => `🔥 ${n} combo!`,
    bonusBtn: '🎤 Say it aloud!', bonusSub: 'Bonus · never costs hearts or points',
    bonusListening: '🎤 Listening… say the word!',
    bonusHit: '🎉 Great! You said it well!',
    bonusMiss: (heard) => `🎤 Heard '${heard}'. Try once more? (It’s only a bonus!)`,
    bonusNoSpeech: '🎤 I didn’t hear anything. Try once more?',
    bonusErr: '🎤 Voice check is not available right now. Go on to the next word!',
    bonusUnsupported: 'This browser has no speech recognition. Just go on to the next word! (hearts & points unchanged)',
    next: 'Next ▶', nextResult: 'See results 🏁',
    toastFull: 'That’s all the letters! Press ✔ Check',
    toastSlow: '🐢 Playing slowly',
    toastTapListen: '🔊 Tap the Listen button',
    sumClearT: (n) => `You finished all ${n} words! Great job!`, sumOverT: 'Out of hearts! Try again!',
    sumSub: (modeLabel, c) => `${modeLabel} · ${c} correct`,
    sumScore: 'Score', sumCorrect: 'Correct / Tried', sumAcc: 'Accuracy', sumCombo: 'Best combo',
    sumMissed: '📝 Words to review', sumNone: 'Perfect! No wrong words 🎉',
    sumRight: 'Answer', sumMine: 'Yours', sumNone2: 'none', sumTimeout: 'time out', sumTimeoutMark: ' (⏰)',
    retry: '🔁 Try again', toHome: '🏠 Change mode',
    nextGame: '▶ Next round · Typing Battle',
    savedNote: 'This round is saved to your learning history automatically.',
    levelName: { easy: 'Easy', medium: 'Medium', hard: 'Hard' },
  },
};

const CSS = `
.sb-root{--navy:#12244A;--navy2:#1B3A6B;--amber:#FFB000;--amber2:#FFC93C;--amber-l:#FFF3D1;--ink:#16233F;--sub:#5A6A85;--green:#16A34A;--green-l:#E7F8EE;--red:#E5484D;--red-l:#FFECEC;--bg:#F4F7FC;--card:#FFFFFF;--line:#D8E1EF;--line2:#C4D0E3;--shadow:0 6px 18px rgba(18,36,74,.08);
  font-family:"Pretendard","Apple SD Gothic Neo","Noto Sans KR","Malgun Gothic","맑은 고딕",system-ui,-apple-system,sans-serif;color:var(--ink);line-height:1.35;
  min-height:calc(100vh - 64px);min-height:calc(100dvh - 64px);padding:6px 0 18px;
  background:radial-gradient(900px 420px at 50% -80px,#FFE9A8 0%,rgba(255,233,168,0) 62%),linear-gradient(180deg,#F7FAFF 0%,#EAF1FF 100%);
  -webkit-text-size-adjust:100%;user-select:none;-webkit-user-select:none;overflow-x:hidden;width:100%}
.sb-root *{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
.sb-root button{font-family:inherit;cursor:pointer}
.sb-root [hidden]{display:none!important}
.sb-root .sb-screen{max-width:480px;margin:0 auto;padding:10px 12px 26px;overflow-x:hidden}
/* HOME */
.sb-hero{display:flex;align-items:center;gap:12px;margin:6px 2px 12px}
.sb-mascot{flex:0 0 82px;width:82px;height:82px;filter:drop-shadow(0 6px 10px rgba(18,36,74,.18))}
.sb-mascot svg{width:100%;height:100%;display:block}
.sb-brand-en{font-size:12px;font-weight:900;letter-spacing:1.6px;color:var(--navy2);text-transform:uppercase}
.sb-brand-en span{display:inline-block;background:var(--amber);color:var(--navy);padding:1px 7px;border-radius:8px;letter-spacing:.4px;margin-left:2px}
.sb-brand-ko{margin:3px 0 2px;font-size:19px;font-weight:900;color:var(--navy);letter-spacing:-.3px;line-height:1.2}
.sb-tagline{font-size:12.5px;font-weight:700;color:var(--sub)}
.sb-mode-toggle{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:10px}
.sb-mode-btn{position:relative;display:flex;flex-direction:column;align-items:center;gap:1px;padding:9px 6px 8px;border-radius:16px;border:2.5px solid var(--line);background:#fff;color:var(--sub);box-shadow:0 3px 0 var(--line);min-height:64px}
.sb-mode-btn .sb-flag{display:flex;align-items:center;justify-content:center;height:20px}
.sb-flag-svg{width:27px;height:18px;display:block}
.sb-mode-btn b{font-size:16px;font-weight:900;color:var(--navy)}
.sb-mode-btn small{font-size:11px;font-weight:700;color:var(--sub)}
.sb-mode-btn.active{border-color:var(--amber);background:linear-gradient(180deg,#FFF7DC,#FFE9A8);box-shadow:0 3px 0 #E0A100}
.sb-mode-btn.active::after{content:"✓";position:absolute;top:-7px;right:-5px;width:22px;height:22px;border-radius:50%;background:var(--green);color:#fff;font-size:13px;font-weight:900;display:flex;align-items:center;justify-content:center;border:2px solid #fff}
.sb-level-row{display:flex;align-items:center;gap:6px;margin-bottom:10px}
.sb-level-label{font-size:12px;font-weight:900;color:var(--sub);white-space:nowrap;padding:0 2px}
.sb-level-btn{flex:1;min-width:0;display:flex;flex-direction:column;align-items:center;gap:1px;padding:7px 4px 6px;border-radius:14px;border:2.5px solid var(--line);background:#fff;box-shadow:0 3px 0 var(--line);color:var(--navy)}
.sb-level-btn b{font-size:15px;font-weight:900}
.sb-level-btn small{font-size:10.5px;font-weight:700;color:var(--sub)}
.sb-level-btn.active{border-color:#7C9BF5;background:#EEF3FF;box-shadow:0 3px 0 #7C9BF5}
.sb-guide-card{background:#fff;border:2px solid #FFE08A;border-radius:20px;padding:11px 12px 11px;box-shadow:var(--shadow);margin-bottom:10px}
.sb-guide-head{display:flex;align-items:baseline;justify-content:space-between;gap:6px;font-size:15.5px;font-weight:900;color:var(--navy);margin:0 2px 8px}
.sb-guide-head span{font-size:11.5px;font-weight:800;color:#B45309;background:#FFF1DB;border-radius:99px;padding:2px 8px;white-space:nowrap}
.sb-guide-card ol{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:7px}
.sb-guide-card li{display:flex;align-items:center;gap:9px;background:#F6F9FF;border:1.5px solid #E3EBF7;border-radius:14px;padding:7px 9px}
.sb-g-num{flex:0 0 26px;width:26px;height:26px;border-radius:50%;background:var(--navy);color:#fff;font-size:15px;font-weight:900;display:flex;align-items:center;justify-content:center}
.sb-g-ico{flex:0 0 30px;font-size:24px;text-align:center;line-height:1}
.sb-g-txt b{display:block;font-size:15px;font-weight:900;color:var(--navy);line-height:1.25;word-break:keep-all}
.sb-g-txt small{display:block;font-size:12px;font-weight:700;color:var(--sub);line-height:1.35;margin-top:1px;word-break:keep-all}
.sb-guide-bonus{margin-top:7px;background:#FFF9E6;border:1.5px dashed #FFD76A;border-radius:12px;padding:6px 9px;font-size:12px;font-weight:800;color:#7A5A00;word-break:keep-all}
.sb-switch-row{width:100%;display:flex;align-items:center;gap:8px;background:#fff;border:2px solid var(--line);border-radius:16px;padding:9px 12px;margin-bottom:10px;text-align:left;color:var(--navy);box-shadow:0 3px 0 var(--line)}
.sb-switch-row .sb-sw-label{font-size:15px;font-weight:900;color:var(--navy);white-space:nowrap}
.sb-switch-row .sb-sw-text{flex:1;font-size:11.5px;font-weight:700;color:var(--sub);text-align:right}
.sb-switch{flex:0 0 46px;width:46px;height:26px;border-radius:99px;background:#C8D3E4;position:relative;transition:background .15s}
.sb-switch i{position:absolute;top:3px;left:3px;width:20px;height:20px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.25);transition:left .15s}
.sb-switch-row.on .sb-switch{background:var(--green)}
.sb-switch-row.on .sb-switch i{left:23px}
.sb-big-btn{width:100%;min-height:56px;border-radius:18px;border:2px solid transparent;font-size:19px;font-weight:900;display:flex;align-items:center;justify-content:center;gap:6px;padding:8px 12px;line-height:1.2}
.sb-big-btn.amber{background:linear-gradient(180deg,#FFD24D,#FFB000);color:var(--navy);border-color:#E09A00;box-shadow:0 5px 0 #C98600}
.sb-big-btn.amber:active{transform:translateY(3px);box-shadow:0 2px 0 #C98600}
.sb-big-btn.green{background:linear-gradient(180deg,#3DD68C,#16A34A);color:#fff;border-color:#0E7A38;box-shadow:0 5px 0 #0E7A38}
.sb-big-btn.green:active{transform:translateY(3px);box-shadow:0 2px 0 #0E7A38}
.sb-big-btn.ghost{background:#fff;color:var(--navy);border-color:var(--line2);box-shadow:0 4px 0 var(--line)}
.sb-start-btn{font-size:22px;min-height:62px}
.sb-footnote{margin:10px 4px 0;text-align:center;font-size:11.5px;font-weight:700;color:#8291A8;line-height:1.45}
/* GAME */
.sb-gbar{display:flex;align-items:center;justify-content:space-between;gap:6px;margin-top:2px}
.sb-icon-btn{flex:0 0 40px;width:40px;height:40px;border-radius:12px;border:2px solid var(--line);background:#fff;font-size:18px;box-shadow:0 2px 0 var(--line);padding:0}
.sb-icon-btn:active{transform:translateY(2px);box-shadow:none}
.sb-gtitle{display:flex;flex-direction:column;align-items:center;line-height:1.15;min-width:0}
.sb-chip-mode{font-size:11px;font-weight:900;color:#8A5A00;background:#FFF1DB;border-radius:99px;padding:2px 9px;white-space:nowrap}
.sb-progress{font-size:15px;font-weight:900;color:var(--navy);margin-top:1px}
.sb-hearts{flex:0 0 auto;min-width:80px;text-align:right;font-size:20px;letter-spacing:1px;line-height:1}
.sb-heart{display:inline-block;margin-left:1px}
.sb-heart.pop{animation:sbHeartLost .5s ease}
@keyframes sbHeartLost{0%{transform:scale(1.7) rotate(-10deg)}55%{transform:scale(.85)}100%{transform:scale(1)}}
.sb-timer-row{display:flex;align-items:center;gap:8px;margin:7px 2px 2px}
.sb-timer-row .sb-bar{flex:1;height:9px;border-radius:99px;background:#DDE6F3;overflow:hidden}
.sb-timer-row .sb-bar i{display:block;height:100%;width:100%;border-radius:99px;background:linear-gradient(90deg,#25C16F,#FFB000);transition:width .1s linear}
.sb-timer-text{font-size:13px;font-weight:900;color:var(--navy2);min-width:74px;text-align:right;white-space:nowrap}
.sb-timer-row.off .sb-bar{opacity:.35}
.sb-timer-row.off .sb-timer-text{color:#8291A8}
.sb-timer-row.low .sb-timer-text{color:#DC2626}
.sb-timer-row.low .sb-bar i{background:#EF4444}
.sb-status-row{display:flex;justify-content:space-between;align-items:center;margin:5px 1px 7px}
.sb-chip{font-size:13px;font-weight:900;padding:4px 11px;border-radius:99px;background:#fff;border:2px solid var(--line);color:var(--navy2);white-space:nowrap}
.sb-chip.combo{transition:all .15s}
.sb-chip.combo.hot{background:#FFF1DB;border-color:#FFC93C;color:#B45309;animation:sbPopIn .3s cubic-bezier(.2,1.6,.4,1)}
.sb-listen-btn{width:100%;height:60px;border-radius:18px;border:2px solid #0A1A38;background:linear-gradient(180deg,#2A56A3,#12244A);color:#fff;font-size:21px;font-weight:900;display:flex;align-items:center;justify-content:center;gap:8px;box-shadow:0 5px 0 #081530;letter-spacing:-.2px}
.sb-listen-btn .sb-spk{font-size:24px}
.sb-listen-btn small{font-size:12px;font-weight:800;opacity:.78;margin-left:2px}
.sb-listen-btn:active{transform:translateY(3px);box-shadow:0 2px 0 #081530}
.sb-listen-btn.pulse{animation:sbPulseRing 1.6s ease-out}
@keyframes sbPulseRing{0%{box-shadow:0 5px 0 #081530,0 0 0 0 rgba(255,176,0,.6)}70%{box-shadow:0 5px 0 #081530,0 0 0 15px rgba(255,176,0,0)}100%{box-shadow:0 5px 0 #081530,0 0 0 0 rgba(255,176,0,0)}}
.sb-lifelines{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;margin-top:7px}
.sb-life{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;height:52px;border-radius:14px;border:2px solid var(--line);background:#fff;box-shadow:0 3px 0 var(--line);padding:2px;line-height:1.05}
.sb-life span.sb-ico{font-size:18px}
.sb-life span.sb-tx{font-size:12px;font-weight:900;color:var(--navy2);white-space:nowrap}
.sb-life:active{transform:translateY(2px);box-shadow:none}
.sb-life.on{border-color:var(--amber);background:var(--amber-l);box-shadow:0 3px 0 #E0A100}
.sb-hint-box{margin-top:7px;background:#FFF9E6;border:2px solid #FFE08A;border-radius:14px;padding:8px 12px;font-size:14px;line-height:1.55;color:#5C4500;font-weight:700;word-break:keep-all}
.sb-hint-box b{color:var(--navy);font-weight:900}
.sb-hint-box .sb-blank{color:#D97706;font-weight:900;letter-spacing:1px}
.sb-hint-box .sb-exko{color:var(--sub);font-size:13px}
.sb-hint-box .sb-exnote{margin-top:5px;font-size:12px;color:#8A6D1F;font-weight:700}
.sb-preview-card{background:#fff;border:2px solid var(--line);border-radius:18px;padding:10px 8px 8px;margin-top:7px;text-align:center;box-shadow:var(--shadow)}
.sb-preview{display:flex;justify-content:center;align-items:center;gap:8px;min-height:60px;flex-wrap:wrap}
.sb-pbox{min-width:54px;height:58px;padding:0 8px;border-radius:14px;border:2.5px dashed var(--line2);background:#FAFCFF;display:flex;align-items:center;justify-content:center;font-size:36px;font-weight:900;color:var(--navy);line-height:1}
.sb-pbox.filled{border-style:solid;border-color:var(--amber);background:var(--amber-l)}
.sb-pbox.partial{border-style:solid;border-color:#AFC0DA;background:#F2F6FD;color:#7C8FB0;font-size:30px}
.sb-pbox.bad{border-style:solid;border-color:var(--red);background:var(--red-l);color:var(--red)}
.sb-pbox.cursor{border-color:var(--amber);animation:sbBlink 1s steps(2,start) infinite}
@keyframes sbBlink{50%{border-color:#FFF1C2}}
.sb-preview.en .sb-pbox{min-width:42px;height:52px;padding:0 4px;font-size:30px;border-radius:12px}
.sb-seq{display:flex;justify-content:center;flex-wrap:wrap;gap:4px;margin-top:7px;min-height:26px}
.sb-sc{width:26px;height:26px;border-radius:8px;background:#E7EDF8;color:#7386A3;font-size:14px;font-weight:900;display:flex;align-items:center;justify-content:center}
.sb-sc.on{background:var(--navy);color:#fff}
.sb-prompt-line{font-size:12.5px;font-weight:800;color:var(--sub);margin-top:6px;line-height:1.35}
.sb-preview-card.shake{animation:sbShake .35s ease}
@keyframes sbShake{0%,100%{transform:translateX(0)}25%{transform:translateX(-6px)}50%{transform:translateX(6px)}75%{transform:translateX(-3px)}}
.sb-keyboard{margin-top:8px}
.sb-klabel{font-size:11.5px;font-weight:900;color:#7C8BA6;margin:3px 0 4px 4px;letter-spacing:.2px}
.sb-krow{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:5px;margin-bottom:5px}
.sb-krow.v{grid-template-columns:repeat(6,minmax(0,1fr))}
.sb-krow.dbl .sb-key:first-child{grid-column:2}
.sb-krow.en:last-child .sb-key:first-child{grid-column:2}
.sb-key{height:44px;border-radius:12px;border:2px solid #C2D0E6;background:linear-gradient(180deg,#FFFFFF,#EFF4FB);font-size:27px;font-weight:900;color:var(--navy);box-shadow:0 3px 0 #C2D0E6;padding:0;display:flex;align-items:center;justify-content:center;line-height:1;font-family:inherit}
.sb-key.vow{font-size:31px;color:#1D4ED8;border-color:#B8CBF2;background:linear-gradient(180deg,#FFFFFF,#EEF3FF);box-shadow:0 3px 0 #B8CBF2}
.sb-key.let{font-size:26px;text-transform:lowercase}
.sb-key:active{transform:translateY(3px);box-shadow:none;background:#FFE9A8;border-color:var(--amber);color:var(--navy)}
.sb-actions{display:grid;grid-template-columns:1fr 1.25fr;gap:6px;margin-top:8px}
.sb-act{height:52px;border-radius:14px;border:2px solid var(--line2);background:#fff;color:var(--navy);font-size:17px;font-weight:900;box-shadow:0 3px 0 var(--line);display:flex;align-items:center;justify-content:center;gap:4px;padding:0 4px;white-space:nowrap}
.sb-act:active{transform:translateY(2px);box-shadow:none}
.sb-act.check{border-color:#0E7A38;background:linear-gradient(180deg,#3DD68C,#16A34A);color:#fff;box-shadow:0 4px 0 #0E7A38}
.sb-act.check:disabled{border-color:#D5DDEA;background:#E8EDF5;color:#98A7BE;box-shadow:0 3px 0 #D5DDEA;animation:none}
.sb-act.check:not(:disabled){animation:sbCheckGlow 1.1s ease-in-out infinite}
@keyframes sbCheckGlow{0%,100%{box-shadow:0 4px 0 #0E7A38,0 0 0 0 rgba(22,163,74,.45)}50%{box-shadow:0 4px 0 #0E7A38,0 0 0 9px rgba(22,163,74,0)}}
.sb-feedback{margin-top:8px;background:#fff;border:2.5px solid #FFC2C2;border-radius:20px;padding:11px 12px 13px;box-shadow:var(--shadow);text-align:center;animation:sbPopIn .28s cubic-bezier(.2,1.4,.4,1)}
.sb-fb-head{font-size:17px;font-weight:900;color:#B42318;line-height:1.3}
.sb-fb-answer{margin-top:6px;font-size:13px;font-weight:800;color:var(--sub)}
.sb-fb-word{display:block;font-size:34px;font-weight:900;color:var(--navy);line-height:1.15;letter-spacing:.5px}
.sb-fb-jamo{display:block;font-size:15px;font-weight:900;color:var(--navy2);margin-top:1px}
.sb-fb-diff{display:flex;flex-wrap:wrap;justify-content:center;gap:5px;margin:9px 0 8px}
.sb-dchip{min-width:34px;height:34px;padding:0 6px;border-radius:10px;display:flex;align-items:center;justify-content:center;font-size:19px;font-weight:900;line-height:1}
.sb-dchip.ok{background:var(--green-l);color:#15803D;border:2px solid #9BE0B8}
.sb-dchip.bad{background:var(--red-l);color:#D92D20;border:2px solid #FFB4B4;flex-direction:column;height:auto;padding:3px 8px 4px;line-height:1.05;font-size:18px}
.sb-dchip.bad i{font-style:normal;font-size:10px;font-weight:900;line-height:1}
.sb-dchip.bad .sb-okc{color:#15803D}
.sb-dchip.bad b{font-weight:900}
.sb-fb-msg{font-size:14.5px;font-weight:900;color:var(--navy);background:#FFF5F5;border-radius:12px;padding:7px 8px;line-height:1.4;word-break:keep-all}
.sb-fb-extra{font-size:12.5px;font-weight:700;color:var(--sub);margin:8px 2px 10px;text-align:left;line-height:1.55;word-break:keep-all}
.sb-fb-extra b{color:var(--navy)}
.sb-fb-extra .sb-blank{color:#D97706;font-weight:900}
.sb-correct-overlay{position:fixed;inset:0;background:rgba(10,22,48,.5);display:flex;align-items:center;justify-content:center;z-index:80;padding:16px}
.sb-correct-card{background:#fff;border-radius:28px;padding:18px 18px 16px;text-align:center;border:4px solid var(--green);box-shadow:0 20px 50px rgba(0,0,0,.3);animation:sbPopIn .32s cubic-bezier(.18,1.5,.4,1);max-width:330px;width:100%}
.sb-cc-check{width:60px;height:60px;border-radius:50%;background:var(--green);color:#fff;font-size:34px;display:flex;align-items:center;justify-content:center;margin:0 auto 6px;font-weight:900}
.sb-cc-title{font-size:25px;font-weight:900;color:#15803D}
.sb-cc-gain{font-size:19px;font-weight:900;color:var(--navy);margin-top:3px}
.sb-cc-combo{font-size:14.5px;font-weight:900;color:#D97706;margin-top:3px}
.sb-cc-word{font-size:16px;font-weight:900;color:var(--navy2);margin-top:6px}
.sb-cc-word small{display:block;font-size:12px;font-weight:800;color:var(--sub);margin-top:1px}
.sb-bonus-btn{width:100%;min-height:50px;margin-top:10px;border-radius:16px;border:2px solid #7C3AED;background:linear-gradient(180deg,#A78BFA,#7C3AED);color:#fff;font-size:17px;font-weight:900;box-shadow:0 4px 0 #5B21B6;display:flex;align-items:center;justify-content:center;gap:6px;padding:6px 8px;line-height:1.2}
.sb-bonus-btn:active{transform:translateY(2px);box-shadow:0 2px 0 #5B21B6}
.sb-bonus-btn.listening{border-color:#DC2626;background:linear-gradient(180deg,#F87171,#DC2626);box-shadow:0 4px 0 #991B1B;animation:sbBlink .8s infinite}
.sb-bonus-btn.done{border-color:#15803D;background:linear-gradient(180deg,#3DD68C,#16A34A);box-shadow:0 4px 0 #0E7A38}
.sb-bonus-sub{font-size:11.5px;font-weight:700;color:var(--sub);margin-top:4px}
.sb-bonus-msg{font-size:13px;font-weight:900;color:#5B21B6;background:#F5F0FF;border-radius:12px;padding:6px 8px;margin-top:6px;line-height:1.4;word-break:keep-all}
.sb-cc-next{margin-top:10px}
@keyframes sbPopIn{0%{transform:scale(.6);opacity:0}100%{transform:scale(1);opacity:1}}
/* SUMMARY */
.sb-sum-hero{text-align:center;margin:14px 0 4px}
.sb-sum-emoji{font-size:58px;line-height:1.1}
.sb-sum-hero h2{margin:4px 0 4px;font-size:23px;font-weight:900;color:var(--navy);letter-spacing:-.3px;word-break:keep-all}
.sb-sum-hero p{margin:0;font-size:13.5px;font-weight:800;color:var(--sub)}
.sb-sum-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:14px 0 10px}
.sb-sum-cell{background:#fff;border:2px solid var(--line);border-radius:18px;padding:10px 8px;text-align:center;box-shadow:var(--shadow)}
.sb-sum-cell b{display:block;font-size:26px;font-weight:900;color:var(--navy);line-height:1.15}
.sb-sum-cell span{display:block;font-size:12px;font-weight:800;color:var(--sub);margin-top:1px}
.sb-missed{background:#fff;border:2px solid var(--line);border-radius:18px;padding:10px 12px 6px;margin-bottom:10px;box-shadow:var(--shadow)}
.sb-missed h3{margin:0 0 4px;font-size:15px;font-weight:900;color:var(--navy)}
.sb-missed ul{list-style:none;margin:0;padding:0}
.sb-missed li.sb-miss-item{display:flex;align-items:center;gap:8px;padding:8px 0;border-top:1.5px dashed #E1E8F3}
.sb-mi-main{min-width:0}
.sb-mw{font-size:21px;font-weight:900;color:var(--navy);line-height:1.15}
.sb-mj{font-size:12.5px;font-weight:800;color:var(--navy2)}
.sb-myans{font-size:11.5px;font-weight:800;color:#B42318}
.sb-mm{flex:1;text-align:right;font-size:12px;font-weight:700;color:var(--sub);line-height:1.35;word-break:keep-all}
.sb-miss-none{padding:8px 0 6px;font-size:14px;font-weight:900;color:#15803D}
.sb-sum-note{text-align:center;font-size:11.5px;font-weight:700;color:#8291A8;margin:0 4px 8px}
.sb-sum-btn-gap{height:8px}
/* TOAST */
.sb-toast{position:fixed;left:50%;bottom:22px;transform:translateX(-50%) translateY(12px);background:rgba(18,36,74,.95);color:#fff;padding:10px 16px;border-radius:99px;font-size:13.5px;font-weight:800;z-index:90;opacity:0;pointer-events:none;transition:opacity .18s,transform .18s;max-width:calc(100vw - 30px);text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sb-toast.show{opacity:1;transform:translateX(-50%) translateY(0)}
@media (max-width:350px){
  .sb-root .sb-key{height:40px;font-size:21px}
  .sb-root .sb-pbox{min-width:46px;height:52px;font-size:31px}
  .sb-root .sb-brand-ko{font-size:17px}
  .sb-root .sb-g-txt b{font-size:14px}
}
@media (prefers-reduced-motion:reduce){.sb-root *{animation-duration:.001s!important;transition-duration:.001s!important}}
`;

const FLAG_KO = '<svg class="sb-flag-svg" viewBox="0 0 30 20" aria-hidden="true"><rect x="0.5" y="0.5" width="29" height="19" rx="3.5" fill="#fff" stroke="#B9C6DB" stroke-width="1"/><circle cx="15" cy="10" r="4.6" fill="#CD2E3A"/><path d="M10.4 10 A4.6 4.6 0 0 0 19.6 10 A2.3 2.3 0 0 1 15 10 A2.3 2.3 0 0 0 10.4 10 Z" fill="#0047A0"/><g fill="#12244A"><g transform="rotate(-45 6.8 5.2)"><rect x="4.6" y="3.9" width="4.4" height="0.75" rx=".35"/><rect x="4.6" y="5" width="4.4" height="0.75" rx=".35"/><rect x="4.6" y="6.1" width="4.4" height="0.75" rx=".35"/></g><g transform="rotate(45 23.2 5.2)"><rect x="21" y="3.9" width="4.4" height="0.75" rx=".35"/><rect x="21" y="5" width="4.4" height="0.75" rx=".35"/><rect x="21" y="6.1" width="4.4" height="0.75" rx=".35"/></g><g transform="rotate(45 6.8 14.8)"><rect x="4.6" y="13.1" width="4.4" height="0.75" rx=".35"/><rect x="4.6" y="14.2" width="4.4" height="0.75" rx=".35"/><rect x="4.6" y="15.3" width="4.4" height="0.75" rx=".35"/></g><g transform="rotate(-45 23.2 14.8)"><rect x="21" y="13.1" width="4.4" height="0.75" rx=".35"/><rect x="21" y="14.2" width="4.4" height="0.75" rx=".35"/><rect x="21" y="15.3" width="4.4" height="0.75" rx=".35"/></g></g></svg>';
const FLAG_EN = '<svg class="sb-flag-svg" viewBox="0 0 30 20" aria-hidden="true"><defs><clipPath id="sbUsClip"><rect x="0.5" y="0.5" width="29" height="19" rx="3.5"/></clipPath></defs><g clip-path="url(#sbUsClip)"><rect x="0" y="0" width="30" height="20" fill="#fff"/><g fill="#D22B3F"><rect x="0" y="0" width="30" height="1.55"/><rect x="0" y="3.1" width="30" height="1.55"/><rect x="0" y="6.2" width="30" height="1.55"/><rect x="0" y="9.3" width="30" height="1.55"/><rect x="0" y="12.4" width="30" height="1.55"/><rect x="0" y="15.5" width="30" height="1.55"/><rect x="0" y="18.6" width="30" height="1.4"/></g><rect x="0" y="0" width="13" height="10.85" fill="#1B3A8F"/><g fill="#fff"><circle cx="2.6" cy="2.2" r=".8"/><circle cx="6.5" cy="2.2" r=".8"/><circle cx="10.4" cy="2.2" r=".8"/><circle cx="4.5" cy="4.4" r=".8"/><circle cx="8.4" cy="4.4" r=".8"/><circle cx="2.6" cy="6.6" r=".8"/><circle cx="6.5" cy="6.6" r=".8"/><circle cx="10.4" cy="6.6" r=".8"/><circle cx="4.5" cy="8.8" r=".8"/><circle cx="8.4" cy="8.8" r=".8"/></g></g><rect x="0.5" y="0.5" width="29" height="19" rx="3.5" fill="none" stroke="#B9C6DB" stroke-width="1"/></svg>';
const MASCOT = '<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><defs><linearGradient id="sbMg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFD84D"/><stop offset="1" stop-color="#FF9F1C"/></linearGradient></defs><polygon points="60,10 100,33 100,87 60,110 20,87 20,33" fill="url(#sbMg)" stroke="#12244A" stroke-width="11" stroke-linejoin="round"/><polygon points="60,10 100,33 100,87 60,110 20,87 20,33" fill="none" stroke="url(#sbMg)" stroke-width="5" stroke-linejoin="round"/><circle cx="45" cy="55" r="13" fill="#fff"/><circle cx="75" cy="55" r="13" fill="#fff"/><circle cx="47" cy="57" r="6.5" fill="#12244A"/><circle cx="73" cy="57" r="6.5" fill="#12244A"/><circle cx="49" cy="54" r="2.2" fill="#fff"/><circle cx="75" cy="54" r="2.2" fill="#fff"/><path d="M46 76 Q60 90 74 76" fill="none" stroke="#12244A" stroke-width="6" stroke-linecap="round"/><circle cx="32" cy="72" r="6.5" fill="#FF6B6B" opacity=".55"/><circle cx="88" cy="72" r="6.5" fill="#FF6B6B" opacity=".55"/><g font-family="Arial, sans-serif" font-weight="900" font-size="17" text-anchor="middle"><rect x="2" y="8" width="26" height="24" rx="8" fill="#fff" stroke="#12244A" stroke-width="3"/><text x="15" y="26" fill="#12244A">A</text><rect x="92" y="88" width="26" height="24" rx="8" fill="#fff" stroke="#12244A" stroke-width="3"/><text x="105" y="106" fill="#12244A">가</text></g></svg>';

function esc(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function decomp(ch) {
  const code = ch.charCodeAt(0) - 0xac00;
  if (code < 0 || code > 11171) return [];
  const li = Math.floor(code / 588);
  const vi = Math.floor((code % 588) / 28);
  const ti = code % 28;
  let out = [L_ALL[li]];
  const vv = V_ALL[vi];
  if (V_SPLIT[vv]) out = out.concat(V_SPLIT[vv].split('')); else out.push(vv);
  if (ti > 0) out.push(T_ALL[ti]);
  return out;
}

/* ───────────────────────── 엔진 본체 ───────────────────────── */
export function mountSpellingBee(root, options = {}) {
  if (!root) return { destroy() {}, getState: () => null };
  const opt = {
    audioBase: options.audioBase || '/spelling-bee/audio/',
    lang: String(options.lang || 'ko').toLowerCase().startsWith('en') ? 'en' : 'ko',
    defaultMode: options.defaultMode === 'en' ? 'en' : 'ko',
    defaultLevel: SB_LEVEL_KEYS.includes(options.defaultLevel) ? options.defaultLevel : 'easy',
    defaultTimerOn: options.defaultTimerOn !== false,
    onComplete: typeof options.onComplete === 'function' ? options.onComplete : null,
    onScreen: typeof options.onScreen === 'function' ? options.onScreen : null,
    onMic: typeof options.onMic === 'function' ? options.onMic : null,
    testid: options.testid || 'sb',
  };
  const T = STR[opt.lang];
  const tid = (name) => `data-testid="${opt.testid}-${name}"`;

  const S = {
    screen: 'home',
    mode: opt.defaultMode,
    level: opt.defaultLevel,
    timerOn: opt.defaultTimerOn,
    qIndex: 0,
    hearts: HEART_MAX,
    combo: 0,
    bestCombo: 0,
    score: 0,
    input: [],
    phase: 'play', // play | feedback | correct | summary
    answered: 0,
    correct: 0,
    missed: [],
    timeLeft: TIMER_SECONDS,
    timerId: null,
    token: 0,
    audio: null,
    hintMode: null,
    summaryKind: null,
    startedAt: 0,
    endedAt: 0,
    bonusState: 'idle', // idle | listening | hit | miss | err
    bonusHeard: '',
    lastGain: 0,
    completedSent: false,
  };
  let destroyed = false;
  let recog = null;
  let recogActive = false;
  let bonusTimer = 0;
  let toastTimer = 0;
  let actx = null;

  /* ---------- helpers ---------- */
  const levelFrom = () => SB_LEVEL_KEYS.indexOf(S.level) * SB_WORDS_PER_LEVEL;
  const wordsOf = () => SB_WORDS[S.mode].slice(levelFrom(), levelFrom() + SB_WORDS_PER_LEVEL);
  const curWord = () => wordsOf()[S.qIndex];
  const curSeq = () => (S.mode === 'ko' ? curWord().j.slice() : curWord().w.split(''));
  const globalIndex = () => levelFrom() + S.qIndex;
  const clipUrl = (sfx) => `${opt.audioBase}${S.mode}${globalIndex()}${sfx}.mp3`;

  /* ---------- static DOM ---------- */
  root.innerHTML = `
  <div class="sb-root" ${tid('root')} lang="${opt.lang}" dir="ltr">
    <style>${CSS}</style>

    <!-- ===== HOME ===== -->
    <section class="sb-screen sb-home" ${tid('screen-home')}>
      <header class="sb-hero">
        <div class="sb-mascot">${MASCOT}</div>
        <div>
          <div class="sb-brand-en">${esc(T.brandEn)} <span>${esc(T.brandBadge)}</span></div>
          <h1 class="sb-brand-ko" ${tid('brand-ko')}>${esc(T.brandKo)}</h1>
          <div class="sb-tagline">${esc(T.tagline)}</div>
        </div>
      </header>

      <div class="sb-mode-toggle" role="group" aria-label="${esc(T.modeAria)}">
        <button type="button" class="sb-mode-btn${S.mode === 'ko' ? ' active' : ''}" data-sb="mode" data-mode="ko" ${tid('mode-ko')} aria-pressed="${S.mode === 'ko'}">
          <span class="sb-flag">${FLAG_KO}</span><b>${esc(T.modeKo)}</b><small>${esc(T.modeKoSub)}</small>
        </button>
        <button type="button" class="sb-mode-btn${S.mode === 'en' ? ' active' : ''}" data-sb="mode" data-mode="en" ${tid('mode-en')} aria-pressed="${S.mode === 'en'}">
          <span class="sb-flag">${FLAG_EN}</span><b>${esc(T.modeEn)}</b><small>${esc(T.modeEnSub)}</small>
        </button>
      </div>

      <div class="sb-level-row" role="group" aria-label="${esc(T.levelLabel)}">
        <span class="sb-level-label">${esc(T.levelLabel)}</span>
        <button type="button" class="sb-level-btn" data-sb="level" data-level="easy" ${tid('level-easy')} aria-pressed="false"><b>${esc(T.levelEasy)}</b><small>${esc(T.levelUnit)}</small></button>
        <button type="button" class="sb-level-btn" data-sb="level" data-level="medium" ${tid('level-medium')} aria-pressed="false"><b>${esc(T.levelMed)}</b><small>${esc(T.levelUnit)}</small></button>
        <button type="button" class="sb-level-btn" data-sb="level" data-level="hard" ${tid('level-hard')} aria-pressed="false"><b>${esc(T.levelHard)}</b><small>${esc(T.levelUnit)}</small></button>
      </div>

      <div class="sb-guide-card" ${tid('guide-card')}>
        <div class="sb-guide-head">${esc(T.guideHead)} <span>${esc(T.guideBadge)}</span></div>
        <ol>
          <li ${tid('guide-step-1')}><span class="sb-g-num">1</span><span class="sb-g-ico">🔊</span><span class="sb-g-txt"><b>${esc(T.g1t)}</b><small>${esc(T.g1s)}</small></span></li>
          <li ${tid('guide-step-2')}><span class="sb-g-num">2</span><span class="sb-g-ico">⌨️</span><span class="sb-g-txt"><b>${esc(T.g2t)}</b><small>${esc(T.g2s)}</small></span></li>
          <li ${tid('guide-step-3')}><span class="sb-g-num">3</span><span class="sb-g-ico">❤️</span><span class="sb-g-txt"><b>${esc(T.g3t)}</b><small>${esc(T.g3s)}</small></span></li>
        </ol>
        <div class="sb-guide-bonus">${esc(T.guideBonus)}</div>
      </div>

      <button type="button" class="sb-switch-row${S.timerOn ? ' on' : ''}" data-sb="timer" ${tid('timer-toggle')} role="switch" aria-checked="${S.timerOn}">
        <span class="sb-sw-label">${esc(T.timerOn)}</span>
        <span class="sb-sw-text" ${tid('timer-toggle-text')}>${esc(S.timerOn ? T.timerOnSub : T.timerOffSub)}</span>
        <span class="sb-switch"><i></i></span>
      </button>

      <button type="button" class="sb-big-btn amber sb-start-btn" data-sb="start" ${tid('start-btn')}>${esc(T.start)}</button>
      <p class="sb-footnote">${esc(T.footnote)}</p>
    </section>

    <!-- ===== GAME ===== -->
    <section class="sb-screen sb-game" ${tid('screen-game')} hidden>
      <header class="sb-gbar">
        <button type="button" class="sb-icon-btn" data-sb="home" ${tid('home-btn')} aria-label="home">🏠</button>
        <div class="sb-gtitle">
          <span class="sb-chip-mode" ${tid('mode-chip')}></span>
          <span class="sb-progress" ${tid('progress')}></span>
        </div>
        <div class="sb-hearts" ${tid('hearts')}></div>
      </header>

      <div class="sb-timer-row" ${tid('timer-row')}>
        <div class="sb-bar"><i ${tid('timer-fill')}></i></div>
        <span class="sb-timer-text" ${tid('timer')}>⏱ ${TIMER_SECONDS}</span>
      </div>

      <div class="sb-status-row">
        <span class="sb-chip" ${tid('score')}></span>
        <span class="sb-chip combo" ${tid('combo')}></span>
      </div>

      <button type="button" class="sb-listen-btn" data-sb="listen" ${tid('listen-btn')}>
        <span class="sb-spk">🔊</span> ${esc(T.listen)} <small>${esc(T.listenSub)}</small>
      </button>

      <div class="sb-lifelines">
        <button type="button" class="sb-life" data-sb="replay" ${tid('replay-btn')}><span class="sb-ico">🔊</span><span class="sb-tx">${esc(T.lReplay)}</span></button>
        <button type="button" class="sb-life" data-sb="slow" ${tid('slow-btn')}><span class="sb-ico">🐢</span><span class="sb-tx">${esc(T.lSlow)}</span></button>
        <button type="button" class="sb-life" data-sb="meaning" ${tid('meaning-btn')}><span class="sb-ico">💡</span><span class="sb-tx">${esc(T.lMean)}</span></button>
        <button type="button" class="sb-life" data-sb="example" ${tid('example-btn')}><span class="sb-ico">📖</span><span class="sb-tx">${esc(T.lEx)}</span></button>
      </div>

      <div class="sb-hint-box" ${tid('hint-box')} hidden></div>

      <div class="sb-preview-card" ${tid('preview-card')}>
        <div class="sb-preview" ${tid('preview')}></div>
        <div class="sb-seq" ${tid('seq')}></div>
        <div class="sb-prompt-line" ${tid('prompt-line')}></div>
      </div>

      <div class="sb-keyboard" ${tid('keyboard')}></div>

      <div class="sb-actions" ${tid('actions')}>
        <button type="button" class="sb-act" data-sb="erase" ${tid('erase-btn')}>${esc(T.erase)}</button>
        <button type="button" class="sb-act check" data-sb="check" ${tid('check-btn')} disabled>${esc(T.check)}</button>
      </div>

      <div class="sb-feedback" ${tid('feedback')} hidden></div>
    </section>

    <!-- ===== SUMMARY ===== -->
    <section class="sb-screen sb-summary" ${tid('summary')} hidden>
      <div class="sb-sum-hero">
        <div class="sb-sum-emoji" ${tid('sum-emoji')}>🏆</div>
        <h2 ${tid('sum-title')}></h2>
        <p ${tid('sum-sub')}></p>
      </div>
      <div class="sb-sum-grid">
        <div class="sb-sum-cell"><b ${tid('sum-score')}>0</b><span>${esc(T.sumScore)}</span></div>
        <div class="sb-sum-cell"><b ${tid('sum-correct')}>0 / 0</b><span>${esc(T.sumCorrect)}</span></div>
        <div class="sb-sum-cell"><b ${tid('sum-acc')}>0%</b><span>${esc(T.sumAcc)}</span></div>
        <div class="sb-sum-cell"><b ${tid('sum-combo')}>0</b><span>${esc(T.sumCombo)}</span></div>
      </div>
      <div class="sb-missed" ${tid('missed-box')}>
        <h3>${esc(T.sumMissed)}</h3>
        <ul ${tid('missed-list')}></ul>
      </div>
      <p class="sb-sum-note">${esc(T.savedNote)}</p>
      <button type="button" class="sb-big-btn green" data-sb="nextgame" data-testid="sb-next-game">${esc(T.nextGame)}</button>
      <div class="sb-sum-btn-gap"></div>
      <button type="button" class="sb-big-btn amber" data-sb="retry" ${tid('retry-btn')}>${esc(T.retry)}</button>
      <div class="sb-sum-btn-gap"></div>
      <button type="button" class="sb-big-btn ghost" data-sb="tohome" ${tid('sum-home-btn')}>${esc(T.toHome)}</button>
    </section>

    <div class="sb-toast" role="status" aria-live="polite" ${tid('toast')}></div>
    <div class="sb-correct-overlay" ${tid('correct-overlay')} hidden></div>
  </div>`;

  const $ = (sel) => root.querySelector(sel);
  const q = (name) => root.querySelector(`[${tid(name)}]`);
  const el = {
    home: q('screen-home'), game: q('screen-game'), summary: q('summary'),
    modeChip: q('mode-chip'), progress: q('progress'), hearts: q('hearts'),
    timerRow: q('timer-row'), timerFill: q('timer-fill'), timerText: q('timer'),
    score: q('score'), combo: q('combo'),
    hintBox: q('hint-box'), previewCard: q('preview-card'), preview: q('preview'), seq: q('seq'), promptLine: q('prompt-line'),
    keyboard: q('keyboard'), actions: q('actions'), feedback: q('feedback'),
    overlay: q('correct-overlay'), toast: q('toast'),
    sumEmoji: q('sum-emoji'), sumTitle: q('sum-title'), sumSub: q('sum-sub'), sumScore: q('sum-score'),
    sumCorrect: q('sum-correct'), sumAcc: q('sum-acc'), sumCombo: q('sum-combo'),
    missedBox: q('missed-box'), missedList: q('missed-list'),
    meaningBtn: q('meaning-btn'), exampleBtn: q('example-btn'), listenBtn: q('listen-btn'),
    checkBtn: q('check-btn'),
  };

  /* ---------- audio ---------- */
  function initAudioCtx() {
    try {
      if (!actx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) actx = new AC();
      }
      if (actx && actx.state === 'suspended') {
        const p = actx.resume();
        if (p && p.catch) p.catch(() => {});
      }
    } catch (e) { /* 무시 */ }
  }
  function tone(freq, off, dur, type, vol) {
    if (!actx) return;
    try {
      const t0 = actx.currentTime + off;
      const o = actx.createOscillator();
      const g = actx.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol || 0.16, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g);
      g.connect(actx.destination);
      o.start(t0);
      o.stop(t0 + dur + 0.04);
    } catch (e) { /* 무시 */ }
  }
  function sfxCorrect(combo) {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, i * 0.075, 0.22, 'triangle', 0.16));
    if (combo >= 2) { tone(1318.5, 0.32, 0.22, 'sine', 0.12); tone(1568, 0.42, 0.28, 'sine', 0.10); }
  }
  function sfxWrong() { tone(311, 0, 0.2, 'triangle', 0.16); tone(233, 0.18, 0.32, 'triangle', 0.16); }
  function sfxTap() { tone(880, 0, 0.04, 'sine', 0.05); }

  function stopClip() {
    if (S.audio) { try { S.audio.pause(); } catch (e) { /* 무시 */ } }
  }
  function playClip(sfx, rate) {
    const url = clipUrl(sfx);
    try {
      stopClip();
      const a = new Audio(url);
      a.preload = 'auto';
      S.audio = a;
      try { a.defaultPlaybackRate = rate; a.playbackRate = rate; } catch (e) { /* 무시 */ }
      S.lastPlay = { url, rate: rate, at: Date.now() };
      const pr = a.play();
      if (pr && pr.catch) pr.catch((err) => {
        if (err && err.name === 'NotAllowedError') toast(T.toastTapListen);
      });
    } catch (e) { /* 무시 */ }
  }

  /* ---------- toast ---------- */
  function toast(msg) {
    const t = el.toast;
    if (!t) return;
    t.textContent = msg;
    t.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 1800);
  }

  /* ---------- screens ---------- */
  function showScreen(name) {
    S.screen = name;
    el.home.hidden = name !== 'home';
    el.game.hidden = name !== 'game';
    el.summary.hidden = name !== 'summary';
    try { window.scrollTo(0, 0); } catch (e) { /* 무시 */ }
    try { opt.onScreen && opt.onScreen(name); } catch (e) { /* 무시 */ }
  }

  /* ---------- hangul preview ---------- */
  function sylDisplay(word, input, k) {
    const st = word.s[k];
    const lpos = st[0]; const vpos = st[1]; const tpos = st[2];
    const lastPos = (tpos !== null && tpos !== undefined) ? tpos : vpos[vpos.length - 1];
    const complete = input.length > lastPos;
    const l = input[lpos];
    if (l === undefined) return { cls: '', text: '' };
    if (VOWS.indexOf(l) >= 0) return { cls: 'bad', text: '?' };
    const li = L_ALL.indexOf(l);
    if (li < 0) return { cls: 'bad', text: '?' };
    let vStr = null;
    const v0 = input[vpos[0]];
    if (v0 !== undefined) {
      if (VOWS.indexOf(v0) < 0) return { cls: 'bad', text: '?' };
      vStr = v0;
      for (let i = 1; i < vpos.length; i += 1) {
        const vx = input[vpos[i]];
        if (vx === undefined) break;
        if (VOWS.indexOf(vx) < 0) return { cls: 'bad', text: '?' };
        const m = V_MERGE[vStr + vx];
        if (!m) return { cls: 'bad', text: '?' };
        vStr = m;
      }
    }
    let ti = 0;
    if (tpos !== null && tpos !== undefined) {
      const t = input[tpos];
      if (t !== undefined) {
        if (VOWS.indexOf(t) >= 0) return { cls: 'bad', text: '?' };
        ti = T_ALL.indexOf(t);
        if (ti < 0) return { cls: 'bad', text: '?' };
      }
    }
    if (vStr === null) return { cls: 'partial', text: l };
    const vi = V_ALL.indexOf(vStr);
    if (vi < 0) return { cls: 'bad', text: '?' };
    const ch = String.fromCharCode(0xac00 + (li * 21 + vi) * 28 + ti);
    return { cls: complete ? 'filled' : 'partial', text: ch };
  }

  function renderPreview() {
    const word = curWord();
    const box = el.preview;
    let html = '';
    let cursorSet = false;
    if (S.mode === 'ko') {
      box.classList.remove('en');
      word.s.forEach((st, k) => {
        const d = sylDisplay(word, S.input, k);
        let cls = 'sb-pbox' + (d.cls ? ' ' + d.cls : '');
        if (!cursorSet && (d.text === '' || d.cls === 'partial') && S.phase === 'play') { cls += ' cursor'; cursorSet = true; }
        html += `<div class="${cls}" data-syl="${k}">${esc(d.text)}</div>`;
      });
    } else {
      box.classList.add('en');
      word.w.split('').forEach((c, i) => {
        const filled = i < S.input.length;
        let cls = 'sb-pbox' + (filled ? ' filled' : '') + (!filled && !cursorSet && S.phase === 'play' ? ' cursor' : '');
        if (!filled && !cursorSet) cursorSet = true;
        html += `<div class="${cls}">${filled ? esc(S.input[i]) : ''}</div>`;
      });
    }
    box.innerHTML = html;
  }

  function renderSeq() {
    const seqEl = el.seq;
    if (S.mode !== 'ko') { seqEl.hidden = true; seqEl.innerHTML = ''; return; }
    seqEl.hidden = false;
    let html = '';
    curWord().j.forEach((j, i) => {
      const on = i < S.input.length;
      html += `<span class="sb-sc${on ? ' on' : ''}">${on ? esc(S.input[i]) : '·'}</span>`;
    });
    seqEl.innerHTML = html;
  }

  function renderPrompt() {
    const pl = el.promptLine;
    if (S.phase !== 'play') { pl.textContent = T.promptCompare; return; }
    const full = S.input.length >= curSeq().length;
    if (S.mode === 'ko') {
      if (S.input.length === 0) pl.textContent = T.promptKo0;
      else if (full) pl.textContent = T.promptFull;
      else pl.textContent = T.promptNextKo(S.input.length, curSeq().length);
    } else {
      if (S.input.length === 0) pl.textContent = T.promptEn0;
      else if (full) pl.textContent = T.promptFull;
      else pl.textContent = T.promptNextEn(S.input.length, curSeq().length);
    }
  }

  function renderInput() {
    renderPreview();
    renderSeq();
    const full = S.input.length >= curSeq().length;
    el.checkBtn.disabled = !(S.phase === 'play' && full);
    renderPrompt();
  }

  function renderHearts(popIdx) {
    let html = '';
    for (let i = 0; i < HEART_MAX; i += 1) {
      const lost = i >= S.hearts;
      html += `<span class="sb-heart${lost ? ' lost' : ''}${popIdx === i ? ' pop' : ''}">${lost ? '🖤' : '❤️'}</span>`;
    }
    el.hearts.innerHTML = html;
    el.hearts.setAttribute('aria-label', T.heartsAria(S.hearts));
  }

  function renderChips() {
    el.modeChip.textContent = S.mode === 'ko' ? T.modeChipKo : T.modeChipEn;
    el.progress.textContent = `${T.progress} ${S.qIndex + 1} / ${SB_WORDS_PER_LEVEL}`;
    el.score.textContent = T.score(S.score);
    el.combo.textContent = T.combo(S.combo);
    el.combo.classList.toggle('hot', S.combo >= 2);
  }

  function renderAll() { renderChips(); renderHearts(); updateTimerUI(); renderInput(); }

  /* ---------- timer ---------- */
  function stopTimer() { if (S.timerId) { clearInterval(S.timerId); S.timerId = null; } }
  function updateTimerUI() {
    if (!S.timerOn) {
      el.timerRow.classList.add('off');
      el.timerRow.classList.remove('low');
      el.timerText.textContent = `⏱ ${opt.lang === 'ko' ? '타이머 꺼짐' : 'Timer off'}`;
      el.timerFill.style.width = '100%';
      return;
    }
    el.timerRow.classList.remove('off');
    const secs = Math.max(0, Math.ceil(S.timeLeft));
    el.timerText.textContent = opt.lang === 'ko' ? `⏱ ${secs}초` : `⏱ ${secs}s`;
    el.timerFill.style.width = `${Math.max(0, Math.min(100, (S.timeLeft / TIMER_SECONDS) * 100))}%`;
    el.timerRow.classList.toggle('low', S.timeLeft <= 5.05);
  }
  function startTimer() {
    stopTimer();
    S.timeLeft = TIMER_SECONDS;
    updateTimerUI();
    if (!S.timerOn) return;
    const tok = S.token;
    S.timerId = setInterval(() => {
      if (tok !== S.token || S.phase !== 'play') { stopTimer(); return; }
      S.timeLeft -= 0.1;
      if (S.timeLeft <= 0) { S.timeLeft = 0; updateTimerUI(); stopTimer(); fail('timeout'); return; }
      updateTimerUI();
    }, 100);
  }

  /* ---------- input ---------- */
  function shake() {
    const pc = el.previewCard;
    pc.classList.remove('shake');
    void pc.offsetWidth;
    pc.classList.add('shake');
  }
  function pressKey(k) {
    if (S.phase !== 'play') return;
    if (S.mode === 'ko') { if (CONS.indexOf(k) < 0 && VOWS.indexOf(k) < 0) return; }
    else if (!/^[a-z]$/.test(k)) return;
    const max = curSeq().length;
    if (S.input.length >= max) { toast(T.toastFull); shake(); return; }
    S.input.push(k);
    sfxTap();
    renderInput();
  }
  function erase() {
    if (S.phase !== 'play') return;
    if (S.input.length === 0) { shake(); return; }
    S.input.pop();
    sfxTap();
    renderInput();
  }

  function check() {
    if (S.phase !== 'play') return;
    const expected = curSeq();
    if (S.input.length < expected.length) return;
    let ok = true;
    for (let i = 0; i < expected.length; i += 1) { if (S.input[i] !== expected[i]) { ok = false; break; } }
    if (ok) success(); else fail('wrong');
  }

  /* ---------- correct (with optional speech bonus) ---------- */
  function bonusMessage() {
    if (S.bonusState === 'listening') return T.bonusListening;
    if (S.bonusState === 'hit') return T.bonusHit;
    if (S.bonusState === 'miss') return S.bonusHeard ? T.bonusMiss(S.bonusHeard) : T.bonusNoSpeech;
    if (S.bonusState === 'err') return T.bonusErr;
    return '';
  }
  function renderCorrectCard() {
    const word = curWord();
    const last = S.qIndex >= SB_WORDS_PER_LEVEL - 1;
    const seqTxt = S.mode === 'ko' ? word.j.join(' ') : word.w.split('').join('-');
    const bonusCls = S.bonusState === 'listening' ? ' listening' : (S.bonusState === 'hit' ? ' done' : '');
    const bonusLabel = S.bonusState === 'hit' ? T.bonusHit : T.bonusBtn;
    el.overlay.innerHTML = `
      <div class="sb-correct-card" role="dialog" aria-modal="true" ${tid('correct-card')}>
        <div class="sb-cc-check">✓</div>
        <div class="sb-cc-title" ${tid('correct-title')}>${esc(T.ccCorrect)}</div>
        <div class="sb-cc-gain" ${tid('correct-gain')}>${esc(T.ccGain(S.lastGain))}</div>
        ${S.combo >= 2 ? `<div class="sb-cc-combo" ${tid('correct-combo')}>${esc(T.ccCombo(S.combo))}</div>` : ''}
        <div class="sb-cc-word">${esc(word.w)}<small>${esc(seqTxt)}</small></div>
        <button type="button" class="sb-bonus-btn${bonusCls}" data-sb="bonus" ${tid('bonus-btn')} aria-pressed="${S.bonusState === 'listening'}">${esc(bonusLabel)}</button>
        <div class="sb-bonus-sub">${esc(T.bonusSub)}</div>
        ${bonusMessage() ? `<div class="sb-bonus-msg" ${tid('bonus-msg')}>${esc(bonusMessage())}</div>` : ''}
        <div class="sb-cc-next">
          <button type="button" class="sb-big-btn green" data-sb="next" ${tid('next-btn')}>${esc(last ? T.nextResult : T.next)}</button>
        </div>
      </div>`;
    el.overlay.hidden = false;
  }

  function stopBonus() {
    if (bonusTimer) { clearTimeout(bonusTimer); bonusTimer = 0; }
    if (recog) { try { recog.stop(); } catch (e) { /* 무시 */ } }
    recogActive = false;
    try { opt.onMic && opt.onMic(false); } catch (e) { /* 무시 */ }
  }

  function startBonus() {
    if (S.phase !== 'correct') return;
    if (S.bonusState === 'listening') return; // already listening
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      S.bonusState = 'err';
      S.bonusHeard = '';
      renderCorrectCard();
      toast(T.bonusUnsupported);
      return;
    }
    try {
      const word = curWord();
      recog = new SR();
      recog.lang = S.mode === 'ko' ? 'ko-KR' : 'en-US';
      recog.interimResults = false;
      recog.maxAlternatives = 5;
      recog.continuous = false;
      const norm = (s) => (S.mode === 'ko'
        ? String(s || '').replace(/[\s.,!?~'"“”‘’]/g, '')
        : String(s || '').toLowerCase().replace(/[^a-z]/g, ''));
      recog.onresult = (ev) => {
        const list = [];
        try { const res = ev.results[0]; for (let i = 0; i < res.length; i += 1) list.push(res[i].transcript); } catch (e) { /* 무시 */ }
        const hit = list.some((t) => norm(t) === norm(word.w));
        if (hit) { S.bonusState = 'hit'; S.bonusHeard = ''; sfxCorrect(1); }
        else { S.bonusState = 'miss'; S.bonusHeard = String(list[0] || '').slice(0, 40); }
        if (S.phase === 'correct') renderCorrectCard();
      };
      recog.onerror = (ev) => {
        recogActive = false;
        try { opt.onMic && opt.onMic(false); } catch (e) { /* 무시 */ }
        const code = String((ev && ev.error) || '');
        if (code === 'no-speech' || code === 'aborted') {
          S.bonusState = 'miss'; S.bonusHeard = '';
        } else {
          S.bonusState = 'err';
        }
        if (S.phase === 'correct') renderCorrectCard();
      };
      recog.onend = () => {
        recogActive = false;
        try { opt.onMic && opt.onMic(false); } catch (e) { /* 무시 */ }
        if (S.bonusState === 'listening' && S.phase === 'correct') {
          S.bonusState = 'miss'; S.bonusHeard = '';
          renderCorrectCard();
        }
      };
      S.bonusState = 'listening';
      S.bonusHeard = '';
      recogActive = true;
      try { opt.onMic && opt.onMic(true); } catch (e) { /* 무시 */ }
      renderCorrectCard();
      recog.start();
      bonusTimer = setTimeout(() => { if (recogActive) { try { recog.stop(); } catch (e) { /* 무시 */ } } }, 8000);
    } catch (err) {
      recogActive = false;
      S.bonusState = 'err';
      if (S.phase === 'correct') renderCorrectCard();
      toast(T.bonusErr);
    }
  }

  function success() {
    S.phase = 'correct';
    stopTimer();
    S.combo += 1;
    if (S.combo > S.bestCombo) S.bestCombo = S.combo;
    S.answered += 1;
    S.correct += 1;
    const gain = 10 + Math.min(S.combo - 1, 5) * 2;
    S.score += gain;
    S.lastGain = gain;
    sfxCorrect(S.combo);
    S.bonusState = 'idle';
    S.bonusHeard = '';
    renderChips();
    renderPrompt();
    renderCorrectCard();
  }

  function nextQuestion() {
    if (S.phase !== 'correct') return;
    stopBonus();
    el.overlay.hidden = true;
    el.overlay.innerHTML = '';
    if (S.qIndex >= SB_WORDS_PER_LEVEL - 1) { showSummary('clear'); return; }
    S.qIndex += 1;
    enterQuestion();
  }

  /* ---------- wrong / timeout feedback ---------- */
  function fail(reason) {
    if (S.phase !== 'play') return;
    S.phase = 'feedback';
    stopTimer();
    const word = curWord();
    const expected = curSeq();
    S.combo = 0;
    S.answered += 1;
    S.hearts = Math.max(0, S.hearts - 1);
    S.missed.push({ mode: S.mode, w: word.w, input: S.input.slice(), expected: expected.slice(), reason, mean: word.mean });
    sfxWrong();
    renderHearts(S.hearts);
    renderChips();
    shake();
    renderInput();
    el.promptLine.textContent = T.promptCompare;
    renderFeedback(reason, word, expected);
  }

  function exampleHTML(word) {
    return `${esc(word.exPre)}<span class="sb-blank">${'＿'.repeat(word.w.length)}</span>${esc(word.exPost)}`;
  }

  function renderFeedback(reason, word, expected) {
    const box = el.feedback;
    const unit = S.mode === 'ko' ? T.unitKo : T.unitEn;
    let firstBad = -1;
    let badCount = 0;
    let chips = '';
    expected.forEach((c, i) => {
      const u = S.input[i];
      if (u === c) {
        chips += `<div class="sb-dchip ok">${esc(c)}</div>`;
      } else {
        badCount += 1;
        if (firstBad < 0) firstBad = i;
        chips += `<div class="sb-dchip bad"><b>${esc(u === undefined ? '·' : u)}</b><i>→</i><b class="sb-okc">${esc(c)}</b></div>`;
      }
    });
    let msg;
    if (badCount === 0) msg = T.fbTimeMsg;
    else if (reason === 'timeout') msg = T.fbTimeoutMsg(firstBad + 1, unit);
    else msg = T.fbWrongMsg(firstBad + 1, unit, S.input[firstBad] === undefined ? T.sumNone2 : S.input[firstBad], expected[firstBad], badCount > 1 ? badCount - 1 : 0);
    const last = S.hearts <= 0 || S.qIndex >= SB_WORDS_PER_LEVEL - 1;
    const meanTxt = S.mode === 'ko'
      ? (opt.lang === 'ko' ? `${word.mean} <small style="font-weight:800;color:#8A6D1F">(${esc(word.en)})</small>` : `<span>${esc(word.en)}</span>`)
      : `${esc(word.mean)}`;
    box.innerHTML = `
      <div class="sb-fb-head" ${tid('fb-head')}>${esc(reason === 'timeout' ? T.fbTimeout : T.fbWrong)}</div>
      <div class="sb-fb-answer">${esc(T.fbAnswer)} <b class="sb-fb-word" ${tid('fb-word')}>${esc(word.w)}</b><span class="sb-fb-jamo">${esc(expected.join(S.mode === 'ko' ? ' · ' : ' - '))}</span></div>
      <div class="sb-fb-diff" ${tid('diff')}>${chips}</div>
      <div class="sb-fb-msg" ${tid('diff-msg')}>${esc(msg)}</div>
      <div class="sb-fb-extra">${T.hintMean} <b>${meanTxt}</b><br>${T.hintEx} ${exampleHTML(word)}${S.mode === 'en' && word.exKo ? ` <span class="sb-exko">(${esc(word.exKo)})</span>` : ''}</div>
      <button type="button" class="sb-big-btn green" data-sb="nextfb" ${tid('next-btn')}>${esc(last ? T.fbResult : T.fbNext)}</button>`;
    box.hidden = false;
    el.keyboard.hidden = true;
    el.actions.hidden = true;
  }

  function nextFromFeedback() {
    if (S.phase !== 'feedback') return;
    el.feedback.hidden = true;
    el.feedback.innerHTML = '';
    el.keyboard.hidden = false;
    el.actions.hidden = false;
    if (S.hearts <= 0) { showSummary('gameover'); return; }
    if (S.qIndex >= SB_WORDS_PER_LEVEL - 1) { showSummary('clear'); return; }
    S.qIndex += 1;
    enterQuestion();
  }

  /* ---------- hints ---------- */
  function showMeaning() {
    const word = curWord();
    const hb = el.hintBox;
    if (S.hintMode === 'mean') { hb.hidden = true; S.hintMode = null; el.meaningBtn.classList.remove('on'); return; }
    S.hintMode = 'mean';
    const body = S.mode === 'ko'
      ? (opt.lang === 'ko' ? `${esc(word.mean)} <span class="sb-exko">(${esc(word.en)})</span>` : esc(word.en))
      : `${esc(word.mean)}`;
    hb.innerHTML = `<b>${esc(T.hintMean)}</b> · ${body}`;
    hb.hidden = false;
    el.meaningBtn.classList.add('on');
    el.exampleBtn.classList.remove('on');
  }
  function showExample() {
    const word = curWord();
    const hb = el.hintBox;
    if (S.hintMode === 'ex') { hb.hidden = true; S.hintMode = null; el.exampleBtn.classList.remove('on'); return; }
    S.hintMode = 'ex';
    hb.innerHTML = `<b>${esc(T.hintEx)}</b> · ${exampleHTML(word)}${S.mode === 'en' && word.exKo ? `<br><span class="sb-exko">${esc(word.exKo)}</span>` : ''}<div class="sb-exnote">${esc(T.hintExNote)}</div>`;
    hb.hidden = false;
    el.exampleBtn.classList.add('on');
    el.meaningBtn.classList.remove('on');
    playClip('e', 1);
  }

  /* ---------- question flow ---------- */
  function enterQuestion() {
    S.token += 1;
    S.phase = 'play';
    S.input = [];
    S.hintMode = null;
    S.bonusState = 'idle';
    S.bonusHeard = '';
    el.hintBox.hidden = true;
    el.hintBox.innerHTML = '';
    el.feedback.hidden = true;
    el.feedback.innerHTML = '';
    el.keyboard.hidden = false;
    el.actions.hidden = false;
    el.overlay.hidden = true;
    el.overlay.innerHTML = '';
    el.meaningBtn.classList.remove('on');
    el.exampleBtn.classList.remove('on');
    showKeyboardForMode();
    renderAll();
    startTimer();
    const lb = el.listenBtn;
    lb.classList.remove('pulse');
    void lb.offsetWidth;
    lb.classList.add('pulse');
    const tok = S.token;
    setTimeout(() => { if (tok === S.token && S.phase === 'play') playClip('w', 1); }, 200);
  }

  function startGame() {
    initAudioCtx();
    S.token += 1;
    stopBonus();
    S.qIndex = 0;
    S.hearts = HEART_MAX;
    S.combo = 0;
    S.bestCombo = 0;
    S.score = 0;
    S.answered = 0;
    S.correct = 0;
    S.missed = [];
    S.startedAt = Date.now();
    S.endedAt = 0;
    S.completedSent = false;
    showScreen('game');
    enterQuestion();
  }

  function goHome() {
    S.token += 1;
    stopTimer();
    stopBonus();
    stopClip();
    el.overlay.hidden = true;
    el.overlay.innerHTML = '';
    S.phase = 'idle';
    showScreen('home');
  }

  function buildPayload() {
    const durationSec = Math.max(0, Math.round(((S.endedAt || Date.now()) - S.startedAt) / 1000));
    const accuracy = S.answered ? Math.round((S.correct / S.answered) * 100) : 0;
    const wrongItems = S.missed.map((m) => ({
      item: m.w,
      answer: m.expected.join(m.mode === 'ko' ? ' ' : ''),
      given: m.input.length ? m.input.join(m.mode === 'ko' ? ' ' : '') : (m.reason === 'timeout' ? '' : ''),
    }));
    return {
      mode: S.mode, level: S.level,
      score: S.score, correct: S.correct, answered: S.answered, total: S.answered,
      accuracy, bestCombo: S.bestCombo, durationSec, seconds: durationSec,
      wordCount: SB_WORDS_PER_LEVEL, reached: S.qIndex + 1,
      summaryKind: S.summaryKind, missed: S.missed.slice(), wrongItems,
    };
  }

  function showSummary(kind) {
    stopTimer();
    stopBonus();
    stopClip();
    S.phase = 'summary';
    S.summaryKind = kind;
    S.endedAt = Date.now();
    el.overlay.hidden = true;
    el.overlay.innerHTML = '';
    el.feedback.hidden = true;
    const n = SB_WORDS_PER_LEVEL;
    const acc = S.answered ? Math.round((S.correct / S.answered) * 100) : 0;
    el.sumEmoji.textContent = kind === 'clear' ? '🏆' : '💪';
    el.sumTitle.textContent = kind === 'clear' ? T.sumClearT(n) : T.sumOverT;
    el.sumSub.textContent = T.sumSub(S.mode === 'ko' ? T.modeChipKo : T.modeChipEn, S.correct);
    el.sumScore.textContent = String(S.score);
    el.sumCorrect.textContent = `${S.correct} / ${S.answered}`;
    el.sumAcc.textContent = `${acc}%`;
    el.sumCombo.textContent = String(S.bestCombo);
    let listHtml = '';
    if (S.missed.length === 0) {
      el.missedBox.classList.add('empty');
      listHtml = `<li class="sb-miss-none">${esc(T.sumNone)}</li>`;
    } else {
      el.missedBox.classList.remove('empty');
      S.missed.forEach((m) => {
        const src = SB_WORDS[m.mode].filter((x) => x.w === m.w)[0];
        const yourAns = m.input.length ? m.input.join(m.mode === 'ko' ? ' ' : '') : (m.reason === 'timeout' ? T.sumTimeout : T.sumNone2);
        const right = m.expected.join(m.mode === 'ko' ? ' ' : '');
        const mm = src ? (m.mode === 'ko' ? (opt.lang === 'ko' ? `${src.mean} (${src.en})` : src.en) : src.mean) : '';
        listHtml += `<li class="sb-miss-item"><div class="sb-mi-main"><div class="sb-mw">${esc(m.w)}</div><div class="sb-mj">${esc(T.sumRight)}: ${esc(right)}</div><div class="sb-myans">${esc(T.sumMine)}: ${esc(yourAns)}${m.reason === 'timeout' ? esc(T.sumTimeoutMark) : ''}</div></div><div class="sb-mm">${esc(mm)}</div></li>`;
      });
    }
    el.missedList.innerHTML = listHtml;
    showScreen('summary');
    if (!S.completedSent) {
      S.completedSent = true;
      try { opt.onComplete && opt.onComplete(buildPayload()); } catch (e) { /* 무시 */ }
    }
  }

  /* ---------- on-screen keyboard ---------- */
  function buildKeyboards() {
    let html = '<div class="sb-kb-ko">';
    html += `<div class="sb-klabel">${opt.lang === 'ko' ? '자음 19' : 'Consonants 19'}</div>`;
    [['ㄱ', 'ㄴ', 'ㄷ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅅ'], ['ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ']].forEach((arr) => {
      html += '<div class="sb-krow">';
      arr.forEach((j) => { html += `<button type="button" class="sb-key" data-sb="key" data-key="${j}" ${tid('key-' + j)} aria-label="${j}">${j}</button>`; });
      html += '</div>';
    });
    html += '<div class="sb-krow dbl">';
    ['ㄲ', 'ㄸ', 'ㅃ', 'ㅆ', 'ㅉ'].forEach((j) => { html += `<button type="button" class="sb-key" data-sb="key" data-key="${j}" ${tid('key-' + j)} aria-label="${j}">${j}</button>`; });
    html += '</div>';
    html += `<div class="sb-klabel">${opt.lang === 'ko' ? '모음 12 · 겹모음은 두 번! ㅗ+ㅏ=ㅘ · ㅡ+ㅣ=ㅢ' : 'Vowels 12 · compound vowels take two taps! ㅗ+ㅏ=ㅘ · ㅡ+ㅣ=ㅢ'}</div>`;
    [['ㅏ', 'ㅑ', 'ㅓ', 'ㅕ', 'ㅗ', 'ㅛ'], ['ㅜ', 'ㅠ', 'ㅡ', 'ㅣ', 'ㅐ', 'ㅔ']].forEach((arr) => {
      html += '<div class="sb-krow v">';
      arr.forEach((j) => { html += `<button type="button" class="sb-key vow" data-sb="key" data-key="${j}" ${tid('key-' + j)} aria-label="${j}">${j}</button>`; });
      html += '</div>';
    });
    html += '</div>';
    html += '<div class="sb-kb-en" hidden>';
    const L = 'abcdefghijklmnopqrstuvwxyz'.split('');
    for (let r = 0; r < 4; r += 1) {
      html += '<div class="sb-krow en">';
      L.slice(r * 7, r * 7 + 7).forEach((c) => { html += `<button type="button" class="sb-key let" data-sb="key" data-key="${c}" ${tid('key-' + c)} aria-label="${c}">${c}</button>`; });
      html += '</div>';
    }
    html += '</div>';
    el.keyboard.innerHTML = html;
  }
  function showKeyboardForMode() {
    const ko = el.keyboard.querySelector('.sb-kb-ko');
    const en = el.keyboard.querySelector('.sb-kb-en');
    if (ko) ko.hidden = S.mode !== 'ko';
    if (en) en.hidden = S.mode !== 'en';
  }

  /* ---------- home controls ---------- */
  function syncHome() {
    root.querySelectorAll('[data-sb="mode"]').forEach((b) => {
      const on = b.getAttribute('data-mode') === S.mode;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    root.querySelectorAll('[data-sb="level"]').forEach((b) => {
      const on = b.getAttribute('data-level') === S.level;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    const tb = root.querySelector('[data-sb="timer"]');
    if (tb) {
      tb.classList.toggle('on', S.timerOn);
      tb.setAttribute('aria-checked', S.timerOn ? 'true' : 'false');
      const tx = q('timer-toggle-text');
      if (tx) tx.textContent = S.timerOn ? T.timerOnSub : T.timerOffSub;
    }
  }
  function setMode(m) { S.mode = m === 'en' ? 'en' : 'ko'; syncHome(); }
  function setLevel(l) { S.level = SB_LEVEL_KEYS.includes(l) ? l : 'easy'; syncHome(); }
  function setTimerOn(on) { S.timerOn = !!on; syncHome(); }

  /* ---------- events (delegation) ---------- */
  function onClick(ev) {
    const btn = ev.target && ev.target.closest ? ev.target.closest('[data-sb]') : null;
    if (!btn || !root.contains(btn)) return;
    const act = btn.getAttribute('data-sb');
    if (act === 'mode') { initAudioCtx(); setMode(btn.getAttribute('data-mode')); return; }
    if (act === 'level') { initAudioCtx(); setLevel(btn.getAttribute('data-level')); return; }
    if (act === 'timer') { initAudioCtx(); setTimerOn(!S.timerOn); return; }
    if (act === 'start') { btn.blur(); startGame(); return; }
    if (act === 'home') { goHome(); return; }
    if (act === 'listen') { initAudioCtx(); playClip('w', 1); return; }
    if (act === 'replay') { initAudioCtx(); playClip('w', 1); return; }
    if (act === 'slow') { initAudioCtx(); playClip('w', 0.7); toast(T.toastSlow); return; }
    if (act === 'meaning') { showMeaning(); return; }
    if (act === 'example') { initAudioCtx(); showExample(); return; }
    if (act === 'key') { btn.blur(); initAudioCtx(); pressKey(btn.getAttribute('data-key')); return; }
    if (act === 'erase') { btn.blur(); erase(); return; }
    if (act === 'check') { btn.blur(); initAudioCtx(); check(); return; }
    if (act === 'nextfb') { btn.blur(); nextFromFeedback(); return; }
    if (act === 'bonus') { initAudioCtx(); startBonus(); return; }
    if (act === 'next') { btn.blur(); nextQuestion(); return; }
    if (act === 'retry') { btn.blur(); startGame(); return; }
    if (act === 'tohome') { btn.blur(); goHome(); return; }
    // 🔁 2027-01-01 다음 1판 바로 하기 — 이번 모드(한국어/English)의 타이핑 배틀 솔로 연습으로 이어진다.
    if (act === 'nextgame') { btn.blur(); window.location.href = (S.mode === 'en' ? '/english-battle/typing' : '/korean-battle/typing') + '?level=beginner'; return; }
  }

  function onKey(e) {
    if (destroyed || S.screen !== 'game') return;
    const tg = e.target;
    if (tg && /^(INPUT|TEXTAREA|SELECT)$/.test(tg.tagName || '')) return;
    if (tg && tg.isContentEditable) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.isComposing) return;
    const k = e.key;
    if (k === 'Backspace') { e.preventDefault(); erase(); return; }
    if (k === 'Enter') {
      if (S.phase === 'play') { e.preventDefault(); check(); }
      else if (S.phase === 'feedback') { e.preventDefault(); nextFromFeedback(); }
      else if (S.phase === 'correct') { e.preventDefault(); nextQuestion(); }
      return;
    }
    if (S.phase !== 'play') return;
    if (S.mode === 'en') {
      if (k.length === 1) { const c = k.toLowerCase(); if (c >= 'a' && c <= 'z') { e.preventDefault(); pressKey(c); } }
      return;
    }
    if (k.length !== 1) return;
    if (VOWS.indexOf(k) >= 0 || CONS.indexOf(k) >= 0) { e.preventDefault(); pressKey(k); return; }
    if (k >= '가' && k <= '힣') { e.preventDefault(); decomp(k).forEach(pressKey); return; }
    if (QWERTY[k]) { e.preventDefault(); pressKey(QWERTY[k]); return; }
  }
  function onCompositionEnd(e) {
    if (destroyed || S.screen !== 'game' || S.mode !== 'ko' || S.phase !== 'play') return;
    const t = e.data || '';
    for (let i = 0; i < t.length; i += 1) {
      const ch = t.charAt(i);
      if (ch >= '가' && ch <= '힣') decomp(ch).forEach(pressKey);
      else if (CONS.indexOf(ch) >= 0 || VOWS.indexOf(ch) >= 0) pressKey(ch);
    }
  }

  root.addEventListener('click', onClick);
  window.addEventListener('keydown', onKey, false);
  window.addEventListener('compositionend', onCompositionEnd, false);

  buildKeyboards();
  syncHome();
  renderHearts();
  showScreen('home');

  // QA·디버그용 핸들 (테스트·검증 전용)
  try {
    window.__spellingBee = Object.assign(window.__spellingBee || {}, {
      mountId: Math.random().toString(36).slice(2, 8),
      state: S, opt,
      words: wordsOf, curWord: () => curWord(), curSeq: () => curSeq(),
      clipUrl: (sfx) => clipUrl(sfx || 'w'),
      start: () => startGame(),
      goHome: () => goHome(),
      pressKey: (k) => pressKey(k),
      check: () => check(),
      next: () => (S.phase === 'correct' ? nextQuestion() : nextFromFeedback()),
      bonus: () => startBonus(),
      setMode: (m) => setMode(m),
      setLevel: (l) => setLevel(l),
    });
  } catch (e) { /* 무시 */ }

  return {
    destroy() {
      destroyed = true;
      stopTimer();
      stopBonus();
      stopClip();
      try { root.removeEventListener('click', onClick); } catch (e) { /* 무시 */ }
      try { window.removeEventListener('keydown', onKey, false); } catch (e) { /* 무시 */ }
      try { window.removeEventListener('compositionend', onCompositionEnd, false); } catch (e) { /* 무시 */ }
      try { root.innerHTML = ''; } catch (e) { /* 무시 */ }
    },
    getState: () => S,
  };
}

export default mountSpellingBee;
