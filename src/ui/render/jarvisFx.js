import { LIGHT_THEME } from '../../config/theme.js';
import { mapVideoToCoverScreen } from '../../core/tracking/subjectFusion.js';
import { HUD_HEIGHT } from '../../state.js';

let activeTheme = LIGHT_THEME;

function drawTextWithHalo(ctx, text, x, y, fill, halo = activeTheme.textHalo) {
  if (halo) {
    ctx.save();
    ctx.lineWidth = 3.6;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = halo;
    ctx.strokeText(text, x, y);
    ctx.restore();
  }
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
}

const MAX_PARTICLES = 160;

const fxState = {
  lastFrameMs: 0,
  lastLockTriggerMs: -1,
  lastWelcomeTriggerMs: -1,
  lastThumbVerifiedTriggerMs: -1,
  prevZones: { right: false, center: false, left: false },
  zoneUnlockMs: { right: -Infinity, center: -Infinity, left: -Infinity },
  particles: [],
  floatingTags: [],
};

export function drawJarvisBrackets(ctx, x, y, w, h, len, color, lineWidth = 1.8) {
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
}

function getDensityScale(particleDensity) {
  if (particleDensity === 'off') return 0;
  if (particleDensity === 'low') return 0.5;
  return 1;
}

function pushParticle(p) {
  if (fxState.particles.length >= MAX_PARTICLES) {
    fxState.particles.shift();
  }
  fxState.particles.push(p);
}

function spawnRadialBurst(cx, cy, count, palette, speedMin, speedMax, lifeMs, size = 2.4) {
  if (count <= 0 || !Number.isFinite(cx) || !Number.isFinite(cy)) return;
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
    const speed = speedMin + Math.random() * (speedMax - speedMin);
    pushParticle({
      x: cx,
      y: cy,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: lifeMs * (0.75 + Math.random() * 0.5),
      age: 0,
      size: size * (0.7 + Math.random() * 0.65),
      color: palette[i % palette.length],
      drag: 0.94,
    });
  }
}

function spawnWristStream(cx, cy, wrists, countEach, timeMs) {
  if (!Number.isFinite(cx) || !Number.isFinite(cy) || countEach <= 0) return;
  for (const wPt of wrists) {
    if (!wPt) continue;
    for (let i = 0; i < countEach; i++) {
      const frac = i / Math.max(1, countEach);
      const jitterX = (Math.random() - 0.5) * 26;
      const jitterY = (Math.random() - 0.5) * 26;
      const dx = wPt.x - cx + jitterX;
      const dy = wPt.y - cy + jitterY;
      const len = Math.max(20, Math.hypot(dx, dy));
      const speed = 260 + frac * 340;
      pushParticle({
        x: cx + (dx / len) * 24,
        y: cy + (dy / len) * 24,
        vx: (dx / len) * speed,
        vy: (dy / len) * speed,
        life: 620 + Math.random() * 240,
        age: 0,
        size: 2.3,
        color: i % 2 === 0 ? '#38d9a9' : '#67e8f9',
        drag: 0.965,
      });
    }
  }
  void timeMs;
}

