import type { RawObjectiveRecord } from './parseVisionWards.ts';
import type { VisionFrameSnapshot, VisionSide, VisionTurretEvent } from './visionCoreTypes.ts';
import type { RiotTimelineEventRaw, RiotTimelineFrameRaw } from './visionDatasetTypes.ts';
import { mapMonsterType } from './visionPrimitives.ts';
import { PIT_CENTERS } from './visionZones.ts';

function collectFrameEventsAndKillDelta(
  rf: RiotTimelineFrameRaw,
  allEvents: RiotTimelineEventRaw[],
  isAllyPid: (pid: number) => boolean
): { allyDelta: number; enemyDelta: number } {
  let allyDelta = 0;
  let enemyDelta = 0;
  for (const ev of Array.isArray(rf.events) ? rf.events : []) {
    allEvents.push(ev);
    if (ev.type === 'CHAMPION_KILL' && typeof ev.victimId === 'number' && ev.victimId >= 1) {
      if (isAllyPid(ev.victimId)) enemyDelta += 1;
      else allyDelta += 1;
    }
  }
  return { allyDelta, enemyDelta };
}

function parseFrameParticipants(
  rf: RiotTimelineFrameRaw,
  isAllyPid: (pid: number) => boolean
): {
  allyGold: number;
  enemyGold: number;
  snapParts: VisionFrameSnapshot['participants'];
} {
  let allyGold = 0;
  let enemyGold = 0;
  const snapParts: VisionFrameSnapshot['participants'] = {};

  for (const [k, pf] of Object.entries(rf.participantFrames || {})) {
    const pid = Number(pf.participantId || k);
    if (!Number.isFinite(pid) || pid < 1 || pid > 10) continue;
    const g = Number(pf.totalGold || 0);
    const defaultCoord = pid <= 5 ? 1200 : 13800;
    const pos = pf.position ?? { x: defaultCoord, y: defaultCoord };
    snapParts[pid] = {
      x: Math.round(pos.x),
      y: Math.round(pos.y),
      totalGold: g,
      level: Number(pf.level || 1),
    };
    if (isAllyPid(pid)) allyGold += g;
    else enemyGold += g;
  }

  return { allyGold, enemyGold, snapParts };
}

export function extractFramesAndEvents(
  rawFrames: RiotTimelineFrameRaw[],
  isAllyPid: (pid: number) => boolean
): {
  frames: VisionFrameSnapshot[];
  allEvents: RiotTimelineEventRaw[];
  durationSec: number;
} {
  const allEvents: RiotTimelineEventRaw[] = [];
  const frames: VisionFrameSnapshot[] = [];
  let runningAllyKills = 0;
  let runningEnemyKills = 0;

  for (const rf of rawFrames) {
    const tSec = Math.round(Number(rf.timestamp || 0) / 1000);
    const { allyDelta, enemyDelta } = collectFrameEventsAndKillDelta(rf, allEvents, isAllyPid);
    runningAllyKills += allyDelta;
    runningEnemyKills += enemyDelta;

    const { allyGold, enemyGold, snapParts } = parseFrameParticipants(rf, isAllyPid);
    frames.push({
      timestampSec: tSec,
      allyGold,
      enemyGold,
      goldDiff: allyGold - enemyGold,
      allyKills: runningAllyKills,
      enemyKills: runningEnemyKills,
      participants: snapParts,
    });
  }

  allEvents.sort((a, b) => Number(a.timestamp || 0) - Number(b.timestamp || 0));
  const durationSec = Math.max(
    frames[frames.length - 1]?.timestampSec ?? 0,
    Math.round(Number(allEvents[allEvents.length - 1]?.timestamp || 0) / 1000)
  );
  return { frames, allEvents, durationSec };
}

export function extractTurretEvents(allEvents: RiotTimelineEventRaw[]): VisionTurretEvent[] {
  const turrets: VisionTurretEvent[] = [];
  for (let i = 0; i < allEvents.length; i += 1) {
    const ev = allEvents[i];
    if (ev?.type !== 'BUILDING_KILL' || ev.buildingType !== 'TOWER_BUILDING') continue;
    const tSec = Math.round(Number(ev.timestamp || 0) / 1000);
    const towerType = String(ev.towerType || 'OUTER_TURRET');
    turrets.push({
      id: `turret-${i}-${tSec}`,
      timestampSec: tSec,
      teamLost: Number(ev.teamId) === 100 ? 'BLUE' : 'RED',
      laneType: String(ev.laneType || 'MID_LANE'),
      towerType,
      isOuterTurret: towerType === 'OUTER_TURRET',
      x: Math.round(ev.position?.x ?? 7400),
      y: Math.round(ev.position?.y ?? 7400),
    });
  }
  return turrets;
}

function resolveObjectiveKillerTeam(
  ev: RiotTimelineEventRaw,
  getTeamOfPid: (pid: number) => VisionSide
): VisionSide {
  if (Number(ev.killerTeamId) === 100) return 'BLUE';
  if (Number(ev.killerTeamId) === 200) return 'RED';
  if (typeof ev.killerId === 'number' && ev.killerId >= 1) return getTeamOfPid(ev.killerId);
  return 'BLUE';
}

export function extractRawObjectives(
  allEvents: RiotTimelineEventRaw[],
  perspectiveSide: VisionSide,
  getTeamOfPid: (pid: number) => VisionSide
): RawObjectiveRecord[] {
  const rawObjectives: RawObjectiveRecord[] = [];
  for (let i = 0; i < allEvents.length; i += 1) {
    const ev = allEvents[i];
    if (ev?.type !== 'ELITE_MONSTER_KILL') continue;
    const objType = mapMonsterType(ev.monsterType);
    if (!objType) continue;
    const tSec = Math.round(Number(ev.timestamp || 0) / 1000);
    const pitDefault = PIT_CENTERS[objType];
    const killerTeam = resolveObjectiveKillerTeam(ev, getTeamOfPid);
    rawObjectives.push({
      id: `obj-${i}-${tSec}`,
      timestampSec: tSec,
      objectiveType: objType,
      securedByAlly: killerTeam === perspectiveSide,
      x: Math.round(ev.position?.x ?? pitDefault.x),
      y: Math.round(ev.position?.y ?? pitDefault.y),
    });
  }
  return rawObjectives;
}
