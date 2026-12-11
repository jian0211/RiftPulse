import { ROLE_LABELS, ROLES } from '../../types/analytics';
import type { AnalyzedMatch, Role } from '../../types/analytics';
import type {
  DeathRewindSnapshot,
  ParticipantDeathInterval,
  ParticipantTrackPoint,
  Point2D,
  RawWardType,
  RiotMatchTimelineRaw,
  RiotTimelineEventRaw,
  RiotTimelineFrameRaw,
  VisionAnalysisDataset,
  VisionAntiPatternId,
  VisionAntiPatternSummary,
  VisionBlindSpotWindow,
  VisionDeathEvent,
  VisionFrameSnapshot,
  VisionIntentId,
  VisionObjectiveEvent,
  VisionParticipantMeta,
  VisionRoleActionItem,
  VisionSide,
  VisionTimelineFeedItem,
  VisionTurretEvent,
  VisionWardKillRecord,
  VisionWardRecord,
} from './visionTypes';
import {
  classifyZoneName,
  distance2D,
  getIntentZonesForSide,
  isBeyondMidlineForSide,
  isInRiverCorridor,
  isInsidePit,
  isInSideLane,
  mirrorCoordForSide,
  PIT_CENTERS,
  pointInPolygon,
} from './visionZones';
import { expandTrackWithNavPaths } from './riftNavGraph';

/** Team fountain respawn coordinates in Riot 15000x15000 world space */
export const FOUNTAIN_COORDS: Record<VisionSide, Point2D> = {
  BLUE: { x: 420, y: 420 },
  RED: { x: 14320, y: 14360 },
};

// Standard League of Legends Base Respawn Wait (BRW) by champion level (1..18)
const BASE_RESPAWN_WAIT_BY_LEVEL = [
  6, 6, 8, 8, 10, 12, 16, 21, 26, 32.5, 35, 37.5, 40, 42.5, 45, 47.5, 50, 52.5,
];

/** Estimates League of Legends respawn timer (seconds) from champion level & game clock */
export function estimateRespawnDurationSec(level: number, deathSec: number): number {
  const safeLvl = Math.max(1, Math.min(18, Math.round(level || 1)));
  const brw = BASE_RESPAWN_WAIT_BY_LEVEL[safeLvl - 1] ?? 12;
  // Time increase factor starts at 15:00 (900s), ramping smoothly up to +50%
  const tif = deathSec > 900 ? Math.min(0.5, ((deathSec - 900) / 30) * 0.00425) : 0;
  return Math.round(Math.max(6, Math.min(68, brw * (1 + tif))));
}

export interface ResolvedParticipantState {
  isAlive: boolean;
  isDead: boolean;
  pos: Point2D | null;
  deathSpot: Point2D | null;
  remainingRespawnSec: number;
  lastRespawnSec: number;
}

const CORE_WARD_TYPES = new Set([
  'CONTROL_WARD',
  'VISION_WARD',
  'SIGHT_WARD',
  'YELLOW_TRINKET',
]);

