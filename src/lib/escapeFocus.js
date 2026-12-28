/* escapeFocus.js — 방탈출 "게임 집중 모드" (2026-12-28)
 *
 * 주은 양 실기기(iPhone Safari) 제보: 방탈출을 하다 보면 화면이 위아래·좌우로 출렁이고
 * 퀴즈 입력창을 누르면 화면이 밀려 "어? 화면 어디갔지?"가 된다.
 *
 * 해결:
 *  1) useEscapeFocusMode(active) — 플레이 중 html.esc-focus 를 켜서
 *     · 페이지 스크롤·바운스 잠금 (overflow hidden · overscroll-behavior none · body fixed)
 *     · 우하단 플로팅 버튼(💬 AI 도우미 · 🐛 버그 신고) 숨김 — 퀴즈 입력창을 가리지 않게
 *     · visualViewport 높이/위치를 CSS 변수(--esc-vv-h / --esc-vv-top)로 반영 →
 *       가상 키보드가 올라와도 무대(.esc-stage)가 보이는 화면에 딱 맞춰 줄어든다.
 *  2) .esc-stage — 사이트 헤더·하얀 여백 위에 덮는 진짜 풀스크린 고정 무대
 *  3) .esc-quiz-wrap / .esc-quiz-card — 무대 안에서 키보드 바로 위에 붙는 퀴즈 카드
 *
 * 끄면(나가기·결과 화면) 원래 스크롤 위치까지 그대로 복구한다.
 */
import { useEffect } from 'react';

const STYLE_ID = 'esc-focus-mode-style';

export const ESCAPE_FOCUS_CSS = `
html.esc-focus, html.esc-focus body {
  overflow: hidden !important;
  overscroll-behavior: none !important;
  height: 100% !important;
  max-height: 100% !important;
  touch-action: none;
}
html.esc-focus body {
  position: fixed !important;
  inset: 0 !important;
  width: 100% !important;
  max-width: 100% !important;
}
/* 플로팅 버튼(💬 AI 안내 도우미 · 🐛 버그 신고)과 열린 패널은 게임 중 숨긴다 */
html.esc-focus #ahw-root,
html.esc-focus .ahw-fab,
html.esc-focus .ahw-panel,
html.esc-focus #bmn-bug-btn,
html.esc-focus .bmn-bug-btn,
html.esc-focus .bmn-bug-back {
  display: none !important;
}
/* 진짜 풀스크린 무대 — visualViewport(가상 키보드 포함)에 맞춰 높이·위치가 바뀐다 */
.esc-stage {
  position: fixed;
  left: 0;
  right: 0;
  top: var(--esc-vv-top, 0px);
  width: 100%;
  height: var(--esc-vv-h, 100dvh);
  max-height: var(--esc-vv-h, 100dvh);
  z-index: 2147482500;
  overflow: hidden;
  overscroll-behavior: none;
  touch-action: none;
  -webkit-user-select: none;
  user-select: none;
  -webkit-tap-highlight-color: transparent;
  display: flex;
  flex-direction: column;
  background: #071021;
  /* 부모의 space-y 같은 자동 여백이 fixed 무대를 12px 밀지 않게 */
  margin: 0 !important;
  border-radius: 0 !important;
  max-width: none !important;
}
.esc-stage button,
.esc-stage a,
.esc-stage input {
  -webkit-user-select: auto;
  user-select: auto;
}
/* 무대 안에서만 스크롤이 필요한 곳(결과·순위·퀴즈 본문)은 부드럽게 내부 스크롤 */
.esc-stage-scroll {
  overflow-y: auto;
  overscroll-behavior: contain;
  -webkit-overflow-scrolling: touch;
  touch-action: pan-y;
}
/* 퀴즈 카드 — 무대(=보이는 화면) 맨 아래에 붙고, 키보드가 올라오면 그 위에 선다 */
.esc-quiz-wrap {
  position: absolute;
  inset: 0;
  z-index: 40;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  padding: 8px;
  padding-bottom: max(8px, env(safe-area-inset-bottom));
  background: rgba(2, 6, 23, 0.62);
  -webkit-backdrop-filter: blur(2px);
  backdrop-filter: blur(2px);
  touch-action: none;
}
@media (min-width: 640px) {
  .esc-quiz-wrap { align-items: center; padding: 16px; }
}
.esc-quiz-card {
  width: 100%;
  max-width: 32rem;
  max-height: 100%;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.esc-quiz-body {
  min-height: 0;
  flex: 1 1 auto;
  overflow-y: auto;
  overscroll-behavior: contain;
  -webkit-overflow-scrolling: touch;
  touch-action: pan-y;
}
/* iOS Safari 는 입력창 글자가 16px 보다 작으면 포커스 순간 화면을 확대한다 — 확대(출렁임) 방지 */
.esc-quiz-input { font-size: 16px !important; }
@media print {
  .esc-stage, .esc-quiz-wrap { display: none !important; }
}
`;

