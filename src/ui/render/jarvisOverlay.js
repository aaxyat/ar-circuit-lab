import { getTheme } from '../../config/theme.js';
import { mapVideoBoxToScreen } from '../../core/tracking/subjectFusion.js';
import { HUD_HEIGHT } from '../../state.js';
import {
  drawAmbientWristTethers,
  drawAnimatedWireframeMesh,
  drawBystanderTacticalLockout,
  drawFaceIdHudReticle,
  drawJarvisBrackets,
  drawLockFinaleFx,
  drawRejectedHandRipple,
  drawStandbyTargetLock,
  drawThumbAuthReticle,
  drawTurnAwayAmberShield,
  drawVisorCornerHud,
  drawWelcomeReacquireFx,
  syncFxEvents,
  updateAndDrawJarvisParticles,
} from './jarvisFx.js';

let segCanvas = null;
let segCtx = null;
let segImgData = null;
let lastRenderedMask = null;
let lastRenderedDimAlpha = -1;

function ensureSegSurface(w, h) {
  if (typeof document === 'undefined') return null;
  if (!segCanvas || segCanvas.width !== w || segCanvas.height !== h) {
    segCanvas = document.createElement('canvas');
    segCanvas.width = w;
    segCanvas.height = h;
    segCtx = segCanvas.getContext('2d');
    segImgData = segCtx ? segCtx.createImageData(w, h) : null;
  }
  return segCtx && segImgData ? { canvas: segCanvas, ctx: segCtx, imgData: segImgData } : null;
}

function punchSoftHole(c, cx, cy, r) {
  if (!Number.isFinite(cx) || !Number.isFinite(cy) || !Number.isFinite(r) || r <= 0) return;
  const g = c.createRadialGradient(cx, cy, r * 0.35, cx, cy, r);
  g.addColorStop(0, 'rgba(0, 0, 0, 1)');
  g.addColorStop(0.65, 'rgba(0, 0, 0, 0.85)');
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  c.fillStyle = g;
  c.beginPath();
  c.arc(cx, cy, r, 0, Math.PI * 2);
  c.fill();
}

