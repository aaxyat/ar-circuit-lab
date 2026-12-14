import { updateEffectsAndParticles } from './app/effects.js';
import { createGestureController } from './app/gestureController.js';
import { getWorkspaceCenter } from './app/hitTest.js';
import { createHologramController } from './app/hologramController.js';
import { createHudBindings } from './app/hudBindings.js';
import { AudioEngine } from './core/audio.js';
import { HandTracker } from './core/handTracker.js';
import { runSimulation } from './core/simulation.js';
import { loadPreset, state, zoomAtPoint } from './state.js';
import { GuideController } from './ui/guide.js';
import { preloadHologramImages, updateHologramAnimation } from './ui/hologram.js';
import { renderScene } from './ui/renderer.js';
import { SettingsController } from './ui/settingsPanel.js';
import { handleTrayHoverScroll, isPointInTray, updateTrayPhysics } from './ui/tray.js';

const canvas = document.getElementById('lab-canvas');
const ctx =
  canvas.getContext('2d', { alpha: true, desynchronized: true }) || canvas.getContext('2d');
const videoEl = document.getElementById('webcam');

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

resizeCanvas();

const audio = new AudioEngine();
let hud = null;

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
      hud?.onPresetLoadedFromGuide(key);
      loadPreset(key, state.width, state.height, {
        leftInset: hud?.getLeftSafeInset?.() ?? guide.getSafeLeftInset(),
      });
      guide.setPresetTip(key);
      audio.playSnapClick();
    },
    onMissionComplete: () => {
      audio.playSnapClick();
    },
  }
);

const tracker = new HandTracker(videoEl, canvas, state, {
  onStatusChange: (msg) => hud?.onLoadingStatus(msg),
  onReady: (info) => hud?.onTrackerReady(info),
  onUserGesture: () => audio.unlock(),
});

function applySettings(changedKeys = []) {
  const s = state.settings;
  document.body.classList.toggle('theme-dark', s.theme === 'dark');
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
    theme: document.getElementById('set-theme'),
    themeToggleBtn: document.getElementById('btn-theme-toggle'),
    largeLabels: document.getElementById('set-large-labels'),
    arContrastVeil: document.getElementById('set-ar-veil'),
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
    faceThumbAuth: document.getElementById('set-face-thumb-auth'),
    faceLockBtn: document.getElementById('btn-face-lock'),
    operatorLock: document.getElementById('set-operator-lock'),
    bystanderHud: document.getElementById('set-bystander-hud'),
    turnAwayPause: document.getElementById('set-turn-away-pause'),
    holoParallax: document.getElementById('set-holo-parallax'),
    subjectDim: document.getElementById('set-subject-dim'),
    crowdSize: document.getElementById('set-crowd-size'),
    valCrowdSize: document.getElementById('val-crowd-size'),
    ecoPause: document.getElementById('set-eco-pause'),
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

let gestureCtrl = null;
const hologramCtrl = createHologramController({
  state,
  audio,
  tracker,
  onCloseSettings: () => settingsPanel.setOpen(false),
  onResetAllHands: () => gestureCtrl?.resetAllInteractions(),
});
gestureCtrl = createGestureController({
  state,
  audio,
  onOpenHologram: (node) => hologramCtrl.openHologram(node),
});
hud = createHudBindings({
  state,
  audio,
  tracker,
  guide,
  settingsPanel,
  hologramCtrl,
  canvas,
  onEcoStateChange: () => wakeLoopNow(),
});
hud.bindAll();

let lastFrameMs = performance.now();
let fpsAccumMs = 0;
let fpsFrames = 0;
let prevEnrollZoneCount = 0;
let rafId = null;
let ecoTimerId = null;

function scheduleNextActiveFrame() {
  if (rafId === null) {
    rafId = requestAnimationFrame(tick);
  }
}

function scheduleEcoHeartbeat() {
  if (ecoTimerId === null) {
    ecoTimerId = setTimeout(() => {
      ecoTimerId = null;
      scheduleNextActiveFrame();
    }, 450);
  }
}

function wakeLoopNow() {
  if (ecoTimerId !== null) {
    clearTimeout(ecoTimerId);
    ecoTimerId = null;
  }
  scheduleNextActiveFrame();
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    audio.suspend();
    return;
  }
  hud.markUserActivity();
  if (!state.tracker.ecoPaused && !state.tracker.cameraSleeping) {
    audio.resume();
  }
  wakeLoopNow();
});

