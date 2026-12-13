import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import { CAMERA_RES_MAP } from '../config/settings.js';

/**
 * MediaPipe HandLandmarker asset configuration (100% local offline assets).
 */
export const MEDIAPIPE_CONFIG = {
  wasmRoot: '/mediapipe/wasm',
  modelAssetPath: '/mediapipe/models/hand_landmarker.task',
  numHands: 4,
  minHandDetectionConfidence: 0.42,
  minHandPresenceConfidence: 0.40,
  minTrackingConfidence: 0.38,
};

// Active-zone overscan margins so the inner 72% x 76% of camera frame maps to 100% of screen edges
const EDGE_MARGIN_X = 0.14;
const EDGE_MARGIN_Y = 0.12;
const HAND_LOSS_GRACE_MS = 220;
const TWO_HAND_LOSS_GRACE_MS = 420;
const BOTH_PINCH_RELEASE_GRACE_MS = 420;
const MIN_DETECT_INTERVAL_MS = 33;

const PAIR_SIZE_RATIO = 0.55;
const LOCK_HOLD_MS = 1000;
const LOCK_HOLD_GRACE_MS = 220;
const LOCK_IDLE_TIMEOUT_MS = 3200;

const MIN_ALPHA = 0.14;
const MAX_ALPHA = 0.45;

// Binary Open Hand / Closed Fist debounce frames
const FIST_ENGAGE_FRAMES = 2;
const FIST_RELEASE_FRAMES = 2;

function mapAxis(value, margin) {
  const mapped = (value - margin) / (1 - 2 * margin);
  return Math.max(0, Math.min(1, mapped));
}

export function classifyHandPose(lm) {
  const wrist = lm[0];
  const distToWrist = (pt) => Math.hypot(pt.x - wrist.x, pt.y - wrist.y);
  const extRatio = (tipIdx, pipIdx) =>
    distToWrist(lm[tipIdx]) / Math.max(1e-4, distToWrist(lm[pipIdx]));

  const rIndex = extRatio(8, 6);
  const rMiddle = extRatio(12, 10);
  const rRing = extRatio(16, 14);
  const rPinky = extRatio(20, 18);

  const avgExt = (rIndex + rMiddle + rRing + rPinky) * 0.25;
  const curledCount = [rIndex, rMiddle, rRing, rPinky].filter((r) => r < 1.12).length;

  const fistEngage = avgExt < 1.12 || curledCount >= 3;
  const fistRelease = avgExt > 1.24;

  const readiness = Math.max(0, Math.min(1, (1.38 - avgExt) / (1.38 - 1.12)));

  return {
    rIndex,
    rMiddle,
    rRing,
    rPinky,
    avgExt,
    curledCount,
    fistEngage,
    fistRelease,
    readiness,
  };
}

export function isHandPinchingOrGrabbing(lm, wasPinching = false) {
  const palmSize = Math.max(1e-4, Math.hypot(lm[0].x - lm[9].x, lm[0].y - lm[9].y));
  const pinchRatio = Math.hypot(lm[4].x - lm[8].x, lm[4].y - lm[8].y) / palmSize;
  const pose = classifyHandPose(lm);
  if (wasPinching) {
    return !(pinchRatio > 0.88 && pose.fistRelease);
  }
  return pinchRatio < 0.68 || pose.fistEngage || pose.curledCount >= 2;
}

export function isThumbsUp(lm) {
  if (!lm || lm.length < 21) return false;
  const palmSpan = Math.max(1e-4, Math.hypot(lm[0].x - lm[9].x, lm[0].y - lm[9].y));

  // Thumb tip (#4) clearly raised above IP (#3), MCP (#2), and index MCP (#5)
  const tipAboveIp = lm[4].y <= lm[3].y - palmSpan * 0.08;
  const tipAboveMcp = lm[4].y <= lm[2].y - palmSpan * 0.2;
  const tipAboveIndexMcp = lm[4].y <= lm[5].y - palmSpan * 0.12;
  if (!tipAboveIp || !tipAboveMcp || !tipAboveIndexMcp) return false;

  // Thumb extended outward/upward away from palm
  const thumbExtendMcp = Math.hypot(lm[4].x - lm[2].x, lm[4].y - lm[2].y) / palmSpan;
  const thumbExtendIdx = Math.hypot(lm[4].x - lm[5].x, lm[4].y - lm[5].y) / palmSpan;
  if (thumbExtendMcp < 0.45 || thumbExtendIdx < 0.42) return false;

  // Other four fingers folded below the thumb tip
  const pose = classifyHandPose(lm);
  const foldedCount = [pose.rIndex, pose.rMiddle, pose.rRing, pose.rPinky].filter(
    (r) => r < 1.26
  ).length;
  if (foldedCount < 3 && pose.avgExt >= 1.22) return false;

  const indexBelowThumb = lm[8].y > lm[4].y + palmSpan * 0.08;
  const middleBelowThumb = lm[12].y > lm[4].y + palmSpan * 0.08;
  return indexBelowThumb && middleBelowThumb;
}

export function isIndexPointing(lm, wasPointing = false) {
  if (!lm || lm.length < 21) return false;
  const pose = classifyHandPose(lm);
  const { rIndex, rMiddle, rRing, rPinky } = pose;
  const maxOther = Math.max(rMiddle, rRing, rPinky);
  const otherAvg = (rMiddle + rRing + rPinky) / 3;
  const otherCurled = [rMiddle, rRing, rPinky].filter((r) => r < 1.24).length;

  const minIndex = wasPointing ? 1.18 : 1.24;
  const maxOtherLimit = wasPointing ? 1.28 : 1.22;
  const maxOtherAvg = wasPointing ? 1.22 : 1.15;
  const minMargin = wasPointing ? 0.08 : 0.14;

  return (
    rIndex >= minIndex &&
    otherCurled >= 2 &&
    otherAvg < maxOtherAvg &&
    maxOther < maxOtherLimit &&
    rIndex >= maxOther + minMargin
  );
}

export function filterForegroundHands(hands, minPalmSpan = 0.07, pairSizeRatio = PAIR_SIZE_RATIO) {
  if (!Array.isArray(hands) || hands.length === 0) return [];
  const near = hands
    .filter((h) => h && h.palmSpan >= minPalmSpan)
    .sort((a, b) => b.palmSpan - a.palmSpan);
  if (near.length === 0) return [];
  const kept = [near[0]];
  if (near.length >= 2 && near[1].palmSpan >= near[0].palmSpan * pairSizeRatio) {
    kept.push(near[1]);
  }
  return kept;
}

