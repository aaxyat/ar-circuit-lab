import {
  PROFILE_PERF_KEYS,
  SYSTEM_PROFILES,
  applyProfileToSettings,
  createDefaultSettings,
  detectMatchingProfile,
  saveSettings,
} from '../config/settings.js';

export class SettingsController {
  constructor(elements, state, options = {}) {
    this.el = elements;
    this.state = state;
    this.onSettingsChanged = options.onSettingsChanged || (() => {});
    this.onRelockOperator = options.onRelockOperator || (() => {});
    this.open = false;
    this.lastEnabledLockMode =
      state.settings?.operatorLockMode && state.settings.operatorLockMode !== 'off'
        ? state.settings.operatorLockMode
        : 'biometric';

    this._bindEvents();
    this.syncFromState();
  }

  toggleFaceThumbAuth() {
    const cur = this.state.settings?.operatorLockMode || 'off';
    let nextMode;
    if (cur === 'off') {
      nextMode = this.lastEnabledLockMode || 'biometric';
    } else {
      this.lastEnabledLockMode = cur;
      nextMode = 'off';
    }
    this._updateField('operatorLockMode', nextMode);
    return nextMode !== 'off';
  }

  isOpen() {
    return this.open;
  }

  setOpen(open) {
    this.open = Boolean(open);
    this.el.panel.classList.toggle('hidden', !this.open);
    this.el.toggleBtn.classList.toggle('active', this.open);
  }

  toggle() {
    this.setOpen(!this.open);
  }

  _bindEvents() {
    this.el.toggleBtn.addEventListener('click', () => {
      this.toggle();
    });

    this.el.closeBtn.addEventListener('click', () => {
      this.setOpen(false);
    });

    this.el.profileLowBtn.addEventListener('click', () => {
      this._selectProfile('low');
    });

    this.el.profileHighBtn.addEventListener('click', () => {
      this._selectProfile('high');
    });

    const bindSelect = (el, key, numeric = false) => {
      el.addEventListener('change', (e) => {
        const val = numeric ? Number(e.target.value) : e.target.value;
        this._updateField(key, val);
      });
    };

    const bindCheckbox = (el, key) => {
      el.addEventListener('change', (e) => {
        this._updateField(key, Boolean(e.target.checked));
      });
    };

    bindSelect(this.el.theme, 'theme', false);
    if (this.el.largeLabels) {
      bindCheckbox(this.el.largeLabels, 'largeLabels');
    }
    if (this.el.arContrastVeil) {
      bindCheckbox(this.el.arContrastVeil, 'arContrastVeil');
    }
    bindSelect(this.el.canvasDpr, 'canvasDprCap', true);
    bindSelect(this.el.holoDpr, 'hologramDprCap', true);
    bindSelect(this.el.particles, 'particleDensity', false);
    bindSelect(this.el.cameraRes, 'cameraRes', false);
    bindSelect(this.el.trackRate, 'trackingRateHz', true);
    bindSelect(this.el.trackWidth, 'trackingInputWidth', true);
    if (this.el.faceThumbAuth) {
      this.el.faceThumbAuth.addEventListener('change', (e) => {
        const checked = Boolean(e.target.checked);
        const nextMode = checked ? this.lastEnabledLockMode || 'biometric' : 'off';
        this._updateField('operatorLockMode', nextMode);
      });
    }
    if (this.el.faceLockBtn) {
      this.el.faceLockBtn.addEventListener('click', () => {
        this.toggleFaceThumbAuth();
      });
    }
    this.el.operatorLock.addEventListener('change', (e) => {
      const val = e.target.value;
      if (val && val !== 'off') {
        this.lastEnabledLockMode = val;
      }
      this._updateField('operatorLockMode', val);
    });
    if (this.el.ecoPause) {
      bindSelect(this.el.ecoPause, 'ecoPauseSec', true);
    }
    bindSelect(this.el.idleSleep, 'idleSleepMin', true);

    bindCheckbox(this.el.glow, 'glowEffects');
    bindCheckbox(this.el.glassHud, 'glassHud');
    bindCheckbox(this.el.holoScanlines, 'holoScanlines');
    bindCheckbox(this.el.showGrid, 'showGrid');
    bindCheckbox(this.el.twoHand, 'twoHandEnabled');
    bindCheckbox(this.el.holoRotate, 'autoRotateHolo');
    bindCheckbox(this.el.bystanderHud, 'bystanderHud');
    bindCheckbox(this.el.turnAwayPause, 'turnAwayPause');
    bindCheckbox(this.el.holoParallax, 'holoHeadParallax');
    bindCheckbox(this.el.subjectDim, 'subjectFocusDim');

    this.el.arBrightness.addEventListener('input', (e) => {
      const val = Math.max(0.35, Math.min(1, Number(e.target.value) / 100));
      this._updateField('arBrightness', val);
    });

    this.el.handSmoothing.addEventListener('input', (e) => {
      const val = Math.max(0, Math.min(1, Number(e.target.value) / 100));
      this._updateField('handSmoothing', val);
    });

    this.el.crowdSize.addEventListener('input', (e) => {
      const val = Math.max(0, Math.min(0.16, Number(e.target.value) / 100));
      this._updateField('crowdMinHandSize', val);
    });

    if (this.el.themeToggleBtn) {
      this.el.themeToggleBtn.addEventListener('click', () => {
        const next = this.state.settings.theme === 'dark' ? 'light' : 'dark';
        this._updateField('theme', next);
      });
    }

    this.el.relockBtn.addEventListener('click', () => {
      this.onRelockOperator();
    });

    this.el.resetBtn.addEventListener('click', () => {
      const s = this.state.settings;
      const target = s.profile === 'low' ? 'low' : 'high';
      const defaults = createDefaultSettings(target);
      Object.assign(s, defaults);
      saveSettings(s);
      this.syncFromState();
      this.onSettingsChanged(Object.keys(defaults));
    });
  }

