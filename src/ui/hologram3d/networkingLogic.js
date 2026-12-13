import * as THREE from 'three';
import {
  addBentGullPin,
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

export function buildWifiRouter() {
  const group = new THREE.Group();
  const chassisMat = makeMat({ color: 0x1e2530, roughness: 0.45, metalness: 0.35 });
  const darkTrim = makeMat({ color: 0x0f172a, roughness: 0.65 });
  const antMat = makeMat({ color: 0x111827, roughness: 0.48, metalness: 0.2 });
  const ledMat = makeMat({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 1.6 });

  tagShell(addMesh(group, makeRoundedBoxGeo(1.78, 0.28, 1.08, 0.06), chassisMat, [0, -0.22, 0.08]));

  // Internal NAT processor core (visible in X-Ray)
  tagCore(addMesh(group, new THREE.BoxGeometry(0.62, 0.08, 0.48), makeMat({ color: 0x22d3ee, emissive: 0x0ea5e9, emissiveIntensity: 0.55 }), [0, -0.22, 0.08]));

  // Glowing front blue status LEDs
  for (let i = 0; i < 6; i++) {
    tagLive(addMesh(group, new THREE.BoxGeometry(0.055, 0.03, 0.03), ledMat, [-0.52 + i * 0.21, -0.1, 0.62]));
  }

  // 3 Tall vertical MIMO antennas
  for (const ax of [-0.66, 0, 0.66]) {
    addMesh(group, new THREE.CylinderGeometry(0.045, 0.045, 0.14, 14), darkTrim, [ax, -0.08, -0.44]);
    addMesh(group, new THREE.CylinderGeometry(0.03, 0.048, 1.18, 12), antMat, [ax, 0.52, -0.48], [-0.08, 0, 0]);
  }

  // Rear WAN + LAN RJ45 ports
  addRJ45Port(group, [-0.46, -0.22, -0.44], Math.PI);
  addRJ45Port(group, [0, -0.22, -0.44], Math.PI);
  addRJ45Port(group, [0.46, -0.22, -0.44], Math.PI);

  return {
    group,
    animatedParts: [],
    calloutAnchors: [
      [-0.66, 0.85, -0.52],
      [0, -0.12, 0.08],
      [-0.31, -0.1, 0.62],
      [0.46, -0.22, -0.48],
    ],
  };
}

export function buildNetworkSwitch() {
  const group = new THREE.Group();
  const brushedMat = makeMetal(0x475569, 0.34, 0.82);
  const darkFace = makeMat({ color: 0x0f172a, roughness: 0.6 });
  const ledMat = makeMat({ color: 0x22d3ee, emissive: 0x0ea5e9, emissiveIntensity: 1.6 });

  tagShell(addMesh(group, makeRoundedBoxGeo(1.96, 0.44, 1.06, 0.05), brushedMat, [0, 0, 0]));
  addMesh(group, new THREE.BoxGeometry(1.8, 0.3, 0.04), darkFace, [0, -0.01, 0.52]);

  // 4 Front Gigabit RJ45 ports + glowing link LEDs
  for (let i = 0; i < 4; i++) {
    const px = (i - 1.5) * 0.41;
    addRJ45Port(group, [px, -0.02, 0.44], 0);
    tagLive(addMesh(group, new THREE.BoxGeometry(0.04, 0.03, 0.03), ledMat, [px - 0.08, 0.1, 0.54]));
  }

  // Side ventilation slots
  for (let i = 0; i < 3; i++) {
    addMesh(group, new THREE.BoxGeometry(0.03, 0.05, 0.54), darkFace, [-0.98, -0.08 + i * 0.09, 0]);
    addMesh(group, new THREE.BoxGeometry(0.03, 0.05, 0.54), darkFace, [0.98, -0.08 + i * 0.09, 0]);
  }

  // Internal switching ASIC
  tagCore(addMesh(group, new THREE.BoxGeometry(0.68, 0.12, 0.46), makeMat({ color: 0x22d3ee, emissive: 0x0284c7, emissiveIntensity: 0.6 }), [0, -0.02, -0.08]));

  return {
    group,
    animatedParts: [],
    calloutAnchors: [
      [0, 0.08, -0.08],
      [-0.2, -0.02, 0.54],
      [0.54, 0.1, 0.54],
      [-0.98, 0.02, 0],
    ],
  };
}

export function buildDesktopPC() {
  const group = new THREE.Group();
  const animatedParts = [];

  const caseMat = makeMat({ color: 0x1a202c, roughness: 0.45, metalness: 0.4 });
  const glassMat = makeGlass(0x0ea5e9, 0.28);
  const silver = makeMetal(0xcbd5e1, 0.22, 0.9);
  const cyanEmissive = makeMat({ color: 0x22d3ee, emissive: 0x0ea5e9, emissiveIntensity: 1.4 });

  // Workstation tower (left side)
  const towerX = -0.62;
  tagShell(addMesh(group, new THREE.BoxGeometry(0.76, 1.38, 1.12), caseMat, [towerX, 0, 0]));
  // Tempered glass cutout accent
  tagShell(addMesh(group, new THREE.BoxGeometry(0.03, 1.2, 0.96), glassMat, [towerX + 0.39, 0, 0]));

  // Internal Motherboard, GPU, & 2 Spinning Cooling Fans
  tagCore(addMesh(group, new THREE.BoxGeometry(0.08, 1.0, 0.8), makeMat({ color: 0x0f172a, roughness: 0.6 }), [towerX - 0.16, 0, 0]));
  tagCore(addMesh(group, new THREE.BoxGeometry(0.32, 0.08, 0.68), makeMat({ color: 0x1e293b, metalness: 0.5 }), [towerX + 0.05, -0.1, 0.06]));
  tagLive(addMesh(group, new THREE.BoxGeometry(0.04, 0.025, 0.64), cyanEmissive, [towerX + 0.22, -0.1, 0.06]));

  // Front 2 animated intake fans
  for (const fy of [-0.26, 0.26]) {
    addMesh(group, new THREE.TorusGeometry(0.18, 0.022, 10, 24), cyanEmissive, [towerX, fy, 0.57]);
    const impeller = new THREE.Group();
    impeller.position.set(towerX, fy, 0.56);
    for (let b = 0; b < 5; b++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 0.02), makeGlass(0x67e8f9, 0.72));
      const a = (b * Math.PI * 2) / 5;
      blade.position.set(Math.cos(a) * 0.08, Math.sin(a) * 0.08, 0);
      blade.rotation.z = a + 0.5;
      impeller.add(blade);
    }
    group.add(impeller);
    animatedParts.push({ kind: 'fanZ', object: impeller });
  }

  // Rear RJ45 Ethernet jack
  addRJ45Port(group, [towerX - 0.12, -0.35, -0.56], Math.PI);

  // Frameless Display Monitor (right side)
  const monTex = createCanvasTexture(512, 256, (ctx, w, h) => {
    ctx.fillStyle = '#041222';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(24, 180);
    ctx.lineTo(110, 145);
    ctx.lineTo(190, 165);
    ctx.lineTo(270, 82);
    ctx.lineTo(360, 118);
    ctx.lineTo(488, 55);
    ctx.stroke();
    ctx.fillStyle = '#38d9a9';
    ctx.font = '700 26px monospace';
    ctx.fillText('LINK UP // 1000 Mbps', 26, 46);
  });
  const screenMat = makeMat({
    color: 0xffffff,
    map: monTex || undefined,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.35,
    roughness: 0.2,
  });

  addMesh(group, new THREE.BoxGeometry(1.18, 0.74, 0.06), makeMat({ color: 0x0f172a, roughness: 0.4 }), [0.56, 0.14, 0.05], [0, -0.18, 0]);
  addMesh(group, new THREE.PlaneGeometry(1.1, 0.66), screenMat, [0.55, 0.14, 0.085], [0, -0.18, 0]);
  addMesh(group, new THREE.BoxGeometry(0.1, 0.42, 0.08), silver, [0.56, -0.4, -0.02], [0, -0.18, 0]);
  addMesh(group, new THREE.BoxGeometry(0.56, 0.04, 0.36), silver, [0.56, -0.62, 0.02], [0, -0.18, 0]);

  return {
    group,
    animatedParts,
    calloutAnchors: [
      [0.55, 0.18, 0.1],
      [towerX + 0.05, -0.05, 0.05],
      [towerX, 0.26, 0.58],
      [towerX - 0.12, -0.35, -0.58],
    ],
  };
}

