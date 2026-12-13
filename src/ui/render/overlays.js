import { HUD_HEIGHT } from '../../state.js';

export function drawCursor(ctx, state) {
  if (state.twoHand.active && state.twoHand.bothPinching) {
    return;
  }

  for (const c of state.hands) {
    if (!c.visible) continue;

    ctx.save();
    const isSecondary = c.id === 1;
    const wiringOpen = c.interaction.mode === 'pull-wire' && !c.pinching;
    const scrollingTray = !c.pinching && state.tray.scrollZoneDir !== 0;
    const radius = c.pinching ? 10 : 16;
    const baseOpenColor = isSecondary ? '#67e8f9' : '#eceef1';
    const baseGrabColor = isSecondary ? '#22d3ee' : '#f59e0b';
    const color = c.pinching
      ? baseGrabColor
      : wiringOpen
      ? '#38d9a9'
      : scrollingTray
      ? '#f59e0b'
      : baseOpenColor;

    if (state.settings?.glowEffects) {
      ctx.shadowColor = color;
      ctx.shadowBlur = 8;
    }
    ctx.beginPath();
    ctx.arc(c.x, c.y, radius, 0, Math.PI * 2);
    ctx.strokeStyle = color;
    ctx.lineWidth = c.pinching || wiringOpen ? 2.5 : 1.5;
    ctx.stroke();
    ctx.shadowBlur = 0;

    if (!c.pinching && c.pinchReadiness > 0.08) {
      ctx.beginPath();
      ctx.arc(
        c.x,
        c.y,
        radius + 4,
        -Math.PI / 2,
        -Math.PI / 2 + Math.PI * 2 * c.pinchReadiness
      );
      ctx.strokeStyle = baseGrabColor;
      ctx.lineWidth = 2.2;
      ctx.stroke();
    }

    ctx.strokeStyle = color;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(c.x - 4, c.y);
    ctx.lineTo(c.x + 4, c.y);
    ctx.moveTo(c.x, c.y - 4);
    ctx.lineTo(c.x, c.y + 4);
    ctx.stroke();

    if (c.source === 'hand' || wiringOpen) {
      const label = c.pinching
        ? 'Grab'
        : wiringOpen
        ? 'Wire'
        : scrollingTray
        ? 'Scroll'
        : 'Open';
      ctx.fillStyle = c.pinching
        ? baseGrabColor
        : wiringOpen
        ? '#38d9a9'
        : scrollingTray
        ? '#f59e0b'
        : isSecondary
        ? '#67e8f9'
        : '#8b949e';
      ctx.font = '500 10px ui-monospace, Menlo, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(label, c.x + 22, c.y + 4);
    }
    ctx.restore();
  }
}

