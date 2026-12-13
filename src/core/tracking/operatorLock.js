import { PAIR_SIZE_RATIO, filterForegroundHands } from './gestures.js';

export const LOCK_HOLD_MS = 1000;
export const LOCK_HOLD_GRACE_MS = 220;
export const LOCK_IDLE_TIMEOUT_MS = 3200;

/**
 * Manages the 1-second 👍 Operator Lock authentication and spatial continuity
 * tracking so crowded backgrounds do not hijack active operator hands.
 */
export class OperatorLockManager {
  constructor(state) {
    this.state = state;
    this.lockActive = false;
    this.lockHoldStartMs = 0;
    this.lastThumbsMatchMs = -Infinity;
    this.lastMatchThumbs = [];
    this.lockedSlots = [];
    this.lastLockedSeenMs = -Infinity;
  }

  isLocked() {
    return this.lockActive;
  }

  isCharging() {
    return this.lockHoldStartMs > 0;
  }

  reset() {
    this.lockActive = false;
    this.lockHoldStartMs = 0;
    this.lastThumbsMatchMs = -Infinity;
    this.lastMatchThumbs = [];
    this.lockedSlots = [];
    this.lastLockedSeenMs = -Infinity;

    const ol = this.state.operatorLock;
    if (ol) {
      ol.locked = false;
      ol.progress = 0;
      ol.charging = false;
      ol.chargingHands = [];
      ol.lockedCount = 0;
      ol.idleRemainingMs = 0;
      ol.justLocked = false;
      ol.lockOriginHands = [];
    }
  }

  _activateLock(thumbsSlice, nowMs) {
    const ol = this.state.operatorLock;
    this.lockActive = true;
    this.lastLockedSeenMs = nowMs;
    this.lockHoldStartMs = 0;
    this.lockedSlots = thumbsSlice.map((h) => ({
      x: h.x,
      y: h.y,
      palmSpan: h.palmSpan,
      lastSeenMs: nowMs,
    }));
    if (ol) {
      ol.locked = true;
      ol.progress = 1;
      ol.charging = false;
      ol.chargingHands = [];
      ol.lockedAtMs = nowMs;
      ol.lockOriginHands = this.lockedSlots.map((s) => ({ x: s.x, y: s.y }));
      ol.lockedCount = this.lockedSlots.length;
      ol.idleRemainingMs = 0;
      ol.justLocked = true;
    }
  }

