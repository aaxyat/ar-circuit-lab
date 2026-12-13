import { CATEGORIES, COMPONENT_DEFS } from '../config/components.js';
import { HOLOGRAM_DATA } from '../config/hologramData.js';
import { getTheme } from '../config/theme.js';
import { getNodeById } from '../state.js';
import { renderComponent3D } from './hologram3dEngine.js';
import {
  HOLO_COLLAPSE_ZOOM,
  HOLO_MAX_SPIN_VEL,
  HOLO_MAX_ZOOM,
  HOLO_MIN_ZOOM,
  computeFlickVelocity,
  getTelemetryStatus,
  projectPoint,
  transformPhotoAnchor,
  updateHologramAnimation,
} from './hologram/physics.js';
import {
  drawCornerBrackets,
  drawRoundRect,
  drawTwoHandReticle,
  getScanlinePattern,
  hexToRgba,
  resolveColumnLayout,
  wrapTextCached,
} from './hologram/reticle.js';
import { drawParts3D, preloadHologramImages } from './hologram/wireframeFallback.js';

export {
  HOLO_MIN_ZOOM,
  HOLO_MAX_ZOOM,
  HOLO_COLLAPSE_ZOOM,
  HOLO_MAX_SPIN_VEL,
  computeFlickVelocity,
  preloadHologramImages,
  projectPoint,
  transformPhotoAnchor,
  updateHologramAnimation,
  drawTwoHandReticle,
};