export function drawOperatorLockOverlay(ctx, state, timeMs) {
  if (!state.tracker.cameraActive || state.tracker.mouseOnly || !state.tracker.gesturesEnabled) {
    return;
  }
  const ol = state.operatorLock;
  if (!ol || ol.mode === 'off' || ol.mode === 'biometric') return;

  const { width } = state;
  const glowOn = Boolean(state.settings?.glowEffects);
  const hasAlert = state.alerts && state.alerts.length > 0;
  const bannerY = hasAlert ? HUD_HEIGHT + 62 : HUD_HEIGHT + 16;

  ctx.save();

  if (!ol.locked) {
    const pct = Math.round(ol.progress * 100);
    const pillColor = ol.progress > 0.7 ? '#38d9a9' : '#22d3ee';
    const text = ol.charging
      ? `LOCKING OPERATOR  ${pct}%`
      : ol.mode === 'double'
      ? 'OPERATOR STANDBY  //  Hold 👍👍 for 1s to claim control'
      : 'OPERATOR STANDBY  //  Hold 👍 for 1s to claim control';

    ctx.font = '600 11.5px "IBM Plex Mono", ui-monospace, Menlo, monospace';
    const textW = ctx.measureText(text).width;
    const pillW = Math.min(width - 320, Math.max(280, textW + 36));
    const pillH = ol.charging ? 34 : 28;
    const pillX = (width - pillW) * 0.5;

    if (glowOn && ol.charging) {
      ctx.shadowColor = pillColor;
      ctx.shadowBlur = 12;
    }
    ctx.beginPath();
    ctx.roundRect(pillX, bannerY, pillW, pillH, 7);
    ctx.fillStyle = 'rgba(11, 18, 28, 0.90)';
    ctx.fill();
    ctx.lineWidth = ol.charging ? 1.6 : 1.1;
    ctx.strokeStyle = ol.charging ? pillColor : 'rgba(56, 189, 248, 0.45)';
    ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.fillStyle = ol.charging ? pillColor : '#bae6fd';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, width * 0.5, bannerY + (ol.charging ? 14 : 14.5));

    if (ol.charging) {
      const barPad = 10;
      const barW = (pillW - barPad * 2) * ol.progress;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.fillRect(pillX + barPad, bannerY + pillH - 7, pillW - barPad * 2, 3);
      ctx.fillStyle = pillColor;
      ctx.fillRect(pillX + barPad, bannerY + pillH - 7, barW, 3);
    }

    const hands = ol.chargingHands || [];
    const thumbsHands = hands.filter((h) => h.thumbsUp);

    if (ol.mode === 'double' && thumbsHands.length >= 2) {
      const a = thumbsHands[0];
      const b = thumbsHands[1];
      ctx.save();
      ctx.setLineDash([7, 6]);
      ctx.lineDashOffset = -timeMs * 0.06;
      ctx.strokeStyle = pillColor;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.setLineDash([]);

      const mx = (a.x + b.x) * 0.5;
      const my = (a.y + b.y) * 0.5;
      ctx.translate(mx, my);
      ctx.rotate(timeMs * 0.003);
      ctx.strokeStyle = pillColor;
      ctx.lineWidth = 1.6;
      ctx.strokeRect(-9, -9, 18, 18);
      ctx.restore();
    }

    for (const hand of hands) {
      if (hand.thumbsUp) {
        const r = 46 - ol.progress * 10;
        const rot = timeMs * 0.004;

        ctx.save();
        if (glowOn) {
          ctx.shadowColor = pillColor;
          ctx.shadowBlur = 12;
        }
        ctx.setLineDash([8, 6]);
        ctx.strokeStyle = ol.charging ? 'rgba(103, 232, 249, 0.72)' : 'rgba(56, 189, 248, 0.5)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(hand.x, hand.y, r - 8, rot, rot + Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(hand.x, hand.y, r, 0, Math.PI * 2);
        ctx.stroke();

        if (ol.progress > 0.02) {
          ctx.strokeStyle = pillColor;
          ctx.lineWidth = 3.4;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.arc(hand.x, hand.y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ol.progress);
          ctx.stroke();
        }
        ctx.shadowBlur = 0;

        const box = r + 7;
        const tick = 8;
        ctx.strokeStyle = pillColor;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(hand.x - box, hand.y - box + tick);
        ctx.lineTo(hand.x - box, hand.y - box);
        ctx.lineTo(hand.x - box + tick, hand.y - box);
        ctx.moveTo(hand.x + box - tick, hand.y - box);
        ctx.lineTo(hand.x + box, hand.y - box);
        ctx.lineTo(hand.x + box, hand.y - box + tick);
        ctx.moveTo(hand.x + box, hand.y + box - tick);
        ctx.lineTo(hand.x + box, hand.y + box);
        ctx.lineTo(hand.x + box - tick, hand.y + box);
        ctx.moveTo(hand.x - box + tick, hand.y + box);
        ctx.lineTo(hand.x - box, hand.y + box);
        ctx.lineTo(hand.x - box, hand.y + box - tick);
        ctx.stroke();

        const tag =
          ol.mode === 'double' && thumbsHands.length < 2
            ? '👍 1/2 — RAISE SECOND THUMB'
            : `👍 LOCKING ${pct}%`;
        ctx.fillStyle = pillColor;
        ctx.font = '600 10.5px ui-monospace, Menlo, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'alphabetic';
        ctx.fillText(tag, hand.x, hand.y - r - 12);
        ctx.restore();
      } else {
        ctx.save();
        ctx.setLineDash([4, 5]);
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.55)';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.arc(hand.x, hand.y, 26, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(245, 158, 11, 0.85)';
        ctx.font = '600 10px ui-monospace, Menlo, monospace';
        ctx.textAlign = 'center';
        ctx.fillText('👍 HOLD THUMBS UP', hand.x, hand.y - 34);
        ctx.restore();
      }
    }

    ctx.restore();
    return;
  }

  // Lock-In Shockwave Burst Animation (1.2s)
  const lockAge = timeMs - (ol.lockedAtMs || 0);
  if (ol.lockedAtMs > 0 && lockAge >= 0 && lockAge <= 1200) {
    const u = lockAge / 1200;
    const easeOut = 1 - Math.pow(1 - u, 3);
    const fade = 1 - Math.max(0, (u - 0.55) / 0.45);

    for (const pt of ol.lockOriginHands || []) {
      const r1 = 22 + easeOut * 125;
      const r2 = 16 + easeOut * 82;

      ctx.save();
      if (glowOn) {
        ctx.shadowColor = '#38d9a9';
        ctx.shadowBlur = 14 * fade;
      }
      ctx.strokeStyle = `rgba(56, 217, 169, ${0.88 * fade})`;
      ctx.lineWidth = Math.max(0.8, 3 * fade);
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, r1, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = `rgba(103, 232, 249, ${0.8 * fade})`;
      ctx.lineWidth = Math.max(0.6, 2 * fade);
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, r2, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = `rgba(103, 232, 249, ${0.9 * fade})`;
      ctx.lineWidth = 2;
      for (let i = 0; i < 8; i++) {
        const a = (Math.PI * 2 * i) / 8 + u * 0.4;
        const inner = r2;
        const outer = r2 + 16 * fade;
        ctx.beginPath();
        ctx.moveTo(pt.x + Math.cos(a) * inner, pt.y + Math.sin(a) * inner);
        ctx.lineTo(pt.x + Math.cos(a) * outer, pt.y + Math.sin(a) * outer);
        ctx.stroke();
      }
      ctx.restore();
    }

    const bannerText = 'OPERATOR LOCKED  //  CONTROL ACTIVE';
    ctx.font = '700 12px "IBM Plex Mono", ui-monospace, Menlo, monospace';
    const bw = ctx.measureText(bannerText).width + 44;
    const bh = 32;
    const bx = (width - bw) * 0.5;
    ctx.save();
    if (glowOn) {
      ctx.shadowColor = '#38d9a9';
      ctx.shadowBlur = 14 * fade;
    }
    ctx.beginPath();
    ctx.roundRect(bx, bannerY, bw, bh, 7);
    ctx.fillStyle = `rgba(10, 28, 26, ${0.9 * fade})`;
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = `rgba(56, 217, 169, ${0.92 * fade})`;
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = `rgba(167, 243, 208, ${0.98 * fade})`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(bannerText, width * 0.5, bannerY + bh * 0.5);
    ctx.restore();
  } else if (ol.idleRemainingMs > 0 && ol.idleRemainingMs < 2400) {
    const secs = (ol.idleRemainingMs / 1000).toFixed(1);
    const pauseText = `OPERATOR PAUSED · Unlocking in ${secs}s`;
    ctx.font = '600 11px "IBM Plex Mono", ui-monospace, Menlo, monospace';
    const pw = ctx.measureText(pauseText).width + 28;
    const px = (width - pw) * 0.5;
    ctx.beginPath();
    ctx.roundRect(px, bannerY, pw, 26, 6);
    ctx.fillStyle = 'rgba(24, 20, 12, 0.88)';
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.72)';
    ctx.stroke();
    ctx.fillStyle = '#fbbf24';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(pauseText, width * 0.5, bannerY + 13);
  }

  ctx.restore();
}
