# AR Circuit & Network Lab

An exhibition-grade **AR Hand-Tracking Hardware & Network Simulator** built with **Vite**, **Vanilla ES Modules**, **HTML5 Canvas**, **MediaPipe HandLandmarker**, and **Three.js** — running **100% offline** with zero external network dependencies.

## Screenshots

### 3D Hologram Inspector
![3D Hologram Inspector](docs/screenshots/hologram-inspector.jpg)

### Mirror AR Mode & Guided Missions
![Mirror AR Mode and Guided Missions](docs/screenshots/ar-guided-mission.jpg)

### Fault Simulation & Overload Effects
![Circuit Overload Simulation](docs/screenshots/circuit-overload.png)

## Features

- **100% Offline Hand Tracking & Mirror AR Mode**: Uses local MediaPipe WASM and `hand_landmarker.task` assets (`public/mediapipe/`) with webcam mirroring, EMA smoothing, and full mouse/trackpad fallback.
- **20 Interactive Hardware & Networking Components** across 3 tray categories:
  - **Electronics (9)**: `9V Battery`, `Solar Panel`, `Arduino Uno`, `Raspberry Pi`, `AND Gate`, `OR Gate`, `NOT Gate`, `XOR Gate`, `NPN Transistor`
  - **Components (7)**: `Push Button`, `PIR Motion Sensor`, `Temp Sensor`, `Resistor (220Ω)`, `LED Bulb`, `DC Motor / Fan`, `Piezo Buzzer`
  - **Networking (4)**: `Wi-Fi Router`, `Network Switch`, `Desktop PC`, `Cloud Server`
- **Real-Time Simulation & Failure Physics**:
  - Live current-flow particles, rotating fan blades, glowing LEDs, Web Audio buzzer/snap/zap synthesis, and Ethernet packet animations.
  - Gradual fault stress & failure states: unresisted LED short circuits, direct battery overload, overvoltage motor burnout, and network broadcast storms (with one-click **Cut fault wires**).
- **14 Built-In Presets + Guided Missions**: Working demos (Smart Fan, Protected LED, Mini Office LAN, Motion Alarm, Solar Fan, Pi IoT Station, AND Lock, Transistor Switch) and failure demos.
- **Iron Man 3D Hologram Inspector**:
  - **Two-hand pinch-out** over any component (or double-click / press `H`) to expand it into a full-screen, physically-lit **Three.js 3D model** with `360°` rotation, pitch tilt, roll, continuous `0.5x–2.6x` zoom, **X-Ray Mode** internal cutaway, and camera-projected callout labels.

## Controls

| Action | Hand Gesture | Mouse / Keyboard |
| :--- | :--- | :--- |
| **Aim cursor** | Open hand | Move mouse |
| **Grab, drag & wire** | Close fist, drag & release | Click, drag & release |
| **Scroll tray** | Hover `▲` / `▼` zones | Scroll wheel over tray |
| **Open 3D Hologram** | Two-hand pinch over component & spread | Double-click component or press `H` |
| **Rotate / Zoom Hologram** | Drag (`1` hand) or pinch/twist (`2` hands) | Drag (`Shift+drag` rolls), scroll wheel, `+`/`-`, `R` reset |
| **Close Hologram** | Two-hand pinch in past min zoom | `Escape`, `H`, or **Close Hologram [X]** |

## Getting Started

```bash
npm install
npm run dev
```

To build for production:

```bash
npm run build
npm run preview
```

## Project Structure

```text
ar-circuit-lab/
├── index.html                  # Viewport, HUD controls, loading overlay
├── package.json                # Dependencies: vite, three, @mediapipe/tasks-vision
├── public/
│   ├── mediapipe/              # Local offline WASM + hand_landmarker.task
│   └── holograms/              # Local studio component assets
└── src/
    ├── main.js                 # App bootstrap, gesture loop, hologram controls
    ├── state.js                # Central state, nodes, wires, camera, hologram state
    ├── style.css               # High-contrast dark-mode HUD styling
    ├── config/
    │   ├── components.js       # 20 component definitions, pins, 3 categories, 14 presets
    │   └── hologramData.js     # Hologram specs, explanations, and callouts
    ├── core/
    │   ├── handTracker.js      # MediaPipe 1-hand & 2-hand tracking + mouse fallback
    │   ├── simulation.js       # Circuit & network graph solver + fault detection
    │   └── audio.js            # Web Audio API synth (snap, buzzer, zap, holo cues)
    └── ui/
        ├── renderer.js         # 2D Canvas grid/AR video, components, Bezier wires
        ├── tray.js             # Categorized hover-scroll component tray
        ├── guide.js            # Guided missions controller
        ├── hologram.js         # Stark HUD overlay & 2-hand reticle
        ├── hologram3dEngine.js # Three.js WebGL PBR renderer & X-Ray shader toggle
        └── hologram3dModels.js # Procedural 3D models for all 20 components
```

## License

[MIT](LICENSE)
