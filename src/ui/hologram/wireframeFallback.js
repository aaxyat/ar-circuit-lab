import { projectPoint } from './physics.js';
import { hexToRgba } from './reticle.js';

export function preloadHologramImages() {
  // Handled cleanly by on-demand Three.js 3D PBR geometry caching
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

export function drawParts3D(
  ctx,
  parts,
  rotY,
  rotX,
  cx,
  cy,
  scale,
  timeMs,
  overrideColor,
  alphaScale,
  fanAngle = 0
) {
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
