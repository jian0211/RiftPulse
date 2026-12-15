import { ADJACENCY, NAV_NODES, type NavNode, NODE_BY_ID } from './riftNavNodes.ts';
import type { ParticipantTrackPoint, Point2D } from './visionCoreTypes.ts';
import { distance2D } from './visionZones.ts';

function findNearestNode(pt: Point2D): NavNode | undefined {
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

function pickLowestFScoreId(open: Set<string>, fScore: Map<string, number>): string {
  let currentId = '';
  let bestF = Infinity;
  for (const id of open) {
    const f = fScore.get(id) ?? Infinity;
    if (f < bestF) {
      bestF = f;
      currentId = id;
    }
  }
  return currentId;
}

function reconstructNodePath(endId: string, cameFrom: Map<string, string>): NavNode[] {
  const path: NavNode[] = [];
  let cur: string | undefined = endId;
  while (cur) {
    const node = NODE_BY_ID.get(cur);
    if (node) path.push(node);
    cur = cameFrom.get(cur);
  }
  path.reverse();
  return path;
}

function relaxNeighbors(
  currentId: string,
  goal: NavNode,
  open: Set<string>,
  cameFrom: Map<string, string>,
  gScore: Map<string, number>,
  fScore: Map<string, number>
): void {
  const curG = gScore.get(currentId) ?? Infinity;
  for (const edge of ADJACENCY.get(currentId) ?? []) {
    const tentativeG = curG + edge.cost;
    const nbNode = NODE_BY_ID.get(edge.id);
    if (nbNode && tentativeG < (gScore.get(edge.id) ?? Infinity)) {
      cameFrom.set(edge.id, currentId);
      gScore.set(edge.id, tentativeG);
      fScore.set(edge.id, tentativeG + distance2D(nbNode, goal));
      open.add(edge.id);
    }
  }
}

/** A* shortest path between two graph node IDs */
function aStarNodePath(startId: string, goalId: string): NavNode[] {
  const startNode = NODE_BY_ID.get(startId);
  const goal = NODE_BY_ID.get(goalId);
  if (!startNode || !goal) return [];
  if (startId === goalId) return [startNode];

  const open = new Set<string>([startId]);
  const cameFrom = new Map<string, string>();
  const gScore = new Map<string, number>([[startId, 0]]);
  const fScore = new Map<string, number>([[startId, distance2D(startNode, goal)]]);

  while (open.size > 0) {
    const currentId = pickLowestFScoreId(open, fScore);
    if (!currentId) break;
    if (currentId === goalId) return reconstructNodePath(currentId, cameFrom);

    open.delete(currentId);
    relaxNeighbors(currentId, goal, open, cameFrom, gScore, fScore);
  }
  return [];
}

function shouldTrimEndpointHook(anchor: Point2D, nearWp: Point2D, nextWp: Point2D): boolean {
  const dNear = distance2D(anchor, nearWp);
  const dBetween = distance2D(nearWp, nextWp);
  const dNext = distance2D(anchor, nextWp);
  return dNext < dNear + dBetween * 0.85 && dNext < 2900;
}

function trimBacktrackHooks(from: Point2D, to: Point2D, waypoints: Point2D[]): Point2D[] {
  const trimmed = [...waypoints];

  while (trimmed.length >= 2) {
    const wp0 = trimmed[0];
    const wp1 = trimmed[1];
    if (!wp0 || !wp1 || !shouldTrimEndpointHook(from, wp0, wp1)) break;
    trimmed.shift();
  }

  while (trimmed.length >= 2) {
    const lastIdx = trimmed.length - 1;
    const wpLast = trimmed[lastIdx];
    const wpPrev = trimmed[lastIdx - 1];
    if (!wpLast || !wpPrev || !shouldTrimEndpointHook(to, wpLast, wpPrev)) break;
    trimmed.pop();
  }

  return trimmed.filter((wp) => distance2D(wp, from) > 380 && distance2D(wp, to) > 380);
}

/**
 * Computes a realistic walkable polyline from `from` to `to` along Summoner's Rift corridors.
 * Short local moves (<1600 units) stay direct; longer roams/walks route through lanes, river & jungle.
 */
function findRiftWalkPath(from: Point2D, to: Point2D): Point2D[] {
  const directDist = distance2D(from, to);
  if (directDist < 1600) {
    return [from, to];
  }

  const startNode = findNearestNode(from);
  const endNode = findNearestNode(to);
  if (!startNode || !endNode || startNode.id === endNode.id) {
    return [from, to];
  }

  const nodePath = aStarNodePath(startNode.id, endNode.id);
  if (nodePath.length <= 1) {
    return [from, to];
  }

  const rawWaypoints: Point2D[] = nodePath.map((n) => ({ x: n.x, y: n.y }));
  const filtered = trimBacktrackHooks(from, to, rawWaypoints);

  if (filtered.length === 0) {
    return [from, to];
  }

  return [from, ...filtered, to];
}

function computeCumulativeLengths(poly: Point2D[]): { cumLen: number[]; totalLen: number } {
  const cumLen: number[] = [0];
  let totalLen = 0;
  for (let k = 1; k < poly.length; k += 1) {
    const prevPt = poly[k - 1];
    const currPt = poly[k];
    if (prevPt && currPt) totalLen += distance2D(prevPt, currPt);
    cumLen.push(totalLen);
  }
  return { cumLen, totalLen };
}

function appendSegmentWaypoints(
  result: ParticipantTrackPoint[],
  a: ParticipantTrackPoint,
  b: ParticipantTrackPoint,
  poly: Point2D[],
  homeguardOpening: boolean
): void {
  const { cumLen, totalLen } = computeCumulativeLengths(poly);
  if (totalLen < 1) return;

  const dt = b.timestampSec - a.timestampSec;
  const isOpeningHomeguard =
    homeguardOpening &&
    a.kind === 'fountain' &&
    a.timestampSec >= 12 &&
    a.timestampSec <= 20 &&
    b.timestampSec <= 68;

  const travelSec = isOpeningHomeguard ? Math.min(dt, Math.max(8, Math.round(totalLen / 510))) : dt;

  let prevSec = a.timestampSec;
  for (let k = 1; k < poly.length - 1; k += 1) {
    const wp = poly[k];
    const lenAtK = cumLen[k];
    if (!wp || lenAtK === undefined) continue;
    const distFrac = lenAtK / totalLen;
    const timeFrac = isOpeningHomeguard ? distFrac ** 1.2 : distFrac;
    const wpSec = Math.round(a.timestampSec + travelSec * timeFrac);
    if (wpSec > prevSec && wpSec < b.timestampSec) {
      result.push({ timestampSec: wpSec, x: Math.round(wp.x), y: Math.round(wp.y), kind: 'frame' });
      prevSec = wpSec;
    }
  }

  const arrivalSec = a.timestampSec + travelSec;
  if (isOpeningHomeguard && arrivalSec > prevSec && arrivalSec < b.timestampSec - 2) {
    result.push({ timestampSec: arrivalSec, x: b.x, y: b.y, kind: 'frame' });
  }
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
  const first = track[0];
  if (track.length < 2 || !first) return track;

  const result: ParticipantTrackPoint[] = [first];

  for (let i = 0; i < track.length - 1; i += 1) {
    const a = track[i];
    const b = track[i + 1];
    if (!a || !b) continue;
    const dt = b.timestampSec - a.timestampSec;

    const isTeleportSegment =
      (a.kind === 'death' && b.kind === 'respawn') ||
      (a.kind === 'recall_start' && b.kind === 'fountain');

    if (!isTeleportSegment && dt >= 4) {
      const poly = findRiftWalkPath({ x: a.x, y: a.y }, { x: b.x, y: b.y });
      if (poly.length > 2) {
        appendSegmentWaypoints(result, a, b, poly, homeguardOpening);
      }
    }

    result.push(b);
  }

  return result;
}
