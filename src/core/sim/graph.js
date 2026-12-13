import { COMPONENT_DEFS } from '../../config/components.js';
import { getNodeById } from '../../state.js';

export function pinKey(nodeId, pinId) {
  return `${nodeId}::${pinId}`;
}

export function getPinDef(node, pinId) {
  const def = COMPONENT_DEFS[node.type];
  return def ? def.pins.find((p) => p.id === pinId) : null;
}

export function isActivePowerSource(node) {
  if (node.type === 'battery_9v') return true;
  if (node.type === 'solar_panel') return Boolean(node.state.active);
  return false;
}

export function buildPinAdjacency(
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
export function traversePowerRail(adj, seedKeys) {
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
export function markPathWires(state, wireIds, reachMap, reverse = false, field = 'activePower') {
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

export function getPinSourceMap(adj, seedItems) {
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

export function getSharedSourceIds(setA, setB) {
  if (!setA || !setB) return [];
  const shared = [];
  for (const id of setA) {
    if (setB.has(id)) shared.push(id);
  }
  return shared;
}

export function setsEqual(a, b) {
  if (a.size !== b.size) return false;
  for (const item of a) {
    if (!b.has(item)) return false;
  }
  return true;
}
