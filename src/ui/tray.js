import { CATEGORIES, COMPONENT_LIST } from '../config/components.js';
import { getTheme } from '../config/theme.js';
import { HUD_HEIGHT, TRAY_WIDTH } from '../state.js';

const TRAY_HEADER_HEIGHT = 46;
const SECTION_HEADER_HEIGHT = 30;
const ROW_HEIGHT = 86;
const SCROLL_ZONE_HEIGHT = 46;
const HOVER_SCROLL_SPEED = 280; // px/sec

function buildTrayLayout() {
  const items = [];
  let y = 0;
  let cardIndex = 0;

  for (const [catKey, catInfo] of Object.entries(CATEGORIES)) {
    const defs = COMPONENT_LIST.filter((d) => d.category === catKey);
    if (defs.length === 0) continue;

    items.push({
      kind: 'header',
      category: catKey,
      label: catInfo.label,
      color: catInfo.color,
      count: defs.length,
      y,
      h: SECTION_HEADER_HEIGHT,
    });
    y += SECTION_HEADER_HEIGHT;

    for (const def of defs) {
      items.push({
        kind: 'card',
        def,
        cardIndex: cardIndex++,
        y,
        h: ROW_HEIGHT,
      });
      y += ROW_HEIGHT;
    }
  }

  return { items, totalHeight: y };
}

const builtLayout = buildTrayLayout();
export const TRAY_LAYOUT = builtLayout.items;
export const TRAY_TOTAL_HEIGHT = builtLayout.totalHeight;

export function getTrayRect(state) {
  return {
    x: state.width - TRAY_WIDTH,
    y: HUD_HEIGHT,
    w: TRAY_WIDTH,
    h: Math.max(200, state.height - HUD_HEIGHT),
  };
}

export function getMaxTrayScroll(state) {
  const tray = getTrayRect(state);
  const visibleHeight = tray.h - TRAY_HEADER_HEIGHT;
  return Math.max(0, TRAY_TOTAL_HEIGHT - visibleHeight);
}

export function clampTrayScroll(state) {
  const maxScroll = getMaxTrayScroll(state);
  if (state.tray.scrollY < 0) {
    state.tray.scrollY = 0;
    state.tray.targetScrollY = 0;
    state.tray.velocityY = 0;
  } else if (state.tray.scrollY > maxScroll) {
    state.tray.scrollY = maxScroll;
    state.tray.targetScrollY = maxScroll;
    state.tray.velocityY = 0;
  }
  state.tray.targetScrollY = Math.max(0, Math.min(maxScroll, state.tray.targetScrollY));
}

export function isPointInTray(state, x, y) {
  const tray = getTrayRect(state);
  return x >= tray.x && x <= tray.x + tray.w && y >= tray.y && y <= tray.y + tray.h;
}

export function getTrayScrollZoneDir(state, x, y) {
  const tray = getTrayRect(state);
  const listTop = tray.y + TRAY_HEADER_HEIGHT;
  const listBottom = tray.y + tray.h;
  const maxScroll = getMaxTrayScroll(state);
  if (x < tray.x || x > tray.x + tray.w || y < listTop || y > listBottom) {
    return 0;
  }
  if (state.tray.scrollY > 1 && y < listTop + SCROLL_ZONE_HEIGHT) {
    return -1;
  }
  if (state.tray.scrollY < maxScroll - 1 && y > listBottom - SCROLL_ZONE_HEIGHT) {
    return 1;
  }
  return 0;
}

export function handleTrayHoverScroll(state, dtSec = 1 / 60) {
  state.tray.scrollZoneDir = 0;
  state.tray.palmFlickActive = false;

  const hands = state.hands || [state.cursor];
  for (const h of hands) {
    if (!h.visible || h.pinching || h.interaction.mode !== 'idle') continue;
    const dir = getTrayScrollZoneDir(state, h.x, h.y);
    if (dir !== 0) {
      state.tray.scrollZoneDir = dir;
      state.tray.scrollY += dir * HOVER_SCROLL_SPEED * dtSec;
      state.tray.targetScrollY = state.tray.scrollY;
      state.tray.velocityY = 0;
      clampTrayScroll(state);
      break;
    }
  }
}

