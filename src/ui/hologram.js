import { CATEGORIES, COMPONENT_DEFS } from '../config/components.js';
import { HOLOGRAM_DATA } from '../config/hologramData.js';
import { getNodeById } from '../state.js';
import { renderComponent3D } from './hologram3dEngine.js';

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

const SCANLINE_CACHE = new Map();
const TEXT_WRAP_CACHE = new Map();

function getScanlinePattern(ctx, accentHex) {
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

function wrapTextCached(ctx, text, maxWidth, font) {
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

export function preloadHologramImages() {
  // Handled cleanly by on-demand Three.js 3D PBR geometry caching
}

function drawRoundRect(ctx, x, y, w, h, r) {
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

function hexToRgba(hex, alpha) {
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

function buildBoxPolys(center, size, color, fillAlpha, accentOverride) {
  const [cx, cy, cz] = center;
  const hx = size[0] * 0.5;
  const hy = size[1] * 0.5;
  const hz = size[2] * 0.5;
  const verts = [
    [cx - hx, cy - hy, cz - hz],
    [cx + hx, cy - hy, cz - hz],
    [cx + hx, cy + hy, cz - hz],
    [cx - hx, cy + hy, cz - hz],
    [cx - hx, cy - hy, cz + hz],
    [cx + hx, cy - hy, cz + hz],
    [cx + hx, cy + hy, cz + hz],
    [cx - hx, cy + hy, cz + hz],
  ];
  const faces = [
    [0, 1, 2, 3],
    [5, 4, 7, 6],
    [4, 0, 3, 7],
    [1, 5, 6, 2],
    [4, 5, 1, 0],
    [3, 2, 6, 7],
  ];
  return {
    verts,
    faces,
    color: accentOverride || color,
    fillAlpha: fillAlpha ?? 0.11,
  };
}

function buildCylinderPrisms(part, accentOverride) {
  const [cx, cy, cz] = part.center;
  const segs = 12;
  const r = part.radius;
  const half = part.height * 0.5;
  const axis = part.axis || 'y';
  const topRing = [];
  const botRing = [];

  for (let i = 0; i < segs; i++) {
    const a = (Math.PI * 2 * i) / segs;
    const ca = Math.cos(a) * r;
    const sa = Math.sin(a) * r;
    if (axis === 'x') {
      topRing.push([cx - half, cy + ca, cz + sa]);
      botRing.push([cx + half, cy + ca, cz + sa]);
    } else if (axis === 'z') {
      topRing.push([cx + ca, cy + sa, cz - half]);
      botRing.push([cx + ca, cy + sa, cz + half]);
    } else {
      topRing.push([cx + ca, cy - half, cz + sa]);
      botRing.push([cx + ca, cy + half, cz + sa]);
    }
  }

  const polys = [];
  const col = accentOverride || part.color;
  const alpha = part.fillAlpha ?? 0.11;
  for (let i = 0; i < segs; i++) {
    const next = (i + 1) % segs;
    polys.push({
      pts: [topRing[i], topRing[next], botRing[next], botRing[i]],
      color: col,
      fillAlpha: alpha,
    });
  }
  polys.push({ pts: topRing, color: col, fillAlpha: alpha * 0.9 });
  polys.push({ pts: botRing, color: col, fillAlpha: alpha * 0.7 });
  return polys;
}

function buildDomePolys(part, accentOverride) {
  const [cx, cy, cz] = part.center;
  const r = part.radius;
  const col = accentOverride || part.color;
  const alpha = part.fillAlpha ?? 0.12;
  const segs = 14;
  const rings = [0, 0.42, 0.78, 0.97];
  const ringPts = rings.map((sinVal) => {
    const latRadius = Math.sqrt(Math.max(0, 1 - sinVal * sinVal)) * r;
    const y = cy - sinVal * r;
    const pts = [];
    for (let i = 0; i < segs; i++) {
      const a = (Math.PI * 2 * i) / segs;
      pts.push([cx + Math.cos(a) * latRadius, y, cz + Math.sin(a) * latRadius]);
    }
    return pts;
  });

  const polys = [];
  for (let row = 0; row < ringPts.length - 1; row++) {
    for (let i = 0; i < segs; i++) {
      const next = (i + 1) % segs;
      polys.push({
        pts: [
          ringPts[row][i],
          ringPts[row][next],
          ringPts[row + 1][next],
          ringPts[row + 1][i],
        ],
        color: col,
        fillAlpha: alpha,
      });
    }
  }
  return polys;
}

function getTelemetryStatus(node) {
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

function drawParts3D(ctx, parts, rotY, rotX, cx, cy, scale, timeMs, overrideColor, alphaScale, fanAngle = 0) {
  const polys = [];
  const wireStrokes = [];
  const vertexGlows = [];

  for (const part of parts) {
    const col = overrideColor || part.color || '#22d3ee';
    if (part.kind === 'box') {
      const box = buildBoxPolys(part.center, part.size, col, part.fillAlpha, overrideColor);
      const proj = box.verts.map((v) => projectPoint(v[0], v[1], v[2], rotY, rotX, cx, cy, scale));
      for (const face of box.faces) {
        const pts = face.map((idx) => proj[idx]);
        const avgZ = pts.reduce((sum, pt) => sum + pt.z, 0) / pts.length;
        polys.push({ pts, z: avgZ, color: col, fillAlpha: box.fillAlpha });
      }
      for (const pt of proj) {
        vertexGlows.push(pt);
      }
    } else if (part.kind === 'cylinder') {
      const cylPolys = buildCylinderPrisms(part, overrideColor);
      for (const cp of cylPolys) {
        const pts = cp.pts.map((v) => projectPoint(v[0], v[1], v[2], rotY, rotX, cx, cy, scale));
        const avgZ = pts.reduce((sum, pt) => sum + pt.z, 0) / pts.length;
        polys.push({ pts, z: avgZ, color: cp.color, fillAlpha: cp.fillAlpha });
      }
    } else if (part.kind === 'dome') {
      const domePolys = buildDomePolys(part, overrideColor);
      for (const dp of domePolys) {
        const pts = dp.pts.map((v) => projectPoint(v[0], v[1], v[2], rotY, rotX, cx, cy, scale));
        const avgZ = pts.reduce((sum, pt) => sum + pt.z, 0) / pts.length;
        polys.push({ pts, z: avgZ, color: dp.color, fillAlpha: dp.fillAlpha });
      }
    } else if (part.kind === 'pins') {
      for (let i = 0; i < part.count; i++) {
        const pc = [
          part.start[0] + part.step[0] * i,
          part.start[1] + part.step[1] * i,
          part.start[2] + part.step[2] * i,
        ];
        const box = buildBoxPolys(pc, part.size, col, 0.22, overrideColor);
        const proj = box.verts.map((v) => projectPoint(v[0], v[1], v[2], rotY, rotX, cx, cy, scale));
        for (const face of box.faces) {
          const pts = face.map((idx) => proj[idx]);
          const avgZ = pts.reduce((sum, pt) => sum + pt.z, 0) / pts.length;
          polys.push({ pts, z: avgZ, color: col, fillAlpha: box.fillAlpha });
        }
      }
    } else if (part.kind === 'ring') {
      const [rx, ry, rz] = part.center;
      const axis = part.axis || 'y';
      const segs = 24;
      const pts = [];
      for (let i = 0; i <= segs; i++) {
        const a = (Math.PI * 2 * i) / segs;
        const c = Math.cos(a) * part.radius;
        const s = Math.sin(a) * part.radius;
        const pt3 =
          axis === 'x'
            ? [rx, ry + c, rz + s]
            : axis === 'z'
            ? [rx + c, ry + s, rz]
            : [rx + c, ry, rz + s];
        pts.push(projectPoint(pt3[0], pt3[1], pt3[2], rotY, rotX, cx, cy, scale));
      }
      wireStrokes.push({ pts, color: col, width: 1.6 });
    } else if (part.kind === 'coil') {
      const [kx, ky, kz] = part.center;
      const axis = part.axis || 'y';
      const turns = part.turns || 4;
      const steps = turns * 12;
      const pts = [];
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const a = t * turns * Math.PI * 2;
        const off = (t - 0.5) * part.height;
        const c = Math.cos(a) * part.radius;
        const s = Math.sin(a) * part.radius;
        const pt3 =
          axis === 'x' ? [kx + off, ky + c, kz + s] : [kx + c, ky + off, kz + s];
        pts.push(projectPoint(pt3[0], pt3[1], pt3[2], rotY, rotX, cx, cy, scale));
      }
      wireStrokes.push({ pts, color: col, width: 1.7 });
    } else if (part.kind === 'blades') {
      const [bx, by, bz] = part.center;
      const count = part.count || 4;
      const spin = fanAngle + timeMs * 0.0022;
      for (let i = 0; i < count; i++) {
        const a1 = spin + (Math.PI * 2 * i) / count;
        const a2 = a1 + 0.42;
        const pts3 = [
          [bx, by, bz],
          [bx + Math.cos(a1) * part.radius, by - 0.04, bz + Math.sin(a1) * part.radius],
          [bx + Math.cos(a2) * part.radius * 0.94, by + 0.04, bz + Math.sin(a2) * part.radius * 0.94],
        ];
        const pts = pts3.map((v) => projectPoint(v[0], v[1], v[2], rotY, rotX, cx, cy, scale));
        const avgZ = pts.reduce((sum, pt) => sum + pt.z, 0) / pts.length;
        polys.push({ pts, z: avgZ, color: col, fillAlpha: 0.22 });
      }
    } else if (part.kind === 'line') {
      const pts = part.points.map((v) => projectPoint(v[0], v[1], v[2], rotY, rotX, cx, cy, scale));
      wireStrokes.push({ pts, color: col, width: 1.8 });
    }
  }

  // Painter's algorithm sort: draw farthest faces first
  polys.sort((a, b) => b.z - a.z);

  ctx.save();
  for (const poly of polys) {
    if (poly.pts.length < 3) continue;
    ctx.beginPath();
    ctx.moveTo(poly.pts[0].x, poly.pts[0].y);
    for (let i = 1; i < poly.pts.length; i++) {
      ctx.lineTo(poly.pts[i].x, poly.pts[i].y);
    }
    ctx.closePath();
    ctx.fillStyle = hexToRgba(poly.color, poly.fillAlpha * alphaScale);
    ctx.fill();
    ctx.strokeStyle = hexToRgba(poly.color, 0.78 * alphaScale);
    ctx.lineWidth = 1.25;
    ctx.stroke();
  }

  for (const w of wireStrokes) {
    if (w.pts.length < 2) continue;
    ctx.beginPath();
    ctx.moveTo(w.pts[0].x, w.pts[0].y);
    for (let i = 1; i < w.pts.length; i++) {
      ctx.lineTo(w.pts[i].x, w.pts[i].y);
    }
    ctx.strokeStyle = hexToRgba(w.color, 0.9 * alphaScale);
    ctx.lineWidth = w.width;
    ctx.stroke();
  }

  // Bright holographic vertex nodes
  for (const pt of vertexGlows) {
    ctx.fillStyle = hexToRgba('#e0f2fe', 0.7 * alphaScale);
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawCornerBrackets(ctx, x, y, w, h, len, color, lineWidth = 1.8) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  // Top-left
  ctx.moveTo(x, y + len);
  ctx.lineTo(x, y);
  ctx.lineTo(x + len, y);
  // Top-right
  ctx.moveTo(x + w - len, y);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x + w, y + len);
  // Bottom-right
  ctx.moveTo(x + w, y + h - len);
  ctx.lineTo(x + w, y + h);
  ctx.lineTo(x + w - len, y + h);
  // Bottom-left
  ctx.moveTo(x + len, y + h);
  ctx.lineTo(x, y + h);
  ctx.lineTo(x, y + h - len);
  ctx.stroke();
  ctx.restore();
}

function resolveColumnLayout(items, minY, maxY, gap = 74) {
  items.sort((a, b) => a.proj.y - b.proj.y);
  let cursorY = minY;
  for (const item of items) {
    item.cardY = Math.max(cursorY, Math.min(maxY, item.proj.y - 26));
    cursorY = item.cardY + gap;
  }
  // Push back upward if bottom overflowed
  for (let i = items.length - 1; i >= 0; i--) {
    const limit = maxY - (items.length - 1 - i) * gap;
    if (items[i].cardY > limit) {
      items[i].cardY = Math.max(minY, limit);
    }
  }
}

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

  const node = h.nodeId ? getNodeById(h.nodeId) : null;
  const telemetry = getTelemetryStatus(node);
  const accent = telemetry.overrideColor || data.accent || '#22d3ee';

  const stageCx = width * 0.5;
  const stageCy = height * 0.49;
  const modelCx = h.originX + (stageCx + h.panX - h.originX) * t;
  const modelCy = h.originY + (stageCy + h.panY - h.originY) * t;
  const baseScale = Math.min(width * 0.16, height * 0.24, 188);
  const modelScale = (24 + (baseScale - 24) * t) * h.zoom;

  const holo3d = renderComponent3D(h.componentType, width, height, state, timeMs, accent, telemetry);
  const isDomComposited = Boolean(holo3d && holo3d.domComposited);

  const glowOn = Boolean(state.settings?.glowEffects);
  const scanlinesOn = state.settings?.holoScanlines !== false;

  ctx.save();

  // 1. Dark holographic veil & central glow (skipped veil when CSS #holo-backdrop is behind #holo-3d-canvas)
  if (!isDomComposited) {
    ctx.fillStyle = `rgba(3, 9, 18, ${0.88 * alphaScale})`;
    ctx.fillRect(0, 0, width, height);
  }

  // Soft volumetric projector aura behind 3D stage on High-End systems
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

  // Outer frame HUD brackets
  drawCornerBrackets(ctx, 20, 18, width - 40, height - 36, 22, hexToRgba(accent, 0.5 * alphaScale), 1.6);

  // 2. Projector emitter rings & faint volumetric light cone under the 3D hologram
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
  ctx.strokeStyle = hexToRgba('#67e8f9', 0.48 * alphaScale);
  ctx.beginPath();
  ctx.ellipse(modelCx, ringY, ringRadiusX * 0.74, ringRadiusY * 0.74, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // Rotating degree ticks around outer halo ring + flick spin streak arcs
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
    ctx.strokeStyle = hexToRgba('#67e8f9', (0.28 + spinBoost * 0.58) * alphaScale);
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

  // 3. Orbital Stark telemetry rings (3D WebGL model lives on zero-copy #holo-3d-canvas layer when DOM-composited)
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

  // Front orbital telemetry ring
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

  // 4. Project 3D callouts via real Three.js camera matrix (or 2D projection fallback)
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
    // Balance if all points momentarily fall on one side during spin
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

        // Pulsing 3D anchor dot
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

        // Angled leader line
        ctx.strokeStyle = hexToRgba(accent, 0.72 * labelAlpha);
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(item.proj.x, item.proj.y);
        ctx.lineTo(elbowX, targetY);
        ctx.lineTo(edgeX, targetY);
        ctx.stroke();

        // Translucent callout card
        drawRoundRect(ctx, cardX, item.cardY, cardW, cardH, 6);
        ctx.fillStyle = `rgba(8, 19, 34, ${0.84 * labelAlpha})`;
        ctx.fill();
        ctx.strokeStyle = hexToRgba(accent, 0.55 * labelAlpha);
        ctx.lineWidth = 1.1;
        ctx.stroke();

        ctx.fillStyle = hexToRgba(accent, 0.96 * labelAlpha);
        ctx.font = '600 12px "SF Pro Display", "Avenir Next", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(item.callout.title, cardX + 11, item.cardY + 19, cardW - 20);

        ctx.fillStyle = `rgba(218, 229, 240, ${0.86 * labelAlpha})`;
        const detailFont = '400 10.5px "SF Pro Display", "Avenir Next", sans-serif';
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
  ctx.fillStyle = hexToRgba(cat?.color || accent, 0.95 * alphaScale);
  ctx.font = '600 11px ui-monospace, Menlo, monospace';
  ctx.textAlign = 'left';
  ctx.fillText(`${(cat?.label || 'COMPONENT').toUpperCase()}  //  HOLOGRAPHIC SCHEMATIC`, 42, 48);

  ctx.fillStyle = `rgba(241, 245, 249, ${0.98 * alphaScale})`;
  ctx.font = '700 28px "SF Pro Display", "Avenir Next", sans-serif';
  ctx.fillText(def.name, 42, 80);

  ctx.fillStyle = hexToRgba(accent, 0.9 * alphaScale);
  ctx.font = '500 13px ui-monospace, Menlo, monospace';
  ctx.fillText(data.subtitle, 42, 101);

  // Live Iron Man telemetry strip
  const yawDeg = ((Math.round((h.rotY * 180) / Math.PI) % 360) + 360) % 360;
  const pitchDeg = Math.round((h.rotX * 180) / Math.PI);
  const rollDeg = Math.round((h.roll * 180) / Math.PI);
  const spinTag =
    spinSpeed > 2.0 ? `  /  SPIN ${Math.round((h.manualSpinVel * 180) / Math.PI)}°/s` : '';
  const telemetryLine = `ZOOM ${Math.round(h.zoom * 100)}%  /  YAW ${yawDeg}°  /  PITCH ${pitchDeg >= 0 ? '+' : ''}${pitchDeg}°  /  ROLL ${rollDeg >= 0 ? '+' : ''}${rollDeg}°${spinTag}`;
  ctx.fillStyle = `rgba(148, 163, 184, ${0.86 * alphaScale})`;
  ctx.font = '500 11px ui-monospace, Menlo, monospace';
  ctx.fillText(telemetryLine, 42, 120);

  // Status badge next to header
  const badgeText = telemetry.label;
  ctx.font = '600 11px ui-monospace, Menlo, monospace';
  const badgeW = Math.max(96, ctx.measureText(badgeText).width + 24);
  const titleEnd = 42 + ctx.measureText(def.name).width * 2.25;
  const badgeX = Math.min(width - 520, Math.max(270, titleEnd));
  drawRoundRect(ctx, badgeX, 58, badgeW, 24, 5);
  ctx.fillStyle = hexToRgba(telemetry.color, 0.16 * alphaScale);
  ctx.fill();
  ctx.strokeStyle = hexToRgba(telemetry.color, 0.72 * alphaScale);
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.fillStyle = hexToRgba(telemetry.color, 0.96 * alphaScale);
  ctx.textAlign = 'center';
  ctx.fillText(badgeText, badgeX + badgeW * 0.5, 74);

  // 6. Top-right Zoom, Reset, Mode Toggle & Close Hologram buttons
  const closeW = 148;
  const closeH = 34;
  const closeX = width - closeW - 40;
  const closeY = 36;
  h.closeBtnRect = { x: closeX, y: closeY, w: closeW, h: closeH };

  const modeW = 128;
  const modeH = 34;
  const modeX = closeX - modeW - 10;
  const modeY = closeY;
  h.modeBtnRect = { x: modeX, y: modeY, w: modeW, h: modeH };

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
    ctx.fillStyle = hovered ? hexToRgba(accent, 0.24 * alphaScale) : `rgba(15, 23, 42, ${0.85 * alphaScale})`;
    ctx.fill();
    ctx.strokeStyle = hovered ? hexToRgba('#67e8f9', 0.95 * alphaScale) : hexToRgba(accent, 0.55 * alphaScale);
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = hovered ? '#e0f2fe' : `rgba(226, 232, 240, ${0.95 * alphaScale})`;
    ctx.font = '600 12px ui-monospace, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(label, rect.x + rect.w * 0.5, rect.y + 21);
  };

  drawHudBtn(h.zoomOutBtnRect, '−', h.zoomOutHovered);
  drawHudBtn(h.resetBtnRect, `${Math.round(h.zoom * 100)}%`, h.resetHovered);
  drawHudBtn(h.zoomInBtnRect, '+', h.zoomInHovered);
  drawHudBtn(h.modeBtnRect, h.viewMode === 'wireframe' ? '3D Solid' : 'X-Ray', h.modeHovered);

  drawRoundRect(ctx, closeX, closeY, closeW, closeH, 6);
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
  ctx.font = '600 12px ui-monospace, Menlo, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('Close Hologram [X]', closeX + closeW * 0.5, closeY + 21);

  // 7. Bottom Engineering Briefing Panel (Specs + How It Works + Hint)
  const panelW = Math.min(820, width - 84);
  const panelH = 122;
  const panelX = (width - panelW) * 0.5;
  const panelY = height - panelH - 34;

  drawRoundRect(ctx, panelX, panelY, panelW, panelH, 8);
  ctx.fillStyle = `rgba(7, 17, 30, ${0.88 * alphaScale})`;
  ctx.fill();
  ctx.strokeStyle = hexToRgba(accent, 0.45 * alphaScale);
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Specs chips along top row of bottom panel
  let chipX = panelX + 16;
  const chipY = panelY + 12;
  ctx.font = '500 11px ui-monospace, Menlo, monospace';
  for (const spec of data.specs) {
    const cw = ctx.measureText(spec).width + 18;
    if (chipX + cw > panelX + panelW - 16) break;
    drawRoundRect(ctx, chipX, chipY, cw, 22, 4);
    ctx.fillStyle = hexToRgba(accent, 0.12 * alphaScale);
    ctx.fill();
    ctx.strokeStyle = hexToRgba(accent, 0.35 * alphaScale);
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = hexToRgba('#e0f2fe', 0.94 * alphaScale);
    ctx.textAlign = 'left';
    ctx.fillText(spec, chipX + 9, chipY + 15);
    chipX += cw + 8;
  }

  ctx.fillStyle = hexToRgba(accent, 0.9 * alphaScale);
  ctx.font = '600 10.5px ui-monospace, Menlo, monospace';
  ctx.textAlign = 'left';
  ctx.fillText('HOW IT WORKS', panelX + 16, panelY + 54);

  // Word-wrap howItWorks explanation (cached)
  ctx.fillStyle = `rgba(226, 232, 240, ${0.92 * alphaScale})`;
  const descFont = '400 13px "SF Pro Display", "Avenir Next", sans-serif';
  ctx.font = descFont;
  const descLines = wrapTextCached(ctx, data.howItWorks, panelW - 34, descFont);
  for (let i = 0; i < Math.min(2, descLines.length); i++) {
    ctx.fillText(descLines[i], panelX + 16, panelY + 73 + i * 18);
  }

  // Gesture controls footer inside panel
  ctx.fillStyle = `rgba(148, 163, 184, ${0.85 * alphaScale})`;
  ctx.font = '500 10.5px ui-monospace, Menlo, monospace';
  ctx.textAlign = 'right';
  ctx.fillText(
    'Drag or air-flick: fast spin  /  2-Hand pinch: zoom & twist  /  2 hands together: close  /  R: reset',
    panelX + panelW - 16,
    panelY + panelH - 11
  );

  // Two-hand Iron Man laser caliper overlay when both hands are visible inside hologram
  const th = state.twoHand;
  if (th.active && !h.closing) {
    for (const hand of [th.handA, th.handB]) {
      ctx.beginPath();
      ctx.arc(hand.x, hand.y, hand.pinching ? 13 : 18, 0, Math.PI * 2);
      ctx.strokeStyle = hand.pinching ? hexToRgba('#67e8f9', 0.94 * alphaScale) : 'rgba(148, 163, 184, 0.55)';
      ctx.lineWidth = hand.pinching ? 2 : 1.2;
      ctx.stroke();
    }

    const showOpenCollapseCaliper = th.openCollapseActive && th.pinchInProgress > 0.08;
    if (th.bothPinching || showOpenCollapseCaliper) {
      const collapsing = showOpenCollapseCaliper || (th.bothPinching && h.targetZoom <= 0.72);
      const caliperColor = collapsing ? '#f59e0b' : '#22d3ee';
      ctx.setLineDash([6, 6]);
      ctx.lineDashOffset = -timeMs * 0.05;
      ctx.strokeStyle = hexToRgba(caliperColor, 0.85 * alphaScale);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(th.handA.x, th.handA.y);
      ctx.lineTo(th.handB.x, th.handB.y);
      ctx.stroke();
      ctx.setLineDash([]);

      const caliperR = 20 + Math.min(18, th.distance * 0.04);
      ctx.beginPath();
      ctx.arc(th.centerX, th.centerY, caliperR, 0, Math.PI * 2);
      ctx.strokeStyle = hexToRgba(caliperColor, collapsing ? 0.35 * alphaScale : 0.65 * alphaScale);
      ctx.lineWidth = 1.8;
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
        ctx.strokeStyle = hexToRgba('#f59e0b', 0.96 * alphaScale);
        ctx.lineWidth = 3.2;
        ctx.stroke();
      }

      const statusTxt = collapsing
        ? th.pinchInProgress > 0.08
          ? `CLOSING ${Math.round(th.pinchInProgress * 100)}%`
          : 'PINCH IN TO CLOSE'
        : `SCALE x${h.zoom.toFixed(2)}  /  ROLL ${rollDeg >= 0 ? '+' : ''}${rollDeg}°`;
      ctx.fillStyle = caliperColor;
      ctx.font = '600 10.5px ui-monospace, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(statusTxt, th.centerX, th.centerY - caliperR - 10);
    }
  }

  ctx.restore();
}

export function drawTwoHandReticle(ctx, state, timeMs) {
  const th = state.twoHand;
  if (!th.active || state.hologram.active) return;

  ctx.save();
  const hands = [th.handA, th.handB];
  for (const hand of hands) {
    ctx.beginPath();
    ctx.arc(hand.x, hand.y, hand.pinching ? 13 : 18, 0, Math.PI * 2);
    ctx.strokeStyle = hand.pinching ? 'rgba(34, 211, 238, 0.92)' : 'rgba(148, 163, 184, 0.55)';
    ctx.lineWidth = hand.pinching ? 2 : 1.2;
    ctx.stroke();
  }

  // Always show connecting tether and central aiming circle whenever two hands are in view
  ctx.setLineDash([6, 6]);
  ctx.lineDashOffset = -timeMs * 0.05;
  ctx.strokeStyle = th.bothPinching ? 'rgba(34, 211, 238, 0.85)' : 'rgba(34, 211, 238, 0.42)';
  ctx.lineWidth = th.bothPinching ? 1.8 : 1.2;
  ctx.beginPath();
  ctx.moveTo(th.handA.x, th.handA.y);
  ctx.lineTo(th.handB.x, th.handB.y);
  ctx.stroke();
  ctx.setLineDash([]);

  const targetedNode = th.targetNodeId ? getNodeById(th.targetNodeId) : null;
  const targetedDef = targetedNode ? COMPONENT_DEFS[targetedNode.type] : null;
  const activeSpread = th.bothPinching || th.openSpreadActive;
  const radius = activeSpread ? 24 + th.expandProgress * 18 : 24;

  // Central aiming / expansion circle
  ctx.beginPath();
  ctx.arc(th.centerX, th.centerY, radius, 0, Math.PI * 2);
  ctx.strokeStyle = th.bothPinching
    ? 'rgba(34, 211, 238, 0.42)'
    : targetedDef
    ? 'rgba(34, 211, 238, 0.78)'
    : 'rgba(148, 163, 184, 0.55)';
  ctx.lineWidth = targetedDef ? 2 : 1.4;
  ctx.stroke();

  if (activeSpread && th.expandProgress > 0.04) {
    ctx.beginPath();
    ctx.arc(
      th.centerX,
      th.centerY,
      radius,
      -Math.PI / 2,
      -Math.PI / 2 + Math.PI * 2 * th.expandProgress
    );
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 3.2;
    ctx.stroke();
  }

  let label;
  if (!targetedDef) {
    label = 'AIM OVER A COMPONENT';
  } else if (th.expandProgress > 0.08) {
    label = `EXPANDING ${targetedDef.shortName.toUpperCase()} ${Math.round(th.expandProgress * 100)}%`;
  } else {
    label = `SPREAD HANDS TO EXPAND ${targetedDef.shortName.toUpperCase()}`;
  }

  ctx.fillStyle = activeSpread || targetedDef ? '#22d3ee' : '#94a3b8';
  ctx.font = '600 10.5px ui-monospace, Menlo, monospace';
  ctx.textAlign = 'center';
  ctx.fillText(label, th.centerX, th.centerY - radius - 10);

  if (targetedNode && targetedDef) {
    const sx = targetedNode.x * state.camera.zoom + state.camera.panX;
    const sy = targetedNode.y * state.camera.zoom + state.camera.panY;
    const bw = (targetedDef.w + 26) * state.camera.zoom;
    const bh = (targetedDef.h + 26) * state.camera.zoom;
    const bracketColor = activeSpread ? 'rgba(34, 211, 238, 0.95)' : 'rgba(34, 211, 238, 0.62)';
    drawCornerBrackets(ctx, sx - bw * 0.5, sy - bh * 0.5, bw, bh, 14, bracketColor, 2.2);
  }

  ctx.restore();
}
