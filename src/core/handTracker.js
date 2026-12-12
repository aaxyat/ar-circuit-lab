import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import { CAMERA_RES_MAP } from '../config/settings.js';

/**
 * MediaPipe HandLandmarker asset configuration (100% local offline assets).
 */
export const MEDIAPIPE_CONFIG = {
  wasmRoot: '/mediapipe/wasm',
  modelAssetPath: '/mediapipe/models/hand_landmarker.task',
  numHands: 2,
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

export function normalizeAngleDelta(delta) {
  let d = delta;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function evaluateTwoHandPinch(prevState, handA, handB, options = {}) {
  const allowOpenSpread = Boolean(options.allowOpenSpread);
  const allowOpenCollapse = Boolean(options.allowOpenCollapse);
  const centerX = (handA.x + handB.x) * 0.5;
  const centerY = (handA.y + handB.y) * 0.5;
  const dist = Math.hypot(handB.x - handA.x, handB.y - handA.y);
  const angle = Math.atan2(handB.y - handA.y, handB.x - handA.x);

  if (handA.pinching && handB.pinching) {
    let triggered = prevState?.bothPinching ? Boolean(prevState.triggered) : false;
    const minDistance = prevState?.bothPinching
      ? triggered
        ? prevState.minDistance
        : Math.min(prevState.minDistance, dist)
      : prevState?.openSpreadActive
      ? Math.min(prevState.openStartDistance, dist)
      : dist;
    const maxDistance = prevState?.bothPinching
      ? triggered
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

    if (!triggered) {
      if (expandDelta >= 48 || (minDistance > 20 && dist / minDistance >= 1.24 && expandDelta >= 32)) {
        justPinchedOut = true;
        triggered = true;
      } else if (
        collapseDelta >= 68 ||
        (maxDistance > 110 && dist / maxDistance <= 0.68 && collapseDelta >= 44)
      ) {
        justPinchedIn = true;
        triggered = true;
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
      triggered,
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
    this.lastVideoTime = -1;
    this.lastDetectMs = -Infinity;
    this.lastHandSeenMs = -Infinity;

    this.smoothX = state.width * 0.4;
    this.smoothY = state.height * 0.5;
    this.lastTargetX = this.smoothX;
    this.lastTargetY = this.smoothY;
    this.hasSmoothInit = false;

    this.handGrabbing = false;
    this.grabReadiness = 0;
    this.engageFrames = 0;
    this.releaseFrames = 0;

    this.mouseActive = false;
    this.mouseDown = false;
    this.mouseX = state.width * 0.4;
    this.mouseY = state.height * 0.5;
    this.wheelDeltaY = 0;
    this.prevGrabbing = false;

    this.twoHandInternal = this._emptyTwoHandInternal();
    this.lastTwoHandsSeenMs = -Infinity;
    this.lastBothPinchMs = -Infinity;
    this.twoHandLeftPinching = false;
    this.twoHandRightPinching = false;
    this.smoothTwoA = null;
    this.smoothTwoB = null;

    this._bindMouseListeners();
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
    };
  }

  _resetTwoHandInternal() {
    this.twoHandInternal = this._emptyTwoHandInternal();
    this.twoHandLeftPinching = false;
    this.twoHandRightPinching = false;
    this.smoothTwoA = null;
    this.smoothTwoB = null;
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

  enableMouseFallback(statusText = 'Mouse mode') {
    this._stopCamera();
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
    const twoHandEnabled = settings?.twoHandEnabled !== false;
    const detectIntervalMs = Math.round(1000 / Math.max(10, settings?.trackingRateHz || 30));
    const smoothNorm = settings?.handSmoothing ?? 0.5;
    const minAlpha = 0.26 - smoothNorm * 0.19;
    const maxAlpha = 0.65 - smoothNorm * 0.39;
    let handDetected = false;
    let twoHandActiveNow = false;
    let twoHandEval = null;
    let mappedHands = null;

    if (
      this.state.tracker.gesturesEnabled &&
      !this.state.tracker.mouseOnly &&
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
        const landmarks = this.pendingLandmarks;
        if (landmarks && landmarks.length > 0) {
          handDetected = true;
          this.lastHandSeenMs = nowMs;

          const allHands = landmarks.map((handLm) => {
            const palmNormX = (handLm[0].x + handLm[5].x + handLm[9].x + handLm[17].x) * 0.25;
            const palmNormY = (handLm[0].y + handLm[5].y + handLm[9].y + handLm[17].y) * 0.25;
            const mirroredX = 1 - palmNormX;
            const x = mapAxis(mirroredX, EDGE_MARGIN_X) * this.state.width;
            const y = mapAxis(palmNormY, EDGE_MARGIN_Y) * this.state.height;
            const palmSpan = Math.hypot(handLm[0].x - handLm[9].x, handLm[0].y - handLm[9].y);
            return {
              lm: handLm,
              x,
              y,
              palmSpan,
            };
          });

          let primaryIdx = 0;
          if (allHands.length >= 2) {
            if (this.hasSmoothInit) {
              let bestDist = Infinity;
              for (let i = 0; i < allHands.length; i++) {
                const d = Math.hypot(allHands[i].x - this.smoothX, allHands[i].y - this.smoothY);
                if (d < bestDist) {
                  bestDist = d;
                  primaryIdx = i;
                }
              }
            } else {
              primaryIdx = allHands[1].palmSpan > allHands[0].palmSpan ? 1 : 0;
            }
          }

          if (twoHandEnabled && allHands.length >= 2) {
            // Consistent left-to-right ordering so handA/handB never swap mid-gesture
            const [leftRaw, rightRaw] =
              allHands[0].x <= allHands[1].x
                ? [allHands[0], allHands[1]]
                : [allHands[1], allHands[0]];

            if (!this.smoothTwoA || !this.smoothTwoB) {
              this.smoothTwoA = { x: leftRaw.x, y: leftRaw.y };
              this.smoothTwoB = { x: rightRaw.x, y: rightRaw.y };
            } else {
              this.smoothTwoA.x += 0.42 * (leftRaw.x - this.smoothTwoA.x);
              this.smoothTwoA.y += 0.42 * (leftRaw.y - this.smoothTwoA.y);
              this.smoothTwoB.x += 0.42 * (rightRaw.x - this.smoothTwoB.x);
              this.smoothTwoB.y += 0.42 * (rightRaw.y - this.smoothTwoB.y);
            }

            this.twoHandLeftPinching = isHandPinchingOrGrabbing(leftRaw.lm, this.twoHandLeftPinching);
            this.twoHandRightPinching = isHandPinchingOrGrabbing(rightRaw.lm, this.twoHandRightPinching);

            let effectiveLeftPinch = this.twoHandLeftPinching;
            let effectiveRightPinch = this.twoHandRightPinching;
            if (effectiveLeftPinch && effectiveRightPinch) {
              this.lastBothPinchMs = nowMs;
            } else if (
              this.twoHandInternal.bothPinching &&
              nowMs - this.lastBothPinchMs <= BOTH_PINCH_RELEASE_GRACE_MS
            ) {
              effectiveLeftPinch = true;
              effectiveRightPinch = true;
            }

            const hA = { x: this.smoothTwoA.x, y: this.smoothTwoA.y, pinching: effectiveLeftPinch };
            const hB = { x: this.smoothTwoB.x, y: this.smoothTwoB.y, pinching: effectiveRightPinch };
            const holo = this.state.hologram;
            const allowOpenSpread =
              !holo.active &&
              Boolean(this.state.twoHand.targetNodeId) &&
              nowMs - (holo.closedAtMs || 0) >= 550;
            const allowOpenCollapse = Boolean(
              holo.active &&
                !holo.closing &&
                holo.progress >= 0.88 &&
                holo.targetZoom <= 1.2 &&
                nowMs - (holo.openedAtMs || 0) >= 550
            );
            twoHandEval = evaluateTwoHandPinch(this.twoHandInternal, hA, hB, {
              allowOpenSpread,
              allowOpenCollapse,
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
            };
            mappedHands = { hA, hB };
            this.lastTwoHandsSeenMs = nowMs;
            twoHandActiveNow = true;
          } else if (twoHandEnabled && nowMs - this.lastTwoHandsSeenMs <= TWO_HAND_LOSS_GRACE_MS && twoHand.active) {
            twoHandActiveNow = true;
          } else {
            this._resetTwoHandInternal();
          }

          const primary = allHands[primaryIdx];
          const lm = primary.lm;
          const targetX = primary.x;
          const targetY = primary.y;
          this.lastTargetX = targetX;
          this.lastTargetY = targetY;

          if (!this.hasSmoothInit) {
            this.smoothX = targetX;
            this.smoothY = targetY;
            this.hasSmoothInit = true;
          } else {
            const dist = Math.hypot(targetX - this.smoothX, targetY - this.smoothY);
            const speedT = Math.min(1, dist / 95);
            const alpha = minAlpha + (maxAlpha - minAlpha) * speedT;
            this.smoothX += alpha * (targetX - this.smoothX);
            this.smoothY += alpha * (targetY - this.smoothY);
          }

          const pose = classifyHandPose(lm);
          this.grabReadiness = pose.readiness;

          if (!this.handGrabbing) {
            if (pose.fistEngage) {
              this.engageFrames += 1;
              if (this.engageFrames >= FIST_ENGAGE_FRAMES) {
                this.handGrabbing = true;
                this.engageFrames = 0;
                this.releaseFrames = 0;
              }
            } else {
              this.engageFrames = 0;
            }
          } else if (pose.fistRelease) {
            this.releaseFrames += 1;
            if (this.releaseFrames >= FIST_RELEASE_FRAMES) {
              this.handGrabbing = false;
              this.releaseFrames = 0;
              this.engageFrames = 0;
            }
          } else {
            this.releaseFrames = 0;
          }
        } else if (nowMs - this.lastHandSeenMs <= HAND_LOSS_GRACE_MS) {
          handDetected = true;
          twoHandActiveNow = twoHandEnabled && twoHand.active;
        } else {
          this.engageFrames = 0;
          this.releaseFrames = 0;
          this.handGrabbing = false;
          this.grabReadiness = 0;
          this._resetTwoHandInternal();
        }
      } else if (nowMs - this.lastHandSeenMs <= HAND_LOSS_GRACE_MS) {
        handDetected = true;
        twoHandActiveNow = twoHandEnabled && twoHand.active;
        if (this.hasSmoothInit) {
          const dist = Math.hypot(this.lastTargetX - this.smoothX, this.lastTargetY - this.smoothY);
          const speedT = Math.min(1, dist / 95);
          const alpha = (minAlpha + (maxAlpha - minAlpha) * speedT) * 0.65;
          this.smoothX += alpha * (this.lastTargetX - this.smoothX);
          this.smoothY += alpha * (this.lastTargetY - this.smoothY);
        }
      } else if (cursor.handDetected) {
        this.engageFrames = 0;
        this.releaseFrames = 0;
        this.handGrabbing = false;
        this.grabReadiness = 0;
        this._resetTwoHandInternal();
      }
    } else if (!this.state.tracker.gesturesEnabled) {
      this.engageFrames = 0;
      this.releaseFrames = 0;
      this.handGrabbing = false;
      this.grabReadiness = 0;
      this._resetTwoHandInternal();
    }

    if (twoHandEval && mappedHands) {
      twoHand.active = true;
      twoHand.handA = mappedHands.hA;
      twoHand.handB = mappedHands.hB;
      twoHand.bothPinching = twoHandEval.bothPinching;
      twoHand.openSpreadActive = Boolean(twoHandEval.openSpreadActive);
      twoHand.openCollapseActive = Boolean(twoHandEval.openCollapseActive);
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

    cursor.handDetected = handDetected;

    if (handDetected) {
      cursor.source = 'hand';
      cursor.x = this.smoothX;
      cursor.y = this.smoothY;
      cursor.palmY = this.smoothY;
      cursor.pinching = this.handGrabbing;
      cursor.multiPinching = false;
      cursor.fist = false;
      cursor.pinchReadiness = this.grabReadiness;
      cursor.visible = true;
      this.state.tracker.statusText = twoHand.bothPinching
        ? 'Two-hand pinch'
        : this.handGrabbing
        ? 'Grab (fist)'
        : 'Open hand';
    } else if (this.mouseActive || this.state.tracker.mouseOnly || !this.state.tracker.gesturesEnabled) {
      cursor.source = 'mouse';
      cursor.x = this.mouseX;
      cursor.y = this.mouseY;
      cursor.palmY = this.mouseY;
      cursor.pinching = this.mouseDown;
      cursor.multiPinching = false;
      cursor.fist = false;
      cursor.pinchReadiness = this.mouseDown ? 1 : 0;
      cursor.visible = true;
      this.state.tracker.statusText = !this.state.tracker.gesturesEnabled
        ? 'Gestures off'
        : this.state.tracker.mouseOnly
        ? 'Mouse mode'
        : 'Mouse fallback';
    } else {
      cursor.visible = false;
      cursor.pinching = false;
      cursor.multiPinching = false;
      cursor.fist = false;
      cursor.pinchReadiness = 0;
      this.state.tracker.statusText = 'Waiting for hand';
    }

    cursor.justPinched = cursor.pinching && !this.prevGrabbing;
    cursor.justReleased = !cursor.pinching && this.prevGrabbing;
    this.prevGrabbing = cursor.pinching;

    cursor.justMultiPinched = false;
    cursor.justMultiReleased = false;
    cursor.justFist = false;
    cursor.justFistReleased = false;
  }
}
