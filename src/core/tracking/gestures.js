/**
 * MediaPipe HandLandmarker asset configuration (100% local offline assets).
 */
export const MEDIAPIPE_CONFIG = {
  wasmRoot: '/mediapipe/wasm',
  modelAssetPath: '/mediapipe/models/hand_landmarker.task',
  faceModelPath: '/mediapipe/models/face_landmarker.task',
  poseModelPath: '/mediapipe/models/pose_landmarker_heavy.task',
  segModelPath: '/mediapipe/models/selfie_multiclass_256x256.tflite',
  arcfaceModelPath: '/mediapipe/models/w600k_r50.onnx',
  numHands: 4,
  numFaces: 4,
  numPoses: 4,
  minHandDetectionConfidence: 0.42,
  minHandPresenceConfidence: 0.40,
  minTrackingConfidence: 0.38,
};

// Active-zone overscan margins so the inner 72% x 76% of camera frame maps to 100% of screen edges
export const EDGE_MARGIN_X = 0.14;
export const EDGE_MARGIN_Y = 0.12;
export const PAIR_SIZE_RATIO = 0.55;

export function mapAxis(value, margin) {
  const mapped = (value - margin) / (1 - 2 * margin);
  return Math.max(0, Math.min(1, mapped));
}

export function classifyHandPose(lm) {
  const wrist = lm[0];
  const distToWrist = (pt) => Math.hypot(pt.x - wrist.x, pt.y - wrist.y);
  const extRatio = (tipIdx, pipIdx) =>
    distToWrist(lm[tipIdx]) / Math.max(1e-4, distToWrist(lm[pipIdx]));

  const rIndex = extRatio(8, 6);
  const rMiddle = extRatio(12, 10);
  const rRing = extRatio(16, 14);
  const rPinky = extRatio(20, 18);

  const avgExt = (rIndex + rMiddle + rRing + rPinky) * 0.25;
  const curledCount = [rIndex, rMiddle, rRing, rPinky].filter((r) => r < 1.12).length;

  const fistEngage = avgExt < 1.12 || curledCount >= 3;
  const fistRelease = avgExt > 1.24;

  const readiness = Math.max(0, Math.min(1, (1.38 - avgExt) / (1.38 - 1.12)));

  return {
    rIndex,
    rMiddle,
    rRing,
    rPinky,
    avgExt,
    curledCount,
    fistEngage,
    fistRelease,
    readiness,
  };
}

export function isHandPinchingOrGrabbing(lm, wasPinching = false) {
  const palmSize = Math.max(1e-4, Math.hypot(lm[0].x - lm[9].x, lm[0].y - lm[9].y));
  const pinchRatio = Math.hypot(lm[4].x - lm[8].x, lm[4].y - lm[8].y) / palmSize;
  const pose = classifyHandPose(lm);
  if (wasPinching) {
    return !(pinchRatio > 0.88 && pose.fistRelease);
  }
  return pinchRatio < 0.68 || pose.fistEngage || pose.curledCount >= 2;
}

export function isThumbsUp(lm) {
  if (!lm || lm.length < 21) return false;
  const palmSpan = Math.max(1e-4, Math.hypot(lm[0].x - lm[9].x, lm[0].y - lm[9].y));

  // Thumb segments must be straight and pointing predominantly upward (rejects closed & sideways fists)
  const v1x = lm[3].x - lm[2].x;
  const v1y = lm[3].y - lm[2].y;
  const v2x = lm[4].x - lm[3].x;
  const v2y = lm[4].y - lm[3].y;
  if (v1y > -palmSpan * 0.08 || v2y > -palmSpan * 0.08) return false;

  const riseY = lm[2].y - lm[4].y;
  if (riseY < palmSpan * 0.45 || riseY < Math.abs(lm[4].x - lm[2].x) * 0.95) return false;

  const dot =
    (v1x * v2x + v1y * v2y) / Math.max(1e-6, Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y));
  if (dot < 0.65) return false;

  // Thumb tip (#4) must rise well above ALL top finger knuckles (MCPs & PIPs)
  const minKnuckleY = Math.min(lm[5].y, lm[6].y, lm[9].y, lm[10].y, lm[13].y, lm[14].y);
  if (lm[4].y > minKnuckleY - palmSpan * 0.25) return false;

  // Thumb tip (#4) clearly separated from curled fingers and palm
  const distNorm = (a, b) => Math.hypot(lm[a].x - lm[b].x, lm[a].y - lm[b].y) / palmSpan;
  if (
    distNorm(4, 2) < 0.55 ||
    distNorm(4, 5) < 0.52 ||
    distNorm(4, 6) < 0.52 ||
    distNorm(4, 8) < 0.55 ||
    distNorm(4, 10) < 0.62
  ) {
    return false;
  }

  // Other four fingers curled and well below the thumb tip
  const pose = classifyHandPose(lm);
  const foldedCount = [pose.rIndex, pose.rMiddle, pose.rRing, pose.rPinky].filter(
    (r) => r < 1.18
  ).length;
  if (foldedCount < 3 || pose.avgExt >= 1.18) return false;

  return (
    lm[8].y > lm[4].y + palmSpan * 0.28 &&
    lm[12].y > lm[4].y + palmSpan * 0.28 &&
    lm[16].y > lm[4].y + palmSpan * 0.30
  );
}

