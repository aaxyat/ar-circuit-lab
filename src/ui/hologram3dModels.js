import * as THREE from 'three';

function createCanvasTexture(w, h, drawFn) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  drawFn(ctx, w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeMat(opts) {
  const clean = {
    roughness: 0.45,
    metalness: 0.25,
    ...opts,
  };
  if (clean.map == null) delete clean.map;
  return new THREE.MeshStandardMaterial(clean);
}

function makeMetal(color = 0xcbd5e1, roughness = 0.22, metalness = 0.88) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function makeGlass(color = 0x22d3ee, opacity = 0.32) {
  return new THREE.MeshPhysicalMaterial({
    color,
    transparent: true,
    opacity,
    roughness: 0.08,
    metalness: 0.05,
    transmission: 0.2,
    ior: 1.48,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    depthWrite: false,
  });
}

function tagShell(obj) {
  obj.traverse((c) => {
    if (c.isMesh) c.userData.xrayShell = true;
  });
  return obj;
}

function tagCore(obj) {
  obj.traverse((c) => {
    if (c.isMesh) c.userData.xrayCore = true;
  });
  return obj;
}

function tagLive(obj) {
  obj.traverse((c) => {
    if (c.isMesh) c.userData.liveEmissive = true;
  });
  return obj;
}

function addMesh(parent, geo, mat, pos = [0, 0, 0], rot = [0, 0, 0]) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(pos[0], pos[1], pos[2]);
  m.rotation.set(rot[0], rot[1], rot[2]);
  parent.add(m);
  return m;
}

function makeRoundedBoxGeo(w, h, d, radius = 0.08, smoothness = 3) {
  const shape = new THREE.Shape();
  const hw = w * 0.5 - radius;
  const hh = d * 0.5 - radius;
  shape.absarc(-hw, -hh, radius, Math.PI, Math.PI * 1.5, false);
  shape.absarc(hw, -hh, radius, Math.PI * 1.5, Math.PI * 2, false);
  shape.absarc(hw, hh, radius, 0, Math.PI * 0.5, false);
  shape.absarc(-hw, hh, radius, Math.PI * 0.5, Math.PI, false);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: h - radius * 2,
    bevelEnabled: true,
    bevelSegments: smoothness,
    steps: 1,
    bevelSize: radius,
    bevelThickness: radius,
  });
  geo.center();
  geo.rotateX(Math.PI * 0.5);
  return geo;
}

function addBentGullPin(parent, x, y, z, sideSign, mat) {
  const g = new THREE.Group();
  const legUpper = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.035, 0.11), mat);
  legUpper.position.set(0, 0, sideSign * 0.05);
  const legMid = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.16, 0.032), mat);
  legMid.position.set(0, -0.085, sideSign * 0.095);
  const legTip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.11, 0.024), mat);
  legTip.position.set(0, -0.21, sideSign * 0.105);
  g.add(legUpper, legMid, legTip);
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}

function addHeaderStrip(parent, count, pos, horizontal = true, spacing = 0.088) {
  const g = new THREE.Group();
  const bodyW = horizontal ? count * spacing + 0.04 : 0.095;
  const bodyD = horizontal ? 0.095 : count * spacing + 0.04;
  const body = addMesh(
    g,
    new THREE.BoxGeometry(bodyW, 0.14, bodyD),
    makeMat({ color: 0x111827, roughness: 0.65, metalness: 0.1 })
  );
  tagShell(body);
  const slotMat = makeMat({ color: 0x020617, roughness: 0.9 });
  const pinMat = makeMetal(0xfacc15, 0.25, 0.92);
  for (let i = 0; i < count; i++) {
    const off = (i - (count - 1) * 0.5) * spacing;
    const px = horizontal ? off : 0;
    const pz = horizontal ? 0 : off;
    addMesh(g, new THREE.BoxGeometry(0.045, 0.03, 0.045), slotMat, [px, 0.065, pz]);
    addMesh(g, new THREE.BoxGeometry(0.022, 0.06, 0.022), pinMat, [px, 0.045, pz]);
  }
  g.position.set(pos[0], pos[1], pos[2]);
  parent.add(g);
  return g;
}

