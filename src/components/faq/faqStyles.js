/* FAQ 공통 스타일 — 어두운 앱 화면(/faq, 대회 상세)과 밝은 화면(/1219) 모두에서 쓴다.
   색은 CSS 변수로만 바꾸므로 마크업은 하나로 유지한다. */
export const FAQ_CSS = `
.blfaq{
  --faq-card:rgba(255,255,255,.04);
  --faq-card-2:rgba(255,255,255,.02);
  --faq-line:rgba(255,255,255,.10);
  --faq-line-strong:rgba(255,255,255,.18);
  --faq-fg:#e6ebf6;
  --faq-strong:#ffffff;
  --faq-dim:#8f9cb5;
  --faq-accent:#22d3ee;
  --faq-accent-soft:rgba(34,211,238,.12);
  --faq-chip:rgba(34,211,238,.10);
  --faq-shadow:none;
  color:var(--faq-fg);
  font-family:inherit;
  word-break:keep-all;
  overflow-wrap:break-word;
}
.blfaq.blfaq-light{
  --faq-card:#ffffff;
  --faq-card-2:rgba(255,255,255,.72);
  --faq-line:#efe7d9;
  --faq-line-strong:#e2d9c8;
  --faq-fg:#3b4160;
  --faq-strong:#131735;
  --faq-dim:#6b7190;
  --faq-accent:#ff583a;
  --faq-accent-soft:rgba(255,88,58,.10);
  --faq-chip:rgba(255,88,58,.10);
  --faq-shadow:0 8px 20px -16px rgba(23,27,61,.45);
}
.blfaq *{box-sizing:border-box}
.blfaq .blfaq-head{display:flex;flex-direction:column;gap:6px}
.blfaq .blfaq-eyebrow{font-size:10px;font-weight:700;letter-spacing:.22em;text-transform:uppercase;color:var(--faq-accent);margin:0}
.blfaq .blfaq-title{font-size:clamp(20px,3.4vw,26px);font-weight:800;letter-spacing:-.02em;color:var(--faq-strong);margin:0;line-height:1.25}
.blfaq.blfaq-light .blfaq-title{font-size:clamp(19px,4.6vw,22px)}
.blfaq .blfaq-sub{margin:0;font-size:12.5px;line-height:1.6;color:var(--faq-dim)}
.blfaq .blfaq-badge{display:inline-flex;align-items:center;gap:6px;align-self:flex-start;border-radius:999px;background:var(--faq-chip);color:var(--faq-accent);border:1px solid var(--faq-accent-soft);padding:4px 10px;font-size:10.5px;font-weight:700;margin-top:2px}
.blfaq .blfaq-badge::before{content:"";width:6px;height:6px;border-radius:999px;background:currentColor}

.blfaq .blfaq-facts{margin:14px 0 0;border:1px solid var(--faq-line);background:var(--faq-card-2);border-radius:16px;padding:6px 14px}
.blfaq .blfaq-facts-title{font-size:10px;font-weight:700;letter-spacing:.16em;text-transform:uppercase;color:var(--faq-dim);margin:10px 0 4px}
.blfaq .blfaq-facts dl{margin:0;display:grid;gap:0}
.blfaq .blfaq-fact{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;padding:7px 0;border-bottom:1px dashed var(--faq-line)}
.blfaq .blfaq-fact:last-child{border-bottom:0}
.blfaq .blfaq-fact dt{flex:0 0 auto;font-size:11px;color:var(--faq-dim);font-weight:600}
.blfaq .blfaq-fact dd{margin:0;text-align:end;font-size:11.5px;font-weight:700;color:var(--faq-strong);line-height:1.45}

.blfaq .blfaq-list{display:flex;flex-direction:column;gap:8px;margin-top:14px}
.blfaq .blfaq-item{border:1px solid var(--faq-line);background:var(--faq-card);border-radius:16px;overflow:hidden;box-shadow:var(--faq-shadow);transition:border-color .2s ease,background .2s ease}
.blfaq .blfaq-item.is-open{border-color:var(--faq-line-strong)}
.blfaq .blfaq-btn{display:flex;width:100%;align-items:center;gap:10px;padding:14px 14px;background:transparent;border:0;text-align:start;cursor:pointer;color:inherit;font:inherit}
.blfaq .blfaq-btn:hover{background:var(--faq-card-2)}
.blfaq .blfaq-btn:focus-visible{outline:2px solid var(--faq-accent);outline-offset:-2px}
.blfaq .blfaq-num{flex:0 0 auto;display:grid;place-items:center;width:22px;height:22px;border-radius:8px;background:var(--faq-chip);color:var(--faq-accent);font-size:10.5px;font-weight:800}
.blfaq .blfaq-q{flex:1;min-width:0;font-size:13.5px;font-weight:700;color:var(--faq-strong);line-height:1.45}
.blfaq .blfaq-caret{flex:0 0 auto;width:16px;height:16px;color:var(--faq-dim);transition:transform .22s ease}
.blfaq .blfaq-item.is-open .blfaq-caret{transform:rotate(180deg);color:var(--faq-accent)}
.blfaq .blfaq-panel{display:grid;grid-template-rows:0fr;transition:grid-template-rows .24s ease}
.blfaq .blfaq-panel.is-open{grid-template-rows:1fr}
.blfaq .blfaq-panel-inner{overflow:hidden}
.blfaq .blfaq-a{padding-block:0 14px;padding-inline:46px 14px}
.blfaq .blfaq-lead{margin:0;font-size:13px;font-weight:700;color:var(--faq-fg);line-height:1.6}
.blfaq .blfaq-lead::before{content:"→ ";color:var(--faq-accent)}
.blfaq .blfaq-points{margin:8px 0 0;padding:0;list-style:none;display:flex;flex-direction:column;gap:6px}
.blfaq .blfaq-points li{position:relative;padding-inline-start:14px;font-size:12.5px;line-height:1.7;color:var(--faq-dim)}
.blfaq .blfaq-points li::before{content:"";position:absolute;inset-inline-start:0;top:.72em;width:5px;height:5px;border-radius:999px;background:var(--faq-accent);opacity:.65}
.blfaq .blfaq-foot{margin:12px 0 0;display:flex;flex-wrap:wrap;align-items:center;gap:8px;font-size:11.5px;color:var(--faq-dim)}
.blfaq .blfaq-foot a{color:var(--faq-accent);font-weight:700;text-decoration:underline;text-underline-offset:3px}

/* 글꼴: 한국어 서브셋 폰트를 물려받는 페이지(/1219)에서도 미얀마어·아랍어가 깨지지 않게 한다. */
:root[data-bl-lang="my"] .blfaq, :root[data-bl-lang="my"] .blfaq *{font-family:"Noto Sans Myanmar","Padauk","Myanmar Text","Pyidaungsu",system-ui,sans-serif}
:root[data-bl-lang="ar"] .blfaq, :root[data-bl-lang="ar"] .blfaq *{font-family:"Noto Sans Arabic","Segoe UI",Tahoma,system-ui,sans-serif}

/* 일반 FAQ 페이지(어두운 화면) 전용 칩 */
.blfaq .blfaq-chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:16px}
.blfaq .blfaq-chip{border:1px solid var(--faq-line);background:var(--faq-card);color:var(--faq-dim);border-radius:999px;padding:7px 12px;font-size:11.5px;font-weight:700;cursor:pointer;font:inherit;transition:all .18s ease}
.blfaq .blfaq-chip:hover{color:var(--faq-strong);border-color:var(--faq-line-strong)}
.blfaq .blfaq-chip.is-active{background:var(--faq-accent-soft);border-color:var(--faq-accent);color:var(--faq-accent)}
.blfaq .blfaq-count{margin:14px 0 0;font-size:11px;color:var(--faq-dim);letter-spacing:.02em}
.blfaq .blfaq-empty{margin-top:14px;border:1px dashed var(--faq-line);border-radius:16px;padding:22px;text-align:center;font-size:12px;color:var(--faq-dim)}
.blfaq .blfaq-cta{display:grid;gap:8px;margin-top:16px}
@media (min-width:640px){.blfaq .blfaq-cta{grid-template-columns:1fr 1fr}}
.blfaq .blfaq-cta a{display:flex;align-items:center;gap:10px;border:1px solid var(--faq-line);background:var(--faq-card);border-radius:16px;padding:13px 14px;text-decoration:none;color:var(--faq-strong);transition:all .18s ease}
.blfaq .blfaq-cta a:hover{border-color:var(--faq-accent);background:var(--faq-accent-soft)}
.blfaq .blfaq-cta strong{display:block;font-size:12.5px;font-weight:800}
.blfaq .blfaq-cta span{display:block;font-size:11px;color:var(--faq-dim);margin-top:2px}
.blfaq .blfaq-cta i{font-style:normal;font-size:18px;line-height:1}
`;