export function syncFxEvents(subj, faceBox, width, height, timeMs, particleDensity = 'high', theme = LIGHT_THEME) {
  activeTheme = theme || LIGHT_THEME;
  const tCol = activeTheme;
  const scale = getDensityScale(particleDensity);
  const cx = faceBox?.cx ?? width * 0.5;
  const cy = faceBox?.cy ?? height * 0.45;
  const vw = subj.videoW || 1280;
  const vh = subj.videoH || 720;
  const burstPrimary = [tCol.jarvisSuccess, tCol.jarvisPrimary, tCol.isLight ? '#0f172a' : '#e0f2fe'];
  const lockBurstPalette = [tCol.jarvisSuccess, tCol.jarvisPrimary, tCol.isLight ? '#0f172a' : '#ffffff', tCol.jarvisSecondary];

  // Detect new Face ID angle zone completions
  const zones = subj.enrollZones || { right: false, center: false, left: false };
  const zoneLabels = {
    right: 'RIGHT PROFILE LOCKED',
    center: 'FRONTAL MATRIX LOCKED',
    left: 'LEFT PROFILE LOCKED',
  };

  if (subj.enrolling) {
    for (const zKey of ['right', 'center', 'left']) {
      if (zones[zKey] && !fxState.prevZones[zKey]) {
        fxState.zoneUnlockMs[zKey] = timeMs;
        spawnRadialBurst(cx, cy, Math.round(22 * scale), burstPrimary, 90, 260, 680, 2.2);
        fxState.floatingTags.push({
          text: zoneLabels[zKey],
          x: cx,
          y: Math.max(HUD_HEIGHT + 56, (faceBox?.y ?? cy - 80) - 18),
          age: 0,
          life: 950,
          color: tCol.jarvisSuccess,
        });
      }
      fxState.prevZones[zKey] = Boolean(zones[zKey]);
    }
  } else {
    fxState.prevZones.right = Boolean(zones.right);
    fxState.prevZones.center = Boolean(zones.center);
    fxState.prevZones.left = Boolean(zones.left);
  }

  // Detect Step 1 thumb verification burst
  if (subj.thumbAuth?.verifiedAtMs > 0 && subj.thumbAuth.verifiedAtMs !== fxState.lastThumbVerifiedTriggerMs) {
    fxState.lastThumbVerifiedTriggerMs = subj.thumbAuth.verifiedAtMs;
    const tp = mapVideoToCoverScreen(subj.thumbAuth.nx, subj.thumbAuth.ny, vw, vh, width, height);
    spawnRadialBurst(tp.x, tp.y, Math.round(28 * scale), [tCol.jarvisSuccess, tCol.jarvisPrimary], 100, 300, 720, 2.4);
  }

  // Detect Lock-In finale burst
  if (subj.lockedAtMs > 0 && subj.lockedAtMs !== fxState.lastLockTriggerMs) {
    fxState.lastLockTriggerMs = subj.lockedAtMs;
    spawnRadialBurst(cx, cy, Math.round(58 * scale), lockBurstPalette, 140, 460, 1050, 2.8);
    const wrists = [];
    if (subj.operatorPose?.leftWrist && (subj.operatorPose.leftWrist.v ?? 1) >= 0.2) {
      wrists.push(mapVideoToCoverScreen(subj.operatorPose.leftWrist.x, subj.operatorPose.leftWrist.y, vw, vh, width, height));
    }
    if (subj.operatorPose?.rightWrist && (subj.operatorPose.rightWrist.v ?? 1) >= 0.2) {
      wrists.push(mapVideoToCoverScreen(subj.operatorPose.rightWrist.x, subj.operatorPose.rightWrist.y, vw, vh, width, height));
    }
    spawnWristStream(cx, cy, wrists, Math.round(8 * scale), timeMs);
    fxState.floatingTags.push({
      text: `BIOMETRIC LOCK // OP-0${subj.operatorId}`,
      x: cx,
      y: Math.max(HUD_HEIGHT + 56, (faceBox?.y ?? cy - 90) - 22),
      age: 0,
      life: 1250,
      color: tCol.jarvisSuccess,
    });
  }

  // Detect Welcome Back reacquire burst
  if (subj.welcomeBackAtMs > 0 && subj.welcomeBackAtMs !== fxState.lastWelcomeTriggerMs) {
    fxState.lastWelcomeTriggerMs = subj.welcomeBackAtMs;
    spawnRadialBurst(cx, cy, Math.round(28 * scale), [tCol.jarvisSuccess, tCol.jarvisPrimary], 110, 320, 820, 2.3);
    fxState.floatingTags.push({
      text: `WELCOME BACK · OP-0${subj.operatorId}`,
      x: cx,
      y: Math.max(HUD_HEIGHT + 56, (faceBox?.y ?? cy - 85) - 18),
      age: 0,
      life: 1100,
      color: tCol.jarvisSuccess,
    });
  }
}

export function updateAndDrawJarvisParticles(ctx, timeMs, glowOn) {
  const dtMs = fxState.lastFrameMs > 0 ? Math.min(48, Math.max(4, timeMs - fxState.lastFrameMs)) : 16;
  fxState.lastFrameMs = timeMs;
  const dtSec = dtMs / 1000;
  const dragPow = Math.pow(0.95, dtMs / 16.67);

  if (fxState.particles.length > 0) {
    ctx.save();
    if (glowOn) {
      ctx.shadowBlur = 8;
    }
    const alive = [];
    for (const p of fxState.particles) {
      p.age += dtMs;
      if (p.age >= p.life) continue;
      p.x += p.vx * dtSec;
      p.y += p.vy * dtSec;
      p.vx *= dragPow;
      p.vy *= dragPow;

      const t = p.age / p.life;
      const alpha = (1 - t) * (t < 0.12 ? t / 0.12 : 1);
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
      ctx.strokeStyle = p.color;
      ctx.fillStyle = p.color;
      if (glowOn) ctx.shadowColor = p.color;

      // Streak tail + diamond head
      const spd = Math.hypot(p.vx, p.vy);
      if (spd > 28) {
        const tail = Math.min(18, spd * 0.038);
        ctx.lineWidth = Math.max(1, p.size * 0.65);
        ctx.beginPath();
        ctx.moveTo(p.x - (p.vx / spd) * tail, p.y - (p.vy / spd) * tail);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (1 - t * 0.35), 0, Math.PI * 2);
      ctx.fill();
      alive.push(p);
    }
    fxState.particles = alive;
    ctx.restore();
  }

  if (fxState.floatingTags.length > 0) {
    ctx.save();
    ctx.font = '700 10.5px "IBM Plex Mono", ui-monospace, Menlo, monospace';
    ctx.textAlign = 'center';
    const aliveTags = [];
    for (const tag of fxState.floatingTags) {
      tag.age += dtMs;
      if (tag.age >= tag.life) continue;
      const t = tag.age / tag.life;
      const alpha = t < 0.15 ? t / 0.15 : 1 - Math.max(0, (t - 0.55) / 0.45);
      const yPos = tag.y - t * 28;
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
      if (glowOn) {
        ctx.shadowColor = tag.color;
        ctx.shadowBlur = 10;
      }
      drawTextWithHalo(ctx, tag.text, tag.x, yPos, tag.color);
      aliveTags.push(tag);
    }
    fxState.floatingTags = aliveTags;
    ctx.restore();
  }
}