function addRJ45Port(parent, pos, rotY = 0) {
  const g = new THREE.Group();
  const metal = makeMetal(0xcbd5e1, 0.2, 0.9);
  const dark = makeMat({ color: 0x050911, roughness: 0.85, metalness: 0.05 });
  const gold = makeMetal(0xfbbf24, 0.2, 0.95);
  addMesh(g, new THREE.BoxGeometry(0.24, 0.19, 0.22), metal);
  addMesh(g, new THREE.BoxGeometry(0.18, 0.13, 0.06), dark, [0, -0.01, 0.09]);
  for (let i = 0; i < 6; i++) {
    addMesh(g, new THREE.BoxGeometry(0.012, 0.04, 0.04), gold, [-0.05 + i * 0.02, -0.04, 0.095]);
  }
  g.position.set(pos[0], pos[1], pos[2]);
  g.rotation.y = rotY;
  parent.add(g);
  return g;
}

function buildBattery9V() {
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

function buildSolarPanel() {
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

function buildArduinoUno() {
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

function buildRaspberryPi() {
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

function buildPushButton() {
  const group = new THREE.Group();
  const bodyMat = makeMat({ color: 0x111827, roughness: 0.62, metalness: 0.1 });
  const steel = makeMetal(0xdbe4ee, 0.22, 0.92);
  const plungerMat = makeMat({ color: 0x0f172a, roughness: 0.4, metalness: 0.15 });

  tagShell(addMesh(group, makeRoundedBoxGeo(1.08, 0.44, 1.08, 0.06), bodyMat, [0, 0, 0]));
  tagShell(addMesh(group, new THREE.BoxGeometry(1.12, 0.06, 0.94), steel, [0, 0.23, 0]));
  addMesh(group, new THREE.CylinderGeometry(0.32, 0.34, 0.34, 32), plungerMat, [0, 0.4, 0]);

  // Internal spring & brass dome (revealed in X-Ray)
  tagCore(
    addMesh(
      group,
      new THREE.SphereGeometry(0.28, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.45),
      makeMat({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.5, metalness: 0.85, roughness: 0.25 }),
      [0, -0.04, 0]
    )
  );

  // 4 silver bent side pins
  addBentGullPin(group, -0.34, -0.05, 0.54, 1, steel);
  addBentGullPin(group, 0.34, -0.05, 0.54, 1, steel);
  addBentGullPin(group, -0.34, -0.05, -0.54, -1, steel);
  addBentGullPin(group, 0.34, -0.05, -0.54, -1, steel);

  return {
    group,
    animatedParts: [],
    calloutAnchors: [
      [0, 0.56, 0],
      [0.36, 0.26, 0],
      [-0.34, -0.25, 0.64],
      [0.34, -0.25, 0.64],
    ],
  };
}

function buildPirSensor() {
  const group = new THREE.Group();
  const pcbMat = makeMat({ color: 0x15803d, roughness: 0.45, metalness: 0.16 });
  const bezelMat = makeMat({ color: 0xe2e8f0, roughness: 0.35, metalness: 0.05 });
  const domeMat = makeGlass(0xf1f5f9, 0.52);
  const gold = makeMetal(0xfacc15, 0.25, 0.9);
  const trimMat = makeMat({ color: 0xf59e0b, roughness: 0.35 });

  tagShell(addMesh(group, new THREE.BoxGeometry(1.48, 0.07, 1.48), pcbMat, [0, -0.18, 0]));
  tagShell(addMesh(group, new THREE.BoxGeometry(1.12, 0.14, 1.12), bezelMat, [0, -0.08, 0]));

  // Geodesic faceted Fresnel dome
  const domeGeo = new THREE.IcosahedronGeometry(0.56, 1);
  tagShell(addMesh(group, domeGeo, domeMat, [0, -0.02, 0]));

  // Internal TO-5 Pyroelectric sensor can visible through Fresnel lens
  const sensorCan = new THREE.Group();
  addMesh(sensorCan, new THREE.CylinderGeometry(0.2, 0.2, 0.24, 24), makeMetal(0xcbd5e1, 0.18, 0.9));
  addMesh(sensorCan, new THREE.BoxGeometry(0.18, 0.04, 0.14), makeMat({ color: 0x22d3ee, emissive: 0x0284c7, emissiveIntensity: 0.6 }), [0, 0.125, 0]);
  sensorCan.position.set(0, 0.06, 0);
  tagCore(sensorCan);
  group.add(sensorCan);

  // Two yellow trimpots & 3-pin header below PCB
  addMesh(group, new THREE.BoxGeometry(0.22, 0.16, 0.22), trimMat, [-0.36, -0.3, 0.48]);
  addMesh(group, new THREE.BoxGeometry(0.22, 0.16, 0.22), trimMat, [0.36, -0.3, 0.48]);
  addHeaderStrip(group, 3, [0, -0.3, -0.58], true, 0.12);
  for (let i = 0; i < 3; i++) {
    addMesh(group, new THREE.BoxGeometry(0.03, 0.24, 0.03), gold, [(i - 1) * 0.12, -0.44, -0.58]);
  }

  return {
    group,
    animatedParts: [],
    calloutAnchors: [
      [0, 0.5, 0],
      [0, 0.14, 0],
      [-0.36, -0.32, 0.52],
      [0, -0.44, -0.58],
    ],
  };
}

function buildTo92Package(frontTitle, frontSub, accentHex) {
  const group = new THREE.Group();

  // Extrude D-shaped TO-92 cross section
  const shape = new THREE.Shape();
  const r = 0.46;
  shape.moveTo(-r, -0.14);
  shape.lineTo(r, -0.14);
  shape.absarc(0, -0.14, r, 0, Math.PI, false);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.72,
    bevelEnabled: true,
    bevelSize: 0.04,
    bevelThickness: 0.04,
    bevelSegments: 2,
  });
  geo.center();
  geo.rotateX(-Math.PI * 0.5);

  const labelTex = createCanvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#181c22';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '700 44px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(frontTitle, w * 0.5, 118);
    ctx.fillStyle = accentHex;
    ctx.font = '600 28px monospace';
    ctx.fillText(frontSub, w * 0.5, 165);
  });

  const bodyMat = makeMat({ color: 0x181c22, roughness: 0.52, metalness: 0.12 });
  const faceMat = makeMat({ color: 0xffffff, map: labelTex || undefined, roughness: 0.45, metalness: 0.12 });
  if (!labelTex) faceMat.color.setHex(0x181c22);
  const silver = makeMetal(0xe2e8f0, 0.16, 0.94);

  tagShell(addMesh(group, geo, bodyMat, [0, 0.24, 0]));
  // Laser-marked flat front nameplate
  addMesh(group, new THREE.PlaneGeometry(0.76, 0.62), faceMat, [0, 0.24, 0.29]);

  // Internal silicon die core (visible in X-Ray)
  tagCore(
    addMesh(
      group,
      new THREE.BoxGeometry(0.32, 0.32, 0.14),
      makeMat({ color: 0x22d3ee, emissive: 0x0ea5e9, emissiveIntensity: 0.6 }),
      [0, 0.22, 0]
    )
  );

  // 3 metallic leads pointing downward
  for (let i = 0; i < 3; i++) {
    const lx = (i - 1) * 0.22;
    addMesh(group, new THREE.BoxGeometry(0.055, 0.92, 0.045), silver, [lx, -0.52, 0.04]);
  }

  return group;
}

