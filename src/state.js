import { COMPONENT_DEFS, PRESETS } from './config/components.js';
import { loadSavedSettings } from './config/settings.js';

export const HUD_HEIGHT = 60;
export const TRAY_WIDTH = 268;
export const PIN_HIT_RADIUS = 44;
export const MIN_ZOOM = 0.5;
export const MAX_ZOOM = 2.0;

let nextNodeSeq = 1;
let nextWireSeq = 1;

export function createHandState(id = 0) {
  return {
    id,
    x: 420,
    y: 360,
    palmY: 360,
    visible: false,
    pinching: false,
    pinchReadiness: 0,
    justPinched: false,
    justReleased: false,
    pointing: false,
    multiPinching: false,
    justMultiPinched: false,
    justMultiReleased: false,
    fist: false,
    justFist: false,
    justFistReleased: false,
    handDetected: false,
    source: id === 0 ? 'mouse' : 'hand',
    hoveredNodeId: null,
    hoveredPin: null, // { nodeId, pinId, x, y, dist }
    hoveredWireId: null,
    hoveredInspectNodeId: null,
    inspectButtonNodeId: null,
    inspectButtonRect: { x: 0, y: 0, w: 0, h: 0 },
    interaction: {
      mode: 'idle', // 'idle' | 'drag-node' | 'pull-wire' | 'tray-scroll'
      dragNodeId: null,
      dragOffsetX: 0,
      dragOffsetY: 0,
      dragStartX: 0,
      dragStartY: 0,
      dragStartedAt: 0,
      dragMoved: false,
      spawnedFromTray: false,
      overTrash: false,
      wireStart: null, // { nodeId, pinId, pinType, x, y }
      snapTarget: null, // { nodeId, pinId, x, y }
      pendingTrayCard: null,
      trayScrollLastY: 0,
    },
  };
}

const hand0 = createHandState(0);
const hand1 = createHandState(1);

export const state = {
  width: 1280,
  height: 720,
  viewMode: 'workbench', // 'workbench' | 'ar'
  muted: false,
  fps: 60,
  dirtySimulation: true,
  settings: loadSavedSettings(),

  nodes: [],
  wires: [],
  particles: [],
  alerts: [], // [{ type: 'short' | 'overload' | 'storm', message: string }]

  camera: {
    zoom: 1,
    panX: 0,
    panY: 0,
  },

  tray: {
    scrollY: 0,
    targetScrollY: 0,
    velocityY: 0,
    hoveredIndex: -1,
    lastPalmY: null,
    palmFlickActive: false,
    scrollZoneDir: 0, // -1 (up) | 0 | 1 (down)
  },

  hands: [hand0, hand1],
  cursor: hand0,
  interaction: hand0.interaction,

  wireSplice: {
    active: false,
    canConnect: false,
    ready: false,
    midX: 0,
    midY: 0,
    dist: 0,
    flashAtMs: 0,
    flashX: 0,
    flashY: 0,
  },

  tracker: {
    ready: false,
    cameraActive: false,
    cameraSleeping: false,
    ecoPaused: false,
    manualPaused: false,
    personPresent: true,
    lastPersonSeenMs: 0,
    mouseOnly: false,
    gesturesEnabled: true,
    statusText: 'Initializing…',
  },

  twoHand: {
    active: false,
    bothPinching: false,
    handA: { x: 0, y: 0, pinching: false },
    handB: { x: 0, y: 0, pinching: false },
    centerX: 0,
    centerY: 0,
    distance: 0,
    startDistance: 0,
    expandDelta: 0,
    collapseDelta: 0,
    expandProgress: 0,
    pinchInProgress: 0,
    angle: 0,
    deltaAngle: 0,
    scaleRatio: 1,
    deltaCenterX: 0,
    deltaCenterY: 0,
    justPinchedOut: false,
    justPinchedIn: false,
    openSpreadActive: false,
    openCollapseActive: false,
    targetNodeId: null,
  },

  hologram: {
    active: false,
    closing: false,
    openedAtMs: 0,
    closedAtMs: 0,
    nodeId: null,
    componentType: null,
    viewMode: 'photo', // 'photo' | 'wireframe'
    originX: 640,
    originY: 360,
    progress: 0,
    zoom: 1,
    targetZoom: 1,
    rotY: 0.45,
    rotX: 0.22,
    roll: 0,
    panX: 0,
    panY: 0,
    manualSpinVel: 0,
    manualPitchVel: 0,
    lastFlickMs: 0,
    draggingSpin: false,
    lastDragX: 0,
    lastDragY: 0,
    closeBtnRect: { x: 0, y: 0, w: 0, h: 0 },
    closeHovered: false,
    modeBtnRect: { x: 0, y: 0, w: 0, h: 0 },
    modeHovered: false,
    zoomOutBtnRect: { x: 0, y: 0, w: 0, h: 0 },
    zoomOutHovered: false,
    zoomInBtnRect: { x: 0, y: 0, w: 0, h: 0 },
    zoomInHovered: false,
    resetBtnRect: { x: 0, y: 0, w: 0, h: 0 },
    resetHovered: false,
  },

  operatorLock: {
    mode: 'biometric', // 'off' | 'single' | 'double' | 'biometric'
    locked: false,
    progress: 0,
    charging: false,
    chargingHands: [], // [{ x, y, palmSpan, thumbsUp }]
    lockedAtMs: 0,
    lockOriginHands: [], // [{ x, y }]
    lockedCount: 0,
    idleRemainingMs: 0,
    justLocked: false,
  },

  subject: {
    workerReady: false,
    arcfaceReady: false,
    arcfaceProvider: '',
    operatorId: 1,
    enrolled: false,
    operatorPresent: false,
    enrolling: false,
    enrollProgress: 0,
    enrollPhase: 'idle',
    enrollZones: { right: false, center: false, left: false },
    enrollYawDeg: 0,
    enrollAngleCount: 0,
    matchScore: 0,
    facingAway: false,
    justLocked: false,
    justReacquired: false,
    justThumbVerified: false,
    thumbAuth: {
      active: false,
      verified: false,
      progress: 0,
      nx: 0.5,
      ny: 0.5,
      verifiedAtMs: 0,
    },
    lockedAtMs: 0,
    welcomeBackAtMs: 0,
    parallaxX: 0,
    parallaxY: 0,
    videoW: 1280,
    videoH: 720,
    operatorFace: null,
    operatorPose: null,
    bystanders: [],
    rejectedHands: [],
    handMaskPoints: [],
    segMask: null,
    bannerRect: { x: 0, y: 0, w: 0, h: 0 },
  },
};

