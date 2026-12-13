import { COMPONENT_DEFS } from '../../config/components.js';
import { getNodeById } from '../../state.js';
import { getPinDef } from './graph.js';

export function evaluateNetwork(state) {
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
