# Gesture Controlled Circuit Builder

Presented by the students of **Madan Bhandari School of Science and Technology (SOST)** — an exhibition-grade, **100% offline** **AR Hand-Tracking Hardware & Network Simulator** built with **Vite**, **Vanilla ES Modules**, **HTML5 Canvas**, **MediaPipe Tasks Vision** (off-thread Web Workers), **ONNX Runtime Web** (WebGPU/WASM **ArcFace ResNet-50** Face ID), **Three.js** PBR 3D models, and the **Web Audio API**.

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
  - Runs MediaPipe WASM and `hand_landmarker.task` off the main UI thread inside a dedicated Web Worker (`public/mediapipe/handWorker.js` + `vision_bundle.cjs`).
  - Zero-copy 4-layer GPU compositor (`#webcam` → `#holo-backdrop` → `#holo-3d-canvas` → transparent `#lab-canvas`) with cached tray thumbnails, seamless mouse/trackpad fallback, and a top-bar **Gestures on/off** toggle.
- **J.A.R.V.I.S. Face ID (Right → Left) & Exhibition Crowd Guard**:
  - Multi-angle offline biometric lock powered by `FaceLandmarker`, `PoseLandmarker Heavy`, `ImageSegmenter`, and `ArcFace ResNet-50` (`onnxruntime-web` WebGPU/WASM in `public/mediapipe/subjectWorker.js`) — show 👍 briefly, turn right, sweep through center, then turn left to bind `OP-01` + wrists.
  - Includes **Bystander Shield** (`GUEST // IGNORED` brackets & rejected-hand ripples), **Turn Away to Pause** (`> 32°` yaw freeze when addressing an audience), **3D Hologram Head Parallax**, **AR Subject Focus Dimmer**, a 1-click **`Switch Operator [L]`** visitor handoff pill, and **Presence-Aware Auto Eco-Pause (`15s` default, `[P]` manual pause)** that throttles AI vision/rendering and suspends audio whenever no people are in view to cool your laptop and save battery.
- **Daylight Projector Light Theme & Presentation Controls**:
  - High-contrast **Daylight Light** (`☀️`) default theme engineered for bright rooms and low-contrast projectors (white-haloed wires & labels, crisp fault banners, bright 3D studio view) with an instant `☀️` / `🌙` **Dark Studio** toggle in the top bar and Settings.
  - 1-click **Fullscreen Presentation Mode (`F`)**, optional **Projector Large Labels** toggle (`14px` bold titles, `12px` pin labels, `4.5px` wire traces), **Bright-Room AR Contrast Veil** (`rgba(255, 255, 255, 0.28)` tint in Mirror AR + Light Mode), **Screen-Edge Fault Vignette Flash**, and a **Collapsible Visitor Gesture Legend Card** for booth guests.
- **System & Quality Settings Panel**:
  - Switch live between **High-End** (`2.0×` Retina canvas & 3D DPR, `1080p` AR feed, `30 Hz` `480p` tracking, luminous glows & LED bloom, frosted glass HUD, hologram scanlines, biometric Face ID) and **Low-End** (`1.0×` DPR, `720p` native video, `20 Hz` `256p` worker tracking, zero blur/glow for smooth 60 FPS on integrated laptop GPUs), or customize individual toggles and sliders (saved in `localStorage`).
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
| **Face ID / Switch Operator** | Show 👍 briefly, turn Right → Left | Click **`Switch Operator [L]`** pill or press `L` |
| **Presentation & Theme** | — | Click `⛶` or press `F` (Fullscreen); click `☀️` / `🌙` (Theme); click `⏸` or press `P` (Eco Pause) |
| **Presenter Showcase Hotkeys** | — | Press `1`–`6` (`Smart Fan`, `Protected LED`, `Mini LAN`, `Blown LED`, `Battery Short`, `Broadcast Storm`) |

## Exhibition Presenter Handbook

Printable 4-page A4 guide for booth presenters (layman-friendly analogies, 2-step pairing script, 3-minute live demo flow, internal Component Interaction Model overview, troubleshooting & judge Q&A):

- **Print-ready PDF:** [Gesture-Controlled-Circuit-Builder-Presenter-Guide.pdf](docs/Gesture-Controlled-Circuit-Builder-Presenter-Guide.pdf)
- **Interactive Print HTML:** [presenter-guide.html](docs/presenter-guide.html)

## Getting Started

```bash
npm install
bash scripts/download-models.sh
npm run dev
```