export function renderHologramOverlay(ctx, state, timeMs) {
  const h = state.hologram;
  if (!h.active && h.progress <= 0) return;

  const data = HOLOGRAM_DATA[h.componentType];
  const def = COMPONENT_DEFS[h.componentType];
  if (!data || !def) return;

  const { width, height } = state;
  const p = h.progress;
  const t = 1 - Math.pow(1 - p, 3); // Cubic ease-out
  const alphaScale = Math.max(0, Math.min(1, t));

  const theme = getTheme(state);
  const node = h.nodeId ? getNodeById(h.nodeId) : null;
  const telemetry = getTelemetryStatus(node);
  const rawAccent = telemetry.overrideColor || data.accent || '#22d3ee';
  const accent = theme.isLight ? (telemetry.overrideColor || theme.holoWire3dAccent) : rawAccent;

  const stageCx = width * 0.5;
  const stageCy = height * 0.49;
  const modelCx = h.originX + (stageCx + h.panX - h.originX) * t;
  const modelCy = h.originY + (stageCy + h.panY - h.originY) * t;
  const baseScale = Math.min(width * 0.16, height * 0.24, 188);
  const modelScale = (24 + (baseScale - 24) * t) * h.zoom;

  const holo3d = renderComponent3D(h.componentType, width, height, state, timeMs, accent, telemetry);
  const isDomComposited = Boolean(holo3d && holo3d.domComposited);

  const glowOn = Boolean(state.settings?.glowEffects) && !theme.isLight;
  const scanlinesOn = state.settings?.holoScanlines !== false;

  ctx.save();

  // 1. Holographic backdrop veil & central glow
  if (!isDomComposited) {
    ctx.fillStyle = theme.isLight
      ? `rgba(241, 245, 249, ${0.94 * alphaScale})`
      : `rgba(3, 9, 18, ${0.88 * alphaScale})`;
    ctx.fillRect(0, 0, width, height);
  }

  if (glowOn) {
    const auraR = Math.max(160, modelScale * 2.1);
    const aura = ctx.createRadialGradient(modelCx, modelCy, auraR * 0.08, modelCx, modelCy, auraR);
    aura.addColorStop(0, hexToRgba(accent, 0.16 * alphaScale));
    aura.addColorStop(0.55, hexToRgba(accent, 0.05 * alphaScale));
    aura.addColorStop(1, hexToRgba(accent, 0));
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(modelCx, modelCy, auraR, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle Stark horizontal scanlines (single cached pattern fill)
  if (scanlinesOn) {
    const scanPat = getScanlinePattern(ctx, accent);
    const scanOffset = (timeMs * 0.03) % 8;
    if (scanPat) {
      ctx.save();
      ctx.translate(0, scanOffset);
      ctx.globalAlpha = alphaScale;
      ctx.fillStyle = scanPat;
      ctx.fillRect(0, -8, width, height + 8);
      ctx.restore();
    } else {
      ctx.fillStyle = hexToRgba(accent, 0.03 * alphaScale);
      for (let sy = scanOffset; sy < height; sy += 16) {
        ctx.fillRect(0, sy, width, 1);
      }
    }
  }

  drawCornerBrackets(ctx, 20, 18, width - 40, height - 36, 22, hexToRgba(accent, 0.5 * alphaScale), 1.6);

  // 2. Projector emitter rings & faint volumetric light cone
  const ringY = modelCy + modelScale * 0.92;
  const ringRadiusX = modelScale * 1.15;
  const ringRadiusY = modelScale * 0.28;

  ctx.save();
  if (scanlinesOn) {
    ctx.beginPath();
    ctx.moveTo(modelCx - ringRadiusX * 0.72, ringY);
    ctx.lineTo(modelCx - modelScale * 1.35, modelCy - modelScale * 0.95);
    ctx.lineTo(modelCx + modelScale * 1.35, modelCy - modelScale * 0.95);
    ctx.lineTo(modelCx + ringRadiusX * 0.72, ringY);
    ctx.closePath();
    const coneGrad = ctx.createLinearGradient(modelCx, ringY, modelCx, modelCy - modelScale);
    coneGrad.addColorStop(0, hexToRgba(accent, 0.14 * alphaScale));
    coneGrad.addColorStop(1, hexToRgba(accent, 0));
    ctx.fillStyle = coneGrad;
    ctx.fill();
  }

  ctx.strokeStyle = hexToRgba(accent, 0.55 * alphaScale);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.ellipse(modelCx, ringY, ringRadiusX, ringRadiusY, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.setLineDash([8, 6]);
  ctx.lineDashOffset = -timeMs * 0.04;
  ctx.strokeStyle = hexToRgba(theme.isLight ? '#0369a1' : '#67e8f9', 0.48 * alphaScale);
  ctx.beginPath();
  ctx.ellipse(modelCx, ringY, ringRadiusX * 0.74, ringRadiusY * 0.74, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  const spinSpeed = Math.abs(h.manualSpinVel || 0);
  const spinBoost = Math.min(1, Math.max(0, (spinSpeed - 1.8) / 10));
  if (scanlinesOn) {
    ctx.save();
    ctx.strokeStyle = hexToRgba(accent, 0.25 * alphaScale);
    ctx.lineWidth = 1.2;
    const haloR = modelScale * 1.35;
    ctx.beginPath();
    ctx.arc(modelCx, modelCy, haloR, h.rotY, h.rotY + Math.PI * 0.55);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(modelCx, modelCy, haloR, h.rotY + Math.PI, h.rotY + Math.PI * 1.55);
    ctx.stroke();
    ctx.restore();
  }

  if (spinBoost > 0.02) {
    const dir = Math.sign(h.manualSpinVel) || 1;
    const streakR = modelScale * 1.28;
    const arcSpan = 0.26 + spinBoost * 0.55;
    ctx.save();
    ctx.strokeStyle = hexToRgba(theme.isLight ? '#0284c7' : '#67e8f9', (0.34 + spinBoost * 0.58) * alphaScale);
    ctx.lineWidth = 1.6 + spinBoost * 1.4;
    ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const head = h.rotY + (Math.PI * 2 * i) / 3;
      const tail = head - dir * arcSpan;
      ctx.beginPath();
      ctx.arc(modelCx, modelCy, streakR, Math.min(tail, head), Math.max(tail, head));
      ctx.stroke();
    }
    ctx.restore();
  }

  // 3. Orbital Stark telemetry rings & optional wireframe fallback
  const orbitSize = Math.min(width * 0.34, height * 0.5, 390) * t * h.zoom;
  const bobY = Math.sin(timeMs * 0.0024) * 7 * t;
  const holoCy = modelCy + bobY;
  const orbitRx = orbitSize * 0.58;
  const orbitRy = orbitSize * (0.14 + Math.abs(Math.sin(h.rotX)) * 0.16);

  if (holo3d && !isDomComposited) {
    ctx.save();
    ctx.globalAlpha = alphaScale;
    ctx.drawImage(holo3d.canvas, 0, 0, width, height);
    ctx.restore();
  } else if (!holo3d) {
    ctx.save();
    ctx.translate(modelCx, modelCy);
    ctx.rotate(h.roll);
    drawParts3D(
      ctx,
      data.parts,
      h.rotY,
      h.rotX,
      0,
      0,
      modelScale,
      timeMs,
      telemetry.overrideColor,
      alphaScale,
      node?.sim?.fanAngle || 0
    );
    ctx.restore();
  }

  ctx.save();
  if (glowOn) {
    ctx.shadowColor = accent;
    ctx.shadowBlur = 10;
  }
  ctx.strokeStyle = hexToRgba(accent, 0.72 * alphaScale);
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(modelCx, holoCy + orbitSize * 0.04, orbitRx, orbitRy, h.roll - 0.08, 0, Math.PI);
  ctx.stroke();
  ctx.shadowBlur = 0;

  ctx.setLineDash([6, 8]);
  ctx.lineDashOffset = timeMs * 0.03;
  ctx.strokeStyle = hexToRgba('#67e8f9', 0.45 * alphaScale);
  ctx.beginPath();
  ctx.ellipse(modelCx, holoCy - orbitSize * 0.05, orbitRx * 0.88, orbitRy * 0.82, h.roll + 0.06, 0, Math.PI);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // 4. Project 3D callouts
  if (t > 0.35 && data.callouts.length > 0) {
    const zoomFade = h.zoom > 1.95 ? 0.38 : 1;
    const labelAlpha = Math.min(1, (t - 0.35) / 0.65) * zoomFade;
    const leftItems = [];
    const rightItems = [];
    const cosR = Math.cos(h.roll);
    const sinR = Math.sin(h.roll);
    for (let i = 0; i < data.callouts.length; i++) {
      const c = data.callouts[i];
      let proj;
      if (holo3d && holo3d.calloutAnchors && holo3d.calloutAnchors[i]) {
        proj = holo3d.projectAnchor(holo3d.calloutAnchors[i]);
      } else {
        const raw = projectPoint(c.anchor[0], c.anchor[1], c.anchor[2], h.rotY, h.rotX, 0, 0, modelScale);
        proj = {
          x: modelCx + raw.x * cosR - raw.y * sinR,
          y: modelCy + raw.x * sinR + raw.y * cosR,
          z: raw.z,
          scale: raw.scale,
        };
      }
      const entry = { callout: c, proj, cardY: proj.y };
      if (proj.x < modelCx) leftItems.push(entry);
      else rightItems.push(entry);
    }
    if (leftItems.length === 0 && rightItems.length > 1) {
      leftItems.push(rightItems.shift());
    } else if (rightItems.length === 0 && leftItems.length > 1) {
      rightItems.push(leftItems.shift());
    }

    const minY = Math.max(114, height * 0.18);
    const maxY = Math.min(height - 210, height * 0.69);
    resolveColumnLayout(leftItems, minY, maxY, 74);
    resolveColumnLayout(rightItems, minY, maxY, 74);

    const cardW = Math.min(254, Math.max(195, width * 0.2));
    const cardH = 56;
    const leftCardX = Math.max(38, modelCx - modelScale * 1.55 - cardW);
    const rightCardX = Math.min(width - cardW - 38, modelCx + modelScale * 1.55);

    const drawCalloutGroup = (items, isLeft) => {
      const cardX = isLeft ? leftCardX : rightCardX;
      for (const item of items) {
        const edgeX = isLeft ? cardX + cardW : cardX;
        const elbowX = isLeft ? edgeX + 22 : edgeX - 22;
        const targetY = item.cardY + cardH * 0.5;

        const pulse = 3.2 + Math.sin(timeMs * 0.007) * 0.9;
        if (glowOn) {
          ctx.shadowColor = accent;
          ctx.shadowBlur = 10;
        }
        ctx.fillStyle = hexToRgba('#ffffff', 0.92 * labelAlpha);
        ctx.beginPath();
        ctx.arc(item.proj.x, item.proj.y, 2.8, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = hexToRgba(accent, 0.85 * labelAlpha);
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(item.proj.x, item.proj.y, pulse + 3, 0, Math.PI * 2);
        ctx.stroke();
        ctx.shadowBlur = 0;

        ctx.strokeStyle = hexToRgba(accent, 0.72 * labelAlpha);
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(item.proj.x, item.proj.y);
        ctx.lineTo(elbowX, targetY);
        ctx.lineTo(edgeX, targetY);
        ctx.stroke();

        drawRoundRect(ctx, cardX, item.cardY, cardW, cardH, 6);
        ctx.fillStyle = theme.isLight
          ? `rgba(255, 255, 255, ${0.95 * labelAlpha})`
          : `rgba(8, 19, 34, ${0.84 * labelAlpha})`;
        ctx.fill();
        ctx.strokeStyle = hexToRgba(accent, (theme.isLight ? 0.88 : 0.55) * labelAlpha);
        ctx.lineWidth = theme.isLight ? 1.6 : 1.1;
        ctx.stroke();

        ctx.fillStyle = hexToRgba(theme.isLight ? theme.accent : accent, 0.98 * labelAlpha);
        ctx.font = '700 12px "SF Pro Display", "Avenir Next", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(item.callout.title, cardX + 11, item.cardY + 19, cardW - 20);

        ctx.fillStyle = theme.isLight
          ? `rgba(15, 23, 42, ${0.9 * labelAlpha})`
          : `rgba(218, 229, 240, ${0.86 * labelAlpha})`;
        const detailFont = '500 10.5px "SF Pro Display", "Avenir Next", sans-serif';
        ctx.font = detailFont;
        const lines = wrapTextCached(ctx, item.callout.detail, cardW - 22, detailFont);
        ctx.fillText(lines[0] || '', cardX + 11, item.cardY + 35, cardW - 22);
        if (lines[1]) {
          ctx.fillText(lines[1], cardX + 11, item.cardY + 48, cardW - 22);
        }
      }
    };

    drawCalloutGroup(leftItems, true);
    drawCalloutGroup(rightItems, false);
  }

  // 5. Top-left component header & live telemetry badge
  const cat = CATEGORIES[def.category];
  const catColor =
    def.category === 'electronics'
      ? theme.amber
      : def.category === 'components'
      ? theme.emerald
      : theme.blue || cat?.color || accent;
  ctx.fillStyle = hexToRgba(theme.isLight ? catColor : cat?.color || accent, 0.98 * alphaScale);
  ctx.font = '700 11px ui-monospace, Menlo, monospace';
  ctx.textAlign = 'left';
  ctx.fillText(`${(cat?.label || 'COMPONENT').toUpperCase()}  //  HOLOGRAPHIC SCHEMATIC`, 42, 48);

  ctx.fillStyle = theme.isLight
    ? `rgba(15, 23, 42, ${0.98 * alphaScale})`
    : `rgba(241, 245, 249, ${0.98 * alphaScale})`;
  ctx.font = '700 28px "SF Pro Display", "Avenir Next", sans-serif';
  ctx.fillText(def.name, 42, 80);

  ctx.fillStyle = hexToRgba(accent, 0.95 * alphaScale);
  ctx.font = '600 13px ui-monospace, Menlo, monospace';
  ctx.fillText(data.subtitle, 42, 101);

  const yawDeg = ((Math.round((h.rotY * 180) / Math.PI) % 360) + 360) % 360;
  const pitchDeg = Math.round((h.rotX * 180) / Math.PI);
  const rollDeg = Math.round((h.roll * 180) / Math.PI);
  const spinTag =
    spinSpeed > 2.0 ? `  /  SPIN ${Math.round((h.manualSpinVel * 180) / Math.PI)}°/s` : '';
  const telemetryLine = `ZOOM ${Math.round(h.zoom * 100)}%  /  YAW ${yawDeg}°  /  PITCH ${pitchDeg >= 0 ? '+' : ''}${pitchDeg}°  /  ROLL ${rollDeg >= 0 ? '+' : ''}${rollDeg}°${spinTag}`;
  ctx.fillStyle = theme.isLight
    ? `rgba(51, 65, 85, ${0.92 * alphaScale})`
    : `rgba(148, 163, 184, ${0.86 * alphaScale})`;
  ctx.font = '600 11px ui-monospace, Menlo, monospace';
  ctx.fillText(telemetryLine, 42, 120);

  const badgeText = telemetry.label;
  ctx.font = '700 11px ui-monospace, Menlo, monospace';
  const badgeW = Math.max(96, ctx.measureText(badgeText).width + 24);
  const titleEnd = 42 + ctx.measureText(def.name).width * 2.25;
  const badgeX = Math.min(width - 520, Math.max(270, titleEnd));
  const telCol = theme.isLight
    ? telemetry.label === 'LIVE / ACTIVE'
      ? theme.emerald
      : telemetry.label === 'FAULT'
      ? theme.red
      : theme.accent
    : telemetry.color;
  drawRoundRect(ctx, badgeX, 58, badgeW, 24, 5);
  ctx.fillStyle = theme.isLight ? `rgba(255, 255, 255, ${0.95 * alphaScale})` : hexToRgba(telCol, 0.16 * alphaScale);
  ctx.fill();
  ctx.strokeStyle = hexToRgba(telCol, 0.85 * alphaScale);
  ctx.lineWidth = theme.isLight ? 1.6 : 1.2;
  ctx.stroke();
  ctx.fillStyle = hexToRgba(telCol, 0.98 * alphaScale);
  ctx.textAlign = 'center';
  ctx.fillText(badgeText, badgeX + badgeW * 0.5, 74);

  // 6. Top-right HUD buttons
  const closeW = 148;
  const closeH = 34;
  const closeX = width - closeW - 40;
  const closeY = 36;
  h.closeBtnRect = { x: closeX, y: closeY, w: closeW, h: closeH };

  const modeW = 128;
  const modeX = closeX - modeW - 10;
  h.modeBtnRect = { x: modeX, y: closeY, w: modeW, h: closeH };

  const zoomInW = 36;
  const zoomInX = modeX - zoomInW - 10;
  h.zoomInBtnRect = { x: zoomInX, y: closeY, w: zoomInW, h: closeH };

  const resetW = 64;
  const resetX = zoomInX - resetW - 6;
  h.resetBtnRect = { x: resetX, y: closeY, w: resetW, h: closeH };

  const zoomOutW = 36;
  const zoomOutX = resetX - zoomOutW - 6;
  h.zoomOutBtnRect = { x: zoomOutX, y: closeY, w: zoomOutW, h: closeH };

  const drawHudBtn = (rect, label, hovered) => {
    drawRoundRect(ctx, rect.x, rect.y, rect.w, rect.h, 6);
    if (theme.isLight) {
      ctx.fillStyle = hovered ? `rgba(224, 242, 254, ${0.98 * alphaScale})` : `rgba(255, 255, 255, ${0.95 * alphaScale})`;
      ctx.fill();
      ctx.strokeStyle = hovered ? `rgba(2, 132, 199, ${alphaScale})` : `rgba(100, 116, 139, ${0.8 * alphaScale})`;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = hovered ? `rgba(3, 105, 161, ${alphaScale})` : `rgba(15, 23, 42, ${alphaScale})`;
    } else {
      ctx.fillStyle = hovered ? hexToRgba(accent, 0.24 * alphaScale) : `rgba(15, 23, 42, ${0.85 * alphaScale})`;
      ctx.fill();
      ctx.strokeStyle = hovered ? hexToRgba('#67e8f9', 0.95 * alphaScale) : hexToRgba(accent, 0.55 * alphaScale);
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = hovered ? '#e0f2fe' : `rgba(226, 232, 240, ${0.95 * alphaScale})`;
    }
    ctx.font = '700 12px ui-monospace, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(label, rect.x + rect.w * 0.5, rect.y + 21);
  };

  drawHudBtn(h.zoomOutBtnRect, '−', h.zoomOutHovered);
  drawHudBtn(h.resetBtnRect, `${Math.round(h.zoom * 100)}%`, h.resetHovered);
  drawHudBtn(h.zoomInBtnRect, '+', h.zoomInHovered);
  drawHudBtn(h.modeBtnRect, h.viewMode === 'wireframe' ? '3D Solid' : 'X-Ray', h.modeHovered);

  drawRoundRect(ctx, closeX, closeY, closeW, closeH, 6);
  if (theme.isLight) {
    ctx.fillStyle = h.closeHovered
      ? `rgba(254, 226, 226, ${0.98 * alphaScale})`
      : `rgba(255, 255, 255, ${0.95 * alphaScale})`;
    ctx.fill();
    ctx.strokeStyle = h.closeHovered ? `rgba(220, 38, 38, ${alphaScale})` : `rgba(185, 28, 28, ${0.75 * alphaScale})`;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = `rgba(185, 28, 28, ${alphaScale})`;
  } else {
    ctx.fillStyle = h.closeHovered
      ? `rgba(239, 68, 68, ${0.26 * alphaScale})`
      : `rgba(15, 23, 42, ${0.85 * alphaScale})`;
    ctx.fill();
    ctx.strokeStyle = h.closeHovered
      ? `rgba(248, 113, 113, ${0.95 * alphaScale})`
      : hexToRgba(accent, 0.65 * alphaScale);
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = h.closeHovered ? '#fecaca' : `rgba(236, 238, 241, ${0.95 * alphaScale})`;
  }
  ctx.font = '700 12px ui-monospace, Menlo, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('Close Hologram [X]', closeX + closeW * 0.5, closeY + 21);

  // 7. Bottom Engineering Briefing Panel
  const panelW = Math.min(820, width - 84);
  const panelH = 122;
  const panelX = (width - panelW) * 0.5;
  const panelY = height - panelH - 34;

  drawRoundRect(ctx, panelX, panelY, panelW, panelH, 8);
  ctx.fillStyle = theme.isLight
    ? `rgba(255, 255, 255, ${0.96 * alphaScale})`
    : `rgba(7, 17, 30, ${0.88 * alphaScale})`;
  ctx.fill();
  ctx.strokeStyle = hexToRgba(accent, (theme.isLight ? 0.8 : 0.45) * alphaScale);
  ctx.lineWidth = theme.isLight ? 1.8 : 1.2;
  ctx.stroke();

  let chipX = panelX + 16;
  const chipY = panelY + 12;
  ctx.font = '600 11px ui-monospace, Menlo, monospace';
  for (const spec of data.specs) {
    const cw = ctx.measureText(spec).width + 18;
    if (chipX + cw > panelX + panelW - 16) break;
    drawRoundRect(ctx, chipX, chipY, cw, 22, 4);
    ctx.fillStyle = theme.isLight ? `rgba(224, 242, 254, ${0.85 * alphaScale})` : hexToRgba(accent, 0.12 * alphaScale);
    ctx.fill();
    ctx.strokeStyle = hexToRgba(accent, (theme.isLight ? 0.65 : 0.35) * alphaScale);
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = hexToRgba(theme.holoChipText, 0.98 * alphaScale);
    ctx.textAlign = 'left';
    ctx.fillText(spec, chipX + 9, chipY + 15);
    chipX += cw + 8;
  }

  ctx.fillStyle = hexToRgba(accent, 0.96 * alphaScale);
  ctx.font = '700 10.5px ui-monospace, Menlo, monospace';
  ctx.textAlign = 'left';
  ctx.fillText('HOW IT WORKS', panelX + 16, panelY + 54);

  ctx.fillStyle = theme.isLight
    ? `rgba(15, 23, 42, ${0.95 * alphaScale})`
    : `rgba(226, 232, 240, ${0.92 * alphaScale})`;
  const descFont = '500 13px "SF Pro Display", "Avenir Next", sans-serif';
  ctx.font = descFont;
  const descLines = wrapTextCached(ctx, data.howItWorks, panelW - 34, descFont);
  for (let i = 0; i < Math.min(2, descLines.length); i++) {
    ctx.fillText(descLines[i], panelX + 16, panelY + 73 + i * 18);
  }

  ctx.fillStyle = theme.isLight
    ? `rgba(51, 65, 85, ${0.9 * alphaScale})`
    : `rgba(148, 163, 184, ${0.85 * alphaScale})`;
  ctx.font = '600 10.5px ui-monospace, Menlo, monospace';
  ctx.textAlign = 'right';
  ctx.fillText(
    '1-Hand flick/drag: spin  /  ☝️☝️ 2 Index fingers: zoom, roll & close  /  R: reset',
    panelX + panelW - 16,
    panelY + panelH - 11
  );

  // Two-Index-Finger Iron Man touchscreen caliper overlay inside hologram
  const th = state.twoHand;
  if (th.active && th.bothPinching && !h.closing) {
    const caliperPrimary = theme.isLight ? '#0369a1' : '#22d3ee';
    const caliperRing = theme.isLight ? '#0284c7' : '#67e8f9';
    for (const hand of [th.handA, th.handB]) {
      ctx.beginPath();
      ctx.arc(hand.x, hand.y, 16, 0, Math.PI * 2);
      ctx.strokeStyle = hexToRgba(caliperPrimary, 0.55 * alphaScale);
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(hand.x, hand.y, 9, 0, Math.PI * 2);
      ctx.strokeStyle = hexToRgba(caliperRing, 0.95 * alphaScale);
      ctx.lineWidth = 2.2;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(hand.x, hand.y, 3, 0, Math.PI * 2);
      ctx.fillStyle = theme.isLight ? '#0f172a' : '#ffffff';
      ctx.fill();
    }

    const collapsing =
      h.targetZoom <= 0.62 || (h.targetZoom <= 0.85 && th.pinchInProgress >= 0.55);
    const caliperColor = collapsing ? theme.amberBright : caliperPrimary;
    ctx.setLineDash([6, 6]);
    ctx.lineDashOffset = -timeMs * 0.05;
    ctx.strokeStyle = hexToRgba(caliperColor, 0.88 * alphaScale);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(th.handA.x, th.handA.y);
    ctx.lineTo(th.handB.x, th.handB.y);
    ctx.stroke();
    ctx.setLineDash([]);

    const caliperR = 20 + Math.min(18, th.distance * 0.04);
    ctx.beginPath();
    ctx.arc(th.centerX, th.centerY, caliperR, 0, Math.PI * 2);
    ctx.strokeStyle = hexToRgba(caliperColor, collapsing ? 0.4 * alphaScale : 0.75 * alphaScale);
    ctx.lineWidth = 2;
    ctx.stroke();

    if (collapsing && th.pinchInProgress > 0.04) {
      ctx.beginPath();
      ctx.arc(
        th.centerX,
        th.centerY,
        caliperR,
        -Math.PI / 2,
        -Math.PI / 2 + Math.PI * 2 * th.pinchInProgress
      );
      ctx.strokeStyle = hexToRgba(theme.amberBright, 0.96 * alphaScale);
      ctx.lineWidth = 3.4;
      ctx.stroke();
    }

    const statusTxt = collapsing
      ? th.pinchInProgress > 0.08
        ? `CLOSING ${Math.round(th.pinchInProgress * 100)}%`
        : 'BRING ☝️☝️ TOGETHER TO CLOSE'
      : `SCALE x${h.zoom.toFixed(2)}  /  ROLL ${rollDeg >= 0 ? '+' : ''}${rollDeg}°`;
    ctx.font = '700 10.5px ui-monospace, Menlo, monospace';
    ctx.textAlign = 'center';
    if (theme.textHalo) {
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = theme.textHalo;
      ctx.strokeText(statusTxt, th.centerX, th.centerY - caliperR - 10);
    }
    ctx.fillStyle = caliperColor;
    ctx.fillText(statusTxt, th.centerX, th.centerY - caliperR - 10);
  }

  ctx.restore();
}
