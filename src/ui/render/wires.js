import { getTheme } from '../../config/theme.js';
import { getNodeById, getPinWorldPos, screenToWorld } from '../../state.js';

export function getWireArchDir(p1, p2) {
  if (!p1?.pin || !p2?.pin) return 1;
  const dx = Math.abs(p2.x - p1.x);
  const dy = Math.abs(p2.y - p1.y);
  if (dx >= dy) {
    return p1.pin.dy < 0 && p2.pin.dy < 0 ? -1 : 1;
  }
  return p1.pin.dx < 0 && p2.pin.dx < 0 ? -1 : 1;
}

export function getWireCurvePoints(x1, y1, x2, y2, archDir = 1) {
  const dx = Math.abs(x2 - x1);
  const dy = Math.abs(y2 - y1);
  const dist = Math.hypot(dx, dy);

  // Arch short jumpers cleanly outward so wires never hide behind component bodies
  if (dist < 110) {
    const arch = 58 * archDir;
    if (dx >= dy) {
      return {
        x1,
        y1,
        cx1: x1 + (x2 - x1) * 0.25,
        cy1: y1 + arch,
        cx2: x2 - (x2 - x1) * 0.25,
        cy2: y2 + arch,
        x2,
        y2,
      };
    }
    return {
      x1,
      y1,
      cx1: x1 + arch,
      cy1: y1 + (y2 - y1) * 0.25,
      cx2: x2 + arch,
      cy2: y2 - (y2 - y1) * 0.25,
      x2,
      y2,
    };
  }

  const offset = Math.max(46, Math.min(160, dx * 0.45 + dy * 0.2));
  const cx1 = x1 + (x2 >= x1 ? offset : -offset);
  const cy1 = y1;
  const cx2 = x2 - (x2 >= x1 ? offset : -offset);
  const cy2 = y2;
  return { x1, y1, cx1, cy1, cx2, cy2, x2, y2 };
}

export function evalCubicBezier(p, t) {
  const u = 1 - t;
  const tt = t * t;
  const uu = u * u;
  const uuu = uu * u;
  const ttt = tt * t;
  return {
    x: uuu * p.x1 + 3 * uu * t * p.cx1 + 3 * u * tt * p.cx2 + ttt * p.x2,
    y: uuu * p.y1 + 3 * uu * t * p.cy1 + 3 * u * tt * p.cy2 + ttt * p.y2,
  };
}

export function getPinColor(kind, theme = null) {
  const isLight = Boolean(theme?.isLight);
  switch (kind) {
    case 'pwr':
      return isLight ? '#d97706' : '#f59e0b';
    case 'gnd':
      return isLight ? '#475569' : '#8b949e';
    case 'sig':
      return isLight ? '#0284c7' : '#38bdf8';
    case 'eth':
      return isLight ? '#1d4ed8' : '#60a5fa';
    default:
      return isLight ? '#059669' : '#38d9a9';
  }
}