export function updateTrayPhysics(state, wheelDeltaY = 0, dtSec = 1 / 60) {
  const maxScroll = getMaxTrayScroll(state);
  const hands = state.hands || [state.cursor];

  if (wheelDeltaY !== 0 && isPointInTray(state, state.cursor.x, state.cursor.y)) {
    state.tray.targetScrollY = Math.max(
      0,
      Math.min(maxScroll, state.tray.targetScrollY + wheelDeltaY * 0.85)
    );
    state.tray.velocityY = 0;
  }

  const anyScrolling = hands.some((h) => h.interaction.mode === 'tray-scroll');
  if (state.tray.scrollZoneDir === 0 && !anyScrolling) {
    const diff = state.tray.targetScrollY - state.tray.scrollY;
    if (Math.abs(diff) > 0.25) {
      const ease = 1 - Math.pow(0.001, dtSec);
      state.tray.scrollY += diff * Math.min(0.45, ease);
    } else {
      state.tray.scrollY = state.tray.targetScrollY;
    }
  }

  clampTrayScroll(state);

  state.tray.hoveredIndex = -1;
  if (state.tray.scrollZoneDir === 0) {
    for (const h of hands) {
      if (h.visible && h.interaction.mode === 'idle' && isPointInTray(state, h.x, h.y)) {
        const card = getTrayCardAt(state, h.x, h.y);
        if (card) {
          state.tray.hoveredIndex = card.index;
          break;
        }
      }
    }
  }
}

export function getTrayCardAt(state, x, y) {
  const tray = getTrayRect(state);
  if (x < tray.x || x > tray.x + tray.w) return null;
  const listTop = tray.y + TRAY_HEADER_HEIGHT;
  if (y < listTop || y > tray.y + tray.h) return null;
  if (getTrayScrollZoneDir(state, x, y) !== 0) return null;

  const relY = y - listTop + state.tray.scrollY;
  if (relY < 0 || relY >= TRAY_TOTAL_HEIGHT) return null;

  for (const item of TRAY_LAYOUT) {
    if (relY >= item.y && relY < item.y + item.h) {
      return item.kind === 'card' ? { index: item.cardIndex, def: item.def } : null;
    }
  }
  return null;
}

const dummyNodeCache = new Map();
const thumbCache = new Map();

function getPreviewNode(def) {
  let node = dummyNodeCache.get(def.type);
  if (!node) {
    node = {
      id: `preview_${def.type}`,
      type: def.type,
      x: 0,
      y: 0,
      state: { active: Boolean(def.defaultActive) },
      sim: {
        powered: false,
        currentOk: false,
        shorted: false,
        overload: false,
        networkLinked: false,
        broadcastStorm: false,
        signalHigh: false,
        fanAngle: 0,
      },
    };
    dummyNodeCache.set(def.type, node);
  }
  return node;
}

function getCachedThumbnail(def) {
  if (typeof document === 'undefined') return null;
  let off = thumbCache.get(def.type);
  if (!off) {
    off = document.createElement('canvas');
    off.width = 112;
    off.height = 112;
    const tctx = off.getContext('2d');
    if (!tctx) return null;
    tctx.save();
    tctx.scale(2, 2);
    tctx.translate(28, 28);
    const scale = Math.min(0.42, 54 / Math.max(def.w, def.h));
    tctx.scale(scale, scale);
    def.draw(tctx, getPreviewNode(def), 0);
    tctx.restore();
    thumbCache.set(def.type, off);
  }
  return off;
}

function getCatColor(catKey, theme) {
  if (catKey === 'electronics') return theme.amber;
  if (catKey === 'components') return theme.emerald;
  if (catKey === 'networking') return theme.blue;
  return CATEGORIES[catKey]?.color || theme.inkMuted;
}