  _selectProfile(profileKey) {
    const s = this.state.settings;
    applyProfileToSettings(s, profileKey);
    saveSettings(s);
    this.syncFromState();
    this.onSettingsChanged(PROFILE_PERF_KEYS);
  }

  _updateField(key, value) {
    const s = this.state.settings;
    s[key] = value;
    s.profile = detectMatchingProfile(s);
    saveSettings(s);
    this.syncFromState();
    this.onSettingsChanged([key]);
  }

  syncFromState() {
    const s = this.state.settings;
    const profile = detectMatchingProfile(s);
    s.profile = profile;

    this.el.profileLowBtn.classList.toggle('active', profile === 'low');
    this.el.profileHighBtn.classList.toggle('active', profile === 'high');

    const pillClass =
      profile === 'low' ? 'tier-low' : profile === 'high' ? 'tier-high' : 'tier-custom';
    const shortPill = profile === 'low' ? 'LO' : profile === 'high' ? 'HI' : 'CU';
    const fullPill = profile === 'low' ? 'LOW-END' : profile === 'high' ? 'HIGH-END' : 'CUSTOM';

    if (this.el.tierPill) {
      this.el.tierPill.className = `tier-pill ${pillClass}`;
      this.el.tierPill.textContent = shortPill;
    }

    this.el.profileBadge.className = `tier-pill ${pillClass}`;
    this.el.profileBadge.textContent = fullPill;

    if (profile === 'high' || profile === 'low') {
      this.el.profileDesc.textContent = SYSTEM_PROFILES[profile].summary;
    } else {
      this.el.profileDesc.textContent =
        'Custom mix of High-End and Low-End performance settings. Click a preset above to snap back.';
    }

    if (this.el.theme) {
      this.el.theme.value = s.theme || 'light';
    }
    if (this.el.themeToggleBtn) {
      const isDark = s.theme === 'dark';
      this.el.themeToggleBtn.textContent = isDark ? '🌙' : '☀️';
      this.el.themeToggleBtn.classList.toggle('active', !isDark);
    }
    if (this.el.largeLabels) {
      this.el.largeLabels.checked = Boolean(s.largeLabels);
    }
    if (this.el.arContrastVeil) {
      this.el.arContrastVeil.checked = s.arContrastVeil !== false;
    }

    this.el.canvasDpr.value = String(s.canvasDprCap);
    this.el.holoDpr.value = String(s.hologramDprCap);
    this.el.particles.value = s.particleDensity;
    this.el.glow.checked = Boolean(s.glowEffects);
    this.el.glassHud.checked = Boolean(s.glassHud);
    this.el.holoScanlines.checked = Boolean(s.holoScanlines);
    this.el.showGrid.checked = Boolean(s.showGrid);

    this.el.cameraRes.value = s.cameraRes;
    this.el.trackRate.value = String(s.trackingRateHz);
    this.el.trackWidth.value = String(s.trackingInputWidth);
    this.el.arBrightness.value = String(Math.round(s.arBrightness * 100));
    this.el.valArBrightness.textContent = `${Math.round(s.arBrightness * 100)}%`;
    this.el.handSmoothing.value = String(Math.round(s.handSmoothing * 100));
    this.el.valHandSmoothing.textContent = `${Math.round(s.handSmoothing * 100)}%`;

    const lockMode = s.operatorLockMode || 'biometric';
    const authOn = lockMode !== 'off';
    if (authOn) {
      this.lastEnabledLockMode = lockMode;
    }
    this.el.operatorLock.value = lockMode;
    if (this.el.faceThumbAuth) {
      this.el.faceThumbAuth.checked = authOn;
    }
    if (this.el.faceLockBtn) {
      this.el.faceLockBtn.textContent = authOn ? '🔒' : '🔓';
      this.el.faceLockBtn.classList.toggle('active', authOn);
      this.el.faceLockBtn.setAttribute('aria-pressed', authOn ? 'true' : 'false');
      this.el.faceLockBtn.title = authOn
        ? 'Face & Thumb Auth: On (B)'
        : 'Face & Thumb Auth: Off — Direct hand control (B)';
    }
    const crowdPct = Math.round((s.crowdMinHandSize ?? 0.07) * 100);
    this.el.crowdSize.value = String(crowdPct);
    this.el.valCrowdSize.textContent = crowdPct === 0 ? 'Off' : `${crowdPct}%`;
    if (this.el.ecoPause) {
      this.el.ecoPause.value = String(s.ecoPauseSec ?? 15);
    }
    this.el.idleSleep.value = String(s.idleSleepMin ?? 2);

    this.el.twoHand.checked = Boolean(s.twoHandEnabled);
    this.el.holoRotate.checked = Boolean(s.autoRotateHolo);
    this.el.bystanderHud.checked = s.bystanderHud !== false;
    this.el.turnAwayPause.checked = s.turnAwayPause !== false;
    this.el.holoParallax.checked = s.holoHeadParallax !== false;
    this.el.subjectDim.checked = Boolean(s.subjectFocusDim);

    this.el.liveSummary.textContent = `${s.canvasDprCap}× DPR · ${s.cameraRes} · ${s.trackingRateHz} Hz`;
  }
}
