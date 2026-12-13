import { getNodeById, worldToScreen } from '../state.js';
import {
  HOLO_COLLAPSE_ZOOM,
  HOLO_MAX_SPIN_VEL,
  HOLO_MAX_ZOOM,
  HOLO_MIN_ZOOM,
  computeFlickVelocity,
} from '../ui/hologram.js';
import { findTwoHandTargetNode } from './hitTest.js';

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

export function createHologramController({
  state,
  audio,
  tracker,
  onCloseSettings,
  onResetAllHands,
}) {
  const holoDragSamples = [];
  const holoAirSamples = [];
  let lockedTwoHandNodeId = null;
  let shiftHeld = false;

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
    onCloseSettings?.();
    const origin = worldToScreen(node.x, node.y);
    lockedTwoHandNodeId = null;
    tracker.resetTwoHandCalipers?.();
    onResetAllHands?.();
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
      if (!settled) return;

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

  function handleWorkbenchTwoHand(nowMs) {
    const lockedNode = lockedTwoHandNodeId ? getNodeById(lockedTwoHandNodeId) : null;
    if (!lockedNode || state.twoHand.expandProgress < 0.25) {
      const hovered = findTwoHandTargetNode(state, state.twoHand);
      lockedTwoHandNodeId = hovered ? hovered.id : lockedNode ? lockedNode.id : null;
    }
    state.twoHand.targetNodeId = lockedTwoHandNodeId;

    const reopenCooldown = nowMs - state.hologram.closedAtMs < 550;
    if ((state.twoHand.justPinchedOut || state.twoHand.expandProgress >= 1) && !reopenCooldown) {
      const targetNode =
        (lockedTwoHandNodeId && getNodeById(lockedTwoHandNodeId)) ||
        findTwoHandTargetNode(state, state.twoHand);
      if (targetNode) {
        audio.unlock();
        openHologram(targetNode);
      }
    }
  }

  function clearLockedTwoHandTarget() {
    lockedTwoHandNodeId = null;
    state.twoHand.targetNodeId = null;
  }

  return {
    resetHologramView,
    openHologram,
    closeHologram,
    handleHologramInteraction,
    handleWorkbenchTwoHand,
    clearLockedTwoHandTarget,
    setShiftHeld: (val) => {
      shiftHeld = Boolean(val);
    },
  };
}