  processLandmarks(nearHands, lockMode, stateWidth, nowMs) {
    if (lockMode === 'off') {
      return { allHands: filterForegroundHands(nearHands, 0, PAIR_SIZE_RATIO), expired: false };
    }

    const ol = this.state.operatorLock;
    const reqCount = lockMode === 'double' ? 2 : 1;

    if (!this.lockActive) {
      const candidates = filterForegroundHands(nearHands, 0, PAIR_SIZE_RATIO);
      const thumbsHands = candidates.filter((h) => h.thumbsUp);
      if (ol) {
        ol.chargingHands = candidates.map((h) => ({
          x: h.x,
          y: h.y,
          palmSpan: h.palmSpan,
          thumbsUp: h.thumbsUp,
        }));
      }

      if (thumbsHands.length >= reqCount) {
        if (this.lockHoldStartMs === 0) {
          this.lockHoldStartMs = nowMs;
        }
        this.lastThumbsMatchMs = nowMs;
        this.lastMatchThumbs = thumbsHands.slice(0, reqCount);
        const elapsed = nowMs - this.lockHoldStartMs;
        if (elapsed >= LOCK_HOLD_MS) {
          this._activateLock(this.lastMatchThumbs, nowMs);
          return { allHands: this.lastMatchThumbs, expired: false };
        }
        if (ol) {
          ol.progress = Math.max(0, Math.min(1, elapsed / LOCK_HOLD_MS));
          ol.charging = true;
        }
        return { allHands: [], expired: false };
      }

      if (this.lockHoldStartMs > 0 && nowMs - this.lastThumbsMatchMs <= LOCK_HOLD_GRACE_MS) {
        if (ol) ol.charging = true;
        return { allHands: [], expired: false };
      }

      this.lockHoldStartMs = 0;
      this.lastMatchThumbs = [];
      if (ol) {
        ol.progress = 0;
        ol.charging = false;
      }
      return { allHands: [], expired: false };
    }

    // Spatial + size continuity tracking for locked operator slots
    const maxJump = Math.max(260, stateWidth * 0.24);
    const usedIdx = new Set();
    const matched = [];
    const matchedIndices = new Array(this.lockedSlots.length).fill(-1);

    for (let sIdx = 0; sIdx < this.lockedSlots.length; sIdx++) {
      const slot = this.lockedSlots[sIdx];
      let bestIdx = -1;
      let bestDist = maxJump;
      for (let hIdx = 0; hIdx < nearHands.length; hIdx++) {
        if (usedIdx.has(hIdx)) continue;
        const cand = nearHands[hIdx];
        const ratio = cand.palmSpan / Math.max(1e-4, slot.palmSpan);
        if (ratio < 0.48 || ratio > 2.1) continue;
        const d = Math.hypot(cand.x - slot.x, cand.y - slot.y);
        if (d <= bestDist) {
          bestDist = d;
          bestIdx = hIdx;
        }
      }
      if (bestIdx !== -1) {
        usedIdx.add(bestIdx);
        matchedIndices[sIdx] = bestIdx;
        const chosen = nearHands[bestIdx];
        slot.x = chosen.x;
        slot.y = chosen.y;
        slot.palmSpan = chosen.palmSpan;
        slot.lastSeenMs = nowMs;
        matched.push(chosen);
      }
    }

    if (lockMode === 'double' && matched.length === 1 && this.lockedSlots.length === 2) {
      const missingIdx = matchedIndices[0] === -1 ? 0 : 1;
      const missingSlot = this.lockedSlots[missingIdx];
      const activeHand = matched[0];
      if (nowMs - missingSlot.lastSeenMs > 450) {
        const reJoin = nearHands
          .map((h, i) => ({ h, i }))
          .filter(({ h, i }) => !usedIdx.has(i) && h.palmSpan >= activeHand.palmSpan * 0.58)
          .sort((a, b) => b.h.palmSpan - a.h.palmSpan);
        if (reJoin.length > 0) {
          const chosen = reJoin[0].h;
          missingSlot.x = chosen.x;
          missingSlot.y = chosen.y;
          missingSlot.palmSpan = chosen.palmSpan;
          missingSlot.lastSeenMs = nowMs;
          matched.push(chosen);
        }
      }
    }

    if (matched.length > 0) {
      this.lastLockedSeenMs = nowMs;
      if (ol) {
        ol.lockedCount = matched.length;
        ol.idleRemainingMs = 0;
      }
      return { allHands: matched, expired: false };
    }

    const remaining = LOCK_IDLE_TIMEOUT_MS - (nowMs - this.lastLockedSeenMs);
    if (remaining <= 0) {
      return { allHands: [], expired: true };
    }
    if (ol) {
      ol.lockedCount = 0;
      ol.idleRemainingMs = remaining;
    }
    return { allHands: [], expired: false };
  }

  tickInterFrame(lockMode, anySlotAlive, nowMs) {
    const ol = this.state.operatorLock;
    if (lockMode !== 'off' && !this.lockActive && this.lockHoldStartMs > 0) {
      if (nowMs - this.lastThumbsMatchMs <= LOCK_HOLD_GRACE_MS) {
        const elapsed = nowMs - this.lockHoldStartMs;
        if (elapsed >= LOCK_HOLD_MS && this.lastMatchThumbs.length > 0) {
          this._activateLock(this.lastMatchThumbs, nowMs);
        } else if (ol) {
          ol.progress = Math.max(0, Math.min(1, elapsed / LOCK_HOLD_MS));
          ol.charging = true;
        }
      } else {
        this.lockHoldStartMs = 0;
        this.lastMatchThumbs = [];
        if (ol) {
          ol.progress = 0;
          ol.charging = false;
        }
      }
    }

    if (!anySlotAlive && lockMode !== 'off' && this.lockActive) {
      const remaining = LOCK_IDLE_TIMEOUT_MS - (nowMs - this.lastLockedSeenMs);
      if (remaining <= 0) {
        return true; // idle timeout expired -> caller calls resetOperatorLock()
      }
      if (ol) {
        ol.lockedCount = 0;
        ol.idleRemainingMs = remaining;
      }
    }
    return false;
  }
}
