import { useEffect, useMemo, useRef } from "react";
import { Radio, Timer } from "lucide-react";
import { ESCAPE_DOORS, ESCAPE_TEAMS, ESCAPE_TIERS, escapeTeamOf, formatEscapeTime } from "@/lib/escapeRoom";
import { drawNameTag, paletteColor } from "@/components/escape/nameTag";

const keyAt = (x, y) => `${x},${y}`;
// 선수별 색 — 3:3 팀전에서는 팀 색(블루 #3B82F6 · 레드 #EF4444), 개인전은 기존 팔레트.
function entryColor(entry) {
  const team = escapeTeamOf(entry);
  return team ? ESCAPE_TEAMS[team].color : paletteColor(entry?.uid);
}

/**
 * 중계용 미로 화면 — 선택한 선수의 아바타 위치·열린 문·현재 푼 문제 상태를 보여 준다.
 * 실제 플레이 화면이 아니라 방 DB에 동기화된 스냅샷을 그린다.
 *
 * 깜박임 주의: 부모(중계 보드)가 경과 시간을 자주 갱신하면 props 가 매번 새 객체/배열이 된다.
 * 그때마다 이 effect 가 다시 돌면 resize() 가 canvas.width 를 다시 잡아 화면이 깜박이므로,
 * 그리는 데 쓰는 값은 stateRef 에 담고 effect 는 map 이 바뀔 때만 다시 시작한다.
 */
