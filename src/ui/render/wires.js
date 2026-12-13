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

export function getPinColor(kind) {
  switch (kind) {
    case 'pwr':
      return '#f59e0b';
    case 'gnd':
      return '#8b949e';
    case 'sig':
      return '#38bdf8';
    case 'eth':
      return '#60a5fa';
    default:
      return '#38d9a9';
  }
}

export function drawWires(ctx, state, time) {
  const glowOn = Boolean(state.settings?.glowEffects);
  const density = state.settings?.particleDensity || 'high';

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

    let color = '#464f5b';
    if (wire.sim.shorted || wire.sim.storm) {
      color = '#ef4444';
    } else if (wire.sim.activeNetwork) {
      color = '#60a5fa';
    } else if (wire.sim.activePower) {
      color = '#38d9a9';
    } else if (p1.pin.kind === 'eth') {
      color = '#3b5b8c';
    }

    ctx.save();
    if (glowOn && (isHovered || isEnergized)) {
      ctx.shadowColor = isHovered ? '#ef4444' : color;
      ctx.shadowBlur = 11;
    }
    ctx.beginPath();
    ctx.moveTo(curve.x1, curve.y1);
    ctx.bezierCurveTo(curve.cx1, curve.cy1, curve.cx2, curve.cy2, curve.x2, curve.y2);
    ctx.lineWidth = isHovered ? 5 : 3.2;
    ctx.strokeStyle = isHovered ? '#ef4444' : color;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.restore();

    // Animated energy beads / network packets
    if (density !== 'off') {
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
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 4.5, 0, Math.PI * 2);
          ctx.fillStyle = '#fca5a5';
          ctx.fill();
        }
      } else if (wire.sim.activeNetwork) {
        const t1 = (time * 0.0009) % 1;
        const packets =
          density === 'low'
            ? [[t1, '#93c5fd']]
            : [
                [t1, '#93c5fd'],
                [1 - ((time * 0.00075 + 0.5) % 1), '#f59e0b'],
              ];
        for (const [t, c] of packets) {
          const pt = evalCubicBezier(curve, t);
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 4, 0, Math.PI * 2);
          ctx.fillStyle = c;
          ctx.fill();
        }
      } else if (wire.sim.activePower) {
        const count = density === 'low' ? 1 : 2;
        for (let i = 0; i < count; i++) {
          const rawT = (time * 0.00075 + i / count) % 1;
          const t = wire.sim.flowDir < 0 ? 1 - rawT : rawT;
          const pt = evalCubicBezier(curve, t);
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 3.5, 0, Math.PI * 2);
          ctx.fillStyle = '#f59e0b';
          ctx.fill();
        }
      }
    }

    // Midpoint delete handle
    const mid = evalCubicBezier(curve, 0.5);
    ctx.save();
    ctx.beginPath();
    ctx.arc(mid.x, mid.y, isHovered ? 10 : 5, 0, Math.PI * 2);
    ctx.fillStyle = isHovered ? '#ef4444' : '#171a1e';
    ctx.fill();
    ctx.lineWidth = 1.6;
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

    ctx.save();
    ctx.setLineDash([7, 5]);
    ctx.lineDashOffset = -(time * 0.04);
    ctx.beginPath();
    ctx.moveTo(curve.x1, curve.y1);
    ctx.bezierCurveTo(curve.cx1, curve.cy1, curve.cx2, curve.cy2, curve.x2, curve.y2);
    ctx.lineWidth = 3.2;
    ctx.strokeStyle = snapped ? '#38d9a9' : h.id === 1 ? '#67e8f9' : '#f59e0b';
    ctx.stroke();
    ctx.restore();

    if (inter.snapTarget && !spliceWorld) {
      const snap = inter.snapTarget;
      ctx.save();
      ctx.beginPath();
      ctx.arc(snap.x, snap.y, 16, 0, Math.PI * 2);
      ctx.strokeStyle = '#38d9a9';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.restore();
    }
  }
}

export function drawWireSpliceIndicator(ctx, state, timeMs) {
  const sp = state.wireSplice;
  const glowOn = Boolean(state.settings?.glowEffects);

  // Expanding weld confirmation burst after two mid-air wires snap together
  const flashAge = timeMs - (sp.flashAtMs || 0);
  if (sp.flashAtMs > 0 && flashAge >= 0 && flashAge <= 450) {
    const u = flashAge / 450;
    const ease = 1 - Math.pow(1 - u, 3);
    const alpha = 1 - u;
    ctx.save();
    if (glowOn) {
      ctx.shadowColor = '#38d9a9';
      ctx.shadowBlur = 14 * alpha;
    }
    ctx.strokeStyle = `rgba(56, 217, 169, ${0.95 * alpha})`;
    ctx.lineWidth = 3 * alpha;
    ctx.beginPath();
    ctx.arc(sp.flashX, sp.flashY, 14 + ease * 54, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  if (!sp.active) return;

  const col = sp.canConnect ? '#38d9a9' : '#ef4444';
  const pulse = 0.5 + 0.5 * Math.sin(timeMs * 0.012);
  const ringR = sp.ready ? 22 + pulse * 5 : 28;

  ctx.save();
  if (glowOn) {
    ctx.shadowColor = col;
    ctx.shadowBlur = 12;
  }
  ctx.beginPath();
  ctx.arc(sp.midX, sp.midY, ringR, 0, Math.PI * 2);
  ctx.fillStyle = sp.canConnect ? 'rgba(16, 185, 129, 0.16)' : 'rgba(239, 68, 68, 0.16)';
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = col;
  ctx.stroke();
  ctx.shadowBlur = 0;

  ctx.fillStyle = col;
  ctx.font = '700 10.5px "IBM Plex Mono", ui-monospace, Menlo, monospace';
  ctx.textAlign = 'center';
  ctx.fillText(
    sp.canConnect ? (sp.ready ? 'WELDING WIRE…' : 'SNAP TO CONNECT') : 'INCOMPATIBLE PINS',
    sp.midX,
    sp.midY - ringR - 10
  );
  ctx.restore();
}
