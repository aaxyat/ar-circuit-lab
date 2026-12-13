import { COMPONENT_DEFS } from './config/components.js';
import { AudioEngine } from './core/audio.js';
import { HandTracker } from './core/handTracker.js';
import { runSimulation } from './core/simulation.js';
import {
  HUD_HEIGHT,
  PIN_HIT_RADIUS,
  TRAY_WIDTH,
  addWire,
  canConnectPins,
  clearBoard,
  createNode,
  getNodeById,
  getPinWorldPos,
  getTrashZoneRect,
  loadPreset,
  removeNode,
  removeWire,
  resetCamera,
  screenToWorld,
  state,
  worldToScreen,
  zoomAtPoint,
} from './state.js';
import { evalCubicBezier, getWireArchDir, getWireCurvePoints, renderScene } from './ui/renderer.js';
import {
  HOLO_COLLAPSE_ZOOM,
  HOLO_MAX_SPIN_VEL,
  HOLO_MAX_ZOOM,
  HOLO_MIN_ZOOM,
  computeFlickVelocity,
  preloadHologramImages,
  updateHologramAnimation,
} from './ui/hologram.js';
import { clearComponent3D } from './ui/hologram3dEngine.js';
import { GuideController } from './ui/guide.js';
import { SettingsController } from './ui/settingsPanel.js';
import {
  clampTrayScroll,
  getTrayCardAt,
  handleTrayHoverScroll,
  isPointInTray,
  updateTrayPhysics,
} from './ui/tray.js';

const canvas = document.getElementById('lab-canvas');
const ctx =
  canvas.getContext('2d', { alpha: true, desynchronized: true }) || canvas.getContext('2d');
const videoEl = document.getElementById('webcam');

const btnModeWorkbench = document.getElementById('btn-mode-workbench');
const btnModeAr = document.getElementById('btn-mode-ar');
const presetSelect = document.getElementById('preset-select');
const btnClear = document.getElementById('btn-clear');
const btnGestures = document.getElementById('btn-gestures');
const btnMute = document.getElementById('btn-mute');
const btnZoomOut = document.getElementById('btn-zoom-out');
const btnZoomReset = document.getElementById('btn-zoom-reset');
const btnZoomIn = document.getElementById('btn-zoom-in');
const statusDot = document.getElementById('status-dot');
const statusText = document.getElementById('status-text');
const fpsText = document.getElementById('fps-text');
const alertBanner = document.getElementById('alert-banner');
const alertMessage = document.getElementById('alert-message');
const btnCutFaults = document.getElementById('btn-cut-faults');
const loadingOverlay = document.getElementById('loading-overlay');
const loadingStatus = document.getElementById('loading-status');
const btnMouseOnly = document.getElementById('btn-mouse-only');
const sleepOverlay = document.getElementById('sleep-overlay');
const btnWakeCamera = document.getElementById('btn-wake-camera');

let lastActivityMs = performance.now();
let preSleepViewMode = 'ar';

function markUserActivity() {
  lastActivityMs = performance.now();
}

async function wakeCameraFromSleep() {
  if (!state.tracker.cameraSleeping) return;
  lastActivityMs = performance.now();
  const ok = await tracker.wakeCamera();
  if (ok) {
    setViewMode(preSleepViewMode || 'ar');
  }
}

const audio = new AudioEngine();

const guide = new GuideController(
  {
    toggleBtn: document.getElementById('btn-guide'),
    panel: document.getElementById('guide-panel'),
    counter: document.getElementById('guide-counter'),
    statusPill: document.getElementById('guide-status'),
    hideBtn: document.getElementById('guide-hide'),
    title: document.getElementById('guide-title'),
    desc: document.getElementById('guide-desc'),
    tipBox: document.getElementById('guide-tip-box'),
    tipText: document.getElementById('guide-tip-text'),
    prevBtn: document.getElementById('guide-prev'),
    loadSetupBtn: document.getElementById('guide-load'),
    nextBtn: document.getElementById('guide-next'),
  },
  {
    onLoadPreset: (key) => {
      audio.unlock();
      presetSelect.value = key;
      loadPreset(key, state.width, state.height);
      guide.setPresetTip(key);
      audio.playSnapClick();
    },
    onMissionComplete: () => {
      audio.playSnapClick();
    },
  }
);