export function normalizeAngleDelta(delta) {
  let d = delta;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function evaluateTwoHandPinch(prevState, handA, handB, options = {}) {
  const allowOpenSpread = Boolean(options.allowOpenSpread);
  const allowOpenCollapse = Boolean(options.allowOpenCollapse);
  const allowPinchIn = options.allowPinchIn !== false;
  const centerX = (handA.x + handB.x) * 0.5;
  const centerY = (handA.y + handB.y) * 0.5;
  const dist = Math.hypot(handB.x - handA.x, handB.y - handA.y);
  const angle = Math.atan2(handB.y - handA.y, handB.x - handA.x);

  if (handA.pinching && handB.pinching) {
    const hasSplitFlags =
      prevState?.triggeredOut !== undefined || prevState?.triggeredIn !== undefined;
    let triggeredOut = prevState?.bothPinching
      ? Boolean(hasSplitFlags ? prevState.triggeredOut : prevState.triggered)
      : false;
    let triggeredIn = prevState?.bothPinching
      ? Boolean(hasSplitFlags ? prevState.triggeredIn : false)
      : false;

    const minDistance = prevState?.bothPinching
      ? triggeredOut
        ? prevState.minDistance
        : Math.min(prevState.minDistance, dist)
      : prevState?.openSpreadActive
      ? Math.min(prevState.openStartDistance, dist)
      : dist;
    const maxDistance = prevState?.bothPinching
      ? triggeredIn
        ? prevState.maxDistance
        : Math.max(prevState.maxDistance, dist)
      : prevState?.openCollapseActive
      ? Math.max(prevState.openMaxDistance, dist)
      : dist;

    const expandDelta = dist - minDistance;
    const collapseDelta = maxDistance - dist;
    const expandProgress = Math.max(0, Math.min(1, expandDelta / 48));
    const pinchInProgress = Math.max(0, Math.min(1, collapseDelta / 68));

    let scaleRatio = 1;
    let deltaAngle = 0;
    let deltaCenterX = 0;
    let deltaCenterY = 0;

    if (prevState?.bothPinching) {
      const prevDist = prevState.distance ?? dist;
      if (prevDist > 45 && Math.abs(dist - prevDist) >= 2.5) {
        const rawScale = dist / prevDist;
        scaleRatio = Math.max(0.86, Math.min(1.18, rawScale));
      }
      const rawAngleDiff = normalizeAngleDelta(angle - (prevState.angle ?? angle));
      deltaAngle = Math.abs(rawAngleDiff) < 0.022 ? 0 : Math.max(-0.2, Math.min(0.2, rawAngleDiff));
      deltaCenterX = Math.max(-45, Math.min(45, centerX - (prevState.centerX ?? centerX)));
      deltaCenterY = Math.max(-45, Math.min(45, centerY - (prevState.centerY ?? centerY)));
    }

    let justPinchedOut = false;
    let justPinchedIn = false;

    if (!triggeredOut) {
      if (
        expandDelta >= 48 ||
        (minDistance > 20 && dist / minDistance >= 1.24 && expandDelta >= 32)
      ) {
        justPinchedOut = true;
        triggeredOut = true;
      }
    }
    if (allowPinchIn && !triggeredIn) {
      if (
        collapseDelta >= 68 ||
        (maxDistance > 110 && dist / maxDistance <= 0.68 && collapseDelta >= 44)
      ) {
        justPinchedIn = true;
        triggeredIn = true;
      }
    }

    return {
      bothPinching: true,
      openSpreadActive: false,
      openStartDistance: minDistance,
      openCollapseActive: false,
      openMaxDistance: maxDistance,
      minDistance,
      maxDistance,
      centerX,
      centerY,
      distance: dist,
      startDistance: minDistance,
      expandDelta,
      collapseDelta,
      expandProgress,
      pinchInProgress,
      angle,
      deltaAngle,
      scaleRatio,
      deltaCenterX,
      deltaCenterY,
      triggered: triggeredOut || triggeredIn,
      triggeredOut,
      triggeredIn,
      justPinchedOut,
      justPinchedIn,
    };
  }

  let openSpreadActive = false;
  let openStartDistance = dist;
  let openCollapseActive = false;
  let openMaxDistance = dist;
  let expandDelta = 0;
  let collapseDelta = 0;
  let expandProgress = 0;
  let pinchInProgress = 0;
  let triggered = false;
  let justPinchedOut = false;
  let justPinchedIn = false;

  if (allowOpenSpread) {
    if (prevState?.openSpreadActive) {
      triggered = Boolean(prevState.triggered);
      openStartDistance = triggered
        ? prevState.openStartDistance
        : Math.min(prevState.openStartDistance, dist);
      openSpreadActive = openStartDistance <= 280;
    } else if (dist <= 280) {
      openStartDistance = dist;
      openSpreadActive = true;
    }

    if (openSpreadActive) {
      expandDelta = dist - openStartDistance;
      expandProgress = Math.max(0, Math.min(1, expandDelta / 72));
      if (!triggered && expandDelta >= 72 && openStartDistance > 15 && dist / openStartDistance >= 1.32) {
        justPinchedOut = true;
        triggered = true;
      }
    }
  } else if (allowOpenCollapse) {
    if (prevState?.openCollapseActive) {
      triggered = Boolean(prevState.triggered);
      openMaxDistance = triggered
        ? prevState.openMaxDistance
        : Math.max(prevState.openMaxDistance, dist);
      openCollapseActive = openMaxDistance >= 220;
    } else if (dist >= 220) {
      openMaxDistance = dist;
      openCollapseActive = true;
    }

    if (openCollapseActive) {
      collapseDelta = openMaxDistance - dist;
      pinchInProgress = Math.max(0, Math.min(1, collapseDelta / 95));
      if (!triggered && collapseDelta >= 95 && openMaxDistance >= 220 && dist / openMaxDistance <= 0.64) {
        justPinchedIn = true;
        triggered = true;
      }
    }
  }

  return {
    bothPinching: false,
    openSpreadActive,
    openStartDistance,
    openCollapseActive,
    openMaxDistance,
    minDistance: dist,
    maxDistance: dist,
    centerX,
    centerY,
    distance: dist,
    startDistance: dist,
    expandDelta,
    collapseDelta,
    expandProgress,
    pinchInProgress,
    angle,
    deltaAngle: 0,
    scaleRatio: 1,
    deltaCenterX: 0,
    deltaCenterY: 0,
    triggered,
    triggeredOut: false,
    triggeredIn: false,
    justPinchedOut,
    justPinchedIn,
  };
}

export class HandTracker {
  constructor(videoEl, canvasEl, state, options = {}) {
    this.videoEl = videoEl;
    this.canvasEl = canvasEl;
    this.state = state;
    this.onStatusChange = options.onStatusChange || (() => {});
    this.onReady = options.onReady || (() => {});
    this.onUserGesture = options.onUserGesture || (() => {});

    this.landmarker = null;
    this.worker = null;
    this.workerReady = false;
    this.workerBusy = false;
    this.bitmapInFlight = false;
    this.pendingLandmarks = null;
    this.hasNewLandmarks = false;

    this.stream = null;
    this._camSwitchSeq = 0;
    this._wakingCamera = false;
    this.lastVideoTime = -1;
    this.lastDetectMs = -Infinity;
    this.handSlots = [this._createSlot(0), this._createSlot(1)];

    this.mouseActive = false;
    this.mouseDown = false;
    this.mouseX = state.width * 0.4;
    this.mouseY = state.height * 0.5;
    this.wheelDeltaY = 0;

    this.twoHandInternal = this._emptyTwoHandInternal();
    this.lastTwoHandsSeenMs = -Infinity;
    this.lastBothPinchMs = -Infinity;
    this.twoHandLeftPinching = false;
    this.twoHandRightPinching = false;
    this.smoothTwoA = null;
    this.smoothTwoB = null;

    this.lockActive = false;
    this.lockHoldStartMs = 0;
    this.lastThumbsMatchMs = -Infinity;
    this.lastMatchThumbs = [];
    this.lockedSlots = [];
    this.lastLockedSeenMs = -Infinity;

    this._bindMouseListeners();
  }

  _createSlot(id) {
    return {
      id,
      active: false,
      smoothX: this.state.width * (id === 0 ? 0.38 : 0.62),
      smoothY: this.state.height * 0.5,
      lastTargetX: this.state.width * (id === 0 ? 0.38 : 0.62),
      lastTargetY: this.state.height * 0.5,
      hasSmoothInit: false,
      grabbing: false,
      grabReadiness: 0,
      engageFrames: 0,
      releaseFrames: 0,
      prevGrabbing: false,
      pointing: false,
      lastSeenMs: -Infinity,
    };
  }

  _resetSlot(slot) {
    slot.active = false;
    slot.hasSmoothInit = false;
    slot.grabbing = false;
    slot.grabReadiness = 0;
    slot.engageFrames = 0;
    slot.releaseFrames = 0;
    slot.pointing = false;
    slot.lastSeenMs = -Infinity;
  }

  resetOperatorLock() {
    this.lockActive = false;
    this.lockHoldStartMs = 0;
    this.lastThumbsMatchMs = -Infinity;
    this.lastMatchThumbs = [];
    this.lockedSlots = [];
    this.lastLockedSeenMs = -Infinity;
    for (const slot of this.handSlots) {
      slot.engageFrames = 0;
      slot.releaseFrames = 0;
      slot.grabbing = false;
      slot.grabReadiness = 0;
      slot.pointing = false;
    }
    this._resetTwoHandInternal();

    const ol = this.state.operatorLock;
    if (ol) {
      ol.locked = false;
      ol.progress = 0;
      ol.charging = false;
      ol.chargingHands = [];
      ol.lockedCount = 0;
      ol.idleRemainingMs = 0;
      ol.justLocked = false;
      ol.lockOriginHands = [];
    }
  }

  _emptyTwoHandInternal() {
    return {
      bothPinching: false,
      openSpreadActive: false,
      openStartDistance: 0,
      openCollapseActive: false,
      openMaxDistance: 0,
      minDistance: 0,
      maxDistance: 0,
      startDistance: 0,
      distance: 0,
      angle: 0,
      centerX: 0,
      centerY: 0,
      triggered: false,
      triggeredOut: false,
      triggeredIn: false,
    };
  }

  _resetTwoHandInternal() {
    this.twoHandInternal = this._emptyTwoHandInternal();
    this.twoHandLeftPinching = false;
    this.twoHandRightPinching = false;
    this.smoothTwoA = null;
    this.smoothTwoB = null;
  }

  /**
   * Re-anchors distance calipers on state transition (e.g. workbench -> hologram)
   * without dropping active ☝️☝️ tracking.
   */
  resetTwoHandCalipers() {
    const t = this.twoHandInternal;
    if (t?.bothPinching) {
      t.minDistance = t.distance;
      t.maxDistance = t.distance;
      t.startDistance = t.distance;
      t.triggered = false;
      t.triggeredOut = false;
      t.triggeredIn = false;
    }
    const th = this.state?.twoHand;
    if (th) {
      th.startDistance = th.distance || 0;
      th.expandDelta = 0;
      th.collapseDelta = 0;
      th.expandProgress = 0;
      th.pinchInProgress = 0;
      th.justPinchedOut = false;
      th.justPinchedIn = false;
    }
  }

  _bindMouseListeners() {
    const updatePos = (e) => {
      const rect = this.canvasEl.getBoundingClientRect();
      this.mouseX = e.clientX - rect.left;
      this.mouseY = e.clientY - rect.top;
      this.mouseActive = true;
    };

    this.canvasEl.addEventListener('pointermove', updatePos);

    this.canvasEl.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      this.onUserGesture();
      updatePos(e);
      this.mouseDown = true;
      this.canvasEl.setPointerCapture?.(e.pointerId);
    });

    const releasePointer = (e) => {
      updatePos(e);
      this.mouseDown = false;
    };
    window.addEventListener('pointerup', releasePointer);
    this.canvasEl.addEventListener('pointercancel', releasePointer);

    this.canvasEl.addEventListener(
      'wheel',
      (e) => {
        this.wheelDeltaY += e.deltaY;
      },
      { passive: true }
    );
  }

  async _startCamera() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('Webcam API unavailable in this browser.');
    }

    const resKey = this.state.settings?.cameraRes || '720p';
    const res = CAMERA_RES_MAP[resKey] || CAMERA_RES_MAP['720p'];

    if (!this.stream) {
      try {
        this.stream = await navigator.mediaDevices.getUserMedia({
          video: {
            width: { ideal: res.width },
            height: { ideal: res.height },
            frameRate: { ideal: 30 },
            facingMode: 'user',
          },
          audio: false,
        });
      } catch (constraintErr) {
        if (res.width !== 1280) {
          this.stream = await navigator.mediaDevices.getUserMedia({
            video: {
              width: { ideal: 1280 },
              height: { ideal: 720 },
              frameRate: { ideal: 30 },
              facingMode: 'user',
            },
            audio: false,
          });
        } else {
          throw constraintErr;
        }
      }
    }

    this.videoEl.srcObject = this.stream;
    if (this.videoEl.readyState < 1) {
      await new Promise((resolve) => {
        this.videoEl.addEventListener('loadedmetadata', resolve, { once: true });
      });
    }
    await this.videoEl.play();
    this.state.tracker.cameraActive = true;
  }

  async applyCameraResolution() {
    if (!this.state.tracker.cameraActive && !this.stream) return;
    const seq = ++this._camSwitchSeq;
    const resKey = this.state.settings?.cameraRes || '720p';
    const res = CAMERA_RES_MAP[resKey] || CAMERA_RES_MAP['720p'];

    const track = this.stream?.getVideoTracks?.()[0];
    if (track && typeof track.applyConstraints === 'function') {
      try {
        await track.applyConstraints({
          width: { ideal: res.width },
          height: { ideal: res.height },
          frameRate: { ideal: 30 },
        });
        if (seq !== this._camSwitchSeq) return;
        return;
      } catch {
        if (seq !== this._camSwitchSeq) return;
      }
    }

    this._stopCamera();
    try {
      await this._startCamera();
      if (seq !== this._camSwitchSeq) {
        return;
      }
    } catch (err) {
      if (seq === this._camSwitchSeq) {
        console.warn('Unable to switch camera resolution:', err);
      }
    }
  }

  async _initWorker() {
    if (typeof Worker === 'undefined' || typeof createImageBitmap !== 'function') {
      return false;
    }
    return new Promise((resolve) => {
      let settled = false;
      const done = (ok) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(ok);
      };
      const timer = setTimeout(() => {
        if (!settled && this.worker) {
          this.worker.terminate();
          this.worker = null;
        }
        done(false);
      }, 6000);

      try {
        const w = new Worker('/mediapipe/handWorker.js');
        w.onmessage = (event) => {
          const msg = event.data;
          if (!msg) return;
          if (msg.type === 'ready') {
            this.workerReady = true;
            done(true);
          } else if (msg.type === 'error') {
            w.terminate();
            this.worker = null;
            done(false);
          } else if (msg.type === 'result') {
            this.workerBusy = false;
            this.pendingLandmarks = msg.landmarks || [];
            this.hasNewLandmarks = true;
          }
        };
        w.onerror = () => {
          w.terminate();
          this.worker = null;
          done(false);
        };
        this.worker = w;
        w.postMessage({ type: 'init', config: MEDIAPIPE_CONFIG });
      } catch (err) {
        done(false);
      }
    });
  }

  _dispatchWorkerFrame(nowMs) {
    if (!this.workerReady || !this.worker || this.workerBusy || this.bitmapInFlight) return;
    const resizeWidth = this.state.settings?.trackingInputWidth || 320;
    const resizeHeight = Math.round((resizeWidth * 9) / 16);
    this.bitmapInFlight = true;
    createImageBitmap(this.videoEl, { resizeWidth, resizeHeight })
      .then((bitmap) => {
        this.bitmapInFlight = false;
        if (!this.workerReady || !this.worker || this.workerBusy) {
          if (typeof bitmap.close === 'function') bitmap.close();
          return;
        }
        this.workerBusy = true;
        this.worker.postMessage({ type: 'frame', bitmap, timestampMs: nowMs }, [bitmap]);
      })
      .catch(() => {
        this.bitmapInFlight = false;
      });
  }

  async _loadLandmarker() {
    if (this.workerReady || this.landmarker) return;
    const workerOk = await this._initWorker();
    if (workerOk) return;

    const vision = await FilesetResolver.forVisionTasks(MEDIAPIPE_CONFIG.wasmRoot);
    try {
      this.landmarker = await HandLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: MEDIAPIPE_CONFIG.modelAssetPath,
          delegate: 'GPU',
        },
        runningMode: 'VIDEO',
        numHands: MEDIAPIPE_CONFIG.numHands,
        minHandDetectionConfidence: MEDIAPIPE_CONFIG.minHandDetectionConfidence,
        minHandPresenceConfidence: MEDIAPIPE_CONFIG.minHandPresenceConfidence,
        minTrackingConfidence: MEDIAPIPE_CONFIG.minTrackingConfidence,
      });
    } catch (gpuErr) {
      console.warn('GPU delegate unavailable, falling back to CPU:', gpuErr);
      this.landmarker = await HandLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: MEDIAPIPE_CONFIG.modelAssetPath,
          delegate: 'CPU',
        },
        runningMode: 'VIDEO',
        numHands: MEDIAPIPE_CONFIG.numHands,
        minHandDetectionConfidence: MEDIAPIPE_CONFIG.minHandDetectionConfidence,
        minHandPresenceConfidence: MEDIAPIPE_CONFIG.minHandPresenceConfidence,
        minTrackingConfidence: MEDIAPIPE_CONFIG.minTrackingConfidence,
      });
    }
  }

  async init() {
    try {
      this.onStatusChange('Starting webcam & loading local HandLandmarker…');
      await this._startCamera();

      if (this.state.tracker.mouseOnly) {
        this._stopCamera();
        return;
      }

      try {
        await this._loadLandmarker();
      } catch (lmErr) {
        console.warn('HandLandmarker failed to load; keeping AR video active:', lmErr);
      }

      if (this.state.tracker.mouseOnly) {
        this._stopCamera();
        return;
      }

      const hasTracker = this.workerReady || this.landmarker;
      this.state.tracker.ready = true;
      this.state.tracker.statusText = hasTracker ? 'Camera ready' : 'AR video (mouse)';
      this.onStatusChange(hasTracker ? 'Hand tracking ready' : 'AR camera ready');
      this.onReady({ mode: 'hand' });
    } catch (err) {
      console.warn('Hand tracking fallback to mouse:', err);
      this.enableMouseFallback('Mouse mode');
    }
  }

  async enableArCamera() {
    try {
      this.state.tracker.cameraSleeping = false;
      this.state.tracker.mouseOnly = false;
      document.body.classList.remove('mouse-mode');
      await this._startCamera();
      if (!this.workerReady && !this.landmarker) {
        await this._loadLandmarker().catch((err) => {
          console.warn('HandLandmarker failed to load on AR toggle:', err);
        });
      }
      this.state.tracker.statusText =
        this.workerReady || this.landmarker ? 'Camera ready' : 'AR video (mouse)';
      return true;
    } catch (err) {
      console.warn('Unable to start AR camera:', err);
      this.state.tracker.mouseOnly = true;
      document.body.classList.add('mouse-mode');
      return false;
    }
  }

  _stopCamera() {
    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        track.stop();
      }
      this.stream = null;
    }
    this.state.tracker.cameraActive = false;
  }

  sleepCamera() {
    if (!this.state.tracker.cameraActive && !this.stream) return;
    this._stopCamera();
    if (this.videoEl) {
      this.videoEl.srcObject = null;
    }
    this.resetOperatorLock();
    for (const slot of this.handSlots) {
      this._resetSlot(slot);
    }
    this.state.tracker.cameraSleeping = true;
    this.state.tracker.statusText = 'Camera sleeping';
  }

  async wakeCamera() {
    if (this._wakingCamera) return false;
    this._wakingCamera = true;
    this.state.tracker.cameraSleeping = false;
    try {
      return await this.enableArCamera();
    } finally {
      this._wakingCamera = false;
    }
  }

  enableMouseFallback(statusText = 'Mouse mode') {
    this._stopCamera();
    this.state.tracker.cameraSleeping = false;
    this.state.tracker.mouseOnly = true;
    this.state.tracker.ready = true;
    this.state.tracker.statusText = statusText;
    this.state.viewMode = 'workbench';
    document.body.classList.add('mouse-mode');
    this.onStatusChange(statusText);
    this.onReady({ mode: 'mouse' });
  }

  consumeWheelDelta() {
    const dy = this.wheelDeltaY;
    this.wheelDeltaY = 0;
    return dy;
  }

  update(nowMs) {
    const cursor = this.state.cursor;
    const twoHand = this.state.twoHand;
    const settings = this.state.settings;
    const ol = this.state.operatorLock;
    const lockMode = settings?.operatorLockMode || 'off';
    const minSpan = settings?.crowdMinHandSize ?? 0.07;

    if (ol) {
      ol.mode = lockMode;
      ol.justLocked = false;
    }
    if (lockMode === 'off' && (this.lockActive || this.lockHoldStartMs > 0 || ol?.charging)) {
      this.resetOperatorLock();
    }

    const twoHandEnabled = settings?.twoHandEnabled !== false;
    let detectIntervalMs = Math.round(1000 / Math.max(10, settings?.trackingRateHz || 30));
    if (lockMode !== 'off' && !this.lockActive && !ol?.charging) {
      // 5 Hz Eco-Standby polling while waiting for operator 👍👍 lock
      detectIntervalMs = Math.max(detectIntervalMs, 200);
    }
    const smoothNorm = settings?.handSmoothing ?? 0.5;
    const minAlpha = 0.26 - smoothNorm * 0.19;
    const maxAlpha = 0.65 - smoothNorm * 0.39;
    let twoHandActiveNow = false;
    let twoHandEval = null;
    let mappedHands = null;
    const slot0 = this.handSlots[0];
    const slot1 = this.handSlots[1];

    if (
      this.state.tracker.gesturesEnabled &&
      !this.state.tracker.mouseOnly &&
      !this.state.tracker.cameraSleeping &&
      (this.workerReady || this.landmarker) &&
      this.state.tracker.cameraActive &&
      this.videoEl.readyState >= 2
    ) {
      const videoTime = this.videoEl.currentTime;

      if (this.workerReady) {
        if (videoTime !== this.lastVideoTime && nowMs - this.lastDetectMs >= detectIntervalMs) {
          this.lastVideoTime = videoTime;
          this.lastDetectMs = nowMs;
          this._dispatchWorkerFrame(nowMs);
        }
      } else if (videoTime !== this.lastVideoTime && nowMs - this.lastDetectMs >= detectIntervalMs) {
        this.lastVideoTime = videoTime;
        this.lastDetectMs = nowMs;
        const result = this.landmarker.detectForVideo(this.videoEl, nowMs);
        this.pendingLandmarks = result?.landmarks || [];
        this.hasNewLandmarks = true;
      }

      if (this.hasNewLandmarks) {
        this.hasNewLandmarks = false;
        const landmarks = this.pendingLandmarks || [];
        const mapped = landmarks.map((handLm) => {
          const palmNormX = (handLm[0].x + handLm[5].x + handLm[9].x + handLm[17].x) * 0.25;
          const palmNormY = (handLm[0].y + handLm[5].y + handLm[9].y + handLm[17].y) * 0.25;
          const mirroredX = 1 - palmNormX;
          const x = mapAxis(mirroredX, EDGE_MARGIN_X) * this.state.width;
          const y = mapAxis(palmNormY, EDGE_MARGIN_Y) * this.state.height;
          const tipX = mapAxis(1 - handLm[8].x, EDGE_MARGIN_X) * this.state.width;
          const tipY = mapAxis(handLm[8].y, EDGE_MARGIN_Y) * this.state.height;
          const palmSpan = Math.hypot(handLm[0].x - handLm[9].x, handLm[0].y - handLm[9].y);
          return {
            lm: handLm,
            x,
            y,
            tipX,
            tipY,
            palmSpan,
            thumbsUp: isThumbsUp(handLm),
          };
        });

        const nearHands = mapped.filter((h) => h.palmSpan >= minSpan);
        let allHands = [];

        if (lockMode === 'off') {
          allHands = filterForegroundHands(nearHands, 0, PAIR_SIZE_RATIO);
        } else {
          const reqCount = lockMode === 'double' ? 2 : 1;

          if (!this.lockActive) {
            const candidates = filterForegroundHands(nearHands, 0, PAIR_SIZE_RATIO);
            const thumbsHands = candidates.filter((h) => h.thumbsUp);
            if (ol) {
              ol.chargingHands = candidates.map((h) => ({
                x: h.x,
                y: h.y,
                palmSpan: h.palmSpan,
                thumbsUp: h.thumbsUp,
              }));
            }

            if (thumbsHands.length >= reqCount) {
              if (this.lockHoldStartMs === 0) {
                this.lockHoldStartMs = nowMs;
              }
              this.lastThumbsMatchMs = nowMs;
              this.lastMatchThumbs = thumbsHands.slice(0, reqCount);
              const elapsed = nowMs - this.lockHoldStartMs;
              if (elapsed >= LOCK_HOLD_MS) {
                this.lockActive = true;
                this.lastLockedSeenMs = nowMs;
                this.lockHoldStartMs = 0;
                this.lockedSlots = this.lastMatchThumbs.map((h) => ({
                  x: h.x,
                  y: h.y,
                  palmSpan: h.palmSpan,
                  lastSeenMs: nowMs,
                }));
                allHands = this.lastMatchThumbs;
                if (ol) {
                  ol.locked = true;
                  ol.progress = 1;
                  ol.charging = false;
                  ol.chargingHands = [];
                  ol.lockedAtMs = nowMs;
                  ol.lockOriginHands = this.lockedSlots.map((s) => ({ x: s.x, y: s.y }));
                  ol.lockedCount = this.lockedSlots.length;
                  ol.idleRemainingMs = 0;
                  ol.justLocked = true;
                }
              } else if (ol) {
                ol.progress = Math.max(0, Math.min(1, elapsed / LOCK_HOLD_MS));
                ol.charging = true;
              }
            } else if (this.lockHoldStartMs > 0 && nowMs - this.lastThumbsMatchMs <= LOCK_HOLD_GRACE_MS) {
              if (ol) {
                ol.charging = true;
              }
            } else {
              this.lockHoldStartMs = 0;
              this.lastMatchThumbs = [];
              if (ol) {
                ol.progress = 0;
                ol.charging = false;
              }
            }
          } else {
            // Spatial + size continuity tracking for locked operator slots
            const maxJump = Math.max(260, this.state.width * 0.24);
            const usedIdx = new Set();
            const matched = [];
            const matchedIndices = new Array(this.lockedSlots.length).fill(-1);

            for (let sIdx = 0; sIdx < this.lockedSlots.length; sIdx++) {
              const slot = this.lockedSlots[sIdx];
              let bestIdx = -1;
              let bestDist = maxJump;
              for (let hIdx = 0; hIdx < nearHands.length; hIdx++) {
                if (usedIdx.has(hIdx)) continue;
                const cand = nearHands[hIdx];
                const ratio = cand.palmSpan / Math.max(1e-4, slot.palmSpan);
                if (ratio < 0.48 || ratio > 2.1) continue;
                const d = Math.hypot(cand.x - slot.x, cand.y - slot.y);
                if (d <= bestDist) {
                  bestDist = d;
                  bestIdx = hIdx;
                }
              }
              if (bestIdx !== -1) {
                usedIdx.add(bestIdx);
                matchedIndices[sIdx] = bestIdx;
                const chosen = nearHands[bestIdx];
                slot.x = chosen.x;
                slot.y = chosen.y;
                slot.palmSpan = chosen.palmSpan;
                slot.lastSeenMs = nowMs;
                matched.push(chosen);
              }
            }

            if (lockMode === 'double' && matched.length === 1 && this.lockedSlots.length === 2) {
              const missingIdx = matchedIndices[0] === -1 ? 0 : 1;
              const missingSlot = this.lockedSlots[missingIdx];
              const activeHand = matched[0];
              if (nowMs - missingSlot.lastSeenMs > 450) {
                const reJoin = nearHands
                  .map((h, i) => ({ h, i }))
                  .filter(({ h, i }) => !usedIdx.has(i) && h.palmSpan >= activeHand.palmSpan * 0.58)
                  .sort((a, b) => b.h.palmSpan - a.h.palmSpan);
                if (reJoin.length > 0) {
                  const chosen = reJoin[0].h;
                  missingSlot.x = chosen.x;
                  missingSlot.y = chosen.y;
                  missingSlot.palmSpan = chosen.palmSpan;
                  missingSlot.lastSeenMs = nowMs;
                  matched.push(chosen);
                }
              }
            }

            if (matched.length > 0) {
              this.lastLockedSeenMs = nowMs;
              if (ol) {
                ol.lockedCount = matched.length;
                ol.idleRemainingMs = 0;
              }
              allHands = matched;
            } else {
              const remaining = LOCK_IDLE_TIMEOUT_MS - (nowMs - this.lastLockedSeenMs);
              if (remaining <= 0) {
                this.resetOperatorLock();
              } else if (ol) {
                ol.lockedCount = 0;
                ol.idleRemainingMs = remaining;
              }
            }
          }
        }

        // Update independent handSlots (0 & 1) cleanly without swapping mid-drag
        const assignHandToSlot = (slot, rawHand) => {
          slot.active = true;
          slot.lastSeenMs = nowMs;
          slot.lastTargetX = rawHand.x;
          slot.lastTargetY = rawHand.y;
          if (!slot.hasSmoothInit) {
            slot.smoothX = rawHand.x;
            slot.smoothY = rawHand.y;
            slot.hasSmoothInit = true;
          } else {
            const dist = Math.hypot(rawHand.x - slot.smoothX, rawHand.y - slot.smoothY);
            const speedT = Math.min(1, dist / 95);
            const alpha = minAlpha + (maxAlpha - minAlpha) * speedT;
            slot.smoothX += alpha * (rawHand.x - slot.smoothX);
            slot.smoothY += alpha * (rawHand.y - slot.smoothY);
          }

          const pose = classifyHandPose(rawHand.lm);
          slot.grabReadiness = pose.readiness;
          slot.pointing = isIndexPointing(rawHand.lm, slot.pointing);

          // While index-pointing ☝️, never engage closed-fist grab
          if (slot.pointing) {
            slot.grabbing = false;
            slot.engageFrames = 0;
            slot.releaseFrames = 0;
          } else if (!slot.grabbing) {
            if (pose.fistEngage) {
              slot.engageFrames += 1;
              if (slot.engageFrames >= FIST_ENGAGE_FRAMES) {
                slot.grabbing = true;
                slot.engageFrames = 0;
                slot.releaseFrames = 0;
              }
            } else {
              slot.engageFrames = 0;
            }
          } else if (pose.fistRelease) {
            slot.releaseFrames += 1;
            if (slot.releaseFrames >= FIST_RELEASE_FRAMES) {
              slot.grabbing = false;
              slot.releaseFrames = 0;
              slot.engageFrames = 0;
            }
          } else {
            slot.releaseFrames = 0;
          }
        };

        if (allHands.length === 1) {
          let targetSlot = slot0;
          if (slot0.active && slot1.active) {
            const d0 = Math.hypot(allHands[0].x - slot0.smoothX, allHands[0].y - slot0.smoothY);
            const d1 = Math.hypot(allHands[0].x - slot1.smoothX, allHands[0].y - slot1.smoothY);
            targetSlot = d0 <= d1 ? slot0 : slot1;
          } else if (slot1.active && !slot0.active) {
            targetSlot = slot1;
          }
          assignHandToSlot(targetSlot, allHands[0]);
          const otherSlot = targetSlot === slot0 ? slot1 : slot0;
          if (otherSlot.active && nowMs - otherSlot.lastSeenMs > HAND_LOSS_GRACE_MS) {
            this._resetSlot(otherSlot);
          }
        } else if (allHands.length >= 2) {
          let pairForSlot0 = 0;
          let pairForSlot1 = 1;
          if (slot0.hasSmoothInit && slot1.hasSmoothInit) {
            const costDirect =
              Math.hypot(allHands[0].x - slot0.smoothX, allHands[0].y - slot0.smoothY) +
              Math.hypot(allHands[1].x - slot1.smoothX, allHands[1].y - slot1.smoothY);
            const costCross =
              Math.hypot(allHands[1].x - slot0.smoothX, allHands[1].y - slot0.smoothY) +
              Math.hypot(allHands[0].x - slot1.smoothX, allHands[0].y - slot1.smoothY);
            if (costCross < costDirect) {
              pairForSlot0 = 1;
              pairForSlot1 = 0;
            }
          } else if (slot0.hasSmoothInit) {
            const d0 = Math.hypot(allHands[0].x - slot0.smoothX, allHands[0].y - slot0.smoothY);
            const d1 = Math.hypot(allHands[1].x - slot0.smoothX, allHands[1].y - slot0.smoothY);
            if (d1 < d0) {
              pairForSlot0 = 1;
              pairForSlot1 = 0;
            }
          } else if (allHands[1].x < allHands[0].x) {
            pairForSlot0 = 1;
            pairForSlot1 = 0;
          }
          assignHandToSlot(slot0, allHands[pairForSlot0]);
          assignHandToSlot(slot1, allHands[pairForSlot1]);
        } else {
          for (const slot of this.handSlots) {
            if (slot.active && nowMs - slot.lastSeenMs > HAND_LOSS_GRACE_MS) {
              this._resetSlot(slot);
            }
          }
        }

        // ☝️☝️ Two-Index-Finger Hologram Control (tracks exact index fingertips lm[8])
        if (twoHandEnabled && allHands.length >= 2) {
          const [leftRaw, rightRaw] =
            allHands[0].tipX <= allHands[1].tipX
              ? [allHands[0], allHands[1]]
              : [allHands[1], allHands[0]];

          if (!this.smoothTwoA || !this.smoothTwoB) {
            this.smoothTwoA = { x: leftRaw.tipX, y: leftRaw.tipY };
            this.smoothTwoB = { x: rightRaw.tipX, y: rightRaw.tipY };
          } else {
            this.smoothTwoA.x += 0.45 * (leftRaw.tipX - this.smoothTwoA.x);
            this.smoothTwoA.y += 0.45 * (leftRaw.tipY - this.smoothTwoA.y);
            this.smoothTwoB.x += 0.45 * (rightRaw.tipX - this.smoothTwoB.x);
            this.smoothTwoB.y += 0.45 * (rightRaw.tipY - this.smoothTwoB.y);
          }

          this.twoHandLeftPinching = isIndexPointing(leftRaw.lm, this.twoHandLeftPinching);
          this.twoHandRightPinching = isIndexPointing(rightRaw.lm, this.twoHandRightPinching);

          let effectiveLeftPoint = this.twoHandLeftPinching;
          let effectiveRightPoint = this.twoHandRightPinching;
          if (effectiveLeftPoint && effectiveRightPoint) {
            this.lastBothPinchMs = nowMs;
          } else if (
            this.twoHandInternal.bothPinching &&
            nowMs - this.lastBothPinchMs <= BOTH_PINCH_RELEASE_GRACE_MS
          ) {
            effectiveLeftPoint = true;
            effectiveRightPoint = true;
          }

          const hA = { x: this.smoothTwoA.x, y: this.smoothTwoA.y, pinching: effectiveLeftPoint };
          const hB = { x: this.smoothTwoB.x, y: this.smoothTwoB.y, pinching: effectiveRightPoint };
          twoHandEval = evaluateTwoHandPinch(this.twoHandInternal, hA, hB, {
            allowOpenSpread: false,
            allowOpenCollapse: false,
            allowPinchIn: Boolean(this.state.hologram?.active),
          });
          this.twoHandInternal = {
            bothPinching: twoHandEval.bothPinching,
            openSpreadActive: twoHandEval.openSpreadActive,
            openStartDistance: twoHandEval.openStartDistance,
            openCollapseActive: twoHandEval.openCollapseActive,
            openMaxDistance: twoHandEval.openMaxDistance,
            minDistance: twoHandEval.minDistance,
            maxDistance: twoHandEval.maxDistance,
            startDistance: twoHandEval.startDistance,
            distance: twoHandEval.distance,
            angle: twoHandEval.angle,
            centerX: twoHandEval.centerX,
            centerY: twoHandEval.centerY,
            triggered: twoHandEval.triggered,
            triggeredOut: twoHandEval.triggeredOut,
            triggeredIn: twoHandEval.triggeredIn,
          };
          mappedHands = { hA, hB };
          this.lastTwoHandsSeenMs = nowMs;
          twoHandActiveNow = Boolean(twoHandEval.bothPinching);
        } else if (twoHandEnabled && nowMs - this.lastTwoHandsSeenMs <= TWO_HAND_LOSS_GRACE_MS && twoHand.active) {
          twoHandActiveNow = true;
        } else {
          this._resetTwoHandInternal();
        }
      } else {
        // Inter-frame handling: keep lock charging ring smooth, coast active slots, enforce idle unlock
        if (lockMode !== 'off' && !this.lockActive && this.lockHoldStartMs > 0) {
          if (nowMs - this.lastThumbsMatchMs <= LOCK_HOLD_GRACE_MS) {
            const elapsed = nowMs - this.lockHoldStartMs;
            if (elapsed >= LOCK_HOLD_MS && this.lastMatchThumbs.length > 0) {
              this.lockActive = true;
              this.lastLockedSeenMs = nowMs;
              this.lockHoldStartMs = 0;
              this.lockedSlots = this.lastMatchThumbs.map((h) => ({
                x: h.x,
                y: h.y,
                palmSpan: h.palmSpan,
                lastSeenMs: nowMs,
              }));
              if (ol) {
                ol.locked = true;
                ol.progress = 1;
                ol.charging = false;
                ol.chargingHands = [];
                ol.lockedAtMs = nowMs;
                ol.lockOriginHands = this.lockedSlots.map((s) => ({ x: s.x, y: s.y }));
                ol.lockedCount = this.lockedSlots.length;
                ol.idleRemainingMs = 0;
                ol.justLocked = true;
              }
            } else if (ol) {
              ol.progress = Math.max(0, Math.min(1, elapsed / LOCK_HOLD_MS));
              ol.charging = true;
            }
          } else {
            this.lockHoldStartMs = 0;
            this.lastMatchThumbs = [];
            if (ol) {
              ol.progress = 0;
              ol.charging = false;
            }
          }
        }

        let anySlotAlive = false;
        for (const slot of this.handSlots) {
          if (slot.active && (lockMode === 'off' || this.lockActive) && nowMs - slot.lastSeenMs <= HAND_LOSS_GRACE_MS) {
            anySlotAlive = true;
            if (slot.hasSmoothInit) {
              const dist = Math.hypot(slot.lastTargetX - slot.smoothX, slot.lastTargetY - slot.smoothY);
              const speedT = Math.min(1, dist / 95);
              const alpha = (minAlpha + (maxAlpha - minAlpha) * speedT) * 0.65;
              slot.smoothX += alpha * (slot.lastTargetX - slot.smoothX);
              slot.smoothY += alpha * (slot.lastTargetY - slot.smoothY);
            }
          } else if (slot.active) {
            this._resetSlot(slot);
          }
        }
        twoHandActiveNow = twoHandEnabled && twoHand.active && (lockMode === 'off' || this.lockActive);

        if (!anySlotAlive && lockMode !== 'off' && this.lockActive) {
          const remaining = LOCK_IDLE_TIMEOUT_MS - (nowMs - this.lastLockedSeenMs);
          if (remaining <= 0) {
            this.resetOperatorLock();
          } else if (ol) {
            ol.lockedCount = 0;
            ol.idleRemainingMs = remaining;
          }
        }
      }
    } else {
      if (!this.state.tracker.gesturesEnabled && (this.lockActive || this.lockHoldStartMs > 0 || ol?.charging)) {
        this.resetOperatorLock();
      }
      for (const slot of this.handSlots) {
        this._resetSlot(slot);
      }
      this._resetTwoHandInternal();
    }

    if (twoHandEval && mappedHands && twoHandEval.bothPinching) {
      twoHand.active = true;
      twoHand.handA = mappedHands.hA;
      twoHand.handB = mappedHands.hB;
      twoHand.bothPinching = true;
      twoHand.openSpreadActive = false;
      twoHand.openCollapseActive = false;
      twoHand.centerX = twoHandEval.centerX;
      twoHand.centerY = twoHandEval.centerY;
      twoHand.distance = twoHandEval.distance;
      twoHand.startDistance = twoHandEval.startDistance;
      twoHand.expandDelta = twoHandEval.expandDelta;
      twoHand.collapseDelta = twoHandEval.collapseDelta;
      twoHand.expandProgress = twoHandEval.expandProgress;
      twoHand.pinchInProgress = twoHandEval.pinchInProgress;
      twoHand.angle = twoHandEval.angle;
      twoHand.deltaAngle = twoHandEval.deltaAngle;
      twoHand.scaleRatio = twoHandEval.scaleRatio;
      twoHand.deltaCenterX = twoHandEval.deltaCenterX;
      twoHand.deltaCenterY = twoHandEval.deltaCenterY;
      twoHand.justPinchedOut = twoHandEval.justPinchedOut;
      twoHand.justPinchedIn = twoHandEval.justPinchedIn;
    } else if (!twoHandActiveNow) {
      twoHand.active = false;
      twoHand.bothPinching = false;
      twoHand.openSpreadActive = false;
      twoHand.openCollapseActive = false;
      twoHand.expandDelta = 0;
      twoHand.collapseDelta = 0;
      twoHand.expandProgress = 0;
      twoHand.pinchInProgress = 0;
      twoHand.deltaAngle = 0;
      twoHand.scaleRatio = 1;
      twoHand.deltaCenterX = 0;
      twoHand.deltaCenterY = 0;
      twoHand.justPinchedOut = false;
      twoHand.justPinchedIn = false;
    } else {
      // Video frame did not advance inside grace window: clear deltas & one-shot triggers
      twoHand.deltaAngle = 0;
      twoHand.scaleRatio = 1;
      twoHand.deltaCenterX = 0;
      twoHand.deltaCenterY = 0;
      twoHand.justPinchedOut = false;
      twoHand.justPinchedIn = false;
    }

    const anyHandActive = slot0.active || slot1.active;

    for (let i = 0; i < 2; i++) {
      const slot = this.handSlots[i];
      const hand = this.state.hands[i];
      hand.handDetected = slot.active;

      if (slot.active) {
        hand.source = 'hand';
        hand.x = slot.smoothX;
        hand.y = slot.smoothY;
        hand.palmY = slot.smoothY;
        hand.pinching = slot.grabbing;
        hand.pointing = slot.pointing;
        hand.multiPinching = false;
        hand.fist = false;
        hand.pinchReadiness = slot.grabReadiness;
        hand.visible = true;
      } else if (
        i === 0 &&
        !anyHandActive &&
        (this.mouseActive || this.state.tracker.mouseOnly || !this.state.tracker.gesturesEnabled)
      ) {
        hand.source = 'mouse';
        hand.x = this.mouseX;
        hand.y = this.mouseY;
        hand.palmY = this.mouseY;
        hand.pinching = this.mouseDown;
        hand.pointing = false;
        hand.multiPinching = false;
        hand.fist = false;
        hand.pinchReadiness = this.mouseDown ? 1 : 0;
        hand.visible = true;
      } else {
        hand.visible = false;
        hand.pinching = false;
        hand.pointing = false;
        hand.multiPinching = false;
        hand.fist = false;
        hand.pinchReadiness = 0;
      }

      hand.justPinched = hand.pinching && !slot.prevGrabbing;
      hand.justReleased = !hand.pinching && slot.prevGrabbing;
      slot.prevGrabbing = hand.pinching;

      hand.justMultiPinched = false;
      hand.justMultiReleased = false;
      hand.justFist = false;
      hand.justFistReleased = false;
    }

    if (this.state.tracker.cameraSleeping) {
      this.state.tracker.statusText = 'Camera sleeping';
    } else if (anyHandActive) {
      const activeHandsCount = (slot0.active ? 1 : 0) + (slot1.active ? 1 : 0);
      this.state.tracker.statusText = twoHand.bothPinching
        ? '☝️☝️ Hologram control'
        : slot0.grabbing && slot1.grabbing
        ? 'Dual grab (2 hands)'
        : slot0.grabbing || slot1.grabbing
        ? 'Grab (fist)'
        : activeHandsCount === 2
        ? '2 Hands active'
        : 'Open hand';
    } else if (this.mouseActive || this.state.tracker.mouseOnly || !this.state.tracker.gesturesEnabled) {
      this.state.tracker.statusText = !this.state.tracker.gesturesEnabled
        ? 'Gestures off'
        : this.state.tracker.mouseOnly
        ? 'Mouse mode'
        : ol?.charging
        ? 'Authenticating 👍…'
        : lockMode !== 'off' && !this.lockActive
        ? 'Standby (👍 lock)'
        : 'Mouse fallback';
    } else {
      this.state.tracker.statusText = ol?.charging
        ? 'Authenticating 👍…'
        : lockMode !== 'off' && !this.lockActive
        ? 'Standby (👍 lock)'
        : 'Waiting for hand';
    }
  }
}
