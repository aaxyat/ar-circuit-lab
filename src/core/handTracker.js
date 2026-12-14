import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import { CAMERA_RES_MAP } from '../config/settings.js';
import {
  EDGE_MARGIN_X,
  EDGE_MARGIN_Y,
  MEDIAPIPE_CONFIG,
  PAIR_SIZE_RATIO,
  classifyHandPose,
  evaluateTwoHandPinch,
  filterForegroundHands,
  isHandPinchingOrGrabbing,
  isIndexPointing,
  isThumbsUp,
  mapAxis,
  normalizeAngleDelta,
} from './tracking/gestures.js';
import { OperatorLockManager } from './tracking/operatorLock.js';
import { SubjectLockManager } from './tracking/subjectFusion.js';

export {
  MEDIAPIPE_CONFIG,
  classifyHandPose,
  isHandPinchingOrGrabbing,
  isThumbsUp,
  isIndexPointing,
  filterForegroundHands,
  normalizeAngleDelta,
  evaluateTwoHandPinch,
  PAIR_SIZE_RATIO,
};

const HAND_LOSS_GRACE_MS = 220;
const TWO_HAND_LOSS_GRACE_MS = 420;
const BOTH_PINCH_RELEASE_GRACE_MS = 420;
const FIST_ENGAGE_FRAMES = 2;
const FIST_RELEASE_FRAMES = 2;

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
    this._wasCameraActiveBeforeManualPause = false;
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

    this.operatorLockMgr = new OperatorLockManager(state);
    this.subjectLockMgr = new SubjectLockManager(state);

    this.subjectWorker = null;
    this.subjectWorkerReady = false;
    this.subjectWorkerBusy = false;
    this.subjectBitmapInFlight = false;
    this._subjectInitStarted = false;
    this._lastSubjectTs = 0;
    this.lastFaceDetectMs = -Infinity;
    this.lastPoseDetectMs = -Infinity;
    this.lastArcfaceMs = -Infinity;
    this.lastSegMs = -Infinity;
    this.lastPresenceProbeMs = -Infinity;
    this.latestSubjectFaces = [];
    this.latestSubjectPoses = [];
    this.lastRawHands = [];
    this.lastSubjectStatusText = '';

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
    this.operatorLockMgr.reset();
    const lockMode = this.state.settings?.operatorLockMode || 'off';
    if (lockMode === 'biometric') {
      this.subjectLockMgr.switchOperator();
    } else {
      this.subjectLockMgr.reset(false);
    }
    this.lastSubjectStatusText = '';
    for (const slot of this.handSlots) {
      slot.engageFrames = 0;
      slot.releaseFrames = 0;
      slot.grabbing = false;
      slot.grabReadiness = 0;
      slot.pointing = false;
    }
    this._resetTwoHandInternal();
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
      updatePos(e);
      this.onUserGesture();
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
      } catch {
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

  _initSubjectWorker() {
    if (
      this._subjectInitStarted ||
      typeof Worker === 'undefined' ||
      typeof createImageBitmap !== 'function'
    ) {
      return;
    }
    this._subjectInitStarted = true;
    try {
      const sw = new Worker('/mediapipe/subjectWorker.js');
      sw.onmessage = (event) => {
        const msg = event.data;
        if (!msg) return;
        const s = this.state.subject;
        if (msg.type === 'ready') {
          this.subjectWorkerReady = true;
          if (s) s.workerReady = true;
        } else if (msg.type === 'arcfaceReady') {
          if (s) {
            s.arcfaceReady = true;
            s.arcfaceProvider = msg.provider || 'WASM';
          }
        } else if (msg.type === 'error') {
          sw.terminate();
          this.subjectWorker = null;
          this.subjectWorkerReady = false;
          if (s) s.workerReady = false;
        } else if (msg.type === 'result') {
          this.subjectWorkerBusy = false;
          if (Array.isArray(msg.faces)) {
            this.latestSubjectFaces = msg.faces;
          }
          if (Array.isArray(msg.poses)) {
            this.latestSubjectPoses = msg.poses;
          }
          if (msg.segMask && s) {
            s.segMask = msg.segMask;
          }
          this.hasNewSubjectData = true;
        }
      };
      sw.onerror = () => {
        sw.terminate();
        this.subjectWorker = null;
        this.subjectWorkerReady = false;
        if (this.state.subject) this.state.subject.workerReady = false;
      };
      this.subjectWorker = sw;
      sw.postMessage({ type: 'init', config: MEDIAPIPE_CONFIG });
    } catch {
      this._subjectInitStarted = false;
    }
  }

  _dispatchSubjectFrame(nowMs, lockMode) {
    if (
      !this.subjectWorkerReady ||
      !this.subjectWorker ||
      this.subjectWorkerBusy ||
      this.subjectBitmapInFlight
    ) {
      return;
    }
    const settings = this.state.settings;
    const isBio = lockMode === 'biometric';
    const needSeg = Boolean(
      this.state.viewMode === 'ar' && settings?.subjectFocusDim && !this.state.hologram?.active
    );
    const ecoPauseSec = settings?.ecoPauseSec ?? 15;
    const noRecentHands =
      !this.handSlots[0].active &&
      !this.handSlots[1].active &&
      nowMs - Math.max(this.handSlots[0].lastSeenMs, this.handSlots[1].lastSeenMs) >= 5000;
    const needLightweightPresence = !isBio && ecoPauseSec > 0 && noRecentHands;
    if (!isBio && !needSeg && !needLightweightPresence) return;

    const faceInterval = isBio
      ? this.subjectLockMgr.enrollActive
        ? 65
        : this.subjectLockMgr.enrolled && !this.subjectLockMgr.operatorPresent
        ? 220
        : 85
      : 1250;
    const poseInterval = 95;
    const arcInterval = !isBio
      ? Infinity
      : this.subjectLockMgr.enrollActive
      ? 110
      : !this.subjectLockMgr.enrolled
      ? Infinity
      : !this.subjectLockMgr.operatorPresent
      ? 200
      : 420;
    const segInterval = 95;

    const runFace = (isBio || needLightweightPresence) && nowMs - this.lastFaceDetectMs >= faceInterval;
    const runPose = isBio && nowMs - this.lastPoseDetectMs >= poseInterval;
    const runArcface = runFace && nowMs - this.lastArcfaceMs >= arcInterval;
    const runSegmenter = needSeg && nowMs - this.lastSegMs >= segInterval;

    if (!runFace && !runPose && !runSegmenter) return;

    const ts = Math.max(this._lastSubjectTs + 1, Math.floor(nowMs));
    this._lastSubjectTs = ts;
    if (runFace) this.lastFaceDetectMs = nowMs;
    if (runPose) this.lastPoseDetectMs = nowMs;
    if (runArcface) this.lastArcfaceMs = nowMs;
    if (runSegmenter) this.lastSegMs = nowMs;

    this.subjectBitmapInFlight = true;
    createImageBitmap(this.videoEl, { resizeWidth: 480, resizeHeight: 270 })
      .then((bitmap) => {
        this.subjectBitmapInFlight = false;
        if (!this.subjectWorkerReady || !this.subjectWorker || this.subjectWorkerBusy) {
          if (typeof bitmap.close === 'function') bitmap.close();
          return;
        }
        this.subjectWorkerBusy = true;
        this.subjectWorker.postMessage(
          {
            type: 'frame',
            bitmap,
            timestampMs: ts,
            runFace,
            runPose,
            runArcface,
            runSegmenter,
          },
          [bitmap]
        );
      })
      .catch(() => {
        this.subjectBitmapInFlight = false;
      });
  }

  async _loadLandmarker() {
    this._initSubjectWorker();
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

  pauseVideoPlayback() {
    if (this.videoEl && !this.videoEl.paused) {
      this.videoEl.pause();
    }
  }

  resumeVideoPlayback() {
    if (this.videoEl && this.state.tracker.cameraActive && this.videoEl.paused) {
      this.videoEl.play().catch(() => {});
    }
  }

  setEcoPaused(paused, manual = false) {
    const nextPaused = Boolean(paused);
    const nextManual = Boolean(nextPaused && manual);
    this.state.tracker.ecoPaused = nextPaused;
    this.state.tracker.manualPaused = nextManual;

    if (nextPaused) {
      for (const slot of this.handSlots) {
        this._resetSlot(slot);
      }
      this._resetTwoHandInternal();
      this.lastRawHands = [];
      this.latestSubjectFaces = [];
      this.latestSubjectPoses = [];
      this.lastPresenceProbeMs = -Infinity;
      this.state.tracker.personPresent = false;
      if (nextManual) {
        if (this.state.tracker.cameraActive || this.stream) {
          this._wasCameraActiveBeforeManualPause = true;
        }
        this._stopCamera();
        if (this.videoEl) {
          this.videoEl.srcObject = null;
        }
        this.state.tracker.statusText = 'Paused (camera off)';
      } else {
        this.state.tracker.statusText = 'Eco standby';
      }
    } else {
      this.resumeVideoPlayback();
      const now = performance.now();
      this.state.tracker.personPresent = true;
      this.state.tracker.lastPersonSeenMs = now;
      this.lastDetectMs = -Infinity;
      if (this._wasCameraActiveBeforeManualPause && !this.state.tracker.cameraActive) {
        this.state.tracker.statusText = 'Starting camera…';
      }
    }
  }

  needsCameraRestartAfterPause() {
    return Boolean(
      this._wasCameraActiveBeforeManualPause &&
        !this.state.tracker.cameraActive &&
        !this.state.tracker.mouseOnly
    );
  }

  async restartCameraAfterPause() {
    if (!this.needsCameraRestartAfterPause() || this._wakingCamera) return false;
    this._wasCameraActiveBeforeManualPause = false;
    this._wakingCamera = true;
    try {
      return await this.enableArCamera();
    } finally {
      this._wakingCamera = false;
    }
  }

  _dispatchEcoPresenceProbe(nowMs) {
    if (
      !this.state.tracker.cameraActive ||
      this.state.tracker.mouseOnly ||
      this.state.tracker.cameraSleeping ||
      !this.state.tracker.gesturesEnabled ||
      this.videoEl.readyState < 2
    ) {
      return;
    }
    if (nowMs - this.lastPresenceProbeMs < 1250) return;

    if (
      this.subjectWorkerReady &&
      this.subjectWorker &&
      !this.subjectWorkerBusy &&
      !this.subjectBitmapInFlight
    ) {
      this.lastPresenceProbeMs = nowMs;
      const ts = Math.max(this._lastSubjectTs + 1, Math.floor(nowMs));
      this._lastSubjectTs = ts;
      this.subjectBitmapInFlight = true;
      createImageBitmap(this.videoEl, { resizeWidth: 240, resizeHeight: 135 })
        .then((bitmap) => {
          this.subjectBitmapInFlight = false;
          if (!this.subjectWorkerReady || !this.subjectWorker || this.subjectWorkerBusy) {
            if (typeof bitmap.close === 'function') bitmap.close();
            return;
          }
          this.subjectWorkerBusy = true;
          this.subjectWorker.postMessage(
            {
              type: 'frame',
              bitmap,
              timestampMs: ts,
              runFace: true,
              runPose: false,
              runArcface: false,
              runSegmenter: false,
            },
            [bitmap]
          );
        })
        .catch(() => {
          this.subjectBitmapInFlight = false;
        });
    } else if (this.workerReady && this.worker && !this.workerBusy && !this.bitmapInFlight) {
      this.lastPresenceProbeMs = nowMs;
      this.bitmapInFlight = true;
      createImageBitmap(this.videoEl, { resizeWidth: 240, resizeHeight: 135 })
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
    this.state.tracker.ecoPaused = false;
    this.state.tracker.manualPaused = false;
    this._wasCameraActiveBeforeManualPause = false;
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
    this._wasCameraActiveBeforeManualPause = false;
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

  _assignHandToSlot(slot, rawHand, nowMs, minAlpha, maxAlpha) {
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
  }

  _updateHandSlots(allHands, nowMs, minAlpha, maxAlpha) {
    const [slot0, slot1] = this.handSlots;
    if (allHands.length === 1) {
      let targetSlot = slot0;
      if (slot0.active && slot1.active) {
        const d0 = Math.hypot(allHands[0].x - slot0.smoothX, allHands[0].y - slot0.smoothY);
        const d1 = Math.hypot(allHands[0].x - slot1.smoothX, allHands[0].y - slot1.smoothY);
        targetSlot = d0 <= d1 ? slot0 : slot1;
      } else if (slot1.active && !slot0.active) {
        targetSlot = slot1;
      }
      this._assignHandToSlot(targetSlot, allHands[0], nowMs, minAlpha, maxAlpha);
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
      this._assignHandToSlot(slot0, allHands[pairForSlot0], nowMs, minAlpha, maxAlpha);
      this._assignHandToSlot(slot1, allHands[pairForSlot1], nowMs, minAlpha, maxAlpha);
    } else {
      for (const slot of this.handSlots) {
        if (slot.active && nowMs - slot.lastSeenMs > HAND_LOSS_GRACE_MS) {
          this._resetSlot(slot);
        }
      }
    }
  }

  _updateTwoHandState(twoHandEnabled, allHands, nowMs) {
    const twoHand = this.state.twoHand;
    if (twoHandEnabled && allHands.length >= 2) {
      const [leftRaw, rightRaw] =
        allHands[0].tipX <= allHands[1].tipX
          ? [allHands[0], allHands[1]]
          : [allHands[1], allHands[0]];

      if (!this.smoothTwoA || !this.smoothTwoB) {
        this.smoothTwoA = { x: leftRaw.tipX, y: leftRaw.tipY };
        this.smoothTwoB = { x: rightRaw.tipX, y: rightRaw.tipY };
      } else {
        this.smoothTwoA.x += 0.32 * (leftRaw.tipX - this.smoothTwoA.x);
        this.smoothTwoA.y += 0.32 * (leftRaw.tipY - this.smoothTwoA.y);
        this.smoothTwoB.x += 0.32 * (rightRaw.tipX - this.smoothTwoB.x);
        this.smoothTwoB.y += 0.32 * (rightRaw.tipY - this.smoothTwoB.y);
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
      const twoHandEval = evaluateTwoHandPinch(this.twoHandInternal, hA, hB, {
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
      this.lastTwoHandsSeenMs = nowMs;
      return {
        twoHandEval,
        mappedHands: { hA, hB },
        twoHandActiveNow: Boolean(twoHandEval.bothPinching),
      };
    }
    if (twoHandEnabled && nowMs - this.lastTwoHandsSeenMs <= TWO_HAND_LOSS_GRACE_MS && twoHand.active) {
      return { twoHandEval: null, mappedHands: null, twoHandActiveNow: true };
    }
    this._resetTwoHandInternal();
    return { twoHandEval: null, mappedHands: null, twoHandActiveNow: false };
  }

  _writeStateHands(anyHandActive, lockMode, ol) {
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

    const [slot0, slot1] = this.handSlots;
    const twoHand = this.state.twoHand;
    const subj = this.state.subject;
    const bioUnlocked = lockMode === 'biometric' && this.subjectLockMgr.enrolled;

    if (this.state.tracker.cameraSleeping) {
      this.state.tracker.statusText = 'Camera sleeping';
    } else if (lockMode === 'biometric' && subj?.facingAway && this.state.settings?.turnAwayPause !== false) {
      this.state.tracker.statusText = 'Paused (facing audience)';
    } else if (anyHandActive) {
      const activeCount = (slot0.active ? 1 : 0) + (slot1.active ? 1 : 0);
      this.state.tracker.statusText = twoHand.bothPinching
        ? '☝️☝️ Hologram control'
        : slot0.grabbing && slot1.grabbing
        ? 'Dual grab (2 hands)'
        : slot0.grabbing || slot1.grabbing
        ? 'Grab (fist)'
        : activeCount === 2
        ? '2 Hands active'
        : lockMode === 'biometric' && subj?.matchScore
        ? `OP-0${subj.operatorId} · Open hand`
        : 'Open hand';
    } else if (this.mouseActive || this.state.tracker.mouseOnly || !this.state.tracker.gesturesEnabled) {
      this.state.tracker.statusText = !this.state.tracker.gesturesEnabled
        ? 'Gestures off'
        : this.state.tracker.mouseOnly
        ? 'Mouse mode'
        : lockMode === 'biometric'
        ? subj?.enrolling
          ? 'Scanning biometrics…'
          : !bioUnlocked
          ? 'Standby (👍 scan)'
          : !subj?.operatorPresent
          ? `Waiting for OP-0${subj?.operatorId || 1}`
          : 'Mouse fallback'
        : ol?.charging
        ? 'Authenticating 👍…'
        : lockMode !== 'off' && !this.operatorLockMgr.isLocked()
        ? 'Standby (👍 lock)'
        : 'Mouse fallback';
    } else if (lockMode === 'biometric') {
      this.state.tracker.statusText = subj?.enrolling
        ? subj.enrollPhase === 'turn_right'
          ? 'Turn head RIGHT →'
          : 'Turn head LEFT ←'
        : !bioUnlocked
        ? subj?.thumbAuth?.active
          ? subj.thumbAuth.verified
            ? 'All right ✓ · Face ID next'
            : `Step 1/2 · Verify 👍 ${Math.round((subj.thumbAuth.progress || 0) * 100)}%`
          : 'Standby (👍 Pair)'
        : !subj?.operatorPresent
        ? `Waiting for OP-0${subj?.operatorId || 1}`
        : `OP-0${subj?.operatorId || 1} Ready`;
    } else {
      this.state.tracker.statusText = ol?.charging
        ? 'Authenticating 👍…'
        : lockMode !== 'off' && !this.operatorLockMgr.isLocked()
        ? 'Standby (👍 lock)'
        : 'Waiting for hand';
    }
  }

  update(nowMs) {
    if (this.state.tracker.ecoPaused) {
      if (this.state.tracker.manualPaused) {
        this.state.tracker.statusText = 'Paused (cooling)';
        return;
      }
      let detected = false;
      if (this.hasNewSubjectData) {
        this.hasNewSubjectData = false;
        if (this.latestSubjectFaces.length > 0 || this.latestSubjectPoses.length > 0) {
          detected = true;
        }
      }
      if (this.hasNewLandmarks) {
        this.hasNewLandmarks = false;
        if (this.pendingLandmarks && this.pendingLandmarks.length > 0) {
          detected = true;
        }
      }
      if (detected) {
        this.state.tracker.personPresent = true;
        this.state.tracker.lastPersonSeenMs = nowMs;
      } else {
        this.state.tracker.personPresent = false;
        this.state.tracker.statusText = 'Eco standby';
        this._dispatchEcoPresenceProbe(nowMs);
      }
      return;
    }

    const twoHand = this.state.twoHand;
    const settings = this.state.settings;
    const ol = this.state.operatorLock;
    const lockMode = settings?.operatorLockMode || 'off';
    const minSpan = settings?.crowdMinHandSize ?? 0.07;
    const turnAwayPause = settings?.turnAwayPause !== false;
    const isBio = lockMode === 'biometric';

    if (ol) {
      ol.mode = lockMode;
      ol.justLocked = false;
    }
    if (
      lockMode === 'off' &&
      (this.operatorLockMgr.isLocked() ||
        this.operatorLockMgr.isCharging() ||
        this.subjectLockMgr.enrolled ||
        this.subjectLockMgr.enrollActive ||
        this.subjectLockMgr.enrollStartMs > 0 ||
        this.subjectLockMgr.thumbTriggerStartMs > 0 ||
        this.subjectLockMgr.thumbVerifiedAtMs > 0 ||
        ol?.charging)
    ) {
      this.resetOperatorLock();
    }
    if (
      !isBio &&
      (this.subjectLockMgr.enrolled ||
        this.subjectLockMgr.enrollActive ||
        this.subjectLockMgr.enrollStartMs > 0 ||
        this.subjectLockMgr.thumbTriggerStartMs > 0 ||
        this.subjectLockMgr.thumbVerifiedAtMs > 0)
    ) {
      this.subjectLockMgr.reset(false);
    }

    const twoHandEnabled = settings?.twoHandEnabled !== false;
    let detectIntervalMs = Math.round(1000 / Math.max(10, settings?.trackingRateHz || 30));
    if (isBio) {
      if (
        !this.subjectLockMgr.enrolled &&
        !this.subjectLockMgr.enrollActive &&
        !this.subjectLockMgr.thumbTriggerStartMs &&
        !this.subjectLockMgr.thumbVerifiedAtMs
      ) {
        detectIntervalMs = Math.max(detectIntervalMs, 200);
      }
    } else if (lockMode !== 'off' && !this.operatorLockMgr.isLocked() && !ol?.charging) {
      detectIntervalMs = Math.max(detectIntervalMs, 200);
    }
    const smoothNorm = settings?.handSmoothing ?? 0.5;
    const minAlpha = 0.26 - smoothNorm * 0.19;
    const maxAlpha = 0.65 - smoothNorm * 0.39;

    let twoHandActiveNow = false;
    let twoHandEval = null;
    let mappedHands = null;
    const canTrack =
      this.state.tracker.gesturesEnabled &&
      !this.state.tracker.mouseOnly &&
      !this.state.tracker.cameraSleeping &&
      (this.workerReady || this.landmarker) &&
      this.state.tracker.cameraActive &&
      this.videoEl.readyState >= 2;

    if (canTrack) {
      if (this.state.subject && this.videoEl.videoWidth > 0) {
        this.state.subject.videoW = this.videoEl.videoWidth;
        this.state.subject.videoH = this.videoEl.videoHeight;
      }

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

      this._dispatchSubjectFrame(nowMs, lockMode);

      if (this.hasNewLandmarks) {
        this.hasNewLandmarks = false;
        this.hasNewSubjectData = false;
        const landmarks = this.pendingLandmarks || [];
        const mapped = landmarks.map((handLm) => {
          const palmNormX = (handLm[0].x + handLm[5].x + handLm[9].x + handLm[17].x) * 0.25;
          const palmNormY = (handLm[0].y + handLm[5].y + handLm[9].y + handLm[17].y) * 0.25;
          return {
            lm: handLm,
            x: mapAxis(1 - palmNormX, EDGE_MARGIN_X) * this.state.width,
            y: mapAxis(palmNormY, EDGE_MARGIN_Y) * this.state.height,
            tipX: mapAxis(1 - handLm[8].x, EDGE_MARGIN_X) * this.state.width,
            tipY: mapAxis(handLm[8].y, EDGE_MARGIN_Y) * this.state.height,
            palmSpan: Math.hypot(handLm[0].x - handLm[9].x, handLm[0].y - handLm[9].y),
            thumbsUp: isThumbsUp(handLm),
          };
        });

        const nearHands = mapped.filter((h) => h.palmSpan >= minSpan);
        this.lastRawHands = nearHands;

        if (this.state.subject) {
          if ((isBio || settings?.subjectFocusDim) && nearHands.length > 0) {
            const pts = [];
            for (const h of nearHands) {
              const rPalm = Math.max(0.055, h.palmSpan * 0.65);
              const rTip = Math.max(0.032, h.palmSpan * 0.38);
              const lm = h.lm;
              if (lm?.[0]) pts.push({ x: lm[0].x, y: lm[0].y, r: rPalm });
              if (lm?.[9]) pts.push({ x: lm[9].x, y: lm[9].y, r: rPalm });
              for (const tipIdx of [4, 8, 12, 16, 20]) {
                if (lm?.[tipIdx]) pts.push({ x: lm[tipIdx].x, y: lm[tipIdx].y, r: rTip });
              }
            }
            this.state.subject.handMaskPoints = pts;
          } else {
            this.state.subject.handMaskPoints = [];
          }
        }

        let allHands = [];
        if (isBio) {
          const bioRes = this.subjectLockMgr.update(nowMs, {
            faces: this.latestSubjectFaces,
            poses: this.latestSubjectPoses,
            rawHands: nearHands,
            minPalmSpan: minSpan,
            turnAwayPause,
          });
          allHands = bioRes.activeHands;
          this.lastSubjectStatusText = bioRes.statusText;
        } else {
          const lockRes = this.operatorLockMgr.processLandmarks(
            nearHands,
            lockMode,
            this.state.width,
            nowMs
          );
          if (lockRes.expired) {
            this.resetOperatorLock();
          }
          allHands = lockRes.allHands;
        }

        if (isBio && ((this.subjectLockMgr.facingAway && turnAwayPause) || !this.subjectLockMgr.operatorPresent)) {
          for (const slot of this.handSlots) {
            if (slot.active) this._resetSlot(slot);
          }
          this._resetTwoHandInternal();
        } else {
          this._updateHandSlots(allHands, nowMs, minAlpha, maxAlpha);
          const thRes = this._updateTwoHandState(twoHandEnabled, allHands, nowMs);
          twoHandEval = thRes.twoHandEval;
          mappedHands = thRes.mappedHands;
          twoHandActiveNow = thRes.twoHandActiveNow;
        }
      } else {
        if (isBio) {
          if (this.hasNewSubjectData) {
            this.hasNewSubjectData = false;
            const bioRes = this.subjectLockMgr.update(nowMs, {
              faces: this.latestSubjectFaces,
              poses: this.latestSubjectPoses,
              rawHands: this.lastRawHands,
              minPalmSpan: minSpan,
              turnAwayPause,
            });
            this.lastSubjectStatusText = bioRes.statusText;
          } else {
            this.subjectLockMgr.tickInterFrame(nowMs, { turnAwayPause });
          }
        }

        const bioActiveNow =
          !isBio ||
          (this.subjectLockMgr.enrolled &&
            this.subjectLockMgr.operatorPresent &&
            !(this.subjectLockMgr.facingAway && turnAwayPause));

        let anySlotAlive = false;
        for (const slot of this.handSlots) {
          if (
            slot.active &&
            bioActiveNow &&
            (isBio || lockMode === 'off' || this.operatorLockMgr.isLocked()) &&
            nowMs - slot.lastSeenMs <= HAND_LOSS_GRACE_MS
          ) {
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
        if (!isBio && this.operatorLockMgr.tickInterFrame(lockMode, anySlotAlive, nowMs)) {
          this.resetOperatorLock();
        }
        twoHandActiveNow =
          twoHandEnabled &&
          twoHand.active &&
          bioActiveNow &&
          (isBio || lockMode === 'off' || this.operatorLockMgr.isLocked());
      }
    } else {
      if (
        !this.state.tracker.gesturesEnabled &&
        (this.operatorLockMgr.isLocked() ||
          this.operatorLockMgr.isCharging() ||
          this.subjectLockMgr.enrolled ||
          this.subjectLockMgr.enrollStartMs > 0 ||
          ol?.charging)
      ) {
        this.resetOperatorLock();
      }
      for (const slot of this.handSlots) {
        this._resetSlot(slot);
      }
      this._resetTwoHandInternal();
    }

    if (twoHandEval && mappedHands && twoHandEval.bothPinching) {
      Object.assign(twoHand, {
        active: true,
        handA: mappedHands.hA,
        handB: mappedHands.hB,
        bothPinching: true,
        openSpreadActive: false,
        openCollapseActive: false,
        centerX: twoHandEval.centerX,
        centerY: twoHandEval.centerY,
        distance: twoHandEval.distance,
        startDistance: twoHandEval.startDistance,
        expandDelta: twoHandEval.expandDelta,
        collapseDelta: twoHandEval.collapseDelta,
        expandProgress: twoHandEval.expandProgress,
        pinchInProgress: twoHandEval.pinchInProgress,
        angle: twoHandEval.angle,
        deltaAngle: twoHandEval.deltaAngle,
        scaleRatio: twoHandEval.scaleRatio,
        deltaCenterX: twoHandEval.deltaCenterX,
        deltaCenterY: twoHandEval.deltaCenterY,
        justPinchedOut: twoHandEval.justPinchedOut,
        justPinchedIn: twoHandEval.justPinchedIn,
      });
    } else if (!twoHandActiveNow) {
      Object.assign(twoHand, {
        active: false,
        bothPinching: false,
        openSpreadActive: false,
        openCollapseActive: false,
        expandDelta: 0,
        collapseDelta: 0,
        expandProgress: 0,
        pinchInProgress: 0,
        deltaAngle: 0,
        scaleRatio: 1,
        deltaCenterX: 0,
        deltaCenterY: 0,
        justPinchedOut: false,
        justPinchedIn: false,
      });
    } else {
      twoHand.deltaAngle = 0;
      twoHand.scaleRatio = 1;
      twoHand.deltaCenterX = 0;
      twoHand.deltaCenterY = 0;
      twoHand.justPinchedOut = false;
      twoHand.justPinchedIn = false;
    }

    const anyHandActive = this.handSlots[0].active || this.handSlots[1].active;
    const anyPersonDetected =
      this.latestSubjectFaces.length > 0 ||
      this.latestSubjectPoses.length > 0 ||
      this.lastRawHands.length > 0 ||
      anyHandActive ||
      Boolean(this.state.operatorLock?.charging) ||
      Boolean(this.state.subject?.operatorPresent) ||
      Boolean(this.state.subject?.enrolling) ||
      Boolean(this.state.subject?.thumbAuth?.active);
    this.state.tracker.personPresent = anyPersonDetected;
    if (anyPersonDetected) {
      this.state.tracker.lastPersonSeenMs = nowMs;
    }
    this._writeStateHands(anyHandActive, lockMode, ol);
  }
}
