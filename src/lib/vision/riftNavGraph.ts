import type { ParticipantTrackPoint, Point2D } from './visionTypes';
import { distance2D } from './visionZones';

interface NavNode {
  id: string;
  x: number;
  y: number;
  neighbors: string[];
}

/**
 * Canonical Summoner's Rift walkable corridor graph in Riot 0..15000 world coordinates.
 * Covers both bases & gates, all 3 lanes (with outer corners), full river corridor,
 * and all 4 jungle quadrant camp paths so champions walk along real lanes/roads
 * instead of cutting straight through solid walls.
 */
const NAV_NODES: NavNode[] = [
  // --- BLUE BASE ---
  { id: 'b_fountain', x: 420, y: 420, neighbors: ['b_nexus'] },
  { id: 'b_nexus', x: 1650, y: 1650, neighbors: ['b_fountain', 'b_gate_top', 'b_gate_mid', 'b_gate_bot'] },
  { id: 'b_gate_top', x: 1200, y: 4100, neighbors: ['b_nexus', 'b_top_t2', 'b_wolves'] },
  { id: 'b_gate_mid', x: 3650, y: 3650, neighbors: ['b_nexus', 'b_mid_t2', 'b_wolves', 'b_raptors'] },
  { id: 'b_gate_bot', x: 4100, y: 1200, neighbors: ['b_nexus', 'b_bot_t2', 'b_raptors'] },

  // --- RED BASE ---
  { id: 'r_fountain', x: 14320, y: 14360, neighbors: ['r_nexus'] },
  { id: 'r_nexus', x: 13200, y: 13200, neighbors: ['r_fountain', 'r_gate_top', 'r_gate_mid', 'r_gate_bot'] },
  { id: 'r_gate_top', x: 10700, y: 13650, neighbors: ['r_nexus', 'r_top_t2', 'r_raptors'] },
  { id: 'r_gate_mid', x: 11200, y: 11200, neighbors: ['r_nexus', 'r_mid_t2', 'r_raptors', 'r_wolves'] },
  { id: 'r_gate_bot', x: 13650, y: 10700, neighbors: ['r_nexus', 'r_bot_t2', 'r_wolves'] },

  // --- TOP LANE ---
  { id: 'b_top_t2', x: 1450, y: 6750, neighbors: ['b_gate_top', 'b_top_t1', 'b_wolves', 'b_gromp'] },
  { id: 'b_top_t1', x: 1100, y: 10300, neighbors: ['b_top_t2', 'top_corner', 'b_gromp', 'top_river_in'] },
  { id: 'top_corner', x: 1600, y: 13250, neighbors: ['b_top_t1', 'r_top_t1', 'top_river_in'] },
  { id: 'r_top_t1', x: 4400, y: 13800, neighbors: ['top_corner', 'r_top_t2', 'r_top_tri'] },
  { id: 'r_top_t2', x: 7900, y: 13450, neighbors: ['r_top_t1', 'r_gate_top', 'r_red', 'r_krugs'] },

  // --- MID LANE ---
  { id: 'b_mid_t2', x: 5050, y: 4850, neighbors: ['b_gate_mid', 'b_mid_t1', 'b_wolves', 'b_raptors'] },
  { id: 'b_mid_t1', x: 5850, y: 6400, neighbors: ['b_mid_t2', 'mid_center', 'b_mid_top_in', 'b_raptors'] },
  { id: 'mid_center', x: 7450, y: 7450, neighbors: ['b_mid_t1', 'r_mid_t1', 'river_top_mid', 'river_bot_mid'] },
  { id: 'r_mid_t1', x: 8950, y: 8500, neighbors: ['mid_center', 'r_mid_t2', 'r_mid_bot_in', 'r_raptors'] },
  { id: 'r_mid_t2', x: 9750, y: 10100, neighbors: ['r_mid_t1', 'r_gate_mid', 'r_wolves', 'r_raptors'] },

  // --- BOT LANE ---
  { id: 'b_bot_t2', x: 6900, y: 1480, neighbors: ['b_gate_bot', 'b_bot_t1', 'b_red', 'b_krugs'] },
  { id: 'b_bot_t1', x: 10500, y: 1050, neighbors: ['b_bot_t2', 'bot_corner', 'b_bot_tri'] },
  { id: 'bot_corner', x: 13250, y: 1600, neighbors: ['b_bot_t1', 'r_bot_t1', 'bot_river_in'] },
  { id: 'r_bot_t1', x: 13800, y: 4500, neighbors: ['bot_corner', 'r_bot_t2', 'r_gromp', 'bot_river_in'] },
  { id: 'r_bot_t2', x: 13450, y: 8150, neighbors: ['r_bot_t1', 'r_gate_bot', 'r_wolves', 'r_gromp'] },

  // --- RIVER CORRIDOR ---
  { id: 'top_river_in', x: 2650, y: 12100, neighbors: ['top_corner', 'b_top_t1', 'river_top_tri'] },
  { id: 'river_top_tri', x: 3750, y: 11100, neighbors: ['top_river_in', 'r_top_tri', 'river_baron', 'b_gromp'] },
  { id: 'river_baron', x: 4950, y: 9850, neighbors: ['river_top_tri', 'r_top_tri', 'river_top_mid', 'b_blue'] },
  { id: 'river_top_mid', x: 6150, y: 8750, neighbors: ['river_baron', 'mid_center', 'b_mid_top_in', 'r_raptors'] },
  { id: 'river_bot_mid', x: 8750, y: 6150, neighbors: ['mid_center', 'river_dragon', 'r_mid_bot_in', 'b_raptors'] },
  { id: 'river_dragon', x: 9950, y: 4950, neighbors: ['river_bot_mid', 'river_bot_tri', 'b_bot_tri', 'r_blue'] },
  { id: 'river_bot_tri', x: 11100, y: 3750, neighbors: ['river_dragon', 'b_bot_tri', 'bot_river_in', 'r_gromp'] },
  { id: 'bot_river_in', x: 12100, y: 2650, neighbors: ['river_bot_tri', 'bot_corner', 'r_bot_t1'] },

  // --- BLUE TOP-SIDE JUNGLE (Wolves / Blue / Gromp) ---
  { id: 'b_wolves', x: 3750, y: 6450, neighbors: ['b_gate_top', 'b_gate_mid', 'b_top_t2', 'b_mid_t2', 'b_blue'] },
  { id: 'b_blue', x: 3850, y: 7950, neighbors: ['b_wolves', 'b_gromp', 'b_mid_top_in', 'river_baron'] },
  { id: 'b_gromp', x: 2250, y: 8550, neighbors: ['b_blue', 'b_top_t2', 'b_top_t1', 'river_top_tri'] },
  { id: 'b_mid_top_in', x: 5250, y: 7450, neighbors: ['b_blue', 'b_mid_t1', 'river_top_mid'] },

  // --- BLUE BOT-SIDE JUNGLE (Raptors / Red / Krugs / Bot Tri) ---
  { id: 'b_raptors', x: 6950, y: 5350, neighbors: ['b_gate_mid', 'b_gate_bot', 'b_mid_t2', 'b_mid_t1', 'b_red', 'river_bot_mid'] },
  { id: 'b_red', x: 7800, y: 4050, neighbors: ['b_raptors', 'b_bot_t2', 'b_krugs', 'b_bot_tri'] },
  { id: 'b_krugs', x: 8450, y: 2700, neighbors: ['b_red', 'b_bot_t2', 'b_bot_tri'] },
  { id: 'b_bot_tri', x: 10350, y: 3050, neighbors: ['b_red', 'b_krugs', 'b_bot_t1', 'river_dragon', 'river_bot_tri'] },

  // --- RED TOP-SIDE JUNGLE (Raptors / Red / Krugs / Top Tri) ---
  { id: 'r_raptors', x: 7900, y: 9550, neighbors: ['r_gate_mid', 'r_gate_top', 'r_mid_t2', 'r_mid_t1', 'r_red', 'river_top_mid'] },
  { id: 'r_red', x: 7100, y: 10850, neighbors: ['r_raptors', 'r_top_t2', 'r_krugs', 'r_top_tri'] },
  { id: 'r_krugs', x: 6450, y: 12200, neighbors: ['r_red', 'r_top_t2', 'r_top_tri'] },
  { id: 'r_top_tri', x: 4550, y: 11850, neighbors: ['r_red', 'r_krugs', 'r_top_t1', 'river_baron', 'river_top_tri'] },

  // --- RED BOT-SIDE JUNGLE (Wolves / Blue / Gromp) ---
  { id: 'r_wolves', x: 11100, y: 8450, neighbors: ['r_gate_bot', 'r_gate_mid', 'r_bot_t2', 'r_mid_t2', 'r_blue'] },
  { id: 'r_blue', x: 11000, y: 6950, neighbors: ['r_wolves', 'r_gromp', 'r_mid_bot_in', 'river_dragon'] },
  { id: 'r_gromp', x: 12650, y: 6350, neighbors: ['r_blue', 'r_bot_t2', 'r_bot_t1', 'river_bot_tri'] },
  { id: 'r_mid_bot_in', x: 9650, y: 7450, neighbors: ['r_blue', 'r_mid_t1', 'river_bot_mid'] },
];

