import * as THREE from 'three';
import {
  addHeaderStrip,
  addMesh,
  addRJ45Port,
  createCanvasTexture,
  makeGlass,
  makeMat,
  makeMetal,
  makeRoundedBoxGeo,
  tagCore,
  tagLive,
  tagShell,
} from './materials.js';

export function buildBattery9V() {
  const group = new THREE.Group();
  const labelTex = createCanvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#d97706';
    ctx.fillRect(0, 0, w, 175);
    ctx.fillStyle = '#fef3c7';
    ctx.font = '700 84px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('9V', w * 0.5, 315);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 34px monospace';
    ctx.fillText('ALKALINE', w * 0.5, 378);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 48px sans-serif';
    ctx.fillText('+        -', w * 0.5, 112);
  });

  const jacketMat = makeMat({
    color: 0xffffff,
    map: labelTex || undefined,
    roughness: 0.34,
    metalness: 0.55,
  });
  if (!labelTex) jacketMat.color.setHex(0x1e293b);
  const darkCapMat = makeMat({ color: 0x111827, roughness: 0.7, metalness: 0.15 });
  const silver = makeMetal(0xe2e8f0, 0.18, 0.94);

  const shell = tagShell(addMesh(group, makeRoundedBoxGeo(1.06, 1.48, 0.62, 0.06), jacketMat, [0, -0.08, 0]));
  shell.visible = true;
  tagShell(addMesh(group, makeRoundedBoxGeo(1.02, 0.08, 0.58, 0.03), darkCapMat, [0, 0.68, 0]));

  // Top + stud & - fluted socket
  const posPin = addMesh(group, new THREE.CylinderGeometry(0.115, 0.115, 0.18, 24), silver, [-0.25, 0.78, 0]);
  addMesh(group, new THREE.TorusGeometry(0.115, 0.022, 12, 24), silver, [-0.25, 0.86, 0], [Math.PI / 2, 0, 0]);
  const negPin = addMesh(group, new THREE.CylinderGeometry(0.14, 0.13, 0.18, 6), silver, [0.25, 0.78, 0]);
  posPin.userData.xrayShell = false;
  negPin.userData.xrayShell = false;

  // 6 internal cylindrical alkaline cells revealed in X-Ray mode
  const cellMat = makeMat({ color: 0x38d9a9, emissive: 0x0d9488, emissiveIntensity: 0.45, roughness: 0.3, metalness: 0.6 });
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 3; col++) {
      const c = addMesh(
        group,
        new THREE.CylinderGeometry(0.115, 0.115, 1.16, 16),
        cellMat,
        [(col - 1) * 0.28, -0.1, (row - 0.5) * 0.25]
      );
      tagCore(c);
    }
  }

  return {
    group,
    animatedParts: [],
    calloutAnchors: [
      [-0.25, 0.86, 0],
      [0.25, 0.86, 0],
      [0, -0.08, 0.15],
      [0.52, -0.2, 0.28],
    ],
  };
}

export function buildSolarPanel() {
  const group = new THREE.Group();
  const cellTex = createCanvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#07142b';
    ctx.fillRect(0, 0, w, h);
    const cols = 6;
    const rows = 4;
    const cw = (w - 36) / cols;
    const ch = (h - 36) / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = 18 + c * cw + 3;
        const y = 18 + r * ch + 3;
        ctx.fillStyle = '#0c234a';
        ctx.fillRect(x, y, cw - 6, ch - 6);
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(x + (cw - 6) * 0.33, y);
        ctx.lineTo(x + (cw - 6) * 0.33, y + ch - 6);
        ctx.moveTo(x + (cw - 6) * 0.66, y);
        ctx.lineTo(x + (cw - 6) * 0.66, y + ch - 6);
        ctx.stroke();
      }
    }
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 3;
    for (let c = 1; c < cols; c++) {
      const gx = 18 + c * cw;
      ctx.beginPath();
      ctx.moveTo(gx, 14);
      ctx.lineTo(gx, h - 14);
      ctx.stroke();
    }
  });

  const frameMat = makeMetal(0xb8c4d4, 0.28, 0.85);
  const waferMat = makeMat({
    color: 0xffffff,
    map: cellTex || undefined,
    roughness: 0.18,
    metalness: 0.35,
  });
  if (!cellTex) waferMat.color.setHex(0x0b254a);

  // Tilted hero frame
  const panel = new THREE.Group();
  panel.rotation.x = -0.35;
  group.add(panel);

  tagShell(addMesh(panel, new THREE.BoxGeometry(2.05, 0.08, 1.42), frameMat, [0, 0, 0]));
  const wafer = addMesh(panel, new THREE.BoxGeometry(1.9, 0.04, 1.28), waferMat, [0, 0.025, 0]);
  tagCore(wafer);
  tagShell(addMesh(panel, new THREE.BoxGeometry(1.92, 0.015, 1.3), makeGlass(0x38bdf8, 0.22), [0, 0.055, 0]));

  // Rear junction box & cables
  const jbox = addMesh(panel, new THREE.BoxGeometry(0.42, 0.12, 0.32), makeMat({ color: 0x0f172a, roughness: 0.7 }), [0, -0.09, -0.25]);
  tagCore(jbox);
  addMesh(panel, new THREE.CylinderGeometry(0.022, 0.022, 0.38, 12), makeMat({ color: 0xef4444 }), [-0.14, -0.1, -0.52], [Math.PI / 2, 0, 0]);
  addMesh(panel, new THREE.CylinderGeometry(0.022, 0.022, 0.38, 12), makeMat({ color: 0x334155 }), [0.14, -0.1, -0.52], [Math.PI / 2, 0, 0]);

  return {
    group,
    animatedParts: [],
    calloutAnchors: [
      [0, 0.08, 0.05],
      [-0.36, 0.04, -0.05],
      [0.98, 0.15, -0.45],
      [0, -0.14, -0.36],
    ],
  };
}

