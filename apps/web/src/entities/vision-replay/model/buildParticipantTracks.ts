import {
  appendOpeningFountainAnchor,
  appendPositionedEventAnchors,
  appendRecallShoppingAnchors,
  KILLER_ALIVE_EVENT_TYPES,
} from './participantTrackAnchors.ts';
import { dedupeAndExpandTrack } from './participantTracks.ts';
import type {
  ParticipantDeathInterval,
  ParticipantTrackPoint,
  VisionFrameSnapshot,
  VisionParticipantMeta,
  VisionSide,
} from './visionCoreTypes.ts';
import type { RiotTimelineEventRaw } from './visionDatasetTypes.ts';
import {
  estimateRespawnDurationSec,
  FOUNTAIN_COORDS,
  interpolateParticipantPosition,
} from './visionPrimitives.ts';

interface RawDeathMarker {
  timestampSec: number;
  x: number;
  y: number;
}

interface CollectedPidEvents {
  aliveActionSecsByPid: Record<number, number[]>;
  rawDeathsByPid: Record<number, RawDeathMarker[]>;
  itemPurchasesByPid: Record<number, number[]>;
}

function isValidPid(pid: number | undefined): pid is number {
  return typeof pid === 'number' && pid >= 1 && pid <= 10;
}

function recordChampionKillSignals(
  ev: RiotTimelineEventRaw,
  tSec: number,
  frames: VisionFrameSnapshot[],
  rawDeathsByPid: Record<number, RawDeathMarker[]>,
  aliveActionSecsByPid: Record<number, number[]>
): void {
  if (isValidPid(ev.victimId)) {
    const dPos =
      ev.position && (ev.position.x !== 0 || ev.position.y !== 0)
        ? { x: Math.round(ev.position.x), y: Math.round(ev.position.y) }
        : (interpolateParticipantPosition(frames, ev.victimId, tSec) ?? { x: 7400, y: 7400 });
    rawDeathsByPid[ev.victimId]?.push({ timestampSec: tSec, x: dPos.x, y: dPos.y });
  }
  if (isValidPid(ev.killerId)) {
    aliveActionSecsByPid[ev.killerId]?.push(tSec);
  }
  for (const aid of ev.assistingParticipantIds ?? []) {
    if (isValidPid(aid)) aliveActionSecsByPid[aid]?.push(tSec);
  }
}

function collectEventsByPid(
  allEvents: RiotTimelineEventRaw[],
  frames: VisionFrameSnapshot[]
): CollectedPidEvents {
  const aliveActionSecsByPid: Record<number, number[]> = {};
  const rawDeathsByPid: Record<number, RawDeathMarker[]> = {};
  const itemPurchasesByPid: Record<number, number[]> = {};
  for (let pid = 1; pid <= 10; pid += 1) {
    aliveActionSecsByPid[pid] = [];
    rawDeathsByPid[pid] = [];
    itemPurchasesByPid[pid] = [];
  }

  for (const ev of allEvents) {
    const tSec = Math.round(Number(ev.timestamp || 0) / 1000);
    if (ev.type === 'CHAMPION_KILL') {
      recordChampionKillSignals(ev, tSec, frames, rawDeathsByPid, aliveActionSecsByPid);
    } else if (ev.type === 'WARD_PLACED' && isValidPid(ev.creatorId)) {
      aliveActionSecsByPid[ev.creatorId]?.push(tSec);
    } else if (KILLER_ALIVE_EVENT_TYPES.has(ev.type) && isValidPid(ev.killerId)) {
      aliveActionSecsByPid[ev.killerId]?.push(tSec);
    } else if (ev.type === 'ITEM_PURCHASED' && isValidPid(ev.participantId)) {
      itemPurchasesByPid[ev.participantId]?.push(tSec);
    }
  }

  return { aliveActionSecsByPid, rawDeathsByPid, itemPurchasesByPid };
}

function getLevelAtSec(frames: VisionFrameSnapshot[], pid: number, sec: number): number {
  let bestLevel = 1;
  for (const f of frames) {
    if (f.timestampSec > sec + 30) break;
    const pf = f.participants[pid];
    if (pf && pf.level > 0) bestLevel = pf.level;
  }
  return bestLevel;
}

