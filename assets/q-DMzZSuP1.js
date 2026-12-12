import{a as e,n as t,t as n}from"./jsx-runtime-BiX_BIZ9.js";import{a as r,f as i,o as a,t as o}from"./schemas-B9ZkCrG_.js";import{r as s,t as c}from"./public-stats.server-DISBpj0f.js";import{k as l}from"./index-DHWVzpMB.js";var u=e(t()),d=`arenaV5/publicStats/quizFunnel`,f=[`quiz_started`,`quiz_answered`,`quiz_finished`,`cta_clicked`];async function p(){let e=await s(d,{method:`GET`});if(!e||typeof e!=`object`)return;let t=c(Date.now()-15552e6),n=Object.keys(e).filter(e=>/^\d{4}-\d{2}-\d{2}$/.test(e)&&e<t);await Promise.all(n.map(e=>s(`${d}/${e}`,{method:`DELETE`}).catch(()=>null)))}async function m({event:e,score:t}={}){if(!f.includes(e))return{ok:!1,reason:`event`};let n=c(),r={[e]:{".sv":{increment:1}}};e===`quiz_finished`&&Number.isInteger(t)&&t>=0&&t<=3&&(r[`score_${t}`]={".sv":{increment:1}}),await s(`${d}/${n}`,{method:`PATCH`,body:r}),p().catch(()=>{});let i=await s(`${d}/${n}`,{method:`GET`}).catch(()=>null);return{ok:!0,day:n,event:e,count:Number(i?.[e])||0}}var h=i({method:`POST`}).validator(a({event:o([`quiz_started`,`quiz_answered`,`quiz_finished`,`cta_clicked`]),score:r().int().min(0).max(3).optional()})).handler(async({data:e})=>{try{return await m(e)}catch(e){return console.warn(`[quiz-funnel] record skipped:`,e?.message||e),{ok:!1}}}),g=n(),_=`https://battlelingo.com/?utm_source=ad_quiz&utm_medium=landing`,v=`https://battlelingo.com/q`,y=8,b=`https://base44.app/api/apps/6b1145ffc3b0a43102d7144f/files/mp/public/6b1145ffc3b0a43102d7144f/7a523c20f50041c1219b7c7973208d9a_battlelingo-icon-512x512.png`,x=[{sentence:[`저는 아침마다 커피를 `,`.`],options:[{ko:`마셔요`,en:`drink`,ok:!0},{ko:`먹어요`,en:`eat`},{ko:`자요`,en:`sleep`},{ko:`가요`,en:`go`}],answer:`마셔요`,reason:`Drinks take 마시다 (to drink) — coffee is never “eaten” in Korean.`,example:`저는 아침마다 커피를 마셔요.`,translation:`I drink coffee every morning.`,roman:`jeo-neun a-chim-ma-da keo-pi-reul ma-syeo-yo`},{sentence:[`사과 세 `,` 주세요.`],options:[{ko:`개`,en:`things`,ok:!0},{ko:`명`,en:`people`},{ko:`마리`,en:`animals`},{ko:`권`,en:`books`}],answer:`개`,reason:`개 counts everyday objects like fruit — 사과 세 개 = three apples.`,example:`사과 세 개 주세요.`,translation:`Three apples, please.`,roman:`sa-gwa se gae ju-se-yo`},{sentence:[`어제 비가 `,`.`],options:[{ko:`왔어요`,en:`came`,ok:!0},{ko:`갔어요`,en:`went`},{ko:`탔어요`,en:`rode`},{ko:`샀어요`,en:`bought`}],answer:`왔어요`,reason:`Korean rain “comes” (비가 오다). It never “falls”, and it never “goes”.`,example:`어제 비가 왔어요.`,translation:`It rained yesterday.`,roman:`eo-je bi-ga wa-sseo-yo`}],S=[`Tough round — but that is exactly where everyone starts.`,`That is where most learners start. The real game fixes it fast.`,`Strong! One slip away from a perfect run.`,`Perfect score. You are ready for the arena.`];function C(e,t){try{h({data:{event:e,...t}}).catch(()=>{})}catch{}}function w(){let[e,t]=(0,u.useState)(`ask`),[n,r]=(0,u.useState)(0),[i,a]=(0,u.useState)(null),[o,s]=(0,u.useState)(!1),[c,l]=(0,u.useState)(0),[d,f]=(0,u.useState)([]),[p,m]=(0,u.useState)(y*1e3),[w,E]=(0,u.useState)(``),D=(0,u.useRef)(0),O=(0,u.useRef)(!1),k=(0,u.useRef)(!1),A=x[n];(0,u.useEffect)(()=>{let e=document.documentElement.lang;return document.documentElement.lang=`en`,O.current||(O.current=!0,C(`quiz_started`)),()=>{document.documentElement.lang=e||`ko`}},[]),(0,u.useEffect)(()=>{if(e!==`ask`)return;m(y*1e3);let r=null,i=setTimeout(()=>{D.current=Date.now()+y*1e3,r=setInterval(()=>{let e=D.current-Date.now();e<=0?(clearInterval(r),m(0),a(null),s(!0),t(`reveal`),C(`quiz_answered`,{q:n,ok:!1})):m(e)},90)},600);return()=>{clearTimeout(i),r&&clearInterval(r)}},[e,n]);let j=(0,u.useCallback)(r=>{if(e!==`ask`)return;let i=!!r.ok;a(r.ko),s(!1),t(`reveal`),i&&l(e=>e+1),f(e=>[...e,{ko:r.ko,correct:i,answer:A.answer}]),C(`quiz_answered`,{q:n,ok:i})},[e,n,A]),M=()=>{n+1<x.length?(r(e=>e+1),a(null),s(!1),t(`ask`)):(t(`done`),C(`quiz_finished`,{score:c}))},N=async()=>{let e=`I got ${c}/${x.length} on the Korean quiz 🇰🇷 Can you beat me?`;try{if(navigator.share){await navigator.share({title:`Korean quiz · BATTLE LINGO`,text:e,url:v});return}await navigator.clipboard.writeText(`${e} ${v}`),E(`Copied! Paste it anywhere.`)}catch{E(v)}},P=async e=>{if(e.preventDefault(),!k.current){k.current=!0;try{await Promise.race([h({data:{event:`cta_clicked`}}),new Promise(e=>setTimeout(e,800))])}catch{}window.location.href=_,setTimeout(()=>{k.current=!1},1500)}},F=()=>{r(0),l(0),f([]),a(null),s(!1),E(``),t(`ask`),C(`quiz_started`)},I=e===`reveal`&&!o,L=Math.max(0,Math.min(100,p/(y*1e3)*100)),R=p<=2e3;return(0,g.jsxs)(`div`,{className:`q5`,children:[(0,g.jsx)(`style`,{children:T}),(0,g.jsxs)(`div`,{className:`q5-bg`,"aria-hidden":`true`,children:[(0,g.jsx)(`span`,{className:`glow g1`}),(0,g.jsx)(`span`,{className:`glow g2`}),(0,g.jsx)(`span`,{className:`grid`})]}),(0,g.jsxs)(`main`,{className:`q5-wrap`,children:[(0,g.jsxs)(`header`,{className:`q5-top`,children:[(0,g.jsx)(`img`,{src:b,alt:``,width:`26`,height:`26`}),(0,g.jsx)(`b`,{children:`BATTLE LINGO`}),(0,g.jsx)(`span`,{className:`pill`,children:`FREE · NO SIGNUP`})]}),e===`done`?(0,g.jsxs)(`section`,{className:`result`,children:[(0,g.jsxs)(`p`,{className:`chip`,children:[(0,g.jsx)(`span`,{className:`dot`,"aria-hidden":`true`}),`QUIZ COMPLETE`]}),(0,g.jsxs)(`div`,{className:`score`,children:[(0,g.jsx)(`b`,{children:c}),(0,g.jsxs)(`i`,{children:[`/`,x.length]})]}),(0,g.jsx)(`p`,{className:`verdict`,children:S[c]}),(0,g.jsx)(`ul`,{className:`review`,children:x.map((e,t)=>{let n=d[t];return(0,g.jsxs)(`li`,{className:n?.correct?`ok`:`no`,children:[(0,g.jsx)(`span`,{"aria-hidden":`true`,children:n?.correct?`✓`:`✕`}),(0,g.jsx)(`b`,{children:e.answer}),(0,g.jsx)(`i`,{children:e.options.find(e=>e.ok)?.en})]},e.answer)})}),(0,g.jsxs)(`a`,{className:`cta`,href:_,onClick:P,children:[`Play the real game — free `,(0,g.jsx)(`span`,{"aria-hidden":`true`,children:`→`})]}),(0,g.jsx)(`p`,{className:`cta-note`,children:`Korean & English battles · no download`}),(0,g.jsx)(`p`,{className:`cta-note strong`,children:`Only 3 players are enough to start a tournament.`}),(0,g.jsx)(`button`,{type:`button`,className:`share`,onClick:N,children:`Share my score`}),w&&(0,g.jsx)(`p`,{className:`copied`,children:w}),(0,g.jsx)(`button`,{type:`button`,className:`again`,onClick:F,children:`Try again`})]}):(0,g.jsxs)(g.Fragment,{children:[(0,g.jsxs)(`div`,{className:`q5-hero`,children:[(0,g.jsxs)(`p`,{className:`chip`,children:[(0,g.jsx)(`span`,{className:`dot`,"aria-hidden":`true`}),`KOREAN QUIZ`]}),(0,g.jsxs)(`h1`,{children:[(0,g.jsx)(`em`,{children:`90%`}),` of learners fail this Korean quiz`]})]}),(0,g.jsxs)(`section`,{className:`card ${e===`reveal`?`is-open`:``}`,children:[(0,g.jsxs)(`div`,{className:`card-top`,children:[(0,g.jsxs)(`span`,{className:`qcount`,children:[`Q`,n+1,(0,g.jsxs)(`i`,{children:[`/`,x.length]})]}),(0,g.jsx)(`span`,{className:`dots`,"aria-hidden":`true`,children:x.map((e,t)=>(0,g.jsx)(`i`,{className:t<n?`done`:t===n?`on`:``},e.answer))}),(0,g.jsxs)(`span`,{className:`timer ${R&&e===`ask`?`urgent`:``}`,children:[e===`ask`?(p/1e3).toFixed(1):o?`0.0`:`✓`,e===`ask`&&(0,g.jsx)(`small`,{children:`s`})]})]}),(0,g.jsx)(`div`,{className:`bar`,"aria-hidden":`true`,children:(0,g.jsx)(`span`,{style:{width:`${e===`ask`?L:0}%`},className:R?`hot`:``})}),(0,g.jsx)(`p`,{className:`ask`,children:`Fill in the blank`}),(0,g.jsxs)(`p`,{className:`sentence`,children:[A.sentence[0],(0,g.jsx)(`b`,{className:`blank ${e===`reveal`?I?`good`:`bad`:``}`,children:e===`reveal`?A.answer:``}),A.sentence[1]]}),(0,g.jsx)(`div`,{className:`opts`,role:`group`,"aria-label":`Choose the answer`,children:A.options.map(t=>{let n=e===`reveal`?t.ok?`ok`:t.ko===i?`no`:`dim`:``;return(0,g.jsxs)(`button`,{type:`button`,className:`opt ${n}`,onClick:()=>j(t),disabled:e!==`ask`,children:[(0,g.jsxs)(`span`,{className:`opt-txt`,children:[(0,g.jsx)(`b`,{children:t.ko}),(0,g.jsx)(`i`,{children:t.en})]}),(0,g.jsx)(`span`,{className:`opt-mark`,"aria-hidden":`true`,children:e===`reveal`&&t.ok?`✓`:e===`reveal`&&t.ko===i?`✕`:``})]},t.ko)})}),e===`reveal`&&(0,g.jsxs)(`div`,{className:`reveal ${I?`good`:`bad`}`,"aria-live":`polite`,children:[(0,g.jsxs)(`div`,{className:`reveal-head`,children:[(0,g.jsx)(`b`,{children:I?`Correct!`:o?`Time’s up!`:`Not quite`}),(0,g.jsx)(`span`,{children:I?`+1`:A.answer})]}),(0,g.jsx)(`p`,{className:`reason`,children:A.reason}),(0,g.jsx)(`p`,{className:`example`,children:A.example}),(0,g.jsxs)(`p`,{className:`trans`,children:[A.translation,(0,g.jsx)(`i`,{children:A.roman})]}),(0,g.jsxs)(`button`,{type:`button`,className:`next`,onClick:M,children:[n+1<x.length?`Next question`:`See my score`,` `,(0,g.jsx)(`span`,{"aria-hidden":`true`,children:`→`})]}),(0,g.jsxs)(`a`,{className:`cta2`,href:_,onClick:P,children:[`Play the real game — free `,(0,g.jsx)(`span`,{"aria-hidden":`true`,children:`→`})]})]})]}),(0,g.jsxs)(`ul`,{className:`strip`,children:[(0,g.jsxs)(`li`,{children:[(0,g.jsx)(`span`,{"aria-hidden":`true`,children:`⚡`}),(0,g.jsx)(`b`,{children:`8 seconds`}),` per question`]}),(0,g.jsxs)(`li`,{children:[(0,g.jsx)(`span`,{"aria-hidden":`true`,children:`🌏`}),`Korean ↔ English battles`]}),(0,g.jsxs)(`li`,{children:[(0,g.jsx)(`span`,{"aria-hidden":`true`,children:`🏆`}),`3 players start a tournament`]})]}),(0,g.jsxs)(`p`,{className:`under`,children:[`No signup · no download · `,(0,g.jsx)(`b`,{children:`battlelingo.com`})]})]}),(0,g.jsx)(`p`,{className:`foot`,children:`배틀링고 · BATTLE LINGO · battlelingo.com`})]})]})}var T=`
@font-face{font-family:"BLQ";src:url("${l[400]}") format("woff2");font-weight:400;font-style:normal;font-display:swap}
@font-face{font-family:"BLQ";src:url("${l[700]}") format("woff2");font-weight:500 800;font-style:normal;font-display:swap}
@font-face{font-family:"BLQ";src:url("${l[900]}") format("woff2");font-weight:900;font-style:normal;font-display:swap}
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
`;export{w as component};