const NODE_BY_ID = new Map<string, NavNode>();
NAV_NODES.forEach((n) => NODE_BY_ID.set(n.id, n));

// Precompute symmetric undirected adjacency + edge lengths
const ADJACENCY = new Map<string, Array<{ id: string; cost: number }>>();
for (const n of NAV_NODES) {
  if (!ADJACENCY.has(n.id)) ADJACENCY.set(n.id, []);
}
for (const n of NAV_NODES) {
  for (const nbId of n.neighbors) {
    const nb = NODE_BY_ID.get(nbId);
    if (!nb) continue;
    const cost = distance2D(n, nb);
    const listA = ADJACENCY.get(n.id)!;
    if (!listA.some((e) => e.id === nb.id)) listA.push({ id: nb.id, cost });
    const listB = ADJACENCY.get(nb.id)!;
    if (!listB.some((e) => e.id === n.id)) listB.push({ id: n.id, cost });
  }
}

function findNearestNode(pt: Point2D): NavNode {
  let best = NAV_NODES[0];
  let bestDist = Infinity;
  for (const n of NAV_NODES) {
    const d = distance2D(pt, n);
    if (d < bestDist) {
      bestDist = d;
      best = n;
    }
  }
  return best;
}

/** A* shortest path between two graph node IDs */
function aStarNodePath(startId: string, goalId: string): NavNode[] {
  if (startId === goalId) {
    const n = NODE_BY_ID.get(startId);
    return n ? [n] : [];
  }
  const goal = NODE_BY_ID.get(goalId);
  if (!goal) return [];

  const open = new Set<string>([startId]);
  const cameFrom = new Map<string, string>();
  const gScore = new Map<string, number>([[startId, 0]]);
  const fScore = new Map<string, number>([
    [startId, distance2D(NODE_BY_ID.get(startId)!, goal)],
  ]);

  while (open.size > 0) {
    let currentId = '';
    let bestF = Infinity;
    for (const id of open) {
      const f = fScore.get(id) ?? Infinity;
      if (f < bestF) {
        bestF = f;
        currentId = id;
      }
    }
    if (!currentId) break;
    if (currentId === goalId) {
      const path: NavNode[] = [];
      let cur: string | undefined = currentId;
      while (cur) {
        const node = NODE_BY_ID.get(cur);
        if (node) path.push(node);
        cur = cameFrom.get(cur);
      }
      path.reverse();
      return path;
    }

    open.delete(currentId);
    const curG = gScore.get(currentId) ?? Infinity;
    const edges = ADJACENCY.get(currentId) ?? [];

    for (const edge of edges) {
      const tentativeG = curG + edge.cost;
      if (tentativeG < (gScore.get(edge.id) ?? Infinity)) {
        cameFrom.set(edge.id, currentId);
        gScore.set(edge.id, tentativeG);
        const nbNode = NODE_BY_ID.get(edge.id)!;
        fScore.set(edge.id, tentativeG + distance2D(nbNode, goal));
        open.add(edge.id);
      }
    }
  }
  return [];
}

