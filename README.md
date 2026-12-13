# AR Circuit & Network Lab

*Gesture-Controlled Circuit Builder* — an exhibition-grade, **100% offline** **AR Hand-Tracking Hardware & Network Simulator** built with **Vite**, **Vanilla ES Modules**, **HTML5 Canvas**, **MediaPipe HandLandmarker** (off-thread Web Worker), **Three.js** PBR 3D models, and the **Web Audio API**.

## Screenshots

### Workbench, 3-Category Tray & Floating `⤢ 3D` Inspect Button
![Workbench Overview](docs/screenshots/workbench-overview.png)

### Iron Man 3D Hologram Inspector (Three.js PBR Model & 3D-Projected Callouts)
![3D Hologram Solid Mode](docs/screenshots/hologram-3d-solid.png)

### 3D Hologram X-Ray Cutaway Mode
![3D Hologram X-Ray Mode](docs/screenshots/hologram-3d-xray.png)

### System & Quality Settings Panel (High-End / Low-End Profiles)
![System and Quality Settings Panel](docs/screenshots/settings-panel.png)

### Gradual Fault Physics, Sparks/Smoke & One-Click Cut Fault Wires
![Circuit Overload Simulation](docs/screenshots/circuit-overload.png)

## Features

- **100% Offline Hand Tracking & Mirror AR**:
  - Runs MediaPipe WASM and `hand_landmarker.task` off the main UI thread inside a dedicated classic Web Worker (`public/mediapipe/handWorker.js` + `vision_bundle.cjs`).
  - Zero-copy 4-layer GPU compositor (`#webcam` → `#holo-backdrop` → `#holo-3d-canvas` → transparent `#lab-canvas`) with cached tray thumbnails, seamless mouse/trackpad fallback, and a top-bar **Gestures on/off** toggle.
- **System & Quality Settings Panel**:
  - Switch live between **High-End** (`2.0×` Retina canvas & 3D DPR, `1080p` AR feed, `30 Hz` `480p` tracking, luminous glows & LED bloom, frosted glass HUD, hologram scanlines) and **Low-End** (`1.0×` DPR, `720p` native video, `20 Hz` `256p` worker tracking, zero blur/glow for smooth 60 FPS on integrated laptop GPUs), or customize individual toggles and sliders (auto-detected as **Custom** and saved in `localStorage`).
- **20 Interactive Hardware & Networking Components** across 3 categories:
  - **Electronics (9)**: `9V Battery`, `Solar Panel`, `Arduino Uno`, `Raspberry Pi`, `AND Gate`, `OR Gate`, `NOT Gate`, `XOR Gate`, `NPN Transistor`
  - **Components (7)**: `Push Button`, `PIR Motion Sensor`, `Temp Sensor`, `Resistor (220Ω)`, `LED Bulb`, `DC Motor / Fan`, `Piezo Buzzer`
  - **Networking (4)**: `Wi-Fi Router`, `Network Switch`, `Desktop PC`, `Cloud Server`
- **Real-Time Simulation & Gradual Failure Physics**:
  - Closed-loop current flow direction arrows/beads, Ethernet-only domain isolation, sensor-triggered logic, rotating fan blades, glowing LEDs, live `LINK UP` bidirectional Ethernet packets, and outward-arched short jumpers.
  - Gradual thermal stress & failure escalation (`0% → 100%`) with sparks, rising smoke, synthesized zap/storm alerts, and a one-click **Cut fault wires** rescue button.
- **14 Built-In Presets + 5 Guided Missions**:
  - **8 working demos** (Smart Fan, Protected LED, Mini Office LAN, Motion-Triggered Alarm, Solar-Powered Fan, Smart Pi IoT Station, Two-Key AND Lock, Transistor Fan Switch) and **6 failure demos** (Blown LED, Battery Short Overload, Network Broadcast Storm, Reverse Polarity LED, 18V Motor Overvoltage, Dual-Link LAN Loop).
  - Step-by-step **Guided Challenges** card that detects completion in real time.
