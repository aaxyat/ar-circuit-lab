import { PRESENTER_HOTKEYS } from '../config/presets.js';
import {
  HUD_HEIGHT,
  TRAY_WIDTH,
  clearBoard,
  loadPreset,
  removeWire,
  resetCamera,
  screenToWorld,
  zoomAtPoint,
} from '../state.js';
import { HOLO_MAX_ZOOM, HOLO_MIN_ZOOM } from '../ui/hologram.js';
import { clearComponent3D } from '../ui/hologram3dEngine.js';
import { isPointInTray } from '../ui/tray.js';
import {
  findNodeAt,
  findNodeNearScreenPoint,
  findWireAlongCurve,
  getWorkspaceCenter,
} from './hitTest.js';

export function createHudBindings({
  state,
  audio,
  tracker,
  guide,
  settingsPanel,
  hologramCtrl,
  canvas,
  onEcoStateChange = () => {},
}) {
  const btnModeWorkbench = document.getElementById('btn-mode-workbench');
  const btnModeAr = document.getElementById('btn-mode-ar');
  const presetSelect = document.getElementById('preset-select');
  const btnClear = document.getElementById('btn-clear');
  const btnGestures = document.getElementById('btn-gestures');
  const btnMute = document.getElementById('btn-mute');
  const btnFullscreen = document.getElementById('btn-fullscreen');
  const btnEcoPause = document.getElementById('btn-eco-pause');
  const btnSwitchOperatorPill = document.getElementById('btn-switch-operator-pill');
  const btnZoomOut = document.getElementById('btn-zoom-out');
  const btnZoomReset = document.getElementById('btn-zoom-reset');
  const btnZoomIn = document.getElementById('btn-zoom-in');
  const statusDot = document.getElementById('status-dot');
  const statusText = document.getElementById('status-text');
  const fpsText = document.getElementById('fps-text');
  const alertBanner = document.getElementById('alert-banner');
  const alertMessage = document.getElementById('alert-message');
  const btnCutFaults = document.getElementById('btn-cut-faults');
  const faultVignette = document.getElementById('fault-vignette');
  const gestureLegend = document.getElementById('gesture-legend');
  const gestureLegendToggle = document.getElementById('gesture-legend-toggle');
  const loadingOverlay = document.getElementById('loading-overlay');
  const loadingStatus = document.getElementById('loading-status');
  const btnMouseOnly = document.getElementById('btn-mouse-only');
  const sleepOverlay = document.getElementById('sleep-overlay');
  const btnWakeCamera = document.getElementById('btn-wake-camera');
  const ecoPauseOverlay = document.getElementById('eco-pause-overlay');
  const ecoPauseBadge = document.getElementById('eco-pause-badge');
  const ecoPauseTitle = document.getElementById('eco-pause-title');
  const ecoPauseDesc = document.getElementById('eco-pause-desc');
  const btnResumeEco = document.getElementById('btn-resume-eco');

  let lastActivityMs = performance.now();
  let preSleepViewMode = 'ar';
  let prePauseViewMode = 'ar';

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
    ecoPaused: null,
    manualPaused: null,
    draggingNode: null,
    themeDark: null,
    switchPillVisible: null,
    switchPillLeft: -1,
    switchPillTop: -1,
  };

  function isFullscreenActive() {
    return Boolean(document.fullscreenElement || document.webkitFullscreenElement);
  }

  function syncFullscreenUi() {
    if (!btnFullscreen) return;
    const active = isFullscreenActive();
    btnFullscreen.classList.toggle('active', active);
    btnFullscreen.title = active ? 'Exit Fullscreen (F)' : 'Toggle Fullscreen (F)';
    btnFullscreen.setAttribute('aria-pressed', active ? 'true' : 'false');
  }

  function toggleFullscreen() {
    if (isFullscreenActive()) {
      const exitFn = document.exitFullscreen || document.webkitExitFullscreen;
      if (typeof exitFn === 'function') {
        Promise.resolve(exitFn.call(document)).catch(() => {});
      }
      return;
    }
    const root = document.documentElement;
    const reqFn = root.requestFullscreen || root.webkitRequestFullscreen;
    if (typeof reqFn === 'function') {
      Promise.resolve(reqFn.call(root)).catch(() => {});
    }
  }

  function markUserActivity(nowMs = performance.now()) {
    lastActivityMs = nowMs;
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

  async function wakeCameraFromSleep() {
    if (!state.tracker.cameraSleeping) return;
    lastActivityMs = performance.now();
    const ok = await tracker.wakeCamera();
    if (ok) {
      setViewMode(preSleepViewMode || 'ar');
    }
    audio.resume();
    onEcoStateChange();
  }

  function enterEcoPause(manual = false) {
    if (state.tracker.ecoPaused && state.tracker.manualPaused === manual) return;
    if (manual && !state.tracker.manualPaused) {
      prePauseViewMode = state.viewMode;
    }
    tracker.setEcoPaused(true, manual);
    audio.suspend();
    btnEcoPause?.classList.add('active');
    onEcoStateChange();
  }

  function resumeFromEcoPause() {
    if (!state.tracker.ecoPaused) return;
    lastActivityMs = performance.now();
    tracker.setEcoPaused(false, false);
    audio.resume();
    btnEcoPause?.classList.remove('active');
    onEcoStateChange();
    if (tracker.needsCameraRestartAfterPause()) {
      tracker.restartCameraAfterPause().then((ok) => {
        lastActivityMs = performance.now();
        if (ok && !state.tracker.ecoPaused && !state.tracker.cameraSleeping) {
          setViewMode(prePauseViewMode || 'ar');
        }
        onEcoStateChange();
      });
    }
  }

  function syncBodyClasses() {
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
    const draggingNode = state.hands.some((h) => h.interaction.mode === 'drag-node');
    if (hudCache.draggingNode !== draggingNode) {
      hudCache.draggingNode = draggingNode;
      document.body.classList.toggle('dragging-node', draggingNode);
    }
    const themeDark = state.settings?.theme === 'dark';
    if (hudCache.themeDark !== themeDark) {
      hudCache.themeDark = themeDark;
      document.body.classList.toggle('theme-dark', themeDark);
    }
  }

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
    if (fpsText && hudCache.fpsInt !== fpsInt) {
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
      faultVignette?.classList.toggle('active', hasAlerts);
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

    const ecoPaused = Boolean(state.tracker.ecoPaused && !state.tracker.cameraSleeping);
    const manualPaused = Boolean(state.tracker.manualPaused);
    if (hudCache.ecoPaused !== ecoPaused || hudCache.manualPaused !== manualPaused) {
      hudCache.ecoPaused = ecoPaused;
      hudCache.manualPaused = manualPaused;
      ecoPauseOverlay?.classList.toggle('hidden', !ecoPaused);
      btnEcoPause?.classList.toggle('active', ecoPaused);
      if (btnEcoPause) {
        btnEcoPause.title = ecoPaused ? 'Resume lab (P)' : 'Pause & cool laptop (P)';
        btnEcoPause.setAttribute('aria-pressed', ecoPaused ? 'true' : 'false');
      }
      if (ecoPaused && ecoPauseBadge && ecoPauseTitle && ecoPauseDesc) {
        if (manualPaused) {
          ecoPauseBadge.textContent = 'PAUSED · COOLING';
          ecoPauseTitle.textContent = 'Lab Paused';
          ecoPauseDesc.textContent =
            'Camera, AI vision & rendering are powered off to keep your laptop cool. Click Resume or press P to restart.';
        } else {
          ecoPauseBadge.textContent = 'ECO STANDBY · COOLING';
          ecoPauseTitle.textContent = 'Paused — No Visitors Detected';
          ecoPauseDesc.textContent =
            'AI vision & 60 FPS rendering paused to save battery and keep your laptop cool. Step in front of the camera or click Resume to wake.';
        }
      }
    }

    const cameraTrackingOn =
      Boolean(state.tracker.cameraActive) &&
      !state.tracker.mouseOnly &&
      Boolean(state.tracker.gesturesEnabled);
    const lockMode = state.settings?.operatorLockMode || 'biometric';
    const isLocked =
      (lockMode === 'biometric' && Boolean(state.subject?.enrolled)) ||
      ((lockMode === 'single' || lockMode === 'double') && Boolean(state.operatorLock?.locked));
    const showSwitchPill = Boolean(
      btnSwitchOperatorPill && cameraTrackingOn && isLocked && !state.hologram.active
    );

    if (hudCache.switchPillVisible !== showSwitchPill) {
      hudCache.switchPillVisible = showSwitchPill;
      btnSwitchOperatorPill?.classList.toggle('hidden', !showSwitchPill);
      if (!showSwitchPill) {
        hudCache.switchPillLeft = -1;
        hudCache.switchPillTop = -1;
      }
    }

    if (showSwitchPill && btnSwitchOperatorPill) {
      const btnW = btnSwitchOperatorPill.offsetWidth || 152;
      const maxRight = state.width - TRAY_WIDTH - 12;
      let left;
      let top;
      if (lockMode === 'biometric' && state.subject?.bannerRect?.w > 0) {
        const rect = state.subject.bannerRect;
        if (rect.x + rect.w + 8 + btnW <= maxRight) {
          left = Math.round(rect.x + rect.w + 8);
          top = Math.round(rect.y);
        } else {
          left = Math.max(
            12,
            Math.min(maxRight - btnW, Math.round(rect.x + (rect.w - btnW) * 0.5))
          );
          top = Math.round(rect.y + rect.h + 6);
        }
      } else {
        const bannerY = state.alerts.length > 0 ? HUD_HEIGHT + 62 : HUD_HEIGHT + 12;
        left = Math.max(12, Math.min(maxRight - btnW, Math.round((state.width - btnW) * 0.5)));
        top = Math.round(bannerY);
      }
      if (hudCache.switchPillLeft !== left || hudCache.switchPillTop !== top) {
        hudCache.switchPillLeft = left;
        hudCache.switchPillTop = top;
        btnSwitchOperatorPill.style.left = `${left}px`;
        btnSwitchOperatorPill.style.top = `${top}px`;
      }
    }
  }

  function getLeftSafeInset() {
    let inset = guide.getSafeLeftInset();
    if (
      gestureLegend &&
      !gestureLegend.classList.contains('collapsed') &&
      !gestureLegend.classList.contains('hidden')
    ) {
      const rect = gestureLegend.getBoundingClientRect();
      const right = rect && rect.width > 0 ? rect.right : 300;
      inset = Math.max(inset, Math.ceil(right) + 16);
    }
    return inset;
  }

  function activatePreset(key) {
    if (!key) return;
    audio.unlock();
    const loaded = loadPreset(key, state.width, state.height, { leftInset: getLeftSafeInset() });
    if (!loaded) return;
    presetSelect.value = key;
    guide.setPresetTip(key);
    audio.playSnapClick();
  }

  function setLegendCollapsed(collapsed) {
    if (!gestureLegend || !gestureLegendToggle) return;
    gestureLegend.classList.toggle('collapsed', collapsed);
    gestureLegendToggle.textContent = collapsed ? 'Show' : 'Hide';
    gestureLegendToggle.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
    gestureLegendToggle.title = collapsed
      ? 'Expand visitor gesture guide'
      : 'Collapse visitor gesture guide';
  }

  function bindAll() {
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
      activatePreset(e.target.value);
    });

    gestureLegendToggle?.addEventListener('click', (e) => {
      e.stopPropagation();
      audio.unlock();
      const nextCollapsed = !gestureLegend.classList.contains('collapsed');
      setLegendCollapsed(nextCollapsed);
      audio.playToggleClick(!nextCollapsed);
    });

    gestureLegend?.addEventListener('click', () => {
      if (!gestureLegend.classList.contains('collapsed')) return;
      audio.unlock();
      setLegendCollapsed(false);
      audio.playToggleClick(true);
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
      btnMute.textContent = state.muted ? '🔇' : '🔊';
      btnMute.title = state.muted ? 'Audio: Muted' : 'Audio: On';
      btnMute.setAttribute('aria-pressed', state.muted ? 'true' : 'false');
      btnMute.classList.toggle('muted', state.muted);
    });

    btnFullscreen?.addEventListener('click', () => {
      audio.unlock();
      toggleFullscreen();
      audio.playToggleClick(!isFullscreenActive());
    });
    document.addEventListener('fullscreenchange', syncFullscreenUi);
    document.addEventListener('webkitfullscreenchange', syncFullscreenUi);
    syncFullscreenUi();

    btnEcoPause?.addEventListener('click', () => {
      if (state.tracker.ecoPaused) {
        audio.unlock();
        resumeFromEcoPause();
        audio.playToggleClick(true);
      } else {
        enterEcoPause(true);
      }
    });

    btnResumeEco?.addEventListener('click', (e) => {
      e.stopPropagation();
      audio.unlock();
      resumeFromEcoPause();
      audio.playToggleClick(true);
    });

    ecoPauseOverlay?.addEventListener('click', () => {
      audio.unlock();
      resumeFromEcoPause();
      audio.playToggleClick(true);
    });

    btnSwitchOperatorPill?.addEventListener('click', (e) => {
      e.stopPropagation();
      audio.unlock();
      tracker.resetOperatorLock();
      audio.playToggleClick(false);
    });

    btnGestures.addEventListener('click', () => {
      audio.unlock();
      state.tracker.gesturesEnabled = !state.tracker.gesturesEnabled;
      btnGestures.title = state.tracker.gesturesEnabled ? 'Hand gestures: On' : 'Hand gestures: Off';
      btnGestures.setAttribute('aria-pressed', state.tracker.gesturesEnabled ? 'true' : 'false');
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
          } else if (state.tracker.ecoPaused && !state.tracker.manualPaused) {
            resumeFromEcoPause();
          }
        },
        { passive: true }
      );
    }

    btnZoomIn.addEventListener('click', () => {
      audio.unlock();
      const center = getWorkspaceCenter(state);
      zoomAtPoint(state.camera.zoom + 0.15, center.x, center.y);
    });

    btnZoomOut.addEventListener('click', () => {
      audio.unlock();
      const center = getWorkspaceCenter(state);
      zoomAtPoint(state.camera.zoom - 0.15, center.x, center.y);
    });

    btnZoomReset.addEventListener('click', () => {
      audio.unlock();
      resetCamera();
    });

    window.addEventListener('keyup', (e) => {
      if (e.key === 'Shift') hologramCtrl.setShiftHeld(false);
    });
    window.addEventListener('blur', () => {
      hologramCtrl.setShiftHeld(false);
    });

    window.addEventListener('keydown', (e) => {
      markUserActivity();
      if (state.tracker.cameraSleeping) {
        audio.unlock();
        wakeCameraFromSleep();
        return;
      }
      if (state.tracker.ecoPaused) {
        if (
          e.code === 'KeyP' ||
          e.code === 'Space' ||
          e.code === 'Enter' ||
          e.key === 'Escape' ||
          (!state.tracker.manualPaused && !e.metaKey && !e.ctrlKey && !e.altKey)
        ) {
          e.preventDefault();
          audio.unlock();
          resumeFromEcoPause();
          audio.playToggleClick(true);
        }
        return;
      }
      if (e.key === 'Shift') hologramCtrl.setShiftHeld(true);
      if (
        e.target &&
        (e.target.tagName === 'INPUT' ||
          e.target.tagName === 'SELECT' ||
          e.target.tagName === 'TEXTAREA')
      ) {
        return;
      }
      if (e.code === 'KeyP' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        enterEcoPause(true);
        return;
      }
      if (e.key === 'Escape') {
        if (state.hologram.active && !state.hologram.closing) {
          hologramCtrl.closeHologram();
          return;
        }
        if (settingsPanel.isOpen()) {
          settingsPanel.setOpen(false);
          return;
        }
      }
      if (e.code === 'KeyB' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        audio.unlock();
        const nowOn = settingsPanel.toggleFaceThumbAuth();
        audio.playToggleClick(nowOn);
        return;
      }
      if (e.code === 'KeyL' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        audio.unlock();
        tracker.resetOperatorLock();
        audio.playToggleClick(false);
        return;
      }
      if (e.code === 'KeyF' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        audio.unlock();
        toggleFullscreen();
        audio.playToggleClick(!isFullscreenActive());
        return;
      }
      if (e.code === 'KeyH' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        if (state.hologram.active && !state.hologram.closing) {
          hologramCtrl.closeHologram();
        } else if (state.cursor.visible && !isPointInTray(state, state.cursor.x, state.cursor.y)) {
          const target = findNodeNearScreenPoint(state, state.cursor.x, state.cursor.y, 44);
          if (target) hologramCtrl.openHologram(target);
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
          hologramCtrl.resetHologramView();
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
      if (!e.metaKey && !e.ctrlKey && !e.altKey && PRESENTER_HOTKEYS[e.key]) {
        e.preventDefault();
        activatePreset(PRESENTER_HOTKEYS[e.key]);
        return;
      }
      const center = getWorkspaceCenter(state);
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
      const node = findNodeAt(state, w.x, w.y);
      if (node) {
        audio.unlock();
        hologramCtrl.openHologram(node);
      }
    });

    canvas.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      if (isPointInTray(state, sx, sy)) return;
      const w = screenToWorld(sx, sy);
      const wireId = findWireAlongCurve(state, w.x, w.y, 18 / state.camera.zoom);
      if (wireId) {
        removeWire(wireId);
        audio.playWireDelete();
      }
    });
  }

  return {
    setViewMode,
    updateHudDom,
    syncBodyClasses,
    markUserActivity,
    enterEcoPause,
    resumeFromEcoPause,
    getLeftSafeInset,
    getLastActivityMs: () => lastActivityMs,
    setLastActivityMs: (ms) => {
      lastActivityMs = ms;
    },
    setPreSleepViewMode: (m) => {
      preSleepViewMode = m;
    },
    onLoadingStatus: (msg) => {
      loadingStatus.textContent = msg;
    },
    onTrackerReady: ({ mode }) => {
      loadingOverlay.classList.add('hidden');
      setViewMode(mode === 'hand' ? 'ar' : 'workbench');
    },
    onPresetLoadedFromGuide: (key) => {
      presetSelect.value = key;
    },
    bindAll,
  };
}
