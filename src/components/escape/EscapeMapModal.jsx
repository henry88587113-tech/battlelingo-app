import { useEffect, useRef } from "react";
import { Map as MapIcon, X } from "lucide-react";
import { ESCAPE_TIERS } from "@/lib/escapeRoom";

/**
 * 전체 지도 모달 — 미로 아래 미니맵을 누르면 열린다.
 *  · 미니맵과 같은 미로(map)를 큰 캔버스에 다시 그린다(벽·잠긴 문·연 문·출발점·출구·내 위치).
 *  · 닫기: 오른쪽 위 ✕ · 바깥(어두운 배경) 클릭 · ESC.
 *  · 경기 중에도 열 수 있고(잠금 없음), 지도는 열린 문이 바뀌면 다시 그린다.
 */
export default function EscapeMapModal({ map, opened = [], pos = null, language = "ko", playerName = "", onClose }) {
  const ko = language !== "en";
  const canvasRef = useRef(null);
  const wrapRef = useRef(null);
  const openedKey = [...opened].sort().join(",");

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        onClose?.();
      }
    };
    // 캡처 단계로 잡아 이동키(ESC 포함) 처리보다 먼저 닫는다.
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap || !map) return undefined;

    const draw = () => {
      const rect = wrap.getBoundingClientRect();
      const dpr = Math.min(2.5, window.devicePixelRatio || 1);
      const w = Math.max(240, Math.floor(rect.width));
      const h = Math.max(200, Math.floor(rect.height));
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      // 미로를 화면에 꽉 차게(비율 유지) — 가로·세로 중 좁은 쪽에 맞춘다.
      const tile = Math.min((w - 8) / map.cols, (h - 8) / map.rows);
      const ox = (w - tile * map.cols) / 2;
      const oy = (h - tile * map.rows) / 2;

      ctx.fillStyle = "#03060f";
      ctx.fillRect(0, 0, w, h);

      // 1) 바닥
      for (let y = 0; y < map.rows; y += 1) {
        for (let x = 0; x < map.cols; x += 1) {
          ctx.fillStyle = map.walls[y][x] === 0 ? "rgba(30, 58, 92, 0.55)" : "rgba(9, 16, 30, 0.95)";
          ctx.fillRect(ox + x * tile, oy + y * tile, tile + 0.4, tile + 0.4);
        }
      }

      // 2) 문 — 연 문은 초록, 잠긴 문은 등급 색.
      const openedSet = new Set(opened);
      for (const door of map.doors || []) {
        const tier = ESCAPE_TIERS[door.tier] || ESCAPE_TIERS.normal;
        const isOpen = openedSet.has(door.id);
        ctx.fillStyle = isOpen ? "rgba(52, 211, 153, 0.9)" : tier.color;
        ctx.globalAlpha = isOpen ? 0.95 : 0.85;
        ctx.fillRect(ox + door.x * tile + tile * 0.12, oy + door.y * tile + tile * 0.12, tile * 0.76, tile * 0.76);
        ctx.globalAlpha = 1;
        ctx.fillStyle = isOpen ? "#04101a" : "rgba(4, 16, 26, 0.92)";
        ctx.font = `bold ${Math.max(7, Math.round(tile * 0.34))}px system-ui, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(isOpen ? "✓" : door.id.replace(/^D0?/, ""), ox + door.x * tile + tile / 2, oy + door.y * tile + tile / 2 + 0.5);
      }

      // 3) 출발점(S) · 출구(E)
      const mark = (cell, label, color) => {
        if (!cell) return;
        ctx.fillStyle = color;
        ctx.font = `bold ${Math.max(8, Math.round(tile * 0.5))}px system-ui, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(label, ox + cell.x * tile + tile / 2, oy + cell.y * tile + tile / 2);
      };
      mark(map.start, "S", "rgba(148, 199, 255, 0.9)");
      mark(map.exit, "E", "#fbbf24");

      // 4) 내 위치 — 깜빡이는 고리 + 점
      if (pos && Number.isFinite(pos.x) && Number.isFinite(pos.y)) {
        const cx = ox + Number(pos.x) * tile + tile / 2;
        const cy = oy + Number(pos.y) * tile + tile / 2;
        const pulse = 0.5 + 0.5 * Math.sin(Date.now() / 320);
        ctx.strokeStyle = `rgba(125, 243, 255, ${0.5 + pulse * 0.4})`;
        ctx.lineWidth = Math.max(1.5, tile * 0.12);
        ctx.beginPath();
        ctx.arc(cx, cy, tile * (0.55 + pulse * 0.12), 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = "#a5f3fc";
        ctx.beginPath();
        ctx.arc(cx, cy, tile * 0.28, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(wrap);
    window.addEventListener("resize", draw);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", draw);
    };
  }, [map, openedKey, pos?.x, pos?.y]);

  if (!map) return null;
  const total = (map.doors || []).length;
  const openCount = (map.doors || []).filter((door) => opened.includes(door.id)).length;

  return (
    <div
      data-escape-map-modal=""
      className="fixed inset-0 z-[170] flex items-center justify-center bg-[#02050d]/85 p-3 backdrop-blur-sm"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose?.();
      }}
    >
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-cyan-400/30 bg-[#050b18] shadow-[0_30px_80px_-30px_rgba(0,0,0,0.95)]">
        <div className="flex items-center gap-2 border-b border-white/10 px-4 py-3">
          <MapIcon className="h-4 w-4 text-cyan-300" />
          <p className="min-w-0 flex-1 font-display text-[12px] font-bold uppercase tracking-[0.16em] text-cyan-100">
            {ko ? "전체 지도" : "Full map"}
            <span className="ml-2 font-sans text-[10px] font-normal normal-case tracking-normal text-slate-400">
              {ko ? "연 문" : "Cleared"} {openCount}/{total}
              {playerName ? ` · ${playerName}` : ""}
            </span>
          </p>
          <button
            type="button"
            onClick={onClose}
            data-testid="escape-map-close"
            aria-label={ko ? "닫기" : "Close"}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-white/10 text-slate-400 transition hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div ref={wrapRef} className="min-h-0 flex-1 p-2">
          <canvas ref={canvasRef} data-escape-map-canvas className="block h-full w-full rounded-xl border border-white/10" style={{ height: "min(70vh, 560px)" }} />
        </div>
        <div className="flex flex-wrap items-center gap-2 border-t border-white/10 px-4 py-2 text-[10px] text-slate-400">
          <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-emerald-400" /> {ko ? "연 문" : "open"}</span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-sm" style={{ background: "#94a3b8" }} /> {ko ? "잠긴 문 = 등급 색(쉬움·보통·보스)" : "locked = tier colour"}
          </span>
          <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-cyan-200" /> {ko ? "내 위치" : "you"}</span>
          <span className="ml-auto">{ko ? "바깥을 누르거나 ESC로 닫습니다" : "Tap outside or press ESC to close"}</span>
        </div>
      </div>
    </div>
  );
}