export function formatClock(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function normalizeWardType(raw?: string): RawWardType {
  const upper = String(raw || 'UNDEFINED').toUpperCase();
  if (upper === 'VISION_WARD') return 'CONTROL_WARD';
  return upper;
}

export function isCoreWardType(raw?: string): boolean {
  return CORE_WARD_TYPES.has(normalizeWardType(raw));
}

export function getWardKoreanLabel(raw?: string): string {
  const t = normalizeWardType(raw);
  if (t === 'CONTROL_WARD') return '제어 와드';
  if (t === 'SIGHT_WARD') return '시야 와드';
  if (t === 'YELLOW_TRINKET') return '투명 와드';
  if (t === 'BLUE_TRINKET') return '망원형 와드 (필터 제외)';
  if (t === 'TEEMO_MUSHROOM') return '함정 오브젝트 (필터 제외)';
  return '기타 와드';
}

function getDefaultWardDurationSec(wardType: RawWardType, placedSec: number): number {
  const t = normalizeWardType(wardType);
  if (t === 'CONTROL_WARD') return 240; // Visual uptime ring reference; persists until destroyed/replaced
  if (t === 'SIGHT_WARD') return 150;
  if (t === 'YELLOW_TRINKET') {
    // Scales 90s..120s over game time
    const mins = Math.min(18, placedSec / 60);
    return Math.round(90 + (mins / 18) * 30);
  }
  return 90;
}

function getObjectiveLabel(type: VisionObjectiveEvent['objectiveType']): string {
  if (type === 'BARON_NASHOR') return '바론 내셔';
  if (type === 'DRAGON') return '드래곤';
  if (type === 'RIFT_HERALD') return '협곡의 전령';
  return '공허 유충';
}

function mapMonsterType(raw?: string): VisionObjectiveEvent['objectiveType'] | null {
  const m = String(raw || '').toUpperCase();
  if (m === 'BARON_NASHOR') return 'BARON_NASHOR';
  if (m === 'DRAGON') return 'DRAGON';
  if (m === 'RIFTHERALD' || m === 'RIFT_HERALD') return 'RIFT_HERALD';
  if (m === 'HORDE' || m === 'VOID_GRUB') return 'VOID_GRUB';
  return null;
}

function buildDefaultParticipants(meta?: VisionParticipantMeta[]): VisionParticipantMeta[] {
  if (meta && meta.length >= 10) return meta;
  const list: VisionParticipantMeta[] = [];
  for (let pid = 1; pid <= 10; pid += 1) {
    const team: VisionSide = pid <= 5 ? 'BLUE' : 'RED';
    const role: Role = ROLES[(pid - 1) % 5];
    list.push({
      participantId: pid,
      team,
      role,
      championName: `${team === 'BLUE' ? 'Blue' : 'Red'}_${role}`,
      displayName: `${team === 'BLUE' ? '블루' : '레드'} ${ROLE_LABELS[role]}`,
    });
  }
  return list;
}

/** Smoothly interpolates a participant's 15000x15000 position at any second from minute frames */
export function interpolateParticipantPosition(
  frames: VisionFrameSnapshot[],
  participantId: number,
  sec: number
): Point2D | null {
  if (frames.length === 0) return null;
  if (sec <= frames[0].timestampSec) {
    const p = frames[0].participants[participantId];
    return p ? { x: p.x, y: p.y } : null;
  }
  const last = frames[frames.length - 1];
  if (sec >= last.timestampSec) {
    const p = last.participants[participantId];
    return p ? { x: p.x, y: p.y } : null;
  }

  for (let i = 0; i < frames.length - 1; i += 1) {
    const a = frames[i];
    const b = frames[i + 1];
    if (sec >= a.timestampSec && sec <= b.timestampSec) {
      const pa = a.participants[participantId];
      const pb = b.participants[participantId];
      if (!pa && !pb) return null;
      if (!pa) return { x: pb.x, y: pb.y };
      if (!pb) return { x: pa.x, y: pa.y };
      const span = Math.max(1, b.timestampSec - a.timestampSec);
      const t = (sec - a.timestampSec) / span;
      return {
        x: Math.round(pa.x + (pb.x - pa.x) * t),
        y: Math.round(pa.y + (pb.y - pa.y) * t),
      };
    }
  }
  return null;
}

/**
 * Resolves a participant's exact alive/dead status and event-anchored position at `sec`.
 * - While dead (deathSec <= sec < respawnSec), returns `isDead: true, pos: null` so dead champions are hidden.
 * - At `respawnSec`, reappears cleanly at the team's Fountain and walks toward subsequent real anchors.
 */
export function resolveParticipantStateAt(
  dataset: VisionAnalysisDataset,
  participantId: number,
  sec: number
): ResolvedParticipantState {
  const intervals = dataset.deathIntervals?.[participantId] ?? [];
  let lastRespawnSec = 0;

  for (const iv of intervals) {
    if (sec >= iv.deathSec && sec < iv.respawnSec) {
      return {
        isAlive: false,
        isDead: true,
        pos: null,
        deathSpot: { x: iv.deathX, y: iv.deathY },
        remainingRespawnSec: Math.max(1, Math.ceil(iv.respawnSec - sec)),
        lastRespawnSec,
      };
    }
    if (iv.respawnSec <= sec) {
      lastRespawnSec = Math.max(lastRespawnSec, iv.respawnSec);
    }
  }

  const track = dataset.participantTracks?.[participantId];
  if (track && track.length > 0) {
    if (sec <= track[0].timestampSec) {
      return {
        isAlive: true,
        isDead: false,
        pos: { x: track[0].x, y: track[0].y },
        deathSpot: null,
        remainingRespawnSec: 0,
        lastRespawnSec,
      };
    }
    const lastPt = track[track.length - 1];
    if (sec >= lastPt.timestampSec) {
      return {
        isAlive: true,
        isDead: false,
        pos: { x: lastPt.x, y: lastPt.y },
        deathSpot: null,
        remainingRespawnSec: 0,
        lastRespawnSec,
      };
    }
    for (let i = 0; i < track.length - 1; i += 1) {
      const a = track[i];
      const b = track[i + 1];
      if (sec >= a.timestampSec && sec <= b.timestampSec) {
        // Never interpolate directly across a death->respawn segment
        if (a.kind === 'death' && b.kind === 'respawn') {
          return {
            isAlive: true,
            isDead: false,
            pos: { x: b.x, y: b.y },
            deathSpot: null,
            remainingRespawnSec: 0,
            lastRespawnSec,
          };
        }
        // Never interpolate across a Recall teleport (hold pre-recall spot until Fountain arrival)
        if (a.kind === 'recall_start' && b.kind === 'fountain') {
          const atFountain = sec >= b.timestampSec;
          return {
            isAlive: true,
            isDead: false,
            pos: atFountain ? { x: b.x, y: b.y } : { x: a.x, y: a.y },
            deathSpot: null,
            remainingRespawnSec: 0,
            lastRespawnSec,
          };
        }
        const span = Math.max(1, b.timestampSec - a.timestampSec);
        const t = (sec - a.timestampSec) / span;
        return {
          isAlive: true,
          isDead: false,
          pos: {
            x: Math.round(a.x + (b.x - a.x) * t),
            y: Math.round(a.y + (b.y - a.y) * t),
          },
          deathSpot: null,
          remainingRespawnSec: 0,
          lastRespawnSec,
        };
      }
    }
  }

  const fallback = interpolateParticipantPosition(dataset.frames, participantId, sec);
  return {
    isAlive: fallback !== null,
    isDead: false,
    pos: fallback,
    deathSpot: null,
    remainingRespawnSec: 0,
    lastRespawnSec,
  };
}

/** Samples recent alive movement trail without ever drawing a ghost line across death/respawn */
export function sampleParticipantTrail(
  dataset: VisionAnalysisDataset,
  participantId: number,
  currentSec: number,
  windowSec = 24
): Point2D[] {
  const current = resolveParticipantStateAt(dataset, participantId, currentSec);
  if (!current.isAlive || !current.pos) return [];

  const startSec = Math.max(current.lastRespawnSec, currentSec - windowSec);
  if (currentSec - startSec < 2) return [current.pos];

  const steps = 8;
  let pts: Point2D[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = startSec + ((currentSec - startSec) * i) / steps;
    const st = resolveParticipantStateAt(dataset, participantId, t);
    if (st.isAlive && st.pos) {
      const prev = pts[pts.length - 1];
      // Break trail cleanly on Recall / Teleport jumps (> 3800 units in one ~6s slice)
      if (prev && distance2D(prev, st.pos) > 3800) {
        pts = [st.pos];
      } else {
        pts.push(st.pos);
      }
    }
  }
  return pts;
}

export function interpolateGoldDiffAt(frames: VisionFrameSnapshot[], sec: number): number {
  if (frames.length === 0) return 0;
  if (sec <= frames[0].timestampSec) return frames[0].goldDiff;
  const last = frames[frames.length - 1];
  if (sec >= last.timestampSec) return last.goldDiff;
  for (let i = 0; i < frames.length - 1; i += 1) {
    const a = frames[i];
    const b = frames[i + 1];
    if (sec >= a.timestampSec && sec <= b.timestampSec) {
      const t = (sec - a.timestampSec) / Math.max(1, b.timestampSec - a.timestampSec);
      return Math.round(a.goldDiff + (b.goldDiff - a.goldDiff) * t);
    }
  }
  return last.goldDiff;
}

export interface ParseVisionOptions {
  perspectiveSide?: VisionSide;
  mode?: VisionAnalysisDataset['sourceMeta']['mode'];
  title?: string;
  subtitle?: string;
  matchId?: string;
  notice?: string;
  participantsMeta?: VisionParticipantMeta[];
}

export function parseRiotTimelineToVisionDataset(
  raw: RiotMatchTimelineRaw,
  options: ParseVisionOptions = {}
): VisionAnalysisDataset {
  const rawFrames = raw?.info?.frames;
  if (!Array.isArray(rawFrames) || rawFrames.length < 2) {
    throw new Error(
      '유효한 Riot Match-V5 Timeline JSON이 아닙니다. info.frames 배열(최소 2프레임 이상)이 필요합니다.'
    );
  }

  const perspectiveSide: VisionSide = options.perspectiveSide ?? 'BLUE';
  const participants = buildDefaultParticipants(options.participantsMeta ?? raw._participantsMeta);
  const participantMap = new Map<number, VisionParticipantMeta>();
  participants.forEach((p) => participantMap.set(p.participantId, p));

  const getTeamOfPid = (pid: number): VisionSide =>
    participantMap.get(pid)?.team ?? (pid <= 5 ? 'BLUE' : 'RED');
  const isAllyPid = (pid: number): boolean => getTeamOfPid(pid) === perspectiveSide;

  // 1. Build minute frame snapshots & collect all raw events
  const allEvents: RiotTimelineEventRaw[] = [];
  const frames: VisionFrameSnapshot[] = [];

  let runningAllyKills = 0;
  let runningEnemyKills = 0;

  for (const rf of rawFrames) {
    const tSec = Math.round(Number(rf.timestamp || 0) / 1000);
    const evs = Array.isArray(rf.events) ? rf.events : [];
    for (const ev of evs) {
      allEvents.push(ev);
      if (ev.type === 'CHAMPION_KILL' && typeof ev.victimId === 'number' && ev.victimId >= 1) {
        if (isAllyPid(ev.victimId)) {
          runningEnemyKills += 1;
        } else {
          runningAllyKills += 1;
        }
      }
    }

    let allyGold = 0;
    let enemyGold = 0;
    const snapParts: VisionFrameSnapshot['participants'] = {};

    const pFrames = rf.participantFrames || {};
    for (const [k, pf] of Object.entries(pFrames)) {
      const pid = Number(pf.participantId || k);
      if (!Number.isFinite(pid) || pid < 1 || pid > 10) continue;
      const g = Number(pf.totalGold || 0);
      const pos = pf.position || { x: pid <= 5 ? 1200 : 13800, y: pid <= 5 ? 1200 : 13800 };
      snapParts[pid] = {
        x: Math.round(pos.x),
        y: Math.round(pos.y),
        totalGold: g,
        level: Number(pf.level || 1),
      };
      if (isAllyPid(pid)) allyGold += g;
      else enemyGold += g;
    }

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

  // 2. Detect Turret events & 15-Minute Phase Shift
  const turrets: VisionTurretEvent[] = [];
  for (let i = 0; i < allEvents.length; i += 1) {
    const ev = allEvents[i];
    if (ev.type !== 'BUILDING_KILL' || ev.buildingType !== 'TOWER_BUILDING') continue;
    const tSec = Math.round(Number(ev.timestamp || 0) / 1000);
    const teamLost: VisionSide = Number(ev.teamId) === 100 ? 'BLUE' : 'RED';
    const towerType = String(ev.towerType || 'OUTER_TURRET');
    turrets.push({
      id: `turret-${i}-${tSec}`,
      timestampSec: tSec,
      teamLost,
      laneType: String(ev.laneType || 'MID_LANE'),
      towerType,
      isOuterTurret: towerType === 'OUTER_TURRET',
      x: Math.round(ev.position?.x ?? 7400),
      y: Math.round(ev.position?.y ?? 7400),
    });
  }

  const outerTurrets = turrets.filter((t) => t.isOuterTurret).sort((a, b) => a.timestampSec - b.timestampSec);
  const secondOuterSec = outerTurrets.length >= 2 ? outerTurrets[1].timestampSec : null;
  const triggeredByTurrets = secondOuterSec !== null && secondOuterSec < 900;
  const phaseShiftSec = triggeredByTurrets ? secondOuterSec : Math.min(900, durationSec);

  const intentZones = getIntentZonesForSide(perspectiveSide);
  const borderZones = intentZones.filter((z) => z.intent === 'border');
  const darknessZones = intentZones.filter((z) => z.intent === 'darkness');
  const previewZones = intentZones.filter((z) => z.intent === 'preview');

  const isInZones = (pt: Point2D, zones: typeof intentZones): boolean =>
    zones.some((z) => pointInPolygon(pt, z.points));

  // 3. Extract Objective events first (so ward classification knows T-60s setup windows)
  const rawObjectives: Array<{
    id: string;
    timestampSec: number;
    objectiveType: VisionObjectiveEvent['objectiveType'];
    securedByAlly: boolean;
    x: number;
    y: number;
  }> = [];

  for (let i = 0; i < allEvents.length; i += 1) {
    const ev = allEvents[i];
    if (ev.type !== 'ELITE_MONSTER_KILL') continue;
    const objType = mapMonsterType(ev.monsterType);
    if (!objType) continue;
    const tSec = Math.round(Number(ev.timestamp || 0) / 1000);
    const pitDefault = PIT_CENTERS[objType];
    const killerTeam: VisionSide =
      Number(ev.killerTeamId) === 100
        ? 'BLUE'
        : Number(ev.killerTeamId) === 200
          ? 'RED'
          : typeof ev.killerId === 'number' && ev.killerId >= 1
            ? getTeamOfPid(ev.killerId)
            : 'BLUE';
    rawObjectives.push({
      id: `obj-${i}-${tSec}`,
      timestampSec: tSec,
      objectiveType: objType,
      securedByAlly: killerTeam === perspectiveSide,
      x: Math.round(ev.position?.x ?? pitDefault.x),
      y: Math.round(ev.position?.y ?? pitDefault.y),
    });
  }

  // 3.5 Build Exact Death-to-Respawn Intervals & Recall/Fountain/Event-Anchored Champion Tracks FIRST
  // so Riot Match-V5 WARD_PLACED/WARD_KILL events (which omit ev.position) snap accurately to real caster movement
  const deathIntervals: Record<number, ParticipantDeathInterval[]> = {};
  const participantTracks: Record<number, ParticipantTrackPoint[]> = {};

  const getLevelAtSec = (pid: number, sec: number): number => {
    let bestLevel = 1;
    for (const f of frames) {
      if (f.timestampSec <= sec + 30) {
        const pf = f.participants[pid];
        if (pf && pf.level > 0) bestLevel = pf.level;
      } else {
        break;
      }
    }
    return bestLevel;
  };

  // Pre-collect alive action timestamps per participant to prevent hiding revived players early
  const aliveActionSecsByPid: Record<number, number[]> = {};
  const rawDeathsByPid: Record<number, Array<{ timestampSec: number; x: number; y: number }>> = {};
  const itemPurchasesByPid: Record<number, number[]> = {};
  for (let pid = 1; pid <= 10; pid += 1) {
    aliveActionSecsByPid[pid] = [];
    rawDeathsByPid[pid] = [];
    itemPurchasesByPid[pid] = [];
  }

  for (const ev of allEvents) {
    const tSec = Math.round(Number(ev.timestamp || 0) / 1000);
    if (ev.type === 'CHAMPION_KILL') {
      if (typeof ev.victimId === 'number' && ev.victimId >= 1 && ev.victimId <= 10) {
        const dPos =
          ev.position && (ev.position.x !== 0 || ev.position.y !== 0)
            ? { x: Math.round(ev.position.x), y: Math.round(ev.position.y) }
            : interpolateParticipantPosition(frames, ev.victimId, tSec) ?? { x: 7400, y: 7400 };
        rawDeathsByPid[ev.victimId].push({ timestampSec: tSec, x: dPos.x, y: dPos.y });
      }
      if (typeof ev.killerId === 'number' && ev.killerId >= 1 && ev.killerId <= 10) {
        aliveActionSecsByPid[ev.killerId].push(tSec);
      }
      if (Array.isArray(ev.assistingParticipantIds)) {
        ev.assistingParticipantIds.forEach((aid) => {
          if (aid >= 1 && aid <= 10) aliveActionSecsByPid[aid].push(tSec);
        });
      }
    } else if (
      ev.type === 'WARD_PLACED' &&
      typeof ev.creatorId === 'number' &&
      ev.creatorId >= 1 &&
      ev.creatorId <= 10
    ) {
      aliveActionSecsByPid[ev.creatorId].push(tSec);
    } else if (
      (ev.type === 'WARD_KILL' ||
        ev.type === 'ELITE_MONSTER_KILL' ||
        ev.type === 'BUILDING_KILL' ||
        ev.type === 'TURRET_PLATE_DESTROYED') &&
      typeof ev.killerId === 'number' &&
      ev.killerId >= 1 &&
      ev.killerId <= 10
    ) {
      aliveActionSecsByPid[ev.killerId].push(tSec);
    } else if (
      ev.type === 'ITEM_PURCHASED' &&
      typeof ev.participantId === 'number' &&
      ev.participantId >= 1 &&
      ev.participantId <= 10
    ) {
      itemPurchasesByPid[ev.participantId].push(tSec);
    }
  }

  const trackPriority: Record<ParticipantTrackPoint['kind'], number> = {
    death: 6,
    respawn: 5,
    fountain: 4,
    recall_start: 3,
    event: 2,
    frame: 1,
  };

  for (let pid = 1; pid <= 10; pid += 1) {
    aliveActionSecsByPid[pid].sort((a, b) => a - b);
    const pidDeaths = rawDeathsByPid[pid].sort((a, b) => a.timestampSec - b.timestampSec);

    const intervals: ParticipantDeathInterval[] = [];
    for (let idx = 0; idx < pidDeaths.length; idx += 1) {
      const d = pidDeaths[idx];
      const lvl = getLevelAtSec(pid, d.timestampSec);
      let respawnSec = d.timestampSec + estimateRespawnDurationSec(lvl, d.timestampSec);

      // Clamp if participant performs an alive action earlier (e.g. Akshan revive / special timer)
      const earlyAction = aliveActionSecsByPid[pid].find(
        (aSec) => aSec > d.timestampSec + 2 && aSec < respawnSec
      );
      if (earlyAction !== undefined) {
        respawnSec = Math.max(d.timestampSec + 2, earlyAction - 1);
      }
      // Never overlap next death
      const nextDeath = pidDeaths[idx + 1];
      if (nextDeath && respawnSec >= nextDeath.timestampSec) {
        respawnSec = Math.max(d.timestampSec + 2, nextDeath.timestampSec - 2);
      }
      respawnSec = Math.min(durationSec, respawnSec);

      intervals.push({
        deathSec: d.timestampSec,
        respawnSec,
        deathX: d.x,
        deathY: d.y,
        level: lvl,
      });
    }
    deathIntervals[pid] = intervals;

    const isDeadAt = (sec: number) =>
      intervals.some((iv) => sec >= iv.deathSec && sec < iv.respawnSec);

    const teamSide = getTeamOfPid(pid);
    const fountain = FOUNTAIN_COORDS[teamSide];
    const champNameLower = (participantMap.get(pid)?.championName || '').toLowerCase();
    const isOrnn = champNameLower === 'ornn';

    const rawPts: ParticipantTrackPoint[] = [];

    // 3.5a Minute frame anchors (only while alive)
    for (const f of frames) {
      const pf = f.participants[pid];
      if (!pf) continue;
      if (isDeadAt(f.timestampSec)) continue;
      rawPts.push({
        timestampSec: f.timestampSec,
        x: pf.x,
        y: pf.y,
        kind: 'frame',
      });
    }

    // 3.5b Opening 0:15 Fountain Gate anchor (champions cannot leave base until 0:15;
    // expandTrackWithNavPaths routes 0:15->1:00 out the real base gate & lane with Homeguard speed)
    const f0 = frames[0]?.participants[pid];
    const f1 = frames[1]?.participants[pid];
    if (
      f0 &&
      f1 &&
      frames[0].timestampSec <= 5 &&
      frames[1].timestampSec >= 55 &&
      frames[1].timestampSec <= 65 &&
      distance2D(f0, fountain) <= 1800 &&
      distance2D(f0, f1) >= 2500
    ) {
      rawPts.push({ timestampSec: 15, x: f0.x, y: f0.y, kind: 'fountain' });
    }

    // 3.5c Exact second-level positioned event anchors (kills, nearby assists, objectives, turrets, explicit wards)
    for (const ev of allEvents) {
      const pos = ev.position;
      if (!pos || (pos.x === 0 && pos.y === 0)) continue;
      const tSec = Math.round(Number(ev.timestamp || 0) / 1000);
      const rx = Math.round(pos.x);
      const ry = Math.round(pos.y);

      if (ev.type === 'CHAMPION_KILL') {
        if (ev.victimId === pid) {
          rawPts.push({ timestampSec: tSec, x: rx, y: ry, kind: 'death' });
        } else if (ev.killerId === pid && !isDeadAt(tSec)) {
          rawPts.push({ timestampSec: tSec, x: rx, y: ry, kind: 'event' });
        } else if (
          Array.isArray(ev.assistingParticipantIds) &&
          ev.assistingParticipantIds.includes(pid) &&
          !isDeadAt(tSec)
        ) {
          // Guard against global ultimates (Karthus/Ashe/Soraka/GP) by checking proximity to minute frame
          const approx = interpolateParticipantPosition(frames, pid, tSec);
          if (!approx || distance2D(approx, { x: rx, y: ry }) <= 5500) {
            rawPts.push({ timestampSec: tSec, x: rx, y: ry, kind: 'event' });
          }
        }
      } else if (
        ev.type === 'WARD_PLACED' &&
        ev.creatorId === pid &&
        isCoreWardType(ev.wardType) &&
        !isDeadAt(tSec)
      ) {
        rawPts.push({ timestampSec: tSec, x: rx, y: ry, kind: 'event' });
      } else if (
        (ev.type === 'WARD_KILL' ||
          ev.type === 'ELITE_MONSTER_KILL' ||
          ev.type === 'BUILDING_KILL' ||
          ev.type === 'TURRET_PLATE_DESTROYED') &&
        ev.killerId === pid &&
        !isDeadAt(tSec)
      ) {
        rawPts.push({ timestampSec: tSec, x: rx, y: ry, kind: 'event' });
      }
    }

    // 3.5d Respawn Fountain anchors
    for (const iv of intervals) {
      if (iv.respawnSec <= durationSec) {
        rawPts.push({
          timestampSec: iv.respawnSec,
          x: fountain.x,
          y: fountain.y,
          kind: 'respawn',
        });
      }
    }

    // 3.5e Recall & Fountain Shopping Anchors from ITEM_PURCHASED (every non-Ornn purchase while alive is at Fountain!)
    if (!isOrnn && itemPurchasesByPid[pid].length > 0) {
      const alivePurchases = itemPurchasesByPid[pid]
        .filter((t) => t >= 20 && !isDeadAt(t))
        .sort((a, b) => a - b);

      // Group consecutive purchases within 14s into single Fountain shopping visits
      const visits: Array<{ startSec: number; endSec: number }> = [];
      for (const t of alivePurchases) {
        const lastVisit = visits[visits.length - 1];
        if (lastVisit && t - lastVisit.endSec <= 14) {
          lastVisit.endSec = t;
        } else {
          visits.push({ startSec: t, endSec: t });
        }
      }

      // Snapshot current sorted anchors before injecting recall hold points
      const baseSorted = [...rawPts].sort((a, b) => a.timestampSec - b.timestampSec);

      for (const visit of visits) {
        // Skip if champion just respawned at Fountain within 20s before buying
        const justRespawned = intervals.some(
          (iv) => visit.startSec >= iv.respawnSec && visit.startSec - iv.respawnSec <= 20
        );
        if (!justRespawned) {
          let prevAnchor: ParticipantTrackPoint | null = null;
          for (let k = baseSorted.length - 1; k >= 0; k -= 1) {
            if (baseSorted[k].timestampSec < visit.startSec - 2) {
              prevAnchor = baseSorted[k];
              break;
            }
          }
          // If champion was out on the map (>2200 from Fountain), hold pre-recall position until 1s before arrival
          // so wards placed right before recalling stay in lane/jungle instead of drifting mid-air toward base!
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

        rawPts.push({
          timestampSec: visit.startSec,
          x: fountain.x,
          y: fountain.y,
          kind: 'fountain',
        });
        if (visit.endSec > visit.startSec) {
          rawPts.push({
            timestampSec: visit.endSec,
            x: fountain.x,
            y: fountain.y,
            kind: 'fountain',
          });
        }
      }
    }

    // Sort & deduplicate same-second points
    rawPts.sort(
      (a, b) => a.timestampSec - b.timestampSec || trackPriority[b.kind] - trackPriority[a.kind]
    );

    const deduped: ParticipantTrackPoint[] = [];
    for (const pt of rawPts) {
      const prev = deduped[deduped.length - 1];
      if (prev && prev.timestampSec === pt.timestampSec) {
        if (trackPriority[pt.kind] > trackPriority[prev.kind]) {
          deduped[deduped.length - 1] = pt;
        }
      } else {
        deduped.push(pt);
      }
    }
    participantTracks[pid] = expandTrackWithNavPaths(deduped);
  }

  // Exact track position lookup (respects death->respawn and recall_start->fountain teleports)
  const resolveTrackPositionAt = (pid: number, sec: number): Point2D | null => {
    const track = participantTracks[pid];
    if (!track || track.length === 0) return interpolateParticipantPosition(frames, pid, sec);

    // If timestamp falls inside a brief death window (e.g. rounding), return the death spot
    const ivs = deathIntervals[pid] ?? [];
    for (const iv of ivs) {
      if (sec >= iv.deathSec && sec < iv.respawnSec) {
        return { x: iv.deathX, y: iv.deathY };
      }
    }

    if (sec <= track[0].timestampSec) return { x: track[0].x, y: track[0].y };
    const lastPt = track[track.length - 1];
    if (sec >= lastPt.timestampSec) return { x: lastPt.x, y: lastPt.y };

    for (let idx = 0; idx < track.length - 1; idx += 1) {
      const a = track[idx];
      const b = track[idx + 1];
      if (sec >= a.timestampSec && sec <= b.timestampSec) {
        if (a.kind === 'death' && b.kind === 'respawn') {
          return { x: b.x, y: b.y };
        }
        if (a.kind === 'recall_start' && b.kind === 'fountain') {
          return sec >= b.timestampSec ? { x: b.x, y: b.y } : { x: a.x, y: a.y };
        }
        const span = Math.max(1, b.timestampSec - a.timestampSec);
        const ratio = (sec - a.timestampSec) / span;
        return {
          x: Math.round(a.x + (b.x - a.x) * ratio),
          y: Math.round(a.y + (b.y - a.y) * ratio),
        };
      }
    }
    return interpolateParticipantPosition(frames, pid, sec);
  };

  // 4. Parse Wards (WARD_PLACED & WARD_KILL) with strict wardType filtering, 3-ward cap, and accurate lifecycle
  const wards: VisionWardRecord[] = [];
  const wardKills: VisionWardKillRecord[] = [];
  let filteredOutWardCount = 0;

  for (let i = 0; i < allEvents.length; i += 1) {
    const ev = allEvents[i];
    if (ev.type === 'WARD_PLACED') {
      const creatorId = Number(ev.creatorId || 0);
      if (creatorId < 1 || creatorId > 10) continue;
      const tSec = Math.round(Number(ev.timestamp || 0) / 1000);
      // Skip 0~5s phantom/start-of-match artifact ward events before champions can leave base
      if (tSec <= 5) continue;

      const wardType = normalizeWardType(ev.wardType);
      const core = isCoreWardType(wardType);
      if (!core) filteredOutWardCount += 1;

      const team = getTeamOfPid(creatorId);
      const isAlly = team === perspectiveSide;
      const actor = participantMap.get(creatorId);
      const hasExplicitPos = Boolean(ev.position && (ev.position.x !== 0 || ev.position.y !== 0));
      const pos = hasExplicitPos
        ? { x: Math.round(ev.position!.x), y: Math.round(ev.position!.y) }
        : resolveTrackPositionAt(creatorId, tSec) ?? { x: 7400, y: 7400 };

      // Ignore unpositioned phantom fountain-interior wards during the opening 25 seconds
      if (!hasExplicitPos && tSec < 25 && distance2D(pos, FOUNTAIN_COORDS[team]) < 1400) {
        continue;
      }

      const maxDur = getDefaultWardDurationSec(wardType, tSec);

      // Control ward cap (1 per player): replacing an active control ward from same creator ends the previous one
      if (wardType === 'CONTROL_WARD') {
        for (let wIdx = wards.length - 1; wIdx >= 0; wIdx -= 1) {
          const prev = wards[wIdx];
          if (prev.creatorId === creatorId && prev.wardType === 'CONTROL_WARD' && prev.endSec > tSec) {
            prev.endSec = tSec;
            prev.uptimeSec = Math.max(1, prev.endSec - prev.placedSec);
            break;
          }
        }
      } else if (wardType === 'SIGHT_WARD' || wardType === 'YELLOW_TRINKET') {
        // Official LoL 3-stealth-ward cap per player: placing a 4th expires the oldest active stealth ward
        const activeStealthByCreator = wards.filter(
          (w) =>
            w.creatorId === creatorId &&
            (w.wardType === 'SIGHT_WARD' || w.wardType === 'YELLOW_TRINKET') &&
            w.placedSec <= tSec &&
            w.endSec > tSec
        );
        if (activeStealthByCreator.length >= 3) {
          activeStealthByCreator.sort((a, b) => a.placedSec - b.placedSec);
          const excessCount = activeStealthByCreator.length - 2;
          for (let ex = 0; ex < excessCount; ex += 1) {
            const oldest = activeStealthByCreator[ex];
            oldest.endSec = tSec;
            oldest.uptimeSec = Math.max(1, oldest.endSec - oldest.placedSec);
          }
        }
      }

      // Classify Vision Intent (for ally core wards)
      let classifiedIntent: VisionWardRecord['classifiedIntent'] = 'none';
      if (core && isAlly) {
        const nearUpcomingObj = rawObjectives.some(
          (o) => tSec >= o.timestampSec - 75 && tSec <= o.timestampSec + 5
        );
        if (nearUpcomingObj && isInZones(pos, previewZones)) {
          classifiedIntent = 'preview';
        } else if (wardType === 'CONTROL_WARD' && isInZones(pos, darknessZones)) {
          classifiedIntent = 'darkness';
        } else if (isInZones(pos, borderZones)) {
          classifiedIntent = 'border';
        } else if (isInZones(pos, previewZones)) {
          classifiedIntent = 'preview';
        } else if (isInZones(pos, darknessZones)) {
          classifiedIntent = 'darkness';
        }
      }

      // Control Wards persist until destroyed by enemy or replaced by creator (no fixed timer in LoL)
      const endSec =
        wardType === 'CONTROL_WARD' ? durationSec : Math.min(durationSec, tSec + maxDur);
      wards.push({
        id: `ward-${i}-${tSec}`,
        team,
        isAlly,
        creatorId,
        actorRole: actor?.role ?? 'SUP',
        actorLabel: actor?.displayName ?? `참가자 ${creatorId}`,
        wardType,
        wardLabel: getWardKoreanLabel(wardType),
        category: core ? 'core' : 'filtered',
        placedSec: tSec,
        endSec,
        maxDurationSec: maxDur,
        destroyedEarly: false,
        uptimeSec: Math.max(1, endSec - tSec),
        x: pos.x,
        y: pos.y,
        positionEstimated: !hasExplicitPos,
        zoneLabel: classifyZoneName(pos, perspectiveSide),
        classifiedIntent,
        antiPatterns: [],
      });
    } else if (ev.type === 'WARD_KILL') {
      const killerId = Number(ev.killerId || 0);
      if (killerId < 1 || killerId > 10) continue;
      const wardType = normalizeWardType(ev.wardType);
      const core = isCoreWardType(wardType);
      const tSec = Math.round(Number(ev.timestamp || 0) / 1000);
      if (tSec <= 5) continue;
      const killerTeam = getTeamOfPid(killerId);
      const isAllyKill = killerTeam === perspectiveSide;
      const actor = participantMap.get(killerId);
      const pos =
        ev.position && (ev.position.x !== 0 || ev.position.y !== 0)
          ? { x: Math.round(ev.position.x), y: Math.round(ev.position.y) }
          : resolveTrackPositionAt(killerId, tSec) ?? { x: 7400, y: 7400 };

      // Match to active enemy ward (closest active ward from opposite team)
      let bestIdx = -1;
      let bestDist = Infinity;
      for (let wIdx = wards.length - 1; wIdx >= 0; wIdx -= 1) {
        const w = wards[wIdx];
        if (w.team === killerTeam) continue;
        if (w.placedSec > tSec || w.endSec < tSec) continue;
        const d = distance2D({ x: w.x, y: w.y }, pos);
        const typeBonus = w.wardType === wardType ? 0 : 450;
        if (d + typeBonus < bestDist && d <= 2200) {
          bestDist = d + typeBonus;
          bestIdx = wIdx;
        }
      }

      let matchedWardId: string | undefined;
      if (bestIdx >= 0) {
        const matched = wards[bestIdx];
        matched.endSec = tSec;
        matched.uptimeSec = Math.max(1, tSec - matched.placedSec);
        matched.destroyedEarly =
          matched.wardType === 'CONTROL_WARD' || matched.uptimeSec < matched.maxDurationSec * 0.92;
        matched.destroyedByTeam = killerTeam;
        matchedWardId = matched.id;
      }

      wardKills.push({
        id: `wkill-${i}-${tSec}`,
        timestampSec: tSec,
        killerTeam,
        isAllyKill,
        actorRole: actor?.role ?? 'SUP',
        actorLabel: actor?.displayName ?? `참가자 ${killerId}`,
        wardType,
        category: core ? 'core' : 'filtered',
        x: pos.x,
        y: pos.y,
        zoneLabel: classifyZoneName(pos, perspectiveSide),
        inDarknessZone: isInZones(pos, darknessZones),
        matchedWardId,
      });
    }
  }

  const coreWards = wards.filter((w) => w.category === 'core');

  const getActiveCoreWardsAt = (sec: number, onlyAlly?: boolean): VisionWardRecord[] =>
    coreWards.filter((w) => {
      if (onlyAlly === true && !w.isAlly) return false;
      if (onlyAlly === false && w.isAlly) return false;
      return w.placedSec <= sec && sec < w.endSec;
    });

  // 5. Evaluate Objectives (T-60s ~ T-0s setup analysis & pit-inside anti-pattern)
  const objectives: VisionObjectiveEvent[] = rawObjectives.map((obj) => {
    const setupStartSec = Math.max(0, obj.timestampSec - 60);
    const afterPhaseShift = obj.timestampSec >= phaseShiftSec;
    const targetPit: 'BARON_NASHOR' | 'DRAGON' =
      obj.objectiveType === 'DRAGON' ? 'DRAGON' : 'BARON_NASHOR';

    const allyWardsInSetup = coreWards.filter(
      (w) =>
        w.isAlly &&
        ((w.placedSec >= setupStartSec && w.placedSec <= obj.timestampSec) ||
          (w.placedSec < setupStartSec && w.endSec >= setupStartSec + 15))
    );

    const previewWards = allyWardsInSetup.filter((w) => isInZones({ x: w.x, y: w.y }, previewZones));
    const pitInsideWards = allyWardsInSetup.filter(
      (w) =>
        w.placedSec >= setupStartSec &&
        w.placedSec <= obj.timestampSec &&
        isInsidePit({ x: w.x, y: w.y }, targetPit)
    );
    const darknessActions =
      wardKills.filter(
        (wk) =>
          wk.isAllyKill &&
          wk.category === 'core' &&
          wk.timestampSec >= setupStartSec - 15 &&
          wk.timestampSec <= obj.timestampSec &&
          wk.inDarknessZone
      ).length +
      allyWardsInSetup.filter(
        (w) => w.wardType === 'CONTROL_WARD' && isInZones({ x: w.x, y: w.y }, darknessZones)
      ).length;

    // Flag pit_inside anti-pattern when pit wards are placed during setup WITHOUT preview vision
    if (afterPhaseShift && pitInsideWards.length > 0 && previewWards.length === 0) {
      pitInsideWards.forEach((w) => {
        if (!w.antiPatterns.includes('pit_inside')) {
          w.antiPatterns.push('pit_inside');
        }
      });
    }

    const hasPreviewCoverage = previewWards.length > 0;
    const verdictLabel = hasPreviewCoverage
      ? obj.securedByAlly
        ? '예고편 시야 선점 → 오브젝트 확보'
        : '예고편 시야 확보 (교전 패배)'
      : pitInsideWards.length > 0
        ? '둥지 안쪽 와딩 적발 · 예고편 시야 0개'
        : '예고편 시야 미확보 상태로 오브젝트 진입';

    const coachingNote = hasPreviewCoverage
      ? `${getObjectiveLabel(obj.objectiveType)} T-60초 구간에 상대 정글 골목길 예고편 와드 ${previewWards.length}개를 미리 배치했습니다.`
      : pitInsideWards.length > 0
        ? `${getObjectiveLabel(obj.objectiveType)} 1분 전 골목길 예고편 시야 없이 둥지 안쪽에만 와드 ${pitInsideWards.length}개를 박아 상대 본대 진입을 너무 늦게 포착했습니다.`
        : `${getObjectiveLabel(obj.objectiveType)} 스폰 60~45초 전 상대 정글 진입로(예고편 구역) 와드가 0개였습니다.`;

    return {
      ...obj,
      setupStartSec,
      label: getObjectiveLabel(obj.objectiveType),
      previewWardsInSetup: previewWards.length,
      darknessActionsInSetup: darknessActions,
      pitInsideWardsInSetup: pitInsideWards.length,
      hasPreviewCoverage,
      afterPhaseShift,
      verdictLabel,
      coachingNote,
    };
  });

  // 6. Parse Champion Deaths + Compute T-30s Rewind Snapshots
  const deaths: VisionDeathEvent[] = [];
  for (let i = 0; i < allEvents.length; i += 1) {
    const ev = allEvents[i];
    if (ev.type !== 'CHAMPION_KILL') continue;
    const victimId = Number(ev.victimId || 0);
    if (victimId < 1 || victimId > 10) continue;

    const tSec = Math.round(Number(ev.timestamp || 0) / 1000);
    const victimTeam = getTeamOfPid(victimId);
    const isAllyDeath = victimTeam === perspectiveSide;
    const victim = participantMap.get(victimId);
    const killer = typeof ev.killerId === 'number' ? participantMap.get(ev.killerId) : undefined;
    const pos =
      ev.position && (ev.position.x !== 0 || ev.position.y !== 0)
        ? { x: Math.round(ev.position.x), y: Math.round(ev.position.y) }
        : interpolateParticipantPosition(frames, victimId, tSec) ?? { x: 7400, y: 7400 };

    const nearObj = objectives.find(
      (o) => Math.abs(o.timestampSec - tSec) <= 45 && distance2D({ x: o.x, y: o.y }, pos) <= 3200
    );

    const rewindSec = Math.max(0, tSec - 30);
    const activeAllyAtRewind = getActiveCoreWardsAt(rewindSec, true);
    const activeEnemyAtRewind = getActiveCoreWardsAt(rewindSec, false);

    const borderCount = activeAllyAtRewind.filter((w) =>
      isInZones({ x: w.x, y: w.y }, borderZones)
    ).length;
    const darknessCount = activeAllyAtRewind.filter(
      (w) => w.wardType === 'CONTROL_WARD' && isInZones({ x: w.x, y: w.y }, darknessZones)
    ).length;
    const previewCount = activeAllyAtRewind.filter((w) =>
      isInZones({ x: w.x, y: w.y }, previewZones)
    ).length;

    const victimCoordAtRewind = resolveTrackPositionAt(victimId, rewindSec) ?? pos;

    // Nearest living ally at rewindSec
    let nearestAllyRole: Role | null = null;
    let nearestAllyLabel = '근처 아군 없음';
    let nearestAllyDistance: number | null = null;
    let nearestAllyCoord: Point2D | null = null;

    if (isAllyDeath) {
      for (const p of participants) {
        if (p.team !== perspectiveSide || p.participantId === victimId) continue;
        const pPos = resolveTrackPositionAt(p.participantId, rewindSec);
        if (!pPos) continue;
        const d = Math.round(distance2D(victimCoordAtRewind, pPos));
        if (nearestAllyDistance === null || d < nearestAllyDistance) {
          nearestAllyDistance = d;
          nearestAllyRole = p.role;
          nearestAllyLabel = p.displayName;
          nearestAllyCoord = pPos;
        }
      }
    }

    const afterPhaseShift = tSec >= phaseShiftSec;
    const pushedPastMid = isBeyondMidlineForSide(pos, perspectiveSide);
    const inSide = isInSideLane(pos);
    const inRiver = isInRiverCorridor(pos);

    let coachingDiagnosis = '';
    let severity: DeathRewindSnapshot['severity'] = 'info';

    if (isAllyDeath && afterPhaseShift) {
      if (nearObj && previewCount === 0) {
        severity = 'critical';
        coachingDiagnosis = `${formatClock(tSec)} ${ROLE_LABELS[victim?.role ?? 'ADC']} ${nearObj.label} 교전 데스 — 30초 전(${formatClock(rewindSec)}) 상대 정글 골목길 '예고편 시야' 0개 상태에서 둥지 근처에 뭉쳐 기습을 허용했습니다.`;
      } else if (victim?.role === 'SUP' && inRiver && (nearestAllyDistance ?? 9999) > 2200) {
        severity = 'critical';
        coachingDiagnosis = `${formatClock(tSec)} 서폿 강가 단독 데스 — 30초 전(${formatClock(rewindSec)}) 미드 턴 없이 혼자 강가에 진입했습니다 (최단 아군 ${nearestAllyLabel} 거리 ${nearestAllyDistance?.toLocaleString() ?? '-'}).`;
      } else if ((inSide || pushedPastMid) && borderCount === 0) {
        severity = 'critical';
        coachingDiagnosis = `${formatClock(tSec)} ${ROLE_LABELS[victim?.role ?? 'ADC']} 사이드 데스 — 30초 전(${formatClock(rewindSec)}) 미드 강가 '국경선 시야' 0개 상태에서 강을 넘어 압박했습니다 (최단 아군 거리 ${nearestAllyDistance?.toLocaleString() ?? '-'}).`;
      } else if (activeAllyAtRewind.length <= 1) {
        severity = 'warning';
        coachingDiagnosis = `${formatClock(tSec)} ${ROLE_LABELS[victim?.role ?? 'MID']} 시야 공백 데스 — 30초 전 아군 활성 핵심 와드가 ${activeAllyAtRewind.length}개뿐인 어두운 맵에서 교전이 열렸습니다.`;
      } else {
        severity = 'info';
        coachingDiagnosis = `${formatClock(tSec)} ${ROLE_LABELS[victim?.role ?? 'TOP']} 데스 — 30초 전 활성 와드 ${activeAllyAtRewind.length}개(국경선 ${borderCount}, 예고편 ${previewCount}) 상태였습니다.`;
      }
    } else if (isAllyDeath) {
      coachingDiagnosis = `${formatClock(tSec)} 초반(15분 전) 데스 — 라인전 갱킹·교전 구간입니다.`;
    } else {
      coachingDiagnosis = `${formatClock(tSec)} 적 ${ROLE_LABELS[victim?.role ?? 'MID']} 처치.`;
    }

    deaths.push({
      id: `death-${i}-${tSec}`,
      timestampSec: tSec,
      victimTeam,
      isAllyDeath,
      victimId,
      victimRole: victim?.role ?? 'ADC',
      victimLabel: victim?.displayName ?? `참가자 ${victimId}`,
      killerLabel: killer?.displayName ?? '상대 챔피언',
      x: pos.x,
      y: pos.y,
      zoneLabel: classifyZoneName(pos, perspectiveSide),
      afterPhaseShift,
      nearObjectiveType: nearObj?.objectiveType ?? null,
      rewind: {
        rewindSec,
        activeAllyCoreWards: activeAllyAtRewind.length,
        activeEnemyCoreWards: activeEnemyAtRewind.length,
        hasBorderVision: borderCount > 0,
        hasDarknessVision: darknessCount > 0,
        hasPreviewVision: previewCount > 0,
        borderWardCount: borderCount,
        previewWardCount: previewCount,
        nearestAllyRole,
        nearestAllyLabel,
        nearestAllyDistance,
        nearestAllyCoord,
        victimCoordAtRewind,
        coachingDiagnosis,
        severity,
      },
    });
  }

  // 7. Detect Remaining Anti-Patterns: "뒷북 와딩" & "턴 없는 단독 작업"
  const allyPostShiftDeaths = deaths.filter((d) => d.isAllyDeath && d.afterPhaseShift);

  // 7a. 뒷북 와딩 (Late Aftermath Warding): Core ally ward placed 10~45s AFTER a death near the dead skirmish spot
  for (const w of coreWards) {
    if (!w.isAlly || w.placedSec < phaseShiftSec) continue;
    const recentLostFight = allyPostShiftDeaths.find(
      (d) =>
        w.placedSec >= d.timestampSec + 10 &&
        w.placedSec <= d.timestampSec + 45 &&
        distance2D({ x: w.x, y: w.y }, { x: d.x, y: d.y }) <= 2400
    );
    const upcomingObjSoon = objectives.some(
      (o) => o.timestampSec > w.placedSec && o.timestampSec - w.placedSec <= 65
    );
    if (recentLostFight && !upcomingObjSoon) {
      if (!w.antiPatterns.includes('late_aftermath')) {
        w.antiPatterns.push('late_aftermath');
      }
    }
  }

  // 7b. 턴 없는 단독 작업 (Solo warding without turn):
  // Support (or isolated warder) dies in river/enemy territory after Phase Shift with nearest ally > 2200 or within 25s of placing a ward alone
  const soloNoTurnOccurrences: VisionAntiPatternSummary['occurrences'] = [];
  for (const d of allyPostShiftDeaths) {
    const placedWardRightBefore = coreWards.find(
      (w) =>
        w.isAlly &&
        w.creatorId === d.victimId &&
        w.placedSec <= d.timestampSec &&
        d.timestampSec - w.placedSec <= 25 &&
        (isInRiverCorridor({ x: w.x, y: w.y }) || isBeyondMidlineForSide({ x: w.x, y: w.y }, perspectiveSide))
    );
    const isIsolatedSupportInRiver =
      d.victimRole === 'SUP' &&
      isInRiverCorridor({ x: d.x, y: d.y }) &&
      (d.rewind.nearestAllyDistance ?? 9999) >= 2200;

    if (placedWardRightBefore || isIsolatedSupportInRiver) {
      if (placedWardRightBefore && !placedWardRightBefore.antiPatterns.includes('solo_no_turn')) {
        placedWardRightBefore.antiPatterns.push('solo_no_turn');
      }
      soloNoTurnOccurrences.push({
        id: `ap-solo-${d.id}`,
        timestampSec: d.timestampSec,
        actorLabel: d.victimLabel,
        detail: `${formatClock(d.timestampSec)} ${d.victimLabel} — 미드 선푸시(턴) 없이 강가에 단독 진입하다 처치됨 (최단 아군 거리 ${d.rewind.nearestAllyDistance?.toLocaleString() ?? '-'})`,
        relatedDeathId: d.id,
      });
    }
  }

  const lateAftermathWards = coreWards.filter((w) => w.antiPatterns.includes('late_aftermath'));
  const pitInsideWardsAll = coreWards.filter((w) => w.antiPatterns.includes('pit_inside'));

  const antiPatterns: VisionAntiPatternSummary[] = [
    {
      id: 'late_aftermath',
      title: '뒷북 와딩',
      subtitle: '교전이 끝나거나 웨이브가 밀려오는 뒤늦은 자리에 습관적으로 박은 와드',
      count: lateAftermathWards.length,
      occurrences: lateAftermathWards.map((w) => ({
        id: `ap-late-${w.id}`,
        timestampSec: w.placedSec,
        actorLabel: w.actorLabel,
        detail: `${formatClock(w.placedSec)} ${w.actorLabel} — 교전 종료 직후 ${w.zoneLabel}에 사후 와드(${w.wardLabel}) 설치`,
      })),
    },
    {
      id: 'solo_no_turn',
      title: '턴 없는 단독 작업',
      subtitle: '미드 라인 주도권 없이 서포터·단독 인원이 강가에 들어가다 잘린 패턴',
      count: soloNoTurnOccurrences.length,
      occurrences: soloNoTurnOccurrences,
    },
    {
      id: 'pit_inside',
      title: '둥지 안쪽 와딩',
      subtitle: '오브젝트 1분 전 예고편 골목 대신 둥지 코앞에만 박아 기습을 허용한 패턴',
      count: pitInsideWardsAll.length,
      occurrences: pitInsideWardsAll.map((w) => ({
        id: `ap-pit-${w.id}`,
        timestampSec: w.placedSec,
        actorLabel: w.actorLabel,
        detail: `${formatClock(w.placedSec)} ${w.actorLabel} — 골목길 예고편 시야 0개 상태에서 ${w.zoneLabel}에 ${w.wardLabel} 설치`,
      })),
    },
  ];

  // 8. Compute Post-15m Vision Intent Scores (0..100%)
  const postShiftSpan = Math.max(60, durationSec - phaseShiftSec);
  const sampleStep = 15;
  let totalSamples = 0;
  let borderCoveredSamples = 0;
  const blindSpots: VisionBlindSpotWindow[] = [];
  let blindStart: number | null = null;

  for (let t = phaseShiftSec; t <= durationSec; t += sampleStep) {
    totalSamples += 1;
    const activeAlly = getActiveCoreWardsAt(t, true);
    const hasBorder = activeAlly.some((w) => isInZones({ x: w.x, y: w.y }, borderZones));
    const hasAnyIntent = activeAlly.some((w) => isInZones({ x: w.x, y: w.y }, intentZones));

    if (hasBorder) borderCoveredSamples += 1;

    // Blind Spot Alert strictly AFTER Phase Shift!
    if (!hasAnyIntent) {
      if (blindStart === null) blindStart = t;
    } else if (blindStart !== null) {
      const dur = t - blindStart;
      if (dur >= 30) {
        blindSpots.push({
          startSec: blindStart,
          endSec: t,
          durationSec: dur,
          reason: `${formatClock(blindStart)}~${formatClock(t)} (${dur}초) 핵심 의도 구역 활성 와드 0개`,
        });
      }
      blindStart = null;
    }
  }
  if (blindStart !== null && durationSec - blindStart >= 30) {
    blindSpots.push({
      startSec: blindStart,
      endSec: durationSec,
      durationSec: durationSec - blindStart,
      reason: `${formatClock(blindStart)}~${formatClock(durationSec)} (${durationSec - blindStart}초) 핵심 의도 구역 활성 와드 0개`,
    });
  }

  const postShiftBorderWards = coreWards.filter(
    (w) => w.isAlly && w.placedSec >= phaseShiftSec && isInZones({ x: w.x, y: w.y }, borderZones)
  );
  const borderAvgUptime =
    postShiftBorderWards.length > 0
      ? Math.round(
          postShiftBorderWards.reduce((sum, w) => sum + w.uptimeSec, 0) / postShiftBorderWards.length
        )
      : 0;
  const borderScore = Math.min(
    100,
    Math.round((borderCoveredSamples / Math.max(1, totalSamples)) * 100)
  );

  // Darkness score: post-shift clears in darkness zones + control wards in darkness zones vs expected cadence (~1 per 2.2 min)
  const postShiftClearsInDarkness = wardKills.filter(
    (wk) =>
      wk.isAllyKill &&
      wk.category === 'core' &&
      wk.timestampSec >= phaseShiftSec &&
      wk.inDarknessZone
  ).length;
  const postShiftAllClears = wardKills.filter(
    (wk) => wk.isAllyKill && wk.category === 'core' && wk.timestampSec >= phaseShiftSec
  ).length;
  const postShiftDarknessControls = coreWards.filter(
    (w) =>
      w.isAlly &&
      w.placedSec >= phaseShiftSec &&
      w.wardType === 'CONTROL_WARD' &&
      isInZones({ x: w.x, y: w.y }, darknessZones)
  ).length;
  const expectedDarknessActions = Math.max(3, Math.round((postShiftSpan / 60) * 0.65));
  const rawDarknessPoints =
    postShiftClearsInDarkness * 1.15 +
    postShiftDarknessControls * 0.85 +
    (postShiftAllClears - postShiftClearsInDarkness) * 0.35;
  const darknessScore = Math.min(
    100,
    Math.round((rawDarknessPoints / expectedDarknessActions) * 100)
  );

  // Preview score: % of post-shift objectives with preview choke coverage during T-60s~T-0s
  const postShiftObjectives = objectives.filter((o) => o.afterPhaseShift);
  const coveredObjectives = postShiftObjectives.filter((o) => o.hasPreviewCoverage).length;
  const previewWardsAnyPostShift = coreWards.filter(
    (w) => w.isAlly && w.placedSec >= phaseShiftSec && isInZones({ x: w.x, y: w.y }, previewZones)
  ).length;
  const previewScore =
    postShiftObjectives.length > 0
      ? Math.round((coveredObjectives / postShiftObjectives.length) * 100)
      : Math.min(100, previewWardsAnyPostShift * 25);

  const scorePairs: Array<{ id: VisionIntentId; score: number }> = [
    { id: 'preview' as VisionIntentId, score: previewScore },
    { id: 'border' as VisionIntentId, score: borderScore },
    { id: 'darkness' as VisionIntentId, score: darknessScore },
  ].sort((a, b) => a.score - b.score);
  const weakestIntent = scorePairs[0].id;

  const lostPostShiftObjectives = postShiftObjectives.filter((o) => !o.securedByAlly);
  const sideDeathsNoBorder = allyPostShiftDeaths.filter(
    (d) => !d.rewind.hasBorderVision && (isInSideLane({ x: d.x, y: d.y }) || isBeyondMidlineForSide({ x: d.x, y: d.y }, perspectiveSide))
  );

  let headlineDiagnosis = '';
  if (weakestIntent === 'preview') {
    const objNames = lostPostShiftObjectives.map((o) => o.label).join('·') || '주요 오브젝트';
    headlineDiagnosis = `예고편 시야 달성률 ${previewScore}% — ${objNames} 1분 전 골목길 CCTV 없이 둥지 안쪽 와딩(${pitInsideWardsAll.length}회)에 의존해 교전 구도를 선제적으로 내줬습니다.`;
  } else if (weakestIntent === 'border') {
    headlineDiagnosis = `국경선 시야 유지율 ${borderScore}% — 미드 강가 경계선이 비어 있는 구간에서 사이드 압박 데스 ${Math.max(1, sideDeathsNoBorder.length)}회가 발생해 초반 리드를 반납했습니다.`;
  } else {
    headlineDiagnosis = `어둠 시야 달성률 ${darknessScore}% — 오브젝트 진입로 적 와드 제거(${postShiftAllClears}회)가 부족해 상대에게 유리한 진입 각을 계속 허용했습니다.`;
  }

  // 9. Pre-15m vs Post-15m Flow Summary
  const pre15RefSec = Math.min(870, Math.max(60, phaseShiftSec));
  const pre15GoldDiff = interpolateGoldDiffAt(frames, pre15RefSec);
  const post15EndGoldDiff = frames[frames.length - 1]?.goldDiff ?? 0;
  const post15GoldSwing = post15EndGoldDiff - pre15GoldDiff;

  const pre15AllyKills = deaths.filter((d) => !d.isAllyDeath && d.timestampSec < phaseShiftSec).length;
  const pre15EnemyKills = deaths.filter((d) => d.isAllyDeath && d.timestampSec < phaseShiftSec).length;
  const post15AllyKills = deaths.filter((d) => !d.isAllyDeath && d.timestampSec >= phaseShiftSec).length;
  const post15EnemyKills = deaths.filter((d) => d.isAllyDeath && d.timestampSec >= phaseShiftSec).length;

  const flowVerdict =
    pre15GoldDiff >= 1000 && post15GoldSwing <= -2000
      ? `초반 +${pre15GoldDiff.toLocaleString()}G 우세를 잡았으나 15분 전환점 이후 ${post15GoldSwing.toLocaleString()}G 급락하며 역전 허용`
      : pre15GoldDiff >= 500 && post15GoldSwing >= 0
        ? `초반 +${pre15GoldDiff.toLocaleString()}G 리드를 15분 이후에도 +${post15GoldSwing.toLocaleString()}G 추가 확장`
        : `14:30 ${pre15GoldDiff >= 0 ? '+' : ''}${pre15GoldDiff.toLocaleString()}G 출발 → 15분 이후 ${post15GoldSwing >= 0 ? '+' : ''}${post15GoldSwing.toLocaleString()}G 변화`;

  // 10. Build Unified Chronological Event & Rule-Based Auto-Coaching Feed
  const feedItems: VisionTimelineFeedItem[] = [];

  feedItems.push({
    id: 'feed-phase-shift',
    timestampSec: phaseShiftSec,
    type: 'PHASE_SHIFT',
    tone: 'lime',
    title: `15분 전환점 (Phase Shift) 발동 · ${formatClock(phaseShiftSec)}`,
    detail: triggeredByTurrets
      ? '양 팀 1차 포탑 2개 파괴로 운영 페이즈가 조기 개시되었습니다. 이제 시야는 갱킹 방어용 점(Dot)이 아니라 팀 행동 허가증(Line & Zone)입니다.'
      : '게임 시간 15:00 도달. 라인전 점(Dot) 시야에서 국경선·어둠·예고편 구역 시야로 전환해야 합니다.',
  });

  coreWards.forEach((w) => {
    const intentLabel =
      w.classifiedIntent === 'border'
        ? '국경선 시야'
        : w.classifiedIntent === 'darkness'
          ? '어둠 시야'
          : w.classifiedIntent === 'preview'
            ? '예고편 시야'
            : null;
    const apTag = w.antiPatterns[0];
    const apNote =
      apTag === 'pit_inside'
        ? ' · [둥지 안쪽 와딩 적발]'
        : apTag === 'late_aftermath'
          ? ' · [뒷북 와딩 적발]'
          : apTag === 'solo_no_turn'
            ? ' · [턴 없는 단독 작업]'
            : '';

    feedItems.push({
      id: `feed-${w.id}`,
      timestampSec: w.placedSec,
      type: 'WARD_PLACED',
      tone: apTag ? 'rose' : w.isAlly ? (w.classifiedIntent === 'preview' ? 'amber' : 'lime') : 'neutral',
      title: `${w.isAlly ? '아군' : '상대'} ${w.wardLabel} 설치 · ${w.zoneLabel}`,
      detail: `${w.actorLabel}${intentLabel ? ` · ${intentLabel}` : ''}${
        w.destroyedEarly ? ` · 조기 파괴됨 (유지 ${w.uptimeSec}초)` : ` · 유지 ${w.uptimeSec}초`
      }${apNote}`,
      intentTag: w.classifiedIntent !== 'none' ? w.classifiedIntent : undefined,
      antiPatternTag: apTag,
      x: w.x,
      y: w.y,
    });
  });

  wardKills
    .filter((wk) => wk.category === 'core')
    .forEach((wk) => {
      const matched = wk.matchedWardId ? wards.find((w) => w.id === wk.matchedWardId) : undefined;
      feedItems.push({
        id: `feed-${wk.id}`,
        timestampSec: wk.timestampSec,
        type: 'WARD_KILL',
        tone: wk.isAllyKill ? 'violet' : 'rose',
        title: `${wk.isAllyKill ? '아군 시야 제거' : '아군 와드 파괴됨'} · ${wk.zoneLabel}`,
        detail: `${wk.actorLabel} → ${getWardKoreanLabel(wk.wardType)} 제거${
          matched ? ` (유지 ${matched.uptimeSec}초)` : ''
        }${wk.isAllyKill && wk.inDarknessZone ? ' · 어둠 시야 함정 형성' : ''}`,
        intentTag: wk.isAllyKill && wk.inDarknessZone ? 'darkness' : undefined,
        x: wk.x,
        y: wk.y,
      });
    });

  deaths.forEach((d) => {
    feedItems.push({
      id: `feed-${d.id}`,
      timestampSec: d.timestampSec,
      type: 'CHAMPION_KILL',
      tone: d.isAllyDeath ? 'rose' : 'lime',
      title: d.isAllyDeath
        ? `아군 데스 · ${d.victimLabel} (${d.zoneLabel})`
        : `적 처치 · ${d.victimLabel} (${d.zoneLabel})`,
      detail: d.isAllyDeath ? d.rewind.coachingDiagnosis : `${d.killerLabel}가 ${d.victimLabel} 처치`,
      relatedDeathId: d.isAllyDeath ? d.id : undefined,
      x: d.x,
      y: d.y,
    });
  });

  objectives.forEach((o) => {
    feedItems.push({
      id: `feed-${o.id}`,
      timestampSec: o.timestampSec,
      type: 'ELITE_MONSTER_KILL',
      tone: o.securedByAlly ? 'lime' : 'amber',
      title: `${o.label} ${o.securedByAlly ? '확보' : '헌납'} · ${o.verdictLabel}`,
      detail: o.coachingNote,
      intentTag: o.hasPreviewCoverage ? 'preview' : undefined,
      antiPatternTag: !o.hasPreviewCoverage && o.pitInsideWardsInSetup > 0 ? 'pit_inside' : undefined,
      x: o.x,
      y: o.y,
    });
  });

  turrets.forEach((t) => {
    feedItems.push({
      id: `feed-${t.id}`,
      timestampSec: t.timestampSec,
      type: 'BUILDING_KILL',
      tone: t.teamLost === perspectiveSide ? 'rose' : 'lime',
      title: `${t.teamLost === perspectiveSide ? '아군' : '상대'} 포탑 파괴 (${t.laneType.replace('_LANE', '')})`,
      detail: t.isOuterTurret ? '1차 외곽 포탑 파괴 — 맵 장악 경계선 변화' : '내곽 포탑 파괴',
      x: t.x,
      y: t.y,
    });
  });

  feedItems.sort((a, b) => a.timestampSec - b.timestampSec);

  // 11. Role-specific 1-line next-game action items (Section 4)
  const roleActions: VisionRoleActionItem[] = [
    {
      roleGroup: 'JUG',
      roleTitle: '정글러',
      headline: '오브젝트 T-60초에 둥지 대신 상대 정글 골목길 제어 와드 선점',
      actionLine:
        pitInsideWardsAll.length > 0
          ? `바론·드래곤 1분 전 둥지 안쪽 와딩(${pitInsideWardsAll.length}회)을 멈추고, 서폿과 2인 동행해 상대 레드/블루 진입 골목길에 예고편 제어 와드를 먼저 박습니다.`
          : `오브젝트 스폰 60초 전 강가 픽셀 부쉬 렌즈 소거와 동시에 상대 정글 입구 예고편 시야를 1개 이상 유지합니다.`,
      metricBasis: `예고편 시야 ${previewScore}% · 어둠 시야 ${darknessScore}%`,
    },
    {
      roleGroup: 'SUP',
      roleTitle: '서포터',
      headline: '미드 웨이브 선푸시 확인 후 2인 이상 동행 와딩 + 뒷북 와딩 금지',
      actionLine:
        soloNoTurnOccurrences.length > 0 || lateAftermathWards.length > 0
          ? `미드 주도권 없는 단독 강가 진입(${soloNoTurnOccurrences.length}회)과 교전 후 뒷북 와딩(${lateAftermathWards.length}회)을 끊고, 정글·미드와 미드 강가 국경선 2개를 먼저 긋습니다.`
          : `15분 전환점 직후 미드 양쪽 강가 국경선 시야를 상시 유지하고, 1차 목표 구역에 제어 와드를 갱신합니다.`,
      metricBasis: `턴 없는 단독 ${soloNoTurnOccurrences.length}회 · 뒷북 와딩 ${lateAftermathWards.length}회`,
    },
    {
      roleGroup: 'LANER',
      roleTitle: '미드 / 사이드 라이너',
      headline: '국경선 시야 0개면 강을 넘지 않고 미드 선푸시 턴부터 확보',
      actionLine:
        sideDeathsNoBorder.length > 0
          ? `국경선 시야가 비어 있을 때 강을 넘어 사이드를 밀다 잘린 장면(${sideDeathsNoBorder.length}회)을 막기 위해, "국경선 와드 확인 전 2차 타워 압박 금지" 보이스 콜을 고정합니다.`
          : `미드 웨이브를 먼저 밀어 서폿·정글의 시야 작업 턴을 열어주고, 칼날부리·삼거리 국경선에 장신구를 1개씩 보탭니다.`,
      metricBasis: `국경선 유지율 ${borderScore}% · 사이드 무방비 데스 ${sideDeathsNoBorder.length}회`,
    },
  ];

  // 12. Key jump moments for the timeline bar
  const keyMoments: VisionAnalysisDataset['keyMoments'] = [
    {
      id: 'km-shift',
      label: `${formatClock(phaseShiftSec)} 전환점`,
      timestampSec: phaseShiftSec,
      tone: 'lime',
    },
  ];

  const criticalAllyDeaths = allyPostShiftDeaths.filter((d) => d.rewind.severity === 'critical');
  const pickedDeaths = (criticalAllyDeaths.length > 0 ? criticalAllyDeaths : allyPostShiftDeaths).slice(
    0,
    3
  );
  pickedDeaths.forEach((d) => {
    keyMoments.push({
      id: `km-death-${d.id}`,
      label: `${formatClock(d.timestampSec)} ${ROLE_LABELS[d.victimRole]} 데스 (T-30s)`,
      timestampSec: Math.max(0, d.timestampSec - 30),
      tone: 'rose',
      deathId: d.id,
    });
  });

  const baronOrLateObj = postShiftObjectives.find((o) => o.objectiveType === 'BARON_NASHOR') ??
    postShiftObjectives[postShiftObjectives.length - 1];
  if (baronOrLateObj) {
    keyMoments.push({
      id: `km-obj-${baronOrLateObj.id}`,
      label: `${formatClock(baronOrLateObj.setupStartSec)} ${baronOrLateObj.label} T-60s`,
      timestampSec: baronOrLateObj.setupStartSec,
      tone: 'amber',
    });
  }

  // (deathIntervals & participantTracks were already constructed in Step 3.5 for exact ward & rewind sync)


  return {
    sourceMeta: {
      mode: options.mode ?? 'json_paste',
      title: options.title ?? `Riot Timeline 분석 (${raw.metadata?.matchId || '붙여넣기 데이터'})`,
      subtitle:
        options.subtitle ??
        `${perspectiveSide === 'BLUE' ? '블루 진영' : '레드 진영'} 시점 · 총 ${formatClock(durationSec)} · 핵심 와드 ${coreWards.length}개 분석`,
      matchId: options.matchId ?? raw.metadata?.matchId,
      perspectiveSide,
      durationSec,
      notice: options.notice,
      filteredOutWardCount,
    },
    participants,
    phaseShift: {
      timestampSec: phaseShiftSec,
      triggerReason: triggeredByTurrets ? 'OUTER_TURRETS_2' : 'TIME_15M',
      triggerLabel: triggeredByTurrets
        ? `${formatClock(phaseShiftSec)} (1차 포탑 2개 파괴 조기 전환)`
        : `${formatClock(phaseShiftSec)} (15:00 운영 페이즈 전환)`,
      pre15GoldDiff,
      pre15AllyKills,
      pre15EnemyKills,
      post15EndGoldDiff,
      post15GoldSwing,
      post15AllyKills,
      post15EnemyKills,
      flowVerdict,
    },
    intentScores: {
      border: {
        score: borderScore,
        label: '국경선 시야',
        detail: `15분 이후 국경선 유지율 ${borderScore}% · 평균 수명 ${borderAvgUptime}초`,
        wardsPlaced: postShiftBorderWards.length,
        avgUptimeSec: borderAvgUptime,
      },
      darkness: {
        score: darknessScore,
        label: '어둠 시야',
        detail: `15분 이후 함정 구역 제거·제어 ${postShiftClearsInDarkness + postShiftDarknessControls}회 (총 제거 ${postShiftAllClears}회)`,
        clearsAndControls: postShiftClearsInDarkness + postShiftDarknessControls,
        postShiftClears: postShiftAllClears,
      },
      preview: {
        score: previewScore,
        label: '예고편 시야',
        detail:
          postShiftObjectives.length > 0
            ? `15분 이후 오브젝트 ${postShiftObjectives.length}건 중 ${coveredObjectives}건 T-60s 골목길 확보`
            : `15분 이후 골목길 예고편 와드 ${previewWardsAnyPostShift}개 설치`,
        coveredObjectives,
        totalPostShiftObjectives: postShiftObjectives.length,
      },
      weakestIntent,
      headlineDiagnosis,
    },
    wards,
    wardKills,
    deaths,
    objectives,
    turrets,
    frames,
    participantTracks,
    deathIntervals,
    feedItems,
    antiPatterns,
    roleActions,
    blindSpots,
    keyMoments,
  };
}

/**
 * Tier B Graceful Fallback Adapter:
 * Reconstructs a playable VisionAnalysisDataset directly from a stored RiftPulse AnalyzedMatch
 * when the full Riot Match-V5 raw timeline cannot be fetched (e.g. missing RIOT_API_KEY or static mode).
 */
export function buildVisionDatasetFromAnalyzedMatch(
  match: AnalyzedMatch,
  perspectiveSideOverride?: VisionSide,
  fallbackReason?: string
): VisionAnalysisDataset {
  const naturalSide: VisionSide = match.ourTeamId === 200 ? 'RED' : 'BLUE';
  const perspectiveSide = perspectiveSideOverride ?? naturalSide;
  const allyStartPid = naturalSide === 'BLUE' ? 1 : 6;
  const enemyStartPid = naturalSide === 'BLUE' ? 6 : 1;

  const participants: VisionParticipantMeta[] = [];
  ROLES.forEach((role, idx) => {
    const ally = match.players.find((p) => p.role === role);
    const enemy = match.enemies?.find((e) => e.role === role);
    participants.push({
      participantId: allyStartPid + idx,
      team: naturalSide,
      role,
      championName: ally?.championName || `Ally_${role}`,
      displayName: ally ? `${ally.displayName} (${ally.championName})` : `아군 ${ROLE_LABELS[role]}`,
    });
    participants.push({
      participantId: enemyStartPid + idx,
      team: naturalSide === 'BLUE' ? 'RED' : 'BLUE',
      role,
      championName: enemy?.championName || `Enemy_${role}`,
      displayName: enemy ? `적 ${ROLE_LABELS[role]} (${enemy.championName})` : `적 ${ROLE_LABELS[role]}`,
    });
  });
  participants.sort((a, b) => a.participantId - b.participantId);

  const findPid = (role: Role, isAlly: boolean): number => {
    const idx = Math.max(0, ROLES.indexOf(role));
    return (isAlly ? allyStartPid : enemyStartPid) + idx;
  };

  const totalMinutes = Math.max(16, Math.ceil(match.gameDurationSec / 60));
  const syntheticEvents: RiotTimelineEventRaw[] = [];
  const seenWardKeys = new Set<string>();

  const pushWardPin = (
    wp: {
      x: number;
      y: number;
      team: 'ally' | 'enemy';
      action: 'placed' | 'cleared';
      wardType?: string;
      timestampSec: number;
    },
    defaultRole: Role
  ) => {
    const dedup = `${wp.timestampSec}-${wp.team}-${wp.action}-${Math.round(wp.x / 100)}-${Math.round(wp.y / 100)}`;
    if (seenWardKeys.has(dedup)) return;
    seenWardKeys.add(dedup);
    const pid = findPid(defaultRole, wp.team === 'ally');
    if (wp.action === 'placed') {
      syntheticEvents.push({
        type: 'WARD_PLACED',
        timestamp: wp.timestampSec * 1000,
        creatorId: pid,
        wardType: wp.wardType || 'SIGHT_WARD',
        position: { x: wp.x, y: wp.y },
      });
    } else {
      syntheticEvents.push({
        type: 'WARD_KILL',
        timestamp: wp.timestampSec * 1000,
        killerId: pid,
        wardType: wp.wardType || 'SIGHT_WARD',
        position: { x: wp.x, y: wp.y },
      });
    }
  };

  match.deathEvents.forEach((d) => {
    syntheticEvents.push({
      type: 'CHAMPION_KILL',
      timestamp: d.timestampSec * 1000,
      victimId: findPid(d.victimRole, true),
      killerId: findPid('JUG', false),
      position: { x: d.x, y: d.y },
    });
    (d.wardPins || []).forEach((wp) => pushWardPin(wp, 'SUP'));
  });

  match.objectiveWindows.forEach((o) => {
    const pit = PIT_CENTERS[o.objectiveType] || PIT_CENTERS.DRAGON;
    const killerTeamId = o.securedByUs ? match.ourTeamId : match.ourTeamId === 100 ? 200 : 100;
    syntheticEvents.push({
      type: 'ELITE_MONSTER_KILL',
      timestamp: o.timestampSec * 1000,
      killerTeamId,
      monsterType: o.objectiveType === 'VOID_GRUB' ? 'HORDE' : o.objectiveType,
      position: { x: pit.x, y: pit.y },
    });
    (o.wardPins || []).forEach((wp) => pushWardPin(wp, 'SUP'));
  });

  // Build minute frames from goldTimeline + snapshot anchors
  const goldByMin = new Map<number, number>();
  match.goldTimeline.forEach((pt) => goldByMin.set(pt.minute, pt.teamGoldDiff));

  const frames: RiotMatchTimelineRaw['info'] = {
    frameInterval: 60_000,
    frames: [],
  };

  const blueBasePositionsByRole: Record<Role, Point2D> = {
    TOP: { x: 2400, y: 12100 },
    JUG: { x: 5200, y: 7400 },
    MID: { x: 6900, y: 6900 },
    ADC: { x: 11800, y: 2400 },
    SUP: { x: 11100, y: 3100 },
  };

  for (let min = 0; min <= totalMinutes; min += 1) {
    const tSec = min * 60;
    const diff = goldByMin.get(min) ?? (min === 15 ? match.goldDiff15 : 0);
    const baseGold = 2500 + min * 1650;
    const allyTotal = Math.round(baseGold + diff / 2);
    const enemyTotal = Math.round(baseGold - diff / 2);

    const snapSource =
      match.deathEvents.find(
        (d) => Math.abs(d.timestampSec - tSec) <= 45 && d.championSnapshots && d.championSnapshots.length > 0
      )?.championSnapshots ??
      match.objectiveWindows.find(
        (o) => Math.abs(o.timestampSec - tSec) <= 45 && o.championSnapshots && o.championSnapshots.length > 0
      )?.championSnapshots;

    const participantFrames: NonNullable<RiotTimelineFrameRaw['participantFrames']> = {};
    participants.forEach((p) => {
      const isAlly = p.team === naturalSide;
      const snap = snapSource?.find((s) => s.role === p.role && s.isAlly === isAlly);
      const fallbackPos =
        min === 0
          ? FOUNTAIN_COORDS[p.team]
          : mirrorCoordForSide(blueBasePositionsByRole[p.role], p.team);
      participantFrames[String(p.participantId)] = {
        participantId: p.participantId,
        position: snap ? { x: snap.x, y: snap.y } : fallbackPos,
        totalGold: Math.round((isAlly ? allyTotal : enemyTotal) / 5),
        level: Math.min(18, Math.max(1, Math.floor(1 + min * 0.6))),
      };
    });

    const prevMs = (min - 1) * 60_000;
    const currMs = min * 60_000;
    const evs = syntheticEvents.filter((ev) =>
      min === 0 ? ev.timestamp === 0 : ev.timestamp > prevMs && ev.timestamp <= currMs
    );

    frames.frames!.push({
      timestamp: currMs,
      participantFrames,
      events: evs,
    });
  }

  const parsed = parseRiotTimelineToVisionDataset(
    {
      metadata: { matchId: match.matchId },
      info: frames,
      _participantsMeta: participants,
    },
    {
      perspectiveSide,
      mode: 'synced_fallback',
      title: `동기화 경기 복기 · ${match.matchId} (${match.win ? '승리' : '패배'})`,
      subtitle: `${match.compTag} · ${formatClock(match.gameDurationSec)} · 저장된 데스·오브젝트 주변 와드 핀 기반`,
      matchId: match.matchId,
      notice:
        fallbackReason ||
        '저장된 경기 요약 데이터(데스·오브젝트 60초 와드 핀)로 복기 중입니다. 전체 분 단위 와드 수명까지 보려면 RIOT_API_KEY를 설정하거나 Riot Timeline JSON을 붙여넣으세요.',
    }
  );

  // Merge high-resolution MapChampionSnapshot waypoints from deathEvents & objectiveWindows into participantTracks
  const extraAnchorsByPid: Record<number, ParticipantTrackPoint[]> = {};
  const collectSnapshots = (
    snaps: Array<{
      role: Role;
      isAlly: boolean;
      x: number;
      y: number;
      waypoints?: Array<{ tSec: number; x: number; y: number }>;
    }> | undefined,
    centerSec: number
  ) => {
    if (!snaps) return;
    for (const s of snaps) {
      const pid = findPid(s.role, s.isAlly);
      if (!extraAnchorsByPid[pid]) extraAnchorsByPid[pid] = [];
      const intervals = parsed.deathIntervals?.[pid] ?? [];
      const isDeadAt = (t: number) => intervals.some((iv) => t >= iv.deathSec && t < iv.respawnSec);
      if (s.waypoints && s.waypoints.length > 0) {
        for (const wp of s.waypoints) {
          if (!isDeadAt(wp.tSec)) {
            extraAnchorsByPid[pid].push({
              timestampSec: Math.round(wp.tSec),
              x: Math.round(wp.x),
              y: Math.round(wp.y),
              kind: 'event',
            });
          }
        }
      } else if (!isDeadAt(centerSec)) {
        extraAnchorsByPid[pid].push({
          timestampSec: Math.round(centerSec),
          x: Math.round(s.x),
          y: Math.round(s.y),
          kind: 'event',
        });
      }
    }
  };

  match.deathEvents.forEach((d) => collectSnapshots(d.championSnapshots, d.timestampSec));
  match.objectiveWindows.forEach((o) => collectSnapshots(o.championSnapshots, o.timestampSec));

  if (parsed.participantTracks) {
    for (const [pidStr, extras] of Object.entries(extraAnchorsByPid)) {
      const pid = Number(pidStr);
      const merged = [...(parsed.participantTracks[pid] ?? []), ...extras];
      const priority: Record<ParticipantTrackPoint['kind'], number> = {
        death: 6,
        respawn: 5,
        fountain: 4,
        recall_start: 3,
        event: 2,
        frame: 1,
      };
      merged.sort((a, b) => a.timestampSec - b.timestampSec || priority[b.kind] - priority[a.kind]);
      const deduped: ParticipantTrackPoint[] = [];
      for (const pt of merged) {
        const prev = deduped[deduped.length - 1];
        if (prev && prev.timestampSec === pt.timestampSec) {
          if (priority[pt.kind] > priority[prev.kind]) deduped[deduped.length - 1] = pt;
        } else {
          deduped.push(pt);
        }
      }
      parsed.participantTracks[pid] = expandTrackWithNavPaths(deduped);
    }
  }

  return parsed;
}