export function buildArduinoUno() {
  const group = new THREE.Group();
  const pcbTex = createCanvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#006e7a';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 3;
    ctx.strokeRect(12, 12, w - 24, h - 24);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 40px sans-serif';
    ctx.fillText('ARDUINO', 180, 145);
    ctx.font = '700 28px monospace';
    ctx.fillText('UNO R3', 210, 185);
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 14; i++) {
      ctx.beginPath();
      ctx.moveTo(80 + i * 24, 60);
      ctx.lineTo(140 + i * 18, 280);
      ctx.stroke();
    }
  });

  const pcbMat = makeMat({ color: 0xffffff, map: pcbTex || undefined, roughness: 0.42, metalness: 0.18 });
  if (!pcbTex) pcbMat.color.setHex(0x006e7a);
  const darkIC = makeMat({ color: 0x111827, roughness: 0.55, metalness: 0.12 });
  const silver = makeMetal(0xdbe4ee, 0.2, 0.92);
  const gold = makeMetal(0xfacc15, 0.22, 0.9);

  // PCB slab
  tagShell(addMesh(group, new THREE.BoxGeometry(2.15, 0.06, 1.5), pcbMat, [0, -0.04, 0]));

  // USB-B Port (top-left edge)
  addMesh(group, new THREE.BoxGeometry(0.42, 0.28, 0.34), silver, [-0.88, 0.13, -0.34]);
  addMesh(group, new THREE.BoxGeometry(0.06, 0.18, 0.22), makeMat({ color: 0x0f172a }), [-1.07, 0.13, -0.34]);

  // DC Barrel Jack (bottom-left edge)
  const jack = new THREE.Group();
  addMesh(jack, new THREE.BoxGeometry(0.42, 0.28, 0.28), darkIC);
  addMesh(jack, new THREE.CylinderGeometry(0.09, 0.09, 0.08, 16), silver, [-0.21, 0, 0], [0, 0, Math.PI / 2]);
  jack.position.set(-0.88, 0.13, 0.42);
  group.add(jack);

  // ATmega328P DIP-28 MCU (right-center)
  const mcu = new THREE.Group();
  addMesh(mcu, new THREE.BoxGeometry(1.02, 0.12, 0.26), darkIC, [0, 0.04, 0]);
  tagCore(addMesh(mcu, new THREE.BoxGeometry(0.54, 0.06, 0.14), makeMat({ color: 0x22d3ee, emissive: 0x0ea5e9, emissiveIntensity: 0.5 }), [0, 0.04, 0]));
  for (let i = 0; i < 10; i++) {
    const px = (i - 4.5) * 0.095;
    addMesh(mcu, new THREE.BoxGeometry(0.03, 0.1, 0.03), silver, [px, -0.01, -0.14]);
    addMesh(mcu, new THREE.BoxGeometry(0.03, 0.1, 0.03), silver, [px, -0.01, 0.14]);
  }
  mcu.position.set(0.32, 0.04, 0.24);
  group.add(mcu);

  // Headers: Digital top, Analog+Power bottom
  addHeaderStrip(group, 14, [0.16, 0.06, -0.62], true, 0.092);
  addHeaderStrip(group, 12, [0.22, 0.06, 0.62], true, 0.092);

  // Reset button, Crystal, Capacitors, Regulator, TX/RX/ON LEDs
  addMesh(group, new THREE.BoxGeometry(0.14, 0.07, 0.12), silver, [-0.92, 0.025, -0.6]);
  addMesh(group, new THREE.CylinderGeometry(0.045, 0.045, 0.06, 12), makeMat({ color: 0xe2e8f0 }), [-0.92, 0.065, -0.6]);
  addMesh(group, new THREE.BoxGeometry(0.24, 0.07, 0.1), silver, [-0.26, 0.025, -0.08]);
  addMesh(group, new THREE.CylinderGeometry(0.085, 0.085, 0.22, 16), silver, [-0.42, 0.1, 0.36]);
  addMesh(group, new THREE.CylinderGeometry(0.085, 0.085, 0.22, 16), silver, [-0.2, 0.1, 0.36]);
  addMesh(group, new THREE.BoxGeometry(0.18, 0.07, 0.16), darkIC, [-0.55, 0.025, 0.08]);

  // Live power LED
  tagLive(
    addMesh(
      group,
      new THREE.BoxGeometry(0.06, 0.04, 0.04),
      makeMat({ color: 0x38d9a9, emissive: 0x10b981, emissiveIntensity: 1.5 }),
      [0.64, 0.015, -0.26]
    )
  );

  // 2x3 ICSP pins on right
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 3; c++) {
      addMesh(group, new THREE.BoxGeometry(0.025, 0.14, 0.025), gold, [0.92 + r * 0.06, 0.06, -0.05 + c * 0.06]);
    }
  }

  return {
    group,
    animatedParts: [],
    calloutAnchors: [
      [0.32, 0.12, 0.24],
      [-0.95, 0.15, -0.34],
      [-0.88, 0.16, 0.42],
      [0.16, 0.14, -0.62],
    ],
  };
}

