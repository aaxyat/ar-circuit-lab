import { COMPONENT_DEFS } from '../config/components.js';
import {
  PIN_HIT_RADIUS,
  addWire,
  canConnectPins,
  createNode,
  getNodeById,
  getPinWorldPos,
  getTrashZoneRect,
  removeNode,
  removeWire,
  screenToWorld,
} from '../state.js';
import { clampTrayScroll, getTrayCardAt, isPointInTray } from '../ui/tray.js';
import {
  clampNodeToWorkspace,
  findClosestPin,
  findHoveredWireMidpoint,
  findNodeAt,
  getInspectButtonRect,
} from './hitTest.js';

export function createGestureController({ state, audio, onOpenHologram }) {
  const lastInspectHoverMs = [0, 0];

  function resetInteraction(inter) {
    inter.mode = 'idle';
    inter.dragNodeId = null;
    inter.spawnedFromTray = false;
    inter.overTrash = false;
    inter.wireStart = null;
    inter.snapTarget = null;
    inter.pendingTrayCard = null;
  }

  function resetAllInteractions() {
    for (const h of state.hands) {
      resetInteraction(h.interaction);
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
        c.inspectButtonRect = getInspectButtonRect(state, inspectNode);
        c.hoveredInspectNodeId = inspectNode.id;
        lastInspectHoverMs[idx] = nowMs;
        return;
      }
    }

    const w = screenToWorld(c.x, c.y);
    const invZ = 1 / state.camera.zoom;

    const pinHit = findClosestPin(state, w.x, w.y, PIN_HIT_RADIUS * invZ);
    const wireMid = findHoveredWireMidpoint(state, w.x, w.y, 20 * invZ);

    if (wireMid && (!pinHit || wireMid.dist <= pinHit.dist + 4 * invZ)) {
      c.hoveredWireId = wireMid.id;
    } else if (pinHit) {
      c.hoveredPin = pinHit;
    } else {
      const node = findNodeAt(state, w.x, w.y);
      if (node) c.hoveredNodeId = node.id;
    }

    if (c.hoveredNodeId) {
      const node = getNodeById(c.hoveredNodeId);
      if (node) {
        c.inspectButtonNodeId = node.id;
        c.inspectButtonRect = getInspectButtonRect(state, node);
        lastInspectHoverMs[idx] = nowMs;
        return;
      }
    }

    const prevNode = c.inspectButtonNodeId ? getNodeById(c.inspectButtonNodeId) : null;
    if (prevNode && c.interaction.mode === 'idle' && nowMs - lastInspectHoverMs[idx] <= 280) {
      c.inspectButtonRect = getInspectButtonRect(state, prevNode);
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
      const hovered = findNodeAt(state, w.x, w.y);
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
      clampNodeToWorkspace(state, node);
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

    if (c.justPinched && c.visible && inter.mode === 'idle') {
      if (c.hoveredInspectNodeId) {
        const targetNode = getNodeById(c.hoveredInspectNodeId);
        if (targetNode) {
          audio.unlock();
          onOpenHologram?.(targetNode);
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
        const startNode = getNodeById(inter.wireStart.nodeId);
        const livePin = startNode ? getPinWorldPos(startNode, inter.wireStart.pinId) : null;
        if (livePin) {
          inter.wireStart.x = livePin.x;
          inter.wireStart.y = livePin.y;
        }
        inter.snapTarget = findClosestPin(
          state,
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
          clampNodeToWorkspace(state, node);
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

  return {
    resetInteraction,
    resetAllInteractions,
    updateHoverTargets,
    handleInteractiveSensors,
    handleGestures,
  };
}