- **Iron Man 3D Hologram Inspector**:
  - Procedural Three.js PBR 3D models for all 20 components with **X-Ray Mode** internal cutaways, camera-projected 3D callout cards, live `LIVE / ACTIVE` / `FAULT STRESS` lighting, and animated 3D cooling fans/blades.
  - Open with a **two-hand pinched or open-hand spread**, by tapping the floating **`⤢ 3D`** hover button, double-clicking a part, or pressing `H`.
  - **Flick-to-spin physics**: drag-flick or swipe an **open hand across the stage** (`air-flick`) to send the 3D hologram into a smooth flywheel spin with cyan angular velocity streaks and synthesized Web Audio whoosh cues.
  - **Jitter-free two-hand zoom, twist & collapse**: pinch with both hands to zoom (`0.5x–2.6x`) and roll/pan, and bring both hands together (pinched at low zoom or wide open hands) with an amber `CLOSING %` caliper to collapse back to the workbench.

## Controls

| Action | Hand Gesture | Mouse / Keyboard |
| :--- | :--- | :--- |
| **Aim cursor** | Open hand | Move mouse |
| **Grab, drag & wire** | Close fist, drag & release onto glowing pin | Click, drag & release |
| **Delete wire / component** | Grab wire midpoint or drag part to bottom-left Trash | Click/right-click wire or drag to Trash |
| **Scroll component tray** | Hover `▲` / `▼` auto-scroll bars | Scroll wheel over tray |
| **Open 3D Hologram** | Spread 2 hands (pinched or open) over part, or tap **`⤢ 3D`** | Click **`⤢ 3D`**, double-click part, or press `H` |
| **Spin / Air-flick Hologram** | Grab & flick (`1` hand), or swipe open hand across stage | Drag-flick (`Shift+drag` rolls), Arrow keys |
| **Zoom & Twist Hologram** | Pinch both hands: spread/closer to zoom, tilt to roll | Scroll wheel, `+` / `-`, HUD `−` / `+` buttons, `R` reset |
| **Toggle X-Ray Cutaway** | Grab top-right **X-Ray** button | Click **X-Ray** / **3D Solid** |
| **Close Hologram** | Bring 2 hands together (pinch in at low zoom or wide open hands) | `Escape`, `H`, or **Close Hologram [X]** |

## Getting Started

```bash
npm install
npm run dev
```

To build and preview the production bundle:

```bash
npm run build
npm run preview
```

## Project Structure

```text
ar-circuit-lab/
├── index.html                        # Viewport, 4-layer compositor stack, HUD & settings drawer
├── package.json                      # Dependencies: vite, three, @mediapipe/tasks-vision
├── public/
│   ├── mediapipe/
│   │   ├── handWorker.js             # Classic Web Worker running offline HandLandmarker
│   │   ├── vision_bundle.cjs         # Local MediaPipe Tasks Vision worker bundle
│   │   ├── wasm/                     # Local offline MediaPipe WASM binaries
│   │   └── models/                   # Local hand_landmarker.task model
│   └── holograms/                    # Legacy static hologram assets
└── src/
    ├── main.js                       # App bootstrap, 60 FPS loop, flick & gesture orchestration
    ├── state.js                      # Central state, nodes, wires, settings, two-hand & hologram state
    ├── style.css                     # Projector dark-mode HUD, settings panel & optional frosted glass
    ├── config/
    │   ├── components.js             # 20 component definitions, pins, 3 categories, 14 presets
    │   ├── hologramData.js           # Hologram specs, engineering notes & 3D callouts
    │   └── settings.js               # High-End / Low-End profiles & localStorage persistence
    ├── core/
    │   ├── handTracker.js            # Worker-backed MediaPipe tracker, 2-hand pinch/spread & mouse fallback
    │   ├── simulation.js             # Circuit & network graph solver + gradual fault detection
    │   └── audio.js                  # Procedural Web Audio synth (snap, buzzer, zap, holo flick/servo)
    └── ui/
        ├── renderer.js               # Transparent 2D Canvas grid, components, Bezier wires & 3D pill
        ├── tray.js                   # 3-category component tray with cached thumbnails & hover scroll
        ├── guide.js                  # 5 guided challenges controller
        ├── settingsPanel.js          # System & Quality drawer UI controller
        ├── hologram.js               # Stark HUD overlay, flick velocity sampling, spin streaks & caliper
        ├── hologram3dEngine.js       # Three.js WebGL PBR renderer & X-Ray shader toggle
        └── hologram3dModels.js       # Procedural 3D models for all 20 components
```

## License

[MIT](LICENSE)
