export const SETTINGS_STORAGE_KEY = 'ar-circuit-lab:settings:v1';

export const CAMERA_RES_MAP = {
  '480p': { width: 640, height: 480, label: '480p (Fast)' },
  '720p': { width: 1280, height: 720, label: '720p HD' },
  '1080p': { width: 1920, height: 1080, label: '1080p Full HD' },
};

export const SYSTEM_PROFILES = {
  high: {
    label: 'High-End',
    summary:
      'Full 2× Retina rendering, 1080p AR video, luminous glow, frosted glass HUD & 30 Hz 480p tracking.',
    cameraRes: '1080p',
    trackingRateHz: 30,
    trackingInputWidth: 480,
    canvasDprCap: 2.0,
    hologramDprCap: 2.0,
    glowEffects: true,
    glassHud: true,
    holoScanlines: true,
    particleDensity: 'high',
    showGrid: true,
    twoHandEnabled: true,
    autoRotateHolo: true,
    theme: 'light',
    largeLabels: false,
    arContrastVeil: true,
    arBrightness: 0.9,
    handSmoothing: 0.5,
    crowdMinHandSize: 0.07,
    operatorLockMode: 'biometric',
    ecoPauseSec: 15,
    idleSleepMin: 2,
    bystanderHud: true,
    turnAwayPause: true,
    holoHeadParallax: true,
    subjectFocusDim: true,
  },
  low: {
    label: 'Low-End',
    summary:
      '1× DPR canvas & 3D, 720p HD native video, 20 Hz 256p worker tracking & zero blur for locked 60 FPS.',
    cameraRes: '720p',
    trackingRateHz: 20,
    trackingInputWidth: 256,
    canvasDprCap: 1.0,
    hologramDprCap: 1.0,
    glowEffects: false,
    glassHud: false,
    holoScanlines: false,
    particleDensity: 'low',
    showGrid: true,
    twoHandEnabled: true,
    autoRotateHolo: true,
    theme: 'light',
    largeLabels: false,
    arContrastVeil: true,
    arBrightness: 0.9,
    handSmoothing: 0.5,
    crowdMinHandSize: 0.07,
    operatorLockMode: 'double',
    ecoPauseSec: 15,
    idleSleepMin: 2,
    bystanderHud: false,
    turnAwayPause: true,
    holoHeadParallax: false,
    subjectFocusDim: false,
  },
};

export const PROFILE_PERF_KEYS = [
  'cameraRes',
  'trackingRateHz',
  'trackingInputWidth',
  'canvasDprCap',
  'hologramDprCap',
  'glowEffects',
  'glassHud',
  'holoScanlines',
  'particleDensity',
  'bystanderHud',
  'holoHeadParallax',
  'subjectFocusDim',
  'operatorLockMode',
];

const ALLOWED_CAMERA_RES = new Set(Object.keys(CAMERA_RES_MAP));
const ALLOWED_TRACK_RATE = new Set([15, 20, 30]);
const ALLOWED_TRACK_WIDTH = new Set([256, 320, 480]);
const ALLOWED_CANVAS_DPR = new Set([1, 1.25, 1.5, 2]);
const ALLOWED_HOLO_DPR = new Set([0.75, 1, 1.25, 2]);
const ALLOWED_PARTICLES = new Set(['off', 'low', 'high']);
const ALLOWED_LOCK_MODES = new Set(['off', 'single', 'double', 'biometric']);
const ALLOWED_ECO_PAUSE = new Set([0, 10, 15, 30, 60]);
const ALLOWED_IDLE_SLEEP = new Set([0, 1, 2, 5]);
const ALLOWED_THEMES = new Set(['light', 'dark']);

export function createDefaultSettings(profile = 'high') {
  const key = profile === 'low' ? 'low' : 'high';
  const base = SYSTEM_PROFILES[key];
  return {
    profile: key,
    theme: base.theme,
    largeLabels: base.largeLabels,
    arContrastVeil: base.arContrastVeil,
    cameraRes: base.cameraRes,
    trackingRateHz: base.trackingRateHz,
    trackingInputWidth: base.trackingInputWidth,
    canvasDprCap: base.canvasDprCap,
    hologramDprCap: base.hologramDprCap,
    glowEffects: base.glowEffects,
    glassHud: base.glassHud,
    holoScanlines: base.holoScanlines,
    particleDensity: base.particleDensity,
    showGrid: base.showGrid,
    twoHandEnabled: base.twoHandEnabled,
    autoRotateHolo: base.autoRotateHolo,
    arBrightness: base.arBrightness,
    handSmoothing: base.handSmoothing,
    crowdMinHandSize: base.crowdMinHandSize,
    operatorLockMode: base.operatorLockMode,
    ecoPauseSec: base.ecoPauseSec,
    idleSleepMin: base.idleSleepMin,
    bystanderHud: base.bystanderHud,
    turnAwayPause: base.turnAwayPause,
    holoHeadParallax: base.holoHeadParallax,
    subjectFocusDim: base.subjectFocusDim,
  };
}