function resizeCanvas() {
  const dprCap = state.settings?.canvasDprCap ?? 1.5;
  const dpr = Math.min(window.devicePixelRatio || 1, dprCap);
  state.width = window.innerWidth;
  state.height = window.innerHeight;
  canvas.width = Math.floor(state.width * dpr);
  canvas.height = Math.floor(state.height * dpr);
  canvas.style.width = `${state.width}px`;
  canvas.style.height = `${state.height}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function setViewMode(mode) {
  if (mode === 'ar' && !state.tracker.cameraActive) {
    state.viewMode = 'workbench';
  } else {
    state.viewMode = mode;
  }
  btnModeWorkbench.classList.toggle('active', state.viewMode === 'workbench');
  btnModeAr.classList.toggle('active', state.viewMode === 'ar');
}

const tracker = new HandTracker(videoEl, canvas, state, {
  onStatusChange: (msg) => {
    loadingStatus.textContent = msg;
  },
  onReady: ({ mode }) => {
    loadingOverlay.classList.add('hidden');
    if (mode === 'hand') {
      setViewMode('ar');
    } else {
      setViewMode('workbench');
    }
  },
  onUserGesture: () => {
    audio.unlock();
  },
});

function applySettings(changedKeys = []) {
  const s = state.settings;
  document.body.classList.toggle('fx-glass-hud', Boolean(s.glassHud));
  document.documentElement.style.setProperty('--ar-brightness', String(s.arBrightness));

  if (changedKeys.includes('canvasDprCap')) {
    resizeCanvas();
  }
  if (changedKeys.includes('cameraRes') && state.tracker.cameraActive) {
    tracker.applyCameraResolution();
  }
  if (changedKeys.includes('operatorLockMode')) {
    tracker.resetOperatorLock();
  }
  if (s.particleDensity === 'off') {
    state.particles.length = 0;
  }
}

const settingsPanel = new SettingsController(
  {
    toggleBtn: document.getElementById('btn-settings'),
    tierPill: document.getElementById('settings-tier-pill'),
    panel: document.getElementById('settings-panel'),
    profileBadge: document.getElementById('settings-profile-badge'),
    closeBtn: document.getElementById('settings-close'),
    profileLowBtn: document.getElementById('btn-profile-low'),
    profileHighBtn: document.getElementById('btn-profile-high'),
    profileDesc: document.getElementById('settings-profile-desc'),
    canvasDpr: document.getElementById('set-canvas-dpr'),
    holoDpr: document.getElementById('set-holo-dpr'),
    particles: document.getElementById('set-particles'),
    glow: document.getElementById('set-glow'),
    glassHud: document.getElementById('set-glass-hud'),
    holoScanlines: document.getElementById('set-holo-scanlines'),
    showGrid: document.getElementById('set-show-grid'),
    cameraRes: document.getElementById('set-camera-res'),
    trackRate: document.getElementById('set-track-rate'),
    trackWidth: document.getElementById('set-track-width'),
    arBrightness: document.getElementById('set-ar-brightness'),
    valArBrightness: document.getElementById('val-ar-brightness'),
    handSmoothing: document.getElementById('set-hand-smoothing'),
    valHandSmoothing: document.getElementById('val-hand-smoothing'),
    operatorLock: document.getElementById('set-operator-lock'),
    crowdSize: document.getElementById('set-crowd-size'),
    valCrowdSize: document.getElementById('val-crowd-size'),
    idleSleep: document.getElementById('set-idle-sleep'),
    relockBtn: document.getElementById('btn-relock-operator'),
    twoHand: document.getElementById('set-two-hand'),
    holoRotate: document.getElementById('set-holo-rotate'),
    liveSummary: document.getElementById('settings-live-summary'),
    resetBtn: document.getElementById('settings-reset-btn'),
  },
  state,
  {
    onSettingsChanged: (changedKeys) => {
      audio.unlock();
      applySettings(changedKeys);
    },
    onRelockOperator: () => {
      audio.unlock();
      tracker.resetOperatorLock();
      audio.playToggleClick(false);
    },
  }
);

btnModeWorkbench.addEventListener('click', () => {
  audio.unlock();
  setViewMode('workbench');
});

btnModeAr.addEventListener('click', async () => {
  audio.unlock();
  if (!state.tracker.cameraActive) {
    const ok = await tracker.enableArCamera();
    if (!ok) {
      state.tracker.statusText = 'No camera connected';
      setViewMode('workbench');
      return;
    }
  }
  setViewMode('ar');
});

presetSelect.addEventListener('change', (e) => {
  audio.unlock();
  const key = e.target.value;
  if (key) {
    loadPreset(key, state.width, state.height);
    guide.setPresetTip(key);
    audio.playSnapClick();
  }
});

btnClear.addEventListener('click', () => {
  audio.unlock();
  clearBoard();
  presetSelect.value = '';
  guide.setPresetTip(null);
  audio.playWireDelete();
});

btnMute.addEventListener('click', () => {
  state.muted = !state.muted;
  audio.setMuted(state.muted);
  if (!state.muted) audio.unlock();
  btnMute.textContent = state.muted ? 'Audio muted' : 'Audio on';
  btnMute.classList.toggle('muted', state.muted);
});

btnGestures.addEventListener('click', () => {
  audio.unlock();
  state.tracker.gesturesEnabled = !state.tracker.gesturesEnabled;
  btnGestures.textContent = state.tracker.gesturesEnabled ? 'Gestures on' : 'Gestures off';
  btnGestures.classList.toggle('active', state.tracker.gesturesEnabled);
  document.body.classList.toggle(
    'mouse-mode',
    !state.tracker.gesturesEnabled || state.tracker.mouseOnly
  );
  audio.playToggleClick(state.tracker.gesturesEnabled);
});

btnCutFaults.addEventListener('click', () => {
  audio.unlock();
  const faultWires = state.wires.filter((w) => w.sim.shorted || w.sim.storm);
  if (faultWires.length === 0) return;
  for (const w of faultWires) {
    removeWire(w.id);
  }
  audio.playWireDelete();
});

btnMouseOnly.addEventListener('click', () => {
  audio.unlock();
  tracker.enableMouseFallback('Mouse mode');
});

btnWakeCamera?.addEventListener('click', (e) => {
  e.stopPropagation();
  audio.unlock();
  wakeCameraFromSleep();
});

for (const ev of ['pointermove', 'pointerdown', 'wheel', 'touchstart']) {
  window.addEventListener(
    ev,
    () => {
      markUserActivity();
      if (state.tracker.cameraSleeping && ev !== 'pointermove') {
        audio.unlock();
        wakeCameraFromSleep();
      }
    },
    { passive: true }
  );
}

function getWorkspaceCenter() {
  return {
    x: (state.width - TRAY_WIDTH) / 2,
    y: HUD_HEIGHT + (state.height - HUD_HEIGHT) / 2,
  };
}

btnZoomIn.addEventListener('click', () => {
  audio.unlock();
  const center = getWorkspaceCenter();
  zoomAtPoint(state.camera.zoom + 0.15, center.x, center.y);
});

btnZoomOut.addEventListener('click', () => {
  audio.unlock();
  const center = getWorkspaceCenter();
  zoomAtPoint(state.camera.zoom - 0.15, center.x, center.y);
});

btnZoomReset.addEventListener('click', () => {
  audio.unlock();
  resetCamera();
});

let shiftHeld = false;
window.addEventListener('keyup', (e) => {
  if (e.key === 'Shift') shiftHeld = false;
});
window.addEventListener('blur', () => {
  shiftHeld = false;
});

window.addEventListener('keydown', (e) => {
  markUserActivity();
  if (state.tracker.cameraSleeping) {
    audio.unlock();
    wakeCameraFromSleep();
    return;
  }
  if (e.key === 'Shift') shiftHeld = true;
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
  if (e.key === 'Escape') {
    if (state.hologram.active && !state.hologram.closing) {
      closeHologram();
      return;
    }
    if (settingsPanel.isOpen()) {
      settingsPanel.setOpen(false);
      return;
    }
  }
  if (e.code === 'KeyL') {
    audio.unlock();
    tracker.resetOperatorLock();
    audio.playToggleClick(false);
    return;
  }
  if (e.code === 'KeyH') {
    if (state.hologram.active && !state.hologram.closing) {
      closeHologram();
    } else if (state.cursor.visible && !isPointInTray(state, state.cursor.x, state.cursor.y)) {
      const target = findNodeNearScreenPoint(state.cursor.x, state.cursor.y, 44);
      if (target) openHologram(target);
    }
    return;
  }
  if (state.hologram.active && !state.hologram.closing) {
    if (e.key === '+' || e.key === '=') {
      state.hologram.targetZoom = Math.min(HOLO_MAX_ZOOM, state.hologram.targetZoom * 1.18);
      audio.playHoloServo(state.hologram.targetZoom);
    } else if (e.key === '-' || e.key === '_') {
      state.hologram.targetZoom = Math.max(HOLO_MIN_ZOOM, state.hologram.targetZoom / 1.18);
      audio.playHoloServo(state.hologram.targetZoom);
    } else if (e.key === '0' || e.code === 'KeyR') {
      resetHologramView();
      audio.playHoloServo(1);
    } else if (e.key === 'ArrowLeft') {
      state.hologram.rotY = (state.hologram.rotY - 0.22) % (Math.PI * 2);
    } else if (e.key === 'ArrowRight') {
      state.hologram.rotY = (state.hologram.rotY + 0.22) % (Math.PI * 2);
    } else if (e.key === 'ArrowUp') {
      state.hologram.rotX = Math.max(-1.25, state.hologram.rotX - 0.14);
    } else if (e.key === 'ArrowDown') {
      state.hologram.rotX = Math.min(1.25, state.hologram.rotX + 0.14);
    }
    return;
  }
  const center = getWorkspaceCenter();
  if (e.key === '+' || e.key === '=') {
    zoomAtPoint(state.camera.zoom + 0.15, center.x, center.y);
  } else if (e.key === '-' || e.key === '_') {
    zoomAtPoint(state.camera.zoom - 0.15, center.x, center.y);
  } else if (e.key === '0') {
    resetCamera();
  }
});

canvas.addEventListener('dblclick', (e) => {
  if (state.hologram.active) return;
  const rect = canvas.getBoundingClientRect();
  const sx = e.clientX - rect.left;
  const sy = e.clientY - rect.top;
  if (isPointInTray(state, sx, sy)) return;
  const w = screenToWorld(sx, sy);
  const node = findNodeAt(w.x, w.y);
  if (node) {
    audio.unlock();
    openHologram(node);
  }
});

canvas.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  const rect = canvas.getBoundingClientRect();
  const sx = e.clientX - rect.left;
  const sy = e.clientY - rect.top;
  if (isPointInTray(state, sx, sy)) return;
  const w = screenToWorld(sx, sy);
  const wireId = findWireAlongCurve(w.x, w.y, 18 / state.camera.zoom);
  if (wireId) {
    removeWire(wireId);
    audio.playWireDelete();
  }
});

function findClosestPin(x, y, maxDist, wireStart = null) {
  let best = null;
  let bestDist = maxDist;

  for (const node of state.nodes) {
    const def = COMPONENT_DEFS[node.type];
    if (!def) continue;
    for (const pin of def.pins) {
      if (wireStart && !canConnectPins(wireStart.nodeId, wireStart.pinId, node.id, pin.id)) {
        continue;
      }
      const px = node.x + pin.dx;
      const py = node.y + pin.dy;
      const d = Math.hypot(x - px, y - py);
      if (d <= bestDist) {
        bestDist = d;
        best = {
          nodeId: node.id,
          pinId: pin.id,
          pinType: pin.kind,
          x: px,
          y: py,
          dist: d,
        };
      }
    }
  }
  return best;
}

function findHoveredWireMidpoint(x, y, maxDist = 22) {
  let best = null;
  let bestDist = maxDist;
  for (const wire of state.wires) {
    const n1 = getNodeById(wire.fromNodeId);
    const n2 = getNodeById(wire.toNodeId);
    if (!n1 || !n2) continue;
    const p1 = getPinWorldPos(n1, wire.fromPinId);
    const p2 = getPinWorldPos(n2, wire.toPinId);
    if (!p1 || !p2) continue;
    const mid = evalCubicBezier(
      getWireCurvePoints(p1.x, p1.y, p2.x, p2.y, getWireArchDir(p1, p2)),
      0.5
    );
    const d = Math.hypot(x - mid.x, y - mid.y);
    if (d <= bestDist) {
      bestDist = d;
      best = { id: wire.id, dist: d };
    }
  }
  return best;
}

function findWireAlongCurve(x, y, maxDist = 16) {
  let bestId = null;
  let bestDist = maxDist;
  for (const wire of state.wires) {
    const n1 = getNodeById(wire.fromNodeId);
    const n2 = getNodeById(wire.toNodeId);
    if (!n1 || !n2) continue;
    const p1 = getPinWorldPos(n1, wire.fromPinId);
    const p2 = getPinWorldPos(n2, wire.toPinId);
    if (!p1 || !p2) continue;
    const curve = getWireCurvePoints(p1.x, p1.y, p2.x, p2.y, getWireArchDir(p1, p2));
    for (let s = 1; s <= 11; s++) {
      const pt = evalCubicBezier(curve, s / 12);
      const d = Math.hypot(x - pt.x, y - pt.y);
      if (d <= bestDist) {
        bestDist = d;
        bestId = wire.id;
      }
    }
  }
  return bestId;
}

function findNodeAt(x, y) {
  for (let i = state.nodes.length - 1; i >= 0; i--) {
    const node = state.nodes[i];
    const def = COMPONENT_DEFS[node.type];
    if (!def) continue;
    const hw = def.w / 2 + 8;
    const hh = def.h / 2 + 8;
    if (x >= node.x - hw && x <= node.x + hw && y >= node.y - hh && y <= node.y + hh) {
      return node;
    }
  }
  return null;
}

function findNodeUnderCentralCircle(cx, cy, circleRadius = 48) {
  let best = null;
  let bestDist = Infinity;
  for (let i = state.nodes.length - 1; i >= 0; i--) {
    const node = state.nodes[i];
    const def = COMPONENT_DEFS[node.type];
    if (!def) continue;
    const pos = worldToScreen(node.x, node.y);
    const hw = (def.w * state.camera.zoom) / 2 + circleRadius;
    const hh = (def.h * state.camera.zoom) / 2 + circleRadius;
    if (cx >= pos.x - hw && cx <= pos.x + hw && cy >= pos.y - hh && cy <= pos.y + hh) {
      const d = Math.hypot(pos.x - cx, pos.y - cy);
      if (d < bestDist) {
        bestDist = d;
        best = node;
      }
    }
  }
  return best;
}

let lockedTwoHandNodeId = null;
const lastInspectHoverMs = [0, 0];

function getInspectButtonRect(node) {
  const def = COMPONENT_DEFS[node.type];
  if (!def) return { x: 0, y: 0, w: 0, h: 0 };
  const zoom = state.camera.zoom;
  const pos = worldToScreen(node.x, node.y);
  const hasTopPins = def.pins.some((p) => p.dy < -def.h / 4);
  const w = 54;
  const h = 24;
  const rawX = pos.x + (def.w * zoom) / 2 - 26;
  const rawY = pos.y - (def.h * zoom) / 2 - (hasTopPins ? 48 : 28);
  const maxX = Math.max(8, state.width - TRAY_WIDTH - 62);
  const maxY = Math.max(HUD_HEIGHT + 8, state.height - 32);
  return {
    x: Math.max(8, Math.min(maxX, rawX)),
    y: Math.max(HUD_HEIGHT + 8, Math.min(maxY, rawY)),
    w,
    h,
  };
}

function findNodeNearScreenHand(hx, hy, pad = 24) {
  let best = null;
  let bestDist = Infinity;
  for (let i = state.nodes.length - 1; i >= 0; i--) {
    const node = state.nodes[i];
    const def = COMPONENT_DEFS[node.type];
    if (!def) continue;
    const pos = worldToScreen(node.x, node.y);
    const hw = (def.w * state.camera.zoom) / 2 + pad;
    const hh = (def.h * state.camera.zoom) / 2 + pad;
    if (hx >= pos.x - hw && hx <= pos.x + hw && hy >= pos.y - hh && hy <= pos.y + hh) {
      const d = Math.hypot(pos.x - hx, pos.y - hy);
      if (d < bestDist) {
        bestDist = d;
        best = node;
      }
    }
  }
  return best;
}

function findTwoHandTargetNode(twoHand) {
  const centerNode = findNodeUnderCentralCircle(twoHand.centerX, twoHand.centerY, 76);
  if (centerNode) return centerNode;

  const nodeA = findNodeNearScreenHand(twoHand.handA.x, twoHand.handA.y, 24);
  const nodeB = findNodeNearScreenHand(twoHand.handB.x, twoHand.handB.y, 24);
  if (nodeA && nodeB) {
    if (nodeA.id === nodeB.id) return nodeA;
    const posA = worldToScreen(nodeA.x, nodeA.y);
    const posB = worldToScreen(nodeB.x, nodeB.y);
    const dA = Math.hypot(posA.x - twoHand.centerX, posA.y - twoHand.centerY);
    const dB = Math.hypot(posB.x - twoHand.centerX, posB.y - twoHand.centerY);
    return dA <= dB ? nodeA : nodeB;
  }
  if (nodeA) return nodeA;
  if (nodeB) return nodeB;

  if (state.cursor.hoveredNodeId) {
    const hovered = getNodeById(state.cursor.hoveredNodeId);
    if (hovered) {
      const pos = worldToScreen(hovered.x, hovered.y);
      if (Math.hypot(pos.x - twoHand.centerX, pos.y - twoHand.centerY) <= 180) {
        return hovered;
      }
    }
  }
  return null;
}

function findNodeNearScreenPoint(sx, sy, pad = 64) {
  const w = screenToWorld(sx, sy);
  for (let i = state.nodes.length - 1; i >= 0; i--) {
    const node = state.nodes[i];
    const def = COMPONENT_DEFS[node.type];
    if (!def) continue;
    const hw = def.w / 2 + pad;
    const hh = def.h / 2 + pad;
    if (w.x >= node.x - hw && w.x <= node.x + hw && w.y >= node.y - hh && w.y <= node.y + hh) {
      return node;
    }
  }

  let best = null;
  let bestDist = 170;
  for (const node of state.nodes) {
    const pos = worldToScreen(node.x, node.y);
    const d = Math.hypot(pos.x - sx, pos.y - sy);
    if (d <= bestDist) {
      bestDist = d;
      best = node;
    }
  }
  if (best) return best;

  return state.cursor.hoveredNodeId ? getNodeById(state.cursor.hoveredNodeId) : null;
}

const holoDragSamples = [];
const holoAirSamples = [];

function resetHologramView() {
  const h = state.hologram;
  h.zoom = 1;
  h.targetZoom = 1;
  h.rotY = 0.45;
  h.rotX = 0.22;
  h.roll = 0;
  h.panX = 0;
  h.panY = 0;
  h.manualSpinVel = 0;
  h.manualPitchVel = 0;
  h.lastFlickMs = 0;
  h.draggingSpin = false;
  holoDragSamples.length = 0;
  holoAirSamples.length = 0;
}

function openHologram(node) {
  if (!node) return;
  settingsPanel.setOpen(false);
  const origin = worldToScreen(node.x, node.y);
  lockedTwoHandNodeId = null;
  tracker.resetTwoHandCalipers?.();
  for (const h of state.hands) {
    resetInteraction(h.interaction);
  }
  state.wireSplice.active = false;
  resetHologramView();
  state.hologram.active = true;
  state.hologram.closing = false;
  state.hologram.openedAtMs = performance.now();
  state.hologram.viewMode = 'photo';
  state.hologram.nodeId = node.id;
  state.hologram.componentType = node.type;
  state.hologram.originX = origin.x;
  state.hologram.originY = origin.y;
  state.hologram.progress = 0.01;
  document.body.classList.add('hologram-open');
  audio.playHologramOpen();
}

function closeHologram() {
  if (!state.hologram.active || state.hologram.closing) return;
  state.hologram.closing = true;
  state.hologram.closedAtMs = performance.now();
  state.hologram.draggingSpin = false;
  holoDragSamples.length = 0;
  holoAirSamples.length = 0;
  audio.playHologramClose();
}

function pointInHudRect(rect, x, y, pad = 10) {
  return (
    rect &&
    rect.w > 0 &&
    x >= rect.x - pad &&
    x <= rect.x + rect.w + pad &&
    y >= rect.y - pad &&
    y <= rect.y + rect.h + pad
  );
}

function handleHologramInteraction(dtSec, wheelDeltaY = 0, nowMs = performance.now()) {
  const h = state.hologram;
  const c =
    state.hands.find((x) => x.visible && x.pinching) ||
    state.hands.find((x) => x.visible) ||
    state.cursor;
  const th = state.twoHand;

  h.closeHovered = c.visible && pointInHudRect(h.closeBtnRect, c.x, c.y);
  h.modeHovered = c.visible && pointInHudRect(h.modeBtnRect, c.x, c.y);
  h.zoomOutHovered = c.visible && pointInHudRect(h.zoomOutBtnRect, c.x, c.y);
  h.zoomInHovered = c.visible && pointInHudRect(h.zoomInBtnRect, c.x, c.y);
  h.resetHovered = c.visible && pointInHudRect(h.resetBtnRect, c.x, c.y);

  if (wheelDeltaY !== 0) {
    h.targetZoom = Math.max(
      HOLO_MIN_ZOOM,
      Math.min(HOLO_MAX_ZOOM, h.targetZoom * Math.exp(-wheelDeltaY * 0.0016))
    );
    audio.playHoloServo(h.targetZoom);
  }

  if (c.justPinched) {
    if (h.zoomOutHovered) {
      h.targetZoom = Math.max(HOLO_MIN_ZOOM, h.targetZoom / 1.2);
      audio.playHoloServo(h.targetZoom);
      return;
    }
    if (h.zoomInHovered) {
      h.targetZoom = Math.min(HOLO_MAX_ZOOM, h.targetZoom * 1.2);
      audio.playHoloServo(h.targetZoom);
      return;
    }
    if (h.resetHovered) {
      resetHologramView();
      audio.playHoloServo(1);
      return;
    }
    if (h.modeHovered) {
      h.viewMode = h.viewMode === 'photo' ? 'wireframe' : 'photo';
      audio.playToggleClick(h.viewMode === 'photo');
      return;
    }
    if (h.closeHovered) {
      closeHologram();
      return;
    }
  }

  const settled = nowMs - h.openedAtMs >= 500 && h.progress >= 0.82;

  if (th.bothPinching) {
    h.draggingSpin = false;
    h.manualSpinVel = 0;
    h.manualPitchVel = 0;
    holoDragSamples.length = 0;
    holoAirSamples.length = 0;
    if (!settled) {
      return;
    }
    h.targetZoom = Math.max(0.42, Math.min(HOLO_MAX_ZOOM, h.targetZoom * th.scaleRatio));
    h.roll += th.deltaAngle;
    h.panX = Math.max(-240, Math.min(240, h.panX + th.deltaCenterX * 0.45));
    h.panY = Math.max(-160, Math.min(160, h.panY + th.deltaCenterY * 0.45));
    if (Math.abs(th.scaleRatio - 1) > 0.015) {
      audio.playHoloServo(h.targetZoom);
    }
    if (
      (h.targetZoom <= 0.72 &&
        (th.collapseDelta >= 68 || (th.distance <= 115 && th.collapseDelta >= 44))) ||
      (h.targetZoom <= HOLO_COLLAPSE_ZOOM && th.collapseDelta >= 32) ||
      (h.targetZoom <= 1.15 && th.collapseDelta >= 85 && th.distance <= 125)
    ) {
      closeHologram();
    }
    return;
  }

  if (th.active) {
    holoAirSamples.length = 0;
  }

  if (settled && th.openCollapseActive && th.justPinchedIn && h.targetZoom <= 1.2) {
    closeHologram();
    return;
  }

  const anyHudHovered =
    h.closeHovered || h.modeHovered || h.zoomOutHovered || h.zoomInHovered || h.resetHovered;

  if (c.justPinched && c.visible && !anyHudHovered) {
    h.draggingSpin = true;
    h.lastDragX = c.x;
    h.lastDragY = c.y;
    h.manualSpinVel = 0;
    h.manualPitchVel = 0;
    holoDragSamples.length = 0;
    holoDragSamples.push({ x: c.x, y: c.y, t: nowMs });
    holoAirSamples.length = 0;
  } else if (h.draggingSpin && c.pinching) {
    const dx = c.x - h.lastDragX;
    const dy = c.y - h.lastDragY;
    h.lastDragX = c.x;
    h.lastDragY = c.y;
    if (shiftHeld) {
      h.roll += dx * 0.01;
    } else {
      const deltaRot = dx * 0.013;
      const deltaPitch = dy * 0.009;
      h.rotY = (h.rotY + deltaRot) % (Math.PI * 2);
      h.rotX = Math.max(-1.25, Math.min(1.25, h.rotX + deltaPitch));
    }
    holoDragSamples.push({ x: c.x, y: c.y, t: nowMs });
    const trimAt = nowMs - 140;
    while (holoDragSamples.length > 0 && holoDragSamples[0].t < trimAt) {
      holoDragSamples.shift();
    }
  } else if (h.draggingSpin) {
    h.draggingSpin = false;
    const flick = computeFlickVelocity(holoDragSamples, nowMs, 110);
    if (!shiftHeld && flick.valid && flick.speed >= 180 && flick.dist >= 12) {
      h.manualSpinVel = Math.max(
        -HOLO_MAX_SPIN_VEL,
        Math.min(HOLO_MAX_SPIN_VEL, flick.vx * 0.0155)
      );
      h.manualPitchVel = Math.max(-7, Math.min(7, flick.vy * 0.0085));
      if (Math.abs(h.manualSpinVel) >= 3.0) {
        audio.playHoloFlick(Math.min(1, Math.abs(h.manualSpinVel) / 14), nowMs);
      }
    } else {
      h.manualSpinVel = 0;
      h.manualPitchVel = 0;
    }
    holoDragSamples.length = 0;
  } else if (
    !h.draggingSpin &&
    !c.pinching &&
    !th.active &&
    settled &&
    c.visible &&
    c.source === 'hand' &&
    !anyHudHovered
  ) {
    if (c.y >= 100 && c.y <= state.height - 155) {
      holoAirSamples.push({ x: c.x, y: c.y, t: nowMs });
      const trimAt = nowMs - 140;
      while (holoAirSamples.length > 0 && holoAirSamples[0].t < trimAt) {
        holoAirSamples.shift();
      }
      const air = computeFlickVelocity(holoAirSamples, nowMs, 110);
      if (
        nowMs - h.lastFlickMs >= 260 &&
        air.valid &&
        air.speed >= 680 &&
        air.dist >= 55 &&
        air.straightness >= 0.72
      ) {
        const impYaw = Math.max(-15, Math.min(15, air.vx * 0.0125));
        const impPitch = Math.max(-4.5, Math.min(4.5, air.vy * 0.0055));
        if (Math.sign(h.manualSpinVel) === Math.sign(impYaw) && h.manualSpinVel !== 0) {
          h.manualSpinVel = Math.max(
            -HOLO_MAX_SPIN_VEL,
            Math.min(HOLO_MAX_SPIN_VEL, h.manualSpinVel * 0.45 + impYaw)
          );
        } else {
          h.manualSpinVel = impYaw;
        }
        h.manualPitchVel = impPitch;
        h.lastFlickMs = nowMs;
        holoAirSamples.length = 0;
        audio.playHoloFlick(Math.min(1, Math.abs(h.manualSpinVel) / 14), nowMs);
      }
    } else {
      holoAirSamples.length = 0;
    }
  }
}

function updateHoverTargetsForHand(c, nowMs = performance.now()) {
  c.hoveredPin = null;
  c.hoveredWireId = null;
  c.hoveredNodeId = null;
  c.hoveredInspectNodeId = null;
  const idx = c.id || 0;

  if (!c.visible || isPointInTray(state, c.x, c.y)) {
    c.inspectButtonNodeId = null;
    c.inspectButtonRect = { x: 0, y: 0, w: 0, h: 0 };
    return;
  }

  if (c.interaction.mode === 'idle' && c.inspectButtonNodeId && c.inspectButtonRect.w > 0) {
    const rect = c.inspectButtonRect;
    const pad = 10;
    const inspectNode = getNodeById(c.inspectButtonNodeId);
    if (
      inspectNode &&
      c.x >= rect.x - pad &&
      c.x <= rect.x + rect.w + pad &&
      c.y >= rect.y - pad &&
      c.y <= rect.y + rect.h + pad
    ) {
      c.inspectButtonRect = getInspectButtonRect(inspectNode);
      c.hoveredInspectNodeId = inspectNode.id;
      lastInspectHoverMs[idx] = nowMs;
      return;
    }
  }

  const w = screenToWorld(c.x, c.y);
  const invZ = 1 / state.camera.zoom;

  const pinHit = findClosestPin(w.x, w.y, PIN_HIT_RADIUS * invZ);
  const wireMid = findHoveredWireMidpoint(w.x, w.y, 20 * invZ);

  // Prefer wire midpoint handle when directly targeted (so short wires like P3-P4 can always be cut)
  if (wireMid && (!pinHit || wireMid.dist <= pinHit.dist + 4 * invZ)) {
    c.hoveredWireId = wireMid.id;
  } else if (pinHit) {
    c.hoveredPin = pinHit;
  } else {
    const node = findNodeAt(w.x, w.y);
    if (node) c.hoveredNodeId = node.id;
  }

  if (c.hoveredNodeId) {
    const node = getNodeById(c.hoveredNodeId);
    if (node) {
      c.inspectButtonNodeId = node.id;
      c.inspectButtonRect = getInspectButtonRect(node);
      lastInspectHoverMs[idx] = nowMs;
      return;
    }
  }

  const prevNode = c.inspectButtonNodeId ? getNodeById(c.inspectButtonNodeId) : null;
  if (prevNode && c.interaction.mode === 'idle' && nowMs - lastInspectHoverMs[idx] <= 280) {
    c.inspectButtonRect = getInspectButtonRect(prevNode);
  } else {
    c.inspectButtonNodeId = null;
    c.inspectButtonRect = { x: 0, y: 0, w: 0, h: 0 };
  }
}

function updateHoverTargets(nowMs = performance.now()) {
  for (const hand of state.hands) {
    updateHoverTargetsForHand(hand, nowMs);
  }
}

function handleInteractiveSensors(nowMs) {
  for (const node of state.nodes) {
    if (node.type === 'pir_sensor' && node.state.active && node.state.pirHoldUntil > 0) {
      if (nowMs > node.state.pirHoldUntil) {
        node.state.active = false;
        node.state.pirHoldUntil = 0;
        state.dirtySimulation = true;
      }
    }
  }

  for (const c of state.hands) {
    if (!c.visible || c.pinching || c.fist || c.interaction.mode !== 'idle') continue;
    if (isPointInTray(state, c.x, c.y)) continue;

    const w = screenToWorld(c.x, c.y);
    const hovered = findNodeAt(w.x, w.y);
    if (!hovered) continue;

    if (hovered.type === 'pir_sensor') {
      if (!hovered.state.active) {
        hovered.state.active = true;
        state.dirtySimulation = true;
        audio.playToggleClick(true);
      }
      hovered.state.pirHoldUntil = nowMs + 1500;
    }
  }
}

function clampNodeToWorkspace(node) {
  const def = COMPONENT_DEFS[node.type];
  const padX = (def?.w || 100) * 0.4;
  const padYTop = (def?.h || 100) * 0.5 + 16;
  const padYBot = (def?.h || 100) * 0.5 + 24;
  const topLeft = screenToWorld(padX, HUD_HEIGHT + padYTop);
  const botRight = screenToWorld(state.width - TRAY_WIDTH - padX, state.height - padYBot);
  node.x = Math.max(topLeft.x, Math.min(Math.max(topLeft.x, botRight.x), node.x));
  node.y = Math.max(topLeft.y, Math.min(Math.max(topLeft.y, botRight.y), node.y));
}

function resetInteraction(inter) {
  inter.mode = 'idle';
  inter.dragNodeId = null;
  inter.spawnedFromTray = false;
  inter.overTrash = false;
  inter.wireStart = null;
  inter.snapTarget = null;
  inter.pendingTrayCard = null;
}

function moveDraggedNode(node, c, w, inter) {
  node.x = w.x + inter.dragOffsetX;
  node.y = w.y + inter.dragOffsetY;
  if (Math.hypot(node.x - inter.dragStartX, node.y - inter.dragStartY) * state.camera.zoom > 14) {
    inter.dragMoved = true;
  }
  const tz = getTrashZoneRect(state.width, state.height);
  const overTrash = Math.hypot(c.x - tz.cx, c.y - tz.cy) <= tz.r + 18;
  inter.overTrash = overTrash;
  if (!overTrash && !isPointInTray(state, c.x, c.y)) {
    clampNodeToWorkspace(node);
  }
}

function commitWire(inter) {
  if (!inter.wireStart || !inter.snapTarget) return false;
  const created = addWire(
    inter.wireStart.nodeId,
    inter.wireStart.pinId,
    inter.snapTarget.nodeId,
    inter.snapTarget.pinId
  );
  if (created) {
    audio.playSnapClick();
    return true;
  }
  return false;
}

function handleGesturesForHand(c, otherHand, nowMs) {
  const inter = c.interaction;
  const w = screenToWorld(c.x, c.y);

  // Pure grab-drag-and-release wiring & interaction
  if (c.justPinched && c.visible && inter.mode === 'idle') {
    if (c.hoveredInspectNodeId) {
      const targetNode = getNodeById(c.hoveredInspectNodeId);
      if (targetNode) {
        audio.unlock();
        openHologram(targetNode);
        return;
      }
    }
    if (isPointInTray(state, c.x, c.y)) {
      const card = getTrayCardAt(state, c.x, c.y);
      if (card) {
        const node = createNode(card.def.type, w.x, w.y);
        inter.mode = 'drag-node';
        inter.dragNodeId = node.id;
        inter.dragOffsetX = 0;
        inter.dragOffsetY = 0;
        inter.dragStartX = node.x;
        inter.dragStartY = node.y;
        inter.dragStartedAt = nowMs;
        inter.dragMoved = true;
        inter.spawnedFromTray = true;
        audio.playSnapClick();
      } else {
        inter.mode = 'tray-scroll';
        inter.trayScrollLastY = c.y;
        state.tray.velocityY = 0;
      }
    } else if (c.hoveredPin) {
      inter.mode = 'pull-wire';
      inter.dragStartedAt = nowMs;
      inter.wireStart = { ...c.hoveredPin };
      inter.snapTarget = null;
    } else if (c.hoveredWireId) {
      removeWire(c.hoveredWireId);
      audio.playWireDelete();
    } else if (c.hoveredNodeId) {
      const heldByOther =
        otherHand?.interaction?.mode === 'drag-node' &&
        otherHand.interaction.dragNodeId === c.hoveredNodeId;
      const node = !heldByOther ? getNodeById(c.hoveredNodeId) : null;
      if (node) {
        inter.mode = 'drag-node';
        inter.dragNodeId = node.id;
        inter.dragOffsetX = node.x - w.x;
        inter.dragOffsetY = node.y - w.y;
        inter.dragStartX = node.x;
        inter.dragStartY = node.y;
        inter.dragStartedAt = nowMs;
        inter.dragMoved = false;
        inter.spawnedFromTray = false;
      }
    }
  }

  if (c.pinching) {
    if (inter.mode === 'tray-scroll') {
      const dy = c.y - inter.trayScrollLastY;
      state.tray.scrollY -= dy;
      state.tray.targetScrollY = state.tray.scrollY;
      state.tray.velocityY = -dy * 0.85;
      inter.trayScrollLastY = c.y;
      clampTrayScroll(state);
    } else if (inter.mode === 'drag-node' && inter.dragNodeId) {
      const node = getNodeById(inter.dragNodeId);
      if (node) {
        moveDraggedNode(node, c, w, inter);
      }
    } else if (inter.mode === 'pull-wire' && inter.wireStart) {
      // Keep wire anchored if the other hand moves that component simultaneously
      const startNode = getNodeById(inter.wireStart.nodeId);
      const livePin = startNode ? getPinWorldPos(startNode, inter.wireStart.pinId) : null;
      if (livePin) {
        inter.wireStart.x = livePin.x;
        inter.wireStart.y = livePin.y;
      }
      inter.snapTarget = findClosestPin(
        w.x,
        w.y,
        PIN_HIT_RADIUS / state.camera.zoom,
        inter.wireStart
      );
    }
  }

  if (c.justReleased) {
    if (inter.mode === 'drag-node' && inter.dragNodeId) {
      const node = getNodeById(inter.dragNodeId);
      const droppedBackInTray = inter.spawnedFromTray && isPointInTray(state, c.x, c.y);
      if (inter.overTrash || droppedBackInTray) {
        removeNode(inter.dragNodeId);
        if (inter.overTrash) {
          audio.playWireDelete();
        }
      } else if (node) {
        clampNodeToWorkspace(node);
        if (!inter.dragMoved) {
          const def = COMPONENT_DEFS[node.type];
          if (def?.interactive) {
            node.state.active = !node.state.active;
            if (node.type === 'pir_sensor' && node.state.active) {
              node.state.pirHoldUntil = nowMs + 2000;
            }
            state.dirtySimulation = true;
            audio.playToggleClick(node.state.active);
          }
        }
      }
      resetInteraction(inter);
    } else if (inter.mode === 'pull-wire') {
      if (inter.wireStart && inter.snapTarget) {
        commitWire(inter);
      }
      resetInteraction(inter);
    } else if (inter.mode === 'tray-scroll') {
      resetInteraction(inter);
    }
  }
}

function handleMidAirWireSplice(nowMs) {
  const h0 = state.hands[0];
  const h1 = state.hands[1];
  const i0 = h0.interaction;
  const i1 = h1.interaction;
  const sp = state.wireSplice;

  sp.active = false;
  sp.canConnect = false;
  sp.ready = false;

  if (
    !h0.visible ||
    !h1.visible ||
    i0.mode !== 'pull-wire' ||
    i1.mode !== 'pull-wire' ||
    !i0.wireStart ||
    !i1.wireStart
  ) {
    return;
  }

  const dist = Math.hypot(h1.x - h0.x, h1.y - h0.y);
  const midX = (h0.x + h1.x) * 0.5;
  const midY = (h0.y + h1.y) * 0.5;
  const canConnect = canConnectPins(
    i0.wireStart.nodeId,
    i0.wireStart.pinId,
    i1.wireStart.nodeId,
    i1.wireStart.pinId
  );

  sp.dist = dist;
  sp.midX = midX;
  sp.midY = midY;

  if (dist <= 78) {
    sp.active = true;
    sp.canConnect = canConnect;
    sp.ready = canConnect && dist <= 56;
  }

  if (canConnect && (dist <= 44 || (dist <= 78 && (h0.justReleased || h1.justReleased)))) {
    const created = addWire(
      i0.wireStart.nodeId,
      i0.wireStart.pinId,
      i1.wireStart.nodeId,
      i1.wireStart.pinId
    );
    if (created) {
      audio.playSnapClick();
      sp.flashAtMs = nowMs;
      sp.flashX = midX;
      sp.flashY = midY;
      sp.active = false;
      resetInteraction(i0);
      resetInteraction(i1);
    }
  }
}

function handleGestures(nowMs) {
  handleMidAirWireSplice(nowMs);
  handleGesturesForHand(state.hands[0], state.hands[1], nowMs);
  handleGesturesForHand(state.hands[1], state.hands[0], nowMs);
}

function emitExplosionBurst(node) {
  const density = state.settings?.particleDensity || 'high';
  if (density === 'off') return;
  const sparkCount = density === 'low' ? 10 : 22;
  const smokeCount = density === 'low' ? 4 : 9;

  for (let i = 0; i < sparkCount; i++) {
    const angle = (Math.PI * 2 * i) / sparkCount + (Math.random() - 0.5) * 0.35;
    const speed = 3.2 + Math.random() * 5.6;
    state.particles.push({
      kind: 'spark',
      x: node.x,
      y: node.y - 10,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 1.8,
      size: 3.5,
      life: 0.44 + Math.random() * 0.28,
      maxLife: 0.72,
    });
  }
  for (let i = 0; i < smokeCount; i++) {
    state.particles.push({
      kind: 'smoke',
      x: node.x + (Math.random() - 0.5) * 28,
      y: node.y - 18 + (Math.random() - 0.5) * 14,
      vx: (Math.random() - 0.5) * 1.5,
      vy: -1.4 - Math.random() * 1.1,
      size: 14 + Math.random() * 12,
      life: 1.15,
      maxLife: 1.15,
    });
  }
}

function updateEffectsAndParticles(nowMs, dtSec) {
  const density = state.settings?.particleDensity || 'high';
  const particlesOff = density === 'off';
  const rateScale = particlesOff ? 0 : density === 'low' ? 0.5 : 1.25;
  const maxParticles = particlesOff ? 0 : density === 'low' ? 45 : 240;
  let maxStormStress = 0;

  for (const node of state.nodes) {
    if (node.type === 'dc_motor') {
      if (node.sim.faultType === 'overvoltage' && !node.sim.blown) {
        // Overspeed before burning out at 100% stress
        node.sim.fanAngle = (node.sim.fanAngle + dtSec * 38) % (Math.PI * 2);
      } else if (node.sim.powered) {
        node.sim.fanAngle = (node.sim.fanAngle + dtSec * 14) % (Math.PI * 2);
      }
    }

    if (node.type === 'piezo_buzzer' && node.sim.powered) {
      audio.playBuzzerPulse(nowMs);
      if (!particlesOff && Math.random() < 0.08 * rateScale) {
        state.particles.push({
          kind: 'wave',
          x: node.x,
          y: node.y - 4,
          vx: 0,
          vy: 0,
          size: 36,
          life: 0.7,
          maxLife: 0.7,
        });
      }
    }

    const isFaulted = node.sim.shorted || node.sim.overload || node.sim.broadcastStorm;
    if (isFaulted) {
      const prevStress = node.sim.stress;
      node.sim.stress = Math.min(1, node.sim.stress + dtSec / 3.0);

      if (node.sim.broadcastStorm) {
        maxStormStress = Math.max(maxStormStress, node.sim.stress);
      }

      // Stage 3: reaches 100% -> explosion pop (or full storm saturation)
      if (node.sim.stress >= 1.0 && !node.sim.blown) {
        node.sim.blown = true;
        if (node.sim.shorted || node.sim.overload) {
          emitExplosionBurst(node);
          audio.playShortCircuitZap(nowMs);
        } else if (node.sim.broadcastStorm) {
          audio.playStormAlert(nowMs);
        }
      }

      if (node.sim.shorted || node.sim.overload) {
        const s = node.sim.stress;
        const smokeRate = (s < 0.45 ? 0.08 : s < 1.0 ? 0.25 : 0.22) * rateScale;
        const sparkRate = (s < 0.45 ? 0 : s < 1.0 ? 0.18 : 0.42) * rateScale;

        if (s >= 0.6 && prevStress < 1.0) {
          audio.playShortCircuitZap(nowMs);
        } else if (s >= 1.0) {
          audio.playShortCircuitZap(nowMs);
        }

        if (!particlesOff && Math.random() < sparkRate) {
          const angle = Math.random() * Math.PI * 2;
          const speed = 2.0 + Math.random() * 4.4;
          state.particles.push({
            kind: 'spark',
            x: node.x + (Math.random() - 0.5) * 28,
            y: node.y - 12 + (Math.random() - 0.5) * 20,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed - 1.5,
            size: 3,
            life: 0.35 + Math.random() * 0.25,
            maxLife: 0.6,
          });
        }
        if (!particlesOff && Math.random() < smokeRate) {
          state.particles.push({
            kind: 'smoke',
            x: node.x + (Math.random() - 0.5) * 22,
            y: node.y - 24,
            vx: (Math.random() - 0.5) * 0.8,
            vy: -1.0 - Math.random() * 0.8,
            size: 9 + Math.random() * 10,
            life: 1.0,
            maxLife: 1.0,
          });
        }
      }
    } else if (node.sim.stress > 0) {
      // Rescue / cool down smoothly once fault is cleared
      node.sim.stress = Math.max(0, node.sim.stress - dtSec * 0.65);
      if (node.sim.stress === 0) {
        node.sim.blown = false;
      }
    }
  }

  if (maxStormStress >= 0.7 && state.alerts.some((a) => a.type === 'storm')) {
    audio.playStormAlert(nowMs);
  }

  if (particlesOff) {
    state.particles.length = 0;
    return;
  }

  let writeIdx = 0;
  for (let i = 0; i < state.particles.length; i++) {
    const p = state.particles[i];
    p.x += p.vx;
    p.y += p.vy;
    if (p.kind === 'spark') p.vy += 0.18;
    p.life -= dtSec;
    if (p.life > 0) {
      state.particles[writeIdx++] = p;
    }
  }
  state.particles.length = Math.min(writeIdx, maxParticles);
}

const hudCache = {
  statusText: '',
  handOk: null,
  mouseOnly: null,
  fpsInt: -1,
  zoomPct: -1,
  alertVisible: null,
  alertText: '',
  cutHidden: null,
  hologramOpen: null,
  arActive: null,
  hologram3dVisible: null,
  cameraSleeping: null,
};

function updateHudDom() {
  if (hudCache.statusText !== state.tracker.statusText) {
    hudCache.statusText = state.tracker.statusText;
    statusText.textContent = hudCache.statusText;
  }
  const handOk = Boolean(state.cursor.handDetected);
  if (hudCache.handOk !== handOk) {
    hudCache.handOk = handOk;
    statusDot.classList.toggle('hand-ok', handOk);
  }
  const mouseOnly =
    !state.cursor.handDetected && (state.tracker.mouseOnly || !state.tracker.gesturesEnabled);
  if (hudCache.mouseOnly !== mouseOnly) {
    hudCache.mouseOnly = mouseOnly;
    statusDot.classList.toggle('mouse-only', mouseOnly);
  }
  const fpsInt = Math.round(state.fps);
  if (hudCache.fpsInt !== fpsInt) {
    hudCache.fpsInt = fpsInt;
    fpsText.textContent = `${fpsInt} fps`;
  }
  const zoomPct = Math.round(state.camera.zoom * 100);
  if (hudCache.zoomPct !== zoomPct) {
    hudCache.zoomPct = zoomPct;
    btnZoomReset.textContent = `${zoomPct}%`;
  }

  const hasAlerts = state.alerts.length > 0;
  if (hudCache.alertVisible !== hasAlerts) {
    hudCache.alertVisible = hasAlerts;
    alertBanner.classList.toggle('hidden', !hasAlerts);
  }
  if (hasAlerts) {
    let maxStress = 0;
    for (const n of state.nodes) {
      if (n.sim.shorted || n.sim.overload || n.sim.broadcastStorm) {
        maxStress = Math.max(maxStress, n.sim.stress);
      }
    }
    const pct = Math.round(maxStress * 100);
    const prefix = maxStress < 1 ? `[${pct}%] ` : '';
    const hasFaultWires = state.wires.some((w) => w.sim.shorted || w.sim.storm);
    if (hudCache.cutHidden !== !hasFaultWires) {
      hudCache.cutHidden = !hasFaultWires;
      btnCutFaults.classList.toggle('hidden', !hasFaultWires);
    }
    const msg = prefix + state.alerts.map((a) => a.message).join('  /  ');
    if (hudCache.alertText !== msg) {
      hudCache.alertText = msg;
      alertMessage.textContent = msg;
    }
  }
  if (hudCache.cameraSleeping !== state.tracker.cameraSleeping) {
    hudCache.cameraSleeping = state.tracker.cameraSleeping;
    sleepOverlay?.classList.toggle('hidden', !state.tracker.cameraSleeping);
  }
}

let lastFrameMs = performance.now();
let fpsAccumMs = 0;
let fpsFrames = 0;

function tick(nowMs) {
  const dtMs = Math.min(50, nowMs - lastFrameMs);
  const dtSec = dtMs / 1000;
  lastFrameMs = nowMs;

  fpsAccumMs += dtMs;
  fpsFrames += 1;
  if (fpsAccumMs >= 400) {
    state.fps = (fpsFrames * 1000) / fpsAccumMs;
    fpsAccumMs = 0;
    fpsFrames = 0;
  }

  tracker.update(nowMs);
  if (state.hands.some((h) => h.handDetected) || state.operatorLock.charging) {
    lastActivityMs = nowMs;
  }

  const sleepMin = state.settings?.idleSleepMin ?? 2;
  if (
    sleepMin > 0 &&
    state.tracker.cameraActive &&
    !state.tracker.mouseOnly &&
    !state.tracker.cameraSleeping &&
    nowMs - lastActivityMs >= sleepMin * 60000
  ) {
    preSleepViewMode = state.viewMode;
    tracker.sleepCamera();
  }

  if (state.operatorLock.justLocked) {
    audio.unlock();
    audio.playOperatorLock();
  } else if (state.operatorLock.charging && state.operatorLock.progress > 0.05) {
    audio.playLockTick(state.operatorLock.progress, nowMs);
  }
  updateHologramAnimation(state, dtSec);
  const holoOpen = Boolean(state.hologram.active && !state.hologram.closing);
  if (hudCache.hologramOpen !== holoOpen) {
    hudCache.hologramOpen = holoOpen;
    document.body.classList.toggle('hologram-open', holoOpen);
  }
  const arActive = state.viewMode === 'ar' && Boolean(state.tracker.cameraActive);
  if (hudCache.arActive !== arActive) {
    hudCache.arActive = arActive;
    document.body.classList.toggle('ar-active', arActive);
  }
  const holo3dVisible = Boolean(state.hologram.active || state.hologram.progress > 0);
  if (hudCache.hologram3dVisible !== holo3dVisible) {
    hudCache.hologram3dVisible = holo3dVisible;
    document.body.classList.toggle('hologram-3d-visible', holo3dVisible);
    if (!holo3dVisible) {
      clearComponent3D();
    }
  }

  if (state.hologram.active) {
    const wheelDeltaY = tracker.consumeWheelDelta();
    handleHologramInteraction(dtSec, wheelDeltaY, nowMs);
  } else {
    handleTrayHoverScroll(state, dtSec);

    const wheelDeltaY = tracker.consumeWheelDelta();
    let trayWheel = 0;
    if (wheelDeltaY !== 0) {
      if (isPointInTray(state, state.cursor.x, state.cursor.y)) {
        trayWheel = wheelDeltaY;
      } else {
        const center = getWorkspaceCenter();
        const anchorX = state.cursor.visible ? state.cursor.x : center.x;
        const anchorY = state.cursor.visible ? state.cursor.y : center.y;
        zoomAtPoint(state.camera.zoom * Math.exp(-wheelDeltaY * 0.0014), anchorX, anchorY);
      }
    }

    updateTrayPhysics(state, trayWheel, dtSec);
    updateHoverTargets(nowMs);

    const anyHandWorking = state.hands.some((h) => h.interaction.mode !== 'idle');
    if (
      state.twoHand.active &&
      state.twoHand.bothPinching &&
      !anyHandWorking &&
      state.settings?.twoHandEnabled !== false
    ) {
      const lockedNode = lockedTwoHandNodeId ? getNodeById(lockedTwoHandNodeId) : null;
      if (!lockedNode || state.twoHand.expandProgress < 0.25) {
        const hovered = findTwoHandTargetNode(state.twoHand);
        lockedTwoHandNodeId = hovered ? hovered.id : lockedNode ? lockedNode.id : null;
      }
      state.twoHand.targetNodeId = lockedTwoHandNodeId;

      const reopenCooldown = nowMs - state.hologram.closedAtMs < 550;
      if (
        (state.twoHand.justPinchedOut || state.twoHand.expandProgress >= 1) &&
        !reopenCooldown
      ) {
        const targetNode =
          (lockedTwoHandNodeId && getNodeById(lockedTwoHandNodeId)) ||
          findTwoHandTargetNode(state.twoHand);
        if (targetNode) {
          audio.unlock();
          openHologram(targetNode);
        }
      }
    } else {
      lockedTwoHandNodeId = null;
      state.twoHand.targetNodeId = null;
      handleInteractiveSensors(nowMs);
      handleGestures(nowMs);
    }
  }

  if (state.dirtySimulation) {
    runSimulation(state);
    state.dirtySimulation = false;
  }

  updateEffectsAndParticles(nowMs, dtSec);
  guide.update(state);
  updateHudDom();
  renderScene(ctx, state, videoEl, nowMs);

  requestAnimationFrame(tick);
}

applySettings(['canvasDprCap', 'glassHud', 'arBrightness']);
window.addEventListener('resize', resizeCanvas);
preloadHologramImages();
tracker.init();
requestAnimationFrame(tick);
