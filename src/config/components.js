import { ELECTRONICS_DEFS } from './components/electronics.js';
import { NETWORKING_DEFS } from './components/networking.js';
import { PARTS_DEFS } from './components/parts.js';
import { PRESETS } from './presets.js';

export const CATEGORIES = {
  electronics: { label: 'Electronics', color: '#f59e0b' },
  components: { label: 'Components', color: '#38d9a9' },
  networking: { label: 'Networking', color: '#60a5fa' },
};

// Preserve exact key order for tray layout and backwards compatibility
export const COMPONENT_DEFS = {
  battery_9v: ELECTRONICS_DEFS.battery_9v,
  solar_panel: ELECTRONICS_DEFS.solar_panel,
  arduino_uno: ELECTRONICS_DEFS.arduino_uno,
  raspberry_pi: ELECTRONICS_DEFS.raspberry_pi,
  ...PARTS_DEFS,
  ...NETWORKING_DEFS,
  and_gate: ELECTRONICS_DEFS.and_gate,
  or_gate: ELECTRONICS_DEFS.or_gate,
  not_gate: ELECTRONICS_DEFS.not_gate,
  xor_gate: ELECTRONICS_DEFS.xor_gate,
  npn_transistor: ELECTRONICS_DEFS.npn_transistor,
};

export const COMPONENT_LIST = Object.values(COMPONENT_DEFS);

export { PRESETS };
