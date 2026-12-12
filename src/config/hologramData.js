export const HOLOGRAM_DATA = {
  battery_9v: {
    subtitle: '9V Alkaline Voltaic Cell Stack',
    accent: '#22d3ee',
    image: '/holograms/battery_9v.jpg',
    specs: ['9.0 V DC Nominal', '6 x 1.5V Cells in Series', '550 mAh Capacity', '2 Snap Terminals (+ / -)'],
    howItWorks:
      'Six 1.5V zinc-manganese dioxide cells wired in series push electrons out the negative terminal toward any closed circuit load. Returning current completes the chemical redox reaction back at the positive cathode.',
    parts: [
      { kind: 'box', center: [0, 0.05, 0], size: [0.95, 1.15, 0.56], color: '#22d3ee', label: 'Outer Case' },
      { kind: 'box', center: [0, -0.45, 0], size: [0.96, 0.24, 0.57], color: '#f59e0b', fillAlpha: 0.16 },
      { kind: 'cylinder', center: [-0.26, 0.12, -0.12], radius: 0.11, height: 0.78, color: '#38d9a9' },
      { kind: 'cylinder', center: [0, 0.12, -0.12], radius: 0.11, height: 0.78, color: '#38d9a9' },
      { kind: 'cylinder', center: [0.26, 0.12, -0.12], radius: 0.11, height: 0.78, color: '#38d9a9' },
      { kind: 'cylinder', center: [-0.26, 0.12, 0.12], radius: 0.11, height: 0.78, color: '#38d9a9' },
      { kind: 'cylinder', center: [0, 0.12, 0.12], radius: 0.11, height: 0.78, color: '#38d9a9' },
      { kind: 'cylinder', center: [0.26, 0.12, 0.12], radius: 0.11, height: 0.78, color: '#38d9a9' },
      { kind: 'cylinder', center: [-0.26, -0.68, 0], radius: 0.11, height: 0.18, color: '#f59e0b', fillAlpha: 0.2 },
      { kind: 'cylinder', center: [0.26, -0.68, 0], radius: 0.13, height: 0.18, color: '#94a3b8', fillAlpha: 0.18 },
      { kind: 'line', points: [[-0.26, -0.58, 0], [-0.26, -0.27, -0.12]], color: '#f59e0b' },
      { kind: 'line', points: [[0.26, -0.58, 0], [0.26, -0.27, 0.12]], color: '#22d3ee' },
    ],
    callouts: [
      { anchor: [-0.26, -0.72, 0], imgAnchor: [-0.14, -0.28], title: 'Positive Terminal (+)', detail: '9V potential source connected to top cell cathode.' },
      { anchor: [0.26, -0.72, 0], imgAnchor: [0.03, -0.35], title: 'Negative Terminal (-)', detail: 'Circuit ground return bonded to the zinc anode.' },
      { anchor: [0, 0.12, 0.14], imgAnchor: [-0.04, -0.06], title: '6-Cell Series Stack', detail: 'Six 1.5V cylindrical alkaline cells add voltages to 9V.' },
      { anchor: [0.47, 0.25, 0.25], imgAnchor: [0.14, 0.14], title: 'Steel Jacket Shield', detail: 'Insulated casing prevents accidental cell shorting.' },
    ],
  },

  solar_panel: {
    subtitle: 'Monocrystalline Photovoltaic Array',
    accent: '#38bdf8',
    image: '/holograms/solar_panel.jpg',
    specs: ['5.0 - 6.0 V Open Circuit', 'Silicon P-N Junctions', 'Light-Dependent Output', '2 Lead Contacts (+ / -)'],
    howItWorks:
      'Photons strike doped monocrystalline silicon cells, knocking electrons across the P-N depletion junction to build a direct voltage potential. Blocking light halts photon excitation and drops current output to zero.',
    parts: [
      { kind: 'box', center: [0, 0.04, 0], size: [1.5, 0.1, 1.05], color: '#38bdf8', fillAlpha: 0.14 },
      { kind: 'box', center: [0, -0.02, 0], size: [1.38, 0.04, 0.94], color: '#22d3ee', fillAlpha: 0.18 },
      { kind: 'line', points: [[-0.68, -0.04, -0.16], [0.68, -0.04, -0.16]], color: '#67e8f9' },
      { kind: 'line', points: [[-0.68, -0.04, 0.16], [0.68, -0.04, 0.16]], color: '#67e8f9' },
      { kind: 'line', points: [[-0.34, -0.04, -0.46], [-0.34, -0.04, 0.46]], color: '#67e8f9' },
      { kind: 'line', points: [[0, -0.04, -0.46], [0, -0.04, 0.46]], color: '#67e8f9' },
      { kind: 'line', points: [[0.34, -0.04, -0.46], [0.34, -0.04, 0.46]], color: '#67e8f9' },
      { kind: 'box', center: [0, 0.14, 0], size: [0.44, 0.14, 0.34], color: '#f59e0b' },
      { kind: 'cylinder', center: [-0.14, 0.25, 0.22], radius: 0.04, height: 0.18, color: '#f59e0b' },
      { kind: 'cylinder', center: [0.14, 0.25, 0.22], radius: 0.04, height: 0.18, color: '#94a3b8' },
    ],
    callouts: [
      { anchor: [0, -0.05, 0], imgAnchor: [0.02, -0.12], title: 'Monocrystalline Wafer', detail: 'High-purity silicon cells convert photons into DC voltage.' },
      { anchor: [-0.34, -0.04, -0.16], imgAnchor: [-0.12, 0.02], title: 'Silver Busbars', detail: 'Fine conductive traces harvest liberated photoelectrons.' },
      { anchor: [0.46, 0.04, 0.48], imgAnchor: [0.28, -0.15], title: 'Anodized Frame', detail: 'Rigid aluminum perimeter protects the silicon wafer.' },
      { anchor: [0, 0.16, 0.12], imgAnchor: [-0.18, 0.24], title: 'Rear Junction Leads', detail: 'Routes DC output (+ / -) cleanly into your circuit.' },
    ],
  },

  arduino_uno: {
    subtitle: 'ATmega328P 8-Bit Microcontroller Board',
    accent: '#22d3ee',
    image: '/holograms/arduino_uno.jpg',
    specs: ['5V Regulated Logic', '16 MHz Clock Crystal', 'ATmega328P MCU', 'Pins: VIN, GND, D9_OUT, A0_IN'],
    howItWorks:
      'Power enters VIN through an onboard 5V linear regulator to drive the ATmega328P microcontroller at 16 MHz. The MCU reads analog sensors on A0_IN and switches PWM or digital output current onto D9_OUT.',
    parts: [
      { kind: 'box', center: [0, 0.12, 0], size: [1.55, 0.08, 1.08], color: '#22d3ee', fillAlpha: 0.14 },
      { kind: 'box', center: [-0.66, 0.0, -0.26], size: [0.34, 0.2, 0.28], color: '#94a3b8', fillAlpha: 0.2 },
      { kind: 'box', center: [-0.64, 0.01, 0.26], size: [0.34, 0.22, 0.24], color: '#f59e0b' },
      { kind: 'box', center: [0.2, 0.03, 0.16], size: [0.68, 0.12, 0.22], color: '#38d9a9', fillAlpha: 0.2 },
      { kind: 'box', center: [-0.24, 0.02, -0.1], size: [0.16, 0.12, 0.16], color: '#22d3ee' },
      { kind: 'cylinder', center: [-0.08, 0.02, 0.02], radius: 0.045, height: 0.12, color: '#f59e0b' },
      { kind: 'pins', start: [-0.45, 0.04, -0.46], step: [0.11, 0, 0], count: 10, size: [0.06, 0.16, 0.07], color: '#f59e0b' },
      { kind: 'pins', start: [-0.4, 0.04, 0.46], step: [0.12, 0, 0], count: 8, size: [0.06, 0.16, 0.07], color: '#38d9a9' },
    ],
    callouts: [
      { anchor: [0.2, 0.02, 0.16], imgAnchor: [0.16, 0.04], title: 'ATmega328P MCU', detail: '28-pin 8-bit processor running compiled C++ firmware.' },
      { anchor: [-0.66, -0.02, -0.26], imgAnchor: [-0.30, -0.02], title: 'USB-B Programming Port', detail: 'Uploads sketches via onboard USB-to-serial bridge.' },
      { anchor: [-0.24, 0.02, -0.1], imgAnchor: [-0.16, 0.20], title: 'Barrel Jack & Regulator', detail: 'Steps higher VIN supplies down to a clean 5V rail.' },
      { anchor: [0.1, 0.0, -0.46], imgAnchor: [0.05, -0.20], title: 'Digital PWM Header (D9)', detail: 'Sinks or sources up to 40mA to drive LEDs and actuators.' },
    ],
  },

  raspberry_pi: {
    subtitle: 'Broadcom Quad-Core Linux Single-Board PC',
    accent: '#38d9a9',
    image: '/holograms/raspberry_pi.jpg',
    specs: ['5V USB-C Power Rail', 'Quad-Core ARM SoC', 'Gigabit Ethernet + GPIO', 'Pins: PWR, GND, GPIO, ETH'],
    howItWorks:
      'A quad-core Broadcom ARM SoC runs a full Linux OS while coordinating 40 general-purpose I/O pins and a dedicated Gigabit Ethernet PHY. Input sensors toggle GPIO states that trigger local actuators or network packets.',
    parts: [
      { kind: 'box', center: [0, 0.12, 0], size: [1.62, 0.08, 1.12], color: '#38d9a9', fillAlpha: 0.14 },
      { kind: 'box', center: [-0.14, 0.02, 0.0], size: [0.42, 0.12, 0.42], color: '#22d3ee', fillAlpha: 0.22 },
      { kind: 'box', center: [0.26, 0.03, 0.18], size: [0.24, 0.09, 0.2], color: '#f59e0b' },
      { kind: 'box', center: [0.64, -0.02, -0.26], size: [0.36, 0.24, 0.34], color: '#60a5fa', fillAlpha: 0.2 },
      { kind: 'box', center: [0.64, -0.01, 0.22], size: [0.36, 0.22, 0.28], color: '#94a3b8' },
      { kind: 'pins', start: [-0.58, 0.03, -0.44], step: [0.09, 0, 0], count: 12, size: [0.05, 0.16, 0.1], color: '#f59e0b' },
      { kind: 'box', center: [-0.66, 0.04, 0.36], size: [0.18, 0.12, 0.2], color: '#22d3ee' },
    ],
    callouts: [
      { anchor: [-0.14, 0.02, 0.0], imgAnchor: [-0.08, -0.06], title: 'Broadcom ARM SoC', detail: 'Runs OS kernels, networking stacks, and control scripts.' },
      { anchor: [-0.1, 0.0, -0.44], imgAnchor: [0.04, -0.21], title: '40-Pin GPIO Header', detail: '3.3V digital I/O rail for reading sensors and driving gates.' },
      { anchor: [0.64, -0.02, -0.26], imgAnchor: [0.30, -0.05], title: 'Gigabit Ethernet PHY', detail: 'Routes TCP/IP telemetry directly onto a LAN switch.' },
      { anchor: [-0.66, 0.04, 0.36], imgAnchor: [-0.30, 0.08], title: 'USB-C 5V Power Input', detail: 'Feeds multi-rail PMIC regulation for CPU and USB ports.' },
    ],
  },

  push_button: {
    subtitle: 'Tactile SPST Mechanical Switch',
    accent: '#38bdf8',
    image: '/holograms/push_button.jpg',
    specs: ['250 mA Contact Rating', 'SPST Latch / Momentary', 'Spring Dome Bridge', 'Pins: IN, OUT'],
    howItWorks:
      'Pressing the actuator cap compresses a conductive spring dome across isolated stationary contacts to bridge IN and OUT. Releasing opens the mechanical air gap, immediately interrupting current flow.',
    parts: [
      { kind: 'box', center: [0, 0.18, 0], size: [0.95, 0.28, 0.95], color: '#38bdf8', fillAlpha: 0.15 },
      { kind: 'cylinder', center: [0, -0.1, 0], radius: 0.28, height: 0.34, color: '#22d3ee', fillAlpha: 0.2 },
      { kind: 'ring', center: [0, 0.04, 0], radius: 0.34, color: '#f59e0b' },
      { kind: 'coil', center: [0, 0.02, 0], radius: 0.18, height: 0.24, turns: 3, color: '#38d9a9' },
      { kind: 'pins', start: [-0.48, 0.24, -0.28], step: [0.96, 0, 0], count: 2, size: [0.22, 0.08, 0.14], color: '#f59e0b' },
      { kind: 'pins', start: [-0.48, 0.24, 0.28], step: [0.96, 0, 0], count: 2, size: [0.22, 0.08, 0.14], color: '#22d3ee' },
    ],
    callouts: [
      { anchor: [0, -0.24, 0], imgAnchor: [0.0, -0.14], title: 'Plunger Cap', detail: 'Transfers finger or gesture force down to the dome.' },
      { anchor: [0, 0.02, 0], imgAnchor: [0.10, -0.06], title: 'Stainless Retaining Plate', detail: 'Houses the internal snap-dome spring contact.' },
      { anchor: [-0.48, 0.24, 0.28], imgAnchor: [-0.26, 0.16], title: 'Terminal Lead (IN)', detail: 'Receives live voltage from battery or regulator.' },
      { anchor: [0.48, 0.24, 0.28], imgAnchor: [-0.12, 0.26], title: 'Terminal Lead (OUT)', detail: 'Forwards current downstream only when switch is closed.' },
    ],
  },

  pir_sensor: {
    subtitle: 'Pyroelectric Infrared Motion Detector',
    accent: '#22d3ee',
    image: '/holograms/pir_sensor.jpg',
    specs: ['5V VCC Supply', 'Dual Pyroelectric Element', 'Fresnel Lens Dome', 'Pins: VCC, GND, SIG'],
    howItWorks:
      'A faceted Fresnel lens focuses warm body infrared radiation onto a dual-element pyroelectric crystal inside a metal TO-5 can. Differential heat changes trigger the comparator IC to pulse SIG high.',
    parts: [
      { kind: 'box', center: [0, 0.24, 0], size: [1.18, 0.1, 1.18], color: '#38d9a9', fillAlpha: 0.14 },
      { kind: 'dome', center: [0, 0.19, 0], radius: 0.46, color: '#22d3ee', fillAlpha: 0.16 },
      { kind: 'cylinder', center: [0, 0.06, 0], radius: 0.17, height: 0.24, color: '#f59e0b', fillAlpha: 0.18 },
      { kind: 'box', center: [0, 0.34, -0.1], size: [0.36, 0.1, 0.24], color: '#38bdf8' },
      { kind: 'pins', start: [-0.24, 0.36, 0.48], step: [0.24, 0, 0], count: 3, size: [0.06, 0.22, 0.06], color: '#f59e0b' },
    ],
    callouts: [
      { anchor: [0, -0.22, 0], imgAnchor: [-0.02, -0.18], title: 'Fresnel Facet Dome', detail: 'Splits room into alternating infrared detection zones.' },
      { anchor: [0, 0.06, 0], imgAnchor: [0.02, -0.02], title: 'Pyroelectric IR Window', detail: 'Detects sudden differential thermal change across windows.' },
      { anchor: [0, 0.34, -0.1], imgAnchor: [0.16, 0.18], title: 'Sensitivity Trimpots', detail: 'Tune hold time and infrared trigger range.' },
      { anchor: [0.24, 0.44, 0.48], imgAnchor: [-0.04, 0.28], title: '3-Pin Header', detail: 'VCC powers the IC while SIG drives downstream alarms.' },
    ],
  },

  temp_sensor: {
    subtitle: 'Precision Silicon Bandgap Thermistor',
    accent: '#f59e0b',
    image: '/holograms/temp_sensor.jpg',
    specs: ['3.3V - 5.5V VCC', '10 mV / °C Linear Output', 'TO-92 Epoxy Body', 'Pins: VCC, GND, SIG'],
    howItWorks:
      'Temperature variations shift the base-emitter voltage drop across an internal bipolar transistor pair. An amplifier scales that difference linearly so SIG rises proportionally whenever heat increases.',
    parts: [
      { kind: 'cylinder', center: [0, -0.14, 0], radius: 0.34, height: 0.56, color: '#22d3ee', fillAlpha: 0.16 },
      { kind: 'box', center: [0, -0.14, 0.14], size: [0.38, 0.36, 0.1], color: '#f59e0b', fillAlpha: 0.22 },
      { kind: 'ring', center: [0, -0.14, 0], radius: 0.44, color: '#f59e0b' },
      { kind: 'pins', start: [-0.22, 0.34, 0], step: [0.22, 0, 0], count: 3, size: [0.06, 0.42, 0.06], color: '#38d9a9' },
    ],
    callouts: [
      { anchor: [0, -0.32, 0], imgAnchor: [0.0, -0.26], title: 'Epoxy Thermal Shell', detail: 'Conducts ambient heat rapidly to the silicon die.' },
      { anchor: [0, -0.14, 0.16], imgAnchor: [-0.04, -0.14], title: 'Bandgap Silicon Core', detail: 'Generates temperature-proportional voltage reference.' },
      { anchor: [-0.22, 0.46, 0], imgAnchor: [-0.08, 0.22], title: 'VCC Bias Lead', detail: 'Supplies stable current to the internal amplifier.' },
      { anchor: [0.22, 0.46, 0], imgAnchor: [0.08, 0.22], title: 'SIG Thermal Output', detail: 'Switches active high when temperature crosses threshold.' },
    ],
  },

  resistor_220: {
    subtitle: '220 Ω Carbon-Film Current Limiter',
    accent: '#22d3ee',
    image: '/holograms/resistor_220.jpg',
    specs: ['220 Ω ±5% Resistance', 'Red-Red-Brown-Gold Bands', '0.25 W Power Dissipation', 'Pins: A, B (Bi-directional)'],
    howItWorks:
      'A precision helical groove cut into a carbon resistive film forces electrons through a longer, narrower path. That controlled impedance converts excess voltage into trace heat and limits current safely for LEDs.',
    parts: [
      { kind: 'cylinder', center: [0, 0, 0], radius: 0.24, height: 0.92, axis: 'x', color: '#f59e0b', fillAlpha: 0.14 },
      { kind: 'ring', center: [-0.24, 0, 0], radius: 0.26, axis: 'x', color: '#ef4444' },
      { kind: 'ring', center: [-0.08, 0, 0], radius: 0.26, axis: 'x', color: '#ef4444' },
      { kind: 'ring', center: [0.08, 0, 0], radius: 0.26, axis: 'x', color: '#f59e0b' },
      { kind: 'ring', center: [0.28, 0, 0], radius: 0.26, axis: 'x', color: '#fbbf24' },
      { kind: 'coil', center: [0, 0, 0], radius: 0.14, height: 0.72, axis: 'x', turns: 6, color: '#22d3ee' },
      { kind: 'line', points: [[-0.86, 0, 0], [-0.46, 0, 0]], color: '#94a3b8' },
      { kind: 'line', points: [[0.46, 0, 0], [0.86, 0, 0]], color: '#94a3b8' },
    ],
    callouts: [
      { anchor: [0, 0, 0.16], imgAnchor: [0.04, 0.02], title: 'Helical Carbon Film', detail: 'Laser-trimmed spiral sets exact 220 Ω resistance.' },
      { anchor: [-0.24, -0.24, 0], imgAnchor: [-0.08, -0.05], title: 'EIA Color Bands', detail: 'Red-Red-Brown-Gold encodes 22 x 10¹ Ω ±5%.' },
      { anchor: [0.28, 0.24, 0], imgAnchor: [-0.30, -0.12], title: 'Tinned Copper Lead A', detail: 'Low-resistance axial wire brings current into core.' },
      { anchor: [-0.76, 0, 0], imgAnchor: [0.30, 0.12], title: 'Tinned Copper Lead B', detail: 'Non-polarized leads accept current in either direction.' },
    ],
  },

  led_bulb: {
    subtitle: 'Gallium-Nitride Light-Emitting Diode',
    accent: '#38d9a9',
    image: '/holograms/led_bulb.jpg',
    specs: ['2.0 - 3.2 V Forward Drop', '20 mA Safe Current', 'Requires 220 Ω Limiter', 'Pins: + (Anode), - (Cathode)'],
    howItWorks:
      'Forward voltage pushes electrons across the semiconductor P-N junction from cathode to anode, releasing photons inside the reflector cup. Without a resistor in series, runaway current overheats and destroys the die.',
    parts: [
      { kind: 'dome', center: [0, -0.1, 0], radius: 0.42, color: '#38d9a9', fillAlpha: 0.16 },
      { kind: 'cylinder', center: [0, -0.05, 0], radius: 0.42, height: 0.34, color: '#22d3ee', fillAlpha: 0.12 },
      { kind: 'ring', center: [0, 0.14, 0], radius: 0.48, color: '#38d9a9' },
      { kind: 'box', center: [0.06, -0.04, 0], size: [0.16, 0.16, 0.12], color: '#f59e0b', fillAlpha: 0.24 },
      { kind: 'line', points: [[-0.14, 0.04, 0], [0.04, -0.08, 0]], color: '#fbbf24' },
      { kind: 'pins', start: [-0.18, 0.42, 0], step: [0.36, 0, 0], count: 2, size: [0.06, 0.56, 0.06], color: '#22d3ee' },
    ],
    callouts: [
      { anchor: [0, -0.44, 0], imgAnchor: [0.0, -0.30], title: 'Optical Epoxy Dome', detail: 'Encapsulates the die and focuses emitted photons forward.' },
      { anchor: [0.06, -0.04, 0], imgAnchor: [0.01, -0.14], title: 'P-N Semiconductor Die', detail: 'Electroluminescence emits light when forward-biased.' },
      { anchor: [-0.08, -0.08, 0], imgAnchor: [-0.06, -0.18], title: 'Gold Bond Wire', detail: 'Micron-thin wire connects anode post to the LED chip.' },
      { anchor: [-0.18, 0.54, 0], imgAnchor: [-0.05, 0.24], title: 'Anode (+) & Cathode (-)', detail: 'Longer + and shorter - leads enforce polarity.' },
    ],
  },

  dc_motor: {
    subtitle: 'Brushed Permanent-Magnet DC Fan',
    accent: '#22d3ee',
    image: '/holograms/dc_motor.jpg',
    specs: ['3V - 9V Operating Range', 'Copper Armature Rotor', 'Permanent Stator Magnets', 'Pins: + (PWR), - (GND)'],
    howItWorks:
      'DC current flows through carbon brushes and a split commutator into copper rotor coils inside a permanent magnetic field. Lorentz force spins the shaft and fan impeller, while excessive voltage overheats the windings.',
    parts: [
      { kind: 'cylinder', center: [0, 0.1, 0], radius: 0.48, height: 0.68, color: '#22d3ee', fillAlpha: 0.12 },
      { kind: 'coil', center: [0, 0.12, 0], radius: 0.28, height: 0.46, turns: 5, color: '#f59e0b' },
      { kind: 'cylinder', center: [0, -0.26, 0], radius: 0.08, height: 0.44, color: '#94a3b8', fillAlpha: 0.25 },
      { kind: 'blades', center: [0, -0.36, 0], radius: 0.72, count: 4, color: '#38d9a9' },
      { kind: 'ring', center: [0, -0.36, 0], radius: 0.76, color: '#22d3ee' },
      { kind: 'pins', start: [-0.22, 0.52, 0], step: [0.44, 0, 0], count: 2, size: [0.07, 0.22, 0.07], color: '#f59e0b' },
    ],
    callouts: [
      { anchor: [0.55, -0.36, 0], imgAnchor: [-0.22, 0.06], title: '4-Blade Impeller', detail: 'Translates shaft torque directly into cooling airflow.' },
      { anchor: [0, 0.12, 0.24], imgAnchor: [-0.14, 0.02], title: 'Precision Steel Shaft', detail: 'Drives high-RPM balanced impeller rotation.' },
      { anchor: [0.46, 0.12, 0], imgAnchor: [0.08, -0.08], title: 'Stator Magnet Shell', detail: 'Brushed steel shell houses stator magnets and rotor coils.' },
      { anchor: [-0.22, 0.54, 0], imgAnchor: [0.32, -0.12], title: 'Brush Terminals (+ / -)', detail: 'Commutator reverses coil polarity every half turn.' },
    ],
  },

  piezo_buzzer: {
    subtitle: 'Piezoelectric Acoustic Transducer',
    accent: '#f59e0b',
    image: '/holograms/piezo_buzzer.jpg',
    specs: ['3V - 9V Drive Signal', '2.4 kHz Resonant Cavity', 'PZT Ceramic Disc', 'Pins: + (Drive), - (GND)'],
    howItWorks:
      'Applying an oscillating voltage to a lead-zirconate-titanate (PZT) ceramic disc bends the brass diaphragm rapidly back and forth. The acoustic resonance chamber amplifies those vibrations into a sharp audible tone.',
    parts: [
      { kind: 'cylinder', center: [0, 0.0, 0], radius: 0.56, height: 0.52, color: '#f59e0b', fillAlpha: 0.14 },
      { kind: 'ring', center: [0, -0.26, 0], radius: 0.22, color: '#22d3ee' },
      { kind: 'cylinder', center: [0, 0.02, 0], radius: 0.44, height: 0.06, color: '#38d9a9', fillAlpha: 0.25 },
      { kind: 'ring', center: [0, -0.44, 0], radius: 0.46, color: '#fbbf24' },
      { kind: 'pins', start: [-0.22, 0.36, 0], step: [0.44, 0, 0], count: 2, size: [0.07, 0.26, 0.07], color: '#22d3ee' },
    ],
    callouts: [
      { anchor: [0, -0.26, 0], imgAnchor: [0.0, -0.18], title: 'Acoustic Aperture', detail: 'Tuned soundhole projects 2.4 kHz sound waves outward.' },
      { anchor: [0.35, 0.02, 0], imgAnchor: [0.04, -0.21], title: 'PZT Brass Diaphragm', detail: 'Expands and flexes mechanically when voltage is applied.' },
      { anchor: [-0.45, 0.02, 0], imgAnchor: [-0.22, 0.02], title: 'Resonance Chamber', detail: 'Cylindrical cavity boosts volume at natural frequency.' },
      { anchor: [-0.22, 0.4, 0], imgAnchor: [-0.11, 0.28], title: 'Polarized Drive Pins', detail: 'Requires complete + to - circuit path to oscillate.' },
    ],
  },

  wifi_router: {
    subtitle: 'Dual-Band NAT Gateway & Access Point',
    accent: '#60a5fa',
    image: '/holograms/wifi_router.jpg',
    specs: ['2.4 / 5 GHz MIMO RF', 'WAN + Dual LAN Switch', 'NAT Packet Routing', 'Pins: WAN, LAN1, LAN2'],
    howItWorks:
      'An embedded packet processor translates private LAN addresses to public WAN traffic through NAT tables. Connecting any LAN port back into its own switch ports creates a Layer-2 broadcast storm.',
    parts: [
      { kind: 'box', center: [0, 0.18, 0], size: [1.45, 0.26, 0.9], color: '#60a5fa', fillAlpha: 0.16 },
      { kind: 'box', center: [0, 0.16, 0], size: [0.46, 0.1, 0.42], color: '#22d3ee', fillAlpha: 0.22 },
      { kind: 'line', points: [[-0.54, 0.05, -0.35], [-0.66, -0.68, -0.46]], color: '#22d3ee' },
      { kind: 'line', points: [[0, 0.05, -0.38], [0, -0.72, -0.46]], color: '#22d3ee' },
      { kind: 'line', points: [[0.54, 0.05, -0.35], [0.66, -0.68, -0.46]], color: '#22d3ee' },
      { kind: 'pins', start: [-0.36, 0.2, 0.44], step: [0.36, 0, 0], count: 3, size: [0.18, 0.14, 0.08], color: '#f59e0b' },
    ],
    callouts: [
      { anchor: [-0.62, -0.5, -0.42], imgAnchor: [0.14, -0.28], title: 'MIMO RF Antennas', detail: 'Radiate orthogonal 2.4 GHz and 5 GHz carrier waves.' },
      { anchor: [0, 0.16, 0], imgAnchor: [-0.04, 0.06], title: 'Routing SoC & NAT', detail: 'Forwards IP frames between WAN gateway and local LAN.' },
      { anchor: [-0.36, 0.2, 0.44], imgAnchor: [-0.20, 0.16], title: 'Status Telemetry Bar', detail: 'Blue LEDs display WAN link, Wi-Fi RF, and traffic load.' },
      { anchor: [0.36, 0.2, 0.44], imgAnchor: [0.22, 0.24], title: 'WAN & LAN RJ45 Ports', detail: 'Bridges wired PCs, switches, and upstream internet routers.' },
    ],
  },

  network_switch: {
    subtitle: '4-Port Gigabit Layer-2 Frame Switch',
    accent: '#60a5fa',
    image: '/holograms/network_switch.jpg',
    specs: ['4 x RJ45 Gigabit Ports', 'MAC Address CAM Table', 'Full-Duplex Wire Speed', 'Pins: P1, P2, P3, P4'],
    howItWorks:
      'A high-speed switching ASIC inspects incoming Ethernet MAC headers and forwards frames strictly out the destination port. Bridging two ports into a closed physical loop floods every port endlessly.',
    parts: [
      { kind: 'box', center: [0, 0.12, 0], size: [1.68, 0.34, 0.84], color: '#60a5fa', fillAlpha: 0.16 },
      { kind: 'box', center: [0, 0.1, -0.05], size: [0.56, 0.12, 0.4], color: '#22d3ee', fillAlpha: 0.24 },
      { kind: 'box', center: [-0.55, 0.1, -0.05], size: [0.24, 0.1, 0.24], color: '#38d9a9' },
      { kind: 'box', center: [0.55, 0.1, -0.05], size: [0.24, 0.1, 0.24], color: '#38d9a9' },
      { kind: 'pins', start: [-0.54, 0.16, 0.42], step: [0.36, 0, 0], count: 4, size: [0.18, 0.16, 0.08], color: '#22d3ee' },
    ],
    callouts: [
      { anchor: [0, 0.1, -0.05], imgAnchor: [0.02, -0.08], title: 'Layer-2 Switching ASIC', detail: 'Learns MAC locations and forwards packets at wire speed.' },
      { anchor: [-0.54, 0.16, 0.42], imgAnchor: [0.06, 0.08], title: 'RJ45 Port Bank (P1-P4)', detail: 'Isolated twisted-pair magnetics prevent ground loops.' },
      { anchor: [0.55, 0.1, -0.05], imgAnchor: [0.26, 0.0], title: 'Link Activity LEDs', detail: 'Cyan indicators confirm duplex handshake on each port.' },
      { anchor: [0.8, 0.12, 0], imgAnchor: [-0.30, 0.04], title: 'Anodized Cooling Vents', detail: 'Dissipates heat during sustained 4-port packet switching.' },
    ],
  },

  desktop_pc: {
    subtitle: 'Workstation Endpoint & Gigabit NIC',
    accent: '#22d3ee',
    image: '/holograms/desktop_pc.svg',
    specs: ['Gigabit PCIe NIC', 'TCP/IP Host Stack', 'x86 Workstation Tower', 'Pin: ETH (RJ45)'],
    howItWorks:
      'Application sockets serialize HTTP or telemetry payloads through the OS TCP/IP stack into the onboard NIC transceiver. Physical Ethernet pulses travel through a switch and router to reach cloud services.',
    parts: [
      { kind: 'box', center: [-0.28, -0.05, 0], size: [0.54, 1.05, 0.88], color: '#22d3ee', fillAlpha: 0.14 },
      { kind: 'box', center: [-0.28, -0.1, 0], size: [0.14, 0.72, 0.62], color: '#38d9a9', fillAlpha: 0.2 },
      { kind: 'ring', center: [-0.28, -0.22, 0.44], radius: 0.18, color: '#60a5fa' },
      { kind: 'box', center: [0.46, -0.12, 0.1], size: [0.76, 0.56, 0.08], color: '#60a5fa', fillAlpha: 0.18 },
      { kind: 'box', center: [0.46, 0.34, 0.1], size: [0.14, 0.34, 0.14], color: '#94a3b8' },
      { kind: 'box', center: [-0.56, 0.26, -0.18], size: [0.1, 0.16, 0.16], color: '#f59e0b' },
    ],
    callouts: [
      { anchor: [0.46, -0.12, 0.1], imgAnchor: [0.18, -0.06], title: 'Terminal Display', detail: 'Renders live network link state and packet latency.' },
      { anchor: [-0.28, -0.1, 0], imgAnchor: [-0.12, -0.04], title: 'Motherboard & GPU', detail: 'Executes OS networking drivers and application sockets.' },
      { anchor: [-0.28, -0.22, 0.44], imgAnchor: [-0.25, 0.04], title: 'Chassis Intake Fans', detail: 'Maintain thermal headroom under sustained network I/O.' },
      { anchor: [-0.56, 0.26, -0.18], imgAnchor: [-0.14, 0.18], title: 'RJ45 Ethernet Port', detail: 'Interfaces host directly to a LAN switch or router.' },
    ],
  },

  cloud_server: {
    subtitle: 'High-Density 3U Rack Compute Node',
    accent: '#60a5fa',
    image: '/holograms/cloud_server.svg',
    specs: ['Dual-Socket Compute Blade', 'Redundant NVMe Array', '10G SFP / RJ45 Uplink', 'Pin: ETH (Upstream)'],
    howItWorks:
      'Multi-tenant compute blades decode incoming router WAN frames, validate requests against clustered storage, and stream telemetry responses back down the network tree to connected IoT nodes and workstations.',
    parts: [
      { kind: 'box', center: [0, 0.0, 0], size: [1.05, 1.25, 0.96], color: '#60a5fa', fillAlpha: 0.14 },
      { kind: 'box', center: [0, -0.34, 0], size: [0.92, 0.24, 0.84], color: '#22d3ee', fillAlpha: 0.18 },
      { kind: 'box', center: [0, 0.0, 0], size: [0.92, 0.24, 0.84], color: '#38d9a9', fillAlpha: 0.18 },
      { kind: 'box', center: [0, 0.34, 0], size: [0.92, 0.24, 0.84], color: '#22d3ee', fillAlpha: 0.18 },
      { kind: 'ring', center: [-0.24, 0.0, 0.48], radius: 0.1, color: '#38d9a9' },
      { kind: 'ring', center: [0.24, 0.0, 0.48], radius: 0.1, color: '#38d9a9' },
      { kind: 'box', center: [0, 0.34, -0.49], size: [0.22, 0.16, 0.08], color: '#f59e0b' },
    ],
    callouts: [
      { anchor: [0, -0.34, 0], imgAnchor: [0.06, -0.14], title: '3U Rack Blade Stack', detail: 'Houses hot-swappable compute sleds and power supplies.' },
      { anchor: [-0.24, 0.0, 0.48], imgAnchor: [-0.16, 0.02], title: 'High-Static Fans', detail: 'Forces cool front-to-back airflow over server heatsinks.' },
      { anchor: [0, 0.34, 0.42], imgAnchor: [0.12, 0.08], title: 'NVMe Storage Array', detail: 'Persists IoT sensor logs and distributed telemetry.' },
      { anchor: [0, 0.34, -0.49], imgAnchor: [0.28, -0.06], title: 'Rack Handles & Uplink', detail: 'Peers directly with WAN routers to serve client endpoints.' },
    ],
  },

  and_gate: {
    subtitle: '74HC08 Dual-Input CMOS AND Logic Gate',
    accent: '#22d3ee',
    image: '/holograms/and_gate.svg',
    specs: ['Boolean Y = A · B', 'CMOS Transistor Pair', '5V Logic High Threshold', 'Pins: A, B, OUT, GND'],
    howItWorks:
      'Inside the IC, two series N-channel MOSFETs connect the internal stage only when BOTH Input A and Input B receive high logic voltage. If either input is low, OUT remains off for fail-safe two-key interlocks.',
    parts: [
      { kind: 'box', center: [0, 0.06, 0], size: [1.18, 0.3, 0.72], color: '#22d3ee', fillAlpha: 0.16 },
      { kind: 'box', center: [0, 0.02, 0], size: [0.38, 0.12, 0.34], color: '#38d9a9', fillAlpha: 0.25 },
      { kind: 'line', points: [[-0.18, 0.02, -0.14], [-0.45, 0.12, -0.34]], color: '#f59e0b' },
      { kind: 'line', points: [[-0.18, 0.02, 0.14], [-0.45, 0.12, 0.34]], color: '#f59e0b' },
      { kind: 'line', points: [[0.18, 0.02, 0], [0.48, 0.12, 0]], color: '#38d9a9' },
      { kind: 'pins', start: [-0.45, 0.2, -0.38], step: [0.3, 0, 0], count: 4, size: [0.07, 0.2, 0.12], color: '#94a3b8' },
      { kind: 'pins', start: [-0.45, 0.2, 0.38], step: [0.3, 0, 0], count: 4, size: [0.07, 0.2, 0.12], color: '#94a3b8' },
    ],
    callouts: [
      { anchor: [0, 0.02, 0], imgAnchor: [0.0, -0.09], title: 'Series CMOS Silicon Die', detail: 'Requires both A AND B high to bridge the output rail.' },
      { anchor: [-0.45, 0.12, -0.34], imgAnchor: [-0.15, -0.04], title: 'Pin-1 Orientation Dot', detail: 'Identifies VCC / Input channel pins on DIP-14 package.' },
      { anchor: [0.48, 0.12, 0], imgAnchor: [0.20, -0.14], title: 'Buffered Output Rail', detail: 'Amplifies valid logic high to drive LEDs or transistors.' },
      { anchor: [0, 0.2, 0.38], imgAnchor: [0.02, 0.10], title: 'DIP-14 Gull-Wing Leads', detail: 'Solderable metallic legs route inputs, output, and GND.' },
    ],
  },

  or_gate: {
    subtitle: '74HC32 Dual-Input CMOS OR Logic Gate',
    accent: '#38d9a9',
    image: '/holograms/or_gate.svg',
    specs: ['Boolean Y = A + B', 'Parallel CMOS Branch', 'Multi-Sensor Trigger', 'Pins: A, B, OUT, GND'],
    howItWorks:
      'Parallel MOSFET switches allow voltage on either Input A OR Input B (or both) to energize the output stage. Ideal when multiple independent sensors should trigger a single shared alarm or fan.',
    parts: [
      { kind: 'box', center: [0, 0.06, 0], size: [1.18, 0.3, 0.72], color: '#38d9a9', fillAlpha: 0.16 },
      { kind: 'box', center: [0, 0.02, 0], size: [0.38, 0.12, 0.34], color: '#22d3ee', fillAlpha: 0.25 },
      { kind: 'line', points: [[-0.18, 0.02, -0.14], [-0.45, 0.12, -0.34]], color: '#f59e0b' },
      { kind: 'line', points: [[-0.18, 0.02, 0.14], [-0.45, 0.12, 0.34]], color: '#f59e0b' },
      { kind: 'line', points: [[0.18, 0.02, 0], [0.48, 0.12, 0]], color: '#22d3ee' },
      { kind: 'pins', start: [-0.45, 0.2, -0.38], step: [0.3, 0, 0], count: 4, size: [0.07, 0.2, 0.12], color: '#94a3b8' },
      { kind: 'pins', start: [-0.45, 0.2, 0.38], step: [0.3, 0, 0], count: 4, size: [0.07, 0.2, 0.12], color: '#94a3b8' },
    ],
    callouts: [
      { anchor: [0, 0.02, 0], imgAnchor: [0.0, -0.09], title: 'Parallel CMOS Branch', detail: 'Either high input closes a path to energize OUT.' },
      { anchor: [-0.45, 0.12, -0.34], imgAnchor: [-0.15, -0.04], title: 'Isolated Inputs (A / B)', detail: 'Prevents back-feeding between separate sensor channels.' },
      { anchor: [0.48, 0.12, 0], imgAnchor: [0.20, -0.14], title: 'Push-Pull Output Stage', detail: 'Delivers crisp high output whenever A or B triggers.' },
      { anchor: [0, 0.2, 0.38], imgAnchor: [0.02, 0.10], title: 'Metallic Lead Frame', detail: 'Anchors logic thresholds cleanly against ground.' },
    ],
  },

  not_gate: {
    subtitle: '74HC04 CMOS Logic Inverter',
    accent: '#22d3ee',
    image: '/holograms/not_gate.svg',
    specs: ['Boolean Y = !A', 'Powered by VCC + GND', 'Complimentary FET Pair', 'Pins: VCC, IN, OUT, GND'],
    howItWorks:
      'A complementary P-MOS and N-MOS transistor pair flips the input state using the dedicated VCC power rail. When Input IN is LOW, OUT turns HIGH; when IN rises HIGH, OUT pulls LOW.',
    parts: [
      { kind: 'box', center: [0, 0.06, 0], size: [1.12, 0.3, 0.72], color: '#22d3ee', fillAlpha: 0.16 },
      { kind: 'box', center: [0, 0.02, 0], size: [0.34, 0.12, 0.34], color: '#f59e0b', fillAlpha: 0.24 },
      { kind: 'ring', center: [0.24, 0.02, 0], radius: 0.08, color: '#22d3ee' },
      { kind: 'line', points: [[-0.18, 0.02, 0], [-0.45, 0.12, 0]], color: '#38d9a9' },
      { kind: 'line', points: [[0.28, 0.02, 0], [0.48, 0.12, 0]], color: '#f59e0b' },
      { kind: 'pins', start: [-0.4, 0.2, -0.38], step: [0.27, 0, 0], count: 4, size: [0.07, 0.2, 0.12], color: '#94a3b8' },
      { kind: 'pins', start: [-0.4, 0.2, 0.38], step: [0.27, 0, 0], count: 4, size: [0.07, 0.2, 0.12], color: '#94a3b8' },
    ],
    callouts: [
      { anchor: [0, 0.02, 0], imgAnchor: [0.0, -0.09], title: 'Complementary FET Core', detail: 'Alternates sourcing from VCC or sinking to GND.' },
      { anchor: [0.24, 0.02, 0], imgAnchor: [-0.15, -0.04], title: 'VCC Rail Marker', detail: 'Provides energy to output HIGH even when IN is zero.' },
      { anchor: [-0.4, 0.2, -0.38], imgAnchor: [0.20, -0.14], title: 'Six Inverter Channels', detail: 'Reverses logic polarity cleanly across CMOS stages.' },
      { anchor: [0.48, 0.12, 0], imgAnchor: [0.02, 0.10], title: 'DIP-14 Pin Matrix', detail: 'Routes IN, VCC, OUT, and GND to external circuits.' },
    ],
  },

  xor_gate: {
    subtitle: '74HC86 Exclusive-OR Comparator Gate',
    accent: '#60a5fa',
    image: '/holograms/xor_gate.svg',
    specs: ['Boolean Y = A ⊕ B', 'Diff-State Comparator', 'Matches = OFF / Diff = ON', 'Pins: A, B, OUT, GND'],
    howItWorks:
      'Internal XOR logic gates compare Input A and Input B simultaneously, driving OUT high ONLY when the two signals disagree. Useful for digital adders, phase comparators, and staircase toggle switches.',
    parts: [
      { kind: 'box', center: [0, 0.06, 0], size: [1.18, 0.3, 0.72], color: '#60a5fa', fillAlpha: 0.16 },
      { kind: 'box', center: [0, 0.02, 0], size: [0.42, 0.12, 0.36], color: '#22d3ee', fillAlpha: 0.25 },
      { kind: 'line', points: [[-0.2, 0.02, -0.14], [-0.45, 0.12, -0.34]], color: '#f59e0b' },
      { kind: 'line', points: [[-0.2, 0.02, 0.14], [-0.45, 0.12, 0.34]], color: '#f59e0b' },
      { kind: 'line', points: [[0.2, 0.02, 0], [0.48, 0.12, 0]], color: '#38d9a9' },
      { kind: 'pins', start: [-0.45, 0.2, -0.38], step: [0.3, 0, 0], count: 4, size: [0.07, 0.2, 0.12], color: '#94a3b8' },
      { kind: 'pins', start: [-0.45, 0.2, 0.38], step: [0.3, 0, 0], count: 4, size: [0.07, 0.2, 0.12], color: '#94a3b8' },
    ],
    callouts: [
      { anchor: [0, 0.02, 0], imgAnchor: [0.0, -0.09], title: 'XOR Silicon Matrix', detail: 'Combines NAND stages to output 1 only when A ≠ B.' },
      { anchor: [-0.45, 0.12, -0.34], imgAnchor: [-0.15, -0.04], title: 'Differential Inputs', detail: 'Monitors two independent control lines for state mismatch.' },
      { anchor: [0.48, 0.12, 0], imgAnchor: [0.20, -0.14], title: 'Exclusive Output', detail: 'Turns OFF if both inputs are simultaneously HIGH or LOW.' },
      { anchor: [0, 0.2, 0.38], imgAnchor: [0.02, 0.10], title: 'DIP-14 Pin Rail', detail: 'Completes CMOS reference loop to power supply negative.' },
    ],
  },

  npn_transistor: {
    subtitle: '2N2222 Silicon BJT Solid-State Switch',
    accent: '#38d9a9',
    image: '/holograms/npn_transistor.jpg',
    specs: ['800 mA Max Collector', 'N-P-N Bipolar Junction', 'Base Control Gain ~100x', 'Pins: C (Coll), B (Base), E (Emit)'],
    howItWorks:
      'A tiny control current injected into the thin central P-type Base saturates the N-P-N junction, allowing heavy power current to flow freely from Collector to Emitter to run motors safely.',
    parts: [
      { kind: 'cylinder', center: [0, -0.14, 0], radius: 0.34, height: 0.54, color: '#38d9a9', fillAlpha: 0.15 },
      { kind: 'box', center: [0, -0.14, 0.12], size: [0.32, 0.3, 0.12], color: '#22d3ee', fillAlpha: 0.24 },
      { kind: 'box', center: [0, -0.14, 0.12], size: [0.33, 0.07, 0.13], color: '#f59e0b', fillAlpha: 0.3 },
      { kind: 'pins', start: [-0.24, 0.34, 0], step: [0.24, 0, 0], count: 3, size: [0.06, 0.44, 0.06], color: '#22d3ee' },
    ],
    callouts: [
      { anchor: [0, -0.14, 0.15], imgAnchor: [0.0, -0.14], title: 'N-P-N TO-92 Core', detail: 'Thin central P-type base layer modulates large C-E flow.' },
      { anchor: [0, 0.48, 0], imgAnchor: [0.0, 0.20], title: 'Base Control Gate (B)', detail: 'Small sensor or button current triggers full conduction.' },
      { anchor: [-0.24, 0.48, 0], imgAnchor: [-0.08, 0.24], title: 'Collector Terminal (C)', detail: 'Receives higher power voltage directly from battery or load.' },
      { anchor: [0.24, 0.48, 0], imgAnchor: [0.08, 0.24], title: 'Emitter Output (E)', detail: 'Delivers amplified current to downstream loads or GND.' },
    ],
  },
};
