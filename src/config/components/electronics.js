import { drawRoundRect } from './drawUtils.js';

export const ELECTRONICS_DEFS = {
  battery_9v: {
    type: 'battery_9v',
    name: '9V Battery',
    shortName: '9V Batt',
    category: 'electronics',
    w: 112,
    h: 122,
    defaultActive: true,
    pins: [
      { id: '+', label: '+', kind: 'pwr', dx: -26, dy: -61 },
      { id: '-', label: '-', kind: 'gnd', dx: 26, dy: -61 },
    ],
    draw(ctx, node) {
      // Terminals at top
      ctx.fillStyle = '#cbd5e1';
      drawRoundRect(ctx, -34, -62, 16, 12, 3);
      ctx.fill();
      drawRoundRect(ctx, 18, -62, 16, 12, 3);
      ctx.fill();

      // Battery body
      drawRoundRect(ctx, -44, -50, 88, 98, 10);
      ctx.fillStyle = '#0f172a';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = node.sim.overload ? '#ff2a55' : '#fbbf24';
      ctx.stroke();

      // Top copper band
      drawRoundRect(ctx, -42, -48, 84, 30, 8);
      ctx.fillStyle = '#d97706';
      ctx.fill();

      // Polarity & Voltage label
      ctx.fillStyle = '#fffbeb';
      ctx.font = 'bold 14px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('+', -26, -28);
      ctx.fillText('-', 26, -28);

      ctx.fillStyle = '#fbbf24';
      ctx.font = 'bold 20px Inter, sans-serif';
      ctx.fillText('9V', 0, 14);
      ctx.fillStyle = '#94a3b8';
      ctx.font = 'bold 10px Inter, sans-serif';
      ctx.fillText('ALKALINE', 0, 32);
    },
  },

  solar_panel: {
    type: 'solar_panel',
    name: 'Solar Panel',
    shortName: 'Solar',
    category: 'electronics',
    w: 132,
    h: 112,
    interactive: true,
    defaultActive: true,
    toggleLabel: (node) => (node.state.active ? 'Sun: high' : 'Shade: low'),
    pins: [
      { id: '+', label: '+', kind: 'pwr', dx: -34, dy: 56 },
      { id: '-', label: '-', kind: 'gnd', dx: 34, dy: 56 },
    ],
    draw(ctx, node) {
      const lit = node.state.active;
      drawRoundRect(ctx, -56, -46, 112, 92, 8);
      ctx.fillStyle = lit ? '#0c2d57' : '#0f172a';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = lit ? '#38bdf8' : '#475569';
      ctx.stroke();

      // PV Grid cells
      ctx.strokeStyle = lit ? 'rgba(56, 189, 248, 0.55)' : 'rgba(100, 116, 139, 0.35)';
      ctx.lineWidth = 1.5;
      for (let gx = -32; gx <= 32; gx += 22) {
        ctx.beginPath();
        ctx.moveTo(gx, -40);
        ctx.lineTo(gx, 40);
        ctx.stroke();
      }
      for (let gy = -20; gy <= 20; gy += 20) {
        ctx.beginPath();
        ctx.moveTo(-50, gy);
        ctx.lineTo(50, gy);
        ctx.stroke();
      }

      // Sun icon
      ctx.beginPath();
      ctx.arc(36, -28, 9, 0, Math.PI * 2);
      ctx.fillStyle = lit ? '#fbbf24' : '#475569';
      ctx.fill();
      if (lit) {
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.7)';
        ctx.lineWidth = 2;
        for (let i = 0; i < 6; i++) {
          const a = (i * Math.PI) / 3;
          ctx.beginPath();
          ctx.moveTo(36 + Math.cos(a) * 12, -28 + Math.sin(a) * 12);
          ctx.lineTo(36 + Math.cos(a) * 16, -28 + Math.sin(a) * 16);
          ctx.stroke();
        }
      }
    },
  },

  arduino_uno: {
    type: 'arduino_uno',
    name: 'Arduino Uno',
    shortName: 'Arduino',
    category: 'electronics',
    w: 150,
    h: 118,
    defaultActive: true,
    pins: [
      { id: 'VIN', label: 'VIN', kind: 'pwr', dx: -44, dy: -59 },
      { id: 'GND', label: 'GND', kind: 'gnd', dx: -44, dy: 59 },
      { id: 'D9_OUT', label: 'D9_OUT', kind: 'sig', dx: 44, dy: -59 },
      { id: 'A0_IN', label: 'A0_IN', kind: 'sig', dx: 44, dy: 59 },
    ],
    draw(ctx, node, time) {
      // PCB
      drawRoundRect(ctx, -66, -48, 132, 96, 8);
      ctx.fillStyle = '#0a4a5c';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = node.sim.powered ? '#00f0ff' : '#38bdf8';
      ctx.stroke();

      // USB port
      drawRoundRect(ctx, -74, -22, 18, 28, 3);
      ctx.fillStyle = '#94a3b8';
      ctx.fill();

      // ATmega chip
      drawRoundRect(ctx, -20, -14, 54, 24, 3);
      ctx.fillStyle = '#0f172a';
      ctx.fill();
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Pin headers
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(-56, -44, 112, 8);
      ctx.fillRect(-56, 36, 112, 8);

      // Status LED
      const on = node.sim.powered;
      ctx.beginPath();
      ctx.arc(-40, -14, 6, 0, Math.PI * 2);
      ctx.fillStyle = on ? '#10b981' : '#1e293b';
      ctx.fill();
      if (on) {
        const pulse = 0.65 + 0.35 * Math.sin(time * 0.006);
        ctx.beginPath();
        ctx.arc(-40, -14, 12, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(16, 185, 129, ${0.35 * pulse})`;
        ctx.fill();
      }

      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 11px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('UNO R3', 8, 2);
    },
  },

  raspberry_pi: {
    type: 'raspberry_pi',
    name: 'Raspberry Pi',
    shortName: 'RPi 4',
    category: 'electronics',
    w: 154,
    h: 118,
    defaultActive: true,
    pins: [
      { id: 'PWR', label: 'PWR', kind: 'pwr', dx: -44, dy: -59 },
      { id: 'GND', label: 'GND', kind: 'gnd', dx: -44, dy: 59 },
      { id: 'GPIO', label: 'GPIO', kind: 'sig', dx: 44, dy: -59 },
      { id: 'ETH', label: 'ETH', kind: 'eth', dx: 77, dy: 0 },
    ],
    draw(ctx, node, time) {
      // Green PCB
      drawRoundRect(ctx, -66, -48, 132, 96, 8);
      ctx.fillStyle = '#0b4f34';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = node.sim.powered ? '#10b981' : '#34d399';
      ctx.stroke();

      // SoC
      drawRoundRect(ctx, -18, -18, 34, 34, 4);
      ctx.fillStyle = '#cbd5e1';
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 8px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('BCM', -1, 2);

      // GPIO Strip
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(-54, -44, 108, 10);
      ctx.fillStyle = '#fbbf24';
      for (let x = -48; x <= 48; x += 10) {
        ctx.fillRect(x, -41, 4, 4);
      }

      // Ethernet Jack
      drawRoundRect(ctx, 46, -16, 22, 32, 3);
      ctx.fillStyle = '#94a3b8';
      ctx.fill();

      // Status LED
      const on = node.sim.powered;
      ctx.beginPath();
      ctx.arc(-44, 18, 6, 0, Math.PI * 2);
      ctx.fillStyle = on ? '#22c55e' : '#1e293b';
      ctx.fill();
      if (on) {
        const glow = 0.6 + 0.4 * Math.sin(time * 0.008);
        ctx.beginPath();
        ctx.arc(-44, 18, 13, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(34, 197, 94, ${0.4 * glow})`;
        ctx.fill();
      }
    },
  },

  and_gate: {
    type: 'and_gate',
    name: 'AND Gate',
    shortName: 'AND',
    category: 'electronics',
    w: 116,
    h: 88,
    defaultActive: true,
    pins: [
      { id: 'A', label: 'A', kind: 'sig', dx: -58, dy: -18 },
      { id: 'B', label: 'B', kind: 'sig', dx: -58, dy: 18 },
      { id: 'OUT', label: 'OUT', kind: 'sig', dx: 58, dy: 0 },
    ],
    draw(ctx, node) {
      const high = node.sim.signalHigh;
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-52, -18);
      ctx.lineTo(-28, -18);
      ctx.moveTo(-52, 18);
      ctx.lineTo(-28, 18);
      ctx.moveTo(30, 0);
      ctx.lineTo(52, 0);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(-30, -34);
      ctx.lineTo(2, -34);
      ctx.arc(2, 0, 34, -Math.PI / 2, Math.PI / 2);
      ctx.lineTo(-30, 34);
      ctx.closePath();
      ctx.fillStyle = '#171a1e';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = high ? '#38d9a9' : '#f472b6';
      ctx.stroke();

      ctx.fillStyle = high ? '#38d9a9' : '#eceef1';
      ctx.font = 'bold 13px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText('AND', -2, 5);
    },
  },

  or_gate: {
    type: 'or_gate',
    name: 'OR Gate',
    shortName: 'OR',
    category: 'electronics',
    w: 116,
    h: 88,
    defaultActive: true,
    pins: [
      { id: 'A', label: 'A', kind: 'sig', dx: -58, dy: -18 },
      { id: 'B', label: 'B', kind: 'sig', dx: -58, dy: 18 },
      { id: 'OUT', label: 'OUT', kind: 'sig', dx: 58, dy: 0 },
    ],
    draw(ctx, node) {
      const high = node.sim.signalHigh;
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-52, -18);
      ctx.lineTo(-26, -18);
      ctx.moveTo(-52, 18);
      ctx.lineTo(-26, 18);
      ctx.moveTo(34, 0);
      ctx.lineTo(52, 0);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(-34, -34);
      ctx.quadraticCurveTo(8, -34, 34, 0);
      ctx.quadraticCurveTo(8, 34, -34, 34);
      ctx.quadraticCurveTo(-18, 0, -34, -34);
      ctx.closePath();
      ctx.fillStyle = '#171a1e';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = high ? '#38d9a9' : '#f472b6';
      ctx.stroke();

      ctx.fillStyle = high ? '#38d9a9' : '#eceef1';
      ctx.font = 'bold 13px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText('OR', 0, 5);
    },
  },

  not_gate: {
    type: 'not_gate',
    name: 'NOT Gate',
    shortName: 'NOT',
    category: 'electronics',
    w: 116,
    h: 104,
    defaultActive: true,
    pins: [
      { id: 'VCC', label: 'VCC', kind: 'pwr', dx: 0, dy: -52 },
      { id: 'GND', label: 'GND', kind: 'gnd', dx: 0, dy: 52 },
      { id: 'IN', label: 'IN', kind: 'sig', dx: -58, dy: 0 },
      { id: 'OUT', label: 'OUT', kind: 'sig', dx: 58, dy: 0 },
    ],
    draw(ctx, node) {
      const high = node.sim.signalHigh;
      const powered = node.sim.powered;
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-52, 0);
      ctx.lineTo(-26, 0);
      ctx.moveTo(28, 0);
      ctx.lineTo(52, 0);
      ctx.moveTo(0, -46);
      ctx.lineTo(0, -20);
      ctx.moveTo(0, 20);
      ctx.lineTo(0, 46);
      ctx.stroke();

      // Inverter triangle
      ctx.beginPath();
      ctx.moveTo(-26, -28);
      ctx.lineTo(18, 0);
      ctx.lineTo(-26, 28);
      ctx.closePath();
      ctx.fillStyle = '#171a1e';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = node.sim.shorted
        ? '#ef4444'
        : high
        ? '#38d9a9'
        : powered
        ? '#f472b6'
        : '#64748b';
      ctx.stroke();

      // Inversion bubble
      ctx.beginPath();
      ctx.arc(24, 0, 6, 0, Math.PI * 2);
      ctx.fillStyle = '#171a1e';
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = high ? '#38d9a9' : '#eceef1';
      ctx.font = 'bold 11px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText('NOT', -9, 4);
    },
  },

  xor_gate: {
    type: 'xor_gate',
    name: 'XOR Gate',
    shortName: 'XOR',
    category: 'electronics',
    w: 116,
    h: 88,
    defaultActive: true,
    pins: [
      { id: 'A', label: 'A', kind: 'sig', dx: -58, dy: -18 },
      { id: 'B', label: 'B', kind: 'sig', dx: -58, dy: 18 },
      { id: 'OUT', label: 'OUT', kind: 'sig', dx: 58, dy: 0 },
    ],
    draw(ctx, node) {
      const high = node.sim.signalHigh;
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-52, -18);
      ctx.lineTo(-32, -18);
      ctx.moveTo(-52, 18);
      ctx.lineTo(-32, 18);
      ctx.moveTo(34, 0);
      ctx.lineTo(52, 0);
      ctx.stroke();

      // Extra input curve for XOR
      ctx.beginPath();
      ctx.moveTo(-36, -34);
      ctx.quadraticCurveTo(-20, 0, -36, 34);
      ctx.strokeStyle = high ? '#38d9a9' : '#f472b6';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(-26, -34);
      ctx.quadraticCurveTo(10, -34, 34, 0);
      ctx.quadraticCurveTo(10, 34, -26, 34);
      ctx.quadraticCurveTo(-11, 0, -26, -34);
      ctx.closePath();
      ctx.fillStyle = '#171a1e';
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = high ? '#38d9a9' : '#eceef1';
      ctx.font = 'bold 12px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText('XOR', 2, 4);
    },
  },

  npn_transistor: {
    type: 'npn_transistor',
    name: 'NPN Transistor',
    shortName: '2N2222',
    category: 'electronics',
    w: 112,
    h: 112,
    defaultActive: true,
    pins: [
      { id: 'C', label: 'C', kind: 'io', dx: 0, dy: -56 },
      { id: 'B', label: 'B', kind: 'sig', dx: -56, dy: 0 },
      { id: 'E', label: 'E', kind: 'io', dx: 0, dy: 56 },
    ],
    draw(ctx, node) {
      const active = node.sim.signalHigh;
      // Outer circular TO-92 schematic body
      ctx.beginPath();
      ctx.arc(4, 0, 38, 0, Math.PI * 2);
      ctx.fillStyle = '#171a1e';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = active ? '#38d9a9' : '#f472b6';
      ctx.stroke();

      // Base lead & bar
      ctx.strokeStyle = active ? '#38d9a9' : '#cbd5e1';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-50, 0);
      ctx.lineTo(-10, 0);
      ctx.stroke();

      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-10, -20);
      ctx.lineTo(-10, 20);
      ctx.stroke();

      // Collector & Emitter leads
      ctx.strokeStyle = active ? '#38d9a9' : '#cbd5e1';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-10, -10);
      ctx.lineTo(0, -24);
      ctx.lineTo(0, -50);
      ctx.moveTo(-10, 10);
      ctx.lineTo(0, 24);
      ctx.lineTo(0, 50);
      ctx.stroke();

      // Emitter outward arrow
      ctx.fillStyle = active ? '#38d9a9' : '#cbd5e1';
      ctx.beginPath();
      ctx.moveTo(0, 24);
      ctx.lineTo(-10, 20);
      ctx.lineTo(-3, 12);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#8b949e';
      ctx.font = '600 9px "IBM Plex Mono", monospace';
      ctx.textAlign = 'left';
      ctx.fillText('NPN', 10, 4);
    },
  },
};
