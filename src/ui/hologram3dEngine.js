import * as THREE from 'three';
import { isLightTheme } from '../config/theme.js';
import { buildComponent3D } from './hologram3dModels.js';

let ctxState = null;
const _projVec = new THREE.Vector3();
const _faultColor = new THREE.Color(0xef4444);
const _accentColor = new THREE.Color('#22d3ee');

function ensureEngine() {
  if (ctxState) {
    return ctxState.failed ? null : ctxState;
  }
  if (typeof document === 'undefined') {
    ctxState = { failed: true };
    return null;
  }

  try {
    const domCanvas =
      typeof document.getElementById === 'function'
        ? document.getElementById('holo-3d-canvas')
        : null;
    const renderer = new THREE.WebGLRenderer({
      canvas: domCanvas || undefined,
      alpha: true,
      antialias: true,
      powerPreference: 'high-performance',
    });
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, 16 / 9, 0.1, 40);
    camera.position.set(0, 0, 5.6);

    const hemi = new THREE.HemisphereLight(0xd8f3ff, 0x0c2438, 1.15);
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.9);
    keyLight.position.set(3.5, 4.5, 4.8);
    const rimLight = new THREE.DirectionalLight(0x22d3ee, 1.45);
    rimLight.position.set(-4.2, 2.5, -3.5);
    const fillLight = new THREE.DirectionalLight(0x60a5fa, 0.72);
    fillLight.position.set(3.2, -2.2, -3.2);
    const underLight = new THREE.PointLight(0x22d3ee, 2.4, 12);
    underLight.position.set(0, -2.8, 1.6);

    scene.add(hemi, keyLight, rimLight, fillLight, underLight);

    const pivot = new THREE.Group();
    pivot.rotation.order = 'YXZ';
    scene.add(pivot);

    ctxState = {
      failed: false,
      domComposited: Boolean(
        typeof document.getElementById === 'function' && document.getElementById('holo-3d-canvas')
      ),
      renderer,
      scene,
      camera,
      hemi,
      fillLight,
      underLight,
      rimLight,
      pivot,
      models: new Map(),
      activeType: null,
      activeModel: null,
      width: 0,
      height: 0,
      dpr: 1,
    };
    return ctxState;
  } catch (err) {
    console.warn('WebGL 3D hologram fallback to 2D wireframe:', err);
    ctxState = { failed: true };
    return null;
  }
}

function getOrCreateModel(eng, type) {
  let model = eng.models.get(type);
  if (!model) {
    model = buildComponent3D(type);
    model.group.traverse((child) => {
      if (!child.isMesh || !child.material) return;
      const m = child.material;
      child.userData.origMat = {
        wireframe: Boolean(m.wireframe),
        transparent: Boolean(m.transparent),
        opacity: m.opacity ?? 1,
        depthWrite: m.depthWrite ?? true,
        emissiveHex: m.emissive ? m.emissive.getHex() : 0x000000,
        emissiveIntensity: m.emissiveIntensity ?? 1,
        colorHex: m.color ? m.color.getHex() : 0xffffff,
      };
    });
    eng.models.set(type, model);
  }
  return model;
}

function applyMaterialMode(model, xray, accentHex, telemetry) {
  const label = telemetry?.label || '';
  const overrideColor = telemetry?.overrideColor || '';
  const matKey = `${xray ? 1 : 0}|${accentHex || ''}|${label}|${overrideColor}`;
  if (model._lastMatKey === matKey) return;
  model._lastMatKey = matKey;

  const isFaulted = Boolean(overrideColor);
  const isPowered = label === 'LIVE / ACTIVE';
  _accentColor.set(accentHex || '#22d3ee');

  model.group.traverse((child) => {
    if (!child.isMesh || !child.material || !child.userData.origMat) return;
    const orig = child.userData.origMat;
    const mat = child.material;

    if (xray) {
      if (child.userData.xrayCore) {
        mat.wireframe = false;
        mat.transparent = false;
        mat.opacity = 1.0;
        mat.depthWrite = true;
        if (mat.color) mat.color.setHex(orig.colorHex);
        if (mat.emissive) {
          mat.emissive.copy(isFaulted ? _faultColor : _accentColor);
          mat.emissiveIntensity = 1.05;
        }
      } else {
        mat.wireframe = true;
        mat.transparent = true;
        mat.opacity = 0.28;
        mat.depthWrite = false;
        if (mat.color) mat.color.copy(_accentColor);
        if (mat.emissive) {
          mat.emissive.copy(_accentColor);
          mat.emissiveIntensity = 0.55;
        }
      }
      return;
    }

    // 3D Solid PBR mode
    mat.wireframe = orig.wireframe;
    mat.transparent = orig.transparent;
    mat.opacity = orig.opacity;
    mat.depthWrite = orig.depthWrite;
    if (mat.color) mat.color.setHex(orig.colorHex);
    if (mat.emissive) {
      if (isFaulted && child.userData.liveEmissive) {
        mat.emissive.setHex(0xef4444);
        mat.emissiveIntensity = 1.8;
      } else if (child.userData.liveEmissive) {
        mat.emissive.setHex(orig.emissiveHex);
        mat.emissiveIntensity = isPowered ? orig.emissiveIntensity * 1.45 : orig.emissiveIntensity * 0.45;
      } else {
        mat.emissive.setHex(orig.emissiveHex);
        mat.emissiveIntensity = orig.emissiveIntensity;
      }
    }
  });
}

