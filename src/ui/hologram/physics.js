export const HOLO_MIN_ZOOM = 0.5;
export const HOLO_MAX_ZOOM = 2.6;
export const HOLO_COLLAPSE_ZOOM = 0.47;
export const HOLO_MAX_SPIN_VEL = 18;

export function computeFlickVelocity(samples, nowMs, windowMs = 110) {
  const empty = { valid: false, vx: 0, vy: 0, speed: 0, dist: 0, straightness: 0 };
  if (!Array.isArray(samples) || samples.length < 2) return empty;

  const cutoff = nowMs - windowMs;
  const win = samples.filter((s) => s.t >= cutoff && s.t <= nowMs);
  if (win.length < 2) return empty;

  const first = win[0];
  const last = win[win.length - 1];
  if (nowMs - last.t > 85) return empty;

  const dtSec = (last.t - first.t) / 1000;
  if (dtSec < 0.016) return empty;

  const dx = last.x - first.x;
  const dy = last.y - first.y;
  const dist = Math.hypot(dx, dy);

  let pathLen = 0;
  for (let i = 1; i < win.length; i++) {
    pathLen += Math.hypot(win[i].x - win[i - 1].x, win[i].y - win[i - 1].y);
  }
  const straightness = dist / Math.max(1e-4, pathLen);

  const vx = dx / dtSec;
  const vy = dy / dtSec;
  const speed = Math.hypot(vx, vy);

  return {
    valid: true,
    vx,
    vy,
    speed,
    dist,
    straightness,
  };
}

export function projectPoint(x, y, z, rotY, rotX, cx, cy, scale, fov = 5.2) {
  const cosY = Math.cos(rotY);
  const sinY = Math.sin(rotY);
  const cosX = Math.cos(rotX);
  const sinX = Math.sin(rotX);

  const x1 = x * cosY - z * sinY;
  const z1 = x * sinY + z * cosY;

  const y2 = y * cosX - z1 * sinX;
  const z2 = y * sinX + z1 * cosX;

  const p = fov / Math.max(0.25, fov + z2);
  return {
    x: cx + x1 * scale * p,
    y: cy + y2 * scale * p,
    z: z2,
    scale: p,
  };
}

export function transformPhotoAnchor(nx, ny, imgSize, rotY, rotX, roll, cx, cy) {
  const cosY = Math.cos(rotY);
  const sinY = Math.sin(rotY);
  const cosX = Math.cos(rotX);
  const sinX = Math.sin(rotX);

  const scaleX = (cosY >= 0 ? 1 : -1) * Math.max(0.08, Math.abs(cosY));
  const scaleY = Math.max(0.42, Math.cos(rotX * 0.85));
  const skewY = sinY * 0.09;
  const skewX = -sinX * 0.08;

  const px = nx * imgSize;
  const py = ny * imgSize;
  const mx = px * scaleX + py * skewX;
  const my = px * skewY + py * scaleY;

  const cosR = Math.cos(roll);
  const sinR = Math.sin(roll);

  return {
    x: cx + mx * cosR - my * sinR,
    y: cy + mx * sinR + my * cosR,
    scaleX,
    scaleY,
    skewX,
    skewY,
    cosY,
    sinY,
    cosX,
  };
}

export function updateHologramAnimation(state, dtSec) {
  const h = state.hologram;
  if (!h.active && h.progress <= 0) return;

  if (h.closing) {
    h.progress = Math.max(0, h.progress - dtSec / 0.26);
    if (h.progress <= 0) {
      h.active = false;
      h.closing = false;
      h.nodeId = null;
      h.componentType = null;
      h.draggingSpin = false;
      h.manualSpinVel = 0;
      h.manualPitchVel = 0;
    }
  } else if (h.active) {
    h.progress = Math.min(1, h.progress + dtSec / 0.38);
  }

  h.zoom += (h.targetZoom - h.zoom) * Math.min(1, dtSec * 12);

  if (!h.draggingSpin && !state.twoHand.bothPinching) {
    const autoSpin =
      state.settings?.autoRotateHolo !== false && Math.abs(h.manualSpinVel) < 0.4
        ? dtSec * 0.36
        : 0;
    h.rotY = (h.rotY + autoSpin + h.manualSpinVel * dtSec) % (Math.PI * 2);
    h.manualSpinVel *= Math.pow(0.28, dtSec);
    if (Math.abs(h.manualSpinVel) < 0.02) h.manualSpinVel = 0;

    if (Math.abs(h.manualPitchVel) > 0.015) {
      const nextPitch = h.rotX + h.manualPitchVel * dtSec;
      if (nextPitch <= -1.25 || nextPitch >= 1.25) {
        h.rotX = Math.max(-1.25, Math.min(1.25, nextPitch));
        h.manualPitchVel = 0;
      } else {
        h.rotX = nextPitch;
        h.manualPitchVel *= Math.pow(0.14, dtSec);
      }
    } else {
      h.manualPitchVel = 0;
    }

    if (h.zoom <= 1.05) {
      const spring = Math.pow(0.08, dtSec);
      h.panX *= spring;
      h.panY *= spring;
      if (Math.abs(h.panX) < 0.5) h.panX = 0;
      if (Math.abs(h.panY) < 0.5) h.panY = 0;
    }
  }
}

export function getTelemetryStatus(node) {
  if (!node) {
    return { label: 'SCHEMATIC', color: '#22d3ee', overrideColor: null };
  }
  if (node.sim.blown) {
    return { label: 'FAULT / BLOWN', color: '#ef4444', overrideColor: '#ef4444' };
  }
  if (node.sim.shorted || node.sim.overload || node.sim.broadcastStorm) {
    return { label: 'FAULT STRESS', color: '#ef4444', overrideColor: '#f87171' };
  }
  if (node.sim.powered || node.sim.networkLinked) {
    return { label: 'LIVE / ACTIVE', color: '#38d9a9', overrideColor: null };
  }
  return { label: 'STANDBY', color: '#38bdf8', overrideColor: null };
}