function ensureStyle() {
  if (typeof document === 'undefined') return;
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = ESCAPE_FOCUS_CSS;
  document.head.appendChild(style);
}

/** 게임 집중 모드 켜기/끄기 — active 가 true 인 동안만 잠금·숨김·뷰포트 연동 */
export function useEscapeFocusMode(active) {
  useEffect(() => {
    if (!active || typeof document === 'undefined' || typeof window === 'undefined') return undefined;
    ensureStyle();
    const html = document.documentElement;
    const savedY = window.scrollY || window.pageYOffset || 0;
    const vv = window.visualViewport;
    const apply = () => {
      const h = vv ? vv.height : window.innerHeight;
      const top = vv ? vv.offsetTop : 0;
      html.style.setProperty('--esc-vv-h', `${Math.max(1, Math.round(h))}px`);
      html.style.setProperty('--esc-vv-top', `${Math.max(0, Math.round(top))}px`);
    };
    html.classList.add('esc-focus');
    apply();
    let disposed = false;
    let rafId = 0;
    // iOS Safari: 포커스 때문에 레이아웃이 밀려난 스크롤을 원위치(0)로 되돌린다
    const keepTop = () => { try { window.scrollTo(0, 0); } catch (e) { /* noop */ } };
    keepTop();
    const onViewport = () => { if (disposed) return; apply(); keepTop(); };
    if (vv) {
      vv.addEventListener('resize', onViewport);
      vv.addEventListener('scroll', onViewport);
    }
    window.addEventListener('resize', onViewport);
    window.addEventListener('orientationchange', onViewport);
    const onFocusIn = () => {
      if (disposed) return;
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(onViewport);
    };
    document.addEventListener('focusin', onFocusIn);
    // 무대 밖(배경 페이지)으로 스크롤이 새지 않게 — 잠금 중에는 window 스크롤을 막는다
    const onScroll = () => { if (!disposed && (window.scrollY || window.pageYOffset)) keepTop(); };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      disposed = true;
      if (rafId) cancelAnimationFrame(rafId);
      html.classList.remove('esc-focus');
      html.style.removeProperty('--esc-vv-h');
      html.style.removeProperty('--esc-vv-top');
      if (vv) {
        vv.removeEventListener('resize', onViewport);
        vv.removeEventListener('scroll', onViewport);
      }
      window.removeEventListener('resize', onViewport);
      window.removeEventListener('orientationchange', onViewport);
      document.removeEventListener('focusin', onFocusIn);
      window.removeEventListener('scroll', onScroll);
      // 나가면 원래 있던 스크롤 자리로 깔끔히 복구
      requestAnimationFrame(() => { try { window.scrollTo(0, savedY); } catch (e) { /* noop */ } });
    };
  }, [active]);
}

export default useEscapeFocusMode;