export function buildCloudServer() {
  const group = new THREE.Group();
  const chassisMat = makeMetal(0x334155, 0.38, 0.78);
  const bayMat = makeMat({ color: 0x0c1320, roughness: 0.62, metalness: 0.2 });
  const handleMat = makeMetal(0xe2e8f0, 0.2, 0.92);
  const cyanLed = makeMat({ color: 0x22d3ee, emissive: 0x0ea5e9, emissiveIntensity: 1.6 });
  const greenLed = makeMat({ color: 0x38d9a9, emissive: 0x10b981, emissiveIntensity: 1.6 });

  tagShell(addMesh(group, makeRoundedBoxGeo(1.56, 1.38, 1.24, 0.05), chassisMat, [0, 0, 0]));

  // 3U Blade Slots with 9 NVMe Drive Bays + Glowing Activity LEDs
  for (let row = 0; row < 3; row++) {
    const ry = 0.38 - row * 0.38;
    addMesh(group, new THREE.BoxGeometry(1.38, 0.3, 0.06), bayMat, [0, ry, 0.62]);
    for (let col = 0; col < 3; col++) {
      const dx = (col - 1) * 0.42;
      addMesh(group, new THREE.BoxGeometry(0.36, 0.22, 0.04), makeMat({ color: 0x162032, roughness: 0.5 }), [dx, ry, 0.64]);
      tagLive(addMesh(group, new THREE.BoxGeometry(0.045, 0.035, 0.03), col % 2 === 0 ? greenLed : cyanLed, [dx - 0.11, ry - 0.05, 0.67]));
    }
  }

  // Front vertical brushed-aluminum rack handles
  addMesh(group, new THREE.BoxGeometry(0.06, 1.26, 0.12), handleMat, [-0.82, 0, 0.66]);
  addMesh(group, new THREE.BoxGeometry(0.06, 1.26, 0.12), handleMat, [0.82, 0, 0.66]);

  // Rear uplink RJ45 & internal compute core
  addRJ45Port(group, [0, -0.32, -0.6], Math.PI);
  tagCore(addMesh(group, new THREE.BoxGeometry(0.95, 0.72, 0.72), makeMat({ color: 0x22d3ee, emissive: 0x0284c7, emissiveIntensity: 0.45 }), [0, 0, 0]));

  return {
    group,
    animatedParts: [],
    calloutAnchors: [
      [0, 0.38, 0.66],
      [-0.78, 0, 0.15],
      [0, -0.38, 0.66],
      [0.82, 0.2, 0.66],
    ],
  };
}

