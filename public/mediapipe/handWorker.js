/* Classic Web Worker running MediaPipe HandLandmarker 100% offline off the UI thread */
self.module = { exports: {} };
self.exports = self.module.exports;

importScripts('/mediapipe/vision_bundle.cjs');

const { FilesetResolver, HandLandmarker } = self.module.exports;

let landmarker = null;
let ready = false;

self.onmessage = async (event) => {
  const msg = event.data;
  if (!msg) return;

  if (msg.type === 'init') {
    try {
      const cfg = msg.config || {};
      const vision = await FilesetResolver.forVisionTasks(cfg.wasmRoot || '/mediapipe/wasm');
      try {
        landmarker = await HandLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: cfg.modelAssetPath || '/mediapipe/models/hand_landmarker.task',
            delegate: 'CPU',
          },
          runningMode: 'VIDEO',
          numHands: cfg.numHands || 2,
          minHandDetectionConfidence: cfg.minHandDetectionConfidence ?? 0.5,
          minHandPresenceConfidence: cfg.minHandPresenceConfidence ?? 0.45,
          minTrackingConfidence: cfg.minTrackingConfidence ?? 0.42,
        });
      } catch (cpuErr) {
        landmarker = await HandLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: cfg.modelAssetPath || '/mediapipe/models/hand_landmarker.task',
          },
          runningMode: 'VIDEO',
          numHands: cfg.numHands || 2,
          minHandDetectionConfidence: cfg.minHandDetectionConfidence ?? 0.5,
          minHandPresenceConfidence: cfg.minHandPresenceConfidence ?? 0.45,
          minTrackingConfidence: cfg.minTrackingConfidence ?? 0.42,
        });
      }
      ready = true;
      self.postMessage({ type: 'ready' });
    } catch (err) {
      self.postMessage({ type: 'error', message: err?.message || String(err) });
    }
    return;
  }

  if (msg.type === 'frame') {
    const { bitmap, timestampMs } = msg;
    if (!ready || !landmarker || !bitmap) {
      if (bitmap && typeof bitmap.close === 'function') bitmap.close();
      return;
    }
    try {
      const result = landmarker.detectForVideo(bitmap, timestampMs);
      self.postMessage({
        type: 'result',
        landmarks: result?.landmarks || [],
        timestampMs,
      });
    } catch (err) {
      self.postMessage({ type: 'result', landmarks: [], timestampMs });
    } finally {
      if (typeof bitmap.close === 'function') bitmap.close();
    }
  }
};
