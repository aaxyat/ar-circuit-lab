export const BIOMETRIC_ENROLL_MS = 1000;
export const ENROLL_TRIGGER_MS = 1150;
export const THUMB_AUTH_CONFIRM_MS = 750;
export const ENROLL_GRACE_MS = 320;
export const ENROLL_SESSION_TIMEOUT_MS = 12000;
export const ENROLL_FACE_LOST_RESET_MS = 2500;
export const ENROLL_YAW_RIGHT_DEG = 13;
export const ENROLL_YAW_LEFT_DEG = -13;
export const ENROLL_YAW_CENTER_MAX_DEG = 10;
export const ENROLL_ZONE_HOLD_MS = 160;
export const POSE_CONTINUITY_TIMEOUT_MS = 4000;
export const MATCH_LOSS_GRACE_MS = 650;
export const TURN_AWAY_ENTER_DEG = 32;
export const TURN_AWAY_EXIT_DEG = 24;
export const TURN_AWAY_DEBOUNCE_MS = 220;

const SIM_THRESHOLD_ARCFACE = 0.28;
const SIM_THRESHOLD_CONTINUITY = 0.22;
const SIM_THRESHOLD_REACQUIRE = 0.30;
const SIM_THRESHOLD_GEOM = 0.85;

/**
 * Projects normalized [0..1] un-mirrored camera coordinates onto the HTML canvas
 * matching the mirrored <video id="webcam"> (`object-fit: cover; transform: scaleX(-1)`).
 */
export function mapVideoToCoverScreen(nx, ny, videoW, videoH, screenW, screenH) {
  const vw = Math.max(1, videoW || 1280);
  const vh = Math.max(1, videoH || 720);
  const sw = Math.max(1, screenW || 1280);
  const sh = Math.max(1, screenH || 720);

  const va = vw / vh;
  const sa = sw / sh;
  let drawW = sw;
  let drawH = sh;
  let offX = 0;
  let offY = 0;

  if (sa > va) {
    drawW = sw;
    drawH = sw / va;
    offY = (sh - drawH) * 0.5;
  } else {
    drawH = sh;
    drawW = sh * va;
    offX = (sw - drawW) * 0.5;
  }

  const mx = 1 - nx;
  return {
    x: offX + mx * drawW,
    y: offY + ny * drawH,
  };
}

export function mapVideoBoxToScreen(bbox, videoW, videoH, screenW, screenH) {
  if (!bbox) return null;
  const tl = mapVideoToCoverScreen(bbox.maxX, bbox.minY, videoW, videoH, screenW, screenH);
  const br = mapVideoToCoverScreen(bbox.minX, bbox.maxY, videoW, videoH, screenW, screenH);
  return {
    x: tl.x,
    y: tl.y,
    w: Math.max(8, br.x - tl.x),
    h: Math.max(8, br.y - tl.y),
    cx: (tl.x + br.x) * 0.5,
    cy: (tl.y + br.y) * 0.5,
  };
}

export function cosineSimilarity(a, b) {
  if (!a || !b || a.length !== b.length || a.length === 0) return 0;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  const denom = Math.sqrt(na) * Math.sqrt(nb);
  return denom > 1e-8 ? dot / denom : 0;
}

export function averageEmbeddings(list) {
  if (!Array.isArray(list) || list.length === 0) return null;
  const len = list[0].length;
  const sum = new Float32Array(len);
  let count = 0;
  for (const vec of list) {
    if (!vec || vec.length !== len) continue;
    for (let i = 0; i < len; i++) sum[i] += vec[i];
    count++;
  }
  if (count === 0) return null;
  let normSq = 0;
  for (let i = 0; i < len; i++) normSq += sum[i] * sum[i];
  const inv = 1 / Math.max(1e-8, Math.sqrt(normSq));
  for (let i = 0; i < len; i++) sum[i] *= inv;
  return sum;
}

export function extractHeadPose(matrix16, keypoints5) {
  let yawDeg = 0;
  let pitchDeg = 0;
  let rollDeg = 0;
  let kpYawDeg = null;

  if (Array.isArray(keypoints5) && keypoints5.length >= 5) {
    const [le, re, nose, lm, rm] = keypoints5;
    const eyeSpan = Math.max(1e-4, Math.hypot(re[0] - le[0], re[1] - le[1]));
    const midEyeX = (le[0] + re[0]) * 0.5;
    const midEyeY = (le[1] + re[1]) * 0.5;
    const midMouthY = (lm[1] + rm[1]) * 0.5;
    // Screen-space mirrored yaw: turning physically RIGHT moves unmirrored nose left (< midEyeX) -> +yawDeg
    const yawNorm = Math.max(-1, Math.min(1, (midEyeX - nose[0]) / (eyeSpan * 0.52)));
    kpYawDeg = (Math.asin(yawNorm) * 180) / Math.PI;
    yawDeg = kpYawDeg;
    const eyeToMouth = Math.max(1e-4, midMouthY - midEyeY);
    const noseRatio = (nose[1] - midEyeY) / eyeToMouth;
    pitchDeg = (noseRatio - 0.48) * 65;
    rollDeg = (Math.atan2(re[1] - le[1], re[0] - le[0]) * 180) / Math.PI;
  }

  if (Array.isArray(matrix16) && matrix16.length >= 16) {
    const r02 = matrix16[2];
    const r20 = matrix16[8];
    const r22 = matrix16[10];
    const r12 = matrix16[6];
    const r11 = matrix16[5];
    const r10 = matrix16[4];
    const r00 = matrix16[0];
    if (kpYawDeg != null) {
      const magRad = Math.atan2(Math.max(Math.abs(r02), Math.abs(r20)), r22);
      const magDeg = (magRad * 180) / Math.PI;
      yawDeg = Math.abs(kpYawDeg) >= 2.5 ? magDeg * Math.sign(kpYawDeg) : kpYawDeg;
    } else {
      const yawRad = Math.abs(r02) >= Math.abs(r20) ? Math.atan2(r02, r22) : Math.atan2(-r20, r22);
      yawDeg = (yawRad * 180) / Math.PI;
    }
    pitchDeg = (Math.atan2(-r12, Math.max(1e-4, Math.hypot(r02, r22))) * 180) / Math.PI;
    rollDeg = (Math.atan2(r10, Math.max(1e-4, r00 || r11)) * 180) / Math.PI;
  }

  return { yawDeg, pitchDeg, rollDeg };
}

