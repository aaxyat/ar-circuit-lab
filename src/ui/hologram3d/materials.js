import * as THREE from 'three';

export function createCanvasTexture(w, h, drawFn) {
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

export function makeMat(opts) {
  const clean = {
    roughness: 0.45,
    metalness: 0.25,
    ...opts,
  };
  if (clean.map == null) delete clean.map;
  return new THREE.MeshStandardMaterial(clean);
}

export function makeMetal(color = 0xcbd5e1, roughness = 0.22, metalness = 0.88) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

export function makeGlass(color = 0x22d3ee, opacity = 0.32) {
  return new THREE.MeshPhysicalMaterial({
    color,
    transparent: true,
    opacity,
    roughness: 0.08,
    metalness: 0.1,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    depthWrite: false,
  });
}

export function tagShell(obj) {
  obj.traverse((c) => {
    if (c.isMesh) c.userData.xrayShell = true;
  });
  return obj;
}

export function tagCore(obj) {
  obj.traverse((c) => {
    if (c.isMesh) c.userData.xrayCore = true;
  });
  return obj;
}

export function tagLive(obj) {
  obj.traverse((c) => {
    if (c.isMesh) c.userData.liveEmissive = true;
  });
  return obj;
}

export function addMesh(parent, geo, mat, pos = [0, 0, 0], rot = [0, 0, 0]) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(pos[0], pos[1], pos[2]);
  m.rotation.set(rot[0], rot[1], rot[2]);
  parent.add(m);
  return m;
}

export function makeRoundedBoxGeo(w, h, d, radius = 0.08, smoothness = 3) {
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

export function addBentGullPin(parent, x, y, z, sideSign, mat) {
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

export function addHeaderStrip(parent, count, pos, horizontal = true, spacing = 0.088) {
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

export function addRJ45Port(parent, pos, rotY = 0) {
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
