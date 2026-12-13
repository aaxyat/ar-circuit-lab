import * as THREE from 'three';
import {
  addBentGullPin,
  addHeaderStrip,
  addMesh,
  createCanvasTexture,
  makeGlass,
  makeMat,
  makeMetal,
  makeRoundedBoxGeo,
  tagCore,
  tagLive,
  tagShell,
} from './materials.js';

export function buildPushButton() {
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

export function buildPirSensor() {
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

export function buildTempSensor() {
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

export function buildNpnTransistor() {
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

export function buildResistor220() {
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

export function buildLedBulb() {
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

export function buildDcMotor() {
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

export function buildPiezoBuzzer() {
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
