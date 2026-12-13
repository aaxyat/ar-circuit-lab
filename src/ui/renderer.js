import { drawTwoHandReticle, renderHologramOverlay } from './hologram.js';
import { drawComponents, drawInspectButton, drawParticles } from './render/components.js';
import { drawBackground, drawEmptyPrompt, drawTrashZone } from './render/environment.js';
import { drawJarvisBiometricOverlay } from './render/jarvisOverlay.js';
import { drawCursor, drawOperatorLockOverlay } from './render/overlays.js';
import {
  drawActiveWirePreview,
  drawWireSpliceIndicator,
  drawWires,
  evalCubicBezier,
  getWireArchDir,
  getWireCurvePoints,
} from './render/wires.js';
import { drawTray } from './tray.js';

export { getWireArchDir, getWireCurvePoints, evalCubicBezier };

export function renderScene(ctx, state, videoEl, time) {
  const { width, height } = state;

  // Once hologram expands past 35%, skip occluded grid/components/tray draws
  if (state.hologram.active && state.hologram.progress >= 0.35) {
    ctx.clearRect(0, 0, width, height);
    renderHologramOverlay(ctx, state, time);
    drawCursor(ctx, state);
    drawOperatorLockOverlay(ctx, state, time);
    drawJarvisBiometricOverlay(ctx, state, time);
    return;
  }

  drawBackground(ctx, state, videoEl);

  if (state.nodes.length === 0) {
    drawEmptyPrompt(ctx, state);
  }

  drawTrashZone(ctx, state);

  // World-space circuit & network layer (zoom & pan)
  ctx.save();
  ctx.translate(state.camera.panX, state.camera.panY);
  ctx.scale(state.camera.zoom, state.camera.zoom);

  drawWires(ctx, state, time);

  if (state.hands.some((h) => h.interaction.mode === 'pull-wire' && h.interaction.wireStart)) {
    drawActiveWirePreview(ctx, state, time);
  }

  drawComponents(ctx, state, time);
  drawParticles(ctx, state);
  ctx.restore();

  drawWireSpliceIndicator(ctx, state, time);
  drawInspectButton(ctx, state);
  drawTray(ctx, state, time);
  drawTwoHandReticle(ctx, state, time);
  renderHologramOverlay(ctx, state, time);
  drawCursor(ctx, state);
  drawOperatorLockOverlay(ctx, state, time);
  drawJarvisBiometricOverlay(ctx, state, time);
}