export function drawAnimatedWireframeMesh(ctx, face, subj, sw, sh, color, alpha, glowOn, timeMs, mode = 'scan') {
  if (!face?.meshStrips) return;
  const vw = subj.videoW || 1280;
  const vh = subj.videoH || 720;

  ctx.save();
  if (glowOn) {
    ctx.shadowColor = color;
    ctx.shadowBlur = mode === 'lock' ? 14 : 9;
  }

  const mappedStrips = [];
  for (const strip of face.meshStrips) {
    if (!strip || strip.length < 4) continue;
    const pts = [];
    for (let i = 0; i < strip.length; i += 2) {
      pts.push(mapVideoToCoverScreen(strip[i], strip[i + 1], vw, vh, sw, sh));
    }
    mappedStrips.push(pts);
  }

  // Base wireframe contours
  ctx.strokeStyle = color;
  ctx.globalAlpha = alpha * 0.65;
  ctx.lineWidth = mode === 'lock' ? 1.4 : 1.1;
  for (const pts of mappedStrips) {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) {
      ctx.lineTo(pts[i].x, pts[i].y);
    }
    ctx.stroke();
  }

  // Subtle vector triangulation between cheek ridges, eye bridges, and jaw apex
  if (mappedStrips.length >= 6) {
    const jaw = mappedStrips[0];
    const nose = mappedStrips[5];
    const noseTip = nose[Math.min(nose.length - 1, 5)] || nose[0];
    if (jaw && noseTip && jaw.length >= 24) {
      ctx.globalAlpha = alpha * 0.28;
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      for (const idx of [4, 12, 18, 24, 32]) {
        const jp = jaw[idx];
        if (!jp) continue;
        ctx.moveTo(noseTip.x, noseTip.y);
        ctx.lineTo(jp.x, jp.y);
      }
      ctx.stroke();
    }
  }

  // Animated traveling holographic energy pulses racing along facial contours
  const phase = (timeMs * 0.0024) % 1;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2.0;
  for (let sIdx = 0; sIdx < mappedStrips.length; sIdx++) {
    const pts = mappedStrips[sIdx];
    if (pts.length < 4) continue;
    const cursor = ((phase + sIdx * 0.17) % 1) * (pts.length - 1);
    const i0 = Math.floor(cursor);
    const i1 = Math.min(pts.length - 1, i0 + 2);
    ctx.globalAlpha = alpha * 0.9;
    ctx.beginPath();
    ctx.moveTo(pts[i0].x, pts[i0].y);
    for (let k = i0 + 1; k <= i1; k++) {
      ctx.lineTo(pts[k].x, pts[k].y);
    }
    ctx.stroke();
  }

  // Crisp glowing key-node markers (diamond lock points on main facial landmarks)
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#e0f2fe';
  ctx.globalAlpha = alpha * 0.92;
  for (let s = 0; s < Math.min(3, mappedStrips.length); s++) {
    const pts = mappedStrips[s];
    for (let i = 0; i < pts.length; i += 2) {
      const pt = pts[i];
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, s === 0 && i % 4 === 0 ? 2.1 : 1.35, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Lock diamonds on keypoints5 if present
  if (Array.isArray(face.keypoints5)) {
    const kpPulse = 0.7 + 0.3 * Math.sin(timeMs * 0.015);
    ctx.strokeStyle = activeTheme.isLight ? '#0369a1' : '#67e8f9';
    ctx.lineWidth = activeTheme.isLight ? 1.6 : 1.2;
    ctx.globalAlpha = alpha * kpPulse;
    for (const kp of face.keypoints5) {
      const p = mapVideoToCoverScreen(kp[0], kp[1], vw, vh, sw, sh);
      const r = 4.2;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - r);
      ctx.lineTo(p.x + r, p.y);
      ctx.lineTo(p.x, p.y + r);
      ctx.lineTo(p.x - r, p.y);
      ctx.closePath();
      ctx.stroke();
    }
  }

  ctx.restore();
}

