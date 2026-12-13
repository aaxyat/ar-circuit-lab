import { drawRoundRect } from './drawUtils.js';

export const NETWORKING_DEFS = {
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
};