function buildDeathIntervalsForPid(
  pid: number,
  pidDeaths: RawDeathMarker[],
  aliveActions: number[],
  frames: VisionFrameSnapshot[],
  durationSec: number
): ParticipantDeathInterval[] {
  const sortedDeaths = [...pidDeaths].sort((a, b) => a.timestampSec - b.timestampSec);
  const sortedActions = [...aliveActions].sort((a, b) => a - b);
  const intervals: ParticipantDeathInterval[] = [];

  for (let idx = 0; idx < sortedDeaths.length; idx += 1) {
    const d = sortedDeaths[idx];
    if (!d) continue;
    const lvl = getLevelAtSec(frames, pid, d.timestampSec);
    let respawnSec = d.timestampSec + estimateRespawnDurationSec(lvl, d.timestampSec);

    const earlyAction = sortedActions.find(
      (aSec) => aSec > d.timestampSec + 2 && aSec < respawnSec
    );
    if (earlyAction !== undefined) {
      respawnSec = Math.max(d.timestampSec + 2, earlyAction - 1);
    }
    const nextDeath = sortedDeaths[idx + 1];
    if (nextDeath && respawnSec >= nextDeath.timestampSec) {
      respawnSec = Math.max(d.timestampSec + 2, nextDeath.timestampSec - 2);
    }
    intervals.push({
      deathSec: d.timestampSec,
      respawnSec: Math.min(durationSec, respawnSec),
      deathX: d.x,
      deathY: d.y,
      level: lvl,
    });
  }
  return intervals;
}

function buildSingleParticipantTrack(params: {
  pid: number;
  intervals: ParticipantDeathInterval[];
  purchases: number[];
  allEvents: RiotTimelineEventRaw[];
  frames: VisionFrameSnapshot[];
  participantMap: Map<number, VisionParticipantMeta>;
  getTeamOfPid: (pid: number) => VisionSide;
  durationSec: number;
}): ParticipantTrackPoint[] {
  const {
    pid,
    intervals,
    purchases,
    allEvents,
    frames,
    participantMap,
    getTeamOfPid,
    durationSec,
  } = params;
  const isDeadAt = (sec: number) =>
    intervals.some((iv) => sec >= iv.deathSec && sec < iv.respawnSec);
  const fountain = FOUNTAIN_COORDS[getTeamOfPid(pid)];
  const rawPts: ParticipantTrackPoint[] = [];

  for (const f of frames) {
    const pf = f.participants[pid];
    if (pf && !isDeadAt(f.timestampSec)) {
      rawPts.push({ timestampSec: f.timestampSec, x: pf.x, y: pf.y, kind: 'frame' });
    }
  }

  appendOpeningFountainAnchor(rawPts, frames, pid, fountain);
  appendPositionedEventAnchors(rawPts, pid, allEvents, frames, isDeadAt);

  for (const iv of intervals) {
    if (iv.respawnSec <= durationSec) {
      rawPts.push({ timestampSec: iv.respawnSec, x: fountain.x, y: fountain.y, kind: 'respawn' });
    }
  }

  const isOrnn = (participantMap.get(pid)?.championName || '').toLowerCase() === 'ornn';
  if (!isOrnn && purchases.length > 0) {
    appendRecallShoppingAnchors(rawPts, purchases, intervals, fountain, isDeadAt);
  }

  return dedupeAndExpandTrack(rawPts);
}

export function buildParticipantTracksAndDeaths(params: {
  allEvents: RiotTimelineEventRaw[];
  frames: VisionFrameSnapshot[];
  participantMap: Map<number, VisionParticipantMeta>;
  getTeamOfPid: (pid: number) => VisionSide;
  durationSec: number;
}): {
  participantTracks: Record<number, ParticipantTrackPoint[]>;
  deathIntervals: Record<number, ParticipantDeathInterval[]>;
} {
  const { allEvents, frames, participantMap, getTeamOfPid, durationSec } = params;
  const { aliveActionSecsByPid, rawDeathsByPid, itemPurchasesByPid } = collectEventsByPid(
    allEvents,
    frames
  );

  const deathIntervals: Record<number, ParticipantDeathInterval[]> = {};
  const participantTracks: Record<number, ParticipantTrackPoint[]> = {};

  for (let pid = 1; pid <= 10; pid += 1) {
    const intervals = buildDeathIntervalsForPid(
      pid,
      rawDeathsByPid[pid] ?? [],
      aliveActionSecsByPid[pid] ?? [],
      frames,
      durationSec
    );
    deathIntervals[pid] = intervals;
    participantTracks[pid] = buildSingleParticipantTrack({
      pid,
      intervals,
      purchases: itemPurchasesByPid[pid] ?? [],
      allEvents,
      frames,
      participantMap,
      getTeamOfPid,
      durationSec,
    });
  }

  return { participantTracks, deathIntervals };
}
