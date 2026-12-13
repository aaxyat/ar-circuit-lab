import { mapVideoToCoverScreen } from '../../core/tracking/subjectFusion.js';
import { HUD_HEIGHT } from '../../state.js';

const MAX_PARTICLES = 160;

const fxState = {
  lastFrameMs: 0,
  lastLockTriggerMs: -1,
  lastWelcomeTriggerMs: -1,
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

export function syncFxEvents(subj, faceBox, width, height, timeMs, particleDensity = 'high') {
  const scale = getDensityScale(particleDensity);
  const cx = faceBox?.cx ?? width * 0.5;
  const cy = faceBox?.cy ?? height * 0.45;
  const vw = subj.videoW || 1280;
  const vh = subj.videoH || 720;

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
        spawnRadialBurst(cx, cy, Math.round(22 * scale), ['#38d9a9', '#22d3ee', '#e0f2fe'], 90, 260, 680, 2.2);
        fxState.floatingTags.push({
          text: zoneLabels[zKey],
          x: cx,
          y: Math.max(HUD_HEIGHT + 56, (faceBox?.y ?? cy - 80) - 18),
          age: 0,
          life: 950,
          color: '#38d9a9',
        });
      }
      fxState.prevZones[zKey] = Boolean(zones[zKey]);
    }
  } else {
    fxState.prevZones.right = Boolean(zones.right);
    fxState.prevZones.center = Boolean(zones.center);
    fxState.prevZones.left = Boolean(zones.left);
  }

  // Detect Lock-In finale burst
  if (subj.lockedAtMs > 0 && subj.lockedAtMs !== fxState.lastLockTriggerMs) {
    fxState.lastLockTriggerMs = subj.lockedAtMs;
    spawnRadialBurst(cx, cy, Math.round(58 * scale), ['#38d9a9', '#22d3ee', '#ffffff', '#67e8f9'], 140, 460, 1050, 2.8);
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
      color: '#38d9a9',
    });
  }

  // Detect Welcome Back reacquire burst
  if (subj.welcomeBackAtMs > 0 && subj.welcomeBackAtMs !== fxState.lastWelcomeTriggerMs) {
    fxState.lastWelcomeTriggerMs = subj.welcomeBackAtMs;
    spawnRadialBurst(cx, cy, Math.round(28 * scale), ['#38d9a9', '#67e8f9'], 110, 320, 820, 2.3);
    fxState.floatingTags.push({
      text: `WELCOME BACK · OP-0${subj.operatorId}`,
      x: cx,
      y: Math.max(HUD_HEIGHT + 56, (faceBox?.y ?? cy - 85) - 18),
      age: 0,
      life: 1100,
      color: '#38d9a9',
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
      ctx.fillStyle = tag.color;
      ctx.fillText(tag.text, tag.x, yPos);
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
    ctx.strokeStyle = '#67e8f9';
    ctx.lineWidth = 1.2;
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

export function drawFaceIdHudReticle(ctx, faceBox, fx, fy, fw, fh, subj, timeMs, glowOn) {
  const p = subj.enrollProgress || 0;
  const z = subj.enrollZones || { right: false, center: false, left: false };
  const yaw = subj.enrollYawDeg || 0;
  const phase = subj.enrollPhase || 'turn_right';
  const pulse = 0.55 + 0.45 * Math.sin(timeMs * 0.012);
  const ringR = Math.max(fw, fh) * 0.58;

  ctx.save();

  // 1. Horizontal laser scan curtain + active vertical sweep meridian beam
  const sweepY = (Math.sin(timeMs * 0.0075) + 1) * 0.5;
  const laserY = fy + sweepY * fh;
  const hGrad = ctx.createLinearGradient(0, laserY - 22, 0, laserY + 22);
  hGrad.addColorStop(0, 'rgba(34, 211, 238, 0)');
  hGrad.addColorStop(0.5, 'rgba(34, 211, 238, 0.38)');
  hGrad.addColorStop(1, 'rgba(34, 211, 238, 0)');
  ctx.fillStyle = hGrad;
  ctx.fillRect(fx, laserY - 22, fw, 44);
  ctx.strokeStyle = '#67e8f9';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(fx, laserY);
  ctx.lineTo(fx + fw, laserY);
  ctx.stroke();

  // Vertical head-sweep beam chasing the active scan direction
  const rawPhase = ((timeMs * 0.0014) % 1);
  const scanXFrac = phase === 'turn_right' ? rawPhase : 1 - rawPhase;
  const laserX = fx + scanXFrac * fw;
  const vGrad = ctx.createLinearGradient(laserX - 18, 0, laserX + 18, 0);
  vGrad.addColorStop(0, 'rgba(56, 217, 169, 0)');
  vGrad.addColorStop(0.5, 'rgba(56, 217, 169, 0.28)');
  vGrad.addColorStop(1, 'rgba(56, 217, 169, 0)');
  ctx.fillStyle = vGrad;
  ctx.fillRect(laserX - 18, fy, 36, fh);
  ctx.strokeStyle = 'rgba(103, 232, 249, 0.65)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(laserX, fy);
  ctx.lineTo(laserX, fy + fh);
  ctx.stroke();

  // 2. Counter-rotating concentric Stark orbital rings
  ctx.save();
  ctx.translate(faceBox.cx, faceBox.cy);

  // Inner dashed ring rotating CW
  ctx.rotate(timeMs * 0.0009);
  ctx.strokeStyle = 'rgba(34, 211, 238, 0.48)';
  ctx.lineWidth = 1.2;
  ctx.setLineDash([12, 8, 4, 8]);
  ctx.beginPath();
  ctx.arc(0, 0, ringR - 6, 0, Math.PI * 2);
  ctx.stroke();

  // Outer chamfered segmented ring rotating CCW
  ctx.rotate(-timeMs * 0.0019);
  ctx.setLineDash([28, 16]);
  ctx.strokeStyle = 'rgba(103, 232, 249, 0.34)';
  ctx.lineWidth = 1.6;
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
      ctx.shadowColor = popFrac > 0.2 ? '#ffffff' : done ? '#38d9a9' : '#22d3ee';
      ctx.shadowBlur = popFrac > 0.2 ? 14 : 6;
    } else {
      ctx.shadowBlur = 0;
    }

    ctx.strokeStyle =
      popFrac > 0.35
        ? '#e0f2fe'
        : done
        ? '#38d9a9'
        : isTarget
        ? `rgba(34, 211, 238, ${0.45 + 0.55 * pulse})`
        : 'rgba(148, 163, 184, 0.26)';
    ctx.lineWidth = done ? 2.8 : isTarget ? 2.2 : 1.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(faceBox.cx + Math.cos(a) * rIn, faceBox.cy + Math.sin(a) * rIn);
    ctx.lineTo(faceBox.cx + Math.cos(a) * rOut, faceBox.cy + Math.sin(a) * rOut);
    ctx.stroke();
  }
  ctx.shadowBlur = 0;

  // Live glowing Yaw Needle tracking current head turn along the Face ID arc
  const yawNorm = Math.max(-1, Math.min(1, yaw / 22));
  // yaw = +22 -> angle near right (+Math.PI/12), yaw = -22 -> angle near left (-13*Math.PI/12)
  const yawT = (1 - yawNorm) * 0.5;
  const needleAngle = Math.PI / 12 - yawT * (Math.PI + Math.PI / 6);
  const needleX = faceBox.cx + Math.cos(needleAngle) * (ringR + 10);
  const needleY = faceBox.cy + Math.sin(needleAngle) * (ringR + 10);
  if (glowOn) {
    ctx.shadowColor = '#67e8f9';
    ctx.shadowBlur = 12;
  }
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(needleX, needleY, 4.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;

  // Progress Halo Arc
  ctx.strokeStyle = '#38d9a9';
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(faceBox.cx, faceBox.cy, ringR + 22, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p);
  ctx.stroke();

  // 4. Cascading 3-chevron directional wave (» » » right OR « « « left)
  const waveT = (timeMs * 0.004) % 1;
  ctx.font = '700 20px "IBM Plex Mono", ui-monospace, Menlo, monospace';
  ctx.textBaseline = 'middle';
  for (let k = 0; k < 3; k++) {
    const chPhase = (waveT - k * 0.22 + 1) % 1;
    const chAlpha = Math.sin(chPhase * Math.PI);
    ctx.fillStyle = k === 2 ? '#38d9a9' : '#67e8f9';
    ctx.globalAlpha = 0.2 + 0.8 * chAlpha;
    if (phase === 'turn_right') {
      ctx.textAlign = 'left';
      ctx.fillText('»', faceBox.cx + ringR + 30 + k * 14 + waveT * 6, faceBox.cy);
    } else {
      ctx.textAlign = 'right';
      ctx.fillText('«', faceBox.cx - ringR - 30 - k * 14 - waveT * 6, faceBox.cy);
    }
  }
  ctx.globalAlpha = 1;

  drawJarvisBrackets(ctx, fx, fy, fw, fh, 18, '#22d3ee', 2.1);

  // 5. Animated Stark Telemetry Panel + 12-Bar Live ArcFace 512-D Spectrum
  const panelX = fx + fw + 16;
  const panelY = Math.max(HUD_HEIGHT + 24, fy + 4);
  const yawStr = `${yaw >= 0 ? '+' : ''}${Math.round(yaw)}°`;

  ctx.fillStyle = 'rgba(8, 15, 28, 0.72)';
  ctx.strokeStyle = 'rgba(34, 211, 238, 0.42)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(panelX - 8, panelY - 12, 168, 78, 6);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#67e8f9';
  ctx.font = '700 10px "IBM Plex Mono", ui-monospace, Menlo, monospace';
  ctx.textAlign = 'left';
  ctx.fillText(`OP-0${subj.operatorId} FACE ID · ${Math.round(p * 100)}%`, panelX, panelY + 2);

  ctx.fillStyle = '#e2e8f0';
  ctx.font = '600 9.5px "IBM Plex Mono", ui-monospace, Menlo, monospace';
  ctx.fillText(`YAW ${yawStr} · R${z.right ? '✓' : '○'} C${z.center ? '✓' : '○'} L${z.left ? '✓' : '○'}`, panelX, panelY + 18);

  // 12-bar dancing ArcFace embedding spectrum visualizer
  for (let b = 0; b < 12; b++) {
    const barVal = 0.25 + 0.75 * Math.abs(Math.sin(timeMs * 0.008 + b * 0.72 + yaw * 0.08));
    const barH = 4 + barVal * 15;
    const bx = panelX + b * 8.5;
    const by = panelY + 46 - barH;
    ctx.fillStyle = subj.arcfaceReady ? (b % 3 === 0 ? '#38d9a9' : '#22d3ee') : '#38bdf8';
    ctx.fillRect(bx, by, 5, barH);
  }

  const hexTick = Math.floor(timeMs * 0.025).toString(16).toUpperCase().slice(-4).padStart(4, '0');
  ctx.fillStyle = '#38d9a9';
  ctx.font = '600 9px "IBM Plex Mono", ui-monospace, Menlo, monospace';
  ctx.fillText(subj.arcfaceReady ? `R50·512D 0x${hexTick}` : `GEOM+POSE 0x${hexTick}`, panelX, panelY + 59);

  ctx.restore();
}

export function drawLockFinaleFx(ctx, faceBox, subj, sw, sh, lockAge, timeMs, glowOn) {
  const vw = subj.videoW || 1280;
  const vh = subj.videoH || 720;
  const u = Math.max(0, Math.min(1, lockAge / 2200));
  const fade = 1 - Math.max(0, (u - 0.52) / 0.48);

  ctx.save();

  // 1. Triple concentric shockwave rings expanding from locked operator face
  if (faceBox) {
    const baseR = Math.max(faceBox.w, faceBox.h) * 0.5;
    const waves = [
      { delay: 0.0, color: '#ffffff', width: 3.4, reach: 190 },
      { delay: 0.08, color: '#38d9a9', width: 2.8, reach: 310 },
      { delay: 0.17, color: '#22d3ee', width: 2.0, reach: 440 },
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

        ctx.globalAlpha = beamAlpha * 0.8;
        ctx.strokeStyle = '#38d9a9';
        ctx.lineWidth = 2.0;
        if (glowOn) {
          ctx.shadowColor = '#38d9a9';
          ctx.shadowBlur = 10;
        }
        ctx.beginPath();
        ctx.moveTo(faceBox.cx, faceBox.cy);
        for (const p of pts) ctx.lineTo(p.x, p.y);
        ctx.stroke();

        // Wrist lock target ring
        const wrist = pts[pts.length - 1];
        ctx.beginPath();
        ctx.arc(wrist.x, wrist.y, 12 + (1 - fade) * 6, 0, Math.PI * 2);
        ctx.stroke();

        // Traveling signal pip along the tether
        const pipT = (timeMs * 0.0035) % 1;
        const p0 = pts[0];
        const px = p0.x + (wrist.x - p0.x) * pipT;
        const py = p0.y + (wrist.y - p0.y) * pipT;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(px, py, 3.2, 0, Math.PI * 2);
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
    sGrad.addColorStop(0, 'rgba(56, 217, 169, 0)');
    sGrad.addColorStop(0.5, `rgba(56, 217, 169, ${0.22 * (1 - su)})`);
    sGrad.addColorStop(1, 'rgba(56, 217, 169, 0)');
    ctx.globalAlpha = 1;
    ctx.fillStyle = sGrad;
    ctx.fillRect(0, sweepY - 36, sw, 72);
    ctx.strokeStyle = `rgba(103, 232, 249, ${0.65 * (1 - su)})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, sweepY);
    ctx.lineTo(sw, sweepY);
    ctx.stroke();
  }

  ctx.restore();
}

export function drawWelcomeReacquireFx(ctx, faceBox, subj, sw, sh, welcomeAge, timeMs, glowOn) {
  const u = Math.max(0, Math.min(1, welcomeAge / 2000));
  const fade = 1 - Math.max(0, (u - 0.45) / 0.55);

  if (subj.operatorFace) {
    drawAnimatedWireframeMesh(ctx, subj.operatorFace, subj, sw, sh, '#38d9a9', fade * 0.75, glowOn, timeMs, 'lock');
  }
  if (!faceBox) return;

  ctx.save();
  const baseR = Math.max(faceBox.w, faceBox.h) * 0.52;
  for (let i = 0; i < 2; i++) {
    const wu = Math.max(0, Math.min(1, (u - i * 0.14) / (1 - i * 0.14)));
    const ease = 1 - Math.pow(1 - wu, 3);
    ctx.strokeStyle = i === 0 ? '#38d9a9' : '#67e8f9';
    ctx.globalAlpha = (1 - wu) * 0.88;
    ctx.lineWidth = 2.4 * (1 - wu * 0.5);
    ctx.beginPath();
    ctx.arc(faceBox.cx, faceBox.cy, baseR + ease * (140 + i * 90), 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawTurnAwayAmberShield(ctx, faceBox, timeMs, glowOn) {
  if (!faceBox) return;
  const r = Math.max(faceBox.w, faceBox.h) * 0.62;
  const pulse = 0.55 + 0.45 * Math.sin(timeMs * 0.008);

  ctx.save();
  ctx.translate(faceBox.cx, faceBox.cy);
  if (glowOn) {
    ctx.shadowColor = '#f59e0b';
    ctx.shadowBlur = 10;
  }

  ctx.save();
  ctx.rotate(timeMs * 0.0011);
  ctx.strokeStyle = `rgba(245, 158, 11, ${0.55 + 0.35 * pulse})`;
  ctx.lineWidth = 1.8;
  ctx.setLineDash([14, 9]);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.rotate(-timeMs * 0.0014);
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.45)';
  ctx.lineWidth = 1.2;
  ctx.setLineDash([6, 12]);
  ctx.beginPath();
  ctx.arc(0, 0, r + 10, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  ctx.shadowBlur = 0;
  ctx.fillStyle = '#fbbf24';
  ctx.font = '700 9.5px "IBM Plex Mono", ui-monospace, Menlo, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('⏸ GESTURES PAUSED', 0, -r - 12);
  ctx.restore();
}

export function drawBystanderTacticalLockout(ctx, box, timeMs) {
  if (!box) return;
  const pad = 16;
  const bx = box.x - pad;
  const by = box.y - pad;
  const bw = box.w + pad * 2;
  const bh = box.h + pad * 2;

  ctx.save();
  ctx.fillStyle = 'rgba(15, 23, 42, 0.24)';
  ctx.fillRect(bx, by, bw, bh);

  // Subtle radar horizontal scan inside locked-out box
  const sy = by + ((timeMs * 0.06) % Math.max(20, bh));
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(bx + 4, sy);
  ctx.lineTo(bx + bw - 4, sy);
  ctx.stroke();

  const pulse = 0.45 + 0.3 * Math.sin(timeMs * 0.007);
  drawJarvisBrackets(ctx, bx, by, bw, bh, 12, `rgba(148, 163, 184, ${pulse})`, 1.4);

  ctx.fillStyle = 'rgba(203, 213, 225, 0.82)';
  ctx.font = '600 9.5px "IBM Plex Mono", ui-monospace, Menlo, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('GUEST // IGNORED', box.cx, by - 7);
  ctx.restore();
}

export function drawRejectedHandRipple(ctx, rej, timeMs) {
  const age = timeMs - rej.atMs;
  if (age < 0 || age > 480) return;
  const u = age / 480;
  const alpha = 1 - u;
  const r = 18 + u * 22;

  ctx.save();
  ctx.strokeStyle = `rgba(239, 68, 68, ${0.88 * alpha})`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(rej.x, rej.y, r, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = `rgba(252, 165, 165, ${0.55 * alpha})`;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(rej.x, rej.y, r * 0.65, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(rej.x - 6, rej.y - 6);
  ctx.lineTo(rej.x + 6, rej.y + 6);
  ctx.moveTo(rej.x + 6, rej.y - 6);
  ctx.lineTo(rej.x - 6, rej.y + 6);
  ctx.stroke();

  ctx.fillStyle = `rgba(252, 165, 165, ${0.95 * alpha})`;
  ctx.font = '700 9.5px "IBM Plex Mono", ui-monospace, Menlo, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('IGNORED', rej.x, rej.y - r - 6);
  ctx.restore();
}

export function drawStandbyTargetLock(ctx, box, timeMs, glowOn) {
  if (!box) return;
  const pad = 20;
  const breathe = Math.sin(timeMs * 0.005) * 3;
  const bx = box.x - pad - breathe;
  const by = box.y - pad - breathe;
  const bw = box.w + (pad + breathe) * 2;
  const bh = box.h + (pad + breathe) * 2;

  ctx.save();
  if (glowOn) {
    ctx.shadowColor = '#38bdf8';
    ctx.shadowBlur = 8;
  }
  drawJarvisBrackets(ctx, bx, by, bw, bh, 14, 'rgba(56, 189, 248, 0.72)', 1.5);
  ctx.shadowBlur = 0;

  ctx.fillStyle = 'rgba(125, 211, 252, 0.9)';
  ctx.font = '600 9.5px "IBM Plex Mono", ui-monospace, Menlo, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('SHOW 👍 FOR FACE ID', box.cx, by - 8);
  ctx.restore();
}

export function drawAmbientWristTethers(ctx, faceBox, subj, sw, sh, timeMs) {
  const pose = subj.operatorPose;
  if (!faceBox || !pose) return;
  const vw = subj.videoW || 1280;
  const vh = subj.videoH || 720;

  ctx.save();
  ctx.strokeStyle = 'rgba(56, 217, 169, 0.22)';
  ctx.lineWidth = 1.1;
  ctx.setLineDash([4, 6]);
  ctx.lineDashOffset = -timeMs * 0.03;

  for (const wrist of [pose.leftWrist, pose.rightWrist]) {
    if (!wrist || (wrist.v ?? 1) < 0.25) continue;
    const wp = mapVideoToCoverScreen(wrist.x, wrist.y, vw, vh, sw, sh);
    ctx.beginPath();
    ctx.moveTo(faceBox.cx, faceBox.cy + faceBox.h * 0.35);
    ctx.lineTo(wp.x, wp.y);
    ctx.stroke();

    ctx.fillStyle = 'rgba(56, 217, 169, 0.55)';
    ctx.beginPath();
    ctx.arc(wp.x, wp.y, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.setLineDash([]);
  ctx.restore();
}

export function drawVisorCornerHud(ctx, subj, sw, sh, timeMs, glowOn) {
  const px = (subj.parallaxX || 0) * 8;
  const py = (subj.parallaxY || 0) * 6;
  const marginX = 20;
  const topY = HUD_HEIGHT + 16;
  const botY = sh - 22;
  const rightX = sw - 284; // Keep clear of the 268px right component tray
  const color = subj.enrolling
    ? 'rgba(34, 211, 238, 0.34)'
    : subj.facingAway
    ? 'rgba(245, 158, 11, 0.36)'
    : subj.enrolled && subj.operatorPresent
    ? 'rgba(56, 217, 169, 0.26)'
    : 'rgba(56, 189, 248, 0.22)';

  ctx.save();
  if (glowOn) {
    ctx.shadowColor = color;
    ctx.shadowBlur = 6;
  }
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.4;
  const arm = 26;

  // Top-left & Top-right visor brackets shifted slightly with head parallax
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

  // Tiny heartbeat pip on top-left corner frame
  const pipAlpha = 0.4 + 0.5 * Math.sin(timeMs * 0.005);
  ctx.fillStyle = color;
  ctx.globalAlpha = pipAlpha;
  ctx.fillRect(marginX + px + 5, topY + py + 5, 4, 4);
  ctx.restore();
}