function getPoseCenter(pose) {
  if (!pose) return null;
  if (pose.nose) return { x: pose.nose.x, y: pose.nose.y };
  if (pose.leftShoulder && pose.rightShoulder) {
    return {
      x: (pose.leftShoulder.x + pose.rightShoulder.x) * 0.5,
      y: (pose.leftShoulder.y + pose.rightShoulder.y) * 0.5 - 0.14,
    };
  }
  return null;
}

export function getShoulderSpan(pose) {
  if (!pose?.leftShoulder || !pose?.rightShoulder) return 0.18;
  return Math.max(
    0.08,
    Math.hypot(pose.rightShoulder.x - pose.leftShoulder.x, pose.rightShoulder.y - pose.leftShoulder.y)
  );
}

export function matchFacesToPoses(faces = [], poses = []) {
  const subjects = [];
  const usedPoses = new Set();

  for (const face of faces) {
    const fw = Math.max(0.05, face.bbox.maxX - face.bbox.minX);
    let bestPoseIdx = -1;
    let bestDist = Math.max(0.18, fw * 2.2);

    for (let pIdx = 0; pIdx < poses.length; pIdx++) {
      if (usedPoses.has(pIdx)) continue;
      const center = getPoseCenter(poses[pIdx]);
      if (!center) continue;
      const d = Math.hypot(center.x - face.bbox.cx, center.y - face.bbox.cy);
      if (d <= bestDist) {
        bestDist = d;
        bestPoseIdx = pIdx;
      }
    }

    let pose = null;
    if (bestPoseIdx !== -1) {
      usedPoses.add(bestPoseIdx);
      pose = poses[bestPoseIdx];
    }

    subjects.push({
      id: `subj_f_${subjects.length}`,
      face,
      pose,
      headPose: extractHeadPose(face.matrix, face.keypoints5),
      cx: face.bbox.cx,
      cy: face.bbox.cy,
      size: fw,
    });
  }

  for (let pIdx = 0; pIdx < poses.length; pIdx++) {
    if (usedPoses.has(pIdx)) continue;
    const pose = poses[pIdx];
    const center = getPoseCenter(pose);
    if (!center) continue;
    const span = getShoulderSpan(pose);
    subjects.push({
      id: `subj_p_${subjects.length}`,
      face: null,
      pose,
      headPose: { yawDeg: 0, pitchDeg: 0, rollDeg: 0 },
      cx: center.x,
      cy: center.y,
      size: span * 0.55,
    });
  }

  return subjects;
}

function pointToSegmentDist(px, py, ax, ay, bx, by) {
  const vx = bx - ax;
  const vy = by - ay;
  const lenSq = vx * vx + vy * vy;
  if (lenSq < 1e-7) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / lenSq));
  return Math.hypot(px - (ax + t * vx), py - (ay + t * vy));
}

function minDistanceHandToSubject(handWrist, subject) {
  if (!handWrist || !subject) return Infinity;
  let best = Infinity;
  const pose = subject.pose;

  if (pose) {
    const wrists = [pose.leftWrist, pose.rightWrist].filter((w) => w && (w.v ?? 1) >= 0.15);
    for (const w of wrists) {
      best = Math.min(best, Math.hypot(handWrist.x - w.x, handWrist.y - w.y));
    }
    if (pose.leftElbow && pose.leftWrist && (pose.leftElbow.v ?? 1) >= 0.2) {
      best = Math.min(
        best,
        pointToSegmentDist(
          handWrist.x,
          handWrist.y,
          pose.leftElbow.x,
          pose.leftElbow.y,
          pose.leftWrist.x,
          pose.leftWrist.y
        ) * 1.15
      );
    }
    if (pose.rightElbow && pose.rightWrist && (pose.rightElbow.v ?? 1) >= 0.2) {
      best = Math.min(
        best,
        pointToSegmentDist(
          handWrist.x,
          handWrist.y,
          pose.rightElbow.x,
          pose.rightElbow.y,
          pose.rightWrist.x,
          pose.rightWrist.y
        ) * 1.15
      );
    }
    return best;
  }

  if (subject.face) {
    return Math.hypot(handWrist.x - subject.face.bbox.cx, handWrist.y - (subject.face.bbox.maxY + 0.18));
  }
  return Infinity;
}

export function bindHandsToSubject(rawHands, operatorSubject, bystanderSubjects = [], minPalmSpan = 0.05) {
  if (!Array.isArray(rawHands) || rawHands.length === 0 || !operatorSubject) {
    return { acceptedHands: [], rejectedHands: [] };
  }

  const pose = operatorSubject.pose;
  const span = pose ? getShoulderSpan(pose) : (operatorSubject.size || 0.14) * 2.2;
  const maxWristRadius = Math.max(0.18, span * 1.05);
  const face = operatorSubject.face;
  const fw = face ? Math.max(0.06, face.bbox.maxX - face.bbox.minX) : span * 0.45;
  const fh = face ? Math.max(0.07, face.bbox.maxY - face.bbox.minY) : span * 0.55;

  const candidates = [];
  const rejectedHands = [];

  for (const h of rawHands) {
    if (!h || h.palmSpan < minPalmSpan || !h.lm?.[0]) continue;
    const wrist = h.lm[0];
    const dOp = minDistanceHandToSubject(wrist, operatorSubject);

    let dBy = Infinity;
    for (const b of bystanderSubjects) {
      dBy = Math.min(dBy, minDistanceHandToSubject(wrist, b));
    }

    let inTorsoReach = false;
    if (pose?.leftShoulder && pose?.rightShoulder) {
      const scx = (pose.leftShoulder.x + pose.rightShoulder.x) * 0.5;
      const scy = (pose.leftShoulder.y + pose.rightShoulder.y) * 0.5;
      inTorsoReach =
        Math.abs(wrist.x - scx) <= span * 1.55 &&
        wrist.y >= scy - span * 1.1 &&
        wrist.y <= scy + span * 1.9;
    } else if (face) {
      inTorsoReach =
        Math.abs(wrist.x - face.bbox.cx) <= fw * 4.5 &&
        wrist.y >= face.bbox.minY - fh * 0.8 &&
        wrist.y <= face.bbox.maxY + fh * 5.2;
    }

    const ownsByWrist = pose && (pose.leftWrist || pose.rightWrist) ? dOp <= maxWristRadius : inTorsoReach;
    const closerToBystander = dBy < dOp * 0.72 && dBy <= maxWristRadius * 0.9;

    if ((ownsByWrist || (inTorsoReach && dOp <= maxWristRadius * 1.35)) && !closerToBystander) {
      candidates.push({ hand: h, dist: dOp });
    } else {
      rejectedHands.push(h);
    }
  }

  candidates.sort((a, b) => a.dist - b.dist || b.hand.palmSpan - a.hand.palmSpan);
  const acceptedHands = candidates.slice(0, 2).map((c) => c.hand);
  for (let i = 2; i < candidates.length; i++) {
    rejectedHands.push(candidates[i].hand);
  }
  return { acceptedHands, rejectedHands };
}