export function drawTray(ctx, state, time) {
  const theme = getTheme(state);
  const tray = getTrayRect(state);
  const maxScroll = getMaxTrayScroll(state);
  const listTop = tray.y + TRAY_HEADER_HEIGHT;
  const listH = tray.h - TRAY_HEADER_HEIGHT;
  const scrollingActive = state.tray.scrollZoneDir !== 0 || state.interaction.mode === 'tray-scroll';

  ctx.save();
  ctx.fillStyle = theme.isLight ? '#ffffff' : 'rgba(22, 25, 29, 0.94)';
  ctx.fillRect(tray.x, tray.y, tray.w, tray.h);

  ctx.strokeStyle = scrollingActive ? theme.amberBright : theme.isLight ? theme.hairlineStrong : theme.hairline;
  ctx.lineWidth = theme.isLight ? 1.5 : 1;
  ctx.beginPath();
  ctx.moveTo(tray.x + 0.5, tray.y);
  ctx.lineTo(tray.x + 0.5, tray.y + tray.h);
  ctx.stroke();

  ctx.fillStyle = theme.surfaceAlt;
  ctx.fillRect(tray.x + 1, tray.y, tray.w - 1, TRAY_HEADER_HEIGHT);
  ctx.strokeStyle = theme.hairline;
  ctx.beginPath();
  ctx.moveTo(tray.x, tray.y + TRAY_HEADER_HEIGHT + 0.5);
  ctx.lineTo(tray.x + tray.w, tray.y + TRAY_HEADER_HEIGHT + 0.5);
  ctx.stroke();

  ctx.fillStyle = theme.ink;
  ctx.font = '700 13px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('Components', tray.x + 16, tray.y + 21);

  ctx.fillStyle = scrollingActive ? theme.amber : theme.inkMuted;
  ctx.font = '500 10.5px ui-monospace, Menlo, monospace';
  ctx.fillText('Hover ▲/▼ to scroll · grab to drag', tray.x + 16, tray.y + 37);

  ctx.fillStyle = theme.inkDim;
  ctx.textAlign = 'right';
  ctx.fillText(`${COMPONENT_LIST.length}`, tray.x + tray.w - 16, tray.y + 21);

  ctx.beginPath();
  ctx.rect(tray.x + 1, listTop, tray.w - 1, listH);
  ctx.clip();

  for (const item of TRAY_LAYOUT) {
    const rowY = listTop + item.y - state.tray.scrollY;
    if (rowY + item.h < listTop || rowY > tray.y + tray.h) continue;

    if (item.kind === 'header') {
      ctx.fillStyle = theme.surfaceSection;
      ctx.fillRect(tray.x + 1, rowY, tray.w - 1, item.h);

      ctx.strokeStyle = theme.hairline;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(tray.x + 1, rowY + item.h - 0.5);
      ctx.lineTo(tray.x + tray.w, rowY + item.h - 0.5);
      ctx.stroke();

      const catCol = getCatColor(item.category, theme);
      // Category color pip
      ctx.fillStyle = catCol;
      ctx.beginPath();
      ctx.arc(tray.x + 18, rowY + item.h / 2, 4, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = theme.ink;
      ctx.font = '700 11px ui-monospace, Menlo, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(item.label, tray.x + 28, rowY + 19);

      ctx.fillStyle = theme.inkMuted;
      ctx.textAlign = 'right';
      ctx.fillText(`${item.count}`, tray.x + tray.w - 16, rowY + 19);
      continue;
    }

    const def = item.def;
    const isHovered = state.tray.hoveredIndex === item.cardIndex;
    const catCol = getCatColor(def.category, theme);

    if (isHovered) {
      ctx.fillStyle = theme.trayHoverBg;
      ctx.fillRect(tray.x + 1, rowY, tray.w - 1, item.h);
    }

    ctx.fillStyle = isHovered ? theme.amberBright : theme.isLight ? 'rgba(100, 116, 139, 0.35)' : 'rgba(139, 148, 158, 0.28)';
    ctx.fillRect(tray.x + 1, rowY + 12, isHovered ? 3.5 : 2, item.h - 24);

    ctx.strokeStyle = theme.isLight ? '#e2e8f0' : '#232830';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(tray.x + 14, rowY + item.h - 0.5);
    ctx.lineTo(tray.x + tray.w - 14, rowY + item.h - 0.5);
    ctx.stroke();

    if (theme.trayThumbBg) {
      ctx.beginPath();
      ctx.roundRect(tray.x + 16, rowY + item.h / 2 - 30, 62, 60, 8);
      ctx.fillStyle = isHovered ? '#ffffff' : theme.trayThumbBg;
      ctx.fill();
      ctx.strokeStyle = isHovered ? theme.amberBright : theme.hairline;
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    const thumb = getCachedThumbnail(def);
    if (thumb) {
      ctx.drawImage(thumb, tray.x + 47 - 28, rowY + item.h / 2 - 28, 56, 56);
    } else {
      ctx.save();
      ctx.translate(tray.x + 47, rowY + item.h / 2);
      const scale = Math.min(0.42, 54 / Math.max(def.w, def.h));
      ctx.scale(scale, scale);
      def.draw(ctx, getPreviewNode(def), time);
      ctx.restore();
    }

    const textX = tray.x + 90;
    const maxTextW = tray.w - 108;
    ctx.fillStyle = isHovered ? theme.trayHoverText : theme.ink;
    ctx.font = '700 13px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(def.name, textX, rowY + 34, maxTextW);

    ctx.fillStyle = theme.inkMuted;
    ctx.font = '500 10.5px ui-monospace, Menlo, monospace';
    ctx.fillText(def.pins.map((p) => p.label).join(' · '), textX, rowY + 54, maxTextW);

    ctx.fillStyle = catCol;
    ctx.font = '700 9.5px ui-monospace, Menlo, monospace';
    ctx.fillText(def.shortName, textX, rowY + 70, maxTextW);
  }

  // Top ▲ hover scroll bar
  if (state.tray.scrollY > 1) {
    const activeUp = state.tray.scrollZoneDir === -1;
    ctx.fillStyle = activeUp ? theme.trayScrollActiveBg : theme.trayScrollBg;
    ctx.fillRect(tray.x + 1, listTop, tray.w - 1, SCROLL_ZONE_HEIGHT);
    ctx.strokeStyle = activeUp ? theme.amberBright : theme.hairlineStrong;
    ctx.beginPath();
    ctx.moveTo(tray.x + 1, listTop + SCROLL_ZONE_HEIGHT - 0.5);
    ctx.lineTo(tray.x + tray.w, listTop + SCROLL_ZONE_HEIGHT - 0.5);
    ctx.stroke();

    ctx.fillStyle = activeUp ? theme.amber : theme.ink;
    ctx.font = '700 12px ui-monospace, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('▲  Scroll up', tray.x + tray.w / 2, listTop + 27);
  }

  // Bottom ▼ hover scroll bar
  if (state.tray.scrollY < maxScroll - 1) {
    const activeDown = state.tray.scrollZoneDir === 1;
    const barY = tray.y + tray.h - SCROLL_ZONE_HEIGHT;
    ctx.fillStyle = activeDown ? theme.trayScrollActiveBg : theme.trayScrollBg;
    ctx.fillRect(tray.x + 1, barY, tray.w - 1, SCROLL_ZONE_HEIGHT);
    ctx.strokeStyle = activeDown ? theme.amberBright : theme.hairlineStrong;
    ctx.beginPath();
    ctx.moveTo(tray.x + 1, barY + 0.5);
    ctx.lineTo(tray.x + tray.w, barY + 0.5);
    ctx.stroke();

    ctx.fillStyle = activeDown ? theme.amber : theme.ink;
    ctx.font = '700 12px ui-monospace, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('▼  Scroll down', tray.x + tray.w / 2, barY + 27);
  }

  if (maxScroll > 0) {
    const trackH = listH - 16;
    const trackY = listTop + 8;
    const ratio = listH / (listH + maxScroll);
    const thumbH = Math.max(28, trackH * ratio);
    const thumbY = trackY + (state.tray.scrollY / maxScroll) * (trackH - thumbH);

    ctx.fillStyle = theme.isLight ? 'rgba(15, 23, 42, 0.10)' : 'rgba(255, 255, 255, 0.06)';
    ctx.fillRect(tray.x + tray.w - 6, trackY, 3.5, trackH);

    ctx.fillStyle = scrollingActive ? theme.amberBright : theme.hairlineStrong;
    ctx.fillRect(tray.x + tray.w - 6, thumbY, 3.5, thumbH);
  }

  ctx.restore();
}