function buildTempSensor() {
  const group = buildTo92Package('TMP36', '10mV/°C', '#f59e0b');
  return {
    group,
    animatedParts: [],
    calloutAnchors: [
      [0, 0.56, -0.12],
      [0, 0.24, 0.26],
      [-0.22, -0.78, 0.04],
      [0.22, -0.78, 0.04],
    ],
  };
}

function buildNpnTransistor() {
  const group = buildTo92Package('2N2222', 'NPN BJT', '#38d9a9');
  return {
    group,
    animatedParts: [],
    calloutAnchors: [
      [0, 0.24, 0.22],
      [0, -0.78, 0.04],
      [-0.22, -0.78, 0.04],
      [0.22, -0.78, 0.04],
    ],
  };
}

function buildResistor220() {
  const group = new THREE.Group();
  // Lathe peanut profile along Y, then rotate 90deg onto X axis
  const pts = [
    new THREE.Vector2(0.0, -0.58),
    new THREE.Vector2(0.24, -0.52),
    new THREE.Vector2(0.32, -0.34),
    new THREE.Vector2(0.26, -0.14),
    new THREE.Vector2(0.26, 0.14),
    new THREE.Vector2(0.32, 0.34),
    new THREE.Vector2(0.24, 0.52),
    new THREE.Vector2(0.0, 0.58),
  ];
  const bodyGeo = new THREE.LatheGeometry(pts, 32);
  bodyGeo.rotateZ(-Math.PI / 2);

  const ceramic = makeMat({ color: 0xd6b88d, roughness: 0.28, metalness: 0.08 });
  const silver = makeMetal(0xe2e8f0, 0.16, 0.94);

  tagShell(addMesh(group, bodyGeo, ceramic));

  // Red-Red-Brown-Gold EIA color bands
  const bandSpecs = [
    { x: -0.34, r: 0.326, col: 0xdc2626 },
    { x: -0.14, r: 0.268, col: 0xdc2626 },
    { x: 0.08, r: 0.268, col: 0x78350f },
    { x: 0.34, r: 0.326, col: 0xfbbf24, metal: 0.8 },
  ];
  for (const b of bandSpecs) {
    addMesh(
      group,
      new THREE.CylinderGeometry(b.r, b.r, 0.09, 32),
      makeMat({ color: b.col, roughness: 0.25, metalness: b.metal || 0.1 }),
      [b.x, 0, 0],
      [0, 0, Math.PI / 2]
    );
  }

  // Helical carbon film core inside (visible in X-Ray)
  tagCore(
    addMesh(
      group,
      new THREE.TorusKnotGeometry(0.14, 0.025, 48, 8, 2, 3),
      makeMat({ color: 0x22d3ee, emissive: 0x0ea5e9, emissiveIntensity: 0.65 }),
      [0, 0, 0]
    )
  );

  // Long axial tinned copper leads
  addMesh(group, new THREE.CylinderGeometry(0.042, 0.042, 0.66, 16), silver, [-0.88, 0, 0], [0, 0, Math.PI / 2]);
  addMesh(group, new THREE.CylinderGeometry(0.042, 0.042, 0.66, 16), silver, [0.88, 0, 0], [0, 0, Math.PI / 2]);

  return {
    group,
    animatedParts: [],
    calloutAnchors: [
      [0, 0, 0.22],
      [-0.24, 0.3, 0],
      [-0.95, 0, 0],
      [0.95, 0, 0],
    ],
  };
}

