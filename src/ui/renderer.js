import { CATEGORIES, COMPONENT_DEFS } from '../config/components.js';
import {
  HUD_HEIGHT,
  PIN_HIT_RADIUS,
  TRAY_WIDTH,
  canConnectPins,
  getNodeById,
  getPinWorldPos,
  getTrashZoneRect,
  screenToWorld,
} from '../state.js';
import { drawTray } from './tray.js';
import { drawTwoHandReticle, renderHologramOverlay } from './hologram.js';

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

  // Arch short jumpers cleanly outward (above top pins, below bottom pins, etc.) so wires never hide behind component bodies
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

function getPinColor(kind) {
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

export function renderScene(ctx, state, videoEl, time) {
  const { width, height } = state;

  // Once hologram expands past 35%, skip occluded grid/components/tray draws
  if (state.hologram.active && state.hologram.progress >= 0.35) {
    ctx.clearRect(0, 0, width, height);
    renderHologramOverlay(ctx, state, time);
    drawCursor(ctx, state);
    return;
  }

  drawBackground(ctx, state, videoEl);

  if (state.nodes.length === 0) {
    drawEmptyPrompt(ctx, state);
  }

  drawTrashZone(ctx, state);

  // World-space circuit & network layer (zoom & pan)
  ctx.save();
  ctx.translate(state.camera.panX, state.camera.panY);
  ctx.scale(state.camera.zoom, state.camera.zoom);

  drawWires(ctx, state, time);

  if (state.interaction.mode === 'pull-wire' && state.interaction.wireStart) {
    drawActiveWirePreview(ctx, state, time);
  }

  drawComponents(ctx, state, time);
  drawParticles(ctx, state);
  ctx.restore();

  drawInspectButton(ctx, state);
  drawTray(ctx, state, time);
  drawTwoHandReticle(ctx, state, time);
  renderHologramOverlay(ctx, state, time);
  drawCursor(ctx, state);
}

function drawInspectButton(ctx, state) {
  if (state.hologram.active || state.interaction.mode !== 'idle') return;
  const nodeId = state.cursor.inspectButtonNodeId;
  const rect = state.cursor.inspectButtonRect;
  if (!nodeId || !rect || rect.w <= 0) return;

  const isHovered = state.cursor.hoveredInspectNodeId === nodeId;
  const glowOn = Boolean(state.settings?.glowEffects);

  ctx.save();
  if (glowOn && isHovered) {
    ctx.shadowColor = '#22d3ee';
    ctx.shadowBlur = 12;
  }
  ctx.beginPath();
  ctx.roundRect(rect.x, rect.y, rect.w, rect.h, 6);
  ctx.fillStyle = isHovered ? 'rgba(34, 211, 238, 0.28)' : 'rgba(8, 22, 36, 0.92)';
  ctx.fill();
  ctx.lineWidth = isHovered ? 1.8 : 1.3;
  ctx.strokeStyle = isHovered ? '#67e8f9' : 'rgba(34, 211, 238, 0.72)';
  ctx.stroke();
  ctx.shadowBlur = 0;

  ctx.fillStyle = isHovered ? '#ffffff' : '#67e8f9';
  ctx.font = '600 11px "IBM Plex Mono", ui-monospace, Menlo, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('⤢ 3D', rect.x + rect.w * 0.5, rect.y + rect.h * 0.52);
  ctx.restore();
}

function drawBackground(ctx, state) {
  const { width, height } = state;
  // Always clear to transparent: CSS body (#111315) & hardware 720p/1080p #webcam sit directly behind #lab-canvas
  ctx.clearRect(0, 0, width, height);

  if (state.settings?.showGrid === false) {
    return;
  }

  // Subtle physical cutting-mat dot & fiducial crosshair grid (batched into 2 draw passes)
  const { zoom, panX, panY } = state.camera;
  const step = zoom < 0.7 ? 72 : 36;
  const majorEvery = zoom < 0.7 ? 2 : 4;
  const gridRight = width - TRAY_WIDTH;
  const dotAlpha = state.viewMode === 'ar' ? 0.18 : 0.22;
  const crossAlpha = state.viewMode === 'ar' ? 0.28 : 0.34;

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
  ctx.fillStyle = `rgba(110, 119, 129, ${dotAlpha})`;
  for (let ix = ixStart; ix <= ixEnd; ix++) {
    const x = ix * step;
    const majorX = ix % majorEvery === 0;
    for (let iy = iyStart; iy <= iyEnd; iy++) {
      if (majorX && iy % majorEvery === 0) continue;
      ctx.fillRect(x - halfD, iy * step - halfD, d, d);
    }
  }

  // Pass 2: major fiducial crosshairs (single stroke path)
  ctx.strokeStyle = `rgba(139, 148, 158, ${crossAlpha})`;
  ctx.lineWidth = invZ;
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

function drawEmptyPrompt(ctx, state) {
  const cx = (state.width - TRAY_WIDTH) / 2;
  const cy = HUD_HEIGHT + (state.height - HUD_HEIGHT) / 2;

  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(236, 238, 241, 0.78)';
  ctx.font = '600 20px "Space Grotesk", -apple-system, sans-serif';
  ctx.fillText('Empty workbench', cx, cy - 12);

  ctx.fillStyle = 'rgba(139, 148, 158, 0.85)';
  ctx.font = '400 13px "IBM Plex Mono", monospace';
  ctx.fillText(
    'Pinch and pull a part left from the tray, or pick a preset demo above.',
    cx,
    cy + 16
  );
  ctx.restore();
}

function drawTrashZone(ctx, state) {
  const tz = getTrashZoneRect(state.width, state.height);
  const active = state.interaction.overTrash;
  const dragging = state.interaction.mode === 'drag-node';

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(tz.x, tz.y, tz.w, tz.h, 8);
  ctx.fillStyle = active
    ? 'rgba(239, 68, 68, 0.24)'
    : dragging
    ? 'rgba(32, 36, 42, 0.92)'
    : 'rgba(23, 26, 30, 0.76)';
  ctx.fill();

  ctx.lineWidth = active ? 2 : 1;
  ctx.strokeStyle = active
    ? '#ef4444'
    : dragging
    ? 'rgba(239, 68, 68, 0.55)'
    : '#2a3038';
  ctx.stroke();

  // Minimalist bin vector icon
  ctx.strokeStyle = active ? '#fecaca' : dragging ? '#fca5a5' : '#8b949e';
  ctx.lineWidth = 1.8;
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

  ctx.fillStyle = active ? '#fecaca' : '#8b949e';
  ctx.font = '500 10px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(active ? 'Drop' : 'Trash', tz.cx, tz.cy + 25);
  ctx.restore();
}

function drawWires(ctx, state, time) {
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

function drawActiveWirePreview(ctx, state, time) {
  const start = state.interaction.wireStart;
  const end = state.interaction.snapTarget || screenToWorld(state.cursor.x, state.cursor.y);
  const curve = getWireCurvePoints(start.x, start.y, end.x, end.y);

  ctx.save();
  ctx.setLineDash([7, 5]);
  ctx.lineDashOffset = -(time * 0.04);
  ctx.beginPath();
  ctx.moveTo(curve.x1, curve.y1);
  ctx.bezierCurveTo(curve.cx1, curve.cy1, curve.cx2, curve.cy2, curve.x2, curve.y2);
  ctx.lineWidth = 3.2;
  ctx.strokeStyle = state.interaction.snapTarget ? '#38d9a9' : '#f59e0b';
  ctx.stroke();
  ctx.restore();

  if (state.interaction.snapTarget) {
    const snap = state.interaction.snapTarget;
    ctx.save();
    ctx.beginPath();
    ctx.arc(snap.x, snap.y, 16, 0, Math.PI * 2);
    ctx.strokeStyle = '#38d9a9';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();
  }
}

function drawComponents(ctx, state, time) {
  const pullingWire = state.interaction.mode === 'pull-wire';
  const glowOn = Boolean(state.settings?.glowEffects);

  for (const node of state.nodes) {
    const def = COMPONENT_DEFS[node.type];
    if (!def) continue;
    const cat = CATEGORIES[def.category];
    const isHovered = state.cursor.hoveredNodeId === node.id;
    const isDragged = state.interaction.dragNodeId === node.id;
    const hasFault = node.sim.shorted || node.sim.overload || node.sim.broadcastStorm;

    ctx.save();
    ctx.translate(node.x, node.y);

    // Soft phosphor halo behind powered LED bulbs on High-End systems
    if (glowOn && node.type === 'led_bulb' && node.sim.powered && !node.sim.shorted) {
      const pulse = 0.9 + 0.1 * Math.sin(time * 0.007);
      const bloom = ctx.createRadialGradient(0, -14, 12, 0, -14, 92 * pulse);
      bloom.addColorStop(0, 'rgba(56, 217, 169, 0.34)');
      bloom.addColorStop(0.55, 'rgba(56, 217, 169, 0.10)');
      bloom.addColorStop(1, 'rgba(56, 217, 169, 0)');
      ctx.fillStyle = bloom;
      ctx.beginPath();
      ctx.arc(0, -14, 92 * pulse, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle selection/fault boundary only when hovered, dragged, or faulted (parts sit directly on bench)
    if (isDragged || isHovered || hasFault) {
      ctx.save();
      if (glowOn && hasFault) {
        ctx.shadowColor = '#ef4444';
        ctx.shadowBlur = 10;
      }
      ctx.beginPath();
      ctx.roundRect(-def.w / 2 - 8, -def.h / 2 - 8, def.w + 16, def.h + 16, 8);
      ctx.fillStyle = isDragged ? 'rgba(255, 255, 255, 0.03)' : 'transparent';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = hasFault ? '#ef4444' : isDragged ? '#f59e0b' : 'rgba(236, 238, 241, 0.35)';
      ctx.stroke();
      ctx.restore();
    }

    // Procedural hardware silhouette
    def.draw(ctx, node, time);

    // Silkscreen title label above (pushed above top pin labels if component has top pins)
    const hasTopPins = def.pins.some((p) => p.dy < -def.h / 4);
    const hasBottomPins = def.pins.some((p) => p.dy > def.h / 4);
    const titleY = hasTopPins ? -def.h / 2 - 34 : -def.h / 2 - 14;

    ctx.fillStyle = '#eceef1';
    ctx.font = '600 12px "Space Grotesk", -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(def.name, 0, titleY);

    // Status tag below
    let badgeText = null;
    let badgeColor = cat.color;
    const pct = Math.round((node.sim.stress || 0) * 100);
    if (node.sim.broadcastStorm) {
      badgeText = node.sim.stress < 1 ? `Saturating ${pct}%` : 'Broadcast storm';
      badgeColor = node.sim.stress < 1 ? '#f59e0b' : '#ef4444';
    } else if (node.sim.overload) {
      if (node.sim.faultType === 'overvoltage') {
        badgeText = node.sim.stress < 1 ? `Overvoltage ${pct}%` : 'Burned out';
      } else {
        badgeText = node.sim.stress < 1 ? `Overload ${pct}%` : 'Overload';
      }
      badgeColor = node.sim.stress < 1 ? '#f59e0b' : '#ef4444';
    } else if (node.sim.shorted) {
      if (node.sim.faultType === 'reverse_polarity') {
        badgeText = node.sim.stress < 1 ? `Reverse ${pct}%` : 'Blown (reverse)';
      } else {
        badgeText = node.sim.stress < 1 ? `Overheating ${pct}%` : 'Blown LED';
      }
      badgeColor = node.sim.stress < 1 ? '#f59e0b' : '#ef4444';
    } else if (node.sim.networkLinked) {
      badgeText = 'Link up';
      badgeColor = '#38d9a9';
    } else if (
      node.type === 'and_gate' ||
      node.type === 'or_gate' ||
      node.type === 'not_gate' ||
      node.type === 'xor_gate'
    ) {
      badgeText = node.sim.signalHigh ? 'OUT: 1' : 'OUT: 0';
      badgeColor = node.sim.signalHigh ? '#38d9a9' : '#8b949e';
    } else if (node.type === 'npn_transistor') {
      badgeText = node.sim.signalHigh ? 'ON (C→E)' : 'OFF';
      badgeColor = node.sim.signalHigh ? '#38d9a9' : '#8b949e';
    } else if (def.toggleLabel) {
      badgeText = def.toggleLabel(node);
      badgeColor = node.state.active ? '#38d9a9' : '#8b949e';
    }

    const badgeTopY = hasBottomPins ? def.h / 2 + 28 : def.h / 2 + 12;

    if (badgeText) {
      ctx.font = '500 10.5px "IBM Plex Mono", monospace';
      const tw = ctx.measureText(badgeText).width + 14;
      ctx.fillStyle = '#171a1e';
      ctx.beginPath();
      ctx.roundRect(-tw / 2, badgeTopY, tw, 18, 4);
      ctx.fill();
      ctx.strokeStyle = badgeColor;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = badgeColor;
      ctx.fillText(badgeText, 0, badgeTopY + 12);
    }

    // Gradual failure thermal / saturation progress bar
    if (node.sim.stress > 0.02 && node.sim.stress < 1.0) {
      const barW = 68;
      const barY = badgeTopY + 22;
      ctx.fillStyle = '#171a1e';
      ctx.fillRect(-barW / 2, barY, barW, 4);
      ctx.fillStyle = node.sim.stress > 0.65 ? '#ef4444' : '#f59e0b';
      ctx.fillRect(-barW / 2, barY, barW * node.sim.stress, 4);
    }

    ctx.restore();

    // Pins & 38px smart magnetic targets
    for (const pin of def.pins) {
      const px = node.x + pin.dx;
      const py = node.y + pin.dy;
      const pinColor = getPinColor(pin.kind);
      const isHoveredPin =
        state.cursor.hoveredPin &&
        state.cursor.hoveredPin.nodeId === node.id &&
        state.cursor.hoveredPin.pinId === pin.id;
      const isSnapTarget =
        state.interaction.snapTarget &&
        state.interaction.snapTarget.nodeId === node.id &&
        state.interaction.snapTarget.pinId === pin.id;

      const isCandidateTarget =
        pullingWire &&
        state.interaction.wireStart &&
        canConnectPins(
          state.interaction.wireStart.nodeId,
          state.interaction.wireStart.pinId,
          node.id,
          pin.id
        );

      if (isCandidateTarget) {
        const pulse = 0.5 + 0.5 * Math.sin(time * 0.009);
        ctx.save();
        ctx.beginPath();
        ctx.arc(px, py, isSnapTarget ? PIN_HIT_RADIUS : 15 + pulse * 6, 0, Math.PI * 2);
        ctx.strokeStyle = isSnapTarget
          ? 'rgba(56, 217, 169, 0.9)'
          : `rgba(245, 158, 11, ${0.35 + 0.35 * pulse})`;
        ctx.lineWidth = isSnapTarget ? 2 : 1.5;
        ctx.stroke();
        ctx.restore();
      }

      ctx.save();
      if (glowOn && (isHoveredPin || isSnapTarget)) {
        ctx.shadowColor = isSnapTarget ? '#38d9a9' : pinColor;
        ctx.shadowBlur = 10;
      }
      ctx.beginPath();
      ctx.arc(px, py, isHoveredPin || isSnapTarget ? 9 : 6.5, 0, Math.PI * 2);
      ctx.fillStyle = isSnapTarget ? '#38d9a9' : '#171a1e';
      ctx.fill();
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = isHoveredPin ? '#ffffff' : pinColor;
      ctx.stroke();
      ctx.shadowBlur = 0;

      ctx.fillStyle = '#c9d1d9';
      ctx.font = '500 10px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      const labelY = pin.dy < 0 ? py - 13 : py + 19;
      ctx.fillText(pin.label, px, labelY);
      ctx.restore();
    }
  }
}

function drawParticles(ctx, state) {
  for (const p of state.particles) {
    const alpha = Math.max(0, p.life / p.maxLife);
    ctx.save();
    if (p.kind === 'spark') {
      ctx.strokeStyle = `rgba(245, 158, 11, ${alpha})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 2.2, p.y - p.vy * 2.2);
      ctx.stroke();
    } else if (p.kind === 'smoke') {
      ctx.fillStyle = `rgba(139, 148, 158, ${alpha * 0.42})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (1.8 - alpha * 0.8), 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'wave') {
      ctx.strokeStyle = `rgba(245, 158, 11, ${alpha * 0.8})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size + (1 - alpha) * 44, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawCursor(ctx, state) {
  const c = state.cursor;
  if (!c.visible) return;

  ctx.save();
  const wiringOpen = state.interaction.mode === 'pull-wire' && !c.pinching;
  const scrollingTray = !c.pinching && state.tray.scrollZoneDir !== 0;
  const radius = c.pinching ? 10 : 16;
  const color = c.pinching
    ? '#f59e0b'
    : wiringOpen
    ? '#38d9a9'
    : scrollingTray
    ? '#f59e0b'
    : '#eceef1';

  // Precision reticle ring
  if (state.settings?.glowEffects) {
    ctx.shadowColor = color;
    ctx.shadowBlur = 8;
  }
  ctx.beginPath();
  ctx.arc(c.x, c.y, radius, 0, Math.PI * 2);
  ctx.strokeStyle = color;
  ctx.lineWidth = c.pinching || wiringOpen ? 2.5 : 1.5;
  ctx.stroke();
  ctx.shadowBlur = 0;

  // Radial readiness arc as fingers close into a fist
  if (!c.pinching && c.pinchReadiness > 0.08) {
    ctx.beginPath();
    ctx.arc(
      c.x,
      c.y,
      radius + 4,
      -Math.PI / 2,
      -Math.PI / 2 + Math.PI * 2 * c.pinchReadiness
    );
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 2.2;
    ctx.stroke();
  }

  // Center crosshair ticks
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(c.x - 4, c.y);
  ctx.lineTo(c.x + 4, c.y);
  ctx.moveTo(c.x, c.y - 4);
  ctx.lineTo(c.x, c.y + 4);
  ctx.stroke();

  if (c.source === 'hand' || wiringOpen) {
    const label = c.pinching
      ? 'Grab'
      : wiringOpen
      ? 'Wire'
      : scrollingTray
      ? 'Scroll'
      : 'Open';
    ctx.fillStyle = c.pinching
      ? '#f59e0b'
      : wiringOpen
      ? '#38d9a9'
      : scrollingTray
      ? '#f59e0b'
      : '#8b949e';
    ctx.font = '500 10px ui-monospace, Menlo, monospace';
    ctx.textAlign = 'left';
    ctx.fillText(label, c.x + 22, c.y + 4);
  }
  ctx.restore();
}