export function drawWires(ctx, state, time) {
  const theme = getTheme(state);
  const glowOn = Boolean(state.settings?.glowEffects) && !theme.isLight;
  const density = state.settings?.particleDensity || 'high';
  const largeLabels = Boolean(state.settings?.largeLabels);

  for (const wire of state.wires) {
    const n1 = getNodeById(wire.fromNodeId);
    const n2 = getNodeById(wire.toNodeId);
    if (!n1 || !n2) continue;

    const p1 = getPinWorldPos(n1, wire.fromPinId);
    const p2 = getPinWorldPos(n2, wire.toPinId);
    if (!p1 || !p2) continue;

    const curve = getWireCurvePoints(p1.x, p1.y, p2.x, p2.y, getWireArchDir(p1, p2));
    const isHovered = state.cursor.hoveredWireId === wire.id;
    const isEnergized =
      wire.sim.shorted || wire.sim.storm || wire.sim.activeNetwork || wire.sim.activePower;

    let color = theme.wireIdle;
    if (wire.sim.shorted || wire.sim.storm) {
      color = theme.red;
    } else if (wire.sim.activeNetwork) {
      color = theme.blue;
    } else if (wire.sim.activePower) {
      color = theme.emeraldBright;
    } else if (p1.pin.kind === 'eth') {
      color = theme.wireEthIdle;
    }

    ctx.save();
    if (theme.wireHalo) {
      ctx.beginPath();
      ctx.moveTo(curve.x1, curve.y1);
      ctx.bezierCurveTo(curve.cx1, curve.cy1, curve.cx2, curve.cy2, curve.x2, curve.y2);
      ctx.lineWidth = isHovered ? (largeLabels ? 9.5 : 8.5) : largeLabels ? 7.8 : 6.8;
      ctx.strokeStyle = theme.wireHalo;
      ctx.lineCap = 'round';
      ctx.stroke();
    }
    if (glowOn && (isHovered || isEnergized)) {
      ctx.shadowColor = isHovered ? theme.red : color;
      ctx.shadowBlur = 11;
    }
    ctx.beginPath();
    ctx.moveTo(curve.x1, curve.y1);
    ctx.bezierCurveTo(curve.cx1, curve.cy1, curve.cx2, curve.cy2, curve.x2, curve.y2);
    ctx.lineWidth = isHovered
      ? largeLabels
        ? 6.4
        : 5.6
      : largeLabels
      ? 4.5
      : theme.isLight
      ? 4.0
      : 3.2;
    ctx.strokeStyle = isHovered ? theme.red : color;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.restore();

    // Animated energy beads / network packets
    if (density !== 'off') {
      const drawBead = (pt, r, fill, border = null) => {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
        ctx.fillStyle = fill;
        ctx.fill();
        if (border) {
          ctx.lineWidth = 1.4;
          ctx.strokeStyle = border;
          ctx.stroke();
        }
      };

      if (wire.sim.storm || wire.sim.shorted) {
        let stormSpeed = 0.0022;
        if (wire.sim.storm) {
          const stress = Math.max(n1?.sim.stress || 0, n2?.sim.stress || 0);
          stormSpeed = 0.0009 + stress * 0.0020;
        }
        const count = density === 'low' ? 1 : 3;
        for (let i = 0; i < count; i++) {
          const rawT = (time * stormSpeed + i / count) % 1;
          const t = wire.sim.shorted && wire.sim.flowDir < 0 ? 1 - rawT : rawT;
          const pt = evalCubicBezier(curve, t);
          drawBead(pt, 5, theme.isLight ? '#fef2f2' : '#fca5a5', theme.isLight ? '#b91c1c' : null);
        }
      } else if (wire.sim.activeNetwork) {
        const t1 = (time * 0.0009) % 1;
        const packets =
          density === 'low'
            ? [[t1, theme.isLight ? '#ffffff' : '#93c5fd', theme.isLight ? '#1d4ed8' : null]]
            : [
                [t1, theme.isLight ? '#ffffff' : '#93c5fd', theme.isLight ? '#1d4ed8' : null],
                [1 - ((time * 0.00075 + 0.5) % 1), theme.amberBright, theme.isLight ? '#ffffff' : null],
              ];
        for (const [t, c, border] of packets) {
          drawBead(evalCubicBezier(curve, t), 4.5, c, border);
        }
      } else if (wire.sim.activePower) {
        const count = density === 'low' ? 1 : 2;
        for (let i = 0; i < count; i++) {
          const rawT = (time * 0.00075 + i / count) % 1;
          const t = wire.sim.flowDir < 0 ? 1 - rawT : rawT;
          drawBead(
            evalCubicBezier(curve, t),
            theme.isLight ? 4.4 : 3.5,
            theme.isLight ? '#f59e0b' : '#f59e0b',
            theme.isLight ? '#ffffff' : null
          );
        }
      }
    }

    // Midpoint delete handle
    const mid = evalCubicBezier(curve, 0.5);
    ctx.save();
    ctx.beginPath();
    ctx.arc(mid.x, mid.y, isHovered ? 10.5 : theme.isLight ? 6 : 5, 0, Math.PI * 2);
    ctx.fillStyle = isHovered ? theme.red : theme.pinFill;
    ctx.fill();
    ctx.lineWidth = theme.isLight ? 2 : 1.6;
    ctx.strokeStyle = isHovered ? '#ffffff' : color;
    ctx.stroke();

    if (isHovered) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(mid.x - 3.5, mid.y - 3.5);
      ctx.lineTo(mid.x + 3.5, mid.y + 3.5);
      ctx.moveTo(mid.x + 3.5, mid.y - 3.5);
      ctx.lineTo(mid.x - 3.5, mid.y + 3.5);
      ctx.stroke();
    }
    ctx.restore();
  }
}

