import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';

/**
 * MediaPipe HandLandmarker asset configuration (100% local offline assets).
 */
export const MEDIAPIPE_CONFIG = {
  wasmRoot: '/mediapipe/wasm',
  modelAssetPath: '/mediapipe/models/hand_landmarker.task',
  numHands: 2,
  minHandDetectionConfidence: 0.50,
  minHandPresenceConfidence: 0.45,
  minTrackingConfidence: 0.42,
};

// Active-zone overscan margins so the inner 72% x 76% of camera frame maps to 100% of screen edges
const EDGE_MARGIN_X = 0.14;
const EDGE_MARGIN_Y = 0.12;
const HAND_LOSS_GRACE_MS = 220;
const TWO_HAND_LOSS_GRACE_MS = 260;
const BOTH_PINCH_RELEASE_GRACE_MS = 220;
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
    return !(pinchRatio > 0.85 && pose.fistRelease);
  }
  return pinchRatio < 0.62 || pose.fistEngage || pose.curledCount >= 2;
}

export function normalizeAngleDelta(delta) {
  let d = delta;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function evaluateTwoHandPinch(prevState, handA, handB) {
  const centerX = (handA.x + handB.x) * 0.5;
  const centerY = (handA.y + handB.y) * 0.5;
  const dist = Math.hypot(handB.x - handA.x, handB.y - handA.y);
  const angle = Math.atan2(handB.y - handA.y, handB.x - handA.x);

  if (handA.pinching && handB.pinching) {
    const startDistance = prevState?.bothPinching ? prevState.startDistance : dist;
    let triggered = prevState?.bothPinching ? Boolean(prevState.triggered) : false;
    const expandDelta = dist - startDistance;
    const expandProgress = Math.max(0, Math.min(1, expandDelta / 72));
    const pinchInProgress = Math.max(0, Math.min(1, -expandDelta / 90));

    let scaleRatio = 1;
    let deltaAngle = 0;
    let deltaCenterX = 0;
    let deltaCenterY = 0;

    if (prevState?.bothPinching) {
      const prevDist = prevState.distance ?? dist;
      const rawScale = prevDist > 20 ? dist / prevDist : 1;
      scaleRatio = Math.max(0.84, Math.min(1.2, rawScale));
      const rawAngleDiff = normalizeAngleDelta(angle - (prevState.angle ?? angle));
      deltaAngle = Math.max(-0.22, Math.min(0.22, rawAngleDiff));
      deltaCenterX = Math.max(-45, Math.min(45, centerX - (prevState.centerX ?? centerX)));
      deltaCenterY = Math.max(-45, Math.min(45, centerY - (prevState.centerY ?? centerY)));
    }

    let justPinchedOut = false;
    let justPinchedIn = false;

    if (!triggered) {
      if (expandDelta >= 72 || (startDistance > 25 && dist / startDistance >= 1.32 && expandDelta >= 44)) {
        justPinchedOut = true;
        triggered = true;
      } else if (
        expandDelta <= -90 ||
        (startDistance > 60 && dist / startDistance <= 0.66 && expandDelta <= -50)
      ) {
        justPinchedIn = true;
        triggered = true;
      }
    }

    return {
      bothPinching: true,
      centerX,
      centerY,
      distance: dist,
      startDistance,
      expandDelta,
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

  return {
    bothPinching: false,
    centerX,
    centerY,
    distance: dist,
    startDistance: dist,
    expandDelta: 0,
    expandProgress: 0,
    pinchInProgress: 0,
    angle,
    deltaAngle: 0,
    scaleRatio: 1,
    deltaCenterX: 0,
    deltaCenterY: 0,
    triggered: false,
    justPinchedOut: false,
    justPinchedIn: false,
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
    this.stream = null;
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

    this.twoHandInternal = {
      bothPinching: false,
      startDistance: 0,
      distance: 0,
      angle: 0,
      centerX: 0,
      centerY: 0,
      triggered: false,
    };
    this.lastTwoHandsSeenMs = -Infinity;
    this.lastBothPinchMs = -Infinity;
    this.twoHandLeftPinching = false;
    this.twoHandRightPinching = false;
    this.smoothTwoA = null;
    this.smoothTwoB = null;

    this._bindMouseListeners();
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

    if (!this.stream) {
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 640 },
          height: { ideal: 480 },
          frameRate: { ideal: 30, max: 30 },
          facingMode: 'user',
        },
        audio: false,
      });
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

  async _loadLandmarker() {
    if (this.landmarker) return;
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

      this.state.tracker.ready = true;
      this.state.tracker.statusText = this.landmarker ? 'Camera ready' : 'AR video (mouse)';
      this.onStatusChange(this.landmarker ? 'Hand tracking ready' : 'AR camera ready');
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
      if (!this.landmarker) {
        await this._loadLandmarker().catch((err) => {
          console.warn('HandLandmarker failed to load on AR toggle:', err);
        });
      }
      this.state.tracker.statusText = this.landmarker ? 'Camera ready' : 'AR video (mouse)';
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
    let handDetected = false;
    let twoHandActiveNow = false;
    let twoHandEval = null;
    let mappedHands = null;

    if (
      this.state.tracker.gesturesEnabled &&
      !this.state.tracker.mouseOnly &&
      this.landmarker &&
      this.state.tracker.cameraActive &&
      this.videoEl.readyState >= 2
    ) {
      const videoTime = this.videoEl.currentTime;
      if (videoTime !== this.lastVideoTime && nowMs - this.lastDetectMs >= MIN_DETECT_INTERVAL_MS) {
        this.lastVideoTime = videoTime;
        this.lastDetectMs = nowMs;
        const result = this.landmarker.detectForVideo(this.videoEl, nowMs);
        if (result.landmarks && result.landmarks.length > 0) {
          handDetected = true;
          this.lastHandSeenMs = nowMs;

          const allHands = result.landmarks.map((handLm) => {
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
            twoHandEval = evaluateTwoHandPinch(this.twoHandInternal, hA, hB);
            this.twoHandInternal = {
              bothPinching: twoHandEval.bothPinching,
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
          } else if (nowMs - this.lastTwoHandsSeenMs <= TWO_HAND_LOSS_GRACE_MS && twoHand.active) {
            twoHandActiveNow = true;
          } else {
            this.twoHandInternal = {
              bothPinching: false,
              startDistance: 0,
              distance: 0,
              angle: 0,
              centerX: 0,
              centerY: 0,
              triggered: false,
            };
            this.twoHandLeftPinching = false;
            this.twoHandRightPinching = false;
            this.smoothTwoA = null;
            this.smoothTwoB = null;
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
            const alpha = MIN_ALPHA + (MAX_ALPHA - MIN_ALPHA) * speedT;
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
          twoHandActiveNow = twoHand.active;
        } else {
          this.engageFrames = 0;
          this.releaseFrames = 0;
          this.handGrabbing = false;
          this.grabReadiness = 0;
          this.twoHandInternal = { bothPinching: false, startDistance: 0, distance: 0, angle: 0, centerX: 0, centerY: 0, triggered: false };
          this.twoHandLeftPinching = false;
          this.twoHandRightPinching = false;
          this.smoothTwoA = null;
          this.smoothTwoB = null;
        }
      } else if (cursor.handDetected) {
        handDetected = true;
        twoHandActiveNow = twoHand.active;
        // Keep advancing EMA smoothing smoothly at 60 FPS between 30 Hz MediaPipe frames
        if (this.hasSmoothInit) {
          const dist = Math.hypot(this.lastTargetX - this.smoothX, this.lastTargetY - this.smoothY);
          const speedT = Math.min(1, dist / 95);
          const alpha = (MIN_ALPHA + (MAX_ALPHA - MIN_ALPHA) * speedT) * 0.65;
          this.smoothX += alpha * (this.lastTargetX - this.smoothX);
          this.smoothY += alpha * (this.lastTargetY - this.smoothY);
        }
      }
    } else if (!this.state.tracker.gesturesEnabled) {
      this.engageFrames = 0;
      this.releaseFrames = 0;
      this.handGrabbing = false;
      this.grabReadiness = 0;
      this.twoHandInternal = { bothPinching: false, startDistance: 0, distance: 0, angle: 0, centerX: 0, centerY: 0, triggered: false };
      this.twoHandLeftPinching = false;
      this.twoHandRightPinching = false;
      this.smoothTwoA = null;
      this.smoothTwoB = null;
    }

    if (twoHandEval && mappedHands) {
      twoHand.active = true;
      twoHand.handA = mappedHands.hA;
      twoHand.handB = mappedHands.hB;
      twoHand.bothPinching = twoHandEval.bothPinching;
      twoHand.centerX = twoHandEval.centerX;
      twoHand.centerY = twoHandEval.centerY;
      twoHand.distance = twoHandEval.distance;
      twoHand.startDistance = twoHandEval.startDistance;
      twoHand.expandDelta = twoHandEval.expandDelta;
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
      twoHand.expandDelta = 0;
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
