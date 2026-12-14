import { CATEGORIES, COMPONENT_DEFS } from '../../config/components.js';
import { getTheme } from '../../config/theme.js';
import { PIN_HIT_RADIUS, canConnectPins } from '../../state.js';
import { getPinColor } from './wires.js';

export function drawInspectButton(ctx, state) {
  if (state.hologram.active) return;
  const theme = getTheme(state);
  const glowOn = Boolean(state.settings?.glowEffects) && !theme.isLight;
  const largeLabels = Boolean(state.settings?.largeLabels);

  for (const h of state.hands) {
    if (h.interaction.mode !== 'idle') continue;
    const nodeId = h.inspectButtonNodeId;
    const rect = h.inspectButtonRect;
    if (!nodeId || !rect || rect.w <= 0) continue;

    const isHovered = h.hoveredInspectNodeId === nodeId;
    ctx.save();
    if (glowOn && isHovered) {
      ctx.shadowColor = '#22d3ee';
      ctx.shadowBlur = 12;
    }
    ctx.beginPath();
    ctx.roundRect(rect.x, rect.y, rect.w, rect.h, 6);
    if (theme.isLight) {
      ctx.fillStyle = isHovered ? '#0284c7' : '#0369a1';
      ctx.fill();
      ctx.lineWidth = isHovered ? 2 : 1.5;
      ctx.strokeStyle = isHovered ? '#0f172a' : '#075985';
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
    } else {
      ctx.fillStyle = isHovered ? 'rgba(34, 211, 238, 0.28)' : 'rgba(8, 22, 36, 0.92)';
      ctx.fill();
      ctx.lineWidth = isHovered ? 1.8 : 1.3;
      ctx.strokeStyle = isHovered ? '#67e8f9' : 'rgba(34, 211, 238, 0.72)';
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.fillStyle = isHovered ? '#ffffff' : '#67e8f9';
    }

    ctx.font = '700 11px "IBM Plex Mono", ui-monospace, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('⤢ 3D', rect.x + rect.w * 0.5, rect.y + rect.h * 0.52);
    ctx.restore();
  }
}

