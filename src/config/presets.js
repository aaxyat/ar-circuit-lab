export const PRESETS = {
  'smart-fan': {
    name: '1. Smart Fan Circuit',
    tip: 'Toggle Temp Sensor between 38°C hot and 22°C norm to control the fan via Arduino.',
    nodes: [
      { type: 'battery_9v', nx: 0.14, ny: 0.62 },
      { type: 'temp_sensor', nx: 0.24, ny: 0.25, state: { active: true } },
      { type: 'arduino_uno', nx: 0.54, ny: 0.42 },
      { type: 'dc_motor', nx: 0.84, ny: 0.44 },
    ],
    wires: [
      { from: 0, fromPin: '+', to: 2, toPin: 'VIN' },
      { from: 0, fromPin: '-', to: 2, toPin: 'GND' },
      { from: 0, fromPin: '+', to: 1, toPin: 'VCC' },
      { from: 0, fromPin: '-', to: 1, toPin: 'GND' },
      { from: 1, fromPin: 'SIG', to: 2, toPin: 'A0_IN' },
      { from: 2, fromPin: 'D9_OUT', to: 3, toPin: '+' },
      { from: 0, fromPin: '-', to: 3, toPin: '-' },
    ],
  },
  'protected-led': {
    name: '2. Protected LED',
    tip: 'Pinch or click the Push Button to switch the LED on and off safely through the 220Ω resistor.',
    nodes: [
      { type: 'battery_9v', nx: 0.16, ny: 0.52 },
      { type: 'push_button', nx: 0.40, ny: 0.30, state: { active: true } },
      { type: 'resistor_220', nx: 0.64, ny: 0.30 },
      { type: 'led_bulb', nx: 0.84, ny: 0.54 },
    ],
    wires: [
      { from: 0, fromPin: '+', to: 1, toPin: 'IN' },
      { from: 1, fromPin: 'OUT', to: 2, toPin: 'A' },
      { from: 2, fromPin: 'B', to: 3, toPin: '+' },
      { from: 3, fromPin: '-', to: 0, toPin: '-' },
    ],
  },
  'mini-lan': {
    name: '3. Mini Office LAN',
    tip: 'Watch bidirectional packets travel between Cloud Server, Router, Switch, Desktop PC, and Raspberry Pi.',
    nodes: [
      { type: 'cloud_server', nx: 0.16, ny: 0.28 },
      { type: 'wifi_router', nx: 0.45, ny: 0.28 },
      { type: 'network_switch', nx: 0.45, ny: 0.66 },
      { type: 'desktop_pc', nx: 0.78, ny: 0.70 },
      { type: 'raspberry_pi', nx: 0.80, ny: 0.30 },
      { type: 'battery_9v', nx: 0.16, ny: 0.72 },
    ],
    wires: [
      { from: 0, fromPin: 'ETH', to: 1, toPin: 'WAN' },
      { from: 1, fromPin: 'LAN1', to: 2, toPin: 'P1' },
      { from: 2, fromPin: 'P2', to: 3, toPin: 'ETH' },
      { from: 2, fromPin: 'P3', to: 4, toPin: 'ETH' },
      { from: 5, fromPin: '+', to: 4, toPin: 'PWR' },
      { from: 5, fromPin: '-', to: 4, toPin: 'GND' },
    ],
  },
  'motion-alarm': {
    name: '4. Motion-Triggered Alarm',
    tip: 'Wave an open palm (or hover/click) over the PIR Motion Sensor to sound the Piezo Buzzer.',
    nodes: [
      { type: 'battery_9v', nx: 0.14, ny: 0.62 },
      { type: 'pir_sensor', nx: 0.26, ny: 0.24, state: { active: false } },
      { type: 'arduino_uno', nx: 0.56, ny: 0.42 },
      { type: 'piezo_buzzer', nx: 0.84, ny: 0.44 },
    ],
    wires: [
      { from: 0, fromPin: '+', to: 2, toPin: 'VIN' },
      { from: 0, fromPin: '-', to: 2, toPin: 'GND' },
      { from: 0, fromPin: '+', to: 1, toPin: 'VCC' },
      { from: 0, fromPin: '-', to: 1, toPin: 'GND' },
      { from: 1, fromPin: 'SIG', to: 2, toPin: 'A0_IN' },
      { from: 2, fromPin: 'D9_OUT', to: 3, toPin: '+' },
      { from: 0, fromPin: '-', to: 3, toPin: '-' },
    ],
  },
  'solar-fan': {
    name: '5. Solar-Powered Fan',
    tip: 'Toggle the Solar Panel between Sun and Shade or flip the Push Button to control the fan.',
    nodes: [
      { type: 'solar_panel', nx: 0.18, ny: 0.48, state: { active: true } },
      { type: 'push_button', nx: 0.50, ny: 0.28, state: { active: true } },
      { type: 'dc_motor', nx: 0.80, ny: 0.48 },
    ],
    wires: [
      { from: 0, fromPin: '+', to: 1, toPin: 'IN' },
      { from: 1, fromPin: 'OUT', to: 2, toPin: '+' },
      { from: 2, fromPin: '-', to: 0, toPin: '-' },
    ],
  },
  'pi-iot': {
    name: '6. Smart Pi IoT Station',
    tip: 'Raspberry Pi powers its GPIO status LED while streaming telemetry through the Router to Cloud Server.',
    nodes: [
      { type: 'battery_9v', nx: 0.14, ny: 0.66 },
      { type: 'raspberry_pi', nx: 0.34, ny: 0.36 },
      { type: 'led_bulb', nx: 0.54, ny: 0.68 },
      { type: 'wifi_router', nx: 0.68, ny: 0.30 },
      { type: 'cloud_server', nx: 0.88, ny: 0.52 },
    ],
    wires: [
      { from: 0, fromPin: '+', to: 1, toPin: 'PWR' },
      { from: 0, fromPin: '-', to: 1, toPin: 'GND' },
      { from: 1, fromPin: 'GPIO', to: 2, toPin: '+' },
      { from: 2, fromPin: '-', to: 0, toPin: '-' },
      { from: 1, fromPin: 'ETH', to: 3, toPin: 'LAN1' },
      { from: 3, fromPin: 'WAN', to: 4, toPin: 'ETH' },
    ],
  },
  'and-lock': {
    name: '7. Two-Key AND Lock',
    tip: 'Both Push Buttons must be Closed (ON) for the AND Gate to output 1 and light the LED.',
    nodes: [
      { type: 'battery_9v', nx: 0.14, ny: 0.52 },
      { type: 'push_button', nx: 0.36, ny: 0.30, state: { active: true } },
      { type: 'push_button', nx: 0.36, ny: 0.72, state: { active: false } },
      { type: 'and_gate', nx: 0.62, ny: 0.50 },
      { type: 'led_bulb', nx: 0.86, ny: 0.50 },
    ],
    wires: [
      { from: 0, fromPin: '+', to: 1, toPin: 'IN' },
      { from: 0, fromPin: '+', to: 2, toPin: 'IN' },
      { from: 1, fromPin: 'OUT', to: 3, toPin: 'A' },
      { from: 2, fromPin: 'OUT', to: 3, toPin: 'B' },
      { from: 3, fromPin: 'OUT', to: 4, toPin: '+' },
      { from: 4, fromPin: '-', to: 0, toPin: '-' },
    ],
  },
  'transistor-switch': {
    name: '8. Transistor Fan Switch',
    tip: 'Toggle the Push Button to switch the NPN Transistor Base and drive the higher-current DC Fan.',
    nodes: [
      { type: 'battery_9v', nx: 0.14, ny: 0.52 },
      { type: 'push_button', nx: 0.38, ny: 0.72, state: { active: true } },
      { type: 'dc_motor', nx: 0.66, ny: 0.28 },
      { type: 'npn_transistor', nx: 0.66, ny: 0.70 },
    ],
    wires: [
      { from: 0, fromPin: '+', to: 2, toPin: '+' },
      { from: 2, fromPin: '-', to: 3, toPin: 'C' },
      { from: 3, fromPin: 'E', to: 0, toPin: '-' },
      { from: 0, fromPin: '+', to: 1, toPin: 'IN' },
      { from: 1, fromPin: 'OUT', to: 3, toPin: 'B' },
    ],
  },
  'blown-led': {
    name: '9. Blown LED (No Resistor)',
    tip: 'Watch the LED overheat over 3s. Delete the direct + wire and route through the 220Ω resistor to save it.',
    nodes: [
      { type: 'battery_9v', nx: 0.22, ny: 0.52 },
      { type: 'led_bulb', nx: 0.66, ny: 0.52 },
      { type: 'resistor_220', nx: 0.44, ny: 0.22 },
    ],
    wires: [
      { from: 0, fromPin: '+', to: 1, toPin: '+' },
      { from: 1, fromPin: '-', to: 0, toPin: '-' },
    ],
  },
  'battery-short': {
    name: '10. Battery Short Overload',
    tip: 'Click or pinch the Push Button before 100% to break the direct + to - short and cool the battery down.',
    nodes: [
      { type: 'battery_9v', nx: 0.28, ny: 0.52 },
      { type: 'push_button', nx: 0.64, ny: 0.52, state: { active: true } },
    ],
    wires: [
      { from: 0, fromPin: '+', to: 1, toPin: 'IN' },
      { from: 1, fromPin: 'OUT', to: 0, toPin: '-' },
    ],
  },
  'broadcast-storm': {
    name: '11. Network Broadcast Storm',
    tip: 'Pinch the midpoint of the P3–P4 loop cable on the Switch to clear the storm and restore Link up.',
    nodes: [
      { type: 'wifi_router', nx: 0.22, ny: 0.34 },
      { type: 'network_switch', nx: 0.54, ny: 0.56 },
      { type: 'desktop_pc', nx: 0.84, ny: 0.34 },
    ],
    wires: [
      { from: 0, fromPin: 'LAN1', to: 1, toPin: 'P1' },
      { from: 1, fromPin: 'P2', to: 2, toPin: 'ETH' },
      { from: 1, fromPin: 'P3', to: 1, toPin: 'P4' },
    ],
  },
  'reverse-led': {
    name: '12. Reverse Polarity LED',
    tip: 'Battery + is wired to LED -. Delete the swapped wires and connect + to + (through the 220Ω resistor).',
    nodes: [
      { type: 'battery_9v', nx: 0.22, ny: 0.54 },
      { type: 'led_bulb', nx: 0.66, ny: 0.54 },
      { type: 'resistor_220', nx: 0.44, ny: 0.22 },
    ],
    wires: [
      { from: 0, fromPin: '+', to: 1, toPin: '-' },
      { from: 0, fromPin: '-', to: 1, toPin: '+' },
    ],
  },
  'motor-overload': {
    name: '13. Motor Overvoltage (18V)',
    tip: 'Two sources overdrive the fan! Toggle the Solar Panel to Shade before 100% to rescue the motor.',
    nodes: [
      { type: 'battery_9v', nx: 0.20, ny: 0.30 },
      { type: 'solar_panel', nx: 0.20, ny: 0.72, state: { active: true } },
      { type: 'dc_motor', nx: 0.72, ny: 0.50 },
    ],
    wires: [
      { from: 0, fromPin: '+', to: 2, toPin: '+' },
      { from: 1, fromPin: '+', to: 2, toPin: '+' },
      { from: 0, fromPin: '-', to: 2, toPin: '-' },
      { from: 1, fromPin: '-', to: 2, toPin: '-' },
    ],
  },
  'router-switch-loop': {
    name: '14. Dual-Link LAN Loop',
    tip: 'Router LAN1 & LAN2 both plug into the Switch. Delete one redundant wire to stop the broadcast storm.',
    nodes: [
      { type: 'cloud_server', nx: 0.14, ny: 0.32 },
      { type: 'wifi_router', nx: 0.42, ny: 0.32 },
      { type: 'network_switch', nx: 0.46, ny: 0.68 },
      { type: 'desktop_pc', nx: 0.80, ny: 0.50 },
    ],
    wires: [
      { from: 0, fromPin: 'ETH', to: 1, toPin: 'WAN' },
      { from: 1, fromPin: 'LAN1', to: 2, toPin: 'P1' },
      { from: 1, fromPin: 'LAN2', to: 2, toPin: 'P2' },
      { from: 2, fromPin: 'P3', to: 3, toPin: 'ETH' },
    ],
  },
};

export const PRESENTER_HOTKEYS = {
  1: 'smart-fan',
  2: 'protected-led',
  3: 'mini-lan',
  4: 'blown-led',
  5: 'battery-short',
  6: 'broadcast-storm',
};
