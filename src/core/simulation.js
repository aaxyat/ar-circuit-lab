import { COMPONENT_DEFS } from '../config/components.js';
import { getNodeById } from '../state.js';

const LOGIC_GATE_TYPES = new Set(['and_gate', 'or_gate', 'not_gate', 'xor_gate']);

function pinKey(nodeId, pinId) {
  return `${nodeId}::${pinId}`;
}

function getPinDef(node, pinId) {
  const def = COMPONENT_DEFS[node.type];
  return def ? def.pins.find((p) => p.id === pinId) : null;
}

function isActivePowerSource(node) {
  if (node.type === 'battery_9v') return true;
  if (node.type === 'solar_panel') return Boolean(node.state.active);
  return false;
}

function buildPinAdjacency(
  state,
  { allowResistors = true, allowButtons = true, activeTransistors = null } = {}
) {
  const adj = new Map();
  const addEdge = (a, b, meta) => {
    if (!adj.has(a)) adj.set(a, []);
    adj.get(a).push({ to: b, ...meta });
  };

  for (const wire of state.wires) {
    const fromNode = getNodeById(wire.fromNodeId);
    const toNode = getNodeById(wire.toNodeId);
    if (!fromNode || !toNode) continue;
    const p1 = getPinDef(fromNode, wire.fromPinId);
    const p2 = getPinDef(toNode, wire.toPinId);
    // Ethernet ports never conduct DC power
    if (p1?.kind === 'eth' || p2?.kind === 'eth') continue;

    const k1 = pinKey(wire.fromNodeId, wire.fromPinId);
    const k2 = pinKey(wire.toNodeId, wire.toPinId);
    addEdge(k1, k2, { wireId: wire.id, isResistor: false });
    addEdge(k2, k1, { wireId: wire.id, isResistor: false });
  }

  for (const node of state.nodes) {
    if (allowButtons && node.type === 'push_button' && node.state.active) {
      const k1 = pinKey(node.id, 'IN');
      const k2 = pinKey(node.id, 'OUT');
      addEdge(k1, k2, { wireId: null, isResistor: false });
      addEdge(k2, k1, { wireId: null, isResistor: false });
    }
    if (allowResistors && node.type === 'resistor_220') {
      const k1 = pinKey(node.id, 'A');
      const k2 = pinKey(node.id, 'B');
      addEdge(k1, k2, { wireId: null, isResistor: true });
      addEdge(k2, k1, { wireId: null, isResistor: true });
    }
    if (activeTransistors && node.type === 'npn_transistor' && activeTransistors.has(node.id)) {
      const k1 = pinKey(node.id, 'C');
      const k2 = pinKey(node.id, 'E');
      addEdge(k1, k2, { wireId: null, isResistor: false });
      addEdge(k2, k1, { wireId: null, isResistor: false });
    }
  }

  return adj;
}

/**
 * Two-state BFS (with/without resistor traversed) over conductive pins.
 * Preserves true shortest hop distance (`dist`) from seeds so backtracking never
 * corrupts current flow direction.
 */
function traversePowerRail(adj, seedKeys) {
  const firstDist = new Map();
  const best = new Map(); // key -> { hasResistor, dist, wires }
  const seenState = new Set(); // `${key}::${hasResistor ? 1 : 0}`
  const queue = [];

  for (const k of seedKeys) {
    firstDist.set(k, 0);
    seenState.add(`${k}::0`);
    const info = { hasResistor: false, dist: 0, wires: new Set() };
    best.set(k, info);
    queue.push({ key: k, hasResistor: false, dist: 0, wires: info.wires });
  }

  while (queue.length > 0) {
    const cur = queue.shift();
    const edges = adj.get(cur.key) || [];
    for (const edge of edges) {
      const nextRes = cur.hasResistor || edge.isResistor;
      const stateKey = `${edge.to}::${nextRes ? 1 : 0}`;
      if (seenState.has(stateKey)) continue;
      seenState.add(stateKey);

      const nextDist = cur.dist + 1;
      if (!firstDist.has(edge.to)) {
        firstDist.set(edge.to, nextDist);
      }

      const nextWires = new Set(cur.wires);
      if (edge.wireId) nextWires.add(edge.wireId);

      const existing = best.get(edge.to);
      if (!existing || (nextRes && !existing.hasResistor)) {
        best.set(edge.to, {
          hasResistor: nextRes,
          dist: firstDist.get(edge.to),
          wires: nextWires,
        });
      }
      queue.push({ key: edge.to, hasResistor: nextRes, dist: nextDist, wires: nextWires });
    }
  }

  for (const [k, info] of best) {
    info.dist = firstDist.get(k);
  }
  return best;
}

/**
 * Marks wires on an active circuit path and sets conventional current flowDir
 * (1 = from -> to, -1 = to -> from).
 */