> **Note:** `scripts/download-models.sh` copies the local `onnxruntime-web` WASM/worker assets into `public/ort/` and downloads the offline vision models (including `w600k_r50.onnx`, which is gitignored because it exceeds GitHub's 100 MB file limit) into `public/mediapipe/models/`. Once downloaded, the app runs 100% offline.

To build and preview the production bundle:

```bash
npm run build
npm run preview
```

## Project Structure

```text
ar-circuit-lab/
├── index.html                        # Viewport, inline SVG favicon, 4-layer stack, HUD & settings drawer
├── package.json                      # Dependencies: vite, three, @mediapipe/tasks-vision, onnxruntime-web
├── scripts/
│   └── download-models.sh            # Downloads offline vision/ArcFace models & copies ORT WASM assets
├── public/
│   ├── mediapipe/
│   │   ├── handWorker.js             # Classic Web Worker running offline HandLandmarker
│   │   ├── subjectWorker.js          # Module Web Worker for FaceLandmarker, Pose, Segmenter & ArcFace-R50
│   │   ├── vision_bundle.cjs / .js   # Local MediaPipe Tasks Vision bundles
│   │   ├── wasm/                     # Local offline MediaPipe WASM binaries
│   │   └── models/                   # Local .task / .tflite models (+ gitignored w600k_r50.onnx)
│   ├── ort/                          # Local onnxruntime-web worker & WASM binaries
│   └── holograms/                    # Legacy static hologram assets
└── src/
    ├── main.js                       # App bootstrap, 60 FPS loop, flick & gesture orchestration
    ├── state.js                      # Central state, nodes, wires, settings, two-hand & hologram state
    ├── style.css                     # Entry stylesheet importing modular CSS layers
    ├── styles/
    │   ├── base.css                  # Light/Dark projector theme tokens, resets & canvas layers
    │   ├── hud.css                   # Top instrument bar, zoom controls & responsive breakpoints
    │   ├── overlays.css              # Guide panel, fault banner, Switch Operator pill & sleep/load overlays
    │   └── settings.css              # System & Quality drawer styles
    ├── app/
    │   ├── effects.js                # Simulation sparks, smoke, sound cues & thermal escalation
    │   ├── gestureController.js      # Hand/mouse hover, drag, wiring, splice & sensor triggers
    │   ├── hitTest.js                # Spatial hit-testing, pin snapping & inspect button layout
    │   ├── hologramController.js     # Two-hand expand/collapse, air-flick spin & parallax wiring
    │   └── hudBindings.js            # Top bar, fullscreen, theme, keyboard & Switch Operator bindings
    ├── config/
    │   ├── components.js             # Aggregated component definitions & categories
    │   ├── components/               # Modular electronics, networking, parts & Canvas2D drawing utils
    │   ├── presets.js                # 14 built-in working and failure demo circuits
    │   ├── hologramData.js           # Hologram specs, engineering notes & 3D callouts
    │   ├── settings.js               # High-End / Low-End profiles, theme & localStorage persistence
    │   └── theme.js                  # Daylight Light & Dark Studio Canvas2D palettes
    ├── core/
    │   ├── audio.js                  # Procedural Web Audio synth (snap, buzzer, zap, Face ID cues)
    │   ├── handTracker.js            # Worker-backed MediaPipe/ArcFace tracker & mouse fallback
    │   ├── simulation.js             # Circuit & network graph solver orchestrator
    │   ├── sim/                      # Circuit graph solver & Ethernet/LAN broadcast storm solver
    │   └── tracking/                 # Gesture extraction, operator lock & multi-angle subject fusion
    └── ui/
        ├── guide.js                  # 5 guided challenges controller & safe preset layout inset
        ├── renderer.js               # 2D Canvas scene composer
        ├── render/                   # Modular Canvas2D renderers (components, wires, overlays, J.A.R.V.I.S. HUD)
        ├── tray.js                   # 3-category component tray with cached thumbnails & hover scroll
        ├── settingsPanel.js          # System & Quality drawer UI controller
        ├── hologram.js               # Stark HUD overlay, flick physics & reticle
        ├── hologram/                 # Hologram physics, reticle & wireframe fallback helpers
        ├── hologram3dEngine.js       # Three.js WebGL PBR renderer & X-Ray shader toggle
        ├── hologram3dModels.js       # Procedural 3D model registry
        └── hologram3d/               # Modular 3D materials, power/compute, networking & sensor meshes
```

## License

[MIT](LICENSE)