export function isIndexPointing(lm, wasPointing = false) {
  if (!lm || lm.length < 21) return false;
  const pose = classifyHandPose(lm);
  const { rIndex, rMiddle, rRing, rPinky } = pose;
  const maxOther = Math.max(rMiddle, rRing, rPinky);
  const otherAvg = (rMiddle + rRing + rPinky) / 3;
  const otherCurled = [rMiddle, rRing, rPinky].filter((r) => r < 1.24).length;

  const minIndex = wasPointing ? 1.18 : 1.24;
  const maxOtherLimit = wasPointing ? 1.28 : 1.22;
  const maxOtherAvg = wasPointing ? 1.22 : 1.15;
  const minMargin = wasPointing ? 0.08 : 0.14;

  return (
    rIndex >= minIndex &&
    otherCurled >= 2 &&
    otherAvg < maxOtherAvg &&
    maxOther < maxOtherLimit &&
    rIndex >= maxOther + minMargin
  );
}

export function filterForegroundHands(hands, minPalmSpan = 0.07, pairSizeRatio = PAIR_SIZE_RATIO) {
  if (!Array.isArray(hands) || hands.length === 0) return [];
  const near = hands
    .filter((h) => h && h.palmSpan >= minPalmSpan)
    .sort((a, b) => b.palmSpan - a.palmSpan);
  if (near.length === 0) return [];
  const kept = [near[0]];
  if (near.length >= 2 && near[1].palmSpan >= near[0].palmSpan * pairSizeRatio) {
    kept.push(near[1]);
  }
  return kept;
}

