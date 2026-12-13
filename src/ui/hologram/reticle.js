import { COMPONENT_DEFS } from '../../config/components.js';
import { getTheme } from '../../config/theme.js';
import { getNodeById } from '../../state.js';

const SCANLINE_CACHE = new Map();
const TEXT_WRAP_CACHE = new Map();

export function hexToRgba(hex, alpha) {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((ch) => ch + ch)
          .join('')
      : clean;
  const n = parseInt(full, 16);
  if (Number.isNaN(n)) return `rgba(34, 211, 238, ${alpha})`;
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function getScanlinePattern(ctx, accentHex) {
  if (typeof document === 'undefined' || typeof ctx.createPattern !== 'function') return null;
  let pat = SCANLINE_CACHE.get(accentHex);
  if (!pat) {
    const off = document.createElement('canvas');
    off.width = 4;
    off.height = 8;
    const octx = off.getContext('2d');
    if (!octx) return null;
    octx.fillStyle = hexToRgba(accentHex, 0.045);
    octx.fillRect(0, 0, 4, 1);
    pat = ctx.createPattern(off, 'repeat');
    if (pat) {
      if (SCANLINE_CACHE.size > 16) SCANLINE_CACHE.clear();
      SCANLINE_CACHE.set(accentHex, pat);
    }
  }
  return pat;
}

export function wrapTextCached(ctx, text, maxWidth, font) {
  const key = `${font}|${Math.round(maxWidth)}|${text}`;
  const cached = TEXT_WRAP_CACHE.get(key);
  if (cached) return cached;

  ctx.font = font;
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width <= maxWidth || !line) {
      line = test;
    } else {
      lines.push(line);
      line = w;
    }
  }
  if (line) lines.push(line);
  if (TEXT_WRAP_CACHE.size > 200) TEXT_WRAP_CACHE.clear();
  TEXT_WRAP_CACHE.set(key, lines);
  return lines;
}

export function drawRoundRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

export function drawCornerBrackets(ctx, x, y, w, h, len, color, lineWidth = 1.8) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  ctx.moveTo(x, y + len);
  ctx.lineTo(x, y);
  ctx.lineTo(x + len, y);
  ctx.moveTo(x + w - len, y);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x + w, y + len);
  ctx.moveTo(x + w, y + h - len);
  ctx.lineTo(x + w, y + h);
  ctx.lineTo(x + w - len, y + h);
  ctx.moveTo(x + len, y + h);
  ctx.lineTo(x, y + h);
  ctx.lineTo(x, y + h - len);
  ctx.stroke();
  ctx.restore();
}

export function resolveColumnLayout(items, minY, maxY, gap = 74) {
  items.sort((a, b) => a.proj.y - b.proj.y);
  let cursorY = minY;
  for (const item of items) {
    item.cardY = Math.max(cursorY, Math.min(maxY, item.proj.y - 26));
    cursorY = item.cardY + gap;
  }
  for (let i = items.length - 1; i >= 0; i--) {
    const limit = maxY - (items.length - 1 - i) * gap;
    if (items[i].cardY > limit) {
      items[i].cardY = Math.max(minY, limit);
    }
  }
}

export function drawTwoHandReticle(ctx, state, timeMs) {
  const th = state.twoHand;
  if (!th.active || !th.bothPinching || state.hologram.active) return;

  const theme = getTheme(state);
  const colPrimary = theme.isLight ? '#0369a1' : '#22d3ee';
  const colBright = theme.isLight ? '#0284c7' : '#67e8f9';

  ctx.save();
  // Virtual touchscreen fingertip ripple rings on index tips lm[8]
  for (const hand of [th.handA, th.handB]) {
    if (theme.isLight) {
      ctx.beginPath();
      ctx.arc(hand.x, hand.y, 17, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.lineWidth = 4;
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(hand.x, hand.y, 17, 0, Math.PI * 2);
    ctx.strokeStyle = theme.isLight ? 'rgba(3, 105, 161, 0.65)' : 'rgba(34, 211, 238, 0.42)';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(hand.x, hand.y, 9, 0, Math.PI * 2);
    ctx.strokeStyle = colBright;
    ctx.lineWidth = 2.4;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(hand.x, hand.y, 3, 0, Math.PI * 2);
    ctx.fillStyle = theme.isLight ? '#0f172a' : '#ffffff';
    ctx.fill();
  }

  ctx.setLineDash([6, 6]);
  ctx.lineDashOffset = -timeMs * 0.05;
  ctx.strokeStyle = theme.isLight ? 'rgba(3, 105, 161, 0.9)' : 'rgba(34, 211, 238, 0.85)';
  ctx.lineWidth = theme.isLight ? 2.4 : 1.8;
  ctx.beginPath();
  ctx.moveTo(th.handA.x, th.handA.y);
  ctx.lineTo(th.handB.x, th.handB.y);
  ctx.stroke();
  ctx.setLineDash([]);

  const targetedNode = th.targetNodeId ? getNodeById(th.targetNodeId) : null;
  const targetedDef = targetedNode ? COMPONENT_DEFS[targetedNode.type] : null;
  const radius = 24 + th.expandProgress * 18;

  // Central holographic iris ring
  ctx.beginPath();
  ctx.arc(th.centerX, th.centerY, radius, 0, Math.PI * 2);
  ctx.strokeStyle = targetedDef
    ? colPrimary
    : theme.isLight
    ? 'rgba(51, 65, 85, 0.7)'
    : 'rgba(148, 163, 184, 0.55)';
  ctx.lineWidth = targetedDef ? 2.4 : 1.6;
  ctx.stroke();

  if (th.expandProgress > 0.04) {
    ctx.beginPath();
    ctx.arc(
      th.centerX,
      th.centerY,
      radius,
      -Math.PI / 2,
      -Math.PI / 2 + Math.PI * 2 * th.expandProgress
    );
    ctx.strokeStyle = colPrimary;
    ctx.lineWidth = 3.6;
    ctx.stroke();
  }

  let label;
  if (!targetedDef) {
    label = 'AIM ☝️☝️ OVER A COMPONENT';
  } else if (th.expandProgress > 0.08) {
    label = `EXPANDING ${targetedDef.shortName.toUpperCase()} ${Math.round(th.expandProgress * 100)}%`;
  } else {
    label = `☝️☝️ SPREAD TO EXPAND ${targetedDef.shortName.toUpperCase()}`;
  }

  ctx.font = '700 10.5px ui-monospace, Menlo, monospace';
  ctx.textAlign = 'center';
  if (theme.textHalo) {
    ctx.lineWidth = 4;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = theme.textHalo;
    ctx.strokeText(label, th.centerX, th.centerY - radius - 10);
  }
  ctx.fillStyle = targetedDef ? colPrimary : theme.inkMuted;
  ctx.fillText(label, th.centerX, th.centerY - radius - 10);

  if (targetedNode && targetedDef) {
    const sx = targetedNode.x * state.camera.zoom + state.camera.panX;
    const sy = targetedNode.y * state.camera.zoom + state.camera.panY;
    const bw = (targetedDef.w + 26) * state.camera.zoom;
    const bh = (targetedDef.h + 26) * state.camera.zoom;
    drawCornerBrackets(ctx, sx - bw * 0.5, sy - bh * 0.5, bw, bh, 14, colPrimary, 2.6);
  }

  ctx.restore();
}
