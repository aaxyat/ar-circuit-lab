export const CATEGORIES = {
  electronics: { label: 'Electronics', color: '#f59e0b' },
  components: { label: 'Components', color: '#38d9a9' },
  networking: { label: 'Networking', color: '#60a5fa' },
};

function drawRoundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

export const COMPONENT_DEFS = {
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
      ctx.strokeStyle = '#cbd5e1';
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
      ctx.strokeStyle = '#cbd5e1';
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

  wifi_router: {
    type: 'wifi_router',
    name: 'Wi-Fi Router',
    shortName: 'Router',
    category: 'networking',
    w: 152,
    h: 114,
    defaultActive: true,
    pins: [
      { id: 'WAN', label: 'WAN', kind: 'eth', dx: -44, dy: 57 },
      { id: 'LAN1', label: 'LAN1', kind: 'eth', dx: 0, dy: 57 },
      { id: 'LAN2', label: 'LAN2', kind: 'eth', dx: 44, dy: 57 },
    ],
    draw(ctx, node, time) {
      // Antennas
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-42, -16);
      ctx.lineTo(-50, -50);
      ctx.moveTo(42, -16);
      ctx.lineTo(50, -50);
      ctx.stroke();

      // Router chassis
      drawRoundRect(ctx, -64, -18, 128, 56, 10);
      ctx.fillStyle = '#0f172a';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = node.sim.broadcastStorm
        ? '#ff2a55'
        : node.sim.networkLinked
        ? '#a855f7'
        : '#64748b';
      ctx.stroke();

      // Status LEDs
      const linked = node.sim.networkLinked;
      for (let i = 0; i < 4; i++) {
        const blink = linked && ((Math.floor(time / 220) + i) % 2 === 0);
        ctx.beginPath();
        ctx.arc(-36 + i * 24, 6, 4.5, 0, Math.PI * 2);
        ctx.fillStyle = node.sim.broadcastStorm
          ? '#ff2a55'
          : blink
          ? '#00f0ff'
          : '#334155';
        ctx.fill();
      }

      // Wi-Fi arc
      ctx.strokeStyle = linked ? '#a855f7' : '#475569';
      ctx.lineWidth = 2;
      for (let r = 8; r <= 18; r += 5) {
        ctx.beginPath();
        ctx.arc(0, -24, r, Math.PI * 1.2, Math.PI * 1.8);
        ctx.stroke();
      }
    },
  },

  network_switch: {
    type: 'network_switch',
    name: 'Network Switch',
    shortName: 'Switch',
    category: 'networking',
    w: 170,
    h: 102,
    defaultActive: true,
    pins: [
      { id: 'P1', label: 'P1', kind: 'eth', dx: -54, dy: 51 },
      { id: 'P2', label: 'P2', kind: 'eth', dx: -18, dy: 51 },
      { id: 'P3', label: 'P3', kind: 'eth', dx: 18, dy: 51 },
      { id: 'P4', label: 'P4', kind: 'eth', dx: 54, dy: 51 },
    ],
    draw(ctx, node, time) {
      drawRoundRect(ctx, -74, -36, 148, 70, 8);
      ctx.fillStyle = '#0f172a';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = node.sim.broadcastStorm
        ? '#ff2a55'
        : node.sim.networkLinked
        ? '#a855f7'
        : '#64748b';
      ctx.stroke();

      // 4 RJ45 Ports
      for (let i = 0; i < 4; i++) {
        const px = -56 + i * 32;
        drawRoundRect(ctx, px, -8, 20, 20, 3);
        ctx.fillStyle = '#1e293b';
        ctx.fill();
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // Port activity LED
        const active = node.sim.networkLinked && ((Math.floor(time / 160) + i) % 3 !== 0);
        ctx.beginPath();
        ctx.arc(px + 10, -18, 3.5, 0, Math.PI * 2);
        ctx.fillStyle = node.sim.broadcastStorm
          ? '#ff2a55'
          : active
          ? '#10b981'
          : '#334155';
        ctx.fill();
      }
    },
  },

  desktop_pc: {
    type: 'desktop_pc',
    name: 'Desktop PC',
    shortName: 'Desktop PC',
    category: 'networking',
    w: 126,
    h: 112,
    defaultActive: true,
    pins: [{ id: 'ETH', label: 'ETH', kind: 'eth', dx: 0, dy: 56 }],
    draw(ctx, node) {
      const linked = node.sim.networkLinked;
      // Monitor
      drawRoundRect(ctx, -48, -44, 96, 64, 8);
      ctx.fillStyle = '#0f172a';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = node.sim.broadcastStorm
        ? '#ff2a55'
        : linked
        ? '#00f0ff'
        : '#64748b';
      ctx.stroke();

      // Screen
      drawRoundRect(ctx, -40, -36, 80, 48, 4);
      ctx.fillStyle = linked ? '#0c2d48' : '#1e293b';
      ctx.fill();

      // Terminal lines
      ctx.fillStyle = linked ? '#38bdf8' : '#475569';
      ctx.fillRect(-32, -26, 38, 4);
      ctx.fillRect(-32, -16, 54, 4);
      ctx.fillRect(-32, -6, 28, 4);

      // Stand
      ctx.fillStyle = '#64748b';
      ctx.fillRect(-8, 20, 16, 12);
      ctx.fillRect(-24, 32, 48, 6);
    },
  },

  cloud_server: {
    type: 'cloud_server',
    name: 'Cloud Server',
    shortName: 'Server',
    category: 'networking',
    w: 132,
    h: 122,
    defaultActive: true,
    pins: [{ id: 'ETH', label: 'ETH', kind: 'eth', dx: 0, dy: 61 }],
    draw(ctx, node, time) {
      const linked = node.sim.networkLinked;
      // Rack cabinet
      drawRoundRect(ctx, -44, -48, 88, 96, 8);
      ctx.fillStyle = '#0f172a';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = node.sim.broadcastStorm
        ? '#ff2a55'
        : linked
        ? '#a855f7'
        : '#64748b';
      ctx.stroke();

      // 3 Server blades
      for (let i = 0; i < 3; i++) {
        const y = -36 + i * 28;
        drawRoundRect(ctx, -34, y, 68, 20, 4);
        ctx.fillStyle = '#1e293b';
        ctx.fill();

        const pulse = linked && ((Math.floor(time / 240) + i) % 2 === 0);
        ctx.beginPath();
        ctx.arc(-22, y + 10, 3.5, 0, Math.PI * 2);
        ctx.fillStyle = node.sim.broadcastStorm
          ? '#ff2a55'
          : pulse
          ? '#10b981'
          : '#475569';
        ctx.fill();

        ctx.fillStyle = '#475569';
        ctx.fillRect(-8, y + 8, 34, 4);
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

export const COMPONENT_LIST = Object.values(COMPONENT_DEFS);

export const PRESETS = {
  'smart-fan': {
    name: '1. Smart Fan Circuit',
    tip: 'Toggle Temp Sensor between 38°C hot and 22°C norm to control the fan via Arduino.',
    nodes: [
      { type: 'battery_9v', nx: 0.14, ny: 0.62 },
      { type: 'temp_sensor', nx: 0.24, ny: 0.25, state: { active: true } },
      { type: 'arduino_uno', nx: 0.54, ny: 0.42 },
      { type: 'dc_motor', nx: 0.84, ny: 0.44 },
    ],
    wires: [
      { from: 0, fromPin: '+', to: 2, toPin: 'VIN' },
      { from: 0, fromPin: '-', to: 2, toPin: 'GND' },
      { from: 0, fromPin: '+', to: 1, toPin: 'VCC' },
      { from: 0, fromPin: '-', to: 1, toPin: 'GND' },
      { from: 1, fromPin: 'SIG', to: 2, toPin: 'A0_IN' },
      { from: 2, fromPin: 'D9_OUT', to: 3, toPin: '+' },
      { from: 0, fromPin: '-', to: 3, toPin: '-' },
    ],
  },
  'protected-led': {
    name: '2. Protected LED',
    tip: 'Pinch or click the Push Button to switch the LED on and off safely through the 220Ω resistor.',
    nodes: [
      { type: 'battery_9v', nx: 0.16, ny: 0.52 },
      { type: 'push_button', nx: 0.40, ny: 0.30, state: { active: true } },
      { type: 'resistor_220', nx: 0.64, ny: 0.30 },
      { type: 'led_bulb', nx: 0.84, ny: 0.54 },
    ],
    wires: [
      { from: 0, fromPin: '+', to: 1, toPin: 'IN' },
      { from: 1, fromPin: 'OUT', to: 2, toPin: 'A' },
      { from: 2, fromPin: 'B', to: 3, toPin: '+' },
      { from: 3, fromPin: '-', to: 0, toPin: '-' },
    ],
  },
  'mini-lan': {
    name: '3. Mini Office LAN',
    tip: 'Watch bidirectional packets travel between Cloud Server, Router, Switch, Desktop PC, and Raspberry Pi.',
    nodes: [
      { type: 'cloud_server', nx: 0.16, ny: 0.28 },
      { type: 'wifi_router', nx: 0.45, ny: 0.28 },
      { type: 'network_switch', nx: 0.45, ny: 0.66 },
      { type: 'desktop_pc', nx: 0.78, ny: 0.70 },
      { type: 'raspberry_pi', nx: 0.80, ny: 0.30 },
      { type: 'battery_9v', nx: 0.16, ny: 0.72 },
    ],
    wires: [
      { from: 0, fromPin: 'ETH', to: 1, toPin: 'WAN' },
      { from: 1, fromPin: 'LAN1', to: 2, toPin: 'P1' },
      { from: 2, fromPin: 'P2', to: 3, toPin: 'ETH' },
      { from: 2, fromPin: 'P3', to: 4, toPin: 'ETH' },
      { from: 5, fromPin: '+', to: 4, toPin: 'PWR' },
      { from: 5, fromPin: '-', to: 4, toPin: 'GND' },
    ],
  },
  'motion-alarm': {
    name: '4. Motion-Triggered Alarm',
    tip: 'Wave an open palm (or hover/click) over the PIR Motion Sensor to sound the Piezo Buzzer.',
    nodes: [
      { type: 'battery_9v', nx: 0.14, ny: 0.62 },
      { type: 'pir_sensor', nx: 0.26, ny: 0.24, state: { active: false } },
      { type: 'arduino_uno', nx: 0.56, ny: 0.42 },
      { type: 'piezo_buzzer', nx: 0.84, ny: 0.44 },
    ],
    wires: [
      { from: 0, fromPin: '+', to: 2, toPin: 'VIN' },
      { from: 0, fromPin: '-', to: 2, toPin: 'GND' },
      { from: 0, fromPin: '+', to: 1, toPin: 'VCC' },
      { from: 0, fromPin: '-', to: 1, toPin: 'GND' },
      { from: 1, fromPin: 'SIG', to: 2, toPin: 'A0_IN' },
      { from: 2, fromPin: 'D9_OUT', to: 3, toPin: '+' },
      { from: 0, fromPin: '-', to: 3, toPin: '-' },
    ],
  },
  'solar-fan': {
    name: '5. Solar-Powered Fan',
    tip: 'Toggle the Solar Panel between Sun and Shade or flip the Push Button to control the fan.',
    nodes: [
      { type: 'solar_panel', nx: 0.18, ny: 0.48, state: { active: true } },
      { type: 'push_button', nx: 0.50, ny: 0.28, state: { active: true } },
      { type: 'dc_motor', nx: 0.80, ny: 0.48 },
    ],
    wires: [
      { from: 0, fromPin: '+', to: 1, toPin: 'IN' },
      { from: 1, fromPin: 'OUT', to: 2, toPin: '+' },
      { from: 2, fromPin: '-', to: 0, toPin: '-' },
    ],
  },
  'pi-iot': {
    name: '6. Smart Pi IoT Station',
    tip: 'Raspberry Pi powers its GPIO status LED while streaming telemetry through the Router to Cloud Server.',
    nodes: [
      { type: 'battery_9v', nx: 0.14, ny: 0.66 },
      { type: 'raspberry_pi', nx: 0.34, ny: 0.36 },
      { type: 'led_bulb', nx: 0.54, ny: 0.68 },
      { type: 'wifi_router', nx: 0.68, ny: 0.30 },
      { type: 'cloud_server', nx: 0.88, ny: 0.52 },
    ],
    wires: [
      { from: 0, fromPin: '+', to: 1, toPin: 'PWR' },
      { from: 0, fromPin: '-', to: 1, toPin: 'GND' },
      { from: 1, fromPin: 'GPIO', to: 2, toPin: '+' },
      { from: 2, fromPin: '-', to: 0, toPin: '-' },
      { from: 1, fromPin: 'ETH', to: 3, toPin: 'LAN1' },
      { from: 3, fromPin: 'WAN', to: 4, toPin: 'ETH' },
    ],
  },
  'and-lock': {
    name: '7. Two-Key AND Lock',
    tip: 'Both Push Buttons must be Closed (ON) for the AND Gate to output 1 and light the LED.',
    nodes: [
      { type: 'battery_9v', nx: 0.14, ny: 0.52 },
      { type: 'push_button', nx: 0.36, ny: 0.30, state: { active: true } },
      { type: 'push_button', nx: 0.36, ny: 0.72, state: { active: false } },
      { type: 'and_gate', nx: 0.62, ny: 0.50 },
      { type: 'led_bulb', nx: 0.86, ny: 0.50 },
    ],
    wires: [
      { from: 0, fromPin: '+', to: 1, toPin: 'IN' },
      { from: 0, fromPin: '+', to: 2, toPin: 'IN' },
      { from: 1, fromPin: 'OUT', to: 3, toPin: 'A' },
      { from: 2, fromPin: 'OUT', to: 3, toPin: 'B' },
      { from: 3, fromPin: 'OUT', to: 4, toPin: '+' },
      { from: 4, fromPin: '-', to: 0, toPin: '-' },
    ],
  },
  'transistor-switch': {
    name: '8. Transistor Fan Switch',
    tip: 'Toggle the Push Button to switch the NPN Transistor Base and drive the higher-current DC Fan.',
    nodes: [
      { type: 'battery_9v', nx: 0.14, ny: 0.52 },
      { type: 'push_button', nx: 0.38, ny: 0.72, state: { active: true } },
      { type: 'dc_motor', nx: 0.66, ny: 0.28 },
      { type: 'npn_transistor', nx: 0.66, ny: 0.70 },
    ],
    wires: [
      { from: 0, fromPin: '+', to: 2, toPin: '+' },
      { from: 2, fromPin: '-', to: 3, toPin: 'C' },
      { from: 3, fromPin: 'E', to: 0, toPin: '-' },
      { from: 0, fromPin: '+', to: 1, toPin: 'IN' },
      { from: 1, fromPin: 'OUT', to: 3, toPin: 'B' },
    ],
  },
  'blown-led': {
    name: '9. Blown LED (No Resistor)',
    tip: 'Watch the LED overheat over 3s. Delete the direct + wire and route through the 220Ω resistor to save it.',
    nodes: [
      { type: 'battery_9v', nx: 0.22, ny: 0.52 },
      { type: 'led_bulb', nx: 0.66, ny: 0.52 },
      { type: 'resistor_220', nx: 0.44, ny: 0.22 },
    ],
    wires: [
      { from: 0, fromPin: '+', to: 1, toPin: '+' },
      { from: 1, fromPin: '-', to: 0, toPin: '-' },
    ],
  },
  'battery-short': {
    name: '10. Battery Short Overload',
    tip: 'Click or pinch the Push Button before 100% to break the direct + to - short and cool the battery down.',
    nodes: [
      { type: 'battery_9v', nx: 0.28, ny: 0.52 },
      { type: 'push_button', nx: 0.64, ny: 0.52, state: { active: true } },
    ],
    wires: [
      { from: 0, fromPin: '+', to: 1, toPin: 'IN' },
      { from: 1, fromPin: 'OUT', to: 0, toPin: '-' },
    ],
  },
  'broadcast-storm': {
    name: '11. Network Broadcast Storm',
    tip: 'Pinch the midpoint of the P3–P4 loop cable on the Switch to clear the storm and restore Link up.',
    nodes: [
      { type: 'wifi_router', nx: 0.22, ny: 0.34 },
      { type: 'network_switch', nx: 0.54, ny: 0.56 },
      { type: 'desktop_pc', nx: 0.84, ny: 0.34 },
    ],
    wires: [
      { from: 0, fromPin: 'LAN1', to: 1, toPin: 'P1' },
      { from: 1, fromPin: 'P2', to: 2, toPin: 'ETH' },
      { from: 1, fromPin: 'P3', to: 1, toPin: 'P4' },
    ],
  },
  'reverse-led': {
    name: '12. Reverse Polarity LED',
    tip: 'Battery + is wired to LED -. Delete the swapped wires and connect + to + (through the 220Ω resistor).',
    nodes: [
      { type: 'battery_9v', nx: 0.22, ny: 0.54 },
      { type: 'led_bulb', nx: 0.66, ny: 0.54 },
      { type: 'resistor_220', nx: 0.44, ny: 0.22 },
    ],
    wires: [
      { from: 0, fromPin: '+', to: 1, toPin: '-' },
      { from: 0, fromPin: '-', to: 1, toPin: '+' },
    ],
  },
  'motor-overload': {
    name: '13. Motor Overvoltage (18V)',
    tip: 'Two sources overdrive the fan! Toggle the Solar Panel to Shade before 100% to rescue the motor.',
    nodes: [
      { type: 'battery_9v', nx: 0.20, ny: 0.30 },
      { type: 'solar_panel', nx: 0.20, ny: 0.72, state: { active: true } },
      { type: 'dc_motor', nx: 0.72, ny: 0.50 },
    ],
    wires: [
      { from: 0, fromPin: '+', to: 2, toPin: '+' },
      { from: 1, fromPin: '+', to: 2, toPin: '+' },
      { from: 0, fromPin: '-', to: 2, toPin: '-' },
      { from: 1, fromPin: '-', to: 2, toPin: '-' },
    ],
  },
  'router-switch-loop': {
    name: '14. Dual-Link LAN Loop',
    tip: 'Router LAN1 & LAN2 both plug into the Switch. Delete one redundant wire to stop the broadcast storm.',
    nodes: [
      { type: 'cloud_server', nx: 0.14, ny: 0.32 },
      { type: 'wifi_router', nx: 0.42, ny: 0.32 },
      { type: 'network_switch', nx: 0.46, ny: 0.68 },
      { type: 'desktop_pc', nx: 0.80, ny: 0.50 },
    ],
    wires: [
      { from: 0, fromPin: 'ETH', to: 1, toPin: 'WAN' },
      { from: 1, fromPin: 'LAN1', to: 2, toPin: 'P1' },
      { from: 1, fromPin: 'LAN2', to: 2, toPin: 'P2' },
      { from: 2, fromPin: 'P3', to: 3, toPin: 'ETH' },
    ],
  },
};