export function normalizeAngleDelta(delta) {
  let d = delta;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function evaluateTwoHandPinch(prevState, handA, handB, options = {}) {
  const allowOpenSpread = Boolean(options.allowOpenSpread);
  const allowOpenCollapse = Boolean(options.allowOpenCollapse);
  const allowPinchIn = options.allowPinchIn !== false;
  const centerX = (handA.x + handB.x) * 0.5;
  const centerY = (handA.y + handB.y) * 0.5;
  const dist = Math.hypot(handB.x - handA.x, handB.y - handA.y);
  const angle = Math.atan2(handB.y - handA.y, handB.x - handA.x);

  if (handA.pinching && handB.pinching) {
    const hasSplitFlags =
      prevState?.triggeredOut !== undefined || prevState?.triggeredIn !== undefined;
    let triggeredOut = prevState?.bothPinching
      ? Boolean(hasSplitFlags ? prevState.triggeredOut : prevState.triggered)
      : false;
    let triggeredIn = prevState?.bothPinching
      ? Boolean(hasSplitFlags ? prevState.triggeredIn : false)
      : false;

    const minDistance = prevState?.bothPinching
      ? triggeredOut
        ? prevState.minDistance
        : Math.min(prevState.minDistance, dist)
      : prevState?.openSpreadActive
      ? Math.min(prevState.openStartDistance, dist)
      : dist;
    const maxDistance = prevState?.bothPinching
      ? triggeredIn
        ? prevState.maxDistance
        : Math.max(prevState.maxDistance, dist)
      : prevState?.openCollapseActive
      ? Math.max(prevState.openMaxDistance, dist)
      : dist;

    const expandDelta = dist - minDistance;
    const collapseDelta = maxDistance - dist;
    const expandProgress = Math.max(0, Math.min(1, expandDelta / 64));
    const pinchInProgress = Math.max(0, Math.min(1, collapseDelta / 130));

    let scaleRatio = 1;
    let deltaAngle = 0;
    let deltaCenterX = 0;
    let deltaCenterY = 0;

    if (prevState?.bothPinching) {
      const prevDist = prevState.distance ?? dist;
      if (prevDist > 45 && Math.abs(dist - prevDist) >= 4.0) {
        const rawScale = 1 + (dist / prevDist - 1) * 0.65;
        scaleRatio = Math.max(0.9, Math.min(1.12, rawScale));
      }
      const rawAngleDiff = normalizeAngleDelta(angle - (prevState.angle ?? angle));
      deltaAngle =
        Math.abs(rawAngleDiff) < 0.032 ? 0 : Math.max(-0.14, Math.min(0.14, rawAngleDiff * 0.75));
      deltaCenterX = Math.max(-45, Math.min(45, centerX - (prevState.centerX ?? centerX)));
      deltaCenterY = Math.max(-45, Math.min(45, centerY - (prevState.centerY ?? centerY)));
    }

    let justPinchedOut = false;
    let justPinchedIn = false;

    if (!triggeredOut) {
      if (
        expandDelta >= 64 ||
        (minDistance > 20 && dist / minDistance >= 1.28 && expandDelta >= 44)
      ) {
        justPinchedOut = true;
        triggeredOut = true;
      }
    }
    if (allowPinchIn && !triggeredIn) {
      if (
        collapseDelta >= 130 ||
        (maxDistance > 140 && dist / maxDistance <= 0.56 && collapseDelta >= 95)
      ) {
        justPinchedIn = true;
        triggeredIn = true;
      }
    }

    return {
      bothPinching: true,
      openSpreadActive: false,
      openStartDistance: minDistance,
      openCollapseActive: false,
      openMaxDistance: maxDistance,
      minDistance,
      maxDistance,
      centerX,
      centerY,
      distance: dist,
      startDistance: minDistance,
      expandDelta,
      collapseDelta,
      expandProgress,
      pinchInProgress,
      angle,
      deltaAngle,
      scaleRatio,
      deltaCenterX,
      deltaCenterY,
      triggered: triggeredOut || triggeredIn,
      triggeredOut,
      triggeredIn,
      justPinchedOut,
      justPinchedIn,
    };
  }

  let openSpreadActive = false;
  let openStartDistance = dist;
  let openCollapseActive = false;
  let openMaxDistance = dist;
  let expandDelta = 0;
  let collapseDelta = 0;
  let expandProgress = 0;
  let pinchInProgress = 0;
  let triggered = false;
  let justPinchedOut = false;
  let justPinchedIn = false;

  if (allowOpenSpread) {
    if (prevState?.openSpreadActive) {
      triggered = Boolean(prevState.triggered);
      openStartDistance = triggered
        ? prevState.openStartDistance
        : Math.min(prevState.openStartDistance, dist);
      openSpreadActive = openStartDistance <= 280;
    } else if (dist <= 280) {
      openStartDistance = dist;
      openSpreadActive = true;
    }

    if (openSpreadActive) {
      expandDelta = dist - openStartDistance;
      expandProgress = Math.max(0, Math.min(1, expandDelta / 72));
      if (!triggered && expandDelta >= 72 && openStartDistance > 15 && dist / openStartDistance >= 1.32) {
        justPinchedOut = true;
        triggered = true;
      }
    }
  } else if (allowOpenCollapse) {
    if (prevState?.openCollapseActive) {
      triggered = Boolean(prevState.triggered);
      openMaxDistance = triggered
        ? prevState.openMaxDistance
        : Math.max(prevState.openMaxDistance, dist);
      openCollapseActive = openMaxDistance >= 220;
    } else if (dist >= 220) {
      openMaxDistance = dist;
      openCollapseActive = true;
    }

    if (openCollapseActive) {
      collapseDelta = openMaxDistance - dist;
      pinchInProgress = Math.max(0, Math.min(1, collapseDelta / 95));
      if (!triggered && collapseDelta >= 95 && openMaxDistance >= 220 && dist / openMaxDistance <= 0.64) {
        justPinchedIn = true;
        triggered = true;
      }
    }
  }

  return {
    bothPinching: false,
    openSpreadActive,
    openStartDistance,
    openCollapseActive,
    openMaxDistance,
    minDistance: dist,
    maxDistance: dist,
    centerX,
    centerY,
    distance: dist,
    startDistance: dist,
    expandDelta,
    collapseDelta,
    expandProgress,
    pinchInProgress,
    angle,
    deltaAngle: 0,
    scaleRatio: 1,
    deltaCenterX: 0,
    deltaCenterY: 0,
    triggered,
    triggeredOut: false,
    triggeredIn: false,
    justPinchedOut,
    justPinchedIn,
  };
}