function buildLedBulb() {
  const group = new THREE.Group();
  const lensMat = makeGlass(0xa7f3d0, 0.34);
  const silver = makeMetal(0xe2e8f0, 0.16, 0.94);
  const gold = makeMetal(0xfacc15, 0.2, 0.95);

  // Lower transparent rim + cylindrical body + hemispherical dome
  tagShell(addMesh(group, new THREE.CylinderGeometry(0.54, 0.54, 0.12, 32), lensMat, [0, -0.06, 0]));
  tagShell(addMesh(group, new THREE.CylinderGeometry(0.45, 0.45, 0.56, 32), lensMat, [0, 0.28, 0]));
  tagShell(addMesh(group, new THREE.SphereGeometry(0.45, 32, 20, 0, Math.PI * 2, 0, Math.PI * 0.5), lensMat, [0, 0.56, 0]));

  // Internal anvil reflector cup + anode post + glowing semiconductor die
  tagCore(addMesh(group, new THREE.BoxGeometry(0.11, 0.38, 0.05), silver, [-0.15, 0.16, 0]));
  tagCore(addMesh(group, new THREE.BoxGeometry(0.14, 0.26, 0.05), silver, [0.13, 0.1, 0]));
  tagCore(addMesh(group, new THREE.CylinderGeometry(0.14, 0.07, 0.1, 20), silver, [0.13, 0.27, 0]));

  const dieMat = makeMat({
    color: 0x38d9a9,
    emissive: 0x10b981,
    emissiveIntensity: 1.6,
    roughness: 0.2,
  });
  tagLive(tagCore(addMesh(group, new THREE.BoxGeometry(0.08, 0.05, 0.08), dieMat, [0.13, 0.31, 0])));

  // Tiny gold bond wire bridging anode post to die
  const wireCurve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(-0.15, 0.34, 0),
    new THREE.Vector3(-0.02, 0.44, 0),
    new THREE.Vector3(0.12, 0.33, 0)
  );
  tagCore(addMesh(group, new THREE.TubeGeometry(wireCurve, 16, 0.012, 8, false), gold));

  // Unequal length leads (longer Anode +, shorter Cathode -)
  addMesh(group, new THREE.BoxGeometry(0.05, 1.06, 0.045), silver, [-0.15, -0.58, 0]);
  addMesh(group, new THREE.BoxGeometry(0.05, 0.88, 0.045), silver, [0.13, -0.49, 0]);

  return {
    group,
    animatedParts: [],
    calloutAnchors: [
      [0, 0.9, 0],
      [0.13, 0.31, 0],
      [-0.02, 0.42, 0],
      [-0.15, -0.82, 0],
    ],
  };
}