export default function EscapeSpectatorMap({
  map,
  player,
  others = [],
  accent = "#22d3ee",
  language = "ko",
  startedAt = 0,
  now = Date.now(),
  heightClass = "h-[300px] w-full sm:h-[380px]",
  showLive = true,
  bare = false,
  showAll = false,
  maxOthers,
  labelTop = 5,
  onSelectPlayer = null,
}) {
  const ko = language !== "en";
  const canvasRef = useRef(null);
  const wrapRef = useRef(null);
  // 선수 아이콘 클릭 판정용 — 그리기 루프가 매 프레임 채운다(화면 좌표).
  const hitsRef = useRef([]);
  const opened = useMemo(() => new Set(player?.opened || []), [player?.opened]);
  const activeDoor = player?.activeDoor || "";
  const escaped = player?.escapedMs != null;
  const elapsed = escaped ? Number(player.escapedMs) : startedAt ? Math.max(0, now - startedAt) : 0;

  // 매 렌더마다 최신 값만 담아 둔다(그리기 루프는 이 값만 읽는다).
  const stateRef = useRef({ player, others, opened, activeDoor, accent, showAll, maxOthers, labelTop });
  stateRef.current = { player, others, opened, activeDoor, accent, showAll, maxOthers, labelTop };
  // 클릭 → 오른쪽 문제 전환. 그리기 루프가 이 값으로 "누를 수 있는 선수"를 표시한다.
  const onSelectPlayerRef = useRef(onSelectPlayer);
  onSelectPlayerRef.current = onSelectPlayer;

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap || !map) return undefined;
    const ctx = canvas.getContext("2d");
    let raf = 0;
    let size = { w: 320, h: 240 };

    const resize = () => {
      // 중계 보드는 transform: scale()로 축소되므로 getBoundingClientRect(축소된 화면 크기)가 아니라
      // 레이아웃 크기(clientWidth/Height)로 캔버스를 잡아야 축소 후에도 미로가 패널을 꽉 채운다.
      const dpr = Math.min(2.5, window.devicePixelRatio || 1);
      const next = { w: Math.max(220, Math.floor(wrap.clientWidth)), h: Math.max(160, Math.floor(wrap.clientHeight)) };
      // 크기가 그대로면 다시 잡지 않는다 — 매번 잡으면 화면이 깜박인다.
      if (next.w === size.w && next.h === size.h) return;
      size = next;
      const bw = Math.floor(size.w * dpr);
      const bh = Math.floor(size.h * dpr);
      if (canvas.width !== bw || canvas.height !== bh) {
        canvas.width = bw;
        canvas.height = bh;
      }
      // CSS(h-full w-full)가 표시 크기를 맡는다 — px 로 고정하면 부모 그리드 폭을 밀어내는 루프가 생긴다.
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(wrap);

    const draw = (time) => {
      // 그리기 값은 stateRef 에서 읽는다(부모가 리렌더해도 캔버스를 다시 잡지 않는다).
      const state = stateRef.current;
      const opened = state.opened;
      const activeDoor = state.activeDoor;
      const player = state.player;
      const others = state.others;
      const accent = state.accent;
      const { w, h } = size;
      const tile = Math.max(4, Math.min(w / map.cols, h / map.rows));
      const offsetX = (w - tile * map.cols) / 2;
      const offsetY = (h - tile * map.rows) / 2;
      ctx.clearRect(0, 0, w, h);
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, "#050a16");
      bg.addColorStop(1, "#03060f");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      // 중계 보드와 같은 골드 무대 조명 — 미로 위/아래 여백이 검은 띠로 보이지 않게.
      const glow = ctx.createRadialGradient(w / 2, h * 1.02, 8, w / 2, h * 1.02, Math.max(w, h) * 0.72);
      glow.addColorStop(0, "rgba(246, 222, 148, 0.12)");
      glow.addColorStop(0.55, "rgba(40, 90, 160, 0.08)");
      glow.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);

      // 위/아래 여백에는 같은 미로를 크게 흐리게 깔아 무대 배경처럼 채운다.
      const cover = Math.max(w / map.cols, h / map.rows);
      const coverX = (w - cover * map.cols) / 2;
      const coverY = (h - cover * map.rows) / 2;
      ctx.save();
      ctx.globalAlpha = 0.16;
      ctx.fillStyle = "#8fb4e6";
      for (let y = 0; y < map.rows; y += 1) {
        for (let x = 0; x < map.cols; x += 1) {
          if (map.walls[y][x] === 0) continue;
          ctx.fillRect(coverX + x * cover, coverY + y * cover, Math.max(1, cover - 1.5), Math.max(1, cover - 1.5));
        }
      }
      ctx.restore();
      const veil = ctx.createLinearGradient(0, 0, 0, h);
      veil.addColorStop(0, "rgba(4, 8, 18, 0.55)");
      veil.addColorStop(0.24, "rgba(4, 8, 18, 0.12)");
      veil.addColorStop(0.76, "rgba(4, 8, 18, 0.12)");
      veil.addColorStop(1, "rgba(4, 8, 18, 0.6)");
      ctx.fillStyle = veil;
      ctx.fillRect(0, 0, w, h);

      for (let y = 0; y < map.rows; y += 1) {
        for (let x = 0; x < map.cols; x += 1) {
          if (map.walls[y][x] !== 0) continue;
          ctx.fillStyle = "#0b1730";
          ctx.fillRect(offsetX + x * tile, offsetY + y * tile, tile + 0.4, tile + 0.4);
        }
      }
      ctx.fillStyle = "rgba(44, 70, 126, 0.98)";
      for (let y = 0; y < map.rows; y += 1) {
        for (let x = 0; x < map.cols; x += 1) {
          if (map.walls[y][x] === 0) continue;
          ctx.fillRect(offsetX + x * tile, offsetY + y * tile, Math.max(1, tile - 0.5), Math.max(1, tile - 0.5));
        }
      }

      // 문
      for (const door of map.doors) {
        const tier = ESCAPE_TIERS[door.tier] || ESCAPE_TIERS.normal;
        const px = offsetX + door.x * tile;
        const py = offsetY + door.y * tile;
        const isOpen = opened.has(door.id);
        if (isOpen) {
          ctx.fillStyle = "rgba(52, 211, 153, 0.35)";
          ctx.fillRect(px + tile * 0.1, py + tile * 0.1, tile * 0.8, tile * 0.8);
        } else {
          ctx.fillStyle = tier.soft;
          ctx.fillRect(px + tile * 0.08, py + tile * 0.08, tile * 0.84, tile * 0.84);
          ctx.strokeStyle = tier.color;
          ctx.lineWidth = Math.max(1, tile * 0.09);
          ctx.strokeRect(px + tile * 0.08, py + tile * 0.08, tile * 0.84, tile * 0.84);
        }
        if (door.id === activeDoor) {
          const pulse = 0.55 + 0.45 * Math.sin(time / 260);
          ctx.strokeStyle = `rgba(255, 255, 255, ${pulse})`;
          ctx.lineWidth = Math.max(1.5, tile * 0.14);
          ctx.strokeRect(px - tile * 0.1, py - tile * 0.1, tile * 1.2, tile * 1.2);
        }
      }

      // 탈출구 — 중계 화면에서도 한눈에 보이게: 빛무리 + 꽉 찬 출구 배지(금색, 문을 다 열면 초록) + 깃발 + EXIT 글자.
      const ex = offsetX + (map.exit.x + 0.5) * tile;
      const ey = offsetY + (map.exit.y + 0.5) * tile;
      const allOpen = opened.size >= ESCAPE_DOORS;
      const exitMain = allOpen ? "#34d399" : "#fbbf24";
      const exitSoft = allOpen ? "rgba(52, 211, 153, 0.42)" : "rgba(251, 191, 36, 0.36)";
      const exitPulse = 0.55 + 0.45 * Math.sin(time / 300);
      // 1) 바깥으로 퍼지는 빛
      const exitGlow = ctx.createRadialGradient(ex, ey, tile * 0.15, ex, ey, tile * 1.6);
      exitGlow.addColorStop(0, allOpen ? "rgba(52, 211, 153, 0.6)" : "rgba(251, 191, 36, 0.55)");
      exitGlow.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = exitGlow;
      ctx.beginPath();
      ctx.arc(ex, ey, tile * 1.6, 0, Math.PI * 2);
      ctx.fill();
      // 2) 출구 칸 배지 — 칸을 꽉 채우는 둥근 사각형(금색/초록) + 밝게 맥박치는 테두리
      const bx = offsetX + map.exit.x * tile;
      const by = offsetY + map.exit.y * tile;
      const bw = tile * 0.96;
      ctx.save();
      ctx.fillStyle = exitSoft;
      ctx.fillRect(bx + tile * 0.02, by + tile * 0.02, bw, bw);
      ctx.strokeStyle = exitMain;
      ctx.lineWidth = Math.max(1.5, tile * 0.11);
      ctx.strokeRect(bx + tile * 0.03, by + tile * 0.03, bw, bw);
      ctx.globalAlpha = 0.35 + 0.55 * exitPulse;
      ctx.lineWidth = Math.max(1, tile * 0.06);
      ctx.strokeRect(bx - tile * 0.08, by - tile * 0.08, bw + tile * 0.16, bw + tile * 0.16);
      ctx.restore();
      // 3) 깃발 — 기둥 + 삼각 깃발(출구 표시)
      const fxp = bx + tile * 0.76;
      const fyp = by + tile * 0.1;
      ctx.strokeStyle = exitMain;
      ctx.lineWidth = Math.max(1, tile * 0.07);
      ctx.beginPath();
      ctx.moveTo(fxp, fyp);
      ctx.lineTo(fxp, fyp + tile * 0.28);
      ctx.stroke();
      ctx.fillStyle = exitMain;
      ctx.beginPath();
      ctx.moveTo(fxp, fyp);
      ctx.lineTo(fxp + tile * 0.24, fyp + tile * 0.08);
      ctx.lineTo(fxp, fyp + tile * 0.16);
      ctx.closePath();
      ctx.fill();
      // 4) EXIT 글자 — 어두운 테두리를 먼저 받쳐 미로 위에서도 또렷하게
      const exitFont = Math.max(6.5, tile * (tile >= 22 ? 0.42 : 0.5));
      ctx.font = `900 ${exitFont}px system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineWidth = Math.max(1.5, exitFont * 0.28);
      ctx.strokeStyle = "rgba(3, 7, 18, 0.92)";
      ctx.strokeText("EXIT", ex, ey + tile * 0.1);
      ctx.fillStyle = allOpen ? "#ecfdf5" : "#fff7d6";
      ctx.fillText("EXIT", ex, ey + tile * 0.1);
      // 5) 출구 칸 바로 위 "🚪 EXIT" 이름표 — 칸이 작아도 바로 보이게
      const tagText = "🚪 EXIT";
      const tagFont = Math.max(8, Math.min(13, tile * 0.62));
      ctx.font = `900 ${tagFont}px system-ui, sans-serif`;
      const tagPadX = tagFont * 0.5;
      const tagW = Math.min(tile * 3.2, ctx.measureText(tagText).width + tagPadX * 2);
      const tagH = tagFont * 1.55;
      const tagX = Math.max(2, Math.min(w - tagW - 2, ex - tagW / 2));
      const tagY = Math.max(2, by - tagH - Math.max(2, tile * 0.16));
      ctx.fillStyle = exitMain;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(tagX, tagY, tagW, tagH, tagH * 0.35);
      else ctx.rect(tagX, tagY, tagW, tagH);
      ctx.fill();
      ctx.fillStyle = "#160f02";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(tagText, tagX + tagW / 2, tagY + tagH / 2 + 0.5);

      // 다른 선수들 — 30명 한 방에서도 누가 어디에 있는지 보이게.
      //   선두 labelTop명은 이름표를 크게 달고, 나머지는 선명한 컬러 아이콘으로만 찍어
      //   미로가 이름표로 덮이지 않게 한다(30명 중계 가독성 규칙).
      const progressOf = (entry) =>
        entry?.escapedMs != null
          ? 1e9 - Number(entry.escapedMs)
          : (Number(entry?.doors) || 0) * 100000 - (Number(entry?.penalties) || 0) * 100;
      const allOthers = (others || []).filter((entry) => entry && entry.uid !== player?.uid);
      const limit = Number(state.maxOthers) || (state.showAll ? 40 : 10);
      const rankedOthers = [...allOthers].sort((x, y) => progressOf(y) - progressOf(x));
      const othersList = rankedOthers.slice(0, limit);
      const topN = Math.max(0, Number(state.labelTop) || 0);
      const leaders = new Set(rankedOthers.slice(0, topN).map((entry) => entry.uid));
      const leaderOrder = new Map(rankedOthers.slice(0, topN).map((entry, index) => [entry.uid, index]));
      const hits = [];
      for (const other of othersList) {
        const otherPos = other.pos || map.start;
        const ox = offsetX + (otherPos.x + 0.5) * tile;
        const oy = offsetY + (otherPos.y + 0.5) * tile;
        const color = entryColor(other);
        const gone = other.escapedMs != null;
        const leader = leaders.has(other.uid);
        ctx.save();
        ctx.globalAlpha = gone ? 0.55 : leader ? 1 : 0.92;
        // 팀전이면 아이콘 둘레에 팀 색 링을 한 겹 더 그린다(색만으로도 팀이 바로 보이게).
        if (escapeTeamOf(other)) {
          ctx.strokeStyle = color;
          ctx.globalAlpha = gone ? 0.28 : 0.55;
          ctx.lineWidth = Math.max(1.5, tile * 0.16);
          ctx.beginPath();
          ctx.arc(ox, oy, Math.max(4, tile * 0.5), 0, Math.PI * 2);
          ctx.stroke();
          ctx.globalAlpha = gone ? 0.5 : 0.92;
        }
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(ox, oy, Math.max(2.2, tile * (leader ? 0.4 : 0.3)), 0, Math.PI * 2);
        ctx.fill();
        // 25명 아이콘은 흰 테두리로 어두운 미로 위에서도 또렷하게.
        ctx.strokeStyle = leader ? "#ffffff" : "rgba(255,255,255,0.78)";
        ctx.lineWidth = Math.max(1, tile * (leader ? 0.1 : 0.07));
        ctx.stroke();
        if (gone) {
          ctx.fillStyle = "#04121a";
          ctx.font = `bold ${Math.max(7, tile * 0.34)}px sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText("✓", ox, oy + 0.5);
        }
        ctx.restore();
        if (leader) {
          // 선두 이름표가 서로 겹치지 않게 순위에 따라 높이를 조금씩 어긋나게 단다.
          const lift = 0.55 + ((leaderOrder.get(other.uid) || 0) % 3) * 0.62;
          drawNameTag(ctx, ox, Math.max(tile * 1.8, oy - tile * lift), {
            text: other.name,
            color,
            fontPx: Math.max(11, tile * 0.78),
            maxWidth: 230,
          });
        }
        hits.push({ uid: other.uid, x: ox, y: oy, r: Math.max(12, tile * 0.75) });
      }

      // 아바타
      const pos = player?.pos || map.start;
      const ax = offsetX + (pos.x + 0.5) * tile;
      const ay = offsetY + (pos.y + 0.5) * tile;
      const playerColor = player ? entryColor(player) : accent;
      const pulse = 0.35 + 0.3 * Math.sin(time / 320);
      if (player && onSelectPlayerRef.current) {
        // 클릭할 수 있는 선수 — 테두리 링으로 "누를 수 있음"을 보여 준다.
        ctx.strokeStyle = "rgba(255,255,255,0.5)";
        ctx.lineWidth = Math.max(1, tile * 0.08);
        ctx.beginPath();
        ctx.arc(ax, ay, Math.max(6, tile * 0.62), 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = playerColor;
      ctx.globalAlpha = pulse;
      ctx.beginPath();
      ctx.arc(ax, ay, tile * 1.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = playerColor;
      ctx.beginPath();
      ctx.arc(ax, ay, Math.max(2.4, tile * 0.42), 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = Math.max(1, tile * 0.1);
      ctx.stroke();
      if (player) {
        drawNameTag(ctx, ax, Math.max(tile * 1.9, ay - tile * 0.62), {
          text: player.name,
          color: playerColor,
          fontPx: Math.max(10, tile * 0.72),
          maxWidth: 240,
        });
        hits.push({ uid: player.uid, x: ax, y: ay, r: Math.max(14, tile * 0.85) });
      }
      hitsRef.current = hits;

      // 검증용 — 중계 화면이 실제로 받은 좌표와 닉네임 배지 목록.
      const castPositions = {};
      othersList.forEach((other) => {
        const otherPos = other.pos || map.start;
        castPositions[other.uid] = `${otherPos.x},${otherPos.y}`;
      });
      if (player) castPositions[player.uid] = `${pos.x},${pos.y}`;
      canvas.dataset.castPositions = JSON.stringify(castPositions);
      canvas.dataset.castLabels = [...othersList.map((other) => other.name || ""), player?.name || ""]
        .filter(Boolean)
        .join("|");
      const castTeams = {};
      othersList.forEach((other) => {
        const team = escapeTeamOf(other);
        if (team) castTeams[other.uid] = team;
      });
      if (player && escapeTeamOf(player)) castTeams[player.uid] = escapeTeamOf(player);
      canvas.dataset.castTeams = JSON.stringify(castTeams);

      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
    };
    // map 이 바뀔 때만 다시 시작한다(선수 위치·이름은 stateRef 로 들어온다).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map]);

  // 클릭 판정 — 캔버스는 CSS 크기와 내부 픽셀(dpr)이 달라 비율로 환산한다.
  // 중계 보드는 transform:scale() 로 즐어 있으므로 getBoundingClientRect 비율을 쓴다.
  const hitTest = (event) => {
    const canvas = canvasRef.current;
    if (!canvas || !onSelectPlayerRef.current) return "";
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return "";
    const px = ((event.clientX - rect.left) / rect.width) * canvas.clientWidth;
    const py = ((event.clientY - rect.top) / rect.height) * canvas.clientHeight;
    let best = null;
    for (const hit of hitsRef.current) {
      const d = Math.hypot(hit.x - px, hit.y - py);
      if (d <= hit.r && (!best || d < best.d)) best = { uid: hit.uid, d };
    }
    return best?.uid || "";
  };

  const handleClick = (event) => {
    const uid = hitTest(event);
    if (uid) onSelectPlayerRef.current?.(uid);
  };

  const handleMove = (event) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (!onSelectPlayerRef.current) {
      canvas.style.cursor = "default";
      return;
    }
    canvas.style.cursor = hitTest(event) ? "pointer" : "default";
  };

  const name = player?.name || (ko ? "선수" : "Player");
  const status = escaped
    ? ko
      ? "탈출 완료"
      : "Escaped"
    : player
      ? ko
        ? "탈출 중"
        : "Escaping"
      : ko
        ? "대기"
        : "Waiting";

  return (
    <div
      data-escape-cast={player?.uid || ""}
      className="overflow-hidden rounded-2xl border border-cyan-400/25 bg-[#040814]"
    >
      {!bare && (
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#050b18]/80 px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          {showLive && (
            <span className="inline-flex items-center gap-1 rounded bg-rose-500/20 px-1.5 py-0.5 font-display text-[9px] font-bold uppercase tracking-[0.14em] text-rose-200">
              <Radio className="h-2.5 w-2.5" /> LIVE
            </span>
          )}
          <p data-no-i18n className="min-w-0 truncate text-[12px] font-semibold text-white">
            {name}
          </p>
          <span
            className={`rounded px-1.5 py-0.5 font-display text-[9px] font-bold ${
              escaped ? "bg-emerald-400/20 text-emerald-200" : "bg-cyan-400/15 text-cyan-200"
            }`}
          >
            {status}
          </span>
        </div>
        <div className="flex items-center gap-2.5 text-[11px] text-slate-300">
          <span className="font-display tabular-nums">
            {ko ? "문" : "Doors"} <span className="text-cyan-200">{player?.doors || 0}</span>/{ESCAPE_DOORS}
          </span>
          <span className="inline-flex items-center gap-1 font-display tabular-nums text-slate-200">
            <Timer className="h-3 w-3 text-cyan-300" /> {formatEscapeTime(elapsed)}
          </span>
          {activeDoor ? (
            <span className="rounded bg-white/10 px-1.5 py-0.5 font-display text-[9px] text-white">{activeDoor} {ko ? "퀴즈" : "quiz"}</span>
          ) : null}
        </div>
      </div>
      )}
      <div ref={wrapRef} className={`relative ${heightClass}`}>
        <canvas
          ref={canvasRef}
          onClick={handleClick}
          onMouseMove={handleMove}
          title={
            onSelectPlayer
              ? ko
                ? "선수 아이콘을 누르면 오른쪽 화면이 그 선수 문제로 바뀝니다"
                : "Click a player icon to switch the right screen"
              : undefined
          }
          className="block h-full w-full"
        />
        {!player && !showAll ? (
          <div className="absolute inset-0 grid place-items-center bg-[#040814]/70">
            <p className="text-[11px] text-slate-400">
              {onSelectPlayer
                ? ko
                  ? "미로의 선수 아이콘을 클릭하세요."
                  : "Click a player icon on the maze."
                : ko
                  ? "오른쪽 현황판에서 선수를 선택하세요."
                  : "Pick a player on the right."}
            </p>
          </div>
        ) : null}
        {onSelectPlayer ? (
          <span className="pointer-events-none absolute bottom-2 left-2 rounded-md border border-white/15 bg-black/55 px-2 py-1 text-[10px] font-semibold text-white/80">
            👆 {ko ? "선수 아이콘 클릭 → 오른쪽 문제 전환" : "Click a player → switch the right screen"}
          </span>
        ) : null}
      </div>
      {!bare && (
      <div className="flex flex-wrap items-center gap-3 border-t border-white/10 bg-[#050b18]/80 px-3 py-1.5 text-[9px] text-slate-500">
        <span className="inline-flex items-center gap-1">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> {ko ? "연 문" : "opened"}
        </span>
        {["easy", "normal", "boss"].map((tier) => (
          <span key={tier} className="inline-flex items-center gap-1">
            <span className="h-1.5 w-1.5 rounded-full" style={{ background: ESCAPE_TIERS[tier].color }} /> {ESCAPE_TIERS[tier].ko}
          </span>
        ))}
        <span className="inline-flex items-center gap-1 text-amber-200">
          <span className="h-1.5 w-1.5 rounded-sm bg-amber-300" /> {ko ? "🚪 EXIT 출구" : "🚪 EXIT"}
        </span>
        <span className="ml-auto">{ko ? "위치·상태는 3초/문 통과 시 동기화" : "synced every 3s / on door"}</span>
      </div>
      )}
    </div>
  );
}
