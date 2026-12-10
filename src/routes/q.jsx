import { useCallback, useEffect, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { logQuizEvent } from "@/lib/quiz-funnel";

// 광고 전용 8초 한국어 퀴즈 랜딩 — https://battlelingo.com/q
// 쇼츠 광고("90%가 틀림")를 누른 사람이 3초 안에 "아, 퀴즈구나"를 느끼고 바로 풀게 만드는 한 장.
// 로그인 없이 처음부터 끝까지 동작하고, 결과 화면에서 실제 게임으로 보낸다.
export const Route = createFileRoute("/q")({
  head: () => ({
    meta: [
      { title: "90% of learners fail this Korean quiz · BATTLE LINGO" },
      {
        name: "description",
        content:
          "One blank, four choices. Take the Korean quiz — then play the real Korean–English battle game free.",
      },
      { property: "og:type", content: "website" },
      { property: "og:site_name", content: "BATTLE LINGO" },
      { property: "og:title", content: "90% of learners fail this Korean quiz" },
      {
        property: "og:description",
        content: "One blank. Four choices. Can you get 3 out of 3?",
      },
      { property: "og:url", content: "https://battlelingo.com/q" },
      { property: "og:image", content: OG_IMAGE },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { property: "og:image:alt", content: "90% of learners fail this Korean quiz · one blank, four choices, 8 seconds · battlelingo.com/q" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      { rel: "canonical", href: "https://battlelingo.com/q" },
      { rel: "preload", href: FONTS[700], as: "font", type: "font/woff2", crossOrigin: "anonymous" },
      { rel: "preload", href: FONTS[400], as: "font", type: "font/woff2", crossOrigin: "anonymous" },
    ],
  }),
  component: QuizLanding,
});

const CTA_URL = "https://battlelingo.com/?utm_source=ad_quiz&utm_medium=landing";
const SHARE_URL = "https://battlelingo.com/q";
const SECONDS = 8;
const ICON =
  "https://base44.app/api/apps/6b1145ffc3b0a43102d7144f/files/mp/public/6b1145ffc3b0a43102d7144f/7a523c20f50041c1219b7c7973208d9a_battlelingo-icon-512x512.png";
const OG_IMAGE =
  "https://media.base44.com/images/public/6b1145ffc3b0a43102d7144f/7252c64ec2ea46f4521bef48f4714cb1_q-og-1200x630.png";
// 이 페이지에 쓰인 글자만 잘라낸 Noto Sans KR(정적 400/700/900). 기기별 두께 차이를 없앤다.
const FONTS = {
  400: "https://media.base44.com/files/public/6b1145ffc3b0a43102d7144f/14dbf66a2d9e20b827389230c8ca5743_q-400.woff2",
  700: "https://media.base44.com/files/public/6b1145ffc3b0a43102d7144f/5929cc9833d423b43d9b945bed53d2d2_q-700.woff2",
  900: "https://media.base44.com/files/public/6b1145ffc3b0a43102d7144f/ee49bf3704f912488e19028134bca1a3_q-900.woff2",
};

const QUIZ = [
  {
    sentence: ["저는 아침마다 커피를 ", "."],
    options: [
      { ko: "마셔요", en: "drink", ok: true },
      { ko: "먹어요", en: "eat" },
      { ko: "자요", en: "sleep" },
      { ko: "가요", en: "go" },
    ],
    answer: "마셔요",
    reason: "Drinks take 마시다 (to drink) — coffee is never “eaten” in Korean.",
    example: "저는 아침마다 커피를 마셔요.",
    translation: "I drink coffee every morning.",
    roman: "jeo-neun a-chim-ma-da keo-pi-reul ma-syeo-yo",
  },
  {
    sentence: ["사과 세 ", " 주세요."],
    options: [
      { ko: "개", en: "things", ok: true },
      { ko: "명", en: "people" },
      { ko: "마리", en: "animals" },
      { ko: "권", en: "books" },
    ],
    answer: "개",
    reason: "개 counts everyday objects like fruit — 사과 세 개 = three apples.",
    example: "사과 세 개 주세요.",
    translation: "Three apples, please.",
    roman: "sa-gwa se gae ju-se-yo",
  },
  {
    sentence: ["어제 비가 ", "."],
    options: [
      { ko: "왔어요", en: "came", ok: true },
      { ko: "갔어요", en: "went" },
      { ko: "탔어요", en: "rode" },
      { ko: "샀어요", en: "bought" },
    ],
    answer: "왔어요",
    reason: "Korean rain “comes” (비가 오다). It never “falls”, and it never “goes”.",
    example: "어제 비가 왔어요.",
    translation: "It rained yesterday.",
    roman: "eo-je bi-ga wa-sseo-yo",
  },
];

const VERDICT = [
  "Tough round — but that is exactly where everyone starts.",
  "That is where most learners start. The real game fixes it fast.",
  "Strong! One slip away from a perfect run.",
  "Perfect score. You are ready for the arena.",
];

function fire(event, extra) {
  try {
    logQuizEvent({ data: { event, ...extra } }).catch(() => {});
  } catch {
    /* 집계 실패는 화면을 막지 않는다. */
  }
}

function QuizLanding() {
  const [phase, setPhase] = useState("ask"); // ask → reveal → done
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState(null);
  const [timeout, setTimeoutFlag] = useState(false);
  const [score, setScore] = useState(0);
  const [log, setLog] = useState([]);
  const [left, setLeft] = useState(SECONDS * 1000);
  const [copied, setCopied] = useState("");
  const deadlineRef = useRef(0);
  const startedRef = useRef(false);
  const navigatingRef = useRef(false);

  const question = QUIZ[index];

  useEffect(() => {
    // 광고 랜딩은 영어 문서다(루트 문서 기본값은 ko). 화면 낭독기·검색엔진에 맞춰 잠시 바꾼다.
    const prevLang = document.documentElement.lang;
    document.documentElement.lang = "en";
    if (!startedRef.current) {
      startedRef.current = true;
      fire("quiz_started");
    }
    return () => {
      document.documentElement.lang = prevLang || "ko";
    };
  }, []);

  // 문항이 바뀔 때마다 8초 시계를 새로 건다. 시간이 다 되면 자동 오답.
  useEffect(() => {
    if (phase !== "ask") return undefined;
    setLeft(SECONDS * 1000);
    let tick = null;
    // 문장을 눈에 담을 아주 짧은 여유(0.6초) 뒤에 8초 시계가 실제로 흐른다.
    const start = setTimeout(() => {
      deadlineRef.current = Date.now() + SECONDS * 1000;
      tick = setInterval(() => {
        const remain = deadlineRef.current - Date.now();
        if (remain <= 0) {
          clearInterval(tick);
          setLeft(0);
          setPicked(null);
          setTimeoutFlag(true);
          setPhase("reveal");
          fire("quiz_answered", { q: index, ok: false });
        } else {
          setLeft(remain);
        }
      }, 90);
    }, 600);
    return () => {
      clearTimeout(start);
      if (tick) clearInterval(tick);
    };
  }, [phase, index]);

  const answer = useCallback(
    (option) => {
      if (phase !== "ask") return;
      const correct = Boolean(option.ok);
      setPicked(option.ko);
      setTimeoutFlag(false);
      setPhase("reveal");
      if (correct) setScore((value) => value + 1);
      setLog((rows) => [...rows, { ko: option.ko, correct, answer: question.answer }]);
      fire("quiz_answered", { q: index, ok: correct });
    },
    [phase, index, question],
  );

  const next = () => {
    if (index + 1 < QUIZ.length) {
      setIndex((value) => value + 1);
      setPicked(null);
      setTimeoutFlag(false);
      setPhase("ask");
      return;
    }
    setPhase("done");
    fire("quiz_finished", { score });
  };

  const share = async () => {
    const text = `I got ${score}/${QUIZ.length} on the Korean quiz 🇰🇷 Can you beat me?`;
    try {
      if (navigator.share) {
        await navigator.share({ title: "Korean quiz · BATTLE LINGO", text, url: SHARE_URL });
        return;
      }
      await navigator.clipboard.writeText(`${text} ${SHARE_URL}`);
      setCopied("Copied! Paste it anywhere.");
    } catch {
      setCopied(SHARE_URL);
    }
  };

  const goPlay = async (event) => {
    event.preventDefault();
    if (navigatingRef.current) return;
    navigatingRef.current = true;
    // 집계 요청은 한 번만 보내고, 응답(또는 0.8초) 뒤에 이동한다 — 이동이 요청을 끊지 않게.
    try {
      await Promise.race([
        logQuizEvent({ data: { event: "cta_clicked" } }),
        new Promise((resolve) => setTimeout(resolve, 800)),
      ]);
    } catch {
      /* 집계 실패는 이동을 막지 않는다. */
    }
    window.location.href = CTA_URL;
    // 이동이 실제로 일어나지 않았을 때(브라우저가 막은 경우 등) 버튼이 다시 살아나게 한다.
    setTimeout(() => {
      navigatingRef.current = false;
    }, 1500);
  };

  const restart = () => {
    setIndex(0);
    setScore(0);
    setLog([]);
    setPicked(null);
    setTimeoutFlag(false);
    setCopied("");
    setPhase("ask");
    fire("quiz_started");
  };

  const revealCorrect = phase === "reveal" && !timeout;
  const pct = Math.max(0, Math.min(100, (left / (SECONDS * 1000)) * 100));
  const urgent = left <= 2000;

  return (
    <div className="q5">
      <style>{css}</style>
      <div className="q5-bg" aria-hidden="true">
        <span className="glow g1" />
        <span className="glow g2" />
        <span className="grid" />
      </div>

      <main className="q5-wrap">
        <header className="q5-top">
          <img src={ICON} alt="" width="26" height="26" />
          <b>BATTLE LINGO</b>
          <span className="pill">FREE · NO SIGNUP</span>
        </header>

        {phase !== "done" ? (
          <>
            <div className="q5-hero">
              <p className="chip">
                <span className="dot" aria-hidden="true" />
                KOREAN QUIZ
              </p>
              <h1>
                <em>90%</em> of learners fail this Korean quiz
              </h1>
            </div>

            <section className={`card ${phase === "reveal" ? "is-open" : ""}`}>
              <div className="card-top">
                <span className="qcount">
                  Q{index + 1}
                  <i>/{QUIZ.length}</i>
                </span>
                <span className="dots" aria-hidden="true">
                  {QUIZ.map((item, i) => (
                    <i key={item.answer} className={i < index ? "done" : i === index ? "on" : ""} />
                  ))}
                </span>
                <span className={`timer ${urgent && phase === "ask" ? "urgent" : ""}`}>
                  {phase === "ask" ? (left / 1000).toFixed(1) : timeout ? "0.0" : "✓"}
                  {phase === "ask" && <small>s</small>}
                </span>
              </div>
              <div className="bar" aria-hidden="true">
                <span style={{ width: `${phase === "ask" ? pct : 0}%` }} className={urgent ? "hot" : ""} />
              </div>

              <p className="ask">Fill in the blank</p>
              <p className="sentence">
                {question.sentence[0]}
                <b className={`blank ${phase === "reveal" ? (revealCorrect ? "good" : "bad") : ""}`}>
                  {phase === "reveal" ? question.answer : ""}
                </b>
                {question.sentence[1]}
              </p>

              <div className="opts" role="group" aria-label="Choose the answer">
                {question.options.map((option) => {
                  const state =
                    phase === "reveal"
                      ? option.ok
                        ? "ok"
                        : option.ko === picked
                          ? "no"
                          : "dim"
                      : "";
                  return (
                    <button
                      key={option.ko}
                      type="button"
                      className={`opt ${state}`}
                      onClick={() => answer(option)}
                      disabled={phase !== "ask"}
                    >
                      <span className="opt-txt">
                        <b>{option.ko}</b>
                        <i>{option.en}</i>
                      </span>
                      <span className="opt-mark" aria-hidden="true">
                        {phase === "reveal" && option.ok ? "✓" : phase === "reveal" && option.ko === picked ? "✕" : ""}
                      </span>
                    </button>
                  );
                })}
              </div>

              {phase === "reveal" && (
                <div className={`reveal ${revealCorrect ? "good" : "bad"}`} aria-live="polite">
                  <div className="reveal-head">
                    <b>{revealCorrect ? "Correct!" : timeout ? "Time’s up!" : "Not quite"}</b>
                    <span>{revealCorrect ? "+1" : question.answer}</span>
                  </div>
                  <p className="reason">{question.reason}</p>
                  <p className="example">{question.example}</p>
                  <p className="trans">
                    {question.translation}
                    <i>{question.roman}</i>
                  </p>
                  <button type="button" className="next" onClick={next}>
                    {index + 1 < QUIZ.length ? "Next question" : "See my score"} <span aria-hidden="true">→</span>
                  </button>
                  {/* 1문제만 풀고 나가는 사람을 잡는 보조 CTA — 결과 화면 CTA와 같은 목적지·같은 cta_clicked 계측. */}
                  <a className="cta2" href={CTA_URL} onClick={goPlay}>
                    Play the real game — free <span aria-hidden="true">→</span>
                  </a>
                </div>
              )}
            </section>

            <ul className="strip">
              <li>
                <span aria-hidden="true">⚡</span>
                <b>8 seconds</b> per question
              </li>
              <li>
                <span aria-hidden="true">🌏</span>
                Korean ↔ English battles
              </li>
              <li>
                <span aria-hidden="true">🏆</span>
                3 players start a tournament
              </li>
            </ul>
            <p className="under">
              No signup · no download · <b>battlelingo.com</b>
            </p>
          </>
        ) : (
          <section className="result">
            <p className="chip">
              <span className="dot" aria-hidden="true" />
              QUIZ COMPLETE
            </p>
            <div className="score">
              <b>{score}</b>
              <i>/{QUIZ.length}</i>
            </div>
            <p className="verdict">{VERDICT[score]}</p>

            <ul className="review">
              {QUIZ.map((item, i) => {
                const row = log[i];
                return (
                  <li key={item.answer} className={row?.correct ? "ok" : "no"}>
                    <span aria-hidden="true">{row?.correct ? "✓" : "✕"}</span>
                    <b>{item.answer}</b>
                    <i>{item.options.find((option) => option.ok)?.en}</i>
                  </li>
                );
              })}
            </ul>

            <a className="cta" href={CTA_URL} onClick={goPlay}>
              Play the real game — free <span aria-hidden="true">→</span>
            </a>
            <p className="cta-note">Korean &amp; English battles · no download</p>
            <p className="cta-note strong">Only 3 players are enough to start a tournament.</p>

            <button type="button" className="share" onClick={share}>
              Share my score
            </button>
            {copied && <p className="copied">{copied}</p>}

            <button type="button" className="again" onClick={restart}>
              Try again
            </button>
          </section>
        )}

        <p className="foot">배틀링고 · BATTLE LINGO · battlelingo.com</p>
      </main>
    </div>
  );
}

const css = `
@font-face{font-family:"BLQ";src:url("${FONTS[400]}") format("woff2");font-weight:400;font-style:normal;font-display:swap}
@font-face{font-family:"BLQ";src:url("${FONTS[700]}") format("woff2");font-weight:500 800;font-style:normal;font-display:swap}
@font-face{font-family:"BLQ";src:url("${FONTS[900]}") format("woff2");font-weight:900;font-style:normal;font-display:swap}
.q5{position:relative;min-height:100vh;min-height:100dvh;background:#05070F;color:#EAF1FF;font-family:"BLQ","Noto Sans KR",ui-sans-serif,system-ui,-apple-system,"Apple SD Gothic Neo","Malgun Gothic",sans-serif;-webkit-text-size-adjust:100%;overflow-x:hidden;word-break:keep-all;overflow-wrap:break-word}
.q5 *{box-sizing:border-box}
.q5-bg{position:fixed;inset:0;z-index:0;pointer-events:none;overflow:hidden}
.q5 .glow{position:absolute;display:block;border-radius:999px;filter:blur(46px);opacity:.5}
.q5 .g1{width:62vw;height:62vw;max-width:380px;max-height:380px;left:-18vw;top:-16vw;background:rgba(55,229,255,.42)}
.q5 .g2{width:58vw;height:58vw;max-width:340px;max-height:340px;right:-20vw;bottom:-10vh;background:rgba(255,91,61,.4)}
.q5 .grid{position:absolute;inset:0;background-image:linear-gradient(rgba(122,178,255,.06) 1px,transparent 1px),linear-gradient(90deg,rgba(122,178,255,.06) 1px,transparent 1px);background-size:38px 38px;mask-image:radial-gradient(ellipse at 50% 22%,#000 20%,transparent 78%);-webkit-mask-image:radial-gradient(ellipse at 50% 22%,#000 20%,transparent 78%)}
.q5-wrap{position:relative;z-index:1;max-width:440px;margin:0 auto;padding:12px 15px 30px}
.q5 .q5-top{display:flex;align-items:center;gap:8px;margin-bottom:14px}
.q5 .q5-top img{border-radius:7px;display:block;flex:0 0 auto}
.q5 .q5-top b{font-family:"Chakra Petch","BLQ",sans-serif;font-size:12.5px;letter-spacing:.14em;line-height:1;color:#EAF1FF}
.q5 .pill{margin-left:auto;flex:0 0 auto;font-family:"Chakra Petch",sans-serif;font-size:9.5px;letter-spacing:.1em;color:#37E5FF;border:1px solid rgba(55,229,255,.4);border-radius:999px;padding:4px 8px;background:rgba(55,229,255,.07)}
.q5-hero{text-align:center;margin-bottom:12px}
.q5 .chip{display:inline-flex;align-items:center;gap:6px;margin:0 auto 8px;font-family:"Chakra Petch",sans-serif;font-size:10px;font-weight:600;letter-spacing:.16em;color:#FFB4A2;background:rgba(255,91,61,.12);border:1px solid rgba(255,91,61,.38);border-radius:999px;padding:5px 10px}
.q5 .chip .dot{width:5px;height:5px;border-radius:999px;background:#FF5B3D;box-shadow:0 0 8px #FF5B3D;animation:blink 1.4s ease-in-out infinite}
@keyframes blink{0%,100%{opacity:1}50%{opacity:.25}}
.q5 h1{font-size:clamp(21px,6.2vw,27px);line-height:1.24;letter-spacing:-.03em;font-weight:900;margin:0;color:#F6F9FF;text-wrap:balance}
.q5 h1 em{font-style:normal;color:#FF5B3D;text-shadow:0 0 18px rgba(255,91,61,.45)}
.q5 .card{position:relative;background:linear-gradient(180deg,#0C1226 0%,#080D1C 100%);border:1px solid rgba(126,183,255,.16);border-radius:20px;padding:12px 13px 13px;box-shadow:0 22px 50px -26px rgba(0,0,0,.95),inset 0 1px 0 rgba(255,255,255,.05);animation:pop .45s cubic-bezier(.2,.8,.3,1) both}
@keyframes pop{from{opacity:0;transform:translateY(10px) scale(.985)}to{opacity:1;transform:none}}
.q5 .card.is-open{border-color:rgba(126,183,255,.24)}
.q5 .card-top{display:flex;align-items:center;gap:8px}
.q5 .qcount{font-family:"Chakra Petch",sans-serif;font-size:12px;font-weight:700;letter-spacing:.08em;color:#EAF1FF}
.q5 .qcount i{font-style:normal;color:#6E7CA6;font-size:10px}
.q5 .dots{display:flex;gap:4px;margin:0 auto 0 2px}
.q5 .dots i{display:block;width:16px;height:3px;border-radius:999px;background:rgba(126,183,255,.16)}
.q5 .dots i.on{background:#37E5FF;box-shadow:0 0 10px rgba(55,229,255,.7)}
.q5 .dots i.done{background:rgba(55,229,255,.45)}
.q5 .timer{font-family:"Chakra Petch",sans-serif;font-size:22px;font-weight:700;line-height:1;letter-spacing:.01em;color:#37E5FF;font-variant-numeric:tabular-nums}
.q5 .timer small{font-size:9px;letter-spacing:.06em;color:#6E7CA6;margin-left:1px}
.q5 .timer.urgent{color:#FF5B3D;animation:tick .7s ease-in-out infinite}
@keyframes tick{0%,100%{transform:scale(1)}50%{transform:scale(1.14)}}
.q5 .bar{height:3px;border-radius:999px;background:rgba(126,183,255,.14);margin:8px 0 12px;overflow:hidden}
.q5 .bar span{display:block;height:100%;background:linear-gradient(90deg,#37E5FF,#8AF7FF);border-radius:999px;transition:width .1s linear}
.q5 .bar span.hot{background:linear-gradient(90deg,#FF8A5B,#FF3D2E)}
.q5 .ask{font-family:"Chakra Petch",sans-serif;font-size:9.5px;letter-spacing:.16em;color:#6E7CA6;margin:0 0 5px}
.q5 .sentence{font-size:clamp(22px,6.4vw,26px);font-weight:700;line-height:1.42;letter-spacing:-.02em;margin:0 0 12px;color:#FFFFFF}
.q5 .blank{display:inline-block;min-width:64px;padding:0 6px;margin:0 2px;border-bottom:3px solid #FF5B3D;color:#FFB4A2;text-align:center;line-height:1.3}
.q5 .blank.good{border-color:#35E8A8;color:#7CF6CF;animation:goodPulse .5s ease}
.q5 .blank.bad{border-color:#FF5B3D;color:#FFB4A2}
@keyframes goodPulse{0%{transform:scale(.9)}60%{transform:scale(1.06)}100%{transform:scale(1)}}
.q5 .opts{display:grid;gap:7px}
.q5 .opt{display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%;min-height:50px;padding:9px 12px;background:#111A36;border:1px solid rgba(126,183,255,.14);border-radius:13px;color:#EAF1FF;font-family:inherit;text-align:left;cursor:pointer;transition:transform .12s ease,border-color .15s ease,background .15s ease}
.q5 .opt:active{transform:scale(.99)}
.q5 .opt-txt{display:flex;align-items:baseline;gap:8px;min-width:0}
.q5 .opt-txt b{font-size:19px;font-weight:700;letter-spacing:-.01em;white-space:nowrap}
.q5 .opt-txt i{font-style:normal;font-family:"Chakra Petch",sans-serif;font-size:11px;color:#8C9BC4;letter-spacing:.02em;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.q5 .opt-mark{font-family:"Chakra Petch",sans-serif;font-size:16px;font-weight:700;flex:0 0 auto}
.q5 .opt.ok{background:rgba(53,232,168,.13);border-color:#35E8A8;box-shadow:0 0 0 1px rgba(53,232,168,.35),0 0 22px -6px rgba(53,232,168,.55);animation:goodPulse .45s ease}
.q5 .opt.ok .opt-mark{color:#7CF6CF}
.q5 .opt.no{background:rgba(255,91,61,.12);border-color:rgba(255,91,61,.7);animation:shake .32s ease}
.q5 .opt.no .opt-mark{color:#FF8A70}
.q5 .opt.dim{opacity:.5}
@keyframes shake{0%,100%{transform:translateX(0)}25%{transform:translateX(-4px)}75%{transform:translateX(4px)}}
.q5 .reveal{margin-top:11px;padding-top:11px;border-top:1px dashed rgba(126,183,255,.18);animation:pop .3s ease both}
.q5 .reveal-head{display:flex;align-items:baseline;justify-content:space-between;gap:8px}
.q5 .reveal-head b{font-size:15px;font-weight:900;letter-spacing:-.01em}
.q5 .reveal.good .reveal-head b{color:#7CF6CF}
.q5 .reveal.bad .reveal-head b{color:#FF8A70}
.q5 .reveal-head span{font-family:"Chakra Petch",sans-serif;font-size:11px;color:#8C9BC4;letter-spacing:.04em}
.q5 .reason{font-size:12.5px;line-height:1.5;color:#C3CCE6;margin:5px 0 0}
.q5 .example{font-size:14px;font-weight:700;color:#FFFFFF;margin:8px 0 0;letter-spacing:-.01em}
.q5 .trans{font-size:11.5px;line-height:1.5;color:#8C9BC4;margin:3px 0 0}
.q5 .trans i{display:block;font-style:normal;font-family:"Chakra Petch",sans-serif;font-size:10.5px;color:#37E5FF;letter-spacing:.02em;margin-top:2px}
.q5 .next{display:flex;align-items:center;justify-content:center;gap:7px;width:100%;min-height:48px;margin-top:12px;background:linear-gradient(135deg,#FF6B45,#FF3D2E);border:0;border-radius:13px;color:#fff;font-family:inherit;font-size:15px;font-weight:900;letter-spacing:-.01em;cursor:pointer;box-shadow:0 12px 26px -12px rgba(255,61,46,.85)}
.q5 .next:active{transform:scale(.99)}
.q5 .next span{font-family:"Chakra Petch",sans-serif}
.q5 .cta2{display:flex;align-items:center;justify-content:center;gap:7px;width:100%;min-height:44px;margin-top:8px;padding:9px 13px;background:rgba(55,229,255,.1);border:1px solid rgba(55,229,255,.55);border-radius:12px;color:#BFF7FF;font-size:13.5px;font-weight:800;letter-spacing:-.01em;text-decoration:none;box-shadow:0 0 22px -12px rgba(55,229,255,.95)}
.q5 .cta2 span{font-family:"Chakra Petch",sans-serif;font-size:15px;line-height:1}
.q5 .cta2:active{background:rgba(55,229,255,.2)}
.q5 .strip{list-style:none;display:grid;gap:6px;margin:14px 0 0;padding:0}
.q5 .strip li{display:flex;align-items:center;gap:8px;background:rgba(12,18,38,.72);border:1px solid rgba(126,183,255,.12);border-radius:11px;padding:9px 12px;font-size:11.5px;letter-spacing:.01em;color:#8C9BC4}
.q5 .strip li span{font-size:13px;line-height:1}
.q5 .strip li b{color:#DCE6FF;font-weight:700}
.q5 .under{text-align:center;font-size:10.5px;line-height:1.6;color:#6E7CA6;margin:14px 0 0}
.q5 .under b{color:#8C9BC4;font-weight:600}
.q5 .result{text-align:center;animation:pop .4s ease both}
.q5 .score{display:flex;align-items:baseline;justify-content:center;gap:2px;margin:6px 0 2px}
.q5 .score b{font-family:"Chakra Petch",sans-serif;font-size:74px;line-height:1;font-weight:700;color:#FFFFFF;text-shadow:0 0 34px rgba(55,229,255,.4)}
.q5 .score i{font-style:normal;font-family:"Chakra Petch",sans-serif;font-size:26px;color:#6E7CA6}
.q5 .verdict{font-size:14px;line-height:1.5;font-weight:700;color:#C3CCE6;margin:6px 8px 0;letter-spacing:-.01em}
.q5 .review{list-style:none;display:grid;gap:6px;margin:14px 0 0;padding:0}
.q5 .review li{display:flex;align-items:center;gap:8px;background:#0C1226;border:1px solid rgba(126,183,255,.14);border-radius:11px;padding:9px 12px}
.q5 .review li span{font-family:"Chakra Petch",sans-serif;font-size:13px;font-weight:700;flex:0 0 auto}
.q5 .review li.ok span{color:#7CF6CF}
.q5 .review li.no span{color:#FF8A70}
.q5 .review li b{font-size:15px;font-weight:700;color:#EAF1FF}
.q5 .review li i{font-style:normal;font-family:"Chakra Petch",sans-serif;font-size:11px;color:#8C9BC4;margin-left:auto;text-align:right}
.q5 .cta{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;min-height:58px;margin-top:16px;padding:12px 16px;background:linear-gradient(135deg,#FF6B45,#FF3D2E);border-radius:15px;color:#fff;font-size:17px;font-weight:900;letter-spacing:-.01em;text-decoration:none;box-shadow:0 16px 34px -14px rgba(255,61,46,.9);animation:ctaPulse 2.6s ease-in-out infinite}
.q5 .cta span{font-family:"Chakra Petch",sans-serif;font-size:19px;line-height:1}
@keyframes ctaPulse{0%,100%{box-shadow:0 16px 34px -14px rgba(255,61,46,.9)}50%{box-shadow:0 20px 40px -12px rgba(255,61,46,1)}}
.q5 .cta-note{font-size:11px;line-height:1.5;color:#8C9BC4;margin:8px 0 0}
.q5 .cta-note.strong{color:#37E5FF;font-weight:700;margin-top:3px}
.q5 .share{display:block;width:100%;min-height:44px;margin-top:12px;background:rgba(126,183,255,.08);border:1px solid rgba(126,183,255,.28);border-radius:12px;color:#DCE6FF;font-family:inherit;font-size:13px;font-weight:700;cursor:pointer}
.q5 .share:active{background:rgba(126,183,255,.16)}
.q5 .copied{font-size:11px;color:#7CF6CF;margin:7px 0 0;line-height:1.5}
.q5 .again{display:block;margin:12px auto 0;background:none;border:0;color:#8C9BC4;font-family:inherit;font-size:12px;font-weight:600;text-decoration:underline;text-underline-offset:3px;text-decoration-color:rgba(140,155,196,.4);cursor:pointer;padding:6px}
.q5 .foot{text-align:center;font-size:9.5px;letter-spacing:.04em;color:#4E5A7C;margin:20px 0 0}
@media (max-width:360px){
  .q5-wrap{padding:10px 12px 26px}
  .q5 .q5-top b{font-size:11.5px;letter-spacing:.1em}
  .q5 .pill{font-size:9px;padding:3px 7px}
  .q5 .opt{min-height:46px;padding:8px 11px}
  .q5 .opt-txt b{font-size:17.5px}
  .q5 .opt-txt i{font-size:10px}
  .q5 .blank{min-width:52px}
  .q5 .timer{font-size:20px}
}
@media (max-height:640px){
  .q5 .score b{font-size:62px}
  .q5 .score i{font-size:22px}
  .q5 .review{gap:5px;margin-top:10px}
  .q5 .review li{padding:7px 11px}
  .q5 .cta{min-height:52px;margin-top:12px;font-size:16px}
  .q5 .strip{margin-top:10px}
  .q5 .strip li{padding:7px 11px}
}
@media (max-height:700px){
  /* 정답 공개 화면이 짧은 폰(360×640)에서도 CTA까지 한눈에 들어오도록 압축한다. */
  .q5 .q5-top{margin-bottom:10px}
  .q5 .q5-hero{margin-bottom:6px}
  .q5 .chip{margin-bottom:4px}
  .q5 .card.is-open{padding-top:10px;padding-bottom:11px}
  .q5 .card.is-open .bar{margin:4px 0 6px}
  .q5 .card.is-open .ask{margin-bottom:3px}
  .q5 .card.is-open .sentence{margin-bottom:6px}
  .q5 .card.is-open .opt{min-height:36px;padding:5px 11px}
  .q5 .card.is-open .opt-txt b{font-size:16.5px}
  .q5 .card.is-open .reveal{margin-top:6px;padding-top:6px}
  .q5 .card.is-open .reason{font-size:11.5px;line-height:1.42;margin-top:3px}
  .q5 .card.is-open .example{font-size:13px;margin-top:4px}
  .q5 .card.is-open .trans{font-size:11px;margin-top:2px}
  .q5 .card.is-open .next{min-height:44px;margin-top:7px;font-size:14px}
  .q5 .card.is-open .cta2{min-height:42px;margin-top:5px;font-size:12.5px}
}
@media (max-height:660px){
  .q5 .q5-hero{margin-bottom:9px}
  .q5 h1{font-size:clamp(19px,5.6vw,22px)}
  .q5 .chip{margin-bottom:6px;padding:4px 9px;font-size:9.5px}
  .q5 .sentence{font-size:clamp(20px,5.8vw,23px);margin-bottom:9px}
  .q5 .opt{min-height:44px}
  .q5 .bar{margin:6px 0 9px}
}
`;