export function drawComponents(ctx, state, time) {
  const theme = getTheme(state);
  const pullingHands = state.hands.filter(
    (h) => h.interaction.mode === 'pull-wire' && h.interaction.wireStart
  );
  const glowOn = Boolean(state.settings?.glowEffects) && !theme.isLight;
  const largeLabels = Boolean(state.settings?.largeLabels);

  for (const node of state.nodes) {
    const def = COMPONENT_DEFS[node.type];
    if (!def) continue;
    const cat = CATEGORIES[def.category];
    const catColor =
      def.category === 'electronics'
        ? theme.amber
        : def.category === 'components'
        ? theme.emerald
        : theme.blue || cat.color;
    const isHovered = state.hands.some((h) => h.hoveredNodeId === node.id);
    const isDragged = state.hands.some((h) => h.interaction.dragNodeId === node.id);
    const hasFault = node.sim.shorted || node.sim.overload || node.sim.broadcastStorm;

    ctx.save();
    ctx.translate(node.x, node.y);

    // Soft phosphor halo behind powered LED bulbs on High-End systems
    if (state.settings?.glowEffects && node.type === 'led_bulb' && node.sim.powered && !node.sim.shorted) {
      const pulse = 0.9 + 0.1 * Math.sin(time * 0.007);
      const bloom = ctx.createRadialGradient(0, -14, 12, 0, -14, 92 * pulse);
      bloom.addColorStop(0, theme.isLight ? 'rgba(5, 150, 105, 0.36)' : 'rgba(56, 217, 169, 0.34)');
      bloom.addColorStop(0.55, 'rgba(5, 150, 105, 0.12)');
      bloom.addColorStop(1, 'rgba(5, 150, 105, 0)');
      ctx.fillStyle = bloom;
      ctx.beginPath();
      ctx.arc(0, -14, 92 * pulse, 0, Math.PI * 2);
      ctx.fill();
    }

    if (isDragged || isHovered || hasFault) {
      ctx.save();
      if (glowOn && hasFault) {
        ctx.shadowColor = theme.red;
        ctx.shadowBlur = 10;
      }
      ctx.beginPath();
      ctx.roundRect(-def.w / 2 - 8, -def.h / 2 - 8, def.w + 16, def.h + 16, 8);
      ctx.fillStyle = isDragged
        ? theme.isLight
          ? 'rgba(217, 119, 6, 0.08)'
          : 'rgba(255, 255, 255, 0.03)'
        : 'transparent';
      ctx.fill();
      ctx.lineWidth = theme.isLight ? 2.2 : 1.5;
      ctx.strokeStyle = hasFault
        ? theme.red
        : isDragged
        ? theme.amberBright
        : theme.isLight
        ? theme.ink
        : 'rgba(236, 238, 241, 0.35)';
      ctx.stroke();
      ctx.restore();
    }

    def.draw(ctx, node, time);

    const hasTopPins = def.pins.some((p) => p.dy < -def.h / 4);
    const hasBottomPins = def.pins.some((p) => p.dy > def.h / 4);
    const titleY = hasTopPins
      ? -def.h / 2 - (largeLabels ? 36 : 34)
      : -def.h / 2 - (largeLabels ? 16 : 14);

    ctx.font = largeLabels
      ? '700 14px "Space Grotesk", -apple-system, sans-serif'
      : '700 12.5px "Space Grotesk", -apple-system, sans-serif';
    ctx.textAlign = 'center';
    if (theme.textHalo) {
      ctx.lineWidth = largeLabels ? 4.5 : 4;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = theme.textHalo;
      ctx.strokeText(def.name, 0, titleY);
    }
    ctx.fillStyle = theme.ink;
    ctx.fillText(def.name, 0, titleY);

    let badgeText = null;
    let badgeColor = catColor;
    const pct = Math.round((node.sim.stress || 0) * 100);
    if (node.sim.broadcastStorm) {
      badgeText = node.sim.stress < 1 ? `Saturating ${pct}%` : 'Broadcast storm';
      badgeColor = node.sim.stress < 1 ? theme.amber : theme.red;
    } else if (node.sim.overload) {
      if (node.sim.faultType === 'overvoltage') {
        badgeText = node.sim.stress < 1 ? `Overvoltage ${pct}%` : 'Burned out';
      } else {
        badgeText = node.sim.stress < 1 ? `Overload ${pct}%` : 'Overload';
      }
      badgeColor = node.sim.stress < 1 ? theme.amber : theme.red;
    } else if (node.sim.shorted) {
      if (node.sim.faultType === 'reverse_polarity') {
        badgeText = node.sim.stress < 1 ? `Reverse ${pct}%` : 'Blown (reverse)';
      } else {
        badgeText = node.sim.stress < 1 ? `Overheating ${pct}%` : 'Blown LED';
      }
      badgeColor = node.sim.stress < 1 ? theme.amber : theme.red;
    } else if (node.sim.networkLinked) {
      badgeText = 'Link up';
      badgeColor = theme.emerald;
    } else if (
      node.type === 'and_gate' ||
      node.type === 'or_gate' ||
      node.type === 'not_gate' ||
      node.type === 'xor_gate'
    ) {
      badgeText = node.sim.signalHigh ? 'OUT: 1' : 'OUT: 0';
      badgeColor = node.sim.signalHigh ? theme.emerald : theme.inkMuted;
    } else if (node.type === 'npn_transistor') {
      badgeText = node.sim.signalHigh ? 'ON (C→E)' : 'OFF';
      badgeColor = node.sim.signalHigh ? theme.emerald : theme.inkMuted;
    } else if (def.toggleLabel) {
      badgeText = def.toggleLabel(node);
      badgeColor = node.state.active ? theme.emerald : theme.inkMuted;
    }

    const badgeTopY = hasBottomPins ? def.h / 2 + 28 : def.h / 2 + 12;

    if (badgeText) {
      ctx.font = largeLabels
        ? '700 11.5px "IBM Plex Mono", monospace'
        : '600 10.5px "IBM Plex Mono", monospace';
      const tw = ctx.measureText(badgeText).width + (largeLabels ? 16 : 14);
      const bh = largeLabels ? 20 : 18;
      ctx.fillStyle = theme.badgeFill;
      ctx.beginPath();
      ctx.roundRect(-tw / 2, badgeTopY, tw, bh, 4);
      ctx.fill();
      ctx.strokeStyle = badgeColor;
      ctx.lineWidth = theme.isLight ? 1.5 : 1;
      ctx.stroke();
      ctx.fillStyle = badgeColor;
      ctx.fillText(badgeText, 0, badgeTopY + (largeLabels ? 14 : 12.5));
    }

    // Gradual failure thermal / saturation progress bar
    if (node.sim.stress > 0.02 && node.sim.stress < 1.0) {
      const barW = 68;
      const barY = badgeTopY + 22;
      ctx.fillStyle = theme.badgeFill;
      ctx.fillRect(-barW / 2, barY, barW, 4);
      ctx.fillStyle = node.sim.stress > 0.65 ? theme.red : theme.amberBright;
      ctx.fillRect(-barW / 2, barY, barW * node.sim.stress, 4);
    }

    ctx.restore();

    // Pins & 44px smart magnetic targets
    for (const pin of def.pins) {
      const px = node.x + pin.dx;
      const py = node.y + pin.dy;
      const pinColor = getPinColor(pin.kind, theme);
      const isHoveredPin = state.hands.some(
        (h) => h.hoveredPin && h.hoveredPin.nodeId === node.id && h.hoveredPin.pinId === pin.id
      );
      const isSnapTarget = state.hands.some(
        (h) =>
          h.interaction.snapTarget &&
          h.interaction.snapTarget.nodeId === node.id &&
          h.interaction.snapTarget.pinId === pin.id
      );

      const isCandidateTarget = pullingHands.some((h) =>
        canConnectPins(
          h.interaction.wireStart.nodeId,
          h.interaction.wireStart.pinId,
          node.id,
          pin.id
        )
      );

      if (isCandidateTarget) {
        const pulse = 0.5 + 0.5 * Math.sin(time * 0.009);
        ctx.save();
        ctx.beginPath();
        ctx.arc(px, py, isSnapTarget ? PIN_HIT_RADIUS : 15 + pulse * 6, 0, Math.PI * 2);
        ctx.strokeStyle = isSnapTarget
          ? theme.emeraldBright
          : theme.isLight
          ? `rgba(180, 83, 9, ${0.55 + 0.35 * pulse})`
          : `rgba(245, 158, 11, ${0.35 + 0.35 * pulse})`;
        ctx.lineWidth = isSnapTarget ? 2.4 : 1.8;
        ctx.stroke();
        ctx.restore();
      }

      ctx.save();
      if (glowOn && (isHoveredPin || isSnapTarget)) {
        ctx.shadowColor = isSnapTarget ? theme.emeraldBright : pinColor;
        ctx.shadowBlur = 10;
      }
      ctx.beginPath();
      const pinRadius =
        isHoveredPin || isSnapTarget
          ? largeLabels
            ? 10
            : 9.5
          : largeLabels
          ? 8
          : theme.isLight
          ? 7.5
          : 6.5;
      ctx.arc(px, py, pinRadius, 0, Math.PI * 2);
      ctx.fillStyle = isSnapTarget ? theme.emeraldBright : theme.pinFill;
      ctx.fill();
      ctx.lineWidth = theme.isLight ? 2.6 : 2.2;
      ctx.strokeStyle = isHoveredPin ? theme.pinStrokeHovered : pinColor;
      ctx.stroke();
      ctx.shadowBlur = 0;

      ctx.font = largeLabels
        ? '700 12px "IBM Plex Mono", monospace'
        : '600 10.5px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      const labelY = pin.dy < 0 ? py - (largeLabels ? 16 : 14) : py + (largeLabels ? 22 : 20);
      if (theme.textHalo) {
        ctx.lineWidth = largeLabels ? 4.2 : 3.5;
        ctx.lineJoin = 'round';
        ctx.strokeStyle = theme.textHalo;
        ctx.strokeText(pin.label, px, labelY);
      }
      ctx.fillStyle = theme.pinLabel;
      ctx.fillText(pin.label, px, labelY);
      ctx.restore();
    }
  }
}

export function drawParticles(ctx, state) {
  const theme = getTheme(state);
  for (const p of state.particles) {
    const alpha = Math.max(0, p.life / p.maxLife);
    ctx.save();
    if (p.kind === 'spark') {
      ctx.strokeStyle = theme.isLight
        ? `rgba(217, 119, 6, ${alpha})`
        : `rgba(245, 158, 11, ${alpha})`;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 2.2, p.y - p.vy * 2.2);
      ctx.stroke();
    } else if (p.kind === 'smoke') {
      ctx.fillStyle = theme.isLight
        ? `rgba(71, 85, 105, ${alpha * 0.45})`
        : `rgba(139, 148, 158, ${alpha * 0.42})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (1.8 - alpha * 0.8), 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'wave') {
      ctx.strokeStyle = theme.isLight
        ? `rgba(180, 83, 9, ${alpha * 0.85})`
        : `rgba(245, 158, 11, ${alpha * 0.8})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size + (1 - alpha) * 44, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }
}
