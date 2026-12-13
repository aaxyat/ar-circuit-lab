/* Classic Web Worker running MediaPipe FaceLandmarker + PoseLandmarker Heavy + ImageSegmenter + ArcFace R50 (100% offline) */
self.module = { exports: {} };
self.exports = self.module.exports;

importScripts('/mediapipe/vision_bundle.js');
const { FilesetResolver, FaceLandmarker, PoseLandmarker, ImageSegmenter } = self.module.exports;

let ortRuntime = null;
try {
  self.module = { exports: {} };
  self.exports = self.module.exports;
  importScripts('/ort/ort.all.min.js');
  ortRuntime = self.ort || self.module.exports;
  if (ortRuntime && ortRuntime.env && ortRuntime.env.wasm) {
    ortRuntime.env.wasm.wasmPaths = '/ort/';
    ortRuntime.env.wasm.numThreads = 1;
  }
} catch (err) {
  console.warn('onnxruntime-web failed to load in subjectWorker:', err);
}

let faceLandmarker = null;
let poseLandmarker = null;
let imageSegmenter = null;
let arcfaceSession = null;
let arcfaceProvider = '';
let arcfaceModelPathCached = '';
let arcfaceFallbackTried = false;
let cachedFaceEmbeddings = [];
const EMBEDDING_CACHE_MAX_AGE_MS = 1400;
let ready = false;
let offscreen = null;
let offCtx = null;

// Standard InsightFace ArcFace 112x112 5-point reference template (LeftEye, RightEye, Nose, LeftMouth, RightMouth in image coords)
const ARCFACE_DST = [
  [38.2946, 51.6963],
  [73.5318, 51.5014],
  [56.0252, 71.7366],
  [41.5493, 92.3655],
  [70.7299, 92.2041],
];

// Canonical MediaPipe FaceMesh contour index strips for J.A.R.V.I.S. 3D wireframe hologram
const MESH_STRIPS = [
  [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109, 10],
  [33, 160, 158, 133, 153, 144, 33],
  [362, 385, 387, 263, 373, 380, 362],
  [70, 63, 105, 66, 107],
  [336, 296, 334, 293, 300],
  [168, 6, 197, 195, 5, 4, 1, 19, 94],
  [61, 40, 37, 0, 267, 270, 291, 321, 314, 17, 84, 91, 61],
  [127, 50, 1, 280, 356],
  [234, 205, 1, 425, 454],
];

function ensureAlignCanvas() {
  if (!offscreen && typeof OffscreenCanvas !== 'undefined') {
    offscreen = new OffscreenCanvas(112, 112);
    offCtx = offscreen.getContext('2d', { willReadFrequently: true });
  }
  return offCtx;
}

function l2Normalize(arr) {
  let sumSq = 0;
  for (let i = 0; i < arr.length; i++) sumSq += arr[i] * arr[i];
  const inv = 1 / Math.max(1e-6, Math.sqrt(sumSq));
  const out = new Float32Array(arr.length);
  for (let i = 0; i < arr.length; i++) out[i] = arr[i] * inv;
  return out;
}

function solveSimilarity2D(srcPts, dstPts) {
  const n = srcPts.length;
  let mx = 0, my = 0, mu = 0, mv = 0;
  for (let i = 0; i < n; i++) {
    mx += srcPts[i][0];
    my += srcPts[i][1];
    mu += dstPts[i][0];
    mv += dstPts[i][1];
  }
  mx /= n;
  my /= n;
  mu /= n;
  mv /= n;

  let denom = 0, aNum = 0, bNum = 0;
  for (let i = 0; i < n; i++) {
    const dx = srcPts[i][0] - mx;
    const dy = srcPts[i][1] - my;
    const du = dstPts[i][0] - mu;
    const dv = dstPts[i][1] - mv;
    denom += dx * dx + dy * dy;
    aNum += dx * du + dy * dv;
    bNum += dx * dv - dy * du;
  }
  if (denom < 1e-6) return null;
  const a = aNum / denom;
  const b = bNum / denom;
  const tx = mu - (a * mx - b * my);
  const ty = mv - (b * mx + a * my);
  return { a, b, tx, ty };
}