function buildDcMotor() {
  const group = new THREE.Group();
  const animatedParts = [];

  const steel = makeMetal(0xcbd5e1, 0.24, 0.9);
  const darkCap = makeMat({ color: 0x1e293b, roughness: 0.65, metalness: 0.15 });
  const brass = makeMetal(0xfbbf24, 0.22, 0.92);
  const bladeMat = makeGlass(0x22d3ee, 0.62);

  // Horizontal cylindrical stator body oriented along Z
  tagShell(addMesh(group, new THREE.CylinderGeometry(0.52, 0.52, 1.24, 32), steel, [0, 0, 0.14], [Math.PI / 2, 0, 0]));
  tagShell(addMesh(group, new THREE.CylinderGeometry(0.49, 0.49, 0.16, 32), darkCap, [0, 0, 0.82], [Math.PI / 2, 0, 0]));
  addMesh(group, new THREE.CylinderGeometry(0.2, 0.2, 0.12, 24), steel, [0, 0, -0.52], [Math.PI / 2, 0, 0]);

  // Internal copper rotor windings (visible in X-Ray)
  const copper = makeMat({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.45, roughness: 0.25, metalness: 0.85 });
  for (let i = 0; i < 3; i++) {
    tagCore(
      addMesh(
        group,
        new THREE.CylinderGeometry(0.24, 0.24, 0.72, 14),
        copper,
        [Math.cos((i * Math.PI * 2) / 3) * 0.18, Math.sin((i * Math.PI * 2) / 3) * 0.18, 0.14],
        [Math.PI / 2, 0, 0]
      )
    );
  }

  // Brass terminals at rear (+ / -)
  addMesh(group, new THREE.BoxGeometry(0.05, 0.14, 0.22), brass, [-0.26, 0.22, 0.98]);
  addMesh(group, new THREE.BoxGeometry(0.05, 0.14, 0.22), brass, [0.26, -0.22, 0.98]);

  // Front drive shaft + angled 4-blade 3D fan propeller
  addMesh(group, new THREE.CylinderGeometry(0.06, 0.06, 0.46, 16), steel, [0, 0, -0.74], [Math.PI / 2, 0, 0]);
  const fanGroup = new THREE.Group();
  fanGroup.position.set(0, 0, -0.88);
  addMesh(fanGroup, new THREE.CylinderGeometry(0.18, 0.18, 0.16, 20), bladeMat, [0, 0, 0], [Math.PI / 2, 0, 0]);
  for (let i = 0; i < 4; i++) {
    const arm = new THREE.Group();
    arm.rotation.z = (i * Math.PI) / 2;
    const blade = new THREE.Mesh(makeRoundedBoxGeo(0.28, 0.04, 0.58, 0.015, 2), bladeMat);
    blade.position.set(0, 0.46, 0);
    blade.rotation.set(0.38, 0.42, 0);
    arm.add(blade);
    fanGroup.add(arm);
  }
  group.add(fanGroup);
  animatedParts.push({ kind: 'fanZ', object: fanGroup });

  return {
    group,
    animatedParts,
    calloutAnchors: [
      [0, 0.62, -0.88],
      [0, 0.04, -0.72],
      [0.42, 0.3, 0.15],
      [-0.26, 0.24, 1.02],
    ],
  };
}

