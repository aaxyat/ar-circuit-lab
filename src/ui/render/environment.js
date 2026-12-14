import { getTheme } from '../../config/theme.js';
import { HUD_HEIGHT, TRAY_WIDTH, getTrashZoneRect } from '../../state.js';
import { drawArSubjectFocus } from './jarvisOverlay.js';

export function drawBackground(ctx, state) {
  const { width, height } = state;
  const theme = getTheme(state);
  // Always clear to transparent: CSS body (var(--bench-bg)) & hardware 720p/1080p #webcam sit directly behind #lab-canvas
  ctx.clearRect(0, 0, width, height);

  drawArSubjectFocus(ctx, state);

  if (
    state.viewMode === 'ar' &&
    state.tracker.cameraActive &&
    theme.isLight &&
    state.settings?.arContrastVeil
  ) {
    ctx.save();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  if (state.settings?.showGrid === false) {
    return;
  }

  const { zoom, panX, panY } = state.camera;
  const step = zoom < 0.7 ? 72 : 36;
  const majorEvery = zoom < 0.7 ? 2 : 4;
  const gridRight = width - TRAY_WIDTH;

  const worldLeft = (0 - panX) / zoom;
  const worldRight = (gridRight - panX) / zoom;
  const worldTop = (HUD_HEIGHT - panY) / zoom;
  const worldBottom = (height - panY) / zoom;

  const ixStart = Math.floor(worldLeft / step);
  const ixEnd = Math.ceil(worldRight / step);
  const iyStart = Math.floor(worldTop / step);
  const iyEnd = Math.ceil(worldBottom / step);

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, HUD_HEIGHT, gridRight, height - HUD_HEIGHT);
  ctx.clip();
  ctx.translate(panX, panY);
  ctx.scale(zoom, zoom);

  const invZ = 1 / zoom;
  const d = 1.5 * invZ;
  const halfD = d * 0.5;
  const arm = 3.5 * invZ;

  // Pass 1: minor dots (single fillStyle)
  ctx.fillStyle = theme.gridDot;
  for (let ix = ixStart; ix <= ixEnd; ix++) {
    const x = ix * step;
    const majorX = ix % majorEvery === 0;
    for (let iy = iyStart; iy <= iyEnd; iy++) {
      if (majorX && iy % majorEvery === 0) continue;
      ctx.fillRect(x - halfD, iy * step - halfD, d, d);
    }
  }

  // Pass 2: major fiducial crosshairs (single stroke path)
  ctx.strokeStyle = theme.gridCross;
  ctx.lineWidth = (theme.isLight ? 1.3 : 1) * invZ;
  ctx.beginPath();
  for (let ix = ixStart; ix <= ixEnd; ix++) {
    if (ix % majorEvery !== 0) continue;
    const x = ix * step;
    for (let iy = iyStart; iy <= iyEnd; iy++) {
      if (iy % majorEvery !== 0) continue;
      const y = iy * step;
      ctx.moveTo(x - arm, y);
      ctx.lineTo(x + arm, y);
      ctx.moveTo(x, y - arm);
      ctx.lineTo(x, y + arm);
    }
  }
  ctx.stroke();
  ctx.restore();
}