export function clearComponent3D() {
  if (!ctxState || ctxState.failed || !ctxState.renderer) return;
  ctxState.renderer.clear();
}

export function renderComponent3D(type, width, height, state, timeMs, accentHex, telemetry) {
  const eng = ensureEngine();
  if (!eng || width <= 0 || height <= 0) return null;

  const dprCap = state.settings?.hologramDprCap ?? 1.25;
  const dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, dprCap) : 1;
  if (eng.width !== width || eng.height !== height || eng.dpr !== dpr) {
    eng.width = width;
    eng.height = height;
    eng.dpr = dpr;
    eng.renderer.setPixelRatio(dpr);
    eng.renderer.setSize(width, height, false);
    eng.camera.aspect = width / height;
    eng.camera.updateProjectionMatrix();
  }

  const glowOn = Boolean(state.settings?.glowEffects);
  const light = isLightTheme(state);
  eng.fillLight.visible = glowOn || light;
  eng.renderer.toneMappingExposure = light ? 1.3 : glowOn ? 1.22 : 1.15;

  const model = getOrCreateModel(eng, type);
  if (eng.activeType !== type) {
    if (eng.activeModel) {
      eng.pivot.remove(eng.activeModel.group);
    }
    eng.pivot.add(model.group);
    eng.activeModel = model;
    eng.activeType = type;
  }

  const h = state.hologram;
  const p = h.progress;
  const t = 1 - Math.pow(1 - p, 3);
  const xray = h.viewMode === 'wireframe';

  applyMaterialMode(model, xray, accentHex, telemetry);

  // Dynamic Stark under-glow & rim lighting
  if (telemetry?.overrideColor) {
    eng.underLight.color.set(telemetry.overrideColor);
    eng.rimLight.color.set(telemetry.overrideColor);
  } else {
    eng.underLight.color.set(accentHex || '#22d3ee');
    eng.rimLight.color.set('#22d3ee');
  }

  // Animate moving 3D sub-parts (e.g. DC motor propeller blades, PC cooling fans)
  const spinRate = telemetry?.label === 'LIVE / ACTIVE' ? 0.011 : 0.0028;
  for (const anim of model.animatedParts) {
    if (anim.kind === 'fanZ' && anim.object) {
      anim.object.rotation.z = -(timeMs * spinRate);
    }
  }

  // Align 3D model center cleanly with animated stage center (originX/Y -> stageCx/Cy + panX/Y)
  const stageCx = width * 0.5;
  const stageCy = height * 0.49;
  const modelCx = h.originX + (stageCx + h.panX - h.originX) * t;
  const modelCy = h.originY + (stageCy + h.panY - h.originY) * t;

  const halfHeightWorld = eng.camera.position.z * Math.tan((eng.camera.fov * Math.PI) / 360);
  const halfWidthWorld = halfHeightWorld * eng.camera.aspect;
  const bobWorldY = Math.sin(timeMs * 0.0024) * 0.055 * t;

  eng.pivot.position.set(
    ((modelCx - width * 0.5) / (width * 0.5)) * halfWidthWorld,
    -((modelCy - height * 0.5) / (height * 0.5)) * halfHeightWorld + bobWorldY,
    0
  );

  // Fit comfortably inside stage and scale cleanly with zoom & cubic ease-out reveal
  const stageFitScale = Math.min(1.02, Math.max(0.72, Math.min(width, height) / 760));
  const s = (0.14 + 0.86 * t) * h.zoom * stageFitScale;
  eng.pivot.scale.set(s, s, s);
  eng.pivot.rotation.set(h.rotX, h.rotY, h.roll);
  eng.pivot.updateMatrixWorld(true);

  // Smooth 3D Head-Tracking Parallax ("real physical hologram in space")
  const parallaxOn =
    state.settings?.holoHeadParallax !== false &&
    state.settings?.operatorLockMode === 'biometric' &&
    state.subject?.operatorPresent;
  const targetCamX = parallaxOn ? (state.subject.parallaxX || 0) * 0.78 : 0;
  const targetCamY = parallaxOn ? (state.subject.parallaxY || 0) * 0.52 : 0;
  eng.camera.position.x += (targetCamX - eng.camera.position.x) * 0.14;
  eng.camera.position.y += (targetCamY - eng.camera.position.y) * 0.14;
  eng.camera.position.z = 5.6;
  eng.camera.lookAt(0, 0, 0);
  eng.camera.updateMatrixWorld(true);

  eng.renderer.render(eng.scene, eng.camera);

  const projectAnchor = (anchorPt) => {
    _projVec.set(anchorPt[0], anchorPt[1], anchorPt[2]).applyMatrix4(eng.pivot.matrixWorld);
    _projVec.project(eng.camera);
    return {
      x: (_projVec.x * 0.5 + 0.5) * width,
      y: (-_projVec.y * 0.5 + 0.5) * height,
      z: _projVec.z,
      scale: 1,
    };
  };

  return {
    canvas: eng.renderer.domElement,
    domComposited: eng.domComposited,
    calloutAnchors: model.calloutAnchors,
    projectAnchor,
    modelCx,
    modelCy,
  };
}