export function drawActiveWirePreview(ctx, state, time) {
  const theme = getTheme(state);
  const largeLabels = Boolean(state.settings?.largeLabels);
  const splice = state.wireSplice;
  const spliceWorld =
    splice.active && splice.canConnect ? screenToWorld(splice.midX, splice.midY) : null;

  for (const h of state.hands) {
    const inter = h.interaction;
    if (inter.mode !== 'pull-wire' || !inter.wireStart) continue;
    const start = inter.wireStart;
    const end = spliceWorld || inter.snapTarget || screenToWorld(h.x, h.y);
    const curve = getWireCurvePoints(start.x, start.y, end.x, end.y);
    const snapped = Boolean(inter.snapTarget || spliceWorld);
    const lineCol = snapped ? theme.emeraldBright : h.id === 1 ? theme.accent : theme.amberBright;

    ctx.save();
    if (theme.wireHalo) {
      ctx.beginPath();
      ctx.moveTo(curve.x1, curve.y1);
      ctx.bezierCurveTo(curve.cx1, curve.cy1, curve.cx2, curve.cy2, curve.x2, curve.y2);
      ctx.lineWidth = largeLabels ? 7.4 : 6.5;
      ctx.strokeStyle = theme.wireHalo;
      ctx.stroke();
    }
    ctx.setLineDash([7, 5]);
    ctx.lineDashOffset = -(time * 0.04);
    ctx.beginPath();
    ctx.moveTo(curve.x1, curve.y1);
    ctx.bezierCurveTo(curve.cx1, curve.cy1, curve.cx2, curve.cy2, curve.x2, curve.y2);
    ctx.lineWidth = largeLabels ? 4.5 : theme.isLight ? 4.0 : 3.2;
    ctx.strokeStyle = lineCol;
    ctx.stroke();
    ctx.restore();

    if (inter.snapTarget && !spliceWorld) {
      const snap = inter.snapTarget;
      ctx.save();
      ctx.beginPath();
      ctx.arc(snap.x, snap.y, 16, 0, Math.PI * 2);
      ctx.strokeStyle = theme.emeraldBright;
      ctx.lineWidth = 2.8;
      ctx.stroke();
      ctx.restore();
    }
  }
}

export function drawWireSpliceIndicator(ctx, state, timeMs) {
  const theme = getTheme(state);
  const sp = state.wireSplice;
  const glowOn = Boolean(state.settings?.glowEffects) && !theme.isLight;

  // Expanding weld confirmation burst after two mid-air wires snap together
  const flashAge = timeMs - (sp.flashAtMs || 0);
  if (sp.flashAtMs > 0 && flashAge >= 0 && flashAge <= 450) {
    const u = flashAge / 450;
    const ease = 1 - Math.pow(1 - u, 3);
    const alpha = 1 - u;
    ctx.save();
    if (glowOn) {
      ctx.shadowColor = theme.emeraldBright;
      ctx.shadowBlur = 14 * alpha;
    }
    ctx.strokeStyle = theme.isLight
      ? `rgba(5, 150, 105, ${0.95 * alpha})`
      : `rgba(56, 217, 169, ${0.95 * alpha})`;
    ctx.lineWidth = 3 * alpha;
    ctx.beginPath();
    ctx.arc(sp.flashX, sp.flashY, 14 + ease * 54, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  if (!sp.active) return;

  const col = sp.canConnect ? theme.emeraldBright : theme.red;
  const pulse = 0.5 + 0.5 * Math.sin(timeMs * 0.012);
  const ringR = sp.ready ? 22 + pulse * 5 : 28;

  ctx.save();
  if (glowOn) {
    ctx.shadowColor = col;
    ctx.shadowBlur = 12;
  }
  ctx.beginPath();
  ctx.arc(sp.midX, sp.midY, ringR, 0, Math.PI * 2);
  ctx.fillStyle = sp.canConnect
    ? theme.isLight
      ? 'rgba(5, 150, 105, 0.22)'
      : 'rgba(16, 185, 129, 0.16)'
    : 'rgba(220, 38, 38, 0.22)';
  ctx.fill();
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = col;
  ctx.stroke();
  ctx.shadowBlur = 0;

  const label = sp.canConnect ? (sp.ready ? 'WELDING WIRE…' : 'SNAP TO CONNECT') : 'INCOMPATIBLE PINS';
  ctx.font = '700 10.5px "IBM Plex Mono", ui-monospace, Menlo, monospace';
  ctx.textAlign = 'center';
  if (theme.textHalo) {
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = theme.textHalo;
    ctx.strokeText(label, sp.midX, sp.midY - ringR - 10);
  }
  ctx.fillStyle = col;
  ctx.fillText(label, sp.midX, sp.midY - ringR - 10);
  ctx.restore();
}