function maxCosineAgainstRefs(vec, gallery, fallback) {
  if (!vec) return 0;
  let best = fallback ? cosineSimilarity(vec, fallback) : 0;
  if (Array.isArray(gallery)) {
    for (const ref of gallery) {
      if (!ref) continue;
      const s = cosineSimilarity(vec, ref);
      if (s > best) best = s;
    }
  }
  return best;
}

function scoreSubjectAgainstTemplate(
  subject,
  templateEmb,
  templateGeom,
  lastPose,
  lastFaceCx,
  lastFaceCy,
  templateGallery = null,
  geomGallery = null
) {
  let sim = 0;
  let usedArcface = false;

  if (subject.face?.embedding && (templateEmb || templateGallery?.length)) {
    sim = maxCosineAgainstRefs(subject.face.embedding, templateGallery, templateEmb);
    usedArcface = true;
  } else if (subject.face?.geomSig && (templateGeom || geomGallery?.length)) {
    const geomSim = maxCosineAgainstRefs(subject.face.geomSig, geomGallery, templateGeom);
    sim = geomSim >= SIM_THRESHOLD_GEOM ? ((geomSim - 0.85) / 0.15) * 0.55 + 0.35 : 0;
  }

  let spatialMatch = false;
  let spatialDist = Infinity;
  if (lastPose && subject.pose) {
    const c1 = getPoseCenter(lastPose);
    const c2 = getPoseCenter(subject.pose);
    if (c1 && c2) {
      spatialDist = Math.hypot(c2.x - c1.x, c2.y - c1.y);
      spatialMatch = spatialDist <= Math.max(0.24, getShoulderSpan(lastPose) * 1.25);
    }
  } else if (lastFaceCx != null && subject.face) {
    spatialDist = Math.hypot(subject.face.bbox.cx - lastFaceCx, subject.face.bbox.cy - lastFaceCy);
    spatialMatch = spatialDist <= 0.24;
  }

  return { sim, usedArcface, spatialMatch, spatialDist };
}

function createEmptyEnrollBuckets() {
  return {
    right: { embs: [], geoms: [], dwellMs: 0, done: false },
    center: { embs: [], geoms: [], dwellMs: 0, done: false },
    left: { embs: [], geoms: [], dwellMs: 0, done: false },
  };
}

export class SubjectLockManager {
  constructor(state) {
    this.state = state;
    this.operatorSeq = 1;
    this.enrolled = false;
    this.operatorPresent = false;
    this.templateEmbedding = null;
    this.templateGeomSig = null;
    this.templateGallery = [];
    this.geomGallery = [];

    this.thumbTriggerStartMs = 0;
    this.lastThumbMs = -Infinity;
    this.thumbVerifiedAtMs = 0;
    this.thumbAuthPos = { nx: 0.5, ny: 0.5, span: 0.06 };
    this.enrollActive = false;
    this.enrollStartMs = 0;
    this.enrollLastFaceMs = -Infinity;
    this.enrollLastSampleMs = 0;
    this.enrollPhase = 'idle';
    this.enrollBuckets = createEmptyEnrollBuckets();
    this.enrollYawDeg = 0;
    this.enrollAngleCount = 0;
    this.enrollingSubjectPos = null;

    this.lastOperatorPose = null;
    this.lastFaceCenter = null;
    this.lastSeenMs = -Infinity;
    this.lastEmbeddingSeenMs = -Infinity;
    this.lastMatchScore = 0;

    this.facingAway = false;
    this.awayStartMs = 0;
    this.parallaxX = 0;
    this.parallaxY = 0;
    this.rejectedHandHistory = [];
  }

  _clearEnrollSession() {
    this.thumbTriggerStartMs = 0;
    this.lastThumbMs = -Infinity;
    this.thumbVerifiedAtMs = 0;
    this.thumbAuthPos = { nx: 0.5, ny: 0.5, span: 0.06 };
    this.enrollActive = false;
    this.enrollStartMs = 0;
    this.enrollLastFaceMs = -Infinity;
    this.enrollLastSampleMs = 0;
    this.enrollPhase = 'idle';
    this.enrollBuckets = createEmptyEnrollBuckets();
    this.enrollYawDeg = 0;
    this.enrollingSubjectPos = null;
  }

