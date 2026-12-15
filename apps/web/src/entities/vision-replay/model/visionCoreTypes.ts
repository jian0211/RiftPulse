import type { Role } from '../../../shared/model/index.ts';

export type VisionIntentId = 'border' | 'darkness' | 'preview';
export type VisionSide = 'BLUE' | 'RED';
export type VisionPerspectiveMode = 'both' | 'ally' | 'enemy';
export type VisionAntiPatternId = 'late_aftermath' | 'solo_no_turn' | 'pit_inside';

type VisionWardCategory = 'core' | 'filtered';

export interface ParticipantTrackPoint {
  timestampSec: number;
  x: number;
  y: number;
  kind: 'frame' | 'event' | 'death' | 'respawn' | 'recall_start' | 'fountain';
}

export interface ParticipantDeathInterval {
  deathSec: number;
  respawnSec: number;
  deathX: number;
  deathY: number;
  level: number;
}

export type RawWardType =
  | 'CONTROL_WARD'
  | 'SIGHT_WARD'
  | 'YELLOW_TRINKET'
  | 'BLUE_TRINKET'
  | 'TEEMO_MUSHROOM'
  | 'UNDEFINED'
  | string;

export interface Point2D {
  x: number;
  y: number;
}

export interface VisionZonePolygon {
  id: string;
  intent: VisionIntentId;
  label: string;
  shortLabel: string;
  description: string;
  points: Point2D[];
}

export interface VisionParticipantMeta {
  participantId: number;
  team: VisionSide;
  role: Role;
  championName: string;
  displayName: string;
}

export interface VisionWardRecord {
  id: string;
  team: VisionSide;
  isAlly: boolean;
  creatorId: number;
  actorRole: Role;
  actorLabel: string;
  wardType: RawWardType;
  wardLabel: string;
  category: VisionWardCategory;
  placedSec: number;
  endSec: number;
  maxDurationSec: number;
  destroyedEarly: boolean;
  destroyedByTeam?: VisionSide;
  uptimeSec: number;
  x: number;
  y: number;
  /** True when coordinates were estimated from caster movement (Riot Match-V5 omits WARD_PLACED position) */
  positionEstimated?: boolean;
  zoneLabel: string;
  classifiedIntent: VisionIntentId | 'none';
  antiPatterns: VisionAntiPatternId[];
}

export interface VisionWardKillRecord {
  id: string;
  timestampSec: number;
  killerTeam: VisionSide;
  isAllyKill: boolean;
  actorRole: Role;
  actorLabel: string;
  wardType: RawWardType;
  category: VisionWardCategory;
  x: number;
  y: number;
  zoneLabel: string;
  inDarknessZone: boolean;
  matchedWardId?: string;
}

export interface DeathRewindSnapshot {
  rewindSec: number;
  activeAllyCoreWards: number;
  activeEnemyCoreWards: number;
  hasBorderVision: boolean;
  hasDarknessVision: boolean;
  hasPreviewVision: boolean;
  borderWardCount: number;
  previewWardCount: number;
  nearestAllyRole: Role | null;
  nearestAllyLabel: string;
  nearestAllyDistance: number | null;
  nearestAllyCoord: Point2D | null;
  victimCoordAtRewind: Point2D | null;
  coachingDiagnosis: string;
  severity: 'critical' | 'warning' | 'info';
}

export interface VisionDeathEvent {
  id: string;
  timestampSec: number;
  victimTeam: VisionSide;
  isAllyDeath: boolean;
  victimId: number;
  victimRole: Role;
  victimLabel: string;
  killerLabel: string;
  x: number;
  y: number;
  zoneLabel: string;
  afterPhaseShift: boolean;
  nearObjectiveType: 'DRAGON' | 'BARON_NASHOR' | 'RIFT_HERALD' | 'VOID_GRUB' | null;
  rewind: DeathRewindSnapshot;
}

export interface VisionObjectiveEvent {
  id: string;
  timestampSec: number;
  setupStartSec: number; // T-60s
  objectiveType: 'DRAGON' | 'BARON_NASHOR' | 'RIFT_HERALD' | 'VOID_GRUB';
  label: string;
  securedByAlly: boolean;
  x: number;
  y: number;
  previewWardsInSetup: number;
  darknessActionsInSetup: number;
  pitInsideWardsInSetup: number;
  hasPreviewCoverage: boolean;
  afterPhaseShift: boolean;
  verdictLabel: string;
  coachingNote: string;
}

export interface VisionTurretEvent {
  id: string;
  timestampSec: number;
  teamLost: VisionSide;
  laneType: string;
  towerType: string;
  isOuterTurret: boolean;
  x: number;
  y: number;
}

export interface VisionFrameSnapshot {
  timestampSec: number;
  allyGold: number;
  enemyGold: number;
  goldDiff: number;
  allyKills: number;
  enemyKills: number;
  participants: Record<
    number,
    {
      x: number;
      y: number;
      totalGold: number;
      level: number;
    }
  >;
}

export interface ResolvedParticipantState {
  isAlive: boolean;
  isDead: boolean;
  pos: Point2D | null;
  deathSpot: Point2D | null;
  remainingRespawnSec: number;
  lastRespawnSec: number;
}