export function drawArSubjectFocus(ctx, state) {
  if (
    state.viewMode !== 'ar' ||
    !state.tracker.cameraActive ||
    !state.settings?.subjectFocusDim ||
    state.hologram.active
  ) {
    return;
  }
  const subj = state.subject;
  const mask = subj?.segMask;
  if (!mask || !mask.data) return;

  const surf = ensureSegSurface(mask.w, mask.h);
  if (!surf) return;

  const theme = getTheme(state);
  const maxDimAlpha = theme.arFocusDimAlpha ?? 108;

  if (lastRenderedMask !== mask.data || lastRenderedDimAlpha !== maxDimAlpha) {
    lastRenderedMask = mask.data;
    lastRenderedDimAlpha = maxDimAlpha;
    const dst = surf.imgData.data;
    const src = mask.data;
    const n = src.length;
    for (let i = 0; i < n; i++) {
      const p = i * 4;
      const fg = src[i] / 255;
      const dimAlpha = Math.round((1 - fg) * maxDimAlpha);
      if (dimAlpha > 0) {
        dst[p] = 5;
        dst[p + 1] = 11;
        dst[p + 2] = 22;
        dst[p + 3] = dimAlpha;
      } else {
        dst[p + 3] = 0;
      }
    }
  }

  // Paint clean dim buffer, then punch bright cutouts around active hands & operator face
  surf.ctx.globalCompositeOperation = 'source-over';
  surf.ctx.putImageData(surf.imgData, 0, 0);

  const hasHands = Array.isArray(subj.handMaskPoints) && subj.handMaskPoints.length > 0;
  const opFace = subj.operatorFace?.bbox;
  if (hasHands || opFace) {
    surf.ctx.save();
    surf.ctx.globalCompositeOperation = 'destination-out';
    const maxDim = Math.max(mask.w, mask.h);
    if (hasHands) {
      for (const pt of subj.handMaskPoints) {
        punchSoftHole(surf.ctx, pt.x * mask.w, pt.y * mask.h, Math.max(5, (pt.r || 0.05) * maxDim));
      }
    }
    if (opFace) {
      const faceRadius = Math.max(
        (opFace.maxX - opFace.minX) * mask.w,
        (opFace.maxY - opFace.minY) * mask.h
      ) * 0.92;
      punchSoftHole(surf.ctx, opFace.cx * mask.w, opFace.cy * mask.h, Math.max(10, faceRadius));
    }
    surf.ctx.restore();
  }

  const vw = Math.max(1, subj.videoW || 1280);
  const vh = Math.max(1, subj.videoH || 720);
  const sw = Math.max(1, state.width);
  const sh = Math.max(1, state.height);
  const va = vw / vh;
  const sa = sw / sh;
  let drawW = sw;
  let drawH = sh;
  let offX = 0;
  let offY = 0;

  if (sa > va) {
    drawH = sw / va;
    offY = (sh - drawH) * 0.5;
  } else {
    drawW = sh * va;
    offX = (sw - drawW) * 0.5;
  }

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  if (state.settings?.glowEffects) {
    ctx.filter = 'blur(5px)';
  }
  ctx.translate(sw, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(surf.canvas, offX, offY, drawW, drawH);
  ctx.filter = 'none';
  ctx.restore();
}

export function drawJarvisBiometricOverlay(ctx, state, timeMs) {
  if (state.subject) {
    state.subject.bannerRect = { x: 0, y: 0, w: 0, h: 0 };
  }
  if (!state.tracker.cameraActive || state.tracker.mouseOnly || !state.tracker.gesturesEnabled) {
    return;
  }
  if (state.settings?.operatorLockMode !== 'biometric') return;
  const subj = state.subject;
  if (!subj) return;

  const theme = getTheme(state);
  const { width, height } = state;
  const vw = subj.videoW || 1280;
  const vh = subj.videoH || 720;
  const glowOn = Boolean(state.settings?.glowEffects) && !theme.isLight;
  const particleDensity = state.settings?.particleDensity || 'high';
  const hasAlert = state.alerts && state.alerts.length > 0;
  const bannerY = hasAlert ? HUD_HEIGHT + 62 : HUD_HEIGHT + 12;

  ctx.save();

  const opFaceBox = subj.operatorFace
    ? mapVideoBoxToScreen(subj.operatorFace.bbox, vw, vh, width, height)
    : null;

  const lockAge = timeMs - (subj.lockedAtMs || 0);
  const welcomeAge = timeMs - (subj.welcomeBackAtMs || 0);
  const showLockBurst = subj.enrolled && subj.lockedAtMs > 0 && lockAge >= 0 && lockAge <= 2200;
  const showWelcomeBurst = subj.enrolled && subj.welcomeBackAtMs > 0 && welcomeAge >= 0 && welcomeAge <= 2000;
  const showTurnAway = Boolean(
    subj.enrolled && subj.operatorPresent && subj.facingAway && state.settings?.turnAwayPause !== false
  );

  // 1. Iron Man / Stark parallax visor corner HUD framing during active biometric transitions
  if (
    !state.hologram.active &&
    (subj.thumbAuth?.active || subj.enrolling || showLockBurst || showWelcomeBurst || showTurnAway)
  ) {
    drawVisorCornerHud(ctx, subj, width, height, timeMs, glowOn, theme);
  }

  // 2. Standby Pre-Lock Target vs Bystander Tactical Lockout
  if (!state.hologram.active) {
    if (!subj.enrolled && !subj.enrolling) {
      let primaryBox = opFaceBox;
      let primaryIdx = -1;
      const candidateList = subj.bystanders || [];
      if (!primaryBox && candidateList.length > 0) {
        let bestArea = -1;
        for (let i = 0; i < candidateList.length; i++) {
          const b = mapVideoBoxToScreen(candidateList[i].bbox, vw, vh, width, height);
          if (!b) continue;
          const area = b.w * b.h;
          if (area > bestArea) {
            bestArea = area;
            primaryBox = b;
            primaryIdx = i;
          }
        }
      }
      if (primaryBox && !subj.thumbAuth?.active) {
        drawStandbyTargetLock(ctx, primaryBox, timeMs, glowOn, theme);
      }
      if (state.settings?.bystanderHud !== false) {
        for (let i = 0; i < candidateList.length; i++) {
          if (i === primaryIdx) continue;
          const bBox = mapVideoBoxToScreen(candidateList[i].bbox, vw, vh, width, height);
          if (bBox) drawBystanderTacticalLockout(ctx, bBox, timeMs, theme);
        }
      }
    } else if (state.settings?.bystanderHud !== false) {
      for (const bystander of subj.bystanders || []) {
        const box = mapVideoBoxToScreen(bystander.bbox, vw, vh, width, height);
        if (box) drawBystanderTacticalLockout(ctx, box, timeMs, theme);
      }
      for (const rej of subj.rejectedHands || []) {
        drawRejectedHandRipple(ctx, rej, timeMs, theme);
      }
    }
  }

  // 3. Step 1 Thumb Auth Circles, Step 2 Face ID Scan, Lock Finale, Welcome Reacquire, & Turn-Away Pause
  if (!state.hologram.active) {
    if (subj.thumbAuth?.active) {
      drawThumbAuthReticle(ctx, subj.thumbAuth, subj, width, height, timeMs, glowOn, theme);
      if (opFaceBox) {
        const pad = 18;
        const faceCol = subj.thumbAuth.verified ? theme.jarvisSuccess : theme.jarvisPrimary;
        drawJarvisBrackets(
          ctx,
          opFaceBox.x - pad,
          opFaceBox.y - pad,
          opFaceBox.w + pad * 2,
          opFaceBox.h + pad * 2,
          14,
          faceCol,
          theme.isLight ? 2.0 : 1.5
        );
        ctx.font = '700 9.5px "IBM Plex Mono", ui-monospace, Menlo, monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = faceCol;
        ctx.fillText(
          subj.thumbAuth.verified ? 'STEP 2 · STARTING FACE ID' : 'STEP 2 · FACE ID NEXT',
          opFaceBox.cx,
          opFaceBox.y - pad - 8
        );
      }
    } else if (subj.enrolling && opFaceBox && subj.operatorFace) {
      drawAnimatedWireframeMesh(ctx, subj.operatorFace, subj, width, height, theme.jarvisPrimary, 0.95, glowOn, timeMs, 'scan');
      const pad = 26;
      drawFaceIdHudReticle(
        ctx,
        opFaceBox,
        opFaceBox.x - pad,
        opFaceBox.y - pad,
        opFaceBox.w + pad * 2,
        opFaceBox.h + pad * 2,
        subj,
        timeMs,
        glowOn,
        theme
      );
    } else if (showLockBurst) {
      const fade = 1 - Math.max(0, (lockAge / 2200 - 0.45) / 0.55);
      if (subj.operatorFace) {
        drawAnimatedWireframeMesh(ctx, subj.operatorFace, subj, width, height, theme.jarvisSuccess, fade * 0.9, glowOn, timeMs, 'lock');
      }
      drawLockFinaleFx(ctx, opFaceBox, subj, width, height, lockAge, timeMs, glowOn, theme);
    } else if (showWelcomeBurst) {
      drawWelcomeReacquireFx(ctx, opFaceBox, subj, width, height, welcomeAge, timeMs, glowOn, theme);
    } else if (subj.enrolled && subj.operatorPresent && subj.facingAway && state.settings?.turnAwayPause !== false) {
      drawTurnAwayAmberShield(ctx, opFaceBox, timeMs, glowOn, theme);
    } else if (subj.enrolled && subj.operatorPresent && opFaceBox) {
      drawAmbientWristTethers(ctx, opFaceBox, subj, width, height, timeMs, theme);
    }
  }

  // 4. Trigger & Render Kinetic Sparks + Floating Lockout / Calibration Tags
  syncFxEvents(subj, opFaceBox, width, height, timeMs, particleDensity, theme);
  updateAndDrawJarvisParticles(ctx, timeMs, glowOn);

  // 5. Animated Top-Center Stark Status Banner
  const idLabel = `OP-0${subj.operatorId}`;
  let pillText = '';
  let pillColor = theme.jarvisPrimary;
  let pillProgress = null;

  if (subj.thumbAuth?.active && !subj.thumbAuth.verified) {
    const pct = Math.round((subj.thumbAuth.progress || 0) * 100);
    pillText = `STEP 1/2 · THUMB AUTH ${pct}%  //  HOLD 👍 STEADY TO VERIFY`;
    pillColor = subj.thumbAuth.progress > 0.78 ? theme.jarvisSuccess : theme.jarvisPrimary;
    pillProgress = subj.thumbAuth.progress;
  } else if (subj.thumbAuth?.active && subj.thumbAuth.verified) {
    pillText = `STEP 1/2 ALL RIGHT ✓  //  COMMENCING FACE ID (${idLabel})…`;
    pillColor = theme.jarvisSuccess;
    pillProgress = 1;
  } else if (subj.enrolling) {
    const pct = Math.round(subj.enrollProgress * 100);
    pillText =
      subj.enrollPhase === 'turn_right'
        ? `STEP 2/2 · FACE ID ${idLabel} · ${pct}%  //  TURN HEAD RIGHT →`
        : `STEP 2/2 · FACE ID ${idLabel} · ${pct}%  //  NOW TURN HEAD SLOWLY LEFT ←`;
    pillColor = theme.jarvisPrimary;
    pillProgress = subj.enrollProgress;
  } else if (!subj.enrolled) {
    pillText = `STANDBY  //  Hold 👍 to verify (Step 1/2)`;
    pillColor = theme.jarvisSecondary;
  } else if (showLockBurst) {
    const angleCount = subj.enrollAngleCount || 3;
    pillText = `${idLabel} VERIFIED  //  ${angleCount}-ANGLE ARCFACE + WRISTS BOUND`;
    pillColor = theme.jarvisSuccess;
  } else if (showWelcomeBurst) {
    pillText = `${idLabel} RECOGNIZED  //  WELCOME BACK (${subj.matchScore}%)`;
    pillColor = theme.jarvisSuccess;
  } else if (!subj.operatorPresent) {
    pillText = `◌ WAITING FOR ${idLabel}  //  Step back into view (or press L to switch)`;
    pillColor = theme.jarvisSecondary;
  } else if (subj.facingAway && state.settings?.turnAwayPause !== false) {
    pillText = `⏸ PAUSED · FACING AUDIENCE  //  Look back at screen to resume`;
    pillColor = theme.jarvisWarn;
  } else {
    const wristsLabel =
      subj.operatorPose && (subj.operatorPose.leftWrist || subj.operatorPose.rightWrist)
        ? ' · WRISTS L+R'
        : '';
    pillText = `● ${idLabel} VERIFIED · ${subj.matchScore}%${wristsLabel}`;
    pillColor = theme.jarvisSuccess;
  }

  ctx.font = '700 11px "IBM Plex Mono", ui-monospace, Menlo, monospace';
  const textW = ctx.measureText(pillText).width;
  const maxBannerW = subj.enrolled ? Math.max(240, width - 360) : width - 310;
  const pillW = Math.min(maxBannerW, Math.max(220, textW + 46));
  const pillH = pillProgress !== null ? 36 : 26;
  const pillX = (width - pillW) * 0.5;
  subj.bannerRect = { x: pillX, y: bannerY, w: pillW, h: pillH };

  if (glowOn && (subj.thumbAuth?.active || subj.enrolling || showLockBurst || showWelcomeBurst)) {
    ctx.shadowColor = pillColor;
    ctx.shadowBlur = 14;
  }
  ctx.beginPath();
  ctx.roundRect(pillX, bannerY, pillW, pillH, 7);
  ctx.fillStyle = theme.jarvisBannerBg;
  ctx.fill();
  ctx.lineWidth = theme.isLight ? 2.0 : subj.thumbAuth?.active || subj.enrolling || showLockBurst || showWelcomeBurst ? 1.6 : 1.1;
  ctx.strokeStyle = pillColor;
  ctx.stroke();
  ctx.shadowBlur = 0;

  // Animated scanner glint sweeping along the pill border when enrolling or verifying
  if (subj.thumbAuth?.active || subj.enrolling || showLockBurst || showWelcomeBurst) {
    const glintX = pillX + ((timeMs * 0.14) % Math.max(40, pillW - 36));
    ctx.strokeStyle = theme.isLight ? theme.ink : '#ffffff';
    ctx.lineWidth = 1.6;
    ctx.globalAlpha = 0.72;
    ctx.beginPath();
    ctx.moveTo(glintX, bannerY);
    ctx.lineTo(Math.min(pillX + pillW - 6, glintX + 26), bannerY);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // Pulsing live indicator dot at left of banner text
  const ledPulse = 0.45 + 0.55 * Math.sin(timeMs * 0.01);
  ctx.fillStyle = pillColor;
  ctx.globalAlpha = ledPulse;
  ctx.beginPath();
  ctx.arc(pillX + 14, bannerY + 13.5, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  ctx.fillStyle = pillColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(pillText, width * 0.5 + 4, bannerY + 13.5, Math.max(80, pillW - 34));

  if (pillProgress !== null) {
    const barPad = 12;
    const totalBarW = pillW - barPad * 2;
    const segments = 18;
    const segGap = 2.5;
    const segW = (totalBarW - segGap * (segments - 1)) / segments;
    const activeSegs = Math.round(pillProgress * segments);
    for (let s = 0; s < segments; s++) {
      const sx = pillX + barPad + s * (segW + segGap);
      ctx.fillStyle =
        s < activeSegs
          ? pillColor
          : theme.isLight
          ? 'rgba(15, 23, 42, 0.12)'
          : 'rgba(255, 255, 255, 0.08)';
      ctx.fillRect(sx, bannerY + pillH - 8, segW, 3.2);
    }
  }

  ctx.restore();
}
