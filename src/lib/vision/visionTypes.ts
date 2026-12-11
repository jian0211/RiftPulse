import type { Role } from '../../types/analytics';

export type VisionIntentId = 'border' | 'darkness' | 'preview';
export type VisionSide = 'BLUE' | 'RED';
export type VisionPerspectiveMode = 'both' | 'ally' | 'enemy';
export type VisionAntiPatternId = 'late_aftermath' | 'solo_no_turn' | 'pit_inside';

export type VisionWardCategory = 'core' | 'filtered';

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

export interface VisionTimelineFeedItem {
  id: string;
  timestampSec: number;
  type:
    | 'WARD_PLACED'
    | 'WARD_KILL'
    | 'CHAMPION_KILL'
    | 'ELITE_MONSTER_KILL'
    | 'BUILDING_KILL'
    | 'PHASE_SHIFT'
    | 'COACHING_ALERT';
  tone: 'lime' | 'amber' | 'rose' | 'violet' | 'neutral';
  title: string;
  detail: string;
  intentTag?: VisionIntentId;
  antiPatternTag?: VisionAntiPatternId;
  relatedDeathId?: string;
  x?: number;
  y?: number;
}

export interface VisionAntiPatternSummary {
  id: VisionAntiPatternId;
  title: string;
  subtitle: string;
  count: number;
  occurrences: Array<{
    id: string;
    timestampSec: number;
    actorLabel: string;
    detail: string;
    relatedDeathId?: string;
  }>;
}

export interface VisionRoleActionItem {
  roleGroup: 'JUG' | 'SUP' | 'LANER';
  roleTitle: string;
  headline: string;
  actionLine: string;
  metricBasis: string;
}

export interface VisionBlindSpotWindow {
  startSec: number;
  endSec: number;
  durationSec: number;
  reason: string;
}

export interface VisionPhaseShiftInfo {
  timestampSec: number;
  triggerReason: 'TIME_15M' | 'OUTER_TURRETS_2';
  triggerLabel: string;
  pre15GoldDiff: number; // at 14:30 (870s) or nearest frame
  pre15AllyKills: number;
  pre15EnemyKills: number;
  post15EndGoldDiff: number;
  post15GoldSwing: number;
  post15AllyKills: number;
  post15EnemyKills: number;
  flowVerdict: string;
}

export interface VisionIntentScores {
  border: {
    score: number;
    label: string;
    detail: string;
    wardsPlaced: number;
    avgUptimeSec: number;
  };
  darkness: {
    score: number;
    label: string;
    detail: string;
    clearsAndControls: number;
    postShiftClears: number;
  };
  preview: {
    score: number;
    label: string;
    detail: string;
    coveredObjectives: number;
    totalPostShiftObjectives: number;
  };
  weakestIntent: VisionIntentId;
  headlineDiagnosis: string;
}

export interface VisionSourceMeta {
  mode: 'simulation' | 'json_paste' | 'synced_full' | 'synced_fallback';
  title: string;
  subtitle: string;
  matchId?: string;
  perspectiveSide: VisionSide;
  durationSec: number;
  notice?: string;
  filteredOutWardCount: number;
}

export interface VisionAnalysisDataset {
  sourceMeta: VisionSourceMeta;
  participants: VisionParticipantMeta[];
  phaseShift: VisionPhaseShiftInfo;
  intentScores: VisionIntentScores;
  wards: VisionWardRecord[];
  wardKills: VisionWardKillRecord[];
  deaths: VisionDeathEvent[];
  objectives: VisionObjectiveEvent[];
  turrets: VisionTurretEvent[];
  frames: VisionFrameSnapshot[];
  /** Event-anchored movement tracks per participantId (1..10) */
  participantTracks?: Record<number, ParticipantTrackPoint[]>;
  /** Exact death-to-respawn intervals per participantId (1..10) */
  deathIntervals?: Record<number, ParticipantDeathInterval[]>;
  feedItems: VisionTimelineFeedItem[];
  antiPatterns: VisionAntiPatternSummary[];
  roleActions: VisionRoleActionItem[];
  blindSpots: VisionBlindSpotWindow[];
  keyMoments: Array<{
    id: string;
    label: string;
    timestampSec: number;
    tone: 'lime' | 'amber' | 'rose';
    deathId?: string;
  }>;
}

/** Minimal Riot Match-V5 Timeline raw JSON shape */
export interface RiotTimelineEventRaw {
  type: string;
  timestamp: number;
  position?: { x: number; y: number };
  participantId?: number;
  itemId?: number;
  creatorId?: number;
  killerId?: number;
  victimId?: number;
  assistingParticipantIds?: number[];
  wardType?: string;
  monsterType?: string;
  monsterSubType?: string;
  killerTeamId?: number;
  teamId?: number;
  buildingType?: string;
  laneType?: string;
  towerType?: string;
}

export interface RiotTimelineFrameRaw {
  timestamp: number;
  participantFrames?: Record<
    string,
    {
      participantId?: number;
      position?: { x: number; y: number };
      totalGold?: number;
      level?: number;
      minionsKilled?: number;
      jungleMinionsKilled?: number;
    }
  >;
  events?: RiotTimelineEventRaw[];
}

export interface RiotMatchTimelineRaw {
  metadata?: {
    matchId?: string;
    participants?: string[];
  };
  info?: {
    frameInterval?: number;
    participants?: Array<{ participantId?: number; puuid?: string }>;
    frames?: RiotTimelineFrameRaw[];
  };
  /** Optional RiotPulse simulation / synced match participant helper metadata */
  _participantsMeta?: VisionParticipantMeta[];
}