function wrapCanvasText(ctx, text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let cur = '';
  for (const word of words) {
    const candidate = cur ? `${cur} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      cur = candidate;
    } else {
      if (cur) lines.push(cur);
      cur = word;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

export function drawEmptyPrompt(ctx, state) {
  const theme = getTheme(state);
  const cx = (state.width - TRAY_WIDTH) / 2;
  const cy = HUD_HEIGHT + (state.height - HUD_HEIGHT) / 2;

  const title = 'Gesture Controlled Circuit Builder';
  const subtitle = 'Pull a part from the tray or press 1–6 for a demo.';
  const credit = 'Presented by the students of Madan Bhandari School of Science and Technology (SOST)';
  const padX = 28;
  const maxCardW = Math.max(260, state.width - TRAY_WIDTH - 48);
  const maxTextW = Math.max(180, maxCardW - padX * 2);

  ctx.save();
  ctx.font = '700 20px "Space Grotesk", -apple-system, sans-serif';
  const titleW = ctx.measureText(title).width;

  ctx.font = '500 13px "IBM Plex Mono", monospace';
  const subLines = wrapCanvasText(ctx, subtitle, maxTextW);
  let maxLineW = 0;
  for (const line of subLines) {
    maxLineW = Math.max(maxLineW, ctx.measureText(line).width);
  }

  ctx.font = '600 11px "IBM Plex Mono", monospace';
  const creditLines = wrapCanvasText(ctx, credit, maxTextW);
  for (const line of creditLines) {
    maxLineW = Math.max(maxLineW, ctx.measureText(line).width);
  }

  const cardW = Math.min(maxCardW, Math.max(340, Math.ceil(Math.max(titleW, maxLineW)) + padX * 2));
  const subLineH = 20;
  const creditLineH = 16;
  const cardH = 66 + subLines.length * subLineH + creditLines.length * creditLineH;
  const cardTop = cy - cardH * 0.5;

  if (state.viewMode === 'ar') {
    ctx.beginPath();
    ctx.roundRect(cx - cardW * 0.5, cardTop, cardW, cardH, 10);
    ctx.fillStyle = theme.isLight ? 'rgba(255, 255, 255, 0.92)' : 'rgba(17, 20, 24, 0.84)';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = theme.hairlineStrong;
    ctx.stroke();
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = theme.ink;
  ctx.font = '700 20px "Space Grotesk", -apple-system, sans-serif';
  ctx.fillText(title, cx, cardTop + 32);

  ctx.fillStyle = theme.inkMuted;
  ctx.font = '500 13px "IBM Plex Mono", monospace';
  for (let i = 0; i < subLines.length; i++) {
    ctx.fillText(subLines[i], cx, cardTop + 58 + i * subLineH);
  }

  const creditStartY = cardTop + 58 + subLines.length * subLineH + 8;
  ctx.fillStyle = theme.inkDim;
  ctx.font = '600 11px "IBM Plex Mono", monospace';
  for (let i = 0; i < creditLines.length; i++) {
    ctx.fillText(creditLines[i], cx, creditStartY + i * creditLineH);
  }
  ctx.restore();
}

export function drawTrashZone(ctx, state) {
  const dragging = state.hands.some((h) => h.interaction.mode === 'drag-node');
  if (!dragging) return;
  const theme = getTheme(state);
  const tz = getTrashZoneRect(state.width, state.height);
  const active = state.hands.some((h) => h.interaction.overTrash);

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(tz.x, tz.y, tz.w, tz.h, 8);
  if (theme.isLight) {
    ctx.fillStyle = active ? '#fee2e2' : dragging ? '#fff7ed' : '#ffffff';
  } else {
    ctx.fillStyle = active
      ? 'rgba(239, 68, 68, 0.24)'
      : dragging
      ? 'rgba(32, 36, 42, 0.92)'
      : 'rgba(23, 26, 30, 0.76)';
  }
  ctx.fill();

  ctx.lineWidth = active ? 2.2 : 1.5;
  ctx.strokeStyle = active
    ? theme.red
    : dragging
    ? theme.isLight
      ? '#dc2626'
      : 'rgba(239, 68, 68, 0.55)'
    : theme.hairlineStrong;
  ctx.stroke();

  ctx.strokeStyle = active
    ? theme.isLight
      ? '#991b1b'
      : '#fecaca'
    : dragging
    ? theme.isLight
      ? '#dc2626'
      : '#fca5a5'
    : theme.inkMuted;
  ctx.lineWidth = 1.9;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(tz.cx - 11, tz.cy - 10);
  ctx.lineTo(tz.cx + 11, tz.cy - 10);
  ctx.moveTo(tz.cx - 5, tz.cy - 10);
  ctx.lineTo(tz.cx - 3.5, tz.cy - 14.5);
  ctx.lineTo(tz.cx + 3.5, tz.cy - 14.5);
  ctx.lineTo(tz.cx + 5, tz.cy - 10);
  ctx.moveTo(tz.cx - 9, tz.cy - 10);
  ctx.lineTo(tz.cx - 6.5, tz.cy + 10);
  ctx.lineTo(tz.cx + 6.5, tz.cy + 10);
  ctx.lineTo(tz.cx + 9, tz.cy - 10);
  ctx.stroke();

  ctx.fillStyle = active
    ? theme.isLight
      ? '#991b1b'
      : '#fecaca'
    : theme.inkMuted;
  ctx.font = '600 10.5px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(active ? 'Drop' : 'Trash', tz.cx, tz.cy + 25);
  ctx.restore();
}