/**
 * Computes a realistic walkable polyline from `from` to `to` along Summoner's Rift corridors.
 * Short local moves (<1600 units) stay direct; longer roams/walks route through lanes, river & jungle.
 */
export function findRiftWalkPath(from: Point2D, to: Point2D): Point2D[] {
  const directDist = distance2D(from, to);
  if (directDist < 1600) {
    return [from, to];
  }

  const startNode = findNearestNode(from);
  const endNode = findNearestNode(to);
  if (startNode.id === endNode.id) {
    return [from, to];
  }

  const nodePath = aStarNodePath(startNode.id, endNode.id);
  if (nodePath.length <= 1) {
    return [from, to];
  }

  // Convert to Point2D waypoints and trim start/end backtrack hooks
  const waypoints: Point2D[] = nodePath.map((n) => ({ x: n.x, y: n.y }));

  // If moving from `from` directly to waypoints[1] avoids backtracking through waypoints[0], trim waypoints[0]
  while (waypoints.length >= 2) {
    const d0 = distance2D(from, waypoints[0]);
    const d01 = distance2D(waypoints[0], waypoints[1]);
    const d1 = distance2D(from, waypoints[1]);
    if (d1 < d0 + d01 * 0.85 && d1 < 2900) {
      waypoints.shift();
    } else {
      break;
    }
  }

  // Same trim on the destination end
  while (waypoints.length >= 2) {
    const lastIdx = waypoints.length - 1;
    const dLast = distance2D(to, waypoints[lastIdx]);
    const dPrevLast = distance2D(waypoints[lastIdx - 1], waypoints[lastIdx]);
    const dPrev = distance2D(to, waypoints[lastIdx - 1]);
    if (dPrev < dLast + dPrevLast * 0.85 && dPrev < 2900) {
      waypoints.pop();
    } else {
      break;
    }
  }

  // Remove any waypoint essentially identical to `from` or `to`
  const filtered = waypoints.filter(
    (wp) => distance2D(wp, from) > 380 && distance2D(wp, to) > 380
  );

  if (filtered.length === 0) {
    return [from, to];
  }

  return [from, ...filtered, to];
}

