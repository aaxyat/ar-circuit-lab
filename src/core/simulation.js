import {
  buildPinAdjacency,
  getPinSourceMap,
  getSharedSourceIds,
  isActivePowerSource,
  markPathWires,
  pinKey,
  setsEqual,
  traversePowerRail,
} from './sim/graph.js';
import { evaluateNetwork } from './sim/network.js';

const LOGIC_GATE_TYPES = new Set(['and_gate', 'or_gate', 'not_gate', 'xor_gate']);

export function runSimulation(state) {
  for (const node of state.nodes) {
    node.sim.powered = false;
    node.sim.currentOk = false;
    node.sim.shorted = false;
    node.sim.overload = false;
    node.sim.networkLinked = false;
    node.sim.broadcastStorm = false;
    node.sim.signalHigh = false;
    node.sim.faultType = null;
  }
  for (const wire of state.wires) {
    wire.sim.activePower = false;
    wire.sim.activeNetwork = false;
    wire.sim.shorted = false;
    wire.sim.storm = false;
    wire.sim.flowDir = 0;
  }
  state.alerts = [];

  const sources = state.nodes.filter(isActivePowerSource);
  let activeTransistors = new Set();
  const gateSignalStates = new Map(); // nodeId -> Set<srcId> (present iff gate OUT is HIGH)
  const mcuSourceMap = new Map();
  const sensorSourceMap = new Map();

  let rawAdj = null;
  let fullAdj = null;
  let posReach = null;
  let gndReach = null;
  let fullPosSources = null;
  let fullGndSources = null;
  let healthyRawPosSources = null;
  let healthyRawGndSources = null;
  let sigReach = null;
  let sigSources = null;
  const shortedSourceIds = new Set();

  let hasReversePolarity = false;
  let hasOvervoltage = false;

  // Iterative fixed-point solver (handles cascaded logic gates & transistor switches)
  for (let pass = 0; pass < 6; pass++) {
    for (const node of state.nodes) {
      if (node.type !== 'battery_9v' && node.type !== 'solar_panel') {
        node.sim.powered = false;
        node.sim.signalHigh = false;
        node.sim.shorted = false;
        node.sim.overload = false;
        node.sim.faultType = null;
      }
    }
    sensorSourceMap.clear();
    mcuSourceMap.clear();
    hasReversePolarity = false;
    hasOvervoltage = false;

    rawAdj = buildPinAdjacency(state, {
      allowResistors: false,
      allowButtons: true,
      activeTransistors,
    });
    fullAdj = buildPinAdjacency(state, {
      allowResistors: true,
      allowButtons: true,
      activeTransistors,
    });

    // 1. Direct Battery / Source Short (+ connected directly to - of the SAME source)
    const rawAllPosSources = getPinSourceMap(
      rawAdj,
      sources.map((s) => ({ key: pinKey(s.id, '+'), srcId: s.id }))
    );
    shortedSourceIds.clear();
    for (const src of sources) {
      const minusKey = pinKey(src.id, '-');
      if (rawAllPosSources.get(minusKey)?.has(src.id)) {
        shortedSourceIds.add(src.id);
        src.sim.overload = true;
        src.sim.faultType = 'battery_short';
        const srcReach = traversePowerRail(rawAdj, [pinKey(src.id, '+')]);
        const hit = srcReach.get(minusKey);
        if (hit) {
          markPathWires(state, hit.wires, srcReach, false, 'shorted');
        }
      }
    }

    const healthySources = sources.filter((s) => !shortedSourceIds.has(s.id));
    const posSeeds = healthySources.map((s) => pinKey(s.id, '+'));
    const gndSeeds = healthySources.map((s) => pinKey(s.id, '-'));
    const posSeedItems = healthySources.map((s) => ({ key: pinKey(s.id, '+'), srcId: s.id }));
    const gndSeedItems = healthySources.map((s) => ({ key: pinKey(s.id, '-'), srcId: s.id }));

    posReach = traversePowerRail(fullAdj, posSeeds);
    gndReach = traversePowerRail(fullAdj, gndSeeds);
    fullPosSources = getPinSourceMap(fullAdj, posSeedItems);
    fullGndSources = getPinSourceMap(fullAdj, gndSeedItems);
    healthyRawPosSources = getPinSourceMap(rawAdj, posSeedItems);
    healthyRawGndSources = getPinSourceMap(rawAdj, gndSeedItems);

    // 2. Sensors (PIR & Temp)
    for (const node of state.nodes) {
      if (node.type !== 'pir_sensor' && node.type !== 'temp_sensor') continue;
      const vccKey = pinKey(node.id, 'VCC');
      const gndKey = pinKey(node.id, 'GND');

      const revShared = getSharedSourceIds(fullPosSources.get(gndKey), fullGndSources.get(vccKey));
      if (revShared.length > 0) {
        node.sim.shorted = true;
        node.sim.faultType = 'reverse_polarity';
        hasReversePolarity = true;
        markPathWires(state, posReach.get(gndKey)?.wires, posReach, false, 'shorted');
        markPathWires(state, gndReach.get(vccKey)?.wires, gndReach, true, 'shorted');
        continue;
      }

      const shared = getSharedSourceIds(fullPosSources.get(vccKey), fullGndSources.get(gndKey));
      const pInfo = posReach.get(vccKey);
      const gInfo = gndReach.get(gndKey);
      if (shared.length > 0 && pInfo && gInfo) {
        node.sim.powered = true;
        node.sim.signalHigh = Boolean(node.state.active);
        sensorSourceMap.set(node.id, shared);
        markPathWires(state, pInfo.wires, posReach, false, 'activePower');
        markPathWires(state, gInfo.wires, gndReach, true, 'activePower');
      }
    }

    // 3. Build Logic Signal Reachability (Healthy sources + active sensors + active MCUs + active Gates)
    const sigSeedKeys = [...posSeeds];
    const sigSeedItems = [...posSeedItems];

    for (const node of state.nodes) {
      if ((node.type === 'pir_sensor' || node.type === 'temp_sensor') && node.sim.signalHigh) {
        const k = pinKey(node.id, 'SIG');
        sigSeedKeys.push(k);
        for (const srcId of sensorSourceMap.get(node.id) || []) {
          sigSeedItems.push({ key: k, srcId });
        }
      }
    }
    for (const [gateId, gateSrcs] of gateSignalStates) {
      const k = pinKey(gateId, 'OUT');
      sigSeedKeys.push(k);
      for (const srcId of gateSrcs) {
        sigSeedItems.push({ key: k, srcId });
      }
    }

    sigReach = traversePowerRail(fullAdj, sigSeedKeys);
    sigSources = getPinSourceMap(fullAdj, sigSeedItems);

    // 4. Microcontrollers (Arduino Uno & Raspberry Pi)
    for (const node of state.nodes) {
      if (node.type !== 'arduino_uno' && node.type !== 'raspberry_pi') continue;
      const vKey = pinKey(node.id, node.type === 'arduino_uno' ? 'VIN' : 'PWR');
      const gKey = pinKey(node.id, 'GND');

      const revShared = getSharedSourceIds(fullPosSources.get(gKey), fullGndSources.get(vKey));
      if (revShared.length > 0) {
        node.sim.shorted = true;
        node.sim.faultType = 'reverse_polarity';
        hasReversePolarity = true;
        markPathWires(state, posReach.get(gKey)?.wires, posReach, false, 'shorted');
        markPathWires(state, gndReach.get(vKey)?.wires, gndReach, true, 'shorted');
        continue;
      }

      const shared = getSharedSourceIds(fullPosSources.get(vKey), fullGndSources.get(gKey));
      const pInfo = posReach.get(vKey);
      const gInfo = gndReach.get(gKey);
      if (shared.length === 0 || !pInfo || !gInfo) continue;

      if ((healthyRawPosSources.get(vKey)?.size || 0) >= 2) {
        node.sim.overload = true;
        node.sim.faultType = 'overvoltage';
        hasOvervoltage = true;
        markPathWires(state, pInfo.wires, posReach, false, 'shorted');
        markPathWires(state, gInfo.wires, gndReach, true, 'shorted');
        continue;
      }

      node.sim.powered = true;
      mcuSourceMap.set(node.id, shared);
      markPathWires(state, pInfo.wires, posReach, false, 'activePower');
      markPathWires(state, gInfo.wires, gndReach, true, 'activePower');

      if (node.type === 'arduino_uno') {
        const a0Key = pinKey(node.id, 'A0_IN');
        const a0Connected = (fullAdj.get(a0Key) || []).length > 0;
        const sigInfo = sigReach.get(a0Key);
        const sigShared = getSharedSourceIds(sigSources.get(a0Key), fullGndSources.get(gKey));
        if (!a0Connected || (sigInfo && sigShared.length > 0)) {
          node.sim.signalHigh = true;
          if (sigInfo) {
            markPathWires(state, sigInfo.wires, sigReach, false, 'activePower');
          }
        }
      } else {
        node.sim.signalHigh = true;
      }
    }

    // Re-seed logic reachability with powered MCUs' D9_OUT / GPIO pins
    const logicSeedKeys = [...sigSeedKeys];
    const logicSeedItems = [...sigSeedItems];
    for (const node of state.nodes) {
      if (!node.sim.signalHigh) continue;
      if (node.type === 'arduino_uno' || node.type === 'raspberry_pi') {
        const outKey = pinKey(node.id, node.type === 'arduino_uno' ? 'D9_OUT' : 'GPIO');
        logicSeedKeys.push(outKey);
        for (const srcId of mcuSourceMap.get(node.id) || []) {
          logicSeedItems.push({ key: outKey, srcId });
        }
      }
    }
    const logicReach = traversePowerRail(fullAdj, logicSeedKeys);
    const logicSources = getPinSourceMap(fullAdj, logicSeedItems);

    const readLogicPin = (key) => {
      const info = logicReach.get(key);
      const srcs = logicSources.get(key);
      const high = Boolean(info && srcs && srcs.size > 0);
      return { high, info, srcs };
    };

    // 5. Evaluate Logic Gates & NPN Transistors
    const nextGateStates = new Map();
    const nextActiveTransistors = new Set();

    for (const node of state.nodes) {
      if (node.type === 'and_gate' || node.type === 'or_gate' || node.type === 'xor_gate') {
        const a = readLogicPin(pinKey(node.id, 'A'));
        const b = readLogicPin(pinKey(node.id, 'B'));
        if (a.high) markPathWires(state, a.info.wires, logicReach, false, 'activePower');
        if (b.high) markPathWires(state, b.info.wires, logicReach, false, 'activePower');

        let outHigh = false;
        if (node.type === 'and_gate') outHigh = a.high && b.high;
        else if (node.type === 'or_gate') outHigh = a.high || b.high;
        else outHigh = a.high !== b.high;

        node.sim.signalHigh = outHigh;
        node.sim.powered = a.high || b.high;
        if (outHigh) {
          const union = new Set([...(a.srcs || []), ...(b.srcs || [])]);
          nextGateStates.set(node.id, union);
        }
      } else if (node.type === 'not_gate') {
        const vccKey = pinKey(node.id, 'VCC');
        const gndKey = pinKey(node.id, 'GND');

        const revShared = getSharedSourceIds(fullPosSources.get(gndKey), fullGndSources.get(vccKey));
        if (revShared.length > 0) {
          node.sim.shorted = true;
          node.sim.faultType = 'reverse_polarity';
          hasReversePolarity = true;
          markPathWires(state, posReach.get(gndKey)?.wires, posReach, false, 'shorted');
          markPathWires(state, gndReach.get(vccKey)?.wires, gndReach, true, 'shorted');
          continue;
        }

        const shared = getSharedSourceIds(fullPosSources.get(vccKey), fullGndSources.get(gndKey));
        const pInfo = posReach.get(vccKey);
        const gInfo = gndReach.get(gndKey);
        if (shared.length > 0 && pInfo && gInfo) {
          node.sim.powered = true;
          markPathWires(state, pInfo.wires, posReach, false, 'activePower');
          markPathWires(state, gInfo.wires, gndReach, true, 'activePower');

          const inp = readLogicPin(pinKey(node.id, 'IN'));
          if (inp.high) markPathWires(state, inp.info.wires, logicReach, false, 'activePower');
          node.sim.signalHigh = !inp.high;
          if (node.sim.signalHigh) {
            nextGateStates.set(node.id, new Set(shared));
          }
        }
      } else if (node.type === 'npn_transistor') {
        const b = readLogicPin(pinKey(node.id, 'B'));
        node.sim.signalHigh = b.high;
        node.sim.powered = b.high;
        if (b.high) {
          nextActiveTransistors.add(node.id);
          markPathWires(state, b.info.wires, logicReach, false, 'activePower');
        }
      }
    }

    // Check convergence
    let converged = setsEqual(activeTransistors, nextActiveTransistors);
    if (converged) {
      if (gateSignalStates.size !== nextGateStates.size) {
        converged = false;
      } else {
        for (const [gid, gset] of nextGateStates) {
          if (!gateSignalStates.has(gid) || !setsEqual(gateSignalStates.get(gid), gset)) {
            converged = false;
            break;
          }
        }
      }
    }

    activeTransistors = nextActiveTransistors;
    gateSignalStates.clear();
    for (const [gid, gset] of nextGateStates) {
      gateSignalStates.set(gid, gset);
    }
    if (converged) break;
  }

  if (shortedSourceIds.size > 0) {
    state.alerts.push({
      type: 'overload',
      message: 'BATTERY SHORT! Direct + to - Overload',
    });
  }

  // Recompute final current-limited output reachability from powered MCUs + active Logic Gates
  const mcuOutSeeds = [];
  const mcuOutSeedItems = [];
  for (const node of state.nodes) {
    if (!node.sim.signalHigh) continue;
    if (node.type === 'arduino_uno' || node.type === 'raspberry_pi') {
      const outKey = pinKey(node.id, node.type === 'arduino_uno' ? 'D9_OUT' : 'GPIO');
      mcuOutSeeds.push(outKey);
      for (const srcId of mcuSourceMap.get(node.id) || []) {
        mcuOutSeedItems.push({ key: outKey, srcId });
      }
    } else if (LOGIC_GATE_TYPES.has(node.type)) {
      const outKey = pinKey(node.id, 'OUT');
      mcuOutSeeds.push(outKey);
      for (const srcId of gateSignalStates.get(node.id) || []) {
        mcuOutSeedItems.push({ key: outKey, srcId });
      }
    }
  }
  const mcuReach = traversePowerRail(fullAdj, mcuOutSeeds);
  const mcuOutSources = getPinSourceMap(fullAdj, mcuOutSeedItems);

  // 6. Outputs (LED Bulb, DC Motor, Piezo Buzzer)
  let hasLedShort = false;
  for (const node of state.nodes) {
    if (node.type !== 'led_bulb' && node.type !== 'dc_motor' && node.type !== 'piezo_buzzer') {
      continue;
    }

    const pKey = pinKey(node.id, '+');
    const nKey = pinKey(node.id, '-');
    const pInfo = posReach.get(pKey);
    const mInfo = mcuReach.get(pKey);
    const gInfo = gndReach.get(nKey);

    if (node.type === 'led_bulb') {
      const revPosShared = getSharedSourceIds(fullPosSources.get(nKey), fullGndSources.get(pKey));
      const revMcuShared = getSharedSourceIds(mcuOutSources.get(nKey), fullGndSources.get(pKey));
      if (revPosShared.length > 0 || revMcuShared.length > 0) {
        const revPInfo = posReach.get(nKey) || mcuReach.get(nKey);
        const revReach = posReach.has(nKey) ? posReach : mcuReach;
        const revGInfo = gndReach.get(pKey);
        node.sim.shorted = true;
        node.sim.faultType = 'reverse_polarity';
        hasReversePolarity = true;
        markPathWires(state, revPInfo?.wires, revReach, false, 'shorted');
        markPathWires(state, revGInfo?.wires, gndReach, true, 'shorted');
        continue;
      }
    }

    const posShared = getSharedSourceIds(fullPosSources.get(pKey), fullGndSources.get(nKey));
    const mcuShared = getSharedSourceIds(mcuOutSources.get(pKey), fullGndSources.get(nKey));
    const hasClosedLoop =
      (posShared.length > 0 && pInfo && gInfo) || (mcuShared.length > 0 && mInfo && gInfo);
    if (!hasClosedLoop) continue;

    const viaCurrentLimited = mcuShared.length > 0 && posShared.length === 0;
    const hasResistor = Boolean(pInfo?.hasResistor || mInfo?.hasResistor || gInfo.hasResistor);
    const rawBypassShared = getSharedSourceIds(
      healthyRawPosSources.get(pKey),
      healthyRawGndSources.get(nKey)
    );

    if ((healthyRawPosSources.get(pKey)?.size || 0) >= 2 && !hasResistor) {
      node.sim.overload = true;
      node.sim.faultType = 'overvoltage';
      hasOvervoltage = true;
      markPathWires(state, pInfo?.wires, posReach, false, 'shorted');
      markPathWires(state, gInfo.wires, gndReach, true, 'shorted');
    } else if (
      node.type === 'led_bulb' &&
      (!hasResistor || rawBypassShared.length > 0) &&
      !viaCurrentLimited
    ) {
      node.sim.shorted = true;
      node.sim.faultType = 'led_short';
      hasLedShort = true;
      markPathWires(state, pInfo?.wires, posReach, false, 'shorted');
      markPathWires(state, gInfo.wires, gndReach, true, 'shorted');
    } else {
      node.sim.powered = true;
      node.sim.currentOk = true;
      if (mInfo && mcuShared.length > 0) {
        markPathWires(state, mInfo.wires, mcuReach, false, 'activePower');
      }
      if (pInfo && posShared.length > 0) {
        markPathWires(state, pInfo.wires, posReach, false, 'activePower');
      }
      markPathWires(state, gInfo.wires, gndReach, true, 'activePower');
    }
  }

  for (const node of state.nodes) {
    if (node.type === 'resistor_220') {
      node.sim.powered = state.wires.some(
        (w) =>
          w.sim.activePower &&
          ((w.fromNodeId === node.id && (w.fromPinId === 'A' || w.fromPinId === 'B')) ||
            (w.toNodeId === node.id && (w.toPinId === 'A' || w.toPinId === 'B')))
      );
    }
  }

  if (hasLedShort) {
    state.alerts.push({
      type: 'short',
      message: 'SHORT CIRCUIT! Add a Resistor',
    });
  }
  if (hasReversePolarity) {
    state.alerts.push({
      type: 'reverse',
      message: 'REVERSE POLARITY! Swap + and -',
    });
  }
  if (hasOvervoltage) {
    state.alerts.push({
      type: 'overvoltage',
      message: 'OVERVOLTAGE! Too many power sources — remove one',
    });
  }

  // 7. Networking Graph (ETH pins)
  evaluateNetwork(state);
}