export function drawFaceIdHudReticle(ctx, faceBox, fx, fy, fw, fh, subj, timeMs, glowOn, theme = LIGHT_THEME) {
  const p = subj.enrollProgress || 0;
  const z = subj.enrollZones || { right: false, center: false, left: false };
  const yaw = subj.enrollYawDeg || 0;
  const phase = subj.enrollPhase || 'turn_right';
  const pulse = 0.55 + 0.45 * Math.sin(timeMs * 0.012);
  const ringR = Math.max(fw, fh) * 0.58;
  const colPrim = theme.jarvisPrimary;
  const colSec = theme.jarvisSecondary;
  const colOk = theme.jarvisSuccess;

  ctx.save();

  // 1. Horizontal laser scan curtain + active vertical sweep meridian beam
  const sweepY = (Math.sin(timeMs * 0.0075) + 1) * 0.5;
  const laserY = fy + sweepY * fh;
  const hGrad = ctx.createLinearGradient(0, laserY - 22, 0, laserY + 22);
  hGrad.addColorStop(0, 'rgba(2, 132, 199, 0)');
  hGrad.addColorStop(0.5, theme.isLight ? 'rgba(2, 132, 199, 0.34)' : 'rgba(34, 211, 238, 0.38)');
  hGrad.addColorStop(1, 'rgba(2, 132, 199, 0)');
  ctx.fillStyle = hGrad;
  ctx.fillRect(fx, laserY - 22, fw, 44);
  ctx.strokeStyle = colPrim;
  ctx.lineWidth = theme.isLight ? 2.2 : 1.8;
  ctx.beginPath();
  ctx.moveTo(fx, laserY);
  ctx.lineTo(fx + fw, laserY);
  ctx.stroke();

  // Vertical head-sweep beam chasing the active scan direction
  const rawPhase = (timeMs * 0.0014) % 1;
  const scanXFrac = phase === 'turn_right' ? rawPhase : 1 - rawPhase;
  const laserX = fx + scanXFrac * fw;
  const vGrad = ctx.createLinearGradient(laserX - 18, 0, laserX + 18, 0);
  vGrad.addColorStop(0, 'rgba(5, 150, 105, 0)');
  vGrad.addColorStop(0.5, theme.isLight ? 'rgba(5, 150, 105, 0.26)' : 'rgba(56, 217, 169, 0.28)');
  vGrad.addColorStop(1, 'rgba(5, 150, 105, 0)');
  ctx.fillStyle = vGrad;
  ctx.fillRect(laserX - 18, fy, 36, fh);
  ctx.strokeStyle = colOk;
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(laserX, fy);
  ctx.lineTo(laserX, fy + fh);
  ctx.stroke();

  // 2. Counter-rotating concentric Stark orbital rings
  ctx.save();
  ctx.translate(faceBox.cx, faceBox.cy);

  ctx.rotate(timeMs * 0.0009);
  ctx.strokeStyle = theme.isLight ? 'rgba(2, 132, 199, 0.6)' : 'rgba(34, 211, 238, 0.48)';
  ctx.lineWidth = theme.isLight ? 1.6 : 1.2;
  ctx.setLineDash([12, 8, 4, 8]);
  ctx.beginPath();
  ctx.arc(0, 0, ringR - 6, 0, Math.PI * 2);
  ctx.stroke();

  ctx.rotate(-timeMs * 0.0019);
  ctx.setLineDash([28, 16]);
  ctx.strokeStyle = theme.isLight ? 'rgba(3, 105, 161, 0.45)' : 'rgba(103, 232, 249, 0.34)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(0, 0, ringR + 28, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // 3. 36-tick Face ID radial calibration arc (Right -> Top Center -> Left) with zone pop-flash
  const totalTicks = 36;
  for (let i = 0; i < totalTicks; i++) {
    const zone = i < 12 ? 'right' : i < 24 ? 'center' : 'left';
    const done = Boolean(z[zone]);
    const unlockAge = timeMs - (fxState.zoneUnlockMs[zone] ?? -Infinity);
    const popFrac = done && unlockAge >= 0 && unlockAge < 420 ? Math.sin((unlockAge / 420) * Math.PI) : 0;
    const isTarget =
      !done &&
      ((phase === 'turn_right' && zone === 'right') ||
        (phase === 'sweep_left' && (zone === 'left' || (!z.center && zone === 'center'))));

    const a = Math.PI / 12 - (i / (totalTicks - 1)) * (Math.PI + Math.PI / 6);
    const rIn = ringR + 2;
    const rOut = rIn + (done ? 14 + popFrac * 8 : isTarget ? 11 : 6.5);

    if (glowOn && (done || isTarget)) {
      ctx.shadowColor = popFrac > 0.2 ? '#ffffff' : done ? colOk : colPrim;
      ctx.shadowBlur = popFrac > 0.2 ? 14 : 6;
    } else {
      ctx.shadowBlur = 0;
    }

    ctx.strokeStyle =
      popFrac > 0.35
        ? '#ffffff'
        : done
        ? colOk
        : isTarget
        ? theme.isLight
          ? `rgba(2, 132, 199, ${0.55 + 0.45 * pulse})`
          : `rgba(34, 211, 238, ${0.45 + 0.55 * pulse})`
        : theme.isLight
        ? 'rgba(71, 85, 105, 0.35)'
        : 'rgba(148, 163, 184, 0.26)';
    ctx.lineWidth = done ? 3.0 : isTarget ? 2.4 : 1.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(faceBox.cx + Math.cos(a) * rIn, faceBox.cy + Math.sin(a) * rIn);
    ctx.lineTo(faceBox.cx + Math.cos(a) * rOut, faceBox.cy + Math.sin(a) * rOut);
    ctx.stroke();
  }
  ctx.shadowBlur = 0;

  // Live glowing Yaw Needle tracking current head turn along the Face ID arc
  const yawNorm = Math.max(-1, Math.min(1, yaw / 22));
  const yawT = (1 - yawNorm) * 0.5;
  const needleAngle = Math.PI / 12 - yawT * (Math.PI + Math.PI / 6);
  const needleX = faceBox.cx + Math.cos(needleAngle) * (ringR + 10);
  const needleY = faceBox.cy + Math.sin(needleAngle) * (ringR + 10);
  ctx.fillStyle = theme.isLight ? '#0f172a' : '#ffffff';
  ctx.beginPath();
  ctx.arc(needleX, needleY, 4.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Progress Halo Arc
  ctx.strokeStyle = colOk;
  ctx.lineWidth = 2.8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(faceBox.cx, faceBox.cy, ringR + 22, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p);
  ctx.stroke();

  // 4. Cascading 3-chevron directional wave
  const waveT = (timeMs * 0.004) % 1;
  ctx.font = '700 22px "IBM Plex Mono", ui-monospace, Menlo, monospace';
  ctx.textBaseline = 'middle';
  for (let k = 0; k < 3; k++) {
    const chPhase = (waveT - k * 0.22 + 1) % 1;
    const chAlpha = Math.sin(chPhase * Math.PI);
    const chCol = k === 2 ? colOk : colPrim;
    ctx.globalAlpha = 0.3 + 0.7 * chAlpha;
    if (phase === 'turn_right') {
      ctx.textAlign = 'left';
      drawTextWithHalo(ctx, '»', faceBox.cx + ringR + 30 + k * 14 + waveT * 6, faceBox.cy, chCol, theme.textHalo);
    } else {
      ctx.textAlign = 'right';
      drawTextWithHalo(ctx, '«', faceBox.cx - ringR - 30 - k * 14 - waveT * 6, faceBox.cy, chCol, theme.textHalo);
    }
  }
  ctx.globalAlpha = 1;

  drawJarvisBrackets(ctx, fx, fy, fw, fh, 18, colPrim, 2.3);

  // 5. Animated Stark Telemetry Panel + 12-Bar Live ArcFace 512-D Spectrum
  const panelX = fx + fw + 16;
  const panelY = Math.max(HUD_HEIGHT + 24, fy + 4);
  const yawStr = `${yaw >= 0 ? '+' : ''}${Math.round(yaw)}°`;

  ctx.fillStyle = theme.jarvisPanelBg;
  ctx.strokeStyle = colPrim;
  ctx.lineWidth = theme.isLight ? 1.6 : 1;
  ctx.beginPath();
  ctx.roundRect(panelX - 8, panelY - 12, 168, 78, 6);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = colSec;
  ctx.font = '700 10px "IBM Plex Mono", ui-monospace, Menlo, monospace';
  ctx.textAlign = 'left';
  ctx.fillText(`OP-0${subj.operatorId} FACE ID · ${Math.round(p * 100)}%`, panelX, panelY + 2);

  ctx.fillStyle = theme.ink;
  ctx.font = '600 9.5px "IBM Plex Mono", ui-monospace, Menlo, monospace';
  ctx.fillText(`YAW ${yawStr} · R${z.right ? '✓' : '○'} C${z.center ? '✓' : '○'} L${z.left ? '✓' : '○'}`, panelX, panelY + 18);

  for (let b = 0; b < 12; b++) {
    const barVal = 0.25 + 0.75 * Math.abs(Math.sin(timeMs * 0.008 + b * 0.72 + yaw * 0.08));
    const barH = 4 + barVal * 15;
    const bx = panelX + b * 8.5;
    const by = panelY + 46 - barH;
    ctx.fillStyle = subj.arcfaceReady ? (b % 3 === 0 ? colOk : colPrim) : colSec;
    ctx.fillRect(bx, by, 5, barH);
  }

  const hexTick = Math.floor(timeMs * 0.025).toString(16).toUpperCase().slice(-4).padStart(4, '0');
  ctx.fillStyle = colOk;
  ctx.font = '700 9px "IBM Plex Mono", ui-monospace, Menlo, monospace';
  ctx.fillText(subj.arcfaceReady ? `R50·512D 0x${hexTick}` : `GEOM+POSE 0x${hexTick}`, panelX, panelY + 59);

  ctx.restore();
}

export function drawLockFinaleFx(ctx, faceBox, subj, sw, sh, lockAge, timeMs, glowOn, theme = LIGHT_THEME) {
  const vw = subj.videoW || 1280;
  const vh = subj.videoH || 720;
  const u = Math.max(0, Math.min(1, lockAge / 2200));
  const fade = 1 - Math.max(0, (u - 0.52) / 0.48);

  ctx.save();

  // 1. Triple concentric shockwave rings expanding from locked operator face
  if (faceBox) {
    const baseR = Math.max(faceBox.w, faceBox.h) * 0.5;
    const waves = [
      { delay: 0.0, color: theme.isLight ? '#0f172a' : '#ffffff', width: 3.4, reach: 190 },
      { delay: 0.08, color: theme.jarvisSuccess, width: 3.0, reach: 310 },
      { delay: 0.17, color: theme.jarvisPrimary, width: 2.2, reach: 440 },
    ];
    for (const wv of waves) {
      const wu = Math.max(0, Math.min(1, (u - wv.delay) / (1 - wv.delay)));
      if (wu <= 0) continue;
      const ease = 1 - Math.pow(1 - wu, 3);
      const r = baseR + ease * wv.reach;
      const a = (1 - wu) * 0.92;
      if (glowOn) {
        ctx.shadowColor = wv.color;
        ctx.shadowBlur = 14;
      }
      ctx.strokeStyle = wv.color;
      ctx.globalAlpha = a;
      ctx.lineWidth = Math.max(0.8, wv.width * (1 - wu * 0.6));
      ctx.beginPath();
      ctx.arc(faceBox.cx, faceBox.cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.shadowBlur = 0;

    // 2. Neural tether energy beams linking torso/face -> Left & Right wrists
    const pose = subj.operatorPose;
    if (pose) {
      const pairs = [
        [pose.leftShoulder, pose.leftElbow, pose.leftWrist],
        [pose.rightShoulder, pose.rightElbow, pose.rightWrist],
      ];
      const beamAlpha = fade * (0.75 + 0.25 * Math.sin(timeMs * 0.02));
      for (const chain of pairs) {
        const pts = chain
          .filter((p) => p && (p.v ?? 1) >= 0.18)
          .map((p) => mapVideoToCoverScreen(p.x, p.y, vw, vh, sw, sh));
        if (pts.length < 2) continue;

        ctx.globalAlpha = beamAlpha * 0.85;
        ctx.strokeStyle = theme.jarvisSuccess;
        ctx.lineWidth = theme.isLight ? 2.5 : 2.0;
        if (glowOn) {
          ctx.shadowColor = theme.jarvisSuccess;
          ctx.shadowBlur = 10;
        }
        ctx.beginPath();
        ctx.moveTo(faceBox.cx, faceBox.cy);
        for (const p of pts) ctx.lineTo(p.x, p.y);
        ctx.stroke();

        const wrist = pts[pts.length - 1];
        ctx.beginPath();
        ctx.arc(wrist.x, wrist.y, 12 + (1 - fade) * 6, 0, Math.PI * 2);
        ctx.stroke();

        const pipT = (timeMs * 0.0035) % 1;
        const p0 = pts[0];
        const px = p0.x + (wrist.x - p0.x) * pipT;
        const py = p0.y + (wrist.y - p0.y) * pipT;
        ctx.fillStyle = theme.isLight ? '#0f172a' : '#ffffff';
        ctx.beginPath();
        ctx.arc(px, py, 3.4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.shadowBlur = 0;
    }
  }

  // 3. Full-viewport holographic calibration sweep wave (first 1100ms)
  if (lockAge <= 1100) {
    const su = lockAge / 1100;
    const sweepY = HUD_HEIGHT + su * (sh - HUD_HEIGHT);
    const sGrad = ctx.createLinearGradient(0, sweepY - 36, 0, sweepY + 36);
    sGrad.addColorStop(0, 'rgba(5, 150, 105, 0)');
    sGrad.addColorStop(0.5, `rgba(5, 150, 105, ${0.24 * (1 - su)})`);
    sGrad.addColorStop(1, 'rgba(5, 150, 105, 0)');
    ctx.globalAlpha = 1;
    ctx.fillStyle = sGrad;
    ctx.fillRect(0, sweepY - 36, sw, 72);
    ctx.strokeStyle = theme.jarvisPrimary;
    ctx.globalAlpha = 0.72 * (1 - su);
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(0, sweepY);
    ctx.lineTo(sw, sweepY);
    ctx.stroke();
  }

  ctx.restore();
}

export function drawWelcomeReacquireFx(ctx, faceBox, subj, sw, sh, welcomeAge, timeMs, glowOn, theme = LIGHT_THEME) {
  const u = Math.max(0, Math.min(1, welcomeAge / 2000));
  const fade = 1 - Math.max(0, (u - 0.45) / 0.55);

  if (subj.operatorFace) {
    drawAnimatedWireframeMesh(ctx, subj.operatorFace, subj, sw, sh, theme.jarvisSuccess, fade * 0.75, glowOn, timeMs, 'lock');
  }
  if (!faceBox) return;

  ctx.save();
  const baseR = Math.max(faceBox.w, faceBox.h) * 0.52;
  for (let i = 0; i < 2; i++) {
    const wu = Math.max(0, Math.min(1, (u - i * 0.14) / (1 - i * 0.14)));
    const ease = 1 - Math.pow(1 - wu, 3);
    ctx.strokeStyle = i === 0 ? theme.jarvisSuccess : theme.jarvisPrimary;
    ctx.globalAlpha = (1 - wu) * 0.88;
    ctx.lineWidth = 2.6 * (1 - wu * 0.5);
    ctx.beginPath();
    ctx.arc(faceBox.cx, faceBox.cy, baseR + ease * (140 + i * 90), 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawTurnAwayAmberShield(ctx, faceBox, timeMs, glowOn, theme = LIGHT_THEME) {
  if (!faceBox) return;
  const r = Math.max(faceBox.w, faceBox.h) * 0.62;
  const pulse = 0.55 + 0.45 * Math.sin(timeMs * 0.008);

  ctx.save();
  ctx.translate(faceBox.cx, faceBox.cy);
  if (glowOn) {
    ctx.shadowColor = theme.jarvisWarn;
    ctx.shadowBlur = 10;
  }

  ctx.save();
  ctx.rotate(timeMs * 0.0011);
  ctx.strokeStyle = theme.jarvisWarn;
  ctx.globalAlpha = 0.62 + 0.35 * pulse;
  ctx.lineWidth = 2.2;
  ctx.setLineDash([14, 9]);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.rotate(-timeMs * 0.0014);
  ctx.strokeStyle = theme.amber;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 1.4;
  ctx.setLineDash([6, 12]);
  ctx.beginPath();
  ctx.arc(0, 0, r + 10, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  ctx.shadowBlur = 0;
  ctx.font = '700 9.5px "IBM Plex Mono", ui-monospace, Menlo, monospace';
  ctx.textAlign = 'center';
  drawTextWithHalo(ctx, '⏸ GESTURES PAUSED', 0, -r - 12, theme.jarvisWarn, theme.textHalo);
  ctx.restore();
}

export function drawBystanderTacticalLockout(ctx, box, timeMs, theme = LIGHT_THEME) {
  if (!box) return;
  const pad = 16;
  const bx = box.x - pad;
  const by = box.y - pad;
  const bw = box.w + pad * 2;
  const bh = box.h + pad * 2;

  ctx.save();
  ctx.fillStyle = theme.jarvisGuestFill;
  ctx.fillRect(bx, by, bw, bh);

  const sy = by + ((timeMs * 0.06) % Math.max(20, bh));
  ctx.strokeStyle = theme.isLight ? 'rgba(71, 85, 105, 0.35)' : 'rgba(148, 163, 184, 0.28)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(bx + 4, sy);
  ctx.lineTo(bx + bw - 4, sy);
  ctx.stroke();

  drawJarvisBrackets(ctx, bx, by, bw, bh, 12, theme.jarvisGuestStroke, theme.isLight ? 1.8 : 1.4);

  ctx.font = '700 9.5px "IBM Plex Mono", ui-monospace, Menlo, monospace';
  ctx.textAlign = 'center';
  drawTextWithHalo(ctx, 'GUEST // IGNORED', box.cx, by - 7, theme.jarvisGuestText, theme.textHalo);
  ctx.restore();
}

export function drawRejectedHandRipple(ctx, rej, timeMs, theme = LIGHT_THEME) {
  const age = timeMs - rej.atMs;
  if (age < 0 || age > 480) return;
  const u = age / 480;
  const alpha = 1 - u;
  const r = 18 + u * 22;

  ctx.save();
  ctx.globalAlpha = alpha;
  if (theme.isLight) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(rej.x, rej.y, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.strokeStyle = theme.jarvisDanger;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(rej.x, rej.y, r, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = theme.isLight ? '#991b1b' : '#fca5a5';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(rej.x, rej.y, r * 0.65, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(rej.x - 6, rej.y - 6);
  ctx.lineTo(rej.x + 6, rej.y + 6);
  ctx.moveTo(rej.x + 6, rej.y - 6);
  ctx.lineTo(rej.x - 6, rej.y + 6);
  ctx.stroke();

  ctx.font = '700 9.5px "IBM Plex Mono", ui-monospace, Menlo, monospace';
  ctx.textAlign = 'center';
  drawTextWithHalo(ctx, 'IGNORED', rej.x, rej.y - r - 6, theme.jarvisDanger, theme.textHalo);
  ctx.restore();
}

export function drawThumbAuthReticle(ctx, thumbAuth, subj, sw, sh, timeMs, glowOn, theme = LIGHT_THEME) {
  if (!thumbAuth?.active) return;
  const vw = subj.videoW || 1280;
  const vh = subj.videoH || 720;
  const pt = mapVideoToCoverScreen(thumbAuth.nx, thumbAuth.ny, vw, vh, sw, sh);
  const tx = pt.x;
  const ty = pt.y;
  const rawR = thumbAuth.span ? thumbAuth.span * Math.min(sw, sh) * 0.58 : 30;
  const baseOuter = Math.max(22, Math.min(36, rawR));

  ctx.save();

  if (thumbAuth.verified) {
    const age = Math.max(0, timeMs - (thumbAuth.verifiedAtMs || 0));
    const u = Math.max(0, Math.min(1, age / 750));
    const ease = 1 - Math.pow(1 - u, 3);
    const rOuter = baseOuter + ease * 12;
    const rInner = baseOuter * 0.70 + ease * 6;
    const rWave = baseOuter + ease * 36;
    const colOk = theme.jarvisSuccess;

    if (glowOn) {
      ctx.shadowColor = colOk;
      ctx.shadowBlur = 14;
    }

    // Expanding verification ripple
    ctx.strokeStyle = colOk;
    ctx.globalAlpha = (1 - u) * 0.72;
    ctx.lineWidth = 2.4 * (1 - u * 0.5);
    ctx.beginPath();
    ctx.arc(tx, ty, rWave, 0, Math.PI * 2);
    ctx.stroke();

    ctx.globalAlpha = 1;

    // Outer emerald circle (with white halo in light mode)
    if (theme.isLight) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.lineWidth = 5.6;
      ctx.beginPath();
      ctx.arc(tx, ty, rOuter, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.strokeStyle = colOk;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(tx, ty, rOuter, 0, Math.PI * 2);
    ctx.stroke();

    // Inner emerald circle + soft translucent tint
    ctx.fillStyle = theme.isLight ? 'rgba(5, 150, 105, 0.16)' : 'rgba(56, 217, 169, 0.14)';
    ctx.beginPath();
    ctx.arc(tx, ty, rInner, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = colOk;
    ctx.stroke();

    // Crisp checkmark centered on thumb
    ctx.shadowBlur = 0;
    ctx.strokeStyle = theme.isLight ? '#047857' : '#ffffff';
    ctx.lineWidth = 2.8;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(tx - 8, ty + 1);
    ctx.lineTo(tx - 2, ty + 7);
    ctx.lineTo(tx + 10, ty - 7);
    ctx.stroke();

    ctx.font = '700 10.5px "IBM Plex Mono", ui-monospace, Menlo, monospace';
    ctx.textAlign = 'center';
    drawTextWithHalo(ctx, '✓ ALL RIGHT · STARTING FACE ID', tx, ty - rOuter - 12, colOk, theme.textHalo);
    ctx.restore();
    return;
  }

  // Step 1A: Two concentric circles running tightly around the raised thumb while holding 👍
  const p = Math.max(0, Math.min(1, thumbAuth.progress || 0));
  const pct = Math.round(p * 100);
  const rOuter = baseOuter - p * 4;
  const rInner = rOuter * 0.70;
  const activeCol = p > 0.78 ? theme.jarvisSuccess : theme.jarvisPrimary;

  // 1. Outer circle: track + sweeping progress arc + glowing runner dot
  ctx.strokeStyle = theme.isLight ? 'rgba(15, 23, 42, 0.18)' : 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(tx, ty, rOuter, 0, Math.PI * 2);
  ctx.stroke();

  if (p > 0.01) {
    const startA = -Math.PI / 2;
    const endA = startA + Math.PI * 2 * p;
    if (theme.isLight) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.lineWidth = 6.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(tx, ty, rOuter, startA, endA);
      ctx.stroke();
    }
    if (glowOn) {
      ctx.shadowColor = activeCol;
      ctx.shadowBlur = 12;
    }
    ctx.strokeStyle = activeCol;
    ctx.lineWidth = 3.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(tx, ty, rOuter, startA, endA);
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Leading runner dot riding the outer circle
    const dotX = tx + Math.cos(endA) * rOuter;
    const dotY = ty + Math.sin(endA) * rOuter;
    ctx.fillStyle = theme.isLight ? '#0f172a' : '#ffffff';
    ctx.beginPath();
    ctx.arc(dotX, dotY, 4.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2. Inner circle: counter-rotating segmented orbital ring
  ctx.save();
  ctx.translate(tx, ty);
  ctx.rotate(-timeMs * 0.0045);
  ctx.setLineDash([12, 7]);
  ctx.strokeStyle = theme.isLight ? 'rgba(2, 132, 199, 0.85)' : 'rgba(103, 232, 249, 0.85)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(0, 0, rInner, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  ctx.font = '700 10px "IBM Plex Mono", ui-monospace, Menlo, monospace';
  ctx.textAlign = 'center';
  drawTextWithHalo(ctx, `STEP 1/2 · VERIFYING 👍 ${pct}%`, tx, ty - rOuter - 14, activeCol, theme.textHalo);

  ctx.restore();
}

export function drawStandbyTargetLock(ctx, box, timeMs, glowOn, theme = LIGHT_THEME) {
  if (!box) return;
  const pad = 20;
  const breathe = Math.sin(timeMs * 0.005) * 3;
  const bx = box.x - pad - breathe;
  const by = box.y - pad - breathe;
  const bw = box.w + (pad + breathe) * 2;
  const bh = box.h + (pad + breathe) * 2;

  ctx.save();
  if (glowOn) {
    ctx.shadowColor = theme.jarvisPrimary;
    ctx.shadowBlur = 8;
  }
  drawJarvisBrackets(ctx, bx, by, bw, bh, 14, theme.jarvisSecondary, theme.isLight ? 2.0 : 1.5);
  ctx.shadowBlur = 0;

  ctx.font = '700 9.5px "IBM Plex Mono", ui-monospace, Menlo, monospace';
  ctx.textAlign = 'center';
  drawTextWithHalo(ctx, 'HOLD 👍 TO PAIR', box.cx, by - 8, theme.jarvisSecondary, theme.textHalo);
  ctx.restore();
}

export function drawAmbientWristTethers(ctx, faceBox, subj, sw, sh, timeMs, theme = LIGHT_THEME) {
  const pose = subj.operatorPose;
  if (!faceBox || !pose) return;
  const vw = subj.videoW || 1280;
  const vh = subj.videoH || 720;

  ctx.save();
  ctx.strokeStyle = theme.jarvisSuccess;
  ctx.globalAlpha = theme.isLight ? 0.34 : 0.22;
  ctx.lineWidth = theme.isLight ? 1.4 : 1.1;
  ctx.setLineDash([4, 6]);
  ctx.lineDashOffset = -timeMs * 0.03;

  for (const wrist of [pose.leftWrist, pose.rightWrist]) {
    if (!wrist || (wrist.v ?? 1) < 0.25) continue;
    const wp = mapVideoToCoverScreen(wrist.x, wrist.y, vw, vh, sw, sh);
    ctx.beginPath();
    ctx.moveTo(faceBox.cx, faceBox.cy + faceBox.h * 0.35);
    ctx.lineTo(wp.x, wp.y);
    ctx.stroke();

    ctx.fillStyle = theme.jarvisSuccess;
    ctx.beginPath();
    ctx.arc(wp.x, wp.y, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.setLineDash([]);
  ctx.restore();
}

export function drawVisorCornerHud(ctx, subj, sw, sh, timeMs, glowOn, theme = LIGHT_THEME) {
  const px = (subj.parallaxX || 0) * 8;
  const py = (subj.parallaxY || 0) * 6;
  const marginX = 20;
  const topY = HUD_HEIGHT + 16;
  const botY = sh - 22;
  const rightX = sw - 284;
  const color = subj.enrolling
    ? theme.jarvisPrimary
    : subj.facingAway
    ? theme.jarvisWarn
    : subj.enrolled && subj.operatorPresent
    ? theme.jarvisSuccess
    : theme.jarvisSecondary;

  ctx.save();
  ctx.globalAlpha = theme.isLight ? 0.55 : 0.32;
  if (glowOn) {
    ctx.shadowColor = color;
    ctx.shadowBlur = 6;
  }
  ctx.strokeStyle = color;
  ctx.lineWidth = theme.isLight ? 1.8 : 1.4;
  const arm = 26;

  ctx.beginPath();
  ctx.moveTo(marginX + px, topY + arm + py);
  ctx.lineTo(marginX + px, topY + py);
  ctx.lineTo(marginX + arm + px, topY + py);

  ctx.moveTo(rightX - arm + px, topY + py);
  ctx.lineTo(rightX + px, topY + py);
  ctx.lineTo(rightX + px, topY + arm + py);

  ctx.moveTo(rightX - arm + px, botY + py);
  ctx.lineTo(rightX + px, botY + py);
  ctx.lineTo(rightX + px, botY - arm + py);
  ctx.stroke();

  const pipAlpha = 0.4 + 0.5 * Math.sin(timeMs * 0.005);
  ctx.fillStyle = color;
  ctx.globalAlpha = pipAlpha;
  ctx.fillRect(marginX + px + 5, topY + py + 5, 4, 4);
  ctx.restore();
}