export function detectMatchingProfile(settings) {
  if (!settings) return 'high';
  const matchesProfile = (preset) =>
    PROFILE_PERF_KEYS.every((k) => settings[k] === preset[k]);
  if (matchesProfile(SYSTEM_PROFILES.high)) return 'high';
  if (matchesProfile(SYSTEM_PROFILES.low)) return 'low';
  return 'custom';
}

export function applyProfileToSettings(settings, profileKey) {
  const key = profileKey === 'low' ? 'low' : 'high';
  const preset = SYSTEM_PROFILES[key];
  for (const k of PROFILE_PERF_KEYS) {
    settings[k] = preset[k];
  }
  settings.profile = key;
  return settings;
}

function sanitizeSettings(raw) {
  const baseProfile = raw?.profile === 'low' ? 'low' : 'high';
  const clean = createDefaultSettings(baseProfile);
  if (!raw || typeof raw !== 'object') {
    return clean;
  }

  if (ALLOWED_CAMERA_RES.has(raw.cameraRes)) clean.cameraRes = raw.cameraRes;
  const rate = Number(raw.trackingRateHz);
  if (ALLOWED_TRACK_RATE.has(rate)) clean.trackingRateHz = rate;
  const width = Number(raw.trackingInputWidth);
  if (ALLOWED_TRACK_WIDTH.has(width)) clean.trackingInputWidth = width;
  const cdpr = Number(raw.canvasDprCap);
  if (ALLOWED_CANVAS_DPR.has(cdpr)) clean.canvasDprCap = cdpr;
  const hdpr = Number(raw.hologramDprCap);
  if (ALLOWED_HOLO_DPR.has(hdpr)) clean.hologramDprCap = hdpr;
  if (ALLOWED_PARTICLES.has(raw.particleDensity)) clean.particleDensity = raw.particleDensity;

  if (typeof raw.glowEffects === 'boolean') clean.glowEffects = raw.glowEffects;
  if (typeof raw.glassHud === 'boolean') clean.glassHud = raw.glassHud;
  if (typeof raw.holoScanlines === 'boolean') clean.holoScanlines = raw.holoScanlines;
  if (typeof raw.showGrid === 'boolean') clean.showGrid = raw.showGrid;
  if (typeof raw.twoHandEnabled === 'boolean') clean.twoHandEnabled = raw.twoHandEnabled;
  if (typeof raw.autoRotateHolo === 'boolean') clean.autoRotateHolo = raw.autoRotateHolo;
  if (ALLOWED_THEMES.has(raw.theme)) clean.theme = raw.theme;
  if (typeof raw.largeLabels === 'boolean') clean.largeLabels = raw.largeLabels;
  if (typeof raw.arContrastVeil === 'boolean') clean.arContrastVeil = raw.arContrastVeil;

  if (typeof raw.arBrightness === 'number' && Number.isFinite(raw.arBrightness)) {
    clean.arBrightness = Math.max(0.35, Math.min(1.0, raw.arBrightness));
  }
  if (typeof raw.handSmoothing === 'number' && Number.isFinite(raw.handSmoothing)) {
    clean.handSmoothing = Math.max(0, Math.min(1, raw.handSmoothing));
  }
  if (typeof raw.crowdMinHandSize === 'number' && Number.isFinite(raw.crowdMinHandSize)) {
    clean.crowdMinHandSize = Math.max(0, Math.min(0.16, raw.crowdMinHandSize));
  }
  if (ALLOWED_LOCK_MODES.has(raw.operatorLockMode)) {
    clean.operatorLockMode = raw.operatorLockMode;
  }
  const ecoSec = Number(raw.ecoPauseSec);
  if (ALLOWED_ECO_PAUSE.has(ecoSec)) {
    clean.ecoPauseSec = ecoSec;
  }
  const sleepMin = Number(raw.idleSleepMin);
  if (ALLOWED_IDLE_SLEEP.has(sleepMin)) {
    clean.idleSleepMin = sleepMin;
  }
  if (typeof raw.bystanderHud === 'boolean') clean.bystanderHud = raw.bystanderHud;
  if (typeof raw.turnAwayPause === 'boolean') clean.turnAwayPause = raw.turnAwayPause;
  if (typeof raw.holoHeadParallax === 'boolean') clean.holoHeadParallax = raw.holoHeadParallax;
  if (typeof raw.subjectFocusDim === 'boolean') clean.subjectFocusDim = raw.subjectFocusDim;

  clean.profile = detectMatchingProfile(clean);
  return clean;
}

export function loadSavedSettings() {
  try {
    if (typeof localStorage === 'undefined' || !localStorage) {
      return createDefaultSettings('high');
    }
    const rawStr = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!rawStr) {
      return createDefaultSettings('high');
    }
    const parsed = JSON.parse(rawStr);
    return sanitizeSettings(parsed);
  } catch {
    return createDefaultSettings('high');
  }
}

export function saveSettings(settings) {
  try {
    if (typeof localStorage === 'undefined' || !localStorage) {
      return false;
    }
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(sanitizeSettings(settings)));
    return true;
  } catch {
    return false;
  }
}