export function createNode(type, x, y, initialState = {}) {
  const def = COMPONENT_DEFS[type];
  if (!def) {
    throw new Error(`Unknown component type: ${type}`);
  }
  const node = {
    id: `node_${nextNodeSeq++}`,
    type,
    x,
    y,
    state: {
      active: typeof initialState.active === 'boolean' ? initialState.active : Boolean(def.defaultActive),
      pirHoldUntil: 0,
      lastHoverToggle: 0,
    },
    sim: {
      powered: false,
      currentOk: false,
      shorted: false,
      overload: false,
      networkLinked: false,
      broadcastStorm: false,
      signalHigh: false,
      faultType: null,
      stress: 0,
      blown: false,
      fanAngle: 0,
    },
  };
  state.nodes.push(node);
  state.dirtySimulation = true;
  return node;
}

export function getNodeById(id) {
  return state.nodes.find((n) => n.id === id) || null;
}

export function removeNode(nodeId) {
  const before = state.nodes.length;
  state.nodes = state.nodes.filter((n) => n.id !== nodeId);
  state.wires = state.wires.filter((w) => w.fromNodeId !== nodeId && w.toNodeId !== nodeId);
  if (state.nodes.length !== before) {
    state.dirtySimulation = true;
  }
}

function getPinDefById(node, pinId) {
  const def = node ? COMPONENT_DEFS[node.type] : null;
  return def ? def.pins.find((p) => p.id === pinId) || null : null;
}

function isEthPinOccupied(nodeId, pinId) {
  return state.wires.some(
    (w) =>
      (w.fromNodeId === nodeId && w.fromPinId === pinId) ||
      (w.toNodeId === nodeId && w.toPinId === pinId)
  );
}

export function canConnectPins(fromNodeId, fromPinId, toNodeId, toPinId) {
  if (fromNodeId === toNodeId && fromPinId === toPinId) {
    return false;
  }

  const fromNode = getNodeById(fromNodeId);
  const toNode = getNodeById(toNodeId);
  const p1 = getPinDefById(fromNode, fromPinId);
  const p2 = getPinDefById(toNode, toPinId);
  if (!p1 || !p2) {
    return false;
  }

  const duplicate = state.wires.some(
    (w) =>
      (w.fromNodeId === fromNodeId &&
        w.fromPinId === fromPinId &&
        w.toNodeId === toNodeId &&
        w.toPinId === toPinId) ||
      (w.fromNodeId === toNodeId &&
        w.fromPinId === toPinId &&
        w.toNodeId === fromNodeId &&
        w.toPinId === fromPinId)
  );
  if (duplicate) {
    return false;
  }

  // Domain isolation: Ethernet ports only connect to Ethernet ports
  const isEth1 = p1.kind === 'eth';
  const isEth2 = p2.kind === 'eth';
  if (isEth1 !== isEth2) {
    return false;
  }

  // Single RJ45 jack holds one Ethernet cable at a time
  if (isEth1 && (isEthPinOccupied(fromNodeId, fromPinId) || isEthPinOccupied(toNodeId, toPinId))) {
    return false;
  }

  return true;
}