function extract5Keypoints(lm) {
  let lx = (lm[33].x + lm[133].x) * 0.5;
  let ly = (lm[33].y + lm[133].y) * 0.5;
  let rx = (lm[362].x + lm[263].x) * 0.5;
  let ry = (lm[362].y + lm[263].y) * 0.5;
  const nx = lm[1].x;
  const ny = lm[1].y;
  let mlx = lm[61].x;
  let mly = lm[61].y;
  let mrx = lm[291].x;
  let mry = lm[291].y;
  if (lx > rx) {
    [lx, rx] = [rx, lx];
    [ly, ry] = [ry, ly];
    [mlx, mrx] = [mrx, mlx];
    [mly, mry] = [mry, mly];
  }
  return [
    [lx, ly],
    [rx, ry],
    [nx, ny],
    [mlx, mly],
    [mrx, mry],
  ];
}

function computeGeomSignature(lm, aspect = 16 / 9) {
  const k = extract5Keypoints(lm);
  const dist = (ax, ay, bx, by) => Math.hypot((ax - bx) * aspect, ay - by);
  const eyeDist = Math.max(1e-4, dist(k[1][0], k[1][1], k[0][0], k[0][1]));
  const midEyeX = (k[0][0] + k[1][0]) * 0.5;
  const midEyeY = (k[0][1] + k[1][1]) * 0.5;
  const d = (i, j) => dist(lm[i].x, lm[i].y, lm[j].x, lm[j].y) / eyeDist;
  const raw = new Float32Array([
    d(33, 133),
    d(362, 263),
    d(61, 291),
    d(10, 152),
    d(234, 454),
    d(93, 323),
    d(58, 288),
    d(1, 152),
    d(168, 1),
    dist(k[2][0], k[2][1], midEyeX, midEyeY) / eyeDist,
    dist(k[3][0], k[3][1], k[0][0], k[0][1]) / eyeDist,
    dist(k[4][0], k[4][1], k[1][0], k[1][1]) / eyeDist,
    d(70, 300),
    d(127, 356),
    d(172, 397),
  ]);
  return l2Normalize(raw);
}

function allFinite(arr) {
  if (!arr || arr.length < 128) return false;
  for (let i = 0; i < arr.length; i++) {
    if (!Number.isFinite(arr[i])) return false;
  }
  return true;
}

async function runArcfaceTensor(tensorData) {
  const inputName = arcfaceSession.inputNames[0];
  const outputName = arcfaceSession.outputNames[0];
  const inputTensor = new ortRuntime.Tensor('float32', tensorData, [1, 3, 112, 112]);
  const out = await arcfaceSession.run({ [inputName]: inputTensor });
  const rawVec = out[outputName]?.data;
  if (!allFinite(rawVec)) {
    throw new Error('Non-finite ArcFace output');
  }
  return l2Normalize(rawVec);
}

async function computeArcfaceEmbedding(bitmap, lm) {
  if (!arcfaceSession || !ortRuntime) return null;
  const ctx = ensureAlignCanvas();
  if (!ctx) return null;

  const w = bitmap.width || 480;
  const h = bitmap.height || 270;
  const k = extract5Keypoints(lm);
  const srcPx = k.map(([px, py]) => [px * w, py * h]);
  const xform = solveSimilarity2D(srcPx, ARCFACE_DST);
  if (!xform) return null;

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, 112, 112);
  ctx.setTransform(xform.a, xform.b, -xform.b, xform.a, xform.tx, xform.ty);
  ctx.drawImage(bitmap, 0, 0);

  const imgData = ctx.getImageData(0, 0, 112, 112).data;
  const planeSize = 112 * 112;
  const tensorData = new Float32Array(3 * planeSize);
  const norm = 1 / 127.5;

  for (let i = 0; i < planeSize; i++) {
    const p = i * 4;
    tensorData[i] = (imgData[p] - 127.5) * norm;
    tensorData[planeSize + i] = (imgData[p + 1] - 127.5) * norm;
    tensorData[planeSize * 2 + i] = (imgData[p + 2] - 127.5) * norm;
  }

  try {
    return await runArcfaceTensor(tensorData);
  } catch (err) {
    if (arcfaceProvider === 'WebGPU' && !arcfaceFallbackTried && arcfaceModelPathCached) {
      arcfaceFallbackTried = true;
      try {
        console.warn('ArcFace WebGPU inference error, switching to WASM:', err);
        arcfaceSession = await ortRuntime.InferenceSession.create(arcfaceModelPathCached, {
          executionProviders: ['wasm'],
        });
        arcfaceProvider = 'WASM';
        self.postMessage({ type: 'arcfaceReady', provider: 'WASM' });
        return await runArcfaceTensor(tensorData);
      } catch {
        return null;
      }
    }
    return null;
  }
}