export function buildDip14Gate(chipCode, gateLabel, accentHex) {
  const group = new THREE.Group();
  const topTex = createCanvasTexture(512, 256, (ctx, w, h) => {
    ctx.fillStyle = '#171b22';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#d1d5db';
    ctx.font = '700 54px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(chipCode, w * 0.5, 118);
    ctx.fillStyle = accentHex;
    ctx.font = '600 30px monospace';
    ctx.fillText(gateLabel, w * 0.5, 174);
  });

  const epoxyMat = makeMat({ color: 0x171b22, roughness: 0.48, metalness: 0.15 });
  const topMat = makeMat({ color: 0xffffff, map: topTex || undefined, roughness: 0.45, metalness: 0.15 });
  if (!topTex) topMat.color.setHex(0x171b22);
  const silver = makeMetal(0xe2e8f0, 0.18, 0.94);

  // Beveled DIP-14 package body
  tagShell(addMesh(group, makeRoundedBoxGeo(1.76, 0.36, 0.86, 0.04), epoxyMat, [0, 0.05, 0]));
  addMesh(group, new THREE.PlaneGeometry(1.58, 0.72), topMat, [0, 0.235, 0], [-Math.PI / 2, 0, 0]);

  // Pin-1 semicircular notch & dot
  addMesh(group, new THREE.CylinderGeometry(0.11, 0.11, 0.06, 16), makeMat({ color: 0x0b0e14 }), [-0.85, 0.21, 0]);
  addMesh(group, new THREE.CylinderGeometry(0.05, 0.05, 0.02, 16), makeMat({ color: accentHex }), [-0.68, 0.235, 0.22]);

  // Internal CMOS Silicon Die & Gold Bond Wires (revealed in X-Ray)
  tagCore(addMesh(group, new THREE.BoxGeometry(0.54, 0.08, 0.38), makeMat({ color: 0x22d3ee, emissive: 0x0ea5e9, emissiveIntensity: 0.7 }), [0, 0.05, 0]));

  // 14 individual gull-wing metallic pins (7 per side)
  for (let i = 0; i < 7; i++) {
    const px = (i - 3) * 0.23;
    addBentGullPin(group, px, 0.02, 0.42, 1, silver);
    addBentGullPin(group, px, 0.02, -0.42, -1, silver);
  }

  return {
    group,
    animatedParts: [],
    calloutAnchors: [
      [0, 0.08, 0],
      [-0.68, 0.24, 0.22],
      [0.45, 0.2, -0.35],
      [0.23, -0.18, 0.52],
    ],
  };
}