export function buildRaspberryPi() {
  const group = new THREE.Group();
  const pcbTex = createCanvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#146b3a';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#38d9a9';
    ctx.lineWidth = 3;
    ctx.strokeRect(10, 10, w - 20, h - 20);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = '700 22px monospace';
    ctx.fillText('RASPBERRY PI 4 B', 145, 130);
    ctx.strokeStyle = 'rgba(134, 239, 172, 0.35)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 16; i++) {
      ctx.beginPath();
      ctx.moveTo(90 + i * 22, 80);
      ctx.lineTo(150 + i * 18, 410);
      ctx.stroke();
    }
  });

  const pcbMat = makeMat({ color: 0xffffff, map: pcbTex || undefined, roughness: 0.4, metalness: 0.18 });
  if (!pcbTex) pcbMat.color.setHex(0x146b3a);
  const silver = makeMetal(0xdbe4ee, 0.18, 0.94);
  const gold = makeMetal(0xfacc15, 0.22, 0.92);
  const darkIC = makeMat({ color: 0x0f172a, roughness: 0.5 });

  tagShell(addMesh(group, new THREE.BoxGeometry(2.2, 0.06, 1.46), pcbMat, [0, -0.04, 0]));

  // Broadcom ARM SoC (shiny metallic heatspreader + cyan inner die for X-Ray)
  addMesh(group, new THREE.BoxGeometry(0.46, 0.08, 0.46), silver, [-0.18, 0.03, -0.02]);
  tagCore(addMesh(group, new THREE.BoxGeometry(0.32, 0.05, 0.32), makeMat({ color: 0x22d3ee, emissive: 0x0ea5e9, emissiveIntensity: 0.5 }), [-0.18, 0.03, -0.02]));

  // LPDDR4 RAM + RF Shield
  addMesh(group, new THREE.BoxGeometry(0.28, 0.05, 0.36), darkIC, [0.28, 0.015, 0.1]);
  addMesh(group, new THREE.BoxGeometry(0.34, 0.11, 0.32), silver, [-0.66, 0.045, -0.28]);

  // 40-pin (2x20) Gold GPIO Header
  addMesh(group, new THREE.BoxGeometry(1.56, 0.07, 0.16), darkIC, [-0.14, 0.025, -0.58]);
  for (let col = 0; col < 20; col++) {
    for (let row = 0; row < 2; row++) {
      addMesh(
        group,
        new THREE.BoxGeometry(0.026, 0.2, 0.026),
        gold,
        [-0.86 + col * 0.076, 0.1, -0.61 + row * 0.06]
      );
    }
  }

  // Gigabit RJ45 + 2 USB stacks on right edge
  addRJ45Port(group, [0.98, 0.12, -0.44], Math.PI / 2);
  addMesh(group, new THREE.BoxGeometry(0.42, 0.32, 0.34), silver, [0.96, 0.15, 0.04]);
  addMesh(group, new THREE.BoxGeometry(0.42, 0.32, 0.34), silver, [0.96, 0.15, 0.46]);

  // USB-C Power + Dual micro-HDMI + Audio jack along front edge
  addMesh(group, new THREE.BoxGeometry(0.22, 0.09, 0.18), silver, [-0.82, 0.035, 0.64]);
  addMesh(group, new THREE.BoxGeometry(0.16, 0.07, 0.16), silver, [-0.46, 0.025, 0.64]);
  addMesh(group, new THREE.BoxGeometry(0.16, 0.07, 0.16), silver, [-0.18, 0.025, 0.64]);
  addMesh(group, new THREE.BoxGeometry(0.16, 0.14, 0.24), darkIC, [0.22, 0.06, 0.61]);
  tagLive(addMesh(group, new THREE.BoxGeometry(0.06, 0.04, 0.04), makeMat({ color: 0x38d9a9, emissive: 0x10b981, emissiveIntensity: 1.5 }), [-0.98, 0.015, 0.56]));

  return {
    group,
    animatedParts: [],
    calloutAnchors: [
      [-0.18, 0.08, -0.02],
      [-0.14, 0.2, -0.58],
      [0.98, 0.18, -0.44],
      [-0.82, 0.08, 0.64],
    ],
  };
}
