import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { getTeamBoard } from "@/lib/team-fns";
import TournamentFaq from "@/components/faq/TournamentFaq";

// 단톡방·전단지용 짧은 주소 https://battlelingo.com/1219
// 비로그인으로 열리는 이벤트 안내 한 장. 신청은 아래 버튼으로 /team-register 로 넘긴다.
export const Route = createFileRoute("/1219")({
  head: () => ({
    meta: [
      { title: "3:3 영어 배틀 리허설 (종료) · 배틀링고" },
      {
        name: "description",
        content:
          "2026년 12월 19일 3:3 영어 배틀 리허설은 내부 테스트로 진행되었고 기술 문제로 완료되지 않았습니다. 공식 대회 결과는 battlelingo.com/results/ 에서 확인하세요.",
      },
      { property: "og:type", content: "website" },
      { property: "og:site_name", content: "배틀링고 BATTLE LINGO" },
      { property: "og:title", content: "3명만 모이면 출전! · 배틀링고 3:3 영어 배틀 대회" },
      {
        property: "og:description",
        content:
          "12월 19일(토) 저녁 8시 · 문제 아주 쉬워요 · 약 30분 · 1등 치킨 1마리씩. 선착순 16팀, 12월 17일 밤 12시 마감.",
      },
      { property: "og:url", content: "https://battlelingo.com/1219" },
      {
        property: "og:image",
        content:
          "https://media.base44.com/images/public/6b1145ffc3b0a43102d7144f/e1d3d69a940d80fabeec136de06a040c_leaflet-og-1200x630.png",
      },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { property: "og:image:alt", content: "3명만 모이면 출전! 배틀링고 3:3 영어 배틀 대회 · 12월 19일 토요일 저녁 8시" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      { rel: "canonical", href: "https://battlelingo.com/1219" },
      { rel: "preload", href: FONTS[900], as: "font", type: "font/woff2", crossOrigin: "anonymous" },
      { rel: "preload", href: FONTS[400], as: "font", type: "font/woff2", crossOrigin: "anonymous" },
    ],
  }),
  component: Event1219Page,
});

const TOURNAMENT_ID = "6b1656b5a577e5fc7dee2f4e";
const REGISTER_SEARCH = { tournament: TOURNAMENT_ID };
// 이 페이지에 적힌 값과 같은 대회 설정(16팀·3:3·5게임×5문제·초급·등록증 사진 선택·12/19 20:00 KST).
// 하단 맞춤 FAQ가 이 값으로 문제 수·팀 정원·사진 여부를 답변에 넣는다.
const TOURNAMENT_INFO = {
  id: TOURNAMENT_ID,
  name: "3:3 리허설 · 영어 · 16팀",
  size: 16,
  mode: "3v3",
  format: "relay5",
  difficulty: "beginner",
  questions_per_game: 5,
  photo_required: false,
  relay_games: ["typing", "sentence-order", "fill-blank", "verb-typing", "image-click"],
  starts_at: "2026-12-19T11:00:00.000Z",
  registration_close_at: "2026-12-17T14:59:00.000Z",
};
// 대회 신청 마감: DB registration_close_at 2026-12-17T14:59Z = 12/17 23:59 KST
const CLOSE_AT = "2026-12-17T23:59:00+09:00";
const ICON =
  "https://base44.app/api/apps/6b1145ffc3b0a43102d7144f/files/mp/public/6b1145ffc3b0a43102d7144f/7a523c20f50041c1219b7c7973208d9a_battlelingo-icon-512x512.png";
// 이 페이지에 쓰인 글자만 잘라낸 Noto Sans KR(정적 400/500/700/900, 합계 약 150KB).
// 기기·브라우저마다 다른 두께로 보이지 않게 전단지와 같은 두께를 고정한다.
const FONTS = {
  400: "https://media.base44.com/files/public/6b1145ffc3b0a43102d7144f/800c81d7bc01f5b9d5b17f63d9b05ae0_1219-400.woff2",
  500: "https://media.base44.com/files/public/6b1145ffc3b0a43102d7144f/d484be387a23f4a4351fa2e0204a9bfd_1219-500.woff2",
  700: "https://media.base44.com/files/public/6b1145ffc3b0a43102d7144f/f76ea706443bb43865aa87b3029b7d4a_1219-700.woff2",
  900: "https://media.base44.com/files/public/6b1145ffc3b0a43102d7144f/47bdf27a8a9b1a3ffed9abe0db98e74b_1219-900.woff2",
};

function daysLeft() {
  const diff = Date.parse(CLOSE_AT) - Date.now();
  if (!Number.isFinite(diff)) return null;
  if (diff <= 0) return -1;
  return Math.floor(diff / 86400000);
}

function Event1219Page() {
  const [left, setLeft] = useState(null);
  const [count, setCount] = useState(null);
  const [copied, setCopied] = useState("");

  useEffect(() => {
    setLeft(daysLeft());
    getTeamBoard({ data: { tournamentId: TOURNAMENT_ID } })
      .then((board) => {
        if (board && typeof board.count === "number") setCount(board.count);
      })
      .catch(() => {});
  }, []);
  const share = async () => {
    const url = "https://battlelingo.com/1219";
    const text = "[배틀링고 3:3 영어 배틀 대회] 12/19(토) 저녁 8시 · 문제 아주 쉬워요 · 약 30분\n선착순 16팀! 여기서 팀 신청 👉 " + url;
    try {
      if (navigator.share) {
        await navigator.share({ title: "3명만 모이면 출전! · 배틀링고 3:3 영어 배틀 대회", text, url });
        return;
      }
      await navigator.clipboard.writeText(text);
      setCopied("초대 문구를 복사했어요. 단톡방에 붙여 넣으세요!");
    } catch {
      setCopied(url);
    }
  };

  return (
    <div className="e1219">
      <style>{css}</style>
      <div className="e1219-bg" aria-hidden="true">
        <span className="blob blob-a" />
        <span className="blob blob-b" />
        <span className="blob blob-c" />
      </div>

      {/* 이 페이지는 한국어 한 장짜리 안내문이라, 화면 번역 엔진이 일부 라벨만 바꿔
          하이드레이션 오류를 만들지 않도록 페이지 본문은 번역 대상에서 제외한다.
          (언어별 도움말은 아래 TournamentFaq 가 8개국어로 직접 그린다.) */}
      <main className="e1219-wrap" data-no-i18n>
        <header className="brand">
          <img src={ICON} alt="" width="34" height="34" />
          <span>
            <b>BATTLE LINGO</b>
            <i>배틀링고 · KOREA</i>
          </span>
          <a className="brand-site" href="https://battlelingo.com">
            battlelingo.com
          </a>
        </header>

        {/* 2026-12-28 awelist 재심사: 12/19 리허설은 완료되지 않은 내부 테스트 — 지난 안내문이 아직 신청을 받는 것처럼 보이지 않게 종료 안내를 맨 위에 고정한다. */}
        <section className="ended-banner" role="note">
          <b>종료된 리허설입니다</b>
          <span>2026-12-19 3:3 영어 리허설은 내부 테스트로 진행됐고 기술 문제로 완료되지 않았습니다. 공식 대회 결과는 아래에서 확인하세요.</span>
          <a href="/results/">공개 대회 결과 보기 →</a>
        </section>

        <p className="kicker">배틀링고 3:3 영어 배틀 대회</p>
        <p className="tag">종료된 리허설 · 문제 아주 쉬워요</p>

        <h1>
          3명만 모이면
          <br />
          <em>출전!</em>
        </h1>

        <p className="marker">
          <span>영어 기초만 알면 누구나</span>
        </p>
        <p className="lead">
          잘하는 사람이 아니라,
          <br />
          재미있게 해보고 싶은 사람이 이기는 대회
        </p>

        <ul className="chips">
          <li className="c-mint">왕초보 OK</li>
          <li className="c-lilac">중고생·외국인 환영</li>
          <li className="c-coral">폰 하나로 30분</li>
        </ul>

        <section className="date-card">
          <strong>12월 19일 (토) 저녁 8시</strong>
          <span>2026년 · 온라인, 집에서 폰으로 편하게 · 19:50까지 접속</span>
        </section>

        <section className="prize-card">
          <div className="prize-row">
            <span className="prize-ico" aria-hidden="true">🍗</span>
            <span className="prize-txt">
              <b>1등 치킨 1마리씩</b>
              <small>팀원 3명에게 각 1마리</small>
            </span>
          </div>
          <div className="prize-row prize-row-2">
            <span className="prize-ico" aria-hidden="true">☕</span>
            <span className="prize-txt">
              <b>2·3등 스타벅스 커피 쿠폰</b>
              <small>팀원 3명 각 1매</small>
            </span>
          </div>
        </section>

        <Link className="cta" to="/team-register" search={REGISTER_SEARCH}>
          지금 바로 팀 신청하기 <span aria-hidden="true">→</span>
        </Link>
        <p className="cta-note">
          팀장 1명이 팀명 + 팀원 3명 이름만 입력하면 끝
          <br />
          1분이면 완료 · 로그인은 Google 또는 이메일로
        </p>

        <button type="button" className="share" onClick={share}>
          💬 카톡으로 공유하기
        </button>
        {copied && <p className="copied">{copied}</p>}

        <ol className="steps">
          <li>
            <b>1</b> 팀장이 팀명과 팀원 3명 이름을 입력해 신청
          </li>
          <li>
            <b>2</b> 받은 팀 코드를 팀원에게 보내면 팀 완성
          </li>
          <li>
            <b>3</b> 12/19(토) 19:50까지 접속하면 준비 끝
          </li>
        </ol>

        <section className="deadline">
          <div>
            <b>선착순 16팀(48명)</b>
            <span>12월 17일 밤 12시 마감 · 정원이 차면 자동 마감</span>
          </div>
          {left !== null && <i>{left > 0 ? `D-${left}` : left === 0 ? "오늘 마감" : "마감"}</i>}
        </section>
        {count !== null &&
          (count > 0 ? (
            <p className="live">
              지금 <b>{count}팀</b> 신청 · 남은 자리 <b>{Math.max(0, 16 - count)}팀</b>
            </p>
          ) : (
            <p className="live">
              아직 첫 팀을 기다리고 있어요 · 지금 신청하면 <b>1번 팀</b>!
            </p>
          ))}

        <section className="facts">
          <h2>대회 정보</h2>
          <dl>
            <div>
              <dt>진행</dt>
              <dd>3:3 팀전 · 5게임 × 각 5문제 · 약 30분</dd>
            </div>
            <div>
              <dt>종목</dt>
              <dd>타자 · 문장 배열 · 빈칸 채우기 · 동사 타이핑 · 그림 고르기</dd>
            </div>
            <div>
              <dt>방식</dt>
              <dd>예선(시드) → 16강 → 8강 → 4강 → 결승</dd>
            </div>
            <div>
              <dt>난이도</dt>
              <dd>초급 · 영어 기초만 알면 충분해요</dd>
            </div>
            <div>
              <dt>준비물</dt>
              <dd>폰이나 노트북 1대 · 인터넷 · 30분</dd>
            </div>
          </dl>
        </section>

        {/* 이 대회(12/19 리허설)에만 해당하는 초보자용 FAQ. 상품은 이 페이지의 상품 카드와
            어긋나지 않도록 넣지 않고, 팀 정원·문제 수·사진 여부만 데이터로 자동 표시한다. */}
        <TournamentFaq
          tournament={TOURNAMENT_INFO}
          tone="light"
          includePrize={false}
          className="faq1219"
        />

        <nav className="more">
          <Link to="/tournaments/$tournamentId" params={{ tournamentId: TOURNAMENT_ID }}>
            대회 진행·대진표 보기
          </Link>
          <a href="https://battlelingo.com">배틀링고 홈</a>
        </nav>

        <p className="foot">배틀링고 · 한국어/영어 배틀 언어 아레나 · battlelingo.com</p>
      </main>
    </div>
  );
}

const css = `
@font-face{font-family:"BL1219";src:url("${FONTS[400]}") format("woff2");font-weight:400;font-style:normal;font-display:swap}
@font-face{font-family:"BL1219";src:url("${FONTS[500]}") format("woff2");font-weight:500 600;font-style:normal;font-display:swap}
@font-face{font-family:"BL1219";src:url("${FONTS[700]}") format("woff2");font-weight:700 800;font-style:normal;font-display:swap}
@font-face{font-family:"BL1219";src:url("${FONTS[900]}") format("woff2");font-weight:900;font-style:normal;font-display:swap}
.e1219{position:relative;min-height:100vh;background:#FFF8EC;color:#131735;font-family:"BL1219","Noto Sans KR",ui-sans-serif,system-ui,-apple-system,"Apple SD Gothic Neo","Malgun Gothic",sans-serif;overflow:hidden;-webkit-text-size-adjust:100%;word-break:keep-all;overflow-wrap:break-word}
.e1219 *{box-sizing:border-box}
.e1219-bg{position:fixed;inset:0;pointer-events:none;z-index:0}
.e1219 .blob{position:absolute;display:block;border-radius:999px;filter:blur(2px);opacity:.55}
.e1219 .blob-a{width:52vw;height:52vw;max-width:340px;max-height:340px;right:-16vw;top:-14vw;background:#FFDB5C}
.e1219 .blob-b{width:46vw;height:46vw;max-width:300px;max-height:300px;left:-20vw;top:44vh;background:#B0EEE2}
.e1219 .blob-c{width:36vw;height:36vw;max-width:240px;max-height:240px;right:-14vw;bottom:6vh;background:#DED2FF}
.e1219-wrap{position:relative;z-index:1;max-width:460px;margin:0 auto;padding:16px 18px 44px}
.e1219 .brand{display:flex;align-items:center;gap:9px;margin-bottom:22px}
.e1219 .brand img{border-radius:9px;display:block}
.e1219 .brand b{display:block;font-family:"Chakra Petch","Noto Sans KR",sans-serif;font-size:15px;letter-spacing:.06em;line-height:1.1}
.e1219 .brand i{display:block;font-style:normal;font-size:10px;color:#7A8099;letter-spacing:.02em;margin-top:1px}
.e1219 .brand-site{margin-left:auto;font-size:11px;color:#7A8099;text-decoration:none;border-bottom:1px solid rgba(122,128,153,.3);padding-bottom:1px}
.e1219 .ended-banner{display:flex;flex-direction:column;gap:4px;background:#131735;color:#fff;border-radius:14px;padding:14px 16px;margin:0 0 18px;font-size:12.5px;line-height:1.5}
.e1219 .ended-banner b{font-size:14px;font-weight:900;letter-spacing:-.01em}
.e1219 .ended-banner span{color:#CDD3E6}
.e1219 .ended-banner a{align-self:flex-start;margin-top:4px;color:#7DD3FC;font-weight:800;text-decoration:underline;text-underline-offset:2px}
.e1219 .kicker{text-align:center;font-size:12.5px;font-weight:600;color:#5C6280;letter-spacing:.02em;margin:0 0 10px}
.e1219 .tag{width:fit-content;margin:0 auto 12px;background:#FF583A;color:#fff;font-size:12.5px;font-weight:700;padding:6px 14px;border-radius:999px;transform:rotate(-1.4deg);box-shadow:0 4px 12px rgba(255,88,58,.25)}
.e1219 h1{font-family:inherit;font-weight:900;font-size:clamp(38px,11vw,48px);line-height:1.16;letter-spacing:-.045em;text-align:center;margin:2px 0 0;padding-bottom:2px}
.e1219 h1 em{font-style:normal;color:#FF583A;font-size:1.14em;letter-spacing:-.05em}
.e1219 .marker{text-align:center;margin:10px 0 0}
.e1219 .marker span{display:inline-block;font-size:19px;font-weight:800;letter-spacing:-.02em;padding:5px 12px;background:#FFD038;border-radius:6px;transform:rotate(-.8deg);box-shadow:0 3px 10px rgba(255,208,56,.35)}
.e1219 .lead{text-align:center;font-size:12.5px;line-height:1.55;color:#4A5070;margin:10px 4px 0}
.e1219 .chips{list-style:none;display:flex;flex-wrap:wrap;justify-content:center;gap:6px;padding:0;margin:16px 0 0}
.e1219 .chips li{display:flex;align-items:center;justify-content:center;gap:5px;background:#fff;border:1.5px solid;border-radius:999px;font-size:11.5px;font-weight:700;padding:8px 11px;white-space:nowrap}
.e1219 .chips li::before{content:"";width:6px;height:6px;border-radius:999px;background:currentColor;flex:0 0 auto}
.e1219 .c-mint{color:#14A98E;border-color:#8FE3D2}
.e1219 .c-lilac{color:#7C5BE0;border-color:#CBBDF8}
.e1219 .c-coral{color:#FF583A;border-color:#FFB6A5}
.e1219 .date-card{background:#171B3D;border-radius:18px;padding:16px 18px;margin-top:14px;text-align:center;color:#fff;box-shadow:0 10px 24px -12px rgba(23,27,61,.55)}
.e1219 .date-card strong{display:block;font-size:clamp(24px,7vw,28px);font-weight:800;letter-spacing:-.03em;line-height:1.2}
.e1219 .date-card span{display:block;color:#C3C9E4;font-size:11.5px;margin-top:5px;line-height:1.5}
.e1219 .prize-card{background:#fff;border:2px solid #FF583A;border-radius:18px;padding:12px 14px;margin-top:10px;box-shadow:0 8px 20px -14px rgba(255,88,58,.55)}
.e1219 .prize-row{display:flex;align-items:center;gap:10px;padding:4px 0}
.e1219 .prize-row-2{border-top:1px dashed #E7E2DA;margin-top:4px;padding-top:10px}
.e1219 .prize-ico{font-size:26px;line-height:1;flex:0 0 auto}
.e1219 .prize-txt b{display:block;font-size:16.5px;font-weight:900;letter-spacing:-.02em;line-height:1.25}
.e1219 .prize-row-2 .prize-txt b{font-size:14.5px;color:#FF583A}
.e1219 .prize-txt small{display:block;font-size:11px;color:#6B7190;margin-top:1px}
.e1219 .cta{display:flex;align-items:center;justify-content:center;gap:8px;margin-top:16px;min-height:58px;padding:14px 18px;background:linear-gradient(135deg,#FF6B45,#FF3D2E);color:#fff;border-radius:16px;font-size:18px;font-weight:900;letter-spacing:-.02em;text-decoration:none;box-shadow:0 12px 26px -10px rgba(255,61,46,.65);animation:ctaPulse 2.4s ease-in-out infinite}
.e1219 .cta:active{transform:scale(.985)}
.e1219 .cta span{font-size:20px;line-height:1}
@keyframes ctaPulse{0%,100%{box-shadow:0 12px 26px -10px rgba(255,61,46,.65)}50%{box-shadow:0 14px 32px -8px rgba(255,61,46,.85)}}
.e1219 .cta-note{text-align:center;font-size:11.5px;line-height:1.6;color:#5C6280;margin:9px 0 0}
.e1219 .share{display:block;width:100%;margin-top:10px;background:#fff;border:1.5px solid #D8D2C6;border-radius:12px;padding:10px;font-size:12.5px;font-weight:700;color:#3B4160;font-family:inherit;cursor:pointer}
.e1219 .share:active{background:#F4EFE6}
.e1219 .copied{text-align:center;font-size:11px;color:#14A98E;margin:7px 0 0;line-height:1.5}
.e1219 .steps{list-style:none;margin:18px 0 0;padding:0;display:grid;gap:7px}
.e1219 .steps li{display:flex;align-items:center;gap:9px;background:#fff;border:1px solid #EFE8DA;border-radius:12px;padding:10px 12px;font-size:12.5px;color:#3B4160;line-height:1.4}
.e1219 .steps b{flex:0 0 auto;display:grid;place-items:center;width:20px;height:20px;border-radius:999px;background:#22C5A6;color:#fff;font-size:11.5px;font-weight:800}
.e1219 .deadline{display:flex;align-items:center;gap:10px;margin-top:16px;background:#FFD038;border-radius:16px;padding:13px 15px}
.e1219 .deadline div{min-width:0}
.e1219 .deadline b{display:block;font-size:14px;font-weight:900;letter-spacing:-.02em}
.e1219 .deadline span{display:block;font-size:10.5px;font-weight:600;color:#6A5300;margin-top:2px;line-height:1.4}
.e1219 .deadline i{margin-left:auto;flex:0 0 auto;font-style:normal;font-size:15px;font-weight:900;background:#171B3D;color:#FFD038;padding:6px 11px;border-radius:999px;letter-spacing:.02em}
.e1219 .live{text-align:center;font-size:11.5px;color:#5C6280;margin:9px 0 0}
.e1219 .live b{color:#FF583A}
.e1219 .facts{margin-top:20px;background:rgba(255,255,255,.72);border:1px solid #EFE8DA;border-radius:16px;padding:14px 15px}
.e1219 .facts h2{font-size:12px;font-weight:800;color:#7A8099;letter-spacing:.08em;margin:0 0 8px;font-family:inherit}
.e1219 .facts dl{margin:0;display:grid;gap:7px}
.e1219 .facts dl div{display:flex;gap:10px;font-size:12px;line-height:1.45}
.e1219 .facts dt{flex:0 0 46px;color:#8A8FA6;font-weight:700}
.e1219 .facts dd{margin:0;color:#2C3150;font-weight:600}
.e1219 .more{display:flex;justify-content:center;gap:16px;margin-top:18px;font-size:11.5px}
.e1219 .more a{color:#5C6280;text-decoration:underline;text-underline-offset:3px;text-decoration-color:rgba(92,98,128,.35)}
.e1219 .foot{text-align:center;font-size:10px;color:#9AA0B4;margin:22px 0 0;line-height:1.6}
.e1219 .faq1219{margin-top:20px;background:rgba(255,255,255,.72);border:1px solid #EFE8DA;border-radius:16px;padding:14px 15px}
@media (max-width:380px){
  .e1219 .chips li{font-size:10.5px}
  .e1219 .prize-txt b{font-size:15px}
  .e1219 .prize-row-2 .prize-txt b{font-size:13px}
}
`;