  reset(incrementSeq = false) {
    if (incrementSeq && this.enrolled) {
      this.operatorSeq += 1;
    }
    this.enrolled = false;
    this.operatorPresent = false;
    this.templateEmbedding = null;
    this.templateGeomSig = null;
    this.templateGallery = [];
    this.geomGallery = [];
    this.enrollAngleCount = 0;
    this._clearEnrollSession();
    this.lastOperatorPose = null;
    this.lastFaceCenter = null;
    this.lastSeenMs = -Infinity;
    this.lastEmbeddingSeenMs = -Infinity;
    this.lastMatchScore = 0;
    this.facingAway = false;
    this.awayStartMs = 0;
    this.parallaxX = 0;
    this.parallaxY = 0;
    this.rejectedHandHistory = [];
    this._syncState({
      justLocked: false,
      justReacquired: false,
      justThumbVerified: false,
      thumbAuth: {
        active: false,
        verified: false,
        progress: 0,
        nx: 0.5,
        ny: 0.5,
        verifiedAtMs: 0,
      },
      enrolling: false,
      enrollProgress: 0,
      enrollPhase: 'idle',
      enrollZones: { right: false, center: false, left: false },
      enrollYawDeg: 0,
      enrollAngleCount: 0,
    });
  }

  switchOperator() {
    this.reset(true);
  }