function summarizeFace(lm, matrixObj, embedding, aspect = 16 / 9) {
  let minX = 1, minY = 1, maxX = 0, maxY = 0;
  for (let i = 0; i < lm.length; i++) {
    const pt = lm[i];
    if (pt.x < minX) minX = pt.x;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.y < minY) minY = pt.y;
    if (pt.y > maxY) maxY = pt.y;
  }
  const meshStrips = MESH_STRIPS.map((indices) => {
    const flat = new Float32Array(indices.length * 2);
    for (let i = 0; i < indices.length; i++) {
      const p = lm[indices[i]] || lm[0];
      flat[i * 2] = p.x;
      flat[i * 2 + 1] = p.y;
    }
    return flat;
  });

  return {
    bbox: { minX, minY, maxX, maxY, cx: (minX + maxX) * 0.5, cy: (minY + maxY) * 0.5 },
    keypoints5: extract5Keypoints(lm),
    meshStrips,
    matrix: matrixObj?.data ? Array.from(matrixObj.data) : null,
    geomSig: computeGeomSignature(lm, aspect),
    embedding: embedding || null,
  };
}

function summarizePose(lm) {
  if (!lm || lm.length < 25) return null;
  const pick = (idx) => {
    const p = lm[idx];
    return p ? { x: p.x, y: p.y, v: p.visibility ?? 1 } : null;
  };
  return {
    nose: pick(0),
    leftShoulder: pick(11),
    rightShoulder: pick(12),
    leftElbow: pick(13),
    rightElbow: pick(14),
    leftWrist: pick(15),
    rightWrist: pick(16),
    leftHip: pick(23),
    rightHip: pick(24),
  };
}

function downsampleSegMask(segRes, targetW = 160, targetH = 90) {
  if (!segRes) return null;
  const confMasks = segRes.confidenceMasks;
  if (Array.isArray(confMasks) && confMasks.length > 0 && confMasks[0]) {
    const bgMask = confMasks[0];
    const srcW = bgMask.width || 256;
    const srcH = bgMask.height || 256;
    const raw = typeof bgMask.getAsFloat32Array === 'function' ? bgMask.getAsFloat32Array() : null;
    if (raw && raw.length > 0) {
      const out = new Uint8Array(targetW * targetH);
      for (let y = 0; y < targetH; y++) {
        const sy = Math.min(srcH - 1, Math.floor((y / targetH) * srcH));
        const rowOff = sy * srcW;
        const dstOff = y * targetW;
        for (let x = 0; x < targetW; x++) {
          const sx = Math.min(srcW - 1, Math.floor((x / targetW) * srcW));
          const fg = Math.max(0, Math.min(1, 1 - raw[rowOff + sx]));
          // Smoothstep around [0.15, 0.72] for anti-aliased silhouettes and fingertips
          const t = Math.max(0, Math.min(1, (fg - 0.15) / 0.57));
          const smooth = t * t * (3 - 2 * t);
          out[dstOff + x] = Math.round(smooth * 255);
        }
      }
      for (const m of confMasks) {
        if (m && typeof m.close === 'function') m.close();
      }
      if (segRes.categoryMask && typeof segRes.categoryMask.close === 'function') {
        segRes.categoryMask.close();
      }
      return { data: out, w: targetW, h: targetH };
    }
    for (const m of confMasks) {
      if (m && typeof m.close === 'function') m.close();
    }
  }

  const maskObj = segRes.categoryMask;
  if (!maskObj) return null;
  const srcW = maskObj.width || 256;
  const srcH = maskObj.height || 256;
  let raw = null;
  if (typeof maskObj.getAsUint8Array === 'function') {
    raw = maskObj.getAsUint8Array();
  } else if (typeof maskObj.getAsFloat32Array === 'function') {
    raw = maskObj.getAsFloat32Array();
  }
  if (!raw || raw.length === 0) {
    if (typeof maskObj.close === 'function') maskObj.close();
    return null;
  }

  const out = new Uint8Array(targetW * targetH);
  for (let y = 0; y < targetH; y++) {
    const sy = Math.min(srcH - 1, Math.floor((y / targetH) * srcH));
    const rowOff = sy * srcW;
    const dstOff = y * targetW;
    for (let x = 0; x < targetW; x++) {
      const sx = Math.min(srcW - 1, Math.floor((x / targetW) * srcW));
      // Selfie multiclass: class 0 = background; 1..5 = hair, body-skin, face-skin, clothes, others
      out[dstOff + x] = raw[rowOff + sx] > 0 ? 255 : 0;
    }
  }
  if (typeof maskObj.close === 'function') maskObj.close();
  return { data: out, w: targetW, h: targetH };
}