/**
 * Expands a participant's sparse anchor track into a natural map-following track
 * by routing long alive-walking segments along Summoner's Rift lanes, river, and jungle roads.
 * Preserves exact anchor timestamps/positions and NEVER alters death->respawn or recall teleports.
 */
export function expandTrackWithNavPaths(
  track: ParticipantTrackPoint[],
  homeguardOpening = true
): ParticipantTrackPoint[] {
  if (track.length < 2) return track;

  const result: ParticipantTrackPoint[] = [track[0]];

  for (let i = 0; i < track.length - 1; i += 1) {
    const a = track[i];
    const b = track[i + 1];
    const dt = b.timestampSec - a.timestampSec;

    // Never route across death->respawn or recall->fountain teleports, or tiny time windows
    const isTeleportSegment =
      (a.kind === 'death' && b.kind === 'respawn') ||
      (a.kind === 'recall_start' && b.kind === 'fountain');

    if (isTeleportSegment || dt < 4) {
      result.push(b);
      continue;
    }

    const poly = findRiftWalkPath({ x: a.x, y: a.y }, { x: b.x, y: b.y });
    if (poly.length <= 2) {
      result.push(b);
      continue;
    }

    // Compute cumulative arc length along the walkable polyline
    const cumLen: number[] = [0];
    let totalLen = 0;
    for (let k = 1; k < poly.length; k += 1) {
      totalLen += distance2D(poly[k - 1], poly[k]);
      cumLen.push(totalLen);
    }

    if (totalLen < 1) {
      result.push(b);
      continue;
    }

    // Opening 0:15->1:00 Fountain walk gets realistic Homeguard speed (~510 units/sec):
    // champions exit base rapidly along lanes/jungle and arrive at guard positions ~0:28-0:38.
    const isOpeningHomeguard =
      homeguardOpening &&
      a.kind === 'fountain' &&
      a.timestampSec >= 12 &&
      a.timestampSec <= 20 &&
      b.timestampSec <= 68;

    const travelSec = isOpeningHomeguard
      ? Math.min(dt, Math.max(8, Math.round(totalLen / 510)))
      : dt;

    let prevSec = a.timestampSec;
    for (let k = 1; k < poly.length - 1; k += 1) {
      const distFrac = cumLen[k] / totalLen;
      // Homeguard boost is strongest leaving fountain, tapering to normal speed near destination
      const timeFrac = isOpeningHomeguard ? Math.pow(distFrac, 1.2) : distFrac;
      const wpSec = Math.round(a.timestampSec + travelSec * timeFrac);
      if (wpSec > prevSec && wpSec < b.timestampSec) {
        result.push({
          timestampSec: wpSec,
          x: Math.round(poly[k].x),
          y: Math.round(poly[k].y),
          kind: 'frame',
        });
        prevSec = wpSec;
      }
    }

    // If champion arrived early via Homeguard, hold position at destination until the 1:00 frame
    if (isOpeningHomeguard) {
      const arrivalSec = a.timestampSec + travelSec;
      if (arrivalSec > prevSec && arrivalSec < b.timestampSec - 2) {
        result.push({
          timestampSec: arrivalSec,
          x: b.x,
          y: b.y,
          kind: 'frame',
        });
      }
    }

    result.push(b);
  }

  return result;
}
