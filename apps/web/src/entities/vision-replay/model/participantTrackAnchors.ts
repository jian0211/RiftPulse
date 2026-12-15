import type {
  ParticipantDeathInterval,
  ParticipantTrackPoint,
  Point2D,
  VisionFrameSnapshot,
} from './visionCoreTypes.ts';
import type { RiotTimelineEventRaw } from './visionDatasetTypes.ts';
import { interpolateParticipantPosition, isCoreWardType } from './visionPrimitives.ts';
import { distance2D } from './visionZones.ts';

export const KILLER_ALIVE_EVENT_TYPES = new Set([
  'WARD_KILL',
  'ELITE_MONSTER_KILL',
  'BUILDING_KILL',
  'TURRET_PLATE_DESTROYED',
]);

function appendKillEventAnchor(
  rawPts: ParticipantTrackPoint[],
  pid: number,
  ev: RiotTimelineEventRaw,
  tSec: number,
  rx: number,
  ry: number,
  frames: VisionFrameSnapshot[],
  isDeadAt: (sec: number) => boolean
): void {
  if (ev.victimId === pid) {
    rawPts.push({ timestampSec: tSec, x: rx, y: ry, kind: 'death' });
    return;
  }
  if (isDeadAt(tSec)) return;
  if (ev.killerId === pid) {
    rawPts.push({ timestampSec: tSec, x: rx, y: ry, kind: 'event' });
    return;
  }
  if (ev.assistingParticipantIds?.includes(pid)) {
    const approx = interpolateParticipantPosition(frames, pid, tSec);
    if (!approx || distance2D(approx, { x: rx, y: ry }) <= 5500) {
      rawPts.push({ timestampSec: tSec, x: rx, y: ry, kind: 'event' });
    }
  }
}

export function appendPositionedEventAnchors(
  rawPts: ParticipantTrackPoint[],
  pid: number,
  allEvents: RiotTimelineEventRaw[],
  frames: VisionFrameSnapshot[],
  isDeadAt: (sec: number) => boolean
): void {
  for (const ev of allEvents) {
    const pos = ev.position;
    if (!pos || (pos.x === 0 && pos.y === 0)) continue;
    const tSec = Math.round(Number(ev.timestamp || 0) / 1000);
    const rx = Math.round(pos.x);
    const ry = Math.round(pos.y);

    if (ev.type === 'CHAMPION_KILL') {
      appendKillEventAnchor(rawPts, pid, ev, tSec, rx, ry, frames, isDeadAt);
    } else if (
      ev.type === 'WARD_PLACED' &&
      ev.creatorId === pid &&
      isCoreWardType(ev.wardType) &&
      !isDeadAt(tSec)
    ) {
      rawPts.push({ timestampSec: tSec, x: rx, y: ry, kind: 'event' });
    } else if (KILLER_ALIVE_EVENT_TYPES.has(ev.type) && ev.killerId === pid && !isDeadAt(tSec)) {
      rawPts.push({ timestampSec: tSec, x: rx, y: ry, kind: 'event' });
    }
  }
}

export function appendRecallShoppingAnchors(
  rawPts: ParticipantTrackPoint[],
  purchases: number[],
  intervals: ParticipantDeathInterval[],
  fountain: Point2D,
  isDeadAt: (sec: number) => boolean
): void {
  const alivePurchases = purchases.filter((t) => t >= 20 && !isDeadAt(t)).sort((a, b) => a - b);
  const visits: Array<{ startSec: number; endSec: number }> = [];
  for (const t of alivePurchases) {
    const lastVisit = visits[visits.length - 1];
    if (lastVisit && t - lastVisit.endSec <= 14) {
      lastVisit.endSec = t;
    } else {
      visits.push({ startSec: t, endSec: t });
    }
  }

  const baseSorted = [...rawPts].sort((a, b) => a.timestampSec - b.timestampSec);
  for (const visit of visits) {
    const justRespawned = intervals.some(
      (iv) => visit.startSec >= iv.respawnSec && visit.startSec - iv.respawnSec <= 20
    );
    if (!justRespawned) {
      const prevAnchor = [...baseSorted].reverse().find((p) => p.timestampSec < visit.startSec - 2);
      if (
        prevAnchor &&
        visit.startSec - prevAnchor.timestampSec <= 65 &&
        prevAnchor.kind !== 'death' &&
        distance2D(prevAnchor, fountain) > 2200
      ) {
        rawPts.push({
          timestampSec: Math.max(prevAnchor.timestampSec + 1, visit.startSec - 1),
          x: prevAnchor.x,
          y: prevAnchor.y,
          kind: 'recall_start',
        });
      }
    }
    rawPts.push({ timestampSec: visit.startSec, x: fountain.x, y: fountain.y, kind: 'fountain' });
    if (visit.endSec > visit.startSec) {
      rawPts.push({ timestampSec: visit.endSec, x: fountain.x, y: fountain.y, kind: 'fountain' });
    }
  }
}

export function appendOpeningFountainAnchor(
  rawPts: ParticipantTrackPoint[],
  frames: VisionFrameSnapshot[],
  pid: number,
  fountain: Point2D
): void {
  const frame0 = frames[0];
  const frame1 = frames[1];
  const f0 = frame0?.participants[pid];
  const f1 = frame1?.participants[pid];
  if (!frame0 || !frame1 || !f0 || !f1) return;
  if (frame0.timestampSec > 5 || frame1.timestampSec < 55 || frame1.timestampSec > 65) return;
  if (distance2D(f0, fountain) <= 1800 && distance2D(f0, f1) >= 2500) {
    rawPts.push({ timestampSec: 15, x: f0.x, y: f0.y, kind: 'fountain' });
  }
}
