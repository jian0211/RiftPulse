import type {
  ParticipantDeathInterval,
  ParticipantTrackPoint,
  VisionAntiPatternId,
  VisionDeathEvent,
  VisionFrameSnapshot,
  VisionIntentId,
  VisionObjectiveEvent,
  VisionParticipantMeta,
  VisionSide,
  VisionTurretEvent,
  VisionWardKillRecord,
  VisionWardRecord,
} from './visionCoreTypes.ts';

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

interface VisionSourceMeta {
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

export interface ParseVisionOptions {
  perspectiveSide?: VisionSide;
  mode?: VisionAnalysisDataset['sourceMeta']['mode'];
  title?: string;
  subtitle?: string;
  matchId?: string;
  notice?: string;
  participantsMeta?: VisionParticipantMeta[];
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
