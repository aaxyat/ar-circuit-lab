import { PRESETS } from '../config/components.js';

export const MISSIONS = [
  {
    id: 'light-led',
    title: 'Light a protected LED',
    instruction:
      'Place a 9V Battery, a 220Ω Resistor, and an LED Bulb. Wire Battery + → Resistor → LED +, and LED - → Battery -.',
    setupPreset: 'protected-led',
    check(state) {
      return state.nodes.some(
        (n) => n.type === 'led_bulb' && n.sim.powered && !n.sim.shorted
      );
    },
  },
  {
    id: 'motion-alarm',
    title: 'Trigger the motion alarm',
    instruction:
      'Hover an open palm (or click) over the PIR Motion Sensor so it signals Arduino to sound the Piezo Buzzer.',
    setupPreset: 'motion-alarm',
    check(state) {
      const pirHigh = state.nodes.some(
        (n) => n.type === 'pir_sensor' && n.sim.signalHigh
      );
      const buzzerOn = state.nodes.some(
        (n) => n.type === 'piezo_buzzer' && n.sim.powered
      );
      return pirHigh && buzzerOn;
    },
  },
  {
    id: 'rescue-circuit',
    title: 'Rescue an overheating circuit',
    instruction:
      'Load an overloaded setup (like 18V Motor Overvoltage), then shade the Solar Panel or fix the wiring before it blows.',
    setupPreset: 'motor-overload',
    check(state, tracker) {
      const hasFaultNow = state.nodes.some((n) => n.sim.shorted || n.sim.overload);
      if (hasFaultNow) {
        tracker.sawFault = true;
      }
      const anyPowered = state.nodes.some((n) => n.sim.powered);
      return Boolean(tracker.sawFault && state.alerts.length === 0 && anyPowered);
    },
  },
  {
    id: 'pc-to-cloud',
    title: 'Connect PC to the Cloud',
    instruction:
      'Wire a Desktop PC through a Switch or Wi-Fi Router to a Cloud Server until both show Link up.',
    setupPreset: 'mini-lan',
    check(state) {
      const pcLinked = state.nodes.some(
        (n) => n.type === 'desktop_pc' && n.sim.networkLinked
      );
      const srvLinked = state.nodes.some(
        (n) => n.type === 'cloud_server' && n.sim.networkLinked
      );
      return pcLinked && srvLinked && state.alerts.length === 0;
    },
  },
  {
    id: 'heal-storm',
    title: 'Heal a broadcast storm',
    instruction:
      'Pinch the midpoint of the redundant loop cable between Router and Switch to clear the storm and restore Link up.',
    setupPreset: 'router-switch-loop',
    check(state, tracker) {
      if (state.nodes.some((n) => n.sim.broadcastStorm)) {
        tracker.sawStorm = true;
      }
      const linked = state.nodes.some((n) => n.sim.networkLinked);
      return Boolean(tracker.sawStorm && linked && state.alerts.length === 0);
    },
  },
];

export class GuideController {
  constructor(elements, options = {}) {
    this.el = elements;
    this.onLoadPreset = options.onLoadPreset || (() => {});
    this.onMissionComplete = options.onMissionComplete || (() => {});

    this.visible = false;
    this.index = 0;
    this.completed = new Set();
    this.missionTracker = { sawFault: false, sawStorm: false };
    this.activePresetKey = null;

    this._bindEvents();
    this.setVisible(false);
    this._render();
  }

  _bindEvents() {
    this.el.toggleBtn.addEventListener('click', () => {
      this.setVisible(!this.visible);
    });
    this.el.hideBtn.addEventListener('click', () => {
      this.setVisible(false);
    });
    this.el.prevBtn.addEventListener('click', () => {
      this.selectMission((this.index - 1 + MISSIONS.length) % MISSIONS.length);
    });
    this.el.nextBtn.addEventListener('click', () => {
      this.selectMission((this.index + 1) % MISSIONS.length);
    });
    this.el.loadSetupBtn.addEventListener('click', () => {
      const mission = MISSIONS[this.index];
      if (mission.setupPreset) {
        this.missionTracker = { sawFault: false, sawStorm: false };
        this.onLoadPreset(mission.setupPreset);
      }
    });
  }

  setVisible(visible) {
    this.visible = Boolean(visible);
    this.el.panel.classList.toggle('hidden', !this.visible);
    this.el.toggleBtn.classList.toggle('active', this.visible);
  }

  getSafeLeftInset() {
    if (!this.visible || !this.el.panel) return 0;
    const rect = this.el.panel.getBoundingClientRect();
    const right = rect && rect.width > 0 ? rect.right : 300;
    return Math.ceil(right) + 16;
  }

  selectMission(idx) {
    this.index = idx;
    this.missionTracker = { sawFault: false, sawStorm: false };
    this._render();
  }

  setPresetTip(presetKey) {
    this.activePresetKey = presetKey || null;
    this._render();
  }

  update(state) {
    const mission = MISSIONS[this.index];
    if (!mission) return;

    const wasDone = this.completed.has(mission.id);
    const isDoneNow = mission.check(state, this.missionTracker);

    if (isDoneNow && !wasDone) {
      this.completed.add(mission.id);
      this.onMissionComplete(mission);
      this._render();
    } else if (isDoneNow !== wasDone) {
      this._render();
    }
  }

  _render() {
    const mission = MISSIONS[this.index];
    const isDone = this.completed.has(mission.id);

    this.el.counter.textContent = `${this.index + 1} / ${MISSIONS.length}`;
    this.el.statusPill.textContent = isDone ? 'Complete' : 'Active';
    this.el.statusPill.classList.toggle('done', isDone);
    this.el.panel.classList.toggle('mission-done', isDone);

    this.el.title.textContent = mission.title;
    this.el.desc.textContent = mission.instruction;
    this.el.loadSetupBtn.classList.toggle('hidden', !mission.setupPreset);

    const preset = this.activePresetKey ? PRESETS[this.activePresetKey] : null;
    if (preset?.tip) {
      this.el.tipBox.classList.remove('hidden');
      this.el.tipText.textContent = preset.tip;
    } else {
      this.el.tipBox.classList.add('hidden');
    }
  }
}
