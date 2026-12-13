import { COMPONENT_DEFS } from '../config/components.js';
import {
  HUD_HEIGHT,
  TRAY_WIDTH,
  canConnectPins,
  getNodeById,
  getPinWorldPos,
  screenToWorld,
  worldToScreen,
} from '../state.js';
import { evalCubicBezier, getWireArchDir, getWireCurvePoints } from '../ui/renderer.js';

export function getWorkspaceCenter(state) {
  return {
    x: (state.width - TRAY_WIDTH) / 2,
    y: HUD_HEIGHT + (state.height - HUD_HEIGHT) / 2,
  };
}

export function findClosestPin(state, x, y, maxDist, wireStart = null) {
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

export function findHoveredWireMidpoint(state, x, y, maxDist = 22) {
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

export function findWireAlongCurve(state, x, y, maxDist = 16) {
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

export function findNodeAt(state, x, y) {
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

export function findNodeUnderCentralCircle(state, cx, cy, circleRadius = 48) {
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

export function getInspectButtonRect(state, node) {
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

export function findNodeNearScreenHand(state, hx, hy, pad = 24) {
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

export function findTwoHandTargetNode(state, twoHand) {
  const centerNode = findNodeUnderCentralCircle(state, twoHand.centerX, twoHand.centerY, 76);
  if (centerNode) return centerNode;

  const nodeA = findNodeNearScreenHand(state, twoHand.handA.x, twoHand.handA.y, 24);
  const nodeB = findNodeNearScreenHand(state, twoHand.handB.x, twoHand.handB.y, 24);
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

export function findNodeNearScreenPoint(state, sx, sy, pad = 64) {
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

export function clampNodeToWorkspace(state, node) {
  const def = COMPONENT_DEFS[node.type];
  const padX = (def?.w || 100) * 0.4;
  const padYTop = (def?.h || 100) * 0.5 + 16;
  const padYBot = (def?.h || 100) * 0.5 + 24;
  const topLeft = screenToWorld(padX, HUD_HEIGHT + padYTop);
  const botRight = screenToWorld(state.width - TRAY_WIDTH - padX, state.height - padYBot);
  node.x = Math.max(topLeft.x, Math.min(Math.max(topLeft.x, botRight.x), node.x));
  node.y = Math.max(topLeft.y, Math.min(Math.max(topLeft.y, botRight.y), node.y));
}
