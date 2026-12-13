import { drawRoundRect } from './drawUtils.js';

export const PARTS_DEFS = {
  push_button: {
    type: 'push_button',
    name: 'Push Button',
    shortName: 'Button',
    category: 'components',
    w: 112,
    h: 102,
    interactive: true,
    defaultActive: false,
    toggleLabel: (node) => (node.state.active ? 'Closed' : 'Open'),
    pins: [
      { id: 'IN', label: 'IN', kind: 'io', dx: -56, dy: 0 },
      { id: 'OUT', label: 'OUT', kind: 'io', dx: 56, dy: 0 },
    ],
    draw(ctx, node) {
      const closed = node.state.active;
      drawRoundRect(ctx, -44, -40, 88, 80, 12);
      ctx.fillStyle = '#0f172a';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = closed ? '#10b981' : '#00f0ff';
      ctx.stroke();

      // Metallic bezel
      ctx.beginPath();
      ctx.arc(0, 0, 26, 0, Math.PI * 2);
      ctx.fillStyle = '#1e293b';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#64748b';
      ctx.stroke();

      // Button cap
      ctx.beginPath();
      ctx.arc(0, 0, closed ? 16 : 19, 0, Math.PI * 2);
      ctx.fillStyle = closed ? '#10b981' : '#ef4444';
      ctx.fill();

      if (closed) {
        ctx.beginPath();
        ctx.arc(0, 0, 24, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(16, 185, 129, 0.55)';
        ctx.lineWidth = 3;
        ctx.stroke();
      }
    },
  },

  pir_sensor: {
    type: 'pir_sensor',
    name: 'PIR Motion Sensor',
    shortName: 'PIR Sensor',
    category: 'components',
    w: 126,
    h: 112,
    interactive: true,
    defaultActive: false,
    toggleLabel: (node) => (node.state.active ? 'Motion' : 'Idle'),
    pins: [
      { id: 'VCC', label: 'VCC', kind: 'pwr', dx: -38, dy: 56 },
      { id: 'GND', label: 'GND', kind: 'gnd', dx: 0, dy: 56 },
      { id: 'SIG', label: 'SIG', kind: 'sig', dx: 38, dy: 56 },
    ],
    draw(ctx, node, time) {
      const triggered = node.state.active;
      drawRoundRect(ctx, -52, -46, 104, 90, 10);
      ctx.fillStyle = '#0c3b2e';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = triggered ? '#fbbf24' : '#00f0ff';
      ctx.stroke();

      // Fresnel dome
      ctx.beginPath();
      ctx.arc(0, -4, 28, 0, Math.PI * 2);
      ctx.fillStyle = triggered ? '#fef08a' : '#e2e8f0';
      ctx.fill();
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Facets
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.25)';
      ctx.beginPath();
      ctx.moveTo(-26, -4);
      ctx.lineTo(26, -4);
      ctx.moveTo(0, -30);
      ctx.lineTo(0, 22);
      ctx.stroke();

      if (triggered) {
        const wave = ((time * 0.004) % 1) * 16;
        ctx.beginPath();
        ctx.arc(0, -4, 30 + wave, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(251, 191, 36, ${1 - wave / 16})`;
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }
    },
  },

  temp_sensor: {
    type: 'temp_sensor',
    name: 'Temp Sensor',
    shortName: 'Temp',
    category: 'components',
    w: 120,
    h: 112,
    interactive: true,
    defaultActive: false,
    toggleLabel: (node) => (node.state.active ? '38°C hot' : '22°C norm'),
    pins: [
      { id: 'VCC', label: 'VCC', kind: 'pwr', dx: -36, dy: 56 },
      { id: 'GND', label: 'GND', kind: 'gnd', dx: 0, dy: 56 },
      { id: 'SIG', label: 'SIG', kind: 'sig', dx: 36, dy: 56 },
    ],
    draw(ctx, node) {
      const hot = node.state.active;
      drawRoundRect(ctx, -48, -46, 96, 90, 10);
      ctx.fillStyle = '#0f172a';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = hot ? '#f97316' : '#00f0ff';
      ctx.stroke();

      // Thermometer tube
      drawRoundRect(ctx, -7, -34, 14, 44, 7);
      ctx.fillStyle = '#1e293b';
      ctx.fill();
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Bulb & level
      ctx.beginPath();
      ctx.arc(0, 18, 12, 0, Math.PI * 2);
      ctx.fillStyle = hot ? '#ef4444' : '#38bdf8';
      ctx.fill();

      ctx.fillStyle = hot ? '#ef4444' : '#38bdf8';
      ctx.fillRect(-3.5, hot ? -26 : -2, 7, hot ? 42 : 18);
    },
  },

  resistor_220: {
    type: 'resistor_220',
    name: 'Resistor (220Ω)',
    shortName: '220Ω Res',
    category: 'components',
    w: 132,
    h: 82,
    defaultActive: true,
    pins: [
      { id: 'A', label: 'A', kind: 'io', dx: -66, dy: 0 },
      { id: 'B', label: 'B', kind: 'io', dx: 66, dy: 0 },
    ],
    draw(ctx, node) {
      // Leads
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-58, 0);
      ctx.lineTo(58, 0);
      ctx.stroke();

      // Ceramic body
      drawRoundRect(ctx, -38, -18, 76, 36, 12);
      ctx.fillStyle = '#d6b48c';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = node.sim.powered ? '#10b981' : '#78350f';
      ctx.stroke();

      // Color bands: Red Red Brown Gold
      const bands = [
        { x: -24, color: '#dc2626' },
        { x: -10, color: '#dc2626' },
        { x: 4, color: '#78350f' },
        { x: 20, color: '#eab308' },
      ];
      for (const b of bands) {
        ctx.fillStyle = b.color;
        ctx.fillRect(b.x, -17, 7, 34);
      }
    },
  },

  led_bulb: {
    type: 'led_bulb',
    name: 'LED Bulb',
    shortName: 'LED',
    category: 'components',
    w: 112,
    h: 118,
    defaultActive: true,
    pins: [
      { id: '+', label: '+', kind: 'pwr', dx: -24, dy: 59 },
      { id: '-', label: '-', kind: 'gnd', dx: 24, dy: 59 },
    ],
    draw(ctx, node, time) {
      const lit = node.sim.powered && !node.sim.shorted;
      const shorted = node.sim.shorted;
      const stress = node.sim.stress || 0;
      const blown = shorted && stress >= 1;
      const isReverse = node.sim.faultType === 'reverse_polarity';

      if (lit) {
        const pulse = 0.85 + 0.15 * Math.sin(time * 0.008);
        const grad = ctx.createRadialGradient(0, -14, 6, 0, -14, 62 * pulse);
        grad.addColorStop(0, 'rgba(16, 185, 129, 0.95)');
        grad.addColorStop(0.45, 'rgba(16, 185, 129, 0.42)');
        grad.addColorStop(1, 'rgba(16, 185, 129, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, -14, 62 * pulse, 0, Math.PI * 2);
        ctx.fill();
      } else if (shorted) {
        const flicker = 0.75 + 0.25 * Math.sin(time * (0.015 + stress * 0.02));
        const haloR = (36 + stress * 24) * flicker;
        const grad = ctx.createRadialGradient(0, -14, 4, 0, -14, haloR);
        if (stress < 0.45) {
          grad.addColorStop(0, isReverse ? 'rgba(245, 158, 11, 0.45)' : 'rgba(255, 245, 200, 0.9)');
          grad.addColorStop(0.55, 'rgba(245, 158, 11, 0.28)');
          grad.addColorStop(1, 'rgba(245, 158, 11, 0)');
        } else {
          grad.addColorStop(0, 'rgba(239, 68, 68, 0.78)');
          grad.addColorStop(0.55, 'rgba(245, 158, 11, 0.26)');
          grad.addColorStop(1, 'rgba(239, 68, 68, 0)');
        }
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, -14, haloR, 0, Math.PI * 2);
        ctx.fill();
      }

      // Leads
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-24, 18);
      ctx.lineTo(-24, 50);
      ctx.moveTo(24, 18);
      ctx.lineTo(24, 50);
      ctx.stroke();

      // Dome (Phase 1: overdriven white-amber -> Phase 2: hot crimson -> Phase 3: charred blown)
      ctx.beginPath();
      ctx.arc(0, -14, 26, Math.PI, 0);
      ctx.lineTo(26, 16);
      ctx.lineTo(-26, 16);
      ctx.closePath();
      let domeFill = '#1e293b';
      let domeStroke = '#64748b';
      if (lit) {
        domeFill = '#34d399';
        domeStroke = '#a7f3d0';
      } else if (shorted) {
        if (blown) {
          domeFill = '#2a0b10';
          domeStroke = '#ef4444';
        } else if (stress >= 0.45) {
          domeFill = '#991b1b';
          domeStroke = '#fca5a5';
        } else {
          domeFill = isReverse ? '#78350f' : '#fef08a';
          domeStroke = '#f59e0b';
        }
      }
      ctx.fillStyle = domeFill;
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = domeStroke;
      ctx.stroke();

      // Overheating filament (phase 2) & shattered glass cracks (phase 3)
      if (shorted && stress >= 0.45) {
        const coreGlow = 0.65 + 0.35 * Math.sin(time * 0.032);
        ctx.beginPath();
        ctx.arc(0, -8, blown ? 9 : 6, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(245, 158, 11, ${0.85 * coreGlow})`;
        ctx.fill();

        if (blown) {
          ctx.strokeStyle = '#fecaca';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(-14, -26);
          ctx.lineTo(-4, -14);
          ctx.lineTo(-9, -2);
          ctx.lineTo(4, 10);
          ctx.moveTo(15, -22);
          ctx.lineTo(6, -10);
          ctx.lineTo(13, 4);
          ctx.stroke();
        }
      }

      // Rim
      drawRoundRect(ctx, -30, 14, 60, 10, 4);
      ctx.fillStyle = '#334155';
      ctx.fill();
    },
  },

  dc_motor: {
    type: 'dc_motor',
    name: 'DC Motor / Fan',
    shortName: 'Fan Motor',
    category: 'components',
    w: 126,
    h: 124,
    defaultActive: true,
    pins: [
      { id: '+', label: '+', kind: 'pwr', dx: -28, dy: 62 },
      { id: '-', label: '-', kind: 'gnd', dx: 28, dy: 62 },
    ],
    draw(ctx, node) {
      const overspeed = node.sim.faultType === 'overvoltage' && !node.sim.blown;
      const burned = node.sim.faultType === 'overvoltage' && node.sim.blown;
      const spinning = node.sim.powered || overspeed;

      // Shroud
      ctx.beginPath();
      ctx.arc(0, -6, 46, 0, Math.PI * 2);
      ctx.fillStyle = '#0f172a';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = burned ? '#ef4444' : overspeed ? '#f59e0b' : spinning ? '#10b981' : '#475569';
      ctx.stroke();

      // Motion blur ring when spinning
      if (spinning) {
        ctx.beginPath();
        ctx.arc(0, -6, 36, 0, Math.PI * 2);
        ctx.strokeStyle = overspeed ? 'rgba(245, 158, 11, 0.38)' : 'rgba(56, 217, 169, 0.25)';
        ctx.lineWidth = overspeed ? 12 : 10;
        ctx.stroke();
      }

      // Fan blades
      ctx.save();
      ctx.translate(0, -6);
      ctx.rotate(node.sim.fanAngle || 0);
      for (let i = 0; i < 4; i++) {
        ctx.rotate(Math.PI / 2);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(18, -14, 34, -4);
        ctx.quadraticCurveTo(22, 12, 0, 0);
        ctx.fillStyle = burned ? '#7f1d1d' : overspeed ? '#f59e0b' : spinning ? '#38bdf8' : '#64748b';
        ctx.fill();
      }
      ctx.restore();

      // Hub
      ctx.beginPath();
      ctx.arc(0, -6, 10, 0, Math.PI * 2);
      ctx.fillStyle = '#e2e8f0';
      ctx.fill();
    },
  },

  piezo_buzzer: {
    type: 'piezo_buzzer',
    name: 'Piezo Buzzer',
    shortName: 'Buzzer',
    category: 'components',
    w: 116,
    h: 116,
    defaultActive: true,
    pins: [
      { id: '+', label: '+', kind: 'pwr', dx: -26, dy: 58 },
      { id: '-', label: '-', kind: 'gnd', dx: 26, dy: 58 },
    ],
    draw(ctx, node, time) {
      const active = node.sim.powered;
      ctx.beginPath();
      ctx.arc(0, -4, 38, 0, Math.PI * 2);
      ctx.fillStyle = '#0f172a';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = active ? '#fbbf24' : '#64748b';
      ctx.stroke();

      // Inner piezo disc
      ctx.beginPath();
      ctx.arc(0, -4, 22, 0, Math.PI * 2);
      ctx.fillStyle = '#1e293b';
      ctx.fill();

      // Sound hole
      ctx.beginPath();
      ctx.arc(0, -4, 8, 0, Math.PI * 2);
      ctx.fillStyle = active ? '#fbbf24' : '#475569';
      ctx.fill();

      if (active) {
        const ring = ((time * 0.005) % 1) * 18;
        ctx.beginPath();
        ctx.arc(0, -4, 38 + ring, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(251, 191, 36, ${1 - ring / 18})`;
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }
    },
  },
};