  _recordRejectedHand(x, y, nowMs) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    for (const entry of this.rejectedHandHistory) {
      if (Math.hypot(entry.x - x, entry.y - y) < 72) {
        entry.x = x;
        entry.y = y;
        entry.atMs = nowMs;
        return;
      }
    }
    this.rejectedHandHistory.push({ x, y, atMs: nowMs });
  }

  _getEnrollZones() {
    return {
      right: this.enrollBuckets.right.done,
      center: this.enrollBuckets.center.done,
      left: this.enrollBuckets.left.done,
    };
  }

  _computeEnrollProgress() {
    const b = this.enrollBuckets;
    const rightPart = b.right.done
      ? 0.34
      : Math.max(
          Math.min(0.28, (b.right.dwellMs / ENROLL_ZONE_HOLD_MS) * 0.28),
          Math.max(0, Math.min(1, this.enrollYawDeg / ENROLL_YAW_RIGHT_DEG)) * 0.22
        );
    const centerPart = b.center.done
      ? 0.33
      : Math.min(0.25, (b.center.dwellMs / 80) * 0.25);
    let leftPart = 0;
    if (b.left.done) {
      leftPart = 0.33;
    } else if (b.right.done) {
      const yawSweepFrac = Math.max(0, Math.min(1, (ENROLL_YAW_RIGHT_DEG - this.enrollYawDeg) / (ENROLL_YAW_RIGHT_DEG - ENROLL_YAW_LEFT_DEG)));
      leftPart = Math.max(
        Math.min(0.28, (b.left.dwellMs / ENROLL_ZONE_HOLD_MS) * 0.28),
        yawSweepFrac * 0.24
      );
    }
    return Math.max(0.05, Math.min(1, rightPart + centerPart + leftPart));
  }

  _captureEnrollSample(subj, nowMs) {
    if (!subj?.face) return;
    const dt = Math.min(250, Math.max(0, nowMs - this.enrollLastSampleMs));
    this.enrollLastSampleMs = nowMs;
    this.enrollLastFaceMs = nowMs;
    this.enrollingSubjectPos = { cx: subj.cx, cy: subj.cy };
    if (subj.pose) this.lastOperatorPose = subj.pose;

    const yaw = subj.headPose?.yawDeg || 0;
    this.enrollYawDeg = yaw;

    const pushBucket = (bucket, minDwell, minEmbs, minGeoms) => {
      if (subj.face.embedding) {
        bucket.embs.push(subj.face.embedding);
        this.lastEmbeddingSeenMs = nowMs;
      }
      if (subj.face.geomSig) {
        bucket.geoms.push(subj.face.geomSig);
      }
      bucket.dwellMs += dt;
      if (
        (bucket.dwellMs >= minDwell && (bucket.embs.length >= 1 || bucket.geoms.length >= minGeoms)) ||
        bucket.embs.length >= minEmbs
      ) {
        bucket.done = true;
      }
    };

    const { right, center, left } = this.enrollBuckets;
    if (yaw >= ENROLL_YAW_RIGHT_DEG) {
      pushBucket(right, ENROLL_ZONE_HOLD_MS, 2, 2);
    }
    if (Math.abs(yaw) <= ENROLL_YAW_CENTER_MAX_DEG) {
      pushBucket(center, 80, 1, 1);
    }
    // Enforce authentic right -> left sweep: left locks only once right has been scanned
    if (right.done && yaw <= ENROLL_YAW_LEFT_DEG) {
      pushBucket(left, ENROLL_ZONE_HOLD_MS, 2, 2);
    }

    this.enrollPhase = right.done ? 'sweep_left' : 'turn_right';
  }

  _finalizeEnrollment(nowMs) {
    const { right, center, left } = this.enrollBuckets;
    const rightEmb = averageEmbeddings(right.embs);
    const centerEmb = averageEmbeddings(center.embs);
    const leftEmb = averageEmbeddings(left.embs);
    this.templateGallery = [rightEmb, centerEmb, leftEmb].filter(Boolean);
    this.templateEmbedding = averageEmbeddings([...right.embs, ...center.embs, ...left.embs]);

    const rightGeom = averageEmbeddings(right.geoms);
    const centerGeom = averageEmbeddings(center.geoms);
    const leftGeom = averageEmbeddings(left.geoms);
    this.geomGallery = [rightGeom, centerGeom, leftGeom].filter(Boolean);
    this.templateGeomSig = averageEmbeddings([...right.geoms, ...center.geoms, ...left.geoms]);

    this.enrollAngleCount = Math.max(1, this.templateGallery.length || this.geomGallery.length);
    this.enrolled = true;
    this.operatorPresent = true;
    this.lastSeenMs = nowMs;
    this.lastMatchScore = this.templateEmbedding ? 97 : 89;
    this._clearEnrollSession();
  }

  tickInterFrame(nowMs, { turnAwayPause = true } = {}) {
    const s = this.state.subject;
    if (s) {
      s.justLocked = false;
      s.justReacquired = false;
      s.justThumbVerified = false;
    }
    this.rejectedHandHistory = this.rejectedHandHistory.filter((r) => nowMs - r.atMs <= 480);

    if (!this.enrolled) {
      if (this.enrollActive) {
        if (
          nowMs - this.enrollLastFaceMs > ENROLL_FACE_LOST_RESET_MS ||
          nowMs - this.enrollStartMs > ENROLL_SESSION_TIMEOUT_MS
        ) {
          this._clearEnrollSession();
          this._syncState({
            enrolling: false,
            enrollProgress: 0,
            enrollPhase: 'idle',
            enrollZones: { right: false, center: false, left: false },
            enrollYawDeg: 0,
          });
        }
      } else if (this.thumbVerifiedAtMs > 0) {
        if (nowMs - this.thumbVerifiedAtMs > THUMB_AUTH_CONFIRM_MS + ENROLL_FACE_LOST_RESET_MS) {
          this._clearEnrollSession();
          this._syncState({
            enrolling: false,
            enrollProgress: 0,
            enrollPhase: 'idle',
            thumbAuth: { active: false, verified: false, progress: 0, nx: 0.5, ny: 0.5, verifiedAtMs: 0 },
          });
        }
      } else if (this.thumbTriggerStartMs > 0 && nowMs - this.lastThumbMs > ENROLL_GRACE_MS) {
        this.thumbTriggerStartMs = 0;
        this._syncState({
          enrolling: false,
          enrollProgress: 0,
          enrollPhase: 'idle',
          thumbAuth: { active: false, verified: false, progress: 0, nx: 0.5, ny: 0.5, verifiedAtMs: 0 },
        });
      }
    } else if (this.enrolled && this.operatorPresent && nowMs - this.lastSeenMs > POSE_CONTINUITY_TIMEOUT_MS) {
      this.operatorPresent = false;
      this.facingAway = false;
      this.awayStartMs = 0;
      this._syncState({ operatorFace: null, operatorPose: null });
    }

    if (this.facingAway && !turnAwayPause) {
      this.facingAway = false;
      this._syncState({ facingAway: false });
    }
  }

  _syncState(extra = {}) {
    const s = this.state?.subject;
    if (!s) return;
    s.operatorId = this.operatorSeq;
    s.enrolled = this.enrolled;
    s.operatorPresent = this.operatorPresent;
    s.enrolling = this.enrollActive && !this.enrolled;
    s.enrollPhase = this.enrollActive && !this.enrolled ? this.enrollPhase : 'idle';
    s.enrollZones = this._getEnrollZones();
    s.enrollYawDeg = this.enrollYawDeg;
    s.enrollAngleCount = this.enrollAngleCount;
    s.matchScore = this.lastMatchScore;
    s.facingAway = this.facingAway;
    s.parallaxX = this.parallaxX;
    s.parallaxY = this.parallaxY;
    Object.assign(s, extra);
  }

  update(
    nowMs,
    { faces = [], poses = [], rawHands = [], minPalmSpan = 0.05, turnAwayPause = true }
  ) {
    const s = this.state.subject;
    const subjects = matchFacesToPoses(faces, poses);

    if (s) {
      s.justLocked = false;
      s.justReacquired = false;
      s.justThumbVerified = false;
    }

    // Expire old rejected-hand visual ripples after 480ms
    this.rejectedHandHistory = this.rejectedHandHistory.filter((r) => nowMs - r.atMs <= 480);

    const getThumbVideoPos = (hand) => {
      const lm = hand?.lm;
      const span =
        lm?.[2] && lm?.[4]
          ? Math.hypot(lm[4].x - lm[2].x, lm[4].y - lm[2].y)
          : 0.06;
      if (lm?.[3] && lm?.[4]) {
        return {
          nx: lm[4].x * 0.7 + lm[3].x * 0.3,
          ny: lm[4].y * 0.7 + lm[3].y * 0.3,
          span,
        };
      }
      if (lm?.[4]) return { nx: lm[4].x, ny: lm[4].y, span };
      if (lm?.[0]) return { nx: lm[0].x, ny: lm[0].y, span };
      return { nx: 0.5, ny: 0.5, span };
    };

    const inactiveThumbAuth = () => ({
      active: false,
      verified: false,
      progress: 0,
      nx: 0.5,
      ny: 0.5,
      span: 0.06,
      verifiedAtMs: 0,
    });

    // 1. Not enrolled yet: Step 1 (thumb auth circles) -> Step 2 (right-to-left Face ID)
    if (!this.enrolled) {
      const thumbsHands = rawHands.filter((h) => h.thumbsUp);

      if (!this.enrollActive) {
        if (this.thumbVerifiedAtMs > 0) {
          let trackSubj = null;
          if (subjects.length > 0) {
            if (this.enrollingSubjectPos) {
              let bestD = 0.35;
              for (const subj of subjects) {
                if (!subj.face) continue;
                const d = Math.hypot(subj.cx - this.enrollingSubjectPos.cx, subj.cy - this.enrollingSubjectPos.cy);
                if (d < bestD) {
                  bestD = d;
                  trackSubj = subj;
                }
              }
            }
            if (!trackSubj) {
              trackSubj = subjects.filter((x) => x.face).sort((a, b) => b.size - a.size)[0] || null;
            }
          }

          if (nowMs - this.thumbVerifiedAtMs >= THUMB_AUTH_CONFIRM_MS) {
            if (trackSubj?.face) {
              this.enrollActive = true;
              this.enrollStartMs = nowMs;
              this.enrollLastSampleMs = nowMs;
              this.enrollLastFaceMs = nowMs;
              this.enrollBuckets = createEmptyEnrollBuckets();
              this.thumbVerifiedAtMs = 0;
              this._captureEnrollSample(trackSubj, nowMs);
            } else if (nowMs - this.thumbVerifiedAtMs > THUMB_AUTH_CONFIRM_MS + ENROLL_FACE_LOST_RESET_MS) {
              this._clearEnrollSession();
              this._syncState({
                enrolling: false,
                enrollProgress: 0,
                enrollPhase: 'idle',
                thumbAuth: inactiveThumbAuth(),
                operatorFace: null,
                operatorPose: null,
                bystanders: subjects.filter((x) => x.face).map((x) => ({ bbox: x.face.bbox, matchScore: 0 })),
                rejectedHands: this.rejectedHandHistory,
              });
              return { activeHands: [], rejectedHands: [], statusText: 'Standby (👍 Pair)' };
            }
          }

          if (!this.enrollActive) {
            this._syncState({
              enrolling: false,
              enrollProgress: 0,
              enrollPhase: 'thumb_verified',
              thumbAuth: {
                active: true,
                verified: true,
                progress: 1,
                nx: this.thumbAuthPos.nx,
                ny: this.thumbAuthPos.ny,
                span: this.thumbAuthPos.span,
                verifiedAtMs: this.thumbVerifiedAtMs,
              },
              operatorFace: trackSubj?.face
                ? {
                    bbox: trackSubj.face.bbox,
                    meshStrips: trackSubj.face.meshStrips,
                    headPose: trackSubj.headPose,
                    matchScore: 0,
                  }
                : null,
              operatorPose: trackSubj?.pose || this.lastOperatorPose || null,
              bystanders: subjects
                .filter((other) => other !== trackSubj && other.face)
                .map((other) => ({ bbox: other.face.bbox, matchScore: 0 })),
              rejectedHands: [],
            });
            return { activeHands: [], rejectedHands: [], statusText: 'All right ✓ · Starting Face ID' };
          }
        } else {
          let candidateSubj = null;
          let matchedThumbHand = null;
          if (thumbsHands.length > 0 && subjects.length > 0) {
            if (this.thumbTriggerStartMs > 0) {
              let bestThumbDist = 0.25;
              for (const th of thumbsHands) {
                const pos = getThumbVideoPos(th);
                const td = Math.hypot(pos.nx - this.thumbAuthPos.nx, pos.ny - this.thumbAuthPos.ny);
                if (td < bestThumbDist) {
                  bestThumbDist = td;
                  matchedThumbHand = th;
                }
              }
            }
            let bestDist = Infinity;
            const pool = matchedThumbHand ? [matchedThumbHand] : thumbsHands;
            for (const subj of subjects) {
              for (const th of pool) {
                const d = th.lm?.[0] ? minDistanceHandToSubject(th.lm[0], subj) : Infinity;
                if (d < bestDist) {
                  bestDist = d;
                  candidateSubj = subj;
                  matchedThumbHand = th;
                }
              }
            }
            if (!candidateSubj || bestDist > 0.45) {
              candidateSubj = [...subjects].sort((a, b) => b.size - a.size)[0] || null;
              matchedThumbHand = matchedThumbHand || thumbsHands[0] || null;
            }
          }

          if (matchedThumbHand && candidateSubj?.face) {
            this.thumbAuthPos = getThumbVideoPos(matchedThumbHand);
            if (this.thumbTriggerStartMs === 0) {
              this.thumbTriggerStartMs = nowMs;
            }
            this.lastThumbMs = nowMs;
            const thumbProgress = Math.max(0, Math.min(1, (nowMs - this.thumbTriggerStartMs) / ENROLL_TRIGGER_MS));

            if (nowMs - this.thumbTriggerStartMs >= ENROLL_TRIGGER_MS) {
              this.thumbVerifiedAtMs = nowMs;
              this.thumbTriggerStartMs = 0;
              this.enrollingSubjectPos = { cx: candidateSubj.cx, cy: candidateSubj.cy };
              this._syncState({
                enrolling: false,
                enrollProgress: 0,
                enrollPhase: 'thumb_verified',
                justThumbVerified: true,
                thumbAuth: {
                  active: true,
                  verified: true,
                  progress: 1,
                  nx: this.thumbAuthPos.nx,
                  ny: this.thumbAuthPos.ny,
                  span: this.thumbAuthPos.span,
                  verifiedAtMs: nowMs,
                },
                operatorFace: {
                  bbox: candidateSubj.face.bbox,
                  meshStrips: candidateSubj.face.meshStrips,
                  headPose: candidateSubj.headPose,
                  matchScore: 0,
                },
                operatorPose: candidateSubj.pose || null,
                bystanders: subjects
                  .filter((other) => other !== candidateSubj && other.face)
                  .map((other) => ({ bbox: other.face.bbox, matchScore: 0 })),
                rejectedHands: [],
              });
              return { activeHands: [], rejectedHands: [], statusText: 'All right ✓ · Starting Face ID' };
            }

            this._syncState({
              enrolling: false,
              enrollProgress: 0,
              enrollPhase: 'thumb_auth',
              thumbAuth: {
                active: true,
                verified: false,
                progress: thumbProgress,
                nx: this.thumbAuthPos.nx,
                ny: this.thumbAuthPos.ny,
                span: this.thumbAuthPos.span,
                verifiedAtMs: 0,
              },
              operatorFace: {
                bbox: candidateSubj.face.bbox,
                meshStrips: candidateSubj.face.meshStrips,
                headPose: candidateSubj.headPose,
                matchScore: 0,
              },
              operatorPose: candidateSubj.pose || null,
              bystanders: subjects
                .filter((other) => other !== candidateSubj && other.face)
                .map((other) => ({ bbox: other.face.bbox, matchScore: 0 })),
              rejectedHands: this.rejectedHandHistory,
            });
            return {
              activeHands: [],
              rejectedHands: [],
              statusText: `Step 1/2: Verify 👍 ${Math.round(thumbProgress * 100)}%`,
            };
          } else if (this.thumbTriggerStartMs > 0 && nowMs - this.lastThumbMs <= ENROLL_GRACE_MS) {
            return { activeHands: [], rejectedHands: [], statusText: 'Step 1/2: Hold 👍…' };
          } else {
            this.thumbTriggerStartMs = 0;
            this._syncState({
              enrolling: false,
              enrollProgress: 0,
              enrollPhase: 'idle',
              thumbAuth: inactiveThumbAuth(),
              operatorFace: null,
              operatorPose: null,
              bystanders: subjects.filter((x) => x.face).map((x) => ({ bbox: x.face.bbox, matchScore: 0 })),
              rejectedHands: this.rejectedHandHistory,
            });
            return {
              activeHands: [],
              rejectedHands: [],
              statusText: thumbsHands.length >= 1 ? 'Face camera + hold 👍' : 'Standby (👍 Pair)',
            };
          }
        }
      }

      // Enroll session is active — track enrolling face without requiring 👍 to stay raised!
      let trackSubj = null;
      if (subjects.length > 0) {
        if (this.enrollingSubjectPos) {
          let bestD = 0.30;
          for (const subj of subjects) {
            if (!subj.face) continue;
            const d = Math.hypot(subj.cx - this.enrollingSubjectPos.cx, subj.cy - this.enrollingSubjectPos.cy);
            if (d < bestD) {
              bestD = d;
              trackSubj = subj;
            }
          }
        }
        if (!trackSubj) {
          trackSubj = subjects.filter((x) => x.face).sort((a, b) => b.size - a.size)[0] || null;
        }
      }

      if (trackSubj?.face) {
        this._captureEnrollSample(trackSubj, nowMs);
        const { right, center, left } = this.enrollBuckets;
        if (right.done && center.done && left.done) {
          this._finalizeEnrollment(nowMs);
          this._syncState({
            enrolling: false,
            enrollProgress: 1,
            justLocked: true,
            thumbAuth: inactiveThumbAuth(),
            lockedAtMs: nowMs,
            operatorFace: {
              bbox: trackSubj.face.bbox,
              meshStrips: trackSubj.face.meshStrips,
              headPose: trackSubj.headPose,
              matchScore: this.lastMatchScore,
            },
            operatorPose: trackSubj.pose || this.lastOperatorPose,
            bystanders: subjects
              .filter((other) => other !== trackSubj && other.face)
              .map((other) => ({ bbox: other.face.bbox, matchScore: 0 })),
          });
          const bystanders = subjects.filter((other) => other !== trackSubj);
          const bound = bindHandsToSubject(rawHands, trackSubj, bystanders, minPalmSpan);
          return {
            activeHands: bound.acceptedHands,
            rejectedHands: bound.rejectedHands,
            statusText: `OP-0${this.operatorSeq} Face ID locked`,
          };
        }

        const progress = this._computeEnrollProgress();
        this._syncState({
          enrolling: true,
          enrollProgress: progress,
          thumbAuth: inactiveThumbAuth(),
          operatorFace: {
            bbox: trackSubj.face.bbox,
            meshStrips: trackSubj.face.meshStrips,
            headPose: trackSubj.headPose,
            matchScore: Math.round(progress * 100),
          },
          operatorPose: trackSubj.pose || this.lastOperatorPose,
          bystanders: subjects
            .filter((other) => other !== trackSubj && other.face)
            .map((other) => ({ bbox: other.face.bbox, matchScore: 0 })),
          rejectedHands: [],
        });
        return {
          activeHands: [],
          rejectedHands: [],
          statusText: this.enrollPhase === 'turn_right' ? 'Turn head RIGHT →' : 'Turn head LEFT ←',
        };
      }

      if (
        nowMs - this.enrollLastFaceMs <= ENROLL_FACE_LOST_RESET_MS &&
        nowMs - this.enrollStartMs <= ENROLL_SESSION_TIMEOUT_MS
      ) {
        const progress = this._computeEnrollProgress();
        this._syncState({
          enrolling: true,
          enrollProgress: progress,
          thumbAuth: inactiveThumbAuth(),
          operatorFace: null,
          operatorPose: this.lastOperatorPose,
        });
        return {
          activeHands: [],
          rejectedHands: [],
          statusText: this.enrollPhase === 'turn_right' ? 'Turn head RIGHT →' : 'Turn head LEFT ←',
        };
      }

      this._clearEnrollSession();
      this._syncState({
        enrolling: false,
        enrollProgress: 0,
        thumbAuth: inactiveThumbAuth(),
        operatorFace: null,
        operatorPose: null,
        bystanders: subjects.filter((x) => x.face).map((x) => ({ bbox: x.face.bbox, matchScore: 0 })),
        rejectedHands: this.rejectedHandHistory,
      });
      return { activeHands: [], rejectedHands: [], statusText: 'Standby (👍 Face ID)' };
    }

    // 2. Enrolled: match visible subjects against multi-angle gallery + pose continuity
    let bestSubj = null;
    let bestScore = -1;
    let bestMatchPct = 0;

    for (const subj of subjects) {
      const scored = scoreSubjectAgainstTemplate(
        subj,
        this.templateEmbedding,
        this.templateGeomSig,
        this.operatorPresent ? this.lastOperatorPose : null,
        this.operatorPresent ? this.lastFaceCenter?.cx : null,
        this.operatorPresent ? this.lastFaceCenter?.cy : null,
        this.templateGallery,
        this.geomGallery
      );

      let matches = false;
      let combinedRank = 0;

      if (subj.face) {
        const threshold = !this.operatorPresent
          ? SIM_THRESHOLD_REACQUIRE
          : scored.spatialMatch
          ? SIM_THRESHOLD_CONTINUITY
          : SIM_THRESHOLD_ARCFACE;

        if (!this.templateEmbedding && scored.spatialMatch) {
          matches = true;
          combinedRank = 0.72 - scored.spatialDist;
        } else if (this.operatorPresent && scored.spatialMatch && !scored.usedArcface) {
          // Intermediate frame between ArcFace runs (no embedding): maintain continuity if face position matches
          matches = true;
          combinedRank = 0.65 - scored.spatialDist * 0.3;
        } else if (scored.sim >= threshold) {
          matches = true;
          combinedRank = scored.sim + (scored.spatialMatch ? 0.18 : 0);
        } else if (
          this.operatorPresent &&
          scored.spatialMatch &&
          nowMs - this.lastEmbeddingSeenMs <= 1600 &&
          subj.headPose &&
          Math.abs(subj.headPose.yawDeg) > 22
        ) {
          // Face rotated cleanly while body stayed locked
          matches = true;
          combinedRank = 0.45 - scored.spatialDist * 0.2;
        }
      } else if (this.operatorPresent && scored.spatialMatch && nowMs - this.lastSeenMs <= POSE_CONTINUITY_TIMEOUT_MS) {
        matches = true;
        combinedRank = 0.36 - scored.spatialDist * 0.25;
      }

      if (matches && combinedRank > bestScore) {
        bestScore = combinedRank;
        bestSubj = subj;
        if (scored.usedArcface && scored.sim > 0) {
          bestMatchPct = Math.round(Math.min(99, Math.max(64, 54 + scored.sim * 62)));
        } else {
          bestMatchPct = this.lastMatchScore || 86;
        }
      }
    }

    const bystanders = [];
    for (const subj of subjects) {
      if (subj !== bestSubj && subj.face) {
        bystanders.push({ bbox: subj.face.bbox, matchScore: 0 });
      }
    }

    if (bestSubj) {
      const wasAbsent = !this.operatorPresent;
      this.operatorPresent = true;
      this.lastSeenMs = nowMs;
      if (bestSubj.face) {
        this.lastFaceCenter = { cx: bestSubj.face.bbox.cx, cy: bestSubj.face.bbox.cy };
        if (bestSubj.face.embedding) {
          this.lastEmbeddingSeenMs = nowMs;
          if (!this.templateEmbedding) {
            this.templateEmbedding = bestSubj.face.embedding;
            this.templateGallery = [bestSubj.face.embedding];
          } else if (bestMatchPct >= 75 && Math.abs(bestSubj.headPose?.yawDeg || 0) < 20) {
            this.templateEmbedding = averageEmbeddings([
              this.templateEmbedding,
              this.templateEmbedding,
              this.templateEmbedding,
              bestSubj.face.embedding,
            ]);
          }
        }
      }
      if (bestSubj.pose) {
        this.lastOperatorPose = bestSubj.pose;
      }
      this.lastMatchScore = bestMatchPct || this.lastMatchScore || 90;

      // Smooth head parallax [-1..1] around mirrored center
      if (bestSubj.face) {
        const targetPx = Math.max(-1, Math.min(1, (0.5 - bestSubj.face.bbox.cx) * 3.0));
        const targetPy = Math.max(-1, Math.min(1, (0.45 - bestSubj.face.bbox.cy) * 3.0));
        this.parallaxX += 0.18 * (targetPx - this.parallaxX);
        this.parallaxY += 0.18 * (targetPy - this.parallaxY);
      }

      // Turn-away-to-talk auto-pause detection
      if (turnAwayPause && bestSubj.face) {
        const yawAbs = Math.abs(bestSubj.headPose?.yawDeg || 0);
        if (!this.facingAway) {
          if (yawAbs >= TURN_AWAY_ENTER_DEG) {
            if (this.awayStartMs === 0) this.awayStartMs = nowMs;
            if (nowMs - this.awayStartMs >= TURN_AWAY_DEBOUNCE_MS) {
              this.facingAway = true;
            }
          } else {
            this.awayStartMs = 0;
          }
        } else if (yawAbs <= TURN_AWAY_EXIT_DEG) {
          this.facingAway = false;
          this.awayStartMs = 0;
        }
      } else {
        this.facingAway = false;
        this.awayStartMs = 0;
      }

      if (wasAbsent) {
        this._syncState({
          justReacquired: true,
          welcomeBackAtMs: nowMs,
        });
      }

      const bound = bindHandsToSubject(rawHands, bestSubj, subjects.filter((x) => x !== bestSubj), minPalmSpan);
      for (const r of bound.rejectedHands) {
        this._recordRejectedHand(r.x, r.y, nowMs);
      }

      this._syncState({
        operatorFace: bestSubj.face
          ? {
              bbox: bestSubj.face.bbox,
              meshStrips: bestSubj.face.meshStrips,
              headPose: bestSubj.headPose,
              matchScore: this.lastMatchScore,
            }
          : null,
        operatorPose: bestSubj.pose || this.lastOperatorPose,
        bystanders,
        rejectedHands: this.rejectedHandHistory,
      });

      if (this.facingAway && turnAwayPause) {
        return {
          activeHands: [],
          rejectedHands: bound.rejectedHands,
          statusText: 'Paused (facing audience)',
        };
      }

      return {
        activeHands: bound.acceptedHands,
        rejectedHands: bound.rejectedHands,
        statusText: `OP-0${this.operatorSeq} (${this.lastMatchScore}%)`,
      };
    }

    // Brief occlusion grace window before dropping tracked operator or rejecting hands
    if (this.operatorPresent && nowMs - this.lastSeenMs <= MATCH_LOSS_GRACE_MS) {
      const graceSubject = {
        face: null,
        pose: this.lastOperatorPose,
        size: 0.16,
      };
      const bound = this.lastOperatorPose
        ? bindHandsToSubject(rawHands, graceSubject, subjects, minPalmSpan)
        : { acceptedHands: rawHands.slice(0, 2), rejectedHands: rawHands.slice(2) };
      for (const r of bound.rejectedHands) {
        this._recordRejectedHand(r.x, r.y, nowMs);
      }
      this._syncState({
        operatorFace: null,
        operatorPose: this.lastOperatorPose,
        bystanders: [],
        rejectedHands: this.rejectedHandHistory,
      });
      if (this.facingAway && turnAwayPause) {
        return {
          activeHands: [],
          rejectedHands: bound.rejectedHands,
          statusText: 'Paused (facing audience)',
        };
      }
      return {
        activeHands: bound.acceptedHands,
        rejectedHands: bound.rejectedHands,
        statusText: `OP-0${this.operatorSeq} (tracking)`,
      };
    }

    // No matching subject detected this frame
    if (this.operatorPresent && nowMs - this.lastSeenMs > POSE_CONTINUITY_TIMEOUT_MS) {
      this.operatorPresent = false;
      this.facingAway = false;
      this.awayStartMs = 0;
    }

    for (const h of rawHands) {
      if (h.palmSpan >= minPalmSpan) {
        this._recordRejectedHand(h.x, h.y, nowMs);
      }
    }

    this._syncState({
      operatorFace: null,
      operatorPose: null,
      bystanders,
      rejectedHands: this.rejectedHandHistory,
    });

    return {
      activeHands: [],
      rejectedHands: rawHands,
      statusText: `Waiting for OP-0${this.operatorSeq}`,
    };
  }
}