export function addWire(fromNodeId, fromPinId, toNodeId, toPinId) {
  if (!canConnectPins(fromNodeId, fromPinId, toNodeId, toPinId)) {
    return null;
  }

  const wire = {
    id: `wire_${nextWireSeq++}`,
    fromNodeId,
    fromPinId,
    toNodeId,
    toPinId,
    sim: {
      activePower: false,
      activeNetwork: false,
      shorted: false,
      storm: false,
      flowDir: 0, // 1: from -> to, -1: to -> from, 0: idle
    },
  };
  state.wires.push(wire);
  state.dirtySimulation = true;
  return wire;
}

export function removeWire(wireId) {
  const before = state.wires.length;
  state.wires = state.wires.filter((w) => w.id !== wireId);
  if (state.wires.length !== before) {
    state.dirtySimulation = true;
  }
}

export function resetCamera() {
  state.camera.zoom = 1;
  state.camera.panX = 0;
  state.camera.panY = 0;
}

export function screenToWorld(sx, sy) {
  const { zoom, panX, panY } = state.camera;
  return {
    x: (sx - panX) / zoom,
    y: (sy - panY) / zoom,
  };
}

export function worldToScreen(wx, wy) {
  const { zoom, panX, panY } = state.camera;
  return {
    x: wx * zoom + panX,
    y: wy * zoom + panY,
  };
}

export function zoomAtPoint(nextZoom, anchorX, anchorY) {
  const clamped = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, nextZoom));
  const worldPt = screenToWorld(anchorX, anchorY);
  state.camera.zoom = clamped;
  state.camera.panX = anchorX - worldPt.x * clamped;
  state.camera.panY = anchorY - worldPt.y * clamped;
  return clamped;
}

export function clearBoard() {
  state.nodes = [];
  state.wires = [];
  state.particles = [];
  state.alerts = [];
  resetCamera();
  for (const h of state.hands) {
    h.interaction.mode = 'idle';
    h.interaction.dragNodeId = null;
    h.interaction.dragStartedAt = 0;
    h.interaction.dragMoved = false;
    h.interaction.spawnedFromTray = false;
    h.interaction.overTrash = false;
    h.interaction.wireStart = null;
    h.interaction.snapTarget = null;
    h.interaction.pendingTrayCard = null;
    h.hoveredInspectNodeId = null;
    h.inspectButtonNodeId = null;
    h.inspectButtonRect = { x: 0, y: 0, w: 0, h: 0 };
  }
  state.wireSplice.active = false;
  state.wireSplice.canConnect = false;
  state.wireSplice.ready = false;
  state.hologram.active = false;
  state.hologram.closing = false;
  state.hologram.progress = 0;
  state.hologram.nodeId = null;
  state.hologram.componentType = null;
  state.hologram.draggingSpin = false;
  state.dirtySimulation = true;
}

export function getPinWorldPos(node, pinId) {
  const def = COMPONENT_DEFS[node.type];
  if (!def) return null;
  const pin = def.pins.find((p) => p.id === pinId);
  if (!pin) return null;
  return {
    x: node.x + pin.dx,
    y: node.y + pin.dy,
    pin,
  };
}

export function getTrashZoneRect(width = state.width, height = state.height) {
  const expanded = state.hands.some((h) => h.interaction.overTrash);
  const size = expanded ? 92 : 74;
  return {
    x: 18,
    y: height - size - 18,
    w: size,
    h: size,
    cx: 18 + size / 2,
    cy: height - size / 2 - 18,
    r: expanded ? 56 : 44,
  };
}

export function loadPreset(
  presetKey,
  viewportWidth = state.width,
  viewportHeight = state.height,
  options = {}
) {
  const preset = PRESETS[presetKey];
  if (!preset) return false;

  clearBoard();

  const rawLeftInset = Number(options.leftInset) || 0;
  let originX = 40;
  let usableW = Math.max(480, viewportWidth - TRAY_WIDTH - 80);
  if (rawLeftInset > 40) {
    const rightEdge = Math.max(520, viewportWidth - TRAY_WIDTH - 24);
    const minLayoutSpan = 460;
    originX = Math.max(40, Math.min(rawLeftInset, rightEdge - minLayoutSpan));
    usableW = Math.max(minLayoutSpan, rightEdge - originX);
  }

  const usableH = Math.max(360, viewportHeight - HUD_HEIGHT - 80);
  const originY = HUD_HEIGHT + 44;

  const created = preset.nodes.map((spec) => {
    const x = originX + spec.nx * usableW;
    const y = originY + spec.ny * usableH;
    return createNode(spec.type, x, y, spec.state || {});
  });

  for (const w of preset.wires) {
    const fromNode = created[w.from];
    const toNode = created[w.to];
    if (fromNode && toNode) {
      addWire(fromNode.id, w.fromPin, toNode.id, w.toPin);
    }
  }

  state.dirtySimulation = true;
  return true;
}