function buildPiezoBuzzer() {
  const group = new THREE.Group();
  const housingMat = makeMat({ color: 0x161b22, roughness: 0.56, metalness: 0.12 });
  const brass = makeMetal(0xeab308, 0.2, 0.9);
  const silver = makeMetal(0xe2e8f0, 0.16, 0.94);

  // Cylinder with recessed top acoustic cavity ring
  tagShell(addMesh(group, new THREE.CylinderGeometry(0.68, 0.68, 0.44, 36), housingMat, [0, 0.08, 0]));
  tagShell(addMesh(group, new THREE.TorusGeometry(0.48, 0.2, 16, 36), housingMat, [0, 0.24, 0], [Math.PI / 2, 0, 0]));

  // Exposed gleaming brass PZT diaphragm & ceramic disc inside top aperture
  tagCore(addMesh(group, new THREE.CylinderGeometry(0.42, 0.42, 0.04, 32), brass, [0, 0.24, 0]));
  tagCore(addMesh(group, new THREE.CylinderGeometry(0.18, 0.18, 0.05, 24), makeMat({ color: 0xf8fafc, roughness: 0.35 }), [0, 0.245, 0]));

  // Two bottom pins
  addMesh(group, new THREE.CylinderGeometry(0.04, 0.04, 0.56, 12), silver, [-0.26, -0.38, 0]);
  addMesh(group, new THREE.CylinderGeometry(0.04, 0.04, 0.56, 12), silver, [0.26, -0.38, 0]);

  return {
    group,
    animatedParts: [],
    calloutAnchors: [
      [0, 0.32, 0],
      [0.24, 0.25, 0],
      [-0.65, 0.1, 0.18],
      [-0.26, -0.58, 0],
    ],
  };
}

function buildWifiRouter() {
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

function buildNetworkSwitch() {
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

function buildDesktopPC() {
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

function buildCloudServer() {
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

function buildDip14Gate(chipCode, gateLabel, accentHex) {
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

export function buildComponent3D(type) {
  switch (type) {
    case 'battery_9v':
      return buildBattery9V();
    case 'solar_panel':
      return buildSolarPanel();
    case 'arduino_uno':
      return buildArduinoUno();
    case 'raspberry_pi':
      return buildRaspberryPi();
    case 'push_button':
      return buildPushButton();
    case 'pir_sensor':
      return buildPirSensor();
    case 'temp_sensor':
      return buildTempSensor();
    case 'resistor_220':
      return buildResistor220();
    case 'led_bulb':
      return buildLedBulb();
    case 'dc_motor':
      return buildDcMotor();
    case 'piezo_buzzer':
      return buildPiezoBuzzer();
    case 'wifi_router':
      return buildWifiRouter();
    case 'network_switch':
      return buildNetworkSwitch();
    case 'desktop_pc':
      return buildDesktopPC();
    case 'cloud_server':
      return buildCloudServer();
    case 'and_gate':
      return buildDip14Gate('74HC08N', 'QUAD AND GATE', '#22d3ee');
    case 'or_gate':
      return buildDip14Gate('74HC32N', 'QUAD OR GATE', '#38d9a9');
    case 'not_gate':
      return buildDip14Gate('74HC04N', 'HEX INVERTER', '#22d3ee');
    case 'xor_gate':
      return buildDip14Gate('74HC86N', 'QUAD XOR GATE', '#60a5fa');
    case 'npn_transistor':
      return buildNpnTransistor();
    default:
      return buildDip14Gate(type.toUpperCase(), 'COMPONENT', '#22d3ee');
  }
}
