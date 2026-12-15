import type { DeathEvent, ObjectiveVisionWindow } from './matchMap.ts';
import type { Role } from './roster.ts';

export interface EnemyPlayerSlot {
  role: Role;
  championName: string;
  kills: number;
  deaths: number;
  assists: number;
  visionScore?: number;
  vspm?: number;
  wardsPlaced?: number;
  wardsKilled?: number;
  controlWardsBought?: number;
  cspm?: number;
  goldEarned?: number;
  gpm?: number;
  damageToChampions?: number;
  dpm?: number;
  damageShare?: number;
  damagePerGoldRatio?: number;
  damageDealtToObjectives?: number;
  damageDealtToTurrets?: number;
  timeCCingOthers?: number;
  damageSelfMitigated?: number;
  killParticipation?: number;
}

export interface PlayerMatchMetrics {
  memberKey: string | null;
  isSquadMember: boolean;
  role: Role;
  displayName: string;
  gameName: string;
  tagLine: string;
  championName: string;
  kills: number;
  deaths: number;
  assists: number;
  win: boolean;
  csDiff10: number;
  csDiff15: number;
  goldDiff10: number;
  goldDiff15: number;
  xpDiff10: number;
  xpDiff15: number;
  turretPlates: number;
  controlWardsBought: number;
  wardsPlaced: number;
  wardsKilled: number;
  visionScore: number;
  vspm: number;
  trinketSwapSec: number | null;
  isolatedDeaths: number;
  preObjectiveDeaths: number;
  totalDeaths: number;
  firstCoreItemName: string;
  firstCoreSec: number | null;
  goldHoardMinutes: number;
  goldShare: number;
  damageShare: number;
  tankShare: number;
  damagePerGoldRatio: number;
  killParticipation: number;
  valueDeaths?: number;
  costlyDeaths?: number;
  effectiveDamage?: number;
  totalChampionDamage?: number;
  effectiveDamageRatio?: number;
  damageDealtToObjectives?: number;
  damageDealtToTurrets?: number;
  timeCCingOthers?: number;
  damageSelfMitigated?: number;
  teamfightSurvivalRate?: number;
  cspm?: number;
  gpm?: number;
  soloKills?: number;
  firstBloodInvolved?: boolean;
  peakGoldHoard?: { minute: number; gold: number } | null;
  effectiveHealAndShielding?: number;
  saveAllyFromDeath?: number;
  immobilizeAndKillWithAlly?: number;
  pickKillWithAlly?: number;
  damageTakenOnTeamPercentage?: number;
  jungleCsBefore10Minutes?: number;
  scuttleCrabKills?: number;
  soloTurretsLategame?: number;
  skillshotsHit?: number;
  skillshotsDodged?: number;
  visionScoreAdvantageLaneOpponent?: number;
  outnumberedKills?: number;
  turretPlatesTaken?: number;
  wardTakedownsBefore20M?: number;
}

interface EarlySkirmishEvent {
  timestampSec: number;
  locationZone: string;
  allyParticipants: number;
  enemyParticipants: number;
  allyRoles: Role[];
  allyMemberKeys: string[];
  wonSkirmish: boolean;
  killsForUs: number;
  killsForEnemy: number;
}

export interface GoldTimelinePoint {
  minute: number;
  teamGoldDiff: number;
}

interface ThrowPoint {
  minute: number;
  peakLeadGold: number;
  dropGold: number;
  summary: string;
}

type MissedOpportunityType =
  'POST_FIGHT_OBJ_MISS' | 'CROSSMAP_FREE_OBJ' | 'POST_KILL_TURRET_WASTE' | 'SETUP_HESITATION_LOSS';

export interface MissedOpportunityEvent {
  id: string;
  timestampSec: number;
  type: MissedOpportunityType;
  typeLabel: string;
  targetLabel: string;
  situationEvidence: string;
  recommendedVoiceCall: string;
  severity: 'high' | 'medium';
}

export interface DraftBanSlot {
  championId: number;
  championName: string;
  pickTurn: number;
  teamId: 100 | 200;
}

export interface AnalyzedMatch {
  matchId: string;
  queueId: number;
  queueLabel: string;
  gameVersion?: string;
  gameCreation: number;
  gameDurationSec: number;
  win: boolean;
  ourTeamId: 100 | 200;
  matchedRosterCount: number;
  compTag: string;
  players: PlayerMatchMetrics[];
  enemies?: EnemyPlayerSlot[];
  bans?: DraftBanSlot[];
  deathEvents: DeathEvent[];
  objectiveWindows: ObjectiveVisionWindow[];
  earlySkirmishes: EarlySkirmishEvent[];
  goldTimeline: GoldTimelinePoint[];
  goldDiff15: number;
  throwPoint: ThrowPoint | null;
  missedOpportunities?: MissedOpportunityEvent[];
  note: string;
  source: 'riot';
}
