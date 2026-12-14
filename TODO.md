# Gesture Controlled Circuit Builder — Exhibition & Engineering TODO

> Living backlog and exhibition readiness tracker for **Gesture Controlled Circuit Builder**, presented by the students of **Madan Bhandari School of Science and Technology (SOST)**  
> **Target Demo Rig:** Apple Mac M4 (16 GB RAM) · **Mode:** 100% Offline · **Display:** Bright-Room / Low-Contrast Projector

---

## P0 — High-Impact Before Tomorrow's Exhibition

- [x] **Prevent Guide panel overlapping left-side preset components**  
  - *Observed at `1200px–1280px` width:* in presets like `1. Smart Fan Circuit`, the top-left Guided Challenge card overlaps **Temp Sensor**.  
  - *Fix:* Shift loaded preset auto-layout center rightwards when the Guide panel is visible (or auto-collapse the Guide card when loading from the top Presets dropdown).
- [x] **Fullscreen Presentation Toggle (`[F]`) & Back-Row Large-Label Mode**  
  - Add a 1-click Fullscreen (`[F]`) button in the top HUD bar and optional **Projector Large Labels** (`14px` bold component titles, `12px` pin labels, `4.5px` wire traces) for spectators standing 20+ feet back on a low-resolution projector.
- [x] **Quick Visitor Handoff Pill (`Switch Operator [L]`) Near Top Banner**  
  - Expose a compact `Switch Operator [L]` pill right next to the J.A.R.V.I.S. banner when `OP-01` is locked, so you can pass control to an exhibition visitor in 1 click without opening Settings.
- [x] **Add Inline SVG Favicon (`index.html`)**  
  - Eliminates the harmless `/favicon.ico` 404 console noise during live demos.
- [x] **Commit Daylight Light Theme, Update `README.md` & Push to GitHub**  
  - Commit the new Daylight Projector Light Theme, document the **J.A.R.V.I.S. Face ID (Right → Left)** workflow, `scripts/download-models.sh`, and Light/Dark toggle in `README.md`, and push cleanly (`public/mediapipe/models/*.onnx` remains gitignored).

---

## P1 — Exhibition Crowd-Pleasers

- [x] **Direct Presenter Hotkeys (`1`–`6`)**  
  - Instant keyboard shortcuts to jump between showcase presets (`Smart Fan`, `Protected LED`, `Mini Office LAN`, `Blown LED Fault`, `Battery Short`, `Broadcast Storm`) during talks without opening dropdown menus.
- [x] **Screen-Edge Fault Vignette Flash**  
  - Pulse a subtle high-visibility crimson border around the workspace during **Short Circuit**, **Overload**, or **Broadcast Storm** so spectators notice failures immediately in bright daylight rooms.
- [x] **Bright-Room AR Contrast Veil**  
  - Optional crisp translucent white sheet tint (`rgba(255, 255, 255, 0.28)`) over the live camera feed in Mirror AR + Light Mode so dark/colored wires remain effortless to read against noisy booth backgrounds.
- [x] **Collapsible Visitor Gesture Legend Card**  
  - Big visual gesture cheat-sheet (`👍 Scan Face ID`, `✊ Pinch & Drag`, `☝️☝️ Spread for 3D Hologram`) that visitors waiting in line can glance at before stepping up.

---

## P2 — Post-Exhibition Engineering Hygiene

- [ ] **Code-Split `three` Bundle (`vite.config.js` `manualChunks`)**  
  - Splits `three.core.js` into an async/vendor chunk to clear the Vite `> 500 kB` bundle warning and speed up initial page boot.
- [ ] **Formalize `npm test` Verification Suite**  
  - Convert our biometric lifecycle (`SubjectLockManager`, `extractHeadPose`, bystander rejection), simulation rule, settings, and theme checks into a repeatable test script under `tests/` wired to `package.json`.
- [ ] **Custom Circuit JSON Export / Import**  
  - Save and reload student/visitor circuit builds locally for classroom reuse.

---

## Pre-Flight Exhibition Checklist (Live Mac + Projector)

- [ ] **Offline Dry Run:** Turn Wi-Fi **OFF**, run `npm run preview`, and verify all 4 local models (`FaceLandmarker`, `PoseLandmarker Heavy`, `ImageSegmenter`, `ArcFace-R50 WebGPU`) initialize with zero network errors.
- [ ] **Face ID Right → Left Sweep:** Show 👍 briefly → turn head right (`» » »` → `RIGHT PROFILE LOCKED`) → sweep through center (`FRONTAL MATRIX LOCKED`) → turn left (`« « «` → `LEFT PROFILE LOCKED`) → verify shockwave finale & wrist energy tethers.
- [ ] **Bystander Shield Test:** Have someone step beside you and wave into the camera — confirm `GUEST // IGNORED` brackets on their face, crisp `IGNORED` ripple on their hand, and zero cursor hijacking.
- [ ] **Turn-Away-to-Talk Test:** Turn your head `> 32°` to address the audience — confirm amber `⏸ GESTURES PAUSED` shield holds the circuit still until you look back at the screen.
- [ ] **Projector Bright-Room Check:** Test `☀️` Daylight Light mode on **Workbench**, **Mirror AR**, **Settings**, and **3D Hologram** (`3D Solid` & `X-Ray` views) directly on the demo projector.

---

## Completed Milestones

- [x] Modularized core engine, component definitions, 3D hologram models, CSS stylesheets, and Canvas2D renderers into focused modules (`src/app/`, `src/core/tracking/`, `src/ui/render/`, `src/ui/hologram3d/`, `src/styles/`).
- [x] Built 100% offline **J.A.R.V.I.S. Face ID (Right → Left)** multi-angle biometric lock using `FaceLandmarker`, `PoseLandmarker Heavy`, `ImageSegmenter`, and `ArcFace ResNet-50` (`onnxruntime-web` WebGPU/WASM) with smooth hand/face segmentation cutouts, bystander lockout, turn-away pause, head-parallax 3D holograms, and kinetic Stark particle/reticle HUD (`e08ed20`).
- [x] Designed and verified the high-contrast **Daylight Projector Light Theme** (default `☀️` Light + `🌙` Dark Studio toggle, white-haloed wires & labels, high-visibility fault banner, bright 3D Hologram studio view, and `1200px`+ responsive top bar).
