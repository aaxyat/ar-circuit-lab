export function emitExplosionBurst(state, node) {
  const density = state.settings?.particleDensity || 'high';
  if (density === 'off') return;
  const sparkCount = density === 'low' ? 10 : 22;
  const smokeCount = density === 'low' ? 4 : 9;

  for (let i = 0; i < sparkCount; i++) {
    const angle = (Math.PI * 2 * i) / sparkCount + (Math.random() - 0.5) * 0.35;
    const speed = 3.2 + Math.random() * 5.6;
    state.particles.push({
      kind: 'spark',
      x: node.x,
      y: node.y - 10,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 1.8,
      size: 3.5,
      life: 0.44 + Math.random() * 0.28,
      maxLife: 0.72,
    });
  }
  for (let i = 0; i < smokeCount; i++) {
    state.particles.push({
      kind: 'smoke',
      x: node.x + (Math.random() - 0.5) * 28,
      y: node.y - 18 + (Math.random() - 0.5) * 14,
      vx: (Math.random() - 0.5) * 1.5,
      vy: -1.4 - Math.random() * 1.1,
      size: 14 + Math.random() * 12,
      life: 1.15,
      maxLife: 1.15,
    });
  }
}

export function updateEffectsAndParticles(state, audio, nowMs, dtSec) {
  const density = state.settings?.particleDensity || 'high';
  const particlesOff = density === 'off';
  const rateScale = particlesOff ? 0 : density === 'low' ? 0.5 : 1.25;
  const maxParticles = particlesOff ? 0 : density === 'low' ? 45 : 240;
  let maxStormStress = 0;

  for (const node of state.nodes) {
    if (node.type === 'dc_motor') {
      if (node.sim.faultType === 'overvoltage' && !node.sim.blown) {
        node.sim.fanAngle = (node.sim.fanAngle + dtSec * 38) % (Math.PI * 2);
      } else if (node.sim.powered) {
        node.sim.fanAngle = (node.sim.fanAngle + dtSec * 14) % (Math.PI * 2);
      }
    }

    if (node.type === 'piezo_buzzer' && node.sim.powered) {
      audio.playBuzzerPulse(nowMs);
      if (!particlesOff && Math.random() < 0.08 * rateScale) {
        state.particles.push({
          kind: 'wave',
          x: node.x,
          y: node.y - 4,
          vx: 0,
          vy: 0,
          size: 36,
          life: 0.7,
          maxLife: 0.7,
        });
      }
    }

    const isFaulted = node.sim.shorted || node.sim.overload || node.sim.broadcastStorm;
    if (isFaulted) {
      const prevStress = node.sim.stress;
      node.sim.stress = Math.min(1, node.sim.stress + dtSec / 3.0);

      if (node.sim.broadcastStorm) {
        maxStormStress = Math.max(maxStormStress, node.sim.stress);
      }

      if (node.sim.stress >= 1.0 && !node.sim.blown) {
        node.sim.blown = true;
        if (node.sim.shorted || node.sim.overload) {
          emitExplosionBurst(state, node);
          audio.playShortCircuitZap(nowMs);
        } else if (node.sim.broadcastStorm) {
          audio.playStormAlert(nowMs);
        }
      }

      if (node.sim.shorted || node.sim.overload) {
        const s = node.sim.stress;
        const smokeRate = (s < 0.45 ? 0.08 : s < 1.0 ? 0.25 : 0.22) * rateScale;
        const sparkRate = (s < 0.45 ? 0 : s < 1.0 ? 0.18 : 0.42) * rateScale;

        if (s >= 0.6 && prevStress < 1.0) {
          audio.playShortCircuitZap(nowMs);
        } else if (s >= 1.0) {
          audio.playShortCircuitZap(nowMs);
        }

        if (!particlesOff && Math.random() < sparkRate) {
          const angle = Math.random() * Math.PI * 2;
          const speed = 2.0 + Math.random() * 4.4;
          state.particles.push({
            kind: 'spark',
            x: node.x + (Math.random() - 0.5) * 28,
            y: node.y - 12 + (Math.random() - 0.5) * 20,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed - 1.5,
            size: 3,
            life: 0.35 + Math.random() * 0.25,
            maxLife: 0.6,
          });
        }
        if (!particlesOff && Math.random() < smokeRate) {
          state.particles.push({
            kind: 'smoke',
            x: node.x + (Math.random() - 0.5) * 22,
            y: node.y - 24,
            vx: (Math.random() - 0.5) * 0.8,
            vy: -1.0 - Math.random() * 0.8,
            size: 9 + Math.random() * 10,
            life: 1.0,
            maxLife: 1.0,
          });
        }
      }
    } else if (node.sim.stress > 0) {
      node.sim.stress = Math.max(0, node.sim.stress - dtSec * 0.65);
      if (node.sim.stress === 0) {
        node.sim.blown = false;
      }
    }
  }

  if (maxStormStress >= 0.7 && state.alerts.some((a) => a.type === 'storm')) {
    audio.playStormAlert(nowMs);
  }

  if (particlesOff) {
    state.particles.length = 0;
    return;
  }

  let writeIdx = 0;
  for (let i = 0; i < state.particles.length; i++) {
    const p = state.particles[i];
    p.x += p.vx;
    p.y += p.vy;
    if (p.kind === 'spark') p.vy += 0.18;
    p.life -= dtSec;
    if (p.life > 0) {
      state.particles[writeIdx++] = p;
    }
  }
  state.particles.length = Math.min(writeIdx, maxParticles);
}