function tick(nowMs) {
  rafId = null;

  if (document.hidden) {
    audio.suspend();
    return;
  }

  if (state.tracker.cameraSleeping) {
    hud.syncBodyClasses();
    hud.updateHudDom();
    audio.suspend();
    return;
  }

  const sleepMin = state.settings?.idleSleepMin ?? 2;

  if (state.tracker.ecoPaused) {
    if (!state.tracker.manualPaused) {
      tracker.update(nowMs);
      if (state.tracker.personPresent) {
        hud.resumeFromEcoPause();
      } else if (
        sleepMin > 0 &&
        state.tracker.cameraActive &&
        !state.tracker.mouseOnly &&
        nowMs - hud.getLastActivityMs() >= sleepMin * 60000
      ) {
        hud.setPreSleepViewMode(state.viewMode);
        tracker.sleepCamera();
        hud.syncBodyClasses();
        hud.updateHudDom();
        audio.suspend();
        return;
      } else {
        hud.syncBodyClasses();
        hud.updateHudDom();
        audio.suspend();
        scheduleEcoHeartbeat();
        return;
      }
    } else {
      hud.syncBodyClasses();
      hud.updateHudDom();
      audio.suspend();
      return;
    }
  }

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
  if (state.tracker.personPresent) {
    hud.setLastActivityMs(nowMs);
  }

  const ecoPauseSec = state.settings?.ecoPauseSec ?? 15;
  if (
    ecoPauseSec > 0 &&
    !state.tracker.ecoPaused &&
    !state.tracker.cameraSleeping &&
    nowMs - hud.getLastActivityMs() >= ecoPauseSec * 1000
  ) {
    hud.enterEcoPause(false);
    hud.syncBodyClasses();
    hud.updateHudDom();
    scheduleEcoHeartbeat();
    return;
  }

  if (
    sleepMin > 0 &&
    state.tracker.cameraActive &&
    !state.tracker.mouseOnly &&
    !state.tracker.cameraSleeping &&
    nowMs - hud.getLastActivityMs() >= sleepMin * 60000
  ) {
    hud.setPreSleepViewMode(state.viewMode);
    tracker.sleepCamera();
    hud.syncBodyClasses();
    hud.updateHudDom();
    audio.suspend();
    return;
  }

  const subjZones = state.subject?.enrollZones;
  const enrollZoneCount = subjZones
    ? (subjZones.right ? 1 : 0) + (subjZones.center ? 1 : 0) + (subjZones.left ? 1 : 0)
    : 0;
  if (!state.subject?.enrolling) {
    prevEnrollZoneCount = 0;
  } else if (enrollZoneCount > prevEnrollZoneCount) {
    audio.unlock();
    audio.playZoneCaptured(enrollZoneCount);
    prevEnrollZoneCount = enrollZoneCount;
  }

  if (state.operatorLock.justLocked || state.subject?.justLocked) {
    audio.unlock();
    audio.playOperatorLock();
  } else if (state.subject?.justThumbVerified) {
    audio.unlock();
    audio.playZoneCaptured(2);
  } else if (state.subject?.justReacquired) {
    audio.unlock();
    audio.playWelcomeBack();
  } else if (
    state.subject?.thumbAuth?.active &&
    !state.subject.thumbAuth.verified &&
    state.subject.thumbAuth.progress > 0.03
  ) {
    audio.playLockTick(state.subject.thumbAuth.progress, nowMs);
  } else if (state.subject?.enrolling && state.subject.enrollProgress > 0.04) {
    audio.playBiometricScanPulse(state.subject.enrollProgress, nowMs);
  } else if (state.operatorLock.charging && state.operatorLock.progress > 0.05) {
    audio.playLockTick(state.operatorLock.progress, nowMs);
  }

  updateHologramAnimation(state, dtSec);
  hud.syncBodyClasses();

  if (state.hologram.active) {
    const wheelDeltaY = tracker.consumeWheelDelta();
    hologramCtrl.handleHologramInteraction(dtSec, wheelDeltaY, nowMs);
  } else {
    handleTrayHoverScroll(state, dtSec);

    const wheelDeltaY = tracker.consumeWheelDelta();
    let trayWheel = 0;
    if (wheelDeltaY !== 0) {
      if (isPointInTray(state, state.cursor.x, state.cursor.y)) {
        trayWheel = wheelDeltaY;
      } else {
        const center = getWorkspaceCenter(state);
        const anchorX = state.cursor.visible ? state.cursor.x : center.x;
        const anchorY = state.cursor.visible ? state.cursor.y : center.y;
        zoomAtPoint(state.camera.zoom * Math.exp(-wheelDeltaY * 0.0014), anchorX, anchorY);
      }
    }

    updateTrayPhysics(state, trayWheel, dtSec);
    gestureCtrl.updateHoverTargets(nowMs);

    const anyHandWorking = state.hands.some((h) => h.interaction.mode !== 'idle');
    if (
      state.twoHand.active &&
      state.twoHand.bothPinching &&
      !anyHandWorking &&
      state.settings?.twoHandEnabled !== false
    ) {
      hologramCtrl.handleWorkbenchTwoHand(nowMs);
    } else {
      hologramCtrl.clearLockedTwoHandTarget();
      gestureCtrl.handleInteractiveSensors(nowMs);
      gestureCtrl.handleGestures(nowMs);
    }
  }

  if (state.dirtySimulation) {
    runSimulation(state);
    state.dirtySimulation = false;
  }

  updateEffectsAndParticles(state, audio, nowMs, dtSec);
  guide.update(state);
  hud.updateHudDom();
  renderScene(ctx, state, videoEl, nowMs);

  scheduleNextActiveFrame();
}

applySettings(['canvasDprCap', 'glassHud', 'arBrightness']);
window.addEventListener('resize', resizeCanvas);
preloadHologramImages();
tracker.init();
scheduleNextActiveFrame();