async function initArcface(modelPath) {
  if (!ortRuntime || !ortRuntime.InferenceSession) return;
  arcfaceModelPathCached = modelPath;
  try {
    try {
      arcfaceSession = await ortRuntime.InferenceSession.create(modelPath, {
        executionProviders: ['webgpu', 'wasm'],
      });
      arcfaceProvider = 'WebGPU';
    } catch {
      arcfaceSession = await ortRuntime.InferenceSession.create(modelPath, {
        executionProviders: ['wasm'],
      });
      arcfaceProvider = 'WASM';
    }
    self.postMessage({ type: 'arcfaceReady', provider: arcfaceProvider });
  } catch (err) {
    console.warn('ArcFace R50 failed to initialize (falling back to geometric face ID):', err);
    self.postMessage({ type: 'arcfaceError', message: err?.message || String(err) });
  }
}

self.onmessage = async (event) => {
  const msg = event.data;
  if (!msg) return;

  if (msg.type === 'init') {
    const cfg = msg.config || {};
    try {
      const vision = await FilesetResolver.forVisionTasks(cfg.wasmRoot || '/mediapipe/wasm');

      const createWithFallback = async (TaskCls, options) => {
        try {
          return await TaskCls.createFromOptions(vision, {
            ...options,
            baseOptions: { ...options.baseOptions, delegate: 'GPU' },
          });
        } catch {
          return await TaskCls.createFromOptions(vision, {
            ...options,
            baseOptions: { ...options.baseOptions, delegate: 'CPU' },
          });
        }
      };

      const createSegmenter = async (c) => {
        const segModel = c.segModelPath || '/mediapipe/models/selfie_multiclass_256x256.tflite';
        try {
          return await createWithFallback(ImageSegmenter, {
            baseOptions: { modelAssetPath: segModel },
            runningMode: 'VIDEO',
            outputCategoryMask: false,
            outputConfidenceMasks: true,
          });
        } catch {
          return await createWithFallback(ImageSegmenter, {
            baseOptions: { modelAssetPath: segModel },
            runningMode: 'VIDEO',
            outputCategoryMask: true,
            outputConfidenceMasks: false,
          });
        }
      };

      const [faceRes, poseRes, segRes] = await Promise.allSettled([
        createWithFallback(FaceLandmarker, {
          baseOptions: { modelAssetPath: cfg.faceModelPath || '/mediapipe/models/face_landmarker.task' },
          runningMode: 'VIDEO',
          numFaces: cfg.numFaces || 4,
          outputFacialTransformationMatrixes: true,
          minFaceDetectionConfidence: 0.45,
          minFacePresenceConfidence: 0.45,
          minTrackingConfidence: 0.45,
        }),
        createWithFallback(PoseLandmarker, {
          baseOptions: { modelAssetPath: cfg.poseModelPath || '/mediapipe/models/pose_landmarker_heavy.task' },
          runningMode: 'VIDEO',
          numPoses: cfg.numPoses || 4,
          minPoseDetectionConfidence: 0.45,
          minPosePresenceConfidence: 0.45,
          minTrackingConfidence: 0.45,
        }),
        createSegmenter(cfg),
      ]);

      faceLandmarker = faceRes.status === 'fulfilled' ? faceRes.value : null;
      poseLandmarker = poseRes.status === 'fulfilled' ? poseRes.value : null;
      imageSegmenter = segRes.status === 'fulfilled' ? segRes.value : null;

      ready = Boolean(faceLandmarker || poseLandmarker);
      self.postMessage({
        type: 'ready',
        capabilities: {
          face: Boolean(faceLandmarker),
          pose: Boolean(poseLandmarker),
          segmenter: Boolean(imageSegmenter),
          arcface: false,
        },
      });

      initArcface(cfg.arcfaceModelPath || '/mediapipe/models/w600k_r50.onnx');
    } catch (err) {
      self.postMessage({ type: 'error', message: err?.message || String(err) });
    }
    return;
  }

  if (msg.type === 'frame') {
    const { bitmap, timestampMs, runFace, runPose, runArcface, runSegmenter } = msg;
    if (!ready || !bitmap) {
      if (bitmap && typeof bitmap.close === 'function') bitmap.close();
      return;
    }

    try {
      const payload = {
        type: 'result',
        timestampMs,
        faces: null,
        poses: null,
        segMask: null,
      };
      const transfer = [];

      if (runFace && faceLandmarker) {
        try {
          const res = faceLandmarker.detectForVideo(bitmap, timestampMs);
          const lms = res?.faceLandmarks || [];
          const mats = res?.facialTransformationMatrixes || [];
          const faces = [];
          const aspect = (bitmap.width || 480) / Math.max(1, bitmap.height || 270);
          cachedFaceEmbeddings = cachedFaceEmbeddings.filter(
            (c) => timestampMs - c.atMs <= EMBEDDING_CACHE_MAX_AGE_MS
          );

          for (let i = 0; i < lms.length; i++) {
            let emb = null;
            if (runArcface && arcfaceSession) {
              try {
                emb = await computeArcfaceEmbedding(bitmap, lms[i]);
              } catch {
                emb = null;
              }
            }
            const summary = summarizeFace(lms[i], mats[i], emb, aspect);
            if (summary.embedding) {
              const existingIdx = cachedFaceEmbeddings.findIndex(
                (c) => Math.hypot(c.cx - summary.bbox.cx, c.cy - summary.bbox.cy) < 0.18
              );
              const cachedCopy = new Float32Array(summary.embedding);
              const rec = { cx: summary.bbox.cx, cy: summary.bbox.cy, embedding: cachedCopy, atMs: timestampMs };
              if (existingIdx >= 0) cachedFaceEmbeddings[existingIdx] = rec;
              else cachedFaceEmbeddings.push(rec);
            } else {
              let bestCache = null;
              let bestDist = 0.14;
              for (const c of cachedFaceEmbeddings) {
                const d = Math.hypot(c.cx - summary.bbox.cx, c.cy - summary.bbox.cy);
                if (d < bestDist) {
                  bestDist = d;
                  bestCache = c;
                }
              }
              if (bestCache) {
                summary.embedding = new Float32Array(bestCache.embedding);
              }
            }
            if (summary.embedding) transfer.push(summary.embedding.buffer);
            if (summary.geomSig) transfer.push(summary.geomSig.buffer);
            for (const strip of summary.meshStrips) transfer.push(strip.buffer);
            faces.push(summary);
          }
          payload.faces = faces;
        } catch (faceErr) {
          payload.faces = null;
        }
      }

      if (runPose && poseLandmarker) {
        try {
          const res = poseLandmarker.detectForVideo(bitmap, timestampMs);
          payload.poses = (res?.landmarks || []).map(summarizePose).filter(Boolean);
        } catch {
          payload.poses = null;
        }
      }

      if (runSegmenter && imageSegmenter) {
        try {
          const segRes = imageSegmenter.segmentForVideo(bitmap, timestampMs);
          const compact = downsampleSegMask(segRes, 160, 90);
          if (compact) {
            payload.segMask = compact;
            transfer.push(compact.data.buffer);
          }
        } catch {
          payload.segMask = null;
        }
      }

      self.postMessage(payload, transfer);
    } catch (err) {
      self.postMessage({ type: 'result', timestampMs, faces: null, poses: null, segMask: null });
    } finally {
      if (typeof bitmap.close === 'function') bitmap.close();
    }
  }
};