function markPathWires(state, wireIds, reachMap, reverse = false, field = 'activePower') {
  if (!wireIds) return;
  for (const wid of wireIds) {
    const w = state.wires.find((item) => item.id === wid);
    if (!w) continue;
    w.sim[field] = true;
    const fromInfo = reachMap.get(pinKey(w.fromNodeId, w.fromPinId));
    const toInfo = reachMap.get(pinKey(w.toNodeId, w.toPinId));
    if (fromInfo && toInfo && fromInfo.dist !== toInfo.dist) {
      if (!reverse) {
        w.sim.flowDir = fromInfo.dist < toInfo.dist ? 1 : -1;
      } else {
        w.sim.flowDir = fromInfo.dist > toInfo.dist ? 1 : -1;
      }
    } else if (!w.sim.flowDir) {
      w.sim.flowDir = 1;
    }
  }
}

function getPinSourceMap(adj, seedItems) {
  const map = new Map();
  const queue = [];

  for (const { key, srcId } of seedItems) {
    if (!map.has(key)) map.set(key, new Set());
    if (!map.get(key).has(srcId)) {
      map.get(key).add(srcId);
      queue.push({ key, srcId });
    }
  }

  while (queue.length > 0) {
    const cur = queue.shift();
    for (const edge of adj.get(cur.key) || []) {
      let set = map.get(edge.to);
      if (!set) {
        set = new Set();
        map.set(edge.to, set);
      }
      if (!set.has(cur.srcId)) {
        set.add(cur.srcId);
        queue.push({ key: edge.to, srcId: cur.srcId });
      }
    }
  }
  return map;
}

function getSharedSourceIds(setA, setB) {
  if (!setA || !setB) return [];
  const shared = [];
  for (const id of setA) {
    if (setB.has(id)) shared.push(id);
  }
  return shared;
}

function setsEqual(a, b) {
  if (a.size !== b.size) return false;
  for (const item of a) {
    if (!b.has(item)) return false;
  }
  return true;
}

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

function evaluateNetwork(state) {
  const ethNodes = new Set();
  const nodeAdj = new Map();

  for (const node of state.nodes) {
    const def = COMPONENT_DEFS[node.type];
    if (!def || !def.pins.some((p) => p.kind === 'eth')) continue;
    if (node.type === 'raspberry_pi' && !node.sim.powered) continue;
    ethNodes.add(node.id);
    nodeAdj.set(node.id, []);
  }

  for (const wire of state.wires) {
    const fromNode = getNodeById(wire.fromNodeId);
    const toNode = getNodeById(wire.toNodeId);
    if (!fromNode || !toNode) continue;
    if (!ethNodes.has(fromNode.id) || !ethNodes.has(toNode.id)) continue;
    const p1 = getPinDef(fromNode, wire.fromPinId);
    const p2 = getPinDef(toNode, wire.toPinId);
    if (p1?.kind === 'eth' && p2?.kind === 'eth') {
      nodeAdj.get(fromNode.id)?.push({ to: toNode.id, wire });
      if (fromNode.id !== toNode.id) {
        nodeAdj.get(toNode.id)?.push({ to: fromNode.id, wire });
      }
    }
  }

  const visited = new Set();
  let hasStorm = false;

  for (const startId of ethNodes) {
    if (visited.has(startId)) continue;

    const compNodes = new Set();
    const compWires = new Set();
    const queue = [startId];
    visited.add(startId);

    while (queue.length > 0) {
      const cur = queue.shift();
      compNodes.add(cur);
      for (const edge of nodeAdj.get(cur) || []) {
        compWires.add(edge.wire);
        if (!visited.has(edge.to)) {
          visited.add(edge.to);
          queue.push(edge.to);
        }
      }
    }

    if (compWires.size === 0) continue;

    let hasSelfLoop = false;
    let hasSwitchingDevice = false;
    for (const w of compWires) {
      if (w.fromNodeId === w.toNodeId) hasSelfLoop = true;
    }
    for (const nid of compNodes) {
      const n = getNodeById(nid);
      if (n && (n.type === 'network_switch' || n.type === 'wifi_router')) {
        hasSwitchingDevice = true;
      }
    }

    const hasCycle = hasSelfLoop || (hasSwitchingDevice && compWires.size >= compNodes.size);

    if (hasCycle) {
      hasStorm = true;
      for (const nid of compNodes) {
        const n = getNodeById(nid);
        if (n) {
          n.sim.broadcastStorm = true;
          n.sim.faultType = 'network_loop';
        }
      }
      for (const w of compWires) {
        w.sim.storm = true;
      }
    } else if (compNodes.size >= 2) {
      for (const nid of compNodes) {
        const n = getNodeById(nid);
        if (n) n.sim.networkLinked = true;
      }
      for (const w of compWires) {
        w.sim.activeNetwork = true;
      }
    }
  }

  if (hasStorm) {
    state.alerts.push({
      type: 'storm',
      message: 'BROADCAST STORM! Network Loop Detected',
    });
  }
}
